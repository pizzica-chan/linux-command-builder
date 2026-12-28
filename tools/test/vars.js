/*
 * 変数の値の候補（var-values.js）に、本当の値が入っているかを、bash で動かして確かめる。
 *   node tools/test/vars.js [種] [本数]
 * 代入、配列、read、if、繰り返し、関数、別名をでたらめに並べたスクリプトを作る。動かすのは、代入と echo だけ
 */
'use strict';
require('./load.js');
const { spawnSync } = require('child_process');
const { explain } = globalThis.CommandExplain;
const { VarValues } = /** @type {any} */ (globalThis);

const FROM = Number(process.argv[2]) || 1;
const COUNT = Number(process.argv[3]) || 400;
const roll = require('../shared/random.js')(FROM);
/** @param {...string} list */
const pick = (...list) => list[roll(list.length)];
const value = () => pick('A', 'B', '"C D"', "'E'", '1');
const name = () => pick('c', 'c', 'c', 'd');
const array = () => pick('a', 'a', 'b');
let uses = 0;
/** @type {string[]} */
let funcs = [];

// ${ } の中で、値を変えたり、一部を取り出したりする形
const FORMS = ['${c,,}', '${c^}', '${c/A/x}', '${c//[A-C]/y}', '${c%B}', '${c#*C}', '${c%% *}', '${c:0:1}', '${c: -1}', '${c:-Q}', '${c:+P}', '${#c}', '${a[-1]}', '${a[*]:1}', '${a[*]:0:2}', '${a[*]: -2}', '${a[*],,}', '${a[*]/A/z}', '${#a[@]}', '${b[*]}', '${!k}', '$c$d', '${a[0]}x', '$1', '${2:-N}', '$*', '${*:2}',
  '${c@Q}', '${c@E}', '${c@L}', '${a[*]@Q}', '${a[*]@u}', '${a[1]@Q}', '${*@Q}', '${c@P}', '${a[*]@P}', '${a[0]@P}', '${m[x]}', '${m[y]}', '${m[$c]}', '${m["C D"]-@}', '${m[*]}', '${#m[@]}', '${m[x]@Q}', '${m[x],,}', '${a[$j]}'];
// 値を見る所。U は $c、V は $d、W は配列の全部、Z は 2 つ目の要素、Y は FORMS のどれか
function use() {
  const id = uses++;
  if (roll(3) === 0) return `echo "Y${id}|${FORMS[roll(FORMS.length)]}|"`;
  return pick(`echo "U${id}|\${c-@}|"`, `echo "V${id}|\${d-@}|"`, `printf 'W${id}'; printf '|%s' "\${a[@]}"; echo '|'`, `echo "Z${id}|\${a[1]-@}|"`);
}
/** @param {number} deep @param {boolean} inside @returns {string} */
function block(deep, inside) {
  const out = [];
  for (let i = 1 + roll(4); i > 0; i--) out.push(line(deep, inside));
  return out.join('; ');
}
const call = () => `${pick(...funcs)}${pick('', '', ` ${value()}`, ' "$c" B', ' c', ' "$@"', ' "${a[@]}"')}`;
/** @param {number} deep @param {boolean} inside 関数の中か @returns {string} */
function line(deep, inside) {
  const v = name();
  const inner = () => block(deep - 1, inside);
  const plain = [
    () => `${v}=${value()}`, () => `${v}=${value()}`, () => `${v}=${value()}`, () => `${v}+=${value()}`, () => `${v}=$${name()}`,
    () => `${array()}=(${value()} ${value()})`, () => `${array()}[${roll(3)}]=${value()}`, () => `${array()}+=(${value()})`, () => `${array()}=({A,B} x{1..2})`, () => `${array()}=("\${${array()}[@]}" ${value()})`,
    () => `read -r ${v} <<< ${value()}`, () => `read -ra ${array()} <<< ${pick('"X Y"', '"Z"', '"$c"')}`, () => `${v}=$(echo ${pick(value(), '$c')})`, () => `${array()}=($(echo ${value()}))`,
    // $( ) とほかの文字をつないだもの
    () => pick(`${v}="X$(echo ${value()}) $(echo "$c")"`, `${v}=x\`echo ${value()}\``, `${v}+=$(echo ${value()})`, `${v}+="$(echo "$d" B)"`, `${array()}=("$(echo A)B" x$(echo ${value()}))`, `${v}="\${c:-$(echo Q)}"`, `${v}="$(echo "$d" B)-$c"`, `${v}='$d $(echo A)'`, `${array()}=('$d' '$(echo A)')`),
    () => `((${v}=${roll(9)}))`, () => pick(`let ${v}=${roll(9)}`, `: "\${${v}:=Q}"`, `unset ${v}`), () => `${pick('true', 'false')} ${pick('&&', '||')} ${v}=${value()}`,
    () => (inside ? pick(`local ${v}=${value()}`, `local ${v}`, `declare ${v}=${value()}`, `local -a ${array()}`) : use()), () => (funcs.length ? call() : use()), use, use, use,
    () => pick(`${array()}[-1]=${value()}`, `${array()}[0]+=${value()}`, `${array()}[\${#a[@]}]=${value()}`, `unset '${array()}[1]'`, `unset ${array()}`), () => `printf -v ${v} ${pick('%s', 'x%s')} ${value()}`,
    () => pick(`k=${name()}`, `k='a[0]'`, `k=a; declare -n r=$k; r[0]=${value()}; unset -n r`, `declare -n r=${name()}; r=${value()}; unset -n r`, `declare -n r='a[1]'; r=${value()}; unset -n r`),
    () => pick(`m[${pick('x', 'y', '$c', '"C D"')}]${pick('=', '+=')}${value()}`, `m=([x]=${value()} [y]=${value()})`, `m=([$c]=${value()} ["C D"]=$d)`, `m=(x ${value()} y ${value()})`, `m+=([y]=${value()})`, `unset 'm[${pick('x', 'y')}]'`, inside ? `local -A m=([x]=${value()})` : `m=()`),
    () => pick(`j=${roll(3)}`, `a[$j]=${value()}`, `a[$j]+=${value()}`),
    () => pick(`set -- ${value()} ${value()}`, `set -- "$@" ${value()}`, 'shift'), () => (funcs.length ? pick(`${call()} | cat`, `${call()} & wait`, `x=$(${call()}); echo "$x"`, `( ${call()} )`, `true && ${call()} & wait`, `unset -f ${pick(...funcs)}`) : use()),
  ];
  const nested = [
    () => `if ${pick('true', 'false')}; then ${inner()}; ${pick('', `else ${inner()}; `, `else ${inner()}; `)}fi`, () => `for i in 1 2; do ${inner()}; done`, () => `for ${v} in ${pick(`${value()} ${value()}`, '"${a[@]}"', '"$c" E', '$(echo A B)', '"$(echo A)" x$(echo "$c")', '{A,B}', 'x{A,B}{1..2} "$c"')}; do ${inner()}; done`,
    () => `case ${pick('x', 'y')} in x) ${inner()};; *) ${inner()};; esac`, () => `( ${inner()} )`, () => `{ ${inner()}; }`, () => `n=0; while ((n<2)); do n=$((n+1)); ${inner()}; done`,
    () => { const what = pick(`$'A\nB C'`, '"$c"', '"X"'); const ask = `${pick('', 'IFS= ')}read -r ${pick(v, v, `${v} k`)}`; return pick(`while ${ask}; do ${inner()}; done <<< ${what}`, `echo ${what} | while ${ask}; do ${inner()}; done`, `{ ${ask}; ${ask}; ${inner()}; } <<< ${what}`); },
    () => {
      if (inside || funcs.length > 2 && roll(2)) return use();
      // ときどき、同じ名前で作り直す
      const again = funcs.length > 0 && (funcs.length > 2 || roll(3) === 0);
      const own = again ? pick(...funcs) : `f${funcs.length}`;
      const body = pick('', '', `local -n q=${pick('$1', 'a')}; q=${value()}; `) + block(deep - 1, true);
      if (!again) funcs.push(own);
      return `${own}(){ ${body}; }`;
    },
  ];
  const all = deep > 0 ? [...plain, ...nested] : plain;
  return all[roll(all.length)]();
}

let bad = 0, total = 0, unsure = 0;
for (let t = 0; t < COUNT; t++) {
  uses = 0;
  funcs = [];
  const lines = ['declare -A m'];
  if (t % 2) lines.push('c=A; d=B; a=(A B); b=(B); k=c; set -- A "C D"');
  // 関数を呼ぶ所を増やす
  if (t % 4 > 1) { const body = block(2, true); funcs.push('f0'); lines.push(`f0(){ ${body}; }`); }
  for (let i = 3 + roll(7); i > 0; i--) lines.push(line(3, false));
  lines.push(use());
  const src = lines.join('\n');
  // 自分を呼び続ける関数ができることがある。深さを限って、途中で止まったものは比べない。b[-1]=x がエラーになったものも、その行の残りが動かないので、比べない。timeout は、裏で動いているものもまとめて止める
  const ran = spawnSync('timeout', ['-s', 'KILL', '5', 'bash', '-c', `FUNCNEST=6\n${src}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH } });
  if (ran.status === null || ran.status === 137 || /function nesting level|bad array subscript|invalid indirect expansion/.test(ran.stderr || '')) continue;
  const out = ran.stdout || '';
  /** @type {Map<string, Set<string>>} */
  const real = new Map();
  for (const l of out.split('\n')) { const m = /^([UVWYZ]\d+)\|(.*)\|$/.exec(l); if (m) real.set(m[1], (real.get(m[1]) || new Set()).add(m[2])); }
  const e = explain(src);
  const values = VarValues.of(e.asts, e.commands);
  for (const c of e.commands) {
    const m = c.node.words[1] && /^([UVWYZ])\d+/.exec(c.node.words[1].value);
    if (!m) continue;
    const kind = m[1];
    if (kind === 'Y') {
      const text = c.node.words[1].value.split('|')[1];
      const all = values.fill(text, c);
      // $c$d のように、つないだものは、値が 1 つずつ分かるか
      const parts = text === '$c$d' ? ['$c', '$d'] : [text.replace(/x$/, '')];
      for (const r of real.get(m[0]) || []) {
        total++;
        // 候補は 20 個まで
        if (all.length >= 20 || parts.some((/** @type {string} */ p) => !values.clear(p, c))) { unsure++; continue; }
        if (all.includes(r)) continue;
        if (++bad < 4) console.log(`違う: ${m[0]} の ${text} は ${JSON.stringify(r)}。候補は ${JSON.stringify(all)}\n${src}\n`);
      }
      continue;
    }
    const { list, lost } = values.look(kind === 'U' ? 'c' : kind === 'V' ? 'd' : 'a', c);
    const shown = list.map((/** @type {any} */ x) => {
      if (kind === 'W') return (typeof x === 'string' ? [x] : x.filter(Boolean).map((/** @type {any} */ i) => i.v)).join('|');
      if (typeof x === 'string') return kind === 'Z' ? '@' : x;
      const item = x[kind === 'Z' ? 1 : 0];
      return item ? item.v : '@';
    });
    for (const r of real.get(m[0]) || []) {
      total++;
      if (lost) { unsure++; continue; }
      if (shown.includes(r) || r === '@' && shown.includes('')) continue;
      if (++bad < 4) console.log(`違う: ${m[0]} は ${JSON.stringify(r)}。候補は ${JSON.stringify(shown)}\n${src}\n`);
    }
  }
}
console.log(`変数の値: ${COUNT} 本、${total} か所。決まらないとしたもの ${unsure} か所\n${bad ? `${bad} 件が違う（種 ${FROM}）` : 'すべて合っている'}`);
process.exit(bad ? 1 : 0);
