/*
 * cron の表の行の読み方（fed-run.js の badCron と neverCron、cron.js の parseLine）を、本物の答えと比べる。
 *   node tools/test/crontab.js
 * crontab.tsv は、行（JSON の文字列）、Debian の cron 3.0pl1-184 の crontab -n の答え、cronie 1.7.1 の crontab -T の答え、
 * 受け付けても当てはまる時刻がなく、動かないか（cronie の load_entry が読んだ中身。Debian も同じ計算をする）。
 * どちらかが受け付けるものは、読めないと言わない。どちらも受け付けないのに言わないものは、下に並べたものだけ
 */
'use strict';
const fs = require('fs');
const path = require('path');
require('./load.js');
const { badCron, neverCron } = globalThis.FedRun;
const { parseLine } = globalThis.CronText;
const rows = fs.readFileSync(path.join(__dirname, 'crontab.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
// ほかの cron が受け付けるもの（@every_minute、?、~）と、書き方から決めきれないもの
const UNSURE = /[?~&]|^@(?:every|\d|Daily|DAILY)|^(?:\S+ ){0,4}(?:5\/10|-5|1\/2\/3|jan\/2|\(1\)|=5) |^- |^-99|^["']|\$t/;
let bad = 0, sure = 0, idle = 0;
const wrong = (/** @type {string} */ text, /** @type {string} */ why) => { bad++; console.log(`違う: ${text}（${why}）`); };
for (const [text, debian, cronie, never] of rows) {
  const line = JSON.parse(text), no = debian === '不可' && cronie === '不可', got = badCron(line);
  if (got) sure++;
  if (got && !no || !got && no && !UNSURE.test(line)) wrong(text, `本物は ${debian}、${cronie}。こちらは ${got ? '不可' : '可'}`);
  if (neverCron(line) !== (never === '動かない')) wrong(text, `本物は ${never || '動く'}`);
  if (never) idle++;
  // 直接貼った行も、同じ答えになるか
  const p = parseLine(line);
  if (p && p.six === undefined && !p.bad && (no || never)) wrong(text, '直接貼ると、正しい行として読む');
  if (p && p.bad && p.how && (p.how === 'refused') !== got) wrong(text, `直接貼ると ${p.how}`);
}
console.log(`cron の行: ${rows.length} 通り、読めないとしたもの ${sure}、動かないとしたもの ${idle}\n${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
process.exit(bad ? 1 : 0);
