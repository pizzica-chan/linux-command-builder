/*
 * 番号（標準入力の 0、標準出力の 1、exec 3< f の 3 など）が、どこにつながっているかを調べる。
 * 書いた順に動かしたときの、番号の表を 1 つだけ持ち、|、<、>、<&、>&、<( )、>( )、exec、coproc、関数の呼び出しを、すべてその表で扱う。
 * 「どこから受け取るか」は、ほかの所で決め直さずに、かならずここに聞く。
 */
(function (root) {
  'use strict';

  /** @typedef {{ id: number, writers: Set<any> }} Pipe 通り道。| と <( ) と >( ) と coproc。writers は、書き込むコマンド */
  /** つながる先。calm は、端末や /dev/null のように、書いてあるものを受け取らない所。lost は、分からない所。r は、つないだ < や <<<、at は、それを書いたコマンド。shut は、閉じた番号。typed は、端末。named は、/dev/tty と書いたもの
   * @typedef {{ id: number, kind: 'calm' | 'lost' | 'file' | 'text' | 'pipe', r?: any, pipe?: Pipe, shut?: boolean, typed?: boolean, named?: boolean, at?: any }} End */
  /** @typedef {{ fds: Map<string, End[]>, vars: Map<string, string[]> }} State vars は、番号の入った変数。{fd}< f で決まる番号は、書いた所ごとに別の名前にする */

  const SHELL = /^(?:sh|bash|zsh|dash|ksh)$/;
  // ほかのコマンドを、そのまま動かすだけのもの
  const WRAP = /^(?:sudo|doas|env|nice|ionice|time|timeout|nohup|stdbuf|command|builtin|exec|setsid)$/;
  // 何も出力しないもの
  const MUTE = /^(?:exec|true|false|:|cd|export|unset|shift|set|local|declare|typeset|readonly|return|exit|break|continue|sleep|wait|read|mapfile|readarray|umask|shopt|test|\[|let)$/;
  // エラーのほうに、何を出すか分からないもの。外からの返事や、別のファイルに書いた手順の出力が混ざる種類の道具と、ほかのものを動かすもの。
  // cat や grep のように、手元のファイルを扱うだけの道具は、決まった知らせの文しか出さない
  const LOUD = /^(?:dev|net|archive|package|db|service)$/;
  // curl と wget のエラーは、進み具合と知らせだけ。取ってきたものは出さない
  const CALM_NET = /^(?:curl|wget)$/;
  const RUNS = /^(?:source|\.|eval|expect|script|entr|pm2|virsh|ffmpeg|ffprobe|pandoc|convert|magick|identify|exiftool|mediainfo|sox|mkvmerge|latexmk|gs)$/;
  // エラーの出力の名前。awk の print > "/dev/stderr" や、dd of=/dev/stderr
  const ERR = /\/dev\/(?:stderr|fd\/2)\b|\/proc\/self\/fd\/2\b|>&2/;
  const DECLARE = /^(?:export|declare|typeset|local|readonly)$/;
  // 動かす数と、1 つの関数を、つながり方を変えて読む数の上限
  const STEPS = 100000;
  const WAYS = 24;

  // /dev/fd/3 などの名前が指す番号。ほかは null
  /** @param {string} t @returns {string | null} */
  function numberOf(t) {
    const m = /^(?:\/dev\/(?:(stdin|stdout|stderr)|fd\/(\d+))|\/proc\/self\/fd\/(\d+))$/.exec(t);
    return !m ? null : m[1] ? { stdin: '0', stdout: '1', stderr: '2' }[/** @type {'stdin'} */ (m[1])] : String(Number(m[2] || m[3]));
  }

  // /dev/fd/$fd や /proc/$$/fd/3 の、番号を書いた所。ほかは null
  /** @param {string} t @returns {string | null} */
  const doorIn = (t) => { const m = /^(?:\/dev|\/proc\/(?:self|\$\$|\$\{?BASHPID\}?))\/fd\/([^/]+)$/.exec(t); return m ? m[1] : null; };

  // { } が、中だけで閉じているか。${a}/${b} を、1 つの ${…} と読まないため
  /** @param {string} t */
  const closed = (t) => { let n = 0; for (const c of t) { if (c === '{') n++; else if (c === '}' && --n < 0) return false; } return !n; };

  /**
   * @param {any[]} asts @param {any[]} commands
   * @param {(text: any, node: any) => string[] | null} fill 文字か言葉の、変数を値に置き換えたもの。分からなければ null
   * @param {Map<any, string>} asks read -u 3 の 3 のように、標準入力のほかに読む番号
   * @param {Map<any, { ast: any, apart: boolean, lost: boolean }[]>} [inside] bash f や . f のように、書いたファイルなどの中身を動かすもの
   * @param {(node: any) => boolean} [single] zsh で、emulate sh や unsetopt multios をしたあとなら true
   */
  function of(asts, commands, fill, asks, single = () => false, inside = new Map()) {
    let ids = 0;
    let steps = 0;
    /** @returns {End} */
    const end = (/** @type {End['kind']} */ kind, /** @type {Partial<End>} */ more = {}) => ({ id: ++ids, kind, ...more });
    const TYPED = end('calm', { typed: true }); // 端末。人が打つもの
    const TTY = end('calm', { typed: true, named: true });
    const CALM = end('calm');
    const SHUT = end('calm', { shut: true });
    const LOST = end('lost');
    /** @type {Map<any, any>} 同じ所に書いたものは、何度通っても、同じものにする */
    const made = new Map();
    /** @template T @param {any} key @param {string} kind @param {() => T} make @returns {T} */
    const once = (key, kind, make) => {
      const all = made.get(key) || new Map();
      made.set(key, all);
      if (!all.has(kind)) all.set(kind, make());
      return all.get(kind);
    };
    /** @returns {Pipe} */
    const pipeAt = (/** @type {any} */ key, kind = 'pipe') => once(key, kind, () => ({ id: ++ids, writers: new Set() }));
    const pipeEnd = (/** @type {Pipe} */ pipe, /** @type {any} */ r = null) => once(r || pipe, `end${pipe.id}`, () => end('pipe', { pipe, r }));
    const join = (/** @type {End[]} */ a, /** @type {End[]} */ b) => (a === b ? a : [...new Set([...a, ...b])]);

    /** @type {Map<any, End[]>} そのコマンドの標準入力 */
    const given = new Map();
    /** @type {Map<any, End[]>} /dev/fd/3 や <( ) と書いた言葉、read -u 3 の読む先 */
    const opened = new Map();
    const note = (/** @type {Map<any, End[]>} */ map, /** @type {any} */ key, /** @type {End[]} */ ends) => map.set(key, map.has(key) ? join(/** @type {End[]} */ (map.get(key)), ends) : ends);
    /** @type {Map<any, any>} */
    const infos = new Map();
    for (const c of commands) if (!infos.has(c.node)) infos.set(c.node, c.info);

    /** @type {State} */
    let now = { fds: new Map([['0', [TYPED]], ['1', [TYPED]], ['2', [TYPED]]]), vars: new Map() };
    const copy = (/** @type {State} */ s) => ({ fds: new Map(s.fds), vars: new Map(s.vars) });
    // どちらかを通ったあと。片方でしか開いていない番号は、閉じていることもある
    const either = (/** @type {State} */ a, /** @type {State} */ b) => {
      const out = copy(a);
      for (const k of new Set([...a.fds.keys(), ...b.fds.keys()])) out.fds.set(k, join(a.fds.get(k) || [SHUT], b.fds.get(k) || [SHUT]));
      for (const k of new Set([...a.vars.keys(), ...b.vars.keys()])) { const x = a.vars.get(k), y = b.vars.get(k); if (x && y) out.vars.set(k, [...new Set([...x, ...y])]); else out.vars.delete(k); }
      return out;
    };
    const mark = () => [...now.fds].map(([k, v]) => `${k}:${v.map((e) => e.id).join(',')}`).join(' ') + [...now.vars].map(([k, v]) => `${k}=${v}`).join(' ');
    // 別のシェルで動くもの。中で変えたことは、外に残らない
    const apart = (/** @type {() => void} */ go) => { const kept = now; now = copy(kept); go(); now = kept; };

    // 変数を値に置き換えたもの。値の決まらない ${p:-/dev/stdin} は、代わりの値になることがある
    /** @param {any} w 言葉か、その文字 @param {any} node @returns {string[] | null} */
    const filled = (w, node) => {
      const text = typeof w === 'string' ? w : w.text;
      const m = /^"?\$\{\w+:?[-=+]([\s\S]*)\}"?$/.exec(text);
      // ${p:+…} の値が空なら、何も書いていないのと同じ
      const got = fill(w, node), list = got && got.some(Boolean) ? got.filter(Boolean) : got;
      if (list && list.length) return list;
      if (!m || !closed(m[1])) return list;
      const q = /^(["'])([\s\S]*)\1$/.exec(m[1]);
      const t = q ? q[2] : m[1];
      return t.includes('$') && !(q && q[1] === "'") ? filled(t, node) || [t] : [t];
    };
    // 3 や $fd、${COPROC[0]} が指す番号。分からなければ null
    /** @param {string} t @param {any} node @returns {string[] | null} */
    const doors = (t, node) => {
      if (/^\+?\d+$/.test(t)) return [String(Number(t))];
      const m = /^["']?\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)(?:\[(\d+)\])?\})["']?$/.exec(t);
      const own = m && now.vars.get(`${m[1] || m[2]}${Number(m[3] || 0) ? `[${m[3]}]` : ''}`);
      if (own) return own;
      const list = t.includes('$') ? filled(t, node) : null;
      return list && list.length && list.every((x) => /^\+?\d+$/.test(x)) ? list.map((x) => String(Number(x))) : null;
    };
    const at = (/** @type {string[] | null} */ list) => (list ? list.map((d) => now.fds.get(d) || [LOST]).reduce(join) : [LOST]);
    // その名前のファイルを開いたときに、つながる先。<、bash f、source f、tee f のどれも、ここを使う
    // script は、bash f の f のように、動かすファイルの名前のとき。$1 で渡された分からないファイルは、数えない
    /** @param {any} w @param {any} node @param {any} [r] @param {boolean} [script] @returns {End[]} */
    const open = (w, node, r, script) => {
      const part = w.parts && w.parts.length === 1 && w.parts[0].type === 'procsub' && w.parts[0].body ? w.parts[0] : null;
      if (part) return [pipeEnd(pipeAt(part.body), r)];
      const door = w.dynamic ? doorIn(w.value) : null;
      if (door) return at(doors(door, node));
      const names = w.dynamic ? filled(w, node) || [w.value] : [w.value];
      // ${1:-/dev/stdin} の $1 が、何かのファイルのこともある
      const known = w.dynamic && !script ? fill(w, node) : names;
      const other = known && known.length ? [] : [once(r || w, 'other', () => end('file', { r: r || null, at: node }))];
      return names.map((t) => {
        const inside = doorIn(t);
        if (inside && numberOf(t) === null) return at(doors(inside, node));
        const n = numberOf(t);
        // 開いていない番号は、中身の分からないファイルと同じ
        if (n !== null) return now.fds.get(n) || [LOST];
        return [root.ShellParse.isQuiet(t) ? t === '/dev/null' ? CALM : TTY : once(r || w, 'file', () => end('file', { r: r || null, at: node }))];
      }).reduce(join, /** @type {End[]} */ (other));
    };

    /** @type {Map<any, string[]>} パイプがつながっている番号 */
    const piped = new Map();
    // リダイレクトを左から順に効かせる。返すのは、変えた番号の、前のつながり
    /** @param {any} n @returns {Map<string, End[] | undefined>} */
    const connect = (n) => {
      const back = new Map();
      const mine = new Set(piped.get(n));
      const set = (/** @type {string} */ d, /** @type {End[]} */ ends) => { if (!back.has(d)) back.set(d, now.fds.get(d)); now.fds.set(d, ends); };
      for (const r of n.redirs || []) {
        if (!r.target && !r.body) continue;
        const text = r.target ? r.target.value : '';
        if (r.broken) { if (r.target) words([r.target], n); continue; } // エラーになって、つながらない
        const input = /^</.test(r.op);
        const link = /^[<>]&$/.test(r.op) && !root.ShellParse.toBoth(r);
        if (r.target) words([r.target], n);
        const own = r.fdVar && link && text === '-' ? now.vars.get(r.fdVar) || [] : null;
        // {fd}<&- は、その番号を閉じる
        if (own) { for (const d of own) now.fds.set(d, [SHUT]); continue; }
        const all = r.fdVar ? [once(r, 'number', () => `{${++ids}}`)] : /^&>/.test(r.op) || r.op === '>&' && !link ? [...new Set([String(r.fd === null ? 1 : r.fd), '2'])] : [String(r.fd === null ? input ? 0 : 1 : r.fd)];
        const from = link && text !== '-' ? doors(text.replace(/(.)-$/, '$1'), n) : null;
        const ends = link ? text === '-' ? [SHUT] : at(from) : /^<<-?$|^<<<$/.test(r.op) ? [once(r, 'text', () => end('text', { r, at: n }))] : open(r.target, n, r);
        // {fd}< f で開いた番号は、そのコマンドが終わっても残る
        // zsh では、同じ番号に何度もつなぐと、すべてにつながる。echo a > x | cat は、x にも cat にも渡し、echo a | cat < f は、a も f も読む。
        // 数えるのは、そのコマンドに直接書いたものと、そのコマンドのパイプだけ。{ cat < f; } の外から受け継いだものは、置き換わる（動かして確かめた）
        const both = (/** @type {string} */ d) => { const more = r.zsh && !single(n) && mine.has(d) && !(link && text === '-'); mine.add(d); return more ? join(ends, now.fds.get(d) || []) : ends; };
        for (const d of all) if (r.fdVar) now.fds.set(d, ends); else set(d, both(d));
        if (r.fdVar) now.vars.set(r.fdVar, all);
        // 3<&4- は、移したあとに 4 を閉じる
        if (link && /.-$/.test(text)) for (const d of from || []) if (!all.includes(d)) set(d, [SHUT]);
      }
      return back;
    };
    const undo = (/** @type {Map<string, End[] | undefined>} */ back) => { for (const [d, ends] of back) if (ends) now.fds.set(d, ends); else now.fds.delete(d); };

    // 言葉の中の $( )、<( )、>( ) を動かす。>( ) は、そのコマンドが書き込む先になる
    /** @param {any[]} list @param {any} n */
    const words = (list, n) => {
      const part = (/** @type {any} */ p) => {
        if (p.type === 'command' && p.body) { const pipe = pipeAt(p.body); apart(() => { now.fds.set('1', [pipeEnd(pipe)]); script(p.body); }); }
        else if (p.type === 'procsub' && p.body) { const pipe = pipeAt(p.body); apart(() => { now.fds.set(p.dir === '>' ? '0' : '1', [pipeEnd(pipe)]); script(p.body); }); }
        else if (p.type === 'double') p.parts.forEach(part);
        else if (p.type === 'param' || p.type === 'arith') (p.inner || []).forEach(part);
        else if (p.type === 'array') words(p.words, n);
      };
      for (const w of list) if (w && w.parts) w.parts.forEach(part);
    };

    /** @type {Map<string, any[]>} */
    const funcs = new Map();
    /** @type {Map<any, Map<string, State | null>>} */
    const walked = new Map();
    let unsure = 0; // if の中など、動かないこともある所の深さ
    const call = (/** @type {any} */ f) => {
      const ways = walked.get(f) || new Map();
      walked.set(f, ways);
      const key = mark();
      if (ways.has(key)) { const after = ways.get(key); if (after) now = copy(after); return; }
      if (ways.size >= WAYS || steps > STEPS) return;
      ways.set(key, null);
      const kept = unsure;
      unsure = 0;
      command(f.body);
      unsure = kept;
      ways.set(key, copy(now));
    };

    // 書き込むもの。echo が、通り道につながっていれば、その通り道に覚えさせる
    /** @type {Map<any, End[]>} ファイルに書き込むコマンドと、その先 */
    const spilled = new Map();
    const writes = (/** @type {any} */ n, /** @type {End[]} */ ends) => { for (const e of ends) if (e.pipe) e.pipe.writers.add(n); if (ends.some((e) => e.kind === 'file' && e.r)) note(spilled, n, ends); };

    const simple = (/** @type {any} */ n) => {
      if (++steps > STEPS * 4) return;
      const info = infos.get(n);
      words(n.assigns, n);
      words(n.words, n);
      let skip = 0;
      while (skip < n.words.length - 1 && /^(?:builtin|command)$/.test(n.words[skip].value)) skip++;
      const name = n.words.length > skip ? n.words[skip].value : '';
      const args = n.words.slice(skip + 1);
      const back = connect(n);
      if (name === 'exec' && !args.length) return;
      const input = now.fds.get('0') || [LOST];
      // sudo bash や xargs bash の bash は、外側のコマンドと同じものを受け取る
      /** @type {{ x: any, i: any }[]} */
      const scripts = [];
      let inner = n;
      /** @type {any[]} */
      const chain = [];
      /** @type {any[]} */
      const reached = [];
      const nest = (/** @type {any} */ i, /** @type {any} */ node, /** @type {boolean} */ plain) => {
        note(given, node, input);
        reached.push(node);
        chain.push(i);
        if (plain) inner = node;
        for (const x of (i && i.nested) || []) if (x.type === 'command') nest(x.info, x.node, plain && WRAP.test(i.name || '')); else if (x.type === 'script' && x.ast) scripts.push({ x, i });
      };
      const brought = [];
      nest(info, n, true);
      for (const x of reached) brought.push(...inside.get(x) || []);
      if (asks.has(n)) note(opened, n, at(doors(/** @type {string} */ (asks.get(n)), n)));
      const own = infos.get(inner) || info;
      const main = inner === n ? name : (own && own.name) || '';
      const list = funcs.get(name) || [];
      // 中に書いたものが、代わりに書き込む
      const passes = list.length || brought.length > 0 && brought.every((x) => !x.lost) || scripts.length && (SHELL.test(main) || main === 'eval');
      // bash /dev/fd/$fd と、p=/dev/fd/3 のあとの bash $p も、番号の先から読む
      const script1 = SHELL.test(main) || /^(?:source|\.)$/.test(main) ? inner.words.slice(1).find((/** @type {any} */ w) => !/^[-+]/.test(w.value)) : null;
      const named = (/** @type {any} */ w) => { const list = (w === script1 || /^"?\$\{\w+:?[-=+][^\s]*\/(?:dev|proc)\//.test(w.text)) && /^"?\$/.test(w.text) && !/[`(]/.test(w.text) ? filled(w, n) : null; return Boolean(list && list.length) && /** @type {string[]} */ (list).every((t) => numberOf(t) !== null || doorIn(t) !== null); };
      for (const w of args) if (numberOf(w.value) !== null || w.parts.length === 1 && w.parts[0].type === 'procsub' || w.dynamic && (doorIn(w.value) !== null || named(w))) note(opened, w, open(w, n, null, w === script1));
      const out = now.fds.get('1') || [LOST];
      if (!passes && n.words.length && !MUTE.test(main)) writes(inner, out);
      const QUIET = root.CommandDict.QUIET;
      // 知らせの文しか出さないと分かっているもののほかは、エラーのほうにも、何を出すか分からない
      const loud = (/** @type {any} */ i) => Boolean(i && i.name) && !i.func && (i.spec ? LOUD.test(i.spec.cat || '') && !CALM_NET.test(i.name) : !QUIET.has(i.name)) || RUNS.test((i && i.name) || '');
      if (!list.length && (name.includes('/') || SHELL.test(main) && script1 || !scripts.length && (chain.some(loud) || inner.words.some((/** @type {any} */ w) => ERR.test(w.value))))) writes(inner, now.fds.get('2') || [LOST]);
      if (!n.words.length && n.redirs.some((/** @type {any} */ r) => /^</.test(r.op))) writes(n, out); // $(< f)
      for (const w of args) {
        for (const p of w.parts) if (p.type === 'procsub' && p.body && p.dir === '>') writes(inner, [pipeEnd(pipeAt(p.body))]);
        if (main === 'tee' && opened.has(w)) writes(inner, open(w, n));
      }
      for (const { x, i } of scripts) if (/^(?:eval|source|\.)$/.test(i.name || '') || i.alias) script(x.ast); else apart(() => script(x.ast));
      // どれか 1 つの中身になるものは、どれを通ったあとにもなる
      if (brought.length) {
        const before = now;
        /** @type {State | null} */
        let after = brought.some((x) => x.lost) ? before : null;
        for (const x of brought) { now = copy(before); if (x.apart) apart(() => script(x.ast)); else script(x.ast); after = after ? either(after, now) : now; }
        now = /** @type {State} */ (after);
      }
      if (list.length) {
        const before = now;
        const held = new Map(now.vars);
        /** @type {State | null} */
        let after = list.length > 1 || unsure ? before : null;
        for (const f of list) { now = copy(before); call(f); after = after ? either(after, now) : now; }
        now = /** @type {State} */ (after);
        for (const v of list.flatMap((f) => localsOf(f))) if (held.has(v)) now.vars.set(v, /** @type {string[]} */ (held.get(v))); else now.vars.delete(v);
      }
      undo(back);
      // 番号を写した変数
      if (DECLARE.test(name) || !name) for (const a of name ? args : n.assigns) { const m = /^([A-Za-z_]\w*)(?:\[\d+\])?=([\s\S]*)$/.exec(a.value); if (m) put(m[1], m[2]); }
      if (name === 'let') for (const a of args) sums(a.value);
      if (/^(?:read|mapfile|readarray|unset|printf|getopts)$/.test(name)) for (const a of args) now.vars.delete(a.value);
    };
    // 値が、{fd}< f や coproc で決まった番号なら、覚えておく。3 のような数は、fill で分かる
    const put = (/** @type {string} */ name, /** @type {string} */ value) => {
      const m = /^\s*["']?\$?(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)(?:\[(\d+)\])?\})["']?\s*$/.exec(value);
      const from = m && /[$]/.test(value) ? now.vars.get(`${m[1] || m[2]}${Number(m[3] || 0) ? `[${m[3]}]` : ''}`) : null;
      if (from) now.vars.set(name, from); else now.vars.delete(name);
    };
    const sums = (/** @type {string} */ text) => { for (const m of text.matchAll(/(?<![\w$])([A-Za-z_]\w*)\s*(?:[-+*\/%&|^]|<<|>>)?=(?!=)\s*([^,;)]*)/g)) put(m[1], /^\s*[A-Za-z_]\w*\s*$/.test(m[2]) ? `$${m[2].trim()}` : m[2]); };
    /** @param {any} f @returns {string[]} */
    const localsOf = (f) => once(f, 'locals', () => {
      /** @type {string[]} */
      const out = [];
      root.ShellParse.eachSimple(f.body, (/** @type {any} */ s) => { if (s.words.length && /^(?:local|declare|typeset)$/.test(s.words[0].value)) for (const w of s.words.slice(1)) { const m = /^([A-Za-z_]\w*)/.exec(w.value); if (m) out.push(m[1]); } });
      return out;
    });

    const maybe = (/** @type {() => void} */ go) => { unsure++; go(); unsure--; };
    // surely は、1 周目が必ず動くとき
    const loop = (/** @type {() => void} */ go, surely = false) => maybe(() => {
      // 2 周目は、1 周目で変えたつながりのまま動く
      for (let k = 0; k < 2; k++) {
        const kept = now;
        const key = mark();
        now = copy(kept);
        go();
        const same = mark() === key;
        now = same ? kept : surely && !k ? now : either(kept, now);
        if (same) return;
      }
    });
    // for d in 3 のように、書いてある値が 1 つでもあれば、必ず 1 回は動く。途中で抜けるものは、どこまで動くか分からない
    const sureOf = (/** @type {any} */ n) => once(n, 'sure', () => {
      return !root.Jumps.any(root.Jumps.out(n.body)) && !n.select && (n.words || []).some((/** @type {any} */ w) => !w.dynamic && !w.glob);
    });
    const command = (/** @type {any} */ n) => {
      if (!n) return;
      if (n.type === 'simple') { simple(n); return; }
      if (n.type === 'func') {
        for (const w of n.names || (n.name ? [n.name] : [])) funcs.set(w.value, unsure ? [...(funcs.get(w.value) || []).filter((f) => f !== n), n] : [n]);
        all.push(n);
        return;
      }
      const back = connect(n);
      note(given, n, now.fds.get('0') || [LOST]);
      switch (n.type) {
        case 'script': script(n); break;
        case 'pipeline': pipeline(n, false); break;
        case 'subshell': apart(() => script(n.body)); break;
        case 'group': words(n.args || [], n); script(n.body); if (n.always) script(n.always); break;
        case 'if': {
          /** @type {State | null} */
          let out = null;
          for (const c of n.clauses) {
            script(c.cond);
            const kept = now;
            now = copy(kept);
            maybe(() => script(c.body));
            out = out ? either(out, now) : now;
            now = kept;
          }
          if (n.otherwise) { now = copy(now); maybe(() => script(n.otherwise)); }
          if (out) now = either(out, now);
          break;
        }
        case 'loop': loop(() => { script(n.cond); script(n.body); }); break;
        case 'for': words(n.words || [], n); if (n.name) now.vars.delete(n.name.value); loop(() => script(n.body), sureOf(n)); break;
        case 'cfor': loop(() => script(n.body)); break;
        case 'case': {
          words([n.word], n);
          const kept = now;
          let out = kept;
          for (const x of n.items) { now = copy(kept); maybe(() => script(x.body)); out = either(out, now); }
          now = out;
          break;
        }
        case 'cond': words(n.words, n); break;
        case 'arithcmd': sums(n.text); words([{ parts: n.inner || [] }], n); break;
        default:
      }
      undo(back);
    };
    const pipeline = (/** @type {any} */ p, /** @type {boolean} */ behind) => {
      const cmds = p.cmds || [];
      if (p.coproc && cmds.length) {
        const into = pipeAt(p, 'in');
        const out = pipeAt(p, 'out');
        apart(() => { now.fds.set('0', [pipeEnd(into)]); now.fds.set('1', [pipeEnd(out)]); command(cmds[0]); });
        for (const [k, pipe] of [out, into].entries()) {
          const d = once(p, `number${k}`, () => `{${++ids}}`);
          now.fds.set(d, [pipeEnd(pipe)]);
          now.vars.set(k ? `${p.coproc}[1]` : p.coproc, [d]);
        }
        return;
      }
      if (cmds.length === 1) { if (behind) apart(() => command(cmds[0])); else command(cmds[0]); return; }
      cmds.forEach((/** @type {any} */ c, /** @type {number} */ k) => apart(() => {
        if (k) now.fds.set('0', [pipeEnd(pipeAt(c))]);
        if (k < cmds.length - 1) now.fds.set('1', [pipeEnd(pipeAt(cmds[k + 1]))]);
        piped.set(c, [...(k ? ['0'] : []), ...(k < cmds.length - 1 ? ['1'] : [])]);
        command(c);
      }));
    };
    const script = (/** @type {any} */ s) => {
      if (!s || !s.items) return;
      s.items.forEach((/** @type {any} */ item, /** @type {number} */ k) => {
        const behind = Boolean(item.op && /^&/.test(item.op.text) && item.op.text !== '&&');
        if (!k || !s.items[k - 1].op || !/^(?:&&|\|\|)$/.test(s.items[k - 1].op.text)) { pipeline(item.node, behind); return; }
        const kept = now;
        now = copy(kept);
        maybe(() => pipeline(item.node, behind));
        now = either(kept, now);
      });
    };

    /** @type {any[]} */
    const all = [];
    for (const a of asts) script(a);
    // ここでは呼んでいない関数。どこで何につないで呼ぶかは分からない
    for (const [k, v] of now.fds) if (v.some((e) => e.shut)) now.fds.delete(k);
    now.fds.set('0', [TYPED]);
    now.fds.set('1', [TYPED]);
    for (const f of all) if (!walked.has(f)) apart(() => call(f));

    return {
      // 標準入力で受け取るもの
      given: (/** @type {any} */ node) => given.get(node) || [TYPED],
      // /dev/fd/3 や <( ) と書いた言葉か、read -u 3 が読むもの。ただのファイルの名前なら null
      opened: (/** @type {any} */ key) => opened.get(key) || null,
      // パイプでつないだ前のコマンドが、本当に何かを渡すか。cat f >&2 | bash は、何も渡さない
      fed: (/** @type {any} */ node) => (given.get(node) || [LOST]).some((/** @type {End} */ e) => e.kind !== 'pipe' || /** @type {Pipe} */ (e.pipe).writers.size > 0),
      // exec > f や 3> f で開いたファイルなどに、書き込むコマンドと、その先
      spilled: () => [...spilled].map(([node, ends]) => ({ node, ends })),
      // $( ) の中が出力するものの通り道。変数の値を読み直した所のように、ここで動かしていないものは、分からない
      /** @returns {End[]} */
      caught: (/** @type {any} */ body) => (made.has(body) ? [pipeEnd(pipeAt(body))] : [LOST]),
    };
  }

  root.FdFlow = { of };
})(typeof window !== 'undefined' ? window : globalThis);
