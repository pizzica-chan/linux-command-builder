/*
 * パイプや < で受け取ったもの、ダウンロードしたもの、変数の値が、コマンドとして動くかを調べる。
 * 何を受け取るかは var-values.js（番号のつながりは fd-flow.js）に聞く。Linux 版と PowerShell 版で同じファイルで、
 * 中身が分かったものを読んで注意を出す所と、出す文は、使う側が渡す。
 */
(function (root) {
  'use strict';

  /** @typedef {(level: string, node: any, message: string) => void} Add */

  const UNSEEN = 'ダウンロードしたファイルを、中身を見ずに動かします。先に less などで中身を見て、何をするものかを確かめてください';
  const CHAIN = 'ダウンロードしたものの中にあるファイルを、中身を見ずに動かすかもしれません。先に less などで中身を見て、何をするものかを確かめてください';
  const SHELL = root.ShellParse.SHELL;
  const OTHER = root.ShellParse.LIKE;
  const quote = (/** @type {string} */ w) => (/^[\w./=:@%+,-]+$/.test(w) ? w : `'${w.replace(/'/g, "'\\''")}'`);
  // python3 -c や perl -e、fish -c の、すぐ後ろに書いたプログラム。なければ null
  const CODE = { fish: /^(?:-[a-zA-Z]*c|--command)$/, csh: /^-[a-zA-Z]*c$/, tcsh: /^-[a-zA-Z]*c$/, xonsh: /^-[a-zA-Z]*c$/, nu: /^(?:-[a-zA-Z]*c|--commands)$/, elvish: /^-c$/, pwsh: /^-c(?:ommand)?$/i, powershell: /^-c(?:ommand)?$/i, python: /^-[a-zA-Z]*c$/, perl: /^-[a-zA-Z]*[eE]$/, ruby: /^-[a-zA-Z]*e$/, node: /^(?:-[ep]|-pe|--eval|--print)$/, php: /^-r$/ };
  // 中身は読めないが、プログラムを引数に書けるもの
  const MORE = /** @type {Record<string, RegExp>} */ ({ lua: /^-e$/, luajit: /^-e$/, texlua: /^-e$/, R: /^-e$/, Rscript: /^-e$/, expect: /^-c$/, julia: /^(?:-e|--eval)$/, groovy: /^-e$/, elixir: /^(?:-e|--eval)$/, scala: /^-e$/, racket: /^-e$/, osascript: /^-e$/, gnuplot: /^-e$/, clojure: /^(?:-e|--eval)$/, guile: /^-c$/, octave: /^--eval$/, bun: /^(?:-e|--eval)$/ });
  /** @param {string} name @param {any[]} words */
  function codeOf(name, words) {
    const own = CODE[/** @type {'python'} */ (root.ShellScan.family(name))] || MORE[name.replace(/[\d.]+$/, '')];
    const at = own ? words.findIndex((w) => own.test(w.value)) : -1;
    return at >= 0 && words[at + 1] ? words[at + 1] : null;
  }
  // fish の ; and と ; or は、&& と || にして読む
  const toSh = (/** @type {string} */ t) => t.replace(/\s*[;\n]\s*(and|or)\s+/g, (_, w) => (w === 'and' ? ' && ' : ' || '));
  // そのうち、sh と同じ意味になるもの。set などは違う
  const clearly = (/** @type {string} */ t) => (/(?:^|[;\n&|])\s*(?:set|setenv|begin|end|not|function|foreach|alias|source)\b/.test(t) ? [] : [toSh(t)]);
  const { LANG } = root.ShellScan;
  // 値を取らないオプション。これだけなら、プログラムを標準入力から読む
  const ANY = /^(?:-(?!-?(?:version|help|v|h|V)$)[^=\s]*)$/; // オプションだけを書いた lua や R
  const PLAIN = /^(?:--?|-[uBEIsSObq]+|-[wWT]|--no-warnings|--input-type=\w+)$/;  // < で渡すファイルか。< <(echo …) は、出力した文字を渡すので、数えない
  const isFile = (/** @type {any} */ r) => /^<>?$/.test(r.op) && !r.fd && !r.fdVar && !root.VarValues.poured(r);
  // 番号を、ファイルの名前で書いたもの。bash /dev/stdin は bash だけのときと、bash /dev/fd/3 は bash <&3 と同じものを読む
  const DOOR = /^(?:\/dev\/(?:stdin|fd\/\d+)|\/proc\/self\/fd\/\d+)$/;
  // 引数の丸ごとが、中のスクリプトの、この 1 つのコマンドになっているか。bash -c "$c" の $c は、外側で見る
  /** @param {any} parent @param {any} nested @param {any} node */
  const whole = (parent, nested, node) => nested.ast && nested.ast.items.length === 1 && nested.ast.items[0].node.cmds.length === 1 && nested.ast.items[0].node.cmds[0] === node && parent.node.words.some((/** @type {any} */ w) => w.dynamic && w.start < nested.end && w.end > nested.start);

  /** @typedef {{ list: string[] | null, net: boolean, none: boolean, near: boolean, lost?: boolean }} Feed list は、受け取る文字の候補。分からなければ null。none は、何も渡していないとき。near は、パイプではなく < や <<< で渡しているか。lost は、ほかの中身になることもあるか */

  const NAMES = [[], [], [], 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), 'sun mon tue wed thu fri sat'.split(' ')];
  const LEAST = [0, 0, 1, 1, 0], MOST = [59, 23, 31, 12, 7]; // 分、時、日、月、曜日
  // その時刻の書き方は、どの cron も受け付けないか。cron の種類で違うものは、受け付けるとみなす
  /** @param {string} text @param {number} k */
  function badField(text, k) {
    /** @param {string} t */
    const out = (t) => { const n = /^\d+$/.test(t) ? Number(t) : NAMES[k].includes(t.toLowerCase()) ? LEAST[k] : NaN; return !(n >= LEAST[k] && n <= MOST[k]); };
    return /^[\w*,\/-]+$/.test(text) && text.split(',').some((p) => {
      if (!p || /^\/|\w-$|\/$|\/0+$/.test(p)) return true;
      const m = /^(\w+)(?:-(\w+))?(?:\/\d+)?$/.exec(p);
      return Boolean(m) && (out(m[1]) || m[2] !== undefined && out(m[2]));
    });
  }
  // その欄に当てはまる数が、1 つもないか。5-2 のような逆向きの範囲は、受け付けられるが、どの数にもならない
  /** @param {string} text @param {number} k */
  const nothing = (text, k) => text.split(',').every((p) => {
    const n = (/** @type {string} */ t) => (/^\d+$/.test(t) ? Number(t) : NAMES[k].includes(t.toLowerCase()) ? NAMES[k].indexOf(t.toLowerCase()) + LEAST[k] : NaN);
    const m = /^(\w+)-(\w+)(?:\/\d+)?$/.exec(p);
    return Boolean(m) && n(/** @type {any} */ (m)[1]) > n(/** @type {any} */ (m)[2]);
  });
  // cron の変数の行。= のあとの全部が、値になる
  const SETS = /^(?:"[^"]*"|'[^']*'|[^\s=]*)\s*=\s*([\s\S]*)$/;
  // 変数の行の値が、時刻の 5 つとコマンドになっているか。コマンドの前に x=1 と書いたつもりのもの
  /** @param {string} line */
  const setCron = (line) => { const m = /^\s*#/.test(line) ? null : SETS.exec(line.trim()); return Boolean(m) && /(?:^|\s)(?:[*\d][\d*,\/~-]*\s+){3}(?:\S+\s+){2}\S/.test(/** @type {any} */ (m)[1]); };
  // 受け付けられても、当てはまる時刻がなく、動かない行か。日と曜日は、どちらにも * がなければ、片方に当てはまるだけで動く。
  // Debian の cron と cronie のソースで確かめた（tools/test/crontab.js）
  /** @param {string} line */
  function neverCron(line, user = false) {
    const t = line.trim(), five = t.split(/\s+/).slice(0, 5);
    if (!/^[\w*]/.test(t) || five.length < 5 || SETS.test(t) || badCron(t, user)) return false;
    const no = five.map(nothing);
    return no[0] || no[1] || no[3] || (/^\*/.test(five[2]) || /^\*/.test(five[4]) ? no[2] || no[4] : no[2] && no[4]);
  }
  // cron の表の行として、どの cron も受け付けない行か。本物の Debian の cron と cronie の答え（tools/test/crontab.tsv）と合わせてある。
  // user は、ユーザーの名前も書く形か
  /** @param {string} line */
  function badCron(line, user = false) {
    const t = line.trim();
    if (!t || t[0] === '#' || /[\u0005\u0006]/.test(t)) return false;
    // 変数の行。値を引用符で囲んだら、そのあとには何も書けない
    const set = SETS.exec(t);
    if (set) return /^(["'])(?:(?!\1)[^\\])*(?:$|\1\s*\S)/.test(set[1]);
    if (t[0] === '@') return !/^@(?:reboot|yearly|annually|monthly|weekly|daily|midnight|hourly|every\w*|\d+)(?:\s|$)/i.test(t);
    const words = t.split(/\s+/);
    const five = words.slice(0, 5);
    if (five.some(badField)) return true;
    // 時刻を 6 つ書いたもの。6 つ目の * は、コマンドの名前にもユーザーの名前にもならない
    if (words.length > 5) return /^\*/.test(words[5]);
    return words.length < 5 && !/[$`]/.test(t);
  }
  // cron は、読めない行が 1 つでもあると、表の全部を受け付けない。その行。なければ空
  /** @param {string} text */
  const badLine = (text) => (text.split('\n').find((l) => badCron(l)) || '').trim();

  /**
   * run は、動く文字を読んで、その注意を node の所に出す。program は、python3 などのプログラムの中を調べる。
   * inner は、変数の値を読み直しているときのように、標準入力が何か分からないところか。src は、もとの入力
   * @param {{ add: (level: string, node: any, text: string) => void, run: (node: any, code: string) => void, values: () => any,
   *   program: (name: string, code: string, run: (code: string) => void, say: (level: string, text: string) => void) => void,
   *   inner: () => boolean, src: string, asts: any[], LOST: string, STDIN: string, FEED: string, NET: string }} x
   */
  function of({ add, run, values, program, inner, src, asts, LOST, STDIN, FEED, NET }) {
    // 全体が 1 つの変数か、$( ) の出力で、中身が決まらないか
    // /dev/fd/$fd のように、変数で書いたものも、番号のつながりに聞く
    const door = (/** @type {any} */ w) => Boolean(w) && (DOOR.test(w.value) || w.dynamic && !w.parts.some((/** @type {any} */ p) => p.type === 'procsub') && Boolean(values().ends(null, w)));
    /** @param {string} text @param {any} c @param {any} values */
    function unclear(text, c, values) {
      const t = text.trim();
      if (/^\$\((?!\()[\s\S]*\)$|^`[^`]*`$/.test(t)) return true;
      const clear = values.clear(t, c);
      return clear === null ? /^\$(?:\w+|\{[^}]*\})$/.test(t) : !clear;
    }
    // $(cat < /dev/null) のように、中身が端末や /dev/null からしか来ないか。変数の値を読み直しているときは、標準入力が何か分からないので、空と決まるものだけ
    const emptyOf = (/** @type {any} */ w, /** @type {any} */ values) => { const body = w.parts && root.VarValues.onlyCommand(w.parts); return Boolean(body) && values.empty(body, inner()); };
    // 言葉の丸ごとが $( ) なら、その出力。書いてあるとおりに出力するものだけ。分からなければ null
    /** @param {any} w @param {any} c @param {any} values @returns {string[] | null} */
    function shownBy(w, c, values) {
      const body = w && w.parts ? root.VarValues.onlyCommand(w.parts) : null;
      return body && values.output(body, c);
    }
    // 文字列を動かすもの。もとのまま読んだときの注意は、もう出ているので、変数を値に置き換えたものだけを調べる
    // 中身がダウンロードしたものなら、それを伝える。ほかの注意は要らない
    const told = (/** @type {any} */ w, /** @type {any} */ c) => { if (!values().netted(w, c)) return false; add('danger', w, NET); return true; };
    const runText = (/** @type {any} */ c, /** @type {any} */ node, /** @type {string} */ text, /** @type {string} */ rest = '') => {
      const said = shownBy(node, c, values());
      if (said) { for (const t of said) run(node, t + rest); return; }
      // bash -c "${a[@]}" が動かすのは、1 つ目の要素だけ
      const first = SHELL.test(c.info.name || '') && /^"/.test(node.text || '') ? values().first(text, c) : null;
      if (first) { for (const t of first.list) run(node, t + rest); if (first.lost || !first.list.length && !first.none) add('caution', node, LOST); return; }
      for (const t of values().fill(text, c, false, true)) if (t !== text) run(node, t + rest);
      // bash -c "$x -rf /" の $x が、ファイルなどから読んだもののとき
      const lead = /^\s*["']?\$(?:(\w+)|\{(\w+)\})["']?\s/.exec(text);
      const from = lead && values().look(lead[1] || lead[2], c);
      if (from && from.lost && from.fed === 'file' || unclear(text, c, values()) && !emptyOf(node, values()) && !told(node, c)) add('caution', node, LOST);
    };
    // 標準入力で受け取る文字。word は、bash /dev/fd/3 のように、名前で書いたもの
    /** @param {any} c @param {any} values @param {any} [word] @returns {Feed} */
    function feed(c, values, word) {
      // どこにつながるか決まらない名前なら、何が来るか分からない
      const ends = values.ends(c.node, word) || [{ kind: 'lost' }];
      // 自分か、外側のコマンドに < や <<< を書いているか
      let near = false;
      for (let up = c; up && !near; up = up.prev ? null : up.parent) near = up.node.redirs.some((/** @type {any} */ r) => /^</.test(r.op) && !r.fd && !r.fdVar && root.ShellParse.linkOf(r) !== '0');
      near = near || ends.some((/** @type {any} */ e) => e.r || e.kind === 'lost');
      if (values.calm(ends)) return { list: null, net: false, none: true, near };
      if (values.net(ends)) return { list: null, net: true, none: false, near };
      /** @type {string[] | null} */
      let list = [];
      let lost = false; // 手前で書いたファイルの、ほかの中身になることもあるか
      for (const e of ends) {
        if (values.calm([e])) continue;
        // <<< "$y" の $y は、書いてある所の値になる。受け取る側が別のシェルなら、そこには渡っていないことがある
        const at = e.at ? { node: e.at, parent: c } : c;
        const file = e.kind === 'file' && e.r && /^<>?$/.test(e.r.op) ? values.stored(e.r.target, c, e.at) : null;
        lost = lost || Boolean(file && file.lost);
        const got = e.kind === 'pipe' ? values.pours(e.pipe, c) : file ? (!file.lost || file.list.length) && file.list : e.kind !== 'text' ? null : e.r.op === '<<<' ? shownBy(e.r.target, at, values) || values.fill(e.r.target.value, at, false, true) : !e.r.body ? null : values.doc(e.r, at);
        list = list && got && [...new Set([...list, ...got])];
      }
      return { list, net: false, none: false, near, lost };
    }
    // cron の表の行にある、コマンド。user は、ユーザーの名前も書く /etc/crontab の形か
    /** @param {string} text @returns {string[]} */
    const cronOf = (text, user = false) => text.split('\n').flatMap((line) => {
      const m = /^\s*(?:#|[^\s=]*\s*=)/.test(line) || badCron(line, user) ? null : /^\s*-?(?:@\S+\s+|(?:\S+\s+){5})(\S.*)$/.exec(line);
      const code = m && (user ? m[1].replace(/^[\w.-]+\s+/, '') : m[1]);
      // % は改行になる
      return code ? [code.replace(/(?<!\\)%[\s\S]*$/, '').replace(/\\%/g, '%')] : [];
    });
    // ログインや起動のときや、決まった時刻に、書いた中身が動くファイル
    /** @param {string} path @returns {((t: string) => string[]) | null} */
    const autoRun = (path) => (/^\/etc\/(?:crontab$|cron\.d\/.)/.test(path) ? (t) => cronOf(t, true) : /^\/var\/spool\/cron\/./.test(path) ? (t) => cronOf(t)
      : /^(?:~|\$HOME|\/root|\/home\/[^\/]+)\/\.(?:bashrc|bash_profile|bash_login|bash_logout|profile|zshrc|zshenv|zprofile|zlogin)$|^\/etc\/(?:profile|bash\.bashrc|bashrc|zsh\/z\w+|rc\.local|profile\.d\/.|cron\.(?:hourly|daily|weekly|monthly)\/.|init\.d\/.)/.test(path) ? (t) => [t] : null);
    // そのコマンドが、標準入力で受け取る文字のうち、分かるもの。( ) の中の、いくつかのコマンドが書き込むこともある
    /** @param {any} c @returns {string[]} */
    const heardBy = (c) => values().ends(c.node, null).flatMap((/** @type {any} */ e) => (e.kind === 'pipe' ? values().pours(e.pipe, c) || [...e.pipe.writers].flatMap((w) => values().said(w, c, true) || []) : feed(c, values()).list || []));
    // xargs や parallel が受け取る文字。-a f なら、f の中身
    /** @param {any} p @returns {Feed} */
    const taken = (p) => {
      const file = (p.info.opts.find((/** @type {any} */ o) => o.key === '-a' || o.key === '--arg-file') || {}).valueWord;
      if (!file || door(file)) return feed(p, values(), file || undefined);
      const got = values().stored(file, p);
      return { list: got && !got.lost ? got.list : null, net: false, none: false, near: false };
    };
    // xargs bash のように、受け取ったものが、後ろに引数として付くか
    const behind = (/** @type {any} */ c) => Boolean(c.parent) && /^(?:xargs|parallel)$/.test(c.parent.info.name || '') && !c.parent.info.opts.some((/** @type {any} */ o) => /^(?:-[Ii]|--replace)$/.test(o.key)) && c.parent.info.nested.some((/** @type {any} */ n) => n.type === 'command' && n.node === c.node);
    // docker run -v $PWD:/w img bash /w/f の /w/f は、外側の f と同じファイル
    /** @param {any} w @param {any} c @returns {any} */
    const hosted = (w, c) => {
      let box = c.parent;
      while (box && !/^(?:docker|podman|nerdctl)$/.test(box.info.name || '')) box = box.parent;
      if (!box || !w || w.dynamic || w.value === '-') return w;
      const all = (/** @type {RegExp} */ re) => box.info.opts.filter((/** @type {any} */ o) => re.test(o.key) && o.value).map((/** @type {any} */ o) => o.value);
      const base = all(/^(?:-w|--workdir)$/).pop(), full = /^\//.test(w.value) ? w.value : base ? `${base.replace(/\/$/, '')}/${w.value.replace(/^\.\//, '')}` : '';
      const mounts = [...all(/^(?:-v|--volume)$/).map((/** @type {string} */ t) => /^(.*?):(\/[^:]*)/.exec(t)), ...all(/^--mount$/).map((/** @type {string} */ t) => { const of = (/** @type {string} */ k) => (new RegExp(`(?:^|,)(?:${k})=([^,]*)`).exec(t) || [])[1]; const from = of('src|source'), to = of('dst|destination|target'); return from && to ? ['', from, to] : null; })];
      for (const m of mounts) if (m && full && (full === m[2] || full.startsWith(`${m[2].replace(/\/$/, '')}/`))) {
        const rest = full.slice(m[2].replace(/\/$/, '').length).replace(/^\//, ''), here = /^(?:\$PWD|\$\{PWD\}|\$\(pwd\)|`pwd`|\.)\/?/.exec(m[1]);
        const from = here ? m[1].slice(here[0].length) : m[1];
        if (/[$`]/.test(from)) return w;
        const t = [from.replace(/\/$/, ''), rest].filter(Boolean).join('/');
        return { ...w, value: t, text: t, parts: [{ type: 'text', value: t, start: w.start, end: w.end }] };
      }
      return w;
    };
    // bash f、. f、./f、crontab f のように、名前で渡したファイル。なければ null
    /** @param {any} c @returns {any} */
    const scriptOf = (c) => hosted(nameIn(c), c);
    /** @param {any} c @returns {any} */
    const nameIn = (c) => {
      const { info } = c, name = info.name || '', first = info.operands[0] && info.operands[0].word;
      const has = (/** @type {RegExp} */ key) => info.opts.some((/** @type {any} */ o) => key.test(o.key));
      const from = name === 'at' ? '-f' : name === 'parallel' && !info.operands.length && !info.nested.length ? '-a' : '';
      const given = from ? (info.opts.find((/** @type {any} */ o) => o.key === from) || {}).valueWord : null;
      return given || (name === 'crontab' || /^(?:source|\.)$/.test(name) || SHELL.test(name) && !has(/^-[cs]$/) || OTHER.test(name) && !codeOf(name, c.node.words.slice(1)) ? first : info.nameWord && /^["']?[$~.\/\w-]*[$\/]/.test(info.nameWord.text) ? info.nameWord : info.nameWord && !info.nameWord.dynamic && !info.func ? values().onPath(info.nameWord.value) : null);
    };
    // その言葉が指す、手前で書いたファイル。w が null なら、xargs bash のように、後ろに付くもの。find -exec bash {} の {} は、見つけるものの名前になる
    /** @param {any} w @param {any} c @returns {any[]} */
    const storedOf = (w, c) => { const names = values().fits(w, c); return (w && !names.length ? [w] : names).map((/** @type {any} */ x) => values().stored(x, c)).filter(Boolean); };
    // 動かすファイルを、名前で書いていないか。xargs bash の後ろには、受け取った名前が付く
    /** @param {any} c */
    const unnamed = (c) => !c.info.operands.length && !c.info.opts.some((/** @type {any} */ o) => /^-[cs]$/.test(o.key)) && SHELL.test(c.info.name || '') && behind(c);
    // そのファイルに、手前で書いた中身。書いていなければ空
    /** @param {any} c @returns {string[]} */
    const fileOf = (c) => {
      const { info } = c, own = unnamed(c) ? null : scriptOf(c);
      if (!unnamed(c) && (!own || own.value === '-' || door(own))) return [];
      const got = [...new Set(storedOf(own, c).flatMap((/** @type {any} */ v) => v.list))];
      if (OTHER.test(info.name || '')) return got.flatMap(clearly);
      // #!/usr/bin/python3 のような、ほかの言語のプログラムは、programsOf で読む
      return got.filter((/** @type {string} */ t) => own && own !== info.nameWord && !own.key || !/^#!/.test(t) || /^#!.*\b(?:ba|z|da|k)?sh\b/.test(t));
    };
    // python3 f や awk -f f、./f のように、シェルのほかのプログラムとして読むファイル
    /** @param {any} c @returns {any[]} */
    const programFiles = (c) => {
      const name = c.info.name || '', words = c.node.words.slice(1);
      // python3 < f のように、受け取ったものを動かすもの
      if (LANG.test(name) && !OTHER.test(name) && words.every((/** @type {any} */ w) => PLAIN.test(w.value)) && !root.ShellScan.deaf(name, words.map((/** @type {any} */ w) => w.value))) return c.node.redirs.filter(isFile).map((/** @type {any} */ r) => r.target).filter(Boolean);
      return root.ProgramFiles.filesOf(c.info, Boolean(codeOf(name, words))).filter((/** @type {any} */ w) => w.value !== '-' && !door(w)).map((/** @type {any} */ w) => hosted(w, c));
    };
    // 動かすファイルに書いてあるプログラムと、それを読む言語
    /** @param {any} c @returns {{ name: string, t: string }[]} */
    const programsOf = (c) => {
      const { info } = c, head = info.nameWord, run1 = head && scriptOf(c);
      const texts = (/** @type {any} */ w) => storedOf(w, c).flatMap((/** @type {any} */ v) => v.list);
      const named = run1 && (run1 === head || run1.key) ? texts(run1).map((/** @type {string} */ t) => ({ name: root.ProgramFiles.shebang(t), t })) : [];
      return [...programFiles(c).flatMap(texts).map((/** @type {string} */ t) => ({ name: info.name || '', t })), ...named].filter((x) => x.name);
    };
    // xargs -a f bash や、cat f | xargs -I{} bash {} の f が、中身を読み取れないものか。どのファイルを動かすのかが、分からない
    /** @param {any} c @param {any} own */
    const listed = (c, own) => {
      const p = c.parent;
      if (!p || !/^(?:xargs|parallel)$/.test(p.info.name || '') || !unnamed(c) && !(own && SHELL.test(c.info.name || '') && /\{\}/.test(own.value))) return false;
      const file = (p.info.opts.find((/** @type {any} */ o) => o.key === '-a' || o.key === '--arg-file') || {}).valueWord, prev = p.group[p.group.findIndex((/** @type {any} */ g) => g.node === p.node) - 1];
      const from = file ? [file] : [...p.node.redirs.filter(isFile).map((/** @type {any} */ r) => r.target), ...prev && prev.info.name === 'cat' ? prev.info.operands.map((/** @type {any} */ o) => o.word) : []].filter(Boolean);
      return from.some((/** @type {any} */ w) => { const v = values().stored(w, p); return Boolean(v && !v.names && (v.dark || v.web)); });
    };
    // 動かすファイルの中身が、ここからは分からないときに出す文。分かるときと、もとからあったファイルのときは、空
    /** @param {any} c @returns {string} */
    const unknownOf = (c) => {
      const own = scriptOf(c), words = [...own && own.value !== '-' && !door(own) ? [own] : [], ...programFiles(c)];
      const all = unnamed(c) ? storedOf(null, c) : words.flatMap((w) => storedOf(w, c));
      if (all.some((v) => v.web)) return UNSEEN;
      if (!all.length && (listed(c, own) || words.some((w) => w.dynamic && values().unlisted(w, c)))) return LOST;
      if (all.some((v) => v.dark || v.list.some((/** @type {string} */ t) => unclear(t, c, values())))) return LOST;
      if (all.length) return '';
      // $x や x だけのものは、コマンドの名前かもしれない
      const from = words.filter((w) => w !== c.info.nameWord || /\//.test(w.text)).map((w) => {
        // find x -exec bash {} の {} は、x の中のファイル
        const by = w.value === '{}' && c.parent && c.parent.info.name === 'find' ? c.parent.info.operands[0] : null;
        return by ? values().origin(by.word, c, true) : values().origin(w, c);
      });
      return from.includes('web') ? CHAIN : from.includes('dark') ? LOST : '';
    };
    // echo '…' | crontab - で予定にする、コマンド
    /** @param {any} c @returns {string[]} */
    const tabled = (c) => { const all = table(c); return all.length ? all.filter((t) => !badLine(t)).flatMap((t) => cronOf(t)) : tabling(c).flatMap((t) => cronOf(t)); };
    /** @param {any} c @returns {string[]} */
    const tabling = (c) => {
      const args = c.info.operands.map((/** @type {any} */ o) => o.word);
      if (c.info.name !== 'crontab' || c.info.opts.some((/** @type {any} */ o) => /^-[lrenT]$/.test(o.key))) return [];
      return !args[0] || args[0].value === '-' || door(args[0]) ? heardBy(c) : fileOf(c);
    };
    // crontab - が受け取る中身の全部。いくつかのコマンドが書き込むときのように、つながりが分からなければ、空
    /** @param {any} c @returns {string[]} */
    const table = (c) => (c.info.name === 'crontab' && (fileOf(c).length > 0 || values().ends(c.node, null).every((/** @type {any} */ e) => e.kind !== 'pipe' || Boolean(values().pours(e.pipe, c)))) ? tabling(c) : []);
    // 書き込んだものが、あとで、ひとりでに動くもの
    /** @param {any} c @param {any[]} args */
    const kept = (c, args) => {
      const { node, info } = c;
      const each = (/** @type {any} */ at, /** @type {string[]} */ texts, /** @type {(t: string) => string[]} */ read) => { for (const t of new Set(texts)) for (const code of read(t)) run(at, code); };
      each(node, tabled(c), (t) => [t]);
      for (const r of node.redirs || []) if (r.target && /^&?>(?!&)/.test(r.op) && r.fd !== 2) for (const p of values().places(r.target, c)) { const read = autoRun(p); if (read) each(r, values().said(node, c, true) || [], read); }
      if (info.name === 'tee') for (const w of args) for (const p of values().places(w, c)) { const read = autoRun(p); if (read) each(w, heardBy(c), read); }
      // cp f /etc/cron.d/x のように、ほかの書き方で書いたもの
      const told = new Set([...(node.redirs || []).flatMap((/** @type {any} */ r) => (r.target ? values().places(r.target, c) : [])), ...info.name === 'tee' ? args.flatMap((w) => values().places(w, c)) : []]);
      for (const w of values().wrote(node)) { const read = autoRun(w.path); if (!read) continue; if (!told.has(w.path)) each(node, w.list, read); if (w.web) add('caution', node, UNSEEN); else if (w.dark && /^\/(?:etc|var)\//.test(w.path)) add('caution', node, LOST); }
    };
    // 標準入力で受け取ったものを、シェルなどが動かすとき。why は、中身が見えないときに出す文
    /** @param {any} c @param {any} node @param {Add} add @param {(node: any, code: string) => void} run @param {any} values @param {string} why @param {any} [word] */
    function stdin(c, node, add, run, values, why, word = null) {
      const { list, net, none, near, lost } = feed(c, values, word);
      if (none) return;
      // < <(…) と <<< は、渡すほうだけを動かしにくいので、bash <(…) と同じ文にする
      if (near) why = LOST;
      if (net) { add('danger', node, NET); return; }
      if (!list || lost) add('caution', node, why);
      if (!list) return;
      // bash <<EOF の中は、もう読んでいる。変数を値に置き換えたものだけを調べる
      const read = c.info.nested.some((/** @type {any} */ n) => n.type === 'script') ? node.redirs.filter((/** @type {any} */ r) => r.body).map((/** @type {any} */ r) => r.body.text) : [];
      for (const t of list) {
        if (!read.includes(t)) run(node, t);
        if (unclear(t, c, values)) add('caution', node, LOST);
      }
    }
    // xargs -I{} {} -rf / のように、受け取った言葉がコマンドの名前になるもの。sudo {} も同じ。そうでなければ null
    /** @param {any} c @returns {{ from: any, mark: string } | null} */
    function named(c) {
      let up = c.parent;
      while (up && !/^(?:xargs|parallel)$/.test(up.info.name || '') && up.info.nested.some((/** @type {any} */ n) => n.type === 'command')) up = up.parent;
      const name = up && up.info.name;
      if (!/^(?:xargs|parallel)$/.test(name || '')) return null;
      const own = up.info.opts.find((/** @type {any} */ o) => /^-[Ii]$/.test(o.key));
      const mark = own ? own.value || '{}' : name === 'parallel' ? '{}' : '';
      return mark && c.node.words[0] && c.node.words[0].value === mark ? { from: up, mark } : null;
    }
    // そのときに動くコマンド。分からなければ null
    /** @param {any} c @param {{ from: any, mark: string }} by @returns {string[] | null} */
    function filledBy(c, by) {
      const { list, none } = taken(by.from);
      if (none) return [];
      const text = c.node.words.map((/** @type {any} */ w) => w.text).join(' ');
      // xargs では、空白があっても 1 つの名前になるので、そのコマンドは見つからない
      return list && list.flatMap((t) => t.split('\n').slice(0, 20).map((l) => l.trim()).filter((l) => l && (by.from.info.name === 'parallel' || !/[\s"']/.test(l)))).map((l) => text.split(by.mark).join(l));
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
      const { list, net, none } = taken(parent);
      const whole = text === null || text.trim() === mark;
      if (net && whole) { add('danger', node, NET); return; }
      // xargs -I{} sh -c '{} -rf /' は、受け取った文字がコマンドの名前になる。find のように、名前を並べただけのものは除く
      const lead = !none && text !== null && text.trimStart().startsWith(`${mark} `) && values.file(values.ends(parent.node));
      if (!list) { if (whole || lead) add('caution', node, STDIN); return; }
      // xargs は、引用符を外してから渡す。-I なら 1 行ずつ、なければ、空白で分けたはじめの言葉がコマンドになる
      const plainly = (/** @type {string} */ s) => (parent.info.name === 'xargs' ? s.replace(/["']/g, '') : s);
      for (const t of list) {
        if (unclear(t, c, values)) { if (whole || lead) add('caution', node, STDIN); continue; }
        // -d '\n' は 1 行ずつ、-0 は \0 までを、1 つの言葉として渡す
        const mark0 = parent.info.name === 'xargs' && parent.info.opts.find((/** @type {any} */ o) => /^-[d0]$/.test(o.key));
        if (text === null && mark0) { for (const line of t.split(mark0.key === '-0' ? '\0' : /^\\?\\n$|^\n$/.test(mark0.value || '') ? '\n' : mark0.value || '\0').slice(0, 20)) run(node, line); continue; }
        if (text === null) { const m = /^\s*(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(t); if (m) run(node, m[1] || m[2] || m[3] || ''); continue; }
        for (const line of t.split('\n').slice(0, 20)) if (line.trim()) run(node, text.split(mark).join(plainly(line.trim())));
      }
    }

    // - と書いたときに、標準入力のものを動かすものか。busybox sh は、sh と同じ
    /** @param {string} name @param {any[]} words */
    const reads = (name, words) => {
      const at = (/** @type {any} */ w) => Boolean(w) && (w.value === '-' || door(w));
      if (name === 'busybox') return words.length > 0 && (/^(?:sh|ash)$/.test(words[0].value) ? words.length < 3 && words.slice(1).every((w) => /^-s?$/.test(w.value)) : words[0].value !== name && reads(words[0].value, words.slice(1)));
      const flag = /** @type {Record<string, string>} */ (root.ShellScan.DASHED)[name];
      if (flag === undefined) return false;
      if (flag === '-f') return words.some((w, k) => (w.value === flag ? at(words[k + 1]) : w.value === `${flag}-`));
      // deno だけを書くと、受け取った行を 1 つずつ動かす
      const own = words.filter((w) => at(w) || !/^-/.test(w.value));
      return at(own[0]) || flag === 'run' && own.length > 1 && own[0].value === flag && at(own[1]) || name === 'deno' && !words.length;
    };
    // 上の行の alias で付けたもの。中身に置き換えて読めたものは、置き換えたあとのコマンドとして調べる。ここでは、ほかの中身になることもあるので、置き換えずに読んだものを調べる
    /** @type {any} */
    let scope = null;
    const aliasing = /\b(?:alias|hash)\b/.test(src);
    /** @returns {string[]} 置き換えたあとの、コマンドの全体 */
    const aliased = (/** @type {any} */ c) => {
      if (!aliasing || c.info.alias) return [];
      if (!scope) scope = root.AliasScope.of(values(), root.AliasScope.works(src));
      const here = scope.at(c.node);
      if (!here) return [];
      const bodies = here.sure.filter((/** @type {string | null} */ t) => t !== null).map((/** @type {string} */ t) => here.full(t));
      const rests = bodies.length ? values().fill(c.node.words.slice(1).map((/** @type {any} */ w) => ` ${w.text}`).join(''), c, true) : [];
      return [...(here.line ? [here.line.text] : []), ...bodies.flatMap((/** @type {string} */ t) => rests.map((/** @type {string} */ r) => t + r))];
    };
    // 手前で書いていない、中身の分からないファイルから読むか
    const unseen = (/** @type {any} */ c) => c.node.redirs.some((/** @type {any} */ r) => isFile(r) && !values().stored(r.target, c));
    // 標準入力で受け取った文字を、シェルのコマンドとして動かすか。word は、bash /dev/fd/3 のように、名前で書いたもの。動かさなければ null
    /** @param {any} c @returns {{ word: any } | null} */
    function drinks(c) {
      const { node, info } = c;
      const name = info.name || '';
      const words = node.words.slice(1);
      const args = info.operands.map((/** @type {any} */ o) => o.word);
      const has = (/** @type {string[]} */ ...keys) => info.opts.some((/** @type {any} */ o) => keys.includes(o.key));
      if (/^(?:source|\.)$/.test(name) && door(args[0])) return { word: args[0] };
      // echo … | bash と bash < f
      if (SHELL.test(name) && !has('-c') && (args.length ? args[0].value === '-' || door(args[0]) : !behind(c)) || SHELL.test(name) && has('-s') && !has('-c')) return { word: !has('-s') && door(args[0]) ? args[0] : null };
      // 相手で動かすものを書かない ssh h は、相手のシェルが、受け取った文字を動かす。-n や -N などは、受け取らない
      if (name === 'ssh' && args.length === 1 && !/^(?:xargs|parallel)$/.test((c.parent && c.parent.info.name) || '') && !info.nested.some((/** @type {any} */ n) => n.type !== 'script' || words.some((/** @type {any} */ w) => w.start < n.end && w.end > n.start)) && !has('-N', '-n', '-f', '-W', '-V', '-O', '-G', '-Q', '-s') && !unseen(c)) return { word: null };
      // at now <<< … や、echo … | at now。parallel は、コマンドを書かなければ、受け取った行を動かす
      if ((/^(?:at|batch)$/.test(name) && !has('-f', '-l', '-r', '-d', '-c') || name === 'parallel' && !args.length && !info.nested.length && !has('-a')) && !unseen(c)) return { word: null };
      return null;
    }
    // 受け取って動かす文字の候補。要約で、中のコマンドを見せるのに使う。注意と同じ所から集める。分からなければ空
    /** @param {any} c @returns {string[]} */
    function heard(c) {
      if (c.info.name === 'crontab') return /** @type {string[]} */ (tabled(c));
      const by = named(c);
      if (by) return filledBy(c, by) || [];
      const code = OTHER.test(c.info.name || '') ? codeOf(c.info.name || '', c.node.words.slice(1)) : null;
      if (code) return (code.dynamic ? values().fill(code.value, c, false, true) : [code.value]).flatMap(clearly);
      const file = fileOf(c);
      if (file.length) return file;
      // bash <(echo …) と . <(echo …)
      const first = c.info.operands[0] && c.info.operands[0].word;
      if (first && (SHELL.test(c.info.name || '') && !c.info.opts.some((/** @type {any} */ o) => o.key === '-c') || /^(?:source|\.)$/.test(c.info.name || ''))) { const own = shownBy(first, c, values()); if (own) return own; }
      const from = drinks(c) || (OTHER.test(c.info.name || '') && c.node.words.length === 1 ? { word: null } : null);
      // << の中身は、もう中のコマンドとして読んでいる
      if (!from || c.info.nested.some((/** @type {any} */ n) => n.type === 'script')) return [];
      const { list, none, net } = feed(c, values(), from.word);
      return none || net ? [] : OTHER.test(c.info.name || '') ? (list || []).flatMap(clearly) : list || [];
    }
    // 1 つのコマンドを調べる。返すのは、続けて、ほかのことも調べるか
    /** @param {any} c @returns {boolean} */
    function command(c) {
      const { node, info } = c;
      const name = info.name || '';
      const words = node.words.slice(1);
      const args = info.operands.map((/** @type {any} */ o) => o.word);
      const has = (/** @type {string[]} */ ...keys) => info.opts.some((/** @type {any} */ o) => keys.includes(o.key));

      // 上の行の alias go=… のあとの go
      for (const t of aliased(c)) run(node, t);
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
          // if $(grep -q …) のように、何も出力しないもの。$(time) のようにコマンドのないもの（x がない）も、何も出力しない
          const mute = ends.every((/** @type {any} */ x) => !x || (x.redirs || []).some((/** @type {any} */ r) => /^&?>/.test(r.op) && r.fd !== 2 && r.target && r.target.value === '/dev/null') || /^(?:true|:|false)$/.test(nameOf(x)) || /grep$/.test(nameOf(x)) && x.words.some((/** @type {any} */ w) => /^(?:-[a-zA-Z]*q[a-zA-Z]*|--quiet|--silent)$/.test(w.value)));
          const rest = node.words.slice(node.words.indexOf(head) + 1).map((/** @type {any} */ w) => w.text).join(' ');
          // $(which rm) -rf / は、rm -rf / と同じ
          const found = cmds.length === 1 && /^(?:which|command|type|whence)$/.test(inner[0]) ? cmds[0].words.slice(1).filter((/** @type {any} */ w) => !w.value.startsWith('-')) : [];
          // $(echo rm) -rf a は、rm -rf a と同じ
          const told = values().output(only[0].body, c);
          if (values().fetched(only[0].body)) add('danger', head, NET);
          else if (told) for (const t of told) run(node, `${t.replace(/\n+$/, '')} ${rest}`);
          else if (mute) run(node, rest);
          else if (found.length === 1 && !found[0].dynamic) run(node, `${found[0].text} ${rest}`);
          else if (!/^(?:which|command|type|whence|readlink|realpath)$/.test(inner[0] || '') && !emptyOf(head, values())) add('caution', head, LOST);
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
          // bash -c '$c' のように、そのまま渡したものは、子のシェルに渡る変数だけが見える
          const up = /^[A-Za-z_]\w*$/.test(id) && c.parent && SHELL.test(c.parent.info.name || '') && c.parent.node.words.some((/** @type {any} */ w) => w.quoted && !w.dynamic && w.value.includes(own) && !new RegExp(`(?<!\\$\\{?)\\b${id}\\b`).test(w.value)) ? c.parent.node.assigns : null;
          const put = up && up.find((/** @type {any} */ a) => a.assign.name === id && !a.assign.append && !a.dynamic);
          if (put) run(node, put.value.slice(put.assign.valueStart - put.start) + rest);
          if (up && !/\bexport\b|\b(?:declare|typeset)\s+-\w*x|\bset\s+(?:-\w*a|-o\s+allexport)/.test(src)) return false;
          // $a $b / の $b も、値が分かれば置き換える
          const rests = values().fill(rest, c, true);
          // r${x} -rf / のように、文字とつないだものは、値がすべて分かるときだけ
          if (one) for (const t of values().unsaid(own, c)) run(node, `"${t}"${rest}`);
          for (const t of values().fill(own, c, !one)) if (t !== own && !/^(?!\$\()\S*\$(?!HOME\b)/.test(t) && (only.length === 1 || !/\$/.test(t))) for (const r of rests) if (t || !/^\s*["$`]/.test(r)) run(node, name(t) + r); // $doit "$f" の $doit が空でも、"$f" を動かすとは言えない
        } else if (only.some((/** @type {any} */ p) => p.type === 'command') && only.every((/** @type {any} */ p) => /^(?:param|text|command|arith)$/.test(p.type))) {
          // r$(echo m) -rf / は、rm -rf / と同じ。$(brew --prefix)/bin/x のように、場所を書いたものは、伝えない
          const rests = values().fill(node.words.slice(node.words.indexOf(head) + 1).map((/** @type {any} */ w) => ` ${w.text}`).join(''), c, true);
          for (const { text, known } of values().joined(head, c)) {
            if (known) for (const r of rests) run(node, (head.text.startsWith('"') ? quote(text) : text) + r);
            else if (!text.replace(/\$\([\s\S]*\)|`[^`]*`/g, '').includes('/') && root.VarValues.reads(head.parts)) add('caution', head, LOST);
          }
        }
      }

      // bash <(curl …)、bash -c "$(curl …)"、eval "$(curl …)" のように、取ってきたものを、そのまま動かすもの
      const taken = SHELL.test(name) ? (has('-c') ? info.opts.filter((/** @type {any} */ o) => o.key === '-c').map((/** @type {any} */ o) => o.valueWord) : args.slice(0, 1)) : /^(?:eval|source|\.)$/.test(name) ? args.slice(0, 1) : [];
      taken.some((/** @type {any} */ w) => w && told(w, c));

      // bash -c "$c"、ssh h "$c"、su -c "$c"
      if (!info.alias && name !== 'trap' && name !== 'eval') for (const n of info.nested) {
        if (n.type !== 'script' || !n.detached && !/\$/.test(src.slice(n.start, n.end))) continue;
        const w = words.filter((/** @type {any} */ x) => x.dynamic && x.start < n.end && x.end > n.start);
        // 取ってきたものを動かすことは、上で伝えた
        if (w.length !== 1 || values().netted(w[0], c)) { if (w.length === 1 && !SHELL.test(name)) told(w[0], c); continue; }
        // 一部だけが変数の "cd $dir && ls" も、値が分かれば調べる
        runText(c, w[0], w[0].value);
      }
      // bash <(echo …) と、source <(echo …) は、ファイルの代わりに、出力した文字を読む
      if (name === 'eval' || (SHELL.test(name) && !has('-c') || /^(?:source|\.)$/.test(name)) && args[0]) {
        const own = args.length === 1 || name !== 'eval' ? shownBy(args[0], c, values()) : null;
        for (const t of own || []) run(node, t);
        // eval "set -- $(…)" は、引数を分けて入れ直すだけ
        if (!own && !(name === 'eval' && /^set\s+--(?:\s|$)/.test(args.map((/** @type {any} */ w) => w.value).join(' '))) && (name === 'eval' ? args : args.slice(0, 1)).some((/** @type {any} */ w) => (name === 'eval' || w.parts.some((/** @type {any} */ p) => p.type === 'procsub')) && !emptyOf(w, values()) && !told(w, c) && root.VarValues.reads(w.parts))) add('caution', node, LOST);
      }
      // read x < f; eval "$x" のように、ファイルから読んだ値を動かすもの
      if (name === 'eval') for (const w of args) {
        const one = /^["']?\$(?:(\w+)|\{(\w+)(?:\[[^\]]*\])?\})(?=["']?$|\s)/.exec(w.text), from = one && values().look(one[1] || one[2], c);
        if (from && from.lost && from.fed === 'file' && !values().netted(w, c)) { add('caution', node, LOST); break; }
      }
      if (name === 'eval' && args.some((/** @type {any} */ w) => w.dynamic) && !(args.length === 1 && root.VarValues.onlyCommand(args[0].parts))) for (const t of values().fill(args.map((/** @type {any} */ w) => w.value).join(' '), c, false, true)) if (t !== args.map((/** @type {any} */ w) => w.value).join(' ')) run(node, t);

      kept(c, args);
      const all = name === 'crontab' ? [] : programsOf(c), goals = all.length ? info.operands.map((/** @type {any} */ o) => o.word.value) : [];
      for (const t of name === 'crontab' ? [] : new Set([...fileOf(c), ...all.flatMap((x) => root.ProgramFiles.inline(x.name, x.t, x.name === name ? goals : []))])) run(node, t);
      // 読めない言語のプログラムは、中身が分かっていても、することが分からない
      for (const x of all) if (!root.ProgramFiles.reads(x.name)) program(x.name, x.t, (t) => run(node, t), (/** @type {string} */ level, /** @type {string} */ text) => add(level, node, text));
      const why = unknownOf(c);
      if (why) add('caution', node, why);
      const from = drinks(c);
      if (from) stdin(c, node, add, run, values(), STDIN, from.word);
      if (/^(?:xargs|parallel)$/.test((c.parent && c.parent.info.name) || '')) fromList(c, add, run, values());
      const by = named(c);
      if (by) {
        const list = filledBy(c, by);
        if (list) for (const t of list) run(node, t); else add('caution', node, STDIN);
      }
      const code = codeOf(name, words);
      const say = (/** @type {string} */ level, /** @type {string} */ text) => add(level, node, text);
      if (code) {
        for (const t of code.dynamic ? values().fill(code.value, c, false, true) : [code.value]) program(name, t, (x) => run(node, x), say);
        if (values().netted(code, c)) add('danger', node, NET);
        else if (code.dynamic && unclear(code.value, c, values())) add('caution', node, LOST);
      } else if (reads(name, words)) {
        // awk -f - や deno run - のように、- と書いたときに、受け取ったものを動かすもの
        const from = args.find(door) || words.find(door);
        stdin(c, node, add, (n, t) => program(name, t, (x) => run(n, x), say), values(), FEED, from || null);
      } else if (LANG.test(name) && !root.ShellScan.deaf(name, words.map((/** @type {any} */ w) => w.value)) && (words.every((/** @type {any} */ w) => (root.ShellScan.family(name) in CODE ? PLAIN : ANY).test(w.value)) || !has('-m') && door(args[0]))) {
        const doc = root.ShellParse.docOf(node);
        if (doc) program(name, doc.body.text, (t) => run(node, t), say);
        else if (args[0] || !node.redirs.some(isFile)) stdin(c, node, add, (n, t) => program(name, t, (x) => run(n, x), say), values(), FEED, door(args[0]) ? args[0] : null);
      }
      else if (LANG.test(name) && args[0] && root.VarValues.onlyCommand(args[0].parts || []) && values().netted(args[0], c)) add('danger', node, NET);
      else if (LANG.test(name) && args[0]) for (const t of shownBy(args[0], c, values()) || []) program(name, t, (x) => run(node, x), say);
      return true;
    }

    return { command, shownBy, unclear, runText, heard, table, tabling };
  }

  root.FedRun = { of, codeOf, whole, toSh, badCron, badLine, badField, neverCron, setCron };
})(typeof window !== 'undefined' ? window : globalThis);
