/*
 * コマンドの辞書の入れ物と、短い書き方で書いたオプションの表を読む処理。
 *
 * opts の 1 行の形式（空白で区切る）
 *   * -n --lines =行数:num | 最後の {v} 行を表示する
 *   先頭の *        よく使うもの（「組み立てる」の欄で先に出す）
 *   =名前:種類      値が要る。[=名前:種類] は値を省ける（省けるときは、くっつけて書く）
 *   {a:説明;b:説明}  値の候補（いちばん後ろに書く）
 *   | のあと        説明。{v} は書かれた値に置き換わる
 * modes は、付けるとコマンドのすること自体が変わるオプションの一覧。付けたときは、その説明を要約の文にする
 * also は、要約の文の終わりに説明を書き足すオプションの一覧。say のないコマンドでは、書かなくても、よく使うものを書き足す
 * args は、オプションではない引数の役割の一覧。 * は 0 個以上、+ は 1 個以上、? は省ける
 * given は、引数を書いたときの説明の文。1 つのとき、2 つのとき、の順に並べる（ないときは null）。
 *   {1} は 1 つ目の引数、{*} は引数のすべてに置き換わる。{*} のある最後の文は、それより多いときにも使う
 *
 * 省ける値は -- で始まる名前だけに付けて書ける。-i.bak のように短い名前にも付けられるものは shortOptional に書く
 *
 * style  gnu（既定。引数のあとにもオプションを書ける）、posix（最初の引数で終わる）、
 *        find、tar、ps、dd、test、long（-name のように、- 1 つで長い名前を書く）
 * nest   引数の途中から、別のコマンドになる（sudo など）。その前にある引数の数
 * dashNest  -- のあとが別のコマンドになる（kubectl exec）
 * many   値をいくつでも並べて書けるオプション（cmake --target a b）
 * eqOnly   -color=never のように、省ける値を = でだけつなぐ（ip）
 * shortEq  -f=形式 のように、短いオプションの値を = でつなげても書ける（dpkg）
 * literalEq  長い名前も - 1 つで書けるが、-P=d の = は値に入る（wget）
 * early    サブコマンドのオプションを、サブコマンドより前にも書ける。any は、どこに書いても同じように読む（svn、npm）。
 *          cobra は、Go の Cobra の読み方（下の AHEAD。名前で決まるので、辞書には書かない）
 * globals  どのサブコマンドでも使えるオプションのうち、説明のないものの名前。option-names.js と同じ書き方（= は値が要るもの、? は省けるもの）
 * nestAfter  そのオプションのあとがすべて別のコマンドになる（fd -x）
 * pairs  オプションの値のあとに、さらに続く引数の役割の一覧（jq の --arg 名前 値）
 * subs   サブコマンド。中身はコマンドと同じ形
 * each   引数の 1 つ 1 つを受け取り、役割の代わりに出す説明を返す（make の CC=gcc。要らないときは null）。
 *        (値, 値を見せる形にする関数, 何番目か, 引数の一覧) を受け取る
 * fail   書き方が合わず、実行してもエラーになるだけのときに、それを伝える文を返す。(info, 値を見せる形にする関数) を受け取る。
 *        ほかのときは空を返す。文を返したコマンドは「変更は見つからず」になり、ほかの注意は出ない
 * first  2 回書くと、はじめに書いたほうが使われるオプションの一覧（ssh の -p）。書かないものは、あとに書いたほうが使われる
 * vain   付けても変わらない場面のあるオプションの一覧。要約に入らないとき、詳しい行に「付けても変わらない」と書く
 * does   変更が起きるかの判定（effect.js が使う）。read、change、change:起きること、maybe:分からない理由、
 *        shell（今のシェルだけが変わる）、inner（中のコマンドで決まる）、same:docker start（ほかのコマンドと同じ）。
 *        オプションや引数で変わるときは、x を受け取って、上のどれかを返す関数を書く
 *
 * もうあるコマンドにサブコマンドを足すときは、addSubs('docker', { … }) と書く
 */
(function (root) {
  'use strict';

  const COMMANDS = new Map();
  const CATEGORIES = [
    ['file', 'ファイルとディレクトリ'],
    ['find', '探す'],
    ['view', '中身を見る'],
    ['text', '文字を加工する'],
    ['archive', '圧縮と展開'],
    ['process', 'プロセスとメモリ'],
    ['service', 'サービスと予定'],
    ['net', 'ネットワーク'],
    ['user', 'ユーザーと権限'],
    ['disk', 'ディスク'],
    ['package', 'ソフトウェアの導入'],
    ['db', 'データベース'],
    ['dev', '開発'],
    ['shell', 'シェルの機能'],
  ];

  const ARG = /^(\[)?=([^{\]]+?)(?::([a-z]+))?\]?(?:\{([\s\S]*)\})?$/;

  function parseArg(text) {
    const m = ARG.exec(text);
    if (!m) throw new Error(`引数の書き方が違います: ${text}`);
    const arg = { name: m[2], kind: m[3] || 'text', optional: Boolean(m[1]), choices: null };
    if (m[4]) {
      arg.choices = m[4].split(';').map((c) => {
        const k = c.indexOf(':');
        // = で始めると、オプションの説明の代わりになる
        return k < 0 ? { value: c, desc: '' } : { value: c.slice(0, k), desc: c.slice(k + 1).replace(/^=/, ''), ...(c[k + 1] === '=' ? { whole: true } : {}) };
      });
    }
    return arg;
  }

  function parseOpts(text) {
    const list = [];
    for (const raw of (text || '').split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const bar = line.indexOf(' | ');
      if (bar < 0) throw new Error(`説明がありません: ${line}`);
      let head = line.slice(0, bar).trim();
      const opt = { names: [], arg: null, common: false, desc: line.slice(bar + 3).trim() };
      if (head.startsWith('* ')) { opt.common = true; head = head.slice(2); }
      // 値の候補の説明には空白を書けるように、値の形式は先に取り出す
      const eq = head.search(/(?:^| )\[?=/);
      if (eq >= 0) { opt.arg = parseArg(head.slice(eq).trim()); head = head.slice(0, eq); }
      opt.names = head.trim().split(/\s+/).filter(Boolean);
      opt.key = opt.names[0];
      list.push(opt);
    }
    return list;
  }

  function parseArgs(text) {
    return (text || '').split(/\s+/).filter(Boolean).map((t) => {
      const m = /^([^:*+?]+)(?::([a-z]+))?([*+?]?)$/.exec(t);
      if (!m) throw new Error(`引数の役割の書き方が違います: ${t}`);
      return { name: m[1], kind: m[2] || 'text', many: m[3] === '*' || m[3] === '+', optional: m[3] === '*' || m[3] === '?' };
    });
  }

  // -p=80:80 のように、短いオプションの = を、値に含めないもの。Go の Cobra で作ったコマンドは、どれもこう読む（docker、gh、restic で確かめた）。
  // wget -P=d のように、ほかの多くのコマンドでは、=d が値になる
  const COBRA = new Set('docker podman nerdctl docker-compose kubectl helm gh restic rclone minikube kind hugo trivy skopeo buildah etcdctl stern fly k9s cosign'.split(' '));

  // そのうち、サブコマンドより前のオプションを、値を取るか分からないまま読み飛ばして、サブコマンドを探すもの（command-info.js の land）。
  // docker と podman は、上から順に読むので、サブコマンドのオプションを前に書くと、いつもエラーになる
  const AHEAD = (/** @type {string} */ name) => (!COBRA.has(name) ? undefined : /^(?:docker|podman|nerdctl|docker-compose)$/.test(name) ? 'steps' : 'cobra');

  // -h で、使い方を表示するだけになるコマンド。マニュアルに -h のあるものは、option-names.js で分かるので、書かない。Cobra のものも書かない
  const TELLS = new Set('cargo rustc rustup go gofmt bun pnpm yarn composer gem npx node deno uv poetry conda pipx ruff black vite next jest tsc eslint prettier pytest bundle vagrant pm2 terraform vault consul pulumi cdk sam kustomize firebase vercel netlify gcloud az brew snap apk aptitude svn dotnet borg yt-dlp kopia flutter fwupdmgr rfkill qemu-img perf code zig mvn valgrind shfmt jo yq hyperfine duf dust glances tldr netplan redis-server julia perl java mongosh virtualenv memcached tig lazygit lazydocker'.split(' '));
  // マニュアルの -h が、使い方の表示ではないコマンド（Ubuntu 24.04 のマニュアルで確かめた）
  const OTHER_H = new Set('aureport btrfs cal chcon dialog exim ip lpr mailq newaliases nkf pinky postmap sendmail sftp sgdisk ssh-keygen uudecode uuencode xfs_db'.split(' '));

  function build(name, def, parent) {
    const spec = { ...def, name, parent: parent || null };
    if (!parent && !spec.helpAs) spec.helpAs = COBRA.has(name) || TELLS.has(name) ? /^-h$/ : null;
    if (!parent && COBRA.has(name)) spec.shortEq = true;
    const early = parent ? parent.early : AHEAD(name);
    if (early) spec.early = early;
    spec.optList = parseOpts(def.opts);
    spec.optMap = new Map();
    for (const o of spec.optList) {
      for (const n of o.names) {
        if (spec.optMap.has(n)) throw new Error(`${name} の ${n} が 2 つあります`);
        spec.optMap.set(n, o);
      }
    }
    spec.roles = typeof def.args === 'function' ? def.args : parseArgs(def.args);
    spec.subMap = null;
    if (def.subs) {
      spec.subMap = new Map();
      putSubs(spec, def.subs);
    }
    return spec;
  }

  /** @param {any} spec @param {Record<string, any>} subs */
  function putSubs(spec, subs) {
    for (const [key, d] of Object.entries(subs)) {
      const names = key.split(' ');
      const sub = build(names[0], typeof d === 'string' ? { sum: d } : d, spec);
      for (const n of names) {
        if (spec.subMap.has(n)) throw new Error(`${spec.name} の ${n} が 2 つあります`);
        spec.subMap.set(n, sub);
      }
    }
  }

  // もうあるコマンドに、サブコマンドを足す。path は「docker image」のように書く
  /** @param {string} path @param {Record<string, any>} subs */
  function addSubs(path, subs) {
    const [name, ...rest] = path.split(' ');
    let spec = COMMANDS.get(name);
    for (const n of rest) spec = spec.subMap.get(n);
    putSubs(spec, subs);
  }

  // names は空白で区切って、別名も書ける（1 つ目が代表）
  function add(names, def) {
    const list = names.split(' ');
    const spec = build(list[0], def);
    spec.aliases = list.slice(1);
    for (const n of list) {
      if (COMMANDS.has(n)) throw new Error(`${n} が 2 つあります`);
      COMMANDS.set(n, spec);
    }
  }

  // 操作の名前ごとの文と判定を足す。書き方は commands/acts.js の先頭
  /** @param {string} paths @param {string} text */
  function addActs(paths, text) {
    const acts = [];
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [names, say, does] = line.split(' | ');
      if (!does || !/^(?:read|change|shell|maybe)(?::|$)/.test(does)) throw new Error(`操作の書き方が違います: ${line}`);
      for (const name of names.split(',')) {
        const words = name.split(' ');
        const need = [...say.matchAll(/\{(\d*)[*~]?:/g)].map((m) => (m[1] ? Number(m[1]) : words.length + 1));
        acts.push({ words, say, does, need: Math.max(words.length, ...need) });
      }
    }
    for (const path of paths.split(', ')) {
      const [name, ...rest] = path.split(' ');
      let spec = COMMANDS.get(name);
      for (const n of rest) spec = spec.subMap.get(n);
      for (const a of acts) if ((spec.acts || []).some((/** @type {any} */ b) => b.need === a.need && b.words.join(' ') === a.words.join(' '))) throw new Error(`${path} の ${a.words.join(' ')} が 2 つあります`);
      // 長い名前から調べる
      spec.acts = [...(spec.acts || []), ...acts].sort((a, b) => b.words.length - a.words.length);
    }
  }

  // modes のオプションに、引数も付けたときの文を足す。書き方は commands/acts.js の先頭
  /** @param {string} path @param {string} text */
  function addModes(path, text) {
    const [name, ...rest] = path.split(' ');
    let spec = COMMANDS.get(name);
    for (const n of rest) spec = spec.subMap.get(n);
    spec.modeSay = {};
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [opt, ...say] = line.split(' | ');
      const o = spec.optMap.get(opt);
      if (!o || !` ${spec.modes} `.includes(` ${o.key} `)) throw new Error(`${path} の modes に ${opt} がありません`);
      spec.modeSay[o.key] = say;
    }
  }

  // 引数に書く決まった言葉の意味を足す。書き方は commands/words.js の先頭
  /** @param {string} paths @param {string} text @param {RegExp} [role] この呼び名の引数だけで調べる */
  function addWords(paths, text, role) {
    /** @type {{ map: Map<string, { desc: string, next: string[] }>, tests: { re: RegExp, note: { desc: string, next: string[] } }[], role?: RegExp }} */
    const words = { map: new Map(), tests: [], role };
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [names, desc, next = ''] = line.split(/ \| /);
      if (!desc) throw new Error(`言葉の書き方が違います: ${line}`);
      const note = { desc: desc === '-' ? '' : desc, next: next ? next.split(' / ') : [] };
      if (/^\/.+\/$/.test(names)) words.tests.push({ re: new RegExp(names.slice(1, -1)), note });
      else for (const n of names.split(',')) { if (words.map.has(n)) throw new Error(`${paths} の ${n} が 2 つあります`); words.map.set(n, note); }
    }
    for (const path of paths.split(', ')) {
      const [name, ...rest] = path.split(' ');
      let spec = COMMANDS.get(name);
      for (const n of rest) spec = spec.subMap.get(n);
      spec.words = words;
    }
  }

  // 要約の文を say で作るコマンドで、文の終わりに説明を書き足すオプションを足す。1 行は「コマンド: オプション …」
  /** @param {string} text */
  function addTail(text) {
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [paths, names] = line.split(': ');
      for (const path of paths.split(', ')) {
        const [name, ...rest] = path.split(' ');
        let spec = COMMANDS.get(name);
        for (const n of rest) spec = spec.subMap.get(n);
        spec.tail = [...(spec.tail || []), ...names.split(' ').map((n) => {
          const o = spec.optMap.get(n);
          if (!o) throw new Error(`${path} に ${n} がありません`);
          return o;
        })];
      }
    }
  }

  // Tab キーで出す、操作の名前を足す
  /** @param {string} text */
  function addOps(text) {
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [path, names] = line.split(': ');
      const [name, ...rest] = path.replace(/[~=]$/, '').split(' ');
      let spec = COMMANDS.get(name);
      for (const n of rest) spec = spec.subMap.get(n);
      spec.ops = names.split(' ').map((n) => n.replace('+', ' '));
      spec.shortOps = /[~=]$/.test(path) ? path.slice(-1) : '';
    }
  }
  // サブコマンドを短く書けるコマンド。同じ書き出しのものが 2 つ以上あれば、先に書いたほうになる
  /** @param {string} text */
  function addShort(text) {
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [path, names] = line.split(': ');
      const [name, ...rest] = path.split(' ');
      let spec = COMMANDS.get(name);
      for (const n of rest) spec = spec.subMap.get(n);
      spec.shortSubs = names.split(' ');
    }
  }
  // 短く書いた操作の、元の名前。1 つに決まるときだけ（npm の publ は publish）。cmds は、辞書の cmds
  /** @param {string} cmds @param {string} word */
  function shortCmd(cmds, word) {
    const pairs = cmds.split(' ');
    const near = pairs.filter((p) => p.startsWith(word));
    const hit = pairs.find((p) => p.replace(/>.*/, '') === word) || (near.length === 1 ? near[0] : '');
    return hit.replace(/.*>/, '');
  }
  /** @param {any} spec @param {string} word */
  function subOf(spec, word) {
    if (spec.cmds && word && !spec.subMap.has(word)) return spec.subMap.get(shortCmd(spec.cmds, word)) || null;
    const full = !spec.subMap.has(word) && word && (spec.shortSubs || []).find((/** @type {string} */ n) => n.startsWith(word));
    return spec.subMap.get(full || word) || null;
  }
  /** @param {any} spec @returns {string[]} */
  const opNames = (spec) => [...(spec.ops || []), ...(spec.acts || []).map((/** @type {any} */ a) => a.words.join(' '))];
  // 短く書いた操作の、元の名前。`ip a d` の d は delete。
  // 同じ書き出しのものが 2 つ以上あるときは、~ なら先に書いたほう（ip など）、= なら短く書けない（gem など）
  /** @param {any} spec @param {string} word */
  function opName(spec, word) {
    if (!spec || !spec.shortOps || !word) return word;
    if (spec.shortOps === '~' && /^lst?$/.test(word)) return 'list';
    const names = [...new Set(opNames(spec).map((n) => n.split(' ')[0]))];
    const near = names.includes(word) ? [word] : names.filter((n) => n.startsWith(word));
    return near.length && (spec.shortOps === '~' || near.length === 1) ? near[0] : word;
  }
  // 短く書いた操作を元の名前にした、引数の並び。`ip xfrm s l` のように 2 語目も短く書ける
  /** @param {any} spec @param {string[]} args */
  function fullArgs(spec, args) {
    if (!spec || !spec.shortOps || !args.length) return args;
    const op = opName(spec, args[0]);
    if (spec.shortOps !== '~' || !args[1]) return [op, ...args.slice(1)];
    const second = (spec.acts || []).filter((/** @type {any} */ a) => a.words.length > 1 && a.words[0] === op).map((/** @type {any} */ a) => a.words[1]);
    return [op, second.includes(args[1]) ? args[1] : second.find((/** @type {string} */ w) => w.startsWith(args[1])) || args[1], ...args.slice(2)];
  }
  // 引数 own の k 番目。操作の名前を短く書いていれば、元の名前にする
  /** @param {CommandInfo} info @param {CommandInfo["operands"]} own @param {number} k @returns {string | undefined} */
  function opValue(info, own, k) {
    const o = own[k];
    if (!o) return undefined;
    const spec = info.sub || info.spec;
    return spec && spec.shortOps && !o.word.dynamic && o.role && /^(?:操作|命令)$/.test(o.role.name) ? opName(spec, o.word.value) : o.word.value;
  }
  // 操作の名前を書く所にある、辞書にない言葉。なければ null。変数で決まるものと、まだ分からないものは調べない。
  // kv foo のように、2 語の操作の 2 語目が辞書にないものは、2 語目を返す
  /** @param {CommandInfo} info @returns {ShellWord | null} */
  function strangeOp(info) {
    const spec = info.sub || info.spec;
    // ar の rcs は、1 文字ずつが別の意味
    if (!spec || info.unknownSub || spec.name === 'ar' || !(spec.ops || spec.acts) || !Array.isArray(spec.roles)) return null;
    const own = info.operands.filter((o) => !/^-./.test(o.word.value));
    const at = own.findIndex((o) => o.role && /^(?:操作|命令)$/.test(o.role.name));
    if (at < 0 || own.slice(0, at + 1).some((o) => o.word.dynamic)) return null;
    const v = own[at].word.value;
    if (!/^[A-Za-z][\w.:-]*$/.test(v)) return null;
    const op = opName(spec, v);
    const known = opNames(spec).filter((n) => n.split(' ')[0] === op);
    if (!known.length) return spec.words && spec.words.map.has(v) ? null : own[at].word;
    const next = own[at + 1];
    if (!next || next.word.dynamic || known.includes(op) || !/^[A-Za-z][\w-]*$/.test(next.word.value)) return null;
    const second = fullArgs(spec, [v, next.word.value])[1];
    const same = known.filter((n) => n.split(' ')[1] === second);
    if (!same.length) return next.word;
    // operator raft foo のように、3 語の操作の 3 語目が辞書にないもの
    const third = own[at + 2];
    if (!third || third.word.dynamic || same.some((n) => n.split(' ').length < 3) || !/^[A-Za-z][\w-]*$/.test(third.word.value)) return null;
    return same.some((n) => n.split(' ')[2] === third.word.value) ? null : third.word;
  }

  // vault operator のように、2 語以上の操作の途中までしか書いていないとき、次に書ける言葉。ほかは空
  /** @param {CommandInfo} info @returns {string[]} */
  function lackOp(info) {
    const spec = info.sub || info.spec;
    if (!spec || info.unknownSub || !(spec.ops || spec.acts) || !Array.isArray(spec.roles)) return [];
    const own = info.operands.filter((o) => !/^-./.test(o.word.value));
    if (!own.length || own.length > 3 || !own[0].role || !/^(?:操作|命令)$/.test(own[0].role.name) || own.some((o) => o.word.dynamic)) return [];
    const args = fullArgs(spec, own.map((o) => o.word.value));
    const known = opNames(spec).map((n) => n.split(' ')).filter((w) => args.every((a, k) => a === w[k]));
    return known.length && known.every((w) => w.length > args.length) ? [...new Set(known.map((w) => w[args.length]))] : [];
  }

  // 「実際にはせずに、することだけを表示する」のような、試すだけにするオプションの説明
  const TRIAL = /^(?:実際には|作らずに調べる|変えずに(?:試す|、すること)|変えずに、変わる|書き込まずに、試す|証明書を残さずに試す|データを入れずに、試す|取り込まずに、試す|取り出さずに、対象|作らずに、|調べずに、何をするか|入れずに、すること|まとめずに、結果|マウントしたことにするだけ|ファイルを変えずに、当てはめ)/;
  // そのオプションが効くのは、一部の操作だけのもの
  /** @type {Record<string, RegExp>} */
  const TRIAL_SUBS = { systemctl: /^(?:halt|poweroff|reboot|kexec|suspend|hibernate|hybrid-sleep|suspend-then-hibernate|default|rescue|emergency|exit)$/, certbot: /^(?:|certonly|renew|run)$/ };
  // apt で、必ず質問をする操作。--assume-no を付けると、何もしない。install は、頼んだものだけで済むときは質問をしないので、本当に入る（apt 2.8 で確かめた）
  const ASKS = /^(?:remove|purge|autoremove|upgrade|full-upgrade|dist-upgrade)$/;
  // 試すだけにするオプション。付いていれば、書いてあることは、実際には何もしない
  /** @param {CommandInfo} info @returns {any} */
  function trialOf(info) {
    const own = TRIAL_SUBS[info.name || ''];
    if (own && !own.test(info.path.map((s) => s.name).join(' '))) return null;
    // kubectl の --dry-run=none は、付けないのと同じ
    return info.opts.find((o) => o.opt && (TRIAL.test(o.opt.desc || '') || o.opt.names.includes('--assume-no') && ASKS.test(info.path.map((s) => s.name).join(' '))) && o.value !== 'none') || null;
  }

  // o は、name のオプションか。docker compose -f a.yml logs の -f のように、上の段のオプションなら、下の段の同じ名前のもの（logs の -f）とは数えない
  /** @param {any} o @param {string} name @returns {boolean} */
  const isOpt = (o, name) => !(o.above && o.above.includes(name)) && (o.key === name || o.name === name || o.opt.names.includes(name));

  // 使い方か版を表示するだけで終わるか。書いてあるほかのことは、しない。'help'、'version'、どちらでもなければ空
  /** @param {CommandInfo} info @returns {string} */
  function onlyTells(info) {
    if (info.items.some((i) => i.type === 'unknown' && i.help)) return 'help';
    if (info.items.some((i) => i.type === 'unknown' && i.name === '--version')) return 'version';
    const o = info.opts.find((p) => p.opt && /^(?:版|使い方)を表示する$/.test(p.opt.desc) && !idleTell(info, p));
    return !o ? '' : /^版/.test(o.opt.desc) ? 'version' : 'help';
  }
  // docker -v restart x の -v のように、サブコマンドがあると使われないものか。docker 29 では、版を表示せずに、起動し直す
  /** @param {CommandInfo} info @param {any} o @returns {boolean} */
  const idleTell = (info, o) => Boolean(info.sub && /** @type {any} */ (info.spec).early === 'steps' && info.sub.optMap.get(o.key) !== o.opt && /^版を表示する$/.test(o.opt.desc));

  // 「{v} に書き込む」のような、結果や記録を書き込むファイルを指定するオプションの説明
  const WRITES = /\{v\} ?(?:にも?書き(?:込む|足す|出す)|に保存する|という名前で保存する)|できたものの名前を \{v\} にする/;
  // オプションで指定した、書き込む先のファイル。add は、今の中身を残して、後ろに足すもの
  /** @param {CommandInfo} info @returns {{ opt: any, add: boolean }[]} */
  // less -o は、パイプで受け取ったときだけ書き込む
  const writesOf = (info) => (info.name === 'less' ? [] : info.opts).filter((o) => o.opt && o.opt.arg && o.value && !unusedOpt(info, o) && WRITES.test((o.opt.desc || '').replace(/（[^）]*）/g, ''))).map((o) => ({ opt: o, add: /書き足す/.test(o.opt.desc) }));

  // 1 つだけしか書けないオプションの組。することを決めるもの（辞書の needOne）と、ほかのもの（onlyOne）
  /** @param {any} spec @returns {string[][]} */
  const onlyOne = (spec) => (spec ? [...(spec.needOne ? [spec.needOne] : []), ...(spec.onlyOne || [])] : []);

  // 書き方が合わず、実行してもエラーになるだけのときは、それを伝える文（辞書の fail）。ほかは空
  /** @param {CommandInfo} info @returns {string} */
  function failOf(info) {
    if (info.foreign && info.spec) return `${root.ShellScan.C(info.spec.name)} は bash や sh にないので、エラーになり、何もしない`;
    if (info.unknownSub && info.name === 'aws') return root.AwsCheck.refusal(info);
    const C = root.ShellScan.C;
    if (info.astray) {
      const { name, skipped, home, dash, steps, at, only, sure } = info.astray;
      if (dash) return `${C('--')} より後ろの ${C(skipped)} は、サブコマンドとして読まれないので、エラーになるか、使い方を表示するだけで、何もしない`;
      const after = home ? `（${C(home)} のあとに書く）` : only ? `（${C(only)} のオプション）` : '';
      if (steps) return `${C(at)} に ${C(name)} というオプションはないので、エラーになり、何もしない${after}`;
      if (sure) return `${C(name)} をサブコマンドより前に書くと、すぐ後ろの ${C(skipped)} が値として読み飛ばされるので、エラーになり、何もしない${after}`;
    }
    // rsync の --dry-run=false のように、試すだけにするオプションに値を付けたもの。試すとも、試さずにするとも言えない。
    // rsync、git、make、patch、dpkg、cargo は、エラーになって止まることを確かめた。npm と apt は、command-info.js の SWITCHES で読む
    const trial = trialOf(info);
    if (trial && trial.extraValue !== undefined && !trial.spills) return `${C(trial.name)} は値を取らないのに、${C(`=${trial.extraValue}`)} が付いているので、エラーになり、何もしない`;
    // --no-hard のようにないオプションや、--forc のようにどれのことか決まらないもの（command-info.js が見分ける）
    const bad = info.items.find((i) => i.none || i.vague || i.cut);
    if (bad) return bad.cut ? `${C(bad.name)} というオプションはないので、エラーになり、何もしない（${C(bad.cut)} は、短く書けない）` : bad.none ? `${C(bad.name)} というオプションはないので、エラーになり、何もしない` : `${C(bad.name)} は、${C(bad.vague[0])} とも ${C(bad.vague[1])} とも読めるので、エラーになり、何もしない`;
    let spec = /** @type {any} */ (info.sub || info.spec);
    // tar の -c と -x や、-z と -j のように、どれか 1 つだけしか書けないもの
    const modes = onlyOne(spec).map((keys) => [...new Set(info.opts.map((o) => o.key).filter((k) => keys.includes(k)))]).find((keys) => keys.length > 1);
    if (modes) return `${modes.map((k) => C(k)).join(' と ')} は一緒に書けないので、エラーになり、何もしない`;
    while (spec && !spec.fail) spec = spec.parent;
    return spec && !info.unknownSub ? spec.fail(info, root.ShellScan.C) || '' : '';
  }

  // 辞書に役目のない引数。要約には入れず、使われ方が分からないことを注意で伝える
  /** @param {CommandInfo} info @returns {CommandInfo["operands"]} */
  function extraArgs(info) {
    const spec = info.sub || info.spec;
    if (!spec || info.unknownSub || info.alias || info.func || /^(?:parallel|cd)$/.test(spec.name) || strangeOp(info)) return [];
    return info.operands.filter((o) => !o.role && !o.fixedRole);
  }

  // 一緒に書いたもので、付けても変わらなくなるオプションか（辞書の idle）
  /** @param {CommandInfo} info @param {any} o @returns {boolean} */
  function idleOpt(info, o) {
    const rule = /** @type {any} */ (info.sub || info.spec).idle?.[o.key];
    return Boolean(typeof rule === 'function' ? rule(info, o) : rule && info.opts.some((p) => ` ${rule} `.includes(` ${p.key} `)));
  }
  // 付けても使われないオプションか。idle と、first、last（2 回書くと、1 つだけが使われる）で決める
  /** @param {CommandInfo} info @param {any} o @returns {boolean} */
  function unusedOpt(info, o) {
    if (idleOpt(info, o)) return true;
    const use = /** @type {any} */ (info.sub || info.spec);
    const side = ['first', 'last'].find((k) => ` ${use[k] || ''} `.includes(` ${o.key} `));
    if (!side || o.value === null) return false;
    const all = info.opts.filter((p) => p.key === o.key && p.value !== null);
    return all[side === 'first' ? 0 : all.length - 1] !== o;
  }
  // -o に違う名前を 2 つ書くとエラーになるコマンドの fail
  /** @param {CommandInfo} info @param {(v: string) => string} C @returns {string} */
  const oneOutput = (info, C) => {
    const all = info.opts.filter((o) => o.key === '-o' && o.value !== null);
    return all.some((o) => o.valueWord && o.valueWord.dynamic) || new Set(all.map((o) => o.value)).size < 2 ? '' : `書き込み先の ${C('-o')} を 2 つ以上書いているので、エラーになり、何もしない`;
  };

  // 引数の並びに合う操作。all を付けると、引数の足りない行も選ぶ（判定で使う）
  /** @param {any} spec @param {string[]} args - で始まるものを除いた引数 @param {boolean} [all] */
  function actOf(spec, args, all) {
    args = fullArgs(spec, args);
    const fit = (spec && spec.acts || []).filter((a) => a.words.every((w, k) => w === args[k]));
    return (all ? fit.sort((a, b) => b.words.length - a.words.length || a.need - b.need)[0] : fit.find((a) => a.need <= args.length)) || null;
  }

  // zsh の書き方として読むときだけ使う、同じ名前のコマンド。オプションなどが bash と違うもの
  const ZSH = new Map();
  /** @param {string} names @param {Record<string, any>} def */
  function addZsh(names, def) {
    const list = names.split(' ');
    const spec = build(list[0], def);
    spec.aliases = list.slice(1);
    for (const n of list) ZSH.set(n, spec);
  }

  // 説明が値だけの文になっているオプションの、値を入れる前の説明
  const BARE = {
    ports: 'ホストのポートをコンテナのポートにつなぐ（ホスト:コンテナ）',
    volume: 'ホストの場所やボリュームをコンテナの中につなげる（ホスト:コンテナ）',
    forward: '手元のポートへの接続を、つないだ先を通して転送する（手元のポート:相手:ポート）',
  };
  // 値を入れる前のオプションの説明。「組み立てる」の欄と、Tab キーでの補完で使う
  /** @param {any} opt */
  function descOf(opt) {
    const name = opt.arg ? opt.arg.name : '値';
    if (opt.desc === '{v}') return (opt.arg && BARE[opt.arg.kind]) || `${name}を指定する`;
    return opt.desc.replace(/ ?\{v\} ?/g, () => `〈${name}〉`);
  }

  // 一覧や補完に出す説明。zsh だけのコマンドには、そのことを書き足す
  /** @param {CommandSpec} spec */
  const sumOf = (spec) => (spec.zsh && !/zsh/.test(spec.sum) ? `${spec.sum}（zsh だけ）` : spec.sum);

  // 短い辞書（brief.js）に載せていないもののうち、エラーに決まった知らせの文しか出さないもの
  /** @type {Set<string>} */
  const QUIET = new Set();
  // python3.12 や gcc-13 のように、版の番号を付けた名前の、番号のない名前。番号を付けて入れることの多いものだけ
  const VERSIONED = /^(python|pypy|pip|pydoc|ruby|gem|irb|erb|rake|bundle|perl|php|phpize|lua|luac|node|go|gcc|g\+\+|cpp|gcov|gfortran|clang|clang\+\+|clang-format|clang-tidy|gdb|emacs|tclsh|wish|guile|julia|js|gnuplot|octave)-?\d+(?:\.\d+)*$/;
  /** @param {string} name @returns {string} */
  const unversioned = (name) => { const m = VERSIONED.exec(name); return m ? m[1] : name; };
  // 辞書にないコマンドの後ろに書いた言葉のうち、はじめの、コマンドの名前になっているもの。fakeroot cp f g の cp。なければ -1
  /** @param {string} name @param {any[]} words */
  function innerAt(name, words) {
    if (!/^[\w.+-]+$/.test(name) || COMMANDS.has(name) || COMMANDS.has(unversioned(name))) return -1;
    const k = words.findIndex((w) => !/^-|=/.test(w.value));
    return k >= 0 && !words[k].dynamic && k + 1 < words.length && MOVES.test(words[k].value.replace(/^.*\//, '')) ? k : -1;
  }
  // そのうち、ファイルを変えるか、中身を動かすもの
  const MOVES = /^(?:rm|cp|mv|ln|dd|tee|install|sed|awk|gawk|mawk|shred|truncate|tar|unzip|gzip|gunzip|chmod|chown|sh|bash|zsh|dash|ksh|python[\d.]*|perl|ruby|node|php|make|sudo|env|timeout|nohup|nice|xargs|find|mkfs(?:\.\w+)?|wipefs|eval)$/;
  // シェルの組み込みのコマンド。echo や [ は、同じ名前のプログラムもあるので、辞書では組み込みとして扱っていない。nvm は、シェルに読み込んで使う関数で、組み込みではない（辞書の func）
  const TWIN = new Set('[ echo false kill printf pwd test true which'.split(' '));
  /** @param {string} name */
  const isBuiltin = (name) => { const s = /** @type {any} */ (COMMANDS.get(name)); return TWIN.has(name) || Boolean(s && s.builtin && !s.func); };

  root.CommandDict = { isOpt, onlyTells, idleTell, OTHER_H, isBuiltin, onlyOne, TRIAL, trialOf, WRITES, writesOf, unversioned, COMMANDS, QUIET, CATEGORIES, descOf, sumOf, add, addSubs, addActs, addModes, addWords, addOps, addTail, addShort, subOf, actOf, opName, opValue, fullArgs, lackOp, failOf, extraArgs, idleOpt, unusedOpt, oneOutput, strangeOp, addZsh, parseArgs, ZSH, innerAt, get: (name) => COMMANDS.get(name) || null };
})(typeof window !== 'undefined' ? window : globalThis);
