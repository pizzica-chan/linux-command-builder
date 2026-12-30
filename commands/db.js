/* コマンドの辞書: データベース。書き方は base.js */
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
      --defaults-extra-file =ファイル:path | 通常の設定ファイルに加えて、{v} も読む
      --login-path =名前 | 保存してあるつなぎ方 {v} を使う`;

  const at = (x) => (x.has('-h') ? `サーバー ${x.val('-h')} の ` : '');

  add('mysql mariadb', {
    modes: '--print-defaults',
    cat: 'db',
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
      -s --silent | 表の枠を付けずに、タブで区切って表示する
      -r --raw | 改行やタブを \\n や \\t に変えずに表示する（-B や -s と一緒に使う）
      -f --force | SQL がエラーになっても続ける
      -q --quick | 結果をメモリにためずに、受け取った順に表示する
      -A --no-auto-rehash | 名前の補完のための読み込みをしない（早く始まる）
      -U --safe-updates --i-am-a-dummy | キーを使う WHERE も LIMIT もない UPDATE と DELETE をエラーにする
      -H --html | HTML で表示する
      -X --xml | XML で表示する
      --pager [=コマンド:filter] | 結果を {v} に渡して、1 画面ずつ表示する
      -w --wait | つながらないとき、やめずに待ってやり直す
      -v --verbose | 実行する SQL も表示する
      -V --version | 版を表示する
    --auto-vertical-output | 結果が画面の幅に入らないときだけ、縦に並べて表示する
    --auto-rehash | テーブルや列の名前を、Tab で補えるようにする
    --binary-as-hex | バイナリの値を 16 進数で表示する
    --binary-mode | 改行（CR LF）やヌル文字を、そのまま扱う
    --bind-address =アドレス | 自分の側のアドレスを {v} にする
    --column-names | 結果に、列の名前を付ける（書かなくても同じ）
    --column-type-info | 列の型なども表示する
    -c --comments | SQL のコメントも、サーバーに送る
    --connect-expired-password | パスワードの期限が切れていても、変えるためにつなぐ
    --connect-timeout =秒数:num | {v} 秒でつながらなければ、あきらめる
    --defaults-group-suffix =文字 | 設定ファイルの、名前の終わりが {v} の組も読む
    --delimiter =記号 | 文の区切りを {v} にする
    --enable-cleartext-plugin | パスワードを、そのままの文字で送る方式を使えるようにする
    --get-server-public-key | パスワードを送るための公開鍵を、サーバーに頼む
    -i --ignore-spaces | 関数の名前の後ろの空白を無視する
    --init-command =SQL:sql | つないだあと、はじめに {v} を実行する
    --line-numbers | エラーに行番号を付ける（書かなくても同じ）
    -L --skip-line-numbers | エラーに行番号を付けない
    --max-allowed-packet =大きさ | 1 回にやり取りできる大きさを {v} までにする
    -b --no-beep | エラーのときに、音を鳴らさない
    --no-defaults | 設定ファイルを読まない
    -o --one-database | 選んだデータベースの文だけを実行する
    --print-defaults | 設定ファイルから読んだ値を表示する
    --prompt =文 | プロンプト（入力を待つときの文字）を {v} にする
    --reconnect | 接続が切れたら、自動でつなぎ直す
    --select-limit =行数:num | SELECT の結果を {v} 行までにする
    --show-warnings | 文ごとに、警告があれば表示する
    --sigint-ignore | Ctrl+C を無視する
    -j --syslog | 打った SQL を、システムのログにも残す
    --tee =ファイル:path | 画面に出たものを {v} にも書き足す
    --tls-version =版 | 使ってよい TLS の版を {v} にする
    -n --unbuffered | 1 つ終わるたびに、結果を出す
    -T --debug-info | 終わるときに、メモリや CPU の使用量などを表示する
    -G --named-commands | 名前で書いた命令を、どこでも使えるようにする
    --default-auth =方式 | 認証の方式を {v} にする
    --compression-algorithms =方式 | 圧縮の方式を {v} にする`,
    say: (x) => {
      const db = x.val('-D') || x.arg(0);
      const where = `${at(x)}MySQL${db ? `（データベース ${db}）` : ''}`;
      if (x.has('-e')) return `${where} で ${x.val('-e')} を実行する`;
      if (x.stdin) return `${x.input}受け取った SQL を${where} で実行する`;
      return `${where} につなぐ`;
    },
  });

  add('mysqldump', {
    also: '-T -F --delete-source-logs --xml --single-transaction',
    modes: '--print-defaults',
    cat: 'db',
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
      * --triggers | トリガーも書き出す（書かなくても同じ）
      * -E --events | イベント（決まった日時に動かす処理）も書き出す
      * -r --result-file =ファイル:path | 結果を {v} に書き込む
      -w --where =条件 | 条件 {v} に合う行だけを書き出す
      --ignore-table =データベース.テーブル | {v} を書き出さない
      -q --quick | 1 行ずつ取り出して、メモリにためない（書かなくても同じ）
      --opt | 速く書き出して速く戻すための設定を、まとめて使う（書かなくても同じ）
      --skip-opt | --opt の設定をやめる
      --add-drop-table | テーブルを作る前に、今あるテーブルを消す文も書き出す（書かなくても同じ）
      -c --complete-insert | INSERT に列の名前も書く
      -n --no-create-db | CREATE DATABASE を書き出さない
      -y --no-tablespaces | テーブルスペースを作る文を書き出さない
      -l --lock-tables | 書き出す前に、データベースごとにテーブルをロックする
      -x --lock-all-tables | 書き出す間、すべてのテーブルをロックする
      --set-gtid-purged =値{ON;OFF;AUTO;COMMENTED} | レプリケーションの GTID の情報を書き出すかを {v} にする
      --hex-blob | バイナリの列を 16 進数で書き出す
      --compact | コメントなどを省いて、短く書き出す
      --tables | このあとの引数をテーブルの名前とみなす（-B を取り消す）
      -v --verbose | 書き出しているテーブルなど、途中でしていることも表示する
      -V --version | 版を表示する
    --add-drop-database | CREATE DATABASE の前に、DROP DATABASE を書く
    --add-drop-trigger | CREATE TRIGGER の前に、DROP TRIGGER を書く
    --add-locks | テーブルごとに、LOCK TABLES で囲む
    --bind-address =アドレス | 自分の側のアドレスを {v} にする
    --column-statistics | 列の値の散らばりを調べる文も書く
    -i --comments | 版などの情報を、コメントで書く（書かなくても同じ）
    --skip-comments | 版などの情報を書かない
    --compatible =形式 | {v} でも読みやすい書き方にする
    -a --create-options | MySQL だけの設定も、CREATE TABLE に書く
    --delete-source-logs --delete-master-logs | 書き出したあとで、元のサーバーの変更の記録（バイナリログ）を消す
    -K --disable-keys | 入れ直すとき、索引をあとで作るようにする
    --dump-date | 書き出した日時を、コメントで書く
    --dump-replica --dump-slave [=値:num] | レプリカ（複製のサーバー）から書き出すとき、元のサーバーの位置も書き出す
    -e --extended-insert | 1 つの INSERT に、たくさんの行をまとめる
    --fields-terminated-by =文字 | -T のとき、列の区切りを {v} にする
    --fields-enclosed-by =文字 | -T のとき、値を {v} で囲む
    --fields-optionally-enclosed-by =文字 | -T のとき、文字の値だけを {v} で囲む
    --fields-escaped-by =文字 | -T のとき、特別な文字の前に {v} を付ける
    --lines-terminated-by =文字 | -T のとき、行の終わりを {v} にする
    -F --flush-logs | 始める前に、サーバーのログを新しいファイルに切り替える
    --flush-privileges | mysql データベースのあとに、権限を読み直す文を書く
    -f --force | エラーがあっても続ける
    --get-server-public-key | パスワードを送るための公開鍵を、サーバーに頼む
    --ignore-error =番号 | エラー {v} を無視する
    --insert-ignore | INSERT ではなく、INSERT IGNORE で書く
    --replace | INSERT ではなく、REPLACE で書く
    --log-error =ファイル:path | 警告とエラーを {v} に書き足す
    --source-data --master-data [=値:num] | 変更の記録（バイナリログ）の位置も書き出す（{v} が 2 ならコメントにする）
    --max-allowed-packet =大きさ | 1 回にやり取りできる大きさを {v} までにする
    --no-autocommit | テーブルごとに、1 つのトランザクション（全部成功するか、全部取り消すかの単位）で入れ直す形にする
    --no-defaults | 設定ファイルを読まない
    -N --no-set-names | 文字コードを決める文（SET NAMES）を書かない
    --order-by-primary | 主キーの順に書き出す
    -Q --quote-names | 名前をバッククォートで囲む（書かなくても同じ）
    --set-charset | 文字コードを決める文（SET NAMES）を書く（書かなくても同じ）
    -T --tab =場所:path | テーブルごとに、作り方の .sql と中身の .txt を {v} に作る
    --tz-utc | 日時を、協定世界時（UTC）で書き出す（書かなくても同じ）
    -X --xml | XML で書き出す
    -Y --all-tablespaces | テーブルスペース（テーブルを置く場所）を作る文もすべて書く
    --print-defaults | 設定ファイルから読んだ値を表示する`,
    say: (x) => {
      const what = x.has('-A') ? 'すべてのデータベース' : x.has('-B') ? `データベース ${x.join(x.args)}` : x.args.length > 1 ? `データベース ${x.arg(0)} のテーブル ${x.join(x.args.slice(1))}` : x.args.length ? `データベース ${x.arg(0)}` : 'データベース';
      const only = x.has('-d') ? 'の、テーブルの定義だけ' : x.has('-t') ? 'の、データだけ' : '';
      return `${at(x)}${what}${only}を、SQL として書き出す${x.has('-r') ? `（${x.val('-r')} に書き込む）` : ''}`;
    },
  });

  // Valkey は Redis から分かれたもので、使い方はほとんど同じ
  // 命令ごとの文。{1} は 1 つ目の引数、{*} は引数のすべて、{+} は 2 つ目以降のすべて
  const REDIS_SAY = {
    get: 'キー {1} の値を表示する',
    mget: 'キー {*} の値を表示する',
    set: 'キー {1} に {2} を入れる',
    mset: 'いくつものキーに、値をまとめて入れる',
    setnx: 'キー {1} がまだなければ、{2} を入れる',
    setex: 'キー {1} に {3} を入れ、{2} 秒後に消えるようにする',
    getset: 'キー {1} に {2} を入れ、前の値を表示する',
    getdel: 'キー {1} の値を表示して、キーを消す',
    append: 'キー {1} の値の後ろに {2} を加える',
    strlen: 'キー {1} の値の長さを表示する',
    incr: 'キー {1} の数を 1 増やす',
    decr: 'キー {1} の数を 1 減らす',
    incrby: 'キー {1} の数を {2} 増やす',
    decrby: 'キー {1} の数を {2} 減らす',
    del: 'キー {*} を消す',
    unlink: 'キー {*} を消す（中身はあとから片付ける）',
    exists: 'キー {*} があるかを調べる',
    type: 'キー {1} に入っている値の種類を表示する',
    ttl: 'キー {1} が消えるまでの秒数を表示する',
    pttl: 'キー {1} が消えるまでの時間をミリ秒で表示する',
    expire: 'キー {1} を {2} 秒後に消えるようにする',
    persist: 'キー {1} を、時間がたっても消えないようにする',
    rename: 'キー {1} の名前を {2} に変える',
    keys: '{1} に合うキーをすべて表示する',
    scan: 'キーの一覧を少しずつ表示する',
    dbsize: 'キーの数を表示する',
    randomkey: 'キーを 1 つ、ランダムに選んで表示する',
    flushdb: '今のデータベースのキーをすべて消す',
    flushall: 'すべてのデータベースのキーをすべて消す',
    hget: 'ハッシュ {1} の項目 {2} の値を表示する',
    hgetall: 'ハッシュ {1} の、すべての項目と値を表示する',
    hset: 'ハッシュ {1} の項目に、値を入れる',
    hdel: 'ハッシュ {1} から、項目 {+} を消す',
    hkeys: 'ハッシュ {1} の、項目の一覧を表示する',
    hvals: 'ハッシュ {1} の、値の一覧を表示する',
    hlen: 'ハッシュ {1} の、項目の数を表示する',
    hexists: 'ハッシュ {1} に、項目 {2} があるかを調べる',
    hincrby: 'ハッシュ {1} の項目 {2} の数を {3} 増やす',
    lpush: 'リスト {1} の先頭に、{+} を加える',
    rpush: 'リスト {1} の最後に、{+} を加える',
    lpop: 'リスト {1} の先頭から取り出す（リストからは消える）',
    rpop: 'リスト {1} の最後から取り出す（リストからは消える）',
    lrange: 'リスト {1} の、{2} 番から {3} 番までを表示する（0 が先頭、-1 が最後）',
    llen: 'リスト {1} の要素の数を表示する',
    sadd: 'セット {1} に、{+} を加える',
    srem: 'セット {1} から、{+} を消す',
    smembers: 'セット {1} の要素をすべて表示する',
    scard: 'セット {1} の要素の数を表示する',
    sismember: 'セット {1} に、{2} があるかを調べる',
    zadd: '点数で並ぶセット {1} に、点数と要素を加える',
    zrange: '点数で並ぶセット {1} の、{2} 番から {3} 番までを表示する（0 が先頭、-1 が最後）',
    zrem: '点数で並ぶセット {1} から、{+} を消す',
    zcard: '点数で並ぶセット {1} の要素の数を表示する',
    zscore: '点数で並ぶセット {1} の、要素 {2} の点数を表示する',
    ping: '返事があるかを調べる',
    info: 'サーバーの情報を表示する',
    monitor: 'サーバーが受け取った命令を、すべて表示し続ける',
    subscribe: 'チャンネル {*} に送られたメッセージを、受け取り続ける',
    publish: 'チャンネル {1} に {2} を送る',
    save: 'データをファイルに保存する（終わるまで、ほかの処理は待たされる）',
    bgsave: 'データを裏でファイルに保存する',
    lastsave: '最後にファイルに保存した日時を表示する',
    shutdown: 'サーバーを止める',
    role: 'サーバーの役割（プライマリか、レプリカか）を表示する',
    'config get': '設定 {1} の値を表示する',
    'config set': '設定 {1} を {2} に変える',
    'config rewrite': '今の設定を、設定ファイルに書き込む',
    'config resetstat': '数えた回数などを 0 に戻す',
    'client list': 'つないでいる相手の一覧を表示する',
    'slowlog get': '時間のかかった命令の記録を、新しい順に表示する',
    'slowlog len': '時間のかかった命令の記録の数を表示する',
    'slowlog reset': '時間のかかった命令の記録を消す',
    'memory usage': 'キー {1} が使っているメモリの量を表示する',
    'object encoding': 'キー {1} の、中での持ち方を表示する',
    'cluster info': 'クラスターの状態を表示する',
    'cluster nodes': 'クラスターのマシンの一覧を表示する',
  };
  // redis-cli の引数に書いた命令を文にする。引数の数が文と合わないときは null
  const redisSay = (/** @type {any} */ x) => {
    const one = (x.rawArg(0) || '').toLowerCase();
    const two = `${one} ${(x.rawArg(1) || '').toLowerCase()}`;
    const key = REDIS_SAY[two] ? two : one;
    const text = Object.prototype.hasOwnProperty.call(REDIS_SAY, key) ? REDIS_SAY[key] : '';
    const rest = x.args.slice(key === two ? 2 : 1);
    if (!text || rest.some((/** @type {string} */ a) => a === undefined)) return null;
    if (!rest.length && x.passed && /^キー \{[1*]\} /.test(text)) return `受け取った${text.replace(/ \{[1*]\} /, '')}`;
    const holes = text.match(/\{.\}/g) || [];
    const need = holes.some((h) => h === '{+}') ? 2 : holes.length;
    if (rest.length < need) return null;
    // あとに付ける指定を文に出していないときは、付けたことだけを書く
    const known = holes.some((h) => /[*+]/.test(h)) || /まとめて|ハッシュ \{1\} の項目に|点数と要素/.test(text);
    if (key === 'set' && rest.length > 2) {
      const opt = x.texts.slice(3).map((/** @type {ShellWord} */ w) => w.value.toUpperCase());
      const ex = /^(?:EX|PX)$/.test(opt[0]) && rest[3] ? `、${rest[3]} ${opt[0] === 'EX' ? '秒' : 'ミリ秒'}後に消えるようにする` : '';
      const nx = opt.includes('NX') ? '（まだキーがないときだけ）' : opt.includes('XX') ? '（もうキーがあるときだけ）' : '';
      return `キー ${rest[0]} に ${rest[1]} を入れ${ex || 'る'}${nx}`;
    }
    if (key === 'info' && rest.length) return `サーバーの情報のうち、${x.join(rest)} の部分を表示する`;
    if (key === 'slowlog get' && rest.length === 1) return `時間のかかった命令の記録を、新しい順に ${rest[0]} 件まで表示する`;
    const said = text.replace(/\{(.)\}/g, (/** @type {string} */ _, /** @type {string} */ k) => (k === '*' ? x.join(rest) : k === '+' ? x.join(rest.slice(1)) : rest[+k - 1]));
    return !known && rest.length > need ? `${said}（付けた指定は ${x.join(rest.slice(need))}）` : said;
  };
  // 命令のあとの引数が、キー、値などのどれかを、命令の文から決める
  const redisRole = (/** @type {string} */ v, /** @type {any} */ C, /** @type {number} */ k, /** @type {string[]} */ all) => {
    if (!k) return null;
    const one = (all[0] || '').toLowerCase();
    const two = `${one} ${(all[1] || '').toLowerCase()}`;
    if (REDIS_SAY[two] && k === 1) return '命令の続き';
    const text = REDIS_SAY[two] || (Object.prototype.hasOwnProperty.call(REDIS_SAY, one) ? REDIS_SAY[one] : '');
    const n = k - (REDIS_SAY[two] ? 1 : 0);
    if (one === 'info') return '表示する部分';
    if (two === 'slowlog get') return '表示する件数';
    const m = new RegExp(`([^ 。、（]*) ?\\{(?:${n}|\\*${n > 1 ? '|\\+' : ''})\\}`).exec(text);
    if (!m) return one === 'set' ? (/^(?:ex|px)$/i.test(v) ? '消えるまでの時間を付ける指定' : /^(?:ex|px)$/i.test(all[k - 1]) ? '消えるまでの時間' : null) : null;
    return /キー$/.test(m[1]) ? 'キー' : /チャンネル$/.test(m[1]) ? 'チャンネル' : /設定$/.test(m[1]) ? '設定の名前' : /項目/.test(m[1]) ? '項目' : '値';
  };
  const redisLike = (NAME, OWN) => ({
    cat: 'db',
    style: 'posix',
    sum: `${NAME} につないで、${NAME} のコマンドを実行する`,
    args: `${NAME}のコマンド 引数*`,
    each: redisRole,
    noman: true,
    opts: `
      * -h =ホスト | サーバー {v} につなぐ（指定しないと 127.0.0.1）
      * -p =ポート:num | ポート {v} につなぐ（指定しないと 6379）
      * -a --pass =パスワード | パスワード {v} でつなぐ
      * --user =ユーザー | ユーザー {v} としてつなぐ（-a も必要）
      * -n =番号:num | {v} 番のデータベースを使う
      * -c | クラスターモードにする（別のノードへの案内に従って、つなぎ直す）
      * --tls | TLS で暗号化してつなぐ
      * --scan | SCAN を使って、キーの一覧を表示する
      * --pattern =パターン:pattern | --scan や --bigkeys のとき、{v} に合うキーだけに絞る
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
      -u =URI | {v} につなぐ（redis://ユーザー:パスワード@ホスト:ポート/番号 の形式）
      --askpass | パスワードを打ち込むように求める
      --no-auth-warning | -a でパスワードを書いたときの警告を表示しない
      --raw | 結果を飾りを付けずに表示する
      --no-raw | 結果をいつも飾りを付けて表示する
      --csv | CSV 形式で表示する
      --json | JSON 形式で表示する
      --rdb =ファイル:path | サーバーのデータを RDB 形式で取ってきて、{v} に書き込む
      --pipe | 標準入力から読んだ ${NAME} の通信の形のデータをそのまま送る
      --eval =ファイル:path | {v} に書いた Lua のスクリプトを実行する
      --cacert =ファイル:path | サーバーの証明書を {v} の認証局で確かめる
      --cert =ファイル:path | クライアント証明書 {v} を使う
      --key =ファイル:path | クライアント証明書の秘密鍵 {v} を使う
      --sni =ホスト | TLS で、サーバーの名前として {v} を伝える
      --insecure | サーバーの証明書を確かめない（偽のサーバーでも気づけない）
      --verbose | 書き出しているテーブルなど、途中でしていることも表示する
      --version | 版を表示する${OWN}
    `,
    extraOpts: { '--cluster': 'クラスターを管理する操作 {v} をする' },
    say: (x) => {
      const where = `${x.has('-h') ? `サーバー ${x.val('-h')} の ` : ''}${NAME}`;
      if (x.has('--scan')) return `${where} の、${x.has('--pattern') ? `${x.val('--pattern')} に合う` : ''}キーの一覧を表示する`;
      if (x.has('--bigkeys')) return `${where} で、要素の数が多いキーを探す`;
      if (x.has('--memkeys')) return `${where} で、メモリを多く使っているキーを探す`;
      if (x.has('--hotkeys')) return `${where} で、よく使われているキーを探す`;
      if (x.has('--rdb')) return `${where} のデータを、${x.val('--rdb')} に書き込む`;
      if (x.has('--stat')) return `${where} のメモリの使用量などを表示し続ける`;
      if (x.has('--latency', '--latency-history')) return `${where} から返事が来るまでの時間を測り続ける`;
      const said = redisSay(x);
      if (said) return `${where} で、${said}`;
      if (x.args.length) return `${where} で ${x.words(x.args)} を実行する`;
      return `${where} につなぐ`;
    },
  });
  add('redis-cli', redisLike('Redis', ''));
  add('valkey-cli', redisLike('Valkey', '\n      --count =個数:num | --scan や --bigkeys のとき、1 回に調べる目安を {v} 個にする（指定しないと 10）'));

  // mysqladmin の、後ろに値を 1 つ取る操作
  const WITH_ARG = /^(?:create|drop|kill|password)$/;
  add('mysqladmin', {
    cat: 'db',
    also: '-i -c',
    sum: 'MySQL のサーバーの状態を調べたり、止めたり、データベースを作ったりする',
    args: '操作 引数*',
    shortOptional: ['-p', '-w'],
    opts: `${MYSQL_CONNECT}
      * -i --sleep =秒数:num | {v} 秒ごとに繰り返す
      -c --count =回数:num | {v} 回だけ繰り返す（-i と一緒に使う）
      -r --relative | -i のとき、前の回との差を表示する
      -f --force | 確認せずに進める
      -s --silent | つながらないとき、メッセージを出さずに終わる
      -w --wait [=回数:num] | つながらないとき、やめずに待ってやり直す（{v} 回まで）
      -v --verbose | 途中でしていることも表示する
      -V --version | 版を表示する`,
    // ping status のように、操作を続けて書ける。書いてある操作の名前
    steps: (/** @type {string[]} */ words) => {
      const spec = root.CommandDict.get('mysqladmin');
      /** @type {string[]} */
      const list = [];
      for (let k = 0; k < words.length; k++) { list.push(root.CommandDict.opName(spec, words[k])); if (WITH_ARG.test(list[list.length - 1])) k++; }
      return list;
    },
    // 操作ごとの文。words.js にまとめてある。show は、引数を要約に入れる形にする
    told: (/** @type {string[]} */ words, /** @type {(k: number) => string} */ show) => {
      const spec = root.CommandDict.get('mysqladmin');
      const list = [];
      for (let k = 0; k < words.length; k++) {
        const from = k;
        const op = root.CommandDict.opName(spec, words[k] || '');
        const own = WITH_ARG.test(op) && k + 1 < words.length ? show(++k) : '';
        const said = own ? { create: `データベース ${own} を作る`, drop: `データベース ${own} を、中のデータごと消す`, kill: `番号 ${own} の接続を切る`, password: `自分のパスワードを ${own} に変える` }[op] : (spec.words.map.get(op) || {}).desc;
        list.push({ op, known: Boolean(said), text: said || `${show(from)} を実行する` });
      }
      return list;
    },
    joined: (/** @type {any} */ x, /** @type {string[]} */ list) => `${at(x)}MySQL で、${list.join('。次に、')}`.replace(/MySQL で、サーバー(?=[がをの])/, 'MySQL '),
    say: (x) => {
      const spec = root.CommandDict.get('mysqladmin');
      const list = spec.told(x.args.map((/** @type {string} */ _, /** @type {number} */ k) => x.rawArg(k)), x.arg);
      return list.length && list[0].known ? spec.joined(x, list.map((/** @type {any} */ s) => s.text)) : null;
    },
  });

  // ---------- PostgreSQL ----------

  const PG_CONNECT = `
      * -h --host =ホスト | サーバー {v} につなぐ（/ で始まる値はソケットのあるディレクトリ）
      * -p --port =ポート:num | ポート {v} につなぐ（指定しないと 5432）
      * -U --username =ユーザー | ユーザー {v} としてつなぐ
      -w --no-password | パスワードを聞かない（必要なときは失敗する）
      -W --password | つなぐ前に、いつもパスワードを聞く`;
  const PG_PICK = `
      * -t --table =テーブル:pattern | テーブル {v} だけに絞る
      * -n --schema =スキーマ:pattern | スキーマ {v} だけに絞る
      * -s --schema-only | データは入れず、テーブルなどの定義だけにする
      * -a --data-only | 定義は入れず、データだけにする
      * -c --clean | 作る前に、今あるものを消す
      * -C --create | データベースそのものも作る
      --if-exists | -c で消すとき、なくてもエラーにしない
      -O --no-owner | 所有者を元のとおりに設定しない
      -x --no-privileges --no-acl | 権限（GRANT と REVOKE）を入れない
      -N --exclude-schema =スキーマ:pattern | スキーマ {v} を除く
      -j --jobs =数:num | 同時に {v} 個の処理で進める
      --disable-triggers | データを戻す間、トリガーを止める
      --role =ロール | つないだあと、ロール {v} に切り替える
      -v --verbose | 途中でしていることも表示する
      -V --version | 版を表示する`;
  const PG_FORMAT = '{c:pg_restore で戻す、圧縮した形;d:ディレクトリの形;t:tar の形式;p:SQL のテキストの形式}';
  /** @type {[RegExp, string][]} */
  const PG_META = [[/^\\d[tT]\+?$/, 'テーブルの一覧を表示する'], [/^\\d\+?$/, 'テーブルやビューの一覧を表示する'], [/^\\d\+?\s+\S/, 'テーブルなどの定義を表示する'], [/^\\l\+?\b/, 'データベースの一覧を表示する'], [/^\\d[ug]\+?$/, 'ユーザー（ロール）の一覧を表示する'], [/^\\dn\+?$/, 'スキーマの一覧を表示する'], [/^\\di\+?/, 'インデックスの一覧を表示する'], [/^\\dv\+?/, 'ビューの一覧を表示する'], [/^\\df\+?/, '関数の一覧を表示する'], [/^\\conninfo/, '今つないでいる相手を表示する'], [/^\\copy\b/, '手元のファイルとの間で、データをコピーする']];
  const pgWhere = (x, db) => `${at(x)}PostgreSQL${db ? `（データベース ${db}）` : ''}`;
  add('psql', {
    cat: 'db',
    sum: 'PostgreSQL につないで、SQL を実行する',
    args: (x) => (x.has('-d') ? 'ユーザー?' : 'データベース? ユーザー?'),
    opts: `${PG_CONNECT}
      * -d --dbname =データベース | データベース {v} につなぐ
      * -c --command =SQL:sql | {v} を実行して終わる
      * -f --file =ファイル:path | {v} に書いた SQL を実行して終わる
      * -l --list | データベースの一覧を表示して終わる
      * -t --tuples-only | 列の名前と件数を表示しない
      * -A --no-align | 桁をそろえずに表示する
      * --csv | CSV 形式で表示する
      * -x --expanded | 1 列を 1 行にして、縦に並べて表示する
      * -o --output =ファイル:path | 結果を {v} に書き込む
      * -v --set --variable =名前=値 | 変数 {v} を決める（ON_ERROR_STOP=1 で、エラーのときに止まる）
      -F --field-separator =文字 | -A のとき、列を {v} で区切る
      -R --record-separator =文字 | -A のとき、行を {v} で区切る
      -P --pset =設定 | 表示の設定 {v} を変える
      -1 --single-transaction | -c と -f の全体を 1 つのトランザクションで実行する
      -X --no-psqlrc | 自分用の設定ファイル（~/.psqlrc）を読まない
      -q --quiet | 案内を表示しない
      -a --echo-all | 読んだ行をすべて表示しながら実行する
      -e --echo-queries | 送った SQL も表示する
      -b --echo-errors | 失敗した SQL を表示する
      -E --echo-hidden | \\d などが中で使う SQL も表示する
      -L --log-file =ファイル:path | やり取りを {v} にも書き込む
      -H --html | HTML で表示する
      -s --single-step | SQL ごとに、実行してよいかを聞く
      -V --version | 版を表示する`,
    say: (x) => {
      const w = pgWhere(x, x.val('-d') || x.arg(0));
      const out = x.has('-o') ? `、結果を ${x.val('-o')} に書き込む` : '';
      if (x.has('-l')) return `${at(x)}PostgreSQL のデータベースの一覧を表示する`;
      const meta = x.opts('-c').length === 1 && PG_META.find(([re]) => re.test(x.raw('-c').trim()));
      if (meta) return `${w}に ${x.val('-c')} を送って、${meta[1]}`.replace(/^PostgreSQLに/, 'PostgreSQL に');
      if (x.has('-c')) return `${w} で ${x.vals('-c').join(' と ')} を実行${out ? `し${out}` : 'する'}`;
      if (x.has('-f')) return `${x.val('-f')} に書いた SQL を${w} で実行${out ? `し${out}` : 'する'}`;
      if (x.stdin) return `${x.input}受け取った SQL を${w} で実行${out ? `し${out}` : 'する'}`;
      return `${w} につなぐ`;
    },
  });
  add('pg_dump', {
    also: '-F -n -N -T -j -C -c --exclude-table-data -O -x',
    cat: 'db',
    sum: 'PostgreSQL のデータベースを 1 つ、あとで戻せる形で書き出す',
    args: (x) => (x.has('-d') ? '' : 'データベース?'),
    opts: `${PG_CONNECT}
      * -d --dbname =データベース | データベース {v} を書き出す
      * -f --file =ファイル:path | 結果を {v} に書き込む
      * -F --format =形${PG_FORMAT} | {v}で書き出す${PG_PICK.replace('今あるものを消す', '今あるものを消す文も書き出す').replace('データベースそのものも作る', 'データベースそのものを作る文も書き出す').replace('で進める', 'で進める（-Fd のときだけ）')}
      -T --exclude-table =テーブル:pattern | テーブル {v} を除く
      --exclude-table-data =テーブル:pattern | テーブル {v} は定義だけにする
      -Z --compress =圧縮 | {v} で圧縮する（0 から 9 の数か、gzip などの方式）
      --inserts | COPY の代わりに INSERT の文で書き出す
      --column-inserts --attribute-inserts | 列の名前を書いた INSERT の文で書き出す
      -E --encoding =文字コード | 文字コードを {v} にする`,
    say: (x) => {
      const db = x.val('-d') || x.arg(0);
      const only = x.has('-s') ? 'の、定義だけ' : x.has('-a') ? 'の、データだけ' : '';
      return `${at(x)}PostgreSQL のデータベース${db ? ` ${db}` : ''}${x.has('-t') ? ` のテーブル ${x.vals('-t').join(' と ')}` : ''}${only}を書き出す${x.has('-f') ? `（${x.val('-f')} に書き込む）` : ''}`;
    },
  });
  add('pg_dumpall', {
    cat: 'db',
    sum: 'PostgreSQL のすべてのデータベースをユーザーなどの情報も含めて SQL として書き出す',
    args: '',
    opts: `${PG_CONNECT}
      * -f --file =ファイル:path | 結果を {v} に書き込む
      * -g --globals-only | ユーザーなどの、全体で共通の情報だけを書き出す
      * -r --roles-only | ユーザー（ロール）だけを書き出す
      * -s --schema-only | データは入れず、定義だけにする
      -a --data-only | 定義は入れず、データだけにする
      -c --clean | 作る前に、今あるものを消す文も書き出す
      --exclude-database =データベース:pattern | データベース {v} を除く
      -V --version | 版を表示する`,
  });
  add('pg_restore', {
    also: '-t -T -I -n -N -P -a -s -j -C -O -x -1',
    cat: 'db',
    sum: 'pg_dump で書き出したファイル（SQL のテキストの形のほか）から、PostgreSQL のデータを戻す',
    args: 'ファイル:path?',
    opts: `${PG_CONNECT}
      * -d --dbname =データベース | データベース {v} に戻す
      * -l --list | データベースには戻さずに、ファイルの中身の一覧を表示する
      * -f --file =ファイル:path | データベースに入れる代わりに、SQL として {v} に書き込む
      -F --format =形式{c:pg_dump の -Fc の形式;d:ディレクトリの形;t:tar の形式} | {v}として読む（普通は自動で見分ける）${PG_PICK}
      -1 --single-transaction | 全体を 1 つのトランザクションで戻す（途中で失敗したら、すべて取り消す）
      -e --exit-on-error | エラーが出たら止まる
      -L --use-list =ファイル:path | {v} に書いた一覧のものだけをその順に戻す
      -I --index =名前 | インデックス {v} だけに絞る`,
    say: (x) => {
      const src = x.arg(0) || '標準入力';
      if (x.has('-l')) return `データベースには戻さずに、${src} の中身の一覧を表示する`;
      if (x.has('-d')) return `${src} の中身を${at(x)}PostgreSQL のデータベース ${x.val('-d')} に戻す${x.has('-c') ? '（今あるものは先に消す）' : ''}`;
      return `${src} の中身を SQL にして${x.has('-f') ? ` ${x.val('-f')} に書き込む` : '出力する'}`;
    },
  });
  add('createdb', { cat: 'db', sum: 'PostgreSQL のデータベースを作る', given: ['PostgreSQL にデータベース {1} を作る'], args: 'データベース? 説明?', opts: `${PG_CONNECT}\n* -O --owner =ユーザー | 持ち主を {v} にする\n* -E --encoding =文字コード | 文字コードを {v} にする\n* -T --template =データベース | {v} を元にして作る\n-l --locale =ロケール | 言語と地域の設定を {v} にする\n-e --echo | サーバーに送る文も表示する\n-V --version | 版を表示する` });
  add('dropdb', { cat: 'db', sum: 'PostgreSQL のデータベースを中のデータごと消す', given: ['PostgreSQL のデータベース {1} を中のデータごと消す'], args: 'データベース', opts: `${PG_CONNECT}\n* --if-exists | なくてもエラーにしない\n* -i --interactive | 消す前に確認する\n* -f --force | 使っている人の接続を切ってから消す\n-e --echo | サーバーに送る文も表示する\n-V --version | 版を表示する` });
  add('pg_isready', { say: (x) => `${x.has('-h') ? `サーバー ${x.val('-h')} の` : ''}${x.has('-p') ? `ポート ${x.val('-p')} の` : ''} PostgreSQL が、接続を受け付けているかを調べる`.trim(), cat: 'db', sum: 'PostgreSQL が接続を受け付けているかを調べる', args: '', opts: '* -h --host =ホスト | サーバー {v} を調べる\n* -p --port =ポート:num | ポート {v} を調べる\n-d --dbname =データベース | データベース {v} を指定する\n-U --username =ユーザー | ユーザー {v} を指定する\n-t --timeout =秒数:num | {v} 秒まで待つ（指定しないと 3 秒）\n-q --quiet | 結果を表示せず、終了コードだけで返す\n-V --version | 版を表示する' });

  // ---------- SQLite ----------

  /** @type {[RegExp, string][]} */
  const LITE_DOT = [[/^\.tables?\b/, 'テーブルの一覧を表示する'], [/^\.schema\b/, 'テーブルの定義を表示する'], [/^\.dump\b/, '中身を、元に戻すための SQL として書き出す'], [/^\.databases\b/, '開いているファイルの一覧を表示する'], [/^\.indexes\b|^\.indices\b/, 'インデックスの一覧を表示する'], [/^\.backup\b/, 'バックアップを別のファイルに取る'], [/^\.restore\b/, '中身をバックアップから戻す']];
  add('sqlite3', {
    cat: 'db',
    style: 'long',
    sum: 'SQLite のデータベース（1 つのファイル）を開いて、SQL を実行する',
    args: 'ファイル:path? SQL:sql*',
    opts: `
      * -header | 列の名前も表示する
      * -csv | CSV 形式で表示する
      * -json | JSON 形式で表示する
      * -column | 桁をそろえて表示する
      * -box | 罫線の付いた表で表示する
      * -line | 1 列を 1 行にして、縦に並べて表示する
      * -readonly | 読むだけで開く（書き込めないようにする）
      * -separator =文字 | 列を {v} で区切る
      * -cmd =コマンド | はじめに {v} を実行する
      -table | 表の形で表示する
      -markdown | Markdown の表で表示する
      -list | 列を区切りの文字でつなげて表示する（書かなくても同じ）
      -tabs | 列をタブで区切って表示する
      -html | HTML で表示する
      -noheader | 列の名前を表示しない
      -nullvalue =文字 | NULL を {v} と表示する
      -init =ファイル:path | はじめに {v} を読んで実行する
      -bail | エラーが出たら止まる
      -batch | 対話しない動きにする
      -echo | 実行する前に、SQL を表示する
      -version | 版を表示する
    `,
    say: (x) => {
      const file = x.arg(0) ? `SQLite のファイル ${x.arg(0)}` : 'SQLite の、メモリの上だけの一時的なデータベース';
      const dot = LITE_DOT.find(([re]) => re.test(x.rawArg(1) || ''));
      const save = /^\.backup\s+(?:main\s+)?(\S+)$/.exec(x.rawArg(1) || '');
      if (save) return `${file} のバックアップを、${x.code(save[1].replace(/^['"]|['"]$/g, ''))} に書き出す`;
      const table = /^\.(dump|schema)\s+([\w%]+)$/.exec(x.rawArg(1) || '');
      if (table) return `${file} の、テーブル ${x.code(table[2])} の${table[1] === 'dump' ? '中身を、元に戻すための SQL として書き出す' : '定義を表示する'}`;
      if (dot) return `${file} の${dot[1]}`;
      if (x.args.length > 1) return `${file} で ${x.join(x.args.slice(1))} を実行する`;
      if (x.stdin) return `${x.input}受け取った SQL を ${file} で実行する`;
      return x.has('-readonly') ? `${file} を、読むだけの形で開く` : `${file} を開く（なければ作る）`;
    },
  });

  // ---------- Oracle Database ----------

  add('exp expdp', { cat: 'db', noman: true, sum: 'Oracle Database のデータをファイルに書き出す', args: 'つなぎ方と名前=値*', opts: '', say: (x) => { const f = x.texts.map((w) => /^(?:file|dumpfile)=(.+)$/i.exec(w.text)).find(Boolean); return f ? `Oracle Database のデータをファイル ${x.code(f[1])} に書き出す` : null; } });
  add('imp impdp', { cat: 'db', noman: true, sum: 'ファイルに書き出したデータを Oracle Database に入れる', args: 'つなぎ方と名前=値*', opts: '', say: (x) => { const f = x.texts.map((w) => /^(?:file|dumpfile)=(.+)$/i.exec(w.text)).find(Boolean); return f ? `ファイル ${x.code(f[1])} のデータを Oracle Database に入れる` : null; } });
  add('sqlldr', { cat: 'db', noman: true, sum: 'ファイルのデータを Oracle Database のテーブルにまとめて入れる（SQL*Loader）', args: 'つなぎ方と名前=値*', opts: '' });
  add('sqlplus', {
    cat: 'db',
    style: 'long',
    noman: true,
    sum: 'Oracle Database につないで、SQL を実行する（SQL*Plus）',
    args: 'つなぎ方 役割やスクリプト*',
    opts: `
      * -S -s -SILENT -silent | はじめの案内やプロンプト（入力を待つときの文字）を表示しない
      * -L -l -LOGON -logon | ログインに失敗したら、聞き直さずに終わる
      * -M -m -MARKUP -markup =形式 | 結果を {v} の形式で出力する（"CSV ON" で CSV、"HTML ON" で HTML）
      -F -f -FAST -fast | スクリプトなどが速くなるように、設定をまとめて変える
      -R -r -RESTRICT -restrict =段階{1:少し;2:中くらい;3:いちばん強い} | OS のコマンドやファイルを扱う機能を制限する（強さは{v}）
      -C -c -COMPATIBILITY -compatibility =版 | 版 {v} と同じ動きにする
      -NOLOGINTIME -nologintime | 前にログインした日時を表示しない
      -V -v -VERSION -version | 版を表示する
      -H -h -HELP -help | 使い方を表示する
    `,
    say: (x) => {
      if (x.has('-V')) return 'SQL*Plus の版を表示する';
      if (x.has('-H')) return 'SQL*Plus の使い方を表示する';
      const words = x.args.map((_, k) => x.rawArg(k) || '');
      const script = words.findIndex((w) => w[0] === '@');
      const as = words.findIndex((w) => /^as$/i.test(w));
      const run = script >= 0 ? `、スクリプト ${x.arg(script).replace('@', '')} を実行する` : '';
      const first = words[0] || '';
      if (/^\/nolog$/i.test(first)) return `SQL*Plus をデータベースにつながずに始め${run || 'る'}`;
      const user = /^([^/@]*)/.exec(first)[1];
      const target = (/@(.+)$/.exec(first) || [])[1];
      const who = first === '/' ? 'OS のユーザーの認証で' : user && script !== 0 ? `ユーザー ${x.words([user])} として` : '';
      const role = as >= 0 && words[as + 1] ? `管理者の権限（${x.words([words[as + 1].toUpperCase()])}）で` : '';
      return `Oracle Database${target ? `（${x.words([target])}）` : ''} に${who ? ` ${who}` : ''}${role ? `、${role}` : ''}つな${run ? `ぎ${run}` : x.stdin ? `ぎ、${x.input}受け取った SQL を実行する` : 'ぐ'}`;
    },
  });

  // ---------- MongoDB ----------

  const MONGO_CONNECT = (short) => `
      * --host${short} =ホスト | サーバー {v} につなぐ（指定しないと localhost）
      * --port =ポート:num | ポート {v} につなぐ（指定しないと 27017）
      * -u --username =ユーザー | ユーザー {v} としてつなぐ
      * -p --password [=パスワード] | パスワード {v} でつなぐ（値を書かないと、聞いてくる）
      * --authenticationDatabase =データベース | ユーザーを登録したデータベースを {v} とする
      --authenticationMechanism =方式 | {v} の方式で認証する`;
  add('mongosh mongo', {
    cat: 'db',
    shortOptional: ['-p'],
    valueNext: ['-p', '--password'],
    noman: true,
    sum: 'MongoDB につないで、JavaScript の形のコマンドを実行する',
    args: '接続先やデータベース:url? ファイル:path*',
    opts: `${MONGO_CONNECT('')}
      * --eval =処理:code | {v} を実行して終わる
      * --quiet | はじめの案内を表示しない
      * -f --file =ファイル:path | {v} に書いた処理を実行する
      * --json [=形式]{canonical:型の情報を残した形;relaxed:読みやすい形} | --eval の結果を JSON で表示する
      * --tls | TLS で暗号化してつなぐ
      --tlsCAFile =ファイル:path | サーバーの証明書を {v} の認証局で確かめる
      --tlsCertificateKeyFile =ファイル:path | クライアントの証明書と秘密鍵として {v} を使う
      --tlsAllowInvalidCertificates | サーバーの証明書を確かめない（偽のサーバーでも気づけない）
      --nodb | データベースにつながずに始める
      --norc | 自分用の設定ファイル（~/.mongoshrc.js）を読まない
      --shell | --eval などのあと、終わらずに入力を待つ
      --verbose | 途中でしていることも表示する
      --version | 版を表示する`,
    say: (x) => {
      const where = `${x.has('--host') ? `サーバー ${x.val('--host')} の ` : ''}MongoDB${x.arg(0) ? `（${x.arg(0)}）` : ''}`;
      if (x.has('--version')) return 'mongosh の版を表示する';
      if (x.has('--eval')) return `${where} で ${x.vals('--eval').join(' と ')} を実行する`;
      if (x.has('-f')) return `${x.val('-f')} に書いた処理を${where} で実行する`;
      return `${where} につなぐ`;
    },
  });
  const MONGO_BASE = `${MONGO_CONNECT(' -h')}
      * --uri =接続先:url | {v} につなぐ（mongodb:// で始まる形）
      --config =ファイル:path | パスワードなどを {v} から読む
      --quiet | ログを表示しない
      -v --verbose | 途中でしていることも表示する
      --version | 版を表示する`;
  const MONGO_TOOL = `${MONGO_BASE}
      * -d --db =データベース | データベース {v} だけに絞る
      * -c --collection =コレクション | コレクション {v} だけに絞る
      * --gzip | gzip の圧縮を使う
      * --archive [=ファイル:path] | 1 つのファイル {v} にまとめる
      -j --numParallelCollections =数:num | 同時に {v} 個のコレクションを進める`;
  add('mongodump', {
    also: '-q --query --gzip --oplog --excludeCollection',
    cat: 'db',
    shortOptional: ['-p'],
    valueNext: ['-p', '--password'],
    noman: true,
    sum: 'MongoDB のデータを、あとで戻せる形で書き出す',
    args: '接続先:url?',
    opts: `${MONGO_TOOL}
      * -o --out =場所:path | ディレクトリ {v} に書き出す（指定しないと dump）
      * -q --query =条件 | 条件 {v} に合うものだけを書き出す（-c も必要）
      --excludeCollection =コレクション | コレクション {v} を除く
      --oplog | 書き出す間の変更も記録し、終わった時点の内容にそろえる`,
    say: (x) => `${x.has('--host') ? `サーバー ${x.val('--host')} の ` : ''}MongoDB の${x.has('-d') ? `データベース ${x.val('-d')}` : /^mongodb(?:\+srv)?:\/\/[^/]+\/([\w-]+)/.test(x.raw('--uri') || x.rawArg(0) || '') ? `データベース ${x.code((/^mongodb(?:\+srv)?:\/\/[^/]+\/([\w-]+)/.exec(x.raw('--uri') || x.rawArg(0) || '') || [])[1])}` : 'すべてのデータベース'}${x.has('-c') ? ` のコレクション ${x.val('-c')}` : ''} を${x.has('--archive') ? `${x.val('--archive') || '標準出力'} に` : x.has('-o') ? `${x.val('-o')} に` : 'ディレクトリ dump に'}書き出す`,
  });
  const MONGO_WHERE = (/** @type {any} */ x) => `${x.has('--host') ? `サーバー ${x.val('--host')} の ` : ''}MongoDB の${x.has('-d') ? `データベース ${x.val('-d')} の` : ''}`;
  add('mongoexport', {
    cat: 'db',
    shortOptional: ['-p'],
    valueNext: ['-p', '--password'],
    noman: true,
    sum: 'MongoDB のコレクションの中身を、JSON や CSV で書き出す',
    args: '接続先:url?',
    opts: `${MONGO_BASE}
      * -d --db =データベース | データベース {v} から書き出す
      * -c --collection =コレクション | コレクション {v} を書き出す
      * -o --out =ファイル:path | {v} に書き出す（指定しないと標準出力）
      * -q --query =条件 | 条件 {v} に合うものだけを書き出す
      * -f --fields =項目 | 項目 {v} だけを書き出す（CSV では必要）
      * --type =形式{json:JSON;csv:CSV} | {v} の形式で書き出す（書かないと JSON）
      --queryFile =ファイル:path | 条件を {v} から読む
      --fieldFile =ファイル:path | 書き出す項目の名前を {v} から読む
      --noHeaderLine | CSV に、項目の名前の行を付けない
      --jsonArray | 全体を 1 つの JSON の配列にする
      --jsonFormat =形式{relaxed:読みやすい形;canonical:型も残す形} | JSON を {v} で書き出す
      --pretty | JSON を、読みやすく字下げする
      --sort =順番 | {v} の順に並べる
      --limit =件数:num | {v} 件までにする
      --skip =件数:num | 最初の {v} 件を飛ばす`,
    say: (x) => (x.has('-c') ? `${MONGO_WHERE(x)}コレクション ${x.val('-c')} の中身を、${x.raw('--type') === 'csv' ? 'CSV' : 'JSON'} で${x.val('-o') ? ` ${x.val('-o')} に` : ''}書き出す${x.has('-q') ? `（条件 ${x.val('-q')} に合うものだけ）` : ''}` : null),
  });
  add('mongoimport', {
    cat: 'db',
    shortOptional: ['-p'],
    valueNext: ['-p', '--password'],
    noman: true,
    sum: 'JSON や CSV のファイルの中身を、MongoDB のコレクションに入れる',
    args: 'ファイル:path?',
    opts: `${MONGO_BASE}
      * -d --db =データベース | データベース {v} に入れる
      * -c --collection =コレクション | コレクション {v} に入れる（書かないと、ファイルの名前）
      * --file =ファイル:path | {v} を読む（指定しないと標準入力）
      * --type =形式{json:JSON;csv:CSV;tsv:タブ区切り} | {v} の形式として読む（書かないと JSON）
      * --headerline | CSV の最初の行を、項目の名前として使う
      * --drop | 入れる前に、同じ名前のコレクションを消す
      * --jsonArray | 全体が 1 つの JSON の配列になっているものを読む
      -f --fields =項目 | 項目の名前を、左の列から順に {v} とする
      --fieldFile =ファイル:path | 項目の名前を {v} から読む
      --mode =入れ方{insert:加える（もうあるものは飛ばす）;upsert:もうあるものは置き換える;merge:もうあるものに書き足す;delete:合うものを消す} | もうあるものの扱いを決める（{v}）
      --upsertFields =項目 | 項目 {v} が同じものを、もうあるものとみなす
      --ignoreBlanks | CSV の空の値は入れない
      --columnsHaveTypes | 項目の名前に書いた型として読む
      --stopOnError | エラーが出たら止まる
      --maintainInsertionOrder | ファイルに書いてある順に入れる
      -j --numInsertionWorkers =数:num | 同時に {v} 個に分けて入れる`,
    say: (x) => `${x.val('--file') || x.arg(0) || `${x.input}受け取ったもの`} の中身を、${MONGO_WHERE(x)}${x.has('-c') ? `コレクション ${x.val('-c')} ` : 'コレクション'}に入れる${x.has('--drop') ? '（同じ名前のコレクションは先に消す）' : ''}`.replace('受け取ったもの の中身', '受け取ったもの'),
  });
  add('mongorestore', {
    also: '--nsInclude --nsExclude --nsFrom --nsTo --gzip --oplogReplay',
    cat: 'db',
    shortOptional: ['-p'],
    valueNext: ['-p', '--password'],
    noman: true,
    sum: 'mongodump で書き出したデータを MongoDB に戻す',
    args: '戻す場所:path?',
    opts: `${MONGO_TOOL}
      * --drop | 戻す前に、同じ名前のコレクションを消す
      * --dryRun | データを入れずに、試すだけにする
      * --nsInclude =名前:pattern | {v} に合うもの（データベース.コレクション）だけを戻す
      --nsExclude =名前:pattern | {v} に合うものを除く
      --nsFrom =名前:pattern | --nsTo と一緒に使い、{v} の名前を変えて戻す
      --nsTo =名前:pattern | --nsFrom に合うものを {v} の名前で戻す
      --dir =場所:path | ディレクトリ {v} から戻す
      --stopOnError | エラーが出たら止まる
      --noIndexRestore | インデックスを戻さない
      --oplogReplay | 一緒に記録した変更も反映する`,
    say: (x) => `${x.has('--archive') ? x.val('--archive') || '標準入力' : x.val('--dir') || x.arg(0) || 'ディレクトリ dump'} のデータを${x.has('--host') ? `サーバー ${x.val('--host')} の ` : ''}MongoDB ${x.has('-d', '-c') ? 'の' : ''}${x.has('-d') ? `データベース ${x.val('-d')} ${x.has('-c') ? 'の' : ''}` : ''}${x.has('-c') ? `コレクション ${x.val('-c')} ` : ''}に${x.has('--dryRun') ? '戻せるかを試す（データは入れない）' : `戻す${x.has('--drop') ? '（同じ名前のコレクションは先に消す）' : ''}`}`,
  });

  add('mysqlimport', { cat: 'db', sum: 'ファイルのデータを MySQL のテーブルに入れる（ファイルの名前がテーブルの名前になる）', args: 'データベース ファイル:path+', shortOptional: ['-p'], opts: `${MYSQL_CONNECT}\n* -L --local | つないでいる側のファイルを読む\n* --fields-terminated-by =文字 | 列を {v} で区切る\n* --ignore-lines =行数:num | 始めの {v} 行を飛ばす\n-D --delete | 入れる前に、テーブルを空にする\n-r --replace | 同じキーの行を置き換える\n-i --ignore | 同じキーの行を飛ばす\n-c --columns =列 | 列を {v} の順とする` });
  add('mysqlbinlog', { cat: 'db', sum: 'MySQL の変更の記録（バイナリログ）を、読める形で表示する', given: ['MySQL の変更の記録（バイナリログ）{*} を、読める形で表示する'], args: 'ファイル:path+', shortOptional: ['-p'], opts: '* --start-datetime =日時 | {v} 以降を表示する\n* --stop-datetime =日時 | {v} より前までを表示する\n* -v --verbose | 行の変更を SQL 形式で表示する\n* -d --database =データベース | データベース {v} のものだけを表示する\n-j --start-position =位置:num | 位置 {v} から表示する\n--stop-position =位置:num | 位置 {v} までを表示する\n--base64-output =形式 | 読めない形の部分の扱いを {v} にする（DECODE-ROWS など）\n-R --read-from-remote-server | サーバーから読む\n-r --result-file =ファイル:path | 結果を {v} に書き込む\n-h --host =ホスト | サーバー {v} につなぐ\n-u --user =ユーザー | ユーザー {v} としてつなぐ\n-p --password [=パスワード] | パスワード {v} でつなぐ' });
  add('mysqlcheck', { say: (x) => { const t = x.has('-A') ? 'すべてのデータベースのテーブル' : x.args.length > 1 && !x.has('-B') ? `データベース ${x.arg(0)} のテーブル ${x.join(x.args.slice(1))}` : x.args.length ? `データベース ${x.join(x.args)} のテーブル` : 'MySQL のテーブル'; return x.has('-r') ? `${t}を直す` : x.has('-o') ? `${t}のすき間を詰める` : x.has('-a') ? `${t}の、速く探すための統計を取り直す` : `${t}が壊れていないかを調べる`; }, cat: 'db', sum: 'MySQL のテーブルを調べる。または、直す', args: 'データベース? テーブル*', shortOptional: ['-p'], opts: `${MYSQL_CONNECT}\n* -c --check | 壊れていないかを調べる（書かなくても同じ）\n* -a --analyze | 速く探すための統計を取り直す\n* -o --optimize | すき間を詰める\n* -r --repair | 直す\n* -A --all-databases | すべてのデータベースに対して行う\n-B --databases | 引数をすべてデータベースの名前とみなす` });
  add('redis-server', { cat: 'db', noman: true, sum: 'Redis のサーバーを動かす', given: ['設定ファイル {1} を使って、Redis のサーバーを動かす'], args: '設定ファイル:path?', style: 'posix', opts: '* --port =ポート:num | ポート {v} で待ち受ける\n* --daemonize =値{yes:裏で動かす;no:裏で動かさない} | {v}\n--requirepass =パスワード | パスワードを {v} にする\n--maxmemory =大きさ | 使うメモリを {v} までにする\n-v --version | 版を表示する' });
  add('redis-benchmark', { cat: 'db', noman: true, sum: 'Redis の速さを測る（つないだサーバーにデータを書き込む）', args: 'コマンド*', style: 'posix', opts: '* -h =ホスト | サーバー {v} につなぐ\n* -p =ポート:num | ポート {v} につなぐ\n* -c =数:num | 同時に {v} 本つなぐ\n* -n =回数:num | 全部で {v} 回送る\n* -t =種類 | {v} だけを測る（set,get など）\n* -q | 結果だけを短く表示する\n-d =大きさ:num | 値の大きさを {v} バイトにする\n-a =パスワード | パスワード {v} でつなぐ\n-P =数:num | {v} 個ずつまとめて送る\n--csv | CSV 形式で表示する' });
  add('lsnrctl', { cat: 'db', noman: true, sum: 'Oracle Database の接続を受け付ける部分（リスナー）を、動かしたり、止めたり、状態を調べたりする', args: '操作? リスナーや値*', opts: '', say: (x) => { const k = { status: 'の状態を表示する', start: 'を動かす', stop: 'を止める', reload: 'に、止めずに設定を読み直させる', services: 'が受け付けているサービスを表示する', version: 'の版を表示する' }[String(x.rawArg(0) || '').toLowerCase()]; return k ? `Oracle Database のリスナー${x.arg(1) ? ` ${x.arg(1)} ` : ''}${k}` : null; } });
  add('tnsping', { cat: 'db', noman: true, sum: 'Oracle Database のリスナーに届くかを調べる', given: ['{1} のリスナー（Oracle Database の接続を受け付ける部分）に届くかを調べる', '{1} のリスナー（Oracle Database の接続を受け付ける部分）に届くかを、{2} 回調べる'], args: '接続先 調べる回数:num?', opts: '' });
})(typeof window !== 'undefined' ? window : globalThis);
