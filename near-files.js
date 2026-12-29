/*
 * 言葉が表すことのあるファイルのうち、大事なものを答える。
 * * に合うもの、find が見つけるもの、xargs が受け取るもの、ln で作った名前の指す先を、ここでまとめて扱う。
 * どの場所が大事かの判断は、聞いたほう（inner-run.js と risk.js）がする。
 */
(function (root) {
  'use strict';

  // どのマシンにもあって、間違えると困るファイル。あるかどうかを確かめられないので、ここにあるものだけを答える
  const FILES = ['/etc/passwd', '/etc/shadow', '/etc/group', '/etc/gshadow', '/etc/sudoers', '/etc/fstab', '/etc/crypttab', '/etc/hosts', '/etc/crontab', '/etc/nsswitch.conf', '/etc/ld.so.conf', '/etc/ssh/sshd_config', '/etc/default/grub', '/etc/pam.d/sudo', '/etc/sudoers.d/x', '/boot/vmlinuz', '/bin/bash', '/bin/sh', '/usr/bin/bash', '/usr/bin/sudo', '/usr/sbin/init', '/lib/libc.so.6', '/usr/lib/libc.so.6', '~/.ssh/authorized_keys'];
  const DIRS = ['/etc', '/boot', '/usr', '/var', '/bin', '/sbin', '/lib', '/usr/bin', '/usr/sbin', '/usr/lib', '/etc/ssh', '/etc/pam.d', '/etc/sudoers.d', '/root', '/home'];
  // 受け取った行を、変えずに出すもの
  const SAME = /^(?:sort|uniq|tee|cat|tac|head|tail|shuf|sponge)$/;
  const WHERE = /^(?:readlink|realpath)$/; // 渡した名前の、本当の場所を出すもの

  // * や ? や [a-z] を書いた名前に合うか。path なら、* は / にも合う
  /** @param {string} glob @returns {RegExp | null} */
  const matcher = (glob, path = false, flags = '') => {
    const any = path ? '[\\s\\S]' : '[^/]';
    try {
      return new RegExp(`^${glob.replace(/[.+^$()|\\]/g, '\\$&').replace(/\{([^{}]*,[^{}]*)\}/g, (_, t) => `(?:${t.replace(/,/g, '|')})`).replace(/[{}]/g, '\\$&').replace(/\*+/g, `${any}*`).replace(/\?/g, any).replace(/\[!/g, '[^')}$`, flags);
    } catch (_) { return null; }
  };
  /** @param {string} glob @returns {string[]} */
  const filesOf = (glob) => { const re = matcher(glob); return re ? FILES.filter((f) => re.test(f)) : []; };

  /**
   * @param {any} deps commands は CommandList.read の結果。places は、書いた言葉が表す場所。ほかは var-values.js の道具
   */
  function of({ commands, spot, lookAt, places, heard, foundAt, fileAt, given, opened, caught, onlyCommand, optWord, callsOf, unitOf, after }) {
    const { level } = root.ShellText;
    const infoOf = (/** @type {any} */ node) => foundAt(node);

    // find が見つけるもの。名前と種類と深さだけで選んでいるときに、必ず見つかるものを答える
    /** @param {any} c @returns {string[]} */
    const found = (c) => {
      const tests = c.info.opts.filter((/** @type {any} */ o) => !/^-(?:H|L|P|exec|execdir|ok|okdir|print0?|printf|ls|delete|quit|xdev|mount|depth|follow|noleaf|fprint0?|fprintf|warn|nowarn|daystart|ignore_readdir_race)$/.test(o.key));
      if (c.info.items.some((/** @type {any} */ i) => i.type === 'findsym' || i.type === 'unknown') || tests.some((/** @type {any} */ o) => !/^-(?:i?name|i?path|i?wholename|type|maxdepth|mindepth)$/.test(o.key) || typeof o.value !== 'string' || o.valueWord && o.valueWord.dynamic)) return [];
      const starts = c.info.operands.length ? c.info.operands.flatMap((/** @type {any} */ o) => places(o.word, c)) : places({ value: '.', dynamic: false }, c);
      return [...new Set(/** @type {string[]} */ (starts.flatMap((/** @type {string} */ from) => {
        const top = from.replace(/(?<=.)\/+$/, '').replace(/\/\.$/, '') || '/';
        const under = top === '/' ? '/' : `${top}/`;
        const all = [...new Set([top, ...FILES, ...DIRS])].filter((p) => p === top || p.startsWith(under));
        return all.filter((p) => tests.every((/** @type {any} */ o) => {
          const dir = !FILES.includes(p);
          const deep = p === top ? 0 : p.slice(under.length).split('/').length;
          if (o.key === '-type') return o.value.split(',').includes(dir ? 'd' : 'f');
          if (o.key === '-maxdepth') return deep <= Number(o.value);
          if (o.key === '-mindepth') return deep >= Number(o.value);
          const re = matcher(o.value, true, /^-i/.test(o.key) ? 'i' : '');
          return Boolean(re) && /** @type {RegExp} */ (re).test(/name$/.test(o.key) && !/whole/.test(o.key) ? p.replace(/^.*\/(?=.)/, '') : p);
        }));
      })))];
    };

    // そのコマンドが出力する、ファイルの名前
    /** @param {any} node @param {number} depth @returns {string[]} */
    const listed = (node, depth) => {
      const c = infoOf(node);
      if (!c || depth > 5) return [];
      const name = c.info.name || '';
      if (/^(?:find)$/.test(name)) return c.info.opts.some((/** @type {any} */ o) => /^-(?:exec|execdir|ok|okdir|printf|delete|ls|fprint0?|fprintf)$/.test(o.key)) ? [] : found(c);
      if (/^(?:echo|printf|ls|print)$/.test(name)) return c.info.operands.flatMap((/** @type {any} */ o) => (o.word.glob || o.word.dynamic ? near(o.word, c, depth + 1) : name === 'ls' ? places(o.word, c).filter((p) => FILES.includes(p) || c.info.opts.some((/** @type {any} */ x) => x.key === '-d')) : []));
      return SAME.test(name) && (name === 'tee' || !c.info.operands.length) ? from(given(node), depth + 1) : [];
    };
    /** @param {any[]} ends @param {number} depth @returns {string[]} */
    const from = (ends, depth) => ends.flatMap((e) => (e.kind === 'pipe' ? [...e.pipe.writers].flatMap((w) => listed(w, depth)) : e.kind === 'text' && e.r.op === '<<<' && e.r.target ? near(e.r.target, infoOf(e.at), depth) : []));

    // find -exec と xargs の {} に入るもの。all は、値がすべて分かっているか
    /** @param {any} c @returns {{ mark: string, list: string[] } | null} */
    const hole = (c) => {
      for (let p = c.parent; p; p = p.parent) {
        if (p.info.nested.every((/** @type {any} */ n) => n.type === 'script')) return null;
        if (p.info.name === 'find') return { mark: '{}', list: found(p) };
        if (p.info.name !== 'xargs') continue;
        const mark = p.info.opts.find((/** @type {any} */ o) => /^-[Ii]$|^--replace$/.test(o.key));
        const cut = p.info.opts.find((/** @type {any} */ o) => /^-[d0a]$/.test(o.key));
        const ends = given(p.node);
        const said = cut ? null : heard(ends, spot(p), 0);
        const texts = (said || []).slice(0, 8).flatMap((/** @type {string} */ t) => (mark ? t.split('\n').map((x) => x.trim()) : t.split(/\s+/)).map((x) => x.replace(/["']/g, '')).filter((x) => x && !/[$`\u0005]/.test(x))).slice(0, 20);
        return { mark: mark ? mark.value || '{}' : '', list: [...new Set([...texts, ...from(ends, 0)])] };
      }
      return null;
    };

    // $f や $1 に入ることのあるもの
    /** @param {string} name @param {any} c @param {number} depth @returns {string[]} */
    const held = (name, c, depth) => {
      const u = spot(c);
      const all = /^[@*]$/.test(name);
      if (!all && !/^[1-9]$/.test(name)) return lookAt(`near:${name}`, u, 0).list.map(String);
      const pick = (/** @type {any[]} */ words, /** @type {any} */ at) => (all ? words : words.slice(Number(name) - 1, Number(name))).flatMap((w) => near(w, at, depth + 1));
      const unit = unitOf(u.path);
      if (!unit) return [];
      if (unit.kind === 'func') return (callsOf(unit.node) || []).slice(0, 8).flatMap((/** @type {any} */ s) => { const at = infoOf(s.node); return at ? pick(s.words.slice(1), at) : []; });
      const at = commands.find((/** @type {any} */ x) => x.info.nested.includes(unit.node));
      return at ? pick(argsOf(at), at) : [];
    };
    // sh -c '…' _ a b の a と b
    /** @param {any} c @param {number} [from] $0 に入る言葉から数えるなら 0 @returns {any[]} */
    const argsOf = (c, from = 1) => {
      const words = c.info.operands.slice(from).map((/** @type {any} */ o) => o.word);
      const h = c.parent && hole(c);
      // xargs は、書いた引数の後ろに足す
      return h && !h.mark ? [...words, { hole: true, value: '{}', dynamic: false }] : words;
    };

    /** @param {any} w @param {any} c @param {number} [depth] @returns {string[]} */
    const near = (w, c, depth = 0) => {
      if (!w || !c || depth > 5) return [];
      if (w.hole || !w.dynamic && w.value.includes('{}') || !w.dynamic && c.parent) {
        const h = hole(c);
        if (h && (w.hole ? !h.mark : h.mark && w.value.includes(h.mark))) return h.list.flatMap((t) => { const v = w.hole ? t : w.value.split(h.mark).join(t); return /[*?[]/.test(v) ? filesOf(v) : places({ value: v, dynamic: false }, c); });
      }
      if (!w.dynamic) return w.glob && !w.quoted ? places(w, c).flatMap(filesOf) : [];
      const body = w.parts && onlyCommand(w.parts);
      if (body) return from(caught(body), depth + 1);
      const m = /\$(?:([\w@*])(?!\w)|(\w+)|\{([\w@*]+)(?:\[[@*]\])?\})/.exec(w.value);
      const name = m && (m[1] || m[2] || m[3]);
      if (!m || !name || /[$`]/.test(w.value.replace(m[0], ''))) return [];
      if (!/^[\d@*]$/.test(name)) { const v = lookAt(name, spot(c), 0); if (!v.lost && v.list.every((/** @type {any} */ x) => typeof x === 'string' && !x.includes('\u0005'))) return []; }
      return held(name, c, depth).flatMap((t) => { const v = w.value.replace(m[0], () => t); return w.glob && !w.quoted || /[*?[]/.test(v) ? filesOf(v) : [v]; });
    };

    // はじめにいた場所から見た名前と、/ から見た名前。ln -s /etc x; cd x; のあとの passwd は、x/passwd
    /** @param {string} p @param {any} c @returns {string[]} */
    const fromStart = (p, c) => {
      if (!p || /^[\/~$]/.test(p)) return [p];
      const at = lookAt('rel:', spot(c), 0), top = lookAt('dir:', spot(c), 0);
      const all = [...at.lost ? [] : at.list, ...top.lost ? [] : top.list.filter((/** @type {any} */ d) => /^\//.test(String(d)))].map((/** @type {any} */ d) => (d === '.' ? p : `${d}/${p}`));
      return all.length ? all : [p];
    };
    // ln で作った名前と、その指す先
    /** @type {{ at: any, name: string, to: string }[] | null} */
    let made = null;
    const links = () => {
      if (made) return made;
      made = [];
      for (const c of commands) if (c.info.name === 'ln') {
        const into = c.info.opts.find((/** @type {any} */ o) => o.key === '-t' && o.valueWord);
        const args = c.info.operands.map((/** @type {any} */ o) => o.word);
        const list = into || args.length < 2 ? args : args.slice(0, -1);
        const to = into ? optWord(into) : args.length > 1 ? args[args.length - 1] : null;
        for (const w of list) for (const p of places(w, c)) {
          const last = p.replace(/\/+$/, '').replace(/^.*\//, '');
          for (const t of to ? places(to, c) : [last]) for (const name of [...to && !into && !/\/$/.test(t) ? [t] : [], ...to ? [`${t.replace(/\/+$/, '')}/${last}`] : [t]]) {
            // 相対の場所は、リンクのあるディレクトリから見たもの
            if (name !== p) for (const n of fromStart(name, c)) made.push({ at: spot(c), name: level(n), to: /^[\/~$]/.test(p) ? p : level(n.replace(/[^\/]*$/, '') + p) });
          }
        }
      }
      return made;
    };
    // リンクをたどった先。rm x や mv x y のように、リンクそのものを消したり移したりするものは、たどらない
    /** @param {string[]} list @param {any} c @returns {string[]} */
    const follow = (list, c) => {
      if (!links().length) return [];
      const self = /^(?:rm|mv|unlink|ln|rmdir|readlink)$/.test(c.info.name || '');
      const at = spot(c);
      // 前から 1 つずつたどる。リンクの先に移ったあとの .. は、リンクのある所ではなく、指す先の 1 つ上になる
      /** @param {string} path @param {number} depth @returns {{ path: string, hit: boolean }[]} */
      const walk = (path, depth) => {
        const parts = path.split('/');
        const top = /^[~$]/.test(path) ? /** @type {string} */ (parts.shift()) : path[0] === '/' ? '/' : '';
        /** @type {{ path: string, hit: boolean }[]} */
        let now = [{ path: top, hit: false }];
        const under = (/** @type {string} */ d, /** @type {string} */ p) => (d && d !== '/' ? `${d}/${p}` : d + p);
        parts.forEach((p, k) => {
          if (!p || p === '.') return;
          now = now.flatMap((s) => {
            if (p === '..' && s.path && !/(?:^|\/)\.\.$/.test(s.path)) return s.path === top ? top === '/' ? [s] : [] : [{ ...s, path: level(`${s.path}/..`).replace(/^\.$/, '') }];
            const next = under(s.path, p);
            const own = depth > 4 || self && !depth && k === parts.length - 1 ? [] : links().filter((l) => l.name === next && after(l.at, at) < 0);
            return own.length ? own.flatMap((l) => walk(l.to, depth + 1).map((t) => ({ path: t.path, hit: true }))) : [{ ...s, path: next }];
          }).slice(0, 8);
        });
        return now;
      };
      return [...new Set(list.flatMap((p) => fromStart(p, c)))].flatMap((p) => walk(p, 0)).filter((s) => s.hit && s.path).map((s) => s.path);
    };
    // find が見つけるもののうち、names にあるもの。names は、手前で書いたファイルの名前
    /** @param {any} p @param {string[]} names @returns {string[]} */
    const matched = (p, names) => {
      if (p.info.items.some((/** @type {any} */ i) => i.type === 'findsym')) return [];
      const starts = p.info.operands.length ? p.info.operands.flatMap((/** @type {any} */ o) => places(o.word, p)) : ['.'];
      const list = starts.flatMap((/** @type {string} */ s) => fromStart(s, p)).map((/** @type {string} */ s) => level(s));
      return names.filter((t) => list.some((top) => t === top || (top === '.' ? !/^(?:[\/~]|\.\.)/.test(t) : t.startsWith(top === '/' ? top : `${top}/`)))
        && p.info.opts.every((/** @type {any} */ o) => {
          if (o.key === '-type') return typeof o.value !== 'string' || o.value.includes('f');
          if (!/^-i?name$/.test(o.key) || typeof o.value !== 'string') return true;
          const re = matcher(o.value, true, o.key === '-iname' ? 'i' : '');
          return !re || re.test(t.replace(/^.*\//, ''));
        }));
    };
    // 受け取る文字が、names にある名前の並びのとき。find … | xargs のように、名前を出すもの。分からなければ null
    /** @param {any[]} ends @param {string[]} names @param {number} depth @returns {string[] | null} */
    const named = (ends, names, depth = 0) => {
      const w = ends.length === 1 && ends[0].kind === 'pipe' ? [...ends[0].pipe.writers] : [];
      const c = w.length === 1 && depth < 5 ? infoOf(w[0]) : null, name = c ? c.info.name || '' : '';
      if (name === 'find') return c.info.opts.some((/** @type {any} */ o) => /^-(?:exec|execdir|ok|okdir|printf|delete|ls|fprint0?|fprintf)$/.test(o.key)) ? null : matched(c, names);
      if (/^(?:echo|printf|ls|print)$/.test(name)) {
        const wide = c.info.operands.map((/** @type {any} */ o) => o.word).filter((/** @type {any} */ x) => x.glob && !x.quoted);
        return wide.length ? wide.flatMap((/** @type {any} */ x) => places(x, c).flatMap((/** @type {string} */ t) => { const re = matcher(level(t)); return re ? names.filter((n) => re.test(n)) : []; })) : name === 'ls' && !c.info.operands.length ? names.filter((n) => !n.includes('/')) : name === 'ls' ? c.info.operands.flatMap((/** @type {any} */ o) => { const own = places(o.word, c); return names.filter((n) => own.includes(n)); }) : null;
      }
      // readlink -f f や realpath f は、f の場所を出す
      if (WHERE.test(name)) return c.info.operands.flatMap((/** @type {any} */ o) => { const own = places(o.word, c); return names.filter((n) => own.includes(n)); });
      return SAME.test(name) && (name === 'tee' || !c.info.operands.length) ? named(given(w[0]), names, depth + 1) : null;
    };
    // find や xargs や parallel が、中のコマンドに渡す名前。sets は、1 回ごとの並び。mark は、名前に置き換わる {} で、なければ、後ろに付く。sure は、必ずその並びで動くか。c が null なら、find が見つけるもの
    /** @param {any} c @param {any} p @param {string[]} names @returns {{ sets: string[][], mark: string, sure: boolean, found: boolean }} */
    const runs = (c, p, names) => {
      if (p.info.name === 'find') {
        const sure = p.info.opts.every((/** @type {any} */ o) => /^-(?:i?name|type|exec|execdir|delete|print0?|depth|H|L|P)$/.test(o.key));
        const sets = matched(p, names).map((t) => [t]);
        return c && c.node.words.some((/** @type {any} */ w) => w.value.includes('{}')) || !c ? { sets: c || p.info.opts.some((/** @type {any} */ o) => o.key === '-delete') ? sets : [], mark: '{}', sure, found: true } : { sets: sets.length ? [[]] : [], mark: '', sure, found: true };
      }
      const both = p.info.name === 'parallel';
      const key = (/** @type {RegExp} */ re) => p.info.opts.find((/** @type {any} */ o) => re.test(o.key));
      const own = key(/^-[Ii]$|^--replace$/), file = key(/^(?:-a|--arg-file|--arg-file)$/), count = key(/^(?:-[nLN]|--max-args|--max-lines)$/), cut = key(/^(?:-0|-d|--null|--delimiter)$/);
      const words = c ? c.node.words : [];
      // parallel は、{} を書かなければ、後ろに付ける
      const mark = own ? own.value || '{}' : both && words.some((/** @type {any} */ w) => /\{\}/.test(w.value)) ? '{}' : '';
      const none = { sets: [], mark, sure: false, found: false };
      if (both) {
        const all = p.node.words, at = all.findIndex((/** @type {any} */ w) => /^:::\+?$/.test(w.value));
        if (at >= 0) {
          const rest = all.slice(at + 1);
          if (rest.some((/** @type {any} */ w) => /^:::/.test(w.value) || w.dynamic)) return none;
          return { sets: rest.flatMap((/** @type {any} */ w) => (w.glob && !w.quoted ? (named([], names) || []) : [w.value])).map((/** @type {string} */ t) => [t]), mark, sure: true, found: false };
        }
      }
      const door = file && file.valueWord ? opened(file.valueWord) : null;
      const ends = door || given(p.node);
      const list = file && !door ? null : named(ends, names);
      const each = mark || both || count && Number(count.value || 1) === 1;
      if (list) return { sets: each ? list.map((t) => [t]) : [list], mark, sure: true, found: true };
      const texts = file && !door ? fileAt(optWord(file), p) : heard(ends, spot(p), 0);
      if (!texts || cut && cut.value && !/^\\?n$|^\\n$/.test(cut.value) || count && !each) return none;
      const split = (/** @type {string} */ t) => (mark || both || cut ? t.split(cut && !cut.value ? '\0' : '\n').map((x) => x.trim()) : t.split(/\s+/)).map((x) => (both ? x : x.replace(/["']/g, ''))).filter((x) => x && !/[$`\u0005]/.test(x)).slice(0, 20);
      const all = texts.slice(0, 8).map(split);
      return { sets: each ? all.flatMap((/** @type {string[]} */ l) => l.map((t) => [t])) : all.filter((/** @type {string[]} */ l) => l.length), mark, sure: texts.length === 1, found: false };
    };
    // find -exec bash {} の {} のように、あとで入る名前。w が null なら、xargs bash のように、後ろに足されるもの
    /** @param {any} w @param {any} c @param {string[]} names @param {number} [depth] @returns {string[]} */
    const among = (w, c, names, depth = 0) => {
      // $(realpath f) と、x=$(realpath f) のあとの $x
      const body = w && w.dynamic && w.parts && onlyCommand(w.parts);
      if (body) return named(caught(body), names, depth + 1) || [];
      const own = w && w.dynamic && depth < 4 && /^["']?(?:\.\/)?["']?\$\{?([A-Za-z_]\w*)\}?["']?$/.exec(w.text);
      if (own) return lookAt(`fits:${own[1]}`, spot(c), 0).list.map(String);
      let p = c.parent;
      // xargs -I{} sh -c 'bash {}' の {} は、文の中でも置き換わる
      for (; p && p.parent && w && !w.dynamic && w.value.includes('{}') && p.info.nested.every((/** @type {any} */ n) => n.type === 'script'); p = p.parent) c = p;
      // find -exec sh -c 'bash "$1"' _ {} \; の $1 は、sh に渡した {} の値
      const arg = w && w.dynamic && depth < 4 && /^["']?\$\{?([\d@*])\}?["']?$/.exec(w.text);
      const unit = arg && unitOf(spot(c).path), at = unit && commands.find((/** @type {any} */ x) => x.info.nested.includes(unit.node));
      if (at) { const all = argsOf(at, arg[1] === '0' ? 0 : 1); return (/\d/.test(arg[1]) ? all.slice(Math.max(0, Number(arg[1]) - 1)).slice(0, 1) : all).flatMap((x) => among(x.hole ? null : x, at, names, depth + 1)); }
      if (!p || !/^(?:find|xargs|parallel)$/.test(p.info.name || '') || p.info.nested.every((/** @type {any} */ n) => n.type === 'script')) return [];
      const got = runs(c, p, names);
      return !w ? got.mark ? [] : got.sets.flatMap((l) => l.slice(0, 1)) : got.mark && w.value.includes(got.mark) ? got.sets.flatMap((l) => l.map((t) => w.value.split(got.mark).join(t))) : [];
    };
    return { near, among, runs, follow, found, named: (/** @type {any[]} */ ends, /** @type {string[]} */ names) => named(ends, names) || [], from: (/** @type {any[]} */ ends) => from(ends, 0) };
  }
  root.NearFiles = { of, filesOf, matcher };
})(typeof window !== 'undefined' ? window : globalThis);
