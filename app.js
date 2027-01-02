/* 画面の動き。コマンドの解析は explain.js、書き換えは builder.js がする */
(function () {
  'use strict';

  // 前の版の index.html と組み合わさったときは動かさない。そのときは index.html の最後の所が読み込み直す
  const PAGE = '11';
  if (document.documentElement.dataset.page !== PAGE) return;

  /** @type {(id: string) => any} */
  const $ = (id) => document.getElementById(id);
  const { explain, looksCron } = window.CommandExplain;
  const { COMMANDS, CATEGORIES, descOf, sumOf } = window.CommandDict;
  const B = window.CommandBuilder;
  const EXAMPLES = window.CommandExamples;
  const { esc, rich, h, isTouch, toast, copy, EFFECTS, effectBadge, usageBadge, tokenKinds, badMarks, setSubs, subMarks, paintText, stepList, rowList, alertEls } = window.Dom;

  const inputEl = $('command');
  const viewEl = $('command-view');
  const board = $('board');
  const buildEl = $('build');

  /** @type {(name: string) => NodeListOf<HTMLInputElement>} */
  const radios = (name) => document.querySelectorAll(`input[name="${name}"]`);

  let now = explain(''); // 今のコマンドを解析したもの
  let cronLine = false; // 入力が、シェルに打つコマンドではなく、cron の設定に書く行のとき
  let current = null; // 組み立てる欄で選んでいるコマンド（now.forms の 1 つ）
  let picker = null; // コマンドを選ぶ欄を開いているとき { mode, query, cat }
  let hover = null; // 説明の項目に対応する範囲

  // ---------- 元に戻す ----------

  // 組み立てる欄からの書き換えは入力欄を選ばずに行う（選ぶと、スマートフォンでキーボードが出る）。
  // その書き換えはブラウザの「元に戻す」では戻せないので、手で打った分も含めて、ここで覚えておく
  const past = { list: [{ text: '', at: 0 }], i: 0, kind: '', time: 0 };
  const GROUP_MS = 800;
  const MAX_PAST = 300;

  function remember(text, at, kind) {
    if (past.list[past.i].text === text) return;
    const t = Date.now();
    // 続けて打った文字は 1 回で戻せるようにまとめる
    const join = kind && kind === past.kind && t - past.time < GROUP_MS && past.i > 0 && past.i === past.list.length - 1;
    past.list.length = past.i + 1;
    if (join) past.list[past.i] = { text, at };
    else past.list.push({ text, at });
    if (past.list.length > MAX_PAST) past.list.shift();
    past.i = past.list.length - 1;
    past.kind = kind;
    past.time = t;
    showPast();
  }
  function showPast() {
    $('undo').disabled = past.i === 0;
    $('redo').disabled = past.i === past.list.length - 1;
  }
  function travel(step) {
    const to = past.list[past.i + step];
    if (!to) return;
    past.i += step;
    past.kind = '';
    write(to.text, to.at);
    showPast();
    picker = null;
    update();
    selectAt(to.at);
    renderBuild();
  }

  function write(text, at) {
    inputEl.value = text;
    if (at !== undefined) inputEl.setSelectionRange(at, at);
  }

  // ---------- 入力欄の色分け ----------

  function renderView() {
    const src = inputEl.value;
    const n = src.length;
    const kind = tokenKinds(now, n);
    const bad = badMarks(now.errors, n);
    const sub = subMarks(now.subs, n);
    const name = current && current.info.nameWord && now.commands.length > 1 ? current.info.nameWord : null;
    const keyAt = (i) => [
      kind[i] && `tok-${kind[i]}`,
      sub[i],
      hover && i >= hover[0] && i < hover[1] && 'hl',
      name && i >= name.start && i < name.end && 'sel',
      bad[i] && 'err',
    ].filter(Boolean).join(' ');
    viewEl.innerHTML = paintText(src, keyAt);
  }

  function setHover(range) {
    hover = range;
    renderView();
  }

  function autosize() {
    const y = window.scrollY;
    inputEl.style.height = 'auto';
    inputEl.style.height = `${inputEl.scrollHeight + inputEl.offsetHeight - inputEl.clientHeight}px`;
    // 高さを測るあいだにページが短くなり、下のほうを見ていると表示が上に動くことがあるので戻す
    if (window.scrollY !== y) window.scrollTo(window.scrollX, y);
  }

  // コマンドの欄が画面の高さの半分を超えたら、画面の上に固定しない（固定すると、下の欄がほとんど見えなくなる）
  const MAX_DOCK_RATIO = 0.5;
  function fitDock() {
    /** @type {HTMLElement} */
    const dock = document.querySelector('.command-dock');
    const tall = dock.offsetHeight > document.documentElement.clientHeight * MAX_DOCK_RATIO;
    dock.classList.toggle('tall', tall);
    // 横に並べた「意味」の欄も、組み立てる欄をスクロールしている間は、コマンドの欄のすぐ下に残す
    board.style.setProperty('--dock', tall ? '0px' : `${dock.offsetHeight}px`);
  }

  // ---------- 意味 ----------

  // 上の入力欄の対応する部分に、色を付けられるようにする
  function linked(el, start, end) {
    el.dataset.start = start;
    el.dataset.end = end;
    el.tabIndex = 0;
    el.addEventListener('mouseenter', () => { if (!isTouch()) setHover([start, end]); });
    el.addEventListener('mouseleave', () => { if (!isTouch()) setHover(null); });
    el.addEventListener('focus', () => setHover([start, end]));
    el.addEventListener('blur', () => setHover(null));
    return el;
  }

  // ---- 変更が起きるか ----

  function renderEffect() {
    const r = window.RiskRules.doubt(window.CommandEffect.summary(now.commands, now.asts), now.warnings);
    const box = $('effect');
    const badge = $('effect-badge');
    box.hidden = !r;
    badge.hidden = !r;
    if (!r) return;
    const [name, text] = EFFECTS[r.level];
    badge.className = `badge ${r.level}`;
    badge.textContent = name;
    const list = [...r.what, ...(r.also || []).map((w) => `場合による: ${w}`)];
    // コマンドが 1 つで、変わることが「ひとことで」に書いてあるときは、同じ文を 2 回出さない
    if (r.level === 'change' && list.length === 1 && now.steps.length === 1 && !now.steps[0].kids.length && now.steps[0].text.startsWith(list[0])) {
      box.replaceChildren(effectBadge(r.level), h('span', { text: '実行すると、下の「ひとことで」に書いた変更が起きることがあります。' }));
      return;
    }
    box.replaceChildren(...[effectBadge(r.level), h('span', { text }), ...(list.length ? [h('ul', {}, list.map((w) => h('li', { html: rich(w) })))] : [])].filter((x) => x !== null));
  }

  // 「ひとことで」の 1 つの項目に付ける印。コマンドが 1 つだけのときは、上の表示と同じなので付けない
  function stepBadge(s) {
    if (s.detached || now.commands.length < 2) return null;
    const c = now.commands.find((x) => !x.detached && x.node.start === s.start && x.node.end === s.end);
    // エイリアスは、置き換えた中身のコマンドで決まる
    const inside = (x) => { for (let p = x; p; p = p.parent) if (p === c) return true; return false; };
    const r = c && (c.info.alias ? window.CommandEffect.summary(now.commands.filter(inside), []) : window.CommandEffect.ofCommand(c));
    return r ? effectBadge(r.level) : null;
  }

  function renderAlerts() {
    const box = $('alerts');
    box.textContent = '';
    // 出ている印だけ、意味を書く
    const MEANS = { danger: '「危険」は、消えたものを戻せないなど、取り返しがつかない操作です', caution: '「注意」は、影響を確かめてから動かしてほしい操作です', pitfall: '「書き方」は、思ったとおりに動かないかもしれない書き方です' };
    const means = Object.entries(MEANS).filter(([k]) => now.warnings.some((w) => w.level === k)).map(([, t]) => t);
    const fix = (/** @type {Warning} */ w) => (w.fix === 'wide' || w.fix === 'hidden' ? h('div', {}, h('button', {
      type: 'button',
      text: w.fix === 'wide' ? '半角に直す' : '見えない文字を消す',
      onclick: () => { commit({ text: window.CommandDanger.fixWide(inputEl.value) }); toast(w.fix === 'wide' ? '全角の記号と空白を半角に直しました' : '見えない文字を取り除きました'); },
    })) : null);
    box.append(...alertEls(now.warnings, (el, start, end) => {
      el.addEventListener('mouseenter', () => { if (!isTouch()) setHover([start, end]); });
      el.addEventListener('mouseleave', () => { if (!isTouch()) setHover(null); });
    }, fix));
    if (means.length) box.append(h('p', { class: 'hint', text: `${means.join('。')}。` }));
    const badge = $('alert-badge');
    const danger = now.warnings.filter((w) => w.level === 'danger').length;
    badge.hidden = !now.warnings.length;
    badge.classList.toggle('danger', danger > 0);
    badge.textContent = danger ? `危険な操作 ${danger} 件` : `注意 ${now.warnings.length} 件`;
  }

  function renderMeaning() {
    const empty = !inputEl.value.trim();
    $('meaning-empty').hidden = !empty;
    $('meaning-cron').hidden = !cronLine;
    $('meaning-body').hidden = empty || cronLine;
    renderEffect();
    renderAlerts();
    $('zsh-note').hidden = !(now.zsh && now.zshOnly);
    $('summary').replaceChildren(stepList(now.steps, linked, stepBadge));
    $('tree').replaceChildren(rowList(now.rows, linked));
  }

  function renderError() {
    const list = now.errors;
    const el = $('error');
    // 書いている途中の誤りより、書き直しの要る誤りを先に見せる
    const e = list.find((x) => !x.incomplete) || list[0];
    el.hidden = !e;
    el.classList.toggle('soft', Boolean(e && e.incomplete));
    el.innerHTML = e ? rich(e.message) : '';
  }

  // 入力欄のカーソルの位置にある項目に、印を付ける
  function markCurrentRow() {
    const at = document.activeElement === inputEl ? inputEl.selectionStart : -1;
    let best = null;
    for (const el of $('tree').querySelectorAll('.row')) {
      el.classList.remove('current');
      const s = Number(el.dataset.start);
      if (at >= s && at <= Number(el.dataset.end) && el.dataset.start !== undefined && at > -1) best = el;
    }
    if (best) best.classList.add('current');
  }

  // ---------- 書き換え ----------

  // 解析する。思わぬ誤りが起きたときも、画面が前の説明のまま止まらないようにする
  /** @param {string} text */
  function read(text) {
    try {
      if (cronLine) return { ...explain(''), src: text, errors: [{ message: 'これは cron の設定に書く行で、コマンドではありません。シェルに打っても動きません', start: 0, end: text.length, incomplete: false }] };
      return explain(text, { aliases: window.AliasApp.get() });
    } catch (e) {
      console.error(e);
      return { ...explain(''), errors: [{ message: 'このツールの不具合で、説明を出せませんでした。書き方を少し変えると、出せることがあります', start: 0, end: 0, incomplete: false }] };
    }
  }

  // 解析し直して、組み立てる欄のほかを描き直す
  function update() {
    // 前の知らせの「元に戻す」が残っていると、何を戻すのかが分からなくなる
    for (const b of document.querySelectorAll('.toast button')) b.parentElement.remove();
    const k = current ? now.forms.indexOf(current) : -1;
    cronLine = looksCron(inputEl.value);
    now = read(inputEl.value);
    setSubs('command', [now]);
    current = now.forms[k] && !now.forms[k].detached && !now.forms[k].escaped ? now.forms[k] : editableCommands()[0] || null;
    hover = null;
    renderView();
    autosize();
    renderError();
    $('looks-script').hidden = !looksScript(inputEl.value);
    $('has-alias').hidden = !newAliases().length;
    renderMeaning();
    markCurrentRow();
    keep();
  }

  // 入力の中の alias の行のうち、まだ登録していないもの
  function newAliases() {
    if (!/\balias\s/.test(inputEl.value)) return [];
    const known = window.AliasApp.get();
    return window.CommandAliases.read(inputEl.value).filter((x) => known.get(x.name) !== x.text && !window.CommandAliases.problem(x.name, x.text));
  }

  const editableCommands = () => now.forms.filter((c) => !c.detached && !c.escaped && c.info.nameWord && !(c.info.nameWord.brace && c.parent));

  // 位置 at にあるコマンドのうち、いちばん内側のものを選ぶ
  function selectAt(at) {
    const list = editableCommands().filter((c) => c.node.start <= at && at <= c.node.end);
    if (list.length) current = list[list.length - 1];
  }

  // builder.js の結果を入力欄に入れる
  // typing は組み立てる欄の入力欄で文字を打っているとき。打っている入力欄を作り直すと、変換中の文字が消えるので、欄は描き直さない
  /** @param {any} result @param {{ typing?: boolean, select?: number | 'end' }} [options] */
  function commit(result, { typing = false, select } = {}) {
    if (!result) {
      toast('この書き方の所は、ここからは書き換えられません。上の欄で直してください');
      renderBuild();
      return false;
    }
    write(result.text, result.at === undefined ? result.text.length : result.at);
    remember(result.text, inputEl.selectionStart, typing ? 'form' : '');
    update();
    if (select !== undefined) selectAt(select === 'end' ? result.at : select);
    renderView();
    if (typing) dirty = true;
    else renderBuild();
    return true;
  }

  // ---------- 組み立てる ----------

  // 打っているあいだに書き換えた分を、入力欄から離れたときに描き直す。
  // ボタンを押している途中で描き直すと、押したことが伝わらないので、指やマウスが離れるまで待つ
  let dirty = false;
  let pressing = false;
  document.addEventListener('pointerdown', () => { pressing = true; }, true);
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { setTimeout(() => { pressing = false; refresh(); }, 150); }, true);
  function refresh() {
    if (!dirty || pressing) return;
    const a = document.activeElement;
    if (a && buildEl.contains(a) && a.matches('input[type="text"]')) return;
    renderBuild();
  }
  buildEl.addEventListener('focusout', () => setTimeout(refresh, 0));

  // 値を入れるために開いてあるだけで、まだコマンドに入っていないオプション
  const waiting = new Set();
  // もう 1 つ書くために、空の入力欄を足してあるオプション
  const extra = new Set();
  // 候補から選ばずに、自分で書いているオプション
  const custom = new Set();
  const moreOpen = new Map();
  let lastSpec = null;
  let lastPlace = -1;

  // 描き直す前に選んでいた入力欄を描き直したあとも選んだままにする
  function renderBuild() {
    dirty = false;
    /** @type {any} */
    const a = document.activeElement;
    const key = a && buildEl.contains(a) ? a.dataset.key : null;
    const range = key && a.matches('input[type="text"], input[type="search"]') ? [a.selectionStart, a.selectionEnd] : null;
    const spec = current && B.specOf(current.info);
    // 同じ名前のコマンドが 2 つあるときに、もう片方へ持ち越さない
    const place = current ? now.forms.indexOf(current) : -1;
    if (spec !== lastSpec || place !== lastPlace) { waiting.clear(); extra.clear(); custom.clear(); lastSpec = spec; lastPlace = place; }
    const list = editableCommands();
    buildEl.replaceChildren(...(picker || !list.length ? [pickerPanel(list)] : [chainPanel(list), commandPanel(current), linkPanel(current)]).filter(Boolean));
    if (key) focusKey(key, range);
  }

  function focusKey(key, range) {
    const el = [...buildEl.querySelectorAll('[data-key]')].find((x) => x.dataset.key === key);
    if (!el) return;
    el.focus({ preventScroll: !range });
    if (range && el.setSelectionRange) el.setSelectionRange(range[0], range[1]);
  }

  // ---- 書いてあるコマンドの一覧 ----

  function chainPanel(list) {
    if (list.length < 2) return null;
    const chips = [];
    list.forEach((c, k) => {
      if (k) {
        const gap = inputEl.value.slice(list[k - 1].node.start, c.node.start);
        const op = c.parent && c.parent === list[k - 1] ? '›' : (/(\|\||&&|\|&?|;|&)[^|&;]*$/.exec(gap) || [])[1] || (/\n/.test(gap) ? '↵' : '…');
        chips.push(h('span', { class: 'joint', text: op }));
      }
      chips.push(h('button', {
        type: 'button', class: 'chip', text: c.info.nameWord.text, 'aria-pressed': String(c === current), 'data-key': `chain ${k}`,
        onclick: () => { current = c; renderView(); renderBuild(); },
      }));
    });
    return h('div', { class: 'chips chain', role: 'group', 'aria-label': '組み立てるコマンドを選ぶ' }, chips);
  }

  // ---- 選んでいるコマンド ----

  // 値の書き方の例。種類ごとに決める
  const HINTS = {
    num: '例: 10', path: '例: /var/log', url: '例: https://example.com/', host: '例: server.example.com', remote: '例: user@server:/path',
    pattern: "例: *.log", ports: '例: 8080:80', volume: '例: ./data:/data', forward: '例: 13306:db:3306', assign: '例: NAME=値',
    mode: '例: 644', signal: '例: TERM', duration: '例: 10s', fsize: '例: +100M', days: '例: +7', minutes: '例: -30', cutlist: '例: 1,3',
    sed: '例: s/前/後/g', awk: "例: {print $1}", jq: '例: .items[].name', sql: '例: SELECT 1', script: '例: echo hello', datefmt: '例: +%Y-%m-%d', owner: '例: user:group',
  };
  const hintOf = (arg) => (arg.optional ? '省略できます' : HINTS[arg.kind] || arg.name);
  // 正規表現を書く所ではファイル名のパターン（*.log）の例を出さない
  const regexOption = (opt) => opt.arg.name === '正規表現' || opt.names.some((n) => /^--(?:regexp|grep|pattern)$/.test(n) && opt.arg.kind === 'pattern');

  function commandPanel(cmd) {
    const { info } = cmd;
    const spec = info.spec;
    const box = h('div', {});
    const inSudo = B.outermost(cmd).info.name === 'sudo';
    box.append(h('div', { class: 'now-command' },
      h('p', { class: 'now-name', html: `<code>${esc(info.nameWord.text)}</code> ${spec ? esc(sumOf(spec)) : info.alias ? info.alias.many ? '上の行の alias によって、することが変わる' : `${info.alias.here ? '上の行で付けた' : '登録した'}エイリアス。<code>${esc(info.alias.text.trim())}</code> に置き換わる` : ''}` }),
      h('div', { class: 'now-tools' },
        h('button', { type: 'button', text: 'ほかのコマンドに替える', 'data-key': 'replace', onclick: () => openPicker('replace') }),
        // cd や関数は、シェルの中だけのものなので、sudo では動かせない
        !info.alias && (info.name !== 'sudo' || info.nested.length) && (inSudo || !(info.func || (spec && spec.builtin))) ? h('button', { type: 'button', text: inSudo ? 'sudo を外す' : 'sudo を付ける', 'data-key': 'sudo', onclick: toggleSudo }) : null,
        h('button', { type: 'button', text: 'このコマンドを消す', 'data-key': 'remove', onclick: removeNow }))));
    if (info.alias && info.alias.many) return box;
    if (info.alias) {
      box.append(h('div', { class: 'now-tools' },
        h('button', { type: 'button', text: '中身のコマンドに置き換える', 'data-key': 'unalias', onclick: unalias }),
        info.alias.here ? null : h('button', { type: 'button', text: 'エイリアスを直す', 'data-key': 'edit-alias', onclick: () => window.AliasApp.open(info.alias.name) })),
      h('p', { class: 'hint', text: 'オプションを選んで組み立てるときは、先に中身のコマンドに置き換えてください。' }));
      return box;
    }
    if (!spec || spec.style === 'test' || info.func) {
      box.append(h('p', { class: 'hint', text: info.func ? 'この入力の中で作った関数です。引数は上の欄で書き換えてください。' : spec ? 'このコマンドは項目を選んで組み立てられません。上の欄で書き換えてください。' : 'このコマンドはこのツールの辞書にありません。上の欄で書き換えてください。' }));
      if (!spec && !info.func && !cmd.parent && !info.nameWord.dynamic && !window.CommandAliases.problem(info.nameWord.text, 'ls')) box.append(h('div', { class: 'now-tools' }, h('button', { type: 'button', text: 'エイリアスとして登録する', 'data-key': 'add-alias', onclick: () => window.AliasApp.open(info.nameWord.text) })));
      return box;
    }
    box.append(...[...subFields(cmd), usageFields(cmd), ...argFields(cmd), ...optionFields(cmd), ...otherItems(cmd)].filter(Boolean));
    if (B.innerFrom(cmd) !== undefined && !info.nestOff && !info.nested.length && !info.sub) {
      const first = B.beforeInner(cmd);
      box.append(first ? h('p', { class: 'hint', text: `先に「${first}」を書くと、中で動かすコマンドを選べます。` }) : h('div', { class: 'now-tools' }, h('button', { type: 'button', text: '中で動かすコマンドを選ぶ', 'data-key': 'inner', onclick: () => openPicker('inner') })));
    }
    return box;
  }

  // エイリアスを、中身のコマンドに書き換える
  function unalias() {
    const { info } = current;
    const last = current.node.words[info.alias.count - 1];
    const own = info.alias.source.slice(0, info.nested[0].moved.length ? info.nested[0].moved[0].from : undefined).trim();
    const src = inputEl.value;
    commit({ text: src.slice(0, info.nameWord.start) + own + src.slice(last.end), at: info.nameWord.start + own.length }, { select: info.nameWord.start });
  }

  // sudo や xargs の中のコマンドを消すと、残しても別の動きになるので、sudo なども一緒に消える
  function removeNow() {
    const up = current.parent;
    const r = B.removeCommand(inputEl.value, current, now.asts);
    if (!commit(r, { select: 'end' }) || !up || !up.info.nameWord || up.node.start < 0) return;
    const word = up.info.nameWord;
    if (r.text.slice(word.start, word.end) !== word.text) toast(`${word.text} だけを残すと別の動きになるので、一緒に消しました`);
  }

  function toggleSudo() {
    const name = current.info.name;
    const sudo = B.outermost(current).info;
    // sudo -u alice のように、sudo に付いていたもの
    const lost = sudo.name === 'sudo' ? sudo.opts.map((o) => o.word.text + (o.valueWord && o.valueWord !== o.word ? ` ${o.valueWord.text}` : '')).join(' ') : '';
    const r = B.toggleSudo(inputEl.value, current);
    if (!commit(r)) return;
    if (lost) toast(`sudo に付いていた ${lost} も外しました`);
    current = editableCommands().find((c) => c.info.name === name && c.node.start >= 0 && Math.abs(c.node.start - r.at) < 6) || current;
    renderView();
    renderBuild();
  }

  function subFields(cmd) {
    const { info } = cmd;
    const out = [];
    let spec = info.spec;
    for (let level = 0; spec && spec.subMap; level++) {
      const chosen = info.path[level] || null;
      const parent = spec;
      const names = new Map();
      for (const [n, s] of parent.subMap) if (!names.has(s)) names.set(s, n);
      out.push(h('label', { class: 'field' },
        h('span', { class: 'field-name', text: level ? 'その中の操作' : '操作（サブコマンド）' }),
        h('span', { class: 'field-row' }, h('select', {
          'data-key': `sub ${level}`,
          onchange: (e) => { if (e.target.value) commit(B.setSub(inputEl.value, current, level, e.target.value)); },
        },
        h('option', { value: '', text: '選んでください' }),
        [...names].map(([s, n]) => h('option', { value: n, text: `${n}：${s.sum}`, selected: s === chosen }))))));
      spec = chosen;
    }
    if (!out.length) return [];
    return [h('div', { class: 'fields', style: 'margin-top: 12px' }, out)];
  }

  // 値を入れる欄。choices があれば選ぶ形にする。apply(値, 書いたままの形か) がコマンドを書き換える
  /** @param {{ key: string, arg: any, word: any, label: string, apply: (v: string, raw?: boolean, typing?: boolean) => void, disabled?: boolean, hint?: string }} options */
  function valueInput({ key, arg, word, label, apply, disabled, hint }) {
    const shown = B.shownValue(word, arg.kind);
    const pickable = arg.choices && !custom.has(key) && (!word || arg.choices.some((c) => c.value === shown.text));
    if (pickable) {
      const OWN = '\u0000';
      return h('select', {
        'data-key': key, 'aria-label': label,
        onchange: (e) => {
          if (e.target.value === OWN) { custom.add(key); renderBuild(); focusKey(key); return; }
          apply(e.target.value, false, false);
        },
      },
      // 値の要るオプションでは、選んだあとに空へ戻せないようにする（値が '' になってしまう）
      h('option', { value: '', disabled: Boolean(word) && !arg.optional, text: arg.optional ? '（指定しない）' : '選んでください' }),
      arg.choices.map((c) => h('option', { value: c.value, text: c.desc ? `${c.value}：${c.desc}` : c.value, selected: Boolean(word) && c.value === shown.text })),
      h('option', { value: OWN, text: 'ほかの値を書く' }));
    }
    let last = shown.text;
    return h('input', {
      type: 'text', 'data-key': key, 'aria-label': label, value: shown.text, placeholder: hint === undefined ? hintOf(arg) : hint, disabled,
      inputmode: arg.kind === 'url' ? 'url' : undefined,
      spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      oninput: (e) => { if (e.target.value === last) return; last = e.target.value; apply(e.target.value, shown.raw, true); },
      onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); },
    });
  }

  // ---- 引数 ----

  const inRole = (r) => B.operandsOf(current.info).filter((o) => o.role === current.info.roles[r]);

  function argFields(cmd) {
    const { info } = cmd;
    const roles = info.roles || [];
    // 中のコマンドを書く所はそのコマンドを選んで組み立てる
    const shown = roles.map((role, r) => ({ role, r })).filter(({ role }) => role.kind !== 'cmd');
    if (!shown.length) return [];
    const rows = [];
    let empty = -1; // 空のままの、前の引数の番号。前が空のまま後ろを書くと、前の引数になってしまう
    for (const { role, r } of shown) {
      const list = inRole(r);
      const inputs = [];
      // 「引数」のような役割の名前では分からないとき、書いてあるものの呼び名を、1 つずつ見出しにする
      const names = list.map((o) => window.CommandExplain.fieldName(info, cmd.node, o.word, role.name));
      const count = Math.max(1, list.length + (extra.has(`arg ${r}`) && list.length ? 1 : 0));
      for (let k = 0; k < count; k++) {
        const key = `arg ${r} ${k}`;
        const label = names[k] || `${role.name}${count > 1 ? ` ${k + 1}` : ''}`;
        const lock = empty >= 0 && !list[k];
        const hint = `${role.optional ? '省略できます　' : ''}${role.kind === 'pattern' ? (/grep$/.test(info.name) ? '例: error' : '') : HINTS[role.kind] || ''}`;
        const input = valueInput({
          key, label, arg: { ...role, choices: null, optional: false }, word: list[k] && list[k].word, disabled: lock,
          hint: lock ? '先に、上の欄を入れてください' : hint,
          apply: (v, raw) => {
            const o = inRole(r)[k];
            commit(o ? B.setOperand(inputEl.value, current, o, v, raw) : v === '' ? { text: inputEl.value, at: inputEl.selectionStart } : B.addOperand(inputEl.value, current, r, v), { typing: true });
            // 打っているあいだは描き直さないので、後ろの欄を使えるようにするのは、ここでする
            for (const el of buildEl.querySelectorAll(`[data-after="${r}"]`)) {
              el.disabled = !inRole(r).length;
              el.placeholder = el.disabled ? '先に、上の欄を入れてください' : el.dataset.hint;
            }
          },
        });
        if (lock) Object.assign(input.dataset, { after: empty, hint });
        const row = h('span', { class: 'field-row' }, input);
        if (role.many && list.length > 1 && list[k]) {
          row.append(h('button', { type: 'button', class: 'icon-button', text: '✕', 'aria-label': `${label} を消す`, onclick: () => commit(B.removeOperand(inputEl.value, current, inRole(r)[k])) }));
        }
        if (names[k]) inputs.push(h('span', { class: 'field-name', text: names[k] }));
        else if (names.some(Boolean)) inputs.push(h('span', { class: 'field-name', text: label }));
        inputs.push(row);
      }
      rows.push(h('div', { class: 'field' },
        names.some(Boolean) ? null : h('span', { class: 'field-name', text: role.name }), inputs,
        role.many && list.length && !extra.has(`arg ${r}`) ? h('div', {}, h('button', { type: 'button', class: 'link-button', text: `＋ ${role.name}を加える`, 'data-key': `more ${r}`, onclick: () => { extra.add(`arg ${r}`); renderBuild(); focusKey(`arg ${r} ${list.length}`); } })) : null));
      if (!list.length && !role.optional) empty = r;
    }
    return [h('h3', { text: '引数' }), h('div', { class: 'fields' }, rows)];
  }

  // ---- オプション ----

  const itemsOf = (opt) => current.info.opts.filter((o) => o.opt === opt);

  // 使用例。見にくくならないように、「例」を押したときだけ出す。開いているものの名前を覚えておく
  const usageOpen = new Set();
  const usageButton = (/** @type {CommandUsage} */ u) => h('button', { type: 'button', class: 'pick example', title: '押すと、上の欄のコマンドをこの例に替えるかを確認します', onclick: () => window.Dom.askSwap({ now: inputEl.value, cmd: u.cmd, text: u.text }, () => chooseExample({ name: u.cmd, cmd: u.cmd })) },
    h('code', { text: u.cmd }), h('span', {}, usageBadge(u.level), h('span', { html: rich(u.text) })));
  const usageList = (/** @type {CommandUsage[]} */ list) => h('div', { class: 'usage-list' }, h('p', { class: 'hint', text: '選ぶと、確認のあとで、上のコマンドが、まるごとこの例に替わります' }), h('div', { class: 'pick-list' }, list.map(usageButton)));
  // コマンドの使用例。名前だけを書いたところなら、はじめから開いておく
  function usageFields(cmd) {
    const { info } = cmd;
    const spec = B.specOf(info);
    const list = window.CommandUsages.some(spec, 5);
    if (!list.length) return null;
    const key = `cmd ${window.CommandUsages.pathOf(spec)}`;
    const bare = !info.opts.length && !info.operands.length;
    return h('details', { class: 'more usage', open: usageOpen.has(key) || bare && !usageOpen.has(`${key} closed`), ontoggle: (e) => {
      if (e.target.open) { usageOpen.add(key); usageOpen.delete(`${key} closed`); } else { usageOpen.delete(key); usageOpen.add(`${key} closed`); }
    } }, h('summary', { text: `使用例（${list.length}）`, 'data-key': `usage ${key}` }), usageList(list));
  }

  function optionRow(spec, opt) {
    const key = `opt ${spec.name} ${opt.key}`;
    const items = itemsOf(opt);
    const open = items.length > 0 || waiting.has(key);
    const need = B.needsValue(spec, opt);
    const names = opt.names.map((n) => (spec.style === 'dd' ? `${n}=` : n)).join(' ');
    const box = h('div', { class: `option${items.length ? ' on' : ''}` },
      h('label', { class: 'option-head' },
        h('input', {
          type: 'checkbox', checked: open, 'data-key': key,
          onchange: (e) => {
            if (e.target.checked) {
              if (need) { waiting.add(key); renderBuild(); focusKey(`${key} 0`); return; }
              commit(B.addOption(inputEl.value, current, spec, opt, null));
              return;
            }
            waiting.delete(key);
            extra.delete(key);
            custom.delete(`${key} 0`);
            removeAll(opt);
          },
        }),
        h('span', {}, h('span', { class: 'option-name', text: names }), h('span', { class: 'option-desc', text: descOf(opt) }))));
    const usages = window.CommandUsages.ofOption([B.specOf(current.info), spec], opt).slice(0, 2);
    if (usages.length) {
      // docker build と podman build の -t のように、名前が同じでも、別のコマンドのものは分ける
      const mine = [current.info.name, ...current.info.path.map((/** @type {any} */ x) => x.name), opt.key].join(' ');
      const shown = usageOpen.has(mine);
      const list = shown ? usageList(usages) : null;
      const toggle = h('button', {
        type: 'button', class: 'usage-button', text: '例', 'aria-expanded': String(shown), 'aria-label': `${opt.names[0]} の使用例`, 'data-key': `usage ${key}`,
        onclick: () => { if (shown) usageOpen.delete(mine); else usageOpen.add(mine); renderBuild(); },
      });
      box.append(toggle);
      box.classList.add('has-usage');
      if (list) box.append(list);
    }
    if (!open || !opt.arg || opt.arg.kind === 'cmd') {
      if (open && opt.arg && opt.arg.kind === 'cmd' && !items.length) box.append(cmdInput(key, spec, opt));
      return box;
    }
    const count = Math.max(1, items.length + (extra.has(key) && items.length ? 1 : 0));
    for (let k = 0; k < count; k++) {
      const item = items[k];
      box.append(h('div', { class: 'field-row' },
        h('span', { class: 'value-name', text: opt.arg.name }),
        valueInput({
          key: `${key} ${k}`, label: `${opt.names[0]} の${opt.arg.name}`, arg: opt.arg, word: item && valueWord(item),
          hint: regexOption(opt) ? '例: error' : undefined,
          apply: (v, raw, typing) => {
            const it = itemsOf(opt)[k];
            if (!it) {
              if (v !== '') commit(B.addOption(inputEl.value, current, spec, opt, v), { typing });
              return;
            }
            if (v === '' && need) {
              // 値を消しているあいだはオプションもコマンドから外しておく
              waiting.add(key);
              commit(B.removeOption(inputEl.value, current, [it]), { typing });
              return;
            }
            commit(B.setOptionValue(inputEl.value, current, it, v, raw), { typing });
          },
        }),
        items.length > 1 && item ? h('button', { type: 'button', class: 'icon-button', text: '✕', 'aria-label': 'この値を消す', onclick: () => commit(B.removeOption(inputEl.value, current, [itemsOf(opt)[k]])) }) : null));
    }
    if (need && items.length && !extra.has(key) && spec.style !== 'dd' && !opt.arg.choices) {
      box.append(h('div', { class: 'field-row' }, h('button', { type: 'button', class: 'link-button', text: `＋ ${opt.names[0]} をもう 1 つ書く`, 'data-key': `${key} more`, onclick: () => { extra.add(key); renderBuild(); focusKey(`${key} ${items.length}`); } })));
    }
    return box;
  }

  // -n5 や --name=値 のように、名前とつながった値も、1 つの語として見せる
  function valueWord(item) {
    if (!item.valueSpan) return null;
    if (item.valueWord && !item.attached) return item.valueWord;
    const text = inputEl.value.slice(item.valueSpan.start, item.valueSpan.end);
    const e = window.ShellParse.parse(`x ${text}`);
    const line = e.ast && e.ast.items.length ? e.ast.items[0].node.cmds[0] : null;
    return (line && line.type === 'simple' && line.words[1]) || { value: item.value, text, dynamic: false, glob: false, tilde: false, brace: false };
  }

  // find の -exec のように、値がコマンドになるもの。名前だけを選び、続きは中のコマンドとして組み立てる
  function cmdInput(key, spec, opt) {
    return h('div', { class: 'field-row' }, ['ls -l', 'rm', 'grep -n', 'chmod', 'cp', 'mv'].map((c) => h('button', {
      type: 'button', class: 'chip', text: c, onclick: () => { waiting.delete(key); commit(B.addOption(inputEl.value, current, spec, opt, c)); },
    })));
  }

  function removeAll(opt) {
    let text = inputEl.value;
    let at = inputEl.selectionStart;
    const k = now.forms.indexOf(current);
    for (;;) {
      const c = explain(text).forms[k];
      const items = c ? c.info.opts.filter((o) => o.opt === opt) : [];
      if (!items.length) break;
      const r = B.removeOption(text, c, items);
      if (!r || r.text === text) { commit(null); return; }
      ({ text, at } = r);
    }
    commit({ text, at });
  }

  function optionFields(cmd) {
    const { info } = cmd;
    // サブコマンドの前に書く、親のコマンドのオプションも、使っていれば出す
    const spec = B.specOf(info);
    const out = [];
    const groups = [[spec, spec.optList]];
    for (let s = spec.parent; s; s = s.parent) {
      const used = s.optList.filter((o) => itemsOf(o).length || waiting.has(`opt ${s.name} ${o.key}`));
      groups.push([s, info.sub ? s.optList : used]);
    }
    groups.forEach(([s, list], g) => {
      if (!list.length) return;
      const shown = list.filter((o) => g ? itemsOf(o).length : o.common || itemsOf(o).length || waiting.has(`opt ${s.name} ${o.key}`));
      const rest = list.filter((o) => !shown.includes(o));
      const name = `${s.name} ${g}`;
      if (!g) out.push(h('h3', { text: 'オプション' }));
      if (shown.length) out.push(h('div', { class: 'options' }, shown.map((o) => optionRow(s, o))));
      if (!rest.length) return;
      // 開くまで中身を作らない。数の多いコマンドで、1 つ選ぶたびに時間がかかるのを避ける
      const state = moreOpen.get(name) || { open: !shown.length && !g, query: '' };
      const body = h('div', {});
      const fill = () => {
        const q = state.query.trim().toLowerCase();
        const hit = rest.filter((o) => !q || o.names.some((n) => n.toLowerCase().includes(q)) || o.desc.toLowerCase().includes(q));
        body.replaceChildren(...(hit.length ? hit.map((o) => optionRow(s, o)) : [h('p', { class: 'hint', text: '見つかりません' })]));
        body.className = 'options';
      };
      const filter = rest.length > 8 ? h('input', { type: 'search', class: 'more-filter', placeholder: 'オプションを探す（名前か説明の言葉）', 'aria-label': 'オプションを探す', 'data-key': `filter ${name}`, value: state.query, oninput: (e) => { state.query = e.target.value; moreOpen.set(name, state); fill(); } }) : null;
      const box = h('details', { class: 'more', open: state.open, ontoggle: (e) => { state.open = e.target.open; moreOpen.set(name, state); if (state.open) fill(); } },
        h('summary', { text: g ? `${s.name} の前に書くオプション（${rest.length}）` : shown.length ? `ほかのオプション（${rest.length}）` : `オプション（${rest.length}）`, 'data-key': `more ${name}` }), filter, body);
      if (state.open) fill();
      out.push(box);
    });
    return out;
  }

  // -9 のような数や、辞書にないオプション
  function otherItems(cmd) {
    const list = cmd.info.items.filter((i) => (i.type === 'num' || i.type === 'signal' || (i.type === 'unknown' && i.reason === 'opt')) && i.word);
    if (!list.length) return [];
    return [h('h3', { text: 'そのほかに書いてあるもの' }), h('div', { class: 'chips' }, list.map((i, k) => h('button', {
      type: 'button', class: 'chip', text: `${i.word.text} ✕`, 'aria-label': `${i.word.text} を消す`,
      onclick: () => {
        const again = current.info.items.filter((x) => (x.type === 'num' || x.type === 'signal' || (x.type === 'unknown' && x.reason === 'opt')) && x.word)[k];
        if (again) commit(B.removeItem(inputEl.value, current, again));
      },
    })))];
  }

  // ---- 出力先と、次のコマンド ----

  const REDIR = { '>': '出力を書き込むファイル', '>>': '出力を書き足すファイル', '<': '入力として読むファイル', '2>': 'エラーを書き込むファイル', '2>>': 'エラーを書き足すファイル', '&>': '出力とエラーを書き込むファイル', '&>>': '出力とエラーを書き足すファイル' };
  const redirName = (r) => `${r.fd === null || r.fd === undefined ? '' : r.fd}${r.op}`;

  function linkPanel(cmd) {
    const c = B.outermost(cmd);
    const redirs = c.node.redirs;
    const files = redirs.map((r, k) => ({ r, k })).filter(({ r }) => REDIR[redirName(r)] && r.target);
    const dup = redirs.findIndex((r) => r.fd === 2 && r.op === '>&');
    const again = () => B.outermost(current);
    const has = (op) => redirs.some((r) => redirName(r) === op);
    const box = h('div', {}, h('h3', { text: '出力先' }));
    if (files.length || dup >= 0) {
      box.append(h('div', { class: 'fields', style: 'margin-bottom: 8px' }, files.map(({ r, k }) => h('div', { class: 'field' },
        h('span', { class: 'field-name', text: `${redirName(r)}　${REDIR[redirName(r)]}` }),
        h('span', { class: 'field-row' },
          valueInput({ key: `redir ${k}`, label: REDIR[redirName(r)], arg: { name: 'ファイル', kind: 'text' }, word: r.target, apply: (v) => { if (v) commit(B.setRedirect(inputEl.value, again(), again().node.redirs[k], v), { typing: true }); } }),
          h('button', { type: 'button', class: 'icon-button', text: '✕', 'aria-label': 'この出力先をやめる', onclick: () => commit(B.removeRedirect(inputEl.value, again(), again().node.redirs[k])) })))),
      dup >= 0 ? h('div', { class: 'field-row' }, h('span', { style: 'flex: 1', text: '2>&1　エラーも、出力と同じ所に出す' }), h('button', { type: 'button', class: 'icon-button', text: '✕', 'aria-label': 'エラーを同じ所に出すのをやめる', onclick: () => commit(B.removeRedirect(inputEl.value, again(), again().node.redirs[dup])) })) : null));
    }
    const add = (op, file, text) => h('button', { type: 'button', text, 'data-key': `add ${op}`, onclick: () => {
      if (!commit(B.addRedirect(inputEl.value, current, op, file)) || !file) return;
      // 2>&1 の前に入ることもあるので、足したものを記号で探す
      const list = again().node.redirs;
      const el = [...buildEl.querySelectorAll('[data-key^="redir "]')].find((x) => redirName(list[+x.dataset.key.slice(6)]) === op);
      if (el) { el.focus(); el.select(); }
    } });
    const link = (op, text) => h('button', { type: 'button', text, 'data-key': `link ${op}`, onclick: () => openPicker(op) });
    box.append(h('div', { class: 'now-tools', style: 'margin-top: 0' },
      has('>') || has('>>') || has('&>') ? null : add('>', 'out.txt', 'ファイルに書き込む（>）'),
      has('>') || has('>>') || has('&>') ? null : add('>>', 'out.txt', 'ファイルに書き足す（>>）'),
      dup >= 0 || has('&>') || has('2>') ? null : add('2>&1', null, 'エラーも同じ所に出す（2>&1）'),
      has('2>') || dup >= 0 || has('&>') ? null : add('2>', '/dev/null', 'エラーを捨てる（2>）')),
    h('h3', { text: '次につなぐ' }),
    B.inCondition(now.asts, c) ? h('p', { class: 'hint', text: 'if や while の条件の中です。つないだコマンドも条件の一部になります。' }) : '',
    h('div', { class: 'now-tools', style: 'margin-top: 0' },
      link('|', '出力を次のコマンドに渡す（|）'), link('&&', '成功したら次を実行（&&）'), link('||', '失敗したら次を実行（||）'), link(';', '続けて次を実行（;）')));
    return box;
  }

  // ---- コマンドを選ぶ ----

  const POPULAR = ['ls', 'cp', 'mv', 'rm', 'ln', 'find', 'grep', 'tail', 'tar', 'chmod', 'ps', 'df', 'du', 'curl', 'ssh', 'rsync', 'systemctl', 'docker', 'git'];
  const FILTERS = ['grep', 'sort', 'uniq', 'wc', 'head', 'tail', 'awk', 'sed', 'cut', 'tr', 'xargs', 'jq', 'tee', 'less', 'gzip'];
  const TITLES = {
    new: 'コマンドを選ぶ', replace: '替えるコマンドを選ぶ', inner: '中で動かすコマンドを選ぶ',
    '|': '出力を渡す、次のコマンドを選ぶ', '&&': '成功したら実行するコマンドを選ぶ', '||': '失敗したら実行するコマンドを選ぶ', ';': '続けて実行するコマンドを選ぶ',
  };

  // 長い一覧の下のほうを押して中身が替わったとき、組み立てる欄の始まりが見えるように、上へ動かす
  function showBuildTop() {
    const dock = document.querySelector('.command-dock').getBoundingClientRect();
    const gap = buildEl.getBoundingClientRect().top - Math.max(0, dock.bottom) - 12;
    if (gap < 0) window.scrollBy(0, gap);
  }

  function openPicker(mode) {
    picker = { mode, query: '', cat: '' };
    renderBuild();
    showBuildTop();
    // スマートフォンでは、キーボードが出て一覧が隠れるので、探す欄を自動では選ばない
    if (!isTouch()) focusKey('pick');
  }

  // 同じ意味の、別の言い方でも見つかるようにする
  const SYNONYMS = [
    ['フォルダ', 'フォルダー', 'ディレクトリ'], ['削除', '消す', '消去'], ['検索', '探す', '調べる'], ['解凍', '展開', '取り出す'],
    ['停止', '止める', '終了', '終わらせる', '強制終了'], ['表示', '見る', '出す'], ['ダウンロード', '取ってくる'], ['置換', '置き換え'],
    ['ソート', '並べ替え', '並べる'], ['作成', '作る'], ['変更', '変える'], ['容量', '空き', '大きさ', 'サイズ'], ['権限', 'パーミッション'],
    ['比較', '比べる', '違い'], ['移動', '移す', '名前を変える'], ['複製', 'コピー'], ['接続', 'つなぐ', 'つない'], ['コンテナ', 'docker'], ['重複', '同じ行'],
    ['つかんでいる', '掴んでいる', '握っている', '開いている', '使っている'], ['データベース', 'db', 'sql'], ['バックアップ', 'ダンプ', '書き出す'], ['復元', 'リストア', '戻す'],
    ['kubernetes', 'k8s', 'kubectl'], ['差分', '違い', '変更の中身'], ['postgresql', 'postgres', 'psql'],
  ];
  const norm = (s) => s.toLowerCase().normalize('NFKC');
  function wordsOf(query) {
    return norm(query).split(/\s+/).filter(Boolean).map((w) => [w, ...SYNONYMS.filter((g) => g.includes(w)).flat().filter((x) => x !== w)]);
  }
  function score(words, name, main, more) {
    let total = 0;
    for (const alts of words) {
      let best = 0;
      for (const w of alts) {
        if (name === w) best = Math.max(best, 100);
        else if (name.startsWith(w)) best = Math.max(best, 50);
        else if (name.includes(w)) best = Math.max(best, 20);
        if (main.includes(w)) best = Math.max(best, 30);
        else if (more && more.includes(w)) best = Math.max(best, 5);
      }
      if (!best) return 0;
      total += best;
    }
    return total;
  }
  const specs = [...new Set(COMMANDS.values())];
  const moreText = new Map();
  // オプションとサブコマンドの説明も、探す対象にする
  function moreOf(spec) {
    if (!moreText.has(spec)) {
      const list = [];
      const go = (s) => { for (const o of s.optList) list.push(o.desc); if (s.subMap) for (const x of new Set(s.subMap.values())) { list.push(x.name, x.sum); go(x); } };
      go(spec);
      moreText.set(spec, norm(list.join('\n')));
    }
    return moreText.get(spec);
  }
  function search(query) {
    const words = wordsOf(query);
    // 同じくらい合うものはよく使うコマンドを先に出す
    const usual = (s) => (POPULAR.includes(s.name) || FILTERS.includes(s.name) ? 4 : 0);
    const commands = specs.map((s) => { const p = Math.max(...[s.name, ...s.aliases].map((n) => score(words, n, norm(s.sum), moreOf(s)))); return { s, p: p && p + usual(s) }; }).filter((x) => x.p).sort((a, b) => b.p - a.p).map((x) => x.s);
    const examples = EXAMPLES.map((x) => ({ x, p: score(words, x.cmd.split(' ')[0], norm(x.name), norm(x.cmd)) })).filter((x) => x.p).sort((a, b) => b.p - a.p).map((x) => x.x);
    return { commands, examples };
  }

  function choose(text) {
    const src = inputEl.value;
    const mode = picker ? picker.mode : 'new';
    let r;
    const note = current ? B.shifted(current, mode, text, now.asts) : '';
    if (mode === 'replace') r = B.setName(src, current, text);
    else if (mode === 'inner') r = B.addInner(src, current, text);
    else if (mode === 'new' || !current) r = { text: src.trim() ? `${src.replace(/\s+$/, '')}\n${text}` : text, at: src.trim() ? src.replace(/\s+$/, '').length + 1 + text.length : text.length };
    else r = B.append(src, current, mode, text, now.asts);
    picker = null;
    if (commit(r, { select: 'end' }) && note) toast(note);
    showBuildTop();
  }

  function chooseExample(x) {
    const before = past.i;
    picker = null;
    closeExamples();
    commit({ text: x.cmd, at: 0 }, { select: 0 });
    showBuildTop();
    toast(`「${x.name}」の例を入れました`, () => travel(before - past.i));
  }

  // 一覧に出す印。オプションや操作で変わるものは「場合による」にする
  function listEffect(spec) {
    const rule = window.CommandEffect.RULES[spec.name];
    if (!spec.subMap && rule && typeof rule !== 'function') return effectBadge(rule.level);
    if (!spec.subMap && typeof rule === 'function' && rule.length === 0) return effectBadge(rule().level);
    return effectBadge('maybe');
  }

  const exampleLevels = new Map();
  function exampleLevel(x) {
    if (!exampleLevels.has(x)) {
      const e = window.CommandExplain.explain(x.cmd);
      exampleLevels.set(x, window.CommandEffect.summary(e.commands, e.asts).level);
    }
    return exampleLevels.get(x);
  }
  const exampleButton = (x) => h('button', { type: 'button', class: 'pick example', onclick: () => chooseExample(x) }, h('span', {}, `${x.name} `, effectBadge(exampleLevel(x))), h('code', { text: x.cmd }));
  const section = (title, items) => (items.length ? [h('h3', { text: title }), h('div', { class: 'pick-list' }, items)] : []);

  // 例を選ぶ画面。例が多いので、探す欄と分類で絞り込めるようにする
  const examplesEl = $('examples');
  let exampleCat = '';
  function fillExamples() {
    const q = $('examples-query').value.trim();
    const found = q ? search(q).examples : EXAMPLES;
    const list = found.filter((x) => (!exampleCat || x.cat === exampleCat) && (!$('examples-read').checked || exampleLevel(x) === 'read'));
    for (const b of $('examples-cats').children) b.setAttribute('aria-pressed', String(b.dataset.cat === exampleCat));
    // 探したときは近いものから、探していないときは分類ごとに並べる
    const parts = q ? section(`${list.length} 件`, list.map(exampleButton)) : CATEGORIES.flatMap(([id, name]) => section(name, list.filter((x) => x.cat === id).map(exampleButton)));
    $('examples-list').replaceChildren(...parts, ...(list.length ? [] : [h('p', { class: 'hint', text: '見つかりません。別の言葉で探すか、分類の選択を外してください。' })]));
    $('examples-list').scrollTop = 0;
  }
  function openExamples(query, cat) {
    $('examples-query').value = query || '';
    exampleCat = cat || '';
    fillExamples();
    if (examplesEl.showModal) examplesEl.showModal(); else examplesEl.setAttribute('open', '');
    // スマートフォンでは、キーボードが出て一覧が隠れるので、探す欄を自動では選ばない
    (isTouch() ? $('examples-close') : $('examples-query')).focus();
  }
  function closeExamples() {
    if (examplesEl.close) examplesEl.close(); else examplesEl.removeAttribute('open');
  }

  function pickerPanel(list) {
    if (!picker) picker = { mode: 'new', query: '', cat: '' };
    if (picker.mode !== 'new' && !list.length) picker.mode = 'new';
    const { mode } = picker;
    const results = h('div', {});
    const commandButton = (s) => h('button', { type: 'button', class: 'pick', onclick: () => choose(s.name) }, h('code', { text: s.name }), h('span', {}, `${sumOf(s)} `, listEffect(s)));
    const aliasButton = ([name, text]) => h('button', { type: 'button', class: 'pick', onclick: () => choose(name) }, h('code', { text: name }), h('span', { html: `登録したエイリアス。<code>${esc(text.trim())}</code>` }));
    const fill = () => {
      const q = picker.query.trim();
      let commands;
      let examples = [];
      let title = 'コマンド';
      if (q) ({ commands, examples } = search(q));
      else if (picker.cat) {
        commands = specs.filter((s) => s.cat === picker.cat);
        examples = EXAMPLES.filter((x) => x.cat === picker.cat);
      } else {
        title = mode === '|' ? 'よくつなぐコマンド' : 'よく使うコマンド';
        commands = (mode === '|' ? FILTERS : POPULAR).map((n) => COMMANDS.get(n));
      }
      // builtin のあとに書けるのは、組み込みのコマンドだけ。何も探していないときは、組み込みのコマンドを全部見せる
      if (mode === 'inner') {
        const fits = (/** @type {any} */ s) => B.canInner(current, s.name);
        if (!q && !picker.cat && !commands.every(fits)) { title = 'シェルの組み込みコマンド'; commands = specs; }
        commands = commands.filter(fits);
      }
      // 例はコマンドをまるごと入れ替えるので、つなぐときには出さない
      if (mode !== 'new') examples = [];
      // エイリアスは、sudo などの後ろでは使えない
      const mine = mode === 'inner' || picker.cat && !q ? [] : [...window.AliasApp.get()].filter(([name, text]) => !q || norm(`${name} ${text}`).includes(norm(q)));
      const max = q ? 30 : 300;
      const FEW = 6;
      const rest = examples.length - FEW;
      results.replaceChildren(
        ...section('やりたいこと', examples.slice(0, rest > 1 ? FEW : examples.length).map(exampleButton)),
        ...(rest > 1 ? [h('button', { type: 'button', class: 'link-button', text: `ほかの例も見る（あと ${rest} 件）`, onclick: () => openExamples(picker.query, picker.cat) })] : []),
        ...section('登録したエイリアス', mine.map(aliasButton)),
        ...section(title, commands.slice(0, max).map(commandButton)));
      if (!commands.length && !examples.length && !mine.length) results.append(h('p', { class: 'hint', text: '見つかりません。別の言葉で探すか、上の欄にコマンドを直接書いてください。' }));
      for (const b of cats.querySelectorAll('.chip')) b.setAttribute('aria-pressed', String(!q && b.dataset.cat === picker.cat));
    };
    const cats = h('div', { class: 'chips cats', role: 'group', 'aria-label': '分類' }, CATEGORIES.map(([id, name]) => h('button', {
      type: 'button', class: 'chip', text: name, 'data-cat': id,
      onclick: () => { picker.cat = picker.cat === id && !picker.query ? '' : id; picker.query = ''; box.querySelector('input').value = ''; fill(); },
    })));
    const box = h('div', { class: 'picker' },
      h('div', { class: 'card-head' }, h('h3', { style: 'margin: 0', text: TITLES[mode] }), list.length ? h('div', { class: 'head-tools' }, h('button', { type: 'button', class: 'head-button', text: 'やめる', onclick: () => { picker = null; renderBuild(); } })) : null),
      h('input', { type: 'search', 'data-key': 'pick', value: picker.query, placeholder: 'したいことや、コマンドの名前で探す（例: 圧縮、ポート、tar）', 'aria-label': 'コマンドを探す', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', oninput: (e) => { picker.query = e.target.value; fill(); } }),
      cats, results);
    fill();
    return box;
  }

  // 行の先頭の $ を外す。ヒアドキュメントの中身は、書いてあるままにする
  /** @param {string} text */
  function dropPrompts(text) {
    /** @type {{ end: string, tab: boolean }[]} */
    const docs = [];
    return text.split('\n').map((l) => {
      if (docs.length) {
        if ((docs[0].tab ? l.replace(/^\t+/, '') : l) === docs[0].end) docs.shift();
        return l;
      }
      const line = l.replace(/^\s*\$ /, '');
      for (const m of line.matchAll(/(?:^|[^<])<<(-?)\s*(["'\\]?)([\w.-]+)/g)) docs.push({ end: m[3], tab: m[1] === '-' });
      return line;
    }).join('\n');
  }

  // ---------- 共有 URL と、書きかけの保存 ----------

  // コマンドにはパスワードなどが入ることがあるので、アドレス欄には自動で入れず、「共有」を押したときだけ URL にする。
  // 読み込み直しても消えないように、このタブを閉じるまでの間だけ、ブラウザの中に残す
  const STORE = 'linux-command-builder';
  function keep() {
    try { sessionStorage.setItem(STORE, inputEl.value); } catch (_) {
      // 大きすぎて残せないとき。前に残した古いものが、開き直したときに出てこないように消す
      try { sessionStorage.removeItem(STORE); } catch (_e) { /* 保存できないブラウザでも、使い続けられる */ }
    }
    if (location.hash) try { history.replaceState(null, '', location.href.split('#')[0]); } catch (_) { /* 上と同じ */ }
  }
  function kept() {
    try { return sessionStorage.getItem(STORE); } catch (_) { return null; }
  }
  function fromHash() {
    const v = new URLSearchParams(location.hash.slice(1)).get('c');
    return v ? v.replace(/\r\n?/g, '\n') : null;
  }
  function shareUrl() {
    // 最後が . や * などの記号だと、チャットやメールに貼ったとき、そこがリンクから外れることがあるので、% の書き方にする
    const hash = new URLSearchParams({ c: inputEl.value }).toString().replace(/[-._*]$/, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return `${location.href.split('#')[0]}#${hash}`;
  }

  // ---------- 準備 ----------

  function setView(view) {
    board.dataset.view = view;
    for (const r of radios('view')) r.checked = r.value === view;
  }

  // ---------- タブ ----------

  const TAB = 'linux-command-builder-tab';
  function showTab(tab) {
    $('tab-command').hidden = tab !== 'command';
    $('tab-script').hidden = tab !== 'script';
    $('tab-cron').hidden = tab !== 'cron';
    for (const r of radios('tab')) r.checked = r.value === tab;
    try { sessionStorage.setItem(TAB, tab); } catch (_) { /* 覚えられなくても困らない */ }
    if (tab === 'script') window.ScriptApp.shown();
    else if (tab === 'cron') window.CronApp.shown();
    else { autosize(); fitDock(); }
  }
  let scriptTop = 0; // 「スクリプト」のタブで見ていた高さ
  function openFromScript(text) {
    scriptTop = window.scrollY;
    showTab('command');
    $('back-to-script').hidden = false;
    picker = null;
    commit({ text, at: 0 });
    setView('meaning');
    window.scrollTo(0, 0);
  }
  function setupTabs() {
    for (const r of radios('tab')) r.addEventListener('change', () => { $('back-to-script').hidden = true; showTab(r.value); });
    $('back-to-script').addEventListener('click', () => { $('back-to-script').hidden = true; showTab('script'); window.scrollTo(0, scriptTop); });
    $('to-script').addEventListener('click', () => { window.ScriptApp.open(inputEl.value); showTab('script'); window.scrollTo(0, 0); });
    $('to-cron').addEventListener('click', () => { window.CronApp.open(inputEl.value); showTab('cron'); window.scrollTo(0, 0); });
    window.CronApp.start();
    window.ScriptApp.start({ openCommand: openFromScript });
    window.AliasApp.start({ onChange: () => { update(); renderBuild(); } });
    $('keep-alias').addEventListener('click', () => window.AliasApp.addAll(newAliases()));
  }
  // 「コマンド」の欄に、スクリプトを丸ごと貼り付けたと思われるか
  function looksScript(text) {
    if (/^#!.*sh\b/.test(text)) return true;
    return text.split('\n').length >= 8 && now.asts.some((x) => x.items.length >= 3 && x.items.some((i) => i.node.cmds.some((c) => /^(?:if|for|cfor|loop|case|func)$/.test(c.type))));
  }

  function setupInput() {
    inputEl.addEventListener('input', (e) => {
      // 補完で入れた分は、手で打った分とは別に戻せるようにする
      remember(inputEl.value, inputEl.selectionStart, e.detail === 'complete' ? '' : 'type');
      picker = null;
      update();
      selectAt(inputEl.selectionStart);
      renderView();
      renderBuild();
    });
    // 手順書などから写したときの、行の先頭の $ を外す
    inputEl.addEventListener('paste', (e) => {
      const raw = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      const text = raw.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
      const plain = /^\s*\$ /.test(text) ? dropPrompts(text) : text;
      if (plain === raw) return;
      e.preventDefault();
      inputEl.setRangeText(plain, inputEl.selectionStart, inputEl.selectionEnd, 'end');
      inputEl.dispatchEvent(new Event('input'));
      if (plain !== text) toast('行の先頭の「$」は、プロンプト（入力を待つときの印）なので外しました');
    });
    inputEl.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'historyUndo') { e.preventDefault(); travel(-1); }
      if (e.inputType === 'historyRedo') { e.preventDefault(); travel(1); }
    });
    document.addEventListener('keydown', (e) => {
      // ほかのタブでは、ブラウザの「元に戻す」のままにする
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing || $('tab-command').hidden) return;
      const t = /** @type {any} */ (e.target);
      // 組み立てる欄の入力欄ではその欄の中の文字を戻す、ブラウザの動きのままにする
      if (t !== inputEl && t.matches && t.matches('input[type="text"], input[type="search"]')) return;
      const k = e.key.toLowerCase();
      const step = k === 'z' ? (e.shiftKey ? 1 : -1) : k === 'y' ? 1 : 0;
      if (!step) return;
      e.preventDefault();
      travel(step);
    });
    // カーソルを動かしたら、その位置のコマンドを組み立てる欄に出す
    document.addEventListener('selectionchange', () => {
      if (document.activeElement !== inputEl) return;
      markCurrentRow();
      if (picker) return;
      const before = current;
      selectAt(inputEl.selectionStart);
      if (current !== before) { renderView(); renderBuild(); }
    });
    inputEl.addEventListener('blur', markCurrentRow);
    if (window.ResizeObserver) {
      let width = 0;
      new ResizeObserver(() => { if (inputEl.clientWidth !== width) { width = inputEl.clientWidth; autosize(); } }).observe(inputEl);
      new ResizeObserver(fitDock).observe(document.querySelector('.command-dock'));
    }
    window.addEventListener('resize', fitDock);
  }

  function setupTools() {
    $('undo').addEventListener('click', () => travel(-1));
    $('redo').addEventListener('click', () => travel(1));
    $('examples-cats').append(...CATEGORIES.filter(([id]) => EXAMPLES.some((x) => x.cat === id)).map(([id, name]) => h('button', {
      type: 'button', class: 'chip', text: name, 'data-cat': id, onclick: () => { exampleCat = exampleCat === id ? '' : id; fillExamples(); },
    })));
    $('examples-open').addEventListener('click', () => openExamples());
    $('examples-close').addEventListener('click', closeExamples);
    $('examples-query').addEventListener('input', fillExamples);
    $('examples-read').addEventListener('change', fillExamples);
    // 外側の暗い所を押したら閉じる
    examplesEl.addEventListener('click', (e) => { if (e.target === examplesEl) closeExamples(); });
    $('copy').addEventListener('click', () => {
      if (!inputEl.value.trim()) { toast('コマンドがありません'); return; }
      copy(inputEl.value, now.warnings.some((w) => w.level === 'danger') ? 'コピーしました。危険な操作が入っているので、実行する前に「意味」の注意を確かめてください' : 'コピーしました');
    });
    // ファイルのまま開いたときや、ほかのページの中に表示しているときは、URL を渡しても相手が開けない
    let framed = true;
    try { framed = window.top !== window; } catch (_) { /* 別のサイトの中 */ }
    $('copy-link').hidden = framed || !/^https?:$/.test(location.protocol);
    $('copy-link').addEventListener('click', () => {
      if (!inputEl.value.trim()) { toast('コマンドがありません'); return; }
      copy(shareUrl(), now.commands.some((c) => c.info.alias && !c.info.alias.here) ? '共有 URL をコピーしました。登録したエイリアスは相手に伝わらないので、中身のコマンドに置き換えてから共有してください' : '共有 URL をコピーしました。コマンドがそのまま入っているので、パスワードなどがないか確かめてから送ってください');
    });
    $('clear').addEventListener('click', () => {
      if (!inputEl.value) return;
      const before = past.i;
      picker = null;
      commit({ text: '', at: 0 });
      setView('build');
      toast('コマンドを消しました', () => travel(before - past.i));
    });
    $('effect-badge').addEventListener('click', () => {
      setView('meaning');
      $('effect').scrollIntoView({ block: 'center' });
    });
    $('alert-badge').addEventListener('click', () => {
      setView('meaning');
      $('alerts').scrollIntoView({ block: 'center' });
    });
    for (const r of radios('view')) r.addEventListener('change', () => setView(r.value));
  }

  function setupDownload() {
    const btn = $('download-local');
    btn.hidden = !window.LocalHtml.available();
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await window.LocalHtml.download();
      } catch (e) {
        console.error(e);
        toast('ダウンロードできませんでした。通信の状態を確かめてください');
      }
      btn.disabled = false;
    });
  }

  function load(text) {
    write(text, 0);
    past.list = [{ text, at: 0 }];
    past.i = 0;
    showPast();
    picker = null;
    update();
    renderBuild();
  }

  // マウスを乗せた所の種類。説明の文の中の短いコードは、同じ文字を入力の中から探して調べる
  /** @param {Element} t */
  function kindSpot(t) {
    if (t === inputEl) return now.src === inputEl.value ? { el: viewEl, base: 0, now } : null;
    if (!$('meaning-body').contains(t)) return null;
    const src = t.closest('.src');
    if (src) {
      const { start, end } = /** @type {HTMLElement} */ (src.closest('.row')).dataset;
      if (start === undefined) return null;
      if (now.src.slice(Number(start), Number(end)) === src.textContent) return { el: src, base: Number(start), now };
      const kind = window.CommandKinds.kindAt(now, Number(start));
      return kind && { el: src, kind };
    }
    const code = t.closest('code');
    const kind = code && window.CommandKinds.kindOf([now], code.textContent);
    return kind ? { el: code, kind } : null;
  }

  setupInput();
  window.KindApp.watch($('tab-command'), kindSpot);
  window.CompleteApp.start({
    area: inputEl, input: () => inputEl, host: inputEl.parentElement, button: $('complete-open'),
    find: (src, at) => window.CommandComplete.complete(src, at, { aliases: window.AliasApp.get() }),
  });
  setupTools();
  setupTabs();
  for (const [id, key] of [['board', 'command'], ['tab-script', 'script'], ['script-result', 'flow'], ['tab-cron', 'cron']]) window.Dom.splitter($(id), key);
  window.Dom.pageEdges();
  // 開いているタブのアドレス欄に共有 URL を貼ったときは、ページが読み込み直されないので、ここで読み込む
  window.addEventListener('hashchange', () => { const t = fromHash(); if (t !== null) { load(t); showTab('command'); } });
  const first = fromHash();
  const saved = kept();
  load(first !== null ? first : saved !== null ? saved : EXAMPLES[1].cmd);
  if (!inputEl.value) setView('build');
  setupDownload();
  let tab = null;
  try { tab = sessionStorage.getItem(TAB); } catch (_) { /* 既定のタブを開く */ }
  showTab(first === null && (tab === 'script' || tab === 'cron') ? tab : 'command');
  document.documentElement.dataset.ready = '1';
})();
