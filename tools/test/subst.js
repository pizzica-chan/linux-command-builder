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
const NOTE = '※``` から ``` までが、このコマンドの出力に置き換わる（コマンド置換）';

// 要約の下に、中のコマンドがすることを出す
is('echo `date`', steps('echo `date`'), ['`date` の出力を表示する', '[``date`` は] 今の日時を表示する']);
is('echo $(date)', steps('echo $(date)'), ['`date` の出力を表示する', '[`$(date)` は] 今の日時を表示する']);
is('入れ子の `', steps('echo `basename \\`pwd\\``'), ['`basename \\`pwd\\`` の出力を表示する', '[``basename \\`pwd\\``` は] `pwd` の出力から、ファイル名の部分だけを取り出す', '[`\\`pwd\\`` は] 今いるディレクトリの場所を表示する']);
is('for の値', steps('for f in $(ls); do rm $f; done').slice(1), ['[`$(ls)` は] 今いるディレクトリの一覧を表示する', '[繰り返すこと] `$f` を消す（元に戻せない）']);
is('if の条件', steps('if [ "$(whoami)" != root ]; then exit 1; fi').slice(2), ['[`$(whoami)` は] 今のユーザーの名前を表示する', '[すること] スクリプトを終える（失敗を表す `1` を返す）']);
is('case の値', steps('case $(uname -s) in Linux) ls;; esac').slice(0, 2), ['`uname -s` の出力によって、することを分ける', '[`$(uname -s)` は] カーネルの名前を表示する']);
is('長いものは途中まで', steps('x=$(find /var/log/app -name "*.log" -mtime +7 -print)')[1].split('] ')[0], '[`$(find /var/log/app -name "*.l…` は');
is('もう文にしてあるもの', steps('cd "$(dirname "$0")"'), ['このスクリプトがあるディレクトリに移る']);

// スクリプトの図でも、箱の中と、分かれ道や繰り返しの見出しの下に出す
const Flow = globalThis.ScriptFlow;
const blocks = (text) => Flow.build([{ name: 'a.sh', text }]).files[0].blocks;
const under = (text) => flat(blocks(text)[0].inside || [], (s) => `[${plain(s.link)}] ${plain(s.text)}`);
const FIND = '[`$(find . -name a)` は] `.` の中から、名前が `a` に合うものを探して、名前を表示する';
is('図の箱', flat(blocks('cd `pwd`')[0].steps, (s) => plain(s.text)), ['`pwd` の出力に移る', '今いるディレクトリの場所を表示する']);
is('図の for', under('for f in $(find . -name a); do rm $f; done'), [FIND]);
is('図の while read', under('while read f; do rm $f; done < <(find . -name a)'), [FIND.replace('$(', '<(')]);
is('図の while', under('while [ "$(find . -name a)" ]; do sleep 1; done'), [FIND]);
is('図の if', under('if [ -n "$(find . -name a)" ]; then ls; fi'), [FIND]);
is('図の [ ] &&', under('[ -n "$(find . -name a)" ] && ls'), [FIND]);
is('図の case', under('case $(find . -name a) in a) ls;; esac'), [FIND]);
is('図の elif', flat(blocks('if [ $a ]; then ls; elif [ -n "$(find . -name a)" ]; then ls; fi')[0].branches[1].inside, (s) => plain(s.text)), [FIND.split('] ')[1]]);
is('図の関数の呼び出し', under('for f in $(names); do rm $f; done; names() { ls; }'), []);

// 詳細の行では、同じ所の説明を 1 行にまとめる
is('まとめた行', rows('echo `date +%F`').slice(1, 3), [`\`date +%F\` → 文字: 今の日時を \`+%F\` の形（例: 2026-01-31）で表示する ${NOTE}`, 'date → 今の日時を表示する']);
is('名前で引く配列の要素', rows('declare -A m=([x]=*.txt); echo "${m[x]}"').filter((t) => /の要素|広げて/.test(t)), ['[x]=*.txt → `x` の要素を `*.txt` にする', '${m[x]} → 配列 `m` の `x` の要素']);
is('変数を決めるコマンドの引数', rows('declare -A m=([x]=ls); export A=$B').filter((t) => /^(?:m|A)=/.test(t.trim())).map((t) => t.trim()), ['m=([x]=ls) → 名前で引く配列 `m` を `([x]=ls)` にする', 'A=$B → 変数 `A` を `$B` にする']);
is('配列の要素の番号', rows('a=(ls "$x" $y pwd)').map((t) => t.trim()).filter((t) => /番の要素|^pwd/.test(t)), ['ls → `0` 番の要素', '"$x" → `1` 番の要素']);
const told = (/** @type {string} */ t) => explain(t).steps.map((x) => plain(x.text).replace(/`/g, ''));
is('readonly のあとの代入', ['readonly x=ls; x=rm; echo a', 'readonly x=ls\ny=1 x=2 z=3', 'readonly x=ls\nx=rm ls', '#!/bin/sh\nreadonly x=ls\nx=rm', "readonly x=ls\nbash -c 'x=rm'", 'if a; then readonly x=1; fi\nx=2'].map((t) => told(t)[1]), [
  '変数 x に値を入れようとするが、readonly で変えられないので、エラーになる（値は変わらない）。同じ行の残りも、動かない',
  '変数 y を 1 にする。変数 x に値を入れようとするが、readonly で変えられないので、エラーになる（値は変わらない）',
  '環境変数 x=rm を付けて（このコマンドの間だけ）、今いるディレクトリの一覧を表示する。ただし、変数 x は readonly で変えられないので、エラーになる（x=rm は付かない）',
  '変数 x に値を入れようとするが、readonly で変えられないので、エラーになる（値は変わらない）。スクリプトは、ここで終わる',
  '新しいシェルで、変数 x を rm にする',
  '変数 x を 2 にする（readonly になっていれば、エラーになって、変わらない）',
]);
is('配列に足す要素', rows('a+=(ls "$x"); declare -i b=(1+2 3)').map((t) => t.trim()).filter((t) => /要素/.test(t)), ['ls → 足す要素の 1 つ目', '"$x" → 足す要素の 2 つ目', '1+2 → `0` 番の要素（`1+2` を計算した数になる）', '3 → `1` 番の要素']);
is('計算した数を入れる変数', rows('declare -i n=1+2; export "A=b c"').map((t) => t.trim()).filter((t) => /=/.test(t)), ['n=1+2 → 変数 `n` を、`1+2` を計算した数にする', '"A=b c" → 変数 `A` を `"b c"` にする']);
is('同じ説明の行は出さない', rows('echo $(date)').length, 2);
is('文字の途中', rows('x="a `date` b"')[1], `\`date\` → 今の日時を表示する ${NOTE}`);
is('長いものは、置き換わることだけ', rows('echo $(ls; ls; ls; ls)')[1], '$(ls; ls; ls; ls) → 文字: `$(` から `)` までが、中のコマンドの出力に置き換わる（コマンド置換）');
is('\\ のある ` の位置', rows('echo `echo \\`date\\``').slice(1).map((x) => x.split(' → ')[0]), ['`echo \\`date\\``', 'echo', '\\`date\\`']);

// 画面で色を付ける範囲。深さと、始まりと終わりの記号の文字数
const ranges = (src) => explain(src).subs.map((s) => [src.slice(s.start, s.end), s.depth, s.open, s.close]);
is('範囲', ranges('cp `ls` b$(date)c'), [['`ls`', 1, 1, 1], ['$(date)', 1, 2, 1]]);
is('入れ子の範囲', ranges('echo `basename \\`pwd\\``'), [['`basename \\`pwd\\``', 1, 1, 1], ['\\`pwd\\`', 2, 2, 2]]);
is('<( ) の中の範囲', ranges('diff <(ls $(pwd)) a'), [['<(ls $(pwd))', 1, 2, 1], ['$(pwd)', 2, 2, 1]]);
is("sh -c '…' の中の範囲", ranges("sh -c 'echo `date`'"), [['`date`', 1, 1, 1]]);
is('閉じていない範囲', ranges('echo $(ls'), [['$(ls', 1, 2, 0]]);
is('計算は範囲にしない', ranges('echo $((1+2))'), []);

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
