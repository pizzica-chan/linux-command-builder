/*
 * 自分で登録したエイリアス（alias）。localStorage に保存する。
 * 説明では、コマンドの名前がエイリアスなら、中身に置き換えてから読む（置き換えるのは explain.js）
 */
(function (root) {
  'use strict';

  const KEY = 'linux-command-builder-aliases';

  // bash が alias の名前として受け付けない文字を含むか
  const BAD_NAME = /[\s/$`=|&;()<>"'\\]/;

  /** @param {string} name @param {string} text @returns {string} 登録できない理由。できるなら空 */
  function problem(name, text) {
    if (!name) return '名前を入れてください';
    if (BAD_NAME.test(name)) return '名前には、空白と / $ = | & ; ( ) < > や引用符を使えません';
    if (!text.trim()) return '中身のコマンドを入れてください';
    if (root.ShellParse.parse(text).errors.length) return '中身のコマンドの書き方に誤りがあります。引用符や括弧が閉じているかを確かめてください';
    return '';
  }

  /** @returns {Map<string, string>} */
  function load() {
    /** @type {Map<string, string>} */
    const map = new Map();
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (Array.isArray(list)) for (const x of list) if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && !problem(x[0], x[1])) map.set(x[0], x[1]);
    } catch (_) { /* 読めないブラウザでは、登録がないものとして動く */ }
    return map;
  }

  /** @param {Map<string, string>} map @returns {boolean} 保存できたか */
  function save(map) {
    try {
      localStorage.setItem(KEY, JSON.stringify([...map]));
      return true;
    } catch (_) { return false; }
  }

  // "cd $HOME" のように変数の入ったものは、置き換わる前の文字のまま読む
  function bodyOf(word) {
    if (!word.dynamic) return word.value.slice(word.value.indexOf('=') + 1);
    const t = word.text.slice(word.text.indexOf('=') + 1);
    return /^"[^]*"$/.test(t) ? t.slice(1, -1).replace(/\\(["\\$`])/g, '$1') : t;
  }

  // ~/.bashrc などから写した文の中の、alias の行を読む
  /** @param {string} text @returns {{ name: string, text: string }[]} */
  function read(text) {
    /** @type {{ name: string, text: string }[]} */
    const out = [];
    const { ast } = root.ShellParse.parse(text.replace(/\r\n?/g, '\n'));
    root.ShellParse.eachSimple(ast, (/** @type {ShellSimple} */ n) => {
      if (!n.words.length || n.words[0].value !== 'alias') return;
      // zsh の alias -g（行のどこでも使う）と -s（拡張子に付ける）は、コマンドの名前の代わりではないので読まない
      if (n.words.some((w) => /^-[a-zA-Z]*[gs]/.test(w.text))) return;
      for (const w of n.words.slice(1)) {
        const at = w.value.indexOf('=');
        if (at > 0) out.push({ name: w.value.slice(0, at), text: bodyOf(w) });
      }
    });
    return out;
  }

  // 登録したものを、alias の行にする。別のブラウザに移すときや、~/.bashrc に書くときに使う
  /** @param {Map<string, string>} map */
  function lines(map) {
    return [...map].map(([name, text]) => `alias ${name}='${text.replace(/'/g, "'\\''")}'`).join('\n');
  }

  root.CommandAliases = { KEY, problem, load, save, read, lines };
})(typeof window !== 'undefined' ? window : globalThis);
