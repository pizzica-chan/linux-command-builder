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
   * anti は、条件が成り立たないときに合うか（書いてなければ、ok の逆）
   * @typedef {{ name: string, index: number, count: boolean, ok: (v: string) => boolean, only: string[] | null, anti?: (v: string) => boolean }} Fact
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
  const not = (/** @type {Fact} */ f) => /** @type {Fact} */ ({ ...f, ok: f.anti || ((v) => !f.ok(v)), only: null, anti: f.ok });

  /** @type {Record<string, (a: number, b: number) => boolean>} */
  const COMPARE = { '-eq': (a, b) => a === b, '-ne': (a, b) => a !== b, '-gt': (a, b) => a > b, '-ge': (a, b) => a >= b, '-lt': (a, b) => a < b, '-le': (a, b) => a <= b };

  // [ ] や [[ ]] の中の、1 つの条件
  /** @param {any[]} words @param {boolean} double @returns {Fact | null} */
  function oneOf(words, double) {
    if (words.length && words[0].text === '!') { const f = oneOf(words.slice(1), double); return f && not(f); }
    const text = words[1] ? words[1].text : '';
    if (words.length === 1 || words.length === 2 && /^-[nz]$/.test(words[0].text)) {
      const u = useOf(words[words.length - 1]);
      if (!u || u.before || u.count) return null;
      // [ -n $a ] と囲まずに書くと、a が空のときも成り立つ
      if (words[0].text === '-n' && !double && !words[1].quoted) return null;
      const empty = { ...u, ok: (/** @type {string} */ v) => v === '', only: [''] };
      return words[0].text === '-z' ? empty : not(empty);
    }
    if (words.length !== 3) return null;
    if (COMPARE[text]) {
      const u = useOf(words[0]);
      if (!u || u.before || words[2].dynamic || !/^-?\d+$/.test(words[2].value)) return null;
      const to = Number(words[2].value);
      const by = (/** @type {boolean} */ yes) => (/** @type {string} */ v) => !/^\s*-?\d+\s*$/.test(v) || COMPARE[text](Number(v), to) === yes; // 数でないものは、どちらとも言えない
      return { ...u, ok: by(true), anti: by(false), only: text === '-eq' && !u.count ? [String(to)] : null };
    }
    if (!/^(?:==?|!=)$/.test(text)) return null;
    let u = useOf(words[0]), other = words[2];
    if (!u && !double) { u = useOf(words[2]); other = words[0]; }
    const shape = u && shapeOf(other, double && other === words[2]);
    if (!u || !shape || u.count) return null;
    const { before } = u;
    // [ "x$a" = xls ] は、a が ls のとき
    if (shape.only !== null && !shape.only.startsWith(before)) return null;
    /** @type {Fact} */
    const f = { ...u, ok: (v) => shape.ok(before + v), only: shape.only === null ? null : [shape.only.slice(before.length)] };
    return text === '!=' ? not(f) : f;
  }

  /**
   * 1 つのコマンドが条件のとき、成り立てば分かること（yes）と、成り立たなければ分かること（no）
   * @param {any} n @returns {{ yes: Fact[], no: Fact[] }}
   */
  function of(n) {
    const none = { yes: [], no: [] };
    if (!n || !/^(?:simple|cond)$/.test(n.type)) return none;
    const double = n.type === 'cond';
    let words = n.words;
    if (!double) {
      if (!words.length || !/^(?:\[|test)$/.test(words[0].value) || words[0].value === '[' && words[words.length - 1].value !== ']') return none;
      words = words[0].value === '[' ? words.slice(1, -1) : words.slice(1);
    }
    // [[ a && b ]] と [ a -a b ]。( ) や || があれば、読まない
    if (words.some((/** @type {any} */ w) => !w.quoted && (/^[()]$|^\|\|$/.test(w.text) || !double && w.text === '-o'))) return none;
    /** @type {any[][]} */
    const parts = [[]];
    for (const w of words) if (!w.quoted && w.text === (double ? '&&' : '-a')) parts.push([]); else parts[parts.length - 1].push(w);
    const facts = parts.map((p) => oneOf(p, double));
    return { yes: /** @type {Fact[]} */ (facts.filter(Boolean)), no: facts.length === 1 && facts[0] ? [not(facts[0])] : [] };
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
      if (item.body === body) return all ? [...out, { ...u, ok: hit, only }] : out;
      // 前の分かれ目に合うものは、ここには来ない
      if (shapes.some(Boolean)) out.push({ ...u, ok: (v) => !hit(v), only: null });
    }
    return out;
  }

  root.Guards = { of, inCase };
})(typeof window !== 'undefined' ? window : globalThis);
