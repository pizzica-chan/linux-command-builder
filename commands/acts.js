/*
 * 1 つ目の引数などに書く「操作の名前」で、することが変わるコマンドの、操作ごとの文と判定。
 * 辞書の say に文がないときに使う。
 *
 * addActs('コマンド', `…`) の 1 行は「操作の名前 | 文 | 判定」。
 *   操作の名前   snapshot save のように、2 語以上も書ける。別の名前は , で並べる
 *   {2:名前}    2 つ目の引数。そこまで書いていないときは、同じ操作の、次の行を使う（そのため、引数の多い行を先に書く）
 *   {2*:名前}   2 つ目から後ろの引数すべて。{2~:名前} は、並べずに 1 つにつないで見せる
 *   {*:名前}    操作の名前より後ろの引数すべて
 *   判定        read か change（辞書の does と同じ書き方）
 * 引数は、- で始まるものを除いて数える（操作の名前が 1 つ目）
 *
 * addModes('コマンド', `…`) の 1 行は「オプション | 文 | 文 …」。辞書の modes に書いたオプションに、引数も付けたときの文。
 * 引数が 1 つのとき、2 つのとき、の順に並べる（辞書の given と同じ）。{v} はオプションの値
 */
(function (root) {
  'use strict';
  const { addActs, addModes } = root.CommandDict;

  // ---------- パッケージの管理 ----------

  addActs('dnf list, yum list', `
    installed | 入っているパッケージのうち、{2*:名前} に合うものの一覧を表示する | read
    installed | 入っているパッケージの一覧を表示する | read
    available | まだ入れていないパッケージのうち、{2*:名前} に合うものの一覧を表示する | read
    available | まだ入れていないパッケージの一覧を表示する | read
    updates,upgrades | 新しい版が出ているパッケージの一覧を表示する | read
    obsoletes | ほかのパッケージに置き換わったパッケージの一覧を表示する | read
    recent | 最近加わったパッケージの一覧を表示する | read
    extras | どのリポジトリにもない、入っているパッケージの一覧を表示する | read
    all | 入っているものと、まだ入れていないものの、すべてのパッケージの一覧を表示する | read
  `);
  addActs('dnf repolist, yum repolist', `
    all | 使わない設定のものも含めて、リポジトリの一覧を表示する | read
    enabled | 使う設定のリポジトリの一覧を表示する | read
    disabled | 使わない設定のリポジトリの一覧を表示する | read
  `);
  addActs('dnf clean, yum clean', `
    all | 残してあるパッケージのファイルや一覧を、すべて消す | change
    packages | 残してあるパッケージのファイルを消す | change
    metadata | 残してあるパッケージの一覧を消す（次に使うときに取り直す） | change
    dbcache | パッケージの一覧から作ったデータベースを消す（次に使うときに作り直す） | change
    expire-cache | 残してある一覧に、期限切れの印を付ける（次に使うときに、新しいかを確かめる） | change
  `);
  addActs('dnf group, yum group', `
    list | パッケージの集まりの一覧を表示する | read
    info | パッケージの集まり {2*:名前} に入っているものを表示する | read
    summary | パッケージの集まりの数を表示する | read
    install | パッケージの集まり {2*:名前} を、まとめて入れる | change
    remove | パッケージの集まり {2*:名前} を、まとめて消す | change
    update,upgrade | パッケージの集まり {2*:名前} を、まとめて新しくする | change
  `);
  addActs('dnf module, yum module', `
    list | モジュール {2*:名前} の、選べる版の一覧を表示する | read
    list | モジュール（版を選べるパッケージの集まり）の一覧を表示する | read
    info | モジュール {2*:名前} の詳しい情報を表示する | read
    provides | {2*:名前} を持っているモジュールを探す | read
    enable | モジュール（版を選べるパッケージの集まり）の {2*:名前} を使う設定にする（まだ入れない） | change
    disable | モジュール {2*:名前} を使わない設定にする | change
    reset | モジュール {2*:名前} の、版の選択を取り消す | change
    install | モジュール（版を選べるパッケージの集まり）の {2*:名前} を入れる | change
    remove | モジュール {2*:名前} で入れたパッケージを消す | change
    update,upgrade | モジュール {2*:名前} で入れたパッケージを新しくする | change
    switch-to | モジュールの版を {2*:名前} に切り替える | change
  `);
  addActs('pip config', `
    list | pip の設定の一覧を表示する | read
    debug | pip の設定ファイルの場所と、中の値を表示する | read
    get | pip の設定 {2:名前} の値を表示する | read
    set | pip の設定 {2:名前} を {3:値} にする | change
    unset | pip の設定 {2:名前} を消す | change
    edit | pip の設定ファイルを、エディターで開く | change
  `);
  addActs('pip cache', `
    dir | pip のキャッシュ（取ってきて残しているファイル）の場所を表示する | read
    info | pip のキャッシュ（取ってきて残しているファイル）の数と大きさを表示する | read
    list | pip のキャッシュ（取ってきて残しているファイル）のうち、{2:名前} に合うものの一覧を表示する | read
    list | pip のキャッシュ（取ってきて残しているファイル）の一覧を表示する | read
    remove | pip のキャッシュ（取ってきて残しているファイル）から、{2:名前} に合うものを消す | change
    purge | pip のキャッシュ（取ってきて残しているファイル）をすべて消す | change
  `);
  addActs('pip index', `
    versions | パッケージ {2:名前} の、公開されている版の一覧を表示する | read
  `);
  addActs('npm audit', `
    signatures | 入っているパッケージの電子署名が正しいかを調べる | read
  `);
  addActs('npm dist-tag', `
    ls,list | パッケージ {2:名前} の、版に付いているタグ（latest など）の一覧を表示する | read
    ls,list | 今いるプロジェクトの、版に付いているタグ（latest など）の一覧を表示する | read
    add,set | 公開したパッケージの版 {2:パッケージ@版} に、タグ {3:タグ} を付ける | change
    add,set | 公開したパッケージの版 {2:パッケージ@版} に、タグ latest を付ける | change
    rm,remove | パッケージ {2:名前} から、タグ {3:タグ} を外す | change
  `);
  addActs('npm owner', `
    ls,list | パッケージ {2:名前} を公開できる人の一覧を表示する | read
    ls,list | 今いるプロジェクトのパッケージを公開できる人の一覧を表示する | read
    add | パッケージ {3:名前} を公開できる人に、{2:ユーザー} を加える | change
    add | 今いるプロジェクトのパッケージを公開できる人に、{2:ユーザー} を加える | change
    rm,remove | パッケージ {3:名前} を公開できる人から、{2:ユーザー} を外す | change
    rm,remove | 今いるプロジェクトのパッケージを公開できる人から、{2:ユーザー} を外す | change
  `);
  addActs('npm pkg', `
    get | package.json の {2*:項目} の値を表示する | read
    get | package.json の中身を表示する | read
    set | package.json の値を {2*:項目=値} に変える | change
    delete | package.json から {2*:項目} を消す | change
    fix | package.json の書き方の誤りを、直せるものは直す | change
  `);
  addActs('gem', `
    build | {2:ファイル} の設定から、配るための gem のファイルを作る | change
    push | gem のファイル {2:ファイル} を公開する | change
    env,environment | Ruby とパッケージ（gem）の置き場所などの設定を表示する | read
    cleanup | {2*:名前} の、古い版を消す | change
    cleanup | Ruby のパッケージ（gem）の、古い版を消す | change
    outdated | 新しい版が出ている Ruby のパッケージ（gem）の一覧を表示する | read
    info | 入っている Ruby のパッケージ {2:名前} の情報を表示する | read
    specification | Ruby のパッケージ {2:名前} の設定を表示する | read
    contents | Ruby のパッケージ {2:名前} に入っているファイルの一覧を表示する | read
    dependency | Ruby のパッケージ {2:名前} が必要としているパッケージを表示する | read
    which | Ruby の require で {2:名前} と書いたときに読むファイルの場所を表示する | read
    pristine | {2*:名前} を、入れたときの状態に戻す | change
    sources | Ruby のパッケージを取ってくる場所を表示する | read
    fetch | gem のファイル {2:名前} を、入れずに取ってくる | change
    unpack | gem {2:名前} の中身を、今いるディレクトリに取り出す | change
    yank | 公開した Ruby のパッケージ {2:名前} を取り下げる | change
  `);
  addActs('bundle', `
    add | Gemfile に {2*:名前} を書き足して、入れる | change
    remove | Gemfile から {2*:名前} を外す | change
    init | 今いるディレクトリに Gemfile を作る | change
    outdated | Gemfile に書いたもののうち、新しい版が出ているものの一覧を表示する | read
    config set | Bundler の設定 {3:名前} を {4:値} にする | change
    config get | Bundler の設定 {3:名前} の値を表示する | read
    config unset | Bundler の設定 {3:名前} を消す | change
    config list | Bundler の設定の一覧を表示する | read
    config | Bundler の設定 {2:名前} を {3:値} にする | change
    config | Bundler の設定 {2:名前} の値を表示する | read
    config | Bundler の設定の一覧を表示する | read
    check | Gemfile に書いたパッケージが、すべて入っているかを調べる | read
    lock | 使う版を決めて、Gemfile.lock に書き込む（入れない） | change
    show | パッケージ {2:名前} が入っている場所を表示する | read
    show | Gemfile で使っているパッケージの一覧を表示する | read
    list | Gemfile で使っているパッケージの一覧を表示する | read
    info | パッケージ {2:名前} の情報を表示する | read
    open | パッケージ {2:名前} のソースコードを、エディターで開く | change
    clean | 使っていない版のパッケージを消す | change
    gem | {2:名前} という、新しい gem のひな形を作る | change
    platform | Gemfile で決めた Ruby の版などを表示する | read
    doctor | 入っているパッケージに問題がないかを調べる | read
    pristine | 入れたパッケージを、入れたときの状態に戻す | change
  `);
  addActs('composer', `
    validate | composer.json に誤りがないかを調べる | read
    create-project | {2:パッケージ} をひな形にして、{3:場所} に新しいプロジェクトを作る | change
    create-project | {2:パッケージ} をひな形にして、新しいプロジェクトを作る | change
    outdated | 新しい版が出ている PHP のパッケージの一覧を表示する | read
    run-script,run | composer.json に書いたスクリプト {2:名前} を動かす | maybe:スクリプトの内容による
    global require | PHP のパッケージ {3*:パッケージ} を、どのプロジェクトからも使えるように入れる | change
    global update | どのプロジェクトからも使えるように入れた、PHP のパッケージを新しくする | change
    global show | どのプロジェクトからも使えるように入れた、PHP のパッケージの一覧を表示する | read
    init | 質問に答えながら、composer.json を作る | change
    search | PHP のパッケージを {2*:言葉} で探す | read
    why,depends | パッケージ {2:名前} を、何が使っているかを表示する | read
    why-not,prohibits | パッケージ {2:名前} の版 {3:版} を入れられない理由を表示する | read
    audit | 入っている PHP のパッケージに、既知の脆弱性がないかを調べる | read
    diagnose | composer がうまく動く状態かを調べる | read
    self-update,selfupdate | composer そのものを新しくする | change
    clear-cache,clearcache,cc | composer が取ってきて残しているファイルを消す | change
    exec | PHP のパッケージに入っているコマンド {2:コマンド} を動かす | maybe:動かすコマンドによる
    licenses | 使っているパッケージのライセンスの一覧を表示する | read
    check-platform-reqs | PHP の版や拡張機能が、パッケージの求めるものに合うかを調べる | read
    config | composer の設定 {2:名前} を {3:値} にする | change
    config | composer の設定 {2:名前} の値を表示する | read
  `);
  addActs('pyenv', `
    init | シェルで pyenv を使えるようにするための、設定の文を出力する | read
    virtualenv | Python の {2:版} をもとに、仮想環境（パッケージを分けて入れる場所）{3:名前} を作る | change
    virtualenv | 仮想環境（パッケージを分けて入れる場所）{2:名前} を作る | change
    virtualenvs | 仮想環境（パッケージを分けて入れる場所）の一覧を表示する | read
    activate | 仮想環境 {2:名前} を使い始める | shell
    deactivate | 仮想環境を使うのをやめる | shell
    whence | コマンド {2:名前} が入っている版の一覧を表示する | read
    root | pyenv が入っている場所を表示する | read
    prefix | 版 {2:版} が入っている場所を表示する | read
    prefix | 今使っている版が入っている場所を表示する | read
    update | pyenv と、入れられる版の一覧を新しくする | change
  `);
  addActs('nvm', `
    which | {2:版} の node が入っている場所を表示する | read
    exec | Node.js の {2:版} を使って、{3~:コマンド} を動かす | maybe:動かすコマンドによる
    run | Node.js の {2:版} で、{3~:ファイル} を動かす | maybe:動かすコマンドによる
    deactivate | このシェルで nvm を使うのをやめる | shell
    unload | このシェルから nvm の機能を外す | shell
    unalias | 版に付けた名前 {2:名前} を消す | change
    cache clear | nvm が取ってきて残しているファイルを消す | change
    cache dir | nvm が取ってきたファイルを残している場所を表示する | read
    version | {2:版} が、入っているどの版のことかを表示する | read
    reinstall-packages | {2:版} に入れていたパッケージを、今の版にも入れる | change
  `);

  // ---------- ディスク ----------

  addActs('cryptsetup', `
    luksFormat | {2:デバイス} を暗号化して使えるように準備する（中のデータは消える） | change
    luksOpen | 暗号化した {2:デバイス} を、パスワードなどで開いて、/dev/mapper の {3:名前} として使えるようにする | change
    open | 暗号化した {2:デバイス} を、パスワードなどで開いて、/dev/mapper の {3:名前} として使えるようにする | change
    luksClose,close | 開いていた暗号化ディスク {2:名前} を閉じる | change
    status | 暗号化ディスク {2:名前} の状態を表示する | read
    luksDump | {2:デバイス} の、暗号化の設定と鍵の置き場所の一覧を表示する | read
    luksAddKey | {2:デバイス} を開くパスワードか鍵を、もう 1 つ加える | change
    luksRemoveKey | {2:デバイス} を開くパスワードか鍵を、1 つ消す | change
    luksChangeKey | {2:デバイス} を開くパスワードか鍵を、別のものに替える | change
    luksKillSlot | {2:デバイス} の、{3:番号} 番に入れた鍵を消す | change
    luksUUID | {2:デバイス} の UUID を表示する | read
    isLuks | {2:デバイス} が、LUKS という形で暗号化してあるかを調べる | read
    luksHeaderBackup | {2:デバイス} の、暗号化の設定の部分（ヘッダー）をファイルに保存する | change
    luksHeaderRestore | {2:デバイス} の、暗号化の設定の部分（ヘッダー）をファイルから戻す | change
    luksSuspend | 暗号化ディスク {2:名前} の読み書きを止めて、鍵をメモリから消す | change
    luksResume | 止めていた暗号化ディスク {2:名前} を、また使えるようにする | change
    erase,luksErase | {2:デバイス} の鍵をすべて消す（中のデータは、二度と読めなくなる） | change
    reencrypt | {2:デバイス} を、新しい鍵で暗号化し直す | change
    resize | 開いている暗号化ディスク {2:名前} の大きさを、元のディスクに合わせて変える | change
    benchmark | このマシンでの、暗号化の速さを測る | read
  `);
  addActs('ar', `
    d | 書庫 {2:書庫} から {3*:ファイル} を消す | change
    p | 書庫 {2:書庫} の中の {3*:ファイル} の中身を表示する | read
    p | 書庫 {2:書庫} の中身を表示する | read
    s | 書庫 {2:書庫} の、関数などの一覧（索引）を作り直す | change
  `);
  addActs('rclone', `
    size | {2:場所} の、ファイルの数と大きさの合計を表示する | read
    mkdir | {2:場所} を作る | change
    rmdir | 空の {2:場所} を消す | change
    rmdirs | {2:場所} の中の、空のディレクトリを消す | change
    copyto | {2:元} を、{3:先} の名前でコピーする | change
    moveto | {2:元} を、{3:先} の名前で移す | change
    copyurl | {2:URL} の中身を {3:先} に置く | change
    lsf | {2:場所} の中のものの名前だけを表示する | read
    lsjson | {2:場所} の中のものの一覧を、JSON で表示する | read
    tree | {2:場所} の中を、木の形で表示する | read
    ncdu | {2:場所} の中で容量を使っている所を、画面で調べる | read
    listremotes | 設定してある接続先の一覧を表示する | read
    dedupe | {2:場所} の中の、同じ名前のファイルを整理する | change
    serve | {3:場所} の中身を、{2:方式} で見られるようにする | change
    cat | {2:場所} の中身を表示する | read
    about | {2:場所} の、使える容量と使っている容量を表示する | read
    bisync | {2:1 つ目} と {3:2 つ目} の変更を、両方に反映してそろえる | change
    deletefile | {2:ファイル} を消す | change
    link | {2:場所} を、ほかの人が見られるリンクを作る | change
    md5sum | {2:場所} の中のファイルの、MD5 の値を表示する | read
    sha1sum | {2:場所} の中のファイルの、SHA-1 の値を表示する | read
    touch | {2:ファイル} を空で作る。もうあれば、日時を今にする | change
    cleanup | {2:場所} のごみ箱などを空にする | change
    version | rclone の版を表示する | read
    selfupdate | rclone そのものを新しくする | change
  `);
  addActs('restic', `
    mount | バックアップの中身を {2:場所} にマウントして、ファイルとして見られるようにする | change
    stats | バックアップの大きさを表示する | read
    unlock | 途中で止まったときなどに残ったロックを外す | change
    diff | バックアップ {2:1 つ目} と {3:2 つ目} の違いを表示する | read
    find | すべてのバックアップから、{2*:名前} に合うファイルを探す | read
    dump | バックアップ {2:番号} の中の {3:ファイル} の中身を出力する | read
    copy | バックアップを、別の置き場所へコピーする | change
    key list | 置き場所を開けるパスワードの一覧を表示する（パスワードそのものは出ない） | read
    key add | 置き場所を開けるパスワードを、もう 1 つ加える | change
    key remove | 置き場所を開けるパスワード {3:番号} を消す | change
    key passwd | 置き場所のパスワードを変える | change
    tag | バックアップに付けた印（タグ）を変える | change
    rewrite | バックアップから、いらないファイルを除いて作り直す | change
    migrate | 置き場所を、新しい形に直す | change
    self-update | restic そのものを新しくする | change
    version | restic の版を表示する | read
  `);

  // ---------- ネットワークと時刻 ----------

  addActs('nmcli general', `
    status | ネットワーク全体の状態を表示する | read
    hostname | このマシンの名前を {2:名前} に変える | change
    hostname | このマシンの名前を表示する | read
    permissions | 自分が、ネットワークのどの操作をしてよいかを表示する | read
    logging level | NetworkManager のログの細かさを {3:細かさ} にする | change
    logging domains | NetworkManager が、どの種類（{3:種類}）のログを残すかを変える | change
    logging | NetworkManager が、どのくらい詳しくログを残すかを表示する | read
  `);
  addActs('nmcli radio', `
    wifi on | 無線 LAN を使うようにする | change
    wifi off | 無線 LAN を使わないようにする | change
    wifi | 無線 LAN を使う設定かを表示する | read
    wwan | 携帯電話の回線を {2:on か off} にする（on で使う、off で切る） | change
    wwan | 携帯電話の回線を使う設定かを表示する | read
    all | 無線をすべて {2:on か off} にする（on で使う、off で切る） | change
    all | すべての無線について、使う設定かを表示する | read
  `);
  addActs('nmcli device wifi', `
    rescan | 近くの無線の接続先を、もう一度探す | change
    show-password | 今つないでいる無線の、名前とパスワードを表示する | read
  `);
  addActs('getent', `
    ahosts,ahostsv4,ahostsv6 | {2*:名前} の IP アドレスを、つなぐときに試す順に表示する | read
    initgroups | ユーザー {2:名前} が入っているグループの番号を表示する | read
    gshadow | グループのパスワードの情報を、{2*:名前} について表示する | read
    netgroup | ネットグループ {2:名前} の中身を表示する | read
    ethers | {2*:名前} の MAC アドレスを表示する | read
  `);
  addActs('nft', `
    flush ruleset | パケットを通すか止めるかのルールを、すべて消す | change
    flush table | テーブル（ルールの入れ物）{3~:名前} の中のルールを、すべて消す | change
    flush chain | チェーン（ルールの並び）{3~:名前} の中のルールを、すべて消す | change
    flush set | 集まり（IP アドレスなどをまとめたもの）{3~:名前} の中身を、すべて消す | change
    add table | テーブル（ルールの入れ物）{3~:名前} を加える | change
    add chain | チェーン（ルールの並び）{3~:名前} を加える | change
    add rule | ルール {3~:ルール} を、いちばん後ろに加える | change
    add set | 集まり（IP アドレスなどをまとめたもの）{3~:名前} を加える | change
    add element | 集まり（IP アドレスなどをまとめたもの）に、{3~:中身} を加える | change
    insert rule | ルール {3~:ルール} を、いちばん前に加える | change
    replace rule | 番号で指定したルールを、{3~:ルール} に置き換える | change
    create table | テーブル（ルールの入れ物）{3~:名前} を作る（もうあれば、エラーにする） | change
    create chain | チェーン（ルールの並び）{3~:名前} を作る（もうあれば、エラーにする） | change
    delete table | テーブル（ルールの入れ物）{3~:名前} を、中のルールごと消す | change
    delete chain | 空のチェーン（ルールの並び）{3~:名前} を消す | change
    delete rule | ルール {3~:番号} を消す | change
    delete set | 集まり（IP アドレスなどをまとめたもの）{3~:名前} を消す | change
    delete element | 集まり（IP アドレスなどをまとめたもの）から、{3~:中身} を消す | change
    reset | 通ったパケットの数などを表示して、0 に戻す | change
    monitor | ルールの変更などを表示し続ける | read
    describe | 条件の書き方 {2*:名前} の意味を表示する | read
  `);
  addActs('chronyc', `
    add server | 時刻を合わせる相手に、サーバー {3:名前} を加える（chronyd を動かし直すと消える） | change
    add pool | 時刻を合わせる相手に、サーバーの集まり {3:名前} を加える（chronyd を動かし直すと消える） | change
    add peer | おたがいに時刻を合わせる相手に、{3:名前} を加える（chronyd を動かし直すと消える） | change
    delete | 時刻を合わせる相手から、{2:名前} を外す | change
    selectdata | 時刻を合わせる相手を、どう選んだかの情報を表示する | read
    rtcdata | マシンの中の時計（ハードウェアの時計）との、ずれの情報を表示する | read
    refresh | 相手の名前を調べ直して、IP アドレスを新しくする | change
    reload sources | 時刻を合わせる相手を書いたファイルを、読み直す | change
    dump | 測った結果を、ファイルに書き出す | change
    shutdown | chronyd を終わらせる | change
    settime | 時計を {2~:時刻} に合わせる | change
    allow | {2:相手} から時刻を聞かれたときに、答えるようにする | change
    allow | どこから時刻を聞かれても、答えるようにする | change
    deny | {2:相手} から時刻を聞かれても、答えないようにする | change
    deny | どこから時刻を聞かれても、答えないようにする | change
  `);
  addActs('rndc', `
    retransfer | ゾーン {2:ゾーン} を、元のサーバーからもう一度すべて受け取る | change
    refresh | ゾーン {2:ゾーン} が新しくなっていないかを、元のサーバーに今すぐ確かめる | change
    notify | ゾーン {2:ゾーン} が変わったことを、写しを持つサーバーに知らせ直す | change
    flushname | 覚えている結果のうち、{2:名前} のものだけを忘れる | change
    flushtree | 覚えている結果のうち、{2:名前} とその下の名前のものを忘れる | change
    zonestatus | ゾーン {2:ゾーン} の状態を表示する | read
    addzone | ゾーン {2:ゾーン} を、設定ファイルを書き換えずに加える | change
    delzone | ゾーン {2:ゾーン} を外す | change
    sign | ゾーン {2:ゾーン} に、電子署名を付け直す | change
    sync | 自動で書き換わった内容を、ゾーンのファイルに書き出す | change
    trace | 調べるための記録を、1 段詳しくする | change
    notrace | 調べるための記録をやめる | change
    recursing | 今調べている途中の名前を、ファイルに書き出す | change
  `);
  addActs('wg', `
    showconf | {2:名前} の今の設定を、設定ファイルの形で表示する | read
    setconf | {2:名前} の設定を、{3:ファイル} の内容に置き換える | change
    addconf | {2:名前} に、{3:ファイル} の設定を加える | change
    syncconf | {2:名前} の設定を、今の接続を切らずに {3:ファイル} に合わせる | change
  `);
  addActs('fail2ban-client', `
    get | ルール {2:名前} の設定 {3:項目} の値を表示する | read
    banned | 締め出している相手の一覧を表示する | read
    version | fail2ban の版を表示する | read
    add | ルール {2:名前} を加える | change
    echo | 渡した文を、そのまま表示する | read
  `);

  // ---------- 仮想マシン ----------

  addActs('virsh', `
    net-start | 仮想ネットワーク {2:名前} を動かす | change
    net-destroy | 仮想ネットワーク {2:名前} を止める | change
    net-autostart | 仮想ネットワーク {2:名前} を、自動で動かすようにする | change
    net-info | 仮想ネットワーク {2:名前} の情報を表示する | read
    net-dumpxml | 仮想ネットワーク {2:名前} の設定を表示する | read
    net-edit | 仮想ネットワーク {2:名前} の設定を、エディターで開いて変える | change
    net-define | {2:ファイル} から、仮想ネットワークを登録する | change
    net-undefine | 仮想ネットワーク {2:名前} の登録を消す | change
    net-dhcp-leases | 仮想ネットワーク {2:名前} で、割り当てた IP アドレスの一覧を表示する | read
    snapshot-create-as | 仮想マシン {2:名前} の今の状態を、{3:名前} という名前で保存する | change
    snapshot-create-as,snapshot-create | 仮想マシン {2:名前} の今の状態を保存する | change
    snapshot-revert | 仮想マシン {2:名前} を、保存した状態 {3:名前} に戻す | change
    snapshot-delete | 仮想マシン {2:名前} の、保存した状態 {3:名前} を消す | change
    snapshot-info | 仮想マシン {2:名前} の、保存した状態の情報を表示する | read
    setmem | 仮想マシン {2:名前} のメモリを {3:大きさ} にする（単位を書かなければ KiB） | change
    setmaxmem | 仮想マシン {2:名前} のメモリの上限を {3:大きさ} にする（単位を書かなければ KiB） | change
    setvcpus | 仮想マシン {2:名前} の CPU の数を {3:数} にする | change
    vcpuinfo | 仮想マシン {2:名前} の CPU の情報を表示する | read
    vncdisplay | 仮想マシン {2:名前} の画面に、VNC でつなぐための番号を表示する | read
    domdisplay | 仮想マシン {2:名前} の画面につなぐための URL を表示する | read
    domstats | 仮想マシンの、CPU やメモリなどの統計を表示する | read
    domblkinfo | 仮想マシン {2:名前} のディスク {3:ディスク} の大きさを表示する | read
    dommemstat | 仮想マシン {2:名前} のメモリの使い方を表示する | read
    domrename | 仮想マシン {2:名前} の名前を、{3:新しい名前} に変える | change
    vol-list | ディスクを置く場所 {2:名前} にある、ディスクの一覧を表示する | read
    vol-create-as | ディスクを置く場所 {2:名前} に、大きさ {4:大きさ} のディスク {3:名前} を作る | change
    vol-delete | ディスクを置く場所 {3:置く場所の名前} から、ディスク {2:名前} を消す | change
    vol-delete | ディスク {2:名前} を消す | change
    vol-info | ディスクを置く場所 {3:置く場所の名前} にある、ディスク {2:名前} の情報を表示する | read
    vol-info | ディスク {2:名前} の情報を表示する | read
    pool-info | ディスクを置く場所 {2:名前} の情報を表示する | read
    pool-start | ディスクを置く場所 {2:名前} を使えるようにする | change
    pool-destroy | ディスクを置く場所 {2:名前} を使わないようにする（中のデータは残る） | change
    pool-refresh | ディスクを置く場所 {2:名前} の中身を調べ直す | change
    pool-autostart | ディスクを置く場所 {2:名前} を、自動で使えるようにする | change
    migrate | 仮想マシン {2:名前} を、別のマシン {3:相手} に移す | change
    attach-disk | 仮想マシン {2:名前} に、ディスク {3:ファイル} を {4:仮想マシンの中での名前} としてつなぐ | change
    detach-disk | 仮想マシン {2:名前} から、ディスク {3:名前} を外す | change
    attach-interface | 仮想マシン {2:名前} に、ネットワークの部品を加える（種類は {3:種類}、つなぐ先は {4:つなぐ先}） | change
    attach-interface | 仮想マシン {2:名前} に、ネットワークの部品を加える | change
    detach-interface | 仮想マシン {2:名前} から、種類が {3:種類} のネットワークの部品を外す | change
    detach-interface | 仮想マシン {2:名前} から、ネットワークの部品を外す | change
    attach-device | 仮想マシン {2:名前} に、{3:ファイル} に書いた部品を加える | change
    detach-device | 仮想マシン {2:名前} から、{3:ファイル} に書いた部品を外す | change
    managedsave | 仮想マシン {2:名前} の状態をファイルに保存して止める（次に起動すると、続きから動く） | change
    save | 仮想マシン {2:名前} の状態を {3:ファイル} に保存して止める | change
    restore | {2:ファイル} に保存した状態から、仮想マシンを動かす | change
    reset | 仮想マシン {2:名前} を、リセットボタンを押したように、すぐに起動し直す | change
    capabilities | 動かしている側のマシンで使える機能を表示する | read
    version | libvirt などの版を表示する | read
    uri | どの仮想マシンの管理につないでいるかを表示する | read
    hostname | 動かしている側のマシンの名前を表示する | read
    top | 仮想マシンの CPU の使い方を、表示し続ける | read
    screenshot | 仮想マシン {2:名前} の画面を、画像のファイルに保存する | change
    qemu-agent-command | 仮想マシン {2:名前} の中で動く補助のプログラムに、命令 {3:命令} を送る | maybe:渡した命令による
    blockcommit | 仮想マシン {2:名前} のディスクの差分を、元のディスクに書き戻す | change
  `);
  addActs('vagrant', `
    box list | 手元にある、仮想マシンのもと（box）の一覧を表示する | read
    box add | 仮想マシンのもと（box）{3:名前} を取ってくる | change
    box remove | 仮想マシンのもと（box）{3:名前} を消す | change
    box update | 仮想マシンのもと（box）を新しくする | change
    box outdated | 仮想マシンのもと（box）に、新しい版があるかを調べる | read
    box prune | 仮想マシンのもと（box）の、古い版を消す | change
    snapshot save | 仮想マシンの今の状態を、{3:名前} という名前で保存する | change
    snapshot restore | 仮想マシンを、保存した状態 {3:名前} に戻す | change
    snapshot list | 仮想マシンの、保存した状態の一覧を表示する | read
    snapshot delete | 仮想マシンの、保存した状態 {3:名前} を消す | change
    snapshot push | 仮想マシンの今の状態を、名前を付けずに保存する | change
    snapshot pop | 仮想マシンを、最後に push で保存した状態に戻す | change
    global-status | このマシンにある、すべての Vagrant の仮想マシンの状態を表示する | read
    plugin install | Vagrant のプラグイン {3:名前} を入れる | change
    plugin list | Vagrant のプラグインの一覧を表示する | read
    plugin uninstall | Vagrant のプラグイン {3:名前} を消す | change
    plugin update | Vagrant のプラグインを新しくする | change
    ssh-config | 仮想マシンに ssh でつなぐための設定を表示する | read
    validate | Vagrantfile に誤りがないかを調べる | read
    port | 仮想マシンと手元のマシンで、つないであるポートの一覧を表示する | read
    package | 仮想マシンから、box（仮想マシンのもと）のファイルを作る | change
    rsync | 手元のファイルを、仮想マシンへもう一度コピーする | change
    rsync-auto | 手元のファイルが変わるたびに、仮想マシンへコピーし続ける | change
    upload | 手元の {2:ファイル} を、仮想マシンの中へコピーする | change
    version | Vagrant の版を表示する | read
  `);

  // ---------- コンテナと Kubernetes ----------

  addActs('minikube', `
    service list | 手元の Kubernetes のサービスと、つなぐための URL の一覧を表示する | read
    service | サービス {2:名前} を、ブラウザで開く | change
    addons list | 足せる機能の一覧と、使っているかどうかを表示する | read
    addons enable | 足せる機能 {3:名前} を使うようにする | change
    addons disable | 足せる機能 {3:名前} を使わないようにする | change
    ssh | Kubernetes を動かしているマシン（ノード）の中に入る | maybe:つないだ先でする操作による
    image load | 手元のイメージ {3*:イメージ} を、手元の Kubernetes に入れる | change
    image ls | 手元の Kubernetes に入っているイメージの一覧を表示する | read
    image build | 手元の Kubernetes の中で、イメージを作る | change
    image rm | 手元の Kubernetes から、イメージ {3*:イメージ} を消す | change
    kubectl | 手元の Kubernetes に合う版の kubectl で、{2~:kubectl の引数} を動かす | maybe:渡した引数による
    logs | 手元の Kubernetes のログを表示する | read
    pause | 手元の Kubernetes を一時的に止める | change
    unpause | 一時的に止めた、手元の Kubernetes を再開する | change
    profile list | 手元の Kubernetes の一覧を表示する | read
    profile | 使う Kubernetes を {2:名前} に切り替える | change
    profile | 今使っている Kubernetes の名前を表示する | read
    node list | 手元の Kubernetes のマシン（ノード）の一覧を表示する | read
    node add | 手元の Kubernetes に、マシン（ノード）を加える | change
    node delete | 手元の Kubernetes から、マシン（ノード）{3:名前} を外す | change
    mount | 手元のディレクトリを、Kubernetes のマシンの中から見えるようにする（{2:手元:中}） | change
    docker-env | 手元の docker コマンドの操作先を、minikube の中の Docker にするための設定を出力する | read
    config set | minikube の設定 {3:名前} を {4:値} にする | change
    config get | minikube の設定 {3:名前} の値を表示する | read
    config view | minikube の設定の一覧を表示する | read
    config unset | minikube の設定 {3:名前} を消す | change
    update-context | kubectl の接続先を、今の minikube の IP アドレスに直す | change
    update-check | minikube の、今の版と新しい版を表示する | read
    version | minikube の版を表示する | read
  `);
  addActs('kind', `
    export logs | 試すための Kubernetes のログを、{3:場所} に書き出す | change
    export logs | 試すための Kubernetes のログを、ファイルに書き出す | change
    export kubeconfig | 試すための Kubernetes への接続先を、kubectl の設定に加える | change
    get nodes | 試すための Kubernetes のマシン（ノード）の一覧を表示する | read
    get kubeconfig | 試すための Kubernetes への接続の設定を表示する | read
    load image-archive | イメージのファイル {3:ファイル} を、試すための Kubernetes に入れる | change
    build node-image | 試すための Kubernetes のマシンになるイメージを作る | change
    version | kind の版を表示する | read
  `);
  addActs('skopeo', `
    sync | {2:元} のイメージを、まとめて {3:先} にそろえる | change
    login | コンテナのイメージの置き場所 {2:サーバー} にログインする | change
    logout | コンテナのイメージの置き場所 {2:サーバー} からログアウトする | change
    manifest-digest | マニフェスト（イメージの構成を書いたもの）{2:ファイル} のダイジェストを計算して表示する | read
  `);
  addActs('etcdctl', `
    member list | etcd を組んでいるサーバーの一覧を表示する | read
    member add | etcd の仲間に、サーバー {3:名前} を加える | change
    member remove | etcd の仲間から、サーバー {3:番号} を外す | change
    endpoint health | etcd のサーバーが動いているかを調べる | read
    endpoint status | etcd のサーバーの、版やデータの大きさなどを表示する | read
    endpoint hashkv | etcd のサーバーどうしで、中身が同じかを確かめるための値を表示する | read
    snapshot save | etcd の中身を、{3:ファイル} に保存する | change
    snapshot restore | {3:ファイル} に保存した中身から、etcd のデータを作る | change
    snapshot status | {3:ファイル} に保存した中身の、大きさや件数を表示する | read
    user list | etcd のユーザーの一覧を表示する | read
    user add | etcd のユーザー {3:名前} を加える | change
    user delete | etcd のユーザー {3:名前} を消す | change
    user passwd | etcd のユーザー {3:名前} のパスワードを変える | change
    user grant-role | etcd のユーザー {3:名前} に、役割 {4:役割} を付ける | change
    role list | etcd の役割の一覧を表示する | read
    role add | etcd の役割 {3:名前} を加える | change
    role grant-permission | etcd の役割 {3:名前} に、権限を付ける | change
    auth enable | etcd で、ユーザーの認証をするようにする | change
    auth disable | etcd で、ユーザーの認証をしないようにする | change
    auth status | etcd で、ユーザーの認証をしているかを表示する | read
    defrag | etcd のデータのすき間を詰めて、ファイルを小さくする（その間、応答が止まる） | change
    alarm list | etcd の警告の一覧を表示する | read
    alarm disarm | etcd の警告をすべて消す | change
    compact,compaction | {2:番号} より前の、古い履歴を消す | change
    move-leader | etcd のまとめ役（リーダー）を、サーバー {2:番号} に移す | change
    lease list | 期限の一覧を表示する | read
    lease grant | {3:秒数} 秒の期限を作る（この期限を付けたキーは、時間がたつと消える） | change
    lease revoke | 期限 {3:番号} を取り消す（この期限を付けたキーも消える） | change
    lock | {2:名前} のロックを取る（取れるまで待つ） | change
    check perf | etcd の速さを測る（試しにデータを書き込む） | change
    version | etcdctl の版を表示する | read
  `);
  addActs('vault', `
    operator unseal | HashiCorp Vault を使えるように、鍵のかけらを 1 つ入れる（決まった数がそろうと開く） | change
    operator init | HashiCorp Vault を、初めて使う準備をする（鍵と、最初のトークンが表示される） | change
    operator seal,seal | HashiCorp Vault を閉じて、開くまで何も読めないようにする | change
    operator raft list-peers | HashiCorp Vault を組んでいるサーバーの一覧を表示する | read
    operator raft snapshot save | HashiCorp Vault の中身を {5:ファイル} に保存する | change
    operator step-down | HashiCorp Vault の主なサーバーを、ほかのサーバーに代わらせる | change
    token lookup | HashiCorp Vault のトークン（ログインしている印）の情報を表示する | read
    token create | HashiCorp Vault のトークン（ログインしている印）を新しく作る | change
    token revoke | HashiCorp Vault のトークン（ログインしている印）を使えなくする | change
    token renew | HashiCorp Vault のトークン（ログインしている印）の期限を延ばす | change
    policy list | HashiCorp Vault の、権限の決まり（ポリシー）の一覧を表示する | read
    policy read | HashiCorp Vault の、権限の決まり（ポリシー）{3:名前} の中身を表示する | read
    policy write | HashiCorp Vault に、権限の決まり（ポリシー）{3:名前} を {4:ファイル} の内容で登録する | change
    policy delete | HashiCorp Vault の、権限の決まり（ポリシー）{3:名前} を消す | change
    server | HashiCorp Vault のサーバーを動かす | change
    agent | HashiCorp Vault へのログインなどを代わりにするプログラムを動かす | change
    secrets list | HashiCorp Vault の、値の入れ物の一覧を表示する | read
    secrets enable | HashiCorp Vault に、値の入れ物を {3:種類} の種類で加える | change
    secrets disable | HashiCorp Vault の、値の入れ物 {3:場所} を中の値ごと消す | change
    auth list | HashiCorp Vault の、ログインのしかたの一覧を表示する | read
    auth enable | HashiCorp Vault に、ログインのしかた {3:種類} を加える | change
    auth disable | HashiCorp Vault から、ログインのしかた {3:場所} を外す | change
    lease revoke | HashiCorp Vault が貸し出した値 {3:番号} を、使えなくする | change
    lease renew | HashiCorp Vault が貸し出した値 {3:番号} の期限を延ばす | change
    lease lookup | HashiCorp Vault が貸し出した値 {3:番号} の、期限などを表示する | read
    token capabilities | HashiCorp Vault のトークン {3:トークン} で、{4:場所} に対してできることを表示する | read
    token capabilities | 今のトークンで、HashiCorp Vault の {3:場所} に対してできることを表示する | read
    policy fmt | 権限の決まり（ポリシー）のファイル {3:ファイル} の書き方をそろえて、書き直す | change
    secrets move | HashiCorp Vault の、値の入れ物 {3:場所} を {4:場所} に移す | change
    secrets tune | HashiCorp Vault の、値の入れ物 {3:場所} の設定（期限など）を変える | change
    auth move | HashiCorp Vault の、ログインのしかた {3:場所} を {4:場所} に移す | change
    auth tune | HashiCorp Vault の、ログインのしかた {3:場所} の設定（期限など）を変える | change
    auth help | HashiCorp Vault の、ログインのしかた {3:種類} の使い方を表示する | read
    operator raft join | このサーバーを、{4:相手} が率いている HashiCorp Vault の集まりに加える | change
    operator raft join | このサーバーを、HashiCorp Vault の集まりに加える | change
    operator raft remove-peer | HashiCorp Vault を組んでいるサーバーから、{4:番号} を外す | change
    operator raft snapshot restore | HashiCorp Vault の中身を、{5:ファイル} に保存したものに戻す（今の中身は置き換わる） | change
    operator raft snapshot inspect | 保存してある HashiCorp Vault の中身 {5:ファイル} の、大きさや版を表示する | read
    operator raft autopilot state | HashiCorp Vault を組んでいるサーバーの、調子を表示する | read
    operator raft autopilot get-config | HashiCorp Vault の、調子の悪いサーバーを自動で外す設定を表示する | read
    operator raft autopilot set-config | HashiCorp Vault の、調子の悪いサーバーを自動で外す設定を変える | change
    operator rekey | HashiCorp Vault を開くための、鍵のかけらを作り直す | change
    operator rotate | HashiCorp Vault が保存するデータの暗号化に使う鍵を、新しいものに替える（前の鍵で保存したものも、そのまま読める） | change
    operator generate-root | HashiCorp Vault の、何でもできるトークン（root）を新しく作る | change
    operator key-status | HashiCorp Vault が今使っている、暗号化の鍵の番号と作った日時を表示する | read
    operator diagnose | HashiCorp Vault のサーバーが起動できない原因を調べる | read
    operator migrate | HashiCorp Vault のデータを、設定のファイルに書いた別の保存先にコピーする（サーバーを止めて行う） | change
    operator members | HashiCorp Vault を組んでいるサーバーの一覧を、状態と一緒に表示する | read
    operator usage | HashiCorp Vault を使っている相手の数を、期間ごとに表示する | read
    audit list | HashiCorp Vault の、操作の記録先の一覧を表示する | read
    audit disable | HashiCorp Vault の操作を、{3:場所} に記録するのをやめる | change
    audit enable | HashiCorp Vault の操作を、{3:種類} に記録するようにする | change
    version | HashiCorp Vault の版を表示する | read
  `);

  // ---------- 開発 ----------

  addActs('git reflog', `
    show | {2:対象} の位置が変わった記録を表示する（消したコミットを探すときに使う） | read
    show | ブランチの位置が変わった記録を表示する（消したコミットを探すときに使う） | read
    list | 位置が変わった記録のあるブランチなどの一覧を表示する | read
    exists | {2:対象} に、位置が変わった記録があるかを調べる | read
    expire | ブランチの位置が変わった記録のうち、古いものを消す | change
    delete | ブランチの位置が変わった記録から、{2*:対象} を消す | change
  `);
  addActs('git lfs', `
    migrate import | 履歴にある大きなファイルを、Git LFS で管理する形に作り直す（履歴が書き換わる） | change
    migrate export | Git LFS で管理しているファイルを、普通の git で管理する形に作り直す（履歴が書き換わる） | change
    migrate info | 履歴の中で、大きなファイルがどのくらいあるかを種類ごとに表示する | read
    checkout | 取ってきてある Git LFS のファイルを、作業中のファイルに置く | change
    env | Git LFS の設定を表示する | read
    lock | {2:ファイル} を、ほかの人が変えられないようにロックする | change
    unlock | {2:ファイル} のロックを外す | change
    locks | ロックしてあるファイルの一覧を表示する | read
    fsck | Git LFS のファイルが壊れていないかを調べる | change
    uninstall | Git LFS を使わない設定に戻す | change
    version | Git LFS の版を表示する | read
  `);
  addActs('go work', `
    init | {2*:場所} をまとめて扱う設定ファイル（go.work）を作る | change
    init | いくつものモジュールをまとめて扱う設定ファイル（go.work）を作る | change
    use | まとめて扱う設定（go.work）に、{2*:場所} のモジュールを加える | change
    sync | まとめて扱う設定（go.work）に合わせて、それぞれのモジュールが使う版をそろえる | change
    edit | まとめて扱う設定（go.work）を書き換える | change
    vendor | まとめて扱うモジュールが使うパッケージを、vendor ディレクトリにコピーする | change
  `);
  addActs('go tool', `
    pprof | 記録 {2*:ファイル} から、CPU やメモリを使っている所を調べる | read
    pprof | プログラムの記録から、CPU やメモリを使っている所を調べる | read
    cover | テストで通った所の記録を、見やすい形にする | read
    trace | 実行の記録 {2:ファイル} を、ブラウザで見る | read
    nm | {2*:ファイル} に入っている、関数などの名前の一覧を表示する | read
    objdump | {2*:ファイル} の中身を、アセンブリ言語（機械語に近い言語）で表示する | read
    compile | Go のソースコード {2*:ファイル} をコンパイルする（go build の中で使うもの） | change
    vet | {2*:パッケージ} に、間違いのもとになる書き方がないかを調べる | read
    dist list | Go のプログラムを作れる、OS と CPU の組の一覧を表示する | read
  `);
  addActs('ansible-vault', `
    encrypt_string | {2:文} を暗号化して、設定のファイルに貼り付けられる形で表示する | read
    encrypt_string | 文を暗号化して、設定のファイルに貼り付けられる形で表示する | read
  `);
  addActs('ansible-galaxy', `
    install,role install | Ansible の役割（作業をまとめた部品）{*:名前} を入れる | change
    install,role install | Ansible の役割（作業をまとめた部品）などを入れる | change
    collection install | Ansible のコレクション（部品をまとめたもの）{*:名前} を入れる | change
    collection install | Ansible のコレクション（部品をまとめたもの）を入れる | change
    init,role init | Ansible の役割（作業をまとめた部品）{*:名前} のひな形を作る | change
    collection init | Ansible のコレクション（部品をまとめたもの）{*:名前} のひな形を作る | change
    collection build | Ansible のコレクションを、配るためのファイルにまとめる | change
    collection publish | Ansible のコレクションのファイル {*:ファイル} を公開する | change
    list,role list | 入っている Ansible の役割（作業をまとめた部品）の一覧を表示する | read
    collection list | 入っている Ansible のコレクション（部品をまとめたもの）の一覧を表示する | read
    collection verify | 入っている Ansible のコレクション {*:名前} が、公開されているものと同じかを確かめる | read
    remove,role remove | Ansible の役割（作業をまとめた部品）{*:名前} を消す | change
    search,role search | 公開されている Ansible の役割（作業をまとめた部品）を、{*:言葉} で探す | read
    info,role info | Ansible の役割（作業をまとめた部品）{*:名前} の情報を表示する | read
  `);
  addActs('pm2', `
    describe,show,info | {2:名前} の詳しい情報を表示する | read
    flush | 動かしているプログラムのログを空にする | change
    kill | pm2 そのものと、動かしているプログラムをすべて止める | change
    resurrect | save で保存した一覧のとおりに、プログラムを動かし直す | change
    scale | {2:名前} を動かす数を {3:数} にする | change
    reset | {2:名前} の、起動し直した回数などを 0 に戻す | change
    env | プログラム {2:番号} の環境変数を表示する | read
    jlist | 動かしているプログラムの一覧を JSON で表示する | read
    prettylist | 動かしているプログラムの一覧を、読みやすい JSON で表示する | read
    unstartup | マシンの起動のときに自動で動かす設定をやめる | change
    update | 新しい版の pm2 に入れ替えて、プログラムを動かし直す | change
    ping | pm2 が動いているかを調べる | read
    init,ecosystem | pm2 の設定ファイルのひな形を作る | change
    install | pm2 の追加の機能 {2:名前} を入れる | change
    reloadLogs | ログのファイルを開き直す（切り替えたあとに使う） | change
    serve | {2:場所} のファイルを、Web サーバーとして見られるようにする | change
  `);
  addActs('tput', `
    cup | カーソルを、上から {2:行} 行、左から {3:桁} 文字の所に動かす（0 から数える） | read
    home | カーソルを、画面の左上に動かす | read
    el | カーソルから行の終わりまでを消す | read
    el1 | 行の始まりからカーソルまでを消す | read
    ed | カーソルから画面の終わりまでを消す | read
    civis | カーソルを見えなくする | read
    cnorm | カーソルを普通の見え方に戻す | read
    smcup | 今の画面をとっておいて、別の画面に切り替える（rmcup で戻る） | read
    rmcup | smcup でとっておいた画面に戻る | read
    sc | カーソルの位置を覚える | read
    rc | 覚えておいた位置に、カーソルを戻す | read
    rev,smso | このあとの文字の、文字と背景の色を入れ替える | read
    rmso | 文字と背景の色の入れ替えをやめる | read
    smul | このあとの文字に下線を付ける | read
    rmul | 下線を付けるのをやめる | read
    dim | このあとの文字を暗くする | read
    blink | このあとの文字を点滅させる | read
    colors | 端末で使える色の数を表示する | read
    longname | 端末の種類の名前を表示する | read
    bel | 端末の音を鳴らす | read
    cuu | カーソルを上に {2:行} 行動かす | read
    cud | カーソルを下に {2:行} 行動かす | read
    cuu1 | カーソルを上に 1 行動かす | read
    init | 端末を、使い始めの状態にする | read
    reset | 端末を、元の状態に戻す | read
  `);
  addActs('zoxide', `
    init | {2:シェル} で zoxide を使えるようにするための、設定の文を出力する | read
    query | 覚えているディレクトリから、{2*:言葉} に合うものを表示する | read
    query | 覚えているディレクトリを表示する | read
    add | よく行くディレクトリとして、{2*:場所} を覚えさせる | change
    remove | 覚えているディレクトリから、{2*:場所} を外す | change
    edit | 覚えているディレクトリの一覧を、画面で直す | change
    import | ほかの道具が覚えた記録 {2:ファイル} を取り込む | change
  `);
  addActs('direnv', `
    hook | {2:シェル} で direnv を使えるようにするための、設定の文を出力する | read
    exec | {2:場所} の .envrc の環境変数を使って、{3~:コマンド} を動かす | maybe:動かすコマンドによる
    export | 環境変数を変えるための文を、{2:シェル} の書き方で出力する | read
    version | direnv の版を表示する | read
    prune | もうない .envrc を許した記録を消す | change
    stdlib | .envrc の中で使える関数を表示する | read
  `);
  addActs('mlr', `
    cat | 表の中身をそのまま出力する | read
    sort | 列の値で並べ替えて出力する | read
    head | 始めのほうの行だけを出力する | read
    tail | 終わりのほうの行だけを出力する | read
    filter | 式 {2:式} に合う行だけを出力する | read
    filter | 式に合う行だけを出力する | read
    put | 式 {2:式} で、列の値を変えたり、列を足したりして出力する | read
    put | 式で、列の値を変えたり、列を足したりして出力する | read
    cut | 決めた列だけを選んで、または、除いて出力する | read
    having-fields | 決めた列のある行だけを出力する | read
    stats1 | 列の値から、合計や平均などを求めて出力する | read
    stats2 | 2 つの列の関係（相関など）を求めて出力する | read
    count | 行の数を数えて出力する | read
    count-distinct | 列の値ごとに、行の数を数えて出力する | read
    uniq | 重なった行を 1 つにして出力する | read
    top | 列の値の大きい順に、上の行を出力する | read
    join | 別のファイルと、列の値でつなぎ合わせて出力する | read
    rename | 列の名前を変えて出力する | read
    reorder | 列の順番を変えて出力する | read
    regularize | 列の順番を、始めの行に合わせて出力する | read
    unsparsify | 行によって足りない列を、空の値で埋めて出力する | read
    nest | 1 つの列に入っているいくつもの値を、分けて出力する | read
    reshape | 横に並んだ列を縦の行に、または、縦の行を横の列に組み替えて出力する | read
    nothing | 何も出力しない（読めるかどうかだけを確かめる） | read
    tac | 行の順番を逆にして出力する | read
    shuffle | 行の順番をばらばらにして出力する | read
    sample | いくつかの行を、無作為に選んで出力する | read
    split | 行を、列の値ごとに別のファイルに分けて書き込む | change
    step | 前の行との差や、そこまでの合計などを求めて足す | read
    merge-fields | いくつもの列をまとめて、合計などを求めて出力する | read
    label | 列に、順番に名前を付けて出力する | read
    sec2gmt | 秒数で書いた列を、日時に直して出力する | read
    fill-down | 空の値を、上の行の値で埋めて出力する | read
    fill-empty | 空の値を、決めた値で埋めて出力する | read
    summary | 列ごとに、種類や最大値などをまとめて表示する | read
  `);

  // ---------- オプションで、すること自体が変わるコマンド ----------

  addModes('at', `
    -d | 予定 {*} を消す
    -c | 予定 {*} に入れたコマンドの中身を表示する
  `);
  addModes('ssh-add', `
    -d | 鍵 {*} を登録から外す
  `);
  addModes('tcpdump', `
    -d | 条件 {*} を、読める形の命令にして表示して終わる
  `);
  addModes('git rev-parse', `
    --sq-quote | {*} を、シェルでそのまま使えるように引用符で囲んで表示する
  `);
  addModes('man', `
    -K | すべてのマニュアルの本文から {*} を探す
    -w | {*} のマニュアルの、ファイルの場所を表示する（中身は表示しない）
    -W | {*} のマニュアルの、整えたあとのファイルの場所を表示する（中身は表示しない）
  `);
  addModes('gpg', `
    -s | {*} に署名する
    -b | {*} の署名だけを、別のファイルに作る
    -k | 公開鍵のうち、{*} に合うものの一覧を表示する
    -K | 秘密鍵のうち、{*} に合うものの一覧を表示する
    --import | {*} から鍵を取り込む
    --export | {*} の公開鍵を取り出す
    --verify | {*} の署名を確かめる | 署名 {1} を使って、{2} が本物で、変わっていないかを確かめる
    --dearmor | {*} を、テキスト形式（ASCII armor）から元のデータに戻す
    --enarmor | {*} を、テキスト形式（ASCII armor）に変える
    --clear-sign | {*} の文章を読める形のまま、署名を付ける
    --store | {*} を、暗号化せずに、GPG 形式にまとめる
    --fingerprint | {*} の鍵を、指紋（鍵を見分ける値）と一緒に表示する
    --show-keys | {*} の中の鍵を、取り込まずに表示する
    --check-signatures | {*} の鍵を、付いている署名も確かめて表示する
    --list-packets | {*} の中のパケット（データの部品）の並びを表示する
    --export-secret-keys | {*} の秘密鍵を取り出す
    --export-secret-subkeys | {*} の秘密鍵のうち、副鍵だけを取り出す
    --delete-keys | {*} の公開鍵を消す
    --delete-secret-keys | {*} の秘密鍵を消す
    --delete-secret-and-public-key | {*} の秘密鍵と公開鍵の両方を消す
    --quick-generate-key | {1} の鍵を、質問を減らして作る | {1} の鍵を、方式 {2} で、質問を減らして作る | {1} の鍵を、方式 {2} で、{3} に使うものとして、質問を減らして作る | {1} の鍵を、方式 {2} で、{3} に使うものとして、期限を {4} にして、質問を減らして作る
    --edit-key | {*} の鍵の、期限や信用の度合いを画面で変える
    --sign-key | {*} の公開鍵に署名する
    --lsign-key | {*} の公開鍵に、外へ出さない署名をする
    --change-passphrase | {*} の秘密鍵のパスワードを変える
    --generate-revocation | {*} の鍵を使えなくするための証明書を作る
    --recv-keys | 鍵のサーバーから、公開鍵 {*} を取り込む
    --send-keys | 鍵のサーバーに、公開鍵 {*} を送る
    --search-keys | 鍵のサーバーで、{*} の鍵を探す
    --refresh-keys | 持っている公開鍵 {*} を、鍵のサーバーで新しくする
    --fetch-keys | {*} から公開鍵を取り込む
    --import-ownertrust | {*} から、信用の度合いの記録を取り込む
    --print-md | {*} のハッシュ値を {v} で計算して表示する
  `);
  addModes('kubectl set env', `
    --list | {1} の今の環境変数を表示する
  `);
  addModes('php', `
    -l | {1} を動かさずに、書き方の誤りだけを調べる
    -w | {1} のコードを、コメントと余計な空白を除いて表示する
    -s | {1} のコードを、色を付けた HTML にして表示する
  `);
  addModes('chkconfig', `
    --list | サービス {1} の、自動で起動する設定を表示する
    --add | サービス {1} を管理の対象に加える
    --del | サービス {1} を管理の対象から外す
  `);
  addModes('arp', `
    -d | {1} の、IP アドレスと MAC アドレスの対応を消す
    -s | {1} の、IP アドレスと MAC アドレスの対応を手で加える | {1} の MAC アドレスは {2} だという対応を、手で加える
  `);
  addModes('ethtool', `
    -s | {1} の、速さなどの設定を変える
  `);
  addModes('resize2fs', `
    -P | {1} を、どこまで小さくできるかを調べる（大きさは変えない）
  `);
  addModes('tune2fs', `
    -l | {1} の今の設定を表示する
  `);
  addModes('mdadm', `
    -D | {*} の RAID の詳しい状態を表示する
    -E | ディスク {*} に書いてある RAID の情報を表示する
    -C | {1} という RAID を作る | ディスク {+} から、{1} という RAID を作る
    -A | {1} の RAID を組み立てて使えるようにする
    -S | {*} の RAID を止める
    -Q | {*} が RAID か、RAID の一部かを調べて表示する
    -G | 使っている RAID {1} の、大きさや形を変える
    -F | {*} の RAID に異常がないか見張る
    --wait-clean | {*} が、書きかけのものを書き終えた状態になるまで待つ
    --zero-superblock | ディスク {*} に書いてある RAID の情報を消す
  `);
  addModes('smartctl', `
    -a | {1} の健康の状態をすべて表示する
    -H | {1} が壊れそうかどうかの判定を表示する
    -i | {1} の機種などの情報を表示する
    -t | {1} の{v}を始める
    -x | {1} の健康の状態を、さらに詳しくすべて表示する
    -A | {1} の健康の状態を、項目ごとの値で表示する
    -s | {1} の、健康を調べる仕組み（SMART）を{v}
    -o | {1} の、決まった間隔での検査を{v}
    -S | {1} の、値を自動で保存することを{v}
  `);
  addModes('sfdisk', `
    -l | {*} のパーティションの一覧を表示する
    -d | {1} の今のパーティションを、あとで戻せる形で表示する
    -J | {1} のパーティションの一覧を、JSON で表示する
    -s | {*} の大きさを表示する
    --delete | {1} のパーティションをすべて消す | {1} の {2} 番のパーティションを消す
  `);
  addModes('pigz', `
    -l | {*} の中身の情報を表示する
    -t | {*} が壊れていないかを調べる
  `);
  addModes('dpkg-deb', `
    -b | ディレクトリ {1} から .deb を作る | ディレクトリ {1} から {2} を作る
    -c | {1} に入っているファイルの一覧を表示する
    -I | {1} の名前や版などの情報を表示する
    -x | {1} の中のファイルを取り出す | {1} の中のファイルを {2} に取り出す
    -X | {1} の中のファイルを、名前を表示しながら取り出す | {1} の中のファイルを、名前を表示しながら {2} に取り出す
    -e | {1} の情報のファイルを取り出す | {1} の情報のファイルを {2} に取り出す
    -R | {1} の中のファイルと情報のファイルを取り出す | {1} の中のファイルと情報のファイルを {2} に取り出す
    -f | {1} の情報をすべて表示する | {1} の情報のうち、{2} だけを表示する
    -W | {*} の名前と版を表示する
  `);
  addModes('localedef', `
    --delete-from-archive | ロケール {*} を消す
  `);
  addModes('postmap', `
    -q | {*} から {v} を探して、値を表示する
    -d | {*} から {v} を消す
    -s | {*} の中身をすべて表示する
  `);
  addModes('exim', `
    -bt | 宛先 {*} に、どう届けるかを調べる
    -Mrm | 番号が {*} のメールを消す
    -M | 番号が {*} のメールを、すぐに送る
    -Mvh | 番号が {*} のメールのヘッダーを表示する
    -Mvb | 番号が {*} のメールの本文を表示する
  `);
  addModes('xfs_admin', `
    -l | {1} のラベルを表示する
    -u | {1} の、見分けるための番号（UUID）を表示する
  `);
  addModes('xfs_freeze', `
    -f | {1} への書き込みを一時的に止める
    -u | {1} への書き込みを再開する
  `);
  addModes('blockdev', `
    --getsize64 | {*} の大きさをバイトで表示する
    --getro | {*} が読み取り専用かどうかを表示する
    --setro | {*} を読み取り専用にする
    --setrw | {*} を書き込めるようにする
    --report | {*} の情報を表で表示する
    --rereadpt | {*} のパーティションの表を読み直す
    --getss | {*} のセクターの大きさを表示する
    --getpbsz | {*} の、実際のセクターの大きさを表示する
    --getbsz | {*} のブロックの大きさを表示する
    --getsz | {*} の大きさを、512 バイトのセクターの数で表示する
    --getra | {*} の先読みの量を表示する
    --flushbufs | {*} の、ためてある書き込みをディスクに書き出す
  `);
  addModes('sgdisk', `
    -p | {*} のパーティションの一覧を表示する
    -v | {*} に問題がないかを調べる
    -d | {1} の {v} 番のパーティションを消す
    -n | {1} に、パーティション {v}（番号:始まり:終わり）を作る
    -t | {1} のパーティションの種類を {v}（番号:種類）にする
    -c | {1} のパーティションの名前を {v}（番号:名前）にする
    -z | {*} の GPT の情報を消す
    -o | {1} のパーティションを空にする
    -i | {1} の {v} 番のパーティションを詳しく表示する
    -b | {1} のパーティションの情報を {v} に書き出す
    -l | {1} のパーティションの情報を {v} から戻す
    -R | {1} のパーティションの情報を {v} にコピーする
    -G | {1} の、見分けるための番号を新しくする
    -N | {1} の空いている所すべてを使って、{v} 番のパーティションを作る
  `);
  addModes('exportfs', `
    -u | {*} の共有をやめる
  `);
  addModes('smbpasswd', `
    -a | ユーザー {1} を Samba に加える
    -x | ユーザー {1} を Samba から消す
    -d | ユーザー {1} を使えなくする
    -e | ユーザー {1} を使えるようにする
  `);
  addModes('yumdownloader', `
    --url | パッケージ {*} を取ってこずに、URL だけを表示する
  `);
  addModes('yt-dlp', `
    -F | {*} の、選べる形の一覧を表示する
  `);
})(typeof window !== 'undefined' ? window : globalThis);
