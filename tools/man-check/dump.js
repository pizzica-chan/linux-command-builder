/* 辞書の中身を JSON で出す。check.py が使う */
'use strict';
require('../test/load.js');
const { COMMANDS } = globalThis.CommandDict;
const out = [];
const seen = new Set();
function go(spec, manOf) {
  if (seen.has(spec)) return;
  seen.add(spec);
  const top = !spec.parent;
  const path = [];
  for (let s = spec; s; s = s.parent) path.unshift(s.name);
  let man = spec.man ? spec.man.split(' ') : top ? [spec.name] : manOf ? [manOf(path.slice(1).join('-'))] : [path[0]];
  if (!top && path[0] === 'git') man = [`git-${path[1]}`];
  let noman = false;
  for (let s = spec; s; s = s.parent) noman = noman || Boolean(s.noman);
  if (spec.builtin) man = ['bash'];
  out.push({ path: path.join(' '), sum: spec.sum, man, noman: noman || Boolean(spec.builtin), style: spec.builtin ? 'test' : spec.style || 'gnu', opts: spec.optList.map((o) => ({ names: o.names, arg: o.arg ? (o.arg.optional ? '?' : '=') : '', argName: o.arg ? o.arg.name : '', desc: o.desc })) });
  if (spec.subMap) for (const s of new Set(spec.subMap.values())) go(s, spec.subMan || manOf);
}
for (const s of new Set(COMMANDS.values())) go(s, null);
process.stdout.write(JSON.stringify(out));
