/* 画面のどの部分でも使う、HTML を作る関数、知らせ、コピー、色分け */
(function () {
  'use strict';

  // ---------- HTML を作る ----------

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ESC[c]);
  // 説明の文ではコードの部分を \u0001 と \u0002 で囲んである
  // 短いコードは、-print0 のハイフンのあとなどで行が分かれないようにする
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
    const re = /\\*`|[$<>]\(/g;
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
    if (!known.whole.size || !/`|[$<>]\(/.test(text)) return esc(text);
    // 長いので「…」で終わらせたもの
    if (text.endsWith('…')) {
      const head = text.slice(0, -1);
      for (const [whole, depth] of known.whole) if (whole.startsWith(head)) return paintSubs(text, subMarks([{ start: 0, end: text.length, depth, open: /^(?:\\*`|..)/.exec(text)[0].length, close: 0 }], text.length));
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
  const touch = window.matchMedia ? window.matchMedia('(hover: none)').matches : false;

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
    toastTimer = setTimeout(() => t.remove(), undo || msg.length > 30 ? 6000 : 2000);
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
    read: ['参照のみ', 'ファイルや設定などを変えません。'],
    shell: ['シェルの中だけ変わる', '今いる場所や変数など、今のシェルの中だけが変わります。'],
    maybe: ['場合による', '変更が起きるかどうかをここからは決められません。'],
    change: ['変更あり', '実行すると、次の変更が起きることがあります。'],
  };
  const effectBadge = (level) => h('span', { class: `badge small ${level}`, text: EFFECTS[level][0] });

  const LEVELS = { danger: '危険', caution: '注意', pitfall: '書き方' };

  // ---------- 入力欄の色分け ----------

  function eachRow(rows, fn) {
    for (const r of rows) { fn(r); eachRow(r.kids, fn); }
  }

  // コマンドを解析した結果 now から、1 文字ごとの種類（tok- のあとに付ける名前）を作る。n は文字の数
  function tokenKinds(now, n) {
    const kind = new Array(n).fill('');
    const paint = (s, e, k) => { for (let i = Math.max(0, s); i < e && i < n; i++) kind[i] = k; };
    for (const k of now.keywords) paint(k.start, k.end, 'key');
    for (const c of now.commands) {
      if (c.detached) continue;
      for (const a of c.node.assigns) paint(a.start, a.end, 'var');
      for (const i of c.info.items) {
        if (i.type === 'name') paint(i.start, i.end, 'cmd');
        else if (i.type === 'sub') paint(i.start, i.end, 'sub');
        else if (i.type === 'opt' || i.type === 'num' || i.type === 'signal' || (i.type === 'unknown' && i.reason === 'opt')) paint(i.start, i.end, 'opt');
        if (i.valueSpan && !(i.opt.arg && i.opt.arg.kind === 'script')) paint(i.valueSpan.start, i.valueSpan.end, 'val');
      }
    }
    eachRow(now.rows, (r) => {
      if (r.detached) return;
      if (r.kind === 'op') paint(r.start, r.end, 'op');
      else if (r.kind === 'redir') paint(r.start, r.end, 'redir');
      else if (r.kind === 'comment') paint(r.start, r.end, 'comment');
      else if (r.kind === 'cron') paint(r.start, r.end, 'val');
      else if (r.kind === 'expand' && !r.sub) paint(r.start, r.end, 'var');
    });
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
  // 「くわしく」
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

  window.Dom = { paintText, stepList, rowList, alertEls, esc, rich, h, touch, toast, copy, EFFECTS, LEVELS, effectBadge, tokenKinds, badMarks, setSubs, subClass, subMarks, markSubs };
})();
