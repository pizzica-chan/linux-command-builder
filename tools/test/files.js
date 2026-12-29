/*
 * echo … > f のあとの f の中身を、本物の bash と sh と zsh と同じに読めるかを確かめる。
 *   node tools/test/files.js [種] [本数]
 * ファイルに書くものと、それを包むもの（if、関数、( )、sh -c、繰り返し、cd など）を、でたらめに組み合わせたスクリプトを作り、
 * cat f が出した中身が、候補に入っているかを見る。書くのは、専用のフォルダー（一時フォルダーの files-test-種）の中だけ。
 * フォルダーは消さずに使い回し、1 本ごとに、中のファイルを空にする。リンクの名前だけは、前のものと混ざらないように、毎回変える
 */
'use strict';
require('./load.js');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { explain } = globalThis.CommandExplain;
const { VarValues } = /** @type {any} */ (globalThis);

const FROM = Number(process.argv[2]) || 1;
const COUNT = Number(process.argv[3]) || 200;
const roll = require('../shared/random.js')(FROM);
/** @template T @param {...T} list @returns {T} */
const pick = (...list) => list[roll(list.length)];

const DIR = path.join(fs.realpathSync(os.tmpdir()), `files-test-${FROM}`);
fs.mkdirSync(path.join(DIR, 'd'), { recursive: true, mode: 0o700 });

const STAMP = Date.now().toString(36);
function script(/** @type {number} */ nth) {
  const link = `l${STAMP}${nth}`;
  let last = 0;
  const id = () => ++last;
  let inside = false; // cd d の中か
  // 同じファイルを、いろいろな書き方で指す
  // はじめに cd していなければ、今いる場所が分からないので、/ から書いた名前とは見くらべられない
  const full = roll(2) === 0;
  const file = () => { const n = pick('f', 'f', 'f', 'g', 'g', link); return inside ? pick(`../${n}`, full ? `${DIR}/${n}` : `./../${n}`) : pick(n, n, `./${n}`, full ? `${DIR}/${n}` : n, n === link ? n : `"$${n.toUpperCase()}"`, full ? n : `"$PWD/${n}"`, `d/../${n}`); };
  const at = (/** @type {string} */ n) => (inside ? `../${n}` : n);
  const text = () => pick(`V${id()}`, `V${id()}`, '"$x"', `"a b${id()}"`);
  const write = () => pick(
    () => `echo ${text()} > ${file()}`, () => `echo ${text()} > ${file()}`, () => `echo ${text()} >> ${file()}`, () => `printf '%s\\n' ${text()} > ${file()}`,
    () => `printf V${id()} >> ${file()}`, () => `echo ${text()} | tee ${file()} > /dev/null`, () => `echo ${text()} | tee -a ${file()} > /dev/null`,
    () => `{ echo ${text()}; echo ${text()}; } > ${file()}`, () => `{ echo ${text()}; date > /dev/null; printf 'w\\n'; } >> ${file()}`, () => `cat > ${file()} <<X\n$x\nV${id()}\nX`,
    () => `: > ${file()}`, () => `cp ${at('f')} ${at('g')}`, () => `cp ${at('g')} ${at('f')}`, () => `sed -i s/V/W/ ${file()}`,
    () => `x=V${id()}`, () => `x=$(cat ${file()})`, () => `for i in 1 2; do echo $i >> ${file()}; done`,
  )();
  const more = () => pick(
    () => `mv ${at('f')} ${at('g')}`, () => `cp ${at(link)} ${at('g')}`, () => `cp ${at('f')} ${at(link)}`, () => `install -m 644 ${at('f')} ${at(pick('g', link))}`,
    () => `ln -sf ${pick('f', 'g')} ${at(link)}`, () => `ln -sf ${pick('f', 'g')} ${at(link)}`, () => `ln -f ${at(pick('f', 'g'))} ${at(link)}`,
    () => `sed -i ${pick("'s/[0-9]/X&/g'", '1d', "'$d'", "'$a z'", "'1i y'", "'/V/d'", '-E "s/(.)(.)/\\2\\1/"', "'2,3s/^/q/'", "-n '1p'")} ${file()}`, () => `perl -i -pe ${pick("'s/V/P/'", "'s/([a-z]) /$1/'", "'s/\d+/n/g'")} ${file()}`,
    () => `dd if=${at('f')} of=${at('g')} 2> /dev/null`, () => `echo ${text()} | dd of=${file()} 2> /dev/null`, () => `${pick('head -n 1', 'tail -n 1', 'sort', 'sed s/V/U/', 'tac', 'cat')} ${file()} > ${at('t')}; cat ${at('t')} > ${file()}`,
    () => `gzip -c ${file()} > ${at('t')}; zcat < ${at('t')} > ${at('g')}`, () => `echo VmFiCg== | base64 -d > ${file()}`, () => `awk 'BEGIN{print "k${id()}"}' >> ${file()}`,
    () => `echo ${text()} 3> ${file()} >&3`, () => { const n = pick('4', '5'); return `exec ${n}>> ${file()}; echo ${text()} >&${n}; exec ${n}>&-`; }, () => `x=$(cat < ${file()})`, () => `read -r x < ${file()}`, () => `while read -r y; do x=$y; done < ${file()}`,
    () => `echo x=V${id()} > ${at('s')}; . ${inside ? '../s' : './s'}`, () => `echo "echo V${id()} > ${file().replace(/["$]/g, '')}" > ${at('s')}; . ${inside ? '../s' : './s'}`, () => `(exec > ${file()}; echo ${text()})`,
  )();
  const see = () => `echo "<${id()}>"; cat ${file()}; echo "</>"`;
  const some = (/** @type {number} */ n, /** @type {number} */ deep) => `\n${Array.from({ length: n }, () => part(deep - 1)).join('\n')}\n`;
  /** @param {number} deep @returns {string} */
  const part = (deep) => {
    if (!deep || roll(3)) return roll(3) ? (roll(2) ? write() : more()) : see();
    const within = () => { if (inside) return write(); inside = true; const t = `cd d${some(2, deep)}cd ..`; inside = false; return t; };
    return pick(
      () => `if [ -n "$1" ]; then${some(1, deep)}else${some(1, deep)}fi`, () => `if ((${pick('0', '1', '1>2', '1<2')})); then${some(1, deep)}fi`, () => `(${some(2, deep)})`, () => `{${some(2, deep)}}`,
      () => { const f = `h${id()}`; return `${f}() {${some(2, deep)}}; ${f}`; }, () => `true && {${some(1, deep)}}`, () => `false || {${some(1, deep)}}`, () => `for j in 1 2; do${some(2, deep)}done`, within, within,
    )();
  };
  return `${full ? `cd ${DIR}; ` : ''}x=V0; F=f; G=${full ? `${DIR}/g` : './g'}\n${Array.from({ length: 3 + roll(4) }, () => part(2)).join('\n')}\n${see()}\n${see()}\n`;
}

let bad = 0, seen = 0, vague = 0, firm = 0;
const done = new Set();
for (let k = 0; k < COUNT; k++) {
  const shell = pick('bash', 'bash', 'zsh', 'sh');
  const made = script(k);
  // dash に (( )) はない
  const src = shell === 'sh' ? made.replace(/\(\((.*?)\)\)/g, (_, e) => `[ ${/^(?:1|1<2)$/.test(e) ? 0 : 1} -eq 0 ]`) : made;
  if (done.has(src)) continue;
  done.add(src);
  for (const n of ['f', 'g', 't', 's']) fs.writeFileSync(path.join(DIR, n), '');
  const out = spawnSync('bash', ['-c', 'ulimit -u 4000 -t 5; exec "$@"', '-', shell, ...(shell === 'zsh' ? ['-f'] : []), '-c', src], { cwd: DIR, encoding: 'utf8', timeout: 8000 });
  const now = explain(src, { zsh: shell === 'zsh' });
  const values = VarValues.of(now.asts, now.commands);
  for (const m of (out.stdout || '').matchAll(/<(\d+)>\n([\s\S]*?)<\/>/g)) {
    const from = src.indexOf(`echo "<${m[1]}>"`);
    const c = now.commands.find((/** @type {any} */ x) => x.info.name === 'cat' && x.node.start > from);
    const got = c && values.stored(c.node.words[1], c);
    seen++;
    if (got && got.lost) vague++;
    else if (got) firm += got.list.length;
    // まだ書いていないファイルは、空と同じに出る
    // 繰り返しの中で cd すると、はじめの場所が分からないときは、どのファイルかも決まらない
    if (!got && !/^cd /.test(src) && /for j[\s\S]*cd d/.test(src)) { vague++; continue; }
    if (!got || got.lost || (m[2] ? got.list.includes(m[2]) : true)) { if (got || !m[2]) continue; }
    bad++;
    if (bad < 6) console.log(`違う（${shell}）: ${m[1]} 番の中身は ${JSON.stringify(m[2])}、候補は ${JSON.stringify(got)}\n${src}`);
  }
}
console.log(`ファイルの中身: ${done.size} 本、見た所 ${seen}、そのうち決まらないもの ${vague}、ほかの所の候補は平均 ${(firm / Math.max(1, seen - vague)).toFixed(2)} 個\n${bad ? `${bad} 件が違う` : 'すべて合っている'}`);
process.exit(bad || !seen ? 1 : 0);
