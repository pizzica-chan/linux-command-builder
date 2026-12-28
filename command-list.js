/*
 * 書いたコマンドを、sudo や bash -c、$( ) の中で動くものまで、すべて集める。PowerShell 版と同じファイル。
 *   collect   木をたどって集める
 *   settle    エラーになって動かないものに、印（dead）を付ける
 *   read      文字列を読んで、注意（risk.js）を調べるのに要るものを、fn に渡す。説明の文は作らない
 */
(function (root) {
  'use strict';

  const { read: readInfo, wrapAt, analyze } = root.CommandAnalyze;

  // その入力の中で作った関数の名前と、wrapAt の番号。同じ名前で違うものを 2 つ作っていれば、番号は null
  /** @param {any[]} asts @param {Map<string, number | null>} [funcs] @returns {Map<string, number | null>} */
  function functionsOf(asts, funcs = new Map()) {
    for (const ast of asts) root.ShellParse.eachFunction(ast, (/** @type {any} */ f) => { for (const w of f.names || (f.name ? [f.name] : [])) { const at = wrapAt(f); funcs.set(w.value, funcs.has(w.value) && funcs.get(w.value) !== at ? null : at); } });
    return funcs;
  }

  /**
   * infos は、中で動くコマンドの読み取り結果を入れておくもの。noAlias には、エイリアスの働かないコマンドを入れる
   * @param {any[]} asts @param {{ infoOf: (n: any) => CommandInfo, infos: Map<any, CommandInfo>, funcs: Map<string, number | null>, noAlias?: Set<any> | null }} x @returns {FoundCommand[]}
   */
  function collect(asts, { infoOf, infos, funcs, noAlias = null }) {
    /** @type {any[]} */
    const commands = [];
    // 1 本のパイプラインのコマンドの並び。長いと、コマンドごとに作り直すのは重い
    const lines = new Map();
    const lineOf = (/** @type {any} */ p) => {
      if (!lines.has(p)) { const line = p.cmds.map((/** @type {any} */ x) => (x.type === 'simple' ? { node: x, info: infoOf(x) } : null)); lines.set(p, { line, group: line.filter(Boolean) }); }
      return lines.get(p);
    };
    const go = (/** @type {any} */ node, /** @type {any} */ parent, /** @type {any} */ detached) => {
      root.ShellParse.eachSimple(node, (/** @type {any} */ n) => {
        const info = infoOf(n);
        const { line, group } = n.pipeline ? lineOf(n.pipeline) : { line: [], group: [] };
        const prev = line[n.pipeIndex - 1] || null;
        const own = { node: n, info, parent, detached, escaped: n.escaped, prev, next: Boolean(line.length > n.pipeIndex + 1 || (parent && parent.next && !n.pipeline)), group };
        commands.push(own);
        const nest = (/** @type {any} */ i, /** @type {any} */ p) => {
          for (const x of i.nested) {
            if (x.type === 'command') {
              infos.set(x.node, x.info);
              // 広げた語が入っていれば、もとの語に戻した形でも読んでおく
              if (x.node.words.some((/** @type {ShellWord} */ w) => w.from)) x.info.raw = analyze({ ...x.node, words: x.node.words.map((/** @type {ShellWord} */ w) => w.from || w).filter((/** @type {ShellWord} */ w, /** @type {number} */ k, /** @type {ShellWord[]} */ l) => w !== l[k - 1]) }, funcs);
              const c = { node: x.node, info: x.info, parent: p, detached, escaped: p.escaped, prev: null, next: p.next, group: [] };
              commands.push(c);
              nest(x.info, c);
            } else {
              // bash -c や ssh の中では、エイリアスは働かない
              if (noAlias && !i.alias && !/^(?:eval|trap|alias)$/.test(i.name || '')) root.ShellParse.eachSimple(x.ast, (/** @type {ShellSimple} */ y) => noAlias.add(y));
              go(x.ast, p, detached || x.detached);
            }
          }
        };
        nest(info, own);
      });
    };
    for (const ast of asts) go(ast, null, false);
    return commands;
  }

  // { …; } > {a,b} や done > *.txt のように、まとまりの出力先が 1 つに決まらない書き方のもの
  /** @param {any[]} asts @param {string} src @returns {{ start: number, redir: ShellRedir }[]} */
  function brokenBlocks(asts, src) {
    /** @type {{ start: number, redir: ShellRedir }[]} */
    const out = [];
    if (!/[<>]&|[<>][ \t]*[^\s;|&<>]*[{*?[]/.test(src)) return out;
    const seen = new Set();
    const go = (/** @type {any} */ n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type && n.type !== 'simple' && Array.isArray(n.redirs)) for (const r of n.redirs) if (r.broken || r.literal || r.target && r.target.glob) out.push({ start: n.start, redir: r });
      for (const v of Object.values(n)) go(v);
    };
    asts.forEach(go);
    return out;
  }

  // 動かないものに、dead を付ける。中のものも動かない
  /** @param {any[]} commands @param {{ start: number, redir: ShellRedir }[]} blocks */
  function settle(commands, blocks) {
    for (const c of commands) {
      if (!c.info.alias && c.info.spec && root.CommandDict.failOf(c.info)) c.dead = 'fail';
      // sh -c の中など、別の文字列として読んだものは、外側のコマンドの位置で見る
      let outer = c;
      while (outer.detached && outer.parent) outer = outer.parent;
      if (blocks.some((b) => b.redir.broken && outer.node.start >= b.start && outer.node.end <= b.redir.start)) c.dead = 'redir';
      for (let up = c; up && c.dead !== 'redir'; up = up.parent) if (up.node.redirs.some((/** @type {ShellRedir} */ r) => r.broken)) c.dead = 'redir';
    }
    // bash -n -c '…' は、文法を調べるだけで、動かさない
    for (const c of commands) if (root.ShellParse.isDry(c.info)) {
      const off = new Set();
      for (const n of c.info.nested) if (n.type === 'script') root.ShellParse.eachSimple(n.ast, (/** @type {ShellSimple} */ s) => off.add(s));
      for (const x of commands) if (off.has(x.node)) x.dead = 'check';
    }
    for (const c of commands) for (let up = c.parent; up && !c.dead; up = up.parent) if (up.dead) c.dead = up.dead;
  }

  /** zsh は、どちらの書き方で読むか。null なら、中身から決める
   * @param {string} src @param {(x: { asts: any[], src: string, commands: FoundCommand[], infoOf: (n: any) => CommandInfo, values: () => any }) => void} fn @param {boolean | null} [zsh] */
  function read(src, fn, zsh = null) {
    const top = root.ShellParse.parse(src, 0, zsh);
    root.ShellParse.within(Boolean(top.zsh), () => {
      const asts = top.ast ? [top.ast] : [];
      const funcs = functionsOf(asts);
      /** @type {Map<any, CommandInfo>} */
      const infos = new Map();
      const infoOf = (/** @type {any} */ n) => { let i = infos.get(n); if (!i) { i = readInfo(n, funcs); infos.set(n, i); } return i; };
      const commands = collect(asts, { infoOf, infos, funcs });
      settle(commands, brokenBlocks(asts, src));
      /** @type {any} */
      let known = null;
      fn({ asts, src, commands, infoOf, values: () => known || (known = root.VarValues.of(asts, commands)) });
    });
  }

  root.CommandList = { functionsOf, collect, brokenBlocks, settle, read };
})(typeof window !== 'undefined' ? window : globalThis);
