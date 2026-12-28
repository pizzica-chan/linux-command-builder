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
    if (!op || op === 'help' || info.operands.some((/** @type {any} */ o) => o.word.value === 'help')) return;
    const ops = root.AwsOps && root.AwsOps.get(service);
    if (!known && ops && word && !word.dynamic && !ops.has(op)) add('pitfall', word, `${C(service)} に ${C(op)} という操作は、AWS CLI 2.44 にはありません。書き間違いなら、エラーになります`);
    const key = `${service} ${op}`;
    const S3 = /^s3 (?:cp|mv|sync)$/.test(key);

    // --exclude と --include は、次の語が -- で始まっていても、値として受け取る
    /** @type {Set<any>} */
    const eaten = new Set();
    for (const [k, w] of node.words.entries()) {
      const next = node.words[k + 1];
      if (service !== 's3' || !/^--(?:exclude|include)$/.test(w.value) || eaten.has(w) || !next || !/^--[a-z]/.test(next.value)) continue;
      eaten.add(next);
      add('pitfall', w, `${C(w.value)} の値がないので、次の ${C(next.value)} が値になります。${C(next.value)} は効きません${next.value === '--dryrun' ? '。確かめるだけのつもりでも、本当に実行されます' : ''}`);
    }
    // 辞書にない操作では、オプションも引数として読むので、書いた語も見る。--dry のように、短く書いたものも同じ
    const has = (/** @type {string} */ name) => info.opts.some((/** @type {any} */ o) => o.key === name) || node.words.some((/** @type {any} */ w) => !eaten.has(w) && (w.value === name || w.value.length > 4 && /^--[a-z]/.test(w.value) && name.startsWith(w.value)));
    const opt = (/** @type {string} */ name) => info.opts.find((/** @type {any} */ o) => o.key === name && o.valueWord);
    // そのオプションの後ろに、空白で区切って並べた値
    const listOf = (/** @type {number} */ k) => { const l = []; while (node.words[++k] && !/^--[a-z]/.test(node.words[k].value)) l.push(node.words[k]); return l; };

    if (shown()) {
      const got = SECRET[key];
      const what = got && (!got[1] || has(got[1])) ? got[0]
        : key !== 'configure get' ? ''
          : node.words.some((/** @type {any} */ w) => /(?:^|\.)aws_secret_access_key$/.test(w.value)) ? '秘密のアクセスキー'
            : node.words.some((/** @type {any} */ w) => /(?:^|\.)aws_session_token$/.test(w.value)) ? 'つなぐときに使うトークン' : '';
      if (what) add('caution', node, `結果には、${what}が、そのまま読める形で入っています。画面やログに残さないようにしてください`);
    }
    if (key === 's3 presign') { const o = opt('--expires-in'); add('caution', node, `この URL を知っている人は、${o && o.value ? `${C(o.value)} 秒` : '1 時間'}たつまで、誰でもファイルを取れます。渡す相手にだけ送り、ログなどに残さないようにしてください`); }

    // 何が起きるかを見るだけのときと、引数のひな形を出すだけのとき
    if (!has('--dry-run') && !has('--dryrun') && !has('--generate-cli-skeleton')) {
      const DRY = `先に ${C('--dryrun')} を付けて、何が起きるか確かめてください`;
      if (key === 's3 rm') add(has('--recursive') ? 'danger' : 'caution', node, has('--recursive') ? `中のファイルがすべて消えます。${DRY}` : 'S3 から消したものは、バケットに前の版を残す設定がなければ、元に戻せません');
      if (key === 's3 sync' && has('--delete')) add('caution', node, `元にないファイルは先から消えます。元の場所を間違えると、先のものがすべて消えることもあります。${DRY}`);
      if (key === 's3 mv' && has('--recursive')) add('caution', node, `元のファイルは消えます。${DRY}`);
      if (key === 's3 rb' && has('--force')) add('danger', node, 'バケットの中のファイルもすべて消えます');
      if (S3 && info.opts.some((/** @type {any} */ o) => o.key === '--acl' && /^public-/.test(o.value || ''))) add('danger', node, 'インターネットの誰からでも読めるようになります');
      if (key === 'ec2 stop-instances') add('caution', node, '止めている間は使えません。起動し直すと、公開の IP アドレスが変わることがあり、一時的なディスク（インスタンスストア）の中身は消えます');
      if (key === 'ec2 terminate-instances') add('danger', node, `仮想マシン（インスタンス）は元に戻せません。止めるだけなら ${C('stop-instances')} を使います`);
      if (key === 'cloudformation delete-stack') add('danger', node, 'スタックで作ったものが、まとめて消えます。先に、消えるものを確かめてください');
      else if (/^(?:batch-)?delete-/.test(op)) add('caution', node, '消したものは、元に戻せないことがあります。対象が合っているかを、先に確かめてください');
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
    if (has('--no-verify-ssl')) add('caution', node.words.find((/** @type {any} */ w) => w.value === '--no-verify-ssl') || node, '相手が本物の AWS かを確かめずにつなぐので、偽物でも気づけません');

    // いくつも並べるオプションの値を、, でつないだもの。Key=a,Values=b の形は、1 つの値の中の区切り
    for (const [k, w] of node.words.entries()) {
      if (/^--(?:[a-z-]+-)?(?:ids|names|services|tasks)$/.test(w.value)) for (const v of listOf(k)) if (/[^,],[^,]/.test(v.value) && !/[={[]/.test(v.value)) add('pitfall', v, `${C(',')} でつなぐと、全体が 1 つの値として渡ります。空白で区切って並べてください`);
    }

    // AWS CLI 2 は、--payload の値を base64 として読む
    if (key === 'lambda invoke' && !node.words.some((/** @type {any} */ w) => /^--cli-binary-format(?:=|$)/.test(w.value))) {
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

  // 使い方（aws s3 rm help）や、引数のひな形を出すだけで、何もしないか。'help'、'skeleton'、'' のどれか
  /** @param {any} info @returns {string} */
  function idle(info) {
    if (info.name !== 'aws') return '';
    if (info.operands.some((/** @type {any} */ o) => o.word.value === 'help')) return 'help';
    return info.node.words.some((/** @type {any} */ w) => w.value === '--generate-cli-skeleton') ? 'skeleton' : '';
  }

  root.AwsCheck = { check, idle, commandsOf, isShell };
})(typeof window !== 'undefined' ? window : globalThis);
