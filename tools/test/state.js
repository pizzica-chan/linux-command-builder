/*
 * 変数、readonly、今いる場所、エイリアスが、どこを通ってもシェルの動きと同じに読めるかを、本物の bash と sh と zsh で確かめる。
 *   node tools/test/state.js [種] [本数]
 * 値を変えるものと、それを包むもの（if、関数、( )、eval、sh -c など）を、でたらめに組み合わせたスクリプトを作る。
 * 動いたときの値が候補に入っていなければ、違いとして出す。動かすのは、代入、cd、alias、echo だけ
 */
'use strict';
require('./load.js');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { explain } = globalThis.CommandExplain;
const { VarValues } = /** @type {any} */ (globalThis);

const FROM = Number(process.argv[2]) || 1;
const COUNT = Number(process.argv[3]) || 450;
let seed = FROM;
const roll = (/** @type {number} */ n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
/** @template T @param {...T} list @returns {T} */
const pick = (...list) => list[roll(list.length)];

// cd の先。どこにいても p と q があるように、入れ子にして作る
const TOP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'state-')));
process.on('exit', () => fs.rmSync(TOP, { recursive: true, force: true }));
const grow = (/** @type {string} */ at, /** @type {number} */ deep) => { if (deep) for (const n of ['p', 'q']) { fs.mkdirSync(path.join(at, n)); grow(path.join(at, n), deep - 1); } };
grow(TOP, 6);

/** @param {'bash' | 'sh' | 'zsh'} shell */
function script(shell) {
  let last = 0;
  const id = () => ++last;
  /** @type {string[]} */
  const funcs = [];
  const rich = shell !== 'sh';
  // 見る所。N は変数の値、D は今いる場所、K はエイリアス
  const see = () => pick(() => `echo "N${id()}|\${c-@}|"`, () => `echo "M${id()}|\${d-@}|"`, () => `echo "D${id()}|$PWD|"`, () => `aa K${id()}`, () => `bb K${id()}`)();
  const v = () => pick('c', 'c', 'd');
  const value = () => pick(`V${id()}`, `V${id()}`, '$c', '$d', `x$c`, `\${c:-V${id()}}`, `$(echo V${id()})`);
  const dir = () => pick('p', 'q', '..', 'p/q', '../q', './p/', `${TOP}`, `${TOP}/q`, 'q/..', '"$OLDPWD"', '-');
  const cd = () => { const to = dir(); return `cd ${to}${to === '-' ? ' >/dev/null' : ''}`; };
  const yes = () => pick('true', 'false', '[ "$c" = "$d" ]', '[ -n "$c" ]');
  /** @param {{ bare: boolean, inside: boolean, loop?: boolean, plain?: boolean }} at bare は、' を使ってよい所か */
  const change = (at) => {
    const n = v();
    const alias = () => `alias ${pick('aa', 'aa', 'bb')}=${pick(`"echo B${id()}"`, `"echo B${id()}"`, 'bb', `"echo B${id()} "`)}`;
    return pick(
      () => `${n}=${value()}`, () => `${n}=${value()}`, () => `${n}=${value()}`, cd, cd, cd, alias, alias, alias,
      () => pick('unalias aa 2>/dev/null', 'unalias -a', `unset ${n} 2>/dev/null`, `k=aa; alias "$k=echo B${id()}"`, `k="aa=echo B${id()}"; alias "$k"`, 'k=aa; unalias $k 2>/dev/null'),
      () => pick(`readonly ${n}`, `readonly ${n}=${value()}`, `${n}=${value()} true`, `export ${n}`, `export ${n}=${value()}`),
      () => `read -r ${n} <<EOF\n${pick(`V${id()}`, '$c', `V${id()} $d`)}\nEOF\n`,
      () => pick(`echo V${id()} | read -r ${n}`, `c=$(cd p; echo "$PWD")`, `c=$PWD`, `n=$((n+1)); ${n}=$n`, `${n}=$(( (n+3) % 2 ))`),
      () => (rich && !at.plain ? pick(`${n}=\${r[i]}`, `${n}=\${r[3-i]}`, `i=$((i%2+1))`, `((${n}=i+1))`, `${n}=\${r[i++]}; i=1`, `r=(V${id()} V${id()} V${id()} "$c")`, `read -r ${n} < <(echo V${id()})`, `declare ${n}=${value()}`, `typeset -r ${n}`) : see()),
      () => (at.inside ? pick(`local ${n}`, `local ${n}=${value()}`, `${n}=$1`, `cd "$1" 2>/dev/null || ${n}=$1`) : see()),
      () => (at.inside ? pick(`${yes()} && return`, `${yes()} || return`) : see()), () => (at.loop ? pick('break', 'continue', `${yes()} && break`, `${yes()} || continue`) : see()),
      () => (rich && !at.plain ? pick(`pushd ${pick('p', 'q')} >/dev/null`, `[[ -n $c ]] && ${n}=${value()}`, `${n}+=V${id()}`) : see()),
      () => (shell === 'zsh' && at.bare ? pick(`alias -g GG=V${id()}; echo x`, `alias -g GG=V${id()}`) : see()),
    )();
  };
  /** @param {number} deep @param {{ bare: boolean, inside: boolean, loop?: boolean, plain?: boolean }} at @returns {string} */
  const line = (deep, at) => {
    const inner = (own = at) => { const list = Array.from({ length: 1 + roll(3) }, () => line(deep - 1, own)); return list.reduce((a, b) => `${a}${a.endsWith('\n') ? '' : pick('\n', '\n', '; ')}${b}`); };
    // 途中の ; や閉じる言葉の前に、改行のあるものとないものを混ぜる
    const end = (/** @type {string} */ s) => (s.endsWith('\n') ? s : `${s}${pick('\n', '; ')}`);
    const call = () => (funcs.length ? `${pick(...funcs)}${pick('', ` ${value()}`, ' p', ' "$c"')}` : see());
    if (!deep || roll(5) < 3) return roll(5) < 2 ? see() : roll(6) ? change(at) : call();
    const shut = { bare: false, inside: false, plain: true };
    return pick(
      () => `if ${yes()}; then ${end(inner())}${pick('', `else ${end(inner())}`, `elif ${yes()}; then ${end(inner())}`)}fi`,
      () => `case ${pick('x', 'y', '$c')} in x) ${end(inner())};; *) ${end(inner())};; esac`.replace(/; ;;/g, ' ;;'),
      () => `for z in 1 2; do ${end(inner({ ...at, loop: true }))}done`, () => `for ${v()} in V${id()} V${id()}; do ${end(inner({ ...at, loop: true }))}done`,
      () => `m=0; while [ $m -lt 2 ]; do m=$((m+1)); ${end(inner({ ...at, loop: true }))}done`, () => `{ ${end(inner())}}`, () => `( ${end(inner({ ...at, loop: false }))})`, () => `{ ${end(inner({ ...at, loop: false }))}} | cat`,
      () => `${yes()} && { ${end(inner())}}`, () => `${yes()} || { ${end(inner())}}`,
      () => { if (at.inside || !at.bare || funcs.length > 3) return call(); const f = `f${funcs.length}`; const body = end(inner({ ...at, inside: true, loop: false })); funcs.push(f); return `${f}() { ${body}}`; },
      () => (at.bare ? `eval '${inner({ ...at, bare: false })}'` : see()),
      () => (at.bare ? `k='${inner({ ...at, bare: false })}'; eval "$k"` : see()),
      () => `eval "${v()}=${value()}"`, () => `eval "alias aa='echo B${id()}'"`.replace(/'/g, at.bare ? "'" : ''),
      () => (at.bare ? `${pick('', '', 'c=V0 ', 'env d=V0 ')}${roll(2) ? `sh -c '${inner(shut)}'` : `${shell} -c '${inner({ ...shut, plain: !rich })}'`}` : see()),
      () => (at.bare ? `sh <<'END'\n${inner(shut)}\nEND\n` : see()),
      call,
    )();
  };
  const lines = [`cd ${TOP}`, 'c=C0; d=D0; n=0; i=1'];
  if (rich) lines.push('r=(V1 V2 V3)');
  for (let k = 7 + roll(9); k > 0; k--) lines.push(line(3, { bare: true, inside: false }));
  lines.push('echo "N0|${c-@}|"', 'echo "D0|$PWD|"', 'aa K0');
  return lines.map((l) => l.replace(/\n$/, '')).join('\n');
}

/** @type {['bash' | 'sh' | 'zsh', string, string[]][]} */
const KINDS = [['bash', '#!/bin/bash -O expand_aliases', ['-O', 'expand_aliases']], ['sh', '#!/bin/sh', []], ['zsh', '#!/bin/zsh', []]];
const SHELLS = KINDS.filter(([n]) => !spawnSync(n, ['-c', ':']).error);
const file = path.join(TOP, 'run');
/** 動かして、読み取りと比べる。比べられないものは null
 * @param {string} shell @param {string[]} opts @param {string} src */
function check(shell, opts, src) {
  fs.writeFileSync(file, src);
  const got = spawnSync('timeout', ['-s', 'KILL', '5', shell, ...(shell === 'zsh' ? ['-f'] : []), ...opts, file], { encoding: 'utf8', cwd: TOP, stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH, HOME: TOP }, maxBuffer: 1 << 26 });
  // 深くまで入りすぎて、cd の先がなくなったものは、比べない。先があるかは、書いてあることだけでは分からない
  if (got.status === null || got.status === 137 || /cd: |can't cd|no such file|not found: -|syntax|parse error|unexpected/i.test(got.stderr)) return null;
  const e = explain(src);
  const values = VarValues.of(e.asts, e.commands);
  /** @type {Map<string, any[]>} */
  const at = new Map();
  for (const c of e.commands) { const w = c.node.words.find((/** @type {any} */ x) => /^[NMDK]\d+(?:\||$)/.test(x.value)); if (w && !(c.parent && c.parent.info.alias)) { const k = w.value.split('|')[0]; at.set(k, [...at.get(k) || [], c]); } }
  const out = { total: 0, unsure: 0, wrong: /** @type {string[]} */ ([]) };
  for (const m of got.stdout.matchAll(/^(?:([NMD]\d+)\|(.*)\||(?:x )?(B\d+)  ?(K\d+))$/gm)) {
    const key = m[1] || m[4], real = m[1] ? m[2] : m[3];
    const all = at.get(key);
    if (!all) continue;
    out.total++;
    /** @type {string[]} */
    const said = [];
    let open = false;
    for (const c of all) {
      if (key[0] === 'K') {
        const list = (/** @type {any} */ i) => { if (!i.alias) return; if (i.alias.many) open = true; said.push(i.alias.text); for (const n of i.nested) for (const x of e.commands) if (n.type === 'command' ? x.info === n.info : x.parent && x.parent.info === i) list(x.info); };
        list(c.info);
        continue;
      }
      const v = values.look(key[0] === 'N' ? 'c' : key[0] === 'M' ? 'd' : 'dir:', c);
      if (v.lost) open = true;
      said.push(...v.list.map((/** @type {any} */ x) => (typeof x === 'string' ? x : x[0] ? x[0].v : '')));
    }
    if (open) out.unsure++;
    else if (!said.some((x) => (key[0] === 'K' ? new RegExp(`\\b${real}\\b`).test(x) : x === real || real === '@' && x === ''))) out.wrong.push(`${key} は ${real}。候補は ${JSON.stringify(said)}`);
  }
  return out;
}
/** 違いが残るかぎり、短くする @param {string} shell @param {string[]} opts @param {string} src */
function shrink(shell, opts, src) {
  let list = src.split(/(?<=\n|; )/);
  for (let size = 8; size; size = size >> 1) for (let k = 2; k < list.length;) {
    const less = [...list.slice(0, k), ...list.slice(k + size)];
    const r = check(shell, opts, less.join(''));
    if (r && r.wrong.length) list = less; else k++;
  }
  return list.join('');
}

let bad = 0, total = 0, unsure = 0, ran = 0;
const show = Number(process.env.SHOW) || 3;
for (let t = 0; t < COUNT; t++) {
  const [shell, first, opts] = SHELLS[t % SHELLS.length];
  const src = `${first}\n${script(shell)}`;
  const r = check(shell, opts, src);
  if (!r) continue;
  ran++;
  total += r.total;
  unsure += r.unsure;
  if (!r.wrong.length || ++bad > show) continue;
  const less = shrink(shell, opts, src);
  console.log(`違う（${shell}）: ${/** @type {any} */ (check(shell, opts, less)).wrong[0]}\n${less}\n`);
}
console.log(`シェルの状態: ${ran} 本、${total} か所。決まらないとしたもの ${unsure} か所\n${bad ? `${bad} 本が違う（種 ${FROM}）` : 'すべて合っている'}`);
process.exit(bad || total < ran ? 1 : 0);
