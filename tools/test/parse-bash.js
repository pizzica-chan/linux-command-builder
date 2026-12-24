/*
 * 構文解析を本物の bash と照らし合わせる。コマンドは実行しない。
 *   1. 構文の誤りの判定が bash -n と同じか
 *   2. 単語の分け方と引用符の外し方が bash と同じか（シェルの関数で、受け取った引数をそのまま出す）
 * 使い方: node tools/test/parse-bash.js
 */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
require('../../shell-parse.js');

const { parse } = globalThis.ShellParse;
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'parse-cases.json'), 'utf8'));
let failed = 0;
const ng = (kind, src, detail) => { failed++; console.log(`NG ${kind}: ${JSON.stringify(src)}\n   ${detail}`); };

// bash -n は読むだけで、実行しない
function bashAccepts(src) {
  const r = spawnSync('bash', ['-n', '-c', src], { encoding: 'utf8' });
  return r.status === 0 && !/warning: here-document/.test(r.stderr);
}

for (const src of [...cases.valid, ...cases.invalid]) {
  const ours = parse(src, 0, false).errors;
  const bash = bashAccepts(src);
  if (cases.valid.includes(src) !== bash) ng('事例', src, `bash の判定は${bash ? '正しい' : '誤り'}`);
  if ((ours.length === 0) !== bash) ng('誤りの判定', src, `bash: ${bash ? '正しい' : '誤り'}、ツール: ${ours.map((e) => e.message).join(' / ') || '正しい'}`);
}

// 引数を区切って出すだけの関数を呼ぶ。words には、展開で値が変わる書き方と、ほかのコマンドを動かす書き方を入れない
for (const src of cases.words) {
  const { ast, errors } = parse(`f ${src}`, 0, false);
  const words = ast.items[0].node.cmds[0].words.slice(1);
  if (errors.length || ast.items.length !== 1 || words.some((w) => w.dynamic || w.glob || w.brace || w.tilde)) {
    ng('事例', src, '展開のない 1 つのコマンドだけを書く');
    continue;
  }
  const r = spawnSync('bash', ['--norc', '-c', `f() { printf '%s\\0' "$@"; }\nf ${src}`], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  const want = r.stdout.split('\0').slice(0, -1);
  const got = words.map((w) => w.value);
  if (JSON.stringify(want) !== JSON.stringify(got)) ng('単語', src, `bash: ${JSON.stringify(want)}\n   ツール: ${JSON.stringify(got)}`);
}

// 途中まで書いた文字列でも、止まったり例外になったりしない
let prefixes = 0;
for (const src of [...cases.valid, ...cases.invalid, ...cases.words]) {
  for (let k = 0; k <= src.length; k++) {
    prefixes++;
    const part = src.slice(0, k);
    try {
      const { ast, errors } = parse(part);
      for (const e of errors) if (e.start < 0 || e.end > part.length || e.start > e.end) ng('誤りの位置', part, JSON.stringify(e));
      if (ast.end > part.length) ng('範囲', part, `${ast.end}`);
    } catch (e) { ng('例外', part, e.stack.split('\n').slice(0, 3).join(' ')); }
  }
}
console.log(`構文 ${cases.valid.length + cases.invalid.length} 件、単語 ${cases.words.length} 件、書きかけ ${prefixes} 件: ${failed ? `${failed} 件が違う` : 'すべて同じ'}`);
process.exit(failed ? 1 : 0);
