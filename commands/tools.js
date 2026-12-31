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
      -ea -enableassertions | アサーション（assert の文）を有効にする
      --enable-preview | プレビュー中の機能を使えるようにする
      --add-opens =モジュール/パッケージ=相手 | {v} の形式で、パッケージの中身へのリフレクションを許す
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
  add('jps', { cat: 'dev', sum: '動いている Java のプログラムの一覧をプロセスの番号と一緒に表示する', given: ['{1} で動いている Java のプログラムの一覧を、プロセスの番号と一緒に表示する'], args: 'ホスト?', opts: '* -l | クラスのパッケージも含めた名前か、JAR の場所を表示する\n* -v | Java に渡したオプションも表示する\n* -m | プログラムに渡した引数も表示する\n-q | 番号だけを表示する\n-V | 設定のファイルから渡したオプションも表示する' });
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
  add('jinfo', { cat: 'dev', style: 'long', sum: '動いている Java の設定を表示する。または、変える', args: PID, say: (x) => { const f = x.raw('-flag'); const p = x.args.length ? `動いている Java（プロセス ${x.arg(0)}）の` : '動いている Java の'; return !f ? (x.has('-flags') ? `${p}設定をすべて表示する` : x.has('-sysprops') ? `${p}システムプロパティをすべて表示する` : `${p}設定とシステムプロパティを表示する`) : /^\+/.test(f) ? `${p}設定 ${x.val('-flag')} を入れる` : /^-/.test(f) ? `${p}設定 ${x.val('-flag')} を切る` : /=/.test(f) ? `${p}設定を ${x.val('-flag')} に変える` : `${p}設定 ${x.val('-flag')} の値を表示する`; }, opts: '* -flag =設定 | 設定 {v} を扱う（名前だけなら値を表示する。名前=値、+名前、-名前 と書くと変える）\n* -flags | Java の設定をすべて表示する\n* -sysprops | システムプロパティをすべて表示する' });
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
      * -pl --projects =モジュール | モジュール {v} だけに絞る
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
  const NPM_COMMON = '--ignore-scripts | パッケージに書いてあるスクリプトを動かさない\n--dry-run | 変えずに、することだけを表示する\n-w --workspace =名前 | ワークスペース {v} に対して行う';
  // npm 10 の設定の一覧（@npmcli/config）から。= は、値を取る種類のもの
  const NPM_ALL = ' --access= --all --allow-same-version --also= --audit --audit-level= --auth-type= --before= --bin-links --browser? --ca= --cache= --cache-max= --cache-min= --cafile= --call= --cert= --cidr= --color? --commit-hooks --cpu= --depth= --description --dev --diff= --diff-ignore-all-space --diff-name-only --diff-no-prefix --diff-dst-prefix= --diff-src-prefix= --diff-text --diff-unified= --dry-run --editor= --engine-strict --expect-result-count= --expect-results --fetch-retries= --fetch-retry-factor= --fetch-retry-maxtimeout= --fetch-retry-mintimeout= --fetch-timeout= --force --foreground-scripts --format-package-lock --fund --git= --git-tag-version --global --globalconfig= --global-style --heading= --https-proxy= --if-present --ignore-scripts --include= --include-staged --include-workspace-root --init-author-email= --init-author-name= --init-author-url= --init-license= --init-module= --init-version= --install-links --install-strategy= --json --key= --legacy-bundling --legacy-peer-deps --libc= --link --local-address= --location= --lockfile-version= --loglevel= --logs-dir= --logs-max= --long --maxsockets= --message= --node-options= --noproxy= --offline --omit= --omit-lockfile-registry-resolved --only= --optional --os= --otp= --package= --package-lock --package-lock-only --pack-destination= --parseable --prefer-dedupe --prefer-offline --prefer-online --prefix= --preid= --production --progress --provenance --provenance-file= --proxy= --read-only --rebuild-bundle --registry= --replace-registry-host= --save --save-bundle --save-dev --save-exact --save-optional --save-peer --save-prefix= --save-prod --sbom-format= --sbom-type= --scope= --script-shell= --searchexclude= --searchlimit= --searchopts= --searchstaleness= --shell= --shrinkwrap --sign-git-commit --sign-git-tag --strict-peer-deps --strict-ssl --tag= --tag-version-prefix= --timing --umask= --unicode --update-notifier --usage --user-agent= --userconfig= --version --versions --viewer= --which= --workspace= --workspaces --workspaces-update --yes -L= -a -c= -d -f -l -m= -n -p -q -y -B -O -P -S -H -h ';
  // npm 10 の操作の一覧（lib/utils/cmd-list.js）。> の後ろは、別名の元の操作
  const NPM_CMDS = 'access adduser audit bugs cache ci completion config dedupe deprecate diff dist-tag docs doctor edit exec explain explore find-dupes fund get help help-search hook init install install-ci-test install-test link ll login logout ls org outdated owner pack ping pkg prefix profile prune publish query rebuild repo restart root run-script sbom search set shrinkwrap star stars start stop team test token uninstall unpublish unstar update version view whoami author>owner home>docs issues>bugs info>view show>view find>search add>install unlink>uninstall remove>uninstall rm>uninstall r>uninstall un>uninstall rb>rebuild list>ls ln>link create>init i>install it>install-test cit>install-ci-test up>update c>config s>search se>search tst>test t>test ddp>dedupe v>view run>run-script clean-install>ci clean-install-test>install-ci-test x>exec why>explain la>ll verison>version ic>ci innit>init in>install ins>install inst>install insta>install instal>install isnt>install isnta>install isntal>install isntall>install install-clean>ci isntall-clean>ci hlep>help dist-tags>dist-tag upgrade>update udpate>update rum>run-script sit>install-ci-test urn>run-script ogr>org add-user>adduser';
  add('npm', {
    cat: 'dev',
    early: 'any',
    cmds: NPM_CMDS,
    helpAs: /^(?:-[hH?]|--usage)$/,
    noman: true,
    globalAnywhere: true,
    globals: NPM_ALL,
    sum: 'Node.js のパッケージを入れたり、package.json に書いたコマンドを動かしたりする',
    args: '',
    opts: '-v --version | 版を表示する\n-C --prefix =場所:path | {v} にあるパッケージを対象にする\n--registry =URL:url | パッケージの置き場所として {v} を使う\n--userconfig =ファイル:path | 自分用の設定ファイルとして {v} を使う\n--cache =場所:path | 取ってきたものを {v} にためておく\n--loglevel =段階 | 出力の細かさを {v} にする\n-s --silent | npm からの知らせを表示しない',
    subs: {
      'install i add': { sum: 'パッケージを入れる（名前を書かないと、package.json に書いてあるものをすべて入れる）', args: 'パッケージ*', opts: `${NPM_SAVE}--omit =種類{dev:開発のときだけ使うもの;optional:なくてもよいもの;peer:一緒に使うもの} | {v}を入れない\n--legacy-peer-deps | 版の組み合わせが合わなくても止まらない\n-f --force | 問題があっても進める\n${NPM_COMMON}`, say: (x) => (x.args.length ? `パッケージ ${x.join(x.args)} を${x.has('-g') ? 'マシン全体に' : x.has('-D') ? '、開発のときだけ使うものとして' : ''}入れる` : x.has('-g') ? '今いるディレクトリのパッケージを、マシン全体に入れる' : 'package.json に書いてあるパッケージをすべて入れる') },
      ci: { sum: 'package-lock.json に書いてあるとおりの版で、パッケージをすべて入れ直す', args: '', opts: `* --omit =種類{dev:開発のときだけ使うもの;optional:なくてもよいもの;peer:一緒に使うもの} | {v}を入れない\n${NPM_COMMON}` },
      'uninstall remove rm un': { sum: 'パッケージを消す', args: 'パッケージ+', opts: `* -g --global | マシン全体に入れたものを消す\n${NPM_COMMON}` },
      'update up upgrade': { sum: 'パッケージを package.json の範囲でいちばん新しい版にする', args: 'パッケージ*', opts: `* -g --global | マシン全体に入れたものに対して行う\n${NPM_COMMON}` },
      'run run-script': { sum: 'package.json に書いてあるスクリプトを動かす', args: 'スクリプト? 渡す引数*', opts: '--if-present | スクリプトがなくてもエラーにしない\n-w --workspace =名前 | ワークスペース {v} に対して行う', say: (x) => (x.args.length ? `package.json のスクリプト ${x.arg(0)} を動かす${x.args.length > 1 ? `（引数は ${x.words(x.args.slice(1))}）` : ''}` : 'package.json に書いてあるスクリプトの一覧を表示する') },
      start: { sum: 'package.json の start のスクリプトを動かす', given: ['package.json の start のスクリプトを、引数 {*} を渡して動かす'], args: '渡す引数*' },
      'test t': { sum: 'package.json の test のスクリプトを動かす', given: ['package.json の test のスクリプトを、引数 {*} を渡して動かす'], args: '渡す引数*' },
      'list ls': { sum: '入っているパッケージの一覧を表示する', given: ['入っているパッケージのうち、{*} の版と、何が使っているかを表示する'], args: 'パッケージ*', opts: '* -g --global | マシン全体に入れたものを表示する\n* --depth =深さ:num | {v} 段の深さまで表示する\n-a --all | 中で使われているものもすべて表示する\n--json | JSON で表示する' },
      outdated: { sum: '新しい版が出ているパッケージを表示する', given: ['{*} に、新しい版が出ているかを表示する'], args: 'パッケージ*', opts: '-g --global | マシン全体に入れたものを調べる\n--json | JSON で表示する' },
      audit: { sum: '入っているパッケージに、既知の脆弱性がないかを調べる', args: '操作?', opts: '--fix | 直せるものを直す\n--json | JSON で表示する\n--omit =種類{dev:開発のときだけ使うもの;optional:なくてもよいもの;peer:一緒に使うもの} | {v}を調べない\n--production | 開発のときだけ使うものを調べない\n--audit-level =重さ{low:低い;moderate:中くらい;high:高い;critical:とても高い} | 重さが「{v}」以上のものが見つかったときだけ、失敗にする\n-f --force | 大きく版が変わるものも直す（fix のとき）', say: (x) => (x.rawArg(0) === 'fix' ? '既知の脆弱性のあるパッケージを、直した版に替える' : null) },
      'init create': { sum: 'package.json を作る', given: ['ひな形 {1} を使って、新しいプロジェクトを作る'], args: 'ひな形*', opts: '* -y --yes | 質問せずに、既定の内容で作る' },
      'exec x': { sum: 'パッケージのコマンドを動かす（なければ取ってくる）', args: 'コマンド 渡す引数*', opts: '-y --yes | 確認せずに取ってくる\n-c --call =コマンド:script | {v} をコマンドとして動かす\n--package =パッケージ | パッケージ {v} を使えるようにして動かす', say: (x) => (x.args.length ? `パッケージのコマンド ${x.arg(0)} を動かす（なければ取ってくる）` : null) },
      'link ln': { sum: '手元で作っているパッケージを、ほかから使えるようにつなげる', given: ['手元のパッケージ {*} を、今のプロジェクトで使えるようにつなげる'], args: 'パッケージ*', opts: '' },
      publish: { sum: '今いるディレクトリのパッケージを、誰でも使えるように公開する', given: ['{1} のパッケージを公開する'], args: '場所:path?', opts: '* --access =範囲{public:誰でも;restricted:許した人だけ} | 使える人を {v}にする\n* --dry-run | 実際には公開せず、試すだけにする\n* --tag =名前 | {v} という目印を付ける\n--otp =番号 | 2 段階の確認の番号を {v} にする' },
      unpublish: { sum: '公開したパッケージを取り下げる', given: ['公開したパッケージ {1} を取り下げる'], args: 'パッケージ?', opts: '-f --force | 確認せずに、すべての版を取り下げる\n--dry-run | 実際には取り下げず、試すだけにする' },
      pack: { sum: '公開するときと同じ形のファイル（.tgz）にまとめる', given: ['{*} を、公開するときと同じ形のファイル（.tgz）にまとめる'], args: '場所:path*', opts: '--dry-run | 実際には作らず、入るものを表示する\n--pack-destination =場所:path | {v} に作る' },
      version: { sum: 'package.json の版を上げて、コミットとタグを作る', args: '上げ方?', opts: '--no-git-tag-version | コミットとタグを作らない\n-m --message =文 | コミットの説明を {v} にする', say: (x) => (x.args.length ? ({ patch: 'package.json の版の、3 つ目の数を 1 つ上げる', minor: 'package.json の版の、2 つ目の数を 1 つ上げる', major: 'package.json の版の、1 つ目の数を 1 つ上げる' })[x.rawArg(0)] || `package.json の版を ${x.arg(0)} にする` : 'Node.js や npm などの版を表示する') },
      'config c': { sum: 'npm の設定を表示する。または、変える', args: '操作? 名前や値*', opts: '-g --global | マシン全体の設定に対して行う\n-l --long | 既定の値もすべて表示する\n--location =範囲 | {v} の設定に対して行う', say: (x) => ({ set: `npm の設定 ${x.arg(1)} を ${x.arg(2)} にする`.replace(/ を +にする$/, ' を変える'), get: x.args.length > 1 ? `npm の設定 ${x.arg(1)} の値を表示する` : 'npm の設定を表示する', list: 'npm の設定の一覧を表示する', ls: 'npm の設定の一覧を表示する', delete: `npm の設定 ${x.join(x.args.slice(1))} を消す`, edit: 'npm の設定ファイルをエディターで開く' }[x.rawArg(0)] || null) },
      cache: { sum: 'npm のキャッシュ（取ってきて残しているファイル）を、確かめたり、消したりする', args: '操作 対象*', opts: '-f --force | 本当に消す', say: (x) => ({ clean: 'npm が取ってきて残しているファイルをすべて消す', verify: 'npm が残しているファイルが壊れていないかを調べて、不要なものを消す', add: `パッケージ ${x.join(x.args.slice(1))} を取ってきて残しておく`, ls: 'npm が残しているファイルの一覧を表示する' }[x.rawArg(0)] || null) },
      prune: { sum: 'package.json に書いていないパッケージを消す', given: ['{*} が package.json に書いていなければ消す'], args: 'パッケージ*', opts: '--omit =種類{dev:開発のときだけ使うもの} | {v}も消す\n--production | 開発のときだけ使うものも消す（古い書き方）\n--dry-run | 実際には消さず、試すだけにする' },
      'dedupe ddp': { sum: '重なって入っているパッケージをまとめる', args: '', opts: '--dry-run | 実際には変えず、試すだけにする' },
      'rebuild rb': { sum: '入っているパッケージの、ビルドが必要な部分を作り直す', given: ['{*} の、ビルドが必要な部分を作り直す'], args: 'パッケージ*', opts: '' },
      search: { sum: '公開されているパッケージを探す', given: ['公開されているパッケージから {*} を探す'], args: '言葉+', opts: '--json | JSON で表示する' },
      'explain why': { sum: 'パッケージが、どうして入っているのかを表示する', given: ['パッケージ {*} が、どうして入っているのかを表示する'], args: 'パッケージ+', opts: '--json | JSON で表示する' },
      root: { sum: 'パッケージが入る場所（node_modules）を表示する', args: '', opts: '* -g --global | マシン全体に入れたときの場所を表示する' },
      prefix: { sum: 'package.json のあるディレクトリを表示する', args: '', opts: '* -g --global | マシン全体に入れるときの場所を表示する' },
      'login adduser': { sum: 'npm の公開先にログインする', args: '', opts: '--registry =URL:url | {v} にログインする' },
      logout: { sum: 'npm の公開先からログアウトする', args: '', opts: '--registry =URL:url | {v} からログアウトする' },
      whoami: { sum: 'ログインしている npm のユーザー名を表示する', args: '', opts: '' },
      fund: { sum: '入っているパッケージの、寄付の受け付け先を表示する', given: ['パッケージ {1} を、お金で応援できる先を表示する'], args: 'パッケージ*', opts: '' },
      doctor: { sum: 'npm が正しく使える状態かを調べる', args: '', opts: '' },
      ping: { sum: 'npm の公開先につながるかを調べる', args: '', opts: '' },
      stop: { sum: 'package.json の stop のスクリプトを動かす', given: ['package.json の stop のスクリプトを、引数 {*} を渡して動かす'], args: '渡す引数*' },
      restart: { sum: 'package.json の stop、restart、start のスクリプトを順に動かす', given: ['package.json の stop、restart、start のスクリプトを、引数 {*} を渡して順に動かす'], args: '渡す引数*' },
      help: { sum: 'npm の使い方を表示する', given: ['npm の {1} の使い方を表示する'], args: 'サブコマンド?', opts: '' },
      'view info show': { sum: '公開されているパッケージの情報を表示する', say: (x) => (x.args.length > 1 ? `公開されているパッケージ ${x.arg(0)} の ${x.join(x.args.slice(1))} を表示する` : null), given: ['公開されているパッケージ {1} の情報を表示する'], args: 'パッケージ 項目*', opts: '--json | JSON で表示する' },
    },
  });
  add('npx', { cat: 'dev', noman: true, style: 'posix', sum: 'Node.js のパッケージのコマンドを動かす（入っていなければ、取ってきて動かす）', args: 'コマンド 渡す引数*', opts: '* -y --yes | 確認せずに取ってくる\n--no | 入っていなければ、取ってこずにやめる\n-p --package =パッケージ | パッケージ {v} を使う\n-c --call =コマンド:script | {v} をシェルで動かす', say: (x) => (x.args.length ? `Node.js のパッケージのコマンド ${x.words(x.args)} を動かす（入っていなければ、取ってきて動かす）` : null) });
  add('node nodejs', { cat: 'dev', noman: true, style: 'posix', sum: 'Node.js で JavaScript を動かす', args: (x) => (x.has('-e', '-p') ? '渡す引数*' : 'スクリプト:path? 渡す引数*'), opts: '* -e --eval =コード:code | {v} を動かす\n* -p --print =コード:code | {v} を動かして、結果を表示する\n* -v --version | 版を表示する\n-c --check | 動かさずに、書き方の誤りだけを調べる\n-r --require =モジュール | はじめにモジュール {v} を読み込む\n--watch | ファイルが変わるたびに動かし直す\n--inspect | デバッガーをつなげるようにする\n--test | テストを動かす\n--max-old-space-size =大きさ:num | 使えるメモリの上限を {v} メガバイトにする', say: (x) => (x.has('-v') ? 'Node.js の版を表示する' : x.has('-e', '-p') ? `Node.js で ${x.has('-p') ? x.val('-p') : x.val('-e')} を動かす${x.has('-p') ? '。結果も表示する' : ''}` : x.has('-c') ? `${x.arg(0)} の書き方に誤りがないかを動かさずに調べる` : x.args.length ? `Node.js で ${x.arg(0)} を動かす${x.args.length > 1 ? `（引数は ${x.words(x.args.slice(1))}）` : ''}` : x.stdin ? `${x.input}受け取った JavaScript のプログラムを、Node.js で動かす` : null) });

  // ---------- Subversion ----------

  const REV = '* -r --revision =リビジョン | リビジョン {v} に対して行う（始め:終わり、HEAD、{日時} も書ける）';
  const DEPTH = '--depth =深さ{empty:指定したものだけ;files:すぐ下のファイルまで;immediates:すぐ下まで;infinity:いちばん下まで} | 対象を{v}にする';
  const ED = '--editor-cmd =コマンド:prog | エディターとして {v} を使う', DIFF = '--diff-cmd =コマンド:prog | 違いを {v} で表示する', DIFF3 = '--diff3-cmd =コマンド:prog | 違いを {v} でまとめる';
  const MSG = `* -m --message =説明 | 説明を {v} にする\n-F --file =ファイル:path | 説明を {v} から読む\n${ED}`;
  add('svn', {
    cat: 'dev',
    early: 'any',
    helpAs: /^-[h?]$/,
    noman: true,
    globalAnywhere: true,
    sum: 'Subversion（SVN）で、ファイルの変更を記録し、サーバーとやり取りする',
    args: '',
    opts: '--username =ユーザー | ユーザー {v} としてつなぐ\n--password =パスワード | パスワード {v} でつなぐ\n--non-interactive | 対話しない\n--no-auth-cache | ユーザーとパスワードを保存しない\n--password-from-stdin | パスワードを標準入力から読む\n--force-interactive | 端末につながっていなくても、対話する\n--trust-server-cert | 確かめられない証明書でも、つなぐ（偽のサーバーでも気づけない）\n--trust-server-cert-failures =種類 | 証明書の問題のうち、{v} は見逃してつなぐ\n--config-dir =場所:path | 自分用の設定を {v} から読む\n--config-option =設定 | 設定を {v} のように一時的に変える\n--version | 版を表示する',
    subs: {
      log: { sum: '変更の履歴を表示する', args: 'ファイルかURL:path*', opts: `${REV}\n${DIFF}\n* -l --limit =件数:num | {v} 件まで調べる\n* -v --verbose | 変わったファイルの一覧も表示する\n* --diff | 変更の中身も表示する\n* --search =文字:pattern | 変更した人、日時、説明が {v} に合うものだけを表示する\n-c --change =リビジョン | リビジョン {v} の変更だけを表示する\n-q --quiet | 説明を表示しない\n--stop-on-copy | コピー（ブランチを作った所）より前にさかのぼらない\n-g --use-merge-history | マージした変更の履歴も表示する\n--xml | XML で表示する`, say: (x) => `${x.args.length ? `${x.join(x.args)} の` : ''}変更の履歴を${x.has('-c') ? `、リビジョン ${x.val('-c')} だけ` : x.has('-r') ? `、${x.val('-r')} のリビジョンについて` : ''}${x.has('-l') ? `、新しい順に ${x.val('-l')} 件まで` : ''}${x.has('--diff') ? '、変更の中身も付けて' : x.has('-v') ? '、変わったファイルの一覧も付けて' : ''}表示する` },
      'diff di': { sum: '変更の中身を表示する', args: 'ファイルかURL:path*', opts: `${REV}\n${DIFF}\n* -c --change =リビジョン | リビジョン {v} の変更を表示する\n* --summarize | 変わったファイルの一覧だけを表示する\n--old =場所:path | 古いほうを {v} にする\n--new =場所:path | 新しいほうを {v} にする\n-x --extensions =設定 | 比べ方の設定 {v} を使う（-w で空白の違いを無視する）\n--git | Git 形式で表示する`, say: (x) => `${x.args.length ? `${x.join(x.args)} の` : ''}${x.has('-c') ? `リビジョン ${x.val('-c')} での` : x.has('-r') ? `${x.val('-r')} のリビジョンの間での` : 'まだ送っていない'}${x.has('--summarize') ? '変更があるファイルの一覧' : '変更の中身'}を表示する` },
      'blame praise annotate ann': { sum: '行ごとに、最後に変えたリビジョンと人を表示する', given: ['{*} の行ごとに、最後に変えたリビジョンと人を表示する'], args: 'ファイル:path+', opts: `${REV}\n* -v --verbose | 日時も表示する\n-g --use-merge-history | マージした元の変更までたどる\n--force | テキストでないファイルも扱う` },
      info: { sum: '作業している場所の URL や、リビジョンの番号を表示する', given: ['{*} の URL や、リビジョンの番号を表示する'], args: '対象:path*', opts: `${REV}\n--show-item =項目 | 項目 {v} だけを表示する（revision、url など）\n-R --recursive | 中のものもすべて表示する\n--xml | XML で表示する` },
      'status stat st': { sum: '変更したファイルの一覧を表示する', given: ['{*} の中で、変更したファイルの一覧を表示する'], args: '対象:path*', opts: '* -u --show-updates | サーバー側の新しい変更があるかも調べる\n* -q --quiet | 管理していないファイルを表示しない\n-v --verbose | 変更していないものも詳しく表示する\n--no-ignore | 無視しているファイルも表示する' },
      'update up': { sum: 'サーバーの変更を手元に取り込む', args: '対象:path*', opts: `${REV}\n${DIFF3}\n--accept =方法 | ぶつかったときの直し方を {v} にする\n--set-depth =深さ | 手元に置く深さを {v} に変える\n--force | 管理していないファイルがあっても進める\n-q --quiet | 途中の知らせを表示しない`, say: (x) => (x.has('-r') ? `手元のファイルをリビジョン ${x.val('-r')} の状態にする` : null) },
      'checkout co': { sum: 'サーバーから、手元に一式を取ってくる', given: ['{1} から、手元に一式を取ってくる', '{1} から、手元の {2} に一式を取ってくる'], args: 'URL:url 場所:path?', opts: `${REV}\n${DEPTH}\n--force | 同じ名前のファイルがあっても進める\n-q --quiet | 途中の知らせを表示しない` },
      'commit ci': { sum: '手元の変更をサーバーに送って記録する', given: ['{*} の変更をサーバーに送って記録する'], args: '対象:path*', opts: `${MSG}\n--no-unlock | ロックを外さない\n-q --quiet | 途中の知らせを表示しない` },
      add: { sum: 'ファイルを管理の対象に加える（次の commit で送られる）', args: 'ファイル:path+', opts: `* --force | もう加えてあるものは飛ばして進める\n--no-ignore | 無視しているファイルも加える\n--parents | 途中のディレクトリも加える\n${DEPTH}` },
      'delete del remove rm': { sum: 'ファイルを消して、管理の対象からも外す', given: ['{*} を消して、管理の対象からも外す'], args: 'ファイルかURL:path+', opts: `* --keep-local | 手元のファイルは残す\n${MSG}\n--force | 変更があっても消す` },
      revert: { sum: '手元の変更を捨てて、取ってきたときの状態に戻す', given: ['{*} の変更を捨てて、取ってきたときの状態に戻す'], args: '対象:path+', opts: '* -R --recursive | 中のものもすべて戻す\n--remove-added | 加えたファイルも消す' },
      cat: { sum: 'サーバーにあるファイルの中身を表示する', given: ['サーバーにある {*} の中身を表示する'], args: 'ファイルかURL:path+', opts: REV },
      'list ls': { sum: 'サーバーにあるファイルの一覧を表示する', given: ['サーバーの {*} にあるファイルの一覧を表示する'], args: 'URL:path*', opts: `${REV}\n* -v --verbose | 大きさや、最後に変えた人も表示する\n* -R --recursive | 中のものもすべて表示する` },
      'switch sw': { sum: '手元の作業を別のブランチの URL に切り替える', given: ['手元の作業を {1} に切り替える'], args: 'URL:url 場所:path?', opts: `${REV}\n${DIFF3}\n--ignore-ancestry | 元が同じでなくても切り替える` },
      merge: { sum: '別のブランチの変更を手元に取り込む', given: ['{*} の変更を手元に取り込む'], args: '元:path* ', opts: `${REV}\n${DIFF3}\n* -c --change =リビジョン | リビジョン {v} の変更だけを取り込む\n* --dry-run | 取り込まずに、試すだけにする\n--accept =方法 | ぶつかったときの直し方を {v} にする\n--record-only | 取り込んだという記録だけを付ける` },
      resolve: { sum: 'ぶつかった所を直したことにする', given: ['{*} の、ぶつかった所を直したことにする'], args: '対象:path*', opts: '* --accept =方法{working:今の手元の内容;mine-full:自分の内容;theirs-full:相手の内容;base:変える前の内容} | {v}を採る\n-R --recursive | 中のものも、すべて含める' },
      'copy cp': { sum: 'コピーする（ブランチやタグを作るときにも使う）', args: 'コピー元:path+ コピー先:path', opts: `${REV}\n${MSG}\n--parents | 途中のディレクトリも作る`, say: (x) => (x.args.length === 2 ? `${x.arg(0)} を ${x.arg(1)} へコピーする` : null) },
      'move mv rename ren': { sum: '移動する。名前も変えられる', args: '移動元:path+ 移動先:path', opts: MSG, say: (x) => (x.args.length === 2 ? `${x.arg(0)} を ${x.arg(1)} へ移動する` : null) },
      export: { sum: '管理用の情報を付けずに、一式を書き出す', given: ['{1} の一式を、管理用の情報を付けずに書き出す', '{1} の一式を、管理用の情報を付けずに {2} へ書き出す'], args: '元:path 場所:path?', opts: `${REV}\n--force | 同じ名前のファイルを上書きする` },
      cleanup: { sum: '途中で止まった操作の後始末をして、ロックを外す', given: ['{*} で途中で止まった操作の後始末をして、ロックを外す'], args: '場所:path*', opts: '--remove-unversioned | 管理していないファイルを消す\n--remove-ignored | 無視しているファイルを消す' },
    },
  });

  // ---------- Kubernetes ----------

  const K_ALL = '* -A --all-namespaces | すべての名前空間に対して行う';
  const K_LABEL = '* -l --selector =ラベル | ラベルが {v} のものだけに絞る';
  const K_FILE = '* -f --filename =ファイル:path | {v} に書いてあるものに対して行う';
  const K_OUT = '* -o --output =形式{wide:項目を増やした表;yaml:YAML;json:JSON;name:名前だけ} | {v}で表示する';
  // kubectl の label と annotate。名前=値 で付けて、名前- で外す
  const K_MARK = (/** @type {string} */ what) => (/** @type {any} */ x) => {
    const at = x.args.findIndex((_, k) => k > 0 && /=|-$/.test(x.rawArg(k)));
    if (at < 0) return null;
    const marks = x.args.slice(at);
    const add = marks.filter((_, k) => /=/.test(x.rawArg(at + k)));
    const drop = marks.filter((_, k) => !/=/.test(x.rawArg(at + k)));
    const part = { ...x, args: x.args.slice(0, at) };
    const to = `${kWho(part)} `;
    return `${add.length ? `${to}に、${what} ${x.join(add)} を付ける` : ''}${add.length && drop.length ? '。' : ''}${drop.length ? `${to}から、${what} ${x.join(drop)} を外す（最後の - は、外す印）` : ''}`;
  };
  const K_DRY = '--dry-run [=方法]{client:手元だけ;server:サーバー} | 変えずに試す（client は手元だけ、server はサーバーで確かめる）';
  // 結果や、試したときの設定を、YAML などで表示できるもの
  const K_TRY = `${K_DRY}\n${K_OUT}`;
  const K_TARGET = '種類 名前*';
  // pod/app-1 か、pod app-1 app-2 の形式で書いた対象
  /** @type {Record<string, string>} */
  const KINDS = { po: 'Pod', pod: 'Pod', svc: 'サービス', service: 'サービス', deploy: 'Deployment', deployment: 'Deployment', ns: '名前空間', namespace: '名前空間', no: 'ノード', node: 'ノード', cm: 'ConfigMap', configmap: 'ConfigMap', secret: 'Secret', ing: 'Ingress', ingress: 'Ingress', sts: 'StatefulSet', statefulset: 'StatefulSet', ds: 'DaemonSet', daemonset: 'DaemonSet', rs: 'ReplicaSet', replicaset: 'ReplicaSet', job: 'ジョブ', cj: 'CronJob', cronjob: 'CronJob', pvc: 'PersistentVolumeClaim', persistentvolumeclaim: 'PersistentVolumeClaim', pv: 'PersistentVolume', persistentvolume: 'PersistentVolume', sa: 'サービスアカウント', serviceaccount: 'サービスアカウント', ev: 'イベント', event: 'イベント', hpa: 'HorizontalPodAutoscaler', crd: 'CustomResourceDefinition' };
  /** @param {string} t */
  const kKind = (t) => KINDS[t.toLowerCase()] || KINDS[t.toLowerCase().replace(/(?:es|s)$/, '')] || KINDS[t.toLowerCase().replace(/s$/, '')] || '';
  // deploy/web の形式の引数を「Deployment web」にする
  /** @param {any} x @param {number} k */
  const kOne = (x, k) => {
    const m = /^([a-z]+)\/([^/]+)$/i.exec(x.rawArg(k) || '');
    return m && kKind(m[1]) ? `${kKind(m[1])} ${x.code(m[2])}` : x.arg(k);
  };
  const kObj = (x) => {
    const raw = x.rawArg(0) || '';
    if (raw === 'all') return `主なもの（${x.code('all')}。Pod やサービスなど）`;
    const slash = x.args.map((/** @type {string} */ _, /** @type {number} */ i) => /^([a-z]+)\/([^/]+)$/i.exec(x.rawArg(i) || ''));
    if (slash.length && slash.every((/** @type {any} */ m) => m && kKind(m[1]))) return slash.map((/** @type {any} */ m) => `${kKind(m[1])} ${x.code(m[2])}`).join('、');
    const kinds = raw.split(',').map(kKind);
    const kind = !/\//.test(raw) && kinds.every(Boolean) ? kinds.join('、') : '';
    return x.args.length > 1 && !/\//.test(raw) ? `${kind || `${x.arg(0)} の`} ${x.join(x.args.slice(1))}` : kind || x.join(x.args);
  };
  // -l、--all、-A、-f で選んだものも入れて、何に対して行うかを言葉にする。何も選んでいないときは空
  /** @param {any} x @param {string} [none] 引数も選び方もないときの言葉 */
  const kWho = (x, none = '') => {
    const at = x.has('-A') ? `すべての名前空間の${x.has('-l') ? '、' : ' '}` : '';
    if (!x.args.length) return x.has('-f') ? `${x.vals('-f').join(' と ')} に書いてあるもの` : x.has('-k') ? `${x.val('-k')}（Kustomize のディレクトリ）に書いてあるもの` : x.has('-l') ? `${at}ラベルが ${x.val('-l')} のもの` : none;
    const pick = x.has('-l') ? `ラベルが ${x.val('-l')} の ` : x.has('--field-selector') ? `項目が ${x.val('--field-selector')} に合う ` : x.has('--all') ? 'すべての ' : '';
    return `${at}${pick}${kObj(x)}`;
  };
  const kTry = (x) => (x.has('--dry-run') && x.raw('--dry-run') !== 'none' ? '（--dry-run なので、試すだけ）' : '');
  add('kubectl', { also: '-n --context',
    cat: 'dev',
    noman: true,
    globalAnywhere: true,
    globals: ' --as-group= --as-uid= --as-user-extra= --cache-dir= --certificate-authority= --client-certificate= --client-key= --disable-compression --kuberc= --log-flush-frequency= --match-server-version --password= --profile= --profile-output= --tls-server-name= --username= --v= --vmodule= --warnings-as-errors -v= ',
    sum: 'Kubernetes（コンテナをまとめて動かす仕組み）の状態を調べたり、設定を変えたりする',
    args: '',
    opts: `
      * -n --namespace =名前空間 | 名前空間 {v} の中で行う
      * --context =名前 | 接続先の設定 {v} を使う
      --kubeconfig =ファイル:path | 設定ファイルとして {v} を使う
      --cluster =名前 | クラスター {v} につなぐ
      --user =名前 | 設定のユーザー {v} を使う
      --as =ユーザー | ユーザー {v} になったつもりで実行する
      -s --server =URL:url | API のサーバー {v} につなぐ
      --request-timeout =時間:duration | 返事を {v} まで待つ
      --token =トークン | トークン {v} でログインする
      --insecure-skip-tls-verify | サーバーの証明書を確かめない（偽のサーバーでも気づけない）
    `,
    subs: {
      get: { sum: 'Pod やサービスなどの一覧を表示する', args: K_TARGET, opts: `${K_OUT}\n${K_ALL}\n${K_LABEL}\n* -w --watch | 変化があるたびに、表示し続ける\n* --sort-by =項目 | 項目 {v} の順に並べる\n--show-labels | ラベルも表示する\n--field-selector =条件 | 項目が {v} に合うものだけを表示する\n--no-headers | 見出しを表示しない\n--ignore-not-found | なくてもエラーにしない\n-L --label-columns =ラベル | ラベル {v} の値も列に出す\n${K_FILE}`, say: (x) => (x.args.length ? `Kubernetes の${x.has('-l') ? `、ラベルが ${x.val('-l')} の` : ''}${x.has('--field-selector') ? `、項目が ${x.val('--field-selector')} に合う` : ''} ${kObj(x)} ${/^(?:jsonpath|go-template|custom-columns)/.test(x.raw('-o') || '') ? `から${x.has('-A') ? '（すべての名前空間）' : ''}、${x.val('-o')} で決めた項目を取り出して` : x.has('-A') ? 'を、すべての名前空間について' : 'を'}${/^(?:jsonpath|go-template|custom-columns)/.test(x.raw('-o') || '') ? '表示する' : x.args.length > 1 || /\//.test(x.rawArg(0) || '') ? `${/^(?:yaml|json)$/.test(x.raw('-o') || '') ? ` ${x.raw('-o').toUpperCase()} で` : ''}表示する` : '一覧で表示する'}${x.has('-w') ? '（変化があるたびに、表示し続ける）' : ''}` : null) },
      describe: { sum: 'Pod などの詳しい状態と、起きたこと（イベント）を表示する', args: K_TARGET, opts: `${K_ALL}\n${K_LABEL}\n${K_FILE}`, say: (x) => (kWho(x) ? `Kubernetes の${x.args.length && !x.has('-l', '-A') ? ' ' : '、'}${kWho(x)} の詳しい状態と、起きたこと（イベント）を表示する` : null) },
      logs: { sum: 'コンテナが出力したログを表示する', args: 'Pod コンテナ?', opts: `* -f --follow | 新しく出たログをそのまま表示し続ける\n* --tail =行数:num | 最後の {v} 行だけを表示する\n* -c --container =コンテナ | コンテナ {v} のログを表示する\n* -p --previous | 1 つ前に動いていたコンテナ（落ちる前など）のログを表示する\n* --since =時間:duration | {v} 前からのログだけを表示する\n--since-time =日時 | {v} よりあとのログだけを表示する\n--timestamps | 日時も表示する\n--all-containers | すべてのコンテナのログを表示する\n--prefix | 行の始まりに Pod とコンテナの名前を付ける\n${K_LABEL}`, say: (x) => {
        const who = x.args.length ? `${/\//.test(x.rawArg(0)) ? kOne(x, 0) : `Pod ${x.arg(0)}`} の` : x.has('-l') ? `ラベルが ${x.val('-l')} の Pod の` : '';
        const box = x.has('-c') || x.args[1] ? `コンテナ ${x.val('-c') || x.arg(1)} の` : '';
        const range = x.has('--since') ? `${x.val('--since')} 前からの` : '';
        return `${who}${box}${x.has('-p') ? '、1 つ前に動いていたときの' : ''}${range}ログを${x.has('--tail') ? `、最後の ${x.val('--tail')} 行${x.has('-f') ? 'から' : 'だけ'}` : ''}表示${x.has('-f') ? 'し続ける' : 'する'}`;
      } },
      exec: { sum: '動いているコンテナの中で、コマンドを実行する', dashNest: true, nestNote: 'コンテナの中で実行する', args: 'Pod', opts: '* -i --stdin | キーボードなどからの入力を、中のコマンドに渡す（-t と一緒に付けて、対話で使う）\n* -t --tty | 端末につないだときと同じ状態にする（プロンプトや色が出る。-i と一緒に付けて、対話で使う）\n* -c --container =コンテナ | コンテナ {v} の中で実行する\n-q --quiet | 案内を表示しない', say: (x) => `Pod ${x.arg(0) || ''} のコンテナの中で、${x.nested ? '次のコマンドを実行する' : 'コマンドを実行する'}` },
      apply: { sum: '設定ファイルのとおりに、作ったり変えたりする', args: '', opts: `${K_FILE}\n* -k --kustomize =場所:path | Kustomize のディレクトリ {v} を使う\n* -R --recursive | -f のディレクトリの中も、すべて含める\n${K_TRY}\n${K_LABEL}\n--prune | 設定ファイルからなくなったものを消す\n--server-side | サーバーの側で変更を計算する\n--force | 変えられないときは、消して作り直す`, say: (x) => (x.has('-f') ? `${x.raw('-f') === '-' ? '受け取った設定の' : `${x.vals('-f').join(' と ')} に書いてある`}とおりに、Kubernetes に作るか、変える${kTry(x)}` : null) },
      create: { sum: '新しいもの（Pod など）を作る', args: '種類? 名前や設定*', opts: `${K_FILE}\n${K_OUT}\n${K_DRY}\n--image =イメージ | イメージ {v} を使う\n--from-literal =名前=値 | {v} を中身にする\n--from-file =ファイル:path | {v} を中身にする\n--from-env-file =ファイル:path | {v} に「名前=値」の形で書いてあるものを中身にする\n--docker-server =URL | イメージの置き場所を {v} にする\n--docker-username =ユーザー | イメージの置き場所のユーザー名を {v} にする\n--docker-password =パスワード | イメージの置き場所のパスワードを {v} にする\n--cert =ファイル:path | 証明書として {v} を使う\n--key =ファイル:path | 秘密鍵として {v} を使う\n--tcp =ポート | ポート {v} を開く\n--schedule =予定 | 動く時を {v} にする（cron の形）\n--replicas =数:num | 動かす数を {v} にする`, say: (x) => {
        if (x.has('-f')) return `${x.vals('-f').join(' と ')} に書いてあるものを Kubernetes に作る（もうあれば失敗する）${kTry(x)}`;
        const kind = x.rawArg(0) || '';
        const k = /^(?:secret|service|svc)$/.test(kind) && x.args.length > 2 ? 2 : 1;
        const NAMES = { ns: '名前空間', namespace: '名前空間', secret: 'パスワードなどの入れ物（Secret）', configmap: '設定の入れ物（ConfigMap）', cm: '設定の入れ物（ConfigMap）', deployment: 'デプロイ（Deployment）', deploy: 'デプロイ（Deployment）', job: '1 回だけの作業（Job）', cronjob: '決まった時刻の作業（CronJob）' };
        return x.args.length > k ? `${NAMES[kind] ? NAMES[kind].replace(/([^）])$/, '$1 ') : `${x.arg(0)} の `}${x.arg(k)} を作る${kTry(x)}` : null;
      } },
      delete: { sum: 'Kubernetes にあるものを消す', args: K_TARGET, opts: `${K_FILE}\n-k --kustomize =場所:path | Kustomize のディレクトリ {v} に書いてあるものに対して行う\n${K_LABEL}\n* --all | その種類のものをすべて消す\n${K_ALL}\n--force | 後始末を待たずに、すぐに消す\n--grace-period =秒数 | 終わるのを {v} 秒待つ\n--now | ほとんど待たずに終わらせる\n--ignore-not-found | なくてもエラーにしない\n-i --interactive | 消す前に確認する\n${K_TRY}`, say: (x) => (x.args.length ? `Kubernetes の${x.has('-l', '-A') ? '、' : ' '}${kWho({ ...x, has: (/** @type {string[]} */ ...keys) => keys[0] !== '--all' && x.has(...keys) })} を${x.has('--all') ? 'すべて' : ''}${x.has('--force') ? '、後始末を待たずに' : ''}消す${kTry(x)}` : x.has('-f', '-k') ? `${kWho(x)}を Kubernetes から消す${kTry(x)}` : null) },
      edit: { sum: '今の設定をエディターで開いて変える', args: K_TARGET, opts: K_FILE, say: (x) => (kWho(x) ? `${kWho(x)} の今の設定を、エディターで開いて変える` : null) },
      scale: { sum: '動かす数を変える', args: K_TARGET, opts: `* --replicas =数:num | 動かす数を {v} にする\n--current-replicas =数:num | 今の数が {v} のときだけ変える\n--all | その種類のもののすべてに対して行う\n${K_LABEL}\n${K_FILE}\n${K_TRY}`, say: (x) => (x.has('--replicas') ? `${kWho(x, '対象')} を動かす数を ${x.val('--replicas')} にする${kTry(x)}` : null) },
      rollout: { sum: 'デプロイの進み具合を見たり、やり直したりする', args: '', subs: { status: { sum: '入れ替えの進み具合を終わるまで表示する', args: K_TARGET, opts: '-w --watch | 終わるまで見続ける（書かなくても同じ）\n--timeout =時間:duration | {v} であきらめる', say: (x) => (x.args.length ? `${kObj(x)} の入れ替えの進み具合を終わるまで表示する` : null) }, restart: { sum: 'Pod を順に作り直す', args: K_TARGET, opts: `${K_LABEL}\n${K_FILE}`, say: (x) => (kWho(x) ? `${kWho(x)} の Pod を順に作り直す` : null) }, undo: { sum: '前の状態に戻す', args: K_TARGET, opts: `* --to-revision =番号:num | {v} 番の状態に戻す（指定しないと、1 つ前）\n${K_TRY}`, say: (x) => (x.args.length ? `${kObj(x)} を${x.has('--to-revision') ? ` ${x.val('--to-revision')} 番の` : '1 つ前の'}状態に戻す${kTry(x)}` : null) }, history: { sum: 'これまでの状態の一覧を表示する', args: K_TARGET, opts: '--revision =番号:num | {v} 番の詳しい内容を表示する', say: (x) => (x.args.length ? `${kObj(x)} の${x.has('--revision') ? `、${x.val('--revision')} 番の状態の詳しい内容` : 'これまでの状態の一覧'}を表示する` : null) }, pause: { sum: '入れ替えを一時的に止める', args: K_TARGET, say: (x) => (x.args.length ? `${kObj(x)} の入れ替えを一時的に止める` : null) }, resume: { sum: '止めた入れ替えを再開する', args: K_TARGET, say: (x) => (x.args.length ? `${kObj(x)} の、止めた入れ替えを再開する` : null) } } },
      'port-forward': { sum: '手元のポートを Pod やサービスのポートにつなぐ', args: '対象 ポート:ports+', opts: '* --address =アドレス | 手元の {v} で待ち受ける（指定しないと、このマシンだけ）', say: (x) => {
        const m = /^(\d+)(?::(\d+))?$/.exec(x.rawArg(1) || '');
        return x.args.length === 2 && m ? `手元のポート ${x.code(m[1])} を、${/\//.test(x.rawArg(0) || '') ? kOne(x, 0) : `Pod ${x.arg(0)}`} のポート ${x.code(m[2] || m[1])} につなぐ（Ctrl+C で終わる）` : null;
      } },
      cp: { sum: 'コンテナと手元の間で、ファイルをコピーする', args: 'コピー元:path コピー先:path', opts: '* -c --container =コンテナ | コンテナ {v} に対して行う\n--no-preserve | 権限と所有者を引き継がない', say: (x) => (x.args.length === 2 ? `${x.arg(0)} を ${x.arg(1)} へコピーする（: が付いているほうが、コンテナの中）` : null) },
      top: { sum: 'CPU とメモリの使用量を表示する', args: '', subs: { 'pod pods po': { sum: 'Pod ごとの CPU とメモリの使用量を表示する', given: ['Pod {1} の CPU とメモリの使用量を表示する'], args: 'Pod?', opts: `${K_ALL}\n${K_LABEL}\n* --containers | コンテナごとに表示する\n* --sort-by =項目{cpu:CPU;memory:メモリ} | {v}の多い順に並べる\n--no-headers | 見出しを表示しない` }, 'node nodes no': { sum: 'ノード（マシン）ごとの CPU とメモリの使用量を表示する', given: ['ノード（マシン）{1} の CPU とメモリの使用量を表示する'], args: 'ノード?', opts: '--sort-by =項目{cpu:CPU;memory:メモリ} | {v}の多い順に並べる\n--no-headers | 見出しを表示しない' } } },
      config: { sum: '接続先の設定を、調べたり、切り替えたり、変えたりする', args: '', subs: { view: { sum: '接続先の設定を表示する', args: '', opts: `* --minify | 今使っている設定だけを表示する\n* --raw | 隠してある証明書やパスワードもそのまま表示する\n${K_OUT}\n--flatten | ほかのファイルの中身も取り込んだ形にする` }, 'current-context': '今使っている接続先の名前を表示する', 'get-contexts': { sum: '接続先の一覧を表示する', args: '名前*', opts: K_OUT }, 'use-context use': { sum: '接続先を切り替える', args: '名前', say: (x) => (x.args.length ? `接続先を ${x.arg(0)} に切り替える` : null) }, 'set-context': { sum: '接続先の設定を変える', args: '名前?', opts: '* --current | 今使っている接続先を変える' } } },
      explain: { sum: '設定ファイルに書ける項目の説明を表示する', given: ['設定ファイルに書ける項目 {1} の説明を表示する'], args: '種類や項目', opts: '--recursive | 下の項目もすべて表示する' },
      events: { sum: '起きたこと（イベント）の一覧を表示する', args: '', opts: `${K_ALL}\n--types =種類 | 種類が {v} のものだけを表示する（Warning など）\n-w --watch | 新しく起きたことを表示し続ける\n--for =対象 | {v} についてのものだけを表示する` },
      set: { sum: '設定の一部を変える', args: '', subs: {
        image: { sum: '使うイメージを変える', args: '対象 コンテナ=イメージ+', opts: `* --all | その種類のものをすべて変える\n${K_TRY}`, say: (x) => (x.args.length > 1 ? `${kOne(x, 0)} の${x.args.slice(1).map((/** @type {string} */ _, /** @type {number} */ n) => { const m = /^([^=]+)=(.+)$/.exec(x.rawArg(n + 1) || ''); return m ? `${m[1] === '*' ? 'すべてのコンテナ' : `コンテナ ${x.code(m[1])}`} のイメージを ${x.code(m[2])}` : `イメージを ${x.arg(n + 1)}`; }).join(' に、')} に変える（変えると、すぐに Pod の入れ替えが始まる）` : null) },
        env: { modes: '--list', sum: '環境変数を変える', args: '対象 名前=値*', opts: `--from =元 | {v} の中身をすべて環境変数にする\n--list | 今の環境変数を表示する\n${K_TRY}` },
        resources: { sum: '使える CPU やメモリの量を変える', args: '対象', opts: `--limits =量 | 上限を {v} にする\n--requests =量 | 確保する量を {v} にする\n${K_TRY}` },
      } },
      run: { sum: 'イメージから Pod を 1 つ作って動かす', dashNest: true, nestNote: 'コンテナの中で実行する', args: '名前 コンテナに渡す引数*', opts: `* --image =イメージ | イメージ {v} を使う\n* -i --stdin | キーボードなどからの入力を、中のコマンドに渡す\n* -t --tty | 端末につなぐ\n* --rm | 終わったら消す\n--restart =ルール{Always:いつも;OnFailure:失敗したとき;Never:しない} | 止まったときに動かし直すかを決める\n--env =名前=値 | 環境変数 {v} を渡す\n--command | -- のあとを、はじめに動かすコマンドにする\n${K_TRY}`, say: (x) => (x.args.length ? `${x.has('--image') ? `イメージ ${x.val('--image')} から ` : ''}Pod ${x.arg(0)} を作って動かす${x.args.length > 1 ? `（コンテナに、引数として ${x.join(x.args.slice(1))} も渡す）` : ''}${x.has('--rm') ? '（終わったら消す）' : ''}` : null) },
      expose: { sum: 'Pod などをサービスとしてつなげるようにする', args: K_TARGET, opts: `* --port =ポート:num | サービスのポートを {v} にする\n* --target-port =ポート | コンテナのポートを {v} にする\n--type =種類{ClusterIP:中だけ;NodePort:各マシンのポート;LoadBalancer:外から} | 種類を {v} にする\n--name =名前 | 名前を {v} にする\n${K_FILE}\n${K_TRY}`, say: (x) => {
        if (!kWho(x)) return null;
        const more = [x.has('--port') ? `ポート ${x.val('--port')} で受け${x.has('--target-port') ? `て、コンテナのポート ${x.val('--target-port')} に渡す` : 'る'}` : '', { LoadBalancer: 'Kubernetes の外からもつなげる', NodePort: '各マシンのポートから、外からもつなげる' }[x.raw('--type')] || ''].filter(Boolean);
        return `${kWho(x)} を、サービスとしてつなげるようにする${more.length ? `（${more.join('。')}）` : ''}${kTry(x)}`;
      } },
      label: { sum: 'ラベルを付ける。または、外す（名前のあとに - ）', args: '種類 名前や値*', say: K_MARK('ラベル'), opts: `--overwrite | 今の値を置き換える\n--all | その種類のもののすべてに対して行う\n${K_LABEL}\n${K_TRY}` },
      annotate: { sum: '注釈を付ける。または、外す（名前のあとに - ）', args: '種類 名前や値*', say: K_MARK('注釈'), opts: `--overwrite | 今の値を置き換える\n--all | その種類のもののすべてに対して行う\n${K_LABEL}\n${K_TRY}` },
      patch: { sum: '設定の一部を書き換える', args: K_TARGET, opts: `* -p --patch =内容 | {v} のとおりに書き換える\n--patch-file =ファイル:path | 書き換える内容を {v} から読む\n* --type =方法 | 書き方を {v} とする（merge、json など）\n${K_FILE}\n${K_TRY}`, say: (x) => (kWho(x) ? `${kWho(x)} の設定の一部を${x.has('-p') ? `、${x.val('-p')} のとおりに` : x.has('--patch-file') ? `、${x.val('--patch-file')} のとおりに` : ''}書き換える${kTry(x)}` : null) },
      cordon: { sum: 'マシン（ノード）に、新しい Pod を置かないようにする', given: ['マシン（ノード）{*} に、新しい Pod を置かないようにする'], args: 'ノード+' },
      uncordon: { sum: 'マシン（ノード）に、また Pod を置けるようにする', given: ['マシン（ノード）{*} に、また Pod を置けるようにする'], args: 'ノード+' },
      drain: { sum: 'マシン（ノード）から、動いている Pod をほかへ移す', given: ['マシン（ノード）{*} から、動いている Pod をほかへ移す'], args: 'ノード+', opts: `* --ignore-daemonsets | 各マシンに 1 つずつ置くものは、残したまま進める\n* --delete-emptydir-data | 一時的な領域のデータが消えても進める\n--force | 作り直されない Pod も消す\n--grace-period =秒数:num | 終わるのを {v} 秒まで待つ\n--timeout =時間 | {v} たってもできなければ、あきらめる\n${K_DRY}` },
      taint: { sum: 'マシン（ノード）に、置いてよい Pod を選ぶ条件（taint）を付ける', args: '種類 ノード 印*', opts: `--overwrite | 今の値を置き換える\n--all | すべてのマシン（ノード）に対して行う\n${K_LABEL}\n${K_TRY}`, say: (x) => {
        const n = x.has('--all', '-l') ? 1 : 2;
        const marks = x.args.slice(n);
        if (!marks.length) return null;
        const who = x.has('--all') ? 'すべてのマシン（ノード）' : x.has('-l') ? `ラベルが ${x.val('-l')} のマシン（ノード）` : `マシン（ノード）${x.arg(1)} `;
        const off = marks.every((/** @type {string} */ _, /** @type {number} */ k) => /-$/.test(x.rawArg(n + k) || ''));
        return `${who}${off ? 'から' : 'に'}、置いてよい Pod を選ぶ条件（taint）${x.join(marks)} を${off ? '外す（最後の - は、外す印）' : '付ける'}${kTry(x)}`;
      } },
      wait: { sum: '決めた状態になるまで待つ', args: K_TARGET, say: (x) => {
        const m = /^condition=(.+)$/i.exec(x.raw('--for') || '');
        const to = x.raw('--for') === 'delete' ? '消える' : x.raw('--for') === 'create' ? 'できる' : m ? `状態 ${x.code(m[1])} になる` : x.has('--for') ? `${x.val('--for')} になる` : '決めた状態になる';
        return kWho(x) ? `${kWho(x)} が${to.startsWith('状態') || to.startsWith('決') ? '、' : ''}${to}まで待つ${x.has('--timeout') ? `（長くても ${x.val('--timeout')}）` : ''}` : null;
      }, opts: `* --for =条件 | {v} になるまで待つ（condition=Ready など）\n* --timeout =時間:duration | {v} まで待つ\n--all | その種類のもののすべてに対して行う\n${K_LABEL}\n${K_FILE}` },
      autoscale: { sum: '忙しさに合わせて、動かす数を自動で変えるようにする', args: K_TARGET, opts: `--min =数:num | いちばん少なくても {v} にする\n--max =数:num | いちばん多くても {v} にする\n--cpu-percent =割合:num | CPU の使用率が {v}% になるようにする\n${K_FILE}\n${K_TRY}`, say: (x) => (kWho(x) ? `${kWho(x)} を動かす数を、忙しさに合わせて${x.has('--min') ? ` ${x.val('--min')} から` : ''}${x.has('--max') ? ` ${x.val('--max')} までの間で` : ''}自動で変えるようにする${kTry(x)}` : null) },
      auth: { sum: '自分に何をする権限があるかなどを調べる', args: '', subs: { 'can-i': { sum: '自分に、その操作の権限があるかを調べる', given: ['自分に、{1} の権限があるかを調べる', '自分に、{2} を {1} する権限があるかを調べる'], args: '操作 種類?', opts: '--list | できることの一覧を表示する\n--as =ユーザー | ユーザー {v} として調べる' }, whoami: '今のユーザーを表示する' } },
      diff: { sum: '設定ファイルと、今動いている状態の違いを表示する', args: '', opts: `${K_FILE}\n-k --kustomize =場所:path | Kustomize のディレクトリ {v} を使う` },
      'cluster-info': 'クラスターの場所を表示する',
      'api-resources': '扱えるものの種類の一覧を表示する',
      completion: { sum: 'Tab キーで続きを補うための設定を出力する', given: ['{1} で、Tab キーで続きを補うための設定を出力する'], args: 'シェル' },
      version: { sum: '版を表示する', args: '', opts: `--client | 手元の版だけを表示する\n${K_OUT}` },
    },
  });

  // ---------- プログラムのビルドと実行 ----------

  add('javac', { cat: 'dev', style: 'long', sum: 'Java のソースをコンパイルする', given: ['{*} をコンパイルする'], args: 'ソース:path+', opts: '* -d =場所:path | できたクラスのファイルを {v} に置く\n* -cp -classpath --class-path =場所 | 使うクラスや JAR を {v} から探す\n* -encoding =文字コード | ソースの文字コードを {v} とする\n* --release =版:num | Java {v} で動くようにする\n-source --source =版 | ソースの書き方を Java {v} とする\n-target --target =版 | Java {v} で動く形にする\n-parameters | 引数の名前もクラスのファイルに残す\n-g | デバッグ用の情報を付ける\n-verbose | していることを表示する\n-version --version | 版を表示する' });
  add('jar', { cat: 'dev', noman: true, style: 'tar', sum: 'JAR のファイルを作る。または、中身を見る', args: 'ファイル:path*', opts: '* -c --create | JAR を作る\n* -x --extract | JAR から取り出す\n* -t --list | 中身の一覧を表示する\n* -u --update | 中身を新しいものに替える\n* -f --file =ファイル:path | JAR のファイルを {v} とする\n* -v --verbose | 処理したファイルの名前や大きさも表示する\n-m --manifest =ファイル:path | 設定（マニフェスト）として {v} を入れる\n-e --main-class =クラス | 始めに動かすクラスを {v} にする\n-C =場所:path | {v} に移ってから、次のファイルを入れる\n-0 --no-compress | 圧縮しない', say: (x) => { const f = x.val('-f') || 'JAR'; const list = x.args.length ? x.join(x.args) : ''; return x.has('-t') ? `${f} の中身の一覧を表示する` : x.has('-x') ? `${f} から${list ? ` ${list} を` : '中身を'}取り出す` : x.has('-c') ? `${list ? `${list} を` : ''}${list ? ' ' : ''}${f} にまとめる` : x.has('-u') ? `${f} の中の${list ? ` ${list} ` : 'もの'}を新しくする` : null; } });
  add('keytool', { cat: 'dev', noman: true, style: 'long', sum: 'Java で使う鍵と証明書のファイル（キーストア）を、作ったり、調べたり、変えたりする', args: '', opts: '* -list | 入っているものの一覧を表示する\n* -importcert -import | 証明書を入れる\n* -exportcert -export | 証明書を取り出す\n* -genkeypair -genkey | 鍵の組を作る\n* -delete | 入っているものを消す\n* -printcert | 証明書の内容を表示する\n* -keystore =ファイル:path | キーストアとして {v} を使う\n* -alias =名前 | 名前が {v} のものに対して行う\n* -file =ファイル:path | 証明書のファイルを {v} とする\n* -cacerts | Java がはじめから信じている証明書のファイルを使う\n-storepass =パスワード | キーストアのパスワードを {v} とする（ほかの人に見られることがある）\n-keypass =パスワード | 鍵のパスワードを {v} とする\n-storetype =種類 | キーストアの種類を {v} とする（PKCS12 など）\n-keyalg =方式 | 鍵の方式を {v} にする（RSA など）\n-keysize =ビット数:num | 鍵の長さを {v} ビットにする\n-validity =日数:num | 使える期間を {v} 日にする\n-dname =名前 | 証明書の持ち主の名前を {v} にする\n-certreq | 認証局に出す、証明書の要求（CSR）のファイルを作る\n-storepasswd | キーストアのパスワードを変える\n-sslserver =相手:host | サーバー {v} の証明書を表示する（-printcert と一緒に使う）\n-rfc | 証明書をテキスト形式（ASCII armor）で出力する\n-noprompt | 確認しない\n-trustcacerts | はじめから信じている証明書も使って確かめる\n-v | 証明書の中身（発行した人、期限、フィンガープリントなど）も表示する', say: (x) => {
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
  add('gcc cc g++ c++ clang clang++', {
    last: '-o',
    say: (x) => {
      if (x.has('-dumpversion', '-dumpfullversion')) return 'コンパイラーの版の番号だけを表示する';
      if (x.has('-dumpmachine')) return 'どの種類のマシン用にコンパイルするかを表示する';
      if (!x.args.length) return null;
      const from = x.join(x.args);
      if (x.has('-fsyntax-only')) return `ファイルは作らずに、${from} に書き方の誤りがないかだけを調べる`;
      if (x.has('-M', '-MM')) return `${from} が読み込んでいるファイルの一覧を、make の規則の形式で${x.has('-o') ? ` ${x.val('-o')} に書き込む` : '表示する'}`;
      if (x.has('-E')) return `${from} の前処理だけをして、結果を${x.has('-o') ? ` ${x.val('-o')} に書き込む` : '出力する'}`;
      if (x.has('-S')) return `${from} を、アセンブリ言語のファイル${x.has('-o') ? ` ${x.val('-o')} ` : '（.s）'}にする`;
      if (x.has('-c')) return `${from} をコンパイルして、部品のファイル ${x.val('-o') || '（.o）'} を作る`.replace(' （.o） ', '（.o）');
      const parts = x.texts.every((w) => /\.(?:o|a|so)$/.test(w.value));
      return `${from} を${parts ? '' : 'コンパイルして'}つなげ、${x.has('-shared') ? '共有ライブラリ' : 'プログラム'} ${x.val('-o') || x.code('a.out')} を作る`;
    },
    cat: 'dev', noman: true, style: 'long', glued: ['-l', '-I', '-L', '-D', '-U', '-W', '-Wno-', '-f', '-fno-', '-std=', '-march=', '-mtune=', '-fsanitize='], sum: 'C や C++（g++、clang++）のソースをコンパイルする', args: 'ソース:path+', opts: '* -fsyntax-only | 書き方の誤りだけを調べて、ファイルは作らない\n-M | 読み込んでいるファイルの一覧を、make の規則の形式で表示する\n-MM | -M と同じ形で、システムのヘッダーを除いて表示する\n-dumpversion | 版の番号だけを表示する\n-dumpfullversion | 版の番号を、最後の桁まで表示する\n-dumpmachine | どの種類のマシン用かを表示する\n* -o =ファイル:path | できたものの名前を {v} にする\n* -c | つなげずに、部品のファイル（.o）だけを作る\n-S | アセンブリ言語のファイル（.s）にするところまでで止める\n-E | 前処理だけをして、その結果を出力する\n* -g | デバッグ用の情報を付ける\n* -Wall | 気を付けたほうがよい所を多く知らせる\n* -O2 | 速く動くようにする\n* -l =名前 | ライブラリ {v} を使う\n-I =場所:path | 読み込むファイルを {v} からも探す\n-L =場所:path | ライブラリを {v} からも探す\n-D =名前 | マクロ {v} を決める\n-Wextra | さらに多く知らせる\n-Werror | 注意もエラーとして扱う\n-O0 | 速くするための変換をしない\n-O3 | もっと速く動くようにする\n-shared | 共有ライブラリを作る\n-fPIC | 共有ライブラリに入れられる形にする\n-W =名前 | 注意 {v} を知らせる\n-Wno- =名前 | 注意 {v} を知らせないようにする\n-w | 注意を知らせない\n-pedantic -Wpedantic | 標準の書き方から外れている所も知らせる\n-U =名前 | マクロ {v} を取り消す\n-f =名前 | 細かい動き方 {v} を使う\n-fno- =名前 | 細かい動き方 {v} を使わないようにする\n-fsanitize= =種類 | 動かしたときに、{v} の誤り（address なら、メモリの使い方の誤り）を見つけられるようにする\n-O1 -O | 時間をかけすぎない範囲で、速く動くようにする\n-Os | できるだけ小さくなるようにする\n-Og | 調べやすさを保ったまま、速く動くようにする\n-ggdb | gdb で調べるための情報を付ける\n-march= =種類 | CPU {v} 用に作る（native なら、今のマシン用）\n-mtune= =種類 | CPU {v} で速く動くようにする\n-m64 | 64 ビット用に作る\n-m32 | 32 ビット用に作る\n-pthread | スレッドを使えるようにする\n-static | ライブラリも中に入れて、ほかのファイルがなくても動くようにする\n-s | デバッグ用の情報などを取り除いて、小さくする\n-v | 途中で動かすコマンドも表示する\n-MMD | 読み込んでいるファイルの一覧を、.d のファイルにも書き込む\n-MP | 一覧に、なくなったヘッダーでも止まらないための行を加える\n-include =ファイル:path | はじめに {v} を読み込む\n-x =言語 | {v} のソースとみなす\n-std= =版 | 言語の版を {v} とする\n--version | 版を表示する' });
  add('python3 python', { cat: 'dev', noman: true, style: 'posix', endAfter: ['-c', '-m'], sum: 'Python のプログラムを動かす', args: (x) => (x.has('-c', '-m') ? '渡す引数*' : 'スクリプト:path? 渡す引数*'), opts: '* -c =コード:code | {v} を動かして終わる\n* -m =モジュール | モジュール {v} をプログラムとして動かす\n* -V --version | 版を表示する\n-u | 出力をバッファにためずに、すぐに出す\n-i | 終わったあとに、入力を待つ\n-B | 変換したファイル（.pyc）を残さない\n-O | 確かめるための文（assert）を外す\n-v | 読み込んだモジュールを表示する', say: (x) => {
    if (x.has('-V')) return 'Python の版を表示する';
    const rest = (n) => (x.args.length > n ? `（引数は ${x.words(x.args.slice(n))}）` : '');
    // http.server に渡す引数のうち、オプションとその値を除いたものがポート
    const web = { port: '8000', dir: '今いるディレクトリ', bind: '' };
    if (x.raw('-m') === 'http.server') for (let k = 0; k < x.args.length; k++) {
      const m = /^(--bind|--directory|--protocol|-b|-d|-p)(?:=([^]*))?$/.exec(x.rawArg(k));
      if (!m) { if (!/^-/.test(x.rawArg(k))) web.port = x.arg(k); continue; }
      const v = m[2] === undefined ? x.arg(++k) : x.code(m[2]);
      if (/^(?:-b|--bind)$/.test(m[1])) web.bind = v; else if (/^(?:-d|--directory)$/.test(m[1])) web.dir = `${v} `;
    }
    const json = x.args.filter((_, k) => !/^-./.test(x.rawArg(k)) && x.rawArg(k - 1) !== '--indent');
    if (x.has('-m')) return ({ 'http.server': `${web.dir}の中身を見せる、簡単な Web サーバーを動かす（ポート ${web.port}${web.bind ? `。${web.bind} で待つ` : ''}）`, venv: `Python の、ほかと分けた環境を ${x.arg(0) || ''} に作る`, 'json.tool': json[1] ? `${json[0]} の JSON を読みやすく整えて、${json[1]} に書き込む` : `${json[0] ? `${json[0]} の ` : '受け取った '}JSON を読みやすく整えて表示する` })[x.raw('-m')] || `Python のモジュール ${x.val('-m')} を動かす${rest(0)}`;
    if (x.has('-c')) return `Python で ${x.val('-c')} を動かす`;
    if (x.rawArg(0) === '-' || (!x.args.length && x.stdin)) return `${x.input}受け取った Python のプログラムを動かす${rest(1)}`;
    return x.args.length ? `Python のプログラム ${x.arg(0)} を動かす${rest(1)}` : x.has('-i') || !x.stdin ? 'Python を開いて、1 行ずつ打って試せるようにする' : null;
  } });
  add('perl', { cat: 'dev', noman: true, sum: 'Perl のプログラムを動かす', args: (x) => (x.has('-e', '-E') ? 'ファイル:path*' : 'スクリプト:path? 渡す引数*'), shortOptional: ['-i'], opts: '* -e =コード:code | {v} を動かす\n* -n | 入力を 1 行ずつ読んで、コードを繰り返す\n* -p | -n と同じく繰り返し、行を表示する\n* -i [=末尾] | ファイルを直接書き換える（.bak のように書くと、元のファイルを残す）\n* -E =コード:code | 新しい機能も使って {v} を動かす\n-l | 行の終わりの改行を自動で扱う\n-a | 行を空白で分けて、@F に入れる\n-w | 注意を表示する\n-c | 動かさずに、書き方の誤りだけを調べる\n-v | 版を表示する', say: (x) => {
    const code = x.has('-e') ? x.val('-e') : x.has('-E') ? x.val('-E') : '';
    if (x.has('-v')) return 'Perl の版を表示する';
    if (!code && (x.rawArg(0) === '-' || (!x.args.length && x.stdin))) return `${x.input}受け取った Perl のプログラムを動かす`;
    if (!code) return x.args.length ? `Perl のプログラム ${x.arg(0)} を${x.has('-c') ? '動かさずに、書き方の誤りだけを調べる' : x.has('-i') ? '動かして、渡したファイルを直接書き換える' : '動かす'}` : null;
    const src = x.args.length ? x.join(x.args) : '受け取ったもの';
    return x.has('-p', '-n') ? `${src} の行ごとに Perl の ${code} を動かして${x.has('-i') ? '、ファイルを直接書き換える' : x.has('-p') ? '、結果を表示する' : ''}`.replace(/して$/, 'す') : `Perl で ${code} を動かす`;
  } });
  add('php', { modes: '-i -m --ini -l -a -w -s --rf --rc --re --ri', say: (x) => (x.has('-S') ? `${x.has('-t') ? x.val('-t') : '今いるディレクトリ'}の中の PHP のページを、${x.val('-S')} で見られるようにする（PHP に付いている、試すための Web サーバー）` : x.has('-f') ? `PHP のプログラム ${x.val('-f')} を動かす` : x.has('-R') ? `入力の 1 行ごとに、PHP の ${x.val('-R')} を動かす` : x.has('-w') && x.args.length ? `${x.arg(0)} から、コメントと余計な空白を除いて表示する` : x.has('-s') && x.args.length ? `${x.arg(0)} を、色を付けた HTML にして表示する` : null), cat: 'dev', noman: true, style: 'posix', sum: 'PHP のプログラムを動かす', given: ['PHP のプログラム {1} を動かす'], args: 'スクリプト:path? 渡す引数*', opts: '* -r =コード:code | {v} を動かす\n* -l | 動かさずに、書き方の誤りだけを調べる\n* -v --version | 版を表示する\n* -i | PHP の設定をすべて表示する\n* -m | 入っている機能の一覧を表示する\n-S =場所 | 確認用の Web サーバーを {v} で動かす\n-t =場所:path | -S のとき、公開する場所を {v} にする\n-d =名前=値 | 設定 {v} を一時的に変える\n--ini | 読んでいる設定ファイルの場所を表示する\n-a --interactive | 打ったものをその場で動かす画面を開く\n-b --bindpath =場所 | FastCGI として {v} で受け付ける（php-cgi だけ）\n-c --php-ini =場所:path | 設定ファイル php.ini を {v} から読む\n-n --no-php-ini | 設定ファイル php.ini を読まない\n-e | デバッガーのための情報を付ける\n-f --file =ファイル:path | {v} を動かす\n-H --hide-args | スクリプトの名前と引数を ps などから見えなくする\n-B --process-begin =コード:script | 入力を読む前に {v} を動かす\n-R --process-code =コード:script | 入力の 1 行ごとに {v} を動かす\n-F --process-file =ファイル:path | 入力の 1 行ごとに {v} を動かす\n-E --process-end =コード:script | 入力を読み終えたあとに {v} を動かす\n-s --syntax-highlight | 色を付けたコードを HTML で表示する\n-w --strip | コメントと余計な空白を除いたコードを表示する\n-z --zend-extension =ファイル:path | Zend の拡張 {v} を読み込む\n--rf --rfunction =関数 | 関数 {v} の情報を表示する\n--rc --rclass =クラス | クラス {v} の情報を表示する\n--re --rextension =拡張 | 拡張 {v} の情報を表示する\n--ri --rextinfo =拡張 | 拡張 {v} の設定を表示する' });
  add('yarn', { cat: 'dev', noman: true, globals: ' --cwd= --cache-folder= --global-folder= --https-proxy= --link-folder= --modules-folder= --mutex= --network-concurrency= --network-timeout= --otp= --preferred-cache-folder= --proxy= --registry= --use-yarnrc= ', sum: 'Node.js のパッケージを入れたり、package.json に書いたコマンドを動かしたりする（npm と同じ役目）', args: 'スクリプト? 引数*', say: (x) => ({ add: `パッケージ ${x.join(x.args.slice(1))} を${x.has('-D') ? '、開発のときだけ使うものとして' : ''}入れる`, remove: `パッケージ ${x.join(x.args.slice(1))} を消す`, install: `package.json に書いてあるパッケージをすべて入れる${x.has('--frozen-lockfile') ? '（yarn.lock は変えない）' : ''}`, run: `package.json のスクリプト ${x.arg(1)} を動かす` })[x.rawArg(0) || 'install'] || `package.json のスクリプト ${x.arg(0)} を動かす`, opts: '* -D --dev | 開発のときだけ使うものとして入れる\n--frozen-lockfile | yarn.lock を変えずに入れる\n-v --version | 版を表示する' });
  add('ldd', { cat: 'dev', sum: 'プログラムが使う共有ライブラリの一覧と場所を表示する', args: 'プログラム:path+', opts: '-v --verbose | シンボルの版の情報も表示する\n-r --function-relocs | 足りないものがないかも調べる\n-u --unused | 使っていないものを表示する' });

  // ---------- Web サーバー ----------

  add('sshd', { cat: 'net', sum: 'SSH のサーバーを動かして、離れた所からの接続を受け付ける', args: '', opts: '* -t | 設定ファイルと鍵に誤りがないかを調べるだけで、動かさない\n* -T | 設定ファイルを調べて、実際に使われる設定をすべて表示する\n-G | 設定ファイルを読んで、実際に使われる設定をすべて表示する（鍵は調べない）\n-C =条件 | -T と -G で、Match の条件に使う相手を {v} とする（user=名前,addr=アドレス などと書く）\n* -f =ファイル:path | 設定を {v} から読む（指定しなければ /etc/ssh/sshd_config）\n* -p =ポート:port | {v} 番のポートで受け付ける\n* -D | 裏に回らず、前面で動かす\n* -d | デバッグのために詳しい記録を出し、接続を 1 つだけ受け付ける（重ねるほど詳しい）\n-e | 記録を、システムのログではなくエラー出力に出す\n-E =ファイル:path | 記録を {v} に書き足す\n-o =設定 | 設定ファイルと同じ書き方の {v} を使う\n-h =ファイル:path | サーバーの鍵を {v} から読む\n-c =ファイル:path | サーバーの証明書を {v} から読む\n-g =秒数:num | ログインできるまで {v} 秒待つ（0 は無制限）\n-u =長さ:num | ログインの記録に残す、相手のホスト名の長さを {v} までにする\n-i | inetd から動かされたものとして動く\n-q | 記録を残さない\n-4 | IPv4 だけを使う\n-6 | IPv6 だけを使う\n-V | 版を表示する', say: (x) => (x.has('-t') ? `SSH のサーバーの設定${x.has('-f') ? `ファイル ${x.val('-f')} ` : 'ファイル'}と鍵に誤りがないかを調べる（サーバーは動かさない）` : x.has('-T', '-G') ? 'SSH のサーバーで実際に使われる設定を、すべて表示する' : null) });
  add('nginx', { cat: 'service', sum: 'Web サーバー nginx を動かす。または、止めたり、設定を調べたりする', args: '', opts: '* -t | 設定ファイルに誤りがないかを調べる（動かさない）\n* -T | 設定を調べて、すべて表示する\n* -s =操作{reload:止めずに設定を読み直す;stop:すぐに止める;quit:今の要求を終えてから止める;reopen:ログのファイルを開き直す} | 動いている nginx に命令を送る（{v}）\n* -c =ファイル:path | 設定ファイルとして {v} を使う\n* -v | 版を表示する\n-V | 版と、作ったときの設定を表示する\n-q | -t のとき、誤りだけを表示する\n-g =設定 | 設定 {v} を加える\n-p =場所:path | 元になる場所を {v} にする', say: (x) => (x.has('-t', '-T') ? `nginx の設定ファイルに誤りがないかを調べる${x.has('-T') ? '。設定もすべて表示する' : ''}` : x.has('-v', '-V') ? 'nginx の版を表示する' : x.has('-s') ? ({ reload: '動いている nginx に、止めずに設定を読み直させる', stop: 'nginx をすぐに止める', quit: 'nginx を今の要求を終えてから止める', reopen: 'nginx に、ログのファイルを開き直させる' })[x.raw('-s')] || null : 'nginx を動かす') });
  const HTTPD = { start: '動かす', stop: '止める', restart: '止めてから動かし直す', graceful: '止めずに、設定を読み直す（今の要求は、終わるまで続ける）', 'graceful-stop': '止める（今の要求は、終わるまで続ける）', configtest: '設定ファイルに誤りがないかを調べる', status: '状態を表示する', fullstatus: '詳しい状態を表示する' };
  add('apachectl apache2ctl httpd', { modes: '-S -M -V', cat: 'service', noman: true, sum: 'Web サーバー Apache を、動かしたり、止めたり、設定を調べたりする', args: '操作?', opts: '* -t | 設定ファイルに誤りがないかを調べる\n* -S | サイト（バーチャルホスト）の設定の一覧を表示する\n* -M | 読み込んでいるモジュールの一覧を表示する\n* -v | 版を表示する\n-V | 版と、作ったときの設定を表示する\n-k =操作 | 動いている Apache に {v} の命令を送る\n-f =ファイル:path | 設定ファイルとして {v} を使う', say: (x) => { const op = x.rawArg(0) || x.raw('-k'); return HTTPD[op] ? op === 'graceful' ? 'Apache を止めずに、設定を読み直させる（今の要求は、終わるまで続ける）' : `Apache ${/^(?:configtest|status|fullstatus)$/.test(op) ? 'の' : 'を'}${HTTPD[op]}` : x.has('-t') ? 'Apache の設定ファイルに誤りがないかを調べる' : null; } });

  // ---------- クラウドと配布 ----------

  // 名前のルールから、読むだけの操作と、変える操作が分かる
  const AWS_G = '* --profile =名前 | 設定の {v} を使ってつなぐ\n* --region =地域 | 地域（リージョン）{v} の中で行う\n* --output =形式{json:JSON;text:タブで区切った文字;table:表;yaml:YAML;yaml-stream:少しずつ出す YAML} | {v} の形式で表示する\n* --query =式 | 結果から {v} の部分だけを取り出す\n--endpoint-url =場所 | 接続先を {v} にする\n--no-cli-pager | 1 画面ずつではなく、すべてを一度に表示する\n--no-paginate | 続きを取りに行かず、最初の 1 ページだけを表示する\n--no-sign-request | 認証をせずにつなぐ\n--no-verify-ssl | サーバーの証明書を確かめない\n--debug | 途中でしていることも、細かく表示する\n--cli-read-timeout =秒数:num | 返事を {v} 秒まで待つ\n--cli-connect-timeout =秒数:num | つながるのを {v} 秒まで待つ\n--cli-binary-format =形式 | バイナリの値の書き方を {v} にする\n--filters =条件 | {v} に合うものだけに絞る';
  const S3_ALSO = '--acl --storage-class --sse --content-type --cache-control';
  const AWS_S3 = '* --dryrun | 実際にはせずに、することだけを表示する\n* --exclude =パターン:pattern | {v} に合うものを除く\n* --include =パターン:pattern | 除いたもののうち、{v} に合うものは含める\n--acl =ルール | 見える範囲を {v} にする（public-read で、誰でも読める）\n--storage-class =種類 | 保存の種類を {v} にする\n--sse =方式 | {v} で暗号化して保存する\n--content-type =種類 | 中身の種類を {v} とする\n--cache-control =ルール{no-cache:使う前に毎回確かめる形;no-store:どこにも残さない形} | キャッシュのルールを、{v} にする\n--quiet | 表示しない\n--only-show-errors | エラーだけを表示する\n--no-progress | 進み具合を表示しない\n--no-follow-symlinks | シンボリックリンクの先をたどらない';
  const ec2 = (x, verb) => (x.has('--instance-ids') ? `仮想マシン ${x.join([x.val('--instance-ids'), ...x.args])} を${verb}` : null);
  // aws s3 ls では、s3:// を省ける
  const s3Where = (x, i, bare = false) => x.rawArg(i) === '-' ? (i ? '標準出力' : '標準入力') : `${/^s3:/.test(x.rawArg(i) || '') ? `S3 の ${/[*?[]/.test(x.rawArg(i)) ? x.code(x.rawArg(i)) : x.arg(i)}` : `${bare && !/^["'$`]/.test(x.rawArg(i) || '') ? 'S3 の ' : ''}${x.arg(i)}`}`;
  // S3 の場所を書く所に、s3:// がないもの
  const s3Fail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const words = info.operands.map((/** @type {any} */ o) => o.word), n = info.sub.roles.length; // n は、書く場所の数
    if (root.AwsCheck.stance(info).kind) return awsFail(info, C);
    return words.length === n && words.every((/** @type {any} */ w) => !w.dynamic && !/^s3:\/\//.test(w.value)) ? `${n > 1 ? '元と先のどちらにも' : `${C(words[0].text)} の前に`} ${C('s3://')} がないので、エラーになり、何も変わらない` : awsFail(info, C);
  };
  add('aws-emulator', { cat: 'dev', noman: true, sum: 'AWS の代わりになるもの（AWS Emulator）を、このマシンの中で動かす', args: '', opts: '* -p --port =番号:num | ポート {v} で待ち受ける（書かなければ 9297）\n-b --bind =アドレス | {v} で待ち受ける（書かなければ 127.0.0.1 で、このマシンからだけつなげる）\n* -t --telemetry =値{on:送る;off:送らない} | 使われ方の記録を AWS に{v}（書かなければ、送る）\n-a --auth =値{on:確かめる;off:確かめない} | つなぐときのキーが正しいかを{v}\n--idle-timeout =秒数:num | {v} 秒の間使われなければ、終わる\n-h --help | 使い方を表示する\n-v --version | 版を表示する', say: (x) => (x.has('-h', '-v') ? null : `AWS の代わりになるもの（AWS Emulator）を、このマシンの${x.has('-b') && !/^(?:127\.|localhost$)/.test(x.raw('-b')) ? ` ${x.val('-b')} の` : '中の'}ポート ${x.val('-p') || x.code('9297')} で動かす（Ctrl+C で終わる）`), also: '-t --idle-timeout' });
  // --services の次に、別のオプションを書いたもの
  const awsFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    if (root.AwsCheck.stance(info).kind === 'help') return '';
    if (root.AwsCheck.refusal(info)) return root.AwsCheck.refusal(info);
    const o = info.opts.find((/** @type {any} */ p) => p.bare);
    if (o) return `${C(o.name)} の値がないので、エラーになり、何もしない`;
    if (info.opts.some((/** @type {any} */ p) => p.key === '--output' && /^(?:--output=)?(?:""|'')?$/.test((p.valueWord || { text: '-' }).text))) return `${C('--output')} の値が空なので、エラーになり、何もしない`;
    const out = info.opts.find((/** @type {any} */ p) => p.key === '--output' && p.value && !/[$`]/.test(p.value) && !/^(?:json|text|table|yaml|yaml-stream|off)$/.test(p.value));
    return out ? `${C(out.value)} という形式はないので、エラーになり、何もしない` : '';
  };
  // aws ssm start-session の --parameters の値を読む。host=a,portNumber=80 の形か、JSON で書く。読めなければ null
  const ssmParams = (/** @type {string} */ text, /** @type {string[]} */ twice = []) => {
    const t = (text || '').trim();
    if (!t || /^(?:fileb?|https?):\/\//.test(t)) return null;
    /** @type {Record<string, string>} */
    const got = {};
    if (t[0] === '{') {
      // "portNumber":[$P] のように、変数を囲まずに書いたものも読む
      for (const v of [t, t.replace(/([[:,]\s*)(\$\{[^}]*\}|\$\w+)/g, '$1"$2"')]) {
        try {
          for (const [k, one] of Object.entries(JSON.parse(v))) { const l = [one].flat(); if (l.length === 1) got[k] = String(l[0]); }
          return got;
        } catch { /* 次の読み方を試す */ }
      }
      return null;
    }
    for (const part of t.match(/(?:\$\{[^}]*\}|\$\((?:[^()]|\([^()]*\))*\)|"[^"]*"|'[^']*'|\[[^\]]*\]|[^,])+/g) || []) {
      const m = /^\s*(\w+)=\[?\s*(["']?)(.*?)\2\s*\]?\s*$/.exec(part);
      if (!m) return null;
      if (m[1] in got) twice.push(m[1]);
      got[m[1]] = m[3];
    }
    return got;
  };
  const ssmDoc = (/** @type {string} */ name) => /^(?:arn:[^/]*:document\/)?AWS-StartPortForwardingSession(ToRemoteHost)?$/.exec(name || '');
  // aws ssm start-session で、ポートの転送をするもの
  const ssmForward = (/** @type {any} */ x) => {
    const doc = ssmDoc(x.raw('--document-name')), p = ssmParams(x.raw('--parameters'));
    if (!doc || !p || !p.portNumber || !x.has('--target')) return null;
    const port = x.code(p.portNumber);
    const from = p.localPortNumber ? `手元のポート ${x.code(p.localPortNumber)}` : '手元の空いているポート';
    return doc[1] ? (p.host ? `${from} を、${x.val('--target')} を通して、${x.code(p.host)} のポート ${port} につなぐ（Ctrl+C で終わる）` : null) : `${from} を、${x.val('--target')} のポート ${port} につなぐ（Ctrl+C で終わる）`;
  };
  // ポートの番号が正しくないと、つなぐ前にエラーになる
  const ssmFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const value = (/** @type {string} */ key) => (info.opts.find((/** @type {any} */ o) => o.key === key) || {}).value;
    /** @type {string[]} */
    const twice = [];
    const p = ssmDoc(value('--document-name')) && ssmParams(value('--parameters'), twice);
    if (twice.length) return `${C('--parameters')} に ${C(twice[0])} が 2 回あるので、エラーになり、つながない`;
    // portNumber=,localPortNumber=80 のように、値が空のもの。portNumber= で終わるものは、書きかけとして扱う
    const text = value('--parameters');
    if (ssmDoc(value('--document-name')) && (text === '' || p && Object.keys(p).some((k) => p[k] === '' && !new RegExp(`${k}=$`).test(text)))) return `${C('--parameters')} に空の値があるので、エラーになり、つながない`;
    for (const [k, min] of /** @type {[string, number][]} */ ([['portNumber', 1], ['localPortNumber', 0]])) {
      const v = p && p[k];
      if (v && !/[$`]/.test(v) && !(/^\d{1,5}$/.test(v) && Number(v) >= min && Number(v) <= 65535)) return `ポートの番号は ${C(String(min))} から ${C('65535')} までなので、${C(v)} はエラーになり、つながない`;
    }
    return awsFail(info, C);
  };
  // aws ec2 wait と ecs wait の操作。sec は、あきらめるまでの秒数（AWS CLI の設定のファイルにあるもの）
  const awsWait = (/** @type {string} */ opt, /** @type {string} */ what, /** @type {string} */ until, sec = 600) => {
    const limit = `（${sec < 60 ? '' : `${Math.floor(sec / 60)} 分`}${sec % 60 ? `${sec < 60 ? '' : ' '}${sec % 60} 秒` : ''}たっても終わらなければ、失敗になる）`;
    const ecs = /^--(?:services|tasks)$/.test(opt);
    const filters = ecs || /^--(?:instance-id|conversion-task-ids)$/.test(opt) ? '' : opt === '--nat-gateway-ids' ? '--filter' : '--filters';
    // 番号や名前を渡すオプションのうち、ここに書けるもの
    const ids = [opt, filters, '--cluster', '--owner-ids', '--restorable-by-user-ids', ...(opt === '--key-names' ? ['--key-pair-ids'] : opt === '--group-ids' ? ['--group-names'] : opt === '--report-ids' ? ['--image-ids'] : [])];
    return {
      waits: ids,
      fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      },
      also: ecs ? '--cluster' : filters, many: [...(/s$/.test(opt) ? [opt] : []), ...(filters ? [filters] : [])], sum: `${what}${until}まで待つ${limit}`, args: '',
      opts: `${ecs ? '* --cluster =名前 | クラスター {v} の中で行う\n' : filters ? `${filters} =条件 | {v} に合うものを待つ\n` : ''}${opt === '--filters' ? '' : `* ${opt} =${/^--(?:services|key-names)$/.test(opt) ? '名前' : '番号'} | ${what} {v} を待つ`}`,
      say: (/** @type {any} */ x) => (opt !== '--filters' && x.has(opt) ? `${what} ${x.vals(opt).join('、')} ${until}まで待つ${limit}` : null),
    };
  };
  /** @type {Record<string, any>} */
  const EC2_WAIT = {};
  for (const line of `
    instance-exists --instance-ids 仮想マシン ができる 200
    instance-running --instance-ids 仮想マシン が動き出す
    instance-status-ok --instance-ids 仮想マシン が動作の検査に通る
    system-status-ok --instance-ids 仮想マシン の土台のシステムが検査に通る
    instance-stopped --instance-ids 仮想マシン が止まる
    instance-terminated --instance-ids 仮想マシン が消える
    password-data-available --instance-id 仮想マシン のパスワードを受け取れるようになる
    spot-instance-request-fulfilled --spot-instance-request-ids スポットインスタンスの申し込み が通る
    image-exists --image-ids イメージ（AMI） ができる
    image-available --image-ids イメージ（AMI） を使えるようになる
    store-image-task-complete --image-ids イメージ（AMI） を S3 に保存し終わる 200
    image-usage-report-available --report-ids イメージの使われ方の報告 を見られるようになる
    snapshot-completed --snapshot-ids スナップショット ができあがる
    snapshot-imported --import-task-ids スナップショットの取り込み が終わる
    volume-available --volume-ids ボリューム（ディスク） を使えるようになる
    volume-in-use --volume-ids ボリューム（ディスク） が仮想マシンにつながる
    volume-deleted --volume-ids ボリューム（ディスク） が消える
    vpc-exists --vpc-ids VPC（仮想のネットワーク） ができる 5
    vpc-available --vpc-ids VPC（仮想のネットワーク） を使えるようになる
    subnet-available --subnet-ids サブネット を使えるようになる
    security-group-exists --group-ids セキュリティグループ ができる 30
    network-interface-available --network-interface-ids ネットワークインターフェース を使えるようになる 200
    internet-gateway-exists --internet-gateway-ids インターネットゲートウェイ ができる 30
    nat-gateway-available --nat-gateway-ids NAT ゲートウェイ を使えるようになる
    nat-gateway-deleted --nat-gateway-ids NAT ゲートウェイ が消える
    customer-gateway-available --customer-gateway-ids カスタマーゲートウェイ を使えるようになる
    vpn-connection-available --vpn-connection-ids VPN 接続 を使えるようになる
    vpn-connection-deleted --vpn-connection-ids VPN 接続 が消える
    vpc-peering-connection-exists --vpc-peering-connection-ids VPC どうしの接続 ができる
    vpc-peering-connection-deleted --vpc-peering-connection-ids VPC どうしの接続 が消える
    key-pair-exists --key-names キーペア ができる 30
    conversion-task-completed --conversion-task-ids 変換の作業 が終わる
    conversion-task-cancelled --conversion-task-ids 変換の作業 が取り消される
    conversion-task-deleted --conversion-task-ids 変換の作業 が消える
    export-task-completed --export-task-ids 書き出しの作業 が終わる
    export-task-cancelled --export-task-ids 書き出しの作業 が取り消される
    bundle-task-complete --bundle-ids まとめる作業 が終わる
    security-group-vpc-association-associated --filters セキュリティグループと VPC のつながり ができる 70
    security-group-vpc-association-disassociated --filters セキュリティグループと VPC のつながり がなくなる 70
    secondary-network-create-complete --secondary-network-ids セカンダリネットワーク ができあがる 300
    secondary-network-delete-complete --secondary-network-ids セカンダリネットワーク が消える 300
    secondary-subnet-create-complete --secondary-subnet-ids セカンダリサブネット ができあがる 300
    secondary-subnet-delete-complete --secondary-subnet-ids セカンダリサブネット が消える 300
  `.trim().split('\n')) {
    const m = /^\s*(\S+) (\S+) (.+?) ([がのを].*?)(?: (\d+))?$/.exec(line);
    EC2_WAIT[m[1]] = awsWait(m[2], m[3], m[4], m[5] ? Number(m[5]) : 600);
  }
  add('aws', { noDashValue: true, fail: awsFail, also: '--dryrun --exclude --include --profile --region --query --output', cat: 'dev', noman: true, globalAnywhere: true, sum: 'Amazon Web Services（AWS）のサーバーやファイルなどを、調べたり、作ったり、変えたりする', args: '', opts: AWS_G, subs: {
    configure: { sum: 'つなぐための設定（キーや地域）を決める', args: '', subs: { list: '今の設定を表示する', get: { sum: '設定の値を 1 つ表示する', given: ['設定 {1} の値を表示する'], args: '名前', does: 'read' }, set: { sum: '設定の値を 1 つ決める', given: ['設定 {1} を決める', '設定 {1} を {2} にする'], args: '名前 値', does: 'change' }, 'list-profiles': '設定の名前の一覧を表示する', sso: 'SSO でログインするための設定を決める' } },
    sso: { sum: 'SSO でログインしたり、ログアウトしたりする', args: '', subs: { login: 'ブラウザで SSO にログインする', logout: 'SSO からログアウトする' } },
    s3: { sum: 'S3（ファイルの置き場所）の中を調べたり、ファイルをコピーしたり、消したりする', args: '', subs: {
      ls: { also: '--human-readable --summarize', sum: 'バケットやファイルの一覧を表示する', args: '場所?', opts: '* --recursive | 中身をすべて表示する\n* --human-readable | 見やすい単位で表示する\n* --summarize | 数と大きさの合計も表示する', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => { const w = info.operands[0] && info.operands[0].word; return w && !w.dynamic && /^\.{1,2}(?:\/|$)/.test(w.value) ? `${C(w.text)} は、S3 の場所として正しくないので、エラーになり、何も表示しない` : awsFail(info, C); }, say: (x) => (x.args.length && !/^[/~]/.test(x.rawArg(0)) ? `${s3Where(x, 0, true)} ${/^(?:s3:\/\/)?(?!s3:)[^/]+\/.*[^/]$/.test(x.rawArg(0)) ? `で始まる${x.has('--recursive') ? 'ファイルを、奥のものまですべて' : 'ものの一覧を'}` : `の中${x.has('--recursive') ? 'にあるファイルを、奥のものまですべて' : 'の一覧を'}`}表示する` : 'S3 のバケットの一覧を表示する') },
      cp: { fail: s3Fail, also: S3_ALSO, sum: 'S3 と手元の間などで、ファイルをコピーする', args: 'コピー元 コピー先', opts: `* --recursive | 中身をすべてコピーする\n${AWS_S3}`, say: (x) => (x.args.length === 2 ? `${s3Where(x, 0)} を ${s3Where(x, 1)} へ${x.has('--recursive') ? '、中身ごと' : ''}コピーする` : null) },
      mv: { fail: s3Fail, also: S3_ALSO, sum: 'S3 と手元の間などで、ファイルを移動する', args: '移動元 移動先', opts: `* --recursive | 中身をすべて移動する\n${AWS_S3}`, say: (x) => (x.args.length === 2 ? `${s3Where(x, 0)} を ${s3Where(x, 1)} へ${x.has('--recursive') ? '、中身ごと' : ''}移動する` : null) },
      sync: { fail: s3Fail, also: S3_ALSO, sum: 'S3 と手元の間などで、違うファイルだけをコピーして同じ内容にそろえる', args: 'コピー元 コピー先', opts: `* --delete | 元にないファイルを先から消す\n--size-only | 大きさだけで違うかを決める\n--exact-timestamps | 日時がまったく同じでなければコピーする\n${AWS_S3}`, say: (x) => (x.args.length === 2 ? `${s3Where(x, 0)} から ${s3Where(x, 1)} へ、違うファイルだけをコピーする${x.has('--delete') ? '。元にないファイルは先から消す' : ''}` : null) },
      rm: { fail: s3Fail, sum: 'S3 のファイルを消す', args: '場所', opts: '* --recursive | 中身をすべて消す\n* --dryrun | 実際には消さずに、することだけを表示する\n* --exclude =パターン:pattern | {v} に合うものを除く\n* --include =パターン:pattern | 除いたもののうち、{v} に合うものは含める\n--quiet | 表示しない', say: (x) => (x.args.length ? `${s3Where(x, 0)} ${x.has('--recursive') ? 'の中身をすべて' : 'を'}消す` : null) },
      mb: { fail: s3Fail, sum: 'S3 のバケットを作る', given: ['S3 のバケット {1} を作る'], args: '場所' },
      rb: { fail: s3Fail, sum: 'S3 のバケットを消す', given: ['S3 のバケット {1} を消す'], args: '場所', opts: '* --force | 中のファイルもすべて消す' },
      presign: { sum: 'しばらくの間だけ、誰でもファイルを取れる URL を作る', given: ['しばらくの間だけ、誰でも {1} を取れる URL を作る'], args: '場所', opts: '* --expires-in =秒数:num | {v} 秒の間だけ使えるようにする' },
    } },
    sts: { sum: '誰としてつないでいるかを調べたり、別の権限に切り替えたりする', args: '', subs: { 'get-caller-identity': '今、どのアカウントの誰としてつないでいるかを表示する', 'assume-role': { sum: '別の役割（ロール）の権限を借りる', args: '', opts: '--role-arn =役割 | 役割 {v} の権限を借りる\n--role-session-name =名前 | 記録に残す名前を {v} にする\n--duration-seconds =秒数:num | {v} 秒の間だけ使えるようにする' } } },
    ec2: { sum: 'EC2（仮想マシン）を、調べたり、起動したり、止めたり、消したりする', args: '', subs: {
      'describe-instances': { emptyOk: true, many: ['--filters', '--instance-ids'], also: '--filters --instance-ids', sum: '仮想マシンの一覧と詳しい情報を表示する', args: '', opts: '--filters =条件 | {v} に合うものだけを表示する\n* --instance-ids =番号 | {v} だけを表示する' },
      wait: { sum: '決めた状態になるまで待つ', args: '', subs: {
        ...EC2_WAIT,
      } },
      'start-instances': { sum: '止めてある仮想マシンを起動する', args: 'ほかの番号*', opts: '* --instance-ids =番号 | {v} を起動する', say: (x) => ec2(x, '起動する') },
      'stop-instances': { sum: '仮想マシンを止める', args: 'ほかの番号*', opts: '* --instance-ids =番号 | {v} を止める', say: (x) => ec2(x, '止める') },
      'reboot-instances': { sum: '仮想マシンを再起動する', args: 'ほかの番号*', opts: '* --instance-ids =番号 | {v} を再起動する', say: (x) => ec2(x, '再起動する') },
      'terminate-instances': { sum: '仮想マシンを消す', args: 'ほかの番号*', opts: '* --instance-ids =番号 | {v} を消す', say: (x) => ec2(x, '消す') },
      'describe-security-groups': { emptyOk: true, also: '--filters --group-ids', many: ['--filters', '--group-ids'], sum: 'セキュリティグループ（通信を許すルール）を表示する', args: '', opts: '* --group-ids =番号 | {v} だけを表示する' },
    } },
    cloudformation: { sum: 'CloudFormation（設定のとおりに、AWS のものをまとめて作る仕組み）を使う', args: '', subs: {
      deploy: { many: ['--parameter-overrides', '--capabilities', '--tags'], also: '--stack-name --template-file', sum: '設定（テンプレート）のとおりに、AWS のものをまとめて作るか、変える', args: '', opts: '* --template-file =ファイル:path | 設定は {v} を使う\n* --stack-name =名前 | まとまり（スタック）の名前は {v} とする\n* --parameter-overrides =値 | 設定の中の値を {v} にする\n* --capabilities =許可 | {v} を許す（権限を作るときに要る）\n* --no-execute-changeset | 実際には変えずに、変わる所の一覧だけを作る\n--s3-bucket =名前 | 大きい設定を、バケット {v} に置く\n--no-fail-on-empty-changeset | 変わる所がなくても、失敗としない\n--role-arn =役割 | 役割 {v} の権限で行う\n--tags =目印 | 目印 {v} を付ける' },
      package: { also: '--template-file --s3-bucket --output-template-file', sum: '設定（テンプレート）が使う手元のファイルを S3 に置いて、公開できる設定を作る', args: '', opts: '* --template-file =ファイル:path | 設定は {v} を使う\n* --s3-bucket =名前 | ファイルをバケット {v} に置く\n* --output-template-file =ファイル:path | できた設定を {v} に書き込む\n--s3-prefix =名前 | 置くときの名前の始まりを {v} にする' },
    } },
    ssm: { sum: 'Systems Manager で、マシンにつないだり、設定の値を調べたり、変えたりする', args: '', subs: {
      'start-session': { fail: ssmFail, sum: 'SSH を使わずに、仮想マシンにつないで操作できるようにする', args: '', opts: '* --target =番号 | {v} につなぐ\n--document-name =名前 | {v} のルールでつなぐ（ポートの転送など）\n--parameters =値 | つなぐときの設定を {v} にする', say: (x) => (ssmForward(x) || (x.has('--target') ? `SSH を使わずに、${x.val('--target')} につないで${x.has('--document-name') ? `、${x.val('--document-name')} のルールで使えるようにする` : '操作できるようにする'}` : null)) },
      'send-command': { also: '--document-name --instance-ids --targets --parameters --comment', many: ['--instance-ids', '--targets'], sum: 'たくさんのマシンで、まとめてコマンドを動かす', args: '', opts: '* --document-name =名前 | {v} のルールで動かす（AWS-RunShellScript なら、シェルのコマンド）\n* --instance-ids =番号 | {v} で動かす\n* --targets =条件 | {v} に合うマシンで動かす\n* --parameters =値 | 動かすコマンドなどを {v} にする\n--comment =文 | 説明の文を {v} にする', say: (x) => {
        const list = root.AwsCheck.commandsOf(x.raw('--parameters'));
        const where = x.has('--instance-ids') ? `仮想マシン ${x.join(x.vals('--instance-ids'))} で` : x.has('--targets') ? `条件 ${x.join(x.vals('--targets'))} に合う、すべてのマシンで` : '';
        const what = list ? `${list.slice(0, 3).map((v) => x.code(v)).join('、')}${list.length > 3 ? ` など ${list.length} 個` : ''}` : '';
        if (!where && !what) return null;
        return root.AwsCheck.isShell(x.raw('--document-name')) ? `${where ? `${where}、` : 'マシンに送って、'}${what ? `${what} を` : 'シェルのコマンドを'}動かす` : `${where ? `${where}、` : ''}${x.has('--document-name') ? `${x.val('--document-name')} のルールで、` : ''}コマンド${what ? ` ${what} ` : ''}を動かす`;
      } },
      'get-parameter': { sum: '保存した設定の値を表示する', args: '', opts: '* --name =名前 | {v} の値を表示する\n* --with-decryption | 暗号化した値を、元に戻して表示する' },
      'put-parameter': { sum: '設定の値を保存する', args: '', opts: '* --name =名前 | 名前を {v} にする\n* --value =値 | 値を {v} にする\n* --type =種類{String:文字;SecureString:暗号化する文字;StringList:一覧} | 種類を {v} にする\n* --overwrite | 今の値を置き換える' },
    } },
    logs: { sum: 'CloudWatch Logs のログを表示したり、ロググループを調べたり、変えたりする', args: '', subs: {
      tail: { also: '--filter-pattern', sum: 'ログを表示する', args: 'ロググループ', opts: '* --follow | 新しく出たログを表示し続ける\n* --since =時間:duration | {v} 前からのログを表示する（10m など）\n* --filter-pattern =パターン | {v} に合うものだけを表示する\n--format =形式 | {v} の形式で表示する', say: (x) => (x.args.length ? `ロググループ ${x.arg(0)} の${x.has('--since') ? `、${x.val('--since')} 前からの` : ''}ログを表示する${x.has('--follow') ? '。そのあとも、新しく出たログを表示し続ける（Ctrl+C で終わる）' : ''}` : null) },
      'describe-log-groups': { sum: 'ロググループ（ログをまとめる単位）の一覧を表示する', args: '', opts: '* --log-group-name-prefix =名前 | 名前が {v} で始まるものだけを表示する' },
    } },
    ecr: { sum: 'ECR（コンテナのイメージの置き場所）を、調べたり、変えたり、ログイン用のパスワードをもらったりする', args: '', subs: { 'get-login-password': 'docker login で使う、しばらくの間だけ使えるパスワードを表示する', 'describe-repositories': '置き場所の一覧を表示する' } },
    ecs: { sum: 'ECS（コンテナを動かすサービス）を、調べたり、設定を変えたりする', args: '', subs: {
      'list-clusters': 'クラスターの一覧を表示する',
      'list-services': { sum: 'サービスの一覧を表示する', args: '', opts: '* --cluster =名前 | クラスター {v} の中で行う' },
      'describe-services': { also: '--cluster --include', many: ['--services', '--include'], sum: 'サービスの詳しい情報を表示する', args: '', opts: '* --cluster =名前 | クラスター {v} の中で行う\n* --services =名前 | サービス {v} を表示する\n--include =項目{TAGS:タグ} | {v}も表示する', say: (x) => (x.has('--services') ? `サービス ${x.vals('--services').join('、')} の詳しい情報を表示する` : null) },
      'list-tasks': { also: '--cluster --service-name --desired-status', sum: 'タスク（コンテナの組）の一覧を表示する', args: '', opts: '* --cluster =名前 | クラスター {v} の中で行う\n* --service-name =名前 | サービス {v} のものだけを表示する\n--desired-status =状態{RUNNING:動いているもの;PENDING:動く準備をしているもの;STOPPED:止まったもの} | {v}だけを表示する' },
      'describe-tasks': { also: '--cluster --include', many: ['--tasks', '--include'], sum: 'タスク（コンテナの組）の詳しい情報を表示する', args: '', opts: '* --cluster =名前 | クラスター {v} の中で行う\n* --tasks =番号 | タスク {v} を表示する\n--include =項目{TAGS:タグ} | {v}も表示する', say: (x) => (x.has('--tasks') ? `タスク ${x.vals('--tasks').join('、')} の詳しい情報を表示する` : null) },
      'execute-command': { also: '--cluster --task --container --command --interactive', sum: '動いているコンテナの中で、コマンドを動かす', args: '', opts: '* --cluster =名前 | クラスター {v} の中で行う\n* --task =番号 | タスク {v} の中で動かす\n* --container =名前 | コンテナ {v} の中で動かす\n* --command =コマンド | {v} を動かす\n* --interactive | 打ったものを、そのまま渡せるようにする', say: (x) => (x.has('--command') ? `${x.has('--task') ? `タスク ${x.val('--task')} の` : ''}${x.has('--container') ? `コンテナ ${x.val('--container')}` : 'コンテナ'}の中で、${x.val('--command')} を動かす` : null) },
      'update-service': { also: '--cluster --task-definition', sum: 'サービスの設定を変える', args: '', opts: '* --cluster =名前 | クラスター {v} の中で行う\n* --service =名前 | サービス {v} に対して行う\n* --force-new-deployment | 設定が同じでも、新しく動かし直す\n* --desired-count =数:num | 動かす数を {v} にする\n--task-definition =名前 | {v} の設定で動かす', say: (x) => (x.has('--service') ? `サービス ${x.val('--service')} を${x.has('--desired-count') ? `、${x.val('--desired-count')} 個動かすように変える` : x.has('--force-new-deployment') ? '、設定はそのままで新しく動かし直す' : '変える'}` : null) },
      wait: { sum: '決めた状態になるまで待つ', args: '', subs: {
        'services-stable': awsWait('--services', 'サービス', 'の入れ替えが終わって落ち着く'),
        'services-inactive': awsWait('--services', 'サービス', 'が消える'),
        'tasks-running': awsWait('--tasks', 'タスク', 'が動き出す'),
        'tasks-stopped': awsWait('--tasks', 'タスク', 'が止まる'),
      } },
    } },
    rds: { sum: 'RDS（データベース）を、調べたり、作ったり、変えたりする', args: '', subs: { 'describe-db-instances': { sum: 'データベースの一覧と詳しい情報を表示する', args: '', opts: '* --db-instance-identifier =名前 | {v} だけを表示する' }, 'describe-db-clusters': { sum: 'データベースのクラスターの一覧と詳しい情報を表示する', args: '', opts: '* --db-cluster-identifier =名前 | {v} だけを表示する' } } },
    elasticache: { sum: 'ElastiCache（Redis や Valkey）を、調べたり、作ったり、変えたりする', args: '', subs: { 'describe-cache-clusters': { sum: 'キャッシュのクラスターの一覧と詳しい情報を表示する', args: '', opts: '* --cache-cluster-id =名前 | {v} だけを表示する\n* --show-cache-node-info | ノードごとの接続先も表示する' }, 'describe-replication-groups': { sum: 'レプリケーショングループ（主と複製のサーバーの組）の一覧と、接続先のアドレスなどを表示する', args: '', opts: '* --replication-group-id =名前 | {v} だけを表示する' } } },
    lambda: { sum: 'Lambda（関数）を、調べたり、動かしたり、変えたりする', args: '', subs: { 'list-functions': '関数の一覧を表示する', invoke: { sum: '関数を動かして、結果をファイルに書く', given: ['関数を動かして、結果を {1} に書く'], args: '結果のファイル:path', opts: '* --function-name =名前 | 関数 {v} を動かす\n* --payload =JSON | {v} を渡す\n--invocation-type =方法 | {v} の方法で動かす' } } },
    secretsmanager: { sum: 'Secrets Manager（パスワードなどの置き場所）の値を、表示したり、変えたりする', args: '', subs: { 'get-secret-value': { sum: '保存したパスワードなどの値を表示する', args: '', opts: '* --secret-id =名前 | {v} の値を表示する' }, 'list-secrets': '保存したものの名前の一覧を表示する' } },
  } });

  const TF_VAR = '* -var =名前=値 | 変数を {v} にする\n* -var-file =ファイル:path | 変数の値を {v} から読む\n* -target =対象 | {v} と、それに必要なものだけに絞る\n-replace =対象 | {v} を作り直す\n-refresh-only | 実際の状態を記録に反映するだけにする\n-refresh =値{true:調べる;false:調べない} | 先に実際の状態を調べるかを決める\n-parallelism =数:num | 同時に {v} 個まで進める\n-lock =値{true:取る;false:取らない} | ほかの人が同時に変えないように、ロックを取るかを決める\n-lock-timeout =時間 | ロックが取れるのを {v} まで待つ\n-input =値{true:聞く;false:聞かない} | 足りない値を聞くかを決める\n-no-color | 色を付けない\n-compact-warnings | 警告を短く表示する\n-json | JSON で表示する';

  add('terraform tofu', { also: '-target -var-file -chdir', cat: 'dev', noman: true, style: 'long', sum: '設定のファイルのとおりに、クラウドなどの環境を作る', args: '', opts: '* -chdir =場所:path | {v} に移ってから動かす', subs: {
    init: { sum: '使う部品（プロバイダーなど）を取ってきて、使えるようにする', style: 'long', args: '', opts: '* -upgrade | 部品をルールの中でいちばん新しい版にする\n* -reconfigure | 前の記録の置き場所の設定を使わずに、設定し直す\n-migrate-state | 記録を新しい置き場所に移す\n* -backend-config =設定 | 記録の置き場所の設定に {v} を加える\n-input =値{true:聞く;false:聞かない} | 足りない値を聞くかを決める\n-no-color | 色を付けない' },
    plan: { sum: '実際には変えずに、何が変わるかを表示する', style: 'long', args: '', opts: `* -out =ファイル:path | 変える内容（プラン）を {v} に保存する（apply に渡せる）\n* -destroy | すべて消すときに何が起きるかを表示する\n-detailed-exitcode | 変わるものがあれば、終了コードを 2 にする\n-generate-config-out =ファイル:path | 取り込むものの設定を {v} に作る\n${TF_VAR}` },
    apply: { sum: '設定のファイルのとおりに、環境を変える', style: 'long', args: '保存した計画:path?', opts: `* -auto-approve | 確かめずに進める\n-destroy | すべて消す\n${TF_VAR}`, say: (x) => (x.has('-destroy') ? '作ったものをすべて消す' : x.args.length ? `${x.arg(0)} に保存した計画のとおりに、確かめずに環境を変える` : `設定のファイルのとおりに、${x.has('-auto-approve') ? '確かめずに' : '確かめてから'}環境を変える`) },
    destroy: { also: '-auto-approve -var -var-file', say: (x) => (x.has('-target') ? `作ったもののうち、${x.vals('-target').join(' と ')} と、それに頼っているものを消す` : null), sum: '作ったものをすべて消す', style: 'long', args: '', opts: `* -auto-approve | 確かめずに進める\n${TF_VAR}` },
    fmt: { sum: '設定のファイルの字下げなどをそろえる（ファイルを直接書き換える）', given: ['{*} の字下げなどをそろえる（ファイルを直接書き換える）'], style: 'long', args: '場所:path*', opts: '* -recursive | 中のディレクトリも、すべて含める\n* -check | 変えずに、そろっているかだけを調べる\n* -diff | 違いを表示する' },
    validate: { sum: '設定のファイルに誤りがないかを調べる', style: 'long', args: '', opts: '-json | JSON で表示する' },
    show: { sum: '今の記録か、保存した計画の中身を表示する', given: ['{1} に保存した記録か、計画の中身を表示する'], style: 'long', args: 'ファイル:path?', opts: '* -json | JSON で表示する' },
    output: { sum: '出力として決めた値を表示する', given: ['出力として決めた値 {1} を表示する'], style: 'long', args: '名前?', opts: '* -json | JSON で表示する\n* -raw | 値だけをそのまま表示する' },
    import: { sum: 'すでにあるものを Terraform で扱えるように記録に加える', given: [null, 'すでにある {2} を、{1} として Terraform で扱えるように記録に加える'], style: 'long', args: '対象 番号', opts: TF_VAR },
    state: { sum: '環境の記録（state）を、調べたり、書き換えたりする', style: 'long', args: '', subs: { list: { sum: '記録にあるものの一覧を表示する', given: ['記録にあるもののうち、{*} の一覧を表示する'], args: '対象*' }, show: { sum: '記録にあるものの詳しい情報を表示する', given: ['記録にある {1} の詳しい情報を表示する'], args: '対象' }, mv: { sum: '記録の中での名前を変える', given: [null, '記録の中での名前を、{1} から {2} に変える'], args: '今の名前 新しい名前' }, rm: { sum: '記録から外す（実際のものは消えない）', given: ['{*} を記録から外す（実際のものは消えない）'], args: '対象+' }, pull: '記録の中身を表示する' } },
    workspace: { sum: '環境（ワークスペース）を切り替える', style: 'long', args: '', subs: { list: '環境の一覧を表示する', show: '今の環境の名前を表示する', select: { sum: '環境を切り替える', args: '名前' }, new: { sum: '環境を作って切り替える', args: '名前' }, delete: { sum: '環境を消す', args: '名前' } } },
    version: '版を表示する',
  } });

  const HELM_G = '* -n --namespace =名前空間 | 名前空間 {v} の中で行う\n--kube-context =名前 | 接続先を {v} にする\n--kubeconfig =ファイル:path | 接続先の設定を {v} から読む\n--debug | 途中でしていることも、細かく表示する';
  const HELM_V = '* -f --values =ファイル:path | 設定の値を {v} から読む\n* --set =名前=値 | 値を {v} にする\n--set-string =名前=値 | 値を文字として {v} にする\n--set-file =名前=ファイル | 値をファイルの中身にする（{v}）\n--set-json =名前=値 | 値を JSON で {v} にする\n* --version =版 | 版 {v} を使う\n--repo =場所 | {v} から取ってくる';
  const HELM_DO = `${HELM_V}\n* --create-namespace | 名前空間がなければ作る\n* --wait | 動き出すまで待つ\n--wait-for-jobs | 1 回だけの作業（Job）が終わるまで待つ\n* --atomic | 失敗したら、元に戻す\n* --timeout =時間:duration | 長くても {v} まで待つ\n* --dry-run [=方法] | 実際には変えずに試す\n--description =文 | 説明の文を {v} にする\n-o --output =形式 | {v} の形式で表示する`;
  add('helm', { globals: ' --burst-limit= --color= --colour= --content-cache= --kube-apiserver= --kube-as-group= --kube-as-user= --kube-ca-file= --kube-insecure-skip-tls-verify --kube-tls-server-name= --kube-token= --qps= --registry-config= --repository-cache= --repository-config= ', also: '-n --kube-context --dry-run -f --set --version --wait --atomic --timeout --create-namespace --reuse-values --reset-values --force --keep-history', cat: 'dev', noman: true, globalAnywhere: true, sum: 'Kubernetes に、アプリをまとめて入れる', args: '', opts: HELM_G, subs: {
    install: { sum: 'アプリを入れる', given: ['アプリを {1} の名前で入れる', 'チャート {2} のアプリを、{1} の名前で入れる'], args: '名前 チャート:path?', opts: `${HELM_DO}\n-g --generate-name | 名前を自動で決める` },
    upgrade: { sum: '入れたアプリを新しくする', args: '名前 チャート:path', opts: `* -i --install | まだ入れていなければ、入れる\n--reuse-values | 前の値を引き継ぐ\n--reset-values | 値をチャートの既定の値に戻す\n--force | 作り直して置き換える\n--cleanup-on-fail | 失敗したら、作ったものを消す\n--history-max =数:num | 記録を {v} 回分まで残す\n${HELM_DO}`, say: (x) => (x.args.length === 2 ? `${x.has('-i') ? `アプリ ${x.arg(0)} がまだなければ入れ、もうあれば新しくする` : `アプリ ${x.arg(0)} を新しくする`}（チャート（入れるものをまとめたもの） ${x.arg(1)} を使う）` : null) },
    'uninstall delete del un': { sum: '入れたアプリを消す', given: ['入れたアプリ {*} を消す'], args: '名前+', opts: '--keep-history | 記録は残す\n--wait | 消え終わるまで待つ\n--dry-run | 実際には変えずに試す' },
    rollback: { sum: 'アプリを前の状態に戻す', given: ['アプリ {1} を 1 つ前の状態に戻す', 'アプリ {1} を、{2} 回目の状態に戻す'], args: '名前 回?', opts: '--wait | 動き出すまで待つ\n--timeout =時間:duration | 長くても {v} まで待つ\n--dry-run | 実際には変えずに試す' },
    'list ls': { sum: '入れたアプリの一覧を表示する', args: '', opts: '* -A --all-namespaces | すべての名前空間に対して行う\n-a --all | 途中や失敗のものも表示する\n-o --output =形式 | {v} の形式で表示する\n-q --short | 名前だけを表示する' },
    status: { sum: '入れたアプリの様子を表示する', given: ['入れたアプリ {1} の様子を表示する'], args: '名前' },
    history: { sum: '入れたり新しくしたりした記録を表示する', given: ['アプリ {1} を入れたり新しくしたりした記録を表示する'], args: '名前' },
    template: { sum: '実際には入れずに、作られる設定のファイルを表示する', given: ['実際には入れずに、チャート {1} から作られる設定のファイルを表示する', '実際には入れずに、チャート {2} を {1} の名前で入れるときに作られる設定のファイルを表示する'], args: '名前 チャート:path?', opts: `${HELM_V}\n-s --show-only =ファイル | {v} の分だけを表示する` },
    lint: { sum: 'チャートに誤りがないかを調べる', given: ['チャート {*} に誤りがないかを調べる'], args: '場所:path*', opts: '-f --values =ファイル:path | 設定の値を {v} から読む\n--strict | 警告も誤りとみなす' },
    repo: { sum: 'チャートを取ってくるリポジトリを、調べたり、加えたり、外したりする', args: '', subs: { add: { sum: '場所を加える', given: ['チャートを取ってくるリポジトリを、{1} の名前で加える', 'チャートを取ってくるリポジトリ {2} を、{1} の名前で加える'], args: '名前 場所' }, update: { sum: 'リポジトリから、チャートの一覧を取り直す', given: ['リポジトリ {*} から、チャートの一覧を取り直す'], args: '名前*' }, list: 'チャートを取ってくるリポジトリの一覧を表示する', remove: { sum: 'チャートを取ってくるリポジトリを外す', given: ['チャートを取ってくるリポジトリ {*} を外す'], args: '名前+' } } },
    search: { sum: 'チャートを探す', args: '', subs: { repo: { sum: '加えてあるリポジトリから、チャートを探す', given: ['加えてあるリポジトリから、{1} を探す'], args: '言葉?', opts: '-l --versions | 前の版も表示する' }, hub: { sum: '公開されている一覧から探す', given: ['公開されている一覧から、{1} を探す'], args: '言葉?' } } },
    version: '版を表示する',
  } });

  // ---------- GitHub ----------

  const GH_R = '* -R --repo =リポジトリ | リポジトリ {v} の中で行う';
  const GH_OUT = '* --json =項目 | 項目 {v} を JSON で表示する\n* -q --jq =式:jq | JSON から {v} の結果だけを表示する\n-t --template =形式 | {v} の形式で表示する';
  const GH_WEB = '* -w --web | ブラウザで開く';
  const GH_TEXT = '* -t --title =題 | 題を {v} にする\n* -b --body =文 | 本文を {v} にする\n* -F --body-file =ファイル:path | 本文を {v} から読む\n* -l --label =名前 | ラベル {v} を付ける\n-a --assignee =ユーザー | 担当を {v} にする（@me で自分）\n-m --milestone =名前 | マイルストーンを {v} にする\n-p --project =名前 | プロジェクト {v} に加える';
  const GH_FIND = '* -s --state =状態{open:開いている;closed:閉じた;merged:取り込んだ;all:すべての} | {v}ものを表示する\n* -L --limit =件数:num | {v} 件まで表示する\n* -l --label =名前 | ラベル {v} が付いたものだけを表示する\n* -A --author =ユーザー | {v} が作ったものだけを表示する\n-a --assignee =ユーザー | 担当が {v} のものだけを表示する\n-S --search =言葉 | {v} で探す';
  add('gh', { cat: 'dev', subMan: (n) => `gh-${n}`, sum: 'GitHub のプルリクエストや issue などを、調べたり、作ったり、変えたりする', args: '', opts: '', subs: {
    auth: { sum: 'GitHub にログインしたり、ログインの状態を調べたりする', args: '', subs: { login: { sum: 'GitHub にログインする', args: '', opts: '-w --web | ブラウザでログインする\n--with-token | トークンを標準入力から読む\n-h --hostname =ホスト:host | {v} にログインする' }, status: 'ログインの状態を表示する', logout: 'ログアウトする', token: '使っているトークンを表示する' } },
    repo: { sum: 'リポジトリを、調べたり、取ってきたり、作ったり、消したりする', args: '', subs: {
      clone: { sum: 'リポジトリを手元にコピーする', given: ['リポジトリ {1} を手元にコピーする', 'リポジトリ {1} を、手元の {2} にコピーする'], args: 'リポジトリ 場所:path?' },
      create: { sum: 'リポジトリを作る', args: '名前?', opts: '* --public | 誰でも見えるようにする\n* --private | 決めた人だけに見えるようにする\n--internal | 組織の中だけに見えるようにする\n* --source =場所:path | 手元の {v} から作る\n* --push | 手元のコミットを送る\n-c --clone | 作ったあとで、手元にコピーを作る\n-d --description =文 | 説明の文を {v} にする\n-r --remote =名前 | 送り先の名前を {v} にする' },
      view: { sum: 'リポジトリの説明を表示する', args: 'リポジトリ?', opts: `${GH_WEB}\n${GH_OUT}\n-b --branch =ブランチ | ブランチ {v} を表示する` },
      list: { sum: 'リポジトリの一覧を表示する', given: ['{1} のリポジトリの一覧を表示する'], args: '持ち主?', opts: '* -L --limit =件数:num | {v} 件まで表示する\n--json =項目 | 項目 {v} を JSON で表示する' },
      fork: { sum: 'リポジトリをフォークする（自分の GitHub にコピーを作る）', args: 'リポジトリ?', opts: '--clone | 手元にもコピーを作る' },
      delete: { sum: 'リポジトリを消す', args: 'リポジトリ?', opts: '--yes | 確かめずに進める' },
    } },
    pr: { sum: 'プルリクエストを、調べたり、作ったり、マージしたりする', args: '', subs: {
      create: { sum: 'プルリクエストを作る', args: '', opts: `* -f --fill | 題と本文をコミットの内容から決める\n* -B --base =ブランチ | 取り込む先を {v} にする\n-H --head =ブランチ | 送るブランチを {v} にする\n* -d --draft | 下書きとして作る\n-r --reviewer =ユーザー | {v} に確認を頼む\n${GH_WEB}\n${GH_TEXT}\n${GH_R}` },
      list: { sum: 'プルリクエストの一覧を表示する', args: '', opts: `${GH_FIND}\n-B --base =ブランチ | 取り込む先が {v} のものだけを表示する\n-H --head =ブランチ | 送ったブランチが {v} のものだけを表示する\n-d --draft | 下書きだけを表示する\n${GH_WEB}\n${GH_OUT}\n${GH_R}` },
      view: { sum: 'プルリクエストの内容を表示する', args: '番号?', opts: `* -c --comments | コメントも表示する\n${GH_WEB}\n${GH_OUT}\n${GH_R}` },
      diff: { sum: 'プルリクエストで変わる所を表示する', given: ['プルリクエスト {1} で変わる所を表示する'], args: '番号?', opts: `--name-only | ファイルの名前だけを表示する\n${GH_R}` },
      checkout: { sum: 'プルリクエストのブランチに、手元を切り替える', args: '番号', opts: `-b --branch =名前 | 手元のブランチの名前を {v} にする\n-f --force | 手元のブランチを相手に合わせて置き換える\n${GH_R}` },
      checks: { sum: 'プルリクエストの自動の確認（CI）の結果を表示する', args: '番号?', opts: `* --watch | 終わるまで表示し続ける\n${GH_R}` },
      merge: { sum: 'プルリクエストを取り込む', args: '番号?', opts: `* -s --squash | 1 つのコミットにまとめて取り込む\n* -m --merge | マージのコミットを作って取り込む\n* -r --rebase | コミットを並べ直して取り込む\n* -d --delete-branch | 取り込んだあとで、ブランチを消す\n--auto | ルールを満たしたら、自動で取り込む\n--admin | ルールを満たさなくても取り込む\n${GH_R}` },
      review: { sum: 'プルリクエストに、確認の結果を付ける', args: '番号?', opts: `-a --approve | 認める\n-r --request-changes | 直しを頼む\n-c --comment | コメントだけを付ける\n-b --body =文 | 本文を {v} にする\n${GH_R}` },
      comment: { sum: 'プルリクエストにコメントを付ける', args: '番号?', opts: `-b --body =文 | 本文を {v} にする\n-F --body-file =ファイル:path | 本文を {v} から読む\n${GH_R}` },
      close: { sum: 'プルリクエストを取り込まずに閉じる', args: '番号', opts: `-d --delete-branch | ブランチも消す\n${GH_R}` },
      status: '自分に関係するプルリクエストの様子を表示する',
    } },
    issue: { sum: 'Issue（課題）を、調べたり、作ったり、閉じたりする', args: '', subs: {
      create: { sum: '課題を作る', args: '', opts: `${GH_TEXT}\n${GH_WEB}\n${GH_R}` },
      list: { sum: '課題の一覧を表示する', args: '', opts: `${GH_FIND}\n${GH_WEB}\n${GH_OUT}\n${GH_R}` },
      view: { sum: '課題の内容を表示する', args: '番号', opts: `* -c --comments | コメントも表示する\n${GH_WEB}\n${GH_OUT}\n${GH_R}` },
      close: { sum: '課題を閉じる', args: '番号', opts: `-c --comment =文 | コメント {v} を付けて閉じる\n${GH_R}` },
      comment: { sum: '課題にコメントを付ける', args: '番号', opts: `-b --body =文 | 本文を {v} にする\n-F --body-file =ファイル:path | 本文を {v} から読む\n${GH_R}` },
    } },
    run: { sum: 'ワークフロー（GitHub Actions の自動の処理）の実行を、調べたり、やり直したり、止めたりする', args: '', subs: {
      list: { sum: 'ワークフローの実行の一覧を表示する', args: '', opts: `* -L --limit =件数:num | {v} 件まで表示する\n* -w --workflow =名前 | {v} の処理だけを表示する\n* -b --branch =ブランチ | ブランチ {v} のものだけを表示する\n-s --status =状態 | 状態が {v} のものだけを表示する\n${GH_OUT}\n${GH_R}` },
      view: { also: '-w', sum: 'ワークフローの結果を表示する', args: '実行の番号?', opts: `* --log | ログをすべて表示する\n* --log-failed | 失敗した所のログだけを表示する\n-j --job =番号 | 作業 {v} だけを表示する\n--exit-status | 失敗していたら、このコマンドも失敗にする\n${GH_WEB}\n${GH_OUT}\n${GH_R}`, say: (x) => `ワークフロー${x.args.length ? `の実行 ${x.arg(0)} ` : ''}の${x.has('--log-failed') ? '、失敗した所のログ' : x.has('--log') ? 'ログ' : '結果'}を表示する` },
      watch: { sum: 'ワークフローが終わるまで、様子を表示し続ける', given: ['ワークフローの実行 {1} が終わるまで、様子を表示し続ける'], args: '実行の番号?', opts: `--exit-status | 失敗したら、このコマンドも失敗にする\n-i --interval =秒数:num | {v} 秒ごとに調べる\n${GH_R}` },
      rerun: { sum: 'ワークフローをもう 1 回動かす', args: '実行の番号?', given: ['ワークフローの実行 {1} を、もう 1 回動かす'], opts: `* --failed | 失敗した作業だけを動かす\n${GH_R}` },
      cancel: { sum: 'ワークフローを途中で止める', args: '実行の番号?', given: ['ワークフローの実行 {1} を途中で止める'], opts: GH_R },
      download: { sum: 'ワークフローで作ったファイルを取ってくる', given: ['ワークフローの実行 {1} で作ったファイルを取ってくる'], args: '実行の番号?', opts: `-n --name =名前 | {v} だけを取ってくる\n-D --dir =場所:path | {v} に置く\n${GH_R}` },
    } },
    workflow: { sum: 'ワークフロー（自動の処理）の一覧を調べたり、動かしたりする', args: '', subs: { list: { sum: '設定の一覧を表示する', args: '', opts: GH_R }, run: { sum: 'ワークフローを手動で始める', args: '名前?', opts: `-r --ref =ブランチ | ブランチ {v} で動かす\n-f --raw-field =名前=値 | 値 {v} を渡す\n${GH_R}` } } },
    release: { sum: 'リリース（配る版）を、調べたり、作ったり、取ってきたりする', args: '', subs: {
      create: { sum: '配る版を作る', given: ['配る版を、{1} のタグで作る'], args: 'タグ? ファイル:path*', opts: `* -t --title =題 | 題を {v} にする\n* -n --notes =文 | 説明を {v} にする\n* --generate-notes | 説明を自動で作る\n-F --notes-file =ファイル:path | 説明を {v} から読む\n-d --draft | 下書きとして作る\n-p --prerelease | 試しの版とする\n--target =ブランチ | {v} から作る\n${GH_R}` },
      list: { sum: '配る版の一覧を表示する', args: '', opts: GH_R },
      view: { sum: '配る版の内容を表示する', given: ['タグ {1} の、配る版の内容を表示する'], args: 'タグ?', opts: `${GH_WEB}\n${GH_R}` },
      download: { sum: '配っているファイルを取ってくる', given: ['タグ {1} の版で、配っているファイルを取ってくる'], args: 'タグ?', opts: `-p --pattern =パターン:pattern | 名前が {v} に合うものだけを取ってくる\n-D --dir =場所:path | {v} に置く\n${GH_R}` },
    } },
    api: { given: ['GitHub の API {1} を直接使う'], sum: 'GitHub の API を直接使う', args: '場所', opts: '* -X --method =方法 | {v} で送る\n* -f --raw-field =名前=値 | 文字の値 {v} を送る\n* -F --field =名前=値 | 値 {v} を送る（数や true はその種類として送る）\n-H --header =ヘッダー | ヘッダー {v} を付ける\n* --paginate | 続きのページもすべて取ってくる\n* -q --jq =式:jq | 結果から {v} の部分だけを表示する\n--input =ファイル:path | 送る中身を {v} から読む\n-i --include | 応答のヘッダーも表示する\n--silent | 結果を表示しない' },
    browse: { sum: 'リポジトリをブラウザで開く', given: ['{1} をブラウザで開く'], args: '場所?', opts: GH_R },
  } });
})(typeof window !== 'undefined' ? window : globalThis);
