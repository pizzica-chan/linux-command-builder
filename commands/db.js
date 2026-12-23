/* コマンドの辞書: データベースと Java。書き方は base.js */
(function (root) {
  'use strict';
  const { add } = root.CommandDict;

  const MYSQL_CONNECT = `
      * -u --user =ユーザー | ユーザー {v} としてつなぐ
      * -p --password [=パスワード] | パスワード {v} でつなぐ（ほかの人に見られることがある）
      * -h --host =ホスト | サーバー {v} につなぐ
      * -P --port =ポート:num | ポート {v} につなぐ
      -S --socket =ファイル:path | ソケットのファイル {v} でつなぐ
      -C --compress | サーバーとの通信を圧縮する
      --protocol =方式 | {v} の方式でつなぐ
      --default-character-set =文字コード | 文字コードを {v} にする
      --defaults-file =ファイル:path | 設定を {v} だけから読む
      --defaults-extra-file =ファイル:path | いつもの設定ファイルに加えて、{v} も読む
      --login-path =名前 | 保存してあるつなぎ方 {v} を使う`;

  const at = (x) => (x.has('-h') ? `サーバー ${x.val('-h')} の ` : '');

  add('mysql', {
    cat: 'dev',
    sum: 'MySQL につないで、SQL を実行する',
    args: 'データベース?',
    shortOptional: ['-p'],
    opts: `${MYSQL_CONNECT}
      * -e --execute =SQL:sql | {v} を実行して終わる
      * -D --database =データベース | データベース {v} を使う
      * -N --skip-column-names | 列の名前を表示しない
      * -B --batch | 列をタブで区切り、1 件を 1 行で表示する
      -t --table | 表の形で表示する
      -E --vertical | 1 列を 1 行にして、縦に並べて表示する
      -s --silent | 表示を減らす
      -r --raw | 改行やタブを \\n や \\t に変えずに表示する（-B や -s と一緒に使う）
      -f --force | SQL がエラーになっても続ける
      -q --quick | 結果をためずに、受け取った順に表示する
      -A --no-auto-rehash | 名前の補完のための読み込みをしない（早く始まる）
      -U --safe-updates --i-am-a-dummy | キーを使う WHERE も LIMIT もない UPDATE と DELETE をエラーにする
      -H --html | HTML で表示する
      -X --xml | XML で表示する
      -w --wait | つながらないとき、やめずに待ってやり直す
      -v --verbose | 詳しい情報を表示する
      -V --version | 版を表示する`,
    say: (x) => {
      const db = x.val('-D') || x.arg(0);
      const where = `${at(x)}MySQL${db ? `（データベース ${db}）` : ''}`;
      if (x.has('-e')) return `${where} で ${x.val('-e')} を実行する`;
      if (x.stdin) return `${x.input}受け取った SQL を${where} で実行する`;
      return `${where} につなぐ`;
    },
  });

  add('mysqldump', {
    cat: 'dev',
    sum: 'MySQL のデータを、元に戻すための SQL として書き出す',
    args: (x) => (x.has('-A') ? '名前*' : x.has('-B') ? 'データベース+' : 'データベース テーブル*'),
    shortOptional: ['-p'],
    opts: `${MYSQL_CONNECT}
      * --single-transaction | 書き出す間もほかの処理を止めずに、始めた時点の内容で書き出す（InnoDB のテーブル）
      * -B --databases | 引数をすべてデータベースの名前とみなす（CREATE DATABASE と USE も書き出す）
      * -A --all-databases | すべてのデータベースを書き出す
      * -d --no-data | データは書き出さず、テーブルの定義だけにする
      * -t --no-create-info | テーブルの定義は書き出さず、データだけにする
      * -R --routines | ストアドプロシージャとファンクションも書き出す
      * --triggers | トリガーも書き出す（はじめからこの動き）
      * -E --events | イベント（決まった日時に動かす処理）も書き出す
      * -r --result-file =ファイル:path | 結果を {v} に書き込む
      -w --where =条件 | 条件 {v} に合う行だけを書き出す
      --ignore-table =データベース.テーブル | {v} を書き出さない
      -q --quick | 1 行ずつ取り出して、メモリにためない（はじめからこの動き）
      --opt | 速く書き出して速く戻すための、いつもの設定にする（はじめからこの動き）
      --skip-opt | --opt の設定をやめる
      --add-drop-table | テーブルを作る前に、今あるテーブルを消す文も書き出す（はじめからこの動き）
      -c --complete-insert | INSERT に列の名前も書く
      -n --no-create-db | CREATE DATABASE を書き出さない
      -y --no-tablespaces | テーブルスペースを作る文を書き出さない
      -l --lock-tables | 書き出す前に、データベースごとにテーブルをロックする
      -x --lock-all-tables | 書き出す間、すべてのテーブルをロックする
      --set-gtid-purged =値{ON;OFF;AUTO;COMMENTED} | レプリケーションの GTID の情報を書き出すかを {v} にする
      --hex-blob | バイナリの列を 16 進数で書き出す
      --compact | コメントなどを省いて、短く書き出す
      --tables | このあとの引数をテーブルの名前とみなす（-B を取り消す）
      -v --verbose | 詳しい情報を表示する
      -V --version | 版を表示する`,
    say: (x) => {
      const what = x.has('-A') ? 'すべてのデータベース' : x.has('-B') ? `データベース ${x.join(x.args)}` : x.args.length > 1 ? `データベース ${x.arg(0)} のテーブル ${x.join(x.args.slice(1))}` : x.args.length ? `データベース ${x.arg(0)}` : 'データベース';
      const only = x.has('-d') ? 'の、テーブルの定義だけ' : x.has('-t') ? 'の、データだけ' : '';
      return `${at(x)}${what}${only}を、SQL として書き出す${x.has('-r') ? `（${x.val('-r')} に書き込む）` : ''}`;
    },
  });

  add('redis-cli', {
    cat: 'dev',
    style: 'posix',
    sum: 'Redis につないで、Redis のコマンドを実行する',
    args: 'Redisのコマンド 引数*',
    noman: true,
    opts: `
      * -h =ホスト | サーバー {v} につなぐ（指定しないと 127.0.0.1）
      * -p =ポート:num | ポート {v} につなぐ（指定しないと 6379）
      * -a --pass =パスワード | パスワード {v} でつなぐ
      * --user =ユーザー | ユーザー {v} としてつなぐ（-a も要る）
      * -n =番号:num | {v} 番のデータベースを使う
      * -c | クラスターモードにする（別のノードへの案内に従って、つなぎ直す）
      * --tls | TLS で暗号化してつなぐ
      * --scan | SCAN を使って、キーの一覧を表示する
      * --pattern =パターン:pattern | --scan や --bigkeys のとき、{v} に合うキーだけを対象にする
      * --bigkeys | 要素の数が多いキーを探す
      --memkeys | メモリを多く使っているキーを探す
      --hotkeys | よく使われているキーを探す（maxmemory-policy が LFU のときだけ使える）
      --stat | メモリの使用量やつながっている数などを、表示し続ける
      --latency | 返事が来るまでの時間を測り続ける
      --latency-history | 返事が来るまでの時間を 15 秒ごとに区切って測り続ける（間隔は -i で変えられる）
      -r =回数 | 同じコマンドを {v} 回実行する
      -i =秒数 | -r のとき、{v} 秒ごとに実行する
      -x | 最後の引数を標準入力から読む
      -e | コマンドが失敗したら、終了コードで知らせる
      -s =ファイル:path | ソケットのファイル {v} でつなぐ
      -u =URI | {v} につなぐ（redis://ユーザー:パスワード@ホスト:ポート/番号 の形）
      --askpass | パスワードを打ち込むように求める
      --no-auth-warning | -a でパスワードを書いたときの警告を表示しない
      --raw | 結果を飾りを付けずに表示する
      --no-raw | 結果をいつも飾りを付けて表示する
      --csv | CSV の形で表示する
      --json | JSON の形で表示する
      --rdb =ファイル:path | サーバーのデータを RDB の形で取ってきて、{v} に書き込む
      --pipe | 標準入力から読んだ Redis の通信の形のデータをそのまま送る
      --eval =ファイル:path | {v} に書いた Lua のスクリプトを実行する
      --cacert =ファイル:path | サーバーの証明書を {v} の認証局で確かめる
      --cert =ファイル:path | クライアント証明書 {v} を使う
      --key =ファイル:path | クライアント証明書の秘密鍵 {v} を使う
      --sni =ホスト | TLS で、サーバーの名前として {v} を伝える
      --insecure | サーバーの証明書を確かめない（偽のサーバーでも気づけない）
      --verbose | 詳しい情報を表示する
      --version | 版を表示する
    `,
    extraOpts: { '--cluster': 'クラスターを管理する操作 {v} をする' },
    say: (x) => {
      const where = `${x.has('-h') ? `サーバー ${x.val('-h')} の ` : ''}Redis`;
      if (x.has('--scan')) return `${where} の、${x.has('--pattern') ? `${x.val('--pattern')} に合う` : ''}キーの一覧を表示する`;
      if (x.has('--bigkeys')) return `${where} で、要素の数が多いキーを探す`;
      if (x.has('--memkeys')) return `${where} で、メモリを多く使っているキーを探す`;
      if (x.has('--stat')) return `${where} のメモリの使用量などを表示し続ける`;
      if (x.has('--latency', '--latency-history')) return `${where} から返事が来るまでの時間を測り続ける`;
      if (x.args.length) return `${where} で ${x.words(x.args)} を実行する`;
      return `${where} につなぐ`;
    },
  });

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
})(typeof window !== 'undefined' ? window : globalThis);
