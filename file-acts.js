/*
 * コマンドが、ファイルや、受け取った文字をどう変えるか。
 * 「どのコマンドが、どのファイルを、どう変えるか」と「受け取った文字から、何を出すか」は、ここの表だけに書く。
 * いつ動くか、どのファイルを指すか、変数の値は何かは、var-values.js が調べる。
 */
(function (root) {
  'use strict';

  /** そのままでは読めない形にしたもの（gzip など）の印。あとに、もとの文字を付ける */
  const PACK = '\uE1F0';

  // ---- 受け取った文字から、出す文字を作る ----

  // 正規表現を、JavaScript のものに直す。同じ意味になると分かっている書き方だけ。ほかは null
  // rich は、( ) や + を、そのまま印として書く形（sed -E と perl）
  /** @param {string} t @param {boolean} rich @param {string} flags */
  function pattern(t, rich, flags) {
    let out = '', k = 0, groups = 0;
    while (k < t.length) {
      const c = t[k];
      if (c === '[') {
        const m = /^\[(\^?)((?:[^\]\\[]|\[:(?:alpha|digit|alnum|space|upper|lower):\])+)\]/.exec(t.slice(k));
        if (!m) return null;
        const set = m[2].replace(/\[:(\w+):\]/g, (_, w) => ({ alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', space: '\\s', upper: 'A-Z', lower: 'a-z' })[/** @type {'alpha'} */ (w)]);
        out += `[${m[1]}${set}]`;
        k += m[0].length;
        continue;
      }
      if (c === '\\') {
        const d = t[++k];
        if (d === undefined) return null;
        if (/[.*^$[\]\/\\]/.test(d)) out += `\\${d}`;
        else if (/[(){}+?]/.test(d)) { if (d === '(' && !rich) groups++; out += rich ? `\\${d}` : d; }
        else if (/[wWsSb]/.test(d) || rich && d === 'd') out += `\\${d}`;
        else if (d === 'n') out += '\\n';
        else if (/[\-,:;#%&=!@"'~_ |]/.test(d) && (rich || d !== '|')) out += /[|]/.test(d) ? `\\${d}` : d;
        else return null;
        k++;
        continue;
      }
      // どちらを選ぶかの決め方が、sed と違う
      if (c === '|' && rich) return null;
      if (/[(){}+?]/.test(c)) { if (rich && c === '(') { groups++; if (t[k + 1] === '?') return null; } out += rich ? c : `\\${c}`; } else if (c === '|') out += '\\|';
      // 囲みのはじめのほかの ^ と、終わりのほかの $ は、ただの文字
      else if (c === '^') { if (k) return null; out += c; } else if (c === '$') { if (k < t.length - 1) return null; out += c; } else if (c === '*') { if (!out || out === '^') return null; out += c; } else out += c === '/' ? '\\/' : c;
      k++;
    }
    try { return { re: new RegExp(out, flags), groups }; } catch (_) { return null; }
  }
  // 置き換える文字。\1 と & を、合った所に替える
  /** @param {string} t @param {boolean} perl @returns {((all: string[]) => string) | null} */
  function filler(t, perl) {
    if (perl ? /[$@]|\\[^\\\/1-9n&"']/.test(t) : /\\[^\\\/1-9n&"'.*$^[\]|,:;#%!@~_ -]/.test(t)) return null;
    return (all) => t.replace(/\\([\s\S])|&/g, (w, c) => (c === undefined ? perl ? w : all[0] : c === 'n' ? '\n' : /[1-9]/.test(c) ? all[Number(c)] || '' : c));
  }
  // s/a/b/g の、区切りで分けた 2 つと、そのあと。区切りは、何の文字でもよい
  /** @param {string} t @returns {{ parts: string[], rest: string } | null} */
  function halves(t) {
    const by = t[0];
    if (!by || /[\s\\\w]/.test(by)) return null;
    const parts = [''];
    let k = 1;
    for (let open = false; k < t.length && parts.length < 3; k++) {
      if (t[k] === '\\' && k + 1 < t.length) { parts[parts.length - 1] += t[k + 1] === by && by !== '/' ? by : t[k] + t[k + 1]; k++; continue; }
      if (parts.length === 1 && t[k] === '[') open = true; else if (t[k] === ']') open = false;
      if (t[k] === by && !open) parts.push(''); else parts[parts.length - 1] += t[k];
    }
    return parts.length === 3 ? { parts: parts.slice(0, 2), rest: t.slice(k) } : null;
  }
  /** @typedef {{ from: any, to: any, not: boolean, what: string, change?: (l: string) => { text: string, hit: boolean }, print?: boolean, text?: string }} Step */
  // sed の編集の文を読む。読めない書き方があれば null。perl は、s/a/b/ だけを並べたもの
  /** @param {string} code @param {boolean} rich @param {boolean} [perl] @returns {Step[] | null} */
  function stepsOf(code, rich, perl = false) {
    /** @type {Step[]} */
    const out = [];
    let t = code;
    const where = () => {
      const m = /^(?:([1-9]\d*)|(\$))/.exec(t);
      if (m) { t = t.slice(m[0].length); return m[1] ? Number(m[1]) : '$'; }
      const r = /^\/((?:[^\/\\[]|\\[\s\S]|\[[^\]]*\])+)\//.exec(t);
      if (!r) return null;
      const p = pattern(r[1], rich, '');
      if (!p) return undefined;
      t = t.slice(r[0].length);
      return p.re;
    };
    for (t = t.replace(/^[\s;]+/, ''); t; t = t.replace(/^[\s;]+/, '')) {
      const from = perl ? null : where();
      let to = null;
      if (from !== null && /^,/.test(t)) { t = t.slice(1); to = where(); if (to === null) return null; }
      if (from === undefined || to === undefined) return null;
      // 先に消した行は、範囲の始まりにならない
      if (to !== null && out.some((x) => /[dcq]/.test(x.what))) return null;
      t = t.replace(/^ +/, '');
      const not = !perl && t[0] === '!';
      if (not) t = t.replace(/^! */, '');
      const what = t[0];
      t = t.slice(1);
      if (what === 's') {
        const h = halves(t), f = h && /^([gI\dip]*)(?=[\s;}]|$)/.exec(h.rest);
        if (!h || !f || /\d.*\d|0/.test(f[1]) || perl && /[Ip\d]/.test(f[1])) return null;
        const p = pattern(h.parts[0], rich, `g${/i/i.test(f[1]) ? 'i' : ''}`), fill = filler(h.parts[1], perl);
        if (!p || !fill || !h.parts[0] || Math.max(0, ...[...h.parts[1].matchAll(/\\([1-9])/g)].map((m) => Number(m[1]))) > p.groups) return null;
        const nth = Number((/\d/.exec(f[1]) || ['1'])[0]), all = f[1].includes('g');
        t = h.rest.slice(f[0].length);
        out.push({ from, to, not, what, print: f[1].includes('p'), change: (l) => { let n = 0, hit = false, last = -1; const text = l.replace(p.re, (...m) => {
          // sed は、合った所のすぐあとの、長さのない所には合わない
          const at = Number(m[p.groups + 1]);
          if (!perl && !m[0] && at === last) return '';
          last = at + m[0].length;
          n++; if (n < nth || n > nth && !all) return m[0]; hit = true; return fill(m.slice(0, p.groups + 1).map((x) => x || '')); }); return { text, hit }; } });
        continue;
      }
      if (perl) return null;
      if (what === 'y') {
        const h = halves(t);
        if (!h || /\\/.test(h.parts.join('')) || h.parts[0].length !== h.parts[1].length) return null;
        const [a, b] = h.parts;
        t = h.rest;
        out.push({ from, to, not, what: 's', change: (l) => ({ text: [...l].map((c) => (a.includes(c) ? b[a.indexOf(c)] : c)).join(''), hit: true }) });
      } else if (/[aic]/.test(what || '')) {
        // 行の終わりまでが、足す文字
        const m = /^(?:\\\n| *\\?)((?:[^\n\\])*)(?:\n|$)/.exec(t);
        if (!m || !m[1] || what === 'c' && to !== null) return null;
        t = t.slice(m[0].length);
        out.push({ from, to, not, what, text: m[1] });
      } else if (/[pdq]/.test(what || '') && /^\s*(?:[;\n]|$)/.test(t)) {
        if (what === 'q' && to !== null) return null;
        out.push({ from, to, not, what });
      } else return null;
      if (t && !/^\s*[;\n]/.test(t) && !/[aic]/.test(what || '')) return null;
    }
    return out.length ? out : null;
  }
  /** @param {Step[]} steps @param {boolean} quiet @returns {(l: string[]) => string[]} */
  const edited = (steps, quiet) => (l) => {
    /** @type {string[]} */
    const out = [];
    let raw = -1; // 終わりの行を、そのまま出した所
    const open = steps.map(() => false);
    const hits = (/** @type {any} */ a, /** @type {number} */ k, /** @type {string} */ t) => (a === '$' ? k === l.length : typeof a === 'number' ? a === k : a.test(t));
    for (let k = 1; k <= l.length; k++) {
      let now = l[k - 1], drop = false, stop = false;
      /** @type {string[]} */
      const after = [];
      for (const [i, s] of steps.entries()) {
        let on = true;
        if (s.from !== null && s.to === null) on = hits(s.from, k, now);
        else if (s.from !== null) {
          if (open[i]) { on = !(typeof s.to === 'number' && k > s.to); if (!on || (typeof s.to === 'number' ? k >= s.to : hits(s.to, k, now))) open[i] = false; }
          // 終わりの行が、始まりより前なら、始まりの 1 行だけ
          else { on = hits(s.from, k, now); if (on) open[i] = !(typeof s.to === 'number' && s.to <= k || s.to === '$' && k === l.length); }
        }
        if (on === s.not) continue;
        if (s.change) { const got = s.change(now); now = got.text; if (got.hit && s.print) { if (k === l.length) raw = out.length; out.push(now); } }
        else if (s.what === 'p') { if (k === l.length) raw = out.length; out.push(now); } else if (s.what === 'i') out.push(s.text || ''); else if (s.what === 'a') after.push(s.text || '');
        else { if (s.what === 'c') out.push(s.text || ''); drop = s.what !== 'q'; stop = !drop; break; }
      }
      if (!drop && !quiet) { if (k === l.length) raw = out.length; out.push(now); }
      out.push(...after);
      if (stop) break;
    }
    // 改行のない終わりの行のほかは、改行を付けて出す
    return Object.assign(out, { full: raw !== out.length - 1 });
  };
  const LINES = (/** @type {(l: string[]) => string[]} */ f) => (/** @type {string} */ t) => (t.length > 10000 ? null : byLine(f, t));
  // 終わりの改行は、あれば、あるまま。空の文字は、空の行 1 つなのか、1 行もないのかが分からないので、どちらでも空のままのときだけ
  /** @param {(l: string[]) => string[]} f @param {string} t */
  function byLine(f, t) {
    const end = /\n$/.test(t), l = /** @type {string[] & { full?: boolean }} */ (f((end ? t.slice(0, -1) : t).split('\n')));
    return !t && l.join('\n') ? null : l.length ? l.join('\n') + (end || l.full ? '\n' : '') : '';
  }
  // sed の引数。ファイルは除いてあるもの。直接書き換える -i は、付いていても、出す文字は同じ
  /** @param {string[]} args */
  function sedOf(args) {
    let quiet = false, rich = false;
    /** @type {string[]} */
    const code = [];
    const own = [];
    for (let k = 0; k < args.length; k++) {
      const m = /^-([nErsz]*)(?:(e)([\s\S]*)|(i).*)?$/.exec(args[k]);
      const long = { '--quiet': 'n', '--silent': 'n', '--regexp-extended': 'r', '--separate': 's' }[/** @type {'--quiet'} */ (args[k])] || (/^--in-place(?:=|$)/.test(args[k]) ? 's' : /^--expression=/.test(args[k]) ? 'e' : '');
      if (long === 'e') { code.push(args[k].slice(13)); continue; }
      if (!long && (!m || args[k] === '-')) { if (/^-./.test(args[k])) return null; own.push(args[k]); continue; }
      const flags = long || (m ? m[1] : '');
      if (/z/.test(flags)) return null;
      quiet = quiet || /n/.test(flags);
      rich = rich || /[Er]/.test(flags);
      if (!long && m && m[2]) { const t = m[3] || args[++k]; if (t === undefined) return null; code.push(t); }
    }
    if (!code.length) code.push(own.shift() || '');
    const steps = own.length ? null : stepsOf(code.join('\n'), rich);
    return steps && LINES(edited(steps, quiet));
  }
  // tr の、文字の並び。a-z や [:upper:] を広げる。読めなければ null
  /** @param {string} t @returns {string | null} */
  function charsOf(t) {
    const CLASS = /** @type {Record<string, string>} */ ({ upper: 'A-Z', lower: 'a-z', digit: '0-9', alpha: 'A-Za-z', alnum: '0-9A-Za-z', space: '\\t\\n\\v\\f\\r ', blank: '\\t ' });
    if (/[^\x00-\x7f]|\[=|\[.\*/.test(t)) return null;
    let bad = false;
    t = t.replace(/\[:(\w+):\]/g, (_, w) => { if (!CLASS[w]) bad = true; return CLASS[w] || ''; });
    /** @type {string[]} */
    const all = [];
    const re = /\\([\s\S])|([\s\S])/g;
    /** @type {[string, boolean][]} */
    const chars = [...t.matchAll(re)].map((m) => { if (m[1] === undefined) return [m[2], m[2] === '-']; const c = /** @type {Record<string, string>} */ ({ n: '\n', t: '\t', r: '\r', f: '\f', v: '\v', '\\': '\\', '-': '-' })[m[1]]; if (!c) bad = true; return [c || '', false]; });
    for (let k = 0; k < chars.length; k++) {
      if (chars[k + 1] && chars[k + 1][1] && chars[k + 2]) {
        const a = chars[k][0].charCodeAt(0), b = chars[k + 2][0].charCodeAt(0);
        if (a > b) return null;
        for (let c = a; c <= b; c++) all.push(String.fromCharCode(c));
        k += 2;
      } else all.push(chars[k][0]);
    }
    return bad ? null : all.join('');
  }
  /** @param {string[]} args @returns {((t: string) => string | null) | null} */
  function trOf(args) {
    const flags = args.filter((t) => /^-[a-zA-Z]+$/.test(t)).join('').replace(/-/g, ''), sets = args.filter((t) => !/^-[a-zA-Z]+$/.test(t));
    const [a, b] = sets.map(charsOf);
    if (sets.length > 1 && /\[:/.test(sets[1]) && !/^\[:(?:upper|lower):\] \[:(?:upper|lower):\]$/.test(sets.join(' '))) return null;
    if (args.some((t) => /^--/.test(t)) || /[^dsc]/i.test(flags) || typeof a !== 'string' || sets.length > 1 && typeof b !== 'string' || !sets.length || sets.length > 2) return null;
    const drop = flags.includes('d'), squeeze = flags.includes('s'), not = /c/i.test(flags);
    if (!drop && !squeeze && sets.length < 2 || drop && sets.length > 1 !== squeeze || not && !drop && b && b.length > 1 || !drop && sets.length > 1 && !b) return null;
    const has = (/** @type {string} */ c) => a.includes(c) !== not;
    const last = sets.length > 1 ? /** @type {string} */ (b) : a;
    return (t) => {
      if (not && /[^\x00-\x7f]/.test(t)) return null;
      let out = '';
      for (const c of t) {
        if (drop && has(c)) continue;
        const now = drop || sets.length < 2 || !has(c) ? c : not ? /** @type {string} */ (b) : /** @type {string} */ (b)[Math.min(a.lastIndexOf(c), /** @type {string} */ (b).length - 1)];
        if (squeeze && out.endsWith(now) && (sets.length < 2 ? has(now) : last.includes(now))) continue;
        out += now;
      }
      return out;
    };
  }
  /** @param {string} name @param {string[]} args @returns {((t: string) => string | null) | null} */
  function grepOf(name, args) {
    let kind = name[0] === 'e' ? 'E' : name[0] === 'f' ? 'F' : 'G', not = false, any = '', whole = '', top = Infinity;
    /** @type {string[]} */
    const list = [];
    const rest = [];
    for (let k = 0; k < args.length; k++) {
      const t = args[k], m = /^-([EFGivxwhays]*)(?:([em])([\s\S]*))?$/.exec(t);
      if (!/^-./.test(t)) { rest.push(t); continue; }
      if (/^--color(?:=never|=auto)?$/.test(t)) continue;
      if (!m) return null;
      for (const c of m[1]) if (/[EFG]/.test(c)) kind = c; else if (c === 'v') not = true; else if (/[iy]/.test(c)) any = 'i'; else if (/[xw]/.test(c)) whole = c;
      if (m[2]) { const v = m[3] || args[++k]; if (v === undefined) return null; if (m[2] === 'e') list.push(v); else if (/^\d+$/.test(v)) top = Number(v); else return null; }
    }
    if (!list.length) { const p = rest.shift(); if (p === undefined) return null; list.push(p); }
    if (rest.length) return null;
    // 縦の棒で分けたものは、どれかに合えばよい
    const each = list.flatMap((p) => p.split('\n')).flatMap((p) => (kind === 'E' && !/[()[\]\\]/.test(p) ? p.split('|') : [p]));
    /** @type {RegExp[]} */
    const res = [];
    for (const p of each) {
      const r = kind === 'F' ? { re: new RegExp(p.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'), any) } : p ? pattern(p, kind === 'E', any) : { re: /(?:)/ };
      if (!r) return null;
      res.push(whole ? new RegExp(whole === 'x' ? `^(?:${r.re.source})$` : `(?<!\\w)(?:${r.re.source})(?!\\w)`, any) : r.re);
    }
    const pick = LINES((l) => l.filter((x) => res.some((r) => r.test(x)) !== not).slice(0, top));
    return pick;
  }
  // 長い行を折り返すものと、タブを空白にするもの。形の変わらない、短い行だけを読む
  /** @param {string} name @param {string} plain @returns {((t: string) => string | null) | null} */
  function narrowed(name, plain) {
    const m = /^(-s ?)?(?:(?:-w ?|--width=|-)(\d+))?( ?-s)?$/.exec(plain);
    if (/expand$/.test(name)) return plain && !/^(?:-t ?\d+|-i|-a)$/.test(plain) ? null : (t) => (/\t/.test(t) || name === 'unexpand' && (/^ {2}/m.test(t) || plain && / {2}/.test(t)) ? null : t);
    if (!m) return null;
    const size = Number(m[2] || (name === 'fmt' ? 75 : 80)), soft = name === 'fmt' || Boolean(m[1] || m[3]);
    if (!size) return null;
    return (t) => {
      const l = t.replace(/\n$/, '').split('\n');
      if (/[^\x20-\x7e\n]/.test(t)) return null;
      // fmt は、続く行をつないで、並べ直す
      if (name === 'fmt' && (l.length > 1 || /^ | {2}| $/.test(l[0]))) return null;
      if (soft) return l.some((x) => x.length > size) ? null : t;
      return LINES((all) => all.flatMap((x) => x.match(new RegExp(`.{1,${size}}`, 'g')) || ['']))(t);
    };
  }
  // awk '{sub(/a/, "b"); print}' を、sed の s/a/b/ と同じ手順にする。ほかは null
  /** @param {string[]} args @returns {Step[] | null} */
  function subsOf(args) {
    const m = args.length === 1 && /^\{([\s\S]*?)(?:;? *print *;? *\}|\} *(?:1|\{ *print *;? *\}))$/.exec(args[0].trim());
    if (!m || !m[1].trim()) return null;
    let t = m[1].trim();
    /** @type {Step[]} */
    const out = [];
    while (t) {
      const s = /^(g?)sub\( *\/((?:[^\/\\[]|\\.|\[[^\]]*\])+)\/ *, *"([^"\\]*)" *(?:, *\$0 *)?\) *(?:;\s*|$)/.exec(t);
      const own = s && stepsOf(`s/${s[2]}/${s[3].replace(/\//g, '\\/')}/${s[1]}`, true);
      if (!s || !own) return null;
      out.push(...own);
      t = t.slice(s[0].length);
    }
    return out;
  }
  // perl の -pe、-ne、-i の付け方。code は、-e のあとの文。suffix は、-i.bak の .bak
  /** @param {string[]} args */
  function perlOf(args) {
    let print = false, loop = false, end = false;
    /** @type {string | null} */
    let suffix = null;
    /** @type {string[]} */
    const code = [];
    const rest = [];
    for (let k = 0; k < args.length; k++) {
      const m = /^-([pnlw]*)(?:(i)([^\s]*)|([eE])([\s\S]*))?$/.exec(args[k]);
      if (!m || args[k] === '-') { rest.push(k); continue; }
      print = print || m[1].includes('p');
      loop = loop || /[pn]/.test(m[1]);
      end = end || m[1].includes('l');
      if (m[2]) suffix = m[3];
      if (m[4]) { const t = m[5] || args[++k]; if (t === undefined) return null; code.push(t); }
    }
    return code.length ? { print, loop, end, suffix, code: code.join('\n'), rest } : null;
  }
  // Base64 を、もとの文字に戻す。文字にならないものは null
  /** @param {string} t */
  function decoded(t) {
    const s = t.replace(/\n/g, '');
    if (!s || s.length % 4 || !/^[A-Za-z0-9+\/]*={0,2}$/.test(s)) return null;
    try {
      const out = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
      return /[\x00-\x08\x0e-\x1a\x1c-\x1f]/.test(out) ? null : out;
    } catch (_) { return null; }
  }
  // 縮めるものと、戻すもの。[名前の終わりに付くもの, 戻すときの名前, 戻して出すもの]
  const PACKS = /** @type {Record<string, string[]>} */ ({ gzip: ['.gz', 'gunzip', 'zcat'], bzip2: ['.bz2', 'bunzip2', 'bzcat'], xz: ['.xz', 'unxz', 'xzcat'], zstd: ['.zst', 'unzstd', 'zstdcat'], lz4: ['.lz4', 'unlz4', 'lz4cat'], brotli: ['.br', 'unbrotli', 'brcat'], lzma: ['.lzma', 'unlzma', 'lzcat'], lzop: ['.lzo', '', 'lzopcat'], compress: ['.Z', 'uncompress', ''] });
  // 同じ形に縮める、ほかの道具
  const SAME = /** @type {Record<string, string>} */ ({ pigz: 'gzip', unpigz: 'gunzip', gzcat: 'zcat', lbzip2: 'bzip2', lbunzip2: 'bunzip2', pbzip2: 'bzip2', pbunzip2: 'bunzip2', pixz: 'xz', pzstd: 'zstd' });
  /** @param {string} name @param {string[]} args 縮めるものなら 'in'、戻すものなら 'out'。keep は、もとのファイルを残すもの、out は、標準出力に出すもの */
  function packing(name, args) {
    name = SAME[name] || name;
    const kind = name && Object.keys(PACKS).find((k) => k === name || PACKS[k].includes(name));
    if (!kind) return null;
    const has = (/** @type {string} */ c, /** @type {RegExp} */ long) => args.some((t) => new RegExp(`^-[a-zA-Z\\d]*${c}`).test(t) || long.test(t));
    if (has('[tl]', /^--(?:test|list|help|version)$/)) return null;
    const back = name !== kind || has('d', /^--(?:decompress|uncompress)$/);
    return { kind, back, mark: `${PACK}${kind}\n`, end: PACKS[kind][0], out: name === PACKS[kind][2] || has('c', /^--(?:stdout|to-stdout)$/), keep: /^(?:zstd|lz4|brotli|lzop)$/.test(kind) || has('k', /^--keep$/) };
  }

  // 縮めたものを、もとに戻す。縮めたものを 2 つつないだものは、読まない
  const opened = (/** @type {string} */ t, /** @type {string} */ mark) => (t.startsWith(mark) && !t.includes(mark, 1) ? t.slice(mark.length) : null);

  // ---- いくつかのファイルを、1 つにまとめたもの ----

  /** まとめたものの中身。[名前, 中身] の並び。中身が分からなければ null @typedef {[string, string | null][]} Entries */
  /** @param {Entries} list @param {string} kind @param {string} zip まとめたあとに縮める形。縮めなければ空 */
  const bundle = (list, kind, zip) => `${zip ? `${PACK}${zip}\n` : ''}${PACK}${kind}\n${JSON.stringify(list)}`;
  /** @param {string} text @param {string} kind @returns {Entries | null} */
  function unbundle(text, kind) {
    const zip = Object.keys(PACKS).find((k) => text.startsWith(`${PACK}${k}\n`));
    const t = zip ? opened(text, `${PACK}${zip}\n`) : text;
    const own = t && t.startsWith(`${PACK}${kind}\n`) ? t.slice(kind.length + 2) : null;
    if (own === null) return null;
    try { return JSON.parse(own); } catch (_) { return null; }
  }
  /**
   * tar や zip の、書いた言葉を読んだもの。mode は、作るなら c、取り出すなら x、足すなら r。file は、まとめたファイルで、標準入出力なら null。
   * base は -C のディレクトリ、names は、まとめるファイルか、取り出す名前。say は、ファイルにせずに出力するもの。cut は、名前の前から除くディレクトリの数。
   * flat は、名前だけにするもの、keep は、もうあるファイルを変えないもの。odd は、中身や名前の決め方を、読めないオプションがあるもの
   * @typedef {{ kind: string, mode: string, file: any, base: any, names: any[], say: boolean, zip: string, cut: number, flat: boolean, keep: boolean, odd: boolean, gone: boolean }} Box */
  /** @param {string} name @param {any[]} words @returns {Box | null} */
  function boxOf(name, words) {
    /** @type {Box} */
    const box = { kind: 'tar', mode: '', file: null, base: null, names: [], say: false, zip: '', cut: 0, flat: false, keep: false, odd: false, gone: false };
    const file = (/** @type {any} */ w) => { box.file = w && w.value !== '-' ? w : null; };
    if (/^(?:tar|bsdtar|gtar|gnutar|jar)$/.test(name)) {
      const TAKE = /[fCTXbHIgNKLFV]/;
      const flag = (/** @type {string} */ c, /** @type {any} */ w) => {
        if (/[cxrutdA]/.test(c)) box.mode = box.mode || (c === 'u' ? 'r' : c);
        else if (c === 'f') file(w); else if (c === 'C') box.base = w; else if (c === 'O') box.say = true; else if (c === 'k') box.keep = true;
        else if (/[zjJ]/.test(c)) box.zip = /** @type {Record<string, string>} */ ({ z: 'gzip', j: 'bzip2', J: 'xz' })[c]; else if (/[TXIgNKFV]/.test(c)) box.odd = true;
      };
      const LONG = /** @type {Record<string, string>} */ ({ create: 'c', extract: 'x', get: 'x', append: 'r', update: 'u', list: 't', file: 'f', directory: 'C', gzip: 'z', gunzip: 'z', bzip2: 'j', xz: 'J', 'to-stdout': 'O', 'keep-old-files': 'k', 'skip-old-files': 'k', 'files-from': 'T', 'exclude-from': 'X', 'use-compress-program': 'I' });
      for (let k = 0; k < words.length; k++) {
        const t = words[k].value, long = /^--([\w-]+)(?:=([\s\S]*))?$/.exec(t);
        if (long) {
          const c = LONG[long[1]];
          if (c && TAKE.test(c)) flag(c, long[2] === undefined ? words[++k] : cut(words[k], long[1].length + 3));
          else if (c) flag(c, null);
          else if (long[1] === 'zstd') box.zip = 'zstd'; else if (long[1] === 'strip-components') box.cut = Number(long[2] || (words[++k] || {}).value) || 0;
          else if (long[1] === 'remove-files') box.gone = true;
          else if (/^(?:exclude|transform|xform|wildcards|one-top-level|sort-files|to-command)/.test(long[1])) box.odd = true;
        } else if (/^-./.test(t) || !k && /^[a-zA-Z]+$/.test(t)) {
          // 前の - を書かない tar xfC a.tar d は、値を、順に後ろから取る
          const old = t[0] !== '-';
          for (let i = old ? 0 : 1; i < t.length; i++) {
            const takes = TAKE.test(t[i]) && !(name === 'jar' && t[i] !== 'f' && t[i] !== 'C');
            if (takes && !old && i < t.length - 1) { flag(t[i], cut(words[k], i + 1)); break; }
            flag(t[i], takes ? words[++k] : null);
          }
        } else box.names.push(words[k]);
      }
      return /^[cxr]$/.test(box.mode) ? box : null;
    }
    if (name === 'zip') {
      box.kind = 'zip';
      box.mode = 'c';
      let first = true;
      for (let k = 0; k < words.length; k++) {
        const t = words[k].value;
        if (/^-./.test(t)) {
          if (/^-(?:x|i|@|b|n|t|tt|P|-exclude|-include)/.test(t)) box.odd = true;
          if (/^-[a-zA-Z\d]*[dTsFu]/.test(t)) return null;
          if (/^-[a-zA-Z\d]*j|^--junk-paths/.test(t)) box.flat = true;
          if (/^-[a-zA-Z\d]*m/.test(t)) box.gone = true;
        } else if (first) { first = false; file(t === '-' || /\.\w+$/.test(t) ? words[k] : renamed(words[k], '.zip')); } else box.names.push(words[k]);
      }
      return box.names.length ? box : null;
    }
    if (name === 'unzip') {
      box.kind = 'zip';
      box.mode = 'x';
      let first = true;
      for (let k = 0; k < words.length; k++) {
        const t = words[k].value;
        if (/^-[a-zA-Z]*d$/.test(t)) box.base = words[++k];
        else if (/^-d./.test(t)) box.base = cut(words[k], 2);
        else if (t === '-x') { box.odd = true; break; } else if (/^-./.test(t)) {
          if (/[ltvzZ]/.test(t)) return null;
          if (/[pc]/.test(t)) box.say = true;
          if (/j/.test(t)) box.flat = true;
          if (/n/.test(t)) box.keep = true;
        } else if (first) { first = false; file(/\.\w+$/.test(t) ? words[k] : renamed(words[k], '.zip')); } else box.names.push(words[k]);
      }
      return box.file ? box : null;
    }
    // 中身は読まないが、どのファイルから取り出したかは分かるもの
    if (/^dpkg(?:-deb)?$/.test(name)) {
      const own = words.filter((w) => !/^-/.test(w.value));
      return words.some((w) => /^(?:-[xXR]|--extract|--vextract|--raw-extract)$/.test(w.value)) && own.length > 1 ? { ...box, kind: 'deb', mode: 'x', file: own[0], base: own[1] } : null;
    }
    if (name === 'gem') {
      const at = words[1];
      return words.length > 1 && words[0].value === 'unpack' && /\.gem$/.test(at.value) && !at.dynamic ? { ...box, kind: 'gem', mode: 'x', file: at, base: renamed({ ...at, value: at.value.replace(/^.*\/|\.gem$/g, ''), text: at.value.replace(/^.*\/|\.gem$/g, '') }, '') } : null;
    }
    if (/^7z[ar]?$/.test(name)) {
      const own = words.filter((w) => !/^-/.test(w.value)), to = words.find((w) => /^-o./.test(w.value));
      const mode = own.length > 1 ? own[0].value : '';
      if (!/^[axe]$/.test(mode)) return null;
      return { ...box, kind: '7z', mode: mode === 'a' ? 'c' : 'x', flat: mode === 'e', file: own[1], names: own.slice(2), base: to ? cut(to, 2) : null, say: words.some((w) => w.value === '-so'), odd: words.some((w) => /^-[xi]/.test(w.value)) };
    }
    return null;
  }

  // head や tac のように、受け取った行を、選んだり、並べ替えたり、置き換えたりして出すもの。受け取った文字から、出す文字を作る関数を返す。ほかは null
  /** @param {string} name @param {string[]} args @returns {((t: string) => string | null) | null} */
  function through(name, args) {
    const by = passed(name, args);
    // 終わりの行に改行がなくても、改行を付けて出すもの
    const fn = by && /^(?:[gmn]?awk|[ef]?grep|nl|paste|sort|uniq|cut|fmt|jq)$/.test(name) && !(name === 'jq' && args.some((t) => /^-\w*j/.test(t))) ? (t) => by(!t || /\n$/.test(t) ? t : `${t}\n`) : by;
    if (fn) given.set(fn, args);
    return fn;
  }
  /** @param {string} name @param {string[]} args @returns {((t: string) => string | null) | null} */
  function passed(name, args) {
    const plain = args.join(' ');
    const lines = LINES;
    if (/^(?:cat|pv|paste)$/.test(name) && args.every((t) => t === '-') || name === 'tee' && args.every((t) => t === '-a' || !/^-/.test(t))) return (t) => t;
    if (name === 'tac' && !plain) return (t) => (t.length > 10000 ? null : (t.match(/[^\n]*\n|[^\n]+$/g) || []).reverse().join(''));
    if (name === 'uniq' && !plain) return lines((l) => l.filter((x, i) => !i || x !== l[i - 1]));
    if (name === 'sort' && /^(?:-[ur]+)?$/.test(plain)) return lines((l) => { const all = (/u/.test(plain) ? [...new Set(l)] : l).sort(); return /r/.test(plain) ? all.reverse() : all; });
    if (name === 'sponge' && !plain) return (t) => t;
    // 並べ替える行が 1 つだけのときと、直す文字のないとき
    if (name === 'shuf' && !plain) return (t) => (/\n./.test(t) ? null : t);
    if (name === 'col' && /^(?:-[bx]+)?$/.test(plain)) return (t) => (/[^\x20-\x7e\n]/.test(t) ? null : t);
    if (name === 'strings' && !plain) return (t) => (/[^\x20-\x7e\n]/.test(t) ? null : (t.match(/[^\n]{4,}/g) || []).map((x) => `${x}\n`).join(''));
    if (name === 'rev' && !plain) return lines((l) => l.map((x) => [...x].reverse().join('')));
    // xargs echo は、語を空白 1 つでつなぐ
    // xargs -0 echo は、\0 で区切るので、改行もそのまま残る
    if (name === 'xargs' && /^(?:-0|--null)(?: echo)?$/.test(plain)) return (t) => (t.includes('\0') ? null : `${t.replace(/\n$/, '')}\n\n`);
    if (name === 'xargs' && /^(?:echo)?$/.test(plain)) return (t) => (/["'\\\0]/.test(t) ? null : t.trim().split(/\s+/).join(' '));
    if (name === 'cut') {
      const c = /^-[cb] ?([\d,-]+)$/.exec(plain);
      const f = /^(?:-d ?([^\\]) )?-f ?([\d,-]+)(?: -d ?([^\\]))?$/.exec(plain);
      const spans = ((c || f || [])[c ? 1 : 2] || '').split(',').map((x) => /^(?:(\d+)|(\d*)-(\d*))$/.exec(x));
      if (!c && !f || spans.some((x) => !x || x[0] === '-')) return null;
      const pick = (/** @type {string[]} */ l) => l.filter((_, i) => spans.some((x) => x && (x[1] ? i + 1 === Number(x[1]) : i + 1 >= Number(x[2] || 1) && i + 1 <= Number(x[3] || Infinity))));
      const by = f ? f[1] || f[3] || '\t' : '';
      const cuts = lines((l) => l.map((x) => (by && !x.includes(by) ? x : pick(by ? x.split(by) : [...x]).join(by))));
      // GNU の cut -c は、文字ではなくバイトで数えるので、日本語などは読まない
      return (/** @type {string} */ t) => (c && /[^\x00-\x7f]/.test(t) ? null : cuts(t));
    }
    if (name === 'sed') return sedOf(args);
    if (name === 'tr') return trOf(args);
    if (/^[ef]?grep$/.test(name)) return grepOf(name, args);
    if (name === 'paste') { const m = /^(?:-s ?(?:-d ?([^\\]))?|-d ?([^\\]) -s|-sd ?([^\\]))$/.exec(plain); const all = m && lines((l) => [l.join(m[1] || m[2] || m[3] || '\t')]); return all && ((t) => all(t) || '\n'); }
    if (name === 'nl' && /^(?:-b ?a)?$/.test(plain)) { let n = 0; return lines((l) => { n = 0; return l.map((x) => (x || plain ? `${String(++n).padStart(6)}\t${x}` : '       ')); }); }
    if (/^(?:fold|fmt|expand|unexpand)$/.test(name)) return narrowed(name, plain);
    if (name === 'jq') return /^(?:-R -?r|-r -R|-Rr|-rR) \.$/.test(plain) ? lines((l) => l) : /^-R \.$/.test(plain) ? (t) => (/[^\x20-\x7e\n]/.test(t) ? null : lines((l) => l.map((x) => JSON.stringify(x)))(t)) : null;
    // 英数字と記号は、よく使う文字コードのどれでも同じ
    if (name === 'iconv' || name === 'uconv') { const odd = /utf-?(?:16|32|7)|ucs|ebcdic|ibm|unicode/i.test(plain) || name === 'uconv' && args.some((t) => /^-x|--(?!from|to)/.test(t)); return (t) => (odd || /[^\x00-\x7f]/.test(t) ? null : t); }
    if (name === 'dos2unix' && !plain) return (t) => t.replace(/\r\n/g, '\n');
    if (name === 'unix2dos' && !plain) return (t) => (t.includes('\r') ? null : t.replace(/\n/g, '\r\n'));
    if (name === 'openssl') return /^(?:base64|enc -base64)(?: -[dA])* -d(?: -A)*$/.test(plain) ? decoded : null;
    if (name === 'perl') { const p = perlOf(args); const steps = p && p.print && !p.rest.length ? stepsOf(p.code, true, true) : null; return steps && LINES(edited(steps, false)); }
    if (name === 'base64') return /^(?:-d|-D|--decode|-di|-d -i)$/.test(plain) ? decoded : /^(?:-w ?0)?$/.test(plain) ? (t) => (/[^\x00-\x7f]/.test(t) ? null : `${btoa(t).replace(plain ? /$^/ : /.{76}(?=.)/g, '$&\n')}${plain ? '' : '\n'}`) : null;
    if (name === 'dd') return args.every((t) => /^(?:bs|status)=/.test(t)) ? (t) => t : null;
    const pack = packing(name, args);
    if (pack) return (t) => (!pack.back ? pack.mark + t : opened(t, pack.mark));
    if (/^[gmn]?awk$/.test(name)) {
      const steps = subsOf(args);
      if (steps) return LINES(edited(steps, false));
      const m = /^(?:-F ?([^\s\\|.*+?^$()[\]{}]) )?(?:(?:(END) ?|NR ?(==|!=|<=|>=|<|>) ?(\d+) ?)?\{ ?print(?: ?\$(\d+|NF))? ?;? ?\}|NR ?(==|!=|<=|>=|<|>) ?(\d+)|1)$/.exec(plain);
      const cells = (/** @type {string} */ x) => (m && m[1] ? x.split(m[1]) : x.split(/\s+/).filter(Boolean));
      if (!m) return null;
      const n = Number(m[4] || m[7]);
      const fits = (/** @type {number} */ k) => ({ '==': k === n, '!=': k !== n, '<=': k <= n, '>=': k >= n, '<': k < n, '>': k > n })[m[3] || m[6] || ''] !== false;
      // END のときの $0 は、最後の行のまま
      return lines((l) => (m[2] ? l.slice(-1) : l.filter((_, i) => fits(i + 1))).map((x) => (!m[5] || m[5] === '0' ? x : m[5] === 'NF' ? cells(x).pop() || '' : cells(x)[Number(m[5]) - 1] || '')));
    }
    const n = /^(?:(?:-n ?|--lines=|-)(\d+))?$/.exec(plain);
    // 途中の行で切ったものは、その行の終わりの改行まで出る
    if (n && name === 'head') return (t) => { const all = t.split('\n'), k = Number(n[1] || 10); return all.length > k ? all.slice(0, k).map((x) => `${x}\n`).join('') : t; };
    const from = /^(?:-n ?|--lines=)\+(\d+)$/.exec(plain), size = /^(?:-c ?|--bytes=)(\+?)(\d+)$/.exec(plain);
    if (from && name === 'tail') return lines((l) => l.slice(Math.max(0, Number(from[1]) - 1)));
    if (size && /^(?:head|tail)$/.test(name)) return (t) => { const k = Number(size[2]); return /[^\x00-\x7f]/.test(t) || size[1] && name === 'head' ? null : name === 'head' ? t.slice(0, k) : size[1] ? t.slice(Math.max(0, k - 1)) : k ? t.slice(-k) : ''; };
    if (n && name === 'tail') return lines((l) => l.slice(Math.max(0, l.length - Number(n[1] || 10))));
    return null;
  }

  // ---- 読むファイル ----

  /** 縮めるものか、戻すものか @param {string} name */
  const squeezes = (name) => { const own = SAME[name] || name; return Object.keys(PACKS).some((k) => k === own || PACKS[k].includes(own)); };
  // 後ろに値を取るオプション
  const TAKES = /** @type {Record<string, RegExp>} */ ({ head: /^-[nc]$/, tail: /^-[nc]$/, cut: /^-[dfcb]$/, sort: /^-[ktoST]$/, sed: /^-[nErsz]*[ef]$|^--(?:expression|file)$/, awk: /^-[Fvf]$/, base64: /^-w$/, perl: /^-[pnlw]*[eE]$/, uniq: /^-[fsw]$/, nl: /^-\w$/, grep: /^-[a-zA-Z]*[efmABC]$/, paste: /^-s?d$/, fold: /^-s?w$/, fmt: /^-w$/, expand: /^-t$/, unexpand: /^-t$/, iconv: /^-[ft]$|^--(?:from|to)-code$/, uconv: /^-[ftx]$|^--(?:from|to)-code$/ });
  // ファイルの前に書く、編集の文などの数
  const FIRST = /** @type {Record<string, number>} */ ({ sed: 1, awk: 1, perl: 1, tr: 2, grep: 1, jq: 1 });
  const CODED = /^-(?:[a-zA-Z]*[ef]|-(?:expression|file)=?.*)/;
  // そのコマンドに渡した言葉を、読むファイルと、ほかのものに分ける。中身を順に出すだけのもののほかは、null
  /** @param {string} name @param {any[]} words @returns {{ files: any[], args: any[] } | null} */
  function inputs(name, words) {
    if (name === 'dd') { const from = words.find((w) => /^if=./.test(w.value)); return words.some((w) => /^of=/.test(w.value)) ? null : { files: from ? [cut(from, 3)] : [], args: words.filter((w) => w !== from) }; }
    if (!/^(?:cat|pv|tac|head|tail|sort|uniq|rev|nl|cut|sed|perl|[gmn]?awk|base64|[ef]?grep|paste|fold|fmt|expand|unexpand|jq|iconv|uconv|shuf|col|strings)$/.test(name) && !squeezes(name)) return null;
    const id = /awk$/.test(name) ? 'awk' : /grep$/.test(name) ? 'grep' : name, takes = TAKES[id];
    let skip = FIRST[id] && !words.some((w) => CODED.test(w.value)) ? FIRST[id] : 0;
    const files = [], args = [];
    for (let k = 0; k < words.length; k++) {
      const t = words[k].value;
      if (/^-./.test(t)) { args.push(words[k]); if (takes && takes.test(t) && words[k + 1]) args.push(words[++k]); } else if (skip) { skip--; args.push(words[k]); } else files.push(words[k]);
    }
    const pack = packing(name, args.map((w) => w.value));
    // gzip f は、f.gz に書いて、何も出さない
    return pack && !pack.out && files.length ? null : { files, args };
  }
  // of=f の f のように、はじめの何文字かを除いた言葉
  /** @param {any} w @param {number} n */
  const cut = (w, n) => ({ ...w, value: w.value.slice(n), text: w.text.startsWith(w.value.slice(0, n)) ? w.text.slice(n) : w.text, start: w.start + n, parts: w.parts.map((/** @type {any} */ p, /** @type {number} */ k) => (k || p.type !== 'text' ? p : { ...p, value: p.value.slice(n), start: p.start + n })).filter((/** @type {any} */ p) => p.type !== 'text' || p.value) });

  // ---- 書いてあるとおりの文字を出すプログラム ----

  // 引用符で囲んだ文字。値が入るものは null
  /** @param {string} t @param {RegExp} live その言葉で、" " の中に書くと値になる印 */
  function literal(t, live) {
    const q = t[0], own = t.slice(1, -1);
    if (!/^(["'])(?:(?!\1)[^\\\n]|\\[\s\S])*\1$/.test(t) || q === '"' && live.test(own) || /\\[^nt\\"']/.test(own)) return null;
    return own.replace(/\\([\s\S])/g, (w, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
  }
  const TEXT = `("(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*')`;
  const SPEAKS = /** @type {Record<string, { take: RegExp, say: RegExp, live: RegExp, end: string }>} */ ({
    python: { take: /^-c$/, say: new RegExp(`^print\\(${TEXT}\\)$`), live: /^$/, end: '\n' },
    ruby: { take: /^-e$/, say: new RegExp(`^puts[ (] *${TEXT}\\)?$`), live: /#[{$@]/, end: '\n' },
    node: { take: /^(?:-e|--eval)$/, say: new RegExp(`^console\\.log\\(${TEXT}\\)$`), live: /^$/, end: '\n' },
    perl: { take: /^-e$/, say: new RegExp(`^print[ (] *${TEXT}\\)?$`), live: /[$@]/, end: '' },
    php: { take: /^-r$/, say: new RegExp(`^echo *${TEXT}$`), live: /\$/, end: '' },
    awk: { take: /^(?=BEGIN)/, say: new RegExp(`^print[ (] *${TEXT}\\)?$`), live: /^$/, end: '\n' },
  });
  // python3 -c 'print("ls")' のように、決まった文字を出すだけのプログラムが、出す文字。ほかは null
  /** @param {string} name @param {string[]} args @returns {string | null} */
  function prints(name, args) {
    const own = SPEAKS[/awk$/.test(name) ? 'awk' : /^python[\d.]*$/.test(name) ? 'python' : name === 'nodejs' ? 'node' : name];
    if (!own || !own.take.test(args[0] || '')) return null;
    let code = args[1];
    if (own === SPEAKS.awk) { const m = /^BEGIN *\{([\s\S]*)\}$/.exec((args[0] || '').trim()); if (!m) return null; code = m[1]; } else if (args.length !== 2) return null;
    let out = '';
    // 引用符の中の ; では、分けない
    for (const one of (code || '').match(new RegExp(`(?:${TEXT}|[^;\\n"'])+`, 'g')) || []) {
      const t = one.trim();
      if (!t || t === 'exit') continue;
      const m = own.say.exec(t), said = m && literal(m[1], own.live);
      if (said === null) return null;
      out += said + own.end;
    }
    return out || null;
  }
  // 出したものの終わりに、改行を足さないもの。読んだものや、書いたものの終わりが、そのまま出る
  const keepsEnd = (/** @type {string} */ name) => /^(?:perl|php|base64|openssl|dd|head|tail|tr|pv|iconv|uconv|dos2unix|unix2dos|expand|unexpand|fold|sed|rev|tac|tar|bsdtar|gtar|unzip|7z[ar]?)$/.test(name) || squeezes(name);

  // ---- ファイルをどう変えるか ----

  /**
   * kind は、次のどれか。maybe は、変えないこともあるもの
   *   copy  from の中身を to に入れる。by は、入れる前に文字をどう変えるか。self は、to がリンクなら、指す先ではなく、リンクのほうを置き換えるもの
   *   feed  受け取った文字を to に入れる。more は、後ろに足すもの
   *   edit  at の中身を by で書き換える。リンクは、ふつうのファイルに置き換わる。
   *         sed -i "s/a/$x/" のように変数が入るものは、by の代わりに、args の値を入れて make で作る
   *   empty at を空にする
   *   drop  at を消す
   *   link  to を、from を指す名前にする。hard は、ハードリンク。here は、from を、リンクのある所ではなく、今いる場所から見るもの
   *   touch at を、分からないものに変えることがある
   *   lose  at の中身が、分からないものに入れ替わる。web は、ダウンロードしたもの、made は、それまでになくても作るもの。old は、git checkout のように、前からあった中身に戻すもの
   *   text  to に、text を書く
   *   dir   at は、ディレクトリ
   *   pack  names を、box の形にまとめて、to に入れる
   *   unpack  box の中身を取り出す
   *   parts from を、cut で分けて、names に 1 つずつ入れる
   *   look  at の中身を、画面に全部出すか、決まった値と合うかを確かめる。sure は、画面につながっていなくても数えるもの
   *   far   離れた所から、at に取ってくる。ファイルか、いくつものファイルの入ったディレクトリ。web は、ネット上のもの
   *   all   今いるディレクトリの、どのファイルも変えることがある。gone は、消すもの
   * into は、to がディレクトリのときに、代わりに入る名前。deep は、ディレクトリなら、中のものも変えるもの。keep は、to がもうあれば、何もしないもの
   * @typedef {{ kind: 'copy' | 'feed' | 'edit' | 'empty' | 'drop' | 'link' | 'touch' | 'lose' | 'text' | 'dir' | 'pack' | 'unpack' | 'parts' | 'look' | 'far' | 'all', at?: any, from?: any, to?: any, into?: any, names?: any[], made?: boolean, sure?: boolean, list?: any, like?: RegExp, old?: boolean, box?: Box, text?: string, by?: ((t: string) => string | null) | null, cut?: (t: string) => string[] | null, args?: any[], make?: (list: string[]) => ((t: string) => string | null) | null, more?: boolean, self?: boolean, hard?: boolean, here?: boolean, force?: boolean, maybe?: boolean, deep?: boolean, top?: any, inner?: string, keep?: boolean, web?: boolean, gone?: boolean }} Act
   */

  // 中身を変えないと分かっているもの
  const CALM = /^(?:cat|tac|head|tail|less|more|grep|egrep|fgrep|zgrep|wc|diff|cmp|stat|file|ls|chmod|chown|chgrp|touch|echo|printf|print|test|\[|sha\d+sum|md5sum|cksum|sh|bash|zsh|dash|ksh|fish|csh|tcsh|source|\.|crontab|at|batch|ssh|xargs|find|export|local|declare|typeset|readonly|cd|pushd|popd|mkdir|rmdir|exec|eval|exit|return|read|mapfile|readarray|readlink|realpath|basename|dirname|du|df|cut|tr|uniq|rev|nl|awk|gawk|mawk|base64|jq|curl|wget|python[\d.]*|node|ruby|php|true|false|:|kill|sleep|which|type|command|alias|unalias|unset|shift|set|trap|wait)$/;
  // 自分で書いたソースから、動かすファイルを作るもの
  const BUILDS = /^(?:[\w.-]+-)?(?:gcc|g\+\+|cc|c\+\+|clang(?:\+\+)?|tcc|ld|as|nasm|yasm|go|rustc|cargo|ghc|gfortran|javac|dotnet|swiftc|zig|ocamlc|ocamlopt|fpc|nim|crystal|make|cmake|ninja|docker|podman|ocamlfind|kotlinc|dmd|ldc2|shc|esbuild|swc|tsc|rollup|webpack|parcel|vite|babel|pyinstaller|nuitka3?|terser|uglifyjs)(?:-[\d.]+)?$/;
  /** @param {any} w @param {any} from 名前が / で終わるときや . のときは、その中の、同じ名前のファイル */
  const within = (w, from, always = false) => {
    const last = from.value.replace(/\/+$/, '').replace(/^.*\//, '');
    if (!always && !/\/$|(?:^|\/)\.{1,2}$/.test(w.value) || from.dynamic && /[$`]/.test(last)) return w;
    return w.dynamic ? renamed(w, `${/\/$/.test(w.value) ? '' : '/'}${last}`) : { ...w, value: `${w.value.replace(/\/+$/, '')}/${last}` };
  };
  /** @param {string} t @param {string} s */
  const added = (t, s) => (/["']$/.test(t) ? t.slice(0, -1) + s + t.slice(-1) : t + s);
  // その名前の後ろに、.bak などを付けた言葉
  /** @param {any} w @param {string} s */
  const renamed = (w, s) => ({ ...w, value: w.value + s, text: added(w.text, s), parts: [...w.parts, { type: 'text', value: s, start: w.end, end: w.end }] });

  // 書いてあるとおりの言葉
  const plainly = (/** @type {string} */ t) => ({ value: t, text: t, dynamic: false, glob: false, quoted: true, start: 0, end: 0, parts: [{ type: 'text', value: t, start: 0, end: 0 }] });
  // split と csplit。できる名前は、はじめの 10 個まで
  const PIECES = 10;
  /** @param {string} name @param {any[]} words @returns {Act[]} */
  function partsOf(name, words) {
    /** @type {Record<string, string>} */
    const opt = {};
    /** @type {any} */
    let front = null;
    const own = [];
    let odd = false;
    for (let k = 0; k < words.length; k++) {
      const t = words[k].value, long = /^--(lines|bytes|suffix-length|numeric-suffixes|additional-suffix|prefix|digits|elide-empty-files|quiet|silent|verbose)(?:=([\s\S]*))?$/.exec(t);
      if (long) { const c = /** @type {Record<string, string>} */ ({ lines: 'l', bytes: 'b', 'suffix-length': 'a', 'numeric-suffixes': 'd', 'additional-suffix': '+', prefix: 'f', digits: 'n' })[long[1]]; if (c === 'f') front = long[2] === undefined ? words[++k] : cut(words[k], 9); else if (c) opt[c] = long[2] === undefined && c !== 'd' ? (words[++k] || {}).value || '' : long[2] || '0'; continue; }
      const m = /^-([dszkqu]*)(?:([lbafnCtx])([\s\S]*))?$/.exec(t), size = /^-(\d+)$/.exec(t);
      if (size && name === 'split') { opt.l = size[1]; continue; }
      if (t === '-' || !/^-/.test(t)) { own.push(words[k]); continue; }
      if (!m) { odd = true; continue; }
      if (m[1].includes('d')) opt.d = '0';
      if (m[2] === 'f') front = m[3] ? cut(words[k], t.length - m[3].length) : words[++k]; else if (m[2]) opt[m[2]] = m[3] || (words[++k] || {}).value || '';
    }
    const [from, ...rest] = own;
    if (!from) return [];
    const two = name === 'csplit';
    const head = two ? front || plainly('xx') : rest[0] || plainly('x');
    const wide = Number((two ? opt.n : opt.a) || 2), first = Number(opt.d || 0);
    const label = (/** @type {number} */ k) => (two || opt.d !== undefined ? String(k + first).padStart(wide, '0') : 'a'.repeat(Math.max(0, wide - 1)) + String.fromCharCode(97 + k)) + (opt['+'] || '');
    const by = (/** @type {string[]} */ l, /** @type {number[]} */ at) => { const out = []; let k = 0; for (const n of [...at, l.length]) { out.push(l.slice(k, n).join('')); k = n; } return out; };
    /** @param {string} t @returns {string[] | null} */
    const cutUp = (t) => {
      const lines = t.match(/[^\n]*\n|[^\n]+$/g) || [];
      if (odd || opt.C !== undefined || opt.t !== undefined || opt.x !== undefined || !two && opt.n !== undefined) return null;
      if (two) {
        const at = rest.map((w) => (/^\d+$/.test(w.value) ? Number(w.value) - 1 : NaN));
        return at.some((n, k) => !(n >= (at[k - 1] || 0)) || n > lines.length) ? null : by(lines, at);
      }
      if (opt.b !== undefined) {
        const m = /^(\d+)([kKmM]?)$/.exec(opt.b), n = m ? Number(m[1]) * ({ '': 1, k: 1024, m: 1048576 }[m[2].toLowerCase()] || 1) : 0;
        return !n || /[^\x00-\x7f]/.test(t) ? null : t.match(new RegExp(`[\\s\\S]{1,${Math.min(n, 60000)}}`, 'g')) || [];
      }
      const n = Number(opt.l || 1000);
      return n ? Array.from({ length: Math.ceil(lines.length / n) }, (_, k) => lines.slice(k * n, k * n + n).join('')) : null;
    };
    return [{ kind: 'parts', from: from.value === '-' ? null : from, names: Array.from({ length: PIECES }, (_, k) => renamed(head, label(k))), cut: cutUp }];
  }
  // 離れた所を指す言葉。https://… と、user@host:… と host:…
  const REMOTE = /^\w[\w+.-]*:\/\/|^(?:[\w.-]+@)?[\w.-]{2,}:(?!\/\/)/;
  // git で、手元のファイルを変えるもの
  /** @param {any[]} words @returns {Act[]} */
  function gitOf(words) {
    let k = 0;
    while (words[k] && /^-/.test(words[k].value)) k += /^-[cC]$/.test(words[k].value) ? 2 : 1;
    const sub = words[k] ? words[k].value : '', rest = words.slice(k + 1);
    const at = rest.findIndex((w) => w.value === '--');
    const has = (/** @type {RegExp} */ re) => rest.some((w) => re.test(w.value));
    const own = (at >= 0 ? rest.slice(at + 1) : rest.filter((w, i) => !/^-/.test(w.value) && !(i && /^(?:-s|--source)$/.test(rest[i - 1].value))));
    const lost = (/** @type {any[]} */ list) => list.map((x) => /** @type {Act} */ ({ kind: 'lose', at: x, deep: true, old: true }));
    if (sub === 'restore') return has(/^(?:-S|--staged)$/) && !has(/^(?:-W|--worktree)$/) ? [] : lost(own);
    // git checkout x の x は、ブランチの名前のこともある
    if (sub === 'checkout') return at >= 0 ? lost(own) : has(/^-[bB]$/) ? [] : own.length === 1 && own[0].value === '.' ? lost(own) : own.map((x) => ({ kind: 'touch', at: x, deep: true, old: true }));
    if (sub === 'rm') return has(/^(?:-n|--dry-run|--cached)$/) ? [] : own.map((x) => ({ kind: 'drop', at: x, deep: true }));
    if (sub === 'mv') return acts('mv', rest);
    if (sub === 'clone') {
      const [from, to] = rest.filter((w, i) => !/^-/.test(w.value) && !(i && /^(?:-[bocju]|--(?:branch|origin|config|depth|jobs|template|reference|upload-pack|separate-git-dir|filter|shallow-since))$/.test(rest[i - 1].value)));
      return from && (from.dynamic || REMOTE.test(from.value)) ? [{ kind: 'far', at: to || null, from, web: true, deep: true }] : [];
    }
    if (sub === 'clean') return has(/^-[a-zA-Z]*n|^--dry-run$/) ? [] : [{ kind: 'all', gone: true, names: own }];
    if (sub === 'reset' && has(/^--hard$/) || sub === 'stash' && !has(/^(?:list|show|drop|clear|branch|create|store)$/)) return [{ kind: 'all', old: true }];
    return [];
  }

  // プログラムの中で、書いてあるとおりの文字を、ファイルに書くもの。1 つ目がファイルの名前、2 つ目が文字。more は、後ろに足すもの
  const NAMED = `("[^"\\\\\\n]+"|'[^'\\\\\\n]+')`;
  const PENS = /** @type {Record<string, RegExp[]>} */ ({
    python: [new RegExp(`open\\(${NAMED}, *(?:mode *= *)?["']([wax])[bt]?["'][^)]*\\)(?:\\.write\\(${TEXT}\\)|( as \\w+: *\\w+\\.write\\()${TEXT}\\))?`, 'g'), new RegExp(`Path\\(${NAMED}\\)\\.(w)rite_text\\(${TEXT}\\)`, 'g')],
    ruby: [new RegExp(`(?:File|IO)\\.(w)rite[ (] *${NAMED} *, *${TEXT}`, 'g'), new RegExp(`File\\.open\\(${NAMED}, *["']([wa])`, 'g')],
    node: [new RegExp(`(write|append)File(?:Sync)?\\(${NAMED} *, *${TEXT}`, 'g')],
    perl: [new RegExp(`open[ (] *(?:my +)?\\$?\\w+ *, *["'](>>?)["'] *, *${NAMED} *\\)?(?: *;\\s*print *\\{?\\$?\\w+\\}? +${TEXT})?`, 'g')],
    php: [new RegExp(`(file)_put_contents\\(${NAMED} *, *${TEXT} *\\)`, 'g')],
  });
  /** @param {string} name @param {any[]} words @returns {Act[] | null} 書くものがなければ null */
  function writesOf(name, words) {
    /** @type {Act[]} */
    const out = [];
    const bare = (/** @type {string} */ t) => t.slice(1, -1);
    if (/^[gmn]?awk$/.test(name) || name === 'sed') {
      const got = inputs(name, words);
      if (!got || got.args.some((w) => w.dynamic)) return null;
      const args = got.args.map((w) => w.value), from = got.files;
      /** @type {{ file: string, args: string[] }[]} */
      const all = [];
      if (name === 'sed') {
        const k = args.findIndex((t) => /(?:^|[;\s\d\/$}]|[gp])w +\S+\s*$/.test(t));
        const m = k >= 0 && /^([\s\S]*?)w +(\S+)\s*$/.exec(args[k]);
        if (!m) return null;
        // -n のときに、w だけを書いたものは、p で出すものと同じ
        const quiet = args.map((t, i) => (i === k ? `${m[1]}p` : t));
        if (!/;/.test(m[1])) all.push({ file: m[2], args: args.some((t) => /^-[a-zA-Z]*n|^--quiet|^--silent/.test(t)) ? quiet : ['-n', ...quiet] }); else all.push({ file: m[2], args: ['-f'] });
      } else {
        const at = args.findIndex((t) => /\{/.test(t)), t = at >= 0 ? args[at] : '';
        const re = /\s*>>?\s*"([^"\\]+)"/g;
        for (const f of new Set([...t.matchAll(re)].map((m) => m[1]))) all.push({ file: f, args: [...t.matchAll(re)].length > 1 ? [] : args.map((x, i) => (i === at ? x.replace(re, '') : x)) });
      }
      for (const { file, args: rest } of all) {
        if (/^\/dev\//.test(file)) continue;
        const to = plainly(file), said = rest.length ? prints(name, rest) : null, by = rest.length ? through(name, rest) : null;
        if (said !== null) out.push({ kind: 'text', to, text: said }); else if (by && from.length === 1) out.push({ kind: 'copy', from: from[0], to, by }); else if (by && !from.length) out.push({ kind: 'feed', to, by }); else out.push({ kind: 'lose', at: to, made: true });
      }
      return out.length ? out : null;
    }
    const id = /^python[\d.]*$/.test(name) ? 'python' : name === 'nodejs' ? 'node' : name, own = SPEAKS[id], pens = PENS[id];
    const k = own && pens ? words.findIndex((w) => own.take.test(w.value)) : -1;
    const code = k >= 0 && words[k + 1] ? words[k + 1].value : '';
    if (!code) return null;
    for (const pen of pens) for (const m of code.matchAll(pen)) {
      const flip = /^["']/.test(m[1]), file = bare(flip ? m[1] : m[2]), how = flip ? m[2] : m[1];
      const more = /^(?:a|append|>>)$/.test(how);
      const last = [...m].slice(3).filter((t) => t && /^["']/.test(t)).pop();
      const said = last ? literal(last, own.live) : null, to = plainly(file);
      // 同じファイルに、続けて何度か書くものは、読まない
      if (said !== null && (code.match(/write|print|puts|put_contents/g) || []).length === 1) out.push({ kind: 'text', to, text: said, more }); else out.push({ kind: 'lose', at: to, made: true });
    }
    return out.length ? out : null;
  }

  // 中身を全部、画面に出すか、決まった値と合うかを確かめるもの。sed -n p f のようなものは、試しに文字を渡して、どの行も残るかで決める
  // 辞書にあるコマンドのうち、渡した URL の最後の名前で、手元に取ってくるもの
  const FETCH = /^(?:(?:aria2c|yt-dlp) |svn (?:export|checkout|co) |helm pull |https? (?:.* )?(?:-d|--download)(?: |$))/;
  // aria2c -d d -o f のように、置く場所を別に書くもの。そこに置いたときの名前を返す
  /** @type {Record<string, string[]>} */
  const DIR = Object.assign(Object.create(null), { aria2c: ['-d', '--dir'], wget: ['-P', '--directory-prefix'], curl: ['--output-dir'], pip: ['-d', '--dest'], npm: ['--pack-destination'], dnf: ['--destdir', '--downloaddir'], gh: ['-D', '--dir'] });
  // 取ってきたものを書き込むファイルを書くもの
  /** @type {Record<string, string[]>} */
  const SAVE = Object.assign(Object.create(null), { curl: ['-o', '--output'], wget: ['-O', '--output-document'], aria2c: ['-o', '--out'] });
  /**
   * オプションに渡した値。names は、同じ意味の名前。-d d、-dd、-qd d、-qdd、--dir d、--dir=d のどの形でも読む。
   * -fsSLo のようにまとめて書いたものは、前に書いた文字が値を取らないときだけ読む
   * @param {string} name @param {string[]} names @param {any[]} words @returns {any[]}
   */
  function valuesOf(name, names, words) {
    const spec = root.CommandDict.get(name);
    const takes = (/** @type {string} */ c) => { const o = spec && spec.optMap.get(`-${c}`); return Boolean(o && o.arg && !o.arg.optional); };
    const out = [];
    for (let k = 0; k < words.length && words[k].value !== '--'; k++) {
      const v = words[k].value;
      for (const n of names) {
        const long = n[1] === '-', p = v === n ? v.length - 1 : long ? (v.startsWith(`${n}=`) ? n.length : 0) : /^-[a-zA-Z\d#]*$/.test(v.slice(0, v.indexOf(n[1]) + 1)) ? v.indexOf(n[1]) : 0;
        if (p < 1 || !long && [...v.slice(1, p)].some(takes)) continue;
        const w = p === v.length - 1 && (!long || v === n) ? words[++k] : cut(words[k], p + 1);
        if (w) out.push(w);
        break;
      }
    }
    return out;
  }
  /** @param {string} name @param {any[]} words @param {any} w @returns {any} */
  const placed = (name, words, w) => { const to = DIR[name] ? valuesOf(name, DIR[name], words)[0] : null; return !to ? null : w ? within(to, w, true) : to; };
  // 名前だけを渡すと、版などの付いた名前で取ってくるもの。npm pack left-pad は left-pad-1.3.0.tgz、apt-get source x は x-1.0 というディレクトリ
  const GETS = /** @type {[RegExp, string, string][]} */ ([
    [/^(?:npm|pnpm) pack$/, '-[\\d*][^\\/]*\\.tgz$', 'npm'],
    [/^pip3? download$/, '(?:-[\\d*][^\\/]*)?\\.(?:tar\\.(?:gz|bz2)|tgz|zip|whl)$', 'pip'],
    [/^gem fetch$/, '(?:-[\\d*][^\\/]*)?\\.gem$', ''],
    [/^gem unpack$/, '(?:-[\\d*][^\\/]*)?\\/', ''],
    [/^(?:apt|apt-get|aptitude) download$/, '_[^\\/]*\\.deb$', ''],
    [/^(?:apt|apt-get) source$/, '[-_][\\d*][^\\/]*(?:\\/|$)', ''],
    [/^(?:dnf|yum) download$|^yumdownloader /, '-[\\d*][^\\/]*\\.rpm$', 'dnf'],
    [/^cpan -g$/, '-v?[\\d*][^\\/]*\\.(?:tar\\.gz|tgz|zip)$', ''],
  ]);
  // npx esbuild … の esbuild のように、本当に動くコマンドの名前
  const toolOf = (/** @type {string} */ name, /** @type {any[]} */ words) => (/^(?:npx|pnpx|bunx|uvx)$/.test(name) && words[0] ? words[0].value : name);
  /** @param {string} name @param {any[]} words @returns {Act[] | null} */
  function fetched(name, words) {
    // cpan -g のように、操作をオプションで書くものもある。yumdownloader は、操作を書かない
    const own = words.filter((w) => !/^-./.test(w.value)), op = name === 'yumdownloader' ? null : name === 'cpan' ? words[0] : own[0];
    const by = GETS.find(([re]) => re.test(`${name} ${op ? op.value : ''}`));
    if (!by) return null;
    const dir = by[2] && placed(by[2], words, null), top = dir && !dir.dynamic ? `${dir.value.replace(/^(?:\.\/)+|\/+$/g, '')}/`.replace(/^\.?\//, (/** @type {string} */ m) => (dir.value[0] === '/' ? '/' : m === './' ? '' : m)) : '';
    const plain = (/** @type {string} */ t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return own.filter((w) => w !== op).flatMap((w) => {
      // @a/b@1.0、x==1.0、x[y]、A::B の、名前の所だけを取り出す
      const m = /^(?:@([\w.-]+)\/)?([a-zA-Z][\w.-]*(?:::\w+)*)(?=$|[@=<>~![;])/.exec(w.value);
      if (!m || w.dynamic || /\.(?:gem|tgz|gz|whl|zip|txt)$/.test(m[2])) return [];
      const base = plain((m[1] ? `${m[1]}-` : '') + m[2].replace(/::/g, '-'));
      return [{ kind: /** @type {'far'} */ ('far'), like: new RegExp(`^${plain(top)}${by[2] === 'pip' ? base.replace(/(?:[-_]|\\\.)+/g, '[-_.]') : base}${by[1]}`, by[2] === 'pip' ? 'i' : '') }];
    });
  }
  // md5sum -c SHA256SUMS のように、一覧の名前と計り方が違うものは、読める行がなくて、何も確かめない。shasum は、長さで見分ける
  const fits = (/** @type {string} */ name, /** @type {any} */ list) => {
    const [own, said] = [name, list ? list.value.replace(/^.*\//, '') : ''].map((t) => (/(sha\d+|md5|b2|blake2)/i.exec(t) || [''])[0].toLowerCase().replace('blake2', 'b2'));
    return !own || !said || own === said;
  };
  // ファイルの名前だけを出すもの
  /** @param {string} name @param {string[]} args */
  const lister = (name, args) => (name === 'ls' ? !args.some((x) => /^-[a-zA-Z]*[lsign]|^--(?:format|size|inode)/.test(x)) : name === 'find' ? !args.some((x) => /^-(?:exec|ok|printf|fprint|fls|ls)/.test(x))
    : name === 'fd' || name === 'fdfind' ? !args.some((x) => /^-(?:x|X|l|-exec|-list|-format)/.test(x)) : name === 'grep' || name === 'rg' ? args.some((x) => /^-[a-zA-Z]*[lL]|^--files/.test(x)) : name === 'git' && (args[0] === 'ls-files' && !args.some((x) => /^-(?:s|-stage|-format)/.test(x)) || args[0] === 'diff' && args.includes('--name-only')));
  // 渡した文字を、そのまま出すか。tr a a や sed -n p のようなもの。見本には、引数に書いてある文字も入れて、それを変えるものを見分ける
  /** @type {WeakMap<Function, boolean>} */
  const plain = new WeakMap();
  /** @type {WeakMap<Function, string[]>} */
  const given = new WeakMap();
  const ODD = 'a\tb  \r\n\n\n  z  \nx\nx\nAZ 09 _-{}()[]<>@%&;:!?*+=^~`|\\ あ\n';
  const same = (/** @type {(t: string) => string | null} */ by) => {
    let is = plain.get(by);
    if (is === undefined) {
      const t = `${PROBE.join('\n')}\n${ODD}${(given.get(by) || []).flatMap((x) => [x, ...x.split(/[\/|,#:]/)]).join('\n')}\n`;
      is = by(t) === t;
      plain.set(by, is);
    }
    return is;
  };
  // 書き込む先を書く引数。at は、何番目か（負の数なら、後ろから）。least は、その書き方になる引数の数
  /** @type {Record<string, { at: number, least: number }>} */
  const SPOTS = Object.assign(Object.create(null), { xxd: { at: 1, least: 2 }, convert: { at: -1, least: 2 }, magick: { at: -1, least: 2 }, ffmpeg: { at: -1, least: 1 }, script: { at: 0, least: 1 }, patch: { at: 0, least: 1 } });
  const PROBE = Array.from({ length: 600 }, (_, k) => `${['rm -rf /tmp/x', '# y', '  if [ "$a" = b ]; then', 'V="z"', 'echo q | sh'][k % 5]} ${k}`);
  /** @type {Map<string, boolean>} */
  const probed = new Map();
  /** @param {string} name @param {any[]} words @returns {Act[]} */
  function looks(name, words) {
    const own = words.filter((w) => !/^-/.test(w.value));
    const seen = (/** @type {any[]} */ list, sure = false) => list.map((at) => /** @type {Act} */ ({ kind: 'look', at, sure }));
    if (/^(?:sha\d+sum|shasum|md5sum|b2sum|cksum)$/.test(name)) return words.some((w) => /^(?:-[a-z]*c|--check)$/.test(w.value)) ? (own.length ? own : [null]).filter((w) => fits(name, w)).map((list) => ({ kind: 'look', sure: true, list })) : [];
    const sign = signed(name, words);
    if (sign) return sign.make ? [] : sign.at ? [{ kind: 'look', at: sign.at, by: sign.by, sure: true }] : [];
    if (/^(?:view|vim?|nvim|nano|pico|emacs|code|gedit|less|more|most)$/.test(name)) return words.some((w) => /^(?:-es?|-c|-s|--batch|--script)$|^\+./.test(w.value)) && !/^(?:less|more|most)$/.test(name) ? [] : seen(own, !/^(?:less|more|most)$/.test(name));
    if (/^(?:cat|bat|batcat|nl|tac)$/.test(name)) return words.some((w) => /^(?:-r|--line-range)/.test(w.value)) ? [] : seen(own);
    const got = inputs(name, words);
    if (!got || !got.files.length || got.args.some((w) => w.dynamic)) return [];
    // 行の番号や色を付けるだけのオプションは、除いて調べる
    const args = got.args.map((w) => w.value).filter((t) => !(/grep$/.test(name) && /^(?:-n|--line-number|--colou?r(?:=\w+)?)$/.test(t))), key = JSON.stringify([name, args]);
    if (!probed.has(key)) { const by = through(name, args), out = by ? by(`${PROBE.join('\n')}\n`) : null, all = out ? out.split('\n') : [], has = new Set(all); probed.set(key, all.length > PROBE.length && PROBE.every((t, k) => all[k].includes(t) || has.has(t))); }
    return probed.get(key) ? seen(got.files) : [];
  }

  // 署名を作るか、確かめるもの。at は対象のファイル、by は署名のファイル
  /** @param {string} name @param {any[]} words @returns {{ make: boolean, at: any, by: any } | null} */
  function signed(name, words) {
    if (!/^(?:gpg2?|gpgv|minisign|signify|cosign|openssl)$/.test(name)) return null;
    const has = (/** @type {RegExp} */ re) => words.some((w) => re.test(w.value));
    const after = (/** @type {RegExp} */ re) => words.find((_, k) => k && re.test(words[k - 1].value)) || null;
    const files = words.filter((w, k) => !/^-/.test(w.value) && !(k && /^(?:-[ou]|--(?:output|keyring|homedir|local-user|default-key))$/.test(words[k - 1].value)));
    if (/^gpg/.test(name)) {
      if (name === 'gpgv' || has(/^--verify$/)) {
        const [by, at] = files;
        // gpg --verify f.sig は、f を確かめる
        const bare = by && /^(.+)\.(?:sig|asc|sign|gpg)$/.exec(by.value);
        return { make: false, at: at || (bare ? { ...by, value: bare[1], text: bare[1], parts: by.dynamic ? by.parts : plainly(bare[1]).parts } : null), by };
      }
      const kind = has(/^(?:-[a-zA-Z]*b[a-zA-Z]*|--detach-sign)$/) ? 'b' : has(/^--clear-?sign$/) ? 'c' : has(/^(?:-[a-zA-Z]*s[a-zA-Z]*|--sign)$/) ? 's' : '';
      const armor = has(/^(?:-[a-zA-Z]*a[a-zA-Z]*|--armor)$/);
      return kind ? { make: true, at: files[0], by: after(/^(?:-o|--output)$/) || files[0] && renamed(files[0], armor || kind === 'c' ? '.asc' : kind === 'b' ? '.sig' : '.gpg') } : null;
    }
    if (name === 'openssl') { const by = after(/^-signature$/); return by ? { make: false, at: files[files.length - 1], by } : null; }
    if (name === 'cosign') return has(/^verify-blob$/) ? { make: false, at: files[files.length - 1], by: after(/^--signature$/) } : has(/^sign-blob$/) && after(/^--output-signature$/) ? { make: true, at: null, by: after(/^--output-signature$/) } : null;
    const at = after(/^-[a-zA-Z]*m$/);
    return at ? { make: has(/^-[a-zA-Z]*S/), at, by: after(/^-x$/) || renamed(at, name === 'minisign' ? '.minisig' : '.sig') } : null;
  }

  // コマンドの名前と、渡した言葉から、ファイルの変え方を答える
  /** @param {string} name @param {any[]} words @returns {Act[]} */
  function acts(name, words) {
    const value = (/** @type {any} */ w) => w.value;
    const flags = words.filter((w) => /^-./.test(w.value)), own = words.filter((w) => !/^-./.test(w.value) && w.value !== '-');
    const has = (/** @type {string} */ c, /** @type {RegExp} */ long) => flags.some((w) => (/^--/.test(w.value) ? long.test(w.value) : new RegExp(`^-[a-zA-Z]*[${c}]`).test(w.value)));
    /** @returns {Act[]} */
    const touched = (/** @type {any[]} */ list) => list.map((at) => ({ kind: 'touch', at }));
    if (name === 'tee' || name === 'sponge') return own.map((to) => ({ kind: 'feed', to, more: has('a', /^--append$/) }));
    if (/^(?:rm|unlink|shred)$/.test(name)) return name === 'shred' && !has('u', /^--remove/) ? own.map((at) => ({ kind: 'edit', at, by: () => null })) : own.map((at) => ({ kind: 'drop', at, deep: has('rR', /^--recursive$/), maybe: has('iI', /^--interactive/) }));
    if (name === 'mkdir') return own.filter((w) => !words.some((x, k) => x.value === '-m' && words[k + 1] === w)).map((at) => ({ kind: 'dir', at }));
    const box = boxOf(name, words);
    if (box) {
      if (box.mode === 'x') return box.say ? [] : [{ kind: 'unpack', box, keep: box.keep }];
      const gone = /** @type {Act[]} */ (box.gone ? box.names.map((at) => ({ kind: 'drop', at, deep: true })) : []);
      return box.file ? [{ kind: 'pack', to: box.file, names: box.names, box, more: box.mode === 'r' || box.kind !== 'tar' }, ...gone] : gone;
    }
    if (name === 'split' || name === 'csplit') return partsOf(name, words);
    if (/^(?:ed|ex|red|vim?|nvim|emacs|nano|patch|dos2unix|unix2dos)$/.test(name)) {
      // 書いた手順で書き換えるもの。人が開くだけのエディターは、変えないこともある
      const by = through(name, []);
      const sure = /^(?:ed|ex|red)$/.test(name) || flags.some((w) => /^-(?:es|c|s)$|^-[esE]*c$|^--(?:batch|script)$/.test(w.value)) || words.some((w) => /^\+./.test(w.value));
      return by ? own.map((at) => ({ kind: 'edit', at, by })) : sure ? own.map((at) => ({ kind: 'lose', at })) : touched(own);
    }
    if (name === 'git') return gitOf(words);
    const told = writesOf(name, words);
    if (told) return told;
    const sign = signed(name, words);
    if (sign) return sign.make && sign.by ? [{ kind: 'lose', at: sign.by, made: true }] : [];
    // foo | uniq - f は、受け取ったものを f に書く
    const spots = words.filter((w) => !/^-./.test(w.value));
    if (name === 'uniq' && spots.length === 2 && spots[0].value === '-') return [{ kind: 'feed', to: spots[1], by: through(name, flags.map(value)) || (() => null) }];
    // openssl base64 -d -in f -out g
    if (name === 'openssl') {
      const [from, to] = ['-in', '-out'].map((k) => words.find((_, i) => i && words[i - 1].value === k) || null), rest = words.filter((w) => w !== from && w !== to && !/^-(?:in|out)$/.test(w.value)).map(value);
      const by = to ? through(name, rest) : null;
      if (to && by) return from ? [{ kind: 'copy', from, to, by }] : [{ kind: 'feed', to, by }];
      if (to) return [{ kind: 'lose', at: to, made: true }];
    }
    if (name === 'gh' && own.length > 2 && own[0].value === 'repo' && own[1].value === 'clone') return [{ kind: 'far', at: own[3] || null, from: own[2], web: true, deep: true }];
    if (/^python[\d.]*$/.test(name) && words.length > 2 && words[0].value === '-m' && /^pip3?$/.test(words[1].value)) return fetched('pip', words.slice(2)) || [];
    // gh release download は、-p で名前を書かなければ、何を取ってくるかが決まらない
    if (name === 'gh' && /^(?:release|run) download$/.test(own.slice(0, 2).map(value).join(' '))) {
      const k = words.findIndex((w) => /^(?:-[pOn]|--(?:pattern|output|name))$/.test(w.value)), one = k >= 0 && words[k + 1] && !/[*?[]/.test(words[k + 1].value) ? words[k + 1] : null, to = placed(name, words, null);
      return [{ kind: 'far', at: one ? to ? within(to, one, true) : one : to || plainly('.'), web: true, deep: true }];
    }
    const got1 = fetched(name, words);
    if (got1) return got1;
    if (name === 'ftpget' && own.length > 1) return [{ kind: 'lose', at: own[1], web: true }];
    if (name === 'uniq' && own.length > 1) { const got = inputs(name, words); return got && got.files.length === 2 ? [{ kind: 'copy', from: got.files[0], to: got.files[1], by: through(name, got.args.map(value)) || (() => null) }] : []; }
    if (/^(?:cp|mv|install|rsync|scp|ln)$/.test(name)) {
      if (name === 'cp' && has('', /^--attributes-only$/) || name === 'rsync' && has('n', /^--dry-run$/) || name === 'install' && has('d', /^--directory$/)) return [];
      const at = words.findIndex((w) => /^(?:-[a-zA-Z]*t|--target-directory)$/.test(w.value));
      const into = /^(?:cp|mv|install|ln)$/.test(name) && at >= 0 ? words[at + 1] : null;
      const taken = name === 'install' ? words.filter((_, k) => k && /^-[mogS]$/.test(words[k - 1].value)) : name === 'rsync' ? words.filter((_, k) => k && /^(?:-[efTB]|--(?:exclude|include|rsh|filter))$/.test(words[k - 1].value)) : [];
      const list = own.filter((w) => w !== into && !taken.includes(w));
      const to = into || (list.length > 1 ? /** @type {any} */ (list.pop()) : name === 'ln' ? { value: '.', text: '.', dynamic: false, parts: [{ type: 'text', value: '.' }] } : null);
      if (!to || !list.length) return [];
      const far = (/** @type {any} */ w) => /^(?:rsync|scp)$/.test(name) && /^[^\/]*:/.test(w.value);
      if (far(to)) return [];
      const many = Boolean(into) || list.length > 1;
      const keep = /^(?:cp|mv)$/.test(name) && has('n', /^--(?:no-clobber|update=none)/) || name === 'rsync' && has('', /^--ignore-existing$/);
      const maybe = has(name === 'rsync' ? 'u' : 'iu', /^--(?:interactive|update$|update=older|existing)/);
      const deep = /^(?:mv|rsync)$/.test(name) || has('raR', /^--(?:recursive|archive)$/);
      return list.flatMap((from) => {
        // host:run.sh は、run.sh という名前になる
        const named = far(from) && !from.dynamic ? { ...from, value: from.value.replace(/^[^\/]*:/, '') } : from;
        const dest = within(to, named, many);
        // to がディレクトリなら、その中に入る
        const inner = within(to, named, true);
        const flat = name === 'ln' && has('nT', /^--no-(?:dereference|target-directory)$/) || /^(?:cp|mv|install)$/.test(name) && has('T', /^--no-target-directory$/);
        const into1 = (/** @type {any} */ x) => (!many && !flat && x === to && inner !== to ? { into: inner } : {});
        // src/ のように / で終わるときは、中身だけが入る
        if (far(from) && name === 'rsync' && /\/$/.test(from.value)) return /** @type {Act[]} */ ([{ kind: 'far', at: to, deep: true }]);
        if (far(from)) return /** @type {Act[]} */ ([{ kind: 'far', at: dest, to: dest, deep: deep || has('r', /^--recursive$/), ...into1(dest) }]);
        if (name === 'ln' || name === 'cp' && has('sl', /^--(?:symbolic-link|link)$/)) { const soft = has('s', /^--symbolic(?:-link)?$/); return /** @type {Act[]} */ ([{ kind: 'link', from, to: dest, hard: !soft, here: !soft || has('r', /^--relative$/), force: has('fi', /^--force$/), maybe, ...into1(dest) }]); }
        /** @type {Act[]} */
        const out = [{ kind: 'copy', from, to: dest, self: /^(?:mv|install|rsync)$/.test(name), maybe, keep, deep, ...into1(dest), ...(name === 'rsync' ? { more: true } : {}), ...(deep ? { top: to, inner: many ? 'in' : flat ? 'as' : '' } : {}) }];
        if (name === 'mv' || name === 'rsync' && flags.some((w) => w.value === '--remove-source-files')) out.push({ kind: 'drop', at: from, maybe: maybe || keep, deep });
        return out;
      });
    }
    if (name === 'dd') {
      const of = (/** @type {string} */ k) => { const w = words.find((x) => x.value.startsWith(`${k}=`) && x.value.length > k.length + 1); return w ? cut(w, k.length + 1) : null; };
      const from = of('if'), to = of('of');
      if (!to) return [];
      const plain = words.every((w) => /^(?:if|of|bs|status)=|^conv=f(?:data)?sync$/.test(w.value));
      return !plain ? touched([to]) : from ? [{ kind: 'copy', from, to }] : [{ kind: 'feed', to }];
    }
    if (name === 'truncate') {
      const all = words.map(value).join(' ');
      const files = own.filter((w) => !words.some((x, k) => /^(?:-[srco]*[sr]|--(?:size|reference))$/.test(x.value) && words[k + 1] === w));
      const size = /(?:^| )(?:-c?s ?|--size[= ])(-?)(\d+)(?: |$)/.exec(all);
      if (!size) return touched(files);
      const n = Number(size[2]);
      // 短くなる分は、分かる。長くするものは、読めない文字が足される
      const by = (/** @type {string} */ t) => (/[^\x00-\x7f]/.test(t) || !size[1] && n > t.length ? null : t.slice(0, size[1] ? Math.max(0, t.length - n) : n));
      return files.map((at) => (n || size[1] ? { kind: 'edit', at, by } : { kind: 'empty', at }));
    }
    if (name === 'sed' || name === 'perl') {
      const at = flags.find((w) => (name === 'sed' ? /^(?:-[nErsz]*i|--in-place)/ : /^-[pnlw]*i/).test(w.value));
      if (!at) return [];
      const got = inputs(name, words);
      if (!got) return touched(own);
      const make = (/** @type {string[]} */ list) => through(name, list.filter((t) => name === 'sed' || !/^-i/.test(t)).map((t) => (name === 'perl' ? t.replace(/^(-[pnlw]+)i.*$/, '$1') : t)));
      const live = got.args.some((w) => w.dynamic), by = live ? null : make(got.args.map(value));
      const end = name === 'sed' ? at.value.replace(/^(?:-[nErsz]*i|--in-place=?)/, '') : at.value.replace(/^-[pnlw]*i/, '');
      // macOS の sed -i '' は、値の空の言葉を後ろに書く
      const files = got.files.filter((w) => w.value);
      return files.flatMap((w) => /** @type {Act[]} */ ([...(end && !end.includes('*') ? [{ kind: 'copy', from: w, to: renamed(w, end) }] : []), live ? { kind: 'edit', at: w, args: got.args, make } : by ? { kind: 'edit', at: w, by } : { kind: 'touch', at: w }]));
    }
    if (name === 'sort') {
      const k = words.findIndex((w) => /^(?:-o|--output)$/.test(w.value));
      if (k < 0 || !words[k + 1]) return touched(words.flatMap((w) => (/^--output=./.test(w.value) ? [cut(w, 9)] : /^-o./.test(w.value) ? [cut(w, 2)] : [])));
      const got = inputs(name, words.filter((_, i) => i !== k && i !== k + 1)), by = got && got.files.length === 1 ? through(name, got.args.map(value)) : null;
      return got && by ? [{ kind: 'copy', from: got.files[0], to: words[k + 1], by }] : [{ kind: 'lose', at: words[k + 1], made: true }];
    }
    if (/^[gmn]?awk$/.test(name)) {
      const k = words.findIndex((w) => w.value === '-i' || w.value === '--include');
      if (k < 0 || (words[k + 1] || {}).value !== 'inplace') return [];
      const got = inputs(name, words.filter((_, i) => i !== k && i !== k + 1)), by = got && !got.args.some((w) => w.dynamic) ? through(name, got.args.map(value)) : null;
      return got ? got.files.map((at) => (by ? { kind: 'edit', at, by } : { kind: 'lose', at })) : [];
    }
    const pack = packing(name, words.map(value));
    // lz4 f g は、g に書く。-o g も同じ
    // zstd -dc -o f のように、-c と -o を両方書いたら、あとに書いた -o が使われる。lz4 と gzip に -o はない
    const to1 = pack && /^(?:zstd|brotli|lzop)$/.test(pack.kind) ? words.findIndex((w) => /^(?:-[a-zA-Z\d]*o|--output(?:=.*)?)$/.test(w.value)) : -1, late = to1 >= 0 && pack && pack.out && words.slice(to1).some((w) => /^(?:-[a-zA-Z\d]*c|--stdout)$/.test(w.value));
    const goal = !pack || late ? null : to1 >= 0 ? /=/.test(words[to1].value) ? cut(words[to1], 9) : words[to1 + 1] || null : !pack.out && pack.kind === 'lz4' && own.length === 2 ? own[1] : null;
    if (pack && goal) return own.filter((w) => w !== goal).slice(0, 1).map((from) => ({ kind: 'copy', from, to: goal, self: true, by: through(name, words.filter((x) => /^-/.test(x.value) && !/^(?:-o|--output(?:=.*)?)$/.test(x.value)).map((x) => value(x).replace(/^(-[a-zA-Z\d]+)o$/, '$1'))) }));
    if (pack) return pack.out ? [] : own.flatMap((w) => {
      if (pack.back && !w.value.endsWith(pack.end)) return [];
      const to = pack.back ? { ...w, value: w.value.slice(0, -pack.end.length), text: w.text.replace(new RegExp(`\\${pack.end}(["']?)$`), '$1'), parts: w.parts.map((/** @type {any} */ p, /** @type {number} */ k) => (k === w.parts.length - 1 && p.type === 'text' ? { ...p, value: p.value.slice(0, -pack.end.length) } : p)) } : renamed(w, pack.end);
      return /** @type {Act[]} */ ([{ kind: 'copy', from: w, to, self: true, by: through(name, words.filter((x) => /^-/.test(x.value)).map(value)) }, ...(pack.keep ? [] : [{ kind: 'drop', at: w }])]);
    });
    // aws s3 cp s3://b/f f のように、離れた所の名前と、入れる先を、続けて書くもの
    const goal1 = own[own.length - 1], from1 = own[own.length - 2];
    if (from1 && !/^(?:curl|wget|ssh|echo|printf)$/.test(name) && /^\w[\w+.-]*:\/\//.test(from1.value) && !REMOTE.test(goal1.value)) return [{ kind: 'far', at: within(goal1, from1), web: true, deep: true }];
    // -o f と書いたものは、f に書く
    const out = SAVE[name] ? valuesOf(name, SAVE[name], words) : words.flatMap((w, k) => (k && /^(?:-o|--output(?:-document|-file)?|--outfile)$/.test(words[k - 1].value) ? [w] : /^--(?:output(?:-document|-file)?|outfile)=./.test(w.value) ? [cut(w, w.value.indexOf('=') + 1)] : []));
    if (/^(?:curl|wget)$/.test(name)) {
      // 名前を書かなければ、URL の終わりの名前になる。? の後ろは、curl では付かず、wget では付く
      const links = own.filter((w) => !w.dynamic).map((w) => /^\w+:\/\/[^\s?#]+\/([^\s\/?#]+)(\?[^\s\/#]*)?(?:#\S*)?$/.exec(w.value)).filter(Boolean).map((m) => plainly(m[1] + (name === 'wget' && m[2] || '')));
      const plain = out.length || name === 'curl' && !has('O', /^--remote-name/) ? [] : links;
      const to = placed(name, words, null), named = [...out.filter((w) => w.value !== '-'), ...plain].map((w) => (to && !(name === 'wget' && out.length) ? within(to, w, true) : w));
      // 取ってくるものの名前が決まらない wget -i list や wget -r は、置く場所の中のどれか
      const host = own.map((w) => /^\w+:\/\/([^\/?#:]+)/.exec(w.value)).find(Boolean), many = name === 'wget' && !out.length && has('rmi', /^--(?:recursive|mirror|input-file)/) && (to || host && !has('i', /^--input-file/) && plainly(host[1]));
      return [...named.map((at) => ({ kind: /** @type {'lose'} */ ('lose'), at, web: true })), ...many ? [{ kind: /** @type {'far'} */ ('far'), at: many, web: true, deep: true }] : []];
    }
    if (/^(?:iconv|uconv)$/.test(name) && out.length === 1) {
      const got = inputs(name, words.filter((w, k) => w !== out[0] && words[k + 1] !== out[0] && !/^--output=/.test(w.value))), by = got && got.files.length === 1 ? through(name, got.args.map(value)) : null;
      if (got && by) return [{ kind: 'copy', from: got.files[0], to: out[0], by }];
    }
    if (DIR[name] && !out.length) return own.filter((w) => /^\w[\w+.-]*:\/\//.test(w.value)).map((from) => ({ kind: 'far', at: placed(name, words, from), from, web: true, deep: true }));
    if (out.length && !/^(?:sh|bash|zsh|dash|ksh|grep|ps|ls|ssh|set|sort|find|test|\[|echo|printf)$/.test(name)) return out.map((w) => placed(name, words, w) || w).map((at) => ({ kind: 'lose', at, web: own.some((w) => /^\w[\w+.-]*:\/\//.test(w.value)), made: !BUILDS.test(toolOf(name, words)) && !/^\$/.test(name) && !words.some((w) => w.value === 'zipapp') }));
    // ほかのものは、名前を渡したら、変えたかもしれない
    return CALM.test(name) ? [] : touched(own);
  }

  root.FileActs = { toolOf, acts, looks, BUILDS, SPOTS, FETCH, placed, lister, signed, same, packing, cut, through, inputs, prints, keepsEnd, boxOf, bundle, unbundle, PACK };
})(typeof window !== 'undefined' ? window : globalThis);
