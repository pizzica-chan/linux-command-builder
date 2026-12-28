/*
 * 取り返しのつかない操作と、間違えやすい書き方を見つける。
 *   danger   元に戻せない操作や、マシンやデータを壊すおそれがある操作
 *   caution  気を付けたほうがよい操作
 *   pitfall  思ったとおりに動かないことが多い書き方
 * 本当に問題になる書き方だけを知らせる。どのコマンドにも注意が出ると、読まれなくなるため
 */
(function (root) {
  'use strict';

  const { C } = root.CommandValues;
  const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);
  // 引数を余分に書くと、無視されるかエラーになることを、動かすかソースを読んで確かめたもの
  const EXTRA = /^(?:crontab|umask|hostname|kubectl exec|docker logs|whoami|uname|tty|arch|nproc|hostid|logname|lscpu|dmesg|free|history|exit|pwd|date)$/;
  const DEVICE = /^\/dev\/(?:sd|hd|vd|xvd|nvme|mmcblk|disk|md|mapper\/|dm-|loop\d|nbd\d|zd\d|dasd|pmem|bcache)/;
  const SYSTEM = /^\/(?:\*|(?:bin|boot|dev|etc|home|lib|lib64|opt|proc|root|run|sbin|srv|sys|usr|var)(?:\/\*?)?)?$/;
  const HOME = /^(?:~|\$HOME|\$\{HOME\}|"\$HOME"|"\$\{HOME\}")\/?\*?$/;

  // 文の中のオプション名もコードの書体にする。ハイフンの所で行が分かれるのも防ぐ
  const markOptions = (text) => text.replace(/\u0001[^\u0002]*\u0002|(^|[^\w-])(--?[A-Za-z0-9][\w-]*)/g, (m, before, name) => (name ? before + C(name) : m));

  // ---------- mktemp で作った場所か ----------

  // $(mktemp -d) や、$(mktemp -d 2>/dev/null || mktemp -d -t x)、$(mktemp -d || exit 1)
  const MADE = (() => {
    const one = '(?:command\\s+|/(?:usr/)?bin/)?mktemp(?:\\s+[^\\s;|&()`<>]+)*(?:\\s*2>\\s*/dev/null)?';
    const all = `\\s*${one}(?:\\s*\\|\\|\\s*(?:${one}|exit(?:\\s+\\d+)?))*\\s*`;
    return new RegExp(`^"?(?:\\$\\(${all}\\)|\`${all}\`)"?$`);
  })();

  /**
   * (変数, rm のコマンド) を渡すと、その変数がいつも $(mktemp …) の値になっているかを返す関数を作る。
   * 別の値を入れることが 1 つでもあるものと、rm までに必ず入るとは言えないもの（後ろにある、if や ( ) の中にある、など）は、違うとみなす
   * @param {ShellScript[]} asts @param {FoundCommand[]} commands @param {string} src
   */
  function tempsOf(asts, commands, src) {
    /**
     * 木の中の場所。sure は、入れ物が動けば必ず動いて、結果が外にも残るか。before(b) は、同じ入れ物の b が動くときには、もう動き終わっているか
     * @typedef {{ up: Place | null, box: any, k: number, sure: boolean, before: (b: Place) => boolean, extra?: any }} Place
     * @typedef {{ kind: 'top' | 'func' | 'trap' | 'eval' | 'alone', node?: any, late?: boolean }} Owner
     * @typedef {{ place: Place | null, owner: Owner, start: number, end: number }} Spot
     * @typedef {{ name: string, spot: Spot | null, value: string, odd?: boolean, fork?: boolean, decl?: boolean, temp: boolean, from: string, local: boolean }} Put
     */
    /** @type {Map<any, Spot>} */
    const spots = new Map();
    /** @type {Map<string, any[]>} */
    const calls = new Map();
    // 別の値が入る所。null は、いつ入るか分からないもの
    /** @type {Map<string, (Spot | null)[]>} */
    const changed = new Map();
    const change = (/** @type {string} */ name, /** @type {Spot | null} */ spot) => { if (!changed.has(name)) changed.set(name, []); /** @type {any[]} */ (changed.get(name)).push(spot); };
    // read "$x" のように、入れる変数の名前が決まらないもの。"${x}_dir" なら、_dir で終わる名前だけ
    /** @type {{ re: RegExp, spot: Spot | null, from: string }[]} */
    const blurs = [];
    // from は、名前がそっくり入っている変数
    const blur = (/** @type {string} */ text, /** @type {Spot | null} */ spot) => { blurs.push({ from: (/^["']?\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\})["']?(?:$|=)/.exec(text) || []).slice(1).join(''), re: /[`(]/.test(text) ? /^/ : new RegExp(`^${text.replace(/["'\\]/g, '').replace(/\$(?:\w+|\{[^{}]*\}|.)/g, '\0').replace(/[^\w\0][\s\S]*$/, '').replace(/\0/g, '\\w*')}$`), spot }); };
    // continue や return のように、続きを飛ばすもの。leap は、呼んだ先から、呼んだ側の繰り返しを飛ばすことがあるか
    /** @type {Spot[]} */
    const jumps = [];
    let leap = false;
    const zsh = root.ShellParse.isZsh();
    // 整数や大文字にする属性（declare -i など）を付けた変数。入れた値が、そのままでは残らない
    /** @type {Set<string>} */
    const odd = new Set();
    // 中で何をするか分からない、エイリアスや、外から読み込む関数の名前
    /** @type {Set<string>} */
    const veiled = new Set();
    // readonly にしている変数。あとから値を入れると、エラーになって、元の値のまま残る
    /** @type {{ name: string, spot: Spot, own: boolean }[]} own は、その関数の中だけのもの */
    const fixed = [];
    // unset。値は空になるが、関数の中の local を消すと、外の値が見えることがある
    /** @type {{ re: RegExp, spot: Spot | null, from: string }[]} */
    const unsets = [];
    /** @type {Set<string>} */
    const inner = new Set();
    // 関数の名前と、それを作っている数
    /** @type {Map<string, number>} */
    const made = new Map();
    // とても長いものでは、調べきれなければ、確かでないとみなす
    let left = 200000;
    const no = () => false;
    // どれか 1 つが必ず動く、if と case。中身が終わった順に並ぶ
    /** @type {{ node: any, spot: Spot, bodies: { k: number, ends: boolean }[] }[]} */
    const forks = [];
    // T=1 や T++ のような、計算の中の代入
    const sums = (/** @type {string} */ text, /** @type {Spot | null} */ spot) => {
      // (( $x = 1 )) は、x に入っている名前の変数に入れる
      if (/\$(?:\w+|\{[^{}]*\})\w*\s*(?:(?:[-+*/%&|^]|<<|>>)?=(?!=)|\+\+|--)|(?:\+\+|--)\s*\$/.test(text)) blur('$x', spot);
      for (const m of text.matchAll(/(?:^|[^\w$])([A-Za-z_]\w*)\s*(?:\[[^\]]*\]\s*)?(?:(?:[-+*/%&|^]|<<|>>)?=(?!=)|\+\+|--)|(?:\+\+|--)\s*([A-Za-z_]\w*)/g)) change(m[1] || m[2], spot);
    };
    // a[T=1] の [ ] の中は、計算として読まれる
    const index = (/** @type {string} */ text, /** @type {Spot | null} */ spot) => { const m = /^["']?\w*\[([\s\S]*)\]/.exec(text); if (m) sums(m[1], spot); };
    // 中身が exit や return で終わるか
    const ends = (/** @type {any} */ body) => Boolean(body) && body.items.some((/** @type {any} */ x, /** @type {number} */ k) => (!k || !body.items[k - 1].op || !/^(?:&&|\|\|)$/.test(body.items[k - 1].op.text)) && x.node.cmds && x.node.cmds.length === 1 && x.node.cmds[0].type === 'simple' && x.node.cmds[0].words[0] && /^(?:exit|return)$/.test(x.node.cmds[0].words[0].value));

    /** @param {any} node @param {Place | null} up @param {Owner} owner */
    function walk(node, up, owner) {
      if (!node) return;
      const at = (/** @type {number} */ k, sure = false, /** @type {(b: Place) => boolean} */ before = no, /** @type {any} */ extra = undefined) => ({ up, box: node, k, sure, before, extra });
      /** @type {Spot} */
      const here = { place: up, owner, start: node.start, end: node.end };
      const inner = (/** @type {any} */ x) => { if (x) walk(x, at(-1, false, no, { apart: true }), owner); };
      const word = (/** @type {any} */ w) => { if (w && w.parts) w.parts.forEach(part); };
      const part = (/** @type {any} */ p) => {
        if (p.type === 'command' || p.type === 'procsub') inner(p.body);
        else if (p.type === 'double') p.parts.forEach(part);
        else if (p.type === 'param' || p.type === 'arith') {
          sums(p.type === 'arith' ? p.text || '' : `${p.index || ''} ${/^:[^-=?+]/.test(p.rest || '') ? p.rest : ''}`, here);
          (p.inner || []).forEach(part);
        } else if (p.type === 'array') p.words.forEach((/** @type {any} */ w) => { index(w.text, here); word(w); });
      };
      switch (node.type) {
        case 'script': {
          // && と || でつないだひとまとまり（chain）と、その中で && だけでつないだ所（run）
          let chain = 0;
          let run = 0;
          let head = true;
          let back = false;
          for (let k = 0; k < node.items.length; k++) {
            if (head) {
              let last = k;
              while (last < node.items.length - 1 && node.items[last].op && /^(?:&&|\|\|)$/.test(node.items[last].op.text)) last++;
              back = Boolean(node.items[last].op && node.items[last].op.text === '&');
            }
            // 裏で動かすものは、別のシェルで動く。chain が同じものどうしは、同じシェル
            const own = { chain, run, back };
            const lead = head;
            const stays = !back;
            walk(node.items[k].node, at(k, lead && stays, (b) => (own.chain === b.extra.chain ? lead || own.run === b.extra.run : lead && stays), own), owner);
            const op = node.items[k].op ? node.items[k].op.text : '';
            head = !/^(?:&&|\|\|)$/.test(op);
            if (head) chain++;
            if (op !== '&&') run++;
          }
          break;
        }
        case 'pipeline': if (node.cmds.length === 1) walk(node.cmds[0], up, owner); else node.cmds.forEach((/** @type {any} */ x, /** @type {number} */ k) => walk(x, at(k, false, no, { apart: k < node.cmds.length - 1 }), owner)); break;
        case 'simple': {
          spots.set(node, here);
          const name = node.words[0] && node.words[0].value;
          if (/^(?:break|continue|return|exit)$/.test(name || '')) {
            jumps.push(here);
            let p = up;
            while (p && !/^(?:loop|c?for)$/.test(p.box.type)) p = p.up;
            if (!p && owner.kind !== 'top' && /^[bc]/.test(name)) leap = true;
          }
          if (name) { if (!calls.has(name)) calls.set(name, []); calls.get(name).push(node); }
          node.assigns.forEach(word);
          node.words.forEach(word);
          break;
        }
        case 'subshell': inner(node.body); break;
        case 'group': walk(node.body, at(0, true, () => true), owner); walk(node.always, at(1, true), owner); break;
        case 'func': if (node.name) made.set(node.name.value, (made.get(node.name.value) || 0) + 1); walk(node.body, null, { kind: 'func', node }); break;
        case 'if':
          // 条件は、そこより後ろの条件や中身が動くときには、もう動いている
          node.clauses.forEach((/** @type {any} */ c, /** @type {number} */ k) => { walk(c.cond, at(k * 2, !k, () => true), owner); walk(c.body, at(k * 2 + 1), owner); });
          walk(node.otherwise, at(node.clauses.length * 2), owner);
          if (node.otherwise) forks.push({ node, spot: here, bodies: [...node.clauses.map((/** @type {any} */ c, /** @type {number} */ k) => ({ k: k * 2 + 1, ends: ends(c.body) })), { k: node.clauses.length * 2, ends: ends(node.otherwise) }] });
          break;
        case 'loop': walk(node.cond, at(0, true, () => true), owner); walk(node.body, at(1), owner); break;
        case 'for':
          for (const w of node.names || [node.name]) if (w) change(w.value, here);
          if (node.select) change('REPLY', here);
          (node.words || []).forEach((/** @type {any} */ w) => { said.add(w.value); word(w); });
          walk(node.body, at(0), owner);
          break;
        case 'cfor': sums(node.expr || '', here); word(node.repeat); (node.inner || []).forEach(part); walk(node.body, at(0), owner); break;
        case 'arithcmd': sums(node.text || '', here); (node.inner || []).forEach(part); break;
        case 'case': word(node.word); node.items.forEach((/** @type {any} */ x, /** @type {number} */ k) => walk(x.body, at(k), owner));
          if (node.items.some((/** @type {any} */ x) => x.patterns.some((/** @type {any} */ p) => p.text === '*'))) forks.push({ node, spot: here, bodies: node.items.map((/** @type {any} */ x, /** @type {number} */ k) => ({ k, ends: ends(x.body) })) });
          break;
        // [[ T=1 -eq 1 ]] のように、数を比べる所には、計算を書ける
        case 'cond': node.words.forEach((/** @type {any} */ w) => { index(w.text, here); word(w); }); if (node.words.some((/** @type {any} */ w) => /^-(?:eq|ne|lt|le|gt|ge)$/.test(w.text))) node.words.forEach((/** @type {any} */ w) => sums(w.text, here)); break;
        default:
      }
      for (const r of node.redirs || []) { word(r.target); if (r.body) (r.body.inner || []).forEach(part); }
    }

    const pathOf = (/** @type {Spot} */ s) => { const list = []; for (let p = s.place; p; p = p.up) list.push(p); return list.reverse(); };
    // a が動き終わってから b が動くか。同じ関数の中だけで見る
    /** @param {Spot} a @param {Spot} b */
    function precedes(a, b) {
      const x = pathOf(a);
      const y = pathOf(b);
      let k = 0;
      while (k < x.length && k < y.length && x[k].box === y[k].box && x[k].k === y[k].k && x[k].k >= 0) k++;
      return k < x.length && k < y.length && x[k].box === y[k].box && x[k].k >= 0 && x[k].k < y[k].k && x[k].before(y[k]) && x.slice(k + 1).every((p) => p.sure);
    }
    const always = (/** @type {Spot} */ a) => { for (let p = a.place; p; p = p.up) if (!p.sure) return false; return true; };
    const callsOf = (/** @type {Owner} */ f) => (calls.get(f.node.name && f.node.name.value) || []).map((n) => /** @type {Spot} */ (spots.get(n)));
    // スクリプトが終わるまでに、必ず動くか
    /** @param {Spot} a @param {Owner[]} [seen] @returns {boolean} */
    const byEnd = (a, seen = []) => always(a) && (a.owner.kind === 'top' || a.owner.kind === 'func' && !seen.includes(a.owner) && callsOf(a.owner).some((c) => byEnd(c, [...seen, a.owner])));

    // ( ) やパイプの中や、裏で動くか
    /** @param {Spot} s @param {Owner[]} [seen] @returns {boolean} */
    const inSub = (s, seen = []) => pathOf(s).some((p) => p.extra && (p.extra.apart || p.extra.back) || p.box.type === 'pipeline') || s.owner.kind === 'func' && !seen.includes(s.owner) && (isNamed(s.owner) || callsOf(s.owner).some((c) => inSub(c, [...seen, s.owner]))) || (s.owner.kind === 'trap' || s.owner.kind === 'eval') && inSub(s.owner.node, seen);
    // run f や C=f のように、関数の名前が、引数や変数の値に出てくるか。いつ呼ばれるか分からない
    /** @type {Set<string>} */
    const said = new Set();
    const isNamed = (/** @type {Owner} */ o) => !o.node.name || said.has(o.node.name.value);

    /** @param {Spot} a @param {Spot} b @param {boolean} local @param {Set<any>} [seen] @returns {boolean} */
    function done(a, b, local, seen = new Set()) {
      if (a.owner === b.owner && precedes(a, b)) return true;
      if (seen.has(b) || seen.size > 200 || --left < 0) return false;
      // 同じ関数を何度も呼んでいると、同じことを何度も調べることになるので、確かめたものは覚えておく
      if (!proved.has(a)) proved.set(a, [new Set(), new Set()]);
      const known = /** @type {Set<any>[]} */ (proved.get(a))[local ? 1 : 0];
      if (known.has(b)) return true;
      const yes = reaches(a, b, local, seen);
      if (yes) known.add(b);
      return yes;
    }
    /** @type {Map<Spot, Set<Spot>[]>} */
    const proved = new Map();
    // b のある入れ物の外から見て、b が動くときには、もう a が動いているか
    /** @param {Spot} a @param {Spot} b @param {boolean} local @param {Set<any>} seen @returns {boolean} */
    function reaches(a, b, local, seen) {
      const next = new Set(seen).add(b);
      // 関数の中で値を入れて、それを先に呼んでいるとき
      if (!local && a.owner.kind === 'func' && a.owner !== b.owner && always(a) && callsOf(a.owner).some((c) => c.owner !== a.owner && done(c, b, false, next))) return true;
      if (b.owner.kind === 'trap') {
        const set = b.owner.node;
        // zsh では、関数の中の trap … EXIT は、その関数が終わって、local が消えてから動く
        if (zsh && set.owner.kind === 'func') return !local && a.owner === set.owner && precedes(a, set);
        // ( ) やパイプの中の trap は、そこが終わるときに動く
        return !local && !inSub(set) && byEnd(a) || done(a, set, local, next);
      }
      if (b.owner.kind !== 'func' || isNamed(b.owner)) return false;
      const from = callsOf(b.owner).filter((c) => c.owner !== b.owner);
      return from.length ? from.every((c) => done(a, c, local, next)) : !local && byEnd(a);
    }

    /** @type {Owner} */
    const TOP = { kind: 'top' };
    // s が動く所を、home の中で見たもの。別の関数の中にあるときは、その関数（via）を呼んでいる所
    /** @typedef {{ at: number, spot: Spot | null, via: Owner | null, set?: Spot }} Seat */
    /** @param {Spot} s @param {Owner} home @returns {Seat[]} */
    const near = (s, home) => {
      const list = s.owner === home ? [{ at: s.start, spot: s, via: null }] : entries(s.owner, home);
      // 自分を呼び直す関数では、呼び直した先でも動く
      const again = list.length && home.kind === 'func' ? entries(home, home) : [];
      return again.length ? [...list, ...again] : list;
    };
    /** @type {Map<Owner, Map<Owner, Seat[]>>} */
    const entered = new Map();
    /** @param {Owner} owner @param {Owner} home */
    function entries(owner, home) {
      if (!entered.has(home)) entered.set(home, new Map());
      const known = /** @type {Map<Owner, Seat[]>} */ (entered.get(home));
      const old = known.get(owner);
      if (old) return old;
      /** @type {Seat[]} */
      const list = [];
      // trap の中は、最後に動く
      const seen = [new Set([owner]), new Set()];
      const queue = [{ o: owner, late: 0 }];
      for (const { o, late } of queue) {
        const from = o.kind === 'func' ? callsOf(o) : o.kind === 'trap' || o.kind === 'eval' ? [o.node] : [];
        const next = o.kind === 'trap' ? 1 : late;
        for (const c of from) {
          if (c.owner === home) list.push(next ? { at: Infinity, spot: null, via: null, set: c } : { at: c.start, spot: c, via: o });
          else if (!seen[next].has(c.owner)) { seen[next].add(c.owner); queue.push({ o: c.owner, late: next }); }
        }
      }
      known.set(owner, list);
      return list;
    }
    // その入れ物と、それを呼んでいる入れ物すべて
    /** @param {Owner} o @param {Set<Owner>} [all] @returns {Set<Owner>} */
    function callers(o, all = new Set()) {
      if (all.has(o)) return all;
      all.add(o);
      if (o.kind === 'func') for (const c of callsOf(o)) callers(c.owner, all);
      else if (o.kind === 'trap' || o.kind === 'eval') callers(o.node.owner, all);
      return all;
    }
    // いつ動くか決まらない所の中にあるか。関数は、呼び出しと作る所のほかに名前が出てくれば、どこかで動くかもしれない
    /** @type {Map<Owner, boolean>} */
    const loose = new Map();
    const isLoose = (/** @type {Owner} */ home) => [...callers(home)].some((o) => {
      if (!loose.has(o)) {
        const name = o.kind === 'func' && o.node.name ? o.node.name.value : '';
        const count = () => src.split(name).filter((x, k, list) => k && !/[\w/-]$|(?:^|[\s;&|(])(?:command(?:[ \t]+-p)?|builtin)[ \t]+$/.test(list[k - 1]) && !/^[\w-]/.test(x)).length;
        loose.set(o, o.kind === 'trap' ? !o.late || zsh && o.node.owner.kind === 'func' : o.kind === 'func' && (!name || (o.node.names || []).length > 1 || /^(?:TRAP|precmd|preexec|chpwd|periodic|zshexit)/.test(name) || count() > (calls.get(name) || []).length + (made.get(name) || 0)));
      }
      return loose.get(o);
    });
    /** @param {Spot | null} s @returns {Map<any, Place>} */
    const boxesOf = (s) => { const map = new Map(); for (let p = s && s.place; p; p = p.up) map.set(p.box, p); return map; };
    // s が動いたら、そのあとに必ず g も動くか。g は、同じ関数の中で、変数に入れ直すもの
    /** @param {Spot} s @param {Spot} g */
    function follows(s, g) {
      if (leap || s.owner !== g.owner || [...jumps, ...wild].some((x) => x.owner === s.owner && x.start >= s.start && x.start <= g.end)) return false;
      const x = pathOf(s);
      const y = pathOf(g);
      let k = 0;
      while (k < x.length && k < y.length && x[k].box === y[k].box && x[k].k === y[k].k && x[k].k >= 0) k++;
      return k < x.length && k < y.length && x[k].box === y[k].box && x[k].k >= 0 && x[k].k < y[k].k && y.slice(k).every((p) => p.sure);
    }
    // home の中で、x（s の動く所）のあとに y（b の動く所）が動くことがあるか。a は、同じ繰り返しの中で y の前に必ず動くもの。again は、入れ直すもの
    /** @param {Seat} x @param {Seat} y @param {Spot} s @param {Spot} b @param {Spot | null} a @param {Spot[]} again @param {number} depth @returns {boolean} */
    function leads(x, y, s, b, a, again, depth) {
      const boxes = boxesOf(y.spot || y.set || null);
      let loop = null;
      for (let p = x.spot && x.spot.place; p; p = p.up) {
        const same = boxes.get(p.box);
        // $( ) や ( ) の中、裏で動かすものの中で書き換えても、外の値は変わらない
        if (p.extra && (p.extra.apart && !same || p.extra.back && !(same && same.extra && same.extra.chain === p.extra.chain))) return false;
        if (same && !loop && /^(?:loop|c?for)$/.test(p.box.type)) loop = p.box;
      }
      /** @type {Spot[]} */
      let fixes = [];
      if (x.spot && y.spot) { const from = x.spot; left -= again.length; fixes = again.filter((g) => follows(from, g)); }
      // 次の回で消す前に、入れ直す
      if (loop && !(a && y.spot && boxesOf(a).has(loop) && precedes(a, y.spot)) && !fixes.some((g) => boxesOf(g).has(loop))) return true;
      if (x.at !== y.at) return x.at < y.at && !fixes.some((g) => g.end <= y.at);
      // 同じ呼び出しの中にあるときは、呼んだ先の中で比べる
      const o = x.via;
      if (!o || o !== y.via || depth > 20 || --left < 0 || entries(o, o).length) return true;
      return near(s, o).some((p) => near(b, o).some((q) => leads(p, q, s, b, null, again, depth + 1)));
    }
    // 値を入れる a と、消す b の間に、変数を書き換えることのある s が動くか。決まらないときは、動くとみなす
    /** @param {Spot | null} s @param {Spot} a @param {Spot} b @param {Spot[]} again */
    function between(s, a, b, again) {
      if (!s || --left < 0 || isLoose(s.owner)) return true;
      // 同じ関数の中で、a が必ず先に動くなら、その中だけを見ればよい
      const homes = a.owner === b.owner && precedes(a, b) ? [a.owner] : callers(a.owner);
      for (const home of homes) {
        const list = near(s, home);
        if (!list.length) continue;
        const from = Math.min(...near(a, home).map((x) => x.at));
        const to = near(b, home);
        for (const x of list) {
          if (!to.length && x.at < from) continue;
          if (!to.length || to.some((y) => {
            // trap は、値を入れる前に終わったときにも動く
            if (y.set && !(home === a.owner && precedes(a, y.set))) return true;
            return !(x.at < from || x.at === from && !(home === a.owner && home === s.owner));
          }) && to.some((y) => leads(x, y, s, b, home === a.owner ? a : null, again, 0))) return true;
        }
      }
      return false;
    }

    /** @type {Map<string, Put[]> | null} */
    let puts = null;
    /** @type {Spot[]} . や eval のように、どの変数を書き換えるか分からないもの */
    const wild = [];
    /** @type {Set<string>} */
    const refs = new Set();
    let anyRef = false;
    // declare -i があると、n=T=1 も計算になる
    let counts = false;
    const spotOf = (/** @type {FoundCommand | null} */ c) => { for (; c; c = c.parent) { const s = spots.get(c.node); if (s) return s; } return null; };
    // sudo や xargs の先は別のプロセスなので、変数は変わらない
    const inShell = (/** @type {FoundCommand} */ c) => { /** @type {FoundCommand | null} */ let x = c; for (; x && !spots.has(x.node); x = x.parent) if (x.parent && !/^(?:command|builtin|eval|noglob|nocorrect|-)$/.test(x.parent.info.name || '')) return false; return true; };
    /** @type {{ spot: Spot, words: any[], plain: boolean }[]} "$cmd" のように、何が動くか決まらないもの。plain は、command を付けて、関数を使わないもの */
    const unknown = [];
    /** @param {FoundCommand} c @param {string} name @param {any[]} words @param {Spot} spot */
    function unsure(c, name, words, spot) {
      const head = c.node.words[0];
      if (!inShell(c)) return;
      // 道筋で書いたものは、シェルの中のコマンドではない
      if (head && head.dynamic && !head.value.replace(/\$\{[^{}]*\}/g, '').includes('/')) unknown.push({ spot, words: c.node.words, plain: Boolean(!spots.has(c.node) && c.parent && /^(?:command|builtin)$/.test(c.parent.info.name || '')) });
      const say = (/** @type {any} */ w) => { if (w && w.dynamic && /^["']?(?:\w*\$|`)/.test(w.text)) blur(w.text, spot); };
      if (name === 'unset') { const k = blurs.length; words.forEach(say); unsets.push(...blurs.splice(k)); }
      if (/^(?:export|declare|typeset|local|readonly|vared)$/.test(name)) words.forEach(say);
      else if (name === 'getopts') say(words[1]);
      else if (/^(?:read|mapfile|readarray|wait|printf|set)$/.test(name)) {
        // 値を取るオプションと、そのうち変数の名前を取るもの
        const [takes, names, rest] = { read: ['adinNptu', 'a', true], wait: ['p', 'p', false], printf: ['v', 'v', false], set: ['A', 'A', false] }[name] || ['dnOsuCc', '', true];
        for (let k = 0; k < words.length; k++) {
          const m = /^["']?-(\w*)([\s\S]*)$/.exec(words[k].text);
          if (!m) { if (!rest) break; say(words[k]); continue; }
          const at = [...m[1]].findIndex((x) => String(takes).includes(x));
          if (at < 0) continue;
          const own = m[1].slice(at + 1) + m[2];
          if (!String(names).includes(m[1][at])) { if (!own) k++; } else if (own) { if (/[$`]/.test(own)) blur(own, spot); } else say(words[++k]);
        }
      }
    }
    // シェルの中で動いて、変数を変えることのあるもの
    // シェルが自分で書き換えたり、値を入れても変わらなかったりする変数。bash 5.2 で、1 つずつ入れてみて確かめた
    const SELF = /^(?:_|BASH.*|COMP_.*|COPROC(?:_PID)?|DIRSTACK|EPOCH(?:REALTIME|SECONDS)|E?UID|FUNCNAME|GROUPS|HISTCMD|LINENO|LINES|COLUMNS|OPTIND|(?:OLD)?PWD|PIPESTATUS|PPID|S?RANDOM|SECONDS|SHELLOPTS)$/;
    // zsh 5.9 で、同じように確かめたもの
    const ZSELF = new Set(('ARGC EGID ERRNO FUNCNEST GID HISTCHARS HISTSIZE KEYBOARD_HACK KEYTIMEOUT LISTMAX MAILCHECK MATCH MBEGIN MEND MODULE_PATH SAVEHIST SHLVL TRY_BLOCK_ERROR TRY_BLOCK_INTERRUPT TTYIDLE USERNAME ZSH_EVAL_CONTEXT ZSH_SUBSHELL'
      + ' aliases argv builtins commands dirstack dis_aliases dis_builtins dis_functions dis_functions_source dis_galiases dis_patchars dis_reswords dis_saliases epochtime errnos funcfiletrace funcsourcetrace funcstack functions functions_source functrace galiases histchars history historywords'
      + ' jobdirs jobstates jobtexts keymaps mapfile match mbegin mend module_path modules nameddirs options parameters patchars pipestatus reply reswords saliases status sysparams termcap terminfo userdirs usergroups widgets zsh_eval_context zsh_scheduled_events').split(' '));
    const INNER = /^(?:\.|source|eval|read|mapfile|readarray|export|declare|typeset|local|readonly|printf|print|getopts|unset|let|wait|set|shopt|setopt|trap|alias|exec|builtin|command|enable|vared|noglob|nocorrect)$/;
    // "$cmd" が動かすものが、スクリプトの中で決まっていて、変数を変えないか
    /** @param {{ spot: Spot, words: any[], plain: boolean }} x */
    function harmless({ spot, words: [head, next], plain }) {
      const calm = (/** @type {string} */ v) => !INNER.test(v) && (plain || !made.has(v));
      const m = /^("?)\$(?:(\w+|@)|\{(\w+|@)(\[@\])?\})\1$/.exec(head.text);
      if (!m) return false;
      const name = m[2] || m[3];
      const list = name === '@' || Boolean(m[4]);
      const first = (/** @type {string} */ v) => (m[1] && !list ? v : v.trim().split(/\s+/)[0]);
      if (/^(?:@|1)$/.test(name)) {
        // run() { "$@"; } のように、受け取ったものを動かす関数。呼んでいる所の 1 つ目の引数を見る
        const o = spot.owner;
        if (o.kind !== 'func' || !callsOf(o).length || isLoose(o) || commands.some((c) => /^(?:shift|set)$/.test(c.info.name || '') && (spotOf(c) || spot).owner === o)) return false;
        return /** @type {any[]} */ (calls.get(o.node.name.value)).every((n) => (n.words[1] ? !n.words[1].dynamic && calm(first(n.words[1].value)) : !next));
      }
      return isMade(name, spot, [], (p) => {
        if (p.fork) return true;
        if (p.odd || /[$`\\]/.test(p.value) || Boolean(m[4]) !== /^\(/.test(p.value)) return false;
        const v = first(m[4] ? p.value.slice(1, -1) : p.value);
        // 空なら、次の語がコマンドになる
        return v ? calm(v) : m[1] && !m[4] || !next || !next.dynamic && calm(next.value);
      });
    }
    function prepare() {
      puts = new Map();
      // cron の表のように、行ごとに分かれているものは、別々に見る
      asts.forEach((ast, k) => walk(ast, null, k ? { kind: 'alone' } : TOP));
      for (const c of commands) for (const n of c.info.nested) if (n.type === 'script') {
        // bash -c などの中は別のシェル。eval の中は、このシェルで動く
        const kind = !spotOf(c) || /^(?:(?:ba|da|z|k)?sh|ssh|su|sudo|watch|xargs|find|parallel|crontab)$/.test(c.info.name || '') ? 'alone' : c.info.name === 'trap' ? 'trap' : 'eval';
        // EXIT のほかの trap は、いつ動くか分からない
        const late = kind === 'trap' && c.node.words.slice(1).filter((w) => w.value !== '--').slice(1).every((w) => /^(?:0|(?:SIG)?EXIT)$/i.test(w.value));
        walk(n.ast, null, kind === 'alone' ? { kind } : { kind, node: spotOf(c), late });
      }
      /** @type {Map<Owner, Set<string>>} */
      const locals = new Map();
      for (const c of commands) {
        const name = c.info.name || '';
        const words = c.node.words.slice(1);
        const spot = spotOf(c);
        const declares = /^(?:local|export|declare|typeset|readonly)$/.test(name);
        const flags = words.filter((w) => /^-/.test(w.value)).map((w) => w.value).join('');
        const own = /^(?:local|declare|typeset)$/.test(name) && !/g/.test(flags) && spot !== null && spot.owner.kind === 'func';
        const ref = /^(?:local|declare|typeset)$/.test(name) && /n/.test(flags);
        if (spot && (/^(?:\.|source)$/.test(name) || name === 'eval' && words.some((w) => w.dynamic))) wild.push(spot);
        if (name === 'let') words.forEach((w) => sums(w.value, spot));
        if (/^(?:wait|read)$/.test(name)) words.forEach((w, k) => {
          // wait -p T、wait -npT、read -raT
          const m = (name === 'wait' ? /^-[a-z]*?p(\w*)$/ : /^-[a-z]*?a(\w+)$/).exec(w.value);
          if (m) change(m[1] || (words[k + 1] ? words[k + 1].value : ''), spot);
        });
        // 名前を書かなかったときに入る変数
        if (/^(?:read|mapfile|readarray)$/.test(name)) {
          const takes = name === 'read' ? /^-[^adinNptu]*([adinNptu])(.*)$/ : /^-[^dnOsuCc]*([dnOsuCc])(.*)$/;
          let named = false;
          for (let k = 0; k < words.length; k++) {
            const m = takes.exec(words[k].text);
            if (m) {
              if (m[1] === 'a') named = true;
              const value = m[2] ? { text: m[2], dynamic: true } : words[++k];
              // mapfile -C は、読むたびに、そのコマンドを動かす
              if (m[1] === 'C' && value && spot && (value.dynamic || !/^["']?\w[\w-]*["']?$/.test(value.text) || INNER.test(value.text.replace(/["']/g, '')))) wild.push(spot);
            } else if (/^["']?[A-Za-z_]/.test(words[k].text)) named = true;
          }
          if (!named) change(name === 'read' ? 'REPLY' : 'MAPFILE', spot);
        } else if (name === 'getopts') { change('OPTARG', spot); change('OPTIND', spot); }
        if (name === 'set' && words[0] && words[0].value === '-A' && words[1]) change(words[1].value, spot);
        for (const w of [...c.node.assigns, ...words]) index(w.text, spot);
        if (declares && /i/.test(flags) || /^(?:integer|float)$/.test(name)) counts = true;
        if (/^(?:integer|float)$/.test(name) || declares && !(/f/.test(flags) || !zsh && /F/.test(flags)) && /[^-graxAptIH]/.test(flags.replace(/n/g, ''))) for (const w of words) { const m = /^\w+/.exec(w.value); if (m) odd.add(m[0]); }
        if (name === 'alias') {
          for (const w of words) {
            const m = /^["']?([^=]*)=([\s\S]*)$/.exec(w.value);
            if (!m) continue;
            // 名前が決まらないものと、どこにでも効く zsh の alias -g は、何に効くか分からない
            if (/[$`]/.test(m[1]) || /g/.test(flags)) blurs.push({ re: /^/, spot: null, from: '' });
            const head = m[2].split(/\s/)[0];
            if (w.dynamic || !/^[\w./:+-]+(?:\s+[\w./:+=,-]+)*\s*$/.test(m[2]) || INNER.test(head) || made.has(head) || head !== m[1] && commands.some((x) => x.info.name === 'alias' && x.node.words.some((y) => y.value.startsWith(`${head}=`)))) veiled.add(m[1]);
          }
        }
        if (name === 'autoload' || name === 'enable' && /f/.test(flags)) for (const w of words) if (!/^-/.test(w.value)) veiled.add(w.value);
        // trap "$x" INT は、いつ何をするか分からない
        if (name === 'trap' && words[0] && /^"?\$(?:\w+|\{\w+\})"?$/.test(words[0].text) && !words.slice(1).every((w) => /^(?:0|(?:SIG)?EXIT)$/i.test(w.value))) blurs.push({ re: /^/, spot: null, from: '' });
        // zsh の、変数に入れるコマンド。どの引数が名前かは、細かく見ない
        if (zsh && (/^(?:zparseopts|zstyle|zstat|stat|strftime|sysread|sysopen|zselect|ztcp|zsocket|zpty|zformat|zregexparse)$/.test(name) || name === 'print' && words.some((w) => /^-\w*v/.test(w.value)))) {
          change('REPLY', spot);
          for (const w of words) if (w.dynamic) blur(w.text, spot); else change((/\w+$/.exec(w.value) || [''])[0], spot);
        }
        if (spot && !/f/.test(flags) && (name === 'readonly' || declares && /r/.test(flags))) for (const w of words) { const m = /^\w+/.exec(w.value); if (m) fixed.push({ name: m[0], spot, own }); }
        if (ref) for (const w of words) { const m = /^\w+/.exec(w.value); if (m) refs.add(m[0]); }
        if (own && spot) for (const w of words) { const m = /^\w+(?=$|\+?=|\[)/.exec(w.value); if (m) { if (!locals.has(spot.owner)) locals.set(spot.owner, new Set()); locals.get(spot.owner).add(m[0]); inner.add(m[0]); } else if (w.dynamic) inner.add('*'); }
        if (name === 'unset') for (const w of words) unsets.push({ re: new RegExp(`^${w.value.replace(/\W[\s\S]*$/, '')}$`), spot, from: '' });
        if (/^(?:read|mapfile|readarray|getopts|vared)$/.test(name) || name === 'printf' && words.some((w) => /^-v/.test(w.value))) for (const w of words) change(w.value.replace(/^-v|[[?][\s\S]*$/g, ''), spot);
        if (spot) unsure(c, name, words, spot);
        // 関数の名前が出てくる所。trap f EXIT は、呼び出しとして読んである
        if (!/^(?:trap|eval|type|echo|printf|which)$/.test(name) && !(/^(?:export|declare|typeset|unset|readonly)$/.test(name) && /f/i.test(flags))) for (const w of words) { said.add(w.value); if (/\s/.test(w.value) && !/^(?:log|info|warn|die|error|msg)/i.test(name)) said.add(w.value.trim().split(/\s/)[0]); }
        for (const a of [...c.node.assigns, ...words.filter((w) => w.assign || declares)]) for (const x of a.value.replace(/^\w+\+?=/, '').split(/[^\w.:-]+/)) said.add(x);
        for (const a of [...c.node.assigns, ...(declares ? words : words.filter((w) => w.assign))]) {
          const m = /^["']?(\w+)(\[[^\]]*\])?(\+?)=([\s\S]*)$/.exec(a.text);
          if (!m) continue;
          // T=… rm のように、コマンドの前に書いたものは、そのコマンドにだけ渡る
          const passing = c.node.assigns.includes(a) ? c.node.words.length > 0 : !declares;
          // 関数の外の local は、エラーになって、入らない
          const lost = name === 'local' && !passing && spot !== null && spot.owner.kind !== 'func';
          const temp = !lost && !m[2] && !m[3] && !ref && MADE.test(m[4]);
          // 空の値なら、rm は何も消さないので、mktemp の値と同じに扱う
          const blank = !lost && !m[2] && !ref && /^(?:""|'')?["']?$/.test(m[4]);
          // B=$T のように、そのまま渡すもの。渡す元も mktemp の値かを、あとで調べる
          const pass = !lost && !m[2] && !m[3] && !ref && /^"?\$(?:(\w+)|\{(\w+)\})"?$/.exec(m[4]);
          if (passing && (temp || blank || pass)) continue;
          if (!puts.has(m[1])) puts.set(m[1], []);
          puts.get(m[1]).push({ name: m[1], spot, value: m[4].replace(/["']/g, ''), odd: Boolean(passing || lost || m[2] || m[3] && m[4][0] !== '('), temp: Boolean(temp || blank || pass), from: pass ? pass[1] || pass[2] : '', local: own, decl: own && !passing });
        }
      }
      // declare -n R=T のあとの R=/srv/a は、T に入る。相手が決まらないものがあれば、どの変数も確かでない
      for (const r of refs) for (const p of puts.get(r) || []) { if (/[$`]/.test(p.value)) anyRef = true; else change(p.value, null); }
      if (counts) for (const list of puts.values()) for (const p of list) sums(p.value, p.spot);
      // if と else の両方で mktemp の値を入れていれば、その if のあとでは、必ず入っている
      for (const { node, spot, bodies } of forks) for (const [name, list] of puts) {
        // 分かれた先に、ほかの値を入れるものがあれば、それは、あとで別に調べる
        const sets = list.filter((p) => !p.odd);
        const has = (/** @type {number} */ k) => sets.some((p) => { for (let x = p.spot && p.spot.place; x; x = x.up) { if (x.box === node) return x.k === k; if (!x.sure) return false; } return false; });
        const full = bodies.map((b) => has(b.k));
        if (full.includes(true) && full.every((x, i) => x || bodies[i].ends)) list.push({ name, spot, value: '', temp: true, fork: true, from: '', local: sets.some((p) => p.local) });
      }
      for (const list of puts.values()) for (const p of list) { const s = p.spot; if (s && locals.has(s.owner) && locals.get(s.owner).has(p.name)) p.local = true; }
      if (veiled.size) for (const c of commands) { const s = spotOf(c); if (s && c.node.words[0] && veiled.has(c.node.words[0].value) && inShell(c)) wild.push(s); }
      // はじめは、どれも何をするか分からないとしておき、確かめたものから外す。ほかを外すと決まるものもあるので、もう一度見る
      wild.push(...unknown.map((x) => x.spot));
      let rest = unknown;
      for (let k = 0; k < 2; k++) {
        for (const list of [blurs, unsets]) for (const x of [...list]) {
          if (!x.from || !x.spot) continue;
          list.splice(list.indexOf(x), 1);
          /** @type {Set<string>} */
          const names = new Set();
          const known = isMade(x.from, x.spot, [], (p) => p.fork || !p.odd && /^\w*$/.test(p.value) && names.add(p.value));
          list.push(known ? { ...x, from: '', re: new RegExp(`^(?:${[...names].join('|')})$`) } : x);
        }
        rest = rest.filter((x) => {
          wild.splice(wild.indexOf(x.spot), 1);
          const safe = harmless(x);
          if (!safe) wild.push(x.spot);
          return !safe;
        });
      }
    }

    /** @param {string} name @param {FoundCommand} cmd */
    return (name, cmd) => {
      if (!/mktemp|=(?:""|'')?(?=[\s;&|)]|$)/.test(src)) return false;
      if (!puts) prepare();
      return isMade(name, spotOf(cmd), []);
    };

    // b の所で、変数の中身が必ず ok に合うものか。はじめは、mktemp の値（か、空）
    /** @param {string} name @param {Spot | null} b @param {string[]} seen @param {(p: Put) => any} [ok] @returns {boolean} */
    function isMade(name, b, seen, ok) {
      if (seen.includes(name) || seen.length > 3 || !b || left < 0) return false;
      const list = /** @type {Map<string, Put[]>} */ (puts).get(name);
      if (!list || anyRef || refs.has(name) || SELF.test(name) || zsh && ZSELF.has(name) || odd.has(name) || new RegExp(`\\$\\{(?:\\([^)]*\\))?${name}:{0,2}=|\\bcoproc\\s+${name.replace(/_PID$/, '')}\\b|\\{${name}\\}[<>]|\\$\\{(?:!|\\([^)]*P[^)]*\\))\\w+:{0,2}=`).test(src)) return false;
      const good = list.filter((p) => (ok ? ok(p) : p.temp) && (ok || !p.from || isMade(p.from, p.spot, [...seen, name])));
      // 消す所のすぐ前にあるものから調べる
      const far = (/** @type {Put} */ p) => (p.spot && p.spot.start < b.start ? b.start - p.spot.start : Infinity);
      // ほかの関数の local は、その関数と、そこから呼ぶものの中でだけ見える
      const hidden = (/** @type {Put} */ p) => p.decl && p.spot && !isLoose(b.owner) && !callers(b.owner).has(p.spot.owner);
      const bad = [...list.filter((p) => !good.includes(p) && !hidden(p)).map((p) => p.spot), ...(changed.get(name) || []), ...[...blurs, ...(ok || inner.has(name) || inner.has('*') ? unsets : [])].filter((x) => x.re.test(name)).map((x) => x.spot), ...wild];
      if (fixed.some((x) => x.name === name && (x.own ? bad.some((s) => !s || s.owner === x.spot.owner) : bad.length > 0 || good.some((p) => p.spot && p.spot.start > x.spot.start)))) return false;
      const again = good.filter((p) => p.spot && !p.odd).map((p) => /** @type {Spot} */ (p.spot));
      return [...good].sort((x, y) => (far(x) === far(y) ? 0 : far(x) - far(y))).some((p) => { const a = p.spot; return a !== null && done(a, b, p.local) && !bad.some((s) => between(s, a, b, again)); });
    }
  }

  /** @param {{ asts: ShellScript[], src: string, cron: any, commands: FoundCommand[], infoOf: (node: any) => CommandInfo, blocks?: { start: number, redir: ShellRedir }[], script?: boolean, zsh?: boolean, aliases?: Map<string, string> }} input @returns {Warning[]} */
  function check({ asts, src, cron, commands, infoOf, blocks = [], script = false, aliases, zsh = false }) {
    const out = [];
    /** @type {Set<string>} */
    const seen = new Set();
    // いま調べているコマンド
    /** @type {FoundCommand | null} */
    let now = null;
    const add = (level, node, message) => {
      const text = markOptions(message);
      // 引用符の中のコマンドは、位置が元の文字とずれるので、外側のコマンドの位置を使う
      let outer = now;
      while (outer && outer.detached && outer.parent) outer = outer.parent;
      if (now && now.detached) node = { start: outer.node.start, end: outer.node.end, detached: outer.detached };
      // 同じ注意は 1 回だけ出す。スクリプトの図では場所ごとに出す
      const key = script ? `${node.start} ${text}` : text;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ level, text, start: node.start, end: node.end, detached: Boolean(node.detached) });
    };
    // 丸ごと $(curl …) や <(curl …) の値か。パイプでほかのコマンドに通したものは除く
    /** @param {ShellWord} w */
    const fetched = (w) => {
      const parts = w.parts.length === 1 && w.parts[0].type === 'double' ? w.parts[0].parts : w.parts;
      const p = /** @type {any} */ (parts.length === 1 && parts[0]);
      if (!p || !(p.type === 'command' || (p.type === 'procsub' && p.dir === '<')) || !p.body || p.body.items.length !== 1) return false;
      const { cmds } = p.body.items[0].node;
      return Boolean(cmds) && cmds.length === 1 && cmds[0].type === 'simple' && /^(?:curl|wget)$/.test(infoOf(cmds[0]).name || '');
    };

    const split = shellSplit(asts, src);
    // > {a,b} は、書くファイルが 1 つに決まらないので、エラーになる
    /** @param {ShellRedir} r */
    const broken = (r) => {
      const op = `${r.fd === null ? '' : r.fd}${r.op}`;
      const t = r.target ? r.target.text : '';
      // 2>& a.txt
      if (r.broken === 1) { add('pitfall', r, `${C(op)} の後ろに書けるのは、番号か - だけです。ファイルの名前を書くと、エラーになります。${C(`${op.slice(0, -1)} ${t}`)} と書いてください`); return; }
      const tee = `tee ${/>>/.test(r.op) ? '-a ' : ''}${t}`;
      const way = r.op[0] === '<' ? `${C('cat')} でつないで渡してください` : r.fd !== null && r.fd !== 1 ? '書き込むファイルを 1 つにしてください' : `いくつものファイルに書くときは、${C(`${r.op[0] === '&' || r.op === '>&' ? '2>&1 ' : ''}| ${tee}`)} を使ってください`;
      add('pitfall', r, `${C(t)} は ${r.broken} つに広がりますが、${C(op)} の後ろに書けるファイルは 1 つだけなので、エラーになります。${way}`);
    };
    // > *.txt は、合うファイルの数で、することが変わる
    /** @param {ShellRedir} r */
    const wild = (r, /** @type {any} */ node = null) => {
      if (zsh || !r.target || r.broken) return;
      // sh では、> の後ろの * は広がらない
      if (r.literal) { add('pitfall', r, `sh では、${C(r.op)} の後ろの ${C(r.target.text)} はファイルの名前に広がりません。${r.op === '<' ? `${C(r.target.text)} という名前のファイルがないと、エラーになります` : `${C(r.target.text)} という名前のファイルに書き込みます`}。ファイルの名前をそのまま書いてください`); return; }
      if (!r.target.glob || r.target.brace || /^<</.test(r.op)) return;
      add('pitfall', r, `${C(r.target.text)} に合うファイルが 2 つ以上あると、エラーになり、${root.CommandExplain.early(node, r) ? `${root.CommandExplain.early(node, r)}だけを実行します` : '何も実行しません'}。${r.op === '<' ? '1 つもないときも、エラーになります' : `1 つもないと、${C(r.target.text)} という名前のファイルを作ります`}。ファイルの名前をそのまま書いてください`);
    };
    for (const b of blocks) if (b.redir.broken) broken(b.redir); else wild(b.redir);
    const isTemp = tempsOf(asts, commands, src);
    /** @type {any} */
    let kept = null;
    const values = () => kept || (kept = root.VarValues.of(asts, commands));
    // rm -rf $(echo /) の / のように、渡る言葉が分かるものの中から、re に合うもの
    const sent = (/** @type {any} */ w, /** @type {any} */ c, /** @type {RegExp} */ re) => (w.dynamic ? values().texts(w, c).map((/** @type {string} */ t) => t.replace(/\/{2,}/g, '/')).find((/** @type {string} */ t) => re.test(t)) : undefined);
    // 書き込む先がディスクなら、その名前
    const disk = (/** @type {any} */ w, /** @type {any} */ c, shown = w.text) => (DEVICE.test(w.value) ? shown : sent(w, c, DEVICE));

    for (const c of commands) {
      const { info, node } = c;
      now = c;
      for (const r of node.redirs) if (r.broken) broken(r);
      // docker run -p {80,443}:80 は、はじめの 1 つだけが -p の値になる。残りのせいでエラーになるときも、わけを伝える
      if (c.dead !== 'redir') {
        for (const o of info.opts) {
          const w = o.valueWord;
          if (!w || !w.from || !w.from.brace || o.attached) continue;
          // 同じ波括弧から広がった語を、中で動かすコマンドの分も合わせて、順に集める
          const flat = (/** @type {any} */ i) => [...i.items.map((/** @type {any} */ x) => (x.valueWord && !x.attached ? x.valueWord : x.word)), ...i.nested.flatMap((/** @type {any} */ n) => (n.type === 'command' ? flat(n.info) : []))];
          const same = [...new Set(flat(info).filter((x) => x && x.from === w.from))];
          const next = same.find((x) => x !== w);
          if (!next) continue;
          // 何度も書けるものだけ、それぞれに付ける書き方を伝える
          const many = /^(?:ports|volume)$/.test(o.opt.arg && o.opt.arg.kind || '') || /^(?:-[eHILRv]|--(?:env|exclude|include|header|regexp|expression))$/.test(o.key) && !/^(?:xargs|find)$/.test(info.name || '');
          const run = info.nested.some((n) => n.type === 'command' && n.info.nameWord === next);
          const each = info.name === 'find' && /^-i?(?:name|path)$/.test(o.key) && same.length < 5 && same.every((x) => !x.dynamic && !x.value.includes("'"))
            ? `。どれかに合うものを探すときは、${C(`\\( ${same.map((x) => `${o.name} '${x.value}'`).join(' -o ')} \\)`)} と書いてください`
            : many ? `。どれも ${C(o.name)} の値にするときは、${C(`${o.name}${/^--/.test(o.name) ? '=' : ''}${w.from.text}`)} と、間を空けずに書いてください` : '';
          add('pitfall', o.valueSpan, `${C(w.from.text)} はいくつかに広がりますが、${C(o.name)} の値になるのは、はじめの ${C(w.text)} だけです。${run ? `次の ${C(next.text)} は、動かすコマンドの名前として読まれます` : '残りは、別の引数になります'}${each}`);
        }
      }
      // timeout {5,10} ls は、10 がコマンドの名前になる
      if (c.dead !== 'redir') for (const o of info.operands) {
        const from = o.word.from;
        const run = from && from.brace && info.nested.find((n) => n.type === 'command' && n.info.nameWord && n.info.nameWord.from === from);
        const after = from && from.brace ? info.operands[info.operands.indexOf(o) + 1] : null;
        // 残りが、決まった役目のない引数や、別の役目の引数になるもの。cp {a,b} のように、2 つに別の役目があるのは、わざと書くことが多い
        const spare = after && after.word.from === from && o.role && !o.role.many && after.role && after.role !== o.role && (/^(?:su|sftp)$/.test(info.name || '') || /^(?:kubectl|oc)\b/.test(info.name || '') && !/^(?:path|remote)$/.test(after.role.kind) && !(o.role.name === '種類' && /\//.test(o.word.value))) && !root.CommandDict.failOf(info) ? after : null;
        const next = run ? run.info.nameWord : spare && spare.word;
        if (!next || info.opts.some((x) => x.valueWord && x.valueWord.from === from)) continue;
        const who = (/** @type {any} */ r) => (r ? r.name.replace(/([\w)])$/, '$1 ') : '引数');
        const use = run ? '動かすコマンドの名前として読まれます' : info.name === 'su' ? 'シェルに渡す引数になります' : `${who(after && after.role)}として読まれます`;
        add('pitfall', from, `${C(from.text)} はいくつかに広がりますが、${who(o.role)}になるのは、はじめの ${C(o.word.text)} だけです。次の ${C(next.text)} は、${use}`);
        break;
      }
      // 辞書に役目のない引数。使い道があるかもしれないので、確かめたもののほかは言い切らない
      const extra = c.dead || !info.spec || root.CommandDict.failOf(info) ? [] : root.CommandDict.extraArgs(info);
      if (extra.length) {
        const cmd = [info.name, ...info.path.map((/** @type {any} */ p) => p.name)].join(' ');
        const list = extra.map((o) => C(o.word.text));
        const from = extra[0].word.from;
        const wide = from && from.brace && !(info.nameWord && info.nameWord.from === from) ? `${C(from.text)} は、いくつかの引数に広がります。` : '';
        const some = `${wide}${list.slice(0, 3).join('、')}${list.length > 3 ? ` など ${list.length} 個` : ' '}`;
        const at = from || extra[0].word;
        // -- を忘れたもの。1.30 までの kubectl は、残りをコマンドとして動かす（ソースで確かめた）
        if (cmd === 'kubectl exec' && !info.nested.length) add('pitfall', at, `${some}の前に ${C('--')} がありません。古い版では、コンテナの中で動かすコマンドとして読まれ、1.31 からはエラーになります。${C('kubectl exec Pod -- コマンド')} の形で書いてください`);
        else if (EXTRA.test(cmd)) add('pitfall', at, `${some}は余分な引数で、無視されるか、エラーになります`);
        else add('pitfall', at, `${some}の使われ方は、このツールの辞書にありません。余分な引数として、無視されるか、エラーになることがあります`);
      }
      // {ls,cat} は、2 つを順に実行する書き方ではない
      const from = info.nameWord && info.nameWord.from;
      if (from && from.brace) {
        const same = info.items.filter((i) => i.type !== 'name').map((i) => i.word).filter((w) => w && w.from === from);
        if (same.length && same.every((w) => root.CommandDict.get(w.value))) add('pitfall', from, `${C(from.text)} は、それぞれを実行するのではなく、${C([info.nameWord, ...info.items.filter((i) => i.type !== 'name' && i.word).map((i) => i.word)].map((w) => w.text).join(' '))} という 1 つのコマンドになります`);
      }
      // 実行しても動かないものに、ほかの注意は要らない
      if (c.dead && !info.foreign) continue;
      const has = (...keys) => info.opts.some((o) => keys.some((k) => o.name === k || o.opt.names.includes(k)));
      const words = info.operands.map((o) => o.word);
      const sub = info.path.map((s) => s.name).join(' ');
      const name = info.name;
      // 辞書ではサブコマンドを引数として書いているコマンドの、はじめの引数
      const verb = words[0] ? words[0].value : '';
      // 使い方や版を表示するだけのときは、何も起きない
      if (info.items.some((i) => i.type === 'unknown' && /^--(?:help|version)$/.test(i.name))) continue;
      // xargs sudo rm のように、間に sudo などがあっても、xargs や find から呼ばれたものとして見る
      let caller = c.parent;
      while (caller && caller.parent && /^(?:sudo|doas|env|nice|ionice|nohup|time|command|busybox)$/.test(caller.info.name || '')) caller = caller.parent;
      const viaXargs = caller && caller.info.name === 'xargs';

      // mktemp で作った一時的な場所を消すのは、後始末なので、注意しない
      const cleanup = words.length && words.every((w) => { const v = /^"?\$(?:(\w+)|\{(\w+)(?::?\?[^{}$`]*)?\})"?$/.exec(w.text); return v && isTemp(v[1] || v[2], c); });
      // S3 の場所では、* を使えない（AWS CLI の説明書に書いてある）
      if (name === 'aws' && /^s3 (?:ls|cp|mv|rm|sync)$/.test(sub)) for (const w of words) if (/^s3:\/\/.*[*?[]/.test(w.value) && !w.dynamic) {
        add('pitfall', w, `S3 の場所に書いた *、?、[ ] は、名前の一部として読まれ、いろいろな名前に合う印にはなりません。${sub === 's3 ls' ? `${C(w.value.replace(/[*?[].*$/, ''))} とだけ書くと、それで始まるものが出ます` : `名前で選ぶときは、フォルダを書いて、${sub === 's3 sync' ? '' : `${C('--recursive')} と、`}${C("--exclude '*' --include '形'")} を付けてください`}`);
      }
      if (name === 'rm' && !cleanup) {
        const before = out.filter((w) => w.level === 'danger').length;
        const deep = has('-r') || words.some((w) => sent(w, c, /^-[a-zA-Z]*[rR]/));
        const system = (/** @type {any} */ w, /** @type {string} */ t, v = t) => add('danger', w, `${C(t)} は、システムが使っている大事な場所です。中身ごと消すと、${/^\/(?:home|opt|srv)\b/.test(v) ? 'ほかの人のファイルや、あとから入れたものも、すべてなくなります' : 'マシンが動かなくなります'}${v === '/' && !has('--no-preserve-root') ? '（GNU の rm は、/ だけは --no-preserve-root を付けないと消しません）' : ''}`);
        for (const w of words) {
          const t = w.text;
          if (deep && SYSTEM.test(w.value) && !w.dynamic) system(w, t, w.value);
          else if (deep && HOME.test(t)) add('danger', w, 'ホームディレクトリを中身ごと消します。自分のファイルがすべてなくなります');
          else if (deep && /^"?\$\{?[A-Za-z_]\w*\}?"?\/["*]*/.test(t) && !/:\?/.test(t)) add('danger', w, `変数が空だと、${C(t)} は / から始まる場所になり、関係のないファイルまで消します。${C('${変数:?}')} と書くと、空のときに止まります`);
          else if (deep && /^(?:\.|\.\/|\*|\.\/\*)$/.test(w.value) && !w.quoted && (w.glob || !/\*/.test(w.value))) add('danger', w, '今いるディレクトリの中身をすべて消します。先に pwd と ls で、場所と中身を確かめてください');
          else if (deep && w.dynamic) {
            const own = sent(w, c, SYSTEM);
            if (own) system(w, own); else if (sent(w, c, HOME)) add('danger', w, 'ホームディレクトリを中身ごと消します。自分のファイルがすべてなくなります');
          }
        }
        const pure = words.filter((w) => w.value !== '{}');
        if (out.filter((w) => w.level === 'danger').length === before) {
          if (deep) add('danger', node, `ディレクトリを中身ごと消します。ごみ箱には入らず、元に戻せません${pure.length ? '。先に ls で、消えるものを確かめてください' : ''}`);
          else if (viaXargs || (caller && caller.info.name === 'find')) add('danger', node, 'まとめて消します。元に戻せません。先に rm を ls に変えて、対象を確かめてください');
          else add('caution', node, '消したファイルはごみ箱に入らず、元に戻せません');
        }
      }

      // [::1] のように、[ ] で囲んだ IPv6 のアドレス
      if (info.spec && info.spec.cat === 'net' || node.words.some((w) => w.v6)) {
        // [ ] を外さずに、マシンの名前として探すもの（動かして確かめた）
        const plain = /^(?:ssh|dig|host|nslookup|ping|nc|ncat|traceroute|telnet)$/.test(name || '') ? (name === 'ssh' ? words.slice(0, 1) : words) : [];
        for (const w of new Set([...node.words.filter((x) => x.v6), ...words])) {
          const six = root.CommandValues.sixIn(w.value);
          if (!six || w.dynamic) continue;
          const first = zsh && w.v6 ? `zsh では、${C('[ ]')} がファイルの名前の型として読まれ、合うファイルがないと、エラーになって実行されません。` : '';
          const port = (/^:(\d+)$/.exec(six.rest) || [])[1];
          const bare = plain.includes(w) && (!six.rest || port) && !/:/.test(six.lead) && (name !== 'dig' || six.lead === '@');
          const role = info.operands.find((o) => o.word === w)?.role;
          // 聞く相手のポートは、host と nslookup ではオプションで書く
          const ask = port && words[1] === w && !words[0].dynamic ? { host: `host -p ${port} `, nslookup: `nslookup -port=${port} ` }[/** @type {'host'} */ (name)] : '';
          const to = ask ? `${ask}${words[0].text} ${six.addr}` : `${port && /^(?:ssh|dig)$/.test(name || '') ? `-p ${port} ` : ''}${six.lead}${six.addr}${port && /^(?:nc|ncat|telnet)$/.test(name || '') ? ` ${port}` : ''}`;
          // echo のように、つながないコマンドでは、正しくないアドレスでも困らない
          if (!six.ok) { if (info.spec && info.spec.cat === 'net' || role && /^(?:url|host|remote)$/.test(role.kind)) add('pitfall', w, `${C(six.addr)} は、IPv6 のアドレスとして正しくありません`); }
          else if (bare) add('pitfall', w, `${first}${first ? `引用符で囲んでも、${C(name)} は` : `${C(name)} は、IPv6 のアドレスを ${C('[ ]')} で囲むと、`}マシンの名前として探すので、見つからずにエラーになります。${C(to)} と書いてください${port && !ask && !/^(?:ssh|dig|nc|ncat|telnet)$/.test(name || '') ? `。${/^(?:host|nslookup)$/.test(name || '') ? `ここは調べるアドレスなので、ポートは書けません。聞く相手のポートは、${C(name === 'host' ? `-p ${port}` : `-port=${port}`)} と書きます` : 'ポートは書けません'}` : ''}`);
          else if (first) add('pitfall', w, `${first}${C(`'${w.text}'`)} と、引用符で囲んでください`);
        }
      }
      // scp a ssh://host/b は、ssh という名前のマシンとして読まれる
      if (/^(?:ssh|scp|sftp)$/.test(name || '')) {
        for (const w of name === 'scp' ? words : words.slice(0, 1)) {
          const m = /^(ssh|scp|sftp):\/\//.exec(w.value);
          if (m && m[1] !== name) add('pitfall', w, `${C(name)} では、${C(`${m[1]}://`)} の書き方は使えません。${name === 'ssh' ? '丸ごと、マシンの名前として扱われます' : `${C(m[1])} という名前のマシンにつなごうとします`}。${C(`${name}://`)} と書いてください`);
        }
      }

      // time はシェルの機能なので、-o などは使えない
      if (node.pipeline && node.pipeline.timed && !node.pipeIndex && info.nameWord && /^-[a-zA-Z-]/.test(info.nameWord.value)) add('pitfall', info.nameWord, `time はシェルの機能なので、${C(info.nameWord.text)} はオプションではなく、コマンドの名前として読まれます。${C('/usr/bin/time')} と書くと、${C('-o')} や ${C('-v')} などが使えます`);
      if (name === 'less' && has('-o', '-O') && info.operands.length) add('pitfall', node, `${C('-o')} はパイプで受け取ったときだけ効きます。ファイルを見るときは、何も書き込まれません`);

      // ls --all=x のように、値を取らないオプションに値を付けたもの
      for (const o of info.opts) if (o.extraValue !== undefined) add('pitfall', { start: o.start, end: o.word.end }, `${C(o.name)} は値を取らないオプションです。${C(`=${o.extraValue}`)} を付けると、エラーになることがあります`);
      if (name === 'lslogins' && /^-u\d/.test((node.words.find((/** @type {any} */ w) => /^-u\d/.test(w.value)) || { value: '' }).value)) add('pitfall', node, `${C('-u')} は値を取らないので、番号を続けて書くとエラーになります。1 人だけ調べるなら、${C('lslogins 1000')} のように、名前か番号だけを書きます`);
      if (name === 'unshare') { const w = node.words.find((/** @type {any} */ y) => /^-[mnpuiCU]\//.test(y.value)); if (w) add('pitfall', w, `${C(w.value.slice(0, 2))} には、空白を空けずに場所を書いても渡せず、エラーになります。場所を渡すなら、${C(`--${{ m: 'mount', n: 'net', p: 'pid', u: 'uts', i: 'ipc', C: 'cgroup', U: 'user' }[w.value[1]]}=${w.value.slice(2)}`)} と書きます`); }
      if (name === 'tmux' && /^kill-(?:server|session)$/.test(sub) && !has('-C')) add('caution', node, `${sub === 'kill-server' ? 'すべてのセッション' : has('-a') ? 'ほかのすべてのセッション' : 'そのセッション'}で動いているコマンドも、途中で終わります。${C('tmux ls')} で、動いているセッションを先に確かめてください`);
      if (name === 'ipcrm' && has('-a') && words.length) add('pitfall', words[0], `${C('-a')} のあとの種類は、空白を空けずに ${C(`-a${words[0].value}`)} と書きます。空けると、エラーになります`);

      // sudo や xargs のあと、bash -c の中などに書いた、登録したエイリアス
      const word = info.nameWord;
      if (aliases && word && !(c.parent && c.parent.info.alias) && !info.alias && !info.spec && !info.func && !word.quoted && aliases.has(word.value)) add('pitfall', node, `登録したエイリアス ${C(word.value)} は、ここでは動きません。sudo や xargs のあと、${C('bash -c')} の中などでは置き換わらないので、${C(/** @type {string} */ (aliases.get(word.value)).trim())} と直接書いてください`);

      // はじめから付いていることの多い別名。この入力の中で付けたものなら、何も言わない
      if ((name === 'll' || name === 'la') && !info.func && !commands.some((x) => x.info.name === 'alias' && x.info.operands.some((o) => o.word.value.startsWith(`${name}=`)))) add('pitfall', node, `${C(name)} は ${C(name === 'll' ? 'ls -l' : 'ls -A')} などの別名なので、シェルスクリプトの中や sudo のあとでは動きません。${C(name === 'll' ? 'ls -l' : 'ls -A')} と書いてください${name === 'll' ? `（Ubuntu では ${C('ls -alF')} の別名で、隠しファイルも出ます）` : ''}`);

      if (name === 'find') {
        const i = info.opts.findIndex((o) => o.key === '-delete');
        if (i >= 0) {
          // -o や ) より後ろは、別の条件
          const all = info.items.slice(info.items.indexOf(info.opts[i]) + 1);
          const stop = all.findIndex((/** @type {any} */ x) => x.type === 'findsym' && /^(?:\)|,)$/.test(x.word.value) || /^-or?$/.test(x.key || ''));
          const after = (stop < 0 ? all : all.slice(0, stop)).filter((/** @type {any} */ x) => x.type === 'opt').find((/** @type {any} */ o) => /^-(?:i?name|type|[mca]?(?:time|min)|size|i?path|i?regex|user|group|perm|newer|empty)$/.test(o.key));
          const before = info.opts.slice(0, i).some((o) => /^-(?:i?name|type|[mca](?:time|min)|size|i?path|i?regex|user|group|perm|newer|empty|nouser|links|samefile)$/.test(o.key));
          if (after) add('danger', info.opts[i], `-delete より後ろの条件（${C(after.name)}）は、消したあとに調べるので効きません。-delete は最後に書いてください`);
          else if (!before) add('danger', info.opts[i], '条件がないので、中身をすべて消します');
          else add('danger', info.opts[i], '見つけたものを消します。元に戻せません。先に -delete を外して、対象を確かめてください');
        }
        for (const o of info.opts) {
          if (/^-i?name$|^-i?path$/.test(o.key) && o.valueWord && o.valueWord.glob) add('pitfall', o.valueSpan, `パターンを引用符で囲んでいないので、今いるディレクトリに合うファイルがあると、find に渡る前に置き換わります。${C(`${o.name} '${o.value}'`)} と書いてください`);
          if (o.noEnd) add('pitfall', o, `${C(o.name)} の終わりがありません。${C('\\;')} か ${C('{} +')} で終えてください`);
          if (/^-(?:mtime|atime|ctime|size)$/.test(o.key) && o.key === '-size' && /^-1[kMG]$/.test(o.value || '')) add('pitfall', o, `大きさは単位に切り上げてから比べるので、${C(`-size ${o.value}`)} は空のファイルだけに合います。小さいファイルを探すなら、${C('-size -1048576c')} のようにバイトで書いてください`);
        }
      }

      if (name === 'dd') {
        const of = info.opts.find((o) => o.key === 'of');
        const to = of && disk(root.VarValues.optWord(of), c, of.valueText);
        if (of && to) add('danger', of, `ディスク ${C(to)} に直接書き込みます。中のデータはすべて失われます。lsblk で、相手が正しいか確かめてください`);
      }
      if ((name === 'cp' && words.length > 1) || name === 'tee') {
        for (const w of name === 'cp' ? words.slice(-1) : words) { const to = disk(w, c); if (to) add('danger', w, `ディスク ${C(to)} に直接書き込みます。中のデータは失われます。lsblk で、相手が正しいか確かめてください`); }
      }
      // tar -cf /dev/sda や curl -o /dev/sda のように、オプションの値で渡すもの
      const feeds = /^(?:bsd|g)?tar$/.test(name || '') && has('-c', '-r', '-u') ? '-f' : name === 'curl' || name === 'sort' ? '-o' : name === 'wget' ? '-O' : '';
      if (feeds) for (const o of info.opts) if (o.key === feeds && o.valueWord) { const to = disk(root.VarValues.optWord(o), c, o.valueText); if (to) add('danger', o, `ディスク ${C(to)} に直接書き込みます。中のデータは失われます。lsblk で、相手が正しいか確かめてください`); }
      if (name === 'uniq' && info.operands[1]) { const w = info.operands[1].word; const to = disk(w, c); if (to) add('danger', w, `ディスク ${C(to)} に直接書き込みます。中のデータは失われます。lsblk で、相手が正しいか確かめてください`); }
      if (name === 'mv' && words.length > 1 && disk(words[words.length - 1], c)) add('danger', words[words.length - 1], `ディスクに書き込むのではなく、ディスクを使うための特別なファイル ${C(disk(words[words.length - 1], c) || '')} が、普通のファイルに置き換わります`);
      if (name === 'mv' && words.length === 2 && words[1].value === '/dev/null') add('danger', words[1], `捨てるつもりなら rm を使ってください。root で動かすと、${C('/dev/null')} が普通のファイルに置き換わり、出力を捨てる先として使えなくなります`);
      if (/^mkfs(?:\.|$)|^(?:mkswap|mke2fs|blkdiscard)$/.test(name || '') && !has('-n') && !(name === 'mkfs.xfs' && has('-N')) && !(name === 'mkswap' && info.operands.length && info.operands.every((o) => o.word && !o.word.dynamic && !/^\/dev\//.test(o.word.value)))) add('danger', node, 'ディスクの中のデータはすべて失われます。lsblk で、相手が正しいか確かめてください');
      if (name === 'hdparm' && has('--security-erase', '--security-erase-enhanced')) add('danger', node, 'ディスクの中のデータはすべて失われます。lsblk で、相手が正しいか確かめてください');
      if (name === 'wipefs' && has('-a') && !has('-n')) add('danger', node, 'ファイルシステムの種類を示す情報が消えて、中のデータを読めなくなります。lsblk で、相手が正しいか確かめてください');
      if (name === 'parted' && words.some((w) => /^(?:mklabel|mktable)$/.test(w.value))) add('danger', node, 'ディスクのパーティションの一覧を新しく作り直すので、中のデータを読めなくなります。lsblk で、相手が正しいか確かめてください');
      if (name === 'sgdisk' && has('-Z', '-z', '-o')) add('danger', node, 'パーティションの情報が消えて、中のデータを読めなくなります。lsblk で、相手が正しいか確かめてください');
      if (name === 'pvremove' && !has('-t')) add('danger', node, 'LVM の情報（ラベル）が消えます。中のデータを使っていないか、先に pvs で確かめてください');
      if (/^(?:lvreduce|vgremove)$/.test(name || '') && !has('-t')) add('danger', node, name === 'vgremove' ? 'ボリュームグループの中の論理ボリュームと、中のデータは元に戻せません' : `小さくした分のデータは元に戻せません。${has('-r') ? '' : '先に中のファイルシステムを小さくするか、-r を付けてください。'}先にバックアップを取ってください`);
      if (name === 'xfs_repair' && has('-L')) add('danger', node, '変更の記録を捨てるので、書きかけのデータが失われます。ほかの方法で直らないときだけ使ってください');
      if (name === 'deluser' && has('--remove-all-files')) add('danger', node, 'ホームディレクトリの外も含めて、そのユーザーのファイルをすべて消します。元に戻せません');
      if (name === 'rmmod' && has('-f')) add('danger', node, '使われているカーネルモジュールを無理に外すと、マシンが止まることがあります');
      if (name === 'xhost' && words.some((w) => w.value === '+')) add('danger', node, 'ネットワークの先からも、画面やキーの入力を見られるようになります');
      if (name === 'virsh' && words[0] && words[0].value === 'undefine' && (has('--remove-all-storage', '--storage') || words.length > 2)) add('danger', node, '仮想マシンの設定だけでなく、ディスクも中身ごと消します。元に戻せません。先に virsh domblklist で、消えるディスクを確かめてください');
      if (name === 'virsh' && words[0] && words[0].value === 'destroy' && !has('--graceful')) add('caution', node, '電源を抜くのと同じ止め方なので、書きかけのデータが失われることがあります。普段は virsh shutdown を使ってください');
      if (name === 'shred') add('danger', node, '中身を上書きするので、元に戻せません');
      if (name === 'fdisk' && !has('-l', '-x', '-s') && words.length) add('caution', node, 'パーティションを変えると、中のデータを失うことがあります');
      if (name === 'truncate') add('caution', node, '縮めた分の中身は元に戻せません');

      if ((name === 'chmod' || name === 'chown') && has('-R')) {
        const t = info.operands.filter((o) => o.role && o.role.name === '対象').find((o) => (o.word.dynamic ? sent(o.word, c, SYSTEM) : SYSTEM.test(o.word.value)));
        const own = t && (sent(t.word, c, SYSTEM) || t.word.value);
        if (t && own) add('danger', t, `${C(t.word.dynamic ? own : t.word.text)} の中身すべての${name === 'chmod' ? '権限' : '所有者'}が変わ${/^\/(?:home|opt|srv)\b/.test(own) ? 'ります' : 'り、マシンが動かなくなることがあります'}。元の状態には、簡単には戻せません`);
      }
      if (name === 'chmod') {
        const s = info.operands.find((o) => o.role && o.role.name === '権限');
        if (s && (/^0?[4-7][0-7]{3}$/.test(s.word.value) || /(?:^|,)(?:[ugoa]*[ua][ugoa]*|)[+=][rwxXt]*s/.test(s.word.value))) add('caution', s, `setuid を付けると、誰が動かしても、所有者の権限で動きます。所有者が root のプログラムに付けると、誰でも管理者の権限で動かせます`);
        const m = info.operands.find((o) => o.role && o.role.name === '権限');
        if (m && /^0?[0-7]?777$|^(?:a|ugo)?[+=]rwx$/.test(m.word.value)) add('caution', m, 'このマシンを使うほかの人も、読んだり、書き換えたり、実行したりできるようになります。自分だけなら 700、ほかの人は読むだけなら 755 のように、必要な分だけ付けるほうが安全です');
        else if (m && (/^0?[0-3]?[0-7][0-7][2367]$/.test(m.word.value) ? !/^0?1/.test(m.word.value.padStart(4, '0')) : /(?:^|,)(?:[ugoa]*[oa][ugoa]*)?[+=][rwxXst]*w/.test(m.word.value) && !/^\+/.test(m.word.value))) add('caution', m, 'このマシンを使うほかの人も、書き換えられるようになります。グループの人だけでよければ、g+w のように書けます');
      }

      if (name === 'git') {
        const h = (k) => has(k);
        const lose = `作業中の変更（コミットしていないもの）が消えて、元に戻せません。先に ${C('git diff')} で消えるものを確かめるか、${C('git stash')} で退避してください`;
        if (sub === 'reset' && h('--hard')) add('danger', node, lose);
        if (sub === 'clean' && (h('-f') || h('-i')) && !h('-n')) add('danger', node, 'git add したことのないファイルを消します。元に戻せません。先に -n を付けて、消えるものを確かめてください');
        const refs = sub === 'push' ? words.slice(1).filter((w) => !w.dynamic) : [];
        if (sub === 'push' && !h('-n') && (h('-d') || refs.some((w) => /^\+?:./.test(w.value)))) add('caution', node, 'リモートのブランチが消えます。ほかの人が使っていないか確かめてください');
        if (sub === 'push' && (h('-f') || refs.some((w) => /^\+[^:]/.test(w.value)))) add('danger', node, 'リモートの履歴を置き換えます。ほかの人のコミットが消えることがあります。--force-with-lease のほうが安全です');
        if (sub === 'push' && h('--mirror')) add('danger', node, '手元にないブランチやタグはリモートから消えます');
        if (sub === 'branch' && h('-D')) add('caution', node, `マージしていないコミットがあっても、ブランチを消します。${C('-d')} なら、マージしていないときに止まります`);
        if (sub === 'restore' && (!h('-S') || h('-W')) && !h('-p')) add('danger', node, lose);
        if (sub === 'checkout' && (info.afterDash !== null || (words[0] && words[0].value === '.') || h('-f'))) add('danger', node, lose);
        if (sub === 'stash drop' || sub === 'stash clear') add('caution', node, 'スタッシュに退避した変更は元に戻しにくくなります');
      }

      if (name === 'docker-compose' && sub === 'down' && has('-v')) add('danger', node, 'ボリュームの中のデータ（データベースの中身など）も消えて、元に戻せません');
      if (name === 'lvremove' && !has('-t')) add('danger', node, '領域の中のデータは元に戻せません');
      if (name === 'pvcreate' && !has('-t')) add('danger', node, 'ディスクに入っているデータが使えなくなります。機器の名前が合っているか確かめてください');
      if (name === 'mdadm' && has('-C')) add('danger', node, 'ディスクに入っているデータが使えなくなります。機器の名前が合っているか確かめてください');
      if (name === 'cryptsetup' && words[0] && words[0].value === 'luksFormat') add('danger', node, '入っているデータが消えて、元に戻せません。機器の名前が合っているか確かめてください');
      if (name === 'zpool' && /^(?:create|add|attach|replace)$/.test(sub) && !has('-n')) add('danger', node, 'ディスクに入っているデータが使えなくなります。機器の名前が合っているか確かめてください');
      if (name === 'zpool' && sub === 'destroy') add('danger', node, 'プールの中のデータ（領域とスナップショットのすべて）が消えます。名前が合っているか、先に zfs list で確かめてください');
      if (name === 'zfs' && sub === 'destroy' && !has('-n')) add('danger', node, `中のデータは元に戻せません。先に ${C('-nv')} を付けて、消えるものを確かめてください`);
      if (name === 'zfs' && sub === 'rollback') add('danger', node, 'スナップショットを取ったあとの変更は、すべて消えて、元に戻せません');
      if (name === 'zfs' && sub === 'receive' && has('-F') && !has('-n')) add('danger', node, '受け取る側だけにある変更やスナップショットは消えます');
      if (name === 'borg' && /^(?:delete|prune)$/.test(sub) && !has('-n')) add('danger', node, `消したバックアップは元に戻せません。先に ${C('--dry-run --list')} を付けて、消えるものを確かめてください`);
      if (name === 'dotnet' && sub === 'ef' && words[0] && words[0].value === 'database' && words[1] && words[1].value === 'drop') add('danger', node, 'データベースのデータは元に戻せません。先にバックアップがあるか確かめてください');
      if (name === 'resize2fs' && has('-M')) add('caution', node, 'マウントを外してから進めてください。小さくする前に、バックアップを取ってください');
      if (name === 'keytool' && has('-storepass')) add('caution', node, 'パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります');
      if (name === 'sshpass' && has('-p')) add('caution', node, 'パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります。鍵を使うほうが安全です');
      if (name === 'nmap' && !has('--iflist', '-sL', '--script-updatedb') || name === 'ab' || name === 'iperf3' && !has('-s')) add('caution', node, '許可のない相手に使うと、攻撃とみなされることがあります。自分のマシンか、許可をもらった相手だけに使ってください');
      if (name === 'gpasswd' && has('-M')) add('caution', node, '書いていないユーザーはグループから外れます');
      if (name === 'sysctl' && words.some((w) => /=/.test(w.value))) add('caution', node, `再起動すると元に戻ります。残すには ${C('/etc/sysctl.d/')} のファイルに書きます`);
      if (name === 'docker') {
        if (/^(?:system|volume|image|container|network) prune$/.test(sub)) {
          const vol = has('--volumes') || sub === 'volume prune';
          const image = has('-a') ? 'どのコンテナも使っていないイメージのすべて' : '名前のないイメージ';
          const gone = { system: `止まっているコンテナ、使っていないネットワーク、${image}`, container: '止まっているコンテナ', image, network: '使っていないネットワーク', volume: '使っていないボリューム' }[/** @type {'system'} */ (sub.split(' ')[0])];
          const lost = vol ? 'ボリュームの中のデータ（データベースの中身など）は元に戻せません' : /^(?:system|container)/.test(sub) ? 'コンテナの中に書いたデータは元に戻せません' : /^image/.test(sub) ? 'イメージは、もう一度使うときに、取ってくるか作り直すことになります' : '';
          const look = { system: 'docker ps -a', container: 'docker ps -a', image: 'docker images', network: 'docker network ls', volume: 'docker volume ls' }[/** @type {'system'} */ (sub.split(' ')[0])];
          add(vol ? 'danger' : 'caution', node, `${gone}${vol && sub !== 'volume prune' ? 'と、使っていないボリューム' : ''}が消えます。${lost ? `${lost}。` : ''}先に ${C(look)} で確かめてください`);
        }
        if (sub === 'volume rm') add('danger', node, 'ボリュームの中のデータは元に戻せません');
        if (sub === 'compose down' && has('-v')) add('danger', node, 'ボリュームの中のデータ（データベースの中身など）も消えて、元に戻せません');
        if (/run$/.test(sub) && has('--privileged')) add('caution', node, 'コンテナから、ホストのほとんどすべてを操作できるようになります');
      }

      if (name === 'redis-cli' || name === 'valkey-cli') {
        const cmd = words[0] ? words[0].value.toUpperCase() : '';
        if (cmd === 'FLUSHALL' || cmd === 'FLUSHDB') add('danger', words[0], `${cmd === 'FLUSHALL' ? 'すべてのデータベース' : 'つないだデータベース'}のキーがすべて消えます。元に戻せません`);
        if (cmd === 'KEYS') add('caution', words[0], `キーが多いと、調べ終わるまで、サーバーがほかの処理を受け付けなくなります。--scan のほうが安全です`);
        if (has('-a')) add('caution', node, `パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります。環境変数 REDISCLI_AUTH${name === 'valkey-cli' ? '（新しい版では VALKEYCLI_AUTH）' : ''} で渡すほうが安全です`);
      }
      /** @type {[Span, string][]} */
      const sqls = name === 'mysql' || name === 'psql' ? info.opts.filter((o) => (o.key === '-e' || o.key === '-c') && o.value).map((o) => [o, o.value]) : name === 'sqlite3' && !has('-readonly') ? words.slice(1).map((w) => [w, w.value]) : [];
      if (name === 'sqlite3' && has('-readonly') && words[1] && /^\s*(?:insert|update|delete|drop|create|alter|replace)\b/i.test(words[1].value)) add('pitfall', words[1], '読むだけの形（-readonly）で開いているので、書き込む SQL は失敗します');
      const doc = /^(?:mysql|psql|sqlite3|sqlplus)$/.test(name) && !sqls.length && root.ShellParse.docOf(node);
      if (doc) sqls.push([doc.body, doc.body.text]);
      for (const [place, sql] of sqls) {
        for (const part of root.CommandEffect.sqlParts(sql, name === 'mysql')) {
          const m = /^(drop\s+(?:database|schema|table)|truncate)\b/i.exec(part);
          if (m) add('danger', place, `${C(m[1].replace(/\s+/g, ' ').toUpperCase())} で消したデータは元に戻せません。先に、バックアップがあるかを確かめてください`);
          else if (/^(?:delete|update)\b/i.test(part) && !/\bwhere\b|\blimit\b/i.test(part)) add('danger', place, /^delete/i.test(part) ? 'WHERE がないので、テーブルのすべての行が消えます。先に同じ条件の SELECT で、対象の行を確かめてください' : 'WHERE がないので、テーブルのすべての行が書き換わります。先に同じ条件の SELECT で、対象の行を確かめてください');
        }
      }
      if (name === 'mongosh') {
        for (const o of info.opts.filter((q) => q.key === '--eval' && q.value)) {
          if (/\b(?:dropDatabase|drop)\s*\(/.test(o.value)) add('danger', o, '消したデータは元に戻せません。先に、バックアップがあるかを確かめてください');
          else if (/\b(?:deleteMany|remove|updateMany)\s*\(\s*\{\s*\}/.test(o.value)) add('danger', o, `条件がないので、コレクションのすべてのデータが${/updateMany/.test(o.value) ? '書き換わります' : '消えます'}。先に find で、対象のデータを確かめてください`);
        }
      }
      if (name === 'dropdb' || (name === 'mysqladmin' && info.spec.steps(words.map((w) => w.value)).includes('drop'))) add('danger', node, 'データベースのデータは元に戻せません。先にバックアップがあるか確かめてください');
      if (name === 'pg_restore' && has('-c') && has('-d')) add('danger', node, '今あるテーブルなどを消してから戻します。接続先が合っているか確かめてください');
      if (/^mongo(?:restore|import)$/.test(name || '') && has('--drop') && !has('--dryRun')) add('danger', node, `今あるコレクションを消してから${name === 'mongoimport' ? '入れます' : '戻します'}。接続先が合っているか確かめてください`);
      if (name === 'sqlplus' && words[0] && /^[^/@]+\/[^@]/.test(words[0].value)) add('caution', words[0], `パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります。${C(words[0].value.replace(/\/[^@]*/, ''))} のように省くと、聞いてくれます`);
      if (/^(?:mongosh|mongodump|mongorestore|mongoexport|mongoimport|psql|pg_dump|pg_restore)$/.test(name || '') && [...words.map((w) => w.value), ...info.opts.map((o) => o.value)].some((v) => /^(?:mongodb(?:\+srv)?|postgres(?:ql)?):\/\/[^/@\s:]+:[^/@\s]+@/.test(v || ''))) add('caution', node, '接続先の URL にパスワードを書くと、履歴に残り、同じマシンのほかの人から見えることがあります');

      if (name === 'kubectl') {
        if (sub === 'delete' && !has('--dry-run')) add(has('--all') || words.some((w) => /^(?:ns|namespaces?|pvc|persistentvolumeclaims?|pv)(?:\/|$)/.test(w.value)) ? 'danger' : 'caution', node, has('--all') ? 'その種類のものがすべて消えます' : words.some((w) => /^(?:ns|namespaces?)(?:\/|$)/.test(w.value)) ? '名前空間の中のものがすべて消えて、元に戻せません' : words.some((w) => /^(?:pvc|persistentvolumeclaims?|pv)(?:\/|$)/.test(w.value)) ? '保存しているデータも消えることがあります' : `接続先が合っているか、先に ${C('kubectl config current-context')} で確かめてください`);
        if (sub === 'config view' && has('--raw')) add('caution', node, '隠してある証明書やパスワードがそのまま表示されます。ほかの人に渡さないでください');
      }
      if (name === 'kubectl' && sub === 'drain' && !has('--dry-run')) add('caution', node, 'そのマシンで動いている Pod がすべて止まります。ほかのマシンに空きがあるか確かめてください');
      if (name === 'aws') {
        // 辞書にない操作では、オプションも引数として読むので、書いた語を見る
        const dry = node.words.some((w) => w.value === '--dry-run');
        if (/^s3 (?:rm|mv|sync)$/.test(sub) && !has('--dryrun') && (has('--recursive') || has('--delete'))) add(sub === 's3 rm' ? 'danger' : 'caution', node, `${sub === 's3 rm' ? '中のファイルがすべて消えます' : sub === 's3 sync' ? '元にないファイルは先から消えます' : '元のファイルは消えます'}。先に ${C('--dryrun')} を付けて、何が起きるか確かめてください`);
        if (sub === 's3 rb' && has('--force')) add('danger', node, 'バケットの中のファイルもすべて消えます');
        if (sub === 'ec2 stop-instances' && !dry) add('caution', node, '止めている間は使えません。起動し直すと、公開の IP アドレスが変わることがあり、一時的なディスク（インスタンスストア）の中身は消えます');
        if (sub === 'ec2 terminate-instances' && !dry) add('danger', node, '仮想マシン（インスタンス）は元に戻せません。止めるだけなら stop-instances を使います');
        if (/^s3 (?:cp|mv|sync)$/.test(sub) && info.opts.some((o) => o.key === '--acl' && /^public-/.test(o.value || ''))) add('danger', node, 'インターネットの誰からでも読めるようになります');
      }
      if (name === 'terraform' || name === 'tofu') {
        if (sub === 'destroy' || (sub === 'apply' && has('-destroy'))) add('danger', node, `作ったものがすべて消えます。先に ${C('terraform plan -destroy')} で、何が消えるか確かめてください`);
        else if (sub === 'apply' && has('-auto-approve')) add('caution', node, '確かめる所がないので、思わぬものが消えたり作り直されたりしても止められません。先に plan の結果を確かめてください');
      }
      if (name === 'helm' && sub === 'uninstall' && !has('--dry-run')) add('caution', node, 'アプリが止まります。データが消えることもあります');
      if (name === 'gh' && sub === 'repo delete') add('danger', node, '課題やプルリクエストも一緒に消えます');
      if (name === 'badblocks' && has('-w')) add('danger', node, 'ディスクの中のデータはすべて失われます');
      if (name === 'postsuper' && has('-d') && info.opts.some((o) => o.key === '-d' && o.value === 'ALL')) add('danger', node, '待っているメールがすべて消えて、元に戻せません');
      if (name === 'svn') {
        if (sub === 'revert') add('caution', node, '手元の変更を捨てます。元に戻せません');
        if (sub === 'cleanup' && has('--remove-unversioned')) add('danger', node, '管理していないファイルは元に戻せません');
      }
      if ((name === 'jmap' && has('-dump:')) || (name === 'jcmd' && words[1] && words[1].value === 'GC.heap_dump')) add('caution', node, '書き出す間は、プログラムが止まります。ファイルはヒープと同じくらい大きくなり、パスワードなどが入っていることもあります');

      if (name === 'crontab' && has('-r')) add('danger', node, has('-u') ? 'そのユーザーの cron の予定がすべて消えます。先に crontab -l の結果を保存しておいてください' : 'cron の予定がすべて消えます。先に crontab -l の結果を保存しておいてください（-e と打ち間違えやすいので、気を付けてください）');
      if (name === 'userdel' && has('-r')) add('danger', node, 'ホームディレクトリの中身も消えて、元に戻せません');
      if (name === 'usermod' && has('-G') && !has('-a') && !has('-r')) add('danger', node, '-a がないので、書いていないグループ（sudo など）から外れます。加えるだけなら -aG と書いてください');
      if ((name === 'kill' || name === 'pkill' || name === 'killall') && info.signal && /^(?:9|(?:SIG)?KILL)$/i.test(info.signal)) add('caution', node, '書きかけのデータを保存するなどの後始末をせずに終わるので、データが壊れることがあります。先に、番号なしの kill（TERM）を試してください');
      if (name === 'kill' && words.some((w) => w.value === '-1')) add('danger', node, '自分が止められるプロセスのすべてに、シグナルを送ります');
      if (/^(?:shutdown|reboot|poweroff|halt)$/.test(name || '') && !has('-c') && !has('-k')) add('caution', node, stopNote(name === 'reboot' || has('-r', '--reboot') ? 'reboot' : (name === 'halt' && !has('-p')) || has('-H') ? 'halt' : 'off'));
      if (name === 'systemctl' && /^(?:poweroff|reboot|halt)$/.test(sub) && !has('--dry-run')) add('caution', node, stopNote(sub === 'poweroff' ? 'off' : sub));
      if (/^(?:init|telinit)$/.test(name || '') && /^[06]$/.test(verb)) add('caution', node, stopNote(verb === '6' ? 'reboot' : 'off'));
      if (name === 'systemctl' && /^(?:stop|disable|mask)$/.test(sub) && words.some((w) => /^(?:sshd?|network|NetworkManager|systemd-networkd|firewalld)(?:\.service)?$/.test(w.value))) add('danger', node, '離れた所からつないでいると、つながらなくなることがあります');
      if ((name === 'iptables' || name === 'ip6tables') && (has('-F') || has('-P'))) add('danger', node, '離れた所からつないでいると、つながらなくなることがあります');
      if (name === 'rsync' && info.opts.some((o) => /^--delete/.test(o.name)) && !has('-n')) add('caution', node, 'コピー元にないファイルはコピー先から消えます。先に -n を付けて、何が消えるか確かめてください');
      if (name === 'gpg' && has('--delete-secret-keys', '--delete-secret-and-public-key')) add('danger', node, '秘密鍵を消すと、その鍵で暗号化したものを元に戻せなくなります。先に --export-secret-keys で書き出して、保存しておいてください');
      if (name === 'firewall-cmd' && has('--panic-on', '--complete-reload', '--reset-to-defaults')) add('danger', node, '離れた所からつないでいると、つながらなくなることがあります');
      if (name === 'rclone' && !has('-n')) {
        if (verb === 'sync') add('danger', node, 'コピー元にないファイルはコピー先から消えます。先に --dry-run を付けて、何が消えるか確かめてください');
        if (verb === 'purge' || verb === 'delete') add('danger', node, '中のファイルがすべて消えます。先に --dry-run を付けて、何が消えるか確かめてください');
      }
      if (name === 'restic' && verb === 'forget' && has('--prune') && !has('-n')) add('caution', node, '選ばれなかったバックアップが消えます。先に --dry-run を付けて、何が消えるか確かめてください');
      if (name === 'vagrant' && verb === 'destroy') add('danger', node, '仮想マシンが中のデータごと消えます');
      if (name === 'ufw' && verb === 'enable' && !has('--dry-run')) add('caution', node, `ssh でつないでいるなら、先に ${C('ufw allow ssh')} で通しておいてください。つながらなくなることがあります`);
      if (/^(?:ssh|scp|sftp)$/.test(name || '') && info.opts.some((o) => o.key === '-o' && /^StrictHostKeyChecking[= ]\s*(?:no|off)$/i.test(o.value || ''))) add('caution', node, `相手が本物かを確かめずにつなぐので、偽物でも気づけません。初めての相手だけ受け入れるなら、${C('StrictHostKeyChecking=accept-new')} と書けます`);
      if (name === 'zip' && has('-m')) add('caution', node, 'まとめたあとで、元のファイルを消します');
      if (name === 'curl' && has('-k')) add('caution', node, 'サーバーの証明書を確かめないので、相手が偽物でも気づけません');
      if (name === 'wget' && has('--no-check-certificate')) add('caution', node, 'サーバーの証明書を確かめないので、相手が偽物でも気づけません');
      if ((name === 'curl' && info.opts.some((o) => o.key === '-u' && /:./.test(o.value || ''))) || (name === 'gpg' && has('--passphrase')) || (name === 'wget' && has('--password')) || (name === 'docker' && sub === 'login' && has('-p')) || ((name === 'zip' || name === 'unzip') && has('-P')) || (/^(?:mysql|mongo)/.test(name || '') && info.opts.some((o) => (o.key === '-p' || o.key === '-u') && o.name !== '-u' && o.name !== '--username' && o.value))) add('caution', node, 'パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります');
      if (name === 'sed' && info.opts.some((o) => o.key === '-i' && !o.value) && !viaXargs) add('caution', node, `ファイルを直接書き換えます。${C('-i.bak')} と書くと、元のファイルを残せます`);
      if (name === 'dnf' || name === 'yum' || name === 'apt' || name === 'apt-get') {
        if (/^(?:purge|autoremove|remove)$/.test(sub)) add('caution', node, '一緒に消えるパッケージの一覧を確かめてから進めてください');
      }

      // ---------- 間違えやすい書き方 ----------

      if (/^(?:bsd)?tar$/.test(name || '') && info.oldStyle === undefined) {
        const f = info.opts.find((o) => o.key === '-f');
        if (f && f.attached && /^[a-zA-Z]{1,4}$/.test(f.value)) add('pitfall', f, `-f のすぐあとの ${C(f.value)} がファイルの名前として扱われます。f は、まとめて書くオプションの最後に書いてください`);
      }
      if (/^(?:bsd)?tar$/.test(name || '') && info.spec && !info.spec.needOne.some((k) => has(k)) && !info.items.some((i) => i.type === 'unknown')) add('pitfall', node, 'することを決めるオプション（作る c、取り出す x、一覧の t など）がありません');
      if (name === 'grep' || name === 'egrep') {
        const p = info.operands.find((o) => o.role && o.role.name === 'パターン');
        if (p && /^\*/.test(p.word.value) && !has('-F')) add('pitfall', p, `grep のパターンは正規表現なので、先頭の ${C('*')} は「何文字でも」の意味になりません。その文字を含む行を探すなら、${C(p.word.value.replace(/^\*|\*$/g, '') || '文字')} だけで合います`);
        if (p && p.word.glob && !p.word.quoted) add('pitfall', p, 'パターンを引用符で囲んでいないので、今いるディレクトリに合うファイルがあると、grep に渡る前に置き換わります');
        if (p && !has('-E', '-P', '-F') && name === 'grep' && /[^\\][+|]|[^\\]\{\d/.test(p.word.value) && !/\\[|+]/.test(p.word.value)) add('pitfall', p, `${C('+')} や ${C('|')} を「1 回以上」や「または」の意味で使うには、-E を付けます`);
      }
      if (name === 'tr') for (const o of info.operands) if (/^\[(?!:)[^\]]+\]$/.test(o.word.value) && info.operands.length < 2) add('pitfall', o, `tr では範囲を [ ] で囲みません。このままだと、${C('[')} と ${C(']')} の文字も対象になります`);
      if (name === 'xargs' && has('-a') && c.prev) add('pitfall', node, `${C('-a')} で読むファイルを決めているので、パイプで受け取ったものは引数になりません。パイプの出力を使うなら、${C('-a')} を外してください`);
      if (name === 'xargs' && c.prev && c.prev.info.name === 'find' && !has('-0', '-d', '-a')) add('pitfall', node, `名前に空白のあるファイルが別々に分かれて渡されます。find に -print0、xargs に -0 を付けてください`);
      if (info.spec && info.spec.plusOperand === true && words[0] && /^%/.test(words[0].value)) add('pitfall', words[0], `書式の前に + が必要です。${C(`+${words[0].text}`)} と書いてください`);

      // zsh だけのコマンドを、bash で動かそうとしているもの。zsh で動いているかを調べて分けているなら、そのままでよい
      if (!zsh && info.spec && info.spec.zsh && !info.func && !split(node.start) && (/^#!/.test(src) || !/\bZSH_VERSION\b/.test(src)) && !new RegExp(`(?:type|command -v|hash) ${name}\\b`).test(src)) add('pitfall', node, `${C(name)} は zsh のコマンドで、bash にはありません`);

      // grep x a | tee a のように、読んでいる途中のファイルに書き込むもの
      if (name === 'tee' && !has('-a')) for (const w of words) if (!w.dynamic && (c.group || []).some((x) => x !== c && x.node !== node && (x.info.operands.some((o) => o.word.value === w.value) || x.node.redirs.some((q) => q.op === '<' && q.target && q.target.value === w.value)) && !/^(?:echo|printf)$/.test(x.info.name))) add('danger', w, `読み終わる前に ${C(w.text)} の中身が空になることがあります。別の名前に書き出してから、置き換えてください`);
      // [ a > b ] は、b というファイルを作ってしまう
      // [ の終わりの ] がないもの。$@ などで渡しているなら、分からない
      const tail = node.words[node.words.length - 1];
      if (name === 'test' && tail.text === ']') add('pitfall', tail, `${C(']')} は、${C('[')} で始めたときだけ書きます。${C('test')} のときは不要です`);
      if (name === '[' && tail.text !== ']' && (!tail.dynamic || /\]$/.test(tail.text))) add('pitfall', node, `${C('[')} に対応する ${C(']')} がないので、エラーになります。終わりに、空白を空けて ${C(']')} を書いてください`);
      if (name === '[' || name === 'test') for (const r of node.redirs) if (/^[<>]$/.test(r.op) && r.fd === null && (name === '[' ? r.start < node.words[node.words.length - 1].start : node.words.length === 2)) add('pitfall', r, `${C('[ ]')} の中の ${C(r.op)} は、比べる記号ではなく、${r.op === '>' ? 'ファイルへの書き込み' : 'ファイルの読み込み'}になります。数なら ${r.op === '>' ? '-gt' : '-lt'}、文字なら ${C(`\\${r.op}`)} と書いてください`);
      // [ -n $a ] は、a が空のとき、-n という文字があるかを調べる形になる
      if (name === '[' || name === 'test') for (let k = 0; k + 1 < node.words.length; k++) if (node.words[k].value === '-n' && /^\$(?:\w+|\{\w+\})$/.test(node.words[k + 1].text)) add('pitfall', node.words[k + 1], `引用符がないので、${C(node.words[k + 1].text)} が空でも「空ではない」になります。${C(`"${node.words[k + 1].text}"`)} と書いてください`);

      // echo a | read x は、| の後ろが別のシェルで動くので、変数に残らない
      if (name === 'read' && c.prev && words.length && !zsh) add('pitfall', node, `bash では、| の後ろは別のシェルで動くので、読んだ値はあとの行に残りません。${C(`read ${words.map((w) => w.text).join(' ')} < <(…)`)} と書くか、${C(`… | { read ${words.map((w) => w.text).join(' ')}; … }`)} のように、使う所まで囲んでください`);
      // PATH に、今までの値を入れ忘れたもの
      const path = [...node.assigns.map((a) => a.text), ...(name === 'export' ? words.map((w) => w.text) : [])].find((t) => /^PATH=/.test(t));
      if (path && (!info.nameWord || name === 'export') && !/[$`]|\/bin\b/.test(path) && path.length > 5) add('pitfall', node, `今までの PATH がなくなるので、ls などのコマンドが見つからなくなります。${C(`${path.replace(/"$/, '')}:$PATH`.replace(/^(PATH=)"?(.*)$/, '$1"$2"'))} と書いてください`);

      // sudo echo … > /etc/file
      if (name === 'sudo') {
        const r = node.redirs.find((x) => /^>/.test(x.op) && x.target && /^\/(?:etc|usr|var|root|boot|opt|lib|sys|proc)\b/.test(x.target.value));
        if (r) add('pitfall', r, `ファイルに書き込むのは sudo の中ではなく、今のシェルです。権限が足りずに失敗します。${C(`… | sudo tee ${r.op === '>>' ? '-a ' : ''}${r.target.text}`)} を使ってください`);
      }
      // x = 1
      if (info.nameWord && !info.spec && node.words[1] && node.words[1].value === '=' && /^[A-Za-z_]\w*$/.test(info.nameWord.value)) add('pitfall', node, `変数に値を入れるときは、= の前後に空白を入れません。${C(`${info.nameWord.value}=${node.words[2] ? node.words[2].text : ''}`)} と書いてください`);
      if (info.nameWord && /^\$[A-Za-z_]\w*=/.test(info.nameWord.text)) add('pitfall', info.nameWord, `変数に値を入れるときは、名前の前に $ を付けません。${C(info.nameWord.text.slice(1))} と書いてください`);

      // 出力先が、読んでいるファイルと同じ
      for (const r of node.redirs) {
        // >&ファイル は、&>ファイル と同じ（番号や - のときは、ファイルではない）
        if (!r.target || !(/^(?:>|>\||&>)$/.test(r.op) || (r.op === '>&' && r.fd === null && !r.target.dynamic && !/^(?:\d+-?|-)$/.test(r.target.value)))) continue;
        const dev = disk(r.target, c);
        if (dev) add('danger', r, `ディスク ${C(dev)} に直接書き込みます。中のデータは失われます`);
        const same = c.group || [];
        if (r.target.value !== '/dev/null' && !r.target.dynamic && same.some((x) => x.info.operands.some((o) => o.word.value === r.target.value) || x.node.redirs.some((q) => q.op === '<' && q.target && q.target.value === r.target.value)) && !/^(?:echo|printf)$/.test(name)) add('danger', r, `読む前に ${C(r.target.text)} の中身が空になります。別の名前に書き出してから、置き換えてください`);
      }
      // > out 2> out のように、同じファイルを 2 回開くもの
      const outs = node.redirs.filter((r) => /^>[>|]?$/.test(r.op) && r.target && !/^\/dev\//.test(r.target.value));
      const twice = outs.find((r) => r.fd === 2 && outs.some((q) => q !== r && (q.fd === null || q.fd === 1) && q.target.text === r.target.text && !(q.op === '>>' && r.op === '>>')));
      if (twice) add('pitfall', twice, `出力とエラーが、同じファイルを別々に開くので、書いたものが重なって消えることがあります。${C(`${outs.every((q) => q.op !== '>>') ? '>' : '>>'} ${twice.target.text} 2>&1`)} と書いてください`);
      for (const r of node.redirs) wild(r, node);
      // 2>&1 の順番
      const both = node.redirs.findIndex((r) => r.op === '>&' && r.fd === 2 && r.target && r.target.value === '1');
      const file = node.redirs.findIndex((r) => /^>>?$/.test(r.op) && (r.fd === null || r.fd === 1));
      if (both >= 0 && file > both) add('pitfall', node.redirs[both], `順番が逆なので、エラーはファイルに入りません。${C('> ファイル 2>&1')} の順に書いてください`);

      // find -name a -o -name b -delete のように、-o の後ろの条件にだけ、することが付くもの
      if (name === 'find') {
        const items = info.items.filter((/** @type {any} */ i) => i.type === 'findsym' || i.type === 'opt');
        const act = (/** @type {any} */ i) => /^-(?:exec|execdir|ok|okdir|delete|ls|print0?|printf|fprint0?|fprintf|fls|prune|quit)$/.test(i.key || '');
        // かっこの中の -o は、かっこの外にすることがあれば、どちらの条件にも付くので数えない
        let depth = 0;
        const last = items.map((/** @type {any} */ i) => { if (i.type === 'findsym') depth += /\(/.test(i.word.value) ? 1 : /\)/.test(i.word.value) ? -1 : 0; return depth === 0 && /^-or?$/.test(i.key || ''); }).lastIndexOf(true);
        if (last > 0 && !items.slice(0, last).some(act)) {
          const hit = items.slice(last).find(act);
          if (hit) add('pitfall', hit, `${C(hit.word.text)} は、-o の後ろの条件に合うものだけにします。前の条件に合うものにもするなら、条件全体を ${C('\\( … \\)')} で囲んでください`);
        }
      }
      if (name === 'eval' && words.some((w) => w.dynamic && /(^|[^\\])\$(?!\()/.test(w.text)) && !words.some((w) => /\$\(/.test(w.text))) add('pitfall', node, '変数の中身も、もう一度コマンドとして読まれます。外から受け取った値が入ると、思わぬコマンドが動くことがあります');
      // bash <(curl …)、bash -c "$(curl …)"、eval "$(curl …)" のように、取ってきたものを、そのまま動かすもの
      const run = /^(?:sh|bash|zsh|dash|ksh)$/.test(name || '') ? (has('-c') ? info.opts.filter((o) => o.key === '-c').map((o) => o.valueWord) : words.slice(0, 1)) : /^(?:eval|source|\.)$/.test(name || '') ? words.slice(0, 1) : [];
      const got = run.find((w) => w && fetched(w));
      if (got) add('danger', got, 'ダウンロードしたものを、中身を見ずにそのまま実行します。先にファイルに保存して、中身を確かめてください');
      if (/^\\?(?:sh|bash|zsh|dash|ksh|python[23]?|perl|ruby|node|php)$/.test(name || '') && (!words.length || words[0].value === '-' || (has('-s') && !/^(?:p|r|n)/.test(name || ''))) && !has('-c', '-e', '-E', '-m', '-p') && !(/sh$/.test(name || '') ? root.ShellParse.isDry(info) : has('-n'))) {
        const from = c.pipedFrom;
        // curl … | sudo bash < f のように、つなぎ直しているものは、ダウンロードしたものを読まない
        let away = false;
        for (let up = /** @type {any} */ (c); up && !away; up = up.prev ? null : up.parent) away = root.ShellParse.awayOf(up.node.redirs);
        if (from && !away && /^(?:curl|wget)$/.test(from)) add('danger', node, 'ダウンロードしたものを、中身を見ずにそのまま実行します。先にファイルに保存して、中身を確かめてください');
      }
    }

    root.CommandInnerRun.check({ commands, asts, src, add, C, values, at: (/** @type {FoundCommand | null} */ c) => { now = c; } });
    now = null;

    // フォーク爆弾
    for (const a of asts) root.ShellParse.eachFunction(a, (f) => {
      const n = f.name && f.name.value;
      let calls = 0;
      root.ShellParse.eachSimple(f.body, (s) => { const i = infoOf(s); if (i.nameWord && i.nameWord.value === n) calls++; });
      if (n && calls >= 2) add('danger', f, '自分自身を呼び続ける関数です。動かすと、プロセスが増え続けて、マシンが動かなくなります');
    });
    // for x in $(ls)
    walkFor(asts, (f) => {
      for (const w of f.words || []) for (const p of w.parts) if (p.type === 'command' && p.body) root.ShellParse.eachSimple(p.body, (s) => { const i = infoOf(s); if (i.name === 'ls') add('pitfall', w, `名前に空白のあるファイルが別々に分かれます。${C('for f in *')} のように、パターンを直接書いてください`); });
    });

    // mysqldump … | gzip > a || die のように、パイプの途中の失敗に気づけないもの
    if (!commands.some((c) => (c.info.name === 'set' || c.info.name === 'bash') && c.node.words.some((w) => w.value === 'pipefail'))) {
      const tested = (/** @type {any} */ n) => {
        if (!n || n.type !== 'pipeline' || n.cmds.length < 2 || n.cmds.some((/** @type {any} */ c) => c.type !== 'simple')) return;
        const [head, next] = [infoOf(n.cmds[0]), infoOf(n.cmds[n.cmds.length - 1])];
        if (/^(?:mysqldump|mariadb-dump|pg_dump|pg_dumpall|mongodump|tar|curl|wget|aws)$/.test(head.name || '') && /^(?:gzip|pigz|bzip2|xz|zstd|lz4|openssl|gpg|tee|split|pv|tar|psql|mysql|ssh)$/.test(next.name || '')) add('pitfall', n, `${C(head.name)} が失敗しても、パイプの最後の ${C(next.name)} が成功すれば、成功したことになります。${zsh ? `先に ${C('setopt pipe_fail')}` : `bash なら、先に ${C('set -o pipefail')}`} と書いてください`);
      };
      const lists = (/** @type {any} */ n) => (n.items || []).forEach((/** @type {any} */ it, /** @type {number} */ i) => {
        const next = n.items[i + 1];
        // 次の行で $? を調べるときも
        if ((it.op && /^(?:\|\||&&)$/.test(it.op.text)) || (next && /^(?:(?:if|elif)\s+)?(?:\[\[?|test|\(\()\s+(?:!\s*)?"?\$\{?\?/.test(src.slice(next.node.start, next.node.start + 40)))) tested(it.node);
      });
      walk(asts, 'script', lists);
      walk(asts, 'if', (n) => { for (const c of n.clauses) for (const it of (c.cond && c.cond.items) || []) tested(it.node); });
    }

    // cat a | while read x; do n=1; done; echo $n の n は、| の後ろの別のシェルの中で変わるだけなので、あとの行に残らない
    if (!commands.some((c) => c.info.name === 'shopt' && c.node.words.some((w) => w.value === 'lastpipe')) && !zsh && !/^#!.*\bksh\b/.test(src)) {
      walk(asts, 'script', (n) => (n.items || []).forEach((/** @type {any} */ it, /** @type {number} */ i) => {
        const loop = it.node && it.node.type === 'pipeline' && it.node.cmds.slice(1).find((/** @type {any} */ c) => c.type === 'loop');
        const rest = loop && n.items[i + 1] ? src.slice(n.items[i + 1].node.start, n.items[n.items.length - 1].node.end) : '';
        if (!rest) return;
        /** @type {Set<string>} */
        const names = new Set();
        root.ShellParse.eachSimple(loop.body, (s) => { if (!s.words.length) for (const a of s.assigns) names.add(a.assign.name); });
        walk(loop.body, 'arithcmd', (a) => { const m = /^\s*(?:(?:\+\+|--)\s*)?([A-Za-z_]\w*)\s*(?:\+\+|--|[-+*/%]?=(?!=))?/.exec(a.text); if (m && /\+\+|--|[^<>=!]=(?!=)/.test(a.text)) names.add(m[1]); });
        for (const name of names) {
          const use = new RegExp(`\\$(?:${name}\\b|\\{[#!]?${name}\\b)`).exec(rest);
          const set = new RegExp(`(?:^|[\\s;(])(?:${name}\\+?=|(?:read|for)\\s[^;\\n]*\\b${name}\\b)`).exec(rest);
          if (use && !(set && set.index < use.index)) { add('pitfall', loop, `bash では、| の後ろは別のシェルで動くので、この中で変えた ${C(name)} は、あとの行に残りません。${C('while …; do …; done < <(コマンド)')} の形式にすると残ります`); break; }
        }
      }));
    }

    // bash では $a[1] は、$a（配列の 1 つ目）のあとに [1] が付いた文字になる
    if (!zsh) {
      /** @type {Set<string>} */
      const arrays = new Set();
      for (const a of asts) root.ShellParse.eachSimple(a, (s) => { for (const w of [...s.assigns, ...s.words]) if (w.assign ? w.parts.some((p) => p.type === 'array') : false) arrays.add(w.assign.name); });
      for (const c of commands) for (const w of c.node.words) for (const p of w.parts.flatMap((/** @type {any} */ q) => (q.type === 'double' ? q.parts : [q]))) {
        if (p.type !== 'param' || src[p.end - 1] === '}' || src[p.end] !== '[') continue;
        const at = /^\[(?:\d+|[@*]|\$?\w+)\]/.exec(src.slice(p.end, p.end + 40));
        if (at && !arrays.has(p.name)) { if (/^\[(?:\d+|[@*])\]$/.test(at[0])) add('pitfall', w, `bash では、${C(`$${p.name}`)} の値のすぐ後ろに、${C(at[0])} という文字がそのまま付きます。配列の要素なら、${C(`\${${p.name}${at[0]}}`)} と書きます`); } else if (at) add('pitfall', w, `bash では、配列の要素は ${C(`\${${p.name}${at[0]}}`)} と書きます。今の書き方だと、配列の 1 つ目の値のあとに、${C(at[0])} がそのまま付きます（zsh で動かすなら、今のままで合っています）`);
      }
    }

    // sh で動かすのに、bash だけの書き方を使っているもの
    if (/^#!\s*(?:\S*\/env\s+)?(?:\S*\/)?(?:sh|dash)\b/.test(src)) {
      bashOnly(asts, commands, src, split).forEach((x, k) => add('pitfall', x, k ? `${x.what}も bash の書き方です。sh では${x.then}` : `${x.what}は bash の書き方です。1 行目が sh なので、Debian や Ubuntu などでは${x.then}。1 行目を ${C('#!/bin/bash')} に変えると動きます`));
    }

    // sh -c '…' の中に、bash だけの書き方を使っているもの
    for (const c of commands) {
      const text = c.info.opts.some((o) => o.key === '-c');
      if (!/^(?:sh|dash)$/.test(c.info.name || '') || !text && !root.ShellParse.docOf(c.node)) continue;
      for (const n of c.info.nested) {
        const box = /** @type {any} */ (n);
        if (!box.ast) continue;
        const at = c.node.words[c.node.words.length - 1];
        // sh -c "${a[0]}" の ${ } は、先に今のシェルが置き換えるので、sh には渡らない
        const text0 = box.source || src;
        const outside = text ? c.node.words.flatMap((/** @type {any} */ w) => w.parts.flatMap((/** @type {any} */ p) => (p.type === 'double' ? p.parts : [p]))).filter((/** @type {any} */ p) => /^(?:param|command|arith|procsub)$/.test(p.type)) : [];
        const mine = (/** @type {number} */ k) => split(k) || outside.some((/** @type {any} */ p) => (box.detached ? text0.startsWith(src.slice(p.start, p.end), k) : k >= p.start && k < p.end))
          || !text && /^\$\{/.test(text0.slice(k)) && text0[k - 1] !== '\\' && c.node.redirs.some((r) => /^<<-?$/.test(r.op) && r.target && !r.target.quoted);
        bashOnly([box.ast], commands, text0, mine).forEach((x, k) => add('pitfall', box.detached ? at : x, k ? `${x.what}も bash の書き方です。sh では${x.then}` : `${x.what}は bash の書き方です。${C(`${c.info.name}${text ? ' -c' : ''}`)} で動かすので、Debian や Ubuntu などでは${x.then}。${C(text ? 'bash -c' : 'bash')} に変えると動きます`));
      }
    }

    // bash や sh で動かすのに、zsh だけの書き方を使っているもの
    const head = /^#!\s*(?:\S*\/env\s+(?:-S\s+)?)?(?:\S*\/)?(sh|dash|bash)\b/.exec(src);
    if (!zsh && head) zshOnly(asts, commands, src, split).forEach((x, k) => add('pitfall', x, k ? `${x.what}も zsh の書き方です。${head[1]} では${x.then}` : `${x.what}は zsh の書き方です。1 行目が ${head[1]} なので${x.then}。zsh で動かすなら、1 行目を ${C('#!/bin/zsh')} に変えてください`));

    // crontab の % は改行になる
    if (cron) {
      // SHELL を書いていなければ、cron はコマンドを sh で動かす
      let sh = true;
      let first = true;
      for (const x of cron) {
        if (x.set && x.set.name === 'SHELL') sh = /(?:^|\/)(?:sh|dash)$/.test(x.set.value);
        if (!sh || !x.ast) continue;
        for (const z of zshOnly([x.ast], commands, src, split)) add('pitfall', z, `${z.what}は zsh の書き方です。cron は普通 sh で動かすので${z.then}`);
        for (const b of bashOnly([x.ast], commands, src, split)) { add('pitfall', b, first ? `${b.what}は bash の書き方です。cron は普通 sh で動かすので、Debian や Ubuntu などでは${b.then}。上の行に ${C('SHELL=/bin/bash')} と書くと動きます` : `${b.what}も bash の書き方です。sh では${b.then}`); first = false; }
      }
      for (const x of cron) {
        if (!x.cron) continue;
        const end = src.indexOf('\n', x.start) < 0 ? src.length : src.indexOf('\n', x.start);
        for (const [k, why] of cronTraps(x.cron)) add('pitfall', { start: x.start + x.cron.spans[k].start, end: x.start + x.cron.spans[k].end }, why);
        const m = /(?:^|[^\\])%/.exec(src.slice(x.start + x.cron.cmdStart, end));
        if (m) { const p = x.start + x.cron.cmdStart + m.index + m[0].length - 1; add('pitfall', { start: p, end: p + 1 }, `cron の行では ${C('%')} が改行に変わります。${C('\\%')} と書いてください`); }
      }
    }

    // 全角の文字の混ざり込み
    const wide = findWide(src);
    if (wide.length) out.unshift({ level: 'pitfall', text: `全角の記号や空白（${[...new Set(wide.map((w) => (w.ch === '\u3000' ? '全角の空白' : w.ch)))].slice(0, 5).map((x) => (x === '全角の空白' ? x : C(x))).join('、')}）が混ざっています。シェルは、半角の記号とは別の文字として扱います`, start: wide[0].start, end: wide[0].end, fix: 'wide' });

    const order = { danger: 0, caution: 1, pitfall: 2 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  }

  // 時刻の書き方は正しいのに、思ったとおりに動かないことの多いもの。[何番目の欄か, 理由]
  /** @param {any} c @returns {[number, string][]} */
  function cronTraps(c) {
    if (!c.fields) return [];
    /** @type {[number, string][]} */
    const out = [];
    const [min, hour, dom, mon, dow] = c.fields;
    [[min, 60, '分', '毎時'], [hour, 24, '時', '毎日']].forEach(([f, size, unit, every], k) => {
      const m = /^\*\/(\d+)$/.exec(f.text);
      if (!m || size % Number(m[1]) === 0) return;
      const last = f.values[f.values.length - 1];
      const span = k ? '時間' : '分';
      out.push([k, last ? `${every} 0 ${unit}から数え直すので、${last} ${unit}の次は 0 ${unit}になり、そこだけ間隔が ${size - last} ${span}になります` : `${m[1]} ${span}ごとにはなりません。${every} 0 ${unit}から数え直すので、${every} 0 ${unit}に動きます`]);
    });
    // 決めた月の、いちばん後ろの日
    const most = Math.max(...mon.values.map((/** @type {number} */ v) => (v === 2 ? 29 : [4, 6, 9, 11].includes(v) ? 30 : 31)));
    // 日、月、曜日も、はじめから数え直す
    [[dom, 31, 2, '日', '日', '毎月 1 日', '翌月の 1 日'], [mon, 12, 3, '月', 'か月', '毎年 1 月', '翌年の 1 月']].forEach(([f, size, k, unit, span, from, back]) => {
      const m = /^\*\/(\d+)$/.exec(f.text);
      if (!m || Number(m[1]) < 2 || (size === 12 && size % Number(m[1]) === 0)) return;
      const last = f.values.filter((/** @type {number} */ v) => size === 12 || v <= most).pop();
      out.push([k, `${from}から数え直すので、${f.values.length > 1 ? `${last} ${unit}の次は${back}になり、` : ''}${m[1]} ${span}ごとにはなりません`]);
    });
    const step = /^\*\/([2-6])$/.exec(dow.text);
    if (step && dow.values.length > 1) out.push([4, `日曜から数え直すので、${'日月火水木金土'[dow.values[dow.values.length - 1]]}曜の次は日曜になり、${step[1]} 日ごとにはなりません`]);
    if (min.any && !hour.any) out.push([0, `分が ${C('*')} なので、その時刻の間、1 分ごとに動き続けます。1 回だけ動かすなら、分を ${C('0')} のように書いてください`]);
    if (dow.any && dom.values[0] > most) out.push([2, `${mon.values.map((/** @type {number} */ v) => `${v} 月`).join('と')}に ${dom.values[0]} 日はないので、1 度も動きません`]);
    return out;
  }

  // [ -n "$BASH_VERSION" ] のように、どのシェルで動いているかを調べて、分けてある所か。返した関数に、位置を渡して調べる
  /** @param {any[]} asts @param {string} src @returns {(pos: number) => boolean} */
  function shellSplit(asts, src) {
    const NAMES = /\$\{?(?:BASH|(?:BASH|ZSH|KSH)_VERSION|ZSH_NAME)\b/;
    if (!NAMES.test(src)) return () => false;
    /** @type {[number, number][]} */
    const spans = [];
    const asks = (/** @type {any} */ n) => Boolean(n) && NAMES.test(src.slice(n.start, n.end));
    const leaves = (/** @type {any} */ n) => { let out = false; root.ShellParse.eachSimple(n, (s) => { if (s.words[0] && /^(?:exit|return|exec)$/.test(s.words[0].value)) out = true; }); return out; };
    walk(asts, 'if', (n) => {
      if (!n.clauses.some((/** @type {any} */ c) => asks(c.cond))) return;
      spans.push([n.start, n.clauses.some((/** @type {any} */ c) => leaves(c.body)) || leaves(n.otherwise) ? src.length : n.end]);
    });
    walk(asts, 'case', (n) => { if (asks(n.word)) spans.push([n.start, n.end]); });
    walk(asts, 'script', (n) => (n.items || []).forEach((/** @type {any} */ it, /** @type {number} */ k) => {
      const first = it.node.cmds[0];
      const test = first && (first.type === 'cond' || (first.type === 'simple' && first.words[0] && /^(?:\[|test)$/.test(first.words[0].value)));
      let to = k;
      while (n.items[to].op && /^(?:&&|\|\|)$/.test(n.items[to].op.text) && n.items[to + 1]) to++;
      if (test && to > k && asks(it.node)) spans.push([it.node.start, n.items.slice(k + 1, to + 1).some((/** @type {any} */ x) => leaves(x.node)) ? src.length : n.items[to].node.end]);
    }));
    return (pos) => spans.some(([a, b]) => a <= pos && pos < b);
  }

  // bash や sh では動かない、zsh だけの書き方。種類ごとに、はじめの 1 か所だけを返す
  /** @param {any[]} asts @param {FoundCommand[]} commands @param {string} src @param {(pos: number) => boolean} split @returns {{ start: number, end: number, what: string, then: string }[]} */
  function zshOnly(asts, commands, src, split) {
    /** @type {Map<string, any>} */
    const found = new Map();
    const hit = (/** @type {any} */ at, /** @type {string} */ what, /** @type {string} */ then) => { if (!found.has(what) && !split(at.start)) found.set(what, { start: at.start, end: at.end, what, then }); };
    const WRONG = '、使えないオプションというエラーになります';
    const range = asts.map((a) => [a.start, a.end]);
    walk(asts, 'param', (p) => {
      if (!p.braces) return;
      if (/^\(/.test(p.name)) hit(p, `${C('${ }')} のはじめの ${C(/^\([^)]*\)?/.exec(p.name)[0])} `, '、エラーになって止まります');
      else if (/^[=~^+]/.test(p.name)) hit(p, `${C('${ }')} のはじめの ${C(p.name[0])} `, '、エラーになって止まります');
      else if (/^:[AaPhtrel]$/.test(p.rest || '')) hit(p, `${C(src.slice(p.start, p.end))} `, '、別の意味（値の切り出し）に読まれます');
    });
    walk(asts, 'word', (w) => { if (!w.quoted && /\$\+[A-Za-z_]\w*/.test(w.text)) hit(w, `${C(/\$\+[A-Za-z_]\w*/.exec(w.text)[0])} `, '、変数とはみなされず、書いた文字のまま渡されます'); });
    for (const { info, node } of commands) {
      if (info.func || !info.nameWord || node.detached || !range.some(([a, b]) => a <= node.start && node.start < b)) continue;
      const name = info.name || '';
      const words = node.words.slice(1).map((/** @type {any} */ w) => w.value);
      const flag = (/** @type {RegExp} */ re) => words.find((/** @type {string} */ v) => re.test(v));
      const bad = name === 'read' ? flag(/^-[a-zA-Z]*[qkA]/) : name === 'alias' ? flag(/^-[gs]$/) : /^(?:typeset|declare|local|export)$/.test(name) ? flag(/^-[A-Za-z]*[UTZLREF]/) : name === 'history' ? flag(/^-\d/) : name === 'hash' ? flag(/^-d$/) && words.some((/** @type {string} */ v) => /=/.test(v)) && '-d' : '';
      if (bad) hit(info.nameWord, `${C(`${name} ${bad}`)} `, WRONG);
      else if (name === 'repeat' && /^\d+$|^\$/.test(words[0] || '')) hit(info.nameWord, `${C('repeat')} `, '、コマンドが見つからないというエラーになります');
    }
    return [...found.values()].sort((a, b) => a.start - b.start);
  }

  // マシンを止めるコマンドの注意。どうなるかは、コマンドによって違う
  /** @param {string} how */
  const stopNote = (how) => `マシンが${how === 'reboot' ? '再起動して' : '止まって'}、使っている人の作業も途中で切れます。先に ${C('who')} で、使っている人がいないかを確かめてください${how === 'reboot' ? '' : how === 'halt' ? '。電源は入ったままで、離れた所からは起動し直せないことがあります' : '。離れた所からは、電源を入れ直せないことがあります'}`;

  // Debian や Ubuntu の sh（dash）では動かない、bash だけの書き方。種類ごとに、はじめの 1 か所だけを返す
  /** @param {any[]} asts @param {FoundCommand[]} commands @param {string} src @param {(pos: number) => boolean} split @returns {{ start: number, end: number, what: string, then: string }[]} */
  function bashOnly(asts, commands, src, split) {
    /** @type {Map<string, any>} */
    const found = new Map();
    const hit = (/** @type {any} */ at, /** @type {string} */ what, /** @type {string} */ then) => { if (!found.has(what) && !split(at.start)) found.set(what, { start: at.start, end: at.end, what, then }); };
    const SYNTAX = '、書き方の誤りになって止まります';
    const MISSING = '、コマンドが見つからないというエラーになります';
    const infos = new Map(commands.map((c) => [c.node, c.info]));
    const part = (/** @type {any} */ p) => {
      const rest = p.rest || '';
      if (p.type === 'procsub') hit(p, `${C('<( )')} `, SYNTAX);
      else if (p.type === 'array') hit(p, '配列', SYNTAX);
      else if (p.type === 'single' && p.ansi) hit(p, `${C("$'…'")} `, '、$ が文字として残ります');
      else if (p.type === 'param' && !p.index && /^(?:RANDOM|SECONDS|EUID|UID|GROUPS|HOSTNAME|HOSTTYPE|OSTYPE|MACHTYPE|BASHPID|FUNCNAME|PIPESTATUS|BASH_SOURCE|BASH_VERSION)$/.test(p.name) && !(p.name === 'BASH_VERSION' && /(?:\[|\btest)\s+(?:!\s+)?(?:-[nz]\s+)?["']?$/.test(src.slice(0, p.start))) && !/^:?[-=]/.test(p.rest || '') && !new RegExp(`(?:^|[\\s;])${p.name}=`).test(src)) hit(p, `${C(`$${p.name}`)} `, '、値が入っていないので、空になります');
      else if (p.type === 'param' && p.braces) {
        const kind = p.index ? '配列の要素' : p.prefix === '!' ? `${C('!')} ` : /^\//.test(rest) ? '置き換え' : /^:(?![-=?+])/.test(rest) ? '切り出し' : /^[\^,@]/.test(rest) ? `${C(rest[0])} ` : '';
        if (kind) hit(p, `${C('${ }')} の中の${kind}`, '、エラーになって止まります');
      }
      if (p.type === 'double') p.parts.forEach(part);
      if (p.type === 'array') for (const w of p.words || []) w.parts.forEach(part);
      if (p.body) go(p.body);
    };
    const word = (/** @type {any} */ w) => {
      if (!w) return;
      if (w.brace && !w.assign) hit(w, `${C('{1..3}')} や ${C('{a,b}')} の形`, '、広がらずに、書いた文字のまま渡されます');
      (w.parts || []).forEach(part);
    };
    const go = (/** @type {any} */ n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(go); return; }
      if (n.coproc) hit(n, `${C('coproc')} `, MISSING);
      if (n.type === 'cond') hit(n, `${C('[[ ]]')} `, MISSING);
      else if (n.type === 'arithcmd') hit(n, `${C('(( ))')} `, '、計算にならず、中の文字がコマンドとして読まれます');
      else if (n.type === 'cfor') hit(n, `${C('for (( ))')} `, SYNTAX);
      else if (n.type === 'for' && n.select) hit(n, `${C('select')} `, SYNTAX);
      else if (n.type === 'func' && n.keyword) hit(n, `${C('function')} `, SYNTAX);
      for (const w of [...(n.words || []), ...(n.assigns || []), ...(n.patterns || []), n.type === 'case' ? n.word : null]) word(w);
      for (const a of n.assigns || []) if (a.assign.append) hit(a, `${C('+=')} `, MISSING);
      for (const r of n.redirs || []) {
        word(r.target);
        if (r.op === '<<<') hit(r, `${C('<<<')} `, SYNTAX);
        else if (/^&>/.test(r.op)) hit(r, `${C(r.op)} `, '、裏で動かす & と、空のファイルを作る > として読まれます');
      }
      for (const m of n.pipes || []) if (m.text === '|&') hit(m, `${C('|&')} `, SYNTAX);
      const info = n.type === 'simple' ? infos.get(n) : null;
      // /bin/echo は、シェルが何でも同じ動き。type shopt && shopt … のように、あるかを確かめてから使うものも除く
      if (info && !info.func && info.nameWord && !info.nameWord.text.includes('/') && !(/^\w+$/.test(info.name || '') && new RegExp(`(?:type|command -v|hash) ${info.name}\\b`).test(src))) {
        const name = info.name || '';
        const bad = (/** @type {string[]} */ ...keys) => info.opts.find((o) => keys.includes(o.key || ''));
        if (/^(?:source|declare|typeset|let|shopt|pushd|popd|dirs|mapfile|readarray|disown|compgen|complete|builtin|enable|caller)$/.test(name)) hit(info.nameWord, `${C(name)} `, `${MISSING}${name === 'source' ? `（代わりに ${C('.')} と書けます）` : ''}`);
        else if (name === 'echo' && bad('-e')) hit(info.nameWord, `${C('echo -e')} `, `、${C('-e')} も文字として表示されます（代わりに ${C('printf')} を使えます）`);
        else if (name === 'read') { const o = bad('-s', '-a', '-t', '-n', '-N', '-d', '-u', '-e', '-i'); if (o) hit(info.nameWord, `${C(`read ${o.key}`)} `, '、使えないオプションというエラーになります'); }
        else if (name === '[' || name === 'test') { if (n.words.some((/** @type {any} */ w) => w.text === '==')) hit(n, `${C('[ ]')} の中の ${C('==')} `, `、エラーになって成り立ちません（代わりに ${C('=')} と書けます）`); }
        else if (name === 'set' && n.words.some((/** @type {any} */ w) => w.value === 'pipefail')) hit(n, `${C('set -o pipefail')} `, '、使えないオプションというエラーになって止まることがあります');
        else if (name === 'printf' && bad('-v')) hit(info.nameWord, `${C('printf -v')} `, '、使えないオプションというエラーになります');
        else if (name === 'export' && bad('-f')) hit(info.nameWord, `${C('export -f')} `, '、使えないオプションというエラーになります');
        else if (name === 'trap' && n.words.slice(1).some((/** @type {any} */ w) => /^(?:ERR|DEBUG|RETURN)$/.test(w.value))) hit(n, `${C('trap')} の ERR など`, '、使えないというエラーになります');
      }
      for (const k of ['items', 'node', 'cmds', 'body', 'clauses', 'cond', 'otherwise', 'always']) if (n[k] && typeof n[k] === 'object') go(n[k]);
    };
    go(asts);
    return [...found.values()].sort((a, b) => a.start - b.start);
  }

  // 文章からコピーしたり、スマートフォンで打ったりすると入りやすい、全角や飾りの記号
  const WIDE = { '\u3000': ' ', '\u00a0': ' ', '“': '"', '”': '"', '„': '"', '‘': "'", '’': "'", '＂': '"', '＇': "'", '–': '-', '—': '--', '−': '-', '－': '-', '｜': '|', '＞': '>', '＜': '<', '＆': '&', '；': ';', '＄': '$', '／': '/', '＊': '*', '～': '~', '（': '(', '）': ')', '＝': '=', '．': '.' };
  function findWide(src) {
    const list = [];
    let q = '';
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (q) { if (c === q && !(q === '"' && src[i - 1] === '\\')) q = ''; continue; }
      if (c === '\\') { i++; continue; }
      if (c === "'" || c === '"') { q = c; continue; }
      if (c === '#' && (i === 0 || /\s/.test(src[i - 1]))) { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (WIDE[c]) list.push({ ch: c, start: i, end: i + 1 });
    }
    return list;
  }
  function fixWide(src) {
    let out = '';
    let at = 0;
    for (const w of findWide(src)) { out += src.slice(at, w.start) + WIDE[w.ch]; at = w.end; }
    return out + src.slice(at);
  }

  function walk(node, type, fn) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((x) => walk(x, type, fn)); return; }
    if (node.type === type) fn(node);
    for (const k of ['items', 'node', 'cmds', 'body', 'clauses', 'cond', 'otherwise', 'words', 'parts']) if (node[k] && typeof node[k] === 'object') walk(node[k], type, fn);
  }
  const walkFor = (ast, fn) => walk(ast, 'for', fn);

  root.CommandDanger = { check, findWide, fixWide, SHELLS, shellSplit };
})(typeof window !== 'undefined' ? window : globalThis);
