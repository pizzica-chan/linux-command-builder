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
      try { const l = JSON.parse(s).commands; return l ? [l].flat().map(String) : null; } catch (_) { return null; }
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
  /** @type {Record<string, [string, string?]>} */
  const SECRET = {
    'iam create-access-key': ['新しく作った秘密のアクセスキー（見られるのは、このときだけ）'],
    'iam create-service-specific-credential': ['新しく作ったパスワード'],
    'configure export-credentials': ['今使っている秘密のアクセスキー'],
    'sso get-role-credentials': ['しばらくの間使えるキー'],
    'cognito-identity get-credentials-for-identity': ['しばらくの間使えるキー'],
    'ec2 create-key-pair': ['秘密鍵（受け取れるのは、このときだけ）'],
    'ec2 get-password-data': ['Windows の管理者のパスワード', '--priv-launch-key'],
    'secretsmanager batch-get-secret-value': ['保存した値（パスワードなど）'],
    'secretsmanager get-random-password': ['作ったパスワード'],
    'kms decrypt': ['暗号を解いた中身（base64 の形）'],
    'kms generate-data-key': ['暗号化していないキー'],
    'ecr get-authorization-token': ['ログインに使うトークン'],
    'codeartifact get-authorization-token': ['ログインに使うトークン'],
    'eks get-token': ['ログインに使うトークン'],
    'rds generate-db-auth-token': ['データベースにログインするためのトークン'],
    'redshift get-cluster-credentials': ['データベースのパスワード'],
  };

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
    if (!op || op === 'help' || info.operands.some((/** @type {any} */ o) => o.word.value === 'help')) return;
    const ops = root.AwsOps && root.AwsOps.get(service);
    if (!known && ops && word && !word.dynamic && !ops.has(op)) add('pitfall', word, `${C(service)} に ${C(op)} という操作は、AWS CLI 2.44 にはありません。書き間違いなら、エラーになります`);
    const key = `${service} ${op}`;
    const has = (/** @type {string} */ name) => node.words.some((/** @type {any} */ w) => w.value === name);
    const opt = (/** @type {string} */ name) => info.opts.find((/** @type {any} */ o) => o.key === name && o.valueWord);

    const got = SECRET[key];
    const what = got && (!got[1] || has(got[1])) ? got[0] : key === 'configure get' && node.words.some((/** @type {any} */ w) => /(?:^|\.)aws_(?:secret_access_key|session_token)$/.test(w.value)) ? '秘密のアクセスキー' : key === 'secretsmanager get-secret-value' ? '保存した値（パスワードなど）'
      : /^ssm get-parameters?(?:-by-path)?$/.test(key) && has('--with-decryption') ? '暗号化して保存した値'
        : key === 'ecr get-login-password' ? 'ログインのパスワード'
          : /^sts (?:assume-role(?:-with-saml|-with-web-identity)?|get-session-token|get-federation-token)$/.test(key) ? 'しばらくの間使えるキー' : '';
    if (what && shown()) add('caution', node, `結果には、${what}が、そのまま読める形で入っています。画面やログに残さないようにしてください`);
    if (key === 's3 presign') add('caution', node, 'この URL を知っている人は、使える時間が過ぎるまで、誰でもファイルを取れます。渡す相手にだけ送り、ログなどに残さないようにしてください');

    if (!has('--dry-run') && !has('--dryrun')) {
      if (key === 'cloudformation delete-stack') add('danger', node, 'スタックで作ったものが、まとめて消えます。先に、消えるものを確かめてください');
      else if (/^(?:batch-)?delete-/.test(op)) add('caution', node, '消したものは、元に戻せないことがあります。対象が合っているかを、先に確かめてください');
      if (key === 's3 rm' && !has('--recursive')) add('caution', node, 'S3 から消したものは、バケットに前の版を残す設定がなければ、元に戻せません');
      const n = opt('--desired-count');
      if (key === 'ecs update-service' && n && n.value === '0') add('caution', node, '動かす数が 0 になるので、サービスが止まります');
    }
    if (has('--no-verify-ssl')) add('caution', node, '相手が本物の AWS かを確かめずにつなぐので、偽物でも気づけません');
    for (const o of info.opts) if (/ids$/.test(o.key) && o.value && /^[a-z]+-[^,=]+,/.test(o.value)) add('pitfall', o, `${C(',')} でつなぐと、全体が 1 つの値として渡ります。空白で区切って並べてください`);

    // AWS CLI 2 は、--payload の値を base64 として読む
    if (key === 'lambda invoke' && !has('--cli-binary-format') && !node.words.some((/** @type {any} */ w) => /^--cli-binary-format=/.test(w.value))) {
      const p = opt('--payload');
      const v = p ? p.value || '' : '';
      if (p && !/^fileb:\/\//.test(v) && (p.valueWord.dynamic ? /^\s*[{[]|^file:\/\//.test(v) : v.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(v))) add('pitfall', p, `AWS CLI 2 では、${C('--payload')} の値は${/^file:/.test(v) ? '、ファイルの中身も' : ''} base64 として読まれるので、${/^file:/.test(v) ? 'ファイルの中身が JSON のままだと' : 'JSON をそのまま渡すと'}エラーになります。${C('--cli-binary-format raw-in-base64-out')} を付けるか、${C('fileb://ファイル')} の形で渡してください`);
    }

    if (key === 'ecs execute-command') { const o = opt('--command'); if (o) run(o, o.value); }
    if (key === 'ssm send-command') {
      const doc = opt('--document-name');
      const o = opt('--parameters');
      if (o && doc && isShell(doc.value)) { const list = commandsOf(o.value); run(o, list && list.join('\n')); }
    }
  }

  root.AwsCheck = { check, commandsOf, isShell };
})(typeof window !== 'undefined' ? window : globalThis);
