/*
 * 説明を目で確かめる道具。使い方: node tools/test/show.js [-r] 'コマンド' …
 * -r を付けると「くわしく」の行も出す。引数がなければ標準入力から 1 行に 1 つずつ読む
 */
'use strict';
require('./load.js');
const args = process.argv.slice(2);
const rows = args[0] === '-r' && args.shift();
const list = args.length ? args : require('fs').readFileSync(0, 'utf8').split('\n').filter(Boolean);
const code = (s) => s.replace(/\u0001/g, '`').replace(/\u0002/g, '`');
const steps = (l, d) => l.forEach((s, i) => { console.log(`${'  '.repeat(d)}${i + 1}. ${s.link ? `[${code(s.link)}] ` : ''}${code(s.text)}`); steps(s.kids, d + 1); });
const tree = (l, d) => l.forEach((r) => { console.log(`${'  '.repeat(d)}  ${r.kind.padEnd(5)} ${JSON.stringify(r.src)}  ${code(r.text)}${r.note ? `  ※${code(r.note)}` : ''}`); tree(r.kids, d + 1); });
for (const src of list) {
  const e = globalThis.CommandExplain.explain(src, { cron: globalThis.CommandExplain.looksCron(src) });
  console.log(`\n$ ${src}`);
  steps(e.steps, 1);
  if (rows) tree(e.rows, 1);
  for (const w of e.warnings) console.log(`   ${w.level === 'danger' ? '!!' : '! '} ${code(w.text)}`);
  for (const x of e.errors) console.log(`   ×  ${x.message}`);
}
