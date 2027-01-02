/*
 * 構文の木と辞書から、画面に出す日本語の説明を作る。
 *   steps     「ひとことで」に出す、することの順番（{ text, link, start, end, kids }）
 *   rows      「詳しく」に出す、部品ごとの説明（{ src, text, note, kind, start, end, kids }）
 *   commands  見つけた 1 つずつのコマンド（「組み立てる」の欄で使う）
 * 文の中の \u0001 と \u0002 は、入力した文字（コード）の始まりと終わりの印
 */
(function (root) {
  'use strict';

  const { parse } = root.ShellParse;
  const { pieces } = root.CommandAnalyze;
  const V = root.CommandValues;
  const { C } = V;
  const Z = root.ZshText;

  // 日本語の文字と、英数字やコードの間の空白をそろえる。コードの中身は変えない
  const JA = 'ぁ-んァ-ヶー一-龠々';
  /** @type {[RegExp, string][]} */
  const RULES = [
    [/ +/g, ' '],
    [new RegExp(`([${JA}、。（）「」]) (?=[${JA}（「、。）])`, 'g'), '$1'],
    [/([、。（「]) (?=[\u00010-9A-Za-z])/g, '$1'],
    [/([\u00010-9A-Za-z]) (?=[、。）」])/g, '$1'],
    [new RegExp(`([${JA}])(?=[\\u00010-9A-Za-z])`, 'g'), '$1 '],
    [new RegExp(`([\\u00010-9A-Za-z])(?=[${JA}])`, 'g'), '$1 '],
  ];
  // 必ず値を取るオプションの値が、まだ書いてないとき。「〈行数〉」のように、何を書くかを入れる
  const blank = (o) => `〈${o.opt && o.opt.arg ? o.opt.arg.name : '値'}〉`;
  const valueShown = (o) => (o.missing ? blank(o) : C(o.valueText));
  // bash の /dev/tcp/相手/番号 は、ファイルではなく、ネットワークの先
  const WIRE = /\u0001"?\/dev\/(?:tcp|udp)\/([^/\u0002]+)\/([^/"\u0002]+)"?\u0002(\s*(?:に(?:書き込みながら|書き込む|書き足す|書き出す)(?:（(?:元の中身は消える|もうあれば、中身は置き換わる)）)?|の(?:最後に書き足す|中身)))?/g;
  /** @param {string} s @returns {string} */
  const wired = (s) => (!s.includes('/dev/') ? s : s.replace(WIRE, (...m) => { const act = m[3] || ''; return `ネットワークの先（\u0001${m[1]}\u0002 の \u0001${m[2]}\u0002 番）${!act ? '' : /の中身$/.test(act) ? 'から届くもの' : /ながら/.test(act) ? 'に送りながら' : 'に送る'}`; }));
  function tidy(s) {
    const codes = [];
    // 空白 1 つだけの値は、見えないので言葉で書く
    let t = wired(s).replace(/\u0001( |' '|" ")\u0002/g, '空白').replace(/\u0001[^\u0002]*\u0002/g, (c) => { codes.push(c); return '\u0001'; });
    // 「文字列 x から受け取ったもの」は、文字列 x そのもののこと
    t = t.replace(/文字列 \u0001 から受け取ったもの/g, '文字列 \u0001').replace(/の値から受け取ったもの/g, 'の値')
      // < で渡したファイルと、<< で渡した文
      .replace(/（ヒアドキュメント） ?から受け取ったもの(?: ?の中身)?/g, '（ヒアドキュメント）').replace(/（ヒアドキュメント） ?から受け取った(?:文(?!字))?/g, (m) => (m.endsWith('文') ? '（ヒアドキュメント）' : '（ヒアドキュメント）の')).replace(/標準入力から受け取ったものから/g, '標準入力から')
      .replace(/の出力 ?(?:から受け取ったもの(?: ?の中身)?|の中身)/g, 'の出力').replace(/の出力 ?から受け取った/g, 'の出力の').replace(/\u0001 から受け取ったもの(?: ?の中身)?/g, '\u0001 の中身').replace(/\u0001 から受け取った(?:(?:文章|アーカイブ)の中の)?/g, '\u0001 の中の');
    t = t.replace(/に合うファイル ?から受け取ったもの(?: ?の中身)?/g, 'に合うファイルの中身').replace(/に合うファイルの中身 ?の行を/g, 'に合うファイルの行を');
    for (const [re, to] of RULES) t = t.replace(re, to);
    t = t.replace(/） \u0001/g, '）\u0001').replace(/ ?(〈[^〈〉]*〉) ?/g, '$1');
    return t.trim().replace(/\u0001/g, () => codes.shift());
  }

  // 何万行もあるものを push(...list) に渡すと、引数の数の上限を超えて止まるので、1 つずつ足す
  /** @template T @param {T[]} to @param {T[]} list */
  const pour = (to, list) => { for (const x of list) to.push(x); };
  const join = (list, max = 4) => (list.length > max ? `${list.slice(0, max).join('、')} など ${list.length} 個` : list.join('、'));

  // ---------- 変数など、単語の中の特別な書き方 ----------

  const VARS = {
    HOME: '自分のホームディレクトリ', USER: '自分のユーザー名', LOGNAME: '自分のユーザー名', PATH: 'コマンドを探す場所の一覧', PWD: '今いるディレクトリ', OLDPWD: '1 つ前にいたディレクトリ', SHELL: 'ログインしたときのシェル', HOSTNAME: 'このマシンの名前', RANDOM: '0 から 32767 までのランダムな数', SECONDS: 'シェルを始めてからの秒数', UID: '自分のユーザーの番号', EDITOR: 'いつも使うエディター', LANG: '言語の設定', TMPDIR: '一時ファイルを置く場所', LINENO: 'スクリプトの行番号',
    '?': '直前のコマンドの終了コード（0 なら成功）', $: '今のシェルのプロセスの番号', '!': '最後に裏で動かしたもののプロセスの番号', '#': '受け取った引数の数', '@': '受け取った引数のすべて', '*': '受け取った引数のすべて', 0: 'スクリプトの名前', '-': '今のシェルの設定', _: '直前のコマンドの最後の引数',
  };
  // $@ と $* は、" で囲むかどうかで、引数の分かれ方が変わる
  /** @param {string} name @param {boolean} quoted */
  const allArgs = (name, quoted) => `受け取った引数のすべて（${!quoted ? '引数の中の空白でも、別々に分かれる' : name === '@' ? '1 つずつ分かれたまま' : '空白でつないで、1 つの文字列にする'}）`;
  /** @param {any} p @param {boolean} [quoted] */
  function varText(p, quoted) {
    // zsh だけの書き方。bash と同じ書き方なら空が返るので、下で説明する
    const own = p.z ? Z.param(p, varText) : '';
    if (own) return own;
    if (quoted !== undefined && /^[@*]$/.test(p.name) && !p.rest && !p.prefix && !p.index) return allArgs(p.name, quoted);
    // eval の中の ${$name:-x} は、先に $name が値に置き換わる
    const by = p.name === '$' && /^(\w+)((?::?[-=?+][\s\S]*)?)$/.exec(p.rest || '');
    if (by) {
      const m = /^:?([-=?+])([\s\S]*)$/.exec(by[2]);
      const other = m && (m[2] ? C(m[2]) : '空');
      return `名前が ${C(`$${by[1]}`)} の値になっている変数の値${!m ? '' : m[1] === '?' ? '（なければ、エラーを出して終わる）' : m[1] === '+' ? `（あれば、代わりに ${other}）` : `（なければ ${other}）`}`;
    }
    const n = p.name;
    if (!p.z && /^[(=~^+]./.test(n)) return `zsh だけの書き方 ${C(`\${${n}${p.rest || ''}}`)} の結果（bash や sh では、エラーになる）`;
    if (!p.z && p.braces && /^:[AaPhtrel]$/.test(p.rest || '')) return `zsh だけの書き方 ${C(`\${${p.prefix}${n}${p.rest}}`)} の結果（bash では、値を切り出す書き方とみなされる）`;
    const base = VARS[n] || (/^\d+$/.test(n) ? `${n} 番目の引数` : `変数 ${C(n)} の値`);
    const it = /^[A-Z]/.test(n) && VARS[n] ? `${base}（変数 ${C(n)}）` : base;
    if (p.prefix === '#') return p.index ? `配列 ${C(n)} の要素の数` : `${it}の長さ（文字数）`;
    if (p.prefix === '!' && /^[*@]$/.test(p.rest || '') && !p.index) return `名前が ${C(n)} で始まる変数の、名前の一覧`;
    if (p.prefix === '!') return p.index ? `配列 ${C(n)} の番号や名前の一覧` : `変数 ${C(n)} に入っている名前の、別の変数の値`;
    const target = p.index ? (/^\[[@*]\]$/.test(p.index) ? `配列 ${C(n)} のすべての要素` : p.index === '[-1]' ? `配列 ${C(n)} の最後の要素` : `配列 ${C(n)} の ${C(p.index.slice(1, -1))}${/^\[-?\d+\]$/.test(p.index) ? ' 番' : ' '}の要素`) : it;
    const r = p.rest;
    if (!r) return target;
    let m;
    if ((m = /^(:?)([-=?+])([\s\S]*)$/.exec(r))) {
      const when = m[1] ? '空か、決まっていないとき' : '決まっていないとき';
      if (m[2] === '-') return `${target}。${when}は ${C(m[3])}`;
      if (m[2] === '=') return `${target}。${when}は ${C(m[3])} にして、変数にも入れる`;
      if (m[2] === '?') return `${target}。${when}は${m[3] ? `${C(m[3])} と表示して` : ''}エラーで終わる`;
      return `${target}が${m[1] ? '空でない' : '決まっている'}ときだけ ${C(m[3])}`;
    }
    if (!p.index && r === '##*/') return `${target}から、最後の / までを除いたもの（ファイル名の部分）`;
    if (!p.index && r === '%/*') return `${target}から、最後の / 以降を除いたもの（ディレクトリの部分）`;
    if ((m = /^(##?|%%?)([^*?[\]$`\\"']+)$/.exec(r))) return `${target}から、${m[1][0] === '#' ? '先頭' : '終わり'}の ${C(m[2])} を除いたもの`;
    if ((m = /^(##?|%%?)([\s\S]*)$/.exec(r))) return `${target}から、${m[1][0] === '#' ? '先頭' : '終わり'}の ${C(m[2])} に合う${m[1].length === 2 ? '最も長い' : '最も短い'}部分を除いたもの`;
    if ((m = /^\/([/#%]?)((?:[^/\\]|\\.)*)(?:\/([\s\S]*))?$/.exec(r))) return `${target}の中の、${m[1] === '#' ? '先頭の' : m[1] === '%' ? '終わりの' : ''} ${C(m[2])} を${m[1] === '/' ? 'すべて' : m[1] ? '' : '最初の 1 つだけ'}、${m[3] ? `${C(m[3])} に置き換えたもの` : '消したもの'}`;
    if (/^[@*]$/.test(n) && (m = /^:\s*([1-9]\d*)(?::(\d+))?$/.exec(r))) return `${m[1]} 番目${m[2] ? `から ${m[2]} 個` : '以降'}の引数`;
    if ((m = /^:\s*(-?\d+)(?::(-?\d+))?$/.exec(r))) { const s = Number(m[1]); if (s >= 0 && !p.index) return `${target}の、${s + 1} 文字目から${m[2] ? (Number(m[2]) >= 0 ? ` ${m[2]} 文字` : `終わりの ${-Number(m[2])} 文字を除いた所まで`) : 'あと'}`; }
    const part = /^:\s*(-?\d+|\$\w+|\$\{\w+\}|[A-Za-z_]\w*)(?::\s*(\d+|\$\w+|\$\{\w+\}|[A-Za-z_]\w*))?$/.exec(r);
    if (part && !/^[@*]$/.test(n)) {
      const [, from, size] = part;
      const back = from.startsWith('-') ? Number(from.slice(1)) : 0;
      const count = size && /^\d+$/.test(size) ? size : size && C(size);
      if (/^\[[@*]\]$/.test(p.index || '')) {
        const list = `配列 ${C(n)} の、`;
        if (back) return !size || Number(size) >= back ? `${list}終わりの ${back} 個の要素` : `${list}終わりから ${back} 個目から ${count} 個の要素`;
        return `${list}${C(from)} 番から${size ? ` ${count} 個の` : '後ろの'}要素`;
      }
      if (back) return !size || Number(size) >= back ? `${target}の、終わりの ${back} 文字` : `${target}の、終わりから ${back} 文字目から ${count} 文字`;
      return `${target}の、はじめの ${/^\d+$/.test(from) ? from : C(from)} 文字を飛ばした${size ? `所から ${count} 文字` : 'あと'}`;
    }
    if (r === '@U') return `${target}を、すべて大文字にしたもの`;
    if (r === '@L') return `${target}を、すべて小文字にしたもの`;
    if (r === '@u') return `${target}の、最初の文字を大文字にしたもの`;
    if (r === '@Q' || /^@[Kk]$/.test(r) && !p.index) return `${target}を、もう一度シェルに読ませても同じ値になるように、引用符で囲んだもの`;
    if (r === '@E') return `${target}の、${C('\\n')} や ${C('\\t')} のような書き方を、改行やタブに置き換えたもの`;
    if (r === '@P') return `${target}を、プロンプトの設定（PS1）と同じ読み方で置き換えたもの（${C('\\u')} はユーザー名になり、${C('$( )')} の中のコマンドも動く）`;
    if (r === '@A') return `${p.index ? `配列 ${C(n)} ` : target}を、もう一度作るためのコマンド（${C(p.index ? `declare -a ${n}=(…)` : `${n}='…'`)} の形）`;
    if (r === '@a') return `${C(n)} の種類を表す文字（配列なら a、名前で引く配列なら A、読み取り専用なら r など）`;
    if (/^@[Kk]$/.test(r) && p.index) return `配列 ${C(n)} の番号か名前と、その値を、順に並べたもの${r === '@K' ? '（値は " で囲む）' : ''}`;
    if (r === '^^') return `${target}を、すべて大文字にしたもの`;
    if (r === ',,') return `${target}を、すべて小文字にしたもの`;
    if (r === '^') return `${target}の、最初の文字を大文字にしたもの`;
    if (r === ',') return `${target}の、最初の文字を小文字にしたもの`;
    return `${target}を ${C(r)} で変えたもの（この書き方の説明はまだありません）`;
  }

  // コマンド置換の、始まりと終わりの記号。閉じていないときは、終わりを '' にする
  /** @param {string} text @returns {[string, string]} */
  function subEnds(text) {
    const open = (/^(?:\\*`|[$<>=]\()/.exec(text) || [''])[0];
    const close = open.endsWith('(') ? ')' : open;
    return [open, text.length > open.length && text.endsWith(close) ? close : ''];
  }
  // $( ) などの範囲の一覧。画面で、どこからどこまでかを色で示すのに使う。depth は入れ子の深さ
  /** @param {string} src @param {any[]} trees @returns {SubRange[]} */
  function subRanges(src, trees) {
    /** @type {Map<string, SubRange>} */
    const found = new Map();
    const seen = new Set();
    const go = (/** @type {any} */ x) => {
      if (!x || typeof x !== 'object' || seen.has(x)) return;
      seen.add(x);
      if ((x.type === 'command' || x.type === 'procsub') && x.end > x.start) {
        const [open, close] = subEnds(src.slice(x.start, x.end));
        if (open) found.set(`${x.start}-${x.end}`, { start: x.start, end: x.end, depth: 1, open: open.length, close: close.length });
      }
      for (const v of Array.isArray(x) ? x : Object.values(x)) if (typeof v === 'object') go(v);
    };
    go(trees);
    const list = [...found.values()].sort((a, b) => a.start - b.start || b.end - a.end);
    const outer = [];
    for (const s of list) {
      while (outer.length && outer[outer.length - 1].end <= s.start) outer.pop();
      s.depth = outer.push(s);
    }
    return list;
  }

  // $(コマンド) の説明。中のコマンドがすることを先に書く。深い入れ子と、長いものでは、置き換わることだけを書く
  /** @param {any} ctx @param {any} p @returns {[string, string]} */
  function subText(ctx, p) {
    const { body } = p;
    const [open, close] = subEnds((ctx.detached ? ctx.source : ctx.src).slice(p.start, p.end));
    const range = `${C(open)} から ${C(close || (open === '$(' ? ')' : open))} までが、`;
    const short = body.items.length && body.items.length < 4 && (ctx.subs || 0) < 2 && body.items.every((x) => x.node.cmds.every((c) => c.type === 'simple'));
    const steps = short ? readsFile({ body }) ? pipelineSteps(ctx, body.items[0].node, { output: true }) : scriptSteps(ctx, body) : [];
    if (!steps.length || steps.length > 4) return [`${range}中のコマンドの出力に置き換わる（コマンド置換）`, ''];
    return [steps.map((s, k) => `${k && /^(?:成功|失敗|ここまで)/.test(s.link) ? `${s.link}、` : ''}${s.text}`).join('。'), `${range}このコマンドの出力に置き換わる（コマンド置換）`];
  }
  // 単語の全体が $(コマンド) のときは、同じ所の説明が 2 行にならないように、1 行にまとめる
  /** @param {any} r */
  function mergeSub(r) {
    // tee >(wc -l) や diff <(a) のように、引数の全体が <( ) か >( ) のとき
    if (r.kids.length === 1 && !r.note && r.kind === 'arg' && r.kids[0].kind === 'expand' && /^[<>]\(/.test(r.src) && r.kids[0].start === r.start && r.kids[0].end === r.end) { const k = r.kids[0]; r.text = /^>/.test(r.src) ? k.text : `${r.text}: ${k.text}`; r.kids = k.kids; return r; }
    const k = r.kids.length === 1 && r.kids[0].sub ? r.kids[0] : null;
    if (!k || r.note || !(r.kind === 'arg') || k.start - r.start > 1 || r.end - k.end > 1) return r;
    r.text = `${r.text}: ${k.text}`;
    r.note = k.note;
    r.sub = k.sub;
    r.kids = k.kids;
    return r;
  }

  // 計算式やヒアドキュメントの中にある $( ) の行
  /** @param {any} ctx @param {ShellPart[] | undefined} parts @returns {any[]} */
  const innerRows = (ctx, parts) => innerCommands(parts || []).flatMap((p) => wordRows(ctx, /** @type {any} */ ({ start: p.start, end: p.end, text: '', parts: [p] }), { names: false }));

  // 単語の中の特別な書き方の説明を行の一覧で返す
  const ELEMENTS = 20; // 番号を書く、配列の要素の数
  /** @param {any} ctx @param {ShellWord} w @param {{ split?: boolean, quoteNote?: boolean, names?: boolean, element?: boolean, map?: boolean, sum?: boolean }} [opt] map は、declare -A の配列か。sum は、declare -i で、計算した数を入れるか */
  function wordRows(ctx, w, opt = {}) {
    const rows = [];
    const add = (p, text, extra) => rows.push(row(ctx, p.start, p.end, text, { kind: 'expand', ...extra }));
    const visit = (p, quoted) => {
      if (p.type === 'param') {
        const more = (p.inner || []).filter((x) => x.type === 'command' && x.body);
        const kids = { kids: more.flatMap((x) => scriptRows(ctx, x.body)) };
        // zsh は、変数の値を空白で分けない。$* も、囲まなければ 1 つずつ渡る
        const whole = ctx.zsh && !quoted;
        add(p, whole && /^[@*]$/.test(p.name) && !p.rest && !p.index ? allArgs('@', true) : varText(p, quoted), !whole && !quoted && !/^[?$!#@*]$/.test(p.name) && p.prefix !== '#' && opt.split !== false ? { note: opt.quoteNote === false ? '' : `" で囲んでいないので、値に空白があると別々の引数に分かれます`, ...kids } : kids);
      } else if (p.type === 'command') {
        if (p.body) {
          const [text, note] = subText(ctx, p);
          const kids = scriptRows({ ...ctx, subs: (ctx.subs || 0) + 1 }, p.body);
          // date だけのように、中の行が同じ説明になるときは、出さない
          add(p, text, { note, sub: (ctx.subs || 0) + 1, kids: kids.length === 1 && !kids[0].kids.length && kids[0].text === tidy(text) ? [] : kids });
        }
      } else if (p.type === 'procsub' && p.dir === '=') add(p, '中のコマンドの出力を一時ファイルに入れ、そのファイルの名前に置き換わる。コマンドが終わると、ファイルは消える', { kids: p.body ? scriptRows(ctx, p.body) : [] });
      else if (p.type === 'arith') add(p, `${C(p.text.trim())} を計算した結果に置き換わる`, { kids: innerRows(ctx, p.inner) });
      else if (p.type === 'procsub') add(p, p.dir === '<' ? '中のコマンドの出力を、ファイルの代わりに読ませる（プロセス置換）' : 'ここに書き込んだデータを、中のコマンドの入力に渡す（プロセス置換）', { kids: p.body ? scriptRows(ctx, p.body) : [] });
      else if (p.type === 'double') p.parts.forEach((q) => visit(q, true));
      else if (p.type === 'array') {
        // a=(ls pwd) の ls は 0 番。zsh は 1 番から数える。いくつに広がるか分からないものがあれば、そこから先の番号は書かない
        const more = /^[^=(]*\+=/.test(w.text); // a+=(ls) は、今ある要素の後ろに足す
        let no = opt.map || p.words.length > ELEMENTS ? NaN : ctx.zsh || more ? 1 : 0;
        for (const x of p.words) {
        const at = /^\[((?:[^\]"']|"[^"]*"|'[^']*')*)\](\+?)=/.exec(x.text);
        const kids = wordRows(ctx, x, { ...opt, element: Boolean(at) });
        if (!at) {
          // a+=({ls,pwd}) は、広がったあとの 1 つずつが要素になる
          const wide = x.brace && !x.dynamic && !x.glob && no >= 0 ? root.ShellParse.braces(x.text) : null;
          if (wide && wide.wide && wide.n <= ELEMENTS) {
            const list = Array.from({ length: wide.n }, (_, k) => wide.at(k)).filter(Boolean);
            const end = no + list.length - 1;
            rows.push(row(ctx, x.start, x.end, `${more ? '足す要素の ' : ''}${list.length < 4 ? list.map((t, k) => (more ? `${no + k} つ目の ${C(t)}` : `${C(String(no + k))} 番の要素の ${C(t)}`)).join('と、') : more ? `${no} つ目から ${end} つ目まで` : `${C(String(no))} 番から ${C(String(end))} 番までの要素`}に広がる${opt.sum && list.some(V.summed) ? `（${list.filter(V.summed).slice(0, 3).map(C).join('、')} は、計算した数になる）` : ''}`, { kind: 'expand', kids }));
            no = end + 1;
            continue;
          }
          if (x.glob || x.brace || x.dynamic && (!/^"[^]*"$/.test(x.text) || /\$(?:@|\{[^}]*@)/.test(x.text))) no = NaN;
          if (no >= 0) rows.push(row(ctx, x.start, x.end, more ? `足す要素の ${no++} つ目${opt.sum && V.summed(x.text) ? `（${C(x.text)} を計算した数になる）` : ''}` : opt.sum && V.summed(x.text) ? `${C(String(no++))} 番の要素（${C(x.text)} を計算した数になる）` : `${C(String(no++))} 番の要素`, { kind: 'expand', kids })); else rows.push(...kids);
          continue;
        }
        no = NaN;
        const val = x.text.slice(at[0].length);
        rows.push(row(ctx, x.start, x.end, `${C(at[1])} ${/^\d+$/.test(at[1]) ? '番' : ''}の要素${at[2] ? 'に' : 'を'} ${val ? opt.sum && V.summed(val) ? `、${C(val)} を計算した数` : `${C(val)} ` : '空'}${at[2] ? 'を足す' : 'にする'}`.replace('  ', ' ').replace('を 空', 'を空').replace(/([をに]) 、/, '$1、'), { kind: 'expand', kids }));
        }
      }
    };
    w.parts.forEach((p) => visit(p, false));
    const past = !ctx.script && opt.names !== false && V.explainHistory(w.text);
    // !name は、置き換えるつもりのない普通の文字のことが多いので、引数では出さない
    if (past && !past.named) add(w, `端末で打つと、${past.text}に置き換わる${past.rest ? `（後ろの ${C(past.rest)} は、そのまま付く）` : ''}`);
    if (opt.names !== false) {
      if (w.equals) rows.push(row(ctx, w.start, w.end, `コマンド ${C(w.equals)} の場所（${C(`/usr/bin/${w.equals}`)} など）に置き換わる`, { kind: 'expand' }));
      // m=([x]=rm) の [x]= は、入れる所を書いたもので、ファイルの名前には広がらない
      if (w.glob && !opt.element) rows.push(row(ctx, w.start, w.end, `シェルが、合うファイルの名前に広げてから渡す${globText(w, ctx.zsh)}`, { kind: 'expand', note: ctx.zsh && !/N/.test(w.quals || '') ? '合うファイルがないと、エラーになって実行されません' : '' }));
      if (w.v6 && ctx.zsh) rows.push(row(ctx, w.start, w.end, `${C('[ ]')} を、ファイルの名前の型として読む`, { kind: 'expand', note: '合うファイルがないと、エラーになって実行されません' }));
      if (w.quals) rows.push(row(ctx, w.end - w.quals.length - (w.text.endsWith(`(#q${w.quals})`) ? 4 : 2), w.end, `ファイルを選ぶ条件。${Z.quals(w.quals)}`, { kind: 'expand' }));
      if (w.brace) rows.push(row(ctx, w.start, w.end, braceText(w), { kind: 'expand' }));
      else if (!ctx.zsh && !w.quoted && !w.dynamic && /(?:^|[^\\])\{[-+]?\d+\.\.[-+]?\d+(?:\.\.[-+]?\d+)?\}/.test(w.text)) rows.push(row(ctx, w.start, w.end, '数が多すぎるので、並びには広がらず、書いたとおりの文字として渡る', { kind: 'expand' }));
      if (w.tilde) {
        const m = /^~([^/]*)/.exec(w.text);
        const text = !m[1] ? `${C('~')} は自分のホームディレクトリに置き換わる` : m[1] === '+' ? `${C('~+')} は今いるディレクトリに置き換わる` : m[1] === '-' ? `${C('~-')} は 1 つ前にいたディレクトリに置き換わる` : `${C(`~${m[1]}`)} はユーザー ${C(m[1])} のホームディレクトリに置き換わる`;
        rows.push(row(ctx, w.start, w.start + m[0].length, text, { kind: 'expand' }));
      }
    }
    return rows;
  }
  function globText(w, zsh = false) {
    const t = w.text;
    const list = zsh ? Z.globNotes(w) : [];
    if (zsh) return list.length ? `（${list.join('、')}）` : '';
    if (t.includes('**')) list.push(`${C('**')} は設定によって、中のディレクトリもすべて含む`);
    else if (t.includes('*')) list.push(`${C('*')} は何文字でも`);
    if (t.includes('?')) list.push(`${C('?')} は 1 文字`);
    if (/\[[^\]]+\]/.test(t)) list.push(`${C('[ ]')} は中のどれか 1 文字`);
    return list.length ? `（${list.join('、')}）` : '';
  }
  // 波括弧を広げたものを、「a、b、c … z の 26 個」のように書く
  /** @param {{ n: number, first: ShellWord[], last: ShellWord | null }} x @returns {string} */
  function runText(x) {
    // 京は 1 のあとに 0 が 16 個付く数。そこまで多いと、1 つの単位までは数えられない
    const n = x.n < 1e16 ? ` ${x.n} 個` : x.n < 1e20 ? `約 ${Math.round(x.n / 1e16)} 京個` : ' 1 万京個以上';
    return `${x.first.map(shown).join('、')}${x.last === null ? '' : ` … ${shown(x.last)}`} の${n}`;
  }
  /** @param {ShellWord} w */
  function braceText(w) {
    const all = pieces(w);
    if (all) return all.n ? `${runText(all)}に広がる` : '広がると、何も残らない';
    const m = /\{([^{}\s]*)\}/.exec(w.text);
    const body = m ? m[1] : '';
    const r = /^(-?\w+)\.\.(-?\w+)(?:\.\.(-?\d+))?$/.exec(body);
    const pre = w.text.slice(0, m ? m.index : 0);
    const post = m ? w.text.slice(m.index + m[0].length) : '';
    if (r) return `${C(`${pre}${r[1]}${post}`)} から ${C(`${pre}${r[2]}${post}`)} まで${r[3] ? `、${r[3].replace('-', '')} ずつ進む並び` : 'の並び'}に広がる`;
    return `${C('{ }')} の中を、${C(',')} で分けた 1 つずつに広がる`;
  }

  // ---------- 「詳しく」の行 ----------

  function row(ctx, start, end, text, extra) {
    const src = ctx.detached ? ctx.source.slice(start, end) : ctx.src.slice(start, end);
    return { start, end, src, text: tidy(text), note: '', kind: 'text', kids: [], detached: Boolean(ctx.detached), ...extra };
  }

  const OPS = {
    ';': '前のコマンドが終わったら、成功したか失敗したかに関係なく、次を実行する',
    '&&': '前のコマンドが成功したときだけ、次を実行する',
    '||': '前のコマンドが失敗したときだけ、次を実行する',
    '&': '前のコマンドを裏で動かし、終わるのを待たずに次へ進む',
  };

  /** @param {any} ctx @param {ShellScript} script */
  function scriptRows(ctx, script) {
    const rows = [];
    script.items.forEach((item, k) => {
      pour(rows, pipelineRows(ctx, item.node));
      if (item.op && item.op.text !== '\n' && (item.op.text !== ';' || k < script.items.length - 1)) {
        const link = linkText(script.items, k + 1);
        rows.push(row(ctx, item.op.start, item.op.end, link ? `${link}、次を実行する` : `${OPS[item.op.text]}${item.op.free ? '。シェルを閉じても、動き続ける（zsh の書き方）' : ''}`, { kind: 'op' }));
      }
    });
    return rows;
  }
  /** @param {any} ctx @param {ShellPipeline} p */
  function pipelineRows(ctx, p) {
    const rows = [];
    for (const m of p.marks) rows.push(row(ctx, m.start, m.end, m.text === '!' ? '成功と失敗を逆にする' : m.text === '-p' ? 'かかった時間を、決まった形（real、user、sys を 1 行ずつ、秒で）で表示する' : m.text === 'coproc' ? 'コマンドを裏で動かし、その入力と出力をこのシェルにつなぐ' : 'かかった時間を表示する', { kind: 'op' }));
    p.cmds.forEach((c, k) => {
      if (k) {
        const pipe = p.pipes[k - 1];
        rows.push(row(ctx, pipe.start, pipe.end, pipe.text === '|&' ? '前のコマンドの出力とエラーを、次のコマンドの入力に渡す' : '前のコマンドの出力を、次のコマンドの入力に渡す（両方が同時に動き、出力されたものから順に渡る）', { kind: 'op' }));
      }
      rows.push(...nodeRows(ctx, c, { piped: k > 0, last: k === p.cmds.length - 1 }));
    });
    return rows;
  }
  /** @param {any} ctx @param {ShellCommand} node @param {any} env */
  function nodeRows(ctx, node, env) {
    const redirs = () => (node.redirs || []).map((r) => redirRow(ctx, r));
    const wrap = (text, kids, extra) => [row(ctx, node.start, node.end, text, { kind: 'compound', kids: [...kids, ...redirs()], ...extra })];
    const block = (label, script, start) => (script && script.items.length ? [row(ctx, script.items[0].node.start, script.end, label, { kind: 'block', kids: scriptRows(ctx, script), start })] : []);
    switch (node.type) {
      case 'simple': return simpleRows(ctx, node, env);
      case 'subshell': return wrap('( ) の中を別のシェルで実行する（中で場所や変数を変えても、外には影響しない）', scriptRows(ctx, node.body));
      case 'group':
        if (node.anon) return wrap(`名前のない関数。${ANON}${node.args.length ? `。${join(node.args.map((w) => C(w.text)))} を引数として渡す` : ''}`, [...scriptRows(ctx, node.body), ...node.args.flatMap((w) => wordRows(ctx, w))]);
        return wrap('{ } の中をまとめて実行する', [...scriptRows(ctx, node.body), ...(node.always ? block('always の中。{ } の中が失敗しても、途中で終わっても、必ず実行する', node.always, node.always.start) : [])]);
      case 'if': return wrap('条件によって、することを分ける', [...node.clauses.flatMap((c, k) => [...block(k ? 'ほかの条件' : '条件（最後のコマンドが成功すれば、成り立つ）', c.cond, c.cond.start), ...block('成り立ったときにすること', c.body, c.body.start)]), ...(node.otherwise ? block('どれも成り立たなかったときにすること', node.otherwise, node.otherwise.start) : [])]);
      case 'loop': return wrap(node.kind === 'while' ? '条件が成り立つ間、繰り返す' : '条件が成り立つまで、繰り返す', [...block('条件（最後のコマンドが成功すれば、成り立つ）', node.cond, node.cond.start), ...block('繰り返すこと', node.body, node.body.start)]);
      case 'for': {
        const kids = [];
        for (const w of node.words || []) kids.push(row(ctx, w.start, w.end, '順に入れる値', { kind: 'arg', kids: wordRows(ctx, w, { quoteNote: false }) }));
        return wrap(lockedIn(ctx, node, null).length ? `変数 ${C(node.name.value)} は ${LOCKED}。中は、1 回も動かない` : forText(node), [...kids, ...block('繰り返すこと', node.body, node.body.start)]);
      }
      case 'cfor': return node.repeat ? wrap(repeatText(node), [...wordRows(ctx, node.repeat), ...block('繰り返すこと', node.body, node.body.start)]) : wrap(`${C(node.expr.trim())} の計算に従って、繰り返す`, [...innerRows(ctx, node.inner), ...block('繰り返すこと', node.body, node.body.start)]);
      case 'case': return wrap(`${node.word ? C(node.word.text) : '値'} がどのパターンに合うかで、することを分ける`, node.items.flatMap((x) => block(`${x.patterns.map((w) => C(w.text)).join(' か ') || '〈パターン〉'} に合うとき${x.patterns.some((w) => w.text === '*') ? '（どれにも合わなかったとき）' : ''}${fallText(x)}`, x.body, x.start)));
      case 'func': return wrap(`関数 ${funcNames(node)} を作る（ここでは動かず、名前を打つと中身が動く）`, node.body ? nodeRows(ctx, node.body, {}) : []);
      case 'cond': return wrap('条件が成り立つかを調べる（bash と zsh の書き方）', testRows(ctx, node.words, true));
      case 'arithcmd': return wrap(`${C(node.text.trim())} を計算する（結果が 0 でなければ成功）`, innerRows(ctx, node.inner));
      default: return [];
    }
  }
  const ANON = 'ここですぐに 1 回だけ動かす（中で local にした変数は、外に残らない）';
  /** @param {any} node */
  const repeatText = (node) => `${node.repeat ? (/^\d+$/.test(node.repeat.text) ? ` ${node.repeat.text}` : ` ${C(node.repeat.text)}`) : ''} 回、繰り返す`;
  /** @param {any} node */
  const funcNames = (node) => (node.names ? join(node.names.map((/** @type {ShellWord} */ w) => C(w.text))) : node.name ? C(node.name.text) : '');
  // zsh の precmd のように、決まった時に自動で動く関数なら、いつ動くか
  /** @param {any} node */
  function hookText(node) {
    const name = node.name ? node.name.value : '';
    const H = root.ZshText.HOOKS;
    if (root.ShellParse.isZsh() && Object.prototype.hasOwnProperty.call(H, name)) return `${H[name]}に、自動で`;
    const sig = root.ShellParse.isZsh() && /^TRAP([A-Z]+\d?)$/.exec(name);
    return sig ? `シグナル ${C(sig[1])} が届いたときに、自動で` : '名前を打つと、';
  }
  // case の枝を ;; ではなく ;& や ;;& で終えたときに、そのあとでどうなるか
  /** @param {{ end_: string, mark?: string }} x */
  const fallText = ({ end_: end, mark }) => (end === ';&' ? `（終わったら、次の枝の中身も続けて実行する。${C(';&')}）` : end === ';;&' ? `（終わったら、あとのパターンも続けて調べる。${C(mark || ';;&')}）` : '');
  // (( )) でよく使う書き方
  // zsh の $+commands[git] のように、あるかを 1 か 0 で返すものだけの式。[「コマンド git が」, あるときに成り立つか]
  /** @param {string} t @returns {[string, boolean] | null} */
  function existsText(t) {
    const m = /^\s*(!?)\s*\$(?:\+(\w+)(?:\[([^\]]+)\])?|\{\+(\w+)(?:\[([^\]]+)\])?\})\s*$/.exec(t);
    if (!m) return null;
    const [name, key] = [m[2] || m[4], m[3] || m[5]];
    /** @type {Record<string, string>} */
    const kinds = { commands: 'コマンド', functions: '関数', aliases: 'エイリアス', builtins: '組み込みコマンド', widgets: '編集の操作（ウィジェット）' };
    return [`${!key ? `変数 ${C(name)} が` : kinds[name] ? `${kinds[name]} ${C(key)} が` : `${C(name)} に ${C(key)} が`}`, !m[1]];
  }
  /** @param {string} t */
  function calcText(t) {
    const there = existsText(t);
    if (there) return `${there[0]}${there[1] ? 'ある' : 'ない'}かを調べる`;
    let m = /^(?:([A-Za-z_]\w*)\s*(\+\+|--)|(\+\+|--)\s*([A-Za-z_]\w*))$/.exec(t);
    if (m) return `変数 ${C(m[1] || m[4])} を 1 ${(m[2] || m[3]) === '++' ? '増やす' : '減らす'}`;
    if ((m = /^([A-Za-z_]\w*)\s*([-+])=\s*([^=,].*)$/.exec(t)) && !m[3].includes(',')) return `変数 ${C(m[1])} ${m[2] === '+' ? `に ${C(m[3])} を足す` : `から ${C(m[3])} を引く`}`;
    if ((m = /^([A-Za-z_]\w*)\s*=\s*([^=,].*)$/.exec(t)) && !m[2].includes(',')) return `変数 ${C(m[1])} を ${C(m[2])} の計算の結果にする`;
    // 代入のない比較
    if (/[<>]|[!=]=|&&|\|\|/.test(t.replace(/<<|>>/g, '')) && !/(?:^|[^<>!=])=(?!=)|\+\+|--|<<=|>>=/.test(t)) return `${C(t)} が成り立つかを調べる`;
    return '';
  }
  // zsh だけの書き方で値を取り出している変数か
  /** @param {any} p */
  const zshSaid = (p) => Boolean(p && p.type === 'param' && p.z && root.ZshText.param(p, varText));
  // for で順に使うものの 1 つ
  /** @param {ShellWord} w */
  function listText(w) {
    const p = w.parts.length === 1 ? w.parts[0] : null;
    const q = p && p.type === 'double' && p.parts.length === 1 ? p.parts[0] : p;
    if (zshSaid(q)) return varText(q);
    if (q && q.type === 'param' && q.index && /^\[[@*]\]$/.test(q.index) && !q.prefix && !q.rest) return `配列 ${C(q.name)} の要素`;
    if (q && q.type === 'param' && /^[@*]$/.test(q.name)) return `受け取った引数（${C(w.text)}）`;
    if (p && p.type === 'command') return `コマンド ${C(w.text.replace(/^(?:\$\(|\\*`)\s*|\s*(?:\)|\\*`)$/g, ''))} の出力`;
    if (w.glob) return `${C(w.text)} に合うファイル`;
    if (q && q.type === 'param' && q.prefix === '!' && /^\[[@*]\]$/.test(q.index || '') && !q.rest) return `配列 ${C(q.name)} の番号や名前`;
    const range = /^\{(-?\d+)\.\.(-?\d+)(?:\.\.-?(\d+))?\}$/.exec(w.text);
    if (range) return `${C(range[1])} から ${C(range[2])} までの${range[3] && !/^0*1?$/.test(range[3]) ? `、${range[3]} つおきの` : ''}数`;
    return C(w.text);
  }
  /** @param {Extract<ShellCommand, { type: 'for' }>} node */
  function forText(node) {
    if (node.names) return `${node.words ? (node.words.length ? join(node.words.map(listText)) : '空の一覧') : '受け取った引数'} を ${node.names.length} つずつ取り出し、変数 ${node.names.map((w) => C(w.text)).join('、')} に順に入れて、繰り返す`;
    const name = node.name ? C(node.name.text) : '';
    if (!node.words) return `受け取った引数を 1 つずつ変数 ${name} に入れて、繰り返す`;
    if (node.select) return `${node.words.length ? join(node.words.map((w) => C(w.text))) : '空の一覧'} を番号付きで並べて選ばせ、選んだものを変数 ${name} に入れて、繰り返す`;
    if (!node.words.length) return '並べるものがないので、中は 1 回も動かない';
    // 書いた文字そのままのときは、どこから来た値かが分かるように書く
    const plain = node.words.every((w) => !w.dynamic && !w.glob && !/^\{.*\}$/.test(w.text));
    return `${plain ? `for の行に書いた ${join(node.words.map((w) => C(w.text)))}` : join(node.words.map(listText))} を 1 つずつ変数 ${name} に入れて、繰り返す`;
  }

  // ---------- 条件（test、[ ]、[[ ]]） ----------

  // $? や $# のように、名前だけでは中身の分からない変数
  const SPECIAL = { '$?': '直前のコマンドの終了コード', '$!': '最後に裏で動かしたプロセスの番号', '$$': 'このシェルのプロセスの番号', '$#': '受け取った引数の数', '$PIPESTATUS': '直前のパイプの 1 つ目の終了コード' };
  /** @param {string} t */
  const named = (t) => { const s = SPECIAL[t.replace(/^"(.*)"$/, '$1').replace(/^\$\{(.*)\}$/, '$$$1')]; return s ? `${s}（${C(t)}）` : C(t); };
  // ${1:-app.jar} のような、値がないときのルールも書いた引数
  /** @param {string} t */
  function valued(t) {
    const m = /^"?\$(?:([1-9])|\{([1-9]|[A-Za-z_]\w*)(?::?([-?=])((?:[^{}$`]|\$\w+)*))?\})"?$/.exec(t);
    if (!m || (!m[1] && !m[3] && !/^\d$/.test(m[2]))) return named(t);
    const name = m[1] || m[2];
    const what = /^\d$/.test(name) ? `${name} 番目の引数` : `変数 ${C(name)} の値`;
    const word = (m[4] || '').replace(/^(["'])(.*)\1$/, '$2');
    return `${what}${!m[3] ? `（${C(t)}）` : m[3] === '?' ? '（なければ、エラーを出して終わる）' : `（なければ ${word ? C(word) : '空'}）`}`;
  }
  // $(git rev-parse HEAD) のように、コマンドの出力だけの値
  /** @param {ShellWord} w */
  function tested(w) {
    if (!outputOnly(w)) return named(w.text);
    const code = w.text.replace(/^"?(?:\$\(|\\*`)\s*|\s*(?:\)|\\*`)"?$/g, '');
    if (/^<\s*[^\s<(]+$/.test(code)) return `${C(code.slice(1).trim())} の中身`;
    return code.includes('\n') || code.length > 60 ? '次のコマンドの出力' : `${C(code)} の出力`;
  }
  // [ "${1#-}" != "$1" ] は、先頭（% なら末尾）を取ると変わるかで、その文字があるかを調べる書き方
  /** @param {ShellWord} a @param {string} op @param {ShellWord} b */
  function strippedTest(a, op, b) {
    const m = /^"?\$\{(\w+)(##?|%%?)([^{}$`"'*?[\]]+)\}"?$/.exec(a.text);
    if (!m || !/^(?:!=|==?)$/.test(op) || !new RegExp(`^"?\\$\\{?${m[1]}\\}?"?$`).test(b.text)) return '';
    return `${C(/^\d$/.test(m[1]) ? `$${m[1]}` : b.text)} が ${C(m[3])} で${m[2][0] === '#' ? (op === '!=' ? '始まる' : '始まらない') : op === '!=' ? '終わる' : '終わらない'}`;
  }
  const UNARY = { '-a': 'が存在する', '-o': 'というシェルの設定が有効になっている', '-u': 'に setuid が付いている', '-g': 'に setgid が付いている', '-k': 'にスティッキービットが付いている', '-G': 'のグループが自分のグループである', '-N': 'が最後に読んだあとで更新されている', '-R': 'という変数が、ほかの変数を指している', '-e': 'が存在する', '-f': 'が普通のファイルとして存在する', '-d': 'がディレクトリとして存在する', '-r': 'を読める', '-w': 'に書き込める', '-x': 'を実行できる', '-s': 'が空でないファイルとして存在する', '-L': 'がシンボリックリンクである', '-h': 'がシンボリックリンクである', '-z': 'が空の文字である', '-n': 'が空の文字ではない', '-v': 'という変数が決まっている', '-S': 'がソケットである', '-p': 'が名前付きパイプである', '-b': 'がブロックデバイスである', '-c': 'がキャラクターデバイスである', '-t': '番の入出力が端末につながっている', '-O': 'の持ち主が自分である' };
  const BINARY = { '=': ['が', 'と同じ文字である'], '==': ['が', 'と同じ文字である'], '!=': ['が', 'と違う文字である'], '-eq': ['が', 'と等しい数である'], '-ne': ['が', 'と等しくない数である'], '-lt': ['が', 'より小さい'], '-le': ['が', '以下である'], '-gt': ['が', 'より大きい'], '-ge': ['が', '以上である'], '-nt': ['が', 'より新しい'], '-ot': ['が', 'より古い'], '-ef': ['が', 'と同じファイルである'], '=~': ['が、正規表現', 'に合う'], '<': ['が', 'より辞書の順で前である'], '>': ['が', 'より辞書の順で後ろである'] };
  function readTest(words, double) {
    const out = [];
    let i = 0;
    const list = words.slice();
    // [ ] の中では、\\< や "=" のように引用符などで囲んでも演算子になる
    const bare = (/** @type {ShellWord} */ w) => !double || !w.quoted;
    while (i < list.length) {
      const w = list[i];
      const v = w.text;
      const next = list[i + 1];
      const nextIsOp = next && bare(next) && BINARY[next.value];
      if (v === '!' || v === '\\(' || v === '(' || v === '\\)' || v === ')') { out.push({ start: w.start, end: w.end, text: v === '!' ? '次の条件が成り立たない' : v.endsWith('(') ? 'まとまりの始まり' : 'まとまりの終わり', sym: v === '!' ? 'not' : v.slice(-1) }); i++; continue; }
      // -a と -o は、条件のはじめに書くと「存在する」「設定が有効になっている」の意味になる
      const last = out[out.length - 1];
      const first = !last || last.sym === 'not' || last.sym === '(' || last.sym === 'and' || last.sym === 'or';
      if ((v === '-a' || v === '-o') && first && next && !(nextIsOp && list[i + 2])) { out.push({ start: w.start, end: next.end, text: `${C(next.text)} ${UNARY[v]}`, words: [next] }); i += 2; continue; }
      if (v === '&&' || v === '-a') { out.push({ start: w.start, end: w.end, text: 'と、次の条件の両方が成り立つ', sym: 'and' }); i++; continue; }
      if (v === '||' || v === '-o') { out.push({ start: w.start, end: w.end, text: 'か、次の条件のどちらかが成り立つ', sym: 'or' }); i++; continue; }
      if (nextIsOp && list[i + 2]) {
        const r = list[i + 2];
        const [a, b] = BINARY[next.value];
        // 管理者で動かしているかを調べる、決まった形
        if (/^"?\$(?:\(id -u\)|\{?E?UID\}?)"?$/.test(w.text) && r.value === '0' && /^(?:-eq|-ne|==?|!=)$/.test(next.value)) {
          out.push({ start: w.start, end: r.end, text: `管理者（root）で動かして${/^(?:-ne|!=)$/.test(next.value) ? 'いない' : 'いる'}`, words: [w, r] });
          i += 3;
          continue;
        }
        // =~ の右側を丸ごと引用符で囲むと、正規表現ではなく、普通の文字として探す
        if (double && next.value === '=~' && /^(?:"[^"]*"|'[^']*')$/.test(r.text)) {
          out.push({ start: w.start, end: r.end, text: `${tested(w)} が、文字 ${C(r.dynamic ? r.text : r.value)} を含む`, hint: '引用符で囲んでいるので、正規表現ではなく普通の文字として扱われる', words: [w, r] });
          i += 3;
          continue;
        }
        // 引用符のない $x の中身は、== の右側ではパターンになる
        const loose = double && /^(?:==?|!=)$/.test(next.value) && r.dynamic && !r.quoted && !r.glob;
        const pat = double && (next.value === '==' || next.value === '=' || next.value === '!=') && (r.glob || !r.quoted && /\([^()]*\)/.test(r.text.replace(/\$\{[^}]*\}|\$\(.*\)/g, '')));
        const tail = pat ? (next.value === '!=' ? 'の形式ではない' : 'の形式である') : b;
        out.push({ start: w.start, end: r.end, text: strippedTest(w, next.value, r) || `${tested(w)} ${a} ${outputOnly(r) ? tested(r) : C(r.text)} ${tail}`.replace('） が', '）が').replace(/(の出力|の中身) ([がとよ])/g, '$1$2'), hint: loose ? '右側に引用符がないので、中身の * や ? はパターンとして扱われる' : '', words: [w, r] });
        i += 3;
        continue;
      }
      if (UNARY[v] && next && bare(w)) { out.push({ start: w.start, end: next.end, text: `${outputOnly(next) ? tested(next) : `${C(next.text)} `}${UNARY[v]}`, words: [next] }); i += 2; continue; }
      if (/^-/.test(v) && !w.quoted) return null;
      out.push({ start: w.start, end: w.end, text: `${outputOnly(w) ? tested(w) : `${C(v)} `}が空の文字ではない`, words: [w] });
      i++;
    }
    return out;
  }
  function testRows(ctx, words, double) {
    const list = readTest(words, double);
    if (!list) return words.map((w) => row(ctx, w.start, w.end, '条件の一部（この書き方の説明はまだありません）', { kind: 'unknown' }));
    return list.map((t) => row(ctx, t.start, t.end, t.hint ? `${t.text}（${t.hint}）` : t.text, { kind: t.sym ? 'op' : 'arg', kids: (t.words || []).flatMap((w) => wordRows(ctx, w, { split: !double, names: false })) }));
  }
  // 「〜でない」の形式にする。決まった形で終わっていないときは null
  const OPPOSITE = [['で始まる', 'で始まらない'], ['で始まらない', 'で始まる'], ['で終わる', 'で終わらない'], ['で終わらない', 'で終わる'], ['より小さい', '以上である'], ['より大きい', '以下である'], ['以上である', 'より小さい'], ['以下である', 'より大きい'], ['ではない', 'である'], ['である', 'ではない'], ['存在する', '存在しない'], ['読める', '読めない'], ['書き込める', '書き込めない'], ['できる', 'できない'], ['に合う', 'に合わない'], ['を含む', 'を含まない'], ['いる', 'いない'], ['成り立つ', '成り立たない'], ['新しい', '新しくない'], ['古い', '古くない']];
  function opposite(text) {
    const hit = OPPOSITE.find(([a]) => text.endsWith(a));
    return hit ? text.slice(0, -hit[0].length) + hit[1] : null;
  }
  function testText(words, double) {
    const list = readTest(words, double);
    if (!list || !list.length || list.some((t, k) => k && !t.sym && !list[k - 1].sym)) return null;
    let s = '';
    let not = false;
    const leaves = list.filter((t) => !t.sym).length;
    const long = leaves > V.MANY ? leaves : 0;
    let count = 0;
    /** @type {string | null} */
    let cut = null;
    /** @type {boolean[]} */
    const open = [];
    for (const t of list) {
      if (t.sym === 'not') { not = !not; continue; }
      if (t.sym === '(') { open.push(not); s += not ? '「' : '（'; not = false; continue; }
      if (t.sym === ')') { if (!open.length) return null; s += open.pop() ? '」が成り立たない' : '）'; continue; }
      if (t.sym === 'and') { s += '、かつ、'; continue; }
      if (t.sym === 'or') { s += '、または、'; continue; }
      // 長いものは、はじめのほうだけを書く。かっこは、そこで閉じる
      if (long && ++count > V.SOME) {
        if (cut === null) {
          const left = [...open];
          let head = s;
          for (let m; (m = /(?:、かつ、|、または、|[（「])$/.exec(head)); head = head.slice(0, -m[0].length)) if (/[（「]/.test(m[0])) left.pop();
          cut = `${head}${left.reverse().map((o) => (o ? '」が成り立たない' : '）')).join('')}（同じように、あと ${long - V.SOME} 個の条件が続く）`;
        }
        s = '';
        not = false;
        continue;
      }
      s += not ? opposite(t.text) || `「${t.text}」が成り立たない` : t.text;
      not = false;
    }
    return open.length ? null : cut === null ? s : cut;
  }
  // [ … ] の中の語
  function testWords(info) {
    const list = info.items.filter((x) => x.type === 'testword').map((x) => x.word);
    if (info.name === '[' && list.length && list[list.length - 1].value === ']') list.pop();
    return list;
  }

  // ---------- リダイレクト ----------

  const FD = (n) => ({ 0: '標準入力', 1: '標準出力', 2: '標準エラー出力' }[n] || `${n} 番の入出力`);
  // >(コマンド) に渡すとき
  /** @param {ShellRedir} r */
  const sent = (r) => Boolean(/^[>&]/.test(r.op) && r.target && r.target.parts.length === 1 && r.target.parts[0].type === 'procsub');
  // >&$fd や >&"${BC[1]}" のように、番号が変数に入っているもの
  /** @param {ShellRedir} r */
  const byNumber = (r) => Boolean(r.op === '>&' && r.target && /^"?\$(?:\w+|\{\w+(?:\[\w+\])?\})"?-?$/.test(r.target.text));
  // >&3- のように、番号を移すもの。移したあと、元の番号は閉じる
  /** @param {ShellRedir} r */
  const movedFrom = (r) => (/^[<>]&$/.test(r.op) && r.target && /.-$/.test(r.target.value) && (/^\d+-$/.test(r.target.value) || /^"?\$/.test(r.target.text)) ? r.target.text.replace(/-$/, '') : '');
  // 2>&1 は、書いた所での行き先に合わせるので、> との順番で結果が変わる
  /** @param {ShellRedir} r @param {ShellRedir[]} all */
  function sameText(r, all) {
    const [from, to] = [r.fd === null ? 1 : r.fd, Number(r.target.value)];
    const at = all.indexOf(r);
    const file = (/** @type {ShellRedir} */ x) => Boolean(x.target && /^(?:>|>>|>\||&>|&>>)$/.test(x.op) && (/^&/.test(x.op) || (x.fd === null ? 1 : x.fd) === to));
    const before = all.slice(0, at).filter(file).pop();
    const after = all.slice(at + 1).find(file);
    if (before && !sent(before)) return `${FD(from)}を、${FD(to)}と同じ行き先（${before.target.value === '/dev/null' ? '捨てる' : C(before.target.text)}）に出す`;
    if (after) return `${FD(from)}を、${FD(to)}の、ここまでの行き先（画面など）に出す。あとに書いた ${C(after.op + ' ' + after.target.text)} は、${FD(from)}には効かない`;
    return `${FD(from)}を、${FD(to)}と同じ所に出す`;
  }
  /** @param {ShellRedir} r @param {ShellRedir[]} [all] */
  function redirText(r, all = [r]) {
    const t = r.target ? r.target.text : '';
    const v = r.target ? r.target.value : '';
    const nul = v === '/dev/null';
    if (r.broken === 1) return `番号を書く所に、${C(t)} と書いてあるので、エラーになる`;
    if (r.broken) return `${r.op[0] === '<' ? '読むファイル' : '出力先'}が ${r.broken} つに広がるので、エラーになる`;
    const at = r.target && r.target.glob ? meant(r.target) : C(t);
    // exec {fd}< f は、空いている番号で開いて、その番号を fd に入れる
    if (r.fdVar) {
      if (v === '-') return `変数 ${C(r.fdVar)} に入っている番号を閉じる`;
      const way = r.op === '<>' ? 'を読み書きする' : r.op[0] === '<' ? 'を読む' : r.op === '>>' ? 'の最後に書き足す' : 'に書き込む';
      const from = /&$/.test(r.op) ? `番号 ${C(movedFrom(r) || t)} と同じ所` : r.op === '<<<' ? `文字列 ${C(t)} ` : /^<</.test(r.op) ? '下に書いた文' : `${at} `;
      return `${from}${way}ための、空いている番号を開き、変数 ${C(r.fdVar)} に入れる${/^>\|?$/.test(r.op) && !nul && !sent(r) ? '（もうあれば、中身は置き換わる）' : ''}${movedFrom(r) ? `。${C(movedFrom(r))} 番は閉じる` : ''}`;
    }
    const what = FD(r.fd === null ? (r.op[0] === '<' ? 0 : 1) : r.fd);
    switch (r.op) {
      case '>': case '>|': if (sent(r)) return `${what}を、${C(t)} の中のコマンドに渡す`; return nul ? `${what}を捨てる` : `${what}を ${at} に書き込む（もうあれば、中身は置き換わる${r.op === '>|' ? '。上書きを禁じる設定（noclobber）でも書き込む' : ''}）`;
      case '>>': return nul ? `${what}を捨てる` : `${what}を ${at} の最後に書き足す`;
      case '&>': return nul ? '標準出力と標準エラー出力の両方を捨てる' : `標準出力と標準エラー出力の両方を ${at} に書き込む（もうあれば、中身は置き換わる）`;
      case '&>>': return `標準出力と標準エラー出力の両方を ${at} の最後に書き足す`;
      case '<': return nul ? '入力を空にする' : `${r.fd ? `${what}に` : ''} ${at} の中身を入力として渡す`;
      case '<>': return `${C(t)} を読み書きの両方ができるように開く`;
      case '<<<': return `${r.fd ? `${what}に、` : ''}文字列 ${C(t)} を入力として渡す`;
      case '<<': case '<<-': return `${r.fd ? `${what}に、` : ''}次の行から、${C(v)} だけの行の前までを入力として渡す（ヒアドキュメント）${r.op === '<<-' ? '。行の先頭のタブは除く' : ''}${r.target && r.target.quoted ? '。中の $ などは、そのままの文字として渡す' : r.body && /(^|[^\\])(?:\$[\w{(@*#?!$]|`)/.test(r.body.text) ? '。中の $ などは、値に置き換えてから渡す' : ''}`;
      case '>&':
        if (movedFrom(r)) return `${what}を${/^\d/.test(v) ? FD(v.slice(0, -1)) : ` ${C(movedFrom(r))} の番号`}と同じ所に出し、${C(movedFrom(r))} 番は閉じる`;
        if (/^\d+$/.test(v)) return sameText(r, all);
        if (v === '-') return `${what}を閉じる（コマンドが何かを出そうとすると、エラーになる）`;
        if (byNumber(r)) return `${what}を、${C(t)} の番号の所に出す`;
        return `標準出力と標準エラー出力の両方を ${at} に書き込む（もうあれば、中身は置き換わる）`;
      case '<&':
        if (v === '-') return `${what}を閉じる（コマンドが読もうとすると、エラーになる）`;
        if (movedFrom(r)) return `${what}を${/^\d/.test(v) ? FD(v.slice(0, -1)) : ` ${C(movedFrom(r))} の番号`}と同じ所から読み、${C(movedFrom(r))} 番は閉じる`;
        return `${what}を${/^\d+$/.test(v) ? FD(v) : C(t)}と同じ所から読む`;
      default: return '';
    }
  }
  /** @param {any} ctx @param {ShellRedir} r @param {ShellRedir[]} [all] */
  function redirRow(ctx, r, all) {
    const kids = r.target ? wordRows(ctx, r.target, { quoteNote: false }) : [];
    if (r.body && r.body.text) {
      // 目印を引用符で囲むかどうかで、中の $ の扱いが変わる
      const marks = /(^|[^\\])(?:\$[\w{(@*#?!$]|`)/.test(r.body.text);
      kids.push(row(ctx, r.body.start, r.body.end, '渡す中身', { kind: 'arg', note: !marks || !r.target ? '' : r.target.quoted ? `目印 ${C(r.target.text)} を引用符で囲んでいるので、中の変数や ${C('$( )')} は置き換えず、書いたとおりに渡す` : `中の変数や ${C('$( )')} は、値に置き換えてから渡す。書いたとおりに渡すには、目印を ${C(`'${r.target.text}'`)} のように囲む`, kids: innerRows(ctx, r.body.inner) }));
    }
    return row(ctx, r.start, r.end, redirText(r, all), { kind: 'redir', kids });
  }
  // echo a > f1 > f2 や、2>&1 1>&2 のように、同じ出力の行き先を何度も変えるもの。左から順にたどって、最後の行き先を書く
  /** @param {{ redirs?: ShellRedir[] }} node @returns {string[] | null} */
  function redirMixed(node) {
    const list = (node.redirs || []).filter((r) => r.target && /^(?:>|>>|>\||>&|&>|&>>)$/.test(r.op) && !(r.fd > 2));
    const hits = (/** @type {number} */ fd) => list.filter((r) => /^&/.test(r.op) || (r.op === '>&' && r.fd === null && !/^[\d-]+$/.test(r.target.value)) || (r.fd === null ? 1 : r.fd) === fd).length;
    const swap = list.length === 2 && list.every((r) => r.op === '>&') && hits(1) === 1 && hits(2) === 1 && list.every((r) => /^[12]$/.test(r.target.value));
    if (!swap && hits(1) < 2 && hits(2) < 2) return null;
    // zsh では、出力先を 2 つ以上書くと、どれにも同じものを書き込む
    if (root.ShellParse.isZsh() && list.every((r) => /^>[>|]?$/.test(r.op) && (r.fd === null || r.fd === 1))) return [`出力は ${join(list.map((r) => C(r.target.text)))} ${list.length === 2 ? 'の両方に' : 'のどれにも'}${list.every((r) => r.op === '>>') ? '書き足す' : list.some((r) => r.op === '>>') ? '書き込む' : '書き込む（元の中身は消える）'}`];
    if (list.length !== (node.redirs || []).filter((r) => /^[>&]/.test(r.op)).length || list.some((r) => sent(r) || byNumber(r) || (r.op === '>&' && /^(?:[03-9]|\d\d+|-)$/.test(r.target.value)))) return null;
    /** @type {Record<number, any>} */
    const now = { 1: 'out', 2: 'err' };
    for (const r of list) {
      const fd = r.fd === null ? 1 : r.fd;
      if (r.op === '>&' && /^[12]$/.test(r.target.value)) now[fd] = now[r.target.value];
      else if (/&/.test(r.op)) { now[1] = r; now[2] = r; } else now[fd] = r;
    }
    const where = (/** @type {any} */ x) => (x === 'out' ? '、画面などの元の行き先に出す' : x === 'err' ? '標準エラー出力に出す' : x.target.value === '/dev/null' ? '捨てる' : `${C(x.target.text)} に${/>>/.test(x.op) ? '書き足す' : '書き込む（元の中身は消える）'}`);
    const left = list.filter((r) => !(r.op === '>&' && /^[12]$/.test(r.target.value)) && now[1] !== r && now[2] !== r && r.target.value !== '/dev/null');
    const out = left.map((r) => `${C(r.target.text)} は${/>>/.test(r.op) ? '、なければ作られるだけになる' : '空になるだけで、何も書き込まれない'}`);
    if (now[1] === now[2]) out.push(`出力とエラーは${typeof now[1] === 'string' ? '、どちらも' : ''}${where(now[1])}`);
    else { if (now[1] !== 'out') out.push(`出力は${where(now[1])}`); if (now[2] !== 'err') out.push(`エラーは${where(now[2])}`); }
    return out;
  }
  // 要約に添える、入出力の行き先
  // 入力をどこから受け取るか。文にもう書いてあるときは書かない
  /** @param {{ redirs?: ShellRedir[] }} node @param {string} text @param {boolean} nested @returns {string[]} */
  function inputSummary(node, text, nested) {
    const r = (node.redirs || []).filter((x) => x.target && /^<(?:<-?|<<|&|>)?$/.test(x.op) && !x.fd && !x.fdVar).pop();
    if (!r || !r.target) return [];
    const t = C(r.target.text);
    // read -u 3 x <<< a の a は、読まない
    const at = readsFrom((/** @type {any} */ (node).words || []).map((/** @type {ShellWord} */ w) => w.value));
    if (/^\d+$|^\{/.test(at) && at !== '0' && !/^(?:<&|<>)$/.test(r.op) && feedOf(node) !== r) return [`読むのは番号 ${C(at.replace(/^\{(.*)\}$/, '$$$1'))} なので、${r.op === '<<<' ? `文字列 ${t} ` : r.op === '<' ? `${t} ` : '下に書いた文（ヒアドキュメント）'}は読まない`];
    if (r.op !== '<>' && (text.includes(t) || r.op === '<' && text.includes(fromName(node)) || /ヒアドキュメント|下に書いた文|標準入力|受け取/.test(text))) return [];
    if (r.op === '<') return [r.target.value === '/dev/null' ? '入力は空にする' : `入力は ${t} から読む`];
    if (r.op === '<>') return [`${t} を、読み書きの両方ができる入力として開く`];
    if (r.op === '<<<') return [`入力として、文字列 ${t} を渡す`];
    if (r.op === '<&') return r.target.value === '-' ? ['入力を閉じる'] : [];
    return nested ? [] : [`入力として、下に書いた文（ヒアドキュメント${r.op === '<<-' ? '。行の先頭のタブは除く' : ''}）を渡す`];
  }
  /** @param {ShellRedir} r */
  const brokenWhy = (r) => (r.broken === 1 ? `${C(`${r.fdVar ? `{${r.fdVar}}` : r.fd === null ? '' : r.fd}${r.op}`)} の後ろの ${C(r.target.text)} が番号ではないので` : `${/^</.test(r.op) ? '読むファイル' : '出力先'}の ${C(r.target.text)} が ${r.broken} つに広がるので`);
  // 出力先が決まらずにエラーになるときでも、先に実行されるもの。引数と、それより前の出力先に書いた $( ) や <( ) の中
  /** @param {any} node @param {ShellRedir} r @returns {string} */
  function early(node, r) {
    if (!node || node.type && node.type !== 'simple') return '';
    const words = [...(node.assigns || []), ...(node.words || []), ...node.redirs.slice(0, node.redirs.indexOf(r) + 1).map((/** @type {ShellRedir} */ x) => x.target)].filter(Boolean);
    const all = words.flatMap((/** @type {ShellWord} */ w) => innerCommands(w.parts, true));
    const marks = [...new Set(all.map((/** @type {any} */ p) => (p.type === 'procsub' ? `${p.dir}( )` : p.tick ? '' : '$( )')))];
    return !all.length ? '' : marks.includes('') ? '引数などの中に書いたコマンド' : `${marks.map(C).join(' と ')} の中のコマンド`;
  }
  /** @param {{ redirs?: ShellRedir[] }} node */
  function redirSummary(node) {
    const broken = node.redirs.find((r) => r.broken);
    if (broken) {
      const first = early(node, broken);
      return [`ただし、${brokenWhy(broken)}、エラーになり、${first ? `${first}だけを実行する` : '何も実行しない'}`];
    }
    const mixed = redirMixed(node);
    if (mixed) return mixed;
    const out = [];
    /** @type {string[]} */
    const closed = [];
    const errToOut = node.redirs.some((r) => r.op === '>&' && r.fd === 2 && r.target && r.target.value === '1');
    let toFile = null;
    for (const r of node.redirs) {
      if (!r.target) continue;
      const t = r.target.brace || r.target.glob ? meant(r.target) : C(r.target.text);
      const nul = r.target.value === '/dev/null';
      // exec {fd}< f
      if (r.fdVar) {
        const name = C(r.fdVar);
        if (r.target.value === '-') closed.push(`変数 ${name} に入っている番号を閉じる`);
        else out.push(`${/&$/.test(r.op) && !root.ShellParse.toBoth(r) ? `番号 ${movedFrom(r) ? C(movedFrom(r)) : t} と同じ所` : t} を、空いている番号の${{ '<': '入力', '<&': '入力', '<<<': '入力', '<>': '入力と出力' }[r.op] || '出力'}として開き、その番号を変数 ${name} に入れる${/^>\|?$/.test(r.op) && !nul && !sent(r) ? `（${t} の元の中身は消える）` : ''}${movedFrom(r) ? `（${C(movedFrom(r))} 番は閉じる）` : ''}`);
        continue;
      }
      const fd = r.fd === null ? 1 : r.fd;
      if (r.fd !== null && r.fd > 2 && /^(?:>|>>|>\||<|<>|<<<|<<-?|[<>]&)$/.test(r.op)) {
        if (root.ShellParse.toBoth(r)) { out.push(`${t} を番号 ${C(String(r.fd))} の出力として開き、エラーもそこに出す`); continue; }
        if (/&/.test(r.op)) { const n = r.target.value; const own = { 0: '標準入力', 1: '今の標準出力', 2: '今の標準エラー出力' }[n]; if (n === '-') closed.push(`番号 ${C(String(r.fd))} を閉じる`); else if (movedFrom(r)) out.push(`番号 ${C(movedFrom(r))} を、番号 ${C(String(r.fd))} に移す（${C(movedFrom(r))} 番は閉じる）`); else out.push(`番号 ${C(String(r.fd))} を、${own || `番号 ${C(r.target.text)}`}${own ? '' : ' '}と同じ所につなぐ`); continue; } else { out.push(`${r.op === '<<<' ? `文字列 ${t}` : /^<</.test(r.op) ? '下に書いた文（ヒアドキュメント）' : t}${/^<<-?$/.test(r.op) ? '' : ' '}を番号 ${C(String(r.fd))} の${/^<<|^<$/.test(r.op) ? '入力' : r.op === '<>' ? '入力と出力' : '出力'}として開く`); continue; }
      }
      if (r.op === '>&' && movedFrom(r)) { const from = movedFrom(r); out.push(`${fd === 2 ? 'エラーは' : '出力は'}${from === '1' ? '標準出力' : from === '2' ? '標準エラー出力' : ` ${C(from)} 番の出力`}に出す（${C(from)} 番は閉じる）`); continue; }
      if (byNumber(r)) { out.push(`${r.fd === 2 ? 'エラーは' : '出力は'} ${t} の番号の所に出す`); continue; }
      if (r.op === '>&' && r.target.value === '-') { out.push(`${fd === 2 ? '標準エラー出力' : '標準出力'}を閉じる（何かを出そうとすると、エラーになる）`); continue; }
      if (sent(r) && fd <= 2) { if (fd === 1) toFile = r; out.push(`${r.op[0] === '&' || root.ShellParse.toBoth(r) && fd === 1 ? '出力とエラーは' : fd === 1 ? '出力は' : 'エラーは'} ${t} に渡す`); continue; }
      if (r.op === '&>' || r.op === '&>>' || (r.op === '>&' && fd !== 2 && !/^[\d-]+$/.test(r.target.value))) out.push(nul ? '出力とエラーは捨てる' : `出力とエラーは ${t} に${r.op === '&>>' ? '書き足す' : '書き込む'}`);
      else if (/^>/.test(r.op) && (r.op !== '>&' || fd === 2 && root.ShellParse.toBoth(r))) {
        if (fd === 1) { toFile = r; out.push(nul ? '出力は捨てる' : `出力は ${t} に${r.op === '>>' ? '書き足す' : V.NOWHERE.test(r.target.value) ? '書き込む' : '書き込む（元の中身は消える）'}`); } else if (fd === 2) out.push(nul ? 'エラーは表示しない' : `エラーは ${t} に${r.op === '>>' ? '書き足す' : '書き込む'}`);
      }
    }
    // echo … >&2 のように、ほかの出し先に向けたもの
    for (const r of node.redirs) if (r.op === '>&' && !r.fdVar && r.target && r.fd !== 2 && !(r.fd > 2) && /^\d+$/.test(r.target.value) && r.target.value !== '1') out.push(r.target.value === '2' ? '出力は標準エラー出力に出す' : `${C(r.target.value)} 番の出力に出す`);
    for (const r of node.redirs) if (r.op === '>&' && !r.fdVar && r.target && r.fd === 2 && /^\d+$/.test(r.target.value) && !/^[12]$/.test(r.target.value)) out.push(`エラーは ${C(r.target.value)} 番の出力に出す`);
    if (errToOut) {
      const order = node.redirs.findIndex((r) => r.op === '>&' && r.fd === 2);
      const f = toFile ? node.redirs.indexOf(toFile) : -1;
      out.push(f >= 0 && f < order ? (/^"?(?:>\(|\/dev\/)/.test(toFile && toFile.target ? toFile.target.text : '') ? 'エラーも同じ所に出す' : 'エラーも同じファイルに書き込む') : f > order ? 'エラーは、ファイルではなく、画面などの元の行き先に出す' : 'エラーも出力と一緒にする');
    }
    return out.concat(closed);
  }

  // ---------- 1 つのコマンド ----------

  // 引用符で囲んだだけの値は引用符を外して見せる。変数などを含むときは、書いたまま見せる
  // 画面の色を変える印などが入っているものは、書いたままを見せる
  const shown = (w) => (w.run ? runText(w.run) : /[\x00-\x08\x0b-\x1f\x7f]/.test(w.value || '') ? C(w.text) : C(w.quoted && !w.dynamic && !w.parts.some((p) => p.type === 'text') && w.value || /^(?:[^\\'"$`]|\\[{},])*\\[{},]/.test(w.text) && !w.dynamic && !/\\(?![{},])/.test(w.text) ? w.value : w.text));

  // コマンドに実際に渡るものが分かるように、広がるものと置き換わるものを言葉で書く
  /** @param {ShellWord} w @returns {string} */
  function meant(w) {
    if (w.run) return runText(w.run);
    const p = w.parts.length === 1 ? w.parts[0] : null;
    if (p && p.type === 'procsub' && p.dir === '<' && p.body) { const code = w.text.replace(/^<\(\s*|\s*\)$/g, ''); return code.includes('\n') || code.length > 60 ? '中のコマンドの出力' : `${C(code)} の出力`; }
    if (w.glob && !w.dynamic && !w.brace) return `${C(w.text)} に合うファイル`;
    const all = w.brace ? pieces(w) : null;
    if (all && all.n) return all.last === null ? all.first.map(shown).join(' と ') : runText(all);
    return outputOnly(w) ? tested(w) : shown(w);
  }

  function valueInfo(o) {
    const arg = o.opt.arg;
    if (o.value === null) return { text: '', note: '' };
    const w = o.valueWord;
    const dynamic = w && w.dynamic;
    if (arg && arg.choices && !dynamic) {
      const list = o.value.split(',').map((v) => arg.choices.find((c) => c.value === v));
      if (list.every(Boolean) && list.every((c) => c.desc)) return { text: list.map((c) => `${c.desc}（${C(c.value)}）`).join('か'), note: '' };
    }
    if (!dynamic && arg) {
      const r = V.explainValue(arg.kind, o.value, o.opt);
      if (r) return { text: r.text, note: r.note || '' };
    }
    if (dynamic && arg && /^(?:volume|host|remote|ports|days|minutes)$/.test(arg.kind)) {
      const r = V.explainValue(arg.kind, o.value, o.opt);
      if (r) return { text: r.text, note: r.note || '' };
    }
    return { text: C(dynamic || !o.value ? o.valueText : o.value), note: '' };
  }
  function optText(o) {
    const desc = o.opt.desc;
    if (!desc.includes('{v}')) {
      // --color=never のように、値で意味が変わるもの
      const c = o.value && o.opt.arg && o.opt.arg.choices && o.opt.arg.choices.find((x) => x.value === o.value);
      if (!c || !c.desc) return desc;
      if (c.whole) return c.desc;
      return c.value === 'never' && /付ける$/.test(desc) ? desc.replace(/^種類ごとに/, '').replace(/付ける$/, '付けない') : `${desc}（${c.desc}）`;
    }
    // rg -g '!*.js' のように、! で始めると除くもの
    if (/（! で始めると除く）$/.test(desc) && /^!./.test(o.value || '')) return `名前が ${C(o.value.slice(1))} に合うファイルを除く`;
    const v = valueInfo(o);
    // 「（書かないと、今のコミット）」と書いてあれば、値を省いたときに、その言葉を当てはめる
    const rest = /（書かないと、([^（）]+)）$/.exec(desc);
    if (rest) {
      const body = desc.slice(0, rest.index);
      if (o.value !== null) return body.replace('{v}', v.text);
      return /^すべての/.test(rest[1]) ? body.replace(/\{v\} に合う[^を]+/, rest[1]) : body.replace(/ ?\{v\} ?/, rest[1]);
    }
    if (o.value !== null) return desc.replace('{v}', v.text);
    // 値を省いたとき、または書きかけのとき
    if (o.opt.arg && o.opt.arg.optional) return noValueText(o);
    return desc.replace('{v}', o.opt.arg && /^(?:head|tail)num$/.test(o.opt.arg.kind) ? `${o.opt.arg.kind === 'headnum' ? '最初' : '最後'}の${blank(o)}${o.opt.arg.name === '行数' ? '行' : ''}を` : blank(o));
  }
  // 値を省いて書いたときの説明。{v} を取り除くだけでは文にならないもの
  const NO_VALUE = {
    '--context': 'SELinux のラベルを、既定のものにする', '--abbrev': '番号を短くする',
    '--submodule': 'サブモジュールの変更を、コミットの一覧（log）の形式で表示する', '--pretty': '通常の形式（medium）で表示する',
    'tar --checkpoint': '10 個のかたまりごとに、進み具合を表示する', 'xz --files': '対象の名前を、標準入力から 1 行ずつ読む',
    'xz --files0': '対象の名前を、標準入力からヌル文字区切りで読む', 'tee --output-error': '書き込めなかったとき、パイプの先を除いて、知らせて続ける',
    'od -w': '1 行に 32 バイトずつ表示する', '7z -p': '画面で打ち込んだパスワードを使う', 'top -w': '-b のときの幅を、できるだけ広くする',
    'lsof +L': 'リンクの数も表示する', 'lsof -r': '15 秒ごとに繰り返す', 'journalctl --case-sensitive': '-g で、大文字と小文字を区別する',
    'fdisk -u': '大きさなどを、セクターの単位で表示する', 'ssh-copy-id -i': '既定の公開鍵（~/.ssh/id*.pub）を登録する',
    'grep -O': '見つかったファイルを、ページャー（less など）で開く', 'format-patch --from': 'From の行を、自分の名前にする',
    'gc --prune': 'どこからも使われていない、2 週間より古いものを消す', 'man -T': '印刷用の PostScript の形式にして出す',
    'man -H': 'HTML にして、既定のブラウザで表示する', 'mongodump --archive': '1 つにまとめて、標準出力に出す',
    'mongorestore --archive': '1 つにまとめたものを、標準入力から読む', 'htop -u': '自分のプロセスだけを表示する',
    'xgettext -k': '既定の関数の名前（gettext など）を、取り出す対象にしない',
  };
  function noValueText(o) {
    const D = { '--tmpdir': { mktemp: '一時ファイル用のディレクトリの中に作る' }, '-p': { mysql: 'パスワードを打ち込むように求める', mysqldump: 'パスワードを打ち込むように求める' }, '-n': { journalctl: '最後の 10 行を表示する' }, '-b': { journalctl: '今回の起動からのログだけを表示する' }, '-i': { lsof: 'ネットワークの接続を表示する' }, '-j': { make: '同時に、数を決めずに動かす' }, '-o': { set: '設定の一覧を表示する' } };
    const t = D[o.key] && D[o.key][o.spec.name] || /** @type {Record<string, string>} */ (NO_VALUE)[`${o.spec.name} ${o.opt.names[0]}`] || /** @type {Record<string, string>} */ (NO_VALUE)[o.opt.names[0]];
    if (/^パスワード \{v\} でつなぐ/.test(o.opt.desc)) return 'パスワードを打ち込むように求める';
    // hdparm -W のように、値を書かないと今の値を表示するもの
    if (o.spec.name === 'hdparm') return o.opt.desc.replace(/ ?\{v\}.*$/, '表示する');
    return t || o.opt.desc.replace(/（[^（）]*\{v\}[^（）]*）/, '').replace(/ ?\{v\} ?/, '');
  }

  const STDIN_DASH = new Set('cat tac nl head tail wc sort uniq shuf cut paste join comm diff sdiff diff3 cmp grep egrep fgrep zgrep zcat bzcat xzcat gzip gunzip bzip2 bunzip2 xz unxz zstd md5sum sha1sum sha224sum sha256sum sha384sum sha512sum b2sum cksum sum base64 base32 basenc od xxd awk gawk mawk nawk sed fold fmt pr expand unexpand tsort ptx less file split csplit tee_ iconv column rev bat rg ag shellcheck'.split(' '));
  // read -u 3 や mapfile -u 3 が読む番号。書いていなければ 0
  /** @param {string[]} texts */
  function readsFrom(texts) {
    const u = texts[0] === 'read' ? /^-[rseE]*u/ : /^(?:mapfile|readarray)$/.test(texts[0]) ? /^-t*u/ : null;
    const k = u ? texts.findIndex((t) => u.test(t)) : -1;
    return !u || k < 0 ? '0' : root.ShellParse.doorOf(texts[k].replace(u, '') || texts[k + 1] || '');
  }
  // コマンドが読む番号に、<、<<<、<< でつないだもの。read -u 3 なら 3 番、ほかは標準入力。outer は、外側の while など
  /** @param {any} node @param {any} [outer] @returns {ShellRedir | null} */
  function feedOf(node, outer) {
    const texts = (node.words || []).map((/** @type {ShellWord} */ w) => w.value);
    const at = readsFrom(texts);
    const all = [...((outer && outer.redirs) || []), ...(node.redirs || [])];
    const r = root.ShellParse.fedBy(all, at);
    if (r) return r.target ? r : null;
    // $fd が何番か、ここからは分からないときは、番号を付けて開いたものとみなす
    const door = [...all].reverse().find((x) => x.op === '<&' && x.target && !x.fd && !x.fdVar);
    return !/^\{/.test(at === '0' && door ? root.ShellParse.doorOf(door.target.value) : at) ? null : all.find((x) => /^<(?:<<|<-?)?$/.test(x.op) && x.target && (x.fdVar || x.fd)) || null;
  }
  // パイプの後ろでも、bash <&3 や read -u 3 は、パイプから読まない。読む番号を返す。閉じていれば -、パイプやファイルから読むなら空
  /** @param {any} node @returns {string} */
  function otherDoor(node) {
    const first = node.type === 'loop' && node.cond.items.length === 1 ? node.cond.items[0].node.cmds[0] : null;
    const reads = first && first.type === 'simple' ? first : node;
    const all = [...(node.redirs || []), ...(reads === node ? [] : reads.redirs || [])];
    if (feedOf(reads, reads === node ? null : node)) return '';
    let door = readsFrom((reads.words || []).map((/** @type {ShellWord} */ w) => w.value));
    let shown = door;
    for (const r of [...all].reverse()) {
      if (!/^</.test(r.op) || (r.fdVar ? `{${r.fdVar}}` : String(r.fd === null ? 0 : r.fd)) !== door) continue;
      const to = root.ShellParse.linkOf(r);
      if (to === null) return '';
      if (to === '-') return '-';
      shown = to;
      door = root.ShellParse.doorOf(to);
    }
    return door === '0' ? '' : shown.replace(/^\{(.*)\}$/, '$$$1');
  }
  // そのうち、< でつないだもの
  /** @param {any} node @param {any} [outer] @returns {ShellRedir | null} */
  function fileOf(node, outer) {
    const r = feedOf(node, outer);
    return r && r.op === '<' ? r : null;
  }
  // < で渡したファイルの名前。<( ) なら、中のコマンドの出力
  /** @param {any} node */
  function fromName(node) {
    const r = fileOf(node);
    if (!r) return '';
    const cmd = /^<\(([^]*)\)$/.exec(r.target.text);
    return !cmd ? r.target.glob || r.target.brace && !r.broken ? meant(r.target) : C(r.target.text) : cmd[1].length > 40 ? '次のコマンドの出力' : `コマンド ${C(cmd[1].trim())} の出力`;
  }
  // <<< のあとの文字列。変数が入っていれば、その値であることも書く
  /** @param {any} node */
  function hereText(node) {
    const w = /** @type {any} */ (feedOf(node)).target;
    return w.dynamic ? `${saidValue(w) || `${C(w.text)} の値`}` : `文字列 ${C(w.text)} `;
  }
  // 「コンテナ 受け取った値 を消す」のような並びを「受け取った名前のコンテナを消す」にする
  /** @param {string} t */
  function givenText(t) {
    return t.split(` ${C('{}')} `).join('受け取った値').split(C('{}')).join('受け取った値')
      .replace(/([ァ-ヶー]+|[A-Z][a-z]+|(?:環境)?変数|関数|配列|設定|別名) ?受け取った(?:値|名前の(?:もの|ファイル))/g, (_, noun) => `受け取った${noun === 'プロセス' ? '番号' : /^(?:コンテナ|イメージ)$/.test(noun) ? '番号か名前' : '名前'}の${/[a-z]/.test(noun) ? ` ${noun} ` : noun}`)
      .replace(/(文字|名前|数|相手) ?受け取った値/g, '受け取った$1').replace(/(\u0002) ?受け取った値 ?と(表示|出力)する/, '$1 と受け取った値を$2する');
  }
  // オプションの細かい動きを書き足さない要約の文。given は、xargs から渡される引数を足して読んだものか
  /** @param {CommandInfo} info @param {ShellSimple} node @param {boolean} [given] */
  const plainText = (info, node, given) => { const t = mainText(info, node, {}); return tidy(given ? givenText(t) : t); };
  // オプションの動きも書き足した要約の文
  /** @param {CommandInfo} info @param {ShellSimple} node @param {boolean} [given] */
  const fullText = (info, node, given) => { const t = sentence(info, node, {}); return tidy(given ? givenText(t) : t); };
  // xargs から渡される引数の呼び方
  /** @param {CommandInfo} info @param {any} o */
  function holeText(info, o) {
    if (!o.role || o.role.kind !== 'path') return '受け取った値';
    if (info.name === 'dpkg' && info.opts.some((x) => /^(?:-r|-P|--purge|--remove|--configure)$/.test(x.name))) return '受け取った名前のパッケージ';
    return `受け取った名前の${/ディレクトリ/.test(o.role.name) ? 'ディレクトリ' : /^(?:rm|cp|mv|ln|ls|ll|du|stat|chmod|chown|chgrp|rsync|scp|(?:bsd)?tar)$/.test(info.name) ? 'もの' : 'ファイル'}`;
  }
  // 要約の文を作る関数（辞書の say）に渡すもの
  function sayHelper(info, node, env) {
    const find = (keys) => info.opts.filter((o) => keys.some((k) => root.CommandDict.isOpt(o, k)));
    // cat - のように、- を標準入力と読むコマンド
    const named = (o) => /^(?:cat|tac|nl|head|tail|wc|sort|uniq|cut|grep|egrep|fgrep|zcat|zgrep|awk|gawk|mawk|sed|less|more|rev|od|xxd|base64|\w+sum)$/.test(info.name) && o.role && o.role.kind === 'path' && !/書く/.test(o.role.name) && outputOnly(o.word) && !o.word.run;
    // sort $(echo f) は、出力そのものではなく、出力に書いてある名前のファイルを読む
    const word = (o) => (named(o) ? `${tested(o.word)}に書いてある名前のファイル` : o.word.hole ? holeText(info, o) : o.word.value === '-' && o.role && o.role.kind === 'path' && !/書く/.test(o.role.name) && STDIN_DASH.has(info.name) ? (env.piped ? '受け取ったもの' : '標準入力') : o.word.value === '{}' && env.hole ? env.hole : meant(o.word));
    const fed = feedOf(node);
    const stdinFile = fed && fed.op === '<' ? fed : null;
    const doc = fed && /^<<-?$/.test(fed.op) ? fed : null;
    const here = fed && fed.op === '<<<' ? fed : null;
    const extra = root.CommandDict.extraArgs(info);
    const own = info.operands.filter((o) => !o.fixedRole && !extra.includes(o));
    return {
      has: (...keys) => find(keys).length > 0,
      val: (key) => { const l = find([key]).filter((o) => o.value !== null); const o = l[l.length - 1]; if (o) return valueInfo(o).text; const none = find([key]).find((x) => x.missing); return none ? blank(none) : ''; },
      vals: (key) => find([key]).filter((o) => o.value !== null || o.missing).map((o) => (o.missing ? blank(o) : valueInfo(o).text)),
      raw: (key) => { const l = find([key]).filter((o) => o.value !== null); return l.length ? l[l.length - 1].value : ''; },
      order: (...keys) => find(keys).map((o) => o.key),
      opts: (key) => find([key]).filter((o) => o.value !== null).map((o) => ({ text: o.valueText, value: o.valueWord && !o.attached ? o.valueWord : { value: o.value, dynamic: o.valueWord && o.valueWord.dynamic } })),
      args: own.map(word),
      // parallel の ::: のあとのように、役割が決まっている引数
      fixed: info.operands.filter((o) => o.fixedRole === '渡すもの').map(word),
      // set +e のように、やめるほうの書き方の説明
      off: info.items.filter((i) => i.type === 'plusoff').map((i) => i.text),
      dry: root.ShellParse.isDry(info),
      // -- の前にあった引数の数（-- がなければ null）
      dash: info.afterDash,
      // +2 のように、+ で始まる引数（+ を除いたもの）
      plus: info.items.filter((i) => i.type === 'plus').map((i) => i.word.value.slice(1))[0] || '',
      arg: (k) => (own[k] ? word(own[k]) : ''),
      rawArg: (k) => root.CommandDict.opValue(info, own, k),
      role: (name) => info.operands.filter((o) => o.role && o.role.name === name).map(word),
      // オプションのあとに書いた引数と、前に書いた引数
      after: (key) => { const o = find([key])[0]; return o ? own.filter((p) => p.word.start > o.start).map(word) : []; },
      // dig の +short のような語
      pluses: info.items.filter((i) => i.type === 'plusword').map((i) => i.word.value),
      word: (name) => { const o = info.operands.find((x) => x.role && x.role.name === name); return o ? o.word : null; },
      join,
      code: (t) => (t ? C(t) : '〈値〉'),
      // find -exec や xargs -I の中で、{} に入るもの
      hole: env.hole || '',
      // $(date) や ${x:-y} だけの引数を、中身が分かる言葉にしたもの。ほかの文字も混じるときは空
      said: (/** @type {number} */ k) => (own[k] ? saidValue(own[k].word) : ''),
      // 引数を書いたままの形式で見るとき（変数の代入の並びなど）
      texts: own.map((o) => o.word),
      // 続けて書いた引数を 1 つのコードとして見せる
      // 権限の書き方を文にする
      mode: (v) => (v ? V.octalMode(v) || V.symbolicMode(v) : ''),
      modeError: V.modeError,
      words: (l) => (l.some((/** @type {string} */ t) => /個$/.test(t)) ? join(l) : C(l.map(V.uncode).join(' '))),
      sed: (w) => (w ? readWith(w, V.explainSed) : null),
      // いくつかの -e をつないだもの。変数などが入っていれば読まない
      sedText: (/** @type {ShellWord[]} */ list) => (list.some((w) => w.dynamic) ? null : V.explainSed(list.map((w) => w.value).join('\n'))),
      value: (w, off) => valueText(w, off),
      awk: (w) => { const t = w ? readWith(w, (/** @type {string} */ s) => { const list = V.awkParts(s); return list && list.join('\u0003'); }) : null; return t ? t.split('\u0003') : null; },
      stdin: Boolean(env.piped || fed && fed.op !== '<>'),
      doc: Boolean(doc),
      // ヒアドキュメントの中の変数やコマンドが、値に置き換わるとき
      docTabs: Boolean(doc && doc.op === '<<-'),
      docVars: Boolean(doc && doc.target && !doc.target.quoted && doc.body && /(^|[^\\])(?:\$[\w{(@*#?!$]|`)/.test(doc.body.text)),
      input: env.passed ? '引数で' : here ? `${hereText(node)}から` : doc ? '下に書いた文（ヒアドキュメント）から' : env.piped ? '' : stdinFile ? `${fromName(node)} から` : '標準入力から',
      // xargs から、引数を受け取るとき
      passed: Boolean(env.passed),
      // うしろのコマンドにパイプで渡しているか
      next: Boolean(node.pipeline && node.pipeline.cmds.length > node.pipeIndex + 1),
      name: info.name,
      // 辞書にないオプションがあるか。値を取るかが分からないので、続く言葉が何かを決められない
      strange: info.items.some((/** @type {any} */ i) => i.type === 'unknown'),
      // less +F
      plusF: node.words.some((w) => w.value === '+F'),
      // 前に付けた変数の代入。IFS=, read のときの , を取り出す
      set: (/** @type {string} */ name) => { const a = node.assigns.find((y) => y.assign.name === name); return a ? a.value.slice(a.assign.valueStart - a.start) : null; },
      here: here && here.target ? C(here.target.text) : '',
      // 入力がファイルなら、その名前
      from: stdinFile && !env.passed ? fromName(node) : '',
      nested: info.nested.some((/** @type {any} */ n) => !(n.info && n.info.follows)),
      sub: info.sub,
      num: info.num,
      // 値の説明（辞書の値の種類ごと）。変数を含むときは空
      kind: (/** @type {string} */ k, /** @type {any} */ v) => { const r = v.dynamic ? null : V.explainValue(k, v.value); return (r && r.note) || ''; },
      signalText,
      numUnit: info.numUnit || '行',
      signal: info.signalWord ? `${C(info.signalWord.text.slice(1))} のシグナル` : info.signal ? signalText(info.signal) : find(['--signal']).length && find(['--signal'])[0].value ? signalText(find(['--signal'])[0].value) : find(['--signal']).length ? '〈シグナル〉' : '',
      redirected: node.redirs.some((r) => /^(?:>|>>|&>|&>>|>\|)$/.test(r.op) && r.fd !== 2),
      afterDash: info.afterDash === null ? null : own.slice(info.afterDash).map(word),
    };
  }
  // sed "s|__TAG__|$TAG|" のように変数が入ったもの。変数を 1 文字に置き換えて読み、あとで戻す
  function holes(w) {
    // 変数と $(…) を 1 文字の印に置き換え、引用符を外してから読む。読めたら、印を書いたままの形式に戻す
    /** @type {string[]} */
    const held = [];
    const take = (/** @type {any[]} */ parts) => parts.map((p) => {
      if (p.type === 'param' || p.type === 'command' || p.type === 'arith') return String.fromCharCode(0xe000 + held.push(w.text.slice(p.start - w.start, p.end - w.start)) - 1);
      if (p.type === 'double') return take(p.parts.map((/** @type {any} */ q) => ({ ...q, inDouble: true })));
      if (p.type === 'single') return w.text.slice(p.start - w.start + 1, p.end - w.start - 1);
      if (p.type === 'text' || p.type === 'escape') return w.text.slice(p.start - w.start, p.end - w.start).replace(p.inDouble ? /\\([$`"\\])/g : /^\\([$`"\\])$/, '$1');
      throw new Error(p.type);
    }).join('');
    let src;
    try { src = take(w.parts || []); } catch (_) { return null; }
    if (!held.length || held.length > 99) return null;
    return { src, back: (/** @type {string} */ t) => t.replace(/[\ue000-\ue0ff]/g, (c) => held[c.charCodeAt(0) - 0xe000]) };
  }
  // sed や awk のプログラムを文にする。変数などを含むときは、印に置き換えて読む
  /** @param {ShellWord} w @param {(src: string) => string | null} read */
  function readWith(w, read) {
    if (!w.dynamic) return read(w.value);
    const x = holes(w);
    const t = x && read(x.src);
    return t ? x.back(t) : null;
  }
  function signalText(s) {
    const x = V.signalName(s);
    return x ? `${x.name} シグナル${x.desc ? `（${x.desc}）` : ''}` : `${C(s)} のシグナル`;
  }

  // 名前=値 の値の説明。値が $(コマンド) や ${f%.gz} だけなら、何を入れるのかも書く
  /** @param {ShellWord} w @param {number} off */
  function valueText(w, off) {
    const text = w.text.slice(off);
    if (!text) return '空';
    // eval "x=\$$name" の中の $$name も、先に $name が値に置き換わる
    const twice = /^"?\$(\$[A-Za-z_]\w*)"?$/.exec(text);
    if (twice) return `名前が ${C(twice[1])} の値になっている変数の値`;
    const all = w.parts.filter((p) => p.end > w.start + off);
    const only = all.length === 1 && all[0].type === 'double' ? all[0].parts : all;
    const p = only.length === 1 && only[0].start >= w.start + off ? only[0] : null;
    if (p && p.type === 'command') return tested({ ...w, text, parts: all });
    if (p && p.type === 'arith') return `${C(p.text.trim())} の計算の結果`;
    if (zshSaid(p) || p && p.type === 'param' && !p.z && /^[(=~^+]./.test(p.name)) return varText(p);
    if (p && p.type === 'param' && !(p.inner || []).some((x) => x.type === 'command')) {
      if (/^:?[-=?]/.test(p.rest) || !p.rest && !p.prefix) return valued(text);
      return varText(p);
    }
    return named(text);
  }
  // $(date +%F) は「`date +%F` の出力」、${x:-y} は「変数 `x` の値（なければ `y`）」のように書く
  /** @param {ShellWord} w */
  function saidValue(w) {
    if (!w.dynamic) return '';
    const only = w.parts.length === 1 && w.parts[0].type === 'double' ? w.parts[0].parts : w.parts;
    if (only.length !== 1) return '';
    const p = only[0];
    if (zshSaid(p) || p.type === 'param' && !p.z && /^[(=~^+]./.test(p.name)) return varText(p);
    if (p.type === 'param' && /^[@*]$/.test(p.name) && !p.rest && !p.prefix) return allArgs(p.name, Boolean(w.quoted));
    if (p.type === 'param' && !p.rest && !p.prefix && !p.index) return VARS[p.name] ? `${VARS[p.name].replace(/（.*）$/, '')}（${C(w.text)}）` : /^\d+$/.test(p.name) ? `${p.name} 番目の引数（${C(w.text)}）` : `変数 ${C(p.name)} の値`;
    const t = valueText(w, 0);
    return t.includes(C(w.text)) && !/の出力/.test(t) ? '' : t;
  }
  // aws が読む環境変数
  /** @type {Record<string, string>} */
  const AWS_ENV = {
    AWS_ENDPOINT_URL: 'aws が、AWS の代わりにつなぐ先。手元のエミュレーターなどを使うときに決める',
    AWS_PROFILE: 'aws が使う設定の名前',
    AWS_REGION: 'aws が使う地域（リージョン）',
    AWS_DEFAULT_REGION: 'aws が使う地域（リージョン）',
    AWS_ACCESS_KEY_ID: 'aws がつなぐときの、キーの番号',
    AWS_SECRET_ACCESS_KEY: 'aws がつなぐときの、秘密のキー。ほかの人に見せない',
    AWS_SESSION_TOKEN: 'aws が、しばらくの間だけ使えるキーと一緒に送るもの',
    AWS_CONFIG_FILE: 'aws の設定のファイル',
    AWS_SHARED_CREDENTIALS_FILE: 'aws のキーを書いたファイル',
    AWS_CA_BUNDLE: 'aws が、つなぐ先の証明書を確かめるのに使うファイル',
    AWS_PAGER: 'aws の結果を 1 画面ずつ見せるコマンド。空なら、すべてを一度に表示する',
  };
  // 変数の代入の文。a[1]=x のような配列の 1 つの要素と、a=(x y) のような配列にも合わせる
  /** @param {ShellWord} a */
  function assignText(a) {
    const t = assignOnly(a);
    // プロンプトの見た目を決める変数なら、画面にどう出るかも書く
    if (AWS_ENV[a.assign.name]) return `${t}（${AWS_ENV[a.assign.name]}）`;
    if (!/^(?:PS1|PROMPT|RPROMPT)$/.test(a.assign.name) || a.assign.append) return t;
    const shows = V.promptText(a.text.slice(a.assign.valueStart - a.start), root.ShellParse.isZsh() || /PROMPT$/.test(a.assign.name));
    return shows ? `${t}（${a.assign.name === 'RPROMPT' ? '行の右端' : 'コマンドを打つ行の頭'}に ${C(shows)} のように出る）` : t;
  }
  // readonly にした変数で、そのコマンドが変えようとして、エラーになるもの
  /** @param {any} ctx @param {any} node @param {CommandInfo | null} info @returns {string[]} */
  function lockedIn(ctx, node, info, how = 'sure') {
    if (!ctx.locks) return [];
    const name = info && info.name || '';
    const words = info && !info.func ? info.operands.map((o) => o.word) : [];
    const named = (/** @type {any[]} */ list) => list.flatMap((w) => { const m = w && /^([A-Za-z_]\w*)(?:\[[^\]]*\])?$/.exec(w.value); return m ? [m[1]] : []; });
    const opt = (/** @type {string} */ key) => { const o = info && info.opts.find((x) => x.key === key); return o && o.value ? [{ value: o.value }] : []; };
    const own = /^(?:declare|typeset|local|integer|float)$/.test(name);
    const sums = node.type === 'arithcmd' ? node.text : name === 'let' ? words.map((w) => w.value).join(' ') : '';
    const list = sums ? [...sums.matchAll(/(?<![\w$])([A-Za-z_]\w*)\s*(?:(?:[-+*\/%&|^]|<<|>>)?=(?!=)|\+\+|--)|(?:\+\+|--)([A-Za-z_]\w*)/g)].map((m) => m[1] || m[2]) : node.type === 'for' ? named(node.names || [node.name])
      : own || /^(?:export|readonly)$/.test(name) ? words.flatMap((w) => { const m = /^([A-Za-z_]\w*)(?:\[[^\]]*\])?\+?=/.exec(w.value); return m ? [m[1]] : []; })
        : name === 'read' ? named([...words, ...opt('-a')]) : name === 'unset' && !info?.opts.some((o) => o.key === '-f') ? named(words)
          : name === 'printf' ? named(opt('-v')) : name === 'getopts' ? named(words.slice(1, 2)) : /^(?:mapfile|readarray)$/.test(name) ? named(words) : [];
    const set = [...(node.assigns || []).map((/** @type {any} */ a) => a.assign.name).filter((/** @type {string} */ n) => ctx.values().locked(node, n) === how), ...list.filter((n) => ctx.values().locked(node, n, own) === how)];
    return [...new Set(set)];
  }
  const LOCKED = 'readonly で変えられないので、エラーになる';
  const MAYBE = '（readonly になっていれば、エラーになって、変わらない）';
  // その代入がエラーになると、続きが動かないか。line は、その行だけ
  /** @param {any} ctx @param {any} node @returns {'' | 'line' | 'all'} */
  function halts(ctx, node) {
    if (!ctx.locks || node.type !== 'simple' || ctx.values().apartAt(node)) return '';
    // 関数の中で失敗すると、呼んだ所の、行の残りも動かない
    if (node.words.length ? !ctx.values().fails(node) : !lockedIn(ctx, node, null).length) return '';
    return /ここで終わる/.test(lockedRest(ctx, node)) ? 'all' : 'line';
  }
  // エラーになった代入のあとに動かないもの。zsh と sh のスクリプトは、そこで終わる（bash 5.2、dash、zsh で確かめた）
  /** @param {any} ctx @param {any} node @param {boolean} [named] コマンドの前に付けたものや、export などか。bash では、同じ行の残りも動く */
  function lockedRest(ctx, node, named = false) {
    if (ctx.values().apartAt(node)) return '';
    if (ctx.zsh || /^#!.*\b(?:da|z|k)?sh\b/.test(ctx.src) && !/^#!.*\bbash\b/.test(ctx.src)) return '。スクリプトは、ここで終わる';
    if (named) return '';
    return /^[^\n]*[^\s;)}]/.test(ctx.src.slice(node.end).replace(/^[\s;]*(?:#[^\n]*)?/, (/** @type {string} */ t) => (t.includes('\n') ? '\n' : ''))) ? '。同じ行の残りも、動かない' : '';
  }
  const ELEMENT = /\[(\d+)\]/;
  // declare や export の後ろに書いた、変数か、変数=値。読めない形なら ''
  /** @param {CommandInfo} info @param {ShellWord} w */
  function declared(info, w) {
    if (info.name === 'alias') {
      const m = /^([^\s=$`"'\\]+)=([\s\S]*)$/.exec(w.dynamic ? w.text.replace(/^([^=]*=)"([\s\S]*)"$/, '$1$2') : w.value);
      return m ? `別名 ${C(m[1])}。中身は${m[2] ? ` ${C(m[2])}` : '空'}` : w.dynamic || w.value.includes('=') ? '' : `別名 ${C(w.value)}（中身を表示する）`;
    }
    const map = info.opts.some((o) => o.key === '-A');
    const part = !root.ShellParse.isZsh() && /^(?:export|readonly)$/.test(info.name || '') && /^[A-Za-z_]\w*\[[^\]]+\](?=\+?=|$)/.exec(w.text);
    if (part) return `配列の要素 ${C(part[0])}（${C(info.name || '')} には書けないので、エラーになる）`;
    // declare a[0] は、要素のない配列 a を作る（bash 5.2 で確かめた）
    const bare = !root.ShellParse.isZsh() && /^(?:declare|typeset|local)$/.test(info.name || '') ? V.unset(w.text) : '';
    if (bare) return `${map ? '名前で引く配列' : '配列'} ${C(bare)}（要素は、まだ入らない）`;
    if (/^[A-Za-z_]\w*$/.test(w.text)) return `${map ? '名前で引く配列' : info.opts.some((o) => o.key === '-a') ? '配列' : '変数'} ${C(w.text)}`;
    const m = /^([A-Za-z_]\w*)(?:\[(?:[^[\]]|\[[^\]]*\])*\])?(\+?)=/.exec(w.text);
    const out = m ? null : /^([A-Za-z_]\w*)(\+?)=([\s\S]*)$/.exec(V.outerQuote(w.text));
    if (out && !info.opts.some((o) => /^-[aAin]$/.test(o.key || ''))) return `変数 ${C(out[1])} ${out[2] ? 'に' : 'を'} ${out[3] ? `${C(out[3])} ` : '空'}${out[2] ? 'を足す' : 'にする'}`.replace(' 空', '空');
    if (!m) return '';
    if (info.opts.some((o) => o.key === '-n') && !m[2]) return `変数 ${C(m[1])} を、${/^[A-Za-z_]\w*$/.test(w.text.slice(m[0].length)) ? `変数 ${C(w.text.slice(m[0].length))}` : `${C(w.text.slice(m[0].length))} という名前の変数`} の別名にする`.replace('という名前の変数 の', 'という名前の変数の');
    const value = w.text.slice(m[0].length);
    // declare -i n=1+2 には、計算した数が入る
    if (!map && V.summed(value) && (info.name === 'integer' || info.opts.some((o) => o.key === '-i'))) return `${ELEMENT.test(m[0]) ? `配列 ${C(m[1])} の ${C(/** @type {RegExpExecArray} */ (ELEMENT.exec(m[0]))[1])} 番` : `変数 ${C(m[1])}`} ${m[2] ? 'に' : 'を'}、${C(value)} を計算した数${m[2] ? 'を足す' : 'にする'}`;
    const text = assignOnly(/** @type {any} */ ({ ...w, assign: { name: m[1], append: Boolean(m[2]), valueStart: w.start + m[0].length } }));
    return map ? text.replace(/^配列/, '名前で引く配列') : text;
  }
  /** @param {ShellWord} a */
  function assignOnly(a) {
    const off = a.assign.valueStart - a.start;
    const at = /^[A-Za-z_]\w*\[((?:[^[\]]|\[[^\]]*\])*)\]/.exec(a.text);
    const array = !at && a.parts.some((p) => p.type === 'array');
    const inner = array ? a.text.slice(off).replace(/^\(\s*|\s*\)$/g, '') : a.text.slice(off);
    const val = array ? (inner ? named(/\s|^\[[^\]]*\]\+?=/.test(inner) ? a.text.slice(off) : inner) : '空') : valueText(a, off);
    const what = at ? `配列 ${C(a.assign.name)} の ${C(at[1])} 番` : `${array ? '配列' : '変数'} ${C(a.assign.name)}`;
    const list = `配列 ${C(a.assign.name)}`;
    // a[${#a[@]}]=x は、今ある要素の、次の番号に入れる
    const next = Boolean(at) && !a.assign.append && /** @type {RegExpExecArray} */ (at)[1] === `\${#${a.assign.name}[@]}`;
    const to = next ? `${list} の最後` : !at || /^\d+$/.test(at[1]) ? what : at[1] === '-1' ? `${list} の最後の要素` : what.replace(/ 番$/, ' の要素');
    return `${to} ${next || a.assign.append ? 'に' : 'を'} ${val} ${next || a.assign.append ? 'を足す' : 'にする'}`.replace(/([をに]) (?=[^\u0001空])/, '$1、').replace(/([^\u0002]) (?=にする$|を足す$)/, '$1');
  }

  // $(コマンド) だけの語
  /** @param {ShellWord} w */
  const outputOnly = (w) => { const p = w.parts.length === 1 && w.parts[0].type === 'double' ? w.parts[0].parts : w.parts; return p.length === 1 && p[0].type === 'command'; };
  const SELF = /^"?\$(?:0|\{0\}|\{?BASH_SOURCE(?:\[0\]\})?)"?$/;

  // 「パッケージを入れる」のような文で、何のことかを言う言葉の後ろに、書いた引数を入れる
  /** @param {string} sum @param {string} role @param {string} arg */
  function withArg(sum, role, arg) {
    if (sum.startsWith(role) && /^[をのにがからでへ]/.test(sum.slice(role.length))) return `${role} ${arg} ${sum.slice(role.length)}`;
    if (role === 'サービス') return /^(?:コンテナ|イメージ)/.test(sum) ? `サービス ${arg} の${sum}` : /^(?:使っている|止めた|止まっている)/.test(sum) ? `サービス ${arg} の、${sum}` : '';
    const noun = /^(?:名前|今の名前|変数)$|番号$/.test(role) ? /^(?:ワークフロー|(?:作る|使う)環境|接続先|(?!ワークフロー)[ァ-ヶー一-龠]+)(?=[をのにが])/.exec(sum) : /^(?:デバイス|機器)$/.test(role) ? /^(?:ディスク|ファイルシステム)(?=[をのに])/.exec(sum) : null;
    if (!noun) return '';
    const rest = sum.slice(noun[0].length);
    return rest === 'を切り替える' ? `${noun[0]}を ${arg} に切り替える` : `${noun[0]} ${arg} ${rest}`;
  }

  // 書きかけのコマンドで、引数がまだないために「の大きさを」「をと同じ」のように欠けた文。sum（コマンドの短い説明）を代わりに出す
  const BROKEN = /^\s*(?:[をにがのへ、]|から|と同じ|で、)|undefined|[をにがはへ]\s*(?:と同じ|に(?:する|変える))|から\s*を/;
  // 図の文に書き足すほどではない、表示の細かい違いなどのオプション
  const MINOR = /詳し|減らす|色|進み具合|版を表示|「はい」|1 画面ずつ|使い方|名前に(?:変え|直さ)|書かなくても同じ|案内|パスワード|見やす|読みやす|確認|質問|待つ印|長い(?:行|文字)を省略/;
  const { TRIAL } = root.CommandDict;
  // 「変えずに、一覧を表示する」のように、代わりにすることを書いた説明
  const INSTEAD = /^(?:変えずに|入れる代わりに、|直さずに|編集せずに|移らずに|時計を(?:変え|直さ)ずに|動かさずに、書き方|実行せずに、(?:書き方|一覧|実行するもの))/;
  // 試すだけのうち、することがそれだけで分かる説明
  const CHECK = /^作らずに、Dockerfile/;
  // bash -n +n のように、調べるだけにするのをやめたもの
  /** @param {CommandInfo} info */
  const woken = (info) => info.items.some((i) => i.type === 'plusoff') && root.ShellParse.SHELL.test(info.name || '') && !root.ShellParse.isDry(info);
  // 試すだけのときは、「…するとどうなるかを、実際にはせずに調べる」の文にする。もう、そう書いてあるときは空にする
  /** @param {CommandInfo} info @param {ShellSimple} node @param {string} text */
  function trialText(info, node, text) {
    const hit = !woken(info) && (root.CommandDict.trialOf(info) || info.opts.find((o) => o.opt && !TRIAL.test(o.opt.desc) && INSTEAD.test(o.opt.desc)));
    if (hit && CHECK.test(hit.opt.desc)) return hit.opt.desc;
    if (!hit) return '';
    let main = text;
    for (let before = ''; before !== main;) { before = main; main = main.replace(/（(?:[^（）]|（[^（）]*）)*）$/, ''); }
    if (/実際に|試す|(?<!確認|質問)(?:せず|変えず|直さず|動かさず)に|(?:表示する|調べる|確かめる)$/.test(main) || !/[うくぐすつぬぶむる]$/.test(main)) return '';
    const level = root.CommandEffect.of({ info, node, prev: null });
    if (level && level.level === 'change') return '';
    if (INSTEAD.test(hit.opt.desc) && !TRIAL.test(hit.opt.desc)) return `${optText(hit)}${info.operands.length ? `（対象は ${join(info.operands.map((o) => shown(o.word)))}）` : ''}`;
    // kubectl create … --dry-run=client -o yaml は、設定のファイルを作るときの決まった書き方
    const as = info.name === 'kubectl' && !/^(?:delete|apply)$/.test(info.sub ? info.sub.name : '') && info.opts.find((o) => o.key === '-o' && /^(?:yaml|json)$/.test(o.value || ''));
    if (as && !/。/.test(main)) return `実際にはせずに、${main}ための設定を ${(as.value || '').toUpperCase()} で表示する`;
    // 先に「実際にはせずに」と書く。文が 2 つ以上のときは、どこまでが試すことかが分かるように並べる
    return /。/.test(main) ? `実際にはせずに、次のことをするとどうなるかを調べる: ${main}` : `実際にはせずに、${main}とどうなるかを調べる`;
  }
  // 要約の文に、オプションで変わることを書き足す。辞書の also に並べたもの（say のないコマンドと、say が文を作らなかったときは、よく使うもの）だけ
  /** @param {CommandInfo} info @param {ShellSimple} node @param {any} env */
  function sentence(info, node, env) {
    // xargs の中のコマンドは、受け取った値も引数にして読んだほうで説明する
    if (info.given && env.passed) return givenText(sentence(info.given, info.given.node, { ...env, passed: false }));
    let text = mainText(info, node, env);
    // 「スクリプト見つけたもの」は「見つけたスクリプト」、「スクリプト受け取った値」は「受け取った名前のスクリプト」にする
    if (env.hole && text && info.spec) text = (env.hole === '見つけたもの' ? givenText(text).split('受け取った値').join('見つけたもの') : givenText(text)).replace(/((?:[A-Z][\w.]* の)?[ァ-ヶー]{3,}) ?見つけたもの/g, '見つけた$1');
    // エラーになるときは、オプションの動きを書き足さない
    if (info.spec && text && text === root.CommandDict.failOf(info)) return text;
    // < で渡したファイルの名前を書く
    const from = env.passed ? '' : fromName(node) || (/^<<-?$/.test((feedOf(node) || { op: '' }).op) ? '下に書いた文（ヒアドキュメント）' : '');
    if (from && !text.includes(from)) text = text.replace(/^(?:標準入力から)?受け取った/, `${from} から受け取った`).replace(/^標準入力(?= ?[とを] )/, `${from} `).replace(info.operands.length ? /^$/ : /^(?:プログラムなどの)?ファイル(?=の|から)/, `${from} `);
    const use = info.sub || info.spec;
    // 説明がまだない操作でも、試すだけのことは書く
    const aws = root.AwsCheck.stance(info).kind;
    if (aws === 'dry') return `実際にはせずに、次のことをする権限があるかだけを確かめる: ${text}`;
    const trial = aws === 'dryrun' && (info.unknownSub || !/実際に/.test(text)) && (info.unknownSub || !trialText(info, node, text));
    if (trial) return `実際にはせずに、次のことをするとどうなるかを調べる: ${text}`;
    if (!use || info.unknownSub || !info.nameWord || use.style === 'find' || /の(?:使い方|版)を表示する$/.test(text) || /^(?:help|skeleton|refused)$/.test(aws)) return text;
    const dry = trialText(info, node, text);
    if (dry) return dry;
    // -o Port=22 のように、値によって、書き足す文が決まるもの（辞書の says）
    const says = (/** @type {any} */ o) => { for (let s = use; s; s = s.parent) if (s.says && s.says[o.key]) return s.says[o.key](info, o, C) || ''; return ''; };
    const listed = (/** @type {any} */ o) => {
      if (says(o)) return true;
      for (let s = use; s; s = s.parent) if (s.tail && s.tail.includes(o.opt)) return true;
      for (let s = use; s; s = s.parent) if ((s === use || s.optList.includes(o.opt) || !s.optMap.has(o.key)) && ` ${s.also || ''} `.includes(` ${o.key} `)) return true;
      return false;
    };
    const idle = (/** @type {any} */ o) => isIdle(info, node, o);
    // よく使うものを書き足してよいか
    const auto = !info.said && use.also === undefined;
    const main = modeOpts(info);
    const seen = new Set();
    // 結果を書き込むファイル。書き込むことは、よく使うものでなくても書き足す
    const wrote = info.opts.filter((o) => o.opt && o.opt.arg && o.value && !/^(?:-|\/dev\/(?:null|stdout|stderr|tty))$/.test(o.value) && !main.includes(o) && !idle(o) && /\{v\} に(?:も)?書(?:き込む|き足す|き出す|く)/.test(o.opt.desc) && !['に', 'を作る', 'と、'].some((t) => text.includes(`${valueInfo(o).text} ${t}`))).filter((o, k, l) => l.findIndex((p) => p.key === o.key && p.value === o.value) === k);
    const fits = info.opts.filter((o) => o.opt && !main.includes(o) && !seen.has(`${o.key} ${o.value || ''}`) && seen.add(`${o.key} ${o.value || ''}`) && !idle(o) && (listed(o) || auto && !MINOR.test(o.opt.desc) && use.optList.includes(o.opt)));
    const known = fits.filter((o) => listed(o) || o.opt.common);
    // よく使うものがひとつもないときは、ほかのオプションを 2 つまで書く
    const more = (known.length || main.length ? known : fits.slice(0, 2))
      .filter((o) => !wrote.includes(o) && (!o.opt.arg || o.opt.arg.optional || o.value !== null && !text.includes(valueInfo(o).text)));
    // 長くなりすぎないように、6 種類以上なら 4 種類まで書いて、残りは数を書く
    const sorts = [...new Set(more.map((o) => o.opt))];
    const left = sorts.length > 5 ? sorts.length - 4 : 0;
    if (left) more.splice(0, more.length, ...more.filter((o) => sorts.indexOf(o.opt) < 4));
    more.push(...wrote);
    // -f a.yml -f b.yml のように、2 回以上書いたものは、値をまとめて 1 つの文にする
    const once = more.filter((o, k) => says(o) || more.findIndex((p) => p.opt === o.opt) === k);
    const ways = /** @type {any} */ (use);
    const picks = (/** @type {string} */ side, /** @type {any} */ o) => ` ${ways[side] || ''} `.includes(` ${o.key} `);
    const plain = (/** @type {string} */ t) => t.replace(/（[^（）]*）$/, '');
    // 2 回書いて、使われないほうがあるものは、要約に値を書いてあっても、そのことを書き足す
    for (const side of ['first', 'last']) {
      for (const key of (ways[side] || '').split(' ').filter(Boolean)) {
        const all = info.opts.filter((o) => o.opt && o.key === key && o.value !== null);
        const used = all[side === 'first' ? 0 : all.length - 1];
        if (all.length > 1 && !main.includes(used) && !idle(used) && !once.some((o) => o.key === key)) once.push(used);
      }
    }
    const notes = once.map((o) => {
      if (says(o)) return says(o);
      const side = picks('first', o) ? 'first' : picks('last', o) ? 'last' : '';
      const all = info.opts.filter((p) => p.opt === o.opt && p.value !== null && (side || more.includes(p)));
      if (all.length < 2) return optText(o);
      if (!side) return o.opt.desc.includes('{v}') ? optText(o).replace(valueInfo(o).text, () => join(all.map((p) => valueInfo(p).text))) : optText(o);
      // 2 回書いても、使われるのは 1 つだけのもの。要約にもう値を書いてあれば、使われないほうだけを書く
      const [used, rest] = side === 'first' ? [all[0], all.slice(1)] : [all[all.length - 1], all.slice(0, -1)];
      const now = valueInfo(used).text;
      const lost = [...new Set(rest.map((p) => valueInfo(p).text))].filter((v) => v !== now);
      return [text.includes(now) || used.value === '-' && /標準出力/.test(text) ? '' : plain(optText(used)), lost.length ? `${side === 'first' ? 'あとに' : '先に'}書いた ${join(lost)} は使われない` : ''].filter(Boolean).join('。');
    }).map((t) => plain(t).replace(/^（[^（）]*）/, '')).filter((t) => t && !/^\u0001[^\u0002]*\u0002$/.test(t));
    // 接続先の ssh://user@host:22 のように、引数に書いてあること（辞書の adds）
    if (ways.adds) notes.unshift(...ways.adds(info, C));
    if (!notes.length) return text;
    if (left) notes.push(`ほかに ${left} つのオプションも付ける`);
    // 「…につなぐ（ポート 22 につなぐ）」のように、同じ言葉を繰り返さない
    if (/につな(?:ぐ|いで)/.test(text)) notes.forEach((t, k) => { notes[k] = t.replace(/^(ポート \u0001[^\u0002]*\u0002) につなぐ(?=$|。)/, '$1').replace(/としてつなぐ$/, 'として'); });
    return /）$/.test(text) ? `${text.slice(0, -1)}。${notes.join('。')}）` : `${text}（${notes.join('。')}）`;
  }
  // 確認を省くだけのオプション
  const ASSENT = /「はい」|^(?:確認|質問を)せずに進める/;
  // apt list -y の -y や、gpg -d -r の -r のように、このコマンドでは付けても変わらないものか
  /** @param {CommandInfo} info @param {ShellSimple} node @param {any} o @returns {boolean} */
  function isIdle(info, node, o) {
    if (root.CommandDict.idleOpt(info, o)) return true;
    return ASSENT.test(o.opt.desc) && root.CommandEffect.of({ info, node, prev: null }).level === 'read';
  }
  // 「表示する。または、変える」のような文は、このコマンドがする側だけにする
  /** @param {CommandInfo} info @param {ShellSimple} node @param {string} [sum] */
  function sideText(info, node, sum = info.spec.sum) {
    if (info.spec.name === 'bash') return info.operands.length || info.opts.some((o) => /^-[cs]$/.test(o.key)) || node.redirs.some((r) => /^</.test(r.op) && !r.fd && !r.fdVar) || node.pipeline && node.pipeIndex ? '新しいシェルで、スクリプトやコマンドを実行する' : '新しいシェルを動かす';
    const level = sum.includes('。または、') ? root.CommandEffect.of({ info, node, prev: null }) : null;
    return level ? root.CommandEffect.side(sum, level.level) : sum;
  }
  // 引数の 1 つ 1 つを説明する関数（辞書の each）
  /** @param {CommandInfo} info */
  const eachOf = (info) => (info.sub && info.sub.each) || (info.spec && info.spec.each);
  // 付けると、コマンドのすること自体が変わるオプション（辞書の modes）
  /** @param {CommandInfo} info */
  function modeOpts(info) {
    const use = info.sub || info.spec;
    const list = use && use.modes ? use.modes.split(' ') : [];
    return info.opts.filter((o) => o.opt && list.includes(o.key));
  }
  /** @param {CommandInfo} info @param {ShellSimple} node @param {any} env */
  function mainText(info, node, env) {
    if (!info.nameWord) {
      const locked = env.locked || [];
      const stop = node.assigns.findIndex((a) => locked.includes(a.assign.name));
      // エラーになった所から後ろの代入は、動かない
      const names = (stop < 0 ? node.assigns : node.assigns.slice(0, stop + 1)).map((a, k) => (k === stop ? `変数 ${C(a.assign.name)} に値を入れようとするが、${LOCKED}（値は変わらない）${env.stops}` : `${assignText(a)}${(env.maybe || []).includes(a.assign.name) ? MAYBE : ''}`));
      const bad = node.redirs.find((r) => r.broken);
      if (bad) return `${names.length ? `${names.join('。')}。ただし、` : ''}${brokenWhy(bad)}、エラーになる`;
      if (names.length) return V.few(names, '。', '代入', '。');
      const out = node.redirs.find((r) => /^>/.test(r.op) && r.target && r.op !== '>&');
      const from = node.redirs.length === 1 && node.redirs[0].op === '<' && node.redirs[0].target;
      if (from && env.output) return `${C(from.text)} の中身を読む`;
      return out && out.op !== '>>' ? `${out.target.glob ? meant(out.target) : `${C(out.target.text)} `}の中身を空にする（なければ、空のファイルを作る）` : node.redirs.some((r) => r.target && /^\/dev\/(?:tcp|udp)\//.test(r.target.value)) ? 'ネットワークの先につながるかを試すだけで、何も送らない' : out && out.op === '>>' ? `${out.target.glob ? meant(out.target) : `${C(out.target.text)} `}がなければ、空のファイルを作る（あれば、何も変えない）` : 'ファイルを開くだけで、何も実行しない';
    }
    const evaled = /** @type {any} */ (info).evaled;
    if (evaled !== undefined && !evaled.trim()) return `${info.operands.map((o) => C(o.word.text)).join(' ')} の値は空なので、何も動かない`;
    if (evaled !== undefined) return `${info.operands.map((o) => C(o.word.text)).join(' ')} を値に置き換えた${evaled.length > 60 || evaled.includes('\n') ? 'もの' : ` ${C(evaled)} `}を、もう一度シェルに読ませて、コマンドとして実行する${info.never ? `（ここまでの条件に合う ${C(info.never)} の値はないので、動かない）` : ''}`;
    if (info.alias && info.alias.many) return `${C(info.alias.name)} は、上の行の alias によって、次のどれかになる`;
    if (info.alias && info.alias.line) return `エイリアス ${join(info.alias.line.map(C))} を置き換えて、${C(info.alias.source.trim())} を実行する`;
    if (info.alias && info.alias.suffix) return `${C(`.${info.alias.suffix}`)} で終わる名前なので、エイリアスによって ${C(info.alias.source.trim())} に置き換えて実行する`;
    if (info.alias && info.alias.hash) return `覚えさせた ${C(info.alias.name)} として、${C(info.alias.source.trim())} を実行する`;
    if (info.alias) return `エイリアス ${C(info.alias.name)} を ${C(info.alias.source.trim())} に置き換えて実行する`;
    if (!info.spec) {
      const n = info.nameWord;
      // 名前のあとに書いたもの
      const given = info.items.filter((x) => x.type !== 'name' && x.word && !node.assigns.includes(x.word)).map((x) => C(x.word.text));
      const pass = given.length ? `（引数は ${join(given)}）` : '';
      if (info.func) return info.nested.length ? `関数 ${C(n.text)} に、次のコマンドを渡して動かす${given.length ? `（ほかの引数は ${join(given)}）` : ''}` : `関数 ${C(n.text)} を動かす${given.length ? `（${join(given.map((x, k) => `${C(`$${k + 1}`)} に ${x}`))} を渡す）` : ''}`;
      if (info.prefix) return `${C(n.text)} の値を前に付けて（空なら、そのまま）、次のコマンドを実行する`;
      if (/^"\$@"$|^\$@$/.test(n.text)) return `受け取った引数（${C(n.text)}）を、そのままコマンドとして実行する${pass}`;
      if (outputOnly(n)) return `次のコマンドの出力を、コマンドとして実行する${pass}`;
      if (SELF.test(n.text)) return `このスクリプト自身を、もう一度はじめから動かす${pass}`;
      if (n.dynamic && !/[^{$(\s]\//.test(n.text)) return `${C(n.text)} に入っているコマンドを実行する${pass}${info.never ? `（ここまでの条件に合う ${C(info.never)} の値はないので、動かない）` : ''}`;
      const past = V.explainHistory(n.text);
      if (past) return `${past.text}を${past.print ? '、実行せずに表示する' : past.whole ? '、もう一度実行する' : 'コマンドとして実行する'}${past.rest ? `（後ろに ${C(past.rest)} を付ける）` : ''}${pass}`;
      if (n.text.includes('/')) return `${C(n.text)} を実行する${pass}`;
      return `${C(n.text)} を実行する（${given.length ? `引数は ${join(given)}。` : ''}${UNSAID}`;
    }
    if (root.AwsCheck.refusal(info)) return root.AwsCheck.refusal(info);
    const { kind } = root.AwsCheck.stance(info);
    if (kind === 'skeleton') return 'AWS には何もせず、引数のひな形を表示する';
    if (kind === 'help') return `${C(info.nameWord.text)} の使い方を表示する`;
    const op = root.CommandEffect.awsOp(info);
    if (op) return `${C(info.nameWord.text)} の ${C(op === info.unknownSub.text ? op : `${info.unknownSub.text} ${op}`)} を実行する（この操作の説明はまだありません）`;
    if (info.unknownSub && info.unknownSub.text === 'help') return `${C(info.nameWord.text)} の使い方を表示する`;
    if (info.unknownSub) return `${C(info.nameWord.text)} の ${C(info.unknownSub.text)} を実行する（このサブコマンドの説明はまだありません）`;
    if (info.name === '[' || info.name === 'test') { const t = testText(testWords(info), false); return t ? `${t}かを調べる`.replace('であるかを', 'かを') : info.spec.sum; }
    if (info.spec.style === 'find') return root.CommandDict.failOf(info) || findSentence(info);
    if (info.astray && !info.astray.sure && !info.astray.skipped) {
      const { astray } = info;
      info.astray = undefined;
      const then = mainText(info, node, env);
      info.astray = astray;
      return `${C(astray.name)} がないオプションなら、エラーになる。新しい版で足されたオプションなら、${then}`;
    }
    if (info.astray && !info.astray.sure) return `${C(info.astray.name)} がないオプションなら、すぐ後ろの ${C(info.astray.skipped)} が値として読み飛ばされるので、エラーになる。新しい版で足されたオプションなら、${C(info.astray.skipped)} を動かす`;
    const x = sayHelper(info, node, env);
    const tells = root.CommandDict.onlyTells(info);
    if (x.has('--help') || tells === 'help' && info.items.some((i) => i.type === 'unknown' && i.help)) return `${C(info.nameWord.text)} の使い方を表示する`;
    if (tells === 'version') return `${C(info.nameWord.text)} の版を表示する`;
    const use = info.sub || info.spec;
    const modes = woken(info) ? modeOpts(info).filter((o) => o.key !== '-n') : modeOpts(info);
    const alone = modes.length === 1 && use.modeSay && use.modeSay[modes[0].key];
    const text = alone && pickGiven(alone, x.args, modes[0].missing ? blank(modes[0]) : modes[0].value === null ? '' : valueInfo(modes[0]).text);
    if (text) return text;
    if (modes.length) return `${x.args.length ? `${join(x.args)} について、` : ''}${modes.map((o) => optText(o).replace(/（[^（）]*）$/, '')).join('。')}`;
    const fail = root.CommandDict.failOf(info);
    if (fail) return fail;
    const strange = root.CommandDict.strangeOp(info);
    const upto = [info.nameWord.text, ...info.items.filter((i) => i.type === 'sub').map((i) => i.word.text)].join(' ');
    if (strange && /^(?:help|version)$/.test(strange.text)) return `${C(upto)} の${strange.text === 'help' ? '使い方' : '版'}を表示する`;
    // operator raft foo のように、前の語までが分かっているときは、そこまでをコマンドの名前に入れる
    const at = info.operands.findIndex((o) => o.role && /^(?:操作|命令)$/.test(o.role.name));
    const before = strange && at >= 0 ? info.operands.slice(at, info.operands.findIndex((o) => o.word === strange)).map((o) => o.word.text).filter((t) => !/^-./.test(t)) : [];
    if (strange) return `${C([upto, ...before].join(' '))} の ${C(strange.text)} を実行する（この操作の説明はまだありません）`;
    // サブコマンドに say がなければ、親の say を使う（systemctl など）
    for (let s = use; s; s = s.parent) {
      if (!s.say) continue;
      const t = s.say(x);
      if (t && !BROKEN.test(t.replace(/\u0001[^\u0002]*\u0002/g, 'A'))) { info.said = true; return t; }
      break;
    }
    const args = x.args;
    const act = actText(use, x);
    if (act) return act;
    const lack = root.CommandDict.lackOp(info);
    if (lack.length) return `${C([upto, ...info.operands.map((o) => o.word.text)].join(' '))} の操作（${lack.slice(0, 3).map(C).join('、')}${lack.length > 3 ? 'など' : ''}）を、まだ書いていない`;
    if (info.nested.length) return `${use.sum}`;
    // 「表示する。または、変える」のような文は、このコマンドがする側だけにする
    const sum = sideText(info, node, use.sum);
    if (!args.length) return sum;
    // 書いた引数の数に合わせた文（辞書の given）。{1} は 1 つ目、{*} は全部
    const made = use.given || [];
    const last = made[made.length - 1];
    const own = pickGiven(made, args);
    if (own) return sideText(info, node, own);
    // 動かすものと、それに渡す引数
    if (last && made.length < args.length && Array.isArray(use.roles) && use.roles[made.length] && use.roles[made.length].name === '渡す引数') return `${fillGiven(last, args)}（引数は ${join(args.slice(made.length))}）`;
    const t = Array.isArray(use.roles) && use.roles.length && (use.roles.length === 1 || args.length === 1 && use.roles.slice(1).every((r) => r.optional)) ? withArg(sum, use.roles[0].name, join(args)) : '';
    if (t) return t;
    return /^[^（）]*（[^（）]*）$/.test(sum) ? `${sum.slice(0, -1)}。対象は ${join(args)}）` : `${sum}（対象は ${join(args)}）`;
  }

  // 操作の名前と、その操作の引数の呼び名（辞書の acts の {2:名前} に書いたもの）
  /** @param {CommandInfo} info @param {ShellWord} word */
  function actRole(info, word) {
    const spec = info.sub || info.spec;
    if (!spec || !spec.acts || /^-./.test(word.value)) return '';
    const own = info.operands.filter((o) => !/^-./.test(o.word.value));
    const values = own.map((o) => o.word.value);
    const act = root.CommandDict.actOf(spec, values) || root.CommandDict.actOf(spec, values, true);
    const at = own.findIndex((o) => o.word === word);
    if (!act || at < 0) return '';
    if (at < act.words.length) return '操作の名前';
    for (const m of act.say.matchAll(/\{(\d*)([*~]?):([^}]*)\}/g)) { const k = m[1] ? Number(m[1]) - 1 : act.words.length; if (k === at || ((m[2] || !m[1]) && k < at)) return m[3]; }
    return '';
  }
  // 決まった言葉の意味（辞書の words）。言葉の次に書いたものは、その言葉が決める呼び名にする
  // 前の言葉が決めた、この引数の呼び名（Tab キーの補完で使う）
  /** @param {CommandInfo} info @param {ShellWord} word @returns {string} */
  function nextName(info, word) {
    const words = info.spec && (info.sub || info.spec).words;
    return words ? wordText(info, word, '', true) : '';
  }
  /** @param {string} src @returns {string} 印のない要約 */
  const plainOne = (src) => (explain(src).steps[0] || { text: '' }).text.replace(/[\u0001\u0002]/g, '');
  // 操作の名前の意味（Tab キーの補完で使う）。base は「git notes」のような、そこまでのコマンド
  /** @param {string} base @param {any} spec @param {string} op @returns {string} */
  function opText(base, spec, op) {
    if (op.includes(' ')) return plainOne(`${base} ${op}`);
    const act = [...(spec.ops || []).filter((/** @type {string} */ o) => o.startsWith(`${op} `)).map((/** @type {string} */ o) => ({ words: o.split(' ') })), ...(spec.acts || []).filter((/** @type {any} */ a) => a.words[0] === op)];
    const one = act.filter((/** @type {any} */ a) => a.words.length === 1).sort((/** @type {any} */ a, /** @type {any} */ b) => b.need - a.need)[0];
    if (act.length && !one) return `${[...new Set(act.map((/** @type {any} */ a) => a.words[1]))].slice(0, 4).join('、')} などを、後ろに書く`;
    // 引数の数で文が変わるので、呼び名がすべて決まる数を選ぶ
    let best = '';
    for (const n of one ? [Math.max(0, one.need - 1)] : [1, 2, 3, 0]) {
      let text = '';
      const look = (/** @type {any} */ r) => { if (!text && r.src === op && !OP_ROLE.test(r.text)) text = r.text; r.kids.forEach(look); };
      explain([base, op, ...'abcd'.slice(0, n)].join(' ')).rows.forEach((/** @type {any} */ r) => r.kids.forEach(look));
      if (text && !/〈(?:引数|\d つ目)〉|を[へでに]|元〉との/.test(text)) { best = text; break; }
      best = best || text;
    }
    return best.replace(/[\u0001\u0002]/g, '');
  }
  /** @param {CommandInfo} info @param {ShellWord} word @param {string} role @param {boolean} [only] 前の言葉が決めた呼び名だけを返す @returns {string} */
  function wordText(info, word, role, only) {
    const words = (info.sub || info.spec).words;
    if (!words || words.role && !words.role.test(role)) return '';
    const find = (/** @type {string} */ v) => words.map.get(v) || info.name === 'mysqladmin' && words.map.get(root.CommandDict.opName(info.spec, v)) || (words.tests.find((/** @type {any} */ t) => t.re.test(v)) || {}).note;
    // 前の言葉が決めた、このあとの呼び名
    /** @type {string[]} */
    let next = [];
    for (const { word: w } of info.operands) {
      const v = w.value;
      const note = w.dynamic ? null : find(v);
      const name = !/^-./.test(v) && next.length ? next[0].endsWith('*') ? next[0].slice(0, -1) : next.shift() : '';
      if (w === word) {
        if (only) return name;
        if (name) return /^(?:any|last|all)$/.test(v) && note && note.desc ? `${name}（${note.desc}）` : name;
        if (note) return note.desc;
        // pod/web や deploy,svc
        const slash = /^([a-z][\w.]*)\/(.+)$/.exec(v);
        if (slash && words.map.has(slash[1])) return `${words.map.get(slash[1]).desc.replace(/（.*$/, '')} の ${C(slash[2])}`;
        const list = v.split(',').map((x) => words.map.get(x));
        return list.length > 1 && list.every(Boolean) ? list.map((x) => x.desc).join('と、') : words.map.has('*') && actRole(info, word) !== '操作の名前' && (VAGUE_ROLE.test(role) || /^(?:元|先|印|条件|数|文)$/.test(role)) ? words.map.get('*').desc : '';
      }
      if (note && !name) next = [...note.next];
    }
    return '';
  }
  // 「引数」「名前」「操作」のような、それだけでは何のことか分からない呼び名
  const VAGUE_ROLE = /^(?:引数|その他|対象|値|名前|番号|設定|項目|相手|形|対象や値|名前と設定|名前や設定|名前や値|設定と値|番号など|コミットなど|操作か対象)$/;
  const OP_ROLE = /^(?:操作|命令|操作の名前)$/;
  // 文の終わりにある、名前の前に置いた言葉。「止まっている仮想マシン 」なら「仮想マシン」
  /** @param {string} before @returns {string} */
  function nounBefore(before) {
    const m = /((?:（[^（）]*）|[^（）、。\u0002をにへでがは]|(?<=[^、。])(?:に|で|が|は)(?=[ぁ-ん]*[れし]))*?) ?$/.exec(before.replace(/^[\s\S]*(?:から|まで|(?:いる|いた|した|する|れた|った|きる)(?= ?[^（ぁ-ん]))/, ''));
    let noun = m ? m[1].trim().replace(/^の ?/, '') : '';
    // 「ディスクを置く場所」のように、「…を」が前に付く言葉
    const by = /^[一-龠]+[うくすつぬぶむる][一-龠ァ-ヶー]/.test(noun) && /([一-龠ァ-ヶー]+を)$/.exec(before.trimEnd().slice(0, -noun.length));
    if (by) noun = by[1] + noun;
    return /(?:[一-龠ァ-ヶーA-Za-z\d]|）|集まり)$/.test(noun) && !/^（/.test(noun) ? noun : '';
  }
  // 辞書に呼び名のない引数を、前の言葉と、書いてある値の形から呼ぶ。決められなければ空
  /** @param {CommandInfo["operands"][number]} o @param {string} before @returns {string} */
  function guessName(o, before) {
    const v = o.word.value;
    if (/種類[はが] ?$/.test(before)) return '種類';
    if (o.word.dynamic) return '';
    if (/^\d+(?:\.\d+){3}$/.test(v)) return 'IP アドレス';
    if (/^\d+$/.test(v)) return '数';
    if (/^(?:[~.]{0,2}\/|[\w-]+\.(?:xml|json|ya?ml|conf|txt|sh|img)$)/.test(v)) return 'ファイル';
    return o.role && /^(?:名前|名前や設定|名前や値|名前と設定|設定と値|番号)$/.test(o.role.name) ? o.role.name : '';
  }
  // 引数の呼び名を、要約の文から決める。`virsh start web01` の start は「仮想マシンを起動する」、web01 は「仮想マシンの名前」になる
  /** @param {CommandInfo} info @param {ShellSimple} node @param {ShellWord} word @param {string} role @returns {string} */
  function roleFromSentence(info, node, word, role) {
    const spec = info.sub || info.spec;
    if (info.nested.length || word.dynamic && OP_ROLE.test(role)) return '';
    // 2 語の操作の、2 語目が辞書にないとき
    if (OP_ROLE.test(role) && root.CommandDict.strangeOp(info)) return '操作の名前（後ろの言葉と合わせて読む）';
    const own = info.operands.filter((o) => !/^-./.test(o.word.value));
    const at = own.findIndex((o) => o.word === word);
    const act = root.CommandDict.actOf(spec, own.map((o) => o.word.value));
    if (OP_ROLE.test(role) && act && at < act.words.length - 1) return `操作の名前（後ろの ${C(act.words.slice(at + 1).join(' '))} と合わせて読む）`;
    // mysqladmin ping status のように続けて書いた操作は、はじめの 1 つの文だけを使う
    const said = OP_ROLE.test(role) ? plainText(info, node).split('。次に、')[0] : plainText(info, node);
    if (!said || at < 0 || said.includes('（対象は ') || said.startsWith(sideText(info, node, spec.sum))) return '';
    const code = C(word.text);
    if (OP_ROLE.test(role)) {
      if (said.includes(code) || !act && own.findIndex((o) => o.role && OP_ROLE.test(o.role.name)) !== at) return '';
      const rest = own.filter((o, k) => k !== at && !(act && k < act.words.length));
      // 書いた名前を、〈名前〉のような呼び名にする
      let text = rest.length > 1 ? said.split(C(rest.map((o) => o.word.text).join(' '))).join('\u00030\u0004') : said;
      rest.forEach((o, k) => { text = text.split(C(o.word.text)).join(`\u0003${k}\u0004`); });
      /** @type {number[]} 呼び名のないもの */
      const plain = [];
      text = text.replace(/ ?（\u0003\d+\u0004）/g, '').replace(/( ?)\u0003(\d+)\u0004( ?)/g, (_, a, n, b, /** @type {number} */ pos, /** @type {string} */ all) => {
        const noun = nounBefore(all.slice(0, pos));
        const next = all.slice(pos + 2 + n.length + a.length + b.length);
        if (noun && !/(?:名前|番号)$/.test(noun) && !/^と ?\u0003/.test(next)) return b && /^[A-Za-z]/.test(next) ? ' ' : '';
        const o = rest[+n];
        const name = /(?:名前|番号)$/.test(noun) ? noun.replace(/^.*の/, '') : nextName(info, o.word) || actRole(info, o.word) || (o.role && !VAGUE_ROLE.test(o.role.name) && !OP_ROLE.test(o.role.name) ? o.role.name : '') || guessName(o, all.slice(0, pos));
        if (!name && !plain.includes(+n)) plain.push(+n);
        return `〈${name.replace(/（.*）$/, '') || `\u0003${n}`}〉`;
      });
      text = text.replace(/(〈[^〈〉]*〉)(?:、\1)+/g, '$1').replace(/([ァ-ヶー一-龠]+)(?:、〈\1〉)+/g, '$1');
      plain.sort((a, b) => a - b);
      return text.replace(/\u0003(\d+)/g, (_, n) => (plain.length > 1 ? `${plain.indexOf(+n) + 1} つ目` : '引数')).replace(/(?:名前|番号)(?=〈(?:名前|番号)〉)/g, '');
    }
    const pos = said.indexOf(code);
    if (pos < 0 || said.indexOf(code, pos + 1) >= 0) return '';
    const noun = nounBefore(said.slice(0, pos));
    if (noun) return /^(?:名前|番号)$/.test(role) && !/(?:名前|番号)$/.test(noun) ? `${noun}の${role}` : noun;
    const after = said.slice(pos + code.length);
    const to = /([一-龠ァ-ヶーA-Za-z]+)を ?$/.exec(said.slice(0, pos));
    if (to && /^ ?に(?:する|変える|切り替える)/.test(after)) return /^(?:名前|番号)$/.test(to[1]) ? `新しい${to[1]}` : to[1];
    if (!/^(?:名前|番号)$/.test(role)) return '';
    // 「x という名前で保存する」「x について表示する」「x を外す」
    const verb = /^ ?という名前で([一-龠][ぁ-ん一-龠]*[うくすつぶむる])/.exec(after) || /^ ?を、?([一-龠]{1,2}[ぁ-ん]{0,3}[うくすつぶむる])(?:。|（|$)/.exec(after);
    return verb ? `${verb[1]}${role}` : /^ ?について/.test(after) ? `調べる${role}` : '';
  }
  // 引数の呼び名か意味。辞書の役割の名前 role だけでは分かりにくいものは、前の言葉や要約の文から決める
  /** @param {CommandInfo} info @param {ShellSimple} node @param {ShellWord} word @param {string} role @param {boolean} [plain] 要約の文は使わない @returns {string} */
  function argName(info, node, word, role, plain) {
    const own = info.operands;
    const text = eachOf(info) && !word.dynamic && eachOf(info)(word.value, C, own.findIndex((/** @type {any} */ o) => o.word === word), own.map((/** @type {any} */ o) => o.word.value)) || wordText(info, word, role) || actRole(info, word) || role;
    return !plain && (VAGUE_ROLE.test(text) || OP_ROLE.test(text)) && roleFromSentence(info, node, word, text) || text;
  }
  // 「組み立てる」の欄の、書いてある引数の見出し。役割の名前が「引数」のようにあいまいなときだけ、短い呼び名を返す
  /** @param {CommandInfo} info @param {ShellSimple} node @param {ShellWord} word @param {string} role @returns {string} */
  function fieldName(info, node, word, role) {
    if (!VAGUE_ROLE.test(role)) return '';
    const text = argName(info, node, word, role).replace(/（[^（）]*）$/, '');
    // 「使えるようにする」のような、呼び名ではなく意味の文になるものは使わない
    return text !== role && text.length <= 20 && !/[\u0001\u0002。、]|[うくすつぬぶむる]$/.test(text) ? text : '';
  }
  /** @param {string} text @param {string[]} args @param {string} [value] オプションの値 */
  const fillGiven = (text, args, value = '') => text.replace(/\{(\d|\*|\+|v)\}/g, (_, k) => (k === '*' ? join(args) : k === '+' ? join(args.slice(1)) : k === 'v' ? value : args[+k - 1]));
  // 引数の数に合わせた文を選んで、引数を入れる。合うものがないときは空
  /** @param {(string | null)[]} made @param {string[]} args @param {string} [value] */
  function pickGiven(made, args, value) {
    const last = made[made.length - 1];
    const tpl = !args.length ? null : args.length <= made.length ? made[args.length - 1] : last && /\{[*+]\}/.test(last) ? last : null;
    return tpl ? fillGiven(tpl, args, value) : '';
  }
  // 操作の名前で決まる文（辞書の acts）
  /** @param {any} spec @param {any} x */
  function actText(spec, x) {
    const own = x.args.map((/** @type {string} */ text, /** @type {number} */ k) => ({ text, value: x.rawArg(k) || '' })).filter((/** @type {any} */ a) => !/^-./.test(a.value));
    const values = root.CommandDict.fullArgs(spec, own.map((/** @type {any} */ a) => a.value));
    // 引数が足りないときは、いちばん少なくて済む行を使い、足りない所を〈大きさ〉のように出す
    const act = root.CommandDict.actOf(spec, values) || root.CommandDict.actOf(spec, values, true);
    if (!act) return '';
    const from = (/** @type {number} */ k) => own.slice(k).map((/** @type {any} */ a) => a.text);
    return act.say.replace(/\{(\d*)([*~]?):([^}]*)\}/g, (/** @type {string} */ _, /** @type {string} */ k, /** @type {string} */ many, /** @type {string} */ name) => {
      const at = k ? Number(k) - 1 : act.words.length;
      if (!own[at]) return `〈${name}〉`;
      return many === '~' ? x.words(from(at)) : many || !k ? join(from(at)) : own[at].text;
    });
  }

  // find の条件を、-o と ( ) のまとまりに分ける。かっこが合わないときなどは null
  /** @param {any[]} items @returns {any[][] | null} -o で分けた並びの一覧。中身は、条件か、まとまり（{ any: 並びの一覧, not }） */
  function findGroups(items) {
    const top = { any: [[]], not: false };
    /** @type {any[]} */
    const open = [top];
    let not = false;
    for (const it of items) {
      const now = open[open.length - 1];
      const list = now.any[now.any.length - 1];
      const sym = it.type === 'findsym' ? it.word.value.replace('\\', '') : '';
      if (sym === '!' || it.key === '-not') { not = !not; continue; }
      if (sym === '(') { const group = { any: [[]], not }; not = false; list.push(group); open.push(group); continue; }
      if (sym === ')') { if (open.length < 2) return null; open.pop(); continue; }
      if (sym) return null;
      if (it.key === '-o' || it.key === '-or') { now.any.push([]); continue; }
      list.push({ it, not });
      not = false;
    }
    return open.length === 1 && !not ? top.any : null;
  }
  const FIND_ACT = /^-(?:exec|execdir|ok|okdir|delete|ls|print|print0|printf|fprint|fprint0|fprintf|fls|prune|quit)$/;
  /** @param {any[]} list @returns {boolean} */
  const findActs = (list) => list.some((x) => (x.any ? x.any.some(findActs) : FIND_ACT.test(x.it.key)));
  // -name a -o -name b のように、同じ条件の値だけが違うときは、1 つの文にまとめる
  /** @param {any[][]} any @returns {string} */
  function findAny(any) {
    if (any.length === 1) return findAll(any[0].map(findCond));
    const one = any.map((l) => (l.length === 1 && !l[0].any && !l[0].not ? l[0].it : null));
    if (one.every((x) => x && x.key === one[0].key && x.valueText) && /^-(?:i?name|i?path|user|group)$/.test(one[0].key)) {
      const texts = one.map((x) => findCond({ it: x, not: false }));
      const values = texts.map((t) => (t.match(/\u0001[^\u0002]*\u0002/) || [''])[0]);
      return texts[0].replace(values[0], () => (values.length > V.MANY ? `${values.slice(0, V.SOME).join(' か ')} など ${values.length} 個のどれか` : values.join(' か ')));
    }
    const list = any.map((l) => `「${findAll(l.map(findCond))}」`);
    if (list.length > V.MANY) return `${list.slice(0, V.SOME).join('か')}など ${list.length} 個のどれか`;
    return `${list.join('か')}の${any.length > 2 ? 'どれか' : 'どちらか'}`;
  }
  /** @param {any} x @returns {string} */
  function findCond(x) {
    const t = x.any ? findAny(x.any) : optText(x.it).replace(/（(?:大文字と小文字を区別する)）/, '');
    return x.not ? `「${t}」ではないもの` : t;
  }
  // 条件をつなげて、「…に合い、…のファイル」の形式にする
  /** @param {string[]} all */
  function findAll(all) {
    if (all.length > V.MANY) return `${findAll(all.slice(0, V.SOME))}（同じように、あと ${all.length - V.SOME} 個の条件が続く）`;
    // 「種類が普通のファイルのもの」は、いちばん後ろの名詞にする
    const kind = all.map((c) => (/^種類が ?(普通のファイル|ディレクトリ|シンボリックリンク)（/.exec(c) || [])[1]);
    const k = kind.findIndex(Boolean);
    // ディレクトリやリンクと並べないので、要約では「普通の」を付けない
    const noun = k < 0 ? 'もの' : kind[k].replace('普通の', '');
    // -type を書いたときは、-empty がどちらを指すかが決まる
    const isEmpty = (/** @type {string} */ c) => noun !== 'もの' && c === '空のファイルか、空のディレクトリ';
    const rest = all.filter((_, n) => n !== k);
    const conds = [...rest.filter((c) => !isEmpty(c)), ...(rest.some(isEmpty) ? [`空の${noun}`] : [])];
    const last = conds.length ? conds[conds.length - 1].replace(/もの$/, noun).replace(/もの(（[^（）]*）)$/, `${noun}$1`) : `すべての${noun}`;
    return `${conds.slice(0, -1).map((c) => (/合うもの$/.test(c) ? c.replace(/合うもの$/, '合い') : `${c}で`)).join('、')}${conds.length > 1 ? '、' : ''}${/(?:もの|ファイル|ディレクトリ|リンク)(?:（[^（）]*）)?$/.test(last) ? last : `${last}の${noun}`}`;
  }

  // 見つけたものにすることを、順につなげる
  const acting = (/** @type {string[]} */ list) => list.map((a, i) => (i < list.length - 1 ? a.replace(/（[^）]*）$/, '').replace(/する$/, 'して').replace(/書き込む$/, '書き込んで').replace(/消す$/, '消して') : a)).join('、');
  /** @param {CommandInfo} info */
  function findSentence(info) {
    const where = info.operands.length ? join(info.operands.map((o) => shown(o.word))) : '今いるディレクトリ';
    /** @type {string[]} */
    const conds = [];
    /** @type {string[]} */
    const acts = [];
    // 書いたことそれぞれの文
    const saidAct = new Map();
    let depth = '';
    const tests = [];
    for (const it of info.items) {
      if (it.type === 'findsym') { tests.push(it); continue; }
      if (it.type !== 'opt') continue;
      const k = it.key;
      if (k === '-a' || k === '-and' || /^-[HLPOD]$/.test(k) || k === '-regextype' || k === '-depth' || k === '-d' || k === '-xdev' || k === '-mount' || k === '-daystart' || k === '-noleaf' || k === '-follow' || k === '-mindepth') continue;
      if (k === '-maxdepth') { depth = `（${it.value === '0' ? 'その場所だけ' : it.value === '1' ? 'すぐ下だけ' : `${it.missing ? blank(it) : it.value} 段の深さまで`}）`; continue; }
      tests.push(it);
      const size = acts.length;
      if (/^-(?:exec|execdir|ok|okdir)$/.test(k)) { const end = info.items.find((x) => x.type === 'execend' && x.start > it.start); acts.push(`見つけたもの（${C('{}')} の所に入る）${end && end.batch ? 'をまとめて渡して' : 'ごとに 1 回'}、次のコマンドを実行する${/^-ok/.test(k) ? '（1 回ずつ確認する）' : ''}`); }
      else if (k === '-delete') acts.push('消す（元に戻せない）');
      else if (k === '-ls') acts.push('詳しい情報を表示する');
      else if (k === '-printf') acts.push(`${valueShown(it)} の形式で表示する`);
      else if (k === '-fprintf') acts.push(`${it.form ? `${C(it.form.text)} の形式で ` : ''}${valueShown(it)} に書き込む`);
      else if (k === '-print' || k === '-print0' || k === '-fprint' || k === '-fprint0' || k === '-fls') acts.push(k === '-fls' ? `詳しい情報を ${valueShown(it)} に書き込む` : k === '-fprint' || k === '-fprint0' ? `名前を ${valueShown(it)} に書き込む` : k === '-print0' ? '名前を、空白が入っていても区切りを間違えないように、ヌル文字（名前には使えない文字）で区切って表示する' : '名前を表示する');
      if (acts.length > size) saidAct.set(it, acts[size]);
    }
    // 中で動くコマンドは、下に順に並ぶ。2 つ以上あれば、何番目のものかを書く
    const runs = tests.filter((x) => /^-(?:exec|execdir|ok|okdir)$/.test(x.key || ''));
    runs.forEach((it, k) => {
      const end = info.items.find((x) => x.type === 'execend' && x.start > it.start);
      saidAct.set(it, `${end && end.batch ? 'まとめて渡して' : '1 つずつ渡して'}、${runs.length > 1 ? `次の ${k + 1} つ目の` : '次の'}コマンドを実行する${/^-ok/.test(it.key) ? '（1 回ずつ確認する）' : ''}`);
    });
    // 最後の -quit は、1 つ見つけたら終わるという決まった書き方
    const quit = tests.length > 1 && tests[tests.length - 1].key === '-quit' && !tests.some((x) => x.key === '-o' || x.key === '-or') && Boolean(tests.pop());
    let any = findGroups(tests);
    /** @type {any[][]} */
    const skips = [];
    // \( -name x -prune \) のかっこは、なくても同じ意味
    // \( A -o B \) -o C のかっこも、なくても同じ
    if (any) any = any.flatMap((l) => (l.length === 1 && l[0].any && !l[0].not && (any.length > 1 || findActs(l)) ? l[0].any : [l]));
    // -path ./x -prune -o … は、x の中を調べない、という決まった書き方
    while (any && any.length > 1 && any[0].length > 1 && !any[0][any[0].length - 1].any && any[0][any[0].length - 1].it.key === '-prune' && !findActs(any[0].slice(0, -1))) {
      skips.push(any[0].slice(0, -1));
      any = any.slice(1);
    }
    const without = !skips.length ? '' : `${(skips.length > 1 && skips.every((l) => l.length === 1 && !l[0].any && !l[0].not && l[0].it.key === skips[0][0].it.key && !/^-(?:path|wholename)$/.test(l[0].it.key)) ? [findAny(skips)] : skips.map((skip) => (skip.length === 1 && !skip[0].any && !skip[0].not && /^-(?:path|wholename)$/.test(skip[0].it.key) ? C(skip[0].it.valueText) : findAll(skip.map(findCond))))).join(skips.every((skip) => skip.length === 1 && !skip[0].any && !skip[0].not && /^-(?:path|wholename)$/.test(skip[0].it.key)) ? ' と ' : 'と、')} の中は調べずに、`;
    // A -o B -print は、B に合うものだけを表示する。A に合うものには何もしない
    let idle = '';
    if (any && any.length > 1 && !any.slice(0, -1).some(findActs)) {
      const end = any[any.length - 1];
      const n = end.findIndex((x) => !x.any && FIND_ACT.test(x.it.key));
      if (n > 0 && end.slice(n).every((x) => !x.any && !x.not && FIND_ACT.test(x.it.key) && !/^-(?:prune|quit)$/.test(x.it.key)) && !findActs(end.slice(0, n))) {
        // かっこの中に条件の並びが 1 つだけなら、かっこを外して読む
        const flat = (/** @type {any[]} */ l) => (l.length === 1 && l[0].any && l[0].any.length === 1 && !l[0].not ? l[0].any[0] : l);
        const before = any.slice(0, -1).map(flat);
        idle = `（${before.length > 1 ? findAny(before) : findAll(before[0].map(findCond))}には、何もしない）`;
        any = [[...flat(end.slice(0, n)), ...end.slice(n)]];
      }
    }
    const plain = any && !any.some((l) => l.some((x) => (x.any ? x.any.some(findActs) : /^-(?:prune|quit)$/.test(x.it.key)))) && (any.length === 1 || !any.some(findActs));
    if (plain && any) conds.push(...(any.length > 1 ? [findAny(any)] : any[0].filter((x) => x.any || !FIND_ACT.test(x.it.key)).map(findCond)));
    // 「すべてのファイルは」とは書かずに、「ファイルは」とする
    const those = (/** @type {any[]} */ list) => findAll(list.map(findCond)).replace(/^すべての/, '');
    // 条件 -delete 条件 や、条件 -print 条件 -delete のように、することの後ろにも条件があるもの。後ろの条件は、前のことをしたあとに調べる
    if (plain && any && any.length === 1 && !runs.length) {
      /** @type {{ conds: any[], acts: any[] }[]} */
      const parts = [{ conds: [], acts: [] }];
      for (const x of any[0]) {
        const doing = !x.any && !x.not && saidAct.has(x.it);
        if (!doing && parts[parts.length - 1].acts.length) parts.push({ conds: [], acts: [] });
        parts[parts.length - 1][doing ? 'acts' : 'conds'].push(x);
      }
      if (parts.length > 1) {
        const said = parts.filter((p) => p.acts.length).map((p, k) => `${k ? 'そのうち、' : ''}${p.conds.length ? `${those(p.conds)}は` : 'どれも'}、${acting(p.acts.map((x) => saidAct.get(x.it)))}`);
        return `${where} の中${depth}を調べる。${without}${said.join('。')}${quit ? '（1 つ見つけたら終わる）' : ''}`;
      }
    }
    // \( 条件 -print \) -o \( 条件 -delete \) のように、条件ごとにすることが違うもの
    if (!plain && any && any.length > 1) {
      const each = any.map((l, at) => {
        const own = l.length === 1 && l[0].any && l[0].any.length === 1 && !l[0].not ? l[0].any[0] : l;
        const n = own.findIndex((/** @type {any} */ x) => !x.any && saidAct.has(x.it));
        // ほかにすることを書いてあるので、することのない条件に合っても、名前は出ない
        if (acts.length && !findActs(own)) return own.length ? `${those(own)}には、何もしない` : '';
        if (n === 0 && at && at === any.length - 1 && own.every((/** @type {any} */ x) => !x.any && !x.not && saidAct.has(x.it))) return `ほかのものは、${acting(own.map((/** @type {any} */ x) => saidAct.get(x.it)))}`;
        return n > 0 && !findActs(own.slice(0, n)) && own.slice(n).every((/** @type {any} */ x) => !x.any && !x.not && saidAct.has(x.it)) ? `${those(own.slice(0, n))}は、${acting(own.slice(n).map((/** @type {any} */ x) => saidAct.get(x.it)))}` : '';
      });
      if (each.every(Boolean)) return `${where} の中${depth}を調べる。${without}${each.join('。')}`;
    }
    const done = [...new Set(acts)];
    const act = !done.length ? '名前を表示する' : acting(done);
    if (!plain) return `${where} の中${depth}から、${without}書いてある条件に合うものを探して、${act}`;
    return `${where} の中${depth}から、${without}${findAll(conds)}を探して、${act}${quit ? '（1 つ見つけたら終わる）' : ''}${idle}`;
  }

  // 使っている部品の説明
  /** @param {any} ctx @param {ShellSimple} node @param {any} env */
  function simpleRows(ctx, node, env) {
    const { swaps, plans, node: rest } = withValues(ctx, node);
    if (plans.length) {
      /** @type {Map<number, { word: any, said: Set<string>, rest: boolean }>} */
      const at = new Map();
      for (const p of plans) {
        for (const x of p.swaps) { const has = at.get(x.word.start) || { word: x.word, said: new Set(), rest: false }; at.set(x.word.start, has); has.said.add(x.list.length ? C(x.list.join(' ')) : '空'); }
        for (const x of p.rest) { const has = at.get(x.word.start); if (has) { for (const l of x.list) has.said.add(l.length ? C(l.join(' ')) : '空'); has.rest = has.rest || x.lost; } }
      }
      const seen = new Set();
      // 値で役割が変わるので、値の候補だけを書く
      const merge = (/** @type {any[]} */ rows) => rows.map((x) => {
        const hit = at.get(x.start);
        if (!hit || x.end !== hit.word.end || seen.has(hit)) return { ...x, kids: merge(x.kids || []) };
        seen.add(hit);
        const said = [...hit.said, ...(hit.rest ? ['ほかの値'] : [])];
        return { ...x, text: `値は ${said.length > 6 ? `${said.slice(0, 5).join('、')} など` : said.join(' か ')}`, note: '' };
      });
      ctx.trimmed.set(node, { node, info: infoOf(ctx, node), swaps: [], plans: [] });
      try { return merge(simpleRows(ctx, node, env)); } finally { ctx.trimmed.delete(node); }
    }
    if (swaps.length) {
      // 1 つの変数がいくつかの言葉になるときも、もとの 1 か所の行にまとめる
      const at = new Map(swaps.map((x) => [x.word.start, x]));
      const text = (/** @type {{ word: any, list: string[] }} */ x) => (x.list.length ? `値は ${C(x.list.join(' '))}` : '値が空なので、書いていないのと同じになる');
      const own = (/** @type {{ word: any, list: string[] }} */ x) => row(ctx, x.word.start, x.word.end, text(x), { kind: 'arg', kids: wordRows(ctx, x.word, { split: false }) });
      const seen = new Map();
      const merge = (/** @type {any[]} */ rows) => rows.flatMap((x) => {
        const hit = at.get(x.start);
        if (!hit || x.kind === 'cmd') return [{ ...x, kids: merge(x.kids || []) }];
        const first = seen.get(hit);
        // $o 5 のように、値が次の言葉にあるオプションは、その行の中に入れる
        if (x.end > hit.word.end) { if (first) return [x]; const r = own(hit); seen.set(hit, r); return [{ ...x, kids: [r, ...merge(x.kids || [])] }]; }
        // -la の 2 つ目からは、同じ行に続ける
        if (first) { if (hit.list.length === 1 && !first.text.includes(x.text)) first.text += `。${x.text}`; return []; }
        const r = { ...own(hit), text: hit.list.length === 1 ? `${text(hit)}。${x.text}` : text(hit) };
        seen.set(hit, r);
        return [r];
      });
      const rows = merge(simpleRows(ctx, rest, env));
      return [...rows, ...swaps.filter((x) => !seen.has(x) && !(x.list.length && rest.words[0].start === x.word.start)).map(own)].sort((x, y) => x.start - y.start);
    }
    const info = infoOf(ctx, node);
    const rows = [];
    const locked = lockedIn(ctx, node, info);
    for (const a of node.assigns) {
      const text = locked.includes(a.assign.name) ? `変数 ${C(a.assign.name)} は ${LOCKED}（値は変わらない）` : `${assignText(a)}${lockedIn(ctx, node, info, 'may').includes(a.assign.name) ? MAYBE : ''}${node.words.length ? '（このコマンドを動かす間だけ）' : ''}`.replace('）（', '。');
      rows.push(row(ctx, a.start, a.end, text, { kind: 'assign', kids: wordRows(ctx, a, { quoteNote: false, names: false }) }));
    }
    if (info.nameWord) {
      const kids = gather(ctx, itemRows(ctx, info, node, env));
      const n = info.nameWord;
      let text;
      let kind = 'cmd';
      if (info.alias) {
        // 続きの引数は、もとの入力の中の場所を示す
        const back = (/** @type {any} */ n1) => (/** @type {any} */ r) => {
          const m = n1.moved.find((/** @type {any} */ x) => r.start >= x.from && r.end <= x.from + x.length);
          return { ...r, ...(m ? { start: r.start - m.from + m.to, end: r.end - m.from + m.to, detached: Boolean(ctx.detached) } : {}), kids: r.kids.map(back(n1)) };
        };
        const inside = (/** @type {any} */ x) => (x.type === 'command' ? simpleRows(ctx, x.node, {}) : scriptRows({ ...ctx, detached: true, source: x.source }, x.ast).map(back(x)));
        const many = info.alias.many && info.nested.map((x) => row(ctx, n.start, n.end, aliasWhen(x), { kind, kids: inside(x) }));
        rows.push(row(ctx, n.start, n.end, many ? (info.alias.hash ? '覚えさせた場所によって、次のどれかになる' : '上の行の alias によって、次のどれかになる') : info.alias.hash ? `シェルに覚えさせた名前。${C(info.alias.text.trim())} が動く` : `${info.alias.here ? '上の行で付けた' : '登録した'}エイリアス。${C(info.alias.text.trim())} に置き換わる`, { kind, kids: many || inside(info.nested[0]) }), ...node.redirs.map((r) => redirRow(ctx, r, node.redirs)));
        return rows;
      }
      if (info.func) text = 'この入力の中で作った関数を動かす';
      else if (!info.spec) {
        text = SELF.test(n.text) ? 'このスクリプト自身' : outputOnly(n) ? '中のコマンドの出力を、コマンドとして実行する' : info.prefix ? '入っている値を、次のコマンドの前に付ける（空なら、何も付けない）' : n.dynamic ? `${C(n.text)} に入っているコマンド` : n.value.includes('/') ? 'ファイルをプログラムやスクリプトとして実行する' : 'このコマンドの説明はまだありません。書き間違いか、このツールが知らないコマンドです';
        if (!n.dynamic && !n.value.includes('/')) kind = 'unknown';
      } else text = sideText(info, node);
      const name = row(ctx, n.start, n.end, n.from ? about(n, tidy(text)) : text, { kind, kids: [...(n.dynamic ? wordRows(ctx, n, { split: false }) : []), ...kids] });
      rows.push(name);
      name.kids.push(...node.redirs.map((r) => redirRow(ctx, r, node.redirs)));
      // [ a > b ] や ls > f a のように、途中に書いた > も書いた順に並べる
      if (node.redirs.length) name.kids.sort((x, y) => x.start - y.start);
    } else pour(rows, node.redirs.map((r) => redirRow(ctx, r, node.redirs)));
    return rows;
  }

  /** @type {WeakMap<CommandInfo, string>} */
  const refused = new WeakMap();
  // 辞書の fail の文に書いてある、エラーのもとになった指定か
  /** @param {CommandInfo} info @param {any} it */
  function isRefused(info, it) {
    const set = it.type === 'opt' && info.spec && info.spec.name === 'set' && it.key === '-o';
    if (!info.spec) return false;
    if (!refused.has(info)) refused.set(info, root.CommandDict.failOf(info));
    const t = refused.get(info);
    if (it.type === 'opt' && info.spec.style !== 'dd' && !set) return Boolean(t) && it.value !== null && (t.startsWith(C(`${it.key} ${it.value}`)) || it.key === '-o' && t.startsWith(`${C(it.value)} は、`));
    return Boolean(t) && (set ? t.startsWith(`設定 ${C(it.value || '')}`) : it.type === 'opt' ? t.startsWith(C(`${it.key}=${it.value}`)) : t.includes(C(it.name)));
  }
  function unknownText(it) {
    if (it.reason === 'func') return `関数の中で ${C(`$${it.nth}`)} になる引数`;
    if (it.reason === 'command') return '知らないコマンドのオプションなので、説明できません';
    if (it.reason === 'sub') return '知らないサブコマンドのオプションなので、説明できません';
    if (it.help) return '使い方を表示する';
    if (it.name === '--version') return '版を表示する';
    if (it.man && it.man.known) return `${C(it.name)} はマニュアルにあるオプションですが、このツールにはまだ説明がありません`;
    if (it.man) return `${C(it.name)} は、このツールが確かめたマニュアルにありません。書き間違いか、別の版の機能です`;
    return `${C(it.name)} の説明はまだありません`;
  }

  // 広げた語のうちの、どれについての説明なのかを付ける
  /** @param {ShellWord} w @param {string} text */
  const about = (w, text) => `${w.run ? runText(w.run) : `${shown(w)} `}は「${text}」`;
  // {a,b} を広げて読んだ行を、もとの 1 つの語の行にまとめる。a と b の役割が違えば、「a は「パターン」、b は「調べるファイル」」のように書く
  /** @param {any} ctx @param {any[]} rows */
  function gather(ctx, rows) {
    for (const w of new Set(rows.filter((r) => r.el).map((r) => r.el.from))) {
      const own = rows.filter((r) => r.el && r.el.from === w);
      const first = own[0];
      const all = pieces(w);
      const count = own.reduce((n, r) => n + (r.el.run ? r.el.run.n : 1), 0);
      // オプションの値や、中で動くコマンドの名前になったものがあれば、数が合わない
      if (!all || count !== all.n || own.some((r) => r.text !== first.text)) {
        const texts = [...new Set(own.map((r) => r.text))];
        first.text = tidy(texts.map((t) => own.filter((r) => r.text === t)).map((l) => (l.length > 1 && l.every((r) => !r.el.run) ? `${join(l.map((r) => shown(r.el)))} は「${l[0].text}」` : l.map((r) => about(r.el, r.text)).join('、'))).join('、'));
      }
      Object.assign(first, { start: w.start, end: w.end, src: row(ctx, w.start, w.end, '', {}).src, note: own.length > 1 ? '' : first.note, kids: wordRows(ctx, w) });
      for (const r of own.slice(1)) rows.splice(rows.indexOf(r), 1);
    }
    return rows;
  }
  /** @param {any} ctx @param {CommandInfo} info @param {any} env */
  function itemRows(ctx, info, node, env) {
    const rows = [];
    const add = (it, text, extra) => rows.push(row(ctx, it.start, it.end, text, { ...extra, ...(it.word && it.word.from ? { el: it.word } : {}) }));
    if (info.name === '[' || info.name === 'test') {
      rows.push(...testRows(ctx, testWords(info), false));
      const last = info.items[info.items.length - 1];
      if (info.name === '[' && last.type === 'testword' && last.word.value === ']') add(last, '条件の終わり', { kind: 'op' });
      return rows;
    }
    for (const it of info.items) {
      switch (it.type) {
        case 'sub': add(it, info.opts.some((o) => o.key === '--now') ? it.spec.sum.replace(/（今は(?:起動しない|止めない)）/, '') : it.spec.sum, { kind: 'sub' }); break;
        case 'unknownsub': add(it, it.word.text === 'help' ? '使い方を表示する' : 'このサブコマンドの説明はまだありません。書き間違いか、このツールが知らないものです', { kind: 'unknown' }); break;
        case 'opt': {
          const v = valueInfo(it);
          const w = it.valueWord;
          const isScript = it.opt.arg && it.opt.arg.kind === 'script';
          const kids = w && !isScript ? wordRows(ctx, w, { names: it.opt.arg && it.opt.arg.kind !== 'pattern' }) : [];
          // 値がすぐあとに続いていれば、1 行にまとめて見せる
          const near = it.valueSpan && !ctx.detached && it.valueSpan.start >= it.end && it.valueSpan.start - it.end <= 1 && !isScript;
          // 辞書の vain は、しないことが決まっているオプション（要約にも書かない）
          const vain = it.opt.desc && !it.missing && (ASSENT.test(it.opt.desc) || ` ${/** @type {any} */ (info.sub || info.spec || {}).vain || ''} `.includes(` ${it.key} `)) && isIdle(info, node, it);
          // 2 回書いたときに、使われないほう（辞書の first と last）
          const twins = (/** @type {string} */ side) => (` ${/** @type {any} */ (info.sub || info.spec || {})[side] || ''} `.includes(` ${it.key} `) ? info.opts.filter((o) => o.key === it.key && o.value !== null) : []);
          const unused = it.missing ? '' : twins('first').length && twins('first')[0] !== it ? 'はじめ' : twins('last').length && twins('last').slice(-1)[0] !== it ? 'あと' : '';
          const noted = (/** @type {string} */ t) => optText(it).replace(/）$/, '。').replace(/([^。])$/, '$1（') + `${t}）`;
          const text = it.empty ? noted('値がないので、付けていないのと同じになる') : it.undone ? noted(`あとの ${C(it.undone)} で取り消されるので、付けても変わらない`) : vain || it.opt.desc && !it.missing && root.CommandDict.idleTell(info, it) ? noted('ここでは、付けても変わらない') : unused ? noted(`${unused}に書いたほうが使われるので、付けても変わらない`) : /** @type {any} */ (info).astray && /** @type {any} */ (info).astray.word === it.word ? noted(/** @type {any} */ (info).astray.only ? 'このコマンドにはないので、エラーになる' : 'サブコマンドより前に書いているので、エラーになる') : isRefused(info, it) ? noted('この指定は受け付けないので、エラーになる') : info.name === 'bind' && it.key === '-x' && it.value ? mainText(info, node, {}) : it.missing ? `${optText(it)}（値がまだありません）` : it.off ? `「${optText(it)}」を、しないようにする` : it.extraValue ? `${optText(it)}（値を取らないオプションなので、${C(`=${it.extraValue}`)} は要りません）` : optText(it);
          add({ word: it.word && it.word.from && (!it.valueWord || it.attached) ? it.word : null, start: it.start, end: it.apart ? it.end : it.off || it.extraValue ? it.word.end : near ? it.valueSpan.end : it.end }, text, { kind: 'opt', note: it.opt.arg && it.opt.arg.kind === 'sed' && root.CommandDict.failOf(info) ? '' : tidy(v.note || ''), kids });
          // -ltn のようにまとめて書いたものも 1 つずつ - を付けて見せる
          const last = rows[rows.length - 1];
          if (it.bundle && /^-/.test(it.word.value) && !/^-/.test(last.src)) last.src = `-${last.src}`;
          if (it.valueSpan && !near && !isScript && !it.attached) rows.push(row(ctx, it.valueSpan.start, it.valueSpan.end, `${C(it.name)} の値（${it.opt.arg.name}）`, { kind: 'arg' }));
          break;
        }
        case 'arg': {
          const role = it.role;
          let note = '';
          let text = role ? role.name : '引数';
          if (it.word === root.CommandDict.strangeOp(info)) { add(it, it.word.text === 'help' ? '使い方を表示する' : it.word.text === 'version' ? '版を表示する' : 'この操作の説明はまだありません。書き間違いか、このツールが知らないものです', { kind: 'unknown' }); break; }
          if (it.reason) text = '引数';
          else text = argName(info, node, it.word, text, Boolean(it.note));
          if (text === '引数' && !it.reason && /[^\d]/.test(it.word.value)) text = guessName(/** @type {CommandInfo["operands"][number]} */ (it), '') || text;
          if (it.note) text = it.note;
          if (root.ShellParse.SHELL.test(info.name) && info.opts.some((o) => o.key === '-c')) { const k = info.operands.findIndex((o) => o.word === it.word); text = `コマンドの中で ${C(`$${k}`)} になる${k ? '引数' : '名前（1 つ目の引数ではない）'}`; }
          if (info.name === 'eval' && it.word.dynamic) text = '値に置き換えてから、もう一度コマンドとして読む文字列';
          if (role && role.kind === 'script') break;
          if (it.word.value === '-' && role && role.kind === 'path' && !/書く/.test(role.name) && STDIN_DASH.has(info.name)) note = 'ファイルの代わりに、標準入力（前のコマンドの出力など）から読む';
          if (role && !it.word.dynamic) {
            const r = V.explainValue(role.kind, it.word.value, {});
            if (r && r.note && !(role.kind === 'sed' && root.CommandDict.failOf(info))) note = r.note;
            // ssh の接続先は、ほかのオプションと合わせて読む（辞書の place）
            const place = info.spec && /^(?:host|remote)$/.test(role.kind) && /** @type {any} */ (info.spec).place;
            if (place) note = root.CommandDict.failOf(info) ? '' : place(info, it.word, C);
            // -n を付けて表示する命令がなければ、ファイルに書くだけになる
            if (role.kind === 'sed' && info.opts.some((o) => o.key === '-n') && !V.sedPrints(it.word.value)) note = note.replace(/にも書き込む/g, 'に書き込む');
          }
          // export A=1 や declare -A m=([x]=ls) は、変数に入れる値を書く
          if (role && role.kind === 'assign') { const own = declared(info, it.word); if (own) text = own; const m = /^(\w+)/.exec(it.word.value); if (own && m && lockedIn(ctx, node, info).includes(m[1])) text = `変数 ${C(m[1])} は ${LOCKED}（値は変わらない）`; }
          const awsName = role && role.kind === 'assign' && /^(\w+)=/.exec(it.word.value);
          if (awsName && AWS_ENV[awsName[1]]) note = AWS_ENV[awsName[1]];
          if (role && role.kind === 'remote' && !note && /\/$/.test(it.word.value) && info.name === 'rsync' && role.name === 'コピー元') note = '最後に / があるので、ディレクトリそのものではなく、中身をコピーする';
          else if (role && role.kind === 'remote' && info.name === 'rsync' && role.name === 'コピー元' && /\/$/.test(it.word.value)) note += '。最後に / があるので、ディレクトリそのものではなく、中身をコピーする';
          add(it, text, { kind: 'arg', note: tidy(note), kids: wordRows(ctx, it.word, { names: !(role && role.kind === 'pattern'), ...(role && role.kind === 'assign' && (/^\w+(?:\[[^\]]*\])?\+?=/.test(it.word.text) || !root.ShellParse.isZsh() && V.unset(it.word.text)) ? { quoteNote: false, element: true, map: info.opts.some((o) => o.key === '-A'), sum: info.name === 'integer' || info.opts.some((o) => o.key === '-i') } : {}) }) });
          mergeSub(rows[rows.length - 1]);
          break;
        }
        case 'end': add(it, info.spec && info.spec.style === 'find' ? 'はじめに書くオプション（-L など）の終わり。このあとに、探す場所と条件を書く' : 'ここから先は - で始まっていてもオプションとして扱わない', { kind: 'op' }); break;
        case 'num': add(it, it.text.replace(/\{v\}/g, it.value), { kind: 'opt' }); break;
        case 'signal': add(it, it.dynamic ? `${C(it.value)} の番号か名前のシグナルを送る` : `${signalText(it.value)}を送る`, { kind: 'opt', kids: it.dynamic ? wordRows(ctx, it.word, { split: false }) : [] }); break;
        case 'plus': add(it, it.text.replace(/\{v\}/g, C(it.word.text.replace(/^\+/, ''))), { kind: 'opt' }); break;
        case 'optvar': add(it, '変数に入っているオプション（中身によって動きが変わる）', { kind: 'opt', kids: wordRows(ctx, it.word, { split: false }) }); break;
        case 'plusword': add(it, it.text || 'この設定の説明はまだありません', { kind: it.text ? 'opt' : 'unknown' }); break;
        case 'plusoff': add(it, it.text, { kind: 'opt' }); break;
        case 'findsym': add(it, { '(': '条件のまとまりの始まり', ')': '条件のまとまりの終わり', '!': '次の条件が成り立たないもの', ',': '前を調べたあと、続けて次も調べる' }[it.word.value], { kind: 'op' }); break;
        case 'misplaced': add(it, it.word.value === '--' ? '探す場所や条件のあとには書けないので、エラーになる' : '探す場所は条件より前に書きます', { kind: 'unknown' }); break;
        case 'execend': add(it, it.batch ? '-exec の終わり。見つけたものをできるだけまとめて 1 回で渡す' : '-exec の終わり。見つけたもの 1 つごとに、1 回実行する', { kind: 'op' }); break;
        case 'unknown': add(it, isRefused(info, it) ? 'この指定は受け付けないので、エラーになる' : unknownText(it), { kind: it.help || it.name === '--version' ? 'opt' : it.reason === 'func' ? 'arg' : 'unknown' }); break;
        case 'unknownvalue': add(it, `${C(it.name)} の値`, { kind: 'arg' }); break;
        case 'nest': rows.push(...nestRows(ctx, it.nested, info)); break;
        default:
      }
    }
    return rows;
  }

  function nestRows(ctx, nested, info) {
    if (nested.type === 'command') {
      const rows = simpleRows(ctx, nested.node, {});
      if (nested.note && rows.length) rows[0].note = tidy(nested.note + (rows[0].note ? `。${rows[0].note}` : ''));
      return rows;
    }
    const sub = nested.detached ? { ...ctx, detached: true, source: nested.source, infos: ctx.infos } : ctx;
    const label = `中身をコマンドとして${info.name === 'trap' ? '、あとで' : info.name === 'ssh' ? '、つないだ先で' : ''}実行する`;
    return [row(ctx, nested.start, nested.end, label, { kind: 'block', note: tidy([nested.note, expandNote(info, nested)].filter(Boolean).join('。')), kids: scriptRows(sub, nested.ast) })];
  }

  // ---------- 「ひとことで」 ----------

  const LINKS = { ';': '終わったら', '\n': '終わったら', '&&': '成功したら', '||': '失敗したら', '&': '終わるのを待たずに' };

  // 候補のうちの 1 つになるとき
  const aliasWhen = (/** @type {any} */ n) => (n.type === 'command' ? 'エイリアスが効いていないとき' : `${C(n.source.trim())} に置き換わるとき`);
  /** @param {any} ctx @param {any} node @returns {CommandInfo} */
  const infoOf = (ctx, node) => ctx.infoOf(node);

  // bash $o の $o が空や -s だと分かっているときは、値に置き換えてから読み直す（command-list.js の wordsOf）。値がいくつかあれば、plans に、それぞれの形を入れる
  /** @param {any} ctx @param {any} node @returns {{ node: any, info: CommandInfo, swaps: { word: any, list: string[] }[], plans: any[] }} */
  function withValues(ctx, node) {
    const has = ctx.trimmed.get(node);
    if (has) return has;
    const same = { node, info: infoOf(ctx, node), swaps: [], plans: [] };
    // 条件が成り立たないので動かないものは、値に置き換えない
    if (/** @type {any} */ (same.info).never) return same;
    const at = ctx.found && node.words.some((/** @type {any} */ w) => w.dynamic) && ctx.found(node);
    // 先に読み込んだファイルや eval "$x" が、値を変えることもあるので、そのときは決めない
    const all = at && !(ctx.unread.length && ctx.values().doubtful(ctx.unread, at)) ? root.CommandList.wordsOf(at, ctx.values(), true) : null;
    if (!all) return same;
    // 通る道が違っても、同じ言葉になるものは、1 つにまとめる
    /** @type {any[]} */
    const to = [...new Map(all.map((/** @type {any} */ p) => [p.words.map((/** @type {any} */ w) => w.text).join('\u0001'), p])).values()];
    // $SUDO のように前に付けるものは、1 つの文で書ける。どの値も辞書にないコマンドなら、分けて書いても分かることが増えない
    if (to.length > 1) {
      const named = to.filter((p) => p.words[0] !== node.words[0]).map((p) => infoOf(ctx, { ...node, words: p.words }));
      // echo $n や、関数に渡す値も、することは変わらない
      if (same.info.prefix || /^(?:echo|printf|print|exit|return)$/.test(same.info.name || '') || !named.length && !same.info.spec || named.length && named.every((i) => !i.spec && !i.func)) return same;
    }
    const rest = { ...node, words: to[0].words };
    const out = to.length > 1 ? { ...same, plans: to.map((p) => ({ ...p, node: { ...node, words: p.words } })) } : { node: rest, info: infoOf(ctx, rest), swaps: to[0].swaps, plans: [] };
    ctx.trimmed.set(node, out);
    return out;
  }
  // 置き換えたことの但し書き
  const swapText = (/** @type {{ word: any, list: string[] }[]} */ swaps) => {
    const names = (/** @type {typeof swaps} */ l) => join([...new Set(l.map((s) => C(s.word.text)))]);
    const gone = swaps.filter((s) => !s.list.length);
    const rest = [...new Map(swaps.filter((s) => s.list.length).map((s) => [s.word.text, `${C(s.word.text)} は ${C(s.list.join(' '))}`])).values()];
    return [gone.length ? `${names(gone)} は空なので、書いていないのと同じ` : '', rest.join('、')].filter(Boolean).join('。');
  };

  // a && b || c の c は、a と b のどちらが失敗しても動く
  // 長くつないだものでは、1 つずつ前にさかのぼると重いので、まとめて作っておく
  /** @type {WeakMap<{ op: any }[], string[]>} */
  const linkTexts = new WeakMap();
  /** @param {{ op: any }[]} items @param {number} k */
  function linkText(items, k) {
    let list = linkTexts.get(items);
    if (!list) {
      list = [''];
      let same = 0;
      let other = 0;
      let last = '';
      for (const { op } of items) {
        const text = op ? op.text : '';
        if (text !== '&&' && text !== '||') { list.push(''); same = other = 0; last = ''; continue; }
        if (last && text !== last) [same, other] = [other, same];
        const result = text === '||' ? '失敗' : '成功';
        list.push(!other ? '' : same ? `ここまでの結果が${result}なら` : `ここまでの${other > 1 ? 'どれか' : 'どちらか'}が${result}したら`);
        same++;
        last = text;
      }
      linkTexts.set(items, list);
    }
    return list[k];
  }
  /** @param {any} ctx @param {ShellScript} script @returns {Step[]} */
  function scriptSteps(ctx, script) {
    const steps = [];
    /** @type {'' | 'line' | 'all'} */
    let off = '';
    const jumps = root.Jumps.any(root.Jumps.out(script));
    script.items.forEach((item, k) => {
      const prev = k ? script.items[k - 1].op : null;
      const list = pipelineSteps(ctx, item.node);
      // exit や break のあとの、着くことのない文
      const past = k > 0 && item.node.cmds[0] && jumps && ctx.values().away(item.node.cmds[0]) && (!ctx.values().away(script.items[0].node.cmds[0]) || script.items.slice(0, k).some((/** @type {any} */ x, /** @type {number} */ i) => x.node.cmds.length === 1 && root.Jumps.of(x.node.cmds[0]) && !(i && /^(?:&&|\|\|)$/.test((script.items[i - 1].op || {}).text))));
      if (list.length && past) list[0].link = '手前で抜けるので、動かない';
      else if (list.length && prev) list[0].link = off ? '動かない' : linkText(script.items, k) || LINKS[prev.text] || '';
      if (item.node.cmds.length === 1) off = off || halts(ctx, item.node.cmds[0]);
      if (off === 'line' && item.line) off = '';
      if (list.length && item.op && item.op.text === '&') list[0].text = `裏で動かす（終わるのを待たずに、先へ進む）: ${list[0].text}`;
      pour(steps, list);
    });
    return steps;
  }
  // パイプの次に流れるものの名前。「受け取ったもの」の代わりに使う
  const OUTPUT = {
    ls: 'ファイルの一覧', ll: 'ファイルの一覧', la: 'ファイルの一覧', dir: 'ファイルの一覧', find: '見つけたファイルの一覧', fd: '見つけたファイルの一覧', locate: '見つけたファイルの一覧', ps: 'プロセスの一覧', pstree: 'プロセスの一覧', pgrep: 'プロセスの番号', pidof: 'プロセスの番号', ss: '接続の一覧', netstat: '接続の一覧', lsof: '開いているファイルの一覧', du: '大きさの一覧', df: 'ディスクの一覧', history: '履歴', env: '環境変数の一覧', printenv: '環境変数の一覧',
    sort: '並べ替えた行', uniq: 'まとめた行', head: 'その行', tail: 'その行', cut: '取り出した列', sed: '編集した結果', awk: '処理した結果', gawk: '処理した結果', jq: '取り出した結果', journalctl: 'ログ', dmesg: 'ログ', curl: '取ってきたデータ', wget: '取ってきたデータ', mysqldump: '書き出した SQL', 'mariadb-dump': '書き出した SQL', pg_dump: '書き出した SQL', pg_dumpall: '書き出した SQL', tar: 'まとめたデータ', gzip: '圧縮したデータ', zcat: '元に戻したデータ', gunzip: '元に戻したデータ', bzip2: '圧縮したデータ', xz: '圧縮したデータ', zstd: '圧縮したデータ',
  };
  /** @param {any} ctx @param {any} c @param {string} from */
  function outputName(ctx, c, from) {
    if (c.type !== 'simple') return '前のコマンドの出力';
    let i = withValues(ctx, c).info;
    while (i.nested.length === 1 && i.nested[0].type === 'command' && /^(?:sudo|doas|env|nice|ionice|time|timeout|nohup|stdbuf)$/.test(i.name)) i = i.nested[0].info;
    const has = (/** @type {string[]} */ ...keys) => i.opts.some((o) => keys.includes(o.key));
    if (/^(?:tee|pv)$/.test(i.name) && from) return from;
    if (/^(?:cat|tac|nl|less|more)$/.test(i.name)) return i.operands.length ? 'その中身' : from || '前のコマンドの出力';
    if (/^(?:echo|printf|print)$/.test(i.name)) return 'その文字列';
    if (/^[ef]?grep$|^rg$/.test(i.name)) return has('-c') ? '行の数' : has('-l', '-L') ? '合ったファイルの一覧' : has('-o') ? '合った部分' : '選んだ行';
    if (/^(?:(?:bsd)?tar|gzip|bzip2|xz|zstd)$/.test(i.name)) return has('-d', '-x') ? '元に戻したデータ' : has('-t', '-l') ? '中の一覧' : OUTPUT[i.name.replace(/^bsd/, '')];
    if (i.name === 'git' && i.sub) return { log: 'コミットの履歴', diff: has('--name-only', '--name-status') ? 'ファイルの一覧' : has('--stat', '--shortstat') ? '変更の量' : '差分', status: '変更の一覧', branch: 'ブランチの一覧', 'ls-files': 'ファイルの一覧', show: 'コミットの内容' }[i.sub.name] || '前のコマンドの出力';
    if (i.name === 'lsof' && has('-t')) return 'プロセスの番号';
    if (i.sub && /^(?:docker|podman|nerdctl)$/.test(i.name) && has('-q') && /^(?:ps|images|ls)$/.test(i.sub.name)) {
      const kind = i.sub.name === 'images' ? 'image' : i.path.map((p) => p.name).find((n) => /^(?:image|volume|network)$/.test(n || '')) || '';
      return { image: 'イメージの番号', volume: 'ボリュームの名前', network: 'ネットワークの番号' }[kind] || 'コンテナの番号';
    }
    if (i.sub && /^(?:docker|podman|nerdctl|kubectl)$/.test(i.name)) return i.sub.name === 'logs' ? 'ログ' : /^(?:ps|images|get|ls)$/.test(i.sub.name) ? '一覧' : '前のコマンドの出力';
    return OUTPUT[i.name] || '前のコマンドの出力';
  }
  // 文の「受け取ったもの」を、何を受け取ったのかが分かる名前にする
  /** @param {Step} s @param {string} from */
  function nameInput(s, from) {
    s.text = s.text.replace(/(^|[、。]|: )受け取ったもの(の行)?/, (_, a, b) => tidy(`${a}${from}${b && !/行$/.test(from) ? b : ''}`));
    // sudo などの中のコマンド
    if (s.kids.length === 1 && !/引数にして|の所に入れて|繰り返す/.test(s.text)) nameInput(s.kids[0], from);
  }
  /** @param {any} ctx @param {any} p @param {any} [env] @returns {Step[]} */
  function pipelineSteps(ctx, p, env = {}) {
    const steps = [];
    /** @type {string} */
    let from = '';
    p.cmds.forEach((c, k) => {
      const door = k ? otherDoor(c) : '';
      // パイプのそれぞれは、別のシェルで動く。zsh の最後のものだけは、今のシェルで動く
      const own = p.cmds.length > 1 && !(k === p.cmds.length - 1 && root.ShellParse.isZsh()) ? { ...ctx, inside: 'パイプのこの部分' } : ctx;
      const s = nodeStep(own, c, { ...env, piped: door !== '-' && (k > 0 || Boolean(p.piped)) });
      if (door) from = door === '-' ? '' : `番号 ${C(door)} の入力`;
      // cat f >&2 | bash は、前のコマンドの出力がほかへ行くので、何も受け取らない。2>&1 >/dev/null | は、エラーだけが渡る
      const past = k ? /** @type {any} */ (p.cmds[k - 1]).redirs : [];
      const none = !door && past.some((/** @type {ShellRedir} */ r) => /^&?>/.test(r.op) && !r.fdVar) && !past.some((/** @type {ShellRedir} */ r) => r.op === '>&' && r.fd === 2) && p.pipes[k - 1].text !== '|&' && !ctx.values().reaches(c);
      if (none) from = '前のコマンドの出力';
      if (k && from) nameInput(s, from);
      // curl … | cat < f | bash で次に流れるのは、取ってきたデータではなく、f の中身
      if (k && !door && /** @type {any} */ (c).redirs.some((/** @type {ShellRedir} */ r) => /^</.test(r.op)) && !ctx.values().direct(c)) from = '';
      from = outputName(ctx, c, from);
      // curl … > x | bash は、x に書き込むので、次には何も流れない
      if (/** @type {any} */ (c).redirs.some((/** @type {any} */ r) => !(r.zsh && ctx.values().multios(c)) && /^(?:&?>>?|>\|)$/.test(r.op) && !r.fdVar && (r.fd === null || r.fd === 1) && r.target && !r.target.dynamic && !/^\/(?:dev\/(?:std|fd)|proc)/.test(r.target.value))) from = '前のコマンドの出力';
      // zsh の echo a | cat < f は、a を読んでから、f も読む
      if (k && !door && /** @type {any} */ (c).redirs.some((/** @type {any} */ r) => r.zsh && ctx.values().multios(c) && !r.fd && !r.fdVar && /^<(?!&|>)/.test(r.op))) s.text = `${s.text.replace(/。[^。]*からは何も受け取れないので、すぐに終わる/, '')}（zsh では、その前に、前のコマンドの出力も読む）`;
      if (none) s.text += '（前のコマンドの出力はほかへ行くので、何も受け取らない）';
      if (k) s.link = none ? 'その出力は渡らないまま' : p.pipes[k - 1].text === '|&' ? 'その出力とエラーを渡して' : 'その出力を渡して';
      steps.push(s);
    });
    // コマンドを書かない time と !。どちらも、何も動かさない
    if (!p.cmds.length && !p.coproc && p.marks.length) return [step(ctx, p, p.timed ? 'コマンドを書いていないので、何も計らない（bash では 0 秒、zsh では今のシェルが使った時間を表示する）' : `何も動かさず、${p.negated ? '失敗' : '成功'}として終わる`)];
    if (steps.length && p.timed) steps[0].text = `かかった時間を計りながら、${steps[0].text}`;
    if (steps.length && p.coproc) steps[0].text = `裏で動かし、その出力を ${C(`${p.coproc}[0]`)} から、入力を ${C(`${p.coproc}[1]`)} へ、このシェルとやり取りできるようにする。${steps[0].text}`;
    if (steps.length && p.negated) steps[0].text = `成功と失敗を逆にして${steps.length > 1 ? '（最後のコマンドの結果で決まる）' : ''}、${steps[0].text}`;
    return steps;
  }
  // 条件が 1 つのテスト（[ ] や [[ ]]）だけなら、その文。ほかのコマンドなら null
  /** @param {any} ctx @param {ShellScript} script */
  function condText(ctx, script) {
    const list = script.items;
    const texts = list.map(({ node }) => checkText(ctx, node));
    if (!texts.length || texts.some((t) => !t)) return null;
    if (list.length === 1) return texts[0];
    // [ a ] && [ b ] のように、同じ記号だけでつないであるとき
    const ops = new Set(list.slice(0, -1).map((x) => (x.op ? x.op.text : '')));
    return ops.size === 1 && (ops.has('&&') || ops.has('||')) ? V.few(texts, ops.has('&&') ? '、かつ、' : '、または、', '条件') : null;
  }
  // 1 つのテストの文。前に ! があれば、逆の意味にする
  /** @param {any} ctx @param {any} node @returns {string | null} */
  function checkText(ctx, node) {
    if (node.cmds.length !== 1 || node.timed) return null;
    const t = testOf(ctx, node.cmds[0]);
    if (!t || !node.negated) return t;
    // 「A、または、B」の逆は、終わりだけを変えても作れない
    return !/、(?:かつ|または)、/.test(t) && opposite(t) || `「${t}」が成り立たない`;
  }
  // いつも同じ結果になる条件か。while true、until false、while ((1)) など。動かすまで分からなければ null
  /** @param {any} ctx @param {ShellScript} script @returns {boolean | null} */
  function fixedCond(ctx, script) {
    const node = script.items.length === 1 ? script.items[0].node : null;
    const c = node && node.cmds.length === 1 && !node.timed ? node.cmds[0] : null;
    if (!node || !c || c.redirs && c.redirs.length) return null;
    /** @type {boolean | null} */
    let on = null;
    const word = (/** @type {ShellWord[]} */ l) => (l.length === 1 && !l[0].dynamic && !l[0].glob ? l[0].value !== '' : null);
    if (c.type === 'arithcmd') { const m = /^\s*(\d+)\s*$/.exec(c.text); on = m ? Number(m[1]) !== 0 : null; } else if (c.type === 'cond') on = word(c.words);
    else if (c.type === 'simple') { const i = infoOf(ctx, c); on = i.func || i.alias ? null : i.name === 'true' || i.name === ':' ? true : i.name === 'false' ? false : i.name === '[' || i.name === 'test' ? word(testWords(i)) : null; }
    return on === null ? null : on !== Boolean(node.negated);
  }
  /** @param {any} ctx @param {ShellCommand} c */
  function testOf(ctx, c) {
    // { [ -f a ] || [ -f b ]; } のように、テストだけをまとめたもの
    if ((c.type === 'group' && !c.anon && !c.always || c.type === 'subshell') && !(c.redirs || []).length) return condText(ctx, c.body);
    if (c.type === 'cond') return testText(c.words, true);
    const there = c.type === 'arithcmd' && existsText(c.text);
    if (there) return `${there[0]}${there[1] ? 'ある' : 'ない'}`;
    if (c.type === 'arithcmd' && /^\s*[A-Za-z_]\w*\s*$/.test(c.text)) return `${C(c.text.trim())} が 0 ではない`;
    if (c.type === 'arithcmd' && /^\s*!\s*[A-Za-z_]\w*\s*$/.test(c.text)) return `${C(c.text.replace('!', '').trim())} が 0 である`;
    if (c.type === 'arithcmd') return /[<>]|[=!]=|&&|\|\|/.test(c.text) && !/(?:^|[^<>=!])=(?!=)|\+\+|--/.test(c.text) ? `${C(c.text.trim())} が成り立つ` : null;
    if (c.type === 'simple') { const i = infoOf(ctx, c); if (i.name === '[' || i.name === 'test') return testText(testWords(i), false); }
    return null;
  }
  const step = (ctx, node, text, kids = []) => ({ start: node.start, end: node.end, text: tidy(text), kids, link: '', detached: Boolean(ctx.detached) });

  /** @param {any} ctx @param {ShellCommand} node @param {any} env @returns {Step} */
  function nodeStep(ctx, node, env) {
    const tail = node.redirs ? redirSummary(node) : [];
    const add = (t) => (tail.length ? `${t}。${tail.join('。')}` : t);
    const cond = (script) => condText(ctx, script);
    const inside = (/** @type {any[]} */ words, /** @type {any[]} */ kids, link = 'すること') => {
      const subs = wordSteps(ctx, words);
      return subs.length ? [...subs, ...kids.map((x, i) => ({ ...x, link: i ? x.link : link }))] : kids;
    };
    switch (node.type) {
      case 'simple': {
        const s = simpleStep(ctx, node, env);
        // (exit 1) や a | exit では、その部分だけが終わる
        if (ctx.inside) s.text = s.text.replace(/^スクリプトを終える/, `${ctx.inside}だけを終える`);
        return s;
      }
      case 'subshell': return step(ctx, node, add('( ) の中を、別のシェルで実行する（中で移った場所や変えた変数は、外に残らない）'), scriptSteps({ ...ctx, inside: '( ) の中' }, node.body));
      case 'group': if (node.anon || node.always) {
        const kids = scriptSteps(ctx, node.body);
        return step(ctx, node, add(node.anon ? `次を、名前のない関数として、${ANON}` : '次を実行する。前半が失敗しても、途中で終わっても、後半は必ず実行する'), node.always ? [...kids, ...scriptSteps(ctx, node.always).map((x, i) => ({ ...x, link: i ? x.link : '必ず最後に' }))] : kids);
      } return step(ctx, node, tail.length ? `次のコマンドの入出力をまとめて扱う。${tail.join('。')}` : '次をまとめて実行する', scriptSteps(ctx, node.body));
      case 'if': {
        const kids = [];
        node.clauses.forEach((c, k) => {
          const t = cond(c.cond);
          const s = step(ctx, { start: c.cond.start, end: Math.max(c.cond.end, c.body.end) }, t ? `${k ? 'そうでなく、' : ''}${t}とき` : `${k ? 'そうでなく、' : ''}次の条件が成り立つとき`, t ? inside(condWords(c.cond), scriptSteps(ctx, c.body)) : scriptSteps(ctx, c.body));
          if (!t) s.kids = [...scriptSteps(ctx, c.cond).map((x, i) => ({ ...x, link: i ? x.link : '条件' })), ...s.kids.map((x, i) => ({ ...x, link: i ? x.link : 'すること' }))];
          kids.push(s);
        });
        if (node.otherwise) kids.push(step(ctx, node.otherwise, 'どれでもないとき', scriptSteps(ctx, node.otherwise)));
        return step(ctx, node, add('条件によって、することを分ける'), kids);
      }
      case 'loop': {
        const first = node.cond.items.length === 1 ? node.cond.items[0].node.cmds[0] : null;
        const ri = first && first.type === 'simple' ? infoOf(ctx, first) : null;
        const fed = ri && ri.name === 'read' ? feedOf(first, node) : null;
        const file = fed && fed.op === '<' ? fed : null;
        if (node.kind === 'while' && ri && ri.name === 'read') {
          const sub = file && file.target.parts.length === 1 && file.target.parts[0].type === 'procsub';
          const from = sub ? `コマンド ${C(file.target.text.replace(/^<\(\s*|\s*\)$/g, ''))} の出力を` : file ? `${C(file.target.text)}${file.target.glob ? ' に合うファイル' : ' '}を` : fed && /^<<-?$/.test(fed.op) ? '下に書いた文（ヒアドキュメント）を' : fed && fed.op === '<<<' && fed.target ? `文字列 ${C(fed.target.text)} を` : env.piped ? '受け取ったものを' : '入力を';
          const list = ri.opts.find((o) => o.key === '-a' && o.valueWord);
          const vars = list ? [C(list.value || '')] : ri.operands.map((o) => C(o.word.text));
          const sep = ri.items.find((o) => o.type === 'opt' && o.key === '-d');
          const ifs = first.type === 'simple' && first.assigns.find((/** @type {any} */ a) => a.assign.name === 'IFS');
          const split = ifs ? ifs.value.slice(ifs.assign.valueStart - ifs.start) : '';
          return step(ctx, node, add(`${from} ${sep ? (sep.value === '' ? '1 つずつ（ヌル文字で区切って）' : `${C(sep.value || '')} で区切って 1 つずつ`) : '1 行ずつ'}${split ? `読み、${C(split)} で区切って、` : ''}${list ? '配列' : '変数'} ${vars.join('、') || C('REPLY')} に入れて、次を繰り返す`), inside(sub ? [file.target] : [], scriptSteps(ctx, node.body), '繰り返すこと'));
        }
        if (ri && node.kind === 'while' && ri.name === 'getopts' && ri.operands[1]) return step(ctx, node, add(`渡されたオプションを 1 つずつ変数 ${C(ri.operands[1].word.text)} に入れて、次を繰り返す`), scriptSteps(ctx, node.body));
        const on = fixedCond(ctx, node.cond);
        if (on !== null) return step(ctx, node, add(on === (node.kind === 'while') ? '止めるまで、次を繰り返す' : NEVER), scriptSteps(ctx, node.body));
        const t = cond(node.cond);
        const kids = scriptSteps(ctx, node.body);
        if (t) return step(ctx, node, add(`${t}${node.kind === 'while' ? '間' : '状態になるまで'}、次を繰り返す`), inside(condWords(node.cond), kids, '繰り返すこと'));
        // while ! ping … のように、! で成功と失敗を逆にしたもの
        const ends = node.cond.items[node.cond.items.length - 1];
        const result = ends && ends.node.negated ? '失敗' : '成功';
        return step(ctx, node, add(`条件のコマンドが${result}する${node.kind === 'while' ? '間' : 'まで'}、繰り返す`), [...scriptSteps(ctx, node.cond).map((x, i) => ({ ...x, link: i ? x.link : '条件' })), ...kids.map((x, i) => ({ ...x, link: i ? x.link : 'すること' }))]);
      }
      case 'for': return step(ctx, node, add(lockedIn(ctx, node, null).length ? `変数 ${C(node.name.value)} は ${LOCKED}。次は、1 回も動かない${lockedRest(ctx, node, true)}` : forText(node).replace('繰り返す', '次を繰り返す')), inside(node.words || [], scriptSteps(ctx, node.body), '繰り返すこと'));
      case 'cfor': return node.repeat ? step(ctx, node, add(repeatText(node).replace('繰り返す', '次を繰り返す')), inside([node.repeat], scriptSteps(ctx, node.body), '繰り返すこと')) : step(ctx, node, add(ctx.values().still(node) ? NEVER : /^[^;]*;\s*(?:[1-9]\d*\s*)?;[^;]*$/.test(node.expr) ? `${node.expr.split(';')[0].trim() ? `${C(node.expr.split(';')[0].trim())} を計算してから、` : ''}止めるまで、次を繰り返す${node.expr.split(';')[2].trim() ? `（1 回ごとに ${C(node.expr.split(';')[2].trim())} を計算する）` : ''}` : `${C(node.expr.trim())} の計算に従って、次を繰り返す`), inside([asWord(node.inner)], scriptSteps(ctx, node.body), '繰り返すこと'));
      case 'case': return step(ctx, node, add(`${node.word ? saidValue(node.word) || C(node.word.text) : '値'} によって、することを分ける`), inside(node.word ? [node.word] : [], node.items.map((x) => step(ctx, x, `${x.patterns.map((w) => C(w.text)).join(' か ') || '〈パターン〉'} に合うとき${x.patterns.some((w) => w.text === '*') ? '（ほかのすべて）' : ''}${fallText(x)}`, scriptSteps(ctx, x.body))), ''));
      case 'func':
        if (ctx.locks && node.name && ctx.values().locked(node, `${node.name.value}()`) === 'sure') return step(ctx, node, `関数 ${C(node.name.value)} を作り直そうとするが、${LOCKED}（前の中身のまま）`);
        return step(ctx, node, `関数 ${funcNames(node)} を作る（${hookText(node)}次が動く）${node.body && node.body.redirs && node.body.redirs.length ? `。動かしたときに、${redirSummary(node.body).join('。')}` : ''}`, node.body ? (node.body.type === 'group' || node.body.type === 'subshell' ? scriptSteps({ ...ctx, inside: node.body.type === 'subshell' ? '( ) の中' : '' }, node.body.body) : [nodeStep({ ...ctx, inside: '' }, node.body, {})]) : []);
      case 'cond': { const t = testText(node.words, true); return step(ctx, node, add(t ? `${t}かを調べる`.replace('であるかを', 'かを') : '条件が成り立つかを調べる'), inside(node.words, [])); }
      case 'arithcmd': return step(ctx, node, add(`${calcText(node.text.trim()) || `${C(node.text.trim())} を計算する`}${lockedIn(ctx, node, null).length ? `。ただし、変数 ${join(lockedIn(ctx, node, null).map(C))} は ${LOCKED}（値は変わらない）` : lockedIn(ctx, node, null, 'may').length ? MAYBE : ''}`), inside([asWord(node.inner)], []));
      default: return step(ctx, node, '');
    }
  }
  const NEVER = '条件がいつも成り立たないので、中は 1 回も動かない';
  // 語の中の $( ) と ` ` を、書いた順に返す
  // files に true を渡すと、<( ) と >( ) も返す
  /** @param {ShellPart[]} parts @param {boolean} [files] @returns {any[]} */
  function innerCommands(parts, files = false) {
    return parts.flatMap((p) => (p.type === 'command' || (files && p.type === 'procsub') ? (p.body ? [p] : []) : p.type === 'double' ? innerCommands(p.parts) : p.type === 'param' || p.type === 'arith' ? innerCommands(p.inner || []) : p.type === 'array' ? p.words.flatMap((w) => innerCommands(w.parts)) : []));
  }
  // $(< ファイル) のように、ファイルを読むだけのもの
  const readsFile = (c) => { const p = c.body.items.length === 1 ? c.body.items[0].node : null; const n = p && p.cmds.length === 1 ? p.cmds[0] : null; return Boolean(n && n.type === 'simple' && !n.words.length && !n.assigns.length && n.redirs.length === 1); };
  // 値を 1 つ返すだけで、見れば分かるもの（$(date +%F) や $(basename "$f") など）
  const PLAIN = /^(?:date|basename|dirname|pwd|hostname|whoami|id|uname|nproc|echo|printf|cat|tput|realpath|readlink|mktemp|seq|git rev-parse)$/;
  /** @param {any} ctx @param {ShellScript} body */
  function plain(ctx, body) {
    const p = body.items.length === 1 ? body.items[0].node : null;
    if (!p || p.cmds.length !== 1 || p.cmds[0].type !== 'simple') return false;
    const i = infoOf(ctx, p.cmds[0]);
    // date +%F のように、形を決めているものは、何が出るのかを見せる
    if (i.name === 'date' && i.operands.length) return false;
    return PLAIN.test(i.name) || Boolean(i.func) || (i.sub && PLAIN.test(`${i.name} ${i.sub.name}`));
  }
  /** @param {CommandInfo} info @param {ShellSimple} node */
  function ownWords(info, node) {
    const inner = info.nested.find((n) => n.type === 'command');
    // bash -c "…" の中は、もう読んである
    const read = (w) => info.nested.some((n) => n.type === 'script' && !n.detached && n.ast.items.length && n.ast.items[0].node.start >= w.start && n.ast.items[0].node.start < w.end);
    return node.words.filter((w) => !read(w) && ((w !== info.nameWord || outputOnly(w)) && (!inner || w.end <= inner.node.start || w.start >= inner.node.end)));
  }
  // 条件に書いた単語の一覧
  /** @param {ShellScript} script @returns {ShellWord[]} */
  const condWords = (script) => script.items.flatMap((x) => x.node.cmds.flatMap((c) => (c.type === 'simple' || c.type === 'cond' ? c.words : [])));
  // 計算式の中の部分を、単語のように扱う
  /** @param {ShellPart[] | undefined} parts @returns {any} */
  const asWord = (parts) => ({ parts: parts || [] });
  // for や if の値に書いた $( ) の中のコマンドがすること
  /** @param {any} ctx @param {ShellWord[]} words */
  const wordSteps = (ctx, words) => words.flatMap((w) => innerCommands(w.parts, true)).filter((c) => !calls(ctx, c)).flatMap((c) => subSteps(ctx, c));
  // $(関数) のように、スクリプトの中で作った関数を呼ぶだけか。関数の中身は、図の別の所に出る
  /** @param {any} ctx @param {any} c */
  function calls(ctx, c) {
    const p = c.body.items.length === 1 ? c.body.items[0].node : null;
    return Boolean(p && p.cmds.length === 1 && p.cmds[0].type === 'simple' && infoOf(ctx, p.cmds[0]).func);
  }
  // $( ) や <( ) の中のコマンドがすることの一覧。2 つ以上あっても見分けられるように、「`date` は」のように書く
  /** @param {any} ctx @param {any} c */
  function subSteps(ctx, c) {
    const whole = (ctx.detached ? ctx.source : ctx.src).slice(c.start, c.end);
    const line = whole.split('\n')[0];
    const name = line === whole && line.length <= 40 ? line : `${line.slice(0, 30)}…`;
    const inner = { ...ctx, subs: (ctx.subs || 0) + 1, inside: `${whole[0] === '`' ? '` `' : whole.slice(0, 2)}${whole[0] === '`' ? '' : ' )'} の中` };
    return (readsFile(c) ? pipelineSteps(inner, c.body.items[0].node, { output: true }) : scriptSteps(inner, c.body))
      .map((/** @type {any} */ x, /** @type {number} */ k) => ({ ...x, text: !k && c.dir === '>' ? x.text.replace(/^標準入力から受け取った/, '受け取った') : x.text, sub: inner.subs, link: k ? x.link : `${C(name)} は` }));
  }
  // 値に置き換わる部分が、`コマンド` だけか
  /** @param {{ word: ShellWord }[]} list */
  function onlyTicks(list) {
    const parts = list.flatMap((o) => o.word.parts.flatMap((p) => (p.type === 'double' ? p.parts : [p]))).filter((p) => /^(?:param|command|arith)$/.test(p.type));
    return parts.length > 0 && parts.every((p) => p.type === 'command' && p.tick);
  }
  // 値に置き換わる部分が、$$ や $? のような印だけのとき、その意味。echo $$$$ は、$$ が 2 つ
  /** @param {{ word: ShellWord }[]} list @returns {string} */
  function signs(list) {
    const parts = list.flatMap((o) => o.word.parts.flatMap((p) => (p.type === 'double' ? p.parts : [p]))).filter((p) => /^(?:param|command|arith)$/.test(p.type));
    if (!parts.length || !parts.every((p) => p.type === 'param' && /^[$?!#]$/.test(p.name) && !p.prefix && !p.rest && !p.index)) return '';
    return [...new Set(parts.map((p) => `${C(`$${/** @type {any} */ (p).name}`)} は、${varText(p)}`))].join('、');
  }
  // 書き込むと、あとでひとりでに動くようになる場所
  /** @type {[RegExp, string][]} */
  const LATER = [
    [/^\/etc\/profile(?:$|\.d(?:\/|$))|^~\/\.(?:bash_profile|bash_login|profile|zprofile|zlogin)$/, 'ログインするたびに動く'],
    [/^\/etc\/(?:bash\.)?bashrc$|^\/etc\/zsh\/z\w+$|^~\/\.(?:bashrc|zshrc|zshenv|bash_aliases)$/, 'シェルを開くたびに動く'],
    [/^\/etc\/cron\.hourly(?:\/|$)/, '1 時間ごとに動く'], [/^\/etc\/cron\.daily(?:\/|$)/, '毎日動く'], [/^\/etc\/cron\.weekly(?:\/|$)/, '毎週動く'], [/^\/etc\/cron\.monthly(?:\/|$)/, '毎月動く'],
    [/^\/etc\/(?:crontab$|cron\.d(?:\/|$))|^\/var\/spool\/cron\//, '書いた予定のとおりに動く'],
    [/^\/etc\/(?:rc\.local$|(?:rc\.d\/)?init\.d(?:\/|$))/, 'マシンが起動するときに動く'],
    [/^\/etc\/xdg\/autostart(?:\/|$)|^~\/\.config\/autostart(?:\/|$)/, 'デスクトップにログインするたびに動く'],
    [/^(?:\/etc|\/usr\/lib|\/lib)\/systemd\/(?:system|user)(?:\/|$)|^~\/\.config\/systemd\/user(?:\/|$)/, 'systemd のサービスなどの設定になる'],
    [/^\/etc\/ld\.so\.conf(?:$|\.d(?:\/|$))/, 'どのプログラムも部品（ライブラリー）を探す場所になる'],
    [/^(?:\/etc|\/usr\/lib|\/lib)\/udev\/rules\.d(?:\/|$)/, '機器をつないだときなどに使われる'],
  ];
  /** @param {any} node @param {CommandInfo} info @returns {string} */
  function laterRun(node, info) {
    const ops = info.operands.map((o) => o.word), last = ops[ops.length - 1];
    const to = [...node.redirs.filter((/** @type {any} */ r) => /^(?:&?>>?|>\|)$/.test(r.op) && r.target).map((/** @type {any} */ r) => r.target), ...info.name === 'tee' ? ops : /^(?:cp|mv|install|ln)$/.test(info.name || '') && ops.length > 1 ? [last] : []];
    for (const w of to) {
      const path = w.text.replace(/["']/g, '').replace(/^\$(?:HOME|\{HOME\})(?=\/)/, '~');
      const hit = LATER.find(([re]) => re.test(path));
      if (hit) return `ここに${/^(?:cp|mv|install|ln)$/.test(info.name || '') && w === last ? '置いた' : '書いた'}ものは、${hit[1]}`;
    }
    return '';
  }
  // \t や \e[31m のように、書いたままでは表示されないものの意味を足す
  /** @param {CommandInfo} info @param {string} text @returns {string} */
  function withMarks(info, text) {
    const echo = info.name !== 'printf';
    const on = !echo ? info.operands.slice(0, 1) : info.opts.some((o) => o.key === '-e') || info.name === 'print' && !info.opts.some((o) => /^-[rR]$/.test(o.key)) ? info.operands : [];
    /** @type {Map<string, string>} */
    const found = new Map();
    for (const o of on) for (const [k, v] of root.ShellText.marks(o.word.value, echo)) found.set(k, v);
    for (const o of info.operands) if (o.word.parts.some((p) => p.type === 'single' && p.ansi)) for (const [k, v] of root.ShellText.marks(o.word.text, false)) found.set(k, v);
    if (!found.size) return text;
    const all = [...found].slice(0, 6).map(([k, v]) => `${C(k)} は${v}`).join('、');
    return /）$/.test(text) ? text.replace(/）$/, `。${all}）`) : `${text}（${all}）`;
  }
  // ssh host "echo $HOME" と '…' のように、引用符で、$ の部分をどこで値に置き換えるかが変わるもの
  /** @param {CommandInfo} info @param {any} nested @returns {string} */
  function expandNote(info, nested) {
    const w = nested.type === 'script' ? nested.word : null;
    if (!w || info.name === 'eval') return '';
    const far = info.name === 'ssh';
    if (w.dynamic) {
      const list = [...new Set(w.parts.flatMap((/** @type {any} */ p) => (p.type === 'double' ? p.parts : [p])).filter((/** @type {any} */ p) => p.type === 'param' || p.type === 'command' || p.type === 'arith').map((/** @type {any} */ p) => C(w.text.slice(p.start - w.start, p.end - w.start))))];
      return list.length ? `${join(list, 3)} は、先に${far ? 'このマシン' : '今のシェル'}で置き換えてから渡す` : '';
    }
    const list = far ? [...new Set(w.value.match(/\$\w+|\$\{[^{}]*\}/g) || [])] : [];
    return list.length ? `${join(list.map(C), 3)} は、つないだ先の値になる` : '';
  }
  const NEVERS = '登録はできるが、範囲の始まりが終わりより大きく、当てはまる時刻がないので、動かない（Debian や Red Hat などの cron のとき）';
  const UNSAID = 'このコマンドの説明はまだありません）';
  const FEEDS = 2; // 受け取った文字の中で、また受け取るものを、いくつまでたどるか
  const LINES = 40; // 受け取った文字の中のコマンドを、いくつまで並べるか
  // echo … | bash や bash <<< … のように、受け取った文字をコマンドとして動かすものの、中のコマンドがすること。
  // 候補は、注意と同じく fed-run.js から受け取る。中身が分からなければ、何も書かない
  /** @param {any} ctx @param {any} node @returns {Step[]} */
  function heardSteps(ctx, node) {
    const c = ctx.found && ctx.found(node);
    if (!c || c.dead || (ctx.feeds || 0) >= FEEDS) return [];
    if (!ctx.fed) ctx.fed = root.FedRun.of({ add: () => {}, run: () => {}, values: ctx.values, program: () => {}, inner: () => false, src: ctx.src, asts: [], LOST: '', STDIN: '', FEED: '', NET: '' });
    const bad = c.info.name === 'crontab' ? ctx.fed.table(c).map(root.FedRun.badLine) : [];
    if (bad.length && bad.every(Boolean)) return [step(ctx, node, `${C(bad[0].slice(0, 60))} は cron の行として読めないので、エラーになり、予定は変わらない`)];
    // 登録はできても、コマンドが動かない行
    const { neverCron, setCron } = root.FedRun;
    const odd = c.info.name !== 'crontab' ? [] : [...new Set(ctx.fed.tabling(c).flatMap((/** @type {string} */ t) => t.split('\n')).map((/** @type {string} */ l) => l.trim()))].filter((l) => !/[\u0005\u0006]/.test(l) && (setCron(l) || neverCron(l)))
      .map((l) => step(ctx, node, setCron(l) ? `${C(l.slice(0, 60))} は、${C('=')} のあとの全部が変数の値になるので、コマンドは動かない` : `${C(l.slice(0, 60))} は、${NEVERS}`));
    if (odd.length) return [...odd, ...heardOnce(ctx, node, c)];
    return heardOnce(ctx, node, c);
  }
  /** @param {any} ctx @param {any} node @param {any} c @returns {Step[]} */
  function heardOnce(ctx, node, c) {
    const list = [...new Set(ctx.fed.heard(c).map((/** @type {string} */ t) => t.trim()))].filter((t) => t && !/[\u0005\u0006]/.test(t));
    /** @type {Map<string, { text: string, steps: Step[] }>} */
    const each = new Map();
    for (const text of root.CommandList.riskiest(list, CASES, (/** @type {string} */ t) => t)) {
      const same = /^(?:source|\.)$/.test(c.info.name || '');
      const now = root.VarValues.amid(ctx.values().seeds(c, text), () => explain(text, { zsh: c.info.name === 'zsh' || same && ctx.zsh, funcs: same ? [...ctx.funcs] : [], feeds: (ctx.feeds || 0) + 1 }));
      // コマンドとして読めないものは、説明しない
      if (now.errors.length || !now.steps.length) continue;
      const place = (/** @type {Step} */ s) => ({ ...s, start: node.start, end: node.end, detached: true, kids: s.kids.map(place) });
      const steps = now.steps.slice(0, LINES).map(place);
      if (now.steps.length > LINES) steps.push(step(ctx, node, `このあとも、${now.steps.length - LINES} 個のことをする`));
      const key = JSON.stringify(steps);
      if (!each.has(key)) each.set(key, { text, steps });
    }
    const all = [...each.values()];
    if (all.length < 2) return all.flatMap((x) => x.steps);
    // $(cat f) -rf / のように、名前の分からないものは、最後に 1 つにまとめる
    const vague = all.filter((x) => /^["']?[$`]/.test(x.text));
    const clear = all.filter((x) => !vague.includes(x));
    const rest = clear.length && vague.length ? [step(ctx, node, 'ほかの中身なら、することも変わる（ここからは分からない）')] : [];
    // 繰り返しの中の echo のように、どれも続けて受け取ることもあるので、「どれかになる」とは書かない
    return [...(clear.length ? clear : vague).map(({ text, steps }) => {
      const line = text.split('\n')[0];
      const when = `${line === text && text.length <= 60 ? C(text) : `${C(line.slice(0, 60))} で始まるもの`} を受け取ったときは、`;
      return steps.length === 1 ? { ...steps[0], text: `${when}${steps[0].text}` } : step(ctx, node, `${when}次を実行する`, steps);
    }), ...rest];
  }
  const CASES = 12; // 値の組み合わせを、要約にいくつまで並べるか
  /** 「`$a` が `push`、`$b` が `--force`」のように、いつその動きになるかを書く。all は、起こりうる組み合わせの全部
   * @param {string[]} names @param {string[][]} when @param {string[][]} all @returns {{ label: string, used: string[] }} */
  function whenOf(names, when, all) {
    const key = (/** @type {string[]} */ l) => l.join('\u0000');
    const own = new Set(when.map(key));
    let at = names.map((_, i) => i).filter((i) => new Set(all.map((l) => l[i])).size > 1 && names.indexOf(names[i]) === i);
    // その言葉を見なくても、ほかの動きと見分けられるなら、書かない
    for (const i of at.slice().reverse()) {
      const less = at.filter((j) => j !== i);
      const mine = new Set(when.map((l) => key(less.map((j) => l[j]))));
      if (less.length && !all.some((l) => !own.has(key(l)) && mine.has(key(less.map((j) => l[j]))))) at = less;
    }
    const rows = [...new Map(when.map((l) => [key(at.map((j) => l[j])), l])).values()];
    const one = (/** @type {number} */ j, /** @type {string[]} */ l) => l.reduce((t, v, k) => `${t}${k ? `${t.endsWith('\u0002') ? ' ' : ''}か${v.startsWith('\u0001') ? ' ' : ''}` : v.startsWith('\u0001') ? ' ' : ''}${v}`, `${C(names[j])} が`);
    const few = (/** @type {number} */ j, /** @type {string[]} */ l) => (l.length > 6 ? `${one(j, l.slice(0, 5))} など ${l.length} 個のどれか` : one(j, l));
    const sets = at.map((j) => [...new Set(rows.map((l) => l[j]))]);
    const mix = sets.reduce((n, l) => n * l.length, 1);
    const parts = mix === rows.length ? [join(at.map((j, k) => few(j, sets[k])), 99)] : rows.map((l) => join(at.map((j) => one(j, [l[j]])), 99));
    // どの組み合わせにも分からない値があるなら、1 つずつは並べない
    const rest = rows.length === 1 ? at.every((j) => rows[0][j] === 'ほかの値') : rows.every((l) => at.some((j) => l[j] === 'ほかの値'));
    return { label: rest ? 'ほかの値' : parts.length > 3 ? `${parts.slice(0, 3).join('、または ')} など` : parts.join('、または '), used: at.map((j) => names[j]) };
  }
  // 変数を値に置き換えたコマンド（rest）の要約。中のスクリプトを読み直したときは、番号のつながりも読み直す
  /** @param {any} ctx @param {ShellSimple} node @param {ShellSimple} rest @param {any} env @returns {Step} */
  function swapped(ctx, node, rest, env) {
    if (!ctx.found || !ctx.found(node) || !infoOf(ctx, rest).nested.some((n) => n.type === 'script')) return simpleStep(ctx, rest, env);
    const ast = { type: 'script', items: [{ node: { type: 'pipeline', cmds: [rest] } }] };
    const list = root.CommandList.collect([ast], { infoOf: (/** @type {any} */ n) => infoOf(ctx, n), infos: new Map(), funcs: ctx.funcs });
    return ctx.values().during(list.map((c) => (c.node === rest ? { ...c, node } : c)), false, () => simpleStep(ctx, rest, env));
  }
  /** @param {any} ctx @param {ShellSimple} node @param {any} env @returns {Step} */
  function simpleStep(ctx, node, env) {
    const { swaps, plans, node: rest } = withValues(ctx, node);
    if (plans.length) {
      // for o in -print -delete; do find . $o; done のように、値で動きが変わるものは、それぞれを書く
      /** @type {Map<string, { s: Step, when: string[][], name: string }>} */
      const each = new Map();
      // 候補がいくつかあって、値で変わる言葉。変数のままのものは、「ほかの値」と書く
      const wide = [...new Map(plans.flatMap((p) => [...p.swaps, ...p.rest]).map((/** @type {any} */ x) => [x.word, x.word])).values()].sort((a, b) => a.start - b.start);
      const pick = (/** @type {any} */ p, /** @type {any} */ w) => { const x = p.swaps.find((/** @type {any} */ y) => y.word === w); const r = p.rest.find((/** @type {any} */ y) => y.word === w); const l = x ? [x.list] : r && !r.lost && r.list.length < 4 ? r.list : null; return l ? l.map((/** @type {string[]} */ v) => (v.join('') ? C(v.join(' ')) : '空')).join(' か ') : 'ほかの値'; };
      for (const p of plans) {
        const s = swapped(ctx, node, p.node, env);
        // オプションやサブコマンドが分からないときは、することも分からない
        if (p.rest.some((/** @type {any} */ x) => x.lost && !x.list.length && x.word !== node.words[0])) { s.text = 'することも変わる（ここからは分からない）'; s.kids = []; }
        const key = JSON.stringify([s.text, s.kids.map((k) => k.text)]);
        const has = each.get(key) || { s, when: [], name: s.text.endsWith(UNSAID) && p.node.words[0].value !== node.words[0].value ? p.node.words[0].value : '' };
        each.set(key, has);
        has.when.push(wide.map((w) => pick(p, w)));
      }
      const other = (/** @type {{ when: string[][] }} */ x) => Number(x.when.every((l) => l.includes('ほかの値')));
      let list = [...each.values()];
      // 辞書にない名前は、知っているもののあとに書く。いくつもあるときは、1 行にまとめる
      list.sort((a, b) => other(a) - other(b) || Number(Boolean(a.name)) - Number(Boolean(b.name)));
      const strange = list.filter((x) => x.name);
      if (new Set(strange.map((x) => x.name)).size > 1) {
        const ends = new Set(strange.map((x) => x.s.text.slice(C(x.name).length).trim()));
        const s = { ...strange[0].s, text: `その名前のコマンド${ends.size === 1 ? [...ends][0] : `を実行する（${UNSAID}`}`, kids: [] };
        list = [...list.filter((x) => !x.name), { s, when: strange.flatMap((x) => x.when), name: '' }];
      }
      if (list.length === 1) return list[0].s;
      // どの値でも同じことをする言葉は、書かない
      const said = list.map((x) => ({ s: x.s, ...whenOf(wide.map((w) => w.text), x.when, plans.map((p) => wide.map((w) => pick(p, w)))) }));
      const used = new Set(said.flatMap((x) => x.used));
      const names = [...new Set(wide.map((w) => w.text))].filter((t) => used.has(t)).map(C);
      // 多すぎるときは、元に戻せないものや、何かを動かすものを先に残す
      const strong = (/** @type {Step} */ s) => !s.text.endsWith(UNSAID) && /元に戻せない|実行する/.test(s.text + s.kids.map((k) => k.text).join());
      const shown = said.length <= CASES ? said : said.filter((x) => strong(x.s)).slice(0, CASES);
      for (const x of said) if (shown.length < CASES && !shown.includes(x)) shown.push(x);
      // zsh で、設定しだいで値を分けるときは、値は同じで、分け方だけが違う
      const cut = !names.length && said.length === 2 ? plans.flatMap((p) => p.swaps).find((x) => x.list.length > 1) : null;
      if (cut) {
        const split = (/** @type {{ s: Step }} */ x) => plans.some((p) => p.swaps.some((/** @type {any} */ y) => y.word === cut.word) && simpleStep(ctx, p.node, env).text === x.s.text);
        const kids = said.map((x) => ({ ...x.s, text: `${split(x) ? '分けるなら' : '分けないなら'}、${x.s.text}` }));
        return step(ctx, node, `${C(cut.word.text)} の値を空白で分けるかどうかで、次のどちらかになる`, kids);
      }
      const kids = said.filter((x) => shown.includes(x)).map(({ s, label }) => ({ ...s, text: `${label}${label.endsWith('\u0002') ? ' ' : ''}なら、${s.text}` }));
      if (said.length > shown.length) kids.push(step(ctx, node, `ほかに、値の組み合わせが ${said.length - shown.length} 通りある`));
      return step(ctx, node, `${join(names)} の値によって、次のどれかになる`, kids);
    }
    if (swaps.length) {
      const s = swapped(ctx, node, rest, env);
      s.text += `（${swapText(swaps)}）`;
      return s;
    }
    const info = infoOf(ctx, node);
    const locked = lockedIn(ctx, node, info);
    if (locked.length) env = { ...env, locked, stops: lockedRest(ctx, node, Boolean(info.nameWord)) };
    const maybe = lockedIn(ctx, node, info, 'may');
    if (maybe.length) env = { ...env, maybe };
    const base = ctx.sourced && !info.spec ? sentence(info, node, env).replace(/このコマンドの説明はまだありません(?=）$)/, '$&。読み込んだファイルで作った関数かもしれません') : sentence(info, node, env);
    // xargs や sudo の中のコマンドも受け取る側として説明する
    const tail = info.nameWord ? [...inputSummary(node, base, info.nested.length > 0), ...redirSummary(node)] : [];
    const assigns = info.nameWord && node.assigns.length && !(info.name === 'read' && node.assigns.every((a) => a.assign.name === 'IFS')) ? `環境変数 ${node.assigns.some((a) => a.text.length > 40) ? V.few(node.assigns.map((a) => C(a.assign.name)), ' と ', '変数') : V.few(node.assigns.map((a) => C(a.text)), ' と ', '変数')} を付けて（このコマンドの間だけ）、` : '';
    // 「そのまま出力する。出力は b に書き込む」は、1 つの文にする
    const direct = tail.length && !node.redirs.some((r) => r.broken) && /そのまま出力する$/.test(base) && /^出力は ([^。]*\u0002[^。]* ?に(?:書き込む|書き足す)[^。]*)$/.exec(tail[0]);
    const s = step(ctx, node, direct ? `${assigns}${base.replace(/そのまま出力する$/, `そのまま ${direct[1]}`)}${tail.length > 1 ? `。${tail.slice(1).join('。')}` : ''}` : `${assigns}${base}${tail.length ? `。${tail.join('。')}` : ''}`);
    if (locked.length && info.nameWord) {
      const put = node.assigns.filter((a) => locked.includes(a.assign.name)).map((a) => C(a.text));
      s.text += `。ただし、変数 ${join(locked.map(C))} は ${LOCKED}${put.length ? `（${put.join('、')} は付かない）` : ''}${env.stops}`;
    } else if (maybe.length && info.nameWord) s.text += `。ただし、変数 ${join(maybe.map(C))} が readonly になっていれば、エラーになる`;
    // エイリアスにパイプで渡したものは、中身のはじめのコマンドが受け取る
    if (info.alias && env.piped) for (const x of info.nested) if (x.type === 'script' && x.ast.items.length) /** @type {any} */ (x.ast.items[0].node).piped = true;
    // エラーになって動かないものは、中のコマンドも動かない
    const dead = Boolean(info.spec && !info.alias && info.nested.length && root.CommandDict.failOf(info));
    for (const n of dead ? [] : info.nested) {
      if (info.alias && info.alias.many) { s.kids.push(step(ctx, node, aliasWhen(n), n.type === 'command' ? [nodeStep(ctx, n.node, { piped: env.piped })] : scriptSteps({ ...ctx, detached: true, source: n.source }, n.ast))); continue; }
      // docker run イメージ のあとは、イメージの決めたプログラムに渡す引数のこともある
      if (n.type === 'command' && info.sub && info.sub.name === 'run' && /^(?:docker|podman|nerdctl)$/.test(info.name) && !n.info.spec && !n.info.func && !n.info.nameWord.dynamic && !n.info.nameWord.text.includes('/')) s.kids.push(step(ctx, n.node, `コンテナに ${C(n.node.words.map((w) => w.text).join(' '))} を渡す（コンテナの中のコマンドか、イメージが決めているプログラムの引数）`));
      else if (n.type === 'command' && n.info.follows) {
        const next = nodeStep(ctx, n.node, {});
        next.text = `続けて、${next.text}`;
        s.kids.push(next, ...next.kids.splice(0).filter((/** @type {Step} */ k) => k.text));
      } else if (n.type === 'command') s.kids.push(nodeStep(ctx, n.node, info.name === 'xargs' ? { passed: true, hole: '受け取った値' } : { piped: env.piped, hole: info.name === 'find' ? '見つけたもの' : env.hole, passed: env.passed }));
      else s.kids.push(...scriptSteps(n.detached ? { ...ctx, inside: '', detached: true, source: n.source } : { ...ctx, inside: '' }, n.ast));
    }
    // 図では短く書く
    if (!ctx.script && /^(?:echo|printf|print)$/.test(info.name) && /と(?:表示|出力)する|の形式で/.test(s.text) && info.operands.some((o) => o.word.dynamic)) s.text = s.text.replace(/(と(?:表示|出力)する|の形式で[^。（]*表示する)/, (m) => `${m}（${onlyTicks(info.operands) ? 'バッククォートの中は、そのコマンドの出力' : signs(info.operands) || '$ の部分は、値'}に置き換わる）`);
    if (!ctx.script && /^(?:echo|printf|print)$/.test(info.name)) s.text = withMarks(info, s.text);
    if (!ctx.script) { const w = laterRun(node, info); if (w) s.text = /）$/.test(s.text) ? s.text.replace(/）$/, `。${w}）`) : `${s.text}（${w}）`; }
    // echo {1..100} x は、「の 100 個」を付けずに、ほかの引数と同じように空白で並べて書く
    if (!ctx.script && /^(?:echo|print)$/.test(info.name)) for (const o of info.operands) if (o.word.run) {
      const list = `${o.word.run.first.map(shown).join(' ')} … ${shown(o.word.run.last)}`;
      s.text = s.text.replace(runText(o.word.run), () => list).replace(`${list}と`, () => `${list} と`);
      if (info.operands.length === 1) s.text += `（${runText({ ...o.word.run, first: [], last: null }).replace(/^ の ?/, '')}）`;
    }
    // どれになっても、することが同じなら、分けずに書く
    if (info.alias && info.alias.many) {
      const all = s.kids.map((k) => k.kids);
      const text = (/** @type {Step[]} */ l) => JSON.stringify(l.map(function go(k) { return [k.link, k.text, k.kids.map(go)]; }));
      if (all[0].length === 1 && all.every((k) => text(k) === text(all[0]))) { s.text = s.text.replace(base, () => all[0][0].text); s.kids = all[0][0].kids; return s; }
      // ls が ls --color に、local が typeset になるかもしれないだけなら、付いていないときの文に、但し書きを付ける
      const [on, off] = info.nested;
      const first = off && off.type === 'command' && info.nested.length === 2 && on.ast.items.length === 1 && on.ast.items[0].node.cmds.length === 1 ? on.ast.items[0].node.cmds[0] : null;
      const to = first && first.type === 'simple' && infoOf(ctx, first).spec;
      if (to && off.info.spec && all[1].length === 1 && (to === off.info.spec || to.cat === 'shell' && off.info.spec.cat === 'shell')) {
        s.text = `${s.text.replace(base, () => all[1][0].text)}（上の行の alias が効いていれば、${C(on.source.trim())} に置き換わる）`;
        s.kids = all[1][0].kids;
      }
      return s;
    }
    const note = dead ? '' : info.nested.map((n) => expandNote(info, n)).filter(Boolean)[0];
    // 値を書いたときは、いつ置き換わるかまでは書かない
    const known = /^(\u0001[^\u0002]*\u0002) は、先に/.exec(note || '');
    if (note && !(known && s.kids.some((k) => k.text.includes(`${known[1]} は \u0001`) || k.text.includes(`${known[1]} の値によって`)))) s.text += `（${note}）`;
    // 「管理者として、次のコマンドを実行する」は、中のコマンドが 1 つなら、1 つの文にまとめる
    const one = s.kids.length === 1 && info.nested.length === 1 && (info.nested[0].type === 'command' || info.nested[0].type === 'script' && !info.alias && info.nested[0].ast.items.length === 1) && !/^(?:xargs|find|parallel|fd|fdfind)$/.test(info.name) ? s.kids[0] : null;
    if (one && /(^|、)次のコマンドを実行する(?!よう)/.test(s.text)) {
      s.text = s.text.replace(/(^|、)次のコマンドを実行する/, (_, a) => `${a}${one.text}`);
      s.kids = one.kids;
    }
    // x=$(コマンド) では、中のコマンドがすることも見せる
    if (info.alias) return s;
    const own = !info.nameWord ? node.assigns : /^(?:local|export|readonly|declare|typeset)$/.test(info.name) ? node.words.slice(1) : [];
    const show = (c) => s.kids.push(...subSteps(ctx, c));
    for (const w of own) for (const c of innerCommands(w.parts)) show(c);
    // kill $(lsof -t -i:8080) や diff <(a) <(b) では、値を作るコマンドがすることも見せる。
    // sudo などの中にあるものは、中のコマンドの文に付ける
    if (info.nameWord && !own.length) for (const w of dead ? node.words : ownWords(info, node)) for (const c of innerCommands(w.parts, true)) {
      // cd "$(dirname "$0")" のように、もう文に書いてあるものは、繰り返さない。図では、入れ子の中の簡単なものも省く
      const said = calls(ctx, c) || plain(ctx, c.body) && (ctx.script && ctx.subs || !s.text.includes((ctx.detached ? ctx.source : ctx.src).slice(c.body.start, c.body.end).trim()));
      // eval の中身として見せたものは、繰り返さない
      if (c.type === 'procsub' || !said && !(info.name === 'eval' && info.nested.length && !(/** @type {any} */ (info)).evaled)) show(c);
    }
    for (const r of node.redirs) if (r.target) for (const c of [...innerCommands(r.target.parts, true).filter((x) => x.type === 'procsub'), ...innerCommands((r.body && r.body.inner) || [])]) show(c);
    if (!dead && !info.alias && !info.nested.length) s.kids.push(...heardSteps(ctx, node));
    return s;
  }

  // ---------- 入口 ----------

  // crontab の、名前 = 値 の行
  /** @param {{ name: string, value: string }} s */
  function cronSetText(s) {
    const v = C(s.value);
    if (s.name === 'MAILTO') return s.value ? `このあとの作業が何かを出力したら、${v} にメールで送る` : 'このあとの作業が何かを出力しても、メールで送らない';
    if (s.name === 'SHELL') return `このあとの作業を、シェル ${v} で動かす`;
    if (s.name === 'PATH') return `このあとの作業で、コマンドを探す場所を ${v} にする`;
    if (s.name === 'CRON_TZ' || s.name === 'TZ') return `このあとの作業の${s.name === 'TZ' ? '中で使う' : '時刻を決める'}タイムゾーンを ${v} にする`;
    return `このあとの作業に、環境変数 ${C(s.name)} を ${s.value ? v : '空'} にして渡す`;
  }
  // /etc/crontab や /etc/cron.d の行には、時刻とコマンドの間に、動かすユーザーの名前を書く
  const CRON_USER = /^(?:root|www-data|nobody|postgres|mysql|mongodb|redis|apache|nginx|httpd|tomcat|jenkins|ubuntu|ec2-user|centos|debian|rocky|vagrant|admin|daemon|logcheck|munin|nagios|zabbix|prometheus|rabbitmq|elasticsearch|gitlab|clamav|amavis|smmsp|ntp|chrony|messagebus|systemd-timesync)$/;
  /** @param {string} rest @param {boolean} head @returns {string} */
  function cronUser(rest, head) {
    const m = /^([a-z_][a-z0-9_-]*\$?)\s+\S/.exec(rest);
    return m && (CRON_USER.test(m[1]) || (head && !root.CommandDict.get(m[1]))) ? m[1] : '';
  }
  // crontab の中身を 1 行ずつ読む。all が偽なら、cron の行が 1 つもないときと、ほかの行が混ざっているときに null を返す
  /** @param {string} src @param {boolean} [all] @returns {any[] | null} */
  function crontabLines(src, all = false) {
    const out = [];
    // /etc/crontab のはじめのコメントにある、「dow user command」の見出し
    const head = /^\s*#.*\buser(?:-name)?\s+command/im.test(src);
    // SHELL=/bin/zsh と書いてあれば、コマンドは zsh で動く
    const zsh = /^\s*SHELL\s*=\s*\S*\bzsh\s*$/m.test(src);
    let at = 0;
    for (const line of src.split('\n')) {
      const cron = root.CronText.parseLine(line);
      /** @type {any} */
      const item = { start: at, cron };
      const user = cron && cronUser(line.slice(cron.cmdStart), head);
      if (user) {
        cron.user = { name: user, start: cron.cmdStart, end: cron.cmdStart + user.length };
        cron.cmdStart += /^\S+\s+/.exec(line.slice(cron.cmdStart))[0].length;
      }
      if (cron) cron.text = line.trim();
      if (cron) { if (cron.cmdStart < line.length) Object.assign(item, parse(line.slice(cron.cmdStart), at + cron.cmdStart, zsh)); } else if (line.trim()) {
        // cron の表の中に書けるのはほかにコメントと変数だけ
        const set = /^\s*([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/.exec(line);
        if (!set && !/^\s*#/.test(line) && !all) return null;
        // cron の変数の行は、= の前後に空白を書ける。シェルのように $ などは置き換わらない
        if (set && root.FedRun.setCron(line)) item.lone = true;
        if (set) item.set = { name: set[1], value: set[2].replace(/^(["'])(.*)\1$/, '$2'), start: at + line.search(/\S/), end: at + line.trimEnd().length };
        else if (/^\s*#/.test(line)) Object.assign(item, parse(line, at, false));
        else item.errors = [{ message: `${C(line.trim())} は、cron の行として読めません。先頭に、分、時、日、月、曜日の 5 つを空白で区切って書きます`, start: at + line.search(/\S/), end: at + line.trimEnd().length, incomplete: false }];
      }
      out.push(item);
      at += line.length + 1;
    }
    // 間違いのある行だけなら、時刻のほかの部分（コマンドがあるか）でも cron の行らしいかを見てある
    return all || out.some((x) => x.cron || x.lone) ? out : null;
  }

  // cron の設定に書く行だけの文字列か。シェルに打つコマンドではないので、画面では別のタブに分ける
  /** @param {string} src */
  const looksCron = (src) => (/^\s*[\d*@~?]/m.test(src) || src.split('\n').some((l) => root.FedRun.setCron(l))) && Boolean(crontabLines(src));

  // cron は cron の設定に書く行を読むとき。script はスクリプトを丸ごと読むとき。funcs にはほかのスクリプトで作った関数の名前を渡す
  // aliases は登録したエイリアス。スクリプトの中では働かないので、script と一緒には渡さない
  // zsh を true にすると zsh、false にすると bash の書き方として読む。渡さなければ、中身から決める
  /** @param {string} src @param {ExplainOptions} [options] @returns {Explained} */
  function explain(src, options = {}) {
    try {
      return explainAll(src, options);
    } catch (e) {
      // 入れ子が何千段もあると、読む処理の呼び出しが深くなりすぎて止まる
      if (!(e instanceof RangeError)) throw e;
      return { ...explainAll('', options), src, errors: [{ message: TOO_DEEP, start: 0, end: 0, incomplete: false }] };
    }
  }
  const TOO_DEEP = '入れ子が深すぎるので、読めませんでした。いくつかに分けて入れてください';
  /** @param {string} src @param {ExplainOptions} options @returns {Explained} */
  function explainAll(src, options) {
    const table = options.cron ? crontabLines(src, true) : null;
    let top = table ? null : parse(src, 0, options.zsh === undefined ? null : options.zsh);
    // 打ちかけの「ls \」は、次の行に続く。その前までを説明し、まだ続くことを知らせる
    if (top && top.goesOn && !options.script && !options.feeds) {
      const end = src.length;
      top = parse(src.slice(0, end - 1), 0, options.zsh === undefined ? null : options.zsh);
      if (!top.errors.length) top.errors.push({ message: '終わりの \\ は、次の行に続ける印です。続きがありません', start: end - 1, end, incomplete: true });
    }
    // 中の文字列や $( ) も、同じシェルの書き方として読む
    const zsh = Boolean(top ? top.zsh : table && table.some((x) => x.set && x.set.name === 'SHELL' && /\bzsh$/.test(x.set.value)));
    return root.ShellParse.within(zsh, () => {
      const now = explainTree(src, options, table, top, zsh);
      const tell = /** @type {any} */ ({});
      for (const [k, fn] of Object.entries(now.tell)) tell[k] = (/** @type {any[]} */ ...args) => root.ShellParse.within(zsh, () => /** @type {any} */ (fn)(...args));
      return { ...now, tell };
    });
  }
  /** @param {string} src @param {ExplainOptions} options @param {any[] | null} table @param {ShellParsed | null} top @param {boolean} zsh @returns {Explained} */
  function explainTree(src, { script = false, funcs = [], aliases, feeds = 0 }, table, top, zsh) {
    /** @type {any} */
    const ctx = { zsh, src, script, detached: false, funcs: new Map(funcs), trimmed: new Map(), feeds };
    const parsed = table || [{ start: 0, .../** @type {ShellParsed} */ (top) }];
    const errors = parsed.flatMap((x) => x.errors || []);
    const comments = parsed.flatMap((x) => x.comments || []);
    const keywords = parsed.flatMap((x) => x.keywords || []);
    const asts = parsed.map((x) => x.ast).filter(Boolean);
    // 同じ入力の中で作った関数はコマンドより先に使われる
    root.CommandList.functionsOf(asts, ctx.funcs);
    // エイリアスは、中身に置き換えて読む
    Object.assign(ctx, root.AliasScope.reader(asts, src, ctx.funcs, aliases));
    const commands = root.CommandList.collect(asts, { infoOf: ctx.infoOf, infos: ctx.infos, funcs: ctx.funcs, noAlias: aliases ? ctx.noAlias : null });
    for (const c of commands) for (const n of c.info.nested) if (n.type === 'script') for (const e of n.errors) if (!n.detached) errors.push(e);
    const blocks = root.CommandList.brokenBlocks(asts, src);
    // 1 行目に bash や sh と書いてあるスクリプトでは、setopt などの zsh だけのコマンドは動かない（print は、同じ名前のプログラムがあることがある）
    if (!zsh && /^#!.*\b(?:ba|da)?sh\b/.test(src)) {
      const split = root.CommandDanger.shellSplit(asts, src);
      for (const c of commands) if (c.info.spec && c.info.spec.zsh && !c.info.func && !c.info.alias && !c.detached && c.info.name !== 'print' && !split(c.node.start) && !new RegExp(`(?:type|command -v|hash) ${c.info.name}\\b`).test(src)) c.info.foreign = true;
    }
    // 変数の値と、番号のつながり。要約と注意で、同じものを使う
    /** @type {any} */
    let known = null;
    const values = () => known || (known = root.VarValues.of(asts, commands));
    root.CommandList.settle(commands, blocks, values);
    ctx.values = values;
    ctx.locks = /\breadonly\b|\b(?:declare|typeset|local)\s+-\w*r/.test(src);
    const places = new Map(commands.map((c) => [c.node, c]));
    ctx.found = (/** @type {any} */ n) => places.get(n) || null;
    ctx.sourced = commands.some((c) => c.info.name === 'source' || c.info.name === '.');
    ctx.unread = root.CommandList.unreadOf(commands, values);
    root.CommandList.runsOf({ asts, src, commands, values, infoOf: ctx.infoOf });
    const steps = [];
    const rows = [];
    for (const x of /** @type {any[]} */ (parsed)) {
      if (x.set) {
        const text = `${cronSetText(x.set)}${x.lone ? `。${C('=')} のあとの全部が値になるので、後ろに書いたコマンドは動かない` : ''}`;
        steps.push(step(ctx, x.set, text, []));
        rows.push(row(ctx, x.set.start, x.set.end, `${text}（cron の書き方）`, { kind: 'cron' }));
        continue;
      }
      if (x.cron && x.cron.bad) {
        const c = x.cron;
        steps.push(step(ctx, { start: x.start + c.start, end: x.ast ? x.ast.end : x.start + c.end }, c.six === undefined ? { refused: '時刻の書き方に誤りがあるので、このままでは動かない。直したときは、次を実行する', never: `${NEVERS}。直したときは、次を実行する`, part: '範囲の始まりが終わりより大きい所は、どの時刻にも当てはまらない。残りの所に当てはまるときに、次を実行する', unsure: '時刻の書き方が、cron の種類によっては使えない。使えるときは、次を実行する' }[/** @type {'never'} */ (c.how)] : `時刻の欄が 6 つあるので、cron では正しく動かない${c.six ? `（秒から書く形として読むと、${c.six}）` : ''}`, x.ast ? scriptSteps(ctx, x.ast) : []));
        rows.push(row(ctx, x.start + c.badSpan.start, x.start + c.badSpan.end, c.bad, { kind: 'unknown' }));
        errors.push({ message: c.bad, start: x.start + c.badSpan.start, end: x.start + c.badSpan.end, incomplete: false });
        if (x.ast) pour(rows, scriptRows(ctx, x.ast));
        continue;
      }
      if (x.cron) {
        const c = x.cron;
        steps.push(step(ctx, { start: x.start + c.start, end: x.ast ? x.ast.end : x.start + c.end }, `${c.when}に、${x.ast ? `${c.user ? `ユーザー ${C(c.user.name)} として、` : ''}次を実行する` : '（コマンドがまだありません）'}`.replace(/(ごと|のどちらか|分)に、/, '$1に、'), x.ast ? scriptSteps(ctx, x.ast) : []));
        rows.push(row(ctx, x.start + c.start, x.start + c.end, `${c.when}に動かす（cron の書き方）`, { kind: 'cron', kids: c.spans.map((s) => row(ctx, x.start + s.start, x.start + s.end, s.name, { kind: 'arg' })) }));
        if (c.user) rows.push(row(ctx, x.start + c.user.start, x.start + c.user.end, `ユーザー ${C(c.user.name)} として動かす（/etc/crontab と /etc/cron.d の書き方。${C('crontab -e')} で開く表には書かない）`, { kind: 'cron' }));
      } else if (x.ast) pour(steps, scriptSteps(ctx, x.ast));
      if (x.ast) pour(rows, scriptRows(ctx, x.ast));
    }
    for (const c of comments) rows.push(row(ctx, c.start, c.end, 'コメント（何も実行しない）', { kind: 'comment' }));
    rows.sort((a, b) => a.start - b.start);
    // 受け取った文字を読んだときの注意は、もとの入力の注意として出ている
    const warnings = root.CommandDanger && !feeds ? root.CommandDanger.check({ src, asts, values, cron: table, commands, blocks, script, aliases, zsh, infoOf: ctx.infoOf }) : [];
    // sh -c '…' の中のコマンド置換も入れる
    const subs = /`|[$<>]\(/.test(src) ? subRanges(src, [...asts, ...commands.flatMap((c) => (c.detached ? [] : c.info.nested.filter((n) => n.type === 'script' && !n.detached).map((n) => n.ast)))]) : [];
    const leaves = /\b(?:exit|return|break|continue|exec)\b/.test(src);
    // flow.js がスクリプトの流れの図を作るときに使う
    const tell = {
      // inside は、( ) の中などの、別のシェルで動く所か
      steps: (p, inside = '') => pipelineSteps({ ...ctx, inside }, p),
      node: (node, env = {}) => nodeStep(ctx, node, env).text,
      cond: (sc) => condText(ctx, sc),
      inside: (words) => wordSteps(ctx, words),
      value: (w) => (innerCommands(w.parts).length && saidValue(w)) || C(w.text),
      insideCond: (sc) => wordSteps(ctx, condWords(sc)),
      test: (node) => checkText(ctx, node),
      always: (sc) => fixedCond(ctx, sc),
      info: (node) => infoOf(ctx, node),
      // exit や return のあとの、動くことのない所か
      past: (node) => leaves && ctx.values().away(node),
      // 波括弧を広げずに、書いたままの形で読んだもの
      raw: (node) => infoOf(ctx, node).raw || infoOf(ctx, node),
      redirs: (node) => redirSummary(node),
      param: (p) => varText(p, true),
    };
    // 「組み立てる」の欄で書き換えるときに使う、書いたままの形で読んだもの
    const forms = commands.map((c) => (c.info.raw ? { ...c, info: c.info.raw } : c));
    return { tell, forms, src, zsh, zshOnly: Boolean(top && top.zshOnly), asts, cron: table ? table.filter((x) => x.cron).map((x) => x.cron) : null, errors, comments, keywords, steps, rows, commands, warnings, subs };
  }

  root.CommandExplain = { explain, meant, early, fieldName, plainText, fullText, sideText, UNARY, BINARY, opText, nextName, looksCron, tidy, TOO_DEEP };
})(typeof window !== 'undefined' ? window : globalThis);
