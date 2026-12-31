/*
 * 辞書（commands/）から、注意（risk.js など）に要る分だけを抜き出した commands/brief.js を、作って確かめる。
 * PowerShell 版は、大きい辞書を持たずに、これを読む。
 *   node tools/test/brief.js            今の辞書から作ったものと同じか。大きい辞書を使ったときと、同じ注意が出るか
 *   node tools/test/brief.js --update   作り直す
 *   node tools/test/brief.js --all      出る注意の違いを、すべて並べる
 *   node tools/test/brief.js --files 一覧   一覧に並べた、手元のスクリプトで比べる
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { root } = require('./load.js');
const { COMMANDS, TRIAL, WRITES } = globalThis.CommandDict;
const FILE = path.join(root, 'commands/brief.js');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// 注意を調べるのに要るファイル。この順に読む
const BASE = ['shell-parse.js', 'shell-scan.js', 'commands/base.js'];
const REST = ['command-info.js', 'command-list.js', 'commands/aws-options.js', 'aws-check.js', 'shell-text.js', 'jumps.js', 'fd-flow.js', 'memo.js', 'guards.js', 'file-acts.js', 'var-values.js', 'alias-scope.js', 'near-files.js', 'program-files.js', 'fed-run.js', 'temp-dir.js', 'inner-run.js', 'risk-rules.js', 'risk.js'];

// ---------- 抜き出す ----------

// 規則の中に名前のあるものと、中で別のコマンドを動かすもの
function chosen() {
  const code = REST.map(read).join('\n');
  // 後ろに並べたものは、PowerShell 版だけの注意（unix-own.js）で使うもの
  const words = new Set([...[...code.matchAll(/'([a-z][\w.+-]*)'/g)].map((m) => m[1]), 'passwd', 'userdel', 'kill', 'pkill', 'killall', 'php', 'ruby', 'perl', 'node', 'source', '.']);
  const tests = [...code.matchAll(/(\/\^(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\n\\[])+\/)\.test\((?:name|info\.name|\w+\.info\.name|n\b)/g)].map((m) => new RegExp(m[1].slice(1, -1)));
  const nests = (s) => s.nest !== undefined || ['nestAfter', 'nestString', 'nestUntil', 'nestAssign', 'dashNest', 'evalWords'].some((k) => s[k]) || s.optList.some((o) => o.arg && /^(?:script|prog|filter)$/.test(o.arg.kind)) || Array.isArray(s.roles) && s.roles.some((r) => r.kind === 'script') || Boolean(s.subMap) && [...s.subMap.values()].some(nests);
  // 結果を書き込むファイルを指定できるもの
  const saves = (s) => s.optList.some(writing) || Boolean(s.subMap) && [...s.subMap.values()].some(saves);
  return [...new Set([...COMMANDS].filter(([n, s]) => words.has(n) || tests.some((re) => re.test(n)) || nests(s) || saves(s)).map(([, s]) => s))];
}
// 読み取りに使わないもの。説明の文や、変更があるかの判定など
const SKIP = new Set(['name', 'parent', 'optList', 'optMap', 'opts', 'roles', 'args', 'subMap', 'subs', 'aliases', 'sum', 'say', 'cat', 'does', 'given', 'also', 'tail', 'words', 'noman', 'man', 'modes', 'modeSay', 'idle', 'vain', 'acts', 'ops', 'shortOps', 'each', 'argNote', 'joined', 'told', 'place', 'adds', 'says', 'saves', 'spoils', 'nestNote', 'subMan', 'first', 'last', 'base', 'verbs', 'restWords', 'sizeNote', 'raw', 'zsh', 'builtin', 'dashNames', 'plusOperand']);
// 関数の中で使っている、辞書のファイルの中だけの名前（const）。その値も、一緒に写す
const files = fs.readdirSync(path.join(root, 'commands')).filter((f) => f !== 'brief.js').map((f) => read(`commands/${f}`)).map((code) => {
  /** @type {Map<string, string>} */
  const names = new Map();
  for (const m of code.matchAll(/^  const (\w+) = .*(?:\n(?!  \S).*)*(?:\n  [})\]].*)?/gm)) names.set(m[1], m[0]);
  return { code, names };
});
/** @type {Map<any, Map<string, string>>} */
const helpers = new Map();
function need(text) {
  const file = files.find((f) => f.code.includes(text));
  const own = helpers.get(file) || helpers.set(file, new Map()).get(file);
  const go = (/** @type {string} */ t) => {
    for (const [n] of t.matchAll(/(?<![.\w'])[A-Za-z_]\w*/g)) if (file.names.has(n) && !own.has(n)) { own.set(n, file.names.get(n)); go(file.names.get(n)); }
  };
  if (file) go(text);
  return text;
}
const put = (v) => (typeof v === 'function' ? need(v.toString()) : v instanceof RegExp ? v.toString() : JSON.stringify(v).replace(/"/g, "'"));
// 注意に要る、オプションの説明。書き込む先か、試すだけにするものか
const writing = (/** @type {any} */ o) => o.arg && WRITES.test((o.desc || '').replace(/（[^）]*）/g, ''));
const mark = (/** @type {any} */ o) => (writing(o) ? /書き足す/.test(o.desc) ? ' >>' : ' >' : TRIAL.test(o.desc || '') ? ' ?' : /^(?:版|使い方)を表示する$/.test(o.desc || '') ? ' !' : '');
function shorten(spec, aliases, pad) {
  const parts = [];
  // 種類は、fd-flow.js が使うものだけ（net は、アドレスを読むのにも使う）
  if (/^(?:dev|net|archive|package|db|service)$/.test(spec.cat)) parts.push(`cat: '${spec.cat}'`);
  for (const k of Object.keys(spec)) if (!SKIP.has(k) && spec[k] !== undefined && !(k === 'helpAs' && !spec[k])) parts.push(`${k}: ${k === 'plusToggle' ? "() => ''" : put(k === 'negate' ? ` ${spec.negate.split(' ').filter((/** @type {string} */ n) => n && spec.optMap.has(n)).join(' ')} ` : spec[k])}`); // plusToggle は、説明の文を返すだけ
  // PowerShell 版は、マニュアルの名前の一覧（option-names.js）を持たないので、-h で使い方を表示することも、ここに書いておく
  if (!spec.parent && !spec.helpAs && !spec.optMap.has('-h') && !globalThis.CommandDict.OTHER_H.has(spec.name) && [spec, ...(spec.subMap ? spec.subMap.values() : [])].some((/** @type {any} */ s) => globalThis.CommandAnalyze.namesOf(s).includes(' -h '))) parts.push('helpAs: /^-h$/');
  if (spec.steps) parts.push(`ops: ${put(spec.ops)}, shortOps: ${put(spec.shortOps)}`);
  if (spec.args) parts.push(`args: ${put(spec.args)}`);
  // 値の名前は使わない。中のコマンドなどの種類と、省けるかだけを残す
  const opts = spec.optList.map((/** @type {any} */ o) => o.names.join(' ') + (o.arg ? ` ${o.arg.optional ? '[' : ''}=v${/^(?:script|cmd|patterns|prog|filter)$/.test(o.arg.kind) ? `:${o.arg.kind}` : ''}${o.arg.optional ? ']' : ''}` : '') + mark(o));
  if (opts.length) parts.push(`opts: o(${put(opts.join(', '))})`);
  if (spec.subMap) {
    const names = new Map();
    for (const [n, s] of spec.subMap) names.set(s, [...(names.get(s) || []), n]);
    parts.push(`subs: {\n${[...names].map(([s, list]) => `${pad}  ${put(list.join(' '))}: ${shorten(s, list, `${pad}  `)},\n`).join('')}${pad}}`);
  }
  return parts.length ? `{ ${parts.join(', ')} }` : '{}';
}
function make() {
  const kept = new Set(chosen());
  // 載せないもののうち、エラーに決まった文しか出さない種類のもの
  const quiet = [...COMMANDS].filter(([, x]) => !kept.has(x) && !/^(?:dev|net|archive|package|db|service)$/.test(x.cat)).map(([n]) => n).join(' ');
  const adds = chosen().map((s) => `  add(${put([s.name, ...s.aliases].join(' '))}, ${shorten(s, s.aliases, '  ')});\n`).join('');
  // 使う順ではなく、もとのファイルの順に並べる
  const own = [...helpers].flatMap(([f, m]) => [...(f ? f.names : [])].filter(([n]) => m.has(n)).map(([, t]) => t));
  return `/*
 * コマンドの辞書のうち、注意（risk.js など）を調べるのに要る分だけ。PowerShell 版と同じファイル。
 * 手で直さない。もとは Linux 版の commands/ の辞書で、node tools/test/brief.js --update が作る
 */
(function (root) {
  'use strict';

  const { add } = root.CommandDict;
  // 後ろの > と >> は、書き込む先のファイルを指定するもの。? は、試すだけにするもの。! は、版か使い方を表示するだけのもの
  /** @type {Record<string, string>} */
  const TEXT = { '>': '{v} に書き込む', '>>': '{v} に書き足す', '?': '変えずに試す', '!': '版を表示する' };
  const o = (/** @type {string} */ t) => t.split(', ').map((l) => { const m = / (>>?|[?!])$/.exec(l); return m ? \`\${l.slice(0, m.index)} | \${TEXT[m[1]]}\` : \`\${l} | -\`; }).join('\\n');
${own.join('\n')}

${adds}  for (const n of '${quiet}'.split(' ')) root.CommandDict.QUIET.add(n);
})(typeof window !== 'undefined' ? window : globalThis);
`;
}

// ---------- 比べる ----------

function engine(brief) {
  const box = vm.createContext({ atob, btoa, TextDecoder });
  for (const [f, code] of [...BASE.map((f) => [f, read(f)]), ['commands/brief.js', brief], ...REST.map((f) => [f, read(f)])]) vm.runInContext(code, box, { filename: f });
  return box.CommandRisk;
}
// 手元のスクリプトでも比べるときは、パスを並べたファイルを、--files の後ろに書く
const inputs = () => {
  const at = process.argv.indexOf('--files');
  if (at > 0) return fs.readFileSync(process.argv[at + 1], 'utf8').trim().split('\n').map((f) => fs.readFileSync(f, 'utf8')).filter((s) => s.length < 60000);
  const lines = (/** @type {string} */ f) => read(f).split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'));
  const open = (/** @type {string} */ s) => s.replace(/\\\\n|\\n/g, (m) => (m.length === 3 ? '\\n' : '\n'));
  return [...new Set([...lines('tools/test/cases.tsv').map((c) => open(c[0])), ...lines('tools/shared/warnings.txt').map((c) => open(c[1]))])];
};

const brief = make();
if (process.argv.includes('--update')) { fs.writeFileSync(FILE, brief); console.log(`書き直した: commands/brief.js（${Math.round(brief.length / 1024)} KB）`); }
let bad = 0;
if (fs.readFileSync(FILE, 'utf8') !== brief) { bad++; console.log('commands/brief.js が古くなっています。node tools/test/brief.js --update で作り直してください'); }
const small = engine(brief);
const says = (/** @type {{ level: string, text: string }[]} */ l) => l.map((w) => `${w.level} ${w.text}`).join('\n');
const list = inputs();
let off = 0;
for (const src of list) {
  const [a, b] = [globalThis.CommandRisk.warnings(src), small.warnings(src)].map(says);
  if (a === b) continue;
  off++;
  if (off <= 10 || process.argv.includes('--all')) console.log(`違う: ${src.replace(/\n/g, '\\n').slice(0, 160)}\n   全部の辞書   ${a.replace(/\n/g, ' ／ ') || 'なし'}\n   短い辞書     ${b.replace(/\n/g, ' ／ ') || 'なし'}`);
}
console.log(`短い辞書（${Math.round(brief.length / 1024)} KB）と、全部の辞書の注意: ${list.length} 件\n${bad || off ? `${bad + off} 件が違う` : 'すべて合っている'}`);
process.exit(bad || off ? 1 : 0);
