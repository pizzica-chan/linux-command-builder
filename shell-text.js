/*
 * シェルの ${c#a} や ${c:1:2} のように、変数の値の一部を取り出したり、書き換えたりする形を読む。
 * PowerShell 版と同じ中身のファイル（tools/shared/files.txt）。
 *   slice(':1:2')            取り出す範囲 { from, size }。範囲の形でなければ null
 *   change('abc', '/b/x')    'axc'。変数の名前の後ろに書いたものを渡す。分からない形なら null
 *   bare('"a b"')            'a b'。まわりの引用符を外す
 */
(function (root) {
  'use strict';

  const bare = (/** @type {string} */ v) => v.replace(/^(["'])([\s\S]*)\1$/, '$2');
  // ${c#a*} の a* のような形を、正規表現にする。変数や、( ) のある形は読まない
  /** @param {string} text */
  function shape(text) {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const quoted = /["']/.test(c) ? text.indexOf(c, i + 1) : -1;
      if (/[$`(]/.test(c)) return null;
      if (quoted > 0) { out += text.slice(i + 1, quoted).replace(/[^\w\s]/g, '\\$&'); if (/\$/.test(text.slice(i, quoted)) && c === '"') return null; i = quoted; continue; }
      const set = c === '[' && /^\[[!^]?\]?[^\]]*\]/.exec(text.slice(i));
      if (set) { if (/[[:\\]/.test(set[0].slice(1))) return null; out += set[0].replace(/^\[[!^]/, '[^'); i += set[0].length - 1; continue; }
      if (c === '\\') i++;
      out += c === '*' ? '[\\s\\S]*' : c === '?' ? '[\\s\\S]' : (text[i] || '').replace(/[^\w\s]/g, '\\$&');
    }
    return out;
  }
  const slice = (/** @type {string} */ rest) => { const m = /^:\s*\(?(-?\d+)\)?\s*(?::\s*(-?\d+)\s*)?$/.exec(rest); return m && { from: +m[1], size: m[2] === undefined ? null : +m[2] }; };
  // $'…' の中の \n や \x41 を、その文字にする。分からなければ null
  const MARKS = /** @type {Record<string, string>} */ ({ n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' });
  /** @param {string} v @returns {string | null} */
  function unescape(v) {
    let odd = /\\c/.test(v);
    const out = v.replace(/\\(?:x([0-9a-fA-F]{1,2})|u([0-9a-fA-F]{1,4})|U([0-9a-fA-F]{1,8})|([0-7]{1,3})|([\s\S]))/g, (all, x, u, big, o, c) => {
      if (c !== undefined) return MARKS[c] || all;
      const code = parseInt(x || u || big || o, o ? 8 : 16);
      if (!code || code > 0x10ffff || (x || o) && code > 127) { odd = true; return all; }
      return String.fromCodePoint(code);
    });
    return odd ? null : out;
  }
  // ${c:1:2}、${c#a}、${c%a}、${c/a/b}、${c^^}、${c,,}、${c@Q}、${c@E}。分からなければ null
  /** @param {string} v @param {string} rest @returns {string | null} */
  function change(v, rest) {
    if (!rest || /^:?\?/.test(rest)) return v;
    if (v.length > 2000) return null;
    const part = slice(rest);
    if (part) {
      const from = part.from < 0 ? v.length + part.from : part.from;
      return from < 0 ? '' : v.slice(from, part.size === null ? undefined : part.size < 0 ? v.length + part.size : from + part.size);
    }
    const upper = (/** @type {string} */ t) => t.toUpperCase(), lower = (/** @type {string} */ t) => t.toLowerCase();
    if (rest === '^^' || rest === '@U') return upper(v);
    if (rest === ',,' || rest === '@L') return lower(v);
    if (rest === '^' || rest === '@u') return upper(v.slice(0, 1)) + v.slice(1);
    if (rest === ',') return lower(v.slice(0, 1)) + v.slice(1);
    // 空のときは、決まっていない変数かもしれないので、分からない
    if (rest === '@Q') return !v || /[\x00-\x1f\x7f]/.test(v) ? null : `'${v.replace(/'/g, "'\\''")}'`;
    if (rest === '@E') return unescape(v);
    // プロンプトと同じ読み方。\ や $( ) があるときは、読まない
    if (rest === '@P') return /[\\$`]/.test(v) ? null : v;
    const ends = /^(##?|%%?)([\s\S]*)$/.exec(rest);
    if (ends) {
      const re = shape(ends[2]);
      if (re === null) return null;
      const all = new RegExp(`^(?:${re})$`);
      const front = ends[1][0] === '#', long = ends[1].length === 2;
      // # と % は、いちばん短いもの、## と %% は、いちばん長いものを取り除く
      for (let k = 0; k <= v.length; k++) {
        const n = long ? v.length - k : k;
        if (all.test(front ? v.slice(0, n) : v.slice(v.length - n))) return front ? v.slice(n) : v.slice(0, v.length - n);
      }
      return v;
    }
    const swap = /^\/([/#%]?)((?:\\[\s\S]|"[^"]*"|'[^']*'|[^/\\"'])+)(?:\/([\s\S]*))?$/.exec(rest);
    const re = swap && shape(swap[2]);
    if (!swap || !re || /[$`&\\]/.test(swap[3] || '')) return null;
    return v.replace(new RegExp(swap[1] === '#' ? `^(?:${re})` : swap[1] === '%' ? `(?:${re})$` : re, swap[1] === '/' ? 'g' : ''), () => bare(swap[3] || ''));
  }

  // /etc//passwd や /etc/./passwd や /etc/../etc/passwd を、/etc/passwd にそろえる。/ で始まらないものは、そのまま
  /** @param {string} path */
  function tidy(path) {
    if (!/^\//.test(path) || !/\/\/|\/\.\.?(?:\/|$)/.test(path)) return path;
    /** @type {string[]} */
    const out = [];
    for (const p of path.split('/')) if (p === '..') out.pop(); else if (p && p !== '.') out.push(p);
    return `/${out.join('/')}${/\/\.{0,2}$/.test(path) && out.length ? '/' : ''}`;
  }

  // x/sub/../a を x/a にする。tidy と違い、/ で始まらない場所も読む。はじめの .. は残す
  /** @param {string} path */
  function level(path) {
    /** @type {string[]} */
    const out = [];
    for (const p of path.split('/')) if (p === '..' && out.length && out[out.length - 1] !== '..') out.pop(); else if (p === '..' ? path[0] !== '/' : p && p !== '.') out.push(p);
    return (path[0] === '/' ? '/' : '') + out.join('/') || '.';
  }

  // 印の付いた書き方が、何になるか。printf の書式、echo -e の文字、$'…' に書いたもの。
  // 終わりの \n は、改行だと分かるので書かない
  const NAMES = /** @type {Record<string, string>} */ ({ n: '改行', t: 'タブ', r: '行の先頭に戻る印', a: '音を鳴らす印', b: '1 文字戻る印', f: '改ページ', v: '縦のタブ' });
  // 続けて書くときの形と、終わりに書くときの形
  const LOOK = /** @type {Record<string, string>} */ ({ 0: '元に戻す', 1: '太くする', 2: '薄くする', 3: '斜めにする', 4: '下線を引く', 5: '点滅させる', 7: '文字と背景の色を入れ替える' });
  const COLORS = ['黒', '赤', '緑', '黄色', '青', '紫', '水色', '白'];
  // \e[1;31m などの、; で区切った番号の意味。分からない番号があれば空
  /** @param {string} list @returns {string} */
  const looks = (list) => {
    const out = (list || '0').split(';').map((n) => {
      const k = Number(n || 0);
      if (LOOK[k]) return LOOK[k];
      const c = COLORS[k % 10];
      return k >= 30 && k < 38 || k >= 90 && k < 98 ? `文字を${k >= 90 ? '明るい' : ''}${c}にする` : k >= 40 && k < 48 || k >= 100 && k < 108 ? `背景を${k >= 100 ? '明るい' : ''}${c}にする` : '';
    });
    // \e[0;31m の 0 は、前の色を消してから付けるだけなので、書かない
    const said = out.length > 1 && out[0] === LOOK[0] ? out.slice(1) : out;
    if (said.every(Boolean)) return `${said.map((t, i) => (i < said.length - 1 ? t.replace(/する$/, 'し').replace(/させる$/, 'させ').replace(/引く$/, '引き').replace(/替える$/, '替え').replace(/戻す$/, '戻し') : t)).join('、')}印`;
    return /^(?:.*;)?[34]8;/.test(list) ? '色を変える印' : '';
  };
  /** @param {string} v @param {boolean} echo echo -e は、8 進数を \0 で始める @returns {[string, string][]} 書いたままの文字と、その意味 */
  function marks(v, echo) {
    /** @type {Map<string, string>} */
    const out = new Map();
    const octal = echo ? '0[0-7]{1,3}' : '[0-7]{1,3}';
    const re = new RegExp(`\\\\(?:(?:e|E|0?33|x1[bB])(?:\\[([0-9;?]*)([A-Za-z]))?|x([0-9a-fA-F]{1,2})|u([0-9a-fA-F]{1,4})|U([0-9a-fA-F]{1,8})|(${octal})|([\\s\\S]))`, 'g');
    for (const m of v.matchAll(re)) {
      const [all, list, kind, x, u, big, o, c] = m;
      if (c !== undefined) {
        // 終わりの改行は、ふつうのことなので、ほかに書くことがあるときだけ
        if (c === 'n' && m.index === v.length - 2) { if (out.size) out.set(all, NAMES[c]); continue; }
        if (c === 'c') { out.set(all, 'ここで表示をやめる印'); break; }
        if (NAMES[c]) out.set(all, NAMES[c]);
        continue;
      }
      if (x || u || big || o) {
        const code = parseInt(x || u || big || o, o ? 8 : 16);
        const known = u || big ? code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) : code < 0x7f;
        const ch = known && code > 0x20 ? String.fromCodePoint(code) : '';
        if (ch.trim() && !/[\x7f-\x9f]/.test(ch)) out.set(all, `「${ch}」`);
        continue;
      }
      out.set(all, kind === 'm' && looks(list) || (kind === 'J' ? '画面を消す印' : kind === 'K' ? '行を消す印' : /^[ABCDHfGsu]$/.test(kind || '') ? 'カーソルを動かす印' : '画面を操作する印'));
    }
    return [...out];
  }

  root.ShellText = { bare, slice, change, tidy, level, marks };
})(typeof window !== 'undefined' ? window : globalThis);
