/*
 * ファイルに書いたプログラムを、-c や -e で渡したときの書き方に直す。
 *   python3 f.py は python3 -c '…'、awk -f f は awk '…'、make は、動くレシピの行
 * 直したものは、入力に書いたコマンドと同じように調べる。ここにない言語のものは、中身を読まない
 */
(function (root) {
  'use strict';

  const quote = (/** @type {string} */ t) => `'${t.replace(/'/g, "'\\''")}'`;
  // 書いてあるとおりの言葉
  const wordOf = (/** @type {string} */ t) => ({ value: t, text: t, dynamic: false, glob: false, quoted: true, start: 0, end: 0, parts: [{ type: 'text', value: t, start: 0, end: 0 }] });
  const AWK = /^[gmn]?awk$/, SED = /^g?sed$/, MAKE = /^g?make$/;

  // そのコマンドが、プログラムとして読むファイル。make は、書かなければ Makefile など。なければ空
  /** @param {any} info @param {boolean} given -c などで、プログラムを引数に書いているか @returns {any[]} */
  function filesOf(info, given) {
    const name = info.name || '', opts = info.opts;
    const valuesOf = (/** @type {RegExp} */ re) => opts.filter((/** @type {any} */ o) => re.test(o.key) && o.valueWord).map(root.VarValues.optWord);
    if (AWK.test(name) || SED.test(name)) return valuesOf(/^(?:-f|--file)$/);
    if (MAKE.test(name)) {
      if (opts.some((/** @type {any} */ o) => /^(?:-[nqtvh]|--(?:dry-run|just-print|recon|question|touch|version|help))$/.test(o.key))) return [];
      const dir = valuesOf(/^(?:-C|--directory)$/).pop();
      const under = (/** @type {any} */ w) => (!dir || /^[\/~]/.test(w.value) ? w : dir.dynamic || w.dynamic ? null : wordOf(`${dir.value.replace(/(?<=.)\/+$/, '')}/${w.value}`));
      const own = valuesOf(/^(?:-f|--(?:make)?file)$/);
      return (own.length ? own : ['GNUmakefile', 'makefile', 'Makefile'].map(wordOf)).map(under).filter(Boolean);
    }
    const runs = RUNS.find((r) => r.name.test(name));
    if (given || checks(info) || !runs && !root.ShellScan.LANG.test(name)) return [];
    if (opts.some((/** @type {any} */ o) => o.key === '-m')) return [];
    const php = /^php/.test(name) ? valuesOf(/^(?:-f|--file)$/) : [];
    const list = info.operands.map((/** @type {any} */ o) => o.word);
    // go run f.go の run。辞書にないコマンドでは、引数に入っている
    if (runs && runs.sub) { if (info.sub ? !runs.sub.test(info.sub.name) : !list[0] || !runs.sub.test(list.shift().value)) return []; }
    if (runs && runs.file) return list.filter((w) => /** @type {RegExp} */ (runs.file).test(w.value)).slice(0, 1);
    // R CMD BATCH f.R
    if (name === 'R') return list[0] && list[0].value === 'CMD' ? (list[1] && list[1].value === 'BATCH' ? list.slice(2).filter((w) => !/^-/.test(w.value)).slice(0, 1) : []) : [...valuesOf(/^(?:-f|--file)$/), ...list].slice(0, 1);
    return php.length ? php : list.length ? [list[0]] : [];
  }

  // プログラムのファイルを、その場で動かすもの。sub は、動かすときのサブコマンド、file は、プログラムだと分かる名前
  /** @type {{ name: RegExp, sub?: RegExp, file?: RegExp }[]} */
  const RUNS = [
    { name: /^(?:bun|deno|Rscript|tsx|rust-script|runghc|runhaskell|escript|raku|perl6|kotlin|amm|bb|hy|janet|fennel|gforth|osh|ysh)$/ },
    { name: /^go$/, sub: /^run$/, file: /\.go$/ }, { name: /^(?:zig|crystal|v|vlang|gleam)$/, sub: /^run$/ }, { name: /^nim$/, sub: /^(?:r|e)$/ },
    { name: /^dart$/, file: /\.dart$/ }, { name: /^java$/, file: /\.java$/ }, { name: /^kotlinc$/, file: /\.kts$/ }, { name: /^dotnet$/, file: /\.(?:fsx|csx)$/ }, { name: /^stack$/, file: /\.hs$/ },
  ];

  // 書き方が合っているかを調べるだけで、動かさないもの。node --check f など
  const CHECKS = /** @type {Record<string, RegExp>} */ ({ node: /^(?:-c|--check)$/, perl: /^-[a-zA-Z]*c$/, ruby: /^-[a-zA-Z]*c$/, php: /^(?:-l|--syntax-check)$/ });
  const checks = (/** @type {any} */ info) => { const re = CHECKS[as(info.name || '')]; return Boolean(re) && info.items.some((/** @type {any} */ i) => re.test(i.key || i.name || '')); };
  // どの言語として読むか。bun や deno は、node と同じ
  const as = (/** @type {string} */ name) => (/^(?:bun|deno|ts-node|tsx|qjs)$/.test(name) ? 'node' : root.ShellScan.family(name));
  // 中身を読める言語か
  const reads = (/** @type {string} */ name) => AWK.test(name) || SED.test(name) || MAKE.test(name) || /^(?:python|perl|ruby|node|php|awk)$/.test(as(name)) || root.ShellParse.SHELL.test(as(name)) || root.ShellParse.LIKE.test(as(name));

  // プログラムを、引数で渡したときのコマンドに直す。読めない言語なら空
  /** @param {string} name @param {string} text @param {string[]} [goals] @returns {string[]} */
  function inline(name, text, goals = []) {
    const own = as(name);
    if (AWK.test(name)) return [`awk ${quote(text)}`];
    if (SED.test(name)) return [`sed -e ${quote(text)}`];
    if (MAKE.test(name)) return recipes(text, goals);
    if (own === 'python') return [`python3 -c ${quote(text)}`];
    if (own === 'php') return [`php -r ${quote(text.replace(/<\?(?:php\b|=)?|\?>/g, ' '))}`];
    return /^(?:perl|ruby|node)$/.test(own) ? [`${own} -e ${quote(text)}`] : [];
  }

  // #! の行に書いた、動かすもの。なければ空
  /** @param {string} text */
  function shebang(text) {
    const m = /^#![ \t]*(\S+)[ \t]*(.*)/.exec(text);
    if (!m) return '';
    const base = (/** @type {string} */ t) => t.replace(/^.*\//, '');
    return base(m[1]) === 'env' ? base(m[2].split(/\s+/).find((t) => t && !/^-|=/.test(t)) || '') : base(m[1]);
  }

  // make が動かすコマンド。goals は、作るもの。書かなければ、はじめのもの
  /** @param {string} text @param {string[]} goals @returns {string[]} */
  function recipes(text, goals) {
    /** @type {Map<string, string>} */
    const vars = new Map();
    /** @type {Map<string, { needs: string[], lines: string[] }>} */
    const rules = new Map();
    /** @type {string[]} */
    const out = [];
    let first = '';
    /** @type {{ needs: string[], lines: string[] }[]} */
    let now = [];
    const expand = (/** @type {string} */ t, /** @type {string} */ goal, /** @type {string[]} */ needs, depth = 0) => {
      /** @type {string} */
      let done = '';
      for (let k = 0; k < t.length; k++) {
        if (t[k] !== '$') { done += t[k]; continue; }
        const c = t[++k];
        if (c === '$') { done += '$'; continue; }
        let key = c || '';
        if (c === '(' || c === '{') {
          const from = k + 1, end = c === '(' ? ')' : '}';
          let open = 1;
          for (k = from; k < t.length; k++) if (t[k] === c) open++; else if (t[k] === end && !--open) break;
          key = t.slice(from, k);
        }
        const shell = /^shell\s+([\s\S]*)$/.exec(key);
        const has = vars.get(key);
        if (shell) done += `$(${depth < 5 ? expand(shell[1], goal, needs, depth + 1) : '$_v'})`;
        else if (key === '@') done += goal; else if (key === '<') done += needs[0] || ''; else if (/^[\^+?]$/.test(key)) done += needs.join(' ');
        else if (has !== undefined && depth < 5) done += expand(has, goal, needs, depth + 1);
        else done += /^[A-Za-z_]\w*$/.test(key) ? `\${${key}}` : '$_v';
      }
      return done;
    };
    for (const goal of goals) { const m = /^([\w.-]+)[:?+]?=([\s\S]*)$/.exec(goal); if (m) vars.set(m[1], m[2]); }
    const fixed = new Set(vars.keys());
    for (const line of text.replace(/\\\n[ \t]*/g, ' ').split('\n')) {
      if (/^\t/.test(line)) { for (const r of now) r.lines.push(line.slice(1)); continue; }
      const put = /^\s*(?:export\s+|override\s+)?([\w.-]+)\s*(:{0,3}|[?+!])=\s*(.*)$/.exec(line);
      if (put) { if (!fixed.has(put[1])) vars.set(put[1], put[2] === '+' && vars.has(put[1]) ? `${vars.get(put[1])} ${put[3]}` : put[3]); }
      if (put || /^\s*(?:#|$)/.test(line)) { if (put) for (const m of put[3].matchAll(/\$[({]shell\s/g)) out.push(expand(put[3].slice(m.index), '', []).replace(/^\$\(([\s\S]*)\)[\s\S]*$/, '$1')); continue; }
      const rule = /^([^\s:=#][^:=#]*?)\s*::?(?!=)\s*([^;#]*)(?:;(.*))?/.exec(line);
      if (!rule) continue;
      const needs = expand(rule[2], '', []).split(/[\s|]+/).filter(Boolean);
      now = expand(rule[1], '', []).split(/\s+/).map((name) => {
        const own = rules.get(name) || { needs: [], lines: [] };
        own.needs.push(...needs);
        if (rule[3]) own.lines.push(rule[3]);
        rules.set(name, own);
        if (!first && !/^\.|%/.test(name)) first = name;
        return own;
      });
    }
    const want = goals.filter((t) => !/=/.test(t));
    const all = want.some((t) => /[$`]/.test(t)) ? [...rules.keys()] : want.length ? want : [first];
    /** @type {Set<string>} */
    const seen = new Set();
    const visit = (/** @type {string} */ name) => {
      const own = rules.get(name);
      if (!own || seen.has(name)) return;
      seen.add(name);
      own.needs.forEach(visit);
      for (const l of own.lines) out.push(expand(l.replace(/^[\s@+-]+/, ''), name, own.needs));
    };
    all.forEach(visit);
    return out.filter((t) => t.trim());
  }

  root.ProgramFiles = { filesOf, inline, shebang, reads, checks };
})(typeof window !== 'undefined' ? window : globalThis);
