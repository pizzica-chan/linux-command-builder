/*
 * commands/aws-options.js（AWS CLI の、操作ごとのオプションの名前の一覧）を、公式のリファレンスから作る。
 *
 *   node tools/aws/options.js urls 版 置き場所    取ってくるページの一覧を、curl の設定の形で出す
 *   node tools/aws/options.js make 版 置き場所    取ってきたページから、一覧を作り直す
 *
 * 例: node tools/aws/options.js urls 2.44.8 /tmp/aws > /tmp/aws.cfg
 *     curl -sf --compressed --create-dirs --parallel --parallel-max 10 -K /tmp/aws.cfg
 *     node tools/aws/options.js make 2.44.8 /tmp/aws
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const [mode, version, dir] = process.argv.slice(2);
if (!/^(?:urls|make)$/.test(mode || '') || !version || !dir) { console.error('使い方: node tools/aws/options.js urls|make 版 置き場所'); process.exit(2); }

const box = /** @type {any} */ (globalThis);
require(path.join(ROOT, 'commands', 'aws.js'));
/** @type {string[]} */
const keys = [];
for (const [service, ops] of box.AwsOps) for (const op of ops) keys.push(`${service} ${op}`);
const fileOf = (/** @type {string} */ key) => path.join(dir, `${key.replace(' ', '+')}.html`);

if (mode === 'urls') {
  for (const key of keys) console.log(`url = "https://awscli.amazonaws.com/v2/documentation/api/${version}/reference/${key.replace(' ', '/')}.html"\noutput = "${fileOf(key)}"`);
  process.exit(0);
}

// リファレンスには書いていないが、使えるもの。ページの続きを自分で取るときのオプションと、名前が変わる前のもの
// （PyPI の awscli 1.46 の引数の表で、書いていないという印の付いているもの）
const SILENT = `next-token= max-results= marker= max-records= limit= continuation-token= max-keys= key-marker= exclusive-start-key= max-buckets= max-directory-buckets=
  max-uploads= upload-id-marker= max-annotation-results= version-id-marker= max-parts= part-number-marker= max-datapoints= number-of-lines= exclusive-start-backup-arn=
  exclusive-start-table-name= preferred-cache-cluster-a-zs* code-sha-256= start-record-name= start-record-identifier= start-record-type= source-security-group-owner-id=
  source-security-group-name= from-port= to-port= ip-protocol= cidr-ip= authentication-code-1= authentication-code-2=`.trim().split(/\s+/);

/** @type {Map<string, Map<string, string>>} */
const all = new Map();
for (const key of keys) {
  if (!fs.existsSync(fileOf(key))) continue; // wait と wizard には、操作のページがない
  const html = fs.readFileSync(fileOf(key), 'utf8');
  const from = html.indexOf('id="synopsis"');
  const text = html.slice(from, html.indexOf('id="options"', from)).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  if (from < 0 || !text.includes('--region')) throw new Error(`${key}: 書き方の節を読めない`);
  // 値をいくつでも並べられるかは、説明の節の (list) で分かる
  const lists = new Set([...html.slice(from).replace(/<[^>]*>/g, '').matchAll(/(?<![\w-])--([a-z0-9][A-Za-z0-9-]*) \(list\)/g)].map((m) => m[1]));
  const opts = new Map();
  for (const m of text.matchAll(/(?<![\w-])--([a-z0-9][A-Za-z0-9-]*)((?: \[?<[^>]*>(?:\.\.\.\])?)*)/g)) opts.set(m[1], !m[2] ? '' : lists.has(m[1]) || /\.\.\.|> </.test(m[2]) ? '*' : '=');
  all.set(key, opts);
}
const rows = [...all.values()];
// --version は、リファレンスでは値を取るように書いてあるが、取らない
const common = [...rows[0]].filter(([n]) => rows.every((o) => o.has(n))).map(([n, k]) => (n === 'version' ? [n, ''] : [n, k]));
const FORM = ['cli-input-json', 'cli-input-yaml', 'generate-cli-skeleton'];

/** @param {Map<string, string>} opts */
function pack(opts) {
  const out = FORM.every((n) => opts.has(n)) ? ['@'] : [];
  for (const [n, kind] of opts) {
    if (common.some(([c]) => c === n) || out[0] === '@' && FORM.includes(n)) continue;
    if (n.startsWith('no-') && opts.has(n.slice(3)) && !opts.get(n.slice(3))) continue;
    out.push(`${n}${!kind && opts.has(`no-${n}`) ? '!' : kind}`);
  }
  return out;
}
let text = '', last = '';
for (const [key, opts] of all) {
  const [service, op] = key.split(' ');
  if (service !== last) text += `    ${last = service}\n`;
  text += `      ${[op, ...pack(opts)].join(' ')}\n`;
}
fs.writeFileSync(path.join(ROOT, 'commands', 'aws-options.js'), `/*
 * AWS CLI の、操作ごとのオプションの名前の一覧。PowerShell 版と同じファイル。
 * AWS CLI ${version} の公式のリファレンスから、tools/aws/options.js（Linux 版にある）で作る。手では直さない。
 * サービスの名前の行のあとに、「操作 オプション オプション …」の行が続く。頭の -- は省く。
 * 名前の後ろの = は値が要るもの、* は値をいくつでも並べられるもの、! は no- を付けた形もあるもの。
 * @ は ${FORM.map((n) => `--${n}`).join('、')} の 3 つ
 */
(function (root) {
  'use strict';

  const FORM = ' --cli-input-json= --cli-input-yaml= --generate-cli-skeleton?';
  // どの操作にも書けるもの
  const COMMON = '${common.map(([n, k]) => n + k).join(' ')}';
  // リファレンスには書いていないが、使えるもの（ページの続きを自分で取るオプションなど）。どの操作にあるかまでは調べていないので、ないとは言わない
  const SILENT = '${SILENT.join(' ')}';
  const LIST = \`
${text}  \`;

  const long = (/** @type {string} */ s) => s.split(' ').map((n) => (n === '@' ? FORM : n.endsWith('!') ? \` --\${n.slice(0, -1)} --no-\${n.slice(0, -1)}\` : \` --\${n}\`)).join('');
  /** @type {Map<string, string>} */
  const rows = new Map();
  let service = '';
  for (const l of LIST.split('\\n')) {
    const m = /^ {4}( {2})?(\\S+) ?(.*)$/.exec(l);
    if (m && !m[1]) service = m[2]; else if (m) rows.set(\`\${service} \${m[2]}\`, m[3]);
  }
  /** @type {Map<string, string>} */
  const made = new Map();

  /**
   * 「ec2 run-instances」のオプションを、' --image-id= --dry-run … ' の形で返す（option-names.js と同じ形で、* は値を並べるもの）。
   * 一覧にない操作では空。hidden なら、リファレンスに書いていないものも入れる
   * @param {string} key
   * @param {boolean} [hidden]
   */
  root.AwsOptions = (key, hidden) => {
    const row = rows.get(key);
    if (row === undefined) return '';
    if (!made.has(key)) made.set(key, \`\${long(row || '')} \`.replace(/ --(?= |$)/g, ''));
    return \`\${made.get(key)}\${hidden ? \`\${long(SILENT).slice(1)} \` : ''}\`;
  };
  root.AwsCommon = \`\${long(COMMON)} \`;
})(typeof window !== 'undefined' ? window : globalThis);
`);
console.log(`${all.size} 個の操作。どの操作にもあるもの: ${common.map(([n]) => n).join(' ')}`);
