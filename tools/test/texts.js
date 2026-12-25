/*
 * 辞書のすべてのオプションを 1 つずつ付けて、説明の文が崩れないかを調べる。使い方: node tools/test/texts.js
 * 例外が出ないことと、文の中に undefined や {v} などが残らないことを確かめる
 */
'use strict';
require('./load.js');
const { COMMANDS } = globalThis.CommandDict;
const { explain } = globalThis.CommandExplain;
const { summary } = globalThis.CommandEffect;
const B = globalThis.CommandBuilder;
const BROKEN = /undefined|\bnull\b(?!）| なら)|NaN|\{v\}|\[object|。。|、、|、。|をを|にに(?!ある)|がが|はは|（）|\u0001\u0002/;
// 言葉が抜けて、助詞だけが残った文
const HOLE = /^\s*(?:[をにがのへ、]|から|と同じ|で、)|（(?:[をにがへ、]|から)(?!あ)|[をへ]\s*に(?:する|変える)|から\s*を(?!）)|([^\s（）「」、。]{2,})([をに])\1\2/;
const SAMPLES = ['a', '10', 'a b', '$X'];
let count = 0;
const bad = new Map();
function look(src) {
  count++;
  try {
    const e = explain(src);
    const texts = [];
    const go = (list) => { for (const x of list || []) { texts.push(x.text, x.note, x.link); go(x.kids); } };
    go(e.steps);
    go(e.rows);
    for (const w of e.warnings) texts.push(w.text);
    const r = summary(e.commands, e.asts);
    if (r) texts.push(...r.what);
    // 入力した文字（コード）の中は見ない
    const t = texts.find((x) => { const s = x && x.replace(/\u0001[^\u0001\u0002]+\u0002/g, 'X'); return s && (BROKEN.test(s) || HOLE.test(s)); });
    if (t !== undefined) bad.set(t, src);
  } catch (err) { bad.set(err.stack.split('\n').slice(0, 3).join(' '), src); }
}
const seen = new Set();
function go(spec, name) {
  if (seen.has(spec)) return;
  seen.add(spec);
  const args = (spec.args || []).length;
  for (let n = 0; n <= Math.min(args + 1, 3); n++) look([name, ...['x', 'y', 'z'].slice(0, n)].join(' '));
  for (const opt of spec.optList) {
    const src = `${name} x y`;
    const cmd = explain(src).commands[0];
    const values = opt.arg ? [...(opt.arg.optional ? [null] : []), ...(opt.arg.choices ? opt.arg.choices.map((c) => c.value) : []), ...SAMPLES] : [null];
    for (const v of values) {
      const r = B.addOption(src, cmd, spec, opt, v);
      if (r) look(r.text);
      // 引数がまだないとき
      if (r && v === values[0]) look(r.text.replace(/ x y(?= |$)/, ''));
    }
  }
  if (spec.subMap) for (const s of new Set(spec.subMap.values())) go(s, `${name} ${s.name}`);
}
for (const [name, spec] of COMMANDS) go(spec, name);
for (const [t, src] of [...bad].slice(0, 60)) console.log(`崩れている: ${src}\n    ${t.replace(/[\u0001\u0002]/g, '`')}`);
console.log(`説明の文: ${count} 件。${bad.size ? `${bad.size} 件が崩れている` : 'すべて正しい形'}`);
process.exit(bad.size ? 1 : 0);
