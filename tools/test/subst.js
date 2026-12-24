/*
 * $(コマンド) と `コマンド` の中のコマンドの説明を、読んで確かめた正解と比べる。
 *   node tools/test/subst.js
 */
'use strict';
require('./load.js');
const { explain } = globalThis.CommandExplain;
let count = 0;
let bad = 0;
/** @param {string} name @param {any} got @param {any} want */
function is(name, got, want) {
  count++;
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  bad++;
  console.log(`${name}\n  結果 ${JSON.stringify(got)}\n  正解 ${JSON.stringify(want)}`);
}
const plain = (s) => (s || '').replace(/[\u0001\u0002]/g, '`');
const flat = (list, key) => list.flatMap((x) => [key(x), ...flat(x.kids || [], key)]);
const steps = (src) => flat(explain(src).steps, (s) => (s.link ? `[${plain(s.link)}] ` : '') + plain(s.text));
const rows = (src) => flat(explain(src).rows, (r) => `${src.slice(r.start, r.end)} → ${plain(r.text)}${r.note ? ` ※${plain(r.note)}` : ''}`);
const NOTE = '※ここは、このコマンドの出力に置き換わる（コマンド置換）';

// 要約の下に、中のコマンドがすることを出す
is('echo `date`', steps('echo `date`'), ['`date` の出力を表示する', '[``date`` は] 今の日時を表示する']);
is('echo $(date)', steps('echo $(date)'), ['`date` の出力を表示する', '[`$(date)` は] 今の日時を表示する']);
is('入れ子の `', steps('echo `basename \\`pwd\\``'), ['`basename \\`pwd\\`` の出力を表示する', '[``basename \\`pwd\\``` は] `pwd` の出力から、ファイル名の部分だけを取り出す', '[`\\`pwd\\`` は] 今いるディレクトリの場所を表示する']);
is('for の値', steps('for f in $(ls); do rm $f; done').slice(1), ['[`$(ls)` は] 今いるディレクトリの一覧を表示する', '[繰り返すこと] `$f` を消す（元に戻せない）']);
is('if の条件', steps('if [ "$(whoami)" != root ]; then exit 1; fi').slice(2), ['[`$(whoami)` は] 今のユーザーの名前を表示する', '[すること] スクリプトを終える（失敗を表す `1` を返す）']);
is('case の値', steps('case $(uname -s) in Linux) ls;; esac').slice(0, 2), ['`uname -s` の出力によって、することを分ける', '[`$(uname -s)` は] カーネルの名前を表示する']);
is('長いものは途中まで', steps('x=$(find /var/log/app -name "*.log" -mtime +7 -print)')[1].split('] ')[0], '[`$(find /var/log/app -name "*.l…` は');
is('もう文にしてあるもの', steps('cd "$(dirname "$0")"'), ['このスクリプトがあるディレクトリに移る']);

// 詳細の行では、同じ所の説明を 1 行にまとめる
is('まとめた行', rows('echo `date +%F`').slice(1, 3), [`\`date +%F\` → 文字: 今の日時を \`+%F\` の形（例: 2026-01-31）で表示する ${NOTE}`, 'date → 今の日時を表示する']);
is('同じ説明の行は出さない', rows('echo $(date)').length, 2);
is('文字の途中', rows('x="a `date` b"')[1], `\`date\` → 今の日時を表示する ${NOTE}`);
is('長いものは、置き換わることだけ', rows('echo $(ls; ls; ls; ls)')[1], '$(ls; ls; ls; ls) → 文字: 中のコマンドの出力に置き換わる（コマンド置換）');
is('\\ のある ` の位置', rows('echo `echo \\`date\\``').slice(1).map((x) => x.split(' → ')[0]), ['`echo \\`date\\``', 'echo', '\\`date\\`']);

// ` の中の \ を外して読んだものは、同じことを $( ) で書いたものと、同じ文になる
const same = [
  ['echo `echo \\`date\\``', 'echo $(echo $(date))'],
  ['kill `ps aux | awk \'{print \\$2}\'`', 'kill $(ps aux | awk \'{print $2}\')'],
  ['echo "`grep \\"x y\\" a.txt`"', 'echo "$(grep "x y" a.txt)"'],
  ['rm `find . -name \\*.tmp`', 'rm $(find . -name \\*.tmp)'],
];
const words = (src) => { const out = []; for (const c of explain(src).commands) out.push(c.node.words.map((w) => w.value)); return out; };
for (const [a, b] of same) is(a, words(a).slice(1).map((l) => l.map((x) => x.replace(/`(.*)`/, '$($1)'))), words(b).slice(1));

// 書きかけでも止まらず、位置が元の文からはみ出さない
for (const [a] of same) {
  for (let k = 1; k <= a.length; k++) {
    const src = a.slice(0, k);
    const e = explain(src);
    const at = [...flat(e.rows, (r) => r), ...e.commands.map((c) => c.node), ...e.errors];
    is(`位置（${src}）`, at.filter((x) => !(x.start >= 0 && x.start <= x.end && x.end <= src.length)).length, 0);
  }
}
console.log(`コマンド置換: ${count} 件`);
console.log(bad ? `${bad} 件が違う` : 'すべて合っている');
process.exit(bad ? 1 : 0);
