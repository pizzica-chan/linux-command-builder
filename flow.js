/*
 * スクリプトを丸ごと読み、流れの図のもとになる部品の木を作る。文の説明は explain.js の文を使う。
 *
 * 部品（block）
 *   do     1 つの文。steps（explain.js の「ひとことで」と同じ形）を持つ
 *   list   変数を決める文や、表示するだけの文が続く所。items に文を並べる
 *   chain  a && b や a || b。parts に { when, block }。when は ok（成功したら）と ng（失敗したら）
 *   if     分かれ道。test（条件）と branches（{ label, text, blocks }）
 *   loop   繰り返し。test は条件のコマンド（文だけで表せるときは空）、body は繰り返すもの
 *   pipe   if や while を含むパイプ。parts を順に並べる
 *   group  ( ) と { } の中
 *   def    関数を作る所。中身は file.funcs に入れる
 *   note   コメントだけの所
 * どの部品も start と end（スクリプトの中の位置）を持つ。memo は前の行に、side は同じ行に書いてあるコメント
 */
(function (root) {
  'use strict';

  const { explain } = root.CommandExplain;
  const { C } = root.CommandValues;
  const Effect = root.CommandEffect;
  const { SHELLS } = root.CommandDanger;
  const ORDER = { shell: 0, read: 1, maybe: 2, change: 3 };
  const higher = (a, b) => (a && b ? (ORDER[a] >= ORDER[b] ? a : b) : a || b);

  // ---------- 1 つのスクリプト ----------

  /** @param {{ name: string, text: string }} file @param {[string, number | null][]} funcs @returns {FlowFile} */
  function readFile(file, funcs) {
    try {
      return readText(file, funcs);
    } catch (e) {
      // explain.js と同じく、入れ子が深すぎるとき
      if (!(e instanceof RangeError)) throw e;
      const model = readText({ name: file.name, text: '' }, []);
      model.now.errors.push({ message: root.CommandExplain.TOO_DEEP, start: 0, end: 0, incomplete: false });
      return Object.assign(model, { text: file.text, lines: lineStarts(file.text) });
    }
  }
  // zsh が読む、決まった名前のファイル
  const ZSH_NAME = /\.zsh$|(?:^|[/.])(?:zshrc|zshenv|zprofile|zlogin|zlogout)$/;
  // 名前から、zsh として読むか。中身から決めるときは undefined
  const zshName = (/** @type {{ name: string, text: string }} */ file) => (!/^#!/.test(file.text) && ZSH_NAME.test(file.name) ? true : undefined);
  function readText(file, funcs) {
    const { text } = file;
    const now = explain(text, { script: true, funcs, zsh: zshName(file) });
    const model = { name: file.name, text, now, blocks: [], funcs: [], calls: [], header: [], shell: '', lines: lineStarts(text) };
    const notes = joinComments(text, now.comments);
    const m = /^#!\s*(\S+)(?:\s+(\S+))?/.exec(text);
    if (m) {
      const prog = /\/env$/.test(m[1]) && m[2] ? m[2] : m[1];
      model.shell = prog.split('/').pop();
      if (notes.length && notes[0].start === 0) notes.shift();
    } else if (now.zsh) model.shell = 'zsh';
    const ctx = { model, now, text, notes, noted: new Set(), effects: effectsOf(now), warnings: now.warnings.filter((w) => w.start !== undefined && !w.detached).sort((a, b) => a.start - b.start) };
    const ast = now.asts[0];
    // 先頭のコメントは、次の文との間が空いていれば、スクリプト全体の説明とみなす
    const first = ast && ast.items[0] ? ast.items[0].node.start : text.length;
    const head = notes.filter((c) => c.end <= first);
    // 1 行目の #! のすぐ下にあるものも同じ
    const top = head.length && m && lineAt(model, head[0].start) === 2;
    if (head.length && (top || head.length > 1 || first === text.length || /\n[ \t]*\n/.test(text.slice(head[0].end, first)) || (ast.items[0].node.cmds[0] || {}).type === 'func')) {
      model.header = head[0].lines;
      notes.splice(notes.indexOf(head[0]), 1);
    }
    if (ast) model.blocks = readScript(ctx, ast, text.length);
    model.vars = readVars(ast, now);
    model.params = ast ? paramsOf(ast, now) : [];
    return model;
  }

  // ---------- 繰り返しに使う値の出どころ ----------

  // 変数の名前ごとに、値を入れている所。scopes は、その所を囲む、いつも通るとは限らない範囲
  /** @param {any} ctx @returns {Map<string, { line: number, start: number, append: boolean, scopes: { kind: string, start: number, end: number }[] }[]>} */
  function setPlaces(ctx) {
    if (ctx.setAt) return ctx.setAt;
    /** @type {Map<string, any[]>} */
    const at = new Map();
    /** @type {Map<any, any[]>} */
    const around = new Map();
    /** @type {any[]} */
    let scopes = [];
    const add = (/** @type {string} */ name, /** @type {number} */ start, append = false) => {
      if (!at.has(name)) at.set(name, []);
      at.get(name).push({ line: lineAt(ctx.model, start), start, append, scopes });
    };
    /** @param {string} kind @param {any} n */
    const inside = (kind, n) => {
      if (!n) return;
      const outer = scopes;
      scopes = [...outer, { kind, start: n.start, end: n.end }];
      go(n);
      scopes = outer;
    };
    const go = (/** @type {any} */ n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(go); return; }
      switch (n.type) {
        case 'script':
          n.items.forEach((/** @type {any} */ x, /** @type {number} */ k) => { const op = k && n.items[k - 1].op ? n.items[k - 1].op.text : ''; if (op === '&&' || op === '||') inside('maybe', x.node); else go(x.node); });
          return;
        case 'pipeline': if (n.cmds.length > 1 || n.background) n.cmds.forEach((/** @type {any} */ c) => inside('apart', c)); else go(n.cmds); return;
        case 'if':
          n.clauses.forEach((/** @type {any} */ c, /** @type {number} */ k) => { if (k) inside('maybe', c.cond); else go(c.cond); inside('maybe', c.body); });
          inside('maybe', n.otherwise);
          return;
        case 'case': go(n.word); n.items.forEach((/** @type {any} */ x) => inside('maybe', x.body)); return;
        case 'loop': go(n.cond); inside('loop', n.body); go(n.redirs); return;
        case 'for': case 'cfor':
          for (const w of n.names || (n.name ? [n.name] : [])) add(w.value, n.start);
          go(n.words);
          inside('loop', n.body);
          return;
        case 'func': inside('func', n.body); return;
        case 'subshell': case 'command': case 'procsub': inside('apart', n.body); return;
        case 'simple': around.set(n, scopes); break;
        default:
      }
      if (n.assign) add(n.assign.name, n.start, n.assign.append);
      for (const k of Object.keys(n)) if (!SKIP.has(k)) go(n[k]);
    };
    go(ctx.now.asts[0]);
    for (const { info, node } of ctx.now.commands) {
      scopes = around.get(node) || [];
      if (/^(?:local|declare|typeset|readonly|export|integer|float|private)$/.test(info.name)) { for (const o of info.operands) if (/^[A-Za-z_]\w*\+?=/.test(o.word.value)) add(o.word.value.replace(/\+?=[^]*$/, ''), node.start, /^\w+\+=/.test(o.word.value)); }
      else if (/^(?:read|mapfile|readarray)$/.test(info.name)) { for (const o of info.operands) add(o.word.value.replace(/\?[^]*$/, ''), node.start); for (const o of info.opts) if (o.key === '-a' && o.value) add(o.value, node.start); }
    }
    ctx.setAt = at;
    return at;
  }
  // その位置を囲む、いちばん内側の関数の始まり。関数の外なら -1
  /** @param {any} ctx @param {number} pos @returns {number} */
  function funcAt(ctx, pos) {
    if (!ctx.funcSpans) { ctx.funcSpans = []; root.ShellParse.eachFunction(ctx.now.asts[0], (/** @type {any} */ f) => { if (f.body) ctx.funcSpans.push(f.body); }); }
    return Math.max(-1, ...ctx.funcSpans.filter((/** @type {any} */ f) => f.start <= pos && pos < f.end).map((/** @type {any} */ f) => f.start));
  }
  // for で使う変数に、どこで値を入れているか。for より後ろや、ほかのシェルの中で入れたものは、ここには届かない
  /** @param {any} ctx @param {string} v @param {any} node for @returns {string[]} */
  function placeText(ctx, v, node) {
    const has = (/** @type {any} */ s) => s.start <= node.start && node.start < s.end;
    const all = (setPlaces(ctx).get(v) || []).filter((x) => x.start !== node.start);
    // 同じ関数の中（または、どちらも関数の外）なら、書いた順に動く
    const home = funcAt(ctx, node.start);
    const same = (/** @type {any} */ x) => funcAt(ctx, x.start) === home;
    const late = (/** @type {any} */ x) => x.start > node.start && same(x) && !x.scopes.some((/** @type {any} */ s) => s.kind === 'loop' && has(s));
    const maybe = (/** @type {any} */ x) => x.scopes.some((/** @type {any} */ s) => /^(?:maybe|loop)$/.test(s.kind) && !has(s));
    let list = all.filter((x) => !late(x) && !x.scopes.some((s) => s.kind === 'apart' && !has(s))).sort((a, b) => a.start - b.start);
    // 途中で必ず入れ直しているなら、それより前の値は残らない
    const last = list.filter((x) => same(x) && x.start < node.start && !maybe(x) && !x.append).pop();
    if (last) list = list.filter((x) => (same(x) ? x.start >= last.start : home < 0));
    const lines = (/** @type {any[]} */ l) => { const n = [...new Set(l.map((x) => x.line))]; return `${n.slice(0, 3).join('、')} 行目${n.length > 3 ? 'など' : ''}`; };
    if (!list.length) return all.length && all.every(late) ? [`${C(v)} に値を入れるのは、この行より後ろの ${lines(all)}なので、ここではまだ入っていない`] : [];
    const sure = list.filter((x) => !maybe(x));
    const some = list.filter(maybe);
    if (!some.length) return [`${C(v)} には、${lines(sure)}で値を入れている${sure.every((x) => x.start > node.start && same(x)) ? '（2 回目の繰り返しから入る）' : ''}`];
    if (!sure.length) return [`${C(v)} には、${lines(some)}${new Set(some.map((x) => x.line)).size > 1 ? 'のうち、実際に通った所' : ''}で値を入れている${new Set(some.map((x) => x.line)).size > 1 ? '' : '（そこを通ったときだけ）'}`];
    return [`${C(v)} には、${lines(sure)}で値を入れている。${lines(some)}を通ったときは、${some.every((x) => x.append) ? '値が増える' : 'その値に変わる'}`];
  }
  /** @param {any} ctx @param {any} node for @returns {string[]} */
  function sourcesOf(ctx, node) {
    const words = node.words || [];
    const name = node.name ? C(node.name.text) : '';
    if (words.length > 1 && !node.select && words.every((w) => !w.dynamic && !w.glob && !/[{}]/.test(w.text))) {
      // for a b in 1 2 3 4 のように、2 つ以上の変数に順に入れるもの（zsh）
      const names = node.names || [];
      if (names.length > 1) return [`1 回目は、${names.map((/** @type {ShellWord} */ w, /** @type {number} */ k) => `${C(w.text)} が ${words[k] ? C(words[k].text) : '空'}`).join('、')} になる`.replace(/(空) になる/, '$1になる')];
      const turn = (k) => `${k + 1} 回目は ${C(words[k].text)}`;
      return [`${name} の中身は、${words.length > 3 ? `${turn(0)}、${turn(1)}、…、最後は ${C(words[words.length - 1].text)}` : words.map((_, k) => turn(k)).join('、')} になる`];
    }
    const used = new Set();
    const go = (parts) => { for (const p of parts || []) if (p.type === 'param' && /^[A-Za-z_]\w*$/.test(p.name)) used.add(p.name); else if (p.type === 'double') go(p.parts); };
    for (const w of words) go(w.parts);
    return [...used].flatMap((v) => placeText(ctx, v, node));
  }

  // ---------- 引数の使われ方 ----------

  const PARAM = /^(?:[1-9]\d*|[@*#])$/;
  /** @param {any} n @param {(p: any) => void} fn 関数の定義の中には入らない */
  function eachParam(n, fn) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const x of n) eachParam(x, fn); return; }
    if (n.type === 'func') return;
    if (n.type === 'param' && PARAM.test(n.name)) fn(n);
    if (n.type === 'arithcmd' || n.type === 'arith') for (const m of String(n.text).matchAll(/\$\{?([1-9]|[@*#])/g)) fn({ name: m[1], rest: '', prefix: '' });
    for (const k of Object.keys(n)) if (!SKIP.has(k)) eachParam(n[k], fn);
  }
  // $1 や $* を、どの変数に入れ、何に使っているか。1 番目、2 番目、… 全部、数の順に並べる
  /** @param {any} body @param {Explained} now @returns {FlowParam[]} */
  function paramsOf(body, now) {
    /** @type {Map<string, FlowParam>} */
    const all = new Map();
    let shifts = false;
    const get = (name) => { if (!all.has(name)) all.set(name, { name, into: [], uses: [], fallback: '', must: false }); return all.get(name); };
    const use = (part, how) => eachParam(part, (p) => {
      const at = get(p.name);
      if (p.name === '#' || p.prefix === '#') { if (!at.uses.includes('数を調べる')) at.uses.push('数を調べる'); return; }
      const m = /^:?([-=?])([^]*)$/.exec(p.rest || '');
      if (m && m[1] === '?') at.must = true; else if (m && m[2]) at.fallback = m[2];
      if (!at.uses.includes(how)) at.uses.push(how);
    });
    const assign = (word) => {
      const value = word.parts.filter((p) => p.end > word.assign.valueStart);
      const only = value.length === 1 && value[0].type === 'double' ? value[0].parts : value;
      const p = only.length === 1 && only[0].type === 'param' && PARAM.test(only[0].name) && !only[0].prefix ? only[0] : null;
      const m = p && /^(?::?([-=?])([^]*))?$/.exec(p.rest || '');
      if (!p || !m) { walk(word.parts, `変数 ${C(word.assign.name)} の値を作るのに使う`); return; }
      const at = get(p.name);
      if (m[1] === '?') at.must = true; else if (m[2]) at.fallback = m[2];
      if (!at.into.includes(word.assign.name)) at.into.push(word.assign.name);
    };
    // $(…) の中は、そのコマンドで使うものとして読む
    const walk = (parts, how) => {
      for (const p of parts || []) {
        if (p.type === 'command' || p.type === 'procsub') go(p.body);
        else if (p.type === 'double' || p.type === 'array') walk(p.parts || (p.words || []).flatMap((w) => w.parts), how);
        else use(p, how);
      }
    };
    const word = (w, how) => { if (w) walk(w.parts, how); };
    const go = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(go); return; }
      switch (n.type) {
        case 'func': return;
        case 'simple': {
          n.assigns.forEach(assign);
          const info = now.tell.info(n);
          const name = info.name || '';
          if (name === 'shift') shifts = true;
          if (name === 'getopts' && info.operands.length < 3) { const at = get('@'); if (!at.uses.length) at.uses.push('オプションとして読む'); }
          // local a=$1 のように、引数の形で書いた代入
          const declares = /^(?:local|export|readonly|declare|typeset|integer|float|private)$/.test(name);
          const how = /^(?:echo|printf|print)$/.test(name) ? '表示する文に入れる' : /^(?:\[|test)$/.test(name) ? '条件を調べるのに使う' : info.func ? `関数 ${C(name)} に渡す` : name === 'set' ? '引数を決め直すのに使う' : /^(?:return|exit)$/.test(name) ? '終了コードにする' : info.nameWord ? `${C(text(info.nameWord))} に渡す` : '';
          for (const w of n.words) {
            const m = declares && /^([A-Za-z_]\w*)\+?=/.exec(w.text);
            if (m) assign({ ...w, assign: { name: m[1], valueStart: w.start + m[0].length } });
            else if (w === info.nameWord) word(w, 'コマンドとして実行する');
            else word(w, how);
          }
          break;
        }
        case 'cond': for (const w of n.words) word(w, '条件を調べるのに使う'); break;
        case 'arithcmd': use(n, '計算に使う'); break;
        case 'for': for (const w of n.words || []) word(w, '1 つずつ取り出して繰り返す'); if (!n.words && !n.select) { const at = get('@'); at.uses.push('1 つずつ取り出して繰り返す'); } go(n.body); break;
        case 'case': word(n.word, 'どの場合かを見分けるのに使う'); for (const x of n.items) { for (const w of x.patterns) word(w, 'どの場合かを見分けるのに使う'); go(x.body); } break;
        default: for (const k of Object.keys(n)) if (!SKIP.has(k) && k !== 'redirs') go(n[k]);
      }
      for (const r of n.redirs || []) {
        word(r.target, r.op[0] === '<' && !/^<<</.test(r.op) ? '読むファイルの名前に使う' : r.op === '<<<' ? '読ませる文字に使う' : '書き込む先の名前に使う');
        if (r.body) use(r.body, '下に書いた文（ヒアドキュメント）に入れる');
      }
    };
    go(body);
    const rank = (name) => (/^\d/.test(name) ? Number(name) : name === '#' ? 1001 : 1000);
    const list = [...all.values()].sort((a, b) => rank(a.name) - rank(b.name));
    if (shifts) for (const p of list) p.shifts = true;
    return list;
  }
  // 引数の使われ方を 1 つの文にする
  /** @param {FlowParam} p */
  function paramUse(p) {
    const out = [];
    if (p.into.length) out.push(`変数 ${p.into.map(C).join('、')} に入れて使う`);
    out.push(...p.uses.slice(0, p.into.length ? 1 : 3));
    const tail = p.must ? '。なければ、エラーで終わる' : p.fallback ? `。なければ ${C(p.fallback.replace(/^(["'])([^]*)\1$/, '$2'))} とみなす` : '';
    return `${out.join('、')}${tail}`;
  }
  const paramName = (name) => (/^\d/.test(name) ? `${name} 番目` : name === '#' ? '引数の数' : '全部');
  // 引用符の外にある文字（bare）と、' ' の中だけを除いた文字（all）。$(( )) は 1 つの数になるので、どちらからも除く
  /** @param {string} a */
  function outsideQuotes(a) {
    let bare = '';
    let all = '';
    for (const m of a.matchAll(/\$?"((?:[^"\\]|\\[^])*)"|\$?'(?:[^'\\]|\\[^])*'|\\[^]|\$\(\([^]*?\)\)|[^]/g)) {
      if (m[1] !== undefined) all += m[1].replace(/\\[^]/g, '');
      else if (m[0].length === 1) { bare += m[0]; all += m[0]; }
    }
    return { bare, all };
  }
  // {a,b} や {1..3} を、シェルと同じように分ける。入れ子になったものなどは、そのまま返す
  /** @param {string} a @returns {string[]} */
  function braces(a) {
    const m = /^([^{}'"$\\]*)\{([^{}'"$\\]+)\}([^{}'"$\\]*)$/.exec(a);
    if (!m) return [a];
    const range = /^(\d{1,4})\.\.(\d{1,4})$/.exec(m[2]);
    const list = m[2].includes(',') ? m[2].split(',') : range && Math.abs(+range[1] - +range[2]) < 10 && !/^0\d|\.\.0\d/.test(m[2]) ? Array.from({ length: Math.abs(+range[1] - +range[2]) + 1 }, (_, k) => String(+range[1] + (+range[1] < +range[2] ? k : -k))) : null;
    return list ? list.map((x) => m[1] + x + m[3]) : [a];
  }
  // 呼ぶときに渡した値が、呼ばれた側のどの引数に入るか。param がないときの why は、unused（使っていない）と loose（動かすまで決まらない）
  /** @param {string[]} words @param {FlowParam[]} params @returns {{ value: string, param: FlowParam | null, why: string, split?: boolean }[]} */
  function passes(words, params) {
    const args = words.flatMap(braces);
    const shape = args.map(outsideQuotes);
    const rest = params.find((p) => p.name === '@' || p.name === '*') || null;
    // "$@" や *.txt のように、いくつに分かれるか分からないもの。それからあとは、何番目かを決められない
    const at = shape.findIndex((s) => /\$(?:[@*]|\{[@*]|\{\w+\[[@*]\])/.test(s.all) || /[*?`{]|\$\(/.test(s.bare.replace(/\$\{[^}]*\}/g, '')));
    const loose = at >= 0;
    const shifts = params.some((p) => p.shifts);
    const out = [];
    const left = [];
    let unsure = '';
    args.forEach((value, k) => {
      const param = !loose || k < at ? params.find((p) => p.name === String(k + 1)) : null;
      // 引用符のない $X は、中に空白があると分かれ、空だとなくなる。そのあとの引数の番号もずれる
      const split = /\$/.test(shape[k].bare);
      if (param) out.push({ value, param, why: '', split, after: split ? '' : unsure }); else left.push(value);
      if (split && !unsure) unsure = value;
    });
    if (left.length) out.push({ value: left.join(' '), param: rest, why: rest ? '' : loose || shifts ? 'loose' : 'unused' });
    return out;
  }
  // $* や $1 をそのまま見せている文に、はじめの 1 回だけ、それが何かを書き足す
  const PARAM_WORDS = { '*': '受け取った引数の全部', '@': '受け取った引数の全部', '#': '受け取った引数の数' };
  /** @param {any} ctx @param {any} node @param {Step[]} steps */
  function notePassed(ctx, node, steps) {
    const used = new Set();
    eachParam(node, (p) => { if (!ctx.noted.has(p.name)) used.add(p.name); });
    if (!used.size) return;
    const shows = (/** @type {string} */ codes, /** @type {string} */ n) => {
      for (const start of [`$${n}`, `\${${n}`, `\${#${n}`]) {
        const k = codes.indexOf(start);
        if (k >= 0 && !(/\d/.test(n) && /\d/.test(codes[k + start.length] || ''))) return true;
      }
      return false;
    };
    const look = (/** @type {Step[]} */ list) => {
      for (const s of list) {
        const codes = (s.text.match(/\u0001[^\u0002]*\u0002/g) || []).join(' ');
        const found = [...used].filter((n) => shows(codes, n) && !s.text.includes(PARAM_WORDS[n] || `${n} 番目の引数`));
        if (found.length) {
          const t = found.map((n) => `${C(`$${n}`)} は${PARAM_WORDS[n] || ` ${n} 番目の引数`}`).join('、');
          s.text = /）$/.test(s.text) ? `${s.text.slice(0, -1)}。${t}）` : `${s.text}（${t}）`;
          for (const n of found) { used.delete(n); ctx.noted.add(n); }
        }
        look(s.kids);
      }
    };
    look(steps);
  }

  function lineStarts(text) {
    const out = [0];
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) out.push(i + 1);
    return out;
  }
  /** @param {FlowFile} model @param {number} at */
  function lineAt(model, at) {
    let lo = 0;
    let hi = model.lines.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (model.lines[mid] <= at) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  }

  // 続けて書いたコメントの行を 1 つにまとめ、# や飾りの線を外す
  /** @param {string} text @param {Explained['comments']} comments */
  function joinComments(text, comments) {
    const out = [];
    for (const c of [...comments].sort((a, b) => a.start - b.start)) {
      const prev = out[out.length - 1];
      const own = /(^|\n)[ \t]*$/.test(text.slice(0, c.start).slice(-200));
      const line = c.text.replace(/^#+!?/, '').replace(/^[\s#=*_~-]{3,}|[\s#=*_~-]{3,}$/g, '').trim();
      if (prev && prev.own && own && !/^#!/.test(text.slice(prev.start, prev.start + 2)) && /^[ \t]*\n[ \t]*$/.test(text.slice(prev.end, c.start))) {
        prev.end = c.end;
        if (line) prev.lines.push(line);
      } else out.push({ start: c.start, end: c.end, own, lines: line ? [line] : [] });
    }
    return out;
  }

  // 位置から引けるようにした、コマンドごとの判定
  function effectsOf(now) {
    // sudo などの中のコマンドは、外側のコマンドの位置で数える（ヒアドキュメントの中身は離れた行にあるため）
    const outer = (c) => (c.parent ? outer(c.parent) : c);
    return now.commands.filter((c) => !c.detached).map((c) => ({ start: outer(c).node.start, end: outer(c).node.end, cmd: c, effect: Effect.ofCommand(c) }))
      .sort((a, b) => a.start - b.start);
  }

  // 位置の順に並んだ list の中で、start が pos 以上になる最初の番号
  /** @param {{ start: number }[]} list @param {number} pos @returns {number} */
  function firstFrom(list, pos) {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].start < pos) lo = mid + 1; else hi = mid; }
    return lo;
  }

  // start から end までの中の、判定と呼び出しと注意を部品に付ける
  /** @param {any} ctx @param {Partial<FlowBlock>} block @param {number} start @param {number} end @returns {FlowBlock} */
  function describe(ctx, block, start, end) {
    block.level = null;
    block.what = [];
    block.calls = [];
    const add = (level, what = []) => {
      block.level = higher(block.level, level);
      if (level === 'change') for (const w of what) if (!block.what.includes(w)) block.what.push(w);
    };
    for (let k = firstFrom(ctx.effects, start); k < ctx.effects.length; k++) {
      const e = ctx.effects[k];
      if (e.start >= end) break;
      const call = callOf(e.cmd);
      if (call) {
        block.calls.push(call);
        ctx.model.calls.push(call);
        const own = Effect.ofCommand({ ...e.cmd, info: { ...e.cmd.info, nameWord: null } });
        if (own) add(own.level, own.what);
      } else if (pickedBy(ctx, e.cmd)) {
        // case "$1" in start|stop) $1 ;; のように、値と同じ名前の関数を動かすもの
        for (const name of ctx.pick.names) {
          const c = /** @type {ScriptCall} */ ({ start: e.start, end: e.end, type: 'func', name, args: [], pick: true });
          block.calls.push(c);
          ctx.model.calls.push(c);
        }
      } else if (e.effect) add(e.effect.level, e.effect.what);
    }
    const from = firstFrom(ctx.warnings, start);
    block.warnings = ctx.warnings.splice(from, firstFrom(ctx.warnings, end) - from);
    return /** @type {FlowBlock} */ (block);
  }

  /** @param {any} ctx @param {FoundCommand} cmd */
  const pickedBy = (ctx, cmd) => Boolean(ctx.pick && cmd.info.nameWord && cmd.info.nameWord.dynamic && text(cmd.info.nameWord) === ctx.pick.word);

  // ---------- 呼び出し ----------

  const text = (w) => w.text.replace(/^(["'])([^"']*)\1$/, '$2');
  const SCRIPT_NAME = /\.(?:sh|bash|ksh|zsh)$/;

  // コマンドが、関数かほかのスクリプトを呼ぶものなら、その内容。違えば null
  /** @param {FoundCommand} cmd @returns {ScriptCall | null} */
  function callOf(cmd) {
    const { info, node } = cmd;
    if (!info.nameWord) return null;
    const at = { start: node.start, end: node.end };
    if (info.func) return { ...at, type: 'func', name: info.name, args: node.words.slice(node.words.indexOf(info.nameWord) + 1).map((w) => w.text) };
    const ops = info.operands.map((o) => o.word);
    const back = Boolean(cmd.node.pipeline && cmd.node.pipeline.background);
    /** @type {(word: ShellWord, mode: 'source' | 'run', rest: ShellWord[]) => ScriptCall} */
    const script = (word, mode, rest) => ({ ...at, type: 'script', path: text(word), mode, back, args: rest.map((w) => w.text) });
    if ((info.name === 'source' || info.name === '.') && ops.length) return /^(?:\/dev|<\()/.test(ops[0].text) ? null : script(ops[0], 'source', ops.slice(1));
    if (SHELLS.has(info.name)) {
      if (ops.length && !info.opts.some((o) => o.key === '-c' || o.key === '-s')) return script(ops[0], 'run', ops.slice(1));
      if (info.opts.some((o) => o.key === '-c')) return null;
      // bash -s 引数 < a.sh や、cat a.sh | bash のように、中身を標準入力で渡すもの
      const file = (node.redirs || []).find((r) => r.op === '<' && r.target);
      if (file) return script(file.target, 'run', ops);
      const from = node.pipeline && node.pipeIndex > 0 ? node.pipeline.cmds[node.pipeIndex - 1] : null;
      const cat = from && from.type === 'simple' && from.words.length === 2 && from.words[0].value === 'cat' ? from.words[1] : null;
      return cat && !cat.dynamic && SCRIPT_NAME.test(cat.value) ? script(cat, 'run', ops) : null;
    }
    if (info.spec || !info.nameWord.text) return null;
    const name = text(info.nameWord);
    if (SCRIPT_NAME.test(name) || (name.includes('/') && !/^\/(?:usr|bin|sbin|opt)\//.test(name) && !/\.(?:py|rb|pl|js|jar|php)$/.test(name))) return script(info.nameWord, 'run', info.items.filter((i) => i.type !== 'name' && i.word && i.start > info.nameWord.start).map((i) => i.word));
    return null;
  }

  // ---------- 文を部品にする ----------

  /** @param {any} ctx @param {ShellScript} script @param {number} limit @returns {FlowBlock[]} */
  function readScript(ctx, script, limit) {
    const blocks = [];
    const { items } = script;
    for (let k = 0; k < items.length;) {
      const run = [items[k]];
      while (run[run.length - 1].op && /^(?:&&|\|\|)$/.test(run[run.length - 1].op.text) && items[k + run.length]) run.push(items[k + run.length]);
      k += run.length;
      const start = run[0].node.start;
      const memo = takeNotes(ctx, blocks, start);
      const last = run[run.length - 1];
      const back = Boolean(last.op && last.op.text === '&');
      if (back) for (const x of run) x.node.background = true;
      const block = readRun(ctx, run);
      block.back = back;
      block.memo = memo;
      push(blocks, block);
    }
    takeNotes(ctx, blocks, limit, true);
    return blocks;
  }

  // 位置 before より前にあるコメントを取り出す。文と同じ行にあるものはその文に付ける
  /** @param {any} ctx @param {FlowBlock[]} blocks @param {number} before */
  function takeNotes(ctx, blocks, before, close = false) {
    const memo = [];
    while (ctx.notes.length && ctx.notes[0].start < before) {
      const c = ctx.notes.shift();
      if (!c.lines.length) continue;
      const prev = blocks[blocks.length - 1];
      if (prev && !c.own && !/\n/.test(ctx.text.slice(prev.end, c.start))) addMemo(prev, c.lines);
      else if (close || /\n[ \t]*\n/.test(ctx.text.slice(c.end, before))) blocks.push({ kind: 'note', start: c.start, end: c.end, memo: c.lines, calls: [], warnings: [], level: null, what: [] });
      else memo.push(...c.lines);
    }
    return memo;
  }
  /** @param {FlowBlock} block @param {string[]} lines */
  function addMemo(block, lines) {
    const to = block.kind === 'list' ? block.items[block.items.length - 1] : block;
    to.side = [...(to.side || []), ...lines];
  }

  // 変数を決める文などが続くときは、1 つの箱にまとめる
  /** @param {FlowBlock[]} blocks @param {FlowBlock} block */
  function push(blocks, block) {
    const prev = blocks[blocks.length - 1];
    if (block.kind === 'def') { block.func.memo = block.memo; block.memo = []; }
    if (block.kind === 'def' && prev && prev.kind === 'def') {
      prev.names.push(...block.names);
      prev.warnings.push(...block.warnings);
      prev.end = block.end;
      return;
    }
    if (block.plain && !block.back && prev && prev.plain === block.plain && !prev.back && !block.memo.length) {
      /** @type {FlowBlock} */
      const list = prev.kind === 'list' ? prev : { kind: 'list', plain: prev.plain, start: prev.start, items: [prev], memo: prev.memo, level: null, what: [], calls: [], warnings: [] };
      if (list !== prev) { prev.memo = []; blocks[blocks.length - 1] = list; }
      list.items.push(block);
      list.end = block.end;
      // 何千行も続くことがあるので、まとめ直さずに、足した分だけを加える
      for (const x of list === prev ? [block] : list.items) {
        list.level = higher(list.level, x.level);
        list.what.push(...x.what);
        list.calls.push(...x.calls);
        list.warnings.push(...x.warnings);
      }
      return;
    }
    blocks.push(block);
  }

  // && と || でつないだもの。条件のあとなら分かれ道、ほかは「成功したら」「失敗したら」にする
  /** @param {any} ctx @param {ShellScript['items']} run @returns {FlowBlock} */
  function readRun(ctx, run) {
    const block = run.length === 1 ? readPipeline(ctx, run[0].node) : readChain(ctx, run);
    const last = run[run.length - 1].node;
    block.start = run[0].node.start;
    block.end = Math.max(last.end, heredocEnd(last));
    block.memo = [];
    return block;
  }
  /** @param {any} ctx @param {ShellScript['items']} run @returns {FlowBlock} */
  function readChain(ctx, run) {
    const tests = [];
    let k = 0;
    for (; k < run.length - 1; k++) {
      const { node } = run[k];
      const t = ctx.now.tell.test(node);
      if (!t) break;
      tests.push(t);
      if (run[k].op.text === '||') { k++; break; }
    }
    const rest = run.slice(k);
    const op = k ? run[k - 1].op.text : '';
    // a || b && c や a && b || c && d の終わりは、どちらの道からも動くので、2 つには分けられない
    const or = op === '||' ? k - 1 : run.findIndex((x, n) => n >= k && x.op && x.op.text === '||');
    const joins = or >= 0 && run.slice(or + 1, -1).some((x) => x.op && x.op.text === '&&');
    if (tests.length && !joins) {
      const from = run[0].node.start;
      const test = describe(ctx, {}, from, run[k - 1].node.end);
      /** @type {FlowBlock} */
      const block = { ...test, kind: 'if', short: true, question: question(tests.map((t) => (tests.length > 1 && /、または、/.test(t) ? `「${t}」` : t)).join('、かつ、').replace(/」(?=、かつ、|$)/g, '」が成り立つ').replace(/が成り立つが成り立/g, 'が成り立')), inside: ctx.now.tell.insideCond({ items: run.slice(0, k) }), test: [], branches: [] };
      const yes = { label: 'はい', blocks: [] };
      const no = { label: 'いいえ', blocks: [] };
      if (op === '||') no.blocks = [readRun(ctx, rest)];
      else {
        const cut = rest.findIndex((x) => x.op && x.op.text === '||');
        if (cut >= 0 && cut < rest.length - 1) {
          yes.blocks = [readRun(ctx, rest.slice(0, cut + 1))];
          no.blocks = [readRun(ctx, rest.slice(cut + 1))];
          // a && b || c では、b が失敗したときにも c が動く
          block.also = !quiet(yes.blocks);
        } else yes.blocks = [readRun(ctx, rest)];
      }
      block.branches = [yes, no];
      return block;
    }
    const parts = run.map((x, i) => {
      const block = readRun(ctx, [x]);
      // && と || が混じると、前のものだけでなく、そこまでの結果で決まる
      const when = i ? (run[i - 1].op.text === '&&' ? 'ok' : 'ng') : '';
      const mixed = new Set(run.slice(0, i).map((x) => x.op.text)).size > 1;
      return { when, whole: i > 1 && mixed, all: i > 1 && !mixed, block };
    });
    return { kind: 'chain', parts, level: null, what: [], calls: [], warnings: [] };
  }
  // 失敗することのない文だけか（echo と変数の代入と exit）
  const quiet = (blocks) => blocks.every((b) => b.plain || b.jump);
  const question = (t) => `${t}か`.replace(/であるか$/, 'か');

  function heredocEnd(node) {
    let end = 0;
    const seen = (x) => {
      if (!x) return;
      for (const r of x.redirs || []) if (r.bodyEnd) end = Math.max(end, r.bodyEnd);
      if (x.cmds) x.cmds.forEach(seen);
    };
    seen(node);
    return end;
  }

  /** @param {any} ctx @param {any} p @returns {FlowBlock} */
  function readPipeline(ctx, p) {
    const { cmds } = p;
    if (p.coproc) return readDo(ctx, p);
    if (cmds.length === 1 && cmds[0].type !== 'simple') return readCompound(ctx, cmds[0], p, {});
    if (cmds.some((c) => !SIMPLE.has(c.type))) {
      // パイプの途中に while などがあるとき
      const parts = [];
      let run = [];
      const flush = () => {
        if (!run.length) return;
        const part = { cmds: run, pipes: p.pipes.slice(cmds.indexOf(run[0])), start: run[0].start, end: run[run.length - 1].end, timed: false, negated: false, piped: run[0] !== cmds[0] };
        parts.push(readDo(ctx, part));
        run = [];
      };
      cmds.forEach((c, k) => {
        if (SIMPLE.has(c.type)) { run.push(c); return; }
        flush();
        // パイプのそれぞれは、別のシェルで動く。zsh の最後のものだけは、今のシェルで動く
        const outer = ctx.inside;
        if (!(ctx.now.zsh && k === cmds.length - 1)) ctx.inside = 'パイプのこの部分';
        parts.push(Object.assign(readCompound(ctx, c, p, { piped: k > 0 }), { start: c.start, end: c.end }));
        ctx.inside = outer;
      });
      flush();
      parts.forEach((b) => { b.memo = []; });
      return { kind: 'pipe', parts, level: null, what: [], calls: [], warnings: [] };
    }
    return readDo(ctx, p);
  }
  const SIMPLE = new Set(['simple', 'cond', 'arithcmd']);

  /** @param {any} ctx @param {any} p @returns {FlowBlock} */
  function readDo(ctx, p) {
    const block = describe(ctx, { kind: 'do', start: p.start, end: Math.max(p.end, heredocEnd(p)), steps: ctx.now.tell.steps(p, ctx.inside) }, p.start, Math.max(p.end, heredocEnd(p), p.start + 1));
    notePassed(ctx, p, block.steps);
    const c = p.cmds[0];
    if (!c || p.cmds.length > 1 || c.type !== 'simple') return block;
    if (block.calls.some((x) => x.pick)) block.steps = [{ ...block.steps[0], text: `${C(ctx.pick.word)} の値と同じ名前の関数（${ctx.pick.names.map(C).join(' か ')}）を動かす`, kids: [] }];
    const info = ctx.now.tell.info(c);
    if (ctx.now.tell.past(c)) block.past = true;
    const jump = root.Jumps.of(c).replace('exec', 'exit');
    if (jump) block.jump = jump === 'exit' && ctx.inside ? 'leave' : jump;
    if (c.redirs.length || block.warnings.length) return block;
    if (!info.nameWord || /^(?:local|export|readonly|declare|typeset|set|shopt|shift|unset)$/.test(info.name)) block.plain = 'var';
    else if (/^(?:echo|printf|print)$/.test(info.name)) block.plain = 'say';
    return block;
  }

  // ファイルの中で作っている関数の名前。case の枝ごとに全文を読み直さないように、最後に読んだものを覚えておく
  /** @type {{ text: string, names: Set<string> }} */
  let lastMade = { text: '', names: new Set() };
  /** @param {string} text @returns {Set<string>} */
  function madeNames(text) {
    if (lastMade.text !== text) lastMade = { text, names: new Set([...text.matchAll(/(?:^|[\n;])\s*(?:function\s+)?([\w-]+)\s*(?:\(\s*\)|\{)/g)].map((m) => m[1])) };
    return lastMade.names;
  }

  // 中に文の並びを持つもの
  /** @param {any} ctx @param {ShellCommand} node @param {any} p @param {{ piped?: boolean }} env @returns {FlowBlock} */
  function readCompound(ctx, node, p, env) {
    const inner = (script, limit) => (script ? readScript(ctx, script, limit) : []);
    const files = (extra) => {
      // done > file のように、全体に付けた行き先
      const out = Effect.redirs(node.redirs);
      return Object.assign({ level: out.length ? 'change' : null, what: out, calls: [], warnings: [], io: ctx.now.tell.redirs(node) }, extra);
    };
    const testOf = (script) => {
      const t = ctx.now.tell.cond(script);
      const from = script.items.length ? script.items[0].node.start : script.start;
      const inside = ctx.now.tell.insideCond(script);
      if (t) return { ...describe(ctx, {}, from, script.end), text: t, inside, blocks: [] };
      const only = script.items.length === 1 ? script.items[0].node : null;
      const negated = Boolean(only && only.negated);
      if (negated) only.negated = false;
      const blocks = readScript(ctx, script, script.end);
      if (negated) only.negated = true;
      return { level: null, what: [], calls: [], warnings: [], text: '', negated, inside: [], blocks, many: script.items.length > 1 };
    };
    switch (node.type) {
      case 'if': {
        const block = files({ kind: 'if', branches: [], test: [] });
        const list = node.clauses.map((c, k) => {
          const next = node.clauses[k + 1];
          const limit = next ? next.cond.start : node.otherwise ? node.otherwise.start : node.end;
          return { test: testOf(c.cond), blocks: inner(c.body, limit) };
        });
        const other = node.otherwise ? inner(node.otherwise, node.end) : null;
        if (list.length === 1) {
          const { test, blocks } = list[0];
          block.question = test.text ? question(test.text) : test.many ? '最後のコマンドが成功するか' : `次のコマンドが${test.negated ? '失敗' : '成功'}するか`;
          block.test = test.blocks;
          block.inside = test.inside;
          mix(block, test);
          block.branches = [{ label: 'はい', blocks }, { label: 'いいえ', blocks: other || [] }];
        } else {
          block.question = '上から順に調べて、はじめに成り立った所だけを実行する';
          block.branches = list.map(({ test, blocks }) => {
            mix(block, test);
            return { text: test.text ? `${test.text}とき` : `次のコマンドが${test.negated ? '失敗' : '成功'}したとき`, test: test.blocks, inside: test.inside, blocks };
          });
          block.branches.push({ text: 'どれでもないとき', other: true, blocks: other || [] });
        }
        return block;
      }
      case 'case': {
        const block = files({ kind: 'if', branches: [], test: [], question: `${node.word ? ctx.now.tell.value(node.word) : '値'} がどれに合うか`.replace('の出力 が', 'の出力が'), inside: node.word ? ctx.now.tell.inside([node.word]) : [] });
        // getopts で受け取ったオプションを見分けるとき
        const opt = node.word && new RegExp(`\\bgetopts\\s+\\S+\\s+${node.word.text.replace(/[^\w]/g, '')}\\b`).test(ctx.text);
        const made = madeNames(ctx.text);
        node.items.forEach((x, k) => {
          const all = x.patterns.some((w) => w.text === '*');
          const limit = node.items[k + 1] ? node.items[k + 1].start : node.end;
          const outer = ctx.pick;
          const names = x.patterns.map((w) => w.value).filter((n) => /^[\w-]+$/.test(n));
          if (node.word && names.length === x.patterns.length && names.every((n) => made.has(n))) ctx.pick = { word: text(node.word), names };
          const blocks = inner(x.body, limit);
          ctx.pick = outer;
          block.branches.push({ text: all ? 'どれにも合わないとき' : (opt && x.patterns.length === 1 && { '\\?': '知らないオプションのとき', '?': '知らないオプションのとき', ':': '値が足りないとき' }[x.patterns[0].value === '?' ? '?' : x.patterns[0].text]) || `${x.patterns.map((w) => C(w.text)).join(' か ')} のとき`, other: all, blocks, fall: x.end_ === ';&' ? 'next' : x.end_ === ';;&' ? 'more' : '' });
        });
        if (!block.branches.some((x) => x.other)) block.branches.push({ text: 'どれにも合わないとき', other: true, blocks: [] });
        return block;
      }
      case 'loop': {
        const said = ctx.now.tell.node({ ...node, redirs: (node.redirs || []).filter((r) => r.op === '<') }, env).replace(/、?次を繰り返す/, '、繰り返す');
        const block = files({ kind: 'loop', text: said, test: [] });
        const first = node.cond.items.length === 1 ? node.cond.items[0].node.cmds[0] : null;
        const name = first && first.type === 'simple' ? ctx.now.tell.info(first).name : '';
        const plain = ctx.now.tell.cond(node.cond) || ctx.now.tell.always(node.cond) !== null || (node.kind === 'while' && /^(?:read|getopts)$/.test(name) && node.cond.items[0].node.cmds.length === 1);
        // while read … done < <(コマンド) の、読むもの
        block.inside = ctx.now.tell.inside((node.redirs || []).flatMap((r) => (r.op === '<' && r.target ? [r.target] : [])));
        if (plain) {
          mix(block, describe(ctx, {}, node.start, node.cond.end));
          block.inside.push(...ctx.now.tell.insideCond(node.cond));
        }
        else {
          mix(block, describe(ctx, {}, node.start, node.cond.start));
          const test = testOf(node.cond);
          block.test = test.blocks;
          block.inside.push(...test.inside);
          mix(block, test);
          if (test.text) block.text = `${test.text}${node.kind === 'while' ? '間' : '状態になるまで'}、繰り返す`;
          else block.text = `${test.many ? '最後' : '次'}のコマンドが${(node.kind === 'while') === !test.negated ? '成功' : '失敗'}する間、繰り返す`;
        }
        if (ctx.now.tell.always(node.cond) === (node.kind === 'while')) block.endless = true;
        block.body = inner(node.body, node.end);
        return block;
      }
      case 'for': case 'cfor': {
        const block = files({ kind: 'loop', text: ctx.now.tell.node({ ...node, redirs: [], body: { items: [], start: node.body.start, end: node.body.start } }).replace(/、次を繰り返す/, '、繰り返す').replace('に入れて、次を繰り返す', 'に入れて、繰り返す'), inside: node.type === 'for' ? ctx.now.tell.inside(node.words || []) : [], test: [] });
        mix(block, describe(ctx, {}, node.start, node.body.items.length ? node.body.items[0].node.start : node.end));
        if (node.type === 'for') block.from = sourcesOf(ctx, node);
        block.body = inner(node.body, node.end);
        return block;
      }
      case 'func': {
        const body = node.body && (node.body.type === 'group' || node.body.type === 'subshell') ? node.body : null;
        /** @type {FlowFunc} */
        const f = { name: node.name ? node.name.value : '', start: node.start, end: node.end, memo: [], calls: [], blocks: [], wraps: root.CommandAnalyze.wrapAt(node) };
        const before = ctx.model.calls.length;
        const outer = ctx.noted, shell = ctx.inside;
        ctx.noted = new Set();
        ctx.inside = node.body && node.body.type === 'subshell' ? '( ) の中' : '';
        f.blocks = body ? inner(body.body, node.end) : node.body ? [Object.assign(readPipeline(ctx, { cmds: [node.body], pipes: [], start: node.body.start, end: node.body.end }), { start: node.body.start, end: node.body.end, memo: [] })] : [];
        // f() { … } > file の行き先は、動かすたびに開く
        if (body && body.redirs.length) f.blocks = [{ ...describe(ctx, {}, body.redirs[0].start, node.end), kind: 'group', sub: body.type === 'subshell', text: '次をまとめて実行する', body: f.blocks, level: Effect.redirs(body.redirs).length ? 'change' : null, what: Effect.redirs(body.redirs), io: ctx.now.tell.redirs(body), start: body.start, end: node.end, memo: [] }];
        ctx.noted = outer;
        ctx.inside = shell;
        f.params = node.body ? paramsOf(node.body, ctx.now) : [];
        f.calls = ctx.model.calls.slice(before);
        for (const c of f.calls) if (!c.within) c.within = f.name;
        ctx.model.funcs.push(f);
        // a b() { … } のように、同じ中身の関数を 2 つ以上作るもの（zsh）
        const others = (node.names || []).map((w) => w.value).filter((n) => n !== f.name);
        for (const name of others) ctx.model.funcs.push({ ...f, name });
        // 自分を呼び続ける関数の注意は、関数の始まりに付いている
        const { warnings } = describe(ctx, {}, node.start, node.body ? node.body.start : node.end);
        return { kind: 'def', func: f, names: [f.name, ...others], level: null, what: [], calls: [], warnings };
      }
      case 'group': if (node.always) {
        const part = (/** @type {ShellScript} */ body, text) => ({ ...files({ kind: 'group', sub: false, text, body: inner(body, body.end) }), start: body.start, end: body.end, memo: [] });
        return files({ kind: 'group', sub: false, text: '前半が失敗しても、途中で終わっても、後半は必ず実行する', body: [part(node.body, 'はじめに実行する'), part(node.always, '最後に必ず実行する')] });
      } else if (node.anon) return files({ kind: 'group', sub: false, text: `名前のない関数として、すぐに実行する${node.args.length ? `（${node.args.map((/** @type {ShellWord} */ w) => C(w.text)).join('、')} を引数として渡す）` : ''}`, body: inner(node.body, node.end) });
      // falls through
      case 'subshell':
      {
        const outer = ctx.inside;
        if (node.type === 'subshell') ctx.inside = '( ) の中';
        const body = inner(node.body, node.end);
        ctx.inside = outer;
        return files({ kind: 'group', sub: node.type === 'subshell', body });
      }
      default:
        return describe(ctx, { kind: 'do', start: node.start, end: node.end, steps: ctx.now.tell.steps({ cmds: [node], pipes: [], timed: p.timed, negated: p.negated }) }, node.start, node.end);
    }
  }
  function mix(block, x) {
    block.level = higher(block.level, x.level);
    block.what.push(...x.what);
    block.calls.push(...x.calls);
    block.warnings.push(...x.warnings);
  }

  // ---------- 変数と引数 ----------

  const KNOWN = new Set('HOME PATH PWD OLDPWD USER LOGNAME SHELL LANG LC_ALL TERM HOSTNAME RANDOM SECONDS LINENO UID EUID PPID IFS OPTARG OPTIND REPLY BASH BASH_SOURCE BASH_VERSION BASH_LINENO FUNCNAME PIPESTATUS TMPDIR EDITOR BASHPID OSTYPE HOSTTYPE COLUMNS LINES DIRSTACK GROUPS SHLVL BASH_REMATCH BASH_COMMAND'.split(' '));

  /** @param {ShellScript} ast @param {Explained} now @returns {FlowFile['vars']} */
  function readVars(ast, now) {
    const set = new Set();
    const used = new Map();
    const args = new Set();
    const go = (n, inFunc) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { for (const x of n) go(x, inFunc); return; }
      if (n.type === 'func') { go(n.body, true); return; }
      if (n.type === 'param') {
        if (/^(?:[1-9]\d*|[@*#])$/.test(n.name)) { if (!inFunc) args.add(n.name); } else if (/^[A-Za-z_]\w*$/.test(n.name) && !used.has(n.name)) used.set(n.name, { start: n.start, fallback: /^:?[-=]/.test(n.rest || '') });
      }
      if (n.type === 'for') for (const w of n.names || (n.name ? [n.name] : [])) set.add(w.value);
      if (n.assign) set.add(n.assign.name);
      for (const k of Object.keys(n)) if (!SKIP.has(k)) go(n[k], inFunc);
    };
    go(ast, false);
    // (( i = 0 )) や for (( )) の中で決めたもの
    for (const m of now.src.matchAll(/\bcoproc\s+(\w+)/g)) set.add(m[1]);
    for (const m of now.src.matchAll(/\(\(\s*([^)]*)/g)) for (const v of m[1].matchAll(/([A-Za-z_]\w*)\s*(?:[-+*/%]?=(?!=)|\+\+|--)/g)) set.add(v[1]);
    for (const { info } of now.commands) {
      const ops = info.operands.map((o) => o.word.value);
      if (/^(?:read|local|declare|typeset|readonly|export|mapfile|readarray|unset|integer|float|private|vared)$/.test(info.name)) {
        for (const v of ops) if (info.name !== 'export' || v.includes('=')) set.add(v.replace(/[+[=?].*$/, ''));
        for (const o of info.opts) if (o.key === '-a' && o.value) set.add(o.value);
      } else if (info.name === 'getopts' && ops[1]) set.add(ops[1]);
      else if (info.name === 'printf') for (const o of info.opts) if (o.key === '-v' && o.value) set.add(o.value);
    }
    const outside = [...used].filter(([k]) => !set.has(k) && !KNOWN.has(k) && !(now.zsh && Object.prototype.hasOwnProperty.call(root.ZshText.VARS, k))).map(([name, v]) => ({ name, ...v }));
    return { args: [...args].sort(), outside, set };
  }
  const SKIP = new Set(['pipeline', 'pipeIndex', 'start', 'end', 'assign']);

  // ---------- スクリプトどうしの関係 ----------

  const parts = (path) => path.replace(/\\/g, '/').split('/').filter((x) => x && x !== '.');

  // path で呼んでいるのが、貼り付けたスクリプトのどれか。名前が同じものが複数あれば、場所もいちばん合うもの
  /** @param {{ name: string }[]} files @param {string} path */
  function resolve(files, path) {
    const want = parts(path);
    const last = want[want.length - 1];
    if (!last) return -1;
    let best = -1;
    let score = 0;
    files.forEach((f, k) => {
      const have = parts(f.name);
      let n = 0;
      while (n < want.length && n < have.length && want[want.length - 1 - n] === have[have.length - 1 - n]) n++;
      if (n > score) { best = k; score = n; }
    });
    return best;
  }

  // files は [{ name, text }]。すべてを読んで、つながりを付ける
  /** @param {{ name: string, text: string }[]} files @returns {FlowProject} */
  function build(files) {
    const first = files.map((f) => readFile(f, []));
    // source で読み込んだスクリプトの関数は読み込んだ側でも使える。読み込まれた側も読み込む側の関数を使える
    const group = files.map((_, k) => k);
    const top = (k) => (group[k] === k ? k : top(group[k]));
    first.forEach((m, k) => {
      for (const c of m.calls) if (c.type === 'script' && c.mode === 'source') { const to = resolve(files, c.path); if (to >= 0) group[top(to)] = top(k); }
    });
    const models = first.map((m, k) => {
      /** @type {Map<string, number | null>} */
      const names = new Map();
      first.forEach((o, j) => { if (j !== k && top(j) === top(k)) for (const f of o.funcs) names.set(f.name, names.has(f.name) && names.get(f.name) !== f.wraps ? null : f.wraps); });
      return names.size ? readFile(files[k], [...names]) : m;
    });
    models.forEach((m, k) => {
      m.index = k;
      m.near = models.map((_, j) => j).filter((j) => j !== k && top(j) === top(k));
      for (const c of m.calls) {
        c.from = k;
        if (c.type === 'script') c.to = resolve(files, c.path);
        else c.to = [k, ...m.near].find((j) => models[j].funcs.some((f) => f.name === c.name));
      }
      // 一緒に動くスクリプトで決めている変数は、外から来るものではない
      m.vars.outside = m.vars.outside.filter((v) => !m.near.some((j) => models[j].vars.set.has(v.name)));
    });
    const project = { files: models, links: linksOf(models) };
    project.level = (call) => callLevel(project, call, new Set());
    return project;
  }

  // 関数の定義。同じ名前が複数あれば、呼ぶ所より前で、いちばんあとに書いたもの。ほかの関数の中や、ほかのスクリプトから呼ぶときは、いつ動くか分からないので、いちばんあとに書いたもの
  /** @param {FlowProject} project @param {Partial<ScriptCall>} call */
  function funcOf(project, call) {
    const m = project.files[call.to];
    if (!m) return null;
    const list = m.funcs.filter((f) => f.name === call.name);
    const before = call.from === call.to && !call.within ? list.filter((f) => f.start < call.start) : [];
    return before[before.length - 1] || list[list.length - 1] || null;
  }
  // 呼んだときに動くかもしれない定義のすべて。if の中などで分けて作った関数は、どれが動くか決められない
  /** @param {FlowProject} project @param {Partial<ScriptCall>} call */
  function funcsOf(project, call) {
    const last = funcOf(project, call);
    if (!last) return [];
    const m = project.files[call.to];
    const always = new Set(m.now.asts.flatMap((a) => a.items).filter((x, k, all) => x.node.cmds.length === 1 && !(k && all[k - 1].op && /^(?:&&|\|\|)$/.test(all[k - 1].op.text))).map((x) => x.node.cmds[0].start));
    const list = m.funcs.filter((f) => f.name === call.name && f.start <= last.start).sort((a, b) => a.start - b.start);
    let from = 0;
    list.forEach((f, k) => { if (always.has(f.start)) from = k; });
    return list.slice(from);
  }

  // 呼び出した先で変更が起きるか
  /** @param {FlowProject} project @param {Partial<ScriptCall>} call @param {Set<string>} seen @returns {EffectLevel | null} */
  function callLevel(project, call, seen) {
    const own = call.type === 'func' ? funcsOf(project, call) : [];
    const key = `${call.type} ${call.to} ${call.name || ''} ${own.length ? own[own.length - 1].start : ''}`;
    if (seen.has(key)) return null;
    seen.add(key);
    if (call.type === 'script') return call.to >= 0 ? blocksLevel(project, project.files[call.to].blocks, seen) : 'maybe';
    return own.length ? own.reduce((/** @type {any} */ level, f) => higher(level, blocksLevel(project, f.blocks, seen)), null) : 'maybe';
  }
  /** @param {FlowProject} project @param {FlowBlock[]} blocks @param {Set<string>} seen */
  function blocksLevel(project, blocks, seen) {
    let level = null;
    eachBlock(blocks, (b) => {
      level = higher(level, b.level);
      if (b.kind !== 'list') for (const c of b.calls) level = higher(level, callLevel(project, c, seen));
    });
    return level;
  }

  // 1 つの関数の定義の中で、変更が起きるか
  /** @param {FlowProject} project @param {FlowFunc} f */
  const funcLevel = (project, f) => blocksLevel(project, f.blocks, new Set());

  // 中の部品まで、書いた順に fn に渡す
  /** @param {FlowBlock[]} blocks @param {(block: FlowBlock) => void} fn */
  function eachBlock(blocks, fn) {
    for (const b of blocks) {
      fn(b);
      if (b.test) eachBlock(b.test, fn);
      if (b.items) eachBlock(b.items, fn);
      if (b.parts) eachBlock(b.parts.map((x) => x.block || x), fn);
      if (b.branches) for (const x of b.branches) { eachBlock(x.test || [], fn); eachBlock(x.blocks, fn); }
      if (b.body) eachBlock(b.body, fn);
    }
  }

  // どのスクリプトがどれを呼ぶか。同じ相手を同じ形で何度呼んでも、線は 1 本にする
  /** @param {FlowFile[]} models @returns {FlowLink[]} */
  function linksOf(models) {
    const links = [];
    models.forEach((m, k) => {
      for (const c of m.calls) {
        if (c.type !== 'script') continue;
        const missing = c.to < 0 ? parts(c.path).pop() || c.path : '';
        const same = links.find((l) => l.from === k && l.to === c.to && l.mode === c.mode && l.missing === missing);
        if (same) same.calls.push(c);
        else links.push({ from: k, to: c.to, missing, path: c.path, mode: c.mode, calls: [c] });
      }
    });
    return links;
  }

  // 呼び出しの関係を、呼ぶ側を上にした木にする。輪になっている所と 2 度目に出てくる所は先をたどらない
  /** @param {FlowProject} project */
  function treeOf(project) {
    const { files, links } = project;
    const called = new Set(links.filter((l) => l.to >= 0 && l.to !== l.from).map((l) => l.to));
    const shown = new Set();
    const grow = (k, path) => {
      const again = shown.has(k);
      shown.add(k);
      return {
        file: k, again: again && links.some((l) => l.from === k),
        kids: again ? [] : links.filter((l) => l.from === k).map((l) => (l.to < 0 ? { missing: l.missing, link: l, kids: [] } : path.includes(l.to) ? { file: l.to, link: l, loop: true, kids: [] } : { ...grow(l.to, [...path, l.to]), link: l })),
      };
    };
    const roots = files.map((_, k) => k).filter((k) => !called.has(k)).map((k) => grow(k, [k]));
    // 互いに呼び合っていて、始まりが決まらないもの
    files.forEach((_, k) => { if (!shown.has(k)) roots.push(grow(k, [k])); });
    return roots;
  }

  // 変更が起きる所の一覧。ほかのスクリプトを呼んだ先で起きるものは、呼ぶ所を入れる（同じスクリプトの関数の中は、その場所がそのまま入る）
  /** @param {FlowFile} model @param {FlowProject} project */
  function changesOf(model, project) {
    const out = [];
    const go = (blocks, within) => eachBlock(blocks, (b) => { 
      if (b.kind === 'list') return;
      const what = b.level === 'change' ? [...b.what] : [];
      for (const c of b.calls || []) {
        if (c.to >= 0 && c.to !== model.index && project.level(c) === 'change') what.push(c.type === 'func' ? `${C(project.files[c.to].name)} の関数 ${C(c.name)} の中で、変更が起きる` : `呼び出した ${C(project.files[c.to].name)} の中で、変更が起きる`);
      }
      if (what.length) out.push({ block: b, within, what: [...new Set(what), ...(b.past ? ['手前で抜けるので、ここは動かない'] : [])] });
    });
    go(model.blocks, '');
    for (const f of model.funcs) go(f.blocks, f.name);
    return out.sort((a, b) => a.block.start - b.block.start);
  }

  const baseName = (path) => parts(path).pop() || path;

  root.ScriptFlow = { zshName, build, passes, paramUse, paramName, baseName, funcOf, funcsOf, funcLevel, eachBlock, treeOf, changesOf, lineAt, resolve };
})(typeof window !== 'undefined' ? window : globalThis);
