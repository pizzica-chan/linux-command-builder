/*
 * Linux 版と PowerShell 版の両方で、同じ入力に同じ種類の注意が出るかを調べる。
 *   node tools/shared/warnings.js                 このアプリを、warnings.txt の表で調べる
 *   node tools/shared/warnings.js --both [場所]   もう片方のアプリも、このアプリの表で調べる（場所の決まり方は files.js の冒頭）
 *   node tools/shared/warnings.js --todo          「未対応」にしている行を並べる
 *   node tools/shared/warnings.js --show '入力'   その入力に出る注意と種類を見る（表に行を足すときに使う）
 * 文は 2 つのアプリで違うので、いちばん重い注意の重さと種類だけを比べる。このファイルと表は、両方のリポジトリで同じにする。
 * アプリごとに違うところ（コマンドの読ませ方など）は app.js に書く
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// 種類と、注意の文にある言葉
const KINDS = {
  消す: /データが壊れることが|消し|消え|中身ごと消すと|失われ|元に戻(?:せ|しにくく)|データが使えなく|データを失う|空になり|変更を捨て|書き換わります/,
  大事: /動くのに要る|^ホーム(?:ディレクトリ|フォルダー) .+ がなくなります|大事な場所|(?:マシン|パソコン)が動かなくなることが/,
  不明: /動かす中身は|プログラムの中身までは調べられません|動かすファイルの中身は|受け取った文字を|sed の e は|もう一度コマンドとして読まれ/,
  ネット: /ダウンロードした(?:もの|ファイル)|インターネットから受け取ったもの/,
  乗っ取り: /この(?:マシン|パソコン)でコマンドを動かせる/,
  ディスク: /ディスク/,
  秘密: /メモリの中身には、|^結果には、|^(?:この )?URL を知っている人は|パスワードをコマンドに書く|パスワードが、そのまま読める形で|鍵やパスワードが入っています|パスワードやトークンが入っている/,
  公開: /誰からでも(?:読める|、このポートに|使えること)/,
  お金: /お金がかかる|支払いが/,
  記録: /記録が残らず/,
  止まる: /止められることがあります|この値を読めなくなります|作業は消え|作業も途中で切れ|後始末をせず|シグナルを送|自分が動かしているもの|止めている間|途中で終わり|止まります|止まることがあります/,
  通信: /ファイアウォール|通信を止め|つながらなくな[るり]/,
  設定: /カーネルの設定|動いている Linux の設定|再起動すると元に戻り/,
  権限: /管理者の権限を渡します|ほかの人も、|だれでも書き換え|誰でも管理者|鍵でのログインを断る|この鍵を使わなく|すべての(?:権限|所有者)が変わり|中のものも、すべて変わり/,
  パスワード: /パスワードの設定/,
  履歴: /リモートの履歴|ほかの人の(?:変更|コミット)/,
  偽物: /偽物|本物の AWS か/,
  対象: /接続先が合っているか/,
  守り: /締め出していた相手|カーネルの一部として動くので|止めるはずの操作も|本物かを確かめなくなります/,
  起動: /起動しなくなります/,
  小さく: /今より小さくするときは/,
  見えない: /見えない文字/,
  増える: /増え続け|増えていき/,
  効かない: /は効きません/,
  エラー: /エラーに/,
  名前: /その名前に置き換わってから動きます/,
  終わらない: /エラーで止まるまで終わりません/,
  印: /いろいろな名前に合う印/,
  つなぎ: /全体が 1 つの値/,
  base64: /base64 として読まれ/,
  ない操作: /AWS CLI [\d.]+ にはありません/,
};
// 表に書く重さと、アプリの中での呼び名。「間違い」は、思ったとおりに動かない書き方
const LEVELS = { 危険: 'danger', 注意: 'caution', 間違い: 'pitfall' };
const NAMES = { linux: 'Linux版', powershell: 'PowerShell版' };

const args = process.argv.slice(2);
const after = (name) => { const k = args.indexOf(name); return k < 0 || !args[k + 1] || args[k + 1].startsWith('--') ? undefined : args[k + 1]; };
const app = require('./app.js');
const me = NAMES[app.id];

const kindsOf = (text) => Object.keys(KINDS).filter((k) => KINDS[k].test(text));
// 片方のアプリだけが出すと決めた注意は、比べる前に除く
const found = (how, src) => app.warnings(how, src).filter((w) => !app.only.some(([re]) => re.test(w.text)));
const worst = (list) => Object.keys(LEVELS).find((l) => l !== '間違い' && list.some((w) => w.level === LEVELS[l])) || 'なし';
const says = (list) => list.map((w) => `${Object.keys(LEVELS).find((l) => LEVELS[l] === w.level) || w.level}（${kindsOf(w.text).join('、') || '種類なし'}）${w.text}`).join('\n         ') || 'なし';

// 期待どおりか。「間違い」はほかの注意と一緒に出てもよく、危険と注意はいちばん重いものを見る
function fits(list, level, kind) {
  if (level === '間違い') return list.some((w) => w.level === 'pitfall' && KINDS[kind].test(w.text));
  return worst(list) === level && (level === 'なし' || list.some((w) => w.level === LEVELS[level] && KINDS[kind].test(w.text)));
}

// 表を読む。[{ how, src, level, kind, own, todo, why, at }]
function read(file) {
  const rows = [];
  const seen = new Set();
  for (const [k, line] of fs.readFileSync(file, 'utf8').split(/\r?\n/).entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const at = `${path.basename(file)} の ${k + 1} 行目`;
    const [how, src, want, diff = ''] = line.split('\t');
    const parse = (/** @type {string} */ s) => {
      const [level, kind = ''] = (s || '').trim().split(' ');
      if (level !== 'なし' && (!LEVELS[level] || !KINDS[kind])) throw new Error(`${at}：重さか種類が読めません：${s}`);
      return { level, kind };
    };
    if (!/^(?:bash|同じ)$/.test(how)) throw new Error(`${at}：はじめの列は「bash」か「同じ」です：${how}`);
    if (seen.has(`${how}\t${src}`)) throw new Error(`${at}：同じ入力がもうあります：${src}`);
    seen.add(`${how}\t${src}`);
    const row = { how, src: src.replace(/\\\\n|\\n/g, (m) => (m.length === 3 ? '\\n' : '\n')), written: src, ...parse(want), todo: false, own: null, why: '', at };
    for (const part of diff.split(' ／ ').filter(Boolean)) {
      const m = /^(Linux版|PowerShell版)：(未対応|対象外|\S+(?: \S+)?)（(.+)）$/.exec(part);
      if (!m) throw new Error(`${at}：違いの列は「PowerShell版：なし（理由）」の形で書きます：${part}`);
      if (m[1] !== me) continue;
      row.why = m[3];
      if (m[2] === '未対応') row.todo = true; else row.own = m[2] === '対象外' ? 'skip' : parse(m[2]);
    }
    rows.push(row);
  }
  return rows;
}

function run(rows) {
  const count = { ok: 0, todo: 0, skip: 0, bad: 0 };
  for (const r of rows) {
    if (r.own === 'skip') { count.skip++; continue; }
    const { level, kind } = r.own || r;
    const list = found(r.how, r.src);
    const good = fits(list, level, kind);
    if (r.todo && !good) { count.todo++; continue; }
    if (good && !r.todo) {
      count.ok++;
      // 理由のある違いが、なくなっていないか
      if (!r.own || !fits(list, r.level, r.kind)) continue;
    }
    count.bad++;
    if (r.todo) console.log(`直っている: ${r.written}\n   「${me}：未対応」を消してください（${r.at}）`);
    else if (good) console.log(`違いがない: ${r.written}\n   もう片方と同じ結果になったので、「${me}：…」を消してください（${r.at}）`);
    else console.log(`違う: ${r.written}（${r.at}）\n   期待   ${level} ${kind}\n   結果   ${says(list)}`);
  }
  console.log(`${me}の注意: ${rows.length} 行（合っている ${count.ok}、未対応 ${count.todo}、対象外 ${count.skip}）\n${count.bad ? `${count.bad} 行が違う` : 'すべて合っている'}`);
  return count.bad;
}

if (args.includes('--show')) {
  for (const how of ['bash', '同じ']) console.log(`${how}: ${says(found(how, after('--show') || ''))}`);
} else {
  const table = after('--table') || path.join(__dirname, 'warnings.txt');
  const rows = read(table);
  if (args.includes('--todo')) {
    for (const r of rows) if (r.todo) console.log(`${r.how}\t${r.written}\t${r.level} ${r.kind}\t${r.why}`);
    process.exit(0);
  }
  let bad = run(rows);
  if (args.includes('--both')) {
    const other = require('./files.js').sibling(after('--both'));
    try {
      process.stdout.write(execFileSync(process.execPath, [path.join(other, 'tools/shared/warnings.js'), '--table', table], { encoding: 'utf8' }));
    } catch (e) { bad++; process.stdout.write(e.stdout || `もう片方のアプリを調べられませんでした: ${e.message}\n`); }
  }
  process.exit(bad ? 1 : 0);
}
