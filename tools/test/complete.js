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
  const add = r.items.length === 1 && !r.shy ? r.items[0].text + r.items[0].tail : r.common;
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
  ['ls', 'ls'], ['gs', 'gs'], ['gst', 'gst '], ['gst --po', 'gst --porcelain'], ['ll --col', 'll --color'], ['cp a.txt b/c.txt && rm b/', 'cp a.txt b/c.txt && rm b/c.txt '],
  ['echo \'$HO', 'echo \'$HO'], ['gti', 'gti'], ['rm -- -r', 'rm -- -r'],
  // 計算の式の中には、変数だけを書ける
  ['len=1; echo $((le', 'len=1; echo $((len'], ['len=1; echo $(( (1 + le', 'len=1; echo $(( (1 + len'], ['len=1; ((le', 'len=1; ((len'], ['len=1; for ((i=0; i<le', 'len=1; for ((i=0; i<len'], ['len=1; a[le', 'len=1; a[len'], ['((gre); gre', '((gre); grep '],
  ['echo $((gre', 'echo $((gre'], ['echo $((1+2)) | gre', 'echo $((1+2)) | grep '],
]) is(`${a} で 1 回押す`, press(a), b);
// 短いオプションのまとまり
is('ls -la の候補', names('ls -la').includes('-lah') && names('ls -la').includes('-la') === false, true);
is('ls -la の注記', note('ls -la'), 'ここまでで、使えるオプションの組み合わせです。続けて、ほかの短いオプションもまとめて書けます');
is('ls -lz の注記', note('ls -lz'), 'まとめて書いたうちの「-z」は、このツールの一覧にはありません');
is('tar -czf の注記', note('tar -czf'), '「-f」のあとには「ファイル」を書きます');
is('tar -ct の注記', note('tar -ct'), '「-c」と「-t」は一緒に使えないので、どちらかを消してください');
// 引数のあとはオプションにならないコマンドと、-- のあと
is('オプションにならない所', ['echo -- ', 'echo a -', 'npx foo -', 'timeout 5 -', 'docker run ubuntu -', 'mosh h -', 'ls -- -'].map((t) => names(t).length), [0, 0, 0, 0, 0, 0, 0]);
// find の -- は、探す場所より前だけに書ける
is('find の -- のあと', ['find . -- ', 'find . -- -', 'find . -name x -- -t'].map((t) => names(t).length), [0, 0, 0]);
is('find の -- のあとの注記', note('find . -- '), '「--」は、探す場所より前にしか書けません。消してください');
// サブコマンドより前に書くと、エラーになるもの
is('サブコマンドの前の --', ['gh -- ', 'gh pr -- m', 'docker container -- '].map(note), ['', '', ''].map(() => '「--」より後ろは、サブコマンドになりません。「--」を消してください'));
is('docker -- のあと', names('docker -- p').length > 0, true);
is('docker にない --connection のあと', note('docker --connection x '), '「--connection」は、docker にはないオプションです（podman のオプション）。消してください');
is('podman の --connection のあと', note('podman --connection x '), '');
is('gh --squash のあと', ['gh --squash ', 'gh --squash pr ', 'gh --squash pr merge ', 'kubectl --force '].map(note), ['--squash', '--squash', '--squash', '--force'].map((n) => `「${n}」は、サブコマンドのあとに書きます。ここからは消してください`));
is('値を取る共通のオプションのあと', ['npm --prefix app ', 'svn --config-dir a ', 'podman --connection a ', 'gh -L 5 ', 'kubectl -f x '].map((t) => names(t).length > 0 && !note(t)), [true, true, true, true, true]);
is('一緒に書けないものを書いたあと', ['tar -ct ', 'tar -c -t -'].map(note), Array(2).fill('「-c」と「-t」は一緒に使えないので、どちらかを消してください'));
is('オプションになる所', ['echo -', 'npx -', 'timeout -', 'docker run -it -', 'ssh h -', 'find -- ', 'ls a -'].map((t) => names(t).length > 0), [true, true, true, true, true, true, true]);
// 構文の言葉。その場所に書けるものだけを、コマンドより先に出す
for (const [a, b] of [
  ['if true; th', 'if true; then '], ['if a; then b; els', 'if a; then b; else '], ['while a; do b; don', 'while a; do b; done'], ['for f i', 'for f in '], ['for f in a; d', 'for f in a; do '], ['case $x i', 'case $x in '],
  ['case a in b) c;; es', 'case a in b) c;; esac'], ['x=$(if a; th', 'x=$(if a; then '], ['sh -c "if a; th', 'sh -c "if a; then '], ['for ((i=0;i<3;i++)); d', 'for ((i=0;i<3;i++)); do '], ['whil', 'while '], ['echo the', 'echo the'], ['# if a; th', '# if a; th'], ['th', 'th'], ['sudo whil', 'sudo whil'],
]) is(`${a} で 1 回押す`, press(a), b);
is('構文の言葉の場所', [names('if a; then b; ', 3), names('if a; then b; else c; ', 1), names('while a; do b; d', 1), names('while a; d', 1), names('for f '), names('for f in a; '), names('for f x'), names('if a; then\n  fi', 1), names('if t').includes('then'), names('case a in ')],
  [['elif', 'else', 'fi'], ['fi'], ['done'], ['do'], ['in', 'do'], ['do'], [], ['fi'], false, ['*)', 'esac']]);
is('スクリプトの構文の言葉', ['if a\nth', 'if a\nthen', 'while a; do\n  b\ndon', 'if [[ -f a ]]; th'].map((t) => { const x = complete(t, t.length, { script: true, zsh: /\[\[/.test(t) }).items; return x.length === 1 && x[0].text + x[0].tail; }), ['then', 'then ', 'done', 'then']);
// スクリプトの中の名前。コメントや文字列の中のものは出さない
{
  const mine = (t) => complete(t, t.length, { script: true }).items.filter((x) => /^このスクリプト/.test(x.desc)).map((x) => x.text);
  is('スクリプトの変数', mine('# FOO=1\ncat <<E\nBAR=2\nE\necho "x HOGE=3"\nread -r -p "name: " A B\nread -ra ARR\nexport E1 E2=1\nfor ((j=0;j<3;j++)); do :; done\nselect s in a; do echo $').sort(), ['A', 'ARR', 'B', 'E1', 'E2', 'j', 's']);
  const t = 'zeta() { :; }\na && alpha() { :; }\n# no() { }\ncat <<E\nbad() {\nE\n';
  is('スクリプトの関数は、先に出す', [mine(t), complete(t, t.length, { script: true }).items.slice(0, 2).map((x) => x.text)], [['alpha', 'zeta'], ['alpha', 'zeta']]);
  const w = 'run() { "$@"; }\nls\nrun ls --al';
  is('引数を動かす関数の中', complete(w, w.length, { script: true }).items.map((x) => x.text), ['--all', '--almost-all']);
  const long = 'if a; then\n  ls\nfi\n'.repeat(3000) + 'if b; th';
  const from = Date.now();
  is('長いスクリプト', [complete(long, long.length, { script: true }).items.map((x) => x.text), complete(long, long.length, { script: true }).start === long.length - 2, Date.now() - from < 4000], [['then'], true, true]);
}
{
  const at = (t, zsh) => { const x = complete(t, t.length, { script: true, zsh }); return [x.items.length < 3 ? x.items.map((y) => y.text) : x.items.length, x.start - t.length]; };
  is('まとまりのすぐ後ろ', ['if a; then b; fi gr', '{ ls; } gr', '[[ -f a ]] x', 'f() { ls; } x', 'if a; then b; fi | gre'].map((t) => at(t)), [[[], -2], [[], -2], [[], -1], [[], -1], [['grep'], -3]]);
  is('まとまりのあとの空白', ['if a; then b; fi ', '(ls) ', 'if a; then { b; } ', 'if a; then { b; } f', 'while a; do (b) do', 'ls | '].map((t) => { const x = complete(t, t.length, { script: true }); return x.items.length > 3 ? 'たくさん' : x.items.length ? x.items.map((y) => y.text).join(' ') : /区切り/.test(x.note); }), [true, true, 'elif else fi', 'fi', 'done', 'たくさん']);
  is('長いパイプライン', [false, true].map((script) => { const t = `${'echo a | '.repeat(5000)}whi`; const from = Date.now(); const x = complete(t, t.length, { script }); return [x.items.map((y) => y.text), x.start - t.length, Date.now() - from < 3000]; }), [[['which', 'while', 'whiptail'], -3, true], [['which', 'while', 'whiptail'], -3, true]]);
  is('` の中', ['x=`if a; th', 'x=`for f i', 'if `a`; th', "echo '`'; if a; th"].map((t) => at(t)[0]), [['then'], ['in'], ['then'], ['then']]);
  is('書き終わった文の後ろ', ['main() {\n  cat <<E\nif\nE\n  for f in a; do\n    b\n    if x; the', 'if a; then\n  b\n  c\nelse\n  ls --al', 'case a in\n  a) b; c;;\n  b) d\n  e;;\n  es', 'a\ncat <<E; if b; th'].map((t) => at(t)), [[['then'], -3], [['--all', '--almost-all'], -4], [['esac'], -2], at('a\ncat <<E; if b; th')]);
  const al = "alias lsx='ls -l'\nlsx";
  is('スクリプトの中のエイリアス', [at(al)[0], at(al, true)[0], at(`shopt -s expand_aliases\n${al}`)[0], at(`${al} --almo`, true)[0]], [[], ['lsx'], ['lsx'], ['--almost-all']]);
  is('エイリアスが働くか', [`# expand_aliases\n${al}`, `shopt -u expand_aliases\n${al}`, `#!/bin/sh\n${al}`, `#!/bin/bash\n${al}`].map((t) => at(t)[0]), [[], [], ['lsx'], []]);
  // bash で動かして確かめたもの。次の行から働く。関数の中で作るものは、呼んでから働く
  is('エイリアスが働く所', ["alias lsx='ls -l'; lsx", 'f() { alias lsx=ls; }\nlsx', 'f() { alias lsx=ls; }\nf\nlsx', 'alias lsx=ls\nunalias lsx\nlsx', '(alias lsx=ls)\nlsx', 'if a; then\nalias lsx=ls\nfi\nlsx', 'alias lsx=ls\nshopt -u expand_aliases\nlsx', 'alias lsx="$HOME/x"\nlsx'].map((t) => at(`shopt -s expand_aliases\n${t}`)[0]), [[], [], ['lsx'], [], [], ['lsx'], [], ['lsx']]);
  is('カーソルより後ろのエイリアス', complete('shopt -s expand_aliases\nlsx\nalias lsx=ls', 27, { script: true }).items.map((x) => x.text).includes('lsx'), false);
  is('( のない )', ['while a; do b; done) ', 'ls) gr', '} gr', 'done)', '{ ls; })', 'case x in a) b)', 'case x in a) gre'].map((t) => { const x = complete(t, t.length, { script: true }); return x.items.length ? x.items[0].text : /始まりがありません/.test(x.note); }), [true, true, true, true, true, true, 'grep']);
  is(') のすぐ後ろ', ['case x in a)', 'f()', '(ls)'].map((t) => { const x = complete(t, t.length, { script: true }); return x.items.length > 100 || /区切り|関数の中身/.test(x.note); }), [true, true, true]);
  is('case の中身を書く前の esac', ['case x in *) ', 'case x in *)\n  ', 'case x in *) e', 'case x in *) b\n'].map((t) => complete(t, t.length, { script: true }).items.some((x) => x.text === 'esac')), [false, false, true, true]);
  const long = `main() {\n${'  echo hello\n'.repeat(20000)}  if x; the`;
  const from = Date.now();
  is('長い関数の中', [at(long), Date.now() - from < 5000], [[['then'], -3], true]);
}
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
is('-- のあとは、オプションを出さない', ['ls -- ', 'grep pat -- ', 'git checkout -- '].map((t) => names(t).length), [0, 0, 0]);
is('builtin のあとは、組み込みだけ', [names('builtin c').includes('cd'), names('builtin c').includes('cat'), names('builtin e').includes('echo')], [true, false, true]);
is('関数の名前のあとは、中身だけ', [names('f() ', 3), names('function f ', 1), names('f() l'), names('f() { l').includes('ls')], [['{', '(', 'if'], ['{'], [], true]);
is('1 つしか書けないものは、一緒に出さない', [names('tar -cz', 999).some((n) => /[xtjJ]$/.test(n)), names('tar -c -', 999).includes('-x'), names('tar -', 999).includes('-x')], [false, false, true]);
is('候補が 1 つでも、オプションを勝手に入れない', [press('trap '), press('whoami '), press('ls --colo')], ['trap ', 'whoami ', 'ls --color']);
is('引用符で囲んだ << の中では、変数を出さない', [names("cat <<'E'\na $HO"), names('cat <<E\na $HO')], [[], ['HOME', 'HOSTNAME']]);
is('time の -p', names('time -'), ['-p']);
is('引用符の中のコマンド', [press('sh -c "gre'), press("sh -c 'gre"), press('ssh h "ls --col'), press('watch "syste')], ['sh -c "grep ', "sh -c 'grep ", 'ssh h "ls --color', 'watch "system']);
is('引用符の中の文字', note('git commit -m "a'), 'ここには「文」を書きます。決まった候補はありません');

// ---------- 2 ----------

const known = (src, name) => {
  const c = explain(src).commands[0];
  // time -p は、構文の言葉なので、コマンドがまだない
  if (!c) return /^time -p/.test(src);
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
