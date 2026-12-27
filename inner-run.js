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

  // 全体が 1 つの変数か、$( ) の出力で、中身が決まらないか
  /** @param {string} text @param {any} c @param {any} values */
  function unclear(text, c, values) {
    const t = text.trim();
    if (/^\$\((?!\()[\s\S]*\)$|^`[^`]*`$/.test(t)) return true;
    const m = /^\$(?:(\w+|[@*])|\{([^}]*)\})$/.exec(t);
    if (!m) return false;
    const v = values.look((m[1] || m[2]).replace(/\[[@*]\]$/, ''), c);
    return v.lost || !v.list.length;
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
  const PLAIN = /^(?:-|-[uBEIsSObq]+|-[wWT]|--no-warnings|--input-type=\w+)$/;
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
  /** @param {{ text: string, bare: string }} code @param {string} names */
  function callsOf(code, names) {
    /** @type {{ value: string | null, rest: string, at: number }[]} */
    const out = [];
    for (const m of code.bare.matchAll(new RegExp(`(?<![\\w$])(?:${names})(?!\\w)\\s*\\(?\\s*`, 'g'))) {
      const at = m.index + m[0].length;
      if (!/\(\s*$/.test(m[0]) && !/^["']/.test(code.bare.slice(at))) continue;
      const rest = code.text.slice(at);
      out.push({ value: given(rest, at - 1 >= 0 && /\($/.test(code.bare.slice(0, at).trimEnd())), rest, at });
    }
    return out;
  }
  // その中で、ファイルを消すか、コマンドを動かすもの
  /** @param {string} name @param {string} source @param {(code: string) => void} run @param {(level: string, text: string) => void} say @param {number} [deep] */
  function program(name, source, run, say, deep = 0) {
    if (source.length > 20000 || deep > DEEP) return;
    const code = strip(name, source);
    const { bare } = code;
    if (/\b(?:rmtree|remove_tree|rm_rf|rm_r|remove_entry_secure|remove_dir)\b/.test(bare) || /\b(?:rmSync|rmdirSync|rm|rmdir)\s*\(/.test(bare) && /\brecursive\b/.test(bare)) say('danger', 'ディレクトリを中身ごと消します。ごみ箱には入らず、元に戻せません');
    else if (/\b(?:unlink(?:Sync)?|rmSync|rmdir(?:Sync)?|removedirs)\b|\b(?:os|File|FileUtils)\.(?:remove|delete|rm)\b/.test(bare)) say('caution', '消したファイルはごみ箱に入らず、元に戻せません');
    const python = /^python/.test(name);
    let lost = false;
    for (const x of callsOf(code, `system|popen\\d?|shell_exec|passthru|proc_open|check_output|check_call|Popen|getoutput|getstatusoutput|execSync|(?:subprocess\\.)(?:run|call)${python ? '' : '|exec'}`)) {
      if (x.value !== null) run(x.value);
      // db.exec(…) や re.exec(…) のように、コマンドではないもの
      else if (!/^\s*\)/.test(x.rest) && !/[.>]\s*(?:exec)\s*\(\s*$/.test(bare.slice(0, x.at)) && !(name === 'node' && /\bexec\s*\(\s*$/.test(bare.slice(0, x.at)) && !/child_process/.test(source))) lost = true;
    }
    // os.execv('/bin/rm', ['rm', '-rf', '/']) と、spawn('rm', ['-rf', '/'])。先に、動かすもの、次に、渡すものを書く
    for (const m of code.text.matchAll(new RegExp(`(?<![\\w$])(?:(os\\.(?:exec|(?:posix_)?spawn)[a-z]*\\((?:\\s*os\\.P_\\w+\\s*,)?)|(?:spawn|execFile)(?:Sync)?\\()\\s*(${TEXT})\\s*(?:,\\s*([\\s\\S]*))?`, 'g'))) {
      if (bare[m.index] !== code.text[m.index]) continue;
      const args = m[3] ? given(m[3], true) : '';
      run(`${quote(plain(m[2]))} ${m[1] ? (args || '').replace(/^\S+\s*/, '') : args || ''}`);
    }
    if (/(?<![\w$])os\.(?:exec|(?:posix_)?spawn)[a-z]*\(\s*[A-Za-z_](?!s\.P_)/.test(bare)) lost = true;
    // 文字列を、もう一度プログラムとして動かすもの
    for (const x of callsOf(code, python ? '(?<!\\.)(?:eval|exec)' : name === 'node' ? '(?<!\\.)eval|new Function' : '(?<!\\.)eval')) {
      if (x.value !== null) program(name, x.value, run, say, deep + 1); else if (!/^\s*\)/.test(x.rest)) lost = true;
    }
    if (/^(?:perl|ruby)/.test(name) && /(?<![\w.$])eval\s+[$@]?\w/.test(bare)) lost = true;
    if (lost) say('caution', LOST);
    if (/\bsocket\b/i.test(bare) && (/\b(?:dup2|pty|spawn)\b/.test(bare) || /\/bin\/(?:ba)?sh/.test(code.text))) say('danger', REMOTE);
    for (const [path, more] of written(code)) if (VITAL.test(tidy(path))) say(more ? 'caution' : 'danger', vital(root.CommandValues.C(tidy(path))));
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
  const vital = (/** @type {string} */ C) => `${C} は、システムが動くのに要るものです。書き間違えたり、なくなったりすると、ログインできなくなったり、起動しなくなったりします。先に控えを取ってください`;

  const OWNER = (/** @type {string} */ C) => `${C} は、システムが動くのに要るものです。持ち主や権限を間違えると、ログインや sudo ができなくなったり、ほかの人に中身を見られたり書き換えられたりします。今の持ち主と権限を、先に控えてください`;
  const EDIT = 'sed の e は、文字をそのままコマンドとして動かします。何が動くかは、読み込む中身で変わります。先に e を付けずに動かして、確かめてください';
  // /etc//passwd や /etc/./passwd や /etc/../etc/passwd を、/etc/passwd にそろえる
  /** @param {string} path */
  function tidy(path) {
    if (!/^\//.test(path) || !/\/\/|\/\.\.?(?:\/|$)/.test(path)) return path;
    /** @type {string[]} */
    const out = [];
    for (const p of path.split('/')) if (p === '..') out.pop(); else if (p && p !== '.') out.push(p);
    return `/${out.join('/')}${/\/\.{0,2}$/.test(path) && out.length ? '/' : ''}`;
  }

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
    /** @type {any} */
    let kept = null;
    const values = () => kept || (kept = root.VarValues.of(asts, commands));
    // 中身の注意を、node の所に出す
    const run = (/** @type {any} */ node, /** @type {string} */ code) => { if (code.trim()) for (const w of warningsOf(code)) add(w.level, node, w.text); };
    // 文字列を動かすもの。もとのまま読んだときの注意は、もう出ているので、変数を値に置き換えたものだけを調べる
    const runText = (/** @type {any} */ c, /** @type {any} */ node, /** @type {string} */ text, /** @type {string} */ rest = '') => {
      for (const t of values().fill(text, c)) if (t !== text) run(node, t + rest);
      if (unclear(text, c, values())) add('caution', node, LOST);
    };
    // その言葉が表すファイル。変数は、値が決まっているときだけ
    const paths = (/** @type {any} */ c, /** @type {any} */ w) => (!w.dynamic ? [tidy(w.value)] : !c || !w.value.includes('$') || /`|\$\(/.test(w.value) ? [] : values().fill(w.value, c).filter((/** @type {string} */ t) => !/\$/.test(t)).map(tidy));
    // 大事なファイルなら、注意を出す
    const guard = (/** @type {any} */ c, /** @type {any} */ w, /** @type {string} */ level, tell = vital) => { for (const p of paths(c, w)) if (VITAL.test(p)) { add(level, w, tell(C(p))); return; } };
    const redirs = (/** @type {any[]} */ list, /** @type {any} */ c = null) => {
      for (const r of list || []) {
        const t = r.target;
        const hit = t && /[>]/.test(r.op) && paths(c, t).find((/** @type {string} */ p) => VITAL.test(p));
        const kernel = t && />/.test(r.op) && paths(c, t).find((/** @type {string} */ p) => /^\/proc\/sys\/(?!vm\/drop_caches$)./.test(p));
        if (kernel) add('caution', r, KERNEL);
        if (hit) add(/>>/.test(r.op) ? 'caution' : 'danger', r, vital(C(hit)));
      }
    };
    // { …; } > /etc/passwd のように、まとまりに付いたもの
    if (/>[>|&]?\s*["']?\//.test(src)) blocksOf(asts, (n) => { at(null); redirs(n.redirs); });

    for (const c of commands) {
      const { node, info } = c;
      if (c.dead && !info.foreign || info.items.some((/** @type {any} */ i) => i.type === 'unknown' && /^--(?:help|version)$/.test(i.name))) continue;
      at(c);
      if (SHELL.test(info.name || '') && info.opts.some((/** @type {any} */ o) => o.key === '-n')) continue; // 文法を調べるだけ
      redirs(node.redirs, c);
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
          if (inner.some((/** @type {string} */ n) => /^(?:.*\/)?(?:curl|wget)$/.test(n))) add('danger', head, NET);
          else if (mute) run(node, rest);
          else if (found.length === 1 && !found[0].dynamic) run(node, `${found[0].text} ${rest}`);
          else if (!/^(?:which|command|type|whence|readlink|realpath)$/.test(inner[0] || '')) add('caution', head, LOST);
        } else if (/^"?\$(?:\w+|\{\w+(?:\[[@*]\])?\})"?$/.test(head.text)) {
          const own = head.text.replace(/"/g, '');
          const rest = node.words.slice(node.words.indexOf(head) + 1).map((/** @type {any} */ w) => ` ${w.text}`).join('');
          for (const t of values().fill(own, c)) if (t !== own) run(node, t + rest);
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
      if (name === 'eval' && args.some((/** @type {any} */ w) => w.dynamic)) for (const t of values().fill(args.map((/** @type {any} */ w) => w.value).join(' '), c)) if (t !== args.map((/** @type {any} */ w) => w.value).join(' ')) run(node, t);

      // echo … | bash
      if (SHELL.test(name) && !has('-c') && (!args.length || args[0].value === '-' || has('-s')) && !node.redirs.some((/** @type {any} */ r) => /^<<-?$/.test(r.op) || r.op === '<')) stdin(c, node, add, run, values(), STDIN);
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
      } else if (LANG.test(name) && words.every((/** @type {any} */ w) => PLAIN.test(w.value))) {
        const doc = node.redirs.find((/** @type {any} */ r) => /^<<-?$/.test(r.op) && r.body);
        if (doc) program(name, doc.body.text, (t) => run(node, t), say);
        else if (!node.redirs.some((/** @type {any} */ r) => r.op === '<')) stdin(c, node, add, (n, t) => program(name, t, (x) => run(n, x), say), values(), FEED);
      }
      if (/^[gmn]?awk$/.test(name) && !has('-f') && args[0]) awk(args[0].value, (t) => run(node, t), say);
      if (/^g?sed$/.test(name) && !has('--sandbox')) {
        const codes = has('-e') ? info.opts.filter((/** @type {any} */ o) => o.key === '-e' && o.valueWord).map((/** @type {any} */ o) => o.value) : has('-f') || !args[0] ? [] : [args[0].value];
        const { runs, opened } = root.CommandValues.sedScan(codes.join('\n'), { extended: has('-E'), part: true });
        for (const t of runs) { if (t) run(node, t); if (t === null) say('caution', EDIT); }
        for (const f of opened) if (VITAL.test(tidy(f))) say('danger', vital(C(tidy(f))));
        // -i.bak なら、元のファイルが残る
        if (has('-i') && !info.opts.some((/** @type {any} */ o) => o.key === '-i' && o.value)) for (const w of args.slice(has('-e', '-f') ? 0 : 1)) guard(c, w, 'caution');
      }
      if (/^(?:perl|ruby)$/.test(name) && code && words.some((/** @type {any} */ w) => /^-[a-zA-Z0-9]*i/.test(w.value) && w !== code)) for (const w of words.slice(words.indexOf(code) + 1)) guard(c, w, 'caution');

      // 大事なファイルへの書き込みと、移動
      const last = args[args.length - 1];
      const optOf = (/** @type {string[]} */ ...keys) => info.opts.filter((/** @type {any} */ o) => keys.includes(o.key) && o.valueWord).map((/** @type {any} */ o) => o.valueWord);
      if (name === 'tee' && args.some((/** @type {any} */ w) => paths(c, w).some((/** @type {string} */ p) => /^\/proc\/sys\/(?!vm\/drop_caches$)./.test(p)))) add('caution', node, KERNEL);
      if (name === 'tee' || name === 'sponge') for (const w of args) guard(c, w, has('-a') ? 'caution' : 'danger');
      if (/^(?:cp|mv|install|ln|rsync|scp)$/.test(name) && !has('-d', '--dry-run')) {
        const into = /^(?:rsync|scp)$/.test(name) ? [] : optOf('-t');
        const from = into.length ? args : args.slice(0, -1);
        const to = into[0] || (args.length > 1 ? last : null);
        if (to) {
          if (!into.length) guard(c, to, 'danger');
          // cp passwd /etc/ のように、ディレクトリの中に、同じ名前で入れるもの
          const hit = paths(c, to).flatMap((/** @type {string} */ d) => from.flatMap((/** @type {any} */ w) => paths(c, w).map((/** @type {string} */ f) => tidy(`${d}/${f.replace(/^.*\/(?=.)/, '')}`)))).find((/** @type {string} */ p) => VITAL.test(p) && !/\/$/.test(p));
          if (hit && !paths(c, to).some((/** @type {string} */ p) => VITAL.test(p))) add('danger', to, vital(C(hit)));
        }
        if (name === 'mv') for (const w of from) for (const p of paths(c, w)) if (VITAL.test(p) || VITAL_DIR.test(p) && (w.glob || !/\*/.test(p))) add('danger', w, vital(C(p)));
      }
      if (/^(?:rm|unlink|truncate|shred)$/.test(name)) for (const w of args) guard(c, w, 'danger');
      if (name === 'dd') for (const w of words) if (/^of=/.test(w.value)) guard(c, { dynamic: w.dynamic, value: w.value.slice(3), start: w.start, end: w.end }, 'danger');
      if (/^(?:curl|sort)$/.test(name)) for (const w of optOf('-o')) guard(c, w, 'danger');
      if (name === 'wget') for (const w of optOf('-O')) guard(c, w, 'danger');
      // root 以外の持ち物にするものと、ほかの人が書けるか、パスワードを読めるようにするもの
      if (name === 'chown' && args.length > 1 && !args[0].dynamic && !/^(?:(?:root|0)?(?:[:.].*)?)$/.test(args[0].value)) for (const w of args.slice(1)) guard(c, w, 'danger', OWNER);
      if (name === 'chmod' && args.length > 1 && !args[0].dynamic) {
        const mode = args[0].value;
        const open = /^[0-7]+$/.test(mode) ? parseInt(mode, 8) : /(?:^|,)(?:[ugoa]*[oa][ugoa]*)?[+=][rwxXst]*w/.test(mode) ? 2 : /(?:^|,)(?:[ugoa]*[oa][ugoa]*)?[+=][rwxXst]*r/.test(mode) ? 4 : 0;
        if (open & 6) for (const w of args.slice(1)) if (open & 2 || paths(c, w).some((/** @type {string} */ p) => /^\/etc\/(?:g?shadow|sudoers)/.test(p))) guard(c, w, 'danger', OWNER);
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

  // 標準入力で受け取ったものを、シェルなどが動かすとき。why は、中身が見えないときに出す文
  /** @param {any} c @param {any} node @param {Add} add @param {(node: any, code: string) => void} run @param {any} values @param {string} why */
  function stdin(c, node, add, run, values, why) {
    const given = (/** @type {string} */ text) => {
      for (const t of values.fill(text, c)) run(node, t);
      if (unclear(text, c, values)) add('caution', node, LOST);
    };
    // sudo bash の bash のように、外側のコマンドが受け取っているとき。ssh の先のシェルも同じ
    for (let up = c; up; up = up.parent) {
      const here = up.node.redirs.filter((/** @type {any} */ r) => r.op === '<<<' && r.target).pop();
      if (here) { given(here.target.value); return; }
      if (up.prev) break;
    }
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
    if (text === null) add('caution', node, why); else given(text);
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
