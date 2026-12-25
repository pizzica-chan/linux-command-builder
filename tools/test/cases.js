/*
 * コマンドの要約、変更の判定、注意の文を、読んで確かめた正解（cases.tsv）と比べる。
 *   node tools/test/cases.js                正解と比べる
 *   node tools/test/cases.js --add < 一覧   1 行に 1 つ書いたコマンドの結果を、正解に加える（先に、文を読んで確かめる）
 * cases.tsv は、コマンド、判定、要約、注意と、中で動くコマンドの要約（xargs や ssh のあとなど。ないものは比べない）を
 * タブで区切ったもの。改行は \n、\n の文字そのものは \\n と書く
 */
'use strict';
const fs = require('fs');
const path = require('path');
require('./load.js');
const { explain, looksCron } = globalThis.CommandExplain;
const { summary } = globalThis.CommandEffect;
const FILE = path.join(__dirname, 'cases.tsv');

/** @param {string} src */
function result(src) {
  const text = src.replace(/\\\\n|\\n/g, (m) => (m.length === 3 ? '\\n' : '\n'));
  // cron の行は、「cron」のタブと同じように読む
  const e = explain(text, { cron: looksCron(text) });
  const g = summary(e.commands, e.asts);
  const line = (list) => list.join(' | ').replace(/[\u0001\u0002]/g, '`').replace(/\n/g, '\\n');
  const inner = (/** @type {any[]} */ steps, deep = 0) => steps.flatMap((s) => [...(deep ? [`${'>'.repeat(deep)} ${s.text}`] : []), ...inner(s.kids, deep + 1)]);
  return [g ? g.level : '-', line(e.steps.map((s) => s.text)), line(e.warnings.map((w) => `${w.level} ${w.text}`)), line(inner(e.steps))];
}
const rows = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')) : [];
if (process.argv[2] === '--add') {
  const map = new Map(rows.map((r) => [r[0], r]));
  for (const src of fs.readFileSync(0, 'utf8').split('\n').filter(Boolean)) { const r = [src, ...result(src)]; map.set(src, r[4] ? r : r.slice(0, 4)); }
  fs.writeFileSync(FILE, `${[...map.values()].map((r) => r.join('\t')).join('\n')}\n`);
  console.log(`正解: ${map.size} 件`);
} else {
  let bad = 0;
  for (const [src, level, text, warns = '', kids = null] of rows) {
    const got = result(src);
    if (got[0] !== level || got[1] !== text || got[2] !== warns || kids !== null && got[3] !== kids) { bad++; console.log(`違う: ${src}\n   結果 ${got.join(' :: ')}\n   正解 ${level} :: ${text} :: ${warns} :: ${kids || ''}`); }
  }
  console.log(`要約、判定、注意: ${rows.length} 件\n${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
  process.exit(bad ? 1 : 0);
}
