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

// ---------- 同じ入力の中の alias が、どの行で効くか ----------
// でたらめに並べたスクリプトを本物のシェルで動かして、その行で動いたものが、候補に入っているかを比べる。中身が 1 つに決まるとしたものは、それだけが動くはず
let seed = Number(process.argv[2]) || 1;
const roll = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
const pick = (...l) => l[roll(l.length)];
function script() {
  let uses = 0, bodies = 0;
  const funcs = [];
  const line = (deep) => {
    const n = pick('a', 'a', 'b');
    const inner = () => Array.from({ length: 1 + roll(3) }, () => line(deep - 1)).join(pick('\n', '; '));
    const make = () => `alias ${n}=${pick(`'say B${++bodies}'`, `"say $V B${++bodies}"`, `'say B${++bodies}' b='say B${++bodies}'`, 'b')}`;
    const use = () => `${n} U${++uses}`;
    const plain = [make, make, make, use, use, use, use, () => `unalias ${n} 2>/dev/null`, () => 'unalias -a', () => `V=${pick('p', 'q')}`, () => `eval "${make().replace(/["$]/g, '\\$&')}"`, () => `${pick('true', 'false')} ${pick('&&', '||')} ${make()}`, () => (funcs.length ? pick(...funcs) : use())];
    const nest = [() => `if ${pick('true', 'false')}; then ${inner()}; ${pick('', `else ${inner()}; `)}fi`, () => `{ ${inner()}; }`, () => `( ${inner()} )`, () => `for i in 1 2; do ${inner()}; done`, () => { const body = inner(); const f = `f${funcs.length}`; funcs.push(f); return `${f}() { ${body}; }`; }, () => `case ${pick('x', 'y')} in x) ${inner()};; esac`];
    return pick(...(deep > 0 ? [...plain, ...nest] : plain))();
  };
  return Array.from({ length: 6 + roll(8) }, () => line(2)).join('\n');
}
const has = (/** @type {string} */ name) => { try { execFileSync(name, ['-c', ':'], { stdio: 'ignore' }); return true; } catch (_) { return false; } };
const SHELLS = [['bash', '#!/bin/bash -O expand_aliases', ['-O', 'expand_aliases']], ['sh', '#!/bin/sh', []], ['zsh', '#!/bin/zsh', []]].filter(([n]) => has(/** @type {string} */ (n)));
let seen = 0, fixed = 0;
for (let t = 0; t < 240; t++) {
  const [shell, first, opts] = /** @type {[string, string, string[]]} */ (SHELLS[t % SHELLS.length]);
  const src = `${first}\nV=v\n${script()}`;
  let out = '';
  try { out = execFileSync('timeout', ['-s', 'KILL', '5', shell, ...opts], { input: src.replace(/\n/, '\nsay() { echo "$@"; }\nf0() { :; }; f1() { :; }; f2() { :; }; f3() { :; }; f4() { :; }; f5() { :; }\n'), encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }); } catch (e) { out = /** @type {any} */ (e).stdout || ''; }
  const ast = explain(src);
  for (const m of out.matchAll(/^(?:.*? )?(B\d+) (U\d+)$/gm)) {
    const c = ast.commands.find((x) => x.info.nameWord && /^[ab]$/.test(x.info.nameWord.text) && !(x.parent && x.parent.info.alias) && x.node.words[1] && x.node.words[1].value === m[2]);
    if (!c) continue;
    seen++;
    // b のように、中身がもう 1 つのエイリアスなら、その中まで見る
    const all = (/** @type {any} */ i) => (i.alias ? [i.alias.many ? '' : i.alias.text, ...i.nested.flatMap((/** @type {any} */ n) => (n.type === 'command' ? ['?'] : [n.source, ...ast.commands.filter((x) => x.info.alias && x.parent && x.parent.info === i).flatMap((x) => all(x.info))]))] : ['?']);
    const got = all(c.info);
    if (c.info.alias && !c.info.alias.many) fixed++;
    if (!got.some((x) => new RegExp(`\\b${m[1]}\\b`).test(x))) is(`${shell} の ${m[2]} で動くのは ${m[1]}\n${src}`, got, m[1]);
  }
}
is('本物のシェルと比べた数が足りる', seen > 200 && fixed > 100, true);

// ---------- 説明 ----------
const own = new Map(Object.entries({ gs: 'git status', rm: 'rm -i', up: 'sudo apt update && sudo apt upgrade -y', gl: 'git log --oneline | head', ll: 'ls -alF' }));
const tell = (src) => { const e = explain(src, { aliases: own }); const go = (l) => l.map((s) => [plain(s.text), ...(s.kids.length ? [go(s.kids)] : [])]); return go(e.steps); };
is('引数も続けて読む', tell('gs -s'), [['エイリアス gs を git status -s に置き換えて実行する', [['変更したファイルを、ステージしたもの（次のコミットに入るもの）と、まだのものが分かる短い形で表示する']]]]);
is('辞書にある名前より先に使う', tell('ll /tmp')[0][0], 'エイリアス ll を ls -alF /tmp に置き換えて実行する');
is('同じ名前を 2 度は置き換えない', tell('rm x')[0][1].length, 1);
is('参照か変更か', ['gs', 'rm x', 'up', 'gl', 'gs > a'].map((s) => { const e = explain(s, { aliases: own }); return summary(e.commands, e.asts).level; }), ['read', 'change', 'change', 'read', 'change']);
const warns = (src) => explain(src, { aliases: own }).warnings.map((w) => plain(w.text));
is('sudo のあとなどでは動かないと知らせる', ['sudo gs', 'xargs gs', 'bash -c gs', 'ssh h "gs"'].map((s) => warns(s).some((t) => /^登録したエイリアス gs は、ここでは動きません/.test(t))), [true, true, true, true]);
is('普通に使うときは何も言わない', ['gs', 'll', 'up', 'gs | gl'].map((s) => warns(s).length), [0, 0, 0, 0]);
is('危険な操作は、置き換えたあとでも知らせる', explain('zap', { aliases: new Map([['zap', 'rm -rf /']]) }).warnings[0].level, 'danger');
// 「詳しく」の、続きの引数は、もとの入力の中の場所を指す
const rows = [];
const eachRow = (l) => l.forEach((r) => { rows.push(r); eachRow(r.kids); });
eachRow(explain('gs -s "a b"', { aliases: own }).rows);
is('もとの場所を指す', rows.filter((r) => !r.detached).map((r) => [r.src, r.start, r.end]), [['gs', 0, 2], ['-s', 3, 5], ['"a b"', 6, 11]]);
is('渡さなければ、使わない', plain(explain('gs').steps[0].text), 'gs を実行する（このコマンドの説明はまだありません）');

// 同じ入力の中の alias
const level = (/** @type {string} */ s) => { const e = explain(s); return summary(e.commands, e.asts).level; };
is('上の行の alias の判定', ['alias ls="rm -rf"\nls /tmp/a', 'alias zz=rm\nzz a', 'alias ls=rm; ls a', '#!/bin/bash\nalias ls=rm\nls a', '#!/bin/sh\nalias ls=rm\nls a', "if a; then alias ls=rm; fi\nls a"].map(level), ['change', 'change', 'shell', 'shell', 'change', 'change']);
is('上の行の alias の要約', explain("alias rr='rm -r'\nrr a").steps.map((s) => [plain(s.text), ...s.kids.map((k) => plain(k.text))]), [['rm -r に、rr という別名を付ける'], ['エイリアス rr を rm -r a に置き換えて実行する', 'a を、ディレクトリなら中身ごと消す（元に戻せない）']]);
is('することが同じなら、分けない', plain(explain("if a; then alias ls='ls --color=auto'; fi\nls /tmp").steps[1].text), '/tmp の一覧を表示する');

// ---------- 読み書き ----------
is('alias の行を読む', A.read("# 設定\nalias ll='ls -alF' la=\"ls -A\"\nif true; then\r\n  alias h=\"cd $HOME/x\"\nfi\nalias q='it'\\''s'\nalias\nalias ll\nexport A=1"), [{ name: 'll', text: 'ls -alF' }, { name: 'la', text: 'ls -A' }, { name: 'h', text: 'cd $HOME/x' }, { name: 'q', text: "it's" }]);
is('書いて読むと、もとに戻る', A.read(A.lines(aliases)).map((x) => [x.name, x.text]), [...aliases]);
is('登録できないもの', [['', 'ls'], ['a b', 'ls'], ['a/b', 'ls'], ['a', ' '], ['a', 'echo "'], ['a', 'ls'], ['..', 'cd ..']].map(([n, t]) => Boolean(A.problem(n, t))), [true, true, true, true, true, false, false]);

console.log(`エイリアス: ${count} 件`);
console.log(bad ? `${bad} 件が違う` : 'すべて合っている');
process.exit(bad ? 1 : 0);
