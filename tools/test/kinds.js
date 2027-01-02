/* ある位置にあるものの種類（kinds.js）を確かめる。使い方: node tools/test/kinds.js */
'use strict';
const fs = require('fs');
const path = require('path');
const { root } = require('./load.js');
const { explain } = globalThis.CommandExplain;
const { kindAt, kindOf } = globalThis.CommandKinds;
let bad = 0;
let count = 0;
const is = (what, got, want) => { count++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`違う: ${what}\n   結果 ${JSON.stringify(got)}\n   正解 ${JSON.stringify(want)}`); } };

// [ ] で囲んだ 1 文字の位置にあるものの種類を調べ、「種類:その範囲」と比べる
const at = (/** @type {string} */ marked, /** @type {any} */ options) => {
  const i = marked.indexOf('«');
  const src = marked.replace('«', '');
  const k = kindAt(explain(src, options), i);
  return k ? `${k.label}:${src.slice(k.start, k.end)}` : null;
};
const LIST = [
  // コマンドとオプション
  ['«ls -l a', 'コマンド:ls'], ['ls «-l a', 'オプション:-l'], ['ls -l «a', '引数:a'], ['ls« -l', null],
  ['sudo «ls', 'コマンド:ls'], ['git «commit -m x', 'サブコマンド:commit'], ['git commit -m «x', 'オプションの値:x'], ['git commit -m «"a b"', '文字列:"a b"'],
  ['git gc «--prune=now', 'オプション:--prune='], ['git gc --prune=«now', 'オプションの値:now'], ['tar -x«zf a', 'オプション:z'],
  ['find . -exec «gzip {} \\;', 'コマンド:gzip'], ['find . -exec gzip {} «\\;', '記号:\\;'],
  // 文字列と変数
  ["echo '«$x'", "文字列:'$x'"], ['echo "a «$x"', '変数:$x'], ['echo "«a $x"', '文字列:"a $x"'], ['echo «${x:-1}', '変数:${x:-1}'], ['echo \\«$x', '引数:\\$x'],
  ['«X=1 ls', '変数:X'], ['X«=1 ls', '記号:='], ['X«+=1', '記号:+='], ['X=«1 ls', '文字列:1'], ['X="«$Y"', '変数:$Y'], ['export «A=1', '変数:A'], ['export «A', '変数:A'], ['read -r «line', '変数:line'], ['unset -f «g', '引数:g'],
  ['a=(1 «"$b")', '文字列:"$b"'], ['a=(1 "«$b")', '変数:$b'], ['a=«(1 2)', '配列:(1 2)'],
  // 置換と計算
  ['echo «$(date)', 'コマンド置換:$(date)'], ['echo $(«date)', 'コマンド:date'], ['echo `«date`', 'コマンド:date'], ['echo «$((1 + 2))', '計算式:$((1 + 2))'], ['echo $(( $(«date +%s) + 1 ))', 'コマンド:date'], ['for ((i=$(«nproc); i; i--)); do a; done', 'コマンド:nproc'], ['(( «$(nproc) > 4 ))', 'コマンド置換:$(nproc)'], ['diff «<(ls) b', 'プロセス置換:<(ls)'],
  ['ls «*.txt', 'パターン:*.txt'], ["ls «'*.txt'", "文字列:'*.txt'"],
  // 記号、リダイレクト、コメント
  ['a «| b', '記号:|'], ['a &«& b', '記号:&&'], ['a «> b', 'リダイレクト:> b'], ['a > «b', 'ファイル名:b'], ['a «2>&1', 'リダイレクト:2>&1'], ['cat <<< «abc', '文字列:abc'], ['ls «# x', 'コメント:# x'],
  // 構文
  ['«for i in a; do b; done', 'シェルの構文:for'], ['for «i in a; do b; done', '変数:i'], ['for i in «a; do b; done', '文字列:a'], ['for i in a; «do b; done', 'シェルの構文:do'],
  ['case $x in «a|b) c ;; esac', 'パターン:a'], ['case $x in a«|b) c ;; esac', '記号:|'], ['case $x in a) c «;; esac', '記号:;;'], ['case $x in a) c ;«; esac', '記号:;;'],
  ['if [ «-f a ]; then b; fi', '条件の記号:-f'], ['if [ -f «a ]; then b; fi', '文字列:a'], ['[[ $x «== a* ]]', '条件の記号:=='], ['[[ $x == «a* ]]', 'パターン:a*'], ['[[ $x == «a ]]', '文字列:a'], ['[[ $x == «"a*" ]]', '文字列:"a*"'], ['[[ $x =~ «^a+$ ]]', 'パターン:^a+$'], ['[ $x = «a ]', '文字列:a'], ['«f() { a; }', '関数:f'], ['f() { a; }; «f', '関数:f'],
  // 中身もコマンドのもの
  ["bash -c '«ls -l'", 'コマンド:ls'], ["bash -c 'ls« -l'", "文字列:'ls -l'"], ["ssh h '«df'", 'コマンド:df'], ["awk '«{print $1}' a", "文字列:'{print $1}'"],
  ['0 «9 * * 1-5 /a.sh', '動かす日時:9', { cron: true }], ['0 9 * * 1-5 «/a.sh', 'コマンド:/a.sh', { cron: true }],
  // ヒアドキュメント
  ['cat <<E\n$(«date)\nE', 'コマンド:date'], ["cat <<'E'\n$(«date)\nE", '文字列:$(date)\n'],  ['cat <<E\na «$x\nE', '変数:$x'], ["cat <<'E'\na «$x\nE", '文字列:a $x\n'], ['bash <<E\n«ls\nE', 'コマンド:ls'],
  // エイリアスや、覚えさせた名前の後ろの引数
  ['alias l=ls\nl «-l a', 'オプション:-l'], ['alias l="ls -F"\nl -l «a', '引数:a'], ['alias s="sudo "\nalias l=ls\ns l «-l', 'オプション:-l'], ['alias g=git\ng log --format=«%H', 'オプションの値:%H'], ['alias e="echo a"\ne "$«x"', '変数:$x'], ['hash -p /bin/ls l; l «-l', 'オプション:-l'],
  // 書きかけ
  ['echo "«a', '文字列:"a'], ['echo $(«ls', 'コマンド:ls'], ['«', null],
];
for (const [src, want, options] of LIST) is(src, at(src, options), want);
is('登録したエイリアス', at('«gs -s', { aliases: new Map([['gs', 'git status']]) }), 'エイリアス:gs');

is('何の大きさなのかも書く', (() => { const k = kindAt(explain('traceroute example.com 60'), 24); return k && k.text; })(), 'パケットの大きさ（バイト）');

// 使用例
const example = (/** @type {string} */ marked) => { const k = kindAt(explain(marked.replace('«', '')), marked.indexOf('«')); return k && k.example; };
is('オプションの使用例', example('tar -xf a.tar «-C /opt'), 'tar -xzvf backup.tar.gz -C /tmp');
is('オプションの値の使用例', example('tar -xf a.tar -C «/opt'), 'tar -xzvf backup.tar.gz -C /tmp');
is('まとめて書いたオプションは、その文字の例', /-\w*t/.test(example('tar -«tf a.tar') || ''), true);
is('サブコマンドの使用例', example('git «clone x'), 'git clone https://github.com/git/git.git');
is('サブコマンドのあるときは、コマンドの名前には例を付けない', example('«git clone x'), undefined);
is('使用例には、何をするかの説明を付ける', (() => { const k = kindAt(explain('find /tmp'), 0); return k && [k.example, (k.say || '').replace(/[\x01\x02]/g, '')]; })(), ["find . -type f -name '*.log'", '. の中から、名前が *.log に合うファイルを探して、名前を表示する']);
is('引数には例を付けない', example('ls «src'), undefined);
is('今の入力と同じ例は出さない', example('«rmdir empty_dir') === 'rmdir empty_dir', false);
is('中で動くコマンドの使用例', (example('sudo «ls') || '').slice(0, 2), 'ls');

// 説明の文に出てくる短いコード
const of = (/** @type {string} */ src, /** @type {string} */ code) => { const k = kindOf([explain(src)], code); return k && k.label; };
is('変数は $ なしでも分かる', of('for h in web1; do echo $h; done', 'h'), '変数');
is('文字列は引用符なしでも分かる', of('echo "a b"', 'a b'), '文字列');
is('2 つの種類で使っていれば決めない', of('ls=1; ls', 'ls'), null);
is('入力にないもの', of('ls', 'x'), null);

// どの位置でも止まらず、範囲がその位置を含む。語の上なら、何かの種類が決まる
const srcs = fs.readFileSync(path.join(root, 'tools/test/cases.tsv'), 'utf8').split('\n').map((l) => l.split('\t')[0]).filter(Boolean);
for (const src of [...srcs, ...globalThis.CommandExamples.map((e) => e.cmd)]) {
  const now = explain(src);
  let wrong = '';
  for (let i = 0; i < src.length && !wrong; i++) {
    const k = kindAt(now, i);
    if (k ? i < k.start || i >= k.end || !k.label : !now.errors.length && /[\w$'"-]/.test(src[i])) wrong = `${i} 文字目`;
  }
  is(src, wrong, '');
}
console.log(`種類: ${count} 件\n${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
process.exit(bad ? 1 : 0);
