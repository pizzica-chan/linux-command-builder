/* エイリアスを登録する画面。登録したものの読み書きは aliases.js、説明での置き換えは explain.js がする */
(function () {
  'use strict';

  /** @type {(id: string) => any} */
  const $ = (id) => document.getElementById(id);
  const { esc, rich, h, isTouch, toast, copy } = window.Dom;
  const A = window.CommandAliases;
  const { explain } = window.CommandExplain;

  /** @type {Map<string, string>} */
  let aliases = A.load();
  let changed = () => {};

  function store(next, message, undo) {
    aliases = next;
    const kept = A.save(aliases);
    fill();
    changed();
    if (kept) toast(message, undo);
    else toast('このブラウザには保存できないので、ページを閉じるまでの間だけ使えます');
  }

  // 一覧に出す、中身の説明
  function textOf(name, text) {
    const steps = explain(text).steps;
    const first = steps.length ? steps[0].text : '';
    const inner = steps.length && steps[0].kids.length ? `（${steps[0].kids[0].text}）` : '';
    return `${first}${inner}${steps.length > 1 ? ' など' : ''}`;
  }

  function fill() {
    const list = [...aliases];
    $('aliases-count').textContent = list.length ? `登録したエイリアス（${list.length}）` : '登録したエイリアス';
    $('aliases-copy').hidden = !list.length;
    $('aliases-list').replaceChildren(...(list.length ? list.map(([name, text]) => h('div', { class: 'alias-item' },
      h('div', { class: 'alias-text' },
        h('p', { class: 'alias-code', html: `<code>${esc(name)}</code> <span class="alias-to">→</span> <code>${esc(text.trim())}</code>` }),
        h('p', { class: 'hint', html: rich(textOf(name, text)) })),
      h('div', { class: 'alias-tools' },
        h('button', { type: 'button', class: 'head-button', text: '直す', 'aria-label': `${name} を直す`, onclick: () => edit(name) }),
        h('button', { type: 'button', class: 'head-button', text: '消す', 'aria-label': `${name} を消す`, onclick: () => remove(name) }))))
      : [h('p', { class: 'hint', text: 'まだありません。' })]));
  }

  // 直しているエイリアスの、もとの名前。新しく登録するときは null
  let editing = null;
  function setForm(name, text, from) {
    editing = from;
    $('alias-name').value = name;
    $('alias-body').value = text;
    $('alias-save').textContent = from === null ? '登録する' : '直した内容で登録する';
    $('alias-cancel').hidden = from === null;
    showProblem('');
  }
  function edit(name) {
    setForm(name, aliases.get(name) || '', name);
    $('aliases-form').scrollIntoView({ block: 'nearest' });
    $('alias-body').focus();
  }
  function showProblem(text) {
    $('alias-error').hidden = !text;
    $('alias-error').textContent = text;
  }

  function remove(name) {
    const before = new Map(aliases);
    const next = new Map(aliases);
    next.delete(name);
    if (editing === name) setForm('', '', null);
    store(next, `「${name}」を消しました`, () => store(before, `「${name}」を戻しました`));
  }

  function submit() {
    // 名前の欄に、alias ll='ls -l' をまるごと貼り付けたとき
    const whole = /^\s*alias\s/.test($('alias-name').value) ? A.read($('alias-name').value) : [];
    if (whole.length) { addAll(whole); setForm('', '', null); return; }
    const name = $('alias-name').value.trim();
    // 終わりの空白は、次の語も置き換える印なので残す
    const text = $('alias-body').value.replace(/^\s+/, '');
    const wrong = A.problem(name, text);
    showProblem(wrong);
    if (wrong) return;
    const known = aliases.has(name) && editing !== name;
    // 直したときは、一覧の中の場所を変えない
    const next = editing === null || known ? new Map(aliases).set(name, text) : new Map([...aliases].map(([n, t]) => (n === editing ? [name, text] : [n, t])));
    if (editing !== null && known) next.delete(editing);
    setForm('', '', null);
    store(next, known ? `「${name}」の中身を置き換えました` : `「${name}」を登録しました`);
    if (!isTouch()) $('alias-name').focus();
  }

  /** @param {{ name: string, text: string }[]} list */
  function addAll(list) {
    const good = list.filter((x) => !A.problem(x.name, x.text));
    if (!good.length) { toast('登録できる alias の行がありません。alias 名前=\'コマンド\' の形で書いてください'); return false; }
    const before = new Map(aliases);
    const next = new Map(aliases);
    for (const x of good) next.set(x.name, x.text);
    const skipped = list.length - good.length;
    store(next, `${good.length} 個を登録しました${skipped ? `（${skipped} 個は、書き方に誤りがあるので登録していません）` : ''}`, () => store(before, '登録する前に戻しました'));
    return true;
  }

  /** @param {string} [name] はじめから入れておく名前 */
  function open(name) {
    if (name !== undefined && aliases.has(name)) edit(name);
    else setForm(name || '', '', null);
    fill();
    const el = $('aliases');
    if (el.showModal) el.showModal(); else el.setAttribute('open', '');
    if (name !== undefined) $('alias-body').focus();
    // スマートフォンでは、キーボードが出て一覧が隠れるので、入力欄を自動では選ばない
    else (isTouch() ? $('aliases-close') : $('alias-name')).focus();
  }
  function close() {
    const el = $('aliases');
    if (el.close) el.close(); else el.removeAttribute('open');
  }
  // 閉じたあとも、「元に戻す」を押せるようにする
  $('aliases').addEventListener('close', () => { const area = $('toast-area'); if ($('aliases').contains(area)) document.body.append(area); });

  function start({ onChange }) {
    changed = onChange;
    $('aliases-open').addEventListener('click', () => open());
    $('aliases-close').addEventListener('click', close);
    $('aliases').addEventListener('click', (e) => { if (e.target === $('aliases')) close(); });
    $('aliases-form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    $('alias-cancel').addEventListener('click', () => setForm('', '', null));
    $('aliases-paste-add').addEventListener('click', () => { if (addAll(A.read($('aliases-paste').value))) $('aliases-paste').value = ''; });
    $('aliases-copy').addEventListener('click', () => copy(A.lines(aliases), 'alias の行をコピーしました'));
    // 別のタブで登録したものを、このタブにも出す
    window.addEventListener('storage', (e) => { if (e.key === A.KEY) { aliases = A.load(); fill(); changed(); } });
  }

  window.AliasApp = { start, open, addAll, get: () => aliases };
})();
