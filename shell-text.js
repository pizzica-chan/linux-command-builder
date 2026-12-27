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
  // ${c:1:2}、${c#a}、${c%a}、${c/a/b}、${c^^}、${c,,}。分からなければ null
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

  root.ShellText = { bare, slice, change };
})(typeof window !== 'undefined' ? window : globalThis);
