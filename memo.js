/*
 * 一度調べた答えを、覚えておく棚。var-values.js が使う。PowerShell 版と同じファイル。
 * どんなときの答えかで、棚が分かれる。棚は、ここだけで取り替える
 *   text   書いてある文だけで決まるもの
 *   value  変数の値によるもの
 *   way    if や関数の、どの道を通ったことにしたか（way）で変わるもの
 *   here   way のほか、分かっている条件や、何のために調べているか（here）でも変わるもの
 * value と way と here は、条件の中を読んでいる間（mode）も分ける
 * 新しく覚えるものは table で作る。文や値が変わったら forget を呼べば、すべて忘れるので、1 つずつ消さなくてよい
 */
(function (root) {
  'use strict';

  /** @typedef {'text' | 'value' | 'way' | 'here'} Range */
  /** @typedef {Map<any, Map<any, any>>[]} Shelf 表の番号、持ち主、鍵の順にたどる */
  /** @typedef {{ v: any, low: number, done: boolean, level: number, short: number }} Cell */

  // 点検。覚えた答えを使うときに、たまに調べ直して、同じかを確かめる（tools/shared/memo.js）
  /** @type {{ roll: () => boolean, tell: (name: string, key: any, had: any, now: any) => void } | null} */
  let audit = null;

  function create() {
    /** @type {Shelf} */
    let text = [];
    let count = 0; // 表の数
    /** @type {Map<string, Record<Range, Shelf>>} */
    let book = new Map();
    let mode = '', way = '', here = '';
    const shelves = () => {
      const id = `${mode}\u0001${way}\u0001${here}`;
      let has = book.get(id);
      if (!has) {
        // 上の棚は、条件のないものと同じものを使う
        const wide = `${mode}\u0001${way}\u0001`, base = `${mode}\u0001\u0001`;
        const above = book.get(wide) || { text, value: (book.get(base) || { value: [] }).value, way: [], here: [] };
        if (!book.has(wide)) book.set(wide, above);
        if (!book.has(base)) book.set(base, { text, value: above.value, way: [], here: [] });
        has = here ? { ...above, here: [] } : above;
        book.set(id, has);
      }
      return has;
    };
    let now = shelves();
    // 値をたどって同じ所に戻ってきたときは、仮の答えを使う。仮の答えを使って出した答えは、正しいとは限らないので、
    // 仮の答えの元を調べ終えたら、覚えたものを捨てる。残すと、調べる順によって答えが変わる
    let top = 0;
    let low = Infinity; // 使った仮の答えのうち、いちばん外側のもの
    // たどる深さの限りに当たって、途中でやめた答えは、もっと浅い所から聞かれたら、調べ直す。
    // そのまま使うと、深い所から先に聞いたときだけ、分かるはずの値が分からなくなる
    // 深さの数え方は 2 つある。level は、1 つ目に、2 つ目の 16 倍を足したもの。short は、どちらの限りに当たったか（1 と 2 の和）
    let short = 0;
    const deeper = (/** @type {number} */ level) => (level & 15 ? 1 : 0) | (level > 15 ? 2 : 0);
    // もっと浅い所から聞かれて、調べ直すものか
    const stale = (/** @type {Cell} */ x, /** @type {number} */ level) => x.done && (Boolean(x.short & 1) && (level & 15) < (x.level & 15) || Boolean(x.short & 2) && level >> 4 < x.level >> 4);
    /** @type {{ at: number, map: Map<any, any>, key: any, cell: Cell }[]} */
    let later = [];

    // fn の間に、外側の仮の答えを使わなかったか
    /** @template T @param {() => T} fn @returns {{ v: T, firm: boolean }} */
    function firmly(fn) {
      const before = low;
      low = Infinity;
      try { const v = fn(); return { v, firm: low === Infinity }; } finally { low = Math.min(before, low); }
    }
    const inspect = (/** @type {string} */ name, /** @type {any} */ key, /** @type {any} */ had, /** @type {() => any} */ fn) => {
      if (!audit || !audit.roll()) return;
      const own = audit;
      audit = null;
      try { const { v, firm } = firmly(fn); if (firm) own.tell(name, key, had, v); } finally { audit = own; }
    };

    /** 覚えておくもの 1 種類。name は、点検で見せる名前 @param {string} name @param {Range} range */
    function table(name, range) {
      const at = count++;
      const self = {
        // 持ち主ごとの表。今の棚のもの
        /** @param {any} owner @returns {Map<any, any>} */
        of: (owner) => {
          const shelf = now[range];
          const all = shelf[at] || (shelf[at] = new Map());
          let own = all.get(owner);
          if (!own) all.set(owner, own = new Map());
          return own;
        },
        // 調べている途中に、同じものをまた聞かれたら、pending を仮の答えにする。level は、今いる深さ
        /** @template T @param {any} owner @param {any} key @param {T} pending @param {() => T} fn @param {number} [level] @returns {T} */
        once: (owner, key, pending, fn, level = 0) => {
          const map = self.of(owner);
          /** @type {Cell | undefined} */
          const has = map.get(key);
          if (has && !(has.short && stale(has, level))) {
            low = Math.min(low, has.low);
            if (has.short) short |= has.short & deeper(level);
            if (audit && has.low === Infinity && has.level === level) {
              // はじめに調べたときと同じに、自分をまた聞かれたら、仮の答えを使う
              map.delete(key);
              try { inspect(name, key, has.v, () => self.once(owner, key, pending, fn, level)); } finally { map.set(key, has); }
            }
            return has.v;
          }
          const my = ++top, before = low, cut = short, from = later.length;
          /** @type {Cell} */
          const cell = { v: pending, low: my, done: false, level, short: 0 };
          map.set(key, cell);
          low = Infinity;
          short = 0;
          try { cell.v = fn(); } catch (e) { map.delete(key); throw e; } finally {
            top--;
            cell.done = true;
            cell.short = short;
            // はじめから数え直したものの限りは、聞いた所の深さとは関係がない
            short = cut | short & deeper(level);
            cell.low = low < my ? low : Infinity;
            low = Math.min(before, cell.low);
            const keep = [];
            for (const x of later.splice(from)) if (x.at < my) keep.push(x); else if (x.map.get(x.key) === x.cell) x.map.delete(x.key);
            later.push(...keep);
            if (cell.low < Infinity) later.push({ at: cell.low, map, key, cell });
          }
          return cell.v;
        },
        // 途中で戻ってくることのないもの。仮の答えを使ったときは、覚えない
        /** @template T @param {any} owner @param {any} key @param {() => T} fn @returns {T} */
        keep: (owner, key, fn) => {
          const map = self.of(owner);
          const has = map.get(key);
          if (has) { if (audit) inspect(name, key, has.v, fn); return has.v; }
          const got = firmly(fn);
          if (got.firm) map.set(key, { v: got.v });
          return got.v;
        },
      };
      return self;
    }

    // どんなときかを決めて、fn を動かす
    /** @template T @param {{ mode: string, way: string, here: string }} to @param {() => T} fn @returns {T} */
    function within(to, fn) {
      const before = { mode, way, here, now };
      ({ mode, way, here } = to);
      now = shelves();
      try { return fn(); } finally { ({ mode, way, here, now } = before); }
    }
    // 値の元が変わったので、すべて忘れる
    function forget() {
      text = [];
      book = new Map();
      later = [];
      now = shelves();
    }
    // fn の間だけ、値によるものを、何も覚えていないことにする。文は変わらないとき
    /** @template T @param {() => T} fn @returns {T} */
    function fresh(fn) {
      const before = { book, now };
      book = new Map();
      now = shelves();
      try { return fn(); } finally { ({ book, now } = before); }
    }
    return { table, within, forget, fresh, firmly, cut: (/** @type {1 | 2} */ k) => { short |= k; },
      // fn の中では、k のほうの深さを数え直すとき
      /** @template T @param {1 | 2} k @param {() => T} fn @returns {T} */
      anew: (k, fn) => { const before = short; short = 0; try { return fn(); } finally { short = before | short & ~k; } } };
  }

  root.Memo = { create, audit: (/** @type {typeof audit} */ x) => { audit = x; } };
})(typeof window !== 'undefined' ? window : globalThis);
