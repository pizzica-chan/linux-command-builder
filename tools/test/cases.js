/*
 * コマンドの要約と、変更の判定を、読んで確かめた正解（cases.tsv）と比べる。
 *   node tools/test/cases.js                正解と比べる
 *   node tools/test/cases.js --add < 一覧   1 行に 1 つ書いたコマンドの結果を、正解に加える（先に、文を読んで確かめる）
 * cases.tsv は、コマンド、判定、要約をタブで区切ったもの。改行は \n と書く
 */
'use strict';
const fs = require('fs');
const path = require('path');
require('./load.js');
const { explain } = globalThis.CommandExplain;
const { summary } = globalThis.CommandEffect;
const FILE = path.join(__dirname, 'cases.tsv');

/** @param {string} src */
function result(src) {
  const e = explain(src.replace(/\\n/g, '\n'));
  const g = summary(e.commands, e.asts);
  return [g ? g.level : '-', e.steps.map((s) => s.text).join(' | ').replace(/[\u0001\u0002]/g, '`').replace(/\n/g, '\\n')];
}
const rows = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')) : [];
if (process.argv[2] === '--add') {
  const map = new Map(rows.map((r) => [r[0], r]));
  for (const src of fs.readFileSync(0, 'utf8').split('\n').filter(Boolean)) map.set(src, [src, ...result(src)]);
  fs.writeFileSync(FILE, `${[...map.values()].map((r) => r.join('\t')).join('\n')}\n`);
  console.log(`正解: ${map.size} 件`);
} else {
  let bad = 0;
  for (const [src, level, text] of rows) {
    const got = result(src);
    if (got[0] !== level || got[1] !== text) { bad++; console.log(`違う: ${src}\n   結果 ${got.join(' :: ')}\n   正解 ${level} :: ${text}`); }
  }
  console.log(`要約と判定: ${rows.length} 件\n${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
  process.exit(bad ? 1 : 0);
}
