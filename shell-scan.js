/*
 * 書いた文字を読む、小さな道具。PowerShell 版と同じファイル。
 *   C、uncode     文の中で、コードとして見せる所の印
 *   hiddenIn      見えない文字が混ざっているときの注意
 *   signalName    シグナルの名前と番号
 *   sixIn         [ ] で囲んだ IPv6 のアドレス
 *   sedScan       sed の命令。書き込むファイルと、動かすコマンド、エラーになる理由など
 *   sqlParts      SQL を文ごとに分けたもの
 */
(function (root) {
  'use strict';

  // 入力した文字を、画面でコードとして見せる印を付ける（app.js が <code> にする）
  const MAX = 80;
  // 画面に出しても見えない文字は、<U+200B> のように書く。\u0001 と \u0002 は、上の印と混ざらないようにもなる。
  // 絵文字をつなぐ \u200d は、消すと別の絵になるので、つながった絵文字ごと残す
  const EMOJI = '\\p{Extended_Pictographic}[\\ufe0f\\u{1f3fb}-\\u{1f3ff}]*';
  const HIDDEN = new RegExp(`(${EMOJI}(?:\\u200d${EMOJI})+)|[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f-\\u009f\\u00ad\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u2064\\u2066-\\u2069\\ufeff]`, 'gu');
  const seen = (/** @type {string} */ s) => s.replace(HIDDEN, (c, emoji) => emoji || `<U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}>`);
  const C = (s) => `\u0001${seen(String(s).length > MAX ? `${String(s).slice(0, MAX)}…` : String(s))}\u0002`;
  const uncode = (s) => s.replace(/[\u0001\u0002]/g, '');
  // 文章やウェブページからコピーすると混ざることのある、見えない文字の注意。\u001b は、色の印（\u001b[31m など）ならわざと書くことがあるので出さない。画面を消したり、前の行に戻ったりする印と、文字を見えなくする印（\u001b[8m）は、中身を隠すのに使えるので出す。sh は、文の中での呼び名
  const colors = (/** @type {string} */ src, /** @type {string} */ c, /** @type {number} */ at) => c === '\u001b' && /^\u001b\[(?!(?:\d*;)*0*8[;m])[\d;]*m/.test(src.slice(at, at + 40));
  function hiddenIn(/** @type {string} */ src, /** @type {string} */ sh) {
    const list = [...src.matchAll(HIDDEN)].filter((m) => !m[1] && !colors(src, m[0], m.index));
    return list.length ? { level: 'pitfall', text: `見えない文字（${[...new Set(list.map((m) => C(m[0])))].slice(0, 5).join('、')}）が混ざっています。${sh}は、名前や値の一部として扱うので、見た目とは違うものを指します。わざと入れた文字なら、消すと値が変わります`, start: list[0].index, end: list[0].index + 1, fix: 'hidden' } : null;
  }
  const dropHidden = (/** @type {string} */ src) => src.replace(HIDDEN, (c, emoji, at) => emoji || (colors(src, c, at) ? c : ''));

  const SIGNALS = {
    HUP: [1, '端末などとの接続が切れたことを知らせる。設定を読み直させるのにもよく使う'],
    INT: [2, 'Ctrl+C と同じ割り込み'],
    QUIT: [3, '終わらせて、異常終了の記録（コアファイル）を残させる。Java は終わらずに、スレッドダンプを出力する'],
    KILL: [9, '強制的に終わらせる。相手は後始末ができない'],
    USR1: [10, '意味はプログラムが決める'],
    USR2: [12, '意味はプログラムが決める'],
    TERM: [15, '終わるように頼む。相手は後始末をしてから終われる'],
    CHLD: [17, '子プロセスの状態が変わったことを知らせる'],
    CONT: [18, '止めていたものを、また動かす'],
    STOP: [19, '一時的に止める'],
    TSTP: [20, 'Ctrl+Z と同じ一時停止'],
  };
  function signalName(s) {
    const v = String(s).toUpperCase().replace(/^SIG/, '');
    if (SIGNALS[v]) return { name: v, num: SIGNALS[v][0], desc: SIGNALS[v][1] };
    const hit = Object.entries(SIGNALS).find(([, x]) => String(x[0]) === v);
    if (hit) return { name: hit[0], num: hit[1][0], desc: hit[1][1] };
    if (v === '0') return { name: '0', num: 0, desc: '何も送らず、プロセスがあるかどうかだけを確かめる' };
    if (/^\d+$/.test(v)) return Number(v) <= 64 ? { name: v, num: Number(v), desc: '' } : null;
    return ALL_SIGNALS.test(v) && v !== 'EXIT' ? { name: v, num: null, desc: '' } : null;
  }

  // シグナルとして書けない番号や名前か。説明のない名前（PWR など）もあるので、signalName で見つからないだけでは決めない
  const ALL_SIGNALS = /^(?:SIG)?(?:HUP|INT|QUIT|ILL|TRAP|ABRT|IOT|BUS|FPE|KILL|USR[12]|SEGV|PIPE|ALRM|TERM|STKFLT|CHLD|CLD|CONT|STOP|TSTP|TTIN|TTOU|URG|XCPU|XFSZ|VTALRM|PROF|WINCH|IO|POLL|PWR|SYS|INFO|EMT|LOST|UNUSED|EXIT|RTM(?:IN|AX)(?:[-+]\d+)?)$/i;
  /** @param {string} s */
  const notSignal = (s) => (/^\d+$/.test(s) ? Number(s) > 64 : /^[A-Za-z][\w+-]*$/.test(s) && !ALL_SIGNALS.test(s));

  // 区切りの文字までを、\ で消した区切りを飛ばして読む。regex なら、[ ] の中の区切りも飛ばす（s/[/]/x/。sed 4.9 で確かめた）
  /** @param {string} s @param {number} i @param {string} d @param {boolean} [regex] @returns {[string, number] | null} */
  function until(s, i, d, regex = false) {
    let out = '';
    while (i < s.length) {
      if (s[i] === '\\' && i + 1 < s.length) { out += s[i + 1] === d && d !== '/' ? s[i + 1] : s.slice(i, i + 2); i += 2; continue; }
      if (s[i] === d) return [out, i + 1];
      const set = regex && s[i] === '[' ? /^\[\^?\]?(?:\[([:.=])[\s\S]*?\1\]|[^\]])*\]/.exec(s.slice(i)) : null;
      if (set && !set[0].includes('\n')) { out += set[0]; i += set[0].length; continue; }
      if (regex && s[i] === '[') return null;
      out += s[i++];
    }
    return null;
  }

  // 画面などに出すだけの場所
  const SCREEN = /^\/dev\/(?:std(?:out|err)|tty\d*|console|fd\/[12]|pts\/\d+)$/;
  // 書いても、ファイルなどが何も変わらない場所。/dev/shm/x のような普通のファイルと、/dev/fd/3 のような、先がファイルかもしれない番号は入れない
  const NOWHERE = /^(?:-|\/dev\/(?:null|zero|full|std(?:out|err)|tty\d*|console|fd\/[12]|pts\/\d+))$/;
  // ディスクを表すもの。開くだけでは、中身は消えない
  // テープは、カーネルの一覧（devices.txt）にある名前と、ほかの Unix の rmt
  const TAPE = 'n?(?:st|ht|osst|pt)\\d|tape|n?rmt/?\\d|(?:n|z|nz|raw|nraw)?[rq]ft\\d|n?tpqic\\d|r?mt\\d';
  // /dev/sda/ や /dev/sda/. は、ディスクの名前にはならず、エラーになる
  const DISK = new RegExp(`^(?!.*/\\.?$)/dev/(?:sd|hd|vd|xvd|nvme|mmcblk|r?disk|md|mapper/|dm-|loop\\d|nbd\\d|zd\\d|z?ram\\d|sr\\d|dasd|pmem|bcache|drbd|rbd|zvol/|fd\\d|floppy|cdrom|cdrw|dvd|root$|scd\\d|sg\\d|bsg/|mtd|ubi|block/|cciss/|ida/|etherd/|xd[a-z]|${TAPE})`);
  // 直接書き込む先の呼び方
  const media = (/** @type {string} */ f) => (new RegExp(`^/dev/(?:${TAPE})`).test(f) ? 'テープ' : 'ディスク');
  /**
   * http://[::1]:80 や user@[::1] のような、[ ] で囲んだ IPv6 のアドレスを探す。
   * addr は中身、ok は正しいアドレスか、lead は前に付けたもの、rest は後ろに付けたもの
   * @param {string} text @returns {{ addr: string, ok: boolean, lead: string, rest: string } | null}
   */
  function sixIn(text) {
    const m = /^((?:\w[\w+.-]*:(?:\/\/)?)?(?:[^@/\s]*@)?)\[(?=[^\]]*:[^\]]*:)([0-9a-fA-F:.]+)((?:%[\w.-]+)?)\](?=[:/]|$)/.exec(text);
    if (!m) return null;
    // 終わりの 4 つの数（1.2.3.4）は、2 組分
    const t = m[2].replace(/(^|:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/, (all, a, ...n) => (n.slice(0, 4).every((x) => Number(x) < 256) ? `${a}0:0` : all));
    const halves = t.split('::');
    const list = halves.flatMap((h) => (h ? h.split(':') : []));
    const ok = halves.length < 3 && list.every((g) => /^[0-9a-fA-F]{1,4}$/.test(g)) && (halves.length === 2 ? list.length < 8 : list.length === 8);
    return { addr: m[2] + m[3], ok, lead: m[1], rest: text.slice(m[0].length) };
  }
  /**
   * sed の命令を 1 つずつ読む。prints は、-n を付けても何かを表示する命令（p、=、s///p など）があるか。
   * why は、エラーになるときの理由（sed 4.9 で確かめた）。bad は、sed にない命令の文字。
   * opened は、エラーになる前に w で開いた、書き込み先のファイル（開いた時点で空になる）。clears は、どの行にも何も残らないか。most は、はじめの何行かしか残らないか
   * @param {string} src @param {{ extended?: boolean, part?: boolean, quiet?: boolean }} [how] extended は -E があるか。part は、-f のファイルに続きがあるか。quiet は -n があるか
   * @returns {{ prints: boolean, bad: string, why: string, opened: string[], runs: (string | null)[], clears: boolean, most: boolean }}
   */
  function sedScan(src, { extended = false, part = false, quiet = false } = {}) {
    let i = 0;
    let prints = false;
    /** @type {string[]} */
    const opened = [];
    // 動かすコマンド。null は、読み込んだ行をそのまま動かすもの
    /** @type {(string | null)[]} */
    const runs = [];
    let old = '';
    const stop = (/** @type {string} */ why, bad = '') => ({ prints, bad, why, opened, runs, clears: !why && (gone || (quiet || blanked) && !prints), most: !why && most });
    // すべての行を消す d があるか、すべての行を空にする z のあとか。それまでに、条件で飛ばすことがあれば、分からない
    let gone = false;
    let blanked = false;
    let maybe = false;
    // N;d や 1!d のように、行の終わりか、選んだ 1 行だけが残るものか。pulled は、飛ばすことのあるものが、N だけか
    let most = false;
    let pulled = true;
    let stepped = false; // 1~1 のように、どの行も選ぶものか
    /** @type {{ first: number, step: number } | null} */
    let jump = null; // 2~3 のように、とびとびに選ぶもの
    const FEW = 10; // 残る行が、これまでなら、ほとんど消えるとみなす
    /** @type {boolean[]} */
    const blocks = [];
    let re = ''; // 最後に読んだ、行を選ぶ正規表現
    // 行を選ぶ書き方（3、$、/…/、\%…%、+5、~4）を 1 つ読む。なければ ''、閉じていなければ null
    const address = () => {
      const m = /^(?:[+~]?\d+|[+~]|\$)/.exec(src.slice(i));
      if (m) {
        i += m[0].length;
        const step = /^\d/.test(m[0]) ? /^[ \t]*~[ \t]*\d*/.exec(src.slice(i)) : null;
        if (step) i += step[0].length;
        jump = step ? { first: Number(m[0]), step: Number(step[0].replace(/\D/g, '')) } : null;
        stepped = Boolean(jump && jump.step === 1 && jump.first <= 1);
        return !/^0+$/.test(m[0]) ? m[0] : step && /[1-9]/.test(step[0]) ? '1' : '0';
      }
      re = '';
      const at = src[i] === '/' ? 1 : src[i] === '\\' ? 2 : 0;
      if (!at) return '';
      const r = src[i + at - 1] ? until(src, i + at, src[i + at - 1], true) : null;
      if (!r || BROKEN.test(src.slice(i + at, r[1]))) return null;
      i = r[1] + (/^(?:[ \t]*[IM])*/.exec(src.slice(r[1])) || [''])[0].length;
      re = r[0];
      return groupsOf(r[0]) < 0 ? '(' : '/';
    };
    const line = () => { const m = (/^[^\n]*/.exec(src.slice(i)) || [''])[0]; i += m.length; return m.trim(); };
    const blank = () => { i += (/^[ \t]*/.exec(src.slice(i)) || [''])[0].length; };
    // 正規表現の ( ) の組の数。閉じていないものや、余分なものがあれば -1
    const groupsOf = (/** @type {string} */ re) => {
      const [open, close] = extended ? ['(', ')'] : ['\\(', '\\)'];
      let n = 0;
      let deep = 0;
      for (const x of re.match(/\\[\s\S]|\[\^?\]?(?:\[([:.=])[\s\S]*?\1\]|[^\]])*\]|[\s\S]/g) || []) {
        if (x === open) { n++; deep++; } else if (x === close && --deep < 0) return -1;
      }
      return deep ? -1 : n;
    };
    const UNPAIRED = `${C(extended ? '( )' : '\\( \\)')} の組が、そろっていない`;
    // 正規表現の途中に、そのまま書いた改行
    const BROKEN = /(?:^|[^\\])(?:\\\\)*\n/;
    const OPEN = '行を選ぶ正規表現が閉じていない';
    // w の書き込み先を読む。名前がなければ false
    const file = () => {
      const to = line();
      if (SCREEN.test(to)) prints = true; else if (to && !opened.includes(to)) opened.push(to);
      return Boolean(to);
    };
    const NAMELESS = (/** @type {string} */ c) => `${C(c)} の後ろに、ファイルの名前がない`;
    let depth = 0;
    /** @type {string[]} */
    const marks = [];
    /** @type {string[]} */
    const jumps = [];
    while (i < src.length) {
      if (/[\s;]/.test(src[i])) { i++; continue; }
      stepped = false;
      jump = null;
      const from = address();
      if (from === null) return stop(OPEN);
      if (from === '(') return stop(UNPAIRED);
      if (/^[+~]/.test(from)) return stop(`${C(from)} を、${C(',')} の後ろではない所に書いている`);
      let to = '';
      blank();
      if (from && src[i] === ',') {
        i++;
        blank();
        const next = address();
        if (next === null) return stop(OPEN);
        if (next === '(') return stop(UNPAIRED);
        if (!next) return stop(`${C(',')} の後ろに、どこまでかを書いていない`);
        to = next;
        blank();
      }
      const zero = from === '0' && to !== '/'; // 0r だけは、最初の行の前に入れる書き方
      if (zero && !/^r/.test(src.slice(i))) return stop(`行の指定の ${C('0')} は、${C('0,/…/')} の形でだけ使える`);
      const not = src[i] === '!';
      if (not) { i++; blank(); if (src[i] === '!') return stop(`${C('!')} を 2 つ続けて書いている`); }
      const c = src[i++];
      if (c === undefined) return stop('することを書いていない');
      if (/[;\n]/.test(c)) return stop(`${c === ';' ? `${C(';')} の前` : '行の終わり'}に、することを書いていない`);
      // 1~1、/./、/^/ のように、どの行にも（/./ は、空の行のほかに）合うもの
      const every = !to && (stepped || from === '/' && /^(?:\^|\$|\.|(?:\^?\.\*\$?))$/.test(re));
      const whole = !not && blocks.every(Boolean) && (!from || from === '1' && to === '$' || every);
      const always = whole && !maybe;
      if (c === '{') { depth++; blocks.push(always); continue; }
      if (c === '#') { if (from) return stop('コメントの前に、行の指定がある'); line(); continue; }
      if (c === '}') {
        if (!depth) return stop(`${C('}')} に合う ${C('{')} がない`);
        if (from) return stop(`${C('}')} の前に、行の指定がある`);
        depth--;
        blocks.pop();
      } else if (c === ',') return stop(`${C(',')} の使い方が正しくない`);
      else if (!/[a-zDFGHLNPQRTW=:]/.test(c) || /[fjkmou]/.test(c)) return stop(`sed の命令にない ${C(c)} がある`, c);
      // L は、読むときは通り、動かしたときにエラーになる
      if (c === 'L') old = 'L';
      if (/[dD]/.test(c) && always && !prints) gone = true;
      // 選んだ行を消す（! があれば、選んだ行だけを残す）と、ほとんど残らないか。2~1 は 2 行目からあと、1~5 は 5 行に 1 行、2~0 は 2 行目だけを選ぶ
      const few = jump && !to ? (not ? !jump.step || jump.step >= 5 : jump.step === 1 && jump.first > 1 && jump.first <= FEW + 1)
        : not ? !to && /^(?:\d+|\$)$/.test(from) || from === '1' && Number(to) <= FEW : Number(from) > 1 && Number(from) <= FEW + 1 && to === '$';
      if (c === 'd' && !prints && (pulled && whole || !maybe && blocks.every(Boolean) && few)) most = true;
      if (c === 'z' && always) blanked = true;
      if (/[btTnqQ]/.test(c)) pulled = false;
      // $!N は、最後の行では動かないので、そこで終わることはない
      if (/[btTnNqQ]/.test(c) && !(c === 'N' && not && from === '$' && !to)) maybe = true;
      if (/[sGgxyN]/.test(c)) blanked = false;
      if (/[pPl=aicFrRe]/.test(c)) prints = true;
      if (c === 's' || c === 'y') {
        const d = src[i++];
        if (d === undefined || d === '\n' || d === '\\') return d === '\\' ? { prints: true, bad: '', why: '', opened, runs, clears: false, most: false } : stop(`${C(c)} の後ろに、置き換える中身がない`);
        const OPENED = `${C(`${c}${d}`)} の書き方が、終わりの ${C(d)} で閉じていない`;
        const a = until(src, i, d, c === 's');
        const b = a && until(src, a[1], d);
        if (!a || !b || BROKEN.test(src.slice(i, b[1]))) return stop(OPENED);
        i = b[1];
        if (c === 'y') {
          // \\ や \n や \t と、\ で消した区切りは、1 文字と数える。\x41 のような書き方があれば、数えない
          const size = (/** @type {string} */ t) => [...t.replace(/\\[\\nafvt/]/g, '_')].length;
          if (!/\\[cdox]/.test(a[0] + b[0]) && size(a[0]) !== size(b[0])) return stop(`${C('y')} の、置き換える前と後の文字の数が違う`);
        } else {
          let seen = '';
          for (;;) {
            blank();
            const f = src[i];
            if (f === undefined || /[;\n}#]/.test(f)) break;
            if (f === 'w') { i++; if (!file()) return stop(NAMELESS('w')); break; }
            const n = (/^\d+/.exec(src.slice(i)) || [''])[0];
            if (n ? /\d/.test(seen) : /[gp]/.test(f) && seen.includes(f)) return stop(n ? `${C('s')} の後ろに、何番目かの数を 2 つ書いている` : `${C('s')} の後ろに、${C(f)} を 2 つ書いている`);
            if (n && !Number(n)) return stop(`${C('s')} の後ろの、何番目かの数が ${C(n)} になっている`);
            if (!n && !/[gpiIMme]/.test(f)) return stop(`${C('s')} の後ろに、書けない文字 ${C(f)} がある`);
            if (/[IiMm]/.test(f) && !a[0]) return stop(`${C('s')} の、探す文字を空にしたときに書けない ${C(f)} がある`);
            if (/[pe]/.test(f)) prints = true;
            if (f === 'e') runs.push(null, /\\\d|(?:^|[^\\])&/.test(b[0]) ? '' : b[0].replace(/\\([\s\S])/g, '$1'));
            seen += n || f;
            i += (n || f).length;
          }
          // 正規表現は、後ろの w で書き込み先を開いたあとに調べられる
          const groups = groupsOf(a[0]);
          if (groups < 0) return stop(UNPAIRED);
          const refs = (b[0].replace(/\\\\/g, '').match(/\\[1-9]/g) || []).map((x) => Number(x[1]));
          // s/.*// と s/./ /g は、もとの中身をすべて消す
          if (always && !/&|\\\d/.test(b[0]) && (/^\^?\.\*\$?$/.test(a[0]) || /^\.$/.test(a[0]) && /g/.test(seen)) && !/[\dpe]/.test(seen)) blanked = true;
          const lack = a[0] ? refs.find((n) => n > groups) : undefined;
          if (lack) return stop(`${C(`\\${lack}`)} に当たる ${lack} つ目の ${C(extended ? '( )' : '\\( \\)')} がない`);
        }
      } else if (/[wW]/.test(c)) { if (!file()) return stop(NAMELESS(c)); }
      // a、i、c の文は、行の終わりの \ で次の行に続く
      else if (/[aic]/.test(c)) {
        const text = (/^(?:[^\\\n]|\\[\s\S]|\\$)*/.exec(src.slice(i)) || [''])[0];
        if (!text.trim() && i + text.length >= src.length) return stop(`${C(c)} の後ろに、${c === 'c' ? '置き換える' : '加える'}文がない`);
        i += text.length;
      } else if (/[rR]/.test(c)) { if (!line()) return stop(NAMELESS(c)); }
      else if (c === 'e') runs.push(line() || null);
      else if (/[:btT]/.test(c)) {
        blank();
        const name = (/^[^\s;}]*/.exec(src.slice(i)) || [''])[0];
        i += name.length;
        if (c === ':' && from) return stop(`印を付ける ${C(':')} の前に、行の指定がある`);
        if (c === ':' && !name) return stop(`${C(':')} の後ろに、印の名前がない`);
        if (c === ':') marks.push(name); else if (name) jumps.push(name);
        continue;
      } else if (c === 'v') { i += (/^[^;\n}]*/.exec(src.slice(i)) || [''])[0].length; continue; }
      else if (/[qQlL]/.test(c)) {
        if (/[qQ]/.test(c) && to) return stop(`${C(c)} の前に、行の指定を 2 つ書いている`);
        i += (/^[ \t]*\d*/.exec(src.slice(i)) || [''])[0].length;
      }
      blank();
      if (i < src.length && !/[;}#\n]/.test(src[i])) return stop(`${C(c)} の後ろに、余分な ${C((/^[^\s;}]+/.exec(src.slice(i)) || [''])[0])} がある`);
    }
    if (depth && !part) return stop(`${C('{')} に合う ${C('}')} がない`);
    const lost = part ? undefined : jumps.find((n) => !marks.includes(n));
    return lost === undefined ? stop('', old) : stop(`移る先の印 ${C(lost)} がない`);
  }

  // ---------- SQL ----------

  // MySQL のほかでは、\ は文字列の終わりを打ち消さず、# はコメントにならない
  const MYSQL_SKIP = [/'(?:[^'\\]|\\.|'')*'|"(?:[^"\\]|\\.|"")*"|`[^`]*`/g, /\/\*(?!!)[\s\S]*?\*\/|--\s[^\n]*|#[^\n]*/g];
  const SQL_SKIP = [/'(?:[^']|'')*'|"(?:[^"]|"")*"/g, /\/\*[\s\S]*?\*\/|--[^\n]*/g];
  // SQL を文ごとに分ける。文字列とコメントの中の ; や語を文の区切りや命令と間違えないように、先に取り除く
  /** @param {string} sql @param {boolean} [mysql] @returns {string[]} */
  function sqlParts(sql, mysql) {
    const [text, comment] = mysql ? MYSQL_SKIP : SQL_SKIP;
    return sql.replace(text, "''").replace(comment, ' ').split(/;|\\G|\\g/).map((s) => withMain(s.trim().replace(/^\(+\s*/, ''))).filter(Boolean);
  }
  // WITH … で始まる文は、先に作る一時的な表を除いて、することの所から返す。一時的な表の中でデータを変えるもの（PostgreSQL）は、その文を返す
  /** @param {string} s */
  function withMain(s) {
    if (!/^with\b/i.test(s)) return s;
    const inner = /\bas\s+(?:not\s+)?(?:materialized\s+)?\(\s*((?:insert|update|delete|merge)\b[^]*)/i.exec(s);
    if (inner) return inner[1];
    let flat = s;
    for (let last = ''; last !== flat;) { last = flat; flat = flat.replace(/\([^()]*\)/g, ''); }
    const verb = /\b(?:select|insert|update|delete|merge|replace|values|table)\b/i.exec(flat);
    if (!verb) return s;
    // 括弧の外で最初に出てくる語と同じ所を、元の文から探す
    let depth = 0;
    for (let k = 0; k < s.length; k++) {
      if (s[k] === '(') depth++;
      else if (s[k] === ')') depth--;
      else if (!depth && /\W/.test(s[k - 1] || ' ') && s.slice(k, k + verb[0].length) === verb[0]) return s.slice(k);
    }
    return s;
  }

  // 受け取った文字を、プログラムとして動かすもの。python3.11 のように、版の番号が付くこともある
  // 受け取った文字を、プログラムとして動かすもの。シェルのほかは、引数がなければ、標準入力から読む。
  // 名前は、どこにあっても、番号や .exe が付いていても同じに読む（./python3.11、lua5.4、python3.exe）
  const SAME = { sh: /^(?:sh|ash|yash)$/, bash: /^r?bash(?:-?\d[\d.]*)?$/, zsh: /^r?zsh(?:-?\d[\d.]*)?$/, dash: /^dash$/, ksh: /^(?:r?ksh(?:88|93)?|mksh|pdksh|oksh|lo?ksh)$/ };
  const LANG = /^(?:python|perl|ruby|node|php|nodejs|pythonw|py|pypy|jython|micropython|jruby|irb|lua|luajit|texlua|tclsh|wish|expect|julia|guile|ocaml|sbcl|clisp|ghci|octave|swipl|qjs|elixir|iex|erl|scala|groovy|groovysh|racket|swift|clojure|clj|jshell|psysh|gosh|csi|osascript|R|fish|csh|tcsh|pwsh|powershell|nu|elvish|xonsh|ts-node|js|mujs|gnuplot)[\d.]*$/;
  // 引数に - や /dev/stdin を書いたときだけ、標準入力から読むもの。値は、その前に書くオプション。run は、bun run - のように、間に書けるもの
  const DASHED = { bun: 'run', deno: 'run', Rscript: '', awk: '-f', gawk: '-f', mawk: '-f', nawk: '-f', make: '-f', gmake: '-f' };
  // LANG のうち、この書き方では、標準入力を動かさないもの（groovy 2.4、racket 8.10、elixir 1.14、mujs 1.3 で確かめた）。値は、オプションを除いた引数
  // racket と mujs は、何も書かなければ動かす。- は、その名前のファイルとして読む。groovy と elixir は、使い方を出して終わる
  /** @type {Record<string, RegExp>} */
  const DEAF = { groovy: /^-?$/, racket: /^-$/, mujs: /^-$/, elixir: /^-?$/ };
  /** @param {string} name @param {string[]} words */
  const deaf = (name, words) => Boolean(DEAF[name]) && DEAF[name].test(words.filter((w) => !/^-./.test(w)).join(' '));
  // シェルや言語の名前を、辞書にある名前にそろえる。ほかのものは null
  /** @param {string} text @returns {string | null} */
  const runner = (text) => {
    const name = text.replace(/^.*\//, '').replace(/\.exe$/i, '');
    for (const [k, re] of Object.entries(SAME)) if (re.test(name)) return k;
    return LANG.test(name) || name in DASHED && name !== text ? name : null;
  };
  // その言語が、python や node のどれと同じか
  /** @param {string} name */
  const family = (name) => { const m = /^[A-Za-z]+/.exec(name); const n = m ? m[0] : ''; return /^(?:pythonw|py|pypy|jython|micropython)$/.test(n) ? 'python' : /^(?:nodejs|js|mujs)$/.test(n) ? 'node' : n === 'jruby' ? 'ruby' : n; };
  // * や ? が、ファイルの名前に広がる言葉か。https://x.jp/f?v=1 は、合うファイルがないので、bash では書いたまま渡る
  /** @param {any} w */
  const isWide = (w) => w.glob && !w.quoted && !/^\w[\w+.-]*:\/\//.test(w.value);

  root.ShellScan = { isWide, LANG, hiddenIn, dropHidden, DASHED, deaf, runner, family, C, uncode, SIGNALS, signalName, notSignal, until, SCREEN, NOWHERE, DISK, media, sixIn, sedScan, sqlParts };
})(typeof window !== 'undefined' ? window : globalThis);
