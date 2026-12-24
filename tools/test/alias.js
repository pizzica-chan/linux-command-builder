/* 登録したエイリアスの読み取りと置き換えを確かめる。使い方: node tools/test/alias.js（bash が要る） */
'use strict';
require('./load.js');
const { execFileSync } = require('child_process');
const { explain } = globalThis.CommandExplain;
const { summary } = globalThis.CommandEffect;
const A = globalThis.CommandAliases;
let bad = 0;
let count = 0;
const plain = (s) => (s || '').replace(/[\u0001\u0002]/g, '');
const is = (what, got, want) => { count++; const g = JSON.stringify(got); const w = JSON.stringify(want); if (g !== w) { bad++; console.log(`違う: ${what}\n   結果 ${g}\n   正解 ${w}`); } };

// ---------- 置き換えが、本物の bash と同じか ----------
// show は、受け取った引数を [ ] で囲んで出す関数。エイリアスを使って動かした結果と、置き換えた文字を動かした結果を比べる
const LIST = { a: 'show 1 2', b: 'a 3', c: 'show c; show d', d: 'show "x  y" ', e: 'show e ', f: 'show f', show: 'show S', p: 'show p | cat', x1: 'x2 l', x2: 'x1 r', q: "show 'it'\\''s'", v: 'show $V', '..': 'show up' };
const aliases = new Map(Object.entries(LIST));
const bash = (text) => execFileSync('bash', ['-c', text], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const HEAD = 'show() { printf "[%s]" "$@"; echo; }\nx1() { show x1 "$@"; }\nx2() { show x2 "$@"; }\nV="1 2"\n';
/** @param {any} info */
const flat = (info) => {
  // 中のエイリアスも、すべて置き換えた文字にする
  const n = info.nested[0];
  let out = info.alias.source;
  const found = [];
  globalThis.ShellParse.eachSimple(n.ast, (y) => found.push(y));
  for (const y of found.sort((l, r) => r.start - l.start)) {
    const i = infos.get(y);
    if (i && i.alias) out = out.slice(0, y.words[0].start) + flat(i) + out.slice(y.words[y.words.length - 1].end);
  }
  return out;
};
let infos = new Map();
for (const src of ['a', 'a x "y z"', 'b 4', 'c 9', 'd f', 'd f g', 'd a', 'e f', 'e zz', 'show 5', 'p', 'x1', 'x2 9', 'q', 'v w', '.. 1', '"a" 2>/dev/null', '\\a 2>/dev/null', 'V=3 a', 'a;b', 'if a; then f; fi', 'echo $(f)', 'f a', 'e e f']) {
  const e = explain(src, { aliases });
  infos = new Map(e.commands.map((c) => [c.node, c.info]));
  let text = src;
  for (const c of e.commands.filter((x) => !x.detached && x.info.alias).sort((l, r) => r.node.start - l.node.start)) text = text.slice(0, c.info.nameWord.start) + flat(c.info) + text.slice(c.node.words[c.node.words.length - 1].end);
  const run = (/** @type {string} */ t) => { try { return bash(t); } catch (_) { return '失敗'; } };
  is(`bash と同じ: ${src}  → ${text}`, run(`${HEAD}${text}`), run(`${HEAD}shopt -s expand_aliases\n${A.lines(aliases)}\n${src}`));
}

// ---------- 説明 ----------
const own = new Map(Object.entries({ gs: 'git status', rm: 'rm -i', up: 'sudo apt update && sudo apt upgrade -y', gl: 'git log --oneline | head', ll: 'ls -alF' }));
const tell = (src) => { const e = explain(src, { aliases: own }); const go = (l) => l.map((s) => [plain(s.text), ...(s.kids.length ? [go(s.kids)] : [])]); return go(e.steps); };
is('引数も続けて読む', tell('gs -s'), [['エイリアス gs を git status -s に置き換えて実行する', [['変更したファイルを、ステージしたもの（次のコミットに入るもの）と、まだのものが分かる短い形で表示する']]]]);
is('辞書にある名前より先に使う', tell('ll /tmp')[0][0], 'エイリアス ll を ls -alF /tmp に置き換えて実行する');
is('同じ名前を 2 度は置き換えない', tell('rm x')[0][1].length, 1);
is('参照か変更か', ['gs', 'rm x', 'up', 'gl', 'gs > a'].map((s) => { const e = explain(s, { aliases: own }); return summary(e.commands, e.asts).level; }), ['read', 'change', 'change', 'read', 'change']);
const warns = (src) => explain(src, { aliases: own }).warnings.map((w) => plain(w.text));
is('sudo のあとなどでは動かないと知らせる', ['sudo gs', 'xargs gs', 'bash -c gs', 'ssh h "gs"'].map((s) => warns(s).some((t) => /^登録したエイリアス gs は、ここでは動きません/.test(t))), [true, true, true, true]);
is('ふつうに使うときは何も言わない', ['gs', 'll', 'up', 'gs | gl'].map((s) => warns(s).length), [0, 0, 0, 0]);
is('危険な操作は、置き換えたあとでも知らせる', explain('zap', { aliases: new Map([['zap', 'rm -rf /']]) }).warnings[0].level, 'danger');
// 「くわしく」の、続きの引数は、もとの入力の中の場所を指す
const rows = [];
const eachRow = (l) => l.forEach((r) => { rows.push(r); eachRow(r.kids); });
eachRow(explain('gs -s "a b"', { aliases: own }).rows);
is('もとの場所を指す', rows.filter((r) => !r.detached).map((r) => [r.src, r.start, r.end]), [['gs', 0, 2], ['-s', 3, 5], ['"a b"', 6, 11]]);
is('渡さなければ、使わない', plain(explain('gs').steps[0].text), 'gs を実行する（このコマンドの説明はまだありません）');

// ---------- 読み書き ----------
is('alias の行を読む', A.read("# 設定\nalias ll='ls -alF' la=\"ls -A\"\nif true; then\r\n  alias h=\"cd $HOME/x\"\nfi\nalias q='it'\\''s'\nalias\nalias ll\nexport A=1"), [{ name: 'll', text: 'ls -alF' }, { name: 'la', text: 'ls -A' }, { name: 'h', text: 'cd $HOME/x' }, { name: 'q', text: "it's" }]);
is('書いて読むと、もとに戻る', A.read(A.lines(aliases)).map((x) => [x.name, x.text]), [...aliases]);
is('登録できないもの', [['', 'ls'], ['a b', 'ls'], ['a/b', 'ls'], ['a', ' '], ['a', 'echo "'], ['a', 'ls'], ['..', 'cd ..']].map(([n, t]) => Boolean(A.problem(n, t))), [true, true, true, true, true, false, false]);

console.log(`エイリアス: ${count} 件`);
console.log(bad ? `${bad} 件が違う` : 'すべて合っている');
process.exit(bad ? 1 : 0);
