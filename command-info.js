/*
 * 1 つのコマンド（ShellParse の simple）を辞書と照らし合わせて、
 * どの語がサブコマンドで、どれがオプションで、どれがその値で、どれが引数かを決める。
 *
 * 返すもの
 *   name、spec      コマンドの名前と辞書（辞書になければ spec は null）
 *   path、sub       通ったサブコマンド（いちばん下が sub）
 *   items           左から順の部品。type は name / sub / opt / arg / end / unknown / nest / assign など
 *   opts、operands  オプションと引数だけを抜き出したもの
 *   nested          中で動く別のコマンド（sudo や xargs のあと、sh -c の文字列など）の一覧
 */
(function (root) {
  'use strict';

  const { COMMANDS, ZSH } = root.CommandDict;
  const { parse } = root.ShellParse;

  const wordsOf = (node) => node.words;
  // 引用符などを使わずに書いた、先頭の k 文字分の位置をそのまま使えるか
  const plainTo = (w, k) => w.text.slice(0, k) === w.value.slice(0, k);

  function commandName(word) {
    if (word.dynamic) return null;
    const v = word.value.replace(/^\\/, '');
    // /opt/bin/bash や venv/bin/python3.exe のように、どこに入れたものも、シェルや Python として動く
    const own = root.ShellScan.runner(v);
    if (own) return own;
    // /usr/bin/ls のように、決まった場所のパスで書いたとき
    const m = /^(?:\/usr\/local|\/usr)?\/s?bin\/([^/]+)$/.exec(v);
    if (m) return m[1];
    // /opt/homebrew/bin/python3 のように、パッケージの入る場所の bin にあるもの
    const p = /^\/(?:opt|nix|snap|home\/linuxbrew|run\/current-system|usr)\/(?:\S*\/)?s?bin\/([^/]+)$/.exec(v);
    if (p) return p[1];
    // プロジェクトに入っている ./mvnw と ./gradlew は mvn と gradle と同じように使う
    const w = /^(?:\S*\/)?(mvn|gradle)w$/.exec(v);
    return w ? w[1] : v;
  }

  const hasGlobals = (/** @type {any} */ spec) => { let s = spec; while (s && !s.globals) s = s.parent; return Boolean(s); };
  // 辞書にないオプションを man の名前の一覧で調べる。{ known, arg } を返す。一覧がなければ null
  function lookupName(spec, name) {
    // PowerShell 版には option-names.js がない。辞書の globals だけを見る
    if (!root.OptionNames && !hasGlobals(spec)) return null;
    for (let s = spec; s; s = s.parent) {
      // docker のように、上から順に読むものは、サブコマンドのあとに、上の段のオプションを書けない
      if (s !== spec && spec.early === 'steps') break;
      const list = namesOf(s);
      if (!list) continue;
      if (list.includes(` ${name} `)) return { known: true, arg: false };
      if (list.includes(` ${name}= `)) return { known: true, arg: true };
      if (list.includes(` ${name}* `)) return { known: true, arg: true, many: true };
      if (list.includes(` ${name}? `)) return { known: true, arg: false, optional: true };
      // aws は、区別のつく所まで短く書ける
      const near = /^aws /.test(specPath(s)) && name.length > 4 ? list.split(' ').filter((n) => n.startsWith(name)) : [];
      if (near.length === 1) return lookupName(s, near[0].replace(/[=*?]$/, ''));
    }
    return namesOf(spec) ? { known: false, arg: false } : null;
  }
  // マニュアルにあるオプションの名前。' -a --all --name= ' の形。aws の操作は、公式のリファレンスから作った一覧（commands/aws-options.js）を見る
  /** @param {any} spec @returns {string} */
  function namesOf(spec) {
    const path = specPath(spec);
    const own = `${(root.OptionNames || {})[path] || ''}${spec.globals || ''}`;
    if (own || !root.AwsOptions || !path.startsWith('aws ')) return own || '';
    const list = root.AwsOptions(path.slice(4), true);
    return list && `${list}${root.AwsCommon.slice(1)}`;
  }
  function specPath(spec) {
    return spec.parent ? `${specPath(spec.parent)} ${spec.name}` : spec.name;
  }

  function makeOpt(spec, opt, name, start, end, word) {
    return { type: 'opt', spec, opt, key: opt.key, name, start, end, word, value: null, valueText: '', valueSpan: null, valueWord: null, attached: false };
  }
  function setValue(o, value, text, start, end, word, attached) {
    o.value = value;
    o.valueText = text;
    o.valueSpan = { start, end };
    o.valueWord = word;
    o.attached = attached;
  }

  // run() { "$@"; } のように、受け取った引数をコマンドとして動かす関数で、コマンドが何番目の引数から始まるか（0 が 1 つ目）。
  // 分からないときと、そういう関数でないときは null
  /** @param {any} f @returns {number | null} */
  function wrapAt(f) {
    const runs = [];
    const shifts = [];
    root.ShellParse.eachSimple(f.body, (/** @type {ShellSimple} */ n) => {
      const k = n.words.findIndex((w) => /^"?\$(?:@|\{@\})"?$/.test(w.text));
      if (k >= 0 && n.words.slice(0, k).every((w, j) => (j ? /^-/.test(w.value) : /^(?:sudo|command|exec|nohup|nice|env|builtin)$/.test(w.value)))) runs.push(n.start);
      if (n.words[0] && n.words[0].value === 'shift') shifts.push(n);
    });
    if (!runs.length) return null;
    const first = Math.min(...runs);
    // いつも通る所に書いた shift だけなら、いくつずらすかが決まる
    const always = new Set(f.body && f.body.body && f.body.type === 'group' ? f.body.body.items.filter((/** @type {any} */ x) => x.node.cmds.length === 1).map((/** @type {any} */ x) => x.node.cmds[0]) : []);
    let at = 0;
    for (const n of shifts) {
      if (n.start > first) continue;
      const by = n.words[1] ? n.words[1].value : '1';
      if (!always.has(n) || !/^\d+$/.test(by)) return null;
      at += Number(by);
    }
    return at;
  }

  // funcs は同じ入力の中で作った関数の名前と、wrapAt の番号
  /** @param {ShellSimple} node @param {Map<string, number | null>} [funcs] @returns {CommandInfo} */
  function analyze(node, funcs) {
    const words = wordsOf(node);
    /** @type {CommandInfo} */
    const info = { node, name: null, nameWord: null, func: false, spec: null, path: [], sub: null, items: [], opts: [], operands: [], nested: [], num: null, signal: null, afterDash: null };
    for (const a of node.assigns) info.items.push({ type: 'assign', start: a.start, end: a.end, word: a });
    if (!words.length) return info;
    info.nameWord = words[0];
    info.name = commandName(words[0]);
    // sudo や command のあとなど、関数の動かない所では、もとのコマンドとして読む
    if (node.far) funcs = undefined;
    info.func = Boolean(funcs && info.name && funcs.has(info.name));
    info.spec = (!info.func && info.name && (root.ShellParse.isZsh() && ZSH.get(info.name) || COMMANDS.get(info.name) || COMMANDS.get(root.CommandDict.unversioned(info.name)))) || null;
    // noglob のあとの * や ? は、ファイル名に広げられない
    if (info.name === 'noglob' && info.spec) for (const w of node.words.slice(node.words.indexOf(info.nameWord) + 1)) { w.glob = false; w.quals = undefined; }
    // [::1] のような IPv6 のアドレスの [ ] は、合うファイルがふつうないので、書いたとおりに渡る（zsh では、エラーになる）
    for (const w of node.words) {
      const six = w.glob && !w.brace && root.ShellScan.sixIn(w.text);
      if (!six || !(six.lead || six.rest[0] === ':' || info.spec && info.spec.cat === 'net') || /[*?[]/.test(six.rest)) continue;
      w.glob = false;
      w.v6 = true;
    }
    info.items.push({ type: 'name', start: words[0].start, end: words[0].end, word: words[0] });
    const ctx = { info, words, i: 1, funcs };
    if (!info.spec && words[1] && PREFIX_VAR.test(words[0].text) && !words[1].dynamic && COMMANDS.has(commandName(words[1]))) {
      info.prefix = true;
      nestWords(ctx, words.slice(1), {});
      return info;
    }
    if (!info.spec) {
      const at = info.func && funcs ? funcs.get(/** @type {string} */ (info.name)) : null;
      const inner = at === null || at === undefined ? null : words[1 + at];
      const known = inner && !inner.dynamic && (inner.value.includes('/') || COMMANDS.has(commandName(inner)) || funcs.has(commandName(inner)));
      for (const w of known ? words.slice(1, 1 + at) : words.slice(1)) {
        const isOpt = !w.quoted && /^-./.test(w.value);
        info.items.push({ type: isOpt ? 'unknown' : 'arg', reason: info.func ? 'func' : 'command', nth: info.items.filter((x) => x.reason === 'func').length + 1, role: null, start: w.start, end: w.end, word: w });
        if (!isOpt) info.operands.push({ word: w, role: null });
      }
      if (known) nestWords(ctx, words.slice(1 + at), {});
      return info;
    }
    runSpec(ctx, info.spec);
    // 変数を値に置き換えた言葉の中の場所は、画面の文字と合わないので、変数の全体を指す
    for (const it of /** @type {any[]} */ (info.items)) {
      if (it.word && it.word.swapped) { it.start = it.word.start; it.end = it.word.end; }
      if (it.valueSpan && it.valueWord && it.valueWord.swapped) it.valueSpan = { start: it.valueWord.start, end: it.valueWord.end };
    }
    // gh --foo=bar pr merge 1 のように、サブコマンドより前に、説明も名前もないオプションがあるもの。ないオプションなら、gh も docker もエラーになる
    if (info.sub && !info.astray && info.spec && info.spec.early && /^(?:cobra|steps)$/.test(info.spec.early)) {
      const last = info.items.filter((/** @type {any} */ i) => i.type === 'sub').pop();
      const odd = last && info.items.find((/** @type {any} */ i) => i.type === 'unknown' && i.reason === 'opt' && !(i.man && i.man.known) && !i.help && i.start < last.start);
      if (odd) info.astray = { name: odd.name, skipped: '', home: '', word: odd.word, sure: false };
    }
    if (/** @type {any} */ (info.spec).slotTable) fillSlots(info);
    assignRoles(info);
    if (info.spec.evalWords) nestJoined(info);
    nestDoc(info, node);
    if (info.name === 'xargs' && !info.opts.some((o) => /^-[Ii]$/.test(o.key))) giveArg(info, funcs);
    return info;
  }

  // 波括弧を広げたもの。数が多ければ、はじめの 3 つと最後の 1 つだけを入れる（すべて入れたときは、last が null）。広がらなければ null
  /** @param {ShellWord} w @param {number} [most] @returns {{ n: number, first: ShellWord[], last: ShellWord | null } | null} */
  function pieces(w, most = 4) {
    if (!w.brace) return null;
    const { braces, wordOf } = root.ShellParse;
    const all = braces(w.text);
    if (!all.wide) return null;
    const n = all.n - all.empty;
    const want = n <= most ? n : 3;
    const first = [];
    for (let k = 0; k < all.n && k < 5000 && first.length < want; k++) { const s = all.at(k); if (s) first.push(wordOf(w, s)); }
    if (first.length < want) return null;
    let last = n > most ? all.last : null;
    for (let k = all.n - 2; last === '' && k > all.n - 5000; k--) last = all.at(k);
    return last === '' ? null : { n, first, last: last === null ? null : wordOf(w, last) };
  }
  // 波括弧を広げてから読む。シェルは、広げたものを別々の引数としてコマンドに渡すので、{a,b} の a と b の役割が違うことがある
  // （ssh {a,b} の b は、つなぐ先ではなく、つないだ先で動かすコマンド）。raw は、書いたままの形で読んだもの。書き換えるときに使う
  /** @param {ShellSimple} node @param {Map<string, number | null>} [funcs] @returns {CommandInfo} */
  function read(node, funcs) {
    if (!node.words.some((w) => w.brace)) return analyze(node, funcs);
    /** @type {Map<ShellWord, any>} */
    const wide = new Map();
    for (const w of node.words) {
      const p = pieces(w, /^-/.test(w.text) ? 12 : 4);
      // --exclude={1..100} のように、数の多いオプションは、広げずに読む
      if (p && !(p.last && /^-/.test(p.first[0].text))) wide.set(w, p);
    }
    // cut は、まとまりの切れ目。[1, 1] なら、はじめと、間と、最後の 3 つに分ける。[0, 1] なら、最後だけを分ける
    /** @param {Map<ShellWord, number[]>} cuts */
    const made = (cuts) => analyze({ ...node, words: node.words.flatMap((w) => {
      const p = wide.get(w);
      if (!p) return [w];
      if (!p.last) return p.first;
      const [head, tail] = cuts.get(w) || [1, 1];
      return [...(head ? [p.first[0]] : []), part(w, p.n, head, p.n - tail), ...(tail ? [p.last] : [])];
    }) }, funcs);
    let info = made(new Map());
    // 数の多いものは、同じ役割の引数なら、「1、2、3 … 100 の 100 個」のように 1 つにまとめる
    const many = [...wide].filter(([, p]) => p.last).map(([w]) => w);
    if (many.length) {
      const before = rolesOf(info);
      const cuts = new Map();
      for (const w of many) { const r = before.get(w) || []; if (r.length === 3 && r[1]) cuts.set(w, [r[0] === r[1] ? 0 : 1, r[2] === r[1] ? 0 : 1]); }
      if (cuts.size) {
        const next = made(cuts);
        const after = rolesOf(next);
        // まとめたことで、ほかの引数の役割まで変わるなら、まとめない
        if ([...cuts].every(([w, [head, tail]]) => { const r = before.get(w) || []; return (after.get(w) || []).join('/') === [...(head ? [r[0]] : []), r[1], ...(tail ? [r[2]] : [])].join('/'); })) info = next;
      }
    }
    info.raw = analyze(node, funcs);
    return info;
  }
  // 波括弧を広げたもののうち、from 番目から to 番目の手前までを、1 つの語として扱う。run に、はじめの 3 つと最後の 1 つを入れる
  /** @param {ShellWord} w @param {number} n @param {number} from @param {number} to @returns {ShellWord} */
  function part(w, n, from, to) {
    const { braces, wordOf } = root.ShellParse;
    const all = braces(w.text);
    const first = [];
    for (let k = 0, skip = from; k < 5000 && first.length < (to - from > 4 ? 3 : to - from); k++) { const s = all.at(k); if (s && skip-- <= 0) first.push(wordOf(w, s)); }
    // 最後のほうは、終わりから数える
    let last = null;
    if (to - from > 4) for (let k = 0, skip = n - to; !last && k < 5000; k++) { const s = k ? all.at(all.n - 1 - k) : all.last; if (s && skip-- <= 0) last = wordOf(w, s); }
    return /** @type {any} */ ({ ...first[0], text: w.text, run: { n: to - from, first, last } });
  }
  // もとの語ごとの、広げたものの役割。オプションの値になったものなどは入らない
  /** @param {CommandInfo} info @returns {Map<ShellWord, any[]>} */
  function rolesOf(info) {
    const out = new Map();
    const go = (/** @type {any} */ i) => {
      for (const o of i.operands) if (o.word.from) out.set(o.word.from, [...(out.get(o.word.from) || []), o.role ? o.role.name : i.spec ? '' : 'command']);
      for (const n of i.nested) if (n.type === 'command') go(n.info);
    };
    go(info);
    return out;
  }

  // xargs の中のコマンドは、書いた引数の後ろに、受け取った値も渡される。その形で読んだものを given に入れて、説明と判定に使う
  let giving = false;
  /** @param {CommandInfo} info @param {Map<string, number | null>} [funcs] */
  function giveArg(info, funcs) {
    const inner = info.nested[0];
    if (giving || !inner || inner.type !== 'command' || !inner.info.spec) return;
    const { node } = inner;
    /** @type {any} */
    const hole = { type: 'word', text: '{}', value: '{}', start: node.end, end: node.end, parts: [], quoted: false, dynamic: false, hole: true };
    giving = true;
    let given;
    try { given = analyze({ ...node, words: [...node.words, hole] }, funcs); } finally { giving = false; }
    // sudo rm のように、さらに中で動くコマンドがあれば、値はいちばん中のコマンドに渡る
    /** @type {CommandInfo} */
    let to = inner.info;
    while (to.nested.length === 1 && to.nested[0].type === 'command' && given.nested.length === 1 && given.nested[0].type === 'command') { to = to.nested[0].info; given = given.nested[0].info; }
    if (to.spec && !to.nested.length && !given.nested.length && !given.unknownSub) to.given = given;
  }

  // $SUDO apt-get install や $DRY_RUN git push のように、sudo や echo を入れておいて、前に付ける変数
  const PREFIX_VAR = /^"?\$\{?(?:\w*_)?(?:SUDO|DRY|DRY_?RUN|RUN|NICE|ECHO|PREFIX|AS_ROOT|WRAPPER|MAYBE_SUDO)(?::?-)?\}?"?$/i;
  // ${path:+-C "$path"} のように、変数があるときだけオプションを付ける書き方も含む
  const OPT_VAR = /^(?:"?\$\{\w+:?\+\s*["']?-[\s\S]*\}"?|\$\{?\w*(?:OPTS|OPTIONS?|OPT|FLAGS?|_ARGS)\}?|"?\$\{\w*(?:opts|options?|flags?|args)\[@\]\}"?)$/i;

  function runSpec(ctx, spec) {
    const style = spec.style || 'gnu';
    if (style === 'find') return runFind(ctx, spec);
    if (style === 'dd') return runDd(ctx, spec);
    if (style === 'test') return runTest(ctx);
    if (spec.early === 'cobra' && !spec.parent && routeAhead(ctx, spec)) return undefined;
    return runGetopt(ctx, spec, style);
  }

  // 引数の何番目から別のコマンドになるか。sudo -l のように、オプションで変わるものは関数で書く（ならないときは undefined）
  function nestAt(info, spec) {
    if (typeof spec.nest !== 'function') return spec.nest;
    const at = spec.nest({ has: (...keys) => info.opts.some((o) => keys.some((k) => o.opt.names.includes(k))), args: info.operands.map((o) => o.word.value) });
    info.nestOff = at === undefined;
    return at;
  }

  // --rm=false のように、値を取らないオプションに =false などを付けると、付けないのと同じになるコマンド。nopt は、--dry-run false のように空けて書いても、同じに読む（npm 10 で確かめた）
  const SWITCH_OFF = { go: /^(?:false|f|0)$/i, mysql: /^(?:false|off|0)$/i, nopt: /^false$/, apt: /^(?:false|no|without|off|disable|0)$/i };
  const SWITCHES = { ...Object.fromEntries('terraform vault consul crictl shfmt go'.split(' ').map((n) => [n, 'go'])), npm: 'nopt', pnpm: 'nopt', apt: 'apt', 'apt-get': 'apt', ...Object.fromEntries('mysql mysqldump mysqladmin mysqlcheck mysqlimport mysqlshow mysqlbinlog mariadb mariadb-dump'.split(' ').map((n) => [n, 'mysql'])) };
  // Cobra で作ったもの（辞書の shortEq）は、どれも go と同じ
  const switchOf = (/** @type {any} */ info) => SWITCHES[info.name] || (info.spec.shortEq ? 'go' : '');

  const push = (info, item) => {
    info.items.push(item);
    if (item.type === 'opt') info.opts.push(item);
    return item;
  };

  // 操作の名前ごとの、書ける引数。知らない操作なら null
  /** @param {any} spec @param {string} op @returns {any} */
  const slotsOf = (spec, op) => (Object.prototype.hasOwnProperty.call(spec.slotTable, op) ? spec.slotTable[op] : null);

  // virsh のように、並べて書く引数を、--name 値 のように名前を付けても書けるもの。
  // 書いた順に、空いている所へ当てはめて、operands を並べたときの順にそろえる。足りない所より後ろのものは入れない
  /** @param {any} info */
  function fillSlots(info) {
    const op = info.operands[0];
    const table = op && !op.word.dynamic && slotsOf(info.spec, op.word.value);
    if (!table) return;
    const { slots, many } = table;
    /** @type {any[]} */
    const got = [];
    /** @type {any[]} */
    const rest = [];
    const fill = { op: op.word.value, got, twice: '', extra: /** @type {any} */ (null) };
    for (const it of info.items) {
      if (it.type === 'arg' && it !== op) {
        const k = slots.findIndex((/** @type {string} */ _, /** @type {number} */ n) => !got[n]);
        if (k >= 0) got[k] = it;
        else { rest.push(it); if (!many) fill.extra = fill.extra || it; }
      } else if (it.type === 'opt' && it.value !== null && it.start > op.start) {
        const name = it.name.replace(/^--/, '');
        const k = slots.indexOf(name);
        if (k < 0) continue;
        if (got[k] && !(many && k === slots.length - 1)) fill.twice = fill.twice || name;
        else if (!got[k]) got[k] = it;
        else if (it.slot) rest.push(slotArg(it));
      }
    }
    const list = [op];
    for (let k = 0; got[k]; k++) {
      const it = got[k];
      if (it.type === 'arg') list.push(it);
      // 辞書に説明のあるオプションは、要約でもオプションとして読む
      else if (it.slot || got.slice(k + 1).some((g) => g && (g.type === 'arg' || g.slot))) list.push(slotArg(it));
      else break;
    }
    info.operands = [...list, ...rest];
    info.slots = fill;
  }
  // 名前を付けて書いた値を、並べて書いた引数として読むための形
  /** @param {any} o */
  const slotArg = (o) => ({ type: 'arg', start: o.valueSpan.start, end: o.valueSpan.end, word: o.attached ? { ...o.valueWord, value: o.value, text: o.valueText, ...o.valueSpan } : o.valueWord, role: null });

  function addOperand(ctx, w, extra) {
    const item = { type: 'arg', start: w.start, end: w.end, word: w, role: null, ...extra };
    ctx.info.items.push(item);
    ctx.info.operands.push(item);
    return item;
  }

  // name のオプションを今のコマンドと、その親（どこにでも書けるもの）から探す
  function findOpt(spec, name) {
    for (let s = spec; s; s = s.parent) {
      const o = s.optMap.get(name);
      if (o && (s === spec || s.globalAnywhere)) return { opt: o, spec: s };
    }
    // nc の中身が ncat のとき。ncat の長い名前も読む
    const like = spec.longFrom && name.startsWith('--') && COMMANDS.get(spec.longFrom).optMap.get(name);
    if (like) return { opt: { ...like, desc: `${like.desc}（版によっては使えない）` }, spec };
    return null;
  }

  // 長い名前のオプションを、ほかと区別できる所まで縮めて書けるコマンド（GNU の getopt_long を使うもの）
  const SHORTEN = new Set('ncat ls cp mv rm mkdir rmdir ln touch cat head tail sort uniq cut wc tr tee stat df du date install chmod chown chgrp mktemp readlink realpath split paste join comm fold nl od tac seq truncate shred sync basename dirname env nice timeout grep egrep fgrep sed tar gzip gunzip diff cmp patch find xargs file wget cpio mount umount lsblk findmnt useradd usermod userdel groupadd'.split(' '));
  const flip = (/** @type {string} */ n) => (n.startsWith('--no-') ? `--${n.slice(5)}` : `--no-${n.slice(2)}`);
  // マニュアルにある名前（option-names.js）
  const manLongs = (/** @type {any} */ spec) => namesOf(spec).split(' ').map((n) => n.replace(/[=*?]$/, ''));
  // git の --no-force のように、辞書にあるオプションに no- を付けて（外して）取り消すもの。取り消せないものは、辞書の negate に書く
  /** @param {any} spec @param {string} name */
  function negated(spec, name) {
    if (!name.startsWith('--')) return null;
    const other = flip(name);
    const f = spec.optMap.has(other) ? { full: other } : shortened(spec, other);
    // log の仲間の --no-full-diff のように、マニュアルに元の名前があっても、no- を付けた形はないもの（あるものは、辞書の loose）
    if (!f && spec.whole && name.startsWith('--no-') && !(spec.loose || '').includes(` ${name} `) && manLongs(spec).includes(other) && !manLongs(spec).includes(name)) return { none: true };
    if (!f) return null;
    // --no-hard のような、ないオプション
    if (spec.negate.includes(` ${f.full} `)) {
      // ls-files の --no-exclude のように、別の名前（--no-exclude-per-directory）の始まりになるものは、エラーにならない
      const names = [...spec.optMap.keys(), ...manLongs(spec)];
      return !spec.whole && names.some((n) => n.startsWith('--') && !spec.negate.includes(` ${n} `) && flip(n).startsWith(name)) ? null : { none: true };
    }
    if (spec.keeps && spec.keeps.includes(` ${f.full} `)) return null;
    return { key: name, names: [name], arg: null, desc: `${f.full} を取り消す`, base: f.full };
  }
  // --force --no-force のように、あとに書いたほうで決まるもの。取り消されたほうは、書いていないのと同じにする
  /** @param {any} info @param {any} o */
  function undo(info, o) {
    const long = (/** @type {any} */ p) => (p.opt.base ? flip(p.opt.base) : p.full || (p.name.startsWith('--') ? p.name : p.opt.names.find((/** @type {string} */ n) => n.startsWith('--')) || p.name));
    const name = long(o), other = flip(name);
    const spec = info.sub || info.spec, twins = spec.twins || [];
    if (spec.keeps && [name, other].some((n) => spec.keeps.includes(` ${n} `))) return;
    // 同じ設定を変えるもの（辞書の twins）は、どれも、あとに書いたほうになる
    const same = twins.find((/** @type {string} */ t) => t === name || t === other) ? twins.filter((/** @type {string} */ t) => t !== name) : [other];
    const gone = info.opts.filter((/** @type {any} */ p) => p !== o && same.includes(long(p)));
    for (const p of gone) p.undone = o.name;
    if (gone.length) info.opts = info.opts.filter((/** @type {any} */ p) => !gone.includes(p));
  }
  // aws は、辞書にある名前のうち 1 つに決まるなら、短く書ける（動かして確かめた）。どの操作でも使えるものも合わせて探す
  /** @param {any} spec @param {string} name */
  function awsShort(spec, name) {
    if (name.length < 5) return null;
    /** @type {Map<any, any>} */
    const found = new Map();
    for (let s = spec; s; s = s.parent) for (const [k, opt] of s.optMap) if (k.startsWith(name)) found.set(opt, { opt, spec: s, full: k });
    return found.size === 1 ? [...found.values()][0] : null;
  }
  /**
   * npm の長いオプション。--no- を付けた形と、ほかと区別できる所まで縮めた形も読む（nopt の読み方）。no は、--no- が付いているか
   * @param {any} spec @param {string} name
   */
  function noptFind(spec, name) {
    const no = name.startsWith('--no-'), bare = no ? `--${name.slice(5)}` : name;
    const full = noptFull(bare);
    const f = full && findOpt(spec, no ? `--no-${full.slice(2)}` : full);
    if (f) return { ...f, full: no ? `--no-${full.slice(2)}` : full };
    const base = no && full && findOpt(spec, full);
    return base && !base.opt.arg ? { ...base, full, no: true } : null;
  }
  // 縮めて書いた名前の、元の名前。1 つに決まらなければ空
  /** @param {string} name */
  function noptFull(name) {
    const list = [...new Set([...manLongs(COMMANDS.get('npm')), '--silent', '--verbose', '--quiet', '--help', '--local', '--readonly'])].filter((n) => n.startsWith(name));
    return list.includes(name) ? name : list.length === 1 ? list[0] : '';
  }
  function shortened(spec, name) {
    if (specPath(spec).startsWith('aws ')) return awsShort(spec, name);
    if (!SHORTEN.has(specPath(spec)) && (!spec.negate || spec.whole) || name.length < 4) return null;
    const known = new Set([...spec.optMap].filter(([k]) => k.startsWith(name)).map(([, o]) => o));
    const others = namesOf(spec).split(' ').map((n) => n.replace(/[=?]$/, '')).filter((n) => n.startsWith(name) && !spec.optMap.has(n));
    if (known.size !== 1 || others.length) return null;
    // git では、--no- を付けた形（外した形）も、同じ名前の始まりとして数える
    if (spec.negate) {
      const names = [...spec.optMap.keys(), ...manLongs(spec)].filter((n) => n.startsWith('--') && !spec.negate.includes(` ${n} `));
      if (names.some((n) => !spec.optMap.has(flip(n)) && flip(n).startsWith(name) && !known.has(spec.optMap.get(n)))) return null;
    }
    const [opt] = known;
    return { opt, spec, full: opt.names.find((n) => n.startsWith(name)) };
  }

  // git log の --onelin のように、名前を短く書けない操作で、短く書いたもの。元の名前を返す
  /** @param {any} spec @param {string} name */
  function cut(spec, name) {
    // --merge のように、マニュアルのページにはなくても、本当にある名前は除く
    if (!spec.exact || name.length < 4 || name.startsWith('--no') || /^--(?:merge|default|skip|abbrev|relative)$/.test(name)) return '';
    return [...spec.optMap.keys(), ...manLongs(spec)].find((n) => n.startsWith(name)) || '';
  }
  // git の --forc のように、いくつかの名前の始まりになっていて、エラーになるもの。はじめの 2 つを返す
  /** @param {any} spec @param {string} name */
  function vague(spec, name) {
    if (spec.whole || name.length < 4) return null;
    // マニュアルの名前の一覧には、別の操作のものも混じるので、辞書にあるものだけで見る
    const names = [...spec.optMap.keys()].filter((n) => n.startsWith('--'));
    /** @type {Map<any, string>} */
    const found = new Map();
    for (const n of names) for (const f of [n, ...(spec.negate.includes(` ${n} `) ? [] : [flip(n)])]) {
      const key = spec.optMap.get(n) || spec.optMap.get(flip(n)) || n.replace(/^--(?:no-)?/, '');
      if (f.startsWith(name) && !found.has(key)) found.set(key, f);
    }
    return found.size > 1 ? [...found.values()].slice(0, 2) : null;
  }

  function takeNext(ctx, o) {
    const w = ctx.words[ctx.i];
    if (!w) { o.missing = true; if (ctx.info.spec.noDashValue) o.bare = true; return; }
    // aws では、- で始まる語は値にならない。--exclude と --include だけは、次の語をいつも値にする（どちらも、動かして確かめた）
    if (ctx.info.spec.noDashValue && !/^--(?:exclude|include)$/.test(o.key) && /^-./.test(w.value) && !/^-[\d.]+$|\s/.test(w.value)) { o.missing = o.bare = true; return; }
    ctx.i++;
    setValue(o, w.value, w.text, w.start, w.end, w, false);
  }

  // 相手やファイルの名前のあとにも、オプションを書けるもの。flock は、-c だけ
  /** @type {Record<string, RegExp>} */
  const LATE = { ssh: /^-/, sshpass: /^-/, flock: /^(?:-c|--command\b)/ };
  /**
   * timeout 5 -k の -k のように、中で動かすコマンドの所に書いた、- で始まる語か。オプションではなく、コマンドの名前として読まれる。count は、もう書いた引数の数
   * @param {any} info @param {any} spec @param {number} count @param {string} v
   */
  const atInner = (info, spec, count, v) => spec.style === 'posix' && spec.nest > 0 && count >= spec.nest && !(LATE[info.name || ''] || /$^/).test(v);

  /**
   * docker compose -f a.yml logs の -f のように、下の段の -f とは意味の違う、上の段のオプション。下の段のもの（logs の -f）と数えないように、above に書いておく（CommandDict.isOpt が見る）。
   * git の -c のように、ほかの名前がないものは、そのまま
   * @param {any} o @param {any} sub
   */
  function rise(o, sub) {
    const names = o.opt.names.filter((/** @type {string} */ n) => !sub.optMap.has(n) || sub.optMap.get(n) === o.opt);
    if (!names.length || names.length === o.opt.names.length) return;
    o.above = o.opt.names.filter((/** @type {string} */ n) => !names.includes(n));
  }

  function runGetopt(ctx, spec, style) {
    const { info, words } = ctx;
    let ended = false;
    let count = 0; // このコマンドで読んだ引数の数
    if (style === 'tar') oldStyle(ctx, spec);
    while (ctx.i < words.length) {
      const w = words[ctx.i];
      const v = w.value;
      // tmux の \; のあとは、次の操作
      if (info.spec.chain && v === ';') { nestNext(ctx); return undefined; }
      const looksOpt = !ended && !atInner(info, spec, count, v) && v.length > 1 && v[0] === '-' && !(w.dynamic && w.parts[0].type !== 'text');

      if (!ended && v === '--' && !w.quoted && !spec.noDoubleDash) {
        ctx.i++;
        ended = true;
        info.items.push({ type: 'end', start: w.start, end: w.end, word: w });
        // docker container -- rm x の rm は、サブコマンドとして読まれない。docker のすぐ後ろの -- だけは、あってもなくても同じ（docker 29 で確かめた）
        const lost = spec.early === 'steps' && spec.subMap && (spec.parent || info.name !== 'docker') && words[ctx.i];
        if (lost && root.CommandDict.subOf(spec, lost.value)) info.astray = info.astray || { name: '--', skipped: lost.value, dash: true, word: w, sure: true };
        info.afterDash = info.afterDash || info.operands.length;
        if (spec.dashNest && words[ctx.i]) { nestFrom(ctx, spec); return undefined; }
        continue;
      }
      if (!ended && spec.dashIs && v === '-') {
        ctx.i++;
        const f = findOpt(spec, spec.dashIs);
        push(info, makeOpt(f.spec, f.opt, '-', w.start, w.end, w));
        continue;
      }
      if (!ended && spec.plus && /^\+./.test(v) && !(spec.plusFirst && (info.operands.length || !/^\+[\d$]/.test(w.text)))) {
        ctx.i++;
        if (spec.plusFirst) info.num = w.text;
        info.items.push({ type: 'plus', start: w.start, end: w.end, word: w, text: typeof spec.plus === 'function' ? spec.plus(v.slice(1)) : spec.plus });
        continue;
      }
      if (!ended && spec.plusWords && /^\+./.test(v)) {
        ctx.i++;
        info.items.push({ type: 'plusword', start: w.start, end: w.end, word: w, text: spec.plusWords[v] || null });
        continue;
      }
      if (!ended && spec.plusToggle && /^\+./.test(v)) {
        ctx.i++;
        // set +o pipefail のように、名前を次の語に書くもの
        const named = /^\+[a-zA-Z]*o$/.test(v) && words[ctx.i] && !/^[-+]/.test(words[ctx.i].value) ? words[ctx.i++] : null;
        info.items.push({ type: 'plusoff', start: w.start, end: (named || w).end, word: w, named: named ? named.value : null, text: spec.plusToggle(v, named ? named.value : null) });
        continue;
      }
      if (!ended && /^\+[a-zA-Z]/.test(v) && spec.optMap.has(v.slice(0, 2))) {
        // lsof の +D や +L1 のように、+ で始まるオプション
        const name = v.slice(0, 2);
        const opt = spec.optMap.get(name);
        ctx.i++;
        const plain = plainTo(w, 2);
        const o = push(info, makeOpt(spec, opt, name, w.start, plain ? w.start + 2 : w.end, w));
        if (v.length > 2) setValue(o, v.slice(2), plain ? w.text.slice(2) : v.slice(2), plain ? w.start + 2 : w.start, w.end, w, true);
        else if (opt.arg && (!opt.arg.optional || wantsNext(spec, name, ctx))) takeNext(ctx, o);
        continue;
      }
      // brew --prefix のように、- で始まるサブコマンドは、下で読む
      if (looksOpt && !(!count && spec.subMap && spec.subMap.has(v)) && !(spec.dashOperand && spec.dashOperand.test(v)) && !(spec.numericArgs && /^-\d/.test(v)) && !(spec.looseDash && !spec.optMap.has(v.replace(/=.*/, '')) && !/^-/.test(v))) {
        // echo -x のように、知らないオプションは普通の文字になるコマンド
        if (spec.onlyKnown && !(v.length > 1 && [...v.slice(1)].every((c) => spec.optMap.has(`-${c}`)))) { ended = true; continue; }
        if (style === 'ps' && readPsWord(ctx, spec, w)) continue;
        const before = info.opts.length;
        readAhead(ctx, spec, w, style);
        // aws の --instance-ids のように、値がなくても、付けていないのと同じになるもの
        const last = info.opts[info.opts.length - 1];
        if (last && last.bare && spec.emptyOk && spec.many.includes(last.key)) { last.empty = true; info.opts.pop(); }
        // zip の -x '*.log' '*.tmp' のように、次のオプションか @ まで、値をいくつでも並べるもの
        const many = info.opts.length > before && info.opts[info.opts.length - 1];
        if (many && many.opt.arg && ((many.opt.arg.kind === 'patterns' && info.operands.length) || (spec.many || []).includes(many.key)) && many.value !== null && !many.missing) {
          while (ctx.i < words.length && !/^(?:-.|@$)/.test(words[ctx.i].value)) {
            const w2 = words[ctx.i++];
            setValue(push(info, makeOpt(spec, many.opt, many.key, w2.start, w2.end, w2)), w2.value, w2.text, w2.start, w2.end, w2, false);
          }
          if (words[ctx.i] && words[ctx.i].value === '@') addOperand(ctx, words[ctx.i++], { fixedRole: '並べたものの終わり' });
        }
        // jq の --arg 名前 値 のように、値を 2 つより多く取るもの
        const pair = spec.pairs && info.opts.slice(before).find((o) => spec.pairs[o.key] && o.value !== null);
        for (const role of pair ? spec.pairs[pair.key] : []) if (words[ctx.i]) addOperand(ctx, words[ctx.i++], { fixedRole: role });
        // java -jar a.jar のあとのように、ここから先はすべて引数になるもの
        if (spec.nestAfter && words[ctx.i] && info.opts.slice(before).some((o) => spec.nestAfter.includes(o.key))) { nestFrom(ctx, spec); return undefined; }
        if (spec.endAfter && info.opts.slice(before).some((o) => spec.endAfter.includes(o.key))) ended = true;
        continue;
      }
      if (style === 'ps' && !ended && /^[a-zA-Z]+$/.test(v) && readPsWord(ctx, spec, w)) continue;

      // $JAVA_OPTS のように、名前からオプションが入っていると分かる変数。引数には数えない
      if (!ended && w.dynamic && OPT_VAR.test(w.text) && spec.cat !== 'shell' && !(nestAt(info, spec) !== undefined && count)) {
        ctx.i++;
        info.items.push({ type: 'optvar', start: w.start, end: w.end, word: w });
        continue;
      }

      // サブコマンド
      if (spec.subMap && !count && !w.dynamic) {
        const lead = spec.lead && words.slice(1).find((/** @type {any} */ x) => !/^-/.test(x.value));
        const sub = root.CommandDict.subOf(spec, v);
        if (sub && lead && lead !== w) info.lateSub = { word: w, lead };
        else if (sub) {
          ctx.i++;
          info.path.push(sub);
          info.sub = sub;
          for (const o of info.opts) rise(o, sub);
          info.items.push({ type: 'sub', start: w.start, end: w.end, word: w, spec: sub });
          return runSpec(ctx, sub);
        }
        if (!spec.allowArgs && !(typeof spec.roles === 'function' || spec.roles.length)) {
          ctx.i++;
          info.unknownSub = w;
          info.items.push({ type: 'unknownsub', start: w.start, end: w.end, word: w, spec });
          for (const r of words.slice(ctx.i)) {
            const isOpt = !r.quoted && /^-./.test(r.value);
            info.items.push({ type: isOpt ? 'unknown' : 'arg', reason: 'sub', start: r.start, end: r.end, word: r, role: null });
          }
          ctx.i = words.length;
          return undefined;
        }
      }

      // ここから先が別のコマンド
      const nest = nestAt(info, spec);
      // docker run イメージ -x の -x は、イメージの中で動くと決まっているプログラムに渡る
      if (/^(?:run|create)$/.test(spec.name) && spec.parent && v[0] === '-' && atInner(info, spec, count, v)) {
        for (; ctx.i < words.length; ctx.i++) addOperand(ctx, words[ctx.i], { fixedRole: 'コンテナの中のプログラムに渡す引数' });
        return undefined;
      }
      if (nest !== undefined && count >= nest && !(spec.nestAssign && /^[A-Za-z_]\w*=/.test(v))) {
        nestFrom(ctx, spec);
        return undefined;
      }
      ctx.i++;
      const item = addOperand(ctx, w);
      if (spec.nestAssign && /^[A-Za-z_]\w*=/.test(v)) item.fixedRole = '変数=値';
      else count++;
      if (spec.argNote) item.note = spec.argNote(v);
      if (style === 'posix' && nest === undefined) ended = true;
      if (spec.passThrough) {
        for (; ctx.i < words.length; ctx.i++) addOperand(ctx, words[ctx.i]);
      }
    }
    return undefined;
  }

  // tar xzf のように、- を付けない古い書き方。値はあとの語から順に取る
  function oldStyle(ctx, spec) {
    const w = ctx.words[ctx.i];
    if (!w || w.value[0] === '-' || !/^[A-Za-z]+$/.test(w.value) || w.text !== w.value) return;
    if (![...w.value].every((c) => spec.optMap.has(`-${c}`))) return;
    ctx.i++;
    ctx.info.oldStyle = w;
    const waiting = [];
    [...w.value].forEach((c, k) => {
      const opt = spec.optMap.get(`-${c}`);
      const o = push(ctx.info, makeOpt(spec, opt, c, w.start + k, w.start + k + 1, w));
      o.bundle = true;
      if (opt.arg && !opt.arg.optional) waiting.push(o);
    });
    for (const o of waiting) takeNext(ctx, o);
  }

  // ps aux のように、- を付けない書き方と、-aux のように付けた書き方
  function readPsWord(ctx, spec, w) {
    const v = w.value;
    if (v.startsWith('--')) return false;
    const dash = v[0] === '-';
    const letters = dash ? v.slice(1) : v;
    if (w.text !== v) return false;
    const pick = (c) => spec.optMap.get(dash ? `-${c}` : c);
    // ps -aux は、GNU/Linux の ps では ps aux と同じになる（x というユーザーがいなければ）
    const compat = dash && /^[auxwf]*x[auxwf]*$/.test(letters);
    const get = (c) => (compat ? spec.optMap.get(c) : pick(c));
    if (![...letters].every((c, k) => { const o = get(c); return o || k > 0; }) || !get(letters[0])) return false;
    ctx.i++;
    for (let k = 0; k < letters.length; k++) {
      const c = letters[k];
      const opt = get(c);
      const s = w.start + k + (dash ? 1 : 0);
      if (!opt) { ctx.info.items.push({ type: 'unknown', reason: 'opt', name: (dash ? '-' : '') + c, start: s, end: s + 1, word: w, spec }); continue; }
      const o = push(ctx.info, makeOpt(spec, opt, (dash && !compat ? '-' : '') + c, k ? s : w.start, s + 1, w));
      o.bundle = letters.length > 1;
      if (compat) ctx.info.psCompat = w;
      if (opt.arg && !(!dash && c === 'u') && !compat) {
        const rest = letters.slice(k + 1);
        if (rest) setValue(o, rest, rest, s + 1, w.end, w, true);
        else takeNext(ctx, o);
        return true;
      }
    }
    return true;
  }

  // ---------- サブコマンドより前に書いたオプション ----------

  // 値を取るか。true、false、分からなければ null。spec と、その上で決める
  /** @param {any} spec @param {string} name @returns {boolean | null} */
  function takes(spec, name) {
    const f = findOpt(spec, name);
    if (f) return Boolean(f.opt.arg && !f.opt.arg.optional);
    const n = lookupName(spec, name);
    return n && n.known ? n.arg : null;
  }
  const nameOf = (/** @type {string} */ v) => (v.startsWith('--') ? v.replace(/=.*/, '') : v.slice(0, 2));

  // 後ろのサブコマンドのうち、name のオプションを持つもの。すぐ後ろの語は、オプションの値かもしれない（svn -m log commit の log）
  /** @param {any} ctx @param {any} spec @param {string} name */
  function homeOf(ctx, spec, name) {
    let own = spec;
    for (let k = ctx.i + 1; k < ctx.words.length && own.subMap; k++) {
      const sub = !/^-/.test(ctx.words[k].value) && root.CommandDict.subOf(own, ctx.words[k].value);
      if (!sub) continue;
      const opt = sub.optMap.get(name);
      if (opt && !(k === ctx.i + 1 && opt.arg && !opt.arg.optional && ctx.words[ctx.i].value === name)) return sub;
      if (sub.subMap) own = sub;
    }
    return null;
  }
  // 中のサブコマンドのどれかが、name のオプションを持っていれば、それ
  /** @param {any} spec @param {string} name @returns {any} */
  function anyOf(spec, name) {
    for (const sub of new Set(spec.subMap ? spec.subMap.values() : [])) {
      const got = sub.optMap.get(name) || anyOf(sub, name);
      if (got) return got;
    }
    return null;
  }

  // 後ろの引数を、動かすプログラムに渡すコマンド。pnpm run build --help の --help は、build に渡る（pnpm、bun、yarn は動かして確かめた。npm run は、渡さない）
  const HANDS = /^(?:(?:pnpm|bun|uv|poetry|conda|go) (?:run|exec|dlx|x)|yarn(?: .*)?)$/;
  // yarn の、決まった操作。ほかの名前は、package.json のスクリプト
  const YARN = /^(?:access|add|audit|autoclean|bin|cache|check|config|create|generate-lock-entry|global|help|import|info|init|install|licenses|link|list|login|logout|outdated|owner|pack|policies|publish|remove|run|tag|team|unlink|unplug|upgrade|upgrade-interactive|version|versions|why|workspace|workspaces)$/;
  // 使い方を表示させるオプションか。--help のほかに、-h などが使えるコマンドは、辞書の helpAs と、マニュアルの名前の一覧で決める
  /** @param {any} info @param {any} spec @param {string} name @param {any} man */
  function asksHelp(info, spec, name, man) {
    const first = info.operands[0] && info.operands[0].word.value;
    if (first !== undefined && HANDS.test(specPath(info.sub || info.spec)) && !(info.name === 'yarn' && YARN.test(first) && !(first === 'run' && info.operands[1]))) return false;
    if (name === '-h' && specPath(spec) === 'git ls-remote') return false;
    if (name === '--help' || info.spec.helpAs && info.spec.helpAs.test(name) || info.name === 'npm' && name.startsWith('--') && /^--(?:help|usage)$/.test(noptFull(name))) return true;
    return name === '-h' && Boolean(man && man.known && !man.arg) && !root.CommandDict.OTHER_H.has(info.spec.name);
  }

  /**
   * gh や kubectl（Go の Cobra）が、サブコマンドを探す手順（Find と stripFlags）を、そのまま写したもの。
   * 今の段にないオプションは、どれも値を取るものとみなして、すぐ後ろの語を 1 つ飛ばす。だから、gh --squash pr merge 1 は pr を見つけられず、
   * gh --squash --auto pr merge 1 は、--auto が飛ばされるので、マージする。-- まで来るか、オプションの後ろの語が 1 つ以下になったら、そこでやめる。
   * picks は、サブコマンドになった語。path は、その辞書。ate は、飛ばした語。odd は、今の段にないオプションか -- があったか。
   * wanted は、サブコマンドが見つからない原因になった、読み飛ばされた語（word）と、その前のオプション（by）。
   * 変数で決まる語に当たったら、null（どれがサブコマンドになるか決められない）
   * @param {any} spec @param {any[]} words
   */
  function seek(spec, words) {
    let leaf = spec, rest = words, odd = false;
    /** @type {any[]} */
    const picks = [], path = [];
    /** @type {Map<any, any>} */
    const ate = new Map();
    while (leaf.subMap) {
      const isSub = (/** @type {any} */ w) => Boolean(w && !/^-/.test(w.value) && root.CommandDict.subOf(leaf, w.value));
      /** @type {{ by: any, word: any } | null} */
      let missed = null, slip = null;
      let at = -1;
      for (let k = 0; k < rest.length; k++) {
        const v = rest[k].value;
        if (v === '--') { odd = true; if (isSub(rest[k + 1])) missed = missed || { by: rest[k], word: rest[k + 1] }; break; }
        if (rest[k].dynamic && !/^-/.test(v)) return null;
        if (v && v[0] !== '-') { at = k; break; }
        if (v.length < 2) { odd = true; continue; }
        const t = takes(leaf, nameOf(v));
        if (t === null) odd = true;
        if (v.includes('=') || !v.startsWith('--') && v.length > 2 || t === false) continue;
        const pair = t === null && rest[k + 1] ? { by: rest[k], word: rest[k + 1] } : null;
        if (isSub(rest[k + 1])) missed = missed || pair;
        slip = slip || pair;
        if (rest.length - k - 1 <= 1) break;
        ate.set(rest[k], rest[k + 1]);
        k++;
      }
      const sub = at >= 0 && root.CommandDict.subOf(leaf, rest[at].value);
      if (!sub) return { leaf, picks, path, ate, odd, wanted: missed || (rest.some(isSub) ? slip : null) };
      picks.push(rest[at]);
      path.push(sub);
      leaf = sub;
      rest = rest.filter((_, k) => k !== at);
    }
    return { leaf, picks, path, ate, odd, wanted: null };
  }

  /**
   * サブコマンドより前にオプションを書いた、gh や kubectl を読む。ふつうの順に読んでも同じになるときは、何もせずに false
   * @param {any} ctx @param {any} spec
   */
  function routeAhead(ctx, spec) {
    const { info } = ctx;
    const got = seek(spec, ctx.words.slice(ctx.i));
    if (!got || !got.odd) return false;
    if (got.wanted) {
      const { by, word } = got.wanted;
      const name = nameOf(by.value);
      // どのサブコマンドのものか。word から後ろに書いてあるサブコマンドで探す
      let own = got.leaf, home = '';
      for (const w of ctx.words.slice(ctx.words.indexOf(word))) {
        const sub = own.subMap && !/^-/.test(w.value) && root.CommandDict.subOf(own, w.value);
        if (!sub) continue;
        if (sub.optMap.has(name)) { home = sub.name; break; }
        own = sub;
      }
      info.astray = { name, skipped: word.value, home, word: by, dash: name === '--', sure: name === '--' || Boolean(home || anyOf(spec, name)) };
      return false;
    }
    if (got.leaf.subMap) return false;
    // サブコマンドになる語を抜いて、残りをすべて、そのサブコマンドのものとして読む（argsMinusFirstX）
    ctx.words = ctx.words.filter((/** @type {any} */ w) => !got.picks.includes(w));
    ctx.ate = got.ate;
    info.path.push(...got.path);
    info.sub = got.leaf;
    runSpec(ctx, got.leaf);
    info.items.push(...got.picks.map((w, k) => ({ type: 'sub', start: w.start, end: w.end, word: w, spec: got.path[k] })));
    info.items.sort((/** @type {any} */ a, /** @type {any} */ b) => a.start - b.start);
    return true;
  }

  // サブコマンドより前に書くと、エラーになるオプションか。gh の --squash のように、中のサブコマンドにだけあって、値を取らないもの
  const isLate = (/** @type {any} */ spec, /** @type {string} */ name) => { const o = spec && spec.early === 'cobra' && anyOf(spec, name); return Boolean(o && !(o.arg && !o.arg.optional)); };

  // 名前の一覧（' -a --all --name= '）に、name があるか
  const HAS = (/** @type {string} */ list, /** @type {string} */ name) => list.includes(` ${name} `) || list.includes(` ${name}= `);

  // サブコマンドを決める前に書いたオプション。どのサブコマンドのものかを、後ろを見て決めて読む
  /** @param {any} ctx @param {any} spec @param {any} w @param {string} style */
  function readAhead(ctx, spec, w, style) {
    const { info, words } = ctx;
    const name = nameOf(w.value);
    const next = words[ctx.i + 1];
    // docker --connection の --connection のように、同じ辞書を使う、ほかのコマンドにだけあるもの
    const roots = !info.path.length && spec.roots;
    if (roots && info.name !== 'nerdctl' && !HAS(roots[info.name], name)) {
      const other = Object.keys(roots).find((n) => n !== info.name && HAS(roots[n], name));
      if (other) info.astray = info.astray || { name, steps: true, home: '', at: info.nameWord.text, only: other, word: w, sure: true };
    }
    if (!spec.subMap || name === '-' || findOpt(spec, name)) return readOption(ctx, spec, w, style);
    const known = spec.early && !(roots && HAS(roots[info.name], name)) ? anyOf(spec, name) : null;
    const home = known ? homeOf(ctx, spec, name) : null;
    // docker のように、上から順に読むものは、今の段にないオプションがあれば、エラーになる
    if (spec.early === 'steps' && known && takes(spec, name) === null) info.astray = info.astray || { name, steps: true, home: home ? home.name : '', at: [info.nameWord.text, ...info.path.map((/** @type {any} */ p) => p.name)].join(' '), word: w, sure: true };
    const from = info.items.length;
    if (home) return readOption(ctx, home, w, style);
    readOption(ctx, spec, w, style);
    // 名前の分からないオプションの値。podman --foo x ps の x。値を取るかは、ほかのサブコマンドのオプションか、後ろの語から決める
    const item = info.items[info.items.length - 1];
    if (info.items.length !== from + 1 || item.type !== 'unknown' || w.value !== name || !next || words[ctx.i] !== next || /^-/.test(next.value)) return undefined;
    const after = words.slice(ctx.i + 1).find((/** @type {any} */ x) => !/^-/.test(x.value));
    const guess = !(item.man && item.man.known) && !root.CommandDict.subOf(spec, next.value) && after && root.CommandDict.subOf(spec, after.value);
    if (known ? known.arg && !known.arg.optional : guess) unknownValue(ctx, item);
    return undefined;
  }

  function readOption(ctx, spec, w, style) {
    const { info } = ctx;
    const v = w.value;
    ctx.i++;
    const eq = v.indexOf('=');

    // --name、--name=値。- 1 つで長い名前を書くコマンドもある
    const longStyle = style === 'long' || spec.longNames;
    // java の -Xmx2g や -Dname=value のように、長い名前に値をくっつけて書くもの
    const glued = (spec.glued || []).filter((p) => v.startsWith(p) && v.length > p.length && spec.optMap.has(p) && !spec.optMap.has(v)).sort((a, b) => b.length - a.length)[0];
    if (glued) {
      const k = glued.length;
      const plain = plainTo(w, k);
      const o = push(info, makeOpt(spec, spec.optMap.get(glued), glued, w.start, plain ? w.start + k : w.end, w));
      setValue(o, v.slice(k), plain ? w.text.slice(k) : v.slice(k), plain ? w.start + k : w.start, w.end, w, true);
      return;
    }
    if (v.startsWith('--') || longStyle && !(spec.literalEq && /^-[^-]=/.test(v))) {
      const name = eq > 0 ? v.slice(0, eq) : v;
      const kind = switchOf(info);
      const f = findOpt(spec, name) || (spec.cmds || spec.parent && spec.parent.cmds ? noptFind(spec, name) : shortened(spec, name));
      // virsh の --domain 名前 のように、並べて書く引数を、名前を付けて書いたもの
      const table = spec.slotTable && info.operands[0] && slotsOf(spec, info.operands[0].word.value);
      const slot = table ? table.slots.indexOf(name.slice(2)) : -1;
      if (slot >= 0 && !(f && f.opt.arg)) {
        const o = push(info, makeOpt(spec, { key: name, names: [name], arg: { name: '値', kind: 'text', optional: false }, desc: `操作のあとに並べる ${slot + 1} つ目の引数を、{v} にする` }, name, w.start, eq > 0 ? w.start + eq : w.end, w));
        o.slot = true;
        if (eq > 0) setValue(o, v.slice(eq + 1), w.text.slice(eq + 1), w.start + eq + 1, w.end, w, true); else takeNext(ctx, o);
        return;
      }
      if (f) {
        const nameEnd = eq > 0 && plainTo(w, eq) ? w.start + eq : w.end;
        const o = makeOpt(f.spec, f.opt, name, w.start, nameEnd, w);
        if (f.full) o.full = f.full;
        // npm の --dry-run false のように、空けて書いた true と false
        const next = ctx.words[ctx.i];
        const apart = kind === 'nopt' && eq < 0 && !f.opt.arg && next && /^(?:true|false)$/.test(next.value);
        if (apart) { ctx.i++; o.end = next.end; o.apart = true; }
        const set = apart ? next.value : eq > 0 ? v.slice(eq + 1) : '';
        const off = Boolean(!f.opt.arg && kind && SWITCH_OFF[kind].test(set)) !== Boolean(f.no);
        if (off) { o.off = true; info.items.push(o); } else push(info, o);
        if (f.spec.negate) undo(info, o);
        if (eq > 0) {
          if (f.opt.arg) setValue(o, v.slice(eq + 1), plainTo(w, eq) ? w.text.slice(eq + 1) : v.slice(eq + 1), plainTo(w, eq) ? w.start + eq + 1 : w.start, w.end, w, true);
          else if (kind === 'nopt' && !/^(?:true|false)$/.test(set)) {
            // npm の --dry-run=0 は、--dry-run を付けて、0 を別の引数として書いたのと同じ（npm 10 で確かめた）
            o.extraValue = set;
            o.spills = true;
            if (set && plainTo(w, v.length)) addOperand(ctx, { ...w, start: w.start + eq + 1, text: set, value: set, parts: w.parts.map((/** @type {any} */ p) => ({ ...p, start: w.start + eq + 1, value: set, text: set })) });
          } else if (!kind || kind === 'apt' && !/^(?:true|yes|with|on|enable|1)$/i.test(set)) o.extraValue = set;
        } else if (f.opt.arg && (!f.opt.arg.optional || wantsNext(spec, name, ctx))) takeNext(ctx, o);
        return;
      }
      if (v.startsWith('--') || style === 'long') {
        const extra = spec.extraOpts && spec.extraOpts[name];
        if (extra) {
          const o = push(info, makeOpt(spec, { key: name, names: [name], arg: { name: '値', kind: 'text', optional: false }, desc: extra }, name, w.start, eq > 0 ? w.start + eq : w.end, w));
          if (eq > 0) setValue(o, v.slice(eq + 1), w.text.slice(eq + 1), w.start + eq + 1, w.end, w, true); else takeNext(ctx, o);
          return;
        }
        const no = spec.negate && negated(spec, name);
        if (no && !no.none) { undo(info, push(info, makeOpt(spec, no, name, w.start, w.end, w))); return; }
        const n = table && table.named.includes(name.slice(2)) ? { known: true, arg: true } : lookupName(spec, kind === 'nopt' && info.name === 'npm' && noptFull(name) || name);
        const item = { type: 'unknown', reason: 'opt', name, start: w.start, end: w.end, word: w, spec, man: n, none: Boolean(no), cut: spec.negate && !no && !(n && n.known) ? cut(spec, name) : '', vague: spec.negate ? vague(spec, name) : null, help: asksHelp(info, spec, name, n) };
        info.items.push(item);
        if (eq < 0 && ctx.words[ctx.i] && (n && n.arg || ctx.ate && !(n && n.known) && ctx.ate.get(w) === ctx.words[ctx.i])) unknownValue(ctx, item);
        else if (kind === 'nopt' && n && n.known && eq < 0 && ctx.words[ctx.i] && /^(?:true|false)$/.test(ctx.words[ctx.i].value)) unknownValue(ctx, item);
        // aws の --instance-ids i-1 i-2 のように、値をいくつも並べるもの
        if (n && n.many && eq < 0) while (ctx.words[ctx.i] && !/^--[a-z]/.test(ctx.words[ctx.i].value)) unknownValue(ctx, item);
        return;
      }
    }

    // kill -9 -1 のように、シグナルを決めたあとの -1 は、相手（1 なら、すべてのプロセス）
    if (spec.name === 'kill' && /^-\d+$/.test(v) && (info.signal || info.signalWord || info.opts.some((o) => /^-(?:s|-signal|n)$/.test(o.key)))) { addOperand(ctx, w); return; }
    // -9 や -20 のような数
    if (/^-\d+$/.test(v) && !spec.optMap.has(v.slice(0, 2))) {
      if (spec.num) {
        info.num = v.slice(1);
        info.items.push({ type: 'num', start: w.start, end: w.end, word: w, value: v.slice(1), text: spec.num });
        return;
      }
    }
    // tail -1c のように、数のあとに単位を書いたもの
    const unit = spec.numUnit && /^-(\d+)([cl]?)(f?)$/.exec(v);
    if (unit && !(unit[3] && !spec.optMap.has('-f'))) {
      info.num = unit[1];
      info.numUnit = unit[2] === 'c' ? 'バイト' : '行';
      info.items.push({ type: 'num', start: w.start, end: w.end, word: w, value: unit[1], text: `${spec.num.replace('行', info.numUnit).replace('-n', `-${unit[2] === 'c' ? 'c' : 'n'}`)}` });
      // tail -100f の f
      const follow = unit[3] && spec.optMap.get('-f');
      if (follow) push(info, makeOpt(spec, follow, '-f', w.end - 1, w.end, w));
      return;
    }
    // kill -$(…) や kill -"$sig" のように、シグナルが変数などに入っているもの
    if (spec.signal && w.dynamic && /^-["$`]/.test(w.text)) {
      info.signalWord = w;
      info.items.push({ type: 'signal', start: w.start, end: w.end, word: w, value: w.text.slice(1), dynamic: true });
      return;
    }
    if (spec.signal && !spec.optMap.has(v.slice(0, 2)) || (spec.signal && /^-(?:\d+|(?:SIG)?[A-Z][A-Z0-9]+(?:[-+]\d+)?)$/.test(v))) {
      const m = /^-(\d+|(?:SIG)?[A-Z][A-Z0-9]*(?:[-+]\d+)?)$/.exec(v);
      if (m && root.ShellScan.signalName(m[1])) {
        info.signal = m[1];
        info.items.push({ type: 'signal', start: w.start, end: w.end, word: w, value: m[1] });
        return;
      }
    }

    // まとめて書いた短いオプション
    for (let k = 1; k < v.length; k++) {
      const plain = plainTo(w, k + 1);
      const s = plain ? w.start + k : w.start;
      const e = plain ? w.start + k + 1 : w.end;
      const name = `-${v[k]}`;
      const f = findOpt(spec, name);
      if (!f) {
        const n = lookupName(spec, name);
        const item = { type: 'unknown', reason: 'opt', name, start: k === 1 ? w.start : s, end: plain ? w.start + k + 1 : w.end, word: w, spec, man: n, help: asksHelp(info, spec, name, n) };
        info.items.push(item);
        // go tool cover -html=c.out のように、- 1 つの長い名前かもしれないもの
        if (item.help && k === 1 && v.length > 2) item.help = false;
        if (item.help) return;
        // 値を取るかどうかが分からないので、残りの文字は読み分けられない
        if (!n || !n.known) {
          if (k + 1 < v.length) { item.end = w.end; item.name = `-${v.slice(k)}`; }
          else if (ctx.ate && ctx.words[ctx.i] && ctx.ate.get(w) === ctx.words[ctx.i]) unknownValue(ctx, item);
          return;
        }
        if (n.arg) {
          if (k + 1 < v.length) item.end = w.end;
          else if (ctx.words[ctx.i]) unknownValue(ctx, item);
          return;
        }
        continue;
      }
      const o = push(info, makeOpt(f.spec, f.opt, name, k === 1 ? w.start : s, e, w));
      o.bundle = v.length > 2;
      if (f.spec.negate) undo(info, o);
      const arg = f.opt.arg;
      const rest = v.slice(k + 1);
      if (!arg) {
        // docker rm -f=false と、npm の -g false
        const kind = switchOf(info), next = ctx.words[ctx.i];
        const apart = kind === 'nopt' && !rest && next && /^(?:true|false)$/.test(next.value);
        if (!apart && !(kind === 'go' && rest[0] === '=')) continue;
        if (apart) { ctx.i++; o.end = next.end; o.apart = true; } else o.end = w.end;
        if (SWITCH_OFF[kind].test(apart ? next.value : rest.slice(1))) { o.off = true; info.opts.pop(); }
        return;
      }
      const eq = (spec.shortEq || ctx.info.spec.shortEq) && rest[0] === '=' && plain ? 1 : 0;
      if (arg.optional) {
        // git の -O や -S は、値を付けるなら、必ずくっつけて書く（-l と -t は、値を付けられるのは長い名前だけ）
        if (!(spec.shortOptional || []).includes(name) && !(/^git /.test(specPath(f.spec)) && !/^-[lt]$/.test(name))) {
          if (wantsNext(spec, name, ctx) && !rest) { takeNext(ctx, o); return; }
          continue;
        }
        if (rest) { setValue(o, rest.slice(eq), plain ? w.text.slice(k + 1 + eq) : rest, plain ? w.start + k + 1 + eq : w.start, w.end, w, true); return; }
        if (wantsNext(spec, name, ctx)) takeNext(ctx, o);
        return;
      }
      if (rest) setValue(o, rest.slice(eq), plain ? w.text.slice(k + 1 + eq) : rest, plain ? w.start + k + 1 + eq : w.start, w.end, w, true);
      else takeNext(ctx, o);
      return;
    }
  }

  // 省ける値を、次の語に書くコマンドもある（make -j 4、set -o pipefail など）
  function wantsNext(spec, name, ctx) {
    const next = ctx.words[ctx.i];
    if (!next) return false;
    if ((spec.valueNextSigned || []).includes(name)) return /^[-+]?\d+$/.test(next.value);
    if (/^-/.test(next.value) || (spec.optMap.has(next.value.slice(0, 2)) && next.value[0] === '+')) return false;
    if ((spec.valueNext || []).includes(name)) return true;
    return (spec.valueNextNum || []).includes(name) && /^\d+$/.test(next.value);
  }

  function unknownValue(ctx, item) {
    const w = ctx.words[ctx.i++];
    ctx.info.items.push({ type: 'unknownvalue', start: w.start, end: w.end, word: w, name: item.name });
  }

  // ---------- 決まった形のコマンド ----------

  function runFind(ctx, spec) {
    const { info, words } = ctx;
    const isExpr = (w) => /^(?:-.|\(|\)|!|,)/.test(w.value);
    // 場所より前に書くオプション
    while (ctx.i < words.length && spec.preOpts.includes(words[ctx.i].value.replace(/^-O\d+$/, '-O'))) {
      const w = words[ctx.i++];
      const name = w.value.slice(0, 2);
      const o = push(info, makeOpt(spec, spec.optMap.get(name), name, w.start, w.end, w));
      if (name === '-D') takeNext(ctx, o);
    }
    // -- を書けるのは、探す場所より前だけ。あとに書くと、知らない条件としてエラーになる（GNU find 4.9 で確かめた）
    if (ctx.i < words.length && words[ctx.i].value === '--') { const w = words[ctx.i++]; info.items.push({ type: 'end', start: w.start, end: w.end, word: w }); }
    while (ctx.i < words.length && !isExpr(words[ctx.i])) addOperand(ctx, words[ctx.i++]);
    while (ctx.i < words.length) {
      const w = words[ctx.i++];
      const v = w.value;
      if (v === '--') { info.items.push({ type: 'misplaced', start: w.start, end: w.end, word: w }); continue; }
      if (v === '(' || v === ')' || v === '!' || v === ',') {
        info.items.push({ type: 'findsym', start: w.start, end: w.end, word: w });
        continue;
      }
      const opt = spec.optMap.get(v);
      if (!opt) {
        if (v[0] === '-') info.items.push({ type: 'unknown', reason: 'opt', name: v, start: w.start, end: w.end, word: w, spec, man: lookupName(spec, v) });
        else info.items.push({ type: 'misplaced', start: w.start, end: w.end, word: w });
        continue;
      }
      const o = push(info, makeOpt(spec, opt, v, w.start, w.end, w));
      if (!opt.arg) continue;
      if (opt.arg.kind === 'cmd') {
        const from = ctx.i;
        // + は {} のすぐあとに書いたときだけ、終わりの印になる
        while (ctx.i < words.length && words[ctx.i].value !== ';' && !(words[ctx.i].value === '+' && ctx.i > from && words[ctx.i - 1].value === '{}')) ctx.i++;
        const inner = words.slice(from, ctx.i);
        const end = words[ctx.i];
        if (inner.length) nestWords(ctx, inner, { note: '見つけたものの名前は {} の所に入る', placeholder: '{}', owner: o });
        else o.missing = true;
        if (end) {
          ctx.i++;
          o.batch = end.value === '+';
          info.items.push({ type: 'execend', start: end.start, end: end.end, word: end, batch: o.batch });
        } else o.noEnd = true;
      } else takeNext(ctx, o);
      // -fprintf は、ファイルのあとに形も書く
      if (v === '-fprintf') {
        const form = words[ctx.i];
        if (form) { ctx.i++; o.form = form; o.end = form.end; } else o.missing = true;
      }
    }
  }

  function runDd(ctx, spec) {
    for (const w of ctx.words.slice(1)) {
      const m = /^([a-z]+)=/.exec(w.value);
      const opt = m && spec.optMap.get(m[1]);
      if (!opt) { ctx.info.items.push({ type: 'unknown', reason: 'opt', name: w.value, start: w.start, end: w.end, word: w, spec }); continue; }
      const k = m[0].length;
      const o = push(ctx.info, makeOpt(spec, opt, m[1], w.start, w.start + k - 1, w));
      setValue(o, w.value.slice(k), w.text.slice(k), w.start + k, w.end, w, true);
    }
    ctx.i = ctx.words.length;
  }

  function runTest(ctx) {
    for (const w of ctx.words.slice(1)) ctx.info.items.push({ type: 'testword', start: w.start, end: w.end, word: w });
    ctx.i = ctx.words.length;
  }

  // ---------- 中で動く別のコマンド ----------

  // 中のコマンドを、シェルが自分で動かすもの。sudo、env、xargs、command などは、別のプログラムや、もとのコマンドを探すので、関数は動かない
  const BY_SHELL = /^(?:time|eval|noglob|nocorrect)$/;
  function nestWords(ctx, words, extra) {
    /** @type {ShellSimple} */
    const node = { type: 'simple', assigns: [], words, redirs: [], start: words[0].start, end: words[words.length - 1].end };
    // 値を入れて読み直すときも分かるように、文のほうに印を付ける
    if (ctx.info.node.far || ctx.info.spec && !BY_SHELL.test(ctx.info.name || '')) node.far = true;
    const nested = { type: 'command', node, info: analyze(node, ctx.funcs), start: node.start, end: node.end, ...extra };
    ctx.info.nested.push(nested);
    ctx.info.items.push({ type: 'nest', start: node.start, end: node.end, nested });
    return nested;
  }

  // 引用符で囲んだ 1 つの語の中身をコマンドとして読む
  // zsh として動くか。zsh --emulate sh は、sh と同じに動く
  /** @param {CommandInfo} info */
  const speaksZsh = (info) => info.name === 'zsh' && !info.opts.some((o) => o.key === '--emulate' && o.value && !/^z/.test(o.value));
  // emulate sh -c は、今の zsh のまま、sh に近い動きになる。パイプと > の両方には渡らず、変数の値を空白で分ける
  /** @param {CommandInfo} info */
  const asSh = (info) => info.name === 'emulate' && info.operands.length > 0 && /^(?:sh|bash|ksh|csh)$/.test(info.operands[0].word.value);
  // zsh -c なら zsh、bash -c や sh -c なら bash の書き方で読む。ssh の先などは、中身から決める
  /** @param {CommandInfo} info @param {() => any} fn */
  function inShell(info, fn) {
    const zsh = speaksZsh(info) ? true : root.ShellParse.SHELL.test(info.name || '') || asSh(info) ? false : /^(?:ssh|su)$/.test(info.name || '') ? null
      // eval と emulate zsh は、今のシェルで動く
      : /^(?:eval|emulate|trap)$/.test(info.name || '') && /** @type {any} */ (info.node).zsh ? true : undefined;
    return zsh === undefined ? fn() : root.ShellParse.within(zsh, fn);
  }
  /** @param {any} ctx @param {ShellWord} word @param {any} [extra] */
  function nestScript(ctx, word, extra) { return inShell(ctx.info, () => readNested(ctx, word, extra)); }
  // eval は今のシェルで動くので、set -f などの続きとして読む。sh -c と bash -f -c は、新しく始まる
  /** @param {CommandInfo} info @param {any} result @param {string} src */
  function carry(info, result, src) {
    const from = /^(?:eval|trap)$/.test(info.name || '') ? /** @type {any} */ (info.node).still : /^(?:sh|dash|bash)$/.test(info.name || '') ? { off: info.items.some((i) => i.name === '-f'), posix: info.name !== 'bash' || info.items.some((i) => i.name === '--posix') } : null;
    if (from && (from.off || from.posix)) root.ShellParse.settle(result.ast, from, src);
    return result;
  }
  function readNested(ctx, word, extra) {
    const p = word.parts.length === 1 ? word.parts[0] : null;
    let result;
    let detached = false;
    if (p && p.type === 'single' && !p.ansi) result = parse(p.value, p.start + 1);
    else if (p && p.type === 'double' && !/\\/.test(word.text)) result = parse(word.text.slice(1, -1), p.start + 1);
    else if (p && p.type === 'text') result = parse(p.value, p.start);
    else { result = parse(word.value, 0); detached = true; }
    carry(ctx.info, result, word.value);
    const nested = { type: 'script', ast: result.ast, errors: result.errors, detached, start: word.start, end: word.end, source: detached ? word.value : null, word, ...extra };
    ctx.info.nested.push(nested);
    ctx.info.items.push({ type: 'nest', start: word.start, end: word.end, nested });
    return nested;
  }

  // ssh host <<EOF や bash <<EOF のように、入力をコマンドとして実行するか
  function runsInput(i) {
    const has = (...keys) => i.opts.some((o) => keys.includes(o.key));
    if (i.nested.length || !i.spec) return false;
    if (i.name === 'ssh') return i.operands.length === 1 && !has('-N', '-f');
    if (i.name === 'su') return !has('-c');
    return root.ShellParse.SHELL.test(i.name) && !has('-c', '-n') && (!i.operands.length || has('-s'));
  }
  // ヒアドキュメントの中身をコマンドとして読む
  function nestDoc(info, node) {
    const doc = root.ShellParse.docOf(node);
    if (!doc) return;
    let i = info;
    while (i.nested.length === 1 && i.nested[0].type === 'command') i = i.nested[0].info;
    if (!runsInput(i)) return;
    // <<EOF の中の \$x は、中のシェルには $x と渡る
    const text = doc.target && doc.target.quoted ? doc.body.text : doc.body.text.replace(/\\(?:\n|([$`\\]))/g, (/** @type {string} */ _, /** @type {string} */ c) => c || '');
    const detached = text !== doc.body.text;
    const result = carry(i, inShell(i, () => parse(text, detached ? 0 : doc.body.start)), text);
    const nested = { type: 'script', ast: result.ast, errors: result.errors, detached, start: doc.body.start, end: doc.body.end, source: detached ? text : null, note: i.name === 'ssh' ? 'つないだ先のマシンで実行する' : '' };
    i.nested.push(nested);
    i.items.push({ type: 'nest', start: nested.start, end: nested.end, nested });
  }

  // tmux new \; split-window のように、区切りのあとに同じコマンドの次の操作を書いたもの
  function nestNext(ctx) {
    const { info, words } = ctx;
    addOperand(ctx, words[ctx.i++], { fixedRole: '操作の区切り' });
    const rest = words.slice(ctx.i);
    ctx.i = words.length;
    if (!rest.length) return;
    /** @type {ShellSimple} */
    const node = { type: 'simple', assigns: [], words: [info.nameWord, ...rest], redirs: [], start: rest[0].start, end: rest[rest.length - 1].end };
    const inner = analyze(node, ctx.funcs);
    inner.items = inner.items.filter((i) => i.type !== 'name');
    inner.follows = true;
    const nested = { type: 'command', node, info: inner, start: node.start, end: node.end, note: '続けて行う操作' };
    info.nested.push(nested);
    info.items.push({ type: 'nest', start: node.start, end: node.end, nested });
  }

  function nestFrom(ctx, spec) {
    let rest = ctx.words.slice(ctx.i);
    // tmux の \; の前まで
    const next = ctx.info.spec.chain ? rest.findIndex((w) => w.value === ';') : -1;
    if (next >= 0) {
      const own = ctx.words;
      ctx.words = own.slice(0, ctx.i + next);
      if (next > 0) nestFrom(ctx, spec);
      ctx.words = own;
      nestNext(ctx);
      return;
    }
    // parallel の ::: のように、中のコマンドの終わりの印があるもの
    const stop = spec.nestUntil ? rest.findIndex((w) => spec.nestUntil.test(w.value)) : -1;
    if (stop === 0) return;
    if (stop > 0) rest = rest.slice(0, stop);
    ctx.i += rest.length;
    const extra = { note: spec.nestNote || '' };
    if (spec.nestString && rest.length === 1 && rest[0].quoted) nestScript(ctx, rest[0], extra);
    else nestWords(ctx, rest, extra);
    for (; ctx.i < ctx.words.length; ctx.i++) addOperand(ctx, ctx.words[ctx.i], { fixedRole: spec.nestUntil.test(ctx.words[ctx.i].value) ? '渡すものの始まり' : '渡すもの' });
  }

  // eval のように、引数をつなげた文字をコマンドとして読むもの。はじめが変数などで決まるときは読まない
  function nestJoined(info) {
    const list = info.operands;
    if (!list.length || /^"?[$`]/.test(list[0].word.text)) return;
    for (const o of list) o.role = { name: 'コマンド', kind: 'script' };
    if (list.length === 1) { nestScript({ info }, list[0].word, { note: '' }); return; }
    // 並べた言葉は、空白でつないで、1 つの文字として読み直す。書いてあるとおりにつながるなら、どこに書いたかも分かる
    const first = list[0].word, last = list[list.length - 1].word;
    const near = list.every((o, k) => o.word.text === o.word.value && (!k || o.word.start === list[k - 1].word.end + 1));
    const text = list.map((o) => o.word.value).join(' ');
    nestScript({ info }, { ...first, parts: near ? [{ type: 'text', value: text, start: first.start, end: last.end }] : [], value: text, text, end: last.end }, { note: '' });
  }

  // ---------- 引数の役割 ----------

  function assignRoles(info) {
    const spec = info.sub || info.spec;
    const has = (...keys) => info.opts.some((o) => keys.some((k) => root.CommandDict.isOpt(o, k)));
    const roles = typeof spec.roles === 'function' ? root.CommandDict.parseArgs(spec.roles({ has, count: info.operands.length })) : spec.roles;
    info.roles = roles;
    const list = info.operands.filter((o) => {
      // 変数に入れる値として読むのは、env の 変数=値 だけ。コンテナの中のプログラムに渡す ls などは、ただの文字
      if (o.fixedRole) o.role = { name: o.fixedRole, kind: o.fixedRole === '変数=値' ? 'assign' : 'text' };
      return !o.fixedRole;
    });
    const n = list.length;
    const many = roles.findIndex((r) => r.many);
    const after = many < 0 ? 0 : roles.length - many - 1;
    list.forEach((o, k) => {
      if (many < 0) o.role = roles[k] || null;
      else if (k < many) o.role = roles[k];
      else if (after && k >= n - after && k > many) o.role = roles[roles.length - (n - k)];
      else o.role = roles[many];
    });
    for (const o of info.opts) {
      if (o.value !== null && o.opt.arg && o.opt.arg.kind === 'script' && o.valueWord) {
        // -c'ls' のように、くっつけて書いたもの
        const word = o.attached ? { ...o.valueWord, start: o.valueSpan.start, end: o.valueSpan.end, value: o.value, text: o.valueText, parts: [] } : o.valueWord;
        nestScript({ info }, word, { owner: o, note: '' });
      }
    }
    for (const o of info.operands) if (o.role && o.role.kind === 'script' && !/^-?$/.test(o.word.value)) nestScript({ info }, o.word, { note: '' });
  }

  root.CommandAnalyze = { isLate, atInner, speaksZsh, asSh, analyze, read, pieces, wrapAt, commandName, specPath, namesOf, lookupName };
})(typeof window !== 'undefined' ? window : globalThis);
