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
  const FOREIGN = 'このツールは、この言語のプログラムの中身までは調べられません。何をするものかを確かめてから動かしてください';
  const FEED = '受け取った文字を、そのままプログラムとして動かします。先に、渡すほうだけを動かして、中身を確かめてください';
  const NET = 'ダウンロードしたものを、中身を見ずにそのまま実行します。先にファイルに保存して、中身を確かめてください';
  const REMOTE = 'ネットワークの先の相手が、このマシンでコマンドを動かせるようになります。相手と、することが分かっていないときは、動かさないでください';
  const KERNEL = '動いているカーネルの設定が、すぐに変わります。値を間違えると、通信や動作に影響することがあります。先に、今の値を cat で控えてください';
  const EMPTY = /^変数が空だと、\u0001"?(\$\{?\w+)/;
  const DEEP = 4; // 中で動かすものを、たどる深さ
  const MANY = 400; // 1 回に調べる数
  const SHELL = /^(?:sh|bash|zsh|dash|ksh)$/;

  let depth = 0;
  /** @type {string[]} */
  const reading = []; // 今、読んでいる途中の中身
  let left = 0;
  /** @type {Map<string, { level: string, text: string }[]>} */
  let known = new Map();
  let knownFor = '';

  // 中身を読んで、その注意を返す。zsh は、どちらの書き方で読むか。null なら、中身から決める
  // seeds は、外で書いたファイルの中身
  /** @param {string} code @param {boolean | null} zsh @param {any[]} seeds */
  function warningsOf(code, zsh, seeds) {
    const key = `${zsh}:${seeds.length ? JSON.stringify(seeds) : ''}:${code}`;
    const has = known.get(key);
    if (has) return has;
    // ${x:+/} が空になり、消すものがない rm -rf だけになったもの。何も起きない
    if (/^\s*(?:sudo\s+)?rm(?:\s+-\S*)+\s*$/.test(code)) return [];
    // 自分をもう一度読む . f は、終わらないだけ
    if (reading.includes(code)) return [];
    if (depth > DEEP || left <= 0 || code.length > 20000) return [{ level: 'caution', text: LOST }];
    left--;
    depth++;
    reading.push(code);
    try {
      const list = root.VarValues.amid(seeds, () => root.CommandRisk.warnings(code, false, zsh));
      if (left > 0) known.set(key, list);
      return list;
    } finally { depth--; reading.pop(); }
  }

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
    // "rm -rf " + d や "rm -rf %s" % d、f"rm -rf {d}" は、決まっている所だけを読む
    const lead = new RegExp(`^([fFrRbBuU]{0,2})(${TEXT})(?=(\\s*(?:[+%]|\\.(?!\\w)|\\.format\\b))?)`).exec(rest);
    if (lead && (lead[1] || lead[3])) return `${/f/i.test(lead[1]) ? plain(lead[2]).replace(/\{[^{}]*\}/g, '$_v') : plain(lead[2])}${lead[3] ? '$_v' : ''}`;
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
    // fish と csh は、コマンドを並べるところは sh と同じ。読めない書き方なら、調べない
    if (/^(?:fish|csh|tcsh)$/.test(name)) { const text = root.FedRun.toSh(source); if (!root.ShellParse.parse(text).errors.length) run(text); return; }
    if (!root.ProgramFiles.reads(name)) say('caution', FOREIGN);
    // 変数を入れない `…` は、"…" と同じ
    const code = strip(name, name.startsWith('node') ? source.replace(/`([^`$\\"'\n]*)`/g, '"$1"') : source);
    const { bare } = code;
    if (/\b(?:rmtree|remove_tree|rm_rf|rm_r|remove_entry_secure|remove_dir)\b/.test(bare) || /\b(?:rmSync|rmdirSync|rm|rmdir)\s*\(/.test(bare) && /\brecursive\b/.test(bare)) say('danger', 'ディレクトリを中身ごと消します。ごみ箱には入らず、元に戻せません');
    else if (/\b(?:unlink(?:Sync)?|rmSync|rmdir(?:Sync)?|removedirs)\b|\b(?:os|File|FileUtils)\.(?:remove|delete|rm)\b/.test(bare)) say('caution', '消したファイルはごみ箱に入らず、元に戻せません');
    const python = /^python/.test(name);
    let lost = false;
    for (const x of callsOf(code, `os\\.execute|system|popen\\d?|shell_exec|passthru|proc_open|check_output|check_call|Popen|getoutput|getstatusoutput|execSync|(?:subprocess\\.)(?:run|call)${python ? '' : '|exec'}`, /^(?:perl|ruby)/.test(name))) {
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
    for (const [path, more] of written(code)) wrote(tidy(path), more, say);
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
  // 1 や 0x241、01 | 0100 のように、数で書いた開き方。数でなければ 0（読むだけ）
  const numeric = (/** @type {string} */ t) => { let n = 0; for (const p of t.split('|')) { const v = Number(p.trim().replace(/^0(?=[0-7]+$)/, '0o') || NaN); if (!Number.isInteger(v)) return 0; n |= v; } return n; };
  /** @param {{ text: string, bare: string }} code @returns {[string, boolean][]} */
  function written(code) {
    /** @type {[string, boolean][]} */
    const out = [];
    const each = (/** @type {string} */ re, /** @type {(m: RegExpMatchArray) => void} */ fn) => { for (const m of code.text.matchAll(new RegExp(re, 'g'))) if (code.bare[m.index] === code.text[m.index]) fn(m); };
    if (!/["'][<>+\s]*\//.test(code.text)) return out;
    // os.open("/dev/sda", os.O_WRONLY) と、perl の sysopen(F, "/dev/sda", O_RDWR)
    each(`\\b(?:sys)?open\\w*\\s*\\((?:\\s*[^,()"']+,)?\\s*(${TEXT})\\s*,([^()]*)`, (m) => { const n = numeric(m[2].split(',')[0]); if (/O_(?:WRONLY|RDWR|CREAT|TRUNC|APPEND)\b/.test(m[2]) || n & 0o1103) out.push([plain(m[1]), /O_APPEND/.test(m[2]) || Boolean(n & 0o2000)]); });
    each(`\\bf?open\\w*\\s*\\(\\s*(?:file\\s*=\\s*)?(${TEXT})\\s*,\\s*(?:mode\\s*=\\s*)?["']([rwaxbt+]+)["']`, (m) => { if (/[wax+]/.test(m[2])) out.push([plain(m[1]), /a/.test(m[2])]); });
    each(`\\b(?:(?:bin)?write\\w*|append\\w*|file_put_contents|createWriteStream|truncate\\w*|unlink\\w*|remove|delete|rm\\w*)\\s*\\(\\s*(${TEXT})`, (m) => out.push([plain(m[1]), /^append/.test(m[0])]));
    each(`\\b(?:copy\\w*|cp|rename\\w*|move|mv|replace)\\s*\\([^()]*,\\s*(${TEXT})\\s*\\)`, (m) => out.push([plain(m[1]), false]));
    each(`\\bPath\\s*\\(\\s*(${TEXT})\\s*\\)\\s*\\.\\s*(?:write_\\w+|unlink|rename|replace)`, (m) => out.push([plain(m[1]), false]));
    each(`\\bPath\\s*\\(\\s*(${TEXT})\\s*\\)\\s*\\.\\s*open\\s*\\(\\s*(?:mode\\s*=\\s*)?["']([rwaxbt+]+)["']`, (m) => { if (/[wax+]/.test(m[2])) out.push([plain(m[1]), /a/.test(m[2])]); });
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
      wrote(to, m[1] === '>>', say);
    }
  }

  // 書き換えると、マシンが動かなくなったり、入れなくなったりするファイル
  const VITAL = /^\/(?:etc\/(?:passwd|shadow|group|gshadow|fstab|crypttab|sudoers|ld\.so\.(?:preload|conf)|nsswitch\.conf|inittab|sudoers\.d\/.+|ssh\/sshd_config\.d\/.+|pam\.d\/.+|ssh\/sshd_config|default\/grub)|boot\/.+|(?:usr\/)?(?:lib\w*\/(?:.*\/)?(?:libc|ld-linux)[-.\w]*|s?bin\/(?:bash|sh|sudo|su|login|init|systemd|mount|ls|cp|mv|rm))|proc\/sysrq-trigger)$/;
  // 移すと、マシンが動かなくなるディレクトリ
  const VITAL_DIR = /^\/(?:\*|(?:bin|boot|dev|etc|lib|lib64|proc|root|run|sbin|sys|usr|usr\/(?:bin|sbin|lib|lib64)|var)(?:\/\*?)?)?$/;
  // 誰でも読めないと困り、誰でも書けると危ないディレクトリ
  const ENTRY = /^\/(?:(?:bin|sbin|etc|lib|lib64|usr|usr\/(?:bin|sbin|lib|lib64|local|local\/bin)|var)\/?)?$/;
  const vital = (/** @type {string} */ C) => `${C} は、システムが動くのに要るものです。書き間違えたり、なくなったりすると、ログインできなくなったり、起動しなくなったりします。先に控えを取ってください`;

  // プログラムや編集の文の中から、ファイルに書くとき。more は、書き足すだけか
  const wrote = (/** @type {string} */ f, /** @type {boolean} */ more, /** @type {(level: string, text: string) => void} */ say) => {
    const { C, DISK, media } = root.ShellScan;
    if (VITAL.test(f)) say(more ? 'caution' : 'danger', vital(C(f))); else if (DISK.test(f)) say('danger', `${media(f)} ${C(f)} に直接書き込みます。中のデータは失われます`);
  };

  const OWNER = (/** @type {string} */ C) => `${C} は、システムが動くのに要るものです。持ち主や権限を間違えると、ログインや sudo ができなくなったり、ほかの人に中身を見られたり書き換えられたりします。今の持ち主と権限を、先に控えてください`;
  // だれでも読めないと、ログインやほとんどのコマンドが動かなくなるもの
  const PUBLIC = /^\/(?:etc\/(?:passwd|group|nsswitch\.conf|ld\.so\.(?:preload|conf))|(?:usr\/)?(?:lib\w*\/.*|s?bin\/(?:bash|sh|ls|cp|mv|rm)))$/;
  // 大事なファイルのあるディレクトリ。ここに展開すると、同じ名前のものが置き換わる
  const VITAL_HOME = /^\/(?:(?:etc|usr|boot|bin|sbin|lib|lib64|usr\/(?:bin|sbin|lib|lib64)|etc\/(?:pam\.d|ssh|sudoers\.d|default))\/?)?$/;
  // 丸ごと書き換えると、ほかの人や、ほかのプログラムが書いた行も消えるもの
  const SHARED = /^(?:\/etc\/(?:hosts|crontab|exports|environment|profile|bash\.bashrc|bashrc|rc\.local|resolv\.conf|sysctl\.conf|selinux\/config|zsh\/z\w+)|\/var\/spool\/cron\/(?:crontabs\/)?[^\/]+|(?:~|\/root|\/home\/[^\/]+|\$HOME|\$\{HOME\})\/\.(?:ssh\/(?:authorized_keys|config)|bashrc|bash_profile|bash_login|bash_aliases|profile|zshrc|zshenv|zprofile|vimrc|gitconfig|tmux\.conf))$/;
  // ほかの人が書けると、SSH のサーバーが鍵を使わなくなるもの（sshd_config の StrictModes）。1 つ目は、ホームディレクトリ
  const LOGIN = /^(~|\/root|\/home\/[^\/]+|\$HOME|\$\{HOME\})(?:\/|\/\.ssh\/?|\/\.ssh\/authorized_keys)?$/;
  const UNKNOWN = /^\$(?:\w+|\{[^{}]*\})$/; // 丸ごと 1 つの変数
  // 引数に書いたファイルを変えるもの。gone は、元のファイルが消えるもの。from は、何番目の引数からファイルか。not を付けると変えず、only を付けたときだけ変える
  const PACKED = /\.(?:gz|bz2|xz|lzma|zst|lz4|br|Z)$/;
  const PACK = { gone: true, not: ['-c', '-k', '-t', '-l'] };
  const LINES = { not: ['-n', '-i', '-O'] };
  /** @type {Record<string, { gone?: boolean, from?: number, not: string[], only?: string[] }>} */
  const EDITS = Object.fromEntries([
    ...['gzip', 'gunzip', 'bzip2', 'bunzip2', 'xz', 'unxz', 'lzma', 'unlzma', 'compress', 'uncompress'].map((n) => [n, PACK]), ...['zstd', 'unzstd', 'lz4', 'unlz4', 'brotli', 'unbrotli'].map((n) => [n, { ...PACK, only: ['--rm'] }]),
    ...['dos2unix', 'unix2dos'].map((n) => [n, LINES]), ['yq', { not: [], only: ['-i'], from: 1 }], ['strip', { not: ['-o'] }],
  ]);
  // 書き込む先を書く引数。at は、何番目か（負の数なら、後ろから）。least は、その書き方になる引数の数
  /** @type {Record<string, { at: number, least: number }>} */
  const SPOTS = Object.fromEntries([['xxd', { at: 1, least: 2 }], ['convert', { at: -1, least: 2 }], ['magick', { at: -1, least: 2 }], ['ffmpeg', { at: -1, least: 1 }], ['script', { at: 0, least: 1 }], ['patch', { at: 0, least: 1 }]]);
  const EDIT = 'sed の e は、文字をそのままコマンドとして動かします。何が動くかは、読み込む中身で変わります。先に e を付けずに動かして、確かめてください';
  // その権限にすると、ほかの人が書けるか、中身を読まれるか、要る人が読めなくなるか
  /** @param {string} mode @param {string} path */
  function wrongMode(mode, path) {
    const secret = /^\/etc\/(?:g?shadow|sudoers)/.test(path);
    // 実行できないと困るコマンドと、root の権限で動くようにしてあるもの
    const runs = /^\/(?:usr\/)?s?bin\/./.test(path);
    const rooted = runs && /\/(?:sudo|su|mount)$/.test(path);
    if (/^[0-7]+$/.test(mode)) {
      const n = parseInt(mode, 8);
      return Boolean(n & 0o22) || secret && Boolean(n & 4) || !(n & 0o400) && !/shadow/.test(path) || PUBLIC.test(path) && !(n & 4) || runs && !(n & 1) || rooted && !(n & 0o4000);
    }
    return mode.split(',').some((part) => [...part.matchAll(/([ugoa]*)((?:[-+=][rwxXstugo]*)+)/g)].some(([, who, acts]) => [...acts.matchAll(/([-+=])([rwxXstugo]*)/g)].some(([, op, bits]) => {
      // だれかを書かない +w は、umask の分が除かれて、ふつうは持ち主だけになる
      if (op === '-' && (runs && /x/.test(bits) && (!who || /[oa]/.test(who)) || rooted && /s/.test(bits) && /^[ua]*$/.test(who))) return true;
      if (op !== '-' && /w/.test(bits) && /[goa]/.test(who)) return true;
      if (op !== '-' && /r/.test(bits) && secret && (!who || /[oa]/.test(who))) return true;
      return PUBLIC.test(path) && (!who || /[oa]/.test(who)) && (op === '-' ? /r/.test(bits) : op === '=' && !/[rugo]/.test(bits));
    })));
  }
  const { tidy } = root.ShellText;

  /** @param {{ commands: any[], asts: any[], src: string, add: Add, at: (c: any) => void, C: (s: string) => string, values: () => any, skip?: (c: any) => boolean }} x values は、変数の値を調べるもの */
  function check({ commands, asts, src, add, at, C, values, skip = () => false }) {
    // x=$(…) や、ファイルに書くもの、値を見せないコマンドに渡すものは、画面に出ない
    /** @type {Set<any>[] | null} */
    let caught = null;
    const shown = (/** @type {any} */ c) => {
      if (!caught) caught = [...asts, ...commands.flatMap((x) => x.info.nested.filter((/** @type {any} */ n) => n.type === 'script').map((/** @type {any} */ n) => n.ast))].map((a) => root.CommandList.caughtIn(a));
      const line = c.group.length ? c.group : [c];
      if (caught.some((s) => s.has(c.node)) || line.some((/** @type {any} */ g) => g.node.redirs.some((/** @type {any} */ r) => /^&?>/.test(r.op) && r.fd !== 2))) return false;
      return !c.next || line.length > 1 && /^(?:cat|tee|jq|yq|grep|awk|sed|cut|tr|head|tail|less|more|base64|python3?|column|sort)$/.test(line[line.length - 1].info.name || '');
    };
    const outer = !depth;
    // 変数の値を変えて、同じスクリプトを何度も調べるときは、もう読んだ文字列を読み直さない
    if (outer) { left = MANY; if (knownFor !== src) known = new Map(); knownFor = src; }
    // 中身の注意を、node の所に出す
    // c="rm -rf $x/"; $c の $x が空だと困るのは、c に入れるとき
    // zsh < f や echo … | zsh は zsh の、eval や source は、書いてある所の書き方で読む
    /** @type {boolean | null} */
    let speaks = null;
    /** @type {any} 今、調べているコマンド */
    let current = null;
    // ファイルに書くものがあるか
    const writing = root.VarValues.seeded() || />|\b(?:tee|cp|mv|ln|dd|tar|unzip|curl|wget|awk|install|open)\b/.test(src);
    const run = (/** @type {any} */ node, /** @type {string} */ code, firm = false) => { if (code.trim()) for (const w of warningsOf(code, speaks, current && writing ? values().seeds(current, code) : [])) { if (firm && w.level !== 'danger' && w.text !== LOST) continue; const m = EMPTY.exec(w.text); add(w.level, node, m && !String(node.text || src.slice(node.start, node.end)).includes(m[1]) ? w.text.replace(EMPTY, (t) => `値を入れるときに${t}`) : w.text); } };
    const fed = root.FedRun.of({ add, run, values, program, src, asts, inner: () => depth > 0, LOST, STDIN, FEED, NET });
    // その言葉が表すファイル。変数は、値が決まっているときだけ
    const paths = (/** @type {any} */ c, /** @type {any} */ w) => values().places(w, c);
    // その言葉が表す場所のうち、注意の要るもの。変数の値がいくつかあれば、それぞれ。* に合うものなどは、はじめの 1 つだけ
    const first = (/** @type {any} */ c, /** @type {any} */ w, /** @type {(p: string) => any} */ test, /** @type {(p: string) => void} */ tell) => { const own = values().written(w, c).filter(test); for (const p of own.length ? own : paths(c, w).filter(test).slice(0, 1)) tell(p); };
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
      if (skip(c) || c.dead && !info.foreign || info.items.some((/** @type {any} */ i) => i.type === 'unknown' && /^--(?:help|version)$/.test(i.name))) continue;
      at(c);
      current = c;
      redirs(node.redirs, c);
      if (root.ShellParse.isDry(info) || info.name !== 'aws' && root.CommandDict.trialOf(info)) continue; // 文法を調べるだけか、試すだけ
      const name = info.name || '';
      speaks = root.CommandAnalyze.speaksZsh(info) ? true : SHELL.test(name) || root.CommandAnalyze.asSh(info) ? false : node.zsh || null;
      const words = node.words.slice(1);
      // xargs rm の rm は、受け取ったものも引数になる
      const args = (info.given || info).operands.map((/** @type {any} */ o) => (o.word.hole ? { ...o.word, start: node.start, end: node.end } : o.word));
      const has = (/** @type {string[]} */ ...keys) => info.opts.some((/** @type {any} */ o) => keys.includes(o.key));
      const far = node.redirs.some((/** @type {any} */ r) => r.target && /^\/dev\/(?:tcp|udp)\//.test(r.target.value));

      // rm${IFS}-rf${IFS}/。囲まない $IFS は、空白と同じ区切りになる
      const ifs = /\$(?:IFS(?!\w)(?:\$\d)?|\{IFS\b[^}]*\})/g;
      if (node.words.some((/** @type {any} */ w) => w.parts.some((/** @type {any} */ p) => p.type === 'param' && p.name === 'IFS')) && !/(?:^|[\s;])IFS=/.test(src)) run(node, node.words.map((/** @type {any} */ w) => (w.quoted ? w.text : w.text.replace(ifs, ' '))).join(' '));

      // ${c@P} は、値の中の $( ) を動かす
      for (const w of [...node.words, ...node.assigns]) for (const m of w.dynamic && w.value.includes('@P}') ? w.value.matchAll(/\$\{([A-Za-z_]\w*(?:\[[^\]]*\])?)@P\}/g) : []) {
        for (const t of values().fill(`\${${m[1]}}`, c)) for (const b of t.matchAll(/\$\(((?:[^()]|\([^()]*\))*)\)|`([^`]*)`/g)) run(node, b[1] || b[2] || '');
      }

      // 辞書にないコマンドが、後ろに書いたコマンドを動かすのかもしれないとき。はっきり危ないものと、中身の分からないものだけを伝える
      const inner = info.func || info.alias || info.nested.length ? -1 : root.CommandDict.innerAt(name, words);
      // foo rm x の rm は、foo の操作の名前のこともあるので、場所が / や ~ から書いてあるときだけ
      if (inner >= 0 && (!/^(?:rm|cp|mv|ln|install|find|tar|env)$/.test(words[inner].value) || words.slice(inner).some((/** @type {any} */ w) => /^[\/~]/.test(w.value)))) run(node, words.slice(inner).map((/** @type {any} */ w) => w.text).join(' '), true);
      // busybox rm は、rm と同じ
      if (name === 'busybox' && words[0] && /^[a-z]\w*$/.test(words[0].value)) run(node, words.map((/** @type {any} */ w) => w.text).join(' '));

      // 受け取ったものや、変数の値を動かすもの
      if (!fed.command(c)) continue;
      // 端末のないシェルの入り口と出口を、ネットワークの相手につなぐもの
      if (SHELL.test(name) && (far || c.group.length > 1 && has('-i') && c.group.slice(c.group.findIndex((/** @type {any} */ g) => g.node === node) + 1).some((/** @type {any} */ g) => /^(?:nc|ncat|netcat|telnet)$/.test(g.info.name || '')))) add('danger', node, REMOTE);
      const isNet = (/** @type {any} */ g) => /^(?:nc|ncat|netcat|telnet|socat)$/.test(g.info.name || '');
      if (/^(?:nc|ncat|netcat)$/.test(name)) for (const [k, w] of words.entries()) {
        const long = /^--(?:sh-)?exec=([\s\S]*)$/.exec(w.value);
        const value = long ? long[1] : /^-[a-zA-Z]*[ec]$|^--(?:sh-)?exec$/.test(w.value) && words[k + 1] ? words[k + 1].value : '';
        // -c は、ncat ではコマンドだが、ほかの nc では別の意味のことがある
        if (/^\$\{?SHELL\}?$|(?:^|[\\\/\s])(?:(?:ba|z|da|k|a|c|tc|fi)?sh|cmd|powershell|pwsh)(?:\.exe)?(?=\s|$)/i.test(value)) add('danger', node, REMOTE);
        else if (value) { run(node, value); if (!/^-[a-zA-Z]*c$/.test(w.value) && fed.unclear(value, c, values())) add('caution', node, LOST); }
      }
      if (SHELL.test(name) && !has('-c') && (!args.length || has('-s')) && c.group.length > 1) {
        const at = c.group.findIndex((/** @type {any} */ g) => g.node === node);
        const before = c.group.slice(0, at);
        // nc -l 4444 | sh と、cat /tmp/f | sh | nc h 1 > /tmp/f のように、相手から届いた文字が、シェルに戻るもの
        const back = c.group.slice(at + 1).filter(isNet).flatMap((/** @type {any} */ g) => g.node.redirs.filter((/** @type {any} */ r) => /^&?>/.test(r.op) && r.target).map((/** @type {any} */ r) => r.target.value));
        if (before.some(isNet) || back.length && before.some((/** @type {any} */ g) => [...g.node.words, ...g.node.redirs.filter((/** @type {any} */ r) => r.op === '<' && r.target).map((/** @type {any} */ r) => r.target)].some((/** @type {any} */ w) => back.includes(w.value)))) add('danger', node, REMOTE);
      }
      if (name === 'socat') for (const w of words) { const m = /^(?:exec|system):((?:[^,\\]|\\.)*)/i.exec(w.value); if (m) run(node, m[1]); }
      if (name === 'socat' && words.some((/** @type {any} */ w) => /^(?:exec|system):(?:[^,]*[\\\/\s'"])?(?:(?:(?:ba|z|da|k|a|c|tc|fi)?sh|cmd|powershell|pwsh)\b|\$SHELL\b)/i.test(w.value)) && words.some((/** @type {any} */ w) => /^(?:tcp|udp|openssl|ssl)/i.test(w.value))) add('danger', node, REMOTE);

      // ssh -o ProxyCommand='…' や、GIT_SSH_COMMAND='…' git のように、値を動かすもの
      for (const t of root.RiskRules.runs({ name, info, node, sub: info.path.map((/** @type {any} */ s) => s.name).join(' '), words: args })) run(node, t);

      const code = root.FedRun.codeOf(name, words);
      const say = (/** @type {string} */ level, /** @type {string} */ text) => add(level, node, text);
      if (/^[gmn]?awk$/.test(name) && !has('-f') && args[0]) awk(args[0].value, (t) => run(node, t), say);
      if (/^g?sed$/.test(name) && !has('--sandbox')) {
        const codes = has('-e') ? info.opts.filter((/** @type {any} */ o) => o.key === '-e' && o.valueWord && !(o.valueWord.dynamic && UNKNOWN.test(o.value))).map((/** @type {any} */ o) => o.value) : has('-f') || !args[0] || args[0].dynamic && UNKNOWN.test(args[0].value) ? [] : [args[0].value];
        const { runs, opened, clears, most } = root.ShellScan.sedScan(codes.join('\n'), { extended: has('-E'), part: true, quiet: has('-n') });
        for (const t of runs) { if (t) run(node, t); if (t === null) say('caution', EDIT); }
        for (const f of opened) wrote(tidy(f), false, say);
        // -i.bak なら、元のファイルが残る
        if (has('-i') && !info.opts.some((/** @type {any} */ o) => o.key === '-i' && o.value) && codes.length && (clears || most)) for (const w of args.slice(has('-e', '-f') ? 0 : 1)) all(c, w, clears ? 'が丸ごと置き換わり' : 'のほとんどの行が消え');
        if (has('-i') && !info.opts.some((/** @type {any} */ o) => o.key === '-i' && o.value)) for (const w of args.slice(has('-e', '-f') ? 0 : 1)) guard(c, w, 'caution');
      }
      if (/^(?:perl|ruby)$/.test(name) && code && words.some((/** @type {any} */ w) => /^-[a-zA-Z0-9]*i$/.test(w.value) && w !== code)) for (const w of words.slice(words.indexOf(code) + 1)) guard(c, w, 'caution');

      // 引数に書いたファイルを、その場で書き換えるものと、圧縮や展開をして、元のファイルを消すもの
      const edits = EDITS[name];
      if (edits && !has(...edits.not) && (!edits.only || has(...edits.only))) for (const w of args.slice(edits.from || 0)) guard(c, w, edits.gone ? 'danger' : 'caution');
      if (edits && edits.gone && has('-r') && !has(...edits.not)) for (const w of args) first(c, w, (p) => VITAL_DIR.test(p), (p) => add('danger', w, vital(C(p))));
      // gunzip x.gz は、x に書き出す
      if (edits && edits.gone && !has('-c', '-t', '-l')) for (const w of args) { const hit = paths(c, w).filter((/** @type {string} */ p) => PACKED.test(p)).map((/** @type {string} */ p) => p.replace(PACKED, '')).find((/** @type {string} */ p) => VITAL.test(p)); if (hit) add('danger', w, vital(C(hit))); }
      // gawk -i inplace '…' f は、f を書き換える
      if (/^g?awk$/.test(name) && info.opts.some((/** @type {any} */ o) => o.key === '-i' && /^inplace(?:\.awk)?$/.test(o.value || ''))) for (const w of args.slice(has('-f') ? 0 : 1)) guard(c, w, 'caution');
      // 書き込む先を、引数の決まった所に書くもの
      const spot = SPOTS[name];
      if (spot && args.length >= spot.least) { const w = args[spot.at < 0 ? args.length + spot.at : spot.at]; if (w) { guard(c, w, 'danger'); all(c, w); } }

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
      // cp -n は、もうあるファイルには何もしない
      const keeps = /^(?:cp|mv)$/.test(name) && (has('-n') || info.opts.some((/** @type {any} */ o) => o.key === '-u' && /^none/.test(o.value || '')));
      if (/^(?:cp|mv|install|ln|rsync|scp)$/.test(name) && !(name === 'install' && has('-d')) && !keeps) {
        const into = /^(?:rsync|scp)$/.test(name) ? [] : optOf('-t');
        const from = into.length ? args : args.slice(0, -1);
        const to = into[0] || (args.length > 1 ? last : null);
        if (to) {
          if (!into.length) { guard(c, to, 'danger'); if (!has('-n', '-b', '-i', '-u', '--backup')) all(c, to); }
          // cp passwd /etc/ のように、ディレクトリの中に、同じ名前で入れるもの
          const hit = paths(c, to).flatMap((/** @type {string} */ d) => from.flatMap((/** @type {any} */ w) => paths(c, w).map((/** @type {string} */ f) => tidy(`${d}/${f.replace(/^.*\/(?=.)/, '')}`)))).find((/** @type {string} */ p) => VITAL.test(p) && !/\/$/.test(p));
          if (hit && !paths(c, to).some((/** @type {string} */ p) => VITAL.test(p))) add('danger', to, vital(C(hit)));
        }
        if (name === 'mv') for (const w of from) first(c, w, (p) => VITAL.test(p) || VITAL_DIR.test(p) && (w.glob || !/\*/.test(p)), (p) => add('danger', w, vital(C(p))));
      }
      if (/^(?:rm|unlink|truncate|shred)$/.test(name)) for (const w of args) guard(c, w, 'danger');
      if (name === 'dd') for (const w of optOf('of').slice(-1)) { guard(c, w, 'danger'); all(c, w); }
      // sort -o f f は、読み終えてから書くので、並べ替わるだけで消えない
      const reread = (/** @type {any} */ w) => {
        const to = [w.value, ...paths(c, w)];
        const same = (/** @type {any} */ x) => [x.value, ...paths(c, x)].some((p) => to.includes(p));
        return c.group.some((/** @type {any} */ g) => g.node.words.some((/** @type {any} */ x) => (x.end <= w.start || x.start >= w.end) && same(x)) || g.node.redirs.some((/** @type {any} */ r) => r.op === '<' && r.target && same(r.target)));
      };
      // gcc -o や curl -o のように、オプションで決めた、書き込む先のファイル
      for (const { opt, add: more } of root.CommandDict.writesOf(info)) if (opt.valueWord) { const w = root.VarValues.optWord(opt); guard(c, w, more ? 'caution' : 'danger'); if (!more && !(name === 'sort' && reread(w))) all(c, w); }
      // git config --file f a b は、f を書き換える
      if (name === 'git' && info.path.some((/** @type {any} */ s) => s.name === 'config') && (args.length > 1 || info.path.length > 1 && !info.path.some((/** @type {any} */ s) => /^(?:get|list)$/.test(s.name)) || has('--unset', '--unset-all', '--add', '--replace-all', '--remove-section', '--rename-section', '-e'))) for (const w of optOf('-f')) guard(c, w, 'danger');
      if (name === 'uniq' && args[1]) { guard(c, args[1], 'danger'); all(c, args[1]); }
      // sed … /etc/hosts | sponge /etc/hosts は、読んだものを書き戻すだけ
      if (name === 'sponge' && !has('-a')) for (const w of args) if (!c.group.some((/** @type {any} */ g) => g.node !== node && g.node.words.some((/** @type {any} */ x) => x.value === w.value))) all(c, w);
      // root 以外の持ち物にするものと、ほかの人が書けるか、パスワードを読めるようにするもの
      const like = /^(?:chown|chgrp|chmod)$/.test(name) ? info.opts.find((/** @type {any} */ o) => o.key === '--reference' && o.value) : null;
      if (like) {
        // /etc/passwd に合わせると、/etc/shadow は、だれでも読めるようになる。控えに合わせるだけなら、伝えない
        const from = tidy(String(like.value));
        for (const w of args) first(c, w, (p) => VITAL.test(p) && !from.replace(/^.*\//, '').startsWith(p.replace(/^.*\//, '')), (p) => add(name === 'chmod' && PUBLIC.test(from) && wrongMode('644', p) ? 'danger' : 'caution', w, OWNER(C(p))));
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

      // setfacl は、chmod と同じ見方で調べる。名前を書いたユーザーやグループの権限は、ほかの人の権限とみなす
      if (name === 'setfacl' && !has('--test') && !has('-d')) {
        const mode = info.opts.filter((/** @type {any} */ o) => /^(?:-m|--set)$/.test(o.key)).flatMap((/** @type {any} */ o) => (o.value || '').split(',')).map((/** @type {string} */ e) => { const m = /^(u|user|g|group|o|other)(?::([^:]*))?:([rwxX]*)-*$/.exec(e.replace(/-(?=.*[rwxX])/g, '')); return m && m[3] && !(m[1][0] === 'u' && /^(?:|root|0)$/.test(m[2] || '')) ? `${m[1][0] === 'g' && !m[2] ? 'g' : 'o'}+${m[3]}` : ''; }).filter(Boolean).join(',');
        if (mode) for (const o of info.operands) for (const p of paths(c, o.word)) {
          if (ENTRY.test(p) && /w/.test(mode)) add('danger', o.word, `${C(p)} の中のファイルを、その人が、足したり入れ替えたりできるようになります。システムが動くのに要るファイルも入れ替えられるので、このマシンを乗っ取られることがあります`);
          else if (VITAL.test(p) && wrongMode(mode, p)) add('danger', o.word, OWNER(C(p)));
        }
      }

      if (name === 'find' && has('-delete')) { const hit = values().found(c).find((/** @type {string} */ p) => VITAL.test(p)); if (hit) add('danger', node, vital(C(hit))); }

      if (name === 'nft' && args[0] && (args[0].value === 'flush' || /^(?:delete|destroy)$/.test(args[0].value) && args[1] && /^(?:table|chain)$/.test(args[1].value)) || name === 'ufw' && args[0] && /^(?:disable|reset)$/.test(args[0].value)) add('danger', node, '通信を止めるルールが効かなくなり、外からつながるようになることがあります。先に、今のルールの控えを取ってください');

      if (name === 'firewall-cmd' && has('--panic-off')) add('caution', node, 'すべての通信を止めていたのをやめるので、また外からつながるようになります。止めた理由が片付いたかを、先に確かめてください');

      if (name === 'aws') root.AwsCheck.check(c, { add, C, shown: () => shown(c), run: (/** @type {any} */ o, /** @type {string | null} */ code) => { if (code === null) add('caution', o, LOST); else { run(o, code); if (fed.unclear(code, c, values())) add('caution', o, LOST); } } });
    }
    at(null);
  }

  // > や < の付いた、まとまり。同じスクリプトを何度も調べるので、読んだものは残しておく
  /** @type {WeakMap<any, any[]>} */
  const blocks = new WeakMap();
  /** @param {any[]} asts @param {(node: any) => void} fn */
  function blocksOf(asts, fn) {
    const all = new Set();
    for (const ast of asts) {
      if (!blocks.has(ast)) {
        /** @type {any[]} */
        const out = [];
        const seen = new Set();
        const go = (/** @type {any} */ n) => {
          if (seen.has(n)) return;
          seen.add(n);
          if (n.type && n.type !== 'simple' && Array.isArray(n.redirs) && n.redirs.length) out.push(n);
          for (const k in n) { const v = n[k]; if (v && typeof v === 'object') go(v); }
        };
        go(ast);
        blocks.set(ast, out);
      }
      for (const n of /** @type {any[]} */ (blocks.get(ast))) all.add(n);
    }
    all.forEach(fn);
  }

  root.CommandInnerRun = { check, inside: () => depth > 0 };
})(typeof window !== 'undefined' ? window : globalThis);
