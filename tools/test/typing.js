/*
 * 打っている途中の形でも、説明が止まらないかを確かめる。使い方: node tools/test/typing.js [種] [本数]
 * cases.tsv のコマンドを、でたらめに選び、1 文字目から 1 文字ずつ増やして、説明と判定を作る
 */
'use strict';
const fs = require('fs');
const path = require('path');
require('./load.js');
const { explain } = globalThis.CommandExplain;
const { summary } = globalThis.CommandEffect;
const roll = require('../shared/random.js')(Number(process.argv[2]) || 1);
const COUNT = Number(process.argv[3]) || 400;

const all = fs.readFileSync(path.join(__dirname, 'cases.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')[0].replace(/\\\\n|\\n/g, (m) => (m.length === 3 ? '\\n' : '\n')));
// 前に止まったことのある形
const list = ['python3 < < f', 'x=a; ls $x && ls', 'foo > f; bash f || ls'];
while (list.length < COUNT) list.push(all[roll(all.length)]);
let count = 0;
const bad = new Set();
for (const src of list) {
  for (let k = 1; k <= Math.min(src.length, 200); k++) {
    const text = src.slice(0, k);
    count++;
    try { const e = explain(text); summary(e.commands, e.asts); } catch (e) { const { message } = /** @type {Error} */ (e); if (!bad.has(message)) console.log(`止まった: ${JSON.stringify(text)} ${message}`); bad.add(message); }
  }
}
console.log(`打っている途中の形: ${count} 通り`);
console.log(bad.size ? `${bad.size} 種類の所で止まる` : 'すべて止まらない');
process.exit(bad.size ? 1 : 0);
