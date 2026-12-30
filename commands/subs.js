/*
 * サブコマンドの辞書のうち、使うことの少ないもの。
 * does は、変更が起きるかの判定（effect.js の RULES の代わり）
 *   read            変更が見つからない
 *   change          変更が起きる（sum が、起きる変更の説明になる）
 *   change:説明     変更が起きる（説明を別に書く）
 *   maybe:理由      場合による
 */
(function (root) {
  'use strict';

  const { addSubs, get } = root.CommandDict;

  // ---------- docker ----------

  const docker = get('docker').subMap;
  const FILTER = '* -f --filter =条件 | {v} に合うものだけを表示する';
  // docker start と docker container start のように、同じことをするもの
  const same = (/** @type {string[]} */ names) => Object.fromEntries(names.map((n) => [n, { ...docker.get(n), does: `same:docker ${n}` }]));

  // 裏で動かすかなど、動かすときだけのオプションは、create にはない
  const runOpts = docker.get('run').opts.split('\n').filter((/** @type {string} */ l) => !/(?:^|\s)(?:--detach|--detach-keys|--sig-proxy)(?:\s|$)/.test(l.split(' | ')[0])).join('\n');
  addSubs('docker', {
    create: { ...docker.get('run'), opts: runOpts, sum: 'イメージから新しいコンテナを作る（まだ動かさない）', nestNote: 'コンテナを動かしたときに実行される', does: 'change:コンテナを作る', say: (x) => (x.args.length ? `イメージ ${x.arg(0)} から、${x.has('--name') ? `${x.val('--name')} という名前の` : '新しい'}コンテナを作る（まだ動かさない。docker start で動かす）` : null) },
    export: { sum: 'コンテナの中のファイルを tar の形式にまとめて書き出す', args: 'コンテナ', opts: '* -o --output =ファイル:path | {v} に書き込む', does: (x) => (x.has('-o') ? 'change:ファイルを作る' : 'read'), say: (x) => (x.args.length ? `コンテナ ${x.arg(0)} の中のファイルを tar の形式にまとめて${x.has('-o') ? ` ${x.val('-o')} に` : '標準出力に'}書き出す` : null) },
    import: { sum: 'export で書き出したファイルなどから、イメージを作る', args: 'ファイルかURL:path 名前?', given: ['{1} からイメージを作る', '{1} から、イメージ {2} を作る'], opts: '-m --message =文 | 説明を {v} にする\n-c --change =命令 | Dockerfile の命令 {v} を加える', does: 'change:イメージを作る' },
    events: { sum: 'Docker で起きたこと（コンテナの開始や停止など）を、起きるたびに表示する（Ctrl+C で終わる）', args: '', opts: `* --since =日時 | {v} 以降のものを表示する\n* --until =日時 | {v} までのものを表示して終わる\n${FILTER}\n--format =形式 | {v} の形式で表示する`, does: 'read' },
    search: { sum: 'Docker Hub から、イメージを探す', args: '言葉', given: ['Docker Hub から、{1} に合うイメージを探す'], opts: `${FILTER}\n* --limit =数:num | {v} 件まで表示する\n--no-trunc | 長い所を省略しない\n--format =形式 | {v} の形式で表示する`, does: 'read' },
    swarm: { sum: 'いくつものマシンを、Swarm（1 つの大きな Docker のように使う仕組み）に加えたり、外したりする', args: '', does: 'maybe:操作による', subs: {
      init: { sum: 'このマシンを新しい Swarm の管理役にする', args: '', opts: '* --advertise-addr =アドレス | ほかのマシンに知らせるアドレスを {v} にする', does: 'change' },
      join: { sum: 'このマシンを Swarm に加える', given: ['このマシンを、{1} の Swarm に加える'], args: '接続先', opts: '* --token =トークン | 加わるためのトークン {v} を渡す', does: 'change' },
      leave: { sum: 'このマシンを Swarm から外す', args: '', opts: '* -f --force | 管理役でも外す', does: 'change' },
      'join-token': { sum: 'Swarm に加わるためのトークンを表示する', given: ['Swarm に {1} として加わるためのトークンを表示する'], args: '役割', opts: '--rotate | 新しいトークンに変える\n-q --quiet | トークンだけを表示する', does: (x) => (x.has('--rotate') ? 'change:トークンを新しくする' : 'read') },
    } },
    service: { sum: 'Swarm で動かすサービスを、調べたり、作ったり、消したりする', args: '', does: 'maybe:操作による', subs: {
      'ls list': { sum: 'サービスの一覧を表示する', args: '', opts: `${FILTER}\n-q --quiet | 番号だけを表示する`, does: 'read' },
      ps: { sum: 'サービスのコンテナがどのマシンで動いているかを表示する', args: 'サービス+', opts: `${FILTER}\n--no-trunc | 長い所を省略しない`, does: 'read' },
      inspect: { sum: 'サービスの詳しい情報を表示する', args: 'サービス+', opts: '* --pretty | 読みやすい形で表示する', does: 'read' },
      logs: { sum: 'サービスの出力（ログ）を表示する', args: 'サービス', opts: '* -f --follow | 新しく出たものを表示し続ける\n* -n --tail =行数 | 最後の {v} 行だけを表示する\n-t --timestamps | 日時を付ける', does: 'read' },
      'rm remove': { sum: 'サービスを消す', args: 'サービス+', given: ['サービス {*} を消す'], does: 'change' },
      rollback: { sum: 'サービスを、1 つ前の設定に戻す', args: 'サービス', given: ['サービス {1} を、1 つ前の設定に戻す'], does: 'change' },
      scale: { sum: 'サービスのコンテナの数を変える', args: 'サービス=数+', given: ['サービスのコンテナの数を {*} に変える'], does: 'change' },
    } },
    node: { sum: 'Swarm に入っているマシンを、調べたり、設定を変えたり、外したりする', args: '', does: 'maybe:操作による', subs: {
      'ls list': { sum: 'Swarm に入っているマシンの一覧を表示する', args: '', opts: `${FILTER}\n-q --quiet | 番号だけを表示する`, does: 'read' },
      ps: { sum: 'マシンで動いているサービスのコンテナを表示する', args: 'マシン*', does: 'read' },
      inspect: { sum: 'マシンの詳しい情報を表示する', args: 'マシン+', opts: '* --pretty | 読みやすい形で表示する', does: 'read' },
      'rm remove': { sum: 'マシンを Swarm から外す', args: 'マシン+', opts: '-f --force | 確かめずに外す', does: 'change' },
    } },
    stack: { sum: '設定ファイルに書いたサービスを Swarm でまとめて扱う', args: '', does: 'maybe:操作による', subs: {
      'deploy up': { sum: '設定ファイルに書いたサービスをまとめて動かす。または、新しくする', args: '名前', given: ['設定ファイルに書いたサービスを、スタック {1} として動かす。または、新しくする'], opts: '* -c --compose-file =ファイル:path | 設定ファイルとして {v} を使う', does: 'change:サービスを動かすか、新しくする' },
      'ls list': { sum: 'スタック（サービスをまとめたもの）の一覧を表示する', args: '', does: 'read' },
      ps: { sum: 'スタック（サービスをまとめたもの）の中のコンテナを表示する', given: ['スタック（サービスをまとめたもの）{1} の中のコンテナを表示する'], args: '名前', does: 'read' },
      services: { sum: 'スタック（サービスをまとめたもの）の中のサービスを表示する', given: ['スタック（サービスをまとめたもの）{1} の中のサービスを表示する'], args: '名前', does: 'read' },
      'rm remove down': { sum: 'スタック（サービスをまとめたもの）のサービスをすべて消す', given: ['スタック（サービスをまとめたもの）{*} のサービスをすべて消す'], args: '名前+', does: 'change' },
    } },
  });
  addSubs('docker container', same(['start', 'restart', 'kill', 'inspect', 'top', 'stats', 'cp', 'pause', 'unpause', 'rename', 'attach', 'commit', 'diff', 'port', 'update', 'wait', 'create', 'export']));
  addSubs('docker image', same(['inspect', 'pull', 'push', 'tag', 'history', 'save', 'load', 'import']));
  addSubs('docker system', { events: { ...docker.get('events'), does: 'read' } });

  // ---------- kubectl ----------

  const FILES = '* -f --filename =ファイル:path | {v} に書いたものに対して行う\n-R --recursive | ディレクトリの中もすべて読む\n-k --kustomize =場所:path | {v} の kustomization.yaml を使う';
  const DRY = '* --dry-run [=方法] | 実際には変えずに、どうなるかだけを調べる';
  const kubeDry = (/** @type {string} */ what) => (/** @type {any} */ x) => (x.has('--dry-run') && x.raw('--dry-run') !== 'none' ? 'read' : `change:${what}`);
  addSubs('kubectl', {
    replace: { sum: '今あるものを、ファイルに書いた内容に置き換える', args: '', opts: `${FILES}\n* --force | 消してから作り直す（動いているものは一度止まる）\n${DRY}`, does: kubeDry('クラスターの中のものを置き換える'), say: (x) => (x.has('-f') ? `今あるものを${x.val('-f')} に書いた内容に置き換える${x.has('--force') ? '（消してから作り直す）' : ''}` : null) },
    debug: { sum: '調べるためのコンテナを Pod に足すか、新しく作る', args: '対象 動かすコマンド*', say: (x) => (x.args.length ? `${x.arg(0)} を調べるためのコンテナを足すか、新しく作る${x.args.length > 1 ? `（中で ${x.words(x.args.slice(1))} を動かす）` : ''}` : null), opts: '* -i --stdin | 入力を渡せるようにする\n* -t --tty | 端末をつなぐ\n* --image =イメージ | イメージ {v} を使う\n* --target =コンテナ | {v} のプロセスが見えるようにする\n--copy-to =名前 | Pod のコピーを {v} という名前で作って、そちらに足す\n--share-processes | コピーの中で、プロセスがお互いに見えるようにする', does: 'change:調べるためのコンテナを作る' },
    proxy: { sum: '手元のマシンから、Kubernetes の API を使えるようにする（Ctrl+C で終わる）', args: '', opts: '* -p --port =番号:num | 手元の {v} 番で受け付ける\n--address =アドレス | {v} で受け付ける\n--accept-hosts =パターン | {v} に合うホスト名からの要求だけを受け付ける', does: 'read', say: (x) => (x.has('-p') ? `手元のマシンの ${x.val('-p')} 番のポートから、Kubernetes の API を使えるようにする（Ctrl+C で終わる）` : null) },
    attach: { sum: '動いているコンテナに、画面をつなぐ', args: 'Pod', given: ['Pod {1} で動いているコンテナに、画面をつなぐ'], opts: '* -c --container =コンテナ | コンテナ {v} につなぐ\n* -i --stdin | 入力を渡せるようにする\n* -t --tty | 端末をつなぐ', does: 'maybe:つないだあとの操作による' },
    'api-versions': { sum: 'クラスターで使える API の版の一覧を表示する', args: '', does: 'read' },
    kustomize: { sum: 'kustomization.yaml から作った設定を表示する', args: '場所:path?', given: ['{1} の kustomization.yaml から作った設定を表示する'], opts: '-o --output =ファイル:path | {v} に書き込む', does: (x) => (x.has('-o') ? 'change:ファイルに書き込む' : 'read'), say: (x) => (x.has('-o') ? `${x.args.length ? `${x.arg(0)} の ` : ''}kustomization.yaml から作った設定を${x.val('-o')} に書き込む` : null) },
    options: { sum: 'どのサブコマンドでも使えるオプションの一覧を表示する', args: '', does: 'read' },
    certificate: { sum: '証明書を出してほしいという要求（CSR）を、認めたり、断ったりする', args: '', does: 'maybe:操作による', subs: {
      approve: { sum: '証明書の要求（CSR）を認める', args: 'CSRの名前+', given: ['証明書の要求（CSR） {*} を認める'], does: 'change' },
      deny: { sum: '証明書の要求（CSR）を断る', args: 'CSRの名前+', given: ['証明書の要求（CSR） {*} を断る'], does: 'change' },
    } },
    plugin: { sum: 'kubectl に足したコマンド（プラグイン）を調べる', args: '', does: 'read', subs: { list: { sum: 'kubectl に足したコマンドの一覧を表示する', args: '', does: 'read' } } },
  });
  addSubs('kubectl config', {
    'get-clusters': { sum: '設定に書いてあるクラスターの一覧を表示する', args: '', does: 'read' },
    'get-users': { sum: '設定に書いてあるユーザーの一覧を表示する', args: '', does: 'read' },
    set: { sum: '設定の値を変える', args: '項目 値', given: [null, '設定 {1} を {2} にする'], does: 'change' },
    unset: { sum: '設定の値を消す', args: '項目', given: ['設定 {1} を消す'], does: 'change' },
    'rename-context': { sum: '接続先の設定の名前を変える', args: '今の名前 新しい名前', given: [null, '接続先の設定 {1} の名前を {2} に変える'], does: 'change' },
    'delete-context': { sum: '接続先の設定を消す', args: '名前', given: ['接続先の設定 {1} を消す'], does: 'change' },
    'delete-cluster': { sum: '設定から、クラスターの情報を消す', args: '名前', given: ['設定から、クラスター {1} の情報を消す（クラスターそのものは消えない）'], does: 'change' },
    'delete-user': { sum: '設定から、ユーザーの情報を消す', args: '名前', given: ['設定から、ユーザー {1} の情報を消す'], does: 'change' },
    'set-cluster': { sum: '設定に、クラスターの情報を書き込む', args: '名前', opts: '* --server =URL:url | 接続先を {v} にする\n--certificate-authority =ファイル:path | 証明書を確かめるのに {v} を使う\n--insecure-skip-tls-verify | 証明書を確かめない', does: 'change' },
    'set-credentials': { sum: '設定に、ユーザーの情報を書き込む', args: '名前', opts: '--token =トークン | トークンを {v} にする\n--client-certificate =ファイル:path | 証明書として {v} を使う\n--client-key =ファイル:path | 秘密鍵として {v} を使う', does: 'change' },
  });

  // ---------- terraform ----------

  const TF = '-no-color | 色を付けない';
  addSubs('terraform', {
    refresh: { style: 'long', sum: '記録（state）を、今の実際の状態に合わせる（今は apply -refresh-only を使う）', args: '', opts: `* -target =リソース | {v} だけに絞る\n* -var =名前=値 | 変数 {v} を渡す\n* -var-file =ファイル:path | 変数を {v} から読む\n${TF}`, does: 'change:Terraform の記録を書き換える' },
    console: { style: 'long', sum: '式を打つと、結果を表示する画面を開く', args: '', opts: '* -var =名前=値 | 変数 {v} を渡す\n-var-file =ファイル:path | 変数を {v} から読む', does: 'read' },
    graph: { style: 'long', sum: '設定に書いたもののつながりを、図にするための形式（DOT）で表示する', args: '', opts: '-type =種類 | {v} の図にする', does: 'read' },
    get: { style: 'long', sum: '設定で使っているモジュール（部品）を取ってくる', args: '', opts: '* -update | 新しい版があれば取ってくる', does: 'change' },
    taint: { style: 'long', sum: 'リソースに、次の apply で作り直す（taint）指定を付ける', args: 'リソース', given: ['リソース {1} に、次の apply で作り直す（taint）指定を付ける'], does: 'change' },
    untaint: { style: 'long', sum: 'リソースから、作り直す（taint）指定を外す', args: 'リソース', given: ['リソース {1} から、作り直す（taint）指定を外す'], does: 'change' },
    providers: { style: 'long', sum: '設定で使っているプロバイダー（AWS などを操作する部品）を表示する', args: '', does: 'read', subs: {
      lock: { style: 'long', sum: 'プロバイダーの確認用の値を記録のファイルに書き込む', args: 'プロバイダー*', opts: '* -platform =種類 | {v} 用の値も書き込む', does: 'change' },
      schema: { style: 'long', sum: 'プロバイダーで書ける設定の一覧を表示する', args: '', opts: '* -json | JSON で表示する', does: 'read' },
      mirror: { style: 'long', sum: 'プロバイダーを手元のディレクトリに取ってくる', args: '場所:path', given: ['プロバイダーを {1} に取ってくる'], does: 'change' },
    } },
    'force-unlock': { style: 'long', sum: 'ほかの人がロック（ほかの人が作業中という記録）を、無理に外す', args: '番号', given: ['ロック（ほかの人が作業中という記録）{1} を、無理に外す'], opts: '* -force | 確認せずに外す', does: 'change' },
    login: { style: 'long', sum: 'Terraform Cloud などにログインして、トークンを保存する', given: ['{1} にログインして、トークンを保存する'], args: 'ホスト?', does: 'change' },
    logout: { style: 'long', sum: '保存したトークンを消す', given: ['{1} のトークンを消す'], args: 'ホスト?', does: 'change' },
    test: { style: 'long', sum: 'テストのファイルに書いた確認を動かす（実際にものを作って確かめ、終わったら消すこともある）', args: '', opts: '* -filter =ファイル:path | {v} だけを動かす\n-verbose | 途中でしていることも表示する', does: 'maybe:テストの内容による' },
  });
  addSubs('terraform state', {
    push: { style: 'long', sum: '手元の記録を置き場所に書き込む', args: 'ファイル:path', given: ['記録 {1} を置き場所に書き込む'], opts: '-force | 古い記録でも書き込む', does: 'change' },
    'replace-provider': { style: 'long', sum: '記録の中の、プロバイダーの名前を置き換える', args: '元 新しいもの', given: [null, '記録の中の、プロバイダー {1} を {2} に置き換える'], opts: '-auto-approve | 確認せずに置き換える', does: 'change' },
  });

  // ---------- svn ----------

  const MSG = '* -m --message =文 | 変更の説明を {v} にする\n-F --file =ファイル:path | 変更の説明を {v} から読む';
  addSubs('svn', {
    'propset pset ps': { sum: 'ファイルやディレクトリに、設定（属性）を付ける', args: '属性 値 対象:path+', given: [null, null, '{3} の属性 {1} を {2} にする'], opts: '* -R --recursive | 中のものにも付ける\n* -F --file =ファイル:path | 値を {v} から読む\n--revprop | リビジョンの属性を変える\n-r --revision =リビジョン | リビジョン {v} に対して行う\n-q --quiet | 途中の知らせを表示しない', does: 'change:ファイルの属性を変える', say: (x) => (x.has('-F') && x.args.length > 1 ? `${x.join(x.args.slice(1))} の属性 ${x.arg(0)} を${x.val('-F')} の中身にする` : null) },
    'propget pget pg': { sum: '属性の値を表示する', args: '属性 対象:path*', given: ['属性 {1} の値を表示する', '{2} の属性 {1} の値を表示する'], opts: '* -R --recursive | 中のものもすべて表示する\n--strict | 値だけをそのまま表示する\n-r --revision =リビジョン | リビジョン {v} の値を表示する', does: 'read' },
    'proplist plist pl': { sum: '付いている属性の一覧を表示する', args: '対象:path*', given: ['{*} に付いている属性の一覧を表示する'], opts: '* -v --verbose | 値も表示する\n* -R --recursive | 中のものもすべて表示する\n-q --quiet | 途中の知らせを表示しない', does: 'read' },
    'propdel pdel pd': { sum: '属性を消す', args: '属性 対象:path*', given: ['属性 {1} を消す', '{2} の属性 {1} を消す'], opts: '* -R --recursive | 中のものからも消す\n-q --quiet | 途中の知らせを表示しない', does: 'change' },
    'propedit pedit pe': { sum: '属性の値をエディターで編集する', args: '属性 対象:path+', given: [null, '{2} の属性 {1} をエディターで編集する'], opts: `--editor-cmd =コマンド:prog | エディターとして {v} を使う\n${MSG}`, does: 'change:ファイルの属性を変える' },
    import: { sum: '手元のファイル一式をリポジトリに初めて入れる', args: '元:path URL:url?', given: ['{1} の中身をリポジトリに初めて入れる', '{1} の中身を{2} に初めて入れる'], opts: `${MSG}\n--no-ignore | 無視するルールのファイルも入れる\n-q --quiet | 途中の知らせを表示しない`, does: 'change:リポジトリにファイルを入れる' },
    mkdir: { sum: '記録するディレクトリを作る', args: '場所+', given: ['記録するディレクトリ {*} を作る'], opts: `* --parents | 途中のディレクトリもまとめて作る\n${MSG}`, does: 'change' },
    lock: { sum: 'ほかの人が変えられないように、ファイルにロックをかける', args: '対象+', given: ['ほかの人が変えられないように、{*} にロックをかける'], opts: '* -m --message =文 | 理由を {v} と書く\n--force | ほかの人のロックを奪う', does: 'change' },
    unlock: { sum: 'ファイルのロックを外す', args: '対象+', given: ['{*} のロックを外す'], opts: '--force | ほかの人のロックも外す', does: 'change' },
    relocate: { sum: 'リポジトリの URL が変わったときに、手元の記録を新しい URL に直す', given: ['リポジトリの URL が変わったときに、手元の記録を {1} に直す', 'リポジトリの URL が {1} から {2} に変わったので、手元の記録を直す'], args: 'URL:url*', does: 'change' },
    'changelist cl': { sum: '変えたファイルに、変更リスト（まとめてコミットするためのグループ）の名前を付ける', args: '名前 対象:path*', given: [null, '{2} を変更リスト {1} に入れる'], opts: '--remove | 変更リストから外す', does: 'change' },
    upgrade: { sum: '手元の記録を新しい形に直す', given: ['{*} の記録を新しい形に直す'], args: '場所:path*', does: 'change' },
    patch: { sum: 'パッチのファイルの変更を手元のファイルに加える', args: 'パッチ:path 場所:path?', given: ['{1} の変更を手元のファイルに加える'], opts: '* --dry-run | 実際には変えずに、どうなるかだけを表示する\n--strip =段数:num | 名前のはじめから {v} 段を取り除く', does: (x) => (x.has('--dry-run') ? 'read' : 'change') },
    mergeinfo: { sum: 'どのリビジョンがマージしてあるかを表示する', given: ['{1} のどのリビジョンがマージしてあるかを表示する', '{1} のどのリビジョンが、{2} にマージしてあるかを表示する'], args: '元 先:path?', opts: '* --show-revs =種類{merged:マージしてあるもの;eligible:まだのもの} | {v} を表示する', does: 'read' },
    help: { sum: '使い方を表示する', given: ['svn の {1} の使い方を表示する'], args: 'サブコマンド*', does: 'read' },
  });

  // ---------- helm、gh、npm、パッケージ ----------

  const REL = 'リリース';
  addSubs('helm', {
    get: { sum: '入れたリリースの情報を表示する', args: '', does: 'read', subs: {
      values: { sum: '入れたときの設定の値を表示する', args: REL, given: ['リリース {1} の設定の値を表示する'], opts: '* -a --all | 決めていない値もすべて表示する\n--revision =番号:num | {v} 回目のものを表示する\n-o --output =形式 | {v} の形式で表示する', does: 'read' },
      manifest: { sum: '入れたときに作られた、Kubernetes の設定を表示する', args: REL, given: ['リリース {1} で作られた、Kubernetes の設定を表示する'], opts: '--revision =番号:num | {v} 回目のものを表示する', does: 'read' },
      notes: { sum: '入れたあとに出る案内を、もう一度表示する', given: ['リリース（入れたアプリ）{1} の、入れたあとに出る案内をもう一度表示する'], args: REL, does: 'read' },
      hooks: { sum: '決まったときに動かすものの設定を表示する', given: ['リリース（入れたアプリ）{1} の、決まったときに動かすものの設定を表示する'], args: REL, does: 'read' },
      all: { sum: 'リリースの情報をすべて表示する', args: REL, does: 'read' },
    } },
    'show inspect': { sum: 'チャート（アプリを入れるための設定をまとめたパッケージ）の情報を表示する', args: '', does: 'read', subs: {
      values: { sum: 'チャートで決められる値の一覧を表示する', args: 'チャート', given: ['チャート {1} で決められる値の一覧を表示する'], opts: '--version =版 | 版 {v} を表示する', does: 'read' },
      chart: { sum: 'チャートの名前や版などを表示する', args: 'チャート', opts: '--version =版 | 版 {v} を表示する', does: 'read' },
      readme: { sum: 'チャートの説明書を表示する', args: 'チャート', opts: '--version =版 | 版 {v} を表示する', does: 'read' },
      all: { sum: 'チャートの情報をすべて表示する', args: 'チャート', opts: '--version =版 | 版 {v} を表示する', does: 'read' },
    } },
    'pull fetch': { sum: 'チャートを手元に取ってくる', args: 'チャート+', given: ['チャート {*} を手元に取ってくる'], opts: '* --untar | 展開する\n* --version =版 | 版 {v} を取ってくる\n-d --destination =場所:path | {v} に置く', does: 'change' },
    create: { sum: '新しいチャートのひな形を作る', args: '名前:path', given: ['新しいチャート {1} のひな形を作る'], does: 'change' },
    package: { sum: 'チャートを 1 つのファイルにまとめる', args: '場所:path+', given: ['チャート {*} を 1 つのファイルにまとめる'], opts: '-d --destination =場所:path | {v} に置く\n--version =版 | 版を {v} にする', does: 'change' },
    push: { sum: 'まとめたチャートをリポジトリに送る', args: 'ファイル:path 送り先', given: [null, 'チャート {1} を {2} に送る'], does: 'change' },
    'dependency dep dependencies': { sum: 'チャートが使っている、ほかのチャートを調べたり、取ってきたりする', args: '', does: 'maybe:操作による', subs: {
      'list ls': { sum: '使っているチャートの一覧を表示する', given: ['チャート {1} が使っているチャートの一覧を表示する'], args: '場所:path', does: 'read' },
      'update up': { sum: '使っているチャートを取ってきて、記録を新しくする', given: ['チャート {1} が使っているチャートを取ってきて、記録を新しくする'], args: '場所:path', does: 'change' },
      build: { sum: '記録のとおりに、使っているチャートを取ってくる', given: ['記録のとおりに、チャート {1} が使っているチャートを取ってくる'], args: '場所:path', does: 'change' },
    } },
    test: { sum: 'リリースに付いているテストを動かす', args: REL, given: ['リリース {1} に付いているテストを動かす'], opts: '--logs | テストの出力も表示する', does: 'maybe:テストの内容による' },
    env: { sum: 'helm が使う設定の場所などを表示する', args: '', does: 'read' },
  });

  const PR = '番号かブランチ?';
  addSubs('gh pr', {
    edit: { sum: 'プルリクエストの題名や説明などを変える', given: ['プルリクエスト {1} の題名や説明などを変える'], args: PR, opts: '* -t --title =題名 | 題名を {v} にする\n* -b --body =文 | 説明を {v} にする\n--add-label =ラベル | ラベル {v} を付ける\n--add-reviewer =人 | {v} に確認を頼む\n-B --base =ブランチ | 取り込む先を {v} にする', does: 'change' },
    ready: { sum: '下書きのプルリクエストを、確認してもらえる状態にする', given: ['下書きのプルリクエスト {1} を、確認してもらえる状態にする'], args: PR, opts: '--undo | 下書きに戻す', does: 'change' },
    reopen: { sum: '閉じたプルリクエストを、もう一度開く', args: '番号かブランチ', given: ['閉じたプルリクエスト {1} を、もう一度開く'], does: 'change' },
  });
  addSubs('gh issue', {
    edit: { sum: 'Issue の題名や説明などを変える', args: '番号+', given: ['Issue {*} の題名や説明などを変える'], opts: '* -t --title =題名 | 題名を {v} にする\n* -b --body =文 | 説明を {v} にする\n--add-label =ラベル | ラベル {v} を付ける\n--add-assignee =人 | 担当に {v} を加える', does: 'change' },
    reopen: { sum: '閉じた Issue を、もう一度開く', args: '番号', given: ['閉じた Issue {1} を、もう一度開く'], does: 'change' },
    delete: { sum: 'Issue を消す', args: '番号', given: ['Issue {1} を消す'], opts: '--yes | 確認せずに消す', does: 'change' },
    status: { sum: '自分に関係のある Issue を表示する', args: '', does: 'read' },
  });
  addSubs('gh repo', {
    edit: { sum: 'リポジトリの設定を変える', args: 'リポジトリ?', opts: '-d --description =文 | 説明を {v} にする\n--default-branch =ブランチ | 既定のブランチを {v} にする\n--visibility =範囲 | 見られる範囲を {v} にする', does: 'change' },
    rename: { sum: 'リポジトリの名前を変える', args: '新しい名前?', given: ['リポジトリの名前を {1} に変える'], opts: '-y --yes | 確認せずに変える\n-R --repo =リポジトリ | {v} に対して行う', does: 'change' },
    sync: { sum: 'フォークしたリポジトリなどを元のリポジトリに合わせて新しくする', given: ['リポジトリ {1} を、元のリポジトリに合わせて新しくする'], args: 'リポジトリ?', opts: '-b --branch =ブランチ | ブランチ {v} を新しくする\n--force | 食い違う変更を捨てて合わせる', does: 'change' },
    archive: { sum: 'リポジトリを読むだけの状態にする', args: 'リポジトリ?', opts: '-y --yes | 確認せずに変える', does: 'change' },
  });
  addSubs('gh', {
    status: { sum: '自分に関係のある Issue やプルリクエストなどを表示する', args: '', does: 'read' },
    secret: { sum: 'GitHub Actions で使うシークレット（隠しておく値）を、調べたり、決めたり、消したりする', args: '', does: 'maybe:操作による', subs: {
      'list ls': { sum: '隠しておく値の、名前の一覧を表示する', args: '', does: 'read' },
      set: { sum: '隠しておく値を保存する', args: '名前', given: ['隠しておく値 {1} を保存する'], opts: '* -b --body =値 | 値を {v} にする（履歴に残る）\n-e --env =環境 | 環境 {v} で使う値にする\n-R --repo =リポジトリ | {v} に対して行う', does: 'change' },
      'delete remove': { sum: '隠しておく値を消す', args: '名前', given: ['隠しておく値 {1} を消す'], does: 'change' },
    } },
    variable: { sum: 'GitHub Actions で使う変数を、調べたり、決めたり、消したりする', args: '', does: 'maybe:操作による', subs: {
      'list ls': { sum: '値の一覧を表示する', args: '', does: 'read' },
      set: { sum: '値を保存する', args: '名前', given: ['値 {1} を保存する'], opts: '* -b --body =値 | 値を {v} にする', does: 'change' },
      'delete remove': { sum: '値を消す', args: '名前', given: ['値 {1} を消す'], does: 'change' },
    } },
    gist: { sum: 'Gist（短いメモやコードの置き場所）を、調べたり、作ったり、変えたりする', args: '', does: 'maybe:操作による', subs: {
      'create new': { sum: 'Gist を作る', args: 'ファイル:path*', given: ['{*} から Gist を作る'], opts: '* -p --public | 誰でも見つけられるようにする\n* -d --desc =文 | 説明を {v} にする', does: 'change' },
      'list ls': { sum: '自分の Gist の一覧を表示する', args: '', does: 'read' },
      view: { sum: 'Gist の中身を表示する', given: ['Gist {1} の中身を表示する'], args: '番号かURL?', does: 'read' },
      edit: { sum: 'Gist を編集する', given: ['Gist {1} を編集する'], args: '番号かURL', does: 'change' },
      delete: { sum: 'Gist を消す', given: ['Gist {1} を消す'], args: '番号かURL', does: 'change' },
    } },
  });
  addSubs('gh release', {
    edit: { sum: 'リリースの説明などを変える', args: 'タグ', given: ['リリース {1} の説明などを変える'], does: 'change' },
    upload: { sum: 'リリースに、ファイルを付ける', args: 'タグ ファイル:path+', given: [null, 'リリース {1} に、{2} を付ける'], opts: '--clobber | 同じ名前のファイルがあれば、置き換える', does: 'change' },
    delete: { sum: 'リリースを消す', args: 'タグ', given: ['リリース {1} を消す'], opts: '-y --yes | 確認せずに消す\n--cleanup-tag | タグも消す', does: 'change' },
  });

  addSubs('npm', {
    'dist-tag': { sum: '公開したパッケージの版に付けるタグ（latest など）を、調べたり、付けたり、外したりする', args: '操作 値*', does: (x) => (/^(?:ls|)$/.test(x.args[0] || '') ? 'read' : 'change:公開したパッケージの目印を変える') },
    owner: { sum: 'パッケージを公開できる人を、調べたり、加えたり、外したりする', args: '操作 値*', does: (x) => (/^(?:ls|)$/.test(x.args[0] || '') ? 'read' : 'change:パッケージを公開できる人を変える') },
    deprecate: { sum: '公開した版に、もう使わないでほしいという案内を付ける', args: 'パッケージ@版 案内', given: [null, '{1} に、{2} という案内を付ける'], does: 'change' },
    pkg: { sum: 'package.json の値を調べる。または、変える', args: '操作 値*', does: (x) => (x.args[0] === 'get' ? 'read' : 'change:package.json を書き換える') },
    get: { sum: '設定の値を表示する', args: '項目*', given: ['npm の設定 {*} の値を表示する'], does: 'read' },
    set: { sum: '設定の値を変える', args: '項目=値+', given: ['npm の設定 {*} を決める'], does: 'change' },
    diff: { sum: 'パッケージの版どうしの違いを表示する', given: ['公開された版どうしの、{*} の中身の違いを表示する'], args: '場所*', opts: '* --diff =パッケージ | {v} と比べる', does: 'read' },
    query: { sum: '条件に合う、入れたパッケージを表示する', args: '条件', does: 'read' },
  });

  addSubs('snap', {
    connections: { sum: 'アプリが使える権限のつながりを表示する', args: 'アプリ?', does: 'read' },
    connect: { sum: 'アプリに、権限を使えるようにする', args: '権限 相手?', given: ['権限 {1} を使えるようにする'], does: 'change' },
    disconnect: { sum: 'アプリから、権限を外す', args: '権限 相手?', given: ['権限 {1} を外す'], does: 'change' },
    enable: { sum: '止めていたアプリを使えるようにする', args: 'アプリ', given: ['アプリ {1} を使えるようにする'], does: 'change' },
    disable: { sum: 'アプリを消さずに、使えなくする', args: 'アプリ', given: ['アプリ {1} を消さずに使えなくする'], does: 'change' },
    start: { sum: 'アプリのサービスを起動する', args: 'サービス+', given: ['サービス {*} を起動する'], opts: '--enable | 次からも自動で起動する', does: 'change' },
    stop: { sum: 'アプリのサービスを止める', args: 'サービス+', given: ['サービス {*} を止める'], opts: '--disable | 次からも自動で起動しない', does: 'change' },
    restart: { sum: 'アプリのサービスを起動し直す', args: 'サービス+', given: ['サービス {*} を起動し直す'], does: 'change' },
    logs: { sum: 'アプリのサービスのログを表示する', given: ['{*} のサービスのログを表示する'], args: 'サービス+', opts: '* -f | 新しく出たものを表示し続ける\n* -n =行数 | 最後の {v} 行を表示する', does: 'read' },
    get: { sum: 'アプリの設定を表示する', given: ['アプリ {1} の設定を表示する', 'アプリ {1} の設定 {2} を表示する'], args: 'アプリ 項目*', does: 'read' },
    set: { sum: 'アプリの設定を変える', args: 'アプリ 項目=値+', given: [null, 'アプリ {1} の設定を {2} に変える'], does: 'change' },
    changes: { sum: '最近行った変更の一覧を表示する', args: '', does: 'read' },
    version: { sum: 'snap の版を表示する', args: '', does: 'read' },
  });
  addSubs('pip', {
    config: { sum: 'pip の設定を、調べたり、変えたりする', args: '操作 値*', does: (x) => (/^(?:list|get|debug)$/.test(x.args[0] || '') ? 'read' : 'change:pip の設定を変える') },
    cache: { sum: 'pip のキャッシュ（取ってきて残しているファイル）を、調べたり、消したりする', args: '操作 値*', does: (x) => (/^(?:dir|info|list)$/.test(x.args[0] || '') ? 'read' : 'change:取っておいたファイルを消す') },
    wheel: { sum: 'パッケージを、入れる前の形式（wheel）のファイルにする', args: 'パッケージ*', opts: '* -w --wheel-dir =場所:path | {v} に置く\n* -r --requirement =ファイル:path | {v} に書いたパッケージに対して行う\n--no-deps | 必要な別のパッケージを含めない', does: 'change' },
    index: { sum: 'パッケージの公開されている版を調べる', args: '操作 パッケージ', does: 'read' },
    hash: { sum: 'ファイルの確認用の値を表示する', args: 'ファイル:path+', opts: '-a --algorithm =方式 | 方式を {v} にする', does: 'read' },
    inspect: { sum: '入っているパッケージの詳しい情報を、JSON で表示する', args: '', does: 'read' },
  });
  addSubs('apt', {
    reinstall: { sum: '入っているパッケージを、もう一度入れ直す', args: 'パッケージ+', given: ['パッケージ {*} を、もう一度入れ直す'], opts: '* -y --yes --assume-yes | 確認にすべて「はい」と答える', does: 'change' },
    'build-dep': { sum: 'パッケージを作るのに必要なものを入れる', args: 'パッケージ+', given: ['パッケージ {*} を作るのに必要なものを入れる'], opts: '* -y --yes --assume-yes | 確認にすべて「はい」と答える', does: 'change' },
    source: { sum: 'パッケージのソースコードを取ってくる', args: 'パッケージ+', given: ['パッケージ {*} のソースコードを取ってくる'], does: 'change' },
    changelog: { sum: 'パッケージの変更の記録を表示する', args: 'パッケージ+', given: ['パッケージ {*} の変更の記録を表示する'], does: 'read' },
    showsrc: { sum: 'ソースコードのパッケージの情報を表示する', given: ['パッケージ {*} の、ソースコードの情報を表示する'], args: 'パッケージ+', does: 'read' },
  });
  addSubs('apt-cache', {
    madison: { sum: 'パッケージの、選べる版の一覧を表示する', args: 'パッケージ+', given: ['パッケージ {*} の、選べる版の一覧を表示する'], does: 'read' },
    showpkg: { sum: 'パッケージの、版とほかのパッケージとのつながりを表示する', args: 'パッケージ+', does: 'read' },
    showsrc: { sum: 'ソースコードのパッケージの情報を表示する', given: ['パッケージ {*} の、ソースコードの情報を表示する'], args: 'パッケージ+', does: 'read' },
    pkgnames: { sum: 'パッケージの名前をすべて表示する', args: 'はじめの文字?', given: ['名前が {1} で始まるパッケージをすべて表示する'], does: 'read' },
    stats: { sum: 'パッケージの一覧の、数などを表示する', args: '', does: 'read' },
  });
  addSubs('systemctl', {
    clean: { sum: 'サービスが使っていたファイル（キャッシュや状態など）を消す', args: 'サービス+', given: ['サービス {*} が使っていたファイルを消す'], opts: '* --what =種類 | {v}（cache、state、logs など）を消す', does: 'change' },
    freeze: { sum: 'サービスのプロセスを一時的に動かなくする', args: 'サービス+', given: ['サービス {*} のプロセスを一時的に動かなくする'], does: 'change' },
    thaw: { sum: 'freeze で動かなくしたサービスを元に戻す', args: 'サービス+', given: ['freeze で動かなくしたサービス {*} を元に戻す'], does: 'change' },
    revert: { sum: 'サービスの設定を、はじめに入っていたものに戻す', args: 'サービス+', given: ['サービス {*} の設定を、はじめに入っていたものに戻す'], does: 'change' },
    'soft-reboot': { sum: 'カーネル（OS の中心）はそのままで、ほかをすべて起動し直す', args: '', does: 'change' },
    whoami: { sum: 'プロセスがどのサービスのものかを表示する', args: '番号*', given: ['番号が {*} のプロセスがどのサービスのものかを表示する'], does: 'read' },
  });
})(typeof window !== 'undefined' ? window : globalThis);
