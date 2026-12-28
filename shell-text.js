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

  root.ShellText = { bare, slice, change, tidy };
})(typeof window !== 'undefined' ? window : globalThis);
