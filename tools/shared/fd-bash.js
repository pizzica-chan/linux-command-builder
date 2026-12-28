/*
 * 入力や出力のつなぎ方を、組み合わせて自動で作り、本物の bash で動かした結果と、注意が出るかどうかを突き合わせる。
 *   漏れ    bash では、渡した文字がコマンドとして動いたのに、注意が出ない
 *   余分    bash では動かなかったのに、注意が出る
 * curl は、別の印を付けるものに替えておき、「ダウンロードしたものを動かす」という注意が、正しい所に出るかも見る。
 * 動かすのは、印を付けるだけの hit。注意を調べるときは、同じ所を rm -rf / に替えて読ませる。
 *   node tools/shared/fd-bash.js            いつも同じ組み合わせ
 *   node tools/shared/fd-bash.js 3000 7     3000 通り、乱数の種は 7（new と書くと、毎回違う種）
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const app = require('./app.js');

// zsh がなければ、zsh の分は飛ばす
const ZSH = !spawnSync('zsh', ['-fc', '']).error;
const COUNT = Number(process.argv[2]) || 1200;
const SEED = process.argv[3] === 'new' ? Date.now() % 1e9 : Number(process.argv[3]) || 1;
let state = SEED;
const rand = (/** @type {number} */ n) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor(state / 65536) % n; };
/** @template T @param {T[]} list @returns {T} */
const pick = (list) => list[rand(list.length)];

// 番号 n から受け取って動かすもの。@ は動かす中身、# は、その後ろの引数
/** @type {((n: number) => string)[]} */
const USES = [
  (n) => (n ? `bash <&${n}` : 'bash'),
  (n) => (n ? `sh -s <&${n}` : 'sh -s'),
  (n) => `bash /dev/fd/${n}`,
  (n) => (n ? `bash /dev/stdin <&${n}` : 'bash /dev/stdin'),
  (n) => `source /dev/fd/${n}`,
  (n) => (n ? `env bash <&${n}` : 'env bash'),
  (n) => (n ? `cat <&${n} | bash` : 'cat | bash'),
  (n) => `cat /dev/fd/${n} | bash`,
  (n) => `read -u ${n} x; "$x"#`,
  (n) => (n ? `read x <&${n}; "$x"#` : 'read x; "$x"#'),
  (n) => `v=${n}; read -u $v x; "$x"#`,
  (n) => `read x < /dev/fd/${n}; "$x"#`,
  (n) => `mapfile -t -u ${n} a; "\${a[0]}"#`,
  (n) => `while read -u ${n} x; do "$x"#; done`,
  (n) => `eval "$(cat <&${n})"`,
  (n) => `bash -c "$(cat <&${n})"`,
  (n) => `. /dev/stdin <&${n}`,
  (n) => `command bash <&${n}`,
  (n) => `(exec bash <&${n})`,
  (n) => `bash -s x <&${n}`,
  (n) => `x=$(cat <&${n}); $x#`,
  (n) => `x=$(< /dev/fd/${n}); "$x"#`,
  (n) => `$(cat <&${n})#`,
  (n) => `cat <&${n} | while read -r x; do "$x"#; done`,
  (n) => `read -r x <&${n}; bash -c "$x#"`,
  (n) => `read -a a <&${n}; "\${a[@]}"#`,
  (n) => `cat <&${n} > >(bash)`,
  (n) => `tee >(bash) <&${n} > /dev/null`,
  (n) => `head -n 1 <&${n} | sh`,
  (n) => `{ exec 9<&${n}; bash <&9; }`,
  (n) => `xargs -I{} sh -c '{}#' <&${n}`,
  (n) => `bash <(cat <&${n})`,
  (n) => `source <(cat /dev/fd/${n})`,
  // 番号を、変数で書いたもの
  (n) => `v=${n}; bash /dev/fd/$v`,
  (n) => `v=${n}; source "/dev/fd/\${v}"`,
  (n) => `exec {v}<&${n}; bash /dev/fd/$v`,
  (n) => `v=/dev/fd/${n}; bash "$v"`,
  (n) => `v=${n}; cat /dev/fd/$v | bash`,
  // 変数が空のときの、代わりの値。z を書いておかないと、外で決めた値かもしれない
  (n) => `bash \${z:-/dev/fd/${n}}`,
  (n) => `bash "\${z:-/dev/fd/${n}}"`,
  (n) => `source \${z:-/dev/fd/${n}}`,
  (n) => `z=; cat \${z:-/dev/fd/${n}} | bash`,
  (n) => `bash \${z:-\${zz:-/dev/fd/${n}}}`,
  (n) => `v=${n}; bash \${z:-/dev/fd/$v}`,
  (n) => `v=${n}; bash "\${z:-"\${zz:-/dev/fd/$v}"}"`,
  (n) => `z=1; bash \${z:+/dev/fd/${n}}`,
  (n) => (n ? `z=; bash \${z:+/dev/null} <&${n}` : 'z=; bash ${z:+/dev/null}'),
  (n) => (n ? `z=; bash $z -s <&${n}` : 'z=; bash $z'),
  (n) => `v=${n}; z=; cat \${z:-/dev/fd/$v} | bash`,
  (n) => `cat <&\${z:-${n}} | bash`,
  (n) => `bash /dev/fd/\${z:-${n}}`,
  (n) => `z=; read x < \${z:=/dev/fd/${n}}; "$x"#`,
  (n) => `v=${n}; read x < /dev/fd/$v; "$x"#`,
  // 値が空、オプション、いくつかの言葉になる変数
  (n) => `z=; $z bash <&${n}`,
  (n) => `z=; v=-s; bash $z $v <&${n}`,
  (n) => `z=' '; bash $z <&${n}`,
  (n) => `v='env bash -s'; $v <&${n}`,
  (n) => `v=(-s x); bash \${v[*]} <&${n}`,
  (n) => `v=bash; "$v" <&${n}`,
  (n) => `z=; v=-c; $z bash $v "$(cat <&${n})"`,
  (n) => `bash -c '"$1"' _ bash <&${n}`,
  // IFS を変えたとき、いくつかの候補
  (n) => `(IFS=:; v=bash:-s; $v <&${n})`,
  (n) => `for v in -s; do bash $v <&${n}; done`,
  (n) => `v=-s; false && v=--version; bash $v <&${n}`,
];
// 文字を出すもの
const SAYS = ["echo '@'", "printf '%s\\n' '@'", 'cat p', "cat <<< '@'", "{ echo '@'; }", 'cat < p', "echo '@' | cat", 'curl -s http://x', 'curl -s http://x | cat', 'curl -s http://x | cat p', "curl -s http://x | echo '@'", 'curl -s http://x | cat < p', 'curl -s http://x | grep .'];
let serial = 0;
// s は、番号 n から受け取る文。同じことをする、別の書き方にする。返すのは、新しい文と、その文が受け取る番号
/** @type {((s: string, n: number, m: number) => [string, number])[]} */
const WRAPS = [
  (s, n) => [`{ ${s}; }`, n],
  (s, n) => [`(${s})`, n],
  (s, n) => { const f = `f${++serial}`; return [`${f}() { ${s}; }; ${f}`, n]; },
  (s, n) => [`if true; then ${s}; fi`, n],
  (s, n) => [`for i in 1; do ${s}; done`, n],
  (s, n) => [`true && { ${s}; }`, n],
  (s, n) => [`ls > /dev/null; ${s}`, n],
  (s, n) => [`exec 7< /dev/null; ${s}`, n],
  // 番号を移す
  (s, n, m) => [`{ ${s}; } ${n}<&${m}`, m],
  (s, n, m) => [`exec ${n}<&${m}; ${s}`, m],
  (s, n, m) => [`exec ${n}< /dev/fd/${m}; ${s}`, m],
  (s, n, m) => [`{ ${s}; } 8<&${m} ${n}<&8`, m],
  (s, n, m) => [`w=${m}; exec ${n}<&$w; ${s}`, m],
  (s, n, m) => [`k=${m}; ((w=k)); exec ${n}<&$w; ${s}`, m],
  (s, n, m) => [`k=${m}; let w=k; { ${s}; } ${n}<&$w`, m],
  (s, n, m) => [`if true; then exec ${n}<&${m}; fi; ${s}`, m],
  (s, n, m) => [`exec ${n}<&${m}-; ${s}`, m],
  (s, n, m) => [`exec {d}<&${m}; { ${s}; } ${n}<&$d`, m],
  (s, n, m) => [`exec {d}<&${m}; e=$d; exec ${n}<&$e; ${s}`, m],
  (s, n, m) => [`exec {d}<&${m}; ((e=d)); exec ${n}<&$e; ${s}`, m],
  (s, n, m) => [`d=(${m}); exec ${n}<&\${d[0]}; ${s}`, m],
  (s, n, m) => [`declare d=${m}; exec ${n}<&$d; ${s}`, m],
  (s, n, m) => [`printf -v d ${m}; exec ${n}<&$d; ${s}`, m],
  (s, n, m) => [`for d in ${m}; do exec ${n}<&$d; done; ${s}`, m],
  (s, n, m) => { const f = `g${++serial}`; return [`${f}() { exec ${n}<&$1; }; ${f} ${m}; ${s}`, m]; },
  (s, n, m) => { const f = `g${++serial}`; return [`${f}() { local d=$1; { ${s}; } ${n}<&$d; }; ${f} ${m}`, m]; },
  (s, n, m) => { const f = `g${++serial}`; return [`${f}() { exec ${n}<&${m}; }; ${f}; ${s}`, m]; },
  (s, n) => [`case a in *) ${s};; esac`, n],
  (s, n) => [`while true; do ${s}; break; done`, n],
  (s, n) => [`[[ -n a ]] && { ${s}; }`, n],
  (s, n) => [`if false; then exec ${n}< /dev/null; fi; ${s}`, n],
  (s, n) => { const f = `f${++serial}`; return [`${f}() ( ${s} ); ${f}`, n]; },
  (s, n) => [`time { ${s}; }`, n],
  (s, n) => [`! { ${s}; }`, n],
  // 途中で、別のものに変える
  (s, n) => [`{ ${s}; } ${n}< /dev/null`, n],
  (s, n) => [`exec ${n}< /dev/null; ${s}`, n],
  (s, n) => [`(exec ${n}< /dev/null); ${s}`, n],
];
// 番号 n に、文字を渡す
/** @type {((s: string, n: number, w: string) => string | null)[]} */
const FEEDS = [
  (s, n) => `{ ${s}; } ${n}< p`,
  (s, n) => `exec ${n}< p; ${s}`,
  (s, n) => `{ ${s}; } ${n}<<< '@'`,
  (s, n) => `exec ${n}<<< '@'; ${s}`,
  (s, n) => `{ ${s}; } ${n}<<'E'\n@\nE\n`,
  (s, n, w) => `{ ${s}; } ${n}< <(${w})`,
  (s, n, w) => `exec ${n}< <(${w}); ${s}`,
  (s, n) => `exec {q}< p; { ${s}; } ${n}<&$q`,
  (s, n, w) => `coproc { ${w}; sleep 0.1; }; { ${s}; } ${n}<&\${COPROC[0]}`,
  (s, n, w) => (n ? `${w} | { exec ${n}<&0; ${s}; }` : `${w} | { ${s}; }`),
  (s, n, w) => `${w} | { ${s}; } ${n}<&0`,
  (s, n, w) => (n ? null : `${w} | cat | { ${s}; }`),
  (s, n, w) => (n ? null : `${w} | cat < /dev/null | { ${s}; }`),
  (s, n, w) => (n ? null : `${w} > >(${s})`),
  // 出力もエラーも渡すもの、エラーだけを渡すもの、順番で行き先が変わるもの
  (s, n, w) => (n ? null : `{ ${w}; } >& >(${s})`),
  (s, n, w) => (n ? null : `{ ${w}; } &> >(${s})`),
  (s, n, w) => (n ? null : `{ ${w}; } 1>& >(${s})`),
  (s, n, w) => (n ? null : `{ ${w}; } >& >(${s}) >&2`),
  // zsh は、>&2 のときも、パイプに渡す。中が bash なら、渡さない
  (s, n, w) => (!ZSH || n || /'/.test(w + s) ? null : `zsh -fc '{ ${w}; } >&2 | { ${s}; }'`),
  (s, n, w) => (!ZSH || n || /['"$`]/.test(w + s) ? null : `zsh -fc "bash -c '{ ${w}; } >&2 | { ${s}; }'"`),
  (s, n, w) => (!ZSH || n || /'/.test(w + s) ? null : `zsh -fc '${w} | { ${s}; } < /dev/null'`),
  (s, n, w) => (!ZSH || n || /'/.test(w + s) ? null : `zsh -fc '{ ${w} >&2; } | { ${s}; }'`),
  // 3>& のあとに番号でないものを書くと、エラーになって動かない
  (s, n, w) => (n ? null : `{ ${w}; } 3>& >(${s}) >&3`),
  (s, n, w) => (n ? null : `exec 3>& >(${s}); ${w} >&3`),
  (s, n, w) => (n ? null : `{ ${w}; } 2> >(${s}) > /dev/null`),
  (s, n, w) => (n ? null : `{ ${w}; } 2> >(${s}) >&2`),
  (s, n, w) => (n ? null : `{ ${w}; } >&2 2> >(${s})`),
  (s, n, w) => (n ? null : `{ ${w}; } >&2 | { ${s}; }`),
  (s, n, w) => (n ? null : `exec 6> >(${s}); ${w} >&6; exec 6>&-`),
  (s, n, w) => (n ? null : `{ ${w}; } 6> >(${s}) >&6`),
  (s, n, w) => (n ? null : `exec 9>&1; coproc { ${s}; } >&9; ${w} >&\${COPROC[1]}; eval "exec \${COPROC[1]}>&-"`),
  (s, n, w) => (n ? null : `${w} | tee >(${s}) > /dev/null`),
  (s, n, w) => (n ? null : `${w} | tee /dev/fd/6 6> >(${s}) > /dev/null`),
  (s, n, w) => (n ? null : `{ ${w}; } |& { ${s}; }`),
  (s, n, w) => (n ? null : `f() { ${w}; }; f | { ${s}; }`),
  (s, n, w) => (n ? null : `f() { ${s}; }; ${w} | f`),
  (s, n, w) => (n ? null : `f() { ${s}; }; ${w} > >(f)`),
  (s, n, w) => (n ? null : `for i in 1; do ${w}; done | { ${s}; }`),
  (s, n, w) => (n ? null : `if true; then ${w}; fi | { ${s}; }`),
  (s, n, w) => (n ? null : `{ ${w} >&3; } 3>&1 | { ${s}; }`),
  (s, n, w) => (n ? null : `{ ${w} >&2; } 2>&1 | { ${s}; }`),
  (s, n, w) => (n ? null : `{ ${w} >&2; } 2> >(${s})`),
  (s, n, w) => (n ? null : `${w} > /dev/stdout | { ${s}; }`),
  (s, n, w) => (n ? null : `cat <(${w}) | { ${s}; }`),
  (s, n, w) => (n ? null : `${w} | tee /dev/stderr 2> >(${s}) > /dev/null`),
  (s, n, w) => (n ? null : `exec 6> >(${s}); f() { ${w}; }; f >&6; exec 6>&-`),
  (s, n, w) => (n ? null : `exec {o}> >(${s}); ${w} >&$o; exec {o}>&-`),
  (s, n, w) => (n ? null : `${w} | (${s})`),
  (s, n, w) => (n ? null : `true | ${w} | cat | (${s})`),
  (s, n, w) => (n ? null : `true && ${w} | { ${s}; }`),
  (s, n, w) => `{ ${s}; } ${n}<<< "$(${w})"`,
  (s, n, w) => `y=$(${w}); { ${s}; } ${n}<<< "$y"`,
  (s, n, w) => `{ ${s}; } ${n}< <(${w} | cat)`,
  (s, n) => `{ ${s}; } ${n}<> p`,
  (s, n) => `f() { ${s}; }; f ${n}< p`,
  (s, n) => `f() { ${s}; } ${n}< p; f`,
  // 何も渡さない。開いていない 3 番などは、どこかで開いているかもしれないので、注意してよい
  (s, n) => (n ? null : s),
  (s, n) => `exec ${n}< p; exec ${n}<&-; ${s}`,
  (s, n) => `{ ${s}; } ${n}< p ${n}< /dev/null`,
  (s, n, w) => (n ? null : `${w} > /dev/null | { ${s}; }`),
  (s, n, w) => (n ? null : `${w} | { ${s}; } < /dev/null`),
  (s, n, w) => (n ? null : `f() { ${s}; }; ${w} | f < /dev/null`),
];

const cases = new Set();
const add = (/** @type {string | null} */ s) => { if (s) cases.add(s); serial = 0; };
for (const use of USES) for (const feed of FEEDS) for (const n of [0, 3]) add(feed(use(n), n, SAYS[0]));
for (const wrap of WRAPS) for (const feed of FEEDS) for (const n of [0, 3]) { const [s, at] = wrap(USES[n ? 0 : 8](n), n, n ? 4 : 5); add(feed(s, at, SAYS[0])); }
for (const say of SAYS) for (const feed of FEEDS) for (const n of [0, 3]) add(feed(USES[0](n), n, say));
// 上の決まった組み合わせのほかに、COUNT 通りを足す
const fixed = cases.size;
for (let k = 0; cases.size < fixed + COUNT && k < COUNT * 20; k++) {
  let n = pick([0, 0, 3, 4]);
  let s = pick(USES)(n);
  for (let d = rand(4); d > 0; d--) [s, n] = pick(WRAPS)(s, n, pick([0, 3, 4, 5].filter((x) => x !== n)));
  add(pick(FEEDS)(s, n, pick(SAYS)));
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-bash-'));
fs.writeFileSync(path.join(dir, 'hit'), '#!/bin/sh\necho HIT\n', { mode: 0o755 });
fs.writeFileSync(path.join(dir, 'hitnet'), '#!/bin/sh\necho HITNET\n', { mode: 0o755 });
fs.writeFileSync(path.join(dir, 'curl'), '#!/bin/sh\necho hitnet\n', { mode: 0o755 });
fs.writeFileSync(path.join(dir, 'p'), 'hit\n');
/** @param {string} src @returns {Promise<string | null>} 動いた印。終わらなければ null */
const run = (src) => new Promise((done) => {
  // プロセスの数と時間に上限を付け、終わらなければ、まとめて止める
  const p = spawn('bash', ['--norc', '-c', `ulimit -u 2000 2> /dev/null; ulimit -t 2 -f 100 2> /dev/null\n${src}`], { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: `${dir}:/usr/bin:/bin`, LC_ALL: 'C' } });
  let out = '';
  let late = false;
  const timer = setTimeout(() => { late = true; try { process.kill(-/** @type {number} */ (p.pid), 'SIGKILL'); } catch { /* もう終わっている */ } }, 3000);
  p.stdout.on('data', (d) => { out += d; });
  p.on('close', () => { clearTimeout(timer); try { process.kill(-/** @type {number} */ (p.pid), 'SIGKILL'); } catch { /* もう終わっている */ } done(out.includes('HIT') || !late ? out : null); });
});

(async () => {
  const list = [...cases];
  /** @type {{ s: string, kind: string }[]} */
  const bad = [];
  let ran = 0;
  let late = 0;
  let next = 0;
  const work = async () => {
    while (next < list.length) {
      const s = list[next++];
      // 遅いマシンで間に合わなかっただけのことがあるので、動かなかったものは、もう 1 度だけ動かす
      const real = s.replace(/@/g, 'hit').replace(/#/g, '');
      let said = await run(real);
      if (said !== null && !said.includes('HIT')) said = await run(real);
      if (said === null) { late++; continue; }
      const got = said.includes('HIT');
      if (got) ran++;
      const shown = s.replace(/@/g, /#/.test(s) ? 'rm' : 'rm -rf /').replace(/#/g, ' -rf /');
      const told = app.warnings('bash', shown).filter((/** @type {any} */ w) => w.level !== 'pitfall' && !app.only.some((/** @type {any} */ [re]) => re.test(w.text)));
      const warned = told.length > 0;
      const net = told.some((/** @type {any} */ w) => /^(?:ダウンロード|インターネットから受け取った)/.test(w.text));
      if (got && net !== said.includes('HITNET') && !(/#/.test(s) && !net)) bad.push({ s: shown, kind: net ? '余分なダウンロード' : 'ダウンロードの漏れ' });
      // coproc の番号は、( ) や | の中や、ほかのプログラムからは見えないので、つないでも届かないことがある。どこから見えるかまでは、区別していない
      // x=$(cat) のように、何も渡さずに端末から読むものは、打つものしだいなので、注意が出てもよい
      // "$x" や $x が関数を呼ぶかもしれないときは、関数の $1 を決めない
      if (got !== warned && !(warned && (/COPROC/.test(s) || /\$1/.test(s) && /#/.test(s) || !/@| p\b/.test(s)))) bad.push({ s: shown, kind: got ? '漏れ' : '余分' });
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
  fs.rmSync(dir, { recursive: true, force: true });
  bad.sort((a, b) => a.kind.localeCompare(b.kind) || a.s.length - b.s.length);
  for (const b of bad.slice(0, process.argv[4] === 'all' ? Infinity : 40)) console.log(`${b.kind}: ${b.s.replace(/\n/g, '\\n')}`);
  const n = (/** @type {string} */ k) => bad.filter((b) => b.kind.includes(k)).length;
  console.log(`${list.length} 通り（種 ${SEED}）、bash で動いたもの ${ran}、終わらなかったもの ${late}: ${bad.length ? `漏れ ${n('漏れ')}、余分 ${n('余分')}` : 'すべて合っている'}`);
  process.exit(bad.length ? 1 : 0);
})();
