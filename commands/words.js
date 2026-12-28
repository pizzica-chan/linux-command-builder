/*
 * 引数に書く決まった言葉（ufw の from、kubectl の pod など）の意味。「詳しく」の行に出す。
 *
 * addWords('コマンド[, 別のコマンド]', `…`) の 1 行は「言葉 | 意味 | 次に書くものの呼び名」。
 *   言葉        同じ意味のものは , で並べる。/…/ なら正規表現
 *   言葉が * なら、ほかのどれでもないもの
 *   意味        - なら、要約の文から決める（explain.js の roleFromSentence）
 *   呼び名      あれば、次の引数をそれで呼ぶ（次の引数は、言葉としては調べない）。2 つ目からは「 / 」で並べる。最後を * で終えると、残りのすべてに使う
 * 「種類/名前」と「種類,種類」のように 1 つにつないだ引数は、分けて調べる
 *
 * addOps(`…`) の 1 行は「コマンド: 操作の名前 …」。Tab キーの候補に出す。2 語の操作は + でつなぐ。
 *   コマンドの後ろの ~ は、操作を短く書けるもの（ip a d）。同じ書き出しの操作は、本物が選ぶ順に並べる
 *   = は、1 つに決まるときだけ短く書けるもの（gem inst）
 * addShort(`…`) の 1 行は「コマンド: サブコマンドの名前 …」。短く書けるサブコマンド（ip m s）を、本物が選ぶ順に並べる
 */
(function (root) {
  'use strict';
  const { addWords, addOps, addShort, COMMANDS } = root.CommandDict;

  // ---------- ネットワーク ----------

  // bash の細かい動き方の設定（bash 5.2）
  addWords('shopt', `
    globstar | ** を、中のディレクトリまですべてに合わせる
    nullglob | * に合うファイルがないとき、何もなかったことにする（ふつうは、書いたままの文字になる）
    failglob | * に合うファイルがないとき、エラーにする
    dotglob | * を、. で始まるファイルにも合わせる
    extglob | !(a) や *(a) のような、細かい形も使えるようにする
    nocaseglob | ファイル名のパターンで、大文字と小文字を区別しない
    nocasematch | case や [[ ]] で比べるとき、大文字と小文字を区別しない
    expand_aliases | スクリプトの中でも、エイリアス（別名）を使えるようにする
    lastpipe | パイプの最後のコマンドを、今のシェルで動かす
    inherit_errexit | $( ) の中でも、set -e の設定を引き継ぐ
    autocd | ディレクトリの名前だけを打つと、cd で移る
    cdspell | cd で書いた名前の小さな間違いを、直して移る
    dirspell | Tab で補うとき、ディレクトリの名前の小さな間違いを直す
    direxpand | Tab で補うとき、変数などを値に置き換える
    cdable_vars | cd に書いた名前のディレクトリがないとき、同じ名前の変数の値に移る
    checkwinsize | コマンドのたびに、端末の大きさ（LINES と COLUMNS）を調べ直す
    checkjobs | 動いているものがあるときは、終わる前に知らせる
    checkhash | 覚えておいたコマンドの場所を、動かす前に確かめる
    histappend | 履歴のファイルを、上書きせずに書き足す
    histverify | ! で呼び出した履歴を、すぐに動かさずに、まず見せる
    histreedit | ! で呼び出すのに失敗したとき、書き直せるようにする
    cmdhist | 何行かに分けて打ったものを、履歴では 1 つにまとめる
    lithist | 何行かに分けて打ったものを、改行のまま履歴に残す
    huponexit | ログインしたシェルを終えるとき、裏で動いているものも終わらせる
    execfail | exec で動かせなかったとき、シェルを終わらない
    extdebug | デバッグのための動き方にする
    localvar_inherit | local で作る変数に、外の同じ名前の変数の値を引き継ぐ
    localvar_unset | 外の関数の変数を unset したとき、消えたままにする
    promptvars | プロンプト（PS1 など）の中の変数を、値に置き換える
    progcomp | コマンドごとに決めた、Tab での補い方を使う
    sourcepath | source に書いた名前を、PATH の中からも探す
    xpg_echo | echo で、いつも \\n などを読む
    globasciiranges | [a-z] を、文字の番号の順で読む
    globskipdots | * などを、. と .. には合わせない
    patsub_replacement | 変数の文字を置き換えるとき、置き換えたあとの文字の中の & を、合った部分にする
    interactive_comments | 打ち込むときも、# のあとをコメントとみなす
    shift_verbose | shift で動かせる引数がないとき、エラーを表示する
    gnu_errfmt | エラーを、GNU のほかの道具と同じ形で表示する
    mailwarn | 前に見たあとで開かれたメールの箱を知らせる
    no_empty_cmd_completion | 何も打っていないときの Tab で、コマンドを探さない
    hostcomplete | Tab で、@ のあとにマシンの名前を補う
    force_fignore | Tab で補うとき、FIGNORE に書いた終わり方のものを、いつも除く
    varredir_close | シェルに番号を選ばせて開いたものを、コマンドのあとで閉じる
  `, /^設定/);

  addWords('ufw', `
    from | 送り元を指定する | 送り元
    to | 宛先を指定する | 宛先
    port | ポートを指定する | ポート
    proto | 通信の種類を指定する | 通信の種類
    app | アプリを指定する | アプリの名前（ポートをまとめて登録したもの）
    on | ネットワークインターフェースを指定する | ネットワークインターフェース
    comment | メモを指定する | ルールに付けるメモ
    in | 入ってくる通信
    out | 出ていく通信
    log | 新しい接続を記録する
    log-all | すべての通信を記録する
    any | すべて
    delete | ルールを消す（番号か、消すルールそのものを書く）
    insert | 決めた位置にルールを加える | 加える位置の番号
    default | ルールに合わない通信を、どうするかを決める
    allow | 通信を通す
    deny | 通信を止める
    reject | 通信を断る（相手に知らせる）
    limit | 通信を通す。ただし、短い間に何度もつないでくる相手は止める
    numbered | 番号を付けて表示する
    verbose | 細かい設定も表示する
    /^\\d+(?::\\d+)?(?:,\\d+)*\\/(?:tcp|udp)$/ | ポートと、通信の種類
    /^\\d+(?::\\d+)?$/ | ポートかルールの番号
    /^\\w+\\/(?:tcp|udp)$/ | サービスの名前と、通信の種類
    * | アプリの名前（ポートをまとめて登録したもの）
  `);
  const IP = `
    dev | ネットワークインターフェースを指定する | ネットワークインターフェース
    via | 通す機器を指定する | 通す機器（ルーター）の IP アドレス
    src | 送り元にする IP アドレスを指定する | 送り元にする IP アドレス
    metric | 優先度を指定する | 優先度（小さいほうを先に使う）
    table | 経路の表を指定する | 経路の表
    from | 送り元を指定する | 送り元
    to | 宛先を指定する | 宛先
    lladdr | MAC アドレスを指定する | MAC アドレス
    nud | 対応の状態を指定する | 対応の状態
    scope | 届く範囲を指定する | 届く範囲（link なら、同じネットワークの中だけ）
    proto | 加えたものを指定する | 加えたもの（kernel、static など）
    brd,broadcast | 全員に送るときのアドレスを指定する | 全員に送るときのアドレス（ブロードキャスト）
    label | ラベルを指定する | アドレスに付けるラベル
    mtu | 1 回に送れる大きさを指定する | 1 回に送れる大きさ（バイト）
    name | 名前を指定する | 名前
    type | 種類を指定する | 種類
    master | 入れるブリッジなどを指定する | 入れるブリッジなど
    nomaster | ブリッジなどから外す
    peer | 相手を指定する | 相手
    netns | 移す名前空間を指定する | 移す名前空間
    priority,pref | 優先度を指定する | 優先度（小さいほうを先に調べる）
    up | 使えるようにする。または、使えるものだけに絞る
    down | 止める
    default | ほかに合うものがない宛先
    promisc | 自分宛てでない通信も受け取るかを指定する | on か off
    /^[\\d.]+\\/\\d+$|^[\\da-f:]+\\/\\d+$/ | IP アドレスと、ネットワークの長さ
    /^[\\d.]+$|^[\\da-f]*:[\\da-f:]+$/ | IP アドレス
  `;
  addWords('ip address', `${IP}
    show,list | IP アドレスを表示する
    add | IP アドレスを加える
    change | IP アドレスの設定を変える
    replace | IP アドレスの設定を置き換える。なければ加える
    del,delete | IP アドレスを外す
    flush | 条件に合う IP アドレスを、まとめて外す
    save | IP アドレスの設定を、あとで restore で戻せる形で出力する
    restore | save で出力した IP アドレスの設定に戻す
  `);
  addWords('ip link', `${IP}
    show,list | ネットワークインターフェースの状態を表示する
    set,change | ネットワークインターフェースの設定を変える
    add | 仮のネットワークインターフェースを作る
    replace | ネットワークインターフェースの設定を置き換える。なければ作る
    del,delete | 仮のネットワークインターフェースを消す
    property | ネットワークインターフェースの別名を、加えたり外したりする
  `);
  addWords('ip neighbour', `${IP}
    show,list | 近くのマシンの IP アドレスと MAC アドレスの対応を表示する
    add | 対応を加える | 相手の IP アドレス
    change | 対応を変える | 相手の IP アドレス
    replace | 対応を置き換える。なければ加える | 相手の IP アドレス
    del,delete | 対応を消す | 相手の IP アドレス
    get | 1 台の対応を調べる | 相手の IP アドレス
    flush | 条件に合う対応を、まとめて消す
  `);
  addWords('ip route', `${IP}
    show,list | 経路の一覧を表示する
    add | 経路を加える
    del,delete | 経路を消す
    replace | 経路を加える。もうあれば、置き換える
    change | 今ある経路の設定を変える
    append | 同じ宛先の経路があっても、その後ろに加える
    prepend | 同じ宛先の経路があっても、その前に加える
    test | 経路を加えられるかを、加えずに調べる
    save | 経路の一覧を、あとで restore で戻せる形で出力する
    restore | save で出力した経路の一覧に戻す
    flush | 条件に合う経路を、まとめて消す
    get | 相手に送るときに使われる経路を調べる | 調べる相手の IP アドレス
  `);
  addWords('ip rule', `${IP}
    show,list | 経路を選ぶルールの一覧を表示する
    add | 経路を選ぶルールを加える
    del,delete | 経路を選ぶルールを消す
    flush | 条件に合うルールを、まとめて消す
    save | 経路を選ぶルールを、あとで restore で戻せる形で出力する
    restore | save で出力したルールに戻す
  `);
  addWords('ip monitor', `
    all | すべての変化を表示する
    address | IP アドレスの変化を表示する
    link | ネットワークインターフェースの変化を表示する
    mroute | マルチキャストの経路の変化を表示する
    neigh,neighbour | 近くのマシンの、IP アドレスと MAC アドレスの対応の変化を表示する
    netconf | インターフェースごとの設定の変化を表示する
    nexthop | 経路の次の送り先の変化を表示する
    nsid | 名前空間の番号の変化を表示する
    prefix | IPv6 アドレスの前半の変化を表示する
    route | 経路の変化を表示する
    rule | 経路を選ぶルールの変化を表示する
    stats | 統計の変化を表示する
    label | 何の変化かを、行の頭に付ける
    all-nsid | ほかの名前空間のものも表示する
    dev | 次に書くインターフェースのものだけにする | インターフェース
    file | 次に書くファイルに残した記録から読む | ファイル
  `);
  addWords('ip sr', `
    hmac | 確かめるための鍵を扱う
    tunsrc | 包んで送るときの、送り元のアドレスを扱う
    show | 表示する
    set | 決める
  `);
  addWords('ip ioam', `
    namespace | 名前空間を扱う
    schema | 記録の決まり（スキーマ）を扱う
    show | 表示する
    add | 作る | 番号
    del | 消す | 番号
    set | 決める | 番号
    data | 記録に入れる値（32 ビット）を決める | 値
    wide | 記録に入れる値（64 ビット）を決める | 値
  `);
  addWords('dotnet build-server', `
    shutdown | 動いているサーバーを止める
  `);
  addWords('ip netns', `
    exec | 名前空間の中で、後ろに書いたコマンドを動かす | 名前空間の名前
    add | 名前空間を作る | 作る名前空間の名前
    del,delete | 名前空間を消す | 消す名前空間の名前
    list,show | 名前空間の一覧を表示する
    set | 名前空間に番号を付ける | 名前空間の名前 / 番号
    monitor | 名前空間が作られたり消されたりするのを、表示し続ける
    attach | プロセスがいる名前空間に、名前を付ける | 付ける名前 / プロセスの番号
    pids | 名前空間の中で動いているプロセスの番号を表示する | 名前空間の名前
    identify | プロセスがいる名前空間を表示する | プロセスの番号
  `);
  addWords('tc', `
    qdisc | 送る順番のルール（qdisc）
    class | 速さの区分け（class）
    filter | 通信をどの区分けに入れるかの条件（filter）
    dev | ネットワークインターフェースを指定する | ネットワークインターフェース
    root | いちばん上に付ける
    ingress | 入ってくる通信に付ける
    parent | 親の番号を指定する | 親の番号
    handle | このルールの番号を指定する | このルールの番号
    classid,flowid | 区分けの番号を指定する | 区分けの番号
    netem | 遅れや抜けのあるネットワークをまねる
    htb | 区分けごとに速さを分ける
    tbf | 速さの上限を決める
    fq_codel | 待ち時間が長くならないように、公平に送る
    pfifo | 来た順に送る
    delay | 遅らせる時間を指定する | 遅らせる時間
    loss | 捨てる割合を指定する | 捨てる割合
    duplicate | 2 重に送る割合を指定する | 2 重に送る割合
    corrupt | 壊す割合を指定する | 壊す割合
    rate | 速さを指定する | 速さ
    ceil | 速さの上限を指定する | 速さの上限
    burst | 一度に送ってよい量を指定する | 一度に送ってよい量
    latency | 待たせる時間の上限を指定する | 待たせる時間の上限
    protocol | 通信の種類を指定する | 通信の種類
    prio | 優先度を指定する | 優先度
    default | 合うものがないときの区分けを指定する | 合うものがないときの区分け
  `);
  addWords('bridge', `
    link | ブリッジにつないだインターフェース
    fdb | ブリッジの MAC アドレスの表
    vlan | ブリッジの VLAN（1 つのネットワークを分ける仕組み）
    mdb | ブリッジの、まとめて送る相手の表
    dev | ネットワークインターフェースを指定する | ネットワークインターフェース
    vid | VLAN の番号を指定する | VLAN の番号
    master | ブリッジそのものに対して行う
    self | インターフェースそのものに対して行う
    pvid | 印のない通信を、この VLAN に入れる
    untagged | VLAN の印を外して送る
  `);
  addWords('route', `
    default | ほかにルールのない宛先
    gw | 通す機器を指定する | 通す機器（ルーター）の IP アドレス
    netmask | ネットマスクを指定する | ネットマスク
    metric | 優先度を指定する | 優先度（小さいほうを先に使う）
    dev | ネットワークインターフェースを指定する | ネットワークインターフェース
    reject | この宛先には送れないようにする
    /^[\\d.]+(?:\\/\\d+)?$/ | 宛先
  `);
  addWords('ifconfig', `
    up | 使えるようにする
    down | 止める
    netmask | ネットマスクを指定する | ネットマスク
    broadcast | 全員に送るときのアドレスを指定する | 全員に送るときのアドレス（ブロードキャスト）
    mtu | 1 回に送れる大きさを指定する | 1 回に送れる大きさ（バイト）
    hw | 種類を指定する | 種類（ether なら、続けて MAC アドレスを書く）
    ether | MAC アドレスを指定する | MAC アドレス
    promisc | 自分宛てでない通信も受け取る
    -promisc | 自分宛てでない通信は受け取らない
    add | 加える IP アドレスを指定する | 加える IP アドレス
    del | 消す IP アドレスを指定する | 消す IP アドレス
    /^[\\d.]+(?:\\/\\d+)?$/ | IP アドレス
    /^(?:[\\da-f]{2}:){5}[\\da-f]{2}$/ | MAC アドレス
  `);
  addWords('ss', `
    state | 接続の状態を指定する | 接続の状態
    exclude | 除く状態を指定する | 除く状態
    dst | 相手を指定する | 相手の IP アドレス
    src | 自分の側を指定する | 自分の側の IP アドレス
    dport | 相手のポート
    sport | 自分の側のポート
    and | 前と後ろの、両方に合うもの
    or | 前か後ろの、どちらかに合うもの
    not | 次の条件に合わないもの
    /^(?:==?|eq)$/ | 同じもの
    /^(?:!=|ne)$/ | 違うもの
    /^(?:>=?|<=?|[lg][te])$/ | 番号の大きさを比べる
    /^:[\\w-]+$/ | ポート
    /^\\(.*\\)$/ | 絞り込む条件
  `);
  addWords('nft', `
    ruleset | すべてのルール
    table | テーブル（ルールの入れ物）
    chain | チェーン（ルールの並び）
    set | 集まり（IP アドレスなどをまとめたもの）
    inet | IPv4 と IPv6 の両方 | テーブルの名前 / チェーンなどの名前
    ip | IPv4
    ip6 | IPv6
    arp | ARP
    bridge | ブリッジを通る通信
    netdev | ネットワークインターフェースに入った所
    handle | ルールの番号を指定する | ルールの番号
    dport | 宛先のポートを指定する | 宛先のポート
    sport | 送り元のポートを指定する | 送り元のポート
    saddr | 送り元の IP アドレスを指定する | 送り元の IP アドレス
    daddr | 宛先の IP アドレスを指定する | 宛先の IP アドレス
    iif,iifname | 入ってきたインターフェースを指定する | 入ってきたネットワークインターフェース
    oif,oifname | 出ていくインターフェースを指定する | 出ていくネットワークインターフェース
    state | 接続の状態を指定する | 接続の状態
    ct | つながりの状態（後ろに書いたものを見る）
    tcp | TCP の通信
    udp | UDP の通信
    icmp | ICMP（ping など）の通信
    accept | 通す
    drop | 何も返さずに捨てる
    reject | 断る（相手に知らせる）
    counter | 合ったパケットの数を数える
    log | 合った通信を記録する
    masquerade | 送り元を、このマシンのアドレスに書き換える
    position | 加える位置を指定する | 加える位置
    comment | メモを指定する | メモ
  `);
  addWords('tcpdump', `
    port | ポートを指定する | ポート
    portrange | ポートの範囲を指定する | ポートの範囲
    host | 相手を指定する | 相手
    net | ネットワークを指定する | ネットワークの範囲
    src | 送り元だけに絞る
    dst | 宛先だけに絞る
    tcp | TCP の通信
    udp | UDP の通信
    icmp | ICMP（ping など）の通信
    arp | ARP の通信
    ip | IPv4 の通信
    ip6 | IPv6 の通信
    and | 前と後ろの、両方に合うもの
    or | 前か後ろの、どちらかに合うもの
    not | 次の条件に合わないもの
    broadcast | 全員に送る通信
    / / | 絞り込む条件
  `);
  addWords('nmcli device wifi', `
    password | 無線のパスワードを指定する | 無線のパスワード
    ifname | 使う機器を指定する | 使う機器
    hidden | 名前を出していない接続先かを指定する | yes か no
    ssid | 無線の名前を指定する | 無線の名前
    name | 保存する名前を指定する | 保存する名前
    list | 近くの無線の接続先の一覧を表示する
    connect | 無線の接続先につなぐ | 接続先の名前
    hotspot | このマシンを、無線の親機にする
  `);

  // ---------- ディスク ----------

  addWords('parted', `
    mklabel,mktable | 新しいパーティションの表を作る（今あるパーティションは使えなくなる） | 表の種類
    mkpart | パーティションを作る（種類か名前、始まり、終わりの順に書く） | パーティションの種類か名前
    print | パーティションの一覧を表示する
    rm | パーティションを消す | 消すパーティションの番号
    resizepart | パーティションの終わりの位置を変える | 変えるパーティションの番号
    name | パーティションに名前を付ける | パーティションの番号
    set | パーティションの印を付けるか外す | パーティションの番号
    unit | 大きさを表示する単位を決める | 単位
    align-check | パーティションの位置が、ディスクの読み書きの単位に合っているかを調べる | 調べ方
    free | 空いている所も表示する
    on | 付ける
    off | 外す
    esp | EFI で起動するための印
    boot | 起動に使う印
    lvm | LVM で使う印
    /^(?:ext[234]|xfs|btrfs|fat(?:16|32)|ntfs|linux-swap)$/ | 入れる予定のファイルシステム
    /^\\d+(?:\\.\\d+)?(?:%|s|B|[kKMGT]i?B)$/ | 位置（始まりか終わり）
  `);
  addWords('dmsetup', `
    ls | 仮のディスクの一覧を表示する
  `);

  // ---------- 種類の名前 ----------

  const K8S = `
    pod,pods,po | Pod（コンテナをまとめて動かす単位）
    deployment,deployments,deploy,deployment.apps,deployments.apps | Deployment（同じ Pod を、決めた数だけ動かし続けるもの）
    replicaset,replicasets,rs | ReplicaSet（同じ Pod の数を保つもの）
    statefulset,statefulsets,sts | StatefulSet（データを持つ Pod を、順番と名前を決めて動かすもの）
    daemonset,daemonsets,ds | DaemonSet（すべてのマシンで 1 つずつ動かすもの）
    service,services,svc | Service（Pod につなぐための窓口）
    ingress,ingresses,ing | Ingress（外からの HTTP の通信を、Service に振り分けるもの）
    configmap,configmaps,cm | ConfigMap（設定の入れ物）
    secret,secrets | Secret（パスワードなどの入れ物）
    namespace,namespaces,ns | 名前空間（中のものを分ける区切り）
    node,nodes,no | ノード（Pod を動かすマシン）
    job,jobs | Job（1 回だけの作業）
    cronjob,cronjobs,cj | CronJob（決まった時間に動かす作業）
    persistentvolume,persistentvolumes,pv | PersistentVolume（データを置くディスク）
    persistentvolumeclaim,persistentvolumeclaims,pvc | PersistentVolumeClaim（データを置くディスクの要求）
    storageclass,storageclasses,sc | StorageClass（ディスクの種類）
    serviceaccount,serviceaccounts,sa | ServiceAccount（Pod が使うアカウント）
    role,roles | Role（名前空間の中の権限）
    rolebinding,rolebindings | RoleBinding（Role を、だれに付けるか）
    clusterrole,clusterroles | ClusterRole（クラスター全体の権限）
    clusterrolebinding,clusterrolebindings | ClusterRoleBinding（ClusterRole を、だれに付けるか）
    networkpolicy,networkpolicies,netpol | NetworkPolicy（Pod の通信を通すかの決まり）
    horizontalpodautoscaler,horizontalpodautoscalers,hpa | HorizontalPodAutoscaler（Pod の数を、忙しさに合わせて変えるもの）
    poddisruptionbudget,poddisruptionbudgets,pdb | PodDisruptionBudget（一度に止めてよい Pod の数の決まり）
    event,events,ev | イベント（起きたことの記録）
    endpoints,ep | Endpoints（Service がつなぐ先の一覧）
    customresourcedefinition,customresourcedefinitions,crd,crds | CustomResourceDefinition（あとから足した種類の決まり）
    all | Pod、Service、Deployment などの主な種類すべて
    generic | 値やファイルから作る Secret
    tls | 証明書と鍵の Secret
    docker-registry | イメージの置き場所にログインするための Secret
    quota,resourcequota,resourcequotas | ResourceQuota（使ってよい量の上限）
  `;
  // 引数に「種類」がある kubectl のサブコマンドすべて
  const kubectl = COMMANDS.get('kubectl');
  /** @type {string[]} */
  const kinds = [];
  /** @param {any} spec @param {string} path */
  const look = (spec, path) => {
    if (Array.isArray(spec.roles) && spec.roles.some((/** @type {any} */ r) => /^(?:種類|対象)/.test(r.name))) kinds.push(path);
    for (const s of new Set(spec.subMap ? spec.subMap.values() : [])) look(s, `${path} ${s.name}`);
  };
  look(kubectl, 'kubectl');
  addWords(kinds.join(', '), K8S, /^(?:種類|対象)/);

  addWords('trivy', `
    image | コンテナのイメージを調べる | 調べるイメージ
    fs,filesystem | 手元のディレクトリを調べる | 調べる場所
    rootfs | 取り出したイメージの中身を調べる | 調べる場所
    repo,repository | Git のリポジトリを調べる | 調べるリポジトリ
    config | 設定ファイルの問題を調べる | 調べる場所
    k8s,kubernetes | 動いている Kubernetes を調べる | 調べる範囲
    sbom | 使っている部品の一覧（SBOM）から調べる | 調べるファイル
    server | 調べる役のサーバーを動かす
    version | 版を表示する
    clean | 残しているデータを消す
  `);
  addWords('getent', `
    passwd | ユーザー
    group | グループ
    hosts | ホスト名と IP アドレスの対応
    services | サービスの名前とポートの対応
    shadow | パスワードの情報
    networks | ネットワークの名前
    protocols | 通信の決まり（プロトコル）の番号
    ahosts | 名前に対応する IP アドレス（つなぐときに試す順）
    ahostsv4 | 名前に対応する IPv4 のアドレス
    ahostsv6 | 名前に対応する IPv6 のアドレス
    rpc | RPC のプログラムの番号
    * | 調べる名前か番号
  `);
  addWords('ipcrm', `
    shm | 共有メモリ
    msg | メッセージキュー（プロセスどうしの伝言板）
    sem | セマフォ（同時に使う数を決める印）
    * | 消すものの番号
  `);
  addWords('limit, unlimit', `
    cputime | CPU を使う時間
    filesize | 作るファイルの大きさ
    datasize | データに使うメモリの大きさ
    stacksize | スタック（関数などが使うメモリ）の大きさ
    coredumpsize | 異常終了のときに残すファイル（コアダンプ）の大きさ
    descriptors | 同時に開けるファイルの数
    memorylocked | スワップに出さないようにできるメモリの大きさ
    maxproc | 同時に動かせるプロセスの数
    addressspace | 使えるメモリ全体の大きさ
    unlimited | 上限なし
  `);
  addWords('kind', `
    cluster | 試すための Kubernetes そのもの
    clusters | 作ってある Kubernetes の一覧
    docker-image | 手元のコンテナのイメージ | 入れるイメージ
  `);

  // ---------- 操作の名前と、その後ろの引数 ----------

  const PATHS = `
    * | ファイルやディレクトリ
  `;
  addWords('chown, chgrp, chmod, lsattr', PATHS);
  addWords('git lfs', `
    track,untrack | - | ファイルの名前の形
    push | - | リモート / ブランチ
  `);
  addWords('git notes', `
    add,show,remove,append,edit,list | - | メモを付けるコミット
    copy | - | 元のコミット / 先のコミット
  `);
  addWords('git config', `
    set | 設定を変える | 設定の名前 / 値
    get | 設定の値を表示する | 設定の名前
    unset | 設定を消す | 設定の名前
    list | 設定の一覧を表示する
    edit | 設定ファイルをエディターで開く
  `);
  addWords('git maintenance', `
    run | リポジトリの手入れを、今すぐする
    start | リポジトリの手入れを、決まった時間に自動でするようにする
    stop | 自動の手入れをやめる
    register | 自動の手入れをするリポジトリに加える
    unregister | 自動の手入れをするリポジトリから外す
  `);
  addWords('rclone', `
    copy,copyto,copyurl | - | コピー元 / コピー先
    move,moveto | - | 移動元 / 移動先
    sync,check | - | 元にするほう / 合わせるほう
    bisync | - | 1 つ目 / 2 つ目
    mount | - | 見られるようにする中身 / マウントする場所
    serve | - | 見せる方式 / 見せる場所
    ls,lsd,lsl,lsf,lsjson,delete,purge,mkdir,rmdir,size,tree,cat,about | - | 場所（「接続先の名前:」で始まるものは、クラウド）
  `);
  addWords('skopeo', `
    copy,sync | - | コピー元 / コピー先
    inspect,delete,list-tags | - | イメージ
  `);
  addWords('restic', `
    backup | - | バックアップするもの
    restore | - | バックアップの番号（latest なら、いちばん新しいもの）
    copy | - | コピーするバックアップの番号
    find | - | 探すファイルの名前
    mount | - | マウントする場所
    forget | - | 外すバックアップの番号
  `);
  addWords('pm2', `
    start | - | 動かすファイルか、登録した名前
    restart,stop,delete,reload,logs,describe,show,flush | - | プログラムの名前か番号
    scale | - | プログラムの名前 / 動かす数
  `);
  addWords('go build, go vet, go test', `
    ./... | 今いるディレクトリと、その下のすべてのパッケージ
    . | 今いるディレクトリのパッケージ
  `);
  addWords('brctl', `
    addbr,delbr,show,showmacs | - | ブリッジの名前
    addif,delif | - | ブリッジの名前 / ネットワークインターフェース
    stp | - | ブリッジの名前 / on か off
    setpathcost | - | ブリッジの名前 / ネットワークインターフェース / 重み
    setbridgeprio | - | ブリッジの名前 / 優先度
    setfd | - | ブリッジの名前 / 待つ時間（秒）
  `);
  addWords('vault', `
    kv | キーと値を入れる場所を操作する
    get,read | 値を表示する | 値の場所
    put,write,patch | 値を書き込む | 値の場所
    list | 中の一覧を表示する
    delete | 値を消す | 値の場所
    secrets | 値の入れ物を操作する
    enable | 使えるようにする | 種類
    disable | 使わないようにする | 場所
    /^[^=]+=/ | 名前と値
    /\\/$/ | 値の場所
  `);
  addWords('etcdctl', `
    put | - | キー / 値
    get,del,watch | - | キー
    snapshot | データの控えを操作する
    save | データをファイルに保存する | 保存するファイル
  `);
  addWords('mlr', `
    -f | 使う列の名前を指定する | 列の名前
    -nr | 数の大きい順にする列を指定する | 列の名前
    -nf | 数の小さい順にする列を指定する | 列の名前
    -r | 逆の順にする列を指定する | 列の名前
    -g | まとめる列を指定する | まとめる列の名前
    -a | 求める値を指定する | 求める値（mean は平均、sum は合計、count は数）
    -n | 数を指定する | 数
    -x | 決めた列を除く
    -j | つなぎ合わせる列を指定する | つなぎ合わせる列の名前
    then | 結果を、次の操作に渡す
    /\\.(?:csv|tsv|json|txt|log)$/ | 読むファイル
  `);
  addWords('bundle', `
    exec | - | 動かすコマンド
    update | - | 新しくするパッケージ
    install | -
  `);
  addWords('minikube', `
    -- | ここから後ろは、kubectl に渡す
  `);
  addWords('wg', `
    set | - | ネットワークインターフェース
    show | - | ネットワークインターフェース
    peer | つなぐ相手を指定する | 相手の公開鍵
    remove | 相手を消す
    endpoint | 相手の場所を指定する | 相手の IP アドレスとポート
    allowed-ips | 相手に使ってよい IP アドレスを指定する | 相手に使ってよい IP アドレス
    listen-port | 待ち受けるポートを指定する | 待ち受けるポート
    private-key | 秘密鍵のファイルを指定する | 秘密鍵のファイル
    persistent-keepalive | つながりを保つ信号の間隔を指定する | 間隔（秒）
  `);
  addWords('wg-quick', `
    up,down,save,strip | - | 設定の名前（/etc/wireguard のファイル名から .conf を除いたもの）
  `);
  addWords('update-alternatives', `
    /^\\d+$/ | 優先度（自動で決めるときは、大きいものを使う）
    /^\\// | 実際に使うファイル
    * | 選べるようにするコマンドの名前
  `);
  addWords('hostnamectl', `
    set-hostname | - | 新しい名前
    hostname | マシンの名前を表示する。または、変える | 新しい名前
    set-chassis | マシンの種類を変える | マシンの種類
    set-deployment | 使い道の印を変える | 使い道の印
    set-location | 置いてある場所の記録を変える | 置いてある場所
  `);
  addWords('localectl', `
    /^[A-Z_]+=/ | 変える設定と、その値
  `);
  addWords('xauth', `
    list | - | 画面
    add | - | 画面 / 鍵の種類（. は MIT-MAGIC-COOKIE-1） / 鍵
    remove,generate | - | 画面
    merge | - | 鍵のファイル
    extract | - | 書き出すファイル / 画面
  `);
  addWords('rndc', `
    freeze,thaw,reload,retransfer,refresh,notify,sign,zonestatus | - | ゾーンの名前
    flushname,flushtree | - | 忘れる名前
  `);
  addWords('screen', `
    stuff | 画面の中に、文字を打ったのと同じように送る | 送る文字
    quit | 画面を終える
  `);
  addWords('git update-ref', `
    /^refs\\// | 書き換える参照（ブランチやタグの、正式な名前）
  `);
  addWords('git rev-parse', `
    HEAD | 今のコミット
    * | コミットやブランチ
  `);
  addWords('kubectl auth', `
    can-i | できるかを調べる | することの名前（get、create、delete など） / 種類
    whoami | 今どのユーザーとしてつないでいるかを表示する
  `);
  addWords('where, whence, which, type', `
    * | コマンドの名前
  `);
  addWords('pidof, killall', `
    * | プログラムの名前
  `);
  addWords('ping, nmap, mtr, traceroute, rpcinfo, ftp', `
    * | 相手（ホスト名か IP アドレス）
  `);
  addWords('arp', `
    * | 相手の IP アドレス
  `);
  addWords('printf', `
    * | 書式の % の所に、順に入れる値
  `);
  addWords('helm install, helm template', `
    * | 入れるアプリに付ける名前
  `);
  addWords('helm upgrade, helm uninstall, helm rollback, helm status, helm history, helm get', `
    * | 入れたアプリの名前
  `);
  addWords('svn proplist, svn propget, svn propedit, svn propdel, svn lock, svn unlock, svn commit, svn revert, svn add, svn delete', PATHS);
  addWords('docker inspect, podman inspect', `
    * | コンテナやイメージなどの、名前か番号
  `);
  addWords('terraform state', `
    list | 記録しているものの一覧を表示する
    show,rm | - | リソース（作ったもの）の名前
    mv | - | 今の名前 / 新しい名前
    /^[\\w-]+\\.[\\w.[\\]"-]+$/ | リソース（作ったもの）の名前
  `);
  addWords('git reflog', `
    * | 記録を見るブランチなど
  `);
  addWords('tput', `
    setaf | 文字の色を変える | 色の番号（0 黒、1 赤、2 緑、3 黄、4 青、5 紫、6 水色、7 白）
    setab | 背景の色を変える | 色の番号（0 黒、1 赤、2 緑、3 黄、4 青、5 紫、6 水色、7 白）
    cup | カーソルを動かす | 行（0 から数える） / 列（0 から数える）
    bold | 太い文字にする
    sgr0 | 文字の見た目を元に戻す
    cols | 画面の列の数
    lines | 画面の行の数
    clear | 画面を消す
    civis | カーソルを隠す
    cnorm | カーソルを出す
    colors | 使える色の数
    smul | 下線を付ける
    rmul | 下線をやめる
    rev | 文字と背景の色を逆にする
    smcup | 今の画面を残して、別の画面に替える
    rmcup | 残しておいた画面に戻す
    el | カーソルから行の終わりまでを消す
    ed | カーソルから画面の終わりまでを消す
  `);
  addWords('dnf history, yum history', `
    last | いちばん新しい操作
    undo,redo,rollback,info | - | 操作の番号
    list | 操作の一覧を表示する
  `);
  addWords('zle', `
    reset-prompt | プロンプトを描き直す
  `);
  addWords('date', `
    /^\\d{8,12}(?:\\.\\d\\d)?$/ | 設定する日時（月、日、時、分、年の順）
  `);
  addWords('strftime', `
    /%/ | 日時の形
  `);
  addWords('kubectl taint', `${K8S}
    /=.*:\\w+$/ | 付ける印（名前=値:避け方）
    /-$/ | 外す印
  `, /^(?:種類|印)/);
  addWords('openssl ciphers', `
    * | 表示する暗号方式の条件
  `);
  addWords('npm version', `
    major | 1 つ目の番号を上げる（使い方が変わる変更）
    minor | 2 つ目の番号を上げる（機能を足す変更）
    patch | 3 つ目の番号を上げる（不具合を直す変更）
  `);
  addWords('add-zsh-hook', `
    precmd | プロンプトを出す直前
    preexec | 打ったコマンドを動かす直前
    chpwd | ディレクトリを移ったとき
    periodic | 決めた間隔ごと
    zshexit | シェルを終えるとき
    zshaddhistory | 打った行を履歴に入れる直前
  `);

  // ---------- そのほか ----------

  addWords('xset', `
    s | 何もしないときに画面を隠す機能（スクリーンセーバー）
    dpms | 画面の電源を自動で落とす機能（続く数字は、待機、休止、電源を切るまでの秒数）
    q | 今の設定を表示する
    r | キーを押し続けたときの繰り返し
    rate | 繰り返しの速さ（続く数字は、始まるまでのミリ秒と、1 秒の回数）
    b | ビープ音
    c | キーを押したときの音
    m | マウスの速さ
    on | 使う
    off | 使わない
    blank | 画面を黒くする
    noblank | 画面を黒くせずに、模様を出す
    fp | 文字の形（フォント）を探す場所
    led | キーボードのランプ
    /^\\d+$/ | 秒数か回数
  `);
  addWords('git submodule', `
    add | - | リポジトリの場所 / 置く場所
    * | サブモジュールの場所
    foreach | サブモジュールの 1 つずつで、次に書いたコマンドを実行する | 実行するコマンド*
    --init | まだ取ってきていないものは、取ってくる
    --recursive | サブモジュールの中のサブモジュールにも行う
    --remote | 記録してある版ではなく、元のリポジトリの最新にする
    --force,-f | 変更があっても進める
    --all | すべてのサブモジュールに対して行う
    --depth | 取ってくるコミットの数を指定する | 取ってくるコミットの数
    -b,--branch | 追いかけるブランチを指定する | 追いかけるブランチ
    --name | サブモジュールの名前を指定する | サブモジュールの名前
  `);
  addWords('mysqladmin', `
    status | 動いている時間や、つながっている数を表示する
    extended-status | 状態を表す値をすべて表示する
    ping | サーバーが動いているかを調べる
    processlist | 今つないでいる相手と、実行している処理の一覧を表示する
    variables | 設定の値をすべて表示する
    version | サーバーの版を表示する
    create | データベースを作る | 作るデータベースの名前
    drop | データベースを中のデータごと消す | 消すデータベースの名前
    shutdown | サーバーを止める
    kill | 指定した番号の接続を切る | 止める接続の番号
    password | パスワードを変える | 新しいパスワード
    flush-logs | ログのファイルを開き直す
    flush-privileges | 権限の設定を読み直す
    flush-tables | 開いているテーブルを閉じる
    reload | 権限の設定を読み直す
    refresh | テーブルを閉じて、ログのファイルを開き直す
    debug | 調査のための情報を、MySQL のサーバーのログに書き出させる
    flush-hosts | つながった相手の記録を消す（失敗が続いて断られている相手も、またつなげる）
    flush-status | 状態を表す数（ステータス変数）を 0 に戻す
    flush-threads | 使い回すために残しているスレッドを消す
    start-replica | レプリカの複製を始める
    start-slave | レプリカの複製を始める
    stop-replica | レプリカの複製を止める
    stop-slave | レプリカの複製を止める
  `);
  addWords('gem', `
    search | - | 探す言葉
  `);
  addWords('fail2ban-client', `
    status | - | 監視の名前
    banip | 次に書いた相手を締め出す | 締め出す相手
    set | 次に書いた監視の、設定を変える | 監視の名前（ログインの失敗などを見張る設定）
    unban | 締め出しを取り消す | また通す相手
    unbanip | 次に書いた相手を、また通すようにする | また通す相手
    bantime | 締め出す時間（秒）
    findtime | 失敗を数える期間（秒）
    maxretry | 締め出すまでの失敗の回数
  `);
  addWords('zstyle', `
    menu | 候補を選ぶ画面
    select | 候補を矢印キーで選べるようにする
    matcher-list | 書いた文字と候補の合わせ方
    completer | 補完のしかた
    list-colors | 候補の色
    format | 見出しの形
    group-name | 候補を種類ごとに分ける
    verbose | 説明も出す
    use-cache | 調べた結果を残して使う
    /^m:\\{a-z\\}=\\{A-Z\\}$/ | 小文字で書いても、大文字の候補に合わせる
  `);
  addWords('stty', `
    echo | 打った文字を画面に出す
    -echo | 打った文字を画面に出さない（パスワードなどを打つとき）
    sane | 端末を普通の状態に戻す
    size | 端末の行と列の数を表示する
    raw | 打った文字を、何も手を加えずにそのまま渡す
    -raw,cooked | 打った文字を、行ごとに渡す（普通の状態）
    icanon | 打った文字を、行ごとに渡す
    -icanon | 打った文字を、Enter を待たずに渡す
    rows | 行の数を指定する | 行の数
    cols,columns | 列の数を指定する | 列の数
    speed | 通信の速さを表示する
    ixon | Ctrl+S で表示を止め、Ctrl+Q で続ける
    -ixon | Ctrl+S で表示を止めない
    min | 読み取る最少の文字数を指定する | 読み取る最少の文字数
    time | 待つ時間を指定する | 待つ時間（0.1 秒の単位）
  `);
  for (const name of ['nc', 'ncat']) addWords(name, `
    /^\\d+(?:-\\d+)?$/ | ポート
    * | 相手（ホスト名か IP アドレス）
  `);

  // ---------- Tab キーで出す操作の名前 ----------

  // 意味は、要約の文から決める。acts.js に書いた操作は、書かなくても出る
  addOps(`
    7z: a x e l t u d
    service: start stop restart reload status
    parted=: print mklabel mktable mkpart rm resizepart name set toggle type disk_set disk_toggle unit align-check rescue select quit help version
    dnf history: list info undo redo rollback
    yum history: list info undo redo rollback
    chronyc: tracking sources sourcestats activity clients serverstats ntpdata makestep online offline burst waitsync
    ip address~: add change replace delete show list flush save restore
    ip link~: add set change replace delete show list property+add property+del
    ip route~: list show add change replace prepend append test delete get flush save restore
    ip neighbour~: add change replace delete get show list flush
    ip rule~: list show save restore add delete flush
    ip netns~: list show add set identify pids delete exec monitor attach
    ip maddress~: add delete show list
    ip tunnel~: add change delete show list prl 6rd
    ip tuntap~: add delete show list
    ip nexthop~: add replace delete list show get flush bucket
    ip mroute~: show list
    ip mrule~: list show add delete flush
    ip addrlabel~: list show add delete flush
    ip token~: list show set delete get
    ip ntable~: change show list
    ip tcp_metrics~: show list delete flush
    ip netconf~: show list
    ip stats: show set
    ip xfrm~: state policy monitor
    ip vrf~: show list exec identify pids
    ip l2tp~: add delete show
    ip fou~: add delete show
    ip macsec~: show add set delete offload
    ip mptcp~: endpoint limits monitor
    ip ila~: add delete list
    route: add del
    hostnamectl: status set-hostname set-chassis set-deployment set-location
    ufw: status allow deny reject limit delete insert enable disable reload reset default
    git submodule: update add init status sync foreach deinit
    git notes: add append edit show list remove
    git sparse-checkout: set add list init disable reapply
    git bundle: create verify list-heads unbundle
    git maintenance: run start stop register unregister
    git rerere: status diff remaining clear forget gc
    git lfs: install track untrack pull fetch push ls-files status prune
    mysqladmin=: status ping processlist variables extended-status create drop password kill flush-logs flush-privileges flush-tables reload refresh version shutdown debug flush-hosts flush-status flush-threads start-replica start-slave stop-replica stop-slave
    lsnrctl: status start stop reload services version
    npm audit: fix
    npm config: list get set delete edit
    npm cache: verify clean add ls
    apachectl: configtest start stop restart graceful graceful-stop status fullstatus
    nmcli general~: status hostname permissions logging
    nmcli device wifi~: list connect hotspot rescan show-password
    nft: list
    unrar: x e l lt lb v t p vb
    update-rc.d: defaults enable disable remove
    lpc=: status start stop enable disable up down clean abort restart topq
    postfix: start stop reload check status flush abort start-fg set-permissions
    dmsetup: ls info table status deps create remove suspend resume remove_all
    brctl: show addbr delbr addif delif showmacs stp setpathcost setbridgeprio setfd sethello setmaxage
    rndc: status reload reconfig flush stop halt querylog stats dumpdb freeze thaw
    xauth: list add remove generate merge extract info info
    virsh: list start shutdown destroy reboot suspend resume define undefine create edit console dominfo domstate dumpxml domiflist domblklist domifaddr autostart nodeinfo net-list pool-list snapshot-list numatune
    fail2ban-client: status start stop restart reload ping unban set
    direnv: allow deny edit reload status
    pyenv: install uninstall versions version global local shell rehash which
    nvm: install uninstall use ls ls-remote current alias
    gem=: install uninstall list update search
    bundle=: install exec update
    composer=: install update require remove dump-autoload show
    ansible-vault: encrypt decrypt view edit create rekey
    vagrant: up halt destroy ssh status reload provision suspend resume init
    minikube: start stop delete status dashboard ip tunnel
    kind: create+cluster delete+cluster get+clusters load+docker-image
    skopeo: inspect copy list-tags delete
    dotnet nuget: push delete locals add+source remove+source update+source enable+source disable+source list+source sign trust verify why
    dotnet tool: install uninstall update list run search restore
    dotnet workload: install uninstall update list search restore repair clean config elevate history
    dotnet user-secrets: init set remove clear list
    dotnet build-server: shutdown
    dotnet dev-certs: https
    nmcli agent~: secret polkit all
    ip sr=: hmac+show hmac+set tunsrc+show tunsrc+set
    ip ioam=: namespace+show namespace+add namespace+del namespace+set schema+show schema+add schema+del
    ip monitor~: all address link mroute neigh neighbour netconf nexthop nsid prefix route rule stats label all-nsid dev file
    pm2: start stop restart reload delete list status logs monit save startup
    etcdctl: get put del watch
    vault: status login kv+get kv+put kv+list kv+delete read write delete list
    wg: show set genkey pubkey genpsk
    wg-quick: up down save strip
    rclone: copy sync move ls lsd lsl delete purge check config mount
    restic: init backup snapshots restore forget prune check ls cache
  `);
  // ip の、使われることの少ない対象。操作の意味は、要約と同じ言葉で書く
  for (const n of ['maddress', 'tunnel', 'tuntap', 'nexthop', 'mroute', 'mrule', 'addrlabel', 'token', 'ntable', 'tcp_metrics', 'netconf', 'stats', 'fou', 'macsec', 'ila', 'vrf']) {
    const sub = COMMANDS.get('ip').subMap.get(n);
    /** @type {Record<string, string>} */
    const more = { prl: '、つなぐ相手の候補を変える', '6rd': '、IPv6 を通すための設定を変える', bucket: '振り分けの表を表示する' };
    addWords(`ip ${n}`, `${IP}\n${sub.ops.map((/** @type {string} */ o) => `${o} | ${more[o] && n === 'nexthop' ? more[o] : sub.sum + (more[o] || `${/^、/.test(sub.verbs[o] || '') ? '' : 'を'}${sub.verbs[o] || '扱う'}`)}`).join('\n')}`);
  }
  // 同じ書き出しのサブコマンドが 2 つ以上あるときに、先に選ばれる順
  addShort(`
    ip: address addrlabel maddress route rule neighbour neighbor ntable ntbl link l2tp fou ila macsec tunnel tunl tuntap tap token tcpmetrics tcp_metrics monitor xfrm mroute mrule netns netconf vrf sr nexthop mptcp ioam stats
    nmcli: general monitor networking radio connection device agent
    nmcli connection: show up down add edit delete reload load modify clone import export monitor
    nmcli device: status show connect reapply modify disconnect delete monitor wifi
  `);
})(typeof window !== 'undefined' ? window : globalThis);
