/*
 * 使用例（usages.js）が、辞書で正しく読めるかを確かめる。
 *   node tools/test/usages.js          書いた例をすべて調べる
 *   node tools/test/usages.js --todo   例のない、よく使うオプションと、引数を取るコマンドを並べる
 */
'use strict';
require('./load.js');
const { explain } = globalThis.CommandExplain;
const { COMMANDS } = globalThis.CommandDict;
const U = globalThis.CommandUsages;
let bad = 0;
const wrong = (/** @type {string} */ what, /** @type {string} */ why) => { bad++; console.log(`違う: ${what}\n   ${why.replace(/[\u0001\u0002]/g, '`')}`); };

// ll などの別名と local は、例のように 1 行だけで書くと、書き方の注意が出る
const SOFT = /^(?:ll|la|local)\b/;
/** @type {Set<string>} */
const all = new Set();
for (const raw of U.LIST.split('\n')) {
  if (!raw || raw.startsWith('# ')) continue;
  if (all.has(raw)) wrong(raw, '同じ行が 2 つある');
  all.add(raw);
  const m = /^@(\S+) (.*)$/.exec(raw);
  const cmd = m ? m[2] : raw;
  const now = explain(cmd);
  const c = m ? now.commands.find((/** @type {any} */ x) => x.info.name === m[1]) : now.commands[0];
  if (now.errors.length) wrong(raw, now.errors[0].message);
  if (!c || !c.info.spec) { wrong(raw, '辞書にないコマンド'); continue; }
  for (const i of c.info.items) if (/unknown|misplaced/.test(i.type)) wrong(raw, `読めないもの: ${i.word ? i.word.text : i.name}`);
  // コピーして使う人のために、パスワードをコマンドに書く例は出さない
  if (now.warnings.some((/** @type {any} */ w) => /パスワードをコマンドに書くと/.test(w.text))) wrong(raw, 'パスワードをコマンドに書いている');
  // 何も変えないのに「危険」と出るものは、注意のほうが間違っている
  if (U.levelOf(cmd) === 'danger' && globalThis.CommandEffect.summary(now.commands, now.asts).level === 'read') wrong(raw, '変更は見つからないのに、危険と出る');
  const warn = now.warnings.find((/** @type {any} */ w) => w.level === 'pitfall');
  if (warn && !SOFT.test(cmd)) wrong(raw, warn.text);
}

/** @type {Set<any>} */
const specs = new Set();
const walk = (/** @type {any} */ s) => { if (specs.has(s)) return; specs.add(s); for (const x of (s.subMap || new Map()).values()) walk(x); };
for (const s of COMMANDS.values()) walk(s);
/** @type {Set<string>} */
const used = new Set();
const count = { spec: 0, specHas: 0, common: 0, commonHas: 0, opt: 0, optHas: 0 };
const todo = [];
for (const s of specs) {
  const list = U.of(s);
  for (const u of list) {
    used.add(u.cmd);
    if (!u.text || /undefined|\[object/.test(u.text)) wrong(u.cmd, `要約がおかしい: ${u.text}`);
  }
  // 引数もよく使うオプションもないものは、名前だけで使うので、例は要らない
  const common = s.optList.filter((/** @type {any} */ o) => o.common);
  const need = Boolean(s.args && s.args.length) || common.length > 0;
  if (need) { count.spec++; if (list.length) count.specHas++; }
  const none = [];
  for (const o of s.optList) {
    // apt install -y の -y のように、親のオプションの例が、サブコマンドの例にあるときもある
    const has = [s, ...new Set((s.subMap || new Map()).values())].some((x) => U.of(x).some((u) => u.opts.has(o)));
    count.opt++;
    if (has) count.optHas++;
    if (!o.common) continue;
    count.common++;
    if (has) count.commonHas++; else none.push(o.names[0]);
  }
  if (need && !list.length || none.length) todo.push(`${U.pathOf(s)}${list.length ? '' : '（例がない）'} ${none.join(' ')}`);
}
// どの辞書の項目にも結び付かない行は、どこにも出ない
for (const raw of all) { const cmd = raw.replace(/^@\S+ /, ''); if (!used.has(cmd)) wrong(raw, 'どのコマンドの例にもならない'); }

const is = (/** @type {string} */ what, /** @type {any} */ got, /** @type {any} */ want) => { if (got !== want) wrong(what, `結果 ${got}\n   正解 ${want}`); };
const opt = (/** @type {any} */ s, /** @type {string} */ n) => s.optMap.get(n);
const tar = COMMANDS.get('tar');
is('オプションの例', U.one([tar], opt(tar, '-C')), 'tar -xzvf backup.tar.gz -C /tmp');
is('今の入力と同じ例は出さない', U.one([tar], opt(tar, '-C'), 'tar -xzvf backup.tar.gz -C /tmp') !== 'tar -xzvf backup.tar.gz -C /tmp', true);
is('サブコマンドの前に書くオプション', U.one([COMMANDS.get('git')], opt(COMMANDS.get('git'), '-C')), 'git -C ~/app status');
is('中身が同じコマンドの例を借りる', U.one([COMMANDS.get('docker-compose').subMap.get('down')]), 'docker-compose down');
is('fgrep は、正規表現の例を借りない', U.of(COMMANDS.get('fgrep')).some((u) => /\^#| -[a-z]*[EPG]/.test(u.cmd)), false);
is('zfgrep に -E は付けない', U.of(COMMANDS.get('zfgrep')).some((u) => / -[a-z]*[EPG]/.test(u.cmd)), false);
for (const [cmd, level] of [['mkfs -t ext4 /dev/sdb1', 'danger'], ['shred -u secret.txt', 'danger'], ['terraform destroy', 'danger'], ['nvme sanitize-log /dev/nvme0n1', 'read'], ['tar -xf app.tar.gz', 'change'], ['ls -la', 'read']]) is(`判定: ${cmd}`, U.levelOf(cmd), level);
is('egrep に -P は付けない', U.of(COMMANDS.get('egrep')).some((u) => /-P/.test(u.cmd)), false);

if (process.argv[2] === '--todo') console.log(todo.join('\n'));
const rate = (/** @type {number} */ a, /** @type {number} */ b) => `${a} / ${b}（${Math.round(a / b * 100)}%）`;
console.log(`例 ${all.size} 行。例のあるもの: 引数やよく使うオプションのあるコマンド ${rate(count.specHas, count.spec)}、よく使うオプション ${rate(count.commonHas, count.common)}、すべてのオプション ${rate(count.optHas, count.opt)}`);
console.log(bad ? `${bad} 件が違う` : 'すべて正しく読める');
process.exit(bad ? 1 : 0);
