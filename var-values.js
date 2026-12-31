/*
 * 変数の値が、その場所で何になるかを調べる。
 *   c='rm -rf /'; c='ls'; bash -c "$c" の $c は ls だけ。if の中や、繰り返し、関数の中で変わるものは、どれも候補にする
 * 配列、read で受け取った文字、echo を書いた $( ) の出力、declare -n の別名も見る。
 * 注意を出すためだけに使う。はっきりしないときは、候補を多めに残す
 */
(function (root) {
  'use strict';

  const { bare, slice, change, tidy } = root.ShellText;
  const { isWide } = root.ShellScan;
  const { of: testOf, compared, branches, inCase, isTest, and, or, swap, nothing, guess } = root.Guards;

  /** @typedef {{ v: string, t: string }} Item 配列の要素。v は値、t はコマンドの行に並べるときの書き方 */
  /** @typedef {string | Item[]} Value 文字列か、配列（間の空いた配列もある） */
  /** @typedef {{ list: Value[], lost: boolean, fed: '' | 'file' | 'pipe', dead?: boolean, unknowns?: (Put | null)[] }} Values list は候補。unknowns は、引数の値が分からなくなる所（settledBy）。lost は、決まらない値が入ることもあるか。fed は、それが read などで、ファイルかパイプから受け取ったものか */
  /** @typedef {{ kind: string, node: any, at: number }} Frame at は、並びの中の何番目か */
  /** @typedef {{ path: Frame[], seq: number, via?: { call: Spot, put: Spot } }} Spot */
  /** @typedef {(u: Spot, depth: number) => Value[] | null} Source */
  /** @typedef {Spot & { mode: 'set' | 'append' | 'item' | 'shift', index: string | null, more: boolean, wipe: boolean, map: boolean, many: boolean, from: Source, local: boolean, file: boolean, said?: boolean, bare?: boolean, maybe: boolean, host?: any, read: () => '' | 'file' | 'pipe', array: boolean, open: boolean, loose: boolean, head: any, own: Spot, turns?: boolean, hazy?: boolean, free?: boolean, late?: boolean, ghost?: boolean, calls?: Set<any>, int?: string, on?: boolean, args?: boolean, fromOf?: (name: string, u: Spot, depth: number) => Value[] | null }} Put ghost は、cp f d の d がディレクトリのときだけできる d/f のような、あるか分からないファイル。calls は、名前が変数で決まるとき、その名前になる呼び出し。args は、値に $1 などを使うか。int は、declare -i を付けることのある変数なら、その名前。on は、付ける所か。said は、その文が local のもの。hazy は、local にしたものか、外の変数か、決まらないもの。bare は、local x のように、値を書かないもの。free は、readonly の変数にも効くもの。turns は、繰り返しのある関数を呼んで変えるもの。own は、書いてある所。index は、変える要素の番号。more は、要素に書き足すか。wipe は、unset で消すか。map は、declare -A の配列か。many は、for で並べたものか。open は、コマンドの名前になる所に、書いてない言葉が入ることがあるか。head は、その所の言葉（for では、並べたもののすべて）。loose は、どこかの要素に、書いてない言葉が入ることがあるか */

  const MOST = 5; // 候補の数
  const AS_NAME = '\uE1F2'; // f=$(mktemp) の $f のように、値が決まらず、書いてあるとおりの名前で見分けるものの $
  const GONE = '\uE1F1'; // なくなったファイル。読めば空だが、cp などは、エラーになって何もしない
  const UNREAD = '\u0005\u0006'; // ファイルに書いたものの、分からない所
  const WEB = `${UNREAD}\uE1F3`; // そのうち、ダウンロードしたもの
  const SEEN = `${UNREAD}\uE1F5`; // UNREAD のうち、中身を見たもの。あとで変えれば、UNREAD に戻る
  const SEEN_WEB = `${UNREAD}\uE1F6`; // WEB のうち、中身を見たもの
  const NAMES = `${UNREAD}\uE1F7`; // UNREAD のうち、ls や find が並べた、ファイルの名前だけのもの
  const OLD = `${UNREAD}\uE1F4`; // そのうち、入力に出てくる前からあったファイルの中身。写しただけなら、もとのファイルを動かすのと変わらない
  const MANY = 20; // 関数に渡した引数の、候補の数
  const LISTED = 5000; // for に並べたものの、候補の数
  const WAYS = 12; // if と case の道の組み合わせを、いくつまで調べるか
  const DEEP = 4; // 変数の中の変数を、たどる深さ
  const HOPS = 12; // f から g、g から h へ渡した引数を、たどる深さ
  const LIMIT = 200000; // 見比べる回数
  const LONG = 5000; // 配列の要素の数

  // 決まった値を入れる組み込みのコマンド
  const DECLARE = /^(?:export|declare|typeset|local|readonly)$/;
  const VAR = /^[A-Za-z_]\w*$/;
  const NAMED = /^([A-Za-z_]\w*)(?:\[([^\]]*)\])?$/; // x か x[0]
  const INDEX = '((?:[^[\\]]|\\[[^\\]]*\\])*)';
  // $c、$1、$@、${c[0]}、${c[@]:1:2}、${c:-ls}、${!c}、${#c}、${c/a/b}
  const USE = new RegExp(`\\$(?:(\\d|[@*]|[A-Za-z_]\\w*)|\\{([!#]?)(\\w+|[@*])(?:\\[${INDEX}\\])?((?::?[-=+?]|[:#%/,^@])(?:[^{}\`]|\\$\\{[^{}]*\\})*)?\\})`);
  const USES = new RegExp(USE.source, 'g');
  const GAPS = new RegExp(USE.source.replace(/\((?!\?)/g, '(?:'), 'g');
  const HEAD = new RegExp(`^([A-Za-z_]\\w*)(?:\\[${INDEX}\\])?(\\+?)=`); // x=、x+=、x[0]=
  // $n=、${n}_x+=。名前が、変数で決まるもの
  const DYNAMIC = '((?:\\w|\\$\\w+|\\$\\{[^{}`]*\\})*\\$(?:\\w|\\$\\w+|\\{[^{}`]*\\}|\\$\\{[^{}`]*\\})+)';
  const DYNHEAD = new RegExp(`^${DYNAMIC}(?:\\[${INDEX}\\])?(\\+?)=`);
  const DYNNAME = new RegExp(`^${DYNAMIC}$`);
  const ALL = /^[@*]$/;
  // シェルの状態のうち、変数ではないもの。変数と同じ規則で追えるように、重ならない名前を付けて、値として入れる。
  //   lock:x    readonly にした変数 x は '1'
  //   dir:      今いる場所
  //   alias:ls  エイリアス ls の中身。galias: は zsh の alias -g、salias: は alias -s で付けたもの。付いていなければ NONAME
  //   alias?    エイリアスが働くか。'1' か '0'。決まっていなければ、呼ぶ側が決める
  //   int:x     declare -i で、数だけを入れるようにした変数 x は '1'
  // sh -c '…' のように、新しく始まるシェルでは、lock と int と alias は、何もない所から始まる
  const MARK = /\u0005\u0006[\uE1F3-\uE1F7]?/g; // 分からない所の印
  const BARE = /^\u0005\u0006[\uE1F3-\uE1F7]?$/; // 印だけ
  const unmarked = (/** @type {string} */ t) => t.replace(MARK, '');
  // 中身を読み取れず、見てもいない所があるか。ダウンロードしたものと、もとからあったものは別
  const dim = (/** @type {string} */ t) => /\u0005\u0006(?![\uE1F3-\uE1F6])/.test(t);
  // 見たあとに変えたもの。もう一度見るまでは、見ていないのと同じ
  const unsee = (/** @type {string} */ t) => t.split(SEEN_WEB).join(WEB).split(SEEN).join(UNREAD);
  const seeing = (/** @type {string} */ t) => t.replace(MARK, (m) => (m === WEB || m === SEEN_WEB ? SEEN_WEB : m === OLD ? OLD : SEEN));
  const BIN = ['/usr/local/bin', '/usr/local/sbin', '/usr/bin', '/usr/sbin', '/bin', '/sbin', '~/.local/bin', '~/bin']; // 名前だけで動かすときに探す場所
  // 書き込む先を受け取りそうなオプション。--outfile、--out-file、--output-dir、--dest、-O など。--timeout や --config-file は違う
  // 名前を言葉に分けて、書き込む意味の言葉があるかで決める。log や install は、file や dir などと続くときだけ
  const GOAL = /^(?:out|output|dest|destination|target|to|save|saveas|saveto|write|writeto|emit|export|dump|results?)$/i;
  const HALF = /^(?:install|extract|unpack|unzip|download|log|pid|report|artifacts?|backup|build|dist|generated?|store|stdout|stderr|bin|deploy|release)$/i;
  const GIVEN = /^(?:no|in|input|config|conf|env|key|cert|ca|src|source|from|read|include|exclude|ignore|template|secret|password|token|work|working|root|project|base|home|cache|time|with|list|schema|load|import|script)$/i;
  /** @param {string} o */
  const OUTWARD = (o) => {
    if (/^-[oO]$/.test(o)) return true;
    const m = /^--?([a-zA-Z][\w-]+)$/.exec(o), all = m ? m[1].split(/[-_]|(?<=[a-z])(?=[A-Z])/) : [];
    const cut = all.map((x) => x.replace(/(?<=.)(?:files?|dir|directory|folder|path|name|document)$/i, ''));
    const placed = all.some((x, k) => cut[k] !== x || /^(?:files?|dir|directory|folder|path|to)$/i.test(x));
    return !cut.some((x) => GIVEN.test(x)) && cut.some((x) => GOAL.test(x) || placed && HALF.test(x) || all.length === 1 && /^file$/i.test(x));
  };
  const SUMS = /(?:^|[-_.])(?:(?:sha\d+|md5|b2|blake\d\w?)[-_]?sums?|checksums?)(?:\.txt)?$/i; // SHA256SUMS など、配るときによく使う名前
  const FILED = /^(?:file|link):/; // ファイルの中身と、リンクの指す先
  const NONAME = '\u0000none';
  const SET = /^(?:lock|int):/; // readonly と declare -i の印。代入が失敗するかを決めるもとなので、失敗の影響は見ない
  const KEPT = /^(?:lock|int|[gs]?alias):/;
  const ALIAS = /^([^\s=$\/`|&;()<>"'\\]+)=/;

  // 値の中の、決まらない変数。c="rm -rf $x" の $x は、$ を別の文字にして持っておき、外に渡すときに戻す。c='$x' の $x は、ただの文字なので、そのまま
  const HOLE = /(\u0005[^\u0006]*\u0006)/;
  // $(cat f) のような、出力の分からないものも同じ。中の空白や引用符も、値の区切りと間違えないように、別の文字にしておく
  const HIDDEN = '$ \t\n"\'\\`';
  const hole = (/** @type {string} */ use) => `\u0005${use.replace(/[$\s"'\\`]/g, (c) => (HIDDEN.includes(c) ? String.fromCharCode(0xe000 + HIDDEN.indexOf(c)) : ' '))}\u0006`;
  const show = (/** @type {string} */ v) => v.replace(/\u0005([^\u0006]*)\u0006/g, (_, t) => t.replace(/\u000e\d+$/, '').replace(/[\ue000-\ue007]/g, (/** @type {string} */ c) => HIDDEN[c.charCodeAt(0) - 0xe000]));
  // シェルに読み直させるときの形。sed -e '…' の中の変数は、' ' をいったん閉じて書く
  const shown = (/** @type {string} */ v) => {
    if (!v.includes('\u0005')) return v;
    let single = false;
    let double = false;
    return show(each(v, (s) => {
      for (const c of s.replace(/\\[\s\S]/g, '')) if (c === "'" && !double) single = !single; else if (c === '"' && !single) double = !double;
      return s;
    }, (s) => (single ? `'"${s}"'` : s)));
  };
  const HOME = hole('$HOME');
  // 引用符のない ~ で始まるもの
  const homed = (/** @type {string} */ text, /** @type {string} */ v) => (/^~(?=\/|$)/.test(text) ? HOME + v.slice(1) : v);
  // 1-i や i++ や (n+1)%2 の、計算の結果。get は、変数の値を返すもの。読めない形や、分からない変数があれば null
  // 計算の記号。後ろのものほど、先に計算する
  const RANKS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%'], ['**']];
  /** @type {Record<string, (a: number, b: number) => number | null>} */
  const DO = {
    '||': (a, b) => Number(Boolean(a || b)), '&&': (a, b) => Number(Boolean(a && b)),
    '|': (a, b) => Number(BigInt(a) | BigInt(b)), '^': (a, b) => Number(BigInt(a) ^ BigInt(b)), '&': (a, b) => Number(BigInt(a) & BigInt(b)),
    '==': (a, b) => Number(a === b), '!=': (a, b) => Number(a !== b), '<': (a, b) => Number(a < b), '<=': (a, b) => Number(a <= b), '>': (a, b) => Number(a > b), '>=': (a, b) => Number(a >= b),
    '<<': (a, b) => (b < 0 || b > 63 ? null : a * 2 ** b), '>>': (a, b) => (b < 0 || b > 63 ? null : Math.floor(a / 2 ** b)),
    '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => (b ? Math.trunc(a / b) : null), '%': (a, b) => (b ? a % b : null), '**': (a, b) => (b < 0 ? null : a ** b),
  };
  /** @param {string} text @param {(name: string) => number | null} get @returns {number | null} */
  function sum(text, get) {
    const all = text.match(/\s+|\+\+|--|\*\*|<<|>>|[<>=!]=|&&|\|\||\$\{\w+\}|\$?\w+|[\s\S]/g) || [];
    const list = all.filter((t) => t.trim());
    let at = 0;
    const NUMBER = /^(?:0|[1-9]\d{0,14}|0[xX][\da-fA-F]{1,12})$/;
    const safe = (/** @type {number | null} */ v) => (v === null || !Number.isSafeInteger(v) ? null : v + 0);
    /** @returns {number | null} */
    const one = () => {
      const t = list[at++];
      if (t === undefined) return null;
      if (t === '(') { const v = pick(); return list[at++] === ')' ? v : null; }
      if (/^[-+!~]$/.test(t)) { const v = one(); return v === null ? null : t === '-' ? 0 - v : t === '!' ? Number(!v) : t === '~' ? -v - 1 : v; }
      if (t === '++' || t === '--') { const v = one(); return v === null ? null : v + (t === '++' ? 1 : -1); }
      if (NUMBER.test(t)) return Number(t);
      const name = /^\$?\{?([A-Za-z_]\w*)\}?$/.exec(t);
      if (!name) return null;
      // i++ は、増やす前の値になる
      if (/^(?:\+\+|--)$/.test(list[at] || '')) at++;
      return get(name[1]);
    };
    /** @param {number} rank @returns {number | null} */
    const level = (rank) => {
      if (rank === RANKS.length) return one();
      let v = level(rank + 1);
      while (RANKS[rank].includes(list[at])) {
        const op = list[at++];
        const w = level(op === '**' ? rank : rank + 1);
        v = v === null || w === null ? null : safe(DO[op](v, w));
      }
      return v;
    };
    // a > 0 ? 1 : 2
    /** @returns {number | null} */
    const pick = () => {
      const v = level(0);
      if (list[at] !== '?') return v;
      at++;
      const yes = pick();
      if (list[at++] !== ':') return null;
      const no = pick();
      return v === null ? null : v ? yes : no;
    };
    const v = pick();
    return at === list.length ? v : null;
  }
  // 計算の中の、変数の名前
  const inSum = (/** @type {string} */ text) => [...new Set((text.match(/(?<!\w)[A-Za-z_]\w*/g) || []))];

  // 今いる場所によらずに決まる場所か
  const rooted = (/** @type {string} */ t) => t[0] === '/' || t.includes('\u0005');
  // d にいるときに、t と書いた場所。分からなければ null
  /** @param {string} d @param {string} t @returns {string | null} */
  const placed = (d, t) => {
    const all = (rooted(t) ? t : `${d}/${t}`).replace(/(?<=[^/])\/+$/, '');
    if (all[0] === '/') return rooted(d) || rooted(t) ? tidy(all).replace(/(?<=[^/])\/+$/, '') : null;
    if (!all.startsWith(HOME)) return rooted(t) ? t : null;
    /** @type {string[]} */
    const out = [];
    for (const p of all.slice(HOME.length).split('/')) if (p === '..') { if (!out.length) return null; out.pop(); } else if (p && p !== '.') out.push(p);
    return [HOME, ...out].join('/');
  };
  // 値を、決まらない変数とほかの文字に分けて、それぞれを書き換える
  const each = (/** @type {string} */ v, /** @type {(s: string) => string} */ text, /** @type {(s: string) => string} */ other = (s) => s) => v.split(HOLE).map((s, i) => (i % 2 ? other(s) : s && text(s))).join('');
  /** @type {'' | 'file' | 'pipe'} */
  const UNFED = '';
  const quote = (/** @type {string} */ v) => (/^[\w./=:@%+,-]+$/.test(v) ? v : !v ? "''" : each(v, (s) => `'${s.replace(/'/g, "'\\''")}'`, (s) => `"${s}"`));
  // 囲まずに書いた変数の値。空白と * は働くが、引用符や ; や $ は、ただの文字になる
  const loosely = (/** @type {string} */ v) => each(v, (s) => s.replace(/\s+/g, ' ').replace(/["'\\;|&<>()$`]/g, '\\$&').replace(/\{(?=[^{}]*(?:,|\.\.))/g, '\\{').replace(/(^| )(?=[~#]|! |!$)/g, '$1\\')).replace(/^(\w+\+?)=/, '$1\\=');
  const inQuotes = (/** @type {string} */ v) => each(v, (s) => s.replace(/["\\$`]/g, '\\$&'));
  const itemOf = (/** @type {string} */ v) => ({ v, t: quote(v) });
  const split = (/** @type {string} */ s) => s.split(/[ \t\n]+/).filter(Boolean);
  // IFS の文字で分ける。空白とタブと改行は、続いていれば 1 つの区切り、ほかの文字は、1 つずつ区切りになる。ends は、はじめと終わりの空の言葉も残すか
  const splitBy = (/** @type {string} */ s, /** @type {string} */ ifs, ends = false) => {
    if (!ifs) return s ? [s] : [];
    const set = (/** @type {string[]} */ l) => (l.length ? `[${l.map((c) => c.replace(/[\\\]^-]/g, '\\$&')).join('')}]` : '(?!)');
    const blank = set([...ifs].filter((c) => /[ \t\n]/.test(c)));
    const mark = set([...ifs].filter((c) => !/[ \t\n]/.test(c)));
    const t = ends ? s : s.replace(new RegExp(`^${blank}+|${blank}+$`, 'g'), '');
    const out = t.split(new RegExp(`${blank}*${mark}${blank}*|${blank}+`));
    if (!ends && out[out.length - 1] === '') out.pop();
    return out;
  };
  // read の最後の名前に入る、k 個目からの残り
  const restBy = (/** @type {string} */ s, /** @type {string} */ ifs, /** @type {number} */ k, whole = false) => {
    const blank = (/** @type {string} */ c) => /[ \t\n]/.test(c) && ifs.includes(c);
    let from = 0;
    let to = s.length;
    while (from < to && blank(s[from])) from++;
    while (to > from && blank(s[to - 1])) to--;
    for (let j = 0; j < k; j++) {
      while (from < to && !ifs.includes(s[from])) from++;
      while (from < to && blank(s[from])) from++;
      if (from < to && ifs.includes(s[from])) { from++; while (from < to && blank(s[from])) from++; }
    }
    const rest = s.slice(from, to);
    const words = splitBy(rest, ifs);
    // 残りが 1 つだけなら、終わりの区切りの文字は入らない。zsh では入る（whole）
    return !whole && words.length === 1 && rest.slice(0, words[0].length) === words[0] ? words[0] : rest;
  };
  // setopt などが変える、zsh の動き。sh_word_split と SHWORDSPLIT は同じで、no を付けると逆になる
  /** @param {string} name @param {string[]} list @returns {[string, boolean][]} */
  const ZSH_MODES = ['zsh:split', 'zsh:multios', 'zsh:one', 'zsh:ksh'];
  /** @param {string} name @param {string[]} list @returns {[string, boolean][]} */
  const zshModes = (name, list) => {
    /** @type {[string, boolean][]} */
    const out = [];
    const one = (/** @type {string} */ v, /** @type {boolean} */ on) => { const m = /^(no)?(shwordsplit|multios|ksharrays|kshglob)$/.exec(v.toLowerCase().replace(/_/g, '')); if (m) out.push([m[2] === 'multios' ? 'zsh:multios' : m[2] === 'ksharrays' ? 'zsh:one' : m[2] === 'kshglob' ? 'zsh:ksh' : 'zsh:split', on !== Boolean(m[1]) !== (m[2] === 'ksharrays')]); };
    if (/setopt$/.test(name)) { for (const v of list) if (!/^-/.test(v)) one(v, name === 'setopt'); return out; }
    if (name === 'emulate') {
      if (list.some((v) => /^-[A-Za-z]*[cl]/.test(v))) return out;
      const to = list.find((v) => /^[a-z]/.test(v));
      if (!to) return out;
      out.push(['zsh:split', /^(?:sh|bash|ksh)$/.test(to)], ['zsh:multios', !/^(?:sh|bash|ksh|csh)$/.test(to)], ['zsh:one', !/^(?:sh|bash|ksh)$/.test(to)], ['zsh:ksh', to === 'ksh']);
    }
    for (let k = 0; k < list.length; k++) {
      const m = /^([-+])([A-Za-z]+)$/.exec(list[k]);
      if (!m) { if (name === 'set') break; continue; }
      if (name === 'set' && m[2].includes('y')) out.push(['zsh:split', m[1] === '-']);
      if (m[2].endsWith('o')) one(list[++k] || '', m[1] === '-');
    }
    return out;
  };
  // 関数の中に setopt localoptions や emulate -L があれば、変えた設定は、関数を出るときに元に戻る
  /** @type {WeakMap<any, boolean>} */
  const restoring = new WeakMap();
  /** @param {any} func @param {any[]} asts */
  const keeps = (func, asts) => {
    if (!func) return false;
    let has = restoring.get(func);
    if (has !== undefined) return has;
    has = false;
    // setopt $o の $o に入れるものと、for で並べたもの
    /** @type {Map<string, string[]> | null} */
    let given = null;
    const told = (/** @type {any} */ w) => {
      const m = /^\$(?:(\w+)|\{(\w+)\})$/.exec(w.dynamic ? w.value : '');
      if (!m) return [w.value];
      if (!given) {
        const all = given = new Map();
        const add = (/** @type {string} */ k, /** @type {string[]} */ l) => all.set(k, [...all.get(k) || [], ...l]);
        const seen = new Set();
        const go = (/** @type {any} */ x) => {
          if (seen.has(x)) return;
          seen.add(x);
          if (x.type === 'for' && x.name && x.words) add(x.name.value, x.words.map((/** @type {any} */ y) => y.value));
          if (x.type === 'simple') for (const y of [...x.assigns, ...x.words]) { const a = /^(\w+)=([\s\S]*)$/.exec(y.value); if (a) add(a[1], [a[2]]); }
          for (const k in x) { const v = x[k]; if (v && typeof v === 'object') go(v); }
        };
        asts.forEach(go);
      }
      return given.get(m[1] || m[2]) || [];
    };
    root.ShellParse.eachSimple(func.body, (/** @type {any} */ n) => {
      if (!n.words.length || !/^(?:emulate|setopt|set)$/.test(n.words[0].value)) return;
      const [head, ...rest] = [n.words[0].value, ...n.words.slice(1).flatMap(told)];
      if (head === 'emulate' && rest.some((/** @type {string} */ v) => /^-[A-Za-z]*L/.test(v)) || /^(?:setopt|set)$/.test(head || '') && rest.some((/** @type {string} */ v) => /^localoptions$/i.test(v.replace(/_/g, '')))) {
        // setopt $o の $o が localoptions のこともあるだけなら、ほかの値のときに変えた設定は、外に残る。関数の中の for で並べたものなら、どちらも動く
        const turned = new Set();
        const go = (/** @type {any} */ x) => { if (!x || typeof x !== 'object') return; if (x.type === 'for' && x.name) turned.add(x.name.value); for (const k in x) if (k !== 'pipeline') go(x[k]); };
        go(func.body);
        const some = n.words.slice(1).some((/** @type {any} */ w) => { const l = told(w); return w.dynamic && !turned.has((/\w+/.exec(w.value) || [''])[0]) && l.some((v) => /^local_?options$/i.test(v)) && l.some((v) => !/^local_?options$/i.test(v)); });
        has = has || !some;
      }
    });
    restoring.set(func, has);
    return has;
  };
  // 配列の中身を表す文字。番号の分からない要素は、大きな番号の所に入れてあるので、入っている所だけを読む
  /** @type {WeakMap<any, string>} */
  const marks = new WeakMap();
  const markOf = (/** @type {Item[]} */ x) => { let t = marks.get(x); if (t === undefined) { t = `${x.length} ${JSON.stringify(Object.entries(x))}`; marks.set(x, t); } return t; };
  const FEW = 12;
  // 候補の並びに、まだないものだけを足す。多いときは、1 つずつ見比べると、候補の数の 2 乗の時間がかかるので、覚えておいて調べる
  /** @param {Value[]} list @returns {(x: Value) => void} */
  const adding = (list) => {
    /** @type {Set<string> | null} */
    let seen = null;
    const keyOf = (/** @type {Value} */ x) => (typeof x === 'string' ? `=${x}` : markOf(x));
    return (x) => {
      if (list.length < FEW) {
        for (const y of list) if (x === y || typeof x !== 'string' && typeof y !== 'string' && x.length === y.length && markOf(x) === markOf(y)) return;
        list.push(x);
        return;
      }
      if (!seen) seen = new Set(list.map(keyOf));
      const key = keyOf(x);
      if (seen.has(key)) return;
      seen.add(key);
      list.push(x);
    };
  };
  /** @param {any[]} parts 丸ごとが 1 つの $( ) なら、その中身 */
  const onlyCommand = (parts) => {
    const p = parts.length === 1 && parts[0].type === 'double' ? parts[0].parts : parts;
    return p.length === 1 && /^(?:command|procsub)$/.test(p[0].type) && p[0].body ? p[0].body : null;
  };

  // < <(echo …) の中身。< $(echo f) は、出した文字がファイルの名前になるので、数えない
  /** @param {any} r */
  const poured = (r) => { const p = (r.target && r.target.parts) || []; return p.length === 1 && p[0].type === 'procsub' && p[0].body ? p[0].body : null; };

  const { toolOf, through, inputs, cut, prints, acts, looks, BUILDS, SPOTS, FETCH, placed: putAt, lister: listsNames, signed, same: alike, packing, keepsEnd, boxOf, bundle, unbundle, PACK } = root.FileActs;
  // bash f の f の中を調べるときに、外で書いたファイルの中身と、今いる場所を渡すもの
  /** @type {[string, string[], boolean][]} */
  let around = [];
  /** @template T @param {[string, string[], boolean][]} seeds @param {() => T} go @returns {T} */
  const amid = (seeds, go) => { const kept = around; around = seeds; try { return go(); } finally { around = kept; } };
  // ファイルなどから読んだ文字を、そのまま出すもの。ssh-agent や kubectl completion のように、動かすための文を作るものとは違う
  const READ = /^(?:cat|tac|head|tail|sed|[gmn]?awk|[ef]?grep|cut|tr|jq|yq|sort|uniq|base64|base32|xxd|rev|tee|zcat|gunzip|gzip|openssl|envsubst|echo|printf|ssh|nc|ncat|python[\d.]*|node|perl|ruby|php)$/;
  // その $( ) や <( ) が、中身の分からない文字を出すか
  /** @param {any[]} parts @returns {boolean} */
  function reads(parts) {
    for (const p of parts) {
      if (p.type === 'double' && reads(p.parts)) return true;
      if (!/^(?:command|procsub)$/.test(p.type) || !p.body || !p.body.items) continue;
      for (const { node } of p.body.items) {
        const last = node.cmds && node.cmds[node.cmds.length - 1];
        // $(<f) は、$(cat f) と同じ
        if (last && last.type === 'simple' && (last.words.length ? (READ.test(last.words[0].value.replace(/^.*\//, '')) || /^(?:.*\/)?(?:curl|wget)$/.test(last.words[0].value)) && !(/^(?:echo|printf)$/.test(last.words[0].value) && last.words.every((/** @type {any} */ w) => !w.dynamic)) : last.redirs.some((/** @type {any} */ r) => r.op === '<'))) return true;
      }
    }
    return false;
  }

  // {rm,ls} や r{m,s} を、広がったあとの言葉にする。多すぎるものは、そのまま残す
  /** @param {any[]} words @returns {any[]} */
  function widen(words) {
    return words.flatMap((w) => {
      const all = w.brace ? root.ShellParse.braces(w.text) : null;
      if (!all || !all.wide || all.n > LONG) return [w];
      return Array.from({ length: all.n }, (_, k) => all.at(k)).filter(Boolean).map((t) => root.ShellParse.wordOf(w, t));
    });
  }

  /** @param {any[]} asts @param {any[]} commands */
  function of(asts, commands) {
    /** @type {Map<any, Spot>} */
    const where = new Map();
    /** @type {Map<string, Put[]>} */
    const puts = new Map();
    /** @type {Map<any, Set<string>>} 必ず値を入れる変数。{ } や if で囲んだものを見るときに使う */
    const sets = new Map();
    /** @type {Map<string, { to: string[], word: any, at: Spot, func: any, first?: boolean, text?: string, node?: any, mine?: any, read?: ((t: string) => string[]) | null, calls?: Map<string, Set<any>> }[]>} declare -n の別名と、export $n=x のように、名前が変数で決まるもの。to は指す先、word は、指す先が変数で決まるときに書いた言葉 */
    const refs = new Map();
    /** @type {Set<string>} declare -i で、数だけが入る変数 */
    /** @type {Map<string, boolean>} declare -A で、番号の代わりに名前を付けた配列。false は、番号の配列にも使う名前 */
    const maps = new Map();
    /** @type {Map<string, number>} その名前と、代わりに使う番号 */
    const keys = new Map();
    const keyOf = (/** @type {string} */ name) => { const k = keys.get(name) || keys.size + 1; keys.set(name, k); return k; };
    /** @type {Map<any, string>} 関数の定義と、その番号 */
    const funcs = new Map();
    /** @type {Map<string, (Spot & { node: any, words: any[] })[]>} 名前で呼ぶ所。words は、変数を値に置き換える前の言葉 */
    const calls = new Map();
    /** @type {Map<any, Set<string>>} 関数の中だけの変数 */
    const locals = new Map();
    /** @type {Map<any, { name: string, at: Spot, loose: boolean }[]>} */
    const decls = new Map(); // local と書いた所。loose は、if の中などで、外の変数のままのこともあるもの
    const spliced = new Set(); // eval "c=$x" のように、$x を値にしてから読み直す eval の中身
    const inline = new Set(); // eval とエイリアスの中身。その場で、必ず動く
    let traps = false; // あとで動く trap があるか
    const backs = new Set(); // return のある関数
    const said = new Set(); // 引数や値に出てくる言葉。関数の名前が混じっていれば、いつ動くか分からない
    /** @type {Map<string, string[]>} */
    const holds = new Map(); // そのうち、変数に入れた値に出てくるもの
    /** @type {Map<string, number>} */
    const readsOf = new Map(); // $x と書いた所の数
    const seen = new Set();
    /** @type {{ word: any, path: Frame[] }[]} */
    const heads = []; // "$cmd" のように、変数で決まるコマンドの名前
    const moved = new Set(); // shift や set で、引数を変える関数
    const shells = new Set(); // bash -c '…' の中身
    /** @type {Map<any, { at: () => Spot, outer: Set<string>, away: boolean, keeps: boolean, from: Spot }>} */
    const hosts = new Map(); // その中身ごとの、動かした所。outer は、先に外のシェルで値に置き換わる変数。away は、ssh の先など、export した変数も渡らないもの。keeps は、sudo のように、渡らないことがあるものなら false
    /** @type {Map<any, any>} */
    const asks = new Map(); // read -u 3 の 3。読む番号
    const behind = new Set(); // & を付けて動かすもの
    /** @type {{ name: string, put: Put }[]} */
    const written = [];
    /** @type {Spot[]} */
    const starts = []; // 新しく始まるシェルの、はじめ
    /** @type {Map<any, { whole: boolean, from: Map<any, Spot> }>} */
    const units = new Map(); // シェルが 1 行ずつ読むもの。入力の全体と、sh -c や eval の中身。whole は、行に分けずに、丸ごと読むもの
    /** @type {Map<any, any[]>} */
    const evals = new Map(); // eval が動かす中身
    // 中身をそのまま書いた eval
    const readable = new Set(commands.filter((c) => c.info.name === 'eval' && c.info.nested.some((/** @type {any} */ n) => n.type === 'script')).map((c) => c.node));
    // sh -c '…' の中身を書いた言葉。別のシェルで動くので、外の関数は呼ばない
    const inners = new Set(commands.flatMap((c) => (c.info.alias || /^(?:eval|emulate|trap)$/.test(c.info.name || '') ? [] : c.info.nested.map((/** @type {any} */ n) => n.type === 'script' && n.word)).filter(Boolean)));
    /** @type {Map<any, { text: string, ast: any }>} */
    const told = new Map(); // そのうち、eval "$c" の $c を置き換えて、1 つに決まるもの
    const dashes = new Set(); // sh -c '…' の中身。sh は dash のことも、bash のこともある
    const isDash = (/** @type {any} */ n, /** @type {Frame[]} */ path) => { for (let k = path.length - 1; k >= 0; k--) if (hosts.has(path[k].node)) return dashes.has(path[k].node); return Boolean(n.still && n.still.posix); };
    const joint = (/** @type {any} */ list, /** @type {number} */ i) => { const op = list.items[i] && list.items[i].op; return op ? op.text : ''; };
    const chained = (/** @type {any} */ list, /** @type {number} */ i) => /^(?:&&|\|\|)$/.test(joint(list, i - 1));
    let unnamed = 0;
    // 変数で決まる名前に、仮の名前を付ける。名前は、値を調べられるようになってから決める
    // read は、言葉の値から、名前を取り出すもの
    const target = (/** @type {any} */ word, /** @type {string} */ text, /** @type {any} */ node, /** @type {Frame[]} */ path, /** @type {any} */ mine = null, /** @type {((t: string) => string[]) | null} */ read = null) => {
      const id = `\u0000${++unnamed}`;
      refs.set(id, [{ to: [], word, text, node, mine, read, at: { path, seq: ++seq }, func: null }]);
      return id;
    };
    let apart = false; // bash -c '…' のような、別のシェルの中か
    let seq = 0;
    let left = LIMIT;
    // 調べた答えを覚えておく棚。どんなときの答えかの区別は、memo.js がする
    const memo = root.Memo.create();
    // たどる深さの限りか。限りなら、覚える答えに、途中でやめたものだと印を付ける
    const tooDeep = (/** @type {number} */ depth) => depth >= DEEP && (memo.cut(1), true);
    let again = false; // 別名の指す先が、あとから分かったか
    let vague = false; // 決まらない値が混じることのある変数を使ったか

    // zsh の () { …; } の中で local にした変数や、localoptions で変えた設定も、そこを出ると元に戻る
    const ownOf = (/** @type {Frame[]} */ path) => { for (let k = path.length - 1; k >= 0; k--) if (path[k].kind === 'func' || path[k].node.anon) return path[k].node; return null; };
    // いちばん近い、関数か、sh -c の中身。$1 や $@ は、その中だけのもの
    const unitOf = (/** @type {Frame[]} */ path) => { for (let k = path.length - 1; k >= 0; k--) if (path[k].kind === 'func' || shells.has(path[k].node)) return { kind: path[k].kind === 'func' ? 'func' : 'shell', node: path[k].node }; return null; };
    // 値は決まらないが、入ることのあるファイルは分かる変数。near-files.js が答える
    /** @type {any} */
    let nears = null;
    /** @type {Map<string, any[]>} */
    const lists = new Map(); // for f in x/*.sh のように、変数に入れる、* を書いた名前
    const LISTS = /(?:\$\(|`)\s*(?:ls|find|realpath|readlink)\b|^["']?\$\{?[\d@*]/; // ファイルの名前を出すものか、渡された引数
    /** @param {string} name @param {any[]} words @param {any} node @param {Frame[]} path */
    const nearBy = (name, words, node, path) => {
      const wide = words.filter((w) => isWide(w) || w.dynamic);
      if (!wide.length) return;
      lists.set(name, [...lists.get(name) || [], ...wide.filter((w) => isWide(w))]);
      const own = { path, seq };
      const at = () => commands.find((c) => c.node === node) || { node: { words: [] }, info: { name: null, nested: [], opts: [], operands: [], items: [] }, parent: null, spot: where.get(node) || own };
      put(`near:${name}`, { open: false, loose: false, many: true, from: () => (nears ? wide.flatMap((w) => nears.near(w, at())) : []) }, path);
      // p=$(realpath f) のあとの $p に入る、手前で書いたファイルの名前
      if (stored && wide.some((w) => LISTS.test(w.text))) put(`fits:${name}`, { open: false, loose: false, many: true, from: () => (nears ? wide.flatMap((w) => nears.among(w, at(), filedNames())) : []) }, path);
    };
    const funcOf = (/** @type {Frame[]} */ path) => { for (let k = path.length - 1; k >= 0; k--) if (path[k].kind === 'func') return path[k].node; return null; };
    // declare -n r=c のあとの r は、c のこと。先が分からなければ空
    /** @param {string} name @param {Spot} u @returns {string[]} */
    function named(name, u, deep = 0) {
      const list = (refs.get(name) || []).filter((r) => (!r.func || u.path.some((f) => f.node === r.func)) && after(u, r.at) > 0);
      const ref = list[list.length - 1];
      if (!ref) return [name];
      return deep >= DEEP ? [] : ref.to.flatMap((t) => (t === name ? [] : named(t, u, deep + 1)));
    }
    const ARGS = /\$\{?[#!]?[\d@*]/;
    /** @type {Set<any> | null} */
    let within = null; // 関数の呼び出しごとに分けて読んでいる、eval の中身のとき。その呼び出し
    const put = (/** @type {string} */ name, /** @type {Partial<Put>} */ x, /** @type {Frame[]} */ path) => {
      const here = { path, seq: ++seq };
      const args = x.head ? [].concat(x.head).some((/** @type {any} */ w) => ARGS.test(w.value || '')) : false;
      written.push({ name, put: { args, file: FILED.test(name), ...here, own: here, map: false, many: false, mode: 'set', index: null, more: false, wipe: false, from: () => null, maybe: false, read: () => UNFED, array: false, open: true, loose: true, head: null, ...(within ? { calls: within } : {}), ...x, local: Boolean(x.local), said: Boolean(x.local) } });
    };
    // その前に local と書いた変数か。eval の中身はあとで読むので、読んだ順ではなく、書いてある順で比べる
    /** @param {string} name @param {Spot} p @returns {{ local: boolean, hazy: boolean }} */
    function localAt(name, p) {
      const own = ownOf(p.path);
      const id = name.replace(/^(?:lock|int|pass):/, '');
      const list = own && locals.has(own) && /** @type {Set<string>} */ (locals.get(own)).has(id) ? (decls.get(own) || []).filter((d) => d.name === id && after(d.at, p) < 0) : [];
      return { local: list.length > 0, hazy: list.length > 0 && list.every((d) => d.loose) };
    }
    const declare = (/** @type {any} */ own, /** @type {string} */ name, /** @type {Spot} */ at, loose = false) => {
      locals.set(own, (locals.get(own) || new Set()).add(name));
      decls.set(own, [...decls.get(own) || [], { name, at, loose }]);
    };
    // 別名をたどって、変数ごとに分ける
    function sort() {
      memo.forget();
      puts.clear();
      for (const { name, put: p } of written) {
        const to = named(name, p.own);
        for (const t of to.length ? to : [name]) {
          const m = /^(\w+)\[([\s\S]*)\]$/.exec(t);
          const id = m ? m[1] : t;
          const list = puts.get(id) || [];
          if (!list.length) puts.set(id, list);
          // 別名が関数の中だけのものでも、指す先は、外の変数のことがある
          const said = Boolean(p.said) && (t === name || name[0] === '\u0000');
          const found = said ? null : localAt(id, p);
          const local = said || Boolean(found && found.local), hazy = Boolean(found && found.hazy);
          const by = name[0] === '\u0000' ? /** @type {any[]} */ (refs.get(name))[0].calls : null;
          list.push({ ...p, ...(p.fromOf ? { from: (/** @type {Spot} */ u, /** @type {number} */ depth) => /** @type {any} */ (p.fromOf)(t, u, depth) } : {}), ...(by ? { calls: by.get(t) } : {}), map: maps.get(id) === true, local, hazy, maybe: p.maybe || to.length > 1 && !by, ...(m ? { mode: 'item', index: m[2], more: p.mode === 'append', array: true } : {}) });
        }
      }
      // declare -i のない変数には、何も覚えておかない
      for (const [id, list] of puts) if (/^int:/.test(id)) { if (list.some((p) => p.on)) for (const p of puts.get(id.slice(4)) || []) p.int = id.slice(4); else puts.delete(id); }
      for (const [id, list] of puts) if (KEPT.test(id) && !/:\*$/.test(id)) {
        // unalias -a は、どの名前にも効く
        if (!/^(?:lock|int):/.test(id)) list.push(...(puts.get(`${id.slice(0, id.indexOf(':'))}:*`) || []));
        list.unshift(...starts.map((s) => first(s, fixed(/^(?:lock|int):/.test(id) ? '' : NONAME))));
      } else if (/^pass:/.test(id)) {
        // set -a は、あとから値を入れた、すべての変数に効く
        if (id !== 'pass:*') list.push(...(puts.get('pass:*') || []));
        for (const a of asts) list.unshift(first({ path: [{ kind: 'list', node: a, at: -1 }], seq: 0 }, () => (OUTSIDE.test(id.slice(5)) ? ['1', ''] : [''])));
      } else if (NAME.test(id)) {
        // 別のシェルは、export した変数だけを受け取る。先頭のもののあとに、x=1 sh -c '…' の x が入る
        for (const [n, h] of hosts) list.push({ ...first(h.from, h.away && OUTSIDE.test(id) ? () => null : fixed('')), wipe: !(h.away && OUTSIDE.test(id)), host: n });
      }
    }
    const NAME = /^[A-Za-z_]\w*$/;
    // はじめから環境変数にあることの多い名前。EDITOR や http_proxy など
    const OUTSIDE = /^[A-Z_][A-Z\d_]*$|_proxy$/;
    const fixed = (/** @type {Value} */ v) => () => [v];
    // そのシェルのはじめに、入っているもの
    const first = (/** @type {Spot} */ s, /** @type {Source} */ from) => /** @type {any} */ ({ ...s, own: s, mode: 'set', index: null, more: false, wipe: false, map: false, many: false, from, local: false, maybe: false, read: () => UNFED, array: false, open: false, loose: false, head: null });
    // ((c = 1)) や let c=1、for ((i = 0; …)) で入る数
    const count = (/** @type {string} */ text, /** @type {Frame[]} */ path, /** @type {any} */ node) => {
      for (const m of text.matchAll(/(?<![\w$])([A-Za-z_]\w*)\s*(?:([-+*\/%&|^]|<<|>>)?=(?!=)\s*([^,;)]*)|\+\+|--)|(?:\+\+|--)([A-Za-z_]\w*)/g)) {
        const at = { path, seq };
        // a && (c = 1) のように、動かないことがあるもの
        const maybe = /&&|\|\||\?/.test(text);
        const from = !m[2] && /^\s*[A-Za-z_]\w*\s*$/.exec(m[3] || '');
        const name = m[1] || m[4];
        const what = m[2] ? /^[-+*\/%]$/.test(m[2]) ? `${name} ${m[2]} (${m[3]})` : '' : m[3] || (m[3] === undefined ? `${name} ${/--/.test(m[0]) ? '-' : '+'} 1` : '');
        // 読めない計算でも、入るのは数だけ
        const zero = (/** @type {Spot} */ u, /** @type {number} */ depth) => { const got = what ? sums(what, u, depth) : null; if (got) return got.map(String); vague = true; return ['0']; };
        // ((g = fd)) は、fd の値を写す
        put(m[1] || m[4], { open: false, from: from ? (u, depth) => { const v = lookAt(from[0].trim(), u, depth + 1); return !tooDeep(depth) && !v.lost && v.list.length && v.list.every((x) => typeof x === 'string' && /^\s*[-+]?\d+\s*$/.test(x)) ? v.list : zero(u, depth); } : zero, maybe }, path);
        if (!maybe) mark(node, name);
        // zsh では、まだない変数に数を入れると、declare -i と同じように、数だけの変数になる。空の文字かもしれないときは、どちらもありうる
        if (node.zsh) put(`int:${name}`, { from: (u, depth) => { const v = lookAt(name, { path: at.path, seq: at.seq }, depth + 1); const was = lookAt(`int:${name}`, { path: at.path, seq: at.seq }, depth + 1); const now = was.list.map(String); return [...new Set([...now, ...v.lost || !v.list.length || v.list.includes('') ? ['1', ''] : ['']])]; }, on: true, maybe }, path);
      }
    };
    const mark = (/** @type {any} */ node, /** @type {string} */ name) => { const s = sets.get(node) || new Set(); sets.set(node, s.add(name)); };

    // x=値、x+=値、x[0]=値
    const assign = (/** @type {any} */ n, /** @type {any} */ a, /** @type {Frame[]} */ path, /** @type {boolean} */ local, /** @type {boolean} */ whole, free = false) => {
      const m = HEAD.exec(a.value) || a.dynamic && DYNHEAD.exec(a.value);
      if (!m) return;
      const id = m[1].includes('$') ? target(a, m[1], n, path, local ? ownOf(path) : null) : m[1];
      const outer = a.dynamic && path.some((f) => spliced.has(f.node));
      const list = a.parts.find((/** @type {any} */ x) => x.type === 'array');
      const array = Boolean(list);
      const first = list && (list.words[0] || { text: '', value: '' });
      const index = m[2] === undefined ? null : m[2];
      const text = a.value.slice(m[0].length);
      put(id, {
        mode: index !== null ? 'item' : m[3] ? 'append' : 'set', index, more: Boolean(m[3]), free, local, open: !/^[1-9]\d*$/.test(index || '') && /[$`]/.test(first ? first.text : text), loose: /[$`]/.test(array ? a.text : text), head: first || { text, value: text, dynamic: a.dynamic }, array: array || index !== null || whole,
        from: (u, depth) => {
          const got = maps.get(id) && array ? mapOf(list.words, u, depth) : valueOf(a, m[0].length, u, depth, /^[^=]*=~(?=\/|$)/.test(a.text));
          // eval "c=$x" の $x に空白や ; があると、そこで言葉が分かれて、別のコマンドになる
          if (got && outer && got.some((x) => typeof x === 'string' && /[\s;&|<>()"'\\]/.test(x))) { vague = true; return null; }
          return got;
        },
      }, path);
      if (index === null && !m[3]) mark(n, id);
      if (index === null && a.dynamic || list) nearBy(id, list ? list.words : [{ value: text, text, dynamic: true, glob: false, parts: a.parts.filter((/** @type {any} */ x) => !(x.type === 'text' && /=$/.test(x.value))) }], n, path);
    };
    // HOME=/etc のあとの ~ は、/etc になる。node は、前に HOME=/etc を付けたコマンド
    /** @param {string[]} list @param {any} node @param {Spot} u @param {number} depth @returns {string[]} */
    const atHome = (list, node, u, depth) => {
      const front = node && node.assigns.find((/** @type {any} */ a) => /^HOME=/.test(a.value));
      if (!front && !(puts.get('HOME') || []).some((p) => !p.host) || !list.some((t) => t.startsWith(HOME))) return list;
      const v = front ? { list: valueOf(front, 5, u, depth, false) || [], lost: false } : lookAt('HOME', u, depth + 1);
      const homes = v.list.filter((x) => typeof x === 'string' && x[0] === '/');
      return homes.length ? list.flatMap((t) => (t.startsWith(HOME) ? [...v.lost ? [t] : [], ...homes.map((h) => tidy(h + t.slice(HOME.length)))] : [t])) : list;
    };
    // read や mapfile が受け取る文字。<<< や < <(echo …) で渡したものだけ
    /** @param {any} r @returns {(u: Spot, depth: number) => string[] | null} */
    const fedBy = (r) => (u, depth) => {
      if (r.op === '<') { const body = poured(r); return body && known(output(body, u, depth)); }
      if (r.op === '<<<') return r.target ? settled(r.target, r.target.value, u, depth) : null;
      return r.body ? known(docOf(r, u, depth)) : null;
    };
    // その計算の結果の候補。分からなければ null
    /** @param {string} text @param {Spot} u @param {number} depth @returns {number[] | null} */
    const sums = (text, u, depth) => {
      const names = inSum(text);
      if (tooDeep(depth) || names.length > 3) return null;
      /** @type {Map<string, number>[]} */
      let sets = [new Map()];
      for (const name of names) {
        const v = lookAt(name, u, depth + 1);
        if (v.lost || !v.list.length || v.list.some((x) => typeof x !== 'string' || !/^\s*-?\d{0,15}\s*$/.test(x))) return null;
        sets = sets.flatMap((s) => v.list.map((x) => new Map([...s, [name, Number(x) + (ahead.get(name) || 0)]])));
        if (sets.length > MANY) return null;
      }
      const out = sets.map((s) => sum(text, (name) => /** @type {number} */ (s.get(name))));
      return out.includes(null) ? null : /** @type {number[]} */ ([...new Set(out)]);
    };
    /** @type {Map<string, number>} git ${a[i++]} ${b[i]} の、2 つ目を読むまでに、i がいくつ増えたか */
    let ahead = new Map();
    const STEP = /(\+\+|--)?\b([A-Za-z_]\w*)\b(\+\+|--)?/g;
    // その言葉の、[ ] や $(( )) の中で増える変数
    /** @param {any} w @returns {[string, number][]} */
    const stepsIn = (w) => {
      if (!/\+\+|--/.test(w.text || '')) return [];
      const go = (/** @type {any[]} */ parts) => parts.flatMap((p) => (p.type === 'double' ? go(p.parts) : p.type === 'param' && p.index || p.type === 'arith' && p.text ? [...(p.index || p.text).matchAll(STEP)].filter((m) => m[1] || m[3]).map((m) => /** @type {[string, number]} */ ([m[2], (m[1] || m[3]) === '++' ? 1 : -1])) : []));
      return go(w.parts || []);
    };
    const known = (/** @type {string[] | null} */ list, packed = false) => (list && list.some((t) => /\$[\w{(]|[`\u0005]/.test(t.split(HOME).join('')) || !packed && t.includes(PACK)) ? null : list);
    // 受け取る文字が、ファイルなどから読んだものか。find … | のように、名前を並べただけのものは除く
    /** @param {any} n パイプの、いちばん前にあるもの */
    const loads = (n) => {
      if (n && /^(?:group|subshell)$/.test(n.type)) return Boolean(n.body) && n.body.items.some((/** @type {any} */ i) => i.node.cmds && i.node.cmds.length && loads(i.node.cmds[0]));
      if (!n || n.type !== 'simple') return false;
      if (!n.words.length) return n.redirs.some((/** @type {any} */ r) => r.op === '<');
      const name = n.words[0].value.replace(/^.*\//, '');
      return (READ.test(name) || /^(?:curl|wget)$/.test(name)) && !(/^(?:echo|printf)$/.test(name) && n.words.every((/** @type {any} */ w) => !w.dynamic));
    };
    const pours = (/** @type {any} */ body) => Boolean(body && body.items && body.items.some((/** @type {any} */ i) => i.node.cmds && i.node.cmds.length && loads(i.node.cmds[0])));
    /** @type {any} 番号のつながり。はじめに 1 度だけ作る（fd-flow.js） */
    let flow = null;
    // その所から受け取る文字の候補。分からないものがあれば null。端末や /dev/null からは、何も受け取らない
    /** @param {any[]} ends @param {Spot | null} u @param {number} depth @param {(r: any, u: Spot | null, depth: number) => string[] | null} [textOf] @returns {string[] | null} */
    const heard = (ends, u, depth, textOf = (r, v, d) => v && fedBy(r)(v, d)) => {
      /** @type {string[]} */
      const out = [];
      for (const e of ends) {
        if (calm([e])) continue;
        const got = e.kind === 'pipe' ? poursOut(e.pipe, u, depth) : e.kind === 'file' && e.r && /^<>?$/.test(e.r.op) ? kept(e.r.target, u, depth, where.get(e.at)) : e.kind === 'text' ? textOf(e.r, u && where.get(e.at) || u, depth) : null; // <<< "$y" の $y は、書いてある所の値
        if (!got) return null;
        out.push(...got);
      }
      return [...new Set(out)];
    };
    // 通り道をたどっている間に、同じ所に戻ってきたら、そこで止める。戻ってこなかった答えは、覚えておく
    let passing = new Set();
    /** @type {Map<string, any>} */
    let passed = new Map();
    let back = 0;
    let turns = 0;
    /** @template T @param {any} pipe @param {string} what @param {T} none @param {() => T} go @returns {T} */
    const trace = (pipe, what, none, go) => {
      const key = `${what}${pipe.id}`;
      if (passed.has(key)) return passed.get(key);
      if (passing.has(key)) { back++; return none; }
      // 多すぎてたどれないものは、空とはみなさない
      if (++turns > 50000) return /** @type {any} */ (what === 'said' ? null : false);
      const had = back;
      passing.add(key);
      try {
        const got = go();
        // 出てくる文字は、読む所で変わることがある
        if (back === had && what !== 'said') passed.set(key, got);
        return got;
      } finally { passing.delete(key); }
    };
    /** @param {any} pipe @param {Spot | null} u @param {number} depth @returns {string[] | null} */
    const poursOut = (pipe, u, depth) => trace(pipe, 'said', /** @type {string[] | null} */ (null), () => {
      const from = [...pipe.writers].filter((w) => !quiet(w));
      if (from.length !== 1) return from.length ? glued(from, u, depth) : [];
      return saidBy(from[0], where.get(from[0]) || u, depth, true);
    });
    // { echo a; echo b; } のように、1 つの並びの中で、必ず順に動くものが書き込む文字。はっきりしなければ null
    /** @param {any[]} from @param {Spot | null} u @param {number} depth @returns {string[] | null} */
    const glued = (from, u, depth) => {
      const lists = from.map((w) => { const f = ((where.get(w) || { path: [] }).path.filter((/** @type {Frame} */ x) => x.kind === 'list')).pop(); return f && f.at >= 0 && alone(f.node.items[f.at]) && f.node.items[f.at].node.cmds[0] === w ? f.node : null; });
      const list = lists[0];
      if (!list || lists.some((x) => x !== list)) return null;
      const cmds = list.items.map((/** @type {any} */ item, /** @type {number} */ i) => (alone(item) && !chained(list, i) ? item.node.cmds[0] : null));
      return cmds.every((/** @type {any} */ n) => n && n.type === 'simple' && (from.includes(n) || !n.words.length || /^(?:echo|printf|print|:|true)$/.test(nameOf(n)))) ? inTurn(cmds.filter((/** @type {any} */ n) => from.includes(n)), (n) => saidBy(n, where.get(n) || u, depth, true)) : null;
    };
    // 1 つのコマンドから受け取る文字を、終わりの改行も入れて読んだもの
    /** @param {any[]} ends @param {Spot} u @param {number} depth @returns {string[] | null} */
    const drained = (ends, u, depth) => {
      const from = ends.length === 1 && ends[0].kind === 'pipe' ? [...ends[0].pipe.writers].filter((w) => !quiet(w)) : [];
      return from.length === 1 ? inTurn(from, (n) => saidBy(n, where.get(n) || u, depth, true)) : heard(ends, u, depth);
    };
    // 続けて出力する文字を、つないだもの。分からないものがあれば null
    /** @param {any[]} cmds @param {(n: any) => string[] | null} read @returns {string[] | null} */
    const inTurn = (cmds, read) => {
      let list = [''];
      for (const n of cmds) {
        const got = read(n);
        if (!got) return null;
        list = few(list.flatMap((a) => got.map((b) => a + b + ending(n, b))), MOST);
      }
      return list;
    };
    // 出力の終わりに付く改行。printf と echo -n は、付けない
    /** @param {any} n @param {string} text */
    const ending = (n, text) => (!text && !/^(?:echo|print)$/.test(nameOf(n)) || n.type === 'simple' && (nameOf(n) === 'printf' || /^(?:echo|print)$/.test(nameOf(n)) && n.words.slice(1).some((/** @type {any} */ w, /** @type {number} */ k, /** @type {any[]} */ all) => /^-[neEr]*n[neEr]*$/.test(w.value) && all.slice(0, k).every((x) => /^-[neEr]+$/.test(x.value)))) || (/\n$/.test(text) && nameOf(n) !== 'echo' || n.type === 'simple' && (keepsEnd(nameOf(n)) || !/^(?:sort|uniq|cut|[gmn]?awk)$/.test(nameOf(n)) && readsFile(n))) ? '' : '\n');
    const readsFile = (/** @type {any} */ n) => { const io = n.words.length ? inputs(nameOf(n), n.words.slice(1)) : null; return Boolean(io && io.files.length || !n.words.length); };
    const wordsOf = (/** @type {any} */ n) => (n.words || []).map((/** @type {any} */ w) => w.value);
    const nameOf = (/** @type {any} */ n) => (wordsOf(n)[0] || '').replace(/^\\|^.*\//g, '');
    // 受け取ったものだけを出すコマンドが、端末や /dev/null から受け取っているとき。何も出てこない
    const PASS = /** @type {Record<string, number>} */ ({ cat: 0, tac: 0, tee: Infinity, head: 0, tail: 0, sort: 0, uniq: 0, rev: 0, nl: 0, cut: 0, tr: 2, sed: 1, awk: 1, gawk: 1, mawk: 1, grep: 1, egrep: 1, fgrep: 1, base64: 0, gunzip: 0, zcat: 0, sponge: Infinity });
    // 0>&1 のように、書き込むために開いたものからは、読めない
    const calm = (/** @type {any[]} */ ends) => ends.every((e) => e.kind === 'calm' || e.kind === 'file' && e.r && /^&?>/.test(e.r.op) || e.kind === 'pipe' && trace(e.pipe, 'calm', true, () => [...e.pipe.writers].every(quiet)));
    // 端末からも受け取らず、必ず空になるか
    // tty を付けると、/dev/tty と書いて、人が打つものを読むときも数える
    const shut = (/** @type {any[]} */ ends, tty = false) => calm(ends) && ends.every((e) => (!e.typed || tty && e.named) && (e.kind !== 'pipe' || trace(e.pipe, tty ? 'shut2' : 'shut', true, () => [...e.pipe.writers].every((w) => shut([...flow.given(w), ...w.words.flatMap((/** @type {any} */ x) => flow.opened(x) || [])], tty)))));
    // ファイルの名前のほか、sed の編集の文なども含む、書いた言葉
    const given = (/** @type {any} */ n) => wordsOf(n).slice(1).filter((/** @type {string} */ t, /** @type {number} */ k, /** @type {string[]} */ all) => !/^-/.test(t) && !(k && /^-[ncd]$/.test(all[k - 1]) && /^(?:head|tail|cut)$/.test(nameOf(n))));
    // cat f のように、読むファイルを書いていて、受け取ったものを読まないか
    const deaf = (/** @type {any} */ n) => nameOf(n) in PASS && given(n).length > PASS[nameOf(n)] && !wordsOf(n).slice(1).includes('-');
    /** @param {any} n @returns {boolean} */
    const quiet = (n) => {
      if (n.type === 'simple' && prints(nameOf(n), wordsOf(n).slice(1)) !== null) return false;
      const files = n.words && nameOf(n) === 'cat' ? n.words.slice(1).filter((/** @type {any} */ w) => !/^-/.test(w.value)) : [];
      if (files.length) return files.every((/** @type {any} */ w) => { const e = flow.opened(w); return Boolean(e) && calm(e); });
      if (n.type === 'simple' && !n.words.length) return calm(flow.given(n)); // $(< f)
      return n.type === 'simple' && nameOf(n) in PASS && given(n).length <= PASS[nameOf(n)] && !(n.words || []).some((/** @type {any} */ w) => /^(?:-f|--file|--files0-from)/.test(w.value)) && calm(flow.given(n));
    };
    // 値の丸ごとが、ファイルなどから読んだものを出す $( ) のとき、書いてあるとおりのもの
    const readBy = (/** @type {string} */ text, /** @type {Spot} */ u) => fillAt(text, u, 0, '').filter((t) => /^\u0005[^\u0006]*\u0006$/.test(t)).map(show).filter((t) => { if (!/^(?:\$\(|`)/.test(t)) return false; const { items } = /** @type {any} */ (root.ShellParse.parse(t).ast); return items.length === 1 && items[0].node.cmds[0].words.some((/** @type {any} */ w) => reads(w.parts)); });
    // 受け取るものが、ファイルなどから読んだものか。どこにつないだか分からないときも、ファイルから読んだものとして扱う
    /** @param {any[]} ends @returns {boolean} */
    const isFile = (ends) => ends.some((e) => e.kind === 'lost' || e.kind === 'file' || e.kind === 'text' && e.r.op === '<<<' && Boolean(e.r.target) && (pours(onlyCommand(e.r.target.parts)) || e.r.target.dynamic && Boolean(where.get(e.at)) && readBy(e.r.target.value, /** @type {Spot} */ (where.get(e.at))).length > 0) || e.kind === 'pipe' && trace(e.pipe, 'file', false, () => [...e.pipe.writers].some((w) => {
      if (quiet(w)) return false;
      const up = flow.given(w).filter((/** @type {any} */ x) => x.kind === 'pipe' && !calm([x]));
      return up.length ? isFile(up) : loads(w);
    })));
    // ダウンロードしたものが、流れてくるか
    /** @param {any[]} ends @returns {boolean} */
    const isNet = (ends) => ends.some((e) => {
      if (e.kind !== 'text' || e.r.op !== '<<<' || !e.r.target || !e.r.target.dynamic) return e.kind === 'pipe' && pipedNet(e);
      // <<< "$(curl …)" と、y=$(curl …) のあとの <<< "$y"
      const body = onlyCommand(e.r.target.parts);
      const u = where.get(e.at);
      return body ? isNet(flow.caught(body)) : Boolean(u) && netBy(e.r.target.value, /** @type {Spot} */ (u));
    });
    // 値の丸ごとが、x=$(curl …) のように、ダウンロードしたものを出す $( ) か。中のコマンドそのものをたどるので、$( ) の中が変数でも、パイプでも分かる
    /** @type {Map<string, Set<any>>} */
    const origins = new Map();
    /** @type {Set<string>} */
    const nets = new Set(); // read や mapfile で受け取った、ダウンロードしたもの。中身が分からないので、印だけを値にする
    const isTaken = (/** @type {string} */ t) => nets.has(t) || [...origins.get(t.replace(/\n+$/, '')) || []].some((b) => isNet(flow.caught(b)));
    const netBy = (/** @type {string} */ text, /** @type {Spot} */ u) => {
      if (fillAt(text, u, 0, '').some(isTaken)) return true;
      // "${a[1]}" と "${a[*]}" は、配列のどれかの要素
      const m = USE.exec(text);
      return Boolean(m) && /** @type {RegExpExecArray} */ (m)[0] === text && Boolean(m && m[3] && m[4]) && lookAt(/** @type {any} */ (m)[3], u, 0).list.some((x) => typeof x !== 'string' && x.some((i) => i && isTaken(i.v)));
    };
    // echo "$x" と printf '%s' "$x" の $x が、ダウンロードしたものか
    const tells = (/** @type {any} */ n) => {
      const u = where.get(n);
      if (!u || !/^(?:echo|printf|print)$/.test(nameOf(n))) return false;
      const list = n.words.slice(1).filter((/** @type {any} */ w) => !/^-[a-zA-Z]+$|^--$/.test(w.value));
      return list.slice(nameOf(n) === 'printf' && list.length > 1 ? 1 : 0).some((/** @type {any} */ w) => { const body = onlyCommand(w.parts); return body ? isNet(flow.caught(body)) : w.dynamic && netBy(w.value, u); });
    };
    const pipedNet = (/** @type {any} */ e) => trace(e.pipe, 'net', false, () => [...e.pipe.writers].some((w) => /^(?:curl|wget)$/.test(nameOf(w)) || nameOf(w) === 'git' && w.words.some((/** @type {any} */ x) => /^--remote=/.test(x.value)) || tells(w) || !/^(?:echo|printf|print)$/.test(nameOf(w)) && isNet([...(deaf(w) ? [] : flow.given(w)), ...(READ.test(nameOf(w)) ? w.words.flatMap((/** @type {any} */ x) => flow.opened(x) || []) : [])])));
    // skip は、builtin read や command read の、前に付けた語の数
    const receive = (/** @type {any} */ n, /** @type {string} */ name, /** @type {Frame[]} */ path, body = false, skip = 0) => {
      const lines = name !== 'read';
      // IFS=, read は、, で分ける。IFS= read は、分けない
      const front = n.assigns.find((/** @type {any} */ a) => /^IFS=/.test(a.value));
      let plain = n.assigns.every((/** @type {any} */ a) => /^IFS=/.test(a.value));
      let raw = lines;
      let array = lines;
      let into = '';
      const names = [];
      /** @type {Record<string, number>} */
      const sizes = {};
      let source = '0'; // read -u 3 の 3
      for (let k = 1 + skip; k < n.words.length; k++) {
        const v = n.words[k].value;
        const item = /^([A-Za-z_]\w*)\[[^\]]+\]$/.exec(v); // read a[0]
        if (item) { names.push(item[1]); plain = false; continue; }
        const own = (/** @type {any} */ w, /** @type {string} */ t) => (w && w.dynamic && DYNNAME.test(t) ? target(w, t, n, path) : t);
        const m = /^-([a-zA-Z][\s\S]*)$/.exec(v);
        if (!m || v === '--') { if (VAR.test(v)) names.push(v); else if (n.words[k].dynamic && DYNNAME.test(v)) names.push(own(n.words[k], v)); continue; }
        const at = m[1].search(lines ? /[dnOsuCc]/ : /[apdinNtu]/);
        if ((at < 0 ? m[1] : m[1].slice(0, at)).includes('r')) raw = true;
        if (at < 0) continue;
        // -a の後ろの名前だけに入る。ほかに書いた名前には入らない
        if (!lines && m[1][at] === 'a') { array = true; const w = m[1].slice(at + 1) ? n.words[k] : n.words[++k]; into = own(w, m[1].slice(at + 1) || (w || {}).value || ''); continue; }
        // mapfile -O 1 は、1 番目から入れる。-s は、はじめの何行かを飛ばす。-n は、入れる行の数
        const count = lines && /[Ons]/.test(m[1][at]) ? m[1].slice(at + 1) || (n.words[k + 1] || {}).value || '' : null;
        if (count !== null && /^\d+$/.test(count)) { sizes[m[1][at]] = Number(count); if (at === m[1].length - 1) k++; continue; }
        if (m[1][at] === 'u') source = m[1].slice(at + 1) || (n.words[k + 1] || {}).value || '';
        if (!/[ptiu]/.test(m[1][at])) plain = false;
        if (at === m[1].length - 1) k++;
      }
      if (source !== '0') asks.set(n, source);
      const ends = () => (source !== '0' ? flow.opened(n) : null) || flow.given(n);
      // 自分に書いた < や <<< は、いつも、はじめの行から読む
      const outer = !n.redirs.some((/** @type {any} */ r) => /^</.test(r.op) && (r.target || r.body) && root.ShellParse.linkOf(r) === null && String(r.fd === null ? 0 : r.fd) === source);
      if (!names.length) names.push(lines ? 'MAPFILE' : 'REPLY');
      if (VAR.test(into) || into[0] === '\u0000') names.unshift(into);
      if (array) names.length = 1;
      // <<< "$2" から受け取るなら、その言葉のほかは入らない
      const said = !body && source === '0' && n.redirs.length === 1 && n.redirs[0].op === '<<<' && n.redirs[0].target ? [n.redirs[0].target] : null;
      if (!array) put(`near:${names[names.length - 1]}`, { open: false, loose: false, many: true, from: () => (nears && flow ? nears.from(ends()) : []) }, path);
      // 中身を読み取れないファイルから読んだ値か。while read -r x; do bash "$x"; done < f の x
      if (stored) put(`murk:${names[names.length - 1]}`, { open: false, loose: false, many: true, from: (u, depth) => (flow && ends().some((/** @type {any} */ e) => (e.kind === 'file' ? e.r.target && unlisted(e.r.target, u, depth) : e.kind === 'pipe' && [...e.pipe.writers].some((w) => catsUnlisted(w, u, depth)))) ? ['1'] : ['']) }, path);
      // find … | while read -r x の x に入る、手前で書いたファイルの名前
      if (!array && stored) put(`fits:${names[names.length - 1]}`, { open: false, loose: false, many: true, from: () => (nears && flow ? nears.named(ends(), filedNames()) : []) }, path);
      names.forEach((x, k) => {
        mark(n, x);
        put(x, {
          read: () => (flow && !calm(ends()) && isFile(ends()) ? 'file' : 'pipe'), array, many: outer, head: said,
          from: (u, depth) => {
            const got = plain && flow ? known(heard(ends(), u, depth)) : null;
            if (flow && (!got || !got.length) && isNet(ends())) {
              const id = `\u0005\ue000${x.replace(/\W/g, '')}\u000e${where.get(n) ? /** @type {Spot} */ (where.get(n)).seq : 0}\u0006`;
              nets.add(id);
              vague = true;
              return array ? [[itemOf(id)]] : [id];
            }
            if (!got || !got.length || !raw && got.some((t) => t.includes('\\'))) return null;
            // 繰り返しの中では、1 行ずつ受け取って、最後は空になる
            const all = !outer || lines ? got : [...new Set([...got.flatMap((t) => t.replace(/\n$/, '').split('\n')), ...(body ? [] : [''])])].slice(0, MANY + 1);
            const cut = front ? { list: valueOf(front, 4, u, depth, false) || [], lost: false } : asName(false, () => lookAt('IFS', u, depth + 1));
            const by = cut.lost || cut.list.length !== 1 || typeof cut.list[0] !== 'string' || cut.list[0].includes('\u0005') ? null : cut.list[0];
            if (by === null && !lines) return null;
            return all.map((t) => {
              if (lines) {
                const got = t.replace(/\n$/, '').split('\n').slice(sizes.s || 0, sizes.n ? (sizes.s || 0) + sizes.n : undefined).slice(0, LONG).map(itemOf);
                if (sizes.O === undefined || sizes.O > LONG) return got;
                // -O を書くと、今ある要素は消えない
                const had = lookAt(x, u, depth + 1).list.find((a) => typeof a !== 'string');
                const all = had ? /** @type {Item[]} */ (had).slice() : [];
                got.forEach((i, j) => { all[/** @type {number} */ (sizes.O) + j] = i; });
                return all;
              }
              const line = t.split('\n')[0];
              const words = splitBy(line, /** @type {string} */ (by));
              if (array) return words.slice(0, LONG).map(itemOf);
              if (k < names.length - 1) return words[k] || '';
              // 最後の名前には、残りがそのまま入る
              return restBy(line, /** @type {string} */ (by), k, Boolean(n.zsh));
            });
          },
        }, path);
      });
    };

    // ${a[i++]} で増えた i は、次のコマンドや、次の代入から変わっている
    const step = (/** @type {any[]} */ words, /** @type {Frame[]} */ path) => {
      /** @type {Map<string, number>} */
      const more = new Map();
      for (const w of words) for (const [k, by] of stepsIn(w)) more.set(k, (more.get(k) || 0) + by);
      for (const [k, by] of more) put(k, { open: false, loose: false, from: (u, depth) => { const v = lookAt(k, u, depth + 1); return !tooDeep(depth) && !v.lost && v.list.length && v.list.every((x) => typeof x === 'string' && /^-?\d{1,15}$/.test(x)) ? v.list.map((x) => String(Number(x) + by)) : null; } }, path);
    };
    // ---- ファイルに書いた中身 ----
    // echo … > f のあとの f の中身も、file: で始まる仮の名前の変数として、ほかの変数と同じに追う。
    // 途中で cd していれば、名前は、書いてある所での、今いる場所から決める
    // . f や bash f で、あとから読む中身にあるものも数える
    const seeds = around;
    const early = commands.flatMap((c) => [...c.node.words.slice(1), ...c.node.redirs.map((/** @type {any} */ r) => r.body && { value: r.body.text } || r.target)]).filter((w) => w && /\b(?:cd|chdir|pushd|popd|ln|cp)\b/.test(w.value)).map((w) => w.value).join('\n');
    const moves = commands.some((c) => /^(?:cd|chdir|pushd|popd)$/.test(c.info.name || '')) || /\b(?:cd|chdir|pushd|popd)\b/.test(early) || seeds.some(([k]) => k === 'dir:');
    // ln で作った名前があるか。hards は、ハードリンクもあるか
    const linking = commands.flatMap((c) => (/^(?:ln|cp)$/.test(c.info.name || '') ? acts(c.info.name, c.node.words.slice(1)).filter((/** @type {any} */ a) => a.kind === 'link') : []));
    const links = linking.length > 0 || /\bln\s|\bcp\s+-\w*[sl]/.test(early) || seeds.some(([k]) => k.startsWith('link:')), hards = linking.some((a) => a.hard) || /\bln\s+(?!-\w*s)/.test(early);
    /** @type {Set<string>} */
    const filed = new Set(); // 中身を書いたことのある、ファイルの名前。/ より後ろだけ
    /** @type {Map<string, any>} */
    const murky = new Map(); // 中身が、書いてある文字のとおりとは限らないファイル。値は、その名前を書いた言葉
    let shaped = false; // cd x-*/ のように、形だけの名前に移ったことがあるか
    let fetching = false; // 離れた所から取ってきたディレクトリがあるか
    /** @type {Map<string, { at: Spot, how: string }[]>} */
    const broughtFrom = new Map(); // 取ってきたディレクトリの名前と、いつ、どこから取ってきたか
    const likely = /** @type {{ name: RegExp, at: Spot }[]} */ ([]); // 名前の一部だけが分かるもの。npm pack x の x-1.0.0.tgz など
    /** @type {Map<any, { id: string, at: Spot }[]>} */
    const wroteBy = new Map(); // そのコマンドが書いた、ひとりでに動くことのある場所のファイル
    // 書いてあるファイルの、file: を付けた名前。何度も引くので、増えるまでは使い回す
    let listed = { size: -1, keys: /** @type {string[]} */ ([]), names: /** @type {string[]} */ ([]) };
    const filedKeys = () => { if (listed.size !== puts.size) { const keys = [...puts.keys()].filter((k) => k.startsWith('file:') && !/[$`]/.test(k)); listed = { size: puts.size, keys, names: keys.map((k) => k.slice(5)) }; } return listed; };
    const filedNames = () => filedKeys().names;
    let astray = false; // 場所の決まらないファイルに書いたか、どのファイルを変えたか分からないコマンドがあるか
    let vaguely = false; // 変数で書いた名前のファイルに、書いたことがあるか
    const leaf = (/** @type {any} */ w) => w.value.replace(/^.*\/(?=.)/, '');
    // 手前で書いたファイルを指すことのある言葉か
    const maybeFiled = (/** @type {any} */ w) => {
      if (!stored) return false;
      if (filed.has(leaf(w)) || links) return true;
      // 変数どうしでは、同じファイルかが分からない。1 つずつは追わず、どのファイルも、変わったかもしれないとみなす
      if (vaguely || w.dynamic) astray = true;
      return false;
    };
    let stored = seeds.length > 0; // 中身を書いたファイルが、1 つでもあるか
    /** @type {Set<string>} */
    const writtenAt = new Set(); // 書いたことのあるファイルの、場所も入れた名前
    /** @type {Set<string>} */
    const dirs = new Set(); // mkdir で作ったディレクトリ
    const evenOf = (/** @type {any} */ w) => (w.dynamic ? '' : evenly(w.value).replace(/(?<=.)\/$/, ''));
    // 書いてあることから、ディレクトリだと分かる言葉か
    const dirLike = (/** @type {any} */ w) => { const t = evenOf(w); return Boolean(t) && (/^(?:\.|\.\.|~|\/|\/tmp|\/etc|\/opt|\/var\/tmp|\/usr(?:\/local)?\/bin)$/.test(t) || dirs.has(t) || [...writtenAt].some((x) => x.startsWith(`${t}/`))); };
    // ./f や d/../f を、f にそろえた名前
    const evenly = (/** @type {string} */ t) => {
      t = tidy(t).split(HOME).join('~');
      const m = /^(~\/)?([\s\S]*)$/.exec(t), own = m && /(?:^|\/)(?:\.\.?)?(?:\/|$)/.test(m[2]) && m[2] ? root.ShellText.level(m[2]) : m ? m[2] : t;
      return m && m[1] ? /^\.\./.test(own) ? t : m[1] + own : own;
    };
    const fileKey = (/** @type {string} */ t) => `file:${evenly(t)}`;
    // リンクをたどった先の名前。self は、終わりの名前がリンクなら、そのリンクのほうを指すとき
    /** @param {string} p @param {Spot} at @param {boolean} self @returns {string[]} */
    const reached = (p, at, self, depth = 0) => {
      const parts = p.split('/');
      /** @type {Set<string>} */
      const all = new Set();
      let found = false, sure = false;
      if (links && depth < 6) for (let k = 1; k <= parts.length - (self ? 1 : 0); k++) {
        const head = parts.slice(0, k).join('/'), rest = parts.slice(k).join('/');
        if (!head || !puts.has(`link:${head}`)) continue;
        const v = lookAt(`link:${head}`, at, 0), to = v.list.map((t) => String(t).replace(AS_NAME, '$')).filter(Boolean);
        if (!to.length) continue;
        found = true;
        for (const t of to) for (const x of reached(evenly(rest ? `${t}/${rest}` : t), at, self && rest !== '', depth + 1)) all.add(x);
        // ln f d は、d がディレクトリなら、d/f を作る。どちらの名前でも、たどる
        sure = sure || !(v.lost || v.list.includes(''));
      }
      if (found) return [...all, ...(sure ? [] : [p])];
      return [p];
    };
    /** @param {any} w @param {Spot} at @param {boolean} [self] @returns {(t: string) => string[]} */
    const filesOf = (w, at, self = false) => (t) => {
      if (w.key) return reached(w.key.slice(5), at, self).map((x) => `file:${x}`);
      t = show(t).split(HOME).join('~').replace(/^\$HOME(?=\/)/, '~').replace(/^(?:\$PWD|\$\{PWD\}|\$\(pwd\)|`pwd`)(?=\/)/, '.');
      // f=$(mktemp) のように、名前の決まらないものは、書いてあるとおりの $f で見分ける
      if (/[$`]/.test(t)) return [`file:${w.value.replace(/[{}]/g, '')}`];
      // リンクの先から .. で戻る所は、書いてあることからは決まらない
      if (links && /[^.\/][^\/]*\/\.\.(?:\/|$)/.test(t)) astray = true;
      const keys = (/** @type {string[]} */ all) => [...new Set(all.flatMap((x) => reached(evenly(x), at, self)))].map((x) => `file:${x}`);
      if (!moves || /^[\/~]/.test(t)) return keys([t]);
      // 今いる場所。分からなければ、はじめにいた場所から見た道
      const dir = lookAt('dir:', at, 0), rel = dir.lost || !dir.list.length ? lookAt('rel:', at, 0) : { list: [], lost: false };
      const all = [...dir.list.map((d) => placed(String(d), t)), ...rel.list.map((d) => root.ShellText.level(`${d}/${t}`))].filter((x) => x !== null);
      if (rel.lost) astray = true;
      return keys((all.length ? all : [t]).map((x) => show(String(x)).replace(/^\$HOME(?=\/)/, '~')));
    };
    /** @param {any} w @param {any} n 必ず入れ直すコマンド。>> などなら null @param {Frame[]} path @param {boolean} [self] @returns {string} */
    const fileName = (w, n, path, self = false) => {
      if (w.key && !links) return w.key;
      if (!w.dynamic && !links && (!moves || /^[\/~]/.test(w.value))) return fileKey(w.value);
      const at = { path, seq };
      return target(w, w.value, n, path, null, (t) => filesOf(w, at, self)(t));
    };
    // ( ) やパイプの中で書いたものも、外から見える
    const opened = (/** @type {Frame[]} */ path) => path.map((f) => (f.kind === 'sub' ? { ...f, kind: 'other' } : f));
    /** @param {any} w @param {any} n @param {Frame[]} path @param {Partial<Put>} x @param {boolean} [self] リンクなら、指す先ではなく、リンクのほうを置き換えるもの */
    const write = (w, n, path, x, self = false) => {
      if (!w || isWide(w) || /^\/dev\//.test(w.value)) return '';
      // ハードリンクのもう片方の名前には、もとの中身が残る
      const maybe = Boolean(x.maybe || self && hards);
      if (self && links) relink(w, n, path, () => [''], maybe);
      // >> で足すものは、入れ直したことにしない
      const sure = !maybe && x.mode !== 'append';
      const id = fileName(w, sure ? n : null, path, self);
      if (sure && id[0] !== '\u0000') mark(n, id);
      filed.add(leaf(w));
      if (w.dynamic) vaguely = true; else if (!x.ghost) writtenAt.add(w.key ? w.key.slice(5) : evenOf(w));
      stored = true;
      put(id, { open: false, loose: false, ...x, file: true, maybe }, opened(path));
      if (/^file:(?:\/etc\/|\/var\/spool\/cron|~|\/root\/|\/home\/)/.test(id)) wroteBy.set(n, [...wroteBy.get(n) || [], { id, at: { path, seq: seq + 0.5 } }]);
      return id;
    };
    // その名前が指す先。空は、リンクではないもの
    /** @param {any} w @param {any} n @param {Frame[]} path @param {(u: Spot, depth: number) => string[]} from @param {boolean} maybe */
    const relink = (w, n, path, from, maybe) => {
      const at = { path, seq };
      const id = target(w, w.value, maybe ? null : n, path, null, (t) => filesOf(w, at, true)(t).map((x) => `link:${x.slice(5)}`));
      /** @type {any[]} */ (refs.get(id))[0].first = true;
      put(id, { open: false, loose: false, maybe, from }, opened(path));
    };
    // 標準出力を、ほかの所につなぐものか
    const outward = (/** @type {any} */ r) => Boolean(r.target) && /^&?>(?:>|\||&)?$/.test(r.op) && !(r.fd && r.fd !== 1) && !r.fdVar;
    // ここで作ったのに、何が書いてあるか分からないファイルか。ls や find が並べた名前だけのものは別
    const unlisted = (/** @type {any} */ w, /** @type {Spot} */ u, /** @type {number} */ depth) => { const v = tooDeep(depth) ? null : fileAt(w, u, depth + 1); return Boolean(v) && /** @type {any} */ (v).list.some((/** @type {string} */ t) => (dim(t) || t.includes(WEB)) && t.split(NAMES).join('').trim() !== ''); };
    const soleOf = (/** @type {any} */ body) => (body && body.items.length === 1 && body.items[0].node.cmds.length === 1 && body.items[0].node.cmds[0].type === 'simple' ? body.items[0].node.cmds[0] : null);
    const catsUnlisted = (/** @type {any} */ n, /** @type {Spot} */ u, /** @type {number} */ depth) => nameOf(n) === 'cat' && n.words.slice(1).some((/** @type {any} */ w) => unlisted(w, u, depth));
    const lister = (/** @type {any} */ n) => listsNames(nameOf(n), n.words.slice(1).map((/** @type {any} */ w) => w.value));
    // もとからあったファイルを、中身を変えずに出すものか。cat f や tr a a < f、gzip -dc f.gz
    /** @param {any} n @param {Spot} u @param {number} depth */
    const asIs = (n, u, depth) => {
      const name = nameOf(n), words = n.words.slice(1), values = words.map((/** @type {any} */ w) => w.value);
      const got = inputs(name, words), args = got ? got.args.map((/** @type {any} */ w) => w.value) : values, pack = packing(name, args);
      if ((got ? got.args : words).some((/** @type {any} */ w) => w.dynamic) || pack && !(pack.back && (pack.out || !got || !got.files.length))) return false;
      if (!pack && !(name === 'cat' && !args.length)) { const by = through(name, args); if (!by || !alike(by)) return false; }
      // cat x.gz | gzip -d のように、もとからあったファイルを、変えずに渡されたもの
      const given = !(got && got.files.length) && flow && flow.given(n), only = given && given.length === 1 && given[0].kind === 'pipe' ? [...given[0].pipe.writers].filter((w) => !quiet(w)) : [];
      if (only.length === 1 && !tooDeep(depth)) return only[0].type === 'simple' && asIs(only[0], where.get(only[0]) || u, depth + 1);
      const from = got && got.files.length ? got.files : n.redirs.filter((/** @type {any} */ r) => r.op === '<' && !r.fd && r.target).map((/** @type {any} */ r) => r.target);
      return from.length > 0 && from.every((/** @type {any} */ w) => !/^-$|^\/dev\//.test(w.value) && !(flow && flow.opened(w)) && !fileAt(w, u, depth) && !originOf(w, u));
    };
    // そのコマンドが出力する文字の候補。分からない所は、UNREAD にしておく
    /** @param {any} n @param {Spot} u @param {number} depth @returns {string[]} */
    const outputs = (n, u, depth, top = true, through = false) => {
      if (tooDeep(depth) || !n) return [UNREAD];
      // 中のコマンドが、ほかの所に書いているもの
      if (!top && !through && (n.redirs || []).some(outward)) return [''];
      const body = (/** @type {any} */ list) => inTurn(list.items.map((/** @type {any} */ i) => i.node.cmds[i.node.cmds.length - 1]), (x) => outputs(x, where.get(x) || u, depth + 1, false)) || [UNREAD];
      if (n.type === 'simple') {
        if (!n.words.length || /^(?::|true|false|exec|cd|export|set|local|unset|shift|sleep|mkdir|chmod|chown|rm|touch)$/.test(nameOf(n))) return [''];
        // crontab -l は、もとからある自分の予定を出す
        if (nameOf(n) === 'crontab' && n.words.some((/** @type {any} */ w) => w.value === '-l')) return [OLD];
        return saidBy(n, where.get(n) || u, depth, true) || [flow && (/^(?:curl|wget)$/.test(nameOf(n)) || isNet(flow.given(n))) ? WEB : asIs(n, where.get(n) || u, depth) ? OLD : lister(n) ? NAMES : UNREAD];
      }
      if (/^(?:group|subshell|for|cfor|loop)$/.test(n.type) && n.body) return body(n.body);
      if (n.type === 'if') return few([...n.clauses.flatMap((/** @type {any} */ c) => body(c.body)), ...(n.otherwise ? body(n.otherwise) : [''])], MOST);
      return [UNREAD];
    };
    /** @type {Map<any, { id: string, seq: number }>} 番号を付けて開いた、書き込むファイル。exec > f や 3> f。あとで、その番号に書いたものを足す */
    const doors = new Map();
    // 読んだ中身を、by で変えたもの。読めなければ UNREAD
    /** @param {any} w @param {Spot} at @param {any} act @returns {(u: Spot, depth: number) => string[]} */
    const copied = (w, at, act, node = null) => (u, depth) => {
      // cp /dev/stdin f や cp <(…) f は、受け取った文字を入れる
      const door = !flow ? null : /^(?:\/dev\/(?:stdin|fd\/0)|\/proc\/self\/fd\/0)$/.test(w.value) && node ? flow.given(node) : flow.opened(w);
      if (door) return drawn(door, at, depth, act.by);
      const v = fileAt(w, at, depth, null, true);
      const bys = act.make ? makings(act, at, depth) : [act.by];
      // もとからあったファイルでも、uniq f g のように変えて作ったものは、どうなったか分からない
      return !v || !v.list.length ? [originOf(w, at) || (/^\/dev\/(?!null)/.test(w.value) || act.by && !act.self && !(act.to && act.to.value === w.value) && !alike(act.by) ? UNREAD : OLD)] : [...new Set([...v.list.flatMap((t) => bys.map((by) => (t.includes(GONE) ? UNREAD : !by && by !== null ? t : t.includes(UNREAD) ? by && alike(by) ? t : unsee(t) : by ? by(t) ?? UNREAD : UNREAD))), ...(v.lost && !v.list.some((t) => t.includes(UNREAD)) ? [OLD] : [])])];
    };
    // 受け取った文字を、by で変えたもの。ダウンロードしたものなら、その印
    /** @param {any[]} ends @param {Spot} u @param {number} depth @param {any} [by] @returns {string[]} */
    const drawn = (ends, u, depth, by = null) => {
      const got = drained(ends, u, depth);
      return got ? got.map((t) => (by ? by(t) ?? UNREAD : t)) : [isNet(ends) ? WEB : UNREAD];
    };
    // もうあれば、変えないもの。cp -n など。なければ、from の中身になる
    /** @param {any} w @param {Spot} at @param {(u: Spot, depth: number) => string[]} from @returns {(u: Spot, depth: number) => string[]} */
    const unless = (w, at, from) => (u, depth) => {
      const v = fileAt(w, at, depth, null, true);
      return !v || !v.list.length ? [...from(u, depth), UNREAD] : [...new Set(v.list.flatMap((t) => (t === GONE ? from(u, depth) : [t])))];
    };
    // その時までに、書いたことのあるファイルの名前（file: を付けたもの）
    // firm は、cp f d の d がディレクトリだったときだけの d/f のような、あるか分からないものを除く
    const present = (/** @type {Spot} */ at, firm = false) => filedKeys().keys.filter((k) => /** @type {Put[]} */ (puts.get(k)).some((p) => !(firm && p.ghost) && after(p, at) < 0));
    const inDir = (/** @type {string} */ dir, /** @type {string} */ k) => { const top = dir.replace(/(?<=.)\/$/, ''), t = k.slice(5); return top === '.' ? !/^(?:[\/~]|\.\.)/.test(t) : t.startsWith(top === '/' ? top : `${top}/`); };
    // 名前の決まった言葉
    const wordAt = (/** @type {string} */ key) => ({ value: key.slice(5), text: key.slice(5), key, dynamic: false, glob: false, quoted: true, start: 0, end: 0, parts: [{ type: 'text', value: key.slice(5), start: 0, end: 0 }] });
    // その言葉が指す名前。変数や、今いる場所も入れて決める
    /** @param {any} w @param {Spot} at @returns {string[]} */
    const pathsOf = (w, at) => (w.dynamic ? settled(w, w.value, at, 1) || [w.value] : [w.value]).flatMap(filesOf(w, at));
    const isDir = (/** @type {string} */ k, /** @type {Spot} */ at) => dirs.has(k.slice(5)) || present(at, true).some((x) => inDir(k.slice(5), x));
    // * を書いた名前に合うもの
    /** @param {any} w @param {Spot} at @returns {string[]} */
    const globbed = (w, at) => {
      const all = present(at);
      return [...new Set(pathsOf(w, at).flatMap((k) => { const re = root.NearFiles.matcher(k); return re ? all.filter((x) => re.test(x) && (/\/\.[^\/]*$|^file:\.[^\/]*$/.test(k) || !/(?:^file:|\/)\.[^\/]*$/.test(x))) : []; }))].sort();
    };
    // ディレクトリの名前に、その中の名前をつないだ言葉
    /** @param {any} base @param {string} t */
    const joinedTo = (base, t) => (!base || /^[\/~]/.test(t) ? { ...wordAt(`file:${t}`), key: undefined } : { ...base, key: undefined, value: `${base.value.replace(/\/$/, '')}/${t}`, text: `${base.text.replace(/["']$/, '')}/${t}${/["']$/.test(base.text) ? base.text.slice(-1) : ''}`, parts: [...base.parts, { type: 'text', value: `/${t}`, start: base.end, end: base.end }] });
    // tar や zip に入れるものと、その中身
    /** @param {any} box @param {Spot} at @param {number} depth @param {string[]} [had] もう入っているもの @returns {string[]} */
    const packed = (box, at, depth, had = []) => {
      /** @type {[string, string | null][][]} */
      let all = had.length ? had.map((t) => unbundle(t, box.kind) || [[UNREAD, null]]) : [[]];
      const now = present(at), odd = box.odd || box.names.some((/** @type {any} */ w) => w.dynamic);
      for (const w of box.names) for (const k of isWide(w) ? globbed(joinedTo(box.base, w.value), at) : pathsOf(joinedTo(box.base, w.value), at)) {
        const top = isWide(w) ? k.slice(5) : w.value.replace(/(?<=.)\/$/, '');
        for (const x of now.filter((x) => x === k || inDir(k.slice(5), x))) {
          const own = `${top}${x === k ? '' : `/${x.slice(k.length).replace(/^\//, '')}`}`.replace(/^(?:\.?\/)+/, '');
          const v = fileAt(wordAt(x), at, depth + 1, null, true);
          if (v && v.list.length && v.list.every((t) => t === GONE)) continue;
          const name = box.flat ? own.replace(/^.*\//, '') : own;
          const each = !v || v.lost || !v.list.length || v.list.length * all.length > MOST ? [null] : v.list.map((t) => (t.includes(UNREAD) || t === GONE ? null : t));
          all = all.flatMap((l) => each.map((t) => /** @type {[string, string | null][]} */ ([...l.filter((e) => e[0] !== name), [name, t]])));
        }
      }
      return odd ? [UNREAD] : all.map((l) => bundle(l, box.kind, box.zip));
    };
    // tar や zip の中身の候補。中身の分からないものは null
    /** @param {any} box @param {any} node @param {Spot} at @param {number} depth @returns {([string, string | null][] | null)[]} */
    const unpacked = (box, node, at, depth) => {
      const v = box.file ? fileAt(box.file, at, depth, null, true) : flow ? { list: drawn(flow.given(node), at, depth), lost: false } : null;
      return !v ? [null] : v.list.map((t) => unbundle(t, box.kind));
    };
    // 取り出すと決めた名前か
    const wanted = (/** @type {any} */ box, /** @type {string} */ name) => !box.names.length || box.names.some((/** @type {any} */ w) => { const t = w.value.replace(/^(?:\.\/)+|\/$/g, ''); const re = /[*?[]/.test(t) ? root.NearFiles.matcher(t, true) : null; return t === name || name.startsWith(`${t}/`) || Boolean(re && re.test(name)); });
    // ファイルにせずに、出力するもの。tar -xO や unzip -p、tar -c だけのもの。分からなければ null
    /** @param {any} n @param {any} box @param {Spot} at @param {number} depth @returns {string[] | null} */
    const spoken = (n, box, at, depth) => {
      if (box.mode === 'c' && !box.file) { const got = packed(box, at, depth); return got.includes(UNREAD) ? null : got; }
      if (box.mode !== 'x' || !box.say || box.odd) return null;
      const all = unpacked(box, n, at, depth).map((l) => (l ? l.filter(([name]) => wanted(box, name)) : null));
      return all.some((l) => !l || !l.length || l.some(([, t]) => t === null)) ? null : /** @type {[string, string][][]} */ (all).map((l) => l.map(([, t]) => t).join(''));
    };
    // sed -i "s/a/$x/" f の、変数の値ごとの書き換え方。分からなければ null
    const makings = (/** @type {any} */ act, /** @type {Spot} */ at, /** @type {number} */ depth) => {
      let all = /** @type {string[][]} */ ([[]]);
      for (const w of act.args) {
        const list = w.dynamic ? settled(w, w.value, at, depth + 1) : [w.value];
        if (!list || !list.length || list.some((/** @type {string} */ t) => /[`\u0005]|\$[\w{(]/.test(t))) return [null];
        all = all.flatMap((l) => list.map((/** @type {string} */ t) => [...l, t]));
        if (all.length > MOST) return [null];
      }
      return all.map((l) => act.make(l));
    };
    // 手前で書いていないファイルを変えたもの。あとで読む . f の中で、書いていることもある
    /** @type {{ a: any, n: any, path: Frame[], at: Spot }[]} */
    let undone = [];
    const alter = (/** @type {any} */ a, /** @type {any} */ n, /** @type {Frame[]} */ path, /** @type {Spot} */ at) => {
      const { maybe } = a;
      if (a.kind === 'lose') write(a.at, n, path, { mode: a.more ? 'append' : 'set', from: () => [a.web ? WEB : a.old ? OLD : UNREAD] });
      else if (a.kind === 'edit') write(a.at, n, path, { from: copied(a.at, at, a) }, true);
      else if (a.kind === 'drop') write(a.at, n, path, { maybe, from: () => [GONE] }, true);
      else write(a.at, n, path, { maybe: true, from: () => [a.old ? OLD : UNREAD] });
    };
    const recheck = () => {
      const now = seq, all = undone;
      undone = all.filter((x) => !filed.has(leaf(x.a.at)));
      for (const x of all) if (!undone.includes(x)) { seq = x.at.seq - 0.5; alter(x.a, x.n, x.path, x.at); }
      seq = now;
      return undone.length < all.length;
    };
    // 1 つの行に書いた、中で動くコマンド。sudo や timeout、find -exec、xargs の中のもの
    /** @type {Map<any, any[]>} */
    const tops = new Map();
    /** @type {Map<any, any>} */
    const foundAt = new Map();
    const holds1 = (/** @type {any} */ c) => c.info.nested.some((/** @type {any} */ x) => x.type === 'command');
    const topOf = (/** @type {any} */ c) => { while (c.parent && c.parent.info.nested.some((/** @type {any} */ x) => x.type === 'command' && x.node === c.node)) c = c.parent; return c; };
    const register = (/** @type {any[]} */ list) => {
      for (const c of list) {
        foundAt.set(c.node, c);
        if (c.info.alias || c.info.func || holds1(c) && c.info.name !== 'find') continue;
        const top = topOf(c);
        let away = false;
        for (let x = c; x !== top; x = x.parent) away = away || /^(?:ssh|docker|podman|kubectl|chroot|vagrant|lxc|nerdctl)$/.test(x.parent.info.name || '') && !(x.parent.info.name === 'chroot' && (x.parent.info.operands[0] || { word: {} }).word.value === '/'); // chroot / は、今と同じ場所
        if (!away) tops.set(top.node, [...tops.get(top.node) || [], c]);
      }
    };
    register(commands);
    // あとで、書いてあるファイルの名前がそろってから調べるもの。ディレクトリや * や、find や xargs が渡すもの
    /** @type {{ go: (at: Spot) => void, path: Frame[], at: Spot, done: Set<string> }[]} */
    const late = [];
    // そのコマンドの名前と、渡した言葉
    /** @param {any} c */
    const spelled = (c) => {
      const at = c.info.nameWord ? Math.max(0, c.node.words.indexOf(c.info.nameWord)) : 0;
      let words = widen(c.node.words.slice(at));
      if (words.length > 1 && /^(?:.*\/)?(?:busybox|toybox)$/.test(words[0].value)) words = words.slice(1);
      return { name: words.length ? words[0].value.replace(/^\\|^.*\//g, '') : '', words: words.slice(1) };
    };
    // 中身を見たあとのファイル。中身は変わらないが、分からない所は、もう知らせなくてよい
    /** @param {any} w @param {Spot} at @returns {(u: Spot, depth: number) => string[]} */
    const seenAs = (w, at) => (u, depth) => {
      const v = fileAt(w, at, depth, null, true);
      if (!v || !v.list.length) { const how = originOf(w, at); return [how ? seeing(how) : OLD]; }
      return [...new Set([...v.list.map((t) => (/^\s*["']?\$(?:\w+|\{[^}]*\}|\([\s\S]*\))["']?\s*$/.test(show(t)) ? SEEN : seeing(t))), ...(v.lost && !v.list.some((t) => t.includes(UNREAD)) ? [SEEN] : [])])];
    };
    // そのコマンドの出すものが、画面に全部出るか。後ろは、less などの、そのまま見せるものだけ
    /** @param {any} n @param {Frame[]} path */
    const onScreen = (n, path) => {
      if (path.some((f) => (f.node.redirs || []).some(outward)) || asts.some((/** @type {any} */ a) => root.CommandList.caughtIn(a, true).has(n))) return false;
      const c = foundAt.get(n), group = c && c.group.length ? c.group : [c], k = group.findIndex((/** @type {any} */ g) => g.node === n);
      return !(n.redirs || []).some((/** @type {any} */ r) => outward(r) && !/^\/dev\/(?:tty|stdout|stderr)$/.test(r.target.value)) && group.slice(k + 1).every((/** @type {any} */ g) => /^(?:less|more|most|cat|bat|batcat|nl|tee)$/.test(g.info.name || '') && !(g.node.redirs || []).some(outward));
    };
    // 離れた所から取ってきたディレクトリ。その中の、まだ書いていないファイルは、中身を見ていない
    const cameFrom = (/** @type {any} */ w, /** @type {Spot} */ at, /** @type {string} */ how) => {
      fetching = true;
      for (const k of pathsOf(w, at)) { const d = k.slice(5).replace(/(?<=.)\/$/, '') || '.'; broughtFrom.set(d, [...broughtFrom.get(d) || [], { at, how }]); }
    };
    // そのファイルが、取ってきたディレクトリの中のものか。WEB か UNREAD か空
    // inner なら、w はディレクトリで、その中のもの
    /** @param {any} w @param {Spot} u @param {boolean} [inner] @returns {string} */
    const originOf = (w, u, inner = false) => {
      if (!fetching) return '';
      const one = /^["']?(?:\.\/)?\$\{?(\w+)\}?["']?$/.exec(w.text), among = one && lists.get(one[1]) || [];
      const shape = shaped && !w.dynamic && !/^[~\/]/.test(w.value) ? lookAt('shape:', u, 0).list.find(Boolean) : '';
      const like = (/** @type {string} */ d) => { if (broughtFrom.has(d) || !/[*?[]/.test(d)) return broughtFrom.get(d) || []; const re = root.NearFiles.matcher(d, true); return re ? [...broughtFrom].flatMap(([k, l]) => (re.test(k) ? l : [])) : []; };
      for (const k of [...shape ? [`file:${root.ShellText.level(`${shape}/${w.value}`)}`] : [], ...[w, ...among].flatMap((x) => pathsOf(x, u))]) {
        const t = (inner ? `${k.replace(/\/$/, '')}/x` : k).slice(5).replace(/^\.\//, '');
        const tops = t.split('/').slice(0, -1).map((_, i, l) => l.slice(0, i + 1).join('/') || '/');
        if (!/^[\/~$]/.test(t)) tops.unshift('.');
        const named = likely.find((x) => x.name.test(t) && after(x.at, u) < 0);
        if (named) return WEB;
        for (const d of tops) { const last = like(d).filter((x) => after(x.at, u) < 0).pop(); if (last) return last.how; }
      }
      return '';
    };
    /** @param {any} a @param {any} n @param {Frame[]} path @param {Spot} at @param {any} node 受け取るコマンド */
    const perform = (a, n, path, at, node) => {
      const wait = (/** @type {(at: Spot, done: Set<string>) => void} */ go) => { const done = new Set(); late.push({ go: (x) => go(x, done), path, at, done }); };
      if (a.kind === 'look') {
        if (!a.sure && !onScreen(n, path)) return;
        const mark = (/** @type {any} */ w, /** @type {Spot} */ x) => { if (murky.has(leaf(w)) || fetching && !filed.has(leaf(w)) || links && murky.size) write(w, n, path, { maybe: a.maybe, from: seenAs(w, x) }); };
        // 正しい値や署名が、ここで作ったものなら、確かめたことにならない
        const homemade = (/** @type {any} */ w, /** @type {Spot} */ x) => { const v = fileAt(w, x, 0, null, true); return Boolean(v) && /** @type {any} */ (v).list.some((/** @type {string} */ t) => dim(t) || t.includes(SEEN)); };
        if (a.list !== undefined) wait((x, done) => {
          if (done.has('')) return;
          done.add('');
          // sha256sum -c の、正しい値を書いたもの。中身が分かれば、そこに書いてあるファイルだけ。分からなければ、f.sha256 の f だけを、確かめたことにする
          const got = a.list ? fileAt(a.list, x, 0, null, true) : { list: flow ? drained(flow.given(node), x, 0) || [] : [] };
          const texts = got ? got.list : [];
          for (const l of texts.length && !texts.some((/** @type {string} */ t) => t.includes(UNREAD)) ? texts.flatMap((/** @type {string} */ t) => t.split('\n')) : []) {
            const m = /^(?:\w+ \((.+)\) = (\S+)|(\S+)\s+\*?(\S.*?))\s*$/.exec(l);
            const said = m && (m[1] || m[4]);
            if (m && said && !/[`\u0005]|\$\(/.test(show(m[2] || m[3]))) mark(/\$/.test(said) && murky.get(leaf({ value: said })) || { ...wordAt(`file:${said}`), key: undefined }, x);
          }
          // SHA256SUMS のように、正しい値を並べたものだと名前で分かるか、正しい値も一緒に取ってきたときは、取ってきたファイルを、どれも確かめたことにする
          const given = a.list && SUMS.test(leaf(a.list)), brought = texts.some((/** @type {string} */ t) => t.includes(WEB) || t.includes(SEEN_WEB));
          if (a.list && !homemade(a.list, x)) for (const [name, w] of [...murky]) if (leaf(a.list) !== name && (given || brought && ((fileAt(w, x, 0, null, true) || {}).list || []).some((/** @type {any} */ t) => String(t).includes(WEB)) || leaf(a.list).startsWith(`${name}.`))) mark(w, x);
        });
        else if (a.by) wait((x, done) => { if (done.has('')) return; done.add(''); if (!homemade(a.by, x)) mark(a.at, x); });
        else mark(a.at, at);
        return;
      }
      for (const w of [a.to, a.into, a.kind === 'copy' || a.kind === 'link' ? null : a.at, ...a.names || []]) if (w && a.kind !== 'drop' && a.kind !== 'dir' && a.kind !== 'text') murky.set(leaf(w), w);
      const { maybe } = a;
      // 入れる先。ディレクトリだと分かっていれば、その中
      const goals = () => (!a.into ? [{ to: a.to, maybe }] : dirLike(a.to) ? [{ to: a.into, maybe }] : writtenAt.has(evenOf(a.to)) ? [{ to: a.to, maybe }] : [{ to: a.to, maybe }, { to: a.into, maybe: true, ghost: true }]);
      if (a.kind === 'feed') write(a.to, n, path, { mode: a.more ? 'append' : 'set', from: (u, depth) => (flow ? drawn(flow.given(node), u, depth, a.by) : [UNREAD]) });
      else if (a.kind === 'text') write(a.to, n, path, { mode: a.more ? 'append' : 'set', from: () => [a.text] });
      else if (a.kind === 'copy') {
        const from = copied(a.from, at, a, node);
        if (!a.deep || !dirLike(a.from)) for (const g of goals()) if (a.keep && !g.maybe && filed.has(leaf(g.to))) write(g.to, n, path, { from: unless(g.to, at, from) }, a.self); else write(g.to, n, path, { maybe: g.maybe || a.keep, ghost: g.ghost, from }, a.self);
        // ディレクトリなら、中のものを 1 つずつ写す
        if (a.deep) wait((x, done) => {
          if (fetching && !done.has('from')) { done.add('from'); const how = originOf(a.from, x, true); if (how) cameFrom(a.top || a.to, x, how); }
          for (const k of pathsOf(a.from, x)) for (const f of present(x)) if (inDir(k.slice(5), f)) for (const t of pathsOf(a.top || a.to, x)) {
            const rest = f.slice(5).replace(k === 'file:.' ? /^/ : `${k.slice(5).replace(/\/$/, '')}/`, '');
            const sync = a.more, slash = /\/\.?$/.test(a.from.value);
            const whole = sync ? slash : /\/\.$/.test(a.from.value) || a.inner === 'as';
            const own1 = `/${k.slice(5).replace(/^.*\//, '')}`;
            // e がディレクトリなら e/d の中に、なければ e の中に入る。e/ と書いてあって、あるか分からなければ、どちらも候補にする
            const spots = whole ? [''] : sync || a.inner || isDir(t, x) || dirLike(a.top || a.to) ? [own1] : /\/$/.test((a.top || a.to).value) ? ['', own1] : [''];
            for (const inner of spots) {
            const name = `${t.replace(/\/$/, '')}${inner}/${rest}`;
            if (done.has(name + f)) continue;
            done.add(name + f);
            const own = copied(wordAt(f), x, {}), to = wordAt(`file:${evenly(name.slice(5))}`);
            if (a.keep) write(to, n, path, { from: unless(to, x, own) }); else { const ghost = !present(x, true).includes(f) || spots.length > 1 && inner !== ''; write(to, n, path, { maybe: maybe || ghost, ghost, from: own }); }
            }
          }
        });
        // 今いる場所が変わるときなどは、あとで、ディレクトリだと分かることがある
        else if (a.into && !dirLike(a.to) && !writtenAt.has(evenOf(a.to))) wait((x, done) => { if (!done.size && pathsOf(a.to, x).every((k) => isDir(k, x))) { done.add(''); write(a.into, n, path, { maybe, from }, a.self); } });
      } else if (a.kind === 'link') for (const g of goals()) linkTo({ ...a, to: g.to, maybe: g.maybe, ghost: g.ghost }, n, path, at);
      else if (a.kind === 'far') {
        if (a.like) { fetching = true; likely.push({ name: a.like, at }); return; }
        const how = a.web ? WEB : UNREAD;
        // git clone の入れる先は、書かなければ、URL の最後の名前になる
        if (!a.at) {
          const tops = (/** @type {string[]} */ list) => list.flatMap((t) => { const m = /([^\/:$`\u0005]+?)(?:\.git)?\/?$/.exec(t); return m ? [{ ...wordAt(`file:${m[1]}`), key: undefined }] : []; });
          if (a.from.dynamic) { fetching = true; wait((x, done) => { if (!done.size) for (const top of tops(settled(a.from, a.from.value, x, 1) || [])) { done.add(''); cameFrom(top, x, how); } }); }
          else for (const top of tops([a.from.value])) perform({ ...a, at: top }, n, path, at, node);
          return;
        }
        for (const g of a.into ? goals() : [{ to: a.at, maybe, ghost: false }]) {
          write(g.to, n, path, { maybe: g.maybe, ghost: g.ghost, from: () => [how] });
          if (a.deep) { fetching = true; wait((x, done) => { if (!done.size) { done.add(''); cameFrom(g.to, x, how); } }); }
        }
      }
      else if (a.kind === 'empty') write(a.at, n, path, { from: () => [''] });
      else if (a.kind === 'dir') { if (moves || a.at.dynamic) wait((x) => { for (const k of pathsOf(a.at, x)) dirs.add(k.slice(5)); }); else dirs.add(evenOf(a.at)); }
      else if (a.kind === 'pack') write(a.to, n, path, { from: (u, depth) => { const v = a.more ? fileAt(a.to, at, depth, null, true) : null; return packed(a.box, at, depth, v ? v.list.filter((t) => t !== GONE && t) : []); } });
      else if (a.kind === 'unpack') { fetching = true; wait((x, done) => {
        const { box } = a, all = unpacked(box, node, x, 0);
        // ダウンロードしたものなど、中身の分からないものから取り出したファイル
        if ((!all.length || all.includes(null)) && !done.has('from')) {
          done.add('from');
          const v = box.file ? fileAt(box.file, x, 0, null, true) : flow ? { list: drained(flow.given(node), x, 0) || (isNet(flow.given(node)) ? [WEB] : []) } : null;
          const how = !v || !v.list.length ? box.file ? originOf(box.file, x) : '' : v.list.some((t) => t.includes(WEB)) ? WEB : v.list.some(dim) ? UNREAD : '';
          if (how) cameFrom(box.base || wordAt('file:.'), x, how);
        }
        const names = new Set(all.flatMap((l) => (l ? l.map(([name]) => name) : [])));
        // 何が入っているか分からなくても、書いた名前のものは、入れ替わる
        if (all.includes(null) && !box.odd) for (const w of box.names) if (!w.dynamic && !/[*?[]/.test(w.value)) names.add(w.value);
        for (const name of names) if (wanted(box, name) && !name.includes(UNREAD) && !done.has(name)) {
          done.add(name);
          const rest = box.flat ? name.replace(/^.*\//, '') : name.split('/').slice(box.cut).join('/');
          if (!rest) continue;
          const to = joinedTo(box.base, rest);
          if (all.includes(null) && !filed.has(leaf(to))) continue;
          /** @type {(u: Spot, depth: number) => string[]} */
          const from = (u, depth) => unpacked(box, node, x, depth).flatMap((l) => {
            const own = l && l.find((e) => e[0] === name);
            const had = l && !own ? fileAt(to, x, depth, null, true) : null;
            return own && own[1] !== null ? [own[1]] : had && had.list.length ? had.list : [l && !own ? GONE : l ? UNREAD : OLD];
          });
          write(to, n, path, { from: box.keep ? unless(to, x, from) : from }, true);
        }
      }); }
      else if (a.kind === 'parts') a.names.forEach((/** @type {any} */ to, /** @type {number} */ k) => pieces.add(write(to, n, path, { from: (u, depth) => {
        const all = a.from ? copied(a.from, at, {}, node)(u, depth) : flow ? drawn(flow.given(node), at, depth) : [UNREAD];
        return all.flatMap((t) => { const l = t.includes(UNREAD) ? null : a.cut(t); if (!l) return [UNREAD]; const had = l[k] === undefined ? fileAt(to, at, depth, null, true) : null; return l[k] !== undefined ? [l[k]] : had && had.list.length ? had.list : [GONE]; });
      } })));
      else if (a.kind === 'all') wait((x, done) => {
        const tops1 = (a.names || []).flatMap((/** @type {any} */ w) => pathsOf(w, x)), here = pathsOf(wordAt('file:.'), x);
        for (const k of present(x)) if (!done.has(k) && (tops1.length ? tops1 : here).some((/** @type {string} */ t) => t === k || inDir(t.slice(5), k))) { done.add(k); write(wordAt(k), n, path, { maybe: true, from: () => [a.gone ? GONE : a.old ? OLD : UNREAD] }); }
      });
      else {
        if (a.web || a.made) alter(a, n, path, at); else if (!maybeFiled(a.at)) { if (!a.at.dynamic) undone.push({ a, n, path, at }); } else alter(a, n, path, at);
        // rm -r d は、d の中のものも消す
        if (a.deep) wait((x, done) => { for (const k of pathsOf(a.at, x)) for (const f of present(x)) if (inDir(k.slice(5), f) && !done.has(f)) { done.add(f); alter({ ...a, at: wordAt(f) }, n, path, x); } });
      }
    };
    /** @param {any} a @param {any} n @param {Frame[]} path @param {Spot} at */
    const linkTo = (a, n, path, at) => {
      relink(a.to, n, path, (u, depth) => {
        // 相対の場所は、リンクのあるディレクトリから見たもの
        const names = (/** @type {any} */ w) => { const got = w.dynamic ? settled(w, w.value, at, depth + 1) : null; return got && got.length && !got.some((/** @type {string} */ t) => t.includes('\u0005')) ? got : [w.value]; };
        const list = a.here ? names(a.from).flatMap(filesOf(a.from, at, true)).map((t) => t.slice(5)) : names(a.from).flatMap((t) => (/^\$[\w{]/.test(t) ? [t.replace(/[{}]/g, '').replace('$', AS_NAME)] : /^[\/~]/.test(t) ? [t] : names(a.to).flatMap(filesOf(a.to, at, true)).map((x) => evenly(x.slice(5).replace(/[^\/]*$/, '') + t))));
        return list.some((t) => /[`\u0005]|\$\(/.test(t)) ? ['?'] : list;
        }, Boolean(a.maybe || !a.force && (a.to.dynamic || moves ? filed.has(leaf(a.to)) : writtenAt.has(evenOf(a.to)))));
      filed.add(leaf(a.to));
      if (!a.ghost && !a.to.dynamic) writtenAt.add(evenOf(a.to));
    };
    // 辞書にないコマンドは、後ろに書いたコマンドを動かすのかもしれない。fakeroot cp f g のようなもの
    const maybeRuns = (/** @type {string} */ name, /** @type {any[]} */ words) => { const k = root.CommandDict.innerAt(name, words); return k < 0 ? [] : acts(words[k].value.replace(/^.*\//, ''), words.slice(k + 1)); };
    // 中で動くコマンドが、ファイルをどう変えるか
    /** @param {any} c @param {any} n @param {Frame[]} path @param {Spot} at */
    const performs = (c, n, path, at) => {
      const { name, words } = spelled(c);
      let outer = c;
      while (outer.parent && holds1(outer.parent) && outer.parent.node !== n && !/^(?:find|xargs|parallel)$/.test(outer.parent.info.name || '')) outer = outer.parent;
      const from = outer.parent && holds1(outer.parent) && /^(?:find|xargs|parallel)$/.test(outer.parent.info.name || '') ? outer.parent : c.info.name === 'find' ? c : null;
      const wide = (/** @type {any} */ w) => isWide(w);
      if (!from && !words.some(wide)) {
        let all = acts(name, words);
        // 辞書で、書き込む先だと分かっているオプション。openssl enc -out f など
        if (!BUILDS.test(name)) for (const { opt, add: more } of root.CommandDict.writesOf(c.info)) if (opt.valueWord) {
          const w = optWord(opt);
          if (!all.some((a) => a.kind !== 'touch' && [a.at, a.to, a.box && a.box.file].some((x) => x && x.value === w.value))) all = [...all.filter((a) => a.kind !== 'touch' || a.at.value !== w.value), { kind: 'lose', at: w, made: true, more }];
        }
        // xxd -r a b のように、書き込む先を、引数の決まった所に書くもの
        const spot1 = SPOTS[name], operands = c.info.operands.map((/** @type {any} */ o) => o.word);
        if (spot1 && operands.length >= spot1.least) { const to = operands[spot1.at < 0 ? operands.length + spot1.at : spot1.at]; all = [...all.filter((a) => a.kind !== 'touch' || a.at.value !== to.value), { kind: 'lose', at: to, made: true }]; }
        // 辞書にないコマンドの、--outfile=g や -O g の g は、そこに書き込むのかもしれない
        if (!c.info.spec && !BUILDS.test(toolOf(name, words)) && !signed(name, words) && !c.node.words[0].dynamic) {
          const given = words.flatMap((/** @type {any} */ w, /** @type {number} */ k) => (/^--?[\w-]+=./.test(w.value) ? OUTWARD(w.value.split('=')[0]) ? [cut(w, w.value.indexOf('=') + 1)] : [] : k && !/^-/.test(w.value) && OUTWARD(words[k - 1].value) ? [w] : []));
          const net = words.some((/** @type {any} */ w) => /^\w[\w+.-]*:\/\//.test(w.value));
          // --output-dir=d のように、ディレクトリかもしれない。. や / は、前からあったものまで含むので、数えない
          for (const w of given) if (!/^(?:\.{0,2}|~)\/?$/.test(w.value)) perform({ kind: 'far', at: w, web: net, deep: true, maybe: true }, n, path, at, c.node);
          all = all.filter((a) => a.kind !== 'touch' || !given.some((/** @type {any} */ w) => w.value === a.at.value));
        }
        // aria2c や hg clone のように、URL だけを渡したもの。URL の最後の名前で取ってくるのかもしれない
        if (!/^(?:curl|wget)$/.test(name) && (!c.info.spec || FETCH.test([name, ...words.map((/** @type {any} */ w) => w.value)].join(' '))) && !all.some((a) => a.kind !== 'touch')) for (const w of words) if (/^\w[\w+.-]*:\/\/[^\/]+\/[^?#]*[^\/?#]/.test(w.value)) perform({ kind: 'far', at: putAt(name, words, w), from: w, web: true, deep: true, maybe: true }, n, path, at, c.node);
        // どうするのか分からないコマンドに、書いたファイルと並べて渡したもの。書き込む先かもしれない
        const beside = all.length > 1 && all.every((a) => a.kind === 'touch') && all.some((a) => maybeFiled(a.at));
        for (const a of all) perform(beside ? { ...a, made: true } : a, n, path, at, c.node);
        for (const a of maybeRuns(name, words)) perform({ ...a, maybe: true }, n, path, at, c.node);
        // エディターで直したものは、直した人が見ている。uniq f g のように、ほかのファイルに書くものは、画面に出ない
        if (all.every((a) => a.kind === 'touch')) for (const a of looks(name, words)) perform(a, n, path, at, c.node);
        return;
      }
      // find -delete や find -exec rm {} \;、xargs rm のように、渡す名前が、あとで決まるもの
      const done = new Set();
      // 形に合う名前が分からなくても、取ってきたもののどれかだと分かるなら、形のまま渡す
      const shapes = (/** @type {any} */ w, /** @type {Spot} */ x) => { const got = globbed(w, x).map(wordAt); return got.length || !originOf(w, x) ? got : [w]; };
      late.push({ path, at, done, go: (x) => {
        const names = present(x).map((k) => k.slice(5));
        const runs = !from ? { sets: [[]], mark: '', sure: true } : nears.runs(c === from ? null : c, from, names);
        for (const set of runs.sets) {
          let list = c === from ? set.map((/** @type {string} */ t) => wordAt(`file:${t}`)) : words.flatMap((/** @type {any} */ w) => (wide(w) ? shapes(w, x) : runs.mark && !w.dynamic && w.value.includes(runs.mark) ? set.map((/** @type {string} */ t) => ({ ...wordAt(`file:${w.value.split(runs.mark).join(t)}`), ...(from.info.name === 'find' ? {} : { key: undefined }) })) : [w]));
          if (from && c !== from && !runs.mark) list = [...list, ...set.map((/** @type {string} */ t) => ({ ...wordAt(`file:${t}`), ...(runs.found ? {} : { key: undefined }) }))];
          const key = JSON.stringify(list.map((/** @type {any} */ w) => w.value));
          if (done.has(key)) continue;
          done.add(key);
          for (const a of c === from ? list.map((/** @type {any} */ w) => ({ kind: 'drop', at: w })) : acts(name, list)) perform(runs.sure && (runs.sets.length === 1 || a.kind !== 'copy') ? a : { ...a, maybe: true }, n, path, x, c.node);
        }
      } });
    };
    /** @type {Set<string>} */
    const pieces = new Set(); // split で分けたもの
    // あとで調べるものを、書いた順に調べる。返すのは、足したものがあるか
    const settleLate = () => {
      if (!stored && !fetching) return false;
      let more = false;
      const was = broughtFrom.size;
      for (let k = 0; k < late.length; k++) {
        const x = late[k], now = seq, had = written.length;
        seq = x.at.seq - 0.5;
        x.go(x.at);
        seq = Math.max(now, seq);
        if (written.length > had) { more = true; memo.forget(); resolve(); sort(); }
      }
      if (broughtFrom.size > was) memo.forget();
      return more;
    };
    /** @param {any} n @param {Frame[]} path */
    const writes = (n, path) => {
      const name = n.type === 'simple' && n.words.length ? nameOf(n) : '';
      const all = n.redirs || [], to = all.filter((/** @type {any} */ r) => outward(r));
      for (const r of all) {
        if (!r.target || r.broken || !/^&?>/.test(r.op) || /&$/.test(r.op) && !root.ShellParse.toBoth(r)) continue;
        // > a > b の a は、空になるだけ。zsh では、どちらにも書く
        const main = outward(r) && (n.zsh || r === to[to.length - 1]);
        // エラーのほうには、何が出るか分からない
        const loud = r.fd === 2 && !/^(?:echo|printf|print|:|true|exec)$/.test(name);
        if (!/^(?:printf|print|:|true)$/.test(name) && !(name === 'echo' && !n.words.some((/** @type {any} */ w) => w.dynamic))) murky.set(leaf(r.target), r.target);
        const id = write(r.target, n, path, { mode: />>/.test(r.op) ? 'append' : 'set', from: main ? (u, depth) => outputs(n, u, depth).map((t) => (!BARE.test(t) ? t + ending(n, t) : t)) : () => (loud ? ['', UNREAD] : ['']) });
        if (id && r.fd !== 2 && (name === 'exec' || !outward(r))) doors.set(r, { id, seq });
      }
      if (n.type !== 'simple' || !n.words.length) return;
      const at = { path, seq };
      for (const c of tops.get(n) || []) performs(c, n, path, at);
    };
    // exec > f のあとの echo や、echo … >&3 のように、番号を通して、ファイルに書いたもの。返すのは、足したものがあるか
    const spill = () => {
      if (!doors.size) return false;
      let more = false;
      for (const { node, ends } of flow.spilled()) for (const e of ends) {
        const door = doors.get(e.r), at = where.get(node);
        // 開いたのと同じコマンドが書くものは、開いたあと
        const here = at && { path: at.path, seq: e.at === node && door ? door.seq + 0.5 : at.seq };
        if (door && at && here) more = true;
        if (door && at && here) put(door.id, { seq: here.seq, own: here, mode: 'append', open: false, loose: false, maybe: ends.length > 1, from: (u, depth) => outputs(node, u, depth, false, true).map((t) => (!BARE.test(t) ? t + ending(node, t) : t)) }, opened(at.path));
      }
      if (more) { memo.forget(); sort(); }
      return more;
    };
    // その名前のファイルの、書いてある中身の候補。書いていなければ null。lost は、ほかの中身になることもあるか
    /** @param {any} w @param {Spot | null | undefined} u @param {number} depth @param {Spot | null} [by] 名前を書いた所。exec 3< f で開いたものなど @param {boolean} [gone] なくなったものを、空と分けるか @returns {{ list: string[], lost: boolean } | null} */
    function fileAt(w, u, depth, by = null, gone = false) {
      if (!stored || !w || !u || tooDeep(depth)) return null;
      const at = by || u;
      // "$(readlink -f f)" や "$(realpath f)" は、f と同じファイル
      const body = w.dynamic && w.parts && onlyCommand(w.parts), one = body && body.items && body.items.length === 1 && body.items[0].node.cmds.length === 1 ? body.items[0].node.cmds[0] : null;
      if (one && one.type === 'simple' && /^(?:readlink|realpath)$/.test(nameOf(one))) { const own = one.words.slice(1).filter((/** @type {any} */ x) => !/^-/.test(x.value)); return own.length === 1 && (nameOf(one) === 'realpath' || one.words.length > 2) ? fileAt(own[0], where.get(one) || u, depth + 1, null, gone) : null; }
      const wide = isWide(w);
      const names = wide ? globbed(w, at) : (w.dynamic ? settled(w, w.value, at, depth + 1) || [w.value] : [w.value]).flatMap(filesOf(w, at)).filter((x) => !/^file:(?:\.|\$[@*])?$/.test(x));
      if (!names.some((x) => puts.has(x))) return null;
      const all = names.filter((x) => puts.has(x)).map((x) => lookAt(x, u, depth + 1));
      const list = [...new Set(all.flatMap((v) => /** @type {string[]} */ (v.list)).filter((t) => typeof t === 'string').map((t) => (gone && t === GONE ? t : t.split(GONE).join(''))))];
      // >> だけのファイルの、書く前の中身。cp などは、ファイルがなければ、エラーになって何もしない
      if (gone && list.includes('') && names.every((x) => (puts.get(x) || []).every((/** @type {any} */ p) => p.mode === 'append'))) list.splice(list.indexOf(''), 1, UNREAD);
      return { list, lost: astray || wide || all.length < names.length || all.some((v) => v.lost) || list.some((t) => t.includes(UNREAD)) };
    }
    // 中身がすべて分かるファイルの中身。分からなければ null
    /** @param {any} w @param {Spot | null | undefined} u @param {number} depth @param {Spot | null} [by] @returns {string[] | null} */
    function kept(w, u, depth, by = null) { const v = astray ? null : fileAt(w, u, depth, by); return v && !v.lost && v.list.length ? v.list : null; }
    const simple = (/** @type {any} */ n, /** @type {Frame[]} */ path) => {
      where.set(n, { path, seq: ++seq });
      writes(n, path);
      const words = n.words;
      const name = words.length ? words[0].value : '';
      const own = ownOf(path);
      // builtin export や command read の、前に付けた語
      let skip = 0;
      while (skip < words.length && /^(?:builtin|command)$/.test(words[skip].value)) skip++;
      const own2 = words.slice(skip);
      const verb = own2.length ? own2[0].value : '';
      // eval "$n=ls" は、n に入っている名前の変数に入れる
      const setter = verb === 'eval' && own2.length === 2 && own2[1].dynamic && /^((?:(?!=)[\s\S])*)=(["']?)([^\s"';|&()<>]*)\2$/.exec(own2[1].value);
      if (setter && DYNNAME.test(setter[1])) {
        const id = target(own2[1], setter[1], n, path);
        put(id, { head: { text: setter[3], value: setter[3], dynamic: /\$/.test(setter[3]) }, from: (u, depth) => settled(own2[1], setter[3], u, depth) }, path);
        mark(n, id);
      }
      if (words.length) {
        if (words[0].dynamic && !apart) heads.push({ word: words[0], path });
        if (!words[0].dynamic) { const all = calls.get(name); if (all) all.push({ path, seq, node: n, words }); else calls.set(name, [{ path, seq, node: n, words }]); }
      }
      const drop = name === 'unset' && words.some((/** @type {any} */ w) => /^-[a-z]*f/.test(w.value));
      // eval 'f a' の f は、呼び出しとして読んでいる
      if (!drop && !(verb === 'eval' && readable.has(n))) for (const w of [...words.slice(1), ...n.assigns]) {
        if (inners.has(w)) continue;
        const to = !words.length && !apart && /^([A-Za-z_]\w*)=/.exec(w.value);
        const list = aside(w.parts).split(/[^\w.:-]+/).filter(Boolean);
        if (to) holds.set(to[1], [...holds.get(to[1]) || [], ...list]); else list.forEach((t) => said.add(t));
      }
      if (!name) for (const a of n.assigns) { assign(n, a, path, false, false); step([a], path); }
      if (DECLARE.test(verb)) {
        const flags = own2.filter((/** @type {any} */ w) => /^-[a-zA-Z]+$/.test(w.value)).map((/** @type {any} */ w) => w.value).join('');
        // declare +i x は、-i をやめる
        const plus = own2.filter((/** @type {any} */ w) => /^\+[a-zA-Z]+$/.test(w.value)).map((/** @type {any} */ w) => w.value).join('');
        // 関数の中の declare と local は、その関数の中だけのもの
        // zsh の readonly は、typeset -r と同じで、関数の中だけのもの
        const local = Boolean(own) && verb !== 'export' && (verb !== 'readonly' || Boolean(n.zsh)) && !/g/.test(flags);
        // readonly -f f は、関数を作り直せなくする。zsh では、作り直せる（zsh 5.9 で確かめた）
        const func = /f/i.test(flags);
        const lock = !(func && n.zsh) && (verb === 'readonly' || /r/.test(flags));
        const mine = (/** @type {string} */ x) => local || Boolean(own && locals.has(own) && /** @type {Set<string>} */ (locals.get(own)).has(x));
        for (const w of own2.slice(1)) {
          const m = /^([A-Za-z_]\w*)(?:(?:\[[^\]]*\])?\+?=([\s\S]*))?$/.exec(w.value);
          if (!m && w.dynamic && !/n/.test(flags)) assign(n, w, path, local, /[aA]/.test(flags));
          if (func) { if (m && lock) { put(`lock:${m[1]}()`, { from: (u, depth) => { const v = lookAt(`${m[1]}()`, u, depth + 1); return v.list.length && !v.lost ? ['1'] : ['1', '']; } }, path); mark(n, `lock:${m[1]}()`); } continue; }
          if (!m) continue;
          // zsh の関数の中の local は、外で readonly にしたものとは、別の変数を作る
          if (local && n.zsh) { put(`lock:${m[1]}`, { from: fixed(''), local }, path); mark(n, `lock:${m[1]}`); }
          // ( ) の中の local は、外の、同じ関数の中の変数を変えない
          if (local && !path.slice(path.findIndex((f) => f.node === own) + 1).some((f) => f.kind === 'sub')) {
            // local のあるものが、いつも動くとは限らないか
            const loose = path.slice(path.findIndex((f) => f.node === own) + 1).some((f, k) => (k ? f.kind !== 'list' && f.node.type !== 'group' && !inline.has(f.node) || f.kind === 'list' && chained(f.node, f.at) : f.node.type !== 'group' && f.kind !== 'list')) || backs.has(own);
            declare(own, m[1], { path, seq: ++seq }, loose);
          }
          if (/n/.test(flags) && !/^(?:export|readonly)$/.test(verb)) {
            refs.set(m[1], [...refs.get(m[1]) || [], { to: !w.dynamic && NAMED.test(m[2] || '') ? [m[2]] : [], word: w.dynamic ? w : null, at: { path, seq: ++seq }, func: local ? own : null }]);
            continue;
          }
          if (plus.includes('i') || /i/.test(flags) || local) { put(`int:${m[1]}`, { from: fixed(/i/.test(flags) ? '1' : ''), on: /i/.test(flags), local: mine(m[1]) }, path); mark(n, `int:${m[1]}`); }
          if (/[aA]/.test(flags)) maps.set(m[1], /A/.test(flags) && maps.get(m[1]) !== false);
          if (verb === 'export' || /x/.test(flags)) put(`pass:${m[1]}`, { from: fixed(verb === 'export' && /n/.test(flags) ? '' : '1'), local: mine(m[1]) }, path);
          // zsh の typeset -i x は、readonly の x にも効く（zsh 5.9 で確かめた）
          const free = Boolean(n.zsh) && /i/.test(flags);
          if (m[2] !== undefined) assign(n, w, path, local, /[aA]/.test(flags), free);
          else {
            const none = m[1] === 'IFS' ? ' \t\n' : '';
            // その前の値
            const had = (/** @type {Value[]} */ more) => (/** @type {Spot} */ u, /** @type {number} */ depth) => { const v = lookAt(m[1], u, depth + 1); if (v.lost && (v.list.length || !more.length)) vague = true; return [...v.list, ...more]; };
            // もう local にしてある変数なら、2 回目の local x や typeset -r x では、値は変わらない
            const inner = path.slice(path.findIndex((f) => f.node === own) + 1), here = seq;
            const again = (/** @type {Spot} */ u, /** @type {number} */ depth) => {
              const before = (decls.get(own) || []).filter((d) => d.name === m[1] && d.at.path !== path && after(d.at, { path, seq: here }) < 0);
              return before.some((d) => !d.loose) ? had([])(u, depth) : before.length || inner.some((f) => f.kind === 'loop') ? had([none])(u, depth) : [none];
            };
            // sh が dash のときは、local x と書いても、外の x の値のまま。zsh の typeset -i x は、今の値も計算し直す
            if (local) put(m[1], { open: false, loose: false, from: /[aA]/.test(flags) ? fixed([]) : isDash(n, path) ? had([none]) : n.zsh && /i/.test(flags) ? fixed('0') : again, local, bare: true, array: /[aA]/.test(flags) }, path); else if (n.zsh && /i/.test(flags)) put(m[1], { free, open: false, loose: false, from: had([]) }, path);
          }
          if (lock) { put(`lock:${m[1]}`, { from: fixed('1'), local: mine(m[1]) }, path); mark(n, `lock:${m[1]}`); }
        }
      }
      if (words[skip] && /^(?:read|mapfile|readarray)$/.test(words[skip].value)) receive(n, words[skip].value, path, false, skip);
      if (root.Jumps.of(n) === 'return' && own) backs.add(own);
      if (verb === 'getopts' && own2[2]) {
        if (!own2[2].dynamic && VAR.test(own2[2].value)) put(own2[2].value, {}, path);
        // OPTARG は、渡した引数のどれかか、-xls の ls のように、オプションにつないだもの
        put('OPTARG', { from: (u, depth) => {
          const v = own2.length > 3 ? { list: itemsOf(own2.slice(3), u, depth) || [], lost: false } : lookAt('@', u, depth);
          if (v.lost || !v.list.length) return null;
          return [...new Set(v.list.flatMap((l) => (typeof l === 'string' ? [l] : l.filter(Boolean).map((i) => i.v))).map((t) => (/^-[^-]/.test(t) ? t.slice(2) : t)).filter(Boolean))].slice(0, MANY);
        }, many: true }, path);
      }
      // cd は、今いる場所を変える。分からない所に移ったときは、分からないものにする
      if (/^(?:cd|chdir|pushd|popd)$/.test(verb)) {
        const to = own2.slice(1).filter((/** @type {any} */ w) => !/^-[LPeq@n]+$|^--$/.test(w.value));
        // cd だけを書くと、ホームディレクトリに移る
        const home = !to.length && /^(?:cd|chdir)$/.test(verb);
        // cd x || echo no のように、移れなかったときも続けるもの。cd x || exit なら、続くのは移れたときだけ
        const last = path[path.length - 1];
        const next = last && last.kind === 'list' && last.at >= 0 && joint(last.node, last.at) === '||' ? last.node.items[last.at + 1] : null;
        const slips = Boolean(next) && !goes(/** @type {any} */ (next).node);
        put('dir:', { open: false, loose: false, maybe: slips, from: home ? (u, depth) => atHome([HOME], n, u, depth) : verb === 'popd' || to.length !== 1 || /^[-+]\d*$/.test(to[0].value) || to[0].glob || to[0].brace ? () => null : (u, depth) => {
          const list = to[0].dynamic ? known(settled(to[0], to[0].value, u, depth)) : atHome([homed(to[0].text, to[0].value)], n, u, depth);
          if (!list) return null;
          const from = lookAt('dir:', u, depth + 1);
          const all = list.flatMap((t) => { if (rooted(t)) return [placed('', t)]; if (from.lost) vague = true; return t ? from.list.map((d) => placed(String(d), t)) : []; }).filter((t) => t !== null);
          return all.length ? /** @type {string[]} */ (all) : null;
        } }, path);
        if (!slips) mark(n, 'dir:');
        // cd x-*/ のように、移った先の名前が形だけで分かるもの。取ってきたディレクトリの中かを調べるのに使う（originOf）
        const shape = to.length === 1 && !to[0].dynamic && !to[0].brace && !/^[-+~\/]/.test(to[0].value) ? to[0].value.replace(/^(?:\.\/)+|\/+$/g, '') : '';
        if (to.length === 1 && to[0].glob || shaped) { shaped = true; put('shape:', { open: false, loose: false, maybe: slips, from: (u, depth) => { const had = lookAt('shape:', u, depth + 1).list[0]; return [!shape || !had && !(to[0] && to[0].glob) ? '' : had ? root.ShellText.level(`${had}/${shape}`) : shape]; } }, path); if (!slips) mark(n, 'shape:'); }
        // はじめにいた場所から見た、今いる場所。cd x の x がリンクかを調べるのに使う（near-files.js）
        put('rel:', { open: false, loose: false, maybe: slips, from: verb === 'popd' || to.length !== 1 || /^[-+]\d*$|^~/.test(to[0].value) || to[0].glob || to[0].brace ? () => null : (u, depth) => {
          const list = to[0].dynamic ? known(settled(to[0], to[0].value, u, depth)) : [to[0].value];
          const from = lookAt('rel:', u, depth + 1);
          if (!list || from.lost) return null;
          const all = list.flatMap((t) => (t && !rooted(t) && t[0] !== '$' ? from.list.map((d) => root.ShellText.level(`${d}/${t}`)) : []));
          return all.length ? all : null;
        } }, path);
        if (!slips) mark(n, 'rel:');
      }
      if (verb === 'alias' || verb === 'unalias') {
        const flag = (/** @type {RegExp} */ re) => own2.slice(1).some((/** @type {any} */ w) => re.test(w.value));
        const kind = n.zsh && flag(/^-[a-zA-Z]*s/) ? 'salias:' : n.zsh && flag(/^-[a-zA-Z]*g/) ? 'galias:' : 'alias:';
        // zsh の unalias は、alias -g で付けたものも消す
        const kinds = verb === 'unalias' && kind === 'alias:' ? ['alias:', 'galias:'] : [kind];
        const gone = { open: false, loose: false, from: fixed(NONAME) };
        const all = verb === 'unalias' && flag(/^-[a-z]*[am]/);
        if (all) for (const k of kinds) put(`${k}*`, { ...gone, maybe: flag(/^-[a-z]*m/) }, path);
        // "$a" は、丸ごとで 1 つの言葉になる
        const pieces = (/** @type {any} */ w, /** @type {string} */ t) => (w.dynamic && !w.quoted ? split(t) : [t]);
        for (const w of all ? [] : own2.slice(1)) {
          if (/^-[a-zA-Z]+$/.test(w.value)) continue;
          if (verb === 'unalias') {
            for (const k of kinds) { const id = w.dynamic ? target(w, w.value, n, path, null, (t) => pieces(w, t).map((x) => k + x)) : k + w.value; put(id, gone, path); mark(n, id); }
            continue;
          }
          const m = ALIAS.exec(w.value);
          if (!m && !w.dynamic) continue;
          /** @type {(name: string, u: Spot, depth: number) => string[] | null} */
          const body = (name, u, depth) => {
            const before = vague;
            const got = w.dynamic ? settled(w, w.value, u, depth) : [w.value];
            const all = got && got.flatMap((t) => pieces(w, t));
            const mine = all && all.filter((t) => t.startsWith(`${name.slice(kind.length)}=`)).map((t) => t.slice(t.indexOf('=') + 1));
            // 名前の分からないものは、この名前のこともある
            if (all && all.some((t) => /^[^=]*\u0005/.test(t))) vague = true;
            if (mine && !mine.some((t) => t.includes('\u0005'))) return mine;
            vague = before;
            // 値の分からない変数は、変数のまま見せる。$( ) の出力は、分からないものにする
            return !m || /`|\$\(/.test(w.text) ? null : [w.text.slice(w.text.indexOf('=') + 1).replace(/^"([\s\S]*)"$/, '$1').replace(/\\(["\\$`])/g, '$1')];
          };
          const id = m ? kind + m[1] : target(w, w.value, n, path, null, (t) => pieces(w, t).flatMap((x) => { const y = ALIAS.exec(x); return y ? [kind + y[1]] : []; }));
          put(id, { open: false, loose: false, fromOf: body }, path);
          mark(n, id);
        }
      }
      if (verb === 'shopt' && own2.some((/** @type {any} */ w) => w.value === 'expand_aliases')) { const on = own2.find((/** @type {any} */ w) => /^-\w*[su]/.test(w.value)); if (on) { put('alias?', { open: false, loose: false, from: fixed(/s/.test(on.value) ? '1' : '0') }, path); mark(n, 'alias?'); } }
      if (verb === 'set' && own2.some((/** @type {any} */ w, /** @type {number} */ k) => w.value === 'posix' && /^-\w*o$/.test((own2[k - 1] || {}).value || ''))) { put('alias?', { open: false, loose: false, from: fixed('1') }, path); mark(n, 'alias?'); }
      if (verb === 'set' && own2.some((/** @type {any} */ w, /** @type {number} */ k) => /^-[a-zA-Z]*a[a-zA-Z]*$/.test(w.value) || w.value === 'allexport' && /^-\w*o$/.test((own2[k - 1] || {}).value || ''))) put('pass:*', { maybe: true, from: fixed('1') }, path);
      // hash -p /bin/ls x と、zsh の hash x=/bin/ls は、x で /bin/ls を動かすようにする
      if (verb === 'hash') {
        const at = own2.findIndex((/** @type {any} */ w) => /^-[lrdt]*p/.test(w.value));
        const file = at > 0 && !n.zsh ? own2[at].value.replace(/^-[lrdt]*p/, '') || (own2[at + 1] || {}).value : '';
        const none = { open: false, loose: false, from: fixed('') };
        if (own2.some((/** @type {any} */ w) => /^-[a-z]*r/.test(w.value))) for (const k of new Set([...written].map((x) => x.name))) if (k.startsWith('hash:')) put(k, none, path);
        for (const w of own2.slice(1)) {
          const m = /^([\w.-]+)=(.+)$/.exec(w.value);
          if (n.zsh && m) put(`hash:${m[1]}`, { ...none, from: fixed(m[2]) }, path);
          else if (!n.zsh && /^\w[\w.-]*$/.test(w.value) && w.value !== file) put(`hash:${w.value}`, { ...none, from: fixed(file || '') }, path);
        }
      }
      if (verb === 'unset') for (const w of own2.slice(1)) if (NAME.test(w.value)) { put(`pass:${w.value}`, { from: fixed('') }, path); put(`int:${w.value}`, { from: fixed('') }, path); }
      if (verb === 'unset' && !words.some((/** @type {any} */ w) => /^-[a-z]*n/.test(w.value))) for (const w of own2.slice(1)) {
        if (w.dynamic && !drop && DYNNAME.test(w.value)) { put(target(w, w.value, n, path), { wipe: true, open: false, loose: false, from: fixed('') }, path); continue; }
        const m = NAMED.exec(w.value);
        if (!m || w.dynamic) continue;
        if (drop) put(`${m[1]}()`, { from: fixed('') }, path);
        else if (m[2] !== undefined && !ALL.test(m[2])) put(m[1], { mode: 'item', index: m[2], wipe: true, array: true, open: false, loose: false, from: fixed('') }, path);
        else { put(m[1], m[1] === 'IFS' ? { open: false, loose: false, from: fixed(' \t\n') } : { wipe: true, open: false, loose: false, from: fixed('') }, path); mark(n, m[1]); } // IFS を消すと、はじめと同じ分け方になる
      }
      // printf -v x と printf -vx は同じ
      if (verb === 'printf' && own2[1] && /^-v/.test(own2[1].value)) {
        const near = own2[1].value.length > 2;
        const w = own2[near ? 1 : 2];
        const text = w ? near ? w.value.slice(2) : w.value : '';
        const into = !w ? null : w.dynamic ? DYNNAME.test(text) ? [text, target(w, text, n, path)] : null : NAMED.exec(text);
        const rest = own2.slice(near ? 2 : 3);
        if (rest[0] && rest[0].value === '--') rest.shift();
        const index = into && into[2] !== undefined ? into[2] : null;
        if (into) put(into[1], { mode: index === null ? 'set' : 'item', index, array: index !== null, head: rest, from: (u, depth) => printed(rest, u, depth, true) }, path);
        if (into && index === null) mark(n, into[1]);
      }
      // set -- a b と shift は、$1 や $@ を変える
      if (name === 'set' && words[1] && (words[1].value === '--' || !/^[-+]/.test(words[1].value))) { moved.add(own); put('@', { array: true, local: Boolean(own), from: (u, depth) => itemsOf(words.slice(words[1].value === '--' ? 2 : 1), u, depth) }, path); mark(n, '@'); }
      if (name === 'shift') { moved.add(own); put('@', { mode: 'shift', array: true, local: Boolean(own), from: words[1] && !/^\d+$/.test(words[1].value) ? () => null : fixed(words[1] ? words[1].value : '1') }, path); }
      // emulate sh や setopt shwordsplit は、値の分け方と、パイプと > の両方に渡すかを変える
      if (n.zsh && /^(?:emulate|setopt|unsetopt|set)$/.test(name)) {
        const given = words.slice(1);
        const inside = keeps(own, [...asts, ...commands.flatMap((x) => x.info.nested.filter((y) => y.type === 'script').map((y) => y.ast))]);
        if (inside) for (const id of ZSH_MODES) declare(own, id, { path, seq: ++seq });
        if (!given.some((/** @type {any} */ w) => w.dynamic)) for (const [id, on] of zshModes(name, given.map((/** @type {any} */ w) => w.value))) {
          put(id, { open: false, loose: false, from: fixed(on ? '1' : ''), local: inside }, path);
          mark(n, id);
        }
        // for o in a b; do setopt $o; done のあとは、並べた順に効いた結果になる
        const loop = path[path.length - 2];
        const at = path[path.length - 1];
        if (loop && loop.kind === 'loop' && loop.node.type === 'for' && loop.node.name && at.node === loop.node.body && !(at.at > 0 && at.node.items[at.at - 1].op && /^(?:&&|\|\|)$/.test(at.node.items[at.at - 1].op.text)) && given.length === 1 && given[0].value.replace(/[{}]/g, '') === `$${loop.node.name.value}` && (loop.node.words || []).length && loop.node.words.every((/** @type {any} */ w) => !w.dynamic && !w.glob && !w.brace)) {
          const list = loop.node.words.flatMap((/** @type {any} */ w) => zshModes(name, [w.value]));
          ended.set(loop.node, [...ended.get(loop.node) || [], ...new Map(list).entries()].map(([id, on]) => /** @type {[string, boolean, boolean]} */ ([id, on, inside])));
        }
        // setopt $o の $o も、値が分かれば読む。どちらにも関係しない値もあれば、前のままのこともある
        if (given.some((/** @type {any} */ w) => w.dynamic)) for (const id of ZSH_MODES) {
          put(id, { local: inside, from: (u, depth) => {
            const all = !tooDeep(depth) && itemsOf(given, u, depth) || [[]];
            return [...new Set(all.flatMap((l) => { const got = zshModes(name, l.map((x) => x.v)).filter(([k]) => k === id); return got.length ? [got[got.length - 1][1] ? '1' : ''] : lookAt(id, u, depth + 1).list; }))];
          } }, path);
          mark(n, id);
        }
      }
      if (name === 'let') for (const w of words.slice(1)) count(w.value, path, n);
      step(words, path);
      // : "${c:=ls}" は、c が空のときに値を入れる
      for (const w of words) for (const m of w.dynamic ? w.value.matchAll(/\$\{([A-Za-z_]\w*):?=([^{}$`]*)\}/g) : []) put(m[1], { from: fixed(m[2].replace(/^(["'])([\s\S]*)\1$/, '$2')), maybe: true }, path);
    };
    // $( ) の中を除いた文字
    /** @param {any[]} parts @returns {string} */
    const aside = (parts) => parts.map((p) => (/^(?:command|procsub)$/.test(p.type) ? ' ' : p.type === 'double' ? aside(p.parts) : p.type === 'array' ? p.words.map((/** @type {any} */ w) => aside(w.parts)).join(' ') : p.type === 'param' ? ` ${p.rest || ''} ` : p.value || p.text || '')).join('');
    // その言葉の中で、値に置き換わる変数の名前
    /** @param {any[]} parts @returns {string[]} */
    const usedIn = (parts) => parts.flatMap((p) => (p.type === 'double' ? usedIn(p.parts) : p.type === 'param' ? [p.name, ...inSum(p.rest || '')] : p.type === 'arith' ? inSum(p.text || '') : []));
    const walk = (/** @type {any} */ n, /** @type {Frame[]} */ path) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'param') for (const x of usedIn([n])) readsOf.set(x, (readsOf.get(x) || 0) + 1);
      if (n.type === 'script') {
        const unit = units.get(n);
        // a && b & は、a も b も、別のシェルで動く
        /** @type {any} */
        let back = null;
        for (let k = n.items.length - 1; k >= 0; k--) {
          const op = n.items[k].op ? n.items[k].op.text : '';
          if (!/^(?:&&|\|\|)$/.test(op)) back = /^&/.test(op) ? n.items[k] : null;
          if (back) behind.add(n.items[k]);
          /** @type {Frame[]} */
          const here = [...path, { kind: 'list', node: n, at: k }];
          frames.set(n.items[k], back ? [...here, { kind: 'sub', node: back, at: 0 }] : here);
        }
        /** @type {Spot | null} */
        let line = null;
        for (const item of n.items) {
          const here = /** @type {Frame[]} */ (frames.get(item));
          if (unit) { line = line || { path: here.slice(0, path.length + 1), seq }; unit.from.set(item, line); if (item.line && !unit.whole) line = null; }
          const cmds = item.node.cmds || [];
          if (cmds.length < 2) {
            walk(item.node, item.node.coproc ? [...here, { kind: 'sub', node: item.node, at: 0 }] : here);
            continue;
          }
          // a | b の a は、別のシェルで動く。最後の b は、zsh では今のシェルで動く
          cmds.forEach((/** @type {any} */ c, /** @type {number} */ k) => walk(c, [...here, k < cmds.length - 1 ? { kind: 'sub', node: c, at: 0 } : { kind: 'beside', node: item, at: 0 }]));
          walk(item.node, here);
        }
        return;
      }
      if (n.type === 'simple') simple(n, path); else if (n.redirs) { where.set(n, { path, seq: ++seq }); writes(n, path); }
      // 関数は、あとで作り直したり、unset -f で消したりできるので、変数と同じように、呼ぶ所での中身を見る
      if (n.type === 'func' && !where.has(n)) where.set(n, { path, seq: ++seq });
      if (n.type === 'func' && n.name) { funcs.set(n, `f${funcs.size}`); put(`${n.name.value}()`, { from: fixed(/** @type {string} */ (funcs.get(n))) }, path); }
      const kind = n.type === 'loop' || n.type === 'for' || n.type === 'cfor' ? 'loop' : n.type === 'func' ? 'func' : /^(?:subshell|command|procsub)$/.test(n.type || '') ? 'sub' : n.type && !/^(?:pipeline|simple|word|double|assign|array|arithcmd)$/.test(n.type) ? 'other' : '';
      const inner = kind ? [...path, { kind, node: n, at: 0 }] : path;
      // while read x; do の中では、x は必ず受け取ったものになる
      const asks = n.type === 'loop' && n.kind === 'while' && n.cond && n.cond.items.length === 1 && n.cond.items[0].node.cmds.length === 1 ? n.cond.items[0].node.cmds[0] : null;
      const got = asks && asks.type === 'simple' && asks.words.length && asks.words[0].value === 'read' ? asks : null;
      if (n.type === 'arithcmd') count(n.text, path, n);
      if (n.type === 'arith' && n.text) count(n.text, path, n);
      // for ((i = 0; i < 2; i++)) の i は、中身を動かす間、0 と 1 になる。読めない形なら、数だけが入るものとして見る
      const turn = n.type === 'cfor' && n.body && /^\s*([A-Za-z_]\w*)\s*=\s*(-?\d+)\s*;\s*(?:\1|\$\1)\s*(<=?|>=?|!=)\s*([^;]+?)\s*;\s*(?:\1\s*(\+\+|--)|(\+\+|--)\s*\1|\1\s*([-+])=\s*(\d+))\s*$/.exec(n.expr || '');
      if (turn) {
        const by = Number(turn[8] || 1) * (/^-/.test(turn[5] || turn[6] || turn[7]) ? -1 : 1);
        const ends = (/** @type {number} */ x, /** @type {number} */ to) => ({ '<': x < to, '<=': x <= to, '>': x > to, '>=': x >= to, '!=': x !== to })[turn[3]];
        put(turn[1], { open: false, loose: false, many: true, head: [], from: (u, depth) => {
          const text = /^[A-Za-z_]\w*$/.test(turn[4]) ? `$${turn[4]}` : turn[4];
          const to = /\$/.test(text) && !tooDeep(depth) ? fillAt(text, u, depth + 1, '') : [text];
          const all = new Set();
          for (const t of to) if (/^-?\d+$/.test(t.trim())) for (let x = Number(turn[2]), k = 0; by && k < 1000 && ends(x, Number(t)); x += by, k++) all.add(String(x));
          return all.size ? /** @type {string[]} */ ([...all]) : ['0'];
        } }, [...inner, { kind: 'list', node: n.body, at: -1 }]);
      } else if (n.type === 'cfor') count(n.expr || '', inner, n);
      // for の変数は、中身のはじめに入る
      if (n.type === 'for' && n.name && n.body) {
        const plain = n.words && n.words.length && n.words.every((/** @type {any} */ w) => !w.dynamic && !isWide(w) && !w.brace);
        const list = plain ? [...new Set(/** @type {string[]} */ (n.words.map((/** @type {any} */ w) => homed(w.text, w.value))))] : null;
        // for x in "${a[@]}" は、配列の要素を 1 つずつ入れる
        // in を書かない for は、"$@" を並べたのと同じ
        const given = widen(n.words || [{ text: '"$@"', value: '$@', dynamic: true, parts: [] }]);
        const taken = (/** @type {Spot} */ u, /** @type {number} */ depth) => {
          const out = new Set();
          for (const w of given) {
            const use = w.dynamic && !isWide(w) && USE.exec(w.value);
            const v = use && use[0] === w.value && /^"/.test(w.text) ? valuesOf(use, u, depth + 1) : null;
            const got = v ? v.list : isWide(w) && !w.brace && stored ? globbed(w, u).map((k) => k.slice(5)) : isWide(w) || w.brace ? null : itemsOf([w], u, depth, reads(w.parts));
            if (!got || v && v.lost || isWide(w) && !v) vague = true;
            for (const x of got || []) if (typeof x === 'string') out.add(x); else for (const one of x) if (one) out.add(one.v);
          }
          return out.size ? /** @type {string[]} */ ([...out]) : null;
        };
        // for f in /etc/* の f は、値は決まらないが、どこのファイルかは分かる
        nearBy(n.name.value, given, n, [...inner, { kind: 'list', node: n.body, at: -1 }]);
        // mapfile -t a < f のあとの for x in "${a[@]}" の x も、f から読んだ値
        const source = given.length === 1 ? /^"?\$\{?(\w+)(?:\[[@*]\])?\}?"?$/.exec(given[0].text) : null, start = { path: inner, seq };
        let asking = false;
        const fedBy = () => { if (asking || !source) return UNFED; asking = true; try { return lookAt(source[1], start, 1).fed || UNFED; } finally { asking = false; } };
        const only = given.length === 1 && soleOf(onlyCommand(given[0].parts || []));
        if (stored && (source || only)) put(`murk:${n.name.value}`, { open: false, loose: false, many: true, from: (u, depth) => (only ? catsUnlisted(only, start, depth) : Boolean(source) && !tooDeep(depth) && lookAt(`murk:${/** @type {any} */ (source)[1]}`, start, depth + 1).list.includes('1')) ? ['1'] : [''] }, [...inner, { kind: 'list', node: n.body, at: -1 }]);
        put(n.name.value, { read: fedBy, open: !plain, loose: !plain, head: given.some((/** @type {any} */ w) => isWide(w) || w.brace) ? null : given, many: true, from: plain ? () => list : taken }, [...inner, { kind: 'list', node: n.body, at: -1 }]);
      }
      for (const k in n) { const v = n[k]; if (k === 'pipeline' || !v || typeof v !== 'object') continue; if (k === 'body' && got) receive(got, 'read', [...inner, { kind: 'list', node: n.body, at: -1 }], true); walk(v, inner); }
      if (ended.has(n) && !goes(n.body)) for (const [id, on, inside] of /** @type {[string, boolean, boolean][]} */ (ended.get(n))) {
        put(id, { open: false, loose: false, from: fixed(on ? '1' : ''), local: inside }, path);
        mark(n, id);
      }
    };
    // for を終えたときに決まっている、zsh の設定
    /** @type {Map<any, [string, boolean, boolean][]>} */
    const ended = new Map();
    const goes = (/** @type {any} */ n) => root.Jumps.any(root.Jumps.out(n));
    /** @type {Map<any, Frame[]>} */
    const frames = new Map();
    const alone = (/** @type {any} */ item) => Boolean(item.node.cmds && item.node.cmds.length === 1 && !behind.has(item) && !item.node.coproc);
    const zshes = commands.some((c) => c.node.zsh || c.info.name === 'zsh');
    const isZsh = (/** @type {any} */ ast) => { let out = false; root.ShellParse.eachSimple(ast, (/** @type {any} */ s) => { if (s.zsh) out = true; }); return out; };
    // 配列の番号のはじめ。zsh では 1、setopt ksharrays のあとと、ほかのシェルでは 0
    const base = (/** @type {Spot} */ u) => (zshes && lookAt('zsh:one', u, 0).list.includes('1') ? 1 : 0);
    // はじめの状態
    for (const a of asts) { units.set(a, { whole: false, from: new Map() }); starts.push({ path: [{ kind: 'list', node: a, at: -1 }], seq: 0 }); }
    for (const a of asts) for (const [name, v] of [['IFS', ' \t\n'], ['zsh:split', ''], ['zsh:multios', '1'], ['zsh:one', isZsh(a) ? '1' : ''], ['zsh:ksh', ''], ['rel:', '.']]) put(name, { open: false, loose: false, from: fixed(v) }, [{ kind: 'list', node: a, at: -1 }]);
    for (const [k, list, lost] of seeds) if (k.startsWith('from:')) { fetching = true; broughtFrom.set(k.slice(5), [{ at: { path: [], seq: -1 }, how: list[0] }]); } else for (const a of asts) { if (k.startsWith('file:') && list.some((t) => t.includes(UNREAD))) murky.set(k.replace(/^file:(?:.*\/(?=.))?/, ''), { value: k.slice(5), text: k.slice(5), key: k, dynamic: false, glob: false, quoted: true, start: 0, end: 0, parts: [] }); put(k, { open: false, loose: false, from: () => (lost ? [...list, UNREAD] : list) }, [{ kind: 'list', node: a, at: -1 }]); if (k.startsWith('file:')) { filed.add(k.replace(/^file:(?:.*\/(?=.))?/, '')); writtenAt.add(k.slice(5)); } }
    for (const a of asts) walk(a, []);
    // x が動かすコマンドに渡す環境変数を決めているもの。at は、word の中の値の始まりで、-1 なら、渡さないようにするもの。word がなければ、今の値を渡す
    /** @param {any} x @param {any} c 中で動くシェル @returns {{ name: string, word: any, at: number, front?: boolean }[]} */
    const envOf = (x, c) => {
      const name = x.info.name || '';
      /** @type {{ name: string, word: any, at: number, front?: boolean }[]} */
      const out = [];
      const add = (/** @type {any} */ w, /** @type {string} */ text) => { const m = /^([A-Za-z_]\w*)(?:\+?=|$)/.exec(text); if (m) out.push(/=$/.test(m[0]) ? { name: m[1], word: w, at: m[0].length } : { name: m[1], word: null, at: 0 }); };
      for (const w of x.node.assigns) add(w, w.value);
      // 前に書いた x=1 は、x が readonly だと効かない
      for (const e of out) e.front = true;
      const opts = x.info.opts.filter((/** @type {any} */ o) => o.valueWord);
      if (/^(?:env|sudo|doas)$/.test(name)) {
        for (const w of x.node.words.slice(1, x.node.words.findIndex((/** @type {any} */ w) => w === c.node.words[0]))) if (/^[A-Za-z_]\w*\+?=/.test(w.value)) add(w, w.value);
        for (const o of opts) if (name === 'env' && o.key === '-u') out.push({ name: o.value, word: null, at: -1 }); else if (o.key === '--preserve-env') for (const t of o.value.split(',')) add(null, t);
      }
      const at = (/** @type {RegExp} */ key) => { for (const o of opts) if (key.test(o.key)) add(root.VarValues.optWord(o), o.value); };
      if (/^(?:docker|podman|nerdctl)$/.test(name)) at(/^(?:-e|--env)$/); else if (name === 'kubectl' || name === 'oc') at(/^--env$/); else if (name === 'systemd-run') at(/^(?:-E|--setenv)$/);
      // 相手のサーバーが受け取る設定でなければ、届かない
      if (name === 'ssh') for (const o of opts) { const m = o.key === '-o' && /^(SendEnv|SetEnv)[= ]\s*(.*)$/i.exec(o.value); if (m) for (const t of m[2].split(/\s+/)) if (/^\w+(?:=|$)/.test(t)) out.push({ name: t.replace(/=.*/, ''), word: null, at: 0 }); }
      return out;
    };
    // bash -c '…' の中は、外側のコマンドの所にあるものとして見る。中で変えても、外は変わらない
    const FAR = /^(?:ssh|docker|podman|kubectl|chroot|vagrant|lxc|nerdctl)$/;
    // その言葉が、ssh や docker の先のものか。中のスクリプトに書いたものは、そのスクリプトの始まりで決める
    const far = (/** @type {any} */ c) => { for (let up = c; up; up = up.parent) { if (up !== c && FAR.test(up.info.name || '')) return true; if (where.has(up.node)) return false; } return false; };
    /** @param {any} c @param {any} n 中で動く文。ran は、bash f の f のように、ファイルなどから読んだもの */
    const enter = (c, n) => {
      const name = c.info.name || '';
      apart = !c.info.alias && !/^(?:eval|emulate)$/.test(name);
      // zsh の eval と zsh -c は、丸ごと読んでから動かす（zsh 5.9 で確かめた）
      if (!c.info.alias && name !== 'trap') units.set(n.ast, { whole: Boolean(apart ? name === 'zsh' && n.word : c.node.zsh), from: new Map() });
      if (name === 'eval') { evals.set(c.node, [n.ast]); if (c.info.operands.some((/** @type {any} */ o) => o.word.dynamic)) spliced.add(n); }
      if (apart) shells.add(n);
      // trap は、今のシェルで動かす。変えたものを外に出さないのは、いつ動くか分からないから
      if (apart && name !== 'trap') {
        /** @type {Frame[]} */
        const from = [...spot(c).path, { kind: 'sub', node: n, at: 0 }, { kind: 'list', node: n.ast, at: -1 }];
        starts.push({ path: from, seq: ++seq });
        if (/^(?:sh|dash)$/.test(name)) dashes.add(n);
        /** @type {any[]} 前に付けた env や sudo も含めたもの */
        const over = [];
        for (let x = c; x; x = x.parent) { over.push(x); if (where.has(x.node)) break; }
        const up = over[over.length - 1];
        const opts = c.node.words.map((/** @type {any} */ w) => w.value);
        // sh -c "echo $x" の $x は、sh を動かす前に、値に置き換わる
        const doc = n.word ? null : root.ShellParse.docOf(up.node);
        const outer = new Set(n.ran ? [] : n.word ? usedIn(n.word.parts) : doc && !(doc.target && doc.target.quoted) ? [...doc.body.text.matchAll(/(?<!\\)\$\{?[#!]?([A-Za-z_]\w*)/g)].map((m) => m[1]) : []);
        hosts.set(n, { at: () => spot(c), outer, away: FAR.test(name) || far(c) || over.some((x) => x.info.name === 'env' && x.info.opts.some((/** @type {any} */ o) => o.key === '-i')), keeps: !over.some((x) => /^(?:sudo|doas|su|runuser)$/.test(x.info.name || '') && !x.info.opts.some((/** @type {any} */ o) => o.key === '-E' || o.key === '--preserve-env' && !o.value)), from: { path: from, seq: starts[starts.length - 1].seq } });
        for (const x of over) for (const { name: id, word, at, front } of envOf(x, c)) {
          const passes = /^(?:docker|podman|nerdctl|systemd-run)$/.test(x.info.name || '');
          // 値を書かない docker run -e x は、今の x を渡す
          const own = (/** @type {Spot} */ u, /** @type {number} */ depth) => { const v = lookAt(id, spot(c), depth + 1); if (v.lost) vague = true; const h = hosts.get(n); return h && !inherits(id, h, false) ? null : v.list; };
          if (at < 0) { put(id, { wipe: true, open: false, loose: false, from: fixed('') }, from); put(`pass:${id}`, { from: fixed('') }, from); continue; }
          // docker run -e x は、export した x だけを渡す
          const given = !word && passes && written.some((w) => w.name === id || w.name === `pass:${id}`);
          const handed = (/** @type {Spot} */ u, /** @type {number} */ depth) => { const h = hosts.get(n); const how = h ? inherits(id, { ...h, keeps: true }, false) : 'may'; const list = how ? lookAt(id, spot(c), depth + 1) : { list: [], lost: false }; if (list.lost) vague = true; return [...new Set([...list.list, ...(how === 'sure' ? [] : [''])])]; };
          put(id, { head: word ? { text: '', value: word.value.slice(at), dynamic: word.dynamic } : null, maybe: !word && !given, from: given ? handed : !word ? own : word.value[at - 2] === '+' ? () => null : (u, depth) => {
            const lock = front ? lockedAt(id, spot(c)) : '';
            const text = /** @type {any[] | null} */ (lock === 'sure' ? [] : valueOf(word, at, spot(c), depth, false));
            // zsh では、数だけを入れる変数なら、渡す値も計算する
            const how = front && up.node.zsh && text && puts.has(`int:${id}`) ? intAt(id, spot(c)) : '';
            const got = text && how ? [...how === 'may' ? text : [], ...text.flatMap((x) => (typeof x === 'string' ? worked(x, spot(c), depth) : [x]))] : text;
            const h = hosts.get(n);
            const had = !lock || !h ? [] : inherits(id, h, false) ? own(u, depth) : [''];
            return got && had && [...got, ...had];
          } }, from);
          put(`pass:${id}`, { from: () => (front && lockedAt(id, spot(c)) ? ['1', ''] : ['1']) }, from);
        }
        // sh -c '…' _ a b の $1 は a。{} のように、あとで置き換わるものは、分からないものにする
        if (n.word || n.ran) put('@', { open: false, loose: false, array: true, from: (u, depth) => {
          const list = c.info.operands.slice(n.ran === 'self' ? 0 : 1).map((/** @type {any} */ o) => o.word);
          for (let x = c.parent; x; x = x.parent) if (/^(?:find|xargs|parallel|fd)$/.test(x.info.name || '')) if (!/^(?:find|fd)$/.test(x.info.name) || list.some((/** @type {any} */ w) => /[{}]/.test(w.value))) return null;
          return itemsOf(list, spot(c), depth + 1);
        } }, from);
        put('alias?', { open: false, loose: false, from: fixed(/^(?:sh|dash|zsh|ksh)$/.test(name) || opts.some((/** @type {string} */ t, /** @type {number} */ k) => /^(?:--posix|expand_aliases)$/.test(t) || t === 'posix' && /^-\w*o$/.test(opts[k - 1]) || name === 'bash' && /^-[a-z]*i[a-z]*$/.test(t)) ? '1' : '0') }, from);
        // つないだ先の、今いる場所は、分からない
        if (FAR.test(name) || far(c)) { put('dir:', { open: false, loose: false }, from); put('rel:', { open: false, loose: false }, from); }
        const modes = new Map([['IFS', ' \t\n'], ['zsh:split', ''], ['zsh:multios', '1'], ['zsh:one', name === 'zsh' ? '1' : ''], ['zsh:ksh', ''], ...(c.info.name === 'zsh' ? zshModes('set', c.node.words.slice(1).map((/** @type {any} */ w) => w.value)).map(([id, on]) => /** @type {[string, string]} */ ([id, on ? '1' : ''])) : [])]);
        for (const [id, v] of modes) put(id, { open: false, loose: false, from: fixed(v) }, [...spot(c).path, { kind: 'sub', node: n, at: 0 }, { kind: 'list', node: n.ast, at: -1 }]);
      }
      if (!apart && (name === 'eval' || c.info.alias && !c.info.alias.many)) inline.add(n);
      // trap の中は、あとで動くので、あとで入れた値になっていることもある。zsh の関数の中の trap … EXIT は、その関数が終わるときに動く
      const later = name === 'trap' && !c.info.alias && !(c.node.zsh && funcOf(spot(c).path) && c.info.operands.slice(1).every((/** @type {any} */ o) => /^(?:0|(?:SIG)?EXIT)$/i.test(o.word.value)));
      if (later) traps = true;
      walk(n.ast, [...spot(c).path, ...(later ? [{ kind: 'later', node: n, at: 0 }] : []), { kind: apart ? 'sub' : 'other', node: n, at: 0 }]);
      // 中で書いたファイルは、外にも残る
      if (apart && name !== 'trap' && !FAR.test(name) && !far(c)) runsIn(c, [n.ast], false);
    };
    /** @type {Map<any, { asts: any[], lost: boolean, node: any }[]>} そのコマンドが、別のシェルで動かす文。lost は、ほかの文になることもあるもの */
    const ran = new Map();
    const runsIn = (/** @type {any} */ c, /** @type {any[]} */ all, /** @type {boolean} */ lost) => { const top = topOf(c).node; ran.set(top, [...ran.get(top) || [], { asts: all, lost, node: c.node }]); };
    for (const c of commands) for (const n of c.info.nested) if (n.type === 'script') enter(c, n);

    /** @param {any} c @returns {Spot} */
    function spot(c) {
      if (c.spot) return c.spot;
      for (let up = c; up; up = up.parent) { const at = where.get(up.node); if (at) return at; }
      return { path: [], seq: Infinity };
    }
    // a が b より後ろなら正、前なら負
    /** @param {Spot} a @param {Spot} b */
    function after(a, b) {
      // 同じ呼び出しの中で入れたものは、関数の中の順に比べる
      if (a.via && b.via && a.via.call === b.via.call) return after(a.via.put, b.via.put);
      let k = 0;
      for (; k < a.path.length && k < b.path.length && a.path[k].node === b.path[k].node; k++) if (a.path[k].at !== b.path[k].at) return a.path[k].at - b.path[k].at;
      return apiece(a, b, k);
    }
    // 同じ if や case の、条件と中身や、別々の分かれ目は、書いてある順に比べる。eval の中身は、あとで読むので、読んだ順（seq）では比べられない
    /** @param {Spot} a @param {Spot} b @param {number} k そこから分かれる所 */
    function apiece(a, b, k) {
      const x = a.path[k], y = b.path[k];
      return k && x && y && /^(?:if|case|loop)$/.test(a.path[k - 1].node.type || '') && x.node.start !== y.node.start ? x.node.start - y.node.start : a.seq - b.seq;
    }

    sort();
    const locks = [...puts.keys()].some((k) => k.startsWith('lock:'));
    const hostOf = (/** @type {Frame[]} */ path) => { for (let k = path.length - 1; k >= 0; k--) if (hosts.has(path[k].node)) return path[k].node; return null; };
    // その名前が、引数や値に出てくるか。k='f a'; eval "$k" だけに使う k の値は、eval の中身として読んでいるので、数えない
    const saidIn = (/** @type {string} */ name) => {
      if (said.has(name)) return true;
      for (const [k, list] of holds) if (list.includes(name)) {
        let read = 0;
        for (const [node, all] of evals) if (!all.includes(null)) for (const w of node.words.slice(1)) read += usedIn(w.parts).filter((x) => x === k).length;
        if (!read || read < (readsOf.get(k) || 0)) return true;
      }
      return false;
    };
    // その言葉に、書いてない言葉が入ることがあるか。cmd=(ls); "${cmd[@]}" のように、書いてある言葉だけが入るなら、関数の名前は said にある
    /** @param {any} word @param {Frame[]} path @param {number} deep @returns {boolean} */
    function open(word, path, deep) {
      if (!word || !word.dynamic || /^["']?[-.\/~]/.test(word.text)) return false;
      const m = USE.exec(word.value);
      if (!m || m[0] !== word.value || m[2] || m[5] && !slice(m[5]) || deep > DEEP) return true;
      const name = m[1] || m[3];
      const all = ALL.test(name);
      if (all || /^[1-9]$/.test(name)) {
        // 関数に渡した引数
        const func = funcOf(path);
        if (!func || path.some((f) => shells.has(f.node))) return true;
        const id = func.name ? func.name.value : '';
        return saidIn(id) || (calls.get(id) || []).some((s) => {
          const w = s.words;
          return moved.has(func) || m[5] ? w.slice(1).some((/** @type {any} */ x) => open(x, s.path, deep + 1)) : open(w[all ? 1 : +name], s.path, deep + 1);
        });
      }
      const list = puts.get(name);
      return !list || refs.has(name) || list.some((p) => (m[5] || m[4] && !/^[@*0]$/.test(m[4]) ? p.loose : p.open && (!p.head || [].concat(p.head).some((w) => open(w, p.path, deep + 1)))));
    }
    // 何を呼ぶか分からないものがあるか
    let anyCall = false;
    /** @type {Map<any, number>} */
    const ids = new Map();
    const idOf = (/** @type {any} */ x) => { if (!ids.has(x)) ids.set(x, ids.size); return ids.get(x); };
    // ---- どんなときの値を調べているか ----
    // if と case で、どの道を通ったことにして調べるか（assume）。node から、通る所の body へ。どれも通らないなら null
    /** @type {Map<any, any>} */
    let taken = new Map();
    // x=$a のあとの if [ "$a" = ls ] の中では、x も ls になる。x の値を調べる間、a は条件に合う値だけだと決めておく
    // 条件を書いた所は at に入れておく
    /** @type {any[]} */
    let limits = [];
    // コマンドの名前になる言葉を調べているか。そのときは、比べているだけの値も候補にする
    let naming = false;
    // 条件の中の、[ "$x" = "$y" ] の $y を読んでいるか
    let reading = false;
    // いつ呼ばれるか分からない関数の引数を、書いてある呼び出しからは調べないか
    let strict = false;
    // この 5 つを変えるのは、ここだけ。覚えておく棚も、いっしょに替わる
    /** @template T @param {{ taken?: Map<any, any>, limits?: any[], naming?: boolean, reading?: boolean, strict?: boolean }} to @param {() => T} fn @returns {T} */
    function posed(to, fn) {
      const before = { taken, limits, naming, reading, strict };
      ({ taken, limits, naming, reading, strict } = { ...before, ...to });
      const way = taken === before.taken ? null : [...taken].map(([n, b]) => (typeof n === 'string' ? `${n}=${b}` : `${idOf(n)}:${idOf(b)}`)).join(' ');
      const had = wayId;
      if (way !== null) wayId = way;
      try { return memo.within({ mode: `${reading ? 'r' : ''}${strict ? 's' : ''}`, way: wayId, here: `${naming ? 'n' : ''}${limits.map((f) => f.id).join()}` }, fn); } finally { ({ taken, limits, naming, reading, strict } = before); wayId = had; }
    }
    let wayId = '';
    /** @type {Map<any, any>} */
    const NOWHERE = new Map();
    // どの道や呼び出しを通ったかを、決めずに調べる
    /** @template T @param {() => T} fn @returns {T} */
    const freely = (fn) => posed({ taken: NOWHERE, limits: [], naming: false }, fn);
    // way の道や呼び出しを通ったことにして、fn の中で値を調べる
    /** @template T @param {Map<any, any>} way @param {() => T} fn @returns {T} */
    const assume = (way, fn) => (way.size ? posed({ taken: way }, fn) : fn());
    // 分かっている条件を list にして、fn の中で値を調べる
    /** @template T @param {any[]} list @param {() => T} fn @returns {T} */
    const under = (list, fn) => (list.length === limits.length && list.every((f, k) => f === limits[k]) ? fn() : posed({ limits: list }, fn));
    /** @template T @param {boolean} on @param {() => T} fn @returns {T} */
    const asName = (on, fn) => (on === naming ? fn() : posed({ naming: on }, fn));
    // 関数を呼ぶ所ごとに、どれが動くか。may は、ほかのものが動くか、動かないこともあるとき
    /** @param {any} func @param {Spot} s @returns {'' | 'may' | 'sure'} */
    function runs(func, s) {
      const v = lookAt(`${func.name.value}()`, s, 0);
      if (v === NONE || v.list.length >= MOST) return 'may';
      return !v.list.includes(/** @type {string} */ (funcs.get(func))) ? '' : v.list.length === 1 && !v.lost ? 'sure' : 'may';
    }
    // いつ呼ばれるかが、すべて分かる関数か。その名前を呼ぶ所のほかに書いていれば、分からない
    const sure = memo.table('callsOf', 'value');
    // 書いてある呼び出し。all は、ほかから呼ばれることはないか
    /** @param {any} func @returns {{ list: (Spot & { node: any, words: any[] })[], all: boolean }} */
    function callsIn(func) {
      return sure.once(func, '', { list: [], all: false }, () => {
        const name = func.name ? func.name.value : '';
        // 別のシェルでは、外で作った関数は動かない
        const own = hostOf(/** @type {Spot} */ (where.get(func)).path);
        const all = name ? (calls.get(name) || []).filter((s) => hostOf(s.path) === own) : [];
        // 自分の中からの呼び出しは、外から 1 度は呼ばれないと始まらない
        const [inner, outer] = [true, false].map((x) => all.filter((s) => s.path.some((f) => f.node === func) === x));
        const list = outer.filter((s) => runs(func, s));
        return { list: list.length && inner.length ? all.filter((s) => list.includes(s) || inner.includes(s) && runs(func, s)) : list, all: !anyCall && Boolean(name) && !saidIn(name) };
      });
    }
    // いつ呼ばれるかが、すべて分かる関数か。その名前を呼ぶ所のほかに書いていれば、分からない
    /** @param {any} func @returns {(Spot & { node: any, words: any[] })[] | null} */
    const callsOf = (func) => { const { list, all } = callsIn(func); return all ? list : null; };
    // その呼び出しのときの値で、fn の中を調べる
    /** @template T @param {any} func @param {any} s @param {() => T} fn @returns {T} */
    function called(func, s, fn) {
      const token = tokens.get(func) || { call: func };
      tokens.set(func, token);
      return assume(new Map([...taken, [token, s]]), fn);
    }
    // 関数の中で入れた値は、呼んだ所で入るものとして見る
    const spread = memo.table('putsOf', 'value');
    // readonly の変数に x=1 と書くと、bash は、その行や eval の、残りを動かさない。x=1 だけを書いたもの
    /** @type {{ at: Spot, names: string[] }[]} */
    const plains = [];
    if ([...puts.keys()].some((k) => /^lock:/.test(k))) for (const [n, at] of where) if (n.type === 'simple' && !n.words.length && n.assigns.length) { const names = n.assigns.map((/** @type {any} */ a) => (HEAD.exec(a.value) || [])[1]).filter((/** @type {any} */ x) => x && puts.has(`lock:${x}`)); if (names.length) plains.push({ at, names }); }
    const lineAt = (/** @type {Frame[]} */ path) => { for (let k = path.length - 1; k >= 0; k--) { const f = path[k]; const unit = f.kind === 'list' && units.get(f.node); if (unit) return f.at < 0 ? null : unit.from.get(f.node.items[f.at]) || null; } return null; };
    const sameUnit = (/** @type {Spot} */ a, /** @type {Spot} */ b) => { const x = lineAt(a.path); return Boolean(x) && x === lineAt(b.path); };
    // 関数の中で失敗すると、呼んだ所の、行の残りも動かない。eval や ( ) の中なら、そこまでで止まる
    // 調べている途中の仮の答えで作らないように、書いてある呼び出しを、そのまま使う
    // straight は、呼べば必ずそこまで進むか
    /** @type {{ at: Spot, from: Spot, names: string[], call: Spot | null, straight: boolean }[] | null} */
    let failing = null;
    const failures = () => {
      if (failing) return failing;
      failing = plains.map(({ at, names }) => ({ at, from: at, names, call: null, straight: true }));
      const seen = new Set();
      for (const f of failing) {
        const func = funcOf(f.at.path);
        const id = func && `${f.from.seq} ${funcs.get(func)}`;
        if (!func || seen.has(id) || f.at.path.slice(f.at.path.findIndex((x) => x.node === func)).some((x) => x.kind === 'sub' || x.kind === 'later' || units.has(x.node))) continue;
        seen.add(id);
        const inside = f.at.path.slice(f.at.path.findIndex((x) => x.node === func) + 1);
        const straight = f.straight && inside.every((x) => x.kind === 'list' ? !chained(x.node, x.at) && !x.node.items.slice(0, x.at).some((/** @type {any} */ i) => goes(i.node)) : x.node.type === 'group');
        for (const s of func.name && calls.get(func.name.value) || []) failing.push({ at: s, from: f.from, names: f.names, call: s, straight });
      }
      return failing;
    };
    // その前で、行の残りが動かなくなっていることがあるか。x=1 y=2 の x で失敗すると、y にも入らない
    const cutBy = (/** @type {Spot} */ p) => failures().some(({ at, from, names, call }) => (p.path === at.path ? !call : after(p, at) > 0 && !(call && p.via && p.via.call === call)) && inUnit(p, at) && sameRun(p, at) && names.some((x) => lockedAt(x, from)));
    // ( ) や関数の中の失敗が、そのままでは外を止めないので、p も同じ中にあるか
    const sameRun = (/** @type {Spot} */ p, /** @type {Spot} */ at) => at.path.every((f) => !/^(?:func|sub|later)$/.test(f.kind) || p.path.some((g) => g.node === f.node));
    const inUnit = (/** @type {Spot} */ p, /** @type {Spot} */ at) => { const x = lineAt(at.path); if (!x) return false; for (let k = p.path.length; k > 0; k--) if (units.has(p.path[k - 1].node) && lineAt(p.path.slice(0, k)) === x) return true; return false; };
    // 関数の中で入れた値は、呼び出しの 1 つずつを確かめる
    const cutOff = (/** @type {any} */ p) => { for (let q = p; q; q = q.via && q.via.put) if (cutBy(q)) return true; return cutBy(p.own); };
    /** @param {string} name @returns {Put[]} */
    function putsOf(name) {
      return spread.once(name, '', puts.get(name) || [], () => {
      /** @type {Put[]} */
      const out = [];
      // ファイルに書いたものは、( ) の中で呼んだ関数の中でも、外から見える
      const from = FILED.test(name) ? opened : (/** @type {Frame[]} */ path) => path;
      const add = (/** @type {Put} */ p, /** @type {any[]} */ trail) => {
        if (out.length > 400) return;
        out.push(p);
        const func = funcOf(p.path);
        const inside = p.path.slice(p.path.findIndex((f) => f.node === func) + 1);
        const flat = outOf(inside);
        const found = func && (!p.local || p.hazy) && !trail.includes(func) && !inside.some((f) => f.kind === 'sub') ? callsIn(func) : null;
        const list = found && found.all ? found.list : null;
        // trap は、入れ直す前に終わったときにも動くので、入れ直すものも残す
        const late = Boolean(list) && gone(p, p.path.length - inside.length, name);
        if (late && !traps) return;
        // 途中で return せず、{ } の中をまっすぐ進むだけなら、呼べば必ず入る
        const must = Boolean(list) && !late && !p.maybe && !backs.has(func) && flat.length === 2 && flat[0].node.type === 'group' && flat[1].kind === 'list' && !chained(flat[1].node, flat[1].at);
        // ほかからも呼ばれるかもしれない関数の中の += は、分かっている呼び出しの数だけ重なる
        for (const s of list || p.mode === 'append' && found && found.list || []) if (!p.calls || p.calls.has(s)) add({ ...p, calls: undefined, ...(p.args && /** @type {any[]} */ (list).length > 1 ? { from: (/** @type {Spot} */ u, /** @type {number} */ depth) => called(func, s, () => p.from(u, depth)) } : {}), ...(must && !p.hazy && runs(func, s) === 'sure' ? { path: from(s.path), maybe: false } : { path: [...from(s.path), { kind: 'other', node: func, at: 0 }], maybe: true }), turns: p.turns || inside.some((f) => f.kind === 'loop'), seq: s.seq + p.seq / 1e9, via: { call: s, put: p }, late: p.late || late, local: Boolean(funcOf(s.path) && (locals.get(funcOf(s.path)) || new Set()).has(name)) }, [...trail, func]);
      };
      for (const p of puts.get(name) || []) add(p, []);
      return out;
      });
    }

    // break や return で、そこから外へ抜けるものがあるか。exit なら、あとのどこにも着かないので、数えない
    const leaving = memo.table('leaves', 'text');
    /** @param {any} n @returns {boolean} */
    function leaves(n) {
      if (!n) return false;
      return leaving.keep(n, '', () => { const o = root.Jumps.out(n, (/** @type {any} */ x) => (evals.get(x) || []).filter(Boolean)); return o.loops > 0 || o.func; });
    }
    // while x; do c=a; c=b; done の c=a のように、外に出るまでに、必ず入れ直すもの。from は、path の何番目からを見るか
    /** @param {Put} p @param {number} from @param {string} name */
    function gone(p, from, name) {
      // 途中から関数の中だけの変数になるときは、外の変数には入れ直さない
      const own = ownOf(p.path);
      if (own && !p.local && locals.has(own) && /** @type {Set<string>} */ (locals.get(own)).has(name)) return false;
      for (let i = p.path.length - 1; i >= from; i--) {
        const f = p.path[i];
        if (f.kind !== 'list') continue;
        for (let j = f.at + 1; j < f.node.items.length; j++) {
          const item = f.node.items[j];
          if (leaves(item.node)) return false;
          if (!chained(f.node, j) && fillsIn(item, name)) return true;
        }
      }
      return false;
    }
    // p で入れた値が、u に届くか。sure は、必ず入れ直すもの
    /** @param {Put} p @param {Spot} u @param {string} name @returns {'' | 'may' | 'sure'} */
    function reach(p, u, name) {
      const a = p.path, b = u.path;
      if (p.late && !b.some((f) => f.kind === 'later')) return '';
      let k = 0;
      let again = false;
      let order = 0;
      for (; k < a.length && k < b.length && a[k].node === b[k].node; k++) {
        // 引数は、関数を呼ぶたびに新しくなる。前の呼び出しや、外の繰り返しで変えたものは残らない
        if (a[k].kind === 'func' && name === '@') again = false;
        else if (a[k].kind === 'loop' || a[k].kind === 'func' && !(callsOf(a[k].node) || []).length) again = true;
        if (a[k].at !== b[k].at) { order = a[k].at - b[k].at; break; }
      }
      if (!again && k && apartIn(a[k - 1].node, a[k], b[k])) return '';
      const rest = a.slice(k + (order ? 1 : 0));
      const far = b.slice(k + (order ? 1 : 0));
      // a && b & の a と b は、同じシェルで動く
      if (rest.length && far.length && rest[0].node === far[0].node) { rest.shift(); far.shift(); }
      // いつ呼ばれるか分かる関数は、呼ぶ所で見る
      if (rest.some((f) => f.kind === 'func' && callsOf(f.node)) || far.some((f) => f.kind === 'func' && (callsOf(f.node) || []).length)) return '';
      // u が関数の中なら、( ) の中から呼ばれることもある
      if (rest.some((f) => f.kind === 'sub')) return far.some((f) => f.kind === 'func') ? 'may' : '';
      // 関数の中の local は、外には届かない
      if (p.local && !p.hazy && rest.some((f) => f.node.anon) && !far.some((f) => f.kind === 'func')) return '';
      if (p.local && !p.hazy && rest.some((f) => f.kind === 'func') && !b.some((f) => f.kind === 'func')) return '';
      if (rest.some((f) => f.kind === 'func')) return !far.some((f) => f.kind === 'func') && !rest.some((f) => f.kind === 'func' && !callsOf(f.node)) && gone(p, k + (order < 0 ? 1 : 0), name) ? '' : 'may';
      // ( ) の中の trap は、( ) が終わるときまでに動く
      if (order > 0 && far.some((f, i) => f.kind === 'func' || f.kind === 'later' && !far.slice(0, i).some((g) => g.kind === 'sub'))) return 'may';
      // eval "$k" や f $k の中で k を変えても、$k を読むのは、その前
      const after = !order && !far.length && rest.length > 0;
      if (order > 0 || after || !order && apiece(p, u, k) >= 0) return again && !gone(p, k, name) ? 'may' : '';
      if (gone(p, k + (order < 0 ? 1 : 0), name)) return '';
      if (plains.length && !SET.test(name) && !sameUnit(p, u) && cutOff(p)) return 'may';
      // a=1 b=$a のように、同じコマンドの、手前で入れたもの
      if (!order && a === b && !p.maybe) return 'sure';
      if (!order && k && !p.maybe && asked(a[k - 1].node, a[k], b[k], outOf(rest))) return 'sure';
      if (!order || rest.length && outOf(rest).length || p.maybe) return 'may';
      // x && c=ls のように、動かないことがあるもの
      return certain(a[k].node, a[k].at, b[k].at) ? 'sure' : 'may';
    }
    // if x=ls; then … の中身のように、その前に必ず動いた条件の中か。rest は、条件の中での場所
    /** @param {any} node @param {Frame | undefined} x @param {Frame | undefined} y @param {Frame[]} rest */
    function asked(node, x, y, rest) {
      if (!x || !y || rest.length !== 1 || rest[0].kind !== 'list' || rest[0].at < 0) return false;
      const { node: list, at } = rest[0];
      if (node.type === 'loop') return x.node === node.cond && y.node === node.body && (node.kind === 'while' ? certain(list, at, list.items.length - 1) : !chained(list, at));
      if (node.type !== 'if') return false;
      const i = node.clauses.findIndex((/** @type {any} */ c) => c.cond === x.node), j = node.clauses.findIndex((/** @type {any} */ c) => c.cond === y.node || c.body === y.node);
      return i >= 0 && (y.node === node.otherwise || j >= i) && (j === i ? certain(list, at, list.items.length - 1) : !chained(list, at));
    }
    const bodiesOf = (/** @type {any} */ node) => (node.type === 'case' ? node.items.map((/** @type {any} */ i) => i.body) : [...node.clauses.map((/** @type {any} */ c) => c.body), node.otherwise]);
    // if と else の中や、case の別々の分かれ目のように、どちらか片方しか動かない所か
    /** @param {any} node @param {Frame | undefined} x @param {Frame | undefined} y */
    function apartIn(node, x, y) {
      if (!x || !y || x.node === y.node || !/^(?:if|case)$/.test(node.type || '')) return false;
      const bodies = bodiesOf(node);
      return bodies.includes(x.node) && bodies.includes(y.node) && !(node.type === 'case' && node.items.some((/** @type {any} */ i) => i.end_ && i.end_ !== ';;'));
    }
    // list の at 番目が、to 番目に着くまでに、必ず動くか
    /** @param {any} list @param {number} at @param {number} to */
    // eval 'x=rm' の中身は、eval を書いた所にあるのと同じ。中身が 1 つに決まる eval の中を、まっすぐ進むだけの所は除く
    /** @param {Frame[]} path @returns {Frame[]} */
    function outOf(path) {
      let k = path.length;
      while (k > 1 && path[k - 1].kind === 'list' && path[k - 1].at >= 0 && path[k - 2].kind === 'other' && (path[k - 2].node.ast || path[k - 2].node) === path[k - 1].node && single(path[k - 1].node) && !chained(path[k - 1].node, path[k - 1].at) && !(path[k - 1].at > 0 && (stoppable() || path[k - 1].node.items.slice(0, path[k - 1].at).some((/** @type {any} */ x) => goes(x.node))))) k -= 2;
      return k === path.length ? path : path.slice(0, k);
    }
    // readonly の変数に入れるとエラーになって、eval の残りだけが動かない
    const stoppable = () => [...puts.keys()].some((k) => k.startsWith('lock:'));
    const single = (/** @type {any} */ ast) => { for (const l of evals.values()) if (l.length === 1 && l[0] === ast) return true; return false; };
    function certain(list, at, to) {
      if (at < 0 || !chained(list, at)) return true;
      for (let i = at - 1; i < to; i++) if (joint(list, i) !== '&&') return false;
      return true;
    }
    // どの道を通っても、その変数に値を入れるか。if と else の両方で入れるものなど。途中で終わる道は、数えない
    const full = memo.table('fills', 'way');
    // 関数ごとの印。taken に、どの呼び出しのときの値かを入れるときに使う
    /** @type {Map<any, { call: any }>} */
    const tokens = new Map();
    // p が、通らなかったことにした道の中にあるか
    const skipped = (/** @type {Put} */ p) => taken.size > 0 && p.path.some((f, i) => { const g = p.path[i + 1]; return Boolean(g) && taken.has(f.node) && taken.get(f.node) !== g.node && bodiesOf(f.node).includes(g.node); });
    // そこから先を動かさないか。繰り返しの外の break は、何も起こさない
    // dash に builtin はないので、エラーになるだけで、先に進む
    const stops = (/** @type {any} */ n) => { const how = root.Jumps.of(n); if (how && n.words.some((/** @type {any} */ w) => w.value === 'builtin') && where.has(n) && isDash(n, /** @type {Spot} */ (where.get(n)).path)) return false; if (how && plains.length && where.has(n) && cutBy(/** @type {Spot} */ (where.get(n)))) return false; return /^[bc]/.test(how) ? (where.get(n) || { path: [] }).path.some((/** @type {Frame} */ f) => f.kind === 'loop') : how !== ''; };
    /** @param {any} n @param {string} name @returns {boolean} */
    function fills(n, name) {
      if (!n) return false;
      return full.once(n, name, false, () => {
      let out = false;
      if (taken.has(n)) out = fills(taken.get(n), name);
      else if (n.type === 'script') out = n.items.some((/** @type {any} */ item, /** @type {number} */ i) => !chained(n, i) && fillsIn(item, name));
      else if (n.type === 'simple') out = surely(n, name) || FILED.test(name) && (ran.get(n) || []).some((/** @type {any} */ x) => !x.lost && x.asts.every((/** @type {any} */ a) => !goes(a) && fills(a, name))) || evals.has(n) && /** @type {any[]} */ (evals.get(n)).every((a) => a && fills(stoppable() ? { type: 'script', items: a.items.slice(0, 1) } : a, name)) || stops(n);
      else if (n.type === 'arithcmd') out = surely(n, name);
      else if (n.type === 'group' || n.type === 'subshell' && FILED.test(name) && !goes(n.body)) out = fills(n.body, name);
      // 並びを書いた for は、必ず 1 回は動く。変数が readonly なら、エラーになって動かないこともある
      else if (n.type === 'for') out = Boolean(n.words) && n.words.some((/** @type {any} */ w) => !w.dynamic) && !(n.name && lockedAt(n.name.value, /** @type {Spot} */ (where.get(n)))) && (Boolean(n.name) && n.name.value === name || !leaves(n.body) && fills(n.body, name));
      else if (n.type === 'if') out = Boolean(n.otherwise) && fills(n.otherwise, name) && n.clauses.every((/** @type {any} */ c) => fills(c.body, name));
      else if (n.type === 'case') out = n.items.some((/** @type {any} */ i) => i.patterns.some((/** @type {any} */ p) => p.text === '*')) && n.items.every((/** @type {any} */ i) => i.end_ === ';;' && fills(i.body, name) || !i.end_ && fills(i.body, name));
      return out;
      });
    }
    // 並びの中の 1 つが、必ず入れるか。ファイルに書くものは、( ) やパイプの中のものも、外に残る
    /** @param {any} item @param {string} name @returns {boolean} */
    const fillsIn = (item, name) => (alone(item) ? fills(item.node.cmds[0], name) : FILED.test(name) && !behind.has(item) && !item.node.coproc && (item.node.cmds || []).some((/** @type {any} */ x) => !goes(x) && fills(x, name)));
    // そのコマンドが、変数に必ず値を入れるか
    function surely(/** @type {any} */ n, /** @type {string} */ name) {
      const own = sets.get(n), at = where.get(n);
      return Boolean(own && own.has(name)) && !lockedAt(name, /** @type {Spot} */ (at)) && !(plains.length && at && !SET.test(name) && cutBy(at));
    }
    const shares = (/** @type {Frame[]} */ a, /** @type {Frame[]} */ b, /** @type {string} */ kind) => b.filter((f) => f.kind === kind && a.some((g) => g.node === f.node));

    // echo などの、書いてあるとおりに出力するものが、出力する文字。分からなければ null
    // flows は、その出力が、つないだ先に届くと分かっているとき
    /** @param {any} n @param {Spot | null} u @param {number} depth @param {boolean} [flows] @returns {string[] | null} */
    function saidBy(n, u, depth, flows = false) {
      // { echo rm; } のように、1 つだけを囲んだもの
      if (/^(?:group|subshell)$/.test(n.type) && n.body && n.body.items.length === 1 && !(n.redirs || []).length && !n.always && (n.body.items[0].node.cmds || []).length === 1) return saidBy(n.body.items[0].node.cmds[0], u, depth);
      // $(< f)
      if (n.type === 'simple' && !n.words.length && !n.assigns.length && n.redirs.length === 1 && n.redirs[0].op === '<' && !n.redirs[0].fd && n.redirs[0].target) return flow && flow.opened(n.redirs[0].target) ? null : kept(n.redirs[0].target, u || where.get(n), depth);
      if (n.type !== 'simple' || !n.words.length || !flows && n.redirs.some((/** @type {any} */ r) => /^&?>/.test(r.op) && r.fd !== 2)) return null;
      const name = n.words[0].value;
      let list = n.words.slice(1);
      // bash f や bash -c '…' は、中のコマンドが出力するもの
      const own = ran.get(n);
      if (own) { const at = own.length === 1 && !own[0].lost ? own[0].asts.map((/** @type {any} */ a) => output(a, u, depth + 1)) : [null]; return tooDeep(depth) || at.includes(null) ? null : few(/** @type {string[][]} */ (at).flat(), MOST); }
      const box = boxOf(name, list);
      if (box) { const at = u || where.get(n); return at && !tooDeep(depth) ? spoken(n, box, at, depth) : null; }
      // echo / | head -1 の head は、受け取ったものを出すだけ
      const input = flow ? flow.given(n) : [];
      // tee >(bash) に渡しても、出すものは同じ
      if (flow && name === 'tee') list = list.filter((/** @type {any} */ w) => !flow.opened(w));
      // python3 -c 'print("ls")' のように、書いてある文字を出すだけのプログラム
      const told = list.some((/** @type {any} */ w) => w.dynamic) ? null : prints(name, list.map((/** @type {any} */ w) => w.value));
      if (told !== null) return [keepsEnd(name) ? told : told.replace(/\n$/, '')];
      // head f や sed 1d f のように、ファイルを読んで出すもの
      const io = inputs(name, list);
      // split で分けたものを、cat part_* でつなぐ。ほかの * は、書いていないファイルにも合うので、分からない
      if (io && io.files.some((w) => isWide(w))) {
        const at = u || where.get(n);
        const each = io.files.map((w) => (!at || !w.glob || w.quoted ? [] : globbed(w, at)));
        if (name !== 'cat' || each.some((l) => !l.length || l.some((k) => !pieces.has(k)))) return null;
        io.files = each.flat().map(wordAt);
      }
      if (io && io.files.length && !io.files.some((w) => w.value === '-' || flow && flow.opened(w)) && (name === 'cat' || io.files.length === 1)) {
        const at = u || where.get(n);
        const bys = at ? makings({ args: io.args, make: (/** @type {string[]} */ l) => through(name, l) }, at, depth) : [null];
        const got = bys.includes(null) ? [null] : io.files.map((w) => kept(w, at, depth));
        if (got.includes(null)) return null;
        const out = few(/** @type {string[][]} */ (got).reduce((a, l) => a.flatMap((x) => l.map((y) => x + y)), ['']), MOST).flatMap((t) => bys.map((/** @type {any} */ by) => by(t)));
        return out.includes(null) ? null : /** @type {string[]} */ ([...new Set(out)]);
      }
      const pass = flow && !calm(input) && !list.some((/** @type {any} */ w) => w.dynamic) ? through(name, list.map((/** @type {any} */ w) => w.value)) : null;
      const filling = (/** @type {any} */ r, /** @type {Spot | null} */ v, /** @type {number} */ d) => (r.op === '<<<' ? r.target && filled(r.target.value, r.target.dynamic, v, d) : r.body && (v ? docOf(r, v, d) : [r.body.text]));
      if (pass) {
        const got = heard(input, u || where.get(n), depth, name === 'cat' ? filling : undefined);
        const out = got && (name === 'cat' ? got : known(got, true) || [null]).map((t) => (t === null ? null : pass(t)));
        return out && !out.includes(null) ? /** @type {string[]} */ (out) : null;
      }
      if (name === 'cat') {
        // cat /dev/fd/3 や cat <(echo rm)
        const door = flow && list.length === 1 ? flow.opened(list[0]) : null;
        return door ? heard(door, u || where.get(n), depth, filling) : list.length === 1 ? kept(list[0], u || where.get(n), depth) : null;
      }
      if (!/^(?:echo|printf|print)$/.test(name)) return null;
      // print -u3 は、ほかの番号に出す
      if (name === 'print' && list.some((/** @type {any} */ w) => /^-[a-zA-Z]*u/.test(w.value))) return null;
      let rich = Boolean(n.zsh) && name !== 'printf';
      while (list.length && /^-(?:[neEr]+|-)$/.test(list[0].value)) { if (/[eEr]/.test(list[0].value)) rich = !/[Er][^e]*$/.test(list[0].value); list = list.slice(1); }
      if (name === 'printf') return printed(list, u, depth);
      const text = decoded(list.map((/** @type {any} */ w) => w.value).join(' '), rich).replace(/\\n/g, '\n');
      return u && !tooDeep(depth) && list.some((/** @type {any} */ w) => w.dynamic) ? filledIn(list, text, u, depth + 1, '') : [text];
    }
    // \x72 や \162、\u0072 を、その文字にする。printf と echo -e の書き方。\n などは、そのまま残す
    /** @param {string} t @param {boolean} rich @returns {string} */
    function decoded(t, rich) {
      if (!rich || !/\\[xuU0-7]/.test(t)) return t;
      return t.replace(/\\\\|(?:\\(?:x[\da-fA-F]{1,2}|0?[0-7]{1,3}))+|\\u[\da-fA-F]{1,4}|\\U[\da-fA-F]{1,8}/g, (m) => {
        if (m === '\\\\') return m;
        if (/^\\u/i.test(m)) { const code = parseInt(m.slice(2), 16); return code > 0 && code < 0x110000 ? safely(String.fromCodePoint(code)) : m; }
        const all = (m.match(/\\(?:x[\da-fA-F]{1,2}|0?[0-7]{1,3})/g) || []).map((x) => (x[1] === 'x' ? parseInt(x.slice(2), 16) : parseInt(x.slice(1), 8)));
        if (all.some((c) => !c || c > 255)) return m;
        // 0x80 からの値は、いくつか続けて 1 文字になる
        try { return safely(decodeURIComponent(all.map((c) => `%${c.toString(16).padStart(2, '0')}`).join(''))); } catch (_) { return m; }
      });
    }
    // できた \ が、あとでもう一度読まれないように、2 つにしておく
    const safely = (/** @type {string} */ t) => t.replace(/\\/g, '\\\\');
    // printf が出力する文字。%s だけの形は、引数がなくなるまで繰り返す
    /** @param {any[]} list @param {Spot | null} u @param {number} depth @returns {string[] | null} */
    function printed(list, u, depth, keep = false) {
      const [form, ...rest] = list;
      if (!form || /^-v/.test(form.value)) return null;
      const plainly = (/** @type {string} */ t) => decoded(t, true).replace(/\\([nt\\]|0(?!\d))/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c === '0' ? '\0' : '\\'));
      const size = (form.value.match(/%[sb]/g) || []).length;
      if (!size && !/%/.test(form.value)) return filled(plainly(form.value), form.dynamic, u, depth);
      if (form.dynamic || !size || /%(?![sb%])/.test(form.value)) return null;
      const all = rest.some((w) => w.dynamic) ? u && itemsOf(rest, u, depth, keep) : [rest.map((w) => itemOf(w.value))];
      return all && all.map((/** @type {Item[]} */ items) => {
        let out = '';
        for (let i = 0; i < Math.min(Math.max(items.length, 1), LONG); i += size) { let k = i; out += plainly(form.value).replace(/%([sb%])/g, (_, c) => (c === '%' ? '%' : items[k] ? c === 'b' ? plainly(items[k++].v) : items[k++].v : '')); }
        return out;
      });
    }
    const filled = (/** @type {string} */ text, /** @type {boolean} */ dynamic, /** @type {Spot | null} */ u, /** @type {number} */ depth) => (dynamic && u && !tooDeep(depth) ? fillAt(text, u, depth + 1, '') : [text]);
    // ヒアドキュメントの中身。印を引用符で囲んでいなければ、$x は値になり、\$ は $ に、行の終わりの \ は次の行とつながる
    /** @param {any} r @param {Spot} u @param {number} depth @returns {string[]} */
    function docOf(r, u, depth) {
      if (r.target && r.target.quoted) return [r.body.text];
      const hidden = r.body.text.replace(/\\([\n$`\\])/g, (/** @type {string} */ _, /** @type {string} */ c) => (c === '\n' ? '' : c === '$' ? '\uE100' : c === '`' ? '\uE101' : '\uE102'));
      return filled(hidden, /[$`]/.test(hidden), u, depth).map((t) => t.replace(/[\uE100-\uE102]/g, (c) => '$`\\'[c.charCodeAt(0) - 0xE100]));
    }
    /** @param {any} body @param {Spot | null} u @param {number} depth @returns {string[] | null} */
    function output(body, u, depth) {
      /** @type {string[]} */
      let list = [''];
      /** @type {any} */
      let before = null;
      if (!body || body.type !== 'script' || !body.items.length) return null;
      // $(cat < /dev/null) は空になる。端末から受け取るものは、何を打つか分からない
      if (flow && body.items.some((/** @type {any} */ i) => i.node.cmds.some((/** @type {any} */ x) => /^</.test(((x.redirs || [])[0] || { op: '' }).op) || READ.test(nameOf(x)))) && shut(flow.caught(body))) return [''];
      for (const [i, item] of body.items.entries()) {
        const cmds = item.node.cmds;
        const last = cmds && cmds[cmds.length - 1];
        const got = last && (alone(item) || cmds.length > 1 && !(item.op && item.op.text === '&') && !item.node.coproc) && !(i && chained(body, i)) ? saidBy(last, where.get(last) || u, depth) : null;
        if (!got) return null;
        list = list.flatMap((a) => got.map((b) => (a ? `${a}${before && ending(before, a)}${b}` : b)));
        before = last;
        list = few(list, MOST);
      }
      return list;
    }
    // 変数や $( ) のある言葉の値。どれかが分からなければ null
    /** @param {any} w @param {string} text @param {Spot} u @param {number} depth @returns {string[] | null} */
    function settled(w, text, u, depth) {
      if (!w.dynamic) return [text];
      if (tooDeep(depth)) return null;
      const body = onlyCommand(w.parts.filter((/** @type {any} */ p) => !(p.type === 'text' && w.assign !== undefined && /=$/.test(p.value))));
      if (body && /^["']?[$`<]/.test(text)) { const list = known(output(body, u, depth + 1)); return list && list.map((t) => t.replace(/\n+$/, '')); }
      const list = filledIn([w], text, u, depth + 1, 'hole');
      return list && list.length ? list : null;
    }
    // words の中の $( ) を出力に、変数を値に置き換えたもの。text は、words に書いてある文字。読めない書き方があれば null
    /** @param {any[]} words @param {string} text @param {Spot} u @param {number} depth @param {'' | 'hole'} how @returns {string[] | null} */
    function filledIn(words, text, u, depth, how) {
      /** @type {string[][]} */
      const outs = [];
      let from = 0;
      for (const w of words) for (const p of w.parts.flatMap((/** @type {any} */ x) => (x.type === 'double' ? x.parts : [x]))) {
        if (!/^(?:command|arith)$/.test(p.type)) continue;
        const raw = w.text.slice(p.start - w.start, p.end - w.start);
        const at = raw ? text.indexOf(raw, from) : -1;
        if (at < 0) continue;
        const sum = p.type === 'arith' ? sums(raw.replace(/^\$\(\(|\)\)$|^\$\[|\]$/g, ''), u, depth) : null;
        const list = sum ? sum.map(String) : p.type === 'command' && p.body ? known(output(p.body, u, depth)) : null;
        if (!list) vague = true;
        const mark = `\u0015${outs.length}\u0016`;
        outs.push(list ? list.map((t) => t.replace(/\n+$/, '')) : [how ? hole(raw) : raw]);
        text = text.slice(0, at) + mark + text.slice(at + raw.length);
        from = at + mark.length;
      }
      if (how && /[$`]/.test(text.replace(USES, ''))) return null;
      let all = fillAt(text, u, depth, how);
      outs.forEach((list, k) => { all = few(all.flatMap((t) => list.map((o) => t.replace(`\u0015${k}\u0016`, () => o))), MANY); });
      return all;
    }

    // 丸ごとが、出力の分からない $( ) なら、決まらないものとして、書いてあるとおりに持っておく
    /** @param {any} w @param {string} text @returns {string[] | null} */
    function unsaid(w, text) {
      if (!/^(?:\$\((?!\()[\s\S]*\)|`[^`]*`)$/.test(text) || !onlyCommand(w.parts.filter((/** @type {any} */ p) => p.type !== 'text'))) return null;
      vague = true;
      const id = hole(text);
      const body = onlyCommand(w.parts.filter((/** @type {any} */ p) => p.type !== 'text'));
      origins.set(id, (origins.get(id) || new Set()).add(body));
      return [id];
    }
    // 代入に書いた値。from は、値の始まり。分からなければ null
    /** @param {any} word @param {number} from @param {Spot} u @param {number} depth @param {boolean} tilde @returns {Value[] | null} */
    function valueOf(word, from, u, depth, tilde) {
      const array = word.parts.find((/** @type {any} */ x) => x.type === 'array');
      if (array) return itemsOf(array.words, u, depth, true);
      const list = settled(word, word.value.slice(from), u, depth) || unsaid(word, word.value.slice(from));
      return list && tilde ? list.map((t) => HOME + t.slice(1)) : list;
    }
    // 並べた言葉。"${a[@]}" は、要素の 1 つずつになる。分からなければ null。keep なら、出力の分からない $( ) も残す
    /** @param {any[]} words @param {Spot} u @param {number} depth @param {boolean} [keep] @returns {Item[][] | null} */
    function itemsOf(words, u, depth, keep) {
      /** @type {Item[][]} */
      let out = [[]];
      for (const w of widen(words)) {
        if (w.brace) return null;
        const m = /^\[(\d+)\]=/.exec(w.value);
        if (!m && /^\[[^\]]*\]\+?=/.test(w.value) || words.length > LONG) return null;
        const bare = !/^["']/.test(w.text);
        const copy = w.dynamic && USE.exec(w.value);
        /** @type {Item[][] | null} */
        let items = null;
        if (copy && copy[0] === w.value && (/^(?:@|@.*)$/.test(copy[1] || copy[4] || copy[3] || '') || bare && ALL.test(copy[1] || copy[4] || copy[3] || '')) && !tooDeep(depth)) {
          const v = valuesOf(copy, u, depth + 1);
          items = v.lost || !v.list.length ? null : v.list.map((x) => (typeof x === 'string' ? [itemOf(x)] : x.filter(Boolean)));
        } else if (!w.dynamic) {
          const text = m ? w.text.slice(m[0].length) : w.text;
          items = [[{ v: homed(text, m ? w.value.slice(m[0].length) : w.value), t: text }]];
        } else {
          const text = m ? w.value.slice(m[0].length) : w.value;
          const list = settled(w, text, u, depth) || (keep ? unsaid(w, text) : null);
          const cut = list && bare && !m && list.some((t) => /[^\w.\/-]/.test(t) || !t) ? cutters(Boolean(w.zsh), u, depth + 1) : null;
          if (cut && cut.unsure) vague = true;
          items = list && list.flatMap((t) => (bare && !m ? cut ? cut.by.map((b) => splitBy(homed(w.text, t), b).map((v) => ({ v, t: loosely(v) }))) : [[{ v: t, t: loosely(t) }]] : [[itemOf(homed(m ? w.text.slice(m[0].length) : w.text, t))]]));
        }
        if (!items) return null;
        const add = items;
        out = few(out.flatMap((a) => add.map((b) => { const c = a.slice(); if (m && +m[1] < LONG) c[+m[1] - base(u)] = b[0]; else c.push(...b); return c; })), MOST);
      }
      return out;
    }

    // 引用符のない $x の値を分ける文字。by は、その候補。zsh は、setopt shwordsplit や emulate sh をしていなければ、分けない
    /** @param {boolean} zsh @param {Spot} u @param {number} depth @param {string} [given] 決まっている文字 */
    function cutters(zsh, u, depth, given) {
      const modes = zsh ? lookAt('zsh:split', u, depth).list : ['1'];
      const ifs = given !== undefined ? { list: [given], lost: false } : asName(false, () => lookAt('IFS', u, depth));
      // IFS=${x:-:} のように、分からない値にもなるときは、分かる値と、はじめの値で分ける
      const marks = /** @type {string[]} */ (ifs.list.filter((v) => typeof v === 'string' && !/[$`\u0005]/.test(v)));
      const unsure = ifs.lost || marks.length < ifs.list.length;
      return { modes, marks, unsure, by: [...new Set(modes.flatMap((x) => (x ? [...marks, ...(unsure ? [' \t\n'] : [])] : [''])))] };
    }
    // declare -A の配列に入れる値。[名前]=値 の形か、名前と値を順に並べた形。分からない要素は飛ばす
    /** @param {any[]} words @param {Spot} u @param {number} depth @returns {Item[][] | null} */
    function mapOf(words, u, depth) {
      /** @type {Item[]} */
      const out = [];
      const named = words.map((w) => /^\[([^\]]*)\]=([\s\S]*)$/.exec(w.value));
      if (words.length > LONG || !named.every(Boolean) && (named.some(Boolean) || words.some((w) => w.dynamic))) return null;
      if (!named[0]) for (let k = 0; k < words.length; k += 2) out[keyOf(words[k].value)] = itemOf(words[k + 1] ? words[k + 1].value : '');
      else for (const [k, m] of named.entries()) {
        const got = m && !/[$`]/.test(m[1]) ? settled(words[k], m[2], u, depth) : null;
        if (m && got && got.length === 1) out[keyOf(m[1])] = itemOf(got[0]); else vague = true;
      }
      return [out];
    }

    // 計算した結果。読めない計算でも、入るのは数だけ
    /** @param {string} text @param {Spot} u @param {number} depth @returns {string[]} */
    function worked(text, u, depth) {
      if (/^-?(?:0|[1-9]\d{0,14})$/.test(text)) return [text];
      const list = !text.trim() ? [0] : /[\u0005$`]/.test(text) ? null : sums(text, u, depth);
      if (!list || !list.length) { vague = true; return ['0']; }
      return list.map(String);
    }
    // declare -i を付けたあとか
    /** @param {string} name @param {Spot} u @returns {'' | 'may' | 'sure'} */
    function intAt(name, u) {
      const v = lookAt(`int:${name}`, u, 0);
      return !v.list.includes('1') ? '' : v.lost || v.list.length > 1 ? 'may' : 'sure';
    }

    // 今の候補に、p で入れる値を加える
    /** @param {Values} now @param {Put} p @param {boolean} must @param {boolean} turns @param {Spot} u @param {number} depth @param {boolean} arrays @param {number} most @param {((t: Value) => boolean) | null} [again] 着くまでに入れ直すか @returns {Values} */
    function apply(now, p, must, turns, u, depth, arrays, most, again = null) {
      const before = vague;
      vague = false;
      // ファイルの中身は、どこから読んでも同じになるように、変数の中の変数とは別に、深さを数える
      const read = p.file && !spun() ? hop(() => p.from(p.own, 1)) : p.from(p.own, depth);
      const how = p.int && read && !p.wipe && !p.bare && p.mode !== 'shift' ? intAt(p.int, p) : '';
      // declare -i の変数には、計算した結果が入る
      const got = how ? [...how === 'may' ? /** @type {Value[]} */ (read) : [], .../** @type {Value[]} */ (read).flatMap((x) => (typeof x === 'string' ? worked(x, p.own, depth) : [Object.assign([], x, ...x.map((i, k) => (i ? { [k]: itemOf(worked(i.v, p.own, depth)[0]) } : {})))]))] : read;
      const loose = vague;
      vague = before;
      /** @type {Value[]} */
      let list = [];
      let lost = !got || loose;
      // 読めない計算なら、値は決まらない
      const sum = (/** @type {string} */ a, /** @type {string} */ b) => { const was = vague; vague = false; const [n] = worked(`${a || 0} + (${b})`, p.own, depth); lost = lost || vague; vague = was; return n; };
      if (got && p.wipe && p.mode === 'set') list = [arrays ? [] : ''];
      else if (got) {
        // 配列に a=x と書くと、はじめの要素だけが変わる
        const item = p.mode === 'item' || p.mode === 'set' && arrays && !p.array && !p.local && got.every((x) => typeof x === 'string') && now.list.some((x) => typeof x !== 'string');
        if (p.mode === 'set' && !item) list = again && !lost ? /** @type {Value[]} */ (got).filter((t) => !again(t)) : got;
        else {
          // 繰り返しの中の += と shift は、何回動くか分からない
          if (turns && (p.mode === 'append' || p.mode === 'shift' || p.more || /#/.test(p.index || '') || p.wipe && /^\s*-/.test(p.index || ''))) lost = true;
          for (const a of now.list) for (const b of got) {
            if (p.mode === 'shift') { if (typeof a !== 'string') list.push(a.slice(Number(b))); } else if (item) {
              const c = typeof a === 'string' ? a ? [itemOf(a)] : [] : Object.assign([], a);
              const found = p.index === null ? [p.map ? keyOf('0') : 0] : keysOf(p.index, c, p.own, depth, p.map);
              // どの要素か分からないときは、書いてあるとおりの名前の、別の要素に入れておく
              const sure = found && found.length === 1 && found[0] >= 0 && found[0] <= LONG;
              if (!sure) lost = true;
              const k = sure ? found[0] : LONG + keyOf(p.index || '');
              if (p.wipe) { delete c[k]; while (c.length && !c[c.length - 1]) c.length--; } else { const had = p.more && c[k] ? c[k].v : ''; const add = typeof b === 'string' ? b : ''; c[k] = itemOf(how && p.more ? sum(had, add) : had + add); }
              list.push(c);
            } else if (typeof a === 'string' && typeof b === 'string') { if (how !== 'sure') list.push(p.file && b ? unsee(a) + b : a + b); if (how) list.push(/^-?\d+$/.test(b) ? sum(a, b) : a + b); }
            else if (typeof b === 'string') { const c = /** @type {Item[]} */ (a).slice(); c[0] = itemOf((c[0] ? c[0].v : '') + b); list.push(c); } else if (p.map) list.push(Object.assign(typeof a === 'string' ? [] : a.slice(), b)); else list.push([...(typeof a === 'string' ? a ? [itemOf(a)] : [] : a), ...b]);
          }
          lost = lost || now.lost;
        }
      }
      /** @type {Value[]} */
      const out = must ? [] : now.list.slice();
      list.forEach(adding(out));
      return { list: out.slice(0, most), lost: lost || !must && now.lost || out.length > most, fed: (got && !loose ? '' : p.read()) || (must ? '' : now.fed) };
    }

    // 変数の名前から、その値のもとになる変数の名前も集める
    const namesIn = (/** @type {string} */ text) => [...text.matchAll(/\$\{?[#!]?([A-Za-z_]\w*|[\d@*])/g)].map((m) => (/^\w*[A-Za-z_]/.test(m[1]) ? m[1] : '@'));
    const sourcesOf = (/** @type {string[]} */ names) => {
      const out = new Set(names);
      for (const name of out) if (out.size < 30) for (const x of usedBy(name)) out.add(x);
      return out;
    };
    const roots = memo.table('rootsOf', 'text');
    const rootsOf = (/** @type {string} */ name) => roots.keep(name, '', () => sourcesOf([name]));
    // 関数に渡す引数に出てくる変数
    const passedOn = () => [...funcs.keys()].flatMap((f) => (f.name && calls.get(f.name.value) || []).flatMap((s) => s.words.slice(1).flatMap((/** @type {any} */ w) => (w.dynamic ? namesIn(w.value) : []))));
    const uses = memo.table('usedBy', 'text');
    /** @returns {Set<string>} */
    const usedBy = (/** @type {string} */ name) => uses.keep(name, '', () => new Set([...(puts.get(name) || []).flatMap((p) => [].concat(p.head || []).flatMap((/** @type {any} */ w) => namesIn(w.value || ''))), ...(name === '@' ? passedOn() : [])]));
    // ---- 条件で絞る ----
    let facts = 0;
    const factsAt = memo.table('factsOf', 'value');
    // [ -n "$x" ] || exit 1 や、if [ -z "$x" ]; then exit 1; fi のある所
    const exits = memo.table('exitsOf', 'way');
    const ends = (/** @type {any} */ item) => alone(item) && item.node.cmds[0].type !== 'loop' && fills(item.node.cmds[0], '\u0000');
    /** @param {any} node @returns {number[]} */
    function exitsOf(node) {
      return exits.keep(node, '', () => {
      const link = (/** @type {number} */ k) => /^(?:&&|\|\|)$/.test(joint(node, k));
      /** @type {number[]} */
      const out = [];
      node.items.forEach((/** @type {any} */ x, /** @type {number} */ j) => {
        if (chained(node, j)) return;
        if (link(j) ? node.items[j + 1] && !link(j + 1) && ends(node.items[j + 1]) : alone(x) && x.node.cmds[0].type === 'if' && fills(x.node.cmds[0].clauses[0].body, '\u0000')) out.push(j);
      });
      return out;
      });
    }
    // [ "$x" = "$y" ] の $y の値。調べる間に、また別の条件の値が要るときは、そこは読まない
    /** @param {any} n */
    const readAt = (n) => (/** @type {any} */ w) => {
      const at = where.get(n);
      if (!at || reading) return null;
      const kept = vague;
      vague = false;
      try {
        const got = posed({ taken: NOWHERE, limits: [], naming: false, reading: true }, () => filledIn([w], w.value, at, 0, 'hole')) || [];
        return vague || !got.length || got.length > MOST || got.some((t) => t.includes('\u0005')) ? null : got;
      } finally { vague = kept; }
    };
    // zsh の @(…) を、ksh と同じに読む設定か
    const kshAt = (/** @type {any} */ n) => () => { const at = where.get(n); return at ? lookAt('zsh:ksh', at, 0).list.map(String) : ['1', '']; };
    // その変数と比べている値。書いてある所ごと
    // その [ ] や [[ ]] から分かること
    const tested = memo.table('testAt', 'value');
    const testAt = (/** @type {any} */ n) => tested.keep(n, '', () => testOf(n, readAt(n), kshAt(n)));
    // 比べる相手がすべて分かっていて、いつも同じ答えになる条件か。分からなければ null
    const fates = memo.table('fate', 'value');
    /** @param {any} n @returns {boolean | null} */
    const fateOf = (n) => fates.keep(n, '', () => {
      const at = where.get(n);
      if (!at || (n.type === 'cond' || n.words.some((/** @type {any} */ w) => !w.quoted && w.text === '==')) && isDash(n, at.path)) return null;
      return root.Guards.fate(n, hidden() ? undefined : readAt(n));
    });
    // case で比べる言葉の値がすべて分かるとき、動く中身の並び。分からなければ null
    /** @param {any} n @returns {any[][] | null} */
    const routesOf = (n) => {
      if (!n.word || n.word.dynamic && hidden() || /^~/.test(n.word.text)) return null;
      const read = readAt(n), all = n.word.dynamic ? read(n.word) : [n.word.value];
      /** @type {any[][]} */
      const out = [];
      for (const t of all || []) { const l = branches(n, t, read, kshAt(n), true); if (!l) return null; out.push(...l); }
      return all && out;
    };
    // for ((i=0; i<0; i++)) のように、書いてある数だけで、はじめから成り立たないと分かる計算か
    /** @param {string} expr */
    const zero = (expr) => {
      const NUM = '-?(?:0|[1-9]\\d{0,14})';
      const m = new RegExp(`^(?:\\s*(\\w+)\\s*=\\s*(${NUM})|[^;]*?)\\s*;\\s*(?:(0)|\\$?(\\w+|-\\d+)\\s*(<=|>=|<|>|!=|==)\\s*(${NUM}))\\s*;[^;]*$`).exec(expr);
      if (!m) return false;
      if (m[3]) return true;
      const a = m[4] === m[1] ? m[2] : new RegExp(`^${NUM}$`).test(m[4]) ? m[4] : null, x = Number(a), y = Number(m[6]);
      return a !== null && !({ '<': x < y, '<=': x <= y, '>': x > y, '>=': x >= y, '!=': x !== y, '==': x === y })[/** @type {'<'} */ (m[5])];
    };
    // ((0)) や ((1 < 2)) のように、書いてある数だけで、いつも同じ答えになる計算か。分からなければ null
    /** @param {any} n @returns {boolean | null} */
    const sumOf = (n) => {
      const at = where.get(n);
      if (!/^[\d\s()+\-*\/%<>=!&|]+$/.test(n.text) || /(?<![<>=!])=(?!=)|\b0\d/.test(n.text) || !at || isDash(n, at.path)) return null;
      const got = sums(n.text, at, 0);
      return got && got.length === 1 ? Number(got[0]) !== 0 : null;
    };
    // for i in; do … や、空の $y を並べた for のように、中が 1 回も動かないか
    /** @param {any} n */
    const still = (n) => (n.type === 'cfor' ? zero(n.expr || '')
      : n.type === 'for' && Boolean(n.words) && n.words.every((/** @type {any} */ w) => { if (!w.dynamic || /["']/.test(w.text) || hidden()) return false; const l = readAt(n)(w); return Boolean(l) && /** @type {string[]} */ (l).every((t) => !t); }));
    const askers = memo.table('askers', 'text');
    /** @returns {Map<string, Set<any>>} */
    const askedBy = () => askers.keep('', '', () => {
      const all = new Map();
      for (const n of where.keys()) if (n.type === 'case' || isTest(n)) for (const id of new Set((n.type === 'case' ? [n.word] : n.words).flatMap((/** @type {any} */ w) => (w && w.dynamic ? namesIn(w.value) : [])))) all.set(id, (all.get(id) || new Set()).add(n));
      return all;
    });
    const compares = memo.table('comparesOf', 'value');
    /** @param {string} name @returns {{ node: any, at: Spot, fact: any }[]} */
    const comparesOf = (name) => compares.keep(name, 'all', () => [...askedBy().get(name) || []].flatMap((n) => {
        /** @type {any[]} */
        const list = compares.keep(n, '', () => compared(n, readAt(n), kshAt(n)));
        const at = /** @type {Spot} */ (where.get(n));
        return list.filter((f) => f.name === name && !f.count && !f.element).map((fact) => ({ node: n, at, fact }));
      }));
    // 値の分からない変数が、もし t だったら、そこから先でどう進むか。t が null なら、比べているどの値でもないとき。
    // done は、必ず値を入れ直すか、そこで終わるか。st は、成功したか。分からなければ null
    /** @typedef {{ done: boolean, st: boolean | null }} Went */
    const went = memo.table('went', 'way');
    const UNCLEAR = new Error('unclear');
    /** index は、$1 なら 0 @param {string} name @param {string | null} t @param {number} index */
    const walker = (name, t, index) => {
      const key = `${name} ${index} ${t === null ? '' : `=${t}`}`;
      const DONE = { done: true, st: null }, DULL = { done: false, st: null };
      const tests = askedBy().get(name) || new Set();
      // break などで途中から抜けるものは、どこへ進むか追わない
      const filled = (/** @type {any} */ n) => { if (leaves(n)) { if (inward) return false; throw UNCLEAR; } return !vain(n) && fills(n, name); };
      // bash では、関数の外の return はエラーになるだけで、先に進む
      const vain = (/** @type {any} */ n) => { const at = where.get(n); return !n.zsh && !(at && funcOf(at.path)) && root.Jumps.out(n, inner).func; };
      // 着く所のある繰り返しの中に入っていくときは、手前の break や return で、そこには着かなくなる。外へ出ていくときは、行き先が変わる
      let inward = false;
      const mark = () => (inward ? `${key} <` : key);
      // 途中で抜けることのある繰り返し。中のものを、すべて動かすとは限らない
      const broken = (/** @type {any} */ n) => root.Jumps.out(n.body, inner).loops > 0;
      const inner = (/** @type {any} */ x) => (evals.get(x) || []).filter(Boolean);
      /** @param {any} n @returns {Went} */
      const exec = (n) => {
        // ほかの変数だけの条件と代入は、覚えるまでもない
        if (n.type === 'cond' || n.type === 'simple') { if (isTest(n) ? !tests.has(n) && fateOf(n) === null : !n.words.length && !taken.has(n) && !n.assigns.some((/** @type {any} */ a) => a.value.startsWith(name))) return DULL; }
        return went.keep(n, mark(), () => step(n));
      };
      /** @param {any} n @returns {Went} */
      const step = (n) => {
        if (taken.has(n)) { const to = taken.get(n); return to ? every(to) : { done: false, st: null }; }
        if (isTest(n)) {
          // dash の [[ ]] は、エラーになる
          const at = where.get(n);
          if (!at || (n.type === 'cond' || n.words.some((/** @type {any} */ w) => !w.quoted && w.text === '==')) && isDash(n, at.path)) return { done: false, st: null };
          if (!tests.has(n)) return { done: false, st: fateOf(n) };
          const both = testAt(n);
          const breaks = (/** @type {any[]} */ l) => l.some((f) => f.name === name && f.index === index && !f.count && !f.element && (t === null ? Boolean(f.only) : !f.ok(t)));
          return { done: false, st: breaks(both.yes) ? false : breaks(both.no) ? true : null };
        }
        if (n.type === 'simple') {
          const word = n.words.length ? n.words[0].value : '';
          if (!inward && root.Jumps.of(n) !== 'return' && leaves(n)) throw UNCLEAR;
          if (vain(n)) return { done: false, st: null };
          if (fills(n, name) || name === '@' && /^(?:set|shift)$/.test(word)) return DONE;
          const inner = evals.get(n);
          if (inner && inner.length === 1 && inner[0] && !stoppable()) return every(inner[0]);
          return { done: false, st: /^(?::|true|echo)$/.test(word) ? true : word === 'false' ? false : null };
        }
        if (n.type === 'arithcmd') return { done: filled(n), st: sumOf(n) };
        if (n.type === 'if') return choose(n, 0);
        if (n.type === 'group') return every(n.body);
        if (n.type === 'subshell') return { done: filled(n), st: null };
        if (n.type === 'case') {
          const l = useIn(n) ? branches(n, t, readAt(n), kshAt(n)) : routesOf(n);
          return { done: l ? l.every((x) => x.some((b) => every(b).done)) : filled(n), st: null };
        }
        if (n.type === 'loop') {
          const c = every(n.cond);
          if (c.done) return c;
          return { done: c.st === (n.kind === 'while') && !broken(n) && every(n.body).done, st: null };
        }
        if ((n.type === 'for' || n.type === 'cfor') && still(n)) return DULL;
        if (n.type === 'for') return { done: Boolean(n.words) && n.words.some((/** @type {any} */ w) => !w.dynamic) && !(n.name && lockedAt(n.name.value, /** @type {Spot} */ (where.get(n)))) && (Boolean(n.name) && n.name.value === name || !broken(n) && every(n.body).done), st: null };
        return { done: filled(n), st: null };
      };
      // case の変数が、調べているものか
      const useIn = (/** @type {any} */ n) => Boolean(n.word) && (name === '@' ? n.word.value.replace(/[{}]/g, '') === `$${index + 1}` : namesIn(n.word.value).join() === name);
      // list の from 番目から to 番目の手前まで。st は、from の手前が成功したか
      /** @param {any} list @param {number} from @param {number} to @param {boolean | null} st @returns {Went} */
      const run = (list, from, to, st) => {
        const all = went.of(list), id = `${mark()} ${from} ${st}`;
        /** @type {(boolean | null)[]} ran[i] は、from から i 個を済ませたあとの st */
        const ran = all.get(id) || [st];
        all.set(id, ran);
        let firm = true;
        let k = Math.max(from, Math.min(to, from + ran.length - 1));
        st = ran[k - from];
        for (; k < to; k++) {
          if (firm) ran[k - from] = st;
          const op = k > 0 ? joint(list, k - 1) : '';
          const goes = op === '&&' ? st : op === '||' ? st === null ? null : !st : true;
          if (goes === false) continue;
          const item = list.items[k];
          const one = memo.firmly(() => (alone(item) ? exec(item.node.cmds[0]) : { done: FILED.test(name) && fillsIn(item, name), st: null })), got = one.v;
          firm = firm && one.firm;
          const own = got.st !== null && item.node.negated ? !got.st : got.st;
          if (got.done && goes) return DONE;
          // 動かなかったときの成否は、手前のもの
          const rest = op === '||';
          st = got.done ? rest : goes ? own : own === rest ? rest : null;
        }
        if (firm && to >= from) ran[to - from] = st;
        return { done: false, st };
      };
      const every = (/** @type {any} */ list) => (list ? run(list, 0, list.items.length, true) : { done: false, st: null });
      // if の、k 番目の条件から先。st は、k 番目の条件が、もう済んでいるときの成否
      /** @param {any} n @param {number} k @param {boolean | null} [st] @returns {Went} */
      const choose = (n, k, st) => {
        for (let i = k; i < n.clauses.length; i++) {
          if (i > k || st === undefined) { const c = every(n.clauses[i].cond); if (c.done) return c; st = c.st; }
          if (st === false) continue;
          const b = every(n.clauses[i].body);
          if (st) return b;
          if (!b.done) return { done: false, st: null };
        }
        return n.otherwise ? every(n.otherwise) : { done: false, st: null };
      };
      // path の k 番目の中に入って、最後まで進む。途中で入れ直すか、着かないなら true
      /** @param {Frame[]} path @param {number} k @returns {boolean} */
      const enter = (path, k) => {
        inward = true;
        try { return entered(path, k); } finally { inward = false; }
      };
      /** @param {Frame[]} path @param {number} k @returns {boolean} */
      const entered = (path, k) => {
        for (let i = k; i < path.length; i++) {
          const { node, at, kind } = path[i], next = path[i + 1] && path[i + 1].node;
          if (kind === 'func' || kind === 'later' || hosts.has(node)) throw UNCLEAR;
          if (kind === 'list') { const r = run(node, 0, Math.max(at, 0), true); if (r.done || off(node, at, r.st)) return true; } else if (next && into(node, next, 0)) return true;
        }
        return false;
      };
      // つないだ手前の成否から、at 番目が動かないと分かるか
      const off = (/** @type {any} */ list, /** @type {number} */ at, /** @type {boolean | null} */ st) => { const op = at > 0 ? joint(list, at - 1) : ''; return op === '&&' ? st === false : op === '||' ? st === true : false; };
      // node の中の next に入るまで。k は、if の何番目の条件からか。st は、k 番目の条件が済んでいるときの成否
      /** @param {any} node @param {any} next @param {number} k @param {boolean | null} [st] @returns {boolean} */
      const into = (node, next, k, st) => {
        if (node.type === 'if') {
          for (let i = k; i < node.clauses.length; i++) {
            const c = node.clauses[i];
            if (c.cond === next) return false;
            if (i > k || st === undefined) { const r = every(c.cond); if (r.done) return true; st = r.st; }
            if (c.body === next) return st === false;
            if (st) return true;
          }
        } else if (node.type === 'loop' && node.body === next) {
          if (st === undefined) { const r = every(node.cond); if (r.done) return true; st = r.st; }
          return st === (node.kind !== 'while');
        } else if ((node.type === 'for' || node.type === 'cfor') && node.body === next) {
          return still(node);
        } else if (node.type === 'case') {
          // ;& で続いてくる道では、手前の中身も動く
          const l = useIn(node) ? branches(node, t, readAt(node), kshAt(node)) : routesOf(node);
          return Boolean(l) && !(/** @type {any[][]} */ (l).some((x) => x.includes(next) && !x.slice(0, x.indexOf(next)).some((b) => every(b).done)));
        }
        return false;
      };
      // s（null なら、はじめ）の値が t だったとき、u に着くまでに、必ず入れ直すか、着かないか。はっきりしなければ false
      /** @param {Spot | null} s @param {Spot} u @returns {boolean} */
      return (s, u) => {
        const b = u.path;
        try {
          if (!s) { let k = b.length; while (k > 0 && b[k - 1].kind !== 'func' && !hosts.has(b[k - 1].node)) k--; return enter(b, k); }
          const a = s.path;
          // trap は、途中で終わったときにも動く
          if (b.some((f) => f.kind === 'later' && !a.some((g) => g.node === f.node))) return false;
          let k = 0;
          while (k < a.length && k < b.length && a[k].node === b[k].node && a[k].at === b[k].at) k++;
          if (k === a.length || k === b.length) return false;
          const shared = a[k].node === b[k].node;
          /** @type {boolean | null} */
          let st = null;
          const flip = (/** @type {Frame} */ f) => { const item = f.node.items[f.at]; return !item || !alone(item) || st === null ? null : item.node.negated ? !st : st; };
          for (let i = a.length - 1; i >= k + (shared ? 1 : 0); i--) {
            const f = a[i];
            if (/^(?:func|later|sub)$/.test(f.kind) || hosts.has(f.node)) return false;
            if (f.kind === 'loop') st = null;
            if (f.kind !== 'list') continue;
            if (i < a.length - 1) st = flip(f);
            const r = run(f.node, f.at + 1, f.node.items.length, st);
            if (r.done) return true;
            st = r.st;
            const up = i > 0 ? a[i - 1].node : null;
            // ;& で終わる枝は、次の枝の中身も続けて動く
            if (up && up.type === 'case' && i > k) for (let j = up.items.findIndex((/** @type {any} */ x) => x.body === f.node); j >= 0 && up.items[j].end_ === ';&' && up.items[j + 1]; j++) if (every(up.items[j + 1].body).done) return true;
            const c = up && up.type === 'if' ? up.clauses.findIndex((/** @type {any} */ x) => x.cond === f.node) : -1;
            if (i === k) {
              // if や while の条件から、その中身へ
              if (!up || !(c >= 0 || up.type === 'loop' && up.cond === f.node)) return false;
              if (into(up, b[k].node, Math.max(c, 0), st)) return true;
            } else if (c >= 0) { const w = choose(up, c, st); if (w.done) return true; st = w.st; }
          }
          if (!shared) return enter(b, k);
          if (a[k].kind !== 'list' || a[k].at > b[k].at) return false;
          if (a.length > k + 1) st = flip(a[k]);
          const r = run(a[k].node, a[k].at + 1, b[k].at, st);
          return r.done || off(b[k].node, b[k].at, r.st) || enter(b, k + 1);
        } catch (e) { if (e !== UNCLEAR) throw e; return false; }
      };
    };
    // [ $x = rm ] || x=ls のあとの $x のように、入れ直さなかった道に残る値を足す。from は、値の分からない代入。null は、はじめの値
    /** @param {string} name @param {Spot} u @param {(Put | null)[]} from @param {Values} out @param {number} [index] @returns {Values} */
    function settledBy(name, u, from, out, index = 0) {
      // 比べている値でなくても残る道があれば、何も分からない。比べる所を 1 つずつ見る前に、先に調べる
      const others = walker(name, null, index);
      const open = from.some((p) => !others(p, u));
      if (open && !naming) return out;
      const near = comparesOf(name).filter(({ at, fact }) => fact.index === index && funcOf(at.path) === funcOf(u.path) && hostOf(at.path) === hostOf(u.path) && (after(at, u) < 0 || shares(at.path, u.path, 'loop').length > 0));
      if (!near.length && !naming) return out;
      const asked = [...new Set(near.flatMap(({ fact }) => fact.only || []))];
      const stay = (/** @type {string | null} */ t) => { const w = walker(name, t, index); return from.filter((p) => !w(p, u)); };
      if (near.length && !open) {
        // 比べているどの値でもなければ、必ず入れ直す。残るのは、比べている値だけ
        const facts = factsOf(u).filter((f) => f.name === name && f.index === index && !f.count && !f.element && same(name, f.at, u));
        const list = [...new Set([...out.list, ...asked.filter((t) => facts.every((f) => f.ok(t)) && stay(t).length)])];
        return list.length ? { ...out, list, lost: false } : out;
      }
      if (!naming) return out;
      const facts = factsOf(u).filter((f) => f.name === name && f.index === index && !f.count && !f.element && same(name, f.at, u));
      const more = near.flatMap(({ at, fact }) => (fact.only || guess([fact])).filter((/** @type {string} */ t) => root.CommandDict.COMMANDS.has(t.split(/\s/)[0]) && facts.every((f) => f.ok(t)) && stay(t).some((p) => !p || after(at, p) > 0 || after(p, u) >= 0 && shares(at.path, p.path, 'loop').length > 0)));
      return { ...out, list: [...new Set([...out.list, ...more, ...guess(facts)])] };
    }
    // その所に着くまでに、成り立ったと分かる条件。関数と、別のシェルの中では、その中に書いたものだけ
    /** @param {Spot} u @returns {any[]} */
    function factsOf(u) {
      return factsAt.keep(u.path, '', () => {
      const read = readAt;
      /** @type {any[]} */
      const out = [];
      const add = (/** @type {any[]} */ list, /** @type {any} */ node) => { for (const f of list) { const at = where.get(f.on || node); if (at) out.push({ ...f, at, id: ++facts }); } };
      // dash では [[ ]] と [ a == b ] がエラーになって、いつも成り立たない。成り立たなかったときの値は、決められない
      const unsure = (/** @type {any} */ n) => n.type === 'cond' || n.type === 'simple' && n.words.some((/** @type {any} */ w) => !w.quoted && w.text === '==');
      // その文だけなら、条件のコマンド。! を付けると、逆になる
      const test = (/** @type {any} */ item, /** @type {boolean} */ yes) => { if (!alone(item)) return; const [n] = item.node.cmds; const t = testAt(n); const held = yes !== item.node.negated; if (held || !(unsure(n) && isDash(n, u.path))) add(held ? t.yes : t.no, n); };
      // from から to までが [ ] や [[ ]] だけなら、まとめて読む。a || b で、どちらも同じ変数の条件なら、値はそのどちらかになる
      const tests = (/** @type {any} */ list, /** @type {number} */ from, /** @type {number} */ to) => {
        if (to <= from) return null;
        // dash は、[[ a && b ]] を [[ a と b ]] の 2 つに分けて読むので、前後のつながりも変わる
        const cut = (/** @type {any} */ item) => item.node.cmds.some((/** @type {any} */ n) => n.type === 'cond' && n.words.some((/** @type {any} */ w) => /^(?:&&|\|\|)$/.test(w.text)) && isDash(n, u.path));
        if (list.items.slice(from, to + 1).some(cut)) return nothing();
        let all = nothing();
        for (let k = from; k <= to; k++) {
          const item = list.items[k];
          if (!alone(item) || !isTest(item.node.cmds[0])) return null;
          const [n] = item.node.cmds;
          const on = (/** @type {any[]} */ l) => l.map((f) => ({ ...f, on: n }));
          const t = testAt(n);
          const both = { yes: on(t.yes), no: unsure(n) && isDash(n, u.path) ? [] : on(t.no) };
          const one = item.node.negated ? swap(both) : both;
          all = k === from ? one : joint(list, k - 1) === '&&' ? and(all, one) : or(all, one);
        }
        return all;
      };
      // a && b && c が、成り立ったときと、成り立たなかったとき
      const told = (/** @type {any} */ list, /** @type {boolean} */ yes) => {
        if (!list || !list.items.length) return;
        let k = list.items.length - 1;
        let first = k;
        while (first > 0 && chained(list, first)) first--;
        const both = tests(list, first, k);
        if (both) { add(yes ? both.yes : both.no, null); return; }
        // a || b は、どちらが成り立ったのか分からない
        if (yes) { if (joint(list, k - 1) === '||') return; for (test(list.items[k], true); k > 0 && joint(list, k - 1) === '&&'; k--) if (k < 2 || joint(list, k - 2) !== '||') test(list.items[k - 1], true); } else if (!chained(list, k)) test(list.items[k], false); else for (; k >= 0 && (k === list.items.length - 1 || joint(list, k) === '||'); k--) if (!chained(list, k) || joint(list, k - 1) === '||') test(list.items[k], false);
      };
      let from = 0;
      u.path.forEach((f, k) => { if (f.kind === 'func' || hosts.has(f.node)) from = k; });
      for (let k = from; k < u.path.length; k++) {
        const { node, at, kind } = u.path[k];
        const next = u.path[k + 1] && u.path[k + 1].node;
        if (node.type === 'if') {
          const i = node.clauses.findIndex((/** @type {any} */ c) => c.body === next || c.cond === next);
          node.clauses.forEach((/** @type {any} */ c, /** @type {number} */ j) => { if (i < 0 ? next === node.otherwise : j < i) told(c.cond, false); else if (j === i && c.body === next) told(c.cond, true); });
        } else if (node.type === 'loop' && node.body === next) told(node.cond, node.kind === 'while');
        else if (node.type === 'case' && where.has(node)) add(inCase(node, next, read(node), kshAt(node)), node);
        else if (kind === 'list' && at > 0) {
          const { items } = node;
          let i = at;
          let first = at;
          while (first > 0 && chained(node, first)) first--;
          const both = tests(node, first, at - 1);
          if (both) { add(joint(node, at - 1) === '&&' ? both.yes : both.no, null); i = first; }
          if (!both) for (; i > 0 && joint(node, i - 1) === '&&'; i--) if (i < 2 || joint(node, i - 2) !== '||') test(items[i - 1], true);
          if (i === at && !both) for (; i > 0 && joint(node, i - 1) === '||'; i--) if (!chained(node, i - 1) || joint(node, i - 2) === '||') test(items[i - 1], false);
          while (i > 0 && chained(node, i)) i--;
          for (const j of exitsOf(node)) {
            if (j >= i) break;
            const op = joint(node, j);
            if (/^(?:&&|\|\|)$/.test(op)) test(items[j], op === '||'); else for (const c of items[j].node.cmds[0].clauses) { if (!fills(c.body, '\u0000')) break; told(c.cond, false); }
          }
        }
      }
      return out;
      });
    }
    // w のときの値が、あとの u まで変わらないか。はっきりしなければ false
    const sames = memo.table('same', 'value');
    /** @param {string} name @param {Spot} w @param {Spot} u @returns {boolean} */
    function same(name, w, u) {
      return sames.once(u.path, `${name} ${w.seq} ${u.seq}`, false, () => freely(() => stays(name, w, u))); // どの道を通ったことにしていても、同じ答えにする
    }
    /** @param {string} name @param {Spot} w @param {Spot} u */
    function stays(name, w, u) {
      const func = funcOf(u.path);
      if (name === '@' && funcOf(w.path) !== func) return false;
      return putsOf(name).every((q) => {
        if (!q.seq || q.host || name === '@' && funcOf(q.path) !== func || !reach(q, u, name)) return true;
        if (q.path.some((f) => f.kind === 'func' && !u.path.some((g) => g.node === f.node))) return false;
        // 繰り返しの中の w から見て前にあっても、u に着くまでの、次の回でまた動く
        if (after(q, w) <= 0) return !shares(q.path, w.path, 'loop').some((f) => !u.path.some((g) => g.node === f.node));
        // あとで動く trap の中では、後ろに書いた代入も済んでいる
        if (after(q, u) >= 0 && u.path.some((g) => g.kind === 'later' && !q.path.some((f) => f.node === g.node))) return false;
        // 繰り返しで戻ってきても、条件をもう一度確かめるなら、変わらない
        return after(q, u) >= 0 && !['loop', 'func'].some((kind) => shares(q.path, u.path, kind).some((f) => !w.path.some((g) => g.node === f.node)));
      });
    }
    // 絞ることのできる名前か
    const narrow = (/** @type {string} */ name) => name === '@' || VAR.test(name) || FILED.test(name);
    // 条件で比べる文字。$1 なら 1 つ目の引数、$# なら引数の数
    const elementOf = (/** @type {any} */ f, /** @type {Value} */ x) => (f.count ? String(typeof x === 'string' ? 1 : x.length) : typeof x === 'string' ? f.index ? '' : x : (x[f.index] || { v: '' }).v);
    // 値を変えるかもしれないのに、中身の読めないものがあるか。あれば、値と条件が合わなくても、条件のほうを信じる
    const unseen = memo.table('hidden', 'text');
    const hidden = () => unseen.keep('', '', () => commands.some((/** @type {any} */ c) => { const i = c.info; return /^(?:source|\.)$/.test(i.name || '') && !(evals.get(c.node) || [null]).every(Boolean) || i.name === 'eval' && i.operands.some((/** @type {any} */ o) => o.word.dynamic) && !(evals.get(c.node) || [null]).every(Boolean) || Boolean(i.name) && !i.spec && !i.func && !i.alias && !i.nameWord.dynamic && !(i.nameWord.value.includes('/')); }));
    // 深さの限りに来ても、g "$1" のように、受け取った引数をそのまま渡すだけなら、もう少したどる
    const relayed = (/** @type {any} */ w) => !w.dynamic || /^"?\$(?:\d|\{\d+\}|@)"?$/.test(w.text);
    let hops = 0;
    const spun = () => hops >= HOPS && (memo.cut(2), true);
    /** @template T @param {() => T} fn @returns {T} */
    const hop = (fn) => { hops++; try { return memo.anew(1, fn); } finally { hops--; } };
    // その条件に合う値だけにする。dead は、分かっている値がどれも合わず、その所には着かないとき
    /** @param {any[]} mine @param {Values} v @returns {Values} */
    function fitting(mine, v) {
      let { list, lost } = v, dead = false;
      for (const f of mine) {
        if (dead) break;
        const vague = (/** @type {Value} */ x) => /[\u0005$`]/.test(elementOf(f, x));
        const good = list.filter((x) => vague(x) || f.ok(elementOf(f, x)));
        if (f.only && f.name !== '@' && !f.element && (lost || !list.length || !good.length && hidden() || good.some(vague))) { list = [...new Set([...good.filter((x) => !vague(x)), ...f.only])]; lost = false; } else { if (list.length && !good.length && !lost) dead = true; list = good; }
      }
      return { ...v, list, lost, dead };
    }
    // 繰り返しや呼び出しのたびに変わる変数か。そうなら、前の回に入れた値には、今の回の条件は当てはまらない
    /** @param {string} name @param {Spot} p @param {Spot} u */
    const renewed = (name, p, u) => shares(p.path, u.path, 'loop').some((l) => putsOf(name).some((q) => q.path.some((f) => f.node === l.node))) || name === '@' && shares(p.path, u.path, 'func').some((f) => { const c = callsOf(f.node); return !c || c.length > 1; });
    // その代入を通ったなら、今の条件には合わないか。if [ "$a" = ls ]; then x=cat; fi のあとの、if [ "$a" = rm ] の中
    /** @param {Put} p @param {Spot} u @param {any[]} known */
    function clashes(p, u, known) {
      if (!known.length || after(p, u) >= 0 || ['loop', 'func'].some((kind) => shares(p.path, u.path, kind).length > 0) && known.some((f) => !same(f.name, p, u))) return false;
      return factsOf(p.own).some((g) => {
        if (!known.some((f) => f.name === g.name && f.index === g.index && f.count === g.count && f.at !== g.at) || !same(g.name, g.at, u) || renewed(g.name, p, u)) return false;
        const v = lookIn(g.name, u, 0);
        return !v.lost && v.list.length > 0 && !v.list.some((x) => { const t = elementOf(g, x); return /[\u0005$`]/.test(t) || g.ok(t); });
      });
    }
    // 手前で必ず終わったり抜けたりして、着くことのない所か。関数の中は、その中だけを見る
    const aways = memo.table('away', 'value');
    const away = (/** @type {Spot} */ u) => aways.once(u.path, '', false, () => freely(() => walker('\u0000', null, 0)(null, u)));
    // 動くことのない代入か。関数の中のものは、呼び出しの 1 つずつも確かめる
    const unrun = (/** @type {any} */ p) => { for (let q = p; q; q = q.via && q.via.put) if (away(q)) return true; return away(p.own); };
    // p で入れた値が t なら、u に着くまでに必ず入れ直すか。x=rm; [ $x = rm ] && x=ls の rm
    /** @param {string} name @param {Put} p @param {Spot} u @returns {(t: Value) => boolean} */
    function replaced(name, p, u) {
      // その変数を調べる条件がなければ、どの値でも同じように進む
      const plain = askedBy().has(name) ? null : walker(name, null, 0)(p, u);
      return plain !== null ? () => plain : (t) => typeof t === 'string' && !/[\u0005$`]/.test(t) && walker(name, t, 0)(p, u);
    }
    const NONE = { list: [], lost: true, fed: UNFED };
    const values = memo.table('lookIn', 'here');
    // 動くことのない代入か。x=a のあとの、if [ "$x" = b ]; then c=1; fi の c=1
    // 繰り返しの中では、いくつもの道を通ることがあるので、どの道を通ったかを決めずに調べる
    const idles = memo.table('idle', 'value');
    // その条件を調べる所での値が、すべて分かっていて、どれも合わないか
    const misses = (/** @type {any} */ g) => { const v = lookIn(g.name, g.at, 0); return !v.lost && v.list.length > 0 && !v.list.some((x) => { const t = elementOf(g, x); return /[\u0005$`]/.test(t) || g.ok(t); }); };
    /** @param {Put} p @returns {boolean} */
    function idle(p) {
      const mine = factsOf(p.own);
      return mine.length > 0 && !hidden() && idles.once(p.own.path, '', false, () => freely(() => mine.some(misses)));
    }
    // sh -c "$x" の $x のように、先に外のシェルで置き換わるものは、外で調べる
    const outsideOf = (/** @type {string} */ name, /** @type {Spot} */ u) => {
      if (hosts.size) for (const f of u.path) { const h = hosts.get(f.node); if (h && h.outer.has(name)) return h.at(); }
      return u;
    };
    /** @param {string} from @param {Spot} u @param {number} depth @returns {Values} */
    function lookAt(from, u, depth) {
      u = outsideOf(from, u);
      const to = named(from, u);
      if (to.length === 1 && to[0] === from) return lookIn(from, u, depth);
      // declare -n の別名が指すもの。指す先がいくつかあれば、どれも候補にする
      const out = { list: /** @type {Value[]} */ ([]), lost: !to.length, fed: UNFED };
      const more = adding(out.list);
      for (const t of to) {
        const m = /^(\w+)\[([\s\S]*)\]$/.exec(t);
        const v = m ? { ...valuesOf(/** @type {any} */ (['', '', '', m[1], m[2], '']), u, depth), fed: UNFED } : lookIn(t, u, depth);
        v.list.forEach(more);
        out.lost = out.lost || v.lost;
        out.fed = out.fed || v.fed;
      }
      return out;
    }
    // readonly にしたあとか。may は、if の片方の道だけで readonly にしたときなど
    /** @param {string} name @param {Spot} u @returns {'' | 'may' | 'sure'} */
    function lockedAt(name, u) {
      if (!u || !puts.has(`lock:${name}`)) return '';
      const v = lookAt(`lock:${name}`, u, 0);
      return !v.list.includes('1') ? '' : v.lost || v.list.length > 1 ? 'may' : 'sure';
    }
    // その変数が、動かした別のシェルに渡るか
    /** @param {string} name @param {any} h @param {boolean} array @returns {'' | 'may' | 'sure'} */
    function inherits(name, h, array) {
      if (array) return '';
      const v = puts.has(`pass:${name}`) ? lookAt(`pass:${name}`, h.at(), 0) : { list: OUTSIDE.test(name) || puts.has('pass:*') ? ['1', ''] : [''], lost: false };
      return !v.list.includes('1') ? '' : v.lost || v.list.length > 1 || !h.keeps ? 'may' : 'sure';
    }
    // 途中までの道。毎回新しく作ると、同じ所を調べている途中だと分からず、いつまでも調べ続ける
    const cuts = memo.table('cut', 'text');
    // その所が、readonly の変数に入れる for の中か
    /** @param {Spot} p @returns {'' | 'may' | 'sure'} */
    const stoppedAt = (p) => {
      let out = /** @type {'' | 'may' | 'sure'} */ ('');
      p.path.forEach((f, k) => {
        if (out === 'sure' || f.kind !== 'loop' || f.node.type !== 'for' || !f.node.name || !puts.has(`lock:${f.node.name.value}`)) return;
        out = /** @type {any} */ (lockedAt(f.node.name.value, { path: cuts.keep(p.path, k, () => p.path.slice(0, k)), seq: (where.get(f.node) || p).seq })) || out;
      });
      return out;
    };
    // いちばん後ろの、必ず値を入れ直す所。それより前の値は、残らない
    /** @param {{ p: Put, how: string }[]} found @param {Spot} u @param {string} name @param {boolean} arrays @returns {Spot | null} */
    function cutOf(found, u, name, arrays) {
      /** @type {Spot | null} */
      let last = null;
      for (const { p, how } of found) {
        if (how === 'sure' && p.mode === 'set' && !(arrays && !p.array && !p.wipe) && (!last || after(p, last) >= 0)) last = p;
        if (how !== 'may') continue;
        // if と else の両方で入れるもの
        let k = 0;
        while (k < p.path.length && k < u.path.length && p.path[k].node === u.path[k].node && p.path[k].at === u.path[k].at) k++;
        const f = p.path[k], g = u.path[k];
        if (!f || !g || f.node !== g.node || f.kind !== 'list' || f.at >= g.at || f.at < 0) continue;
        const item = f.node.items[f.at];
        if ((item.node.cmds.length !== 1 || item.node.cmds[0].type !== 'simple' || evals.has(item.node.cmds[0])) && certain(f.node, f.at, g.at) && fillsIn(item, name)) {
          const at = { path: p.path.slice(0, k + 1), seq: -1 };
          if (!last || after(at, last) > 0) last = at;
        }
      }
      return last;
    }
    /** @param {string} name @param {Spot} u @param {number} depth @returns {Values} */
    function lookIn(name, u, depth) {
      const args = name === '@';
      // $1 や $@ は、関数ごと、bash -c '…' ごとに別のもの
      const unit = args ? unitOf(u.path) : null;
      const func = unit && unit.kind === 'shell' ? null : funcOf(u.path);
      // ${a[i]} の i を、1 つに決めて調べるとき
      for (const [k, v] of taken) if (typeof k === 'string' && k.startsWith(`$${name} `)) return { list: [v], lost: false, fed: UNFED };
      // sh -c '…' の中の変数は、外の同じ名前の変数とは別のもの。中の条件は、外の値には当てはまらない
      if (limits.length && hosts.size) { const host = hostOf(u.path); const own = limits.filter((f) => hostOf(f.at.path) === host); if (own.length < limits.length) return under(own, () => lookIn(name, u, depth)); }
      // その変数の値に関わらない条件は、外して調べる。条件が違っても、同じ値を使い回せる
      if (limits.length) { const from = rootsOf(name); const own = limits.filter((f) => from.has(f.name)); if (own.length < limits.length) return under(own, () => lookIn(name, u, depth)); }
      return values.once(u.path, `${name} ${u.seq}`, NONE, () => {
      const known = narrow(name) ? factsOf(u) : [];
      const mine = known.length || limits.length ? [...limits, ...known].filter((f) => f.name === name && (limits.includes(f) || same(name, f.at, u))) : [];
      const none = () => { const v = narrow(name) && !args ? settledBy(name, u, [null], NONE) : NONE; return mine.length ? fitting(mine, v) : v; };
      const every = args ? putsOf(name).filter((p) => { const own = unitOf(p.path); return own === unit || Boolean(own && unit && own.node === unit.node); }) : putsOf(name);
      // readonly にしたあとの代入は、エラーになって効かない
      const all = !taken.size && !locks && !hosts.size ? every : (taken.size ? every.filter((p) => !skipped(p)) : every).flatMap((p) => {
        if (p.host) {
          const h = hosts.get(p.host);
          if (!h || !h.from.path.every((f, k) => u.path[k] && u.path[k].node === f.node)) return [];
          const how = h.away ? '' : inherits(name, h, every.every((x) => x.array || x.host));
          return how === 'sure' ? [] : how ? [{ ...p, maybe: true }] : [p];
        }
        // readonly の変数に入れようとする for は、エラーになって、中身を動かさない
        const stop = locks ? stoppedAt(p) : '';
        if (stop === 'sure') return [];
        const how = (p.seq ? lockedAt(name, p) : '') || stop;
        return how === 'sure' && !p.free ? [] : how ? [{ ...p, maybe: true }] : [p];
      });
      if (!all.length && !(args && func)) return none();
      const most = KEPT.test(name) ? 8 : all.some((p) => p.many && Array.isArray(p.head)) ? LISTED : args || all.some((p) => p.many) ? MANY : MOST;
      if (!name.includes(':')) left -= all.length + 1;
      if (left < 0) return NONE;
      // この変数のもとになる変数についての条件
      const from = narrow(name) && (limits.length || known.some((f) => f.name !== name)) ? rootsOf(name) : null;
      const active = from ? [...limits, ...known.filter((f) => f.name !== name && from.has(f.name) && same(f.name, f.at, u))] : [];
      const arrays = args || all.some((p) => p.array);
      /** @type {{ p: Put, how: any }[]} */
      let found = [];
      for (const p of all) { const how = reach(p, u, name); if (how && !(how === 'may' && (idle(p) || clashes(p, u, known)))) found.push({ p, how }); }
      // u にも着かないなら、着いたものとして読む
      if (narrow(name) && found.some((x) => unrun(x.p)) && !away(u)) found = found.filter((x) => !unrun(x.p));
      const cut = cutOf(found, u, name, arrays);
      const live = !cut ? found : found.filter(({ p }) => {
        const own = funcOf(p.path);
        if (after(p, cut) >= 0 && after(p, u) < 0) return true;
        // いつ動くか分からない関数の中で変えるもの
        if (own && !u.path.some((g) => g.node === own)) return true;
        // u の関数が、いつ動くか分からないなら、あとで変えたあとかもしれない。関数の中で入れ直していれば、届かない
        if (func && !own && !args && after(p, u) >= 0 && funcOf(cut.path) !== func && !callsOf(func)) return true;
        if (after(p, u) >= 0 && u.path.some((g) => g.kind === 'later' && !p.path.some((f) => f.node === g.node))) return true;
        // あとで変えるもの。繰り返しで戻ってきても、その前に入れ直していれば、届かない
        return after(p, u) >= 0 && (args ? ['loop'] : ['loop', 'func']).some((kind) => shares(p.path, u.path, kind).some((f) => !cut.path.some((g) => g.node === f.node)));
      });
      /** @type {Values} */
      let out = { list: arrays && !args ? [[]] : [], lost: !cut && !arrays || args, fed: UNFED };
      // $x で何を呼ぶか分からなくても、書いてある呼び出しの引数は、候補になる。引数のほかは、入れている所のすべてを、もう候補にしている
      const { list: calls, all: whole } = func ? callsIn(func) : { list: [], all: false };
      const callers = args && !strict || whole ? calls : [];
      if (cut) out = { list: [], lost: false, fed: UNFED };
      else if (callers.length) {
        // 関数を呼んだ所での値
        out = { list: [], lost: !whole, fed: UNFED };
        const more = adding(out.list);
        const only = taken.get(tokens.get(func));
        // 関数の中の trap は、呼び出しが終わったあとに動く
        const later = u.path.slice(u.path.findIndex((f) => f.kind === 'func' && f.node === func)).filter((f) => f.kind === 'later');
        for (const one of only ? [only] : callers) {
          const s = later.length ? { ...one, path: [...one.path, ...later] } : one;
          const before = vague;
          vague = false;
          // 呼んだ関数の中で、まだ変えていないもの
          const now = active.filter((f) => f.name !== '@' && !putsOf(f.name).some((q) => q.path.some((g) => g.node === func)));
          const given = !args ? null : !tooDeep(depth) ? under(now, () => itemsOf(s.words.slice(1), s, depth + 1, true)) : !spun() && s.words.slice(1).every(relayed) ? hop(() => under(now, () => itemsOf(s.words.slice(1), s, DEEP - 1, true))) : null;
          const part = vague;
          vague = before;
          const v = args ? { list: given || [], lost: !given || part, fed: UNFED } : under(now, () => lookAt(name, s, depth));
          v.list.forEach(more);
          out.lost = out.lost || v.lost;
          out.fed = out.fed || v.fed;
        }
        out.lost = out.lost || out.list.length > most;
        out.list.length = Math.min(out.list.length, most);
      // 関数の外で、必ず値を入れているもの
      } else if (func && !args && live.some(({ p }) => p.mode === 'set' && !p.maybe && p.path.every((f) => f.node.type === 'group' || f.kind === 'list' && !chained(f.node, f.at)))) out.lost = false;
      // どこにも c=… がなく、c+=… だけがあるもの。はじめは空とみなす
      if (!out.list.length && !arrays && all.every((p) => p.mode === 'append')) out = { list: [''], lost: false, fed: UNFED };
      // いつ動くか分からない関数の中で変えるものは、最後にも動くかもしれない
      const order = live.map((x) => ({ ...x, late: after(x.p, u) >= 0 || x.how === 'may' && x.p.path.some((f) => f.kind === 'func' && !u.path.some((g) => g.node === f.node)) })).sort((x, y) => Number(x.late) - Number(y.late) || after(x.p, y.p));
      // いつ動くか分からない関数は、c+=x の前に動いて、もとの値を変えることもある
      const loose = order.filter((x) => x.late && x.p.mode === 'set' && x.p.path.some((f) => f.kind === 'func' && !u.path.some((g) => g.node === f.node)));
      if (loose.length) for (let k = order.length - 1; k >= 0; k--) if (!order[k].late && order[k].p.mode !== 'set') order.splice(k, 0, ...loose);
      // 繰り返しで戻ってきたあとの値にも、手前にある a[0]=x が、もう一度動く
      if (order.some((x) => x.late)) order.push(...order.filter((x) => (!x.late || order.some((l) => l.late && l.p.mode === 'set' && after(l.p, x.p) > 0)) && x.p.mode === 'item' && shares(x.p.path, u.path, 'loop').length)
        // 内側の繰り返しだけで戻ってくるときは、その外に書いた a[0]=x は動かない
        .map((x) => (x.late || order.some((l) => l.late && shares(l.p.path, u.path, 'loop').some((f) => !x.p.path.some((g) => g.node === f.node))) ? { ...x, how: /** @type {'may'} */ ('may') } : x)));
      // 値の分からない所。はじめの値か、読めない代入。配列や += があれば、決めない
      /** @type {(Put | null)[] | null} */
      let unknowns = arrays && !args || !narrow(name) ? null : out.lost ? [null] : [];
      const thin = narrow(name) && !arrays && order.every((x) => x.p.mode === 'set' || x.p.mode === 'append');
      for (const [k, { p, how }] of order.entries()) {
        // 間に x+=… があると、そこで値が変わるので、その手前までで入れ直すものだけを除く。動くか分からない x+=… なら、除かない
        const more = order.slice(k + 1).find((x) => x.p.mode === 'append');
        const again = thin && p.mode === 'set' && !p.int && !p.wipe && !(more && more.how !== 'sure') && order.slice(k + 1).some((x) => x.how === 'may' && x.p.mode === 'set') ? replaced(name, p, more ? more.p : u) : null;
        // x+='' でも、もとの値は残る。条件で残る値を、つなぐ前に足しておく
        if (p.mode === 'append' && out.lost && unknowns && unknowns.length && !args) { const had = settledBy(name, p, unknowns, out); out = { ...had, lost: had.lost || how !== 'sure' }; }
        const turns = p.turns || shares(p.path, u.path, 'loop').some((f) => !cut || !cut.path.some((g) => g.node === f.node)) || p.path.some((f) => f.kind === 'loop' && !u.path.some((g) => g.node === f.node));
        // 前の回に入れた値には、今の回の条件は当てはまらない
        const start = p.path === p.own.path ? p : { path: p.path, seq: Math.floor(p.seq) };
        const now = !active.length || after(p, u) >= 0 || ['loop', 'func'].some((kind) => shares(p.path, u.path, kind).some((f) => !cut || !cut.path.some((g) => g.node === f.node))) ? [] : active.filter((f) => same(f.name, start, u));
        const had = out;
        if (!unknowns || p.mode !== 'set') { unknowns = null; out = under(now, () => apply(had, p, how === 'sure', turns, u, depth, arrays, most)); continue; }
        out = under(now, () => apply({ ...had, lost: false }, p, how === 'sure', turns, u, depth, arrays, most, again));
        if (how === 'sure') unknowns = [];
        if (out.list.length >= most) unknowns = null; else if (out.lost) unknowns.push(p);
        out.lost = out.lost || how !== 'sure' && had.lost;
      }
      if (out.lost && unknowns && unknowns.length) out = args ? { ...out, unknowns } : settledBy(name, u, unknowns, out);
      if (mine.length) out = fitting(mine, out);
      if (!out.list.length) out.lost = true;
      return out;
      }, hops * 16 + depth);
    }
    // 多すぎる候補は切る。切ったら、ほかの値にもなりうるものにする
    /** @template T @param {T[]} list @param {number} most @returns {T[]} */
    const few = (list, most) => { if (list.length <= most) return list; vague = true; return list.slice(0, most); };
    // 変数を、候補の値に置き換えたもの。候補がいくつかあれば、1 つずつ。
    // how が 'row' なら、コマンドの行として読み直せる形にする。'hole' なら、決まらない変数も値の中に残す
    /** @param {string} text @param {Spot} u @param {number} depth @param {'' | 'row' | 'hole'} how @returns {string[]} */
    function fillAt(text, u, depth, how) {
      /** @type {string[]} */
      const uses = text.match(USES);
      if (!uses) return [text];
      const between = text.split(GAPS);
      /** @type {Map<string, Value[]>} */
      const known = new Map();
      for (const use of uses) {
        if (known.has(use)) continue;
        const v = valuesOf(/** @type {RegExpExecArray} */ (USE.exec(use)), u, depth);
        if (v.lost) vague = true;
        const list = v.list.map((x) => (typeof x === 'string' ? x : x.filter(Boolean)));
        if (!list.length && how === 'hole') list.push(hole(use));
        known.set(use, list);
      }
      /** @type {Map<string, Value>[]} */
      let sets = [new Map()];
      for (const [use, list] of known) if (list.length) sets = few(sets.flatMap((s) => list.map((x) => new Map([...s, [use, x]]))), Math.max(MANY, list.length));
      return [...new Set(sets.map((set) => {
        let out = between[0];
        let within = marks(out);
        uses.forEach((use, i) => {
          const x = set.get(use);
          let next = between[i + 1];
          if (x === undefined) out += use;
          else if (how !== 'row') out += typeof x === 'string' ? x : x.map((y) => y.v).join(' ');
          else if (typeof x === 'string') out += within ? inQuotes(x) : loosely(x);
          else if (within && out.endsWith('"') && next.startsWith('"') && !/\*/.test(use)) {
            // "${a[@]}" は、まわりの " " も合わせて置き換える
            out = out.slice(0, -1) + x.map((y) => y.t).join(' ');
            next = next.slice(1);
            within = false;
          } else out += within ? inQuotes(x.map((y) => y.v).join(' ')) : x.map((y) => y.t).join(' ');
          within = within !== marks(next);
          out += next;
        });
        return out;
      }))];
    }
    // " の中で終わるか
    const marks = (/** @type {string} */ t) => (t.replace(/\\[\s\S]|'[^'"]*'/g, '').match(/"/g) || []).length % 2 > 0;
    // [ ] に書いた番号。後ろから数えた番号は、はじめから数えたものにする。分からなければ null
    /** @param {string} text @param {Value} v @param {Spot} u @param {number} depth @param {boolean} map @returns {number[] | null} */
    function keysOf(text, v, u, depth, map) {
      if (map) {
        const id = bare(text);
        if (/\\/.test(id)) return null;
        const list = !/[$`]/.test(id) ? [id] : !tooDeep(depth) ? fillAt(id, u, depth + 1, '') : [];
        return list.length === 1 && !/[$`\u0005]/.test(list[0]) ? [keyOf(list[0])] : null;
      }
      const size = typeof v === 'string' ? 1 : v.length;
      const one = base(u);
      // zsh の ${c[1]} は、c が文字なら、その 1 文字目
      if (one && typeof v === 'string' && v) return null;
      const from = (/** @type {number} */ n) => (n < 0 ? size + n : n - one);
      if (/^\s*-?\d+\s*$/.test(text)) return [from(+text)];
      const count = /^\s*\$\{#\w+\[[@*]\]\}\s*(?:([-+])\s*(\d+))?\s*$/.exec(text);
      const more = count ? Number(`${count[1] || '+'}${count[2] || 0}`) : 0;
      if (count) return [(typeof v === 'string' ? 1 : v.filter(Boolean).length) + more - one];
      const n = sums(text.replace(/^\s*\$\(\(([\s\S]*)\)\)\s*$/, '$1'), u, depth);
      return n && n.map(from);
    }
    // ${ } の 1 つ分の値。m は、USE に合ったもの
    /** @param {RegExpExecArray} m @param {Spot} u @param {number} depth @returns {{ list: Value[], lost: boolean }} */
    function valuesOf(m, u, depth) {
      const name = m[1] || m[3];
      u = outsideOf(name, u);
      let rest = m[5] || '';
      /** @type {Value[]} */
      const list = [];
      let lost = false;
      // ${a[@]:$n} の $n も、値が 1 つに決まるときだけ読む
      if (/\$/.test(rest) && !/^:?[-=+?]/.test(rest)) {
        const before = vague;
        vague = false;
        const got = !tooDeep(depth) ? fillAt(rest, u, depth + 1, '') : [];
        if (got.length !== 1 || vague || /[$\u0005]/.test(got[0])) lost = true; else rest = got[0];
        vague = before;
        if (lost) return { list, lost };
      }
      const fresh = adding(list);
      const add = (/** @type {Value | null} */ x) => { if (x === null) lost = true; else fresh(x); };
      if (m[2] === '!') {
        // ${!r} は、r に入っている名前の変数の値。${!a[@]} と ${!a*} は、番号や名前の一覧
        if (ALL.test(m[4] || '') && !rest && !refs.has(name) && maps.get(name) !== true) {
          const v = lookAt(name, u, depth);
          return { list: v.list.map((x) => (typeof x === 'string' ? x ? [itemOf('0')] : [] : [...x.keys()].filter((k) => x[k]).map((k) => itemOf(String(k))))), lost: v.lost };
        }
        if (m[4] !== undefined || ALL.test(name) || /^[@*]$/.test(rest) || refs.has(name) || tooDeep(depth)) return { list, lost: true };
        const to = lookAt(name, u, depth);
        for (const x of to.list) {
          const n = typeof x === 'string' && NAMED.exec(x);
          const v = n ? valuesOf(/** @type {any} */ (['', '', '', n[1], n[2], rest]), u, depth + 1) : { list: [], lost: true };
          v.list.forEach(add);
          lost = lost || v.lost;
        }
        return { list, lost: lost || to.lost };
      }
      const digits = /^\d+$/.test(name);
      if (digits && !+name) return { list, lost: true };
      const v = lookAt(digits || ALL.test(name) ? '@' : name, u, depth);
      const at = ALL.test(name) ? name : digits ? String(+name - 1 + base(u)) : m[4]; // zsh の $1 も、番号のはじめが 1 の配列として読む
      // HOME は、書き換えていなければ、ホームディレクトリ
      if (name === 'HOME' && !puts.has('HOME') && m[4] === undefined && !m[2]) {
        const own = /^:?([-=+])([\s\S]*)$/.exec(rest);
        return own && own[1] === '+' ? { list: /\$/.test(own[2]) ? [] : [bare(own[2])], lost: /\$/.test(own[2]) } : { list: rest && !own ? [] : [HOME], lost: Boolean(rest && !own) };
      }
      const map = !digits && !ALL.test(name) && named(name, u).every((n) => maps.get(n) === true);
      const part = slice(rest);
      const test = /^(:?)([-=+])([\s\S]*)$/.exec(rest);
      // ${c@P} が、値の中の変数と $( ) を、" " の中と同じように置き換えたもの。読めなければ null
      const reread = (/** @type {string} */ x) => {
        if (/\\/.test(x) || /"/.test(x) && /`|\$\(/.test(x) || tooDeep(depth)) return null;
        const before = vague;
        vague = false;
        const parsed = /`|\$\(/.test(x) ? root.ShellParse.parse(`"${x}"`) : null;
        const cmd = parsed && (parsed.ast || parsed).items.length === 1 && (parsed.ast || parsed).items[0].node.cmds[0];
        const got = parsed ? cmd && cmd.words && cmd.words.length === 1 ? filledIn(cmd.words, x, u, depth + 1, 'hole') : null : fillAt(x, u, depth + 1, 'hole');
        lost = lost || vague;
        vague = before;
        return got && got.length ? got : null;
      };
      // ${f:-/etc/passwd} は、f が空なら、後ろの値になる
      const other = () => {
        const text = bare(/** @type {RegExpExecArray} */ (test)[3]);
        if (!/\$/.test(text)) { add(text); return; }
        if (/\$\(/.test(text)) { const got = reread(text); if (got) got.forEach(add); else add(null); return; }
        const before = vague;
        vague = false;
        if (!tooDeep(depth)) fillAt(text, u, depth + 1, 'hole').forEach(add);
        lost = lost || vague || tooDeep(depth) || text.replace(USES, '').includes('$');
        vague = before;
      };
      const holes = (/** @type {Value} */ x) => (typeof x === 'string' ? x : x.map((i) => i && i.v).join('')).includes('\u0005');
      const one = (/** @type {Value} */ x) => {
        const none = !x.length;
        if (rest && !test && !(part && typeof x !== 'string') && holes(x) || m[2] === '#' && typeof x === 'string' && holes(x)) add(null);
        // ${c@P} は、値の中の変数も置き換える
        else if (rest === '@P' && typeof x === 'string' && /[$`]/.test(x)) { const got = reread(x); if (got) got.forEach(add); else add(null); } else if (m[2] === '#') add(String(typeof x === 'string' ? x.length : x.filter(Boolean).length));
        else if (test && test[2] === '+') { if (none) add(''); if (!none || !test[1]) other(); } else if (test) { if (!none || !test[1]) add(x); if (none) other(); } else if (typeof x === 'string') add(change(x, rest));
        else if (part && map) add(null);
        else if (part) {
          // $@ の 0 番目は、スクリプトの名前
          const from = (part.from < 0 ? x.length + part.from : part.from) - (ALL.test(name) && part.from >= 0 ? 1 : 0);
          if (part.from < 0 && from < 0) add([]); else if (from < 0 || (part.size || 0) < 0) add(null);
          else add(x.filter((_, k) => k >= from).slice(0, part.size === null ? undefined : part.size));
        } else if (!rest) add(x);
        else if (rest === '@P' && x.some((i) => i && /[$`]/.test(i.v))) {
          /** @type {Item[][]} */
          let all = [[]];
          for (const i of x) if (i) { const got = /[$`]/.test(i.v) ? reread(i.v) : [change(i.v, rest)]; all = got && !got.includes(null) ? all.flatMap((a) => got.map((t) => [...a, itemOf(String(t))])).slice(0, MOST) : []; }
          if (all.length) all.forEach(add); else add(null);
        } else { const all = x.filter(Boolean).map((i) => { const t = change(i.v, rest); return t === null ? null : itemOf(t); }); add(all.some((i) => i === null) ? null : /** @type {Item[]} */ (all)); }
      };
      // [ "$1" = rm ] && $1 の $1 のように、引数の 1 つだけが条件で決まるもの
      const said = digits && v.lost && !v.dead ? factsOf(u).filter((f) => f.name === '@' && !f.count && f.index === +name - 1 && same('@', f.at, u)) : [];
      const only = said.length ? (said.find((f) => f.only) || { only: null }).only : null;
      for (const x of v.list) {
        // 条件で決まるなら、合わないものや、分からないものは残さない
        if (only) { const t = elementOf(said[0], x); if (t.includes('\u0005') || !said.every((f) => f.ok(t))) continue; }
        // declare -A の配列の要素は、書いた順に並ぶとは限らない
        if (ALL.test(at || '')) { if (map && m[2] !== '#' && x.length && typeof x !== 'string' && x.filter(Boolean).length > 1) lost = true; one(x); continue; }
        // zsh の $a は、配列なら、すべての要素
        if (!at && !map && base(u)) { one(x); continue; }
        const found = keysOf(at || '0', x, u, depth, map);
        // どの要素か分からないときは、どれも候補にする
        if (!found) lost = true;
        for (const k of found || (typeof x === 'string' ? [0] : Object.keys(x).map(Number).filter((k) => x[k]).slice(0, MANY))) one(typeof x === 'string' ? k ? '' : x : (x[k] || { v: '' }).v);
      }
      if (only) only.filter((/** @type {string} */ t) => said.every((f) => f.ok(t))).forEach(one);
      else if (v.lost) {
        // 引数の 1 つについて、入れ直さなかった道に残る値
        const more = digits ? settledBy('@', u, v.unknowns || (putsOf('@').length ? [] : [null]), { list: [], lost: true, fed: UNFED }, +name - 1) : null;
        if (more) more.list.forEach(one);
        lost = lost || !more || more.lost;
        // 値が分からなくても、${x:+ls} は、空か ls のどちらかになる
        if (test) other();
        if (test && test[2] === '+') { add(''); lost = false; }
      }
      return { list, lost };
    }
    // 指す先が変数で決まる別名。local -n r=$1 など
    // リンクの名前は、ほかの名前を決めるもとになるので、先に決める（first）
    const resolve = () => {
      if (links && [...refs.values()].some((l) => l.some((r) => r.first && r.word && !r.to.length))) { settle(true); sort(); }
      settle(false);
    };
    const settle = (/** @type {boolean} */ early) => { for (const list of refs.values()) for (const r of list) if (r.word && !r.to.length && (!early || r.first)) {
      const m = r.text === undefined ? HEAD.exec(r.word.value) : null;
      // setx a ls; setx b rm のように、呼び出しごとに名前が変わるもの
      const func = r.text !== undefined && ARGS.test(r.text) ? funcOf(r.at.path) : null;
      const callers = func && callsOf(func) || [];
      const ids = () => { const got = settled(r.word, r.text || '', r.at, 0); return got && r.read ? [...new Set(got.flatMap(r.read))] : got; };
      const each = callers.length > 1 ? callers.map((s) => ({ s, to: called(func, s, ids) })) : [];
      if (each.length && each.every((x) => x.to && x.to.length)) {
        const by = r.calls = new Map();
        for (const x of each) for (const t of x.to || []) by.set(t, (by.get(t) || new Set()).add(x.s));
      }
      const to = r.calls ? [...r.calls.keys()] : r.text !== undefined ? ids() : m && settled(r.word, r.word.value.slice(m[0].length), r.at, 0);
      if (!to || !to.length || !r.read && !to.every((t) => NAMED.test(t))) continue;
      r.to = to;
      again = true;
      if (r.mine) for (const t of to) declare(r.mine, t, r.at);
      if (r.node && to.length === 1) mark(r.node, to[0]);
    } };
    resolve();
    if (again) sort();
    // 候補の中に書いてある eval。候補がいくつもあると、commands には入っていないので、ここで集めて、次の回で読む
    /** @type {any[]} */
    const deeper = [];
    // あとから読んだ文を、動かすコマンドごとに。番号のつながりを調べるときに使う
    /** @type {Map<any, { ast: any, apart: boolean, lost: boolean }[]>} */
    const inside = new Map();
    /** @type {Map<any, any>} */
    const infos = new Map();
    const infoOf = (/** @type {any} */ n) => { if (!infos.has(n)) infos.set(n, root.CommandAnalyze.read(n, new Map())); return infos.get(n); };
    const linked = (/** @type {any[]} */ list) => root.FdFlow.of(asts, deeper.length ? [...list, ...deeper] : list, (/** @type {any} */ w, /** @type {any} */ node) => {
      const kept = vague;
      vague = false;
      const u = where.get(node) || { path: [], seq: Infinity };
      const got = typeof w === 'string' ? fillAt(w, u, 0, '') : filledIn([w], w.value, u, 0, 'hole') || [];
      const lost = vague || !got.length || got.some((/** @type {string} */ t) => /[$`\u0005]/.test(t));
      vague = kept;
      return lost ? null : got;
    }, asks, (/** @type {any} */ node) => { const u = where.get(node); return Boolean(u) && !lookAt('zsh:multios', /** @type {Spot} */ (u), 0).list.includes('1'); }, inside);
    // 番号のつながりは、要るときに 1 度だけ読む。読む間は、つながりを使わずに値を調べるので、調べた値は残さない
    const lazily = (/** @type {any[]} */ list) => {
      /** @type {any} */
      let real = null;
      const now = () => {
        if (real) return real;
        const own = flow;
        flow = null;
        try { real = memo.fresh(() => freely(() => linked(list))); } finally { flow = own; }
        return real;
      };
      return { given: (/** @type {any} */ n) => now().given(n), opened: (/** @type {any} */ k) => now().opened(k), fed: (/** @type {any} */ n) => now().fed(n), caught: (/** @type {any} */ b) => now().caught(b), spilled: () => now().spilled() };
    };
    flow = lazily(commands);
    // eval "$c" の中身も、値が分かれば、そこに書いてあるものとして読む。中で入れた値で、次の eval の中身が決まることもある
    // あとから読んだ文の中のコマンド
    const gatherIn = (/** @type {any} */ ast) => { const list = root.CommandList.collect([ast], { infoOf, infos, funcs: new Map() }); deeper.push(...list); register(list); return list; };
    // bash f や ./f、echo … | bash のように、別のシェルで、ファイルなどの中身を動かすもの
    const ranBy = (/** @type {any} */ c) => {
      const { info } = c, name = info.name || '';
      if (info.alias || info.func || info.nested.some((/** @type {any} */ n) => n.type === 'script') || FAR.test(name) || far(c)) return null;
      if (root.ShellParse.SHELL.test(name)) return info.opts.some((/** @type {any} */ o) => o.key === '-c' || o.key === '-n') ? null : { word: (info.operands[0] || {}).word || null, self: false };
      return info.nameWord && /^["']?[$~.\/\w-]*[$\/]/.test(info.nameWord.text) ? { word: info.nameWord, self: true } : null;
    };
    const textOf = (/** @type {any} */ c, /** @type {Spot} */ u) => {
      const by = /** @type {any} */ (ranBy(c));
      const from = by.word && by.word.value !== '-' ? flow.opened(by.word) : flow.given(c.node);
      const none = { list: [], lost: true };
      if (by.self && !fileAt(by.word, u, 0)) return none;
      // xargs bash や find -exec bash {} は、渡す名前のファイル
      const up = topOf(c) !== c && c.parent && /^(?:find|xargs|parallel)$/.test(c.parent.info.name || '') ? c.parent : null;
      if (up) {
        const runs = nears.runs(c, up, present(u).map((k) => k.slice(5)));
        const w = by.word;
        if (w && !(runs.mark && w.value.includes(runs.mark))) return none;
        const list = runs.sets.flatMap((/** @type {string[]} */ l) => (w ? l.map((t) => w.value.split(runs.mark).join(t)) : l.slice(0, 1))).map((/** @type {string} */ t) => fileAt({ ...wordAt(`file:${t}`), key: undefined }, u, 0)).filter(Boolean);
        return { list: [...new Set(list.flatMap((/** @type {any} */ v) => v.list))], lost: !runs.sure || list.length !== 1 || list[0].lost };
      }
      const v = from && !calm(from) ? { list: heard(from, u, 0) || [], lost: false } : by.word && !from ? fileAt(by.word, u, 0) : null;
      return v ? { list: v.list, lost: v.lost } : none;
    };
    /** @param {any} c @param {{ list: string[], lost: boolean }} got */
    const bring = (c, got) => {
      const all = got.list.map((t) => ({ type: 'script', ast: root.ShellParse.parse(t, 0, c.info.name === 'zsh').ast, word: null, ran: /** @type {any} */ (ranBy(c)).self ? 'self' : 'file', start: c.node.start, end: c.node.end, detached: true })).filter((n) => n.ast);
      const kept = apart;
      for (const n of all) {
        const own = gatherIn(n.ast);
        enter(c, n);
        for (const x of own) for (const i of x.info.nested) if (i.type === 'script') enter(x, i);
        inside.set(c.node, [...inside.get(c.node) || [], { ast: n.ast, apart: true, lost: got.lost }]);
      }
      apart = kept;
      // enter が、1 つずつ入れたものを、候補の並びにまとめ直す
      const top = topOf(c).node;
      ran.set(top, [...(ran.get(top) || []).filter((x) => x.node !== c.node), { asts: all.map((n) => n.ast), lost: got.lost, node: c.node }]);
      brought.add(c.node);
    };
    const brought = new Set();
    const depthOf = (/** @type {Spot} */ u) => u.path.filter((f) => hosts.has(f.node)).length;
    // 手前で書いたファイルの . f も、eval と同じ。. <(echo x=1) や . /dev/stdin <<< x=1 は、受け取る文字を読む
    const sourced = (/** @type {any} */ c) => /^(?:source|\.)$/.test(c.info.name || '') && c.info.operands.length === 1;
    // * に合うものや、find が見つけるもの、リンクの指す先（near-files.js）
    const nearly = () => root.NearFiles.of({ commands, spot, lookAt, places: placesOf, heard, foundAt: (/** @type {any} */ n) => foundAt.get(n), fileAt: (/** @type {any} */ w, /** @type {any} */ c) => { const v = fileAt(w, spot(c), 0); return v && !v.lost ? v.list : null; }, given: (/** @type {any} */ n) => flow.given(n), opened: (/** @type {any} */ w) => flow.opened(w), caught: (/** @type {any} */ b) => flow.caught(b), onlyCommand, optWord, callsOf, unitOf, after });
    nears = nearly();
    // echo "echo x > g" | bash のように、文字の中でファイルに書くものがあるか
    const telling = commands.some((c) => c.node.words.slice(1).some((/** @type {any} */ w) => />/.test(w.value)) || c.node.redirs.some((/** @type {any} */ r) => r.body && />/.test(r.body.text) || r.target && r.op === '<<<' && />/.test(r.target.value)));
    let changed = spill(); // つながりを読んだあとに、書いてあるものが変わったか
    for (let k = 0; k < 4; k++) {
      if (changed) flow = lazily(commands);
      changed = false;
      if (settleLate()) changed = true;
      if (changed) flow = lazily(commands);
      const news = [...commands.filter((c) => c.info.name === 'eval' && c.info.operands.some((/** @type {any} */ o) => o.word.dynamic) || sourced(c) || (stored || telling) && ranBy(c)), ...deeper.filter((c) => c.info.name === 'eval' || sourced(c) || ranBy(c))].filter((c) => !evals.has(c.node) && !brought.has(c.node) && (ranBy(c) || c.info.operands.length && where.has(c.node)) && where.has(topOf(c).node)).flatMap((c) => {
        const u = spot(c);
        const words = c.info.operands.map((/** @type {any} */ o) => o.word);
        // 値の中に書いてある $x は、読み直すときに置き換わる。分からないのは、置き換えられなかったもの
        const pouredOut = () => {
          const door = flow.opened(words[0]);
          const v = door ? { list: heard(door, u, 0) || [], lost: false } : fileAt(words[0], u, 0);
          // return のあとは動かないので、そのままでは並べられない
          const list = v ? v.list.filter((t) => !t.includes(UNREAD) && !t.includes(PACK) && !/\breturn\b/.test(t)) : [];
          return { list, lost: !v || v.lost || list.length < v.list.length || !list.length };
        };
        if (ranBy(c)) {
          const got = textOf(c, u), list = got.list.filter((/** @type {string} */ t) => t.trim() && t.length < 20000 && !t.includes(UNREAD) && !t.includes(PACK) && /[>|]|\b(?:cp|mv|ln|rm|tee|dd|sed|bash|sh|echo|printf|cat|source|tar)\b/.test(t));
          return list.length && depthOf(u) < 6 ? [{ c, u, all: [{ list, lost: got.lost || list.length < got.list.length, calls: null }] }] : [];
        }
        const read = () => { if (sourced(c)) return pouredOut(); const kept = vague; vague = false; const got = asName(true, () => filledIn(words, words.map((/** @type {any} */ w) => w.value).join(' '), u, 0, 'hole')); const list = got && got.filter((t) => !t.includes('\u0005')); const lost = vague || Boolean(list && list.length < got.length); vague = kept; return { list: list || [], lost: lost || !list }; };
        const func = words.some((/** @type {any} */ w) => ARGS.test(w.value)) ? funcOf(u.path) : null;
        const callers = func && callsOf(func) || [];
        const all = callers.length > 1 && callers.length <= MANY ? callers.map((s) => ({ ...called(func, s, read), calls: new Set([s]) })) : [{ ...read(), calls: null }];
        return all.some((x) => x.list.length) ? [{ c, u, all }] : [];
      });
      if (!news.length) { if (!changed || !late.length) break; continue; }
      for (const { c, u, all } of news) {
        if (ranBy(c)) { bring(c, all[0]); continue; }
        const asts = [];
        for (const { list, lost, calls: own } of all) {
          within = own;
          for (const t of list) {
            const { ast } = root.ShellParse.parse(t, 0, Boolean(c.node.zsh));
            units.set(ast, { whole: Boolean(c.node.zsh), from: new Map() });
            const own = gatherIn(ast);
            walk(ast, [...u.path, { kind: 'other', node: ast.items, at: 0 }]);
            for (const x of own) for (const i of x.info.nested) if (i.type === 'script') enter(x, i);
            if (!lost) asts.push(ast);
            inside.set(c.node, [...inside.get(c.node) || [], { ast, apart: false, lost }]);
          }
          if (lost) asts.push(null);
        }
        within = null;
        evals.set(c.node, asts);
        // どの呼び出しでも、同じ 1 つの中身になるもの
        const one = [...new Set(all.flatMap((x) => (x.lost ? [null] : x.list)))];
        if (one.length === 1 && one[0] !== null && !sourced(c)) told.set(c.node, { text: show(one[0]), ast: asts[0] });
      }
      recheck();
      memo.forget();
      // 読んだ中に cd や ln があれば、ファイルの名前を決め直す
      if (moves || links) sort();
      if (moves || links) for (const list of refs.values()) for (const r of list) if (r.read && r.to.length) { if (r.node && r.to.length === 1 && sets.has(r.node)) /** @type {Set<string>} */ (sets.get(r.node)).delete(r.to[0]); r.to = []; r.calls = undefined; }
      resolve();
      sort();
      changed = true;
    }
    anyCall = heads.some(({ word, path }) => open(word, path, 0));
    if (changed) flow = lazily(commands);
    memo.forget();

    // その中で、2 つ以上の変数の値を決めている if と case。片方だけの道の値どうしを、組み合わせないために使う
    /** @type {Map<any, Set<string>> | null} */
    let forks = null;
    const forksOf = () => {
      if (forks) return forks;
      forks = new Map();
      for (const name of puts.keys()) if (!/^(?:near|fits|hash|file|link):/.test(name)) for (const p of putsOf(name)) p.path.forEach((f, i) => {
        const g = p.path[i + 1];
        if (g && /^(?:if|case)$/.test(f.node.type || '') && bodiesOf(f.node).includes(g.node)) /** @type {Map<any, Set<string>>} */ (forks).set(f.node, (/** @type {Map<any, Set<string>>} */ (forks).get(f.node) || new Set()).add(name));
      });
      for (const [node, names] of forks) if (names.size < 2 || node.type === 'case' && node.items.some((/** @type {any} */ i) => i.end_ && i.end_ !== ';;')) forks.delete(node);
      return forks;
    };

    const renewals = memo.table('since', 'here');
    const bits = memo.table('pieces', 'here');
    /** @param {any} w @param {any} c @param {Spot} u @returns {{ list: string[][], lost: boolean } | null} */
    const piecesOf = (w, c, u) => {
        const fine = (/** @type {string[]} */ l) => l.every((t) => !/[\u0005`]|\$(?!$)/.test(t));
        // 分からない値になることもあるときの空は、t="${1:-}" のように、値がないときの備えなので、数えない
        const done = (/** @type {string[][]} */ all, /** @type {boolean} */ lost) => {
          const out = [...new Map(all.map((l) => [JSON.stringify(l), l])).values()].filter((l) => fine(l) && (!lost || l.length));
          return out.length ? { list: out, lost: lost || out.length < all.length && !all.every((l) => fine(l)) } : null;
        };
        const m = USE.exec(w.value);
        // "${a[@]}" は、要素の 1 つずつになる
        if (m && m[0] === w.value && !m[2] && !m[5] && ALL.test(m[1] || m[4] || m[3] || '')) {
          const v = valuesOf(m, u, 0);
          const out = v.list.map((x) => (typeof x === 'string' ? x ? [x] : [] : x.filter(Boolean).map((i) => i.v)));
          return (w.quoted ? /@/.test(m[1] || m[4] || m[3] || '') : out.every((l) => l.every((t) => !/\s/.test(t)))) ? done(out, v.lost) : null;
        }
        // "$c" は、値に空白があっても、1 つの言葉になる
        const whole = w.parts.length === 1 && w.parts[0].type === 'double';
        const parts = whole ? w.parts[0].parts : w.parts;
        if (w.quoted && !whole || !parts.every((/** @type {any} */ p) => p.type === 'param' || p.type === 'text' && (whole ? !/[\\`]|\$(?!$)/.test(p.value) && p.value === w.text.slice(p.start - w.start, p.end - w.start) : /^[\w@%+=:,.\/-]*\$?$/.test(p.value)))) return null;
        let lost = false;
        // zsh の $=c と ${(s.:.)c} と ${(f)c} は、書いた所だけ分ける。by は、分ける文字か、丸ごとの区切り（mark）
        /** @type {{ by?: string, mark?: string, own?: boolean } | null} */
        let cut = null;
        let text = '';
        for (const p of parts) {
          // 書いてある文字は、IFS の文字があっても、分かれない
          if (p.type !== 'param') { text += p.value.replace(/[^\w]/g, (/** @type {string} */ ch) => String.fromCharCode(0xe100 + ch.charCodeAt(0))); continue; }
          let use = w.text.slice(p.start - w.start, p.end - w.start);
          if (p.z) {
            const flags = /^(?:@|z|f|s(?:([^\w\s(<[{])([^)]*?)\1|\(([^)]*)\)|<([^>]*)>|\[([^\]]*)\]|\{([^}]*)\}))*$/.exec(p.z.flags || '');
            if (!flags || p.z.nested || !/^[=~^]*$/.test(p.z.marks || '')) return null;
            const each = flags[2] || flags[3] || flags[4] || flags[5] || flags[6];
            const equals = (p.z.marks.match(/=/g) || []).length;
            if (each) cut = { mark: each, own: true }; else if (/f/.test(p.z.flags)) cut = { mark: '\n', own: true }; else if (/z/.test(p.z.flags)) cut = { by: ' \t\n', own: true };
            else if (equals === 1) cut = { own: true }; else if (equals) cut = { by: '', own: true };
            use = `\${${p.prefix || ''}${p.name}${p.index || ''}${p.rest || ''}}`;
          }
          const m = USE.exec(use);
          // "${a[@]:1}" は、いくつの言葉になるか分からない
          if (!m || m[0] !== use || whole && ALL.test(m[1] || m[4] || m[3] || '')) return null;
          lost = valuesOf(m, u, 0).lost || lost;
          text += use;
        }
        const back = (/** @type {string} */ t) => t.replace(/[\ue100-\ue17f]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xe100));
        const list = fillAt(text, u, 0, '').map(shown);
        if (whole && !cut) return done(list.map((t) => [back(t)]), lost);
        // 決まった文字での区切り
        if (cut && cut.mark !== undefined) return done(list.map((t) => t.split(/** @type {any} */ (cut).mark).filter((x, k, all) => x || whole && k === all.length - 1).map(back)), lost);
        // zsh は、setopt shwordsplit や emulate sh をしていなければ、値を空白で分けない
        const { modes, marks, unsure, by } = cutters(Boolean(c.node.zsh) && !cut, u, 0, cut ? cut.by : undefined);
        if (unsure && !marks.length && modes.includes('1') && list.some((t) => /[^\w@%+=.\/-]/.test(back(t)))) return null;
        return done(by.flatMap((b) => list.map((t) => splitBy(t, /** @type {string} */ (b), whole).map(back))), lost || unsure && modes.includes('1'));
      };

    // コマンドに渡る言葉のうち、値がすべて分かるもの。$HOME は残す
    /** @param {any} w @param {any} c @returns {string[]} */
    function texts(w, c) {
      if (!w.dynamic) return [w.value];
      const plain = (/** @type {string} */ t) => !/[`]|\$(?!HOME\b)/.test(t);
      const array = /^"?\$(?:@|\{(?:@|\w+\[@\])\})"?$/.test(w.text || '');
      if (!w.parts || !array && !/`|\$\(/.test(w.value)) return !w.value.includes('$') || /`|\$\(/.test(w.value) ? [] : fillAt(w.value, spot(c), 0, '').map(shown).filter(plain).flatMap((t) => (/^"/.test(w.text || '"') ? [t] : split(t)));
      return (itemsOf([w], spot(c), 0) || []).flat().filter(Boolean).map((i) => show(i.v)).filter(plain);
    }
    /** @type {Map<any, any[]>} */
    const steppers = new Map();
    // 分かっている値と合わない条件があって、着くことのない所か。その条件の変数。sh -c '…' の中なら、外側も見る
    /** @param {Spot} u @returns {string} */
    const unmet = (u) => {
      if (hidden()) return '';
      const f = factsOf(u).find((x) => lookAt(x.name, u, 0).dead || idle(/** @type {any} */ ({ own: u })) && misses(x));
      const h = f ? null : hosts.get(hostOf(u.path));
      const at = h && h.at();
      return f ? f.said || `$${f.name}` : at && hostOf(at.path) !== hostOf(u.path) ? unmet(at) : '';
    };
    /** @param {any} w @param {any} c @returns {string[]} */
    function saidOf(w, c) {
      // ~root は /root、~alice は、ふつう /home/alice
      return (w.dynamic ? c ? texts(w, c) : [] : [w.value]).map((t) => (/^~[a-z_]/.test(w.text || '') ? t.replace(/^~root(?=\/|$)/, '/root').replace(/^~([a-z_][\w-]*)(?=\/|$)/, '/home/$1') : t));
    }
    /** @param {any} w @param {any} c @returns {string[]} */
    function placesOf(w, c) {
      const said = saidOf(w, c);
      const list = c && said.some((t) => /^(?:~|\$HOME)(?=\/|$)/.test(t)) ? atHome(said.map((t) => t.replace(/^(?:~|\$HOME)(?=\/|$)/, HOME)), null, spot(c), 0).map((t) => show(t).replace(/^\$HOME(?=\/|$)/, w.dynamic ? '$HOME' : '~')) : said;
      if (!c || list.every((t) => /^[\/~$-]|^$/.test(t)) || !puts.has('dir:')) return list.map(tidy);
      // docker exec c rm x のように、手元の cd が効かないもの
      const at = far(c) ? NONE : lookAt('dir:', spot(c), 0);
      // cd したかどうかが決まらないときは、どちらの場所も調べる
      return list.flatMap((t) => (/^[\/~$-]|^$/.test(t) ? [tidy(t)] : [...(at.lost || !at.list.length ? [t] : []), ...at.list.map((d) => { const to = placed(String(d), t); return to === null ? t : show(to).replace(/^\$HOME(?=\/|$)/, '~'); })]));
    }
    nears = nearly();
    // gzip などで、読めない形になっているものは、分からないものとする
    const openly = (/** @type {string[] | null} */ list) => (list && !list.some((t) => t.includes(PACK)) ? list.map(show) : null);
    const api = {
      // words に関わる if と case の、道の組み合わせ。それぞれは、node から、通る所の body への Map。なければ、空の Map が 1 つ
      /** @param {any[]} words @param {any} c @returns {Map<any, any>[]} */
      paths: (words, c) => {
        /** @type {Map<any, any>[]} */
        let out = [new Map()];
        const u = spot(c);
        const func = funcOf(u.path);
        const callers = func && callsOf(func) || [];
        if (!forksOf().size && callers.length < 2) return out;
        const names = sourcesOf(words.flatMap((w) => (w.dynamic ? namesIn(w.text) : [])));
        // f push ""; f status --force の $1 と $2 は、同じ呼び出しのものどうしだけを組み合わせる
        if (callers.length > 1 && callers.length <= MANY && names.has('@')) {
          const token = tokens.get(func) || { call: func };
          tokens.set(func, token);
          out = callers.map((s) => new Map([[token, s]]));
        }
        for (const [node, set] of forksOf()) {
          if (![...names].some((n) => n !== '@' && set.has(n)) || u.path.some((f) => f.node === node)) continue;
          // exit や return で終わる道は、通ってこない
          const ways = bodiesOf(node).filter((/** @type {any} */ b) => b && !fills(b, '\u0000'));
          if (node.type === 'case' ? !node.items.some((/** @type {any} */ i) => i.patterns.some((/** @type {any} */ p) => p.text === '*')) : !node.otherwise) ways.push(null);
          if (!ways.length || out.length > 1 && out.length * ways.length > MANY || ways.length > WAYS) continue;
          out = out.flatMap((m) => ways.map((/** @type {any} */ b) => new Map([...m, [node, b]])));
        }
        // 条件に合わず、ここに着かない道は除く
        // 調べるのは、道や呼び出しによって値の変わる変数についての条件だけ
        const picked = out.length > 1 ? [...out[0].keys()].flatMap((n) => [...forksOf().get(n) || ['@']]) : [];
        const known = picked.length ? [...new Set(factsOf(u).filter((f) => same(f.name, f.at, u)).map((f) => f.name))].filter((n) => { const from = rootsOf(n); return picked.some((x) => from.has(x)); }) : [];
        const live = known.length ? out.filter((way) => assume(way, () => !known.some((n) => lookIn(n, u, 0).dead))) : out;
        return live.length ? live : out;
      },
      // ${a[i]} と ${b[i]} のように、添字にした変数の、値の候補。assume に渡す形にする
      /** @param {any[]} words @param {any} c @returns {[string, string][]} */
      indexes: (words, c) => {
        /** @type {Map<string, number>} */
        const used = new Map();
        for (const w of words) for (const name of new Set([...w.text.matchAll(/\$\{\w+\[((?:[^\][]|\[[^\][]*\])*)\]\}/g)].flatMap((m) => inSum(m[1])))) used.set(name, (used.get(name) || 0) + 1);
        for (const [name, n] of used) {
          const v = n > 0 ? lookAt(name, spot(c), 0) : null;
          if (v && !v.lost && v.list.length > 1 && v.list.length <= MANY && v.list.every((x) => typeof x === 'string' && /^-?\w+$/.test(x))) return v.list.map((x) => [`$${name} ${v.list.join()}`, /** @type {string} */ (x)]);
        }
        return [];
      },
      // unread（中身の読めないもの）が先に動いて、b に書いた変数の値を変えていることがあるか。そのあとで値を入れ直していれば、変わらない
      doubtful: (/** @type {any[]} */ unread, /** @type {any} */ b) => {
        const u = spot(b);
        const late = unread.filter((a) => {
          if (a.node === b.node) return false;
          const p = spot(a);
          // 関数の中のものは、いつ動くか分からない
          return after(p, u) < 0 || [p, u].some((x) => x.path.some((f) => f.kind === 'func')) || shares(p.path, u.path, 'loop').length > 0;
        }).map(spot);
        if (!late.length) return false;
        const plainly = (/** @type {any} */ w) => !w.dynamic || !/`|\$\(/.test(w.value);
        // その変数の値を、必ず入れ直す所のうち、いちばん後ろ。もとになる変数があれば、それも合わせて、いちばん前のものを返す
        /** @param {string} name @param {Spot} at @param {number} deep @returns {Spot[] | null} */
        const since = (name, at, deep) => {
          if (deep > 4 || !VAR.test(name)) return null;
          const key = `${name} ${at.seq}`;
          return renewals.once(at.path, key, /** @type {Spot[] | null} */ (null), () => {
          /** @type {Put | null} */
          let last = null;
          for (const q of putsOf(name)) if (q.seq > 0 && reach(q, at, name) === 'sure' && (!last || after(q, last) > 0)) last = q;
          const own = last && [].concat(/** @type {Put} */ (last).head || []);
          const more = own && own.every(plainly) ? own.flatMap((/** @type {any} */ w) => (w.dynamic ? namesIn(w.value) : [])).map((n) => since(n, /** @type {Put} */ (last).own, deep + 1)) : [null];
          const out = last && !more.includes(null) ? [last, ...more.flat()] : null;
          return /** @type {Spot[] | null} */ (out);
          });
        };
        return !b.node.words.every((/** @type {any} */ w) => !w.dynamic || plainly(w) && namesIn(w.value).every((n) => { const all = since(n, u, 0); return all && all.every((s) => late.every((p) => after(s, p) > 0 && !shares(p.path, s.path, 'loop').length)); }));
      },
      // 値が空でないことを、[ -n "$x" ] などで確かめたあとか
      filled: (/** @type {string} */ name, /** @type {any} */ c) => { const u = spot(c); return factsOf(u).some((f) => f.name === name && !f.count && !f.index && !f.ok('') && same(name, f.at, u)); },
      // その道を通ったことにして、fn の中で値を調べる
      /** @template T @param {Map<any, any>} way @param {() => T} fn @returns {T} */
      assume,
      // その言葉が、呼び出しの確かな関数の引数や、変数に入れた値だけから、to になりうるか
      /** @param {any} w @param {any} c @param {boolean} head @param {string[]} to @returns {boolean} */
      grounded: (w, c, head, to) => { const all = posed({ strict: true }, () => api.pieces(w, c, head)); return Boolean(all) && all.list.some((/** @type {string[]} */ l) => l.join('\u0001') === to.join('\u0001')); },
      // コマンドの言葉を、変数の値に影響しない範囲で置き換えたとき、fn の中だけ、番号のつながりを list で読み直す。値は、もう調べたものを使う。
      // share は、つながりが変わっても、変数の値が変わらないとき
      /** @template T @param {any[]} list @param {boolean} share @param {() => T} fn @returns {T} */
      during: (list, share, fn) => {
        const before = { flow, passed, passing, turns, left };
        // 通り道の番号は、つながりを読むたびに付け直す
        ({ passed, passing, turns, left } = { passed: new Map(), passing: new Set(), turns: 0, left: LIMIT });
        flow = lazily(list);
        try { return share ? fn() : memo.fresh(fn); } finally { ({ flow, passed, passing, turns, left } = before); }
      },
      // if や case の別々の道にあって、どちらか片方しか動かない 2 つのコマンドか
      /** @param {any} a @param {any} b */
      apart: (a, b) => {
        const p = spot(a).path, q = spot(b).path;
        for (let k = 0; k < p.length && k < q.length; k++) {
          if (p[k].node !== q[k].node) return k > 0 && apartIn(p[k - 1].node, p[k], q[k]);
          if (p[k].kind === 'loop' || p[k].kind === 'func') return false;
        }
        return false;
      },
      // どの関数にもなりうる、変数で書いた名前。words[0] を返す
      opens: () => (anyCall ? heads.filter(({ word, path }) => open(word, path, 0)).map((h) => h.word) : []),
      // 出力する文字を、読めるもの
      speaks: (/** @type {string} */ name) => /^(?:echo|printf|print)$/.test(name) || name in PASS,
      look: (/** @type {string} */ name, /** @type {any} */ c) => lookAt(name, spot(c), 0),
      // 丸ごとが 1 つの変数の "$c" や "${c:-ls}" の値が、すべて分かるか。変数でなければ null
      clear: (/** @type {string} */ text, /** @type {any} */ c) => {
        const m = USE.exec(text);
        if (!m || m[0] !== text) return null;
        const v = valuesOf(m, spot(c), 0);
        return !v.lost && v.list.length > 0;
      },
      // ここまでの条件に合わないので、着くことのない所か。その条件の変数
      // その for の中が、1 回も動かないか
      still,
      never: (/** @type {any} */ c) => unmet(spot(c)),
      // その文の手前で、必ず終わったり抜けたりするか
      away: (/** @type {any} */ node) => { const at = where.get(node); return Boolean(at) && away(at); },
      // 関数を呼ぶ所で、中の readonly への代入が必ず失敗するか
      fails: (/** @type {any} */ node) => plains.length > 0 && failures().some((f) => f.straight && f.call && /** @type {any} */ (f.call).node === node && runs(funcOf(f.from.path), f.call) === 'sure' && f.names.some((x) => lockedAt(x, f.from) === 'sure')),
      // 変数の入った言葉が、いくつのどんな言葉になるか。値の候補ごとに返す。空の変数は []、o='-r -f' の $o は ['-r', '-f']。
      // lost は、分からない値になることもあるか。${x:--delete} は、-delete のほかに、x の値になることもある。何も分からなければ null
      /** head は、コマンドの名前になる言葉か @param {any} w @param {any} c @param {boolean} [head] @returns {{ list: string[][], lost: boolean } | null} */
      pieces: (w, c, head = false) => {
        if (!w.dynamic || !w.parts.length) return null;
        const u = spot(c);
        // 要約と注意で、同じ言葉を何度も聞かれる
        return asName(head, () => bits.keep(w, u, () => {
        ahead = new Map();
        // $((i++)) のように、値を進めるものを書いた言葉だけを、覚えておく
        if (!steppers.has(c.node)) steppers.set(c.node, c.node.words.map((/** @type {any} */ x) => ({ at: x.start, steps: [...stepsIn(x)] })).filter((/** @type {any} */ x) => x.steps.length));
        for (const x of steppers.get(c.node)) { if (x.at >= w.start) break; for (const [name, n] of x.steps) ahead.set(name, (ahead.get(name) || 0) + n); }
        try { return piecesOf(w, c, u); } finally { ahead = new Map(); }
        }));
      },
      // zsh で、1 つの番号をいくつもの所につなげるか。emulate sh や unsetopt multios をしたあとは、つなげない
      multios: (/** @type {any} */ node) => { const u = where.get(node); return !u || lookAt('zsh:multios', u, 0).list.includes('1'); },
      texts,
      // r$(echo m) のように、$( ) をつないだ言葉。分からないところが残れば、known は false
      joined: (/** @type {any} */ w, /** @type {any} */ c) => (filledIn([w], w.value, spot(c), 0, 'hole') || []).map((t) => ({ text: show(t), known: !t.includes('\u0005') })),
      // 値の丸ごとが、ファイルなどから読んだものを出す $( ) のとき、書いてあるとおりのもの
      unsaid: (/** @type {string} */ text, /** @type {any} */ c) => readBy(text, spot(c)),
      doc: (/** @type {any} */ r, /** @type {any} */ c) => asName(true, () => docOf(r, spot(c), 0)).map(shown), // シェルに読ませる文
      // code は、コマンドとして読まれる文か
      fill: (/** @type {string} */ text, /** @type {any} */ c, row = false, code = false) => (text.includes('$') ? asName(code, () => fillAt(text, spot(c), 0, row ? 'row' : '')).map(shown) : [text]),
      // bash -c "${a[@]}" で、コマンドとして読まれる 1 つ目の要素。"${a[@]}" の形でなければ null
      first: (/** @type {string} */ text, /** @type {any} */ c) => {
        const m = /^\$(?:(@)|\{(?:(@)|(\w+)\[@\])\})$/.exec(text);
        if (!m) return null;
        const name = m[3] || '@';
        const v = lookAt(name, spot(c), 0);
        const all = m[3] && named(name, spot(c)).every((n) => maps.get(n) === true);
        const list = v.list.flatMap((x) => (typeof x === 'string' ? [x] : x.filter(Boolean).slice(0, all ? MANY : 1).map((i) => i.v)));
        return { list: [...new Set(list)].map(show), lost: v.lost, none: !v.lost && !list.length };
      },
      // echo や cat <<EOF が出力する文字と、$( ) や <( ) の出力。分からなければ null
      // out は、> でファイルに書くものも読むか
      said: (/** @type {any} */ node, /** @type {any} */ c, out = false) => { return openly(saidBy(node, spot(c), 0, out)); },
      // そのコマンドが受け取るもの。word は、/dev/fd/3 のような言葉から読むとき。番号や <( ) でなければ null
      ends: (/** @type {any} */ node, /** @type {any} */ word = null) => (word ? flow.opened(word) : flow.given(node)),
      // パイプの前のコマンドから、そのまま受け取っているか
      direct: (/** @type {any} */ node) => flow.given(node).some((/** @type {any} */ e) => e.kind === 'pipe' && !e.r),
      reaches: (/** @type {any} */ node) => flow.fed(node),
      calm,
      // その名前のファイルに、手前で書いた中身。lost は、ほかの中身になることもあるか。書いていなければ null
      // web は、ダウンロードしたままの、中身を見ていないもの。dark は、ここに書いたコマンドが作ったか変えたもので、中身を読み取れず、見てもいないもの
      stored: (/** @type {any} */ w, /** @type {any} */ c, /** @type {any} */ by = null) => {
        // コマンドの名前の所に書いた $action は、値に / がなければ、ファイルではなく、コマンドの名前
        if (c.info.nameWord === w && w.dynamic && !w.value.includes('/') && pathsOf(w, spot(c)).some((k) => !/^file:(?:$|.*[\/$])/.test(k))) return null;
        const v = fileAt(w, spot(c), 0, by && where.get(by));
        const list = v ? v.list.filter((t) => !t.includes(PACK)) : [];
        return v && { list: [...new Set(list.map((t) => show(unmarked(t))))].filter(Boolean), lost: v.lost || list.length < v.list.length, web: v.list.some((t) => t.includes(WEB)), dark: v.list.some(dim), names: v.list.every((t) => t.split(NAMES).join('').trim() === '') };
      },
      // bash "$x" の x や、bash $(cat f) が、中身を読み取れないファイルから読んだ名前か
      unlisted: (/** @type {any} */ w, /** @type {any} */ c) => {
        const m = /^"?\$(?:(\w+)|\{(\w+)(?:\[[^\]]*\])?\})"?$/.exec(w.text), n = m ? null : soleOf(onlyCommand(w.parts || []));
        return m ? lookAt(`murk:${m[1] || m[2]}`, spot(c), 0).list.includes('1') : Boolean(n) && catsUnlisted(n, spot(c), 0);
      },
      // 書いていないファイルが、git clone や、ダウンロードした tar などで取ってきたディレクトリの中のものか。'web' か 'dark' か空
      origin: (/** @type {any} */ w, /** @type {any} */ c, inner = false) => { const how = !inner && fileAt(w, spot(c), 0) ? '' : originOf(w, spot(c), inner); return how === WEB ? 'web' : how ? 'dark' : ''; },
      // x だけで動かす、/usr/local/bin/x などに置いたファイル
      onPath: (/** @type {string} */ name) => (stored ? BIN.map((d) => `file:${d}/${name}`).filter((k) => puts.has(k)).slice(0, 1).map(wordAt)[0] || null : null),
      // そのコマンドが、ひとりでに動く場所に書いたファイルと、書いたあとの中身
      wrote: (/** @type {any} */ node) => (wroteBy.get(node) || []).map(({ id, at }) => { const v = lookAt(id, at, 0), list = v.list.map(String); return { path: id.slice(5), list: list.filter((t) => !t.includes(PACK) && !t.includes(GONE)).map((t) => show(unmarked(t))).filter(Boolean), web: list.some((t) => t.includes(WEB)), dark: list.some(dim) }; }),
      // bash f の f の中を調べるときに渡す、外で書いたもの。code は、その中身
      seeds: (/** @type {any} */ c, /** @type {string} */ code) => {
        if (!stored && !fetching) return [];
        const u = spot(c), bare = links || [...filed].some((t) => t && code.includes(t)) || /[*?]/.test(code);
        const all = !bare ? [] : [...puts.keys()].filter((k) => FILED.test(k) && !/[$`]/.test(k));
        const far = [...broughtFrom].flatMap(([d, list]) => { const last = list.filter((x) => after(x.at, u) < 0).pop(); return last ? [/** @type {[string, string[], boolean]} */ ([`from:${d}`, [last.how], false])] : []; });
        return [...far, ...(all.length && moves ? [...all, 'dir:', 'rel:'].filter((k) => puts.has(k)) : all).flatMap((k) => { const v = lookAt(k, u, 0), list = v.list.filter((t) => typeof t === 'string'); return list.length || v.lost && /^(?:dir|rel):/.test(k) ? [/** @type {[string, string[], boolean]} */ ([k, /** @type {string[]} */ (list), v.lost && FILED.test(k)])] : []; })];
      },
      // find -exec bash {} の {} に入る、手前で書いたファイルの名前
      fits: (/** @type {any} */ w, /** @type {any} */ c) => {
        const list = nears.among(w, c, filedNames());
        return list.map((/** @type {string} */ t) => ({ value: t, text: t, dynamic: false, parts: [] }));
      },
      net: isNet,
      // $( ) や <( ) の中が、ダウンロードしたものを出すか
      fetched: (/** @type {any} */ body) => isNet(flow.caught(body)),
      // その言葉が、ダウンロードしたものになるか。$(curl …) と、x=$(curl …) のあとの $x
      netted: (/** @type {any} */ w, /** @type {any} */ c) => { const body = w.parts && onlyCommand(w.parts); return body ? isNet(flow.caught(body)) : Boolean(w.dynamic) && netBy(w.value, spot(c)); },
      // その言葉が表す場所。/dev/./sda は /dev/sda に、cd /etc のあとの passwd は /etc/passwd にそろえる。text は、書いてあるとおりのときの見せ方
      // find が必ず見つけるもの
      found: (/** @type {any} */ c) => nears.found(c),
      /** @param {any} w @param {any} c @returns {string[]} */
      places: (w, c) => {
        const all = placesOf(w, c);
        if (!c) return all;
        const list = [...new Set([...all, ...nears.near(w, c)])];
        return [...new Set([...list, ...nears.follow([...saidOf(w, c), ...list], c)])];
      },
      // 書いてある値だけの場所。* に合うものなどは入れない
      /** @param {any} w @param {any} c @returns {string[]} */
      written: (w, c) => placesOf(w, c),
      // その代入が、readonly にした変数へのもので、必ずエラーになるか。own は、declare や local で書いたものか
      locked: (/** @type {any} */ node, /** @type {string} */ name, own = false) => { const at = where.get(node); return !at || own && node.zsh && funcOf(at.path) ? '' : lockedAt(name, at); },
      // eval の中身が、どの呼び出しでも、すべて分かるか
      heard: (/** @type {any} */ node) => evals.has(node) && !/** @type {any[]} */ (evals.get(node)).includes(null),
      // eval "$c" の中身が 1 つに決まれば、その文字と、読んだもの
      // readonly -f f のあとの f() { … } のように、作り直せない関数
      refused: () => [...funcs.keys()].filter((f) => f.name && lockedAt(`${f.name.value}()`, /** @type {Spot} */ (where.get(f))) === 'sure'),
      evaled: (/** @type {any} */ node) => told.get(node) || null,
      // その行を読むときの、エイリアス（alias-scope.js）
      aliases: {
        any: [...puts.keys()].some((k) => /^(?:[gs]?alias|hash):/.test(k)),
        // hash -p で覚えさせた場所。次の行からではなく、次のコマンドから効く。覚えさせていなければ、中身は null
        hashed: (/** @type {string} */ name, /** @type {any} */ node) => { const u = puts.has(`hash:${name}`) && where.get(node); const v = u ? lookAt(`hash:${name}`, u, 0) : null; return { list: v && v.list.length ? v.list.map((x) => String(x) || null) : [null], lost: false }; },
        // 名前の一覧。kind は、alias: か galias: か salias:
        names: (/** @type {string} */ kind) => [...puts.keys()].flatMap((k) => (k.startsWith(kind) && k !== `${kind}*` ? [k.slice(kind.length)] : [])),
        // そのコマンドのある行。関数の中のものは、作った所の行になる。分からなければ null
        /** @param {any} node @returns {Spot | null} */
        line: (node) => {
          const at = where.get(node);
          return at ? lineAt(at.path) : null;
        },
        // すべての行の、終わったあと
        last: () => ({ path: [{ kind: 'list', node: asts[0], at: asts[0].items.length }], seq: Infinity }),
        // 中身の候補。null は、付いていないとき。lost は、分からない中身のこともあるとき
        at: (/** @type {string} */ id, /** @type {Spot} */ u) => { const v = lookAt(id, u, 0); return { list: v.list.map((t) => (t === NONAME ? null : show(String(t)))), lost: v.lost }; },
        // エイリアスが働くか。null は、書いてあることだけでは決まらないとき
        live: (/** @type {Spot} */ u) => { const v = lookAt('alias?', u, 0); return v.list.includes('1') ? true : v.lost ? null : false; },
      },
      // ( ) や $( ) の中のように、エラーになっても、外のスクリプトは続くところか
      apartAt: (/** @type {any} */ node) => { const at = where.get(node); return !at || at.path.some((/** @type {any} */ f) => f.kind === 'sub'); },
      file: isFile,
      // 通り道から出てくる文字。分からなければ null
      pours: (/** @type {any} */ pipe, /** @type {any} */ c) => { return openly(asName(true, () => poursOut(pipe, spot(c), 0))); },
      // $( ) の中が、端末や /dev/null から受け取ったものを出すだけか。surely は、標準入力のままの端末を除く
      empty: (/** @type {any} */ body, surely = false) => (surely ? shut(flow.caught(body), true) : calm(flow.caught(body))),
      output: (/** @type {any} */ body, /** @type {any} */ c) => { return openly(output(body, spot(c), 0)); },
    };
    return api;
  }

  // of=$(echo a) や -o$x のように、つなげて書いたオプションの、値だけの言葉
  /** @param {any} o */
  function optWord(o) {
    const w = o.valueWord;
    const span = o.valueSpan;
    if (!span || span.start === w.start) return { ...w, value: o.value };
    const parts = w.parts.filter((/** @type {any} */ p) => p.end > span.start).map((/** @type {any} */ p) => (p.start < span.start && p.type === 'text' ? { ...p, value: p.value.slice(span.start - p.start), start: span.start } : p));
    return { ...w, parts, value: o.value, text: o.valueText, start: span.start, end: span.end, assign: undefined };
  }

  root.VarValues = { amid, seeded: () => around.length > 0, of, poured, onlyCommand, reads, optWord };
})(typeof window !== 'undefined' ? window : globalThis);
