/*
 * 共有するテスト（warnings.js、files.js）に渡す、Linux 版だけの決まり。PowerShell 版にも、同じ名前で別の中身のファイルがある
 */
'use strict';
require('../test/load.js');
const { explain } = globalThis.CommandExplain;
const { failOf } = globalThis.CommandDict;

/** 注意の { level, text } の一覧。how は「bash」か「同じ」だが、この版ではどちらもシェルのコマンドとして読む。
 * 「エラーになり、何も変わらない」のように、説明の文で伝えているものも、間違いとして数える
 * @param {string} how @param {string} src @returns {{ level: string, text: string }[]} */
const warnings = (how, src) => {
  const { warnings: list, commands } = explain(src, { cron: false });
  const fails = commands.filter((/** @type {any} */ c) => c.dead === 'fail').map((/** @type {any} */ c) => ({ level: 'pitfall', text: failOf(c.info) }));
  return [...list, ...fails].map((/** @type {any} */ w) => ({ level: w.level, text: w.text.replace(/[\u0001\u0002]/g, '`') }));
};

/** 要約に出る文。中に入れ子で出るものも、すべて並べる
 * @param {string} src @returns {string[]} */
const summary = (src) => {
  const flat = (/** @type {any[]} */ list) => /** @type {string[]} */ (list.flatMap((x) => [x.text, ...flat(x.kids)]));
  return flat(explain(src, { cron: false }).steps);
};

module.exports = {
  id: 'linux',
  warnings,
  summary,
  // all.js がまとめて動かすもの
  tests: ['tools/test/alias.js', 'tools/test/brief.js', 'tools/test/builder.js', 'tools/test/cases.js', 'tools/test/complete.js', 'tools/test/crontab.js', 'tools/test/effect.js', 'tools/test/files.js', 'tools/shared/fd-bash.js', 'tools/test/flow.js', 'tools/test/jumps.js', 'tools/test/typing.js', 'tools/test/kinds.js', 'tools/test/parse-bash.js', 'tools/test/parse-zsh.js', 'tools/test/state.js', 'tools/test/subst.js', 'tools/test/texts.js', 'tools/test/usages.js', 'tools/test/vars.js', 'tools/test/words.js'],
  // screen.js が入力して確かめるもの
  sample: { src: 'x=1 && rm -rf "$(pwd)"', shows: ['ディレクトリ', '変更あり', '危険'], colors: ['tok-cmd', 'tok-opt', 'sub1'] },
  // こちらだけが出すと決めた注意と、その理由。表と比べるときは数えない
  only: [
    [/^ファイルを直接書き換えます/, 'sed -i は、控えを残す書き方の案内を兼ねている'],
    [/許可のない相手に使うと/, 'nmap などの調べる道具は、PowerShell 版では扱わない'],
  ],
};
