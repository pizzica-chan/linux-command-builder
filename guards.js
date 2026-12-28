/*
 * if、while、case の条件が、変数の値をどう絞るかを読む。PowerShell 版と同じファイル。
 *   if [ "$a" = ls ]; then … の中の a は ls だけ、else の中の a は ls のほか
 * どの範囲で効くかは、var-values.js が決める。読めない条件は、何も絞らない
 */
(function (root) {
  'use strict';

  /**
   * 条件から分かること。
   * name は変数。$1 などは '@' で、index が何番目か。count は、値ではなく、引数の数（$#）についてのもの。
   * ok は、その値が条件に合うか。only は、値がこの中のどれかに決まるとき
   * like は、r* のように、書いてある形に似たものだけに合うとき
   * @typedef {{ name: string, index: number, count: boolean, ok: (v: string) => boolean, only: string[] | null, like?: boolean }} Fact
   */

  // "$a"、${a}、$1、$#。前に、決まった文字を付けた "x$a" もある
  const USE = /^([\w.\/:-]*)\$(?:([A-Za-z_]\w*|[1-9]|#)|\{([A-Za-z_]\w*|[1-9]\d*|#)\})$/;
  /** @param {any} w @returns {{ name: string, index: number, count: boolean, before: string } | null} */
  function useOf(w) {
    const m = w && w.dynamic && /^"?[^"'\\]*"?$/.test(w.text) && USE.exec(w.value);
    if (!m) return null;
    const name = m[2] || m[3];
    return { name: /^[\d#]/.test(name) ? '@' : name, index: /^\d/.test(name) ? Number(name) - 1 : 0, count: name === '#', before: m[1] };
  }

  // a*、[ab]?、"x y"* のような形を、正規表現にする。読めない形なら null
  /** @param {string} text @returns {RegExp | null} */
  function globRe(text) {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const lit = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
      if (c === '$' || c === '`' || c === '(' || c === '~' || c === '<') return null;
      if (c === '\\') { out += lit(text[++i] || ''); continue; }
      if (c === "'" || c === '"') {
        const end = text.indexOf(c, i + 1);
        const body = text.slice(i + 1, end);
        if (end < 0 || c === '"' && /[$`\\]/.test(body)) return null;
        out += lit(body);
        i = end;
        continue;
      }
      if (c === '*') out += '[\\s\\S]*'; else if (c === '?') out += '[\\s\\S]'; else if (c === '[') {
        const m = /^\[([!^]?)(\]?[^\]\['"\\$`:]*)\]/.exec(text.slice(i));
        if (!m || !m[2]) return null;
        out += `[${m[1] ? '^' : ''}${m[2].replace(/[\]\\^]/g, '\\$&')}]`;
        i += m[0].length - 1;
      } else out += lit(c);
    }
    try { return new RegExp(`^${out}$`); } catch (_) { return null; }
  }
  // 1 つの形（言葉）に合うか。only は、書いてあるとおりの 1 つだけに合うとき
  /** @param {any} w @param {boolean} glob * などを、いろいろな文字に合う印として読むか */
  function shapeOf(w, glob) {
    if (!w || w.dynamic || w.brace) return null;
    if (!glob || !/[*?[(]/.test(w.text)) return /^~/.test(w.text) ? null : { ok: (/** @type {string} */ v) => v === w.value, only: /** @type {string | null} */ (w.value) };
    const re = globRe(w.text);
    return re && { ok: (/** @type {string} */ v) => re.test(v), only: null };
  }
  /** @typedef {{ yes: Fact[], no: Fact[] }} Both 成り立てば分かることと、成り立たなければ分かること */
  /** @returns {Both} */
  const nothing = () => ({ yes: [], no: [] });
  const swap = (/** @type {Both} */ b) => ({ yes: b.no, no: b.yes });
  const sameVar = (/** @type {Fact} */ a, /** @type {Fact} */ b) => a.name === b.name && a.index === b.index && a.count === b.count;
  // 同じ変数についての条件を、1 つにする。どれにも合うもの
  /** @template {Fact} T @param {T[]} list @returns {T[]} */
  function joined(list) {
    /** @type {T[]} */
    const out = [];
    for (const f of list) {
      const k = out.findIndex((g) => sameVar(f, g));
      if (k < 0) { out.push(f); continue; }
      const g = out[k], both = (/** @type {string} */ v) => g.ok(v) && f.ok(v);
      const only = g.only || f.only;
      out[k] = { ...f, ...g, ok: both, only: only && only.filter(both), like: f.like || g.like };
    }
    return out;
  }
  // a か b のどちらかが成り立つときに分かること。どちらにも出てくる変数だけ。書いてある所は、前のほうにする（あとのほうは、前が成り立たなかったときにだけ調べる）
  /** @template {Fact} T @param {T[]} a @param {T[]} b @returns {T[]} */
  const either = (a, b) => joined(a).flatMap((f) => joined(b).filter((g) => sameVar(f, g)).map((g) => ({ ...g, ...f, ok: (/** @type {string} */ v) => f.ok(v) || g.ok(v), only: f.only && g.only && [...new Set([...f.only, ...g.only])], like: Boolean((f.only || f.like) && (g.only || g.like)) })));
  // a && b と、a || b
  /** @param {Both} a @param {Both} b @returns {Both} */
  const and = (a, b) => ({ yes: [...a.yes, ...b.yes], no: either(a.no, b.no) });
  /** @param {Both} a @param {Both} b @returns {Both} */
  const or = (a, b) => swap(and(swap(a), swap(b)));

  /** @type {Record<string, (a: number, b: number) => boolean>} */
  const COMPARE = { '-eq': (a, b) => a === b, '-ne': (a, b) => a !== b, '-gt': (a, b) => a > b, '-ge': (a, b) => a >= b, '-lt': (a, b) => a < b, '-le': (a, b) => a <= b };

  // [[ $x =~ 形 ]] の形。どのシェルでも同じに読む、簡単なものだけ
  /** @param {any} w @returns {{ ok: (v: string) => boolean, only: string[] | null } | null} */
  function regexOf(w) {
    if (!w || w.dynamic) return null;
    if (w.quoted && /^(["'])[^"']*\1$/.test(w.text)) return { ok: (v) => v.includes(w.value), only: null };
    if (w.quoted || /[\\{}~]|\[[:.=]|\(\?/.test(w.text)) return null;
    const list = /^\^(?:\(([\w|\/-]+)\)|([\w\/-]+))\$$/.exec(w.text);
    try { const re = new RegExp(w.text); return { ok: (v) => re.test(v), only: list ? (list[1] || list[2]).split('|') : null }; } catch (_) { return null; }
  }
  // [ ] や [[ ]] の中の、1 つの条件
  /** @param {any[]} words @param {boolean} double @returns {Both} */
  function oneOf(words, double) {
    /** @param {any} u @param {(v: string) => boolean} ok @param {string[] | null} only @param {(v: string) => boolean} [anti] @param {boolean} [like] @returns {Both} */
    const told = (u, ok, only, anti, like = false) => { const v = { name: u.name, index: u.index, count: u.count }; return { yes: [{ ...v, ok, only, like }], no: [{ ...v, ok: anti || ((x) => !ok(x)), only: null }] }; };
    const text = words[1] ? words[1].text : '';
    if (words.length === 1 || words.length === 2 && /^-[nz]$/.test(words[0].text)) {
      const u = useOf(words[words.length - 1]);
      if (!u || u.before || u.count) return nothing();
      // [ -n $a ] と囲まずに書くと、a が空のときも成り立つ
      if (words[0].text === '-n' && !double && !words[1].quoted) return nothing();
      const empty = told(u, (v) => v === '', ['']);
      return words[0].text === '-z' ? empty : swap(empty);
    }
    if (words.length !== 3) return nothing();
    if (COMPARE[text]) {
      const u = useOf(words[0]);
      if (!u || u.before || words[2].dynamic || !/^-?\d+$/.test(words[2].value)) return nothing();
      const to = Number(words[2].value);
      const by = (/** @type {boolean} */ yes) => (/** @type {string} */ v) => !/^\s*-?\d+\s*$/.test(v) || COMPARE[text](Number(v), to) === yes; // 数でないものは、どちらとも言えない
      const one = u.count ? null : [String(to)];
      const both = told(u, by(true), text === '-eq' ? one : null, by(false));
      if (text === '-ne') both.no[0].only = one;
      return both;
    }
    if (text === '=~' && double) {
      const u = useOf(words[0]), shape = regexOf(words[2]);
      return u && !u.before && !u.count && shape ? told(u, shape.ok, shape.only, undefined, true) : nothing();
    }
    if (!/^(?:==?|!=)$/.test(text)) return nothing();
    // [[ rm == $x ]] は、x を形として読む。rm に合う形のうち、分かるのは rm だけ
    let u = useOf(words[0]), other = words[2];
    if (!u) { u = useOf(words[2]); other = words[0]; }
    const turned = double && other === words[0] && !words[2].quoted;
    const shape = u && shapeOf(other, double && other === words[2]);
    if (!u || !shape || u.count) return nothing();
    const { before } = u;
    // [ "x$a" = xls ] は、a が ls のとき
    if (shape.only !== null && !shape.only.startsWith(before)) return nothing();
    const ok = (/** @type {string} */ v) => {
      if (shape.ok(before + v)) return true;
      const re = turned && /[*?[]/.test(v) ? globRe(before + v) : null;
      return Boolean(re && re.test(other.value));
    };
    const both = told(u, ok, shape.only === null ? null : [shape.only.slice(before.length)], undefined, true);
    return text === '!=' ? swap(both) : both;
  }

  /**
   * 1 つのコマンドが条件のとき、成り立てば分かること（yes）と、成り立たなければ分かること（no）
   * @param {any} n @returns {Both}
   */
  function of(n) {
    if (!isTest(n)) return nothing();
    const double = n.type === 'cond';
    /** @type {any[]} */
    const words = double ? n.words : n.words[0].value === '[' ? n.words.slice(1, -1) : n.words.slice(1);
    // && は || より、-a は -o より先にまとまる
    const [AND, OR] = double ? ['&&', '||'] : ['-a', '-o'];
    const is = (/** @type {string} */ t) => k < words.length && !words[k].quoted && words[k].text === t;
    let k = 0;
    /** @returns {Both} */
    const any = () => { let a = all(); while (is(OR)) { k++; a = or(a, all()); } return a; };
    /** @returns {Both} */
    const all = () => { let a = one(); while (is(AND)) { k++; a = and(a, one()); } return a; };
    /** @returns {Both} */
    const one = () => {
      if (is('!') && k + 1 < words.length) { k++; return swap(one()); }
      if (is('(')) { k++; const a = any(); if (!is(')')) throw new Error('unread'); k++; return a; }
      const from = k;
      while (k < words.length && !is(AND) && !is(OR) && !is(')')) k++;
      return oneOf(words.slice(from, k), double);
    };
    // 読めない書き方なら、何も絞らない
    try { const out = any(); return k === words.length ? out : nothing(); } catch (_) { return nothing(); }
  }
  /** [ ] や [[ ]] だけの、値を変えない条件か @param {any} n @returns {boolean} */
  function isTest(n) {
    if (!n) return false;
    if (n.type === 'cond') return true;
    return n.type === 'simple' && n.words.length > 0 && /^(?:\[|test)$/.test(n.words[0].value) && (n.words[0].value !== '[' || n.words[n.words.length - 1].value === ']');
  }

  /**
   * case の、その body の中で分かること
   * @param {any} node @param {any} body @returns {Fact[]}
   */
  function inCase(node, body) {
    const u = useOf(node.word);
    if (!u || u.before || u.count || node.items.some((/** @type {any} */ i) => i.end_ && i.end_ !== ';;')) return [];
    /** @type {Fact[]} */
    const out = [];
    for (const item of node.items) {
      const shapes = item.patterns.map((/** @type {any} */ p) => shapeOf(p, true));
      const all = !shapes.includes(null);
      const only = all && shapes.every((/** @type {any} */ s) => s.only !== null) ? shapes.map((/** @type {any} */ s) => s.only) : null;
      const hit = (/** @type {string} */ v) => shapes.some((/** @type {any} */ s) => s && s.ok(v));
      if (item.body === body) return all ? [...out, { ...u, ok: hit, only, like: true }] : out;
      // 前の分かれ目に合うものは、ここには来ない
      if (shapes.some(Boolean)) out.push({ ...u, ok: (v) => !hit(v), only: null });
    }
    return out;
  }

  // r* のような形に合うもののうち、間違えると困るコマンド。どの名前にも合うような形（*、[a-z]*）には、何も答えない
  const RISKY = ['rm', 'rmdir', 'dd', 'shred', 'mkfs', 'wipefs', 'truncate', 'mv', 'chmod', 'chown', 'kill', 'killall', 'pkill', 'reboot', 'shutdown', 'poweroff', 'halt', 'bash', 'sh', 'zsh', 'eval', 'source', 'sudo'];
  /** @param {{ ok: (v: string) => boolean, like?: boolean }[]} facts @returns {string[]} */
  const guess = (facts) => (facts.some((f) => f.like && !['zq', 'q', 'aq9', 'Zq'].some((t) => f.ok(t))) ? RISKY.filter((t) => facts.every((f) => f.ok(t))) : []);

  root.Guards = { of, inCase, isTest, and, or, swap, nothing, guess };
})(typeof window !== 'undefined' ? window : globalThis);
