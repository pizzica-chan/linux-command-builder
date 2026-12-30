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
  // eval の中身
  const evalsOf = (/** @type {any[]} */ commands) => commands.filter((c) => c.info.name === 'eval').flatMap((c) => c.info.nested.filter((/** @type {any} */ n) => n.type === 'script').map((/** @type {any} */ n) => n.ast));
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
        // curl … | sh の sh がエイリアスなら、置き換えたあとのはじめのコマンドが受け取る
        const prev = line[n.pipeIndex - 1] || (!n.pipeIndex && parent && parent.info.alias && node.items && node.items[0].node.cmds[0] === n ? parent.prev : null);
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
      if (seen.has(n)) return;
      seen.add(n);
      if (n.type && n.type !== 'simple' && Array.isArray(n.redirs)) for (const r of n.redirs) if (r.broken || r.literal || r.target && r.target.glob) out.push({ start: n.start, redir: r });
      for (const k in n) { const v = n[k]; if (v && typeof v === 'object') go(v); }
    };
    asts.forEach(go);
    return out;
  }

  // 動かないものに、dead を付ける。中のものも動かない
  /** @param {any[]} commands @param {{ start: number, redir: ShellRedir }[]} blocks @param {() => any} [values] */
  function settle(commands, blocks, values) {
    for (const c of commands) {
      if (!c.info.alias && c.info.spec && root.CommandDict.failOf(c.info)) c.dead = 'fail';
      // sh -c の中など、別の文字列として読んだものは、外側のコマンドの位置で見る
      let outer = c;
      while (outer.detached && outer.parent) outer = outer.parent;
      if (blocks.some((b) => b.redir.broken && outer.node.start >= b.start && outer.node.end <= b.redir.start)) c.dead = 'redir';
      for (let up = c; up && c.dead !== 'redir'; up = up.parent) if (up.node.redirs.some((/** @type {ShellRedir} */ r) => r.broken)) c.dead = 'redir';
    }
    // x=ls; [ $x = rm ] && $x のように、条件が成り立たないので、動かないもの
    if (values) {
      const headed = (/** @type {any} */ c) => Boolean(c.node.words[0] && c.node.words[0].dynamic);
      /** @type {Map<any, any[]>} */
      const inside = new Map();
      for (const c of commands) if (c.parent) inside.set(c.parent, [...inside.get(c.parent) || [], c]);
      // sudo $y や bash -c "$y -rf /" のように、中のコマンドの名前がすべて変数のものも、同じに見る
      const told = (/** @type {any} */ c) => headed(c) || c.info.name === 'eval' && c.info.operands.some((/** @type {any} */ o) => o.word.dynamic) || (inside.get(c) || []).length > 0 && (inside.get(c) || []).every(headed);
      for (const c of commands) if (!c.dead && told(c)) { const by = values().never(c); if (by) { c.dead = 'never'; /** @type {any} */ (c.info).never = by; } }
    }
    // bash -n -c '…' は、文法を調べるだけで、動かさない
    for (const c of commands) if (root.ShellParse.isDry(c.info)) {
      const off = new Set();
      for (const n of c.info.nested) if (n.type === 'script') root.ShellParse.eachSimple(n.ast, (/** @type {ShellSimple} */ s) => off.add(s));
      for (const x of commands) if (off.has(x.node)) x.dead = 'check';
    }
    // readonly -f で変えられなくした関数の、作り直しの中身
    if (values && commands.some((c) => /^(?:readonly|declare|typeset)$/.test(c.info.name || '') && c.node.words.some((/** @type {any} */ w) => /^-\w*f/.test(w.value)))) {
      const off = new Set();
      for (const f of values().refused()) root.ShellParse.eachSimple(f, (/** @type {ShellSimple} */ s) => off.add(s));
      for (const x of commands) if (off.has(x.node)) x.dead = 'check';
    }
    for (const c of commands) for (let up = c.parent; up && !c.dead; up = up.parent) if (up.dead) c.dead = up.dead;
  }

  // 値に置き換えないもの。[ $x = a ] は、書いた人の調べたいことを見せる
  const AS_IS = /^(?:\[|test|export|local|declare|typeset|readonly|unset|integer|float)$/;
  // . ./c.sh や eval "$x" のように、中で変数の値を変えるかもしれず、中身の読めないものがあるか
  /** @param {any[]} commands @param {() => any} values */
  const unread = (commands, values) => unreadOf(commands, values).length > 0;
  /** @param {any[]} commands @param {() => any} values @returns {any[]} */
  const unreadOf = (commands, values) => commands.filter((c) => (/^(?:source|\.)$/.test(c.info.name || '') || c.info.name === 'eval' && c.info.operands.some((/** @type {any} */ o) => o.word.dynamic) && !c.info.nested.length) && !values().heard(c.node));
  // eval "$c" の中身が 1 つに決まるなら、書いてあるものと同じように、中のコマンドも集める。lists は、もう一度集める関数。返すのは、集めたものと、変数の値
  /** @param {any[]} asts @param {() => FoundCommand[]} gather @returns {{ commands: FoundCommand[], values: any }} */
  function gathered(asts, gather) {
    let commands = gather();
    let values = null;
    for (let k = 0; k < 4 && (!values || k < 3); k++) {
      values = root.VarValues.of(asts, commands);
      const news = commands.filter((c) => c.info.name === 'eval' && !c.info.nested.length && values.evaled(c.node));
      if (!news.length) break;
      for (const c of news) {
        const { text, ast } = values.evaled(c.node);
        const at = { start: c.info.operands[0].start, end: c.info.operands[c.info.operands.length - 1].end };
        /** @type {any} */ (c.info).evaled = text;
        c.info.nested.push(/** @type {any} */ ({ type: 'script', ast, errors: [], detached: true, ...at, source: text, note: '' }));
      }
      commands = gather();
      values = null;
    }
    return { commands, values: values || root.VarValues.of(asts, commands) };
  }
  const SHELLS = root.ShellParse.SHELL;
  const ROUNDS = 100; // 値の候補の組み合わせを、いくつまで調べるか
  const WORLDS = 4; // 長いスクリプトで、変数の値を、いくつまで調べ直すか
  const PAIRS = 3000; // 動きの種類の組み合わせを、いくつまで並べるか
  const WIDE = 400; // ROUNDS に入らないとき、危ないものを探すために、いくつまで見るか
  // key は、どの変数の何番目の候補か。way は、通ったことにした if や case の道。rest は、変数のまま見せたもの
  /** @typedef {{ words: any[], swaps: { word: any, list: string[] }[], rest: { word: any, list: string[][], lost: boolean }[], key?: Map<string, number>, way?: Map<any, any> }} Plan */
  // 多すぎるときに、most 個を残す。違う言葉になるものを先に、その中では危ないものを先にする。
  // 1 つずつ単独で読んだときの注意で決めるので、要約と注意で同じものが残る。読む文字の数が SCORED を超えたら、残りは並んでいた順
  const SCORED = 60000;
  /** @type {Map<string, number>} */
  const scores = new Map();
  let spent = 0;
  let scoring = false;
  /** @template T @param {T[]} list @param {number} most @param {(x: T) => string} textOf @returns {T[]} */
  function riskiest(list, most, textOf) {
    if (list.length <= most) return list;
    if (scoring) return list.slice(0, most);
    const score = (/** @type {string} */ text) => {
      const has = scores.get(text);
      if (has !== undefined) return has;
      if (spent > SCORED) return 0;
      spent += text.length + 40;
      const w = root.CommandRisk.warnings(text);
      const n = w.some((/** @type {any} */ y) => y.level === 'danger') ? 2 : Number(w.length > 0);
      if (scores.size > 20000) scores.clear();
      scores.set(text, n);
      return n;
    };
    const seen = new Set();
    scoring = true;
    try {
      const all = list.map((x) => { const text = textOf(x); const again = seen.has(text); seen.add(text); return { x, n: again ? -1 : score(text) }; });
      return all.sort((p, q) => q.n - p.n).slice(0, most).map(({ x }) => x);
    } finally { scoring = false; }
  }
  // 辞書にある名前と、記号の入った言葉のほかは、どれも同じ「知らない言葉」として見る
  /** @type {Set<string> | null} */
  let subs = null;
  const kindOf = (/** @type {string} */ t) => {
    if (!/^\w+$/.test(t)) return t;
    if (!subs) {
      const all = subs = new Set();
      const go = (/** @type {any} */ s) => { if (s && s.subMap) for (const [k, v] of s.subMap) { if (all.has(k) && !v.subMap) continue; all.add(k); go(v); } };
      for (const s of root.CommandDict.COMMANDS.values()) go(s);
    }
    return root.CommandDict.COMMANDS.has(t) || root.ShellScan.runner(t) || subs.has(t) || /^\d+$/.test(t) ? t : '?';
  };
  /** 数だけの組み合わせ。はじめに、どの候補も 1 回は出るように並べ、そのあとに、残りの組み合わせを並べる
   * kinds は、候補ごとの、動きの種類。同じ種類の候補は、1 つずつを先に組み合わせる。知らない名前ばかりが並んでいても、危ない組み合わせを早く見つけるため
   * @param {number[]} sizes @param {number} most @param {string[][] | null} [kinds] @returns {number[][]} */
  function mixes(sizes, most, kinds = null) {
    const all = sizes.reduce((a, b) => Math.min(a * b, 1e6), 1);
    /** @type {Map<string, number[]>} */
    const out = new Map();
    const add = (/** @type {number[]} */ l) => { if (out.size < most) out.set(l.join(), l); };
    for (let k = 0; k < Math.max(...sizes, 1); k++) add(sizes.map((n) => k % n));
    if (kinds) {
      const firsts = kinds.map((l) => l.map((_, i) => i).filter((i) => l.indexOf(l[i]) === i));
      const every = firsts.reduce((a, l) => Math.min(a * l.length, 1e6), 1);
      most = Math.max(most, Math.min(every, PAIRS) + Math.max(...sizes, 1));
      if (every < all) for (const l of mixes(firsts.map((x) => x.length), Math.min(every, PAIRS))) add(l.map((k, i) => firsts[i][k]));
    }
    // 途中で打ち切っても偏らないように、飛び飛びに進む。all と、1 のほかに同じ約数のない数なら、すべてを 1 回ずつ通る
    const gcd = (/** @type {number} */ a, /** @type {number} */ b) => { while (b) [a, b] = [b, a % b]; return a; };
    let stride = Math.max(1, Math.floor(all * 0.618));
    while (gcd(stride, all) !== 1) stride++;
    for (let k = 0; k < all && out.size < Math.min(all, most); k++) { let rest = k * stride % all; add(sizes.map((n) => { const i = rest % n; rest = Math.floor(rest / n); return i; })); }
    return [...out.values()];
  }
  /**
   * 置き換えるのは、値が空、いくつかの言葉、オプション、コマンドやサブコマンドの名前のとき。ファイルの名前などは、変数のまま見せる。
   * 候補がいくつかあれば、plans に、組み合わせを 1 つずつ入れる。同じ変数は同じ値にし、if の片方の道だけの値どうしは組み合わせない。ほかの値や、分からない値になることもあれば、変数のままの形も入れる。
   * calm なら、; や | や引用符の入った値は、変数のまま見せる。kept は、もう変数のままと決めた言葉。置き換えるものがなければ null
   * @param {FoundCommand} c @param {any} values @param {boolean} [calm] @param {Set<any>} [kept] @returns {Plan[] | null}
   */
  function wordsOf(c, values, calm = false, kept = new Set()) {
    const { node, info } = c;
    if (info.alias || AS_IS.test(info.name || '') || !calm && /^(?:echo|printf|print|eval)$/.test(info.name || '') || !node.words.some((/** @type {any} */ w) => w.dynamic && !kept.has(w))) return null;
    const heads = new Set(), codes = new Set();
    // git $s の $s のように、サブコマンドを書く所。値は、その親の辞書
    /** @type {Map<any, any>} */
    const verbs = new Map();
    const mark = (/** @type {any} */ i) => {
      heads.add(i.nameWord);
      // emulate $s -c '…' の $s で、中の読み方が変わる
      if (i.name === 'emulate' && i.operands[0] && i.node.words.some((/** @type {any} */ w) => /^-[A-Za-z]*c/.test(w.value))) heads.add(i.operands[0].word);
      // eval "$c" の値は、丸ごとがコマンドになる
      if (i.name === 'eval' && !i.nested.length) for (const o of i.operands) if (o.word.dynamic) { heads.add(o.word); codes.add(o.word); }
      // rg --pre $x の値も、動かすプログラムの名前
      for (const o of i.opts) if (o.opt.arg && root.RiskRules.STARTS.test(o.opt.arg.kind) && o.valueWord && o.valueWord.dynamic) { heads.add(o.valueWord); codes.add(o.valueWord); }
      const at = i.sub || i.spec;
      const first = at && at.subMap && i.items.find((/** @type {any} */ x) => /^(?:arg|unknown|unknownsub)$/.test(x.type) && x.word && !/^-/.test(x.word.value));
      if (first && first.word.dynamic) verbs.set(first.word, at);
      for (const n of i.nested) if (n.type === 'command') mark(n.info);
    };
    mark(info);
    // 外側で先に置き換わる " " の中だけ。' ' の中は、いつもと同じに読む
    const inScript = Boolean(c.parent) && /** @type {any} */ (c.parent).info.nested.some((/** @type {any} */ n) => n.type === 'script' && /** @type {any} */ (c.parent).node.words.some((/** @type {any} */ w) => w.dynamic && w.start < n.end && w.end > n.start));
    // bash -c '$1' のように、そのまま渡したものの $1 は、外の $1 ではない。名前の付いた変数は、var-values.js が、export したかを見て決める
    /** @type {string[]} */
    const outside = [];
    for (let up = c.parent; up; up = up.parent) if (/^(?:ssh|su)$/.test(up.info.name || '') || SHELLS.test(up.info.name || '')) for (const w of up.node.words) if (w.quoted && !w.dynamic) outside.push(w.value);
    const hidden = (/** @type {any} */ w) => outside.some((v) => v.includes(w.text)) && /\$\{?[!#]?(?:\d|[@*])/.test(w.text);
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
    const plain = (/** @type {string} */ t) => /^[\w@%+=:,.\/-]*$/.test(t);
    // 言葉ごとの、置き換える値の候補。null は、変数のまま
    // verb は、次の言葉がサブコマンドになりうる辞書。docker $a $b の $b は、$a の候補のどれのサブコマンドでもよい
    let apart = false; // 関数の呼び出しごとに、分けて調べているか
    const partsOf = () => { /** @type {any[]} */ let verb = []; const under = (/** @type {string} */ v) => verb.map((x) => x.subMap && root.CommandDict.subOf(x, v)).filter(Boolean); return node.words.map((/** @type {any} */ w) => {
      if (verbs.has(w)) verb = [verbs.get(w)];
      const all = !w.dynamic || kept.has(w) ? null : outside.length && hidden(w) ? { list: passed(w) || [], lost: false } : values.pieces(w, c, heads.has(w));
      if (!all || !all.list.length) {
        if (!/^-/.test(w.value)) verb = w.dynamic ? [] : under(w.value);
        return { w, list: [null], rest: apart && /^"?\$\{?[\d@*]\}?"?$/.test(w.text) && !(all && !all.lost) ? { word: w, list: [], lost: true } : null };
      }
      const subs = all.list.map((/** @type {string[]} */ l) => (l.length ? under(l[0]) : []));
      // bash -c "$c" の値は、; や | も、もう一度シェルが読む。記号のない値だけにする
      const own = all.list.filter((/** @type {string[]} */ l, /** @type {number} */ k) => (l.length !== 1 || /^[-+].|^[a-z]+=/.test(l[0]) || heads.has(w) && l[0] || subs[k].length) && !((inScript || calm) && !codes.has(w) && !l.every(plain)));
      // 値がオプションだけなら、サブコマンドはまだ決まらない
      if (!all.list.every((/** @type {string[]} */ l) => !l.length || /^-/.test(l[0]))) verb = [...new Set([...heads.has(w) ? all.list.map((/** @type {string[]} */ l) => l.length === 1 && root.CommandDict.COMMANDS.get(l[0])).filter((/** @type {any} */ x) => x && x.subMap) : [], ...subs.flat()])];
      const rest = all.list.filter((/** @type {string[]} */ l) => !own.includes(l));
      const more = all.lost || rest.length > 0;
      return { w, list: [...own, ...(more || !own.length ? [null] : [])], rest: more && own.length ? { word: w, list: rest, lost: all.lost } : null };
    }); };
    const told = (/** @type {any} */ w, /** @type {string} */ t) => {
      const bare = /^[\w@%+=:,.\/*?-]+$/.test(t);
      return { type: 'word', parts: [{ type: 'text', value: t, start: w.start, end: w.end }], value: t, text: bare ? t : `'${t.replace(/'/g, "'\\''")}'`, dynamic: false, quoted: !bare, glob: bare && !w.quoted && /[*?]/.test(t), start: w.start, end: w.end, swapped: true };
    };
    // git $a "$a" x$a のように、候補を 1 つ選んだ変数を、ほかの言葉でも使うとき。同じ値にする
    const NAME = /\$(?:(\w+)|\{(\w+)\})/g;
    // 丸ごと 1 つの変数の言葉から、その名前へ
    const whole = new Map(node.words.map((/** @type {any} */ w) => [w, (/^"?\$(?:(\w+)|\{(\w+)\})"?$/.exec(w.text) || []).slice(1).find(Boolean)]));
    /** @type {Map<any, any[]>} */
    const named = new Map();
    for (const [w, name] of whole) if (name) named.set(name, [...(named.get(name) || []).slice(0, 1), w]);
    const shared = new Set(node.words.filter((/** @type {any} */ w) => w.dynamic && !kept.has(w) && [...w.value.matchAll(NAME)].some((m) => (named.get(m[1] || m[2]) || []).some((x) => x !== w))));
    const again = (/** @type {any} */ w, /** @type {any[]} */ parts, /** @type {string[]} */ keys, /** @type {Plan} */ plan) => {
      if (!shared.has(w)) return w;
      let sure = true;
      const text = w.value.replace(NAME, (/** @type {string} */ all, /** @type {string} */ a, /** @type {string} */ b) => {
        const i = parts.findIndex((p, k) => keys[k] && p.w !== w && whole.get(p.w) === (a || b));
        const list = i < 0 ? null : parts[i].list[/** @type {any} */ (plan.key).get(keys[i])];
        if (!list || list.length !== 1 || !plain(list[0])) { sure = false; return all; }
        return list[0];
      });
      return sure && !/[$`]/.test(text) && text !== w.value ? told(w, text) : w;
    };
    /** @type {Map<string, Plan>} */
    const plans = new Map();
    const ways = values.paths(node.words.filter((/** @type {any} */ w) => w.dynamic && !kept.has(w)), c);
    // ${a[i]} ${b[i]} は、同じ番号の要素になる
    const picks = values.indexes(node.words.filter((/** @type {any} */ w) => w.dynamic && !kept.has(w)), c);
    if (picks.length) ways.push(...ways.splice(0).flatMap((/** @type {Map<any, any>} */ way) => picks.map((/** @type {[string, string]} */ p) => new Map([...way, p]))));
    apart = ways.length > 1 && [...ways[0].keys()].some((/** @type {any} */ k) => k.call);
    const each = ways.map((/** @type {Map<any, any>} */ way) => values.assume(way, () => {
      const parts = partsOf();
      // 同じ変数は、どこに書いても同じ値になる
      /** @type {Map<string, number>} */
      const dims = new Map();
      /** @type {Map<string, string[]>} */
      const kinds = new Map();
      const keys = parts.map((/** @type {any} */ p) => {
        if (p.list.length < 2) return '';
        const names = [...new Set([...p.w.text.matchAll(/\$\{?(\w+)/g)].map((m) => m[1]))];
        const key = names.length === 1 ? `${names[0]} ${JSON.stringify(values.look(names[0], c).list)} ${p.list.length}` : `${p.w.text} ${JSON.stringify(p.list)}`;
        dims.set(key, p.list.length);
        kinds.set(key, p.list.map((/** @type {string[] | null} */ l) => (l ? l.map(kindOf).join(' ') : '$')).map((/** @type {string} */ t, /** @type {number} */ i) => `${(kinds.get(key) || [])[i] || ''} ${t}`));
        return key;
      });
      return { way, parts, keys, names: [...dims.keys()], mixes: mixes([...dims.values()], Math.max(WIDE, ...dims.values()), [...kinds.values()]) };
    }));
    // どの道も 1 回は見てから、残りの組み合わせに進む
    const wide = Math.max(WIDE, ...each.map((/** @type {any} */ e) => e.mixes.length));
    for (let k = 0; plans.size < wide && each.some((/** @type {any} */ e) => k < e.mixes.length); k++) for (const { way, parts, keys, names, mixes: all } of each) {
      if (k >= all.length || plans.size >= wide) continue;
      /** @type {Plan} */
      const plan = { words: [], swaps: [], rest: [], key: new Map(names.map((/** @type {string} */ n, /** @type {number} */ i) => [n, all[k][i]])), way };
      parts.forEach((/** @type {any} */ { w, list: own, rest }, /** @type {number} */ i) => {
        const list = own[keys[i] ? /** @type {number} */ (/** @type {Map<string, number>} */ (plan.key).get(keys[i])) : 0];
        if (!list) { plan.words.push(again(w, parts, keys, plan)); if (rest) plan.rest.push(rest); return; }
        plan.swaps.push({ word: w, list });
        for (const t of list) plan.words.push(told(w, t));
      });
      // 前の言葉がすべて空で、次も変数のとき（$doit $cmd "$f"）は、それが動くとは言えないので、もとのまま。次がオプションになるときも同じ
      if (!plan.words.length || plan.words[0] !== node.words[0] && (plan.words[0].dynamic || plan.words[0].start !== node.words[0].start && /^-/.test(plan.words[0].value))) Object.assign(plan, { words: node.words, swaps: [], rest: [] });
      const id = JSON.stringify(plan.swaps.map((x) => [x.word.start, x.list]));
      if (!plans.has(id) || way.size) plans.set(way.size ? `${id} ${plans.size}` : id, plan);
    }
    const all = [...plans.values()];
    if (!all.some((p) => p.swaps.length)) return null;
    // ほかの値のときの形は、1 つは残す
    const out = riskiest(all, ROUNDS, (p) => p.words.map((w) => w.text).join(' '));
    const other = all.find((p) => p.rest.length);
    if (other && !out.some((p) => p.rest.length)) out[out.length - 1] = other;
    return out;
  }
  // 2 つのコマンドで、同じ変数は同じ値、同じ if は同じ道にする
  /** @param {Map<any, any> | undefined} a @param {Map<any, any> | undefined} b */
  const agree = (a, b) => { if (a && b) for (const [k, v] of b) if (a.has(k) && a.get(k) !== v) return false; return true; };
  // $( ) や <( ) の中のコマンドから、その外側のコマンドへ。中が 1 本のパイプのときだけ
  /** @type {WeakMap<any, Map<any, any>>} */
  const hosts = new WeakMap();
  /** @type {WeakSet<any>} */
  const piped = new WeakSet(); // パイプの途中の { } などの中にあるもの
  const STAGE = 6; // パイプ全体で、いくつのコマンドまでを 1 つのまとまりにするか
  /** @param {any} ast @returns {Map<any, any>} */
  function hostsIn(ast) {
    const has = hosts.get(ast);
    if (has) return has;
    const out = new Map(), seen = new Set();
    const go = (/** @type {any} */ n, /** @type {any} */ own, /** @type {any} */ host) => {
      if (seen.has(n)) return;
      seen.add(n);
      if (n.type === 'simple') { if (host) out.set(n, host); own = n.words.length ? n : null; }
      const inner = /^(?:command|procsub)$/.test(n.type || '') && n.body;
      for (const k in n) { const v = n[k]; if (k !== 'pipeline' && v && typeof v === 'object') { if (inner && k === 'body') go(v, null, v.items.length === 1 ? own : null); else go(v, own, host); } }
    };
    go(ast, null, null);
    // $a | { $b; } の { } の中も、そのパイプのまとまりに入れる。中が長いものは、別々に見る
    /** @type {(n: any, l?: any[]) => any[]} */
    const simples = (n, l = []) => {
      if (n.type === 'simple') { if (n.words.length) l.push(n); return l; }
      if (!/^(?:command|procsub)$/.test(n.type || '')) for (const k in n) if (k !== 'pipeline' && n[k] && typeof n[k] === 'object') simples(n[k], l);
      return l;
    };
    for (const n of seen) {
      if (n.type !== 'pipeline' || n.cmds.length < 2 || n.cmds.every((/** @type {any} */ x) => x.type === 'simple')) continue;
      const all = simples(n.cmds);
      if (all.length < 2 || all.length > STAGE) continue;
      const to = n.cmds.find((/** @type {any} */ x) => x.type === 'simple' && x.words.length) || all[0];
      for (const x of all) if (x !== to && !n.cmds.includes(x)) { out.set(x, to); piped.add(x); }
    }
    hosts.set(ast, out);
    return out;
  }
  // そのコマンドのあるまとまり（パイプと、その言葉の $( ) や <( ) の中）の、はじめのコマンド。bash -c '…' の中なら、外側のコマンド
  /** @param {any} c @param {any[]} asts */
  const lineOf = (c, asts) => {
    let top = c;
    while (top.parent && !(top.group || []).some((/** @type {any} */ g) => g !== top && g.node !== top.node)) top = top.parent;
    let node = (top.group || [])[0] ? top.group[0].node : top.node;
    for (let k = 0; k < 9; k++) {
      let host = null;
      for (const ast of asts) host = host || hostsIn(ast).get(node);
      if (!host) break;
      node = host.pipeline ? host.pipeline.cmds.find((/** @type {any} */ x) => x.type === 'simple') : host;
    }
    return node;
  };
  /**
   * コマンドごとの候補から、1 回ごとに、どれとどれを一緒に調べるかを決める。1 つのまとまりの中は、すべての組み合わせを、
   * ほかは、近くにある 2 つずつの組み合わせを、1 回は調べる。most 回で終わらなければ、危ないものを先に、そこまで
   * @param {{ c: FoundCommand, to: Plan[] }[]} first @param {number} most @param {any[]} asts @param {any} values @returns {Plan[][]}
   */
  function roundsOf(first, most, asts, values) {
    /** @type {Map<any, number[]>} */
    const lines = new Map();
    first.forEach(({ c }, i) => { const key = lineOf(c, asts); lines.set(key, [...lines.get(key) || [], i]); });
    // 1 つのまとまりの中の、組み合わせ
    const units = [...lines.values()].map((at) => {
      const sizes = at.map((i) => first[i].to.length);
      const pick = (/** @type {number[]} */ l) => l.map((k, j) => first[at[j]].to[k]);
      const kinds = at.length < 2 ? null : at.map((i) => first[i].to.map((p) => p.words.map((w) => (w.swapped ? kindOf(w.value) : w.text)).join(' ')));
      const all = mixes(sizes, Math.max(WIDE, ...sizes), kinds).map(pick).filter((l) => l.every((p, j) => l.slice(0, j).every((q) => agree(q.key, p.key) && agree(q.way, p.way))));
      // 出力するものを先に、読むものを後ろに並べて読む
      const text = (/** @type {Plan[]} */ l) => {
        const line = [...new Set(at.flatMap((i) => (first[i].c.group || []).length ? /** @type {any[]} */ (first[i].c.group).map((g) => g.node) : [first[i].c.node]))].reverse();
        const own = new Map(at.map((i, j) => [first[i].c.node, l[j].words]));
        const group = at.some((i) => piped.has(first[i].c.node)) || at.every((i) => first[i].c.group === first[at[0]].c.group);
        return (group ? line.reverse() : line).map((n) => (own.get(n) || n.words).map((/** @type {any} */ w) => w.text).join(' ')).join(' | ');
      };
      return { at, list: all.length ? riskiest(all, most, text) : mixes(sizes, Math.max(...sizes)).map(pick) };
    });
    /** @type {Plan[][]} */
    const out = [];
    const seen = new Set();
    const NEAR = 6;
    const fits = (/** @type {Plan[]} */ a, /** @type {Plan[]} */ b) => a.every((p) => b.every((q) => agree(p.key, q.key) && agree(p.way, q.way)));
    // まだ調べていない組を、1 つずつ返す
    const left = (function* () {
      for (let u = 1; u < units.length; u++) for (let v = Math.max(0, u - NEAR); v < u; v++) {
        if (units[u].list.length < 2 || units[v].list.length < 2 || values.apart(first[units[u].at[0]].c, first[units[v].at[0]].c)) continue;
        for (let i = 0; i < units[u].list.length; i++) for (let j = 0; j < units[v].list.length; j++) if (!seen.has(`${v} ${j} ${u} ${i}`) && fits(units[v].list[j], units[u].list[i])) yield new Map([[v, j], [u, i]]);
      }
    })();
    for (let k = 0; k < most; k++) {
      /** @type {Map<number, number>} */
      let must = new Map();
      // どの候補も 1 回は見たあとは、残っている組を選んで調べる
      if (units.every(({ list }, u) => list.every((_, i) => seen.has(`${u} ${i}`)))) { const next = left.next(); if (next.done) break; must = /** @type {Map<number, number>} */ (next.value); }
      const now = { key: new Map(), way: new Map() };
      /** @type {Plan[]} */
      const round = [];
      /** @type {number[]} */
      const picked = [];
      const put = (/** @type {number} */ u, /** @type {number} */ i) => { picked[u] = i; units[u].list[i].forEach((p, j) => { round[units[u].at[j]] = p; for (const [a, b] of p.key || []) now.key.set(a, b); for (const [a, b] of p.way || []) now.way.set(a, b); }); };
      must.forEach((i, u) => put(u, i));
      units.forEach(({ list }, u) => {
        if (must.has(u)) return;
        let best = -1, score = -1;
        list.forEach((l, i) => {
          if (!l.every((p) => agree(now.key, p.key) && agree(now.way, p.way))) return;
          // どの候補も 1 回は見ることを、組み合わせより先にする
          let own = seen.has(`${u} ${i}`) ? 0 : i < 8 ? 200 - i : 100;
          for (let v = Math.max(0, u - NEAR); v < u; v++) if (list.length > 1 && units[v].list.length > 1 && !seen.has(`${v} ${picked[v]} ${u} ${i}`)) own++;
          if (own > score) { best = i; score = own; }
        });
        // どれとも合わないときは、まだ見ていないものを
        if (best < 0) best = Math.max(0, list.findIndex((_, i) => !seen.has(`${u} ${i}`)));
        put(u, best);
      });
      picked.forEach((i, u) => { seen.add(`${u} ${i}`); for (let v = Math.max(0, u - NEAR); v < u; v++) seen.add(`${v} ${picked[v]} ${u} ${i}`); });
      out.push(round);
    }
    return out;
  }
  // 置き換えると、変数の値や、関数の呼び方が変わるかもしれないもの
  const SETS = /^(?:export|declare|typeset|local|readonly|integer|float|read|mapfile|readarray|getopts|unset|set|shift|let|setopt|unsetopt|emulate|eval|source|\.|builtin|command)$/;
  // 受け取ったものを読むもの。ほかのコマンドの出力で、注意が変わる
  const READS = /^(?:(?:ba|z|da|k)?sh|source|\.|eval|at|batch|parallel|xargs|ssh|su|tee|busybox|env|awk|gawk|mawk|nawk|make|gmake|bun|Rscript|nc|ncat|netcat|telnet|socat)$/;
  const inside = (/** @type {any} */ w) => Boolean(w && w.dynamic) && /`|\$\(|[<>]\(/.test(w.text || '');
  // $( ) の中のコマンド。wide なら、<( ) の中も。同じスクリプトを何度も調べるので、読んだものは残しておく
  /** @type {WeakMap<any, Set<any>>[]} */
  const caught = [new WeakMap(), new WeakMap()];
  /** @param {any} ast @param {boolean} [wide] @returns {Set<any>} */
  function caughtIn(ast, wide = false) {
    const has = caught[Number(wide)].get(ast);
    if (has) return has;
    const out = new Set(), seen = new Set();
    const go = (/** @type {any} */ n) => {
      if (seen.has(n)) return;
      seen.add(n);
      if ((n.type === 'command' || wide && n.type === 'procsub') && n.body) root.ShellParse.eachSimple(n.body, (/** @type {any} */ s) => out.add(s));
      for (const k in n) { const v = n[k]; if (v && typeof v === 'object') go(v); }
    };
    go(ast);
    caught[Number(wide)].set(ast, out);
    return out;
  }
  // 値を読み直したもの。要約と注意で、同じ置き換えを調べるので、もとの値ごとに残しておく
  /** @type {WeakMap<any, Map<string, any>>} */
  const again = new WeakMap();
  /** @type {WeakMap<any, Map<any, Map<string, any>>>} */
  const reread = new WeakMap();
  /** @type {WeakMap<any, number>} */
  const ids = new WeakMap();
  let last = 0;
  const idOf = (/** @type {any} */ n) => { if (!ids.has(n)) ids.set(n, ++last); return /** @type {number} */ (ids.get(n)); };
  /** @typedef {{ asts: any[], src: string, commands: FoundCommand[], infoOf: (n: any) => CommandInfo, values: () => any, skip?: (c: FoundCommand) => boolean, temp?: () => any }} Look skip は、同じ値で、もう調べたコマンド */
  /**
   * 変数を値に置き換えた形を、1 つずつ fn に渡す。値の組み合わせがいくつかあれば、何回も渡す。
   * 変数の値は、置き換えで変わらないと分かるときは、調べ直さない。その回で何も変わらないコマンドには、skip が true を返す
   * @template {Look} T @param {T} x @param {(x: T) => void} fn @param {boolean} [calm] @param {number} [deep] @param {Set<any>} [kept] 変数のままと決めた言葉
   * @param {((c: FoundCommand) => boolean) | null} [fresh] 値の候補を調べるコマンド。なければ、すべて
   * @param {(node: any) => void} [found] 候補のあったコマンドを伝える
   * @param {((c: FoundCommand) => boolean) | null} [sure] どの回でも、これが false を返すコマンドは置き換えない
   */
  function expand(x, fn, calm = false, deep = 0, kept = new Set(), fresh = null, found = () => {}, sure = null) {
    // 候補を 1 つずつ単独で読むときは、中の変数は分からない
    if (scoring) { fn(x); return; }
    if (!deep) spent = 0;
    // 中のコマンドは、外側のコマンドを読み直すと、作り直される
    const own = x.commands.filter((c) => !c.dead && !(c.parent && c.parent.info.nested.some((n) => n.type === 'command' && n.node === c.node)) && c.node.words.some((/** @type {any} */ w) => w.dynamic && !kept.has(w)) && (!fresh || fresh(c)) && (!sure || sure(c)));
    /** @type {{ c: FoundCommand, to: Plan[] }[]} */
    const first = [];
    if (deep < 3) for (const c of own) { const to = wordsOf(c, x.values(), calm, kept); if (to) { first.push({ c, to }); found(c.node); } }
    if (!first.length) { fn(x); return; }
    // 読めないものが、値を変えるかもしれないので、もとの形も調べる
    if (unread(x.commands, x.values)) fn({ ...x, skip: undefined, temp: undefined });
    const asts = [...x.asts, ...x.commands.flatMap((c) => c.info.nested.filter((n) => n.type === 'script').map((/** @type {any} */ n) => n.ast))];
    // 長いスクリプトでは、候補を調べる数を減らす。置き換えたあとの値で調べ直すときは、その回数だけ掛かるので、もっと減らす
    const rounds = roundsOf(first, Math.min(ROUNDS, Math.max(deep ? 1 : 8, Math.floor((deep ? 1000 : 3000) / x.commands.length))), asts, x.values());
    const funcs = functionsOf([...x.asts, ...evalsOf(x.commands)]);
    const before = first.map(({ c }) => ({ c, node: c.node, words: c.node.words, foreign: c.info.foreign, name: c.info.name, line: lineOf(c, asts) }));
    const reads = x.commands.some((c) => c.node.words.some((/** @type {any} */ w, /** @type {number} */ i) => i < 3 && /^(?:read|mapfile|readarray)$/.test(w.value)));
    // どの関数にもなりうる名前が、値に置き換わってすべてなくなるか
    const opens = funcs.size ? x.values().opens() : [];
    const closed = opens.length > 0 && opens.every((/** @type {any} */ w) => before.some((b) => b.words[0] === w));
    // いつ呼ばれるか分からない関数の引数からだけ来た候補では、変数の値までは調べ直さない。もとの言葉に戻して、値を決める。
    // どの関数の値も、書いてある呼び出しから、もう調べているので、調べ直しても、時間が掛かるだけになる
    /** @type {Map<string, boolean>} */
    const firm = new Map();
    const settled = (/** @type {any} */ b) => {
      if (b.node.words.every((/** @type {any} */ w) => !w.swapped)) return b.node.words;
      return b.words.flatMap((/** @type {any} */ w, /** @type {number} */ i) => {
        const now = b.node.words.filter((/** @type {any} */ y) => y.start === w.start && y.end === w.end);
        if (!w.dynamic || now.includes(w)) return now;
        const to = now.map((/** @type {any} */ y) => y.value);
        const id = `${idOf(w)} ${to.join('\u0001')}`;
        if (!firm.has(id)) firm.set(id, x.values().grounded(w, b.c, !i, to));
        return firm.get(id) ? now : [w];
      });
    };
    // 変数の値が変わるかもしれない置き換えか
    const loud = (/** @type {any} */ b, /** @type {CommandInfo} */ info) => {
      // eval の中身の候補は、var-values.js が、もうすべて読んでいる
      if (b.name === 'eval') return false;
      const named = (/** @type {CommandInfo} */ n) => SETS.test(n.name || '') || n.name === 'printf' && b.node.words.some((/** @type {any} */ w) => w.value === '-v') || n.nested.some((/** @type {any} */ y) => y.type === 'script' || named(y.info));
      const head = b.words[0].dynamic;
      return SETS.test(b.name || '') || named(info) || head && funcs.has(b.node.words[0] && b.node.words[0].value)
        || (x.asts.some((/** @type {any} */ a) => caughtIn(a, true).has(b.node)) || reads) && (head && x.values().speaks(info.name || '') || Boolean(b.node.pipeline) && b.node.pipeline.cmds.length > 1)
        || b.words.some((/** @type {any} */ w) => w.dynamic && /:?=/.test(w.text)) || funcs.size > 0 && b.node.words.some((/** @type {any} */ w) => w.swapped && w.value.split(/[^\w.:-]+/).some((/** @type {string} */ t) => funcs.has(t)));
    };
    const blocks = brokenBlocks(x.asts, x.src);
    // 変数の値が同じになる回を、まとめたもの。done は、その中でもう調べた、パイプと置き換え方。more は、値を読み直して分かった、置き換えるもの
    /** @type {Map<string, { values: any, all: boolean, done: Set<string>, more: Set<any> }>} */
    const worlds = new Map([['', { values: x.values(), all: true, done: new Set(), more: new Set() }]]);
    // mktemp で作った場所かを調べるもの（temp-dir.js）。置き換えたコマンドの名前（決まらないものは、言葉全体）が同じなら、同じものを使う
    /** @type {Map<string, any>} */
    const temps = new Map();
    // 値に置き換えたコマンドを読んだもの。中のコマンドの node で値を調べるので、同じ形なら、いつも同じものを使う
    const forms = reread.get(x.values()) || new Map();
    reread.set(x.values(), forms);
    const formOf = (/** @type {any} */ node) => {
      const own = forms.get(node) || new Map();
      forms.set(node, own);
      const text = node.words.map((/** @type {any} */ w) => w.text).join('\u0001');
      if (!own.has(text)) own.set(text, readInfo(node, funcs));
      return own.get(text);
    };
    const known = again.get(x.values()) || new Map();
    again.set(x.values(), known);
    const most = Math.max(WORLDS, Math.floor(1500 / x.commands.length));
    for (const plans of rounds) {
      const left = new Set([...kept, ...plans.flatMap((p) => p.words.filter((w) => w.dynamic))]);
      try {
        /** @type {Map<any, CommandInfo>} */
        const infos = new Map();
        before.forEach((b, i) => { b.node.words = [...plans[i].words]; const info = formOf(b.node); if (b.foreign) info.foreign = b.foreign; infos.set(b.node, info); });
        const firmly = before.map(settled);
        // 値を決めるときの形。値に影響しない置き換えは、もとの形に戻す。その回だけの値にしないため
        const base = before.map((b, i) => {
          const now = b.node.words;
          b.node.words = firmly[i];
          try { return loud(b, formOf(b.node)) ? firmly[i] : b.words; } finally { b.node.words = now; }
        });
        const full = before.map((b, i) => (base[i] === b.words ? '' : `${idOf(b.node)} ${base[i].map((/** @type {any} */ w) => w.text).join('\u0001')}`)).filter(Boolean).concat(closed && firmly.every((l) => !l.some((/** @type {any} */ w) => opens.includes(w))) ? 'closed' : []).join('\u0002');
        // 長いスクリプトでは、値を最初から調べ直すのに時間が掛かる。多すぎる分は、もとの値のまま、置き換えたコマンドだけを調べる
        const key = worlds.has(full) || worlds.size <= most ? full : '';
        const infoOf = (/** @type {any} */ n) => infos.get(n) || x.infoOf(n);
        const commands = collect(x.asts, { infoOf, infos, funcs });
        settle(commands, blocks, x.values);
        const world = worlds.get(key) || { values: null, all: false, done: new Set(), more: new Set() };
        worlds.set(key, world);
        // パイプごとに、どう置き換えたか
        /** @type {Map<any, string>} */
        const how = new Map();
        before.forEach((b, i) => how.set(b.line, `${how.get(b.line) || idOf(b.line)} ${i}:${first[i].to.indexOf(plans[i])}`));
        const sign = (/** @type {any} */ c) => { const l = lineOf(c, asts); return how.get(l) || String(idOf(l)); };
        const changed = new Set(before.map((b) => b.node));
        const under = (/** @type {any} */ c) => { for (let up = c; up; up = up.parent) if (changed.has(up.node) || world.more.has(up.node)) return true; return false; };
        const plain = (/** @type {any} */ c) => {
          const i = c.info;
          // rm の注意は、消す場所を作ったコマンドから、そこまでの間に動くものでも変わる
          if (!i.name || i.name === 'rm' || READS.test(i.name) || root.ShellScan.LANG.test(i.name) || i.foreign || c.parent && READS.test(c.parent.info.name || '') || i.nested.some((/** @type {any} */ n) => n.type === 'script')) return false;
          const all = [...c.node.words, ...c.node.assigns, ...c.node.redirs.map((/** @type {any} */ r) => r.target)];
          return !all.some(inside) && !(reads && all.some((w) => w && w.dynamic)) && !c.node.redirs.some((/** @type {any} */ r) => r.body);
        };
        const skip = (/** @type {any} */ c) => world.done.has(sign(c)) && plain(c);
        const names = `${key}\u0003${before.map((b) => /** @type {CommandInfo} */ (infos.get(b.node)).name || b.node.words.map((/** @type {any} */ w) => w.text).join(' ')).join('\u0001')}`;
        const temp = () => { if (!temps.has(names)) temps.set(names, root.TempDir.of(x.asts, commands, x.src)); return temps.get(names); };
        const go = (/** @type {() => any} */ values) => expand({ ...x, commands, infoOf, values, skip, temp }, (/** @type {any} */ y) => fn(y.commands === commands ? y : { ...y, skip: undefined, temp: undefined }), calm, deep + 1, left, world.all ? under : null, (n) => world.more.add(n), sure);
        if (!world.values) world.values = known.get(key);
        if (!world.values) {
          const now = before.map((b) => b.node.words);
          before.forEach((b, i) => { b.node.words = base[i]; });
          world.values = root.VarValues.of(x.asts, commands);
          known.set(key, world.values);
          before.forEach((b, i) => { b.node.words = now[i]; });
        }
        world.values.during(commands, !reads, () => go(() => world.values));
        world.all = true;
        for (const c of commands) world.done.add(sign(c));
      } finally { for (const b of before) b.node.words = b.words; }
    }
  }

  // 値に置き換えると動きが変わるコマンドに、置き換えたあとの形（runs）を付ける。sudo $c の $c のように、その中のものには、covered を付ける
  /** @param {{ asts: any[], src: string, commands: FoundCommand[], infoOf: (n: any) => CommandInfo, values: () => any }} x */
  function runsOf(x) {
    const at = new Map(x.commands.map((c) => [c.node, c]));
    const words = new Map(x.commands.map((c) => [c.node, c.node.words]));
    // 中身の読めないものが先に動くと、値が変わっているかもしれないので、候補は並べない
    const lost = unreadOf(x.commands, x.values);
    expand(x, (y) => {
      if (y.commands === x.commands) return;
      for (const c of y.commands) {
        /** @type {any} */
        let top = null;
        for (let up = /** @type {any} */ (c); up; up = up.parent) if (at.has(up.node) && words.get(up.node) !== up.node.words) top = at.get(up.node);
        if (top) (top.runs = top.runs || []).push({ ...c, node: { ...c.node } });
      }
    }, true, 0, new Set(), null, undefined, lost.length ? (/** @type {any} */ c) => !x.values().doubtful(lost, c) : null);
    for (const c of x.commands) for (let up = c.parent; up; up = up.parent) if (up.runs) { c.covered = true; break; }
  }

  /** zsh は、どちらの書き方で読むか。null なら、中身から決める
   * @param {string} src @param {(x: { asts: any[], src: string, commands: FoundCommand[], infoOf: (n: any) => CommandInfo, values: () => any }) => void} fn @param {boolean | null} [zsh] */
  function read(src, fn, zsh = null) {
    const top = root.ShellParse.parse(src, 0, zsh);
    root.ShellParse.within(Boolean(top.zsh), () => {
      const asts = top.ast ? [top.ast] : [];
      const funcs = functionsOf(asts);
      const { infoOf, infos } = root.AliasScope.reader(asts, src, funcs);
      const commands = collect(asts, { infoOf, infos, funcs });
      /** @type {any} */
      let known = null;
      const values = () => known || (known = root.VarValues.of(asts, commands));
      settle(commands, brokenBlocks(asts, src), values);
      fn({ asts, src, commands, infoOf, values });
    });
  }

  root.CommandList = { gathered, evalsOf, functionsOf, collect, brokenBlocks, settle, wordsOf, mixes, caughtIn, expand, riskiest, runsOf, unread, unreadOf, read };
})(typeof window !== 'undefined' ? window : globalThis);
