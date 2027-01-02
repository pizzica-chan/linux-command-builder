/* マウスを乗せた所（マウスのない端末では押した所）の、種類と説明を小さく出す。種類は kinds.js が調べる */
(function () {
  'use strict';

  const { h, rich, usageBadge } = window.Dom;

  /** @typedef {{ el: Element, base: number, from: number, to: number, kind: { label: string, color: string, text: string, example?: string, level?: EffectLevel | 'danger', say?: string } }} Found */

  const name = h('b', {});
  const text = h('span', {});
  // 使用例。種類を調べる側（kinds.js）が example を返したときだけ出す
  const sample = h('code', {});
  const mark = h('span', {});
  const say = h('p', {});
  const usage = h('div', { class: 'kind-usage', hidden: true }, h('span', { text: '例' }), sample, mark, say);
  const tip = h('div', { class: 'kind-tip', 'aria-hidden': 'true', hidden: true }, name, text, usage);
  const marks = h('div', { class: 'kind-marks', 'aria-hidden': 'true' });
  // 枠と説明を入れておく、大きさのない要素。画面ではなく、文字と同じ所に置く。
  // 画面に固定すると、iPhone でキーボードが出て画面がずれたときに、文字から離れてしまう
  const layer = h('div', { class: 'kind-layer' }, marks, tip);
  /** @type {Found | null} */
  let shown = null;
  const MAX_MARKS = 30; // これより多くの行にまたがるものには、枠を付けない

  // ---------- オンとオフ ----------

  const KEY = `${window.Own.ID}-kinds`;
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (_) { /* 読めないブラウザでは、いつもオンで始める */ }
  const box = /** @type {HTMLInputElement | null} */ (document.getElementById('kinds-on'));
  function turn() {
    document.documentElement.classList.toggle('kinds-off', !on);
    if (box) box.checked = on;
    if (!on) hide();
  }
  if (box) {
    box.addEventListener('change', () => {
      on = box.checked;
      turn();
      try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off'); } catch (_) { /* 保存できなくても、開いている間は切り替わる */ }
    });
  }
  turn();

  // ---------- 文字の位置 ----------

  /** @param {Node} el @param {(node: Text, at: number) => boolean | void} fn 真を返したら、そこで終える */
  function eachText(el, fn) {
    const walk = document.createTreeWalker(el, 4 /* 文字だけ */);
    let at = 0;
    for (let n = /** @type {Text | null} */ (walk.nextNode()); n; n = /** @type {Text | null} */ (walk.nextNode())) {
      if (fn(n, at)) return;
      at += n.length;
    }
  }
  const range = document.createRange();
  /** @param {Text} node @param {number} from @param {number} to */
  function rectsOf(node, from, to) {
    range.setStart(node, from);
    range.setEnd(node, to);
    return [...range.getClientRects()];
  }
  // 行と行のあいだにはすき間があるので、上下に少し広げて調べる
  const GAP = 3;
  const inside = (/** @type {DOMRect} */ r, /** @type {number} */ x, /** @type {number} */ y) => x >= r.left && x < r.right && y >= r.top - GAP && y < r.bottom + GAP;

  // el の中の、画面の (x, y) にある文字が、はじめから何文字目か。文字の上でなければ -1
  /** @param {Element} el @param {number} x @param {number} y */
  function charAt(el, x, y) {
    let hit = -1;
    eachText(el, (node, at) => {
      if (!node.length || !rectsOf(node, 0, node.length).some((r) => inside(r, x, y))) return false;
      // 長い文字列でも遅くならないように、範囲を半分ずつに絞る
      let lo = 0;
      let hi = node.length;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rectsOf(node, lo, mid).some((r) => inside(r, x, y))) hi = mid; else lo = mid; }
      if (rectsOf(node, lo, hi).some((r) => inside(r, x, y))) hit = at + lo;
      return true;
    });
    return hit;
  }
  /** @param {Element} el @param {number} from @param {number} to */
  function boxesOf(el, from, to) {
    const out = [];
    eachText(el, (node, at) => {
      if (at + node.length > from && at < to) out.push(...rectsOf(node, Math.max(0, from - at), Math.min(node.length, to - at)));
      return at + node.length >= to;
    });
    // 同じ行で隣り合うものは、1 つの枠にまとめる
    /** @type {{ left: number, top: number, right: number, bottom: number }[]} */
    const list = [];
    for (const { left, top, right, bottom } of out) {
      const last = list[list.length - 1];
      if (right - left < 0.5) continue;
      if (last && Math.abs(last.top - top) < 6 && left - last.right < 2) Object.assign(last, { top: Math.min(last.top, top), right: Math.max(last.right, right), bottom: Math.max(last.bottom, bottom) });
      else list.push({ left, top, right, bottom });
    }
    return list;
  }

  // 行ごとの要素に分けてある入力欄（スクリプト）では、(x, y) のある行を先に探す
  /** @param {Element} view @param {string} src @param {number} y @returns {{ el: Element, base: number } | null} */
  function lineOf(view, src, y) {
    const { children } = view;
    let lo = 0;
    let hi = children.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (children[mid].getBoundingClientRect().bottom > y) hi = mid; else lo = mid + 1;
    }
    if (!children[lo]) return null;
    let base = 0;
    for (let k = 0; k < lo; k++) base = src.indexOf('\n', base) + 1;
    return { el: children[lo], base };
  }

  // el に書いてある文字が、src の base 文字目からのものであるとき、(x, y) にあるものを調べる
  /** @param {{ el: Element, base: number, now: Explained }} spot @param {number} x @param {number} y @returns {Found | null} */
  function find({ el, base, now }, x, y) {
    const line = el.classList.contains('script-view') ? lineOf(el, now.src, y) : null;
    const box = line ? line.el : el;
    const start = line ? line.base : base;
    const i = charAt(box, x, y);
    const k = i < 0 ? null : window.CommandKinds.kindAt(now, start + i);
    return k && { el: box, base: start, from: k.start, to: k.end, kind: k };
  }

  // ---------- 出す、消す ----------

  function hide() {
    if (!shown) return;
    shown = null;
    tip.hidden = true;
    marks.replaceChildren();
  }

  /** @param {Found | null} f */
  function show(f) {
    if (!f) { hide(); return; }
    const same = shown && shown.el === f.el && shown.from === f.from && shown.to === f.to && shown.kind.label === f.kind.label && shown.kind.text === f.kind.text;
    if (same) return;
    shown = f;
    name.className = `tok-${f.kind.color}`;
    name.textContent = f.kind.label;
    text.innerHTML = rich(f.kind.text);
    text.hidden = !f.kind.text;
    sample.textContent = f.kind.example || '';
    mark.replaceChildren(...[f.kind.example && usageBadge(f.kind.level || 'read')].filter((x) => x instanceof Node));
    say.innerHTML = rich(f.kind.say || '');
    say.hidden = !f.kind.say;
    usage.hidden = !f.kind.example;
    const home = f.el.closest('.editor') || document.body;
    if (layer.parentElement !== home) home.append(layer);
    tip.hidden = false;
    place();
  }

  // 文字のすぐ上に置く。上に場所がなければ、下に置く
  function place() {
    if (!shown) return;
    const boxes = shown.el.isConnected ? boxesOf(shown.el, shown.from - shown.base, shown.to - shown.base) : [];
    // 中でスクロールする欄から、はみ出している分は出さない
    const pane = shown.el.closest('.script-editors');
    const area = pane ? pane.getBoundingClientRect() : { top: 0, bottom: Infinity, left: 0, right: document.documentElement.clientWidth };
    const seen = pane ? boxes.filter((b) => b.bottom > area.top + 2 && b.top < area.bottom - 2) : boxes;
    if (!seen.length) { hide(); return; }
    // 位置は、どれも入れ物からの差で決める。画面がずれても、差は変わらない
    const from = layer.getBoundingClientRect();
    marks.replaceChildren(...(seen.length > MAX_MARKS ? [] : seen.map((b) => h('i', { style: `left:${b.left - from.left - 1}px;top:${b.top - from.top - 1}px;width:${b.right - b.left + 2}px;height:${b.bottom - b.top + 2}px` }))));
    const first = seen[0];
    // 説明の幅は、欄からはみ出さないようにする
    const right = pane ? area.left + pane.clientWidth : area.right;
    tip.style.maxWidth = `${Math.max(120, Math.min(360, right - area.left - 16))}px`;
    const { offsetWidth: w, offsetHeight: tall } = tip;
    const top = first.top - tall - 7;
    tip.style.left = `${Math.max(area.left + 8, Math.min(first.left, right - w - 8)) - from.left}px`;
    tip.style.top = `${(top >= area.top + 4 ? top : seen[seen.length - 1].bottom + 7) - from.top}px`;
  }

  // ---------- マウスと指 ----------

  // spotOf(要素) は、その要素に書いてあるもの（el、base、now）か、種類だけが分かるもの（el、kind）か、null を返す
  /** @param {HTMLElement} root @param {(target: Element) => any} spotOf */
  function watch(root, spotOf) {
    /** @type {MouseEvent | null} */
    let last = null;
    let waiting = false;
    const look = (/** @type {MouseEvent} */ e) => {
      if (!on) return;
      const spot = e.target instanceof Element ? spotOf(e.target) : null;
      show(!spot ? null : spot.kind ? { el: spot.el, base: 0, from: 0, to: spot.el.textContent.length, kind: spot.kind } : find(spot, e.clientX, e.clientY));
    };
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      last = e;
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        // 押したまま動かして、文字を選んでいる間は出さない
        if (last && last.buttons) hide(); else if (last) look(last);
      });
    });
    root.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') { last = null; hide(); } });
    let finger = false;
    root.addEventListener('pointerdown', (e) => { finger = e.pointerType === 'touch'; if (!finger) { last = null; hide(); } });
    // 図の箱は、押したことを外側に伝えないので、先に受け取る
    root.addEventListener('click', (e) => { if (finger) look(e); }, true);
  }

  document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') hide(); }, true);
  document.addEventListener('input', hide, true);
  document.addEventListener('keydown', hide, true);
  // 文字のある欄だけが動いたとき（画面の上に固定した欄など）にも、文字に付いていく
  document.addEventListener('scroll', place, true);
  window.addEventListener('resize', place);

  window.KindApp = { watch, hide };
})();
