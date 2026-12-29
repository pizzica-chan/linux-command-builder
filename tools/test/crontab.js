/*
 * cron の表の行として読めないとする判断（fed-run.js の badCron）を、本物の答えと比べる。
 *   node tools/test/crontab.js
 * crontab.tsv は、行（JSON の文字列）、Debian の cron 3.0pl1-184 の crontab -n の答え、cronie 1.7.1 の crontab -T の答え。
 * どちらかが受け付けるものは、読めないと言わない。どちらも受け付けないのに言わないものは、下に並べたものだけ
 */
'use strict';
const fs = require('fs');
const path = require('path');
require('./load.js');
const { badCron } = globalThis.FedRun;
const rows = fs.readFileSync(path.join(__dirname, 'crontab.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
// ほかの cron が受け付けるもの（@every_minute、?、~）と、書き方から決めきれないもの
const UNSURE = /[?~&]|^@(?:every|\d|Daily|DAILY)|^A="b$|^(?:\S+ ){0,4}(?:5\/10|-5|1\/2\/3|jan\/2) |^- /;
let bad = 0, sure = 0;
for (const [text, ...said] of rows) {
  const line = JSON.parse(text), no = said.every((x) => x === '不可'), got = badCron(line);
  if (got) sure++;
  if (got && !no || !got && no && !UNSURE.test(line)) { bad++; console.log(`違う: ${text}（本物は ${said.join('、')}。こちらは ${got ? '不可' : '可'}）`); }
}
console.log(`cron の行: ${rows.length} 通り、読めないとしたもの ${sure}\n${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
process.exit(bad ? 1 : 0);
