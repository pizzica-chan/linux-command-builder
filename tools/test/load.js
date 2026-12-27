/* Node で、画面と同じ順にファイルを読み込む。順番は index.html から取る */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const files = fs.existsSync(path.join(root, 'index.html'))
  ? [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)">/g)].map((m) => m[1]).filter((f) => !/^(?:own|app|alias-app|cron-app|complete-app|kind-app|dom|script-app|script-examples|local-html)\.js$/.test(f))
  : [];
for (const f of files) require(path.join(root, f));
module.exports = { root, files };
