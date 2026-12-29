/*
 * exit、return、break、continue、exec のように、次にどこへ進むかを変えるものを読む。PowerShell 版と同じファイル。
 * どのファイルも、この判断はここに聞く。別々に名前を並べると、command exit や、引数のない exec、( exit ) の扱いがずれる
 */
(function (root) {
  'use strict';

  /** exec は、このシェルが別のコマンドに替わって終わるもの。exit と違って、trap … EXIT は動かない @typedef {'' | 'exit' | 'return' | 'break' | 'continue' | 'exec'} Jump */
  /** そこから外へ抜けるもの。loops は、いくつ外の繰り返しまで抜けるか @typedef {{ loops: number, func: boolean, shell: boolean }} Out */

  // 数が書いてない break $n は、どこまで抜けるか分からない
  const FAR = 99;
  /** @type {Out} */
  const STAY = { loops: 0, func: false, shell: false };

  // 前に付けた command と builtin を除いた言葉
  /** @param {any} n */
  function bare(n) {
    let k = 0;
    // zsh の command は、シェルの中のコマンドを動かさない
    while (n.words[k] && (n.words[k].value === 'builtin' || n.words[k].value === 'command' && !n.zsh)) {
      k++;
      while (n.words[k] && /^(?:-p|--)$/.test(n.words[k].value)) k++;
    }
    return n.words.slice(k);
  }

  // そのコマンドが、次にどこへ進むかを変えるか
  /** @param {any} n @returns {Jump} */
  function of(n) {
    if (!n || n.type !== 'simple' || !n.words.length) return '';
    const words = bare(n);
    const name = words.length ? words[0].value : '';
    // exec 3>f は、開くだけで、先に進む
    return /^(?:exit|return|break|continue)$/.test(name) || name === 'exec' && words.length > 1 ? /** @type {Jump} */ (name) : '';
  }

  // n の中から、n の外へ抜けるものがあるか。関数の中、( )、$( )、パイプの途中、裏で動くものは、そこが終わるだけなので数えない
  // inner は、eval の中身を返すもの
  /** @param {any} n @param {(n: any) => any[]} [inner] @returns {Out} */
  function out(n, inner) {
    if (!n) return STAY;
    const both = (/** @type {any[]} */ list) => list.reduce((/** @type {Out} */ a, x) => { const b = out(x, inner); return { loops: Math.max(a.loops, b.loops), func: a.func || b.func, shell: a.shell || b.shell }; }, STAY);
    switch (n.type) {
      case 'simple': {
        const how = of(n);
        if (how === 'exit' || how === 'exec') return { ...STAY, shell: true };
        if (how === 'return') return { ...STAY, func: true };
        if (how) { const to = bare(n)[1]; return { ...STAY, loops: !to ? 1 : /^\d+$/.test(to.value) ? Number(to.value) : FAR }; }
        return inner ? both(inner(n)) : STAY;
      }
      case 'script': return both(n.items.filter((/** @type {any} */ x) => !(x.op && /^&[!|]?$/.test(x.op.text)) && !x.node.coproc).map((/** @type {any} */ x) => x.node));
      // zsh では、最後のものだけは、今のシェルで動く
      case 'pipeline': return both(n.cmds.slice(-1));
      case 'group': return both([n.body, n.always]);
      case 'if': return both([...n.clauses.flatMap((/** @type {any} */ c) => [c.cond, c.body]), n.otherwise]);
      case 'case': return both(n.items.map((/** @type {any} */ i) => i.body));
      case 'loop': case 'for': case 'cfor': { const all = both([n.cond, n.body]); return { ...all, loops: Math.max(0, all.loops - 1) }; }
      default: return STAY;
    }
  }
  /** @param {Out} o */
  const any = (o) => o.loops > 0 || o.func || o.shell;

  root.Jumps = { of, out, any };
})(typeof window !== 'undefined' ? window : globalThis);
