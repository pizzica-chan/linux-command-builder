/*
 * 標準で入っているコマンドのうち、ほかのファイルに書いていないもの。
 * POSIX、coreutils、util-linux、bash の組み込みコマンド、資格試験（LPIC と LinuC のレベル 1）の範囲と照らし合わせて足した
 */
(function (root) {
  'use strict';

  const { add } = root.CommandDict;
  // 引数があるときとないときで、することが違うコマンドの文
  const some = (having, none) => (x) => (x.args.length ? having(x) : none ? (typeof none === 'function' ? none(x) : none) : null);

  // ---------- 文字を加工する ----------

  // pr の +2:5 や --pages=2:5
  const pages = (x) => { const m = /^(\d+)(?::(\d+))?$/.exec(x.plus || x.raw('--pages')); return m ? ` の ${x.code(m[1])} ページ目から${m[2] ? ` ${x.code(m[2])} ページ目まで` : 'あと'}` : ' '; };
  add('pr', { cat: 'text', sum: '文を印刷しやすいように、見出しとページの区切りを付けて表示する', say: (x) => `${x.args.length ? x.join(x.args) : '標準入力から受け取ったもの'}${pages(x)}を${x.num ? ` ${x.num} 段に並べて、` : '、'}${x.has('-t', '-T') ? '見出しやページの余白を付けずに表示する' : '見出しとページの区切りを付けて表示する'}`, also: '-l -h -n -m -d', args: 'ファイル:path*', plus: (/** @type {string} */ v) => { const m = /^(\d+):(\d+)$/.exec(v); return m ? `${m[1]} ページ目から ${m[2]} ページ目までを表示する` : '{v} ページ目から表示する'; }, num: '{v} 段に並べて表示する', opts: '* -l --length =行数:num | 1 ページを {v} 行にする\n* -h --header =見出し | 見出しを {v} にする\n* -n --number-lines [=形式] | 行番号を付ける\n* -d --double-space | 1 行おきに空ける\n-t --omit-header | ページの見出しと余白を付けない\n-T --omit-pagination | ページの見出しと余白を付けず、入力にある改ページも取り除く\n--pages =範囲 | {v} のページだけを表示する（2:5 なら、2 ページ目から 5 ページ目まで）\n-w --width =文字数:num | 幅を {v} 文字にする\n-m --merge | ファイルを横に並べて表示する\n-a --across | 段に分けるとき、横の順に並べる\n-o --indent =文字数:num | 左を {v} 文字空ける\n-r --no-file-warnings | 開けないファイルがあっても知らせない', shortOptional: ['-n'] });
  add('tsort', { cat: 'text', sum: '「A は B より先」という組を読んで、その順番を守るように並べ替える', given: ['{1} の「A は B より先」という組を読んで、その順番を守るように並べ替える'], args: 'ファイル:path?', opts: '' });
  add('ptx', { cat: 'text', sum: '文の中の語を見出しにして、前後の文と一緒に並べた索引を作る', given: ['{*} の中の語を見出しにして、前後の文と一緒に並べた索引を作る'], args: 'ファイル:path*', opts: '* -f --ignore-case | 大文字と小文字を区別せずに並べる\n* -w --width =文字数:num | 幅を {v} 文字にする\n-i --ignore-file =ファイル:path | {v} に書いた語を除く\n-o --only-file =ファイル:path | {v} に書いた語だけに絞る\n-r --references | 行の先頭の語を、場所の名前とみなす\n-A --auto-reference | ファイルの名前と行番号も表示する' });
  add('look', { cat: 'text', sum: '並べ替えてあるファイルから、決まった文字で始まる行を探す（ファイルがなければ英単語の一覧から探す）', args: '始まりの文字 ファイル:path?', given: ['英単語の一覧から、{1} で始まる語を探す', '{2} から、{1} で始まる行を探す'], opts: '* -f --ignore-case | 大文字と小文字を区別しない\n-d --alphanum | 文字と数字と空白だけを比べる\n-t --terminate =文字 | {v} までの部分だけを比べる\n-a --alternative | もう 1 つの英単語の一覧を使う' });
  add('col', { cat: 'text', sum: '重ね書きや逆送りの制御文字を取り除いて、普通の文にする（man の出力を保存するときなど）', args: '', opts: '* -b --no-backspaces | 重ね書きをやめて、最後の文字だけを残す（man の結果をファイルに保存するときに使う）\n* -x --spaces | タブの代わりに空白を使う\n-f --fine | 半分だけ下に進む動きを残す\n-h --tabs | 空白の代わりにタブを使う', say: (x) => (x.has('-b') ? '受け取った文から、重ね書きのための制御文字を取り除く' : null) });
  add('colrm', { cat: 'text', sum: '受け取った行から、決まった位置の文字を取り除く', args: '始まりの位置:num? 終わりの位置:num?', given: ['受け取った行から、{1} 文字目よりあとを取り除く', '受け取った行から、{1} 文字目から {2} 文字目までを取り除く'], opts: '' });
  add('sum', { cat: 'text', sum: 'ファイルの確認用の番号（古い方式）と大きさを表示する', args: 'ファイル:path*', given: ['{*} の確認用の番号（古い方式）と大きさを表示する'], opts: '-r | BSD の方式で計算する（書かなくても同じ）\n-s --sysv | System V の方式で計算する' });
  const BASE = (n) => ({ cat: 'text', sum: `データを ${n} の文字に変える。または、元に戻す`, args: 'ファイル:path?', opts: '* -d --decode | 元のデータに戻す\n* -w --wrap =文字数:num | {v} 文字ごとに改行する（0 で改行しない）\n-i --ignore-garbage | 元に戻すとき、関係のない文字を読み飛ばす', say: (x) => (x.has('-d') ? `${x.args.length ? x.arg(0) : '受け取った文字'} を ${n} から元のデータに戻す` : x.args.length ? `${x.arg(0)} を ${n} の文字に変えて表示する` : null) });
  add('base32', BASE('Base32'));
  add('basenc', { cat: 'text', sum: 'データを、選んだ方式の文字に変える。または、元に戻す', args: 'ファイル:path?', say: (x) => { const how = [['--base64', 'Base64'], ['--base64url', 'URL に書ける Base64'], ['--base32', 'Base32'], ['--base32hex', '並べ替えても順が変わらない Base32'], ['--base16', '16 進数'], ['--base2msbf', '2 進数'], ['--base2lsbf', '2 進数'], ['--z85', 'Z85']].find(([k]) => x.has(k)); const from = x.arg(0) || '標準入力から受け取ったもの'; return how ? (x.has('-d') ? `${how[1]}の文字 ${from} を、元のデータに戻す`.replace('Z85の', 'Z85 の').replace(/([a-z\d])の文字/i, '$1 の文字') : `${from} を ${how[1]} の文字に変える`) : null; }, opts: '* --base64 | Base64 を使う\n* --base64url | URL に書ける Base64 を使う\n--base32 | Base32 を使う\n--base32hex | 並べ替えても順が変わらない Base32 を使う\n* --base16 | 16 進数を使う\n--base2msbf | 2 進数（大きいほうの位が先）を使う\n--base2lsbf | 2 進数（小さいほうの位が先）を使う\n--z85 | Z85（ZeroMQ の方式）を使う\n* -d --decode | 元のデータに戻す\n* -w --wrap =文字数:num | {v} 文字ごとに改行する（0 で改行しない）\n-i --ignore-garbage | 元に戻すとき、関係のない文字を読み飛ばす' });
  add('ed red', { cat: 'text', man: 'ed', sum: 'ファイルを 1 行ずつの命令で編集する、昔からあるエディター', args: 'ファイル:path?', given: ['{1} を 1 行ずつの命令で編集する'], opts: '* -s --quiet --silent | 読み書きした大きさなどを表示しない\n* -p --prompt =文字 | プロンプト（入力を待つときの文字）を {v} にする\n-E --extended-regexp | 拡張正規表現を使う\n-G --traditional | 昔の動きに合わせる\n-l --loose-exit-status | 命令が失敗しても、終了コードを 0 にする\n-r --restricted | 今いるディレクトリの外のファイルや、ほかのコマンドを使えないようにする\n-v --verbose | 誤りを詳しく表示する' });
  add('m4', { cat: 'text', sum: '文の中のマクロ（名前を付けた置き換え）を、決めた文字に置き換えて出力する', args: 'ファイル:path*', given: ['{*} の中のマクロを置き換えて出力する'], opts: '* -D --define =名前=値 | マクロ {v} を決めておく\n-U --undefine =名前 | マクロ {v} をなかったことにする\n* -I --include =場所:path | 読み込むファイルを {v} からも探す\n-P --prefix-builtins | 組み込みのマクロの名前を m4_ で始まるものだけにする\n-s --synclines | 元のファイルの行番号を書き加える\n-E --fatal-warnings | 注意が出たら失敗とみなす' });
  add('uuencode', { cat: 'text', sum: 'ファイルを、メールなどで送れる文字に変えて出力する', args: 'ファイル:path? 元に戻すときの名前', given: ['受け取ったデータを、メールなどで送れる文字に変えて出力する（元に戻すときの名前は {1}）', '{1} を、メールなどで送れる文字に変えて出力する（元に戻すときの名前は {2}）'], opts: '* -m --base64 | Base64 の方式を使う\n-e --encode-file-name | ファイルの名前も変える' });
  add('uudecode', { cat: 'text', sum: 'uuencode で文字にしたものを、元のファイルに戻す', args: 'ファイル:path*', given: ['uuencode で文字にした {*} を、元のファイルに戻す'], opts: '* -o --output-file =ファイル:path | 結果を {v} に書き込む\n-c --ignore-chmod | 権限を元に合わせられなくても続ける' });

  // ---------- 圧縮したファイルをそのまま調べる ----------

  const G = (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*');
  // how は、決まった探し方をするもの（拡張正規表現の「拡張正規表現 」と、そのままの文字の「文字 」）
  const zgrep = (/** @type {string} */ kind, how = '') => ({ cat: 'text', noman: true, say: (/** @type {any} */ x) => { const pats = x.has('-e') ? x.vals('-e') : [x.arg(0)]; const files = x.has('-e') ? x.args : x.args.slice(1); return (x.has('-e') || how) && files.length ? `${kind} で圧縮した ${x.join(files)} の中から、${how}${x.join(pats)}${pats.length > 1 ? ' のどれか' : ''} ${how === '文字 ' ? 'を含む' : 'に合う'}行を探して表示する` : null; }, sum: `${kind} で圧縮したファイルの中から、パターンに合う行を探して表示する`, args: G, given: [null, `${kind} で圧縮した {2} の中から、{1} に合う行を探して表示する`, null], opts: '* -i | 大文字と小文字を区別しない\n* -n | 行番号も表示する\n* -v | 合わない行を表示する\n* -c | 合う行の数だけを表示する\n* -l | 合う行のあるファイルの名前だけを表示する\n* -E | 拡張正規表現を使う\n-F | 記号も、そのままの文字として探す\n-h | ファイルの名前を付けない\n-H | ファイルの名前を付ける\n-o | 合った部分だけを表示する\n-w | 語全体が合うものだけを探す\n-q | 何も表示せず、見つかったかどうかだけを返す\n-e =パターン:pattern | {v} を探す\n-A =行数:num | 合った行のあとの {v} 行も表示する\n-B =行数:num | 合った行の前の {v} 行も表示する\n-C =行数:num | 合った行の前後の {v} 行も表示する' });
  add('zegrep', { ...zgrep('gzip', '拡張正規表現 '), sum: 'gzip で圧縮したファイルの中から、拡張正規表現に合う行を探して表示する' });
  add('zfgrep', { ...zgrep('gzip', '文字 '), sum: 'gzip で圧縮したファイルの中から、決まった文字のある行を探して表示する' });
  for (const [name, kind] of [['bz', 'bzip2'], ['xz', 'xz']]) {
    add(`${name}grep`, zgrep(kind));
    add(`${name}egrep`, { ...zgrep(kind, '拡張正規表現 '), sum: `${kind} で圧縮したファイルの中から、拡張正規表現に合う行を探して表示する` });
    add(`${name}fgrep`, { ...zgrep(kind, '文字 '), sum: `${kind} で圧縮したファイルの中から、決まった文字のある行を探して表示する` });
  }
  add('zstdgrep', zgrep('zstd'));
  const pager = (kind) => ({ cat: 'view', noman: true, sum: `${kind} で圧縮したファイルの中身を、展開せずに 1 画面ずつ表示する`, args: 'ファイル:path+', given: [`${kind} で圧縮した {*} の中身を、1 画面ずつ表示する`], opts: '' });
  add('bzless bzmore', pager('bzip2'));
  add('xzless xzmore', pager('xz'));
  add('zstdless', pager('zstd'));
  const differ = (kind) => ({ cat: 'text', noman: true, sum: `${kind} で圧縮したファイルどうしの、中身の違いを表示する`, args: 'ファイル:path 比べるファイル:path?', given: [null, `${kind} で圧縮した {1} と {2} の、中身の違いを表示する`], opts: '* -u | 前後の行も付けた形で表示する\n-i | 大文字と小文字を区別しない\n-w | 空白の違いを無視する\n-q | 違うかどうかだけを表示する' });
  add('bzdiff', differ('bzip2'));
  add('xzdiff', differ('xz'));
  add('zcmp', { ...differ('gzip'), sum: 'gzip で圧縮したファイルどうしの、中身が同じかを調べる', given: [null, 'gzip で圧縮した {1} と {2} の、中身が同じかを調べる'], opts: '-s | 何も表示せず、同じかどうかだけを返す\n-l | 違う場所をすべて表示する' });
  add('zstdcat', { cat: 'view', noman: true, sum: 'zstd で圧縮したファイルの中身を展開して出力する', args: 'ファイル:path*', given: ['zstd で圧縮した {*} の中身を展開して出力する'], opts: '' });
  add('unzstd', { cat: 'archive', man: 'zstd', sum: 'zstd（.zst）で圧縮したファイルを元に戻す', args: 'ファイル:path*', say: root.CommandDict.zipSay('.zst', 'zstd', true, true), opts: '* -o =ファイル:path | 結果を {v} に書き込む\n* -f --force | 同じ名前のファイルがあっても、上書きする\n-c --stdout | 結果を標準出力に出す\n-k --keep | 圧縮したファイルを残す（書かなくても同じ）\n--rm | 圧縮したファイルを消す（標準出力に出すときは消さない）\n-q --quiet | 途中の知らせを表示しない' });
  add('brotli', { cat: 'archive', sum: 'ファイルを brotli（.br）で圧縮する。または、元に戻す', args: 'ファイル:path*', say: root.CommandDict.zipSay('.br', 'brotli', false, true), opts: '* -d --decompress | 圧縮したファイルを元に戻す\n* -c --stdout | 結果をファイルではなく標準出力に出す\n* -o --output =ファイル:path | 結果を {v} に書き込む\n* -q --quality =段階:num | 圧縮の強さを {v} にする（0〜11。大きいほど小さくなるが、時間が掛かる。何も書かなければ 11）\n* -k --keep | 元のファイルを残す（書かなくても同じ）\n-j --rm | 終わったあとで、元のファイルを消す\n-f --force | 同じ名前のファイルがあっても、上書きする\n-t --test | 圧縮したファイルが壊れていないか調べる\n-n --no-copy-stat | 元のファイルの日時や権限を引き継がない\n-v --verbose | 途中でしていることも表示する\n-w --lgwin =大きさ:num | 圧縮で手前を見る範囲を {v} にする（0、または 10〜24）\n-S --suffix =文字 | 名前の最後に付けるものを {v} にする（何も書かなければ .br）\n-Z --best | いちばん強く圧縮する\n' + [...'0123456789'].map((k) => `-${k} | 圧縮の強さを ${k} にする`).join('\n') });
  add('unlz4', { cat: 'archive', man: 'lz4', sum: 'lz4（.lz4）で圧縮したファイルを元に戻す', args: '入力:path? 出力:path?', say: (x) => (x.has('-t') ? `${x.arg(0)} が壊れていないかを調べる` : `${x.args.length ? x.arg(0) : '標準入力から受け取ったもの'} を元に戻す（展開する）${x.has('-c') ? '（結果は標準出力に出す）' : x.args.length > 1 ? `（${x.arg(1)} に書き込む）` : ''}${x.has('--rm') && x.args.length ? '。終わったら、圧縮したファイルを消す' : ''}`), opts: '* -c --stdout --to-stdout | 結果を標準出力に出す\n* -f --force | 同じ名前のファイルがあっても、上書きする\n-k --keep | 圧縮したファイルを残す（書かなくても同じ）\n--rm | 終わったあとで、圧縮したファイルを消す\n-t --test | 壊れていないかを調べる\n-v --verbose | 途中でしていることも表示する\n-q --quiet | 途中の知らせを表示しない' });
  add('lz4cat', { cat: 'view', man: 'lz4', noman: true, sum: 'lz4 で圧縮したファイルの中身を展開して出力する', args: 'ファイル:path*', given: ['lz4 で圧縮した {*} の中身を展開して出力する'], opts: '' });
  add('unbrotli', { cat: 'archive', man: 'brotli', sum: 'brotli（.br）で圧縮したファイルを元に戻す', args: 'ファイル:path*', say: root.CommandDict.zipSay('.br', 'brotli', true, true), opts: '* -c --stdout | 結果をファイルではなく標準出力に出す\n* -o --output =ファイル:path | 結果を {v} に書き込む\n-k --keep | 圧縮したファイルを残す（書かなくても同じ）\n-j --rm | 終わったあとで、圧縮したファイルを消す\n-f --force | 同じ名前のファイルがあっても、上書きする' });
  add('brcat', { cat: 'view', man: 'brotli', noman: true, sum: 'brotli で圧縮したファイルの中身を展開して出力する', args: 'ファイル:path*', given: ['brotli で圧縮した {*} の中身を展開して出力する'], opts: '' });
  add('compress', { cat: 'archive', sum: 'ファイルを古い方式（.Z）で圧縮する', args: 'ファイル:path*', opts: '* -d | 元に戻す\n* -c | 結果を標準出力に出す\n-f | 同じ名前のファイルがあっても、上書きする\n-r | 中のディレクトリもすべてたどる\n-v | 縮んだ割合を表示する\n-b =数:num | 使うビットの数を {v} までにする', say: root.CommandDict.zipSay('.Z', '古い方式（.Z）') });
  add('uncompress', { cat: 'archive', man: 'uncompress gzip', noman: true, sum: '古い方式（.Z）などで圧縮したファイルを元に戻す', args: 'ファイル:path*', say: root.CommandDict.zipSay('.Z', '古い方式（.Z）', true), opts: '* -c | 結果を標準出力に出す\n-f | 同じ名前のファイルがあっても、上書きする\n-v | 縮んでいた割合を表示する\n-k | 圧縮したファイルを残す' });
  add('lzma', { cat: 'archive', man: 'xz', sum: 'ファイルを lzma（.lzma）で圧縮する', args: 'ファイル:path*', opts: '* -d --decompress --uncompress | 元に戻す\n* -k --keep | 元のファイルを残す\n* -c --stdout --to-stdout | 結果を標準出力に出す\n-f --force | 同じ名前のファイルがあっても、上書きする\n-v --verbose | 進み具合などを表示する', say: root.CommandDict.zipSay('.lzma', 'lzma') });
  add('unlzma', { cat: 'archive', man: 'xz', sum: 'lzma（.lzma）で圧縮したファイルを元に戻す', args: 'ファイル:path*', say: root.CommandDict.zipSay('.lzma', 'lzma', true), opts: '* -k --keep | 圧縮したファイルを残す\n* -c --stdout --to-stdout | 結果を標準出力に出す\n-f --force | 同じ名前のファイルがあっても、上書きする\n-v --verbose | 進み具合などを表示する' });
  add('lzcat', { cat: 'view', man: 'xz', sum: 'lzma で圧縮したファイルの中身を展開して出力する', args: 'ファイル:path*', given: ['lzma で圧縮した {*} の中身を展開して出力する'], opts: '' });
  add('zipinfo', { cat: 'archive', sum: 'zip のファイルの中身の一覧を、詳しく表示する', args: 'ファイル:path 一覧に出すもの*', say: (x) => (x.args.length ? `${x.arg(0)} の中身${x.args.length > 1 ? `のうち ${x.join(x.args.slice(1))} ` : 'の一覧'}を、${x.has('-1', '-2') ? '名前だけ 1 行に 1 つずつ' : x.has('-h', '-t') && !x.has('-s', '-m', '-l', '-v') ? (x.has('-h') && x.has('-t') ? '見出しと合計だけ' : x.has('-h') ? '見出し（大きさと数）だけ' : '合計だけ') : '詳しく'}表示する${x.has('-x') ? `（${x.join(x.vals('-x'))} を除く）` : ''}`.replace('の一覧を、合計だけ', 'の、合計だけ').replace('の一覧を、見出し', 'の、見出し') : null), opts: '* -1 | 名前だけを表示する\n-2 | 名前だけを表示する（-h などの見出しも出せる）\n-s | ls -l のような短い形で表示する（書かなくても同じ）\n-x =名前:patterns | {v} に合うものを、一覧から除く\n-T | 日時を、並べ替えやすい数字の形式で表示する\n-z | アーカイブに付いているコメントも表示する\n-M | 1 画面ずつ表示する\n-l | 圧縮したあとの大きさも表示する\n-m | 縮んだ割合も表示する\n-v | もっと詳しく表示する\n-h | はじめの見出しを表示する\n-t | 終わりに合計を表示する' });
  add('bwrap', {
    cat: 'process', style: 'posix', nest: 0, sum: '見えるファイルやネットワークを限った場所（サンドボックス）を作って、その中でコマンドを実行する（bubblewrap）', args: '実行するコマンド:cmd', also: '--unshare-net --unshare-all --chdir',
    pairs: { ...Object.fromEntries(['--bind', '--bind-try', '--dev-bind', '--dev-bind-try', '--ro-bind', '--ro-bind-try', '--bind-fd', '--ro-bind-fd', '--symlink', '--file', '--bind-data', '--ro-bind-data'].map((o) => [o, ['中での場所']])), '--overlay': ['作業用の場所', '中での場所'], '--setenv': ['変数に入れる値'], '--chmod': ['権限を変える場所'] },
    opts: `
      * --bind =場所:path | {v} を、次に書いた場所に、読み書きできる形で見せる
      * --ro-bind =場所:path | {v} を、次に書いた場所に、読むだけにして見せる
      * --unshare-all | プロセスの番号、ネットワーク、ホスト名などを、すべて外と分ける
      * --unshare-net | ネットワークを分ける（中からは外につながらない）
      * --share-net | --unshare-all を付けても、ネットワークだけは外と同じものを使う
      * --tmpfs =中での場所:path | {v} を、終わると消える空の場所にする
      * --die-with-parent | 起動したシェルなどが終わったら、中のプロセスも終わらせる
      --bind-try =場所:path | {v} があれば、次に書いた場所に、読み書きできる形で見せる
      --ro-bind-try =場所:path | {v} があれば、次に書いた場所に、読むだけにして見せる
      --dev-bind =場所:path | {v} を、次に書いた場所に、機器のファイルも使える形で見せる
      --dev-bind-try =場所:path | {v} があれば、次に書いた場所に、機器のファイルも使える形で見せる
      --bind-fd =番号:num | ファイルディスクリプター {v} で開いた場所を、次に書いた場所に、読み書きできる形で見せる
      --ro-bind-fd =番号:num | ファイルディスクリプター {v} で開いた場所を、次に書いた場所に、読むだけにして見せる
      --remount-ro =中での場所:path | {v} を、読むだけに変える
      --overlay-src =場所:path | 重ねて見せるもののうち、読むだけの層を {v} にする
      --overlay =場所:path | 重ねて見せるもののうち、書き込む層を {v} にする（続けて、作業用の場所と、見せる場所を書く）
      --tmp-overlay =中での場所:path | 重ねたものを {v} に見せる。書いた分は、終わると消える
      --ro-overlay =中での場所:path | 重ねたものを {v} に、読むだけにして見せる
      --proc =中での場所:path | {v} に /proc を用意する
      --dev =中での場所:path | {v} に、最低限の機器だけの /dev を用意する
      --mqueue =中での場所:path | {v} に、メッセージキューを用意する
      --dir =中での場所:path | {v} にディレクトリを作る
      --file =番号:num | ファイルディスクリプター {v} の中身を、次に書いた場所のファイルにする
      --bind-data =番号:num | ファイルディスクリプター {v} の中身を、次に書いた場所に、読み書きできるファイルとして見せる
      --ro-bind-data =番号:num | ファイルディスクリプター {v} の中身を、次に書いた場所に、読むだけのファイルとして見せる
      --symlink =指す先:path | {v} を指すリンクを、次に書いた場所に作る
      --chmod =権限:mode | 次に書いた場所の権限を {v} にする
      --perms =権限:mode | 次に作るものの権限を {v} にする
      --size =大きさ:num | 次に作る --tmpfs の大きさを {v} バイトまでにする
      --unshare-user | ユーザーの番号を分ける
      --unshare-user-try | できれば、ユーザーの番号を分ける
      --unshare-ipc | プロセスどうしの共有を分ける
      --unshare-pid | プロセスの番号を分ける
      --unshare-uts | ホスト名を分ける
      --unshare-cgroup | 使える量のルールを分ける
      --unshare-cgroup-try | できれば、使える量のルールを分ける
      --userns =番号:num | ファイルディスクリプター {v} の、すでにあるユーザーの名前空間を使う
      --userns2 =番号:num | 用意ができたあと、ファイルディスクリプター {v} のユーザーの名前空間に移る
      --pidns =番号:num | ファイルディスクリプター {v} の、すでにあるプロセスの名前空間を使う
      --disable-userns | 中で、新しいユーザーの名前空間を作れないようにする
      --assert-userns-disabled | 中で新しいユーザーの名前空間を作れるなら、エラーにして止める
      --uid =番号:num | 中でのユーザーの番号を {v} にする
      --gid =番号:num | 中でのグループの番号を {v} にする
      --hostname =名前 | 中でのホスト名を {v} にする
      --chdir =場所:path | {v} に移ってから実行する
      --setenv =変数 | 次に書いた値を、環境変数 {v} に入れる
      --unsetenv =変数 | 環境変数 {v} を消す
      --clearenv | 環境変数を、PWD のほかはすべて消す
      --lock-file =場所:path | 動いている間、{v} をロックしておく
      --new-session | 端末から切り離す（中から端末に文字を打ち込まれるのを防ぐ）
      --as-pid-1 | 間に管理用のプロセスを置かずに、コマンドを 1 番のプロセスとして動かす
      --cap-add =権限 | 管理者の権限のうち {v} を渡す
      --cap-drop =権限 | 管理者の権限のうち {v} を外す
      --seccomp =番号:num | 使えるシステムコールを、ファイルディスクリプター {v} のルールで限る
      --add-seccomp-fd =番号:num | システムコールのルールを、ファイルディスクリプター {v} から足す
      --exec-label =ラベル | SELinux のラベルを {v} にして実行する
      --file-label =ラベル | 作るファイルの SELinux のラベルを {v} にする
      --args =番号:num | オプションの続きを、ファイルディスクリプター {v} から読む
      --argv0 =名前 | コマンドの名前を {v} として渡す
      --sync-fd =番号:num | 動いている間、ファイルディスクリプター {v} を開いておく
      --block-fd =番号:num | ファイルディスクリプター {v} に何か届くまで、始めるのを待つ
      --userns-block-fd =番号:num | ユーザーの名前空間ができたあと、ファイルディスクリプター {v} に何か届くまで待つ
      --info-fd =番号:num | 中のプロセスの情報を、ファイルディスクリプター {v} に書く
      --json-status-fd =番号:num | 始まりと終わりの情報を、JSON でファイルディスクリプター {v} に書く
      --level-prefix | エラーの文の始めに、重さの番号を付ける
      --version | 版を表示する
    `,
  });
  add('firejail', {
    cat: 'process', style: 'posix', nest: 0, sum: '見えるファイルやネットワークを限った場所（サンドボックス）を作って、その中でコマンドを実行する', args: '実行するコマンド:cmd', modes: '--list --tree --top --netstats --shutdown --version',
    opts: `
      * --private [=場所:path] | ホームディレクトリの代わりに、終わると消える空の場所を使う（場所を書くと、そこを使う）
      * --net =機器やnone | ネットワークに {v} を使う（none なら、どこにもつながらない）
      * --noprofile | 用意してある設定を使わない
      * --profile =ファイル:path | 設定を {v} から読む
      * --read-only =場所:path | {v} を、書き換えられないようにする
      * --whitelist =場所:path | ホームディレクトリなどのうち、{v} だけを見せる
      * --blacklist =場所:path | {v} を見えなくする
      --read-write =場所:path | {v} を、書き換えられるようにする
      --noblacklist =場所:path | {v} を見えなくする設定を、取り消す
      --nowhitelist =場所:path | {v} だけを見せる設定を、取り消す
      --bind =場所 | 「外の場所,中での場所」の {v} のとおりに見せる（管理者だけが使える）
      --tmpfs =場所:path | {v} を、終わると消える空の場所にする
      --overlay | 書き換えた分を、もとのファイルとは別の所にしまう
      --overlay-tmpfs | 書き換えた分は、終わると消える
      --private-tmp | /tmp を、終わると消える空の場所にする
      --private-dev | /dev に、最低限の機器だけを見せる
      --private-bin =名前 | 使えるコマンドを {v} だけにする
      --private-etc =名前 | /etc の中で見えるものを {v} だけにする
      --private-cache | ~/.cache を、終わると消える空の場所にする
      --chroot =場所:path | {v} をいちばん上（/）とみなして動かす
      --seccomp [=システムコール] | 危ないシステムコールを使えなくする
      --caps.drop =権限 | 管理者の権限のうち {v} を外す
      --caps.keep =権限 | 管理者の権限のうち {v} だけを残す
      --nonewprivs | sudo などで権限が増えるのを防ぐ
      --noroot | 管理者のユーザーを、中では使えなくする
      --nosound | 音を使えなくする
      --novideo | カメラなどを使えなくする
      --no3d | 画面を速く描く機能を使えなくする
      --nodbus | D-Bus を使えなくする
      --nogroups | 補助のグループを外す
      --notv | テレビのチューナーを使えなくする
      --nou2f | セキュリティキーを使えなくする
      --x11 [=種類] | 画面を、ほかのアプリから分ける
      --dns =アドレス | DNS サーバーを {v} にする
      --ip =アドレス | IP アドレスを {v} にする
      --hostname =名前 | 中でのホスト名を {v} にする
      --name =名前 | このサンドボックスに {v} という名前を付ける
      --env =変数と値 | 環境変数 {v} を決める
      --rmenv =変数 | 環境変数 {v} を消す
      --timeout =時間 | {v}（時:分:秒）たったら終わらせる
      --nice =数:num | 優先順位を {v} にする
      --cpu =番号 | {v} 番の CPU だけを使う
      --trace [=ファイル:path] | 開いたファイルなどを記録する
      --quiet | 知らせを表示しない
      --debug | 細かい動きも表示する
      --join =名前 | 動いているサンドボックス {v} の中で実行する
      --list | 動いているサンドボックスの一覧を表示する
      --tree | 動いているサンドボックスと、その中のプロセスを、木の形で表示する
      --top | 動いているサンドボックスの負荷を、表示し続ける
      --netstats | 動いているサンドボックスの通信量を、表示し続ける
      --shutdown =名前 | サンドボックス {v} を終わらせる
      --version | 版を表示する
    `,
  });
  add('zipgrep', { cat: 'archive', noman: true, sum: 'zip のファイルの中のファイルから、パターンに合う行を探す', args: 'パターン:pattern ファイル:path 対象*', say: (x) => { const out = x.after('-x'); return out.length && x.args.length - out.length >= 2 ? `${x.arg(1)} の中の${x.args.length - out.length > 2 ? ` ${x.join(x.args.slice(2, x.args.length - out.length))}` : 'ファイル'}から、${x.arg(0)} に合う行を探す（${x.join(out)} を除く）` : x.args.length > 2 ? `${x.arg(1)} の中の ${x.join(x.args.slice(2))} から、${x.has('-x') ? '行全体が ' : ''}${x.arg(0)} に合う行を探す` : null; }, given: [null, '{2} の中のファイルから、{1} に合う行を探す', null], opts: '* -i | 大文字と小文字を区別しない\n* -n | 行番号も表示する\n* -v | 合わない行を選ぶ\n* -l | 合う行のあるファイルの名前だけを表示する\n-c | 合う行の数だけを表示する\n-w | 語全体が合うものだけを選ぶ\n-h | ファイルの名前を付けない\n-x | 行全体が合うものだけを選ぶ（zip のファイルのあとに書くと、続けて書いた、中のファイルを除く）' });
  add('pax', { cat: 'archive', sum: 'ファイルをまとめたもの（アーカイブ）を作る。または、取り出す', args: 'ファイル:path*', opts: '* -w | アーカイブを作る\n* -r | アーカイブから取り出す\n* -f =ファイル:path | アーカイブのファイルを {v} にする\n* -v | 名前を表示しながら進める\n-z | gzip で圧縮する\n-x =形式 | 形式を {v} にする（ustar、cpio など）\n-a | 今あるアーカイブの後ろに加える\n-d | ディレクトリの中身を対象にしない\n-k | もうあるファイルは置き換えない\n-s =置き換え | 名前を {v} のルールで置き換える\n-t | 読んだファイルの、最後に読んだ日時を元に戻す', say: (x) => {
    const f = x.has('-f') ? x.val('-f') : 'アーカイブ';
    const t = x.args.length ? x.join(x.args) : '';
    if (x.has('-r') && x.has('-w')) return `${x.args.length > 1 ? `${x.join(x.args.slice(0, -1))} を ` : ''}${x.args.length ? x.arg(x.args.length - 1) : '別の場所'} へまとめてコピーする`;
    return x.has('-w') ? `${t || '受け取った名前のファイル'} をまとめて、${f} ${x.has('-a') ? 'の後ろに加える' : 'を作る'}` : x.has('-r') ? `${f} から${t ? ` ${t} を` : 'ファイルを'}取り出す` : `${f} の中身の一覧を表示する`;
  } });

  // ---------- ファイル ----------

  add('vdir', { cat: 'file', sum: 'ディレクトリの中身を、詳しく一覧で表示する（ls -l -b と同じ）', args: '場所:path*', given: ['{*} の中身を、詳しく一覧で表示する'], opts: '* -a --all | . で始まる隠しファイルも表示する\n* -h --human-readable | 大きさを K や M で読みやすく表示する\n* -t | 新しい順に並べる\n-S | 大きい順に並べる\n-r --reverse | 逆の順（大きいものや、あとの文字から先）に並べる\n-R --recursive | 中のディレクトリもすべて表示する\n-d --directory | 中身ではなく、ディレクトリそのものを表示する' });
  add('dircolors', { cat: 'file', sum: 'ls の色の設定を、シェルで読み込める形で表示する', args: 'ファイル:path?', given: ['{1} に書いた ls の色の設定を、シェルで読み込める形で表示する'], opts: '* -b --sh --bourne-shell | bash などのシェル用の形式で表示する\n-c --csh --c-shell | csh 用の形式で表示する\n* -p --print-database | はじめから入っている設定を表示する\n--print-ls-colors | 色を付けて表示する' });
  add('link', { cat: 'file', sum: 'ファイルに、もう 1 つの名前（ハードリンク）を付ける', args: 'ファイル:path 新しい名前:path', given: [null, '{1} に、もう 1 つの名前 {2}（ハードリンク）を付ける'], opts: '' });
  add('unlink', { cat: 'file', sum: 'ファイルを 1 つだけ消す', args: 'ファイル:path', given: ['{1} を消す'], opts: '' });
  add('mknod', { cat: 'file', sum: '機器を表す特別なファイルや、名前付きパイプを作る', args: '名前:path ファイルの種類 機器の番号*', opts: '* -m --mode =権限:mode | 権限を {v} にする\n-Z --context [=ラベル] | SELinux のラベルを付ける', say: some((x) => (x.rawArg(1) === 'p' ? `名前付きパイプ ${x.arg(0)} を作る` : /^[bcu]$/.test(x.rawArg(1) || '') ? `機器を表す特別なファイル ${x.arg(0)}（${x.rawArg(1) === 'b' ? 'ディスクのように、まとめて読み書きする' : '1 文字ずつ読み書きする'}種類${x.args.length > 3 ? `、番号は ${x.arg(2)} と ${x.arg(3)}` : ''}）を作る` : null)) });
  add('pathchk', { cat: 'file', sum: 'ファイルの名前が、使える長さと文字に収まっているかを調べる', args: '名前:path+', given: ['{*} が、ファイルの名前として使えるかを調べる'], opts: '* -p | どの OS でも使えるかを調べる\n-P | 空の名前と、- で始まる名前も調べる\n--portability | 上の 2 つをどちらも調べる' });
  add('mountpoint', { cat: 'disk', sum: 'ディレクトリに、ディスクなどがマウントしてあるかを調べる', args: '場所:path', say: (x) => (!x.args.length ? null : x.has('-x') ? `ディスクの機器 ${x.arg(0)} の番号（種類の番号と、その中での番号）を表示する` : `${x.arg(0)} に、ディスクなどがマウントしてあるかを調べる${x.has('-d') ? '。マウントしてあれば、そのディスクの番号を表示する' : ''}`), opts: '* -q --quiet | 何も表示せず、結果だけを返す\n-d --fs-devno | マウントしてあるディスクの番号を表示する\n-x --devno | ディスクの機器の番号を表示する\n--nofollow | シンボリックリンクをたどらない' });
  add('namei', { cat: 'file', sum: '場所の途中のディレクトリやリンクを 1 つずつ順に表示する（どこで権限が足りないかを調べるときに使う）', args: '場所:path+', given: ['{*} までの途中にあるディレクトリやリンクを、1 つずつ順に表示する'], opts: '* -l --long | 権限と所有者も表示する\n* -m --modes | 権限を表示する\n-o --owners | 所有者とグループを表示する\n-n --nosymlinks | シンボリックリンクをたどらない\n-x --mountpoints | ディスクなどがマウントしてある所に印を付ける\n-v --vertical | 権限と所有者を縦にそろえる' });
  add('hardlink', { cat: 'file', sum: '中身が同じファイルを探して、1 つの実体を共有するようにまとめる（ハードリンクにする）', args: '場所:path+', given: ['{*} の中で中身が同じファイルを探して、1 つの実体を共有するようにまとめる'], opts: '* -n --dry-run | まとめずに、結果だけを表示する\n* -v --verbose | 途中でしていることも表示する\n-c --content | 権限や日時が違っても、中身が同じならまとめる\n-t --ignore-time | 日時の違いを無視する\n-p --ignore-mode | 権限の違いを無視する\n-o --ignore-owner | 所有者の違いを無視する\n-f --respect-name | 名前も同じものだけに絞る\n-s --minimum-size =大きさ | {v} より小さいものを除く\n-x --exclude =パターン:pattern | 正規表現 {v} に合うものを除く' });

  // ---------- 画面と、ほかのユーザーへの知らせ ----------

  add('wall', { say: (x) => (x.args.length === 1 && /\//.test(x.rawArg(0) || '') ? `ログインしている全員の画面に、ファイル ${x.arg(0)} の中身を表示する` : null), cat: 'user', sum: 'ログインしている全員の画面に、文を表示する', args: '文*', given: ['ログインしている全員の画面に、{*} と表示する'], opts: '* -n --nobanner | 誰がいつ送ったかの見出しを付けない（管理者だけ）\n-t --timeout =秒数:num | 相手の画面に書けないとき、{v} 秒であきらめる\n* -g --group =グループ | グループ {v} の人だけに送る' });
  add('write', { cat: 'user', sum: 'ログインしているユーザーの画面に、文を送る（Ctrl+D で終わる）', args: 'ユーザー 端末?', given: ['ログインしている {1} の画面に、打った文を送る', '{1} の端末 {2} に、打った文を送る'], opts: '' });
  add('mesg', { cat: 'user', noman: true, sum: 'ほかのユーザーからの文を、自分の画面に出すかを調べる。または、変える', args: 'yかn?', opts: '-v --verbose | 今の状態も表示する', say: some((x) => (/^y/.test(x.rawArg(0)) ? 'ほかのユーザーからの文を、自分の画面に出すようにする' : /^n/.test(x.rawArg(0)) ? 'ほかのユーザーからの文を、自分の画面に出さないようにする' : null), 'ほかのユーザーからの文を、自分の画面に出すかどうかを表示する') });
  add('talk', { cat: 'user', noman: true, sum: 'ほかのユーザーと、画面を上下に分けて文字で話す', args: 'ユーザー 端末?', given: ['{1} と、文字で話す', '{1}（端末 {2}）と、文字で話す'], opts: '' });
  add('pinky', { cat: 'user', sum: 'ログインしているユーザーの一覧や情報を表示する（finger の簡単なもの）', args: 'ユーザー*', given: ['{*} の情報を表示する'], opts: '* -l | 詳しい形で表示する\n-s | 短い形で表示する\n-q | 名前と端末だけを表示する' });
  add('tabs', { cat: 'shell', noman: true, sum: '端末のタブの幅を変える', args: 'タブの幅や位置?', num: 'タブの幅を {v} 文字にする', opts: '-T =種類 | 端末の種類を {v} とする', say: (x) => (x.num === '0' ? '端末のタブの位置をすべて消す' : x.num ? `端末のタブの幅を ${x.num} 文字にする` : /^\d+(?:,\d+)+$/.test(x.rawArg(0) || '') ? `端末のタブの位置を、左から ${x.rawArg(0).split(',').join('、')} 文字目にする` : null) });
  add('scriptreplay', { cat: 'shell', sum: 'script で記録した画面の動きを、同じ速さで再生する', given: ['時刻の記録 {1} を使って、script で記録した画面の動きを、同じ速さで再生する', '時刻の記録 {1} と画面の記録 {2} から、script で記録した動きを、同じ速さで再生する', '時刻の記録 {1} と画面の記録 {2} から、script で記録した動きを、{3} 倍の速さで再生する'], args: '時刻の記録:path? 画面の記録:path? 再生する速さの倍率?', opts: '* -t --timing =ファイル:path | 時刻の記録 {v} を使う\n-s --typescript =ファイル:path | 画面の記録 {v} を使う\n* -d --divisor =倍率 | {v} 倍の速さで再生する\n* -m --maxdelay =秒数 | 止まっている時間を {v} 秒までにする' });

  // ---------- 日時 ----------

  add('hwclock', { modes: '-r -s -w --adjust', cat: 'service', sum: 'マシンに付いている時計（電源を切っても進む時計）の日時を表示する。または、変える', args: '', opts: '* -r --show | マシンの時計の日時を表示する\n* -s --hctosys | OS の時計を、マシンの時計に合わせる\n* -w --systohc | マシンの時計を、OS の時計に合わせる\n--set | マシンの時計を --date の日時に変える\n--date =日時 | 合わせる日時を {v} にする\n* -u --utc | マシンの時計を、協定世界時（UTC）とみなす\n-l --localtime | マシンの時計を、その地域の時刻とみなす\n--adjust | 時計のずれを直す\n--test | 実際には変えない\n-v --verbose | 計算の途中の値も表示する\n-f --rtc =ファイル:path | 時計の機器として {v} を使う', say: (x) => (x.has('-s', '-w', '--adjust', '-r') ? null : x.has('--set') ? `マシンに付いている時計を${x.has('--date') ? ` ${x.val('--date')} に` : ''}変える` : 'マシンに付いている時計の日時を表示する') });
  add('ncal', { cat: 'shell', sum: 'カレンダーを、曜日を縦に並べて表示する', args: '月か年*', given: ['{1} 年のカレンダーを、曜日を縦に並べて表示する', '{2} 年 {1} 月のカレンダーを、曜日を縦に並べて表示する', null], opts: '* -3 | 前の月と次の月も表示する\n* -w | 週の番号も表示する\n* -M | 月曜日から始める\n-S | 日曜日から始める\n* -b | cal と同じ並べ方で表示する\n-y | 1 年分を表示する\n-j | 1 月 1 日からの日数で表示する\n-A =数:num | あとの {v} か月も表示する\n-B =数:num | 前の {v} か月も表示する\n-m =月 | {v} 月を表示する\n-h | 今日に色を付けない' });
  add('tzselect', { cat: 'service', sum: '設定は変えずに、質問に答えて、住んでいる場所のタイムゾーンの名前を調べる', args: '', opts: '-n =数:num | 近い場所を {v} 個まで表示する\n-c =緯度と経度 | {v} に近い場所から選ばせる' });
  add('zdump', { cat: 'service', sum: 'タイムゾーンごとの今の時刻や、時差の変わる日時を表示する', args: 'タイムゾーン+', given: ['{*} の今の時刻を表示する'], opts: '* -v | 時差の変わる日時をすべて表示する\n-V | 時差の変わる日時を、余分なものを除いて表示する\n-c =年 | {v} 年までを表示する\n-i | 時差の変わる日時を、短い形で表示する' });
  add('ntpdate', { cat: 'service', man: 'ntpdate', noman: true, sum: 'NTP サーバーに合わせて、時計を 1 回だけ直す', args: 'サーバー:host+', given: ['{*} に合わせて、時計を 1 回だけ直す'], say: some((x) => (x.has('-q', '-d') ? `${x.join(x.args)} の時刻と、どれだけずれているかを調べる（時計は直さない）` : null)), opts: '* -q | 時計を直さずに、ずれを調べるだけにする\n* -u | 送り元に 1024 番より上のポートを使う（途中で通らないときに使う）\n-b | 少しずつではなく、すぐに合わせる\n-B | すぐにではなく、少しずつ合わせる\n-d | 時計を直さずに、調べる様子を詳しく表示する\n-s | 結果をログに記録する\n-v | 版を表示する\n-t =秒数 | 返事を {v} 秒まで待つ' });
  add('ntpq', { cat: 'service', noman: true, sum: '時刻合わせをする ntpd に、つながっているサーバーなどの状態を聞く', args: 'サーバー:host*', opts: '* -p --peers | 合わせる相手のサーバーと、時計のずれの一覧を表示する\n* -n --numeric | 名前ではなく IP アドレスで表示する\n* -c --command =命令 | 命令 {v} を実行する\n-4 --ipv4 | IPv4 を使う\n-6 --ipv6 | IPv6 を使う', say: (x) => (x.has('-p') ? `${x.args.length ? `${x.join(x.args)} が` : ''}時刻を合わせる相手のサーバーと、時計のずれの一覧を表示する` : null) });
  add('ntpd', { cat: 'service', noman: true, sum: 'NTP サーバーに合わせて、時計を合わせ続けるサーバーを動かす', given: ['{*} に合わせて、時計を合わせ続けるサーバーを動かす'], args: 'サーバー:host*', opts: '* -g | 時計が大きくずれていても合わせる\n* -q | 1 回合わせたら終わる\n* -n | 裏で動かさない\n-c =ファイル:path | 設定のファイル {v} を使う\n-p =ファイル:path | プロセスの番号を {v} に書く\n-u =ユーザー | ユーザー {v} として動かす\n-x | すぐにではなく、少しずつ合わせる' });
  add('chronyd', { cat: 'service', noman: true, sum: 'NTP サーバーに合わせて、時計を合わせ続けるサーバーを動かす', given: ['設定 {*} で、時刻を合わせ続けるプログラムを動かす'], args: '設定*', opts: '* -f =ファイル:path | 設定のファイル {v} を使う\n* -q | 1 回合わせたら終わる\n* -Q | 時計を変えずに、ずれを表示して終わる\n-d | 裏で動かさず、ログを画面に出す\n-n | 裏で動かさない\n-s | はじめに、マシンの時計から時刻を合わせる\n-v --version | 版を表示する\n-u =ユーザー | ユーザー {v} として動かす\n-4 | IPv4 だけを使う\n-6 | IPv6 だけを使う' });
  const CHRONY = { tracking: '時刻を合わせている先のサーバーと、今のずれの大きさを表示する', sources: '時刻を合わせる相手のサーバーの一覧を表示する', sourcestats: '時刻を合わせる相手ごとの、ずれの統計を表示する', activity: '時刻を合わせる相手のうち、つながっているものの数を表示する', makestep: '時計を、少しずつではなく、すぐに合わせる', clients: 'このマシンに時刻を聞いてきた相手の一覧を表示する', ntpdata: '時刻を合わせる相手との、やり取りの詳しい情報を表示する', online: 'サーバーに時刻を聞くのを再開する', offline: 'サーバーに時刻を聞くのを止める', burst: '続けて何回か時刻を聞く', waitsync: '時計が合うまで待つ', serverstats: 'サーバーとしての統計を表示する' };
  add('chronyc', { each: (v, C, k) => (k ? null : CHRONY[v] || null), cat: 'service', noman: true, style: 'posix', sum: '時刻合わせをする chronyd に、状態を聞いたり命令したりする', args: '命令? 引数*', opts: '* -n | 名前ではなく IP アドレスで表示する\n* -a | 認証する（今の版では何もしない）\n-c | カンマで区切った形で表示する\n-h =相手:host | {v} の chronyd につなぐ\n-m | 引数の 1 つずつを、それぞれ命令とみなす\n-p =ポート:num | ポート {v} につなぐ', say: (x) => CHRONY[x.rawArg(0)] || null });

  // ---------- ユーザーとグループ ----------

  add('adduser', { cat: 'user', sum: 'ユーザーを作る（Debian と Ubuntu では、質問に答えながら進める）', args: (x) => (x.has('--group') && !x.has('--system') ? 'グループ' : 'ユーザー グループ?'), say: some((x) => (x.args.length > 1 ? `ユーザー ${x.arg(0)} を、グループ ${x.arg(1)} に加える` : x.has('--group') ? (x.has('--system') ? `システム用のユーザー ${x.arg(0)} と、同じ名前のグループを作る` : `グループ ${x.arg(0)} を作る`) : `${x.has('--system') ? 'システム用の' : ''}ユーザー ${x.arg(0)} を作る`)), opts: '* --disabled-password | パスワードではログインできないユーザーにする\n* --system | システム用のユーザーにする\n* --ingroup =グループ | はじめのグループを {v} にする\n* --group | グループを作る（--system と一緒のときは、システム用のユーザーと、同じ名前のグループを作る）\n* --home =場所:path | ホームディレクトリを {v} にする\n* --no-create-home | ホームディレクトリを作らない\n* --shell =シェル:path | ログインしたときのシェルを {v} にする\n--uid =番号:num | 番号を {v} にする\n--gid =番号:num | グループの番号を {v} にする\n--gecos =説明 | 名前などの説明を {v} にする\n--comment =説明 | 名前などの説明を {v} にする\n--disabled-login | パスワードを決めるまで使えないユーザーにする\n--quiet | 途中の知らせを表示しない' });
  add('deluser', { cat: 'user', sum: 'ユーザーを消す（Debian と Ubuntu）', args: (x) => (x.has('--group') ? 'グループ' : 'ユーザー グループ?'), say: some((x) => (x.has('--group') ? `グループ ${x.arg(0)} を消す` : x.args.length > 1 ? `ユーザー ${x.arg(0)} を、グループ ${x.arg(1)} から外す` : `ユーザー ${x.arg(0)} を消す`)), opts: '* --remove-home | ホームディレクトリも消す\n* --remove-all-files | そのユーザーのファイルをすべて消す\n* --backup | 消す前に、ファイルを圧縮して残す\n--backup-to =場所:path | 残すものを {v} に置く\n--system | システム用のユーザーのときだけ消す\n--group | ユーザーではなく、グループを消す\n--quiet | 途中の知らせを表示しない' });
  add('addgroup', { cat: 'user', sum: 'グループを作る（Debian と Ubuntu）', args: 'グループ', given: ['グループ {1} を作る'], opts: '* --system | システム用のグループにする\n* --gid =番号:num | 番号を {v} にする\n--quiet | 途中の知らせを表示しない' });
  add('delgroup', { cat: 'user', man: 'delgroup deluser', sum: 'グループを消す（Debian と Ubuntu）', args: 'グループ', given: ['グループ {1} を消す'], opts: '* --only-if-empty | 入っている人がいないときだけ消す\n--system | システム用のグループのときだけ消す\n--quiet | 途中の知らせを表示しない' });
  add('chpasswd', { cat: 'user', sum: '「ユーザー:パスワード」の行を読んで、まとめてパスワードを変える', args: '', opts: '* -e --encrypted | もう暗号化してあるパスワードとして読む\n* -c --crypt-method =方式 | 暗号化の方式を {v} にする\n-m --md5 | MD5 で暗号化する\n-s --sha-rounds =回数:num | 計算を {v} 回繰り返す\n-R --root =場所:path | {v} を / とみなす' });
  add('newusers', { cat: 'user', sum: '一覧のファイルを読んで、ユーザーをまとめて作る', args: 'ファイル:path?', given: ['{1} を読んで、ユーザーをまとめて作る'], opts: '-r --system | システム用のユーザーにする\n--badname | 名前のルールに合わなくても作る' });
  add('chfn', { cat: 'user', sum: 'ユーザーの名前や電話番号などの情報を変える', args: 'ユーザー?', given: ['{1} の名前や電話番号などの情報を変える'], opts: '* -f --full-name =名前 | 名前を {v} にする\n-r --room =部屋 | 部屋の番号を {v} にする\n-w --work-phone =番号 | 会社の電話番号を {v} にする\n-h --home-phone =番号 | 自宅の電話番号を {v} にする\n-o --other =説明 | そのほかの情報を {v} にする' });
  add('pwck', { cat: 'user', sum: 'ユーザーの一覧のファイル（/etc/passwd と /etc/shadow）に、おかしい所がないかを調べる', given: ['{1} に、おかしい所がないかを調べる', '{1} と {2} に、おかしい所がないかを調べる'], args: 'ファイル:path*', opts: '* -r --read-only | 直さずに、誤りがないかを調べる\n* -s --sort | 番号の順に並べ替える\n* -q --quiet | 大きな問題だけを表示する' });
  add('grpck', { cat: 'user', sum: 'グループの一覧のファイル（/etc/group と /etc/gshadow）に、おかしい所がないかを調べる', given: ['{1} に、おかしい所がないかを調べる', '{1} と {2} に、おかしい所がないかを調べる'], args: 'ファイル:path*', opts: '* -r --read-only | 直さずに、誤りがないかを調べる\n* -s --sort | 番号の順に並べ替える\n-S --silence-warnings | 小さな問題は表示しない' });
  add('pwconv', { cat: 'user', sum: 'パスワードを /etc/passwd から /etc/shadow に移す', args: '', opts: '' });
  add('pwunconv', { cat: 'user', sum: 'パスワードを /etc/shadow から /etc/passwd に戻して、/etc/shadow を消す', args: '', opts: '' });
  add('grpconv', { cat: 'user', sum: 'グループのパスワードを /etc/group から /etc/gshadow に移す', args: '', opts: '' });
  add('grpunconv', { cat: 'user', sum: 'グループのパスワードを /etc/gshadow から /etc/group に戻して、/etc/gshadow を消す', args: '', opts: '' });
  add('faillog', { cat: 'user', sum: 'ログインに失敗した回数の記録を表示する。または、変える', args: '', say: (x) => { const who = x.has('-u') ? `ユーザー ${x.val('-u')} の` : ''; return x.has('-r') ? `${who}ログインに失敗した回数の記録を 0 に戻す` : x.has('-m') && x.raw('-m') === '0' ? `${who.replace(/の$/, 'が') || 'ユーザーが'}ログインに何回失敗しても、使えなくしない` : x.has('-m') ? `${who || 'ユーザーが'}ログインに ${x.val('-m')} 回失敗したら、使えなくする`.replace('のログインに', 'が、ログインに') : null; }, opts: '* -u --user =ユーザー | ユーザー {v} だけに絞る\n* -a --all | すべてのユーザーを表示する\n* -r --reset | 失敗した回数を 0 に戻す\n* -m --maximum =回数:num | {v} 回失敗したら使えなくする（0 なら、何回失敗しても使える）\n-l --lock-secs =秒数:num | 失敗したあと {v} 秒の間は使えなくする\n-t --time =日数:num | 最近 {v} 日の記録だけを表示する' });
  add('faillock', { cat: 'user', sum: 'ログインに失敗した記録（使えなくなったユーザー）を表示する。または、元に戻す', args: '', opts: '* --user =ユーザー | ユーザー {v} に対して行う\n* --reset | 記録を消して、使えるように戻す\n--dir =場所:path | 記録を置く場所を {v} とする', say: (x) => (x.has('--reset') ? `${x.has('--user') ? `ユーザー ${x.val('--user')} の` : ''}ログインに失敗した記録を消して、使えるように戻す` : x.has('--user') ? `ユーザー ${x.val('--user')} の、ログインに失敗した記録を表示する` : null) });
  add('login', { cat: 'user', sum: 'ユーザーを確かめて、ログインする', args: 'ユーザー? 環境変数*', given: ['{1} としてログインする'], opts: '-f =ユーザー | 確かめずに {v} としてログインする\n-h =相手:host | 離れた相手 {v} からのログインとして扱う\n-p | 環境変数を引き継ぐ' });
  add('nologin', { cat: 'user', noman: true, sum: 'ログインを断る文を出して、すぐに終わる（ログインさせないユーザーのシェルにする）', args: '', opts: '' });
  add('sg', { cat: 'user', dashIs: '-', noman: true, sum: '別のグループとして、コマンドを実行する', args: 'グループ コマンド:script?', given: ['グループ {1} として、シェルを開く', 'グループ {1} として、コマンドを実行する'], opts: '-c =コマンド:script | {v} を実行する\n- | ログインし直したときと同じ環境にする', say: (x) => (x.nested && x.args.length ? `グループ ${x.arg(0)} として、次のコマンドを実行する` : null) });
  add('sudoedit', { cat: 'user', noman: true, sum: '管理者の権限が必要なファイルを、エディターで開いて編集する', args: 'ファイル:path+', given: ['管理者の権限で {*} をエディターで開いて編集する'], opts: '* -u --user =ユーザー | ユーザー {v} の権限で編集する\n-g --group =グループ | グループ {v} の権限で編集する\n-n --non-interactive | パスワードが必要なときは、聞かずに失敗で終わる' });
  const AS = (sum, rest) => ({ cat: 'user', style: 'posix', nest: 0, sum, args: '実行するコマンド:cmd', ...rest });
  add('runuser', { cat: 'user', dashIs: '-l', sum: '別のユーザーとして、コマンドを実行する（管理者だけが使えて、パスワードを聞かない）', nest: (x) => (x.has('-u') ? 0 : undefined), args: (x) => (x.has('-u') ? '実行するコマンド:cmd' : 'ユーザー? 引数*'), opts: '* -l --login | ログインしたときと同じ環境にする\n* -u --user =ユーザー | ユーザー {v} として動かす（あとにコマンドを書く）\n* -c --command =コマンド:script | {v} を実行する\n* -s --shell =シェル:path | シェルに {v} を使う\n-g --group =グループ | グループを {v} にする\n-G --supp-group =グループ | グループ {v} も加える\n-m -p --preserve-environment | 環境変数を引き継ぐ\n-f --fast | シェルの設定のファイルを読まない（csh など）', say: (x) => {
    const who = x.has('-u') ? `ユーザー ${x.val('-u')}` : x.args.length ? `ユーザー ${x.arg(0)}` : '管理者（root）';
    return `${who} として、${x.nested ? '次のコマンドを実行する' : 'シェルを開く'}`;
  } });
  add('pkexec', AS('別のユーザー（普通は管理者）として、コマンドを実行する。画面で許可を聞く', { say: (x) => `${x.has('--user') ? `ユーザー ${x.val('--user')} ` : '管理者（root）'}として、${x.nested ? '次のコマンドを実行する' : 'シェルを開く'}（許可するかを画面で聞く）`, opts: '* --user =ユーザー | ユーザー {v} として動かす\n--disable-internal-agent | 端末での許可の質問を出さない\n--keep-cwd | 今いるディレクトリで動かす' }));
  add('doas', AS('管理者など、別のユーザーとしてコマンドを実行する（sudo より簡単な仕組み）', { say: (x) => (x.has('-C', '-L') ? null : `${x.has('-u') ? `ユーザー ${x.val('-u')} ` : '管理者（root）'}として、${x.nested ? '次のコマンドを実行する' : 'シェルを開く'}`), opts: '* -u =ユーザー | ユーザー {v} として動かす\n* -s | シェルを開く\n-n | パスワードが必要なときは、聞かずに失敗で終わる\n-C =ファイル:path | 設定のファイル {v} を調べる\n-L | 覚えている許可を忘れる' }));
  add('mkpasswd', { cat: 'user', sum: 'パスワードを、/etc/shadow に書ける形に暗号化して表示する', given: ['パスワード {1} を、/etc/shadow に書ける形に暗号化して表示する', 'パスワード {1} を、文字 {2} を混ぜて、/etc/shadow に書ける形に暗号化して表示する'], args: 'パスワード? 混ぜる文字?', opts: '* -m --method =方式 | 方式を {v} にする（sha-512、yescrypt など）\n* -s --stdin | パスワードを標準入力から読む\n-S --salt =文字 | 混ぜる文字を {v} にする\n-R --rounds =回数:num | 計算を {v} 回繰り返す\n-5 | md5crypt を使う', shortOptional: [] });

  // ---------- プロセス ----------

  add('batch', { cat: 'service', noman: true, sum: 'マシンの負荷が下がったら動かすコマンドを予約する（コマンドは標準入力から読む）', args: '', opts: '' });
  add('anacron', { modes: '-T', cat: 'service', noman: true, sum: 'いつも動いているとは限らないマシンで、日ごとや週ごとの作業を抜けなく動かす', given: ['日ごとや週ごとの作業のうち、{*} を抜けなく動かす'], args: '作業*', opts: '* -f | 前に動かした日に関係なく、すぐに動かす\n* -n | 待ち時間を置かずに、すぐに動かす\n* -T | 設定のファイルの書き方だけを調べる\n* -d | 裏で動かさず、進み具合を表示する\n-s | 1 つずつ順に動かす\n-u | 作業は動かさずに、日付だけを記録する\n-t =ファイル:path | 設定のファイル {v} を使う\n-S =場所:path | 記録を {v} に置く\n-q | エラーの出力に知らせを出さない' });
  add('chrt', { cat: 'process', style: 'posix', noman: true, sum: 'リアルタイムの優先度（ほかより先に CPU を使わせる順番）を調べる。または、変えてコマンドを実行する', nest: (x) => (x.has('-m', '-p') ? undefined : 1), args: (x) => (x.has('-m') ? '' : x.has('-p') ? (x.count > 1 ? 'リアルタイムの優先度 プロセスの番号' : 'プロセスの番号') : 'リアルタイムの優先度 実行するコマンド:cmd'), opts: '* -p --pid | 動いているプロセスに対して行う\n* -f --fifo | 先に来たものから、終わるまで続けて動かす方式にする\n* -r --rr | 順番に少しずつ動かす方式にする\n* -o --other | 普通の方式に戻す\n-b --batch | まとめて動かす処理向けの方式にする\n-i --idle | ほかに動くものがないときだけ動かす\n* -m --max | 使える優先度の範囲を表示する\n-a --all-tasks | すべてのスレッドに対して行う', say: (x) => (x.has('-m') ? '方式ごとの、使える優先度の範囲を表示する' : x.has('-p') ? (x.args.length > 1 ? `番号が ${x.arg(1)} のプロセスの、リアルタイムの優先度を ${x.arg(0)} にする` : x.args.length ? `番号が ${x.arg(0)} のプロセスの、リアルタイムの優先度を表示する` : null) : x.nested ? `リアルタイムの優先度を ${x.arg(0)} にして、次のコマンドを実行する` : null) });
  add('prlimit', { cat: 'process', style: 'posix', noman: true, sum: 'プロセスが使える量の上限（開けるファイルの数など）を表示する。または、変える', nest: (x) => (x.has('-p') ? undefined : 0), args: (x) => (x.has('-p') ? '' : '実行するコマンド:cmd'), opts: '* -p --pid =番号 | 番号が {v} のプロセスに対して行う\n* -n --nofile [=数] | 開けるファイルの数の上限（{v} に変える）\n* -u --nproc [=数] | プロセスの数の上限（{v} に変える）\n-c --core [=大きさ] | 異常終了の記録の大きさの上限（{v} に変える）\n-l --memlock [=大きさ] | メモリに固定できる量の上限（{v} に変える）\n-s --stack [=大きさ] | スタックの大きさの上限（{v} に変える）\n-v --as [=大きさ] | 仮想メモリの大きさの上限（{v} に変える）\n-f --fsize [=大きさ] | 作れるファイルの大きさの上限（{v} に変える）\n-t --cpu [=秒数] | 使える CPU の時間の上限（{v} に変える）\n-o --output =項目 | {v} の項目だけを表示する\n--noheadings | 見出しを付けない', say: (x) => (x.has('-p') ? `番号が ${x.val('-p')} のプロセスが使える量の上限を${['-n', '-u', '-c', '-l', '-s', '-v', '-f', '-t'].some((k) => x.raw(k)) ? '変える' : '表示する'}` : x.nested ? '使える量の上限を変えて、次のコマンドを実行する' : null) });
  add('fakeroot', { cat: 'process', style: 'posix', nest: 0, sum: '管理者になったつもりの環境を作って、その中でコマンドを実行する（パッケージを作るときなどに使う。本当の管理者にはならない）', args: '実行するコマンド:cmd', opts: '-s =ファイル:path | 終わるときに、持ち主などの記録を {v} に残す\n-i =ファイル:path | 前に残した記録 {v} を読んでから始める\n-u --unknown-is-real | 記録のないファイルは、本当の持ち主を見せる\n-l --lib =ファイル:path | 使うライブラリを {v} にする\n--faked =ファイル:path | 記録を受け持つプログラムを {v} にする\n-b =番号 | 使う番号（ファイルディスクリプター）を {v} からにする' });
  add('eatmydata', { cat: 'process', style: 'posix', nest: 0, sum: 'ディスクに書き終わるのを待たせずに、コマンドを速く実行する（途中で電源が切れると、書いたものを失うことがある）', args: '実行するコマンド:cmd', opts: '' });
  add('chronic', { cat: 'process', style: 'posix', nest: 0, sum: 'コマンドを実行して、失敗したときだけ、その出力を表示する', args: '実行するコマンド:cmd', opts: '-v | 標準出力と標準エラー出力を分けて、終了コードも表示する\n-e | 標準エラー出力に何か出たときも、失敗とみなす' });
  add('xvfb-run', { cat: 'process', style: 'posix', nest: 0, sum: '画面のないマシンで、見えない仮の画面を用意して、コマンドを実行する', args: '実行するコマンド:cmd', opts: '* -a --auto-servernum | 空いている画面の番号を探して使う\n* -s --server-args =引数 | 仮の画面のプログラムに {v} を渡す\n-n --server-num =番号 | 画面の番号を {v} にする\n-e --error-file =ファイル:path | エラーを {v} に残す\n-f --auth-file =ファイル:path | 認証の情報を {v} に入れる\n-l --listen-tcp | ネットワークからも、つなげるようにする\n-w --wait =秒数:num | 仮の画面ができるのを {v} 秒待つ' });
  add('dbus-run-session', { cat: 'process', style: 'posix', nest: 0, sum: 'D-Bus（アプリどうしが連絡に使う仕組み）を新しく用意して、コマンドを実行する', args: '実行するコマンド:cmd', opts: '--config-file =ファイル:path | 設定を {v} から読む\n--dbus-daemon =ファイル:path | 使うプログラムを {v} にする' });
  add('lsns', { cat: 'process', sum: '名前空間（コンテナなどで、プロセスやネットワークを分ける仕組み）の一覧を表示する', given: ['名前空間 {1} を使っているプロセスを表示する'], args: '名前空間の番号?', opts: '* -t --type =種類{mnt:ファイルの見え方;net:ネットワーク;ipc:プロセスどうしの共有;user:ユーザーの番号;pid:プロセスの番号;uts:ホスト名;cgroup:使える量;time:時計} | {v}の区切りだけを表示する\n* -p --task =番号 | 番号が {v} のプロセスの分だけを表示する\n* -l --list | 木の形ではなく、一覧で表示する\n-J --json | JSON で表示する\n-n --noheadings | 見出しを付けない\n-o --output =項目 | {v} の項目を表示する\n-r --raw | 列をそろえずに表示する' });
  add('unshare', { cat: 'process', style: 'posix', nest: 0, sum: '名前空間（プロセスやネットワークを、ほかから見えないように分ける仕組み）を新しく作って、その中でコマンドを実行する', args: '実行するコマンド:cmd', opts: '* -m --mount [=ファイル:path] | マウント（ファイルの見え方）を分ける\n* -n --net [=ファイル:path] | ネットワークを分ける\n* -p --pid [=ファイル:path] | プロセスの番号を分ける（-f も必要）\n* -f --fork | 新しいプロセスを作って動かす\n* -r --map-root-user | 中では管理者として見えるようにする\n* -U --user [=ファイル:path] | ユーザーの番号を分ける\n-u --uts [=ファイル:path] | ホスト名を分ける\n-i --ipc [=ファイル:path] | プロセスどうしの共有を分ける\n-C --cgroup [=ファイル:path] | 使える量のルールを分ける\n--mount-proc [=場所:path] | /proc をつなぎ直して、中のプロセスだけが見えるようにする\n--kill-child [=シグナル] | unshare が終わったら、中のプロセスも終わらせる', shortOptional: [] });
  add('ipcrm', { shortOptional: ['-a'], cat: 'process', sum: 'プロセスどうしが共有しているメモリなどを消す', args: '種類? 番号*', say: (x) => { const kind = { shm: '共有メモリ', msg: 'メッセージキュー', sem: 'セマフォ' }; if (x.has('-a')) return `自分が消せる${kind[x.raw('-a')] || '共有メモリ、メッセージキュー、セマフォ'}を、すべて消す`; const ids = x.args.slice(1);
    // ipcrm msg 1 sem 2 のように並べても、2 つ目の種類は番号として読まれる
    const odd = ids.filter((_, k) => /^[^\d$`"']/.test(x.rawArg(k + 1) || ''));
    const good = ids.filter((w) => !odd.includes(w));
    return kind[x.rawArg(0)] && good.length ? `番号が ${x.join(good)} の${kind[x.rawArg(0)]}を消す${odd.length ? `（${x.join(odd)} も番号として読もうとして、エラーになる）` : ''}` : null; }, opts: '* -m --shmem-id =番号 | 番号が {v} の共有メモリを消す\n* -s --semaphore-id =番号 | 番号が {v} のセマフォを消す\n* -q --queue-id =番号 | 番号が {v} のメッセージキューを消す\n-M --shmem-key =鍵 | 鍵が {v} の共有メモリを消す\n-S --semaphore-key =鍵 | 鍵が {v} のセマフォを消す\n-Q --queue-key =鍵 | 鍵が {v} のメッセージキューを消す\n-a --all [=種類] | すべて消す（{v} だけにもできる）' });
  add('lsipc', { cat: 'process', sum: 'プロセスどうしが共有しているメモリなどの、使用量と上限を表示する', args: '', opts: '* -m --shmems | 共有メモリの一覧を表示する\n* -q --queues | メッセージキューの一覧を表示する\n* -s --semaphores | セマフォの一覧を表示する\n-i --id =番号 | 番号が {v} のものを詳しく表示する\n-g --global | 全体の使用量と上限を表示する\n-J --json | JSON で表示する' });
  add('lsmem', { cat: 'process', sum: 'マシンに付いているメモリの範囲と、使える状態かを表示する', args: '', opts: '* -a --all | まとめずに、すべての名前空間を表示する\n-b --bytes | 大きさをバイトで表示する\n-J --json | JSON で表示する\n-o --output =項目 | {v} の項目を表示する\n--summary [=表示] | 合計の表示のしかたを決める（{v}。値を書かなければ、合計だけを表示する）', say: (x) => (x.has('--summary') && (!x.raw('--summary') || x.raw('--summary') === 'only') ? 'マシンに付いているメモリの大きさの合計を表示する' : `マシンに付いているメモリの範囲と、使える状態かを表示する${x.raw('--summary') === 'never' ? '（合計は表示しない）' : ''}`) });
  add('lslogins', { cat: 'user', sum: 'このマシンのユーザーの一覧と、最後にログインした日時などを表示する', args: 'ユーザー?', given: ['{1} の情報を詳しく表示する'], opts: '* -u --user-accs | 普通のユーザーだけを表示する\n* -s --system-accs | システム用のユーザーだけを表示する\n* -L --last | 最後のログインの情報を表示する\n-p --pwd | パスワードの状態を表示する\n-G --supp-groups | 入っているグループを表示する\n-a --acc-expiration | 期限の情報を表示する\n-f --failed | 最後に失敗したログインの情報を表示する\n-l --logins =ユーザー | ユーザー {v} だけを表示する\n-g --groups =グループ | グループ {v} の人だけを表示する\n-o --output =項目 | {v} の項目を表示する' });
  add('slabtop', { cat: 'process', sum: 'カーネル（OS の中心）が使っているメモリの内訳を見続ける（q で終わる）', say: (x) => (x.has('-o') ? 'カーネル（OS の中心）が使っているメモリの内訳を、1 回だけ表示する' : null), args: '', opts: '* -o --once | 1 回だけ表示して終わる\n* -d --delay =秒数 | 更新の間隔を {v} 秒にする\n* -s --sort =順 | {v} の順に並べる（c で大きさの順）' });
  add('tload', { cat: 'process', sum: 'マシンの負荷の移り変わりを、端末にグラフで表示する', given: ['端末 {1} に、マシンの忙しさ（ロードアベレージ）をグラフで表示し続ける'], args: '端末?', opts: '-d --delay =秒数 | 更新の間隔を {v} 秒にする\n-s --scale =数 | 縦の目盛りの間を {v} 行にする' });
  add('pidwait', { cat: 'process', noman: true, sum: '名前などに合うプロセスが終わるまで待つ', args: 'パターン:pattern', given: ['名前が {1} に合うプロセスが終わるまで待つ'], opts: '* -f --full | 名前だけでなく、引数まで含めた全体で探す\n* -e --echo | 待つプロセスを表示する\n-u --euid =ユーザー | ユーザー {v} のプロセスだけに絞る\n-x --exact | 名前がぴったり合うものだけに絞る\n-n --newest | いちばん新しいものだけに絞る\n-o --oldest | いちばん古いものだけに絞る' });

  // ---------- カーネルの部品と機器 ----------

  add('insmod', { cat: 'process', sum: 'カーネルモジュール（OS の部品）のファイルを読み込む（必要なほかの部品は読み込まない）', args: 'ファイル:path 設定*', given: ['カーネルモジュール（OS の部品）{1} を読み込む', null], opts: '' });
  add('rmmod', { cat: 'process', sum: '読み込まれているカーネルモジュール（OS の部品）を外す', args: 'モジュール+', given: ['カーネルモジュール（OS の部品）{*} を外す'], opts: '-f --force | 使われていても無理に外す（マシンが止まることがある）\n-v --verbose | することを表示する\n-s --syslog | 知らせをログに記録する' });
  add('modinfo', { cat: 'process', sum: 'カーネルモジュール（OS の部品）の説明や設定できる項目を表示する', args: 'モジュール+', say: some((x) => (x.has('-F') ? `カーネルモジュール（OS の部品）${x.join(x.args)} の、項目 ${x.val('-F')} だけを表示する` : null)), given: ['カーネルモジュール（OS の部品）{*} の説明や設定できる項目を表示する'], opts: '* -F --field =項目 | 項目 {v} だけを表示する\n* -p --parameters | 設定できる項目だけを表示する\n* -n --filename | ファイルの場所だけを表示する\n-d --description | 説明だけを表示する\n-a --author | 作った人だけを表示する\n-l --license | ライセンスだけを表示する\n-k =版 | カーネル {v} のものを調べる' });
  add('depmod', { cat: 'process', sum: 'カーネルモジュール（OS の部品）どうしの、どれがどれを必要とするかの一覧を作り直す', given: ['カーネルの版 {1} の、カーネルモジュール（OS の部品）どうしの、どれがどれを必要とするかの一覧を作り直す'], args: '版? ファイル:path*', opts: '* -a --all | すべてのモジュールを調べる（書かなくても同じ）\n* -A --quick | 新しくなったものがあるときだけ作り直す\n* -n --dry-run --show | 書き込まずに、画面に表示する\n-b --basedir =場所:path | {v} の中のモジュールを調べる\n-e --errsyms | 見つからない名前を表示する\n-F --filesyms =ファイル:path | カーネルの名前の一覧 {v} を使う\n-v --verbose | モジュールごとに、何に頼っているかを表示する' });
  add('udevadm', { cat: 'process', sum: '機器がつながったときの動き（udev）を、調べたり、もう一度行わせたりする', args: '', opts: '-d --debug | 詳しいログを表示する\n--version | 版を表示する', subs: {
    info: { sum: '機器の情報を表示する', args: '機器:path*', opts: '* -q --query =種類{name:名前;symlink:別の名前;path:場所;property:項目;all:すべて} | {v}を調べる\n* -n --name =機器:path | 機器 {v} を調べる\n* -p --path =場所:path | /sys の中の場所 {v} を調べる\n* -a --attribute-walk | 規則を書くのに使える項目を、親の機器までたどって表示する\n-r --root | 名前を / からの場所で表示する\n-x --export | 変数の形式で表示する\n-e --export-db | 記録をすべて表示する' },
    monitor: { sum: '機器がつながったり外れたりする様子を表示し続ける', args: '', opts: '* -k --kernel | カーネルからの知らせを表示する\n* -u --udev | udev の知らせを表示する\n* -p --property | 項目もすべて表示する\n-s --subsystem-match =種類 | 種類が {v} の機器だけを表示する' },
    control: { sum: 'udev のサービスに命令する', args: '', opts: '* -R --reload | 規則のファイルを読み直させる\n-l --log-level =段階 | ログの詳しさを {v} にする\n-s --stop-exec-queue | 新しい知らせの処理を止める\n-S --start-exec-queue | 処理を再開する\n-e --exit | サービスを終わらせる' },
    trigger: { sum: 'つながっている機器について、もう一度知らせを出して、規則を当て直す', given: ['{*} について、もう一度知らせを出して、規則を当て直す'], args: '機器:path*', opts: '* -s --subsystem-match =種類 | 種類が {v} の機器だけに絞る\n* -c --action =出来事 | 知らせの種類を {v} にする\n-n --dry-run | 実際には出さない\n-v --verbose | 対象の機器を表示する' },
    settle: { sum: '出ている知らせの処理が、すべて終わるまで待つ', args: '', opts: '* -t --timeout =秒数:num | {v} 秒まで待つ\n-E --exit-if-exists =ファイル:path | {v} ができたら終わる' },
    test: { sum: '実際にはせずに、機器にどの規則が当たるかを試す', given: ['実際にはせずに、{1} にどの規則が当たるかを試す'], args: '場所:path', opts: '-a --action =出来事 | 知らせの種類を {v} とする' },
  } });
  add('lshw', { cat: 'process', sum: 'マシンの部品（CPU、メモリ、ディスク、ネットワークなど）を詳しく一覧で表示する', args: '', style: 'long', opts: '* -short | 短い一覧で表示する\n* -class -C =種類 | 種類が {v} の部品だけを表示する\n* -businfo | どこにつながっているかを表示する\n-html | HTML で表示する\n-xml | XML で表示する\n-json | JSON で表示する\n-sanitize | 番号など、人に見せたくない情報を隠す\n-numeric | 番号も表示する\n-quiet | 進み具合を表示しない' });
  add('lsscsi', { cat: 'disk', noman: true, sum: 'つながっているディスクなど（SCSI の機器）の一覧を表示する', args: '', opts: '* -s --size | 大きさも表示する\n* -g --generic | 別の名前（/dev/sg で始まるもの）も表示する\n-t --transport | つながり方を表示する\n-l --long | 状態や待ち時間の上限など、機器ごとの設定も表示する\n-H --hosts | つないでいる側の部品を表示する\n-v --verbose | 場所も表示する' });

  // ---------- 起動とサービス ----------

  const LEVEL = { 0: 'マシンを止める', 1: '管理者だけの状態にする', s: '管理者だけの状態にする', S: '管理者だけの状態にする', 2: '状態 2 に切り替える', 3: '画面のない、普通の状態に切り替える', 4: '状態 4 に切り替える', 5: '画面のある状態に切り替える', 6: 'マシンを起動し直す', q: '設定を読み直させる', Q: '設定を読み直させる', u: 'init を動かし直す', U: 'init を動かし直す' };
  add('init telinit', { cat: 'service', noman: true, sum: 'マシンのランレベル（通常の起動、保守用の起動、停止などの状態）を切り替える', args: 'ランレベル', opts: '', say: some((x) => (LEVEL[x.rawArg(0)] ? `${LEVEL[x.rawArg(0)]}（ランレベル ${x.arg(0)}）` : null)) });
  add('update-rc.d', { cat: 'service', noman: true, sum: 'サービスを、起動したときに自動で動かすかを決める（Debian 系の古い仕組み）', args: 'サービス 操作 値*', opts: '-f | 起動スクリプトが残っていても、設定を消す', say: (x) => ({ defaults: `サービス ${x.arg(0)} を、自動で起動するようにする`, 'defaults-disabled': `サービス ${x.arg(0)} の起動スクリプトを登録するが、自動では起動しないようにする`, enable: `サービス ${x.arg(0)} を、自動で起動するようにする`, disable: `サービス ${x.arg(0)} を、自動で起動しないようにする`, remove: `サービス ${x.arg(0)} の、自動で起動する設定を消す` }[x.rawArg(1)] || null) });
  add('systemd-cat', { cat: 'service', style: 'posix', nest: 0, sum: 'コマンドの出力を、systemd のログ（journalctl で見るもの）に記録する', args: '実行するコマンド:cmd', opts: '* -t --identifier =名前 | ログの名前を {v} にする\n* -p --priority =重さ | 重さを {v}（info、err など）にする\n--stderr-priority =重さ | エラーの出力の重さを {v} にする\n--level-prefix =値 | 行の先頭の重要度の印を読むかを {v} にする' });
  add('systemd-cgls', { cat: 'service', sum: 'サービスごとに動いているプロセスを、木の形で表示する', args: (x) => (x.has('-u', '--user-unit') ? 'サービス*' : 'cgroup*'), say: (x) => { const list = x.has('-u', '--user-unit') ? [...x.vals('-u'), ...x.vals('--user-unit'), ...x.args] : []; return list.length ? `サービス ${x.join(list)} で動いているプロセスを、木の形で表示する` : x.args.length ? `cgroup（プロセスをまとめる単位） ${x.join(x.args)} で動いているプロセスを、木の形で表示する` : null; }, opts: '* -u --unit =サービス | サービス {v} だけを表示する\n--user-unit =サービス | 自分のユーザーのサービス {v} だけを表示する\n-l --full | 長い行を切らない\n--all | 空の cgroup も表示する\n-k | カーネルのスレッドも表示する\n--no-pager | 1 画面ずつではなく、すべてを一度に表示する' });
  add('systemd-tmpfiles', { cat: 'service', sum: '設定に合わせて、一時ファイルを作ったり、古いものを消したりする', args: '設定:path*', opts: '* --create | 設定に書いたファイルやディレクトリを作る\n* --clean | 期限の過ぎたものを消す\n* --remove | 消すと書いてあるものを消す\n--boot | 起動したときだけの設定も使う\n--user | 自分のユーザーの設定を使う\n--prefix =場所:path | {v} で始まるものだけに絞る\n--cat-config | 設定の中身を表示する', say: (x) => (x.has('--cat-config') ? '一時ファイルの設定の中身を表示する' : null) });
  add('systemd-detect-virt', { cat: 'process', sum: '仮想マシンやコンテナの中で動いているかを調べる', args: '', opts: '* -c --container | コンテナかどうかだけを調べる\n* -v --vm | 仮想マシンかどうかだけを調べる\n* -q --quiet | 何も表示せず、結果だけを返す\n--list | 見分けられる種類の一覧を表示する' });
  add('systemd-escape', { cat: 'service', sum: '文字を、systemd のサービスの名前に使える形に変える', args: '文字+', say: some((x) => (x.has('-u') ? `systemd のサービスの名前に使う形にした ${x.join(x.args)} を、元の文字に戻す` : null)), given: ['{*} を、systemd のサービスの名前に使える形に変える'], opts: '* -p --path | 場所の名前として変える\n* -u --unescape | 元の文字に戻す\n--suffix =種類 | 後ろに種類 {v} を付ける\n--template =名前 | ひな型 {v} に当てはめる\n-m --mangle | 変えていない部分だけを変える' });
  add('systemd-inhibit', { cat: 'service', style: 'posix', nest: 0, sum: 'コマンドを動かしている間、マシンが止まったり眠ったりしないようにする', args: '実行するコマンド:cmd', say: (x) => (x.has('--list') ? 'マシンが止まったり眠ったりするのを、今止めているプログラムの一覧を表示する' : null), opts: '* --what =操作 | 止めておく操作を {v} にする（shutdown、sleep など）\n* --who =名前 | 頼んだ人の名前を {v} にする\n* --why =理由 | 理由を {v} にする\n--mode =強さ{block:止める;delay:遅らせる} | 強さを「{v}」にする\n* --list | 今止めているものの一覧を表示する' });
  add('networkctl', { cat: 'net', sum: 'systemd が受け持つネットワークの状態を表示する。または、つないだり切ったりする', args: '', opts: '* -a --all | すべてのインターフェースを表示する\n--no-pager | 1 画面ずつではなく、すべてを一度に表示する\n-s --stats | 送り受けの量も表示する', subs: { list: { sum: 'ネットワークインターフェースの一覧を表示する', given: ['{*} のネットワークインターフェースを一覧で表示する'], args: 'インターフェース*' }, status: { sum: 'ネットワークの状態を詳しく表示する', given: ['{*} のネットワークの状態を詳しく表示する'], args: 'インターフェース*' }, up: { sum: 'ネットワークインターフェースを使えるようにする', given: ['{*} を使えるようにする'], args: 'インターフェース+' }, down: { sum: 'ネットワークインターフェースを止める', given: ['{*} を止める'], args: 'インターフェース+' }, renew: { sum: 'IP アドレスの割り当てを取り直す', given: ['{*} の IP アドレスの割り当てを取り直す'], args: 'インターフェース+' }, reload: '設定のファイルを読み直す', reconfigure: { sum: '設定を当て直す', given: ['{*} の設定を当て直す'], args: 'インターフェース+' }, delete: { sum: '仮のインターフェースを消す', given: ['仮のインターフェース {*} を消す'], args: 'インターフェース+' }, lldp: { sum: '隣の機器の一覧を表示する', given: ['{*} の隣の機器の一覧を表示する'], args: 'インターフェース*' } }, say: (x) => (x.sub ? null : 'ネットワークインターフェースの一覧を表示する') });

  const GRUBI = { cat: 'disk', sum: 'ディスクに、OS を起動するためのプログラム（GRUB）を入れる', args: 'デバイス:path?', given: ['{1} に、OS を起動するためのプログラム（GRUB）を入れる'], opts: '* --target =種類 | マシンの種類を {v} にする（x86_64-efi、i386-pc など）\n* --efi-directory =場所:path | EFI の領域を {v} とする\n* --bootloader-id =名前 | 起動の一覧に出す名前を {v} にする\n* --boot-directory =場所:path | GRUB のファイルを {v} に置く\n--recheck | ディスクの一覧を調べ直す\n--removable | 取り外せるディスク向けに入れる\n--no-nvram | マシンの起動の設定は変えない\n--force | 問題があっても入れる\n-v --verbose | 途中でしていることも表示する' };
  add('grub-install grub2-install', { ...GRUBI, man: 'grub-install' });
  add('grub-mkconfig grub2-mkconfig', { cat: 'disk', man: 'grub-mkconfig', sum: '起動の画面（GRUB）の設定を、/etc/default/grub などから作る', args: '', opts: '* -o --output =ファイル:path | 結果を {v} に書き込む（指定しないと画面に出す）', say: (x) => (x.has('-o') ? `起動の画面（GRUB）の設定を作って、${x.val('-o')} に書き込む` : null) });
  add('update-grub', { cat: 'disk', noman: true, sum: '起動の画面（GRUB）の設定を作り直す（Debian 系）', args: '', opts: '' });
  add('update-initramfs', { say: (x) => (x.has('-u', '-c', '-d') ? `initramfs（起動のはじめに使う、小さなファイルシステム）を${x.has('-k') ? (x.raw('-k') === 'all' ? 'すべてのカーネルの分、' : `カーネル ${x.val('-k')} の分だけ`) : ''}${x.has('-u') ? '作り直す' : x.has('-c') ? '新しく作る' : '消す'}` : null), cat: 'disk', sum: 'initramfs（起動のはじめに使う、小さなファイルシステム）を作り直す（Debian 系）', args: '', opts: '* -u | 今あるものを作り直す\n* -c | 新しく作る\n-d | 消す\n* -k =版 | カーネル {v} の分に対して行う（all ですべて）\n-v | 入れるファイルなど、途中でしていることも表示する\n-b =場所:path | {v} に置く' });
  add('mkinitramfs', { cat: 'disk', sum: 'initramfs（起動のはじめに使う、小さなファイルシステム）を作る', given: ['カーネルの版 {1} の、起動のときに使う小さなシステム（initramfs）を作る'], args: '版?', opts: '* -o =ファイル:path | {v} に書き込む\n-c =方式 | 圧縮の方式を {v} にする\n-d =場所:path | 設定の場所を {v} にする\n-k | 作る途中のディレクトリを残す\n-v | 入れるファイルなど、途中でしていることも表示する' });
  add('dracut', { cat: 'disk', sum: 'initramfs（起動のはじめに使う、小さなファイルシステム）を作る（Red Hat 系）', given: ['起動のときに使う小さなシステム（initramfs）を {1} に作る', 'カーネルの版 {2} の、起動のときに使う小さなシステム（initramfs）を {1} に作る'], args: 'ファイル:path? 版?', opts: '* -f --force | 今あるものを置き換える\n* --kver =版 | カーネル {v} の分を作る\n* --regenerate-all | すべてのカーネルの分を作り直す\n-H --hostonly | このマシンに必要なものだけを入れる\n-N --no-hostonly | どのマシンでも使えるものにする\n-a --add =部品 | 部品 {v} も入れる\n--add-drivers =部品 | カーネルモジュール {v} も入れる\n-v --verbose | 入れるファイルなど、途中でしていることも表示する\n-q --quiet | 途中の知らせを表示しない' });
  add('ldconfig', { cat: 'package', sum: '共有ライブラリの一覧（どのファイルを使うかの記録）を作り直す', args: '場所:path*', opts: '* -p --print-cache | 作り直さずに、今の一覧を表示する\n* -v --verbose | 見つけたものを表示しながら進める\n* -n | 引数の場所だけを調べて、一覧は作らない\n-f =ファイル:path | 設定のファイル {v} を使う\n-C =ファイル:path | 一覧のファイルを {v} にする\n-N | 一覧を作り直さない\n-X | リンクを変えない\n-r =場所:path | {v} を / とみなす', say: (x) => (x.has('-p') ? '共有ライブラリの一覧を表示する' : null) });
  add('localedef', { modes: '--list-archive --delete-from-archive', cat: 'service', noman: true, sum: '言語と地域の設定（ロケール）を作る', args: '名前', given: ['ロケール {1} を作る'], opts: '* -i --inputfile =名前 | ルールを書いたファイル {v} を使う\n* -f --charmap =文字コード | 文字コードを {v} にする\n-c --force | 注意が出ても作る\n* --list-archive | 作ってあるロケールの一覧を表示する\n--delete-from-archive | ロケールを消す\n--no-archive | まとめたファイルに入れない\n--quiet | 注意を表示しない' });

  // ---------- シェルの組み込みコマンド ----------

  const BUILTIN = { cat: 'shell', builtin: true };
  add('help', { ...BUILTIN, sum: 'bash に組み込まれているコマンドの使い方を表示する', args: 'コマンド*', given: ['組み込みコマンド {*} の使い方を表示する'], opts: '* -d | 短い説明だけを表示する\n* -m | マニュアルの形式で表示する\n-s | 書き方だけを表示する' });
  add('enable', { ...BUILTIN, sum: 'bash の組み込みコマンドを使えるようにする。または、使えないようにする', args: 'コマンド*', given: ['組み込みコマンド {*} を使えるようにする'], opts: '* -n | 使えないようにする（同じ名前の普通のコマンドが動くようになる）\n* -a | 使えないものも含めて、一覧を表示する\n-p | 一覧を、読み込める形で表示する\n-s | POSIX の特別なコマンドだけに絞る\n-f =ファイル:path | ファイル {v} から新しいコマンドを読み込む\n-d | 読み込んだコマンドを外す', say: (x) => (x.has('-n') && x.args.length ? `組み込みコマンド ${x.join(x.args)} を使えないようにする` : x.has('-f') ? `ファイル ${x.val('-f')} から、新しいコマンド ${x.join(x.args) || ''} を読み込む` : x.has('-d') ? `読み込んだコマンド ${x.join(x.args) || ''} を外す` : x.args.length ? null : '組み込みコマンドの一覧を表示する') });
  add('fc', { ...BUILTIN, sum: '前に実行したコマンドを、エディターで直してから実行し直す', given: ['前に実行したコマンド {1} を、エディターで直してから実行し直す', '前に実行したコマンド {1} から {2} までを、エディターで直してから実行し直す'], args: '始まり? 終わり?', opts: '* -l | 実行せずに、一覧を表示する\n* -s | エディターを開かずに、すぐに実行し直す\n* -e =エディター | エディターに {v} を使う（- で開かない）\n-n | 一覧に番号を付けない\n-r | 新しい順に並べる', num: '{v} 個前のコマンドに対して行う', say: (x) => (x.has('-l') ? '前に実行したコマンドの一覧を表示する' : x.has('-s') ? '前に実行したコマンドを、すぐに実行し直す' : null) });
  add('caller', { ...BUILTIN, sum: '今の関数を呼んだ場所（行番号とファイル）を表示する（スクリプトの不具合を調べるときに使う）', args: 'いくつ前の呼び出しか:num?', opts: '' });
  add('times', { ...BUILTIN, sum: 'シェルと、そこから動かしたコマンドが使った CPU の時間を表示する', args: '', opts: '' });
  add('suspend', { ...BUILTIN, sum: '今のシェルを一時的に止める（止めた側から fg で戻る）', args: '', opts: '-f | ログインしたシェルでも止める' });
  // "\C-l": clear-screen の形の、キーと動き
  const keyName = (/** @type {string} */ k) => {
    const arrow = /^\\e(?:\[|O)([ABCDHF])$/.exec(k);
    const NAMES = { '\\t': 'Tab', '\\r': 'Enter', '\\n': 'Ctrl+J', '\\d': 'Backspace', '\\e[Z': 'Shift+Tab', '\\e[1~': 'Home キー', '\\e[2~': 'Insert キー', '\\e[3~': 'Delete キー', '\\e[4~': 'End キー', '\\e[5~': 'Page Up キー', '\\e[6~': 'Page Down キー' };
    if (NAMES[k]) return NAMES[k];
    const both = /^\\e\[1;([2356])([ABCDHF])$/.exec(k);
    if (both) return `${{ 2: 'Shift', 3: 'Alt', 5: 'Ctrl', 6: 'Ctrl+Shift' }[both[1]]}+${keyName(`\\e[${both[2]}`)}`;
    if (arrow) return { A: '上の矢印キー', B: '下の矢印キー', C: '右の矢印キー', D: '左の矢印キー', H: 'Home キー', F: 'End キー' }[arrow[1]];
    let m;
    if ((m = /^\\C-(\S)$/.exec(k))) return `Ctrl+${m[1].toUpperCase()}`;
    if ((m = /^\\(?:M-|e)([^\[\\O])$/.exec(k))) return `Alt+${m[1].toUpperCase()}`;
    return '';
  };
  // readline の動きの名前
  const MOVES = {
    'clear-screen': '画面を消す', 'beginning-of-line': '行の始めに移る', 'end-of-line': '行の終わりに移る', 'forward-char': '1 文字先に進む', 'backward-char': '1 文字戻る', 'forward-word': '1 語先に進む', 'backward-word': '1 語戻る',
    'previous-history': '1 つ前の履歴を出す', 'next-history': '1 つあとの履歴を出す', 'history-search-backward': '打った文字で始まるものを、履歴をさかのぼって探す', 'history-search-forward': '打った文字で始まるものを、履歴の新しいほうへ探す', 'history-substring-search-backward': '打った文字を含むものを、履歴をさかのぼって探す', 'reverse-search-history': '打つたびに、履歴をさかのぼって探す', 'forward-search-history': '打つたびに、履歴の新しいほうへ探す',
    'kill-line': 'カーソルから行の終わりまでを消す', 'unix-line-discard': 'カーソルより前をすべて消す', 'kill-whole-line': '行をすべて消す', 'kill-word': 'カーソルのあとの 1 語を消す', 'backward-kill-word': 'カーソルの前の 1 語を消す', 'unix-word-rubout': 'カーソルの前の、空白までを消す', 'delete-char': 'カーソルの所の 1 文字を消す', 'backward-delete-char': 'カーソルの前の 1 文字を消す', yank: '最後に消したものを貼り付ける', undo: '最後の変更を取り消す',
    complete: '名前を補う', 'menu-complete': '補える名前を、押すたびに 1 つずつ順に入れる', 'menu-complete-backward': '補える名前を、押すたびに 1 つずつ逆の順に入れる', 'possible-completions': '補える名前の一覧を出す', 'accept-line': '打った行を実行する', abort: '今している操作をやめる', 'self-insert': 'そのキーの文字を入れる', 'edit-and-execute-command': '打っている行をエディターで開いて、閉じたら実行する', 're-read-init-file': '設定のファイル（~/.inputrc）を読み直す', 'yank-last-arg': '前のコマンドの、最後の引数を入れる',
  };
  // "\C-x\C-r" のように続けて打つものを、「Ctrl+X、続けて Ctrl+R」にする
  /** @param {any} x @param {string} seq */
  const keyText = (x, seq) => {
    const each = seq.match(/\\(?:M-|C-)\S|\\e\[\d+(?:;\d)?[A-Z~]|\\e(?:\[|O)[A-Z]|\\[trnd]|\\e.|[^\\]/g) || [];
    const names = each.map((k) => keyName(k) || (/^[A-Za-z0-9]$/.test(k) ? k : ''));
    return each.join('') === seq && names.every(Boolean) ? names.join('、続けて ') : `${x.code(seq)} のキー`;
  };
  // bind -x '"\C-t": ls' と、bind -r "\C-t"
  /** @param {any} x */
  const bindMore = (x) => {
    const m = /^\s*"((?:\\.|[^"\\])+)"\s*:\s*(\S.*?)\s*$/.exec(x.raw('-x') || '');
    if (m) return `${keyText(x, m[1])}を押すと、コマンド ${x.code(m[2].replace(/^"(.*)"$/, '$1'))} を実行するようにする`;
    return x.has('-x') ? `${x.val('-x')} のとおりに、キーを押したらコマンドを実行するようにする` : x.raw('-r') ? `${keyText(x, x.raw('-r'))}を押したときの動きを、なくす` : null;
  };
  /** @param {any} x @param {string} rule */
  const bindText = (x, rule) => {
    const set = /^\s*set\s+(\S+)\s+(\S+)\s*$/.exec(rule);
    if (set) return `文字を打つときの設定 ${x.code(set[1])} を ${x.code(set[2])} にする`;
    const m = /^\s*"((?:\\.|[^"\\])+)"\s*:\s*(\S.*?)\s*$/.exec(rule);
    // TAB: complete や Control-l: clear-screen のように、キーの名前で書いたもの
    const named = !m && /^\s*((?:(?:control|c|meta|m)-)*)(\w+|\S)\s*:\s*(\S.*?)\s*$/i.exec(rule);
    const KEY = { tab: 'Tab', ret: 'Enter', return: 'Enter', newline: 'Enter', lfd: 'Enter', esc: 'Esc', escape: 'Esc', del: 'Backspace', rubout: 'Backspace', space: 'スペースキー', spc: 'スペースキー' };
    const key = named && (KEY[named[2].toLowerCase()] || (named[2].length === 1 ? named[2].toUpperCase() : ''));
    if (!m && !key) return null;
    const keys = m ? keyText(x, m[1]) : `${(named[1].match(/[a-z]+/gi) || []).map((/** @type {string} */ t) => (/^c/i.test(t) ? 'Ctrl+' : 'Alt+')).join('')}${key}`;
    const act = m ? m[2] : named[3];
    const typed = /^"(.*)"$/.exec(act);
    return typed ? `${keys}を押すと、${x.code(typed[1])} と打ったことになるようにする` : MOVES[act] ? `${keys}を押すと、${MOVES[act]}（${x.code(act)}）ようにする` : `${keys}を押すと、動き ${x.code(act)} をするようにする`;
  };
  add('bind', { ...BUILTIN, sum: 'キーを押したときの動きを決める。または、一覧を表示する', args: 'ルール*', say: (x) => (x.has('-x', '-r') ? bindMore(x) : x.args.length === 1 && !x.has('-u', '-q', '-f') ? bindText(x, x.rawArg(0) || '') : null), given: ['キーの動き {*} を決める'], modes: '-p -P -l -v -V -s -S -f -q -u', also: '', opts: '* -p | キーと動きの一覧を、読み込める形で表示する\n* -P | キーと動きの一覧を表示する\n-l | 使える動きの名前の一覧を表示する\n-v | 設定の一覧を、読み込める形で表示する\n-V | 設定の一覧を表示する\n-s | 決めた文字を打つキーの一覧を、読み込める形で表示する\n-S | 決めた文字を打つキーの一覧を表示する\n* -x =ルール | {v} のとおりに、キーを押したらコマンドを実行するようにする\n* -f =ファイル:path | ルールを {v} から読む\n-q =動き | 動き {v} をどのキーで使うかを表示する\n-u =動き | 動き {v} をどのキーからも外す\n-r =キー | キー {v} のルールを消す\n-m =種類 | 種類が {v} のルールに対して行う' });
  add('compopt', { ...BUILTIN, sum: 'Tab キーでの補い方の設定を変える', args: 'コマンド*', opts: '* -o =設定 | 設定 {v} を入れる\n* +o =設定 | 設定 {v} を切る\n-D | ルールのないコマンドの補い方に対して行う\n-E | 何も打っていないときの補い方に対して行う\n-I | はじめの語の補い方に対して行う' });
  add('runcon', { cat: 'user', style: 'posix', noman: true, sum: 'SELinux ラベル（アクセスの制限に使う情報）を変えて、コマンドを実行する', nest: (x) => (x.has('-t', '-u', '-r', '-l', '-c') ? 0 : 1), args: (x) => (x.has('-t', '-u', '-r', '-l', '-c') ? '実行するコマンド:cmd' : 'ラベル 実行するコマンド:cmd'), opts: '* -t --type =種類 | 種類を {v} にする\n-u --user =ユーザー | ユーザーを {v} にする\n-r --role =役割 | 役割を {v} にする\n-l --range =範囲 | 範囲を {v} にする\n-c --compute | ルールに合わせて、種類を自動で決める' });
  add('hostid', { cat: 'process', sum: 'このマシンに付いた番号を 16 進数で表示する', args: '', opts: '' });
})(typeof window !== 'undefined' ? window : globalThis);
