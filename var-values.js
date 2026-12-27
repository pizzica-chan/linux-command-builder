/*
 * 変数の値が、その場所で何になるかを調べる。
 *   c='rm -rf /'; c='ls'; bash -c "$c" の $c は ls だけ。if の中や、繰り返し、関数の中で変わるものは、どれも候補にする
 * 配列、read で受け取った文字、echo を書いた $( ) の出力、declare -n の別名も見る。
 * 注意を出すためだけに使う。はっきりしないときは、候補を多めに残す
 */
(function (root) {
  'use strict';

  /** @typedef {{ v: string, t: string }} Item 配列の要素。v は値、t はコマンドの行に並べるときの書き方 */
  /** @typedef {string | Item[]} Value 文字列か、配列（間の空いた配列もある） */
  /** @typedef {{ list: Value[], lost: boolean, fed: boolean }} Values list は候補。lost は、決まらない値が入ることもあるか。fed は、それが read などで受け取ったものか */
  /** @typedef {{ kind: string, node: any, at: number }} Frame at は、並びの中の何番目か */
  /** @typedef {{ path: Frame[], seq: number }} Spot */
  /** @typedef {(u: Spot, depth: number) => Value[] | null} Source */
  /** @typedef {Spot & { mode: 'set' | 'append' | 'item', key: number, from: Source, local: boolean, maybe: boolean, read: boolean, array: boolean, open: boolean, own: Spot }} Put own は、書いてある所。open は、コマンドの名前になる所に、書いてない言葉が入ることがあるか */

  const MOST = 5; // 候補の数
  const DEEP = 3; // 変数の中の変数を、たどる深さ
  const LIMIT = 200000; // 見比べる回数
  const LONG = 200; // 配列の要素の数

  // 決まった値を入れる組み込みのコマンド
  const DECLARE = /^(?:export|declare|typeset|local|readonly)$/;
  const VAR = /^[A-Za-z_]\w*$/;
  // $c、${c}、${c[0]}、${c[@]}、${c:-ls}
  const USE = /\$(?:(\w+)|\{(\w+)(?:\[([^\]]*)\])?(?:(:?[-=])([^{}`]*))?\})/;

  const quote = (/** @type {string} */ v) => (/^[\w./=:@%+,-]+$/.test(v) ? v : `'${v.replace(/'/g, "'\\''")}'`);
  const itemOf = (/** @type {string} */ v) => ({ v, t: quote(v) });
  const split = (/** @type {string} */ s) => s.split(/[ \t\n]+/).filter(Boolean);
  const same = (/** @type {Value} */ a, /** @type {Value} */ b) => a === b || typeof a !== 'string' && typeof b !== 'string' && JSON.stringify(a) === JSON.stringify(b);
  /** @param {any[]} parts 丸ごとが 1 つの $( ) なら、その中身 */
  const onlyCommand = (parts) => {
    const p = parts.length === 1 && parts[0].type === 'double' ? parts[0].parts : parts;
    return p.length === 1 && /^(?:command|procsub)$/.test(p[0].type) && p[0].body ? p[0].body : null;
  };

  /** @param {any[]} asts @param {any[]} commands */
  function of(asts, commands) {
    /** @type {Map<any, Spot>} */
    const where = new Map();
    /** @type {Map<string, Put[]>} */
    const puts = new Map();
    /** @type {Map<any, Set<string>>} 必ず値を入れる変数。{ } や if で囲んだものを見るときに使う */
    const sets = new Map();
    /** @type {Map<string, { to: string | null, at: Spot, func: any }[]>} declare -n の別名 */
    const refs = new Map();
    /** @type {Set<string>} declare -i で、数だけが入る変数 */
    const numbers = new Set();
    /** @type {Map<string, any[]>} 関数の名前と、その定義 */
    const funcs = new Map();
    /** @type {Map<string, Spot[]>} 名前で呼ぶ所 */
    const calls = new Map();
    /** @type {Map<any, Set<string>>} 関数の中だけの変数 */
    const locals = new Map();
    const backs = new Set(); // return のある関数
    const said = new Set(); // 引数や値に出てくる言葉。関数の名前が混じっていれば、いつ動くか分からない
    const seen = new Set();
    /** @type {any[]} */
    const heads = []; // "$cmd" のように、変数で決まるコマンドの名前
    let apart = false; // bash -c '…' のような、別のシェルの中か
    let seq = 0;
    let left = LIMIT;
    let vague = false; // 決まらない値が混じることのある変数を使ったか

    const funcOf = (/** @type {Frame[]} */ path) => { for (let k = path.length - 1; k >= 0; k--) if (path[k].kind === 'func') return path[k].node; return null; };
    // declare -n r=c のあとの r は、c のこと。先が分からなければ null
    /** @param {string} name @param {Spot} u @returns {string | null} */
    function named(name, u) {
      for (let k = 0; k < DEEP; k++) {
        const list = (refs.get(name) || []).filter((r) => (!r.func || u.path.some((f) => f.node === r.func)) && after(u, r.at) > 0);
        const ref = list[list.length - 1];
        if (!ref) return name;
        if (!ref.to || ref.to === name) return null;
        name = ref.to;
      }
      return null;
    }
    const put = (/** @type {string} */ name, /** @type {Partial<Put>} */ x, /** @type {Frame[]} */ path) => {
      const here = { path, seq: ++seq };
      const to = named(name, here);
      const list = puts.get(to || name) || [];
      if (!list.length) puts.set(to || name, list);
      const own = funcOf(path);
      list.push({ ...here, own: here, mode: 'set', key: 0, from: () => null, maybe: false, read: false, array: false, open: true, ...x, local: Boolean(x.local || own && locals.has(own) && /** @type {Set<string>} */ (locals.get(own)).has(name)) });
    };
    const fixed = (/** @type {Value} */ v) => () => [v];
    const number = (/** @type {string} */ text) => fixed(/^\s*[-+]?\d+\s*$/.test(text) ? text.trim() : '0');
    // ((c = 1)) や let c=1、for ((i = 0; …)) で入る数
    const count = (/** @type {string} */ text, /** @type {Frame[]} */ path, /** @type {any} */ node) => {
      for (const m of text.matchAll(/(?<![\w$])([A-Za-z_]\w*)\s*(?:([-+*\/%&|^]|<<|>>)?=(?!=)\s*([^,;)]*)|\+\+|--)|(?:\+\+|--)([A-Za-z_]\w*)/g)) {
        // a && (c = 1) のように、動かないことがあるもの
        const maybe = /&&|\|\||\?/.test(text);
        put(m[1] || m[4], { open: false, from: number(m[2] || !m[3] ? '' : m[3]), maybe }, path);
        if (!maybe) mark(node, m[1] || m[4]);
      }
    };
    const mark = (/** @type {any} */ node, /** @type {string} */ name) => { const s = sets.get(node) || new Set(); sets.set(node, s.add(name)); };

    // x=値、x+=値、x[0]=値
    const assign = (/** @type {any} */ n, /** @type {any} */ a, /** @type {Frame[]} */ path, /** @type {boolean} */ local, /** @type {boolean} */ whole) => {
      const m = /^([A-Za-z_]\w*)(?:\[([^\]]*)\])?(\+?)=/.exec(a.value);
      if (!m) return;
      const list = a.parts.find((/** @type {any} */ x) => x.type === 'array');
      const array = Boolean(list);
      const first = list && (list.words[0] || { text: '' });
      const key = m[2] === undefined ? 0 : /^\d+$/.test(m[2]) && +m[2] < LONG ? +m[2] : -1;
      const int = numbers.has(m[1]);
      put(m[1], {
        mode: m[2] !== undefined && !m[3] ? 'item' : m[3] ? 'append' : 'set', key: m[3] && m[2] !== undefined ? -1 : key, local, open: key < 0 || !(m[2] !== undefined && key > 0) && /[$`]/.test(first ? first.text : a.value), array: array || m[2] !== undefined || whole,
        from: int && !array ? number(m[3] || a.dynamic ? '' : a.value.slice(m[0].length)) : (u, depth) => valueOf(a, m[0].length, u, depth),
      }, path);
      if (m[2] === undefined && !m[3]) mark(n, m[1]);
    };
    // read や mapfile が受け取る文字。<<< や < <(echo …) で渡したものだけ
    /** @param {any} n @returns {(u: Spot, depth: number) => string[] | null} */
    const fedBy = (n) => (u, depth) => {
      const r = [...n.redirs].reverse().find((/** @type {any} */ x) => /^(?:<|<<<|<<-?)$/.test(x.op) && x.fd === null);
      if (!r || n.assigns.length) return null;
      if (r.op === '<') { const body = r.target && onlyCommand(r.target.parts); return body && known(output(body, u, depth)); }
      if (r.op === '<<<') return r.target ? settled(r.target, r.target.value, u, depth) : null;
      return r.body ? known(/\$|`/.test(r.body.text) ? null : [r.body.text]) : null;
    };
    const known = (/** @type {string[] | null} */ list) => (list && list.some((t) => /\$[\w{(]|`/.test(t)) ? null : list);
    const receive = (/** @type {any} */ n, /** @type {string} */ name, /** @type {Frame[]} */ path) => {
      const lines = name !== 'read';
      const text = fedBy(n);
      let plain = true;
      let array = lines;
      let bare = false;
      const names = [];
      for (let k = 1; k < n.words.length; k++) {
        const v = n.words[k].value;
        const m = /^-([a-zA-Z]+)$/.exec(v);
        if (!m || bare) { if (VAR.test(v)) names.push(v); continue; }
        const at = m[1].search(lines ? /[dnOsuCc]/ : /[apdinNtu]/);
        if (at < 0) continue;
        if (!lines && m[1][at] === 'a') { array = true; bare = true; continue; }
        if (!/[pti]/.test(m[1][at])) plain = false;
        if (at === m[1].length - 1) k++;
      }
      if (!names.length) names.push(lines ? 'MAPFILE' : 'REPLY');
      if (array) names.length = 1;
      names.forEach((x, k) => {
        mark(n, x);
        put(x, {
          read: true, array,
          from: (u, depth) => {
            const got = plain ? text(u, depth) : null;
            return got && got.map((t) => {
              if (lines) return t.replace(/\n$/, '').split('\n').slice(0, LONG).map(itemOf);
              const line = t.split('\n')[0];
              if (array) return split(line).slice(0, LONG).map(itemOf);
              const words = split(line);
              if (k < names.length - 1) return words[k] || '';
              return line.trim().replace(new RegExp(`^(?:\\S+\\s+){0,${k}}`), k < words.length ? '' : line.trim()).trim();
            });
          },
        }, path);
      });
    };

    const simple = (/** @type {any} */ n, /** @type {Frame[]} */ path) => {
      where.set(n, { path, seq: ++seq });
      const words = n.words;
      const name = words.length ? words[0].value : '';
      const own = funcOf(path);
      if (words.length) {
        if (words[0].dynamic && !apart) heads.push(words[0]);
        if (apart) said.add(name); else if (!words[0].dynamic) calls.set(name, [...calls.get(name) || [], { path, seq }]);
      }
      for (const w of [...words.slice(1), ...n.assigns]) for (const t of w.text.split(/[^\w.:-]+/)) if (t) said.add(t);
      if (!name) for (const a of n.assigns) assign(n, a, path, false, false);
      if (DECLARE.test(name)) {
        const flags = words.filter((/** @type {any} */ w) => /^-[a-zA-Z]+$/.test(w.value)).map((/** @type {any} */ w) => w.value).join('');
        // 関数の中の declare と local は、その関数の中だけのもの
        const local = Boolean(own) && !/^(?:export|readonly)$/.test(name) && !/g/.test(flags);
        for (const w of words.slice(1)) {
          const m = /^([A-Za-z_]\w*)(?:(?:\[[^\]]*\])?\+?=([\s\S]*))?$/.exec(w.value);
          if (!m) continue;
          if (local) locals.set(own, (locals.get(own) || new Set()).add(m[1]));
          if (/n/.test(flags) && !/^(?:export|readonly)$/.test(name)) {
            refs.set(m[1], [...refs.get(m[1]) || [], { to: !w.dynamic && VAR.test(m[2] || '') ? m[2] : null, at: { path, seq: ++seq }, func: local ? own : null }]);
            continue;
          }
          if (/i/.test(flags) && !own) numbers.add(m[1]);
          if (m[2] !== undefined) assign(n, w, path, local, /[aA]/.test(flags));
          else if (local) put(m[1], { open: false, from: fixed(/a/.test(flags) ? [] : ''), local, array: /a/.test(flags) }, path);
        }
      }
      if (/^(?:read|mapfile|readarray)$/.test(name)) receive(n, name, path);
      if (name === 'return' && own) backs.add(own);
      const args = words.slice(1).filter((/** @type {any} */ w) => !w.dynamic && VAR.test(w.value));
      if (name === 'getopts' || name === 'unset') for (const w of args) put(w.value, {}, path);
      if (name === 'printf' && words[1] && words[1].value === '-v' && words[2]) put(words[2].value.replace(/\[.*$/, ''), {}, path);
      if (name === 'let') for (const w of words.slice(1)) count(w.value, path, n);
      // : "${c:=ls}" は、c が空のときに値を入れる
      for (const w of words) for (const m of w.dynamic ? w.value.matchAll(/\$\{([A-Za-z_]\w*):?=([^{}$`]*)\}/g) : []) put(m[1], { from: fixed(m[2].replace(/^(["'])([\s\S]*)\1$/, '$2')), maybe: true }, path);
    };
    const walk = (/** @type {any} */ n, /** @type {Frame[]} */ path) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'script') {
        n.items.forEach((/** @type {any} */ item, /** @type {number} */ at) => {
          const here = [...path, { kind: 'list', node: n, at }];
          walk(item.node, alone(item) ? here : [...here, { kind: 'beside', node: item, at: 0 }]);
        });
        return;
      }
      if (n.type === 'simple') simple(n, path);
      if (n.type === 'func' && n.name) where.set(n, { path, seq: ++seq });
      if (n.type === 'func' && n.name) funcs.set(n.name.value, [...funcs.get(n.name.value) || [], n]);
      const kind = n.type === 'loop' || n.type === 'for' || n.type === 'cfor' ? 'loop' : n.type === 'func' ? 'func' : /^(?:subshell|command|procsub)$/.test(n.type || '') ? 'sub' : n.type && !/^(?:pipeline|simple|word|double|assign|array|arithcmd)$/.test(n.type) ? 'other' : '';
      const inner = kind ? [...path, { kind, node: n, at: 0 }] : path;
      if (n.type === 'arithcmd') count(n.text, path, n);
      if (n.type === 'arith' && n.text) count(n.text, path, n);
      if (n.type === 'cfor') count(n.expr || '', inner, n);
      // for の変数は、中身のはじめに入る
      if (n.type === 'for' && n.name && n.body) {
        const plain = n.words && n.words.length && n.words.every((/** @type {any} */ w) => !w.dynamic && !w.glob && !w.brace);
        const list = plain ? [...new Set(/** @type {string[]} */ (n.words.map((/** @type {any} */ w) => w.value)))].slice(0, MOST) : null;
        put(n.name.value, { open: !plain, from: () => list }, [...inner, { kind: 'list', node: n.body, at: -1 }]);
      }
      for (const [k, v] of Object.entries(n)) if (k !== 'pipeline') walk(v, inner);
    };
    const alone = (/** @type {any} */ item) => Boolean(item.node.cmds && item.node.cmds.length === 1 && !(item.op && item.op.text === '&'));
    for (const a of asts) walk(a, []);
    // bash -c '…' の中は、外側のコマンドの所にあるものとして見る。中で変えても、外は変わらない
    for (const c of commands) for (const n of c.info.nested) if (n.type === 'script') {
      apart = c.info.name !== 'eval';
      walk(n.ast, [...spot(c).path, { kind: apart ? 'sub' : 'other', node: n, at: 0 }]);
    }

    /** @param {any} c @returns {Spot} */
    function spot(c) {
      for (let up = c; up; up = up.parent) { const at = where.get(up.node); if (at) return at; }
      return { path: [], seq: Infinity };
    }
    // a が b より後ろなら正、前なら負
    /** @param {Spot} a @param {Spot} b */
    function after(a, b) {
      for (let k = 0; k < a.path.length && k < b.path.length && a.path[k].node === b.path[k].node; k++) if (a.path[k].at !== b.path[k].at) return a.path[k].at - b.path[k].at;
      return a.seq - b.seq;
    }

    // 何を呼ぶか分からないものがあるか。cmd=(ls); "${cmd[@]}" のように、書いてある言葉だけが入るなら、関数の名前は said にある
    const anyCall = heads.some((w) => {
      const m = /^"?\$(?:(\w+)|\{(\w+)(?:\[[@*0]\])?\})"?$/.exec(w.text);
      const list = m && puts.get(m[1] || m[2]);
      return !list || list.some((p) => p.open) || refs.has(/** @type {any} */ (m)[1] || /** @type {any} */ (m)[2]);
    });
    // いつ呼ばれるかが、すべて分かる関数か。その名前を呼ぶ所のほかに書いていれば、分からない
    /** @type {Map<any, Spot[] | null>} */
    const sure = new Map();
    /** @param {any} func @returns {Spot[] | null} */
    function callsOf(func) {
      const has = sure.get(func);
      if (has !== undefined) return has;
      const name = func.name ? func.name.value : '';
      const list = anyCall || !name || said.has(name) || (funcs.get(name) || []).length !== 1 ? null : calls.get(name) || [];
      sure.set(func, list);
      return list;
    }
    // 関数の中で入れた値は、呼んだ所で入るものとして見る
    /** @type {Map<string, Put[]>} */
    const spread = new Map();
    /** @param {string} name @returns {Put[]} */
    function putsOf(name) {
      const has = spread.get(name);
      if (has) return has;
      /** @type {Put[]} */
      const out = [];
      const add = (/** @type {Put} */ p, /** @type {any[]} */ trail) => {
        if (out.length > 400) return;
        out.push(p);
        const func = funcOf(p.path);
        const inside = p.path.slice(p.path.findIndex((f) => f.node === func) + 1);
        const list = func && !p.local && !trail.includes(func) && !inside.some((f) => f.kind === 'sub') ? callsOf(func) : null;
        // 途中で return せず、{ } の中をまっすぐ進むだけなら、呼べば必ず入る
        const must = Boolean(list) && !p.maybe && !backs.has(func) && inside.length === 2 && inside[0].node.type === 'group' && inside[1].kind === 'list' && !chained(inside[1].node, inside[1].at);
        const spotOf = where.get(func);
        for (const s of list || []) add({ ...p, ...(must && spotOf && reach({ ...p, ...spotOf, local: false }, s) === 'sure' ? { path: s.path, maybe: false } : { path: [...s.path, { kind: 'other', node: func, at: 0 }], maybe: true }), seq: s.seq, local: Boolean(funcOf(s.path) && (locals.get(funcOf(s.path)) || new Set()).has(name)) }, [...trail, func]);
      };
      for (const p of puts.get(name) || []) add(p, []);
      spread.set(name, out);
      return out;
    }

    const joint = (/** @type {any} */ list, /** @type {number} */ i) => { const op = i >= 0 && list.items[i].op; return op ? op.text : ''; };
    const chained = (/** @type {any} */ list, /** @type {number} */ i) => /^(?:&&|\|\|)$/.test(joint(list, i - 1));
    // p で入れた値が、u に届くか。sure は、必ず入れ直すもの
    /** @param {Put} p @param {Spot} u @returns {'' | 'may' | 'sure'} */
    function reach(p, u) {
      const a = p.path, b = u.path;
      let k = 0;
      let again = false;
      let order = 0;
      for (; k < a.length && k < b.length && a[k].node === b[k].node; k++) {
        if (a[k].kind === 'loop' || a[k].kind === 'func' && !(callsOf(a[k].node) || []).length) again = true;
        if (a[k].at !== b[k].at) { order = a[k].at - b[k].at; break; }
      }
      const rest = a.slice(k + (order ? 1 : 0));
      const far = b.slice(k + (order ? 1 : 0));
      // いつ呼ばれるか分かる関数は、呼ぶ所で見る
      if (rest.some((f) => f.kind === 'func' && callsOf(f.node)) || far.some((f) => f.kind === 'func' && (callsOf(f.node) || []).length)) return '';
      // u が関数の中なら、( ) の中から呼ばれることもある
      if (rest.some((f) => f.kind === 'sub')) return far.some((f) => f.kind === 'func') ? 'may' : '';
      // 関数の中の local は、外には届かない
      if (p.local && rest.some((f) => f.kind === 'func') && !b.some((f) => f.kind === 'func')) return '';
      if (rest.some((f) => f.kind === 'func') || far.some((f) => f.kind === 'func') && order > 0) return 'may';
      if (order > 0 || !order && p.seq >= u.seq) return again ? 'may' : '';
      if (!order || rest.length || p.maybe) return 'may';
      // x && c=ls のように、動かないことがあるもの
      return certain(a[k].node, a[k].at, b[k].at) ? 'sure' : 'may';
    }
    // list の at 番目が、to 番目に着くまでに、必ず動くか
    /** @param {any} list @param {number} at @param {number} to */
    function certain(list, at, to) {
      if (at < 0 || !chained(list, at)) return true;
      for (let i = at - 1; i < to; i++) if (joint(list, i) !== '&&') return false;
      return true;
    }
    // どの道を通っても、その変数に値を入れるか。if と else の両方で入れるものなど。途中で終わる道は、数えない
    /** @type {Map<any, Map<string, boolean>>} */
    const full = new Map();
    /** @param {any} n @param {string} name @returns {boolean} */
    function fills(n, name) {
      if (!n) return false;
      const memo = full.get(n) || new Map();
      if (memo.has(name)) return memo.get(name);
      full.set(n, memo.set(name, false));
      let out = false;
      if (n.type === 'script') out = n.items.some((/** @type {any} */ item, /** @type {number} */ i) => !chained(n, i) && alone(item) && fills(item.node.cmds[0], name));
      else if (n.type === 'simple') out = Boolean(sets.get(n) && /** @type {Set<string>} */ (sets.get(n)).has(name)) || n.words.length > 0 && /^(?:exit|return|continue|break|exec)$/.test(n.words[0].value);
      else if (n.type === 'arithcmd') out = Boolean(sets.get(n) && /** @type {Set<string>} */ (sets.get(n)).has(name));
      else if (n.type === 'group') out = fills(n.body, name);
      else if (n.type === 'if') out = Boolean(n.otherwise) && fills(n.otherwise, name) && n.clauses.every((/** @type {any} */ c) => fills(c.body, name));
      else if (n.type === 'case') out = n.items.some((/** @type {any} */ i) => i.patterns.some((/** @type {any} */ p) => p.text === '*')) && n.items.every((/** @type {any} */ i) => i.end_ === ';;' && fills(i.body, name) || !i.end_ && fills(i.body, name));
      memo.set(name, out);
      return out;
    }
    const shares = (/** @type {Frame[]} */ a, /** @type {Frame[]} */ b, /** @type {string} */ kind) => b.filter((f) => f.kind === kind && a.some((g) => g.node === f.node));

    // echo などの、書いてあるとおりに出力するものが、出力する文字。分からなければ null
    /** @param {any} n @param {Spot | null} u @param {number} depth @returns {string[] | null} */
    function saidBy(n, u, depth) {
      if (n.type !== 'simple' || !n.words.length || n.redirs.some((/** @type {any} */ r) => /^&?>/.test(r.op) && r.fd !== 2)) return null;
      const name = n.words[0].value;
      let list = n.words.slice(1);
      if (name === 'cat') {
        if (list.some((/** @type {any} */ w) => w.value !== '-')) return null;
        const r = n.redirs.find((/** @type {any} */ x) => /^<<-?$/.test(x.op) && x.body || x.op === '<<<' && x.target);
        return !r ? null : r.op === '<<<' ? filled(r.target.value, r.target.dynamic, u, depth) : filled(r.body.text, true, u, depth);
      }
      if (!/^(?:echo|printf|print)$/.test(name)) return null;
      while (list.length && /^-(?:[neEr]+|-)$/.test(list[0].value)) list = list.slice(1);
      let glue = ' ';
      if (name === 'printf') {
        if (!list.length || list[0].value === '-v') return null;
        const line = /^%s(\\n| )?$/.exec(list[0].value);
        if (!line && /%/.test(list[0].value)) {
          // 'rm %s\n' a b のように、%s だけの形は、引数がなくなるまで繰り返す
          const [form, ...rest] = list;
          const size = (form.value.match(/%s/g) || []).length;
          if (form.dynamic || !size || /%(?!s)/.test(form.value) || rest.length > 20 || rest.some((/** @type {any} */ w) => w.dynamic)) return null;
          let all = '';
          for (let i = 0; i < Math.max(rest.length, 1); i += size) { let k = i; all += form.value.replace(/%s/g, () => (rest[k] ? rest[k++].value : '')); }
          return [all.replace(/\\n/g, '\n')];
        }
        if (line) glue = line[1] === '\\n' ? '\n' : line[1] || '';
        list = line ? list.slice(1) : list.slice(0, 1);
      }
      return filled(list.map((/** @type {any} */ w) => w.value).join(glue).replace(/\\n/g, '\n'), list.some((/** @type {any} */ w) => w.dynamic), u, depth);
    }
    const filled = (/** @type {string} */ text, /** @type {boolean} */ dynamic, /** @type {Spot | null} */ u, /** @type {number} */ depth) => (dynamic && u && depth < DEEP ? fillAt(text, u, depth + 1, false) : [text]);
    /** @param {any} body @param {Spot | null} u @param {number} depth @returns {string[] | null} */
    function output(body, u, depth) {
      /** @type {string[]} */
      let list = [''];
      if (!body || body.type !== 'script' || !body.items.length) return null;
      for (const [i, item] of body.items.entries()) {
        const got = alone(item) && !(i && chained(body, i)) ? saidBy(item.node.cmds[0], where.get(item.node.cmds[0]) || u, depth) : null;
        if (!got) return null;
        list = list.flatMap((a) => got.map((b) => (a ? `${a}\n${b}` : b))).slice(0, MOST);
      }
      return list;
    }
    // 変数や $( ) のある言葉の値。どれかが分からなければ null
    /** @param {any} w @param {string} text @param {Spot} u @param {number} depth @returns {string[] | null} */
    function settled(w, text, u, depth) {
      if (!w.dynamic) return [text];
      if (depth >= DEEP) return null;
      const body = onlyCommand(w.parts.filter((/** @type {any} */ p) => !(p.type === 'text' && w.assign !== undefined && /=$/.test(p.value))));
      if (body && /^["']?[$`<]/.test(text)) { const list = known(output(body, u, depth + 1)); return list && list.map((t) => t.replace(/\n+$/, '')); }
      if (/`|\$[^\w{]/.test(text) || new RegExp(USE.source, 'g')[Symbol.replace](text, '').includes('$')) return null;
      const list = fillAt(text, u, depth + 1, false);
      return list.some((t) => /\$/.test(t)) ? null : list;
    }

    // 代入に書いた値。from は、値の始まり。分からなければ null
    /** @param {any} word @param {number} from @param {Spot} u @param {number} depth @returns {Value[] | null} */
    function valueOf(word, from, u, depth) {
      const array = word.parts.find((/** @type {any} */ x) => x.type === 'array');
      if (!array) return settled(word, word.value.slice(from), u, depth);
      /** @type {Item[][]} */
      let out = [[]];
      for (const w of array.words) {
        const m = /^\[(\d+)\]=/.exec(w.value);
        if (!m && /^\[[^\]]*\]\+?=/.test(w.value) || array.words.length > LONG) return null;
        const bare = !/^["']/.test(w.text);
        const copy = /^"?\$\{(\w+)\[[@*]\]\}"?$/.exec(w.text);
        /** @type {Item[][] | null} */
        let items = null;
        if (copy && depth < DEEP) {
          const v = lookAt(copy[1], u, depth + 1);
          items = v.lost || !v.list.length ? null : v.list.map((x) => (typeof x === 'string' ? [itemOf(x)] : x.filter(Boolean)));
        } else if (!w.dynamic) {
          const value = m ? w.value.slice(m[0].length) : w.value;
          items = [[{ v: value, t: m ? w.text.slice(m[0].length) : w.text }]];
        } else {
          const list = settled(w, m ? w.value.slice(m[0].length) : w.value, u, depth);
          items = list && list.map((t) => (bare && !m ? split(t).map((v) => ({ v, t: v })) : [itemOf(t)]));
        }
        if (!items) return null;
        const add = items;
        out = out.flatMap((a) => add.map((b) => { const c = a.slice(); if (m && +m[1] < LONG) c[+m[1]] = b[0]; else c.push(...b); return c; })).slice(0, MOST);
      }
      return out;
    }

    // 今の候補に、p で入れる値を加える
    /** @param {Values} now @param {Put} p @param {boolean} must @param {boolean} turns @param {Spot} u @param {number} depth @param {boolean} arrays @returns {Values} */
    function apply(now, p, must, turns, u, depth, arrays) {
      const before = vague;
      vague = false;
      const got = p.key < 0 ? null : p.from(p.own, depth);
      const loose = vague;
      vague = before;
      /** @type {Value[]} */
      let list = [];
      let lost = !got || loose;
      if (got) {
        // 配列に a=x と書くと、はじめの要素だけが変わる
        const item = p.mode === 'item' || p.mode === 'set' && arrays && !p.array && !p.local && got.every((x) => typeof x === 'string') && now.list.some((x) => typeof x !== 'string');
        if (p.mode === 'set' && !item) list = got;
        else {
          // 繰り返しの中の += は、何回つなげるか分からない
          if (p.mode === 'append' && turns) lost = true;
          for (const a of now.list) for (const b of got) {
            if (item) {
              const c = typeof a === 'string' ? a ? [itemOf(a)] : [] : a.slice();
              c[p.key] = itemOf(typeof b === 'string' ? b : '');
              list.push(c);
            } else if (typeof a === 'string' && typeof b === 'string') list.push(a + b);
            else if (typeof b === 'string') { const c = /** @type {Item[]} */ (a).slice(); c[0] = itemOf((c[0] ? c[0].v : '') + b); list.push(c); } else list.push([...(typeof a === 'string' ? a ? [itemOf(a)] : [] : a), ...b]);
          }
          lost = lost || now.lost;
        }
      }
      /** @type {Value[]} */
      const out = must ? [] : now.list.slice();
      for (const x of list) if (!out.some((y) => same(x, y))) out.push(x);
      return { list: out.slice(0, MOST), lost: lost || !must && now.lost || out.length > MOST, fed: !got && p.read || !must && now.fed };
    }

    /** @type {Map<any, Map<string, Values>>} */
    const kept2 = new Map();
    const NONE = { list: [], lost: true, fed: false };
    /** @param {string} from @param {Spot} u @param {number} depth @returns {Values} */
    function lookAt(from, u, depth) {
      const name = named(from, u);
      const all = name ? putsOf(name) : [];
      if (!name || !all.length) return NONE;
      const kept = kept2.get(u.path) || new Map();
      const id = `${name} ${u.seq}`;
      const has = kept.get(id);
      if (has) return has;
      kept2.set(u.path, kept.set(id, NONE));
      left -= all.length;
      if (left < 0) return NONE;
      const arrays = all.some((p) => p.array);
      const found = all.map((p) => ({ p, how: reach(p, u) })).filter((x) => x.how);
      // いちばん後ろの、必ず値を入れ直す所。それより前の値は、残らない
      /** @type {Spot | null} */
      let last = null;
      for (const { p, how } of found) {
        if (how === 'sure' && p.mode === 'set' && !(arrays && !p.array) && (!last || after(p, last) >= 0)) last = p;
        if (how !== 'may') continue;
        // if と else の両方で入れるもの
        let k = 0;
        while (k < p.path.length && k < u.path.length && p.path[k].node === u.path[k].node && p.path[k].at === u.path[k].at) k++;
        const f = p.path[k], g = u.path[k];
        if (!f || !g || f.node !== g.node || f.kind !== 'list' || f.at >= g.at || f.at < 0) continue;
        const item = f.node.items[f.at];
        if (alone(item) && item.node.cmds[0].type !== 'simple' && certain(f.node, f.at, g.at) && fills(item.node.cmds[0], name)) {
          const at = { path: p.path.slice(0, k + 1), seq: -1 };
          if (!last || after(at, last) > 0) last = at;
        }
      }
      const cut = last;
      const live = !cut ? found : found.filter(({ p }) => {
        const own = funcOf(p.path);
        if (after(p, cut) >= 0 && after(p, u) < 0) return true;
        // いつ動くか分からない関数の中で変えるもの
        if (own && !u.path.some((g) => g.node === own)) return true;
        // あとで変えるもの。繰り返しで戻ってきても、その前に入れ直していれば、届かない
        return after(p, u) >= 0 && ['loop', 'func'].some((kind) => shares(p.path, u.path, kind).some((f) => !cut.path.some((g) => g.node === f.node)));
      });
      /** @type {Values} */
      let out = { list: arrays ? [[]] : [], lost: !cut && !arrays, fed: false };
      const func = funcOf(u.path);
      const callers = func && callsOf(func);
      if (cut) out = { list: [], lost: false, fed: false };
      else if (callers && callers.length) {
        // 関数を呼んだ所での値
        out = { list: [], lost: false, fed: false };
        for (const s of callers) {
          const v = lookAt(name, s, depth);
          for (const x of v.list) if (!out.list.some((y) => same(x, y))) out.list.push(x);
          out.lost = out.lost || v.lost;
          out.fed = out.fed || v.fed;
        }
        out.lost = out.lost || out.list.length > MOST;
        out.list.length = Math.min(out.list.length, MOST);
      } else if (func && live.some(({ p }) => !funcOf(p.path))) out.lost = false;
      const order = live.map((x) => ({ ...x, late: after(x.p, u) >= 0 })).sort((x, y) => Number(x.late) - Number(y.late) || after(x.p, y.p));
      for (const { p, how } of order) {
        const turns = shares(p.path, u.path, 'loop').some((f) => !cut || !cut.path.some((g) => g.node === f.node)) || p.path.some((f) => f.kind === 'loop' && !u.path.some((g) => g.node === f.node));
        out = apply(out, p, how === 'sure', turns, u, depth, arrays);
      }
      if (!out.list.length) out.lost = true;
      kept.set(id, out);
      return out;
    }
    // 変数を、候補の値に置き換えたもの。候補がいくつかあれば、1 つずつ。row は、コマンドの行に並べるか
    /** @param {string} text @param {Spot} u @param {number} depth @param {boolean} row @returns {string[]} */
    function fillAt(text, u, depth, row) {
      let list = [text];
      for (const use of new Set((text.match(new RegExp(USE.source, 'g')) || []))) {
        const m = /** @type {RegExpExecArray} */ (USE.exec(use));
        const v = lookAt(m[1] || m[2], u, depth);
        if (v.lost) vague = true;
        /** @type {string[]} */
        const values = [];
        for (const x of v.list) {
          const s = typeof x === 'string' ? /^[@*]?$/.test(m[3] || '') || m[3] === '0' ? x : '' : /^[@*]$/.test(m[3] || '') ? x.filter(Boolean).map((i) => (row ? i.t : i.v)).join(' ') : /^\d*$/.test(m[3] || '') ? (x[+(m[3] || 0)] || { v: '' }).v : null;
          if (s !== null && !values.includes(s)) values.push(s);
        }
        // ${f:-/etc/passwd} は、f が空なら、後ろの値になる
        if (m[4] && (v.lost || !values.length || values.includes(''))) {
          const other = m[5].replace(/^(["'])([\s\S]*)\1$/, '$2');
          for (const t of /\$/.test(other) && depth < DEEP ? fillAt(other, u, depth + 1, row) : [other]) if (!values.includes(t)) values.push(t);
        }
        if (values.length) list = list.flatMap((t) => values.map((x) => t.split(use).join(x))).slice(0, MOST);
      }
      return list;
    }

    return {
      look: (/** @type {string} */ name, /** @type {any} */ c) => lookAt(name, spot(c), 0),
      fill: (/** @type {string} */ text, /** @type {any} */ c, row = false) => (text.includes('$') ? fillAt(text, spot(c), 0, row) : [text]),
      // echo や cat <<EOF が出力する文字と、$( ) や <( ) の出力。分からなければ null
      said: (/** @type {any} */ node, /** @type {any} */ c) => saidBy(node, spot(c), 0),
      output: (/** @type {any} */ body, /** @type {any} */ c) => output(body, spot(c), 0),
    };
  }

  root.VarValues = { of, onlyCommand };
})(typeof window !== 'undefined' ? window : globalThis);
