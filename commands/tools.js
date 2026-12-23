/* コマンドの辞書: Java、バージョン管理、Kubernetes などの開発の道具。書き方は base.js */
(function (root) {
  'use strict';
  const { add } = root.CommandDict;

  add('java', {
    cat: 'dev',
    style: 'long',
    sum: 'Java のプログラムを動かす',
    args: (x) => (x.has('-jar') || x.has('-m') ? 'プログラムへの引数*' : '動かすクラス プログラムへの引数*'),
    endAfter: ['-jar', '-m'],
    passThrough: true,
    glued: ['-Xmx', '-Xms', '-Xmn', '-Xss', '-D', '-Xlog:', '-XX:', '-javaagent:', '-agentlib:', '-verbose:'],
    opts: `
      * -jar =ファイル:path | JAR ファイル {v} のプログラムを動かす
      * -cp -classpath --class-path =場所:text | クラスを探す場所を {v} にする（: で区切って、いくつも書ける）
      * -Xmx =大きさ | ヒープ（プログラムが使うメモリ）を {v} までにする
      * -Xms =大きさ | ヒープの、はじめの大きさを {v} にする
      * -D =名前=値 | システムプロパティ {v} を決める
      * -XX: =設定{+UseG1GC:G1 というガベージコレクターを使う;+UseZGC:ZGC というガベージコレクターを使う;+UseParallelGC:Parallel というガベージコレクターを使う;+UseSerialGC:Serial というガベージコレクターを使う;+HeapDumpOnOutOfMemoryError:メモリが足りなくなったら、ヒープの中身をファイルに書き出す} | JVM の設定を変える: {v}
      -Xss =大きさ | スレッドごとのスタックの大きさを {v} にする
      -Xmn =大きさ | ヒープのうち、新しいものを置く部分の大きさを {v} にする
      -Xlog: =項目 | JVM の記録 {v} を出す
      -javaagent: =ファイル:path | Java エージェント {v} を読み込む
      -agentlib: =設定 | JVM のエージェント {v} を読み込む（jdwp はデバッガーをつなぐためのもの）
      -verbose: =種類{class:読み込んだクラス;gc:ガベージコレクション;module:モジュール;jni:JNI} | {v} の情報を表示する
      -m --module =モジュール | モジュール {v} を動かす
      -p --module-path =場所 | モジュールを探す場所を {v} にする
      -ea -enableassertions | アサーション（assert の文）を働かせる
      --enable-preview | プレビュー中の機能を使えるようにする
      --add-opens =モジュール/パッケージ=相手 | {v} の形で、パッケージの中身へのリフレクションを許す
      -version | 版を表示する（標準エラー出力に出す）
      --version | 版を表示する
      -showversion | 版を表示してから動かす
    `,
    say: (x) => {
      const heap = x.has('-Xmx') ? `（ヒープは ${x.val('-Xmx')} まで）` : '';
      const args = x.has('-jar') || x.has('-m') ? x.args : x.args.slice(1);
      const withArgs = args.length ? `に、引数 ${x.words(args)} を渡して動かす` : 'を動かす';
      if (x.has('-jar')) return `${x.val('-jar')} のプログラム${withArgs}${heap}`;
      if (x.has('-m')) return `モジュール ${x.val('-m')} ${withArgs}${heap}`;
      if (x.has('-version', '--version')) return 'Java の版を表示する';
      return x.args.length ? `Java のクラス ${x.arg(0)} ${withArgs}${heap}` : null;
    },
  });

  // ---------- 動いている Java のプログラムを調べる道具（JDK に入っている） ----------

  const PID = 'プロセス:num';
  add('jps', { cat: 'dev', sum: '動いている Java のプログラムの一覧をプロセスの番号と一緒に表示する', args: 'ホスト?', opts: '* -l | クラスのパッケージも含めた名前か、JAR の場所を表示する\n* -v | Java に渡したオプションも表示する\n* -m | プログラムに渡した引数も表示する\n-q | 番号だけを表示する\n-V | 設定のファイルから渡したオプションも表示する' });
  add('jstack', { cat: 'dev', sum: '動いている Java のすべてのスレッドが今どこを実行しているか（スレッドダンプ）を表示する', args: PID, opts: '* -l | ロックについての詳しい情報も表示する\n-e | スレッドについての詳しい情報も表示する', say: (x) => (x.args.length ? `動いている Java（プロセス ${x.arg(0)}）のスレッドダンプを表示する${x.has('-l') ? '（ロックの情報も）' : ''}` : null) });
  add('jmap', {
    cat: 'dev',
    style: 'long',
    glued: ['-dump:', '-histo:'],
    sum: '動いている Java の、ヒープ（メモリの中のデータ）を調べる',
    args: PID,
    opts: `
      * -dump: =設定 | ヒープの中身をファイルに書き出す（{v}）
      * -histo | クラスごとの個数と大きさを表示する
      * -histo: =設定 | クラスごとの個数と大きさを表示する（{v}。live を付けると、先にガベージコレクションが動く）
      -clstats | クラスを読み込む仕組みの統計を表示する
      -finalizerinfo | 後始末を待っているものの情報を表示する
    `,
    say: (x) => {
      const pid = x.arg(0) ? `（プロセス ${x.arg(0)}）` : '';
      const file = (/file=([^,]+)/.exec(x.raw('-dump:')) || [])[1];
      if (x.has('-dump:')) return `動いている Java${pid}のヒープの中身を${file ? ` ${x.words([file])} に` : 'ファイルに'}書き出す（その間、プログラムは止まる）`;
      if (x.has('-histo', '-histo:')) return `動いている Java${pid}のヒープをクラスごとに数えて表示する`;
      return null;
    },
  });
  add('jstat', {
    cat: 'dev',
    style: 'long',
    glued: ['-h'],
    sum: '動いている Java の、ガベージコレクションなどの統計を表示する',
    args: `${PID} 間隔? 回数:num?`,
    opts: `
      * -gcutil | ヒープの領域ごとの使用率と、ガベージコレクションの回数と時間を表示する
      * -gc | ヒープの領域ごとの大きさと使っている量、ガベージコレクションの回数と時間を表示する
      * -gccause | -gcutil に加えて、ガベージコレクションが起きた理由も表示する
      * -class | 読み込んだクラスの数を表示する
      -gccapacity | ヒープの領域ごとの大きさの範囲を表示する
      -gcnew | 新しいものを置く領域の統計を表示する
      -gcold | 長く残っているものを置く領域の統計を表示する
      -compiler | 実行中のコンパイル（JIT）の統計を表示する
      -t | 動き始めてからの時間も表示する
      -h =行数:num | {v} 行ごとに見出しを表示する
      -options | 選べる統計の一覧を表示する
    `,
    say: (x) => {
      if (!x.args.length) return null;
      const what = x.has('-gcutil') ? 'ヒープの使用率とガベージコレクションの回数、時間' : x.has('-gc', '-gccause') ? 'ヒープの使用量とガベージコレクションの回数、時間' : x.has('-class') ? '読み込んだクラスの数' : '統計';
      const every = x.rawArg(1) ? `、${x.words([/^\d+$/.test(x.rawArg(1)) ? `${x.rawArg(1)} ミリ秒` : x.rawArg(1)])} ごとに${x.arg(2) ? ` ${x.arg(2)} 回` : ''}` : '';
      return `動いている Java（プロセス ${x.arg(0)}）の${what}を${every}表示する`;
    },
  });
  add('jinfo', { cat: 'dev', style: 'long', sum: '動いている Java の設定を表示する。または、変える', args: PID, opts: '* -flag =設定 | 設定 {v} の値を表示する（名前=値 や +名前 と書くと変える）\n* -flags | Java の設定をすべて表示する\n* -sysprops | システムプロパティをすべて表示する' });
  const JCMD = {
    'Thread.print': 'スレッドダンプを表示する', 'GC.heap_info': 'ヒープの使用量を表示する', 'GC.class_histogram': 'ヒープの中をクラスごとに数えて表示する', 'GC.heap_dump': 'ヒープの中身をファイルに書き出す（その間、プログラムは止まる）',
    'GC.run': 'ガベージコレクションを動かす', 'VM.flags': 'Java の設定を表示する', 'VM.system_properties': 'システムプロパティを表示する', 'VM.command_line': '動かしたときのオプションを表示する', 'VM.version': 'Java の版を表示する',
    'VM.uptime': '動き始めてからの時間を表示する', 'VM.native_memory': 'ヒープの外も含めたメモリの使用量を表示する', 'VM.set_flag': 'Java の設定を変える', 'VM.log': '記録（ログ）の設定を扱う', 'VM.info': 'Java と環境の情報をまとめて表示する',
    'JFR.start': '動きの記録（JFR）を始める', 'JFR.dump': '動きの記録（JFR）をファイルに書き出す', 'JFR.stop': '動きの記録（JFR）をやめる', 'JFR.check': '動きの記録（JFR）の状態を表示する', help: '使える命令の一覧を表示する',
  };
  add('jcmd', {
    cat: 'dev',
    style: 'posix',
    sum: '動いている Java に命令を送って、スレッドやメモリの状態を調べる',
    args: 'プロセス 命令 命令の設定*',
    opts: '* -l | 動いている Java のプログラムの一覧を表示する\n-f =ファイル:path | {v} に書いた命令を順に送る',
    say: (x) => {
      if (x.has('-l') || !x.args.length) return '動いている Java のプログラムの一覧を表示する';
      const who = `動いている Java（プロセス ${x.arg(0)}）の`;
      const what = JCMD[x.rawArg(1)];
      return what ? `${who}${what}${x.args.length > 2 ? `（設定は ${x.words(x.args.slice(2))}）` : ''}` : x.args.length > 1 ? `動いている Java（プロセス ${x.arg(0)}）に、命令 ${x.arg(1)} を送る` : null;
    },
  });

  // ---------- ビルドとパッケージ ----------

  const MVN = { clean: '前に作ったものを消す', compile: 'ソースをコンパイルする', test: 'テストを動かす', package: 'JAR などにまとめる', verify: '結合テストなども含めて確かめる', install: '自分のマシンのリポジトリに入れる', deploy: '共有のリポジトリに送る', validate: '設定が正しいか確かめる', 'dependency:tree': '使っているライブラリの一覧を木の形で表示する', 'spring-boot:run': 'Spring Boot のアプリを動かす', 'help:effective-pom': '最後に使われる設定を表示する' };
  add('mvn', {
    cat: 'dev',
    style: 'long',
    glued: ['-D', '-P', '-T', '-pl', '-f'],
    noman: true,
    sum: 'Maven で、Java のプログラムを作る（ビルドする）',
    args: '作業+',
    opts: `
      * -D --define =名前=値 | 設定 {v} を渡す（skipTests でテストを動かさない）
      * -P --activate-profiles =名前 | プロファイル {v} を使う
      * -U --update-snapshots | 開発中の版などに、新しいものがないかを調べ直す
      * -o --offline | インターネットにつながずに動かす
      * -q --quiet | エラーだけを表示する
      * -X --debug | とても詳しい記録を表示する
      * -pl --projects =モジュール | モジュール {v} だけを対象にする
      * -am --also-make | -pl のモジュールが使っているモジュールも作る
      -amd --also-make-dependents | -pl のモジュールを使っているモジュールも作る
      -f --file =ファイル:path | 設定ファイル（pom.xml）として {v} を使う
      -s --settings =ファイル:path | 自分用の設定（settings.xml）として {v} を使う
      -T --threads =数 | 同時に {v} 個まで動かす（1C は CPU の数と同じ）
      -B --batch-mode | 対話せずに動かす（色も付けない）
      -ntp --no-transfer-progress | ダウンロードの進み具合を表示しない
      -e --errors | エラーの詳しい内容を表示する
      -N --non-recursive | 下のモジュールを対象にしない
      -rf --resume-from =モジュール | モジュール {v} から再開する
      -fae --fail-at-end | 失敗しても、関係のないものは最後まで作る
      -fn --fail-never | 失敗しても、成功として終わる
      -v --version | 版を表示する
    `,
    say: (x) => {
      if (x.has('-v')) return 'Maven の版を表示する';
      const list = x.args.map((a, k) => (MVN[x.rawArg(k)] ? `${a}（${MVN[x.rawArg(k)]}）` : a));
      const skip = x.vals('-D').some((v) => /skipTests|maven\.test\.skip/.test(v)) ? '。テストは動かさない' : '';
      return list.length ? `Maven で ${list.join('、')} をする${skip}` : null;
    },
  });
  const NPM_SAVE = '* -D --save-dev | 開発のときだけ使うものとして package.json に書く\n* -g --global | マシン全体で使えるように入れる\n-E --save-exact | 版を幅を持たせずに package.json に書く\n--no-save | package.json に書かない\n';
  const NPM_COMMON = '--ignore-scripts | パッケージに書いてあるスクリプトを動かさない\n--dry-run | 変えずに、することだけを表示する\n-w --workspace =名前 | ワークスペース {v} を対象にする';
  add('npm', {
    cat: 'dev',
    noman: true,
    sum: 'Node.js のパッケージを管理する',
    args: '',
    opts: '-v --version | 版を表示する',
    subs: {
      'install i add': { sum: 'パッケージを入れる（名前を書かないと、package.json に書いてあるものをすべて入れる）', args: 'パッケージ*', opts: `${NPM_SAVE}--omit =種類{dev:開発のときだけ使うもの;optional:なくてもよいもの;peer:一緒に使うもの} | {v}を入れない\n--legacy-peer-deps | 版の組み合わせが合わなくても止まらない\n-f --force | 問題があっても進める\n${NPM_COMMON}`, say: (x) => (x.args.length ? `パッケージ ${x.join(x.args)} を${x.has('-g') ? 'マシン全体に' : ''}入れる` : 'package.json に書いてあるパッケージをすべて入れる') },
      ci: { sum: 'package-lock.json に書いてあるとおりの版で、パッケージをすべて入れ直す', args: '', opts: `* --omit =種類{dev:開発のときだけ使うもの;optional:なくてもよいもの;peer:一緒に使うもの} | {v}を入れない\n${NPM_COMMON}` },
      'uninstall remove rm un': { sum: 'パッケージを消す', args: 'パッケージ+', opts: `* -g --global | マシン全体に入れたものを消す\n${NPM_COMMON}` },
      'update up upgrade': { sum: 'パッケージを package.json の範囲でいちばん新しい版にする', args: 'パッケージ*', opts: `* -g --global | マシン全体に入れたものを対象にする\n${NPM_COMMON}` },
      'run run-script': { sum: 'package.json に書いてあるスクリプトを動かす', args: 'スクリプト? 渡す引数*', opts: '--if-present | スクリプトがなくてもエラーにしない\n-w --workspace =名前 | ワークスペース {v} を対象にする', say: (x) => (x.args.length ? `package.json のスクリプト ${x.arg(0)} を動かす${x.args.length > 1 ? `（引数は ${x.words(x.args.slice(1))}）` : ''}` : 'package.json に書いてあるスクリプトの一覧を表示する') },
      start: { sum: 'package.json の start のスクリプトを動かす', args: '渡す引数*' },
      'test t': { sum: 'package.json の test のスクリプトを動かす', args: '渡す引数*' },
      'list ls': { sum: '入っているパッケージの一覧を表示する', args: 'パッケージ*', opts: '* -g --global | マシン全体に入れたものを表示する\n* --depth =深さ:num | {v} 段の深さまで表示する\n-a --all | 中で使われているものもすべて表示する\n--json | JSON で表示する' },
      outdated: { sum: '新しい版が出ているパッケージを表示する', args: 'パッケージ*', opts: '-g --global | マシン全体に入れたものを調べる\n--json | JSON で表示する' },
      audit: { sum: '入っているパッケージに、知られている弱点がないかを調べる', args: '操作?', opts: '--fix | 直せるものを直す\n--json | JSON で表示する\n-f --force | 大きく版が変わるものも直す（fix のとき）', say: (x) => (x.rawArg(0) === 'fix' ? '知られている弱点のあるパッケージを、直した版に替える' : null) },
      'init create': { sum: 'package.json を作る', args: 'ひな形*', opts: '* -y --yes | 質問せずに、いつもの内容で作る' },
      'view info show': { sum: '公開されているパッケージの情報を表示する', args: 'パッケージ 項目*' },
    },
  });
  add('npx', { cat: 'dev', noman: true, style: 'posix', sum: 'Node.js のパッケージのコマンドを動かす（入っていなければ、取ってきて動かす）', args: 'コマンド 渡す引数*', opts: '* -y --yes | 確認せずに取ってくる\n--no | 入っていなければ、取ってこずにやめる\n-p --package =パッケージ | パッケージ {v} を使う\n-c --call =コマンド | {v} をシェルで動かす' });
  add('node nodejs', { cat: 'dev', noman: true, style: 'posix', sum: 'Node.js で JavaScript を動かす', args: (x) => (x.has('-e', '-p') ? '渡す引数*' : 'スクリプト:path? 渡す引数*'), opts: '* -e --eval =コード:code | {v} を動かす\n* -p --print =コード:code | {v} を動かして、結果を表示する\n* -v --version | 版を表示する\n-c --check | 動かさずに、書き方の誤りだけを調べる\n-r --require =モジュール | はじめにモジュール {v} を読み込む\n--watch | ファイルが変わるたびに動かし直す\n--inspect | デバッガーをつなげるようにする\n--test | テストを動かす\n--max-old-space-size =大きさ:num | 使えるメモリの上限を {v} メガバイトにする', say: (x) => (x.has('-v') ? 'Node.js の版を表示する' : x.has('-e', '-p') ? `Node.js で ${x.has('-p') ? x.val('-p') : x.val('-e')} を動かす${x.has('-p') ? '。結果も表示する' : ''}` : x.has('-c') ? `${x.arg(0)} の書き方に誤りがないかを動かさずに調べる` : x.args.length ? `Node.js で ${x.arg(0)} を動かす${x.args.length > 1 ? `（引数は ${x.words(x.args.slice(1))}）` : ''}` : null) });

  // ---------- Subversion ----------

  const REV = '* -r --revision =リビジョン | リビジョン {v} を対象にする（始め:終わり、HEAD、{日時} も書ける）';
  const DEPTH = '--depth =深さ{empty:指定したものだけ;files:すぐ下のファイルまで;immediates:すぐ下まで;infinity:いちばん下まで} | 対象を{v}にする';
  const MSG = '* -m --message =説明 | 説明を {v} にする\n-F --file =ファイル:path | 説明を {v} から読む';
  add('svn', {
    cat: 'dev',
    noman: true,
    globalAnywhere: true,
    sum: 'Subversion（SVN）で、ファイルの変更の記録を扱う',
    args: '',
    opts: '--username =ユーザー | ユーザー {v} としてつなぐ\n--password =パスワード | パスワード {v} でつなぐ\n--non-interactive | 対話しない\n--no-auth-cache | ユーザーとパスワードを保存しない\n--version | 版を表示する',
    subs: {
      log: { sum: '変更の履歴を表示する', args: 'ファイルかURL:path*', opts: `${REV}\n* -l --limit =件数:num | {v} 件まで調べる\n* -v --verbose | 変わったファイルの一覧も表示する\n* --diff | 変更の中身も表示する\n* --search =文字:pattern | 変更した人、日時、説明が {v} に合うものだけを表示する\n-c --change =リビジョン | リビジョン {v} の変更だけを表示する\n-q --quiet | 説明を表示しない\n--stop-on-copy | コピー（ブランチを作った所）より前にさかのぼらない\n-g --use-merge-history | マージした変更の履歴も表示する\n--xml | XML で表示する`, say: (x) => `${x.args.length ? `${x.join(x.args)} の` : ''}変更の履歴を${x.has('-c') ? `、リビジョン ${x.val('-c')} だけ` : x.has('-r') ? `、${x.val('-r')} のリビジョンについて` : ''}${x.has('-l') ? `、新しい順に ${x.val('-l')} 件まで` : ''}${x.has('--diff') ? '、変更の中身も付けて' : x.has('-v') ? '、変わったファイルの一覧も付けて' : ''}表示する` },
      'diff di': { sum: '変更の中身を表示する', args: 'ファイルかURL:path*', opts: `${REV}\n* -c --change =リビジョン | リビジョン {v} の変更を表示する\n* --summarize | 変わったファイルの一覧だけを表示する\n--old =場所:path | 古いほうを {v} にする\n--new =場所:path | 新しいほうを {v} にする\n-x --extensions =設定 | 比べ方の設定 {v} を使う（-w で空白の違いを無視する）\n--git | Git の形で表示する`, say: (x) => `${x.args.length ? `${x.join(x.args)} の` : ''}${x.has('-c') ? `リビジョン ${x.val('-c')} での` : x.has('-r') ? `${x.val('-r')} のリビジョンの間での` : 'まだ送っていない'}${x.has('--summarize') ? '変更があるファイルの一覧' : '変更の中身'}を表示する` },
      'blame praise annotate ann': { sum: '行ごとに、最後に変えたリビジョンと人を表示する', args: 'ファイル:path+', opts: `${REV}\n* -v --verbose | 日時も表示する\n-g --use-merge-history | マージした元の変更までたどる\n--force | テキストでないファイルも扱う` },
      info: { sum: '作業している場所の URL や、リビジョンの番号を表示する', args: '対象:path*', opts: `${REV}\n--show-item =項目 | 項目 {v} だけを表示する（revision、url など）\n-R --recursive | 中のものもすべて表示する\n--xml | XML で表示する` },
      'status stat st': { sum: '変更したファイルの一覧を表示する', args: '対象:path*', opts: '* -u --show-updates | サーバー側の新しい変更があるかも調べる\n* -q --quiet | 管理していないファイルを表示しない\n-v --verbose | 変更していないものも詳しく表示する\n--no-ignore | 無視しているファイルも表示する' },
      'update up': { sum: 'サーバーの変更を手元に取り込む', args: '対象:path*', opts: `${REV}\n--accept =方法 | ぶつかったときの直し方を {v} にする\n--set-depth =深さ | 手元に置く深さを {v} に変える\n--force | 管理していないファイルがあっても進める\n-q --quiet | 表示を減らす`, say: (x) => (x.has('-r') ? `手元のファイルをリビジョン ${x.val('-r')} の状態にする` : null) },
      'checkout co': { sum: 'サーバーから、手元に一式を取ってくる', args: 'URL:url 場所:path?', opts: `${REV}\n${DEPTH}\n--force | 同じ名前のファイルがあっても進める\n-q --quiet | 表示を減らす` },
      'commit ci': { sum: '手元の変更をサーバーに送って記録する', args: '対象:path*', opts: `${MSG}\n--no-unlock | ロックを外さない\n-q --quiet | 表示を減らす` },
      add: { sum: 'ファイルを管理の対象に加える（次の commit で送られる）', args: 'ファイル:path+', opts: `* --force | もう加えてあるものは飛ばして進める\n--no-ignore | 無視しているファイルも加える\n--parents | 途中のディレクトリも加える\n${DEPTH}` },
      'delete del remove rm': { sum: 'ファイルを消して、管理の対象からも外す', args: 'ファイルかURL:path+', opts: `* --keep-local | 手元のファイルは残す\n${MSG}\n--force | 変更があっても消す` },
      revert: { sum: '手元の変更を捨てて、取ってきたときの状態に戻す', args: '対象:path+', opts: '* -R --recursive | 中のものもすべて戻す\n--remove-added | 加えたファイルも消す' },
      cat: { sum: 'サーバーにあるファイルの中身を表示する', args: 'ファイルかURL:path+', opts: REV },
      'list ls': { sum: 'サーバーにあるファイルの一覧を表示する', args: 'URL:path*', opts: `${REV}\n* -v --verbose | 大きさや、最後に変えた人も表示する\n* -R --recursive | 中のものもすべて表示する` },
      'switch sw': { sum: '手元の作業を別のブランチの URL に切り替える', args: 'URL:url 場所:path?', opts: `${REV}\n--ignore-ancestry | 元が同じでなくても切り替える` },
      merge: { sum: '別のブランチの変更を手元に取り込む', args: '元:path* ', opts: `${REV}\n* -c --change =リビジョン | リビジョン {v} の変更だけを取り込む\n* --dry-run | 取り込まずに、試すだけにする\n--accept =方法 | ぶつかったときの直し方を {v} にする\n--record-only | 取り込んだという記録だけを付ける` },
      resolve: { sum: 'ぶつかった所を直したことにする', args: '対象:path*', opts: '* --accept =方法{working:今の手元の内容;mine-full:自分の内容;theirs-full:相手の内容;base:変える前の内容} | {v}を採る\n-R --recursive | 中のものもすべて対象にする' },
      'copy cp': { sum: 'コピーする（ブランチやタグを作るときにも使う）', args: '元:path+ 先:path', opts: `${REV}\n${MSG}\n--parents | 途中のディレクトリも作る` },
      'move mv rename ren': { sum: '移動する。名前も変えられる', args: '元:path+ 先:path', opts: MSG },
      export: { sum: '管理用の情報を付けずに、一式を書き出す', args: '元:path 場所:path?', opts: `${REV}\n--force | 同じ名前のファイルを上書きする` },
      cleanup: { sum: '途中で止まった操作の後始末をして、ロックを外す', args: '場所:path*', opts: '--remove-unversioned | 管理していないファイルを消す\n--remove-ignored | 無視しているファイルを消す' },
    },
  });

  // ---------- Kubernetes ----------

  const K_ALL = '* -A --all-namespaces | すべての名前空間を対象にする';
  const K_LABEL = '* -l --selector =ラベル | ラベルが {v} のものだけを対象にする';
  const K_FILE = '* -f --filename =ファイル:path | {v} に書いてあるものを対象にする';
  const K_OUT = '* -o --output =形{wide:項目を増やした表;yaml:YAML;json:JSON;name:名前だけ} | {v}で表示する';
  const K_DRY = '--dry-run [=方法]{client:手元だけ;server:サーバー} | 変えずに試す（client は手元だけ、server はサーバーで確かめる）';
  const K_TARGET = '種類 名前*';
  add('kubectl', {
    cat: 'dev',
    noman: true,
    globalAnywhere: true,
    sum: 'Kubernetes（コンテナをまとめて動かす仕組み）を操作する',
    args: '',
    opts: `
      * -n --namespace =名前空間 | 名前空間 {v} を対象にする
      * --context =名前 | つなぐ先の設定 {v} を使う
      --kubeconfig =ファイル:path | 設定ファイルとして {v} を使う
      --cluster =名前 | クラスター {v} につなぐ
      --user =名前 | 設定のユーザー {v} を使う
      --as =ユーザー | ユーザー {v} になったつもりで実行する
      -s --server =URL:url | API のサーバー {v} につなぐ
      --request-timeout =時間:duration | 返事を {v} まで待つ
      --insecure-skip-tls-verify | サーバーの証明書を確かめない（偽のサーバーでも気づけない）
    `,
    subs: {
      get: { sum: 'Pod やサービスなどの一覧を表示する', args: K_TARGET, opts: `${K_OUT}\n${K_ALL}\n${K_LABEL}\n* -w --watch | 変化があるたびに、表示し続ける\n* --sort-by =項目 | 項目 {v} の順に並べる\n--show-labels | ラベルも表示する\n--field-selector =条件 | 項目が {v} に合うものだけを表示する\n--no-headers | 見出しを表示しない\n--ignore-not-found | なくてもエラーにしない\n-L --label-columns =ラベル | ラベル {v} の値も列に出す\n${K_FILE}`, say: (x) => (x.args.length ? `Kubernetes の ${x.join(x.args)} を${x.has('-A') ? 'すべての名前空間から' : ''}${x.args.length > 1 ? '表示する' : '一覧で表示する'}${x.has('-w') ? '（変化があるたびに、表示し続ける）' : ''}` : null) },
      describe: { sum: 'Pod などの詳しい状態と、起きたこと（イベント）を表示する', args: K_TARGET, opts: `${K_ALL}\n${K_LABEL}\n${K_FILE}` },
      logs: { sum: 'コンテナが出力したログを表示する', args: 'Pod コンテナ?', opts: `* -f --follow | 新しく出たログをそのまま表示し続ける\n* --tail =行数:num | 最後の {v} 行だけを表示する\n* -c --container =コンテナ | コンテナ {v} のログを表示する\n* -p --previous | 1 つ前に動いていたコンテナ（落ちる前など）のログを表示する\n* --since =時間:duration | 今から {v} 前までのログだけを表示する\n--since-time =日時 | {v} よりあとのログだけを表示する\n--timestamps | 日時も表示する\n--all-containers | すべてのコンテナのログを表示する\n--prefix | 行の始まりに Pod とコンテナの名前を付ける\n${K_LABEL}`, say: (x) => {
        const who = x.args.length ? `${/\//.test(x.rawArg(0)) ? '' : 'Pod '}${x.arg(0)} の` : x.has('-l') ? `ラベルが ${x.val('-l')} の Pod の` : '';
        const box = x.has('-c') ? `コンテナ ${x.val('-c')} の` : '';
        const range = x.has('--since') ? `今から ${x.val('--since')} 前までの` : '';
        return `${who}${box}${x.has('-p') ? '、1 つ前に動いていたときの' : ''}${range}ログを${x.has('--tail') ? `、最後の ${x.val('--tail')} 行${x.has('-f') ? 'から' : 'だけ'}` : ''}表示${x.has('-f') ? 'し続ける' : 'する'}`;
      } },
      exec: { sum: '動いているコンテナの中で、コマンドを実行する', dashNest: true, nestNote: 'コンテナの中で実行する', args: 'Pod', opts: '* -i --stdin | 標準入力を開いたままにする（-t と一緒に、対話するときに使う）\n* -t --tty | 端末を割り当てる（-i と一緒に、対話するときに使う）\n* -c --container =コンテナ | コンテナ {v} の中で実行する\n-q --quiet | 案内を表示しない', say: (x) => `Pod ${x.arg(0) || ''} のコンテナの中で、${x.nested ? '次のコマンドを実行する' : 'コマンドを実行する'}` },
      apply: { sum: '設定ファイルのとおりに、作ったり変えたりする', args: '', opts: `${K_FILE}\n* -k --kustomize =場所:path | Kustomize のディレクトリ {v} を使う\n* -R --recursive | -f のディレクトリの中もすべて対象にする\n${K_DRY}\n${K_LABEL}\n--prune | 設定ファイルからなくなったものを消す\n--server-side | サーバーの側で変更を計算する\n--force | 変えられないときは、消して作り直す`, say: (x) => (x.has('-f') ? `${x.vals('-f').join(' と ')} に書いてあるとおりに、Kubernetes に作るか、変える` : null) },
      create: { sum: '新しく作る', args: '種類? 名前や設定*', opts: `${K_FILE}\n${K_OUT}\n${K_DRY}\n--image =イメージ | イメージ {v} を使う\n--from-literal =名前=値 | {v} を中身にする\n--from-file =ファイル:path | {v} を中身にする` },
      delete: { sum: '消す', args: K_TARGET, opts: `${K_FILE}\n${K_LABEL}\n* --all | その種類のものをすべて消す\n${K_ALL}\n--force | 後始末を待たずに、すぐに消す\n--grace-period =秒数 | 終わるのを {v} 秒待つ\n--now | ほとんど待たずに終わらせる\n--ignore-not-found | なくてもエラーにしない\n-i --interactive | 消す前に確認する\n${K_DRY}`, say: (x) => (x.args.length ? `Kubernetes の ${x.join(x.args)} を消す` : x.has('-f') ? `${x.vals('-f').join(' と ')} に書いてあるものを Kubernetes から消す` : null) },
      edit: { sum: '今の設定をエディターで開いて変える', args: K_TARGET, opts: K_FILE },
      scale: { sum: '動かす数を変える', args: K_TARGET, opts: `* --replicas =数:num | 動かす数を {v} にする\n--current-replicas =数:num | 今の数が {v} のときだけ変える\n${K_FILE}\n${K_DRY}`, say: (x) => (x.has('--replicas') ? `${x.join(x.args) || '対象'} を${x.val('--replicas')} 個動かす数にする` : null) },
      rollout: { sum: 'デプロイの進み具合を見たり、やり直したりする', args: '', subs: { status: { sum: '入れ替えの進み具合を終わるまで表示する', args: K_TARGET, opts: '-w --watch | 終わるまで見続ける（はじめからこの動き）\n--timeout =時間:duration | {v} であきらめる' }, restart: { sum: 'Pod を順に作り直す', args: K_TARGET, opts: K_LABEL }, undo: { sum: '前の状態に戻す', args: K_TARGET, opts: `* --to-revision =番号:num | {v} 番の状態に戻す（指定しないと、1 つ前）\n${K_DRY}` }, history: { sum: 'これまでの状態の一覧を表示する', args: K_TARGET, opts: '--revision =番号:num | {v} 番の詳しい内容を表示する' }, pause: { sum: '入れ替えを一時的に止める', args: K_TARGET }, resume: { sum: '止めた入れ替えを再開する', args: K_TARGET } } },
      'port-forward': { sum: '手元のポートを Pod やサービスのポートにつなぐ', args: '対象 ポート:ports+', opts: '* --address =アドレス | 手元の {v} で待ち受ける（指定しないと、このマシンだけ）' },
      cp: { sum: 'コンテナと手元の間で、ファイルをコピーする', args: '元:path 先:path', opts: '* -c --container =コンテナ | コンテナ {v} を対象にする\n--no-preserve | 権限と所有者を引き継がない' },
      top: { sum: 'CPU とメモリの使用量を表示する', args: '', subs: { 'pod pods po': { sum: 'Pod ごとの CPU とメモリの使用量を表示する', args: 'Pod?', opts: `${K_ALL}\n${K_LABEL}\n* --containers | コンテナごとに表示する\n* --sort-by =項目{cpu:CPU;memory:メモリ} | {v}の多い順に並べる\n--no-headers | 見出しを表示しない` }, 'node nodes no': { sum: 'ノード（マシン）ごとの CPU とメモリの使用量を表示する', args: 'ノード?', opts: '--sort-by =項目{cpu:CPU;memory:メモリ} | {v}の多い順に並べる\n--no-headers | 見出しを表示しない' } } },
      config: { sum: 'つなぐ先の設定を扱う', args: '', subs: { view: { sum: 'つなぐ先の設定を表示する', args: '', opts: `* --minify | 今使っている設定だけを表示する\n* --raw | 隠してある証明書やパスワードもそのまま表示する\n${K_OUT}\n--flatten | ほかのファイルの中身も取り込んだ形にする` }, 'current-context': '今使っているつなぐ先の名前を表示する', 'get-contexts': { sum: 'つなぐ先の一覧を表示する', args: '名前*', opts: K_OUT }, 'use-context use': { sum: 'つなぐ先を切り替える', args: '名前' }, 'set-context': { sum: 'つなぐ先の設定を変える', args: '名前?', opts: '* --current | 今使っているつなぐ先を変える' } } },
      explain: { sum: '設定ファイルに書ける項目の説明を表示する', args: '種類や項目', opts: '--recursive | 下の項目もすべて表示する' },
      events: { sum: '起きたこと（イベント）の一覧を表示する', args: '', opts: `${K_ALL}\n--types =種類 | 種類が {v} のものだけを表示する（Warning など）\n-w --watch | 新しく起きたことを表示し続ける\n--for =対象 | {v} についてのものだけを表示する` },
      diff: { sum: '設定ファイルと、今動いている状態の違いを表示する', args: '', opts: `${K_FILE}\n-k --kustomize =場所:path | Kustomize のディレクトリ {v} を使う` },
      'cluster-info': 'クラスターの場所を表示する',
      'api-resources': '扱えるものの種類の一覧を表示する',
      version: { sum: '版を表示する', args: '', opts: `--client | 手元の版だけを表示する\n${K_OUT}` },
    },
  });

  // ---------- プログラムのビルドと実行 ----------

  add('javac', { cat: 'dev', style: 'long', sum: 'Java のソースをコンパイルする', args: 'ソース:path+', opts: '* -d =場所:path | できたクラスのファイルを {v} に置く\n* -cp -classpath --class-path =場所 | 使うクラスや JAR を {v} から探す\n* -encoding =文字コード | ソースの文字コードを {v} とする\n* --release =版:num | Java {v} で動くようにする\n-source --source =版 | ソースの書き方を Java {v} とする\n-target --target =版 | Java {v} で動く形にする\n-parameters | 引数の名前もクラスのファイルに残す\n-g | デバッグ用の情報を付ける\n-verbose | していることを表示する\n-version --version | 版を表示する' });
  add('jar', { cat: 'dev', noman: true, style: 'tar', sum: 'JAR のファイルを作る。または、中身を見る', args: 'ファイル:path*', opts: '* -c --create | JAR を作る\n* -x --extract | JAR から取り出す\n* -t --list | 中身の一覧を表示する\n* -u --update | 中身を新しいものに替える\n* -f --file =ファイル:path | JAR のファイルを {v} とする\n* -v --verbose | 詳しい情報を表示する\n-m --manifest =ファイル:path | 設定（マニフェスト）として {v} を入れる\n-e --main-class =クラス | 始めに動かすクラスを {v} にする\n-C =場所:path | {v} に移ってから、次のファイルを入れる\n-0 --no-compress | 圧縮しない', say: (x) => { const f = x.val('-f') || 'JAR'; const list = x.args.length ? x.join(x.args) : ''; return x.has('-t') ? `${f} の中身の一覧を表示する` : x.has('-x') ? `${f} から${list ? ` ${list} を` : '中身を'}取り出す` : x.has('-c') ? `${list ? `${list} を` : ''}${list ? ' ' : ''}${f} にまとめる` : x.has('-u') ? `${f} の中の${list ? ` ${list} ` : 'もの'}を新しくする` : null; } });
  add('keytool', { cat: 'dev', noman: true, style: 'long', sum: 'Java で使う鍵と証明書のファイル（キーストア）を扱う', args: '', opts: '* -list | 入っているものの一覧を表示する\n* -importcert -import | 証明書を入れる\n* -exportcert -export | 証明書を取り出す\n* -genkeypair -genkey | 鍵の組を作る\n* -delete | 入っているものを消す\n* -printcert | 証明書の内容を表示する\n* -keystore =ファイル:path | キーストアとして {v} を使う\n* -alias =名前 | 名前が {v} のものを対象にする\n* -file =ファイル:path | 証明書のファイルを {v} とする\n* -cacerts | Java がはじめから信じている証明書のファイルを使う\n-storepass =パスワード | キーストアのパスワードを {v} とする（ほかの人に見られることがある）\n-keypass =パスワード | 鍵のパスワードを {v} とする\n-storetype =種類 | キーストアの種類を {v} とする（PKCS12 など）\n-keyalg =方式 | 鍵の方式を {v} にする（RSA など）\n-keysize =ビット数:num | 鍵の長さを {v} ビットにする\n-validity =日数:num | 使える期間を {v} 日にする\n-dname =名前 | 証明書の持ち主の名前を {v} にする\n-certreq | 認証局に出す申請のファイルを作る\n-storepasswd | キーストアのパスワードを変える\n-sslserver =相手:host | サーバー {v} の証明書を表示する（-printcert と一緒に使う）\n-rfc | 証明書を文字の形で出力する\n-noprompt | 確認しない\n-trustcacerts | はじめから信じている証明書も使って確かめる\n-v | 詳しく表示する', say: (x) => {
    const at = x.has('-cacerts') ? 'Java の証明書のファイル' : x.has('-keystore') ? `キーストア ${x.val('-keystore')}` : 'キーストア';
    const name = x.has('-alias') ? `（名前は ${x.val('-alias')}）` : '';
    if (x.has('-list')) return `${at} に入っているもの${name}の一覧を表示する`;
    if (x.has('-importcert')) return `証明書${x.has('-file') ? ` ${x.val('-file')}` : ''} を${at} に入れる${name}`;
    if (x.has('-exportcert')) return `${at} から証明書${name}を取り出す`;
    if (x.has('-genkeypair')) return `鍵の組を作って${at} に入れる${name}`;
    if (x.has('-delete')) return `${at} から入っているもの${name}を消す`;
    if (x.has('-printcert')) return `${x.has('-file') ? `${x.val('-file')} の` : x.has('-sslserver') ? `サーバー ${x.val('-sslserver')} の` : ''}証明書の内容を表示する`;
    return null;
  } });
  const GRADLE = { build: 'テストも含めてすべて作る', clean: '前に作ったものを消す', test: 'テストを動かす', assemble: 'テストを動かさずに作る', check: 'テストなどで確かめる', tasks: 'できる作業の一覧を表示する', dependencies: '使っているライブラリの一覧を表示する', bootRun: 'Spring Boot のアプリを動かす', bootJar: 'Spring Boot の JAR を作る', jar: 'JAR を作る', run: 'アプリを動かす', projects: 'プロジェクトの一覧を表示する' };
  add('gradle', { cat: 'dev', noman: true, sum: 'Gradle で、Java などのプログラムを作る（ビルドする）', args: '作業*', opts: '* -x --exclude-task =作業 | 作業 {v} をしない\n* -p --project-dir =場所:path | プロジェクトの場所を {v} とする\n* -D --system-prop =名前=値 | Java のシステムプロパティ {v} を渡す\n* -P --project-prop =名前=値 | プロジェクトの設定 {v} を渡す\n* -i --info | 詳しい記録を表示する\n* --refresh-dependencies | ライブラリを取り直す\n--offline | インターネットにつながずに動かす\n-q --quiet | エラーだけを表示する\n-d --debug | とても詳しい記録を表示する\n-s --stacktrace | エラーの詳しい場所を表示する\n--no-daemon | 裏で動き続けるプロセスを使わない\n--stop | 裏で動いているプロセスを止める\n--parallel | 同時に進める\n--tests =名前:pattern | 名前が {v} のテストだけを動かす\n--continue | 失敗しても、残りを続ける\n-m --dry-run | 実際には何もせず、することだけを表示する\n-v --version | 版を表示する', say: (x) => { if (x.has('-v')) return 'Gradle の版を表示する'; const l = x.args.map((a, k) => (GRADLE[x.rawArg(k)] ? `${a}（${GRADLE[x.rawArg(k)]}）` : a)); return l.length ? `Gradle で ${l.join('、')} をする` : null; } });
  add('gcc cc', { cat: 'dev', noman: true, style: 'long', glued: ['-l', '-I', '-L', '-D', '-W', '-std='], sum: 'C 言語のソースをコンパイルする', args: 'ソース:path+', opts: '* -o =ファイル:path | できたものの名前を {v} にする\n* -c | つなげずに、部品のファイル（.o）だけを作る\n* -g | デバッグ用の情報を付ける\n* -Wall | 気を付けたほうがよい所を多く知らせる\n* -O2 | 速く動くようにする\n* -l =名前 | ライブラリ {v} を使う\n-I =場所:path | 読み込むファイルを {v} からも探す\n-L =場所:path | ライブラリを {v} からも探す\n-D =名前 | マクロ {v} を決める\n-Wextra | さらに多く知らせる\n-Werror | 注意もエラーとして扱う\n-O0 | 速くするための変換をしない\n-O3 | もっと速く動くようにする\n-shared | 共有ライブラリを作る\n-fPIC | 共有ライブラリに入れられる形にする\n-std= =版 | 言語の版を {v} とする\n--version | 版を表示する' });
  add('python3 python', { cat: 'dev', noman: true, style: 'posix', sum: 'Python のプログラムを動かす', args: (x) => (x.has('-c', '-m') ? '渡す引数*' : 'スクリプト:path? 渡す引数*'), opts: '* -c =コード:code | {v} を動かして終わる\n* -m =モジュール | モジュール {v} をプログラムとして動かす\n* -V --version | 版を表示する\n-u | 出力をためずに、すぐに出す\n-i | 終わったあとに、入力を待つ\n-B | 変換したファイル（.pyc）を残さない\n-O | 確かめるための文（assert）を外す\n-v | 読み込んだモジュールを表示する', say: (x) => {
    if (x.has('-V')) return 'Python の版を表示する';
    const rest = (n) => (x.args.length > n ? `（引数は ${x.words(x.args.slice(n))}）` : '');
    if (x.has('-m')) return ({ 'http.server': `今いるディレクトリの中身を見せる、簡単な Web サーバーを動かす${x.args.length ? `（ポート ${x.arg(0)}）` : '（ポート 8000）'}`, venv: `Python の、ほかと分けた環境を ${x.arg(0) || ''} に作る`, 'json.tool': '受け取った JSON を読みやすく整えて表示する' })[x.raw('-m')] || `Python のモジュール ${x.val('-m')} を動かす${rest(0)}`;
    if (x.has('-c')) return `Python で ${x.val('-c')} を動かす`;
    return x.args.length ? `Python のプログラム ${x.arg(0)} を動かす${rest(1)}` : null;
  } });
  add('perl', { cat: 'dev', noman: true, sum: 'Perl のプログラムを動かす', args: (x) => (x.has('-e', '-E') ? 'ファイル:path*' : 'スクリプト:path? 渡す引数*'), shortOptional: ['-i'], opts: '* -e =コード:code | {v} を動かす\n* -n | 入力を 1 行ずつ読んで、コードを繰り返す\n* -p | -n と同じく繰り返し、行を表示する\n* -i [=末尾] | ファイルを直接書き換える（.bak のように書くと、元のファイルを残す）\n* -E =コード:code | 新しい機能も使って {v} を動かす\n-l | 行の終わりの改行を自動で扱う\n-a | 行を空白で分けて、@F に入れる\n-w | 注意を表示する\n-c | 動かさずに、書き方の誤りだけを調べる\n-v | 版を表示する', say: (x) => {
    const code = x.has('-e') ? x.val('-e') : x.has('-E') ? x.val('-E') : '';
    if (x.has('-v')) return 'Perl の版を表示する';
    if (!code) return x.args.length ? `Perl のプログラム ${x.arg(0)} を${x.has('-c') ? '動かさずに、書き方の誤りだけを調べる' : '動かす'}` : null;
    const src = x.args.length ? x.join(x.args) : '受け取ったもの';
    return x.has('-p', '-n') ? `${src} の行ごとに Perl の ${code} を動かして${x.has('-i') ? '、ファイルを直接書き換える' : x.has('-p') ? '、結果を表示する' : ''}`.replace(/して$/, 'す') : `Perl で ${code} を動かす`;
  } });
  add('php', { cat: 'dev', noman: true, style: 'posix', sum: 'PHP のプログラムを動かす', args: 'スクリプト:path? 渡す引数*', opts: '* -r =コード:code | {v} を動かす\n* -l | 動かさずに、書き方の誤りだけを調べる\n* -v --version | 版を表示する\n* -i | PHP の設定をすべて表示する\n* -m | 入っている機能の一覧を表示する\n-S =場所 | 確認用の Web サーバーを {v} で動かす\n-t =場所:path | -S のとき、公開する場所を {v} にする\n-d =名前=値 | 設定 {v} を一時的に変える\n--ini | 読んでいる設定ファイルの場所を表示する' });
  add('yarn', { cat: 'dev', noman: true, sum: 'Node.js のパッケージを管理する（npm と同じ役目）', args: 'スクリプト? 引数*', opts: '-v --version | 版を表示する', say: (x) => ({ add: `パッケージ ${x.join(x.args.slice(1))} を入れる`, remove: `パッケージ ${x.join(x.args.slice(1))} を消す`, install: 'package.json に書いてあるパッケージをすべて入れる', run: `package.json のスクリプト ${x.arg(1)} を動かす` })[x.rawArg(0) || 'install'] || `package.json のスクリプト ${x.arg(0)} を動かす`, opts: '* -D --dev | 開発のときだけ使うものとして入れる\n--frozen-lockfile | yarn.lock を変えずに入れる\n-v --version | 版を表示する' });
  add('ldd', { cat: 'dev', sum: 'プログラムが使う共有ライブラリの一覧と場所を表示する', args: 'プログラム:path+', opts: '-v --verbose | 詳しい情報を表示する\n-r --function-relocs | 足りないものがないかも調べる\n-u --unused | 使っていないものを表示する' });

  // ---------- Web サーバー ----------

  add('nginx', { cat: 'service', sum: 'Web サーバー nginx を動かす。または、操作する', args: '', opts: '* -t | 設定ファイルに誤りがないかを調べる（動かさない）\n* -T | 設定を調べて、すべて表示する\n* -s =操作{reload:止めずに設定を読み直す;stop:すぐに止める;quit:今の要求を終えてから止める;reopen:ログのファイルを開き直す} | 動いている nginx に命令を送る（{v}）\n* -c =ファイル:path | 設定ファイルとして {v} を使う\n* -v | 版を表示する\n-V | 版と、作ったときの設定を表示する\n-q | -t のとき、誤りだけを表示する\n-g =設定 | 設定 {v} を加える\n-p =場所:path | 元になる場所を {v} にする', say: (x) => (x.has('-t', '-T') ? `nginx の設定ファイルに誤りがないかを調べる${x.has('-T') ? '。設定もすべて表示する' : ''}` : x.has('-v', '-V') ? 'nginx の版を表示する' : x.has('-s') ? ({ reload: '動いている nginx に、止めずに設定を読み直させる', stop: 'nginx をすぐに止める', quit: 'nginx を今の要求を終えてから止める', reopen: 'nginx に、ログのファイルを開き直させる' })[x.raw('-s')] || null : 'nginx を動かす') });
  const HTTPD = { start: '動かす', stop: '止める', restart: '止めてから動かし直す', graceful: '今の要求を終えてから、設定を読み直す', 'graceful-stop': '今の要求を終えてから止める', configtest: '設定ファイルに誤りがないかを調べる', status: '状態を表示する', fullstatus: '詳しい状態を表示する' };
  add('apachectl apache2ctl httpd', { cat: 'service', noman: true, sum: 'Web サーバー Apache を操作する', args: '操作?', opts: '* -t | 設定ファイルに誤りがないかを調べる\n* -S | サイト（バーチャルホスト）の設定の一覧を表示する\n* -M | 読み込んでいるモジュールの一覧を表示する\n* -v | 版を表示する\n-V | 版と、作ったときの設定を表示する\n-k =操作 | 動いている Apache に {v} の命令を送る\n-f =ファイル:path | 設定ファイルとして {v} を使う', say: (x) => { const op = x.rawArg(0) || x.raw('-k'); return HTTPD[op] ? `Apache ${/^(?:configtest|status|fullstatus)$/.test(op) ? 'の' : 'を'}${HTTPD[op]}` : x.has('-t') ? 'Apache の設定ファイルに誤りがないかを調べる' : null; } });
})(typeof window !== 'undefined' ? window : globalThis);
