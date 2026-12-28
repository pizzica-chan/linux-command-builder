/*
 * 変数の値が、いくつのどんな言葉に分かれるかを、本物の bash と zsh で確かめる。使い方: node tools/shared/split-shell.js [通り] [種]
 * IFS、setopt shwordsplit、emulate、zsh の ${=c} や ${(s.:.)c}、引用符、if や関数や ( ) の中での変更を、組み合わせて作る。
 * 動かすのは printf だけ。bash か zsh がなければ、そちらは飛ばす。
 */
'use strict';
const path = require('path');
const cp = require('child_process');
const root = path.join(__dirname, '..', '..');
const load = require(path.join(root, 'tools', 'test', 'load.js'));
if (typeof load.load === 'function') load.load();
const { CommandList } = /** @type {any} */ (globalThis);

const many = Number(process.argv[2]) || 600;
const seed = Number(process.argv[3]) || Date.now() % 1e9;
let state = seed;
const next = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** @template T @param {T[]} l @returns {T} */
const pick = (l) => l[Math.floor(next() * l.length)];

const VALUES = ['-a -b', '-a:-b', ' -a  b ', ':-a::b:', '-a : b', '-a,b:c', '-a', '', ' ', ':', '-a\tb', '-a\nb c', 'a b'];
const IFSES = ["IFS=:", "IFS=' :'", "IFS=", "IFS=,", "IFS=$'\\n'", 'O=$IFS; IFS=:; IFS=$O', 'IFS=:; unset IFS', '(IFS=:)', 'f() { IFS=:; }; f', 'f() { local IFS=:; }; f', 'if true; then IFS=:; fi', 'IFS=: read q <<< x', ':'];
const MODES = ['setopt shwordsplit', 'setopt SH_WORD_SPLIT', 'setopt shwordsplit; unsetopt sh_word_split', 'emulate sh', 'emulate zsh', 'emulate -R ksh', 'emulate csh', 'set -y', 'set -o shwordsplit', '(setopt shwordsplit)', 'g() { emulate -L sh; }; g', 'g() { setopt shwordsplit; }; g', 'if false; then setopt shwordsplit; fi', ':', ':', ':'];
const USES = { bash: ['$c', '"$c"', '${c}', '$c:x', 'x$c', '${n:-$c}'], zsh: ['$c', '"$c"', '$=c', '${=c}', '"${=c}"', '${==c}', '${(s.:.)c}', '${(s: :)c}', '${(f)c}', '$~c', '${=c}x', '$c:x'] };
const quote = (/** @type {string} */ v) => `$'${v.replace(/\t/g, '\\t').replace(/\n/g, '\\n')}'`;

let bad = 0;
for (const shell of /** @type {('bash' | 'zsh')[]} */ (['bash', 'zsh'])) {
  if (cp.spawnSync(shell, ['-c', ':']).error) { console.log(`${shell} がないので、飛ばす`); continue; }
  const set = new Set();
  for (let k = 0; k < many * 3 && set.size < many; k++) set.add([...(shell === 'zsh' ? [pick(MODES)] : []), pick(IFSES), `c=${quote(pick(VALUES))}`, `printf '<%s>' ${pick(USES[shell])} end`].join('; '));
  const list = [...set];
  const got = cp.spawnSync(shell, [...(shell === 'zsh' ? ['-f'] : []), '-s'], { input: list.map((t) => `( eval ${`'${t.replace(/'/g, "'\\''")}'`} ) 2>/dev/null; printf '\\1'\n`).join(''), encoding: 'utf8', timeout: 60000 }).stdout.split('\u0001');
  let known = 0;
  list.forEach((t, i) => {
    /** @type {any} */
    let own = null;
    CommandList.read(t, (/** @type {any} */ x) => {
      const c = x.commands[x.commands.length - 1];
      const w = c.node.words[2];
      own = w && w.dynamic ? x.values().pieces(w, c) : null;
    }, shell === 'zsh');
    if (!own) return;
    known++;
    const show = (/** @type {string[]} */ l) => [...l, 'end'].map((v) => `<${v}>`).join('');
    // はじめと終わりの空の言葉は、zsh だけに残るものがある。することは変わらないので、比べない
    const plain = (/** @type {string} */ v) => v.replace(/(?:<>)+(?=<end>$)/, '');
    const all = own.list.map(show).map(plain);
    if (!all.includes(plain(got[i])) && !own.lost || all.length > 1 && !/if /.test(t)) { bad++; if (bad <= 20) console.log(`違う（${shell}）: ${t}\n   本物 ${JSON.stringify(got[i])}\n   結果 ${JSON.stringify(all)}`); }
  });
  console.log(`${shell}: ${list.length} 通り（種 ${seed}）、値が分かったもの ${known}`);
}
console.log(bad ? `${bad} 件が違う` : 'すべて合っている');
process.exitCode = bad ? 1 : 0;
