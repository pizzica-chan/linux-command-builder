/*
 * 書いたコマンドを、sudo や bash -c、$( ) の中で動くものまで、すべて集める。PowerShell 版と同じファイル。
 *   collect   木をたどって集める
 *   settle    エラーになって動かないものに、印（dead）を付ける
 *   wordsOf   変数の入った言葉を、シェルと同じように、値に置き換えて分けた並び
 *   expand    値の分かる変数を、すべて置き換えた形で、fn に渡す。bash $o や $c のように、値で動きが変わるものを、書いてあるとおりのものと同じに調べる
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

  // 値に置き換えないもの。[ $x = a ] は、書いた人の調べたいことを見せる
  const AS_IS = /^(?:\[|test|export|local|declare|typeset|readonly|unset|eval|integer|float)$/;
  // . ./c.sh や eval "$x" のように、中で変数の値を変えるかもしれず、中身の読めないものがあるか
  /** @param {any[]} commands */
  const unread = (commands) => commands.some((c) => /^(?:source|\.)$/.test(c.info.name || '') || c.info.name === 'eval' && c.info.operands.some((/** @type {any} */ o) => o.word.dynamic));
  const SHELLS = /^(?:sh|bash|dash|zsh|ksh)$/;
  const ROUNDS = 20; // 値の候補を、いくつまで調べるか
  /** @typedef {{ words: any[], swaps: { word: any, list: string[] }[], rest: { word: any, list: string[][], lost: boolean }[] }} Plan rest は、変数のまま見せたもの */
  /**
   * 置き換えるのは、値が空、いくつかの言葉、オプション、コマンドやサブコマンドの名前のとき。ファイルの名前などは、変数のまま見せる。
   * 候補がいくつかあれば、plans に 1 つずつ入れる。ほかの値や、分からない値になることもあれば、変数のままの形も入れる。
   * calm なら、; や | や引用符の入った値は、変数のまま見せる。kept は、もう変数のままと決めた言葉。置き換えるものがなければ null
   * @param {FoundCommand} c @param {any} values @param {boolean} [calm] @param {Set<any>} [kept] @returns {Plan[] | null}
   */
  function wordsOf(c, values, calm = false, kept = new Set()) {
    const { node, info } = c;
    if (info.alias || AS_IS.test(info.name || '') || !calm && /^(?:echo|printf|print)$/.test(info.name || '') || !node.words.some((/** @type {any} */ w) => w.dynamic && !kept.has(w))) return null;
    const heads = new Set();
    // git $s の $s のように、サブコマンドを書く所。値は、その親の辞書
    /** @type {Map<any, any>} */
    const verbs = new Map();
    const mark = (/** @type {any} */ i) => {
      heads.add(i.nameWord);
      const at = i.sub || i.spec;
      const first = at && at.subMap && i.items.find((/** @type {any} */ x) => /^(?:arg|unknown|unknownsub)$/.test(x.type) && x.word && !/^-/.test(x.word.value));
      if (first && first.word.dynamic) verbs.set(first.word, at);
      for (const n of i.nested) if (n.type === 'command') mark(n.info);
    };
    mark(info);
    const inScript = Boolean(c.parent) && /** @type {any} */ (c.parent).info.nested.some((/** @type {any} */ n) => n.type === 'script');
    // bash -c '$c' のように、そのまま渡したものから見えるのは、その中で決めた変数と、export した変数だけ
    /** @type {string[]} */
    const outside = [];
    for (let up = c.parent; up; up = up.parent) if (/^(?:ssh|su)$/.test(up.info.name || '') || SHELLS.test(up.info.name || '')) for (const w of up.node.words) if (w.quoted && !w.dynamic) outside.push(w.value);
    const hidden = (/** @type {any} */ w) => {
      const code = outside.find((v) => v.includes(w.text));
      if (code === undefined) return false;
      return [...w.text.matchAll(/\$\{?[!#]?(\w+|[@*])/g)].some(([, n]) => !/^[A-Za-z_]\w*$/.test(n) || !new RegExp(`(?<![\\w$])${n}(?:\\+?=|\\[|\\s+in\\b)|\\b(?:read|mapfile|readarray)\\b[^;|&\\n]*\\b${n}\\b`).test(code));
    };
    // bash -c '"$@"' _ rm -rf / の "$@" と $1 は、後ろに書いた言葉
    const passed = (/** @type {any} */ w) => {
      const m = /^"?\$\{?([1-9]|@)\}?"?$/.exec(w.text);
      const own = m && c.parent && SHELLS.test(c.parent.info.name || '') ? c.parent.node.words : [];
      const at = own.findIndex((/** @type {any} */ x) => x.quoted && !x.dynamic && x.value.includes(w.text));
      const rest = own.slice(at + 2);
      if (!m || at < 0 || !rest.length || rest.some((/** @type {any} */ x) => x.dynamic || x.glob) || /\b(?:shift|set)\b/.test(own[at].value)) return null;
      const list = (m[1] === '@' ? rest : rest.slice(+m[1] - 1, +m[1])).map((/** @type {any} */ x) => x.value);
      return list.length ? [w.quoted ? list : list.flatMap((/** @type {string} */ t) => t.split(/\s+/)).filter(Boolean)] : null;
    };
    /** @type {any} */
    let verb = null;
    const plain = (/** @type {string} */ t) => /^[\w@%+=:,.\/-]+$/.test(t);
    // 言葉ごとの、置き換える値の候補。null は、変数のまま
    const parts = node.words.map((/** @type {any} */ w) => {
      verb = verbs.get(w) || verb;
      const all = !w.dynamic || kept.has(w) ? null : outside.length && hidden(w) ? { list: passed(w) || [], lost: false } : values.pieces(w, c);
      if (!all || !all.list.length) {
        if (verb && !/^-/.test(w.value)) verb = w.dynamic || !verb.subMap ? null : root.CommandDict.subOf(verb, w.value);
        return { w, list: [null], rest: null };
      }
      const from = verb;
      const subs = from && from.subMap ? all.list.map((/** @type {string[]} */ l) => l.length && root.CommandDict.subOf(from, l[0])) : [];
      // bash -c "$c" の値は、; や | も、もう一度シェルが読む。記号のない値だけにする
      const own = all.list.filter((/** @type {string[]} */ l, /** @type {number} */ k) => (l.length !== 1 || /^[-+]./.test(l[0]) || heads.has(w) && l[0] || subs[k]) && !((inScript || calm) && !l.every(plain)));
      verb = subs.find(Boolean) || null;
      const rest = all.list.filter((/** @type {string[]} */ l) => !own.includes(l));
      const more = all.lost || rest.length > 0;
      return { w, list: [...own, ...(more || !own.length ? [null] : [])], rest: more && own.length ? { word: w, list: rest, lost: all.lost } : null };
    });
    const rounds = Math.min(ROUNDS, Math.max(...parts.map((p) => p.list.length)));
    /** @type {Plan[]} */
    const plans = [];
    for (let k = 0; k < rounds; k++) {
      /** @type {Plan} */
      const plan = { words: [], swaps: [], rest: [] };
      for (const { w, list: each, rest } of parts) {
        // 候補が多すぎるときも、変数のままの形は、最後に調べる
        const list = rounds < each.length && k === rounds - 1 && rest ? null : each[k % each.length];
        if (!list) { plan.words.push(w); if (rest) plan.rest.push(rest); continue; }
        plan.swaps.push({ word: w, list });
        for (const t of list) {
          const bare = /^[\w@%+=:,.\/*?-]+$/.test(t);
          plan.words.push({ type: 'word', parts: [{ type: 'text', value: t, start: w.start, end: w.end }], value: t, text: bare ? t : `'${t.replace(/'/g, "'\\''")}'`, dynamic: false, quoted: !bare, glob: bare && !w.quoted && /[*?]/.test(t), start: w.start, end: w.end, swapped: true });
        }
      }
      // 前の言葉がすべて空で、次も変数のとき（$doit $cmd "$f"）は、それが動くとは言えないので、もとのまま
      if (!plan.words.length || plan.words[0] !== node.words[0] && plan.words[0].dynamic) { plans.push({ words: node.words, swaps: [], rest: [] }); continue; }
      plans.push(plan);
    }
    return plans.some((p) => p.swaps.length) ? plans : null;
  }
  /** @template {{ asts: any[], src: string, commands: FoundCommand[], infoOf: (n: any) => CommandInfo, values: () => any }} T
   * @param {T} x @param {(x: T) => void} fn @param {boolean} [calm] @param {number} [deep] @param {Set<any>} [kept] */
  function expand(x, fn, calm = false, deep = 0, kept = new Set()) {
    // 中のコマンドは、外側のコマンドを読み直すと、作り直される
    const own = x.commands.filter((c) => !c.dead && !(c.parent && c.parent.info.nested.some((n) => n.type === 'command' && n.node === c.node)) && c.node.words.some((/** @type {any} */ w) => w.dynamic && !kept.has(w)));
    /** @type {{ c: FoundCommand, to: Plan[] }[]} */
    const first = [];
    if (deep < 3) for (const c of own) { const to = wordsOf(c, x.values(), calm, kept); if (to) first.push({ c, to }); }
    if (!first.length) { fn(x); return; }
    // 読めないものが、値を変えるかもしれないので、もとの形も調べる
    if (unread(x.commands)) fn(x);
    // 長いスクリプトでは、候補を調べる数を減らす
    const rounds = Math.min(Math.max(4, Math.floor(20000 / x.commands.length)), Math.max(...first.map((s) => s.to.length)));
    const funcs = functionsOf(x.asts);
    const before = first.map(({ c }) => ({ node: c.node, words: c.node.words, foreign: c.info.foreign }));
    for (let k = 0; k < rounds; k++) {
      const plans = first.map(({ to }) => to[k % to.length]);
      const left = new Set([...kept, ...plans.flatMap((p) => p.words.filter((w) => w.dynamic))]);
      try {
        /** @type {Map<any, CommandInfo>} */
        const infos = new Map();
        before.forEach((b, i) => { b.node.words = [...plans[i].words]; const info = readInfo(b.node, funcs); if (b.foreign) info.foreign = b.foreign; infos.set(b.node, info); });
        const infoOf = (/** @type {any} */ n) => infos.get(n) || x.infoOf(n);
        const commands = collect(x.asts, { infoOf, infos, funcs });
        settle(commands, brokenBlocks(x.asts, x.src));
        /** @type {any} */
        let known = null;
        expand({ ...x, commands, infoOf, values: () => known || (known = root.VarValues.of(x.asts, commands)) }, fn, calm, deep + 1, left);
      } finally { for (const b of before) b.node.words = b.words; }
    }
  }

  // 値に置き換えると動きが変わるコマンドに、置き換えたあとの形（runs）を付ける。sudo $c の $c のように、その中のものには、covered を付ける
  /** @param {{ asts: any[], src: string, commands: FoundCommand[], infoOf: (n: any) => CommandInfo, values: () => any }} x */
  function runsOf(x) {
    const at = new Map(x.commands.map((c) => [c.node, c]));
    const words = new Map(x.commands.map((c) => [c.node, c.node.words]));
    expand(x, (y) => {
      if (y.commands === x.commands) return;
      for (const c of y.commands) {
        /** @type {any} */
        let top = null;
        for (let up = /** @type {any} */ (c); up; up = up.parent) if (at.has(up.node) && words.get(up.node) !== up.node.words) top = at.get(up.node);
        if (top) (top.runs = top.runs || []).push({ ...c, node: { ...c.node } });
      }
    }, true);
    for (const c of x.commands) for (let up = c.parent; up; up = up.parent) if (up.runs) { c.covered = true; break; }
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

  root.CommandList = { functionsOf, collect, brokenBlocks, settle, wordsOf, expand, runsOf, unread, read };
})(typeof window !== 'undefined' ? window : globalThis);
