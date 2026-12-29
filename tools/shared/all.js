/*
 * 環境を足さずに動くテストを、まとめて動かす。GitHub でも、push のたびにこれが動く。
 *   node tools/shared/all.js
 * 動かすテストの一覧は app.js に書く。jsdom などが要るテストは入れない
 */
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..', '..');
const tests = ['tools/shared/warnings.js', 'tools/shared/memo.js', 'tools/shared/agree.js', ...require('./app.js').tests];
/** @type {string[]} */
const bad = [];
for (const t of tests) {
  const from = Date.now();
  const got = spawnSync(process.execPath, [t], { cwd: root, encoding: 'utf8', timeout: 5 * 60 * 1000, maxBuffer: 1 << 28 });
  const lines = `${got.stdout}${got.stderr}`.trim().split('\n');
  const ok = got.status === 0;
  console.log(`${ok ? '合格' : '失敗'} ${t}（${((Date.now() - from) / 1000).toFixed(1)} 秒）${ok ? lines[lines.length - 1] : ''}`);
  if (ok) continue;
  bad.push(t);
  // 違いの数がまとめて出るのは終わりのほうなので、後ろを残す
  console.log(lines.slice(-200).join('\n'));
  if (got.error) console.log(`最後まで動きませんでした: ${got.error.message}`);
}
// GitHub の画面の、いちばん上にも出す
if (bad.length && process.env.GITHUB_ACTIONS) console.log(`::error::落ちたテスト: ${bad.join('、')}`);
console.log(bad.length ? `${tests.length} 個のうち ${bad.length} 個が落ちた: ${bad.join('、')}` : `${tests.length} 個とも合格`);
process.exit(bad.length ? 1 : 0);
