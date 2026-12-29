/*
 * 覚えた答え（memo.js）が、調べ直した答えと同じかを、抜き打ちで確かめる。どんなときの答えかの区別（棚）が足りないと、ここで見つかる。
 *   node tools/shared/memo.js [種] [何回に 1 回] [本数]
 * 調べるのは、注意の表（warnings.txt）の入力と、それをいくつかつないだもの。何も実行しない
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { warnings } = require('./app.js');
const { Memo } = globalThis;

const seed = Number(process.argv[2]) || 1;
const every = Number(process.argv[3]) || 2;
const many = Number(process.argv[4]) || 500;
const roll = require('./random.js')(seed);

// 値の候補は、中身で比べる。構文の node や、たどる道は、同じものかで比べる
/** @param {any} a @param {any} b @param {number} deep @returns {boolean} */
const same = (a, b, deep = 0) => {
  if (a === b || typeof a === 'function' && typeof b === 'function') return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || a.type || a.path || deep > 6) return Boolean(a && b && a.path && a.seq === b.seq);
  if (a instanceof Map || a instanceof Set) return a.size === b.size;
  const keys = Object.keys(a);
  // 条件の id は、読むたびに付け直す
  return keys.length === Object.keys(b).length && keys.every((k) => k === 'id' || same(a[k], b[k], deep + 1));
};

const lines = fs.readFileSync(path.join(__dirname, 'warnings.txt'), 'utf8').split('\n').filter((l) => /^bash\t/.test(l)).map((l) => l.split('\t')[1].replace(/\\\\n|\\n/g, (m) => (m.length === 3 ? '\\n' : '\n')));
let src = '', checked = 0;
/** @type {Map<string, { count: number, src: string, text: string }>} */
const bad = new Map();
const show = (/** @type {any} */ v) => { try { return JSON.stringify(v).slice(0, 200); } catch { return String(v); } };
Memo.audit({
  roll: () => roll(every) === 0,
  tell: (name, key, had, now) => {
    checked++;
    if (same(had, now)) return;
    const has = bad.get(name);
    if (has && has.src.length <= src.length) has.count++;
    else bad.set(name, { count: (has ? has.count : 0) + 1, src, text: `${show(key)} 覚えた答え ${show(had)} 調べ直した答え ${show(now)}` });
  },
});
for (let k = 0; k < many; k++) {
  src = Array.from({ length: 1 + roll(3) }, () => lines[roll(lines.length)]).join('\n');
  warnings('bash', src);
}
Memo.audit(null);
// 深い所から先に聞いて、途中までしか分からなかった答えを、浅い所で使い回していないか。はじめに聞けば分かる値は、あとで聞いても分かる
{
  const deep = 'T=/opt/t\n[[ -d $T ]] || T=/usr\nP=$T/bin:/bin\nE=(PATH="$P" B="$T")\ngo() {\n  local n=$1 d=$2\n  cd "$d" || exit 1\n}\ngo vnc / "${E[@]}" X';
  let asts = /** @type {any[]} */ ([]), commands = /** @type {any[]} */ ([]);
  /** @type {any} */ (globalThis).CommandList.read(deep, (/** @type {any} */ x) => { ({ asts, commands } = x); });
  const all = commands.flatMap((/** @type {any} */ c) => c.node.words.filter((/** @type {any} */ w) => w.dynamic && w.parts.length).map((/** @type {any} */ w) => [w, c]));
  const ask = (/** @type {any[]} */ ...list) => { const v = /** @type {any} */ (globalThis).VarValues.of(asts, commands); return list.map(([w, c]) => show(v.pieces(w, c, false))).pop() || ''; };
  for (const x of all) for (const y of all) if (ask(x) !== 'null' && ask(x) !== ask(y, x)) bad.set(`聞く順番 ${y[0].text} ${x[0].text}`, { count: 1, src: deep, text: `先に聞くと ${ask(x)} あとで聞くと ${ask(y, x)}` });
}
for (const [name, x] of bad) console.log(`違う: ${name}（${x.count} 回）${x.text}\n${x.src}\n`);
console.log(`覚えた答えの点検: ${many} 本（種 ${seed}）、確かめた答え ${checked}`);
console.log(bad.size ? `${bad.size} 種類が違う` : 'すべて合っている');
process.exit(bad.size ? 1 : 0);
