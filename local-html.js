/*
 * アプリ全体を 1 つの HTML ファイル（ローカル版）にまとめて、ダウンロードする。
 * ビルドの手順がないので、ボタンを押したときに、公開しているファイルを読んで組み立てる。
 * 組み立てたものをリポジトリに置かないので、ソースを直せばダウンロードの中身も変わる。
 */
(function () {
  'use strict';

  const FILE_NAME = 'linux-command-builder.html';
  const ICON = 'favicon.svg';

  // index.html の中で、ほかのファイルを読み込むタグ
  const TAGS = /[ \t]*<(?:script\b([^>]*)>\s*<\/script>|link\b([^>]*)>)(?:\r?\n)?/g;
  // タグの属性の値。属性の順番や、defer などが付いているかは、配る所で変わることがある
  const attr = (text, name) => { const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(text); return m ? m[1] || m[2] || m[3] || '' : ''; };
  // このアプリのファイルを読み込むタグなら、種類と名前。ほかのサイトのもの（配る所が足した計測など）は outside
  function tagOf(script, link) {
    const url = script === undefined ? attr(link, 'href') : attr(script, 'src');
    const rel = script === undefined ? attr(link, 'rel') : '';
    if (!url || url.startsWith('data:') || (script === undefined && !/^(?:icon|apple-touch-icon|stylesheet)$/.test(rel))) return null;
    return { rel, name: url.replace(/^\.\//, '').replace(/\?.*$/, ''), outside: /^(?:[a-z]+:)?\/\//i.test(url) || url.startsWith('/cdn-cgi/') };
  }

  // まとめるために読むファイルの名前
  function filesIn(html) {
    const files = [];
    for (const [, script, link] of html.matchAll(TAGS)) {
      const t = tagOf(script, link);
      if (t && !t.outside && (!t.rel || t.rel === 'stylesheet' || t.name === ICON)) files.push(t.name);
    }
    return files;
  }

  // script と style の中身は終わりのタグなどを含むと途中で切れる
  function checked(name, text, pattern) {
    const found = pattern.exec(text);
    if (found) throw new Error(`${name} に「${found[0]}」があるので、HTML に埋め込めません`);
    return text;
  }

  // html は index.html の中身、files は { ファイル名: 中身 }
  function build(html, files) {
    const inline = (name) => `  <script data-file="${name}">\n${checked(name, files[name], /<\/script|<!-{2}/i)}\n<\/script>\n`;
    // 置き換えは関数で渡す。文字列で渡すと、中身にある $& などが特別な意味になり、壊れる
    return html.replace(TAGS, (tag, script, link) => {
      const t = tagOf(script, link);
      if (!t) return tag;
      if (t.outside) return '';
      const { rel, name } = t;
      if (rel === 'stylesheet') return `  <style>\n${checked(name, files[name], /<\/style/i)}\n  </style>\n`;
      if (rel) return name === ICON ? `  <link rel="icon" href="data:image/svg+xml,${encodeURIComponent(files[name])}" type="image/svg+xml">\n` : '';
      return inline(name);
    });
  }

  // ブラウザに残っている古いファイルが混ざらないように、サーバーに確かめてから使う
  async function read(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${url} を読み込めません（${res.status}）`);
    return res.text();
  }

  async function download() {
    const html = await read(location.pathname);
    const files = {};
    await Promise.all(filesIn(html).map(async (name) => { files[name] = await read(name); }));
    const url = URL.createObjectURL(new Blob([build(html, files)], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = FILE_NAME;
    document.body.append(a);
    a.click();
    a.remove();
    // すぐに消すと、保存が始まる前に中身がなくなるブラウザがある
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ファイルのまま開いたとき（ローカル版も含む）は、ほかのファイルを読めないので、ダウンロードできない。
  // ほかのページの中に表示しているときも、ダウンロードを止められることがあるので出さない
  const available = () => /^https?:$/.test(location.protocol) && window.top === window;

  window.LocalHtml = { FILE_NAME, filesIn, build, download, available };
})();
