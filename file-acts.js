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
        if (s.change) { const got = s.change(now); now = got.text; if (got.hit && s.print) out.push(now); }
        else if (s.what === 'p') out.push(now); else if (s.what === 'i') out.push(s.text || ''); else if (s.what === 'a') after.push(s.text || '');
        else { if (s.what === 'c') out.push(s.text || ''); drop = s.what !== 'q'; stop = !drop; break; }
      }
      if (!drop && !quiet) out.push(now);
      out.push(...after);
      if (stop) break;
    }
    return out;
  };
  const LINES = (/** @type {(l: string[]) => string[]} */ f) => (/** @type {string} */ t) => (t.length > 10000 ? null : byLine(f, t));
  // 終わりの改行は、あれば、あるまま。空の文字は、空の行 1 つなのか、1 行もないのかが分からないので、どちらでも空のままのときだけ
  /** @param {(l: string[]) => string[]} f @param {string} t */
  function byLine(f, t) {
    const end = /\n$/.test(t), l = f((end ? t.slice(0, -1) : t).split('\n'));
    return !t && l.join('\n') ? null : l.length ? l.join('\n') + (end ? '\n' : '') : '';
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
  const PACKS = /** @type {Record<string, string[]>} */ ({ gzip: ['.gz', 'gunzip', 'zcat'], bzip2: ['.bz2', 'bunzip2', 'bzcat'], xz: ['.xz', 'unxz', 'xzcat'], zstd: ['.zst', 'unzstd', 'zstdcat'] });
  /** @param {string} name @param {string[]} args 縮めるものなら 'in'、戻すものなら 'out'。keep は、もとのファイルを残すもの、out は、標準出力に出すもの */
  function packing(name, args) {
    const kind = Object.keys(PACKS).find((k) => k === name || PACKS[k].includes(name));
    if (!kind) return null;
    const has = (/** @type {string} */ c, /** @type {RegExp} */ long) => args.some((t) => new RegExp(`^-[a-zA-Z\\d]*${c}`).test(t) || long.test(t));
    if (has('[tl]', /^--(?:test|list|help|version)$/)) return null;
    const back = name !== kind || has('d', /^--(?:decompress|uncompress)$/);
    return { kind, back, mark: `${PACK}${kind}\n`, end: PACKS[kind][0], out: name === PACKS[kind][2] || has('c', /^--(?:stdout|to-stdout)$/), keep: kind === 'zstd' || has('k', /^--keep$/) };
  }

  // head や tac のように、受け取った行を、選んだり、並べ替えたり、置き換えたりして出すもの。受け取った文字から、出す文字を作る関数を返す。ほかは null
  /** @param {string} name @param {string[]} args @returns {((t: string) => string | null) | null} */
  function through(name, args) {
    const plain = args.join(' ');
    const lines = LINES;
    if (name === 'cat' && args.every((t) => t === '-') || name === 'tee' && args.every((t) => t === '-a' || !/^-/.test(t))) return (t) => t;
    if (name === 'tac' && !plain) return lines((l) => l.reverse());
    if (name === 'uniq' && !plain) return lines((l) => l.filter((x, i) => !i || x !== l[i - 1]));
    if (name === 'sort' && /^(?:-[ur]+)?$/.test(plain)) return lines((l) => { const all = (/u/.test(plain) ? [...new Set(l)] : l).sort(); return /r/.test(plain) ? all.reverse() : all; });
    if (name === 'sponge' && !plain) return (t) => t;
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
    if (name === 'perl') { const p = perlOf(args); const steps = p && p.print && !p.rest.length ? stepsOf(p.code, true, true) : null; return steps && LINES(edited(steps, false)); }
    if (name === 'base64') return /^(?:-d|-D|--decode|-di|-d -i)$/.test(plain) ? decoded : null;
    if (name === 'dd') return args.every((t) => /^(?:bs|status)=/.test(t)) ? (t) => t : null;
    const pack = packing(name, args);
    if (pack) return (t) => (!pack.back ? pack.mark + t : t.startsWith(pack.mark) && !t.includes(PACK, 1) ? t.slice(pack.mark.length) : null);
    if (/^[gmn]?awk$/.test(name)) {
      const m = /^(?:-F ?([^\s\\|.*+?^$()[\]{}]) )?(?:(?:(END) ?|NR ?(==|!=|<=|>=|<|>) ?(\d+) ?)?\{ ?print(?: ?\$(\d+|NF))? ?;? ?\}|NR ?(==|!=|<=|>=|<|>) ?(\d+)|1)$/.exec(plain);
      const cells = (/** @type {string} */ x) => (m && m[1] ? x.split(m[1]) : x.split(/\s+/).filter(Boolean));
      if (!m) return null;
      const n = Number(m[4] || m[7]);
      const fits = (/** @type {number} */ k) => ({ '==': k === n, '!=': k !== n, '<=': k <= n, '>=': k >= n, '<': k < n, '>': k > n })[m[3] || m[6] || ''] !== false;
      // END のときの $0 は、最後の行のまま
      return lines((l) => (m[2] ? l.slice(-1) : l.filter((_, i) => fits(i + 1))).map((x) => (!m[5] || m[5] === '0' ? x : m[5] === 'NF' ? cells(x).pop() || '' : cells(x)[Number(m[5]) - 1] || '')));
    }
    const n = /^(?:(?:-n ?|--lines=|-)(\d+))?$/.exec(plain);
    if (n && name === 'head') return lines((l) => l.slice(0, Number(n[1] || 10)));
    if (n && name === 'tail') return lines((l) => l.slice(Math.max(0, l.length - Number(n[1] || 10))));
    return null;
  }

  // ---- 読むファイル ----

  // 後ろに値を取るオプション
  const TAKES = /** @type {Record<string, RegExp>} */ ({ head: /^-[nc]$/, tail: /^-[nc]$/, cut: /^-[dfcb]$/, sort: /^-[ktoST]$/, sed: /^-[nErsz]*[ef]$|^--(?:expression|file)$/, awk: /^-[Fvf]$/, base64: /^-w$/, perl: /^-[pnlw]*[eE]$/, uniq: /^-[fsw]$/, nl: /^-\w$/ });
  // ファイルの前に書く、編集の文などの数
  const FIRST = /** @type {Record<string, number>} */ ({ sed: 1, awk: 1, perl: 1, tr: 2, grep: 1 });
  const CODED = /^-(?:[a-zA-Z]*[ef]|-(?:expression|file)=?.*)/;
  // そのコマンドに渡した言葉を、読むファイルと、ほかのものに分ける。中身を順に出すだけのもののほかは、null
  /** @param {string} name @param {any[]} words @returns {{ files: any[], args: any[] } | null} */
  function inputs(name, words) {
    if (name === 'dd') { const from = words.find((w) => /^if=./.test(w.value)); return words.some((w) => /^of=/.test(w.value)) ? null : { files: from ? [cut(from, 3)] : [], args: words.filter((w) => w !== from) }; }
    if (!/^(?:cat|tac|head|tail|sort|uniq|rev|nl|cut|sed|perl|[gmn]?awk|base64|[gbx]?zcat|xzcat|zstdcat|gzip|gunzip|bzip2|bunzip2|xz|unxz|zstd|unzstd)$/.test(name)) return null;
    const id = /awk$/.test(name) ? 'awk' : name, takes = TAKES[id];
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
  const keepsEnd = (/** @type {string} */ name) => /^(?:perl|php|base64|dd|[gbx]?zcat|xzcat|zstdcat|gzip|gunzip|bzip2|bunzip2|xz|unxz|zstd|unzstd)$/.test(name);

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
   * @typedef {{ kind: 'copy' | 'feed' | 'edit' | 'empty' | 'drop' | 'link' | 'touch', at?: any, from?: any, to?: any, by?: ((t: string) => string | null) | null, args?: any[], make?: (list: string[]) => ((t: string) => string | null) | null, more?: boolean, self?: boolean, hard?: boolean, here?: boolean, force?: boolean, maybe?: boolean }} Act
   */

  // 中身を変えないと分かっているもの
  const CALM = /^(?:cat|tac|head|tail|less|more|grep|egrep|fgrep|zgrep|wc|diff|cmp|stat|file|ls|chmod|chown|chgrp|touch|echo|printf|print|test|\[|sha\d+sum|md5sum|cksum|sh|bash|zsh|dash|ksh|fish|csh|tcsh|source|\.|crontab|at|batch|ssh|xargs|find|export|local|declare|typeset|readonly|cd|pushd|popd|mkdir|rmdir|exec|eval|exit|return|read|mapfile|readarray|readlink|realpath|basename|dirname|du|df|cut|tr|uniq|rev|nl|awk|gawk|mawk|base64|jq|curl|wget|python[\d.]*|node|ruby|php|true|false|:|kill|sleep|which|type|command|alias|unalias|unset|shift|set|trap|wait)$/;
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

  // コマンドの名前と、渡した言葉から、ファイルの変え方を答える
  /** @param {string} name @param {any[]} words @returns {Act[]} */
  function acts(name, words) {
    const value = (/** @type {any} */ w) => w.value;
    const flags = words.filter((w) => /^-./.test(w.value)), own = words.filter((w) => !/^-./.test(w.value) && w.value !== '-');
    const has = (/** @type {string} */ c, /** @type {RegExp} */ long) => flags.some((w) => (/^--/.test(w.value) ? long.test(w.value) : new RegExp(`^-[a-zA-Z]*[${c}]`).test(w.value)));
    /** @returns {Act[]} */
    const touched = (/** @type {any[]} */ list) => list.map((at) => ({ kind: 'touch', at }));
    if (name === 'tee' || name === 'sponge') return own.map((to) => ({ kind: 'feed', to, more: has('a', /^--append$/) }));
    if (/^(?:rm|unlink|shred)$/.test(name)) return name === 'shred' && !has('u', /^--remove/) ? own.map((at) => ({ kind: 'edit', at, by: () => null })) : own.map((at) => ({ kind: 'drop', at, maybe: has('iI', /^--interactive/) }));
    if (/^(?:cp|mv|install|rsync|scp|ln)$/.test(name)) {
      if (name === 'rsync' && has('n', /^--dry-run$/) || name === 'install' && has('d', /^--directory$/)) return [];
      const at = words.findIndex((w) => /^(?:-[a-zA-Z]*t|--target-directory)$/.test(w.value));
      const into = /^(?:cp|mv|install|ln)$/.test(name) && at >= 0 ? words[at + 1] : null;
      const taken = name === 'install' ? words.filter((_, k) => k && /^-[mogS]$/.test(words[k - 1].value)) : name === 'rsync' ? words.filter((_, k) => k && /^(?:-[efTB]|--(?:exclude|include|rsh|filter))$/.test(words[k - 1].value)) : [];
      const list = own.filter((w) => w !== into && !taken.includes(w));
      const to = into || (list.length > 1 ? /** @type {any} */ (list.pop()) : name === 'ln' ? { value: '.', text: '.', dynamic: false, parts: [{ type: 'text', value: '.' }] } : null);
      if (!to || !list.length) return [];
      const far = (/** @type {any} */ w) => /^(?:rsync|scp)$/.test(name) && /^[^\/]*:/.test(w.value);
      if (far(to)) return [];
      const many = Boolean(into) || list.length > 1;
      const maybe = has(name === 'rsync' ? 'u' : 'niu', /^--(?:no-clobber|interactive|update|ignore-existing|existing)/);
      return list.flatMap((from) => {
        const dest = within(to, from, many);
        if (far(from)) return touched([dest]);
        if (name === 'ln' || name === 'cp' && has('sl', /^--(?:symbolic-link|link)$/)) { const soft = has('s', /^--symbolic(?:-link)?$/); return /** @type {Act[]} */ ([{ kind: 'link', from, to: dest, hard: !soft, here: !soft || has('r', /^--relative$/), force: has('fi', /^--force$/), maybe }]); }
        /** @type {Act[]} */
        const out = [{ kind: 'copy', from, to: dest, self: /^(?:mv|install|rsync)$/.test(name), maybe }];
        // to がディレクトリなら、その中に入る
        const inner = within(to, from, true);
        if (!many && dest === to && inner !== to) out.push({ kind: 'copy', from, to: inner, maybe: true });
        if (name === 'mv' || name === 'rsync' && flags.some((w) => w.value === '--remove-source-files')) out.push({ kind: 'drop', at: from, maybe });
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
      return /(?:^| )(?:-c?s ?|--size[= ])0(?: |$)/.test(all) ? files.map((at) => ({ kind: 'empty', at })) : touched(files);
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
      return got && by ? [{ kind: 'copy', from: got.files[0], to: words[k + 1], by }] : touched([words[k + 1]]);
    }
    const pack = packing(name, words.map(value));
    if (pack) return pack.out ? [] : own.flatMap((w) => {
      if (pack.back && !w.value.endsWith(pack.end)) return [];
      const to = pack.back ? { ...w, value: w.value.slice(0, -pack.end.length), text: w.text.replace(new RegExp(`\\${pack.end}(["']?)$`), '$1'), parts: w.parts.map((/** @type {any} */ p, /** @type {number} */ k) => (k === w.parts.length - 1 && p.type === 'text' ? { ...p, value: p.value.slice(0, -pack.end.length) } : p)) } : renamed(w, pack.end);
      return /** @type {Act[]} */ ([{ kind: 'copy', from: w, to, self: true, by: through(name, words.filter((x) => /^-/.test(x.value)).map(value)) }, ...(pack.keep ? [] : [{ kind: 'drop', at: w }])]);
    });
    if (/^(?:curl|wget)$/.test(name)) return touched(words.filter((_, k) => k && /^(?:-[a-zA-Z]*[oO]|--output|--output-document)$/.test(words[k - 1].value)));
    // ほかのものは、名前を渡したら、変えたかもしれない
    return CALM.test(name) ? [] : touched(own);
  }

  root.FileActs = { acts, through, inputs, prints, keepsEnd, PACK };
})(typeof window !== 'undefined' ? window : globalThis);
