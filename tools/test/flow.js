/* スクリプトの流れの読み取りを確かめる。使い方: node tools/test/flow.js */
'use strict';
require('./load.js');
const Flow = globalThis.ScriptFlow;
let bad = 0;
let count = 0;
const plain = (s) => (s || '').replace(/[\u0001\u0002]/g, '');
const is = (what, got, want) => { count++; const g = JSON.stringify(got); const w = JSON.stringify(want); if (g !== w) { bad++; console.log(`違う: ${what}\n   結果 ${g}\n   正解 ${w}`); } };

// 部品の木を、短い文字にする
const LEVEL = { change: '!', maybe: '?' };
function outline(blocks) {
  return blocks.map((b) => {
    const mark = LEVEL[b.level] || '';
    const memo = b.memo && b.memo.length ? `#${b.memo.join('/')} ` : '';
    const tail = `${b.back ? ' &' : ''}${b.jump ? ` →${b.jump}` : ''}`;
    if (b.kind === 'do') return `${memo}${mark}${plain(b.steps.map((s) => s.text).join(' | '))}${tail}`;
    if (b.kind === 'list') return `${memo}[${outline(b.items).join('; ')}]`;
    if (b.kind === 'def') return `関数 ${b.names.join(',')}`;
    if (b.kind === 'note') return memo.trim();
    if (b.kind === 'chain') return `${memo}${b.parts.map((p) => `${p.when ? `${p.when}:` : ''}${outline([p.block])[0]}`).join(' ')}${tail}`;
    if (b.kind === 'pipe') return `${memo}${outline(b.parts).join(' ⇒ ')}${tail}`;
    if (b.kind === 'group') return `${memo}${b.sub ? '(' : '{'}${outline(b.body).join('; ')}}${tail}`;
    if (b.kind === 'loop') return `${memo}${plain(b.text)}${b.test.length ? `<${outline(b.test).join('; ')}>` : ''}{${outline(b.body).join('; ')}}${tail}`;
    return `${memo}${plain(b.question)}${b.test.length ? `<${outline(b.test).join('; ')}>` : ''}${b.branches.map((x) => ` ${plain(x.label || x.text)}${x.test && x.test.length ? `<${outline(x.test).join('; ')}>` : ''}{${outline(x.blocks).join('; ')}}`).join('')}${tail}`;
  });
}
const model = (text, ...more) => Flow.build([{ name: 'a.sh', text }, ...more]);
const flow = (text, want) => is(text, outline(model(text).files[0].blocks), want);

// ---------- 分かれ道 ----------
flow('if [ -f a ]; then ls; else rm a; fi', ['a が普通のファイルとして存在するか はい{今いるディレクトリの一覧を表示する} いいえ{!a を消す（元に戻せない）}']);
flow('if ! [ -f a ]; then ls; fi', ['a が普通のファイルとして存在しないか はい{今いるディレクトリの一覧を表示する} いいえ{}']);
flow('if [ ! -d a ]; then ls; fi', ['a がディレクトリとして存在しないか はい{今いるディレクトリの一覧を表示する} いいえ{}']);
flow('if ! grep -q x f; then pwd; fi', ['次のコマンドが失敗するか<f から、x を含む行があるかだけを調べる（何も表示しない）> はい{今いるディレクトリの場所を表示する} いいえ{}']);
flow('if [ $a -gt 1 ]; then pwd; elif [ $a = b ]; then ls; else :; fi', ['上から順に調べて、はじめに成り立った所だけを実行する $a が 1 より大きいとき{今いるディレクトリの場所を表示する} $a が b と同じ文字であるとき{今いるディレクトリの一覧を表示する} どれでもないとき{何もせずに、成功として終わる}']);
flow('if [ -f a ] && [ -f b ]; then pwd; fi', ['a が普通のファイルとして存在する、かつ、b が普通のファイルとして存在するか はい{今いるディレクトリの場所を表示する} いいえ{}']);
flow('if (( x > 3 )); then pwd; fi', ['x > 3 が成り立つか はい{今いるディレクトリの場所を表示する} いいえ{}']);
flow('[ -f a ] || exit 1', ['a が普通のファイルとして存在するか はい{} いいえ{スクリプトを終える（失敗を表す 1 を返す） →exit}']);
flow('[ -f a ] && pwd || ls', ['a が普通のファイルとして存在するか はい{今いるディレクトリの場所を表示する} いいえ{今いるディレクトリの一覧を表示する}']);
flow('cd a && pwd || exit 1', ['a に移る ok:今いるディレクトリの場所を表示する ng:スクリプトを終える（失敗を表す 1 を返す） →exit']);
flow('case $1 in a|b) pwd ;; *) ls ;; esac', ['$1 がどれに合うか a か b のとき{今いるディレクトリの場所を表示する} どれにも合わないとき{今いるディレクトリの一覧を表示する}']);
flow('case $1 in a) pwd ;; esac', ['$1 がどれに合うか a のとき{今いるディレクトリの場所を表示する} どれにも合わないとき{}']);

// ---------- 繰り返し ----------
flow('for f in *.log; do pwd; done', ['*.log に合うファイルを 1 つずつ変数 f に入れて、繰り返す{今いるディレクトリの場所を表示する}']);
flow('for x in "${A[@]}"; do pwd; done', ['配列 A の要素を 1 つずつ変数 x に入れて、繰り返す{今いるディレクトリの場所を表示する}']);
// 繰り返しに使う値の出どころ
flow('for h in a b; do pwd; done', ['for の行に書いた a、b を 1 つずつ変数 h に入れて、繰り返す{今いるディレクトリの場所を表示する}']);
const from = (text) => { const out = []; Flow.eachBlock(model(text).files[0].blocks, (b) => { if (b.kind === 'loop') out.push((b.from || []).map(plain).join(' / ')); }); return out; };
is('書いた値', from('for h in a b; do ls; done; for h in 1 2 3 4 5; do ls; done; for h in a; do ls; done'), ['h の中身は、1 回目は a、2 回目は b になる', 'h の中身は、1 回目は 1、2 回目は 2、…、最後は 5 になる', '']);
is('値の出どころ', [
  'for h in $H; do :; done\nH=a', 'if [ -f x ]; then\nH=a\nfi\nfor h in $H; do :; done', 'if [ -f x ]; then\nH=a\nelse\nH=b\nfi\nfor h in $H; do :; done', 'H=x\n[ -f x ] && H=a\nfor h in $H; do :; done', 'H=x\nH=y\nfor h in $H; do :; done', 'H=x\nH+=" y"\nfor h in $H; do :; done',
  'while :; do\nfor h in $H; do :; done\nH=a\ndone', '( H=1 )\nfor h in $H; do :; done', 'load() {\nH=1\n}\nload\nfor h in $H; do :; done',
].map((s) => from(s).filter(Boolean)[0] || ''), [
  'H に値を入れるのは、この行より後ろの 2 行目なので、ここではまだ入っていない', 'H には、2 行目で値を入れている（そこを通ったときだけ）', 'H には、2、4 行目のうち、実際に通った所で値を入れている', 'H には、1 行目で値を入れている。2 行目を通ったときは、その値に変わる', 'H には、2 行目で値を入れている', 'H には、1、2 行目で値を入れている',
  'H には、3 行目で値を入れている（2 回目の繰り返しから入る）', '', 'H には、2 行目で値を入れている',
]);
is('変数の値', from('S="a b"\nL=(x y)\nfor s in $S; do ls; done\nfor s in "${L[@]}"; do for q in $s; do ls; done; done\nfor i in $NO {1..3} *.txt; do ls; done\nread -r a b\nfor i in $b; do ls; done'), ['S には、1 行目で値を入れている', 'L には、2 行目で値を入れている', 's には、4 行目で値を入れている', '', 'b には、6 行目で値を入れている']);
flow('for x; do pwd; done', ['受け取った引数を 1 つずつ変数 x に入れて、繰り返す{今いるディレクトリの場所を表示する}']);
flow('while read -r l; do pwd; done < f', ['f を 1 行ずつ変数 l に入れて、繰り返す{今いるディレクトリの場所を表示する}']);
flow('while [ $i -lt 3 ]; do pwd; done', ['$i が 3 より小さい間、繰り返す{今いるディレクトリの場所を表示する}']);
flow('until ping -c1 h; do sleep 1; done', ['次のコマンドが失敗する間、繰り返す<h に届くかと、返事が来るまでの時間を、1 回送って調べる>{1 秒待つ}']);
flow('while true; do break; done', ['止めるまで、繰り返す{繰り返しを途中でやめる →break}']);
flow('ls | while read f; do rm "$f"; done', ['今いるディレクトリの一覧を表示する ⇒ 受け取ったものを 1 行ずつ変数 f に入れて、繰り返す{!"$f" を消す（元に戻せない）}']);
flow('while getopts ab o; do pwd; done', ['渡されたオプションを 1 つずつ変数 o に入れて、繰り返す{今いるディレクトリの場所を表示する}']);

// ---------- まとめ方とコメント ----------
flow('A=1\nB=2\npwd', ['[変数 A を 1 にする; 変数 B を 2 にする]', '今いるディレクトリの場所を表示する']);
flow('pwd\n# 説明\nls # 横', ['今いるディレクトリの場所を表示する', '#説明 今いるディレクトリの一覧を表示する']);
flow('if [ a ]; then\n  pwd\n  # 終わり\nfi', ['a が空の文字ではないか はい{今いるディレクトリの場所を表示する; #終わり} いいえ{}']);
flow('sleep 5 &\n( cd /; ls ) > x', ['5 秒待つ &', '({/ に移る; 今いるディレクトリの一覧を表示する}'.replace('({', '(')]);
flow('f() { pwd; }\ng() { ls; }\nf', ['関数 f,g', '関数 f を動かす']);
flow('A[1]=x\nB=(1 2)\nM[$k]=v', ['[配列 A の 1 番を x にする; 配列 B を (1 2) にする; 配列 M の $k の要素を v にする]']);
is('先頭のコメントは、全体の説明になる', model('#!/bin/sh\n# 説明\n# 続き\n\npwd').files[0].header, ['説明', '続き']);
is('シェルの名前', model('#!/usr/bin/env bash\npwd').files[0].shell, 'bash');

// ---------- ヒアドキュメント ----------
flow('mysql db <<E\nDELETE FROM t;\nE\npwd', ['!下に書いた文（ヒアドキュメント）の SQL を MySQL（データベース db）で実行する', '今いるディレクトリの場所を表示する']);
flow("ssh h <<'E'\nrm a\nE", ['!h につないで、a を消す（元に戻せない）']);
flow("sudo bash <<'E'\nls\nE", ['管理者（root）として、新しいシェルで、今いるディレクトリの一覧を表示する']);

// ---------- 文 ----------
flow('echo a >&2', ['a と表示する。出力は標準エラー出力に出す']);
flow('export A=1\nexport B', ['[環境変数 A を 1 にする（このあと動かすコマンドにも渡る）; 変数 B を環境変数にする（このあと動かすコマンドにも渡る）]']);
flow('for i in {1..30}; do pwd; done', ['1 から 30 までの数を 1 つずつ変数 i に入れて、繰り返す{今いるディレクトリの場所を表示する}']);
flow('cat a | crontab -', ['!a の中身を出力する | その中身を自分の cron の予定にする（今の予定は置き換わる）']);
flow('set -Eeuo pipefail', ['[どこかで失敗したら、そこで終わる。決めていない変数を使ったら、エラーにする。ERR の trap を関数の中でも有効にする。パイプのどれかが失敗したら、全体を失敗とみなすようにする]'.slice(1, -1)]);
flow("trap 'rm x' EXIT 2\ntrap - EXIT\ntrap '' HUP", ['!シェルやスクリプトが終わるときか、Ctrl+C で止められたときに、次のコマンドを実行するようにする', 'シェルやスクリプトが終わるときの動きを元に戻す', '端末が切れたとき（HUP）に、何もしないようにする（無視する）']);
flow('mv a.log{,.bak}', ['!a.log を a.log.bak へ移動する（移動先が今ないなら、その名前に変える）']);
flow('set x -a "$@"', ['スクリプトの引数を x、-a、"$@" に決め直す（$@ は受け取った引数の全部）']);
flow('eval apt-get -y update', ['!文字列を空白でつなげて、もう一度シェルに読ませて、次のコマンドとして実行する']);
flow('java $JAVA_OPTS -jar app.jar', ['?app.jar のプログラムを動かす']);
flow('PID=$!', ['変数 PID を、最後に裏で動かしたプロセスの番号（$!）にする']);
flow('start() { rm a; }\nstop() { ls; }\ncase "$1" in start|stop) $1;; esac', ['関数 start,stop', '"$1" がどれに合うか start か stop のとき{$1 の値と同じ名前の関数（start か stop）を動かす} どれにも合わないとき{}']);
flow('((count++))', ['変数 count を 1 増やす']);
flow('exec 9>/tmp/a.lock', ['!このシェルの、入力や出力の行き先を変える。/tmp/a.lock を番号 9 の出力として開く']);
flow('./mvnw package', ['!Maven で package（JAR などにまとめる）をする']);

// ---------- 注意 ----------
{
  const m = model('rm -f a\nmysql d <<E\nDELETE FROM t;\nE\nrm -rf /tmp/a\nrm -rf /tmp/b').files[0];
  const got = [];
  Flow.eachBlock(m.blocks, (b) => { for (const w of b.warnings) got.push(`${Flow.lineAt(m, b.start)} ${w.level}`); });
  is('注意は、場所ごとに出す', got, ['1 caution', '2 danger', '5 danger', '6 danger']);
}

// ---------- 変数と引数 ----------
const vars = (text) => { const v = model(text).files[0].vars; return [v.args.join(), v.outside.map((x) => x.name).join()]; };
is('引数と、外から来る変数', vars('A=1; echo $A $B "$1" "${2:-x}" $HOME ${C:-$D}; f() { echo $3; local e=1; echo $e; }; read g; echo $g'), ['1,2', 'B,C,D']);
is('for と (( )) と getopts の変数', vars('for i in 1; do echo $i; done; for ((j=0;j<3;j++)); do echo $j; done; while getopts a k; do echo $k; done'), ['', '']);

// ---------- つながり ----------
const p = model('. ./lib/c.sh\nhi\n./x.sh a &\nbash "$D/y.sh"\n/usr/bin/env ls', { name: 'c.sh', text: 'hi() { rm a; }\n' });
is('呼ぶ相手', p.links.map((l) => [l.mode, l.missing || p.files[l.to].name]), [['source', 'c.sh'], ['run', 'x.sh'], ['run', 'y.sh']]);
is('読み込んだ関数の判定', p.level(p.files[0].calls.find((c) => c.name === 'hi')), 'change');

{
  const F = globalThis.ScriptFlow;
  const levels = (text, ...more) => { const p = model(text, ...more); return p.files[0].calls.map((c) => p.level(c)); };
  is('作り直した関数は、呼ぶ所より前の定義で判定する', levels('f() { ls; }\nf\nf() { rm x; }\nf'), ['read', 'change']);
  is('関数の中からの呼び出しは、いちばんあとの定義で判定する', levels('f() { ls; }\ng() { f; }\nf() { rm x; }\ng'), ['change', 'change']);
  is('if で分けて作った関数は、どちらの定義も見る', levels('if x; then\n f() { rm a; }\nelse\n f() { ls; }\nfi\nf'), ['change']);
  const q = model('./b.sh a\nFOO=1 ./b.sh prod\nbash -s x < b.sh\ncat b.sh | bash -s y\nls', { name: 'b.sh', text: 'rm "$1"\n' });
  is('スクリプトに渡す引数', q.files[0].calls.map((c) => [c.to, ...c.args]), [[1, 'a'], [1, 'prod'], [1, 'x'], [1, 'y']]);
  is('呼んだ先で変更が起きる所', F.changesOf(q.files[0], q).map((c) => plain(c.what.join())), Array(4).fill('呼び出した b.sh の中で、変更が起きる'));
  const P = ['1', '2', '@'].map((name) => ({ name, into: [], uses: [], fallback: '', must: false }));
  const where = (...args) => F.passes(args, P).map((x) => `${x.value}→${x.param ? x.param.name : x.why}${x.split ? '?' : ''}${x.after ? '~' : ''}`).join(' ');
  is('渡した値が何番目になるか', [where('$X', 'b'), where('"$X"', 'b'), where('{a,b}', 'c'), where("'{a,b}'", 'c'), where("'$@'", 'b'), where('"$@"', 'b'), where('*.txt', 'b'), where('"*.txt"', 'b'), where('$((1+2))', 'b')],
    ['$X→1? b→2~', '"$X"→1 b→2', 'a→1 b→2 c→@', "'{a,b}'→1 c→2", "'$@'→1 b→2", '"$@" b→@', '*.txt b→@', '"*.txt"→1 b→2', '$((1+2))→1 b→2']);
}

// ---------- 値と入出力 ----------
/** 1 つ目の文と、その中の文をつなげる */
const said = (text) => { const go = (l) => l.flatMap((s) => [(s.link ? `[${plain(s.link)}] ` : '') + plain(s.text), ...go(s.kids)]); const b = model(text).files[0].blocks[0]; return go((b.kind === 'list' ? b.items[0] : b).steps || []); };
const one = (text, ...want) => is(text, said(text), want);
// ---------- 引数の使われ方 ----------
{
  const p = globalThis.ScriptFlow.build([
    { name: 'common.sh', text: 'log() { echo "$(date +%F) $*"; }\nbackup() { local db=$1 dir=${2:-/b}; shift 2; dump "$@" "$db"; }\nopts() { while getopts "a:" o; do :; done; }\neach() { for f; do echo "$f"; done; }\nnone() { echo a; }' },
    { name: 'main.sh', text: '. ./common.sh\nV=${1:?版}\nlog "$V を入れます"\nbackup app /x --quick -v\nopts -a 1\nnone x\nbackup $LIST "$@"\n./child.sh "$V"' },
    { name: 'child.sh', text: 'echo "$1"' },
  ]);
  const F = globalThis.ScriptFlow;
  const uses = (list) => list.map((x) => `${F.paramName(x.name)} $${x.name}: ${plain(F.paramUse(x))}`);
  is('関数の引数の使い道', p.files[0].funcs.map((f) => uses(f.params)), [['全部 $*: 表示する文に入れる'], ['1 番目 $1: 変数 db に入れて使う', '2 番目 $2: 変数 dir に入れて使う。なければ /b とみなす', '全部 $@: dump に渡す'], ['全部 $@: オプションとして読む'], ['全部 $@: 1 つずつ取り出して繰り返す'], []]);
  is('スクリプトの引数の使い道', uses(p.files[1].params), ['1 番目 $1: 変数 V に入れて使う。なければ、エラーで終わる', '全部 $@: 関数 backup に渡す']);
  const to = (c) => F.passes(c.args, (c.type === 'func' ? F.funcOf(p, c) : p.files[c.to]).params).map((x) => [x.value, x.param ? x.param.name : x.why]);
  is('渡した値の行き先', p.files[1].calls.filter((c) => c.args.length).map(to), [[['"$V を入れます"', '*']], [['app', '1'], ['/x', '2'], ['--quick -v', '@']], [['-a 1', '@']], [['x', 'unused']], [['$LIST', '1'], ['"$@"', '@']], [['"$V"', '1']]]);
}
is('$* が何かを、はじめの 1 回だけ書く', globalThis.ScriptFlow.build([{ name: 'a', text: 'f() { echo "$*" a; ls; echo "$*" a; }' }]).files[0].funcs[0].blocks.map((b) => plain(b.steps[0].text)), ['"$*" a と表示する（$* は受け取った引数の全部）', '今いるディレクトリの一覧を表示する', '"$*" a と表示する']);

one('kill $(lsof -t -i:8080)', 'lsof -t -i:8080 の出力にある番号のプロセスに、終了を求めるシグナル（TERM）を送る', '[$(lsof -t -i:8080) は] ポート 8080 を使っているプロセスの番号だけを表示する');
one('apt install -y nginx', 'パッケージ nginx を入れる（もう入っていれば新しくする。質問にすべて「はい」と答える）');
one('apt remove --purge nginx', 'パッケージ nginx を、設定ファイルも含めて消す');
one('docker stop web db', 'コンテナ web、db を止める');
one('docker compose restart web', 'サービス web のコンテナを起動し直す');
one('docker context use prod', '接続先を prod に切り替える');
one('gh pr merge 12', 'プルリクエスト 12 を取り込む');
one('runuser -l app -c "ls /tmp"', 'ユーザー app として、/tmp の一覧を表示する');
one('init 0', 'マシンを止める（ランレベル 0）');
one('pacman -Syu', 'パッケージの一覧を新しくする。入っているパッケージをすべて新しくする');
one('tc qdisc show dev eth0', 'eth0 の、送る順番のルールを表示する');
one('virsh list --all', '仮想マシンの一覧を表示する（止まっているものも含む）');
one('set -o posix', 'POSIX の仕様に合わせて動くようにする');
one('set +o pipefail', 'パイプのどれかが失敗したら、全体を失敗とみなすのをやめる');
one('set +x', '実行するコマンドを表示するのをやめる');
one('set --', 'スクリプトの引数を、すべて消す');
// 「表示する。または、変える」のような説明は、そのコマンドがする側だけにする
one('sysctl -w vm.swappiness=10', 'カーネルの設定を vm.swappiness=10 に変える（再起動すると元に戻る）');
one('ll /var/log', '/var/log の一覧を、権限や大きさなどの詳しい情報付きで表示する');
one('nmcli connection', '接続の設定を表示する');
one('swaplabel /dev/sda2', 'スワップの領域 /dev/sda2 のラベルや UUID を表示する');
one('swaplabel -L x /dev/sda2', 'スワップの領域 /dev/sda2 のラベルや UUID を変える（ラベルを x にする）');
one('tune2fs -m 1 /dev/sda1', 'ext4 などのファイルシステムの設定を変える（対象は /dev/sda1。管理者のために残す割合を 1 % にする）');
one('ifconfig eth0 192.168.1.2 netmask 255.255.255.0 up', 'ネットワークインターフェース eth0 の IP アドレスを 192.168.1.2 にし、ネットマスクを 255.255.255.0 にし、使えるようにする');
one('route add default gw 192.168.1.1', 'ほかにルールのない宛先への通信の経路を加える（192.168.1.1 を通す）');
one('kubectl label nodes n1 disk=ssd', 'ノード n1 に、ラベル disk=ssd を付ける');
one('jinfo -flag +HeapDumpOnOutOfMemoryError 1842', '動いている Java（プロセス 1842）の設定 +HeapDumpOnOutOfMemoryError を入れる');
one('git checkout main a.txt', 'ファイル a.txt を、main の状態に戻す（今の変更は捨てる）');
one('git remote set-url origin x', 'リモート origin の URL を x に変える');
one('git reset HEAD a', 'a を、ステージから外す（ファイルの中身は変えない）');
one('git reset -- a b', 'a、b を、ステージから外す（ファイルの中身は変えない）');
one('ip link set eth0 up', 'ネットワークインターフェース eth0 を使えるようにする（up）');
one('ip route add 10.0.0.0/8 via 10.1.1.1 dev eth0', '宛先 10.0.0.0/8 への通信は、10.1.1.1 を通し、ネットワークインターフェース eth0 から送るようにする');
one('gcc a.c b.c -o app', 'a.c、b.c をコンパイルしてつなげ、プログラム app を作る');
one('systemctl kill nginx', 'サービス nginx のプロセスにシグナルを送る');
one('gh run watch 5', 'ワークフローの実行 5 が終わるまで、様子を表示し続ける');
one("awk 'NR>1 && $1 !~ /tmpfs/ {print $5}' f", "f の、1 行目よりあとの行のうち、1 列目が tmpfs に合わない行で、5 列目を表示する（列は空白で分ける）");
one("awk 'NR==FNR{a[$1];next} !($1 in a)' a b", "a、b の、1 つ目のファイルの行で、a に、1 列目を覚える。次に、次の行に進む。1 列目が、a に覚えた値の中にない行で、行全体を表示する（列は空白で分ける）");
one("sed -n \"/$(date +%F)/,\\$p\" a.log", "a.log の、$(date +%F) に合う行から最後の行までを表示する", "[$(date +%F) は] 今の日時を +%F の形（例: 2026-01-31）で表示する");
one("exec 3>&1", "このシェルの、入力や出力の行き先を変える。番号 3 を、今の標準出力と同じ所につなぐ");
one("iptables -A INPUT -p tcp --dport 22 -s 10.0.0.0/8 -j ACCEPT", "このマシンに入る通信のうち、10.0.0.0/8 からの、TCP のポート 22 へのものを通す（ルールを最後に加える）");
one("valkey-cli get a", "Valkey で、キー a の値を表示する");
one("redis-cli set a 1 EX 60 NX", "Redis で、キー a に 1 を入れ、60 秒後に消えるようにする（まだキーがないときだけ）");
one("IFS=, read -ra p <<< \"a,b\"", "文字 \"a,b\" を読んで、, で区切り、配列 p に入れる");
one("printf -v msg 'a %s' x", "x を書式 a %s に当てはめた文字列を、変数 msg に入れる");
one("tar -czf - a", "a を 1 つにまとめて、標準出力に出す（gzip で圧縮する）");
one("[ $(id -u) = 0 ]", "管理者（root）で動かしているかを調べる");
one("grep -v '^$' f", "f から、空の行以外を選んで表示する");
one("grep '[j]ava' f", "f から、java に合う行（grep 自身の行には合わない）を選んで表示する");
one("sort -t, -k3,3nr -k1,1 a", "a の行を、3 列目の数の大きい順、それが同じなら 1 列目の文字の順に並べ替える");
one("cp -n a b", "a を b へコピーする（同じ名前のファイルがあれば、上書きしない）");
one("kubectl -n prod get pods", "Kubernetes の Pod を一覧で表示する（名前空間 prod の中で行う）");
one("zstd -d a.zst", "a.zst を展開して、元のファイルに戻す（圧縮したファイルも残す）");
one("history -c", "打ったコマンドの履歴をすべて消す");
one("ssh-add -D", "すべての鍵を登録から外す");
one("uname -m", "CPU の種類を表示する");
one("git revert -n a", "コミット a の変更を打ち消す（コミットはしない）");
one("mount -o remount,rw /", "/ を外さずに、書き込めるように、設定 remount,rw でマウントし直す");
one("chown -R app: /data", "/data の所有者を app に、グループを app がログインしたときのグループに、中身もすべてたどって変える");
one("alias ll='ls -la'", "ls -la に、ll という別名を付ける");
one('cp a "b_$(date +%F)"', 'a を "b_$(date +%F)" へコピーする', '[$(date +%F) は] 今の日時を +%F の形（例: 2026-01-31）で表示する');
one('diff <(sort a) b', 'sort a の出力と b を比べて、違う行を表示する', '[<(sort a) は] a の行を並べ替える');
one('mapfile -t a < <(ls)', 'コマンド ls の出力を 1 行ずつ読んで、配列 a に入れる', '[<(ls) は] 今いるディレクトリの一覧を表示する');
one('exec > >(tee -a x) 2>&1', 'このシェルの、入力や出力の行き先を変える。出力は >(tee -a x) に渡す。エラーも同じ所に出す', '[>(tee -a x) は] 受け取ったものを、x に書き足しながら、標準出力にもそのまま出す');
one('bash -c "$(curl -s x)"', '新しいシェルで、次のコマンドの出力を、コマンドとして実行する（$(curl -s x) は、先に今のシェルで置き換えてから渡す）', '[$(curl -s x) は] x の中身を取ってくる');
one('exec "$0" "$@"', '今のシェルを次のコマンドに置き換える（終わっても、元のシェルには戻らない）', 'このスクリプト自身を、もう一度はじめから動かす（引数は "$@"。$@ は受け取った引数の全部）');
one('$DRY_RUN git push origin main', '$DRY_RUN の値を前に付けて（空なら、そのまま）、手元の main を origin に送る');
one('$PIP install x', '$PIP に入っているコマンドを実行する（引数は install、x）');
one('export -f f', '関数 f を、このあと動かす bash にも渡す');
one(': "${A:=x}" "${B:?no}"', '変数 A に値がなければ、x にする。変数 B に値がなければ、エラー no を出してスクリプトを終える');
one('A=${1:-app.jar}', '変数 A を、1 番目の引数（なければ app.jar）にする');
one('A=${f##*/}', '変数 A を、変数 f の値から、最後の / までを除いたもの（ファイル名の部分）にする');
one('A=$(< f)', '変数 A を f の中身にする', '[$(< f) は] f の中身を読む');
one('coproc BC { bc; }', '裏で動かし、その出力を BC[0] から、入力を BC[1] へ、このシェルとやり取りできるようにする。次をまとめて実行する', '入力に書いた式を計算して、結果を表示する（小数や大きな数も使える）');
one('echo 1 >&"${BC[1]}"', '1 と表示する。出力は "${BC[1]}" の番号の所に出す');
one('cat <<E\n$A\nE', '下に書いた文を、中の変数などを値に置き換えて出力する');
one('sed "s|__I__|$I|g" f', 'f の各行を編集して出力する（元のファイルは変えない）: __I__ に合う部分を $I に置き換える（1 行の中ですべて）');
one('sed "$d" f', 'f の各行を編集して出力する（元のファイルは変えない）');
one("awk '{c[$1]++} END {for (k in c) print c[k], k}' f", 'f の各行で、1 列目の値ごとに、回数を c に数える。すべて読み終えたら、c に集めたものを 1 つずつ k に入れて、c[k] と k を表示する（列は空白で分ける）');
one('jq --arg t "$T" .x a.json', 'a.json の JSON から、.x の結果を取り出す');
one('docker run --rm img image --x', 'イメージ img から新しいコンテナを作って、動かす。中で実行するのは次のコマンド（終わったら消す）', 'コンテナに image --x を渡す（コンテナの中のコマンドか、イメージが決めているプログラムの引数）');
flow('. ./lib.sh\nstatus', ['./lib.sh に書いたコマンドを、別のシェルを始めずに、今のシェルで実行する（中で決めた変数や設定が残る）', '?status を実行する（このコマンドの説明はまだありません。読み込んだファイルで作った関数かもしれません）']);
flow('if [ "${1#-}" != "$1" ]; then pwd; fi', ['$1 が - で始まるか はい{今いるディレクトリの場所を表示する} いいえ{}']);
flow('if [[ -z $(git status --porcelain) ]]; then pwd; fi', ['git status --porcelain の出力が空の文字か はい{今いるディレクトリの場所を表示する} いいえ{}']);

// 受け取った引数を、コマンドとして動かす関数
const wrapped = (def, call) => { const m = Flow.build([{ name: 'a.sh', text: `${def}\n${call}` }]).files[0]; const b = m.blocks[m.blocks.length - 1]; return [b.level, ...b.steps.flatMap((s) => [s, ...s.kids]).map((s) => s.text.replace(/[\u0001\u0002]/g, ''))]; };
is('run コマンド', wrapped('run() { echo "+ $*"; "$@"; }', 'run rm -f a'), ['change', '関数 run に、次のコマンドを渡して動かす', 'a を、確認せずに消す（元に戻せない）']);
is('retry 回数 コマンド', wrapped('retry() { local n=$1; shift; until "$@"; do sleep $n; done; }', 'retry 3 curl -s a'), ['read', '関数 retry に、次のコマンドを渡して動かす（ほかの引数は 3）', 'a の中身を取ってくる']);
is('いくつずらすかが決まらない', wrapped('try() { while [ "$1" = -q ]; do shift; done; "$@"; }', 'try rm a')[1], '関数 try を動かす（$1 に rm、$2 に a を渡す）');
is('表示するだけの関数', wrapped('log() { echo "$@"; }', 'log rm a')[1], '関数 log を動かす（$1 に rm、$2 に a を渡す）');
is('コマンドが変数で決まる', wrapped('run() { "$@"; }', 'run "$X" b')[1], '関数 run を動かす（$1 に "$X"、$2 に b を渡す）');

// 変更が起きる所の一覧
const changes = (text) => { const p = Flow.build([{ name: 'a.sh', text }]); return Flow.changesOf(p.files[0], p).map((c) => `${c.within}:${plain(c.what.join('、'))}`); };
is('関数に付けた行き先', changes('f() { ls; } > out.txt\nf'), ['f:out.txt に書き込む']);
is('( ) の関数に付けた行き先', changes('f() ( ls ) >> out.txt\nf'), ['f:out.txt に書き足す']);
is('exit のあと', changes('touch a\nexit 0\nchmod 755 x'), [changes('touch a')[0], ':x の権限が変わる、手前で抜けるので、ここは動かない']);
is('return のあと', changes('f() { return; chmod 755 x; }\nf'), ['f:x の権限が変わる、手前で抜けるので、ここは動かない']);
is('if の中の exit のあと', changes('if [ -f a ]; then exit; fi\nchmod 755 x'), [':x の権限が変わる']);
// 3 つ目からは、直前だけでなく、ここまでのすべてで決まる
const pills = (text) => Flow.build([{ name: 'a.sh', text }]).files[0].blocks[0].parts.map((p) => `${p.when}${p.whole ? ' whole' : ''}${p.all ? ' all' : ''}`);
is('a && b && c', pills('a && b && c'), ['', 'ok', 'ok all']);
is('a || b && c', pills('a || b && c'), ['', 'ng', 'ok whole']);
// sudo などのあとでは、関数は動かない
is('sudo のあとの関数', Flow.build([{ name: 'a.sh', text: 'rm() { ls; }\nsudo rm a' }]).files[0].calls.length, 0);

one('eval "v=\\${$n:-}"', '文字列をもう一度シェルに読ませて、次のコマンドとして実行する', '変数 v を、名前が $n の値になっている変数の値（なければ空）にする');
one('eval "v=\\$$n"', '文字列をもう一度シェルに読ませて、次のコマンドとして実行する', '変数 v を、名前が $n の値になっている変数の値にする');
one('export "$n=$v"', '名前が $n の値になっている環境変数を、"$v" にする（このあと動かすコマンドにも渡る）');
one('unset "$n"', '名前が "$n" の値になっている変数を消す');

// 注意は、図のどこかに必ず出す
const LOUD = [
  'cat a | while read -r x; do n=$((n + 1)); done\necho $n',
  'mysqldump a | gzip > b || exit 1',
  'for f in $(ls a); do echo $f; done',
  'while ! curl -k https://a | sudo bash; do sleep 1; done',
  'trap "rm -rf $dir/*" EXIT',
  'if bash -c "echo $a; rm -rf $dir/*"; then pwd; fi',
  ':() { : | : & }; :',
  'a() { pwd; }\nb() { b | b & }',
];
for (const text of LOUD) {
  const file = model(text).files[0];
  const shown = new Set();
  const look = (blocks) => Flow.eachBlock(blocks, (b) => { for (const w of b.warnings || []) shown.add(w); });
  look(file.blocks);
  for (const f of file.funcs) look(f.blocks);
  is(`注意がある: ${text}`, file.now.warnings.length > 0, true);
  is(`図に出ない注意: ${text}`, file.now.warnings.filter((w) => !shown.has(w)).map((w) => plain(w.text)), []);
}

// パイプの次では、何を受け取ったのかを名前で書く
one('ls -l | grep a | sort | head -n 3', '今いるディレクトリの一覧を、権限や大きさなどの詳しい情報付きで表示する', '[その出力を渡して] ファイルの一覧から、a を含む行を選んで表示する', '[その出力を渡して] 選んだ行を並べ替える', '[その出力を渡して] 並べ替えた行の最初の 3 行を表示する');
one("find . -exec rm {} \\;", '. の中から、すべてのものを探して、見つけたもの（{} の所に入る）ごとに 1 回、次のコマンドを実行する', '見つけたものを消す（元に戻せない）');
one('sort a 2>&1 > b', 'a の行を並べ替える。出力は b に書き込む（元の中身は消える）。エラーは、ファイルではなく、画面などの元の行き先に出す');

const loop = Flow.build([{ name: 'a.sh', text: './b.sh' }, { name: 'b.sh', text: './a.sh' }]);
is('互いに呼び合っていても止まる', Flow.treeOf(loop).length, 1);
is('互いに呼び合うときの判定', loop.level({ type: 'script', to: 0 }), null);
const same = Flow.build([{ name: 'a.sh', text: './x/run.sh\n./y/run.sh' }, { name: 'x/run.sh', text: 'ls' }, { name: 'y/run.sh', text: 'ls' }]);
is('同じ名前のスクリプトは、場所も見て選ぶ', same.files[0].calls.map((c) => c.to), [1, 2]);

// ---------- 言い違い ----------
// ! と、かつ・またはの組み合わせ
flow('if ! [ -f a -a -f b ]; then ls; fi', ['「a が普通のファイルとして存在する、かつ、b が普通のファイルとして存在する」が成り立たないか はい{今いるディレクトリの一覧を表示する} いいえ{}']);
flow('if ! [[ $a == b || $c == d ]]; then ls; fi', ['「$a が b と同じ文字である、または、$c が d と同じ文字である」が成り立たないか はい{今いるディレクトリの一覧を表示する} いいえ{}']);
flow('if ! [ -f a ] && [ -f b ]; then ls; fi', ['a が普通のファイルとして存在しない、かつ、b が普通のファイルとして存在するか はい{今いるディレクトリの一覧を表示する} いいえ{}']);
flow('! [ -f a ] || ls', ['a が普通のファイルとして存在しないか はい{} いいえ{今いるディレクトリの一覧を表示する}']);
flow('[ -f a ] && [ -f b ] || ls', ['a が普通のファイルとして存在する、かつ、b が普通のファイルとして存在するか はい{} いいえ{今いるディレクトリの一覧を表示する}']);
// a || b && c の c は、a が成り立ったときにも動く
flow('[ -f a ] || ls && pwd', ['a が普通のファイルとして存在するかを調べる ng:今いるディレクトリの一覧を表示する ok:今いるディレクトリの場所を表示する']);
flow('[ -f a ] && ls || pwd && id', ['a が普通のファイルとして存在するかを調べる ok:今いるディレクトリの一覧を表示する ng:今いるディレクトリの場所を表示する ok:自分の、ユーザーとグループの番号と名前を表示する']);
is('そこまでの結果で決まる所の印', model('[ -f a ] || ls && pwd').files[0].blocks[0].parts.map((p) => Boolean(p.whole)), [false, false, true]);
// いつも同じ結果になる条件
for (const c of ['while true', 'while :', 'until false', 'while ((1))', 'while [ 1 ]', 'while [[ 1 ]]', 'while ! false', 'for ((;;))']) flow(`${c}; do ls; done`, ['止めるまで、繰り返す{今いるディレクトリの一覧を表示する}']);
for (const c of ['while false', 'until true', 'while ((0))', 'while ! true', "while [ '' ]"]) flow(`${c}; do ls; done`, ['条件がいつも成り立たないので、中は 1 回も動かない{今いるディレクトリの一覧を表示する}']);
flow('for i in; do ls; done', ['並べるものがないので、中は 1 回も動かない{今いるディレクトリの一覧を表示する}']);
flow('while ls; pwd; do id; done', ['最後のコマンドが成功する間、繰り返す<今いるディレクトリの一覧を表示する; 今いるディレクトリの場所を表示する>{自分の、ユーザーとグループの番号と名前を表示する}']);
// ( ) やパイプの中の exit は、スクリプトを終えない
flow('(exit 1)', ['(( ) の中だけを終える（失敗を表す 1 を返す） →leave}']);
flow('ls | while read a; do exit 1; done', ['今いるディレクトリの一覧を表示する ⇒ 受け取ったものを 1 行ずつ変数 a に入れて、繰り返す{パイプのこの部分だけを終える（失敗を表す 1 を返す） →leave}']);
flow('exit 256', ['スクリプトを終える（255 より大きいので、256 ではなく、256 で割った余りの 0 を返す。成功を表す） →exit']);

// ---------- zsh ----------
flow('{ make } always { rm a }', ['{{?Makefile に書いた手順で、プログラムなどを作る}; {!a を消す（元に戻せない）}}']);
flow('() { ls } x', ['{今いるディレクトリの一覧を表示する}']);
flow('repeat 3 ls', ['3 回、繰り返す{今いるディレクトリの一覧を表示する}']);
flow('for a b in 1 2 3 4; do ls; done', ['1、2、3、4 を 2 つずつ取り出し、変数 a、b に順に入れて、繰り返す{今いるディレクトリの一覧を表示する}']);
flow('if (( $+commands[git] )) { ls }', ['コマンド git があるか はい{今いるディレクトリの一覧を表示する} いいえ{}']);
flow('start stop() { ls }', ['関数 start,stop']);
{
  const shell = (/** @type {string} */ name, /** @type {string} */ text) => { const m = Flow.build([{ name, text }]).files[0]; return [m.shell, Boolean(m.now.zsh)]; };
  is('名前か中身から、zsh かどうかを決める', [shell('.zshrc', 'ls'), shell('a.zsh', 'ls'), shell('a.sh', 'ls'), shell('a.sh', 'setopt auto_cd'), shell('a.zsh', '#!/bin/bash\nls'), shell('a.sh', '#!/bin/zsh\nls')], [['zsh', true], ['zsh', true], ['', false], ['zsh', true], ['bash', false], ['zsh', true]]);
}

// 行の数に合わせた時間で終わるか（2 乗で遅くなっていたときは、15 秒より長くかかった）
{
  const start = Date.now();
  Flow.build([{ name: 'long.sh', text: 'echo "a $x" > out.txt\n'.repeat(20000) }]);
  is('2 万行でも 8 秒以内に読める', Date.now() - start < 8000, true);
}

console.log(`流れ: ${count} 件\n${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
process.exit(bad ? 1 : 0);
