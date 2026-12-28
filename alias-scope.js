/*
 * 同じ入力の中の alias が、どのコマンドで、どの中身で効くかを答える。Linux 版と PowerShell 版で同じファイル。
 * シェルは、1 行（if や { } なら、その終わりまで）を読んだときに、エイリアスを置き換える。そのため、効くのは、alias を動かした行の、次の行から。
 * 関数の中のものは、呼んだ所ではなく、関数を作った所で決まる。
 * if や関数や eval を通ったあとに何が付いているかは、変数と同じ規則で、var-values.js が調べる
 */
(function (root) {
  'use strict';

  /** @typedef {(string | null)[]} Bodies その名前の中身の候補。null は、エイリアスが付いていないとき */
  /** @typedef {{ get: (name: string) => string | undefined, has: (name: string) => boolean }} Names 中身が 1 つに決まる名前 */
  /** @typedef {{ list: Bodies, sure: Bodies, map: Names, full: (text: string) => string, line: { text: string, names: string[] } | null, suffix: string }} Here
   * list は、そのコマンドの名前の候補。分からない中身になることもあれば、空。sure は、そのときも、分かるものだけを入れたもの。
   * full は、中身のはじめの言葉もエイリアスなら、それも置き換えたもの。line は、zsh の alias -g で付けた名前（names）を置き換えた、コマンドの全体。suffix は、alias -s の、名前の終わり */

  // 1 行目に bash と書いたスクリプトでは、shopt -s expand_aliases か posix の指定がなければ、エイリアスは働かない。sh や zsh では働く
  const OFF = /^#!(?:.*\/)?(?:env[ \t]+(?:-S[ \t]+)?)?(?:\S*\/)?bash\b(?!.*(?:\bexpand_aliases\b|\bposix\b))/;
  const plain = (/** @type {any} */ w) => Boolean(w) && !w.quoted && !w.dynamic && w.text === w.value;

  /**
   * values は、VarValues.of の答え。live は、はじめからエイリアスが働くシェルか
   * @param {any} values @param {boolean} live
   */
  function of(values, live) {
    const { aliases } = values;
    /** @type {Map<any, any>} エイリアスの中身を読んだものから、もとのコマンドへ */
    const origin = new Map();
    /** @type {Map<any, { on: boolean, kept: Map<string, { list: Bodies, lost: boolean }> }>} */
    const lines = new Map();
    /** @param {any} u @param {string} id */
    const look = (u, id) => {
      let own = lines.get(u);
      if (!own) { const on = aliases.live(u); lines.set(u, own = { on: on === null ? live : on, kept: new Map() }); }
      if (!own.on) return { list: [null], lost: false };
      let v = own.kept.get(id);
      if (!v) own.kept.set(id, v = aliases.at(id, u));
      return /** @type {{ list: Bodies, lost: boolean }} */ (v);
    };
    const { any } = aliases;
    const wide = any && aliases.names('galias:').length > 0, tail = any && aliases.names('salias:').length > 0;
    /** @param {any} node @returns {Here | null} */
    function at(node) {
      const w = node.words[0];
      if (!any || !w) return null;
      let from = node;
      while (origin.has(from)) from = origin.get(from);
      const u = aliases.line(from);
      if (!u) return null;
      const one = (/** @type {string} */ id) => { const v = look(u, id); return v.list.length === 1 && !v.lost && v.list[0] !== null ? v.list[0] : undefined; };
      const map = { get: (/** @type {string} */ name) => one(`alias:${name}`), has: (/** @type {string} */ name) => one(`alias:${name}`) !== undefined };
      let own = plain(w) ? look(u, `alias:${w.value}`) : { list: [null], lost: false };
      let suffix = '';
      const set = (/** @type {Bodies} */ l) => l.some((t) => t !== null);
      const end = tail && !set(own.list) && plain(w) ? /[^/]\.([^./]+)$/.exec(w.value) : null;
      if (end) {
        const v = look(u, `salias:${end[1]}`);
        if (set(v.list)) { own = { list: v.list.map((t) => (t === null ? t : `${t} ${w.text}`)), lost: v.lost }; suffix = end[1]; }
      }
      /** @type {{ text: string, names: string[] } | null} */
      let line = null;
      if (wide && !node.redirs.some((/** @type {any} */ r) => r.body)) {
        /** @type {string[]} */
        const names = [];
        const swap = (/** @type {any} */ x) => { const t = plain(x) ? one(`galias:${x.value}`) : undefined; if (t === undefined) return x.text; names.push(x.value); return t; };
        const all = [...node.assigns.map((/** @type {any} */ x) => ({ start: x.start, text: x.text })), ...node.words.map((/** @type {any} */ x) => ({ start: x.start, text: swap(x) })), ...node.redirs.map((/** @type {any} */ r) => ({ start: r.start, text: `${r.fdVar ? `{${r.fdVar}}` : r.fd === null ? '' : r.fd}${r.op}${r.target ? swap(r.target) : ''}` }))];
        if (names.length) line = { text: all.sort((x, y) => x.start - y.start).map((x) => x.text).join(' '), names };
      }
      const full = (/** @type {string} */ text) => {
        // 同じ名前は、2 度は置き換えない（alias ls='ls -F' など）
        for (const used = new Set([w.value]); ;) {
          const m = /^\s*([^\s=$\/`|&;()<>"'\\]+)(?=\s|$)/.exec(text);
          if (!m || used.has(m[1]) || !map.has(m[1])) return text;
          used.add(m[1]);
          text = map.get(m[1]) + text.slice(m[0].length);
        }
      };
      return !set(own.list) && !line && !own.lost ? null : { list: own.lost ? [] : own.list, sure: own.list, map, full, line, suffix };
    }
    return {
      at,
      any,
      // エイリアスの中身も、もとのコマンドと同じ行で読む
      follow: (/** @type {any} */ node, /** @type {any} */ inner) => root.ShellParse.eachSimple(inner, (/** @type {any} */ n) => { if (n !== node) origin.set(n, node); }),
    };
  }

  /**
   * 入力の at の所で効いていることのある名前と、中身の 1 つ目。補完で使う
   * @param {string} src at より前の文字 @param {any} zsh @param {boolean} live @returns {Map<string, string>}
   */
  function before(src, zsh, live) {
    /** @type {Map<string, string>} */
    const out = new Map();
    root.CommandList.read(src, (/** @type {any} */ x) => {
      const { aliases } = x.values();
      if (!x.asts.length || !aliases.any) return;
      const u = aliases.last();
      const on = aliases.live(u);
      if (!(on === null ? live : on)) return;
      for (const name of aliases.names('alias:')) { const t = aliases.at(`alias:${name}`, u).list.find((/** @type {string | null} */ v) => v !== null); if (t !== undefined) out.set(name, t); }
    }, zsh);
    return out;
  }

  root.AliasScope = { of, before, works: (/** @type {string} */ src) => !OFF.test(src) };
})(typeof window !== 'undefined' ? window : globalThis);
