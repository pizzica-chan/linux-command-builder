/* プロセス、サービス、ユーザー、ディスク、ソフトウェアの導入のコマンド。書き方は base.js を参照 */
(function (root) {
  'use strict';
  const { add } = root.CommandDict;
  // 5m のような時間を「5 分」にする。変数のときは、書いたまま見せる
  const DURATION = (x, raw, shown) => {
    const m = /^(\d+(?:\.\d+)?)([smhd]?)$/.exec(raw || '');
    if (raw === 'infinity') return '止められるまで、ずっと';
    return m ? `${x.code(m[1])} ${{ s: '秒', m: '分', h: '時間', d: '日' }[m[2] || 's']}` : `${shown}（単位がなければ秒）`;
  };

  // ---------- プロセスとメモリ ----------

  // ps の -o に書ける項目。Tab キーでの補完（complete.js）でも使う
  const PS_COLUMNS = { pid: '番号（PID）', ppid: '親の番号（PPID）', pgid: 'プロセスグループの番号', sid: 'セッションの番号', user: 'ユーザー', uid: 'ユーザーの番号', group: 'グループ', '%cpu': 'CPU の使用率', pcpu: 'CPU の使用率', '%mem': 'メモリの使用率', pmem: 'メモリの使用率', rss: '使っているメモリの量', vsz: '仮想メモリの量', etime: '動いている時間', etimes: '動いている秒数', time: '使った CPU の時間', lstart: '始めた日時', start: '始めた時刻', stat: '状態', state: '状態', s: '状態', tty: '端末', tt: '端末', ni: 'nice 値', nice: 'nice 値', pri: '優先度', nlwp: 'スレッドの数', lwp: 'スレッドの番号', tid: 'スレッドの番号', psr: '動いている CPU の番号', cmd: 'コマンド', args: 'コマンド', command: 'コマンド', comm: 'コマンドの名前', wchan: '待っているカーネルの処理' };
  root.CommandDict.PS_COLUMNS = PS_COLUMNS;
  // 番号や名前が、シグナルにないもの
  const noSignal = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    if (info.opts.some((/** @type {any} */ o) => /^-[lL]$/.test(o.key))) return '';
    const o = info.opts.find((/** @type {any} */ x) => /^(?:-s|-n|--signal)$/.test(x.key) && x.value && !(x.valueWord && x.valueWord.dynamic) && root.ShellScan.notSignal(x.value));
    const i = info.items.find((/** @type {any} */ x) => x.type === 'unknown' && /^-(?:\d+|(?:SIG)?[A-Z][A-Z0-9]+)$/.test(x.name) && root.ShellScan.notSignal(x.name.slice(1)));
    return o || i ? `${C(o ? o.value : i.name.slice(1))} というシグナルはないので、エラーになり、何も送らない` : '';
  };

  add('ps', {
    also: '--forest f -H e -j j',
    cat: 'process',
    style: 'ps',
    sum: '動いているプロセスの一覧を表示する',
    args: '',
    opts: `
      * a | ほかのユーザーのプロセスも表示する（端末から動かしたもの。- を付けずに書くオプション）
      * u | ユーザー、CPU やメモリの使用率なども表示する（- を付けずに書くオプション）
      * x | 端末につながっていないプロセスも表示する（- を付けずに書くオプション）
      * -e -A | すべてのプロセスを表示する
      * -f | 親プロセスの番号や、コマンドの引数なども表示する
      * f | 親子の関係を、木の形で表示する（- を付けずに書くオプション）
      * -u -U U --user =ユーザー | ユーザー {v} のプロセスだけを表示する
      * -p p --pid =番号 | 番号が {v} のプロセスだけを表示する
      * -o o --format =項目 | 表示する項目を {v} にする
      * --sort =項目 | {v} の順に並べる（- を付けると大きい順）
      -C =コマンド | 名前が {v} のコマンドのプロセスだけを表示する
      -l | 優先度や状態などを含む、長い形で表示する
      -F | -f より多くの項目を表示する
      -H | 親子の関係を字下げで表示する
      -L | スレッドも表示する
      -T | この端末のプロセスをスレッドごとに表示する
      -a | 端末から動かしたプロセスを表示する（セッションの先頭のものは除く）
      -d | セッションの先頭のもの以外の、すべてのプロセスを表示する
      -w w | 幅を広げて表示する（2 つ付けると、長さの制限がなくなる）
      -t t --tty =端末 | 端末 {v} のプロセスだけを表示する
      l | 優先度や状態などを含む、長い形で表示する（- を付けずに書くオプション）
      e | コマンドのあとに、環境変数も表示する（- を付けずに書くオプション）
      -j | プロセスグループとセッションの番号も表示する
      j | 親のプロセス、プロセスグループ、セッションの番号も表示する（- を付けずに書くオプション）
      m | スレッドも表示する（- を付けずに書くオプション）
      --ppid =番号 | 親プロセスの番号が {v} のプロセスだけを表示する
      --forest | 親子の関係を木の形で表示する
      --no-headers --no-heading | 見出しの行を表示しない
      -h h | 見出しの行を表示しない
    `,
    say: (x) => {
      const all = x.has('-e') || (x.has('a') && x.has('x'));
      const SORT = { '%mem': 'メモリの使用率', pmem: 'メモリの使用率', '%cpu': 'CPU の使用率', pcpu: 'CPU の使用率', rss: 'メモリの使用量', time: '使った CPU の時間', pid: 'プロセスの番号', etime: '動いている時間', vsz: '仮想メモリの量', nlwp: 'スレッドの数' };
      const by = /^([-+]?)([%\w]+)$/.exec(x.raw('--sort'));
      const LONG = by && by[2] === 'etime';
      const sort = !x.has('--sort') ? '' : LONG ? `、動いている時間の${by[1] === '-' ? '長い' : '短い'}順に` : by && SORT[by[2]] ? `、${SORT[by[2]]}の${by[1] === '-' ? '大きい' : '小さい'}順に` : `、${x.val('--sort')} の順に`;
      const who = x.has('-p') ? `番号が ${x.val('-p')} のプロセスの情報` : x.has('-u') ? `ユーザー ${x.val('-u')} のプロセスの一覧` : x.has('-C') ? `名前が ${x.val('-C')} のプロセスの一覧` : x.has('--ppid') ? `番号が ${x.val('--ppid')} のプロセスから作られたプロセスの一覧` : `動いている${all ? 'すべての' : ''}プロセスの一覧`;
      const thread = x.has('-L', '-T') ? '、スレッドごとに' : '';
      const COL = PS_COLUMNS;
      const cols = x.vals('-o').length ? x.opts('-o').flatMap((/** @type {any} */ o) => (o.value.dynamic ? [''] : String(o.value.value).split(/[\s,]+/).map((c) => COL[c.replace(/(?::\d+)?=.*$|:\d+$/, '').toLowerCase()] || ''))) : [];
      const how = x.has('u') ? '、CPU やメモリの使用率付きで' : x.has('-f', '-F') ? '、詳しい情報付きで' : x.has('-o') ? (cols.length && cols.every(Boolean) ? `、${cols.join('、')}の項目で` : `、${x.val('-o')} の項目で`) : '';
      // 1 つの項目だけのとき
      if (cols.length === 1 && cols[0] && !how.includes('付きで') && x.has('-p', '-C')) return `${who.replace(/の(?:情報|一覧)$/, '')}の${thread ? '、スレッドごとの' : ''}${cols[0]}だけを${sort}表示する`;
      return `${who}を${thread}${how}${sort}表示する`;
    },
  });
  add('top', {
    cat: 'process',
    sum: 'CPU やメモリを使っているプロセスの一覧を、更新しながら表示し続ける（q で終わる）',
    args: '',
    opts: `
      * -b | 画面を書き換えずに、結果を順に出力する（ファイルやほかのコマンドに渡すとき）
      * -n =回数:num | {v} 回表示したら終わる
      * -d =秒数:num | {v} 秒ごとに更新する
      * -u -U =ユーザー | ユーザー {v} のプロセスだけを表示する
      * -p =番号 | 番号が {v} のプロセスだけを表示する
      -o =項目 | {v} の順に並べる
      -c | コマンドの引数まで含めた全体を表示する
      -H | スレッドごとに表示する
      -i | 動いていないプロセスを表示しない
    -O | 並べ替えなどに使える項目の名前を、1 行に 1 つ表示する
    -w --width [=文字数] | -b のときの幅を {v} 文字にする
    -e --scale-task-mem =単位{k:KB;m:MB;g:GB;t:TB;p:PB} | プロセスごとのメモリを {v} の単位で表示する
    -E --scale-summary-mem =単位{k:KB;m:MB;g:GB;t:TB;p:PB;e:EB} | 上のまとめのメモリを {v} の単位で表示する
    -1 --single-cpu-toggle | 上のまとめの CPU を、1 つずつかまとめて表示するかを切り替える
    -S --accum-time-toggle | 終わった子のプロセスの時間も合わせるかを切り替える
    -s --secure-mode | 危険な操作のキーを使えなくする
    -h -V --version | 版と使い方を表示する
    `,
    say: (x) => {
      const who = x.has('-p') ? `番号が ${x.val('-p')} のプロセスの、` : x.has('-u') ? `ユーザー ${x.val('-u')} のプロセスの、` : '';
      const by = `CPU やメモリの使用量を${x.has('-H') ? 'スレッド' : 'プロセス'}ごとに`;
      const times = x.has('-n') ? `${x.val('-n')} 回だけ` : '';
      return `${who}${by}${times}${x.has('-b') ? '出力する' : '表示する'}${x.has('-n') ? '' : x.has('-b') ? '（止めるまで繰り返す）' : '（表示を更新し続ける。q で終わる）'}`;
    },
  });
  add('pgrep', {
    cat: 'process',
    sum: '名前などの条件に合うプロセスの番号を表示する',
    args: 'パターン:pattern?',
    opts: `
      * -f --full | 名前だけでなく、コマンドライン（引数も含む）の全体を調べる
      * -l --list-name | プロセスの名前も表示する
      * -a --list-full | 番号に加えて、コマンドライン（引数も含む）も表示する
      * -u --euid =ユーザー | ユーザー {v} のプロセスだけに絞る
      -c --count | 合ったプロセスの数を表示する
      -n --newest | いちばん新しいものだけを選ぶ
      -o --oldest | いちばん古いものだけを選ぶ
      -v --inverse | 合わないものを選ぶ
      -x --exact | 名前全体が合うものだけを選ぶ
      -i --ignore-case | 大文字と小文字を区別しない
      -P --parent =番号 | 親プロセスの番号が {v} のものだけに絞る
      -t --terminal =端末 | 端末 {v} のプロセスだけに絞る
      -d --delimiter =文字 | 番号を {v} で区切って表示する
    -G --group =グループ | グループ {v} で動いているものを選ぶ
    -U --uid =ユーザー | 動かした本来のユーザーが {v} のものを選ぶ
    -g --pgroup =番号 | プロセスグループが {v} のものを選ぶ
    -s --session =番号 | セッションが {v} のものを選ぶ
    -r --runstates =状態 | 状態が {v}（D、R、S、Z など）のものを選ぶ
    -O --older =秒数:num | 始まってから {v} 秒より長くたったものを選ぶ
    -F --pidfile =ファイル:path | {v} に書いた番号のプロセスを選ぶ
    -L --logpidfile | -F のファイルがロックされていなければ、エラーにする
    -A --ignore-ancestors | 自分を動かした親のプロセスを除く
    -w --lightweight | スレッドも、1 つずつ番号を表示する
    --ns =番号:num | プロセス {v} と同じ名前空間のものを選ぶ
    --nslist =種類 | --ns で見る名前空間の種類を {v} にする
    --cgroup =名前 | cgroup の名前が {v} のものを選ぶ
    `,
    say: (x) => {
      const where = x.has('-f') ? 'コマンドライン（引数も含む）' : '名前';
      const hit = /^[\w ./-]+$/.test(x.rawArg(0) || '') && !/\./.test(x.rawArg(0) || '') && !x.has('-x');
      const user = x.has('-u') ? `ユーザー ${x.val('-u')} の` : '';
      const who = x.args.length ? `${user ? `${user}、` : ''}${hit ? `${where}に ${x.arg(0)} を含${x.has('-v') ? 'まない' : 'む'}` : `${where}が ${x.arg(0)} に合${x.has('-v') ? 'わない' : 'う'}`}プロセス` : user ? `${user}プロセス` : '';
      if (!who) return null;
      const one = x.has('-n') ? 'のうち、いちばん新しいもの' : x.has('-o') ? 'のうち、いちばん古いもの' : '';
      return `${who}${one}の${x.has('-c') ? '数' : x.has('-a') ? '番号とコマンドライン' : x.has('-l') ? '番号と名前' : '番号'}を表示する`;
    },
  });
  add('pstree', {
    cat: 'process',
    sum: 'プロセスの親子の関係を木の形で表示する',
    args: '番号かユーザー?',
    opts: `
      * -p --show-pids | プロセスの番号も表示する
      * -a --arguments | コマンドの引数も表示する
      * -s --show-parents | 親のプロセスもさかのぼって表示する
      * -u --uid-changes | 動かしているユーザーが変わる所に、その名前を表示する
      -c --compact-not | 同じものをまとめずに表示する
      -g --show-pgids | プロセスグループの番号も表示する
      -h --highlight-all | 今のプロセスと、その親を目立たせる
      -H --highlight-pid =番号 | 番号が {v} のプロセスと、その親を目立たせる
      -l --long | 長い行を省略しない
      -n --numeric-sort | 名前ではなく、番号の順に並べる
      -t --thread-names | スレッドの名前を省略せずに表示する
      -T --hide-threads | スレッドを表示しない
      -V --version | 版を表示する
    `,
    say: (x) => (x.args.length ? `${/^\d+$/.test(x.rawArg(0)) ? '番号が' : 'ユーザー'} ${x.arg(0)} のプロセス${x.has('-s') ? 'の親と、' : 'と、'}そこから作られたプロセスの関係を木の形で表示する` : null),
  });
  add('pkill', {
    fail: noSignal,
    also: '-n -o -P -t -G -U -g -s -O -v',
    cat: 'process',
    sum: '名前などの条件に合うプロセスに、シグナルを送る（指定しないと終了を求める）',
    args: 'パターン:pattern?',
    signal: true,
    opts: `
      * -f --full | 名前だけでなく、コマンドライン（引数も含む）の全体を調べる
      * -u --euid =ユーザー | ユーザー {v} のプロセスだけに絞る
      * -x --exact | 名前全体が合うものだけを選ぶ
      --signal =シグナル:signal | {v} のシグナルを送る
      -e --echo | シグナルを送ったものを表示する
      -n --newest | いちばん新しいものだけを選ぶ
      -o --oldest | いちばん古いものだけを選ぶ
      -i --ignore-case | 大文字と小文字を区別しない
      -c --count | 合ったプロセスの数を表示する
      -P --parent =番号 | 親プロセスの番号が {v} のものだけに絞る
      -t --terminal =端末 | 端末 {v} のプロセスだけに絞る
    -G --group =グループ | グループ {v} で動いているものを選ぶ
    -U --uid =ユーザー | 動かした本来のユーザーが {v} のものを選ぶ
    -g --pgroup =番号 | プロセスグループが {v} のものを選ぶ
    -s --session =番号 | セッションが {v} のものを選ぶ
    -r --runstates =状態 | 状態が {v}（D、R、S、Z など）のものを選ぶ
    -O --older =秒数:num | 始まってから {v} 秒より長くたったものを選ぶ
    -F --pidfile =ファイル:path | {v} に書いた番号のプロセスを選ぶ
    -L --logpidfile | -F のファイルがロックされていなければ、エラーにする
    -A --ignore-ancestors | 自分を動かした親のプロセスを除く
    -q --queue =値:num | シグナルと一緒に、数 {v} を渡す
    --ns =番号:num | プロセス {v} と同じ名前空間のものを選ぶ
    --nslist =種類 | --ns で見る名前空間の種類を {v} にする
    --cgroup =名前 | cgroup の名前が {v} のものを選ぶ
    -H --require-handler | そのシグナルを自分で受け取るプロセスだけを選ぶ
    `,
    say: (x) => `${x.has('-u') ? `ユーザー ${x.val('-u')} の${x.args.length ? '、' : ' '}` : ''}${!x.args.length ? (x.has('-u') ? '' : '条件に合う') : `${x.has('-f') ? 'コマンドライン（引数も含む）' : '名前'}${/^[\w /-]+$/.test(x.rawArg(0) || '') && !x.has('-x') ? `に ${x.arg(0)} を含む` : `が ${x.arg(0)} に${x.has('-x') ? 'ぴったり' : ''}合う`}`}プロセスに、${x.signal || '終了を求めるシグナル（TERM）'}を送る`,
  });
  add('kill', {
    fail: noSignal,
    cat: 'process',
    sum: 'プロセスにシグナルを送る（指定しないと終了を求める）',
    args: 'プロセスの番号*',
    signal: true,
    opts: `
      * -s --signal =シグナル:signal | {v} のシグナルを送る
      * -l --list [=シグナル] | シグナルの名前の一覧を表示する
      -n =番号:num | （bash の機能）番号が {v} のシグナルを送る
      -L --table | シグナルの名前と番号の一覧を表示する
    -q --queue =値:num | シグナルと一緒に、数 {v} を渡す
    `,
    say: (x) => {
      // -1 はすべてのプロセス、-123 は、番号が 123 のグループのプロセスすべて
      const raw = x.args.map((_, k) => x.rawArg(k));
      const groups = x.args.filter((_, k) => /^-\d+$/.test(raw[k]) && raw[k] !== '-1').map((a) => a.replace('-', ''));
      const ones = x.args.filter((_, k) => !/^-\d+$/.test(raw[k]));
      const to = raw.includes('-1') ? '自分がシグナルを送れるすべてのプロセス' : [ones.length || !groups.length ? (ones.length === 1 && /\u0002 の出力$/.test(ones[0]) ? `${ones[0]}にある番号のプロセス` : `${ones.every((a) => /^\u0001%/.test(a)) ? 'ジョブ' : 'プロセス'} ${x.join(ones)}`) : '', groups.length ? `グループ ${x.join(groups)} のすべてのプロセス` : ''].filter(Boolean).join(' と、');
      return x.has('-l', '-L') ? 'シグナルの名前を表示する' : x.raw('-n') && x.raw('-n') !== '0' ? `${to} に、${x.signalText(x.raw('-n'))}を送る` : x.raw('-n') === '0' || /何も送らず/.test(x.signal || '') ? `${to} が動いているかを確かめる（シグナルは送らない）` : `${to} に、${x.signal || '終了を求めるシグナル（TERM）'}を送る`;
    },
  });
  add('killall', {
    fail: noSignal,
    also: '-w -i -r -I -o -y',
    cat: 'process',
    sum: '名前が同じプロセスのすべてに、シグナルを送る（指定しないと終了を求める）',
    args: '名前+',
    signal: true,
    opts: `
      * -s --signal =シグナル:signal | {v} のシグナルを送る
      * -i --interactive | 1 つずつ確認する
      * -u --user =ユーザー | ユーザー {v} のプロセスだけに絞る
      * -w --wait | すべて終わるまで待つ
      -I --ignore-case | 大文字と小文字を区別しない
      -r --regexp | 名前を拡張正規表現として扱う
      -e --exact | とても長い名前では完全に同じものだけを選ぶ
      -q --quiet | 見つからなくても何も表示しない
      -v --verbose | シグナルを送れたかどうかを表示する
    `,
    say: (x) => `${x.has('-u') ? `ユーザー ${x.val('-u')} の${x.args.length ? '、' : ' '}` : ''}${x.args.length ? `名前が ${x.join(x.args)} の` : x.has('-u') ? '' : '指定した名前の'}プロセスのすべてに、${x.signal || '終了を求めるシグナル（TERM）'}を送る`,
  });
  add('nohup', { cat: 'process', sum: 'ログアウトしても終わらないようにして、コマンドを実行する', style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: '', say: (x) => `端末を閉じても止まらないようにして、次のコマンドを実行する${x.redirected || x.next ? '' : '（出力先が端末なら、nohup.out に書き足す）'}` });
  add('nice', { say: (x) => { const n = x.raw('-n'); return !x.nested ? (x.has('-n') ? null : '今の優先度を表示する') : n === '' || /^\+?\d+$/.test(n) ? `優先度を ${n.replace('+', '') || 10} だけ下げて（ほかのプロセスに譲って）、コマンドを実行する` : /^-\d+$/.test(n) ? `優先度を ${n.slice(1)} だけ上げて、コマンドを実行する（管理者の権限が必要）` : null; }, cat: 'process', sum: '優先度を変えて、コマンドを実行する', style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: '* -n --adjustment =値:num | 優先度の値（nice 値）を {v} 増やす（指定しないと 10。値は -20 から 19 で、大きいほど、ほかのプロセスに譲る）' });
  add('ionice', { cat: 'process', sum: 'ディスクの読み書きの優先度を変えて、コマンドを実行する', style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: '* -c --class =種類{0:指定なし;1:ほかより必ず先;2:普通;3:ほかが使っていないときだけ} | ディスクを使う順番を「{v}」にする\n* -n --classdata =値:num | -c の 1 と 2 の中での順番を {v} にする（0 から 7。小さいほど先）\n-p --pid =番号 | コマンドを実行する代わりに、動いているプロセス {v} の優先度を変える', say: (x) => (x.has('-p') ? `動いているプロセス ${x.val('-p')} の、ディスクの読み書きの優先度を${x.has('-c', '-n') ? '変える' : '表示する'}` : !x.nested && !x.has('-c', '-n', '-t') ? '今のシェルの、ディスクの読み書きの優先度を表示する' : null) });
  add('gosu su-exec', { cat: 'user', noman: true, sum: 'ユーザーを変えて、コマンドを実行する（コンテナの中でよく使う）', style: 'posix', nest: 1, args: 'ユーザー 実行するコマンド:cmd', opts: '', say: (x) => (x.args.length ? `ユーザー ${x.arg(0)} として、次のコマンドを実行する` : null) });
  add('setpriv', { cat: 'user', sum: 'ユーザーや権限を変えて、コマンドを実行する', style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: '* --reuid =ユーザー | ユーザーを {v} にする\n* --regid =グループ | グループを {v} にする\n--ruid =ユーザー | 実ユーザーだけを {v} にする\n--euid =ユーザー | 実効ユーザーだけを {v} にする\n--rgid =グループ | 実グループだけを {v} にする\n--egid =グループ | 実効グループだけを {v} にする\n* --clear-groups | ほかに入っているグループをすべて外す\n--groups =グループ | ほかに入るグループを {v} にする\n* --init-groups | ほかに入るグループを、そのユーザーの設定に合わせる\n--keep-groups | ほかに入っているグループをそのままにする\n--inh-caps =権限 | 引き継ぐ特別な権限（capability）を {v} のとおりに変える（+名前 で足し、-名前 で外す）\n--ambient-caps =権限 | 自動で引き継がれる特別な権限を {v} のとおりに変える\n--bounding-set =権限 | 持てる特別な権限の範囲を {v} のとおりに変える\n--no-new-privs | setuid などで、今より強い権限を持てないようにする\n--reset-env | TERM 以外の環境変数を消して、HOME などをユーザーに合わせて決め直す\n--pdeathsig =シグナル | 親が終わったときに {v} を受け取るようにする（keep は今のまま、clear は受け取らない）\n--securebits =設定 | 権限の細かい扱い（securebits）を {v} のとおりに変える\n--selinux-label =ラベル | SELinux のラベル {v} で動かす\n--apparmor-profile =名前 | AppArmor のプロファイル {v} で動かす\n-d --dump | 今の権限を表示する\n--list-caps | 特別な権限の一覧を表示する', say: (x) => (x.has('-d') ? '今の権限を表示する' : x.nested ? `${x.has('--reuid') ? `ユーザー ${x.val('--reuid')} として` : 'ユーザーや権限を変えて'}、次のコマンドを実行する` : null) });
  add('timeout', {
   also: '-k',
    cat: 'process',
    sum: '決まった時間を過ぎたら終わらせることにして、コマンドを実行する',
    style: 'posix',
    nest: 1,
    args: '時間:duration 実行するコマンド:cmd',
    opts: `
      * -s --signal =シグナル:signal | 時間を過ぎたら {v} のシグナルを送る（指定しないと TERM）
      * -k --kill-after =時間:duration | 最初のシグナルから {v}たっても動いていたら、KILL シグナルも送る
      --preserve-status | 時間を過ぎたときも、コマンドの終了コードを返す
      --foreground | コマンドが端末から入力を読めるようにする
      -v --verbose | 時間を過ぎてシグナルを送ったとき、そのことを知らせる
    `,
    say: (x) => `${x.word('時間') ? DURATION(x, x.word('時間').value, x.role('時間')[0]) : '決まった時間'}たっても終わらなければ${x.has('-s') ? `、${x.signal}を送って` : ''}止めることにして、次のコマンドを実行する`,
  });
  add('watch', {
    cat: 'process',
    sum: '同じコマンドを繰り返し実行して、結果を画面に表示し続ける（Ctrl+C で終わる）',
    style: 'posix',
    nest: 0,
    // watch は引数をつなげて sh -c に渡す
    nestString: true,
    args: '実行するコマンド:cmd',
    opts: `
      * -n --interval =秒数:num | {v} 秒ごとに実行する（指定しないと 2 秒）
      * -d --differences [=permanent] | 前の結果と違う所を目立たせる
      * -t --no-title | 上の見出しを表示しない
      -g --chgexit | 結果が変わったら終わる
      -e --errexit | コマンドが失敗したら、キーを押すまで止まって、そのあと終わる
      -b --beep | コマンドが失敗したら、音を鳴らす
      -c --color | 色を付ける制御文字を色として表示する
      -x --exec | sh -c を使わずに、コマンドを直接実行する
    `,
    say: (x) => `${x.val('-n') || '2'} 秒ごとに、次のコマンドを実行する（結果を画面に表示し続ける。Ctrl+C で終わる）`,
  });
  add('time', {
    cat: 'process',
    sum: 'コマンドを実行して、かかった時間を表示する',
    say: (x) => (x.has('-o') ? `コマンドを実行して、かかった時間を ${x.val('-o')} に${x.has('-a') ? '書き足す' : '書き込む'}` : null),
    style: 'posix',
    nest: 0,
    args: '実行するコマンド:cmd',
    noman: true,
    opts: `
      * -p --portability | POSIX の決まった形で表示する
      * -v --verbose | 使ったメモリの量なども、詳しく表示する（/usr/bin/time だけ）
      * -f --format =形式 | {v} の形式で表示する（/usr/bin/time だけ）
      * -o --output =ファイル:path | かかった時間を {v} に書き込む（/usr/bin/time だけ）
      -a --append | -o のファイルに書き足す（/usr/bin/time だけ）
      -q --quiet | コマンドが失敗しても、そのことを表示しない（/usr/bin/time だけ）
    `,
  });
  add('free', {
   also: '-s -c',
    cat: 'process',
    sum: 'メモリの使用量と空きを表示する',
    args: '',
    opts: `
      * -h --human | 1.5Gi のような読みやすい単位で表示する
      * -m --mebi | MiB 単位で表示する
      * -g --gibi | GiB 単位で表示する
      * -s --seconds =秒数:num | {v} 秒ごとに、表示を繰り返す
      -c --count =回数:num | {v} 回表示したら終わる
      -t --total | 合計の行も表示する
      -w --wide | 項目を分けて、幅を広く表示する
      -k --kibi | KiB 単位で表示する（指定しないときと同じ）
      -b --bytes | バイト単位で表示する
    -l --lohi | メモリの、低い所と高い所の内訳も表示する
    -L --line | 1 行にまとめて表示する
    -v --committed | 使う約束をしたメモリの量も表示する
    --kilo | 1000 バイト単位で表示する
    --mega | MB（1000 の 2 乗）単位で表示する
    --giga | GB（1000 の 3 乗）単位で表示する
    --tera | TB（1000 の 4 乗）単位で表示する
    --peta | PB（1000 の 5 乗）単位で表示する
    --tebi | TiB（1024 の 4 乗）単位で表示する
    --pebi | PiB（1024 の 5 乗）単位で表示する
    --si | 1024 の代わりに、1000 を区切りにする
    `,
  });
  add('uptime', { say: (x) => (x.has('-p') ? '起動してからの時間を表示する' : x.has('-s') ? '起動した日時を表示する' : null), cat: 'process', sum: '起動してからの時間と、負荷の平均を表示する', args: '', opts: '* -p --pretty | 起動してからの時間だけを読みやすい形で表示する\n* -s --since | 起動した日時を表示する' });
  add('vmstat', { cat: 'process', sum: 'メモリ、ディスク、CPU の様子を表示する', args: '間隔の秒数:num? 表示する回数:num?', opts: '* -S --unit =単位 | {v} の単位で表示する（m や M など）\n-a --active | 使っているメモリと、使っていないメモリの量を表示する\n-d --disk | ディスクの統計を表示する\n-s --stats | いろいろな数の一覧を表示する\n-w --wide | 幅を広く表示する\n-t --timestamp | 日時も表示する', say: (x) => (x.has('-s') ? 'メモリや CPU などのいろいろな数の一覧を表示する' : `${x.has('-d') ? 'ディスクの統計' : 'メモリ、ディスク、CPU の様子'}を${x.arg(0) ? `${x.arg(0)} 秒ごとに${x.arg(1) ? ` ${x.arg(1)} 回` : ''}` : ''}表示する${x.arg(0) && !x.arg(1) ? '（Ctrl+C で終わる）' : ''}`) });
  add('lsof', {
   also: '-p -c',
    cat: 'process',
    sum: '開いているファイルやポートと、それを使っているプロセスを表示する',
    args: 'ファイル:path*',
    shortOptional: ['-i', '-s', '-r', '-F', '+L'],
    valueNext: ['-i', '-s', '-r', '-F', '+L'],
    opts: `
      * -i [=条件] | ネットワークの接続を表示する（:80 のように続けて書くと、そのポートだけ）
      * -p =番号 | 番号が {v} のプロセスだけを表示する
      * -u =ユーザー | ユーザー {v} が開いているものだけを表示する
      * -c =文字 | コマンドの名前が {v} で始まるものだけを表示する
      * -P | ポートを名前（http など）に変えず、番号で表示する
      * -n | IP アドレスをホスト名に変えない（速くなる）
      * -t | プロセスの番号だけを表示する（kill に渡すとき）
      -a | 条件をすべて満たすものだけを表示する（付けないと、どれかを満たすもの）
      +D =場所:path | ディレクトリ {v} の中をすべてたどって調べる
      +d =場所:path | ディレクトリ {v} のすぐ下を調べる
      -s [=形式] | 大きさを表示する。TCP:LISTEN のように続けて書くと、その状態の接続だけを表示する
      +L [=数:num] | リンクの数が {v} より少ないファイルだけを表示する（+L1 と書くと、消したのにまだ使われているもの）
      -d =種類 | {v} の番号や種類のものだけを表示する（cwd は作業しているディレクトリ、txt はプログラム）
      -R | 親プロセスの番号も表示する
      -U | UNIX ドメインソケットだけを表示する
      -l | ユーザーを名前に直さず、番号で表示する
      -r [=秒数:num] | {v} 秒ごとに繰り返す（指定しないと 15 秒）
      -F [=項目] | ほかのプログラムで読みやすい形で表示する
      +c =文字数:num | コマンドの名前を {v} 文字まで表示する
      -w | 注意のメッセージを表示しない
    `,
    say: (x) => {
      const pid = x.has('-p') ? `番号が ${x.val('-p')} のプロセス` : x.has('-c') ? `名前が ${x.val('-c')} で始まるプロセス` : x.has('-u') ? `ユーザー ${x.val('-u')} のプロセス` : '';
      const only = x.has('-t') ? 'の番号だけ' : '';
      const user = pid && x.has('-a') ? `${pid}が使っている` : '';
      if (x.has('-i')) {
        const m = /^([46]?)(tcp|udp)?(@[^:]+)?(?::(.+))?$/i.exec(x.raw('-i') || '');
        const listen = /^tcp:listen$/i.test(x.raw('-s'));
        const kind = m && m[2] ? `${m[2].toUpperCase()} の` : '';
        const what = m && m[4] ? `${kind}ポート ${x.words([m[4]])} ` : m && m[3] ? `${x.words([m[3].slice(1)])} との${kind}通信` : `${kind}ネットワークの通信`;
        if (pid && user) return `${pid}の、${what.trim()}${m && m[4] ? 'の通信' : ''}${listen ? 'のうち、待ち受けているもの' : ''}を表示する`;
        return `${what}${listen ? `${m && m[4] ? 'で' : 'を'}待ち受けている` : m && m[4] ? 'を使っている' : 'をしている'}プロセス${only}を表示する`;
      }
      if (x.has('+L')) return x.raw('+L') === '1' ? '消したのに、まだ使われているファイルと、それを使っているプロセスを表示する' : null;
      const place = x.has('+D') ? `ディレクトリ ${x.val('+D')} の中のファイル` : x.has('+d') ? `ディレクトリ ${x.val('+d')} のすぐ下のファイル` : x.args.length ? x.join(x.args) : '';
      if (place && pid) return x.has('-a') ? `${pid}のうち、${place}${place.endsWith('ル') ? '' : ' '}を使っているもの${only}を表示する` : `${place}${place.endsWith('ル') ? '' : ' '}を使っているプロセスと、${pid}が使っているものを、両方とも表示する（両方に合うものだけにするには、-a を付ける）`;
      if (place) return `${place}${place.endsWith('ル') ? '' : ' '}を使っているプロセス${only}を表示する`;
      if (pid) return `${pid}が使っているファイルや通信を表示する`;
      return `使われているすべてのファイルや通信と、それを使っているプロセス${only}を表示する`;
    },
  });
  add('fuser', { cat: 'process', sum: 'ファイルやポートを使っているプロセスの番号を表示する', args: 'ファイルか番号/tcp:path+', signal: true, opts: '* -k --kill | 使っているプロセスを終わらせる\n* -v --verbose | ユーザーやコマンドの名前も表示する\n* -n --namespace =種類{file:ファイル;tcp:TCP のポート;udp:UDP のポート} | 引数を {v} として扱う\n* -m --mount | そのファイルシステムにあるファイルを使っている、すべてのプロセスを表示する\n-i --interactive | -k のとき、1 つずつ確認する\n-u --user | ユーザーの名前も表示する', say: (x) => {
    if (!x.args.length) return null;
    const ns = { tcp: 'TCP', udp: 'UDP' };
    const what = x.args.map((a, k) => {
      const m = /^(\d+)\/(tcp|udp)$/.exec(x.rawArg(k) || '') || (ns[x.raw('-n')] ? [0, x.rawArg(k), x.raw('-n')] : null);
      return m ? `${ns[m[2]]} のポート ${x.words([m[1]])}` : a;
    }).join(' と ');
    const who = `${what} ${x.has('-m') ? 'のあるファイルシステムのファイル' : ''}を使っているプロセス`;
    return x.has('-k') ? `${who}に、${x.signal || '強制的に終わらせるシグナル（KILL）'}を送る` : `${who}の番号${x.has('-v') ? '、ユーザー、コマンドの名前' : ''}を表示する`;
  } });
  add('jobs', { cat: 'process', builtin: true, sum: 'このシェルのジョブ（裏で動いているコマンドと、止めているコマンド）の一覧を表示する', args: 'ジョブ*', opts: '* -l | プロセスの番号も表示する\n-p | プロセスの番号だけを表示する\n-r | 動いているものだけを表示する\n-s | 止めているものだけを表示する' });
  add('fg', { cat: 'process', builtin: true, sum: 'ジョブ（裏で動いているコマンドや、止めているコマンド）を、手前（端末で操作できる状態）で動かす', args: 'ジョブ?', given: ['ジョブ {1} を、手前（端末で操作できる状態）で動かす'], opts: '' });
  add('bg', { cat: 'process', builtin: true, sum: '止めているジョブ（コマンド）を、裏で動かし続ける', given: ['止めているジョブ {*} を、裏で動かし続ける'], args: 'ジョブ*', opts: '' });
  add('disown', { cat: 'process', builtin: true, sum: 'ジョブ（裏で動いているコマンド）をシェルの管理から外す（シェルを終えても終わらないようにする）', args: 'ジョブ*', opts: '* -h | 管理から外さず、シェルが終わるときに SIGHUP を送らないようにする\n-a | すべてに対して行う\n-r | 動いているものだけに絞る' });
  add('wait', { cat: 'process', builtin: true, sum: 'ジョブ（裏で動いているコマンド）が終わるまで待つ', args: 'ジョブか番号*', opts: '-n | どれか 1 つが終わるまで待つ', say: (x) => (x.has('-n') ? `${x.args.length ? `${x.join(x.args)} のうち、` : '裏で動いているジョブのうち、'}どれか 1 つが終わるまで待つ` : x.args.length ? `${x.args.length === 1 && x.texts[0].text.replace(/"/g, '') === '$!' ? '最後に裏で動かしたコマンド' : `裏で動いているジョブ ${x.join(x.args)} `}が終わるまで待つ` : '裏で動いているジョブ（コマンド）が、すべて終わるまで待つ') });
  add('sleep', { cat: 'process', sum: '決まった時間だけ待つ', args: '待つ時間:duration+', opts: '', say: (x) => (x.args.length ? `${x.args.map((_, k) => DURATION(x, x.rawArg(k), x.arg(k))).join('と ')}待つ` : null) });

  // ---------- サービスと予定 ----------

  const UNIT = 'サービス*';
  add('systemctl', {
   also: '--user --when',
    cat: 'service',
    sum: 'systemd のサービスを、起動、停止、再起動したり、状態を調べたりする',
    args: '',
    globalAnywhere: true,
    opts: `
      * --now | enable と一緒なら今すぐ起動もする。disable や mask と一緒なら今すぐ停止もする
      * --no-pager | 1 画面ずつではなく、すべてを一度に表示する
      * -t --type =種類 | 種類が {v} のものだけを表示する
      * -l --full | 長い行を省略しない
      * --user | システム全体ではなく、自分のユーザーのサービスに対して行う
      -a --all | 動いていないものも表示する
      --state =状態 | 状態が {v} のものだけを表示する
      --failed | 失敗したものだけを表示する
      -n --lines =行数:num | ログを {v} 行表示する
      -q --quiet | 結果を表示しない
      -f --force | enable ではぶつかるリンクを置き換える。reboot などではサービスを順に止めずに進める
      -H --host =ホスト:host | 別のマシン {v} を操作する
      -p --property =項目 | show で、項目 {v} だけを表示する
      --no-block | 終わるのを待たない
      --no-legend | 見出しを表示しない
      --value | show で、項目の名前を付けずに値だけを表示する
      --system | マシン全体のサービスに対して行う（書かなくても同じ）
      --plain | 印や木の形を付けずに表示する
      --no-ask-password | パスワードを聞かない
      --root =場所:path | {v} の中の設定ファイルに対して行う
      -s --signal =シグナル:signal | kill で送るシグナルを {v} にする
    --after | list-dependencies で、それより先に起動するものを表示する
    --before | list-dependencies で、それよりあとに起動するものを表示する
    --reverse | list-dependencies で、それを必要としているものを表示する
    --with-dependencies | status などで、必要としているものも一緒に表示する
    -r --recursive | コンテナの中のものも表示する
    --runtime | 次の再起動までの間だけ有効にする
    --global | すべてのユーザーのサービスに対して行う
    --fail | ほかの作業とぶつかるときは失敗にする
    --job-mode =方式 | ほかの作業とぶつかるときの扱いを {v} にする
    --dry-run | 実際にはせずに、することだけを表示する（電源の操作など）
    --wait | 終わるまで待つ
    --show-transaction | 一緒に行う作業も表示する
    -T | 一緒に行う作業も表示する
    -P =項目 | show で、項目 {v} の値だけを表示する
    -o --output =形式 | ログを {v} の形式で表示する（json、cat、short-iso など）
    -M --machine =名前 | コンテナ {v} の中を操作する
    -i | 終了を止めている仕組みを無視する
    --check-inhibitors =扱い | 終了を止めている仕組みを確かめるかを {v} にする
    --no-wall | 電源を切る前に、ほかの人に知らせない
    --message =文 | 電源の操作の理由として {v} を記録する
    --when =日時 | {v} になってから、電源の操作をする
    --no-reload | enable などのあとで、設定を読み直さない
    --no-warn | enable などで、注意を表示しない
    --kill-whom --kill-who =相手{main:中心のプロセス;control:操作用のプロセス;all:すべて} | kill で、シグナルを送る相手を「{v}」にする
    --kill-value =値 | kill で、シグナルと一緒に数 {v} を渡す
    --what =種類 | clean で消すものを {v}（cache、logs など）にする
    --preset-mode =方式 | preset で変える範囲を {v} にする
    --firmware-setup | 再起動したあと、BIOS（UEFI）の設定の画面にする
    --boot-loader-entry =項目 | 次の再起動で、起動の項目 {v} を使う
    --reboot-argument =値 | 再起動のとき、{v} を渡す
    --image =ファイル:path | ディスクのイメージ {v} の中の設定に対して行う
    --drop-in =名前 | edit で、上書きするファイルの名前を {v} にする
    --timestamp =形式 | 日時の表示の形式を {v} にする
    --legend =値 | 見出しを表示するかを {v}（true か false）にする
    --marked | 印の付いたサービスだけを、起動し直すか読み直させる
    --mkdir | bind などで、場所がなければ作る
    --read-only | bind で、読むだけの形でつなぐ
    --show-types | list-sockets で、種類も表示する
    `,
    subs: {
      status: { sum: '今の状態と、最近のログを表示する', args: UNIT },
      start: { sum: '起動する', args: UNIT },
      stop: { sum: '停止する', args: UNIT },
      restart: { sum: '停止してから起動し直す（止まっていれば起動する）', args: UNIT },
      reload: { sum: '止めずに、設定を読み直させる', args: UNIT },
      'reload-or-restart': { sum: 'できれば止めずに設定を読み直させ、できなければ起動し直す', args: UNIT },
      'try-restart': { sum: '動いているときだけ、起動し直す', args: UNIT },
      enable: { sum: 'マシンの起動のときに、自動で起動するようにする（今は起動しない）', args: UNIT },
      disable: { sum: 'マシンの起動のときに、自動で起動しないようにする（今は止めない）', args: UNIT },
      mask: { sum: 'どんな方法でも起動できないようにする', args: UNIT },
      unmask: { sum: 'mask を取り消す', args: UNIT },
      'is-active': { sum: '動いているかを調べる', args: UNIT },
      'is-enabled': { sum: '自動で起動する設定かを調べる', args: UNIT },
      'is-failed': { sum: '失敗しているかを調べる', args: UNIT },
      'daemon-reload': 'サービスの設定ファイルを変えたあとで、systemd に読み直させる',
      'list-units': { sum: '読み込まれているサービスなどの一覧を表示する', args: 'パターン:pattern*' },
      'list-unit-files': { also: '--state -t', sum: '入っているサービスなどの設定ファイルと、自動で起動するかの一覧を表示する', args: 'パターン:pattern*' },
      'list-timers': { sum: 'タイマーの一覧を、次に動く順に表示する', args: 'パターン:pattern*' },
      'list-sockets': { sum: '待ち受けているソケットの一覧を表示する', args: 'パターン:pattern*' },
      'list-jobs': { sum: '待っているか、実行中の作業の一覧を表示する', args: 'パターン:pattern*' },
      'is-system-running': 'マシンの起動が終わって、正しく動いているかを調べる',
      'show-environment': 'systemd がサービスに渡す環境変数の一覧を表示する',
      'set-environment': { sum: 'systemd がサービスに渡す環境変数を決める', args: '変数=値+', say: (x) => (x.args.length ? `systemd がサービスに渡す環境変数を、${x.join(x.args)} にする` : null) },
      'unset-environment': { sum: 'systemd がサービスに渡す環境変数を消す', args: '変数+', say: (x) => (x.args.length ? `systemd がサービスに渡す環境変数から、${x.join(x.args)} を消す` : null) },
      'import-environment': { sum: '今のシェルの環境変数を、systemd がサービスに渡すものに加える', args: '変数*', say: (x) => (x.args.length ? `今のシェルの環境変数 ${x.join(x.args)} を、systemd がサービスに渡すものに加える` : null) },
      'daemon-reexec': 'systemd そのものを動かし直す（サービスは止まらない）',
      'try-reload-or-restart': { sum: '動いているときだけ、設定を読み直させるか、起動し直す', args: UNIT },
      reenable: { sum: '自動で起動する設定を、いったん外してから付け直す', args: UNIT },
      preset: { sum: '自動で起動するかを、はじめに決めてあった設定に戻す', args: UNIT },
      'set-property': { sum: 'メモリや CPU の上限などの設定を変える', args: 'サービス 設定=値+', say: (x) => (x.args.length > 1 ? `サービス ${x.arg(0)} の設定を ${x.join(x.args.slice(1))} に変える` : null) },
      help: { sum: 'マニュアルを表示する', args: UNIT },
      halt: 'マシンを止める（電源は切らない）',
      hibernate: 'メモリの中身をディスクに書いて、マシンの電源を切る（休止）',
      'hybrid-sleep': 'メモリの中身をディスクにも書いて、マシンをスリープさせる',
      rescue: '管理のための最小限の状態（レスキューモード）に切り替える',
      emergency: '非常用の、いちばん小さい状態に切り替える',
      default: '通常の状態（既定のターゲット）に切り替える',
      'list-dependencies': { say: (x) => (x.args.length ? `サービス ${x.join(x.args)} ${x.has('--reverse') ? 'を必要としている' : 'が必要としている'}、ほかのサービスを木の形で表示する` : null), sum: '必要としているほかのサービスを木の形で表示する', args: UNIT },
      cat: { sum: '設定ファイルの中身を表示する', args: UNIT },
      edit: { say: (x) => (x.args.length ? `サービス ${x.join(x.args)} の${x.has('--full') ? '設定ファイル全体を写したものを' : '設定を上書きするファイルを作って'}、エディターで編集する` : null), sum: '設定を上書きするファイルを作って、エディターで編集する', args: UNIT },
      show: { sum: '設定や状態の項目をすべて表示する', args: UNIT },
      'reset-failed': { sum: '失敗した記録を消す', args: UNIT },
      kill: { sum: 'プロセスにシグナルを送る', args: UNIT },
      poweroff: 'マシンの電源を切る',
      reboot: 'マシンを再起動する',
      suspend: 'マシンをスリープさせる',
      'get-default': '起動したときの状態（ターゲット）を表示する',
      'set-default': { say: (x) => (x.args.length ? `マシンを起動したときの状態（ターゲット）を ${x.arg(0)} にする` : null), sum: '起動したときの状態（ターゲット）を変える', args: 'ターゲット' },
      isolate: { say: (x) => (x.args.length ? `今の状態（ターゲット）を ${x.arg(0)} に切り替えて、それに要らないサービスを止める` : null), sum: '指定したターゲットに切り替え、ほかを止める', args: 'ターゲット' },
    },
    say: (x) => {
      if (!x.sub) return x.has('--failed') ? '失敗したサービスなどの一覧を表示する' : 'systemd が動かしているサービスなどの一覧を表示する';
      if (x.sub.name === 'list-units' && (x.has('--type') || x.has('--state'))) {
        const st = x.raw('--state');
        return `${st === 'running' ? '動いている' : st === 'failed' ? '失敗した' : st ? `状態が ${x.val('--state')} の` : '読み込まれている'}${/^services?$/.test(x.raw('--type')) ? 'サービス' : /^timers?$/.test(x.raw('--type')) ? 'タイマー' : x.has('--type') ? `種類が ${x.val('--type')} のもの` : 'サービスなど'}の一覧を表示する`;
      }
      if (/^list-(?!dependencies)/.test(x.sub.name) && x.args.length) return `${x.sub.sum.replace(/を表示する$|を、次に動く順に表示する$/, '')}のうち、${x.join(x.args)} に合うものを${x.sub.name === 'list-timers' ? '、次に動く順に' : ''}表示する`;
      if (x.sub.name === 'show' && x.has('-p')) return `${x.args.length ? `サービス ${x.join(x.args)}` : 'systemd'} の項目 ${x.vals('-p').join('、')} ${x.has('--value') ? 'の値だけ' : ''}を表示する`;
      if (x.sub.name === 'kill' && x.has('-s') && x.args.length) return `サービス ${x.join(x.args)} のプロセスに、${x.signalText(x.raw('-s'))}を送る`;
      const what = x.args.length ? `サービス ${x.join(x.args)} ` : '';
      const now = x.has('--now') ? (x.sub.name === 'enable' ? '。今すぐ起動もする' : x.sub.name === 'disable' ? '。今すぐ停止もする' : '') : '';
      const p = /^(今の状態|設定|失敗した|必要と|プロセス|マニュアル)/.test(x.sub.sum) ? 'の' : /^(動いているか|自動で起動する設定か|失敗しているか)/.test(x.sub.sum) ? 'が' : 'を';
      return `${what ? `${what}${p}、` : ''}${x.sub.sum}${now}`.replace(/を、(止めずに|できれば止めずに)、?設定を/, 'に、$1設定を').replace('の、', 'の').replace('を、起動', 'を起動').replace('を、停止する', 'を停止する').replace('が、', 'が').replace(/（今は起動しない）(?=。今すぐ)|（今は止めない）(?=。今すぐ)/, '');
    },
  });
  add('journalctl', {
    cat: 'service',
    modes: '--setup-keys --update-catalog --list-catalog --dump-catalog',
    sum: 'systemd が集めたログを表示する',
    args: '条件*',
    shortOptional: ['-b', '-n'],
    // どちらの値も空白を空けて書いてよい（数のときだけ）
    valueNextSigned: ['-b', '--boot', '-n', '--lines'],
    opts: `
      * -u --unit =サービス | サービス {v} のログだけを表示する
      * -f --follow | 新しく出たログをそのまま表示し続ける（Ctrl+C で終わる）
      * -n --lines [=行数] | 最後の {v} 行を表示する
      * -b --boot [=番号] | 今回（-1 なら 1 つ前）の起動から、次に止まるまでのログだけを表示する
      * -r --reverse | 新しいものから順に表示する
      * -p --priority =重要度{emerg:0 番のシステムが使えない状態;alert:1 番のすぐに対応が必要な問題;crit:2 番の重大な問題;err:3 番のエラー;warning:4 番の警告;notice:5 番の知らせ;info:6 番の情報;debug:7 番のデバッグ用の記録} | {v}か、それより重いものだけを表示する（番号が小さいほど重い）
      * -S --since =日時 | {v} 以降のログを表示する
      * -U --until =日時 | {v} までのログを表示する
      * --no-pager | 1 画面ずつではなく、すべてを一度に表示する
      * -e --pager-end | 最後の所を開いて表示する
      * -x --catalog | 説明の文がある記録にはそれも付ける
      -k --dmesg | カーネルのログだけを表示する
      -g --grep =パターン:pattern | 中身が正規表現 {v} に合うものだけを表示する
      -o --output =形式{short:通常の形式;json:JSON;json-pretty:読みやすい JSON;cat:中身だけ;verbose:すべての項目} | {v} の形式で表示する
      -t --identifier =名前 | {v} という名前で記録されたログだけを表示する
      -a --all | 長い項目や、表示できない文字も、すべて表示する
      -q --quiet | 権限がないなどの案内を表示しない
      --disk-usage | ログが使っているディスクの量を表示する
      --vacuum-size =大きさ | 古いログを消して、{v} より小さくする
      --vacuum-time =期間 | {v} より古いログを消す
      --vacuum-files =数:num | 古いログのファイルを消して、{v} 個までにする
      --rotate | 今のログのファイルを閉じて、新しいファイルに切り替える
      --flush | メモリの上（/run）にためているログを、ディスク（/var）に移す
      --sync | まだ書いていないログを、ディスクに書き終える
      --relinquish-var | これからのログを、ディスク（/var）ではなくメモリの上（/run）に書く
      --smart-relinquish-var | /var が別のファイルシステムのときだけ、--relinquish-var と同じことをする
      --header | ログの中身ではなく、ログのファイルの情報を表示する
      --verify | ログのファイルが壊れていないかを調べる
      -F --field =項目 | 項目 {v} に入っている値の一覧を表示する
      -N --fields | 使われている項目の名前の一覧を表示する
      --list-boots | 起動の記録の一覧を表示する
      --user | 自分のユーザーのサービスのログを表示する
    -m --merge | ほかのマシンから集めたログも、まとめて表示する
    -D --directory =場所:path | {v} にあるログのファイルを読む
    --file =ファイル:path | ログのファイル {v} を読む
    --root =場所:path | {v} の中のログを読む
    --image =ファイル:path | ディスクのイメージ {v} の中のログを読む
    -M --machine =名前 | コンテナ {v} のログを表示する
    --namespace =名前 | ログの名前空間 {v} のものを表示する
    --system | システムのログだけを表示する
    --user-unit =サービス | 自分のユーザーのサービス {v} のログを表示する
    --facility =種類 | 種類が {v}（auth、cron など）のログを表示する
    -c --cursor =位置 | 位置 {v} から表示する
    --after-cursor =位置 | 位置 {v} の次から表示する
    --cursor-file =ファイル:path | 前の続きから表示して、終わりの位置を {v} に書き込む
    --show-cursor | 終わりに、位置も表示する
    --case-sensitive [=するか] | -g で、大文字と小文字を区別するかを {v} にする
    --truncate-newline | 1 件ずつ、最初の行だけを表示する
    --output-fields =項目 | 表示する項目を {v} にする
    --no-hostname | マシンの名前を表示しない
    --no-full | 長い行を省略する
    -l --full | 長い行を省略しない（書かなくても同じ）
    --no-tail | -f のときも、古いログをすべて表示する
    --utc | 日時を、協定世界時（UTC）で表示する
    --force | はじめからやり直すように、確かめずに進める
    --interval =時間 | 改ざんを確かめる情報（シール）を作り直す間を {v} にする
    --setup-keys | 改ざんを確かめるための鍵を作る
    --verify-key =鍵 | --verify で使う鍵を {v} にする
    --list-catalog [=番号] | 説明の付いたメッセージの一覧を表示する
    --dump-catalog [=番号] | メッセージの説明の中身を表示する
    --update-catalog | メッセージの説明の一覧を作り直す
    `,
    say: (x) => {
      const parts = [];
      const boot = x.raw('-b');
      const PRI = [['emerg', 'システムが使えない'], ['alert', 'すぐに対応が必要'], ['crit', '重大な問題'], ['err', 'エラー'], ['warning', '警告'], ['notice', '知らせ'], ['info', '情報'], ['debug', 'デバッグ']];
      const level = (PRI.find(([k], n) => k === x.raw('-p') || String(n) === x.raw('-p')) || [])[1];
      // today や "1 hour ago" は、日本語にする
      const when = (/** @type {string} */ k) => {
        const v = x.raw(k);
        const ago = /^(\d+) ?(s|sec|seconds?|m|min|minutes?|h|hours?|d|days?|w|weeks?) ago$/.exec(v) || /^-(\d+) ?(s|sec|seconds?|m|min|minutes?|h|hours?|d|days?|w|weeks?)$/.exec(v);
        const said = { today: '今日の 0 時', yesterday: '昨日の 0 時', now: '今' }[v] || ago && `${ago[1]} ${{ s: '秒', m: '分', h: '時間', d: '日', w: '週間' }[ago[2][0]]}前`;
        return said ? `${said}（${x.code(v)}）` : x.val(k);
      };
      if (x.has('-b')) parts.push(/^-\d+$/.test(boot) ? `${boot.slice(1)} つ前に起動してから、次に止まるまでの` : boot && boot !== '0' ? `起動 ${x.val('-b')} のときの` : '今回起動してからの');
      if (x.has('-u')) parts.push(`サービス ${x.val('-u')} の`);
      if (x.has('-k')) parts.push('カーネルの');
      if (x.has('-p')) parts.push(level ? `重要度が ${x.code(x.raw('-p'))}（${level}）${/^(?:0|emerg)$/.test(x.raw('-p')) ? '' : 'か、それより重い'}` : `重要度が ${x.code(x.raw('-p') || '')} の`);
      if (x.has('-S')) parts.push(`${when('-S')} から${x.has('-U') ? '' : 'あと'}の`);
      if (x.has('-U')) parts.push(`${when('-U')} までの`);
      if (x.has('--disk-usage')) return 'ログが使っているディスクの量を表示する';
      if (x.has('--vacuum-size', '--vacuum-time', '--vacuum-files')) return `${x.has('--rotate') ? '今のログのファイルを閉じて新しいものに切り替えてから、' : ''}古いログを消す（${[x.val('--vacuum-time') && `${x.val('--vacuum-time')} より古いもの`, x.val('--vacuum-size') && `${x.val('--vacuum-size')} より小さくなるまで`, x.val('--vacuum-files') && `ファイルが ${x.val('--vacuum-files')} 個になるまで`].filter(Boolean).join('、')}）`;
      for (const [k, text] of [['--rotate', '今のログのファイルを閉じて、新しいファイルに切り替える'], ['--flush', 'メモリの上（/run）にためているログを、ディスク（/var）に移す'], ['--sync', 'まだ書いていないログを、ディスクに書き終える'], ['--relinquish-var', 'これからのログを、ディスク（/var）ではなくメモリの上（/run）に書くようにする'], ['--smart-relinquish-var', '/var が別のファイルシステムなら、これからのログをメモリの上（/run）に書くようにする'], ['--header', 'ログのファイルの情報を表示する'], ['--verify', 'ログのファイルが壊れていないかを調べる'], ['-N', 'ログで使われている項目の名前の一覧を表示する']]) if (x.has(k)) return text;
      if (x.has('-F')) return `ログの項目 ${x.val('-F')} に入っている値の一覧を表示する`;
      return `systemd が集めたログ${parts.length ? `のうち、${parts.join('、')}もの` : ''}を${x.has('-n') && x.raw('-n') ? `、最後の ${x.raw('-n')} 行だけ` : ''}${x.has('-r') ? '新しい順に' : ''}表示する${x.has('-f') ? '。そのあとも、新しく出たログを表示し続ける（Ctrl+C で終わる）' : ''}`;
    },
  });
  add('service', { modes: '--status-all', cat: 'service', sum: 'サービスを、起動、停止、再起動したり、状態を調べたりする（systemd より前からある書き方）', args: 'サービス 操作 その他*', opts: '* --status-all | すべてのサービスの状態を表示する', say: (x) => ({ start: `サービス ${x.arg(0)} を起動する`, stop: `サービス ${x.arg(0)} を停止する`, restart: `サービス ${x.arg(0)} を起動し直す`, status: `サービス ${x.arg(0)} の今の状態を表示する`, reload: `サービス ${x.arg(0)} に設定を読み直させる` }[x.rawArg(1)] || null) });
  add('shutdown', {
    cat: 'service',
    sum: 'マシンの電源を切る（時刻を書かないと 1 分後）',
    args: '時刻? 知らせる文*',
    opts: `
      * -r --reboot | 電源を切る代わりに、再起動する
      * -h | 電源を切る（指定しないときと同じ）
      * -c | 予定していた電源オフや再起動を取り消す
      -P --poweroff | 電源を切る（指定しないときと同じ）
      -H --halt | マシンを止める（電源は切らない）
      -k | 電源は切らずに、知らせる文だけを送る
      --no-wall | ログインしている人に知らせる文を送らない
    `,
    say: (x) => (x.has('-c') ? '予定していた電源オフや再起動を取り消す' : x.has('-k') ? 'ログインしている人に知らせる文だけを送る（電源は切らない）' : `マシン${x.has('-r') ? 'を再起動する' : x.has('-H') ? 'を止める' : 'の電源を切る'}（${x.rawArg(0) === 'now' ? '今すぐ' : x.arg(0) ? (/^\+\d+$/.test(x.rawArg(0)) ? `${x.rawArg(0).slice(1)} 分後` : `時刻は ${x.arg(0)}`) : '1 分後'}）`),
  });
  add('reboot', { cat: 'service', sum: 'マシンを再起動する', args: '', opts: '-f --force | サービスを順に止めずに、すぐに再起動する\n-p --poweroff | 再起動ではなく、電源を切る\n--halt | 再起動ではなく、マシンを止める' });
  add('poweroff', { cat: 'service', sum: 'マシンの電源を切る', args: '', opts: '-f --force | サービスを順に止めずに、すぐに電源を切る\n--reboot | 電源を切る代わりに、再起動する\n--halt | 電源は切らずに、マシンを止める' });
  add('halt', { say: (x) => (x.has('-p') ? 'OS を止めて、マシンの電源も切る' : x.has('--reboot') ? 'マシンを再起動する' : null), cat: 'service', sum: 'OS を止める（電源は切らず、入ったままにする）', args: '', opts: '-f --force | サービスを順に止めずに、すぐに止める\n-p --poweroff | 電源も切る\n--reboot | 再起動する' });
  add('crontab', {
    cat: 'service',
    sum: '決まった日時に動かすコマンドの予定（cron）を登録する',
    args: '予定のファイル:path?',
    opts: `
      * -l | 今の予定を表示する
      * -e | 今の予定をエディターで編集する
      * -r | 今の予定をすべて消す
      * -u =ユーザー | ユーザー {v} の予定に対して行う
      * -i | -r で消す前に確認する
    `,
    say: (x) => {
      const who = x.val('-u') ? `${x.val('-u')} の` : '自分の';
      if (x.has('-l')) return `${who} cron の予定を表示する`.replace('の cron', 'の cron');
      if (x.has('-e')) return `${who} cron の予定をエディターで編集する`;
      if (x.has('-r')) return `${who} cron の予定をすべて消す`;
      if (x.rawArg(0) === '-' || (!x.args.length && x.stdin)) return `受け取ったものを${who} cron の予定にする（今の予定は置き換わる）`;
      return x.args.length ? `${x.arg(0)} の中身を${who} cron の予定にする（今の予定は置き換わる）` : null;
    },
  });
  add('at', { modes: '-l -d -c', say: (x) => (x.args.length ? `${x.code(x.texts.map((w) => w.value).join(' '))} に 1 回だけ、コマンドを動かす予定を入れる${x.has('-f') ? `（動かすものは ${x.val('-f')} から読む）` : ''}` : null), cat: 'service', sum: '決まった日時に 1 回だけ、コマンドを動かす予定を入れる', args: '日時+', opts: '* -f =ファイル:path | 動かすコマンドを {v} から読む\n* -l | 予定の一覧を表示する\n-d -r | 予定を消す\n-c | 予定に入れたコマンドの中身を表示する\n-q =列 | 予定を入れる列（a から z、A から Z。後ろの列ほど、ほかの処理を優先する）を {v} にする\n-m | 終わったらメールで知らせる\n-t =日時 | {v}（[[CC]YY]MMDDhhmm[.ss] の形式）に動かす' });
  add('dmesg', {
   also: '-w -l',
    cat: 'service',
    sum: 'カーネルのメッセージを表示する',
    args: '',
    opts: `
      * -T --ctime | 日時を読みやすい形で表示する（スリープしたあとは、ずれることがある）
      * -w --follow | 新しく出たメッセージをそのまま表示し続ける
      * -H --human | 色や見やすい日時を付けて、1 画面ずつ表示する
      * -l --level =重要度 | 重要度が {v} のものだけを表示する
      -n --console-level =重要度 | {v} より大事なメッセージだけを、つないだ画面（コンソール）に出すようにする
      -D --console-off | 画面（コンソール）に、メッセージを出さないようにする
      -E --console-on | 画面（コンソール）に、メッセージを出すようにする
      -W --follow-new | これから出るメッセージだけを表示し続ける
      -C --clear | メッセージを消す
      -c --read-clear | 表示したあとで、メッセージを消す
      -k --kernel | カーネルのメッセージだけを表示する
      -x --decode | 種類と重要度を、読める形で付ける
    `,
    say: (x) => (x.has('-C') ? 'カーネルのメッセージを消す' : x.has('-c') ? 'カーネルのメッセージを表示してから消す' : x.has('-n') ? `${x.val('-n')} より大事なメッセージだけを、つないだ画面（コンソール）に出すようにする` : x.has('-D') ? 'カーネルのメッセージを画面（コンソール）に出さないようにする' : x.has('-E') ? 'カーネルのメッセージを画面（コンソール）に出すようにする' : null),
  });

  // ---------- ユーザーと権限 ----------

  add('sudo', {
   also: '-E',
    cat: 'user',
    sum: '管理者（root）として、コマンドを実行する',
    style: 'posix',
    nest: (x) => (x.has('-l', '-e') ? undefined : 0),
    nestAssign: true,
    args: (x) => (x.has('-l') ? '調べるコマンド? その引数*' : x.has('-e') ? 'ファイル:path+' : '実行するコマンド:cmd'),
    opts: `
      * -u --user =ユーザー | root の代わりに、ユーザー {v} として実行する
      * -i --login | そのユーザーでログインしたときと同じ状態のシェルを使う
      * -E --preserve-env [=変数] | 今の環境変数を引き継ぐ
      * -s --shell | シェルを動かす
      * -l --list | 自分に許されているコマンドの一覧を表示する
      -b --background | 裏で実行する
      -n --non-interactive | パスワードを尋ねない（必要なときは失敗する）
      -S --stdin | パスワードを標準入力から読む
      -k --reset-timestamp | パスワードを入れた記録を消す（次はまた尋ねる）
      -K --remove-timestamp | パスワードを入れた記録をすべて消す
      -v --validate | コマンドを実行せずに、パスワードを入れた記録を延ばす
      -H --set-home | HOME を、実行するユーザーのホームにする
      -g --group =グループ | グループ {v} として実行する
      -e --edit | 実行する代わりに、ファイルを編集する（sudoedit と同じ）
      -A --askpass | パスワードを尋ねる別のプログラムを使う
    -B --bell | パスワードを聞くときに、音を鳴らす
    -C --close-from =番号:num | {v} 番以上の入出力を、閉じてから動かす
    -D --chdir =場所:path | {v} に移ってから動かす
    -R --chroot =場所:path | いちばん上の場所を {v} にしてから動かす
    -h --host =ホスト | マシン {v} での権限で動かす
    -N --no-update | パスワードを覚えている時間を延ばさない
    -P --preserve-groups | 今のグループを引き継ぐ
    -p --prompt =文 | パスワードを聞くときの文を {v} にする
    -r --role =役割 | SELinux の役割を {v} にする
    -t --type =種類 | SELinux の種類を {v} にする
    -T --command-timeout =時間 | {v} たったら、コマンドを止める
    -U --other-user =ユーザー | -l で、ユーザー {v} の権限を表示する
    `,
    say: (x) => {
      const who = x.val('-u') ? `ユーザー ${x.val('-u')}` : '管理者（root）';
      if (x.has('-e')) return `${who}として、${x.join(x.args) || 'ファイル'} をエディターで編集する`;
      if (x.has('-l') && x.args.length) return `実行はせずに、コマンド ${x.words(x.args)} を sudo で実行することが許されているかを調べる`;
      if (x.has('-l')) return '自分が sudo で実行できるコマンドの一覧を表示する';
      if (x.nested) return `${who}として、次のコマンドを実行する`;
      if (x.has('-i', '-s')) return `${who}として、シェルを動かす`;
      if (x.has('-k', '-K')) return 'パスワードを入れた記録を消す';
      if (x.has('-v')) return 'パスワードを入れた記録を延ばす';
      return null;
    },
  });
  add('su', {
    cat: 'user',
    sum: '別のユーザーに切り替える（指定しないと root）',
    args: 'ユーザー? シェルへの引数*',
    // 「-」だけの引数は、-l と同じ意味
    dashIs: '-l',
    opts: `
      * -l --login | そのユーザーでログインしたときと同じ環境にする（- だけでも同じ）
      * -c --command =コマンド:script | シェルを開く代わりに、{v} を実行する
      * -s --shell =シェル:path | {v} をシェルに使う
      -m -p --preserve-environment | 今の環境変数を引き継ぐ
    -f --fast | シェルの設定ファイルを読まない（csh など）
    -g --group =グループ | グループを {v} にする
    -G --supp-group =グループ | グループ {v} にも入れる
    -P --pty | 新しい端末を作って、その中で動かす
    --session-command =コマンド:script | コマンド {v} を、新しいセッションを作らずに動かす
    -w --whitelist-environment =変数 | -l でも、環境変数 {v} を引き継ぐ
    `,
    say: (x) => `${x.arg(0) ? `ユーザー ${x.arg(0)}` : 'root'} に切り替え${x.has('-c') ? `て、${x.val('-c')} を実行す` : x.nested ? 'て、次のコマンドを実行す' : ''}る${x.has('-l') || x.args.length > 1 ? `（${[x.has('-l') && 'ログインしたときと同じ環境にする', x.args.length > 1 && `シェルに、引数として ${x.join(x.args.slice(1))} も渡す`].filter(Boolean).join('。')}）` : ''}`,
  });
  add('useradd', {
   also: '-g -d -u',
    cat: 'user',
    sum: 'ユーザーを作る',
    args: 'ユーザー?',
    opts: `
      * -m --create-home | ホームディレクトリも作る
      * -s --shell =シェル:path | ログインしたときのシェルを {v} にする
      * -G --groups =グループ | {v} にも入れる（, で区切って、いくつも書ける）
      * -g --gid =グループ | 主なグループを {v} にする
      * -d --home-dir =場所:path | ホームディレクトリの場所を {v} にする
      * -u --uid =番号:num | ユーザーの番号を {v} にする
      -c --comment =説明 | 説明（氏名など）を {v} にする
      -r --system | サービスを動かすためなどの、システム用のユーザーにする
      -M --no-create-home | ホームディレクトリを作らない
      -e --expiredate =日付 | {v}（YYYY-MM-DD の形式）で使えなくなるようにする
      -N --no-user-group | ユーザーと同じ名前のグループを作らない
      -p --password =暗号化したもの | 暗号化したパスワードを {v} にする
      -D --defaults | 既定の設定を表示する。または、変える
      -k --skel =場所:path | ホームディレクトリに入れるひな形を {v} にする
    -b --base-dir =場所:path | ホームディレクトリを {v} の中に作る
    -f --inactive =日数:num | パスワードの期限が切れて {v} 日たったら、使えなくする
    -K --key =名前=値 | 既定の設定の代わりに {v} を、この 1 回だけ使う
    -l --no-log-init | ログインの記録に加えない
    -U --user-group | 同じ名前のグループも作る
    -o --non-unique | 番号が重なっても作る
    -F --add-subids-for-system | システム用のユーザーでも、コンテナ用の番号を割り当てる
    -R --root =場所:path | {v} の中のファイルに対して行う
    -P --prefix =場所:path | {v} の下のファイルに対して行う
    -Z --selinux-user =ユーザー | SELinux のユーザーを {v} にする
    --badname | 名前のルールを確かめない
    `,
    say: (x) => (x.arg(0) ? `${x.has('-r') ? 'システム用の' : ''}ユーザー ${x.arg(0)} を作る${[x.has('-m') && 'ホームディレクトリも作る', x.has('-G') && `グループ ${x.val('-G')} にも入れる`, x.has('-s') && `ログインしたときのシェルは ${x.val('-s')}`].filter(Boolean).map((t) => `。${t}`).join('')}` : null),
  });
  add('usermod', {
    also: '-s -d -m -e -g -u -c -f -p',
    cat: 'user',
    sum: 'ユーザーの設定を変える',
    args: 'ユーザー',
    opts: `
      * -a --append | -G のグループを今のグループに加える（付けないと、書かなかったグループから外れる）
      * -G --groups =グループ | 入るグループを {v} にする（, で区切って、いくつも書ける）
      * -s --shell =シェル:path | ログインしたときのシェルを {v} にする
      * -L --lock | パスワードでログインできないようにする
      * -U --unlock | -L を取り消す
      -g --gid =グループ | 主なグループを {v} にする
      -d --home =場所:path | ホームディレクトリの場所を {v} にする
      -m --move-home | 今のホームディレクトリの中身も、新しい場所に移す（-d と一緒に使う）
      -l --login =名前 | ユーザーの名前を {v} にする
      -u --uid =番号:num | ユーザーの番号を {v} にする
      -c --comment =説明 | 説明（氏名など）を {v} にする
      -e --expiredate =日付 | {v}（YYYY-MM-DD の形式）で使えなくなるようにする
      -r --remove | -G と一緒に使い、書いたグループから外す
    -f --inactive =日数:num | パスワードの期限が切れて {v} 日たったら、使えなくする
    -o --non-unique | 番号が重なっても変える（-u と使う）
    -p --password =値 | 暗号化したパスワードを {v} にする
    -v --add-subuids =範囲 | コンテナ用のユーザーの番号 {v} を足す
    -V --del-subuids =範囲 | コンテナ用のユーザーの番号 {v} を外す
    -w --add-subgids =範囲 | コンテナ用のグループの番号 {v} を足す
    -W --del-subgids =範囲 | コンテナ用のグループの番号 {v} を外す
    -R --root =場所:path | {v} の中のファイルに対して行う
    -P --prefix =場所:path | {v} の下のファイルに対して行う
    -Z --selinux-user =ユーザー | SELinux のユーザーを {v} にする
    -b --badname | 名前のルールを確かめない
    `,
    say: (x) => {
      const u = x.arg(0) ? `ユーザー ${x.arg(0)}` : 'ユーザー';
      if (x.has('-G') && x.has('-a')) return `${u} をグループ ${x.val('-G')} にも入れる`;
      if (x.has('-G') && x.has('-r')) return `${u} をグループ ${x.val('-G')} から外す`;
      if (x.has('-G')) return `${u} が入るグループを ${x.val('-G')} だけにする（主なグループは変わらない）`;
      if (x.has('-L')) return `${u} が、パスワードでログインできないようにする`;
      if (x.has('-U')) return `${u} が、またパスワードでログインできるようにする`;
      if (x.has('-l')) return `${u} の名前を ${x.val('-l')} に変える`;
      return null;
    },
  });
  add('userdel', { cat: 'user', sum: 'ユーザーを消す', args: 'ユーザー', opts: '* -r --remove | ホームディレクトリとメールも消す\n-f --force | ログインしているときなども消す\n-R --root =場所:path | {v} の中のファイルに対して行う\n-P --prefix =場所:path | {v} の下のファイルに対して行う\n-Z --selinux-user | SELinux のユーザーの対応も消す', say: (x) => `ユーザー ${x.arg(0) || ''} を消す${x.has('-r') ? '。ホームディレクトリの中身も消す' : '（ホームディレクトリは残る）'}` });
  add('groupadd', { cat: 'user', sum: 'グループを作る', args: 'グループ', opts: '* -g --gid =番号:num | グループの番号を {v} にする\n-r --system | システム用のグループにする\n-f --force | もうあるときも、エラーにしない\n-K --key =名前=値 | 既定の設定の代わりに {v} を、この 1 回だけ使う\n-o --non-unique | 番号が重なっても作る\n-p --password =値 | 暗号化したパスワードを {v} にする\n-U --users =ユーザー | はじめから入れるユーザーを {v} にする\n-R --root =場所:path | {v} の中のファイルに対して行う\n-P --prefix =場所:path | {v} の下のファイルに対して行う' });
  add('groupdel', { cat: 'user', sum: 'グループを消す', args: 'グループ', opts: '' });
  add('passwd', { say: (x) => { const who = x.args.length ? `ユーザー ${x.arg(0)}` : '自分'; return x.has('-l') ? `${who} が、パスワードでログインできないようにする` : x.has('-u') ? `${who} が、またパスワードでログインできるようにする` : x.has('-e') ? `${who} が、次のログインでパスワードを変えるようにする` : x.has('-d') ? `${who} のパスワードをなくす` : x.has('-S') ? `${x.has('-a') ? 'すべてのユーザー' : who} のパスワードの状態を表示する` : x.has('-n', '-x', '-w', '-i') ? `${who} のパスワードの期限の設定を変える（${[['-n', '次に変えられるまで'], ['-x', '使えるのは'], ['-w', '知らせるのは期限の'], ['-i', '期限が切れてから使えなくなるまで']].filter(([o]) => x.has(o)).map(([o, t]) => `${t} ${x.val(o)} 日${o === '-w' ? '前から' : ''}`).join('、')}）` : `${who} のパスワードを変える`; }, cat: 'user', sum: 'パスワードを変える（ユーザーを書かないと自分の）', args: 'ユーザー?', opts: '* -l --lock | パスワードでログインできないようにする\n* -u --unlock | -l を取り消す\n* -e --expire | 次のログインで、パスワードを変えさせる\n* -S --status | パスワードの状態を表示する\n-d --delete | パスワードをなくす\n-a --all | -S と使って、すべてのユーザーを表示する\n-i --inactive =日数:num | パスワードの期限が切れて {v} 日たったら、使えなくする\n-k --keep-tokens | 期限の切れたパスワードだけを変える\n-n --mindays =日数:num | 次に変えられるまでの日数を {v} 日にする\n-x --maxdays =日数:num | パスワードを使える日数を {v} 日にする\n-w --warndays =日数:num | 期限の {v} 日前から知らせる\n-q --quiet | 途中の知らせを表示しない\n-r --repository =種類 | {v} に登録したパスワードを変える\n-R --root =場所:path | {v} の中のファイルに対して行う' });
  add('chage', { also: '-M -m -W -E -d -I', cat: 'user', sum: 'パスワードの期限を表示する。または、変える', args: 'ユーザー', opts: '* -l --list | 今の期限の設定を表示する\n* -M --maxdays =日数:num | パスワードを使える日数を {v} 日までにする\n-m --mindays =日数:num | 次に変えられるまでの日数を {v} 日にする\n-W --warndays =日数:num | 期限の {v} 日前から知らせる\n-E --expiredate =日付 | {v} で、このユーザーを使えなくする\n-d --lastday =日付 | 最後にパスワードを変えた日を {v} にする（0 なら、次のログインで変えさせる）\n-I --inactive =日数:num | パスワードの期限が切れてから {v} 日で使えなくする', say: (x) => (x.has('-l') ? `ユーザー ${x.arg(0) || ''} のパスワードの期限を表示する` : x.arg(0) && x.raw('-d') === '0' ? `ユーザー ${x.arg(0)} が、次のログインでパスワードを変えなければならないようにする` : x.arg(0) ? `ユーザー ${x.arg(0)} のパスワードの期限を変える` : null) });
  add('id', { say: (x) => { const who = x.args.length ? `ユーザー ${x.join(x.args)}` : '自分'; return x.has('-G') ? `${who} が入っているグループの${x.has('-n') ? '名前' : '番号'}をすべて表示する` : x.has('-g') ? `${who} の主なグループの${x.has('-n') ? '名前' : '番号'}を表示する` : x.has('-u') ? `${who} の${x.has('-n') ? '名前' : 'ユーザー番号'}を表示する` : `${who} の、ユーザーとグループの番号と名前を表示する`; }, cat: 'user', sum: 'ユーザーとグループの番号と名前を表示する', args: 'ユーザー*', opts: '* -u --user | ユーザーの番号だけを表示する\n* -g --group | 主なグループの番号だけを表示する\n* -G --groups | 入っているグループの番号をすべて表示する\n* -n --name | 番号の代わりに名前を表示する（-u、-g、-G と一緒に使う）\n-r --real | 実効ではなく実際の番号を表示する\n-Z --context | SELinux のラベルだけを表示する\n-z --zero | 値の区切りを、空白の代わりにヌル文字にする\n-a | 何もしない（ほかの版に合わせるために残してある）' });
  add('getenforce', { cat: 'user', sum: 'SELinux（アクセスを厳しく制限する仕組み）が、有効になっているかを表示する', args: '', opts: '' });
  add('setenforce', { cat: 'user', sum: 'SELinux の制限を次に起動するまで切り替える（1 で制限する、0 で記録だけにする）', given: ['SELinux の制限を {1} にする（1 で制限する、0 で記録だけにする。次に起動するまで）'], args: '制限するか', opts: '' });
  add('groups', { say: (x) => `${x.args.length ? `ユーザー ${x.join(x.args)}` : '自分'} が入っているグループの名前を表示する`, cat: 'user', sum: '入っているグループの名前を表示する', args: 'ユーザー*', opts: '' });
  add('whoami', { cat: 'user', sum: '今のユーザーの名前を表示する', args: '', opts: '' });
  add('who', { modes: '-b -r', cat: 'user', sum: '今ログインしている人の一覧を表示する', given: ['記録 {1} から、ログインしている人の一覧を表示する', 'ログインしている、自分の情報を表示する'], args: 'ファイル:path*', opts: '* -b --boot | 最後に起動した日時を表示する\n-H --heading | 見出しを付ける\n-a --all | いろいろな情報をすべて表示する\n-r --runlevel | 今のランレベルを表示する\n-q --count | 名前と人数だけを表示する\n-T -w --mesg --message --writable | 文を送れるかの印（+ か -）も付ける\n-d --dead | 終わったプロセスを表示する\n-l --login | ログインを待っている端末を表示する\n-p --process | init が動かしているプロセスを表示する\n-s --short | 名前、端末、日時だけを表示する（書かなくても同じ）\n-t --time | 時計が最後に変わった日時を表示する\n-u --users | 何もしていない時間とプロセスの番号も表示する\n-m | 今の端末の自分だけを表示する\n--lookup | 名前を DNS で調べて表示する' });
  add('w', { cat: 'user', sum: 'ログインしている人と、その人が何を動かしているかを表示する', given: ['ユーザー {1} がログインしているかと、何を動かしているかを表示する'], args: 'ユーザー?', opts: '-h --no-header | 見出しを表示しない\n-s --short | 短い形で表示する\n-i --ip-addr | ホスト名の代わりに IP アドレスを表示する\n-f --from | どこからログインしたかの表示を切り替える\n-o --old-style | 1 分より短い待ち時間を、空白で表示する\n-u --no-current | 今のプロセスの時間を数えるとき、ユーザー名を無視する\n-p --pids | プロセスの番号も表示する' });
  add('last', { say: (x) => (x.args.length === 1 && x.rawArg(0) === 'reboot' ? `マシンを起動した記録を、新しい順に${x.has('-n') ? ` ${x.val('-n')} 行まで` : ''}表示する` : x.has('-n') || x.num ? `${x.args.length ? `${x.join(x.args)} の、` : ''}ログインとログアウトの記録を、新しい順に ${x.has('-n') ? x.val('-n') : x.num} 行まで表示する` : x.args.length ? `${x.join(x.args)} の、ログインとログアウトの記録を新しい順に表示する` : null), cat: 'user', sum: 'ログインとログアウトの記録を新しい順に表示する', args: 'ユーザーか端末*', num: '{v} 行まで表示する', opts: '* -n --limit =行数:num | {v} 行まで表示する\n-x --system | 電源を切った記録なども表示する\n-F --fulltimes | 日時を省略せずに表示する\n-i --ip | ホスト名の代わりに IP アドレスを表示する\n-a --hostlast | ホスト名を最後の列に表示する\n-f --file =ファイル:path | {v} の記録を読む\n-d --dns | IP アドレスを名前に変えて表示する\n-R --nohostname | つないだ相手を表示しない\n-w --fullnames | 名前を省略せずに表示する\n-s --since =日時 | {v} よりあとのものだけを表示する\n-t --until =日時 | {v} より前のものだけを表示する\n-p --present =日時 | {v} にログインしていた人を表示する\n--time-format =形式{notime:日時なし;short:短い形;full:秒と年まで;iso:ISO 8601 の形式} | 日時を「{v}」で表示する' });
  add('setfacl', { also: '-R -d', cat: 'user', sum: 'ファイルに、細かい権限（ACL）を付ける', args: 'ファイル:path+', opts: '* -m --modify =権限:acl | 権限 {v} を加えるか、変える\n* -x --remove =権限:acl | 加えた権限 {v} を消す\n* -b --remove-all | 加えた権限をすべて消す\n* -R --recursive | ディレクトリの中身も、すべてたどって変える\n-d --default | 中に新しく作るファイルに受け継がせる権限に対して行う', say: (x) => {
    if (!x.args.length) return null;
    const files = x.join(x.args);
    if (x.has('-b')) return `${files} に加えた細かい権限（ACL）をすべて消す`;
    const each = (x.raw('-m') || '').split(',').map((/** @type {string} */ e) => { const m = /^(d(?:efault)?:)?(u(?:ser)?|g(?:roup)?|o(?:ther)?|m(?:ask)?)(?::([^:]*))?:([rwxX-]+)$/.exec(e); return m && [m[0], m[1], m[2][0], m[3] || '', m[4]]; });
    if (!each.every(Boolean)) return `${files} の細かい権限（ACL）を${x.has('-m') ? `${x.val('-m')} に変える` : x.has('-x') ? `消す（${x.val('-x')}）` : '変える'}`;
    // d: で始まるものは、ディレクトリの中に新しく作るファイルに付く権限
    const has = (/** @type {any} */ m) => `${m[1] ? '中に新しく作るファイルに付く、' : ''}${m[2] === 'o' ? 'そのほかの人' : m[2] === 'm' ? '加えた権限の上限' : m[3] ? `${m[2] === 'u' ? 'ユーザー' : 'グループ'} ${x.code(m[3])} ` : m[2] === 'u' ? '持ち主' : '持ち主のグループ'}${m[2] === 'm' ? '' : 'の権限'}（${/** @type {[RegExp, string][]} */ ([[/r/, '読み'], [/w/, '書き'], [/x/i, '実行']]).filter(([re]) => re.test(m[4])).map(([, t]) => t).join('と') || 'なし'}）`;
    // 持ち主やそのほかの人の権限は、もうあるものを変える
    const named = each.every((/** @type {any} */ m) => m[3]);
    return named ? `${files} に、${each.map(has).join('と、')}を加える` : `${files} に、${each.map(has).join('と、')}を設定する`;
  } });
  add('getfacl', { cat: 'user', sum: 'ファイルに付いている細かい権限（ACL）を表示する', args: 'ファイル:path+', opts: '-R --recursive | ディレクトリの中身もすべてたどって表示する\n-p --absolute-names | 先頭の / を取り除かずに表示する' });

  // ---------- ディスク ----------

  add('mount', {
   also: '-o -r -t',
    cat: 'disk',
    sum: 'ディスクなどを、ディレクトリにマウントする（つなげて使えるようにする。引数がないと、今の一覧を表示する）',
    args: 'デバイス:path? マウントする場所:path?',
    opts: `
      * -t --types =種類 | ファイルシステムの種類を {v} にする
      * -o --options =設定 | {v} の設定でマウントする（ro は読むだけ、loop はファイルをディスクとして扱う）
      * -a --all | /etc/fstab に書いてあるものをすべてマウントする
      * -r --read-only | 読むだけにする
      -B --bind | デバイスの代わりに、別のディレクトリをマウントする
      -v --verbose | 途中でしていることも表示する
      -L --label =ラベル | ラベルが {v} のものをマウントする
      -U --uuid =UUID | UUID が {v} のものをマウントする
      -n --no-mtab | /etc/mtab に書かない
    -R --rbind | ディレクトリを、中につないであるものも含めて、別の場所からも見えるようにする
    -M --move | マウントしてある場所を、別の場所に移す
    -c --no-canonicalize | 場所の名前を直さずに使う
    -F --fork | -a のとき、すべてを同時にマウントする
    -f --fake | 実際にはマウントせずに、確かめるだけにする
    -i --internal-only | 種類ごとの補助のプログラムを使わない
    -l --show-labels | 一覧に、ラベルも表示する
    -m --mkdir [=権限] | マウントする場所がなければ作る（権限は {v}）
    -N --namespace =番号 | プロセス {v} の名前空間の中でマウントする
    -O --test-opts =設定 | -a のとき、設定が {v} のものだけに絞る
    -s | 知らない設定があっても、エラーにしない
    -T --fstab =ファイル:path | /etc/fstab の代わりに {v} を使う
    -w --rw --read-write | 書き込みもできる形でマウントする（書かなくても同じ）
    --source =機器 | マウントする機器を {v} にする
    --target =場所:path | マウントする場所を {v} にする
    --target-prefix =場所:path | マウントする場所の前に {v} を付ける
    --onlyonce | もうマウントしてあれば、マウントしない
    --options-mode =方式 | /etc/fstab の設定との合わせ方を {v} にする
    `,
    say: (x) => (/(?:^|,)remount(?:,|$)/.test(x.raw('-o') || '') && x.args.length ? `${x.arg(x.args.length - 1)} を外さずに、${/^(?:remount,rw|rw,remount)$/.test(x.raw('-o') || '') ? '書き込めるように、' : /^(?:remount,ro|ro,remount)$/.test(x.raw('-o') || '') ? '読むだけにするように、' : ''}設定 ${x.val('-o')} でマウントし直す` : x.has('-a') ? '/etc/fstab に書いてあるものをすべてマウントする' : x.args.length === 2 ? `${x.arg(0)} を ${x.arg(1)} にマウントして、使えるようにする` : x.has('--source', '--target') ? `${x.val('--source') || (x.args.length && x.has('--target') ? x.arg(0) : 'ディスクなど')} を${x.has('--target') || x.args.length ? ` ${x.val('--target') || x.arg(0)} にマウントして、使えるようにする` : '、/etc/fstab の設定に従ってマウントする'}` : x.has('-L', '-U') ? `${x.has('-L') ? `名前が ${x.val('-L')} ` : `番号（UUID）が ${x.val('-U')} `}のディスクを${x.args.length ? ` ${x.arg(0)} にマウントして、使えるようにする` : '、/etc/fstab の設定に従ってマウントする'}` : x.args.length ? `${x.arg(0)} を、/etc/fstab の設定に従ってマウントする` : '今マウントしてあるファイルシステムの一覧を表示する'),
  });
  add('umount', { say: (x) => (x.has('-a') ? 'マウントしてあるものを、すべて外す' : x.args.length ? `${x.join(x.args)} にマウントしたディスクなどを外す${x.has('-l') ? '（使っているものがなくなってから）' : x.has('-f') ? '（応答がなくても無理に）' : ''}` : null), cat: 'disk', sum: 'マウントしたディスクなどを外す', args: 'デバイスか場所:path*', opts: '* -l --lazy | 今すぐ見えなくして、使っているものがなくなってから外す\n* -f --force | 応答しない NFS などを無理に外す\n-a --all | マウントしてあるものをすべて外す\n-R --recursive | その下にマウントしてあるものも外す\n-v --verbose | 途中でしていることも表示する' });
  add('lsblk', { also: '-a -d -J -b', say: (x) => `${x.args.length ? `${x.join(x.args)} の` : 'ディスクと'}パーティションの一覧を${x.has('-f') ? '、ファイルシステムの種類や UUID も付けて' : x.has('-o') ? `、項目 ${x.val('-o')} だけで` : ''}表示する`, cat: 'disk', sum: 'ディスクとパーティションの一覧を表示する', args: 'デバイス:path*', opts: '* -f --fs | ファイルシステムの種類や UUID を表示する\n* -o --output =項目 | 表示する項目を {v} にする\n* -p --paths | 名前を /dev/ から始まる形で表示する\n-a --all | 空のデバイスなども表示する\n-d --nodeps | パーティションを表示しない\n-l --list | 木の形ではなく、一覧の形式で表示する\n-n --noheadings | 見出しを表示しない\n-b --bytes | 大きさをバイトで表示する\n-J --json | JSON 形式で表示する\n-m --perms | 所有者や権限を表示する\n-P --pairs | 名前="値" の形式で表示する' });
  add('blkid', { cat: 'disk', sum: 'ディスクの UUID やファイルシステムの種類を表示する', args: 'デバイス:path*', opts: '* -s --match-tag =項目 | 項目 {v} だけを表示する\n* -o --output =形式{full:すべて;value:値だけ;device:デバイスの名前だけ;list:表の形;export:名前=値の形式} | {v} の形式で表示する\n-U --uuid =UUID | UUID が {v} のデバイスを探す\n-L --label =ラベル | ラベルが {v} のデバイスを探す' });
  add('fdisk', { cat: 'disk', shortOptional: ['-u'], shortEq: true, sum: 'ディスクのパーティションを対話しながら変える', args: 'デバイス:path*', opts: '* -l --list | 変えずに、パーティションの一覧を表示する\n-u --units [=単位] | 大きさなどの単位を {v} にして表示する\n-x --list-details | -l より詳しく表示する', say: (x) => (x.has('-l', '-x') ? `${x.join(x.args) || 'すべてのディスク'} のパーティションの一覧を${x.has('-x') ? '詳しく' : ''}表示する` : null) });
  const MKFS = (type) => ({ cat: 'disk', sum: `ディスクに ${type} のファイルシステムを作る（中のデータは消える）`, args: 'デバイス:path ファイルシステムの大きさ?', opts: '* -L =ラベル | ラベルを {v} にする\n* -F | 対象がディスクではないときなども、無理に作る\n-m =割合:num | 管理者のために残しておく割合を {v} % にする\n-n | 作らずに、何をするかだけを表示する\n-q | 途中の知らせを表示しない' , man: 'mke2fs' });
  add('mkfs', { cat: 'disk', sum: 'ディスクにファイルシステムを作る（中のデータは消える）', args: 'デバイス:path ファイルシステムの大きさ?', opts: '* -t --type =種類 | ファイルシステムの種類を {v} にする（指定しないと ext2）\n-V --verbose | 中で動かすコマンドも表示する', say: (x) => `${x.arg(0) || 'ディスク'} に${x.val('-t') ? ` ${x.val('-t')} の` : ''}ファイルシステムを作る（中のデータは消える）` });
  add('mkfs.ext4', MKFS('ext4'));
  add('mkfs.ext3', MKFS('ext3'));
  add('mkfs.xfs', { cat: 'disk', noman: true, sum: 'ディスクに XFS のファイルシステムを作る（中のデータは消える）', args: 'デバイス:path', opts: '* -f | もうファイルシステムがあっても作る\n* -L =ラベル | ラベルを {v} にする\n* -N | 実際には作らずに、作る内容だけを表示する\n-b =大きさ | ブロックの大きさを {v}（size=4096 など）にする\n-d =設定 | データの領域の設定を {v} にする\n-i =設定 | inode の設定を {v} にする\n-l =設定 | 記録の領域の設定を {v} にする\n-m =設定 | 管理の情報の設定を {v} にする\n-n =設定 | ディレクトリの設定を {v} にする\n-r =設定 | リアルタイムの領域の設定を {v} にする\n-s =大きさ | セクターの大きさを {v} にする\n-K | はじめに、ディスクの中身を捨てる処理をしない\n-q | 作ったときの設定の値を表示しない\n-V | 版を表示する' });
  add('mkswap', { cat: 'disk', sum: 'ディスクやファイルを、スワップ（メモリの代わりに使う場所）として使えるようにする（中のデータは消える）', args: 'デバイス:path', opts: '-L --label =ラベル | ラベルを {v} にする\n-f --force | 無理に作る', say: (x) => (x.args.length ? `${x.arg(0)} を、スワップ（メモリの代わりに使う場所）として使えるようにする（中のデータは消える）` : null) });
  add('swapon', { cat: 'disk', sum: 'スワップ（メモリの代わりに使う場所）を使い始める', args: 'デバイス:path*', opts: '* -s --summary | 使っている量を表示する（古い書き方）\n* --show [=項目] | 今のスワップを表の形で表示する\n-a --all | /etc/fstab に書いてあるものをすべて使い始める', say: (x) => (x.has('-s', '--show') ? '今のスワップ（メモリの代わりに使う場所）を表示する' : x.has('-a') ? '/etc/fstab に書いてあるスワップ（メモリの代わりに使う場所）を、すべて使い始める' : x.args.length ? `${x.join(x.args)} を、スワップ（メモリの代わりに使う場所）として使い始める` : null) });
  add('swapoff', { say: (x) => (x.has('-a') ? '使っているスワップ（メモリの代わりに使う場所）を、すべてやめる' : x.args.length ? `${x.join(x.args)} を、スワップ（メモリの代わりに使う場所）として使うのをやめる` : null), cat: 'disk', sum: 'スワップを使うのをやめる', args: 'デバイス:path*', opts: '* -a --all | 使っているものをすべてやめる' });
  // dd の数。1M、2x512、4KiB のように書ける。m や g のような小文字は、k のほかは使えない
  const DD_NUMBER = /^\s*\+?(?:\d+B?|\d*(?:[kKMGTPEZYRQ](?:iB|[BD])?|[cwb]B?))(?:x(?:\d+B?|\d*(?:[kKMGTPEZYRQ](?:iB|[BD])?|[cwb]B?)))*$/;
  // 数の大きさ。2^63 以上は、dd では扱えない（0 を掛けたものは、エラーにならない）
  /** @param {string} text */
  const ddSize = (text) => {
    const list = text.trim().replace(/^\+/, '').split('x').map((t) => {
      const m = /^(\d*)(.*)$/.exec(t) || ['', '', ''];
      const unit = m[2] ? 'KMGTPEZYRQ'.indexOf(m[2][0].toUpperCase()) : -1;
      return BigInt(m[1] || 1) * (unit >= 0 ? (/^.B/.test(m[2]) ? 1000n : 1024n) ** BigInt(unit + 1) : m[2][0] === 'b' ? 512n : m[2][0] === 'w' ? 2n : 1n);
    });
    return list.reduce((a, b) => a * b, 1n);
  };
  const DD_FLAGS = ['append', 'count_bytes', 'direct', 'directory', 'dsync', 'nocache', 'noatime', 'noctty', 'nofollow', 'nonblock', 'seek_bytes', 'skip_bytes', 'sync'];
  /** @type {Record<string, string[]>} */
  const DD_WORDS = {
    conv: ['ascii', 'ebcdic', 'ibm', 'block', 'unblock', 'lcase', 'ucase', 'sparse', 'swab', 'sync', 'excl', 'nocreat', 'notrunc', 'noerror', 'fdatasync', 'fsync'],
    iflag: [...DD_FLAGS, 'fullblock'], oflag: DD_FLAGS, status: ['none', 'noxfer', 'progress'],
  };
  add('dd', {
    cat: 'disk',
    style: 'dd',
    last: 'of',
    sum: 'データを、入力（if=）から出力（of=）へ、決まった大きさずつ、そのままコピーする',
    args: '',
    opts: `
      * if =ファイル:path | {v} から読む
      * of =ファイル:path | {v} に書き込む
      * bs =大きさ | 1 回に {v} ずつ読み書きする
      * count =数 | {v} 回分だけコピーする
      * status =表示{progress:進み具合を表示し続ける;none:エラーだけを表示する;noxfer:最後の速さの表示を出さない} | 表示の仕方を {v} にする
      * conv =変え方 | {v} の変え方をする（notrunc は書く前に空にしない、noerror は読めなくても続ける、sync は足りない分を埋める、fsync は最後にディスクへ書き終えるまで待つ）
      skip =数 | 読む側の最初の {v} 回分を飛ばす
      seek =数 | 書く側の最初の {v} 回分を飛ばす
      ibs =大きさ | 1 回に {v} ずつ読む
      obs =大きさ | 1 回に {v} ずつ書く
      cbs =大きさ | conv の block や unblock で、1 行を {v} の長さとして扱う
      iseek =数 | 読む側の最初の {v} 回分を飛ばす（skip と同じ）
      oseek =数 | 書く側の最初の {v} 回分を飛ばす（seek と同じ）
      iflag =設定 | 読み方の設定を {v} にする
      oflag =設定 | 書き方の設定を {v} にする（direct はキャッシュを使わない）
    `,
    // 知らない指定や、読めない値がひとつでもあると、何も書かずに終わる（coreutils 9.4 で確かめた）
    fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
      const stop = 'エラーになり、何もしない';
      for (const i of info.items) {
        const w = i.word;
        if (i.type === 'unknown' && !w.dynamic && !/^--(?:help|version)?$/.test(i.name)) {
          if (/^-/.test(i.name)) return `${C(i.name)} は dd にないオプションなので、${stop}`;
          return i.name.includes('=') ? `${C(i.name)} は dd にない指定なので、${stop}` : `${C(i.name)} は ${C('if=')} や ${C('of=')} のような形になっていないので、${stop}`;
        }
        if (i.type !== 'opt' || !i.value || w && w.dynamic || i.valueWord && i.valueWord.dynamic) continue;
        const said = C(`${i.key}=${i.value}`);
        const parts = i.value.split(',');
        if (/^(?:[io]?bs|cbs|count|skip|seek|iseek|oseek)$/.test(i.key)) {
          const upper = i.value.replace(/[mgt](?=i?b?$)/i, (/** @type {string} */ c) => c.toUpperCase()).replace(/b$/, 'B');
          if (!DD_NUMBER.test(i.value)) return `${said} の ${C(i.value)} は、数として読めないので、${stop}${upper !== i.value && DD_NUMBER.test(upper) ? `（大きさは、${C(upper)} のように大文字で書く）` : ''}`;
          if (ddSize(i.value) >= 2n ** 63n - (/^[io]?bs$/.test(i.key) ? 1n : 0n)) return `${said} の ${C(i.value)} は、数が大きすぎるので、${stop}`;
          if (/bs$/.test(i.key) && /(?:^\s*\+?|x)0+(?!\d)/.test(i.value)) return `${said} のように大きさを 0 にはできないので、${stop}`;
        } else if (DD_WORDS[i.key]) {
          const bad = parts.find((/** @type {string} */ v) => !DD_WORDS[i.key].includes(v));
          if (bad !== undefined) return `${said} の ${bad ? C(bad) : '空の値'} は、${C(`${i.key}=`)} に書けないので、${stop}`;
          const clash = i.key === 'conv' && [['ascii', 'ebcdic', 'ibm'], ['lcase', 'ucase'], ['excl', 'nocreat']].map((l) => l.filter((v) => parts.includes(v))).find((l) => l.length > 1);
          if (clash) return `${said} の ${clash.map(C).join(' と ')} は、一緒には使えないので、${stop}`;
        }
      }
      return '';
    },
    say: (x) => {
      const CONV = { notrunc: '書く前に空にしない', noerror: '読めない所があっても続ける', sync: '足りない分はヌル文字で埋める', fsync: '最後に、ディスクへ書き終えるまで待つ', fdatasync: '最後に、中身をディスクへ書き終えるまで待つ', ucase: '小文字を大文字に変える', lcase: '大文字を小文字に変える', swab: '2 バイトずつ、前後を入れ替える', sparse: '中身がヌル文字だけの所は、書かずに飛ばす', excl: 'もうあるファイルには書かない', nocreat: 'ないファイルは作らない' };
      const conv = (x.raw('conv') || '').split(',').filter(Boolean);
      const notes = [
        x.has('count') && `${x.has('bs') ? `${x.val('bs')} ずつ、` : ''}${x.val('count')} 回分`,
        x.has('skip', 'iseek') && `読む側は、最初の ${x.val('skip') || x.val('iseek')} 回分を飛ばす`, x.has('seek', 'oseek') && `書く側は、最初の ${x.val('seek') || x.val('oseek')} 回分を飛ばす`,
        ...(conv.every((v) => CONV[v]) ? conv.map((v) => CONV[v]) : []),
      ].filter(Boolean);
      const from = x.val('if') || x.from;
      // if=a if=b では、最後のものだけを読む
      const past = x.vals('if').slice(0, -1);
      if (past.length) notes.push(`先に書いた ${x.join(past)} は読まない`);
      return `${from || !x.stdin ? `${from || '標準入力'} から読んで、` : '前のコマンドの出力を、'}${x.has('of') ? `${x.val('of')} にそのまま書き込む` : 'そのまま出力する'}${notes.length ? `（${notes.join('。')}）` : ''}`;
    },
  });
  add('fsck', { cat: 'disk', sum: 'ファイルシステムを調べて直す（マウントしたまま使わない）', args: 'デバイス:path*', say: (x) => { const t = x.args.length ? `ファイルシステム ${x.join(x.args)}` : x.has('-A') ? '/etc/fstab に書いてあるファイルシステム' : ''; return !t || x.has('-N') ? null : x.has('-n') ? `${t} に誤りがないかを、直さずに調べる` : `${t} を調べて、誤りがあれば直す（マウントしたまま使わない）`; }, opts: '* -A | /etc/fstab に書いてあるものをすべて調べる\n* -N | 調べずに、何をするかだけを表示する\n* -n | 直さずに、誤りがないかを調べる（ext4 などの検査で使える）\n-t =種類 | 種類が {v} のものを調べる\n-y | 質問にすべて「はい」と答える（多くのファイルシステムの検査で使える）\n-p -a | 安全に直せるものを自動で直す（ext4 などの検査で使える）\n-f | 問題がなさそうでも調べる（ext4 などの検査で使える）\n-M | マウントしてあるものは調べない\n-R | -A のとき、/ は調べない\n-V | 動かすコマンドも表示する' });
  add('sync', { cat: 'disk', sum: 'メモリにためてある書き込みをディスクに書き終える', given: ['{*} の書き込みを、ディスクに書き終える'], args: 'ファイル:path*', opts: '-d --data | 中身だけを書き終える\n-f --file-system | そのファイルがあるファイルシステム全体を書き終える' });
  const PARTED = { mklabel: '新しいパーティションの表を作る（今あるパーティションは使えなくなる）', mktable: '新しいパーティションの表を作る（今あるパーティションは使えなくなる）', mkpart: 'パーティションを作る', rm: 'パーティションを消す', resizepart: 'パーティションの終わりの位置を変える（中のファイルシステムの大きさは変わらない）', name: 'パーティションに名前を付ける', set: 'パーティションのフラグ（boot など）を変える', toggle: 'パーティションのフラグ（boot など）を切り替える', type: 'パーティションの種類を変える', disk_set: 'ディスクのフラグを変える', disk_toggle: 'ディスクのフラグを切り替える', print: 'パーティションの一覧を表示する', p: 'パーティションの一覧を表示する', 'align-check': 'パーティションの位置が、速く読み書きできる所にそろっているかを調べる', rescue: '消えたパーティションを探す', unit: '大きさを表示する単位を決める', help: '使い方を表示する', version: 'バージョンを表示する', select: '相手にするディスクを変える', quit: '終わる' };
  add('parted', { modes: '-l', cat: 'disk', sum: 'ディスクのパーティションを変える', args: 'デバイス:path? 操作*', opts: '* -l --list | パーティションの一覧を表示する\n* -s --script | 質問をしない', say: (x) => { if (x.has('-l')) return 'ディスクごとに、パーティションの一覧を表示する'; const ops = x.args.slice(1).map((_, k) => x.rawArg(k + 1) || '').map((a) => (/^[a-z]/.test(a) && !Object.prototype.hasOwnProperty.call(PARTED, a) && x.args.length === 2 ? root.CommandDict.opName(root.CommandDict.get('parted'), a) : a)).filter((a) => a && Object.prototype.hasOwnProperty.call(PARTED, a)).map((a) => PARTED[a]); const mk = x.args.map((_, k) => x.rawArg(k)).lastIndexOf('mkpart'); const span = mk > 0 && x.args.length > mk + 3 && x.args.length < mk + 6 ? x.args.slice(-2) : null; if (span && ops.length > 1 && ops.indexOf(PARTED.mkpart) === ops.length - 1) ops[ops.length - 1] = `${span[0]} から ${span[1]} までのパーティションを作る`; return span && ops.length === 1 ? `ディスク ${x.arg(0)} に、${span[0]} から ${span[1]} までのパーティションを作る` : ops.length ? `ディスク ${x.arg(0)} の、${[...new Set(ops)].join('。次に、')}` : x.args.length ? `ディスク ${x.arg(0)} のパーティションを、対話しながら変える` : null; } });
  add('wipefs', { say: (x) => (x.has('-a') && !x.has('-n') && x.args.length ? `ディスク ${x.join(x.args)} に残っている、ファイルシステムなどの署名（種類を見分ける情報）をすべて消す` : x.has('-a') && x.args.length ? `ディスク ${x.join(x.args)} の、ファイルシステムなどの署名（種類を見分ける情報）を消したときに何が起きるかを、実際には消さずに試す` : null), cat: 'disk', sum: 'ディスクに残っている、ファイルシステムなどの署名（種類を見分けるための情報）を表示する。または、消す', args: 'デバイス:path+', opts: '* -a --all | 見つけた印をすべて消す\n* -n --no-act | 書き込まずに、試すだけにする\n-f --force | 使っているディスクでも進める\n-t --types =種類 | 種類が {v} のものだけに絞る\n-o --offset =位置 | {v} の位置にある印だけを消す\n-b --backup | 消す前に、印のバックアップをホームディレクトリに残す\n-q --quiet | 消したあとの表示を出さない\n-J --json | JSON で表示する\n-i --noheadings | 見出しを付けない\n-p --parsable | プログラムで扱いやすい形で表示する\n-O --output =項目 | {v} の項目を表示する\n--lock [=方式] | 作業の間、ほかのプログラムが使えないようにする' });

  // ---------- ソフトウェアの導入 ----------

  const PKG = 'パッケージ+';
  const APT_OPTS = `
      * -y --yes --assume-yes | 質問にすべて「はい」と答える
      * -s --simulate --just-print --dry-run --recon --no-act | 実際には何もせず、何が起きるかだけを表示する
      * --no-install-recommends | 一緒に入れるとよいとされているパッケージを入れない
      * --only-upgrade | もう入っているものだけを新しくする
      -q --quiet | 途中の知らせを表示しない
      -d --download-only | ダウンロードだけして、入れない
      -f --fix-broken | 足りないものがある状態を直そうとする
      --reinstall | もう入っていても、入れ直す
      --allow-downgrades | 古い版に戻すことを許す
      --purge | 消すとき、設定ファイルも消す
      -t --target-release --default-release =版 | {v} の版から入れる
    --allow-change-held-packages | 今の版のままにする（hold）指定の付いたパッケージも変える
    --allow-insecure-repositories | 署名を確かめられないリポジトリも使う
    --allow-releaseinfo-change | リポジトリの名前などが変わっていても受け入れる
    --allow-remove-essential | 大事なパッケージを消すのも許す
    --allow-unauthenticated | 署名を確かめられないパッケージも入れる
    --assume-no | 続けてよいかを聞かれたら「いいえ」と答えて、やめる
    --auto-remove --autoremove | 不要になったパッケージも一緒に消す
    --diff-only | 変更を書いたファイルだけを取る（source）
    --dsc-only | 説明のファイル（.dsc）だけを取る（source）
    --tar-only | もとのソースコードのアーカイブだけを取る（source）
    -b --compile --build | 取ったソースコードから、パッケージを作る（source）
    -m --ignore-missing --fix-missing | 取れなかったパッケージを飛ばして進める
    --ignore-hold | 今の版のままにする（hold）指定を無視する
    --install-suggests | 提案されているパッケージも入れる
    -c --config-file =ファイル:path | 設定を {v} から読む
    -o --option =名前=値 | 設定 {v} を、この 1 回だけ使う
    --no-download | 取りに行かず、手元にあるものだけを使う
    --no-remove | 何かが消えるなら、進めずに止める
    --no-upgrade | もう入っているものは、新しくしない
    --no-show-upgraded | 新しくするパッケージの一覧を表示しない
    --print-uris | 入れる代わりに、取ってくる URL を表示する
    --show-progress | 進み具合の線を表示する
    --trivial-only | 確認の不要な作業だけをする
    -V --verbose-versions | 今の版と新しい版の番号も表示する
    --with-new-pkgs | upgrade で、新しく必要になるパッケージも入れる
    -P --build-profiles =名前 | ビルドの設定 {v} を使う
    -a --host-architecture =種類 | {v} 用のパッケージを作る（source、build-dep）
    --arch-only | CPU の種類ごとのものだけに絞る（build-dep）
    --indep-only | CPU の種類によらないものだけに絞る（build-dep）
    --only-source | 名前を、ソースのパッケージの名前とみなす
    --error-on =種類 | {v} の問題があれば、失敗にする（any など）
  `;
  const APT_SUBS = {
    update: '入れられるパッケージの一覧を、最新のものに取り直す（入っているパッケージは新しくしない）',
    upgrade: '入っているパッケージを、すべて新しくする（今あるパッケージは消さない）',
    install: { sum: 'パッケージを入れる（もう入っていれば新しくする）', args: PKG, say: (x) => (x.has('--assume-no') && x.args.length ? `パッケージ ${x.join(x.args)} を入れる（ほかのパッケージも一緒に変わるときは、何もせずにやめる）` : null) },
    remove: { sum: 'パッケージを消す（設定ファイルは残す）', args: PKG, say: (x) => (x.has('--purge') ? `${x.args.length ? `パッケージ ${x.join(x.args)} ` : 'パッケージ'}を、設定ファイルも含めて消す` : null) },
    purge: { sum: 'パッケージを設定ファイルも含めて消す', args: PKG },
    autoremove: '自動で入ったもののうち、もう不要なパッケージを消す',
    clean: 'ダウンロードしたパッケージのファイルを消す',
    autoclean: 'ダウンロードしたパッケージのファイルのうち、もう手に入らない古いものを消す',
    download: { sum: 'パッケージのファイルを、今いるディレクトリにダウンロードする', args: PKG },
  };
  add('apt', {
   also: '-s --only-upgrade',
    cat: 'package',
    sum: 'Debian や Ubuntu で、パッケージ（ソフトウェア）を入れたり、新しくしたり、消したりする',
    args: '',
    globalAnywhere: true,
    man: 'apt apt-get',
    opts: APT_OPTS,
    subs: {
      ...APT_SUBS,
      'full-upgrade': '入っているパッケージをすべて新しくする（必要なときは、今あるパッケージを消すこともある）',
      search: { sum: '名前や説明から、パッケージを探す', given: ['名前や説明から、{*} に合うパッケージを探す'], args: 'パターン:pattern+' },
      show: { sum: 'パッケージの詳しい情報を表示する', args: PKG },
      list: { sum: 'パッケージの一覧を表示する', given: ['{*} に合うパッケージの一覧を表示する'], args: 'パターン:pattern*', opts: '* --installed | 入っているものだけを表示する\n* --upgradable | 新しくできるものだけを表示する\n-a --all-versions | 手に入るすべての版を表示する' },
      depends: { sum: '必要としているパッケージを表示する', given: ['パッケージ {*} が必要としているものを表示する'], args: PKG },
      rdepends: { sum: 'このパッケージを必要としているものを表示する', given: ['パッケージ {*} を必要としているものを表示する'], args: PKG },
      policy: { sum: '入っている版と、入れられる版を表示する', given: ['パッケージ {*} の、入っている版と、入れられる版を表示する'], args: 'パッケージ*' },
      'edit-sources': 'リポジトリの設定を編集する',
    },
  });
  add('apt-get', { also: '-s --only-upgrade', cat: 'package', sum: 'Debian や Ubuntu で、パッケージ（ソフトウェア）を入れたり、新しくしたり、消したりする（スクリプト向け）', args: '', globalAnywhere: true, opts: APT_OPTS, subs: { ...APT_SUBS, 'dist-upgrade': '入っているパッケージをすべて新しくする（必要なときは、今あるパッケージを消すこともある）', source: { sum: 'パッケージのソースをダウンロードする', args: PKG }, 'build-dep': { sum: 'パッケージを作るのに必要なものを入れる', args: PKG }, check: '足りないものがないか調べる' } });
  add('apt-mark', { cat: 'package', sum: 'パッケージに、今の版のままにする（hold）などの指定を付ける', args: '', opts: '', subs: {
    hold: { sum: 'パッケージに、今の版のままにする（hold）指定を付ける（まとめて新しくするときも変えない）', args: 'パッケージ+' },
    unhold: { sum: '今の版のままにする（hold）指定を外す', given: ['パッケージ {*} から、今の版のままにする（hold）指定を外す'], args: 'パッケージ+' },
    showhold: { sum: '今の版のままにする（hold）指定を付けたパッケージの一覧を表示する', given: ['パッケージ {*} のうち、今の版のままにする（hold）指定を付けたものを表示する'], args: 'パッケージ*' },
    auto: { sum: 'ほかのパッケージのために入ったもの、という記録を付ける（autoremove で消えることがある）', given: ['パッケージ {*} に、ほかのパッケージのために入ったという記録を付ける（autoremove で消えることがある）'], args: 'パッケージ+' },
    manual: { sum: '自分で入れたもの、という記録を付ける（autoremove で消えなくなる）', given: ['パッケージ {*} に、自分で入れたという記録を付ける（autoremove で消えなくなる）'], args: 'パッケージ+' },
    showauto: { sum: 'ほかのパッケージのために入ったものの一覧を表示する', given: ['パッケージ {*} のうち、ほかのパッケージのために入ったものを表示する'], args: 'パッケージ*' },
    showmanual: { sum: '自分で入れたものの一覧を表示する', given: ['パッケージ {*} のうち、自分で入れたものを表示する'], args: 'パッケージ*' },
  } });
  add('apt-cache', { cat: 'package', sum: 'パッケージの一覧の情報を調べる', args: '', globalAnywhere: true, opts: '-n --names-only | 名前だけを調べる', subs: { search: { sum: '名前や説明から、パッケージを探す', given: ['名前や説明から、{*} に合うパッケージを探す'], args: 'パターン:pattern+' }, show: { sum: 'パッケージの詳しい情報を表示する', args: PKG }, policy: { sum: '入っている版と、入れられる版を表示する', given: ['パッケージ {*} の、入っている版と、入れられる版を表示する'], args: 'パッケージ*' }, depends: { sum: '必要としているパッケージを表示する', given: ['パッケージ {*} が必要としているものを表示する'], args: PKG }, rdepends: { sum: 'このパッケージを必要としているものを表示する', given: ['パッケージ {*} を必要としているものを表示する'], args: PKG } } });
  add('dpkg', {
    modes: '--clear-selections --clear-avail --forget-old-unavail --yet-to-unpack --force-help',
    cat: 'package',
    sum: 'Debian や Ubuntu のパッケージのファイル（.deb）を、直接入れたり、調べたり、消したりする',
    args: 'パッケージ:path*',
    opts: `
      * -i --install | .deb のファイルを入れる
      * -l --list | 入っているパッケージの一覧を表示する
      * -L --listfiles | パッケージが入れたファイルの一覧を表示する
      * -S --search | ファイルを入れたパッケージを探す
      * -r --remove | パッケージを消す（設定ファイルは残す）
      * -P --purge | パッケージを設定ファイルも含めて消す
      -s --status | パッケージの状態を表示する
      -c --contents | .deb のファイルの中身の一覧を表示する
      -I --info | .deb のファイルの情報を表示する
      -x --extract | .deb のファイルの中身を、指定した場所に取り出す
      --configure | 途中になっている設定を終える
      --unpack | .deb のファイルを、設定はせずに置くところまで進める
      -V --verify | 入れたときから、ファイルが変わっていないか調べる
      -C --audit | 入れている途中で止まったものなど、おかしな状態のパッケージを表示する
      --print-architecture | パッケージの、CPU の種類（amd64 など）を表示する
      --print-foreign-architectures | ほかに入れられる CPU の種類を表示する
      --add-architecture =種類 | {v} の CPU 用のパッケージも入れられるようにする
      --set-selections | パッケージの選択を、受け取った一覧のとおりにする
      --validate-version | 版の書き方が正しいかを調べる
      --triggers-only | ほかのパッケージから頼まれた、残っている作業だけをする
      --dry-run --no-act --simulate | 実際には変えずに試す
      -a --pending | --configure などで、残っているものすべてに対して行う
      --get-selections | 入っているパッケージの選択の一覧を表示する
      --compare-versions | 2 つの版を比べる（合えば成功になる）
    --abort-after =数:num | エラーが {v} 個になったら止める
    --admindir =場所:path | 記録の場所を {v} にする
    --root =場所:path | {v} の中に入っているパッケージを扱う
    --instdir =場所:path | {v} の中に入れる
    -B --auto-deconfigure | 必要なものがなくなるパッケージを、使えない状態にして進める
    -R --recursive | ディレクトリの中の .deb すべてに対して行う
    -G --refuse-downgrade | もう新しい版が入っていれば、入れない
    -E --skip-same-version | 同じ版が入っていれば、入れない
    -O --selected-only | 入れる印の付いているものだけに絞る
    --clear-avail | 入れられるパッケージの記録を消す
    --clear-selections | 入れるか消すかの印を、すべて「消す」にする
    --forget-old-unavail | 入っていなくて、もう手に入らないパッケージの記録を消す
    --ignore-depends =名前 | {v} の足りないものを確かめない
    --log =ファイル:path | 記録を {v} に書き足す
    --no-triggers | あとでまとめてする処理（トリガー）を動かさない
    --triggers | あとでまとめてする処理（トリガー）も動かす
    --no-debsig | 署名を確かめない
    --no-pager | 1 画面ずつではなく、まとめて表示する
    --path-exclude =パターン:pattern | {v} に合うファイルを入れない
    --path-include =パターン:pattern | 除いたもののうち、{v} に合うファイルは入れる
    --pre-invoke =コマンド:script | 始める前に {v} を動かす
    --post-invoke =コマンド:script | 終わったあとに {v} を動かす
    --remove-architecture =種類 | {v} 用のパッケージを使わないようにする
    --force-help | --force-… に書けるものの一覧を表示する
    --robot | ほかのプログラムが読みやすい形で表示する
    --status-fd =番号:num | 進み具合を番号 {v} の所に出す
    --verify-format =形式 | -V の結果を {v} の形式で表示する
    --yet-to-unpack | 入れる印があるのに、まだ入れていないものの一覧を表示する
    -A --record-avail | .deb のファイルを、入れられるパッケージの記録に加える
    -p --print-avail | 入れられるパッケージの情報を表示する
    -b --build | ディレクトリから .deb を作る
    -e --control | .deb のファイルから、管理用のファイルを取り出す
    -X --vextract | .deb のファイルから、名前を表示しながら中身を取り出す
    --fsys-tarfile | .deb のファイルの中身を、tar の形式で標準出力に出す
    -f --field | .deb のファイルの情報の項目を表示する
    `,
    say: (x) => { for (const k of ['-b', '-e', '-X']) if (x.has(k) && x.args.length > (k === '-X' ? 1 : 0)) return k === '-b' ? `ディレクトリ ${x.arg(0)} から${x.args.length > 1 ? `、${x.arg(1)} を作る` : ' .deb のファイルを作る'}` : `${x.arg(0)} の${k === '-e' ? '管理用のファイル' : '中身'}を、${x.args.length > 1 ? x.arg(1) : '今いるディレクトリの DEBIAN'} に取り出す${k === '-X' ? '（名前も表示する）' : ''}`;
      if (x.has('-f') && x.args.length) return `${x.arg(0)} の情報${x.args.length > 1 ? `のうち、${x.join(x.args.slice(1))} の項目` : ''}を表示する`;
      for (const [k, t] of [['--fsys-tarfile', 'の中身を、tar の形式で標準出力に出す'], ['-p', 'の、入れられる版の情報を表示する'], ['-A', 'を、入れられるパッケージの記録に加える'], ['-i', 'を入れる'], ['-r', 'を消す（設定ファイルは残す）'], ['-P', 'を、設定ファイルも含めて消す'], ['-L', 'が入れたファイルの一覧を表示する'], ['-S', 'を入れたパッケージを探す'], ['-s', 'の状態を表示する'], ['-c', 'の中身の一覧を表示する'], ['-I', 'の情報を表示する'], ['--configure', 'の、途中になっている設定を終える'], ['--unpack', 'を、設定はせずに置くところまで進める'], ['--triggers-only', 'の、ほかのパッケージから頼まれて残っている作業だけをする']]) if (x.has(k) && (x.args.length || k !== '-S')) return `${x.join(x.args) || 'パッケージ'} ${t}`; if (x.has('-V')) return `${x.args.length ? `パッケージ ${x.join(x.args)} の` : '入っているすべてのパッケージの'}ファイルが、入れたときから変わっていないかを調べる`; if (x.has('--compare-versions')) { const op = { lt: 'より古い', le: 'と同じか、古い', eq: 'と同じである', ne: 'と違う', ge: 'と同じか、新しい', gt: 'より新しい' }[x.rawArg(1)]; return op && x.args.length === 3 ? `版 ${x.arg(0)} が ${x.arg(2)} ${op}かを調べる（合えば成功になる）` : null; } for (const [k, t] of [['--print-architecture', 'パッケージの、CPU の種類（amd64 など）を表示する'], ['--print-foreign-architectures', 'ほかに入れられる CPU の種類を表示する'], ['--set-selections', 'パッケージの選択を、受け取った一覧のとおりにする'], ['-C', 'おかしな状態のパッケージを表示する'], ['--get-selections', '入っているパッケージの選択の一覧を表示する']]) if (x.has(k)) return t; if (x.has('--add-architecture')) return `${x.val('--add-architecture')} の CPU 用のパッケージも入れられるようにする`; if (x.has('--validate-version')) return `${x.arg(0) || '版'} の書き方が、版として正しいかを調べる`; if (x.has('-x') && x.args.length > 1) return `${x.arg(0)} の中身を ${x.arg(1)} に取り出す`; if (x.has('-S')) return null; return x.has('-l') ? `入っているパッケージ${x.args.length ? `のうち、${x.join(x.args)} に合うもの` : ''}の一覧を表示する` : null; },
  });
  const DNF_OPTS = `
      * -y --assumeyes | 質問にすべて「はい」と答える
      * -q --quiet | 途中の知らせを表示しない
      * --enablerepo =リポジトリ | リポジトリ {v} も使う
      * --disablerepo =リポジトリ | リポジトリ {v} を使わない
      -v --verbose | 途中でしていることも表示する
      --assumeno | 実際にはせずに、することだけを表示する（質問にすべて「いいえ」と答える）
      -x --exclude --excludepkgs =パッケージ | {v} を対象から外す
      --nobest | いちばん新しい版でなくてもよいことにする
      --downloadonly | ダウンロードだけして、入れない
      --allowerasing | 必要なときは、ぶつかるパッケージを消してもよいことにする
      --showduplicates | 手に入るすべての版を表示する
      --installroot =場所:path | {v} を / とみなして扱う
      -C --cacheonly | ダウンロード済みの情報だけを使う
    --advisory =番号 | お知らせ {v} に関係するパッケージだけに絞る
    --best | いちばん新しい版を入れられなければ、失敗にする
    --bugfix | 不具合の修正だけに絞る
    --enhancement | 機能の追加だけに絞る
    --newpackage | 新しく加わったパッケージだけに絞る
    --security | 安全のための修正だけに絞る
    --sec-severity --secseverity =度合い | 安全のための修正のうち、重さが {v} のものだけに絞る
    --cve =番号 | 脆弱性 {v} の修正だけに絞る
    --bz =番号 | 不具合の報告 {v} の修正だけに絞る
    --color =いつ{always:いつも;never:付けない;auto:画面に出すときだけ} | 色を「{v}」付ける
    --comment =文 | 履歴に {v} と書いておく
    -c --config =ファイル:path | 設定を {v} から読む
    -d --debuglevel =段階:num | デバッグ用の表示の細かさを {v} にする
    -e --errorlevel =段階:num | エラーの表示の細かさを {v} にする
    --debugsolver | 組み合わせの調べ方の記録を残す
    --destdir --downloaddir =場所:path | 取ったパッケージを {v} に置く
    --disableexcludes --disableexcludepkgs =リポジトリ | 除くパッケージの設定を使わない（{v}）
    --disableplugin =名前 | 追加の機能 {v} を使わない
    --enableplugin =名前 | 追加の機能 {v} を使う
    --noplugins | 追加の機能を使わない
    --forcearch =種類 | {v} 用のパッケージを入れる
    --noautoremove | 不要になったパッケージを消さない
    --nodocs | 説明の文書を入れない
    --nogpgcheck | 署名を確かめない
    -R --randomwait =分:num | 始めるまで、最長 {v} 分、ランダムな長さの時間だけ待つ
    --refresh | パッケージの一覧を、新しく取り直す
    --releasever =版 | OS の版を {v} とみなす
    --repo --repoid =リポジトリ | リポジトリ {v} だけを使う
    --repofrompath =名前,場所 | リポジトリ {v} を、この 1 回だけ足す
    --setopt =名前=値 | 設定 {v} を、この 1 回だけ使う
    --skip-broken | 組み合わせの問題があるパッケージを飛ばす
    --rpmverbosity =段階 | rpm の表示の細かさを {v} にする
    -4 | IPv4 だけを使う
    -6 | IPv6 だけを使う
  `;
  const DNF = {
    cat: 'package',
    args: '',
    globalAnywhere: true,
    opts: DNF_OPTS,
    subs: {
      'install in': { sum: 'パッケージを入れる', args: PKG },
      'update upgrade up': { sum: '入っているパッケージを新しくする（名前を書かないと、すべて）', args: 'パッケージ*', say: (x) => (x.args.length ? `パッケージ ${x.join(x.args)} を新しくする` : '入っているパッケージを、すべて新しくする') },
      'remove erase rm': { sum: 'パッケージを消す', args: PKG },
      'search se': { sum: '名前や説明から、パッケージを探す', given: ['名前や説明から、{*} に合うパッケージを探す'], args: 'パターン:pattern+' },
      info: { sum: 'パッケージの詳しい情報を表示する', args: 'パッケージ*' },
      'list ls': { also: '--installed --available --upgrades --extras --showduplicates', sum: 'パッケージの一覧を表示する', given: ['{*} に合うパッケージの一覧を表示する'], args: '種類かパッケージ*', opts: '* --installed | 入っているものだけを表示する\n* --available | まだ入れていないものだけを表示する\n* --upgrades --updates | 新しい版が出ているものだけを表示する\n--extras | どのリポジトリにもない、入っているものだけを表示する\n--obsoletes | ほかのパッケージに置き換わったものだけを表示する\n--recent | 最近加わったものだけを表示する\n--showduplicates | 手に入るすべての版を表示する' },
      'provides whatprovides prov': { sum: 'ファイルやコマンドを含むパッケージを探す', given: ['{*} を含むパッケージを探す'], args: 'ファイル:pattern+' },
      'check-update': { sum: '新しくできるパッケージがあるか調べる', given: ['パッケージ {*} に、新しい版があるか調べる'], args: 'パッケージ*' },
      repolist: { sum: 'リポジトリの一覧を表示する', args: '種類?' },
      clean: { sum: 'ためてある情報を消す', args: '種類' },
      makecache: 'パッケージの一覧をダウンロードする',
      'history hist': {
        sum: 'これまでに入れたり消したりした記録を表示する',
        args: '操作? 番号*',
        say: (x) => {
          const n = x.args.length > 1 ? (x.rawArg(1) === 'last' ? '最後の操作' : `番号 ${x.join(x.args.slice(1))} の操作`) : '最後の操作';
          return { undo: `${n}を取り消す（入れたものは消し、消したものは入れ直す）`, redo: `${n}を、もう一度行う`, rollback: `${n}よりあとの操作を、すべて取り消す`, info: `${n}で入れたり消したりしたものを、詳しく表示する`, list: 'これまでに入れたり消したりした記録を表示する' }[x.rawArg(0)] || null;
        },
      },
      autoremove: '自動で入ったもののうち、もう不要なパッケージを消す',
      'reinstall rei': { sum: 'パッケージを入れ直す', args: PKG },
      'downgrade dg': { sum: 'パッケージを古い版に戻す', args: PKG },
      'group grp': { sum: 'パッケージの集まりを、まとめて入れたり、調べたり、消したりする', args: '操作 集まり*' },
      groupinstall: { sum: 'パッケージの集まりを入れる', given: ['パッケージの集まり {*} を入れる'], args: '集まり+' },
      'groupremove grouperase': { sum: 'パッケージの集まりを、まとめて消す', given: ['パッケージの集まり {*} を、まとめて消す'], args: '集まり+' },
      'groupupdate groupupgrade': { sum: 'パッケージの集まりを、まとめて新しくする', given: ['パッケージの集まり {*} を、まとめて新しくする'], args: '集まり+' },
      grouplist: 'パッケージの集まりの一覧を表示する',
      groupinfo: { sum: 'パッケージの集まりに入っているものを表示する', given: ['パッケージの集まり {*} に入っているものを表示する'], args: '集まり+' },
      module: { sum: 'モジュール（版を選べるパッケージの集まり）を、調べたり、使う版を選んだりする', args: '操作 モジュール*' },
      repoquery: { sum: 'パッケージの情報を条件を付けて調べる', args: 'パッケージ*' },
    },
  };
  add('dnf', { ...DNF, sum: 'RHEL や Fedora などで、パッケージ（ソフトウェア）を入れたり、新しくしたり、消したりする' });
  add('yum', { ...DNF, man: 'dnf', sum: 'RHEL や CentOS などで、パッケージ（ソフトウェア）を入れたり、新しくしたり、消したりする（新しい版では dnf と同じ）' });
  // rpm -q に付けて、調べることを決めるもの
  const ASK = [['-d', '{v} に入っている説明の文書の一覧を表示する'], ['-c', '{v} の設定ファイルの一覧を表示する'], ['-L', '{v} のライセンスのファイルの一覧を表示する'], ['--scripts', '{v} を入れるときと消すときに動くスクリプトを表示する'], ['--triggers', '{v} の、ほかのパッケージが変わったときに動くスクリプトを表示する'], ['--changelog', '{v} の変更の履歴を表示する'], ['--provides', '{v} が用意しているものを表示する'], ['-R', '{v} に必要なものを表示する'], ['--conflicts', '{v} とぶつかるものを表示する'], ['--obsoletes', '{v} が置き換える、古いパッケージの名前を表示する'], ['--recommends', '{v} と一緒に入れるとよいものを表示する'], ['--whatprovides', '{v} を用意しているパッケージを調べる'], ['--whatrequires', '{v} を必要とするパッケージを調べる'], ['--whatconflicts', '{v} とぶつかるパッケージを調べる'], ['--whatobsoletes', '{v} を置き換えるパッケージを調べる'], ['--whatrecommends', '{v} を勧めているパッケージを調べる'], ['-g', '分類が {v} のパッケージを調べる']];
  add('rpm', {
    cat: 'package',
    sum: 'RHEL や Fedora などの、パッケージのファイル（.rpm）を、直接入れたり、調べたり、消したりする',
    args: 'パッケージ:path*',
    opts: `
      * -q --query | パッケージの情報を調べる
      * -i --install | パッケージを入れる（-q と一緒のときは、詳しい情報を表示する）
      * -U --upgrade | パッケージを新しくする（なければ入れる）
      * -e --erase | パッケージを消す
      * -v --verbose | 進み具合など、途中の知らせも表示する
      * -h --hash | 進み具合を # で表示する
      * -a --all | -q と一緒に使い、入っているものすべてに対して行う
      * -l --list | -q と一緒に使い、含まれるファイルの一覧を表示する
      * -f --file | -q と一緒に使い、指定したファイルを含むパッケージを調べる
      -F --freshen | もう入っているものだけを新しくする
      -p --package | -q と一緒に使い、まだ入れていない .rpm のファイルを調べる
      -c --configfiles | -q と一緒に使い、設定ファイルだけを表示する
      -V --verify | 入れたときから、ファイルが変わっていないか調べる
      -K --checksig | パッケージの署名を確かめる
      --nodeps | 足りないものがないかを確かめない
      --force | 入れ直しや、古い版に戻すことも許す
      --import | 署名を確かめるための鍵を取り込む
      --changelog | -q と一緒に使い、変更の記録を表示する
      -R --requires | -q と一緒に使い、必要としているものを表示する
      --test | 実際には入れずに、試すだけにする
      --qf --queryformat =形式 | 情報を {v} の形式で表示する
      -E --eval =式 | マクロ {v} を展開した結果を表示する
      --showrc | rpm の設定を表示する
      --macros =ファイル:path | マクロの設定を {v} から読む
    --allmatches | 名前に合うものが 2 つ以上あっても、すべて消す（-e）
    --badreloc | 場所を変えられないと書いてあるパッケージも、場所を変えて入れる
    --changes | 変更の履歴を、日時も詳しく表示する（-q）
    --conflicts | ぶつかるものの名前を表示する（-q）
    -d --docfiles | 説明の文書だけを表示する（-q）
    -L --licensefiles | ライセンスのファイルだけを表示する（-q）
    -s --state | ファイルごとの状態も表示する（-q）
    --dump | ファイルの大きさや権限などをすべて表示する（-q）
    --filesbypkg | ファイルを、パッケージごとに表示する（-q）
    --fileprovide | ファイルと、それが用意するものを表示する（-q）
    --filerequire | ファイルと、それに必要なものを表示する（-q）
    --fileclass | ファイルの種類を表示する（-q）
    --filecaps | ファイルの特別な権限を表示する（-q）
    --last | 入れた日時の新しい順に表示する（-qa）
    --obsoletes | 置き換える古いパッケージの名前を表示する（-q）
    --provides | 用意しているものを表示する（-q）
    --recommends | 一緒に入れるとよいものを表示する（-q）
    --suggests | 一緒に使えるものを表示する（-q）
    --supplements | これがあると役に立つパッケージを表示する（-q）
    --enhances | これがあると機能が増えるパッケージを表示する（-q）
    --scripts | 入れるときと消すときに動くスクリプトを表示する（-q）
    --triggers --triggerscripts | ほかのパッケージが変わったときに動くスクリプトを表示する（-q）
    --filetriggers | ファイルが変わったときに動くスクリプトを表示する（-q）
    -g --group =分類 | 分類が {v} のパッケージを調べる（-q）
    --specfile =ファイル:path | 作り方のファイル {v} を調べる（-q）
    --whatprovides =名前 | {v} を用意しているパッケージを調べる（-q）
    --whatrequires =名前 | {v} を必要とするパッケージを調べる（-q）
    --whatconflicts =名前 | {v} とぶつかるパッケージを調べる（-q）
    --whatobsoletes =名前 | {v} を置き換えるパッケージを調べる（-q）
    --whatrecommends =名前 | {v} を勧めているパッケージを調べる（-q）
    --whatsuggests =名前 | {v} を提案しているパッケージを調べる（-q）
    --dbpath =場所:path | 記録の場所を {v} にする
    --root =場所:path | {v} の中に入っているパッケージを扱う
    -D --define =名前 値 | 設定（マクロ）を {v} と決める
    --undefine =名前 | 設定（マクロ）{v} をなくす
    --rcfile =ファイル:path | 設定を {v} から読む
    --pipe =コマンド:script | 結果を {v} に渡す
    --quiet | エラーだけを表示する
    --excludedocs | 説明の文書を入れない
    --includedocs | 説明の文書も入れる（書かなくても同じ）
    --excludepath =場所:path | {v} で始まるファイルを入れない
    --ignorearch | CPU の種類が違っても入れる
    --ignoreos | OS の種類が違っても入れる
    --ignoresize | ディスクの空きを確かめない
    --justdb | ファイルは変えず、記録だけを変える
    --nodigest | 中身のハッシュ値を確かめない
    --nosignature | 署名を確かめない
    --nofiledigest | ファイルの中身のハッシュ値を確かめない
    --noorder | 入れる順番を並べ直さない
    --noplugins | 追加の機能を使わない
    --noscripts | 入れるときと消すときのスクリプトを動かさない
    --nopre | 入れる前のスクリプトを動かさない
    --nopost | 入れたあとのスクリプトを動かさない
    --nopreun | 消す前のスクリプトを動かさない
    --nopostun | 消したあとのスクリプトを動かさない
    --notriggers | ほかのパッケージが変わったときのスクリプトを動かさない
    --noverify | 入れる前に、パッケージを確かめない
    --oldpackage | 古い版に戻すのも許す
    --percent | 進み具合を % で表示する
    --prefix =場所:path | 入れる場所を {v} にする（場所を変えられるパッケージだけ）
    --relocate =元=先 | 入れる場所を {v} のように変える
    --replacefiles | ほかのパッケージのファイルを置き換えることになっても入れる
    --replacepkgs | もう入っていても、入れ直す
    --nogroup | グループを確かめない（-V）
    --nouser | 所有者を確かめない（-V）
    --nomode | 権限を確かめない（-V）
    --nomtime | 更新日時を確かめない（-V）
    --nosize | 大きさを確かめない（-V）
    --nolinkto | シンボリックリンクの先を確かめない（-V）
    --nordev | 機器の番号を確かめない（-V）
    --nocaps | 特別な権限を確かめない（-V）
    --nofiles | ファイルを確かめない（-V）
    --noconfig | 設定ファイルを確かめない（-V）
    `,
    say: (x) => {
      const p = x.join(x.args) || 'パッケージ';
      const ask = x.has('-q') ? ASK.filter(([k]) => x.has(k)) : [];
      if (ask.length) return ask.map(([k, t]) => t.replace('{v}', x.val(k) || (x.has('-a') ? '入っているすべてのパッケージ' : p))).join('。');
      if (x.has('-q')) return x.has('-a') ? `入っているパッケージの一覧を${x.has('--last') ? '、入れた日時の新しい順に' : ''}表示する` : x.has('-f') ? `${p} を含むパッケージを調べる` : x.has('-l') ? `${p} に含まれるファイルの一覧を表示する` : x.has('-i') ? `${p} の詳しい情報を表示する` : `${p} が入っているかと、その版を調べる`;
      for (const [k, t] of [['-F', 'を、もう入っているときだけ新しくする'], ['-V', 'が入れたファイルが、入れたときから変わっていないかを調べる'], ['-K', 'の署名と、壊れていないかを確かめる'], ['--import', 'を、パッケージの署名を確かめるための鍵として取り込む']]) if (x.has(k)) return x.has('-V') && x.has('-a') ? `入っているすべてのパッケージ${t}` : `${p} ${t}`;
      if (x.has('-E')) return `マクロ ${x.val('-E')} を展開した結果を表示する`;
      if (x.has('--showrc')) return 'rpm の設定を表示する';
      if (x.has('-e')) return `${p} を消す`;
      if (x.has('-U')) return `${p} を新しくする（なければ入れる）`;
      if (x.has('-i')) return `${p} を入れる`;
      return null;
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
