/* 「コマンド」と「スクリプト」の欄での、Tab キーでの補完の動き。候補は complete.js が探す */
(function () {
  'use strict';

  const { h, rich, isTouch, usageBadge } = window.Dom;
  const { strings } = window.CommandComplete;
  // 一度に並べる数。これより多いときは、続けて打って絞ってもらう
  const MAX = 200;

  /**
   * area は、入力欄か、入力欄を入れ替えながら使う囲み。input は、今の入力欄を返す。host は、一覧を置く所。
   * find は、候補を探す。place は、一覧を出したあとに、場所を合わせる。
   * script は、行の頭の Tab で字下げをして、書き換えを、ブラウザの「元に戻す」で戻せるようにするか
   * @param {CompleteOptions} options
   */
  function start({ area, input: current, host, button, id = 'complete', find, place, script = false }) {
    /** @type {any} 今の入力欄 */
    let input = null;
    /** @type {{ r: any, at: number, pick: number } | null} */
    let open = null;
    // この欄で打ったりカーソルを動かしたりしたあとだけ、Tab を補完に使う。
    // Tab で通り過ぎるときと、Esc を押したあとは、次の欄へ移る、普通の動きにする
    let ready = false;
    let writing = false;

    const count = h('p', { class: 'complete-count', role: 'status' });
    const list = h('ul', { class: 'complete-list', id: `${id}-list`, role: 'listbox', 'aria-label': '候補' });
    const foot = h('p', { class: 'complete-foot' });
    // 選んでいる候補の使用例。どれを選んでいるときも、ここの 1 行だけに出す
    const usage = h('p', { class: 'complete-usage', hidden: true });
    const box = h('div', { class: 'complete', hidden: true }, count, list, usage, foot);
    host.append(box);
    if (place) {
      const again = () => { if (open) place(box, list, open.at); };
      area.addEventListener('scroll', again);
      window.addEventListener('resize', again);
      // スマートフォンでキーボードが出たり、画面を動かしたりしたとき
      if (window.visualViewport) for (const k of ['resize', 'scroll']) window.visualViewport.addEventListener(k, again);
    }
    // 押しても、入力欄を選んだままにする
    box.addEventListener('mousedown', (e) => e.preventDefault());

    function close() {
      if (!open) return;
      open = null;
      box.hidden = true;
      input.removeAttribute('aria-activedescendant');
    }

    // 入力欄が入れ替わっていたら、前の欄の一覧は閉じる
    function use() {
      const now = current();
      if (now !== input) close();
      input = now;
    }

    /** @param {any} r @param {number} at */
    function show(r, at) {
      open = { r, at, pick: -1 };
      input.setAttribute('aria-controls', list.id);
      const items = r.items.slice(0, MAX);
      count.textContent = items.length ? `候補 ${r.items.length} 件${r.items.length > MAX ? `（はじめの ${MAX} 件。続けて打つと絞れます）` : ''}` : r.note;
      list.replaceChildren(...items.map((x, k) => h('li', { id: `${id}-${k}`, role: 'option', 'aria-selected': 'false', onclick: () => choose(k) },
        h('code', { text: x.show }), h('span', { html: rich(x.desc) }))));
      list.hidden = !items.length;
      list.scrollTop = 0;
      foot.textContent = `${items.length && r.note ? `${r.note}。` : ''}${isTouch() ? (items.length ? '押すと入ります' : '') : items.length ? 'Tab か ↑↓ で選んで、Enter で入れます。Esc で閉じます' : 'Esc を押してから Tab を押すと、次の欄へ移れます'}`;
      foot.hidden = !foot.textContent;
      usage.hidden = true;
      box.hidden = false;
      if (place) place(box, list, at);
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
      const { usage: about } = open.r.items[open.pick];
      const example = about ? window.CommandUsages.one(about.specs, about.opt) : '';
      usage.replaceChildren(...(example ? [h('span', { text: '例' }), h('code', { text: example }), usageBadge(window.CommandUsages.levelOf(example))].filter(Boolean) : []));
      usage.hidden = !example;
      // 例が出て一覧の高さが変わっても、入力欄に重ならないようにする
      if (place) place(box, list, open.at);
    }

    /** @param {number} from @param {number} to @param {string} text */
    function write(from, to, text) {
      writing = true;
      let done = false;
      if (script) {
        input.focus({ preventScroll: true });
        input.setSelectionRange(from, to);
        try { done = document.execCommand('insertText', false, text); } catch (_) { /* 下の方法で入れる */ }
      }
      if (!done) {
        input.setRangeText(text, from, to, 'end');
        input.dispatchEvent(new CustomEvent('input', { detail: 'complete', bubbles: true }));
      }
      writing = false;
    }
    /** @param {boolean} back */
    function shift(back) {
      const { value, selectionStart: a, selectionEnd: b } = input;
      const from = value.lastIndexOf('\n', a - 1) + 1;
      // 行の頭まで選んでいるとき、その行は入れない
      const last = value.indexOf('\n', value[b - 1] === '\n' ? b - 1 : b);
      const to = last < 0 ? value.length : last;
      const old = value.slice(from, to);
      // 文字列や <<EOF の中の行は、中身が変わってしまうので、動かさない
      const keep = strings(value);
      let at = from;
      const text = old.split('\n').map((/** @type {string} */ l) => {
        const here = at;
        at += l.length + 1;
        return keep(here) ? l : back ? l.replace(/^(?: {1,2}|\t)/, '') : /\S/.test(l) ? `  ${l}` : l;
      }).join('\n');
      // 変わるものがなければ、選んでいる所も、そのままにする
      if (text === old) return;
      write(from, to, text);
      input.setSelectionRange(from, from + text.length);
    }
    // 語の途中で補完するとき、カーソルの後ろに続く文字のうち、入れる文字と重なるものの数。重なりは、語の終わりか、/ や = などの区切りまでで見る
    /** @param {any} r @param {number} at @param {string} text @param {boolean} [any] 語の途中までの重なりも数えるか */
    function overlap(r, at, text, any) {
      const rest = (/^[^\s;|&()<>{}'"`]+/.exec(input.value.slice(at)) || [''])[0];
      for (let k = rest.length; k > 0; k--) if ((any || k === rest.length || rest[k - 1] === '/' || /[/=,:%+]/.test(rest[k])) && text.length - k >= at - r.start && text.endsWith(rest.slice(0, k))) return k;
      return 0;
    }
    // 候補の 1 つを入れる。chosen は、一覧から選んだか（1 つに決まって入れるときは、後ろの文字を消さない）
    /** @param {any} r @param {number} at @param {any} x @param {boolean} [chosen] */
    function put(r, at, x, chosen) {
      let text = x.text;
      let end = at + overlap(r, at, text);
      const letters = (/^[A-Za-z0-9]+(?=$|[\s;|&()<>])/.exec(input.value.slice(at)) || [''])[0];
      if (end === at && letters && /^-[A-Za-z0-9]$/.test(text)) {
        // -l と a の間のように、1 文字のオプションを続けて書いた途中。後ろの文字も、同じ語のまま残す
        if (at - r.start < 2 && letters.includes(text[1])) text = '-';
        write(r.start, at + letters.length, text + letters);
        return;
      }
      // 選んだものと違う文字が後ろに残ると、別の引数になってしまうので、その語の終わりまで置き換える
      if (end === at && chosen && (x.tail || text.endsWith('/'))) end += (/^[\w.@-]*\/?/.exec(input.value.slice(at)) || [''])[0].length;
      const next = input.value[end] || '';
      // すぐ後ろに同じ文字（空白や =）があるときは、足さずに、その先へ進む
      const skip = x.tail !== '' && next === x.tail ? 1 : 0;
      write(r.start, end, text + (skip || next && !/[\s;|&()<>]/.test(next) ? '' : x.tail));
      if (skip) input.setSelectionRange(input.selectionStart + 1, input.selectionStart + 1);
    }
    /** @param {number} k */
    function choose(k) {
      const { r, at } = open;
      close();
      put(r, at, r.items[k], true);
      input.focus({ preventScroll: true });
    }

    const look = () => find(input.value, input.selectionStart);
    function run() {
      const at = input.selectionStart;
      const r = look();
      if (r.items.length === 1 && !r.shy) { put(r, at, r.items[0]); return; }
      if (r.common.length > r.prefix.length) {
        write(r.start, at + overlap(r, at, r.common, true), r.common);
        show(look(), input.selectionStart);
      } else show(r, at);
    }

    area.addEventListener('keydown', (e) => {
      use();
      // 日本語を変換している間は何もしない（Safari では、確定のときのキーだけ isComposing にならず、229 になる）
      if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Tab') {
        if (open && open.r.items.length) { e.preventDefault(); move(e.shiftKey ? -1 : 1); return; }
        // 選んでいる行を、まとめて字下げする。Shift+Tab で戻す
        if (script && ready && input.selectionStart !== input.selectionEnd) { e.preventDefault(); close(); shift(e.shiftKey); return; }
        if (e.shiftKey || !ready || !script && !input.value.trim() || input.selectionStart !== input.selectionEnd) { close(); return; }
        e.preventDefault();
        const at = input.selectionStart;
        // 書きかけの文字列は、終わりがまだないので、1 文字入れたつもりで調べる
        const inString = () => strings(`${input.value.slice(0, at)}x${input.value.slice(at)}`)(at);
        if (script && /(?:^|\n)[ \t]*$/.test(input.value.slice(0, at)) && !inString()) { close(); write(at, at, '  '); return; }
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
    area.addEventListener('pointerdown', () => { ready = true; });
    area.addEventListener('input', () => {
      use();
      ready = true;
      if (writing || !open) return;
      // 一覧を出したまま続けて打つと、絞り込む
      const r = look();
      if (r.items.length && (r.prefix || r.start === open.r.start)) show(r, input.selectionStart); else close();
    });
    document.addEventListener('selectionchange', () => { if (open && document.activeElement === input && input.selectionStart !== open.at) close(); });
    // blur は囲みまで上がってこないので、先に受け取る
    area.addEventListener('blur', () => { ready = false; close(); }, true);
    button.addEventListener('mousedown', (e) => e.preventDefault());
    button.addEventListener('click', () => {
      use();
      const shown = Boolean(open);
      input.focus({ preventScroll: true });
      if (shown) close(); else run();
    });
    return { close };
  }

  window.CompleteApp = { start };
})();
