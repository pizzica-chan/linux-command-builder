/*
 * 共有する画面のファイル（own.js のほかの dom.js、kind-app.js、local-html.js、style.css）が、このアプリで動くかを jsdom で確かめる。
 *   NODE_PATH=（jsdom のある node_modules） node tools/shared/screen.js
 * ローカル版を組み立てて開くので、ほかのファイルを読まずに動くことも確かめられる。試す入力は app.js に書く
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const app = require('./app.js');

const root = path.join(__dirname, '..', '..');
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0;
const ok = (/** @type {string} */ what, /** @type {any} */ v, /** @type {any} */ got = '') => { if (!v) { bad++; console.log(`違う: ${what} ${got}`); } };

/** @type {any} */
const w0 = {};
for (const f of ['own.js', 'local-html.js']) new Function('window', read(f))(w0);
const names = w0.LocalHtml.filesIn(read('index.html'));
for (const f of ['own.js', 'dom.js', 'kind-app.js', 'style.css', 'own.css']) ok(`index.html が ${f} を読み込む`, names.includes(f));
ok('own.js を、使う側より先に読み込む', ['local-html.js', 'dom.js', 'kind-app.js'].every((f) => names.indexOf('own.js') < names.indexOf(f)));
const html = w0.LocalHtml.build(read('index.html'), Object.fromEntries(names.map((/** @type {string} */ f) => [f, read(f)])));
ok('まとめた HTML が、ほかのファイルを読まない', !/<(?:script|link|img)[^>]+(?:src|href)="(?!data:)/.test(html));

const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => { if (!/not implemented/i.test(e.message)) errors.push(e.message); });
const dom = new JSDOM(html, {
  url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) { w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; }; },
});
const { window: w } = dom;
const { document: d } = w;

const wait = (/** @type {number} */ ms) => new Promise((done) => setTimeout(done, ms));
(async () => {
  await wait(50);
  ok('最後まで動く', d.documentElement.dataset.ready !== undefined);
  const input = d.querySelector('textarea');
  input.value = app.sample.src;
  input.dispatchEvent(new w.Event('input', { bubbles: true }));
  await wait(600);
  const page = d.body.textContent;
  for (const t of app.sample.shows) ok(`「${t}」が出る`, page.includes(t));
  for (const c of app.sample.colors) ok(`色 ${c} が付く`, d.querySelector(`.${c}`));
  // 知らせは、ボタンを選んでいる間は消えない
  let undone = false;
  w.Dom.toast('知らせ', () => { undone = true; });
  const button = d.querySelector('#toast-area button');
  ok('知らせに「元に戻す」が出る', button);
  button.focus();
  await wait(6200);
  ok('ボタンを選んでいる間は、知らせが残る', d.querySelector('#toast-area button'));
  button.click();
  ok('「元に戻す」が動く', undone && !d.querySelector('#toast-area button'));
  ok('例外が出ない', !errors.length, errors.join('\n'));
  console.log(bad ? `画面: ${bad} 件が違う` : '画面: すべて合っている');
  process.exit(bad ? 1 : 0);
})();
