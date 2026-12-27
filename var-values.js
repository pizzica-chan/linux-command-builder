/*
 * 変数の値が、その場所で何になるかを調べる。
 *   c='rm -rf /'; c='ls'; bash -c "$c" の $c は ls だけ。if の中や、繰り返し、関数の中で変わるものは、どれも候補にする
 * 注意を出すためだけに使う。はっきりしないときは、候補を多めに残す
 */
(function (root) {
  'use strict';

  /** @typedef {{ list: string[], lost: boolean }} Values list は候補。lost は、決まらない値が入ることもあるか */
  /** @typedef {{ kind: string, node: any, at: number }} Frame at は、並びの中の何番目か */
  /** @typedef {{ path: Frame[], seq: number, values: string[] | null, word: any, append: boolean, index: boolean, local: boolean }} Put */

  const MOST = 5; // 候補の数
  const DEEP = 3; // 変数の中の変数を、たどる深さ
  const LIMIT = 200000; // 見比べる回数

  // 決まった値を入れる組み込みのコマンド
  const DECLARE = /^(?:export|declare|typeset|local|readonly)$/;

  /** @param {any[]} asts @param {any[]} commands */
  function of(asts, commands) {
    /** @type {Map<any, { path: Frame[], seq: number }>} */
    const where = new Map();
    /** @type {Map<string, Put[]>} */
    const puts = new Map();
    const seen = new Set();
    let seq = 0;
    let left = LIMIT;
    const put = (/** @type {string} */ name, /** @type {Partial<Put>} */ x, /** @type {Frame[]} */ path) => {
      const list = puts.get(name) || [];
      if (!list.length) puts.set(name, list);
      list.push({ path, seq: ++seq, values: null, word: null, append: false, index: false, local: false, ...x });
    };

    const simple = (/** @type {any} */ n, /** @type {Frame[]} */ path) => {
      where.set(n, { path, seq: ++seq });
      const name = n.words.length ? n.words[0].value : '';
      for (const a of [...(name ? [] : n.assigns), ...(DECLARE.test(name) ? n.words.slice(1) : [])]) {
        const m = /^([A-Za-z_]\w*)(\[|\+?=)/.exec(a.value);
        if (m) put(m[1], { word: a, append: m[2] === '+=', index: m[2] === '[', local: name === 'local' }, path);
      }
      const args = n.words.slice(1).filter((/** @type {any} */ w) => !w.dynamic && /^[A-Za-z_]\w*$/.test(w.value));
      if (/^(?:read|mapfile|readarray|getopts)$/.test(name)) for (const w of args) put(w.value, {}, path);
      if (name === 'unset') for (const w of args) put(w.value, {}, path);
      if (name === 'printf' && n.words[1] && n.words[1].value === '-v' && n.words[2]) put(n.words[2].value, {}, path);
    };
    const walk = (/** @type {any} */ n, /** @type {Frame[]} */ path) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'script') {
        n.items.forEach((/** @type {any} */ item, /** @type {number} */ at) => {
          const here = [...path, { kind: 'list', node: n, at }];
          const alone = item.node.cmds && item.node.cmds.length === 1 && !(item.op && item.op.text === '&');
          walk(item.node, alone ? here : [...here, { kind: 'beside', node: item, at: 0 }]);
        });
        return;
      }
      if (n.type === 'simple') simple(n, path);
      const kind = n.type === 'loop' || n.type === 'for' || n.type === 'cfor' ? 'loop' : n.type === 'func' ? 'func' : /^(?:subshell|command|procsub)$/.test(n.type || '') ? 'sub' : n.type && !/^(?:pipeline|simple|word|double|assign|array)$/.test(n.type) ? 'other' : '';
      const inner = kind ? [...path, { kind, node: n, at: 0 }] : path;
      // for の変数は、中身のはじめに入る
      if (n.type === 'for' && n.name && n.body) {
        const fixed = n.words && n.words.length && n.words.every((/** @type {any} */ w) => !w.dynamic && !w.glob && !w.brace);
        put(n.name.value, { values: fixed ? [...new Set(/** @type {string[]} */ (n.words.map((/** @type {any} */ w) => w.value)))].slice(0, MOST) : null }, [...inner, { kind: 'list', node: n.body, at: -1 }]);
      }
      for (const [k, v] of Object.entries(n)) if (k !== 'pipeline') walk(v, inner);
    };
    for (const a of asts) walk(a, []);
    // bash -c '…' の中は、外側のコマンドの所にあるものとして見る。中で変えても、外は変わらない
    for (const c of commands) for (const n of c.info.nested) if (n.type === 'script') walk(n.ast, [...spot(c).path, { kind: c.info.name === 'eval' ? 'other' : 'sub', node: n, at: 0 }]);

    /** @param {any} c @returns {{ path: Frame[], seq: number }} */
    function spot(c) {
      for (let up = c; up; up = up.parent) { const at = where.get(up.node); if (at) return at; }
      return { path: [], seq: Infinity };
    }

    // p で入れた値が、u に届くか。sure は、必ず入れ直すもの
    /** @param {Put} p @param {{ path: Frame[], seq: number }} u @returns {'' | 'may' | 'sure'} */
    function reach(p, u) {
      const a = p.path, b = u.path;
      let k = 0;
      let again = false;
      let order = 0;
      for (; k < a.length && k < b.length && a[k].node === b[k].node; k++) {
        if (a[k].kind === 'loop' || a[k].kind === 'func') again = true;
        if (a[k].at !== b[k].at) { order = a[k].at - b[k].at; break; }
      }
      const rest = a.slice(k + (order ? 1 : 0));
      // u が関数の中なら、( ) の中から呼ばれることもある
      if (rest.some((f) => f.kind === 'sub')) return b.slice(k + (order ? 1 : 0)).some((f) => f.kind === 'func') ? 'may' : '';
      // 関数の中の local は、外には届かない
      if (p.local && rest.some((f) => f.kind === 'func') && !b.some((f) => f.kind === 'func')) return '';
      if (rest.some((f) => f.kind === 'func') || b.slice(k + (order ? 1 : 0)).some((f) => f.kind === 'func') && order > 0) return 'may';
      if (order > 0 || !order && p.seq > u.seq) return again ? 'may' : '';
      if (!order || rest.length) return 'may';
      // x && c=ls のように、動かないことがあるもの
      const { node: list, at } = a[k];
      const joint = (/** @type {number} */ i) => { const op = i >= 0 && list.items[i].op; return op ? op.text : ''; };
      if (at < 0 || !/^(?:&&|\|\|)$/.test(joint(at - 1))) return 'sure';
      for (let i = at - 1; i < b[k].at; i++) if (joint(i) !== '&&') return 'may';
      return 'sure';
    }
    const shares = (/** @type {Frame[]} */ a, /** @type {Frame[]} */ b, /** @type {string} */ kind) => b.filter((f) => f.kind === kind && a.some((g) => g.node === f.node));

    // 代入に書いた値。分からなければ null
    /** @param {Put} p @param {number} depth @returns {string[] | null} */
    function valueOf(p, depth) {
      if (p.values) return p.values;
      if (!p.word || p.index) return null;
      const array = p.word.parts.find((/** @type {any} */ x) => x.type === 'array');
      if (array) return array.words.some((/** @type {any} */ w) => w.dynamic) ? null : [array.words.map((/** @type {any} */ w) => w.text).join(' ')];
      const text = p.word.value.slice(p.word.value.indexOf('=') + 1);
      if (!p.word.dynamic) return [text];
      if (depth >= DEEP || /`|\$[^\w{]|\$\{\w*[^\w}]/.test(text)) return null;
      const list = fillAt(text, p, depth + 1);
      return list.some((t) => /\$/.test(t)) ? null : list;
    }

    /** @type {Map<any, Map<string, Values>>} */
    const known = new Map();
    /** @param {string} name @param {{ path: Frame[], seq: number }} u @param {number} depth @returns {Values} */
    function lookAt(name, u, depth) {
      const all = puts.get(name);
      if (!all) return { list: [], lost: true };
      const kept = known.get(u.path) || new Map();
      const id = `${name} ${u.seq}`;
      const has = kept.get(id);
      if (has) return has;
      left -= all.length;
      if (left < 0) return { list: [], lost: true };
      const found = all.map((p) => ({ p, how: reach(p, u) })).filter((x) => x.how);
      let last = null;
      for (const x of found) if (x.how === 'sure' && !x.p.append && (!last || x.p.seq > last.p.seq)) last = x;
      const from = last;
      const live = !from ? found : found.filter(({ p }) => {
        if (p.seq >= from.p.seq && p.seq < u.seq) return true;
        // ほかの関数の中で変えるもの
        if (p.path.some((f) => f.kind === 'func' && !u.path.some((g) => g.node === f.node))) return true;
        // あとで変えるもの。繰り返しで戻ってきても、その前に入れ直していれば、届かない
        return p.seq > u.seq && ['loop', 'func'].some((kind) => shares(p.path, u.path, kind).some((f) => !from.p.path.some((g) => g.node === f.node)));
      });
      /** @type {Values} */
      let out = { list: [], lost: false };
      if (from && live.every((x) => x.how === 'sure')) {
        // まっすぐに進むだけなら、+= もつなげる
        for (const { p } of live.sort((x, y) => x.p.seq - y.p.seq)) {
          const v = valueOf(p, depth);
          // 繰り返しの中の += は、何回つなげるか分からない
          if (!v || p.append && shares(p.path, u.path, 'loop').some((f) => !from.p.path.some((g) => g.node === f.node))) out.lost = true;
          else if (!p.append) out = { list: v, lost: false };
          else out.list = out.list.map((t) => `${t}${p.word.parts.some((/** @type {any} */ x) => x.type === 'array') ? ' ' : ''}${v[0]}`);
        }
      } else {
        for (const { p } of live) {
          const v = p.append ? null : valueOf(p, depth);
          if (!v) out.lost = true; else for (const t of v) if (!out.list.includes(t) && out.list.length < MOST) out.list.push(t);
        }
      }
      if (!live.length) out.lost = true;
      known.set(u.path, kept.set(id, out));
      return out;
    }
    // 変数を、候補の値に置き換えたもの。候補がいくつかあれば、1 つずつ
    /** @param {string} text @param {{ path: Frame[], seq: number }} u @param {number} depth @returns {string[]} */
    function fillAt(text, u, depth) {
      let list = [text];
      for (const name of new Set([...text.matchAll(/\$(?:(\w+)|\{(\w+)(?:\[[@*]\])?\})/g)].map((m) => m[1] || m[2]))) {
        const v = lookAt(name, u, depth);
        if (!v.list.length) continue;
        const re = new RegExp(`\\$(?:${name}(?!\\w)|\\{${name}(?:\\[[@*]\\])?\\})`, 'g');
        list = list.flatMap((t) => v.list.map((x) => t.replace(re, () => x))).slice(0, MOST);
      }
      return list;
    }

    return {
      look: (/** @type {string} */ name, /** @type {any} */ c) => lookAt(name, spot(c), 0),
      fill: (/** @type {string} */ text, /** @type {any} */ c) => (text.includes('$') ? fillAt(text, spot(c), 0) : [text]),
    };
  }

  root.VarValues = { of };
})(typeof window !== 'undefined' ? window : globalThis);
