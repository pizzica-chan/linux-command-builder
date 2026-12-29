/*
 * exit、return、break、exec、readonly への代入の失敗などで、次にどこへ進むかの読み取りを、本物の bash と sh と zsh で確かめる。
 *   node tools/test/jumps.js [出す違いの数] [シェル]   シェルを書かなければ、3 つを並べて動かす
 * 抜け方と、それを包むものと、後ろの続け方の組み合わせを、すべて試す。動いたときの $y の値が候補になければ、違いとして出す
 * 動かすのは、代入と echo と true だけ。はじめに、動かせるプロセスの数を限る
 */
'use strict';
require('./load.js');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { explain } = globalThis.CommandExplain;
const { VarValues } = /** @type {any} */ (globalThis);
const show = Number(process.argv[2]) || 5;

const STOPS = ['exit', 'exit 1', 'return', 'return 1', 'break', 'continue', 'break 2', 'continue 2', 'exec true', 'exec 3>&1', 'command exit', 'command return', 'command break', 'command exec true', 'command -p exit', 'command -v exit', '( exit )', 'exit | cat', 'true | exit', 'eval exit', "eval 'y=5; return'", "eval 'break'", 'die', 'stay',
  'x=2', 'x=2 true', 'export x=2', 'unset x', 'eval x=2', '( x=2 )', 'for x in 1 2; do y=6; done', 'x=2 || y=7', 'x=2 y=8', 'lock', '[ $y = 9 ] || exit', '[ $y = 9 ] && exit', 'true && exit', 'false && exit', 'builtin exit', 'builtin return'];
/** @type {((s: string) => string)[]} */
const WRAPS = [
  (s) => `${s}; y=2`, (s) => `${s}\ny=2`, (s) => `{ ${s}; y=2; }`, (s) => `( ${s}; y=2 )`, (s) => `if true; then ${s}; y=2; fi`, (s) => `if false; then y=4; else ${s}; y=2; fi`, (s) => `if [ $y = 9 ]; then ${s}; y=2; fi`,
  (s) => `case $y in 1) ${s}; y=2;; *) y=4;; esac`, (s) => `for i in 1 2; do ${s}; y=2; done`, (s) => `for i in 1 2; do y=2; ${s}; y=4; done`, (s) => `for i in 1 2; do for j in 1 2; do ${s}; y=2; done; y=4; done`,
  (s) => `n=0; while [ $n -lt 2 ]; do n=$((n+1)); y=2; ${s}; y=4; done`, (s) => `for i in 1; do ( ${s}; y=2 ); y=4; done`,
  (s) => `f() { ${s}; y=2; }; f`, (s) => `f() { y=2; ${s}; y=4; }\nf`, (s) => `f() { ${s}\ny=2; }\ng() { f; y=4; }\ng`, (s) => `f() { for i in 1 2; do ${s}; y=2; done; y=4; }\nf`, (s) => `f() { ${s}; y=2; }\ny=$(f; echo 4)`, (s) => `f() { ${s}; y=2; }\nf || y=4`,
  (s) => `eval '${s.replace(/'/g, `'\\''`)}; y=2'`, (s) => `f() { eval '${s.replace(/'/g, `'\\''`)}; y=2'; y=4; }\nf`, (s) => `f() { ${s}; y=2; }\neval 'f; y=4'`,
];
const TAILS = ['', '\n[ "$y" = 2 ] && y=3', '; y=3', '\ny=3'];
const HEAD = 'readonly x=a; y=1\ndie() { exit 1; }; stay() { ( exit 1 ); }; lock() { x=2; y=6; }\n';
const LAST = '\necho "N|$y|"';

const SHELLS = ['bash', 'sh', 'zsh'];
if (!process.argv[3]) {
  for (const x of SHELLS) spawn(process.execPath, [__filename, String(show), x], { stdio: 'inherit' }).on('exit', (code) => { if (code) process.exitCode = 1; });
  return;
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jumps-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const file = path.join(dir, 'run');
let total = 0, extra = 0, bad = 0;
const shell = process.argv[3];
if (spawnSync(shell, ['-c', ':']).error) { console.log(`${shell} がないので、試さない`); process.exit(0); }
{
  const all = [];
  for (const stop of STOPS) for (const wrap of WRAPS) for (const tail of TAILS) for (const trap of ['', 'trap \'echo "T|$y|"\' EXIT\n']) {
    if (shell === 'sh' && /builtin/.test(stop) || trap && tail) continue;
    all.push(`${HEAD}${trap}${wrap(stop)}${tail}${LAST}`);
  }
  // 1 つずつ動かす
  const got = all.map((s) => { fs.writeFileSync(file, s); return spawnSync('bash', ['-c', 'ulimit -u 4000 || exit 1; exec timeout -s KILL 5 "$@"', '_', shell, ...(shell === 'zsh' ? ['-f'] : []), file], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).stdout; });
  all.forEach((s, k) => {
    const e = explain(`#!/bin/${shell}\n${s}`);
    const values = VarValues.of(e.asts, e.commands);
    for (const m of got[k].matchAll(/^([NT])\|(.*)\|$/gm)) {
      total++;
      const c = e.commands.find((x) => x.node.words.some((/** @type {any} */ w) => w.value === `${m[1]}|$y|`));
      const v = c && values.look('y', c);
      const said = v ? v.list.map((/** @type {any} */ x) => (typeof x === 'string' ? x : x[0] ? x[0].v : '')) : [];
      const why = e.errors.length ? 'エラー' : !c ? '見つからない' : values.never(c) || v.dead ? '着かないと答えた' : !v.lost && !said.includes(m[2]) ? `候補は ${JSON.stringify(said)}` : '';
      if (said.length > 1 || v && v.lost) extra++;
      if (why && process.env.LIST) console.log(`${++bad} ${shell} ${m[1]}=${m[2]} ${why} :: ${JSON.stringify(s.slice(HEAD.length, -LAST.length))}`); else if (why && ++bad <= show) console.log(`違う（${shell}）: ${m[1]} は ${m[2]}。${why}\n${s.slice(HEAD.length)}\n`);
    }
  });
}
console.log(`次にどこへ進むか（${shell}）: ${total} 通り。候補が 1 つに決まらないもの ${extra}\n${bad ? `${bad} 通りが違う` : 'すべて合っている'}`);
process.exit(bad || !total ? 1 : 0);
