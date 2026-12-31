/*
 * 打っている途中の形や、貼り間違えた形でも、説明が止まらず、例外も出ないかを確かめる
 * 使い方: node tools/test/typing.js [種] [打つ本数] [並べる本数]
 * 1. cases.tsv のコマンドを、でたらめに選び、1 文字目から 1 文字ずつ増やして、説明と判定を作る
 * 2. シェルの言葉と記号を、でたらめに並べたものと、正しいコマンドを崩したもので、説明、判定、スクリプトの図、Tab キーの候補、種類の色分けを作る
 * 3. 同じ形をとても長くくり返したものを読む
 * 読むのは別のスレッドで行う。同じ所を読み続けて戻らないときは、どの入力で止まったかを書いて、不合格にする
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const SEED = Number(process.argv[2]) || 1;
const COUNT = Number(process.argv[3]) || 400;
const MIXED = Number(process.argv[4]) || 6000;
// 1 つの入力を読むのに、これより長くかかったら、止まっているとみなす（ミリ秒）
const LIMIT = 20000;

if (isMainThread) {
  let now = '', at = Date.now(), done = false;
  const worker = new Worker(__filename, { workerData: { seed: SEED, count: COUNT, mixed: MIXED }, resourceLimits: { maxOldGenerationSizeMb: 1500 } });
  const stop = (/** @type {string} */ why) => { if (done) return; done = true; console.log(`${why}: ${JSON.stringify(now.slice(0, 300))}`); console.log('戻ってこない入力がある'); process.exit(1); };
  worker.on('message', (/** @type {any} */ m) => {
    if (m.now !== undefined) { now = m.now; at = Date.now(); } else if (m.say) console.log(m.say); else { done = true; process.exit(m.code); }
  });
  worker.on('error', (e) => stop(`落ちた（${e.message}）`));
  worker.on('exit', () => stop('途中で終わった'));
  setInterval(() => { if (Date.now() - at > LIMIT) stop(`${LIMIT / 1000} 秒たっても戻らない`); }, 500);
} else {
  require('./load.js');
  const { explain } = globalThis.CommandExplain;
  const { summary } = globalThis.CommandEffect;
  const roll = require('../shared/random.js')(workerData.seed);
  const port = /** @type {import('worker_threads').MessagePort} */ (parentPort);
  const say = (/** @type {string} */ text) => port.postMessage({ say: text });
  let count = 0;
  const bad = new Set();
  // whole は、説明のほかに、スクリプトの図、Tab キーの候補、種類の色分けも作る
  const read = (/** @type {string} */ text, whole = false) => {
    count++;
    port.postMessage({ now: text });
    try {
      const e = explain(text);
      summary(e.commands, e.asts);
      if (whole) {
        globalThis.ScriptFlow.build([{ name: 'a.sh', text }]);
        globalThis.CommandComplete.complete(text, text.length, { aliases: new Map() });
        for (let at = 0; at <= text.length; at++) globalThis.CommandKinds.kindAt(e, at);
      }
    } catch (e) { const { message } = /** @type {Error} */ (e); if (!bad.has(message)) say(`例外が出た: ${JSON.stringify(text.slice(0, 300))} ${message}`); bad.add(message); }
  };

  const all = fs.readFileSync(path.join(__dirname, 'cases.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')[0].replace(/\\\\n|\\n/g, (m) => (m.length === 3 ? '\\n' : '\n')));
  // 前に止まったことや、例外の出たことのある形
  const list = ['python3 < < f', 'x=a; ls $x && ls', 'foo > f; bash f || ls', 'function } f()', 'function } a} ; f() echo', 'case) return (s', '[[ $x = y ]] || case <<< for EOF ${x[@]}', 'bash ${p:-${q:-/dev/fd/3 -c }} 3< f'];
  while (list.length < workerData.count) list.push(all[roll(all.length)]);
  for (const src of list) for (let k = 1; k <= Math.min(src.length, 200); k++) read(src.slice(0, k));
  say(`打っている途中の形: ${count} 通り`);

  count = 0;
  const WORDS = 'if then elif else fi for while until do done case esac in function select repeat foreach end { } [[ ]] [ ] ! time coproc ( ) (( )) $( ` " \' $(( | || & && ; ;; ;& ;;& < > >> <<EOF <<-E EOF <<< <( >( 2>&1 &> |& \\ # = x= x=1 x=$y x+=a x=(a x=( a[1]=b $x ${x} ${x[@]} ${x:- ${x/ $1 "$@" * ? ~ {a,b} {1..3} - -- -x -rf f() f g a s return break exit local export readonly unset set eval exec source . trap alias read echo ls cat test sh bash zsh -c sudo xargs find -exec awk sed cd printf tee EOF'.split(' ');
  const GAPS = [' ', ' ', ' ', ' ', '\n', ''];
  for (let k = 0; k < workerData.mixed; k++) {
    let text = '';
    // 半分は、正しいコマンドの途中を消したり、言葉を挟んだりしたもの
    if (k % 2) {
      text = all[roll(all.length)].slice(0, 300);
      for (let left = 1 + roll(3); left > 0; left--) {
        const at = roll(text.length + 1), how = roll(3);
        text = text.slice(0, at) + (how ? GAPS[roll(GAPS.length)] + WORDS[roll(WORDS.length)] + GAPS[roll(GAPS.length)] : '') + text.slice(how === 1 ? at : at + 1 + roll(6));
      }
    } else for (let left = 2 + roll(11); left > 0; left--) text += WORDS[roll(WORDS.length)] + GAPS[roll(GAPS.length)];
    read(text, true);
  }
  say(`でたらめな語の並びと、崩した形: ${count} 通り`);

  count = 0;
  const LONG = [['echo ', '{a,b}', ''], ['echo {', 'a,', '}'], ['echo ', '{1..9}', ''], ['', '(', ''], ['', '{ ', ''], ['echo ', '$(', ''], ['echo ', '"$(', ''], ['', 'if ', ''], ['', 'case ', ''], ['', 'function ', ''], ['', 'f() ', ''], ['', '} ', ''], ['x=', '${x:-', ''], ['echo $((', '(', ''], ['[[ ', '( ', ''], ['ls ', '| ', ''], ['', '<<A ', ''], ['', '! ', ''], ['', 'sudo ', 'ls'], ['', '\\\n', ''], ['echo ', "'", ''], ['echo ', '`', '']];
  for (const [head, one, tail] of LONG) for (const n of [30, 1100, 3000]) read(head + one.repeat(n) + tail);
  say(`同じ形のくり返し: ${count} 通り`);
  say(bad.size ? `${bad.size} 種類の例外が出る` : 'すべて止まらず、例外も出ない');
  port.postMessage({ code: bad.size ? 1 : 0 });
}
