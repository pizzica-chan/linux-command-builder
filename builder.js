/*
 * 「組み立てる」の欄の操作を、入力欄のコマンドの文字列の書き換えにする。
 *
 * 組み立てた内容を別に持たず、いつもコマンドの文字列だけを書き換える。手で書いた所や、辞書にない所は、そのまま残る。
 * どの関数も { text, at } を返す（at は書き換えた所の終わりの位置）。書き換えられないときは null を返す。
 * cmd は CommandExplain.explain(src).commands の 1 つ。書き換えるたびに位置が変わるので、毎回取り直して渡す
 */
(function (root) {
  'use strict';

  const { parse } = root.ShellParse;

  // ---------- 引用符 ----------

  // 引用符がなくても、書いたままの文字になるもの。日本語などの文字も、引用符は要らない
  const SAFE = /^[\w@%+=:,./^\u0080-\u2fff\u3001-\uffff-]+$/;
  // 値の中の * や $ を、シェルに置き換えさせない種類
  const LITERAL = new Set(['pattern', 'patterns', 'script', 'code', 'sql', 'sed', 'awk', 'jq', 'trset']);
  const GLOBBED = new Set(['path', 'remote']);

  function literal(value, not) {
    // 外側の引用符と同じ文字は、中に書けない
    if (not.includes('"') && value.includes('"')) return null;
    if (!not.includes("'") && !value.includes("'")) return `'${value}'`;
    if (not.includes("'") && value.includes("'")) return null;
    if (!not.includes('"') && !/[$`"\\!]/.test(value)) return `"${value}"`;
    if (!not.includes("'")) return `'${value.replace(/'/g, "'\\''")}'`;
    return null;
  }

  // 1 つの語として読める、引用符の付いた書き方か
  function isQuotedWord(text) {
    if (!/^(?:'[^']*'|"(?:[^"\\]|\\.)*")$/.test(text)) return false;
    const r = parse(`x ${text}`);
    return !r.errors.length;
  }

  // 誤りのない、1 つの語として読めるか
  function isWord(text) {
    const { ast, errors } = parse(`x ${text}`);
    const cmds = !errors.length && ast.items.length === 1 ? ast.items[0].node.cmds : [];
    return cmds.length === 1 && cmds[0].type === 'simple' && cmds[0].words.length === 2 && !cmds[0].redirs.length;
  }

  // value をコマンドの 1 つの語にする。not は外側の引用符と同じなので使えない引用符
  function quote(value, kind = 'text', not = '') {
    let word = quoted(value, kind, not);
    // 閉じていない $( や ${ や ` は、置き換える書き方にならないので、ただの文字として囲む
    if (word !== null && /[$`]/.test(value) && !isWord(word)) word = literal(value, not);
    return word === null || fits(word, not) ? word : null;
  }
  // 引用符の中に書いたコマンドの一部として、そのまま入れられるか
  function fits(word, not) {
    if ([...not].some((q) => word.includes(q) && !(q === '"' && !/"/.test(word)))) return false;
    // " の中では、' で囲んだ $ や ` も、外側のシェルが置き換える。\ も、$ などの前では消える
    return !not.includes('"') || !(word.match(/'[^']*'/g) || []).some((s) => /\$[\w{(@*#?!$-]|`|\\[$`"\\\n]/.test(s));
  }
  function quoted(value, kind, not) {
    if (value === '') return not.includes("'") ? '""' : "''";
    // 改行があっても、$ の扱いは 1 行のときと同じにする
    if (/[\n\r]/.test(value) && (LITERAL.has(kind) || !/[$`]/.test(value))) return literal(value, not);
    if (value === '{}') return value;
    if (isQuotedWord(value) && !not.includes(value[0])) return value;
    // "$HOME"/*.log のように、変数だけを引用符で囲んで書いたもの
    if (GLOBBED.has(kind) && /^"\$[^"]*"[^\s"'$`\\]*$/.test(value)) return value;
    if (LITERAL.has(kind)) return SAFE.test(value) ? value : literal(value, not);
    // ~/ は、引用符で囲むとホームにならない
    const home = /^~(?:[\w.-]*)(?=\/|$)/.exec(value);
    const head = home ? home[0] : '';
    const rest = value.slice(head.length);
    if (!rest) return head;
    if (SAFE.test(rest)) return head + rest;
    if (/[$`]/.test(rest)) {
      // 変数を使うときは、値に空白があっても 1 つの語のままになるように " で囲む
      if (not.includes('"')) return /[\s'"]/.test(rest) ? null : head + rest;
      // $HOME/*.log のように、変数と * だけのときは、* を引用符の外に出す
      if (GLOBBED.has(kind) && /[*?]/.test(rest) && /^(?:[^$`*?[\]{}'"\\]|\$\w+|\$\{\w+\}|[*?])+$/.test(rest)) {
        const cutAt = head ? 1 : 0;
        const parts = rest.slice(cutAt).split(/([*?]+)/).map((p, k) => (!p || k % 2 ? p : /\$/.test(p) ? p.replace(/^(.*\$(?:\w+|\{\w+\}))(.*)$/, (_, a, b) => (SAFE.test(b) || !b ? `"${a}"${b}` : `"${a}${b}"`)) : SAFE.test(p) ? p : literal(p, not)));
        if (!parts.includes(null)) return head + rest.slice(0, cutAt) + parts.join('');
      }
      const body = head ? rest.replace(/^\//, '') : rest;
      // $( ) の中の " は、外側の " とは別のものなので、そのまま書ける
      if (/\$\(|`/.test(body)) {
        const r = parse(`x "${body}"`);
        const node = !r.errors.length && r.ast.items.length === 1 ? r.ast.items[0].node.cmds[0] : null;
        if (node && node.type === 'simple' && node.words.length === 2 && node.words[1].parts.length === 1) return `${head}${head ? '/' : ''}"${body}"`;
      }
      // " の中の ! は、端末で打つと、前に打ったコマンドに置き換わる
      return `${head}${head ? '/' : ''}"${body.replace(/(\\|")/g, '\\$1').replace(/!+(?![\s=(]|$)/g, (m) => `"'${m}'"`)}"`;
    }
    if (GLOBBED.has(kind) && /[*?[{]/.test(rest)) {
      // * などは引用符の外に出し、空白のある所だけを囲む
      const parts = rest.split(/(\[[^\]\s]+\]|\{[^{}\s]*(?:,|\.\.)[^{}\s]*\}|[*?]+)/);
      const out = parts.map((p, k) => (!p ? '' : k % 2 || SAFE.test(p) ? p : literal(p, not)));
      return out.includes(null) ? null : head + out.join('');
    }
    if (head) {
      const body = literal(rest.replace(/^\//, ''), not);
      return body && `${head}/${body}`;
    }
    return literal(rest, not);
  }

  // sh -c '…' の中のコマンドを書き換えるとき、外側の引用符は使えない
  function outerQuotes(src, cmd) {
    let out = '';
    for (let c = cmd; c.parent; c = c.parent) {
      for (const n of c.parent.info.nested) {
        if (n.type === 'script' && n.start <= cmd.node.start && cmd.node.start < n.end && /['"]/.test(src[n.start])) out += src[n.start];
      }
    }
    return out;
  }

  // 欄に出す値。raw は変数などを含むので、書いたままの形で見せるとき
  function shownValue(word, kind) {
    if (!word) return { text: '', raw: false };
    if (!word.dynamic) {
      const again = quote(word.value, kind);
      if (again !== null) {
        const r = parse(`x ${again}`);
        const w = r.ast && r.ast.items.length ? r.ast.items[0].node.cmds[0].words[1] : null;
        if (w && w.value === word.value && w.glob === word.glob && w.tilde === word.tilde && w.brace === word.brace) return { text: word.value, raw: false };
      }
    }
    return { text: word.text, raw: true };
  }

  // 書いたままの形で直しているときは、1 つの語として読めるかぎり、そのまま使う
  function toWord(src, cmd, value, kind, raw) {
    if (raw && value) {
      const r = parse(`x ${value}`);
      const line = r.ast && r.ast.items.length === 1 && !r.errors.length ? r.ast.items[0].node.cmds : null;
      if (line && line.length === 1 && line[0].type === 'simple' && line[0].words.length === 2 && !line[0].redirs.length && fits(value, outerQuotes(src, cmd))
        // find -name *.log のように、囲まないとシェルが先に広げてしまうものは、直したときに引用符で囲む
        && !(LITERAL.has(kind) && line[0].words[1].glob && !line[0].words[1].dynamic)) return value;
    }
    return quote(value, kind, outerQuotes(src, cmd));
  }

  // ---------- 文字列の書き換え ----------

  function apply(src, edits) {
    if (!edits || edits.some((e) => !e || e.text === null || e.text === undefined)) return null;
    const list = edits.slice().sort((a, b) => a.start - b.start);
    let text = '';
    let pos = 0;
    let at = 0;
    for (const e of list) {
      if (e.end < pos || e.start < pos && e.text) continue; // 範囲が重なったとき
      text += src.slice(pos, Math.max(pos, e.start)) + e.text;
      at = text.length;
      pos = Math.max(pos, e.end);
    }
    return { text: text + src.slice(pos), at };
  }

  // 前の空白と、行の続きの \ も一緒に消す
  function cut(src, start, end) {
    const before = /(?:[ \t]|\\\r?\n)+$/.exec(src.slice(0, start));
    if (before) return { start: start - before[0].length, end, text: '' };
    const after = /^(?:[ \t]|\\\r?\n)+/.exec(src.slice(end));
    return { start, end: end + (after ? after[0].length : 0), text: '' };
  }

  const editable = (cmd) => !cmd.detached && !cmd.escaped;
  const specOf = (info) => info.sub || info.spec;

  // 1 つのオプションが、値や、find の -exec の終わりの印まで含めて占める範囲の終わり
  function endOf(info, item) {
    let end = item.valueWord && !item.attached ? item.valueWord.end : item.word.end;
    if (item.opt.arg && item.opt.arg.kind === 'cmd') {
      const k = info.items.indexOf(item);
      for (const x of info.items.slice(k + 1)) {
        if (x.type === 'opt') break;
        end = Math.max(end, x.end);
        if (x.type === 'execend') break;
      }
    }
    return end;
  }

  // ---------- オプション ----------

  function removeEdits(src, cmd, item) {
    const w = item.word;
    if (!item.bundle) return [cut(src, w.start, endOf(cmd.info, item))];
    if (w.text !== w.value && !item.attached) return null;
    const at = item.end - 1;
    const to = item.attached ? w.end : item.end;
    const left = src.slice(w.start, at) + src.slice(to, w.end);
    const edits = [/^-?$/.test(left) ? cut(src, w.start, w.end) : { start: at, end: to, text: '' }];
    if (item.valueWord && !item.attached) edits.push(cut(src, item.valueWord.start, item.valueWord.end));
    return edits;
  }

  // 同じオプションを、書いてある数だけすべて消す
  function removeOption(src, cmd, items) {
    if (!editable(cmd)) return null;
    // 1 つのまとまりから 2 つ以上消すと位置がずれるので、後ろから 1 つずつ消して読み直す
    const item = items[items.length - 1];
    return apply(src, removeEdits(src, cmd, item));
  }

  // 名前と値をつなげた形。値がないときは value に null を渡す
  function optionText(spec, opt, word, preferred) {
    const names = opt.names;
    if (spec.style === 'dd') return `${names[0]}=${word === null ? '' : word}`;
    if (word === null) return preferred || names[0];
    if ((spec.glued || []).includes(names[0])) return names[0] + word;
    if (opt.arg.optional) {
      const short = names.find((n) => (spec.shortOptional || []).includes(n));
      const next = names.find((n) => (spec.valueNext || []).includes(n) || (/^[-+]?\d+$/.test(word) && (spec.valueNextSigned || []).includes(n)));
      if (short && !next) return short + word;
      if (next) return `${next} ${word}`;
      const long = names.find((n) => n.startsWith('--'));
      // ip -color=never のように、- 1 つの名前でも = でつなぐもの
      return long || spec.eqOnly ? `${long || names[names.length - 1]}=${word}` : `${names[0]} ${word}`;
    }
    const name = preferred || names[0];
    return name.startsWith('--') && spec.eq ? `${name}=${word}` : `${name} ${word}`;
  }

  // find の条件のうち、見つけたあとの動作。条件はこれより前に置かないと、絞り込む前に動作が起きる
  const FIND_ACTION = /^-(?:delete|exec|execdir|ok|okdir|print|print0|printf|fprint|fprint0|fprintf|ls|fls|quit)$/;
  const FIND_GLOBAL = /^-(?:maxdepth|mindepth|depth|xdev|mount|daystart|noleaf|regextype)$/;

  // find の条件に -o や , があるとき、全体を ( ) で囲んでから加える。そのまま加えると、いちばん後ろの条件だけに付く
  function findGroup(cmd, spec, opt, text) {
    const { info } = cmd;
    if (spec.style !== 'find' || spec.preOpts.includes(opt.names[0]) || FIND_GLOBAL.test(opt.names[0])) return null;
    let depth = 0;
    let split = false;
    /** @type {any[]} */
    const list = info.items.filter((i) => (i.type === 'opt' && !spec.preOpts.includes(i.name) && !FIND_GLOBAL.test(i.name)) || i.type === 'findsym');
    for (const i of list) {
      const v = i.word.value;
      if (i.type === 'findsym') { if (v === '(') depth++; else if (v === ')') depth--; else if (v === ',' && !depth) split = true; } else if (!depth && (v === '-o' || v === '-or')) split = true;
    }
    if (!split) return null;
    const start = list[0].start;
    const end = Math.max(...list.map((i) => (i.type === 'opt' ? endOf(info, i) : i.end)));
    return FIND_ACTION.test(opt.names[0])
      ? [{ start, end: start, text: '\\( ' }, { start: end, end, text: ` \\) ${text}` }]
      : [{ start, end: start, text: `${text} \\( ` }, { start: end, end, text: ' \\)' }];
  }

  function placeFor(src, cmd, spec, opt) {
    const { info } = cmd;
    const items = info.items;
    if (spec.style === 'find') {
      if (spec.preOpts.includes(opt.names[0])) return info.nameWord.end;
      const isOpt = (i) => i.type === 'opt' && !spec.preOpts.includes(i.name);
      const firstTest = items.find((i) => isOpt(i) || i.type === 'findsym' || i.type === 'unknown');
      const paths = items.filter((i) => i.type === 'arg' && (!firstTest || i.start < firstTest.start));
      const pre = items.filter((i) => i.type === 'end' || i.type === 'opt' && spec.preOpts.includes(i.name));
      const start = Math.max(info.nameWord.end, ...paths.map((i) => i.end), ...pre.map((i) => i.end));
      if (FIND_GLOBAL.test(opt.names[0])) return start;
      const last = Math.max(start, ...items.map((i) => (i.type === 'opt' ? endOf(info, i) : i.end)));
      if (FIND_ACTION.test(opt.names[0])) return last;
      const action = items.find((i) => i.type === 'opt' && FIND_ACTION.test(i.name));
      return action ? src.slice(0, action.word.start).replace(/(?:\s|\\\r?\n)+$/, '').length : last;
    }
    // zip の -x のように、次のオプションまでをすべて値とするものは、引数より前に置くと、引数まで値になってしまう
    if (spec.style === 'dd' || (opt.arg && opt.arg.kind === 'patterns') || (spec.many || []).some((n) => opt.names.includes(n))) return Math.max(...items.map((i) => (i.type === 'opt' ? endOf(info, i) : i.end)));
    const sub = items.filter((i) => i.type === 'sub').find((i) => i.spec === spec);
    let at = sub ? sub.end : info.nameWord.end;
    const stop = items.find((i) => i.type === 'opt' && (spec.endAfter || []).includes(i.key));
    for (const i of items) {
      if (stop && i.start >= stop.start) break;
      if (i.type === 'end' || i.type === 'nest') break;
      // 引数のあとに書いてあるオプションにはそろえない（引数の前に入れるほうが、読みやすい）
      if (i.type === 'arg') { if ((spec.style || 'gnu') === 'posix' || info.opts.length) break; continue; }
      if (i.spec && i.spec !== spec) continue;
      if (i.type === 'opt') at = Math.max(at, endOf(info, i));
      else if (['num', 'signal', 'unknownvalue'].includes(i.type) || (i.type === 'unknown' && i.reason === 'opt')) at = Math.max(at, i.end);
    }
    return at;
  }

  const isShort = (n) => /^-[A-Za-z0-9]$/.test(n);

  // 値のない短いオプションを -la のように、今あるまとまりに加えられるなら、入れる位置を返す
  function bundlePlace(cmd, spec, opt) {
    const style = spec.style || 'gnu';
    if (!['gnu', 'posix', 'tar'].includes(style) || opt.arg || !isShort(opt.names[0])) return null;
    const { info } = cmd;
    const groups = new Map();
    for (const o of info.opts) {
      if (!isShort(o.opt.names.includes(o.name) ? o.name : `-${o.name}`) || o.spec !== spec) continue;
      if (!groups.has(o.word)) groups.set(o.word, []);
      groups.get(o.word).push(o);
    }
    for (const [w, list] of groups) {
      if (w.text !== w.value) continue;
      if (info.items.some((i) => i.word === w && i.type === 'unknown')) continue;
      // 値を取る文字は最後に置くので、その前に入れる
      const taker = list.find((o) => o.opt.arg);
      if (taker && taker.opt.arg.optional) continue;
      // 値を取るオプションだけの語（-n 5 など）には加えない
      if (list.length === 1 && taker && info.oldStyle !== w) continue;
      return taker ? taker.end - 1 : list[list.length - 1].end;
    }
    return null;
  }

  // 値を書かないと加えられないか。次の語を値として読むもの（set -o など）は、省くと引数が値になってしまう
  function needsValue(spec, opt) {
    return Boolean(opt.arg && (!opt.arg.optional || opt.names.some((n) => (spec.valueNext || []).includes(n))));
  }

  // - で始まる値は、オプションとして読まれることがある。書き換えた形を順に読み直して、はじめに思ったとおりに読めたものを使う。
  // どれも読めなければ null。同じコマンドが見つからなければ、確かめようがないので、1 つ目を使う
  /** @param {any} cmd @param {(any)[]} tries @param {(c: any) => boolean} ok */
  function firstRead(cmd, tries, ok) {
    const list = tries.filter(Boolean);
    for (const t of list) {
      const c = root.CommandExplain.explain(t.text).commands.find((/** @type {any} */ x) => !x.detached && x.node.start === cmd.node.start && x.info.name === cmd.info.name);
      if (!c) return list[0];
      if (ok(c)) return t;
    }
    return null;
  }
  const dashed = (/** @type {string} */ value) => /^-./.test(value);
  const keysOf = (/** @type {any} */ info) => info.opts.map((/** @type {any} */ o) => o.key).join(' ');

  // value が null のときは、値なしで加える
  function addOption(src, cmd, spec, opt, value) {
    if (!editable(cmd) || (value === null && needsValue(spec, opt))) return null;
    if (value === null) {
      const at = bundlePlace(cmd, spec, opt);
      if (at !== null) return apply(src, [{ start: at, end: at, text: opt.names[0][1] }]);
    }
    const word = value === null ? null : toWord(src, cmd, value, opt.arg.kind);
    if (value !== null && word === null) return null;
    if (value !== null && dashed(value) && opt.arg.kind !== 'cmd') {
      // --name=-x や -n-x のように、くっつけて書けば、値だと分かる
      const forms = [optionText(spec, opt, word), ...opt.names.flatMap((/** @type {string} */ n) => (n.startsWith('--') ? [`${n}=${word}`] : /^-[^-]$/.test(n) ? [`${n}${word}`] : []))];
      const at = placeFor(src, cmd, spec, opt);
      return firstRead(cmd, forms.map((t) => apply(src, [{ start: at, end: at, text: ` ${t}` }])), (c) => c.info.opts.some((/** @type {any} */ o) => o.key === opt.key && o.value === value));
    }
    let text = optionText(spec, opt, word);
    if (opt.arg && opt.arg.kind === 'cmd') text = `${opt.names[0]} ${value} {} \\;`;
    const group = findGroup(cmd, spec, opt, text);
    if (group) return apply(src, group);
    const at = placeFor(src, cmd, spec, opt);
    return apply(src, [{ start: at, end: at, text: ` ${text}` }]);
  }

  function setOptionValue(src, cmd, item, value, raw) {
    if (!editable(cmd)) return null;
    const { spec, opt } = item;
    if (value === '' && opt.arg.optional) {
      if (!item.valueSpan) return apply(src, []);
      if (!item.attached) return apply(src, [cut(src, item.valueSpan.start, item.valueSpan.end)]);
      const eq = src[item.valueSpan.start - 1] === '=' ? 1 : 0;
      return apply(src, [{ start: item.valueSpan.start - eq, end: item.valueSpan.end, text: '' }]);
    }
    const word = toWord(src, cmd, value, opt.arg.kind, raw);
    if (word === null) return null;
    if (item.valueSpan) {
      const plain = apply(src, [{ start: item.valueSpan.start, end: item.valueSpan.end, text: word }]);
      if (!dashed(value) || item.attached || raw) return plain;
      return firstRead(cmd, [plain, apply(src, [{ start: item.word.end, end: item.valueSpan.end, text: `${item.name.startsWith('--') ? '=' : ''}${word}` }])], (c) => c.info.opts.some((/** @type {any} */ o) => o.key === item.key && o.value === value));
    }
    if (item.missing) return apply(src, [{ start: item.word.end, end: item.word.end, text: ` ${word}` }]);
    // 値を省いて書いてあったもの。値を付けられる書き方に替える
    const text = optionText(spec, opt, word);
    if (!item.bundle) return apply(src, [{ start: item.word.start, end: item.word.end, text }]);
    const edits = removeEdits(src, cmd, item);
    return edits && apply(src, [...edits, { start: item.word.end, end: item.word.end, text: ` ${text}` }]);
  }

  // 辞書にないオプションや、-9 のような数を語ごと消す
  function removeItem(src, cmd, item) {
    if (!editable(cmd)) return null;
    return apply(src, [cut(src, item.word.start, item.word.end)]);
  }

  // ---------- 引数 ----------

  const operandsOf = (info) => info.operands.filter((o) => !o.fixedRole);

  // - で始まる引数。そのままでオプションと読まれるなら、はじめの引数の前に -- を足す
  /** @param {string} src @param {any} cmd @param {any} result @param {number} k 何番目の引数か @param {string} value @param {number} first */
  function asOperand(src, cmd, result, k, value, first) {
    const ended = `${result.text.slice(0, first)}-- ${result.text.slice(first)}`;
    return firstRead(cmd, [result, { text: ended, at: result.at + 3 }], (c) => {
      const list = operandsOf(c.info);
      return list[k] && list[k].word.value === value && keysOf(c.info) === keysOf(cmd.info);
    });
  }

  function setOperand(src, cmd, operand, value, raw) {
    if (!editable(cmd)) return null;
    const list = operandsOf(cmd.info);
    // 後ろに引数が残っているときに語ごと消すと、次の引数が代わりになってしまうので、空の引数にする
    if (value === '' && operand === list[list.length - 1]) return apply(src, [cut(src, operand.word.start, operand.word.end)]);
    const kind = operand.role ? operand.role.kind : 'text';
    let word = toWord(src, cmd, value, kind, raw);
    if (word === null) return null;
    if (/^-./.test(word) && GLOBBED.has(kind)) word = `./${word}`;
    const result = apply(src, [{ start: operand.word.start, end: operand.word.end, text: word }]);
    return dashed(value) && !raw && !word.startsWith('./') ? asOperand(src, cmd, result, list.indexOf(operand), value, list[0].word.start) : result;
  }

  function removeOperand(src, cmd, operand) {
    if (!editable(cmd)) return null;
    return apply(src, [cut(src, operand.word.start, operand.word.end)]);
  }

  // roleIndex 番目の役割の引数を加える
  function addOperand(src, cmd, roleIndex, value) {
    if (!editable(cmd) || value === '') return null;
    const { info } = cmd;
    const roles = info.roles || [];
    const role = roles[roleIndex];
    let word = toWord(src, cmd, value, role ? role.kind : 'text');
    if (word === null) return null;
    if (/^-./.test(word) && role && GLOBBED.has(role.kind)) word = `./${word}`;
    const done = (/** @type {any} */ edit, /** @type {number} */ k) => {
      const result = apply(src, [edit]);
      // 1 つ目の引数の位置。まだなければ、今足したもの
      return dashed(value) && !word.startsWith('./') ? asOperand(src, cmd, result, k, value, k ? operandsOf(info)[0].word.start : edit.start + (edit.text[0] === ' ' ? 1 : 0)) : result;
    };
    const list = operandsOf(info);
    const before = list.filter((o) => roles.indexOf(o.role) <= roleIndex && o.role);
    const after = list.find((o) => roles.indexOf(o.role) > roleIndex);
    let at;
    if (before.length) at = before[before.length - 1].word.end;
    else if (after) return done({ start: after.word.start, end: after.word.start, text: `${word} ` }, list.indexOf(after));
    else if (specOf(info).style === 'find') {
      const first = info.items.find((i) => i.type === 'opt' && !info.spec.preOpts.includes(i.name) || i.type === 'findsym');
      if (first) return apply(src, [{ start: first.start, end: first.start, text: `${word} ` }]);
      at = Math.max(...info.items.map((i) => i.end));
    } else {
      at = Math.max(...info.items.filter((i) => i.type !== 'nest').map((i) => (i.type === 'opt' ? endOf(info, i) : i.end)));
      const nest = info.items.find((i) => i.type === 'nest');
      if (nest && nest.start < at) at = info.nameWord.end;
    }
    return done({ start: at, end: at, text: ` ${word}` }, before.length ? list.indexOf(before[before.length - 1]) + 1 : 0);
  }

  // ---------- コマンドとサブコマンド ----------

  function setName(src, cmd, name) {
    if (!editable(cmd)) return null;
    return apply(src, [{ start: cmd.info.nameWord.start, end: cmd.info.nameWord.end, text: name }]);
  }

  // level は、いくつ目のサブコマンドか（docker compose up の compose が 0）
  function setSub(src, cmd, level, name) {
    if (!editable(cmd)) return null;
    const { info } = cmd;
    const subs = info.items.filter((i) => i.type === 'sub');
    if (subs[level]) {
      // 下のサブコマンドは別のものを選んだら合わなくなるので消す
      const last = subs[subs.length - 1];
      return apply(src, [{ start: subs[level].start, end: last.end, text: name }]);
    }
    const bad = info.items.find((i) => i.type === 'unknownsub');
    if (bad) return apply(src, [{ start: bad.start, end: bad.end, text: name }]);
    const parent = level ? subs[level - 1].spec : info.spec;
    const at = Math.max(level ? subs[level - 1].end : info.nameWord.end, ...info.opts.filter((o) => o.spec === parent).map((o) => endOf(info, o)));
    return apply(src, [{ start: at, end: at, text: ` ${name}` }]);
  }

  // 中のコマンドを書くのは、何番目の引数か。command -v のように、今のオプションでは何も動かさないなら undefined
  /** @param {any} cmd @returns {number | undefined} */
  function innerFrom({ info }) {
    const { nest } = specOf(info);
    return typeof nest === 'function' ? nest({ has: (/** @type {string[]} */ ...keys) => info.opts.some((/** @type {any} */ o) => keys.some((k) => o.opt.names.includes(k))), args: info.operands.map((/** @type {any} */ o) => o.word.value) }) : nest;
  }
  // 中で動かすコマンドとして、name を書けるか。builtin のあとは、シェルの組み込みコマンドだけ
  /** @param {any} cmd @param {string} name @returns {boolean} */
  const canInner = (cmd, name) => innerFrom(cmd) !== undefined && (cmd.info.name !== 'builtin' || root.CommandDict.isBuiltin(name));

  // 中のコマンドより先に書く引数（timeout の時間や、ssh の相手）のうち、まだ書いていないものの名前。なければ空
  /** @param {any} cmd @returns {string} */
  function beforeInner(cmd) {
    const role = (cmd.info.roles || [])[cmd.info.operands.length];
    return Number(innerFrom(cmd)) > cmd.info.operands.length ? role && role.name || '引数' : '';
  }

  // sudo のように、中で別のコマンドを動かすものに、中のコマンドを書き足す
  function addInner(src, cmd, text) {
    if (beforeInner(cmd) || !canInner(cmd, text.split(/\s/)[0]) || !editable(cmd)) return null;
    const at = Math.max(...cmd.info.items.map((i) => (i.type === 'opt' ? endOf(cmd.info, i) : i.end)));
    return apply(src, [{ start: at, end: at, text: ` ${text}` }]);
  }

  // ---------- つなぐ ----------

  // sudo や xargs の中のコマンドなら、その外側のコマンド
  function outermost(cmd) {
    let c = cmd;
    while (c.parent && !c.node.pipeline) c = c.parent;
    return c;
  }

  const LINKS = { '|': 'cmd', '&&': 'line', '||': 'line', ';': 'line' };

  // && や ; でつなぐときは、今の && や || の並びの、最後に足す。途中に挟むと、前からあったコマンドの動く条件が変わる
  /** @param {string} src @param {any} cmd @param {string} op @param {string} text @param {any[]} asts */
  function append(src, cmd, op, text, asts) {
    if (!editable(cmd) || !LINKS[op]) return null;
    const c = outermost(cmd);
    if (!c.node.pipeline) return null;
    let at = LINKS[op] === 'cmd' ? c.node.end : c.node.pipeline.end;
    const f = LINKS[op] === 'line' && listOf(rootsOf(c, asts), c.node.pipeline);
    if (f) {
      let k = f.i;
      while (f.items[k].op && /^(?:&&|\|\|)$/.test(f.items[k].op.text) && f.items[k + 1]) k++;
      const last = f.items[k];
      at = last.node.end;
      // a & のあとに ; でつなぐと、a が裏で動かなくなるので、& の後ろに書く
      if (op === ';' && last.op && last.op.text === '&') return apply(src, [{ start: last.op.end, end: last.op.end, text: ` ${text}${f.items[k + 1] && !/^\s*\n/.test(src.slice(last.op.end)) ? ';' : ''}` }]);
    }
    return apply(src, [{ start: at, end: at, text: `${op === ';' ? '' : ' '}${op} ${text}` }]);
  }

  // つないだことで、すぐ後ろの && や || の決まり方が変わるときに、それを知らせる文。変わらなければ空。パイプの成否は、最後のコマンドで決まる
  /** @param {any} cmd @param {string} op @param {string} text @param {any[]} asts @returns {string} */
  function shifted(cmd, op, text, asts) {
    const c = outermost(cmd), line = c.node.pipeline, f = op === '|' && line && line.cmds[line.cmds.length - 1] === c.node && listOf(rootsOf(c, asts), line);
    const next = f && f.items[f.i].op && f.items[f.i + 1] && /^(?:&&|\|\|)$/.test(f.items[f.i].op.text) ? f.items[f.i].op.text : '';
    return next || f && f.cond ? `${next ? `このあとの ${next} ` : 'この条件'}は、${c.info.name} ではなく、${text.trim().split(/\s/)[0]} が成功したかで決まるようになりました` : '';
  }

  // a から b までに書いてあるヒアドキュメントの、本文の範囲。本文は、別の行にある
  function bodiesIn(src, asts, a, b) {
    const out = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'redir' && n.body && n.bodyEnd !== undefined && n.start >= a && n.start < b) out.push({ start: n.body.start - 1, end: n.bodyEnd, text: '' });
      for (const [key, v] of Object.entries(n)) if (key !== 'pipeline' && typeof v === 'object') walk(v);
    };
    walk(asts);
    return out;
  }
  // コマンドの並びを探し始める所。sh -c '…' の中のコマンドは、その中身から探す
  /** @param {any} c @param {any[]} asts */
  function rootsOf(c, asts) {
    const roots = [...asts];
    for (let p = c.parent; p; p = p.parent) for (const n of p.info.nested) if (n.type === 'script' && n.ast && !n.detached) roots.push(n.ast);
    return roots;
  }
  // コマンドの入っている並び。cond は、if や while の条件か、sub は、$( ) や <( ) の、すぐ中か
  function listOf(roots, line) {
    const find = (n, cond, sub) => {
      if (!n || typeof n !== 'object') return null;
      if (Array.isArray(n)) { for (const x of n) { const f = find(x, cond, sub); if (f) return f; } return null; }
      if (n.type === 'script') {
        const i = n.items.findIndex((x) => x.node === line);
        if (i >= 0) return { items: n.items, i, cond, sub, root: roots.includes(n) };
      }
      for (const [key, v] of Object.entries(n)) {
        if (key === 'pipeline' || !v || typeof v !== 'object') continue;
        const f = find(v, key === 'cond', /^(?:command|procsub)$/.test(n.type));
        if (f) return f;
      }
      return null;
    };
    for (const a of roots) { const f = find(a, false, false); if (f) return f; }
    return null;
  }

  // コマンドを、つないでいる印と一緒に消す
  function removeCommand(src, cmd, asts) {
    if (!editable(cmd)) return null;
    const c = outermost(cmd);
    // 消すコマンドに付いたヒアドキュメントは、本文も消す
    const done = (edits) => apply(src, [...edits, ...edits.flatMap((e) => bodiesIn(src, asts, e.start, e.end))]);
    // sudo や xargs の中のコマンドを消すとき
    if (c !== cmd) {
      // find -exec sudo rm {} \; や xargs sudo rm の rm だけを消すと、見つけたファイルをコマンドとして動かしてしまうので、sudo から消す
      let part = cmd;
      for (let p = cmd; p !== c; p = p.parent) if (/^(?:find|xargs|fd|fdfind|parallel)$/.test(p.parent.info.name)) part = p;
      const up = part.parent;
      const owner = up.info.opts.find((o) => o.opt.arg && o.opt.arg.kind === 'cmd' && o.word.end <= part.node.start && part.node.start < endOf(up.info, o));
      if (owner) return done([cut(src, owner.word.start, endOf(up.info, owner))]);
      // 中のコマンドがないと、ssh はシェルを開き、xargs は echo を動かし、env は一覧を出し、sudo はエラーになる。残すと別の動きになるので、丸ごと消す
      return removeCommand(src, up, asts);
    }
    const line = c.node.pipeline;
    if (!line) return null; // zsh の f() ls のように、関数の中身を { } で囲んでいないもの
    const k = c.node.pipeIndex;
    if (line.cmds.length > 1) return done([k ? { start: line.cmds[k - 1].end, end: c.node.end, text: '' } : { start: c.node.start, end: line.cmds[1].start, text: '' }]);
    const f = listOf(rootsOf(c, asts), line);
    if (!f) return done([{ start: line.start, end: line.end, text: '' }]);
    const { items, i } = f;
    if (items.length < 2) {
      // if や while の条件を消すと、いつも成り立つことになり、"$(mktemp -d)/a" の中身を消すと、/a になってしまうので、書き換えない
      if (f.cond || f.sub) return null;
      // if や関数や sh -c の中がコマンド 1 つだけのときは、空にすると構文の誤りになるので、何もしない : を残す
      if (!asts.some((a) => a.items === items)) return done([{ start: line.start, end: line.end, text: /^\s*\}/.test(src.slice(line.end)) ? ':;' : ':' }]);
      return done([{ start: line.start, end: items[0].op ? items[0].op.end : line.end, text: '' }]);
    }
    if (!i) return done([{ start: line.start, end: items[1].node.start, text: '' }]);
    // 前のコマンドのヒアドキュメントの本文は、残す
    const from = Math.max(items[i - 1].node.end, ...bodiesIn(src, asts, 0, line.start).filter((b) => b.end <= line.start).map((b) => b.end));
    return done([{ start: from, end: line.end, text: '' }]);
  }

  // 出力先など
  function addRedirect(src, cmd, op, file) {
    if (!editable(cmd)) return null;
    const c = outermost(cmd);
    // 2>&1 は出力先を決めたあとに書かないと、エラーが前の出力先に出る
    // 出力先の * は、広げずに名前の文字にする
    const name = file === null ? '' : quote(file, 'text', outerQuotes(src, c));
    if (name === null) return null;
    const word = name && ` ${name}`;
    const dup = c.node.redirs.find((r) => r.fd === 2 && r.op === '>&');
    const at = dup && file !== null && !/^2/.test(op) ? src.slice(0, dup.start).replace(/[ \t]+$/, '').length : c.node.end;
    return apply(src, [{ start: at, end: at, text: ` ${op}${word}` }]);
  }
  function setRedirect(src, cmd, redir, file) {
    if (!editable(cmd) || !redir.target || file === '') return null;
    return apply(src, [{ start: redir.target.start, end: redir.target.end, text: quote(file, 'text', outerQuotes(src, cmd)) }]);
  }
  function removeRedirect(src, cmd, redir) {
    return editable(cmd) ? apply(src, [cut(src, redir.start, redir.end)]) : null;
  }

  function toggleSudo(src, cmd) {
    if (!editable(cmd)) return null;
    const c = outermost(cmd);
    if (c.info.name === 'sudo') {
      const inner = c.info.nested[0];
      if (!inner) return null;
      // sudo A=1 ls の A=1 は、ls に渡す環境変数なので、残す
      const given = c.info.operands.filter((o) => o.word.end <= inner.start && /^[A-Za-z_]\w*=/.test(o.word.value));
      return apply(src, [{ start: c.info.nameWord.start, end: inner.start, text: given.map((o) => `${o.word.text} `).join('') }]);
    }
    const at = c.node.start;
    return apply(src, [{ start: at, end: at, text: 'sudo ' }]);
  }

  // if や while の条件（then や do の前）の中にあるコマンドか
  /** @param {ShellScript[]} asts @param {FoundCommand} cmd @returns {boolean} */
  function inCondition(asts, cmd) {
    const { start, end } = cmd.node;
    let inside = false;
    const go = (/** @type {any} */ n) => {
      if (inside || !n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(go); return; }
      if (typeof n.start === 'number' && (n.end < start || n.start > end)) return;
      const conds = n.type === 'if' ? n.clauses.map((/** @type {any} */ c) => c.cond) : n.type === 'loop' && n.kind !== 'for' ? [n.cond] : [];
      if (conds.some((/** @type {any} */ c) => c && c.start <= start && end <= c.end)) { inside = true; return; }
      for (const k of Object.keys(n)) if (k !== 'pipeline') go(n[k]);
    };
    go(asts);
    return inside;
  }

  root.CommandBuilder = {
    quote, shownValue, operandsOf, specOf, outermost,
    needsValue, addOption, removeOption, setOptionValue, removeItem,
    setOperand, addOperand, removeOperand,
    setName, setSub, innerFrom, canInner, beforeInner, addInner, append, shifted, removeCommand,
    addRedirect, setRedirect, removeRedirect, toggleSudo, inCondition,
  };
})(typeof window !== 'undefined' ? window : globalThis);
