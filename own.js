/*
 * Linux 版だけの決まり。
 * dom.js、kind-app.js、local-html.js、style.css は PowerShell 版と同じ中身のファイルなので、違うところをここと own.css に書く
 */
(function () {
  'use strict';

  function eachRow(rows, fn) {
    for (const r of rows) { fn(r); eachRow(r.kids, fn); }
  }

  /** コマンドを解析した結果 now から、文字の種類を塗る。paint は、始まりから終わりまでに種類（tok- のあとに付ける名前）を付ける関数
   * @param {any} now @param {(start: number, end: number, kind: string) => void} paint */
  function paintKinds(now, paint) {
    for (const k of now.keywords) paint(k.start, k.end, 'key');
    for (const c of now.commands) {
      if (c.detached) continue;
      for (const a of c.node.assigns) paint(a.start, a.end, 'var');
      for (const i of c.info.items) {
        if (i.type === 'name') paint(i.start, i.end, 'cmd');
        else if (i.type === 'sub') paint(i.start, i.end, 'sub');
        else if (i.type === 'opt' || i.type === 'num' || i.type === 'signal' || (i.type === 'unknown' && i.reason === 'opt')) paint(i.start, i.end, 'opt');
        if (i.valueSpan && !(i.opt.arg && i.opt.arg.kind === 'script')) paint(i.valueSpan.start, i.valueSpan.end, 'val');
      }
    }
    eachRow(now.rows, (r) => {
      if (r.detached) return;
      if (r.kind === 'op') paint(r.start, r.end, 'op');
      else if (r.kind === 'redir') paint(r.start, r.end, 'redir');
      else if (r.kind === 'comment') paint(r.start, r.end, 'comment');
      else if (r.kind === 'cron') paint(r.start, r.end, 'val');
      else if (r.kind === 'expand' && !r.sub) paint(r.start, r.end, 'var');
    });
  }

  window.Own = {
    // ローカル版のファイルの名前と、ブラウザに保存するときの名前のはじめに使う
    ID: 'linux-command-builder',
    // コマンド置換の始まりの記号
    SUBS: /\\*`|[$<>]\(/,
    SHELL: ['シェルの中だけ変わる', '今いる場所や変数など、今のシェルの中だけが変わります。'],
    paintKinds,
  };
})();
