/* 「cron」のタブ。cron の設定に書いた行を読んで、いつ、何が動くかを出す。行を読むのは cron.js と explain.js */
(function () {
  'use strict';

  const { h, rich, toast, copy, isTouch, setSubs, tokenKinds, badMarks, subMarks, paintText, stepList, rowList, alertEls } = window.Dom;
  const { explain } = window.CommandExplain;

  /** @type {(id: string) => any} */
  const $ = (id) => document.getElementById(id);
  const inputEl = $('cron-lines');
  const viewEl = $('cron-view');
  const STORE = 'linux-command-builder-cron';
  const EXAMPLES = [
    ['平日の朝 9 時', '0 9 * * 1-5 /opt/app/bin/report.sh >> /var/log/report.log 2>&1'],
    ['5 分ごと', '*/5 * * * * /opt/app/bin/check.sh'],
    ['毎月 1 日の 0 時', '0 0 1 * * /opt/app/bin/monthly.sh'],
    ['マシンが起動したとき', '@reboot /opt/app/bin/start.sh'],
    ['いくつかまとめて', 'MAILTO=admin@example.com\n# バックアップ\n0 3 * * * tar czf /backup/etc.tar.gz /etc\n30 3 * * 0 find /backup -name "*.tar.gz" -mtime +30 -delete'],
  ];

  let now = explain('', { cron: true });
  /** @type {[number, number] | null} */
  let hover = null;

  function renderView() {
    const src = inputEl.value;
    const kind = tokenKinds(now, src.length);
    const bad = badMarks(now.errors, src.length);
    const sub = subMarks(now.subs, src.length);
    viewEl.innerHTML = paintText(src, (i) => [kind[i] && `tok-${kind[i]}`, sub[i], hover && i >= hover[0] && i < hover[1] && 'hl', bad[i] && 'err'].filter(Boolean).join(' '));
  }
  function autosize() {
    inputEl.style.height = 'auto';
    inputEl.style.height = `${inputEl.scrollHeight + inputEl.offsetHeight - inputEl.clientHeight}px`;
  }
  // 項目にマウスを乗せるか押すと、上の行の対応する部分に色を付ける
  function linked(el, start, end) {
    const set = (/** @type {[number, number] | null} */ r) => { hover = r; renderView(); };
    el.dataset.start = start;
    el.dataset.end = end;
    el.tabIndex = 0;
    el.addEventListener('mouseenter', () => { if (!isTouch()) set([start, end]); });
    el.addEventListener('mouseleave', () => { if (!isTouch()) set(null); });
    el.addEventListener('focus', () => set([start, end]));
    el.addEventListener('blur', () => set(null));
    return el;
  }

  const DAYS = '日月火水木金土';
  const dateText = (d) => `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}（${DAYS[d.getDay()]}）${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  // 行が 1 つなら 5 回分、2 つ以上なら、行ごとに次の 1 回を出す
  function renderNext() {
    const list = (now.cron || []).filter((c) => c.fields);
    $('cron-box').hidden = !list.length;
    const none = '10 年先までに、動く日がありません。日と月の組み合わせを確かめてください';
    const runs = (c, count) => window.CronText.nextRuns(c.fields, new Date(), count).map(dateText);
    if (list.length === 1) {
      const dates = runs(list[0], 5);
      $('cron-next').replaceChildren(...(dates.length ? dates : [none]).map((t) => h('li', { text: t })));
    } else $('cron-next').replaceChildren(...list.map((c) => h('li', {}, h('code', { text: c.text }), ` ${runs(c, 1)[0] || none}`)));
  }

  function read(text) {
    try {
      return explain(text, { cron: true });
    } catch (e) {
      console.error(e);
      return { ...explain('', { cron: true }), errors: [{ message: 'このツールの不具合で、説明を出せませんでした。書き方を少し変えると、出せることがあります', start: 0, end: 0, incomplete: false }] };
    }
  }
  function update() {
    const text = inputEl.value;
    now = read(text);
    setSubs('cron', [now]);
    hover = null;
    renderView();
    autosize();
    const e = now.errors.find((x) => !x.incomplete) || now.errors[0];
    $('cron-error').hidden = !e;
    $('cron-error').classList.toggle('soft', Boolean(e && e.incomplete));
    $('cron-error').innerHTML = e ? rich(e.message) : '';
    const some = Boolean(now.steps.length);
    $('cron-empty').hidden = some;
    $('cron-body').hidden = !some;
    $('cron-alerts').replaceChildren(...alertEls(now.warnings, linked));
    renderNext();
    $('cron-summary').replaceChildren(stepList(now.steps, linked));
    $('cron-tree').replaceChildren(rowList(now.rows, linked));
    try { sessionStorage.setItem(STORE, text); } catch (_) { /* 残せなくても、使い続けられる */ }
  }
  /** @param {string} text */
  function open(text) {
    inputEl.value = text;
    update();
  }

  // マウスを乗せた所の種類
  /** @param {Element} t */
  function kindSpot(t) {
    if (t === inputEl) return now.src === inputEl.value ? { el: viewEl, base: 0, now } : null;
    if (!$('cron-body').contains(t)) return null;
    const src = t.closest('.src');
    const start = src && Number(/** @type {HTMLElement} */ (src.closest('.row')).dataset.start);
    if (src) return start !== null && now.src.startsWith(src.textContent || '', start) ? { el: src, base: start, now } : null;
    const code = t.closest('code');
    const kind = code && window.CommandKinds.kindOf([now], code.textContent);
    return kind ? { el: code, kind } : null;
  }

  function start() {
    inputEl.addEventListener('input', update);
    $('cron-examples').append(...EXAMPLES.map(([name, text]) => h('button', {
      type: 'button',
      class: 'chip',
      text: name,
      onclick: () => {
        const before = inputEl.value;
        open(text);
        if (before.trim() && !EXAMPLES.some((x) => x[1] === before)) toast('例に置き換えました', () => open(before));
      },
    })));
    $('cron-copy').addEventListener('click', () => { if (inputEl.value.trim()) copy(inputEl.value, 'コピーしました'); else toast('cron の行がありません'); });
    $('cron-clear').addEventListener('click', () => {
      const before = inputEl.value;
      if (!before) return;
      open('');
      toast('cron の行を消しました', () => open(before));
    });
    window.KindApp.watch($('tab-cron'), kindSpot);
    let saved = null;
    try { saved = sessionStorage.getItem(STORE); } catch (_) { /* 読めないときは、空で始める */ }
    open(saved || '');
  }

  window.CronApp = { start, open, shown: autosize };
})();
