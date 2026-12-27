/* zsh だけの書き方（変数の指定、ファイル名の条件）を、日本語の説明にする。構文を分けるのは shell-parse.js */
(function (root) {
  'use strict';

  const { C } = root.CommandValues;

  // ---------- 変数 ----------

  // zsh だけの、はじめから中身の決まっている変数
  /** @type {Record<string, string>} */
  const VARS = {
    path: 'コマンドを探す場所の一覧（配列）', fpath: '関数を探す場所の一覧（配列）', cdpath: 'cd で移る先を探す場所の一覧（配列）', manpath: 'マニュアルを探す場所の一覧（配列）',
    argv: '受け取った引数のすべて', ARGC: '受け取った引数の数', status: '直前のコマンドの終了コード（0 なら成功）', pipestatus: '直前のパイプの、それぞれの終了コード',
    commands: '使えるコマンドの名前と場所の一覧', functions: '関数の名前と中身の一覧', aliases: 'エイリアスの名前と中身の一覧', options: 'zsh の設定の一覧', parameters: '変数の名前と種類の一覧', history: '前に打ったコマンドの一覧',
    match: '最後に合ったパターンの、( ) の部分の一覧', MATCH: '最後に合った部分', mbegin: '( ) に合った部分の始まりの位置', mend: '( ) に合った部分の終わりの位置',
    ZDOTDIR: '.zshrc などの設定ファイルを置く場所', ZSH_VERSION: 'zsh の版', ZSH_NAME: 'zsh を動かしたときの名前', HISTFILE: 'コマンドの履歴を残すファイル', HISTSIZE: '覚えておく履歴の数', SAVEHIST: 'ファイルに残す履歴の数',
    PROMPT: 'プロンプト（コマンドを待つ行の頭に出す文字）', RPROMPT: '行の右端に出すプロンプト', PS1: 'プロンプト（コマンドを待つ行の頭に出す文字）', EPOCHSECONDS: '今の時刻（1970 年からの秒数）', BUFFER: '入力中の行の中身', LBUFFER: '入力中の行の、カーソルより左', RBUFFER: '入力中の行の、カーソルより右', CURSOR: 'カーソルの位置', WIDGET: '動いている編集の操作（ウィジェット）の名前', words: '入力中のコマンドの、語の一覧', CURRENT: '入力中の語が何番目か',
    HOST: 'このマシンの名前', USERNAME: '自分のユーザー名', TTY: '今の端末',
  };
  // $commands[git] のように、名前で引くと中身の決まっているもの
  /** @type {Record<string, [string, string]>} */
  const TABLES = { commands: ['コマンド', 'の場所'], functions: ['関数', 'の中身'], aliases: ['エイリアス', 'の中身'], options: ['設定', 'が on か off か'], widgets: ['編集の操作（ウィジェット）', 'の種類'], parameters: ['変数', 'の種類'] };

  // して、した の組。並べて 1 つの文にする
  /** @type {Record<string, [string, string]>} */
  const FLAGS = {
    U: ['すべて大文字にして', 'すべて大文字にした'], L: ['すべて小文字にして', 'すべて小文字にした'], C: ['単語の最初の文字を大文字にして', '単語の最初の文字を大文字にした'],
    f: ['1 行ずつに分けて', '1 行ずつに分けた'], F: ['改行でつないで', '改行でつないだ'], 0: ['ヌル文字で区切って分けて', 'ヌル文字で区切って分けた'], z: ['シェルの読み方で語に分けて', 'シェルの読み方で語に分けた'],
    o: ['小さい順に並べ替えて', '小さい順に並べ替えた'], O: ['大きい順に並べ替えて', '大きい順に並べ替えた'], u: ['重複を除いて', '重複を除いた'],
    Q: ['引用符を外して', '引用符を外した'], P: ['そこに書いてある名前の変数の値に置き換えて', 'そこに書いてある名前の変数の値に置き換えた'], e: ['中の変数やコマンド置換も置き換えて', '中の変数やコマンド置換も置き換えた'], '%': ['プロンプトの書き方（%n など）を置き換えて', 'プロンプトの書き方（%n など）を置き換えた'],
    V: ['見えない文字を見える形にして', '見えない文字を見える形にした'], b: ['記号を、パターンではなく普通の文字として扱えるようにして', '記号を、パターンではなく普通の文字として扱えるようにした'], D: ['ホームディレクトリなどを ~ の形に縮めて', 'ホームディレクトリなどを ~ の形に縮めた'], '~': ['中の * などを、パターンとして扱うようにして', '中の * などを、パターンとして扱うようにした'], M: ['合う所だけを残すようにして', '合う所だけを残した'],
  };
  /** @type {Record<string, [string, string]>} */
  const MARKS = { '=': ['空白で分けて', '空白で分けた'], '~': ['中の * などを、パターンとして扱うようにして', '中の * などを、パターンとして扱うようにした'], '^': ['前後に書いた文字を、要素の 1 つずつに付けて', '前後に書いた文字を、要素の 1 つずつに付けた'] };
  // $x:t などの、: のあとの文字
  /** @type {Record<string, [string, string]>} */
  const MODS = {
    h: ['ディレクトリの部分だけにして', 'ディレクトリの部分だけにした'], t: ['ファイル名の部分だけにして', 'ファイル名の部分だけにした'], r: ['拡張子を除いて', '拡張子を除いた'], e: ['拡張子だけにして', '拡張子だけにした'],
    l: ['小文字にして', '小文字にした'], u: ['大文字にして', '大文字にした'], a: ['絶対パスにして', '絶対パスにした'], A: ['リンクをたどった絶対パスにして', 'リンクをたどった絶対パスにした'], P: ['リンクをたどった絶対パスにして', 'リンクをたどった絶対パスにした'],
    q: ['記号の前に \\ を付けて', '記号の前に \\ を付けた'], Q: ['引用符を外して', '引用符を外した'], x: ['語ごとに引用符を付けて', '語ごとに引用符を付けた'], c: ['コマンドの場所に置き換えて', 'コマンドの場所に置き換えた'],
  };
  /** @param {string} s @returns {[string, string][] | null} */
  function modifiers(s) {
    /** @type {[string, string][]} */
    const out = [];
    let rest = s;
    while (rest) {
      const m = /^:(?:(g?)s([/,|#%@])((?:\\.|(?!\2).)*)\2((?:\\.|(?!\2).)*)\2?|([a-zA-Z])(\d*))/.exec(rest);
      if (!m) return null;
      if (m[2]) { const how = `${m[1] ? 'すべての' : '最初の'} ${C(m[3])} を ${m[4] ? `${C(m[4])} に` : ''}`; out.push(m[4] ? [`${how}置き換えて`, `${how}置き換えた`] : [`${how}消して`, `${how}消した`]); } else if (MODS[m[5]]) out.push(m[6] && /[ht]/.test(m[5]) ? [`${m[5] === 'h' ? '先頭' : '終わり'}から ${m[6]} つ分のパスにして`, `${m[5] === 'h' ? '先頭' : '終わり'}から ${m[6]} つ分のパスにした`] : MODS[m[5]]); else return null;
      rest = rest.slice(m[0].length);
    }
    return out;
  }
  // 1 行の区切りなど、見えない文字は言葉で書く
  /** @param {string} s */
  const sign = (s) => (s === '' ? '空の文字' : s === ' ' ? '空白' : s === '\\n' ? '改行' : s === '\\t' ? 'タブ' : s === '\\0' ? 'ヌル文字' : C(s));
  /** @param {string} flags @returns {{ verbs: [string, string][], keys: string, unknown: string, type: boolean }} */
  function readFlags(flags) {
    /** @type {[string, string][]} */
    const verbs = [];
    let unknown = '';
    const has = (/** @type {string} */ c) => flags.replace(/[sjlrZgI_](.)[^]*?\1/g, '').includes(c);
    const sortBy = has('n') || has('-') ? '数として' : has('i') ? '大文字と小文字を区別せずに' : '';
    for (let rest = flags, m; rest; rest = rest.slice(m[0].length)) {
      if ((m = /^([sj])(.)([^]*?)\2/.exec(rest))) verbs.push(m[1] === 's' ? (m[3] === '' ? ['1 文字ずつに分けて', '1 文字ずつに分けた'] : [`${sign(m[3])}で区切って分けて`, `${sign(m[3])}で区切って分けた`]) : [m[3] === '' ? '間に何も入れずにつないで' : `${sign(m[3])}でつないで`, m[3] === '' ? '間に何も入れずにつないだ' : `${sign(m[3])}でつないだ`]);
      else if ((m = /^([lr])(.)([^]*?)\2(?:\2([^]*?)\2)?(?:\2([^]*?)\2)?/.exec(rest))) { const t = `${m[1] === 'l' ? '左' : '右'}を${m[4] ? `${sign(m[4])}で` : '空白で'}埋めて、${m[3]} 文字に`; verbs.push([`${t}そろえて`, `${t}そろえた`]); } else if ((m = /^q+-?|^q\+/.exec(rest))) { const t = m[0] === 'q' ? '記号の前に \\ を付けて' : `${{ qq: `シングルクォート ${C("'")}`, qqq: `ダブルクォート ${C('"')}`, qqqq: C("$'…'") }[m[0]] || '必要なら引用符'}で囲んで`; verbs.push([t, m[0] === 'q' ? '記号の前に \\ を付けた' : t.replace(/囲んで$/, '囲んだ')]); } else if ((m = /^[Oo]a/.exec(rest))) { if (m[0] === 'Oa') verbs.push(['逆の順にして', '逆の順にした']); } else if ((m = /^[oO]/.exec(rest))) verbs.push([sortBy + FLAGS[m[0]][0], sortBy + FLAGS[m[0]][1]]);
      else if ((m = /^(?:[Zg_I](.)[^]*?\1|[@kvtnip#SBENRAcwWXm-])/.exec(rest))) { if (m[0][0] === 'Z') verbs.push(FLAGS.z); } else { m = [rest[0]]; if (FLAGS[rest[0]]) verbs.push(FLAGS[rest[0]]); else unknown += rest[0]; }
    }
    const keys = has('k') && has('v') ? 'kv' : has('k') ? 'k' : has('v') ? 'v' : '';
    return { verbs, keys, unknown, type: has('t') };
  }

  // [ ] の中身の説明。array は、配列の呼び名
  /** @param {string} inner @param {string} array */
  function indexText(inner, array) {
    let m;
    if (/^[@*]$/.test(inner)) return `${array}のすべての要素`;
    if (inner === '-1') return `${array}の最後の要素（文字列なら、最後の文字）`;
    if ((m = /^(-?\d+)$/.exec(inner))) return Number(inner) < 0 ? `${array}の後ろから ${-Number(inner)} 番目の要素` : `${array}の ${inner} 番目の要素（文字列なら、${inner} 文字目）`;
    if ((m = /^(-?\d+),(-?\d+)$/.exec(inner))) { const at = (/** @type {string} */ x, /** @type {boolean} */ to) => (Number(x) >= 0 ? `${x} 番目` : x === '-1' && to ? '最後' : `後ろから ${-Number(x)} 番目`); return `${array}の ${at(m[1], false)}から${at(m[2], true)}までの要素（文字列なら、その範囲の文字）`; }
    if ((m = /^\(([a-zA-Z]+)\)([^]*)$/.exec(inner))) {
      const v = C(m[2]);
      if (m[1].includes('w')) return `${array}の ${m[2]} 番目の単語`;
      if (m[1].includes('f')) return `${array}の ${m[2]} 行目`;
      const e = m[1].includes('e') ? 'と同じ' : 'に合う';
      if (/r/.test(m[1])) return `${array}の中で、${v} ${e}最初の要素`;
      if (/R/.test(m[1])) return `${array}の中で、${v} ${e}最後の要素（名前で引く配列なら、合うものすべて）`;
      if (/i/.test(m[1])) return `${array}の中で、${v} ${e}最初の要素の番号`;
      if (/I/.test(m[1])) return `${array}の中で、${v} ${e}最後の要素の番号（なければ 0）`;
      if (/[kK]/.test(m[1])) return `${array}の中で、名前が ${v} ${e}要素`;
    }
    return `${array}の ${C(inner)} の要素`;
  }

  // もとになる値と、それをどう変えるかに分ける。bash と同じ書き方なら null
  /** @typedef {{ target: string, ops: [string, string][], tail: string, whole?: string }} Read */
  /** @param {any} p @param {(p: any, quoted?: boolean) => string} plain @param {boolean} [inner] 外側の ${ } の中のとき @returns {Read | null} */
  function read(p, plain, inner = false) {
    const { flags, marks, nested } = p.z || { flags: '', marks: '', nested: null };
    const n = p.name;
    const { verbs, keys, unknown, type } = readFlags(flags);
    const index = p.index ? p.index.slice(1, -1) : '';
    const known = Object.prototype.hasOwnProperty.call(VARS, n) ? VARS[n] : '';
    const table = Object.prototype.hasOwnProperty.call(TABLES, n) ? TABLES[n] : null;
    const done = (/** @type {string} */ whole) => ({ target: '', ops: [], tail: '', whole });
    if (marks.includes('+')) return done(index && table ? `${table[0]} ${C(index)} があれば 1、なければ 0` : index ? `配列 ${C(n)} に ${C(index)} があれば 1、なければ 0` : `変数 ${C(n)} が決まっていれば 1、なければ 0`);
    const mods = /^:[a-zA-Z]/.test(p.rest) ? modifiers(p.rest) : null;
    if (!inner && !nested && !known && !flags && !marks && !index && !mods && n && !/^:[#|*^]/.test(p.rest) && !(p.prefix === '#' && /^[A-Za-z_]/.test(n))) return null;
    // もとになる値
    let target;
    /** @type {[string, string][]} */
    let ops = [];
    let tail = '';
    if (nested && nested.type === 'param') {
      const r = /** @type {Read} */ (read(nested, plain, true));
      if (r.whole) target = r.whole; else ({ target, ops, tail } = r);
    } else if (nested) target = nested.type === 'command' ? '中のコマンドの出力' : '中の計算の結果';
    else if (!n && p.rest.startsWith(':-')) target = p.rest.length > 2 ? `文字列 ${C(p.rest.slice(2))}` : '空の文字';
    else if (!n || n[0] === '"') target = n ? `文字列 ${C(n)}` : '空の文字';
    else if (keys && !index) target = `名前で引く配列 ${C(n)} の${keys === 'kv' ? '、名前と値' : keys === 'k' ? '名前の一覧' : '値の一覧'}`;
    else if (index) target = table && !/^\(|^[@*]$/.test(index) ? `${table[0]} ${C(index)} ${table[1]}` : indexText(index, `配列 ${C(n)} `);
    else target = known ? `${known.replace(/（配列）$/, '')}（変数 ${C(n)}）` : plain({ ...p, prefix: '', index: '', rest: '', z: null });
    if (nested && index) { target = indexText(index, finish({ target, ops, tail })); ops = []; tail = ''; }
    if (type) return done(`${finish({ target, ops, tail }).replace(/の値$/, '')}の種類（文字列、配列など）`);
    if (p.prefix === '#') return done(`${finish({ target, ops, tail }).replace(/^変数 (.*) の値$/, '$1 ')}の要素の数（文字列なら、文字数）`);
    // 後ろに書いた、変え方
    const { rest } = p;
    let m;
    let only = false;
    if (mods) ops = [...ops, ...mods];
    else if ((m = /^:#([^]*)$/.exec(rest))) { only = flags.includes('M'); ops = [...ops, only ? [`${C(m[1])} に合う要素だけを残して`, `${C(m[1])} に合う要素だけを残した`] : [`${C(m[1])} に合う要素を除いて`, `${C(m[1])} に合う要素を除いた`]]; } else if ((m = /^:([|*])(\w+)$/.exec(rest))) ops = [...ops, m[1] === '|' ? [`配列 ${C(m[2])} にある要素を除いて`, `配列 ${C(m[2])} にある要素を除いた`] : [`配列 ${C(m[2])} にもある要素だけを残して`, `配列 ${C(m[2])} にもある要素だけを残した`]];
    else if ((m = /^:\^\^?(\w+)$/.exec(rest))) ops = [...ops, [`配列 ${C(m[1])} の要素と 1 つずつ交互に並べて`, `配列 ${C(m[1])} の要素と 1 つずつ交互に並べた`]];
    else if (rest && (n || nested)) {
      // bash と同じ変え方は、その説明から、もとの値と「もの」を外して使う
      const said = plain({ type: 'param', name: MARK, prefix: '', index: '', rest, z: null }).replace(`変数 ${C(MARK)} の値`, MARK);
      if ((m = new RegExp(`^${MARK}(?:から|の中の|を|の)、([^]*?た)もの(?:（.*）)?$`).exec(said))) ops = [...ops, [m[1].replace(/た$/, 'て'), m[1]]];
      else if (said.startsWith(MARK)) tail += said.slice(1);
    }
    for (const c of marks) if (MARKS[c]) verbs.push(MARKS[c]);
    ops = [...ops, ...verbs.filter((v) => !(v === FLAGS.M && only))];
    if (unknown) tail += `（指定 ${C(unknown)} の説明はまだありません）`;
    return { target, ops, tail };
  }
  const MARK = '\u0003';
  /** @param {Read} r */
  const finish = ({ target, ops, tail, whole }) => whole || `${target}${ops.length ? `（${[...ops.slice(0, -1).map((x) => x[0]), ops[ops.length - 1][1]].join('、')}もの）` : ''}${tail}`;
  // zsh の変数の書き方の説明。plain は、bash と同じ書き方の説明を作る関数。bash と同じ書き方なら空を返す
  /** @param {any} p @param {(p: any, quoted?: boolean) => string} plain @returns {string} */
  function param(p, plain) {
    const r = read(p, plain);
    return r ? finish(r) : '';
  }

  // ---------- ファイル名の条件 ----------

  /** @type {Record<string, string>} */
  const KINDS = { '.': '普通のファイル', '/': 'ディレクトリ', '@': 'シンボリックリンク', '=': 'ソケット', p: '名前付きパイプ', '*': '実行できるファイル', '%': 'デバイス', r: '持ち主が読めるもの', w: '持ち主が書き込めるもの', x: '持ち主が実行できるもの', R: '誰でも読めるもの', W: '誰でも書き込めるもの', X: '誰でも実行できるもの', A: 'グループが読めるもの', I: 'グループが書き込めるもの', E: 'グループが実行できるもの', U: '持ち主が自分のもの', G: 'グループが自分のグループのもの', F: '中身のあるディレクトリ', s: 'setuid の付いたもの', S: 'setgid の付いたもの', t: 'スティッキービットの付いたもの' };
  /** @type {Record<string, string>} */
  const ORDERS = { on: '名前の順', On: '名前の逆の順', oL: '小さい順', OL: '大きい順', om: '更新が新しい順', Om: '更新が古い順', oa: '読んだのが新しい順', Oa: '読んだのが古い順', oc: '情報を変えたのが新しい順', Oc: '情報を変えたのが古い順', od: '深いディレクトリの中のものから先に', Od: '浅いディレクトリの中のものから先に', ol: 'リンクの数が少ない順', Ol: 'リンクの数が多い順', oN: '並べ替えずに、見つけた順' };
  const UNITS = { s: '秒', m: '分', h: '時間', d: '日', w: '週間', M: 'か月' };
  /** @param {string} q @returns {string} *(.om[1]) の ( ) の中の説明 */
  function quals(q) {
    /** @type {string[][]} */
    const any = [[]];
    const order = [];
    const pick = [];
    const more = [];
    let not = false;
    let link = false;
    const add = (/** @type {string} */ t) => { any[any.length - 1].push(not ? `${t}ではないもの`.replace(/ものではないもの$/, 'ものを除いた残り') : t); };
    for (let rest = q, m; rest; rest = rest.slice(m[0].length)) {
      if ((m = /^\^/.exec(rest))) not = !not;
      else if ((m = /^-/.exec(rest))) link = !link;
      else if ((m = /^,/.exec(rest))) { any.push([]); not = false; } else if ((m = /^[oO][nLlamcdN]/.exec(rest))) order.push(ORDERS[m[0]] || ''); else if ((m = /^[oO](?:e:[^:]*:|\+\w+)/.exec(rest))) order.push('書いた式で決めた順');
      else if ((m = /^\[(-?\d+)(?:,(-?\d+))?\]/.exec(rest))) { const a = Number(m[1]); const b = m[2]; pick.push(b === undefined ? (a === -1 ? '最後の 1 つだけ' : a === 1 ? '最初の 1 つだけ' : a < 0 ? `後ろから ${-a} 番目だけ` : `${a} 番目だけ`) : a === 1 && Number(b) > 0 ? `最初の ${b} つ` : `${a < 0 ? `後ろから ${-a}` : a} 番目から${b === '-1' ? '最後' : Number(b) < 0 ? `後ろから ${-Number(b)} 番目` : ` ${b} 番目`}まで`); } else if ((m = /^([amc])([smhdwM]?)([-+]?)(\d+)/.exec(rest))) add(`${{ a: '読んだ', m: '更新した', c: '情報を変えた' }[m[1]]}のが ${m[4]} ${UNITS[/** @type {'d'} */ (m[2] || 'd')]}${m[3] === '-' ? '以内のもの' : m[3] ? 'より前のもの' : '前のもの'}`);
      else if ((m = /^L([kmgtpKMGTP]?)([-+]?)(\d+)/.exec(rest))) add(`大きさが ${m[3]} ${m[1] ? (m[1].toLowerCase() === 'p' ? 'ブロック（512 バイト）' : `${m[1].toUpperCase()}B`) : 'バイト'}${m[2] === '-' ? 'より小さいもの' : m[2] ? 'より大きいもの' : 'のもの'}`);
      else if ((m = /^l([-+]?)(\d+)/.exec(rest))) add(`リンクの数が ${m[2]}${m[1] === '-' ? ' より少ないもの' : m[1] ? ' より多いもの' : ' のもの'}`);
      else if ((m = /^([ug])(?::([^:]*):|(\d+))/.exec(rest))) add(`${m[1] === 'u' ? '持ち主' : 'グループ'}が ${C(m[2] || m[3])} のもの`);
      else if ((m = /^f(?::([^:]*):|([-+=]?\d+))/.exec(rest))) add(`権限が ${C(m[1] || m[2])} に合うもの`);
      else if ((m = /^(?:e:([^:]*):|e'([^']*)'|\+(\w+))/.exec(rest))) add(`${C(m[1] || m[2] || m[3])} が成功するもの`);
      else if ((m = /^Y(\d+)/.exec(rest))) pick.push(`多くても ${m[1]} 個`);
      else if ((m = /^P:([^:]*):/.exec(rest))) more.push(`それぞれの前に ${C(m[1])} を付ける`);
      else if ((m = /^d\d+/.exec(rest))) add('同じファイルシステムにあるもの');
      else if ((m = /^:.*$/.exec(rest))) { const list = modifiers(m[0]); more.push(list ? `名前は、${[...list.slice(0, -1).map((x) => x[0]), list[list.length - 1][0].replace(/して$/, 'する').replace(/いて$/, 'く').replace(/えて$/, 'える').replace(/けて$/, 'ける')].join('、')}` : `名前を ${C(m[0])} で変える`); } else if ((m = /^N/.exec(rest))) more.push('合うものがなくても、エラーにしない');
      else if ((m = /^D/.exec(rest))) more.push('. で始まるものも含める');
      else if ((m = /^n/.exec(rest))) order.push('名前の中の数は、数の大きさの順');
      else if ((m = /^[MT]/.exec(rest))) more.push('種類を表す印を付ける');
      else if ((m = /^[bc]|^%[bc]/.exec(rest))) add(m[0].includes('b') ? 'ブロックデバイス' : 'キャラクターデバイス');
      else { m = [rest[0]]; if (rest[0] === 'F' && not) { not = false; add('中身のないもの'); } else if (KINDS[rest[0]]) add(KINDS[rest[0]]); }
    }
    const kinds = any.filter((x) => x.length).map((x) => x.join('で、'));
    const steps = [];
    if (kinds.length) steps.push(`${kinds.join('、または、')}だけを選ぶ${link ? '（リンクは、リンク先を見る）' : ''}`);
    if (order.length) steps.push(`${order.join('、')}に並べる`);
    if (pick.length) steps.push(`${pick.join('、')}を使う`);
    return [...steps, ...more].join('。');
  }

  /** @param {ShellWord} w @returns {string[]} zsh のファイル名の書き方の説明 */
  function globNotes(w) {
    const t = w.quals === undefined ? w.text : w.text.replace(/\([^()]*\)$/, '');
    const out = [];
    let m;
    if (/^\^/.test(t)) out.push(`${C('^')} は、後ろのパターンに合わないもの`);
    if (t.includes('***/')) out.push(`${C('***/')} は、中のディレクトリもすべて含む（リンクの先も見る）`);
    else if (t.includes('**/')) out.push(`${C('**/')} は、中のディレクトリもすべて含む`);
    if (/\*(?!\*?\/)/.test(t.replace(/\*\*+\//g, ''))) out.push(`${C('*')} は何文字でも`);
    if (t.includes('?')) out.push(`${C('?')} は 1 文字`);
    if (/\[[^\]]+\]/.test(t)) out.push(`${C('[ ]')} は中のどれか 1 文字`);
    if ((m = /[^~]~([^/~]+)$/.exec(t))) out.push(`${C(`~${m[1]}`)} は、${C(m[1])} に合うものを除く`);
    if ((m = /\(([^()#]*\|[^()]*)\)/.exec(t))) out.push(`${C(m[0])} は、${C('|')} で区切ったもののどれか`);
    if ((m = /<(\d*)-(\d*)>/.exec(t))) out.push(`${C(m[0])} は、${m[1] || m[2] ? `${m[1] ? `${m[1]} から` : ''}${m[2] ? ` ${m[2]} まで` : ''}の数` : 'どんな数でも'}`);
    if ((m = /\(#([a-zA-Z]+)\d*\)/.exec(t)) && m[1].includes('i')) out.push(`${C(m[0])} のあとは、大文字と小文字を区別しない`);
    return out;
  }

  // 設定（setopt）の名前と、付けたときのこと。名前の _ と大文字小文字は区別しない
  /** @type {Record<string, string>} */
  const OPTIONS = {
    autocd: 'ディレクトリの名前だけを打つと、cd で移る', autopushd: 'cd で移るたびに、前の場所を覚えておく（cd - の Tab で戻れる）', pushdignoredups: '覚えた場所に、同じものを 2 つ入れない', pushdsilent: 'pushd と popd で、場所の一覧を表示しない', pushdminus: 'cd +1 と cd -1 の向きを逆にする', pushdtohome: 'pushd だけを打つと、ホームディレクトリに移る', cdablevars: '変数の名前でも cd できる', chaselinks: 'cd でリンクをたどり、本当の場所に移る',
    extendedglob: 'ファイル名のパターンに、^（除く）、~（差し引く）、#（繰り返し）も使う', globdots: '* を、. で始まるファイルにも合わせる', nullglob: '合うファイルがないとき、エラーにせずに、なかったことにする', nomatch: '合うファイルがないとき、エラーにする', cshnullglob: 'すべてのパターンに合うファイルがないときだけ、エラーにする', numericglobsort: 'ファイル名の中の数を、数の大きさの順に並べる', caseglob: 'ファイル名の大文字と小文字を区別する', casematch: '正規表現で大文字と小文字を区別する', globstarshort: '** だけで、中のディレクトリもすべて含める', globsubst: '変数の値の中の * なども、ファイル名に広げる', markdirs: '広げたディレクトリの名前の終わりに / を付ける', kshglob: 'ksh の @(…) などの形も使う', rcexpandparam: '前後に書いた文字を、配列の要素の 1 つずつに付ける', magicequalsubst: '名前=~/a のような引数でも、~ を置き換える', shwordsplit: '変数の値を、bash のように空白で分ける', braceccl: '{abc} を、a と b と c に広げる', equals: '=ls を、コマンド ls の場所に置き換える', bareglobqual: 'ファイル名の後ろの ( ) を、条件として読む', dotglob: '* を、. で始まるファイルにも合わせる',
    appendhistory: '履歴を、ファイルの終わりに書き足す', incappendhistory: '打ったコマンドを、すぐに履歴のファイルに書く', incappendhistorytime: 'コマンドが終わったら、かかった時間も一緒に、すぐに履歴のファイルに書く', sharehistory: '開いているほかの端末と、履歴を共有する', extendedhistory: '履歴に、打った時刻とかかった時間も残す', histignoredups: '直前と同じコマンドを、履歴に残さない', histignorealldups: '同じコマンドは、新しいほうだけを履歴に残す', histignorespace: '空白で始めたコマンドを、履歴に残さない', histreduceblanks: '余分な空白を詰めてから、履歴に残す', histsavenodups: '履歴のファイルに、同じコマンドを 2 つ書かない', histfindnodups: '履歴を探すとき、同じコマンドを 2 度出さない', histexpiredupsfirst: '履歴がいっぱいになったら、重複しているものから消す', histverify: '!! などで呼び出した履歴を、すぐに実行せずに、入力の行に出す', histnostore: 'history コマンドを、履歴に残さない', histnofunctions: '関数の定義を、履歴に残さない', histfcntllock: '履歴のファイルを、OS の仕組みでロックする', banghist: '! で始まる履歴の呼び出しを使う',
    autolist: '候補が 2 つ以上あるとき、一覧を出す', automenu: 'Tab を続けて押すと、候補を順に入れる', menucomplete: '候補が 2 つ以上あるとき、すぐに最初の候補を入れる', autoparamslash: 'ディレクトリを補完したら、終わりに / を付ける', autoparamkeys: '補完で付いた空白などを、次に打つ文字に合わせて消す', autoremoveslash: '補完で付いた / を、不要なときに消す', alwaystoend: '補完したら、カーソルを語の終わりに移す', completeinword: '語の途中でも、カーソルの所で補完する', completealiases: 'エイリアスを、別のコマンドとして補完する', listpacked: '候補の一覧を、詰めて表示する', listtypes: '候補の一覧に、種類を表す印を付ける', listbeep: '候補が決まらないとき、音を鳴らす', listambiguous: '決まった所まで補完してから、一覧を出す', globcomplete: '* などを、広げずに候補として出す', hashlistall: '補完の前に、コマンドの場所の一覧を作る',
    correct: 'コマンドの打ち間違いを直すか聞く', correctall: '引数の打ち間違いも直すか聞く', interactivecomments: '端末で打つときも、# 以降をコメントにする', ignoreeof: 'Ctrl+D でシェルを終わらせない', beep: '間違えたときに、音を鳴らす', printexitvalue: '失敗したコマンドの終了コードを表示する', promptsubst: 'プロンプトの中の変数やコマンド置換も置き換える', promptpercent: 'プロンプトの % の書き方を使う', transientrprompt: '実行したあとの行から、右端のプロンプトを消す', promptcr: 'プロンプトを出す前に、行の頭に戻る', promptsp: '改行で終わらなかった出力を残して、プロンプトを次の行に出す', flowcontrol: 'Ctrl+S と Ctrl+Q で、表示を止めたり再開したりする', rmstarsilent: 'rm * の前に、確かめるのをやめる', rmstarwait: 'rm * の前に、10 秒待つ', combiningchars: '濁点などの重ねる文字を、正しく表示する', singlelinezle: '入力を 1 行で編集する', vi: 'vi の操作で、行を編集する', emacs: 'emacs の操作で、行を編集する', zle: '行を編集する機能を使う', mailwarning: 'メールのファイルを読まれたら知らせる', print8bit: '日本語のファイル名などを、そのまま表示する', printeightbit: '日本語のファイル名などを、そのまま表示する', pathdirs: 'コマンドの名前に / があっても、PATH の場所から探す', hashcmds: 'コマンドの場所を覚える', rcquotes: "' ' の中で、'' と書くと ' になる", shortloops: 'for や if の短い書き方を使う', aliases: 'エイリアスを使う',
    glob: '* などを、ファイル名に広げる', ignorebraces: '{a,b} の書き方を広げない', privileged: '特権モードで動かす', badpattern: '* などの書き方の誤りを、エラーにする', recexact: 'ぴったり合う候補があれば、ほかの候補があっても、それを入れる', sunkeyboardhack: '行の終わりに余分に打った ` を、なかったことにする',
    notify: '裏で動かしたものが終わったら、すぐに知らせる', autocontinue: 'disown したジョブを、動かし続ける', autoresume: '止めてあるジョブと同じ名前を打つと、再開する', checkjobs: '終わるとき、動いているジョブがあれば知らせる', hup: 'シェルを閉じたら、裏で動かしたものも止める', longlistjobs: 'ジョブの一覧を、詳しく表示する', bgnice: '裏で動かすものの優先度を下げる', monitor: 'ジョブの操作（fg や bg）を使う',
    errexit: 'どこかで失敗したら、そこで終わる', errreturn: 'どこかで失敗したら、関数から戻る', pipefail: 'パイプの途中の失敗も、失敗として扱う', unset: '決めていない変数を、空として扱う', nounset: '決めていない変数を使ったら、エラーにする', xtrace: '実行するコマンドを、先に表示する', verbose: '読んだ行を、そのまま表示する', noexec: '読むだけで、実行しない', exec: 'コマンドを実行する', warncreateglobal: '関数の中で、外でも使える変数を作ったら知らせる', localoptions: '関数の中で変えた設定を、関数を出たら元に戻す', localtraps: '関数の中で変えた trap を、関数を出たら元に戻す', localpatterns: '関数の中で変えたパターンの扱いを、関数を出たら元に戻す', clobber: '> で、もうあるファイルを上書きする', noclobber: '> で、もうあるファイルを上書きしない', multios: '出力先を 2 つ以上書いたとき、すべてに書き込む', ksharrays: '配列の番号を、0 から数える', typesetsilent: '値のある変数を typeset で書いても、値を表示しない', evallineno: 'eval の中の行番号を数え直す', posixbuiltins: 'POSIX の決まりで組み込みコマンドを動かす', cbases: '16 進数を 0x の形で表示する', octalzeroes: '0 で始まる数を、8 進数として読む', functionargzero: '関数の中で、$0 を関数の名前にする', allexport: '決めた変数を、すべて環境変数にする', globalrcs: '/etc の設定ファイルも読む', rcs: '設定ファイルを読む',
  };
  // 設定の名前の説明。on は、有効にするとき。知らないものは空
  /** @param {string} name @param {boolean} [on] @returns {string} */
  function option(name, on = true) {
    const key = name.toLowerCase().replace(/_/g, '');
    const own = Object.prototype.hasOwnProperty.call(OPTIONS, key);
    const base = own ? key : key.replace(/^no/, '');
    if (!Object.prototype.hasOwnProperty.call(OPTIONS, base)) return '';
    return (own ? on : !on) ? OPTIONS[base] : OPTIONS[base].replace(/(（[^）]*）)?$/, 'のをやめる');
  }

  // 決まった時に自動で動く関数の名前
  /** @type {Record<string, string>} */
  const HOOKS = { chpwd: 'ディレクトリを移ったとき', precmd: 'プロンプトを出す前', preexec: 'コマンドを実行する前', periodic: '決めた時間ごと', zshaddhistory: '履歴に残す前', zshexit: 'シェルが終わるとき' };

  root.ZshText = { VARS, HOOKS, param, quals, globNotes, option, OPTIONS };
})(typeof window !== 'undefined' ? window : globalThis);
