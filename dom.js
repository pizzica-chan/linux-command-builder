/* 画面のどの部分でも使う、HTML を作る関数、知らせ、コピー、色分け */
(function () {
  'use strict';

  // ---------- HTML を作る ----------

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ESC[c]);
  // 説明の文ではコードの部分を \u0001 と \u0002 で囲んである
  // 短いコードは、-print0 のハイフンのあとなどで行が分かれないようにする
  const rich = (s) => esc(s).replace(/\u0001([^\u0002]*)(?:\u0002|$)/g, (m, code) => `<code${code.length < 24 ? ' class="short"' : ''}>${code}</code>`);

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
      else if (r.kind === 'expand') paint(r.start, r.end, 'var');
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

  window.Dom = { esc, rich, h, touch, toast, copy, EFFECTS, LEVELS, effectBadge, tokenKinds, badMarks };
})();
