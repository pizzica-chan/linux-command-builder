/* ネットワークのコマンド。書き方は base.js を参照 */
(function (root) {
  'use strict';
  const { add } = root.CommandDict;

  // -o と -O は、URL の 1 つ 1 つに、書いた順に付く（curl 8.5 で確かめた）。files は -o の値。-O は null にする
  /** @param {any} x @param {string[]} files */
  function curlSaves(x, files) {
    let k = 0;
    const list = x.order('-o', '-O').map((/** @type {string} */ key) => (key === '-O' ? null : files[k++])).filter((/** @type {any} */ v) => v !== undefined);
    const urls = Math.max(x.args.length, 1);
    return { used: list.slice(0, urls), spare: list.slice(urls), urls, all: x.has('--remote-name-all') };
  }
  add('curl', {
    saves: curlSaves,
    last: '-c -D',
   also: '-f -i -Q --etag-compare --resolve --connect-to',
    modes: '-M',
    cat: 'net',
    sum: 'URL のデータを取ってくる。または、送る',
    args: 'URL:url*',
    opts: `
      * -o --output =ファイル:path | 結果を画面の代わりに {v} に書き込む
      * -O --remote-name | URL の最後の名前のファイルに書き込む
      * -L --location | 別の URL への移動（リダイレクト）を指示されたら、その先を取りに行く
      * -s --silent | 進み具合とエラーを表示しない
      * -S --show-error | -s を付けても、エラーは表示する
      * -f --fail | HTTP のエラー（400 以上）のとき、中身を出さずに失敗として終わる
      * -I --head | 中身ではなく、ヘッダーだけを取る
      * -i --show-headers --include | 応答のヘッダーも中身の前に表示する
      * -v --verbose | 送ったヘッダーや接続の様子も表示する
      * -X --request =メソッド | HTTP のメソッドを {v} にする
      * -H --header =ヘッダー | ヘッダー {v} を付けて送る
      * -d --data --data-ascii =データ | {v} を送る（メソッドは POST になる。@ で始めると、そのファイルの中身を送る）
      * -u --user =ユーザー:パスワード | {v} で認証する
      * -k --insecure | サーバーの証明書を確かめない（偽のサーバーでも気づけない）
      * -F --form =名前=値 | フォームの項目 {v} を送る（@ で始まる値はファイルを送る）
      -A --user-agent =名前 | 自分のソフトの名前を {v} と伝える
      -b --cookie =クッキー | クッキー {v} を送る（= がなければ、ファイルから読む）
      -c --cookie-jar =ファイル:path | 受け取ったクッキーを {v} に書き込む
      -D --dump-header =ファイル:path | 受け取ったヘッダーを {v} に書き込む
      -e --referer =URL | 前に見ていたページを {v} と伝える
      -x --proxy =プロキシ | プロキシ {v} を通す
      -m --max-time =秒数:num | 全体で {v} 秒を過ぎたらやめる
      -w --write-out =形式 | 終わったあとに、{v} の形式で情報を表示する（%{http_code} は状態の番号）
      -C --continue-at =位置 | {v} バイト目から続ける（- なら、続きの位置を自動で決める）
      -T --upload-file =ファイル:path | {v} を送る
      -G --get | -d のデータを URL の後ろに付けて GET で送る
      -K --config =ファイル:path | 引数を {v} から読む
      -n --netrc | 認証の情報を ~/.netrc から読む
      -N --no-buffer | 受け取ったものを、バッファにためずにすぐ出力する
      -# --progress-bar | 進み具合を棒の形で表示する
      -4 --ipv4 | IPv4 だけを使う
      -6 --ipv6 | IPv6 だけを使う
      -E --cert =証明書 | クライアント証明書 {v} を使う
      --key =ファイル:path | クライアント証明書の秘密鍵 {v} を使う
      --cacert =ファイル:path | サーバーの証明書を {v} の認証局で確かめる
      --data-raw =データ | {v} を送る（@ を特別に扱わない）
      --data-binary =データ | {v} を改行なども変えずに送る
      --data-urlencode =データ | {v} を、URL で使える形に変えて送る
      --json =データ | {v} を JSON として送る
      --connect-timeout =秒数:num | {v} 秒でつながらなければやめる
      --retry =回数:num | 一時的なエラーのとき、{v} 回までやり直す
      --resolve =ホスト:ポート:アドレス | DNS で調べる代わりに、つなぐ先を {v} と決める
      --compressed | 圧縮して送ってもらい、展開して受け取る
      --create-dirs | -o のとき、足りないディレクトリも作る
      --limit-rate =速さ | 速さを {v} までにする
      --http1.1 | HTTP/1.1 を使う
      --http2 | HTTP/2 を使う
      --tlsv1.2 | TLS 1.2 以上を使う
      --fail-with-body | HTTP のエラーのとき、中身を出してから、失敗として終わる
      -J --remote-header-name | -O のとき、サーバーが伝えた名前を使う
      -Z --parallel | いくつもの URL を同時に取る
    --trace =ファイル:path | やり取りの中身を、16 進数も付けてすべて {v} に書き込む（- なら画面）
    --trace-ascii =ファイル:path | やり取りの中身をすべて、文字だけで {v} に書き込む（- なら画面）
    --trace-time | -v や --trace の記録に、時刻を付ける
    --trace-ids | -v や --trace の記録に、通信の番号を付ける
    --trace-config =種類 | -v などで出す詳しい記録を {v} で選ぶ
    --stderr =ファイル:path | エラーを {v} に書き込む
    -0 --http1.0 | HTTP 1.0 を使う
    --http0.9 | とても古い形（HTTP 0.9）の返事も受け取る
    --http2-prior-knowledge | 確かめずに、はじめから HTTP/2 で送る
    --http3 | HTTP/3 を使う（使えなければ、ほかの版）
    --http3-only | HTTP/3 だけを使う
    -1 --tlsv1 | TLS 1.0 以上を使う
    --tlsv1.0 | TLS 1.0 以上を使う
    --tlsv1.1 | TLS 1.1 以上を使う
    --tlsv1.3 | TLS 1.3 以上を使う
    --tls-max =版 | TLS の版を {v} までにする
    -2 --sslv2 | とても古い SSL 2 を使う（今は効かない）
    -3 --sslv3 | とても古い SSL 3 を使う（今は効かない）
    --ssl | 使えるなら TLS で送る
    --ssl-reqd | TLS が使えなければ、失敗にする
    --ciphers =方式 | TLS の暗号の方式を {v} にする
    --tls13-ciphers =方式 | TLS 1.3 の暗号の方式を {v} にする
    --curves =方式 | 鍵の交換の方式を {v} にする
    --pinnedpubkey =値 | サーバーの公開鍵が {v} と合うときだけつなぐ
    --capath =場所:path | 信頼する証明書を {v} の中から探す
    --ca-native | OS が持っている証明書も使う
    --crlfile =ファイル:path | 取り消された証明書の一覧を {v} から読む
    --cert-status | 証明書が取り消されていないかも確かめる
    --cert-type =形式 | 自分の証明書の形式を {v} にする（PEM、DER、P12）
    --key-type =形式 | 自分の秘密鍵の形式を {v} にする
    --pass =パスワード | 秘密鍵のパスフレーズを {v} にする
    --pubkey =ファイル:path | SSH で使う公開鍵を {v} にする
    --hostpubsha256 =値 | SSH の相手の鍵が {v} と合うときだけつなぐ
    --hostpubmd5 =値 | SSH の相手の鍵が {v} と合うときだけつなぐ
    --compressed-ssh | SSH の通信を圧縮する
    --anyauth | 使える認証の方式を、サーバーに合わせて選ぶ
    --basic | Basic 認証を使う（書かなくても同じ）
    --digest | Digest 認証を使う
    --negotiate | Kerberos などの認証を使う
    --ntlm | NTLM 認証を使う
    --oauth2-bearer =トークン | OAuth 2.0 のトークン {v} で認証する
    --aws-sigv4 =設定 | AWS の署名（{v}）を付ける
    --netrc-file =ファイル:path | ログイン情報を {v} から読む
    --netrc-optional | ログイン情報を .netrc からも読む
    --login-options =設定 | ログインの設定 {v} を使う
    -a --append | 送り先のファイルの後ろに足す（FTP と SFTP）
    -B --use-ascii | 文字として受け取る（FTP）
    -l --list-only | 名前だけの一覧を表示する（FTP）
    -P --ftp-port =アドレス | FTP のデータを、サーバーから {v} につないでもらう
    -Q --quote =命令 | FTP や SFTP のサーバーに、命令 {v} を送る
    --ftp-pasv | FTP のデータを、こちらからつなぐ（書かなくても同じ）
    --ftp-create-dirs | 送り先のディレクトリがなければ作る
    --ftp-method =方式 | FTP でのディレクトリの移り方を {v} にする
    -r --range =範囲 | {v}（0-499 など）のバイトだけを取る
    -R --remote-time | 保存したファイルの日時を、サーバーのものに合わせる
    -z --time-cond =日時 | {v}（日時かファイル）より新しいときだけ取る
    --etag-save =ファイル:path | 中身の目印（ETag）を {v} に書き込む
    --etag-compare =ファイル:path | {v} に書いた目印（ETag）から変わったときだけ取る
    --output-dir =場所:path | {v} の中に保存する
    --remote-name-all | すべての URL を、同じ名前のファイルに保存する
    --no-clobber | もうあるファイルは上書きせず、番号を付けて保存する
    --remove-on-error | 失敗したら、途中のファイルを消す
    --create-file-mode =権限 | 送り先に作るファイルの権限を {v} にする
    --xattr | 元の URL などを、保存したファイルの属性に記録する
    --max-filesize =大きさ | {v} より大きければ取らない
    --max-redirs =回数:num | 移動先をたどるのを {v} 回までにする
    --location-trusted | 移動先の別のサーバーにも、ログイン情報を送る
    --post301 | 301 で移動するときも、POST のまま送る
    --post302 | 302 で移動するときも、POST のまま送る
    --post303 | 303 で移動するときも、POST のまま送る
    --request-target =文字 | 要求の行の場所を {v} にする
    --url =URL:url | {v} を取ってくる
    --url-query =値 | URL の ? のあとに {v} を足す
    --path-as-is | URL の /../ などを、まとめずにそのまま送る
    -g --globoff | URL の [ ] や { } を、特別な意味にしない
    -j --junk-session-cookies | -b で読むとき、その場限りのクッキーを捨てる
    --no-sessionid | 前の TLS のセッションを再開しない
    --no-keepalive | つないだままにする確認を送らない
    --keepalive-time =秒数:num | つないだままにする確認を {v} 秒ごとに送る
    --raw | 中身を、分けられた形のまま直さずに出す
    --tr-encoding | 途中の圧縮を頼む
    --ignore-content-length | サーバーが知らせた大きさを信じない
    --expect100-timeout =秒数:num | 送る前の返事を {v} 秒まで待つ
    --form-string =名前=値 | フォームの値 {v} を、@ などを特別に扱わずに送る
    --form-escape | フォームの名前の記号を、バックスラッシュで書く
    --retry-delay =秒数:num | やり直すまで {v} 秒待つ
    --retry-max-time =秒数:num | やり直しを、全部で {v} 秒までにする
    --retry-connrefused | つなぐのを断られたときも、やり直す
    --retry-all-errors | どんな失敗でも、やり直す
    --fail-early | URL がいくつもあるとき、1 つ失敗したら止める
    --rate =速さ | 要求を {v}（10/m など）までの速さで送る
    -y --speed-time =秒数:num | {v} 秒の間、遅いままなら止める（-Y と使う）
    -Y --speed-limit =速さ:num | 1 秒に {v} バイトより遅いのが続いたら止める
    --parallel-max =数:num | 同時に {v} 個まで取る（-Z と使う）
    --parallel-immediate | つなぎ終わるのを待たずに、すぐ並べて取る
    --interface =インターフェース | ネットワークインターフェースかアドレス {v} から送る
    --local-port =番号 | 自分の側のポートを {v} にする
    --connect-to =対応 | {v}（ホスト:ポート:別のホスト:ポート）のとおりに、接続先を替える
    --unix-socket =場所:path | ネットワークではなく、Unix ドメインソケット {v} につなぐ
    --abstract-unix-socket =名前 | 名前だけの Unix ドメインソケット {v} につなぐ
    --dns-servers =アドレス | 名前を調べるのに、DNS サーバー {v} を使う
    --dns-interface =インターフェース | DNS の問い合わせを {v} から送る
    --doh-url =URL:url | 名前を、{v} の DNS over HTTPS で調べる
    --doh-insecure | DNS over HTTPS のサーバーの証明書を確かめない
    --happy-eyeballs-timeout-ms =ミリ秒:num | IPv6 を {v} ミリ秒待ってから、IPv4 も試す
    --haproxy-protocol | つなぐときに、HAProxy の PROXY プロトコルのヘッダーを付ける
    --hsts =ファイル:path | HTTPS だけでつなぐ相手の記録（HSTS）を {v} に書き込む（前の記録があれば、読んで使う）
    --alt-svc =ファイル:path | 別のつなぎ先の記録（Alt-Svc）を {v} に書き込む（前の記録があれば、読んで使う）
    --noproxy =ホスト | {v} には、プロキシを使わない
    -U --proxy-user =ユーザー | プロキシに {v}（名前:パスワード）でログインする
    -p --proxytunnel | プロキシに、通信をそのまま通すトンネルを作ってもらう
    --preproxy =URL:url | HTTP のプロキシの前に、{v} を通る
    --proxy-header =ヘッダー | プロキシに送るヘッダー {v} を付ける
    --proxy-insecure | プロキシの証明書を確かめない
    --proxy-cacert =ファイル:path | プロキシの証明書を確かめるのに {v} を使う
    --proxy-cert =ファイル:path | プロキシに見せる自分の証明書を {v} にする
    --proxy-key =ファイル:path | プロキシに見せる証明書の秘密鍵を {v} にする
    --proxy-basic | プロキシで、Basic 認証を使う
    --proxy-digest | プロキシで、Digest 認証を使う
    --proxy-ntlm | プロキシで、NTLM 認証を使う
    --proxy-negotiate | プロキシで、Kerberos などの認証を使う
    --proxy-anyauth | プロキシで、使える認証の方式を選ぶ
    --proxy1.0 =プロキシ | HTTP 1.0 のプロキシ {v} を通る
    --socks4 =プロキシ | SOCKS4 のプロキシ {v} を通る
    --socks4a =プロキシ | SOCKS4a のプロキシ {v} を通る（名前もプロキシが調べる）
    --socks5 =プロキシ | SOCKS5 のプロキシ {v} を通る（名前は手元で調べる）
    --socks5-hostname =プロキシ | SOCKS5 のプロキシ {v} を通る（名前もプロキシが調べる）
    --proto =種類 | 使ってよい通信の種類を {v}（=https など）にする
    --proto-default =種類 | URL に書いていないときの通信の種類を {v} にする
    --proto-redir =種類 | 移動先で使ってよい通信の種類を {v} にする
    --mail-from =アドレス | メールの差出人を {v} にする
    --mail-rcpt =アドレス | メールの宛先を {v} にする
    --mail-auth =アドレス | メールのもとの送り主を {v} とする
    --crlf | 送るとき、改行を CR LF に直す
    --suppress-connect-headers | プロキシの返事のヘッダーを表示しない
    --no-progress-meter | 進み具合だけを表示しない（エラーは出す）
    --styled-output | ヘッダーに色を付ける（書かなくても同じ）
    --tcp-nodelay | 小さなデータもバッファにためずに、すぐに送る（書かなくても同じ）
    --tcp-fastopen | はじめのやり取りを省いて、早く送る
    --libcurl =ファイル:path | 同じことをする C のプログラムを {v} に書き込む
    --variable =名前=値 | --expand-… で使う変数 {v} を決める
    -q --disable | 設定ファイル（.curlrc）を読まない
    -M --manual | 詳しいマニュアルを表示する
    --engine =名前 | 暗号の計算に、{v} を使う
    --delegation =度合い | Kerberos の資格を、サーバーに渡してよいかを {v} にする
    -t --telnet-option =設定 | telnet の設定 {v} を使う
    --tftp-blksize =大きさ:num | TFTP で 1 回に {v} バイトずつ送る
    `,
    say: (x) => {
      const url = x.join(x.args) || (x.passed ? '受け取った URL' : 'URL');
      const m = x.val('-X');
      const send = x.has('-d', '--data-raw', '--data-binary', '--data-urlencode', '--json', '-F', '-T');
      const show = /^%\{http_code\}(?:\\n)?$/.test(x.raw('-w')) ? '。HTTP の状態コード（200 など）を表示する' : x.val('-w') ? `。終わったあとに ${x.val('-w')} の形式で情報を表示する` : '';
      const head = !x.has('-D') ? '' : x.raw('-D') === '-' ? '。受け取ったヘッダーは、標準出力に出す' : x.raw('-D') === '/dev/null' ? '' : `。受け取ったヘッダーは ${x.val('-D')} に書き込む`;
      const none = x.raw('-o') === '/dev/null';
      const { used, spare, urls, all: every } = curlSaves(x, x.vals('-o'));
      const rest = urls > used.length;
      const SAME = 'URL と同じ名前のファイルに';
      const at = (/** @type {string | null} */ v) => (v === null ? SAME : `${v} に`);
      const lost = spare.filter((/** @type {string | null} */ v) => v !== null);
      const main = !used.length ? (every ? `${SAME}保存する` : '')
        : urls === 1 ? (none && used[0] !== null ? '捨てる' : `${at(used[0])}保存する`)
          : used.length === 1 && !every ? (none && used[0] !== null ? '1 つ目だけを捨て、残りは表示する' : `1 つ目だけを ${at(used[0])}保存し、残りは表示する`)
            : `${used.map((/** @type {string | null} */ v, /** @type {number} */ k) => `${k + 1} つ目を ${at(v)}`).join('、')}${rest && every ? `、残りを ${SAME}保存する` : rest ? '保存し、残りは表示する' : '保存する'}`;
      const to = `${main}${lost.length ? `。${x.join(lost)} には、合う URL がないので保存しない` : ''}${spare.length > lost.length && used.some((/** @type {string | null} */ v) => v !== null) ? `。${x.code('-O')} は、合う URL がないので使われない` : ''}`;
      // 送るもの。1 つだけで長くなければ、中身も書く
      const body = ['-d', '--data-raw', '--data-binary', '--data-urlencode', '--json', '-F', '-T'].flatMap((k) => x.opts(k).map((/** @type {any} */ o) => ({ k, v: String(o.value.value) })));
      const b0 = body.length === 1 && body[0].v.length <= 60 ? body[0] : null;
      const all = body.map((b) => b.v).join('&');
      const sent = !b0 ? (body.length > 1 && all.length <= 60 && body.every((b) => /^(?:-d|--data-raw)$/.test(b.k) && b.v[0] !== '@') ? `データ ${x.code(all)} ` : 'データ') : b0.k === '-T' ? `ファイル ${x.code(b0.v)} ` : b0.k !== '-F' && b0.k !== '--data-raw' && /^@./.test(b0.v) ? (b0.v === '@-' ? '標準入力から受け取ったデータ' : `ファイル ${x.code(b0.v.slice(1))} の中身`) : `データ ${x.code(b0.v)} `;
      if (x.has('-I')) return `${url} のヘッダーだけを取ってくる`;
      if (send && !x.has('-G')) return `${url} に${sent}を送る${m ? `（メソッドは ${m}）` : ''}${to ? `。応答は ${to}` : ''}${head}${show}`;
      return `${url} ${m && x.raw('-X') !== 'GET' ? `に ${m} の要求を送る` : 'の中身を取ってくる'}${to ? `。結果は ${to}` : ''}${head}${show}`.replace(/は 捨てる/, 'は捨てる');
    },
  });

  add('wget', {
   also: '-N -nc -b --delete-after -A -R',
    // 2 回書くと、あとのものだけが使われる。-o と -a も、合わせてあとのもの（wget 1.21 で確かめた）
    last: '-O -o -a -P',
    idle: { '-o': (/** @type {any} */ info, /** @type {any} */ o) => info.opts.some((/** @type {any} */ p) => p.key === '-a' && p.start > o.start), '-a': (/** @type {any} */ info, /** @type {any} */ o) => info.opts.some((/** @type {any} */ p) => p.key === '-o' && p.start > o.start) },
    vain: '-o -a',
    cat: 'net',
    sum: 'URL のファイルをダウンロードする',
    args: 'URL:url*',
    longNames: true,
    literalEq: true,
    opts: `
      * -O --output-document =ファイル:path | {v} に書き込む（- なら標準出力に出す）
      * -P --directory-prefix =場所:path | ディレクトリ {v} に保存する
      * -c --continue | 途中まで取ったファイルの続きから取る
      * -q --quiet | 何も表示しない
      * -r --recursive | リンクをたどって、まとめて取る
      * -b --background | 裏で動かす
      * -N --timestamping | 手元のものより新しいときだけ取る
      * --no-check-certificate | サーバーの証明書を確かめない（偽のサーバーでも気づけない）
      -i --input-file =ファイル:path | 取る URL を {v} から読む
      -l --level =深さ | -r でたどる深さを {v} にする
      -np --no-parent | -r のとき、上のディレクトリにはさかのぼらない
      -k --convert-links | 手元で見られるように、リンクを書き換える
      -p --page-requisites | ページの表示に必要な画像なども取る
      -m --mirror | サイトを丸ごとコピーするための設定にする
      -nc --no-clobber | もうあるファイルは取らない
      -nv --no-verbose | 結果とエラーだけを、短く表示する
      -o --output-file =ファイル:path | 記録を {v} に書き込む
      -t --tries =回数 | {v} 回までやり直す
      -T --timeout =秒数 | {v} 秒で待つのをやめる
      -w --wait =秒数 | 1 つ取るごとに {v} 秒待つ
      -A --accept =一覧:pattern | 名前の終わりなどが {v} に合うファイルだけを取る
      -R --reject =一覧:pattern | 名前の終わりなどが {v} に合うファイルは取らない
      -U --user-agent =名前 | 自分のソフトの名前を {v} と伝える
      -S --server-response | サーバーの応答のヘッダーを表示する
      --user =ユーザー | ユーザー名を {v} にする
      --password =パスワード | パスワードを {v} にする（ほかの人に見られることがある）
      --header =ヘッダー | ヘッダー {v} を付けて送る
      --limit-rate =速さ | 速さを {v} までにする
      --spider | ダウンロードせず、あるかどうかだけを調べる
      --post-data =データ | {v} を POST で送る
      --show-progress | いつも進み具合を表示する
      --content-disposition | サーバーが伝えた名前で保存する
    -4 --inet4-only | IPv4 だけを使う
    -6 --inet6-only | IPv6 だけを使う
    -a --append-output =ファイル:path | 記録を {v} に書き足す
    -d --debug | デバッグ用の詳しい記録を出す
    -v --verbose | 詳しく表示する（書かなくても同じ）
    -e --execute =命令 | 設定ファイルの命令 {v} を実行する（robots=off など）
    -B --base =URL:url | -i で読んだ相対の場所を、{v} からのものとみなす
    -F --force-html | -i のファイルを HTML として読む
    -E --adjust-extension | 中身に合わせて、名前の終わりに .html などを付ける
    -K --backup-converted | リンクを書き換える前のファイルを .orig で残す
    -H --span-hosts | ほかのサーバーのページもたどる
    -L --relative | 相対のリンクだけをたどる
    -D --domains =ドメイン | ドメイン {v} のものだけをたどる
    --exclude-domains =ドメイン | ドメイン {v} のものはたどらない
    -I --include-directories =場所 | サイトの {v} の中だけをたどる
    -X --exclude-directories =場所 | サイトの {v} の中はたどらない
    --accept-regex =正規表現:pattern | URL が {v} に合うものだけをたどる
    --reject-regex =正規表現:pattern | URL が {v} に合うものはたどらない
    --follow-tags =タグ | HTML のタグ {v} のリンクだけをたどる
    --ignore-tags =タグ | HTML のタグ {v} のリンクはたどらない
    --follow-ftp | HTML から FTP のリンクもたどる
    --ignore-case | パターンで、大文字と小文字を区別しない
    -nd --no-directories | ディレクトリを作らずに、すべて同じ場所に保存する
    -x --force-directories | 1 つだけ取るときも、サイトと同じディレクトリを作る
    -nH --no-host-directories | サーバーの名前のディレクトリを作らない
    --protocol-directories | http などの種類の名前のディレクトリも作る
    --cut-dirs =段:num | 保存するとき、先頭のディレクトリを {v} 段除く
    --default-page =名前 | 名前のないページを {v} として保存する
    --restrict-file-names =扱い | 名前に使わない文字を {v} で決める（windows、unix など）
    --trust-server-names | 移動した先の名前で保存する
    --backups =数:num | 上書きする前のファイルを {v} 個まで残す
    --unlink | 上書きするのではなく、消してから作り直す
    --save-headers | ヘッダーも、ファイルの先頭に入れる
    --start-pos =位置 | {v} バイト目から取る
    -Q --quota =大きさ | 合わせて {v} を超えたら、次のファイルから取らない
    --delete-after | 取ったあとで、手元のファイルを消す
    --connect-timeout =秒数:num | {v} 秒でつながらなければ、あきらめる
    --read-timeout =秒数:num | {v} 秒データが来なければ、あきらめる
    --dns-timeout =秒数:num | 名前を調べるのを {v} 秒であきらめる
    --waitretry =秒数:num | やり直すとき、待つ時間を {v} 秒まで少しずつ延ばす
    --random-wait | 待つ時間を、-w の前後でばらつかせる
    --retry-connrefused | つなぐのを断られたときも、やり直す
    --retry-on-host-error | 名前を調べられなかったときも、やり直す
    --retry-on-http-error =番号 | HTTP のエラー {v} のときも、やり直す
    --max-redirect =回数:num | 移動先をたどるのを {v} 回までにする
    --bind-address =アドレス | 自分の側のアドレスを {v} にする
    --prefer-family =種類 | IPv4 と IPv6 のどちらを先に試すかを {v} にする
    --no-dns-cache | 調べた名前を覚えておかない
    --no-cache | 途中に覚えてあるものを使わず、新しいものを頼む
    --no-cookies | クッキーを使わない
    --load-cookies =ファイル:path | クッキーを {v} から読む
    --save-cookies =ファイル:path | クッキーを {v} に書き込む
    --keep-session-cookies | その場限りのクッキーも残す
    --referer =URL:url | 前に見ていたページを {v} として送る
    --http-user =ユーザー | HTTP のユーザーを {v} にする
    --http-password =パスワード | HTTP のパスワードを {v} にする
    --ask-password | パスワードを打ち込むように求める
    --auth-no-challenge | 聞かれる前に、ログイン情報を送る
    --proxy-user =ユーザー | プロキシのユーザーを {v} にする
    --proxy-password =パスワード | プロキシのパスワードを {v} にする
    --no-proxy | プロキシを使わない
    --method =方法 | {v}（PUT や DELETE など）で送る
    --body-data =データ | 中身として {v} を送る
    --body-file =ファイル:path | 中身として {v} のファイルを送る
    --post-file =ファイル:path | {v} の中身を POST で送る
    --compression =方式{auto:使えるもの;gzip:gzip;none:使わない} | 圧縮して送ってもらう方式を「{v}」にする
    --content-on-error | エラーのときも、中身を保存する
    --ignore-length | サーバーが知らせた大きさを信じない
    --no-http-keep-alive | つないだままにしない
    --no-use-server-timestamps | 保存したファイルの日時を、サーバーのものに合わせない
    --no-if-modified-since | -N のとき、先に大きさと日時を調べる
    --ca-certificate =ファイル:path | サーバーの証明書を確かめるのに {v} を使う
    --ca-directory =場所:path | 信頼する証明書を {v} の中から探す
    --certificate =ファイル:path | 自分の証明書として {v} を見せる
    --private-key =ファイル:path | 自分の証明書の秘密鍵を {v} にする
    --crl-file =ファイル:path | 取り消された証明書の一覧を {v} から読む
    --ciphers =方式 | TLS の暗号の方式を {v} にする
    --secure-protocol =版 | TLS の版を {v} にする
    --https-only | HTTPS のリンクだけをたどる
    --no-hsts | HTTPS だけでつなぐ相手の記録（HSTS）を使わない
    --progress =形式{bar:横に伸びる線;dot:点} | 進み具合を「{v}」で表示する
    --report-speed =単位 | 速さを {v} の単位で表示する
    --config =ファイル:path | 設定を {v} から読む
    --rejected-log =ファイル:path | 取らなかった URL の記録を {v} に書き込む
    --no-glob | FTP の名前の * を、特別な意味にしない
    --no-passive-ftp | FTP のデータを、サーバーからつないでもらう
    --ftp-user =ユーザー | FTP のユーザーを {v} にする
    --ftp-password =パスワード | FTP のパスワードを {v} にする
    --retr-symlinks | FTP のシンボリックリンクの、指す先を取る
    --no-remove-listing | FTP の一覧のファイル（.listing）を残す
    --preserve-permissions | FTP の相手のファイルの権限を引き継ぐ
    --no-iri | 日本語などを含む URL の変換をしない
    --local-encoding =文字コード | URL などの文字コードを {v} とみなす
    --remote-encoding =文字コード | サーバーの側の文字コードを {v} とみなす
    --warc-file =名前 | 取ったものを、保存用の形式（WARC）で {v} にも残す
    --strict-comments | HTML のコメントを、仕様どおりに厳しく読む
    --xattr | 元の URL などを、保存したファイルの属性に記録する
    `,
    say: (x) => {
      const url = x.args.length ? x.join(x.args) : x.has('-i') ? `${x.val('-i')} に書いた URL` : 'URL';
      if (x.has('--spider')) return `${url} があるかどうかだけを調べる`;
      const to = x.raw('-O') === '-' ? '、標準出力に出す' : x.has('-O') ? `、${x.val('-O')} に保存する` : x.has('-P') ? `、${x.val('-P')} に保存する` : '、今いるディレクトリに保存する';
      const body = x.has('--post-file') ? `${x.val('--post-file')} の中身` : x.has('--post-data') ? x.val('--post-data') : '';
      if (body) return `${url} に、${body}を POST で送って、返事を${to.slice(1)}`.replace(/`を POST/, '` を POST');
      if (x.has('--method') && !/^get$/i.test(x.raw('--method') || '')) return `${url} に ${x.val('--method')} の要求を送って、返事を${to.slice(1)}`;
      return `${url} を${x.has('-r', '-m') ? '、リンクをたどってまとめて' : ''}ダウンロードして${to}`;
    },
  });

  const SSH_COMMON = `
      * -i =鍵:path | 秘密鍵 {v} を使う
      -o =設定:sshopt | 設定 {v} を付けてつなぐ（~/.ssh/config に書く設定と同じもの）
      -F =ファイル:path | 設定ファイルとして {v} を使う
      -J =踏み台:host | {v} を経由してつなぐ
      -C | 通信を圧縮する
      -4 | IPv4 だけを使う
      -6 | IPv6 だけを使う
      -v | つなぐときの様子を詳しく表示する（重ねるほど詳しくなる）
      -q | 警告などを表示しない
      -c =暗号 | 使う暗号を {v} にする
  `;
  // -o で書いた設定の、名前と値
  /** @param {any} o @returns {string[] | null} */
  const sshSet = (o) => { const m = o.key === '-o' && /^\s*(\w+)(?:\s*=\s*|\s+)(\S.*?)\s*$/.exec(o.value || ''); return m ? [m[1].toLowerCase(), m[2]] : null; };
  // -J は 1 つだけ。前に -o ProxyJump や -o ProxyCommand があるときも、エラーになる（後ろにあるのは、使われないだけ）
  const jumpFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    let seen = '';
    for (const o of info.opts) {
      if (o.key === '-J' && o.value) {
        if (seen) return seen === '-J' ? `${C('-J')} は 1 つしか書けないので、エラーになり、つながない（いくつも経由するときは、${C('-J a,b')} のように , で並べる）` : `前に ${C(`-o ${seen}`)} があると ${C('-J')} は書けないので、エラーになり、つながない`;
        seen = '-J';
      }
      const set = sshSet(o);
      if (set && !seen && /^proxy(?:jump|command)$/.test(set[0])) seen = set[0] === 'proxyjump' ? 'ProxyJump' : 'ProxyCommand';
    }
    return '';
  };
  // 経由するマシン。-J がなければ、はじめに書いた -o ProxyJump（前に -o ProxyCommand があれば使われない）
  /** @param {any} x */
  const hopOf = (x) => {
    if (x.has('-J')) return x.raw('-J') === 'none' ? '' : `${x.val('-J')} を経由して、`;
    const set = x.opts('-o').map((/** @type {any} */ o) => sshSet({ key: '-o', value: o.value.value })).find((/** @type {any} */ s) => s && /^proxy(?:jump|command)$/.test(s[0]));
    return set && set[0] === 'proxyjump' && set[1] !== 'none' ? `${x.code(set[1])} を経由して、` : '';
  };
  // -o Port= と -o User= のうち、実際に使われるもの。はじめに書いたものだけが使われる。ssh では、前に書いた -p、-l、user@host のほうが使われる（ssh -G で確かめた）
  /** @param {any} info @param {any} o */
  const sshUsed = (info, o) => {
    const set = sshSet(o);
    if (!set || !/^(?:port|user)$/.test(set[0])) return '';
    if (info.opts.some((/** @type {any} */ p) => p.start < o.start && ((sshSet(p) || [''])[0] === set[0] || info.name === 'ssh' && p.key === (set[0] === 'port' ? '-p' : '-l')))) return '';
    const host = info.name === 'ssh' && info.operands[0] ? info.operands[0].word : null;
    if (host && host.start < o.start && (set[0] === 'user' ? /^(?:ssh:\/\/)?[^@/]+@/ : /^ssh:\/\/[^/]*:\d+/).test(host.value)) return '';
    return set[0];
  };
  // 接続先の書き方を、マシン、ユーザー、ポート、場所に分ける。scp の手元のファイルなら null。uri は ssh://… の形、bad はその形の書き方の誤り（OpenSSH 9.6 で確かめた）
  /** @param {string} name @param {string} v @returns {{ host: string, user: string, port: string, path: string, uri: boolean, bad: boolean } | null} */
  const sshPlace = (name, v) => {
    const place = (/** @type {any} */ p) => ({ host: '', user: '', port: '', path: '', uri: false, bad: false, ...p });
    if (v.startsWith(`${name}://`)) {
      // [ ] で囲んだ IPv6 のアドレスは、この形では受け付けない（OpenSSH の 7.8 から今まで、: のある名前を断っている）
      const m = /^\w+:\/\/(?:([^@/]+)@)?([^@:/?#\s]+)(?::([^/:@]*))?(?:\/(.*))?$/.exec(v);
      const off = !m || m[3] && portBad(m[3]) || name === 'ssh' && m[4] || name !== 'ssh' && m[3] === '';
      return place(off ? { uri: true, bad: true } : { uri: true, user: (m[1] || '').replace(/;.*/, ''), host: m[2], port: m[3] || '', path: m[4] || '' });
    }
    const m = name === 'ssh' ? /^(?:(.+)@)?([^@\s]+)()$/.exec(v) : /^(?:([^/:]+)@)?(\[[^\]/]+\]|[^/:@\s]+)(?::(.*))?$/.exec(v);
    return !m || name === 'scp' && !/^[^/]*:/.test(v) ? null : place({ user: m[1] || '', host: name === 'ssh' ? m[2] : m[2].replace(/^\[(.*)\]$/, '$1'), path: m[3] || '' });
  };
  // ポートの番号に書けない値か。http のような名前は、マシンに登録してあれば使えるので、見ない
  const portBad = (/** @type {string} */ v) => (/^\s*[+-]?\d+$/.test(v) ? Number(v) < 1 || Number(v) > 65535 : !/^[\w.+-]+$/.test(v));
  const placesOf = (/** @type {any} */ info) => (info.name === 'scp' ? info.operands : info.operands.slice(0, 1)).map((/** @type {any} */ o) => (o.word.dynamic ? null : sshPlace(info.name, o.word.value))).filter(Boolean);
  // 書き方の誤りで、つなぐ前にエラーになるもの
  const sshFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const stop = 'エラーになり、つながない';
    const jump = jumpFail(info, C);
    if (jump) return jump;
    const host = info.operands[0];
    for (const o of info.opts) {
      if (o.value === null || o.valueWord && o.valueWord.dynamic) continue;
      const set = sshSet(o);
      const no = (/** @type {string} */ t) => `${C(t)} は、ポートの番号（1〜65535）ではないので、${stop}`;
      if (set && set[0] === 'port' && portBad(set[1].replace(/^"(.*)"$/, '$1'))) return no(o.value);
      // ssh の -p は、前に決まっていれば、中身を見ない
      if (info.name === 'ssh' ? o.key === '-p' && !beaten('port')(info, o) && info.opts.find((/** @type {any} */ p) => p.key === '-p') === o : o.key === '-P') if (portBad(o.value)) return no(`${o.key} ${o.value}`);
      if (info.name !== 'ssh' && o.key === '-l' && !(/^\s*\+?\d+$/.test(o.value) && Number(o.value) >= 1 && Number(o.value) <= 104857600)) return `${C(`-l ${o.value}`)} は、帯域の数（1〜104857600）ではないので、${stop}${info.name === 'sftp' && /^[A-Za-z_][\w.-]*$/.test(o.value) && host ? `（ユーザーは ${C(`${o.value}@${host.word.text}`)} のように書く）` : ''}`;
    }
    const at = info.operands.find((/** @type {any} */ o, /** @type {number} */ k) => (info.name === 'scp' || !k) && !o.word.dynamic && (sshPlace(info.name, o.word.value) || { bad: false }).bad);
    if (!at) return '';
    const in6 = root.ShellScan.sixIn(at.word.value);
    const six = in6 && in6.ok && /^\w+:\/\/(?:([^@/]+@))?\[([^\]/]*)\](?::(\d+))?(?:\/(.*))?$/.exec(at.word.value);
    if (in6 && !in6.ok) return `${C(in6.addr)} は、IPv6 のアドレスとして正しくないので、${stop}`;
    if (!six) return `${C(at.word.text)} は、${C(`${info.name}://`)} の書き方が正しくないので、${stop}`;
    const port = six[3] ? `${info.name === 'ssh' ? '-p' : '-P'} ${six[3]} ` : '';
    const to = info.name === 'ssh' ? `${six[1] || ''}${six[2]}` : `'${six[1] || ''}[${six[2]}]${six[4] || info.name === 'scp' ? `:${six[4] || ''}` : ''}'`;
    return `${C(`${info.name}://`)} の形では、IPv6 のアドレスを書けないので、${stop}（${C(`${port}${to}`)} のように書く）`;
  };
  // user@host の user より前に書いた -l や -o User= があるときの、実際に使われるユーザー。なければ空
  const sshGuest = (/** @type {any} */ info, /** @type {any} */ word) => {
    const o = info.opts.find((/** @type {any} */ p) => sshUsed(info, p) === 'user' || info.name === 'ssh' && p.key === '-l' && p.value && p.start < word.start);
    return !o ? '' : o.key === '-l' ? o.value : (sshSet(o) || [])[1].replace(/^"(.*)"$/, '$1');
  };
  // ポートが、-p や -o Port= で決まっているか
  const portSet = (/** @type {any} */ info, /** @type {any} */ word) => info.opts.some((/** @type {any} */ p) => sshUsed(info, p) === 'port' || info.name === 'ssh' && p.key === '-p' && p.start < word.start);
  const sshSays = {
    // 接続先の引数の説明
    place: (/** @type {any} */ info, /** @type {any} */ word, /** @type {(v: string) => string} */ C) => {
      const p = sshPlace(info.name, word.value);
      if (!p || p.bad || !p.user && !p.uri && !p.path && info.name !== 'scp') return '';
      const user = p.user && sshGuest(info, word) || p.user;
      const how = [p.port && !portSet(info, word) && `ポート ${C(p.port)} で`, user && `ユーザー ${C(user)} として`].filter(Boolean).join('、');
      const on = `マシン ${C(p.host)} ${how ? `に、${how}` : ''}`;
      if (info.name === 'ssh' || info.name === 'sftp' && !p.path) return user ? on : `${on}${how ? '' : 'に'}つなぐ`;
      return `${on}${how ? 'つないだとき' : ''}の ${p.path ? C(p.path) : 'ホームディレクトリ'}`;
    },
    // ssh://user@host:22 のように、接続先に書いたポートとユーザー
    adds: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
      const all = placesOf(info);
      return info.operands.filter((/** @type {any} */ o, /** @type {number} */ k) => info.name === 'scp' || !k).flatMap((/** @type {any} */ o) => {
        const p = o.word.dynamic ? null : sshPlace(info.name, o.word.value);
        if (!p || !p.uri || p.bad) return [];
        const port = !portSet(info, o.word) && p.port;
        const user = !sshGuest(info, o.word) && p.user;
        if (all.length > 1) return port || user ? [`${C(p.host)} には、${[port && `ポート ${C(port)} で`, user && `ユーザー ${C(user)} として`].filter(Boolean).join('、')}つなぐ`] : [];
        return [port && `ポート ${C(port)} につなぐ`, user && `ユーザー ${C(user)} としてログインする`].filter(Boolean);
      });
    },
    says: { '-o': (/** @type {any} */ info, /** @type {any} */ o, /** @type {(v: string) => string} */ C) => { const k = sshUsed(info, o); const v = k && C((sshSet(o) || [])[1].replace(/^"(.*)"$/, '$1')); return k === 'port' ? `ポート ${v} につなぐ` : k ? `ユーザー ${v} としてログインする` : ''; } },
  };
  const sshLost = (/** @type {any} */ info, /** @type {any} */ o) => /^(?:port|user)$/.test((sshSet(o) || [''])[0]) && !sshUsed(info, o);
  // scp と sftp の -P は、-o Port= か、接続先の scp://host:ポート があれば使われない
  const portLost = (/** @type {any} */ info) => { const all = placesOf(info); return info.opts.some((/** @type {any} */ p) => (sshSet(p) || [''])[0] === 'port') || all.length > 0 && all.every((/** @type {any} */ p) => p.port); };
  // 前に書いた -o Port= や user@host のほうが使われて、付けても変わらない -p と -l
  /** @param {string} name */
  const beaten = (name) => (/** @type {any} */ info, /** @type {any} */ o) => info.opts.some((/** @type {any} */ p) => { const set = sshSet(p); return p.start < o.start && set && set[0] === name; })
    || info.operands[0] && info.operands[0].word.start < o.start && (name === 'user' ? /^(?:ssh:\/\/)?[^@/]+@/ : /^ssh:\/\/[^/]*:\d+/).test(info.operands[0].word.value);
  add('ssh', {
    fail: sshFail,
    also: '-l',
    ...sshSays,
    idle: { '-o': sshLost, '-p': beaten('port'), '-l': beaten('user'), '-J': (/** @type {any} */ info, /** @type {any} */ o) => o.value === 'none' },
    vain: '-o -p -l',
    cat: 'net',
    sum: '別のマシンに安全につないで、操作する',
    style: 'posix',
    nest: 1,
    nestString: true,
    nestNote: 'つないだ先のマシンで実行する',
    // 2 回書くと、はじめに書いたほうが使われるもの
    first: '-p -l',
    args: '接続先:host 実行するコマンド:cmd',
    opts: `${SSH_COMMON}
      * -p =ポート:num | ポート {v} につなぐ
      * -L =転送:forward | {v}
      * -N | コマンドを実行しない（ポートの転送だけをするとき）
      * -f | つないだあとで、裏に回る
      * -A | 手元の鍵を、つないだ先からも使えるようにする（接続先が信頼できるときだけ使う）
      -l =ユーザー | ユーザー {v} としてログインする
      -R =転送 | つないだ先のポートへの接続を手元の側に転送する（{v}）
      -D =ポート | 手元のポート {v} を、つないだ先を通る SOCKS プロキシにする
      -t | つないだ先でも、端末につないだときと同じ状態にする（sudo や top のような、対話するコマンドを実行するとき）
      -T | つないだ先に、端末を用意しない（コマンドを動かすだけのとき）
      -X | つないだ先の画面のアプリを手元に表示する（X11 の転送）
      -Y | X11 の転送を制限を付けずに使う
      -n | 標準入力を読まない（裏で動かすとき）
      -g | 転送するポートに、ほかのマシンからもつなげられるようにする
      -G | つながずに、使われる設定を表示する
      -E =ファイル:path | 記録を {v} に書き足す
      -a | 手元の鍵を、つないだ先から使えないようにする
      -W =ホスト:ポート | 標準入力と標準出力を、つないだ先から {v} へつなぐ
    -M | あとからの接続が使い回せる、親の接続にする
    -O =命令{check:動いているか調べる;forward:転送を加える;cancel:転送をやめる;exit:終わらせる;stop:新しい使い回しを断る} | 使い回している接続に「{v}」の命令を送る
    -S =場所:path | 使い回す接続のソケットを {v} にする
    -B =インターフェース | つなぐときに、ネットワークインターフェース {v} を使う
    -b =アドレス | つなぐときに、自分の側のアドレスとして {v} を使う
    -e =文字 | 接続を操作するときの、始まりの文字を ~ の代わりに {v} にする（none なら使わない）
    -I =ファイル:path | IC カードなどの鍵を、{v} を通して使う
    -k | Kerberos の資格を、相手に渡さない
    -K | Kerberos で認証し、資格を相手に渡す
    -m =方式 | 改ざんを確かめる方式を {v} にする
    -P =名前 | 設定で使う目印を {v} にする
    -Q =種類 | 使える方式の一覧を表示する（{v} は cipher、mac、kex、key など）
    -s | コマンドの代わりに、相手の決まったサービス（sftp など）を使う
    -w =番号 | 仮想のネットワークインターフェース（tun）{v} をつなぐ
    -x | 相手の画面（X11）の転送をしない
    -y | 記録を、システムのログに出す
    -V | 版を表示する
    `,
    say: (x) => {
      const LIST = { cipher: '暗号化の方式', 'cipher-auth': '改ざんも確かめられる、暗号化の方式', mac: '改ざんを確かめる方式', kex: '鍵を交換する方式', key: '鍵の種類', 'key-cert': '証明書を使う、鍵の種類', 'key-plain': '証明書を使わない、鍵の種類', 'key-sig': '署名の方式', sig: '署名の方式', 'protocol-version': '通信の決まりの版', compression: '圧縮の方式', help: '-Q に書ける名前' };
      if (x.has('-Q')) return `この ssh で使える${LIST[x.raw('-Q') || ''] || `方式（${x.val('-Q')}）`}の一覧を表示する（どこにもつながない）`;
      if (x.has('-G')) return `${x.args.length ? `${x.arg(0)} につなぐときに使われる` : '使われる'}設定を、すべて表示する（つながない）`;
      const h = x.arg(0) || '別のマシン';
      const ASK = { check: '動いているかを調べる', forward: 'ポートの転送を加える', cancel: 'ポートの転送をやめる', exit: '終わらせる', stop: '新しくは使い回せないようにする' };
      if (x.has('-O') && ASK[x.raw('-O') || '']) return `${h} への、使い回している接続${/^(?:forward|cancel)$/.test(x.raw('-O') || '') ? 'で、' : /^(?:exit|check)$/.test(x.raw('-O') || '') ? (x.raw('-O') === 'exit' ? 'を' : 'が') : 'を、'}${ASK[x.raw('-O') || '']}`;
      if (x.has('-W')) return `${hopOf(x)}${h} につないで、標準入力と標準出力を、つないだ先から ${x.val('-W')} へつなぐ`;
      const hop = hopOf(x);
      if (x.nested) return `${hop}${h} につないで、次のコマンドを実行する`;
      if (x.has('-N')) return `${hop}${h} につないで、ポートの転送だけをする${x.vals('-L').length === 1 ? `（${x.val('-L')}）` : ''}`;
      const via = [x.has('-L') && `手元のポートを、つないだ先から見た場所へ転送する（${x.vals('-L').join('、')}）`, x.has('-R') && `つないだ先のポートを、手元から見た場所へ転送する（${x.vals('-R').join('、')}）`, x.has('-D') && `手元のポート ${x.val('-D')} を、つないだ先を通る SOCKS の入り口にする`].filter(Boolean);
      // 動かすコマンドを書いていないとき
      if (x.has('-f')) return `${hop}${h} につなごうとするが、${x.code('-f')} を使うときは、動かすコマンドも書かないとエラーになる`;
      if (x.stdin && !via.length && x.has('-n')) return `${hop}${h} につなぐが、${x.code('-n')} があるので、受け取ったものは使わず、何も実行せずに終わる`;
      // -t を 1 つ書いただけでは、端末から打つときのほかは、端末を作らない
      const own = x.order('-t').length > 1 ? '端末を作り、' : '';
      if (x.from) return `${hop}${h} につないで、${own}${x.from} に書いたコマンドを、つないだ先で上から順に実行する`;
      if (x.stdin && !via.length) return `${hop}${h} につないで、${own}${x.input}受け取ったコマンドを、つないだ先で上から順に実行する`;
      return `${hop}${h} につないで、操作できるようにする${via.length ? `。つないでいる間、${via.join('。また、')}` : ''}`;
    },
  });
  add('scp', {
    fail: sshFail,
    // ssh とは違って、2 回書くと、あとに書いたほうが使われる。-o Port= があれば、そちらが使われる（OpenSSH 9.6 で確かめた）
    last: '-P -l',
    also: '-l',
    ...sshSays,
    idle: { '-o': sshLost, '-P': portLost },
    vain: '-o -P',
    cat: 'net',
    sum: '別のマシンとの間で、ファイルをコピーする',
    args: 'コピー元:remote+ コピー先:remote',
    opts: `${SSH_COMMON}
      * -r | ディレクトリを中身ごとコピーする
      * -P =ポート:num | ポート {v} につなぐ（ssh と違って大文字）
      * -p | 日時と権限を保つ
      -l =速さ:num | 使う帯域を {v} Kbit/秒までにする
      -3 | 別のマシンどうしのコピーを、手元のマシンを経由して行う
      -O | 新しい SFTP の代わりに、古い SCP の方式を使う
    -A | 手元の鍵（ssh-agent）を、つないだ先でも使えるようにする
    -R | 離れたマシンどうしのコピーを、送り元から直接送る
    -T | 相手が送ってくる名前の確認をしない
    -D =場所:path | 手元の SFTP のプログラム {v} を直接使う
    -S =プログラム:filter | つなぐのに、ssh の代わりに {v} を使う
    -s | 新しい方式（SFTP）でコピーする
    -X =設定 | SFTP の設定 {v} を使う
    `,
    say: (x) => `${x.join(x.role('コピー元')) || 'ファイル'} を${x.has('-r') ? '、中身ごと' : ''} ${x.role('コピー先')[0] || '指定した場所'} へ、${hopOf(x)}ネットワーク越しにコピーする`,
  });
  add('sftp', { fail: sshFail, last: '-P -l', also: '-l', ...sshSays, idle: { '-o': sshLost, '-P': portLost }, vain: '-o -P', say: (x) => (x.args.length ? `${hopOf(x)}${x.arg(0)} につないで、ファイルを送ったり受け取ったりする（${x.has('-b') ? `${x.val('-b')} に書いた操作をする` : '対話しながら使う'}${x.args.length > 1 ? `。つなぐ先にファイルの場所も書いたときは、受け取ったものを ${x.arg(1)} に置く` : ''}）` : null), cat: 'net', sum: '別のマシンにつないで、ファイルを送ったり受け取ったりする（対話しながら使う）', args: '接続先:host 保存先:path?', opts: `${SSH_COMMON}
      * -P =ポート:num | ポート {v} につなぐ
      * -b =ファイル:path | 対話する代わりに、{v} に書いた操作をする
      -r | ディレクトリを中身ごと扱う
      -l =速さ:num | 使う帯域を {v} Kbit/秒までにする` });
  add('ssh-keygen', {
    last: '-f',
    cat: 'net',
    sum: 'ssh で使う鍵の組を作る',
    args: '',
    opts: `
      * -t =種類 | 鍵の種類を {v} にする（ed25519、rsa、ecdsa など）
      * -b =ビット数:num | 鍵の長さを {v} ビットにする
      * -f =ファイル:path | 鍵のファイルを {v} にする
      * -C =コメント | 鍵に {v} というコメントを付ける
      * -N =パスフレーズ | パスフレーズを {v} にする（'' なら付けない）
      * -R =ホスト | known_hosts から、{v} の鍵を消す
      -p | 今ある秘密鍵のパスフレーズを変える
      -l | 鍵の指紋（フィンガープリント）を表示する
      -y | 秘密鍵から、公開鍵を作って表示する
      -F =ホスト | known_hosts から、{v} の鍵を探す
      -q | 途中の知らせを表示しない
      -m =形式 | 鍵のファイルの形式を {v} にする
      -E =方式 | 指紋の計算の方式を {v} にする
    `,
    say: (x) => (x.has('-R') ? `known_hosts に記録した、${x.val('-R')} の鍵を消す` : x.has('-F') ? `known_hosts に記録した、${x.val('-F')} の鍵を探して表示する` : x.has('-l') ? `${x.val('-f') || '鍵'} の指紋を表示する` : x.has('-p') ? `${x.val('-f') || '秘密鍵'} のパスフレーズを変える` : x.has('-y') ? '秘密鍵から、公開鍵を作って表示する' : x.has('-t') || x.has('-f') ? `ssh で使う${x.has('-t') ? ` ${x.val('-t')} の` : ''}鍵の組（秘密鍵と公開鍵）を${x.has('-f') ? ` ${x.val('-f')} に` : ''}作る${x.has('-N') ? (/^(?:''|"")?$/.test(x.raw('-N') || '') ? '（パスフレーズは付けない）' : '（パスフレーズも決める）') : ''}` : null),
  });
  add('ssh-copy-id', { say: (x) => (x.args.length ? `公開鍵${x.val('-i') ? ` ${x.val('-i')} ` : ''}を ${x.arg(0)} に登録する（次からパスワードなしでつなげる）` : null), cat: 'net', sum: '自分の公開鍵を別のマシンに登録する（次からパスワードなしでつなげる）', args: '接続先:host', opts: '* -i [=鍵:path] | 公開鍵 {v} を登録する\n* -p =ポート:num | ポート {v} につなぐ\n-f | もう登録してあるかを確かめない\n-n | 実際には登録せず、登録するはずの鍵を表示する\n-o =設定 | ssh の設定 {v} を指定する', valueNext: ['-i'] });
  add('ssh-add', { modes: '-D -d -l -L', say: (x) => (x.rawArg(0) === '-' ? `${x.input}受け取った秘密鍵を、認証エージェント（鍵を覚えておくもの）に登録する` : null), cat: 'net', sum: '秘密鍵を、認証エージェント（鍵を覚えておくもの）に登録する', given: ['秘密鍵 {*} を、認証エージェント（鍵を覚えておくもの）に登録する'], args: '鍵:path*', opts: '* -l | 登録してある鍵の指紋を表示する\n* -d | 登録から外す\n* -D | すべての鍵を登録から外す\n-L | 登録してある公開鍵を表示する\n-t =時間 | {v} たったら登録から外す' });

  add('rsync', {
    also: '--exclude -u --bwlimit --link-dest --ignore-existing --existing -c --remove-source-files --files-from',
    cat: 'net',
    sum: '違う所だけを送って、ディレクトリやファイルを同じ内容にする',
    args: 'コピー元:remote+ コピー先:remote',
    opts: `
      * -a --archive | 中身ごと、権限、日時、所有者、シンボリックリンクなどを保ってコピーする（-r、-l、-p、-t、-g、-o、-D をまとめたもの）
      * -v --verbose | コピーしたファイルの名前を表示する
      * -z --compress | 送るときに圧縮する
      * -n --dry-run | 実際にはコピーせず、何をするかだけを表示する
      * -h --human-readable | 数を読みやすい形で表示する
      * -P | 進み具合を表示し、途中まで送ったファイルを残す（--partial --progress と同じ）
      * --delete | コピー元にないファイルをコピー先から消す
      * --exclude =パターン:pattern | {v} に合うものを除く
      * -e --rsh =コマンド | つなぐのに {v} を使う
      * -r --recursive | ディレクトリを中身ごとコピーする
      * -u --update | コピー先のほうが新しいファイルは飛ばす
      * --progress | ファイルごとの進み具合を表示する
      -l --links | シンボリックリンクをリンクのままコピーする
      -L --copy-links | シンボリックリンクはリンク先の中身をコピーする
      -p --perms | 権限を保つ
      -t --times | 更新日時を保つ
      -g --group | グループを保つ
      -o --owner | 所有者を保つ（コピー先で管理者のときだけ）
      -D | デバイスのファイルなどを保つ
      -c --checksum | 日時と大きさではなく、中身のチェックサムで違いを調べる
      -H --hard-links | ハードリンクの関係を保つ
      -A --acls | ACL を保つ
      -X --xattrs | 拡張属性を保つ
      -x --one-file-system | 別のファイルシステムのディレクトリには入らない
      -R --relative | コピー元に書いたパスをコピー先にも作る
      -q --quiet | エラー以外を表示しない
      -i --itemize-changes | 何が変わったかを項目ごとに表示する
      -W --whole-file | 違う所だけではなく、ファイル全体を送る
      -b --backup | 置き換えたり消したりするファイルを、残しておく
      -S --sparse | 0 が続く所を、ディスクを使わない形で書く
      --exclude-from =ファイル:path | 除くパターンを {v} から読む
      --include =パターン:pattern | {v} に合うものは除かない
      --bwlimit =速さ | 使う帯域を {v} までにする
      --partial | 途中まで送ったファイルを残す
      --stats | 最後に、送った量などを表示する
      --info =項目 | {v} の情報を表示する
      --existing | コピー先にないファイルは作らない
      --ignore-existing | コピー先にあるファイルは飛ばす
      --remove-source-files | コピーし終えた元のファイルを消す
      --delete-after | コピーし終えてから、余分なファイルを消す
      --delete-excluded | 除いたファイルもコピー先から消す
      --backup-dir =場所:path | -b で残すファイルを {v} に入れる
      --link-dest =場所:path | {v} と同じファイルはコピーせずにハードリンクにする
      --size-only | 大きさが同じなら飛ばす
      --chmod =権限 | コピー先での権限を {v} にする
      --chown =所有者 | コピー先での所有者を {v} にする
      --rsync-path =コマンド | つないだ先で動かす rsync を {v} にする
      --port =ポート:num | rsync のデーモンの、ポート {v} につなぐ
    -0 --from0 | --files-from などの一覧を、ヌル文字の区切りで読む
    -4 --ipv4 | IPv4 だけを使う
    -6 --ipv6 | IPv6 だけを使う
    -8 --8-bit-output | 表示できない文字も、そのまま出す
    -@ --modify-window =秒数:num | 更新した日時の {v} 秒までの違いを、同じとみなす
    -B --block-size =大きさ | 違いを調べるかたまりを {v} バイトにする
    -C --cvs-exclude | .git や *.o など、普通コピーしないものを除く
    -E --executability | 実行できるかの権限だけを引き継ぐ
    -F | それぞれのディレクトリの .rsync-filter に書いたルールを使う
    -I --ignore-times | 日時と大きさが同じでも、すべて調べ直す
    -J --omit-link-times | シンボリックリンクの日時を引き継がない
    -K --keep-dirlinks | コピー先で、ディレクトリを指すシンボリックリンクをディレクトリとして扱う
    -k --copy-dirlinks | ディレクトリを指すシンボリックリンクを、ディレクトリとしてコピーする
    -M --remote-option =オプション | 相手の側だけに、オプション {v} を渡す
    -N --crtimes | 作った日時も引き継ぐ
    -O --omit-dir-times | ディレクトリの日時を引き継がない
    -T --temp-dir =場所:path | 途中のファイルを {v} に置く
    -U --atimes | 読んだ日時も引き継ぐ
    -d --dirs --old-dirs | ディレクトリの中には入らずに、ディレクトリそのものをコピーする
    -f --filter =ルール | コピーするものと除くもののルール {v} を加える
    -m --prune-empty-dirs | 空になるディレクトリを作らない
    -s --secluded-args --protect-args | 名前の空白や * を、相手のシェルに解釈させない
    -y --fuzzy | コピー先に同じファイルがないとき、似たファイルを元にして送る量を減らす
    --append | コピー先のファイルの後ろに、足りない分だけを足す
    --append-verify | 足りない分を足し、終わったあとで全体を確かめる
    --partial-dir =場所:path | 途中までのファイルを {v} に置く
    --inplace | 別の名前で作らずに、コピー先のファイルを直接書き換える
    --files-from =ファイル:path | コピーするファイルの一覧を {v} から読む
    --include-from =ファイル:path | コピーするもののパターンを {v} から読む
    --delete-before | 消すものを、コピーする前に消す
    --delete-during --del | 消すものを、コピーしながら消す
    --delete-delay | 消すものをコピーしながら調べて、コピーしたあとで消す
    --delete-missing-args | 元になくなった引数のファイルを、コピー先から消す
    --ignore-missing-args | 元にない引数のファイルを、エラーにせずに飛ばす
    --ignore-errors | 読み書きの誤りがあっても、消す処理をする
    --force | 空でないディレクトリも、ファイルで置き換えるために消す
    --max-delete =数:num | {v} 個を超えては消さない
    --max-size =大きさ | {v} より大きいファイルをコピーしない
    --min-size =大きさ | {v} より小さいファイルをコピーしない
    --compare-dest =場所:path | {v} にある同じファイルはコピーしない
    --copy-dest =場所:path | {v} にある同じファイルからコピーする
    --copy-unsafe-links | 元の場所の外を指すシンボリックリンクだけ、リンク先をコピーする
    --safe-links | 元の場所の外を指すシンボリックリンクを飛ばす
    --munge-links | シンボリックリンクを、使えない形に変えて安全にコピーする
    --devices | デバイスのファイルもコピーする（管理者だけ）
    --specials | 名前付きパイプなどの特別なファイルもコピーする
    --copy-devices | デバイスを、中身のある普通のファイルとしてコピーする
    --write-devices | デバイスに、ファイルのように書き込む
    --numeric-ids | 所有者を名前で合わせずに、番号のまま引き継ぐ
    --usermap =対応 | 所有者を {v} の対応で書き換える
    --groupmap =対応 | グループを {v} の対応で書き換える
    --super | 管理者でなくても、所有者などを引き継ごうとする
    --fake-super | 所有者などを、拡張した属性に記録しておく
    --list-only | コピーせずに、ファイルの一覧を表示する
    --out-format =形式 | コピーしたものを {v} の形式で表示する
    --log-file =ファイル:path | 記録を {v} に書き込む
    --log-file-format =形式 | 記録の形式を {v} にする
    --no-motd | 相手のサーバーの案内を表示しない
    --password-file =ファイル:path | rsync のサーバーのパスワードを {v} から読む
    --timeout =秒数:num | {v} 秒やり取りがなければ、あきらめる
    --contimeout =秒数:num | {v} 秒でつながらなければ、あきらめる
    --stop-after =分:num | {v} 分たったら止める
    --stop-at =日時 | {v} になったら止める
    --mkpath | コピー先のディレクトリがなければ、途中も含めて作る
    --delay-updates | コピーしたものを、最後にまとめて置き換える
    --sockopts =設定 | 通信の細かい設定を {v} にする
    --address =アドレス | 自分の側のアドレスとして {v} を使う
    --daemon | rsync のサーバーとして動かす
    --config =ファイル:path | サーバーの設定を {v} から読む
    --no-detach | サーバーを裏に回さずに動かす
    --checksum-choice --cc =方式 | 中身を比べる方式を {v} にする
    --compress-choice --zc =方式 | 圧縮の方式を {v} にする（zstd、lz4、zlib など）
    --compress-level --zl =強さ:num | 圧縮の強さを {v} にする
    --skip-compress =拡張子 | {v} のファイルは圧縮せずに送る
    --no-whole-file --no-W | 同じマシンの中でも、違う部分だけをコピーする
    --no-inc-recursive --no-i-r | はじめに、すべてのファイルの一覧を作ってからコピーする
    --no-implied-dirs | -R のとき、途中のディレクトリの権限などを引き継がない
    --preallocate | コピーする前に、必要な場所を確保する
    --fsync | ファイルごとに、ディスクに書き終わるまで待つ
    --open-noatime | 元のファイルの、読んだ日時を変えない
    --suffix =文字 | -b で残すファイルの名前の終わりを {v} にする
    --write-batch =ファイル:path | コピーしながら、変更の中身を {v} にも書き込む
    --only-write-batch =ファイル:path | コピー先は変えずに、変更の中身を {v} に書き込む
    --read-batch =ファイル:path | {v} に書いておいた変更を当てる
    --iconv =文字コード | 名前の文字コードを {v}（手元,相手）で変える
    --outbuf =方式 | 出力をためる単位を {v} にする（N はためない、L は 1 行、B はまとめて）
    --stderr =方式 | 知らせの出し方を {v} にする
    --debug =種類 | デバッグ用に、{v} の詳しい記録を出す
    --trust-sender | 送る側の一覧を確かめずに信じる
    --max-alloc =大きさ | 一度に使うメモリを {v} までにする
    --protocol =番号:num | 古い相手に合わせて、通信の版を {v} にする
    --checksum-seed =数:num | 中身を比べる計算の、もとの数を {v} にする
    --copy-as =ユーザー | コピーする処理をユーザー {v} としてする
    --blocking-io | つなぐプログラムとのやり取りを、待つ方式にする
    `,
    say: (x) => {
      const dry = x.has('-n');
      const src = x.role('コピー元');
      const gone = x.has('--delete', '--delete-before', '--delete-during', '--delete-delay', '--delete-after', '--delete-excluded');
      const to = `${x.join(src) || 'コピー元'} を ${x.role('コピー先')[0] || 'コピー先'} に、違う所だけコピー`;
      if (dry) return `実際にはコピーせずに、${to}${gone ? 'し、コピー元にないファイルをコピー先から消' : ''}すとどうなるかを試す`.replace('コピーすと', 'コピーすると');
      return `${to}する${gone ? '。コピー元にないファイルはコピー先から消す' : ''}`;
    },
  });

  // 2 つ目の引数は大きさなので、traceroute a b のように、相手を 2 つ書くとエラーになる
  const packetFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const o = info.operands[1];
    return o && !o.word.dynamic && !o.word.glob && !/^\d+$/.test(o.word.value) ? `2 つ目の ${C(o.word.text)} が、パケットの大きさを表す数ではないので、エラーになり、調べない` : '';
  };
  add('ping', {
    cat: 'net',
    sum: '相手のマシンに届くかと、返事が来るまでの時間を調べる（Ctrl+C で終わる）',
    args: '相手:host+',
    man: 'ping',
    opts: `
      * -c =回数:num | {v} 回送ったら終わる
      * -i =秒数:num | {v} 秒ごとに送る
      * -W =秒数:num | 返事を {v} 秒まで待つ
      * -w =秒数:num | 全体で {v} 秒たったら終わる
      * -4 | IPv4 だけを使う
      * -6 | IPv6 だけを使う
      -s =大きさ:num | {v} バイトのデータを送る
      -n | アドレスを名前に変えない
      -q | 最後のまとめだけを表示する
      -I =送るインターフェース | ネットワークインターフェース（またはアドレス）{v} から送る
      -M =方式{do:分けない（経路が狭ければ送らない）;want:分けてもよい（手元で調べる）;dont:分けてもよい} | パケットを分けるかを {v} にする
      -t =数:num | 通れる機器の数（TTL）を {v} にする
      -D | 日時も表示する
      -f | とても速く送り続ける
    `,
    // 2 つ以上書くと、最後のものが相手で、その前は途中で通る所
    each: (/** @type {string} */ v, /** @type {any} */ C, /** @type {number} */ k, /** @type {string[]} */ own) => (k < own.length - 1 ? '途中で通る所' : ''),
    say: (x) => `${x.args.length > 1 ? `${x.join(x.args.slice(0, -1))} を通って、${x.args[x.args.length - 1]}` : x.arg(0) || '相手のマシン'} に届くかと、返事が来るまでの時間を${x.has('-c') ? `、${x.val('-c')} 回送って` : ''}調べる${x.has('-c', '-w') ? '' : '（Ctrl+C で終わる）'}`,
  });
  add('traceroute', { say: (x) => (x.args.length ? `${x.arg(0)} までに通る機器を${x.has('-T') ? `、TCP の${x.has('-p') ? `ポート ${x.val('-p')} に送って` : 'データを送って'}` : x.has('-I') ? '、ICMP のデータを送って' : ''}順に表示する${x.has('-n') || x.args.length > 1 ? `（${[x.has('-n') && '名前に変えず、アドレスのまま', x.args.length > 1 && `送るデータの大きさは ${x.arg(1)} バイト`].filter(Boolean).join('。')}）` : ''}` : null), fail: packetFail, cat: 'net', sum: '相手のマシンまでに通る機器を順に表示する', args: '相手:host パケットの大きさ（バイト）?', man: 'traceroute.db traceroute', opts: '* -n | アドレスを名前に変えない（速くなる）\n* -m =数:num | {v} 台先まで調べる\n-I --icmp | ICMP を使う\n-T --tcp | TCP を使う\n-p =ポート:num | ポート {v} を使う\n-w =秒数 | 返事を {v} 秒まで待つ\n-q =回数:num | 1 台ごとに {v} 回送る' });
  add('tracepath', { cat: 'net', sum: '相手のマシンまでに通る機器を順に表示する（管理者でなくても使える）', args: '相手:host', opts: '* -n | アドレスを名前に変えない\n-m =数:num | {v} 台先まで調べる\n-b | 名前とアドレスの両方を表示する' });

  // ip の操作。短く書いたものは、辞書の opName で元の名前にしてから探す
  const VERBS = { show: '表示する', list: '表示する', add: '加える', delete: '消す', flush: 'すべて消す', change: '変える', replace: '置き換える。なければ加える', save: '、あとで restore で戻せる形で出力する', restore: '、save で出力した内容に戻す' };
  // 本物の ip が受け付けない並び。ip sr show のように、見るものを書かずに show だけを書いたものなど
  /** @param {any} info @param {(v: string) => string} C */
  const ipFail = (info, C) => {
    const sub = info.sub ? info.sub.name : '';
    const own = info.operands.map((/** @type {any} */ o) => o.word);
    if (own.some((/** @type {any} */ w) => w.dynamic)) return '';
    const v = own.map((/** @type {any} */ w) => w.value);
    if (/^(?:sr|ioam)$/.test(sub) && /^(?:show|list|add|del|delete|set)$/.test(v[0] || '')) return `${C(`ip ${sub}`)} のすぐ後ろに ${C(v[0])} は書けないので、エラーになる（${C(sub === 'sr' ? 'hmac show' : 'namespace show')} のように、何を${/^(?:show|list)$/.test(v[0]) ? '見る' : '変える'}かを先に書く）`;
    if (sub === 'tunnel' && /^(?:prl|6rd)$/.test(v[0] || '') && /^(?:show|list)$/.test(v[1] || '')) return `${C(`ip tunnel ${v[0]}`)} の後ろに ${C(v[1])} は書けないので、エラーになる`;
    return '';
  };
  add('ip', {
    cat: 'net',
    sum: 'ネットワークの設定を表示する。または、変える',
    style: 'long',
    eqOnly: true,
    args: '',
    opts: `
      * -br -brief | 短い形で表示する
      * -4 | IPv4 だけに絞る
      * -6 | IPv6 だけに絞る
      * -c -color [=いつ]{always:いつも;auto:画面に出すときだけ;never:付けない} | 色を付ける
      -s -stats -statistics | 送った量などの統計も表示する
      -d -details | インターフェースの種類ごとの設定など、細かい情報も表示する
      -o -oneline | 1 つを 1 行で表示する
      -j -json | JSON 形式で表示する
      -p -pretty | JSON などを読みやすい形にする
      -n -netns =名前 | ネットワークの名前空間 {v} の中で行う
      -b -batch =ファイル:path | {v} に書いた操作を順にする
      -force | -batch のとき、途中で失敗しても、残りの操作を続ける
      -r -resolve | 番号の代わりに、名前で表示する
      -N -Numeric | 名前を引かずに、番号で表示する
      -a -all | すべての名前空間に対して行う
    `,
    subs: {
      'address addr a ad': { sum: 'IP アドレス', restWords: true, args: '操作? その他*', verbs: { ...VERBS } },
      'link l li': { sum: 'ネットワークインターフェース（eth0 など、通信の出入り口）', restWords: true, args: '操作? その他*', verbs: { ...VERBS, set: '変える', change: '変える', add: '作る', replace: '置き換える。なければ作る' } },
      'route r ro': { sum: '経路（どこへ送るか）', restWords: true, args: '操作? その他*', verbs: { ...VERBS, get: '調べる', append: '後ろに加える', prepend: '前に加える', test: '、加えられるか調べる' } },
      'neighbour neighbor neigh n': { sum: '近くのマシンの IP アドレスと MAC アドレスの対応', restWords: true, args: '操作? その他*', verbs: { ...VERBS, get: '調べる' } },
      'rule ru': { sum: '経路を選ぶルール', restWords: true, args: '操作? その他*', verbs: { ...VERBS } },
      netns: { sum: 'ネットワークの名前空間', restWords: true, nest: (x) => (/^e(?:x(?:ec?)?)?$/.test(x.args[0] || '') ? 2 : undefined), args: '操作? その他*', verbs: { list: '表示する', show: '表示する', add: '作る', delete: '消す', exec: '中でコマンドを実行する' } },
      monitor: { sum: 'ネットワークの設定の変化', restWords: true, args: '操作? その他*', verbs: {}, base: '表示し続ける' },
      ...Object.fromEntries(Object.entries({
        'maddress maddr': 'マルチキャスト（決まった相手の集まりに送る通信）のアドレス',
        'tunnel tunl': 'トンネル（ほかのネットワークの中を通す、仮の線）',
        'tuntap tap': 'VPN などで使う、仮のインターフェース（tun、tap）',
        'nexthop': '経路の次の送り先（nexthop）',
        'mroute': 'マルチキャストの経路',
        'mrule': 'マルチキャストの経路を選ぶルール',
        'addrlabel': 'IPv6 で自分のアドレスを選ぶときの目印',
        'token': 'IPv6 アドレスの、自動で決まる後ろ半分',
        'ntable ntbl': '近くのマシンの表の、覚えておく時間や数の設定',
        'tcp_metrics tcpmetrics': '相手ごとに覚えている、TCP の速さや遅れの記録',
        'netconf': 'インターフェースごとの、転送などの設定',
        'stats': 'インターフェースの統計',
      }).map(([names, sum]) => [names, { sum, restWords: true, args: '操作? その他*', verbs: { ...VERBS, get: '表示する', set: '変える', on: '取るようにする' } }])),
      xfrm: { sum: 'IPsec（通信の暗号化）の鍵や規則', restWords: true, args: '操作? その他*', verbs: {} },
      vrf: { sum: '仮のルーター（VRF）', restWords: true, nest: (x) => (/^e(?:x(?:ec?)?)?$/.test(x.args[0] || '') ? 2 : undefined), args: '操作? その他*', verbs: { show: '表示する', list: '表示する', identify: '表示する', pids: '表示する', exec: '中でコマンドを実行する' } },
      l2tp: { sum: 'L2TP のトンネル', restWords: true, args: '操作? その他*', verbs: {} },
      fou: { sum: 'UDP に包んで送る通信（FOU、GUE）の受け口', restWords: true, args: '操作? その他*', verbs: { ...VERBS } },
      macsec: { sum: 'MACsec（線の上での暗号化）', restWords: true, args: '操作? その他*', verbs: { ...VERBS, set: '変える', offload: '機器に任せるかを決める' } },
      mptcp: { sum: 'MPTCP（いくつかの経路を使う TCP）', restWords: true, args: '操作? その他*', verbs: {} },
      sr: { sum: '経路を細かく決めて送る仕組み（SRv6）の設定', restWords: true, args: '操作? その他*', verbs: {}, base: '表示する。または、変える' },
      ila: { sum: 'アドレスの付け替え（ILA）', restWords: true, args: '操作? その他*', verbs: { ...VERBS } },
      ioam: { sum: '通り道の記録（IOAM）の設定', restWords: true, args: '操作? その他*', verbs: {}, base: '表示する。または、変える' },
    },
    fail: ipFail,
    say: (x) => {
      if (!x.sub) return x.has('-b') ? `${x.val('-b')} に書いた ip の操作を上から順にする` : null;
      if (x.nested) return `${x.sub.name === 'vrf' ? '仮のルーター（VRF）' : 'ネットワークの名前空間'} ${x.arg(1)} の中で、次のコマンドを実行する`;
      // よく使う形は、インターフェースやアドレスを文に入れる
      const op = root.CommandDict.opName(x.sub, x.rawArg(0));
      const v = x.sub.verbs[op];
      const rest = x.args.slice(v || x.sub.shortOps && op ? 1 : 0);
      const raw = x.texts.slice(1).map((w) => w.value);
      const after = (/** @type {string} */ k) => { const i = raw.indexOf(k); return i >= 0 && rest[i + 1] ? rest[i + 1] : ''; };
      const dev = after('dev');
      if (x.sub.name === 'link' && op === 'set') {
        const at = raw[0] === 'dev' ? 1 : 0;
        const list = raw.slice(at + 1);
        const name = `ネットワークインターフェース ${rest[at] || ''}`;
        if (list.length === 1 && list[0] === 'up') return `${name} を使えるようにする（up）`;
        if (list.length === 1 && list[0] === 'down') return `${name} を使えないようにする（down）`;
        if (list.length === 2 && list[0] === 'mtu') return `${name} で 1 回に送れる大きさ（MTU）を ${rest[at + 2]} バイトにする`;
        if (list.length === 2 && list[0] === 'netns') return `${name} を、名前空間 ${rest[at + 2]} に移す`;
        if (list.length === 2 && list[0] === 'master') return `${name} を、ブリッジなどの ${rest[at + 2]} に入れる`;
        if (list.length === 1 && list[0] === 'nomaster') return `${name} を、入れてあるブリッジなどから外す`;
        if (list.length === 2 && list[0] === 'name') return `${name} の名前を ${rest[at + 2]} に変える`;
        if (rest.length > at + 1) return `${name} の設定を変える（${rest.slice(at + 1).join(' ')}）`;
      }
      if (x.sub.name === 'link' && op === 'add' && after('type')) {
        const name = raw[0] === 'name' ? rest[1] : raw[0] === 'link' ? after('name') || rest[2] : rest[0];
        const kind = { veth: '2 つで 1 組の、仮のケーブルのようなもの', bridge: 'ブリッジ（仮のスイッチ）', vlan: '1 本の線を、番号で分けて使うもの', dummy: '何もつながっていない、仮のもの', bond: 'いくつかをまとめて 1 つにしたもの', wireguard: 'WireGuard', tun: 'VPN などで使う仮のもの' }[raw[raw.indexOf('type') + 1]];
        const peer = raw.includes('peer') ? rest[raw.indexOf('name', raw.indexOf('peer')) + 1] : '';
        return `ネットワークインターフェース ${name}${peer ? ` と、その相手の ${peer}` : ''} を作る（種類は ${after('type')}${kind ? `。${kind}` : ''}）`;
      }
      if (x.sub.name === 'link' && /^(?:del|delete)$/.test(op) && (raw.length === 1 || raw.length === 2 && dev)) return `ネットワークインターフェース ${dev || rest[0]} を消す`;
      if (x.sub.name === 'address' && /^(?:add|del|delete)$/.test(op) && dev && raw.length === 3 && raw[1] === 'dev') return `ネットワークインターフェース ${dev} ${op === 'add' ? 'に、IP アドレス' : 'から、IP アドレス'} ${rest[0]} を${op === 'add' ? '加える' : '外す'}`;
      // ラベルなどを付けたとき、近くのマシンの対応を加えるとき。「名前 値」の組だけでできた形を読む
      if (/^(?:address|neighbour)$/.test(x.sub.name) && /^(?:add|change|replace|del|delete)$/.test(op) && dev && raw.length % 2) {
        const pairs = raw.slice(1).filter((_, k) => k % 2 === 0);
        const LABEL = { label: 'ラベル', broadcast: '全員あての宛先', brd: '全員あての宛先', scope: '使える範囲', valid_lft: '使える時間', preferred_lft: '優先して使う時間', metric: '優先度', nud: '状態' };
        if (pairs.every((k) => k === 'dev' || k === 'lladdr' && x.sub.name !== 'address' || LABEL[k])) {
          const add = !/^del/.test(op);
          const more = pairs.filter((k) => LABEL[k]).map((k) => `${LABEL[k]}は ${after(k)}`);
          const to = `ネットワークインターフェース ${dev} `;
          const what = x.sub.name === 'address' ? `${to}${add ? 'に、' : 'から、'}IP アドレス ${rest[0]} を` : `${to}の先にあるマシンの、IP アドレス ${rest[0]}${after('lladdr') ? ` と MAC アドレス ${after('lladdr')}` : ''} の対応を`;
          return `${what}${v === '消す' && x.sub.name === 'address' ? '外す' : v}${more.length ? `（${more.join('、')}）` : ''}`;
        }
      }
      if (x.sub.name === 'address' && op === 'flush' && dev && raw.length === 2) return `ネットワークインターフェース ${dev} の IP アドレスを、すべて外す`;
      if (/^(?:address|link)$/.test(x.sub.name) && /^(?:show|list)$/.test(op) && raw.length && raw.length <= 2 && (raw.length === 1 || dev)) return `ネットワークインターフェース ${dev || rest[0]} の${x.sub.name === 'address' ? ' IP アドレス' : '状態'}を表示する`;
      if (x.sub.name === 'route' && /^(?:add|replace|del|delete)$/.test(op) && raw.length) {
        const via = after('via');
        const known = raw.length === 1 + (via ? 2 : 0) + (dev ? 2 : 0);
        const to = raw[0] === 'default' ? 'ほかに合うものがない宛先（default）' : `宛先 ${rest[0]}`;
        const how = via && dev ? `${via} を通し、ネットワークインターフェース ${dev} から送る` : via ? `${via} を通す` : dev ? `ネットワークインターフェース ${dev} から送る` : '';
        if (known && /^del/.test(op)) return `${to} への経路${how ? `（${how}もの）` : ''}を消す`;
        if (known && how) return `${to} への通信は、${how}ようにする`.replace('通すように', '通るように');
      }
      if (x.sub.name === 'monitor' && raw.length + 1 && x.args.length) {
        const KIND = { address: 'IP アドレス', link: 'ネットワークインターフェース', mroute: 'マルチキャストの経路', neigh: '近くのマシンの対応', neighbour: '近くのマシンの対応', netconf: 'インターフェースごとの設定', nexthop: '経路の次の送り先', nsid: '名前空間の番号', prefix: 'IPv6 アドレスの前半', route: '経路', rule: '経路を選ぶルール', stats: '統計' };
        const list = x.texts.map((w) => root.CommandDict.opName(x.sub, w.value));
        const at = list.findIndex((v) => !KIND[v]);
        const kinds = (at < 0 ? list : list.slice(0, at)).map((v) => KIND[v]);
        const more = [dev && `インターフェース ${dev} のものだけ`, list.includes('label') && '何の変化かを、行の頭に付ける', list.includes('all-nsid') && 'ほかの名前空間のものも出す', after('file') && `${after('file')} に残した記録から読む`].filter(Boolean);
        return `ネットワークの設定${kinds.length ? `のうち、${x.join(kinds)}` : ''}の変化を${after('file') ? '表示する' : '、表示し続ける'}${more.length ? `（${more.join('。')}）` : ''}`;
      }
      if (x.sub.name === 'link' && op === 'property' && /^(?:add|del)/.test(raw[0] || '') && raw.includes('altname') && dev) return `ネットワークインターフェース ${dev} ${raw[0] === 'add' ? 'に、' : 'から、'}別名 ${x.join(rest.slice(raw.indexOf('altname') + 1).filter((_, k) => raw[raw.indexOf('altname') + 1 + k] !== 'altname'))} を${raw[0] === 'add' ? '付ける' : '外す'}`;
      if (x.sub.name === 'netns' && op === 'pids' && raw.length === 1) return `ネットワークの名前空間 ${rest[0]} で動いているプロセスの番号を表示する`;
      if (x.sub.name === 'netns' && op === 'identify') return `${raw.length ? `プロセス ${rest[0]}` : 'このシェル'} が入っている、ネットワークの名前空間の名前を表示する`;
      if (x.sub.name === 'netns' && op === 'monitor') return 'ネットワークの名前空間が作られたり消されたりするのを、表示し続ける（Ctrl+C で終わる）';
      if (x.sub.name === 'netns' && op === 'set' && raw.length === 2) return `ネットワークの名前空間 ${rest[0]} に、番号 ${rest[1]} を付ける`;
      if (x.sub.name === 'netns' && op === 'attach' && raw.length === 2) return `プロセス ${rest[1]} が入っているネットワークの名前空間に、${rest[0]} という名前を付ける`;
      if (x.sub.name === 'route' && op === 'get' && raw.length === 1) return `${rest[0]} に送るときに使われる経路を調べる`;
      if (x.sub.name === 'netns' && /^(?:add|del|delete)$/.test(op) && raw.length === 1) return `ネットワークの名前空間 ${rest[0]} を${v}`;
      if (x.sub.name === 'route' && /^(?:show|list|)$/.test(op || '') && raw.length === 2 && raw[0] === 'table') return raw[1] === 'all' ? 'すべての表の経路（どこへ送るか）を表示する' : `表 ${rest[1]} の経路（どこへ送るか）を表示する`;
      if (x.sub.name === 'vrf' && op === 'pids' && raw.length === 1) return `仮のルーター（VRF）${rest[0]} を使っているプロセスの番号を表示する`;
      if (x.sub.name === 'vrf' && op === 'identify') return `${raw.length ? `プロセス ${rest[0]}` : 'このシェル'} が使っている、仮のルーター（VRF）の名前を表示する`;
      if (x.sub.name === 'tunnel' && /^(?:add|change|del|delete)$/.test(op) && rest[0]) return `トンネル（ほかのネットワークの中を通す、仮の線）${rest[0]} を${{ add: '作る', change: '変える' }[op] || '消す'}${rest.length > 1 ? `（${rest.slice(1).join(' ')}）` : ''}`;
      if (x.sub.acts && root.CommandDict.actOf(x.sub, x.texts.map((/** @type {any} */ w) => w.value), true)) return null;
      // 1 語では「…を表示する」の形に入らない操作
      const other = {
        'link property': `ネットワークインターフェースの別名（altname）を${/^a/.test(raw[0] || '') ? '付ける' : /^d/.test(raw[0] || '') ? '外す' : '変える'}`,
        'netns set': 'ネットワークの名前空間に、番号を付ける',
        'netns attach': 'プロセスが入っているネットワークの名前空間に、名前を付ける',
        'tunnel prl': 'トンネル（ISATAP）の、信頼するルーターの一覧を変える',
        'tunnel 6rd': 'トンネル（6rd）の、IPv6 のアドレスの割り当て方を変える',
        'nexthop bucket': '経路の次の送り先（nexthop）のグループの、送り分けの枠を表示する',
      }[`${x.sub.name} ${op}`];
      // SRv6 と IOAM は、2 語目が操作。何も書かないと、使い方が出る
      if (/^(?:sr|ioam)$/.test(x.sub.name) && !x.args.length) return `${x.code(`ip ${x.sub.name}`)} の使い方を表示する`;
      if (/^(?:sr|ioam)$/.test(x.sub.name) && x.args.length === 1 || x.sub.name === 'link' && op === 'property' && !raw.length) return null;
      if (/^(?:sr|ioam)$/.test(x.sub.name) && x.args.length) {
        const kind = { hmac: '確かめるための鍵', tunsrc: '包んで送るときの送り元のアドレス', namespace: '名前空間', schema: '記録の決まり（スキーマ）' }[op];
        const verb = { show: '表示する', list: '表示する', set: '決める', add: '作る', del: '消す', delete: '消す' }[x.rawArg(1) || ''];
        if (kind && verb) return `${x.sub.sum.replace(/の設定$/, '')}の、${kind}を${verb}${x.args.length > 2 ? `（${x.args.slice(2).join(' ')}）` : ''}`;
      }
      if (other) return `${other}${rest.length ? `（${rest.join(' ')}）` : ''}`;
      const what = x.sub.name === 'route' && op === 'get' ? '相手に送るときに使われる経路' : x.sub.sum;
      return `${what}を${v || x.sub.base || '表示する'}${rest.length ? `（${rest.join(' ')}）` : ''}`;
    },
  });
  // ss の絞り込みの式。読めない式（or や not など）は null
  /** @param {string} src @param {(v: string) => string} code */
  function ssFilter(src, code) {
    const STATE = { established: 'つながっている', 'time-wait': '終わったあと、しばらく残っている（TIME-WAIT）', 'close-wait': '相手が終えて、こちらが閉じるのを待っている（CLOSE-WAIT）', 'syn-sent': 'つなごうとしている途中の（SYN-SENT）', 'syn-recv': 'つながれる途中の（SYN-RECV）', 'fin-wait-1': '終わる途中の（FIN-WAIT-1）', 'fin-wait-2': '終わる途中の（FIN-WAIT-2）', 'last-ack': '終わる途中の（LAST-ACK）', closing: '終わる途中の（CLOSING）', listening: '待ち受けている', listen: '待ち受けている', closed: '閉じている', connected: '待ち受けや、閉じたものを除いた', all: 'すべての' };
    const WHO = { dport: '相手のポート', sport: 'こちらのポート', dst: '相手', src: 'こちらのアドレス' };
    const OP = { '=': '', '==': '', eq: '', '!=': 'でない', ne: 'でない', '>': 'より大きい', gt: 'より大きい', '<': 'より小さい', lt: 'より小さい', '>=': '以上の', ge: '以上の', '<=': '以下の', le: '以下の' };
    const words = src.replace(/([()])/g, ' $1 ').trim().split(/\s+/).filter((w) => !/^(?:[()]|and|&&?)$/.test(w));
    let state = '';
    const conds = [];
    while (words.length) {
      const w = words.shift() || '';
      if (w === 'state') { if (state || !Object.prototype.hasOwnProperty.call(STATE, words[0] || '')) return null; state = STATE[words.shift() || '']; continue; }
      if (!Object.prototype.hasOwnProperty.call(WHO, w)) return null;
      const op = Object.prototype.hasOwnProperty.call(OP, words[0] || '') ? words.shift() || '' : '=';
      const v = words.shift();
      if (!v) return null;
      conds.push([`${WHO[w]}が ${code(/port$/.test(w) ? v.replace(/^:/, '') : v)} `, OP[op]]);
    }
    return { state, cond: conds.map(([t, o], k) => `${t}${o ? (k < conds.length - 1 && /い$/.test(o) ? `${o.replace(/い$/, 'く')}、` : o) : k < conds.length - 1 ? 'で、' : 'の'}`).join('') };
  }
  add('ss', {
    cat: 'net',
    sum: 'ネットワークの接続と、待ち受けているポートを表示する',
    args: '条件*',
    opts: `
      * -t --tcp | TCP を表示する
      * -u --udp | UDP を表示する
      * -l --listening | 待ち受けているものだけを表示する
      * -n --numeric | ポートを名前（http など）に変えず、番号で表示する
      * -p --processes | 使っているプロセスも表示する（ほかのユーザーの分は管理者のときだけ）
      * -a --all | 待ち受けているものも、つながっているものも表示する
      * -s --summary | 数のまとめを表示する
      -r --resolve | アドレスとポートを名前に変える
      -4 --ipv4 | IPv4 だけを表示する
      -6 --ipv6 | IPv6 だけを表示する
      -x --unix | Unix ドメインソケットを表示する
      -e --extended | ユーザーの番号やソケットの番号も表示する
      -i --info | TCP の内部の情報も表示する
      -o --options | タイマーの情報も表示する
      -m --memory | メモリの使用量も表示する
      -H --no-header | 見出しを表示しない
      -K --kill | 合った接続を無理に切る
    `,
    say: (x) => {
      const p = [x.has('-t') && 'TCP', x.has('-u') && 'UDP', x.has('-x') && 'Unix ドメインソケット'].filter(Boolean).join(' と ');
      const own = p ? `${p} の` : 'ネットワークの';
      const src = x.texts.map((/** @type {ShellWord} */ w) => w.value).join(' ');
      if (x.has('-s')) return 'ネットワークの接続の数のまとめを表示する';
      const f = x.args.length ? ssFilter(src, x.code) : { state: '', cond: '' };
      const cond = f ? f.cond && `、${f.cond}もの` : `、${x.code(src)} に合うもの`;
      const what = f && f.state ? `、${f.state}接続` : x.has('-l') ? '、待ち受けているポート' : x.has('-a') ? '接続と、待ち受けているポート' : 'つながっている接続';
      return `${own}${what}${cond ? `のうち${cond}` : ''}を${x.has('-K') ? '無理に切る' : '表示する'}${x.has('-p') ? '（使っているプロセスも）' : ''}`;
    },
  });
  add('netstat', {
    cat: 'net',
    sum: 'ネットワークの接続や経路を表示する（古いコマンド。今は ss や ip を使う）',
    args: '',
    opts: `
      * -t --tcp | TCP を表示する
      * -u --udp | UDP を表示する
      * -l --listening | 待ち受けているものだけを表示する
      * -n --numeric | 名前に変えず、番号で表示する
      * -p --program | 使っているプロセスも表示する
      * -a --all | 待ち受けているものも、つながっているものも表示する
      * -r --route | 経路の一覧を表示する
      -i --interfaces | ネットワークインターフェースごとの統計を表示する
      -s --statistics | 統計を表示する
      -e --extend | ユーザーと inode の番号も表示する
      -c --continuous | 1 秒ごとに表示し続ける
    `,
    say: (x) => {
      const old = '（古いコマンド。今は ss や ip を使う）';
      if (x.has('-r')) return `通信の経路の一覧を表示する${old}`;
      if (x.has('-i') || x.has('-s')) return `${x.has('-i') ? 'ネットワークインターフェース' : 'プロトコル（TCP など）'}ごとの統計を表示する${old}`;
      const p = [x.has('-t') && 'TCP', x.has('-u') && 'UDP'].filter(Boolean).join(' と ');
      return `${p ? `${p} の` : 'ネットワークの'}${x.has('-l') ? '、待ち受けているポート' : x.has('-a') ? '接続と、待ち受けているポート' : 'つながっている接続'}を表示する${x.has('-p') ? '。使っているプロセスも表示する' : ''}${old}`;
    },
  });
  add('ifconfig', { cat: 'net', sum: 'ネットワークインターフェースの設定を表示する。または、変える（古いコマンド。今は ip を使う）', args: 'インターフェース? 設定*', say: (x) => { const a = x.args.map((_, k) => x.rawArg(k)); if (a.length < 2) return a.length ? `ネットワークインターフェース ${x.arg(0)} の設定を表示する` : null; const out = []; for (let k = 1; k < a.length; k++) { const w = a[k]; if (w === 'up') out.push('使えるようにする'); else if (w === 'down') out.push('止める'); else if (w === 'mtu') out.push(`1 回に送る大きさ（MTU）を ${x.arg(++k)} にする`); else if (w === 'netmask') out.push(`ネットマスクを ${x.arg(++k)} にする`); else if (w === 'broadcast') out.push(`ブロードキャストのアドレスを ${x.arg(++k)} にする`); else if (w === 'add') out.push(`IPv6 のアドレス ${x.arg(++k)} を加える`); else if (w === 'del') out.push(`IPv6 のアドレス ${x.arg(++k)} を外す`); else if (w === 'hw') { out.push(`MAC アドレスを ${x.arg(k + 2)} に変える`); k += 2; } else if (w === 'promisc') out.push('流れてくる通信をすべて受け取るようにする'); else if (w === '-promisc') out.push('自分あての通信だけを受け取るようにする'); else if (/^[\d.]+(?:\/\d+)?$|^\$/.test(w)) out.push(`IP アドレスを ${x.arg(k)} にする`); else return null; } if (out.includes(undefined)) return null; const plain = out.length === 1 && /^(?:使える|止める)/.test(out[0]); return `ネットワークインターフェース ${x.arg(0)} ${plain ? 'を' : 'の'}${out.map((t, k) => (k < out.length - 1 ? t.replace(/にする$/, 'にし').replace(/加える$/, '加え').replace(/外す$/, '外し').replace(/変える$/, '変え').replace(/止める$/, '止め') : t)).join('、')}`; }, opts: '* -a | 止まっているものも表示する\n-s | 短い形で表示する' });
  add('dig', {
    cat: 'net',
    sum: 'DNS に問い合わせて、名前や IP アドレスを調べる',
    args: '調べるもの*',
    // +short や @8.8.8.8 のような書き方がある
    plusWords: { '+short': '答えだけを、短く表示する', '+noall': 'すべての表示を消す（+answer などと組み合わせる）', '+answer': '答えの部分を表示する', '+trace': 'いちばん上のサーバーから、順にたどって調べる', '+tcp': 'TCP で問い合わせる', '+dnssec': 'DNSSEC の情報も求める', '+norecurse': 'ほかのサーバーに問い合わせないように頼む', '+multiline': '読みやすいように、いくつかの行に分けて表示する' },
    opts: `
      * -x =アドレス | IP アドレス {v} から、名前を調べる
      * -t =種類 | {v} の種類の記録を調べる
      -p =ポート:num | ポート {v} に問い合わせる
      -4 | IPv4 だけを使う
      -6 | IPv6 だけを使う
      -f =ファイル:path | 調べるものを {v} から読む
    `,
    argNote: (v) => (/^@/.test(v) ? 'このサーバーに問い合わせる' : /^(A|AAAA|MX|NS|TXT|CNAME|SOA|PTR|SRV|CAA|ANY|DS|DNSKEY)$/i.test(v) ? ({ A: '記録の種類。IPv4 アドレス', AAAA: '記録の種類。IPv6 アドレス', MX: '記録の種類。メールのサーバー', NS: '記録の種類。この名前を管理するサーバー', TXT: '記録の種類。文字の情報（SPF など）', CNAME: '記録の種類。別名', SOA: '記録の種類。管理の情報', PTR: '記録の種類。アドレスから引く名前', SRV: '記録の種類。サービスの場所', CAA: '記録の種類。証明書を出してよい認証局', ANY: '記録の種類。すべて', DS: '記録の種類。DNSSEC の鍵の情報', DNSKEY: '記録の種類。DNSSEC の公開鍵' }[v.toUpperCase()]) : null),
    say: (x) => (x.has('-x') ? `IP アドレス ${x.val('-x')} の名前を DNS に問い合わせて調べる` : (() => {
      const at = x.args.filter((a) => a.startsWith('\u0001@'));
      const type = x.texts.map((w) => w.value).find((v) => /^(?:A|AAAA|MX|NS|TXT|CNAME|SOA|PTR|SRV|CAA|ANY|DS|DNSKEY)$/i.test(v)) || x.raw('-t');
      const names = x.args.filter((a, k) => !at.includes(a) && x.rawArg(k) !== type);
      return names.length ? `${x.join(names)} の${type ? ` ${x.code(type)} の記録` : 'IP アドレス'}を DNS に問い合わせて${x.pluses.includes('+trace') ? '、いちばん上のサーバーから順にたどって' : ''}調べる${at.length ? `（聞く相手は ${x.code(at[0].replace(/[\u0001\u0002@]/g, ''))}）` : ''}${x.pluses.includes('+short') ? '。答えだけを短く表示する' : ''}` : null;
    })()),
  });
  add('nslookup', { say: (x) => (x.args.length ? `${x.arg(0)} の${x.has('-type') ? ` ${x.val('-type')} の記録` : '名前や IP アドレス'}を DNS で調べる${x.args.length > 1 ? `（聞く相手は ${x.arg(1)}）` : ''}` : null), cat: 'net', sum: 'DNS に問い合わせて、名前や IP アドレスを調べる', args: '調べるもの? サーバー?', style: 'long', looseDash: true, opts: '* -type -query =種類 | {v} の種類の記録を調べる\n-debug | やり取りした中身も表示する' });
  add('host', { say: (x) => (x.args.length ? `${x.arg(0)} の${x.has('-t') ? ` ${x.val('-t')} の記録` : '名前や IP アドレス'}を DNS で調べる${x.args.length > 1 ? `（聞く相手は ${x.arg(1)}）` : ''}` : null), cat: 'net', sum: 'DNS に問い合わせて、名前や IP アドレスを調べる', args: '調べるもの サーバー?', opts: '* -t =種類 | {v} の種類の記録を調べる\n* -a | 詳しい情報をすべて表示する\n-v | 問い合わせと返事の中身を、すべて表示する\n-W =秒数:num | 返事を {v} 秒まで待つ' });
  // 待ち受けるときの引数は「アドレス ポート」。OpenBSD 版の nc と、ncat 7.94 で確かめた
  const ncFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const own = info.operands;
    const has = (/** @type {string} */ n) => info.opts.some((/** @type {any} */ o) => o.opt.names.includes(n));
    const ncat = info.spec.name === 'ncat', listen = has('-l');
    // ほかに何を書いても、使い方を表示して終わる
    if (has('-h')) return `${C(info.nameWord.text)} の使い方を表示する`;
    const stop = `エラーになり、${listen ? '待ち受けない' : 'つながない'}`;
    const sure = own.filter((/** @type {any} */ o) => !o.word.dynamic && !o.word.glob);
    if (has('-U')) return sure.length > 1 ? `${C('-U')} では、ソケットのファイルのほかに、ポートなどを書けないので、${stop}` : '';
    if (ncat && listen && has('-z')) return `${C('-l')} と ${C('-z')} は、一緒に書けないので、${stop}`;
    if (sure.length < own.length) return '';
    if (listen && own.length > 2) return `ポートを 2 つ以上書いているので、${stop}`;
    if (listen && own.length === 2 && /^\d+$/.test(own[0].word.value)) return `1 つ目の ${C(own[0].word.text)} が、待ち受けるアドレスとして読まれるので、${stop}`;
    if (listen && ncat && own.length === 1 && (has('-p') ? /^\d+$/ : /^\d{6,}$/).test(own[0].word.value)) return `${C(own[0].word.text)} が、待ち受けるアドレスとして読まれるので、${stop}`;
    if (!listen && own.length > 2 && ncat) return `${C('ncat')} では、ポートを 1 つしか書けないので、${stop}`;
    // サービスの名前（http など）は、nc では通る。待ち受けるときの大きすぎる番号も、nc ではエラーにならない
    const ports = listen ? (own.length > 1 ? own.slice(1) : ncat && !has('-p') && /^\d{1,5}$/.test(own[0] ? own[0].word.value : '') ? own : []) : own.slice(1);
    for (const o of ports) {
      const v = o.word.value;
      if (ncat && !/^\d+$/.test(v)) return `${C('ncat')} では、ポートを、${/^\d+-\d+$/.test(v) ? `${C(v)} のような範囲では書けない` : `${C(v)} のような名前では書けない`}ので、${stop}`;
      const list = /^\d+(?:-\d+)?$/.test(v) && (ncat || !listen) ? v.split('-').map(Number) : [];
      if (list.some((/** @type {number} */ n) => n > 65535 || !n && !ncat)) return `ポートの番号は ${C(ncat ? '0' : '1')} から ${C('65535')} までなので、${C(v)} はエラーになり、${listen ? '待ち受けない' : 'つながない'}`;
    }
    return '';
  };
  const ncSay = (/** @type {any} */ x) => {
    const ncat = x.name === 'ncat', n = x.args.length;
    const run = x.has('-e', '-c') ? `相手に ${x.val('-e') || x.val('-c')} を操作させる` : '';
    const talk = run || 'データをやり取りする';
    if (x.has('-U')) return n ? `ソケットのファイル ${x.arg(0)} ${x.has('-l') ? `で待ち受けて、${run || '受け取ったものを表示する'}` : x.has('-z') ? 'につながるかを調べる' : `につないで、${talk}`}` : null;
    if (x.has('-l')) {
      const only = ncat && n === 1 && (x.has('-p') || !/^(?:\d{1,5}$|[$`])/.test(x.rawArg(0)));
      const at = n > 1 || only ? `${x.arg(0)} の` : '';
      const port = x.val('-p') || (only ? '' : x.args[n - 1]) || (ncat ? x.code('31337') : '');
      return `${at}ポート ${port} で待ち受けて、${run || '受け取ったものを表示する'}`;
    }
    const port = n > 1 ? ` のポート ${x.join(x.args.slice(1))}` : ncat && n ? ` のポート ${x.code('31337')}` : '';
    if (x.has('-z')) return `${x.arg(0) || '相手'}${port} につながるかを調べる`;
    if (!port) return null;
    const turn = n > 2 || /^\d+-\d+$/.test(x.rawArg(1) || '');
    return `${x.arg(0)}${port} に${x.has('-u') ? '、UDP で' : ''}${turn ? `${x.has('-u') ? '' : '、'}1 つずつ順に` : ''}つないで、${talk}`;
  };
  const ncArgs = (/** @type {any} */ x) => (x.has('-U') ? 'ソケット:path?' : !x.has('-l') ? '相手:host? ポート*' : x.count > 1 ? '待ち受けるアドレス:host ポート' : x.has('-p') ? '' : 'ポート?');
  add('nc netcat', {
    longFrom: 'ncat',
    fail: ncFail,
    also: '-u -g -G',
    cat: 'net',
    sum: 'TCP や UDP で、つないだり待ち受けたりして、データをやり取りする',
    man: 'nc_openbsd nc',
    args: ncArgs,
    opts: `
      * -z | つながるかだけを調べて、データは送らない
      * -v | つながったかなどを表示する
      * -l | つなぐ代わりに、待ち受ける
      * -u | TCP の代わりに UDP を使う
      * -w =秒数:num | {v} 秒で待つのをやめる
      * -n | 名前を引かない（IP アドレスだけを使う）
      -p =ポート | 手元のポートを {v} にする
      -U | ネットワークの代わりに、ソケットのファイル（同じマシンの中のプログラムどうしの通り道）を使う
      -k | -l のとき、接続が終わっても待ち受け続ける
      -4 | IPv4 だけを使う
      -6 | IPv6 だけを使う
      -x =プロキシ | プロキシ {v} を通す
      -e =コマンド | つながった相手に {v} を操作させる（版によっては使えない）
      -c =コマンド | つながった相手に、シェルで動かした {v} を操作させる（版によっては使えない）
      -o =ファイル:path | やり取りした中身を {v} にも書き込む（版によっては使えない）
      -g =アドレス | 途中で通る所を {v} にする（版によっては使えない）
      -G =数:num | -g で書いた所の、どこまで進んだかを {v} にする（版によっては使えない）
      -h | 使い方を表示する
      -r | ポートを、順番どおりではなくランダムに使う
    `,
    say: ncSay,
  });
  add('ncat', {
    fail: ncFail,
    also: '-u --ssl -k',
    cat: 'net',
    noman: true,
    sum: 'TCP や UDP で、つないだり待ち受けたりして、データをやり取りする（nmap に付いてくる nc）',
    args: (x) => (x.has('-l', '--listen') && x.count === 1 && x.has('-p') ? '待ち受けるアドレス:host' : ncArgs(x)),
    opts: `
      * -l --listen | つなぐ代わりに、待ち受ける
      * -k --keep-open | -l のとき、接続が終わっても待ち受け続ける
      * -v --verbose | つながったかなどを表示する
      * -z | つながるかだけを調べて、データは送らない
      * -u --udp | TCP の代わりに UDP を使う
      * --ssl | 通信を SSL/TLS で暗号化する
      * -p --source-port =ポート | 手元のポートを {v} にする
      * -w --wait =時間 | つながるまで {v} だけ待つ（単位を書かなければ秒）
      -i --idle-timeout =時間 | {v} の間やり取りがなければ終わる（単位を書かなければ秒）
      -U --unixsock | ネットワークの代わりに、ソケットのファイル（同じマシンの中のプログラムどうしの通り道）を使う
      -e --exec =コマンド | つながった相手に {v} を操作させる
      -c --sh-exec =コマンド | つながった相手に、シェルで動かした {v} を操作させる
      -n --nodns | 名前を引かない（IP アドレスだけを使う）
      -s --source =アドレス | 手元のアドレスを {v} にする
      -m --max-conns =数:num | 同時につなげる相手を {v} 個までにする
      -d --delay =時間 | 読み書きのたびに {v} 待つ（単位を書かなければ秒）
      -o --output =ファイル:path | やり取りした中身を {v} にも書き込む
      -x --hex-dump =ファイル:path | やり取りした中身を、16 進数で {v} にも書き込む
      -C --crlf | 行の終わりを、Windows と同じ形（CRLF）にして送る
      -4 | IPv4 だけを使う
      -6 | IPv6 だけを使う
      --append-output | -o や -x のファイルを空にせず、後ろに書き足す
      --send-only | 送るだけで、受け取ったものは無視する
      --recv-only | 受け取るだけで、何も送らない
      --allow =相手 | {v} からだけ、つなげるようにする
      --deny =相手 | {v} からは、つなげないようにする
      --broker | つながった相手どうしで、データをやり取りできるようにする
      --chat | かんたんなチャットの場所を作る
      --proxy =プロキシ | プロキシ {v} を通す
      --proxy-type =種類 | プロキシの種類を {v}（http、socks4、socks5）とする
      --proxy-auth =名前とパスワード | プロキシに {v} でログインする
      --ssl-cert =ファイル:path | 待ち受けるときの証明書を {v} から読む
      --ssl-key =ファイル:path | 待ち受けるときの秘密鍵を {v} から読む
      --ssl-verify | 相手の証明書が正しいかを確かめる
      --sctp | TCP の代わりに SCTP を使う
      -t --telnet | telnet の決まりにも答える
      --no-shutdown | 入力が終わっても、受け取るほうは続ける
      --lua-exec =ファイル:path | つながった相手に、Lua のプログラム {v} を操作させる
      --allowfile =ファイル:path | {v} に書いた相手からだけ、つなげるようにする
      --denyfile =ファイル:path | {v} に書いた相手からは、つなげないようにする
      --proxy-dns =方法 | つなぐ相手の名前を引く所を {v}（local、remote、both、none）にする
      --ssl-trustfile =ファイル:path | 信用する証明書を {v} から読む
      --ssl-ciphers =方式 | 使う暗号の方式を {v} にする
      --ssl-servername =名前 | 相手に伝えるサーバーの名前（SNI）を {v} にする
      --ssl-alpn =方式 | 使える通信の方式として、{v}（h2 など）を相手に伝える
      --vsock | 仮想マシンと、それを動かしているマシンの間の通り道（vsock）を使う
      -g =アドレス | 途中で通る所を {v} にする
      -G =数:num | -g で書いた所の、どこまで進んだかを {v} にする
      -h | 使い方を表示する
    `,
    say: ncSay,
  });
  add('telnet', { given: ['{1} につなぐ（暗号化しない）', '{1} のポート {2} につなぐ（暗号化しない。つながるかを調べるのによく使う）'], cat: 'net', noman: true, sum: '相手のマシンのポートにつなぐ（暗号化しない。つながるかを調べるのによく使う）', args: '相手:host? ポート?', opts: '' });
  add('tcpdump', {
    longNames: true,
    literalEq: true,
    modes: '-L -J -d',
    say: (x) => (x.has('-r') ? `${x.val('-r')} に保存したパケット` : `${x.has('-i') ? `${x.raw('-i') === 'any' ? 'すべてのインターフェース' : x.val('-i')} を` : ''}流れているパケット`) + (x.args.length ? `のうち、${x.code(x.texts.map((w) => w.value).join(' '))} に合うもの` : '') + (x.has('-w') ? `を ${x.val('-w')} に保存する` : 'を表示する') + (x.has('-c') ? `（${x.val('-c')} 個で終わる）` : '') + (x.has('-r') ? '' : '（管理者の権限が必要）'),
    cat: 'net',
    sum: '流れているパケットを表示する（管理者の権限が必要）',
    args: '条件:raw*',
    man: 'tcpdump',
    opts: `
      * -i --interface =インターフェース | ネットワークインターフェース {v} を見る（any ならすべて）
      * -n | アドレスやポートを名前に変えない
      * -c =数:num | {v} 個受け取ったら終わる
      * -w =ファイル:path | 表示する代わりに、{v} に書き込む
      * -r =ファイル:path | {v} に書き込んだものを読む
      * -A | 中身を文字で表示する
      * -X | 中身を 16 進数と文字で表示する
      -v | 詳しく表示する（重ねるほど詳しくなる）
      -e | MAC アドレスなども表示する
      -s --snapshot-length =大きさ:num | 1 つのパケットから {v} バイトまで取る
      -q | 短く表示する
      -t | 時刻を表示しない
      -D --list-interfaces | 見られるネットワークインターフェースの一覧を表示する
      -l | 1 行ごとに出力する
      -C =大きさ | ファイルが {v}（およそ 100 万バイト単位）を超えたら、次のファイルに書く
      -W =数:num | -C などで作るファイルを {v} 個までにする
      -G =秒数:num | {v} 秒ごとに、次のファイルに書く
    -# --number | パケットに番号を付けて表示する
    -B --buffer-size =大きさ:num | ためておく場所を {v} KB にする
    --count | 中身の代わりに、数だけを表示する（-r と使う）
    -Q --direction =向き{in:入ってくるもの;out:出ていくもの;inout:両方} | 向きが「{v}」のパケットだけに絞る
    -K --dont-verify-checksums | 壊れていないかを確かめる値（チェックサム）を確かめない
    --immediate-mode | バッファにためずに、届いたらすぐに表示する
    -y --linktype =種類 | 通信の種類を {v} とする
    -L --list-data-link-types | 使える通信の種類の一覧を表示する
    -J --list-time-stamp-types | 使える時刻の種類の一覧を表示する
    -j --time-stamp-type =種類 | 時刻の種類を {v} にする
    --time-stamp-precision =細かさ | 時刻の細かさを {v}（micro か nano）にする
    -I --monitor-mode | 無線のすべての通信を受け取る（モニターモード）
    -O --no-optimize | 条件の最適化をしない
    -p --no-promiscuous-mode | 自分あて以外のパケットは受け取らない（プロミスキャスモードにしない）
    -U --packet-buffered | -w のファイルに、1 つ届くたびに書く
    --print | -w のときも、画面に表示する
    -S --absolute-tcp-sequence-numbers | TCP の番号を、差ではなくそのまま表示する
    -F =ファイル:path | 条件を {v} から読む
    -N | ホストの名前から、ドメインを省く
    -T =種類 | パケットを、{v} のやり取りとして読む
    -H | 無線メッシュ（802.11s）のヘッダーを読み取る
    -V =ファイル:path | 読むファイルの名前の一覧を {v} から読む
    -XX | リンク層（イーサネットなど）のヘッダーも含めて、16 進数と文字で表示する
    -x | 中身を 16 進数で表示する
    -xx | リンク層（イーサネットなど）のヘッダーも含めて、中身を 16 進数で表示する
    -Z --relinquish-privileges =ユーザー | 機器を開いたあと、ユーザー {v} の権限で動く
    -b | BGP の番号を、点で区切った形で表示する
    -d | 条件を、読める形の命令にして表示して終わる
    -f | 外のアドレスを、名前にせず数字で表示する
    -h | 使い方を表示する
    -tt | 時刻を、1970 年からの秒で表示する
    -ttt | 前のパケットからの時間を表示する
    -tttt | 日付と時刻を表示する
    -ttttt | 最初のパケットからの時間を表示する
    -vv | もっと詳しく表示する
    -vvv | いちばん詳しく表示する
    -z =コマンド:prog | -C や -G でファイルを分けるたびに、そのファイルに {v} を動かす
    `,
  });
  // route add default gw 192.168.1.1 や route add -net 10.0.0.0/8 gw 192.168.1.1 など
  const ROUTE = (x) => {
    const act = { add: '加える', del: '消す' }[x.rawArg(0)];
    if (!act) return null;
    const at = (/** @type {string} */ name) => x.args.findIndex((_, k) => x.rawArg(k) === name);
    const to = x.args.findIndex((_, k) => k > 0 && !/^(?:-net|-host|default|gw|dev|netmask|metric)$/.test(x.rawArg(k)) && !/^(?:gw|dev|netmask|metric)$/.test(x.rawArg(k - 1)));
    const dest = at('default') > 0 ? 'ほかにルールのない宛先' : to > 0 ? `宛先 ${x.arg(to)} ` : '';
    const gw = at('gw') > 0 ? `${x.arg(at('gw') + 1)} を通す` : '';
    return `${dest ? `${dest}への通信の経路を` : '通信の経路を'}${act}${gw ? `（${gw}）` : ''}`;
  };
  add('route', { cat: 'net', sum: '通信の経路の一覧を表示する。または、変える（古いコマンド。今は ip route を使う）', args: '操作? 設定*', opts: '* -n --numeric | 名前に直さず、数字のアドレスで表示する\n-e --extend | netstat と同じ形で表示する\n-v --verbose | 途中でしていることも表示する\n-V --version | 版を表示する', say: (x) => (x.args.length ? ROUTE(x) : `通信の経路の一覧を表示する${x.has('-n') ? '（数字のアドレスで）' : ''}`) });
  add('hostname', { cat: 'net', sum: 'このマシンの名前を表示する。または、変える', args: '新しい名前?', opts: '* -I --all-ip-addresses | このマシンの IP アドレスをすべて表示する\n* -f --fqdn --long | ドメインまで含めた名前を表示する\n-s --short | 最初の . までの短い名前を表示する\n-d --domain | ドメインの名前を表示する\n-i --ip-address | ホスト名に当たる IP アドレスを表示する', say: (x) => (x.arg(0) ? `このマシンの名前を ${x.arg(0)} に変える` : x.has('-I') ? 'このマシンの IP アドレスをすべて表示する' : x.has('-i') ? 'このマシンの名前に当たる IP アドレスを表示する' : x.has('-d') ? 'このマシンのドメインの名前を表示する' : `このマシンの名前を${x.has('-f') ? '、ドメインまで含めて' : x.has('-s') ? '、最初の . までの短い形で' : ''}表示する`) });
  add('hostnamectl', { say: (x) => (x.rawArg(0) === 'set-hostname' || x.rawArg(0) === 'hostname' ? (x.args.length > 1 ? `このマシンの名前を ${x.arg(1)} に変える` : x.rawArg(0) === 'hostname' ? 'このマシンの名前を表示する' : 'このマシンの名前を〈新しい名前〉に変える') : !x.args.length || x.rawArg(0) === 'status' ? 'このマシンの名前や OS などの情報を表示する' : null), cat: 'net', sum: 'このマシンの名前などを表示する。または、変える', args: '操作? 名前?', opts: '--static | 固定の名前に対して行う\n--pretty | 表示用の名前（空白や記号も使える）に対して行う\n--transient | 一時的な名前に対して行う' });
  // ufw allow のあとに書いた条件を、「…からの、ポート 22（TCP）への通信」のようにする
  const UFW_DO = /** @type {Record<string, string>} */ ({ allow: '通す', deny: '止める', reject: '断る', limit: '回数を限って通す' });
  const UFW = (/** @type {any} */ x, /** @type {number} */ k) => {
    if (!x.args[k]) return '〈ポートやサービス〉の通信';
    /** @type {Record<string, string>} */
    const got = {};
    let side = 'to', out = false, name = '';
    for (; k < x.args.length; k++) {
      const w = x.rawArg(k);
      if (w === 'in' || w === 'out') out = w === 'out';
      else if (w === 'from' || w === 'to') { side = w; k++; if (!x.args[k]) got[w] = w === 'from' ? '〈送り元〉' : '〈宛先〉'; else if (x.rawArg(k) !== 'any') got[w] = x.arg(k); } else if (w === 'port') got[`${side}Port`] = x.arg(++k) || '〈番号〉';
      else if (/^(?:proto|on|comment|app)$/.test(w || '') && x.args[k + 1]) got[/** @type {string} */ (w)] = w === 'proto' ? String(x.rawArg(++k)).toUpperCase() : x.arg(++k);
      else if (!/^(?:log|log-all)$/.test(w || '')) name = x.arg(k);
    }
    const at = (/** @type {string} */ s) => (got[s] || got[`${s}Port`] ? `${got[s] || ''}${got[`${s}Port`] ? `${got[s] ? ' の' : ''}ポート ${got[`${s}Port`]}` : ''}` : '');
    const proto = got.proto ? `（${got.proto}）` : '';
    const parts = [got.on && `${got.on} を通る`, at('from') && `${at('from')}${at('to') ? '' : proto} からの`, at('to') && `${at('to')}${proto || ' '}への`, (name || got.app) && `${name || got.app} の`].filter(Boolean);
    return `${out ? 'このマシンから外へ出る' : ''}${parts.length ? `${out ? '、' : ''}${parts.join('、')}` : out ? '' : 'すべての'}${parts.length || !proto ? '' : proto}通信`.replace('） からの', '）からの');
  };
  add('ufw', { cat: 'net', noman: true, sum: 'ファイアウォール（通信を通すか止めるかの設定）のルールを、加えたり消したりする', args: '操作 その他*', opts: '--dry-run | 実際には変えずに、変わる所を表示する\n--force | 確かめずに進める', say: (x) => ({ status: `ファイアウォールの設定を${{ numbered: '、ルールに番号を付けて', verbose: '、細かく' }[x.rawArg(1)] || ''}表示する`, enable: 'ファイアウォールを有効にする', disable: 'ファイアウォールを止める', reload: 'ファイアウォールの設定を読み直す', allow: `${UFW(x, 1)}を通す`, deny: `${UFW(x, 1)}を止める`, reject: `${UFW(x, 1)}を断る（相手に知らせる）`, limit: `${UFW(x, 1)}を通す。ただし、短い間に何度もつないでくる相手は止める`, delete: /^\d+$/.test(x.rawArg(1) || '') ? `番号 ${x.arg(1)} のルールを消す` : `${UFW(x, 2)}を${UFW_DO[x.rawArg(1)] || '扱う'}ルールを消す`, insert: `${UFW(x, 3)}を${UFW_DO[x.rawArg(2)] || '扱う'}ルールを、${x.arg(1)} 番目に加える`, reset: 'ルールをすべて消して、ファイアウォールを止める（入れたばかりの状態に戻す）', default: `ルールに当てはまらない、${{ incoming: '外から入る', outgoing: '外へ出る', routed: 'このマシンを通り抜ける' }[x.rawArg(2)] || '外から入る'}通信を${{ allow: '通す', deny: '止める', reject: '断る（相手に知らせる）' }[x.rawArg(1)] || `${x.arg(1)} に`}ようにする` }[x.rawArg(0)] || null) });
  add('firewall-cmd', { modes: '--list-all --add-port --add-service --remove-port --remove-service --reload --state --list-ports --list-services --get-active-zones --get-default-zone --add-rich-rule --add-source --complete-reload --runtime-to-permanent --check-config --reset-to-defaults --set-default-zone --get-zones --get-services --get-zone-of-interface --get-zone-of-source --list-all-zones --list-interfaces --list-sources --list-rich-rules --list-forward-ports --list-protocols --list-source-ports --list-icmp-blocks --info-zone --info-service --new-zone --delete-zone --new-service --delete-service --add-interface --change-interface --remove-interface --query-interface --change-source --remove-source --query-source --query-port --query-service --remove-rich-rule --query-rich-rule --add-forward-port --remove-forward-port --query-forward-port --add-masquerade --remove-masquerade --query-masquerade --add-protocol --remove-protocol --add-icmp-block --remove-icmp-block --get-icmptypes --get-log-denied --set-log-denied --panic-on --panic-off --query-panic',
   also: '--permanent --zone --service --timeout',
    cat: 'net',
    sum: 'RHEL などのファイアウォール（通信を通すか止めるかの設定）を、調べたり変えたりする',
    args: '',
    opts: `
      * --list-all | 今の設定をすべて表示する
      * --add-port =ポート/種類 | {v} の通信を通す
      * --add-service =サービス | {v} の通信を通す
      * --remove-port =ポート/種類 | {v} の通信を通さなくする
      * --remove-service =サービス | {v} の通信を通さなくする
      * --permanent | 再起動しても残る設定を変える（今の動きは --reload するまで変わらない）
      * --reload | 残る設定を読み直して、今の動きにする
      --zone =ゾーン | ゾーン {v} の中で行う
      --state | 動いているかを表示する
      --list-ports | 通しているポートの一覧を表示する
      --list-services | 通しているサービスの一覧を表示する
      --get-active-zones | 使っているゾーンを表示する
      --get-default-zone | 既定のゾーンを表示する
      --add-rich-rule =ルール | 細かい条件のルール {v} を加える
      --add-source =アドレス | {v} からの通信をこのゾーンで扱う
      --timeout =時間 | 加えた設定を {v} で取り消す
    -q --quiet | 結果の知らせを表示しない
    --complete-reload | はじめから読み直す（今の接続が切れることがある）
    --runtime-to-permanent | 今の動きの設定を、再起動しても残る設定として保存する
    --check-config | 残る設定に誤りがないかを調べる
    --reset-to-defaults | 設定を導入した直後の状態に戻す
    --set-default-zone =ゾーン | 既定のゾーンを {v} にする
    --get-zones | ゾーンの一覧を表示する
    --get-services | 名前で指定できるサービスの一覧を表示する
    --get-zone-of-interface =機器 | ネットワークの機器 {v} が入っているゾーンを表示する
    --get-zone-of-source =送り元 | 送り元 {v} が入っているゾーンを表示する
    --list-all-zones | すべてのゾーンの設定を表示する
    --list-interfaces | ゾーンに入っているネットワークの機器を表示する
    --list-sources | ゾーンに入っている送り元を表示する
    --list-rich-rules | 細かい条件のルールを表示する
    --list-forward-ports | ほかの所へ送るポートを表示する
    --list-protocols | 通すプロトコルを表示する
    --list-source-ports | 通す、送り元のポートを表示する
    --list-icmp-blocks | 通さない ICMP の種類を表示する
    --info-zone =ゾーン | ゾーン {v} の設定を表示する
    --info-service =サービス | サービス {v} が使うポートなどを表示する
    --new-zone =ゾーン | ゾーン {v} を作る
    --delete-zone =ゾーン | ゾーン {v} を消す
    --new-service =サービス | サービス {v} を作る
    --delete-service =サービス | サービス {v} を消す
    --service =サービス | サービス {v} の設定に対して行う
    --add-interface =機器 | ネットワークの機器 {v} をゾーンに入れる
    --change-interface =機器 | ネットワークの機器 {v} の入るゾーンを変える
    --remove-interface =機器 | ネットワークの機器 {v} をゾーンから外す
    --query-interface =機器 | ネットワークの機器 {v} がゾーンに入っているかを調べる
    --change-source =送り元 | 送り元 {v} の入るゾーンを変える
    --remove-source =送り元 | 送り元 {v} をゾーンから外す
    --query-source =送り元 | 送り元 {v} がゾーンに入っているかを調べる
    --query-port =ポート/種類 | {v} の通信を通すかを調べる
    --query-service =サービス | {v} の通信を通すかを調べる
    --remove-rich-rule =規則 | 細かい条件のルール {v} を消す
    --query-rich-rule =規則 | 細かい条件のルール {v} があるかを調べる
    --add-forward-port =規則 | {v} のとおりに、ほかのポートやマシンへ送る
    --remove-forward-port =規則 | {v} の、ほかのポートやマシンへ送る設定を消す
    --query-forward-port =規則 | {v} の、ほかのポートやマシンへ送る設定があるかを調べる
    --add-masquerade | 中のマシンの通信をこのマシンのアドレスに変えて外へ出す
    --remove-masquerade | 中のマシンの通信のアドレスを変えるのをやめる
    --query-masquerade | 中のマシンの通信のアドレスを変えているかを調べる
    --add-protocol =プロトコル | プロトコル {v} を通す
    --remove-protocol =プロトコル | プロトコル {v} を通さなくする
    --add-icmp-block =種類 | ICMP の {v} を通さなくする
    --remove-icmp-block =種類 | ICMP の {v} を通すようにする
    --get-icmptypes | ICMP の種類の一覧を表示する
    --get-log-denied | 断った通信を記録するかの設定を表示する
    --set-log-denied =種類{all:すべて;unicast:相手が 1 台のもの;broadcast:全体に送るもの;multicast:グループに送るもの;off:記録しない} | 断った通信のうち、記録するものを {v} にする
    --panic-on | すべての通信を止める
    --panic-off | すべての通信を止めるのをやめる
    --query-panic | すべての通信を止めているかを調べる
    `,
  });
  const IPT = `
      * -A --append =チェーン | チェーン {v} の最後に、ルールを加える
      * -I --insert =チェーン | チェーン {v} の最初（または、続けて書いた番号の所）に、ルールを入れる
      * -D --delete =チェーン | チェーン {v} から、ルールを消す
      * -L --list | ルールの一覧を表示する
      * -F --flush | ルールをすべて消す
      * -p --protocol =種類 | 種類（tcp、udp など）が {v} のものだけに絞る
      * -s --source =アドレス | {v} からのものだけに絞る
      * -d --destination =アドレス | {v} へのものだけに絞る
      * -j --jump =動作{ACCEPT:通す;DROP:返事をせずに捨てる;REJECT:断ったことを知らせて捨てる;LOG:記録する;MASQUERADE:送り元を自分のアドレスに変える;DNAT:送り先を変える;SNAT:送り元を変える} | 合ったものを {v} する
      * -n --numeric | アドレスやポートを名前に変えない
      -i --in-interface =インターフェース | {v} から入るものだけに絞る
      -o --out-interface =インターフェース | {v} から出るものだけに絞る
      -t --table =表 | 表 {v} に対して行う
      -P --policy =チェーン | チェーン {v} の、どのルールにも合わないときの動作を決める
      -v --verbose | 通ったパケットの数や、インターフェースも表示する
      -S --list-rules | ルールをコマンドの形式で表示する
      -m --match =機能 | 機能 {v} を使って、細かい条件を書けるようにする
      --line-numbers | ルールの番号も表示する
      -N --new-chain =名前 | チェーン {v} を作る
      -X --delete-chain | 空のチェーンを消す
      -Z --zero | 数えた量を 0 に戻す
  `;
  // よく使う形の文。細かい条件があるときは、オプションの説明に任せる
  const ruleSay = (/** @type {any} */ x) => {
    const CH = { INPUT: 'このマシンに入る通信', OUTPUT: 'このマシンから出る通信', FORWARD: 'このマシンを通り抜ける通信' };
    const ACT = { ACCEPT: '通す', DROP: '返事をせずに捨てる', REJECT: '断ったことを知らせて捨てる', LOG: '記録する' };
    if (x.has('-L', '-S')) return `ファイアウォールのルールの一覧を表示する`;
    const table = x.has('-t') && x.raw('-t') !== 'filter' ? `${x.raw('-t') === 'nat' ? '送り先や送り元を書き換えるルール（nat の表）' : `${x.val('-t')} の表`}の` : '';
    if (x.has('-F')) return `${x.val('-F') ? `チェーン ${x.val('-F')} の` : ''}${table ? table.replace(/の$/, '') : 'ファイアウォールのルール'}を、すべて消す`;
    if (x.has('-Z')) return 'ルールごとの、通った数の記録を 0 に戻す';
    if (x.has('-N')) return `${table}ルールをまとめるチェーン ${x.val('-N')} を作る`;
    if (x.has('-X')) return x.args.length || x.val('-X') ? `${table}空のチェーン ${x.val('-X') || x.arg(0)} を消す` : `${table}自分で作った空のチェーンを、すべて消す`;
    if (table) {
      const nat = { MASQUERADE: 'の送り元を、このマシンのアドレスに書き換える', SNAT: `の送り元を ${x.val('--to-source') || '指定したもの'} に書き換える`, DNAT: `の送り先を ${x.val('--to-destination') || '指定したもの'} に書き換える`, REDIRECT: `を、このマシンの${x.has('--to-ports') ? `ポート ${x.val('--to-ports')}` : '別のポート'} に送る` }[x.raw('-j')];
      const how = ['-A', '-I'].find((k) => x.has(k));
      const line = [x.has('-s') && `送り元が ${x.val('-s')} `, x.has('-d') && `送り先が ${x.val('-d')} `, x.has('--dport') && `${{ tcp: 'TCP の', udp: 'UDP の' }[x.raw('-p')] || ''}送り先のポートが ${x.val('--dport')} `].filter(Boolean).join('、');
      return nat && how ? `${x.has('-o') ? `${x.val('-o')} から出る通信` : x.has('-i') ? `${x.val('-i')} から入る通信` : '通信'}${line ? `（${line}のもの）` : ''}${nat}（ルールを、nat の表の ${x.val(how)} の${how === '-A' ? '最後に加える' : '最初に入れる'}）` : null;
    }
    if (x.has('-P')) { const act = ACT[x.rawArg(0)]; const ch = CH[x.raw('-P')]; return act && ch ? `${ch}のうち、どのルールにも合わないものを${act}` : null; }
    const op = ['-A', '-I', '-D'].find((k) => x.has(k));
    const ch = op && CH[x.raw(op)];
    const act = ACT[x.raw('-j')];
    if (!ch || !act) return null;
    const PROTO = { tcp: 'TCP', udp: 'UDP', icmp: 'ping など（ICMP）', 'ipv6-icmp': 'ping など（ICMPv6）', icmpv6: 'ping など（ICMPv6）' };
    const proto = x.has('-p') && x.raw('-p') !== 'all' ? PROTO[x.raw('-p')] || x.val('-p') : '';
    const from = [x.has('-s') && `${x.val('-s')} から`, x.has('-d') && `${x.val('-d')} へ`].filter(Boolean).join('');
    const port = x.has('--dport') ? `ポート ${x.val('--dport')} ` : '';
    const port2 = port && proto ? `${proto} の${port}` : port;
    const what = `${ch}のうち、${from ? `${from}の` : ''}${from && port ? '、' : ''}${port ? `${port2}へのもの` : proto ? `${proto}${/[A-Z\u0002]$/.test(proto) ? ' ' : ''}のもの` : from ? 'もの' : ''}`;
    const state = x.raw('--state') || x.raw('--ctstate');
    const more = [state && (/^(?:ESTABLISHED|RELATED)(?:,(?:ESTABLISHED|RELATED))?$/.test(state) ? `すでに始まっているやり取りの続き（${state}）` : `接続の状態が ${x.code(state)}`), x.has('-i') && (x.raw('-i') === 'lo' ? 'このマシンの中だけの通信（lo）' : `${x.val('-i')} から入るもの`), x.has('-o') && (x.raw('-o') === 'lo' ? 'このマシンの中だけの通信（lo）' : `${x.val('-o')} から出るもの`)].filter(Boolean);
    const main = from || port || proto ? what : ch;
    const text = more.length ? `${main}${from || port || proto ? '（' : 'のうち、'}${more.join('で、')}${from || port || proto ? '）' : ''}${state && !/続き/.test(more[0]) && !(from || port || proto) && more.length === 1 ? 'のもの' : ''}` : main;
    return op === '-D' ? `${text}を${act}ルールを消す` : `${text}を${act}（ルールを${op === '-A' ? '最後に加える' : '最初に入れる'}）`;
  };
  add('iptables', { say: ruleSay, cat: 'net', sum: 'Linux のファイアウォールの、通信を通すか止めるかのルールを、調べたり変えたりする', args: '番号など:raw*', opts: IPT, extraOpts: { '--dport': '送り先のポートが {v} のものに対して行う', '--sport': '送り元のポートが {v} のものに対して行う', '--state': '接続の状態が {v} のものに対して行う', '--ctstate': '接続の状態が {v} のものに対して行う', '--dports': '送り先のポートが {v} のどれかのものに対して行う', '--to-destination': '送り先を {v} に書き換える', '--to-source': '送り元を {v} に書き換える', '--to-ports': 'ポート {v} に送る', '--limit': '{v} の速さまでの通信に合わせる', '--limit-burst': '続けて {v} 個までは、速さの制限より多くても合わせる', '--comment': 'ルールに、説明 {v} を付ける', '--icmp-type': 'ICMP の種類が {v} のものに対して行う', '--reject-with': '断るときに、{v} を返す', '--log-prefix': '記録の先頭に {v} を付ける', '--mac-source': '送り元の MAC アドレスが {v} のものに対して行う' } });
  add('ip6tables', { say: ruleSay, cat: 'net', man: 'iptables', sum: 'Linux の IPv6 のファイアウォールのルールを、調べたり変えたりする', args: '番号など:raw*', opts: IPT, extraOpts: { '--dport': '送り先のポートが {v} のものに対して行う', '--sport': '送り元のポートが {v} のものに対して行う', '--to-destination': '送り先を {v} に書き換える', '--to-source': '送り元を {v} に書き換える', '--to-ports': 'ポート {v} に送る', '--limit': '{v} の速さまでの通信に合わせる', '--limit-burst': '続けて {v} 個までは、速さの制限より多くても合わせる', '--comment': 'ルールに、説明 {v} を付ける', '--icmp-type': 'ICMP の種類が {v} のものに対して行う', '--reject-with': '断るときに、{v} を返す', '--log-prefix': '記録の先頭に {v} を付ける', '--mac-source': '送り元の MAC アドレスが {v} のものに対して行う' } });
  for (const [v, name] of [['4', 'iptables'], ['6', 'ip6tables']]) {
    const what = `Linux の${v === '6' ? ' IPv6 の' : ''}ファイアウォールのルール`;
    add(`${name}-save`, { cat: 'net', sum: `${what}を、あとで戻せる形で表示する`, args: '', opts: '* -t --table =表 | 表 {v} のものだけを表示する\n-c --counters | 通ったパケットの数も表示する\n-f --file =ファイル:path | {v} に書き込む' , does: (x) => (x.has('-f') ? 'change:ルールをファイルに書き込む' : 'read') });
    add(`${name}-restore`, { cat: 'net', sum: `${what}を、${name}-save で書き出したものに置き換える（標準入力から読む）`, given: [`${what}を、{1} に書いてあるものに置き換える`], args: 'ファイル:path?', say: (x) => (x.has('-n') && !x.has('-t') ? `${what}に、${x.args.length ? x.arg(0) : `${x.input}受け取った内容`} に書いてあるものを加える（今のルールは消さない）`.replace('内容 に', '内容に') : null), opts: '* -n --noflush | 今のルールを消さずに、加える\n* -t --test | 実際には変えずに、書き方の誤りを調べる\n-T --table =表 | 表 {v} のものだけを戻す\n-c --counters | 通ったパケットの数も戻す\n-v --verbose | 途中でしていることも表示する\n-w --wait [=秒数:num] | ほかの iptables が終わるまで待つ', also: '-T', does: (x) => (x.has('-t') ? 'read' : 'change') });
  }
  add('whois', { cat: 'net', sum: 'ドメインや IP アドレスの登録の情報を調べる', given: ['{*} の登録の情報を調べる'], args: '調べるもの+', opts: '-h =サーバー:host | {v} に問い合わせる' });

  add('mail mailx', { cat: 'net', noman: true, sum: 'このマシンに届いたメールを読む。宛先を書くと、メールを送る', args: '宛先*', opts: '* -s =件名 | 件名を {v} にする\n* -c =宛先 | Cc で {v} にも送る\n-b =宛先 | Bcc で {v} にも送る（ほかの宛先の人には見えない）\n-u =ユーザー | ユーザー {v} に届いたメールを読む\n-a =内容 | ヘッダーを加える。版によってはファイルを付ける', say: (x) => (x.args.length ? `${x.input}受け取った文を ${x.join(x.args)} にメールで送る${x.has('-s') ? `（件名は ${x.val('-s')}）` : ''}` : x.has('-u') ? `ユーザー ${x.val('-u')} に届いたメールを読む` : 'このマシンに届いたメールを読む') });
  add('ftp', { given: ['{1} につないで、FTP でファイルをやり取りする（暗号化されない。今は sftp を使う）', '{1} のポート {2} につないで、FTP でファイルをやり取りする（暗号化されない）'], cat: 'net', noman: true, sum: 'FTP でファイルをやり取りする（暗号化されない。今は sftp を使う）', args: '相手:host? ポート?', opts: '-i | まとめてやり取りするとき、確認しない\n-n | 自動でログインしない\n-p | 受け身の方式（パッシブ）でつなぐ\n-v | サーバーの返事と、転送した量も表示する' });
  add('sshfs', { cat: 'net', sum: 'SSH で、離れたマシンのディレクトリを手元にマウントする', given: ['SSH で、離れたマシンのディレクトリ {1} を手元にマウントする', 'SSH で、離れたマシンのディレクトリ {1} を手元の {2} にマウントする'], args: '相手の場所:remote 手元の場所:path', opts: '* -p =ポート:num | ポート {v} につなぐ\n* -o =設定 | 設定 {v} を使う\n-C | 通信を圧縮する' });
  add('sshpass', { cat: 'net', noman: true, style: 'posix', nest: 0, sum: 'SSH のパスワードを自動で入れて、コマンドを実行する', args: '実行するコマンド:cmd', opts: '* -p =パスワード | パスワード {v} を使う（ほかの人に見られることがある）\n* -e | 環境変数 SSHPASS のパスワードを使う\n* -f =ファイル:path | {v} の 1 行目をパスワードとして使う' });
  add('dhclient', { modes: '-r', cat: 'net', noman: true, sum: 'DHCP で IP アドレスを取り直す', given: ['{1} の IP アドレスを、DHCP で取り直す'], args: 'インターフェース*', opts: '* -r | 今の IP アドレスを返す\n* -v | やり取りの様子を画面に表示する' });
})(typeof window !== 'undefined' ? window : globalThis);
