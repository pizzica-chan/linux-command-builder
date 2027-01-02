/* 「スクリプト」のタブの動きを jsdom で確かめる。使い方: NODE_PATH=（jsdom のある node_modules） node tools/test/ui-script.js */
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
const html0 = read('index.html');
const html = w0.window.LocalHtml.build(html0, Object.fromEntries(w0.window.LocalHtml.filesIn(html0).map((f) => [f, read(f)])));

function open(store = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => { if (!/not implemented/i.test(e.message)) errors.push(e.message + (e.detail ? ` ${e.detail.stack || e.detail}` : '')); });
  const dom = new JSDOM(html, {
    url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.scrollTo = () => {};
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
      w.Element.prototype.getBoundingClientRect = function () { return this.classList.contains('ln') ? { top: top(this), bottom: top(this) + 20, left: 0, right: 900 } : { top: 0, bottom: 900, left: 0, right: 900 }; };
      w.performance.now = () => 0; // 図は、読むのが遅いと手が止まってから描く。ここではいつもすぐに描かせる
      w.Element.prototype.scrollIntoView = function () { w.lastSeen = this; };
      for (const [k, v] of Object.entries(store)) w.sessionStorage.setItem(k, v);
    },
  });
  const { window: w } = dom;
  const d = w.document;
  const $ = (id) => d.getElementById(id);
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const area = () => d.querySelector('#script-editors textarea');
  const all = (sel) => [...d.querySelectorAll(sel)];
  return {
    w, d, $, errors, fire, area, all,
    tab(name) { const r = d.querySelector(`input[name="tab"][value="${name}"]`); r.checked = true; fire(r, 'change'); },
    type(text) { area().value = text; fire(area(), 'input'); },
    press(text, inside = 'body') { const b = all(`${inside} button`).find((x) => x.textContent.includes(text) && !x.closest('[hidden]')); if (!b) throw new Error(`ボタンがない: ${text}`); b.click(); return b; },
    flow: () => $('script-flow').textContent,
  };
}

let a = open();
ok('はじめは「コマンド」のタブ', !a.$('tab-command').hidden && a.$('tab-script').hidden);
a.tab('script');
ok('「スクリプト」のタブに切り替わる', a.$('tab-command').hidden && !a.$('tab-script').hidden);
ok('はじめは、案内が出る', !a.$('script-empty').hidden && a.$('script-result').hidden);

// ---------- 流れ ----------
a.type('#!/bin/bash\n# backup.sh 毎日のバックアップ\n\nset -e\nif [ -f a ]; then\n  rm a\nelse\n  echo no\nfi\n');
is('コメントの名前を、スクリプトの名前にする', a.$('script-name').value, 'backup.sh');
ok('案内が消えて、図が出る', a.$('script-empty').hidden && !a.$('script-result').hidden);
ok('分かれ道の問い', /a が普通のファイルとして存在するか/.test(a.flow()));
is('分かれた先', a.all('.branch-head').map((x) => x.textContent), ['はい', 'いいえ']);
ok('変更の印', a.all('#script-flow .box.change').length === 1);
ok('シェルの名前', /bash で動かす/.test(a.$('script-summary').textContent));
ok('説明のコメント', /毎日のバックアップ/.test(a.$('script-summary').textContent));
ok('変更が起きる所の一覧', /変更が起きる所（1 か所）/.test(a.$('script-summary').textContent) && /6 行目/.test(a.$('script-summary').textContent));
ok('色分けの層の行の数が同じ', a.all('.script-view .ln').length === a.area().value.split('\n').length);

is('if などの語に色が付く', a.all('.script-view .tok-key').map((x) => x.textContent), ['if', 'then', 'else', 'fi']);

// 箱を押すと、スクリプトの行に印が付く
a.all('#script-flow .box.change')[0].click();
is('印の付いた行', a.all('.script-view .hl').map((x) => x.textContent), ['  rm a']);
a.all('#script-summary .facts.change .jump-row')[0].click();
ok('一覧から図の箱へ移る', a.w.lastSeen.matches('.box.change'));

// 「コマンド」のタブで詳しく見る
a.all('#script-flow .box.change .detail')[0].click();
ok('「コマンド」のタブが開く', !a.$('tab-command').hidden);
is('押したコマンドが入る', a.$('command').value, 'rm a');
ok('戻るボタンが出る', !a.$('back-to-script').hidden);
a.$('back-to-script').click();
ok('図に戻る', !a.$('tab-script').hidden && a.$('back-to-script').hidden);

a.type('rm a\\;\n rm b &\nls');
a.all('#script-flow .detail')[0].click();
is('\\; の ; は残す', a.$('command').value, 'rm a\\;');
a.$('back-to-script').click();
a.all('#script-flow .detail')[1].click();
is('裏で動かす & は残す', a.$('command').value, 'rm b &');
a.$('back-to-script').click();

// ---------- 関数 ----------
a.type('# x\nhello() {\n  echo hi\n}\nhello\nnone() { ls; }\n');
ok('関数の欄', a.all('#script-funcs .func').length === 2);
ok('呼ばれている数', /1 か所から呼んでいる/.test(a.$('script-funcs').textContent) && /呼ばれていない/.test(a.$('script-funcs').textContent));
let b = a.press('関数 hello の中身を見る');
ok('その場で中身が開く', b.getAttribute('aria-expanded') === 'true' && /hi と表示する/.test(b.nextElementSibling.textContent));
a.type(`${a.area().value}\necho end`);
ok('書き足しても、開いたまま', a.all('.call-button')[0].getAttribute('aria-expanded') === 'true');
a.type('f() { ls; }\nf\nf() { rm x; }\nf\nf\n');
is('同じ名前の関数を 2 つ作ったとき', a.all('#script-funcs .func summary').map((x) => x.textContent), ['関数 f1 か所から呼んでいる', '関数 f変更あり2 か所から呼んでいる']);
a.type('f() { f; }\nf\n');
a.press('関数 f の中身を見る');
ok('自分を呼ぶ関数でも止まらない', /呼び直します/.test(a.flow()));

// ---------- つながり ----------
a.type('#!/bin/bash\nsource ./lib.sh\nhi\n./sub.sh a\nbash "$X"\n');
ok('つながりの図が出る', !a.$('script-map-card').hidden);
is('まだない相手', a.all('.script-node.missing b').map((x) => x.textContent), ['lib.sh', 'sub.sh', '$X']);
is('線の種類', a.all('#script-map li').map((x) => x.className), ['', 'source', 'run', 'run']);
a.all('.script-node.missing')[0].click();
is('押すと、その名前の欄ができる', a.$('script-name').value, 'lib.sh');
a.type('hi() { touch /tmp/x; }\n');
a.all('#script-files .chip')[0].click();
ok('読み込んだ側の関数も分かる', /関数 hi を動かす/.test(a.flow()));
ok('呼んだ先の変更も、印になる', a.all('#script-flow .box').some((x) => /関数 hi/.test(x.textContent) && /変更あり/.test(x.textContent)));
a.press('関数 hi（lib.sh） の中身を見る');
ok('ほかのスクリプトの関数の中身', /\/tmp\/x/.test(a.flow()));
a.press('lib.sh の中身を見る');
is('スクリプトの一覧', a.all('#script-files .chip').map((x) => x.textContent), ['backup.sh', 'lib.sh', '＋ スクリプトを足す'].map((x, k) => (k ? x : a.$('script-name').value)));

// 名前を変えると、つながりも変わる
a.all('#script-files .chip')[1].click();
a.$('script-name').value = 'other.sh';
a.fire(a.$('script-name'), 'input');
ok('名前を変えると、つながりが切れる', a.all('.script-node.missing b').some((x) => x.textContent === 'lib.sh'));
a.press('この 1 本を消す');
ok('1 本を消す', a.all('#script-files .chip').length === 2);
a.press('元に戻す', '.toast');
ok('消したものを戻す', a.all('#script-files .chip').length === 3);

// ---------- 残しておく ----------
const kept = { 'linux-command-builder-script': a.w.sessionStorage.getItem('linux-command-builder-script'), 'linux-command-builder-tab': 'script' };
const c = open(kept);
ok('読み込み直しても残る', c.all('#script-files .chip').length === 3 && !c.$('tab-script').hidden);
is('壊れた保存でも動く', open({ 'linux-command-builder-script': '{"files":[1]}' }).errors, []);

// ---------- 例 ----------
a.press('すべて消す', '#script-input');
ok('すべて消すと案内に戻る', !a.$('script-empty').hidden);
a.press('元に戻す', '.toast');
ok('消したものが戻る', a.$('script-empty').hidden);
for (const e of a.w.ScriptExamples) {
  a.press(e.name, '#script-examples');
  is(`例「${e.name}」に、構文の誤りがない`, a.$('script-error').hidden, true);
  is(`例「${e.name}」の本数`, a.all('#script-files .chip').length - 1, e.files.length);
  ok(`例「${e.name}」に、説明のないコマンドがない`, !/説明はまだありません/.test(a.flow()));
}

// ---------- 引数の使われ方 ----------
a.press('すべて消す', '#script-input');
a.type('log() { echo "$(date +%F) $*"; }\nsave() { cp "$1" "$2"; }\nV=$1\nlog "$V を入れます"\nsave a /b');
is('関数の引数の使い道が出る', a.all('#script-funcs .params dl').map((x) => x.textContent), ['全部 $*表示する文に入れる', '1 番目 $1cp に渡す2 番目 $2cp に渡す']);
is('スクリプトの引数の使い道が出る', a.all('#script-summary .params dl').map((x) => x.textContent), ['1 番目 $1変数 V に入れて使う']);
is('渡した値の行き先が出る', a.all('#script-flow .passes li').map((x) => x.textContent), ['"$V を入れます" は、中では $*（受け取った引数の全部）になる。使い道: 表示する文に入れる', 'a は、中では $1（1 番目の引数）になる。使い道: cp に渡す', '/b は、中では $2（2 番目の引数）になる。使い道: cp に渡す']);

// ---------- 「コマンド」のタブに、スクリプトを貼ったとき ----------
a.tab('command');
const cmd = (t) => { a.$('command').value = t; a.fire(a.$('command'), 'input'); };
cmd('ls -l');
ok('普通のコマンドでは案内しない', a.$('looks-script').hidden);
cmd('#!/bin/sh\necho a\n');
ok('スクリプトなら案内する', !a.$('looks-script').hidden);
a.$('to-script').click();
is('スクリプトのタブに渡る', a.area().value, '#!/bin/sh\necho a\n');

// ---------- 書きかけや変わったもの ----------
for (const t of ['if', 'if true; then', 'case $x in', 'case $x in a)', 'for', 'while read x; do', 'f() {', '}', ')', 'a |', 'cat <<E\nabc', '((', '[[ a', "'", '"$(', 'case a in a) x;; esac | while read y; do z; done > q &', 'f() ( a )', 'function g { b; }; g & wait', 'a && b || { c; d; }', 'until x; do y; done', 'select a in 1 2; do echo $a; done', 'for ((i=0;i<3;i++)); do echo $i; done', '! grep a b && c', 'time ls', 'if a; then :; elif b; then :; fi', '# だけ', '\\', '日本語', 'x=1 # a\n# b\n\n# c\ny=2 # d']) {
  a.type(t);
  is(`「${t}」で止まらない`, a.errors.splice(0), []);
}
// ---------- マウスを乗せた所の種類 ----------
{
  const x = open();
  x.tab('script');
  x.type('#!/bin/bash\nH=web1\n\nfor h in web1 web2; do\n  scp "$H" "$h":/tmp/\ndone\n');
  const tip = () => { const t = x.d.querySelector('.kind-tip'); return t && !t.hidden ? [t.firstChild.textContent, t.children[1].textContent] : null; };
  const press = (el, at, line = 0) => {
    for (const type of ['pointerdown', 'click']) el.dispatchEvent(Object.assign(new x.w.MouseEvent(type, { bubbles: true, clientX: at * 10 + 5, clientY: line * 20 + 5 }), { pointerType: 'touch' }));
    return tip();
  };
  is('1 行目', press(x.area(), 3), ['コメント', 'このスクリプトを動かすシェルを決める行']);
  is('変数の名前', press(x.area(), 0, 1), ['変数', 'H に値を入れる']);
  is('変数の値', press(x.area(), 3, 1), ['文字列', '変数 H に入れる値']);
  is('for の値', press(x.area(), 15, 3), ['文字列', '変数 h に、1 つずつ入れる値']);
  is('空の行', press(x.area(), 0, 2), null);
  const code = x.all('#script-flow .code').find((c) => /^scp/.test(c.textContent));
  is('図のコードのコマンド', press(code, 0), ['コマンド', x.w.CommandDict.get('scp').sum]);
  is('図のコードの変数', press(code, 5), ['変数', 'H の値']);
  is('図の説明の中のコード', press(x.all('.loop-head code').find((c) => c.textContent === 'web2'), 0), ['文字列', '変数 h に、1 つずつ入れる値']);
  is('種類の表示で起きたエラー', x.errors, []);
}

// ---------- Tab キーでの補完 ----------
{
  const x = open();
  x.tab('script');
  const box = () => x.$('script-area').querySelector('.complete');
  const rows = () => (box().hidden ? null : [...box().querySelectorAll('li code')].map((r) => r.textContent));
  // 既定の動き（次の欄へ移る）を止めたかを返す
  const key = (k, init = {}) => !x.area().dispatchEvent(new x.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
  // | の所にカーソルを置いて Tab を押したあとの、欄の文字とカーソルの位置
  const tab = (text) => {
    const t = x.area();
    x.type(text.replace('|', ''));
    t.focus();
    t.setSelectionRange(text.indexOf('|'), text.indexOf('|'));
    key('Tab');
    return `${t.value.slice(0, t.selectionStart)}|${t.value.slice(t.selectionStart)}`;
  };
  is('行の途中の Tab は、補完', tab('if true; then\n  gre|\nfi\n'), 'if true; then\n  grep |\nfi\n');
  is('図も新しくなる', /grep/.test(x.flow()), true);
  is('行の頭の Tab は、字下げ', [tab('if true; then\n|\nfi'), tab('if true; then\n  |ls\nfi'), rows()], ['if true; then\n  |\nfi', 'if true; then\n    |ls\nfi', null]);
  is('候補が 2 つ以上', [tab('set -e\ngit ch|\nls\n'), rows().includes('checkout')], ['set -e\ngit che|\nls\n', true]);
  is('一覧は、カーソルの行のすぐ下', box().style.top, '44px');
  is('選んで入れる', [key('Tab'), key('ArrowDown'), x.$(x.area().getAttribute('aria-activedescendant')).querySelector('code').textContent, key('Enter'), x.area().value, rows()], [true, true, 'checkout', true, 'set -e\ngit checkout \nls\n', null]);
  is('決めた変数', tab('FOO_DIR=/tmp\nls "$FOO|"'), 'FOO_DIR=/tmp\nls "$FOO_DIR|"');
  is('作った関数', tab('find_all() {\n  ls\n}\nfind_|'), 'find_all() {\n  ls\n}\nfind_all |');
  {
    x.type('if a\n  b\n\nc\nd');
    const t = x.area();
    const pick = (from, to, init) => { t.focus(); t.setSelectionRange(from, to); const stopped = key('Tab', init); return [stopped, t.value, t.selectionStart, t.selectionEnd]; };
    is('選んだ行の字下げ', pick(1, 11), [true, '  if a\n    b\n\n  c\nd', 0, 17]);
    is('字下げを戻す', pick(0, 17, { shiftKey: true }), [true, 'if a\n  b\n\nc\nd', 0, 11]);
    is('戻すものがないとき', pick(1, 3, { shiftKey: true }), [true, 'if a\n  b\n\nc\nd', 1, 3]);
    is('行の頭まで選んだときは、その行を入れない', pick(0, 5)[1], '  if a\n  b\n\nc\nd');
    key('Escape');
    is('Esc のあとは、選んでいても次の欄へ', pick(0, 5)[0], false);
  }
  {
    const same = ['cat <<EOF\n|\nEOF', 'cat <<EOF\na\n|EOF', 'cat <<-E\n\ta\n|\n\tE\n', "python3 - <<'E'\n|x = 1\nE", "x='a\n|\n'", 'x="a\n|b"', "x='a\n|", 'cat <<E\n|', "x='it\n  |'"];
    is('文字列と <<EOF の中の Tab は、何も入れない', same.map(tab), same);
    is('その外と、$( ) の中は、字下げ', [tab('cat <<E\na\nE\n|'), tab('x="$(\n|\n)"'), tab("x='a'\n|"), tab("# it's\n|")], ['cat <<E\na\nE\n  |', 'x="$(\n  |\n)"', "x='a'\n  |", "# it's\n  |"]);
    const t = x.area();
    const all = (text, init) => { x.type(text); t.focus(); t.setSelectionRange(0, text.length); key('Tab', init); return t.value; };
    is('選んだ行の字下げでも、中の行は動かさない', all("if a\ncat <<E\nb\nE\nx='c\nd'\nfi"), "  if a\n  cat <<E\nb\nE\n  x='c\nd'\n  fi");
    is('字下げを戻すときも', all("  cat <<E\n  b\nE\n  ls", { shiftKey: true }), 'cat <<E\n  b\nE\nls');
  }
  is('空の欄の Tab は、字下げ', tab('|'), '  |');
  is('構文の言葉', [tab('if ls; th|\n'), tab('for f in a; do\n  ls\ndon|')], ['if ls; then|\n', 'for f in a; do\n  ls\ndone|']);
  is('コメントの中', [tab('# gre|'), rows()], ['# gre|', []]);
  is('Esc のあとの Tab は、次の欄へ移る', [key('Escape'), rows(), key('Tab')], [true, null, false]);
  tab('git ch|');
  x.press('スクリプトを足す');
  is('別のスクリプトに移ると、一覧を閉じる', rows(), null);
  is('別のスクリプトに移ると、新しい欄で補完する', [tab('sudo systemctl rest|'), x.all('#script-files .chip').length], ['sudo systemctl restart |', 3]);
  tab('git ch|'); key('Escape');
  x.press('候補', '#script-input');
  is('ボタンでも出せる', [rows().includes('cherry'), x.d.activeElement === x.area()], [true, true]);
  const ids = x.all('[id]').map((e) => e.id);
  is('id が重ならない', ids.filter((v, i) => ids.indexOf(v) !== i), []);
  is('補完で起きたエラー', x.errors, []);
}

{
  const wrap = a.$('script-wrap');
  const box = a.$('script-editors');
  const had = [wrap.checked, box.classList.contains('nowrap')];
  wrap.click();
  const off = [box.classList.contains('nowrap'), a.area().style.width !== ''];
  wrap.click();
  is('長い行を折り返すかを選べる', [had, off, box.classList.contains('nowrap'), a.area().style.width], [[true, false], [true, true], false, '']);
}
is('エラーが出ていない', [...a.errors, ...c.errors], []);
a.type('setopt auto_cd\n{ make } always { rm -f a }\n');
ok('zsh の書き方として読んだことを出す', /zsh の書き方として読みました/.test(a.$('script-summary').textContent));
ok('always の図', /最後に必ず実行する/.test(a.flow()));

console.log(`スクリプトの画面: ${count} 件\n${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
process.exit(bad ? 1 : 0);
