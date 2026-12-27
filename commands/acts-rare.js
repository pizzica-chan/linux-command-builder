/*
 * 操作の名前ごとの文と判定のうち、使われることの少ないもの。書き方は commands/acts.js の先頭。
 * よく使う操作は acts.js と、辞書の say にある
 */
(function (root) {
  'use strict';
  const { addActs, addTail } = root.CommandDict;

  // ---------- ファイルとパッケージ ----------

  addActs('7z', `
    b | 圧縮と展開の速さを測る | read
    h | ファイル {2*:ファイル} の中身から、確かめるための値（ハッシュ）を計算して表示する | read
    i | 扱える形式の一覧を表示する | read
    rn | アーカイブ {2:アーカイブ} の中の {3:今の名前} の名前を、{4:新しい名前} に変える | change
  `);
  addActs('unrar', `
    lta | {2:RARのファイル} の中身を、種類や作った日時なども付けて、詳しく表示する | read
    vta | {2:RARのファイル} の中身を、分けたファイルの続きも合わせて、すべての情報を付けて表示する | read
    vt | {2:RARのファイル} の中身の一覧を、詳しく表示する | read
  `);
  addActs('dnf history, yum history', `
    userinstalled | 自分で指定して入れたパッケージの一覧を表示する | read
    store | {2:番号} 番の操作の内容を、transaction.json に書き出す | change
    store | 最後の操作の内容を、transaction.json に書き出す | change
    replay | {2:ファイル} に書き出した操作を、もう一度行う | change
  `);
  addActs('dnf group, yum group', `
    mark install | パッケージの集まり {3*:名前} に、入れてある印を付ける（パッケージは入れない） | change
    mark remove | パッケージの集まり {3*:名前} から、入れてある印を外す（パッケージは消さない） | change
  `);
  addActs('dnf module, yum module', `
    repoquery | モジュール {2*:名前} に入っているパッケージの一覧を表示する | read
  `);
  addActs('npm config', `
    fix | npm の設定ファイルの、おかしい所を直す | change
    ls | npm の設定の一覧を表示する | read
  `);
  addActs('npm cache', `
    npx list,npx ls | npx のキャッシュの一覧を表示する | read
    npx rm | npx のキャッシュを消す | change
  `);
  addActs('gem', `
    cert | gem に署名するための証明書を扱う | maybe:何をするかは、後ろに書くオプションで決まる
    check | 入っているパッケージのファイルが、壊れていないかを調べる | read
    generate_index | パッケージの置き場所の一覧を作る | change
    lock | {2*:名前} と同じ版をそろえるための、必要なパッケージの一覧を表示する | read
    open | パッケージ {2:名前} のソースを、エディターで開く | maybe:エディターで保存すると、中身が変わる
    owner | パッケージ {2:名前} を公開できる人の一覧を表示する。--add か --remove を付けると、人を加えたり外したりする | maybe:--add か --remove を付けると、公開できる人が変わる
    query | 入っているパッケージを探す（今は gem list か gem search を使う） | read
    rdoc | パッケージ {2*:名前} の説明書を作る | change
    signin | パッケージの公開先（RubyGems.org など）にログインする | change
    signout | パッケージの公開先からログアウトする | change
    stale | 入っているパッケージを、最後に使った日時と一緒に一覧で表示する | read
    exec | パッケージ {2:名前} に入っているコマンドを、必要なら取ってきて動かす | maybe:中で動かすコマンドがすることで決まる
    mirror | パッケージの公開元を、まるごと手元に写す | change
  `);
  addActs('bundle', `
    cache,package | 必要なパッケージのファイルを、vendor/cache に集める | change
    binstubs | パッケージ {2*:名前} のコマンドを、bin ディレクトリから動かせるようにする | change
    console | パッケージを読み込んだ状態で、Ruby を対話しながら使う | maybe:このあとに打つ命令で決まる
    viz | パッケージどうしの関係の図を、画像のファイルに書き出す | change
  `);
  addActs('composer', `
    about | Composer の短い紹介を表示する | read
    archive | パッケージ {2:名前} を、1 つのアーカイブにまとめる | change
    archive | 今のプロジェクトを、1 つのアーカイブにまとめる | change
    browse,home | パッケージ {2*:名前} のページを、ブラウザで開く | read
    bump | composer.json に書いた版の下限を、今入っている版に上げる | change
    fund | 使っているパッケージの、寄付を受け付けている先を表示する | read
    list | Composer の操作の一覧を表示する | read
    reinstall | パッケージ {2*:名前} を、入れ直す | change
    status | 入っているパッケージに、手元で変えた所があるかを調べる | read
    suggests | 使っているパッケージが、一緒に使うとよいと勧めているパッケージの一覧を表示する | read
    i | composer.lock のとおりに、パッケージを入れる | change
    u,upgrade | パッケージ {2*:名前} を新しくして、composer.lock も書き換える | change
    u,upgrade | パッケージを新しくして、composer.lock も書き換える | change
  `);
  addActs('ansible-galaxy', `
    import | GitHub にある {3:リポジトリ} を、Ansible Galaxy に登録する | change
    setup | GitHub などからの自動の取り込みを、Ansible Galaxy に設定する | change
    delete | Ansible Galaxy に登録した {3:リポジトリ} を、登録から外す | change
    login | Ansible Galaxy に、GitHub のアカウントでログインする（今の版にはない） | change
  `);

  // ---------- git ----------

  addActs('git submodule', `
    set-branch | サブモジュール {2:場所} が追いかけるブランチを変える | change
    set-url | サブモジュール {2:場所} の取得元を {3:URL} に変える | change
    summary | サブモジュールの、記録されているコミットと今のコミットの違いを表示する | read
    absorbgitdirs | サブモジュールの中にある .git を、親のリポジトリの .git の中に移す | change
  `);
  addActs('git notes', `
    copy | コミット {2:元} に付けたメモを、{3:先} にも付ける | change
    merge | メモの集まり {2:名前} を、今のメモに取り込む | change
    prune | もうないコミットに付けたメモを消す | change
    get-ref | メモを置いている場所の名前を表示する | read
  `);
  addActs('git sparse-checkout', `
    check-rules | 標準入力から受け取った場所のうち、今の設定で出てくるものだけを表示する | read
    clean | 取り出す対象から外れたのに残っているディレクトリを消す（-f を付けないと消さない） | change
  `);
  addActs('git lfs', `
    logs last | Git LFS の、最後のエラーの記録を表示する | read
    logs show | Git LFS のエラーの記録 {3:名前} を表示する | read
    logs clear | Git LFS のエラーの記録を消す | change
    logs | Git LFS のエラーの記録の一覧を表示する | read
    clone | リポジトリ {2:URL} を、大きなファイルをまとめて取りながら写してくる（今は git clone で十分） | change
    pointer | 大きなファイルの代わりに Git に入れる、短いファイル（ポインター）を作って表示する | read
    update | このリポジトリの Git LFS のフック（自動で動く処理）を、新しくする | change
  `);

  // ---------- サーバー ----------

  addActs('ufw', `
    logging on | ファイアウォールの記録を取るようにする | change
    logging off | ファイアウォールの記録を取るのをやめる | change
    logging | ファイアウォールの記録の細かさを {2:細かさ} にする | change
    show raw | ファイアウォールのルールを、iptables の形のまま、すべて表示する | read
    show added | コマンドで加えたルールの一覧を表示する | read
    show listening | 待ち受けているポートと、それに当たるルールを表示する | read
    show | ファイアウォールの {2:種類} の情報を表示する | read
    prepend | ルールの先頭に、{2~:ルール} を加える | change
    route | このマシンを通り抜ける通信のルールとして、{2~:ルール} を加える | change
    app list | ルールに名前で書ける、アプリの設定の一覧を表示する | read
    app info | アプリの設定 {3:名前} が使うポートを表示する | read
    app update | アプリの設定 {3:名前} のポートが変わった分を、ルールに反映する | change
    app default | 新しいアプリの設定が加わったときの扱いを {3:扱い} にする | change
  `);
  addActs('lsnrctl', `
    save_config | リスナーの今の設定を、listener.ora に書き込む | change
    trace | リスナーの記録の細かさを {2:細かさ} にする | change
    show | リスナーの設定 {2:項目} の値を表示する | read
    show | 値を表示できる設定の一覧を表示する | read
    set | リスナーの設定 {2:項目} を {3:値} にする | change
    set | 値を変えられる設定の一覧を表示する | read
    exit,quit | 対話を終わる | read
  `);
  addActs('apachectl', `
    startssl | HTTPS を使えるようにして起動する（今の版では使えない） | maybe:今の版の Apache では使えない
  `);
  addActs('hostnamectl', `
    hostname | このマシンの名前を {2:新しい名前} に変える | change
    hostname | このマシンの名前を表示する | read
    icon-name,set-icon-name | 画面に出すときの、このマシンのアイコンの名前を {2:名前} にする | change
    icon-name | 画面に出すときの、このマシンのアイコンの名前を表示する | read
    chassis,set-chassis | このマシンの形を {2:種類} と記録する（desktop、laptop、server など） | change
    chassis | このマシンの形（desktop、laptop、server など）を表示する | read
    deployment,set-deployment | このマシンの使い道を {2:種類} と記録する（production、staging など） | change
    deployment | このマシンの使い道の記録を表示する | read
    location,set-location | このマシンの置き場所を {2:場所} と記録する | change
    location | このマシンの置き場所の記録を表示する | read
  `);
  addActs('nft', `
    destroy rule | ルール {3~:ルール} を消す（なくてもエラーにしない） | change
    destroy table | ルールの表 {3~:名前} を、中身ごと消す（なくてもエラーにしない） | change
    destroy chain | ルールの並び（チェーン）{3~:名前} を消す（なくてもエラーにしない） | change
    rename chain | ルールの並び（チェーン）{3~:今の名前と新しい名前} の名前を変える | change
  `);
  addActs('cryptsetup', `
    repair | 暗号化したディスク {2:デバイス} の、先頭にある情報が壊れているのを直そうとする | change
    convert | 暗号化したディスク {2:デバイス} の、先頭にある情報の形式を変える | change
    config | 暗号化したディスク {2:デバイス} の、名前（ラベル）や鍵の優先度などを変える | change
    luksConvertKey | 暗号化したディスク {2:デバイス} の鍵を、新しい方式で保存し直す | change
    tcryptDump | TrueCrypt か VeraCrypt で暗号化した {2:デバイス} の、先頭にある情報を表示する | read
    remove | 開いてある、暗号化したディスク {2:名前} を閉じる（close の古い書き方） | change
    plainOpen | 暗号化したディスク {2:デバイス} を、先頭に情報を持たない形として、{3:名前} という名前で開く | change
    token add | 暗号化したディスク {3:デバイス} に、鍵の取り出し方の情報（トークン）を加える | change
    token remove | 暗号化したディスク {3:デバイス} から、鍵の取り出し方の情報（トークン）を消す | change
    token import | 暗号化したディスク {3:デバイス} に、鍵の取り出し方の情報（トークン）を、JSON から取り込む | change
    token export | 暗号化したディスク {3:デバイス} の、鍵の取り出し方の情報（トークン）を、JSON で書き出す | read
    token unassign | 暗号化したディスク {3:デバイス} の、鍵の取り出し方の情報（トークン）と鍵の結び付きを外す | change
    create | 暗号化したディスクを、{2:名前} という名前で開く（open の古い書き方） | change
    refresh | 開いてある、暗号化したディスク {2:名前} の設定を、閉じずに変える | change
    loopaesOpen | loop-AES で暗号化したディスク {2:デバイス} を、{3:名前} という名前で開く | change
    tcryptOpen | TrueCrypt か VeraCrypt で暗号化したディスク {2:デバイス} を、{3:名前} という名前で開く | change
    bitlkOpen | BitLocker で暗号化したディスク {2:デバイス} を、{3:名前} という名前で開く | change
    bitlkDump | BitLocker で暗号化した {2:デバイス} の、先頭にある情報を表示する | read
    token | 暗号化したディスクの、鍵の取り出し方の情報（トークン）を扱う（後ろに add や remove などの操作が要る） | maybe:後ろに書く操作で決まる
    fvault2Open | FileVault2 で暗号化したディスク {2:デバイス} を、{3:名前} という名前で開く | change
    fvault2Dump | FileVault2 で暗号化した {2:デバイス} の、先頭にある情報を表示する | read
  `);
  addActs('chronyc', `
    tracking | 時刻を合わせている先のサーバーと、今のずれの大きさを表示する | read
    sources | 時刻を合わせる相手のサーバーの一覧を表示する | read
    sourcestats | 時刻を合わせる相手ごとの、ずれの統計を表示する | read
    sourcename | IP アドレス {2:アドレス} の相手の、設定に書いた名前を表示する | read
    activity | 時刻を合わせる相手のうち、つながっているものの数を表示する | read
    authdata | 時刻を合わせる相手ごとの、認証の状態を表示する | read
    clients | このマシンに時刻を聞いてきた相手の一覧を表示する | read
    accheck | {2:相手} から時刻を聞かれたときに、答える設定かを調べる | read
    reselect | 時刻を合わせる相手を、選び直させる | change
    minpoll | 相手 {2:アドレス} に時刻を聞く間隔の下限を変える | change
    maxpoll | 相手 {2:アドレス} に時刻を聞く間隔の上限を変える | change
    local off | つながる相手がいないときは、時刻を聞かれても、正しいものとしては答えないようにする | change
    local | つながる相手がいなくても、このマシンの時刻を正しいものとして答えるようにする | change
    smoothing | 時刻をなめらかに直しているときの状態を表示する | read
    smoothtime activate | 時刻をなめらかに直す動きを始める | change
    smoothtime reset | 時刻をなめらかに直しているのをやめて、残りのずれをすぐに直す | change
    smoothtime | 時刻をなめらかに直す動きを始めるか、やめる | change
    rekey | 認証の鍵のファイルを読み直す | change
    cyclelogs | 記録のファイルを開き直す（ログを入れ替えたあとに使う） | change
    trimrtc | マシンの中の時計（ハードウェアの時計）を、今の時刻に合わせる | change
    writertc | マシンの中の時計のずれの記録を、ファイルに書き出す | change
    maxupdateskew | 相手 {2:アドレス} の、進み遅れの見積もりのあいまいさの上限を変える | change
    selectopts | 相手 {2:アドレス} の、時刻の基準として選ぶときの条件を変える | change
    reselectdist | 基準にする相手を選び直すときの、距離の差の目安を {2:値} にする | change
    maxdelay | 相手 {2:アドレス} の返事を使う、往復の時間の上限を {3:秒数} 秒にする | change
    maxdelaydevratio | 相手 {2:アドレス} の返事を使う、往復の時間のばらつきの上限を {3:値} にする | change
    maxdelayratio | 相手 {2:アドレス} の返事を使う、往復の時間の上限を、いちばん短いときの {3:値} 倍にする | change
    minstratum | 相手 {2:アドレス} の、時計からの段数（stratum）の下限を {3:値} にする | change
    polltarget | 相手 {2:アドレス} の、時刻の計算に使う測定の数の目標を {3:数} にする | change
    onoffline | 時刻を合わせる相手を、つながるかどうかに合わせて、使うか使わないかに切り替える | change
    manual on | 時刻を手で入れて合わせられるようにする | change
    manual off | 時刻を手で入れて合わせるのをやめる | change
    manual list | 手で入れた時刻の一覧を表示する | read
    manual delete | 手で入れた時刻のうち、{3:番号} 番を消す | change
    manual reset | 手で入れた時刻を、すべて消す | change
    cmdaccheck | {2:相手} から、chronyc でつなげる設定かを調べる | read
    cmdallow | {2:相手} から、chronyc でつなげるようにする | change
    cmddeny | {2:相手} から、chronyc でつなげないようにする | change
    reset sources | 時刻を合わせる相手との、これまでの測定の結果を捨てる | change
    dns | 相手の名前を引くときに、IPv4 と IPv6 のどちらを使うかなどを決める（対話しているときに使う） | read
    timeout | chronyd からの返事を待つ時間を {2:ミリ秒} ミリ秒にする（対話しているときに使う） | read
    retries | chronyd に聞き直す回数を {2:回数} 回にする（対話しているときに使う） | read
    keygen | 認証に使う鍵を作って表示する（鍵のファイルには、自分で書き足す） | read
    dfreq | 時計の進み方を {2:値}（ppm）だけ変える | change
    doffset | 時計を {2:秒数} 秒だけずらす | change
    exit,quit | 対話を終わる | read
  `);
  addActs('postfix', `
    upgrade-configuration | Postfix の設定ファイルに、新しい版で必要になった項目を加える | change
    logrotate | Postfix の記録のファイルを入れ替える | change
    tls | Postfix の TLS（通信の暗号化）の鍵や証明書を扱う | maybe:後ろに書く操作で決まる
    post-install | Postfix を入れたあとの設定（権限や、設定ファイルの更新）をする | change
  `);
  addActs('dmsetup', `
    targets | 使える仮のディスクの種類の一覧を表示する | read
    load,reload | 仮のディスク {2:名前} の、新しい割り当てを読み込む（resume で切り替わる） | change
    clear | 仮のディスク {2:名前} の、読み込んでまだ使っていない割り当てを消す | change
    rename | 仮のディスク {2:今の名前} の名前を {3:新しい名前} に変える | change
    message | 仮のディスク {2:名前} に、命令 {4~:命令} を送る | change
    wait | 仮のディスク {2:名前} で、次に何かが起きるまで待つ | read
    mknodes | /dev/mapper の中のファイルを、今ある仮のディスクに合わせて作り直す | change
    splitname | 仮のディスクの名前 {2:名前} を、LVM のグループとボリュームの名前に分けて表示する | read
    stats | 仮のディスクの読み書きの統計を扱う | maybe:何をするかは、後ろに書く操作で決まる
    wipe_table | 仮のディスク {2:名前} を、読み書きがすべてエラーになるようにする | change
    version | dmsetup と、カーネルの側の device-mapper の版を表示する | read
    udevcreatecookie | デバイスのファイルができるのを待つための、番号を作って表示する | change
    setgeometry | 仮のディスク {2:名前} の、シリンダーなどの数を設定する | change
    mangle | 仮のディスク {2:名前} の名前にある、使えない文字を置き換える | change
  `);
  addActs('brctl', `
    hairpin | ブリッジ {2:名前} の {3:ポート} で、入ってきた口に送り返すことを許すかを {4:設定} にする | change
    setageing | ブリッジ {2:名前} が、相手の場所を覚えておく時間を {3:秒数} 秒にする | change
    setportprio | ブリッジ {2:名前} の {3:ポート} の優先度を {4:優先度} にする | change
    showstp | ブリッジ {2:名前} の、輪になるのを防ぐ仕組み（STP）の状態を表示する | read
  `);
  addActs('rndc', `
    loadkeys | ゾーン {2:名前} の署名に使う鍵を、読み直させる | change
    managed-keys status | 自動で新しくする信頼の鍵の状態を表示する | read
    modzone | 動いている DNS サーバーの、ゾーン {2:名前} の設定を変える | change
    nta | {2:名前} について、署名の確認（DNSSEC）をしばらくやめる | change
    scan | ネットワークインターフェースを調べ直させる | change
    secroots | 署名を確かめるときに信頼する鍵の一覧を、ファイルに書き出させる | change
    serve-stale status | 期限切れの答えを返す機能の状態を表示する | read
    serve-stale | 期限切れの答えを返す機能を {2:設定} にする | change
    showzone | ゾーン {2:名前} の設定を表示する | read
    tsig-list | やり取りの認証に使う鍵（TSIG）の一覧を表示する | read
    delkey | DNS サーバーが作った鍵 {2:名前} を消す（今の版にはない） | change
    dnssec | ゾーンの署名（DNSSEC）の状態を表示する。-rollover などを付けると、鍵を替える | maybe:付けるオプションで決まる
    dnstap | DNS の問い合わせの記録のファイルを、開き直させるか、入れ替えさせる | change
    signing | ゾーンの署名の状態を表示する。オプションを付けると、変える | maybe:付けるオプションで決まる
    skr | 署名の済んだ鍵のファイルを取り込む | change
    validation | 署名を確かめるか（DNSSEC の検証）を {2:設定} にする | change
  `);
  addActs('xauth', `
    nlist | グラフィカルな画面を使うための鍵の一覧を、数字の形で表示する | read
    nextract | 画面 {3:画面} の鍵を、数字の形で {2:ファイル} に書き出す | change
    nmerge | 数字の形で書いたファイル {2*:ファイル} の鍵を取り込む | change
    source | ファイル {2:ファイル} に書いた命令を、順に行う | change
    exit | 変えた内容を保存して終わる | change
    quit | 変えた内容を保存せずに終わる | read
  `);
  addActs('fail2ban-client', `
    flushlogs | 記録のファイルを開き直す（ログを入れ替えたあとに使う） | change
  `);
  addActs('ip xfrm', `
    state list,state show | IPsec の鍵と、相手ごとの設定（SA）の一覧を表示する。鍵の値も出る | read
    state get | IPsec の、相手ごとの設定（SA）を 1 つ表示する | read
    state count | IPsec の、相手ごとの設定（SA）の数を表示する | read
    state add | IPsec の、相手ごとの設定（SA）を加える | change
    state update | IPsec の、相手ごとの設定（SA）を変える | change
    state allocspi | IPsec の、相手ごとの設定（SA）に付ける番号を取っておく | change
    state delete,state deleteall | IPsec の、相手ごとの設定（SA）を消す | change
    state flush | IPsec の、相手ごとの設定（SA）をすべて消す | change
    state | IPsec の鍵と、相手ごとの設定（SA）の一覧を表示する。鍵の値も出る | read
    policy list,policy show | どの通信を IPsec で送るかの規則の一覧を表示する | read
    policy get | どの通信を IPsec で送るかの規則を 1 つ表示する | read
    policy count | どの通信を IPsec で送るかの規則の数を表示する | read
    policy add | どの通信を IPsec で送るかの規則を加える | change
    policy update | どの通信を IPsec で送るかの規則を変える | change
    policy delete,policy deleteall | どの通信を IPsec で送るかの規則を消す | change
    policy flush | どの通信を IPsec で送るかの規則を、すべて消す | change
    policy set | どの通信を IPsec で送るかの規則の、覚え方の設定を変える | change
    policy | どの通信を IPsec で送るかの規則の一覧を表示する | read
    monitor | IPsec の鍵や規則の変化を、表示し続ける（Ctrl+C で終わる） | read
  `);
  addActs('ip l2tp', `
    show tunnel | L2TP のトンネルの一覧を表示する | read
    show session | L2TP のトンネルの中の、つなぎ（セッション）の一覧を表示する | read
    add tunnel | L2TP のトンネルを作る（{3~:設定}） | change
    add session | L2TP のトンネルの中に、つなぎ（セッション）を作る（{3~:設定}） | change
    delete tunnel | L2TP のトンネルを消す（{3~:番号}） | change
    delete session | L2TP のトンネルの中の、つなぎ（セッション）を消す（{3~:番号}） | change
  `);
  addActs('ip mptcp', `
    endpoint show,endpoint list | MPTCP で使うアドレスの一覧を表示する | read
    endpoint add | MPTCP で使うアドレスに {3:アドレス} を加える | change
    endpoint delete | MPTCP で使うアドレスを外す（{3~:番号}） | change
    endpoint change | MPTCP で使うアドレスの設定を変える（{3~:設定}） | change
    endpoint flush | MPTCP で使うアドレスを、すべて外す | change
    limits show | MPTCP で使える経路の数の上限を表示する | read
    limits set | MPTCP で使える経路の数の上限を変える（{3~:設定}） | change
    monitor | MPTCP の接続の変化を、表示し続ける（Ctrl+C で終わる） | read
  `);

  // ---------- 仮想マシンとコンテナ ----------

  addActs('virsh', `
    await | 仮想マシン {2:名前} が、--condition に書いた状態になるまで待つ | read
    desc | 仮想マシン {2:名前} の説明の文を、{3*:説明} にする | change
    desc | 仮想マシン {2:名前} の説明の文を表示する | read
    cpu-stats | 仮想マシン {2:名前} の、CPU ごとの使った時間を表示する | read
    domid | 仮想マシン {2:名前} の番号を表示する | read
    domname | 番号か UUID が {2:番号} の、仮想マシンの名前を表示する | read
    domuuid | 仮想マシン {2:名前} の UUID を表示する | read
    domtime | 仮想マシン {2:名前} の中の時刻を表示する | read
    domblkstat | 仮想マシン {2:名前} のディスク {3:ディスク} の、読み書きの統計を表示する | read
    domifstat | 仮想マシン {2:名前} のネットワークインターフェース {3:インターフェース} の、通信の統計を表示する | read
    domif-getlink | 仮想マシン {2:名前} の、ネットワークの線 {3:インターフェース} がつながっているかを表示する | read
    domif-setlink | 仮想マシン {2:名前} の、ネットワークの線 {3:インターフェース} を {4:状態} の状態にする（up か down） | change
    domcontrol | 仮想マシン {2:名前} を管理する仕組みの状態を表示する | read
    dom-fd-associate | 仮想マシン {2:名前} に、開いてあるファイルを、名前 {3:名前} で渡せるようにする | change
    domfsinfo | 仮想マシン {2:名前} の中で使っている、ファイルシステムの一覧を表示する | read
    domhostname | 仮想マシン {2:名前} の中で設定されている、マシンの名前を表示する | read
    blkdeviotune | 仮想マシン {2:名前} のディスク {3:ディスク} の、読み書きの速さの上限を表示する。オプションを付けると、変える | maybe:速さのオプションを付けると変わる
    blockcopy | 仮想マシン {2:名前} のディスク {3:ディスク} を、動かしたまま {4:場所} にコピーする | change
    blockjob | 仮想マシン {2:名前} のディスク {3:ディスク} で動いている、コピーなどの処理の様子を表示する | maybe:--abort などを付けると、動いている処理が変わる
    blockpull | 仮想マシン {2:名前} のディスク {3:ディスク} に、元になっているディスクの中身を取り込む | change
    blockresize | 仮想マシン {2:名前} のディスク {3:ディスク} の大きさを {4:大きさ} に変える | change
    change-media | 仮想マシン {2:名前} の {3:ドライブ} に入れるディスクを {4:ファイル} に入れ替える | change
    change-media | 仮想マシン {2:名前} の {3:ドライブ} に入れるディスクを、入れ替えるか取り出す | change
    schedinfo | 仮想マシン {2:名前} の、CPU の割り当て方を表示する | maybe:--set を付けると変わる
    send-key | 仮想マシン {2:名前} に、キー {3*:キー} を押したことにして送る | change
    vcpucount | 仮想マシン {2:名前} の、仮想の CPU の数を表示する | read
    vcpupin | 仮想マシン {2:名前} の仮想の CPU {3:番号} を動かす、実際の CPU を {4:番号} に決める | change
    vcpupin | 仮想マシン {2:名前} の仮想の CPU を、どの CPU で動かすかを表示する | read
    dump | 仮想マシン {2:名前} のメモリの中身を、調査のために {3:ファイル} に書き出す | change
    freecell | 空いているメモリの大きさを表示する | read
    nodecpumap | このマシンの CPU の数と、使える CPU を表示する | read
    sysinfo | このマシンの BIOS などの情報を表示する | read
    net-name | UUID が {2:番号} の、仮想ネットワークの名前を表示する | read
    net-uuid | 仮想ネットワーク {2:名前} の UUID を表示する | read
    net-create | {2:ファイル} に書いた設定で、仮想ネットワークを作って動かす（止めると、設定は残らない） | change
    net-update | 仮想ネットワーク {2:名前} の設定の一部を変える | change
    iface-list | このマシンのネットワークインターフェースの一覧を表示する | read
    pool-create | {2:ファイル} に書いた設定で、ディスクを置く場所を作って動かす（止めると、設定は残らない） | change
    pool-define | {2:ファイル} に書いた設定で、ディスクを置く場所を登録する | change
    pool-define-as | ディスクを置く場所を、{2:名前} という名前と {3:種類} の種類で登録する | change
    pool-undefine | ディスクを置く場所 {2:名前} の登録を消す | change
    pool-build | ディスクを置く場所 {2:名前} の、ディレクトリなどの実物を作る | change
    pool-delete | ディスクを置く場所 {2:名前} の実物を、中身ごと消す | change
    pool-dumpxml | ディスクを置く場所 {2:名前} の設定を、XML で表示する | read
    pool-edit | ディスクを置く場所 {2:名前} の設定を、エディターで編集する | change
    snapshot-current | 仮想マシン {2:名前} の、今の状態の元になっている、保存した状態を表示する | read
    snapshot-parent | 仮想マシン {2:名前} の、今の状態の 1 つ前に保存した状態の名前を表示する | read
    snapshot-dumpxml | 仮想マシン {2:名前} の、保存した状態 {3:名前} の設定を、XML で表示する | read
    snapshot-edit | 仮想マシン {2:名前} の、保存した状態 {3:名前} の設定を、エディターで編集する | change
    vol-create | {2:置く場所} に、{3:ファイル} に書いた設定でディスクを作る | change
    vol-clone | ディスク {2:名前} を、{3:新しい名前} という名前でコピーする | change
    vol-download | ディスク {2:名前} の中身を、手元の {3:ファイル} に書き出す | change
    vol-upload | ディスク {2:名前} の中身を、手元の {3:ファイル} の内容で上書きする | change
    vol-resize | ディスク {2:名前} の大きさを {3:大きさ} に変える | change
    vol-wipe | ディスク {2:名前} の中身を、読めないように上書きして消す | change
    vol-dumpxml | ディスク {2:名前} の設定を、XML で表示する | read
    vol-path | ディスク {2:名前} のファイルの場所を表示する | read
    vol-key | ディスク {2:名前} を見分けるためのキーを表示する | read
    exit,quit | 対話を終わる | read
    blkiotune | 仮想マシン {2:名前} の、ディスクの読み書きの優先度などを表示する。オプションを付けると、変える | maybe:値を変えるオプションがあれば、変わる
    detach-device-alias | 仮想マシン {2:名前} から、別名が {3:別名} の機器を外す | change
    domfsfreeze | 仮想マシン {2:名前} の中のファイルシステムへの書き込みを、止めておく | change
    domfsthaw | 仮想マシン {2:名前} の中のファイルシステムに、また書き込めるようにする | change
    domfstrim | 仮想マシン {2:名前} の中のファイルシステムの、使っていない領域をディスクに知らせる | change
    domiftune | 仮想マシン {2:名前} の {3:インターフェース} の、通信の速さの上限を表示する。オプションを付けると、変える | maybe:値を変えるオプションがあれば、変わる
    domjobabort | 仮想マシン {2:名前} で動いている、移動や保存の処理を途中でやめる | change
    domjobinfo | 仮想マシン {2:名前} で動いている、移動や保存の処理の進み具合を表示する | read
    domlaunchsecinfo | 仮想マシン {2:名前} の、起動するときの安全の確かめ（メモリの暗号化など）の情報を表示する | read
    domsetlaunchsecstate | 仮想マシン {2:名前} に、起動するときの安全の確かめで使う秘密の値を渡す | change
    dompmsuspend | 仮想マシン {2:名前} を、{3:方法} の方法でスリープさせる | change
    dompmwakeup | スリープしている仮想マシン {2:名前} を起こす | change
    domxml-from-native | {2:形式} の形式で書いたファイル {3:ファイル} の設定を、XML に変えて表示する | read
    domxml-to-native | 仮想マシンの設定を、{2:形式} の形式に変えて表示する | read
    get-user-sshkeys | 仮想マシン {2:名前} の中のユーザー {3:ユーザー} に登録されている、SSH の公開鍵を表示する | read
    set-user-sshkeys | 仮想マシン {2:名前} の中のユーザー {3:ユーザー} の、SSH の公開鍵を登録する | change
    set-user-password | 仮想マシン {2:名前} の中のユーザー {3:ユーザー} のパスワードを変える | change
    event | 仮想マシンで起きた出来事の知らせを待って、表示する | read
    inject-nmi | 仮想マシン {2:名前} に、強制的な割り込み（NMI）を送る。中の OS が、調査用の記録を残して止まることがある | change
    iothreadinfo | 仮想マシン {2:名前} の、読み書きを受け持つスレッドの情報を表示する | read
    iothreadpin | 仮想マシン {2:名前} の、読み書きを受け持つスレッド {3:番号} を動かす CPU を {4:番号} に決める | change
    iothreadadd | 仮想マシン {2:名前} に、読み書きを受け持つスレッド {3:番号} を加える | change
    iothreadset | 仮想マシン {2:名前} の、読み書きを受け持つスレッド {3:番号} の設定を変える | change
    iothreaddel | 仮想マシン {2:名前} から、読み書きを受け持つスレッド {3:番号} を外す | change
    send-process-signal | 仮想マシン {2:名前} の中のプロセス {3:番号} に、シグナル {4:シグナル} を送る | change
    lxc-enter-namespace | コンテナ {2:名前} の中で、{3~:コマンド} を動かす | maybe:中で動かすコマンドがすることで決まる
    managedsave-remove | 仮想マシン {2:名前} の、保存しておいた動いている状態を消す | change
    managedsave-edit | 仮想マシン {2:名前} の、保存しておいた動いている状態の設定を、エディターで編集する | change
    managedsave-dumpxml | 仮想マシン {2:名前} の、保存しておいた動いている状態の設定を、XML で表示する | read
    managedsave-define | 仮想マシン {2:名前} の、保存しておいた動いている状態の設定を、{3:ファイル} の内容にする | change
    memtune | 仮想マシン {2:名前} の、使えるメモリの上限を表示する。値を付けると、変える | maybe:値を付けると、変わる
    perf | 仮想マシン {2:名前} の、性能の計測の設定を表示する。オプションを付けると、変える | maybe:値を変えるオプションがあれば、変わる
    metadata | 仮想マシン {2:名前} の設定に付けた、追加の情報を表示する。オプションを付けると、変える | maybe:付けるオプションで決まる
    migrate-setmaxdowntime | 仮想マシン {2:名前} を移すときに、止まってよい時間を {3:ミリ秒} ミリ秒までにする | change
    migrate-getmaxdowntime | 仮想マシン {2:名前} を移すときに、止まってよい時間を表示する | read
    migrate-compcache | 仮想マシン {2:名前} を移すときに使う、圧縮のための記憶場所の大きさを表示する。オプションを付けると、変える | maybe:値を変えるオプションがあれば、変わる
    migrate-setspeed | 仮想マシン {2:名前} を移すときの速さの上限を、毎秒 {3:大きさ} MiB にする | change
    migrate-getspeed | 仮想マシン {2:名前} を移すときの速さの上限を表示する | read
    migrate-postcopy | 仮想マシン {2:名前} の移動を、先に移した先で動かし、残りのメモリをあとから送る形に切り替える | change
    qemu-attach | 自分で起動した QEMU のプロセス {2:番号} を、libvirt で管理する | change
    qemu-monitor-command | 仮想マシン {2:名前} の QEMU に、命令 {3~:命令} をじかに送る | maybe:送る命令で決まる
    qemu-monitor-event | QEMU で起きた出来事の知らせを待って、表示する | read
    guest-agent-timeout | 仮想マシン {2:名前} の中の、補助のプログラムからの返事を待つ時間を変える | change
    save-image-define | 保存した状態のファイル {2:ファイル} の中の設定を、{3:ファイル} の内容に置き換える | change
    save-image-dumpxml | 保存した状態のファイル {2:ファイル} の中の設定を、XML で表示する | read
    save-image-edit | 保存した状態のファイル {2:ファイル} の中の設定を、エディターで編集する | change
    set-lifecycle-action | 仮想マシン {2:名前} で、{3:出来事} が起きたときにすることを {4:動作} にする | change
    ttyconsole | 仮想マシン {2:名前} の画面（コンソール）につながっている、このマシンの端末の名前を表示する | read
    update-device | 仮想マシン {2:名前} の機器の設定を、{3:ファイル} に書いた内容に変える | change
    update-memory-device | 仮想マシン {2:名前} の、あとから足したメモリの設定を変える | change
    emulatorpin | 仮想マシン {2:名前} の QEMU の本体を動かす CPU を {3:番号} に決める | change
    emulatorpin | 仮想マシン {2:名前} の QEMU の本体を、どの CPU で動かすかを表示する | read
    guestvcpus | 仮想マシン {2:名前} の中で使っている CPU の状態を表示する。--enable か --disable を付けると、変える | maybe:値を変えるオプションがあれば、変わる
    setvcpu | 仮想マシン {2:名前} の仮想の CPU {3:番号} を、使うか使わないかに切り替える | change
    domblkthreshold | 仮想マシン {2:名前} のディスク {3:ディスク} の書き込みが {4:大きさ} を超えたら、知らせるようにする | change
    guestinfo | 仮想マシン {2:名前} の中の OS、ユーザー、時刻などの情報を表示する | read
    domdirtyrate-calc | 仮想マシン {2:名前} の、メモリが書き換わる速さを測る | read
    domblkerror | 仮想マシン {2:名前} の、ディスクの読み書きのエラーを表示する | read
    allocpages | このマシンの、大きなページ（huge page）を増やしたり減らしたりする | change
    cpu-baseline | {2:ファイル} に書いた CPU のすべてで使える、共通の機能を表示する | read
    cpu-compare | このマシンの CPU と、{2:ファイル} に書いた CPU を比べる | read
    cpu-models | {2:種類} で選べる CPU の種類の一覧を表示する | read
    domcapabilities | 仮想マシンで使える、機器や機能の一覧を XML で表示する | read
    freepages | 空いているメモリのページの数を表示する | read
    hypervisor-cpu-baseline | {2:ファイル} に書いた CPU のすべてで使える機能のうち、仮想マシンでも使えるものを表示する | read
    hypervisor-cpu-compare | 仮想マシンで使える CPU の機能と、{2:ファイル} に書いた CPU を比べる | read
    hypervisor-cpu-models | 仮想化の仕組みが知っている、CPU の種類の一覧を表示する | read
    maxvcpus | 1 台の仮想マシンに付けられる、仮想の CPU の数の上限を表示する | read
    node-memory-tune | このマシンの、同じ中身のメモリをまとめる仕組み（KSM）の設定を表示する。値を付けると、変える | maybe:値を付けると、変わる
    nodecpustats | このマシンの、CPU の使った時間を表示する | read
    nodememstats | このマシンの、メモリの使用量を表示する | read
    nodesevinfo | このマシンの、メモリの暗号化（SEV）の情報を表示する | read
    nodesuspend | このマシンを {3:秒数} 秒だけ、{2:種類} のスリープにする | change
    checkpoint-create | 仮想マシン {2:名前} の、ディスクの変わった所を調べる起点（チェックポイント）を作る | change
    checkpoint-create-as | 仮想マシン {2:名前} の、ディスクの変わった所を調べる起点（チェックポイント）{3:名前} を作る | change
    checkpoint-create-as | 仮想マシン {2:名前} の、ディスクの変わった所を調べる起点（チェックポイント）を作る | change
    checkpoint-delete | 仮想マシン {2:名前} の、チェックポイント {3:名前} を消す | change
    checkpoint-dumpxml | 仮想マシン {2:名前} の、チェックポイント {3:名前} の設定を、XML で表示する | read
    checkpoint-edit | 仮想マシン {2:名前} の、チェックポイント {3:名前} の設定を、エディターで編集する | change
    checkpoint-info | 仮想マシン {2:名前} の、チェックポイント {3:名前} の情報を表示する | read
    checkpoint-list | 仮想マシン {2:名前} の、チェックポイントの一覧を表示する | read
    checkpoint-parent | 仮想マシン {2:名前} の、チェックポイント {3:名前} の 1 つ前のものの名前を表示する | read
    backup-begin | 仮想マシン {2:名前} のディスクのバックアップを始める | change
    backup-dumpxml | 仮想マシン {2:名前} の、動いているバックアップの設定を、XML で表示する | read
    iface-begin | このマシンのネットワークの設定を、あとで戻せるように控えておく | change
    iface-commit | iface-begin のあとの、ネットワークの設定の変更を確かなものにする | change
    iface-rollback | ネットワークの設定を、iface-begin のときの状態に戻す | change
    iface-bridge | このマシンの {2:インターフェース} を入れた、ブリッジ {3:名前} を作る | change
    iface-unbridge | ブリッジ {2:名前} をやめて、中のインターフェースをじかに使うようにする | change
    iface-define | {2:ファイル} に書いた設定で、このマシンのネットワークインターフェースを登録する | change
    iface-undefine | このマシンのネットワークインターフェース {2:名前} の設定を消す | change
    iface-start | このマシンのネットワークインターフェース {2:名前} を使い始める | change
    iface-destroy | このマシンのネットワークインターフェース {2:名前} を止める | change
    iface-dumpxml | このマシンのネットワークインターフェース {2:名前} の設定を、XML で表示する | read
    iface-edit | このマシンのネットワークインターフェース {2:名前} の設定を、エディターで編集する | change
    iface-mac | このマシンのネットワークインターフェース {2:名前} の、MAC アドレスを表示する | read
    iface-name | MAC アドレスが {2:アドレス} の、ネットワークインターフェースの名前を表示する | read
    nwfilter-define | {2:ファイル} に書いた内容で、仮想マシンの通信を絞る規則を登録する | change
    nwfilter-undefine | 仮想マシンの通信を絞る規則 {2:名前} を消す | change
    nwfilter-dumpxml | 仮想マシンの通信を絞る規則 {2:名前} を、XML で表示する | read
    nwfilter-edit | 仮想マシンの通信を絞る規則 {2:名前} を、エディターで編集する | change
    nwfilter-list | 仮想マシンの通信を絞る規則の一覧を表示する | read
    nwfilter-binding-create | {2:ファイル} に書いた内容で、インターフェースに、通信を絞る規則を当てる | change
    nwfilter-binding-delete | インターフェース {2:名前} に当てた、通信を絞る規則を外す | change
    nwfilter-binding-dumpxml | インターフェース {2:名前} に当てた、通信を絞る規則を、XML で表示する | read
    nwfilter-binding-list | 通信を絞る規則を当てた、インターフェースの一覧を表示する | read
    net-event | 仮想ネットワークで起きた出来事の知らせを待って、表示する | read
    net-desc | 仮想ネットワーク {2:名前} の説明の文を、{3*:説明} にする | change
    net-desc | 仮想ネットワーク {2:名前} の説明の文を表示する | read
    net-metadata | 仮想ネットワーク {2:名前} の設定に付けた、追加の情報を表示する。オプションを付けると、変える | maybe:付けるオプションで決まる
    net-port-list | 仮想ネットワーク {2:名前} の、つなぎ口（ポート）の一覧を表示する | read
    net-port-create | 仮想ネットワーク {2:名前} に、{3:ファイル} に書いた設定で、つなぎ口（ポート）を作る | change
    net-port-dumpxml | 仮想ネットワーク {2:名前} の、つなぎ口（ポート）{3:番号} の設定を、XML で表示する | read
    net-port-delete | 仮想ネットワーク {2:名前} の、つなぎ口（ポート）{3:番号} を消す | change
    nodedev-list | このマシンの機器の一覧を表示する | read
    nodedev-dumpxml | このマシンの機器 {2:名前} の情報を、XML で表示する | read
    nodedev-info | このマシンの機器 {2:名前} の情報を表示する | read
    nodedev-create | {2:ファイル} に書いた設定で、仮想マシンに渡せる機器を作る | change
    nodedev-define | {2:ファイル} に書いた設定で、仮想マシンに渡せる機器を登録する | change
    nodedev-undefine | 仮想マシンに渡せる機器 {2:名前} の登録を消す | change
    nodedev-start | 登録してある機器 {2:名前} を使い始める | change
    nodedev-destroy | 機器 {2:名前} を、このマシンから取り除く | change
    nodedev-detach | 機器 {2:名前} を、仮想マシンに渡せるように、このマシンから切り離す | change
    nodedev-reattach | 切り離した機器 {2:名前} を、このマシンに戻す | change
    nodedev-reset | 機器 {2:名前} を、はじめの状態に戻す | change
    nodedev-autostart | 機器 {2:名前} を、自動で使い始めるようにする | change
    nodedev-update | 機器 {2:名前} の設定を、{3:ファイル} の内容に変える | change
    nodedev-event | このマシンの機器で起きた出来事の知らせを待って、表示する | read
    secret-define | {2:ファイル} に書いた設定で、秘密の値（ディスクのパスワードなど）を入れる場所を登録する | change
    secret-undefine | 秘密の値 {2:番号} を、登録ごと消す | change
    secret-dumpxml | 秘密の値 {2:番号} の設定を、XML で表示する（値は出ない） | read
    secret-get-value | 秘密の値 {2:番号} の中身を表示する（base64 の形） | read
    secret-set-value | 秘密の値 {2:番号} の中身を設定する | change
    secret-list | 登録してある、秘密の値の一覧を表示する | read
    secret-event | 秘密の値で起きた出来事の知らせを待って、表示する | read
    find-storage-pool-sources | {2:種類} の種類の、ディスクを置く場所に使えるものを探す | read
    find-storage-pool-sources-as | {2:種類} の種類の、ディスクを置く場所に使えるものを探す | read
    pool-create-as | {2:名前} という名前と {3:種類} の種類で、ディスクを置く場所を作って動かす（止めると、設定は残らない） | change
    pool-name | UUID が {2:番号} の、ディスクを置く場所の名前を表示する | read
    pool-uuid | ディスクを置く場所 {2:名前} の UUID を表示する | read
    pool-event | ディスクを置く場所で起きた出来事の知らせを待って、表示する | read
    pool-capabilities | ディスクを置く場所として使える種類の一覧を、XML で表示する | read
    vol-create-from | {2:置く場所} に、ディスク {4:元} の中身を写したディスクを、{3:ファイル} に書いた設定で作る | change
    vol-name | ディスク {2:場所} の名前を表示する | read
    vol-pool | ディスク {2:場所} が入っている、ディスクを置く場所の名前を表示する | read
    connect | {2:接続先} の、仮想マシンを管理する仕組みにつなぐ | read
    connect | 仮想マシンを管理する仕組みに、つなぎ直す | read
    cd | virsh の中で、{2:場所} に移る（対話しているときに使う） | read
    pwd | virsh の中での、今いるディレクトリを表示する（対話しているときに使う） | read
    echo | {2~:文字} と表示する | read
  `);
  addActs('vagrant', `
    login | HashiCorp のアカウントにログインする | change
    cloud | 公開されている仮想マシンのひな形（ボックス）を、探したり、公開したりする | maybe:何をするかは、後ろに書く操作で決まる
    push | 設定ファイルに書いた公開先に、プロジェクトの中身を送る | change
    rdp | 仮想マシンの画面を、リモートデスクトップで開く | read
    serve | 仮想マシンのひな形などを配る、サーバーを動かす | change
    winrm | Windows の仮想マシンの中で、コマンドを動かす | maybe:中で動かすコマンドがすることで決まる
    powershell | Windows の仮想マシンに、PowerShell でつなぐ | maybe:つないだ先で打つ命令で決まる
  `);
  addActs('minikube', `
    podman-env | Podman を、minikube の中のものにつなぐための設定を表示する（eval に渡して使う） | read
    cache list | minikube に入れるイメージの一覧を表示する | read
    cache add | イメージ {3*:名前} を、minikube に入れるものに加える | change
    cache delete | イメージ {3*:名前} を、minikube に入れるものから外す | change
    cache reload | minikube に、残してあるイメージを入れ直す | change
    cp | {2:元} を、minikube のマシンの {3:先} にコピーする | change
    ssh-key | minikube のマシンに入るための、鍵のファイルの場所を表示する | read
    ssh-host | minikube のマシンの、SSH の公開鍵を表示する | read
    options | どの操作にも付けられるオプションの一覧を表示する | read
    license | 使っている部品のライセンスを、ファイルに書き出す | change
    completion | {2:シェル} で、minikube の操作の名前を Tab キーで補完するための設定を表示する | read
  `);
  addActs('skopeo', `
    generate-sigstore-key | イメージに署名するための鍵を作る | change
    standalone-sign | イメージの一覧のファイル {2:ファイル} に、手元だけで署名を付ける | change
    standalone-verify | イメージの一覧のファイル {2:ファイル} の署名を、手元だけで確かめる | read
  `);
  addActs('pm2', `
    ls,l,ps | 動かしているプログラムの一覧を表示する | read
    id,pid | {2:名前} のプロセスの番号を表示する | read
    pid | 動かしているプログラムの、プロセスの番号を表示する | read
    uninstall,module:uninstall | PM2 の追加の部品 {2:名前} を消す | change
    dump | 動かしているプログラムの一覧を保存する（あとで resurrect で戻せる） | change
    set | PM2 の設定 {2:名前} を {3:値} にする | change
    get | PM2 の設定 {2:名前} の値を表示する | read
    conf,config | PM2 の設定の一覧を表示する | read
    sendSignal | プログラム {3:名前} に、シグナル {2:シグナル} を送る | change
    attach | プログラム {2:番号} の標準入力と標準出力につなぐ | maybe:つないだあとに打つものがすることで決まる
    deploy | 設定ファイルに書いたサーバー（{2:環境}）に、プログラムを送って動かす | change
    cron | プログラム {2:名前} を、決まった時刻に起動し直すようにする | change
    module:list | 入れてある PM2 の追加の部品の一覧を表示する | read
    monitor | プログラム {2:名前} の様子を、PM2 の Web の画面に送るようにする | change
    plus | PM2 の Web の画面とつなぐ | change
    web | プログラムの状態を JSON で返す、Web のサーバーを動かす | change
  `);

  // ---------- データの置き場所 ----------

  addActs('etcdctl', `
    txn | 条件と、することをまとめて、一度に行う（対話しながら書く） | maybe:条件のあとに書く操作で決まる
    make-mirror | キーと値を、別の etcd {2:接続先} に写し続ける | change
    elect | {2:名前} の代表を決める選挙に、{3:値} として加わる | change
    elect | {2:名前} の代表を決める選挙に加わる。--listen を付けると、見るだけになる | maybe:--listen を付けると、見るだけになる
    migrate | 古い形（v2）のデータを、新しい形（v3）に移す | change
  `);
  addActs('dotnet nuget', `
    why | {2:プロジェクト} で、パッケージ {3:名前} がなぜ使われているのかを表示する | read
    why | パッケージ {2:名前} がなぜ使われているのかを表示する | read
    sign | パッケージ {2:ファイル} に署名する | change
    verify | パッケージ {2:ファイル} の署名を確かめる | read
    trust list | 信頼する署名者の一覧を表示する | read
    trust | 信頼する署名者を変える | change
  `);
  addActs('vault', `
    unwrap | 1 回だけ使えるトークン {2:トークン} に包まれた値を取り出す | change
    unwrap | 今のトークンに包まれた値を取り出す（1 回だけ） | change
    debug | 調査のための情報を集めて、ファイルにまとめる | change
    events subscribe | 種類が {3:種類} の出来事の知らせを受け取り続ける | read
    monitor | サーバーの記録を表示し続ける | read
    namespace list | 名前空間（区切った区画）の一覧を表示する | read
    namespace create | 名前空間（区切った区画）{3:名前} を作る | change
    namespace delete | 名前空間（区切った区画）{3:名前} を、中身ごと消す | change
    path-help | 場所 {2:場所} の使い方を表示する | read
    plugin list | プラグインの一覧を表示する | read
    plugin info | プラグイン {3~:種類と名前} の情報を表示する | read
    plugin reload | 指定したプラグインを、動かし直す | change
    plugin reload-status | プラグインの動かし直し {3:番号} が、済んだかを表示する | read
    plugin runtime list | プラグインを動かす仕組みの一覧を表示する | read
    plugin runtime info | プラグインを動かす仕組み {4:名前} の情報を表示する | read
    plugin runtime register | プラグインを動かす仕組み {4:名前} を登録する | change
    plugin runtime deregister | プラグインを動かす仕組み {4:名前} の登録を消す | change
    patch | HashiCorp Vault の {2:場所} の値のうち、書いたものだけを変える | change
    plugin register | プラグイン {3~:種類と名前} を登録する | change
    plugin deregister | プラグイン {3~:種類と名前} の登録を消す | change
    print token | 今使っているトークンを表示する | read
    proxy | アプリの代わりに認証して、Vault とのやり取りを受け持つプログラムを動かす | change
    ssh | Vault が出した鍵やパスワードを使って、{2:相手} にログインする | maybe:ログインした先ですることで決まる
    kv patch | HashiCorp Vault の {3:場所} の値のうち、書いたものだけを変える | change
    kv undelete | HashiCorp Vault の {3:場所} の、消した値を元に戻す | change
    kv destroy | HashiCorp Vault の {3:場所} の値を、戻せないように消す | change
    kv rollback | HashiCorp Vault の {3:場所} を、前の版の値に戻す | change
    kv enable-versioning | HashiCorp Vault の {3:場所} で、前の版の値も残すようにする | change
    kv metadata get | HashiCorp Vault の {4:場所} の、版ごとの作った日時などを表示する | read
    kv metadata put | HashiCorp Vault の {4:場所} の、残す版の数などの設定を変える | change
    kv metadata patch | HashiCorp Vault の {4:場所} の設定のうち、書いたものだけを変える | change
    kv metadata delete | HashiCorp Vault の {4:場所} を、すべての版の値ごと消す（元に戻せない） | change
    transit | 暗号化に使う鍵を、外から取り込む | change
    pki | 証明書を発行する仕組み（PKI）の状態を調べたり、中間の認証局を作ったりする | maybe:後ろに書く操作で決まる
  `);
  addActs('rclone', `
    authorize | ブラウザで {2:種類} にログインして、ほかのマシンで使うためのトークンを表示する | read
    checksum | {4:場所} の中身を、一覧のファイル {3:ファイル} にある {2:種類} の値と比べて確かめる | read
    cryptcheck | 元のファイル {2:元} と、暗号化して置いた {3:先} の中身が同じかを調べる | read
    cryptdecode | 暗号化された名前 {3*:名前} を、元の名前に戻して表示する | read
    gendocs | rclone の説明書を、ディレクトリ {2:場所} に書き出す | change
    hashsum | {3:場所} のファイルごとに、{2:種類} の値を計算して表示する | read
    obscure | パスワード {2:文字} を、設定ファイルに書くための読みにくい形に変えて表示する | read
    rc | 動いている rclone に、命令 {2~:命令} を送る | maybe:送る命令で決まる
    rcat | 標準入力から受け取った内容を、{2:場所} に保存する | change
    rcd | 外から命令を受け取る rclone を動かす | change
    settier | {3:場所} のファイルの保管の種類を {2:種類} に変える | change
    completion | {2:シェル} で、rclone の操作の名前を Tab キーで補完するための設定を作る | maybe:書き出す場所を書くと、そのファイルを作る
    backend | ストレージの種類に固有の操作 {2~:操作と場所} をする | maybe:操作で決まる
    test | {2~:試すこと} を試す（開発のための操作） | maybe:試すことで決まる
  `);
  addActs('restic', `
    cat | バックアップ先の中にある {2~:種類と番号} の中身を、そのまま表示する | read
    generate | 説明書や、補完の設定のファイルを作る | change
    list | バックアップ先の中にある、{2:種類} の番号の一覧を表示する | read
    rebuild-index,repair index | バックアップ先の索引を作り直す | change
    repair snapshots | 壊れた所を除いて、バックアップを読める形に直す | change
    repair packs | 壊れたファイル {3*:番号} から、読める中身を取り出して保存し直す | change
    recover | どのバックアップからも見えなくなった中身を集めて、新しいバックアップにする | change
  `);

  // ---------- 開発 ----------

  addActs('direnv', `
    permit,grant | {2:場所} の .envrc を読み込んでよいことにする | change
    permit,grant | ここの .envrc を読み込んでよいことにする | change
    block,revoke | {2:場所} の .envrc を読み込まないようにする | change
    block,revoke | ここの .envrc を読み込まないようにする | change
    fetchurl | {2:URL} の中身を取ってきて、direnv の中に保存する | change
  `);
  addActs('pyenv', `
    commands | 使える操作の一覧を表示する | read
    exec | 選んでいる版の {2~:コマンド} を動かす | maybe:中で動かすコマンドがすることで決まる
    hooks | 操作 {2:操作} のときに動く、追加の処理の一覧を表示する | read
    latest | {2:版} で始まる版のうち、いちばん新しいものを表示する | read
    shims | 版を切り替えるために間に置いている、コマンドの一覧を表示する | read
    version-file | 使う版を決めているファイルの場所を表示する | read
    version-name | 使っている版の名前だけを表示する | read
  `);
  addActs('nvm', `
    list-remote | 入れられる Node.js の版の一覧を表示する | read
    version-remote | {2:版} に当たる、入れられる版の番号を表示する | read
    install-latest-npm | npm を、今の Node.js で使えるいちばん新しい版にする | change
    set-colors | nvm の一覧の色を {2:色} にする | change
    list | 入っている版の一覧を表示する | read
  `);
  addActs('mlr', `
    nidx | 列の名前の代わりに番号を付けて、空白で区切った形にする | read
    decimate | 決まった件数ごとに、1 件だけを取り出す | read
    histogram | 列の値を区切って、入る件数を数える | read
    case | 列の名前や値の、大文字と小文字を変える | read
    template | 列を、決めた並びにそろえる。ない列は、空で加える | read
    sparsify | 値が空の列を取り除く | read
  `);

  // ---------- そのほか ----------

  addActs('lpc', `
    exit,quit | 対話を終わる | read
  `);
  addActs('kind', `
    completion | {2:シェル} で、kind の操作の名前を Tab キーで補完するための設定を表示する | read
  `);

  // ---------- 要約の終わりに書き足すオプション ----------

  addTail(`
    cat: -A -E -T -v
    cp: --parents
    docker exec, docker container exec, docker run, docker container run, docker create, docker container create: -u -e
    kubectl exec: -c
    mysqldump: -R -E
    fd: -H -I -d
    rg: -i -F -w
    pidof: -s
    flock: -s
    adduser: --disabled-password
    sqlite3: -csv -json -box -line -column -header
    psql: --csv -x -t
    openssl pkcs8: -nocrypt
    seq: -w -s
    strace: -f -T -y -A -D
    wget: -c
    git push: -u
    mail: -c
    e2fsck: -y
    terraform apply: -var
    ffmpeg: -c:v -c:a -crf
    http: -f -a
    ssh: -i -p -A -J
    scp: -i -P -p
    sftp: -i -P
    apt, apt-get: -y --no-install-recommends
    dnf, yum, aptitude: -y
    zypper install, zypper remove, zypper update, zypper dist-upgrade, zypper patch: -y
    aptitude install, aptitude remove, aptitude purge, aptitude safe-upgrade, aptitude full-upgrade: -y
    pacman: --noconfirm
    pip uninstall, conda create, conda install, flatpak install, flatpak uninstall, flatpak update: -y
    npm init, npx: -y
    curl: -L -k -H -u -A -b -x
    wget: --no-check-certificate
    mysql, mysqldump, mysqlcheck: -u -P
    psql, pg_dump, pg_restore: -U -p
    redis-cli, valkey-cli: -p
    mongosh, mongodump, mongorestore, mongoimport: -u --port
    git log: --oneline
    jq: -r -c -s
    bash: -e -u
    gpg: -r
    nginx: -c
    make: -j
    logger: -t -p
    ps: -u
    zpool create: -O
    borg create: -s --list
    borg check: --verify-data
    dotnet publish: --self-contained
    nmap: -sT -sS -Pn
    ab: -k -H -t
    unzip: -q
    openssl enc: -pbkdf2
    openssl pkcs12: -inkey
    eslint: --ext -c --cache --cache-location
    tsc: -p
    yt-dlp: -o -f
    sshpass: -e -f
    ansible, ansible-playbook: -K
  `);
})(typeof window !== 'undefined' ? window : globalThis);
