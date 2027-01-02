/*
 * コマンドやスクリプトの、ある位置にあるものの種類（コマンド、変数、文字列など）を調べる。画面は kind-app.js が出す。
 * 解析した木を外側から順にたどって、1 文字ごとにどの部品のものかを書き込む。内側の部品が、外側の部品を上書きする
 */
(function (root) {
  'use strict';

  const { C } = root.CommandValues;

  // 種類ごとの、呼び名と、入力欄と同じ色の名前（style.css の tok- のあとに付く）と、説明を取る「詳しく」の行の種類
  /** @type {Record<string, [string, string, string]>} */
  const KINDS = {
    cmd: ['コマンド', 'cmd', 'cmd unknown'],
    func: ['関数', 'cmd', 'cmd compound'],
    alias: ['エイリアス', 'cmd', 'cmd'],
    sub: ['サブコマンド', 'sub', 'sub unknown'],
    opt: ['オプション', 'opt', 'opt unknown'],
    optval: ['オプションの値', 'val', 'opt arg'],
    cond: ['条件の記号', 'opt', 'arg op unknown'],
    arg: ['引数', 'val', 'arg opt block unknown'],
    str: ['文字列', 'val', 'arg opt block redir assign unknown'],
    file: ['ファイル名', 'val', 'redir'],
    list: ['配列', 'val', 'assign arg'],
    glob: ['パターン', 'val', 'arg opt redir unknown'],
    var: ['変数', 'var', 'assign arg opt'],
    subst: ['コマンド置換', 'sub1', 'expand arg'],
    procsub: ['プロセス置換', 'sub1', 'expand'],
    num: ['数', 'val', 'arg'],
    arith: ['計算式', 'var', 'expand compound'],
    op: ['記号', 'op', 'op'],
    key: ['シェルの構文', 'op', 'compound'],
    redir: ['リダイレクト', 'redir', 'redir'],
    cron: ['動かす日時', 'val', 'cron'],
    comment: ['コメント', 'comment', ''],
  };

  // 構文の言葉。if、for、while、case は、「詳しく」の行の説明を使う
  const KEYS = {
    then: '条件が成り立ったときにすることの始まり',
    elif: 'ここまでの条件が成り立たなかったときに、次の条件を調べる',
    else: 'どの条件も成り立たなかったときにすることの始まり',
    fi: 'if の終わり',
    do: '繰り返すことの始まり',
    done: '繰り返しの終わり',
    esac: 'case の終わり',
    in: 'この後ろに、for なら使う値を、case なら比べるパターンを並べる',
    '[[': '条件を調べる書き方の始まり',
    ']]': '条件を調べる書き方の終わり',
  };
  // 木には入っていない、区切りやまとまりの記号
  /** @type {[RegExp, string][]} */
  const SIGNS = [
    [/;;&|;;|;&/y, 'case の、この場合ですることの終わり'],
    [/;/y, 'ここで区切る'],
    [/\{/y, 'まとまりの始まり'],
    [/\}/y, 'まとまりの終わり'],
    [/\(\)/y, '前に書いた名前の関数を作る'],
    [/\|/y, 'または（どちらかのパターンに合えばよい）'],
    [/\\(?=\r?\n)/y, '次の行に続ける'],
  ];
  const TEST_SIGN = /^(?:-[a-zA-Z]{1,2}|[!=]=|=~?|[<>!()]|&&|\|\|)$/;
  const ASSIGN = /^([A-Za-z_]\w*(?:\[[^\]]*\])?)\+?=/;
  // 引数に変数の名前を書くコマンドと、何番目の引数からが名前か
  /** @type {Record<string, number>} */
  const NAMES = { read: 0, unset: 0, mapfile: 0, readarray: 0, getopts: 1 };

  /** @typedef {{ start: number, end: number, kind: string, text: string, more: string }} Piece */
  // 使用例を出す所。specs は、usages.js の one に渡すもの
  /** @typedef {{ start: number, end: number, specs: any[], opt: any }} Use */

  /** @param {Explained} now @returns {{ pieces: Piece[], at: Int32Array, rows: (Row & { up: any })[], rowAt: Int32Array, byName: Map<string, Piece[]>, uses: Use[], src: string }} */
  function build(now) {
    const { src } = now;
    /** @type {Piece[]} */
    const pieces = [];
    /** @type {Use[]} */
    const uses = [];
    const at = new Int32Array(src.length).fill(-1);
    // エイリアスの後ろに書いた引数は、置き換えたあとの文で読んで、もとの入力の中の場所に戻す
    /** @type {{ from: number, to: number, length: number }[] | null} */
    let moved = null;
    let text = src;
    /** @param {number} start @param {number} end */
    const home = (start, end) => {
      if (!moved) return { start, end };
      const m = moved.find((x) => start >= x.from && end <= x.from + x.length);
      return m ? { start: start - m.from + m.to, end: end - m.from + m.to } : null;
    };
    /** @param {number} start @param {number} end @param {string} kind @param {string} [note] @param {string} [more] */
    const put = (start, end, kind, note = '', more = '') => {
      const own = home(start, end);
      if (!own) return;
      const s = Math.max(0, own.start);
      const e = Math.min(own.end, src.length);
      if (s >= e) return;
      pieces.push({ start: s, end: e, kind, text: note, more });
      at.fill(pieces.length - 1, s, e);
    };

    /** @param {Span} own @param {any[]} specs @param {any} [opt] */
    const use = (own, specs, opt = null) => { const p = home(own.start, own.end); if (p) uses.push({ ...p, specs, opt }); };

    // from と to は、語の一部だけを調べるときの範囲。text は、文字の部分の説明。code は、中身をコマンドとして実行する文字列のとき
    /** @param {ShellPart} p @param {number} from @param {number} to @param {string} text @param {boolean} [code] */
    function part(p, from, to, text, code) {
      if (p.end <= from || p.start >= to) return;
      switch (p.type) {
        case 'single':
          put(p.start, p.end, 'str', text, p.ansi ? `${C("$'")} で始まるので、${C('\\n')} などを改行などに読み替える` : !code && /[$`\\*?]/.test(p.value) ? `${C("'")} で囲んでいるので、中の記号もそのままの文字として扱う` : '');
          break;
        case 'double':
          put(p.start, p.end, 'str', text, !code && p.parts.some((q) => q.type !== 'text' && q.type !== 'escape') ? `${C('"')} で囲んだ中でも、変数などは値に置き換わる` : '');
          for (const q of p.parts) part(q, from, to, text);
          break;
        case 'param':
          put(p.start, p.end, 'var', now.tell.param(p));
          for (const q of p.inner || []) if (q.type === 'command') part(q, from, to, '');
          break;
        case 'command':
        case 'procsub':
          put(p.start, p.end, p.type === 'command' ? 'subst' : 'procsub', p.type === 'command' && !hasRow(p, /^(?:expand|arg)$/) ? '中のコマンドの出力に置き換わる' : '');
          if (p.body) script(p.body);
          break;
        case 'arith':
          put(p.start, p.end, 'arith');
          inside(p.inner);
          break;
        case 'array':
          put(p.start, p.end, 'list');
          for (const w of p.words) word(w, 'str', '配列に入れる値');
          break;
        default:
      }
    }
    // 計算式やヒアドキュメントの中の $( )
    /** @param {ShellPart[] | undefined} parts */
    function inside(parts) { for (const q of parts || []) if (q.type !== 'param') part(q, q.start, q.end, ''); else inside((q.inner || []).filter((x) => x.type === 'command')); }
    // clip は、--name=値 の値のように、語の一部だけを調べるとき
    /** @param {ShellWord | null | undefined} w @param {string} kind @param {string} [text] @param {{ clip?: Span, code?: boolean, plain?: boolean }} [opt] */
    function word(w, kind, text = '', { clip, code, plain } = {}) {
      if (!w) return;
      const { start, end } = clip || w;
      const wide = !plain && /^(?:arg|str|file)$/.test(kind);
      const glob = wide && w.glob;
      put(start, end, glob ? 'glob' : kind, text, glob ? 'シェルが、合うファイルの名前に広げる' : wide && w.brace ? `シェルが、${C('{ }')} の中を広げて、いくつかの語にする` : wide && w.tilde ? `${C('~')} は、ホームディレクトリに置き換わる` : '');
      for (const p of w.parts) part(p, start, end, text, code);
    }
    /** @param {ShellWord} w */
    function assign(w) {
      const m = ASSIGN.exec(text.slice(w.start, w.end));
      if (!m) { word(w, 'var', w.dynamic ? '' : '変数の名前'); return; }
      const mid = w.start + m[0].length;
      const name = w.start + m[1].length;
      put(w.start, name, 'var', `変数 ${C(m[1])} に${name + 1 < mid ? '、値を足す' : '値を入れる'}`);
      put(name, mid, 'op', name + 1 < mid ? '右の値を、変数の今の値の後ろに足す' : '右の値を、左の変数に入れる');
      word(w, 'str', `変数 ${C(m[1])} に入れる値`, { clip: { start: mid, end: w.end } });
    }
    /** @param {ShellRedir} r */
    function redir(r) {
      put(r.start, r.end, 'redir');
      const t = r.target;
      if (t) {
        if (r.op === '<<<') word(t, 'str');
        else if (/^<<-?$/.test(r.op)) put(t.start, t.end, 'str', `渡す中身の終わりを表す目印。${C(t.value)} だけの行の前までを渡す`);
        else if (!/^[<>]&$/.test(r.op) || !/^(?:\d+|-)$/.test(t.value)) word(t, 'file');
      }
      if (!r.body) return;
      put(r.body.end, r.bodyEnd || r.body.end, 'str', '渡す中身の終わりを表す目印');
      put(r.body.start, r.body.end, 'str', `${C(r.op)} で渡す中身（ヒアドキュメント）`);
      if (t && t.quoted) return;
      const re = /\\[\s\S]|\$(?:(\w+)|\{(\w+)[^}]*\}|[?$!#@*])/g;
      for (let m; (m = re.exec(r.body.text));) if (m[0][0] === '$') put(r.body.start + m.index, r.body.start + m.index + m[0].length, 'var', m[1] || m[2] ? now.tell.param({ name: m[1] || m[2], prefix: '', index: '', rest: '' }) : '');
      inside(r.body.inner);
    }
    /** @param {ShellWord[]} words @param {boolean} [double] [[ ]] か */
    const test = (words, double = false) => {
      words.forEach((w, k) => {
        // [[ ]] の == の右は、引用符で囲まなければパターンに、=~ の右は正規表現になる
        const sign = double && k && !words[k - 1].quoted ? words[k - 1].value : '';
        if (sign === '=~') word(w, 'glob', '正規表現', { plain: true });
        else if (/^(?:=|==|!=)$/.test(sign) && !w.quoted && (w.glob || /[*?[]/.test(w.text.replace(/\$\{[^}]*\}/g, '')))) word(w, 'glob', '左の値と比べるパターン', { plain: true });
        else if (!w.quoted && !w.dynamic && TEST_SIGN.test(w.value)) put(w.start, w.end, 'cond'); else word(w, 'str', '', { plain: true });
      });
    };
    /** @param {number} start @param {string} name */
    const sign = (start, name) => put(start, start + name.length, 'key', KEYS[name]);

    /** @param {ShellScript | null} s */
    function script(s) {
      if (s) for (const { node } of s.items) {
        // coproc T { …; } の T
        const mark = node.coproc && node.marks[node.marks.length - 1];
        const name = mark && /^[ \t]+(\w+)[ \t]+$/.exec(text.slice(mark.end, node.cmds.length ? node.cmds[0].start : mark.end));
        if (name) { const at = mark.end + name[0].indexOf(name[1]); put(at, at + name[1].length, 'var', '裏で動かすコマンドとやり取りするための番号が入る変数'); }
        node.cmds.forEach(command);
      }
    }
    /** @param {ShellCommand | null} node */
    function command(node) {
      if (!node) return;
      switch (node.type) {
        case 'simple': simple(node); return;
        case 'subshell': case 'group':
          script(node.body);
          if (node.type === 'group') { script(node.always || null); for (const w of node.args || []) word(w, 'arg', '名前のない関数に渡す引数'); }
          break;
        case 'if': for (const c of node.clauses) { script(c.cond); script(c.body); } script(node.otherwise); break;
        case 'loop': script(node.cond); script(node.body); break;
        case 'for': {
          const name = node.name ? node.name.text : '';
          for (const w of node.names || (node.name ? [node.name] : [])) put(w.start, w.end, 'var', '繰り返すたびに、値が 1 つずつ入る変数');
          for (const w of node.words || []) word(w, 'str', node.select ? '番号を付けて並べる値' : node.names ? '変数に、順に入れる値' : `変数 ${C(name)} に、1 つずつ入れる値`);
          script(node.body);
          break;
        }
        case 'cfor': {
          const open = text.indexOf('((', node.start);
          if (node.repeat) word(node.repeat, 'num', '繰り返す回数');
          else if (open >= 0) { put(open, open + node.expr.length + 4, 'arith'); inside(node.inner); }
          script(node.body);
          break;
        }
        case 'case':
          word(node.word, 'str', 'どのパターンに合うかを調べる値');
          for (const x of node.items) { for (const w of x.patterns) word(w, 'glob', `${node.word ? C(node.word.text) : '値'} と比べるパターン`); script(x.body); }
          break;
        case 'func':
          for (const w of node.names || (node.name ? [node.name] : [])) put(w.start, w.end, 'func');
          command(node.body);
          break;
        case 'cond':
          sign(node.start, '[[');
          if (text.slice(node.end - 2, node.end) === ']]') sign(node.end - 2, ']]');
          test(node.words, true);
          break;
        case 'arithcmd': put(node.start, node.end, 'arith'); inside(node.inner); break;
        default:
      }
      for (const r of node.redirs || []) redir(r);
    }
    /** @param {ShellSimple} node */
    function simple(node) {
      for (const w of node.assigns) assign(w);
      for (const r of node.redirs) redir(r);
      const info = now.tell.raw(node);
      if (info.nameWord) items(info, node);
    }
    /** @param {CommandInfo} info @param {any} node */
    function items(info, node) {
      const n = /** @type {ShellWord} */ (info.nameWord);
      word(n, info.alias ? 'alias' : info.func ? 'func' : 'cmd', info.spec && !info.alias && !hasRow(n, /^cmd$/) ? root.CommandExplain.sideText(info, node) : '');
      const isTest = info.name === '[' || info.name === 'test';
      if (isTest) {
        const list = info.items.filter((x) => x.type === 'testword').map((x) => x.word);
        const last = list[list.length - 1];
        if (info.name === '[' && last && last.value === ']') { list.pop(); put(last.start, last.end, 'op'); }
        test(list);
        return;
      }
      // git のように、後ろのサブコマンドですることが決まるものは、サブコマンドのほうに例を出す
      if (info.spec && !info.alias && !info.func && !info.sub) use(n, [info.spec]);
      if (info.alias) for (const x of info.nested) again(x);
      for (const it of info.items) {
        const w = it.word;
        switch (it.type) {
          case 'sub': case 'unknownsub':
            word(w, 'sub');
            if (it.type === 'sub' && it.spec === info.sub) use(w, [info.sub]);
            break;
          case 'arg': {
            if (it.role && it.role.kind === 'assign') { assign(w); break; }
            const k = info.operands.findIndex((o) => o.word === w);
            const names = info.name in NAMES && k >= NAMES[info.name] && !w.dynamic && !(info.name === 'unset' && info.opts.some((o) => o.key === '-f'));
            word(w, names ? 'var' : 'arg', names ? '変数の名前' : '');
            break;
          }
          case 'unknownvalue': word(w, 'optval'); break;
          case 'findsym': case 'execend': case 'end': word(w, 'op'); break;
          case 'opt':
            // --name=値 の = までを、オプションの名前とみなす。--yes=true のように、値を取らないものは、全体
            put(it.start, it.apart ? it.end : it.off || it.extraValue || !it.valueSpan && w && text[it.end] === '=' ? w.end : it.valueSpan && text[it.end] === '=' ? it.end + 1 : it.end, 'opt');
            if (it.valueSpan) word(it.valueWord || w, 'optval', '', { clip: it.valueSpan });
            if (it.opt) {
              const specs = [info.sub || info.spec, it.spec];
              use(it, specs, it.opt);
              if (it.valueSpan) use(it.valueSpan, specs, it.opt);
            }
            break;
          case 'unknown': case 'num': case 'signal': case 'plus': case 'plusword': case 'plusoff': case 'optvar':
            if (it.reason === 'func') { word(w, 'arg'); break; }
            put(it.start, it.end, 'opt');
            if (w) for (const p of w.parts) if (p.type !== 'single') part(p, it.start, it.end, '');
            break;
          case 'misplaced': word(w, 'arg'); break;
          case 'nest': nest(it.nested); break;
          default:
        }
      }
    }
    /** @param {any} x */
    function again(x) {
      if (x.type !== 'script' || !x.moved || !x.moved.length) return;
      const [oldMoved, oldText] = [moved, text];
      // エイリアスの中のエイリアスは、2 回分をさかのぼる
      moved = x.moved.flatMap((/** @type {any} */ m) => { const own = home(m.to, m.to + m.length); return own ? [{ ...m, to: own.start }] : []; });
      text = x.source;
      script(x.ast);
      [moved, text] = [oldMoved, oldText];
    }
    /** @param {any} x */
    function nest(x) {
      if (x.detached) return;
      if (x.type === 'command') { simple(x.node); return; }
      if (x.word) word(x.word, 'str', '', { code: true });
      script(x.ast);
    }

    // 「詳しく」の行。いちばん内側の行から、外側へたどれるようにしておく
    /** @type {(Row & { up: any })[]} */
    const rows = [];
    const rowAt = new Int32Array(src.length).fill(-1);
    // case の値のように、「詳しく」に行がない所もある
    const hasRow = (/** @type {Span} */ word, /** @type {RegExp} */ kind) => { const p = home(word.start, word.end); if (!p) return false; for (let r = rows[rowAt[p.start]]; r; r = r.up) if (r.start <= p.start && r.end >= p.end && kind.test(r.kind)) return true; return false; };
    /** @param {Row[]} list @param {any} up */
    const eachRow = (list, up) => {
      for (const r of list) {
        let own = up;
        if (!r.detached) {
          own = { ...r, up };
          rows.push(own);
          rowAt.fill(rows.length - 1, Math.max(0, r.start), Math.min(r.end, src.length));
          if (r.kind === 'op' || r.kind === 'cron') put(r.start, r.end, r.kind);
          if (r.kind === 'cron') for (const k of r.kids) put(k.start, k.end, 'cron', `${k.text}の欄。${r.text}`);
        }
        eachRow(r.kids, own);
      }
    };
    eachRow(now.rows, null);
    for (const k of now.keywords) put(k.start, k.end, 'key', KEYS[src.slice(k.start, k.end)]);
    for (const c of now.comments) put(c.start, c.end, 'comment', c.start === 0 && src.startsWith('#!') ? 'このスクリプトを動かすシェルを決める行' : '何も実行しない');
    for (const s of now.asts) script(s);
    /** @type {Map<string, Piece[]>} */
    const byName = new Map();
    pieces.forEach((p, k) => {
      // 内側の部品に、すべて上書きされたものは入れない
      if (at[p.start] !== k) return;
      for (const t of names(src.slice(p.start, p.end), p.kind)) { const list = byName.get(t); if (list) list.push(p); else byName.set(t, [p]); }
    });
    return { pieces, at, rows, rowAt, byName, uses, src };
  }

  /** @type {WeakMap<Explained, ReturnType<typeof build>>} */
  const made = new WeakMap();
  /** @param {Explained} now */
  function dataOf(now) {
    let d = made.get(now);
    if (!d) made.set(now, d = build(now));
    return d;
  }

  /** @param {ReturnType<typeof build>} d @param {Piece} p */
  function describe(d, p) {
    const [label, color, from] = KINDS[p.kind];
    let { text } = p;
    if (!text && from) {
      const want = from.split(' ');
      let r = d.rowAt[p.start] >= 0 ? d.rows[d.rowAt[p.start]] : null;
      while (r && !(want.includes(r.kind) && r.start <= p.start && r.end >= p.end)) r = r.up;
      if (r) text = r.text;
    }
    // 「変数: 変数 host の値」のように、同じ言葉を繰り返さない
    if (text.startsWith(`${label} `)) text = text.slice(label.length + 1);
    return { start: p.start, end: p.end, label, color, text: [text, p.more].filter(Boolean).join('。'), ...usage(d, p) };
  }

  // コマンド、サブコマンド、オプションと、その値には、使用例を付ける。今の入力と同じ例は、付けない
  /** @param {ReturnType<typeof build>} d @param {Piece} p @returns {{ example?: string, level?: EffectLevel | 'danger', say?: string }} */
  function usage(d, p) {
    if (!/^(?:cmd|sub|opt|optval)$/.test(p.kind)) return {};
    // -xzf のように 1 語にまとめたものや、中で動くコマンドでは、いちばん狭い範囲のものを使う
    const hit = d.uses.filter((u) => u.start <= p.start && u.end >= p.end).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
    const example = hit && root.CommandUsages.one(hit.specs, hit.opt, d.src.trim());
    return example ? { example, level: root.CommandUsages.levelOf(example), say: root.CommandUsages.textOf(example) } : {};
  }

  // 位置 at にあるものの種類。空白など、何でもない所では null
  /** @param {Explained} now @param {number} at */
  function kindAt(now, at) {
    const d = dataOf(now);
    const k = at >= 0 && at < d.at.length ? d.at[at] : -1;
    if (k >= 0) return describe(d, d.pieces[k]);
    for (const [re, text] of SIGNS) {
      // 2 文字の記号は、後ろの文字の上でも見つける
      for (let s = Math.max(0, at - 2); s <= at; s++) {
        re.lastIndex = s;
        const m = re.exec(now.src);
        if (m && s + m[0].length > at && (d.at[s] < 0)) return { start: s, end: s + m[0].length, label: KINDS.op[0], color: KINDS.op[1], text };
      }
    }
    return null;
  }

  // 説明の文に書いた短いコードの種類。同じ文字が 2 つの種類で使われていて、決められないときは null
  /** @param {Explained[]} list @param {string} code */
  function kindOf(list, code) {
    const t = code.trim();
    if (!t) return null;
    const hits = list.flatMap((now) => { const d = dataOf(now); return (d.byName.get(t) || []).map((p) => describe(d, p)); });
    if (!hits.length || hits.some((x) => x.label !== hits[0].label)) return null;
    return { ...hits[0], text: hits.every((x) => x.text === hits[0].text) ? hits[0].text : '' };
  }
  // 説明の文に出てくるときの書き方。変数は $ なしで、文字列は引用符なしでも出てくる
  /** @param {string} s @param {string} kind */
  function names(s, kind) {
    const m = kind === 'var' ? /^(?:\$\{?[#!]?)?([A-Za-z_]\w*)/.exec(s) : /^['"]([\s\S]*)['"]$/.exec(s);
    return m && m[1] !== s ? [s, m[1]] : [s];
  }

  root.CommandKinds = { kindAt, kindOf, KINDS, KEYS };
})(typeof window !== 'undefined' ? window : globalThis);
