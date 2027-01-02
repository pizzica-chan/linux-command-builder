/*
 * 画面のどの部分でも使う、HTML を作る関数、知らせ、コピー、色分け。
 * Linux 版と PowerShell 版で同じ中身にする。版ごとに違うところは own.js に書く
 */
(function () {
  'use strict';

  const { SUBS, SHELL, paintKinds } = window.Own;

  // ---------- HTML を作る ----------

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ESC[c]);
  // 説明の文ではコードの部分を \u0001 と \u0002 で囲んである
  // 短いコードは、オプションのハイフンのあとなどで行が分かれないようにする
  const rich = (s) => s.split('\u0001').map((x, k) => {
    if (!k) return esc(x);
    const [code, after = ''] = x.split('\u0002');
    // `date` の出力、のように記号を外して書いた中身にも、同じ色を付ける
    const depth = after.startsWith(' の出力') ? known.inner.get(code) : 0;
    const cls = [code.length < 24 && 'short', depth && subClass(depth)].filter(Boolean).join(' ');
    return `<code${cls ? ` class="${cls}"` : ''}>${markSubs(code)}</code>${esc(after)}`;
  }).join('');

  // ---------- コマンド置換の範囲 ----------

  // 今見ているコマンドやスクリプトに書いてある、コマンド置換の文字列と、入れ子の深さ
  /** @type {{ whole: Map<string, number>, inner: Map<string, number> }} */
  const known = { whole: new Map(), inner: new Map() };
  // 画面（コマンドとスクリプト）ごとに覚えておく
  /** @type {Record<string, { src: string, subs: SubRange[] }[]>} */
  const perView = {};
  /** @param {string} view @param {{ src: string, subs: SubRange[] }[]} list */
  function setSubs(view, list) {
    perView[view] = list;
    known.whole.clear();
    known.inner.clear();
    for (const { src, subs } of Object.values(perView).flat()) {
      for (const s of subs) {
        const text = src.slice(s.start, s.end);
        if (!known.whole.has(text)) known.whole.set(text, s.depth);
        const inner = text.slice(s.open, text.length - s.close).trim();
        if (!known.inner.has(inner)) known.inner.set(inner, s.depth);
      }
    }
  }
  // 入れ子は、濃さの違う 2 つの色をかわるがわる使う
  const subClass = (depth) => `sub${depth % 2 ? 1 : 2}`;
  // 1 文字ごとに、範囲の色と、始まりと終わりの記号の印を付ける
  /** @param {SubRange[]} subs @param {number} n @returns {string[]} */
  function subMarks(subs, n) {
    const out = new Array(n).fill('');
    const paint = (s, e, cls) => { for (let i = Math.max(0, s); i < e && i < n; i++) out[i] = cls; };
    for (const s of subs) {
      const cls = subClass(s.depth);
      paint(s.start, s.end, cls);
      paint(s.start, s.start + s.open, `${cls} edge`);
      paint(s.end - s.close, s.end, `${cls} edge`);
    }
    return out;
  }
  // 説明の中に書いたコードから、コマンド置換を探す。始まりの記号ごとに、終わりの記号までの文字列を、知っているものと比べる
  /** @param {string} text @param {number} from @param {number} to @param {SubRange[]} out */
  function findSubs(text, from, to, out) {
    const re = new RegExp(SUBS, 'g');
    re.lastIndex = from;
    let m;
    while ((m = re.exec(text)) && m.index < to) {
      const open = m[0];
      const close = open.endsWith('(') ? ')' : open;
      let end = -1;
      for (let at = text.indexOf(close, re.lastIndex), k = 0; at >= 0 && at + close.length <= to && k < 50; at = text.indexOf(close, at + 1), k++) {
        if (known.whole.has(text.slice(m.index, at + close.length))) { end = at + close.length; break; }
      }
      if (end < 0) continue;
      out.push({ start: m.index, end, depth: known.whole.get(text.slice(m.index, end)), open: open.length, close: close.length });
      findSubs(text, m.index + open.length, end - close.length, out);
      re.lastIndex = end;
    }
    return out;
  }
  // コードを、コマンド置換の範囲に色を付けた HTML にする
  /** @param {string} text */
  function markSubs(text) {
    if (!known.whole.size || !SUBS.test(text)) return esc(text);
    // 長いので「…」で終わらせたもの
    if (text.endsWith('…')) {
      const head = text.slice(0, -1);
      for (const [whole, depth] of known.whole) if (whole.startsWith(head)) return paintSubs(text, subMarks([{ start: 0, end: text.length, depth, open: /** @type {RegExpExecArray} */ (SUBS.exec(text))[0].length, close: 0 }], text.length));
    }
    return paintSubs(text, subMarks(findSubs(text, 0, text.length, []), text.length));
  }
  /** @param {string} text @param {string[]} marks */
  function paintSubs(text, marks) {
    let html = '';
    for (let i = 0; i < text.length;) {
      let j = i + 1;
      while (j < text.length && marks[j] === marks[i]) j++;
      const t = esc(text.slice(i, j));
      html += marks[i] ? `<span class="${marks[i]}">${t}</span>` : t;
      i = j;
    }
    return html;
  }

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'open') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return el;
  }

  // マウスのない端末
  const isTouch = () => Boolean(window.matchMedia && window.matchMedia('(hover: none)').matches);

  // ---------- 知らせ ----------

  let toastTimer = null;
  function toast(msg, undo) {
    clearTimeout(toastTimer);
    const t = h('div', { class: 'toast' }, h('span', { text: msg }), undo ? h('button', { type: 'button', text: '元に戻す', onclick: () => { t.remove(); undo(); } }) : null);
    const area = document.getElementById('toast-area');
    // 開いている画面（dialog）の外にあるものは、後ろに隠れて押せないので、知らせをその中に移す
    const dialog = document.querySelector('dialog[open]');
    if (area.parentElement !== (dialog || document.body)) (dialog || document.body).append(area);
    area.replaceChildren(t);
    // ボタンを選んでいる間に消すと、選んでいた所がなくなるので、離れるまで待つ
    const end = () => { if (t.contains(document.activeElement)) toastTimer = setTimeout(end, 1000); else t.remove(); };
    toastTimer = setTimeout(end, undo || msg.length > 30 ? 6000 : 2000);
  }

  async function copy(text, msg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(msg);
      return;
    } catch (_) { /* 次の方法で試す */ }
    const el = h('textarea', { value: text, readonly: true, style: 'position: fixed; top: 0; opacity: 0' });
    document.body.append(el);
    el.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { /* ok は false のまま */ }
    el.remove();
    if (ok) toast(msg);
    else window.prompt('コピーしてください', text);
  }

  // ---------- 判定と注意の印 ----------

  /** @type {Record<EffectLevel, [string, string]>} */
  const EFFECTS = {
    // 見落としがあるかもしれないので、変えないとは言い切らない
    read: ['変更は見つからず', 'ファイルや設定などの変更は見つかりませんでした。変わらないことを保証するものではありません。'],
    shell: SHELL,
    maybe: ['場合による', '変更が起きるかどうかをここからは決められません。'],
    change: ['変更あり', '実行すると、次の変更が起きることがあります。'],
  };
  // 並べて出す小さな印。変更が見つからないものには、印を付けない。always なら、いつも付ける
  /** @param {EffectLevel} level @param {boolean} [always] */
  const effectBadge = (level, always = false) => (level !== 'read' || always ? h('span', { class: `badge small ${level}`, text: EFFECTS[level][0] }) : null);

  // 使用例に付ける印。危険な例は、変更の印ではなく「危険」と出す
  /** @param {EffectLevel | 'danger'} level */
  const usageBadge = (level) => (level === 'danger' ? h('span', { class: 'badge small danger', text: LEVELS.danger }) : effectBadge(level));

  // 幅を変えたカードの並び。「幅を元に戻す」で、まとめてはじめの幅に戻す
  /** @type {Map<string, { at: number | null, set: (at: number | null) => void }>} */
  const splits = new Map();
  const unsplit = h('button', {
    type: 'button', class: 'unsplit', text: '幅を元に戻す', title: 'カードの幅を、どのタブも、はじめの幅に戻します', hidden: true,
    onclick: () => {
      const was = [...splits.values()].map((x) => ({ x, at: x.at }));
      for (const { x } of was) x.set(null);
      toast('カードの幅を、はじめの幅に戻しました', () => { for (const { x, at } of was) x.set(at); });
    },
  });
  // ドラッグか ← → で動かすつまみ。set に渡した割合や幅は、次に開いたときも使う
  /**
   * @param {{ key: string, name: string, title: string, edge: () => number, valueAt: (x: number) => number, show: (at: number | null) => void, good: (at: number) => boolean }} what
   * edge は今の端の位置、valueAt はその端を x に動かしたときの値、show は画面に当てる（null なら、はじめの値に戻す）
   * @returns {HTMLElement}
   */
  function gripFor({ key, name, title, edge, valueAt, show, good }) {
    const KEY = `${window.Own.ID}-split-${key}`;
    const bar = h('div', { class: 'splitter', role: 'separator', tabindex: 0, 'aria-orientation': 'vertical', 'aria-label': name, title: `${title}。ダブルクリックするか、上の「幅を元に戻す」で、はじめの幅に戻ります` }, h('i'));
    const tools = document.querySelector('.site-header .head-tools');
    if (tools && !unsplit.isConnected) tools.prepend(unsplit);
    // ページの両端のように、2 つのつまみで同じものを動かすときは、値を 1 つにする
    if (!splits.has(key)) {
      const mine = {
        at: /** @type {number | null} */ (null),
        set: (/** @type {number | null} */ at, keep = true) => {
          mine.at = at;
          unsplit.hidden = [...splits.values()].every((x) => x.at === null);
          show(at);
          if (!keep) return;
          try { if (at === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(at)); } catch (_) { /* 保存できなくても、開いている間は変わる */ }
        },
      };
      splits.set(key, mine);
      let saved = NaN;
      try { saved = Number(localStorage.getItem(KEY) || NaN); } catch (_) { /* 読めないブラウザでは、はじめの幅で出す */ }
      mine.set(good(saved) ? saved : null, false);
    }
    const { set } = /** @type {any} */ (splits.get(key));
    /** @type {number | null} */
    let grip = null; // つかんだ所と、端との差
    /** @type {number | null} */
    let now = null;
    bar.addEventListener('pointerdown', (/** @type {PointerEvent} */ e) => {
      if (e.button) return;
      e.preventDefault();
      bar.focus({ preventScroll: true });
      bar.setPointerCapture(e.pointerId);
      grip = e.clientX - edge();
      now = null;
      bar.classList.add('moving');
      document.body.classList.add('splitting');
    });
    bar.addEventListener('pointermove', (/** @type {PointerEvent} */ e) => { if (grip !== null) { now = valueAt(e.clientX - grip); set(now, false); } });
    const end = () => {
      if (grip === null) return;
      grip = null;
      bar.classList.remove('moving');
      document.body.classList.remove('splitting');
      if (now !== null) set(now);
    };
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) bar.addEventListener(k, end);
    bar.addEventListener('dblclick', () => set(null));
    bar.addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') set(valueAt(edge() + (e.key === 'ArrowLeft' ? -24 : 24)));
      else if (e.key === 'Enter') set(null);
      else return;
      e.preventDefault();
    });
    return bar;
  }

  // 上の欄のコマンドを、例に替える前の確認。「替える」を押したときだけ yes を呼ぶ
  /** @param {{ now: string, cmd: string, text: string }} what 今のコマンド、例、例の説明 @param {() => void} yes */
  function askSwap({ now, cmd, text }, yes) {
    const shut = () => { if (box.close) box.close(); else box.removeAttribute('open'); box.remove(); };
    const go = h('button', { type: 'button', class: 'swap-go', text: '替える', onclick: () => { shut(); yes(); } });
    const box = h('dialog', { class: 'swap', 'aria-labelledby': 'swap-title', onclose: () => box.remove(), onclick: (/** @type {MouseEvent} */ e) => { if (e.target === box) shut(); } },
      h('div', {},
        h('h2', { id: 'swap-title', text: '上のコマンドを、この例に替えますか？' }),
        h('dl', {},
          h('dt', { text: '今のコマンド' }), h('dd', {}, h('code', { text: now })),
          h('dt', { text: '例' }), h('dd', {}, h('code', { text: cmd }), h('p', { html: rich(text) }))),
        h('div', { class: 'swap-tools' }, h('button', { type: 'button', text: 'やめる', onclick: shut }), go)));
    document.body.append(box);
    if (box.showModal) box.showModal(); else box.setAttribute('open', '');
    go.focus();
  }

  // 左右に並べた 2 枚のカードの間に、幅を変えるためのつまみを入れる。並べ方と、はじめの割合（--at）は style.css にある
  /** @param {HTMLElement} host 2 枚のカードだけが入っている要素 @param {string} key 覚えておく名前 */
  function splitter(host, key) {
    const [left, right] = /** @type {HTMLElement[]} */ ([...host.children]);
    left.after(gripFor({
      key, name: 'カードの幅を変える', title: 'ドラッグすると、左右の幅が変わります', good: (at) => at > 0 && at < 1,
      edge: () => left.getBoundingClientRect().right,
      // どちらのカードも、狭くなりすぎないようにする
      valueAt: (x) => {
        const from = left.getBoundingClientRect().left;
        const all = right.getBoundingClientRect().right - from;
        return Math.round(Math.max(280, Math.min(x - from, all - 296)) / all * 1000) / 1000;
      },
      show: (at) => { if (at === null) host.style.removeProperty('--at'); else host.style.setProperty('--at', String(at)); },
    }));
    host.classList.add('split');
  }

  // ページの左右の端に、全体の幅を変えるつまみを入れる。ページはいつも真ん中にあるので、片方を動かすと、もう片方も同じだけ動く
  function pageEdges() {
    const ROOT = document.documentElement;
    const USUAL = 2400; // style.css の --page のはじめの値
    const MIN = 820;
    const FULL = 99999; // 端まで広げたとき。ウィンドウを広げても、端まで使う
    const key = 'page';
    const room = () => ROOT.clientWidth;
    const width = () => { const one = splits.get(key); return Math.min(room(), (one && one.at) || USUAL); };
    // 並べるカードの数は、ウィンドウではなく、ページの幅で決める
    const fit = () => { const w = Math.min(window.innerWidth, (splits.get(key) || { at: null }).at || USUAL); ROOT.classList.toggle('page-wide', w >= 1400); ROOT.classList.toggle('page-huge', w >= 2000); };
    const side = (/** @type {number} */ way) => {
      const bar = gripFor({
        key, name: way < 0 ? 'ページの幅を変える（左の端）' : 'ページの幅を変える（右の端）', title: 'ドラッグすると、ページ全体の幅が変わります', good: (at) => at >= MIN,
        edge: () => (room() + way * width()) / 2,
        valueAt: (x) => { const w = Math.max(MIN, Math.round(way * (2 * x - room()))); return w >= room() - 8 ? FULL : w; },
        show: (at) => { if (at === null) ROOT.style.removeProperty('--page'); else ROOT.style.setProperty('--page', `${at}px`); fit(); },
      });
      bar.classList.add('page-edge', way < 0 ? 'left' : 'right');
      return bar;
    };
    document.body.append(side(-1), side(1));
    window.addEventListener('resize', fit);
  }

  // 分かれた先を並べる。幅が足りずに折り返したときは、下の段へ、左の幹線からつなぐ。
  // 上の段のすぐ下に線を引くと、上の枝のあとに続くように見えるため
  /** @param {any[]} list @param {string} [name] */
  function branches(list, name = '') {
    const el = h('div', { class: `branches ${name}`.trim() }, list);
    if (typeof ResizeObserver === 'undefined') return el;
    const draw = () => {
      const kids = /** @type {HTMLElement[]} */ ([...el.children]);
      if (!kids.length) return;
      const top = kids[0].offsetTop;
      for (const k of kids) { k.classList.toggle('low', k.offsetTop > top); k.style.setProperty('--from', `${k.offsetLeft}px`); }
      const last = kids[kids.length - 1];
      el.classList.toggle('rows', last.offsetTop > top);
      el.style.setProperty('--rail', `${last.offsetTop}px`);
    };
    new ResizeObserver(() => requestAnimationFrame(draw)).observe(el);
    return el;
  }

  const LEVELS = { danger: '危険', caution: '注意', pitfall: '書き方' };

  // ---------- 入力欄の色分け ----------

  // コマンドを解析した結果 now から、1 文字ごとの種類（tok- のあとに付ける名前）を作る。n は文字の数
  function tokenKinds(now, n) {
    const kind = new Array(n).fill('');
    const paint = (s, e, k) => { for (let i = Math.max(0, s); i < e && i < n; i++) kind[i] = k; };
    paintKinds(now, paint);
    return kind;
  }

  // 誤りのある文字に付ける印。誤りの多い入力でも、1 文字ごとに誤りの一覧を調べ直さずに済む
  /** @param {{ start: number, end: number, incomplete?: boolean }[]} errors @param {number} n @returns {boolean[]} */
  function badMarks(errors, n) {
    const bad = new Array(n).fill(false);
    for (const e of errors) if (!e.incomplete) for (let i = Math.max(0, e.start); i < Math.max(e.end, e.start + 1) && i < n; i++) bad[i] = true;
    return bad;
  }

  // 1 文字ごとの印 keyAt に合わせて、色を付けた HTML にする
  /** @param {string} src @param {(i: number) => string} keyAt */
  function paintText(src, keyAt) {
    let html = '';
    for (let i = 0; i < src.length;) {
      const key = keyAt(i);
      let j = i + 1;
      while (j < src.length && keyAt(j) === key) j++;
      const text = esc(src.slice(i, j));
      html += key ? `<span class="${key}">${text}</span>` : text;
      i = j;
    }
    // 最後が改行のとき、textarea と高さをそろえる
    return html + (src.endsWith('\n') ? ' ' : '');
  }

  // ---------- 説明の一覧 ----------

  // link は、項目と入力欄の対応する範囲をつなぐ関数。badge は、項目に付ける印を作る関数
  /** @typedef {(el: any, start: number, end: number) => any} Link */

  // 「ひとことで」
  /** @param {Step[]} steps @param {Link} link @param {(s: Step) => HTMLElement | null} [badge] @returns {HTMLElement} */
  function stepList(steps, link, badge = () => null) {
    return h('ol', { class: `steps${steps.length === 1 ? ' single' : ''}` }, steps.map((s) => {
      const text = h('span', { class: 'step-text', html: `${s.link ? `<span class="step-link">${rich(s.link)}</span>` : ''}${rich(s.text)}` });
      const mark = badge(s);
      if (mark) text.append(' ', mark);
      if (!s.detached && s.start !== undefined) link(text, s.start, s.end);
      return h('li', { class: s.sub ? `in-${subClass(s.sub)}` : null }, text, s.kids.length ? stepList(s.kids, link, badge) : null);
    }));
  }
  // 「詳しく」
  /** @param {Row[]} rows @param {Link} link @returns {HTMLElement} */
  function rowList(rows, link) {
    return h('ul', {}, rows.map((r) => {
      const row = h('div', { class: `row${r.kind === 'unknown' ? ' unknown' : ''}` },
        h('span', { class: 'src', html: markSubs(r.src) }),
        h('span', { class: 'desc', html: `${rich(r.text)}${r.note ? `<span class="note">${rich(r.note)}</span>` : ''}` }));
      if (!r.detached) link(row, r.start, r.end);
      return h('li', { class: `kind-${r.kind}${r.sub ? ` in-${subClass(r.sub)}` : ''}` }, row, r.kids.length ? rowList(r.kids, link) : null);
    }));
  }
  // 注意の一覧。extra は、注意の下に付けるボタンなどを作る関数
  /** @param {Warning[]} warnings @param {Link} link @param {(w: Warning) => HTMLElement | null} [extra] @returns {HTMLElement[]} */
  function alertEls(warnings, link, extra = () => null) {
    return warnings.map((w) => {
      const el = h('div', { class: `alert ${w.level}` }, h('span', { class: 'alert-label', text: LEVELS[w.level] }), h('div', { html: rich(w.text) }, extra(w)));
      if (w.start !== undefined && !w.detached) link(el, w.start, w.end);
      return el;
    });
  }

  window.Dom = { paintText, stepList, rowList, alertEls, esc, rich, h, isTouch, toast, copy, EFFECTS, LEVELS, effectBadge, usageBadge, branches, splitter, pageEdges, askSwap, tokenKinds, badMarks, setSubs, subClass, subMarks, markSubs };
})();
