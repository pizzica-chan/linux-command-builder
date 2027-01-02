/* 「スクリプト」のタブ。貼り付けたスクリプトを flow.js で読み、流れとつながりを図にする */
(function () {
  'use strict';

  const { esc, rich, h, isTouch, toast, copy, LEVELS, effectBadge, tokenKinds, badMarks, setSubs, subClass, subMarks, markSubs } = window.Dom;
  const Flow = window.ScriptFlow;
  const EXAMPLES = window.ScriptExamples;
  /** @type {(id: string) => any} */
  const $ = (id) => document.getElementById(id);

  const STORE = 'linux-command-builder-script';
  const MAX_SIZE = 500000; // これより大きいファイルは、スクリプトではないとみなす
  const WAIT_MS = 250;
  const FAST_MS = 30; // 読むのがこれより速ければ、1 文字ごとに図も描き直す

  let files = []; // { name, text, crlf, named, el（入力欄） }
  let active = 0;
  /** @type {FlowProject} */
  let project = { files: [], links: [] };
  /** @type {(text: string) => void} */
  let openCommand = () => {};
  let opened = new Set(); // その場で中身を開いている呼び出し
  let blockEls = new Map(); // 部品と、図の中の要素
  let funcEls = new Map(); // 関数と、下に並べた欄
  let chosen = null; // 図で選んでいる部品
  /** @type {WeakMap<Element, { el: Element, base: number, now: Explained }>} */
  const codeSpots = new WeakMap(); // 図に書き写したコードと、スクリプトの中の位置

  // ---------- 入力欄 ----------

  function editorFor(file) {
    const view = h('div', { class: 'editor-view script-view', 'aria-hidden': 'true' });
    const input = h('textarea', { class: 'script-text', rows: 1, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', 'aria-label': 'スクリプト', placeholder: 'ここにスクリプトの中身を丸ごと貼り付ける' });
    input.value = file.text;
    const el = h('div', { class: 'editor script-editor' }, view, input);
    Object.assign(file, { el, view, input, marked: [] });
    input.addEventListener('input', () => {
      const pasted = !file.text.trim();
      file.text = input.value;
      if (pasted) guessName(file);
      changed();
    });
    return file;
  }

  // はじめのほうのコメントに名前が書いてあれば、それをスクリプトの名前にする
  function guessName(file) {
    if (file.named) return;
    const m = /^#.*?(?:^|[\s:/])([\w.-]+\.(?:sh|bash|zsh))\b/m.exec(file.text.split('\n').slice(0, 8).filter((l) => /^#[^!]/.test(l)).join('\n'));
    if (m && !files.some((f) => f !== file && f.name === m[1])) file.name = m[1];
  }

  // 行ごとに分けて色を付ける。行ごとの要素にしておくと、図で選んだ所に印を付けるときに、描き直さなくて済む
  /** @param {any} file @param {FlowFile | null} model */
  function paint(file, model) {
    const { text } = file;
    const kind = model ? tokenKinds(model.now, text.length) : null;
    const marks = badMarks(model ? model.now.errors : [], text.length);
    const subs = subMarks(model ? model.now.subs : [], text.length);
    let at = 0;
    const out = [];
    for (const line of text.split('\n')) {
      let html = '';
      for (let i = at; i < at + line.length;) {
        const key = kind ? kind[i] : '';
        const bad = marks[i];
        let j = i + 1;
        while (j < at + line.length && (kind ? kind[j] : '') === key && marks[j] === bad && subs[j] === subs[i]) j++;
        const t = esc(text.slice(i, j));
        const cls = [key && `tok-${key}`, subs[i], bad && 'err'].filter(Boolean).join(' ');
        html += cls ? `<span class="${cls}">${t}</span>` : t;
        i = j;
      }
      out.push(`<div class="ln">${html || '<br>'}</div>`);
      at += line.length + 1;
    }
    file.view.innerHTML = out.join('');
    file.marked = [];
    autosize(file);
  }
  // 長い行を折り返すか。選んだほうを、次に開いたときも使う
  const WRAP = `${window.Own.ID}-script-wrap`;
  let wrap = true;
  try { wrap = localStorage.getItem(WRAP) !== 'off'; } catch (_) { /* 読めないブラウザでは、いつも折り返しで始める */ }
  /** @param {boolean} on */
  function setWrap(on) {
    wrap = on;
    /** @type {HTMLInputElement} */ ($('script-wrap')).checked = on;
    const box = $('script-editors');
    box.classList.toggle('nowrap', !on);
    box.scrollLeft = 0;
    if (completer) completer.close();
    if (files[active]) autosize(files[active]);
  }
  function autosize(file) {
    const { input, el } = file;
    const top = el.parentElement ? el.parentElement.scrollTop : 0;
    input.style.height = 'auto';
    // 折り返さないときは、いちばん長い行に合わせて広げる。欄が横に動く（own.css の nowrap）
    input.style.width = '';
    if (!wrap && el.parentElement) {
      const side = el.parentElement.scrollLeft;
      // 欄の幅より短いときに、横のスクロールバーが出ないように、中身だけの幅を測る
      input.style.minWidth = '0';
      input.style.width = '0';
      input.style.width = `${input.scrollWidth + 24}px`;
      input.style.minWidth = '';
      el.parentElement.scrollLeft = side;
    }
    input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`;
    if (el.parentElement && el.parentElement.scrollTop !== top) el.parentElement.scrollTop = top;
  }

  // 図で選んだ部品の行に、印を付ける
  /** @param {FlowFile} model @param {FlowBlock | null} block @param {boolean} scroll */
  function mark(model, block, scroll) {
    const file = files[model.index];
    if (!file) return;
    if (scroll && active !== model.index) { active = model.index; renderFiles(); }
    for (const el of file.marked) el.classList.remove('hl');
    file.marked = [];
    if (!block) return;
    const from = Flow.lineAt(model, block.start) - 1;
    const to = Flow.lineAt(model, Math.max(block.start, block.end - 1)) - 1;
    for (let i = from; i <= to && file.view.children[i]; i++) { file.view.children[i].classList.add('hl'); file.marked.push(file.view.children[i]); }
    if (!scroll || !file.marked.length) return;
    const box = $('script-editors');
    const y = file.marked[0].offsetTop;
    if (y < box.scrollTop || y > box.scrollTop + box.clientHeight - 40) box.scrollTop = Math.max(0, y - 40);
  }

  // ---------- Tab キーでの補完 ----------

  /** @type {{ close(): void } | null} */
  let completer = null;
  // カーソルのある行の、画面の中での上と下。長くて折り返した行では、カーソルのある段
  /** @param {number} at */
  function caretLine(at) {
    const { view, text } = files[active];
    const before = text.slice(0, at);
    const line = view.children[before.split('\n').length - 1];
    if (!line) return view.getBoundingClientRect();
    let rest = at - before.lastIndexOf('\n') - 1;
    const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    while (rest > 0 && walk.nextNode()) {
      const node = /** @type {Text} */ (walk.currentNode);
      if (rest > node.length) { rest -= node.length; continue; }
      const range = document.createRange();
      range.setStart(node, rest - 1);
      range.setEnd(node, rest);
      const spots = range.getClientRects();
      if (spots.length) return spots[spots.length - 1];
      break;
    }
    return line.getBoundingClientRect();
  }
  // 一覧を、カーソルのある行のすぐ下に出す。下が狭ければ、上に出す
  /** @param {HTMLElement} box @param {HTMLElement} list @param {number} at */
  function placeList(box, list, at) {
    const GAP = 4;
    const host = $('script-area').getBoundingClientRect();
    const seen = window.visualViewport;
    const top = seen ? seen.offsetTop : 0;
    const bottom = top + (seen ? seen.height : window.innerHeight);
    const line = caretLine(at);
    // 巻いて見えなくなった行のときは、入力欄か画面の端に合わせる
    const inside = (/** @type {number} */ y) => Math.max(host.top, top, Math.min(y, host.bottom, bottom));
    const from = inside(line.top);
    const to = inside(line.bottom);
    list.style.maxHeight = '';
    const under = bottom - to - GAP * 2;
    const over = from - top - GAP * 2;
    // 下に、候補が 5 つほど並ぶだけの高さがあれば、縮めて下に出す
    const up = box.offsetHeight > under && under < 240 && over > under;
    const room = up ? over : under;
    if (box.offsetHeight > room) list.style.maxHeight = `${Math.max(90, room - (box.offsetHeight - list.offsetHeight))}px`;
    box.style.top = up ? 'auto' : `${to - host.top + GAP}px`;
    box.style.bottom = up ? `${host.bottom - from + GAP}px` : 'auto';
  }

  // ---------- スクリプトの一覧 ----------

  function newName() {
    for (let k = files.length + 1; ; k++) if (!files.some((f) => f.name === `script${k}.sh`)) return `script${k}.sh`;
  }
  function add(file) {
    files.push(editorFor({ name: file.name || newName(), text: file.text || '', named: Boolean(file.name), crlf: Boolean(file.crlf) }));
    active = files.length - 1;
  }
  function select(k) {
    active = k;
    renderFiles();
    render();
    keep();
  }
  function remove(k) {
    const gone = files[k];
    const undo = () => { files.splice(k, 0, gone); active = k; changed(true); };
    files.splice(k, 1);
    if (!files.length) add({});
    active = Math.min(active, files.length - 1);
    changed(true);
    if (gone.text.trim()) toast(`${gone.name} を消しました`, undo);
  }

  function renderFiles() {
    const box = $('script-files');
    box.replaceChildren(...files.map((f, k) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === active), text: f.name, onclick: () => select(k) })),
      h('button', { type: 'button', class: 'chip add', text: '＋ スクリプトを足す', onclick: () => { add({}); changed(true); files[active].input.focus(); } }));
    const f = files[active];
    const name = $('script-name');
    if (document.activeElement !== name) name.value = f.name;
    $('script-remove').hidden = files.length < 2;
    const editors = $('script-editors');
    if (editors.firstElementChild !== f.el || editors.children.length !== 1) { if (completer) completer.close(); editors.replaceChildren(f.el); autosize(f); }
  }

  // ---------- 読み直す ----------

  let timer = null;
  let cost = 0;
  function changed(now = false) {
    clearTimeout(timer);
    if (now || cost < FAST_MS) { refresh(); return; }
    // 大きなスクリプトでは文字だけをすぐに出し、色と図は手が止まってから描く
    paint(files[active], null);
    timer = setTimeout(refresh, WAIT_MS);
  }
  function refresh() {
    const t = performance.now();
    try {
      project = Flow.build(files.map((f) => ({ name: f.name, text: f.text })));
    } catch (e) {
      // 思わぬ誤りが起きたときも、画面が前の図のまま止まらないようにする
      console.error(e);
      project = Flow.build(files.map((f) => ({ name: f.name, text: '' })));
      for (const m of project.files) m.now.errors.push({ message: 'このツールの不具合で、図を出せませんでした。書き方を少し変えると、出せることがあります', start: 0, end: 0, incomplete: false });
    }
    setSubs('script', project.files.map((m) => m.now));
    chosen = null;
    renderFiles();
    files.forEach((f, k) => paint(f, project.files[k]));
    render();
    cost = performance.now() - t;
    keep();
  }

  function keep() {
    try { sessionStorage.setItem(STORE, JSON.stringify({ active, files: files.map(({ name, text, named, crlf }) => ({ name, text, named, crlf })) })); } catch (_) {
      // 大きすぎて残せないとき。前に残した古いものが、開き直したときに出てこないように消す
      try { sessionStorage.removeItem(STORE); } catch (_e) { /* 保存できなくても、使い続けられる */ }
    }
  }
  function kept() {
    try {
      const v = JSON.parse(sessionStorage.getItem(STORE));
      return v && Array.isArray(v.files) && v.files.every((f) => typeof f.name === 'string' && typeof f.text === 'string') && v.files.length ? v : null;
    } catch (_) { return null; }
  }

  // ---------- 図 ----------

  // 図の部品を選んだら、スクリプトの行に印を付ける
  /** @param {HTMLElement} el @param {FlowFile} model @param {FlowBlock} block */
  function link(el, model, block) {
    blockEls.set(block, el);
    el.classList.add('pickable');
    if (!isTouch()) {
      el.addEventListener('mouseover', (e) => { e.stopPropagation(); if (model.index === active) mark(model, block, false); });
      el.addEventListener('mouseleave', () => { if (model.index === active) mark(model, chosen && chosen.model === model ? chosen.block : null, false); });
    }
    el.addEventListener('click', (e) => {
      if (/** @type {Element} */ (e.target).closest('button, a, summary, input')) return;
      e.stopPropagation();
      choose(model, block);
    });
    return el;
  }
  /** @param {FlowFile} model @param {FlowBlock} block */
  function choose(model, block) {
    if (chosen && blockEls.get(chosen.block)) blockEls.get(chosen.block).classList.remove('chosen');
    chosen = { model, block };
    const el = blockEls.get(block);
    if (el) el.classList.add('chosen');
    mark(model, block, true);
  }

  // 「コマンド」のタブで開くときの文字
  /** @param {FlowFile} model @param {FlowBlock} block */
  function sourceOf(model, block) {
    const src = model.text.slice(block.start, block.end);
    const tail = /[;&\s]*$/.exec(src)[0];
    const body = src.slice(0, src.length - tail.length);
    // echo a\; の ; は区切りではないので残す
    const own = /(?:^|[^\\])(?:\\\\)*\\$/.test(body) ? tail[0] || '' : '';
    return body + own + (block.back ? ' &' : '');
  }
  const detailButton = (model, block) => h('button', { type: 'button', class: 'link-button detail', text: '詳しく', title: '「コマンド」のタブで、詳しい説明を見る', onclick: () => openCommand(sourceOf(model, block)) });

  const memoEl = (list) => (list && list.length ? h('p', { class: 'memo' }, ...list.flatMap((t, k) => (k ? [h('br'), t] : [t]))) : null);
  const alertEls = (block) => (block.warnings || []).map((w) => h('div', { class: `alert ${w.level}` }, h('span', { class: 'alert-label', text: LEVELS[w.level] }), h('div', { html: rich(w.text) })));

  /** @param {FlowBlock} block */
  function levelOf(block) {
    let { level } = block;
    if (block.kind !== 'list') for (const c of block.calls || []) { const l = project.level(c); if (l === 'change' || (l === 'maybe' && level !== 'change')) level = l; }
    return level;
  }
  const badgeOf = (block) => { const l = levelOf(block); return l === 'change' || l === 'maybe' ? effectBadge(l) : null; };

  /** @param {Step[]} steps */
  function stepsEl(steps) {
    if (steps.length === 1 && !steps[0].kids.length && !steps[0].link) return h('span', { html: rich(steps[0].text) });
    return h('ol', { class: `steps${steps.length === 1 ? ' single' : ''}` }, steps.map((s) => h('li', { class: s.sub ? `in-${subClass(s.sub)}` : null },
      h('span', { class: 'step-text', html: `${s.link ? `<span class="step-link">${rich(s.link)}</span>` : ''}${rich(s.text)}` }),
      s.kids.length ? stepsEl(s.kids) : null)));
  }

  // for や if の値に書いた $( ) の中のコマンドがすること
  const insideEl = (/** @type {{ inside?: Step[] }} */ b) => (b.inside && b.inside.length ? h('div', { class: 'inside' }, stepsEl(b.inside)) : null);

  // 呼び出しの中身を、その場で開くボタン
  let counts = new Map();
  /** @param {ScriptCall} call @param {(FlowFile | FlowFunc)[]} trail */
  function callEl(call, trail) {
    const isFunc = call.type === 'func';
    const model = project.files[call.to];
    const func = isFunc ? Flow.funcOf(project, call) : null;
    const name = isFunc ? call.name : model ? model.name : Flow.baseName(call.path);
    if (!model || (isFunc && !func)) {
      if (isFunc || /\$|`/.test(name)) return null;
      return h('div', { class: 'call missing' }, h('span', { text: `${name} の中身はまだ貼り付けていません` }), h('button', { type: 'button', class: 'head-button', text: '貼り付ける', onclick: () => addMissing(name) }));
    }
    const target = func || model;
    if (trail.includes(target)) return h('div', { class: 'call loop' }, `${name} は今見ている所を呼び直します`);
    const base = `${trail.map((t) => t.name).join('>')}>${name}`;
    const n = (counts.get(base) || 0) + 1;
    counts.set(base, n);
    const key = `${base}#${n}`;
    const where = isFunc && trail[0] && model !== trail[trail.length - 1] && !model.funcs.some((f) => f === trail[trail.length - 1]) ? `（${model.name}）` : '';
    const body = h('div', { class: 'inline' });
    const btn = h('button', { type: 'button', class: 'call-button', 'aria-expanded': 'false' });
    const show = (on) => {
      btn.setAttribute('aria-expanded', String(on));
      btn.textContent = `${isFunc ? '関数 ' : ''}${name}${where} の中身を${on ? '閉じる' : '見る'}`;
      body.hidden = !on;
      if (on && !body.firstChild) body.append(...[memoEl(func ? func.memo : model.header), flowEl(target.blocks, model, [...trail, target])].filter(Boolean));
    };
    btn.addEventListener('click', () => {
      const on = body.hidden;
      if (on) opened.add(key); else opened.delete(key);
      show(on);
    });
    show(opened.has(key));
    return h('div', { class: 'call' }, call.pick ? null : passesEl(call, target.params || []), btn, body);
  }

  /** @param {FlowBlock[]} blocks @param {FlowFile} model @param {(FlowFile | FlowFunc)[]} trail */
  function flowEl(blocks, model, trail) {
    if (!blocks.length) return h('p', { class: 'skip', text: '何もしない' });
    return h('div', { class: 'flow' }, blocks.map((b) => blockEl(b, model, trail)));
  }

  const ENDS = { exit: 'ここで終わる', return: '呼んだ所へ戻る', break: '繰り返しを抜ける', continue: '次の回へ', leave: 'この部分だけを終える' };

  /** @param {FlowBlock} b @param {FlowFile} model @param {(FlowFile | FlowFunc)[]} trail */
  function blockEl(b, model, trail) {
    const backTag = b.back ? h('span', { class: 'tag', text: '裏で動かす（終わるのを待たない）' }) : null;
    const io = b.io && b.io.length ? h('p', { class: 'io', html: rich(`全体の${b.io.join('。')}`) }) : null;
    const side = memoEl(b.side);
    const memo = memoEl(b.memo);
    switch (b.kind) {
      case 'note': return h('div', { class: 'node' }, memo);
      case 'do': {
        const calls = b.calls.map((c) => callEl(c, trail)).filter(Boolean);
        const src = model.text.slice(b.start, b.end).trim();
        const short = src.split('\n').slice(0, 3).join('\n');
        const code = h('code', { class: 'code', html: `${markSubs(short)}${short === src ? '' : '\n…'}` });
        codeSpots.set(code, { el: code, base: model.text.indexOf(src, b.start), now: model.now });
        const box = h('div', { class: `box${levelOf(b) === 'change' ? ' change' : ''}${b.jump ? ' ends' : ''}` },
          memo,
          h('div', { class: 'say' }, stepsEl(b.steps), badgeOf(b), b.jump ? h('span', { class: 'tag end', text: ENDS[b.jump] }) : null, b.past ? h('span', { class: 'tag end', text: '手前で抜けるので、動かない' }) : null, backTag),
          side,
          h('div', { class: 'code-row' }, code, detailButton(model, b)),
          alertEls(b), calls);
        return h('div', { class: 'node' }, link(box, model, b));
      }
      case 'list': return h('div', { class: 'node' }, h('div', { class: 'box list' }, memo, h('ul', {}, b.items.map((x) => {
        const li = h('li', {}, h('div', { class: 'item-row' }, h('div', { class: 'say' }, stepsEl(x.steps), badgeOf(x)), detailButton(model, x)), memoEl(x.side), x.calls.map((c) => callEl(c, trail)).filter(Boolean));
        return link(li, model, x);
      }))));
      case 'def': return h('div', { class: 'node' }, link(h('div', { class: 'box def' }, h('span', { text: '関数を用意する（呼ばれるまで動かない）' }), h('span', { class: 'chips' }, b.names.map((n) => h('button', { type: 'button', class: 'chip', text: n, onclick: () => jumpToFunc(model, n) }))), alertEls(b)), model, b));
      case 'chain': return h('div', { class: 'node chain' }, memo, b.parts.map(({ when, whole, all, block }) => (when
        ? h('div', { class: 'when' }, h('span', { class: `pill ${when}`, text: `${whole ? 'ここまでの結果が' : all ? 'ここまでのすべてが' : ''}${when === 'ok' ? '成功' : '失敗'}${whole ? 'の' : 'した'}とき` }), blockEl(block, model, trail))
        : blockEl(block, model, trail))), side, backTag);
      case 'pipe': return h('div', { class: 'node chain' }, memo, b.parts.map((x, k) => (k ? h('div', { class: 'when' }, h('span', { class: 'pill', text: '出力を渡す' }), blockEl(x, model, trail)) : blockEl(x, model, trail))), side, backTag);
      case 'group': return h('div', { class: 'node' }, link(h('div', { class: 'area' }, memo, h('p', { class: 'area-head', html: rich(b.text || (b.sub ? '別のシェルで動かす（中で場所や変数を変えても、外には影響しない）' : 'まとめて実行する')) }), flowEl(b.body, model, trail), io, side, backTag), model, b));
      case 'loop': return h('div', { class: 'node' }, link(h('div', { class: 'area loop' }, memo,
        h('div', { class: 'loop-head' }, h('span', { class: 'mark', 'aria-hidden': 'true', text: '↻' }), h('span', { html: rich(b.text) })),
        b.from && b.from.length ? h('ul', { class: 'passes' }, b.from.map((x) => h('li', { html: rich(x) }))) : null,
        insideEl(b),
        b.test.length ? h('div', { class: 'test' }, flowEl(b.test, model, trail)) : null,
        alertEls(b),
        flowEl(b.body, model, trail),
        h('p', { class: 'loop-foot', text: b.endless ? '↑ 先頭に戻る（止めるまで続く）' : '↑ 先頭に戻って、繰り返す' }), io, side, backTag), model, b));
      case 'if': {
        const ask = h('div', { class: 'ask' }, memo,
          h('div', { class: 'ask-head' }, h('span', { class: 'mark', 'aria-hidden': 'true', text: '?' }), h('span', { html: rich(b.question) }), b.test.length ? null : badgeOf(b)),
          insideEl(b),
          b.test.length ? h('div', { class: 'test' }, flowEl(b.test, model, trail)) : null, alertEls(b), side);
        const branch = (x) => h('div', { class: `branch${x.label === 'いいえ' || x.other ? ' no' : ''}${x.blocks.length || (x.test && x.test.length) ? '' : ' idle'}` },
          h('div', { class: 'branch-head' }, h('span', { class: 'pill', html: rich(x.label || x.text) })),
          insideEl(x),
          x.test && x.test.length ? h('div', { class: 'test' }, flowEl(x.test, model, trail)) : null,
          x.blocks.length ? flowEl(x.blocks, model, trail) : h('p', { class: 'skip', text: '何もしないで次へ' }),
          x.fall ? h('p', { class: 'skip', text: x.fall === 'next' ? '続けて、すぐ下の場合の中身も実行する' : '続けて、残りの場合も調べる' }) : null);
        return h('div', { class: 'node' }, link(h('div', { class: 'fork' }, ask, window.Dom.branches(b.branches.map(branch), `n${Math.min(b.branches.length, 3)}`),
          b.also ? h('p', { class: 'hint', text: '「はい」の側が失敗したときは、「いいえ」の側も動きます' }) : null, io, backTag), model, b));
      }
      default: return h('div', { class: 'node' });
    }
  }

  // ---- 関係の図 ----

  const MODES = { source: ['読み込む', '呼ぶ側と同じシェルで動かすので、変数や関数がそのまま使える'], run: ['動かす', '別に動かすので、export していない変数は伝わらない'] };

  /** @param {FlowTree[]} nodes */
  function treeEl(nodes) {
    return h('ul', {}, nodes.map((n) => {
      const m = n.link && MODES[n.link.mode];
      const file = project.files[n.file];
      const box = file
        ? h('button', { type: 'button', class: 'script-node', 'aria-pressed': String(n.file === active), onclick: () => select(n.file) },
          h('b', { text: file.name }), h('small', { text: n.loop ? '上のスクリプトに戻る' : n.again ? '上と同じ' : `${file.text.replace(/\n$/, '').split('\n').length} 行${file.funcs.length ? `、関数 ${file.funcs.length} 個` : ''}` }))
        : /\$|`/.test(n.missing) ? h('span', { class: 'script-node missing' }, h('b', { text: n.missing }), h('small', { text: '名前が変数で決まる' }))
          : h('button', { type: 'button', class: 'script-node missing', onclick: () => addMissing(n.missing) }, h('b', { text: n.missing }), h('small', { text: '押して中身を貼り付ける' }));
      return h('li', { class: n.link ? n.link.mode : '' }, h('div', { class: 'link-row' }, m ? h('span', { class: 'link-name', title: m[1], text: `${m[0]}${n.link.calls.length > 1 ? `（${n.link.calls.length} か所）` : ''}` }) : null, box), n.kids.length ? treeEl(n.kids) : null);
    }));
  }
  function renderMap() {
    const box = $('script-map');
    const on = project.links.length > 0 || files.filter((f) => f.text.trim()).length > 1;
    $('script-map-card').hidden = !on;
    if (!on) return;
    const modes = new Set(project.links.map((l) => l.mode));
    box.replaceChildren(treeEl(Flow.treeOf(project)));
    $('script-map-note').replaceChildren(...[...modes].map((m) => h('div', { class: `legend ${m}` }, h('i'), h('span', {}, h('b', { text: MODES[m][0] }), `: ${MODES[m][1]}`))));
  }

  function addMissing(name) {
    const empty = files.findIndex((f) => !f.text.trim());
    if (empty >= 0) { files[empty].name = name; files[empty].named = true; active = empty; } else add({ name });
    changed(true);
    files[active].input.focus();
    $('script-input').scrollIntoView({ block: 'nearest' });
    toast(`${name} の中身を貼り付けてください`);
  }

  // ---- まとめ ----

  function jumpButton(model, block, within, html) {
    return h('li', {}, h('button', { type: 'button', class: 'jump-row', onclick: () => jump(model, block, within) }, h('span', { class: 'line-no', text: `${Flow.lineAt(model, block.start)} 行目` }), h('span', { html })));
  }
  function jump(model, block, within) {
    if (within) showFunc(model, within);
    choose(model, block);
    const el = blockEls.get(block);
    if (el) el.scrollIntoView({ block: 'center' });
  }
  function showFunc(model, name) {
    const func = model.funcs.filter((f) => f.name === name).pop();
    const el = func && funcEls.get(func);
    if (!el) return null;
    el.open = true;
    el.fill();
    return el;
  }
  function jumpToFunc(model, name) {
    const el = showFunc(model, name);
    if (el) el.scrollIntoView({ block: 'start' });
  }

  function listBox(title, items, cls, few = 5) {
    if (!items.length) return null;
    return h('details', { class: `facts ${cls || ''}`, open: items.length <= few }, h('summary', { text: `${title}（${items.length} か所）` }), h('ul', {}, items));
  }

  /** @param {FlowFile} model */
  function renderSummary(model) {
    const found = project.level({ type: 'script', to: model.index });
    const changes = Flow.changesOf(model, project);
    const alerts = [];
    const from = (blocks, within) => Flow.eachBlock(blocks, (b) => { if (b.kind !== 'list') for (const w of b.warnings || []) alerts.push({ w, b, within }); });
    from(model.blocks, '');
    for (const f of model.funcs) from(f.blocks, f.name);
    alerts.sort((a, b) => a.w.start - b.w.start);
    const doubted = found && window.RiskRules.doubt({ level: found, what: [] }, alerts.map((x) => x.w));
    const level = doubted && doubted.level;
    const kinds = ['danger', 'caution', 'pitfall'];
    const facts = [
      model.vars.outside.length && ['この中で決めていない変数', `${model.vars.outside.map((v) => `\u0001$${v.name}\u0002`).join('、')}（動かす前に決めておくか、環境変数で渡す）`],
    ].filter(Boolean);
    $('script-summary').replaceChildren(...[
      h('div', { class: 'card-head' }, h('h2', { text: model.name }), level ? effectBadge(level, true) : null, model.shell ? h('span', { class: 'hint', text: /^#!/.test(model.text) ? `${model.shell} で動かす` : 'zsh の書き方として読みました' }) : null),
      model.header.length ? memoEl(model.header) : null,
      files[model.index].crlf ? h('div', { class: 'alert caution' }, h('span', { class: 'alert-label', text: '注意' }), h('div', { html: rich('改行が Windows の形（CRLF）のファイルでした。このままだと Linux で動かないことが多いので、\u0001dos2unix\u0002 などで直してください') })) : null,
      paramsEl(model.params),
      facts.length ? h('dl', {}, facts.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { html: rich(v) })])) : null,
      ...kinds.map((k) => { const l = alerts.filter((x) => x.w.level === k); return listBox({ danger: '危険な操作', caution: '注意する所', pitfall: '書き方の注意' }[k], l.map(({ w, b, within }) => jumpButton(model, b, within, rich(w.text))), k, 3); }),
      listBox('変更が起きる所', changes.map((c) => jumpButton(model, c.block, c.within, rich(c.what.join('。')))), 'change'),
    ].filter(Boolean));
  }

  // 受け取る引数と、その使われ方
  /** @param {FlowParam[]} params */
  function paramsEl(params) {
    const list = params.filter((p) => p.name !== '#');
    if (!list.length) return null;
    return h('div', { class: 'params' }, h('p', { class: 'params-head', text: `受け取る引数${list.some((p) => p.shifts) ? '（shift で前にずらしながら使う）' : ''}` }),
      h('dl', {}, list.flatMap((p) => [h('dt', { html: rich(`${Flow.paramName(p.name)} \u0001$${p.name}\u0002`) }), h('dd', { html: rich(Flow.paramUse(p)) })])));
  }
  // 呼ぶときに渡した値の行き先
  /** @param {ScriptCall} call @param {FlowParam[]} params */
  function passesEl(call, params) {
    if (!call.args.length) return null;
    return h('ul', { class: 'passes' }, Flow.passes(call.args, params).map((x) => h('li', { html: rich(`\u0001${x.value}\u0002 ${passText(x)}`) })));
  }
  /** @param {{ param: any, why: string, split?: boolean, after?: string }} x */
  function passText({ param, why, split, after }) {
    if (split) return `${passText({ param, why, split: false })}（引用符で囲んでいないので、中に空白があると、分かれて後ろにずれる）`;
    if (after) return `${passText({ param, why })}（前の \u0001${after}\u0002 に引用符がないので、それが空だったり、中に空白があったりすると、ずれる）`;
    if (why) return why === 'unused' ? 'は、中では使われていない' : 'が何番目の引数になるかは、動かすときに決まる';
    if (param.into.length) return `は、中の変数 ${param.into.map((v) => `\u0001${v}\u0002`).join('、')} に入る`;
    return `は、中では \u0001$${param.name}\u0002（${/^\d/.test(param.name) ? `${param.name} 番目の引数` : '受け取った引数の全部'}）になる。使い道: ${Flow.paramUse(param)}`;
  }

  /** @param {FlowFile} model @param {FlowFunc} f */
  function funcEl(model, f) {
    const callers = project.files.flatMap((m) => m.calls.filter((c) => c.type === 'func' && c.name === f.name && c.to === model.index && Flow.funcsOf(project, c).includes(f)));
    const level = Flow.funcLevel(project, f);
    const el = h('details', { class: 'func' }, h('summary', {}, h('b', { text: `関数 ${f.name}` }), level === 'change' || level === 'maybe' ? effectBadge(level) : null,
      h('small', { text: callers.length ? `${callers.length} か所から呼んでいる` : project.files.length > 1 ? '貼り付けたスクリプトの中では呼ばれていない' : 'この中では呼ばれていない' })), memoEl(f.memo), paramsEl(f.params));
    el.fill = () => { if (!el.querySelector('.flow, .skip')) { counts = new Map(); el.append(flowEl(f.blocks, model, [f])); } };
    el.addEventListener('toggle', () => { if (el.open) { openFuncs.add(f.name); el.fill(); } else openFuncs.delete(f.name); });
    if (openFuncs.has(f.name)) { el.open = true; el.fill(); }
    funcEls.set(f, el);
    return el;
  }
  const openFuncs = new Set();

  function render() {
    const model = project.files[active];
    blockEls = new Map();
    funcEls = new Map();
    counts = new Map();
    const empty = !model || !model.text.trim();
    $('script-empty').hidden = !empty;
    $('script-result').hidden = empty;
    renderMap();
    renderError(model);
    if (empty) return;
    renderSummary(model);
    $('script-flow').replaceChildren(h('div', { class: 'flow-start', text: 'はじまり' }), flowEl(model.blocks, model, [model]), h('div', { class: 'flow-end', text: 'おわり' }));
    $('script-funcs').replaceChildren(...(model.funcs.length ? [h('h3', { text: '関数' }), ...model.funcs.map((f) => funcEl(model, f))] : []));
  }

  /** @param {FlowFile | undefined} model */
  function renderError(model) {
    const el = $('script-error');
    const list = model ? model.now.errors : [];
    if (model && window.CommandExplain.looksCron(model.text)) {
      el.hidden = false;
      el.textContent = 'これは cron の設定に書く行で、スクリプトではありません。「cron」のタブに貼り付けると、いつ動くかを説明します';
      return;
    }
    const e = list.find((x) => !x.incomplete) || list[0];
    el.hidden = !e;
    if (e) el.innerHTML = `${e.start === undefined ? '' : `${Flow.lineAt(model, e.start)} 行目: `}${rich(e.message)}`;
  }

  // ---------- ファイルと例 ----------

  async function readText(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (_) { return new TextDecoder('shift_jis').decode(buf); }
  }
  async function loadFiles(list) {
    const skipped = [];
    let count = 0;
    for (const file of list) {
      const text = file.size > MAX_SIZE ? null : await readText(file);
      if (text === null || text.includes('\0')) { skipped.push(file.name); continue; }
      const crlf = /\r\n/.test(text);
      const data = { name: file.name, text: text.replace(/\r\n?/g, '\n').replace(/^\ufeff/, ''), crlf };
      // 同じ名前のものがあれば、読み込んだほうに替える。まだ何も書いていない欄は使い回す
      const at = files.findIndex((f) => f.name === data.name);
      const k = at >= 0 ? at : files.findIndex((f) => !f.text.trim());
      if (k >= 0) { files[k] = editorFor({ ...data, named: true }); active = k; } else add(data);
      count++;
    }
    if (count) changed(true);
    if (skipped.length) toast(`${skipped.join('、')} は大きすぎるか、文字のファイルではないので、読み込みませんでした`);
    else if (count) toast(count > 1 ? `${count} 本を読み込みました` : `${files[active].name} を読み込みました`);
  }

  function replaceAll(list, k = 0) {
    files = [];
    for (const f of list) add(f);
    active = k;
    opened = new Set();
    openFuncs.clear();
    changed(true);
  }
  function useExample(e) {
    const before = files;
    const at = active;
    replaceAll(e.files);
    if (before.some((f) => f.text.trim())) toast(`例「${e.name}」に替えました`, () => { files = before; active = at; changed(true); });
  }

  // マウスを乗せた所の種類。説明の文の中の短いコードは、同じ文字を、見ているスクリプト、ほかのスクリプトの順に探して調べる
  /** @param {Element} t */
  function kindSpot(t) {
    const file = files[active];
    const model = project.files[active];
    if (!model) return null;
    if (t === file.input) return model.now.src === file.text ? { el: file.view, base: 0, now: model.now } : null;
    const code = $('script-result').contains(t) ? t.closest('code') : null;
    if (!code) return null;
    if (codeSpots.has(code)) return codeSpots.get(code);
    const kind = window.CommandKinds.kindOf([model.now], code.textContent) || window.CommandKinds.kindOf(project.files.map((m) => m.now), code.textContent);
    return kind ? { el: code, kind } : null;
  }

  function setup() {
    window.KindApp.watch($('tab-script'), kindSpot);
    $('script-name').addEventListener('input', (e) => {
      const v = e.target.value.trim();
      if (!v) return;
      files[active].name = v;
      files[active].named = true;
      changed();
    });
    $('script-name').addEventListener('blur', () => { $('script-name').value = files[active].name; });
    $('script-remove').addEventListener('click', () => remove(active));
    $('script-open').addEventListener('click', () => $('script-file').click());
    $('script-file').addEventListener('change', async (e) => { const list = [...e.target.files]; e.target.value = ''; await loadFiles(list); });
    $('script-copy').addEventListener('click', () => { if (files[active].text.trim()) copy(files[active].text, 'コピーしました'); else toast('スクリプトがありません'); });
    $('script-clear').addEventListener('click', () => {
      if (!files.some((f) => f.text.trim())) return;
      const before = files;
      const at = active;
      replaceAll([{}]);
      toast('すべて消しました', () => { files = before; active = at; changed(true); });
    });
    for (const id of ['script-examples', 'script-examples-empty']) $(id).append(...EXAMPLES.map((e) => h('button', { type: 'button', class: 'chip', text: e.name, onclick: () => useExample(e) })));
    setWrap(wrap);
    $('script-wrap').addEventListener('change', (e) => {
      setWrap(/** @type {HTMLInputElement} */ (e.target).checked);
      try { if (wrap) localStorage.removeItem(WRAP); else localStorage.setItem(WRAP, 'off'); } catch (_) { /* 保存できなくても、開いている間は切り替わる */ }
    });
    completer = window.CompleteApp.start({
      area: $('script-editors'), input: () => files[active].input, host: $('script-area'), button: $('script-complete'), id: 'script-complete-box', script: true, place: placeList,
      find: (src, at) => window.CommandComplete.complete(src, at, { script: true, zsh: Flow.zshName(files[active]) }),
    });
    const drop = $('tab-script');
    drop.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); drop.classList.add('dropping'); } });
    drop.addEventListener('dragleave', (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('dropping'); });
    drop.addEventListener('drop', (e) => { drop.classList.remove('dropping'); if (e.dataTransfer.files.length) { e.preventDefault(); loadFiles([...e.dataTransfer.files]); } });
    if (window.ResizeObserver) {
      let width = 0;
      new ResizeObserver(() => { const w = $('script-editors').clientWidth; if (w !== width) { width = w; if (w && files[active]) autosize(files[active]); } }).observe($('script-editors'));
    }
  }

  // options.openCommand(文字) は、「コマンド」のタブでその文字を開く
  function start(options) {
    openCommand = options.openCommand;
    setup();
    const saved = kept();
    for (const f of saved ? saved.files : [{}]) add(f);
    if (saved) files.forEach((f, k) => { f.named = Boolean(saved.files[k].named); });
    active = saved && files[saved.active] ? saved.active : 0;
    refresh();
  }
  // タブを開いたとき。隠れている間は高さを測れないので、ここで合わせる
  function shown() { if (files[active]) autosize(files[active]); }
  // ほかのタブから、中身を渡して開く
  function open(text) {
    const k = files.findIndex((f) => !f.text.trim());
    if (k >= 0) { files[k] = editorFor({ name: files[k].name, named: files[k].named, text }); active = k; guessName(files[k]); } else { add({ text }); guessName(files[active]); }
    changed(true);
  }

  window.ScriptApp = { start, shown, open };
})();
