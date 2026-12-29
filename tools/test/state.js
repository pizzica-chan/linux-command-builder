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
const roll = require('../shared/random.js')(FROM);
/** @template T @param {...T} list @returns {T} */
const pick = (...list) => list[roll(list.length)];

// cd の先。どこにいても p と q があるように、入れ子にして作る
// cd ../q で、ほかの人の /tmp/q に移ったり、移れなかったりしないように、1 つ上にも p と q を作る
const BASE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'state-')));
const TOP = path.join(BASE, 'w', 'w');
process.on('exit', () => fs.rmSync(BASE, { recursive: true, force: true }));
fs.mkdirSync(TOP, { recursive: true });
const grow = (/** @type {string} */ at, /** @type {number} */ deep) => { if (deep) for (const n of ['p', 'q']) { fs.mkdirSync(path.join(at, n)); grow(path.join(at, n), deep - 1); } };
for (const n of ['p', 'q']) fs.mkdirSync(path.join(BASE, 'w', n));
grow(TOP, 6);

/** @param {'bash' | 'sh' | 'zsh'} shell */
function script(shell) {
  let last = 0;
  const id = () => ++last;
  /** @type {string[]} */
  const funcs = [];
  const rich = shell !== 'sh';
  // 見る所。N は変数の値、D は今いる場所、K はエイリアス
  // 知らないコマンド（aa）があると、値を変えたかもしれないので、条件のほうを信じる。ないものも混ぜて、着かない所の答えも確かめる
  const clear = !roll(2);
  const known = [() => `echo "N${id()}|\${c-@}|"`, () => `echo "M${id()}|\${d-@}|"`, () => `echo "D${id()}|$PWD|"`];
  const see = () => pick(...known, ...clear ? [] : [() => `aa K${id()}`, () => `bb K${id()}`])();
  const v = () => pick('c', 'c', 'd');
  // 条件と比べる値。合うことも、合わないこともあるように、少ない種類から選ぶ
  const few = () => pick('W1', 'W2', 'W3', 'W1');
  const value = () => pick(`V${id()}`, few(), few(), '$c', '$d', '$1', `x$c`, `\${c:-V${id()}}`, `$(echo V${id()})`);
  // 空白や > を入れずに書ける計算
  const math = () => pick('1+2', 'i+1', 'i*3-1', '7/2', '"(i+2)%3"', 'i==1', 'n+i', '2**3', '3^1', '-4', '5');
  const dir = () => pick('p', 'q', '..', 'p/q', '../q', './p/', `${TOP}`, `${TOP}/q`, 'q/..', '"$OLDPWD"', '-');
  const stop = () => (rich ? pick(';;', ';;', ';;', ';&', shell === 'zsh' ? ';|' : ';;&') : ';;');
  const cd = () => { const to = dir(); return `cd ${to}${to === '-' ? ' >/dev/null' : ''}`; };
  const test = () => pick(...rich ? [`[[ $${v()} == @(${few()}|${few()}) ]]`, `[[ $${v()} =~ $e ]]`, `[[ $${v()} == ${shell === 'zsh' ? '$~g' : '$g'} ]]`, `[[ $${v()} != @(${few()}|V*) ]]`, `[[ $${v()} == !(${few()}) ]]`, `[[ $${v()} == ${few()} || $${v()} == ${few()} ]]`] : [], `[ "$c" = "$d" ]`, `[ "$${v()}" != "$w" ]`, `[ "$${v()}" = ${few()} ]`, `[ "$${v()}" != ${few()} ]`, `[ -${pick('n', 'z')} "$${v()}" ]`, `! [ "$${v()}" = ${few()} ]`, `[ x$${v()} = x${few()} ]`, `test "$${v()}" = ${few()}`, `[ "$1" = ${few()} ]`, `[ $# -${pick('eq', 'gt', 'ne')} ${pick('0', '1')} ]`, rich ? `[[ $${v()} == ${pick('W*', 'V*', '?1', '*[12]', few())} ]]` : 'true', ((x) => pick(`[ ${few()} = "$${x}" ]`, `[ "$${x}" = ${few()} -o "$${x}" = ${few()} ]`, `[ "$${x}" != ${few()} -a "$${x}" != ${few()} ]`, ...(rich ? [`[[ ${few()} == $${x} ]]`, `[[ $${x} == ${few()} || $${x} == ${pick('W*', '?1', few())} ]]`, `[[ ! ( $${x} == ${few()} || $${v()} == ${few()} ) ]]`, `[[ $${x} =~ ^(W1|${few()})$ ]]`, `[[ $${x} =~ ${pick('^W', '[12]$', '^W3$')} ]]`, `[[ $c == ${few()} || $d == ${few()} && $c != ${few()} ]]`] : [])))(v()), rich ? `[[ $c != ${few()} && $d == ${few()} ]]` : 'false');
  // いつも同じ答えになる条件。比べる相手の変数 w は、はじめに入れたまま変えない
  const fixed = () => pick('[ a = a ]', '[ a = b ]', '[ a != b ]', '[ 1 -lt 2 ]', '[ 2 -le 1 ]', '[ -n "" ]', '[ -z "" ]', '[ ! a = b ]', '[ "$w" = W1 ]', '[ "$w" = W2 ]', '[ "$w" != W1 ]', '[ "$n" -ge 0 ]', `[ "$i" -gt ${roll(3)} ]`, ...rich ? ['[[ $w == W* ]]', '[[ W2 == @(W1|W3) ]]', '[[ $w != W1 ]]'] : []);
  const yes = () => pick(fixed, fixed, () => 'true', () => `${v()}=${value()}`, () => `eval "${v()}=${few()}"`, () => 'false', () => '[ "$c" = "$d" ]', () => '[ -n "$c" ]', test, test, test, test, () => `${test()} ${pick('&&', '||')} ${test()}`)();
  /** @param {{ bare: boolean, inside: boolean, loop?: boolean, plain?: boolean }} at bare は、' を使ってよい所か */
  const change = (at) => {
    const n = v();
    const alias = () => `alias ${pick('aa', 'aa', 'bb')}=${pick(`"echo B${id()}"`, `"echo B${id()}"`, 'bb', `"echo B${id()} "`)}`;
    // いつも終わるだけでは、見る所に着かないので、条件を付けたものを多くする
    const jump = () => {
      const go = pick('exit', 'exit 1', 'exec true', 'command exit', 'die', 'die', 'stay', ...(rich ? ['builtin exit'] : []), ...at.inside ? ['return', 'return 1', 'command return'] : [], ...at.loop ? ['break', 'continue', 'break 2', 'continue 2', 'command break'] : []);
      if (at.plain && /die|stay/.test(go)) return see();
      return pick(() => `${test()} && ${go}`, () => `${test()} || ${go}`, () => `if ${test()}; then ${go}; fi`, () => `if ${test()}; then ${n}=${value()}; ${go}; fi`, () => `if ${test()}; then ${go}; else ${n}=${value()}; fi`,
        () => `${test()} || { ${n}=${value()}; ${go}; }`, () => `(${go})`, () => `${go} | cat`, () => `${fixed()} && ${go}`, () => `if ${fixed()}; then ${go}; fi`, () => `if ${fixed()}; then ${n}=${value()}; fi`, () => `case ${pick('W1', 'W2', '"$w"', '$w')} in ${pick('W1', 'W*', 'W2', 'x|W1')}) ${go};${pick(';', ';', rich ? '&' : ';')} *) ${n}=${value()};; esac`, () => (rich && !at.plain ? `for ((z=${roll(3)}; z${pick('<', '<=', '>', '!=')}${roll(3)}; z=9)); do ${n}=${value()}; [ $z = 9 ] && break; done` : see()), () => `for j in${pick('', ' $none', ' $w', '', ' "$none"')}; do ${pick(go, `${n}=${value()}`)}; done`, () => `${fixed()} || ${n}=${value()}`, () => (rich && !at.plain ? `${n}=${few()}; ${n}+=${pick("V1", "W1")}; if [ "$${n}" = ${pick(few(), "W1V1", "W2V1")} ]; then ${n}=${value()}; fi` : see()), () => `${n}+=\'\'`.replace(/''/, at.bare ? "''" : '""'), () => 'exec 3>&1', () => `case $${n} in ${few()}) ${go};; *) ${n}=${value()};; esac`, () => `${n}=${value()}; ${go}`, () => `${test()} && { ( ${go} ); ${n}=${value()}; }`)();
    };
    return pick(
      () => `${n}=${value()}`, () => `${n}=${value()}`, () => `${n}=${value()}`, cd, cd, cd, alias, alias, alias,
      () => pick('unalias aa 2>/dev/null', 'unalias -a', `unset ${n} 2>/dev/null`, `k=aa; alias "$k=echo B${id()}"`, `k="aa=echo B${id()}"; alias "$k"`, 'k=aa; unalias $k 2>/dev/null'),
      () => pick(`readonly ${n}`, `readonly ${n}=${value()}`, `${n}=${value()} true`, `export ${n}`, `export ${n}=${value()}`),
      () => `read -r ${n} <<EOF\n${pick(`V${id()}`, '$c', `V${id()} $d`)}\nEOF\n`,
      () => pick(`echo V${id()} | read -r ${n}`, `c=$(cd p; echo "$PWD")`, `c=$PWD`, `n=$((n+1)); ${n}=$n`, `${n}=$(( (n+3) % 2 ))`),
      () => (rich && !at.plain ? pick(`${n}=\${r[i]}`, `${n}=\${r[3-i]}`, `i=$((i%2+1))`, `((${n}=i+1))`, `${n}=\${r[i++]}; i=1`, `r=(V${id()} V${id()} V${id()} "$c")`, `read -r ${n} < <(echo V${id()})`, `declare ${n}=${value()}`, `typeset -r ${n}`) : see()),
      // 数だけを入れる変数と、計算
      () => (rich && !at.plain ? pick(`declare -i ${n}`, `declare -i ${n}=${math()}`, `declare +i ${n}`, `${n}=${math()}`, `${n}=$((${math().replace(/"/g, '')}))`, `${n}+=${math()}`, `${n}=\${r[${shell === 'zsh' ? '1' : 'i>0?0:1'}]}`, at.inside ? `local -i ${n}=${math()}` : `unset ${n} 2>/dev/null`) : see()),
      // IFS で分けて受け取るものと、ホームディレクトリを変えてからの cd
      () => pick(`IFS=${pick(',', ':', '" ,"', '')} read -r ${n} k <<EOF\n${pick('W1,W2', 'W1:W2,W3', ` W2 , V${id()}`, `V${id()},$d`)}\nEOF\n`, `IFS=, read -r k ${n} <<EOF\nW1,W2${pick(',W3', '', ',')}\nEOF\n`, `HOME=${TOP}/${pick('p', 'q')}; cd`, `HOME=${TOP}/p cd`, `HOME=${TOP}/q; cd ~/p`),
      () => (at.inside ? pick(`local ${n}`, `local ${n}=${value()}`, `${n}=$1`, `cd "$1" 2>/dev/null || ${n}=$1`) : see()),
      () => (at.inside ? pick(`${test()} && return`, `${test()} || return`, `${yes()} && return`, `if ${test()}; then return; fi`) : see()), () => (at.loop ? pick('break', 'continue', `${test()} && break`, `${test()} || continue`, `if ${test()}; then continue; fi`) : see()),
      // 次にどこへ進むかを変えるもの
      jump, jump, jump,
      () => (rich && !at.plain ? pick(`pushd ${pick('p', 'q')} >/dev/null`, `[[ -n $c ]] && ${n}=${value()}`, `${n}+=V${id()}`) : see()),
      () => (shell === 'zsh' && at.bare ? pick(`alias -g GG=V${id()}; echo x`, `alias -g GG=V${id()}`) : see()),
    )();
  };
  /** @param {number} deep @param {{ bare: boolean, inside: boolean, loop?: boolean, plain?: boolean }} at @returns {string} */
  const line = (deep, at) => {
    const inner = (own = at) => { const list = Array.from({ length: 1 + roll(3) }, () => line(deep - 1, own)); return list.reduce((a, b) => `${a}${a.endsWith('\n') ? '' : pick('\n', '\n', '; ')}${b}`); };
    // 途中の ; や閉じる言葉の前に、改行のあるものとないものを混ぜる
    const end = (/** @type {string} */ s) => (s.endsWith('\n') ? s : `${s}${pick('\n', '; ')}`);
    const call = () => (funcs.length ? `${pick(...funcs)}${pick('', ` ${value()}`, ` ${few()}`, ' p', ' "$c"', ' $d')}` : see());
    if (!deep || roll(5) < 3) return roll(5) < 2 ? see() : roll(6) ? change(at) : call();
    const shut = { bare: false, inside: false, plain: true };
    return pick(
      () => `if ${yes()}; then ${end(inner())}${pick('', `else ${end(inner())}`, `elif ${yes()}; then ${end(inner())}`)}fi`,
      () => `case ${pick('x', 'y', '$c')} in x) ${end(inner())};; *) ${end(inner())};; esac`.replace(/; ;;/g, ' ;;'),
      () => `case ${pick('$c', '$d', '"$c"', '"$1"')} in ${few()}) ${end(inner())}${stop()} ${pick('W*', '""', `${few()}|V*`, few(), rich ? `@(${few()}|${few()})` : few(), '$d')}) ${end(inner())}${stop()} ${pick('*', '*', 'V1*')}) ${end(inner())};; esac`.replace(/; (?=;[;&|])/g, ' '),
      () => `if ${test()}; then ${end(inner())}else ${end(inner())}fi`, () => `if ${test()}; then ${end(inner())}fi`,
      () => `for z in 1 2; do ${end(inner({ ...at, loop: true }))}done`, () => `for ${v()} in V${id()} V${id()}; do ${end(inner({ ...at, loop: true }))}done`, () => `for ${v()} in W1 W2 W3; do ${end(inner({ ...at, loop: true }))}done`,
      () => `m=0; while [ $m -lt 2 ]; do m=$((m+1)); ${end(inner({ ...at, loop: true }))}done`, () => `{ ${end(inner())}}`, () => `( ${end(inner({ ...at, loop: false }))})`, () => `{ ${end(inner({ ...at, loop: false }))}} | cat`,
      () => `${yes()} && { ${end(inner())}}`, () => `${yes()} || { ${end(inner())}}`,
      () => { if (at.inside || !at.bare || funcs.length > 3) return call(); const f = `f${funcs.length}`; const body = end(inner({ ...at, inside: true, loop: false })); funcs.push(f); return `${f}() { ${body}}`; },
      () => (at.bare ? `eval '${inner({ ...at, bare: false })}'` : see()),
      () => (at.bare ? `k='${inner({ ...at, bare: false })}'; eval "$k"` : see()),
      () => `eval "${v()}=${value()}"`, () => `eval "alias aa='echo B${id()}'"`.replace(/'/g, at.bare ? "'" : ''),
      () => (at.bare ? `${pick('', '', 'c=V0 ', 'env d=V0 ')}${roll(2) ? `sh -c '${inner(shut)}'` : `${shell} -c '${inner({ ...shut, plain: !rich })}'`}${pick('', ` _ ${value()}`)}` : see()),
      () => (at.bare ? `sh -c '${v()}=$${pick('1', '2', '1')}; ${inner(shut)}' _ ${value()} ${few()}` : see()),
      () => (at.bare ? `sh <<'END'\n${inner(shut)}\nEND\n` : see()),
      call,
    )();
  };
  // 外から受け取る、値の分からない変数も混ぜる。前の条件で比べた値だけが残る形を確かめる
  const lines = [`cd ${TOP}`, `c=${pick('C0', 'C0', '$1', '$(cat ../given)')}; d=${pick('D0', 'D0', '$2')}; n=0; i=1; w=W1`, 'die() { exit 1; }; stay() { ( exit 1 ); }'];
  if (shell === 'zsh' && !roll(3)) lines.push('setopt ksh_glob');
  if (rich) lines.push('r=(V1 V2 V3)', "e='^W[12]$'; g='W[13]'");
  for (let k = 7 + roll(9); k > 0; k--) lines.push(line(3, { bare: true, inside: false }));
  // 終わるときに動くもの。あとで入れた値になる
  if (!roll(3)) lines.splice(2 + roll(lines.length - 2), 0, `trap 'echo "N${id()}|\${c-@}|"; echo "D${id()}|$PWD|"' EXIT`);
  lines.push('echo "N0|${c-@}|"', 'echo "D0|$PWD|"', ...clear ? [] : ['aa K0']);
  return lines.map((l) => l.replace(/\n$/, '')).join('\n');
}

/** @type {['bash' | 'sh' | 'zsh', string, string[]][]} */
const KINDS = [['bash', '#!/bin/bash -O expand_aliases', ['-O', 'expand_aliases']], ['sh', '#!/bin/sh', []], ['zsh', '#!/bin/zsh', []]];
const SHELLS = KINDS.filter(([n]) => !spawnSync(n, ['-c', ':']).error);
const file = path.join(TOP, 'run');
/** 動かして、読み取りと比べる。比べられないものは null
 * @param {string} shell @param {string[]} opts @param {string} src @param {string[]} args */
function check(shell, opts, src, args) {
  fs.writeFileSync(file, src);
  const got = spawnSync('timeout', ['-s', 'KILL', '5', shell, ...(shell === 'zsh' ? ['-f'] : []), ...opts, file, ...args], { encoding: 'utf8', cwd: TOP, stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH, HOME: TOP }, maxBuffer: 1 << 26 });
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
        // 候補が多すぎるときは、置き換えずに「決まらない」としている
        if (!said.length && values.aliases.any && values.aliases.at(`alias:${c.node.words[0].value}`, values.aliases.line(c.node)).lost) open = true;
        continue;
      }
      // 着いたのに、着かないと答えていないか
      if (values.never(c)) { out.wrong.push(`${key} は ${real}。合わない条件の中と答えた`); continue; }
      const v = values.look(key[0] === 'N' ? 'c' : key[0] === 'M' ? 'd' : 'dir:', c);
      if (v.dead) { out.wrong.push(`${key} は ${real}。着かない所と答えた`); continue; }
      if (v.lost) open = true;
      said.push(...v.list.map((/** @type {any} */ x) => (typeof x === 'string' ? x : x[0] ? x[0].v : '')));
    }
    if (open) out.unsure++;
    else if (!said.some((x) => (key[0] === 'K' ? new RegExp(`\\b${real}\\b`).test(x) : x === real || real === '@' && x === ''))) out.wrong.push(`${key} は ${real}。候補は ${JSON.stringify(said)}`);
  }
  return out;
}
/** 違いが残るかぎり、短くする @param {string} shell @param {string[]} opts @param {string} src @param {string[]} args */
function shrink(shell, opts, src, args) {
  let list = src.split(/(?<=\n|; )/);
  for (let size = 8; size; size = size >> 1) for (let k = 2; k < list.length;) {
    const less = [...list.slice(0, k), ...list.slice(k + size)];
    const r = check(shell, opts, less.join(''), args);
    if (r && r.wrong.length) list = less; else k++;
  }
  return list.join('');
}

let bad = 0, total = 0, unsure = 0, ran = 0;
const show = Number(process.env.SHOW) || 3;
for (let t = 0; t < COUNT; t++) {
  const [shell, first, opts] = SHELLS[t % SHELLS.length];
  const src = `${first}\n${script(shell)}`;
  const args = pick([], ['W1'], ['W2', 'W1'], ['U9', 'W3'], ['', 'U8']);
  fs.writeFileSync(path.join(TOP, '..', 'given'), `${pick('W1', 'W2', 'U7')}\n`);
  const r = check(shell, opts, src, args);
  if (!r) continue;
  ran++;
  total += r.total;
  unsure += r.unsure;
  if (!r.wrong.length || ++bad > show) continue;
  const less = shrink(shell, opts, src, args);
  console.log(`違う（${shell}）: ${/** @type {any} */ (check(shell, opts, less, args)).wrong[0]}\n${args.length ? `# 引数: ${JSON.stringify(args)}\n` : ''}${less}\n`);
}
console.log(`シェルの状態: ${ran} 本、${total} か所。決まらないとしたもの ${unsure} か所\n${bad ? `${bad} 本が違う（種 ${FROM}）` : 'すべて合っている'}`);
process.exit(bad || total < ran ? 1 : 0);
