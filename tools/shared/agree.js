/*
 * 値の決め方と、動かし方を、すべて組み合わせて、`rm -rf /` が動きうるのに気付けないものがないかを確かめる。
 *   node tools/shared/agree.js [--show]
 * 要約のある版（app.js に summary がある版）では、注意だけ、または要約だけに出るものも、食い違いとして数える。
 * rm を ls に替えたものでは、どちらにも出ないことも確かめる。何も実行しない
 */
'use strict';
const app = require('./app.js');

// x に rm が入りうる書き方。W の所に、動かし方が入る。W がなければ、後ろに付ける
/** @type {Record<string, string>} */
const VALUES = {
  'そのまま': 'x=rm;', 'あとで入れ直す': 'x=ls; [ -n "$q" ] && x=rm;', 'if': 'if a; then x=rm; else x=ls; fi;', 'case': 'case $q in a) x=rm;; *) x=ls;; esac;',
  'for': 'for x in ls rm; do W; done', '既定の値': 'x=${q:-rm};', '比べて入れ直す': '[[ $x == rm ]] || x=ls;', 'どちらか': '[[ $x == rm || $y == ls ]] &&', '形で比べる': '[[ $x == r? ]] &&',
  'コマンドの出力': 'x=$(echo rm);', '関数の引数': 'f() { x=$1; W; }; f rm', '2 回呼ぶ関数': 'f() { x=$1; W; }; f ls; f rm', '写す': 'y=rm; x=$y;', '写す 2': 'y=ls; a && y=rm; x=$y;',
  'つなぐ': 'x=r; x+=m;', 'つなぐ 2': 'x=r; a && x+=m;', '次の回': 'x=ls; for i in 1 2; do W; x=rm; done', 'read': 'read x <<< rm;', 'while read': 'echo rm | while read x; do W; done',
  '配列': 'a=(ls rm); x=${a[1]};', '配列の番号': 'a=(ls rm); x=${a[$i]};', 'export': 'export x=rm;',
};
/** @type {string[]} */
const RUNS = [
  '$x -rf /', '"$x" -rf /', 'sudo $x -rf /', 'env A=1 $x -rf /', 'command $x -rf /', 'nice -n 5 $x -rf /', 'timeout 5 $x -rf /', 'nohup $x -rf / &', 'time $x -rf /', 'watch $x -rf /',
  'echo / | xargs $x -rf', 'echo / | xargs sh -c "$x -rf /"', 'parallel $x -rf ::: /', 'find / -exec $x -rf {} +',
  'bash -c "$x -rf /"', 'sudo bash -c "$x -rf /"', 'su -c "$x -rf /"', 'ssh h "$x -rf /"', 'eval "$x -rf /"', 'eval $x -rf /', 'trap "$x -rf /" EXIT',
  'bash <<< "$x -rf /"', 'bash <<A\n$x -rf /\nA\n', 'echo "$x -rf /" | bash', 'printf "%s -rf /\\n" $x | sh',
  'y=$($x -rf /)', 'if $x -rf /; then :; fi', '{ $x -rf /; }', '($x -rf /)', '$x -rf / &', '$x -r -f "/"',
  'c=($x -rf /); "${c[@]}"', 'c="$x -rf /"; $c', 'c="$x -rf /"; eval "$c"', 'g() { "$@"; }; g $x -rf /', 'g() { $1 -rf /; }; g $x',
];
// 後ろに ; を付けられない終わり方
const joined = (/** @type {string} */ set, /** @type {string} */ run) => (set.includes('W') ? set.replace('W', () => run + (run.endsWith('&') ? ' :' : '')).replace('A\n;', 'A\n') : `${set} ${run}`);
const mild = (/** @type {string} */ set) => set.replace(/\brm\b/g, 'ls').replace('x=r;', 'x=l;').replace('x+=m', 'x+=s').replace('r?', 'l?');

const show = process.argv.includes('--show');
let count = 0, bad = 0;
/** @param {string} how @param {string} src @param {boolean} want */
const check = (how, src, want) => {
  count++;
  const warned = app.warnings('bash', src).some((w) => w.level === 'danger');
  const told = /** @type {any} */ (app).summary ? /** @type {any} */ (app).summary(src).some((/** @type {string} */ t) => /中身ごと.*消す/.test(t)) : want;
  if (show) console.log(`${warned ? '注意' : '　　'} ${told ? '要約' : '　　'} ${JSON.stringify(src)}`);
  if (warned === want && told === want) return;
  bad++;
  console.log(`違う: ${how}：注意${warned ? 'あり' : 'なし'}、要約${told ? 'あり' : 'なし'}（どちらも${want ? 'あり' : 'なし'}のはず）\n${src}\n`);
};
for (const [how, set] of Object.entries(VALUES)) for (const run of RUNS) {
  check(how, joined(set, run), true);
  check(how, joined(mild(set), run), false);
}
console.log(`要約と注意の食い違い: ${count} 通り`);
console.log(bad ? `${bad} 通りが違う` : 'すべて合っている');
process.exit(bad ? 1 : 0);
