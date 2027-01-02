/*
 * 画面の動きを jsdom で確かめる。使い方: NODE_PATH=（jsdom のある node_modules） node tools/test/ui.js [書き出す HTML]
 * ローカル版（1 つの HTML にまとめたもの）を組み立てて開き、そこで操作する。引数を付けると、その HTML を書き出す
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const root = path.join(__dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0;
let count = 0;
const is = (what, got, want) => { count++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`違う: ${what}\n   結果 ${JSON.stringify(got)}\n   正解 ${JSON.stringify(want)}`); } };
const ok = (what, v) => is(what, Boolean(v), true);

const w0 = { window: {} };
for (const f of ['own.js', 'local-html.js']) new Function('window', read(f))(w0.window);
const { LocalHtml } = w0.window;
const html0 = read('index.html');
const html = LocalHtml.build(html0, Object.fromEntries(LocalHtml.filesIn(html0).map((f) => [f, read(f)])));
if (process.argv[2]) fs.writeFileSync(process.argv[2], html);
ok('まとめた HTML がほかのファイルを読まない', !/<(?:script|link|img)[^>]+(?:src|href)="(?!data:)/.test(html));
ok('通信する処理がダウンロードのほかにない', !/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/.test(html.replace(/<script data-file="local-html.js">[\s\S]*?<\/script>/, '')));

function open(url = 'https://example.test/index.html', store, saved, kinds) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => { if (!/not implemented/i.test(e.message)) errors.push(e.message + (e.detail ? ` ${e.detail.stack || e.detail}` : '')); });
  const dom = new JSDOM(html, {
    url, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.scrollTo = () => {};
      w.Element.prototype.scrollIntoView = () => {};
      // 文字の位置。1 文字を 10×20 とし、入力欄やコードごとに、左上から 1 列に並んでいるとみなす
      const top = (el) => (el.classList.contains('ln') ? [...el.parentElement.children].indexOf(el) * 20 : 0);
      w.Range.prototype.getClientRects = function () {
        const el = this.startContainer.parentElement.closest('.ln, .editor-view, code, .src');
        const walk = w.document.createTreeWalker(el, 4);
        let at = 0;
        while (walk.nextNode() && walk.currentNode !== this.startContainer) at += walk.currentNode.length;
        const left = (at + this.startOffset) * 10;
        return [{ left, right: left + (this.endOffset - this.startOffset) * 10, top: top(el), bottom: top(el) + 20 }];
      };
      if (saved !== undefined) w.localStorage.setItem('linux-command-builder-aliases', saved);
      if (kinds !== undefined) w.localStorage.setItem('linux-command-builder-kinds', kinds);
      if (store !== undefined) w.sessionStorage.setItem('linux-command-builder', store);
    },
  });
  const { window: w } = dom;
  const d = w.document;
  const $ = (id) => d.getElementById(id);
  const fire = (el, type, init) => el.dispatchEvent(new w.Event(type, { bubbles: true, ...init }));
  const app = {
    w, d, $, errors,
    cmd: () => $('command').value,
    type(text) { const t = $('command'); t.focus(); t.value = text; t.setSelectionRange(text.length, text.length); fire(t, 'input'); },
    caret(at) { const t = $('command'); t.focus(); t.setSelectionRange(at, at); d.dispatchEvent(new w.Event('selectionchange')); },
    key: (k) => [...d.querySelectorAll('#build [data-key]')].find((x) => x.dataset.key === k),
    box: (name) => [...d.querySelectorAll('.option')].find((x) => x.querySelector('.option-name').textContent.split(' ').includes(name)),
    check(name) { const c = app.box(name).querySelector('input[type=checkbox]'); c.checked = !c.checked; fire(c, 'change'); },
    fill(el, text) { el.focus(); for (let i = 1; i <= text.length || i === 1; i++) { el.value = text.slice(0, i); fire(el, 'input'); if (i >= text.length) break; } },
    pick(el, v) { el.value = v; fire(el, 'change'); },
    button: (text, inside = '#build') => [...d.querySelectorAll(`${inside} button`)].find((b) => b.textContent.includes(text)),
    press(text, inside) { const b = app.button(text, inside); if (!b) throw new Error(`ボタンがない: ${text}`); b.click(); },
    openMore() { for (const x of d.querySelectorAll('details.more')) { x.open = true; fire(x, 'toggle', { bubbles: false }); } },
    summary: () => $('summary').textContent,
  };
  return app;
}

const settle = async (x) => { x.d.activeElement.blur(); await new Promise((r) => setTimeout(r, 20)); };

(async () => {
// ---------- 開いたとき ----------
let a = open();
is('例が入っている', a.cmd(), "find /var/log -type f -name '*.log' -mtime +7");
ok('ひとことでが出る', /探して/.test(a.summary()));
is('変更は見つからずと出る', a.$('effect-badge').textContent, '変更は見つからず');
ok('色分けの層と入力欄の文字が同じ', a.$('command-view').textContent === a.cmd());

// ---------- 組み立てる ----------
a.type('ls');
a.check('-l');
is('オプションを付ける', a.cmd(), 'ls -l');
a.check('-a');
is('まとめて書く', a.cmd(), 'ls -la');
a.check('-l');
is('外す', a.cmd(), 'ls -a');
a.fill(a.key('arg 0 0'), 'my dir');
is('空白のある引数', a.cmd(), "ls -a 'my dir'");
is('打っている入力欄は作り直さない', a.d.activeElement.value, 'my dir');
a.$('undo').click();
is('元に戻す', a.cmd(), 'ls -a');
a.$('redo').click();
is('やり直す', a.cmd(), "ls -a 'my dir'");

a.type('head file');
a.check('-n');
is('値を入れるまではコマンドを変えない', a.cmd(), 'head file');
a.fill(a.d.activeElement, '20');
is('値を入れると加わる', a.cmd(), 'head -n 20 file');
a.fill(a.d.activeElement, '');
is('値を消すと外れる', a.cmd(), 'head file');
a.fill(a.d.activeElement, '5');
is('もう一度入れる', a.cmd(), 'head -n 5 file');

a.type('grep');
is('前の引数が空なら、後ろは入れられない', a.key('arg 1 0').disabled, true);
a.fill(a.key('arg 0 0'), 'a b');
is('パターン', a.cmd(), "grep 'a b'");
is('前の引数を入れると、後ろも入れられる', a.key('arg 1 0').disabled, false);
a.fill(a.key('arg 1 0'), 'f.txt');
ok('入れられるようになった欄の例', !/先に/.test(a.key('arg 1 0').placeholder));
is('続けて後ろを入れる', a.cmd(), "grep 'a b' f.txt");
a.fill(a.key('arg 1 0'), '');
is('後ろを消す', a.cmd(), "grep 'a b'");
a.check('-i');
is('引数のあとでも、前に入る', a.cmd(), "grep -i 'a b'");
a.press('出力を次のコマンドに渡す');
ok('コマンドを選ぶ欄', a.key('pick'));
a.press('wc');
is('つなぐ', a.cmd(), "grep -i 'a b' | wc");
a.check('-l');
is('つないだ側を組み立てる', a.cmd(), "grep -i 'a b' | wc -l");
a.key('chain 0').click();
a.check('-v');
is('前のコマンドに切り替える', a.cmd(), "grep -iv 'a b' | wc -l");
a.press('ファイルに書き込む');
is('出力先', a.cmd(), "grep -iv 'a b' > out.txt | wc -l");
is('変更ありと出る', a.$('effect-badge').textContent, '変更あり');
a.press('sudo を付ける');
is('sudo', a.cmd(), "sudo grep -iv 'a b' > out.txt | wc -l");
a.press('sudo を外す');
a.press('このコマンドを消す');
is('消す', a.cmd(), 'wc -l');

a.type('docker');
a.pick(a.key('sub 0'), 'run');
is('サブコマンド', a.cmd(), 'docker run');
a.check('-d');
a.check('-p');
a.fill(a.d.activeElement, '8080:80');
a.fill(a.key('arg 0 0'), 'nginx');
is('docker run', a.cmd(), 'docker run -d -p 8080:80 nginx');
await settle(a);
a.press('-p をもう 1 つ書く');
a.fill(a.d.activeElement, '443:443');
is('同じオプションを 2 つ', a.cmd(), 'docker run -d -p 8080:80 -p 443:443 nginx');
a.check('-p');
is('2 つとも外す', a.cmd(), 'docker run -d nginx');

a.type('find .');
a.check('-type');
a.pick(a.d.activeElement, 'f');
is('候補から選ぶ', a.cmd(), 'find . -type f');
a.check('-name');
a.fill(a.d.activeElement, '*.log');
is('find の条件', a.cmd(), "find . -type f -name '*.log'");
a.type('tar czvf a.tgz dir');
a.check('-v');
is('tar の古い書き方', a.cmd(), 'tar czf a.tgz dir');
a.type('foo --bar');
ok('辞書にないコマンド', /辞書にありません/.test(a.$('build').textContent));
is('辞書にないコマンドは場合による', a.$('effect-badge').textContent, '場合による');

// ---------- 探す ----------
a.$('clear').click();
is('消去', a.cmd(), '');
for (const [q, want] of [['圧縮', 'gzip'], ['ポート', 'ss'], ['ファイル 削除', 'rm'], ['プロセス 止める', 'kill'], ['空き容量', 'df'], ['tar', 'tar'], ['権限', 'chmod'], ['フォルダ 作成', 'mkdir'], ['ダウンロード', 'wget'], ['解凍', 'unzip'], ['違い', 'diff'], ['移動', 'mv'], ['コピー', 'cp'], ['メモリ', 'free'], ['ログ', 'journalctl'], ['並べ替え', 'sort'], ['文字 数える', 'wc'], ['ユーザー 作成', 'useradd'], ['シンボリックリンク', 'ln'], ['接続', 'ssh'], ['置換', 'sed'], ['コンテナ', 'docker'], ['重複', 'uniq'], ['予定', 'crontab'], ['サービス', 'systemctl'], ['ファイル 握っている', 'lsof'], ['ポート 使っている', 'fuser'], ['k8s', 'kubectl'], ['postgres', 'psql'], ['ダンプ', 'mysqldump']]) {
  a.fill(a.key('pick'), q);
  const names = [...a.d.querySelectorAll('.pick:not(.example) code')].map((x) => x.textContent);
  ok(`「${q}」で ${want} が見つかる（${names.slice(0, 6)}）`, names.slice(0, 8).includes(want));
}
// 使用例
{
  const b = open();
  const list = () => b.d.querySelector('#build details.usage');
  b.type('tar');
  ok('名前だけなら、使用例を開いておく', list() && list().open && list().querySelectorAll('.usage-list .pick').length > 1);
  b.type('tar -x');
  ok('オプションを書いたら、使用例をたたんでおく', list() && !list().open);
  const button = () => b.box('-x').querySelector('.usage-button');
  ok('オプションの例は、押すまで出さない', button() && !b.box('-x').querySelector('.usage-list'));
  button().click();
  const pick = b.box('-x').querySelector('.usage-list .pick');
  ok('「例」を押すと、使用例が出る', pick && /^tar /.test(pick.querySelector('code').textContent));
  is('開いていることを伝える', button().getAttribute('aria-expanded'), 'true');
  button().click();
  ok('もう一度押すと、たたむ', !b.box('-x').querySelector('.usage-list'));
  button().click();
  const want = b.box('-x').querySelector('.usage-list code').textContent;
  const held = b.cmd();
  const swap = () => b.d.querySelector('dialog.swap');
  b.box('-x').querySelector('.usage-list .pick').click();
  ok('例に替える前に確かめる', swap() && swap().textContent.includes(want) && swap().textContent.includes(held) && b.cmd() === held);
  b.press('やめる', 'dialog.swap');
  ok('やめると、替わらない', !swap() && b.cmd() === held);
  b.box('-x').querySelector('.usage-list .pick').click();
  b.press('替える', 'dialog.swap');
  ok('替えたら、確認を閉じる', !swap());
  is('使用例を選ぶと、上の欄に入る', b.cmd(), want);
  b.type('mkfs');
  ok('危険な例には、危険の印を付ける', [...b.d.querySelectorAll('#build details.usage .pick')].every((x) => x.querySelector('.badge.danger')));
  b.type('docker build -t a .');
  b.box('-t').querySelector('.usage-button').click();
  b.type('podman build -t a .');
  ok('例を開いたかどうかは、コマンドごとに覚える', !b.box('-t').querySelector('.usage-list'));
  const bar = b.d.querySelector('#board > .splitter');
  const back = b.d.querySelector('.unsplit');
  const board = b.$('board');
  const press = (key) => bar.dispatchEvent(new b.w.KeyboardEvent('keydown', { key, bubbles: true }));
  ok('カードの幅は、変えるまで「元に戻す」を出さない', back.hidden && !board.style.getPropertyValue('--at'));
  press('ArrowRight');
  ok('矢印キーで幅が変わり、「元に戻す」が出る', !back.hidden && board.style.getPropertyValue('--at') !== '');
  back.click();
  ok('はじめの幅に戻る', back.hidden && !board.style.getPropertyValue('--at'));
  const edges = [...b.d.querySelectorAll('.page-edge')];
  const page = () => b.d.documentElement.style.getPropertyValue('--page');
  edges[0].dispatchEvent(new b.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  ok('ページの端のつまみで、全体の幅が変わる', edges.length === 2 && page() !== '' && !back.hidden);
  back.click();
  ok('ページの幅も、はじめに戻る', back.hidden && page() === '');
  is('使用例：エラーなし', b.errors, []);
}
a.fill(a.key('pick'), 'log を見る');
a.d.querySelector('.pick.example').click();
ok('例を入れる', a.cmd().length > 5);
{
  const rows = () => [...a.d.querySelectorAll('#examples-list .pick')];
  a.$('examples-open').click();
  ok('例を選ぶ画面を開く', a.$('examples').hasAttribute('open'));
  is('例をすべて出す', rows().length, a.w.CommandExamples.length);
  a.$('examples-cats').querySelector('[data-cat="db"]').click();
  is('分類で絞り込む', rows().length, a.w.CommandExamples.filter((x) => x.cat === 'db').length);
  a.fill(a.$('examples-query'), 'バックアップ PostgreSQL');
  ok('分類の中を探す', rows().length >= 2 && rows().every((r) => /pg_/.test(r.textContent)));
  a.$('examples-read').click();
  ok('変更が見つからない例だけに絞り込む', rows().length === 1 && /pg_restore -l/.test(rows()[0].textContent));
  a.fill(a.$('examples-query'), 'ない言葉');
  ok('見つからないとき', !rows().length && /見つかりません/.test(a.$('examples-list').textContent));
  a.fill(a.$('examples-query'), 'バックアップ 中身');
  rows()[0].click();
  is('選んだ例を入れて閉じる', [a.cmd(), a.$('examples').hasAttribute('open')].join(' '), 'pg_restore -l mydb.dump false');
}

// 前の版の index.html と組み合わさったときは、止まらずに読み込み直す
{
  const page = /data-page="(\d+)"/.exec(html)[1];
  is('index.html と app.js の版', page, /const PAGE = '(\d+)'/.exec(html)[1]);
  const ids = new Set([...html.matchAll(/ id="([\w-]+)"/g)].map((m) => m[1]));
  is('app.js が使う id がすべてある', [...html.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]).filter((x) => !ids.has(x)).join(), '');
}
is('まとめて書いたオプションに - を付けて見せる', (() => { a.type('ss -ltnp'); return [...a.d.querySelectorAll('#tree .src')].map((x) => x.textContent).join(' '); })(), 'ss -l -t -n -p');
a.type('tar xzf a.tgz');
is('- のない書き方には付けない', [...a.d.querySelectorAll('#tree .src')].map((x) => x.textContent).join(' ').slice(0, 7), 'tar x z');

// ---------- 注意、誤り、cron ----------
a.type('rm -rf /');
a.type('find . | xargs rm -f');
is('危険の件数に、書き方の注意を入れない', a.$('alert-badge').textContent, '危険な操作 1 件');
a.$('clear').click();
ok('消したあとの知らせ', a.button('元に戻す', '#toast-area'));
a.type('ls');
ok('次に書き換えたら、前の知らせの「元に戻す」を消す', !a.button('元に戻す', '#toast-area'));
a.type('rm -rf /');
ok('危険の表示', a.$('alert-badge').textContent.startsWith('危険') && a.$('alert-badge').classList.contains('danger'));
// 判定と注意は別々に調べる。危険と出したら、変更は見つからずとは出さない
a.type('export LESSOPEN="||- rm -rf /"');
is('危険と出したら、場合によるにする', [a.$('alert-badge').textContent, a.$('effect-badge').textContent], ['危険な操作 1 件', '場合による']);
a.type("echo 'abc");
ok('書きかけの誤り', !a.$('error').hidden && a.$('error').classList.contains('soft'));
a.type('ls | | wc');
ok('誤り', !a.$('error').hidden && !a.$('error').classList.contains('soft'));
a.type('{ ls }');
ok('} の前の ; がないことを知らせる', /の前には、; か改行が必要です/.test(a.$('error').textContent));
// xargs の中のコマンドは、受け取った値も引数にして判定する
a.type('ls | xargs gzip');
ok('xargs の中で書き換えるものは、変更あり', a.$('effect-badge').textContent === '変更あり' && /受け取った名前のファイルを gzip で圧縮/.test(a.$('summary').textContent));
a.type('virsh net-start default');
ok('要約に書いた変更を、2 回は出さない', a.$('effect').textContent.includes('下の「ひとことで」に書いた変更') && a.$('summary').textContent.includes('仮想ネットワーク default を動かす'));
// 「組み立てる」の欄の見出し。「引数」のようにあいまいな名前は、書いてあるものから決める
a.type('virsh net-start default');
ok('引数の見出し', [...a.d.querySelectorAll('.field-name')].map((e) => e.textContent).includes('仮想ネットワークの名前') && a.d.querySelector('input[aria-label="仮想ネットワークの名前"]').value === 'default');
// 波括弧は、説明では広げて読み、欄では書いたままの 1 つにする
a.type('ln -s {a,b} dir');
ok('波括弧の欄は、書いたまま', [...a.d.querySelectorAll('.field input')].some((e) => e.value === '{a,b}') && a.$('summary').textContent.includes('a、b を指すシンボリックリンクを dir の中に作る'));
a.type('echo x > {a,b}');
ok('2 つに広がる出力先', a.$('effect-badge').textContent === '変更は見つからず' && a.$('summary').textContent.includes('エラーになり、何も実行しない'));
a.type('ls && virsh net-start default');
ok('変わることは、要約と同じ文にする', a.$('effect').querySelector('li').textContent === '仮想ネットワーク default を動かす');
// zsh の書き方として読んだときだけ、そのことを出す
a.type('echo ${(U)x}');
ok('zsh として読んだことを出す', !a.$('zsh-note').hidden && /すべて大文字/.test(a.$('summary').textContent) && a.$('error').hidden);
a.type('echo ${x^^}');
ok('bash の書き方なら、何も出さない', a.$('zsh-note').hidden);
// cron の行は、シェルに打つコマンドではないので、「コマンド」のタブでは説明しない
a.type('0 9 * * 1-5 /opt/a.sh');
ok('cron の行はコマンドではないと出す', !a.$('error').hidden && /コマンドではありません/.test(a.$('error').textContent));
is('cron の行の意味は出さない', [a.$('meaning-body').hidden, a.$('meaning-cron').hidden, a.$('effect-badge').hidden], [true, false, true]);
a.$('to-cron').click();
is('cron のタブに移る', [a.$('tab-command').hidden, a.$('tab-cron').hidden, a.$('cron-lines').value], [true, false, '0 9 * * 1-5 /opt/a.sh']);
is('次に動く日時', a.$('cron-next').children.length, 5);
ok('いつ動くか', /平日（月曜から金曜）の 9:00 に、次を実行する/.test(a.$('cron-summary').textContent));
const cronType = (/** @type {string} */ text) => { const t = a.$('cron-lines'); t.value = text; t.dispatchEvent(new a.w.Event('input', { bubbles: true })); };
cronType('0 9 * * 1 a\n30 2 * * * b');
is('2 行なら、行ごとに次の日時を出す', [...a.$('cron-next').children].map((x) => x.querySelector('code').textContent), ['0 9 * * 1 a', '30 2 * * * b']);
cronType('ls -l');
ok('コマンドだけなら、cron の行として読めないと出す', /cron の行として読めません/.test(a.$('cron-error').textContent) && a.$('cron-box').hidden);
cronType('60 9 * * * ls');
ok('時刻の誤り', /0 から 59 まで/.test(a.$('cron-error').textContent));
a.$('cron-examples').querySelector('button').click();
ok('cron の例', /^0 9 /.test(a.$('cron-lines').value) && a.$('cron-error').hidden);
a.$('cron-clear').click();
ok('cron の行を消す', a.$('cron-lines').value === '' && a.$('cron-body').hidden && !a.$('cron-empty').hidden);
{ const r = a.d.querySelector('input[name="tab"][value="command"]'); r.checked = true; r.dispatchEvent(new a.w.Event('change', { bubbles: true })); }
a.type('ls');
is('普通のコマンドに戻す', [a.$('meaning-body').hidden, a.$('meaning-cron').hidden, a.$('error').hidden], [false, true, true]);
ok('例は、シェルに打って動くものだけ', !a.w.CommandExamples.some((x) => a.w.CommandExplain.looksCron(x.cmd)));
a.type('ls　-l');
a.press('半角に直す', '#alerts');
is('全角の空白', a.cmd(), 'ls -l');
a.type('echo "<img src=x onerror=alert(1)>" # <b>');
ok('HTML として扱わない', !a.d.querySelector('#meaning-body img, #command-view img, #tree b'));
is('動作中の例外', a.errors, []);

// ---------- 保存と共有 ----------
a = open('https://example.test/index.html#c=ls+-l+%7C+wc');
is('共有 URL を開く', a.cmd(), 'ls -l | wc');
a = open('https://example.test/index.html', 'df -h');
is('読み込み直しても残る', a.cmd(), 'df -h');
a = open('https://example.test/index.html', '');
is('空で開くと、組み立てる欄を出す', a.$('board').dataset.view, 'build');
is('動作中の例外（2）', a.errors, []);

// ---------- エイリアス ----------
a = open();
const savedAliases = () => JSON.parse(a.w.localStorage.getItem('linux-command-builder-aliases'));
const register = (name, text) => { a.$('alias-name').value = name; a.$('alias-body').value = text; a.$('alias-save').click(); };
a.type('gs -s | wc -l');
a.caret(1);
a.press('エイリアスとして登録する');
ok('登録する画面が開く', a.$('aliases').hasAttribute('open'));
is('名前が入っている', a.$('alias-name').value, 'gs');
a.$('alias-save').click();
ok('中身がないと登録しない', !a.$('alias-error').hidden && a.w.localStorage.getItem('linux-command-builder-aliases') === null);
register('gs', 'git status');
is('ローカルストレージに保存する', savedAliases(), [['gs', 'git status']]);
ok('入力欄のコマンドの説明に使う', /エイリアス gs を git status -s に置き換えて実行する/.test(a.summary()));
is('印', a.$('effect-badge').textContent, '変更は見つからず');
is('色分けの層と入力欄の文字', a.$('command-view').textContent, a.cmd());
a.caret(1);
a.press('中身のコマンドに置き換える');
is('置き換える', a.cmd(), 'git status -s | wc -l');
ok('置き換えたら、組み立てられる', a.box('-s'));
a.type('gs x');
a.press('エイリアスを直す');
is('直す画面', [a.$('alias-name').value, a.$('alias-body').value], ['gs', 'git status']);
register('g', 'git status -s');
is('名前も直せる', savedAliases(), [['g', 'git status -s']]);
register("alias la='ls -A'", '');
is('alias の行を名前の欄に貼る', savedAliases(), [['g', 'git status -s'], ['la', 'ls -A']]);
{
  // 同じオプションがいくつあっても、チェックを外せばすべて消える
  const b = open();
  b.type(`grep ${'-e a '.repeat(60)}f`);
  b.openMore();
  b.check('-e');
  is('60 個あるオプションをまとめて消す', b.cmd(), 'grep f');
  // 値を待っている欄は、同じ名前の別のコマンドに持ち越さない
  b.type('head a; head b');
  b.caret(2);
  b.check('-n');
  ok('値を入れる欄が開く', b.key('opt head -n 0') || b.box('-n').querySelector('input[type=text]'));
  b.caret(12);
  is('もう片方のコマンドでは開いていない', Boolean(b.box('-n').querySelector('input[type=text]')), false);
  // 貼り付けたときの $
  const paste = (text) => { const t = b.$('command'); b.type(''); const e = new b.w.Event('paste', { bubbles: true, cancelable: true }); Object.assign(e, { clipboardData: { getData: () => text } }); t.dispatchEvent(e); return b.cmd(); };
  is('行の先頭の $ を外す。ヒアドキュメントの中身はそのまま', paste('$ cat <<EOF > a\n$ ls\nEOF\n$ pwd\n'), 'cat <<EOF > a\n$ ls\nEOF\npwd');
  // 大きすぎて残せないときに、前のものを残さない
  b.type('ls first');
  const proto = Object.getPrototypeOf(b.w.sessionStorage);
  const real = proto.setItem;
  proto.setItem = () => { throw new Error('QuotaExceededError'); };
  b.type('ls second');
  await new Promise((r) => setTimeout(r, 400));
  proto.setItem = real;
  is('残せなかったときは、古いものも消す', b.w.sessionStorage.getItem('linux-command-builder'), null);
  is('誤りなし（まとめて消すほか）', b.errors, []);
}
// タグの書き方が変わっても、ローカル版にまとめられる
{
  const odd = html0.replace(/<script src="([^"]+)"><\/script>/g, '<script defer data-x=1 src="./$1?v=2"></script>').replace('<link rel="stylesheet" href="style.css">', "<link href='style.css' rel='stylesheet' />").replace('</body>', '<script defer src="https://static.example.com/beacon.js"></script></body>');
  is('まとめるファイル', LocalHtml.filesIn(odd), LocalHtml.filesIn(html0));
  is('まとめた結果', LocalHtml.build(odd, Object.fromEntries(LocalHtml.filesIn(html0).map((f) => [f, read(f)]))).replace(/\s+/g, ' ').replace(' </body>', '</body>'), html.replace(/\s+/g, ' ').replace(' </body>', '</body>'));
}
a.$('aliases-paste').value = "# メモ\nalias la='ls -a'\nalias up='sudo apt update'\nexport A=1";
a.$('aliases-paste-add').click();
is('まとめて登録', savedAliases(), [['g', 'git status -s'], ['la', 'ls -a'], ['up', 'sudo apt update']]);
is('一覧', a.d.querySelectorAll('.alias-item').length, 3);
a.press('消す', '#aliases-list');
ok('知らせを、開いている画面の中に出す', a.$('aliases').contains(a.$('toast-area')));
is('消す', savedAliases().map((x) => x[0]), ['la', 'up']);
a.press('元に戻す', '#toast-area');
is('消したのを戻す', savedAliases().map((x) => x[0]), ['g', 'la', 'up']);
a.type("alias k='kubectl'");
ok('入力の alias の行を登録できる', !a.$('has-alias').hidden);
a.$('keep-alias').click();
is('登録した', savedAliases().pop(), ['k', 'kubectl']);
ok('登録したら、案内を消す', a.$('has-alias').hidden);
a.type('');
a.press('k', '.pick-list');
is('選ぶ欄にも出る', a.cmd(), 'k');
is('動作中の例外（エイリアス）', a.errors, []);
a = open('https://example.test/index.html', 'gs', '[["gs","git status"],["a b","x"],3,["x"]]');
ok('開き直しても使える', /git status/.test(a.summary()));
is('壊れたものは読み飛ばす', a.w.AliasApp.get().size, 1);
a = open('https://example.test/index.html', 'gs', 'こわれている');
is('読めないときも動く', [a.w.AliasApp.get().size, a.errors], [0, []]);

// ---------- 値の欄の細かい動き ----------
a = open();
a.type('sort < in.txt 2>&1');
a.press('ファイルに書き込む');
is('2>&1 のあるときに足した出力先', a.cmd(), 'sort < in.txt > out.txt 2>&1');
is('足した出力先の欄に移る', a.d.activeElement.value, 'out.txt');
a = open();
a.type('find . -name *.log');
{ const f = [...a.d.querySelectorAll('#build input[type=text]')].find((x) => x.value === '*.log'); a.fill(f, '*.logs'); }
is('囲んでいない * を、直したときに囲む', a.cmd(), "find . -name '*.logs'");
a = open();
a.type('eject -i on');
{ const s = [...a.d.querySelectorAll('#build select')].find((x) => x.value === 'on'); ok('要る値は、空に戻せない', s && s.options[0].disabled); }

a = open();
const sudoShown = () => [...a.d.querySelectorAll('#build button')].some((b) => b.textContent === 'sudo を付ける');
for (const [cmd, want] of [['cd /tmp', false], ['export A=1', false], ['f() { ls; }; f a', false], ['kill 1', true], ['ls', true]]) { a.type(cmd); if (cmd.includes('f a')) a.d.querySelector('[data-key="chain 1"]')?.click(); is(`sudo を付けるボタン（${cmd}）`, sudoShown(), want); }
a.type('if grep -q a b; then rm c; fi');
ok('条件の中のコマンドには、つなぐと条件の一部になると出す', /つないだコマンドも条件の一部/.test(a.$('build').textContent));
a.type(`${'('.repeat(20000)}ls`);
ok('入れ子が深すぎるときは、止まらずに知らせる', a.$('build') && !a.errors.length);

// ---------- いろいろな入力で止まらないか ----------
a = open();
// 出すもののない所に、null や undefined という字が出ていないか
const stray = () => { const w = a.d.createTreeWalker(a.d.body, 4); for (let n = w.nextNode(); n; n = w.nextNode()) if (/^(?:null|undefined|NaN|false|\[object .*\])$/.test(n.textContent.trim()) && n.parentElement.tagName !== 'CODE') return n.textContent; return ''; };
const samples = [...a.w.CommandExamples.map((x) => x.cmd), 'for i in 1 2; do echo $i; done > f', 'cat <<EOF\na $x\nEOF', 'if [ -f a ]; then rm a; fi', "sh -c \"echo \\\"a\\\"\"", 'x() { ls; }; x', '(cd a && ls) | wc', '[[ $a == b* ]] && echo y', '((i++))', 'A=1 B=2 env', 'time ls', '! grep x y', 'ls &', 'echo $(ls | wc -l) `pwd`', 'dd if=/dev/zero of=a bs=1M count=1', 'ps aux', 'kill -9 12', 'openssl req -x509 -newkey rsa:2048 -nodes -keyout k -out c'];
for (const s of samples) {
  a.type(s);
  a.openMore();
  is(`余計な字（${s.slice(0, 30)}）`, stray(), '');
  is(`色分けの層の文字（${s.slice(0, 30)}）`, a.$('command-view').textContent.replace(/ $/, ''), s.replace(/ $/, ''));
  for (let k = 0; k < s.length; k += 5) a.type(s.slice(0, k));
}
for (const n of a.w.CommandDict.COMMANDS.keys()) { a.type(n); a.openMore(); }
is('いろいろな入力での例外', a.errors.slice(0, 3), []);

// コマンド置換の範囲に色を付け、始まりと終わりの記号に印を付ける
const colored = (el, cls) => [...el.querySelectorAll(cls)].map((x) => x.textContent);
a.type('tar czf b`date`.gz `basename \\`pwd\\``');
is('入力欄の、範囲の始まりと終わり', colored(a.$('command-view'), '.edge'), ['`', '`', '`', '\\`', '\\`', '`']);
is('説明の、範囲の始まりと終わり', colored(a.d.querySelector('.summary .in-sub1 .step-link'), '.sub1'), ['`', 'date', '`']);
is('詳しくの枠', [...a.d.querySelectorAll('.tree .in-sub1 > .row .src')].map((x) => x.textContent), ['`date`', '`basename \\`pwd\\``']);
is('入れ子の枠', [...a.d.querySelectorAll('.tree .in-sub2 > .row .src')].map((x) => x.textContent), ['\\`pwd\\`']);
a.type("awk '{print $(NF)}' a");
is('置換でない $( )', colored(a.d.body, '.edge'), []);

// ---------- Tab キーでの補完 ----------
{
  const x = open();
  const t = x.$('command');
  const box = () => x.d.querySelector('.complete');
  const rows = () => (box().hidden ? null : [...box().querySelectorAll('li')].map((r) => r.querySelector('code').textContent));
  // 既定の動き（次の欄へ移る）を止めたかを返す
  const key = (k, init = {}) => !t.dispatchEvent(new x.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
  const tab = (init) => key('Tab', init);
  x.type('gre');
  is('Tab で補う', [tab(), x.cmd(), rows()], [true, 'grep ', null]);
  x.press('元に戻す', '#tab-command .head-tools');
  is('元に戻す', x.cmd(), 'gre');
  x.type('git ch');
  is('共通の所まで補って、候補を出す', [tab(), x.cmd(), rows().includes('checkout')], [true, 'git che', true]);
  is('Tab で候補を選ぶ', [tab(), box().querySelector('[aria-selected="true"] code').textContent, x.cmd()], [true, 'check-ignore', 'git che']);
  is('Tab と Shift+Tab で動く', [tab(), tab({ shiftKey: true }), key('ArrowDown'), box().querySelector('[aria-selected="true"] code').textContent], [true, true, true, 'checkout']);
  is('選んでいるものを伝える', x.$(t.getAttribute('aria-activedescendant')).querySelector('code').textContent, 'checkout');
  is('Enter で入れる', [key('Enter'), x.cmd(), rows()], [true, 'git checkout ', null]);
  // 語の途中で補ったときは、カーソルの後ろの同じ文字を重ねない
  x.type('git checkout main'); x.caret(9);
  is('語の途中で、候補を選ぶ', [tab(), key('ArrowDown'), key('ArrowDown'), key('Enter'), x.cmd(), t.selectionStart], [true, true, true, true, 'git checkout main', 13]);
  x.type('grep a'); x.caret(3);
  is('語の途中で、1 つに決まる', [tab(), x.cmd(), t.selectionStart], [true, 'grep a', 5]);
  // | の所で Tab を押し、候補が 2 つ以上あれば name を選んだときの、欄の文字とカーソルの位置
  const at = (/** @type {string} */ text, /** @type {string} */ name) => {
    x.type(text.replace('|', '')); x.caret(text.indexOf('|')); tab();
    const li = name && rows() && [...box().querySelectorAll('li')].find((r) => r.querySelector('code').textContent.split(/[ 、]/).includes(name));
    if (li) li.click();
    return `${x.cmd().slice(0, t.selectionStart)}|${x.cmd().slice(t.selectionStart)}`;
  };
  is('続けて書いたオプションの途中', ['ls -l|a', 'ls -|la', 'ls -|h', 'ls -l|a /tmp'].map((s) => at(s, '-l')), ['ls -la|', 'ls -la|', 'ls -lh|', 'ls -la| /tmp']);
  is('選んだものと違う文字が、後ろにあるとき', [at('git sta|sh', 'status'), at('git che|ck-ignore x', 'checkout'), at('ls --col|or=auto', ''), at('echo ${HO|ME}', 'HOME'), at('cat /et|c/hosts', ''), at('gre|file', '')], ['git status |', 'git checkout |x', 'ls --color|=auto', 'echo ${HOME}|', 'cat /etc/|hosts', 'grep|file']);
  x.type('git ch'); tab();
  x.type('git chec');
  is('続けて打つと絞り込む', rows(), ['check-ignore', 'checkout', 'checkout-index']);
  [...box().querySelectorAll('li')][1].click();
  is('押して入れる', [x.cmd(), rows()], ['git checkout ', null]);
  x.type('git ch'); tab();
  is('Esc で閉じる', [key('Escape'), rows(), x.cmd()], [true, null, 'git che']);
  is('Esc のあとの Tab は、次の欄へ移る', tab(), false);
  x.type('git status'); t.blur(); t.focus();
  is('Tab で通り過ぎるとき', tab(), false);
  x.type('');
  is('空の欄', tab(), false);
  x.type('gti');
  is('候補がないとき', [tab(), rows(), box().querySelector('.complete-count').textContent], [true, [], '「gti」で始まるコマンドは、このツールの一覧にはありません']);
  x.type('gti s');
  is('打つと消える', rows(), null);
  x.type('git sta -s'); x.caret(7);
  is('途中の語でも出す', [tab(), x.cmd(), rows()], [true, 'git sta -s', ['stash', 'status']]);
  tab(); tab(); key('Enter');
  is('後ろの空白は足さない', [x.cmd(), t.selectionStart], ['git status -s', 11]);
  x.type('git ch'); tab(); x.caret(0);
  is('カーソルを動かすと閉じる', rows(), null);
  x.type('ls --col'); x.press('候補', '.head-tools');
  is('ボタンでも出せる', [x.cmd(), x.d.activeElement === t], ['ls --color', true]);
  is('IME の変換中', (() => { x.type('gre'); return [tab({ isComposing: true }), x.cmd()]; })(), [false, 'gre']);
  is('補完で起きたエラー', x.errors, []);
}

// ---------- マウスを乗せた所の種類 ----------
{
  const x = open();
  const tip = () => { const t = x.d.querySelector('.kind-tip'); return t && !t.hidden ? [t.firstChild.textContent, t.children[1].hidden ? '' : t.children[1].textContent] : null; };
  const send = (el, type, at, init = {}) => { const e = new x.w.MouseEvent(type, { bubbles: true, clientX: at * 10 + 5, clientY: 5 }); Object.assign(e, { pointerType: 'mouse' }, init); el.dispatchEvent(e); };
  const frame = () => new Promise((r) => { x.w.requestAnimationFrame(() => setTimeout(r, 0)); });
  const over = async (el, at, init) => { send(el, 'pointermove', at, init); await frame(); return tip(); };
  const t = x.$('command');
  x.type('for h in web1; do ssh "$h" ls -l; done');
  is('コマンド', await over(t, 19), ['コマンド', '別のマシンに安全につないで、操作する']);
  {
    const usage = x.d.querySelector('.kind-tip .kind-usage');
    ok('吹き出しに、使用例を 1 つ出す', !usage.hidden && /^ssh /.test(usage.querySelector('code').textContent));
    await over(t, 4);
    ok('例のないものには、使用例の行を出さない', usage.hidden);
    await over(t, 19);
  }
  is('枠は、その語の幅', x.d.querySelector('.kind-marks i').getAttribute('style'), 'left:179px;top:-1px;width:32px;height:22px');
  is('入力欄の文字と同じ所に置く', x.d.querySelector('.kind-layer').parentElement.className, 'editor command-editor');
  {
    // iPhone でキーボードが出て、画面全体が上にずれたとき
    const from = x.w.Range.prototype.getClientRects;
    const rect = x.w.Element.prototype.getBoundingClientRect;
    x.w.Range.prototype.getClientRects = function () { return from.call(this).map((r) => ({ ...r, top: r.top - 150, bottom: r.bottom - 150 })); };
    x.w.Element.prototype.getBoundingClientRect = function () { return { ...rect.call(this), left: 0, top: -150 }; };
    x.d.dispatchEvent(new x.w.Event('scroll'));
    is('画面がずれても、枠は動かない', x.d.querySelector('.kind-marks i').getAttribute('style'), 'left:179px;top:-1px;width:32px;height:22px');
    Object.assign(x.w.Range.prototype, { getClientRects: from });
    x.w.Element.prototype.getBoundingClientRect = rect;
  }
  is('変数', await over(t, 24), ['変数', 'h の値']);
  is('文字列', await over(t, 10), ['文字列', '変数 h に、1 つずつ入れる値']);
  is('オプション', (await over(t, 31))[0], 'オプション');
  is('行のすき間', (send(t, 'pointermove', 19, {}), t.dispatchEvent(Object.assign(new x.w.MouseEvent('pointermove', { bubbles: true, clientX: 195, clientY: 22 }), { pointerType: 'mouse' })), await frame(), tip()[0]), 'コマンド');
  is('空白では消える', await over(t, 3), null);
  await over(t, 19);
  t.dispatchEvent(new x.w.KeyboardEvent('keydown', { key: 'a', bubbles: true }));
  is('打つと消える', tip(), null);
  is('文字を選んでいる間は出さない', await over(t, 19, { pointerType: 'mouse' }) && (Object.defineProperty(x.w.MouseEvent.prototype, 'buttons', { value: 1, configurable: true }), await over(t, 24)), null);
  delete x.w.MouseEvent.prototype.buttons;
  const code = [...x.d.querySelectorAll('#summary code')];
  is('説明の中の web1', await over(code.find((c) => c.textContent === 'web1'), 0), ['文字列', '変数 h に、1 つずつ入れる値']);
  is('説明の中の h', (await over(code.find((c) => c.textContent === 'h'), 0))[0], '変数');
  const src = [...x.d.querySelectorAll('#tree .src')].find((c) => c.textContent === '"$h"');
  is('「詳しく」のコード', await over(src, 1), ['変数', 'h の値']);
  send(x.$('tab-command'), 'pointerleave', 0);
  is('外に出ると消える', tip(), null);
  // 指
  send(t, 'pointerdown', 19, { pointerType: 'touch' }); send(t, 'pointermove', 19, { pointerType: 'touch' }); await frame();
  is('指で触れただけでは出さない', tip(), null);
  send(t, 'click', 19);
  is('指で押すと出る', tip()[0], 'コマンド');
  send(x.d.body, 'pointerdown', 0, { pointerType: 'touch' });
  is('ほかを押すと消える', tip(), null);
  // オンとオフ
  const box = x.$('kinds-on');
  const off = () => x.d.documentElement.classList.contains('kinds-off');
  is('はじめはオン', [box.checked, off()], [true, false]);
  await over(t, 19);
  box.click();
  is('オフにすると、出ているものも消える', [box.checked, off(), tip(), x.d.querySelectorAll('.kind-marks i').length], [false, true, null, 0]);
  is('オフでは、マウスを乗せても出ない', await over(t, 24), null);
  send(t, 'pointerdown', 19, { pointerType: 'touch' }); send(t, 'click', 19);
  is('オフでは、指で押しても出ない', tip(), null);
  is('オフを覚える', x.w.localStorage.getItem('linux-command-builder-kinds'), 'off');
  const y = open(undefined, undefined, undefined, 'off');
  is('開き直してもオフ', [y.$('kinds-on').checked, y.d.documentElement.classList.contains('kinds-off')], [false, true]);
  box.click();
  is('オンに戻すと、また出る', [(await over(t, 19))[0], off(), x.w.localStorage.getItem('linux-command-builder-kinds')], ['コマンド', false, null]);
  is('種類の表示で起きたエラー', [...x.errors, ...y.errors], []);
}

console.log(`画面: ${count} 件`);
console.log(bad ? `${bad} 件が違う` : 'すべて合っている');
process.exit(bad ? 1 : 0);
})();
