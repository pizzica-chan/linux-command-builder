/* 「コマンド」の欄での、Tab キーでの補完の動き。候補は complete.js が探す */
(function () {
  'use strict';

  const { h, rich, touch } = window.Dom;
  const { complete } = window.CommandComplete;
  // 一度に並べる数。これより多いときは、続けて打って絞ってもらう
  const MAX = 200;

  /** @param {{ input: HTMLTextAreaElement, button: HTMLElement }} options */
  function start({ input, button }) {
    /** @type {{ r: any, at: number, pick: number } | null} */
    let open = null;
    // この欄で打ったりカーソルを動かしたりしたあとだけ、Tab を補完に使う。
    // Tab で通り過ぎるときと、Esc を押したあとは、次の欄へ移る、普通の動きにする
    let ready = false;
    let writing = false;

    const count = h('p', { class: 'complete-count', role: 'status' });
    const list = h('ul', { class: 'complete-list', id: 'complete-list', role: 'listbox', 'aria-label': '候補' });
    const foot = h('p', { class: 'complete-foot' });
    const box = h('div', { class: 'complete', hidden: true }, count, list, foot);
    input.parentElement.append(box);
    input.setAttribute('aria-controls', 'complete-list');
    // 押しても、入力欄を選んだままにする
    box.addEventListener('mousedown', (e) => e.preventDefault());

    function close() {
      if (!open) return;
      open = null;
      box.hidden = true;
      input.removeAttribute('aria-activedescendant');
    }

    /** @param {any} r @param {number} at */
    function show(r, at) {
      open = { r, at, pick: -1 };
      const items = r.items.slice(0, MAX);
      count.textContent = items.length ? `候補 ${r.items.length} 件${r.items.length > MAX ? `（はじめの ${MAX} 件。続けて打つと絞れます）` : ''}` : r.note;
      list.replaceChildren(...items.map((x, k) => h('li', { id: `complete-${k}`, role: 'option', 'aria-selected': 'false', onclick: () => choose(k) },
        h('code', { text: x.show }), h('span', { html: rich(x.desc) }))));
      list.hidden = !items.length;
      list.scrollTop = 0;
      foot.textContent = `${items.length && r.note ? `${r.note}。` : ''}${touch ? (items.length ? '押すと入ります' : '') : items.length ? 'Tab か ↑↓ で選んで、Enter で入れます。Esc で閉じます' : 'Esc を押してから Tab を押すと、次の欄へ移れます'}`;
      foot.hidden = !foot.textContent;
      box.hidden = false;
      input.removeAttribute('aria-activedescendant');
    }

    /** @param {number} step */
    function move(step) {
      const rows = list.children;
      if (!rows.length) return;
      if (open.pick >= 0) rows[open.pick].setAttribute('aria-selected', 'false');
      open.pick = open.pick < 0 ? (step > 0 ? 0 : rows.length - 1) : (open.pick + step + rows.length) % rows.length;
      const row = rows[open.pick];
      row.setAttribute('aria-selected', 'true');
      if (row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', row.id);
    }

    /** @param {number} from @param {number} to @param {string} text */
    function write(from, to, text) {
      writing = true;
      input.setRangeText(text, from, to, 'end');
      input.dispatchEvent(new CustomEvent('input', { detail: 'complete' }));
      writing = false;
    }
    // 語の途中で補完するとき、カーソルの後ろの文字が、入れる文字の終わりと同じなら、重ねずに置き換える
    /** @param {any} r @param {number} at @param {string} text */
    function until(r, at, text) {
      const rest = (/^[^\s;|&()<>'"`]+/.exec(input.value.slice(at)) || [''])[0];
      return rest && text.endsWith(rest) && text.length - rest.length >= at - r.start ? at + rest.length : at;
    }
    // 候補の 1 つを入れる
    /** @param {any} r @param {number} at @param {any} x */
    function put(r, at, x) {
      // すぐ後ろに空白があるときは、足さずに、その先へ進む
      const end = until(r, at, x.text);
      const skip = x.tail === ' ' && input.value[end] === ' ' ? 1 : 0;
      write(r.start, end, x.text + (skip ? '' : x.tail));
      if (skip) input.setSelectionRange(input.selectionStart + 1, input.selectionStart + 1);
    }
    /** @param {number} k */
    function choose(k) {
      const { r, at } = open;
      close();
      put(r, at, r.items[k]);
      input.focus({ preventScroll: true });
    }

    const look = () => complete(input.value, input.selectionStart, { aliases: window.AliasApp.get() });
    function run() {
      const at = input.selectionStart;
      const r = look();
      if (r.items.length === 1) { put(r, at, r.items[0]); return; }
      if (r.common.length > r.prefix.length) {
        write(r.start, until(r, at, r.common), r.common);
        show(look(), input.selectionStart);
      } else show(r, at);
    }

    input.addEventListener('keydown', (e) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Tab') {
        if (open && open.r.items.length) { e.preventDefault(); move(e.shiftKey ? -1 : 1); return; }
        if (e.shiftKey || !ready || !input.value.trim() || input.selectionStart !== input.selectionEnd) { close(); return; }
        e.preventDefault();
        run();
      } else if (e.key === 'Escape') {
        if (open) { e.preventDefault(); close(); }
        ready = false;
      } else if (open && open.r.items.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        move(e.key === 'ArrowDown' ? 1 : -1);
      } else if (e.key === 'Enter' && open && open.pick >= 0) {
        e.preventDefault();
        choose(open.pick);
      } else if (e.key !== 'Shift') ready = true;
    });
    input.addEventListener('pointerdown', () => { ready = true; });
    input.addEventListener('input', () => {
      ready = true;
      if (writing || !open) return;
      // 一覧を出したまま続けて打つと、絞り込む
      const r = look();
      if (r.items.length && (r.prefix || r.start === open.r.start)) show(r, input.selectionStart); else close();
    });
    document.addEventListener('selectionchange', () => { if (open && document.activeElement === input && input.selectionStart !== open.at) close(); });
    input.addEventListener('blur', () => { ready = false; close(); });
    button.addEventListener('mousedown', (e) => e.preventDefault());
    button.addEventListener('click', () => {
      const shown = Boolean(open);
      input.focus({ preventScroll: true });
      if (shown) close(); else run();
    });
  }

  window.CompleteApp = { start };
})();
