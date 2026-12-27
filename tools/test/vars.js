/*
 * 変数の値の候補（var-values.js）に、本当の値が入っているかを、bash で動かして確かめる。
 *   node tools/test/vars.js [種] [本数]
 * 代入、配列、read、if、繰り返し、関数をでたらめに並べたスクリプトを作る。動かすのは、代入と echo だけ
 */
'use strict';
require('./load.js');
const { execFileSync } = require('child_process');
const { explain } = globalThis.CommandExplain;
const { VarValues } = /** @type {any} */ (globalThis);

const FROM = Number(process.argv[2]) || 1;
let seed = FROM;
const COUNT = Number(process.argv[3]) || 400;
const roll = (/** @type {number} */ n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
/** @param {...string} list */
const pick = (...list) => list[roll(list.length)];
const value = () => pick('A', 'B', '"C D"', "'E'", '1');
const name = () => pick('c', 'c', 'c', 'd');
const array = () => pick('a', 'a', 'b');
let uses = 0;
/** @type {string[]} */
let funcs = [];

// 値を見る所。U は $c、V は $d、W は配列の全部、Z は 2 つ目の要素
function use() {
  const id = uses++;
  return pick(`echo "U${id}|\${c-@}|"`, `echo "V${id}|\${d-@}|"`, `printf 'W${id}'; printf '|%s' "\${a[@]}"; echo '|'`, `echo "Z${id}|\${a[1]-@}|"`);
}
/** @param {number} deep @param {boolean} inside @returns {string} */
function block(deep, inside) {
  const out = [];
  for (let i = 1 + roll(4); i > 0; i--) out.push(line(deep, inside));
  return out.join('; ');
}
/** @param {number} deep @param {boolean} inside 関数の中か @returns {string} */
function line(deep, inside) {
  const v = name();
  const inner = () => block(deep - 1, inside);
  const plain = [
    () => `${v}=${value()}`, () => `${v}=${value()}`, () => `${v}=${value()}`, () => `${v}+=${value()}`, () => `${v}=$${name()}`,
    () => `${array()}=(${value()} ${value()})`, () => `${array()}[${roll(3)}]=${value()}`, () => `${array()}+=(${value()})`, () => `${array()}=("\${${array()}[@]}" ${value()})`,
    () => `read -r ${v} <<< ${value()}`, () => `read -ra ${array()} <<< ${pick('"X Y"', '"Z"', '"$c"')}`, () => `${v}=$(echo ${pick(value(), '$c')})`, () => `${array()}=($(echo ${value()}))`,
    () => `((${v}=${roll(9)}))`, () => pick(`let ${v}=${roll(9)}`, `: "\${${v}:=Q}"`, `unset ${v}`), () => `${pick('true', 'false')} ${pick('&&', '||')} ${v}=${value()}`,
    () => (inside ? pick(`local ${v}=${value()}`, `local ${v}`, `declare ${v}=${value()}`, `local -a ${array()}`) : use()), () => (funcs.length ? pick(...funcs) : use()), use, use, use,
  ];
  const nested = [
    () => `if ${pick('true', 'false')}; then ${inner()}; ${pick('', `else ${inner()}; `, `else ${inner()}; `)}fi`, () => `for i in 1 2; do ${inner()}; done`, () => `for ${v} in ${value()} ${value()}; do ${inner()}; done`,
    () => `case ${pick('x', 'y')} in x) ${inner()};; *) ${inner()};; esac`, () => `( ${inner()} )`, () => `{ ${inner()}; }`, () => `n=0; while ((n<2)); do n=$((n+1)); ${inner()}; done`,
    () => {
      if (inside || funcs.length > 2) return use();
      const own = `f${funcs.length}`;
      const body = block(deep - 1, true);
      funcs.push(own);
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
  const lines = t % 2 ? ['c=A; d=B; a=(A B); b=(B)'] : [];
  for (let i = 3 + roll(7); i > 0; i--) lines.push(line(3, false));
  lines.push(use());
  const src = lines.join('\n');
  let out = '';
  try { out = execFileSync('bash', ['-c', src], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000, env: { PATH: process.env.PATH } }); } catch (e) { out = String(/** @type {any} */ (e).stdout || ''); }
  /** @type {Map<string, Set<string>>} */
  const real = new Map();
  for (const l of out.split('\n')) { const m = /^([UVWZ]\d+)\|(.*)\|$/.exec(l); if (m) real.set(m[1], (real.get(m[1]) || new Set()).add(m[2])); }
  const e = explain(src);
  const values = VarValues.of(e.asts, e.commands);
  for (const c of e.commands) {
    const m = c.node.words[1] && /^([UVWZ])\d+/.exec(c.node.words[1].value);
    if (!m) continue;
    const kind = m[1];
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
