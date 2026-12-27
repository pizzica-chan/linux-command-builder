/*
 * Linux 版と PowerShell 版で同じ中身にするファイル（files.txt の一覧）を比べて、写す。
 *   node tools/shared/files.js [場所]                 もう片方と比べる。違えば、終了コードが 1 になる
 *   node tools/shared/files.js --github [--wait=分]   GitHub の main と比べる。違えば、もう片方が push されるのを待って比べ直す
 *   node tools/shared/files.js --copy [場所] [--force]  このリポジトリのファイルを、もう片方に写す
 * 場所を書かないと、隣のフォルダー（../linux-command-builder か ../powershell-command-builder）を使う。
 * 隣になければ、比べるときだけ、GitHub の main を一時フォルダーに取ってくる。
 * 写す先で直したファイルは、上書きすると直しが消えるので、写さずに知らせる。--force を付けると上書きする。
 * 改行の違い（LF と CRLF）は比べない
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..', '..');
const LIST = 'tools/shared/files.txt';
const REPOS = { linux: 'linux-command-builder', powershell: 'powershell-command-builder' };
const git = (/** @type {string} */ dir, /** @type {string[]} */ ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const otherName = () => REPOS[require('./app.js').id === 'linux' ? 'powershell' : 'linux'];

// もう片方のリポジトリの場所
/** @param {string} [given] @param {boolean} [near] 手元にあるものだけを使うか */
function sibling(given, near = false) {
  const name = otherName();
  const dir = path.resolve(given || path.join(root, '..', name));
  if (fs.existsSync(path.join(dir, 'index.html'))) { console.log(`もう片方: ${dir}`); return dir; }
  if (given || near) throw new Error(`もう片方のリポジトリがありません: ${dir}`);
  return fetched(name);
}

// GitHub の main を、一時フォルダーに取ってくる
/** @param {string} name */
function fetched(name) {
  const to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'shared-')), name);
  execFileSync('git', ['clone', '-q', '--depth', '1', `https://github.com/pizzica-chan/${name}`, to], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`もう片方: GitHub の main（${git(to, 'log', '-1', '--format=%h %s')}）`);
  return to;
}

const text = (/** @type {string} */ file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const list = () => text(path.join(root, LIST)).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

/** @param {string} other @returns {{ name: string, how: string }[]} */
function differences(other) {
  return list().flatMap((name) => {
    const here = path.join(root, name);
    const there = path.join(other, name);
    if (!fs.existsSync(here)) return [{ name, how: 'こちらにない' }];
    if (!fs.existsSync(there)) return [{ name, how: 'もう片方にない' }];
    return text(here) === text(there) ? [] : [{ name, how: '中身が違う' }];
  });
}

// 写す先の中身が、このリポジトリの前の版と同じか。同じなら古いだけなので、上書きしても直しは消えない
function older(name, other) {
  const id = git(root, 'hash-object', `--path=${name}`, path.join(other, name));
  return git(root, 'log', '--all', '--no-abbrev', '--raw', '--format=', '--', name).split('\n').some((l) => l.includes(id));
}

function main() {
  const args = process.argv.slice(2);
  const given = args.find((a) => !a.startsWith('--'));
  const copy = args.includes('--copy');
  const github = args.includes('--github');
  let other = github ? fetched(otherName()) : sibling(given, copy);
  let diff = differences(other);
  // 両方を続けて push したときは、もう片方が届くまでの間だけ違う
  const wait = Number((args.find((a) => /^--wait=/.test(a)) || '').slice(7)) || 0;
  const until = Date.now() + wait * 60000;
  if (github && diff.length && wait) console.log(`中身が違うので、もう片方が push されるのを ${wait} 分まで待ちます: ${diff.map((d) => d.name).join('、')}`);
  while (github && diff.length && Date.now() < until) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);
    other = fetched(otherName());
    diff = differences(other);
  }
  if (!diff.length) { console.log(`共有する ${list().length} 個のファイルは、どちらも同じ`); return 0; }
  if (!copy) {
    for (const d of diff) console.log(`${d.how}: ${d.name}`);
    console.log('直した側で node tools/shared/files.js --copy を実行すると、もう片方に写せます');
    if (process.env.GITHUB_ACTIONS) console.log(`::error::もう片方の版とずれている: ${diff.map((d) => d.name).join('、')}。直した側で node tools/shared/files.js --copy を実行して、両方を push してください`);
    return 1;
  }
  const edited = diff.filter((d) => d.how === '中身が違う' && !older(d.name, other));
  if (edited.length && !args.includes('--force')) {
    for (const d of edited) console.log(`もう片方で直してある: ${d.name}`);
    console.log('写すと、もう片方で直したところが消えるので、何も写していません。先に、もう片方の直しをこちらに入れてください。');
    if (git(root, 'rev-parse', '--is-shallow-repository') === 'true') console.log('このリポジトリには前の版の記録が一部しかないので、古いだけのファイルも「直してある」と出ることがあります。git fetch --unshallow で確かめられます。');
    console.log('上書きしてよければ、--force を付けてください');
    return 1;
  }
  let bad = 0;
  for (const d of diff) {
    if (d.how === 'こちらにない') { bad++; console.log(`こちらにないので、写せません: ${d.name}`); continue; }
    fs.mkdirSync(path.dirname(path.join(other, d.name)), { recursive: true });
    fs.copyFileSync(path.join(root, d.name), path.join(other, d.name));
    console.log(`写した: ${d.name}`);
  }
  return bad ? 1 : 0;
}

module.exports = { sibling };
if (require.main === module) process.exit(main());
