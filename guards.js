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
   * element は、${a[1]} のような、配列の 1 つの要素。said は、書いてあるままの変数
   * @typedef {{ name: string, index: number, count: boolean, ok: (v: string) => boolean, only: string[] | null, like?: boolean, element?: boolean, said?: string }} Fact
   */

  // "$a"、${a}、$1、$#。前に、決まった文字を付けた "x$a" もある
  const USE = /^([\w.\/:-]*)\$(?:([A-Za-z_]\w*|[1-9]|#)|\{([A-Za-z_]\w*|[1-9]\d*|#)\}|\{([A-Za-z_]\w*)\[(\d+)\]\})$/;
  /** @param {any} w @returns {{ name: string, index: number, count: boolean, before: string, element: boolean, said: string } | null} */
  function useOf(w) {
    const m = w && w.dynamic && /^"?[^"'\\]*"?$/.test(w.text) && USE.exec(w.value);
    if (!m) return null;
    const said = w.value.slice(m[1].length);
    if (m[4]) return { name: m[4], index: Number(m[5]), count: false, before: m[1], element: true, said };
    const name = m[2] || m[3];
    return { name: /^[\d#]/.test(name) ? '@' : name, index: /^\d/.test(name) ? Number(name) - 1 : 0, count: name === '#', before: m[1], element: false, said };
  }

  // a*、[ab]?、"x y"* のような形を、正規表現にする。読めない形なら null
  /** @param {string} text @param {boolean} [group] @( の @ などを、ただの文字として読むか。ksh_glob を付けていない zsh の読み方 @returns {RegExp | null} */
  function globRe(text, group = false) {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const lit = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
      // @(rm|ls)、?(a)、*(a)、+(a)、!(a) と、zsh の (rm|ls)
      const m = (group ? /^()\(([^()$`"'\\]*)\)/ : /^([@?*+!]?)\(([^()$`"'\\]*)\)/).exec(text.slice(i));
      if (m) {
        const all = m[2].split('|').map((t) => globRe(t));
        if (all.includes(null)) return null;
        const body = `(?:${all.map((r) => /** @type {RegExp} */ (r).source.slice(1, -1)).join('|')})`;
        const rest = i + m[0].length;
        // !(a) は、残りがないときだけ読める
        if (m[1] === '!' && rest < text.length) return null;
        out += m[1] === '!' ? `(?!${body}$)[\\s\\S]*` : body + (m[1] === '@' ? '' : m[1]);
        i = rest - 1;
        continue;
      }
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
  /**
   * 比べる相手の形。ok は、合うか。only は、合うものがこの中だけのとき。exact は、形が 1 つに決まるか（決まらなければ、合わなかったときのことは分からない）
   * @typedef {{ ok: (v: string) => boolean, only: string[] | null, exact: boolean }} Shape
   */
  /** 変数の入った言葉の、値の候補。すべては分からなければ null @typedef {(w: any) => string[] | null} Reader */
  /** @type {Reader} */
  const unknown = () => null;
  const both = () => ['1', ''];
  /** @param {string} t @returns {Shape} */
  const plain = (t) => ({ ok: (v) => v === t, only: [t], exact: true });
  /** zsh なら、setopt ksh_glob をしているか。'1' か ''。はっきりしなければ両方。zsh でなければ null @typedef {(() => string[]) | null} Zsh */
  /** @param {string} text @param {Zsh} zsh @returns {Shape | null} */
  function patternOf(text, zsh) {
    if (!/[*?[(\\'"]/.test(text)) return plain(text);
    // zsh の @(rm|ls) は、setopt ksh_glob をしていなければ、@rm と @ls に合う
    return anyOf((zsh && /[@?*+!]\(/.test(text) ? zsh() : ['1']).map((ksh) => {
      const re = globRe(text, !ksh);
      // r@(m|mdir) に合うのは、rm と rmdir だけ
      const m = (ksh ? /^([\w.\/-]*)@?\(([\w.\/|-]*)\)([\w.\/-]*)$/ : /^([\w.\/-]*[@+!]?)\(([\w.\/|-]*)\)([\w.\/-]*)$/).exec(text);
      return re && { ok: (/** @type {string} */ v) => re.test(v), only: m ? m[2].split('|').map((t) => m[1] + t + m[3]) : null, exact: true };
    }));
  }
  // 候補がいくつかあるときは、そのどれかに合う
  /** @param {(Shape | null)[]} list @returns {Shape | null} */
  function anyOf(list) {
    const all = /** @type {Shape[]} */ (list);
    if (!list.length || list.includes(null)) return null;
    return list.length === 1 ? all[0] : { ok: (v) => all.some((s) => s.ok(v)), only: all.every((s) => s.only) ? all.flatMap((s) => s.only || []) : null, exact: false };
  }
  const WHOLE = /^\$(?:\w+|\{\w+\})$/;
  // 1 つの形（言葉）に合うか
  /** @param {any} w @param {boolean} glob * などを、いろいろな文字に合う印として読むか @param {Reader} read @param {Zsh} zsh @returns {Shape | null} */
  function shapeOf(w, glob, read, zsh) {
    if (!w || w.brace) return null;
    if (w.dynamic) {
      // zsh の $~g は、値を形として読むもの
      if (/~/.test(w.text)) return null;
      const list = glob && !w.quoted && !WHOLE.test(w.text) && /[*?[(]/.test(w.text) || w.quoted && !/^"[^"]*"$/.test(w.text) ? null : read(w);
      // 囲まずに書いた変数の値は、形として読む。引用符は、ただの文字になる。zsh では、いつもただの文字
      return list && anyOf(list.map((t) => (glob && !w.quoted && !zsh ? patternOf(t.replace(/['"]/g, '\\$&'), zsh) : plain(t))));
    }
    if (!glob || !/[*?[(]/.test(w.text)) return /^~/.test(w.text) ? null : plain(w.value);
    return patternOf(w.text, zsh);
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
  /** @param {any} w @param {Reader} read @returns {Shape | null} */
  function regexOf(w, read) {
    if (!w) return null;
    if (w.dynamic) { const list = WHOLE.test(w.text) ? read(w) : null; return list && anyOf(list.map(regexText)); }
    if (w.quoted && /^(["'])[^"']*\1$/.test(w.text)) return { ok: (v) => v.includes(w.value), only: null, exact: true };
    return w.quoted ? null : regexText(w.text);
  }
  /** @param {string} text @returns {Shape | null} */
  function regexText(text) {
    if (/[\\{}~]|\[[:.=]|\(\?/.test(text)) return null;
    const list = /^\^(?:\(([\w|\/-]+)\)|([\w\/-]+))\$$/.exec(text);
    try { const re = new RegExp(text); return { ok: (v) => re.test(v), only: list ? (list[1] || list[2]).split('|') : null, exact: true }; } catch (_) { return null; }
  }
  // [ ] や [[ ]] の中の、1 つの条件
  // [ ] や case を読む間に出てきた、1 つずつの条件を集める所
  /** @type {Fact[] | null} */
  let heard = null;
  /** @param {any[]} words @param {boolean} double @param {Reader} read @param {Zsh} zsh @returns {Both} */
  function oneOf(words, double, read, zsh) {
    const out = readOne(words, double, read, zsh);
    if (heard) heard.push(...out.yes, ...out.no);
    return out;
  }
  /** @param {any[]} words @param {boolean} double @param {Reader} read @param {Zsh} zsh @returns {Both} */
  function readOne(words, double, read, zsh) {
    /** @param {any} u @param {(v: string) => boolean} ok @param {string[] | null} only @param {(v: string) => boolean} [anti] @param {boolean} [like] @returns {Both} */
    const told = (u, ok, only, anti, like = false) => { const v = { name: u.name, index: u.index, count: u.count, element: u.element, said: u.said }; return { yes: [{ ...v, ok, only, like }], no: [{ ...v, ok: anti || ((x) => !ok(x)), only: null }] }; };
    // 相手の形が 1 つに決まらなければ、合わなかったときのことは分からない
    const sure = (/** @type {Both} */ b, /** @type {Shape} */ s) => (s.exact ? b : { yes: b.yes, no: [] });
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
      const u = useOf(words[0]), shape = regexOf(words[2], read);
      return u && !u.before && !u.count && shape ? sure(told(u, shape.ok, shape.only, undefined, true), shape) : nothing();
    }
    if (!/^(?:==?|!=)$/.test(text)) return nothing();
    // [[ rm == $x ]] は、x を形として読む。rm に合う形のうち、分かるのは rm だけ
    // 両側が変数なら、値の分かるほうから、もう片方のことが分かる
    /** @type {Both} */
    const both = nothing();
    for (const [mine, other] of [[words[0], words[2]], [words[2], words[0]]]) {
      const u = useOf(mine);
      const shape = u && !u.count ? shapeOf(other, double && other === words[2], read, zsh) : null;
      if (!u || !shape) continue;
      const { before } = u;
      const turned = double && other === words[0] && !mine.quoted && !zsh;
      // [ "x$a" = xls ] は、a が ls のとき
      const only = shape.only && shape.only.filter((t) => t.startsWith(before)).map((t) => t.slice(before.length));
      if (only && !only.length) continue;
      const ok = (/** @type {string} */ v) => {
        if (shape.ok(before + v)) return true;
        const re = turned && /[*?[]/.test(v) ? globRe(before + v) : null;
        return Boolean(re && shape.only && shape.only.some((t) => re.test(t)));
      };
      const got = sure(told(u, ok, only, undefined, true), shape);
      both.yes.push(...got.yes);
      both.no.push(...got.no);
    }
    return text === '!=' ? swap(both) : both;
  }

  /**
   * 1 つのコマンドが条件のとき、成り立てば分かること（yes）と、成り立たなければ分かること（no）
   * @param {any} n @param {Reader} [read] @param {() => string[]} [ksh] @returns {Both}
   */
  function of(n, read = unknown, ksh = both) {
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
      return oneOf(words.slice(from, k), double, read, n.zsh ? ksh : null);
    };
    // 読めない書き方なら、何も絞らない
    try { const out = any(); return k === words.length ? out : nothing(); } catch (_) { return nothing(); }
  }
  /**
   * [ a = b ] のように、比べる相手がすべて分かっていて、いつも同じ答えになるとき、その答え。分からなければ null
   * @param {any} n @param {Reader} [read] @returns {boolean | null}
   */
  function fate(n, read = unknown) {
    const double = n.type === 'cond';
    let words = double ? n.words : n.words[0].value === '[' ? n.words.slice(1, -1) : n.words.slice(1);
    const not = words.length > 1 && !words[0].quoted && words[0].text === '!';
    if (not) words = words.slice(1);
    /** @param {any} w @returns {string[] | null} */
    const said = (w) => (w.brace || w.glob || !double && w.dynamic && !w.quoted || /^~/.test(w.text) ? null : w.dynamic ? read(w) : [w.value]);
    /** @type {(boolean | null)[]} */
    let all = [];
    if (words.length === 2 && /^-[nz]$/.test(words[0].text)) all = (said(words[1]) || []).map((v) => (v === '') === (words[0].text === '-z'));
    else if (words.length === 3 && !words[1].quoted) {
      const op = words[1].text, a = said(words[0]);
      if (/^(?:==?|!=)$/.test(op)) {
        const to = double ? shapeOf(words[2], true, read, n.zsh ? both : null) : (said(words[2]) || []).length ? anyOf((said(words[2]) || []).map(plain)) : null;
        all = !a || !to ? [] : a.map((v) => { const hit = to.ok(v); return hit && !to.exact ? null : hit === (op !== '!='); });
      } else if (COMPARE[op]) {
        const b = said(words[2]), num = /^-?\d{1,15}$/;
        all = !a || !b ? [] : a.flatMap((x) => b.map((y) => (num.test(x) && num.test(y) ? COMPARE[op](Number(x), Number(y)) : null)));
      }
    }
    return !all.length || all[0] === null || all.some((x) => x !== all[0]) ? null : all[0] !== not;
  }
  /** [ ] や [[ ]] だけの、値を変えない条件か @param {any} n @returns {boolean} */
  function isTest(n) {
    if (!n) return false;
    if (n.type === 'cond') return true;
    return n.type === 'simple' && n.words.length > 0 && /^(?:\[|test)$/.test(n.words[0].value) && (n.words[0].value !== '[' || n.words[n.words.length - 1].value === ']');
  }

  /**
   * case の、その body の中で分かること
   * @param {any} node @param {any} body @param {Reader} [read] @param {() => string[]} [ksh] @returns {Fact[]}
   */
  function inCase(node, body, read = unknown, ksh = both) {
    const u = useOf(node.word);
    if (!u || u.before || u.count) return [];
    const items = node.items.map((/** @type {any} */ item) => {
      const shapes = item.patterns.map((/** @type {any} */ p) => shapeOf(p, true, read, node.zsh ? ksh : null));
      const all = !shapes.includes(null);
      const only = all && shapes.every((/** @type {any} */ s) => s.only) ? shapes.flatMap((/** @type {any} */ s) => s.only) : null;
      return { end: item.end_ || ';;', all, only, hit: (/** @type {string} */ v) => shapes.some((/** @type {any} */ s) => s && s.ok(v)), miss: (/** @type {string} */ v) => shapes.every((/** @type {any} */ s) => !s || !s.exact || !s.ok(v)) };
    });
    if (heard) for (const i of items) if (i.all) heard.push({ ...u, ok: i.hit, only: i.only, like: true });
    // ;& は、次の中身に続く。続いた先が ;; で終わるなら、そこで case を出る
    const leaves = (/** @type {number} */ k) => { while (k < items.length - 1 && items[k].end === ';&') k++; return items[k].end !== ';;&'; };
    /** @param {number} k @returns {Fact[]} */
    const inside = (k) => {
      const { all, only, hit } = items[k];
      /** @type {Fact[]} */
      const direct = all ? [{ ...u, ok: hit, only, like: true }] : [];
      // 前の分かれ目に合うものは、ここには来ない。;;& なら、あとの形も調べるので、来る
      for (let j = 0; j < k; j++) if (leaves(j)) direct.push({ ...u, ok: items[j].miss, only: null });
      return k > 0 && items[k - 1].end === ';&' ? either(direct, inside(k - 1)) : direct;
    };
    const at = node.items.findIndex((/** @type {any} */ i) => i.body === body);
    return at < 0 ? [] : inside(at);
  }

  // r* のような形に合うもののうち、間違えると困るコマンド。どの名前にも合うような形（*、[a-z]*）には、何も答えない
  const RISKY = ['rm', 'rmdir', 'dd', 'shred', 'mkfs', 'wipefs', 'truncate', 'mv', 'chmod', 'chown', 'kill', 'killall', 'pkill', 'reboot', 'shutdown', 'poweroff', 'halt', 'bash', 'sh', 'zsh', 'eval', 'source', 'sudo'];
  /** @param {{ ok: (v: string) => boolean, like?: boolean }[]} facts @returns {string[]} */
  const guess = (facts) => (facts.some((f) => f.like && !['zq', 'q', 'aq9', 'Zq'].some((t) => f.ok(t))) ? RISKY.filter((t) => facts.every((f) => f.ok(t))) : []);

  /**
   * その条件や case で、変数と比べている相手を、1 つずつ。どれが成り立つかは決めない
   * @param {any} n @param {Reader} [read] @param {() => string[]} [ksh] @returns {Fact[]}
   */
  function compared(n, read, ksh) {
    /** @type {Fact[]} */
    const out = [], before = heard;
    // 変数の値を読む間に、ほかの条件を読むことがある。その答えは、混ぜない
    /** @template {any[]} A @template R @param {(...a: A) => R} fn @returns {(...a: A) => R} */
    const apart = (fn) => (...a) => { const was = heard; heard = null; try { return fn(...a); } finally { heard = was; } };
    heard = out;
    try { if (n.type === 'case') inCase(n, null, read && apart(read), ksh && apart(ksh)); else of(n, read && apart(read), ksh && apart(ksh)); } finally { heard = before; }
    return out;
  }

  /**
   * case の変数が t のときに、動く中身の並び。分からない枝があれば、いくつかになる。空の並びは、どれも動かないとき。
   * t が null なら、only に書いてある値のどれでもないとき。whole は、t が変数ではなく、比べる言葉の全体の値のとき。読めなければ null
   * @param {any} node @param {string | null} t @param {Reader} [read] @param {() => string[]} [ksh] @param {boolean} [whole] @returns {any[][] | null}
   */
  function branches(node, t, read = unknown, ksh = both, whole = false) {
    const u = useOf(node.word);
    if (!whole && (!u || u.before || u.count)) return null;
    const { items } = node;
    // その枝に合うか。分からなければ null
    const hits = items.map((/** @type {any} */ item) => {
      const all = item.patterns.map((/** @type {any} */ p) => {
        if (p.text === '*') return true;
        const s = shapeOf(p, true, read, node.zsh ? ksh : null);
        return !s ? null : t === null ? s.only ? false : null : !s.ok(t) ? false : s.exact || null;
      });
      return all.includes(true) ? true : all.includes(null) ? null : false;
    });
    // open は、次の形を調べるところまで来た道。run は、;& で、形を調べずに次へ続く道
    /** @type {any[][]} */
    let open = [[]];
    /** @type {any[][]} */
    let run = [];
    /** @type {any[][]} */
    const out = [];
    for (let k = 0; k < items.length; k++) {
      const into = [...run, ...(hits[k] === false ? [] : open)].map((l) => [...l, items[k].body]);
      if (hits[k] === true) open = [];
      run = [];
      const end = items[k].end_ || ';;';
      if (end === ';&') run = into; else if (end === ';;') out.push(...into); else open = [...open, ...into];
      if (out.length + open.length + run.length > 64) return null;
    }
    return [...out, ...open, ...run];
  }

  root.Guards = { of, fate, compared, branches, inCase, isTest, and, or, swap, nothing, guess };
})(typeof window !== 'undefined' ? window : globalThis);
