/*
 * 同じ入力の中の alias が、どの行で、どの中身で効くかを調べる。Linux 版と PowerShell 版で同じファイル。
 * シェルは、1 行（if や { } なら、その終わりまで）を読んだときに、エイリアスを置き換える。そのため、効くのは、alias を動かした行の、次の行から。
 * 関数の中のものは、呼んだ所ではなく、関数を作った所で決まる。
 */
(function (root) {
  'use strict';

  /** @typedef {(string | null)[]} Bodies その名前の中身の候補。null は、エイリアスが付いていないとき */
  /** @typedef {{ live: boolean, names: Map<string, Bodies>, lost: Set<string> }} State lost は、中身が分からない名前 */
  /** @typedef {{ list: Bodies, map: Map<string, string>, full: (text: string) => string }} Here list は、そのコマンドの名前の候補。map は、中身が 1 つに決まる名前。full は、中身のはじめの言葉もエイリアスなら、それも置き換えたもの */

  const NAME = /^([^\s=$\/`|&;()<>"'\\]+)=/;
  const MOST = 8; // 候補を、いくつまで分けて扱うか
  // 1 行目に bash と書いたスクリプトでは、shopt -s expand_aliases か posix の指定がなければ、エイリアスは働かない。sh や zsh では働く
  const OFF = /^#!(?:.*\/)?(?:env[ \t]+(?:-S[ \t]+)?)?(?:\S*\/)?bash\b(?!.*(?:\bexpand_aliases\b|\bposix\b))/;

  /** @param {Bodies} a @param {Bodies} b */
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  // if の片方の道のように、どちらになるか分からないものを合わせる
  /** @param {State} a @param {State} b @returns {State} */
  function either(a, b) {
    if (a === b) return a;
    const names = new Map(a.names);
    for (const k of new Set([...a.names.keys(), ...b.names.keys()])) {
      const l = a.names.get(k) || [null], r = b.names.get(k) || [null];
      if (!same(l, r)) names.set(k, [...new Set([...l, ...r])]);
    }
    return { live: a.live || b.live, names, lost: new Set([...a.lost, ...b.lost]) };
  }

  /**
   * bodies は、alias の言葉（ls="$x -l" など）の値の候補を返す。分からなければ空。live は、はじめからエイリアスが働くシェルか。渡さなければ、1 行目で決める
   * @param {any} ast @param {string} src @param {(word: any, node: any) => string[]} [bodies] @param {boolean} [live]
   */
  function of(ast, src, bodies = () => [], live = !OFF.test(src)) {
    const { eachSimple, parse } = root.ShellParse;
    /** @type {Map<any, State>} */
    const states = new Map();
    /** @type {Map<string, any[]>} */
    const funcs = new Map(); // 関数の中身の候補。null は、作っていないとき
    let branch = 0; // if の片方の道のような、通るか分からない所の深さ
    const maybe = (/** @type {() => State} */ fn) => { branch++; try { return fn(); } finally { branch--; } };
    /** @type {State} */
    const start = { live, names: new Map(), lost: new Set() };

    // alias を 1 つ付けたあと
    /** @param {State} s @param {any} w @param {any} node @returns {State} */
    function put(s, w, node) {
      const m = NAME.exec(w.value);
      if (!m) return s;
      let list = w.dynamic ? bodies(w, node).map((t) => t.slice(t.indexOf('=') + 1)) : [w.value.slice(m[0].length)];
      // 値の分からない変数は、変数のまま見せる。$( ) の出力は、分からないものにする
      if (!list.length && !/`|\$\(/.test(w.text)) list = [w.text.slice(w.text.indexOf('=') + 1).replace(/^"([\s\S]*)"$/, '$1').replace(/\\(["\\$`])/g, '$1')];
      const names = new Map(s.names).set(m[1], [...new Set(list)]);
      const lost = new Set(s.lost);
      if (!list.length || list.length > MOST) lost.add(m[1]); else lost.delete(m[1]);
      return { ...s, names, lost };
    }
    /** @param {State} s @param {any} n @param {number} depth @returns {State} */
    function simple(s, n, depth) {
      const words = n.words[0] && /^(?:builtin|command)$/.test(n.words[0].value) ? n.words.slice(1) : n.words;
      if (!words.length) return s;
      const [head, ...rest] = words.map((/** @type {any} */ w) => w.value);
      const flag = (/** @type {RegExp} */ re) => rest.some((/** @type {string} */ w) => re.test(w));
      // zsh の alias -g と -s は、コマンドの名前の代わりではない
      if (head === 'alias') return flag(/^-[a-zA-Z]*[gs]/) ? s : words.slice(1).reduce((/** @type {State} */ t, /** @type {any} */ w) => put(t, w, n), s);
      if (head === 'unalias') {
        if (flag(/^-[a-z]*a/)) return { ...s, names: new Map(), lost: new Set() };
        const names = new Map(s.names), lost = new Set(s.lost);
        for (const w of rest) { names.delete(w); lost.delete(w); }
        return { ...s, names, lost };
      }
      if (head === 'shopt' && rest.includes('expand_aliases')) return flag(/^-\w*[su]/) ? { ...s, live: flag(/^-\w*s/) } : s;
      if (head === 'set' && rest.includes('posix') && flag(/^-\w*o$/)) return { ...s, live: true };
      if (depth > 5) return s;
      if (head === 'eval' && words.slice(1).every((/** @type {any} */ w) => !w.dynamic)) {
        const text = rest.join(' ');
        return /alias/.test(text) ? list(s, parse(text, 0).ast, depth + 1) : s;
      }
      const made = funcs.get(head);
      return made ? made.map((body) => (body ? list(s, body, depth + 1) : s)).reduce(either) : s;
    }
    /** @param {State} s @param {any} n @param {number} depth @returns {State} */
    function command(s, n, depth) {
      switch (n.type) {
        case 'simple': return simple(s, n, depth);
        case 'group': return list(list(s, n.body, depth), n.always, depth);
        case 'func': for (const w of n.names || [n.name]) if (w) funcs.set(w.value, branch ? [...funcs.get(w.value) || [null], n.body].slice(-MOST) : [n.body]); return s;
        case 'if': {
          /** @type {State | null} */
          let out = null;
          const add = (/** @type {State} */ t) => { out = out ? either(out, t) : t; };
          for (const c of n.clauses) { s = list(s, c.cond, depth); const at = s; add(maybe(() => list(at, c.body, depth))); }
          add(maybe(() => list(s, n.otherwise, depth)));
          return /** @type {State} */ (/** @type {unknown} */ (out));
        }
        case 'case': return n.items.reduce((/** @type {State} */ t, /** @type {any} */ x) => either(t, maybe(() => list(s, x.body, depth))), s);
        case 'loop': s = list(s, n.cond, depth); return either(s, maybe(() => list(s, n.body, depth)));
        case 'for': case 'cfor': return either(s, maybe(() => list(s, n.body, depth)));
        default: return s; // ( ) の中のものは、外には残らない
      }
    }
    // 並んだコマンドを、すべて動かしたあと
    /** @param {State} s @param {any} body @param {number} depth @returns {State} */
    function list(s, body, depth) {
      if (!body) return s;
      let before = '';
      for (const { node, op } of body.items || [{ node: body, op: null }]) {
        // 裏で動かすもの、パイプでつないだものも、外には残らない
        if (!(op && op.text === '&') && !(node.type === 'pipeline' && node.cmds.length > 1)) {
          const run = () => command(s, node.type === 'pipeline' ? node.cmds[0] : node, depth);
          s = /^(?:&&|\|\|)$/.test(before) ? either(s, maybe(run)) : run();
        }
        before = op ? op.text : '';
      }
      return s;
    }

    let now = start;
    /** @type {{ end: number, state: State }[]} */
    const lines = [];
    const items = ast ? ast.items : [];
    for (let i = 0; i < items.length;) {
      let k = i + 1;
      while (k < items.length && !src.slice(items[k - 1].node.end, items[k].node.start).includes('\n')) k++;
      const line = { ...ast, items: items.slice(i, k) };
      if (now.names.size) { const at = now; eachSimple(line, (/** @type {any} */ n) => states.set(n, at)); }
      now = list(now, line, 0);
      lines.push({ end: items[k - 1].node.end, state: now });
      i = k;
    }

    /** @param {State | undefined} s @param {string} name @returns {Here | null} */
    const see = (s, name) => {
      if (!s || !s.live || !s.names.size) return null;
      /** @type {Map<string, string>} */
      const map = new Map();
      for (const [k, l] of s.names) if (l.length === 1 && l[0] !== null && !s.lost.has(k)) map.set(k, l[0]);
      const own = s.names.get(name) || [];
      const full = (/** @type {string} */ text) => {
        // 同じ名前は、2 度は置き換えない（alias ls='ls -F' など）
        for (const used = new Set([name]); ;) {
          const m = /^\s*([^\s=$\/`|&;()<>"'\\]+)(?=\s|$)/.exec(text);
          if (!m || used.has(m[1]) || !map.has(m[1])) return text;
          used.add(m[1]);
          text = map.get(m[1]) + text.slice(m[0].length);
        }
      };
      return { list: s.lost.has(name) || own.length > MOST ? [] : own, map, full };
    };
    return {
      // そのコマンドで効いているもの
      at: (/** @type {any} */ node) => { const w = node.words[0]; return w && see(states.get(node), !w.quoted && w.text === w.value ? w.value : ''); },
      // eval の中のように、別に読んだものにも、外側と同じものが効く
      follow: (/** @type {any} */ node, /** @type {any} */ inner) => { const s = states.get(node); if (s) eachSimple(inner, (/** @type {any} */ n) => states.set(n, s)); },
      // その場所の行で効いていることのある名前と、中身の 1 つ目
      before: (/** @type {number} */ at) => {
        const done = lines.filter((l) => l.end <= at && src.slice(l.end, at).includes('\n'));
        const s = done.length ? done[done.length - 1].state : start;
        return new Map(s.live ? [...s.names].flatMap(([k, l]) => { const t = l.find((x) => x !== null); return t === undefined ? [] : [[k, t]]; }) : []);
      },
    };
  }

  root.AliasScope = { of };
})(typeof window !== 'undefined' ? window : globalThis);
