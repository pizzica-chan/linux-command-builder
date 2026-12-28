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
  const FEED = '受け取った文字を、そのままプログラムとして動かします。先に、渡すほうだけを動かして、中身を確かめてください';
  const NET = 'ダウンロードしたものを、中身を見ずにそのまま実行します。先にファイルに保存して、中身を確かめてください';
  const REMOTE = 'ネットワークの先の相手が、このマシンでコマンドを動かせるようになります。相手と、することが分かっていないときは、動かさないでください';
  const KERNEL = '動いているカーネルの設定が、すぐに変わります。値を間違えると、通信や動作に影響することがあります。先に、今の値を cat で控えてください';
  const EMPTY = /^変数が空だと、\u0001"?(\$\{?\w+)/;
  const DEEP = 4; // 中で動かすものを、たどる深さ
  const MANY = 400; // 1 回に調べる数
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
    // ${x:+/} が空になり、消すものがない rm -rf だけになったもの。何も起きない
    if (/^\s*(?:sudo\s+)?rm(?:\s+-\S*)+\s*$/.test(code)) return [];
    if (depth > DEEP || left <= 0 || code.length > 20000) return [{ level: 'caution', text: LOST }];
    left--;
    depth++;
    try {
      const list = root.CommandExplain.explain(code, {}).warnings.filter((/** @type {any} */ w) => w.level !== 'pitfall').map(({ level, text }) => ({ level, text }));
      known.set(code, list);
      return list;
    } finally { depth--; }
  }

  // 全体が 1 つの変数か、$( ) の出力で、中身が決まらないか
  /** @param {string} text @param {any} c @param {any} values */
  function unclear(text, c, values) {
    const t = text.trim();
    if (/^\$\((?!\()[\s\S]*\)$|^`[^`]*`$/.test(t)) return true;
    const clear = values.clear(t, c);
    return clear === null ? /^\$(?:\w+|\{[^}]*\})$/.test(t) : !clear;
  }
  // 言葉の丸ごとが $( ) なら、その出力。書いてあるとおりに出力するものだけ。分からなければ null
  /** @param {any} w @param {any} c @param {any} values @returns {string[] | null} */
  function shownBy(w, c, values) {
    const body = w && w.parts ? root.VarValues.onlyCommand(w.parts) : null;
    return body && values.output(body, c);
  }

  // python3 -c や perl -e の、すぐ後ろに書いたプログラム。なければ null
  const CODE = { python: /^-[a-zA-Z]*c$/, perl: /^-[a-zA-Z]*[eE]$/, ruby: /^-[a-zA-Z]*e$/, node: /^(?:-[ep]|-pe|--eval|--print)$/, php: /^-r$/ };
  /** @param {string} name @param {any[]} words */
  function codeOf(name, words) {
    const own = CODE[/** @type {'python'} */ ((/^(python|perl|ruby|php|node)[\d.]*$/.exec(name) || [])[1])];
    const at = own ? words.findIndex((w) => own.test(w.value)) : -1;
    return at >= 0 && words[at + 1] ? words[at + 1] : null;
  }
  const LANG = /^(python|perl|ruby|node|php)[\d.]*$/;
  // 値を取らないオプション。これだけなら、プログラムを標準入力から読む
  const PLAIN = /^(?:--?|-[uBEIsSObq]+|-[wWT]|--no-warnings|--input-type=\w+)$/;
  // コメントを消したものと、さらに文字列の中身を伏せたもの。長さは変えない
  /** @param {string} name @param {string} code */
  function strip(name, code) {
    const hide = (/** @type {string} */ s, ch = ' ') => s.replace(/[^\n]/g, ch);
    // perl や awk などの /…/ の中の言葉や引用符は、数えない
    const regex = /^(?:perl|ruby|node|awk)/.test(name) ? '|(?<=(?:^|[=(,~!;{}&|]|\\b(?:if|unless|while|until|and|or|not|split|grep|return|case))\\s*)\\/(?![/*])(?:\\\\.|\\[[^\\]\\n]*\\]|[^/\\n\\\\])+\\/' : '';
    const note = /^(?:node|php)/.test(name) ? `|(?<![\\\\:/])\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/${/^php/.test(name) ? '|(?<!\\S)#[^\\n]*' : ''}` : '|(?<![^\\s;{}])#[^\\n]*';
    const re = new RegExp(`'{3}[\\s\\S]*?'{3}|"{3}[\\s\\S]*?"{3}|'(?:\\\\[\\s\\S]|[^'\\\\])*'|"(?:\\\\[\\s\\S]|[^"\\\\])*"${regex}${note}`, 'g');
    const isText = (/** @type {string} */ m) => /^["']/.test(m);
    return {
      text: code.replace(re, (m) => (isText(m) ? m : hide(m))),
      bare: code.replace(re, (m) => (isText(m) ? m[0] + hide(m.slice(1, -1), '\u0004') + m[0] : hide(m))),
    };
  }
  const plain = (/** @type {string} */ s) => s.slice(1, -1).replace(/\\n/g, '\n').replace(/\\(["'\\])/g, '$1');
  const TEXT = `(?:"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')`;
  const quote = (/** @type {string} */ w) => (/^[\w./=:@%+,-]+$/.test(w) ? w : `'${w.replace(/'/g, "'\\''")}'`);
  // ("rm -rf /")、(["rm", "-rf", d])、("rm", "-rf", "/") を、コマンドの行にする。文字列でないものは、中身の分からない変数とみなす。読めなければ null
  /** @param {string} rest @param {boolean} paren */
  function given(rest, paren) {
    const one = new RegExp(`^${TEXT}(?=\\s*(?:[);\\n}]|,\\s*(?:\\w+\\s*=|\\{|function|\\()|$))`).exec(rest);
    if (one) return plain(one[0]);
    const m = new RegExp(`^([[(]?)\\s*((?:${TEXT}|[\\w.$@]+)(?:\\s*,\\s*(?:${TEXT}|[\\w.$@]+(?!\\s*[=(\\w])))*)\\s*,?\\s*(?:[\\])},;\\n]|$)`).exec(rest);
    if (!m || !m[1] && !paren) return null;
    const items = m[2].match(new RegExp(`${TEXT}|[^\\s,]+`, 'g')) || [];
    if (!/^["']/.test(items[0] || '')) return null;
    return items.map((t) => (/^["']/.test(t) ? quote(plain(t)) : '"$_v"')).join(' ');
  }
  // 関数を呼ぶ所と、はじめの値。値が文字列だけなら list に入れる。[ ] の一覧と、並べた文字列は、つなぐ
  /** @param {{ text: string, bare: string }} code @param {string} names @param {boolean} [loose] かっこを書かずに並べてよいか（perl と ruby） */
  function callsOf(code, names, loose = false) {
    /** @type {{ value: string | null, rest: string, at: number }[]} */
    const out = [];
    for (const m of code.bare.matchAll(new RegExp(`(?<![\\w$])(?:${names})(?!\\w)\\s*\\(?\\s*`, 'g'))) {
      const at = m.index + m[0].length;
      if (!/\(\s*$/.test(m[0]) && !/^["']/.test(code.bare.slice(at))) continue;
      const rest = code.text.slice(at);
      out.push({ value: given(rest, loose || at - 1 >= 0 && /\($/.test(code.bare.slice(0, at).trimEnd())), rest, at });
    }
    return out;
  }
  // その中で、ファイルを消すか、コマンドを動かすもの
  /** @param {string} name @param {string} source @param {(code: string) => void} run @param {(level: string, text: string) => void} say @param {number} [deep] */
  function program(name, source, run, say, deep = 0) {
    if (source.length > 20000 || deep > DEEP) return;
    // 変数を入れない `…` は、"…" と同じ
    const code = strip(name, name.startsWith('node') ? source.replace(/`([^`$\\"'\n]*)`/g, '"$1"') : source);
    const { bare } = code;
    if (/\b(?:rmtree|remove_tree|rm_rf|rm_r|remove_entry_secure|remove_dir)\b/.test(bare) || /\b(?:rmSync|rmdirSync|rm|rmdir)\s*\(/.test(bare) && /\brecursive\b/.test(bare)) say('danger', 'ディレクトリを中身ごと消します。ごみ箱には入らず、元に戻せません');
    else if (/\b(?:unlink(?:Sync)?|rmSync|rmdir(?:Sync)?|removedirs)\b|\b(?:os|File|FileUtils)\.(?:remove|delete|rm)\b/.test(bare)) say('caution', '消したファイルはごみ箱に入らず、元に戻せません');
    const python = /^python/.test(name);
    let lost = false;
    for (const x of callsOf(code, `system|popen\\d?|shell_exec|passthru|proc_open|check_output|check_call|Popen|getoutput|getstatusoutput|execSync|(?:subprocess\\.)(?:run|call)${python ? '' : '|exec'}`, /^(?:perl|ruby)/.test(name))) {
      if (x.value !== null) run(x.value);
      // db.exec(…) や re.exec(…) のように、コマンドではないもの
      else if (!/^\s*\)/.test(x.rest) && !(/[.>]\s*(?:exec)\s*\(\s*$/.test(bare.slice(0, x.at)) && !childExec(name, code.text.slice(0, x.at), code.text)) && !(name === 'node' && /\bexec\s*\(\s*$/.test(bare.slice(0, x.at)) && !/child_process/.test(source))) lost = true;
    }
    // os.execv('/bin/rm', ['rm', '-rf', '/']) と、spawn('rm', ['-rf', '/'])。先に、動かすもの、次に、渡すものを書く
    for (const m of code.text.matchAll(new RegExp(`(?<![\\w$])(?:(os\\.(?:exec|(?:posix_)?spawn)[a-z]*\\((?:\\s*os\\.P_\\w+\\s*,)?)|(?:spawn|execFile)(?:Sync)?\\()\\s*(${TEXT})\\s*(?:,\\s*([\\s\\S]*))?`, 'g'))) {
      if (bare[m.index] !== code.text[m.index]) continue;
      const args = m[3] ? given(m[3], true) : '';
      run(`${quote(plain(m[2]))} ${m[1] ? (args || '').replace(/^\S+\s*/, '') : args || ''}`);
    }
    if (/(?<![\w$])os\.(?:exec|(?:posix_)?spawn)[a-z]*\(\s*[A-Za-z_](?!s\.P_)/.test(bare)) lost = true;
    // perl の system $cmd と、ruby の system cmd。かっこを書かないもの
    if (/^perl/.test(name) && /(?<![\w$@%&.:>])(?:system|exec)\s+(?!@ARGV\b)[$@]\w/.test(bare) || /^ruby/.test(name) && /(?<![\w$@.:])(?:system|exec)[ \t]+(?!(?:if|unless|or|and|do|rescue)\b)[@$]?[a-z_]\w*[ \t]*(?:$|[;\n}])/.test(bare)) lost = true;
    // `…`、qx(…)、%x(…)。中の変数は、中身の分からないものとみなす
    if (/^(?:perl|ruby|php)/.test(name)) for (const m of bare.matchAll(/`(?:\\[\s\S]|[^`\\])*`|(?<![\w$@%&])(?:qx|%x)\s*(?:\([^()]*\)|\{(?:[^{}]|\{[^{}]*\})*\}|\[[^\[\]]*\]|([\/|!])[^\/|!]*\1)/g)) {
      const whole = code.text.slice(m.index, m.index + m[0].length);
      const own = whole.replace(/^(?:`|(?:qx|%x)\s*.)|.$/g, '').replace(/#\{[^{}]*\}|\{\$[^{}]*\}|\$\{\w+\}|(?<!\\)[$@][A-Za-z_]\w*/g, '$_v');
      if (/^\s*"?\$_v"?\s*$/.test(own)) lost = true; else run(own);
    }
    // 文字列を、もう一度プログラムとして動かすもの
    for (const x of callsOf(code, python ? '(?<!\\.)(?:eval|exec)' : name === 'node' ? '(?<!\\.)eval|new Function' : '(?<!\\.)eval')) {
      if (x.value !== null) program(name, x.value, run, say, deep + 1); else if (!/^\s*\)/.test(x.rest)) lost = true;
    }
    if (/^(?:perl|ruby)/.test(name) && /(?<![\w.$])eval\s+[$@]?\w/.test(bare)) lost = true;
    if (lost) say('caution', LOST);
    if (/\bsocket\b/i.test(bare) && (/\b(?:dup2|pty|spawn)\b/.test(bare) || /\/bin\/(?:ba)?sh/.test(code.text))) say('danger', REMOTE);
    for (const [path, more] of written(code)) if (VITAL.test(tidy(path))) say(more ? 'caution' : 'danger', vital(root.CommandValues.C(tidy(path))));
  }
  // require('child_process').exec( と、cp = require('child_process') のあとの cp.exec( か
  /** @param {string} name @param {string} before @param {string} all */
  function childExec(name, before, all) {
    if (name !== 'node') return false;
    if (/require\(\s*["'](?:node:)?child_process["']\s*\)\s*\.\s*exec\s*\(\s*$/.test(before)) return true;
    const own = /(\w+)\s*\.\s*exec\s*\(\s*$/.exec(before);
    return Boolean(own && new RegExp(`(?<![\\w$])${own[1]}\\s*=\\s*require\\(\\s*["'](?:node:)?child_process["']|\\bimport\\s+(?:\\*\\s*as\\s+)?${own[1]}\\s+from\\s*["'](?:node:)?child_process["']`).test(all));
  }
  // プログラムの中で書き換えるファイル。後ろは、書き足すだけか
  /** @param {{ text: string, bare: string }} code @returns {[string, boolean][]} */
  function written(code) {
    /** @type {[string, boolean][]} */
    const out = [];
    const each = (/** @type {string} */ re, /** @type {(m: RegExpMatchArray) => void} */ fn) => { for (const m of code.text.matchAll(new RegExp(re, 'g'))) if (code.bare[m.index] === code.text[m.index]) fn(m); };
    if (!/["'][<>+\s]*\//.test(code.text)) return out;
    each(`\\bopen\\w*\\s*\\(\\s*(${TEXT})\\s*,\\s*(?:mode\\s*=\\s*)?["']([rwaxbt+]+)["']`, (m) => { if (/[wax+]/.test(m[2])) out.push([plain(m[1]), /a/.test(m[2])]); });
    each(`\\b(?:write\\w*|append\\w*|file_put_contents|createWriteStream|truncate\\w*|unlink\\w*|remove|delete|rm\\w*)\\s*\\(\\s*(${TEXT})`, (m) => out.push([plain(m[1]), /^append/.test(m[0])]));
    each(`\\b(?:copy\\w*|cp|rename\\w*|move|mv|replace)\\s*\\([^()]*,\\s*(${TEXT})\\s*\\)`, (m) => out.push([plain(m[1]), false]));
    each(`\\bPath\\s*\\(\\s*(${TEXT})\\s*\\)\\s*\\.\\s*(?:write_\\w+|unlink|rename|replace)`, (m) => out.push([plain(m[1]), false]));
    // perl の open(F, '>', 'a') と open(F, '>a')
    each(`\\bopen\\b[^;]*?,\\s*["'](\\+?>>?)\\s*(?:["']\\s*,\\s*["'])?([^"']+)["']`, (m) => out.push([m[2], m[1] === '>>']));
    return out;
  }
  // awk の system("…")、"…" | getline、print | "…"、print > "…"
  /** @param {string} source @param {(code: string) => void} run @param {(level: string, text: string) => void} say */
  function awk(source, run, say) {
    const code = strip('awk', source);
    const { bare, text } = code;
    // "rm " $1 のような、つないだもの。文字列のほかは、中身の分からない変数とみなす
    /** @type {Set<string>} */
    const done = new Set();
    const joined = (/** @type {number} */ from, /** @type {number} */ to, again = false) => {
      const part = text.slice(from, to).trim();
      if (done.has(part) || done.size > MANY) return;
      done.add(part);
      // cmd = "date"; cmd | getline のように、変数に入れてあるもの
      if (/^\w+$/.test(part) && !again) {
        const puts = [...bare.matchAll(new RegExp(`(?<![\\w$])${part}\\s*=(?![=~])\\s*([^;\\n}]*)`, 'g'))];
        for (const m of puts) joined(m.index + m[0].length - m[1].length, m.index + m[0].length, true);
        if (puts.length) return;
      }
      if (!/^\(*\s*"/.test(part)) { if (part) say('caution', LOST); return; }
      run(part.replace(/^\(+|\)+$/g, '').replace(/"((?:\\.|[^"\\])*)"|[^"]+/g, (m, s) => (s !== undefined ? plain(m) : m.trim() ? '$_v' : '')));
    };
    for (const m of bare.matchAll(/\bsystem\s*\(/g)) {
      const from = m.index + m[0].length;
      let deep = 1;
      let to = from;
      for (; to < bare.length; to++) if (bare[to] === '(') deep++; else if (bare[to] === ')' && !--deep) break;
      joined(from, to);
    }
    for (const m of bare.matchAll(/([^;{}\n|]*)\|&?\s*getline\b/g)) {
      // while (("ls" | getline x) > 0) の、始まりのかっこの後ろから
      let from = m.index + m[1].length;
      for (let deep = 0; from > m.index; from--) { const ch = bare[from - 1]; if (ch === ')') deep++; else if (ch === '(' && --deep < 0) break; }
      joined(from, m.index + m[1].length);
    }
    for (const m of bare.matchAll(/\bprintf?\b[^;{}\n|]*\|&?\s*("\u0004*")/g)) {
      const to = plain(text.slice(m.index + m[0].length - m[1].length, m.index + m[0].length));
      if (SHELL.test(to.trim().replace(/^.*\//, ''))) say('caution', STDIN); else run(to);
    }
    for (const m of bare.matchAll(/\bprintf?\b[^;{}\n|>]*(>>?)\s*("\u0004*")/g)) {
      const to = tidy(plain(text.slice(m.index + m[0].length - m[2].length, m.index + m[0].length)));
      if (VITAL.test(to)) say(m[1] === '>>' ? 'caution' : 'danger', vital(root.CommandValues.C(to)));
    }
  }

  // 書き換えると、マシンが動かなくなったり、入れなくなったりするファイル
  const VITAL = /^\/(?:etc\/(?:passwd|shadow|group|gshadow|fstab|crypttab|sudoers|ld\.so\.(?:preload|conf)|nsswitch\.conf|inittab|sudoers\.d\/.+|ssh\/sshd_config\.d\/.+|pam\.d\/.+|ssh\/sshd_config|default\/grub)|boot\/.+|(?:usr\/)?(?:lib\w*\/(?:.*\/)?(?:libc|ld-linux)[-.\w]*|s?bin\/(?:bash|sh|sudo|su|login|init|systemd|mount|ls|cp|mv|rm))|proc\/sysrq-trigger)$/;
  // 移すと、マシンが動かなくなるディレクトリ
  const VITAL_DIR = /^\/(?:\*|(?:bin|boot|dev|etc|lib|lib64|proc|root|run|sbin|sys|usr|usr\/(?:bin|sbin|lib|lib64)|var)(?:\/\*?)?)?$/;
  // 誰でも読めないと困り、誰でも書けると危ないディレクトリ
  const ENTRY = /^\/(?:(?:bin|sbin|etc|lib|lib64|usr|usr\/(?:bin|sbin|lib|lib64|local|local\/bin)|var)\/?)?$/;
  const vital = (/** @type {string} */ C) => `${C} は、システムが動くのに要るものです。書き間違えたり、なくなったりすると、ログインできなくなったり、起動しなくなったりします。先に控えを取ってください`;

  const OWNER = (/** @type {string} */ C) => `${C} は、システムが動くのに要るものです。持ち主や権限を間違えると、ログインや sudo ができなくなったり、ほかの人に中身を見られたり書き換えられたりします。今の持ち主と権限を、先に控えてください`;
  // だれでも読めないと、ログインやほとんどのコマンドが動かなくなるもの
  const PUBLIC = /^\/(?:etc\/(?:passwd|group|nsswitch\.conf|ld\.so\.(?:preload|conf))|(?:usr\/)?(?:lib\w*\/.*|s?bin\/(?:bash|sh|ls|cp|mv|rm)))$/;
  // 大事なファイルのあるディレクトリ。ここに展開すると、同じ名前のものが置き換わる
  const VITAL_HOME = /^\/(?:(?:etc|usr|boot|bin|sbin|lib|lib64|usr\/(?:bin|sbin|lib|lib64)|etc\/(?:pam\.d|ssh|sudoers\.d|default))\/?)?$/;
  // 丸ごと書き換えると、ほかの人や、ほかのプログラムが書いた行も消えるもの
  const SHARED = /^(?:\/etc\/(?:hosts|crontab|exports|environment|profile)|\/var\/spool\/cron\/(?:crontabs\/)?[^\/]+|(?:~|\/root|\/home\/[^\/]+|\$HOME|\$\{HOME\})\/\.ssh\/authorized_keys)$/;
  // ほかの人が書けると、SSH のサーバーが鍵を使わなくなるもの（sshd_config の StrictModes）。1 つ目は、ホームディレクトリ
  const LOGIN = /^(~|\/root|\/home\/[^\/]+|\$HOME|\$\{HOME\})(?:\/|\/\.ssh\/?|\/\.ssh\/authorized_keys)?$/;
  const UNKNOWN = /^\$(?:\w+|\{[^{}]*\})$/; // 丸ごと 1 つの変数
  const EDIT = 'sed の e は、文字をそのままコマンドとして動かします。何が動くかは、読み込む中身で変わります。先に e を付けずに動かして、確かめてください';
  // その権限にすると、ほかの人が書けるか、中身を読まれるか、要る人が読めなくなるか
  /** @param {string} mode @param {string} path */
  function wrongMode(mode, path) {
    const secret = /^\/etc\/(?:g?shadow|sudoers)/.test(path);
    if (/^[0-7]+$/.test(mode)) {
      const n = parseInt(mode, 8);
      return Boolean(n & 0o22) || secret && Boolean(n & 4) || !(n & 0o400) && !/shadow/.test(path) || PUBLIC.test(path) && !(n & 4);
    }
    return mode.split(',').some((part) => [...part.matchAll(/([ugoa]*)((?:[-+=][rwxXstugo]*)+)/g)].some(([, who, acts]) => [...acts.matchAll(/([-+=])([rwxXstugo]*)/g)].some(([, op, bits]) => {
      // だれかを書かない +w は、umask の分が除かれて、ふつうは持ち主だけになる
      if (op !== '-' && /w/.test(bits) && /[goa]/.test(who)) return true;
      if (op !== '-' && /r/.test(bits) && secret && (!who || /[oa]/.test(who))) return true;
      return PUBLIC.test(path) && (!who || /[oa]/.test(who)) && (op === '-' ? /r/.test(bits) : op === '=' && !/[rugo]/.test(bits));
    })));
  }
  // /etc//passwd や /etc/./passwd や /etc/../etc/passwd を、/etc/passwd にそろえる
  /** @param {string} path */
  function tidy(path) {
    if (!/^\//.test(path) || !/\/\/|\/\.\.?(?:\/|$)/.test(path)) return path;
    /** @type {string[]} */
    const out = [];
    for (const p of path.split('/')) if (p === '..') out.pop(); else if (p && p !== '.') out.push(p);
    return `/${out.join('/')}${/\/\.{0,2}$/.test(path) && out.length ? '/' : ''}`;
  }

  /** @param {{ commands: any[], asts: any[], src: string, add: Add, at: (c: any) => void, C: (s: string) => string, values: () => any }} x values は、変数の値を調べるもの */
  function check({ commands, asts, src, add, at, C, values }) {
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
    // 中身の注意を、node の所に出す
    // c="rm -rf $x/"; $c の $x が空だと困るのは、c に入れるとき
    const run = (/** @type {any} */ node, /** @type {string} */ code) => { if (code.trim()) for (const w of warningsOf(code)) { const m = EMPTY.exec(w.text); add(w.level, node, m && !String(node.text || src.slice(node.start, node.end)).includes(m[1]) ? w.text.replace(EMPTY, (t) => `値を入れるときに${t}`) : w.text); } };
    // 文字列を動かすもの。もとのまま読んだときの注意は、もう出ているので、変数を値に置き換えたものだけを調べる
    const runText = (/** @type {any} */ c, /** @type {any} */ node, /** @type {string} */ text, /** @type {string} */ rest = '') => {
      const said = shownBy(node, c, values());
      if (said) { for (const t of said) run(node, t + rest); return; }
      // bash -c "${a[@]}" が動かすのは、1 つ目の要素だけ
      const first = SHELL.test(c.info.name || '') && /^"/.test(node.text || '') ? values().first(text, c) : null;
      if (first) { for (const t of first.list) run(node, t + rest); if (first.lost || !first.list.length && !first.none) add('caution', node, LOST); return; }
      for (const t of values().fill(text, c)) if (t !== text) run(node, t + rest);
      if (unclear(text, c, values())) add('caution', node, LOST);
    };
    // その言葉が表すファイル。変数は、値が決まっているときだけ
    const paths = (/** @type {any} */ c, /** @type {any} */ w) => (!w.dynamic ? [tidy(w.value)] : !c ? [] : values().texts(w, c).map(tidy));
    // 大事なファイルなら、注意を出す
    const guard = (/** @type {any} */ c, /** @type {any} */ w, /** @type {string} */ level, tell = vital) => { for (const p of paths(c, w)) if (VITAL.test(p)) { add(level, w, tell(C(p))); return; } };
    // /etc/hosts のように、ほかの人やプログラムが書いた行も入っているものを、丸ごと置き換えるとき
    const all = (/** @type {any} */ c, /** @type {any} */ w, how = 'が丸ごと置き換わり') => { const own = [w.value, ...paths(c, w)].find((p) => SHARED.test(p)); if (own) add('caution', w, `${C(own)} ${how}、ほかの人やプログラムが書いた行${how.startsWith('の') ? 'もなくなります' : 'は消えます'}。先に控えを取ってください`); };
    const redirs = (/** @type {any[]} */ list, /** @type {any} */ c = null) => {
      for (const r of list || []) {
        const t = r.target;
        const hit = t && /[>]/.test(r.op) && paths(c, t).find((/** @type {string} */ p) => VITAL.test(p));
        const kernel = t && />/.test(r.op) && paths(c, t).find((/** @type {string} */ p) => /^\/proc\/sys\/(?!vm\/drop_caches$)./.test(p));
        if (kernel) add('caution', r, KERNEL);
        if (hit) add(/>>/.test(r.op) ? 'caution' : 'danger', r, vital(C(hit)));
        const own = t && /^&?>\|?$/.test(r.op) && r.fd !== 2 && [t.value, ...paths(c, t)].find((/** @type {string} */ p) => SHARED.test(p));
        if (own) add('caution', r, `${C(own)} の今の中身は、すべて消えます。行を足すだけなら ${C('>>')} を使ってください。書き換えるなら、先に控えを取ってください`);
      }
    };
    // { …; } > /etc/passwd のように、まとまりに付いたもの
    if (/>[>|&]?\s*["']?\//.test(src)) blocksOf(asts, (n) => { at(null); redirs(n.redirs); });

    for (const c of commands) {
      const { node, info } = c;
      if (c.dead && !info.foreign || info.items.some((/** @type {any} */ i) => i.type === 'unknown' && /^--(?:help|version)$/.test(i.name))) continue;
      at(c);
      if (root.ShellParse.isDry(info)) continue; // 文法を調べるだけ
      redirs(node.redirs, c);
      const name = info.name || '';
      const words = node.words.slice(1);
      const args = info.operands.map((/** @type {any} */ o) => o.word);
      const has = (/** @type {string[]} */ ...keys) => info.opts.some((/** @type {any} */ o) => keys.includes(o.key));
      const far = node.redirs.some((/** @type {any} */ r) => r.target && /^\/dev\/(?:tcp|udp)\//.test(r.target.value));

      // rm${IFS}-rf${IFS}/。囲まない $IFS は、空白と同じ区切りになる
      const ifs = /\$(?:IFS(?!\w)(?:\$\d)?|\{IFS\b[^}]*\})/g;
      if (node.words.some((/** @type {any} */ w) => w.parts.some((/** @type {any} */ p) => p.type === 'param' && p.name === 'IFS')) && !/(?:^|[\s;])IFS=/.test(src)) run(node, node.words.map((/** @type {any} */ w) => (w.quoted ? w.text : w.text.replace(ifs, ' '))).join(' '));

      // ${c@P} は、値の中の $( ) を動かす
      for (const w of [...node.words, ...node.assigns]) for (const m of w.dynamic && w.value.includes('@P}') ? w.value.matchAll(/\$\{([A-Za-z_]\w*(?:\[[^\]]*\])?)@P\}/g) : []) {
        for (const t of values().fill(`\${${m[1]}}`, c)) for (const b of t.matchAll(/\$\(((?:[^()]|\([^()]*\))*)\)|`([^`]*)`/g)) run(node, b[1] || b[2] || '');
      }

      // busybox rm は、rm と同じ
      if (name === 'busybox' && words[0] && /^[a-z]\w*$/.test(words[0].value)) run(node, words.map((/** @type {any} */ w) => w.text).join(' '));

      // $c や $(curl …) のように、コマンドの名前の所に書いたもの
      const head = info.nameWord;
      if (head && !info.name && head.dynamic && !(c.parent && c.parent.info.nested.some((/** @type {any} */ n) => n.type === 'script' && whole(c.parent, n, node)))) {
        const only = head.parts.length === 1 && head.parts[0].type === 'double' ? head.parts[0].parts : head.parts;
        if (only.length === 1 && only[0].type === 'command' && only[0].body) {
          // 出力するのは、パイプの最後のコマンドだけ
          const cmds = only[0].body.items.flatMap((/** @type {any} */ i) => i.node.cmds);
          const ends = only[0].body.items.map((/** @type {any} */ i) => i.node.cmds[i.node.cmds.length - 1]);
          const nameOf = (/** @type {any} */ x) => (x.words && x.words[0] ? x.words[0].value : '');
          const inner = cmds.map(nameOf);
          // if $(grep -q …) のように、何も出力しないもの
          const mute = ends.every((/** @type {any} */ x) => (x.redirs || []).some((/** @type {any} */ r) => /^&?>/.test(r.op) && r.fd !== 2 && r.target && r.target.value === '/dev/null') || /^(?:true|:|false)$/.test(nameOf(x)) || /grep$/.test(nameOf(x)) && x.words.some((/** @type {any} */ w) => /^(?:-[a-zA-Z]*q[a-zA-Z]*|--quiet|--silent)$/.test(w.value)));
          const rest = node.words.slice(node.words.indexOf(head) + 1).map((/** @type {any} */ w) => w.text).join(' ');
          // $(which rm) -rf / は、rm -rf / と同じ
          const found = cmds.length === 1 && /^(?:which|command|type|whence)$/.test(inner[0]) ? cmds[0].words.slice(1).filter((/** @type {any} */ w) => !w.value.startsWith('-')) : [];
          // $(echo rm) -rf a は、rm -rf a と同じ
          const told = values().output(only[0].body, c);
          if (inner.some((/** @type {string} */ n) => /^(?:.*\/)?(?:curl|wget)$/.test(n))) add('danger', head, NET);
          else if (told) for (const t of told) run(node, `${t.replace(/\n+$/, '')} ${rest}`);
          else if (mute) run(node, rest);
          else if (found.length === 1 && !found[0].dynamic) run(node, `${found[0].text} ${rest}`);
          else if (!/^(?:which|command|type|whence|readlink|realpath)$/.test(inner[0] || '')) add('caution', head, LOST);
        } else if (only.some((/** @type {any} */ p) => p.type === 'param') && only.every((/** @type {any} */ p) => /^(?:param|text)$/.test(p.type))) {
          const own = head.value;
          const id = own.replace(/^\$\{?|\}$/g, '');
          // "$c" は、値に空白があっても、1 つの名前になる。"${a[@]}" と "$@" は、いくつかの言葉になる
          const one = head.text.startsWith('"') && !(only.length === 1 && (only[0].name === '@' || /^\[@/.test(only[0].index || '')));
          const name = one ? quote : (/** @type {string} */ v) => v;
          // while read -r f; do "$f"; done は、並んだファイルを動かすだけなので、伝えない
          const from = only.length === 1 ? values().look(only[0].name, c) : null;
          const fed = from && from.lost && from.fed;
          if (fed === 'file' || !one && fed) add('caution', head, fed === 'file' ? LOST : STDIN);
          const rest = node.words.slice(node.words.indexOf(head) + 1).map((/** @type {any} */ w) => ` ${w.text}`).join('');
          // bash -c '$1' _ 'rm -rf a' は、後ろに書いた 'rm -rf a' を動かす
          const outside = c.parent && SHELL.test(c.parent.info.name || '') ? c.parent.node.words : [];
          const at = /^[1-9]$/.test(id) ? outside.findIndex((/** @type {any} */ w) => w.quoted && !w.dynamic && w.value.includes(own)) : -1;
          const passed = at >= 0 && outside[at + 1 + Number(id)];
          if (passed && !passed.dynamic) run(node, name(passed.value) + rest);
          // bash -c '$c' のように、そのまま渡したものは、子のシェルに渡る変数だけが見える
          const up = /^[A-Za-z_]\w*$/.test(id) && c.parent && SHELL.test(c.parent.info.name || '') && c.parent.node.words.some((/** @type {any} */ w) => w.quoted && !w.dynamic && w.value.includes(own) && !new RegExp(`(?<!\\$\\{?)\\b${id}\\b`).test(w.value)) ? c.parent.node.assigns : null;
          const put = up && up.find((/** @type {any} */ a) => a.assign.name === id && !a.assign.append && !a.dynamic);
          if (put) run(node, put.value.slice(put.assign.valueStart - put.start) + rest);
          if (up && !/\bexport\b|\b(?:declare|typeset)\s+-\w*x|\bset\s+(?:-\w*a|-o\s+allexport)/.test(src)) continue;
          // $a $b / の $b も、値が分かれば置き換える
          const rests = values().fill(rest, c, true);
          // r${x} -rf / のように、文字とつないだものは、値がすべて分かるときだけ
          if (one) for (const t of values().unsaid(own, c)) run(node, `"${t}"${rest}`);
          for (const t of values().fill(own, c, !one)) if (t !== own && !/^(?!\$\()\S*\$(?!HOME\b)/.test(t) && (only.length === 1 || !/\$/.test(t))) for (const r of rests) run(node, name(t) + r);
        } else if (only.some((/** @type {any} */ p) => p.type === 'command') && only.every((/** @type {any} */ p) => /^(?:param|text|command|arith)$/.test(p.type))) {
          // r$(echo m) -rf / は、rm -rf / と同じ。$(brew --prefix)/bin/x のように、場所を書いたものは、伝えない
          const rests = values().fill(node.words.slice(node.words.indexOf(head) + 1).map((/** @type {any} */ w) => ` ${w.text}`).join(''), c, true);
          for (const { text, known } of values().joined(head, c)) {
            if (known) for (const r of rests) run(node, (head.text.startsWith('"') ? quote(text) : text) + r);
            else if (!text.replace(/\$\([\s\S]*\)|`[^`]*`/g, '').includes('/') && root.VarValues.reads(head.parts)) add('caution', head, LOST);
          }
        }
      }

      // bash -c "$c"、ssh h "$c"、su -c "$c"
      if (!info.alias && name !== 'trap' && name !== 'eval') for (const n of info.nested) {
        if (n.type !== 'script' || !n.detached && !/\$/.test(src.slice(n.start, n.end))) continue;
        const w = words.filter((/** @type {any} */ x) => x.dynamic && x.start < n.end && x.end > n.start);
        // 取ってきたものを動かすことは、別に伝えている
        if (w.length !== 1 || /^\$\(\s*(?:curl|wget)\b[^|]*\)$/.test(w[0].value) && SHELL.test(name)) continue;
        // 一部だけが変数の "cd $dir && ls" も、値が分かれば調べる
        runText(c, w[0], w[0].value);
      }
      // bash <(echo …) と、source <(echo …) は、ファイルの代わりに、出力した文字を読む
      if (name === 'eval' || (SHELL.test(name) && !has('-c') || /^(?:source|\.)$/.test(name)) && args[0]) {
        const own = args.length === 1 || name !== 'eval' ? shownBy(args[0], c, values()) : null;
        for (const t of own || []) run(node, t);
        // eval "set -- $(…)" は、引数を分けて入れ直すだけ
        if (!own && !(name === 'eval' && /^set\s+--(?:\s|$)/.test(args.map((/** @type {any} */ w) => w.value).join(' '))) && (name === 'eval' ? args : args.slice(0, 1)).some((/** @type {any} */ w) => (name === 'eval' || w.parts.some((/** @type {any} */ p) => p.type === 'procsub')) && root.VarValues.reads(w.parts))) add('caution', node, LOST);
      }
      if (name === 'eval' && args.some((/** @type {any} */ w) => w.dynamic) && !(args.length === 1 && root.VarValues.onlyCommand(args[0].parts))) for (const t of values().fill(args.map((/** @type {any} */ w) => w.value).join(' '), c)) if (t !== args.map((/** @type {any} */ w) => w.value).join(' ')) run(node, t);

      if (/^(?:source|\.)$/.test(name) && args[0] && ZERO.test(args[0].value)) stdin(c, node, add, run, values(), STDIN);
      // echo … | bash と bash < f
      if (SHELL.test(name) && !has('-c') && (!args.length || args[0].value === '-' || ZERO.test(args[0].value) || has('-s'))) stdin(c, node, add, run, values(), STDIN);
      // 相手で動かすものを書かない ssh h は、相手のシェルが、受け取った文字を動かす。-n や -N などは、受け取らない
      if (name === 'ssh' && args.length === 1 && !/^(?:xargs|parallel)$/.test((c.parent && c.parent.info.name) || '') && !info.nested.some((/** @type {any} */ n) => n.type !== 'script' || words.some((/** @type {any} */ w) => w.start < n.end && w.end > n.start)) && !has('-N', '-n', '-f', '-W', '-V', '-O', '-G', '-Q', '-s') && !node.redirs.some(isFile)) stdin(c, node, add, run, values(), STDIN);
      // at now <<< … や、echo … | at now。parallel は、コマンドを書かなければ、受け取った行を動かす
      if ((/^(?:at|batch)$/.test(name) && !has('-f', '-l', '-r', '-d', '-c') || name === 'parallel' && !args.length && !info.nested.length && !has('-a')) && !node.redirs.some(isFile)) stdin(c, node, add, run, values(), STDIN);
      if (/^(?:xargs|parallel)$/.test((c.parent && c.parent.info.name) || '')) fromList(c, add, run, values());
      // 端末のないシェルの入り口と出口を、ネットワークの相手につなぐもの
      if (SHELL.test(name) && (far || c.group.length > 1 && has('-i') && c.group.slice(c.group.findIndex((/** @type {any} */ g) => g.node === node) + 1).some((/** @type {any} */ g) => /^(?:nc|ncat|netcat|telnet)$/.test(g.info.name || '')))) add('danger', node, REMOTE);
      const isNet = (/** @type {any} */ g) => /^(?:nc|ncat|netcat|telnet|socat)$/.test(g.info.name || '');
      if (/^(?:nc|ncat|netcat)$/.test(name)) for (const [k, w] of words.entries()) {
        const long = /^--(?:sh-)?exec=([\s\S]*)$/.exec(w.value);
        const value = long ? long[1] : /^-[a-zA-Z]*[ec]$|^--(?:sh-)?exec$/.test(w.value) && words[k + 1] ? words[k + 1].value : '';
        if (/^\$\{?SHELL\}?$|(?:^|[\/\s])(?:ba|z|da|k)?sh\b/.test(value)) add('danger', node, REMOTE); else if (value) run(node, value);
      }
      if (SHELL.test(name) && !has('-c') && (!args.length || has('-s')) && c.group.length > 1) {
        const at = c.group.findIndex((/** @type {any} */ g) => g.node === node);
        const before = c.group.slice(0, at);
        // nc -l 4444 | sh と、cat /tmp/f | sh | nc h 1 > /tmp/f のように、相手から届いた文字が、シェルに戻るもの
        const back = c.group.slice(at + 1).filter(isNet).flatMap((/** @type {any} */ g) => g.node.redirs.filter((/** @type {any} */ r) => /^&?>/.test(r.op) && r.target).map((/** @type {any} */ r) => r.target.value));
        if (before.some(isNet) || back.length && before.some((/** @type {any} */ g) => [...g.node.words, ...g.node.redirs.filter((/** @type {any} */ r) => r.op === '<' && r.target).map((/** @type {any} */ r) => r.target)].some((/** @type {any} */ w) => back.includes(w.value)))) add('danger', node, REMOTE);
      }
      if (name === 'socat') for (const w of words) { const m = /^(?:exec|system):((?:[^,\\]|\\.)*)/i.exec(w.value); if (m) run(node, m[1]); }
      if (name === 'socat' && words.some((/** @type {any} */ w) => /^(?:exec|system):(?:[^,]*[\/\s'"])?(?:(?:ba|z|da|k)?sh\b|\$SHELL\b)/i.test(w.value)) && words.some((/** @type {any} */ w) => /^(?:tcp|udp|openssl|ssl)/i.test(w.value))) add('danger', node, REMOTE);

      const code = codeOf(name, words);
      const say = (/** @type {string} */ level, /** @type {string} */ text) => add(level, node, text);
      if (code) {
        for (const t of code.dynamic ? values().fill(code.value, c) : [code.value]) program(name, t, (x) => run(node, x), say);
        if (code.dynamic && unclear(code.value, c, values())) add('caution', node, LOST);
      } else if (LANG.test(name) && (words.every((/** @type {any} */ w) => PLAIN.test(w.value)) || !has('-m') && args[0] && ZERO.test(args[0].value))) {
        const doc = root.ShellParse.docOf(node);
        if (doc) program(name, doc.body.text, (t) => run(node, t), say);
        else if (!node.redirs.some(isFile)) stdin(c, node, add, (n, t) => program(name, t, (x) => run(n, x), say), values(), FEED);
      }
      else if (LANG.test(name) && args[0]) for (const t of shownBy(args[0], c, values()) || []) program(name, t, (x) => run(node, x), say);
      if (/^[gmn]?awk$/.test(name) && !has('-f') && args[0]) awk(args[0].value, (t) => run(node, t), say);
      if (/^g?sed$/.test(name) && !has('--sandbox')) {
        const codes = has('-e') ? info.opts.filter((/** @type {any} */ o) => o.key === '-e' && o.valueWord && !(o.valueWord.dynamic && UNKNOWN.test(o.value))).map((/** @type {any} */ o) => o.value) : has('-f') || !args[0] || args[0].dynamic && UNKNOWN.test(args[0].value) ? [] : [args[0].value];
        const { runs, opened, clears, most } = root.CommandValues.sedScan(codes.join('\n'), { extended: has('-E'), part: true, quiet: has('-n') });
        for (const t of runs) { if (t) run(node, t); if (t === null) say('caution', EDIT); }
        for (const f of opened) if (VITAL.test(tidy(f))) say('danger', vital(C(tidy(f))));
        // -i.bak なら、元のファイルが残る
        if (has('-i') && !info.opts.some((/** @type {any} */ o) => o.key === '-i' && o.value) && codes.length && (clears || most)) for (const w of args.slice(has('-e', '-f') ? 0 : 1)) all(c, w, clears ? 'が丸ごと置き換わり' : 'のほとんどの行が消え');
        if (has('-i') && !info.opts.some((/** @type {any} */ o) => o.key === '-i' && o.value)) for (const w of args.slice(has('-e', '-f') ? 0 : 1)) guard(c, w, 'caution');
      }
      if (/^(?:perl|ruby)$/.test(name) && code && words.some((/** @type {any} */ w) => /^-[a-zA-Z0-9]*i$/.test(w.value) && w !== code)) for (const w of words.slice(words.indexOf(code) + 1)) guard(c, w, 'caution');

      // 大事なファイルへの書き込みと、移動
      const last = args[args.length - 1];
      const optOf = (/** @type {string[]} */ ...keys) => info.opts.filter((/** @type {any} */ o) => keys.includes(o.key) && o.valueWord && typeof o.value === 'string')
        // -t/etc や --target-directory=/etc のように、つなげて書いたものは、値だけを見る
        .map(root.VarValues.optWord);
      if (name === 'tee' && args.some((/** @type {any} */ w) => paths(c, w).some((/** @type {string} */ p) => /^\/proc\/sys\/(?!vm\/drop_caches$)./.test(p)))) add('caution', node, KERNEL);
      if (name === 'tee' || name === 'sponge') for (const w of args) guard(c, w, has('-a') ? 'caution' : 'danger');
      if (name === 'tee' && !has('-a')) for (const w of args) { const own = [w.value, ...paths(c, w)].find((p) => SHARED.test(p)); if (own) add('caution', w, `${C(own)} の今の中身は、すべて消えます。行を足すだけなら ${C('tee -a')} を使ってください。書き換えるなら、先に控えを取ってください`); }
      // tar -cf のアーカイブは、はじめから書き直される
      if (/^(?:bsd|g)?tar$/.test(name) && has('-c', '-r', '-u', '-A', '--delete')) for (const w of optOf('-f')) { guard(c, w, 'danger'); if (has('-c')) all(c, w); }
      // tar -C /etc と、unzip -d /etc。取り出すものを書いていれば、それだけを見る
      const tar = /^(?:bsd|g)?tar$/.test(name) && has('-x') && !has('-O', '-k', '--keep-old-files', '--skip-old-files', '--keep-newer-files');
      const seven = /^7z[ar]?$/.test(name) && args[0] && /^[xe]$/.test(args[0].value) && !words.some((/** @type {any} */ w) => /^-(?:so|aos|aou|aot)$/.test(w.value));
      if (tar || seven || name === 'unzip' && !has('-l', '-t', '-p', '-n', '-v', '-Z', '-c')) {
        const to = optOf(tar ? '-C' : seven ? '-o' : '-d').pop();
        const own = args.slice(tar ? 0 : seven ? 2 : 1);
        const dir = to && paths(c, to).find((/** @type {string} */ d) => VITAL_HOME.test(d));
        const hit = dir && own.flatMap((/** @type {any} */ w) => paths(c, w).map((/** @type {string} */ f) => tidy(`${dir}/${f}`))).find((/** @type {string} */ p) => VITAL.test(p));
        if (hit) add('danger', to, vital(C(hit)));
        else if (dir && !own.length) add('caution', to, `${C(dir)} の中の、同じ名前のファイルを上書きします。システムが動くのに要るものも、置き換わることがあります。先に ${C(tar ? `${name} -tf` : seven ? '7z l' : 'unzip -l')} で、中身の一覧を確かめてください`);
      }
      if (/^(?:cp|mv|install|ln|rsync|scp)$/.test(name) && !has('-d', '--dry-run') && !(name === 'rsync' && has('-n'))) {
        const into = /^(?:rsync|scp)$/.test(name) ? [] : optOf('-t');
        const from = into.length ? args : args.slice(0, -1);
        const to = into[0] || (args.length > 1 ? last : null);
        if (to) {
          if (!into.length) { guard(c, to, 'danger'); if (!has('-n', '-b', '-i', '-u', '--backup')) all(c, to); }
          // cp passwd /etc/ のように、ディレクトリの中に、同じ名前で入れるもの
          const hit = paths(c, to).flatMap((/** @type {string} */ d) => from.flatMap((/** @type {any} */ w) => paths(c, w).map((/** @type {string} */ f) => tidy(`${d}/${f.replace(/^.*\/(?=.)/, '')}`)))).find((/** @type {string} */ p) => VITAL.test(p) && !/\/$/.test(p));
          if (hit && !paths(c, to).some((/** @type {string} */ p) => VITAL.test(p))) add('danger', to, vital(C(hit)));
        }
        if (name === 'mv') for (const w of from) for (const p of paths(c, w)) if (VITAL.test(p) || VITAL_DIR.test(p) && (w.glob || !/\*/.test(p))) add('danger', w, vital(C(p)));
      }
      if (/^(?:rm|unlink|truncate|shred)$/.test(name)) for (const w of args) guard(c, w, 'danger');
      if (name === 'dd') for (const w of optOf('of')) { guard(c, w, 'danger'); all(c, w); }
      // sort -o f f は、読み終えてから書くので、並べ替わるだけで消えない
      const reread = (/** @type {any} */ w) => {
        const to = [w.value, ...paths(c, w)];
        const same = (/** @type {any} */ x) => [x.value, ...paths(c, x)].some((p) => to.includes(p));
        return c.group.some((/** @type {any} */ g) => g.node.words.some((/** @type {any} */ x) => (x.end <= w.start || x.start >= w.end) && same(x)) || g.node.redirs.some((/** @type {any} */ r) => r.op === '<' && r.target && same(r.target)));
      };
      if (/^(?:curl|sort)$/.test(name)) for (const w of optOf('-o')) { guard(c, w, 'danger'); if (name === 'curl' || !reread(w)) all(c, w); }
      if (name === 'uniq' && args[1]) { guard(c, args[1], 'danger'); all(c, args[1]); }
      if (name === 'wget') for (const w of optOf('-O')) { guard(c, w, 'danger'); all(c, w); }
      // sed … /etc/hosts | sponge /etc/hosts は、読んだものを書き戻すだけ
      if (name === 'sponge' && !has('-a')) for (const w of args) if (!c.group.some((/** @type {any} */ g) => g.node !== node && g.node.words.some((/** @type {any} */ x) => x.value === w.value))) all(c, w);
      // root 以外の持ち物にするものと、ほかの人が書けるか、パスワードを読めるようにするもの
      const like = /^(?:chown|chgrp|chmod)$/.test(name) ? info.opts.find((/** @type {any} */ o) => o.key === '--reference' && o.value) : null;
      if (like) {
        // /etc/passwd に合わせると、/etc/shadow は、だれでも読めるようになる。控えに合わせるだけなら、伝えない
        const from = tidy(String(like.value));
        for (const w of args) for (const p of paths(c, w)) if (VITAL.test(p) && !from.replace(/^.*\//, '').startsWith(p.replace(/^.*\//, ''))) add(name === 'chmod' && PUBLIC.test(from) && wrongMode('644', p) ? 'danger' : 'caution', w, OWNER(C(p)));
      } else if (/^(?:chown|chgrp)$/.test(name) && args.length > 1 && !args[0].dynamic) {
        const [user, group] = name === 'chgrp' ? ['', args[0].value] : args[0].value.split(/[:.]/);
        if (!/^(?:root|0)?$/.test(user) && !has('-R')) for (const w of args.slice(1)) for (const p of paths(c, w)) {
          if (ENTRY.test(p) && !/^\/(?:usr\/local|var)/.test(p)) add('danger', w, `${C(user)} というユーザーが、${C(p)} の中のファイルを、足したり入れ替えたりできるようになります。システムが動くのに要るファイルも入れ替えられるので、このマシンを乗っ取られることがあります`);
        }
        for (const w of args.slice(1)) for (const p of paths(c, w)) {
          const m = LOGIN.exec(p);
          const home = m && (m[1] === '/root' ? 'root' : (/^\/home\/([^/]+)$/.exec(m[1]) || [])[1]);
          if (m && user && !/^(?:root|0)$/.test(user) && (home ? user !== home && !/^\d+$/.test(user) : /^(?:nobody|daemon|bin|www-data|nginx|apache)$/.test(user))) add('caution', w, `${C(p)} の持ち主が、そのホームディレクトリのユーザーでも root でもなくなります。SSH のサーバーは、鍵でのログインを断るようになります`);
        }
        if (!/^(?:root|0)?$/.test(user) || !/^(?:root|0|wheel|shadow)?$/.test(group || '')) for (const w of args.slice(1)) guard(c, w, 'danger', OWNER);
      }
      if (name === 'chmod' && !like && args.length > 1 && !args[0].dynamic) for (const w of args.slice(1)) for (const p of paths(c, w)) {
        const mode = args[0].value;
        const open = /^[0-7]+$/.test(mode) ? parseInt(mode, 8) & 0o22 : /(?:^|,)[ugoa]*[goa][ugoa]*[-=rwxXst]*[+=][rxXst]*w/.test(mode);
        if (LOGIN.test(p) && open) add('caution', w, `ほかの人が ${C(p)} を書き換えられるので、SSH のサーバーは、鍵でのログインを断るようになります。ディレクトリなら 700、ファイルなら 600 にします`);
        if (/(?:^|\/)\.ssh\/id_[^/]*(?<!\.pub)$/.test(p) && (/^[0-7]+$/.test(mode) ? parseInt(mode, 8) & 0o77 : /(?:^|,)[ugoa]*[goa][ugoa]*[+=][rwxXst]*[rw]/.test(mode))) add('caution', w, `ほかの人が ${C(p)} を読めるので、ssh は、この鍵を使わなくなります。600 にします`);
      }
      if (name === 'chmod' && !like && args.length > 1 && !args[0].dynamic) for (const w of args.slice(1)) if (paths(c, w).some((/** @type {string} */ p) => wrongMode(args[0].value, p))) guard(c, w, 'danger', OWNER);
      if (name === 'chmod' && !like && !has('-R') && args.length > 1 && !args[0].dynamic) for (const w of args.slice(1)) for (const p of paths(c, w)) if (ENTRY.test(p)) {
        if (/^[0-7]+$/.test(args[0].value) ? parseInt(args[0].value, 8) & 2 && !(parseInt(args[0].value, 8) & 0o1000) : wrongMode(args[0].value, p)) add('danger', w, `${C(p)} の中のファイルを、このマシンを使う誰でも、足したり入れ替えたりできるようになります。システムが動くのに要るファイルも入れ替えられるので、このマシンを乗っ取られることがあります`);
        else if (/^[0-7]+$/.test(args[0].value) && (parseInt(args[0].value, 8) & 5) !== 5) add('caution', w, `root 以外のユーザーが ${C(p)} の中を読めなくなります。ここにはシステムが動くのに要るものがあるので、ログインやコマンドが使えなくなることがあります`);
      }

      if (name === 'nft' && args[0] && (args[0].value === 'flush' || /^(?:delete|destroy)$/.test(args[0].value) && args[1] && /^(?:table|chain)$/.test(args[1].value)) || name === 'ufw' && args[0] && /^(?:disable|reset)$/.test(args[0].value)) add('danger', node, '通信を止めるルールが効かなくなり、外からつながるようになることがあります。先に、今のルールの控えを取ってください');

      if (name === 'firewall-cmd' && has('--panic-off')) add('caution', node, 'すべての通信を止めていたのをやめるので、また外からつながるようになります。止めた理由が片付いたかを、先に確かめてください');

      if (name === 'aws') root.AwsCheck.check(c, { add, C, shown: () => shown(c), run: (/** @type {any} */ o, /** @type {string | null} */ code) => { if (code === null) add('caution', o, LOST); else { run(o, code); if (unclear(code, c, values())) add('caution', o, LOST); } } });
    }
    at(null);
  }
  // 引数の丸ごとが、中のスクリプトの、この 1 つのコマンドになっているか。bash -c "$c" の $c は、外側で見る
  /** @param {any} parent @param {any} nested @param {any} node */
  const whole = (parent, nested, node) => nested.ast && nested.ast.items.length === 1 && nested.ast.items[0].node.cmds.length === 1 && nested.ast.items[0].node.cmds[0] === node && parent.node.words.some((/** @type {any} */ w) => w.dynamic && w.start < nested.end && w.end > nested.start);

  // < で渡すファイルか。< <(echo …) は、出力した文字を渡すので、数えない
  const isFile = (/** @type {any} */ r) => /^<>?$/.test(r.op) && !r.fd && !r.fdVar && !root.VarValues.poured(r);
  const FETCH = /^(?:curl|wget)$/;
  // 標準入力を、ファイルの名前で書いたもの。bash /dev/stdin は、bash だけのときと同じものを読む
  const ZERO = /^(?:\/dev\/(?:stdin|fd\/0)|\/proc\/self\/fd\/0)$/;
  // <( ) の中で、ダウンロードしているか
  const pours = (/** @type {any} */ body) => {
    let net = false;
    if (body) root.ShellParse.eachSimple(body, (/** @type {any} */ s) => { net = net || Boolean(s.words[0]) && FETCH.test(s.words[0].value.replace(/^.*\//, '')); });
    return net;
  };
  /** @typedef {{ list: string[] | null, net: boolean, none: boolean, near: boolean }} Feed list は、受け取る文字の候補。分からなければ null。none は、何も渡していないとき。near は、パイプではなく < や <<< で渡しているか */
  // 標準入力で受け取る文字
  /** @param {any} c @param {any} values @returns {Feed} */
  function feed(c, values) {
    let near = false;
    const got = (/** @type {string[] | null} */ list, net = false) => ({ list, net, none: false, near });
    // sudo bash の bash のように、外側のコマンドが受け取っているとき。ssh の先のシェルも同じ
    for (let up = c; up; up = up.parent) {
      const here = root.ShellParse.fedBy(up.node.redirs.filter((/** @type {any} */ r) => r.target || r.op === '<<-'));
      near = Boolean(here);
      // bash <&3 や bash < /dev/fd/3 は、前に exec 3<<< … などで開いたものを受け取る
      if (up.node.redirs.some((/** @type {any} */ r) => !r.fd && !r.fdVar && !/^(?:0|null)$/.test(String(root.ShellParse.linkOf(r)))) && (!here || root.ShellParse.linkOf(here) !== null)) {
        const from = values.through(up.node, c);
        near = true;
        if (from) return got(from.list, from.net);
        if (!here) return { list: null, net: false, none: true, near };
      }
      // /dev/null や端末からは、ファイルに書いたコマンドを読まない
      if (here && /^<>?$/.test(here.op) && (here.target.dynamic ? shownBy(here.target, c, values) || values.fill(here.target.value, c) : [here.target.value]).every(root.ShellParse.isQuiet)) return { list: null, net: false, none: true, near };
      if (here && here.op === '<<<') return got(shownBy(here.target, c, values) || values.fill(here.target.value, c));
      if (here && !/^<>?$/.test(here.op)) return got(!here.body ? null : here.target.quoted ? [here.body.text] : values.fill(here.body.text, c));
      if (here) {
        const body = root.VarValues.poured(here);
        return got(body && values.output(body, c), pours(body));
      }
      if (up.prev) break;
    }
    let top = c;
    while (!top.prev && top.parent) top = top.parent;
    if (!top.prev) {
      // cat f | { bash; } や { bash; } < f のように、囲みが受け取っているもの
      const from = values.through(top.node, c);
      near = Boolean(from && !from.pipe);
      return from ? got(from.list, from.net) : { list: null, net: false, none: true, near };
    }
    const all = top.group.slice(0, top.group.findIndex((/** @type {any} */ g) => g.node === top.node));
    // curl … | cat < f | bash は、f の中身だけが届く
    const before = all.slice(Math.max(0, all.map((/** @type {any} */ g) => root.ShellParse.awayOf(g.node.redirs)).lastIndexOf(true)));
    if (before.some((/** @type {any} */ g) => FETCH.test(g.info.name || '') || g.node.redirs.some((/** @type {any} */ r) => !r.fd && !r.fdVar && pours(root.VarValues.poured(r))))) return got(null, true);
    // curl … | { cat | bash; } の cat のように、囲みが受け取ったものを、そのまま渡すもの
    const first = before[0];
    const outer = first && /^(?:cat|tac|tee|head|tail|sed|[gmn]?awk|[ef]?grep|cut|tr|sort|uniq|gunzip|zcat|base64)$/.test(first.info.name || '') && values.through(first.node, first);
    if (outer && outer.net) return got(null, true);
    // 途中の tee は、受け取った文字をそのまま渡す
    const from = before.filter((/** @type {any} */ g) => g.info.name !== 'tee').pop() || top.prev;
    return got(from.node.type === 'simple' ? values.said(from.node, from) : null);
  }
  // 標準入力で受け取ったものを、シェルなどが動かすとき。why は、中身が見えないときに出す文
  /** @param {any} c @param {any} node @param {Add} add @param {(node: any, code: string) => void} run @param {any} values @param {string} why */
  function stdin(c, node, add, run, values, why) {
    const { list, net, none, near } = feed(c, values);
    if (none) return;
    // < <(…) と <<< は、渡すほうだけを動かしにくいので、bash <(…) と同じ文にする
    if (near) why = LOST;
    if (net) { add('danger', node, NET); return; }
    if (!list) { add('caution', node, why); return; }
    // bash <<EOF の中は、もう読んでいる。変数を値に置き換えたものだけを調べる
    const read = c.info.nested.some((/** @type {any} */ n) => n.type === 'script') ? node.redirs.filter((/** @type {any} */ r) => r.body).map((/** @type {any} */ r) => r.body.text) : [];
    for (const t of list) {
      if (!read.includes(t)) run(node, t);
      if (unclear(t, c, values)) add('caution', node, LOST);
    }
  }
  // xargs bash -c と、xargs -I{} bash -c {}。受け取った文字が、そのままコマンドになる
  /** @param {any} c @param {Add} add @param {(node: any, code: string) => void} run @param {any} values */
  function fromList(c, add, run, values) {
    const { node, info, parent } = c;
    if (!SHELL.test(info.name || '')) return;
    const code = info.opts.find((/** @type {any} */ o) => o.key === '-c');
    const own = parent.info.opts.find((/** @type {any} */ o) => /^-[Ii]$/.test(o.key));
    const mark = own ? own.value || '{}' : parent.info.name === 'parallel' ? '{}' : '';
    const text = code && typeof code.value === 'string' ? code.value : null;
    if (!code || text !== null && !(mark && text.includes(mark))) return;
    const { list, net } = parent.info.opts.some((/** @type {any} */ o) => o.key === '-a') ? { list: null, net: false } : feed(parent, values);
    const whole = text === null || text.trim() === mark;
    if (net && whole) { add('danger', node, NET); return; }
    if (!list) { if (whole) add('caution', node, STDIN); return; }
    // xargs は、引用符を外してから渡す。-I なら 1 行ずつ、なければ、空白で分けたはじめの言葉がコマンドになる
    const plainly = (/** @type {string} */ s) => (parent.info.name === 'xargs' ? s.replace(/["']/g, '') : s);
    for (const t of list) {
      if (unclear(t, c, values)) { if (whole) add('caution', node, STDIN); continue; }
      // -d '\n' は 1 行ずつ、-0 は \0 までを、1 つの言葉として渡す
      const mark0 = parent.info.name === 'xargs' && parent.info.opts.find((/** @type {any} */ o) => /^-[d0]$/.test(o.key));
      if (text === null && mark0) { for (const line of t.split(mark0.key === '-0' ? '\0' : /^\\?\\n$|^\n$/.test(mark0.value || '') ? '\n' : mark0.value || '\0').slice(0, 20)) run(node, line); continue; }
      if (text === null) { const m = /^\s*(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(t); if (m) run(node, m[1] || m[2] || m[3] || ''); continue; }
      for (const line of t.split('\n').slice(0, 20)) if (line.trim()) run(node, text.split(mark).join(plainly(line.trim())));
    }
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
