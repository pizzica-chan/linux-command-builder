/*
 * 文字列やパイプで渡して動かすものの中身を調べて、注意を足す。
 *   echo "rm -rf /" | bash、c='rm -rf /'; bash -c "$c"、python3 -c "os.system('…')" など
 * 中身が分かるものは、同じように読んで、その注意を出す。分からないものは、分からないことを伝える。
 * 変数の値は途中で変わることがあるので、要約には使わず、注意だけに使う
 */
(function (root) {
  'use strict';

  /** @typedef {(level: string, node: any, message: string) => void} Add */

  const LOST = '動かす中身は、ここからは分かりません。何が動くかを、先に確かめてから動かしてください';
  const STDIN = '受け取った文字を、そのままコマンドとして動かします。先に、渡すほうだけを動かして、中身を確かめてください';
  const NET = 'ダウンロードしたものを、中身を見ずにそのまま実行します。先にファイルに保存して、中身を確かめてください';
  const REMOTE = 'ネットワークの先の相手が、このマシンでコマンドを動かせるようになります。相手と、することが分かっていないときは、動かさないでください';
  const DEEP = 4; // 中で動かすものを、たどる深さ
  const MANY = 200; // 1 回に調べる数
  const SHELL = /^(?:sh|bash|zsh|dash|ksh)$/;

  let depth = 0;
  let left = 0;
  /** @type {Map<string, { level: string, text: string }[]>} */
  let known = new Map();

  // 中身を読んで、その注意を返す。bash で動かすものとして読む
  /** @param {string} code */
  function warningsOf(code) {
    const has = known.get(code);
    if (has) return has;
    if (depth > DEEP || left <= 0 || code.length > 20000) return [{ level: 'caution', text: LOST }];
    left--;
    depth++;
    try {
      const list = root.CommandExplain.explain(code, {}).warnings.filter((/** @type {any} */ w) => w.level !== 'pitfall').map(({ level, text }) => ({ level, text }));
      known.set(code, list);
      return list;
    } finally { depth--; }
  }

  // 変数に入る値。スクリプトの中で決まるものだけを集める。lost は、決まらない値が入ることもあるか
  /** @param {any[]} commands */
  function valuesOf(commands) {
    /** @type {Map<string, { list: string[], lost: boolean }>} */
    const map = new Map();
    const get = (/** @type {string} */ name) => { if (!map.has(name)) map.set(name, { list: [], lost: false }); return map.get(name); };
    for (const { node, info } of commands) {
      const puts = [...(node.words.length ? [] : node.assigns), ...(/^(?:export|declare|typeset|local|readonly)$/.test(info.name || '') ? node.words.filter((/** @type {any} */ w) => w.assign) : [])];
      for (const a of puts) {
        const v = get(a.assign.name);
        const text = a.value.slice(a.value.indexOf('=') + 1);
        if (a.dynamic || a.assign.append || a.assign.index || a.parts.some((/** @type {any} */ p) => p.type === 'array')) v.lost = true;
        else if (!v.list.includes(text) && v.list.length < 5) v.list.push(text);
      }
      if (/^(?:read|mapfile|readarray|getopts)$/.test(info.name || '')) for (const o of info.operands) get(o.word.value).lost = true;
    }
    return map;
  }

  // 変数を、決まっている値に置き換えたもの。いくつかの値が入るときは、1 つずつ
  /** @param {string} text @param {ReturnType<typeof valuesOf>} values */
  function fill(text, values) {
    let list = [text];
    for (const name of new Set([...text.matchAll(/\$(?:(\w+)|\{(\w+)\})/g)].map((m) => m[1] || m[2]))) {
      const v = values.get(name);
      if (!v || !v.list.length) continue;
      const re = new RegExp(`\\$(?:${name}(?!\\w)|\\{${name}\\})`, 'g');
      list = list.flatMap((t) => v.list.map((x) => t.replace(re, () => x))).slice(0, 5);
    }
    return list;
  }
  // 全体が 1 つの変数か、$( ) の出力で、中身が決まらないか
  /** @param {string} text @param {ReturnType<typeof valuesOf>} values */
  function unclear(text, values) {
    const t = text.trim();
    if (/^\$\((?!\()[\s\S]*\)$|^`[^`]*`$/.test(t)) return true;
    const m = /^\$(?:(\w+|[@*])|\{([^}]*)\})$/.exec(t);
    if (!m) return false;
    const v = values.get(m[1] || m[2]);
    return !v || v.lost || !v.list.length;
  }

  // python3 -c や perl -e の、すぐ後ろに書いたプログラム。なければ null
  const CODE = { python: /^-[a-zA-Z]*c$/, perl: /^-[a-zA-Z]*[eE]$/, ruby: /^-[a-zA-Z]*e$/, node: /^(?:-[ep]|-pe|--eval|--print)$/, php: /^-r$/ };
  /** @param {string} name @param {any[]} words */
  function codeOf(name, words) {
    const own = CODE[/** @type {'python'} */ ((/^(python|perl|ruby|php|node)[\d.]*$/.exec(name) || [])[1])];
    const at = own ? words.findIndex((w) => own.test(w.value)) : -1;
    return at >= 0 && words[at + 1] ? words[at + 1] : null;
  }
  // その中で、ファイルを消すか、コマンドを動かすもの
  /** @param {string} name @param {string} code @param {(code: string) => void} run @param {(level: string, text: string) => void} say */
  function program(name, code, run, say) {
    // 文字列や、perl などの /…/ の中の言葉は、数えない
    const bare = (/^(?:perl|ruby|node)/.test(name) ? code.replace(/(^|[=(,~!\s])\/(?:\\.|[^/\n\\])+\//g, '$1 0') : code).replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''");
    if (/\b(?:rmtree|remove_tree|rm_rf|rm_r|remove_entry_secure|remove_dir)\b/.test(bare) || /\b(?:rmSync|rmdirSync|rm|rmdir)\s*\(/.test(bare) && /\brecursive\b/.test(code)) say('danger', 'ディレクトリを中身ごと消します。ごみ箱には入らず、元に戻せません');
    else if (/\b(?:unlink(?:Sync)?|rmSync|rmdir(?:Sync)?|removedirs)\b|\b(?:os|File|FileUtils)\.(?:remove|delete|rm)\b/.test(bare)) say('caution', '消したファイルはごみ箱に入らず、元に戻せません');
    let found = false;
    for (const m of code.matchAll(/\b(?:system|popen|exec(?:Sync)?|shell_exec|passthru|check_output|check_call|call|run|Popen|getoutput)\s*\(?\s*(?:(["'])((?:\\.|(?!\1)[^\\])*)\1|\[((?:\s*(?:"[^"]*"|'[^']*')\s*,?)+)\])/g)) {
      found = true;
      run(m[3] ? (m[3].match(/"[^"]*"|'[^']*'/g) || []).join(' ') : m[2].replace(/\\(["'])/g, '$1'));
    }
    if (!found && /\b(?:system|popen|execSync|shell_exec|passthru|check_output|check_call|Popen)\s*\(|\bsubprocess\.(?:run|call)\s*\(/.test(bare)) say('caution', LOST);
    if (/\bsocket\b/i.test(bare) && (/\b(?:dup2|pty|spawn)\b/.test(bare) || /\/bin\/(?:ba)?sh/.test(code))) say('danger', REMOTE);
  }

  // 書き換えると、マシンが動かなくなったり、入れなくなったりするファイル
  const VITAL = /^\/(?:etc\/(?:passwd|shadow|group|gshadow|fstab|crypttab|sudoers|ld\.so\.(?:preload|conf)|nsswitch\.conf|inittab|sudoers\.d\/.+|pam\.d\/.+|ssh\/sshd_config|default\/grub)|boot\/.+|(?:usr\/)?(?:lib\w*\/(?:.*\/)?(?:libc|ld-linux)[-.\w]*|s?bin\/(?:bash|sh|sudo|su|login|init|systemd|mount|ls|cp|mv|rm))|proc\/sysrq-trigger)$/;
  // 移すと、マシンが動かなくなるディレクトリ
  const VITAL_DIR = /^\/(?:\*|(?:bin|boot|dev|etc|lib|lib64|proc|root|run|sbin|sys|usr|var)(?:\/\*?)?)?$/;
  const vital = (/** @type {string} */ C) => `${C} は、システムが動くのに要るものです。書き間違えたり、なくなったりすると、ログインできなくなったり、起動しなくなったりします。先に控えを取ってください`;

  /** @param {{ commands: any[], asts: any[], src: string, add: Add, at: (c: any) => void, C: (s: string) => string }} x */
  function check({ commands, asts, src, add, at, C }) {
    // x=$(…) や、ファイルに書くもの、値を見せないコマンドに渡すものは、画面に出ない
    /** @type {Set<any> | null} */
    let caught = null;
    const shown = (/** @type {any} */ c) => {
      if (!caught) caught = caughtIn([...asts, ...commands.flatMap((x) => x.info.nested.filter((/** @type {any} */ n) => n.type === 'script').map((/** @type {any} */ n) => n.ast))]);
      const line = c.group.length ? c.group : [c];
      if (caught.has(c.node) || line.some((/** @type {any} */ g) => g.node.redirs.some((/** @type {any} */ r) => /^&?>/.test(r.op) && r.fd !== 2))) return false;
      return !c.next || line.length > 1 && /^(?:cat|tee|jq|yq|grep|awk|sed|cut|tr|head|tail|less|more|base64|python3?|column|sort)$/.test(line[line.length - 1].info.name || '');
    };
    const outer = !depth;
    if (outer) { left = MANY; known = new Map(); }
    /** @type {ReturnType<typeof valuesOf> | null} */
    let kept = null;
    const values = () => kept || (kept = valuesOf(commands));
    // 中身の注意を、node の所に出す
    const run = (/** @type {any} */ node, /** @type {string} */ code) => { if (code.trim()) for (const w of warningsOf(code)) add(w.level, node, w.text); };
    // 文字列を動かすもの。もとのまま読んだときの注意は、もう出ているので、変数を値に置き換えたものだけを調べる
    const runText = (/** @type {any} */ node, /** @type {string} */ text, /** @type {string} */ rest = '') => {
      for (const t of fill(text, values())) if (t !== text) run(node, t + rest);
      if (unclear(text, values())) add('caution', node, LOST);
    };
    const redirs = (/** @type {any[]} */ list) => {
      for (const r of list || []) {
        const t = r.target;
        if (!t || t.dynamic || !/>/.test(r.op) || !VITAL.test(t.value)) continue;
        add(/>>/.test(r.op) ? 'caution' : 'danger', r, vital(C(t.value)));
      }
    };
    // { …; } > /etc/passwd のように、まとまりに付いたもの
    if (/>[>|&]?\s*["']?\/(?:etc|boot|proc|usr|s?bin|lib)/.test(src)) blocksOf(asts, (n) => { at(null); redirs(n.redirs); });

    for (const c of commands) {
      const { node, info } = c;
      if (c.dead && !info.foreign || info.items.some((/** @type {any} */ i) => i.type === 'unknown' && /^--(?:help|version)$/.test(i.name))) continue;
      at(c);
      redirs(node.redirs);
      const name = info.name || '';
      const words = node.words.slice(1);
      const args = info.operands.map((/** @type {any} */ o) => o.word);
      const has = (/** @type {string[]} */ ...keys) => info.opts.some((/** @type {any} */ o) => keys.includes(o.key));
      const far = node.redirs.some((/** @type {any} */ r) => r.target && /^\/dev\/(?:tcp|udp)\//.test(r.target.value));

      // rm${IFS}-rf${IFS}/。囲まない $IFS は、空白と同じ区切りになる
      const ifs = /\$(?:IFS(?!\w)(?:\$\d)?|\{IFS\b[^}]*\})/g;
      if (node.words.some((/** @type {any} */ w) => w.parts.some((/** @type {any} */ p) => p.type === 'param' && p.name === 'IFS')) && !/(?:^|[\s;])IFS=/.test(src)) run(node, node.words.map((/** @type {any} */ w) => (w.quoted ? w.text : w.text.replace(ifs, ' '))).join(' '));

      // $c や $(curl …) のように、コマンドの名前の所に書いたもの
      const head = info.nameWord;
      if (head && !info.name && head.dynamic && !(c.parent && c.parent.info.nested.some((/** @type {any} */ n) => n.type === 'script' && whole(c.parent, n, node)))) {
        const only = head.parts.length === 1 && head.parts[0].type === 'double' ? head.parts[0].parts : head.parts;
        if (only.length === 1 && only[0].type === 'command' && only[0].body) {
          const cmds = only[0].body.items.flatMap((/** @type {any} */ i) => i.node.cmds);
          const inner = cmds.map((/** @type {any} */ x) => (x.words && x.words[0] ? x.words[0].value : ''));
          // if $(grep -q …) のように、何も出力しないもの
          const mute = cmds.every((/** @type {any} */ x) => (x.redirs || []).some((/** @type {any} */ r) => /^&?>/.test(r.op) && r.fd !== 2 && r.target && r.target.value === '/dev/null') || /grep$/.test(x.words && x.words[0] ? x.words[0].value : '') && x.words.some((/** @type {any} */ w) => /^(?:-[a-zA-Z]*q[a-zA-Z]*|--quiet|--silent)$/.test(w.value)));
          if (inner.some((/** @type {string} */ n) => /^(?:.*\/)?(?:curl|wget)$/.test(n))) add('danger', head, NET);
          else if (!mute && !/^(?:which|command|type|whence|readlink|realpath)$/.test(inner[0] || '')) add('caution', head, LOST);
        } else if (/^\$(?:\w+|\{\w+\})$/.test(head.text)) {
          const rest = node.words.slice(node.words.indexOf(head) + 1).map((/** @type {any} */ w) => ` ${w.text}`).join('');
          for (const t of fill(head.text, values())) if (t !== head.text) run(node, t + rest);
        }
      }

      // bash -c "$c"、ssh h "$c"、su -c "$c"
      if (!info.alias && name !== 'trap' && name !== 'eval') for (const n of info.nested) {
        if (n.type !== 'script' || !n.detached && !/\$/.test(src.slice(n.start, n.end))) continue;
        const w = words.filter((/** @type {any} */ x) => x.dynamic && x.start < n.end && x.end > n.start);
        // 取ってきたものを動かすことは、別に伝えている
        if (w.length !== 1 || /^\$\(\s*(?:curl|wget)\b[^|]*\)$/.test(w[0].value) && SHELL.test(name)) continue;
        // 一部だけが変数の "cd $dir && ls" も、値が分かれば調べる
        runText(w[0], w[0].value);
      }
      if (name === 'eval' && args.some((/** @type {any} */ w) => w.dynamic)) for (const t of fill(args.map((/** @type {any} */ w) => w.value).join(' '), values())) if (t !== args.map((/** @type {any} */ w) => w.value).join(' ')) run(node, t);

      // echo … | bash
      if (SHELL.test(name) && !has('-c') && (!args.length || args[0].value === '-' || has('-s')) && !node.redirs.some((/** @type {any} */ r) => /^<</.test(r.op) || r.op === '<')) stdin(c, node, add, run, values);
      // 端末のないシェルの入り口と出口を、ネットワークの相手につなぐもの
      if (SHELL.test(name) && (far || c.group.length > 1 && has('-i') && c.group.slice(c.group.findIndex((/** @type {any} */ g) => g.node === node) + 1).some((/** @type {any} */ g) => /^(?:nc|ncat|netcat|telnet)$/.test(g.info.name || '')))) add('danger', node, REMOTE);
      if (/^(?:nc|ncat|netcat)$/.test(name) && words.some((/** @type {any} */ w, /** @type {number} */ k) => /^-[a-zA-Z]*[ec]$|^--(?:sh-)?exec$/.test(w.value) && words[k + 1] && /(?:^|\/)(?:ba|z|da|k)?sh\b/.test(words[k + 1].value) || /^--(?:sh-)?exec=\S*(?:ba|z|da|k)?sh\b/.test(w.value))) add('danger', node, REMOTE);
      if (name === 'socat' && words.some((/** @type {any} */ w) => /^(?:exec|system):/i.test(w.value)) && words.some((/** @type {any} */ w) => /^(?:tcp|udp|openssl|ssl)/i.test(w.value))) add('danger', node, REMOTE);

      const code = codeOf(name, words);
      if (code) program(name, code.value, (t) => run(node, t), (level, text) => add(level, node, text));

      // 大事なファイルへの書き込みと、移動
      const fixed = args.filter((/** @type {any} */ w) => !w.dynamic);
      const last = args[args.length - 1];
      if (name === 'tee') for (const w of fixed) if (VITAL.test(w.value)) add(has('-a') ? 'caution' : 'danger', w, vital(C(w.value)));
      if (/^(?:cp|mv|install|ln)$/.test(name) && args.length > 1 && !last.dynamic && VITAL.test(last.value)) add('danger', last, vital(C(last.value)));
      if (name === 'mv' && args.length > 1) for (const w of args.slice(0, -1)) if (!w.dynamic && (VITAL.test(w.value) || VITAL_DIR.test(w.value) && (w.glob || !/\*/.test(w.value)))) add('danger', w, vital(C(w.value)));
      if ((name === 'rm' || name === 'truncate') && fixed.length) for (const w of fixed) if (VITAL.test(w.value)) add('danger', w, vital(C(w.value)));

      if (name === 'nft' && args[0] && args[0].value === 'flush' || name === 'ufw' && args[0] && /^(?:disable|reset)$/.test(args[0].value)) add('danger', node, '通信を止めるルールが効かなくなり、外からつながるようになることがあります。先に、今のルールの控えを取ってください');

      if (name === 'aws') root.AwsCheck.check(c, { add, C, shown: () => shown(c), run: (/** @type {any} */ o, /** @type {string | null} */ code) => { if (code === null) add('caution', o, LOST); else { run(o, code); if (unclear(code, values())) add('caution', o, LOST); } } });
    }
    at(null);
  }
  // 引数の丸ごとが、中のスクリプトの、この 1 つのコマンドになっているか。bash -c "$c" の $c は、外側で見る
  /** @param {any} parent @param {any} nested @param {any} node */
  const whole = (parent, nested, node) => nested.ast && nested.ast.items.length === 1 && nested.ast.items[0].node.cmds.length === 1 && nested.ast.items[0].node.cmds[0] === node && parent.node.words.some((/** @type {any} */ w) => w.dynamic && w.start < nested.end && w.end > nested.start);

  // パイプで受け取ったものを、シェルが動かすとき
  /** @param {any} c @param {any} node @param {Add} add @param {(node: any, code: string) => void} run @param {() => ReturnType<typeof valuesOf>} values */
  function stdin(c, node, add, run, values) {
    // sudo bash の bash のように、外側のコマンドが受け取っているとき。ssh の先のシェルも同じ
    let top = c;
    while (!top.prev && top.parent) top = top.parent;
    if (!top.prev) return;
    const before = top.group.slice(0, top.group.findIndex((/** @type {any} */ g) => g.node === top.node));
    if (before.some((/** @type {any} */ g) => /^(?:curl|wget)$/.test(g.info.name || ''))) { add('danger', node, NET); return; }
    const { info, node: from } = top.prev;
    const words = info.operands.map((/** @type {any} */ o) => o.word);
    let text = null;
    if (/^(?:echo|printf|print)$/.test(info.name || '') && words.length && !(info.name === 'printf' && /%/.test(words[0].value) && !/^%s(?:\\n)?$/.test(words[0].value))) {
      const list = info.name === 'printf' && /^%s/.test(words[0].value) ? words.slice(1) : info.name === 'printf' ? words.slice(0, 1) : words;
      text = list.map((/** @type {any} */ w) => w.value).join(' ').replace(/\\n/g, '\n');
    } else if (info.name === 'cat' && !words.length) {
      const doc = from.redirs.find((/** @type {any} */ r) => /^<<-?$/.test(r.op) && r.body);
      const here = from.redirs.find((/** @type {any} */ r) => r.op === '<<<' && r.target);
      text = doc ? doc.body.text : here ? here.target.value : null;
    }
    if (text === null) { add('caution', node, STDIN); return; }
    for (const t of fill(text, values())) run(node, t);
    if (unclear(text, values())) add('caution', node, LOST);
  }

  // $( ) の中で動くもの
  /** @param {any[]} asts */
  function caughtIn(asts) {
    const out = new Set();
    const seen = new Set();
    const go = (/** @type {any} */ n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'command' && n.body) root.ShellParse.eachSimple(n.body, (/** @type {any} */ s) => out.add(s));
      for (const v of Object.values(n)) go(v);
    };
    asts.forEach(go);
    return out;
  }
  /** @param {any[]} asts @param {(node: any) => void} fn */
  function blocksOf(asts, fn) {
    const seen = new Set();
    const go = (/** @type {any} */ n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type && n.type !== 'simple' && Array.isArray(n.redirs) && n.redirs.length) fn(n);
      for (const v of Object.values(n)) go(v);
    };
    asts.forEach(go);
  }

  root.CommandInnerRun = { check };
})(typeof window !== 'undefined' ? window : globalThis);
