// 詳しい説明の行で、引数の呼び名（「宛先のポート」「仮想マシンの名前」など）が合っているかと、
// Tab キーで出す操作の名前に、意味が付いているかを確かめる
//
//   node tools/test/words.js          … words.tsv と比べる
//   node tools/test/words.js --show   … 今の呼び名を、words.tsv の形で出す（標準入力の 1 行が 1 つのコマンド）
'use strict';
const fs = require('fs');
const path = require('path');
require('./load.js');
const { COMMANDS } = global.CommandDict;
const { complete } = global.CommandComplete;
const file = path.join(__dirname, 'words.tsv');

const plain = (t) => t.replace(/[\u0001\u0002]/g, '`');
/** コマンドの名前とオプションを除いた、行の「書いたもの」と意味 */
function names(src) {
  const found = [];
  const look = (r, depth) => { if (depth && r.kind === 'arg') found.push(`${r.src} = ${plain(r.text)}`); r.kids.forEach((k) => look(k, depth + 1)); };
  global.CommandExplain.explain(src).rows.forEach((r) => look(r, 0));
  return found;
}

if (process.argv.includes('--show')) {
  for (const src of fs.readFileSync(0, 'utf8').split('\n').filter(Boolean)) console.log([src, ...names(src)].join('\t'));
} else {
  let count = 0, bad = 0;
  const wrong = (...text) => { if (bad++ < 30) console.log(...text); };
  for (const line of fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const [src, ...want] = line.split('\t');
    const got = names(src);
    count += want.length;
    want.forEach((w, k) => { if (w !== got[k]) wrong(`違う: ${src}\n  正解: ${w}\n  結果: ${got[k]}`); });
    if (got.length > want.length) wrong(`多い: ${src}: ${got.slice(want.length).join(' / ')}`);
  }

  // 操作の名前の意味
  const walk = (spec, base) => {
    if (spec.ops || spec.acts || spec.words) {
      const roles = Array.isArray(spec.roles) ? spec.roles : [];
      const src = `${base} ${'x '.repeat(Math.max(0, roles.findIndex((r) => /^(?:操作|命令)/.test(r.name))))}`;
      const items = complete(src, src.length).items;
      for (const x of items.filter((i) => !i.text.startsWith('-'))) {
        count++;
        if (!x.desc || /undefined|[\u0001-\u0004]|\{|〈引数〉|を[へでに]|^(?:操作|命令|引数)$/.test(x.desc)) wrong(`意味がおかしい: ${src}${x.text}: ${x.desc}`);
      }
      for (const op of spec.ops || []) { count++; if (!items.some((i) => i.text === op.split(' ')[0])) wrong(`候補に出ない: ${src}${op}`); }
    }
    if (spec.subMap) for (const s of new Set(spec.subMap.values())) walk(s, `${base} ${s.name}`);
  };
  for (const spec of new Set(COMMANDS.values())) walk(spec, spec.name);
  console.log(bad ? `${count} 件のうち ${bad} 件が違う` : `${count} 件とも合っている`);
  process.exitCode = bad ? 1 : 0;
}
