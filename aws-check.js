/*
 * AWS CLI の、間違えやすい所と、気を付けることの注意。PowerShell 版と同じファイル。
 * 操作の名前の一覧（commands/aws.js）があれば、書き間違いも知らせる
 */
(function (root) {
  'use strict';

  // aws ssm send-command の --parameters にある、動かすコマンドの一覧。ファイルに書いてあるときや、読めない形なら null
  // commands=ls、commands=["ls","df"]、{"commands":["ls"]} の形がある
  /** @param {string | undefined | null} text @returns {string[] | null} */
  function commandsOf(text) {
    const s = (text || '').trim();
    if (!s || /^(?:fileb?|https?):\/\//.test(s)) return null;
    if (s[0] === '{') {
      // PowerShell 7.2 までの書き方の \" も読む
      for (const x of [s, s.replace(/\\"/g, '"')]) try { const l = JSON.parse(x).commands; if (l) return [l].flat().map(String); } catch (_) { /* 次の読み方を試す */ }
      return null;
    }
    const m = /(?:^|,)\s*commands=([\s\S]*)$/.exec(s);
    if (!m) return null;
    const body = m[1].replace(/,\s*(?:workingDirectory|executionTimeout)=[\s\S]*$/, '').trim().replace(/^\[([\s\S]*)\]$/, '$1');
    const list = (body.match(/(?:"(?:\\.|[^"\\])*"|'[^']*'|[^,"'])+/g) || []).map((x) => x.trim().replace(/^(["'])([\s\S]*)\1$/, '$2').replace(/\\"/g, '"')).filter(Boolean);
    return list.length ? list : null;
  }
  // 送った先で、シェルのコマンドとして動かすドキュメントか
  const isShell = (/** @type {string | undefined | null} */ doc) => /^(?:arn:[^/]*:document\/)?AWS-RunShellScript$/.test(doc || '');

  // 結果に、秘密の値が入る操作。2 つ目は、付けたときだけ入るオプション
  const KEY = 'しばらくの間使えるキー', TOKEN = 'ログインに使うトークン', SAVED = '保存した値（パスワードなど）';
  /** @type {Record<string, [string, string?]>} */
  const SECRET = {
    'secretsmanager get-secret-value': [SAVED],
    'secretsmanager batch-get-secret-value': [SAVED],
    'secretsmanager get-random-password': ['作ったパスワード'],
    'ssm get-parameter': ['暗号化して保存した値', '--with-decryption'],
    'ssm get-parameters': ['暗号化して保存した値', '--with-decryption'],
    'ssm get-parameters-by-path': ['暗号化して保存した値', '--with-decryption'],
    'iam create-access-key': ['新しく作った秘密のアクセスキー（見られるのは、このときだけ）'],
    'iam create-service-specific-credential': ['新しく作ったパスワード'],
    'iam reset-service-specific-credential': ['新しく作ったパスワード'],
    'configure export-credentials': ['今使っている秘密のアクセスキー'],
    'sts assume-role': [KEY],
    'sts assume-role-with-saml': [KEY],
    'sts assume-role-with-web-identity': [KEY],
    'sts get-session-token': [KEY],
    'sts get-federation-token': [KEY],
    'sso get-role-credentials': [KEY],
    'cognito-identity get-credentials-for-identity': [KEY],
    'ec2 create-key-pair': ['秘密鍵（受け取れるのは、このときだけ）'],
    'ec2 get-password-data': ['Windows の管理者のパスワード', '--priv-launch-key'],
    'lightsail create-key-pair': ['秘密鍵（受け取れるのは、このときだけ）'],
    'lightsail download-default-key-pair': ['秘密鍵'],
    'lightsail get-instance-access-details': ['しばらくの間使える SSH の鍵かパスワード'],
    'acm export-certificate': ['証明書の秘密鍵'],
    'kms decrypt': ['暗号を解いた中身（base64 の形）'],
    'kms generate-data-key': ['暗号化していないキー'],
    'kms generate-data-key-pair': ['暗号化していないキー'],
    'ecr get-login-password': ['ログインのパスワード'],
    'ecr get-authorization-token': [TOKEN],
    'codeartifact get-authorization-token': [TOKEN],
    'eks get-token': [TOKEN],
    'rds generate-db-auth-token': ['データベースにログインするためのトークン'],
    'redshift get-cluster-credentials': ['データベースのパスワード'],
    'redshift get-cluster-credentials-with-iam': ['データベースのパスワード'],
  };

  // ---------- 操作が、何かを変えるか ----------
  // 操作の名前は、することを表す言葉で始まる。botocore 1.45 にある 2 万あまりの操作の、はじめの言葉をすべて分けたもの
  const words = (/** @type {string} */ t) => new Set(t.split(' '));
  // 調べるか、渡したものを計算して返すだけのもの
  const LOOKS = words('list describe get head search lookup filter query scan count check validate verify detect calculate compare predict recognize infer analyze classify contains decrypt encrypt re sign decode decapsulate encapsulate derive simulate preview estimate discover resolve select is translate autocomplete geocode snap traverse introspect forecast rerank rescore synthesize suggest view sample evaluate assume retrieve agentic render carrier domain tail show');
  // 中身や、頼む相手によって、変わることも、変わらないこともあるもの
  const DEPENDS = words('test invoke generate receive poll chat converse initiate respond prepare process probe exchange refresh reverse optimize transcribe global wizard ssh socks');
  const CHANGES = words('delete create update put start tag untag associate disassociate stop modify cancel add enable disable remove register send set deregister accept import restore reject reset export attach revoke detach copy execute terminate publish reboot resume complete submit purchase authorize activate deactivate upload failover apply post confirm replace request rotate retry merge allocate notify pause upgrade configure change release disconnect rollback move run switchover provision deprecate archive assign transfer abort promote resend invite subscribe deprovision restart dissociate renew connect report approve suspend initialize define acknowledge unsubscribe decrease increase decline close issue flush record redact continue claim replicate unassign unarchive join extend undeprecate clone expire ingest split logout populate signal build index override unlink monitor schedule reload reorder unshare transact advertise lock unlock withdraw rebuild deauthorize resync distribute clear open redrive deploy commit grant checkout download manage rename write sync opt quarantine unquarantine reimport unregister drain enter exit launch end capture save synchronize redeem provide regenerate channel disallow dispose invalidate skip forget forgot bulk deliver dismiss install share bundle unmonitor rebalance compose swap allow deny reserve acquire undeploy insert retire checkpoint peer setup unpeer vote take meter finalize mark shrink insight leave amend recall phone discard backtrack begin resize convert group ungroup push return purge label unlabel evict shutdown migrate package');
  // はじめの言葉だけでは決まらない操作
  /** @type {[RegExp, 'r' | 'c' | 'm'][]} */
  const APART = [
    [/^verify-(?:email|domain|destination|phone|otp|software|user)/, 'c'], [/^resolve-case$/, 'c'], [/^(?:sign-up|re-(?!encrypt).*)$/, 'c'],
    [/^generate-(?:data-key.*|mac|random|db-auth-token|presigned.*)$/, 'r'], [/^generate-(?:credential-report|.*-access-report|service-last-accessed-details)$/, 'c'],
    [/^(?:batch-)?execute-(?:sql|statement|transaction|query|provisioned-sql|.*-query)$/, 'm'], [/^transact-get-/, 'r'], [/^reverse-geocode$/, 'r'], [/^download-db-log-file-portion$/, 'r'], [/^get-object$/, 'c'], [/^export-credentials$/, 'r'],
  ];
  /** 操作の名前から、調べるだけ（r）、変わる（c）、渡す中身による（m）を決める。知らない言葉なら '' @param {string} op @returns {'r' | 'c' | 'm' | ''} */
  function verb(op) {
    const own = APART.find(([re]) => re.test(op));
    if (own) return own[1];
    // batch-get-item や admin-delete-user は、2 つ目の言葉で決まる
    const [first, second = ''] = op.split('-');
    const w = /^(?:batch|admin)$/.test(first) && second ? second : first;
    return LOOKS.has(w) ? 'r' : CHANGES.has(w) ? 'c' : DEPENDS.has(w) ? 'm' : '';
  }

  // 動かす前に知っておいたほうがよい操作。3 つ目の関数があれば、それが true のときだけ出す。words は、書いた語をつないだもの
  /** @type {[RegExp, string, string, ((words: string) => boolean)?][]} */
  const HEED = [
    [/^\S+ purchase-/, 'caution', 'お金がかかる購入で、取り消せないことがあります。買うものと数を、先に確かめてください'],
    [/^cloudformation execute-change-set$/, 'caution', '変更セットに書いてあるとおりに変わり、作り直しや、中のデータの消える変更が入っていることもあります。先に describe-change-set で確かめてください'],
    [/^dynamodb (?:transact-write-items|batch-write-item)$/, 'caution', '1 回で、いくつもの項目を書き換えたり、消したりします。書いた内容が合っているかを、先に確かめてください'],
    [/^route53 change-resource-record-sets$/, 'caution', 'DNS の設定が変わります。間違えると、サイトやメールにつながらなくなることがあります'],
    [/^kms schedule-key-deletion$/, 'danger', 'キーが消えると、そのキーで暗号化したデータは、二度と元に戻せません。決めた日数がたつまでは、cancel-key-deletion で取り消せます'],
    [/^kms disable-key$/, 'caution', '有効に戻すまで、そのキーで暗号化したデータを読めず、使っているサービスが止まることがあります'],
    [/^organizations close-account$/, 'danger', 'アカウントが閉じて、中のものがすべて使えなくなります。90 日を過ぎると、元に戻せません'],
    [/^organizations leave-organization$/, 'caution', '組織から外れて、支払いがこのアカウントに移り、組織でかけていた制限も効かなくなります'],
    [/^rds backtrack-db-cluster$/, 'caution', 'データベース全体が、決めた時刻の中身に戻り、そのあとの変更は消えます'],
    [/^sqs purge-queue$/, 'danger', 'キューの中のメッセージがすべて消えます。元に戻せません'],
    [/^(?!ec2 terminate-instances$)\S+ terminate-/, 'caution', '終わらせたものは、元に戻せないことがあります。対象が合っているかを、先に確かめてください'],
    [/^ec2 authorize-security-group-ingress$/, 'caution', 'インターネットの誰からでも、このポートにつなげるようになります。つなぐ相手が決まっているなら、その IP アドレスだけにしてください', (t) => /(?:^|[^\d.])0\.0\.0\.0\/0|::\/0/.test(t) && !/(?:--port[ =]|(?:From|To)Port"?[=:]\s*)(?:80|443)(?!\d)/.test(t)],
    [/^iam (?:attach-(?:user|role|group)-policy|put-(?:user|role|group)-policy)$/, 'caution', '管理者の権限を渡します。AWS のすべてを変えられるようになるので、相手が合っているかを確かめてください', (t) => /\/AdministratorAccess\b|"Action"\s*:\s*\[?\s*"\*"/.test(t)],
    [/^s3api put-bucket-(?:policy|acl)$/, 'caution', 'バケットを使える相手が変わり、今の設定は置き換わります。相手を全員（*）にすると、インターネットの誰からでも使えることがあります'],
    [/^(?:cloudtrail stop-logging|configservice stop-configuration-recorder)$/, 'caution', 'このあとの操作や変更の記録が残らず、何があったかを、あとから調べられません'],
  ];

  // --generate-cli-skeleton のない操作。付けると、エラーになる（AWS CLI 1.46 の、操作ごとの引数の表から）
  // 自分で作った仕組みで動く操作と
  const CUSTOM = /^(?:(?:s3|configure|history) .*|sso log(?:in|out)|cloudformation (?:package|deploy)|cloudfront sign|cloudtrail (?:(?:create|update)-subscription|validate-logs)|codeartifact login|codecommit credential-helper|configservice (?:subscribe|get-status)|datapipeline (?:list-runs|create-default-roles)|deploy (?:push|register|deregister|install|uninstall)|dlm create-default-role|ecr(?:-public)? get-login(?:-password)?|ecs deploy|eks (?:update-kubeconfig|get-token)|emr (?:add-instance-groups|describe-cluster|terminate-clusters|modify-cluster-attributes|install-applications|create-cluster|add-steps|restore-from-hbase-backup|create-hbase-backup|schedule-hbase-backup|disable-hbase-backups|create-default-roles|ssh|socks|get|put)|emr-containers update-role-trust-policy|gamelift (?:upload-build|get-game-session-log)|logs (?:tail|start-live-tail)|rds generate-db-auth-token|servicecatalog generate)$/;
  // 結果をファイルに書く操作
  const TO_FILE = /^(?:apigateway get-(?:export|sdk)|apigatewayv2 export-api|appconfig (?:create-hosted-configuration-version|get-(?:hosted-)?configuration(?:-version)?)|appconfigdata get-latest-configuration|appsync get-introspection-schema|bedrock-agentcore invoke-agent-runtime|bedrock-runtime invoke-model|cloudfront get-(?:connection-)?function|codeartifact get-package-version-asset|codeguruprofiler get-profile|datazone get-lineage-event|ebs get-snapshot-block|geo-maps get-(?:glyphs|sprites|static-map|style-descriptor|tile)|glacier get-job-output|iam create-virtual-mfa-device|iot-data (?:delete|get|update)-thing-shadow|iotwireless get-(?:position-estimate|resource-position)|kinesis-video-archived-media get-(?:clip|media-for-fragment-list)|kinesis-video-media get-media|lakeformation get-work-unit-results|lambda invoke|lex-runtime (?:post-content|put-session)|lexv2-runtime (?:put-session|recognize-utterance)|location get-map-(?:glyphs|sprites|style-descriptor|tile)|medialive describe-input-device-thumbnail|mediastore-data get-object|medical-imaging get-image-(?:frame|set-metadata)|neptune-graph execute-query|neptunedata execute-(?:gremlin-(?:explain|profile)-query|open-cypher-explain-query)|omics get-re(?:ad-set|ference)|polly synthesize-speech|sagemaker-geospatial get-tile|(?:sagemaker-runtime|runtime\.sagemaker) invoke-endpoint|sagemakerjobruntime sample(?:-with-response-stream)?|schemas get-code-binding-source|tnb get-sol-(?:function|network)-package-(?:content|descriptor)|workmailmessageflow get-raw-message-content|s3api (?:get-object(?:-annotation|-torrent)?|select-object-content))$/;
  // 値を取らないオプション。=true などを付けると、エラーになる
  const FLAGS = /^--(?:debug|no-verify-ssl|no-paginate|no-sign-request|no-cli-pager|(?:no-)?cli-auto-prompt|(?:no-)?dry-run)$/;
  const S3_FLAGS = /^--(?:dryrun|quiet|recursive|delete|force|only-show-errors|no-progress|(?:no-)?follow-symlinks|no-guess-mime-type|exact-timestamps|size-only|ignore-glacier-warnings|force-glacier-transfer|validate-same-s3-paths|human-readable|summarize)$/;
  // --dry-run のある操作。ec2 は、ほとんどにあるので、ないものを並べる（botocore のデータと、AWS CLI 1.46 で確かめた）
  const DRY = /^(?:appstream create-(?:imported|updated)-image|bcm-dashboards execute-scheduled-report|cloud9 create-environment-ec2|clouddirectory upgrade-(?:applied|published)-schema|codeartifact login|eks update-kubeconfig|elementalinference (?:dis)?associate-feed|emr get-on-cluster-app-ui-presigned-url|emr-containers update-role-trust-policy|es (?:cancel-domain-config-change|update-elasticsearch-domain-config)|imagebuilder create-(?:component|workflow)|kms (?:(?:create|retire|revoke)-grant|decrypt|encrypt|re-encrypt|derive-shared-secret|generate-(?:data-key(?:-pair)?(?:-without-plaintext)?|mac)|sign|verify(?:-mac)?)|lambda update-function-code|launch-wizard (?:create|update)-deployment|license-manager extend-license-consumption|medialive (?:(?:create|update)-channel|start-monitor-deployment)|meteringmarketplace meter-usage|mgh (?:(?:dis)?associate-(?:created-artifact|discovered-resource|source-resource)|(?:create|delete)-progress-update-stream|import-migration-task|notify-(?:application|migration-task)-state|put-resource-attributes)|migrationhub-config create-home-region-control|network-firewall (?:create|update)-(?:firewall-policy|rule-group)|opensearch (?:cancel-domain-config-change|update-domain-config)|outposts start-capacity-task|pinpoint-sms-voice-v2 send-(?:media|notify-text|notify-voice|rcs|text|voice)-message|redshift (?:create-snapshot-schedule|modify-lakehouse-configuration)|redshift-serverless update-lakehouse-configuration|ssm delete-inventory|tnb instantiate-sol-network-instance|wickr register-opentdf-config)$/;
  const NO_DRY = /^ec2 (?:allocate-hosts|assign-(?:ipv6|private-ip)-addresses|unassign-(?:ipv6|private-ip)-addresses|(?:dis)?associate-(?:iam-instance-profile|subnet-cidr-block|vpc-cidr-block)|cancel-(?:export-task|reserved-instances-listing)|create-(?:instance-export-task|reserved-instances-listing|vpn-connection-route)|delete-vpn-connection-route|describe-(?:export-tasks|host-reservation-offerings|host-reservations|hosts|iam-instance-profile-associations|id-format|identity-id-format|mac-hosts|network-interface-permissions|public-ipv4-pools|reserved-instances-(?:listings|modifications)|vpc-classic-link-dns-support)|(?:dis|en)able-vpc-classic-link-dns-support|get-host-reservation-purchase-preview|modify-(?:hosts|id-format|identity-id-format|instance-placement|reserved-instances|spot-fleet-request|subnet-attribute|vpc-attribute)|purchase-host-reservation|release-hosts|replace-iam-instance-profile-association)$/;

  // 次の語が、--exclude と --include の値になっているもの。-- で始まっていても、値として受け取る（動かして確かめた）
  /** @param {string} service @param {string[]} words @returns {number[]} その語の番号 */
  function eatenIn(service, words) {
    /** @type {number[]} */
    const out = [];
    if (service === 's3') words.forEach((w, k) => { if (/^--(?:exclude|include)$/.test(w) && !out.includes(k) && /^--[a-z]/.test(words[k + 1] || '')) out.push(k + 1); });
    return out;
  }

  /**
   * 書いたことを、本当にするか。注意も、説明の文も、変更ありかどうかも、ここに聞いて決める。
   *   help      使い方を出すだけ（aws s3 rm help）
   *   skeleton  引数のひな形を出すだけ（--generate-cli-skeleton）
   *   dryrun    何が起きるかを出すだけ（s3 の --dryrun、eks update-kubeconfig の --dry-run など）
   *   dry       できる権限があるかを確かめるだけ（--dry-run）
   *   refused   ないオプションなので、エラーになって何もしない。why は、その理由
   * words は aws の後ろの語、args は、そのうちオプションではないもの。短く書いたオプションも読む
   * @param {{ service: string, op: string, words: string[], args: string[] }} x @returns {{ kind: '' | 'help' | 'skeleton' | 'dryrun' | 'dry' | 'refused', word?: string, why?: string }}
   */
  function stanceOf({ service, op, words, args }) {
    const { C } = root.ShellScan;
    if (args.includes('help')) return { kind: 'help' };
    if (!service || !op) return { kind: '' };
    const key = `${service} ${op}`, s3 = service === 's3';
    const eaten = eatenIn(service, words);
    /** @type {string} */
    let dry = '', skeleton = '';
    for (const [k, w] of words.entries()) {
      const m = /^(--[a-z][a-z0-9-]*)(?:=([\s\S]*))?$/.exec(w);
      if (!m || eaten.includes(k)) continue;
      const name = m[1];
      const none = (/** @type {string} */ why) => /** @type {{ kind: 'refused', word: string, why: string }} */ ({ kind: 'refused', word: w, why });
      // 短く書いたものは、ほかのオプションと区別がつく長さから。s3 の --g は --grants かもしれない
      if ('--generate-cli-skeleton'.startsWith(name) && (name.length > 3 || !/^s3 (?:cp|mv|sync)$/.test(key))) {
        if (CUSTOM.test(key) || TO_FILE.test(key)) return none(`${C(key)} に ${C(name)} はない`);
        const next = m[2] !== undefined ? m[2] : words[k + 1] === undefined || /^--/.test(words[k + 1]) ? 'input' : words[k + 1];
        if (!/^(?:input|output|yaml-input)$/.test(next) && !/[$`\uE000]/.test(next)) return none(next ? `${C('--generate-cli-skeleton')} に ${C(next)} という値はない` : `${C('--generate-cli-skeleton')} の値が空な`);
        skeleton = w;
        continue;
      }
      if (m[2] !== undefined && (FLAGS.test(name) || s3 && S3_FLAGS.test(name))) return none(`${C(name)} は値を取らないのに、${C(`=${m[2]}`)} が付いている`);
      // --d は --debug のことなので、--dr から
      const no = name.length > 6 && '--no-dry-run'.startsWith(name);
      if (!no && (name.length < 4 || !'--dryrun'.startsWith(name) && !'--dry-run'.startsWith(name))) continue;
      const own = s3 ? /^s3 (?:cp|mv|rm|sync)$/.test(key) ? '--dryrun' : '' : (service === 'ec2' ? !NO_DRY.test(key) : DRY.test(key)) ? '--dry-run' : '';
      if (no) { if (!s3 && own) dry = ''; continue; }
      if (!own.startsWith(name)) return none(`${C(key)} に ${C(name)} はない${own ? `（${C(own)} と書く）` : ''}`);
      dry = w;
    }
    // s3 の操作は AWS CLI の中で作られているので、書けるオプションが決まっている。ほかの操作は、新しい版で増えたものかもしれないので、check で知らせるだけにする
    const all = s3 ? optionsOf(key) : '';
    const odd = all && words.find((w, k) => { const m = /^(--[a-z][a-z0-9-]*)(?:=|$)/.exec(w); return m && !eaten.includes(k) && !all.some((/** @type {string} */ o) => o.startsWith(m[1])); });
    if (odd) return { kind: 'refused', word: odd, why: key === 's3 sync' && /^--recursive\b/.test(odd) ? `${C('sync')} に ${C('--recursive')} はない（付けなくても、中のディレクトリまで含む）` : `${C(key)} に ${C(odd.split('=')[0])} というオプションはない` };
    if (skeleton) return { kind: 'skeleton', word: skeleton };
    // s3 のほか、eks update-kubeconfig なども、確かめるのは権限ではなく、何が起きるか
    return dry ? { kind: CUSTOM.test(key) ? 'dryrun' : 'dry', word: dry } : { kind: '' };
  }

  // その操作に書けるオプションの名前。一覧（commands/aws-options.js）のない操作では空
  const optionsOf = (/** @type {string} */ key) => { const own = root.AwsOptions ? root.AwsOptions(key, true) : ''; return own && `${own}${root.AwsCommon}`.split(/[\s=*?]+/).filter(Boolean); };

  // サービスと操作の名前。辞書にないものも読む
  /** @param {any} info @returns {{ service: string, op: string, word: any, known: boolean }} */
  function nameOf(info) {
    const path = info.path.map((/** @type {any} */ p) => p.name);
    const un = info.unknownSub;
    if (path.length) return { service: path[0], op: path[1] || (un ? un.value : ''), word: un, known: path.length > 1 };
    const next = info.items.slice(info.items.findIndex((/** @type {any} */ i) => i.type === 'unknownsub') + 1).find((/** @type {any} */ i) => i.type === 'arg');
    return { service: un ? un.value : '', op: next ? next.word.value : '', word: next && next.word, known: false };
  }

  /**
   * shown は、結果が画面に出るか。run は、中で動くコマンドを調べる関数（分からなければ null を渡す）
   * @param {any} c @param {{ add: (level: string, node: any, message: string) => void, C: (s: string) => string, shown: () => boolean, run: (node: any, code: string | null) => void }} x
   */
  function check(c, { add, C, shown, run }) {
    const { info, node } = c;
    const { service, op, word, known } = nameOf(info);
    const un = info.path.length ? null : info.unknownSub;
    if (un && !un.dynamic && root.AwsServices && /^[a-z][\w-]*$/.test(un.value) && un.value !== 'help' && !root.AwsServices.has(un.value)) { add('pitfall', un, `${C(un.value)} という名前のサービスは、AWS CLI 2.44 にはありません。書き間違いなら、エラーになります`); return; }
    if (!op || op === 'help') return;
    const ops = root.AwsOps && root.AwsOps.get(service);
    if (!known && ops && word && !word.dynamic && !ops.has(op)) add('pitfall', word, `${C(service)} に ${C(op)} という操作は、AWS CLI 2.44 にはありません。書き間違いなら、エラーになります`);
    const key = `${service} ${op}`;
    const S3 = /^s3 (?:cp|mv|sync)$/.test(key);

    const { kind } = stance(info);
    if (kind === 'help' || kind === 'refused') return;
    const eaten = new Set(eatenIn(service, node.words.map((/** @type {any} */ w) => w.value)).map((k) => node.words[k]));
    for (const next of eaten) {
      const w = node.words[node.words.indexOf(next) - 1];
      add('pitfall', w, `${C(w.value)} の値がないので、次の ${C(next.value)} が値になります。${C(next.value)} は効きません${next.value === '--dryrun' ? '。確かめるだけのつもりでも、本当に実行されます' : ''}`);
    }
    // オプションの書き間違い。区別のつく所まで短く書けるので、名前の始まりなら知らせない。新しい版で増えたものかもしれないので、危険の注意は消さない
    const all = optionsOf(key);
    if (all) for (const w of node.words) {
      const m = /^(--[a-z][a-z0-9-]*)(?:=|$)/.exec(w.value);
      if (!m || w.dynamic || eaten.has(w) || all.some((/** @type {string} */ o) => o.startsWith(m[1]))) continue;
      add('pitfall', w, key === 's3 sync' && m[1] === '--recursive' ? `${C('sync')} に ${C('--recursive')} はない（付けなくても、中のディレクトリまで含む）ので、エラーになり、何もしません` : `${C(key)} に ${C(m[1])} というオプションは、AWS CLI 2.44 にはありません。書き間違いなら、エラーになり、何もしません`);
    }
    // 辞書にない操作では、オプションも引数として読むので、書いた語も見る。--dry のように、短く書いたものも同じ
    const has = (/** @type {string} */ name) => info.opts.some((/** @type {any} */ o) => o.key === name) || node.words.some((/** @type {any} */ w) => !eaten.has(w) && (w.value === name || w.value.length > 4 && /^--[a-z]/.test(w.value) && name.startsWith(w.value)));
    const opt = (/** @type {string} */ name) => info.opts.find((/** @type {any} */ o) => o.key === name && o.valueWord);
    // そのオプションの後ろに、空白で区切って並べた値
    const listOf = (/** @type {number} */ k) => { const l = []; while (node.words[++k] && !/^--[a-z]/.test(node.words[k].value)) l.push(node.words[k]); return l; };

    // 試すだけのときも、結果の値は返ってこない
    if (!kind && shown()) {
      const got = SECRET[key];
      const what = got && (!got[1] || has(got[1])) ? got[0]
        : key !== 'configure get' ? ''
          : node.words.some((/** @type {any} */ w) => /(?:^|\.)aws_secret_access_key$/.test(w.value)) ? '秘密のアクセスキー'
            : node.words.some((/** @type {any} */ w) => /(?:^|\.)aws_session_token$/.test(w.value)) ? 'つなぐときに使うトークン' : '';
      if (what) add('caution', node, `結果には、${what}が、そのまま読める形で入っています。画面やログに残さないようにしてください`);
    }
    if (key === 's3 presign') { const o = opt('--expires-in'); add('caution', node, `この URL を知っている人は、${o && o.value ? `${C(o.value)} 秒` : '1 時間'}たつまで、誰でもファイルを取れます。渡す相手にだけ送り、ログなどに残さないようにしてください`); }

    if (!kind) {
      const DRY = `先に ${C('--dryrun')} を付けて、何が起きるか確かめてください`;
      if (key === 's3 rm') add(has('--recursive') ? 'danger' : 'caution', node, has('--recursive') ? `中のファイルがすべて消えます。${DRY}` : 'S3 から消したものは、バケットに前の版を残す設定がなければ、元に戻せません');
      if (key === 's3 sync' && has('--delete')) add('caution', node, `元にないファイルは先から消えます。元の場所を間違えると、先のものがすべて消えることもあります。${DRY}`);
      if (key === 's3 mv' && has('--recursive')) add('caution', node, `元のファイルは消えます。${DRY}`);
      if (key === 's3 rb' && has('--force')) add('danger', node, 'バケットの中のファイルもすべて消えます');
      if (S3 && info.opts.some((/** @type {any} */ o) => o.key === '--acl' && /^public-/.test(o.value || ''))) add('danger', node, 'インターネットの誰からでも読めるようになります');
      if (key === 'ec2 stop-instances') add('caution', node, '止めている間は使えません。起動し直すと、公開の IP アドレスが変わることがあり、一時的なディスク（インスタンスストア）の中身は消えます');
      if (key === 'ec2 terminate-instances') add('danger', node, `仮想マシン（インスタンス）は元に戻せません。止めるだけなら ${C('stop-instances')} を使います`);
      for (const [re, level, text, when] of HEED) if (re.test(key) && (!when || when(node.words.map((/** @type {any} */ w) => w.value).join(' ')))) add(level, node, text);
      if (key === 'cloudformation delete-stack') add('danger', node, 'スタックで作ったものが、まとめて消えます。先に、消えるものを確かめてください');
      else if (/^(?:(?:batch|admin)-)?delete-/.test(op)) add('caution', node, '消したものは、元に戻せないことがあります。対象が合っているかを、先に確かめてください');
      const n = opt('--desired-count');
      if (key === 'ecs update-service' && n && n.value === '0') add('caution', node, '動かす数が 0 になるので、サービスが止まります');

      // 向こうのマシンで動くもの
      if (key === 'ecs execute-command') { const o = opt('--command'); if (o) run(o.valueWord, o.value); }
      if (key === 'ssm send-command') {
        const doc = opt('--document-name');
        const o = opt('--parameters');
        if (o && doc && isShell(doc.value)) { const list = commandsOf(o.value); run(o.valueWord, list && list.join('\n')); }
      }
    }
    if (kind !== 'skeleton' && has('--no-verify-ssl')) add('caution', node.words.find((/** @type {any} */ w) => w.value === '--no-verify-ssl') || node, '相手が本物の AWS かを確かめずにつなぐので、偽物でも気づけません');

    // いくつも並べるオプションの値を、, でつないだもの。Key=a,Values=b の形は、1 つの値の中の区切り
    for (const [k, w] of node.words.entries()) {
      if (/^--(?:[a-z-]+-)?(?:ids|names|services|tasks)$/.test(w.value)) for (const v of listOf(k)) if (/[^,],[^,]/.test(v.value) && !/[={[]/.test(v.value)) add('pitfall', v, `${C(',')} でつなぐと、全体が 1 つの値として渡ります。空白で区切って並べてください`);
    }

    // AWS CLI 2 は、--payload の値を base64 として読む
    if (key === 'lambda invoke' && !kind && !node.words.some((/** @type {any} */ w) => /^--cli-binary-format(?:=|$)/.test(w.value))) {
      const p = opt('--payload');
      const v = p ? p.value || '' : '';
      const file = /^file:/.test(v);
      if (p && !/^fileb:\/\//.test(v) && (file || (p.valueWord.dynamic ? !/base64/i.test(v) : v.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(v)))) add('pitfall', p.valueWord, `AWS CLI 2 では、${C('--payload')} の値は${file ? '、ファイルの中身も' : ''} base64 として読まれるので、${file ? 'ファイルの中身が JSON のままだと' : 'JSON をそのまま渡すと'}エラーになります。${C('--cli-binary-format raw-in-base64-out')} を付けるか、${C('fileb://ファイル')} の形で渡してください`);
    }

    // S3 の場所でも、手元の場所でも、* は使えない。シェルが広げるもの（囲んでいない *.txt）は除く
    const only = `${op === 'sync' ? '' : `${C('--recursive')} と、`}${C("--exclude '*' --include '形'")} を付けてください`;
    if (/^s3 (?:ls|cp|mv|rm|sync)$/.test(key)) for (const { word: w } of info.operands) {
      const star = /^s3:\/\/.*?[*?[]/.exec(w.value);
      if (star) add('pitfall', w, `S3 の場所に書いた *、?、[ ] は、名前の一部として読まれ、いろいろな名前に合う印にはなりません。${op === 'ls' ? `${C(star[0].slice(0, -1))} とだけ書くと、それで始まるものが出ます` : `名前で選ぶときは、ディレクトリを書いて、${only}`}`);
      else if (S3 && w === info.operands[0].word && !w.glob && !/^(?:s3:|[$`])/.test(w.value) && /[*?]/.test(w.value.replace(/\$\{[^}]*\}|\$[*?]/g, ''))) add('pitfall', w, `手元の場所に書いた ${C('*')} や ${C('?')} は、AWS CLI では、いろいろな名前に合う印にならず、そういう名前のファイルを探して、エラーになります。ディレクトリを書いて、${only}`);
    }
  }

  // 辞書と照らし合わせたコマンドについて、stanceOf を聞く。aws でなければ、kind は ''
  /** @param {any} info @returns {ReturnType<typeof stanceOf>} */
  function stance(info) {
    if (info.name !== 'aws' || !info.node) return { kind: '' };
    const { service, op } = nameOf(info);
    return stanceOf({ service, op, words: info.node.words.map((/** @type {any} */ w) => w.value), args: info.operands.map((/** @type {any} */ o) => o.word.value) });
  }

  // ないオプションなどでエラーになるときの文。説明がまだない操作でも分かる
  /** @param {any} info */
  const refusal = (info) => { const { kind, why } = stance(info); return kind === 'refused' ? `${why}ので、エラーになり、何もしない` : ''; };

  root.AwsCheck = { check, verb, stance, refusal, stanceOf, commandsOf, isShell };
})(typeof window !== 'undefined' ? window : globalThis);
