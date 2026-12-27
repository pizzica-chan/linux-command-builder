/*
 * Tab キーでの補完（complete.js）を確かめる。使い方: node tools/test/complete.js
 * 1. 決まった書きかけで、出る候補と、足される文字を、書いてある答えと比べる
 * 2. 辞書のすべてのコマンドとサブコマンドで、出した候補を入れると、そのオプションとして読めるかを調べる
 * 3. cases.tsv のコマンドの、どの位置で押しても止まらず、候補が打った文字で始まっているかを調べる
 */
'use strict';
const fs = require('fs');
const path = require('path');
require('./load.js');
const { complete } = globalThis.CommandComplete;
const { explain } = globalThis.CommandExplain;
const { COMMANDS } = globalThis.CommandDict;
let bad = 0;
let count = 0;
const is = (what, got, want) => { count++; if (JSON.stringify(got) !== JSON.stringify(want)) { if (bad++ < 30) console.log(`違う: ${what}\n  今:   ${JSON.stringify(got)}\n  正解: ${JSON.stringify(want)}`); } };
const aliases = new Map([['ll', 'ls -l'], ['gst', 'git status']]);

// ---------- 1 ----------

// 1 回押したあとの文字列。^ はカーソルの位置
function press(text) {
  const at = text.includes('^') ? text.indexOf('^') : text.length;
  const src = text.replace('^', '');
  const r = complete(src, at, { aliases });
  const add = r.items.length === 1 ? r.items[0].text + r.items[0].tail : r.common;
  return src.slice(0, r.start) + add + src.slice(at);
}
const names = (text, n = 99) => complete(text, text.length, { aliases }).items.slice(0, n).map((x) => x.text);
const note = (text) => complete(text, text.length, { aliases }).note;

for (const [a, b] of [
  ['gi', 'git '], ['gre', 'grep '], ['git ch', 'git che'], ['git comm', 'git commit'], ['git clon', 'git clone '], ['git commit --am', 'git commit --amend '],
  ['sudo systemctl rest', 'sudo systemctl restart '], ['ls --col', 'ls --color'], ['ls --color=au', 'ls --color=auto '], ['ls -l', 'ls -l '],
  ['find . -na', 'find . -name '], ['find . -type d', 'find . -type d '], ['cat /etc/hosts', 'cat /etc/hosts'], ['cat /etc/ho', 'cat /etc/host'], ['tail -f /var/lo', 'tail -f /var/log/'],
  ['ls > /dev/nu', 'ls > /dev/null '], ['echo $HOM', 'echo $HOME'], ['echo ${HOM', 'echo ${HOME}'], ['X_1=1; echo "$X_', 'X_1=1; echo "$X_1'], ['echo "$(ls --col', 'echo "$(ls --color'],
  ['ls | gre', 'ls | grep '], ['xargs gre', 'xargs grep '], ['for f in *; do gre', 'for f in *; do grep '], ['if gre', 'if grep '], ['docker compose u', 'docker compose up '],
  ['kill -s TE', 'kill -s TERM '], ['dd i', 'dd i'], ['dd of', 'dd of'], ['dd cou', 'dd count='], ['git st^ -s', 'git st -s'], ['git sta^ -s', 'git sta -s'], ['man gre', 'man grep '],
  ['ps -o pid,pp', 'ps -o pid,ppid'], ['kubectl get po', 'kubectl get pods '], ['ip addr sh', 'ip addr show '], ['curl -X GE', 'curl -X GET '],
  ['ls', 'ls'], ['gs', 'gst '], ['gst --po', 'gst --porcelain'], ['ll --col', 'll --color'], ['cp a.txt b/c.txt && rm b/', 'cp a.txt b/c.txt && rm b/c.txt '],
  ['echo \'$HO', 'echo \'$HO'], ['gti', 'gti'], ['rm -- -r', 'rm -- -r'],
]) is(`${a} で 1 回押す`, press(a), b);
is('候補の数', [names('git ch').length > 3, names('ls -').length > 30], [true, true]);
is('よく使うものが先', names('tar -', 4), ['-c', '-x', '-t', '-f']);
is('登録したエイリアス', names('gs').includes('gst'), true);
is('値の候補', names('find . -type '), ['f', 'd', 'l', 'b', 'c', 'p', 's']);
is('何も打っていない引数', [names('ls ')[0], note('ls ')], ['-l', 'ここには「見る場所」も書けます']);
is('候補のないとき', note('gti'), '「gti」で始まるコマンドは、このツールの一覧にはありません');
is('決まった値がないとき', note('head -n '), 'ここには「行数」を書きます。決まった候補はありません');
is('ファイルを書く所', note('grep a b'), 'ここには「調べるファイル」を書きます。マシンの中のファイルは見えないので、候補を出せません');

is('もう書いたオプションは出さない', ['ls --all -', 'ls -la -', 'git log --oneline --all -', 'ls -l --'].map((t) => names(t, 999).filter((n) => /^(?:-a|-l|--all|--oneline)$/.test(n))), [['-l'], [], ['-a', '-l'], ['--all']]);
is('重ねて書けるものと、値を取るものは、後ろに出す', [names('ssh -v -', 999).slice(-1), names('ssh -p 1 -', 999).slice(-1), names('ls --all --al')], [['-v'], ['-p'], ['--almost-all', '--all']]);
is('シグナル', [names('kill -T'), names('kill -').includes('-HUP')], [['-TERM', '-TSTP'], true]);
is('条件', [names('[ -', 3), names('test -f'), names('[ $x -', 2), names('[[ -', 2), names('[[ $x -', 1), names('[ ! -', 1), names('if [ -f a ] && [ -', 1)], [['-f', '-d', '-e'], ['-f'], ['-eq', '-ne'], ['-f', '-d'], ['-eq'], ['-f'], ['-f']]);
is('権限', [names('chmod u'), names('chmod g+', 3), names('chmod +', 1), names('chmod 755 +')], [['u+', 'u-', 'u='], ['g+x', 'g+w', 'g+r'], ['+x'], []]);
is('日時の形', [names('date +', 1), names('date +%', 2), press('date "+%Y-%^'), names('date +%H:%', 1)], [['+%F'], ['%Y', '%y'], 'date "+%Y-%', ['%Y']]);
is('dd の値', [names('dd if=').includes('/dev/zero'), note('dd bs=')], [true, 'ここには「大きさ」を書きます。決まった候補はありません']);
is('- のない tar', [names('tar c'), names('tar xz', 2), names('tar czf')], [['cf', 'cz', 'cJ', 'cj', 'cv'], ['xzf', 'xzv'], []]);
is('引用符の中のコマンド', [press('sh -c "gre'), press("sh -c 'gre"), press('ssh h "ls --col'), press('watch "syste')], ['sh -c "grep ', "sh -c 'grep ", 'ssh h "ls --color', 'watch "system']);
is('引用符の中の文字', note('git commit -m "a'), 'ここには「文」を書きます。決まった候補はありません');

// ---------- 2 ----------

const known = (src, name) => {
  const c = explain(src).commands[0];
  return c.info.opts.some((o) => o.name === name || o.key === name || (o.opt && o.opt.names.includes(name)) || (o.word && o.word.value.startsWith(name))) || c.info.items.some((i) => i.type === 'opt' || i.type === 'num' || i.type === 'signal' || (i.type === 'unknown' && i.known));
};
function walk(spec, base) {
  for (const prefix of ['-', '--']) {
    const src = `${base} ${prefix}`;
    const r = complete(src, src.length);
    for (const x of r.items) {
      count++;
      if (!x.text.startsWith(prefix)) { if (bad++ < 30) console.log(`違う: ${src} の候補 ${x.text}`); continue; }
      const opt = [spec, spec.parent, spec.parent && spec.parent.parent].map((s) => s && (s === spec || s.globalAnywhere) && s.optMap.get(x.text)).find(Boolean);
      if (!opt || x.tail === '') continue;
      const value = opt.arg ? (opt.arg.choices ? opt.arg.choices[0].value : '5') : '';
      const text = `${base} ${x.text}${x.tail}${value}`;
      if (!known(text, x.text)) if (bad++ < 30 || process.env.ALL) console.log(`違う: ${text} が、オプションとして読めない`);
    }
  }
  if (spec.subMap) for (const s of new Set(spec.subMap.values())) walk(s, `${base} ${s.name}`);
}
for (const spec of new Set(COMMANDS.values())) if (spec.style !== 'test') walk(spec, spec.style === 'find' ? `${spec.name} .` : spec.name);

// ---------- 3 ----------

const t0 = Date.now();
fs.readFileSync(path.join(__dirname, 'cases.tsv'), 'utf8').split('\n').forEach((line, k) => {
  const src = line.split('\t')[0].replace(/\\n/g, '\n');
  if (!src || src.length > 200) return;
  for (let at = k % 3; at <= src.length; at += 3) {
    count++;
    let r;
    try { r = complete(src, at, { aliases }); } catch (e) { if (bad++ < 30) console.log(`止まった: ${JSON.stringify(src.slice(0, at))} ${e.message}`); continue; }
    if (r.start > at || r.prefix !== src.slice(r.start, at) && !aliases.size || r.items.some((x) => !x.text.startsWith(r.prefix)) || !r.common.startsWith(r.prefix)) if (bad++ < 30) console.log(`違う: ${JSON.stringify(src.slice(0, at))}`, r.start, r.prefix, r.common);
  }
});
const took = Date.now() - t0;
console.log(bad ? `${count} 件のうち ${bad} 件が違う` : `${count} 件とも合っている（${took} ミリ秒）`);
process.exitCode = bad ? 1 : 0;
