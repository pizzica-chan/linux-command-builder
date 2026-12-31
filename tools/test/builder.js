/*
 * 「組み立てる」の書き換えを確かめる。使い方: node tools/test/builder.js
 * 1. 辞書のすべてのオプションを加える、値を変える、消す。書き換えたあとに読み直して、そのとおりになっているかと、
 *    消すと元のコマンドに戻るかを調べる
 * 2. 値を引用符で囲む処理を本物の bash で、元の値に戻るか調べる
 * 3. 決まった書き換えの結果を、書いてある答えと比べる
 */
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
require('./load.js');
const { COMMANDS } = globalThis.CommandDict;
const { explain } = globalThis.CommandExplain;
const B = globalThis.CommandBuilder;
let bad = 0;
let count = 0;
const fail = (what, ...rest) => { if (bad++ < 40) console.log(`違う: ${what}`, ...rest.map((x) => JSON.stringify(x))); };
const only = (src, path) => { const e = explain(src); return e.forms.find((c) => (c.info.path.length ? c.info.sub : c.info.spec) === path) || e.forms[0]; };

const SAMPLE = { num: '5', mode: '644', perm: '644', signal: 'TERM', duration: '10s', cmd: 'echo', script: 'echo hi', tailnum: '5', headnum: '5', days: '+7', minutes: '+7', fsize: '+10M', cutlist: '1,3' };
const VALUES = ['abc', "it's", 'a b', '日本 語'];

function walk(spec, prefix, done) {
  const base = `${prefix}${spec.name}`;
  done(spec, base);
  if (spec.subMap) for (const s of new Set(spec.subMap.values())) walk(s, `${base} `, done);
}
for (const spec of new Set(COMMANDS.values())) {
  walk(spec, '', (s, base) => {
    if (s.style === 'test') return;
    const src = s.style === 'find' ? 'find . -empty -delete' : s.style === 'dd' ? 'dd' : `${base} arg1`;
    const before = only(src, s);
    if (!before.info.spec || (before.info.sub || before.info.spec) !== s) return;
    for (const opt of s.optList) {
      if (s.parent && s.optMap.get(opt.names[0]) !== opt) continue;
      const kind = opt.arg ? opt.arg.kind : '';
      const values = !opt.arg ? [null] : SAMPLE[kind] ? [SAMPLE[kind]] : opt.arg.choices ? [opt.arg.choices[0].value] : VALUES;
      for (const value of opt.arg && !B.needsValue(s, opt) ? [null, ...values] : values) {
        count++;
        const r = B.addOption(src, before, s, opt, value);
        if (!r) { fail('加えられない', src, opt.names, value); continue; }
        const e = explain(r.text);
        const c = e.forms.find((x) => (x.info.sub || x.info.spec) === s);
        const got = c && c.info.opts.filter((o) => o.opt === opt);
        if (!c || !got.length || e.errors.length) { fail('加えたものが読めない', r.text, opt.names); continue; }
        if (value !== null && kind !== 'cmd' && got[got.length - 1].value !== value) { fail('値が違う', r.text, got[got.length - 1].value, value); continue; }
        if (c.info.items.some((i) => i.type === 'unknown' || i.type === 'misplaced')) { fail('知らないものができた', r.text); continue; }
        if (value !== null && kind !== 'cmd') {
          const next = SAMPLE[kind] || 'x y';
          const r2 = B.setOptionValue(r.text, c, got[got.length - 1], next);
          const e2 = r2 && explain(r2.text);
          const g2 = e2 && e2.forms.find((x) => (x.info.sub || x.info.spec) === s).info.opts.filter((o) => o.opt === opt);
          if (!g2 || !g2.length || g2[g2.length - 1].value !== next) fail('値を変えられない', r.text, r2 && r2.text);
        } else if (opt.arg && opt.arg.optional && !SAMPLE[kind]) {
          const r2 = B.setOptionValue(r.text, c, got[0], opt.arg.choices ? opt.arg.choices[0].value : 'zz');
          const g2 = r2 && explain(r2.text).forms.find((x) => (x.info.sub || x.info.spec) === s).info.opts.filter((o) => o.opt === opt);
          if (!g2 || !g2.length || g2[0].value === null) fail('省いた値を足せない', r.text, r2 && r2.text);
        }
        const back = B.removeOption(r.text, c, got);
        if (!back || (back.text !== src && !['-empty', '-delete'].includes(opt.names[0]) && !(s.optMap.get(opt.names[0]) !== opt))) fail('消しても元に戻らない', src, r.text, back && back.text);
      }
    }
  });
}
console.log(`オプションを加えて消す: ${count} 通り`);

// ---------- 引用符 ----------
const TRICKY = ['', 'a', 'a b', "it's", 'say "hi"', 'a$b', 'a`b', 'a\\b', '!x', "a'b\"c", '*.txt', 'a*b c', '#x', 'a;b', 'a|b', 'a&b', '(x)', '{a,b}', '~', '~/x y', '~x', '日本語', '日本　語', 'a\tb', '[a]', 'a=b', '$1.00', '%d', '-n', "'", '"', '\\', 'a\\', '<x>', '\\n', 'x{1,3}', '^a', 'こ`れ`'];
let quotes = 0;
for (const kind of ['pattern', 'text']) {
  for (const v of TRICKY) {
    if (kind === 'text' && /[$`]/.test(v)) continue; // 変数として扱うので、同じ文字には戻らない
    if (kind === 'text' && /^~/.test(v)) continue;
    const q = B.quote(v, kind);
    quotes++;
    if (q === null) { fail('引用符で囲めない', v); continue; }
    const out = execFileSync('bash', ['-c', `printf %s ${q}`], { encoding: 'utf8', cwd: '/' });
    if (out !== v) fail('bash で違う値になる', kind, v, q, out);
  }
}
console.log(`引用符: ${quotes} 通り`);

// ---------- 決まった書き換え ----------
const act = (src, name, f) => { const e = explain(src); const c = e.forms.find((x) => x.info.name === name); const r = f(c, e, c.info.sub || c.info.spec); return r && r.text; };
const add = (name, value = null) => (c, e, s) => B.addOption(e.src, c, s, s.optMap.get(name), value);
const del = (name) => (c, e, s) => B.removeOption(e.src, c, c.info.opts.filter((o) => o.opt === s.optMap.get(name)));
const val = (name, value) => (c, e, s) => { const l = c.info.opts.filter((o) => o.opt === s.optMap.get(name) || o.name === name); return B.setOptionValue(e.src, c, l[l.length - 1], value); };
const arg = (k, value) => (c, e) => { const l = B.operandsOf(c.info); return l[k] ? B.setOperand(e.src, c, l[k], value) : null; };
const put = (role, value) => (c, e) => B.addOperand(e.src, c, role, value);
const CASES = [
  // 波括弧は、組み立てる欄では書いたままの 1 語として扱う
  ['cp {a,b} dir', 'cp', add('-v'), 'cp -v {a,b} dir'],
  ['cp {a,b} dir', 'cp', arg(1, 'e'), 'cp {a,b} e'],
  ['cp {a,b} dir', 'cp', arg(0, 'e'), 'cp e dir'],
  ['ssh {h1,h2} ls', 'ssh', add('-p', '22'), 'ssh -p 22 {h1,h2} ls'],
  ['grep -e {a,b} f', 'grep', val('-e', 'c'), 'grep -e c f'],
  ['grep -{i,n} a f', 'grep', add('-v'), 'grep -{i,n} -v a f'],
  ['ls', 'ls', add('-l'), 'ls -l'],
  ['ls -l dir', 'ls', add('-a'), 'ls -la dir'],
  ['ls -la dir', 'ls', del('-l'), 'ls -a dir'],
  ['tar -czf a.tgz dir', 'tar', add('-v'), 'tar -czvf a.tgz dir'],
  ['tar czf a.tgz dir', 'tar', add('-v'), 'tar czvf a.tgz dir'],
  ['tar czvf a.tgz dir', 'tar', del('-f'), 'tar czv dir'],
  ['tar czvf a.tgz dir', 'tar', val('-f', 'b c.tgz'), "tar czvf 'b c.tgz' dir"],
  ['head -n 5 f', 'head', add('-v'), 'head -n 5 -v f'],
  ['find . -name a -delete', 'find', add('-type', 'f'), 'find . -name a -type f -delete'],
  ['find . -name a -delete', 'find', add('-maxdepth', '2'), 'find . -maxdepth 2 -name a -delete'],
  ['find . -name a', 'find', add('-delete'), 'find . -name a -delete'],
  ['find --', 'find', add('-maxdepth', '2'), 'find -- -maxdepth 2'],
  ['find -L -- . -name a', 'find', add('-type', 'f'), 'find -L -- . -name a -type f'],
  ["find . -name '*.log' -exec rm {} +", 'find', del('-exec'), "find . -name '*.log'"],
  ["find . -exec rm -rf {} \\; -print", 'find', del('-exec'), 'find . -print'],
  ['find . -name a', 'find', add('-L'), 'find -L . -name a'],
  ['find', 'find', put(0, '/var log'), "find '/var log'"],
  ['find -name a', 'find', put(0, '/var'), 'find /var -name a'],
  ['sudo ls /root', 'ls', add('-l'), 'sudo ls -l /root'],
  ['sudo ls /root', 'sudo', add('-u', 'app'), 'sudo -u app ls /root'],
  ['docker run -it ubuntu bash', 'docker', add('--rm'), 'docker run -it --rm ubuntu bash'],
  ['docker run ubuntu ls -l', 'docker', add('-p', '8080:80'), 'docker run -p 8080:80 ubuntu ls -l'],
  ['git log', 'git', add('--oneline'), 'git log --oneline'],
  ['java -jar app.jar --x', 'java', add('-Xmx', '2g'), 'java -Xmx2g -jar app.jar --x'],
  ['sed -i s/a/b/ f', 'sed', val('-i', '.bak'), 'sed -i.bak s/a/b/ f'],
  ['sed -ne p f', 'sed', del('-n'), 'sed -e p f'],
  ['grep foo a.txt', 'grep', arg(0, 'a b'), "grep 'a b' a.txt"],
  ['grep foo a.txt', 'grep', arg(0, ''), "grep '' a.txt"],
  ['grep foo a.txt', 'grep', arg(1, ''), 'grep foo'],
  ['grep foo', 'grep', put(1, '*.log'), 'grep foo *.log'],
  ['grep', 'grep', put(0, 'x|y'), "grep 'x|y'"],
  ['cp a b', 'cp', put(0, 'c d'), "cp a 'c d' b"],
  ['cat', 'cat', put(0, 'my file*.txt'), "cat 'my file'*.txt"],
  ['cat', 'cat', put(0, '~/a b'), "cat ~/'a b'"],
  ['cat', 'cat', put(0, '$HOME/x'), 'cat "$HOME/x"'],
  ['cat', 'cat', put(0, '-x'), 'cat ./-x'],
  ["sh -c 'grep foo x'", 'grep', arg(0, 'a b'), `sh -c 'grep "a b" x'`],
  ['docker run \\\n  --rm \\\n  -it ubuntu', 'docker', del('--rm'), 'docker run \\\n  -it ubuntu'],
  ['ls | wc -l', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'wc -l'],
  ['ls | wc -l', 'wc', (c, e) => B.removeCommand(e.src, c, e.asts), 'ls'],
  ['a && ls; b', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'a; b'],
  ['ls && b', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'b'],
  ['sudo ls | wc', 'ls', (c, e) => B.append(e.src, c, '|', 'sort', e.asts), 'sudo ls | sort | wc'],
  ['a | ls && b', 'ls', (c, e) => B.append(e.src, c, ';', 'pwd', e.asts), 'a | ls && b; pwd'],
  ['ls && echo ok', 'ls', (c, e) => B.append(e.src, c, '||', 'pwd', e.asts), 'ls && echo ok || pwd'],
  ['ls & wc', 'ls', (c, e) => B.append(e.src, c, ';', 'pwd', e.asts), 'ls & pwd; wc'],
  ['ls &', 'ls', (c, e) => B.append(e.src, c, ';', 'pwd', e.asts), 'ls & pwd'],
  ["sh -c 'ls && a'", 'ls', (c, e) => B.append(e.src, c, ';', 'pwd', e.asts), "sh -c 'ls && a; pwd'"],
  ['grep pat f', 'grep', arg(0, '-x'), 'grep -- -x f'],
  ['grep pat f', 'grep', arg(0, '--help'), 'grep -- --help f'],
  ['grep -i pat f', 'grep', arg(0, '-x'), 'grep -i -- -x f'],
  ['grep', 'grep', put(0, '-x'), 'grep -- -x'],
  ['echo hi', 'echo', arg(0, '-n'), null],
  ['echo hi', 'echo', arg(0, '-x'), 'echo -x'],
  ['aws s3 ls --profile old', 'aws', val('--profile', '-x'), 'aws s3 ls --profile=-x'],
  ['timeout', 'timeout', (c, e) => B.addInner(e.src, c, 'ls -la'), null],
  ['timeout 5', 'timeout', (c, e) => B.addInner(e.src, c, 'ls -la'), 'timeout 5 ls -la'],
  ['f() ls', 'ls', (c, e) => B.append(e.src, c, '&&', 'pwd', e.asts), null],
  ['f() ls', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), null],
  // builtin のあとは組み込みのコマンドだけ。command -v は、何も動かさない
  ['builtin', 'builtin', (c, e) => B.addInner(e.src, c, 'ls -la'), null],
  ['builtin', 'builtin', (c, e) => B.addInner(e.src, c, 'cd /tmp'), 'builtin cd /tmp'],
  ['command -v', 'command', (c, e) => B.addInner(e.src, c, 'ls'), null],
  ['command -p', 'command', (c, e) => B.addInner(e.src, c, 'ls'), 'command -p ls'],
  ['ls 2>&1 | wc', 'ls', (c, e) => B.addRedirect(e.src, c, '>', 'o p'), "ls > 'o p' 2>&1 | wc"],
  ['ls > a', 'ls', (c, e) => B.setRedirect(e.src, c, c.node.redirs[0], 'b c'), "ls > 'b c'"],
  ['ls > a | wc', 'ls', (c, e) => B.removeRedirect(e.src, c, c.node.redirs[0]), 'ls | wc'],
  ['ls | wc', 'ls', (c, e) => B.toggleSudo(e.src, c), 'sudo ls | wc'],
  ['sudo -u x ls | wc', 'ls', (c, e) => B.toggleSudo(e.src, c), 'ls | wc'],
  ['docker compose up -d', 'docker', (c, e) => B.setSub(e.src, c, 1, 'down'), 'docker compose down -d'],
  ['docker compose up', 'docker', (c, e) => B.setSub(e.src, c, 0, 'ps'), 'docker ps'],
  ['git -C x', 'git', (c, e) => B.setSub(e.src, c, 0, 'status'), 'git -C x status'],
  ['sudo -u x', 'sudo', (c, e) => B.addInner(e.src, c, 'ls'), 'sudo -u x ls'],
  ['git log', 'git', add('--pretty', 'oneline'), 'git log --pretty=oneline'],
  ['make', 'make', add('-j', '4'), 'make -j4'],
  ['ps aux', 'ps', add('--forest'), 'ps aux --forest'],
  // 消したあとも、正しいコマンドのままにする
  ['if a; then ls; fi', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'if a; then :; fi'],
  ['f() { ls; }', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'f() { :; }'],
  ['while ls; do a; done', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), null],
  ['ls &', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), ''],
  ['find . -exec rm {} \\; -print', 'rm', (c, e) => B.removeCommand(e.src, c, e.asts), 'find . -print'],
  ['ls | xargs sudo rm', 'rm', (c, e) => B.removeCommand(e.src, c, e.asts), 'ls'],
  ['sudo ls', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), ''],
  ['a; xargs ls; b', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'a; b'],
  ['sudo sh -c "ls; pwd"', 'sh', (c, e) => B.removeCommand(e.src, c, e.asts), ''],
  ['nice env A=1 ls | wc', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'wc'],
  ['cat <<E\na\nE\nls', 'cat', (c, e) => B.removeCommand(e.src, c, e.asts), 'ls'],
  ['cat <<E\na\nE\nls', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'cat <<E\na\nE'],
  ['cat <<A <<B | wc\na\nA\nb\nB\nls', 'cat', (c, e) => B.removeCommand(e.src, c, e.asts), 'wc\nls'],
  ['wc <<F; pwd\nx\nF\nls', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'wc <<F; pwd\nx\nF'],
  ['wc <<F; pwd\nx\nF\nls', 'wc', (c, e) => B.removeCommand(e.src, c, e.asts), 'pwd\nls'],
  ["sh -c 'cd /tmp && ls'", 'cd', (c, e) => B.removeCommand(e.src, c, e.asts), "sh -c 'ls'"],
  ["ssh h 'cd /x; ls'", 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), "ssh h 'cd /x'"],
  ["sh -c 'ls'", 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), "sh -c ':'"],
  ['echo $(for i in 1 2; do ls; done)', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'echo $(for i in 1 2; do :; done)'],
  ['echo "$(date; ls)"', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), 'echo "$(date)"'],
  ['rm -rf "$(pwd)/a"', 'pwd', (c, e) => B.removeCommand(e.src, c, e.asts), null],
  ['chroot /x ls', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), ''],
  ['sudo -u x ls', 'ls', (c, e) => B.removeCommand(e.src, c, e.asts), ''],
  ['sudo -u x A=1 ls a', 'ls', (c, e) => B.toggleSudo(e.src, c), 'A=1 ls a'],
  ['A=1 ls', 'ls', (c, e) => B.toggleSudo(e.src, c), 'sudo A=1 ls'],
  // 値をいくつでも並べられるオプションは、引数のあとに置く
  ['zip -r a.zip dir', 'zip', add('-x', '*.log'), "zip -r a.zip dir -x '*.log'"],
  ['cmake --build b -j 4', 'cmake', add('--target', 'app'), 'cmake --build b -j 4 --target app'],
  // 外側の引用符を壊さない
  [`sh -c "bash -c 'ls a'"`, 'ls', arg(0, 'b c'), null],
  [`sh -c "ls a"`, 'ls', arg(0, 'b"c'), null],
  [`sh -c "ls a"`, 'ls', arg(0, "b'c"), `sh -c "ls 'b'\\''c'"`],
  [`sh -c "grep a b"`, 'grep', arg(0, '$x|y'), null],
  // パスの中の変数と *
  ['ls a', 'ls', arg(0, '$HOME/*.log'), 'ls "$HOME"/*.log'],
  ['ls a', 'ls', arg(0, '"$HOME"/*.log'), 'ls "$HOME"/*.log'],
  ['ls a', 'ls', arg(0, '${D}/a b/*.txt'), 'ls "${D}/a b/"*.txt'],
  ['ls', 'ls', (c, e) => B.addRedirect(e.src, c, '>', '*.log'), "ls > '*.log'"],
  // $( ) の中の " はそのまま、端末で置き換わる ! は引用符から出す
  ['echo a', 'echo', arg(0, '$(dirname "$0")/a'), 'echo "$(dirname "$0")/a"'],
  ['echo a', 'echo', arg(0, '$x!y'), `echo "$x"'!'"y"`],
  // -o があるときは、全体に付くように囲む
  ['find . -name a -o -print', 'find', add('-type', 'f'), 'find . -type f \\( -name a -o -print \\)'],
  ['find . -name a -o -name b', 'find', add('-delete'), 'find . \\( -name a -o -name b \\) -delete'],
  ['find . \\( -name a -o -name b \\)', 'find', add('-type', 'f'), 'find . \\( -name a -o -name b \\) -type f'],
];
for (const [src, name, f, want] of CASES) {
  const got = act(src, name, f);
  if (got !== want) fail('書き換え', src, got, want);
}
for (const [src, name, want] of [['if grep -q a b; then rm c; fi', 'grep', true], ['if grep -q a b; then rm c; fi', 'rm', false], ['while read x; do ls; done', 'read', true], ['for i in a; do ls; done', 'ls', false], ['if a; then b; elif ls; then c; fi', 'ls', true]]) {
  const e = explain(src);
  if (B.inCondition(e.asts, e.commands.find((c) => c.info.name === name)) !== want) fail('条件の中か', src, name);
}
// | でつないだことで、後ろの && や条件の決まり方が変わるなら、知らせる
for (const [src, name, op, want] of [['ls && echo ok', 'ls', '|', 'このあとの && は、ls ではなく、grep が'], ['ls || echo ok', 'ls', '|', 'このあとの || は、'], ['if ls; then echo a; fi', 'ls', '|', 'この条件は、'], ['ls && echo ok', 'echo', '|', ''], ['ls | wc && echo ok', 'ls', '|', ''], ['ls; echo ok', 'ls', '|', ''], ['ls && echo ok', 'ls', '&&', '']]) {
  const e = explain(src), got = B.shifted(e.commands.find((c) => c.info.name === name), op, 'grep x', e.asts);
  if (want ? !got.startsWith(want) : got) fail('つなぐときの知らせ', src, got, want);
}
console.log(`決まった書き換え: ${CASES.length} 件`);

// ---------- コマンドを 1 つ消しても、構文の誤りにならず、ほかのコマンドが残るか ----------
let removed = 0;
const lines = fs.readFileSync(path.join(__dirname, 'cases.tsv'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t')[0].replace(/\\\\n|\\n/g, (m) => (m.length === 3 ? '\\n' : '\n')));
for (const src of new Set(lines)) {
  const e = explain(src);
  if (e.errors.length || e.asts.some((a) => a.zsh)) continue;
  for (const c of e.forms || e.commands) {
    const r = c.info.nameWord && B.removeCommand(src, c, e.asts);
    if (!r) continue;
    removed++;
    if (explain(r.text).errors.length) fail('消すと構文の誤りになる', src, r.text);
    // ヒアドキュメントの本文が、コマンドとして残っていないか
    for (const x of c.node.redirs) if (x.body && x.body.text && r.text.includes(src.slice(x.body.start, x.bodyEnd))) fail('ヒアドキュメントの本文が残る', src, r.text);
  }
}
console.log(`コマンドを消す: ${removed} 通り`);
console.log(bad ? `${bad} 件が違う` : 'すべて合っている');
process.exit(bad ? 1 : 0);
