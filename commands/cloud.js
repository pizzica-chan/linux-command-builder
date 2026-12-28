/*
 * クラウドの道具と、よく使う開発の道具のうち、Linux に初めからは入っていないもの。
 * gcloud や az のように「対象 … 操作」の順に書くものは、操作の名前から文を作る（acting）。
 * does は、変更が起きるかの判定（書き方は commands/subs.js の冒頭）
 */
(function (root) {
  'use strict';

  const { add } = root.CommandDict;
  /** @param {any} x @returns {string[]} */
  const raws = (x) => (x.rawArg ? x.args.map((/** @type {any} */ _, /** @type {number} */ k) => x.rawArg(k) || '') : x.args);
  const VERSION = '--version | 版を表示する';
  const HELP_Y = '-y --yes | 質問にすべて「はい」と答える';

  // ---------- 「対象 … 操作 名前」の順に書くもの ----------

  // 操作の名前と、その文。true は、変えるもの
  /** @type {Record<string, [string, boolean]>} */
  const VERBS = {
    list: ['{*} の一覧を表示する', false], ls: ['{*} の一覧を表示する', false], describe: ['{*} の詳しい情報を表示する', false], show: ['{*} の詳しい情報を表示する', false], info: ['{*} の情報を表示する', false], get: ['{*} を表示する', false], read: ['{*} の中身を表示する', false], logs: ['{*} のログを表示する', false],
    log: ['{*} のログを表示する', false], status: ['{*} の状態を表示する', false], access: ['{*} の値を表示する', false], wait: ['{*} が決めた状態になるまで待つ', false], create: ['{*} を作る', true], add: ['{*} を加える', true], new: ['{*} を作る', true], delete: ['{*} を消す', true],
    destroy: ['{*} を消す', true], rm: ['{*} を消す', true], remove: ['{*} を外す', true], purge: ['{*} を、元に戻せないように消す', true], update: ['{*} の設定を変える', true], set: ['{*} の値を決める', true], unset: ['{*} の値を消す', true], start: ['{*} を起動する', true], stop: ['{*} を止める', true],
    restart: ['{*} を起動し直す', true], reset: ['{*} を元の状態に戻す', true], deallocate: ['{*} を止めて、料金がかからないようにする', true], deploy: ['{*} を公開する', true], resize: ['{*} の大きさを変える', true], scale: ['{*} の数を変える', true], import: ['{*} を取り込む', true], export: ['{*} を書き出す', true],
    upload: ['{*} を送る', true], download: ['{*} を取ってくる', true], enable: ['{*} を使えるようにする', true], disable: ['{*} を使えないようにする', true],
  };
  const verbAt = (/** @type {any} */ x) => raws(x).findIndex((w, k) => k > 0 && Object.prototype.hasOwnProperty.call(VERBS, w));
  /** @param {string} what @param {(x: any) => string | null} [first] 決まった形のものの文 @returns {(x: any) => string | null} */
  const acting = (what, first) => (x) => {
    const own = first && first(x);
    if (own) return own;
    const at = verbAt(x);
    if (at < 0) return null;
    const names = x.args.slice(at + 1);
    const group = x.code(raws(x).slice(0, at).join(' '));
    return `${what}の ${VERBS[raws(x)[at]][0].replace('{*}', names.length ? `${group} の ${x.join(names)}` : group)}`;
  };
  /** @param {RegExp} reads @param {string} what @param {RegExp} [changes] */
  const judged = (reads, what, changes = /^$/) => (/** @type {any} */ x) => {
    const line = raws(x).join(' ');
    if (!line || reads.test(line)) return 'read';
    if (changes.test(line)) return `change:${what}`;
    const at = verbAt(x);
    return at < 0 ? `maybe:操作の種類による。${what}こともある` : VERBS[raws(x)[at]][1] ? `change:${what}` : 'read';
  };

  add('gcloud', { cat: 'net', noman: true, sum: 'Google Cloud のサーバーや設定を、調べたり、作ったり、変えたりする', args: '対象 操作や名前*', say: acting('Google Cloud ', (x) => {
    const w = raws(x), line = w.join(' ');
    if (/^auth (?:application-default )?login/.test(line)) return 'ブラウザで Google Cloud にログインする';
    if (/^auth list/.test(line)) return 'ログインしているアカウントの一覧を表示する';
    if (/^auth print-(?:access|identity)-token/.test(line)) return 'つなぐためのトークン（鍵の代わりになる文字）を表示する';
    if (/^config set/.test(line) && w[3]) return `ふだん使う設定 ${x.arg(2)} を ${x.arg(3)} にする`;
    if (/^config list/.test(line)) return 'ふだん使う設定の一覧を表示する';
    if (/^compute ssh/.test(line) && w[2]) return `Google Cloud のマシン ${x.arg(2)} に、ssh でつなぐ`;
    if (/^container clusters get-credentials/.test(line) && w[3]) return `Kubernetes のクラスター ${x.arg(3)} に kubectl でつなぐための設定を書き込む`;
    if (/^run deploy/.test(line)) return `Google Cloud の Cloud Run に${w[2] ? `、${x.arg(2)} を` : ''}公開する`;
    if (/^app deploy/.test(line)) return 'Google Cloud の App Engine にアプリを公開する';
    if (/^builds submit/.test(line)) return 'ソースコードを Google Cloud に送って、イメージを作る';
    if (/^storage (?:cp|mv|rsync)/.test(line) && w[3]) return `Google Cloud の置き場所との間で、${x.arg(2)} を ${x.arg(3)} へ${w[1] === 'mv' ? '移す' : w[1] === 'rsync' ? '同じ中身になるようにコピーする' : 'コピーする'}`;
    if (/^storage rm/.test(line) && w[2]) return `Google Cloud の置き場所から、${x.join(x.args.slice(2))} を消す`;
    if (/^init/.test(line)) return 'Google Cloud につなぐための設定を、質問に答えながら決める';
    return null;
  }), also: '--project --zone --region', opts: '* --project =名前 | プロジェクト {v} に対して行う\n* --zone =場所名 | 場所（ゾーン）は {v} とする\n* --region =場所名 | 地域は {v} とする\n* -q --quiet | 確認をせずに進める\n--format =形式 | {v} の形式で表示する\n--filter =条件 | {v} に合うものだけを表示する\n--limit =数:num | {v} 個まで表示する\n--account =名前 | アカウント {v} として行う\n--machine-type =種類 | マシンの大きさを {v} にする\n--image =イメージ | {v} を使う\n--num-nodes =数:num | マシンの数を {v} にする\n--async | 終わるのを待たない\n-r --recursive | 中身もすべて対象にする', does: judged(/^(?:auth (?:list|print-)|config (?:list|get)|info|version|help|topic|compute instances get-serial-port-output)/, 'Google Cloud の中のものや、つなぐための設定を変える', /^(?:auth |config (?:set|unset)|init|components|run deploy|app deploy|builds submit|storage (?:cp|mv|rm|rsync)|container clusters get-credentials)/) });

  add('az', { cat: 'net', noman: true, sum: 'Microsoft Azure のサーバーや設定を、調べたり、作ったり、変えたりする', args: '対象 操作や名前*', say: acting('Azure ', (x) => {
    const w = raws(x), line = w.join(' '), at = verbAt(x);
    if (/^login/.test(line)) return 'ブラウザで Azure にログインする';
    if (/^logout/.test(line)) return 'Azure からログアウトする';
    if (/^account set/.test(line)) return `使う契約（サブスクリプション）を${x.has('-s') ? ` ${x.val('-s')} に` : ''}切り替える`;
    if (/^account show/.test(line)) return '今使っている契約（サブスクリプション）を表示する';
    if (/^aks get-credentials/.test(line)) return `Kubernetes のクラスター${x.has('-n') ? ` ${x.val('-n')}` : ''} に kubectl でつなぐための設定を書き込む`;
    // az では、名前を -n で書く
    if (at > 0 && x.args.length === at + 1 && x.has('-n')) return `Azure の ${VERBS[w[at]][0].replace('{*}', `${x.code(w.slice(0, at).join(' '))} の ${x.val('-n')}`)}`;
    return null;
  }), also: '-g', opts: '* -g --resource-group =名前 | リソースグループ（まとめて扱う入れ物）は {v} とする\n* -n --name =名前 | 名前が {v} のものに対して行う\n* -o --output =形式 | {v} の形式で表示する\n* -s --subscription =契約 | 契約 {v} に対して行う\n* -y --yes | 確認をせずに進める\n-l --location =場所名 | 場所は {v} にする\n--query =条件 | 結果のうち、{v} だけを取り出す\n--no-wait | 終わるのを待たない\n--ids =番号 | 番号が {v} のものに対して行う\n--image =イメージ | {v} を使う\n--verbose | 途中でしていることも表示する\n--debug | 詳しい記録を表示する', does: judged(/^(?:account (?:show|list)|version|find|help|feedback)/, 'Azure の中のものや、つなぐための設定を変える', /^(?:login|logout|account (?:set|clear)|configure|config|upgrade|extension|aks get-credentials)/) });

  const GS = '* -m | 同時にいくつも動かして、速く終わらせる\n-q | 途中の知らせを表示しない\n-o =設定 | 設定 {v} を、この 1 回だけ使う\n-r -R | 中身もすべて対象にする';
  add('gsutil', { cat: 'net', noman: true, sum: 'Google Cloud Storage（ファイルの置き場所）の中を調べたり、ファイルをコピーしたり、消したりする', args: '', globalAnywhere: true, opts: GS, does: 'read', subs: {
    ls: { sum: '置き場所やファイルの一覧を表示する', args: '場所*', given: ['{*} の一覧を表示する'], opts: '* -l | 大きさや日時も表示する\n-L | 詳しい情報も表示する\n-a | 前の版も表示する', does: 'read' },
    cat: { sum: 'ファイルの中身を表示する', args: '場所+', given: ['{*} の中身を表示する'], does: 'read' },
    du: { sum: '大きさを表示する', args: '場所*', given: ['{*} の大きさを表示する'], opts: '* -s | 合計だけを表示する\n* -h | 見やすい単位で表示する', does: 'read' },
    stat: { sum: 'ファイルの情報を表示する', args: '場所+', given: ['{*} の情報を表示する'], does: 'read' },
    cp: { sum: 'ファイルをコピーする', args: 'コピー元+ コピー先', given: [null, '{1} を {2} へコピーする', null], opts: '* -n | もうあるファイルは、そのままにする\n-z =種類 | {v} のファイルは、圧縮して送る\n-a =設定 | だれが見られるかを {v} にする', does: 'change' },
    mv: { sum: 'ファイルを移す', args: '移動元+ 移動先', given: [null, '{1} を {2} へ移す', null], does: 'change' },
    rsync: { sum: '2 つの場所の中身を、同じにする', args: 'コピー元 コピー先', given: [null, '{2} を、{1} と同じ中身にする'], opts: '* -d | コピー元にないファイルは、コピー先から消す\n* -n | 実際にはせずに、することだけを表示する\n-x =形 | 名前が {v} に合うものを除く\n-c | 日時ではなく、中身で比べる', does: 'change' },
    rm: { sum: 'ファイルを消す', args: '場所+', given: ['{*} を消す'], opts: '-a | 前の版もすべて消す\n-f | 失敗しても、続ける', does: 'change' },
    mb: { sum: '新しい置き場所（バケット）を作る', args: '場所+', given: ['新しい置き場所 {*} を作る'], opts: '* -l =場所名 | 場所は {v} にする\n-c =種類 | 種類を {v} にする\n-p =名前 | プロジェクト {v} に作る', does: 'change' },
    rb: { sum: '空の置き場所（バケット）を消す', args: '場所+', given: ['空の置き場所 {*} を消す'], opts: '-f | 失敗しても、続ける', does: 'change' },
    'acl iam defacl': { sum: 'だれが見られるかを、調べたり変えたりする', args: '操作 値*', does: (/** @type {any} */ x) => (raws(x)[0] === 'get' ? 'read' : 'change') },
    'lifecycle versioning cors logging web': { sum: '置き場所の設定を、調べたり変えたりする', args: '操作 値*', does: (/** @type {any} */ x) => (raws(x)[0] === 'get' ? 'read' : 'change') },
  } });

  // ---------- 設定のとおりに、クラウドのものを作る道具 ----------

  add('pulumi', { cat: 'net', noman: true, sum: 'プログラムに書いたとおりに、クラウドのものを作ったり、変えたり、消したりする', args: '', globalAnywhere: true, opts: `* -s --stack =名前 | 環境（スタック）{v} に対して行う\n* ${HELP_Y}\n-C --cwd =場所:path | {v} に移ってから行う\n--non-interactive | 質問をしない`, does: 'read', subs: {
    'up update': { sum: '今の設定のとおりに、クラウドのものを作ったり変えたりする', args: '', opts: '* --skip-preview | 先に、変わる所を見せない\n-f --skip-preview-check | 確かめずに進める\n--target =対象 | {v} だけを対象にする\n-r --refresh | 先に、今の様子を調べ直す', does: 'change' },
    'preview pre': { sum: '何が変わるかだけを表示する', args: '', opts: '--diff | 変わる所を詳しく表示する', does: 'read' },
    destroy: { sum: 'この設定で作ったものを、すべて消す', args: '', opts: '--target =対象 | {v} だけを対象にする\n--remove | 終わったら、環境の記録も消す', does: 'change' },
    refresh: { sum: '記録を、クラウドの今の様子に合わせる', args: '', does: 'change' },
    new: { sum: '新しいプロジェクトを作る', args: 'ひな形?', given: ['ひな形 {1} から、新しいプロジェクトを作る'], does: 'change' },
    stack: { sum: '環境（スタック）を、調べたり、作ったり、消したりする', args: '操作? 名前*', say: (/** @type {any} */ x) => { const n = x.args.length > 1 ? ` ${x.arg(1)}` : ''; return { init: `環境（スタック）${n} を作る`, select: `使う環境（スタック）を${n} に切り替える`, ls: '環境（スタック）の一覧を表示する', rm: `環境（スタック）${n} の記録を消す`, output: `環境の結果の値${n} を表示する` }[raws(x)[0]] || null; }, opts: '-f --force | 作ったものが残っていても消す', does: (/** @type {any} */ x) => (/^(?:ls|output|history|graph|)$/.test(raws(x)[0] || '') ? 'read' : 'change') },
    config: { sum: '設定の値を、調べたり、決めたりする', args: '操作? 名前 値?', say: (/** @type {any} */ x) => ({ set: x.args.length > 2 ? `設定 ${x.arg(1)} を ${x.arg(2)} にする` : `設定 ${x.arg(1)} の値を決める`, get: `設定 ${x.arg(1)} の値を表示する`, rm: `設定 ${x.arg(1)} を消す` }[raws(x)[0]] || null), opts: '* --secret | 暗号化して保存する\n--show-secrets | 暗号化した値も表示する', does: (/** @type {any} */ x) => (/^(?:set|rm|cp|refresh|set-all|rm-all)$/.test(raws(x)[0] || '') ? 'change' : 'read') },
    'login logout': { sum: '記録の置き場所に、ログインする。または、ログアウトする', args: '場所?', does: 'change' },
    logs: { sum: 'クラウドのもののログを表示する', args: '', opts: '-f --follow | 新しく出たログも、続けて表示する', does: 'read' },
  } });
  add('cdk', { cat: 'net', noman: true, sum: 'プログラムに書いたとおりに、AWS のものを作ったり、変えたり、消したりする', args: '', globalAnywhere: true, opts: '* --profile =名前 | 設定 {v} を使う\n-c --context =値 | プログラムに {v} を渡す\n-v --verbose | 途中でしていることも表示する', does: 'read', subs: {
    deploy: { sum: '今の設定のとおりに、AWS のものを作ったり変えたりする', args: 'まとまり*', given: ['{*} を、設定のとおりに AWS に作る。もうあれば変える'], opts: '* --all | すべてを対象にする\n* --require-approval =いつ{never:確認しない;any-change:何かが変わるとき;broadening:権限が広がるとき} | 確認するのは、{v}\n--hotswap | 速く終わるように、変えられる所を直接変える\n--no-rollback | 失敗しても、元に戻さない', does: 'change' },
    destroy: { sum: '作ったものをまとめて消す', args: 'まとまり*', given: ['{*} で作ったものを、まとめて消す'], opts: '* --all | すべてを対象にする\n-f --force | 確認をせずに進める', does: 'change' },
    diff: { sum: '今あるものと、設定の違いを表示する', args: 'まとまり*', given: ['{*} の、今あるものと設定の違いを表示する'], does: 'read' },
    'synth synthesize': { sum: 'AWS に渡す設定（テンプレート）を作って表示する', args: 'まとまり*', given: ['{*} の、AWS に渡す設定（テンプレート）を作って表示する'], opts: '-q --quiet | 表示しない', does: 'change:cdk.out に、作ったものを置く' },
    'list ls': { sum: 'まとまり（スタック）の一覧を表示する', args: '', does: 'read' },
    init: { sum: '新しいプロジェクトを作る', args: '種類?', opts: '* -l --language =言語 | {v} で書く', does: 'change' },
    bootstrap: { sum: 'AWS に、CDK を使うための準備をする', args: '環境*', does: 'change' },
  } });
  const SAM = '* --stack-name =名前 | まとまり（スタック）の名前は {v} とする\n-t --template-file --template =ファイル:path | 設定を {v} から読む';
  add('sam', { cat: 'net', noman: true, sum: 'AWS の Lambda などのアプリを、作ったり、手元で試したり、公開したりする', args: '', globalAnywhere: true, opts: '* --profile =名前 | 設定 {v} を使う\n--region =場所名 | 地域は {v} とする\n--debug | 詳しい記録を表示する', does: 'read', subs: {
    init: { sum: '新しいアプリのひな形を作る', args: '', opts: '* -r --runtime =種類 | {v} で動くものにする\n-n --name =名前 | 名前を {v} にする', does: 'change' },
    build: { sum: 'アプリを、公開できる形に作る', args: '関数?', opts: `* --use-container | コンテナの中で作る\n${SAM}`, does: 'change' },
    deploy: { sum: 'アプリを AWS に公開する', args: '', opts: `* --guided | 質問に答えながら決める\n${SAM}\n--no-confirm-changeset | 確認をせずに進める\n--capabilities =許可 | {v} を許す`, does: 'change' },
    delete: { sum: '公開したアプリを、作ったものごと消す', args: '', opts: `${SAM}\n--no-prompts | 確認をせずに進める`, does: 'change' },
    validate: { sum: '設定に誤りがないかを調べる', args: '', opts: `${SAM}\n--lint | 詳しく調べる`, does: 'read' },
    logs: { sum: 'アプリのログを表示する', args: '', opts: `${SAM}\n* -n --name =関数 | 関数 {v} のログを表示する\n--tail | 新しく出たログも、続けて表示する`, does: 'read' },
    local: { sum: 'アプリを手元で動かして試す', args: '操作 関数?', say: (/** @type {any} */ x) => ({ invoke: `関数${x.args.length > 1 ? ` ${x.arg(1)}` : ''} を、手元で 1 回動かす`, 'start-api': 'アプリの受け口（API）を、手元で動かす', 'start-lambda': '関数を呼ぶ受け口を、手元で動かす' }[raws(x)[0]] || null), opts: '-e --event =ファイル:path | {v} の中身を渡す\n-p --port =番号:num | {v} 番のポートで待つ', does: 'maybe:アプリの内容による' },
    sync: { sum: '手元の変更を、AWS のアプリにすぐに写す', args: '', opts: `* --watch | ファイルが変わるたびに写す\n${SAM}`, does: 'change' },
  } });
  add('kustomize', { cat: 'net', noman: true, sum: 'Kubernetes の設定ファイルを、環境ごとの違いを重ねて作る', args: '', opts: '', does: 'read', subs: {
    build: { sum: '違いを重ねた設定を作って表示する', args: '場所:path?', given: ['{1} の、違いを重ねた設定を作って表示する'], opts: '* -o --output =ファイル:path | 結果を {v} に書き込む\n--enable-helm | Helm のチャートも使う', does: (/** @type {any} */ x) => (x.has('-o') ? 'change' : 'read') },
    edit: { sum: '設定ファイル（kustomization.yaml）を書き換える', args: '操作 値*', does: 'change' },
    create: { sum: '設定ファイル（kustomization.yaml）を作る', args: '', opts: '--autodetect | 今いるディレクトリの設定ファイルを、すべて入れる\n--resources =ファイル | {v} を入れる', does: 'change' },
    version: { sum: '版を表示する', args: '', does: 'read' },
  } });

  // ---------- 公開する道具 ----------

  add('firebase', { cat: 'net', noman: true, sum: 'Firebase（Google のアプリ用のサービス）に、アプリを公開したり、設定を変えたりする', args: '操作 値*', say: (x) => ({ deploy: `Firebase に${x.has('--only') ? `、${x.val('--only')} だけを` : 'アプリを'}公開する`, login: 'ブラウザで Firebase にログインする', logout: 'Firebase からログアウトする', init: 'このディレクトリで Firebase を使うための設定を作る', serve: 'アプリを手元で動かして試す', 'emulators:start': 'Firebase の代わりになるものを、手元で動かす', 'projects:list': 'プロジェクトの一覧を表示する', use: x.args.length > 1 ? `使うプロジェクトを ${x.arg(1)} に切り替える` : '今使っているプロジェクトを表示する', 'hosting:disable': '公開しているサイトを止める', 'firestore:delete': `Firestore（データベース）から、${x.args.length > 1 ? x.arg(1) : '指定したデータ'} を消す`, 'functions:log': '関数のログを表示する', 'functions:delete': `関数 ${x.join(x.args.slice(1))} を消す` })[x.rawArg(0) || ''] || null, opts: '* --only =対象 | {v} だけを対象にする\n* -P --project =名前 | プロジェクト {v} に対して行う\n--except =対象 | {v} を除く\n-m --message =文章 | 記録に残す文を {v} にする\n--token =トークン | トークン {v} で認証する\n-f --force | 確認をせずに進める\n-r --recursive | 中身もすべて対象にする\n--all-collections | データをすべて対象にする', does: (x) => (/^(?:projects:list|apps:list|functions:log|functions:list|hosting:sites:list|help|)$/.test(raws(x)[0] || '') || raws(x).join(' ') === 'use' ? 'read' : /^(?:serve|emulators:)/.test(raws(x)[0]) ? 'maybe:アプリの内容による' : 'change:Firebase の中のものや設定を変える') });
  add('vercel', { cat: 'net', noman: true, sum: 'Vercel に、ウェブサイトやアプリを公開する', args: '操作? 値*', say: (x) => (!x.args.length || /^(?:deploy|\.|.*\/.*)$/.test(x.rawArg(0) || '') ? `Vercel に、${x.has('--prod') ? '本番として' : '試しに見られる形で'}公開する` : { dev: 'アプリを手元で動かして試す', login: 'Vercel にログインする', logout: 'Vercel からログアウトする', ls: '公開したものの一覧を表示する', list: '公開したものの一覧を表示する', logs: `${x.args.length > 1 ? `${x.arg(1)} の` : ''}ログを表示する`, rm: `公開した ${x.join(x.args.slice(1))} を消す`, remove: `公開した ${x.join(x.args.slice(1))} を消す`, link: 'このディレクトリを、Vercel のプロジェクトにつなぐ', pull: 'プロジェクトの設定と環境変数を取ってくる', build: '公開できる形に作る', rollback: '本番を、前に公開したものに戻す', promote: `${x.arg(1)} を本番にする`, whoami: 'ログインしているユーザーの名前を表示する', inspect: `${x.arg(1)} の情報を表示する` }[x.rawArg(0) || ''] || null), opts: '* --prod | 本番として公開する\n* -y --yes | 質問をせずに進める\n--token =トークン | トークン {v} で認証する\n-e --env =値 | 環境変数 {v} を渡す\n-f --force | 記録を使わずに、作り直す\n--prebuilt | もう作ってあるものを公開する', does: (x) => (/^(?:ls|list|logs|whoami|inspect|help)$/.test(raws(x)[0] || '') ? 'read' : raws(x)[0] === 'dev' ? 'maybe:アプリの内容による' : 'change:公開したものや設定を変える') });
  add('netlify ntl', { cat: 'net', noman: true, sum: 'Netlify に、ウェブサイトを公開する', args: '操作 値*', say: (x) => ({ deploy: `Netlify に、${x.has('-p') ? '本番として' : '試しに見られる形で'}公開する`, dev: 'サイトを手元で動かして試す', login: 'Netlify にログインする', logout: 'Netlify からログアウトする', init: 'このディレクトリを、Netlify のサイトとして使う設定をする', link: 'このディレクトリを、Netlify のサイトにつなぐ', build: '公開できる形に作る', status: 'ログインとサイトの様子を表示する', open: 'サイトの管理の画面をブラウザで開く', 'sites:list': 'サイトの一覧を表示する', 'sites:delete': `サイト${x.args.length > 1 ? ` ${x.arg(1)}` : ''} を消す` })[x.rawArg(0) || ''] || null, opts: '* -p --prod | 本番として公開する\n* -d --dir =場所:path | {v} の中を公開する\n-m --message =文章 | 記録に残す文を {v} にする\n-s --site =番号 | サイト {v} に対して行う\n-f --force | 確認をせずに進める', does: (x) => (/^(?:status|sites:list|env:list|help|)$/.test(raws(x)[0] || '') ? 'read' : raws(x)[0] === 'dev' ? 'maybe:サイトの内容による' : 'change:公開したものや設定を変える') });
  add('fly flyctl', { cat: 'net', noman: true, sum: 'Fly.io に、アプリを公開したり、設定を変えたりする', args: '操作 値*', say: (x) => { const w = raws(x), n = x.args.length > 2 ? ` ${x.arg(2)}` : ''; return { deploy: 'Fly.io に、アプリを公開する', launch: '新しいアプリの設定を作って、Fly.io に公開する', status: 'アプリの様子を表示する', logs: 'アプリのログを表示し続ける', open: 'アプリをブラウザで開く', auth: { login: 'Fly.io にログインする', logout: 'Fly.io からログアウトする', whoami: 'ログインしているユーザーを表示する' }[w[1]], apps: { list: 'アプリの一覧を表示する', destroy: `アプリ${n} を、データごと消す`, create: `アプリ${n} を作る` }[w[1]], secrets: { list: '秘密の値の名前の一覧を表示する', set: '秘密の値を決める', unset: `秘密の値${n} を消す` }[w[1]], ssh: 'アプリの動いているマシンにつなぐ', scale: 'アプリの数や大きさを、調べるか変える', volumes: { list: '保存する場所の一覧を表示する', destroy: `保存する場所${n} を、データごと消す` }[w[1]] }[w[0]] || null; }, opts: '* -a --app =名前 | アプリ {v} に対して行う\n-c --config =ファイル:path | 設定を {v} から読む\n-y --yes | 確認をせずに進める\n--remote-only | 手元ではなく、Fly.io の側で作る', does: (x) => { const w = raws(x); return /^(?:status|logs|open|version|help|)$/.test(w[0] || '') || /^(?:list|show|whoami|status)$/.test(w[1] || '') ? 'read' : w[0] === 'ssh' ? 'maybe:つないだ先でする操作による' : 'change:公開したものや設定を変える'; } });

  // ---------- コンテナと仮想マシン ----------

  add('buildah', { cat: 'dev', noman: true, sum: 'コンテナのイメージを作る', args: '操作 値*', say: (x) => ({ bud: `Dockerfile から、イメージ${x.has('-t') ? ` ${x.val('-t')} ` : ''}を作る`, build: `Dockerfile から、イメージ${x.has('-t') ? ` ${x.val('-t')} ` : ''}を作る`, from: `イメージ ${x.arg(1)} をもとに、作業用のコンテナを作る`, run: `作業用のコンテナ ${x.arg(1)} の中で ${x.code(raws(x).slice(2).join(' '))} を動かす`, copy: `作業用のコンテナ ${x.arg(1)} の中に、${x.arg(2)} をコピーする`, commit: `作業用のコンテナ ${x.arg(1)} から、イメージを作る`, push: `イメージ ${x.arg(1)} を送る`, pull: `イメージ ${x.arg(1)} を取ってくる`, images: '手元にあるイメージの一覧を表示する', containers: '作業用のコンテナの一覧を表示する', rm: x.has('-a') ? '作業用のコンテナを、すべて消す' : `作業用のコンテナ ${x.join(x.args.slice(1))} を消す`, rmi: x.has('-a') ? 'イメージを、すべて消す' : `イメージ ${x.join(x.args.slice(1))} を消す`, login: 'イメージの置き場所にログインする' })[x.rawArg(0) || ''] || null, opts: '* -t --tag =名前 | 名前を {v} にする\n* -f --file =ファイル:path | 手順を {v} から読む\n-a --all | すべてを対象にする\n--no-cache | 前に作ったものを使わない\n--build-arg =値 | 作るときの値 {v} を渡す', does: (x) => (/^(?:images|containers|inspect|version|info|)$/.test(raws(x)[0] || '') ? 'read' : 'change:イメージや作業用のコンテナを変える') });
  add('cosign', { cat: 'dev', noman: true, sum: 'コンテナのイメージなどに署名を付けたり、署名を確かめたりする', args: '操作 対象*', say: (x) => ({ sign: `イメージ ${x.join(x.args.slice(1))} に署名を付ける`, verify: `イメージ ${x.join(x.args.slice(1))} の署名を確かめる`, 'generate-key-pair': '署名に使う鍵の組を作る', 'sign-blob': `ファイル ${x.join(x.args.slice(1))} に署名を付ける`, 'verify-blob': `ファイル ${x.join(x.args.slice(1))} の署名を確かめる`, attest: `イメージ ${x.arg(1)} に、作り方などの証明を付ける`, tree: `イメージ ${x.arg(1)} に付いている署名などを表示する` })[x.rawArg(0) || ''] || null, opts: '* --key =鍵 | 鍵 {v} を使う\n* -y --yes | 確認をせずに進める\n--certificate-identity =名前 | 署名した人が {v} かを確かめる\n--certificate-oidc-issuer =URL:url | 名前を確かめた所が {v} かを確かめる\n-a --annotations =値 | 目印 {v} を付ける', does: (x) => (/^(?:verify|tree|triangulate|public-key|version|verify-|)/.test(raws(x)[0] || '') && /^(?:verify.*|tree|triangulate|public-key|version|)$/.test(raws(x)[0] || '') ? 'read' : 'change:署名や鍵を作る') });
  const VM = (/** @type {string} */ what) => (/** @type {any} */ x) => { const n = x.args.length > 1 ? ` ${x.arg(1)}` : ''; return { list: `${what}の一覧を表示する`, status: `${what}${n} の様子を表示する`, start: `${what}${n} を起動する`, stop: `${what}${n} を、電源を切るように止める`, shutdown: `${what}${n} を終わらせる`, reboot: `${what}${n} を起動し直す`, reset: `${what}${n} を、電源を入れ直すように起動し直す`, destroy: `${what}${n} を、ディスクごと消す`, config: `${what}${n} の設定を表示する`, set: `${what}${n} の設定を変える`, create: `${what}${n} を作る`, clone: `${what}${n} を写して、${x.args.length > 2 ? x.arg(2) : '新しいもの'} を作る`, snapshot: `${what}${n} の今の状態を、${x.args.length > 2 ? x.arg(2) : '名前を付けて'} として記録する`, rollback: `${what}${n} を、記録した ${x.args.length > 2 ? x.arg(2) : '状態'} に戻す`, delsnapshot: `${what}${n} の記録 ${x.args.length > 2 ? x.arg(2) : ''} を消す`, listsnapshot: `${what}${n} の記録の一覧を表示する`, migrate: `${what}${n} を、別のマシン ${x.args.length > 2 ? x.arg(2) : ''} に移す`, enter: `${what}${n} の中のシェルを開く` }[x.rawArg(0) || ''] || null; };
  const VM_OPTS = '* --purge | 予定などに残っている記録からも消す\n* --destroy-unreferenced-disks | 使っていないディスクも消す\n--full | ディスクも丸ごと写す\n--name =名前 | 名前を {v} にする\n--memory =大きさ:num | メモリを {v} MB にする\n--force | 無理に進める';
  const VM_DOES = (/** @type {any} */ x) => (/^(?:list|status|config|listsnapshot|help|pending|)$/.test(raws(x)[0] || '') ? 'read' : /^(?:enter|exec|terminal|monitor)$/.test(raws(x)[0]) ? 'maybe:中でする操作による' : 'change:仮想マシンやコンテナを変える');
  add('qm', { cat: 'process', noman: true, sum: 'Proxmox の仮想マシンを、作ったり、動かしたり、消したりする', args: '操作 値*', say: VM('仮想マシン'), opts: VM_OPTS, does: VM_DOES });
  add('pct', { cat: 'process', noman: true, sum: 'Proxmox のコンテナを、作ったり、動かしたり、消したりする', args: '操作 値*', say: VM('コンテナ'), opts: VM_OPTS, does: VM_DOES });
  add('lxc incus', { cat: 'process', noman: true, sum: 'LXD のコンテナや仮想マシンを、作ったり、動かしたり、消したりする', args: '操作 値*', say: (x) => { const n = x.join(x.args.slice(1)); return { list: 'コンテナの一覧を表示する', ls: 'コンテナの一覧を表示する', info: x.args.length > 1 ? `${n} の情報を表示する` : 'LXD の情報を表示する', launch: `イメージ ${x.arg(1)} から、コンテナ${x.args.length > 2 ? ` ${x.arg(2)}` : ''} を作って起動する`, init: `イメージ ${x.arg(1)} から、コンテナ${x.args.length > 2 ? ` ${x.arg(2)}` : ''} を作る`, start: `コンテナ ${n} を起動する`, stop: `コンテナ ${n} を止める`, restart: `コンテナ ${n} を起動し直す`, delete: `コンテナ ${n} を、中のデータごと消す`, rm: `コンテナ ${n} を、中のデータごと消す`, exec: `コンテナ ${x.arg(1)} の中で${x.args.length > 2 ? ` ${x.code(raws(x).slice(2).join(' '))} を` : 'コマンドを'}動かす`, snapshot: `コンテナ ${x.arg(1)} の今の状態を記録する`, restore: `コンテナ ${x.arg(1)} を、記録した状態に戻す`, copy: `${x.arg(1)} を写して、${x.arg(2)} を作る`, move: `${x.arg(1)} を ${x.arg(2)} に移す` }[x.rawArg(0) || ''] || null; }, opts: '* -f --force | 動いていても、止めて進める\n-c --config =設定 | 設定 {v} を付ける\n-p --profile =名前 | 設定のまとまり {v} を使う\n--vm | 仮想マシンとして作る', does: (x) => (/^(?:list|ls|info|version|help|)$/.test(raws(x)[0] || '') || /^(?:list|show|get|info)$/.test(raws(x)[1] || '') ? 'read' : raws(x)[0] === 'exec' ? 'maybe:コンテナの中で動かすコマンドによる' : 'change:コンテナを変える') });

  // ---------- データベースとバックアップ ----------

  add('kopia', { cat: 'archive', noman: true, sum: 'ファイルを暗号化して、変わった分だけバックアップする', args: '操作 値*', say: (x) => { const w = raws(x), n = x.args.length > 2 ? ` ${x.join(x.args.slice(2))} ` : ''; return { 'snapshot create': `${n || '指定した場所'}をバックアップする`, 'snapshot list': `${n ? `${n}の` : ''}バックアップの一覧を表示する`, 'snapshot delete': !n ? '消すバックアップの番号を書いていないので、エラーになる' : x.has('--delete') ? `バックアップ${n}を消す` : `${n}を消すとしたら、どのバックアップが消えるかを表示する（${x.code('--delete')} がないので、消さない）`, 'snapshot restore': `バックアップ${n}を元に戻す`, 'snapshot verify': 'バックアップに誤りがないかを調べる', 'repository create': 'バックアップの置き場所を作る', 'repository connect': 'バックアップの置き場所につなぐ', 'repository status': 'バックアップの置き場所の様子を表示する', 'maintenance run': '使っていないデータを片付ける', 'policy set': 'バックアップの残し方の決まりを変える' }[w.slice(0, 2).join(' ')] || (w[0] === 'restore' && x.args.length > 1 ? `バックアップ ${x.arg(1)} を${x.args.length > 2 ? ` ${x.arg(2)} に` : ''}元に戻す` : null); }, opts: '* --delete | 本当に消す（付けないと、消えるものを表示するだけ）\n--all | すべてを対象にする\n--all-snapshots-for-source | 番号の代わりに書いた場所の、すべてのバックアップを対象にする\n--path =場所:path | 場所は {v} とする\n-p --password =パスワード | パスワードは {v} とする', does: (x) => { const w = raws(x).slice(0, 2).join(' '); return /(?:^| )(?:list|status|show|verify|estimate|info|ls)$|^(?:diff|show|list|)(?: |$)/.test(w) || w === 'snapshot delete' && !x.has('--delete') ? 'read' : 'change:バックアップや、その設定を変える'; } });
  add('duckdb', { cat: 'db', noman: true, longNames: true, sum: 'DuckDB（1 つのファイルに入るデータベース。CSV なども調べられる）を開いて、SQL を実行する', args: 'ファイル:path? SQL:code?', given: ['データベース {1} を開いて、SQL を打ち込めるようにする', 'データベース {1} で、SQL の {2} を実行する'], say: (x) => (x.has('-c') ? `${x.args.length ? `データベース ${x.arg(0)} で、` : ''}SQL の ${x.val('-c')} を実行する` : null), opts: '* -c =SQL:code | {v} を実行して終わる\n* -readonly | 読むだけの形で開く\n* -csv | CSV の形で表示する\n* -json | JSON の形で表示する\n-markdown | Markdown の表の形で表示する\n-init =ファイル:path | 先に {v} に書いた命令を実行する', does: (x) => (x.has('-readonly') ? 'read' : 'maybe:実行する SQL による') });
  add('clickhouse-client', { cat: 'db', noman: true, sum: 'ClickHouse（大量のデータを速く集計するデータベース）につないで、SQL を実行する', args: '', say: (x) => (x.has('-q') ? `ClickHouse で、SQL の ${x.val('-q')} を実行する` : null), opts: '* -q --query =SQL:code | {v} を実行して終わる\n* -h --host =相手:host | {v} につなぐ\n* -d --database =名前 | データベース {v} を使う\n--port =番号:num | {v} 番のポートにつなぐ\n-u --user =ユーザー | ユーザー {v} としてつなぐ\n--password [=パスワード] | パスワードは {v} とする\n* -f --format =形式 | {v} の形式で表示する\n-n --multiquery | SQL を、; で区切っていくつも書けるようにする\n-t --time | かかった時間も表示する', does: 'maybe:実行する SQL による' });
  add('consul', { cat: 'net', noman: true, longNames: true, sum: 'Consul（サービスの場所や設定の値を、みんなで共有する仕組み）を、動かしたり、調べたりする', args: '操作 値*', say: (x) => { const w = raws(x), k = x.args.length > 2 ? ` ${x.arg(2)}` : ''; if (w[0] === 'kv') return { get: x.has('-recurse') ? `${k ? `${k} で始まる` : 'すべての'}値を表示する` : `${k} の値を表示する`, put: `${k} の値を${x.args.length > 3 ? ` ${x.arg(3)} ` : ''}にする`, delete: x.has('-recurse') ? `${k && x.rawArg(2) ? `${k} で始まる値をまとめて` : '値をすべて'}消す` : `${k} の値を消す` }[w[1]] || null; return { agent: 'Consul を動かす', members: '参加しているマシンの一覧を表示する', catalog: '登録されているサービスなどを表示する', join: `${x.arg(1)} の集まりに加わる`, leave: '集まりから抜けて、Consul を終わらせる', reload: '設定を読み直させる', validate: `設定 ${x.arg(1)} に誤りがないかを調べる`, monitor: 'ログを表示し続ける', info: 'Consul の様子を表示する' }[w[0]] || null; }, opts: '* -recurse | その名前で始まるものを、すべて対象にする\n* -dev | 試すための、簡単な設定で動かす\n-server | まとめ役として動かす\n-config-dir =場所:path | 設定を {v} から読む\n-http-addr =相手 | {v} につなぐ\n-token =トークン | トークン {v} で認証する', does: (x) => { const w = raws(x); return /^(?:members|catalog|info|validate|monitor|version|)$/.test(w[0] || '') || /^(?:get|list|read|export|inspect)$/.test(w[1] || '') ? 'read' : 'change:Consul の値や、参加の状態を変える'; } });

  // ---------- 開発 ----------

  const BREW = 'パッケージ {*}';
  add('brew', { cat: 'package', noman: true, sum: 'Homebrew で、パッケージ（ソフトウェア）を入れたり、新しくしたり、消したりする', args: '', globalAnywhere: true, opts: `-v --verbose | 途中でしていることも表示する\n-q --quiet | 途中の知らせを表示しない\n${VERSION}`, does: 'read', subs: {
    '--prefix --cellar --repository --cache': { sum: 'Homebrew が入れたものの置き場所を表示する', args: 'パッケージ*', given: [`${BREW} の置き場所を表示する`], does: 'read' },
    install: { sum: 'パッケージを入れる', args: 'パッケージ+', given: [`${BREW} を入れる`], opts: '* --cask | 画面のあるアプリとして入れる\n--HEAD | 開発中のいちばん新しいものを入れる\n-n --dry-run | 実際にはせずに、することだけを表示する\n-f --force | 確かめずに進める', does: 'change' },
    'uninstall remove rm': { sum: 'パッケージを消す', args: 'パッケージ+', given: [`${BREW} を消す`], opts: '* --cask | 画面のあるアプリを消す\n* --zap | 設定なども含めて消す\n--ignore-dependencies | 使っているものがあっても消す\n-f --force | すべての版を消す', does: 'change' },
    upgrade: { sum: '入っているものを、すべて新しくする', args: 'パッケージ*', given: [`${BREW} を新しくする`], opts: '-n --dry-run | 実際にはせずに、することだけを表示する\n--greedy | 自分で新しくなるアプリも対象にする', does: 'change' },
    'update up': { sum: 'Homebrew と、入れられるパッケージの一覧を新しくする（入っているパッケージは新しくしない）', args: '', does: 'change' },
    'list ls': { sum: '入っているパッケージの一覧を表示する', args: 'パッケージ*', given: [`${BREW} が入れたファイルの一覧を表示する`], opts: '--cask | 画面のあるアプリだけを表示する\n--versions | 版も表示する\n-1 | 1 行に 1 つずつ表示する', does: 'read' },
    search: { sum: 'パッケージを探す', args: '言葉', given: ['名前に {1} を含むパッケージを探す'], does: 'read' },
    info: { sum: 'パッケージの情報を表示する', args: 'パッケージ*', given: [`${BREW} の情報を表示する`], does: 'read' },
    outdated: { sum: '新しくできるパッケージの一覧を表示する', args: '', does: 'read' },
    cleanup: { sum: '古い版と、使い終わったダウンロードを消す', args: 'パッケージ*', opts: '-n --dry-run | 実際にはせずに、することだけを表示する\n--prune =日数 | {v} 日より前のものを消す', does: 'change' },
    autoremove: { sum: '自動で入ったもののうち、もう不要なものを消す', args: '', opts: '-n --dry-run | 実際にはせずに、することだけを表示する', does: 'change' },
    doctor: { sum: 'Homebrew の状態に、おかしい所がないかを調べる', args: '', does: 'read' },
    tap: { sum: 'パッケージの配布元を加える（書かないと、一覧を表示する）', args: '配布元? URL:url?', given: ['パッケージの配布元 {1} を加える', null], does: (/** @type {any} */ x) => (x.args.length ? 'change' : 'read') },
    untap: { sum: 'パッケージの配布元を外す', args: '配布元+', given: ['パッケージの配布元 {*} を外す'], does: 'change' },
    services: { sum: '裏で動かすサービスを、調べたり、動かしたり、止めたりする', args: '操作? サービス?', say: (/** @type {any} */ x) => { const n = x.args.length > 1 ? `サービス ${x.arg(1)} を` : 'サービスを'; return { list: 'サービスの一覧を表示する', start: `${n}動かして、ログインのときにも動くようにする`, stop: `${n}止めて、ログインのときにも動かないようにする`, restart: `${n}起動し直す`, run: `${n}動かす（ログインのときには動かさない）` }[raws(x)[0] || 'list'] || null; }, opts: '--all | すべてのサービスを対象にする', does: (/** @type {any} */ x) => (/^(?:list|info|)$/.test(raws(x)[0] || '') ? 'read' : 'change') },
    bundle: { sum: 'Brewfile に書いたものを、まとめて入れる', args: '操作?', say: (/** @type {any} */ x) => ({ dump: '入っているものの一覧を、Brewfile に書き出す', check: 'Brewfile に書いたものが、すべて入っているかを調べる', cleanup: `Brewfile に書いていないものを${x.has('-f') ? '消す' : '表示する'}` }[raws(x)[0]] || null), opts: '--file =ファイル:path | {v} を使う\n-f --force | 確かめずに進める', does: (/** @type {any} */ x) => (raws(x)[0] === 'check' || raws(x)[0] === 'cleanup' && !x.has('-f') ? 'read' : 'change') },
    'pin unpin link unlink': { sum: 'パッケージの版を固定したり、使えるようにつないだりする', args: 'パッケージ+', does: 'change' },
    deps: { sum: 'パッケージに必要なものを表示する', args: 'パッケージ*', given: [`${BREW} に必要なものを表示する`], opts: '--tree | 木の形で表示する', does: 'read' },
  } });
  add('code', { cat: 'dev', noman: true, sum: 'Visual Studio Code で、ファイルやディレクトリを開く', args: '場所:path*', given: ['{*} を Visual Studio Code で開く'], say: (x) => (x.has('--list-extensions') ? '入っている拡張機能の一覧を表示する' : x.has('--install-extension') ? `拡張機能 ${x.val('--install-extension')} を入れる` : x.has('--uninstall-extension') ? `拡張機能 ${x.val('--uninstall-extension')} を消す` : x.has('-d') && x.args.length > 1 ? `${x.arg(0)} と ${x.arg(1)} の違いを、Visual Studio Code で見る` : null), opts: '* -n --new-window | 新しい窓で開く\n* -r --reuse-window | 今の窓で開く\n* -d --diff | 2 つのファイルの違いを見る\n* -w --wait | 閉じるまで待つ\n* -g --goto | ファイル:行 の形で書いた所を開く\n-a --add | 今の窓に、ディレクトリを加える\n* --install-extension =名前 | 拡張機能 {v} を入れる\n--uninstall-extension =名前 | 拡張機能 {v} を消す\n--list-extensions | 入っている拡張機能の一覧を表示する\n--disable-extensions | 拡張機能を使わずに開く\n-v --version | 版を表示する', does: (x) => (x.has('--install-extension', '--uninstall-extension') ? 'change:拡張機能を変える' : x.has('--list-extensions', '--version') ? 'read' : 'maybe:開いた画面でする操作による') });
  add('bazel bazelisk', { cat: 'dev', noman: true, sum: 'BUILD に書いた手順で、プログラムを作ったり、テストしたりする', args: '', opts: VERSION, does: 'read', subs: {
    build: { sum: 'プログラムを作る', args: '作るもの+', given: ['{*} を作る'], opts: '* -c --compilation_mode =種類{opt:速く動くように;dbg:デバッグできるように;fastbuild:すばやく} | {v}作る\n--config =名前 | 設定 {v} を使う\n-k --keep_going | 失敗しても、できる所まで続ける\n-j --jobs =数 | 同時に {v} 個まで動かす', does: 'change' },
    test: { sum: 'テストを動かす', args: 'テスト+', given: ['テスト {*} を動かす'], opts: '* --test_output =種類 | 結果の出し方を {v} にする\n-c --compilation_mode =種類 | {v} の形で作る\n--test_filter =名前 | {v} に合うテストだけを動かす', does: 'maybe:テストの内容による' },
    run: { sum: 'プログラムを作って動かす', args: '作るもの 渡す引数*', given: ['{1} を作って動かす', null], opts: '-c --compilation_mode =種類 | {v} の形で作る', does: 'maybe:プログラムの内容による' },
    query: { sum: '作るものの、つながりを調べる', args: '条件', given: ['条件 {1} に合う、作るものを調べる'], opts: '--output =形式 | {v} の形式で表示する', does: 'read' },
    clean: { sum: '作ったものを消す', args: '', opts: '* --expunge | 作業用の場所も、丸ごと消す', does: 'change' },
    info: { sum: '使っている場所や設定を表示する', args: '項目?', does: 'read' },
    shutdown: { sum: '裏で動いている Bazel を終わらせる', args: '', does: 'change' },
  } });
  add('jest', { cat: 'dev', noman: true, longNames: true, sum: 'JavaScript のテストを動かす（Jest）', args: 'テストのファイル:path*', given: ['名前が {*} に合うファイルの、JavaScript のテストを動かす'], opts: '* --watch | ファイルが変わるたびに、関係するテストをやり直す\n--watchAll | ファイルが変わるたびに、すべてのテストをやり直す\n* --coverage | テストが通ったコードの割合も調べる\n* -t --testNamePattern =名前 | 名前が {v} に合うテストだけを動かす\n* -u --updateSnapshot | 記録しておいた正しい結果を、今の結果で置き換える\n-i --runInBand | 1 つずつ順に動かす\n--ci | 自動で動かすとき用に、新しい記録を作らない\n--bail | 失敗したら、そこでやめる\n-c --config =ファイル:path | 設定を {v} から読む\n--verbose | テストごとの結果も表示する\n--passWithNoTests | テストがなくても、成功とする', does: 'maybe:テストの内容による' });
  add('black', { cat: 'dev', noman: true, sum: 'Python のソースコードの形を整える', args: '場所:path*', given: ['{*} の Python のコードの形を整える（ファイルを書き換える）'], say: (x) => (x.has('--check', '--diff') && x.args.length ? `${x.join(x.args)} の Python のコードに、${x.has('--diff') ? '直す所があれば、違いを表示する' : '直す所があるかだけを調べる'}（書き換えない）` : null), opts: '* --check | 直さずに、直す所があるかだけを調べる\n* --diff | 直さずに、違いを表示する\n* -l --line-length =文字数:num | 1 行は {v} 文字までにする\n-t --target-version =版 | {v} に合わせる\n-c --code =コード:code | {v} の形を整えて表示する\n-S --skip-string-normalization | 引用符の種類は変えない\n-q --quiet | 途中の知らせを表示しない\n--exclude =形 | 名前が {v} に合うものを除く', does: (x) => (x.has('--check', '--diff', '-c') || !x.args.length ? 'read' : 'change:ソースコードを書き換える') });
  add('ruff', { cat: 'dev', noman: true, sum: 'Python のソースコードの誤りを調べたり、形を整えたりする', args: '', opts: '-q --quiet | 途中の知らせを表示しない\n--config =ファイル:path | 設定を {v} から読む\n-V --version | 版を表示する', does: 'read', subs: {
    check: { sum: 'Python のコードに誤りがないかを調べる', args: '場所:path*', given: ['{*} の Python のコードに、誤りがないかを調べる'], opts: '* --fix | 直せるものは直す\n* --watch | ファイルが変わるたびに、やり直す\n--select =決まり | 決まり {v} だけを使う\n--ignore =決まり | 決まり {v} は使わない\n--unsafe-fixes | 動きが変わるかもしれない直し方も使う\n--output-format =形式 | {v} の形式で表示する', does: (/** @type {any} */ x) => (x.has('--fix') ? 'change:ソースコードを直す' : 'read') },
    format: { sum: 'Python のコードの形を整える', args: '場所:path*', given: ['{*} の Python のコードの形を整える（ファイルを書き換える）'], opts: '* --check | 直さずに、直す所があるかだけを調べる\n* --diff | 直さずに、違いを表示する\n--line-length =文字数:num | 1 行は {v} 文字までにする', does: (/** @type {any} */ x) => (x.has('--check', '--diff') ? 'read' : 'change:ソースコードを書き換える') },
    'rule config linter version': { sum: '決まりや設定の説明を表示する', args: '名前?', does: 'read' },
    clean: { sum: '調べた結果の記録を消す', args: '', does: 'change' },
  } });
  add('gofmt', { cat: 'dev', noman: true, sum: 'Go のソースコードの形を整えて表示する', args: '場所:path*', given: ['{*} の Go のコードの形を整えて表示する'], say: (x) => { const f = x.args.length ? `${x.join(x.args)} の ` : ''; return x.has('-w') ? `${f}Go のコードの形を整えて、ファイルを書き換える` : x.has('-l') ? `${f}Go のコードのうち、形を直す所のあるファイルの名前を表示する` : x.has('-d') ? `${f}Go のコードの、形を直す所の違いを表示する` : null; }, opts: '* -w | 結果を、元のファイルに書き込む\n* -l | 直す所のあるファイルの名前だけを表示する\n* -d | 違いを表示する\n* -s | 簡単な書き方に直せる所も直す\n-r =決まり | 決まり {v} で書き換える\n-e | 誤りをすべて表示する', does: (x) => (x.has('-w') ? 'change:ソースコードを書き換える' : 'read') });
  const WEB = (/** @type {string} */ port) => `* -p --port =番号:num | {v} 番のポートで待つ${port}`;
  add('vite', { cat: 'dev', noman: true, sum: 'ウェブの画面を、直すたびにすぐ見られる形で動かす', args: '操作? 場所:path?', say: (x) => ({ build: '公開できる形に作る（dist に置く）', preview: '公開できる形に作ったものを、手元で動かして見る', dev: 'ウェブの画面を、直すたびにすぐ見られる形で動かす', serve: 'ウェブの画面を、直すたびにすぐ見られる形で動かす', optimize: '使うパッケージを、先にまとめておく' })[x.rawArg(0) || ''] || null, opts: `${WEB('')}\n* --host [=相手] | ほかのマシンからも見られるようにする\n--open | 始めたら、ブラウザで開く\n-c --config =ファイル:path | 設定を {v} から読む\n-m --mode =名前 | {v} の設定で行う\n--outDir =場所:path | できたものを {v} に置く\n-w --watch | ファイルが変わるたびに作り直す`, does: (x) => (/^(?:build|optimize)$/.test(raws(x)[0] || '') ? 'change:作ったものをファイルに書き込む' : 'maybe:設定やプログラムの内容による') });
  add('next', { cat: 'dev', noman: true, sum: 'Next.js のアプリを、作ったり、動かしたりする', args: '操作? 場所:path?', say: (x) => ({ dev: 'Next.js のアプリを、直すたびにすぐ見られる形で動かす', build: 'Next.js のアプリを、公開できる形に作る', start: '公開できる形に作った Next.js のアプリを動かす', lint: 'Next.js のアプリのコードに、誤りがないかを調べる', info: '使っている版などの情報を表示する' })[x.rawArg(0) || 'dev'] || null, opts: `${WEB('')}\n* -H --hostname =相手 | {v} で待つ\n--turbo --turbopack | 新しい速い道具で作る\n--fix | 直せるものは直す`, does: (x) => (raws(x)[0] === 'info' ? 'read' : raws(x)[0] === 'build' ? 'change:作ったものをファイルに書き込む' : 'maybe:アプリの内容による') });
  add('flutter', { cat: 'dev', noman: true, sum: 'Flutter で、スマートフォンなどのアプリを作ったり、動かしたりする', args: '操作 値*', say: (x) => ({ create: `新しいアプリのプロジェクト${x.args.length > 1 ? ` ${x.arg(1)} ` : ''}を作る`, run: `アプリを${x.has('-d') ? ` ${x.val('-d')} で` : ''}動かす`, build: `${{ apk: 'Android 用のファイル（apk）', appbundle: 'Android のストア用のファイル', ios: 'iPhone 用のアプリ', web: 'ウェブ用のファイル', linux: 'Linux 用のアプリ' }[raws(x)[1]] || 'アプリ'}を作る`, test: 'アプリのテストを動かす', pub: { get: '使うパッケージを取ってくる', upgrade: '使うパッケージを新しくする', add: `使うパッケージに ${x.join(x.args.slice(2))} を加える`, outdated: '新しくできるパッケージの一覧を表示する' }[raws(x)[1]], doctor: 'アプリを作る準備が整っているかを調べる', clean: '作ったものを消す', analyze: 'コードに誤りがないかを調べる', devices: 'つながっている機器の一覧を表示する', upgrade: 'Flutter を新しくする' })[x.rawArg(0) || ''] || null, opts: '* -d --device-id =機器 | 機器 {v} を使う\n* --release | 公開するときの形にする\n--debug | 直しやすい形にする\n--profile | 速さを調べる形にする\n-v --verbose | 途中でしていることも表示する', does: (x) => (/^(?:doctor|devices|analyze|emulators|--version|help|)$/.test(raws(x)[0] || '') || raws(x)[1] === 'outdated' ? 'read' : /^(?:run|test)$/.test(raws(x)[0]) ? 'maybe:アプリの内容による' : 'change:プロジェクトや Flutter を変える') });
  add('hugo', { cat: 'dev', noman: true, sum: 'Markdown の文章などから、ウェブサイトを作る（public に置く）', args: '操作? 値*', say: (x) => ({ server: 'ウェブサイトを、直すたびにすぐ見られる形で動かす', serve: 'ウェブサイトを、直すたびにすぐ見られる形で動かす', version: '版を表示する', new: x.args.length > 1 ? raws(x)[1] === 'site' ? `新しいサイト ${x.arg(2)} を作る` : `新しいページ ${x.arg(x.args.length - 1)} を作る` : '新しいものを作る' })[x.rawArg(0) || ''] || null, opts: '* -D --buildDrafts | 下書きも含める\n* -d --destination =場所:path | できたものを {v} に置く\n* --minify | 小さくまとめる\n-s --source =場所:path | {v} のサイトを使う\n-p --port =番号:num | {v} 番のポートで待つ\n--bind =アドレス | {v} で待つ\n-t --theme =名前 | 見た目に {v} を使う\n-b --baseURL =URL:url | サイトの場所は {v} とする', does: (x) => (/^(?:version|env|list|config)$/.test(raws(x)[0] || '') ? 'read' : 'change:作ったものをファイルに書き込む') });
  add('mkdocs', { cat: 'dev', noman: true, sum: 'Markdown の文章から、説明書のサイトを作る', args: '操作 値*', say: (x) => ({ serve: '説明書のサイトを、直すたびにすぐ見られる形で動かす', build: '説明書のサイトを作る（site に置く）', new: `新しい説明書 ${x.arg(1)} のひな形を作る`, 'gh-deploy': '説明書のサイトを作って、GitHub Pages に公開する' })[x.rawArg(0) || ''] || null, opts: '* -a --dev-addr =アドレス | {v} で待つ\n* -d --site-dir =場所:path | できたものを {v} に置く\n-f --config-file =ファイル:path | 設定を {v} から読む\n-s --strict | 小さな問題も、失敗とする\n-c --clean | 先に、前に作ったものを消す\n--force | 相手にある履歴を上書きする', does: (x) => (raws(x)[0] === 'serve' ? 'read' : raws(x).length ? 'change:作ったものを書き込むか、公開する' : 'read') });
  add('grpcurl', { cat: 'net', noman: true, longNames: true, sum: 'gRPC のサービスを、呼んだり調べたりする（curl の gRPC 版）', args: '相手:host 操作や呼ぶもの 値*', say: (x) => (raws(x)[1] === 'list' ? `${x.arg(0)} にある${x.args.length > 2 ? `、${x.arg(2)} の中の` : ''}サービスの一覧を表示する` : raws(x)[1] === 'describe' ? `${x.arg(0)} のサービス${x.args.length > 2 ? ` ${x.arg(2)}` : ''} の説明を表示する` : x.args.length > 1 ? `${x.arg(0)} の ${x.arg(1)} を呼ぶ${x.has('-d') ? `（渡す値は ${x.val('-d')}）` : ''}` : null), opts: '* -d =値 | 値 {v} を渡す\n* -plaintext | 暗号化せずにつなぐ\n* -insecure | 相手の証明書を確かめない\n* -H =ヘッダー | ヘッダー {v} を付ける\n-proto =ファイル:path | 決まりを {v} から読む\n-import-path =場所:path | 決まりのファイルを {v} から探す\n-v | 途中でしていることも表示する\n-cacert =ファイル:path | 相手の証明書を確かめるのに {v} を使う', does: (x) => (/^(?:list|describe)$/.test(raws(x)[1] || 'list') ? 'read' : 'maybe:呼んだ相手がすることによる') });
  const PERF = `* -p --pid =番号 | プロセス {v} を調べる\n* -a --all-cpus | マシン全体を調べる\n* -e --event =出来事 | {v} を数える\n-o --output =ファイル:path | 結果を {v} に書き込む\n-C --cpu =番号 | {v} 番の CPU だけを調べる\n-t --tid =番号 | スレッド {v} を調べる`;
  const PERF_IN = '* -i --input =ファイル:path | 記録を {v} から読む\n* --stdio | 画面を切り替えずに、文字で表示する';
  add('perf', { cat: 'process', noman: true, sum: 'プログラムやカーネルの、時間のかかっている所を調べる', args: '', opts: VERSION, does: 'read', subs: {
    stat: { style: 'posix', nest: 0, sum: 'CPU の使われ方などの数を表示する', args: '実行するコマンド:cmd', opts: `${PERF}\n* -r --repeat =回数:num | {v} 回動かして、平均を出す\n-d --detailed | 詳しい数も表示する` },
    record: { style: 'posix', nest: 0, sum: 'どこに時間がかかったかを記録する', args: '実行するコマンド:cmd', opts: `${PERF}\n* -g | どこから呼ばれたかも記録する\n* -F --freq =回数 | 1 秒に {v} 回の細かさで記録する\n--call-graph =方法 | どこから呼ばれたかを、{v} の方法で調べる` },
    trace: { style: 'posix', nest: 0, sum: 'カーネルへの頼みごとを表示する', args: '実行するコマンド:cmd', opts: `${PERF}\n-s --summary | まとめだけを表示する` },
    top: { sum: '時間のかかっている所を、表示し続ける', args: '', opts: `${PERF}\n-g | どこから呼ばれたかも表示する`, does: 'read' },
    report: { sum: '記録から、時間のかかった所を多い順に表示する', args: '', opts: `${PERF_IN}\n-g | どこから呼ばれたかも表示する\n--sort =項目 | {v} ごとにまとめる`, does: 'read' },
    script: { sum: '記録の中身を、1 つずつ表示する', args: '', opts: PERF_IN, does: 'read' },
    annotate: { sum: '記録から、時間のかかった所を命令ごとに表示する', args: '関数?', opts: PERF_IN, does: 'read' },
    list: { sum: '調べられるものの一覧を表示する', args: '種類?', does: 'read' },
  } });
  add('meson', { cat: 'dev', noman: true, sum: 'meson.build に書いた手順で、プログラムを作る準備をしたり、作ったりする', args: '操作 値*', say: (x) => ({ setup: `${x.args.length > 1 ? `${x.arg(1)} に、` : ''}プログラムを作る準備をする`, compile: 'プログラムを作る', test: 'テストを動かす', install: '作ったプログラムを、使う場所に入れる', configure: x.has('-D') ? '作り方の設定を変える' : '作り方の設定を表示する', introspect: 'プロジェクトの情報を表示する', dist: '配るためのファイルを作る', wrap: '使うライブラリーの取り込みを扱う' })[x.rawArg(0) || ''] || null, opts: '* -C =場所:path | {v} に移ってから始める\n* -D =設定 | 設定 {v} を付ける\n* --buildtype =種類 | {v} の形で作る\n--prefix =場所:path | 入れる場所は {v} にする\n--reconfigure | 準備をやり直す\n--wipe | 前の準備を消してから、やり直す\n-j =数:num | 同時に {v} 個まで動かす', does: (x) => (/^(?:introspect|help|)$/.test(raws(x)[0] || '') || raws(x)[0] === 'configure' && !x.has('-D') ? 'read' : raws(x)[0] === 'test' ? 'maybe:テストの内容による' : 'change:作ったものをファイルに書き込む') });
})(typeof window !== 'undefined' ? window : globalThis);
