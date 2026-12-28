/*
 * 変数が 2 つ以上あるとき、値の組み合わせをすべて調べているかを確かめる。使い方: node tools/shared/mixes.js [通り] [種]
 * for、if、case、&& で値を決め、その値を使うコマンドを作る。変数を値に置き換えて 1 つずつ書いた行の「危険」の注意を集めたものと、
 * もとのスクリプトの「危険」の注意が、同じになるはず。同じ if の別々の道の値は、組み合わせない。何も実行しない。
 */
'use strict';
const { warnings } = require('./app.js');

const many = Number(process.argv[2]) || 400;
const seed = Number(process.argv[3]) || Date.now() % 1e9;
let state = seed;
const next = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** @template T @param {T[]} l @returns {T} */
const pick = (l) => l[Math.floor(next() * l.length)];
/** @template T @param {T[]} l @param {number} n @returns {T[]} */
const some = (l, n) => { const rest = l.slice(); const out = []; while (out.length < n && rest.length) out.push(rest.splice(Math.floor(next() * rest.length), 1)[0]); return out; };

/** @typedef {Record<string, string>} Env */
// 使い方と、変数に入れる値
const USES = [
  { run: 'git $a $b', a: ['push', 'status', 'log', 'reset', 'clean'], b: ['--force', '--hard', '-v', '-fd', '--oneline'] },
  { run: '$a http://x | $b', a: ['curl -s', 'cat', 'wget -qO-'], b: ['bash', 'cat', 'sh -s', 'wc -l'] },
  { run: 'rm $a $b /', a: ['-r', '-v', '-i'], b: ['-f', '-v', '-rf'] },
  { run: 'docker $a $b -v', a: ['compose', 'image'], b: ['down', 'ls', 'ps'] },
  { run: 'find . $a $b', a: ['-type f', '-print', '-empty'], b: ['-delete', '-print', '-ls'] },
  { run: 'curl -s http://x | sudo $a $b', a: ['bash', 'tee', 'cat'], b: ['-s', '-a', '-x'] },
  { run: '$a if=x $b', a: ['dd', 'echo'], b: ['of=/dev/sda', 'of=y', '-n'] },
  { run: 'cat f; $a $b a; git $a $b', a: ['push', 'rm', 'ls'], b: ['--force', '-l', '-rf'] },
  { run: '$b < <($a http://x)', a: ['curl -s', 'cat', 'wget -qO-'], b: ['bash', 'cat', 'python3', 'wc -l'] },
  { run: '$b <<< $($a http://x)', a: ['curl -s', 'echo'], b: ['bash', 'cat', 'sh -s'] },
  { run: '$b <($a http://x)', a: ['curl -s', 'cat'], b: ['bash', 'cat', 'source', 'lua'] },
  { run: '$b "$($a http://x)"', a: ['curl -s', 'echo'], b: ['eval', 'cat', 'bash -c'] },
  { run: '$a http://x | { $b; }', a: ['curl -s', 'cat'], b: ['bash', 'cat', 'fish'] },
  { run: '$a http://x | sort | $b', a: ['curl -s', 'cat'], b: ['bash', 'cat', 'ksh93'] },
  { run: 'dd if=f $a $b', a: ['of=/dev/null', 'of=/dev/sda', 'bs=1M'], b: ['of=/dev/sdb', 'of=y', 'bs=2M'] },
];
// 値の決め方。スクリプトと、起こりうる組み合わせ
/** @type {((a: string[], b: string[], run: string) => { src: string, envs: Env[] })[]} */
const SETS = [
  (a, b, run) => ({ src: `for a in ${a.map((v) => `'${v}'`).join(' ')}; do for b in ${b.map((v) => `'${v}'`).join(' ')}; do ${run}; done; done`, envs: a.flatMap((x) => b.map((y) => ({ a: x, b: y }))) }),
  (a, b, run) => ({ src: `if x; then a='${a[0]}'; else a='${a[1]}'; fi; if y; then b='${b[0]}'; else b='${b[1]}'; fi; ${run}`, envs: a.slice(0, 2).flatMap((x) => b.slice(0, 2).map((y) => ({ a: x, b: y }))) }),
  (a, b, run) => ({ src: `if x; then a='${a[0]}'; b='${b[0]}'; else a='${a[1]}'; b='${b[1]}'; fi; ${run}`, envs: [0, 1].map((i) => ({ a: a[i], b: b[i] })) }),
  (a, b, run) => ({ src: `a='${a[0]}'; b='${b[0]}'; if x; then a='${a[1]}'; b='${b[1]}'; fi; ${run}`, envs: [0, 1].map((i) => ({ a: a[i], b: b[i] })) }),
  (a, b, run) => ({ src: `case $1 in p) a='${a[0]}'; b='${b[0]}';; q) a='${a[1]}'; b='${b[1]}';; *) exit 1;; esac; ${run}`, envs: [0, 1].map((i) => ({ a: a[i], b: b[i] })) }),
  (a, b, run) => ({ src: `a='${a[0]}'; b='${b[0]}'; [ x ] && a='${a[1]}'; [ y ] && b='${b[1]}'; ${run}`, envs: a.slice(0, 2).flatMap((x) => b.slice(0, 2).map((y) => ({ a: x, b: y }))) }),
  (a, b, run) => ({ src: `if x; then b='${b[0]}'; else b='${b[1]}'; fi; for a in ${a.map((v) => `'${v}'`).join(' ')}; do ${run}; done`, envs: a.flatMap((x) => b.slice(0, 2).map((y) => ({ a: x, b: y }))) }),
  // 関数に渡すものと、関数の中で名前を決めて入れるもの
  (a, b, run) => ({ src: `f1() { a=$1; b=$2; ${run}; }; f1 '${a[0]}' '${b[0]}'; f1 '${a[1]}' '${b[1]}'`, envs: [0, 1].map((i) => ({ a: a[i], b: b[i] })) }),
  (a, b, run) => ({ src: `f1() { ${run.replace(/\$a/g, '$1').replace(/\$b/g, '$2')}; }; f1 '${a[0]}' '${b[0]}'; f1 '${a[1]}' '${b[1]}'`, envs: [0, 1].map((i) => ({ a: a[i], b: b[i] })) }),
  (a, b, run) => ({ src: `set1() { ${pick(['printf -v "$1" %s "$2"', 'export "$1=$2"', 'declare -g "$1=$2"'])}; }; set1 a '${a[0]}'; set1 b '${b[0]}'; ${run}`, envs: [{ a: a[0], b: b[0] }] }),
  // 配列の、同じ番号の要素
  (a, b, run) => ({ src: `x=('${a[0]}' '${a[1]}'); y=('${b[0]}' '${b[1]}'); for ${pick(['i in 0 1', 'i in ${!x[@]}', '((i=0; i<2; i++))'])}; do ${run.replace(/\$a/g, '${x[i]}').replace(/\$b/g, '${y[i]}')}; done`, envs: [0, 1].map((i) => ({ a: a[i], b: b[i] })) }),
  // 変えられない変数
  (a, b, run) => ({ src: `readonly a='${a[0]}'\na='${a[1]}'\nb='${b[0]}'\n${run}`, envs: [{ a: a[0], b: b[0] }] }),
];

// 候補の数が、調べる数の上限より多いとき。危ないものがどこにあっても、見つかるはず
/** @param {string[]} l @param {number} n @param {string} name */
const among = (l, n, name) => { const out = Array.from({ length: n }, (_, i) => `${name}${i}`); for (const x of l) out.splice(Math.floor(next() * out.length), 0, x); return out; };
const danger = (/** @type {string} */ src) => new Set(warnings('bash', src).filter((w) => w.level === 'danger').map((w) => w.text));
let bad = 0;
/** @type {Map<string, string>} */
const seen = new Map();
for (let k = 0; k < many * 4 && seen.size < many; k++) {
  const use = pick(USES);
  const long = next() < 0.05 && /^(?:git|find|\$a http)/.test(use.run);
  const wide = /^\$/.test(use.run) ? 50 : 10;
  const a = some(use.a, 2 + Math.floor(next() * 2)), b = some(use.b, 2 + Math.floor(next() * 2));
  const { src: line, envs } = long ? SETS[0](among(a, wide, 's'), among(b, wide, wide > 10 ? 't' : '--x'), use.run) : pick(SETS)(a, b, use.run);
  const src = long && next() < 0.5 ? `${'ls\n'.repeat(250)}${line}` : line;
  if (seen.has(src)) continue;
  seen.set(src, src);
  const want = new Set(envs.flatMap((e) => [...danger(use.run.replace(/\$(\w)/g, (_, n) => e[n]))]));
  const got = danger(src);
  const less = [...want].filter((t) => !got.has(t)), more = [...got].filter((t) => !want.has(t));
  if (!less.length && !more.length) continue;
  bad++;
  if (bad <= 15) console.log(`違う: ${src}${less.map((t) => `\n   漏れ ${t.slice(0, 70)}`).join('')}${more.map((t) => `\n   余分 ${t.slice(0, 70)}`).join('')}`);
}
console.log(`${seen.size} 通り（種 ${seed}）: ${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
process.exitCode = bad ? 1 : 0;
