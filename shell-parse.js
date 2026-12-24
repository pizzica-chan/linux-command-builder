/*
 * コマンドの文字列を bash の文法で分けて木にする。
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

  const RESERVED = new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'in', 'function', 'select', '{', '}', '[[', '!', 'time', 'coproc']);
  const CLOSERS = new Set(['then', 'else', 'elif', 'fi', 'do', 'done', 'esac', '}']);
  const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*(?:\[[^\]]*\])?\+?=/;
  const MAX_DEPTH = 60;

  function parse(src, base = 0) {
    let i = 0;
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
          redir.body = span({ type: 'heredoc', text: src.slice(start, i) }, start, i);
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
    // " の中では、' はただの文字になる。ただし、形で切り取る書き方（# や % や /）では、そこでも引用符になる
    function skipBraces(double, inner) {
      const quotes = !double || /^!?(?:[A-Za-z_]\w*|\d+|[@*#?$!-])(?:\[[^\]]*\])?[#%/^,]/.test(src.slice(i, i + 200));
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

    // $ で始まる部分。$ がただの文字なら null を返す。double は、" の中にあるか
    function readDollar(double = false) {
      const start = i;
      const c = src[i + 1];
      if (c === '(' && src[i + 2] === '(') {
        const end = findArithEnd(i + 3);
        if (end >= 0) {
          const text = src.slice(i + 3, end);
          i = end + 2;
          return span({ type: 'arith', text }, start, i);
        }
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
        const m = /^([#!]?)([A-Za-z_][A-Za-z0-9_]*|\d+|[@*#?$!-])(\[[^\]]*\])?([\s\S]*)$/.exec(text);
        return span({ type: 'param', name: m ? m[2] : text, prefix: m ? m[1] : '', index: m && m[3] ? m[3] : '', rest: m ? m[4] : '', braces: true, inner }, start, i);
      }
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
        const sub = parse(inner, base + start + 1);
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
      const sub = parse(clean, 0);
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

    // 単語を 1 つ読む。inCond は [[ ]] の中か（正規表現の | や ( を単語の一部として読む）
    function readWord(inCond) {
      const start = i;
      const parts = [];
      let text = '';
      let from = i;
      let level = 0;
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
        if ((c === '<' || c === '>') && src[i + 1] === '(') {
          flush(i);
          const s = i;
          i += 2;
          const body = readNested(')', s, `${c}( に対応する ) がありません`);
          parts.push(span({ type: 'procsub', dir: c, body }, s, i));
          from = i;
          continue;
        }
        // extglob の !(…) や *(…)
        if (c === '(' && i > start && '?*+@!'.includes(src[i - 1]) && text) {
          const close = matchParen(i);
          if (close > 0) {
            text += src.slice(i, close + 1);
            i = close + 1;
            continue;
          }
        }
        // 配列の代入 a=(1 2 3)
        if (c === '(' && !parts.length && ASSIGN.test(text) && text.endsWith('=')) {
          flush(i);
          parts.push(readArray());
          from = i;
          break;
        }
        if (isMeta(c)) break;
        if (c === '\\') {
          if (i + 1 >= n) { text += '\\'; i++; continue; }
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

    function readArray() {
      const start = i;
      i++;
      const words = [];
      for (;;) {
        skipNewlines();
        if (i >= n) { error('配列の ( に対応する ) がありません', start, n, true); break; }
        if (src[i] === ')') { i++; break; }
        if (isMeta(src[i])) { error(`配列の中に「${src[i]}」は書けません`, i, i + 1); i++; continue; }
        words.push(readWord());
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
      word.brace = /\{[^{}\s]*(?:,|\.\.)[^{}\s]*\}/.test(plain);
      word.tilde = /^~(?:$|\/|[A-Za-z_][\w-]*(?:$|\/)|[+-](?:$|\/))/.test(plain);
      return span(word, start, end);
    }

    // ---------- リダイレクト ----------

    const REDIR = /^(?:(\d+)|\{([A-Za-z_]\w*)\})?(&>>|&>|<<<|<<-|<<|<&|<>|>>|>&|>\||<|>)/;
    function tryRedirect() {
      const m = REDIR.exec(src.slice(i, i + 40));
      if (!m) return null;
      const opStart = i + m[0].length - m[3].length;
      // <( と >( はプロセス置換。リダイレクトの記号として読まない
      if ((m[3] === '<' || m[3] === '>') && src[opStart + 1] === '(') return null;
      if ((m[1] !== undefined || m[2]) && m[3][0] === '&') return null;
      const start = i;
      i += m[0].length;
      const redir = { type: 'redir', op: m[3], fd: m[1] === undefined ? null : Number(m[1]), fdVar: m[2] || null, target: null };
      const opEnd = i;
      skipBlank();
      if (isMeta(src[i]) && !((src[i] === '<' || src[i] === '>') && src[i + 1] === '(')) {
        error(`${m[0]} のあとに、${m[3].startsWith('<<') && m[3] !== '<<<' ? '終わりの印' : 'ファイル名など'}がありません`, start, opEnd, i >= n);
        i = opEnd;
        return span(redir, start, opEnd);
      }
      redir.target = readWord();
      span(redir, start, i);
      if (redir.op === '<<' || redir.op === '<<-') pendingHeredocs.push(redir);
      return redir;
    }

    // ---------- コマンド ----------

    // 次の単語が、引用符のない予約語なら、その語を返す
    function peekReserved() {
      const m = /^(?:[a-z]+|\[\[|[{}!])(?=$|[\s;&|()<>])/.exec(src.slice(i, i + 12));
      return m && RESERVED.has(m[0]) ? m[0] : null;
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
      error(`${name} に対応する ${word} がありません`, start, Math.min(start + name.length, n), i >= n);
      return false;
    }

    // 複合コマンドの中身。bash では、中身が空だと誤りになる
    function parseBody(stops, start, name) {
      const count = errors.length;
      const body = parseScript(stops);
      if (!body.items.length && errors.length === count) error(`${name} の中に、コマンドがありません`, start, Math.min(start + name.length, n), i >= n);
      return body;
    }

    function parseCompound(kw) {
      const start = i;
      mark(i, kw);
      i += kw.length;
      if (kw === '{') {
        const body = parseBody(['}'], start, '{');
        expect('}', start, '{');
        return readRedirs(span({ type: 'group', body }, start, i));
      }
      if (kw === 'if') {
        const clauses = [];
        let otherwise = null;
        const cond = parseBody(['then'], start, 'if');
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
        const cond = parseBody(['do'], start, kw);
        expect('do', start, kw);
        const body = parseBody(['done'], start, kw);
        expect('done', start, kw);
        return readRedirs(span({ type: 'loop', kind: kw, cond, body }, start, i));
      }
      if (kw === 'for' || kw === 'select') {
        skipBlank();
        const node = { type: 'for', select: kw === 'select' };
        if (at('((')) {
          const end = findArithEnd(i + 2);
          node.type = 'cfor';
          node.expr = src.slice(i + 2, end < 0 ? n : end);
          if (end < 0) error('(( に対応する )) がありません', i, n, true);
          i = end < 0 ? n : end + 2;
          const marks = node.expr.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '').split(';').length - 1;
          if (end >= 0 && marks !== 2) error('for (( )) の中には、始めにすること、続ける条件、1 回ごとにすることを ; で区切って 3 つ書きます', start, i);
        } else {
          const w = isMeta(src[i]) ? null : readWord();
          if (!w || !/^[A-Za-z_]\w*$/.test(w.value)) error(`${kw} のあとには変数の名前を書きます`, start, w ? w.end - base : i, i >= n);
          node.name = w;
          skipNewlines();
          node.words = null;
          if (peekReserved() === 'in') {
            mark(i, 'in');
            i += 2;
            node.words = [];
            for (;;) {
              skipBlank();
              if (isMeta(src[i]) && !((src[i] === '<' || src[i] === '>') && src[i + 1] === '(')) break;
              node.words.push(readWord());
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
        expect('do', start, kw);
        node.body = parseBody(['done'], start, kw);
        expect('done', start, kw);
        return readRedirs(span(node, start, i));
      }
      if (kw === 'case') {
        skipBlank();
        const word = isMeta(src[i]) ? null : readWord();
        if (!word) error('case のあとに、調べる値がありません', start, i, i >= n);
        expect('in', start, 'case');
        const items = [];
        for (;;) {
          skipNewlines();
          if (i >= n || peekReserved() === 'esac') break;
          const s = i;
          if (src[i] === '(') i++;
          const patterns = [];
          for (;;) {
            skipBlank();
            if (isMeta(src[i])) break;
            patterns.push(readWord());
            skipBlank();
            if (src[i] !== '|') break;
            i++;
          }
          if (src[i] !== ')') { error('case のパターンのあとに ) がありません', s, Math.max(i, s + 1), i >= n); break; }
          i++;
          const body = parseScript(['esac', ';;']);
          skipBlank();
          const m = /^(?:;;&|;;|;&)/.exec(src.slice(i, i + 3));
          items.push(span({ patterns, body, end_: m ? m[0] : '' }, s, i));
          if (!m) break;
          i += m[0].length;
        }
        expect('esac', start, 'case');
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
          if (m && !regex) {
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
        if (closed) checkTest(words, start, i);
        return readRedirs(span({ type: 'cond', words }, start, i));
      }
      if (kw === 'function') {
        skipBlank();
        const name = isMeta(src[i]) ? null : readWord();
        skipBlank();
        if (at('()')) i += 2;
        return finishFunction(name, start);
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

    function finishFunction(name, start) {
      skipNewlines();
      const body = i < n ? parseCommand() : null;
      if (body && (body.type === 'simple' || body.type === 'func')) error('関数の中身は { } で囲みます', start, i);
      if (!body) error('関数の中身がありません', start, i, true);
      return span({ type: 'func', name, body, redirs: [] }, start, i);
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
        if (CLOSERS.has(kw)) return null;
        if (kw && kw !== 'in' && kw !== '!' && kw !== 'time' && kw !== 'coproc') return parseCompound(kw);
        if (at('((')) {
          const end = findArithEnd(i + 2);
          if (end >= 0) {
            const start = i;
            const text = src.slice(i + 2, end);
            i = end + 2;
            return readRedirs(span({ type: 'arithcmd', text }, start, i));
          }
        }
        if (src[i] === '(') {
          const start = i;
          i++;
          const count = errors.length;
          const body = readNested(')', start, '( に対応する ) がありません');
          if (!body.items.length && errors.length === count) error('( ) の中に、コマンドがありません', start, i);
          return readRedirs(span({ type: 'subshell', body }, start, i));
        }
        return parseSimple();
      } finally {
        depth--;
      }
    }

    function parseSimple() {
      const start = i;
      const node = { type: 'simple', assigns: [], words: [], redirs: [] };
      let end = i;
      for (;;) {
        skipBlank();
        const r = tryRedirect();
        if (r) { node.redirs.push(r); end = i; continue; }
        if (isMeta(src[i]) && !((src[i] === '<' || src[i] === '>') && src[i + 1] === '(')) break;
        const before = i;
        const w = readWord();
        if (i === before) break;
        end = i;
        if (!node.words.length && ASSIGN.test(w.text)) {
          const m = ASSIGN.exec(w.text);
          w.assign = { name: m[0].replace(/(\[.*)?\+?=$/, ''), append: m[0].endsWith('+='), valueStart: w.start + m[0].length };
          node.assigns.push(w);
          continue;
        }
        node.words.push(w);
        // 関数の定義 name() { … }
        if (node.words.length === 1 && !node.assigns.length && !node.redirs.length) {
          const save = i;
          skipBlank();
          if (/^\(\s*\)/.test(src.slice(i))) {
            i += /^\(\s*\)/.exec(src.slice(i))[0].length;
            return finishFunction(w, start);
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
          if (kw === 'time' && /^-p(?=\s)/.test(src.slice(i, i + 3))) { i += 2; skipBlank(); }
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
      if (stops.includes(';;') && /^(?:;;|;&)/.test(src.slice(i, i + 2))) return true;
      const kw = peekReserved();
      return Boolean(kw && stops.includes(kw));
    }

    function parseScript(stops) {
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
          error(CLOSERS.has(text) || text === ')' ? `「${text}」に対応する始まりがありません` : `「${text}」の前に、コマンドがありません`, i, i + text.length);
          i += text.length;
          skipNewlines();
          continue;
        }
        end = node.end - base;
        const item = { node, op: null };
        items.push(item);
        const m = /^(?:&&|\|\||;(?![;&])|&|\n)/.exec(src.slice(i, i + 2));
        if (m) {
          const s = i;
          if (m[0] === '\n') readNewline(); else i += m[0].length;
          item.op = span({ type: 'op', text: m[0] }, s, s + m[0].length);
          if (m[0] !== '\n') end = i;
          skipNewlines();
          if ((m[0] === '&&' || m[0] === '||') && atEnd(stops)) {
            error(`${m[0]} のあとに、コマンドがありません`, s, s + m[0].length, i >= n);
          }
        } else if (!atEnd(stops)) {
          // 区切りの記号がないのに、次の文が始まっている
          const c = src[i];
          if (c === '\n') { readNewline(); skipNewlines(); continue; }
          const kw = peekReserved();
          const text = kw || c;
          error(text === ')' || CLOSERS.has(text) ? `「${text}」に対応する始まりがありません` : `ここに「${text}」は書けません`, i, i + text.length);
          i += text.length;
          skipNewlines();
        }
        if (i === before) i++; // 同じ所で止まり続けないようにする
      }
      return span({ type: 'script', items }, start, Math.max(start, end));
    }

    const ast = parseScript([]);
    // 改行がないまま終わったヒアドキュメント
    for (const doc of pendingHeredocs) {
      error(`ヒアドキュメントの中身と、終わりの行「${doc.target.value}」がありません`, doc.start - base, doc.end - base, true);
    }
    return { ast, errors, comments, keywords };
  }

  // ---------- 木をたどる ----------

  // node の中のコマンド（simple）を、書いた順にすべて fn に渡す。$( ) などの中も見る
  function eachSimple(node, fn) {
    if (!node) return;
    const go = (x) => eachSimple(x, fn);
    const word = (w) => { if (w) w.parts.forEach(part); };
    const part = (p) => {
      if (p.type === 'command' || p.type === 'procsub') go(p.body);
      else if (p.type === 'double') p.parts.forEach(part);
      else if (p.type === 'param') (p.inner || []).forEach(part);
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
      case 'subshell': case 'group': go(node.body); break;
      case 'func': go(node.body); break;
      case 'if':
        for (const c of node.clauses) { go(c.cond); go(c.body); }
        go(node.otherwise);
        break;
      case 'loop': go(node.cond); go(node.body); break;
      case 'for': (node.words || []).forEach(word); go(node.body); break;
      case 'cfor': go(node.body); break;
      case 'case': word(node.word); node.items.forEach((x) => go(x.body)); break;
      case 'cond': node.words.forEach(word); break;
      default:
    }
    for (const r of node.redirs || []) word(r.target);
  }

  // 関数の定義をすべて fn に渡す
  function eachFunction(node, fn) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((x) => eachFunction(x, fn)); return; }
    if (node.type === 'func') fn(node);
    for (const k of ['items', 'node', 'cmds', 'body', 'clauses', 'cond', 'otherwise']) eachFunction(node[k], fn);
  }

  root.ShellParse = { parse, eachSimple, eachFunction };
})(typeof window !== 'undefined' ? window : globalThis);
