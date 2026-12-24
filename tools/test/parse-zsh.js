/*
 * zsh として読んだときの構文解析を、本物の zsh と照らし合わせる。コマンドは実行しない。
 *   1. 構文の誤りの判定が zsh -n と同じか（zsh がなければ、parse-zsh.json に書いてある判定と比べる）
 *   2. 何も決めずに読んだとき、zsh の書き方か bash の書き方かを正しく見分けるか
 * 使い方: node tools/test/parse-zsh.js
 */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
require('../../shell-parse.js');

const { parse } = globalThis.ShellParse;
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'parse-zsh.json'), 'utf8'));
let failed = 0;
const ng = (kind, src, detail) => { failed++; console.log(`NG ${kind}: ${JSON.stringify(src)}\n   ${detail}`); };
const has = spawnSync('zsh', ['-fc', 'true']).status === 0;

// zsh -n は読むだけで、実行しない
for (const [list, want] of [[cases.valid, true], [cases.invalid, false]]) {
  for (const src of list) {
    const text = `\n${src}\n`;
    if (has && (spawnSync('zsh', ['-fn'], { input: text }).status === 0) !== want) ng('事例', src, `zsh の判定は${want ? '誤り' : '正しい'}`);
    const { errors } = parse(text, 0, true);
    if (!errors.length !== want) ng('誤りの判定', src, `zsh: ${want ? '正しい' : '誤り'}、ツール: ${errors.map((e) => e.message).join(' / ') || '正しい'}`);
  }
}
for (const src of cases.zsh) if (!parse(src).zsh) ng('見分け', src, 'zsh の書き方なのに、bash として読んだ');
for (const src of cases.bash) if (parse(src).zsh) ng('見分け', src, 'bash の書き方なのに、zsh として読んだ');

// 途中まで書いた文字列でも、止まったり例外になったりしない
let prefixes = 0;
for (const src of [...cases.valid, ...cases.invalid, ...cases.zsh]) {
  for (let k = 0; k <= src.length; k++) {
    prefixes++;
    const part = src.slice(0, k);
    try {
      const { ast, errors } = parse(part, 0, true);
      for (const e of errors) if (e.start < 0 || e.end > part.length || e.start > e.end) ng('誤りの位置', part, JSON.stringify(e));
      if (ast.end > part.length) ng('範囲', part, `${ast.end}`);
    } catch (e) { ng('例外', part, e.stack.split('\n').slice(0, 3).join(' ')); }
  }
}
console.log(`zsh の構文 ${cases.valid.length + cases.invalid.length} 件、見分け ${cases.zsh.length + cases.bash.length} 件、書きかけ ${prefixes} 件: ${failed ? `${failed} 件が違う` : 'すべて同じ'}`);
process.exit(failed ? 1 : 0);
