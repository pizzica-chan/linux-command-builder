/*
 * コマンドの文字列を bash か zsh の文法で分けて木にする。
 * 入力の途中でも画面を動かせるように、誤りがあっても止まらず、読めた所までの木と誤りの一覧を返す。
 *
 * 木の部品（どれも start と end に、入力の中の位置を持つ）
 *   script    items: [{ node, op }]。op は次との間の記号（; && || & 改行）
 *   pipeline  negated、timed、cmds、pipes（| と |&）
 *   simple    assigns（変数の代入）、words、redirs
 *   subshell / group / if / loop / for / cfor / case / func / cond / arith  複合コマンド
 *   word      parts と、引用符を外した値 value。dynamic は、実行するまで値が決まらない部分があるか
 */
(function (root) {
  'use strict';

  // スクリプトや、-c に書いた文字を動かすシェル
  const SHELL = /^(?:sh|bash|zsh|dash|ksh|mksh|ash)$/;
  // 書き方は少し違うが、rm x; ls のようにコマンドを並べるところは同じシェル
  const LIKE = /^(?:fish|csh|tcsh|xonsh|nu|elvish|pwsh|powershell)$/;
  const RESERVED = new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'in', 'function', 'select', '{', '}', '[[', '!', 'time', 'coproc']);
  const CLOSERS = new Set(['then', 'else', 'elif', 'fi', 'do', 'done', 'esac', '}']);
  const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*(?:\[(?:[^[\]]|\[[^\]]*\])*\])?\+?=/;
  const MAX_DEPTH = 60;
  // zsh では、番号や、[ ] の中に空白のある名前にも代入できる
  const ZSH_ASSIGN = /^(?:[A-Za-z_][A-Za-z0-9_]*|\d+)(?:\[(?:[^[\]]|\[[^\]]*\])*\])?\+?=/;
  // bash にはなく、zsh だけにあるコマンド
  const ZSH_COMMANDS = new Set('setopt unsetopt autoload bindkey zstyle zmodload compinit bashcompinit compdef zle vared whence emulate add-zsh-hook zcompile zparseopts zformat zmv zcp zln zargs promptinit vcs_info print noglob nocorrect rehash unfunction sched where functions unhash disable limit unlimit integer float chdir ttyctl zselect strftime getln pushln add-zle-hook-widget compaudit prompt private bye ztie zcalc zsh-defer zinit zplug antigen antidote'.split(' '));

  // bash にもあるコマンドで、zsh だけのオプション（alias -g、typeset -U、read -q、set -o extendedglob など）を書いているか
  // read "x?聞く文" は zsh の書き方。read -p "OK? " x は、bash で聞く文を書くもの
  const ZSH_OPTIONS = /^(?:alias[ \t]+-[gs]\b|(?:typeset|local|export|declare)[ \t]+-[A-Za-z]*[UTZLRE]|cd[ \t]+[-+]\d+[ \t]*(?:$|[;&|\n])|history[ \t]+-\d|fc[ \t]+-[WRAPIp]\b|read[ \t]+(?:-[a-zA-Z]*(?:A|q|k\d*)\b|(?:-(?!\w*[pdiau][ \t])\w+[ \t]+)*["']\w*\?)|hash[ \t]+-d[ \t]+\w+=|print[ \t]+-[lPrnz]|set[ \t]+(?:[-+][A-Za-z]+[ \t]+)*[-+][A-Za-z]*o[ \t]+(?:no_?)?(?:extended_?glob|null_?glob|no_?match|glob_?dots|prompt_?subst|auto_?cd|auto_?pushd|sh_?word_?split|share_?history|ksh_?arrays|correct(?:_?all)?|err_?return|interactive_?comments|equals|beep|hist_\w+)\b)/;

  // *(.om[1]) のように、ファイルの条件を書いているとみなす語。bash では *( ) が「繰り返し」になるので、迷わない形だけにする
  const ZSH_FILES = /\*\([\^,.\/@=*%rwxNDns-]*(?:[.\/@=ND]|[oO][nLmac]|[mac][Mwhms]?[-+]?\d+|L[kmp]?[-+]?\d+|\[-?\d+(?:,-?\d+)?\]|:[htre])+\)$/;

  // zsh の文法で読むか。null なら、中身から決める
  /** @type {boolean | null} */
  let dialect = null;
  // fn の中で読むものは、すべて同じ文法で読む
  /** @template T @param {boolean} zsh @param {() => T} fn @returns {T} */
  function within(zsh, fn) {
    const before = dialect;
    dialect = zsh;
    try { return fn(); } finally { dialect = before; }
  }
  // 1 行目から、何の文法で書いたものかを調べる。分からなければ null
  /** @param {string} src @returns {boolean | null} */
  function declared(src) {
    const first = /^[^\n]*/.exec(src)[0];
    if (/^#(?:compdef|autoload)\b/.test(first)) return true;
    const m = /^#!.*?\b(zsh|bash|sh|dash|ksh)\b/.exec(first);
    return m ? m[1] === 'zsh' : null;
  }

  // zsh を決めないで呼ぶと、まず bash として読む。zsh だけの書き方があって、zsh なら読めるときは、zsh として読む
  /** @param {string} src @param {number} [base] @param {boolean | null} [zsh] @returns {ShellParsed} */
  function parse(src, base = 0, zsh = dialect) {
    const out = choose(src, base, zsh);
    const head = /^#!.*/.exec(src);
    if (head || /noglob|no_glob|\bset\s[^\n;]*-\w*f|:\/\/[^\s]*[?*[]/i.test(src)) settle(out.ast, { off: Boolean(head && !out.zsh && /\s-\w*f/.test(head[0])), posix: Boolean(head && /^#!\s*(?:\S*\/env\s+)?(?:\S*\/)?(?:sh|dash)\b/.test(head[0])) }, src, out.zsh);
    return out;
  }
  function choose(src, base, zsh) {
    const fixed = zsh === null || zsh === undefined ? declared(src) : zsh;
    if (fixed !== null) return read(src, base, fixed);
    const bash = read(src, base, false);
    if (!bash.zshOnly && !bash.errors.length) return bash;
    // zsh で動いているかを調べて分けているものは、どちらでも動くように書いてあるので、bash として読む
    if (!bash.errors.length && /\bZSH_VERSION\b/.test(src)) return bash;
    const other = read(src, base, true);
    return bash.zshOnly || (other.zshOnly && !other.errors.length) ? other : bash;
  }

  function read(src, base, zsh) {
    let i = 0;
    // zsh だけの書き方があったか
    let zshOnly = false;
    let goesOn = false; // \ で終わっているか。シェルに打つと、次の行に続く
    let depth = 0;
    const n = src.length;
    const errors = [];
    const comments = [];
    /** @type {Span[]} */
    const keywords = [];
    let pendingHeredocs = [];

    const at = (s) => src.startsWith(s, i);
    const error = (message, start, end, incomplete = false) => {
      errors.push({ message, start: base + start, end: base + Math.max(end, start), incomplete });
    };
    const span = (node, start, end) => {
      node.start = base + start;
      node.end = base + end;
      // 条件と計算と、引用符のない $x の分け方は、シェルによって違う
      if (zsh && /^(?:word|case|cond|arith|arithcmd|cfor)$/.test(node.type)) node.zsh = true;
      return node;
    };

    // ---------- 空白、コメント、改行 ----------

    function skipBlank() {
      for (;;) {
        const c = src[i];
        if (c === ' ' || c === '\t' || c === '\r') i++;
        else if (c === '\\' && src[i + 1] === '\n') i += 2;
        else if (c === '\\' && src[i + 1] === '\r' && src[i + 2] === '\n') i += 3;
        else if (c === '#' && (i === 0 || /[\s;&|()]/.test(src[i - 1]))) {
          const start = i;
          while (i < n && src[i] !== '\n') i++;
          // 先を読んで戻ったときに、同じコメントを 2 度入れない
          if (!comments.some((x) => x.start === base + start)) comments.push(span({ type: 'comment', text: src.slice(start, i) }, start, i));
        } else return;
      }
    }

    function readNewline() {
      i++;
      const list = pendingHeredocs;
      pendingHeredocs = [];
      for (const doc of list) readHeredoc(doc);
    }

    function skipNewlines() {
      for (;;) {
        skipBlank();
        if (src[i] !== '\n') return;
        readNewline();
      }
    }

    function readHeredoc(redir) {
      const start = i;
      const strip = redir.op === '<<-';
      while (i < n) {
        let eol = src.indexOf('\n', i);
        if (eol < 0) eol = n;
        let line = src.slice(i, eol);
        if (strip) line = line.replace(/^\t+/, '');
        if (line === redir.target.value) {
          redir.body = span({ type: 'heredoc', text: src.slice(start, i), inner: redir.target.quoted ? [] : readInner(start, i) }, start, i);
          redir.bodyEnd = base + eol;
          i = Math.min(eol + 1, n);
          // 次の文との区切りになる改行を残す
          if (i > eol) i = eol;
          return;
        }
        i = Math.min(eol + 1, n);
        if (eol === n) break;
      }
      redir.body = span({ type: 'heredoc', text: src.slice(start, n) }, start, n);
      redir.bodyEnd = base + n;
      error(`ヒアドキュメントの終わりの行「${redir.target.value}」がありません`, redir.start - base, redir.end - base, true);
    }

    // ---------- 単語 ----------

    const isMeta = (c) => c === undefined || c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '|' || c === '&' || c === ';' || c === '(' || c === ')' || c === '<' || c === '>';

    // ${ のあとから、対応する } の次まで進む。中にある $( ) などは inner に入れる。} がなければ false
    // " の中では、' は普通の文字になる。ただし、形で切り取る書き方（# や % や /）では、そこでも引用符になる
    function skipBraces(double, inner) {
      const quotes = !double || !zsh && /^!?(?:[A-Za-z_]\w*|\d+|[@*#?$!-])(?:\[[^\]]*\])?[#%/^,]/.test(src.slice(i, i + 200));
      let q = false;
      while (i < n) {
        const d = src[i];
        if (d === '\\') i += 2;
        else if (d === '"') { q = !q; i++; } else if (d === "'" && quotes && !q) { const e = src.indexOf("'", i + 1); i = e < 0 ? n : e + 1; } else if (d === '`') inner.push(readBacktick(double || q));
        else if (d === '$') { const part = readDollar(double || q); if (part) inner.push(part); else i++; } else if (d === '}' && !q) { i++; return true; } else i++;
      }
      i = Math.min(i, n);
      return false;
    }

    // 計算式やヒアドキュメントの中にある $( ) や変数。bash も動かすときまで調べないので、中の誤りは知らせない
    /** @param {number} from @param {number} to @returns {any[]} */
    function readInner(from, to) {
      const keep = [i, errors.length, zshOnly];
      const out = [];
      i = from;
      while (i < to) {
        if (src[i] === '\\') i += 2;
        else if (src[i] === '`' || src[i] === '$') {
          const wrong = errors.length;
          const at0 = i;
          const p = src[i] === '`' ? readBacktick(true) : readDollar(true);
          if (!p) i++;
          else if (i > to || errors.length > wrong) { errors.length = wrong; i = at0 + 1; } else out.push(p);
        } else i++;
      }
      [i, errors.length, zshOnly] = /** @type {[number, number, boolean]} */ (keep);
      return out;
    }

    // $ で始まる部分。$ が普通の文字なら null を返す。double は、" の中にあるか
    function readDollar(double = false) {
      const start = i;
      const c = src[i + 1];
      if (c === '(' && src[i + 2] === '(') {
        const end = findArithEnd(i + 3);
        if (end >= 0) {
          const text = src.slice(i + 3, end);
          const inner = readInner(i + 3, end);
          i = end + 2;
          return span({ type: 'arith', text, inner }, start, i);
        }
        if (openArith(i + 3)) return span({ type: 'arith', ...restOfArith(i + 3, start, '$((') }, start, n);
      }
      if (c === '(') {
        i += 2;
        const body = readNested(')', start, '$( に対応する ) がありません');
        return span({ type: 'command', body }, start, i);
      }
      if (c === '{') {
        i += 2;
        const inner = [];
        const closed = skipBraces(double, inner);
        if (!closed) error('${ に対応する } がありません', start, i, true);
        const text = src.slice(start + 2, closed ? i - 1 : i);
        if (/^(?:\(|[=~^+](?=[\w$^=~({@*])|[#^=~]*\$[{(]|[#^=~]*"\$)/.test(text) || zshTail(text)) zshOnly = true;
        if (zsh) return span(zshParam(text, start + 2, inner), start, i);
        const m = /^([#!]?)([A-Za-z_][A-Za-z0-9_]*|\d+|[@*#?$!-])(\[[^\]]*\])?([\s\S]*)$/.exec(text);
        return span({ type: 'param', name: m ? m[2] : text, prefix: m ? m[1] : '', index: m && m[3] ? m[3] : '', rest: m ? m[4] : '', braces: true, inner }, start, i);
      }
      // $[1+2] は、$((1+2)) の古い書き方
      if (c === '[') {
        const len = indexLength(src.slice(i + 1));
        if (!len) return null;
        i += 1 + len;
        return span({ type: 'arith', text: src.slice(start + 2, i - 1), inner: readInner(start + 2, i - 1) }, start, i);
      }
      if (zsh) return readZshDollar();
      if (c === '+' && /[A-Za-z_]/.test(src[i + 2] || '')) zshOnly = true;
      // $#a は、bash では $# と a。$0:h と $path[1] は、bash では普通の文字が続くだけなので、普通は書かない
      if (!double && /^\$(?:#[A-Za-z_]|0:[AaPht](?::[hter])*(?![\w:])|(?:path|fpath|argv|commands|functions|pipestatus)\[)/.test(src.slice(i, i + 40))) zshOnly = true;
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$!-])/.exec(src.slice(i, i + 200));
      if (!m) return null;
      let name = m[1];
      if (/^[A-Za-z_]/.test(name)) {
        let j = i + 1;
        while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
        name = src.slice(i + 1, j);
      }
      i += 1 + name.length;
      return span({ type: 'param', name, prefix: '', index: '', rest: '', braces: false }, start, i);
    }

    // ${file:t} や ${a[2,-1]} のように、後ろの部分が zsh だけの書き方か。${s:i} の i のように、同じ名前の変数があるときは bash とみなす
    /** @param {string} text */
    function zshTail(text) {
      const m = /^#?\w+(\[[^\]]*\])?((?::[AaPQhtrelu]\d?)*)$/.exec(text);
      if (!m) return /^\w+:(?:[|*]\w|#)/.test(text);
      if (m[1] && /^\[(?:-?\d+,-?\d+|\([a-zA-Z]+\).*)\]$/.test(m[1])) return true;
      const letters = m[2].replace(/[:\d]/g, '');
      return Boolean(letters) && ![...letters].some((c) => new RegExp(`(?:^|[^\\w$])${c}(?:=|\\+\\+|--|[-+]=)|(?:for|read|local|declare)\\s+(?:-\\w+\\s+)*${c}\\b`).test(src));
    }
    // [ から、対応する ] の次までの長さ。なければ 0
    /** @param {string} text */
    function indexLength(text) {
      let level = 0;
      for (let j = 0; j < text.length; j++) {
        if (text[j] === '\\') j++;
        else if (text[j] === '[') level++;
        else if (text[j] === ']' && --level === 0) return j + 1;
        else if (text[j] === '\n') return 0;
      }
      return 0;
    }
    // zsh の ${ } の中身。flags は ( ) の中の指定、marks は名前の前の記号、nested は名前の代わりに書いた ${ } や $( )
    /** @param {string} text @param {number} at0 @param {any[]} inner @returns {any} */
    function zshParam(text, at0, inner) {
      const f = /^\(((?:[^()\\]|\\.|\([^()]*\))*)\)/.exec(text);
      let k = f ? f[0].length : 0;
      let marks = '';
      while (/[=~^+#]/.test(text[k] || '') && /[\w$"{:@*#?!^=~+([-]/.test(text[k + 1] || '') && !(text[k] === '#' && /^#[:-]/.test(text.slice(k)))) marks += text[k++];
      const rest = text.slice(k);
      const q = rest[0] === '"' ? 1 : 0;
      const nested = rest[q] === '$' ? inner.find((x) => x.start === base + at0 + k + q) || null : null;
      let name = '';
      if (nested) k = nested.end - base - at0 + (q && text[nested.end - base - at0] === '"' ? 1 : 0);
      else if (q) { const e = text.indexOf('"', k + 1); name = text.slice(k, e < 0 ? text.length : e + 1); k += name.length; } else {
        const m = /^(?:[A-Za-z_]\w*|\d+|[@*#?$!-])/.exec(rest);
        name = m ? m[0] : '';
        k += name.length;
      }
      let index = '';
      while (text[k] === '[') { const len = indexLength(text.slice(k)); if (!len) break; index += text.slice(k, k + len); k += len; }
      return { type: 'param', name, prefix: marks.includes('#') ? '#' : '', index, rest: text.slice(k), braces: true, inner, z: { flags: f ? f[1] : '', marks: marks.replace('#', ''), nested } };
    }
    // zsh の、{ } のない $ の書き方。$x[1] や $x:t のように、後ろまで変数の書き方になる
    function readZshDollar() {
      const start = i;
      const m = /^\$([=~^+#]*)([A-Za-z_]\w*|\d+|[@*#?$!-])/.exec(src.slice(i, i + 300));
      if (!m) return null;
      // $# だけなら、引数の数
      const alone = /^#+$/.test(m[1] + m[2]) || (m[1].endsWith('#') && /^[@*#?$!-]$/.test(m[2]) && !/^[@*]$/.test(m[2]));
      const marks = alone ? '' : m[1];
      const name = alone ? '#' : m[2];
      i += alone ? 2 : m[0].length;
      let index = '';
      while (src[i] === '[') {
        const len = indexLength(src.slice(i, i + 500));
        if (!len) break;
        index += src.slice(i, i + len);
        i += len;
      }
      const mods = /^(?::(?:g?s([/,|#%@])(?:(?!\1)[^\s"]|\\.)*\1(?:(?!\1)[^\s"]|\\.)*\1?|[aAcehlpPqQrtux]\d*(?![\w])))+/.exec(src.slice(i, i + 200));
      const rest = mods ? mods[0] : '';
      i += rest.length;
      if (/[=~^+]/.test(marks)) zshOnly = true;
      return span({ type: 'param', name, prefix: marks.includes('#') ? '#' : '', index, rest, braces: false, inner: [], z: { flags: '', marks: marks.replace('#', ''), nested: null } }, start, i);
    }

    // (( の中から、対応する )) の位置を探す。なければ -1
    function findArithEnd(from) {
      let level = 0;
      for (let j = from; j < n; j++) {
        if (src[j] === '(') level++;
        else if (src[j] === ')') {
          if (level === 0) return src[j + 1] === ')' ? j : -1;
          level--;
        }
      }
      return -1;
    }

    // (( ( ) )) の書きかけか。$((1+ や $((1+2) のように、閉じる前に終わっているもの。((ls); pwd) のように、中で閉じて続くものは違う
    /** @param {number} from */
    function openArith(from) {
      let level = 0;
      for (let j = from; j < n; j++) {
        if (src[j] === '(') level++;
        else if (src[j] === ')' && level-- === 0) return !src.slice(j + 1).trim();
      }
      return true;
    }
    // 書きかけの計算。終わりまでを、計算の中として読む
    /** @param {number} from @param {number} start @param {string} mark */
    function restOfArith(from, start, mark) {
      // $((1+2) の終わりの ) は、計算の中ではなく、閉じる )) の 1 つめ
      let level = 0;
      let end = from;
      while (end < n && !(src[end] === ')' && level === 0)) { if (src[end] === '(') level++; else if (src[end] === ')') level--; end++; }
      const text = src.slice(from, end).trimEnd();
      const inner = readInner(from, from + text.length);
      error(`${mark} に対応する )) がありません`, start, n, true);
      i = n;
      return { text, inner };
    }

    // かっこの中のコマンド。閉じる記号まで読む
    function readNested(close, start, message) {
      if (++depth > MAX_DEPTH) {
        error('入れ子が深すぎるので、読むのをやめました', start, n);
        i = n;
        depth--;
        return span({ type: 'script', items: [] }, n, n);
      }
      const outer = pendingHeredocs;
      pendingHeredocs = [];
      const body = parseScript([close]);
      pendingHeredocs = outer;
      depth--;
      skipBlank();
      if (src[i] === close) i++;
      else error(message, start, i, true);
      return body;
    }

    // double は、" の中にあるか
    function readBacktick(double = false) {
      const start = i;
      let j = i + 1;
      while (j < n && src[j] !== '`') j += src[j] === '\\' ? 2 : 1;
      const closed = j < n;
      const inner = src.slice(start + 1, Math.min(j, n));
      i = closed ? j + 1 : n;
      if (!closed) error('` に対応する ` がありません', start, n, true);
      if (!inner.includes('\\')) {
        const sub = read(inner, base + start + 1, zsh);
        errors.push(...sub.errors);
        return span({ type: 'command', body: sub.ast, tick: true }, start, i);
      }
      // ` の中では、\` \$ \\（" の中なら \" も）の \ が先に外れる。外してから読み、位置を元に戻す
      const off = double ? /[`$\\"]/ : /[`$\\]/;
      let clean = '';
      const from = [];
      const to = [];
      for (let k = 0; k < inner.length; k++) {
        from.push(k);
        if (inner[k] === '\\' && k + 1 < inner.length && off.test(inner[k + 1])) k++;
        clean += inner[k];
        to.push(k + 1);
      }
      from.push(inner.length);
      const sub = read(clean, 0, zsh);
      const at = base + start + 1;
      const seen = new Set();
      const back = (/** @type {any} */ x) => {
        if (!x || typeof x !== 'object' || seen.has(x)) return;
        seen.add(x);
        if (Array.isArray(x)) { x.forEach(back); return; }
        for (const k of Object.keys(x)) if (typeof x[k] === 'object') back(x[k]);
        if (typeof x.valueStart === 'number') x.valueStart = at + from[x.valueStart];
        if (typeof x.start !== 'number') return;
        const end = x.end > x.start ? to[x.end - 1] : from[x.end];
        x.start = at + from[x.start];
        x.end = at + end;
        if (x.parts && typeof x.text === 'string') x.text = src.slice(x.start - base, x.end - base);
        // 書き換えると \ がずれるので、組み立てる欄では変えない
        if (x.type === 'simple') x.escaped = true;
      };
      back([sub.ast, sub.errors]);
      errors.push(...sub.errors);
      return span({ type: 'command', body: sub.ast, tick: true }, start, i);
    }

    function readDouble() {
      const start = i;
      i++;
      const parts = [];
      let text = '';
      let from = i;
      const flush = () => { if (text) parts.push(span({ type: 'text', value: text }, from, i)); text = ''; };
      while (i < n && src[i] !== '"') {
        const c = src[i];
        if (c === '\\' && i + 1 < n) {
          const d = src[i + 1];
          text += d === '\n' ? '' : '$`"\\'.includes(d) ? d : `\\${d}`;
          i += 2;
        } else if (c === '`') {
          flush();
          parts.push(readBacktick(true));
          from = i;
        } else if (c === '$') {
          const save = i;
          const before = text;
          text = '';
          const part = readDollar(true);
          if (part) {
            if (before) parts.push(span({ type: 'text', value: before }, from, save));
            parts.push(part);
            from = i;
          } else {
            text = `${before}$`;
            i = save + 1;
          }
        } else {
          text += c;
          i++;
        }
      }
      flush();
      if (i < n) i++;
      else error('" に対応する " がありません', start, n, true);
      return span({ type: 'double', parts }, start, i);
    }

    const ANSI = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
    function readAnsi() {
      const start = i;
      i += 2;
      let value = '';
      while (i < n && src[i] !== "'") {
        if (src[i] !== '\\') { value += src[i++]; continue; }
        const rest = src.slice(i + 1, i + 12);
        const m = /^(?:x([0-9A-Fa-f]{1,2})|u([0-9A-Fa-f]{1,4})|U([0-9A-Fa-f]{1,8})|([0-7]{1,3}))/.exec(rest);
        if (m) {
          const code = parseInt(m[1] || m[2] || m[3] || m[4], m[4] ? 8 : 16);
          value += code <= 0x10ffff ? String.fromCodePoint(code) : '';
          i += 1 + m[0].length;
        } else if (rest) {
          value += rest[0] in ANSI ? ANSI[rest[0]] : `\\${rest[0]}`;
          i += 2;
        } else i++;
      }
      if (i < n) i++;
      else error("$' に対応する ' がありません", start, n, true);
      return span({ type: 'single', value, ansi: true }, start, i);
    }

    // ここから単語を始められないか
    // 語を 1 つ読む。語にならない記号の前や、zsh の } のように 1 文字も読めない所では null を返す。
    // 語を続けて読む繰り返しは、必ずこれを使う。readWord は空の語を返すことがあり、同じ所を読み続けてしまう
    function takeWord() {
      if (stopsWord()) return null;
      const before = i;
      const w = readWord();
      return i > before ? w : null;
    }

    function stopsWord() {
      const c = src[i];
      if (!isMeta(c)) return false;
      if ((c === '<' || c === '>') && src[i + 1] === '(') return false;
      return !(zsh && (c === '(' ? src[i + 1] !== ')' : c === '<' && ZSH_RANGE.test(src.slice(i, i + 40))));
    }

    // 単語を 1 つ読む。inCond は [[ ]] の中か（正規表現の | や ( を単語の一部として読む）。
    // upTo までは、空白があっても単語の一部とする（zsh の h[a b]=1）
    function readWord(inCond, upTo = 0) {
      const start = i;
      const parts = [];
      let text = '';
      let from = i;
      let level = 0;
      let braces = 0;
      const flush = (end) => { if (text) parts.push(span({ type: 'text', value: text }, from, end)); text = ''; };
      while (i < n) {
        const c = src[i];
        if (inCond && (c === '(' || c === '|' || c === ')') && inCond.regex) {
          if (c === '(') level++;
          if (c === ')') { if (!level) break; level--; }
          text += c;
          i++;
          continue;
        }
        if ((c === '<' || c === '>' || (zsh && c === '=' && i === start)) && src[i + 1] === '(') {
          if (c === '=') zshOnly = true;
          flush(i);
          const s = i;
          i += 2;
          const body = readNested(')', s, `${c}( に対応する ) がありません`);
          parts.push(span({ type: 'procsub', dir: c, body }, s, i));
          from = i;
          continue;
        }
        // extglob の !(…) や *(…)
        if (!zsh && c === '(' && i > start && '?*+@!'.includes(src[i - 1]) && text) {
          const close = matchParen(i);
          if (close > 0) {
            text += src.slice(i, close + 1);
            i = close + 1;
            continue;
          }
        }
        // 配列の代入 a=(1 2 3)
        if (c === '(' && !level && src[i - 1] === '=' && (zsh ? ZSH_ASSIGN.test(src.slice(start, i)) : !parts.length && ASSIGN.test(text) && text.endsWith('='))) {
          flush(i);
          parts.push(readArray());
          from = i;
          break;
        }
        if (zsh) {
          // zsh の *(.) や (a|b) は、( ) の中の空白や | も単語の一部になる
          if (c === '(' && (level || src[i + 1] !== ')')) {
            if (!level && closeParen(i) < 0) { error('( に対応する ) がありません', i, n, true); i = n; break; }
            level++; text += c; i++;
            continue;
          }
          if (level && isMeta(c) && c !== '\n') { if (c === ')') level--; text += c; i++; continue; }
          if (i < upTo && (c === ' ' || c === '\t')) { text += c; i++; continue; }
          const range = c === '<' && ZSH_RANGE.exec(src.slice(i, i + 40));
          if (range) { text += range[0]; i += range[0].length; zshOnly = true; continue; }
          // 対応する { のない } は、{ } の終わりになる
          if (c === '{') braces++;
          if (c === '}' && braces-- === 0) break;
        }
        if (isMeta(c)) break;
        if (c === '\\') {
          if (i + 1 >= n) { text += '\\'; i++; goesOn = true; continue; }
          if (src[i + 1] === '\n') { i += 2; continue; }
          flush(i);
          parts.push(span({ type: 'escape', value: src[i + 1] }, i, i + 2));
          i += 2;
          from = i;
          continue;
        }
        if (c === "'") {
          flush(i);
          const s = i;
          const close = src.indexOf("'", i + 1);
          i = close < 0 ? n : close + 1;
          if (close < 0) error("' に対応する ' がありません", s, n, true);
          parts.push(span({ type: 'single', value: src.slice(s + 1, close < 0 ? n : close) }, s, i));
          from = i;
          continue;
        }
        if (c === '"' || (c === '$' && src[i + 1] === '"')) {
          flush(i);
          if (c === '$') i++;
          parts.push(readDouble());
          from = i;
          continue;
        }
        if (c === '$' && src[i + 1] === "'") {
          flush(i);
          parts.push(readAnsi());
          from = i;
          continue;
        }
        if (c === '`') {
          flush(i);
          parts.push(readBacktick());
          from = i;
          continue;
        }
        if (c === '$') {
          const s = i;
          const kept = text;
          const part = readDollar();
          if (part) {
            if (kept) parts.push(span({ type: 'text', value: kept }, from, s));
            text = '';
            parts.push(part);
            from = i;
            continue;
          }
          i = s;
        }
        text += c;
        i++;
      }
      flush(i);
      return finishWord(parts, start, i);
    }

    function matchParen(from) {
      let level = 0;
      for (let j = from; j < n; j++) {
        if (src[j] === '\\') j++;
        else if (src[j] === '(') level++;
        else if (src[j] === ')' && --level === 0) return j;
        else if (src[j] === '\n') return -1;
      }
      return -1;
    }

    // zsh の単語の中の ( に対応する )。引用符の中は数えない。なければ -1
    function closeParen(from) {
      let level = 0;
      for (let j = from; j < n; j++) {
        const c = src[j];
        if (c === '\\') j++;
        else if (c === "'") { const e = src.indexOf("'", j + 1); if (e < 0) return -1; j = e; } else if (c === '"') { for (j++; j < n && src[j] !== '"'; j++) if (src[j] === '\\') j++; } else if (c === '(') level++;
        else if (c === ')' && --level === 0) return j;
        else if (c === '\n') return -1;
      }
      return -1;
    }

    function readArray() {
      const start = i;
      i++;
      const words = [];
      for (;;) {
        skipNewlines();
        if (i >= n) { error('配列の ( に対応する ) がありません', start, n, true); break; }
        if (src[i] === ')') { i++; break; }
        if (stopsWord()) { error(`配列の中に「${src[i]}」は書けません`, i, i + 1); i++; continue; }
        const before = i;
        words.push(readWord());
        if (i === before) { error(`配列の中に「${src[i]}」は書けません`, i, i + 1); i++; }
      }
      return span({ type: 'array', words }, start, i);
    }

    function finishWord(parts, start, end) {
      let value = '';
      let dynamic = false;
      let quoted = false;
      let plain = '';
      for (const p of parts) {
        if (p.type === 'text') { value += p.value; plain += p.value; continue; }
        plain += '\0';
        if (p.type === 'single' || p.type === 'escape') { value += p.value; quoted = true; continue; }
        if (p.type === 'double') {
          quoted = true;
          for (const q of p.parts) {
            if (q.type === 'text') value += q.value;
            else { dynamic = true; value += src.slice(q.start - base, q.end - base); }
          }
          continue;
        }
        dynamic = true;
        value += src.slice(p.start - base, p.end - base);
      }
      const word = { type: 'word', parts, value, dynamic, quoted, text: src.slice(start, end) };
      // 引用符の外にあって、シェルがファイル名などに広げる書き方
      word.glob = /[*?]|\[[^\]]+\]/.test(plain);
      word.brace = plain.includes('{') && braces(plain, zsh).wide;
      if (zsh) zshWord(word, plain);
      word.tilde = /^~(?:$|\/|[A-Za-z_][\w-]*(?:$|\/)|[+-](?:$|\/))/.test(plain);
      return span(word, start, end);
    }

    // zsh のファイル名の書き方。quals は最後の ( ) に書いた、ファイルの種類などの条件
    function zshWord(word, plain) {
      const q = /\((?!#)([^()|]*)\)$/.exec(plain);
      const wild = /[*?]|\[[^\]]+\]|<\d*-\d*>|\([^)]*\|/;
      if (q && ZSH_QUALS.test(q[1]) && (wild.test(plain.slice(0, q.index)) || /^#q|N/.test(q[1]) || /[/~\0]$/.test(plain.slice(0, q.index)))) word.quals = q[1].replace(/^#q/, '');
      if (word.quals !== undefined || /<\d*-\d*>|\([^)]*\||\*\*\*\/|\(#/.test(plain)) zshOnly = true;
      word.glob = word.quals !== undefined || wild.test(plain);
      if (/^=[A-Za-z_][\w.-]*$/.test(plain)) word.equals = plain.slice(1);
    }

    // ---------- リダイレクト ----------

    // echo a >! b.txt の >! は、bash では「!」という名前のファイルへの書き込みになる
    const FORCED = /^(?:\d*>>?|&>>?)![ \t]+[^\s;&|<>()#]/;
    const REDIR = zsh ? /^(?:(\d+)|\{([A-Za-z_]\w*)\})?(&>>[|!]?|&>[|!]?|<<<|<<-|<<|<&|<>|>>&?[|!]?|>&[|!]?|>[|!]|<|>)/ : /^(?:(\d+)|\{([A-Za-z_]\w*)\})?(&>>|&>|<<<|<<-|<<|<&|<>|>>|>&|>\||<|>)/;
    function tryRedirect() {
      const m = REDIR.exec(src.slice(i, i + 40));
      if (!zsh && FORCED.test(src.slice(i, i + 40))) zshOnly = true;
      if (!m || (zsh && ZSH_RANGE.test(src.slice(i, i + 40)))) return null;
      const opStart = i + m[0].length - m[3].length;
      // <( と >( はプロセス置換。リダイレクトの記号として読まない
      if ((m[3] === '<' || m[3] === '>') && src[opStart + 1] === '(') return null;
      if ((m[1] !== undefined || m[2]) && m[3][0] === '&') return null;
      const start = i;
      i += m[0].length;
      const redir = { type: 'redir', op: zsh ? ZSH_REDIR[m[3]] || m[3] : m[3], fd: m[1] === undefined ? null : Number(m[1]), fdVar: m[2] || null, target: null };
      if (zsh) redir.zsh = true; // zsh -c '…' の中だけが zsh のこともあるので、書いた所に覚えさせる
      const opEnd = i;
      skipBlank();
      if (stopsWord()) {
        error(`${m[0]} のあとに、${m[3].startsWith('<<') && m[3] !== '<<<' ? '終わりの印' : 'ファイル名など'}がありません`, start, opEnd, i >= n);
        i = opEnd;
        return span(redir, start, opEnd);
      }
      redir.target = readWord();
      // > {a,b} のように 2 つ以上に広がると、bash ではエラーになる。zsh では、どちらにも書き込む
      if (!zsh && redir.target && redir.target.brace && !/^<<[<-]?$/.test(redir.op)) { const all = braces(redir.target.text, false); if (all.n - all.empty !== 1) redir.broken = all.n - all.empty; }
      // 2>& a.txt は、番号を書く所に名前があるので、エラーになる（>& a.txt と 1>& a.txt は、ファイルに書き込む）。3>& >(bash) も同じ
      if (!zsh && redir.target && !redir.broken && (!redir.target.dynamic || redir.target.parts.length === 1 && redir.target.parts[0].type === 'procsub') && (redir.op === '<&' || redir.op === '>&' && (redir.fdVar || redir.fd !== null && redir.fd !== 1)) && !/^(?:\d+-?|-)$/.test(redir.target.value)) redir.broken = 1;
      span(redir, start, i);
      if (redir.op === '<<' || redir.op === '<<-') pendingHeredocs.push(redir);
      return redir;
    }

    // ---------- コマンド ----------

    // 次の単語が、引用符のない予約語なら、その語を返す
    function peekReserved() {
      if (zsh && (src[i] === '{' || src[i] === '}')) return src[i];
      const m = /^(?:[a-z]+|\[\[|[{}!])(?=$|[\s;&|()<>])/.exec(src.slice(i, i + 12));
      return m && (RESERVED.has(m[0]) || (zsh && ZSH_RESERVED.has(m[0]))) ? m[0] : null;
    }

    function readRedirs(node) {
      node.redirs = [];
      for (;;) {
        skipBlank();
        const r = tryRedirect();
        if (!r) return node;
        node.redirs.push(r);
        node.end = r.end;
      }
    }

    // if や done などの、決まった語の位置。色を付けるのに使う
    const mark = (at0, word) => { if (word !== '{' && word !== '}' && word !== '[[') keywords.push(span({}, at0, at0 + word.length)); };
    function expect(word, start, name) {
      skipNewlines();
      if (peekReserved() === word) { mark(i, word); i += word.length; return true; }
      // { ls } の } は、; がないと、ls に渡す引数になる
      const eaten = !zsh && new RegExp(`[^\\s;&|(){}][ \\t]+${word}[ \\t]*(?:$|[\\n;&|)])`).test(src.slice(start + name.length));
      error(`${name} に対応する ${word} がありません${eaten ? `。${word} の前には、; か改行が必要です${word === '}' ? '（zsh では不要です）' : ''}` : ''}`, start, Math.min(start + name.length, n), i >= n && !eaten);
      return false;
    }

    // 複合コマンドの中身。bash では、中身が空だと誤りになる
    function parseBody(stops, start, name) {
      const count = errors.length;
      const body = parseScript(stops);
      if (!zsh && !body.items.length && errors.length === count) error(`${name} の中に、コマンドがありません`, start, Math.min(start + name.length, n), i >= n);
      return body;
    }

    // zsh の if や while の条件。すぐ後ろに { } やコマンドを書けるので、文の区切りがなければ、そこで終わる
    function parseTest(stop, start, name) {
      if (!zsh) return parseBody([stop], start, name);
      return parseScript([stop], 'test');
    }
    // zsh の、do と done の代わりの短い書き方。{ } か、1 つの文
    function parseShort() {
      zshOnly = true;
      skipBlank();
      if (src[i] === '{') return parseCompound('{').body;
      return parseScript(['}', ')', ';;'], 'one');
    }
    // 繰り返しの中身。do と done で囲む
    function parseLoop(start, kw) {
      skipNewlines();
      if (zsh && peekReserved() !== 'do' && !atEnd([])) return parseShort();
      expect('do', start, kw);
      const body = parseBody(['done'], start, kw);
      expect('done', start, kw);
      return body;
    }

    function parseCompound(kw) {
      const start = i;
      mark(i, kw);
      i += kw.length;
      if (kw === '{') {
        const body = parseBody(['}'], start, '{');
        expect('}', start, '{');
        const node = span({ type: 'group', body }, start, i);
        if (zsh && /^[ \t]*always(?=[\s{])/.test(src.slice(i, i + 80))) {
          skipBlank();
          mark(i, 'always');
          i += 6;
          skipNewlines();
          zshOnly = true;
          if (src[i] === '{') node.always = parseCompound('{').body;
          else error('always のあとに { がありません', i - 6, i, i >= n);
          span(node, start, i);
        }
        return readRedirs(node);
      }
      if (kw === 'if') {
        const clauses = [];
        let otherwise = null;
        const cond = parseTest('then', start, 'if');
        skipNewlines();
        // if [[ … ]] { … } elif … { … } else { … } や、if [[ … ]] コマンド
        if (zsh && peekReserved() !== 'then' && !atEnd([]) && cond.items.length) {
          const braced = src[i] === '{';
          clauses.push({ cond, body: parseShort() });
          for (let last = i; braced; last = i) {
            skipBlank();
            const next = peekReserved();
            if (next !== 'elif' && next !== 'else') { i = last; break; }
            mark(i, next);
            i += 4;
            if (next === 'else') { skipNewlines(); otherwise = parseShort(); break; }
            const c = parseTest('then', start, 'elif');
            skipNewlines();
            clauses.push({ cond: c, body: parseShort() });
          }
          return readRedirs(span({ type: 'if', clauses, otherwise }, start, i));
        }
        expect('then', start, 'if');
        clauses.push({ cond, body: parseBody(['elif', 'else', 'fi'], start, 'if') });
        for (;;) {
          skipNewlines();
          const next = peekReserved();
          if (next === 'elif') {
            const s = i;
            mark(i, next);
            i += 4;
            const c = parseBody(['then'], s, 'elif');
            expect('then', s, 'elif');
            clauses.push({ cond: c, body: parseBody(['elif', 'else', 'fi'], s, 'elif') });
          } else if (next === 'else') {
            const s = i;
            mark(i, next);
            i += 4;
            otherwise = parseBody(['fi'], s, 'else');
          } else break;
        }
        expect('fi', start, 'if');
        return readRedirs(span({ type: 'if', clauses, otherwise }, start, i));
      }
      if (kw === 'while' || kw === 'until') {
        const cond = parseTest('do', start, kw);
        const body = parseLoop(start, kw);
        return readRedirs(span({ type: 'loop', kind: kw, cond, body }, start, i));
      }
      if (kw === 'repeat') {
        zshOnly = true;
        skipBlank();
        const count = takeWord();
        if (!count) error('repeat のあとには、繰り返す回数を書きます', start, i, i >= n);
        skipBlank();
        if (src[i] === ';') i++;
        const body = parseLoop(start, kw);
        return readRedirs(span({ type: 'cfor', expr: count ? count.text : '', repeat: count, body }, start, i));
      }
      if (kw === 'for' || kw === 'select' || kw === 'foreach') {
        skipBlank();
        const node = { type: 'for', select: kw === 'select' };
        if (at('((')) {
          const end = findArithEnd(i + 2);
          node.type = 'cfor';
          node.expr = src.slice(i + 2, end < 0 ? n : end);
          if (end < 0) error('(( に対応する )) がありません', i, n, true);
          node.inner = end < 0 ? [] : readInner(i + 2, end);
          i = end < 0 ? n : end + 2;
          const marks = node.expr.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '').split(';').length - 1;
          if (end >= 0 && marks !== 2) error('for (( )) の中には、始めにすること、続ける条件、1 回ごとにすることを ; で区切って 3 つ書きます', start, i);
        } else {
          const w = isMeta(src[i]) ? null : takeWord();
          if (!w || !(zsh ? /^\w+$/ : /^[A-Za-z_]\w*$/).test(w.value)) error(`${kw} のあとには変数の名前を書きます`, start, w ? w.end - base : i, i >= n);
          node.name = w;
          // zsh では、変数を 2 つ以上並べて、値を組にして取り出せる
          for (skipBlank(); zsh && !isMeta(src[i]) && src[i] !== '{' && peekReserved() !== 'in' && peekReserved() !== 'do'; skipBlank()) {
            const more = takeWord();
            if (!more || !/^\w+$/.test(more.value)) { error(`${kw} のあとには変数の名前を書きます`, more ? more.start - base : i, more ? more.end - base : i); break; }
            (node.names = node.names || [w]).push(more);
            zshOnly = true;
          }
          skipNewlines();
          node.words = null;
          // for x (a b c) のように、値を ( ) に並べる書き方
          if (zsh && src[i] === '(') { node.words = readArray().words; zshOnly = true; }
          if (peekReserved() === 'in') {
            mark(i, 'in');
            i += 2;
            node.words = [];
            for (;;) {
              skipBlank();
              const x = takeWord();
              if (!x) break;
              node.words.push(x);
            }
          }
        }
        skipBlank();
        if (src[i] === ';') i++;
        skipNewlines();
        // do と done の代わりに { } で囲む書き方もある
        if (peekReserved() === '{') {
          node.body = parseCompound('{').body;
          return readRedirs(span(node, start, i));
        }
        if (kw === 'foreach' && peekReserved() !== 'do') {
          zshOnly = true;
          node.body = parseScript(['end']);
          expect('end', start, kw);
          return readRedirs(span(node, start, i));
        }
        node.body = parseLoop(start, kw);
        return readRedirs(span(node, start, i));
      }
      if (kw === 'case') {
        skipBlank();
        const word = takeWord();
        if (!word) error('case のあとに、調べる値がありません', start, i, i >= n);
        // zsh では、in と esac の代わりに { } で囲める
        skipNewlines();
        if (zsh && src[i] === ';') { i++; skipNewlines(); }
        const last = zsh && src[i] === '{' ? '}' : 'esac';
        if (last === '}') { i++; zshOnly = true; } else expect('in', start, 'case');
        const items = [];
        for (;;) {
          skipNewlines();
          if (i >= n || peekReserved() === last) break;
          const s = i;
          // zsh の (a|b)c) の ( は、パターンの一部
          const whole = zsh && src[i] === '(' ? closeParen(i) : -1;
          const wrapped = src[i] === '(' && (whole < 0 || /\s/.test(src[whole + 1] || ' '));
          if (wrapped) i++;
          const patterns = [];
          for (;;) {
            skipBlank();
            // zsh では、| の前後を空にすると、空の文字に合う
            if (zsh && src[i] === '|') { i++; continue; }
            if (stopsWord()) break;
            const before = i;
            const w = readWord(null, wrapped ? whole : 0);
            if (i === before) break;
            patterns.push(w);
            skipBlank();
            if (src[i] !== '|') break;
            i++;
          }
          if (src[i] !== ')') { error('case のパターンのあとに ) がありません', s, Math.max(i, s + 1), i >= n); break; }
          i++;
          const body = parseScript([last, ';;']);
          skipBlank();
          const m = (zsh ? /^(?:;;|;&|;\|)/ : /^(?:;;&|;;|;&)/).exec(src.slice(i, i + 3));
          if (m && m[0] === ';|') zshOnly = true;
          items.push(span({ patterns, body, end_: m ? (m[0] === ';|' ? ';;&' : m[0]) : '', ...(m && m[0] === ';|' ? { mark: ';|' } : {}) }, s, i));
          if (!m) break;
          i += m[0].length;
        }
        expect(last, start, 'case');
        return readRedirs(span({ type: 'case', word, items }, start, i));
      }
      if (kw === '[[') {
        const words = [];
        let regex = false;
        let closed = false;
        for (;;) {
          skipNewlines();
          if (i >= n) { error('[[ に対応する ]] がありません', start, n, true); break; }
          if (/^\]\](?=$|[\s;&|()<>])/.test(src.slice(i, i + 3))) { i += 2; closed = true; break; }
          const m = /^(?:&&|\|\||[()<>])/.exec(src.slice(i, i + 2));
          // zsh では、比べる相手に (a|b)* のような形を書ける
          const prev = words[words.length - 1];
          const shape = zsh && prev && !prev.symbol && (m && m[0] === '(' ? /^(?:=|==|!=|-[a-zA-Z]+)$/.test(prev.text) : ZSH_RANGE.test(src.slice(i, i + 40)));
          if (m && !regex && !shape) {
            const s = i;
            i += m[0].length;
            words.push(span({ type: 'word', parts: [], value: m[0], text: m[0], dynamic: false, quoted: false, symbol: true }, s, i));
            continue;
          }
          const before = i;
          const w = readWord(regex ? { regex: true } : null);
          if (i === before) { error(`[[ ]] の中に「${src[i]}」は書けません`, i, i + 1); i++; continue; }
          words.push(w);
          regex = w.text === '=~' && words.length > 1 && !words[words.length - 2].symbol;
        }
        // zsh の補完の関数では、-prefix のような条件を足せる
        if (closed && !(zsh && words.some((w) => /^-[a-z]{3,}/.test(w.text)))) checkTest(words, start, i);
        return readRedirs(span({ type: 'cond', words }, start, i));
      }
      if (kw === 'function') {
        skipBlank();
        if (zsh && src[i] === '{') return readAnonymous(start);
        const name = isMeta(src[i]) ? null : takeWord();
        const names = [name];
        for (skipBlank(); name && zsh && !isMeta(src[i]) && src[i] !== '{' && /^[^\n{]*(?:\{|\(\))/.test(src.slice(i, i + 300)); skipBlank()) {
          const more = takeWord();
          if (!more) break;
          names.push(more);
        }
        if (/^\([ \t]*\)/.test(src.slice(i, i + 20))) i = src.indexOf(')', i) + 1;
        return finishFunction(name, start, names);
      }
      return null;
    }

    // [[ ]] の中の条件の並びを確かめる。bash と同じで、値が足りないときや、余るときは誤りにする
    function checkTest(words, start, end) {
      let k = 0;
      const sym = (w, s) => w && w.symbol && w.text === s;
      const fail = (message, w) => { const at = w || words[words.length - 1]; error(message, at ? at.start - base : start, at ? at.end - base : end); return false; };
      const value = (w) => w && !w.symbol;
      const one = () => {
        while (words[k] && words[k].text === '!') k++;
        const w = words[k];
        if (!w || !value(w)) {
          if (!sym(w, '(')) return fail(w ? `${w.text} の前に、条件がありません` : '[[ ]] の中に、条件がありません', w);
          k++;
          if (!any()) return false;
          if (!sym(words[k], ')')) return fail('[[ ]] の中の ( に対応する ) がありません', words[k]);
          k++;
          return true;
        }
        const next = words[k + 1];
        if (/^-[abcdefghknoprstuvwxzGLNORS]$/.test(w.text)) {
          if (!next || !value(next)) return fail(`${w.text} のあとに、調べるものがありません`, w);
          k += 2;
          return true;
        }
        k++;
        if (!next || (next.symbol && !/^[<>]$/.test(next.text))) { if (sym(next, '(')) return fail('条件と条件の間には && か || を書きます', next); return true; }
        if (!/^(?:=|==|!=|=~|<|>|-(?:eq|ne|lt|le|gt|ge|nt|ot|ef))$/.test(next.text)) return fail(`「${next.text}」は、比べる書き方ではありません（文字は = や !=、数は -eq や -lt で比べます）`, next);
        if (!words[k + 1] || !value(words[k + 1])) return fail(`${next.text} のあとに、比べる値がありません`, next);
        k += 2;
        return true;
      };
      const both = () => { if (!one()) return false; while (sym(words[k], '&&')) { k++; if (!one()) return false; } return true; };
      const any = () => { if (!both()) return false; while (sym(words[k], '||')) { k++; if (!both()) return false; } return true; };
      if (any() && k < words.length) fail('条件と条件の間には && か || を書きます', words[k]);
    }

    function finishFunction(name, start, names = [name]) {
      skipNewlines();
      const body = i < n ? parseCommand() : null;
      if (body && (body.type === 'simple' || body.type === 'func')) { if (zsh) zshOnly = true; else error('関数の中身は { } で囲みます', start, i); }
      if (!body) error('関数の中身がありません', start, i, true);
      const node = span({ type: 'func', name, body, redirs: [], ...(/^function\b/.test(src.slice(start, start + 10)) ? { keyword: true } : {}) }, start, i);
      if (names.length > 1) { node.names = names; zshOnly = true; }
      return node;
    }

    // zsh の、名前のない関数。その場で 1 度だけ動く。後ろに書いた語は、引数として渡る
    function readAnonymous(start) {
      zshOnly = true;
      skipNewlines();
      const body = src[i] === '{' ? parseCompound('{').body : parseScript(['}', ')', ';;'], 'one');
      const args = [];
      for (skipBlank(); ; skipBlank()) {
        const w = takeWord();
        if (!w) break;
        args.push(w);
      }
      const last = args.length ? args[args.length - 1].end - base : body.end - base;
      return readRedirs(span({ type: 'group', body, anon: true, args }, start, Math.max(last, start)));
    }

    function parseCommand() {
      if (++depth > MAX_DEPTH) {
        depth--;
        error('入れ子が深すぎるので、読むのをやめました', i, n);
        i = n;
        return null;
      }
      try {
        const kw = peekReserved();
        if (CLOSERS.has(kw) || (zsh && kw === 'end')) return null;
        if (zsh && at('()')) { const start = i; i += 2; return readAnonymous(start); }
        if (kw && kw !== 'in' && kw !== '!' && kw !== 'time' && kw !== 'coproc') return parseCompound(kw);
        if (at('((')) {
          const end = findArithEnd(i + 2);
          if (end >= 0) {
            const start = i;
            const text = src.slice(i + 2, end);
            const inner = readInner(i + 2, end);
            i = end + 2;
            if (/\$\+[A-Za-z_]|\$\{(?:\+|\()/.test(text)) zshOnly = true;
            return readRedirs(span({ type: 'arithcmd', text, inner }, start, i));
          }
          if (openArith(i + 2)) { const start = i; return readRedirs(span({ type: 'arithcmd', ...restOfArith(i + 2, start, '((') }, start, n)); }
        }
        if (src[i] === '(') {
          const start = i;
          i++;
          const count = errors.length;
          const body = readNested(')', start, '( に対応する ) がありません');
          if (!zsh && !body.items.length && errors.length === count) error('( ) の中に、コマンドがありません', start, i);
          return readRedirs(span({ type: 'subshell', body }, start, i));
        }
        return parseSimple();
      } finally {
        depth--;
      }
    }

    // 同じ名前の関数を、この中で作っているか
    /** @param {string} name */
    const defines = (name) => new RegExp(`(?:^|[\\s;&|({])(?:function[ \\t]+${name}\\b|${name}[ \\t]*\\([ \\t]*\\))`).test(src);

    function parseSimple() {
      const start = i;
      const node = { type: 'simple', assigns: [], words: [], redirs: [] };
      if (zsh) node.zsh = true;
      let end = i;
      for (;;) {
        skipBlank();
        const r = tryRedirect();
        if (r) { node.redirs.push(r); end = i; continue; }
        if (stopsWord()) break;
        const before = i;
        const key = zsh && !node.words.length && /^[A-Za-z_]\w*\[[^\]\n]*\]\+?=/.exec(src.slice(i, i + 300));
        const w = readWord(null, key ? i + key[0].length : 0);
        if (i === before) break;
        end = i;
        const m = !node.words.length && (zsh ? ZSH_ASSIGN : ASSIGN).exec(w.text);
        if (m) {
          w.assign = { name: m[0].replace(/(\[.*)?\+?=$/, ''), append: m[0].endsWith('+='), valueStart: w.start + m[0].length };
          node.assigns.push(w);
          continue;
        }
        node.words.push(w);
        if (!zsh && ZSH_FILES.test(w.text)) zshOnly = true;
        // 関数の定義 name() { … }
        if (node.words.length === 1 && !zsh && ((ZSH_COMMANDS.has(w.text) && !defines(w.text)) || ZSH_OPTIONS.test(src.slice(w.start - base, w.start - base + 60)) || (w.text === 'repeat' && /^[ \t]+["$\d]/.test(src.slice(i, i + 20))))) zshOnly = true;
        if ((node.words.length === 1 || (zsh && (at(' ()') || at('()')))) && !node.assigns.length && !node.redirs.length) {
          const save = i;
          skipBlank();
          if (/^\(\s*\)/.test(src.slice(i))) {
            i += /^\(\s*\)/.exec(src.slice(i))[0].length;
            return finishFunction(node.words[0], start, node.words);
          }
          i = save;
        }
      }
      if (!node.words.length && !node.assigns.length && !node.redirs.length) return null;
      i = Math.max(end, start);
      return span(node, start, end);
    }

    function parsePipeline(stops) {
      skipBlank();
      const start = i;
      const node = { type: 'pipeline', negated: false, timed: false, cmds: [], pipes: [], marks: [] };
      for (;;) {
        const kw = peekReserved();
        if (kw === '!' || kw === 'time' || kw === 'coproc') {
          if (kw === '!') node.negated = !node.negated;
          else if (kw === 'time') node.timed = true;
          node.marks.push(span({ type: 'mark', text: kw }, i, i + kw.length));
          i += kw.length;
          skipBlank();
          if (kw === 'time' && /^-p(?=\s|$)/.test(src.slice(i, i + 3))) { node.marks.push(span({ type: 'mark', text: '-p' }, i, i + 2)); i += 2; skipBlank(); }
          if (kw === 'coproc') {
            // 名前を付けられるのは、{ } や while などのまとまりのときだけ
            const m = /^([A-Za-z_]\w*)[ \t]+(?=(?:\{|\(|\[\[|(?:if|while|until|for|case|select)(?=\s)))/.exec(src.slice(i, i + 200));
            node.coproc = m && !RESERVED.has(m[1]) ? m[1] : 'COPROC';
            if (node.coproc !== 'COPROC' || (m && m[1] === 'COPROC')) i += m[0].length;
            break;
          }
        } else break;
      }
      for (;;) {
        const pipe = node.pipes[node.pipes.length - 1];
        if (pipe) skipNewlines(); else skipBlank();
        const cmd = atEnd(stops) ? null : parseCommand();
        if (!cmd) {
          if (pipe) error(`${pipe.text} のあとに、コマンドがありません`, pipe.start - base, pipe.end - base, i >= n);
          break;
        }
        // パイプの中での位置。前のコマンドを調べるときに使う
        cmd.pipeline = node;
        cmd.pipeIndex = node.cmds.length;
        node.cmds.push(cmd);
        const last = i;
        skipBlank();
        if (src[i] === '|' && src[i + 1] !== '|') {
          const text = src[i + 1] === '&' ? '|&' : '|';
          node.pipes.push(span({ type: 'pipe', text }, i, i + text.length));
          i += text.length;
          continue;
        }
        // そのあとが改行などのとき、空白の分を範囲に入れない
        span(node, start, last);
        return node;
      }
      if (!node.cmds.length && node.coproc) error('coproc のあとに、コマンドがありません', start, i, i >= n);
      if (!node.cmds.length && !node.marks.length) return null;
      return span(node, start, Math.max(start, i));
    }

    // ここで文の並びが終わるか
    function atEnd(stops) {
      if (i >= n) return true;
      if (stops.includes(')') && src[i] === ')') return true;
      if (stops.includes(';;') && (zsh ? /^;[;&|]/ : /^(?:;;|;&)/).test(src.slice(i, i + 2))) return true;
      const kw = peekReserved();
      return Boolean(kw && stops.includes(kw));
    }

    // mode は zsh の短い書き方で使う。test は区切りの記号がない所で、one は && と || のほかの区切りの前で、読むのをやめる
    /** @param {string[]} stops @param {'' | 'test' | 'one'} [mode] */
    function parseScript(stops, mode = '') {
      const items = [];
      skipNewlines();
      const start = i;
      let end = i;
      while (!atEnd(stops)) {
        const before = i;
        const node = parsePipeline(stops);
        skipBlank();
        if (!node) {
          if (atEnd(stops)) break;
          const m = /^(?:&&|\|\||;;|[;&|()])/.exec(src.slice(i, i + 2));
          const kw = peekReserved();
          const text = m ? m[0] : kw || src[i];
          if (text === '\n') { readNewline(); continue; }
          if (mode === 'one') break;
          if (zsh && text === ';') { i++; skipNewlines(); continue; }
          error(CLOSERS.has(text) || text === ')' ? `「${text}」に対応する始まりがありません` : `「${text}」の前に、コマンドがありません`, i, i + text.length);
          i += text.length;
          skipNewlines();
          continue;
        }
        end = node.end - base;
        const item = { node, op: null };
        items.push(item);
        const m = (zsh ? /^(?:&&|\|\||;(?![;&|])|&[|!]|&|\n)/ : /^(?:&&|\|\||;(?![;&])|&|\n)/).exec(src.slice(i, i + 2));
        if (mode === 'one' && !(m && /^(?:&&|\|\|)$/.test(m[0]))) break;
        if (m) {
          const s = i;
          if (m[0] === '\n') readNewline(); else i += m[0].length;
          // &| と &! は、裏で動かして、シェルを閉じても動き続けるようにする
          const free = /^&[|!]$/.test(m[0]);
          if (!zsh && m[0] === '&' && /^&![ \t]*(?:$|[\n;)}])/.test(src.slice(s, s + 20))) zshOnly = true;
          if (free) zshOnly = true;
          item.op = span({ type: 'op', text: free ? '&' : m[0], ...(free ? { free } : {}) }, s, s + m[0].length);
          if (m[0] !== '\n') end = i;
          skipNewlines();
          if ((m[0] === '&&' || m[0] === '||') && atEnd(stops)) {
            error(`${m[0]} のあとに、コマンドがありません`, s, s + m[0].length, i >= n);
          }
        } else if (!atEnd(stops)) {
          // 区切りの記号がないのに、次の文が始まっている
          const c = src[i];
          if (c === '\n') { readNewline(); skipNewlines(); continue; }
          if (mode === 'test') break;
          const kw = peekReserved();
          const text = kw || c;
          error(text === ')' || CLOSERS.has(text) ? `「${text}」に対応する始まりがありません` : `ここに「${text}」は書けません`, i, i + text.length);
          i += text.length;
          skipNewlines();
        }
        // シェルが 1 度に読むのは、ここまで（alias は、次に読む行から効く）
        if (!(item.op && /^(?:&&|\|\|)$/.test(item.op.text)) && /(?:^|[^\\])\n/.test(src.slice(end, i))) item.line = true;
        if (i === before) i++; // 同じ所で止まり続けないようにする
      }
      return span({ type: 'script', items }, start, Math.max(start, end));
    }

    const ast = parseScript([]);
    // 改行がないまま終わったヒアドキュメント
    for (const doc of pendingHeredocs) {
      error(`ヒアドキュメントの中身と、終わりの行「${doc.target.value}」がありません`, doc.start - base, doc.end - base, true);
    }
    // 途中で読むのをやめたときは、そのせいで出る「対応する ) がありません」を並べない
    const deep = errors.find((x) => x.message.startsWith('入れ子が深すぎる'));
    return { ast, errors: deep ? [deep] : errors, comments, keywords, zsh, zshOnly, goesOn };
  }

  // zsh の <1-10>（数の範囲）、予約語、強制的に書き込むリダイレクト、ファイル名の条件
  const ZSH_RANGE = /^<\d*-\d*>/;
  const ZSH_RESERVED = new Set(['foreach', 'end', 'repeat']);
  const ZSH_REDIR = { '>!': '>|', '>>|': '>>', '>>!': '>>', '>&|': '>&', '>&!': '>&', '&>|': '&>', '&>!': '&>', '>>&': '&>>', '>>&|': '&>>', '>>&!': '&>>', '&>>|': '&>>', '&>>!': '&>>' };
  const ZSH_QUALS = /^(?:#q)?(?:[-^,/@=p*%rwxARWXsStFUGMTNDn.]|[bc](?!\w)|%[bc]|[oO](?:[nLlamcdN]|e:[^:]*:|\+\w+)|[amc][smhdwM]?[-+]?\d+|L[kmgtpKMGTP]?[-+]?\d+|l[-+]?\d+|d\d+|[ug](?:\d+|:[^:]*:)|f[-+=]?\d+|f:[^:]*:|e:[^:]*:|e'[^']*'|\+\w+|Y\d+|P:[^:]*:|\[-?\d+(?:,-?\d+)?\]|:[a-zA-Z]+(?:\/[^/]*\/[^/]*\/)?)+$/;

  // ---------- 木をたどる ----------

  // node の中のコマンド（simple）を、書いた順にすべて fn に渡す。$( ) などの中も見る
  function eachSimple(node, fn) {
    if (!node) return;
    const go = (x) => eachSimple(x, fn);
    const word = (w) => { if (w) w.parts.forEach(part); };
    const part = (p) => {
      if (p.type === 'command' || p.type === 'procsub') go(p.body);
      else if (p.type === 'double') p.parts.forEach(part);
      else if (p.type === 'param' || p.type === 'arith') (p.inner || []).forEach(part);
      else if (p.type === 'array') p.words.forEach(word);
    };
    switch (node.type) {
      case 'script': node.items.forEach((x) => go(x.node)); break;
      case 'pipeline': node.cmds.forEach(go); break;
      case 'simple':
        fn(node);
        node.assigns.forEach(word);
        node.words.forEach(word);
        break;
      case 'subshell': case 'group': go(node.body); go(node.always); (node.args || []).forEach(word); break;
      case 'func': go(node.body); break;
      case 'if':
        for (const c of node.clauses) { go(c.cond); go(c.body); }
        go(node.otherwise);
        break;
      case 'loop': go(node.cond); go(node.body); break;
      case 'for': (node.words || []).forEach(word); go(node.body); break;
      case 'cfor': word(node.repeat); (node.inner || []).forEach(part); go(node.body); break;
      case 'arithcmd': (node.inner || []).forEach(part); break;
      case 'case': word(node.word); node.items.forEach((x) => go(x.body)); break;
      case 'cond': node.words.forEach(word); break;
      default:
    }
    for (const r of node.redirs || []) { word(r.target); if (r.body) (r.body.inner || []).forEach(part); }
  }

  // set -f（noglob）のあとの * は、ファイルの名前に広がらない。sh では、> の後ろの * も広がらない。広がらないと決まる語の glob を消す。
  // if の中だけで set -f をしているときのように、決まらないものは、広がるとみなす。
  // https://x.jp/f?v=1 の ? も広がらない。合うファイルはまずないので、bash では書いたまま渡る（zsh では、エラーになる）。
  // http://[::1]/ の [ ] は、アドレスの間違いを調べるので、command-info.js で扱う
  const LINK = /^(?:-[\w-]*=)?\w[\w+.-]*:\/\//;
  /** @param {any} ast @param {{ off?: boolean, posix?: boolean }} from はじめから広げないか（off）、sh で動かすか（posix） @param {string} src @param {boolean} [zsh] */
  function settle(ast, { off = false, posix = false }, src, zsh = false) {
    // どこかで元に戻していれば、関数と繰り返しの中では、どちらか決まらない
    const lasting = !/\bset\s[^\n;]*\+(?:\w*f|o\s+no_?glob)|\bunsetopt\s[^\n;]*no_?glob|\bsetopt\s[^\n;]*\bglob\b/i.test(src);
    const fix = (/** @type {any} */ w) => { w.glob = false; w.quals = undefined; };
    const part = (/** @type {any} */ p, /** @type {boolean} */ on) => {
      if (p.type === 'command' || p.type === 'procsub') walk(p.body, on);
      else if (p.type === 'double') p.parts.forEach((/** @type {any} */ x) => part(x, on));
      else if (p.type === 'param' || p.type === 'arith') (p.inner || []).forEach((/** @type {any} */ x) => part(x, on));
      else if (p.type === 'array') p.words.forEach((/** @type {any} */ x) => word(x, on));
    };
    // plain は、* をファイルの名前に広げない所（[[ ]] と case）
    const word = (/** @type {any} */ w, /** @type {boolean} */ on, plain = false) => { if (!w) return; if ((on || !zsh && w.glob && LINK.test(w.value) && !root.ShellScan.sixIn(w.text)) && !plain) fix(w); w.parts.forEach((/** @type {any} */ p) => part(p, on)); };
    // set -f や set +f をしたあとの状態
    const after = (/** @type {any} */ node, /** @type {boolean} */ on) => {
      const name = node.words[0] && node.words[0].value;
      const list = node.words.slice(1).map((/** @type {any} */ w) => (w.dynamic ? '' : w.value));
      const named = (/** @type {string} */ v) => v.toLowerCase().replace(/_/g, '');
      if (zsh && /^(?:un)?setopt$/.test(name)) { for (const v of list) if (/^(?:no)?glob$/.test(named(v))) on = (named(v) === 'noglob') === (name === 'setopt'); return on; }
      if (name !== 'set') return on;
      for (let k = 0; k < list.length; k++) {
        const m = /^([-+])([A-Za-z]+)$/.exec(list[k]);
        if (!m) break;
        if (m[2].includes(zsh ? 'F' : 'f')) on = m[1] === '-';
        if (m[2].endsWith('o') && named(list[++k] || '') === 'noglob') on = m[1] === '-';
      }
      return on;
    };
    /** @param {any} node @param {boolean} on @returns {boolean} */
    function walk(node, on) {
      if (!node) return on;
      let end = on;
      switch (node.type) {
        case 'script': {
          // && と || でつないだひとまとまりごとに見る。sure は、すべて動いたときの状態、all は、どこで止まっても広げないか
          for (let k = 0; k < node.items.length;) {
            let sure = end;
            let all = true;
            let op = null;
            let either = false;
            do {
              either = either || op === '||';
              sure = walk(node.items[k].node, either ? sure && all : sure);
              all = all && sure;
              op = node.items[k].op && node.items[k].op.text;
              k++;
            } while (k < node.items.length && /^(?:&&|\|\|)$/.test(op || ''));
            if (op !== '&') end = all;
          }
          break;
        }
        case 'pipeline':
          if (node.cmds.length === 1) end = walk(node.cmds[0], on);
          else node.cmds.forEach((/** @type {any} */ x) => walk(x, on));
          break;
        case 'simple':
          node.assigns.forEach((/** @type {any} */ w) => word(w, on));
          node.words.forEach((/** @type {any} */ w) => word(w, on));
          // eval の中を読むときに使う
          node.still = { off: on, posix };
          end = after(node, on);
          break;
        case 'subshell': walk(node.body, on); break;
        case 'group': end = walk(node.always, walk(node.body, on)); (node.args || []).forEach((/** @type {any} */ w) => word(w, on)); break;
        case 'func': walk(node.body, on && lasting); break;
        case 'if': {
          let now = on;
          const ends = [];
          for (const c of node.clauses) { now = walk(c.cond, now); ends.push(walk(c.body, now)); }
          ends.push(walk(node.otherwise, now));
          end = ends.every(Boolean);
          break;
        }
        case 'loop': end = walk(node.body, walk(node.cond, on && lasting)) && on; break;
        case 'for': case 'cfor':
          for (const w of node.words || []) word(w, on);
          word(node.repeat, on);
          (node.inner || []).forEach((/** @type {any} */ p) => part(p, on));
          end = walk(node.body, on && lasting) && on;
          break;
        case 'arithcmd': (node.inner || []).forEach((/** @type {any} */ p) => part(p, on)); break;
        case 'case': word(node.word, on, true); end = node.items.map((/** @type {any} */ x) => walk(x.body, on)).every(Boolean) && on; break;
        case 'cond': node.words.forEach((/** @type {any} */ w) => word(w, on, true)); node.still = { off: on, posix }; break;
        default:
      }
      for (const r of node.redirs || []) {
        word(r.target, on);
        if (posix && r.target && r.target.glob && /^(?:[<>]|>>|>\||<>)$/.test(r.op)) { r.target.glob = false; r.literal = true; }
        if (r.body) (r.body.inner || []).forEach((/** @type {any} */ p) => part(p, on));
      }
      return end;
    }
    walk(ast, off);
  }

  // 関数の定義をすべて fn に渡す
  function eachFunction(node, fn) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((x) => eachFunction(x, fn)); return; }
    if (node.type === 'func') fn(node);
    for (const k of ['items', 'node', 'cmds', 'body', 'clauses', 'cond', 'otherwise', 'always']) eachFunction(node[k], fn);
  }

  // {a,b} や {1..3} が広がったもの。n は個数、at(k) は k 番目、last は最後の 1 つ。{aa..az} や {a} のように広がらないものは、文字のまま（wide が false）。
  // 引用符と \ と ${ } と $( ) の中の { や , は、区切りとして見ない。個数が多いことがあるので、並べた一覧は作らない
  /** @param {string} text @param {boolean} [zsh] @returns {{ n: number, empty: number, wide: boolean, at: (k: number) => string, last: string }} */
  function braces(text, zsh = dialect === true) {
    // { の位置から、対応する } と、すぐ中の , の位置へ。入れ子が深くても、はじめに 1 度だけ調べる
    /** @type {Map<number, { end: number, cut: number[] }>} */
    const pairs = new Map();
    /** @type {{ at: number, cut: number[] }[]} */
    const open = [];
    for (let j = 0; j < text.length; j++) {
      const next = solid(text, j);
      if (next > j) j = next - 1;
      else if (text[j] === '{') open.push({ at: j, cut: [j] });
      else if (text[j] === '}') { const p = open.pop(); if (p) pairs.set(p.at, { end: j, cut: p.cut }); } else if (text[j] === ',' && open.length) open[open.length - 1].cut.push(j);
    }
    return bracesIn(text, 0, text.length, pairs, zsh);
  }
  const MANY = 1e300;
  /** @param {string} text @param {number} from @param {number} to @param {Map<number, { end: number, cut: number[] }>} pairs @param {boolean} zsh @returns {{ n: number, empty: number, wide: boolean, at: (k: number) => string, last: string }} */
  function bracesIn(text, from, to, pairs, zsh) {
    /** @type {{ n: number, at: (k: number) => string, last: string, empty?: number }[]} */
    const list = [];
    let plain = '';
    let wide = false;
    const flush = () => { const s = plain; if (s) list.push({ n: 1, at: () => s, last: s }); plain = ''; };
    for (let i = from; i < to; i++) {
      const past = solid(text, i);
      if (past > i) { plain += text.slice(i, past); i = past - 1; continue; }
      if (text[i] !== '{') { plain += text[i]; continue; }
      const { end, cut } = pairs.get(i) || { end: -1, cut: [i] };
      const run = end > 0 && cut.length === 1 ? sequence(text.slice(i + 1, end), zsh) : null;
      if (end < 0 || cut.length === 1 && !run) { plain += '{'; continue; }
      flush();
      wide = true;
      if (run) list.push(run);
      else {
        const each = cut.map((c, k) => bracesIn(text, c + 1, k + 1 < cut.length ? cut[k + 1] : end, pairs, zsh));
        list.push({ n: each.reduce((a, x) => Math.min(a + x.n, MANY), 0), empty: each.reduce((a, x) => a + x.empty, 0), last: each[each.length - 1].last, at: (k) => { let m = 0; while (k >= each[m].n) k -= each[m++].n; return each[m].at(k); } });
      }
      i = end;
    }
    flush();
    // 数があふれて Infinity になると、引き算で NaN になり、最後の語を選べなくなる。多すぎる数は MANY で止める
    return {
      n: list.reduce((a, x) => Math.min(a * x.n, MANY), 1),
      // {a,} のように、何も書いていない分の数。引用符で囲んでいないので、引数としては渡らない
      empty: list.reduce((a, x) => a * (x.empty || 0), 1),
      wide,
      at: (k) => { let s = ''; for (let m = list.length - 1; m >= 0; m--) { s = list[m].at(k % list[m].n) + s; k = Math.floor(k / list[m].n); } return s; },
      last: list.map((x) => x.last).join(''),
    };
  }
  // i から、\ や引用符、${ }、$( )、` ` のように、ひとまとまりで読むものが始まっていれば、その終わりの位置。なければ i
  /** @param {string} text @param {number} i @returns {number} */
  function solid(text, i) {
    const c = text[i];
    if (c === '\\') return Math.min(i + 2, text.length);
    if (c === "'") { const k = text.indexOf("'", i + 1); return k < 0 ? i : k + 1; }
    if (c === '"' || c === '`') {
      for (let k = i + 1; k < text.length; k++) { if (text[k] === '\\') k++; else if (text[k] === c) return k + 1; }
      return i;
    }
    const close = c === '$' ? { '{': '}', '(': ')' }[text[i + 1]] : '';
    if (!close) return i;
    let depth = 0;
    for (let k = i + 1; k < text.length; k++) {
      const next = solid(text, k);
      if (next > k) k = next - 1;
      else if (text[k] === text[i + 1]) depth++;
      else if (text[k] === close && !--depth) return k + 1;
    }
    return i;
  }
  // 1..10 や a..z、1..10..2
  /** @param {string} body @param {boolean} zsh @returns {{ n: number, at: (k: number) => string, last: string } | null} */
  function sequence(body, zsh) {
    const r = /^(?:([-+]?\d+)\.\.([-+]?\d+)|([A-Za-z])\.\.([A-Za-z]))(?:\.\.([-+]?\d+))?$/.exec(body);
    if (!r) return null;
    const num = r[1] !== undefined;
    // 桁の多い数も正しく数えるために、BigInt で計算する。64 ビットに入らない数だと、bash は広げない
    const big = (/** @type {string} */ s) => BigInt(s.replace(/^\+/, ''));
    const from = num ? big(r[1]) : BigInt(r[3].charCodeAt(0));
    const to = num ? big(r[2]) : BigInt(r[4].charCodeAt(0));
    if ([from, to].some((v) => BigInt.asIntN(64, v) !== v)) return null;
    const abs = (/** @type {bigint} */ v) => (v < 0 ? -v : v);
    const step = abs(big(r[5] || '1')) || BigInt(1);
    const zero = num && (/^-?0\d/.test(r[1]) || /^-?0\d/.test(r[2])) ? Math.max(r[1].length, r[2].length) : 0;
    const steps = abs(to - from) / step;
    // 個数が 32 ビットに入らないほど多いと、bash は広げずに、書いたとおりに渡す
    if (!zsh && steps >= BigInt(2147483645)) return null;
    const text = (/** @type {bigint} */ k) => {
      const v = from <= to ? from + k * step : from - k * step;
      return !num ? String.fromCharCode(Number(v)) : v < 0 ? `-${String(-v).padStart(zero - 1, '0')}` : String(v).padStart(zero, '0');
    };
    return { n: Number(steps) + 1, at: (k) => text(BigInt(k)), last: text(steps) };
  }
  // 波括弧を広げた、1 つ 1 つの語。位置は、もとの語の位置にして、from にもとの語を入れる
  /** @param {ShellWord} w @param {string} text @returns {ShellWord} */
  function wordOf(w, text) {
    const base = w.start - 2;
    const line = /^[\w./:=@%+,-]+$/.test(text) ? null : parse(`x ${text}`, base, dialect === true);
    const cmd = /** @type {any} */ (line && !line.errors.length && line.ast.items.length === 1 && line.ast.items[0].node.cmds[0]);
    const read = cmd && cmd.type === 'simple' && cmd.words.length === 2 ? cmd.words[1] : { type: 'word', parts: [{ type: 'text', value: text, start: w.start, end: w.start + text.length }], value: text, text, dynamic: false, quoted: false, glob: false, tilde: false };
    return { ...read, glob: read.glob && w.glob, start: w.start, end: w.end, brace: false, from: w };
  }

  // そのコマンドが番号 at で受け取るもの（<、<>、<<<、<<、<<- のどれか）。at が '0' なら標準入力、'{fd}' なら {fd}< で開いた番号。
  // リダイレクトは左から順に効くので、後ろから見る。read x <&3 3< f の 3 番は、まだ f ではない。なければ null
  /** @param {any[]} redirs @param {string} [at] @returns {any} */
  function fedBy(redirs, at = '0') {
    let door = at;
    let soft = null;
    for (const r of [...(redirs || [])].reverse()) {
      if (!/^</.test(r.op) || (r.fdVar ? `{${r.fdVar}}` : String(r.fd === null ? 0 : r.fd)) !== door) continue;
      const to = linkOf(r);
      if (to === null) return r;
      if (to === '-') return null;
      // /dev/fd/3 の 3 番が見つからなければ、中身の分からないファイルとして扱う
      if (r.op === '<' && to !== '0') soft = r;
      door = doorOf(to);
    }
    return soft;
  }
  // ほかの番号と同じ所につなぐものなら、その番号。<&3 と < /dev/fd/3 は 3、< /dev/stdin は 0。ほかは null
  /** @param {any} r @returns {string | null} */
  function linkOf(r) {
    if (!r.target) return null;
    if (r.op === '<&') return r.target.value.replace(/(.)-$/, '$1');
    const m = r.op === '<' && /^(?:\/dev\/(?:(stdin)|fd\/(\d+))|\/proc\/self\/fd\/(\d+))$/.exec(r.target.value);
    return m ? m[1] ? '0' : String(Number(m[2] || m[3])) : null;
  }
  // >&ファイル と >& >(コマンド) は、&> と同じで、出力もエラーも渡す。1>& も同じ。>&2 や >&$fd は、番号につなぐだけ
  // 3>&ファイル は、bash ではエラー。zsh では、その番号とエラーの両方を渡す（どちらも動かして確かめた）
  /** @param {any} r @returns {boolean} */
  const toBoth = (r) => r.op === '>&' && (r.fd === null && !r.fdVar || r.fd === 1 || Boolean(r.zsh)) && Boolean(r.target) && !/^(?:\d+-?|-)$/.test(r.target.value) && !/^"?\$(?:\w+|\{\w+(?:\[\w+\])?\})"?-?$/.test(r.target.text);
  // /dev/null や端末。ファイルに書いたものは、受け取らない
  const isQuiet = (/** @type {string} */ t) => /^\/dev\/(?:null|console|tty\w*|pts\/\d+)$/.test(t);
  // bash -n のように、文法を調べるだけで動かさないか。あとに書いた +n で、元に戻る
  /** @param {any} info */
  function isDry(info) {
    let dry = false;
    if (SHELL.test(info.name || '')) for (const i of info.items) {
      if (i.type === 'opt' && (i.key === '-n' || i.key === '-o' && i.value === 'noexec')) dry = true;
      if (i.type === 'plusoff' && (/n/.test(i.word.value) || i.named === 'noexec')) dry = false;
    }
    return dry;
  }
  // read -u の後ろや <& の後ろに書いた番号。$fd は {fd}、${COPROC[0]} は {COPROC} にする。<&3- は 3
  /** @param {string} t */
  function doorOf(t) {
    const m = /^"?\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)(?:\[0\])?\})"?-?$/.exec(t);
    return m ? `{${m[1] || m[2]}}` : /^\+?\d+-?$/.test(t) ? String(parseInt(t, 10)) : t;
  }
  // 標準入力で受け取る、ヒアドキュメント
  /** @param {any} node */
  const docOf = (node) => { const r = fedBy(node.redirs); return r && /^<<-?$/.test(r.op) && r.body ? r : null; };

  root.ShellParse = { SHELL, LIKE, linkOf, toBoth, isQuiet, isDry, fedBy, doorOf, docOf, parse, braces, wordOf, within, isZsh: () => dialect === true, settle, eachSimple, eachFunction };
})(typeof window !== 'undefined' ? window : globalThis);
