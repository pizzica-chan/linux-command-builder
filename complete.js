/*
 * Tab キーでの補完。カーソルの位置に書けるもの（コマンド、サブコマンド、オプション、その値など）を探す。
 *
 * complete(文字列, カーソルの位置, { aliases }) は、{ start, prefix, items, common, note, more } を返す。
 *   start   置き換える所の始まり（終わりはカーソルの位置）
 *   items   候補。{ text: 入れる文字, show: 一覧に出す形, desc: 説明, tail: 後ろに付ける文字 }
 *   common  候補のどれにも共通する、始まりの文字
 *   note    候補がないときに、ここに何を書くかを伝える文。候補があるときは、断り書き
 * ファイルの一覧は、ブラウザからは見られない。/ で始まる場所は、どのマシンにもよくあるものだけを出す
 */
(function (root) {
  'use strict';

  const { explain, opText, nextName, UNARY, BINARY } = root.CommandExplain;
  const { COMMANDS, descOf, sumOf } = root.CommandDict;
  const { specPath, wrapAt, namesOf } = root.CommandAnalyze;
  const { SIGNALS, DATE, symbolicMode } = root.CommandValues;

  // カーソルの位置に入れて、そこを 1 つの語として読ませるための文字
  const MARK = '\ue000';

  // よくある場所。/ で終わるものはディレクトリ
  const PLACES = {
    '/bin/': '基本のコマンド',
    '/boot/': '起動に使うファイル（カーネルなど）',
    '/dev/': 'ディスクや端末などの機器',
    '/dev/null': '書いたものを捨てる所。読むと空',
    '/dev/random': '乱数が出てくる所',
    '/dev/sda': '1 台目のディスク',
    '/dev/shm/': 'メモリの上に作る、一時的なファイルの置き場',
    '/dev/stderr': '標準エラー出力',
    '/dev/stdin': '標準入力',
    '/dev/stdout': '標準出力',
    '/dev/urandom': '乱数が出てくる所（待たされない）',
    '/dev/zero': '0 が出続ける所',
    '/etc/': '設定ファイル',
    '/etc/cron.d/': '決まった時刻に動かすもの（cron）の設定',
    '/etc/crontab': '決まった時刻に動かすもの（cron）の表',
    '/etc/environment': 'ログインしたときに入る環境変数',
    '/etc/fstab': '起動したときにつなぐ（マウントする）ディスクの表',
    '/etc/group': 'グループの一覧',
    '/etc/hostname': 'マシンの名前',
    '/etc/hosts': '名前と IP アドレスの対応表',
    '/etc/logrotate.d/': 'ログの切り替えの設定',
    '/etc/nginx/': 'nginx の設定',
    '/etc/nginx/nginx.conf': 'nginx の設定ファイル',
    '/etc/os-release': 'OS の名前と版',
    '/etc/passwd': 'ユーザーの一覧',
    '/etc/profile': 'ログインしたときに読み込む、全員の設定',
    '/etc/resolv.conf': '名前を調べる相手（DNS サーバー）の設定',
    '/etc/shadow': '暗号化したパスワード（管理者だけが読める）',
    '/etc/ssh/': 'SSH の設定',
    '/etc/ssh/ssh_config': 'SSH でつなぐ側の設定',
    '/etc/ssh/sshd_config': 'SSH を受け付ける側の設定',
    '/etc/ssl/certs/': '証明書',
    '/etc/sudoers': 'sudo を使える人の設定（visudo で直す）',
    '/etc/sysctl.conf': 'カーネルの設定',
    '/etc/systemd/system/': '自分で作ったサービスの設定',
    '/home/': 'ユーザーごとのホームディレクトリ',
    '/lib/': '基本のライブラリ',
    '/media/': 'USB メモリなどをつなぐ所',
    '/mnt/': 'ディスクを一時的につなぐ所',
    '/opt/': 'あとから入れたアプリ',
    '/proc/': '動いているプロセスと、カーネルの情報',
    '/proc/cpuinfo': 'CPU の情報',
    '/proc/loadavg': 'マシンの混み具合',
    '/proc/meminfo': 'メモリの情報',
    '/proc/version': 'カーネルの版',
    '/root/': '管理者（root）のホームディレクトリ',
    '/run/': '動いている間だけ使うファイル（プロセスの番号など）',
    '/srv/': 'サーバーが配るファイル',
    '/sys/': '機器とカーネルの情報',
    '/tmp/': '一時的なファイル。起動し直すと消えることが多い',
    '/usr/': 'コマンドやライブラリ',
    '/usr/bin/': 'ほとんどのコマンド',
    '/usr/lib/': 'ライブラリ',
    '/usr/local/': '自分で入れたもの',
    '/usr/local/bin/': '自分で入れたコマンド',
    '/usr/sbin/': '管理者が使うコマンド',
    '/usr/share/': '説明書や、共通で使うファイル',
    '/var/': 'ログやデータなど、動かすうちに増えるもの',
    '/var/cache/': '作り直せる、一時的なデータ',
    '/var/lib/': 'アプリのデータ',
    '/var/lib/docker/': 'Docker のイメージやデータ',
    '/var/lib/mysql/': 'MySQL のデータ',
    '/var/log/': 'ログ',
    '/var/log/auth.log': 'ログインや sudo の記録（Ubuntu など）',
    '/var/log/messages': 'システム全体のログ（Red Hat 系）',
    '/var/log/nginx/': 'nginx のログ',
    '/var/log/nginx/access.log': 'nginx に来たアクセスの記録',
    '/var/log/nginx/error.log': 'nginx のエラーの記録',
    '/var/log/secure': 'ログインや sudo の記録（Red Hat 系）',
    '/var/log/syslog': 'システム全体のログ（Ubuntu など）',
    '/var/run/': '動いている間だけ使うファイル（/run と同じ）',
    '/var/spool/cron/': 'ユーザーごとの cron の表',
    '/var/tmp/': '一時的なファイル。起動し直しても残る',
    '/var/www/': 'Web サーバーが配るファイル',
    '/var/www/html/': 'Web サーバーが配るページ',
    '~/': '自分のホームディレクトリ',
    '~/.bash_history': '打ったコマンドの履歴',
    '~/.bash_profile': 'ログインしたときに読み込む設定',
    '~/.bashrc': 'シェルを開いたときに読み込む設定', '~/.zshrc': 'zsh を開いたときに読み込む設定',
    '~/.profile': 'ログインしたときに読み込む設定',
    '~/.ssh/': 'SSH の鍵と設定',
    '~/.ssh/authorized_keys': 'この鍵を持つ人のログインを許す、公開鍵の一覧',
    '~/.ssh/config': 'SSH でつなぐ相手ごとの設定',
    '~/.ssh/id_ed25519': 'SSH の秘密鍵',
    '~/.ssh/known_hosts': 'つないだことのある相手の鍵',
  };

  // 辞書では自由に書く値にしているが、決まったものをよく使う所。オプションの値は「コマンド 名前」、引数は「コマンド」で探す
  const METHODS = { GET: '取り出す', POST: '送って作る', PUT: '送って置き換える', PATCH: '送って一部を変える', DELETE: '消す', HEAD: '見出し（ヘッダー）だけを取り出す', OPTIONS: '使える方法を調べる' };
  const KINDS = {
    pods: 'コンテナをまとめた単位', deployments: 'Pod を決めた数だけ動かす設定', services: 'Pod への入り口', nodes: 'Pod を動かすマシン', namespaces: '名前を分ける区切り', configmaps: '設定の値', secrets: '隠しておく値', ingress: '外からの HTTP の入り口',
    jobs: '1 回だけ動かすもの', cronjobs: '決まった時刻に動かすもの', statefulsets: 'データを持つ Pod をまとめて動かす設定', daemonsets: 'すべてのマシンで 1 つずつ動かす設定', replicasets: 'Pod の数を保つもの', persistentvolumeclaims: 'データの置き場の要求', events: '最近起きたこと', all: '主な種類をまとめて',
  };
  // git の設定の名前
  const GIT = {
    'user.name': 'コミットに残す自分の名前', 'user.email': 'コミットに残す自分のメールアドレス', 'user.signingkey': 'コミットの署名に使う鍵',
    'init.defaultBranch': '新しいリポジトリの、はじめのブランチの名前', 'core.editor': 'メッセージを書くときに開くエディター', 'core.autocrlf': '改行を Windows の形と Linux の形で変えるか',
    'core.ignorecase': 'ファイルの名前の大文字と小文字を区別しないか', 'core.filemode': '実行できる印の変化を、変更とみなすか', 'core.quotepath': '日本語のファイル名を、番号に置き換えて表示するか', 'core.pager': '長い結果を見せるコマンド',
    'core.sshCommand': 'ssh の代わりに動かすコマンド', 'core.hooksPath': 'フック（決まったときに動くスクリプト）の場所', 'core.excludesFile': 'いつも無視するファイルの一覧を書いた場所',
    'pull.rebase': 'git pull で、マージの代わりにリベースするか', 'pull.ff': 'git pull で、早送りだけにするか', 'push.default': 'ブランチを書かない git push で送るもの', 'push.autoSetupRemote': 'はじめての git push で、送り先を自動で決めるか',
    'fetch.prune': '取ってくるときに、なくなったリモートのブランチを消すか', 'rebase.autoStash': 'リベースの前に、作業中の変更を退避するか', 'merge.tool': 'ぶつかった所を直すときに使う道具', 'merge.conflictStyle': 'ぶつかった所の見せ方', 'diff.tool': '違いを見るときに使う道具',
    'commit.gpgsign': 'コミットに、いつも署名を付けるか', 'credential.helper': 'パスワードなどを覚えておく仕組み', 'color.ui': '結果に色を付けるか', 'http.proxy': '通信で経由するプロキシ', 'http.sslVerify': 'サーバーの証明書を確かめるか', 'safe.directory': '持ち主が自分でなくても使うリポジトリの場所',
  };
  // ssh の設定の名前
  const SSH = {
    StrictHostKeyChecking: '相手が本物か（前と同じ鍵か）を確かめるか', UserKnownHostsFile: 'つないだ相手の記録を置く場所', ConnectTimeout: 'つながるまで待つ秒数', ConnectionAttempts: 'つなぐのを試す回数',
    ServerAliveInterval: '接続が切れないように、合図を送る間隔の秒数', ServerAliveCountMax: '合図に返事がないとき、何回で切るか', BatchMode: 'パスワードなどを聞かないようにするか',
    IdentityFile: '使う秘密鍵の場所', IdentitiesOnly: '指定した鍵だけを使うか', PasswordAuthentication: 'パスワードでのログインを使うか', PubkeyAuthentication: '鍵でのログインを使うか', PreferredAuthentications: 'ログインの方法を試す順番',
    ProxyJump: '経由するマシン', ProxyCommand: 'つなぐときに使うコマンド', ForwardAgent: '手元の鍵を、つないだ先でも使えるようにするか', ExitOnForwardFailure: '転送を始められなければ、終わるか',
    ControlMaster: '1 つの接続を、いくつものコマンドで使い回すか', ControlPath: '使い回す接続の置き場所', ControlPersist: '使い終わっても、接続を残しておく時間', LogLevel: '表示する知らせの細かさ', Port: 'つなぐポートの番号', User: 'ログインするユーザー', HostKeyAlgorithms: '相手の鍵の種類', RequestTTY: '端末を割り当てるか', SendEnv: 'つないだ先に渡す環境変数',
  };
  // sysctl で見たり変えたりするカーネルの設定
  const KERNEL = {
    'net.ipv4.ip_forward': '受け取った通信を、ほかのマシンへ転送するか（IPv4）', 'net.ipv6.conf.all.forwarding': '受け取った通信を、ほかのマシンへ転送するか（IPv6）', 'net.ipv6.conf.all.disable_ipv6': 'IPv6 を使わないか',
    'net.core.somaxconn': '受け付けを待つ接続の数の上限', 'net.ipv4.tcp_max_syn_backlog': 'つなぎかけの接続の数の上限', 'net.ipv4.tcp_syncookies': 'つなぎかけの接続を大量に送る攻撃から守るか', 'net.ipv4.tcp_tw_reuse': '終わりかけの接続の番号を、使い回すか', 'net.ipv4.tcp_fin_timeout': '接続を終えるときに待つ秒数', 'net.ipv4.tcp_keepalive_time': '動きのない接続を確かめるまでの秒数', 'net.ipv4.ip_local_port_range': '自分からつなぐときに使うポートの範囲', 'net.core.rmem_max': '受け取りにためておける大きさの上限', 'net.core.wmem_max': '送りにためておける大きさの上限', 'net.ipv4.icmp_echo_ignore_all': 'ping に返事をしないか',
    'vm.swappiness': 'メモリの中身を、どのくらいスワップに移しやすくするか', 'vm.overcommit_memory': 'メモリを、あるより多く約束してよいか', 'vm.max_map_count': '1 つのプロセスが使えるメモリの区画の数の上限', 'vm.dirty_ratio': '書き込みをメモリにためておく割合の上限', 'vm.dirty_background_ratio': 'ためた書き込みを、裏で書き始める割合', 'vm.vfs_cache_pressure': 'ファイルの情報を覚えておいたメモリを、どのくらい手放しやすくするか', 'vm.drop_caches': '覚えておいたファイルの中身を、メモリから捨てる',
    'fs.file-max': 'マシン全体で開けるファイルの数の上限', 'fs.inotify.max_user_watches': '変化を見張れるファイルの数の上限', 'kernel.pid_max': 'プロセスの番号の上限', 'kernel.hostname': 'マシンの名前', 'kernel.panic': 'カーネルが止まったときに、再起動するまでの秒数', 'kernel.sysrq': '緊急用のキーを使えるようにするか', 'kernel.core_pattern': '異常終了の記録（コアダンプ）を置く場所', 'kernel.randomize_va_space': 'メモリの置き場所を、動かすたびに変えるか',
  };
  /** @type {Record<string, Record<string, string>>} */
  const COMMON = {
    'git -c': GIT, 'git config': GIT, 'ssh -o': SSH, 'scp -o': SSH, 'sftp -o': SSH, 'autossh -o': SSH, 'ssh-copy-id -o': SSH, sysctl: KERNEL,
    'ps -o': root.CommandDict.PS_COLUMNS,
    'curl -X': METHODS,
    'kubectl get': KINDS, 'kubectl describe': KINDS, 'kubectl delete': KINDS,
  };
  // コマンドの名前を引数に書くもの
  const NAMES = /^(?:man|which|type|whatis|whereis|command|info|tldr|hash|builtin)$/;

  // シェルが値を入れている変数
  const VARS = {
    HOME: '自分のホームディレクトリ', PATH: 'コマンドを探す場所の一覧', PWD: '今いるディレクトリ', OLDPWD: '1 つ前にいたディレクトリ', USER: '自分のユーザー名', SHELL: 'ログインしたときのシェル',
    LANG: '言葉と地域の設定', TERM: '端末の種類', HOSTNAME: 'マシンの名前', RANDOM: '見るたびに変わる乱数', SECONDS: 'シェルを始めてからの秒数', UID: '自分のユーザーの番号', EDITOR: '普段使うエディター', JAVA_HOME: 'Java を入れた場所', TMPDIR: '一時的なファイルの置き場', LINENO: '今の行の番号', PIPESTATUS: 'パイプのそれぞれの終了コード',
  };

  /** @param {string[]} list */
  function commonStart(list) {
    if (!list.length) return '';
    let s = list[0];
    for (const x of list) while (!x.startsWith(s)) s = s.slice(0, -1);
    return s;
  }

  /** @typedef {{ text: string, show: string, desc: string, tail: string, usage?: { specs: any[], opt?: any } }} Candidate */
  /** @param {string} text @param {string} desc @param {string} [tail] @param {string} [show] @returns {Candidate} */
  const item = (text, desc, tail = ' ', show = text) => ({ text, show, desc, tail });
  // 選んだときに使用例を出せるように、何の候補かを付ける。specs と opt は、usages.js の one に渡すもの
  /** @param {Candidate} x @param {any[]} specs @param {any} [opt] @returns {Candidate} */
  const about = (x, specs, opt) => Object.defineProperty(x, 'usage', { value: { specs, opt }, enumerable: false });

  /** @param {number} start @param {string} prefix @param {Candidate[]} items @param {string} [note] @param {string[]} [names] 共通の始まりを調べる名前（一覧で 1 行にまとめたとき） */
  const answer = (start, prefix, items, note = '', names) => {
    // まだ何も打っていないのに、オプションを勝手に入れると、引数を書きたい人の邪魔になる。候補が 1 つでも、一覧を出すだけにする
    const shy = !prefix && items.length > 0 && items.every((x) => x.text[0] === '-');
    return { start, prefix, items, common: shy ? '' : items.length ? commonStart(names || items.map((x) => x.text)) : prefix, note, shy };
  };

  // ---------- 候補 ----------

  /** @type {{ past: string, zsh: any, map: Map<string, string> } | null} */
  let lastAliases = null;
  // スクリプトの at の所で働いているエイリアス（alias-scope.js）
  /** @param {string} src @param {number} at @param {boolean} [zsh] @returns {Map<string, string>} */
  const aliasesAt = (src, at, zsh) => {
    if (!/\balias\b/.test(src.slice(0, at))) return new Map();
    // 今の行は、まだ読んでいるところなので、そこまでの行を読む
    const past = src.slice(0, src.lastIndexOf('\n', at - 1) + 1);
    if (lastAliases && lastAliases.past === past && lastAliases.zsh === zsh) return lastAliases.map;
    const file = namesIn(src, zsh).zshFile;
    // 1 行目に何も書いていないものは、bash のスクリプトとして動かすものとみなす
    lastAliases = { past, zsh, map: root.AliasScope.before(past, file ? true : zsh === undefined ? null : zsh, file || /^#!/.test(src) && root.AliasScope.works(src)) };
    return lastAliases.map;
  };

  // 関数と変数の名前。中身から決まるので、同じ中身のうちは、覚えておいたものを使う
  /** @type {{ src: string, zsh: any, funcs: Map<string, number | null>, vars: Set<string>, ast: any, zshFile: any } | null} */
  let known = null;
  /** @param {string} src @param {boolean} [zsh] */
  function namesIn(src, zsh) {
    if (known && known.src === src && known.zsh === zsh) return known;
    /** @type {Map<string, number | null>} 値は、run のように、引数を別のコマンドとして動かす関数の、その引数の位置 */
    const funcs = new Map();
    const vars = new Set();
    const { ast, ...file } = root.ShellParse.parse(src, 0, zsh === undefined ? null : zsh);
    known = { src, zsh, funcs, vars, ast, zshFile: file.zsh };
    const name = (/** @type {string} */ text) => { const m = /^["']?([A-Za-z_]\w*)(?=$|["'=[]|\+=)/.exec(text); if (m) vars.add(m[1]); };
    // (( i = 0 )) や i++
    const sums = (/** @type {string} */ text) => { for (const m of text.matchAll(/(?:^|[^\w$])([A-Za-z_]\w*)\s*(?:(?:[-+*/%&|^]|<<|>>)?=(?!=)|\+\+|--)/g)) vars.add(m[1]); };
    const go = (/** @type {any} */ n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(go); return; }
      if (n.type === 'func') for (const w of n.names || [n.name]) if (w && !w.dynamic) { const at = wrapAt(n); funcs.set(w.value, funcs.has(w.value) && funcs.get(w.value) !== at ? null : at); }
      if (n.type === 'for') for (const w of n.names || [n.name]) if (w) name(w.value);
      if (n.type === 'cfor' && !n.repeat) sums(n.expr || '');
      if (n.type === 'arithcmd') sums(src.slice(n.start, n.end));
      for (const k of ['items', 'node', 'cmds', 'body', 'clauses', 'cond', 'otherwise', 'always']) go(n[k]);
    };
    go(ast);
    root.ShellParse.eachSimple(ast, (/** @type {any} */ n) => {
      for (const a of n.assigns) name(a.text);
      const [head, ...words] = n.words.map((/** @type {any} */ w) => w.text);
      if (/^(?:local|export|declare|typeset|readonly)$/.test(head)) { if (!words.some((/** @type {string} */ w) => /^-\w*[fF]/.test(w))) words.forEach(name); }
      else if (/^(?:read|mapfile|readarray)$/.test(head)) {
        // -p "聞く文" のように、値を取るオプションの次の語は、名前ではない（read の -a の次は、名前）
        const value = head === 'read' ? /^-\w*[ptnNdiu]$/ : /^-\w*[dnOsuCc]$/;
        words.forEach((/** @type {string} */ w, /** @type {number} */ k) => { if (w[0] !== '-' && !(k && value.test(words[k - 1]))) name(w); });
      } else if (head === 'getopts') { if (words[1]) name(words[1]); for (const v of ['OPTARG', 'OPTIND']) vars.add(v); }
      else if (head === 'printf' && words[0] === '-v' && words[1]) name(words[1]);
      else if (head === 'let') words.forEach((/** @type {string} */ w) => sums(w.replace(/^["']/, '')));
    });
    return known;
  }

  /** @param {string} prefix @param {Map<string, string>} aliases @param {Iterable<string>} [made] スクリプトの中で作った関数 */
  function commandItems(prefix, aliases, made = [], script = false) {
    const list = [];
    const own = new Set();
    // 自分で作った関数は、数が少なく、よく使うので、先に並べる
    for (const name of made) if (name.startsWith(prefix)) own.add(name);
    const first = [...own].sort().map((name) => item(name, 'このスクリプトの中で作っている関数'));
    for (const [name, body] of aliases) if (name.startsWith(prefix) && !own.has(name)) { own.add(name); list.push(item(name, `${script ? 'このスクリプトの中で作っている' : '登録した'}エイリアス（${body}）`)); }
    for (const [name, spec] of COMMANDS) if (name.startsWith(prefix) && !own.has(name)) list.push(about(item(name, sumOf(spec)), [spec]));
    return [...first, ...list.sort((a, b) => (a.text < b.text ? -1 : 1))];
  }

  // 同じサブコマンドの別の名前は、1 行にまとめる
  /** @param {CommandSpec} spec @param {string} prefix */
  function subItems(spec, prefix) {
    const rows = new Map();
    for (const [name, sub] of spec.subMap || []) if (name.startsWith(prefix)) { if (!rows.has(sub)) rows.set(sub, []); rows.get(sub).push(name); }
    return {
      items: [...rows].map(([sub, names]) => about(item(names[0], sub.sum, ' ', names.join('、')), [sub])).sort((a, b) => (a.text < b.text ? -1 : 1)),
      names: [...rows.values()].flat(),
    };
  }

  // 値の要るオプションの後ろに付ける文字
  /** @param {CommandSpec} spec @param {OptSpec} o @param {string} name */
  function optTail(spec, o, name) {
    if (!o.arg) return ' ';
    if (spec.style === 'dd') return '=';
    if ((spec.glued || []).includes(name) || name.endsWith('=')) return '';
    if (o.arg.optional) return name.startsWith('--') || spec.eqOnly ? '' : ' ';
    return name.startsWith('--') && spec.eq ? '=' : ' ';
  }
  /** @param {CommandInfo} info @param {string} prefix @param {number} [start] 今打っている語の始まり */
  function optionItems(info, prefix, start = 0) {
    const spec = info.sub || info.spec;
    const items = [];
    const names = [];
    const seen = new Set();
    /** @type {CommandSpec[]} */
    const path = [spec];
    for (let s = spec.parent; s; s = s.parent) if (s.globalAnywhere) path.push(s);
    for (const s of path) {
      const list = [...s.optList].sort((a, b) => Number(b.common) - Number(a.common));
      for (const o of list) {
        const hit = o.names.filter((n) => n.startsWith(prefix) && !seen.has(n));
        for (const n of o.names) seen.add(n);
        if (!hit.length) continue;
        names.push(...hit);
        const value = o.arg ? (o.arg.optional ? ` [${o.arg.name}]` : ` ${o.arg.name}`) : '';
        items.push(about(item(hit[0], descOf(o), optTail(s, o, hit[0]), `${hit.join(' ')}${value}`), [spec, s], o));
      }
    }
    // 辞書に説明がなく、名前だけが分かっているもの
    for (const s of path) {
      // 親と同じ 1 つのマニュアルから取った一覧には、このサブコマンドに書けないものも入っている
      const list = namesOf(s);
      if (s.parent && list === namesOf(s.parent)) continue;
      for (const raw of list.split(' ')) {
        const m = /^(.+?)([=*?]?)$/.exec(raw);
        if (!m || !m[1].startsWith(prefix) || seen.has(m[1])) continue;
        seen.add(m[1]);
        names.push(m[1]);
        items.push(item(m[1], '', m[2] === '=' && m[1].startsWith('--') && s.eq ? '=' : m[2] === '?' ? '' : ' '));
      }
    }
    // もう書いたオプションは、出さない。値を取るものと、重ねて書けるもの（-v など）、名前を途中まで打ったものは、後ろに回す
    const past = info.opts.filter((/** @type {any} */ o) => o.start !== start && o.opt);
    const used = new Set(past.flatMap((/** @type {any} */ o) => o.opt.names));
    // tar の -c と -x のように、1 つだけしか書けないもの
    const clash = new Set(root.CommandDict.onlyOne(spec).filter((keys) => past.some((/** @type {any} */ o) => keys.includes(o.key))).flatMap((keys) => spec.optList.filter((o) => keys.includes(o.key)).flatMap((o) => o.names)));
    const done = new Set(/^-{0,2}$/.test(prefix) ? past.flatMap((/** @type {any} */ o) => (o.opt.arg || /重ねる/.test(o.opt.desc) ? [] : o.opt.names)) : []);
    const late = (/** @type {any} */ x) => Number(used.has(x.text));
    return { items: items.filter((x) => !done.has(x.text) && !clash.has(x.text)).sort((a, b) => late(a) - late(b)), names: names.filter((n) => !done.has(n)) };
  }

  // 1 段ずつ出す。/e なら /etc/、/etc/n なら /etc/nginx/ まで
  /** @param {string} prefix */
  function placeItems(prefix) {
    const next = new Set();
    for (const p of Object.keys(PLACES)) {
      if (!p.startsWith(prefix) || p === prefix) continue;
      const cut = p.indexOf('/', prefix.length);
      next.add(cut < 0 ? p : p.slice(0, cut + 1));
    }
    return [...next].map((p) => item(p, PLACES[p] || '', p.endsWith('/') ? '' : ' '));
  }

  /** @param {string} src @param {string} prefix @param {number} start */
  function usedWords(src, prefix, start) {
    const words = new Set();
    for (const m of src.matchAll(/[^\s'"|&;<>()$`]+/g)) if (m.index !== start && m[0].startsWith(prefix) && m[0] !== prefix && !m[0].startsWith('-') && /[/.]/.test(m[0])) words.add(m[0]);
    return [...words].map((w) => item(w, 'このコマンドの中に、もう書いてあるもの'));
  }

  /** @param {string} key @param {number} start @param {string} prefix @param {boolean} [write] 名前=値 の形で書くか */
  function commonItems(key, start, prefix, write = false) {
    const table = Object.prototype.hasOwnProperty.call(COMMON, key) ? COMMON[key] : null;
    if (!table) return null;
    // ps -o pid,cmd のように、, で並べて書くもの
    const cut = key === 'ps -o' ? prefix.lastIndexOf(',') + 1 : 0;
    const p = prefix.slice(cut);
    // 名前=値 の形で書くもの。ssh の設定の名前は、大文字と小文字を区別しない
    const pair = table === SSH || key === 'git -c' || key === 'sysctl' && write;
    const lower = table === SSH || table === GIT ? p.toLowerCase() : p;
    const list = Object.entries(table).filter(([k]) => (table === SSH || table === GIT ? k.toLowerCase() : k).startsWith(lower) && k.length > p.length - 1).map(([k, d]) => item(k, d, key === 'ps -o' ? '' : pair ? '=' : ' '));
    return list.length ? answer(start + cut, p, list) : null;
  }

  // 操作の名前（acts と ops）と、決まった言葉（words）
  /** @param {CommandInfo} info @param {ShellWord} word @param {any} role @param {number} start @param {string} prefix */
  function wordItems(info, word, role, start, prefix) {
    const spec = /** @type {any} */ (info.sub || info.spec);
    if (!spec.acts && !spec.ops && !spec.words) return null;
    const own = [];
    for (const o of info.operands) { if (o.word === word) break; if (!/^-./.test(o.word.value)) own.push(o.word.value); }
    const roles = Array.isArray(spec.roles) ? spec.roles : [];
    const at = Math.max(0, roles.findIndex((/** @type {any} */ r) => /^(?:操作|命令)/.test(r.name)));
    const base = `${specPath(spec)}${' x'.repeat(at)}`;
    const found = new Map();
    const put = (/** @type {string} */ name, /** @type {() => string} */ desc) => { if (name.startsWith(prefix) && !found.has(name)) found.set(name, item(name, desc())); };
    if (own.length === at) for (const n of [...(spec.ops || []), ...new Set((spec.acts || []).map((/** @type {any} */ a) => a.words[0]))]) put(n.split(' ')[0], () => opText(base, spec, n.split(' ')[0]));
    // snapshot save の save
    if (own.length === at + 1) for (const n of spec.ops || []) if (n.startsWith(`${own[at]} `)) put(n.split(' ')[1], () => opText(base, spec, n));
    for (const a of spec.acts || []) if (own.length && a.words.length > own.length && own.every((w, k) => w === a.words[k])) put(a.words[own.length], () => a.say.replace(/ ?\{\d*[*~]?:([^}]*)\} ?/g, '〈$1〉'));
    // 決まった言葉。pod、pods、po のように同じ意味のものは、1 つだけ出す
    if (spec.words && (own.length > at ? !found.size : !spec.ops) && (!spec.words.role || spec.words.role.test(role && role.name || ''))) {
      const seen = new Set();
      for (const [n, note] of spec.words.map) if (note.desc && /^[a-z]/i.test(n) && n.startsWith(prefix) && !seen.has(note) && !(spec.ops || []).includes(n)) { seen.add(note); put(n, () => note.desc); }
    }
    return found.size ? answer(start, prefix, [...found.values()]) : null;
  }

  /** @param {any} role @param {number} start @param {string} prefix @param {string} src @param {Map<string, string>} aliases */
  function valueItems(role, start, prefix, src, aliases) {
    if (role && role.choices) {
      const list = role.choices.filter((c) => c.value.startsWith(prefix)).map((c) => item(c.value, c.desc));
      return answer(start, prefix, list, list.length ? '' : `「${prefix}」で始まる値は、このツールの一覧にはありません`);
    }
    if (role && role.kind === 'signal') {
      const list = Object.entries(SIGNALS).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => item(k, `${v[0]} 番。${v[1]}`));
      if (list.length) return answer(start, prefix, list);
    }
    if (role && role.kind === 'cmd' && !prefix.includes('/')) {
      const list = commandItems(prefix, aliases);
      if (list.length) return answer(start, prefix, list);
    }
    if (prefix) {
      const places = /^[/~]/.test(prefix) ? placeItems(prefix) : [];
      const have = new Set(places.map((x) => x.text));
      const used = usedWords(src, prefix, start).filter((x) => !have.has(x.text));
      if (places.length || used.length) return answer(start, prefix, [...used, ...places], places.length ? 'よくある場所です。実際にあるかどうかは、マシンによって違います' : '');
      // A=/etc、@/tmp、ホスト:/var のように、途中から場所を書くもの。http:// は除く
      const m = /^(?:.*[=:@])(?=[/~])(?!\/\/)/.exec(prefix);
      const more = m ? placeItems(prefix.slice(m[0].length)) : [];
      if (m && more.length) return answer(start + m[0].length, prefix.slice(m[0].length), more, 'よくある場所です。実際にあるかどうかは、マシンによって違います');
    }
    return null;
  }
  const say = (/** @type {any} */ role) => (role ? `ここには「${role.name}」を書きます。${/^(?:path|remote)$/.test(role.kind) ? 'マシンの中のファイルは見えないので、候補を出せません' : '決まった候補はありません'}` : 'ここに出せる候補はありません');

  // ---------- 決まった書き方をする引数 ----------

  // [ ] や test の、-f や -eq。1 つ目の語なら、後ろに 1 つ取るもの、2 つ目からは、左右を比べるものを先に出す
  /** @param {number} start @param {string} prefix @param {boolean} after 前に値があるか */
  function testItems(start, prefix, after) {
    // よく使うものから並べる
    const one = [...new Set(['-f', '-d', '-e', '-n', '-z', '-x', '-r', '-w', '-s', '-L', '-v', ...Object.keys(UNARY)])].filter((k) => !/^-[aNR]$/.test(k)).map((k) => item(k, /^(?:番の|という)/.test(UNARY[k]) ? UNARY[k].replace(/^番の/, '書いた番号の').replace(/^という(シェルの設定|変数)/, '書いた名前の$1') : `書いたもの${UNARY[k]}`));
    const two = Object.entries(BINARY).filter(([k]) => k[0] === '-').map(([k, v]) => item(k, `左${v[0]}、右${v[1]}`));
    const list = (after ? [...two, ...one] : one).filter((x) => x.text.startsWith(prefix));
    return answer(start, prefix, list, list.length ? '' : `「${prefix}」で始まる条件は、このツールの一覧にはありません`);
  }
  // date の +%Y。はじめは、よく使う形を出す
  /** @param {number} start @param {string} prefix */
  function dateItems(start, prefix) {
    const quote = /^["']/.test(prefix) ? prefix[0] : '';
    if (prefix.slice(quote.length) === '+' && !quote) return answer(start, prefix, [['+%F', '年-月-日'], ['+%Y%m%d', '年月日を続けた形。ファイルの名前によく使う'], ['+%H:%M:%S', '時:分:秒'], ['+%F_%H%M%S', '日付と時刻'], ['+%s', '1970 年からの秒数']].map(([a, b]) => item(a, b)));
    const m = /%$/.exec(prefix);
    if (!m) return null;
    return answer(start + m.index, '%', Object.entries(DATE).map(([k, v]) => item(`%${k}`, v, '')));
  }
  // chmod の u+x
  /** @param {number} start @param {string} prefix */
  function modeItems(start, prefix) {
    if (/^[ugoa]+$/.test(prefix)) return answer(start, prefix, [['+', '権限を加える'], ['-', '権限を外す'], ['=', '書いた権限だけにする']].map(([a, b]) => item(prefix + a, b, '')));
    if (!/^(?:[ugoa]+[-+=]|[+=])$/.test(prefix)) return null;
    return answer(start, prefix, ['x', 'w', 'r', 'rw', 'rx', 'rwx', 'X'].map((p) => item(prefix + p, symbolicMode(prefix + p) || '')));
  }
  // tar czf のように、- を付けずに 1 文字ずつ続けて書くもの
  /** @param {CommandSpec} spec @param {number} start @param {string} prefix */
  function letterItems(spec, start, prefix) {
    if (!/^[A-Za-z]+$/.test(prefix) || /f$/.test(prefix)) return null;
    const has = (/** @type {string} */ s) => [...s].some((c) => prefix.includes(c));
    if (![...prefix].every((c) => spec.optMap.has(`-${c}`)) || !has('cxtru')) return null;
    const list = ['f', 'z', 'J', 'j', 'v', 'p'].filter((c) => !prefix.includes(c) && !(/[zJj]/.test(c) && has('zJj')) && !(c === 'p' && !prefix.includes('x')));
    return answer(start, prefix, list.map((c) => item(prefix + c, descOf(spec.optMap.get(`-${c}`)), c === 'f' ? ' ' : '')));
  }

  // ---------- 構文の言葉 ----------

  // 始まりの言葉。then や done などの続きの言葉の説明は、kinds.js の KEYS にある
  /** @type {Record<string, string>} */
  const OPENERS = {
    if: '条件によって、することを変える（fi で終わる）', for: '並べた値を 1 つずつ使って繰り返す（done で終わる）', while: '条件が成り立つ間、繰り返す（done で終わる）', until: '条件が成り立つまで、繰り返す（done で終わる）',
    case: '値に合うものを選んで、することを変える（esac で終わる）', select: '番号で選ぶメニューを出す（done で終わる）', function: '関数を作る',
  };
  /**
   * カーソルの所に書ける構文の言葉。実際に書き足して読ませ、構文の言葉として読めるものだけを出す。
   * only は、ここに書けるのが構文の言葉だけか（for x のあとの in や、for x in a; のあとの do）
   * @param {string} before @param {{ script: boolean, zsh?: boolean }} how
   */
  function keywordItems(before, { script, zsh }) {
    const m = /(?:^|[\s;&|()`{}!])([a-z]*)$/.exec(before);
    if (!m) return null;
    const prefix = m[1];
    const start = before.length - prefix.length;
    const read = (/** @type {string} */ word) => {
      const r = root.ShellParse.parse(before.slice(0, start) + word, 0, zsh === undefined ? null : zsh);
      return { ast: r.ast, errors: r.errors, wrong: r.errors.filter((/** @type {any} */ e) => !e.incomplete), keywords: r.keywords };
    };
    const now = read('');
    /** @param {string} word @param {boolean} [loose] 中身がまだ空でもよいか */
    const fits = (word, loose = false) => {
      const r = read(word);
      const wrong = loose ? r.wrong.filter((/** @type {any} */ e) => !/の中に、コマンドがありません/.test(e.message)) : r.wrong;
      return r.keywords.some((/** @type {any} */ k) => k.start === start && k.end === before.length - prefix.length + word.length) && wrong.length <= now.wrong.length;
    };
    // まだ書いていない言葉は、読み取りの誤り（if に対応する then がありません）から分かる
    /** @type {Set<string>} */
    const wants = new Set();
    let only = false;
    for (const e of now.errors) {
      const w = /^(\S+) に対応する (then|do|done|fi|esac|in) がありません/.exec(e.message);
      if (!w) continue;
      wants.add(w[2]);
      if (w[2] === 'fi') { wants.add('elif'); wants.add('else'); }
      if (!only && (w[2] === 'in' || w[2] === 'do' && /^(?:for|select)$/.test(w[1])) && fits(w[2])) only = true;
      // for x in の in は、なくてもよいので、誤りにならない
      if (w[2] === 'do' && /^(?:for|select)$/.test(w[1])) wants.add('in');
    }
    const KEYS = /** @type {Record<string, string>} */ (root.CommandKinds.KEYS);
    // 先に if と fi だけを書いて、あとから中身を書く人もいるので、打ち始めていれば、中身が空でも出す
    // ! のすぐ後ろは、コマンドを書く所
    const next = /(?:^|[\s;&|({])!\s+$/.test(before.slice(0, start)) ? [] : ['then', 'in', 'do', 'elif', 'else', 'fi', 'done', 'esac'].filter((k) => wants.has(k) && k.startsWith(prefix) && fits(k, Boolean(prefix) && !/^(?:then|do|in)$/.test(k)));
    // case の a) のすぐ後ろでは、まだ中身を書くので、esac は出さない
    if (!prefix && next.includes('esac')) {
      const empty = (/** @type {any} */ n) => Boolean(n) && typeof n === 'object' && (Array.isArray(n) ? n.some(empty)
        : n.type === 'case' && n.end === start + 4 && n.items.length > 0 && !n.items[n.items.length - 1].body.items.length && /\)\s*$/.test(before)
        || ['items', 'node', 'cmds', 'body', 'clauses', 'cond', 'otherwise', 'always'].some((k) => empty(n[k])));
      if (empty(read('esac').ast)) next.splice(next.indexOf('esac'), 1);
    }
    const first = Object.keys(OPENERS).filter((k) => k.startsWith(prefix));
    // スクリプトでは、then や done のあとは改行することが多いので、空白を足さない
    const tail = (/** @type {string} */ k) => (/^(?:fi|done|esac)$/.test(k) || script && k !== prefix && /^(?:then|do|else)$/.test(k) ? '' : ' ');
    return {
      start, prefix, only,
      next: next.map((k) => item(k, KEYS[k], tail(k))),
      first: !only && first.length && fits('if') ? first.map((k) => item(k, OPENERS[k])) : [],
    };
  }

  // ---------- カーソルの位置を調べる ----------

  /**
   * aliases は、登録したエイリアスの名前と中身。script は、スクリプトとして読むか
   * @param {string} src @param {number} at @param {{ aliases?: Map<string, string>, script?: boolean, zsh?: boolean }} [opts]
   */
  function complete(src, at, { aliases = new Map(), script = false, zsh } = {}) {
    // 長いことがあるので、カーソルのある所だけを読む。前にある文は、関数の名前のほかは、候補に関わらない
    const top = root.ShellParse.parse(src.slice(0, at), 0, zsh === undefined ? null : zsh);
    const before = shrink(src.slice(0, at), top);
    const own = script ? aliasesAt(src, at, zsh) : aliases;
    const r = look(before + src.slice(at), before.length, { aliases: own, script, zsh: top.zsh, whole: src, past: src.slice(0, at) });
    return { ...r, start: r.start + at - before.length };
  }
  // カーソルより前の、もう書き終わった文を、: に置き換えて短くする。if や関数の中なら、その中の文も同じようにする
  /** @param {string} text @param {any} parsed @returns {string} */
  function shrink(text, { ast, errors, zsh }) {
    /** @type {[number, number, string][]} */
    const cuts = [];
    const cut = (/** @type {number} */ from, /** @type {number} */ to, /** @type {string} */ put) => {
      // 誤りのある所と、すぐ後ろの行にヒアドキュメントの中身がある所は、そのままにする
      if (to - from <= put.length || errors.some((/** @type {any} */ e) => e.start >= from && e.start < to) || /<<[^\n]*$/.test(text.slice(from, to))) return;
      cuts.push([from, to, put]);
    };
    const inScript = (/** @type {any} */ s) => {
      const { items } = s;
      if (!items.length) return;
      let k = items.length - 1;
      while (k > 0 && items[k - 1].op && /^(?:&&|\|\|)$/.test(items[k - 1].op.text)) k--;
      if (k > 0) cut(items[0].node.start, items[k].node.start, ':\n');
      // a && b && c の、最後のほかのもの
      if (k < items.length - 1) cut(items[k].node.start, items[items.length - 2].node.end, ':');
      inNode(items[items.length - 1].node);
    };
    const inNode = (/** @type {any} */ n) => {
      if (!n) return;
      if (n.type === 'script') { inScript(n); return; }
      if (n.type === 'pipeline') {
        const { cmds } = n;
        if (cmds.length > 2) cut(cmds[0].start, cmds[cmds.length - 3].end, ':');
        inNode(cmds[cmds.length - 1]);
        return;
      }
      if (n.type === 'func') { inNode(n.body); return; }
      /** @type {any[]} */
      const bodies = n.type === 'if' ? [...n.clauses.flatMap((/** @type {any} */ c) => [c.cond, c.body]), n.otherwise] : n.type === 'loop' ? [n.cond, n.body] : n.type === 'case' ? n.items.map((/** @type {any} */ x) => x.body) : /^(?:c?for|group|subshell)$/.test(n.type) ? [n.body, n.always] : [];
      const list = bodies.filter((b) => b && (b.type !== 'script' || b.items.length));
      list.forEach((b, k) => {
        if (k === list.length - 1) inNode(b);
        else if (!zsh && b.type === 'script') cut(b.items[0].node.start, b.items[b.items.length - 1].node.end, ':');
      });
    };
    inScript(ast);
    let out = '';
    let from = 0;
    for (const [a, b, put] of cuts) { out += text.slice(from, a) + put; from = b; }
    return out + text.slice(from);
  }
  // $(( )) や (( )) や for (( )) や a[ ] の、閉じていない計算の式の中か。後ろの ) を補って読んでみて、決める
  /** @param {string} before @param {boolean} [zsh] */
  function inSum(before, zsh) {
    if (/(?:^|[\s;&|({])[A-Za-z_]\w*\[[^\]\s"']*$|\$\{[#!]?[A-Za-z_]\w*\[[^\]"']*$/.test(before)) return true;
    for (let open = before.lastIndexOf('(('); open >= 0; open = open ? before.lastIndexOf('((', open - 1) : -1) {
      let depth = 2;
      for (const c of before.slice(open + 2)) { if (c === '(') depth++; else if (c === ')' && --depth < 2) break; }
      if (depth < 2) continue;
      const loop = /(?:^|[\s;&|({])for\s*$/.test(before.slice(0, open));
      const { ast } = root.ShellParse.parse(`${before}0${loop ? ';'.repeat(Math.max(0, 2 - before.slice(open).split(';').length + 1)) : ''}${')'.repeat(depth)}`, 0, zsh === undefined ? null : zsh);
      let hit = false;
      const go = (/** @type {any} */ n) => { if (hit || !n || typeof n !== 'object') return; if (/^(?:arith|arithcmd|cfor)$/.test(n.type) && n.start <= open && (n.type !== 'cfor' || loop) && n.end >= before.length) { hit = true; return; } for (const [k, v] of Object.entries(n)) if (k !== 'pipeline') go(v); };
      go(ast);
      if (hit) return true;
    }
    return false;
  }

  /**
   * whole は、名前を探すための全体。past は、src より前に書いてあるもの
   * @param {string} src @param {number} at @param {{ aliases: Map<string, string>, script: boolean, zsh?: boolean, whole: string, past?: string }} how
   */
  function look(src, at, { aliases, script, zsh, whole, past = '' }) {
    const before = src.slice(0, at);
    // もう書いてある語を探す所。位置が変わらないように、前の分は後ろにつなぐ
    const texts = past ? `${src}\n${past}` : src;
    // $HO や ${HO
    const v = /\$\{?([A-Za-z_]\w*)?$/.exec(before);
    if (v && inRaw(before, zsh)) return answer(at - (v[1] || '').length, v[1] || '', [], '終わりの印を引用符で囲んだ << の中なので、$ は、書いたままの文字として渡ります');
    if (v && !/(?:^|[^\\])(?:\\\\)*\\$/.test(before.slice(0, v.index)) && !inSingle(before)) {
      const prefix = v[1] || '';
      const brace = v[0].startsWith('${');
      const own = namesIn(whole, zsh).vars;
      const list = [...[...own].map((n) => item(n, `この${script ? 'スクリプト' : 'コマンド'}の中で値を入れている変数`)), ...Object.entries(VARS).filter(([n]) => !own.has(n)).map(([n, d]) => item(n, d))]
        .filter((x) => x.text.startsWith(prefix)).map((x) => ({ ...x, tail: brace ? '}' : '' }));
      return answer(at - prefix.length, prefix, list, list.length ? '' : `「${prefix}」で始まる変数は、このツールの一覧にはありません`);
    }
    if (inSum(before, zsh)) {
      const prefix = (/[A-Za-z_]\w*$/.exec(before) || [''])[0];
      const list = [...namesIn(whole, zsh).vars].filter((n) => n.startsWith(prefix) && n !== prefix).map((n) => item(n, `この${script ? 'スクリプト' : 'コマンド'}の中で値を入れている変数`)).map((x) => ({ ...x, tail: '' }));
      return answer(at - prefix.length, prefix, list, 'ここには、計算の式を書きます。変数は、$ を付けずに書けます');
    }
    // [[ ]] はコマンドではないので、下の調べ方では見つからない
    const cond = /(?:^|[\s;&|(!])\[\[\s(?:(?:(?!\]\])[^;\n])*\s)?(-\w*)$/.exec(before);
    if (cond) return testItems(at - cond[1].length, cond[1], !/(?:\[\[|&&|\|\||!|\()\s*$/.test(before.slice(0, at - cond[1].length)));
    // `…` の中は、中だけを取り出して調べる
    const tick = inTick(before);
    const some = keywordItems(before.slice(tick), { script, zsh });
    const keys = some && { ...some, start: some.start + tick };
    // fi や } のすぐ後ろには、区切りなしで続きを書けない
    const typed = (/[^\s;&|()<>`]+$/.exec(before) || [''])[0];
    if (typed || /[^\s;&|(){`][ \t]+$|[)}`][ \t]+$|\)$/.test(before)) {
      const from = before.length - typed.length;
      const stuck = root.ShellParse.parse(`${before.slice(0, from)}x`, 0, zsh === undefined ? null : zsh).errors.some((/** @type {any} */ e) => e.start === from && /^ここに「/.test(e.message));
      // { ls; } fi のように、構文の続きの言葉だけは書ける
      if (stuck && keys && keys.next.length) return answer(keys.start, keys.prefix, keys.next);
      // done) のように、( がないのに ) を書いたもの
      const last = before.slice(0, from).trimEnd().length - 1;
      if (/[)}]/.test(before[last] || '') && root.ShellParse.parse(before.slice(0, from), 0, zsh === undefined ? null : zsh).errors.some((/** @type {any} */ e) => e.start === last && /に対応する始まりがありません/.test(e.message))) return answer(from, typed, [], `前にある「${before[last]}」に、対応する始まりがありません`);
      if (stuck) return answer(from, typed, [], 'ここには、;、&&、| のような区切りか、改行を先に書きます');
    }
    // time は構文の言葉で、-p だけを取る
    const timed = /(?:^|[;&|({\n])[ \t]*time[ \t]+(-p?)$/.exec(before);
    if (timed) return answer(at - timed[1].length, timed[1], [item('-p', 'かかった時間を、どのシェルでも同じ形で表示する')]);
    if (keys && keys.only) return answer(keys.start, keys.prefix, keys.next, keys.next.length ? '' : 'ここには、in や do のような、構文の続きを書きます');
    const made = script ? namesIn(whole, zsh).funcs : new Map();
    // case の、パターンを書く所
    if (keys && !keys.prefix && keys.next.some((x) => x.text === 'esac') && !keys.first.length) return answer(keys.start, '', [item('*)', 'ほかのどれにも合わないとき'), ...keys.next], 'ここには、a) や *.txt) のような、合わせるパターンも書けます');
    const found = findWord(before, script ? { script, zsh, funcs: [...made] } : undefined);
    if (!found && keys && keys.next.length) return answer(keys.start, keys.prefix, keys.next);
    // A=/etc や for f in /etc のように、コマンドの引数ではない所
    if (!found) return typed && !/['"\\$]/.test(typed) && valueItems(null, at - typed.length, typed, texts, aliases) || answer(at, '', [], 'ここに出せる候補はありません');
    const { info, word, redir, within } = found;
    const start = word.start;
    const prefix = before.slice(start);
    const none = (/** @type {string} */ note) => answer(start, prefix, [], note);
    // sh -c "l のように、" の中にコマンドを書く所。中に \ や $ があると、位置がずれるので調べない
    const inner = /^"([^"\\`$]+)$/.exec(prefix);
    if (inner && !redir && (info.items.some((i) => i.type === 'nest' && i.nested.word === word) || info.opts.some((o) => o.valueWord === word && o.opt.arg.kind === 'script'))) {
      const r = complete(inner[1], inner[1].length);
      return { ...r, start: start + 1 + r.start };
    }
    if (info.name === 'date' && /^["']?\+[^$`\\]*$/.test(prefix)) { const r = dateItems(start, prefix); if (r) return r; }
    // << や <<< の後ろは、引用符で囲んでも同じ
    if (/^<</.test(redir) && /^["']/.test(prefix)) return none(redir === '<<<' ? 'ここには、コマンドに渡す文字列を書きます' : 'ここには、文の終わりの印（EOF など）を書きます。引用符で囲むと、中の $ などを、書いたまま渡します');
    // trap の 1 つ目は、動かすコマンド。1 つだけ書いたときはシグナルとして読まれるが、まだ書いている途中
    if (info.name === 'trap' && info.operands[0] && info.operands[0].word === word && !info.opts.length && prefix[0] !== '-') return answer(start, prefix, prefix ? [] : optionItems(info, '', start).items.filter((x) => x.text[0] === '-'), 'ここには、動かすコマンドを、引用符で囲んで書きます。そのあとに、INT や EXIT のような、いつ動かすかを書きます');
    if (info.name === 'trap' && info.operands.length > 1 && !info.opts.length && /^[A-Z]*$/.test(prefix)) {
      const when = [['EXIT', 'シェルやスクリプトが終わるとき'], ['ERR', 'コマンドが失敗したとき'], ['DEBUG', 'コマンドを動かす前に、毎回'], ...Object.entries(SIGNALS).filter(([k]) => !/^(?:KILL|STOP)$/.test(k)).map(([k, v]) => [k, v[1]])];
      return answer(start, prefix, when.filter(([k]) => k.startsWith(prefix)).map(([k, v]) => item(k, v)), 'ここには、いつ動かすかを書きます');
    }
    // set +o の後ろは、set -o と同じ名前
    if (info.name === 'set') { const off = info.items.find((i) => i.type === 'plusoff' && i.end === word.end && i.start < start); if (off) { const o = info.spec.optMap.get('-o'); const r = valueItems(o.arg, start, prefix, texts, aliases); if (r) return r; } }
    // 引用符の中は、書いた文字がそのまま値になるので、候補を出さない
    const quoted = /^["'][^"'\\`$]*$/.test(prefix) && !redir && (info.opts.find((o) => o.valueWord === word && o.opt.arg) || info.operands.find((o) => o.word === word));
    const what = quoted && ('role' in quoted ? quoted.role : quoted.opt.arg);
    if (what && what.kind !== 'path') return none(say(what));
    if (/['"\\`$]/.test(prefix)) return none('引用符や $ のある所には、候補を出せません');
    if (redir === '<<' || redir === '<<-') return none('ここには、文の終わりの印（EOF など）を書きます。次の行から、その印だけを書いた行の前までが、コマンドに渡ります');
    if (redir === '<<<') return none('ここには、コマンドに渡す文字列を書きます');
    if (redir) return valueItems({ name: 'ファイル', kind: 'path' }, start, prefix, texts, aliases) || none(say({ name: 'ファイル', kind: 'path' }));
    if (info.nameWord === word) {
      if (/^[/~.]/.test(prefix)) return valueItems({ name: 'コマンド', kind: 'path' }, start, prefix, texts, aliases) || none('マシンの中のファイルは見えないので、候補を出せません');
      // 関数の名前のすぐ後ろ。ここに書けるのは、{ } などの、ひとまとまりのものだけ
      if (/(?:^|[\s;&|({])(?:function[ \t]+[^\s(){}<>;&|]+[ \t]*(?:\([ \t]*\))?|[^\s(){}<>;&|$'"]+[ \t]*\([ \t]*\))\s*$/.test(before.slice(0, start))) {
        const open = [item('{', '関数の中身を始める。中身の最後に ; か改行と } を書く'), item('(', '中身を、別のシェルで動かす関数にする。中身の最後に ) を書く'), ...(keys && keys.start === start ? keys.first : []).filter((x) => /^(?:if|for|while|until|case|select)$/.test(x.text))].filter((x) => x.text.startsWith(prefix));
        return answer(start, prefix, open, 'ここには、関数の中身を { } で囲んで書きます');
      }
      const all = commandItems(prefix, aliases, made.keys(), script);
      const list = within === 'builtin' ? all.filter((x) => root.CommandDict.isBuiltin(x.text)) : all;
      if (keys && keys.start === start) {
        // 同じ名前のエイリアスや関数があっても、構文の言葉として読まれる
        const words = new Set([...keys.next, ...keys.first].map((x) => x.text));
        const late = (/** @type {Candidate} */ x) => Number(!made.has(x.text) || words.has(x.text));
        const rest = [...list.filter((x) => !words.has(x.text)), ...keys.first].sort((a, b) => late(a) - late(b) || (a.text < b.text ? -1 : 1));
        list.splice(0, list.length, ...keys.next, ...rest);
      }
      return answer(start, prefix, list, list.length ? '' : `「${prefix}」で始まるコマンドは、このツールの一覧にはありません`);
    }
    // エイリアスのあとは、中身のコマンドに置き換えて調べる
    const body = info.nameWord && info.nameWord.text === info.nameWord.value ? aliases.get(info.nameWord.value) : undefined;
    if (body !== undefined && !/\n/.test(body)) {
      const text = before.slice(0, info.nameWord.start) + body + before.slice(info.nameWord.end);
      const r = complete(text, text.length);
      return { ...r, start: r.start - body.length + (info.nameWord.end - info.nameWord.start) };
    }
    if (info.name === '[' || info.name === 'test') {
      if (prefix[0] === '-') { const own = info.items.filter((i) => i.type === 'testword' && i.word.end < start); const last = own.length ? own[own.length - 1].word.value : ''; return testItems(start, prefix, Boolean(last) && !/^(?:!|-a|-o|\(|&&|\|\|)$/.test(last)); }
      return valueItems(null, start, prefix, texts, aliases) || none('ここには、調べる値か、-f や -z のような条件を書きます');
    }
    if (info.name === 'chmod' && !info.operands.some((o) => o.word.end < start)) { const r = modeItems(start, prefix); if (r) return r; }
    if (info.name === 'tar' && info.nameWord && /^\s+$/.test(before.slice(info.nameWord.end, start))) { const r = letterItems(info.spec, start, prefix); if (r) return r; }
    if (!info.spec) return valueItems(null, start, prefix, texts, aliases) || none('このコマンドの説明はまだないので、候補を出せません');
    // オプションの値を書いている所
    const opt = info.opts.find((o) => o.opt && o.opt.arg && o.valueSpan && o.valueSpan.end > at && (o.valueWord === word || o.attached));
    if (opt && opt.valueSpan.start <= at) {
      const s = opt.valueSpan.start;
      const p = before.slice(s);
      const r = commonItems(`${specPath(opt.spec)} ${opt.key}`, s, p) || valueItems(opt.opt.arg, s, p, texts, aliases);
      if (r && (r.items.length || !(opt.attached && !opt.name.startsWith('--')))) return r;
      if (info.spec.style === 'dd' && !p && opt.opt.arg.kind === 'path') return answer(s, p, placeItems('/dev/'), 'よくある場所です。実際にあるかどうかは、マシンによって違います');
      if (!opt.attached || opt.name.startsWith('--') || info.spec.style === 'dd') return answer(s, p, [], say(opt.opt.arg));
    }
    const spec = info.sub || info.spec;
    // gh --squash pr のように、サブコマンドより前に書くと、エラーになるもの
    const astray = info.astray ? info.astray.name : (info.items.find((/** @type {any} */ i) => i.type === 'unknown' && i.end < start && root.CommandAnalyze.isLate(i.spec, i.name)) || {}).name;
    if (info.astray && info.astray.only) return none(`「${astray}」は、${info.astray.at} にはないオプションです（${info.astray.only} のオプション）。消してください`);
    // gh -- pr のように、-- の後ろは、サブコマンドにならないもの。docker のすぐ後ろの -- だけは、サブコマンドになる
    if (astray === '--' || spec.subMap && (spec.early === 'cobra' || spec.early === 'steps' && (spec.parent || info.name !== 'docker')) && info.items.some((i) => i.type === 'end' && i.end < start)) return none('「--」より後ろは、サブコマンドになりません。「--」を消してください');
    if (astray) return none(`「${astray}」は、サブコマンドのあとに書きます。ここからは消してください`);
    // tar -ct のように、一緒に書けないものを、もう書いてある
    const pair = root.CommandDict.onlyOne(spec).map((keys) => info.opts.filter((o) => o.end < start && keys.includes(o.key))).find((x) => new Set(x.map((o) => o.key)).size > 1);
    if (pair) return none(`「${pair[0].name}」と「${/** @type {any} */ (pair.find((o) => o.key !== pair[0].key)).name}」は一緒に使えないので、どちらかを消してください`);
    // サブコマンドを書く所
    const atSub = info.items.some((i) => i.type === 'unknownsub' && i.start === start);
    if (atSub && !prefix.startsWith('-')) {
      const { items, names } = subItems(spec, prefix);
      return answer(start, prefix, items, items.length ? '' : `「${prefix}」で始まるサブコマンドは、このツールの一覧にはありません`, names);
    }
    // kill -T の、- の後ろにシグナルの名前を書く形
    const sig = info.name === 'kill' && /^-[A-Z]*$/.test(prefix) && !info.operands.some((o) => o.word.end < start) ? Object.entries(SIGNALS).filter(([k]) => `-${k}`.startsWith(prefix)).map(([k, v]) => item(`-${k}`, `${k} シグナルを送る。${v[1]}`)) : [];
    const marked = /^[-+]/.test(prefix) || spec.style === 'dd';
    // -- のあとと、echo a のように、引数のあとはすべて引数になるコマンドでは、- で始めてもオプションにならない
    const past1 = info.operands.filter((o) => o.word.end < start).length;
    if (spec.style === 'find' && info.items.some((i) => i.type === 'misplaced' && i.end < start && i.word.value === '--')) return none('「--」は、探す場所より前にしか書けません。消してください');
    const over = spec.style !== 'find' && info.items.some((i) => i.type === 'end' && i.end < start) || spec.style === 'posix' && spec.nest === undefined && past1 > 0 || root.CommandAnalyze.atInner(info, spec, past1, prefix || '-');
    if (marked && !over) {
      // -la のように、短いオプションをまとめて書いているところ
      const own = info.items.filter((i) => i.start >= start && i.start < at && (i.type === 'opt' || i.type === 'unknown'));
      if (/^-[^-]{2,}$/.test(prefix) && own.length && own[0].type === 'opt' && (own.length > 1 || own[0].opt.arg && own[0].attached)) {
        const bad = own.find((i) => i.type === 'unknown');
        if (bad) return none(`まとめて書いたうちの「${bad.name.replace(MARK, '')}」は、このツールの一覧にはありません`);
        const last = own[own.length - 1];
        if (last.opt.arg && !last.opt.arg.optional) return none(`「${last.name}」のあとには「${last.opt.arg.name}」を書きます`);
        const both = root.CommandDict.onlyOne(spec).map((keys) => own.filter((i) => keys.includes(i.key))).find((x) => new Set(x.map((i) => i.key)).size > 1);
        if (both) return none(`「${both[0].name}」と「${both[1].name}」は一緒に使えないので、どちらかを消してください`);
        const { items } = optionItems(info, '-', -1);
        const past = new Set(own.flatMap((i) => i.opt.names));
        const more = items.flatMap((x) => { const n = x.text; return /^-[^-]$/.test(n) && !past.has(n) ? [{ ...x, text: prefix + n[1] }] : []; });
        return answer(start, prefix, more, 'ここまでで、使えるオプションの組み合わせです。続けて、ほかの短いオプションもまとめて書けます', [prefix, ...more.map((x) => x.text)]);
      }
      if (prefix[0] === '+' && spec.plus) return none(info.name === 'tail' ? 'ここには、+10 のような行の番号を書けます（その行から後ろを表示します）' : info.name === 'pr' ? 'ここには、+3 のようなページの番号を書けます（そのページから始めます）' : 'ここには、+10 のような行の番号や、+/文字 のような探す文字を書けます');
      const { items, names } = optionItems(info, prefix, start);
      items.unshift(...sig);
      names.unshift(...sig.map((x) => x.text));
      return answer(start, prefix, items, items.length ? '' : `「${prefix}」で始まるオプションは、このツールの一覧にはありません`, names);
    }
    const operand = info.operands.find((o) => o.word === word);
    const next = operand ? nextName(info, word) : '';
    const role = next ? { ...operand.role, name: next } : operand && operand.role;
    const first = operand && info.operands[0] === operand;
    // git config set user.name のように、操作の名前のあとに書くものもある
    const set = specPath(spec) === 'git config' && info.operands[1] === operand && /^(?:set|get|unset)$/.test(info.operands[0].word.value);
    const common = operand && (first || set || info.name === 'sysctl') ? commonItems(specPath(spec), start, prefix, info.opts.some((o) => o.key === '-w')) : null;
    const words = operand && !next && !set ? wordItems(info, word, role, start, prefix) : null;
    if (common && words && specPath(spec) === 'git config') return answer(start, prefix, [...words.items, ...common.items]);
    const r = common || words || valueItems(NAMES.test(info.name) && prefix ? { ...role, kind: 'cmd' } : role, start, prefix, texts, aliases);
    if (r) return r;
    // ulimit -n や taskset -c のように、すぐ前のオプションが、次に書く値を決めるもの
    const asked = info.items.filter((i) => i.type === 'opt' && i.end < start).pop();
    if (!prefix && asked && ASKED[info.name] && ASKED[info.name].test(asked.name) && asked.end === before.slice(0, start).trimEnd().length) return none(info.name === 'make' ? 'ここには、同時に動かす数を書けます（書かないと、数を決めずに動かします）' : say(role));
    // まだ何も打っていないときは、書けるオプションを見せる
    if (!prefix && !over) {
      const { items, names } = optionItems(info, '', start);
      if (items.length) return answer(start, prefix, items.filter((x) => /^[-+]/.test(x.text)), role ? `ここには「${role.name}」も書けます` : '', [...names, '']);
    }
    return none(say(role));
  }

  // 閉じていない ` のすぐ後ろの位置。なければ 0
  /** @param {string} s */
  function inTick(s) {
    let from = 0;
    let q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q === "'") { if (c === q) q = ''; } else if (c === '\\') i++;
      else if (c === '`') from = from ? 0 : i + 1;
      else if (c === '#' && !q && (!i || /\s/.test(s[i - 1]))) { const end = s.indexOf('\n', i); if (end < 0) break; i = end; }
      else if (!from && c === '"') q = q ? '' : c;
      else if (!q && c === "'") q = c;
    }
    return from;
  }
  // <<'EOF' のように、終わりの印を引用符で囲んだヒアドキュメントの中か
  /** @param {string} s @param {boolean} [zsh] */
  function inRaw(s, zsh) {
    if (!/<<-?\s*[^\s\n]*['"\\][^\n]*\n/.test(s)) return false;
    let hit = false;
    const go = (/** @type {any} */ n) => { if (hit || !n || typeof n !== 'object') return; if (n.type === 'redir' && n.body && n.target && n.target.quoted && n.body.start <= s.length && n.body.end >= s.length) { hit = true; return; } for (const [k, v] of Object.entries(n)) if (k !== 'pipeline') go(v); };
    go(root.ShellParse.parse(s, 0, zsh === undefined ? null : zsh).ast);
    return hit;
  }
  // ' の中か
  /** @param {string} s */
  function inSingle(s) {
    let q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\' && q !== "'") i++;
      else if (q) { if (c === q) q = ''; } else if (c === "'" || c === '"') q = c;
    }
    return q === "'";
  }

  // 次に書く値を決めるオプション
  /** @type {Record<string, RegExp>} */
  const ASKED = { ulimit: /^-[b-zA-Z]*[^aSH]$/, taskset: /^-\w*[cp]$|^--cpu-list$/, chrt: /^-\w*[frobi]$|^--(?:fifo|rr|other|batch|idle)$/, make: /^(?:-j|--jobs)$/ };

  // カーソルの所の語と、それを引数に持つコマンド。入れ子のときは、いちばん内側のもの
  /** @param {string} before @param {ExplainOptions} [options] @returns {{ info: CommandInfo, word: ShellWord, redir: string, within: string } | null} */
  function findWord(before, options) {
    const now = explain(before + MARK, options);
    let hit = null;
    for (const c of now.commands) {
      if (c.detached || c.escaped) continue;
      const has = (/** @type {ShellWord | null} */ w) => Boolean(w) && w.end === before.length + 1 && w.text.endsWith(MARK);
      const word = c.node.words.find(has);
      const r = c.node.redirs.find((x) => has(x.target));
      if (word) hit = { info: c.info, word, redir: '', within: c.parent && c.parent.info.name || '' };
      else if (r) hit = { info: c.info, word: r.target, redir: r.op, within: '' };
    }
    return hit;
  }

  // 行の頭に空白を足すと、中身が変わる範囲。何行にもわたる ' ' と " " の中と、<<EOF の中（終わりの EOF の行も）
  // その中の $( ) は、コマンドなので除く。[始まり, 終わり, 除く所か] を、外側から順に返す
  /** @param {string} src @param {boolean} [zsh] @returns {(at: number) => boolean} 位置を渡すと、その中かを返す */
  function strings(src, zsh) {
    /** @type {[number, number, boolean][]} */
    const list = [];
    const seen = new Set();
    const go = (/** @type {any} */ n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'single' || n.type === 'double') list.push([n.start, n.end, true]);
      else if (n.type === 'command' || n.type === 'procsub') list.push([n.start, n.end, false]);
      else if (n.type === 'redir' && n.body) list.push([n.body.start - 1, Math.max(n.body.end, n.bodyEnd || 0), true]);
      for (const v of Object.values(n)) go(v);
    };
    try { go(root.ShellParse.parse(src, 0, zsh === undefined ? null : zsh).ast); } catch (e) { if (!(e instanceof RangeError)) throw e; }
    // いちばん内側のもので決まる
    return (at) => { let best = null; for (const x of list) if (x[0] < at && at < x[1] && (!best || x[1] - x[0] <= best[1] - best[0])) best = x; return Boolean(best && best[2]); };
  }

  root.CommandComplete = { complete, strings };
})(typeof window !== 'undefined' ? window : globalThis);
