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
  /** @typedef {{ list: Bodies, sure: Bodies, map: Names, full: (text: string) => string, line: { text: string, names: string[] } | null, suffix: string, hash: boolean }} Here
   * list は、そのコマンドの名前の候補。分からない中身になることもあれば、空。sure は、そのときも、分かるものだけを入れたもの。
   * full は、中身のはじめの言葉もエイリアスなら、それも置き換えたもの。line は、zsh の alias -g で付けた名前（names）を置き換えた、コマンドの全体。suffix は、alias -s の、名前の終わり */

  // 1 行目に bash と書いたスクリプトでは、shopt -s expand_aliases か posix の指定がなければ、エイリアスは働かない。sh や zsh では働く
  const OFF = /^#!(?:.*\/)?(?:env[ \t]+(?:-S[ \t]+)?)?(?:\S*\/)?bash\b(?!.*(?:\bexpand_aliases\b|\bposix\b))/;
  const works = (/** @type {string} */ src) => !OFF.test(src);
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
      // hash -p /bin/ls x で覚えさせた x。効く所のほかは、エイリアスと同じに読む
      let hash = false;
      if (!set(own.list) && !w.dynamic && !origin.has(node)) { own = aliases.hashed(w.value, node); hash = set(own.list); }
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
      return !set(own.list) && !line && !own.lost ? null : { list: own.lost ? [] : own.list, sure: own.list, map, full, line, suffix, hash };
    }
    return {
      at,
      any,
      // エイリアスの中身も、もとのコマンドと同じ行で読む
      follow: (/** @type {any} */ node, /** @type {any} */ inner) => root.ShellParse.eachSimple(inner, (/** @type {any} */ n) => { if (n !== node) origin.set(n, node); }),
    };
  }

  // 登録したエイリアスと、上の行の alias で付けたもの（alias-scope.js）を、中身に置き換えて読んだもの。エイリアスでなければ null
  /** @param {any} ctx @param {ShellSimple} node @returns {CommandInfo | null} */
  function info(ctx, node) {
    const { words } = node;
    if (!words.length) return null;
    const here = ctx.scope && ctx.scope.at(node);
    const used = ctx.aliasUsed.get(node) || [];
    // zsh の alias -g で付けた名前は、行のどこにあっても置き換わる
    if (here && here.line && !here.line.names.some((/** @type {string} */ t) => used.includes(t))) return whole(ctx, node, here.line);
    if (here && here.list.length && !used.includes(words[0].value)) {
      const own = ctx.aliases || new Map();
      const map = { get: (/** @type {string} */ k) => (here.map.has(k) ? here.map.get(k) : own.get(k)), has: (/** @type {string} */ k) => here.map.has(k) || own.has(k) };
      const list = here.list.filter((/** @type {string | null} */ t) => t !== null);
      const one = swapped(ctx, node, list[0], map, true, here.list.length > 1);
      if (one && here.suffix) /** @type {any} */ (one.alias).suffix = here.suffix;
      if (one && here.hash) /** @type {any} */ (one.alias).hash = true;
      // if の中で付けたもののように、効くかどうかや、中身が決まらないときは、どれも並べる
      if (one) for (const t of list.slice(1)) one.nested.push(.../** @type {any} */ (swapped(ctx, node, t, map, true, true)).nested);
      if (one && here.list.includes(null)) { const as = { ...node, redirs: [], assigns: [] }; one.nested.push({ type: 'command', start: words[0].start, end: words[words.length - 1].end, node: as, info: root.CommandAnalyze.read(as, ctx.funcs), note: '' }); }
      return one;
    }
    const w = words[0];
    if (!ctx.aliases || ctx.noAlias.has(node) || w.quoted || w.text !== w.value || used.includes(w.value) || ctx.funcs.has(w.value) || !ctx.aliases.has(w.value)) return null;
    return swapped(ctx, node, ctx.aliases.get(w.value), ctx.aliases, false, false);
  }
  /** @param {any} ctx @param {ShellSimple} node @param {{ text: string, names: string[] }} line @returns {CommandInfo} */
  function whole(ctx, node, { text, names }) {
    const { words } = node;
    const used = ctx.aliasUsed.get(node) || [];
    const result = root.ShellParse.parse(text, 0);
    root.ShellParse.eachSimple(result.ast, (/** @type {ShellSimple} */ n) => ctx.aliasUsed.set(n, [...used, ...names]));
    ctx.scope.follow(node, result.ast);
    const at = { start: words[0].start, end: words[words.length - 1].end };
    /** @type {any} */
    const nested = { type: 'script', ast: result.ast, errors: result.errors, detached: true, ...at, source: text, note: '', moved: [] };
    return { node: { ...node, redirs: [], assigns: [] }, name: null, nameWord: words[0], func: false, alias: /** @type {any} */ ({ name: names[0], text, source: text, count: words.length, here: true, many: false, line: names }), spec: null, path: [], sub: null, items: [{ type: 'name', ...at, word: words[0] }], opts: [], operands: [], nested: [nested], num: null, signal: null, afterDash: null };
  }
  // text は、はじめの名前の中身。here は、同じ入力の中で付けたものか。many は、候補がいくつかあるか
  /** @param {any} ctx @param {ShellSimple} node @param {string} text @param {{ get: (k: string) => string | undefined, has: (k: string) => boolean }} map @param {boolean} here @param {boolean} many @returns {CommandInfo} */
  function swapped(ctx, node, text, map, here, many) {
    const words = node.words;
    // 置き換えたあとに同じ名前が出てきても、もう一度は置き換えない（alias ls='ls -F' など）
    const used = ctx.aliasUsed.get(node) || [];
    const bodyOf = (/** @type {ShellWord} */ w) => (w && !w.quoted && w.text === w.value && !used.includes(w.value) && (here || !ctx.funcs.has(w.value)) ? map.get(w.value) : undefined);
    let source = text;
    let k = 1;
    // 中身が空白で終わっていると、次の語もエイリアスとして置き換わる（alias sudo='sudo ' など）
    for (let last = text; /\s$/.test(last) && bodyOf(words[k]) !== undefined; k++) {
      // ここに入る中身の、はじめの語もエイリアスなら置き換わる
      const inner = [words[k].value];
      last = /** @type {string} */ (bodyOf(words[k]));
      for (let m; (m = /^\s*([^\s$`=|&;()<>"'\\]+)(?=\s|$)/.exec(last)) && map.has(m[1]) && !inner.includes(m[1]) && !used.includes(m[1]); inner.push(m[1])) last = map.get(m[1]) + last.slice(m[0].length);
      source += last;
    }
    // あとに続く引数の、置き換えたあとの位置と、もとの位置
    const moved = [];
    for (const w of words.slice(k)) {
      if (!/\s$/.test(source)) source += ' ';
      moved.push({ from: source.length, to: w.start, length: w.text.length });
      source += w.text;
    }
    const result = root.ShellParse.parse(source, 0);
    root.ShellParse.eachSimple(result.ast, (/** @type {ShellSimple} */ n) => ctx.aliasUsed.set(n, [...used, words[0].value]));
    if (ctx.scope) ctx.scope.follow(node, result.ast);
    const at = { start: words[0].start, end: words[0].end };
    /** @type {any} */
    const nested = { type: 'script', ast: result.ast, errors: result.errors, detached: true, ...at, source, note: '', moved };
    return { node, name: null, nameWord: words[0], func: false, alias: { name: words[0].value, text, source, count: k, here, many }, spec: null, path: [], sub: null, items: [{ type: 'name', ...at, word: words[0] }], opts: [], operands: [], nested: [nested], num: null, signal: null, afterDash: null };
  }

  /**
   * エイリアスを置き換えながら、コマンドを読む。own は、ユーザーが登録したエイリアス。funcs には、eval の中で作った関数を足す。
   * infoOf はコマンドの読み取り結果、infos は読んだものの控え、noAlias はエイリアスの働かないコマンドを入れる所
   * @param {any[]} asts @param {string} src @param {Map<string, any>} funcs @param {Names | null} [own]
   * @returns {{ infoOf: (node: any) => CommandInfo, infos: Map<any, CommandInfo>, noAlias: Set<any> }}
   */
  function reader(asts, src, funcs, own = null) {
    const { read } = root.CommandAnalyze;
    /** @type {any} */
    const ctx = { funcs, aliases: own, noAlias: new Set(), aliasUsed: new Map() };
    /** @type {Map<any, CommandInfo>} 置き換えずに読んだもの */
    const early = new Map();
    // alias ls="$x -l" の $x は、置き換えずに読んだものから、値を調べる
    if (/\b(?:alias|eval|hash)\b/.test(src)) {
      const infoAt = (/** @type {any} */ x) => { let i = early.get(x); if (!i) { i = read(x, funcs); early.set(x, i); } return i; };
      const { commands, values } = root.CommandList.gathered(asts, () => root.CommandList.collect(asts, { infoOf: infoAt, infos: early, funcs }));
      const scope = of(values, works(src));
      if (scope.any) ctx.scope = scope;
      // eval の中で作った関数も、同じ名前のコマンドより先に使われる
      const evals = root.CommandList.evalsOf(commands);
      const more = evals.length ? root.CommandList.functionsOf(evals) : new Map();
      for (const [name, at] of more) if (!funcs.has(name)) funcs.set(name, at);
      if (more.size) for (const [n, i] of early) if (more.has(i.name)) early.delete(n);
    }
    /** @type {Map<any, CommandInfo>} */
    const infos = new Map();
    const infoOf = (/** @type {any} */ node) => {
      let i = infos.get(node);
      if (!i) { i = /** @type {CommandInfo} */ (info(ctx, node) || early.get(node) || read(node, funcs)); infos.set(node, i); }
      return i;
    };
    return { infoOf, infos, noAlias: ctx.noAlias };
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

  root.AliasScope = { of, reader, before, works };
})(typeof window !== 'undefined' ? window : globalThis);
