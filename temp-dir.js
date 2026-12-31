/*
 * rm で消す変数が、mktemp で作った一時的な場所かを調べる。後始末なので、そのときは注意しない。PowerShell 版と同じファイル
 */
(function (root) {
  'use strict';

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
    const ends = (/** @type {any} */ body) => Boolean(body) && body.items.some((/** @type {any} */ x, /** @type {number} */ k) => (!k || !body.items[k - 1].op || !/^(?:&&|\|\|)$/.test(body.items[k - 1].op.text)) && x.node.cmds && x.node.cmds.length === 1 && /^(?:exit|return|exec)$/.test(root.Jumps.of(x.node.cmds[0])));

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
          const jump = root.Jumps.of(node);
          // exec で終わると、trap … EXIT は動かない
          if (jump && jump !== 'exec') {
            jumps.push(here);
            let p = up;
            while (p && !/^(?:loop|c?for)$/.test(p.box.type)) p = p.up;
            if (!p && owner.kind !== 'top' && /^[bc]/.test(jump)) leap = true;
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
    /** @type {boolean | null} */
    let any = null; // 一時的な場所を作っていそうか。文字の全体を見るので、1 回だけ調べる
    return (name, cmd) => {
      if (any === null) any = /mktemp|=(?:""|'')?(?=[\s;&|)]|$)/.test(src);
      if (!any) return false;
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

  root.TempDir = { of: tempsOf };
})(typeof window !== 'undefined' ? window : globalThis);
