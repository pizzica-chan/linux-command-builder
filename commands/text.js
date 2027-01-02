/* 中身を見る、文字を加工するコマンド。書き方は base.js を参照 */
(function (root) {
  'use strict';
  const { add, oneOutput } = root.CommandDict;

  add('cat', {
    cat: 'view',
    sum: 'ファイルの中身をそのまま表示する。いくつか指定すると、つなげて表示する',
    args: 'ファイル:path*',
    opts: `
      * -n --number | すべての行に行番号を付ける
      * -b --number-nonblank | 空でない行に行番号を付ける
      * -A --show-all | タブや行末など、目に見えない文字も分かるように表示する（-vET と同じ）
      -s --squeeze-blank | 続いた空の行を 1 行にまとめる
      -E --show-ends | 行の終わりに $ を表示する
      -T --show-tabs | タブを ^I と表示する
      -v --show-nonprinting | 目に見えない文字を ^ や M- を使って表示する
      -e | -vE と同じ
      -t | -vT と同じ
    -u | 何もしない（古いスクリプトのために残してある）
    `,
    say: (x) => (x.args.length ? `${x.join(x.args)} の中身を${x.args.length > 1 ? 'つなげて' : ''}${x.has('-n', '-b') ? '、行番号を付けて' : ''}出力する` : x.doc ? `下に書いた文を、${x.docTabs ? '行の先頭のタブを除いて' : ''}${x.docVars ? `${x.docTabs ? '、' : ''}中の変数などを値に置き換えて` : x.docTabs ? '' : 'そのまま'}出力する`.replace('文を、そのまま', '文をそのまま') : `${x.input}受け取ったものを、そのまま出力する`),
  });
  add('tac', { cat: 'view', sum: 'ファイルの中身を最後の行から逆の順に表示する', args: 'ファイル:path*', opts: '-s --separator =区切り | 改行の代わりに {v} で区切る' });
  add('nl', {
    say: (x) => `${x.args.length ? x.join(x.args) : `${x.input}受け取ったもの`} に行番号を付けて表示する`,
    cat: 'view',
    sum: '行番号を付けて表示する',
    args: 'ファイル:path*',
    opts: `
      * -b --body-numbering =付け方{a:すべての行;t:空でない行;n:付けない} | 行番号を付ける行を {v} にする
      -w --number-width =桁数:num | 行番号の幅を {v} 桁にする
      -s --number-separator =文字 | 行番号と中身の間に {v} を入れる
      -v --starting-line-number =番号:num | 最初の番号を {v} にする
    `,
  });
  add('less', {
    cat: 'view',
    sum: 'ファイルの中身を、1 画面ずつ見る（q で終わる。/ で検索する）',
    args: 'ファイル:path*',
    // less +F や less +G のように、最初に動かす操作を + で書ける
    plus: '開いたときに、`{v}` を less の中で打ったのと同じことをする（`+F` は増えた分を表示し続け、`+G` は最後へ移る）',
    opts: `
      * -N --LINE-NUMBERS | 行番号を付ける
      * -S --chop-long-lines | 長い行を折り返さない（横にスクロールして見る）
      * -R --RAW-CONTROL-CHARS | 色を付ける制御文字を色として表示する
      * -i --ignore-case | 検索で大文字と小文字を区別しない（大文字を入れて検索したときは区別する）
      * -F --quit-if-one-screen | 1 画面に収まるときは、表示してすぐに終わる
      * -X --no-init | 終わったときに画面を消さない
      -I --IGNORE-CASE | 検索で、いつも大文字と小文字を区別しない
      -n --line-numbers | 行番号を数えない（とても大きいファイルで速くなる）
      -p --pattern =パターン:pattern | {v} が最初に出てくる所から表示する
      -s --squeeze-blank-lines | 続いた空の行を 1 行にまとめる
      -g --hilite-search | 検索で見つけた所のうち、最後に見つけた所だけに色を付ける
      -M --LONG-PROMPT | 下の案内を詳しくする
      -V --version | less の版を表示する
      -m --long-prompt | 下の案内に、今見ている割合も出す
      -r --raw-control-chars | 制御文字をすべてそのまま送る（表示が崩れることがある）
      -E --QUIT-AT-EOF | 最後まで進んだら終わる
      -x --tabs =幅 | タブの幅を {v} 文字にする
    -G --HILITE-SEARCH | 検索で見つかった所に色を付けない
    -e --quit-at-eof | 終わりまで読んで、もう一度進もうとしたときに終わる
    -K --quit-on-intr | Ctrl+C を押したら終わる
    -J --status-column | 左の端に、見つかった所の印を付ける
    -W --HILITE-UNREAD | 進んだとき、新しく出た最初の行に色を付ける
    -w --hilite-unread | 1 画面進んだとき、新しく出た最初の行に色を付ける
    -a --search-skip-screen | 検索を、今の画面の次から始める
    -c --clear-screen | 画面を、上から描き直して表示する
    -f --force | 普通のファイルでないものも、無理に開く
    -j --jump-target =行 | 検索で見つかった行を、画面の {v} 行目に出す
    -P --prompt =形式 | いちばん下の表示を {v} にする
    -q --quiet --silent | 端まで来ても、音を鳴らさない
    -Q --QUIET --SILENT | どんなときも、音を鳴らさない
    -t --tag =名前 | 名前 {v} の関数などが書いてある場所を開く
    -T --tag-file =ファイル:path | -t で使う一覧のファイルを {v} にする
    -u --underline-special | バックスペースの文字を、下線などに変えずにそのまま扱う
    -U --UNDERLINE-SPECIAL | バックスペース、タブ、CR の文字を、記号で表示する
    -y --max-forw-scroll =行数:num | 進むとき、{v} 行を超えたら描き直す
    -h --max-back-scroll =行数:num | 戻るとき、{v} 行を超えたら描き直す
    -z --window =行数:num | 1 画面で {v} 行動かす
    -b --buffers =大きさ:num | 覚えておく量を {v} KB にする
    -B --auto-buffers | パイプで受け取ったとき、覚えておく量を増やさない
    -A --SEARCH-SKIP-SCREEN | 検索を、今の画面の先頭から始める
    -L --no-lessopen | ファイルを開く前の変換（LESSOPEN）を使わない
    -o --log-file =ファイル:path | パイプで受け取ったものを {v} にも書き込む
    -O --LOG-FILE =ファイル:path | パイプで受け取ったものを {v} にも書き込む（同じ名前があっても、聞かずに置き換える）
    -~ --tilde | ファイルの終わりのあとに ~ を出さない
    -# --shift =文字数 | 横に動かすとき、{v} 文字ずつ動かす
    --mouse | マウスのホイールで動かせるようにする
    --wheel-lines =行数:num | ホイールで {v} 行ずつ動かす
    --follow-name | F で見張るとき、同じ名前の新しいファイルに切り替わったら開き直す
    --incsearch | 検索の文字を打つたびに、見つかった所へ動く
    --use-color | 部分ごとに色を付ける
    --save-marks | 付けた印を、次に開いたときも使えるように残す
    --file-size | 開いたときに、大きさを調べる
    --header =行 | 先頭の {v} 行を、いつも上に出しておく
    --line-num-width =文字数:num | 行番号の幅を {v} 文字にする
    --no-keypad | 端末のキーの設定を変えない
    --no-histdups | 同じ検索を、履歴に重ねて残さない
    --lesskey-file =ファイル:path | キーの割り当てを {v} から読む
    --lesskey-src =ファイル:path | キーの割り当てを、文字で書いた {v} から読む
    --rscroll =文字 | 右に続きがある印を {v} にする
    --intr =文字 | 読み込みを止めるキーを {v} にする
    `,
    say: (x) => x.has('-V') ? 'less の版を表示する' : `${x.args.length ? `${x.join(x.args)} の中身` : `${x.input}受け取ったもの`}を、1 画面ずつ見る${x.plusF ? '。書き足された分も表示し続ける（Ctrl+C で止めて、' : '（'}q で終わる）`,
  });
  add('more', { cat: 'view', sum: 'ファイルの中身を、1 画面ずつ表示する', args: 'ファイル:path*', opts: '-d --silent | 案内を表示する\n-s --squeeze | 続いた空の行を 1 行にまとめる\n-f --logical | 折り返した行ではなく、元の行で数える\n-l --no-pause | 改ページの文字があっても止まらない\n-c --print-over | 画面を、上から描き直して表示する\n-p --clean-print | 画面を消してから表示する\n-e --exit-on-eof | 終わりまで読んだら終わる\n-u --plain | 下線を付けない\n-n --lines =行数:num | 1 画面を {v} 行にする' });

  const COUNT = (first) => ({
    numUnit: true,
    num: `${first} {v} 行を表示する（古い書き方。-n {v} と同じ）`,
  });
  add('head', {
    cat: 'view',
    sum: 'ファイルの最初の部分を表示する（指定しないと 10 行）',
    args: 'ファイル:path*',
    ...COUNT('最初の'),
    opts: `
      * -n --lines =行数:headnum | {v}表示する
      * -c --bytes =量:headnum | {v}表示する
      -q --quiet --silent | ファイルがいくつあっても、名前の見出しを付けない
      -v --verbose | いつも、名前の見出しを付ける
      -z --zero-terminated | 改行の代わりに、ヌル文字を行の区切りとする
    `,
    say: (x) => {
      const n = x.raw('-n') || (x.num ? x.num : x.val('-n') || '10');
      const from = x.args.length ? `${x.join(x.args)} の` : `${x.input}受け取ったものの`;
      if (x.has('-c')) { const c = x.raw('-c') || ''; const unit = (v) => (/^\d+$/.test(v) ? `${v} バイト` : /^\d+[KMG]$/.test(v) ? `${v.slice(0, -1)} ${v.slice(-1)}iB` : x.val('-c')); return /^-/.test(c) ? `${from}最後の ${unit(c.slice(1))} を除いて、残りを表示する` : `${from}最初の ${unit(c)} を表示する`; }
      return /^-/.test(n) ? `${from}最後の ${n.slice(1)} 行を除いて、残りを表示する` : `${from}最初の ${n} ${x.numUnit}を表示する`;
    },
  });
  add('tail', {
    cat: 'view',
    sum: 'ファイルの最後の部分を表示する（指定しないと 10 行）',
    args: 'ファイル:path*',
    ...COUNT('最後の'),
    // tail +5 のように、何行目からかを書く、古い書き方
    plus: '{v} 行目から最後までを表示する（古い書き方。-n +{v} と同じ）',
    plusFirst: true,
    opts: `
      * -f --follow [=方式]{name:名前で追いかける;descriptor:開いたファイルを追いかける} | ファイルに書き足された分をそのまま表示し続ける（Ctrl+C で終わる）
      * -n --lines =行数:tailnum | {v}表示する
      * -F | -f と同じで、ファイルが作り直されたり名前が変わったりしても、同じ名前のファイルを開き直して追いかける（--follow=name --retry と同じ）
      * -c --bytes =量:tailnum | {v}表示する
      -q --quiet --silent | ファイルがいくつあっても、名前の見出しを付けない
      -v --verbose | いつも、名前の見出しを付ける
      -s --sleep-interval =秒数:num | -f のとき、およそ {v} 秒ごとに調べる
      --pid =番号:num | -f のとき、プロセス {v} が終わったら終わる
      --retry | ファイルを開けなくても、開けるまで試し続ける
      -z --zero-terminated | 改行の代わりに、ヌル文字を行の区切りとする
    --max-unchanged-stats =回数:num | {v} 回続けて変わらなければ、名前のファイルを開き直す（-F のとき）
    `,
    say: (x) => {
      const n = x.raw('-n') || (x.num ? x.num : x.val('-n') || '10');
      const from = x.args.length ? `${x.join(x.args)} の` : `${x.input}受け取ったものの`;
      const c = x.has('-c') && x.val('-c');
      const what = c ? `${c}` : /^\+/.test(n) ? `${/\$/.test(n) ? `${x.code(n.slice(1))} ` : `${n.slice(1)} `}行目から最後までを` : `最後の ${n.replace(/^-/, '')} ${x.numUnit}を`;
      return `${from}${what}${/[をに]$/.test(what) ? '' : 'の部分を'}表示する${x.has('-f', '-F') ? '。そのあとも、書き足された分を表示し続ける（Ctrl+C で終わる）' : ''}`;
    },
  });
  add('wc', {
    cat: 'text',
    sum: '行、単語、バイトの数を数える',
    args: 'ファイル:path*',
    opts: `
      * -l --lines | 行（改行）の数を表示する
      * -w --words | 単語の数を表示する
      * -c --bytes | バイトの数を表示する
      * -m --chars | 文字の数を表示する
      -L --max-line-length | いちばん長い行の幅を表示する
      --files0-from =一覧:path | {v} から、ヌル文字で区切ったファイル名を読む
    --total =いつ{auto:2 つ以上のとき;always:いつも;only:合計だけ;never:出さない} | 合計の行を「{v}」にする
    `,
    say: (x) => {
      const k = [];
      if (x.has('-l')) k.push('行');
      if (x.has('-w')) k.push('単語');
      if (x.has('-m')) k.push('文字');
      if (x.has('-c')) k.push('バイト');
      return `${x.args.length ? x.join(x.args) : `${x.input}受け取ったもの`} の${k.length ? k.join('、') : x.has('-L') ? 'いちばん長い行の幅' : '行、単語、バイト'}${k.length || !x.has('-L') ? 'の数を数える' : 'を調べる'}`;
    },
  });

  // よく使う形のパターンを言葉にする。ほかの形式は ''
  const grepLines = (/** @type {string} */ v, /** @type {boolean} */ ext, /** @type {(s: string) => string} */ code) => {
    const lit = '[^\\\\^$.*+?()[\\]{}|]+';
    let m;
    if (v === '^$') return '空の行';
    if (/^\^(?:\\s|\[\[:space:\]\]|\[ \\t\])\*\$$/.test(v)) return '空か、空白だけの行';
    if ((m = new RegExp(`^\\^(${lit})\\$$`).exec(v))) return `${code(m[1])} だけの行`;
    if ((m = new RegExp(`^\\^(${lit})$`).exec(v))) return `${code(m[1])} で始まる行`;
    if ((m = new RegExp(`^(${lit})\\$$`).exec(v))) return `${code(m[1])} で終わる行`;
    const list = v.split(ext ? '|' : '\\|');
    if (list.length > 1 && list.every((s) => new RegExp(`^${lit}$`).test(s))) return `${list.map(code).join(' か ')} がある行`;
    // [j]ava のように書いて、grep 自身のプロセスに合わないようにする形
    if ((m = new RegExp(`^\\[([A-Za-z0-9])\\](${lit})$`).exec(v))) return `${code(m[1] + m[2])} に合う行（grep 自身の行には合わない）`;
    return '';
  };
  // いくつも書いたパターン。多いときは、はじめのほうだけを書く
  const anyOf = (/** @type {string[]} */ list) => { const { MANY, SOME } = root.CommandValues; return list.length > MANY ? `${list.slice(0, SOME).join(' か ')} など ${list.length} 個のどれか` : list.join(' か '); };
  const GREP = {
    also: '-w -m',
    onlyOne: [['-E', '-F', '-P', '-G']],
    cat: 'text',
    sum: 'パターンに合う行を探して表示する',
    args: (x) => (x.has('-e', '-f') ? '調べるファイル:path*' : 'パターン:pattern 調べるファイル:path*'),
    num: '合った行の前後 {v} 行も表示する',
    opts: `
      * -i --ignore-case | 大文字と小文字を区別しない
      * -v --invert-match | パターンに合わない行を選ぶ
      * -r --recursive | ディレクトリの中のファイルも、すべてたどって調べる（途中で見つけたシンボリックリンクはたどらない）
      * -n --line-number | 行番号も表示する
      * -E --extended-regexp | パターンを拡張正規表現（+ ? | ( ) をそのまま使える書き方）として扱う
      * -l --files-with-matches | 合った行ではなく、合った行があるファイルの名前だけを表示する
      * -c --count | 合った行の数だけを表示する
      * -o --only-matching | 行全体ではなく、合った部分だけを表示する
      * -w --word-regexp | 単語としてまるごと合うものだけを選ぶ
      * -F --fixed-strings | パターンを正規表現ではなく普通の文字として扱う
      * -A --after-context =行数:num | 合った行のあとの {v} 行も表示する
      * -B --before-context =行数:num | 合った行の前の {v} 行も表示する
      * -C --context =行数:num | 合った行の前後 {v} 行も表示する
      * -q --quiet --silent | 何も表示せず、合う行があったかどうかだけを終了コードで返す
      * --include =パターン:pattern | 名前が {v} に合うファイルだけを調べる
      * --exclude =パターン:pattern | 名前が {v} に合うファイルを調べない
      * --exclude-dir =パターン:pattern | 名前が {v} に合うディレクトリの中を調べない
      -R --dereference-recursive | -r と同じで、シンボリックリンクもすべてたどる
      -e --regexp =パターン:pattern | パターンを {v} にする（いくつも書ける。- で始まるパターンにも使う）
      -f --file =ファイル:path | パターンを {v} から 1 行に 1 つずつ読む
      -P --perl-regexp | パターンを Perl と同じ書き方の正規表現（\\d などを使える）として扱う
      -G --basic-regexp | パターンを基本正規表現として扱う（書かなくても同じ）
      -x --line-regexp | 行全体が合うものだけを選ぶ
      -L --files-without-match | 合う行がなかったファイルの名前だけを表示する
      -m --max-count =行数:num | 合った行が {v} 行になったら、そのファイルを調べるのをやめる
      -h --no-filename | ファイル名を表示しない
      -H --with-filename | いつもファイル名を表示する
      -s --no-messages | ない、読めないというファイルのエラーを表示しない
      -a --text | バイナリのファイルもテキストとして調べる
      -I | バイナリのファイルは合わないものとして扱う
      -b --byte-offset | 行の始まりがファイルの先頭から何バイト目かも表示する
      -z --null-data | 改行の代わりに、ヌル文字を行の区切りとする
      -Z --null | ファイル名のあとに、改行などの代わりにヌル文字を出す（xargs -0 と組み合わせる）
      -y | -i と同じ（古い書き方）
      --color --colour [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 合った部分に色を付ける
      --line-buffered | 1 行ごとに出力する（tail -f などのあとで、すぐに結果を出したいとき）
      --binary-files =種類 | バイナリのファイルを {v} として扱う
    -T --initial-tab | 名前や行番号のあとをタブでそろえる
    -U --binary | 改行などを変えずに読む（Linux では何も変わらない）
    -D --devices =扱い{read:読む;skip:飛ばす} | デバイスなどの特別なファイルを{v}
    -d --directories =扱い{read:ファイルとして読む;skip:飛ばす;recurse:中もすべて探す} | ディレクトリを書いたとき、{v}
    --exclude-from =ファイル:path | 除くファイルのパターンを {v} から読む
    --group-separator =文字 | -A や -B のとき、離れたグループの間に -- の代わりに {v} を出す
    --no-group-separator | -A や -B のとき、離れたグループの間に何も出さない
    --label =名前 | 標準入力から読んだものの名前を {v} として表示する
    --no-ignore-case | 大文字と小文字を区別する（書かなくても同じ。前に書いた -i を取り消す）
    `,
    // packed は、圧縮したファイルを調べるもの（zfgrep など）の、圧縮の種類
    say: (x, packed = '') => {
      const pat = x.has('-e') ? anyOf(x.vals('-e')) : x.has('-f') ? `${x.val('-f')} に書いたパターン` : x.role('パターン')[0] || 'パターン';
      const files = x.role('調べるファイル');
      const but = [...x.vals('--exclude'), ...x.vals('--exclude-dir')];
      const only = `${x.has('--include') ? `、名前が ${x.vals('--include').join(' か ')} に合うファイル` : 'すべてのファイル'}${but.length ? `（${x.join(but)} を除く）` : ''}`;
      // fgrep や zfgrep は、いつも -F で探す
      const fixed = x.has('-F') || /fgrep$/.test(x.name);
      const from = files.length ? `${packed ? `${packed} で圧縮した ` : ''}${x.join(files)}${x.has('-r', '-R') ? ` の中の${only}` : ''} から` : x.has('-r', '-R') ? `今いるディレクトリの中の${only}から` : `${x.input}受け取ったものから`;
      // 記号のない文字だけのパターンは「含む」、正規表現は「合う」と書く
      const plain = fixed || !x.has('-f') && !x.has('-P') && (x.has('-e') ? x.opts('-e').map((/** @type {any} */ o) => o.value) : [x.word('パターン')]).every((/** @type {any} */ v) => v && !v.dynamic && /^[^\\^$.*+?()[\]{}|]+$/.test(v.value));
      const has = plain && !x.has('-x');
      const cond = `${pat} ${x.has('-x') ? (fixed ? 'と同じ' : 'に全体が合う') : has ? 'を含む' : 'に合う'}`;
      const cs = x.has('-i') ? '（大文字と小文字は区別しない）' : '';
      const w = fixed || x.has('-e', '-f', '-P', '-w', '-x') || x.rawArg(0) === undefined || x.texts[0].dynamic ? '' : x.rawArg(0);
      const easy = grepLines(w, x.has('-E') || /egrep$/.test(x.name), x.code);
      // 空のパターンは、どの行にも合う。grep -c '' は、行を数えるときの決まった書き方
      const every = pat === x.code("''") || pat === x.code('""');
      const line = every && !x.has('-v', '-x', '-w', '-f') ? 'すべての行' : easy ? `${easy}${x.has('-v') ? '以外' : ''}${cs}` : `${x.has('-v') ? cond.replace(/を含む$/, 'を含まない').replace(/合う$/, '合わない').replace(/と同じ$/, 'と同じではない') : cond}行${cs}`;
      if (x.has('-q')) return `${from}、${line}があるかだけを調べる（何も表示しない）`;
      if (x.has('-l')) return `${from}、${line}があるファイルを探して、そのファイルの名前を表示する`;
      if (x.has('-L')) return `${from}、${line}がないファイルを探して、そのファイルの名前を表示する`;
      if (x.has('-c')) return `${from}、${line}を数えて表示する`;
      if (x.has('-o')) return `${from}、${pat} ${fixed ? 'と同じ' : 'に合う'}部分${cs}だけを取り出す`;
      const around = x.val('-C') ? `前後 ${x.val('-C')} 行も` : [x.val('-B') && `前の ${x.val('-B')} 行も`, x.val('-A') && `あとの ${x.val('-A')} 行も`].filter(Boolean).join('、');
      return `${from}、${line}を選んで${x.has('-n') ? '、行番号付きで' : ''}表示する${around ? `（${around}）` : ''}`;
    },
  };
  add('grep', GREP);
  // 探し方は 1 つだけ選べる。egrep と fgrep は、もう選んであるので、ほかのものを重ねるとエラーになる（grep 3.11 で確かめた）
  // ほかの所の変数は使わない（brief.js が、関数だけを写して使うため）
  const CLASH = { fail: (/** @type {any} */ info, /** @type {any} */ C) => { const own = /egrep$/.test(info.name) ? '-E' : '-F'; const o = info.opts.find((/** @type {any} */ x) => /^-[EFPG]$/.test(x.key) && x.key !== own); return o ? `${C(info.nameWord.text)} は ${C(own)} を付けて動くので、${C(o.name)} を重ねるとエラーになり、何もしない` : ''; } };
  add('egrep', { ...GREP, ...CLASH, sum: '拡張正規表現のパターンに合う行を探して表示する（grep -E と同じ。今は grep -E を使う）', man: 'grep' });
  add('fgrep', { ...GREP, ...CLASH, sum: 'その文字を含む行を探して表示する（grep -F と同じ。今は grep -F を使う）', man: 'grep' });
  root.CommandDict.grepKin = { say: GREP.say, CLASH };
  add('zgrep', { ...GREP, say: (/** @type {any} */ x) => GREP.say(x, 'gzip'), sum: 'gzip で圧縮したファイルの中から、パターンに合う行を探して表示する', man: 'grep' });

  // -e をいくつも書いたとき。{ と } を別の -e に分けて書いてあれば、つないで読む
  const sedParts = (/** @type {any} */ x) => {
    const list = x.opts('-e');
    const each = list.map((/** @type {any} */ o) => x.sed(o.value));
    const all = each.every(Boolean) || !x.sedText ? null : x.sedText(list.map((/** @type {any} */ o) => o.value));
    return all || root.CommandValues.few(each.map((/** @type {string | null} */ t, /** @type {number} */ k) => t || `${x.code(list[k].text)} の編集をする`), '。続けて、', '編集', '。');
  };
  // 書き込むために開いただけで、中身が消えるものか
  const spoiled = (/** @type {string} */ f) => !root.ShellScan.NOWHERE.test(f) && !root.ShellScan.DISK.test(f);
  // 書いてある編集の内容を読んだ結果。変数などが入っていて、読めないときは、誤りなしとする
  // 「詳しく」の行ごとに聞かれるので、一度読んだものは覚えておく
  /** @type {WeakMap<any, any>} */
  const sedKnown = new WeakMap();
  const sedRead = (/** @type {any} */ info) => { if (!sedKnown.has(info)) sedKnown.set(info, sedLook(info)); return sedKnown.get(info); };
  const sedLook = (/** @type {any} */ info) => {
    const none = { bad: '', why: '', opened: /** @type {string[]} */ ([]) };
    const given = info.opts.filter((/** @type {any} */ o) => o.key === '-e' && o.value !== null);
    const first = info.operands.find((/** @type {any} */ o) => o.role && o.role.name === '編集の内容');
    if (given.some((/** @type {any} */ o) => o.valueWord && o.valueWord.dynamic) || first && first.word.dynamic) return none;
    const has = (/** @type {string} */ k) => info.opts.some((/** @type {any} */ o) => o.key === k);
    if (!given.length && (has('-f') || !first)) return none;
    return root.ShellScan.sedScan(given.length ? given.map((/** @type {any} */ o) => o.value).join('\n') : first.word.value, { extended: has('-E'), part: has('-f') });
  };
  add('sed', {
    cat: 'text',
    shortOptional: ['-i'],
    sum: '1 行ずつ、置き換えや削除などの編集をして出力する',
    args: (x) => (x.has('-e', '-f') ? 'ファイル:path*' : '編集の内容:sed ファイル:path*'),
    opts: `
      * -i --in-place [=終わり] | 結果を表示する代わりに、ファイルを直接書き換える（.bak のように続けて書くと、元のファイルをその名前で残す）
      * -n --quiet --silent | 編集した行を自動では表示しない（p で指定した行だけを表示する）
      * -E -r --regexp-extended | 拡張正規表現（+ ? | ( ) をそのまま使える書き方）を使う
      * -e --expression =編集の内容:sed | 編集の内容を加える（いくつも書ける）
      -f --file =ファイル:path | 編集の内容を {v} から読む
      -s --separate | ファイルをつなげず、別々に扱う
      -u --unbuffered | 1 行ごとに出力する
      -z --null-data | 改行の代わりに、ヌル文字を行の区切りとする
      --posix | GNU だけの機能を使わない
    -l --line-length =文字数:num | l の命令で折り返す幅を {v} 文字にする
    --debug | 読み取ったスクリプトを、分かりやすい形で表示しながら動かす
    --sandbox | ほかのコマンドの実行と、ファイルの読み書きの命令を使えなくする
    --follow-symlinks | -i のとき、シンボリックリンクの先を書き換える
    `,
    fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
      const { bad, why, opened: all } = sedRead(info);
      const opened = all.filter(spoiled);
      if (!why && bad !== 'L') return '';
      const said = bad === 'L' ? `編集の命令 ${C('L')} は、今の sed では使えないので、エラーに` : `編集の内容の誤り（${why}）で、エラーに`;
      // w の書き込み先は、誤りを見つける前に開くので、元の中身が消える
      return opened.length ? `${said}なり、${bad === 'L' ? 'そこで止まる' : '編集はしない'}。ただし、書き込み先の ${opened.map(C).join('、')} は、元の中身が消える（なければ、新しくできる）` : `${said}なり、${bad === 'L' ? 'そこで止まる' : '何もしない'}`;
    },
    // エラーになっても変わるもの
    spoils: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => sedRead(info).opened.filter(spoiled).map((/** @type {string} */ f) => `${C(f)} の元の中身を消す`),
    say: (x) => {
      const prog = x.has('-e') ? sedParts(x) : x.has('-f') ? `${x.val('-f')} に書いた編集をする` : x.sed(x.word('編集の内容'));
      const files = x.role('ファイル');
      const from = files.length ? x.join(files) : `${x.input}受け取ったもの`;
      // -n と p だけなら、選んだ行を表示するだけ
      if (x.has('-n') && !x.has('-i', '-f') && prog && prog.split('。続けて、').every((/** @type {string} */ t) => /^[^。]*を表示する$/.test(t))) return `${from} の、${prog.replace(/を表示する。続けて、/g, 'と、')}`;
      // -n を付けて、p などの表示する命令がないと、何も出ない
      const code = x.has('-e') ? x.opts('-e').map((/** @type {any} */ o) => (typeof o.value === 'string' ? o.value : o.value.value)).join('\n') : (x.word('編集の内容') || { value: '' }).value || '';
      if (x.has('-n') && !x.has('-i', '-f') && /^\s*1!\s*G\s*;\s*h\s*;\s*\$\s*p\s*$/.test(code)) return `${from} の行の順番を上下逆にして表示する`;
      const prints = root.CommandValues.sedPrints(code);
      // コメントと v（版を確かめるだけ）のほかに、何も書いていないもの
      if (!x.has('-i', '-f') && !(x.word('編集の内容') || {}).dynamic && !x.opts('-e').some((/** @type {any} */ o) => o.value.dynamic) && !code.replace(/#[^\n]*/g, '').replace(/(^|[;\n])\s*v(?:\s+[\d.]+)?\s*(?=[;\n]|$)/g, '$1').replace(/[;\s]/g, '')) return x.has('-n') || /^#n(?:\n|$)/.test(code) ? `${from} を読むだけで、何も表示しない` : `${from} ${files.length ? 'の中身' : ''}を、そのまま出力する（編集の命令${/^\s*v/.test(code) ? 'は、版を確かめるものだけ' : 'を書いていない'}）`;
      if (x.has('-n') && !x.has('-i', '-f') && prog && !prints && !/[wW]\s+\S/.test(code)) return `${from} を読むが、何も表示しない（-n を付けると、p で選んだ行だけが出るのに、p がない）`;
      if (!x.has('-i')) return `${from} の各行を編集${x.has('-n') && prog && !prints ? `する（何も表示しない${files.length ? '。元のファイルは変えない' : ''}）` : `して${x.has('-n') && prog ? '、表示すると決めた所だけを' : ''}出力する${files.length ? '（元のファイルは変えない）' : ''}`}${prog ? `: ${x.has('-n') ? prog.replace(/まで表示したら終わる/g, 'まで読んだら終わる').replace(prints ? /$^/ : /にも書き込む/g, 'に書き込む') : prog}` : ''}`;
      return `${from} の各行を編集する${prog ? `: ${prog}` : ''}${x.has('-i') ? `。結果でファイルを直接書き換える${x.val('-i') ? `（元のファイルは名前の終わりに ${x.val('-i')} を付けて残す）` : ''}` : ''}`;
    },
  });

  add('awk gawk mawk nawk', {
    cat: 'text',
    sum: '各行を列に分けて、選んだ列や計算の結果を表示する',
    args: (x) => (x.has('-f') ? '読むファイル:path*' : 'プログラム:awk 読むファイル:path*'),
    style: 'posix',
    man: 'gawk',
    opts: `
      * -F --field-separator =区切り:pattern | 列の区切りを {v} にする（指定しないと、空白とタブ）
      * -v --assign =変数=値 | 始める前に、変数を {v} にする
      -f --file =ファイル:path | プログラムを {v} から読む
      -i --include =ライブラリ | （gawk の機能）ライブラリ {v} を読み込む（inplace なら、読むファイルを直接書き換える）
    `,
    say: (x) => {
      const files = x.role('読むファイル');
      const from = files.length ? x.join(files) : `${x.input}受け取ったもの`;
      const code = x.word('プログラム');
      const list = x.awk(code);
      const file = x.vals('-f');
      const to = files.length ? ' ' : '';
      const given = (/** @type {string} */ name) => x.opts('-v').map((/** @type {any} */ o) => (typeof o.value === 'string' ? o.value : o.value.value)).filter((/** @type {string} */ v) => v.startsWith(`${name}=`)).map((/** @type {string} */ v) => v.slice(name.length + 1))[0];
      const sep = given('FS') ? x.code(given('FS')) : x.val('-F');
      const split = sep ? `列は ${sep} で分ける` : '列は空白で分ける';
      // -v OFS=, は、print に , で並べた値の間に入る文字
      const comma = given('OFS');
      const back = x.raw('-i') === 'inplace' ? '結果で、元のファイルを書き換える' : '';
      if (code && !code.dynamic && !code.value.trim()) return `プログラムが空なので、${from}${to}を読まずに、何もしないで終わる`;
      if (!list) return `${from}${to}の各行を、${x.val('-F') ? `${x.val('-F')} で` : '空白で'}列に分けて${file.length ? `、${x.join(file)} に書いたとおりに` : ''}処理する${back && `（${back}）`}`;
      // BEGIN だけなら、ファイルを読まない
      if (list.length === 1 && /^読む前に、/.test(list[0])) return list[0].replace(/^読む前に、/, '');
      const first = /^ファイルを/.test(list[0]) ? `${from}${to}を読み、${list[0]}` : /^各行で、/.test(list[0]) ? `${from}${to}の${list[0]}` : /^読む前に、/.test(list[0]) ? `${from}${to}を${list[0]}` : /^すべて読み終えたら、/.test(list[0]) ? `${from}${to}を最後まで読んだら、${list[0].replace(/^[^、]*、/, '')}` : `${from}${to}の、${list[0].replace(/で、行全体を表示する$/, 'を表示する')}`;
      const text = root.CommandValues.few([first, ...list.slice(1)], '。', '処理', '。');
      const notes = [!/読むときの列の区切りを/.test(text) && (x.has('-F') || given('FS') || /列目|番目の列|最後の列|列の数/.test(text)) && split, comma && `表示するときの列の区切りは ${x.code(comma)}`, back].filter(Boolean);
      return `${text}${notes.length ? `（${notes.join('。')}）` : ''}`;
    },
  });

  add('sort', {
    fail: oneOutput,
    cat: 'text',
    sum: '行を並べ替える',
    args: 'ファイル:path*',
    opts: `
      * -n --numeric-sort | 文字としてではなく、数の大きさで並べる
      * -r --reverse | 逆の順（大きいものや、あとの文字から先）に並べる
      * -k --key =列:sortkey | {v} を見て並べる
      * -t --field-separator =区切り | 列の区切りを {v} にする
      * -u --unique | 同じ行を 1 つだけにする（-k などを付けたときは、そこが同じ行を 1 つだけにする）
      * -h --human-numeric-sort | 2K や 1G のような、単位付きの数の大きさで並べる
      * -V --version-sort | 1.2 と 1.10 のような、バージョン番号の順に並べる
      -o --output =ファイル:path | 結果を {v} に書き込む（読むファイルと同じでもよい）
      -f --ignore-case | 大文字と小文字を区別しない
      -b --ignore-leading-blanks | 先頭の空白を無視する
      -g --general-numeric-sort | 1.5e3 のような書き方も含む数の大きさで並べる
      -M --month-sort | JAN、FEB のような月の名前の順に並べる
      -R --random-sort | ランダムな順に並べる（同じ行はまとまる）
      -s --stable | 比べた所が同じ行は元の順のままにする
      -c --check [=形式] | 並べ替えずに、並んでいるかどうかを調べる
      -m --merge | 並べ替え済みのファイルを 1 つに合わせる
      -z --zero-terminated | 改行の代わりに、ヌル文字を行の区切りとする
      -d --dictionary-order | 空白、英字、数字だけを見て並べる
      -S --buffer-size =大きさ | 使うメモリの量を {v} にする
      -T --temporary-directory =場所:path | 一時ファイルを {v} に作る
      --parallel =数:num | 同時に {v} 個まで並べ替えを動かす
    -i --ignore-nonprinting | 表示できない文字を無視して比べる
    --sort =順{general-numeric:-g と同じ;human-numeric:-h と同じ;month:-M と同じ;numeric:-n と同じ;random:-R と同じ;version:-V と同じ} | 並べ方を「{v}」にする
    --debug | 比べるのに使った部分に印を付けて表示する
    --files0-from =ファイル:path | 読むファイルの一覧を、{v} からヌル文字の区切りで読む
    --random-source =ファイル:path | -R で使うランダムな値を {v} から読む
    --compress-program =プログラム:filter | 途中のファイルを {v} で圧縮する
    --batch-size =数:num | 一度に合わせるファイルを {v} 個までにする
    `,
    say: (x) => {
      const from = x.args.length ? x.join(x.args) : `${x.input}受け取ったもの`;
      if (x.has('-c')) return `${from} の行が並んでいるかどうかを調べる`;
      const keys = x.opts('-k').map((/** @type {any} */ o) => o.value.value);
      if (keys.length > 1) {
        const all = ['h', 'n', 'g', 'V', 'r'].filter((k) => x.has(`-${k}`)).join('');
        const list = keys.map((/** @type {string} */ k) => {
          const m = /^(\d+)([hngVr]*)(?:,(\d+)([hngVr]*))?$/.exec(k);
          if (!m) return '';
          const f = m[2] + (m[4] || '') || all;
          const rev = f.includes('r');
          const how = f.includes('h') ? `単位付きの数の${rev ? '大きい' : '小さい'}順` : /[ng]/.test(f) ? `数の${rev ? '大きい' : '小さい'}順` : f.includes('V') ? `バージョン番号の${rev ? '逆の' : ''}順` : rev ? '逆の順' : '順';
          return `${m[1]} 列目${!m[3] ? '以降' : m[3] !== m[1] ? `から ${m[3]} 列目まで` : ''}の${how.replace(/^順$/, '文字の順')}`;
        });
        if (list.every(Boolean)) return `${from} の行を、${list.join('、それが同じなら ')}に並べ替える${x.has('-u') ? '（同じものは 1 つだけにする）' : ''}`;
      }
      const by = x.has('-h') || /h/.test(x.raw('-k')) ? '単位付きの数の大きさで' : x.has('-n', '-g') || /n/.test(x.raw('-k')) ? '数の大きさで' : x.has('-V') ? 'バージョン番号の順に' : x.has('-R') ? 'ランダムな順に' : x.has('-d') ? '空白、英字、数字だけを見て' : x.has('-M') ? '月の名前の順に' : '';
      const key = x.has('-k') ? `${x.val('-k')}を見て` : '';
      const order = x.has('-r') || /r/.test(x.raw('-k')) ? (/^数|単位/.test(by) ? '大きい順に' : '逆の順に') : '';
      const parts = [key, by, order].filter(Boolean);
      return `${from} の行を${parts.length ? `、${parts.join('、')}` : ''}並べ替える${x.has('-u') ? '（同じ行は 1 つだけにする）' : ''}`;
    },
  });
  add('uniq', {
   also: '-i -f -s -w',
    cat: 'text',
    sum: '続いている同じ行を 1 つにまとめる（離れた所の同じ行はまとめないので、先に sort で並べる）',
    args: '読むファイル:path? 書くファイル:path?',
    opts: `
      * -c --count | 行の前に、続いていた回数を付ける
      * -d --repeated | 2 回以上続いた行だけを、1 つずつ表示する
      * -u --unique | 続かなかった行だけを表示する
      * -i --ignore-case | 大文字と小文字を区別しない
      -D | 2 回以上続いた行をすべて表示する
      -f --skip-fields =列数:num | 最初の {v} 列を見ずに比べる
      -s --skip-chars =文字数:num | 最初の {v} 文字を見ずに比べる
      -w --check-chars =文字数:num | 行のはじめの {v} 文字だけを比べる
      -z --zero-terminated | 改行の代わりに、ヌル文字を行の区切りとする
    --all-repeated [=区切り]{none:区切らない;prepend:グループの前に空行;separate:グループの間に空行} | 2 回以上続いた行を、すべて表示する
    --group [=区切り]{separate:グループの間に空行;prepend:グループの前に空行;append:グループの後ろに空行;both:前と後ろに空行} | すべての行を表示し、同じ行のグループを空行で区切る
    `,
    say: (x) => {
      const r = x.role('読むファイル')[0];
      const from = r ? `${r} の` : `${x.input}受け取ったものの`;
      const to = x.args.length > 1 ? `${x.arg(1)} に書き込む` : '表示する';
      if (x.has('-d', '-D')) return `${from}中で、2 回以上続いた行だけを${to}${x.has('-c') ? '（回数付き）' : ''}`;
      if (x.has('-u')) return `${from}中で、続かなかった行だけを${to}`;
      return `${r ? `${r} の行の` : from}うち、続いている同じ行を 1 つにまとめ${x.args.length > 1 ? `て、${to}` : 'る'}${x.has('-c') ? '。行の前に回数を付ける' : ''}`;
    },
  });
  add('cut', {
    fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => { const list = info.opts.filter((/** @type {any} */ o) => /^-[bcf]$/.test(o.key)); return list.length > 1 ? `${[...new Set(list.map((/** @type {any} */ o) => C(o.key)))].join(' と ')} は、合わせて 1 つしか書けないので、エラーになり、何もしない` : ''; },
    cat: 'text',
    sum: '各行から、決まった列や文字だけを取り出す',
    args: 'ファイル:path*',
    opts: `
      * -d --delimiter =区切り | 列の区切りを {v} にする（指定しないとタブ）
      * -f --fields =列:cutlist | {v}を取り出す
      * -c --characters =位置:cutlist | {v}を取り出す（GNU の cut では、今は -b と同じでバイト単位になる）
      -b --bytes =位置:cutlist | {v}を取り出す
      -s --only-delimited | 区切りのない行を表示しない
      --complement | 指定した所以外を取り出す
      --output-delimiter =区切り | 取り出したものを {v} で区切る
      -z --zero-terminated | 改行の代わりに、ヌル文字を行の区切りとする
    -n | -b のとき、2 バイト以上の文字を途中で切らない（GNU では効果がない）
    `,
    say: (x) => {
      const from = x.args.length ? `${x.join(x.args)} の` : `${x.input}受け取ったものの`;
      const what = x.has('-f') ? `${x.has('-d') ? `${x.val('-d')} で` : 'タブで'}区切った ${x.val('-f')}` : x.has('-c') ? `${x.val('-c')}` : x.has('-b') ? `${x.val('-b')}` : '決まった部分';
      return `${from}各行から、${what}${x.has('--complement') ? '以外' : ''}を取り出す`;
    },
  });
  add('tr', {
    cat: 'text',
    sum: '文字を別の文字に置き換える。または、消す（ファイルは指定できず、標準入力から読む）',
    args: (x) => (x.has('-d') && !x.has('-s') ? '消す文字:trset' : x.has('-s') && !x.has('-d') ? '元の文字:trset 変える文字:trset?' : '元の文字:trset 変える文字:trset'),
    opts: `
      * -d --delete | 指定した文字を消す（置き換えない）
      * -s --squeeze-repeats | 最後に指定した文字が続いていたら、1 つにまとめる
      * -c -C --complement | 指定した文字以外に対して行う
      -t --truncate-set1 | 元の文字の数を、変える文字の数に合わせて切り詰める
    `,
    say: (x) => {
      const from = `${x.input}受け取ったものの`;
      const not = x.has('-c') ? '以外の文字' : '';
      // [:lower:] や a-z のような書き方は、よく使う形だけ、言葉でも書く
      const NAMES = { '[:lower:]': '小文字', '[:upper:]': '大文字', 'a-z': '小文字', 'A-Z': '大文字', '[a-z]': '小文字', '[A-Z]': '大文字' };
      const [a, b] = [NAMES[x.rawArg(0)], NAMES[x.rawArg(1)]];
      if (a && b && a !== b && !not && !x.has('-d', '-s')) return `${from}${a}を${b}に変える（${x.arg(0)} を ${x.arg(1)} に置き換える）`;
      if (x.has('-d')) return `${from}うち、${x.arg(0) || '指定した文字'} ${not}を消す`.replace(' を', ' を');
      if (x.has('-s') && x.args.length < 2) return `${from}うち、続いている ${x.arg(0) || '同じ文字'} ${not}を 1 つにまとめる`;
      return `${from}${x.arg(0) || '指定した文字'} ${not}を ${x.arg(1) || '別の文字'} に置き換える（1 文字ずつ対応させる）${x.has('-s') ? '。続いたものは 1 つにまとめる' : ''}`;
    },
  });
  add('paste', { say: (x) => (x.has('-s') ? `${x.args.length && x.rawArg(0) !== '-' ? x.join(x.args) : `${x.input}受け取ったもの`} のすべての行を、${x.has('-d') ? x.val('-d') : 'タブ'} でつなげて 1 行にする` : x.args.length > 1 ? `${x.join(x.args)} の同じ行を、${x.has('-d') ? x.val('-d') : 'タブ'} で横につなげる` : null), cat: 'text', sum: 'いくつものファイルの同じ行を横につなげる', args: 'ファイル:path*', opts: '* -d --delimiters =区切り | タブの代わりに {v} でつなげる\n* -s --serial | ファイルごとに、すべての行を 1 行につなげる' });
  add('join', {
    say: (x) => (x.args.length === 2 ? `${x.arg(0)} と ${x.arg(1)} から、${x.has('-1') || x.has('-2') ? `1 つ目の ${x.raw('-1') || 1} 列目と、2 つ目の ${x.raw('-2') || 1} 列目` : '最初の列'}が同じ行をつなげる（先に、その列で並べ替えておく）` : null),
    cat: 'text',
    sum: '2 つのファイルから、共通の列が同じ行をつなげる（先に、その列で並べ替えておく）',
    args: '1つ目のファイル:path 2つ目のファイル:path',
    opts: `
      * -t =区切り | 列の区切りを {v} にする
      * -1 =列:num | 1 つ目のファイルは {v} 列目で合わせる
      * -2 =列:num | 2 つ目のファイルは {v} 列目で合わせる
      -a =番号:num | つなげる相手のない行も、{v} 番目のファイルの分は表示する
      -v =番号:num | つなげる相手のない行だけを {v} 番目のファイルから表示する
      -i --ignore-case | 大文字と小文字を区別しない
      -o =形式 | {v} の形式で表示する
      -e =文字 | ない列を {v} で埋める
    `,
  });
  add('column', {
    cat: 'text',
    sum: '列をそろえて、表の形で表示する',
    args: 'ファイル:path*',
    opts: `
      * -t --table | 列の数を調べて、表の形にする
      * -s --separator =区切り | 読むときの列の区切りを {v} にする（-t と一緒に使う）
      -o --output-separator =区切り | 表示するときの列の区切りを {v} にする
      -N --table-columns =名前 | 列の名前を {v} にする
      -J --json | JSON 形式で表示する
    `,
    say: (x) => `${x.args.length ? x.join(x.args) : `${x.input}受け取ったもの`} の列をそろえて、${x.has('-J') ? 'JSON の形式' : '表の形'}で表示する${x.has('-s') ? `（読むときの区切りは ${x.val('-s')}）` : ''}`,
  });
  add('tee', {
    cat: 'text',
    sum: '標準入力の内容を画面に出しながら、ファイルにも書き込む',
    args: 'ファイル:path*',
    opts: `
      * -a --append | 上書きせずに、ファイルの最後に書き足す
      -i --ignore-interrupts | Ctrl+C などの割り込みを無視する
    -p | パイプの先が閉じても続ける（書き込めないファイルがあれば知らせる）
    --output-error [=扱い]{warn:知らせて続ける;warn-nopipe:パイプの先を除いて、知らせて続ける;exit:止める;exit-nopipe:パイプの先を除いて、止める} | 書き込めなかったときの扱いを「{v}」にする
    `,
    say: (x) => {
      const into = x.args.filter((_, i) => /^>\(/.test(x.rawArg(i) || ''));
      const files = x.args.filter((a) => !into.includes(a));
      if (!x.args.length) return `${x.input}受け取ったものを、そのまま出力する`;
      const how = [files.length ? `${x.join(files)} に${x.has('-a') ? '書き足し' : `書き込み${into.length ? '（元の中身は消える）' : ''}`}` : '', into.length ? `${into.length > 1 ? 'それぞれの' : '次の'}コマンドにも渡し` : ''].filter(Boolean).join('、');
      return `${x.input}受け取ったものを、${how}ながら${files.length && !into.length && !x.has('-a') && !x.texts.every((/** @type {ShellWord} */ w) => root.ShellScan.NOWHERE.test(w.value)) ? '（元の中身は消える）' : ''}、${x.redirected ? 'そのまま出力する' : '標準出力にもそのまま出す'}`;
    },
  });
  add('xargs', {
    cat: 'text',
    sum: '標準入力から読んだ値を引数にして、コマンドを実行する',
    style: 'posix',
    nest: 0,
    args: '実行するコマンド:cmd',
    opts: `
      * -0 --null | 空白や改行ではなく、ヌル文字（名前には使えない、区切り専用の文字）で区切って読む。空白の入った名前も正しく渡せる（find -print0 と組み合わせる）
      * -I =目印 | コマンドの中の {v} を、受け取った 1 行ごとの値に置き換えて、1 行に 1 回実行する
      * -n --max-args =数:num | 1 回の実行に渡す引数を {v} 個までにする
      * -P --max-procs =数:num | 同時に {v} 個まで実行する（0 なら、できるだけ多く）
      * -t --verbose | 実行する前に、コマンドを表示する
      * -r --no-run-if-empty | 標準入力が空なら、実行しない
      -p --interactive | 実行する前に、1 回ずつ確認する
      -d --delimiter =区切り | {v} で区切って読む
      -L =行数:num | 1 回の実行に、空でない行を {v} 行まで渡す
      -a --arg-file =ファイル:path | 標準入力の代わりに {v} から読む
      -s --max-chars =文字数:num | 1 回のコマンドの長さを {v} 文字までにする
      -x --exit | コマンドが長くなりすぎるときは終わる
      -E =印 | {v} の行で読むのをやめる
    -o --open-tty | 動かすコマンドの標準入力を、端末につなぐ（vi などを動かすとき）
    --show-limits | 1 回に渡せる長さなどの上限を表示する
    --process-slot-var =名前 | 同時に動かしている中での番号を、環境変数 {v} に入れる
    `,
    say: (x) => {
      const each = x.raw('-I') ? `1 行ずつ ${x.val('-I')} の所に入れて` : x.has('-n') ? `${x.val('-n')} 個ずつ引数にして` : x.has('-L') ? `${x.val('-L')} 行ずつ引数にして` : 'できるだけまとめて引数にして';
      return `${x.has('-a') ? `${x.val('-a')} から読んだもの` : `${x.input}受け取ったもの`}を、${each}、${x.nested ? '次のコマンドを実行する' : `${x.code('echo')} で表示する（コマンドを書いていないので）`}${x.has('-P') ? `（同時に ${x.val('-P')} 個まで）` : ''}`;
    },
  });
  add('diff', {
   also: '-i -w -b -B -y',
    cat: 'text',
    sum: '2 つのファイルの違いを行ごとに表示する',
    args: '比べる元:path 比べる先:path',
    opts: `
      * -u | 違う行の前後 3 行も付けて、+ と - の印で表示する
      * -r --recursive | ディレクトリどうしを中までたどって比べる
      * -q --brief | 違いの中身ではなく、違うかどうかだけを表示する
      * -i --ignore-case | 大文字と小文字の違いを無視する
      * -w --ignore-all-space | 空白の違いをすべて無視する
      * -b --ignore-space-change | 空白の数の違いを無視する
      * -B --ignore-blank-lines | 空の行の違いを無視する
      * -y --side-by-side | 左右に並べて表示する
      -U =行数:num | 違う行の前後 {v} 行も付けて、+ と - の印で表示する
      --unified [=行数:num] | 違う行の前後（指定しないと 3 行）も付けて、+ と - の印で表示する
      -d --minimal | 時間をかけて、違いができるだけ少なくなるように比べる
      -p --show-c-function | 違う所がどの C の関数の中かも表示する
      -e --ed | ed で使える、書き換えの手順の形式で表示する
      -E --ignore-tab-expansion | タブと空白の違いを無視する
      -I --ignore-matching-lines =正規表現:pattern | {v} に合う行だけの違いを無視する
      -N --new-file | 片方にしかないファイルを、もう片方では空のファイルとして比べる
      -s --report-identical-files | 同じだったときも知らせる
      -c | 違う行の前後 3 行も付けて、別の形式（コンテキスト形式）で表示する
      -a --text | どのファイルもテキストとして比べる
      -x --exclude =パターン:pattern | 名前が {v} に合うファイルを除く
      -W --width =幅:num | -y のときの幅を {v} 文字にする
      --suppress-common-lines | -y のとき、同じ行を表示しない
      --strip-trailing-cr | 行末の CR（Windows の改行の一部）を無視する
      --color [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 色を付ける
      --label =名前 | 見出しのファイルの名前を {v} にする
    -n --rcs | RCS 形式で表示する
    --normal | 普通の形式で表示する（書かなくても同じ）
    -T --initial-tab | 行の先頭にタブを入れて、位置をそろえる
    -t --expand-tabs | タブを空白に変えて表示する
    --tabsize =文字数:num | タブの幅を {v} 文字とみなす
    -Z --ignore-trailing-space | 行末の空白の違いを無視する
    -l --paginate | pr で、ページに分けて表示する
    -F --show-function-line =正規表現:pattern | 前にある、{v} に合う行も表示する
    -D --ifdef =名前 | 違いを #ifdef {v} でまとめた、1 つのファイルにして表示する
    -S --starting-file =名前 | ディレクトリを比べるとき、{v} から始める
    -X --exclude-from =ファイル:path | 除くファイルのパターンを {v} から読む
    --from-file =ファイル:path | {v} を、ほかのすべてのファイルと比べる
    --to-file =ファイル:path | すべてのファイルを {v} と比べる
    --unidirectional-new-file | 1 つ目にないファイルを、空のファイルとみなす
    --no-dereference | シンボリックリンクの先ではなく、リンクそのものを比べる
    --ignore-file-name-case | ファイルの名前の大文字と小文字を区別しない
    --no-ignore-file-name-case | ファイルの名前の大文字と小文字を区別する（書かなくても同じ）
    --left-column | -y のとき、同じ行は左側だけに表示する
    --suppress-blank-empty | 空行の前に、空白を付けない
    --line-format =形式 | すべての行を {v} の形式で表示する
    --horizon-lines =行数:num | 同じ部分の前後 {v} 行を残して比べる
    --speed-large-files | 大きいファイルで、変更が少ないとみなして速く比べる
    --palette =色 | 使う色を {v} にする
    `,
    say: (x) => `${x.arg(0) || '1 つ目'} と ${x.arg(1) || '2 つ目'} を${x.has('-r') ? '、中のファイルもすべて' : ''}比べて、${x.has('-q') ? (x.has('-r') ? '違うファイルの名前だけ' : '違うかどうかだけ') : '違う行'}を表示する`,
  });
  add('cmp', { cat: 'text', sum: '2 つのファイルを 1 バイトずつ比べて、最初に違う所を表示する', args: '1つ目のファイル:path 2つ目のファイル:path', say: (x) => (x.args.length < 2 ? null : `${x.arg(0)} と ${x.arg(1)} を 1 バイトずつ比べて、${x.has('-s') ? '同じかどうかを終了コードで返す（何も表示しない）' : x.has('-l') ? '違うバイトをすべて表示する' : '最初に違う所を表示する'}`), opts: '* -s --quiet --silent | 何も表示せず、同じかどうかを終了コードで返す\n-l --verbose | 違うバイトをすべて表示する\n-n --bytes =量 | {v} バイトまでを比べる' });
  add('comm', { cat: 'text', sum: '並べ替え済みの 2 つのファイルを比べて、片方だけにある行と、両方にある行を 3 列で表示する', args: '1つ目のファイル:path 2つ目のファイル:path', opts: '* -1 | 1 列目（1 つ目だけにある行）を表示しない\n* -2 | 2 列目（2 つ目だけにある行）を表示しない\n* -3 | 3 列目（両方にある行）を表示しない', say: (x) => { const left = [!x.has('-1') && '1 つ目だけにある行', !x.has('-2') && '2 つ目だけにある行', !x.has('-3') && '両方にある行'].filter(Boolean); return x.args.length === 2 && left.length && left.length < 3 ? `並べ替え済みの ${x.arg(0)} と ${x.arg(1)} を比べて、${left.join('と、')}を表示する` : null; } });
  add('patch', {
    cat: 'dev',
    sum: 'diff で作った違い（パッチ）を、ファイルに当てはめる',
    args: '直すファイル:path? パッチ:path?',
    opts: `
      * -p --strip =段数:num | パッチに書いてあるファイル名の先頭から、{v} 段のディレクトリを除く
      * -R --reverse | 逆向きに当てはめる（当てたパッチを取り消す）
      * -i --input =ファイル:path | パッチを {v} から読む
      * --dry-run | ファイルを変えずに、当てはめられるかだけを試す
      -b --backup | 元のファイルのバックアップを作る
      -d --directory =場所:path | {v} に移ってから処理する
      -N --forward | もう当ててあるように見えるパッチを飛ばす
      -o --output =ファイル:path | 結果を {v} に書き込む
      -E --remove-empty-files | 当てたあとで空になったファイルを消す
      -f --force | 質問せずに進める
      -s --silent --quiet | エラーがなければ何も表示しない
    `,
    say: (x) => { const from = x.has('-i') ? `パッチ ${x.val('-i')} ` : x.args.length > 1 ? `パッチ ${x.arg(1)} ` : x.from ? `パッチ ${x.from} ` : x.stdin ? '受け取ったパッチ' : null; return from ? `${x.has('--dry-run') ? 'ファイルは変えずに、' : ''}${from}を${x.args.length ? ` ${x.arg(0)} に` : '、中に書いてあるファイルに'}${x.has('-R') ? '逆向きに' : ''}${x.has('--dry-run') ? '当てはめられるかを試す' : '当てはめる'}` : null; },
  });
  add('split', {
    say: (x) => { const how = x.has('-l') ? `${x.val('-l')} 行ずつ` : x.has('-b', '-C') ? `${x.val('-b') || x.val('-C')} ずつ` : x.has('-n') ? `${x.val('-n')} の分け方で` : '1000 行ずつ'; const from = x.args.length && x.rawArg(0) !== '-' ? x.arg(0) : `${x.input}受け取ったもの`; return x.has('--filter') ? `${from} を${how}分けて、1 つずつ ${x.val('--filter')} に渡す` : `${from} を${how}、別のファイルに分ける（名前は ${x.args.length > 1 ? x.arg(1) : x.code('x')} で始まる）`; },
    cat: 'text',
    sum: '1 つのファイルをいくつかのファイルに分ける',
    args: 'ファイル:path? 名前の始まり?',
    opts: `
      * -l --lines =行数:num | {v} 行ずつに分ける
      * -b --bytes =大きさ | {v} ずつに分ける
      * -n --number =数 | {v} 個に分ける
      * -d | 分けたファイルの名前の終わりを、英字ではなく数字にする
      -a --suffix-length =桁数:num | 名前の終わりを {v} 文字にする
      -C --line-bytes =大きさ | 行の途中で切らずに、{v} までに分ける
      --additional-suffix =文字 | 名前の最後に {v} も付ける
      --filter =コマンド:script | ファイルに書き込む代わりに、分けたものを 1 つずつ {v} に渡す（$FILE は、付くはずだった名前）
    `,
  });
  add('factor', { cat: 'text', sum: '数を素因数分解する', args: '素因数分解する数*', opts: '-h --exponents | 同じ数の掛け算を、2^3 のような形で表示する', say: (x) => (x.args.length ? `${x.join(x.args)} を素因数分解して表示する` : null) });
  add('seq', { cat: 'text', sum: '続いた数を、1 行に 1 つずつ表示する', args: '数:num+', each: (v, C, k, all) => (all.length < 2 ? '終わり' : k === 0 ? '始まり' : k === all.length - 1 ? '終わり' : '増やす数'), numericArgs: true, opts: '* -w --equal-width | 先頭に 0 を付けて、桁をそろえる\n* -s --separator =区切り | 改行の代わりに {v} で区切る\n-f --format =形式 | {v} の形式で表示する', say: (x) => { const a = x.args; return a.length === 3 ? `${a[0]} から ${a[2]} まで、${a[1]} ずつ変えて数を表示する` : a.length === 2 ? `${a[0]} から ${a[1]} までの数を表示する` : `1 から ${a[0] || '指定した数'} までの数を表示する`; } });
  add('rev', { say: (x) => `${x.args.length ? x.join(x.args) : `${x.input}受け取ったもの`} の、各行の文字を逆の順にする`, cat: 'text', sum: '各行の文字を逆の順にする', args: 'ファイル:path*', opts: '' });
  add('shuf', { fail: oneOutput, say: (x) => { const from = x.has('-e') ? x.join(x.args) : x.has('-i') ? `${x.val('-i')} の数` : x.args.length ? `${x.arg(0)} の行` : `${x.input}受け取ったものの行`; return x.has('-n') ? `${from}から、${x.val('-n')} 個をランダムに選んで表示する` : `${from}を、ランダムな順に並べ替えて表示する`; }, cat: 'text', sum: '行をランダムな順に並べ替える', args: 'ファイル:path?', opts: '* -n --head-count =行数:num | {v} 行まで表示する\n-e --echo | 引数そのものを 1 行ずつの入力として扱う\n-i --input-range =範囲 | {v}（1-100 の形式）の数を入力として扱う\n-r --repeat | 同じ行が何度出てもよい\n-o --output =ファイル:path | 結果を {v} に書き込む\n-z --zero-terminated | 改行の代わりに、ヌル文字を行の区切りとする\n--random-source =ファイル:path | ランダムな値を {v} から読む' });
  add('fold', { say: (x) => `${x.args.length ? x.join(x.args) : `${x.input}受け取ったもの`} の長い行を、${x.has('-w') ? x.val('-w') : 80} 桁で折り返す${x.has('-s') ? '（空白の所で）' : ''}`, cat: 'text', sum: '長い行を、決まった幅で折り返す', args: 'ファイル:path*', opts: '* -w --width =幅:num | {v} 桁で折り返す（指定しないと 80）\n* -s --spaces | 空白の所で折り返す\n-b --bytes | 桁ではなくバイトで数える' });
  add('od', { say: (x) => `${x.args.length ? `${x.join(x.args)} の中身` : `${x.input}受け取ったもの`}を、${x.has('-c') ? '1 バイトずつ文字で' : x.has('-t') ? `${{ x1: '1 バイトずつ 16 進数', x2: '2 バイトずつ 16 進数', c: '1 バイトずつ文字', o1: '1 バイトずつ 8 進数', d1: '1 バイトずつ 10 進数', u1: '1 バイトずつ、符号のない 10 進数' }[x.raw('-t')] || `${x.val('-t')} の形式`}で` : x.has('-x') ? '2 バイトずつ 16 進数で' : x.has('-b') ? '1 バイトずつ 8 進数で' : x.has('-d') ? '2 バイトずつ 10 進数で' : x.has('-a') ? '1 バイトずつ、文字の名前で' : x.has('-f', '-i', '-l', '-s') ? '数として' : '2 バイトずつ 8 進数で'}${x.has('-N') ? `、はじめの ${x.val('-N')} バイトだけ` : ''}表示する`, cat: 'view', sum: 'ファイルの中身を 8 進数などで表示する', args: 'ファイル:path*', opts: '* -t --format =形式 | {v} の形式で表示する（x1 は 1 バイトずつの 16 進数、c は文字）\n* -A --address-radix =基数{d:10 進数;o:8 進数;x:16 進数;n:表示しない} | 位置の表示を {v} にする\n-c | 文字で表示する（目に見えない文字は \\n のように書く）\n-x | 2 バイトずつ 16 進数で表示する（-t x2 と同じ）\n-b | 1 バイトずつ 8 進数で表示する（-t o1 と同じ）\n-d | 2 バイトずつ、符号のない 10 進数で表示する（-t u2 と同じ）\n-o | 2 バイトずつ 8 進数で表示する（-t o2 と同じ）\n-s | 2 バイトずつ、符号のある 10 進数で表示する（-t d2 と同じ）\n-a | 1 バイトずつ、文字の名前（nl、sp など）で表示する（-t a と同じ）\n-i | 整数として表示する\n-l | 大きい整数として表示する\n-f | 小数として表示する\n-w --width [=バイト数:num] | 1 行に {v} バイトずつ表示する\n--endian =順{big:大きい桁から;little:小さい桁から} | バイトの並ぶ順を {v} にする\n-N --read-bytes =量:num | {v} バイトまで読む\n-j --skip-bytes =量:num | 最初の {v} バイトを飛ばす\n-v --output-duplicates | 同じ行が続いても省かない' });
  add('xxd', { also: '-l -s -c', say: (x) => `${x.args.length ? x.arg(0) : `${x.input}受け取ったもの`} を ${x.has('-r') ? '16 進数の表示から元のデータに戻して、' : `${x.has('-b') ? 2 : 16} 進数`}${x.args.length > 1 ? `${x.has('-r') ? '' : 'の表示に変えて、'}${x.arg(1)} に書き込む` : x.has('-r') ? '出力する' : 'で表示する'}`, cat: 'view', sum: 'ファイルの中身を 16 進数で表示する', args: 'ファイル:path? 書くファイル:path?', longNames: true, opts: '* -r | 16 進数の表示から、元のファイルに戻す\n* -p -ps -plain | 位置や文字を付けず、16 進数だけを続けて表示する\n* -l -len =量 | {v} バイトまで表示する\n-s =位置 | {v} バイト目から表示する\n-c -cols =数:num | 1 行に {v} バイトずつ表示する\n-g =数:num | {v} バイトごとに空白で区切る\n-u | 16 進数の英字を大文字にする\n-i | C 言語の配列の形式で表示する\n-b | 16 進数の代わりに 2 進数で表示する' });
  add('base64', {
    cat: 'text',
    sum: 'データを Base64 の文字に変える',
    args: 'ファイル:path?',
    opts: `
      * -d --decode | Base64 の文字を元のデータに戻す
      * -w --wrap =桁数:num | {v} 文字ごとに改行する（0 なら改行しない。指定しないと 76）
      -i --ignore-garbage | 戻すとき、Base64 で使わない文字を無視する
    `,
    say: (x) => `${x.arg(0) || `${x.input}受け取ったもの`} を${x.has('-d') ? 'Base64 から元のデータに戻す' : ' Base64 の文字に変える'}`,
  });
  const SUM = (name) => ({
    cat: 'text',
    sum: `ファイルの ${name} のハッシュ値（中身が同じかを確かめるための値）を表示する`,
    args: 'ファイル:path*',
    opts: `
      * -c --check | ハッシュ値を書いたファイルを読み、ファイルの中身が合っているか確かめる
      -b --binary | バイナリとして読む
      -t --text | テキストとして読む（指定しないときと同じ）
      --quiet | -c のとき、合っていたファイルを表示しない
      --status | -c のとき、何も表示せず終了コードで返す
    `,
    say: (x) => { const f = x.args.length ? x.join(x.args) : `${x.input}受け取ったもの`; return x.has('-c') ? `${f} に書いてある ${name} のハッシュ値と、それぞれのファイルの中身が合っているかを確かめる` : `${f} の ${name} のハッシュ値（中身が同じかを確かめるための値）を表示する`; },
  });
  add('md5sum', SUM('MD5'));
  add('sha1sum', SUM('SHA-1'));
  add('sha256sum', SUM('SHA-256'));
  add('sha512sum', SUM('SHA-512'));

  add('jq', {
    cat: 'text',
    pairs: { '--arg': ['変数に入れる値'], '--argjson': ['変数に入れる値'], '--slurpfile': ['変数に入れる値'], '--rawfile': ['変数に入れる値'] },
    sum: 'JSON から、必要な部分を取り出したり、別の JSON に組み替えたりする',
    args: (x) => (x.has('-f') ? 'ファイル:path*' : 'フィルター:jq ファイル:path*'),
    opts: `
      * -r --raw-output | 文字列を、" を付けずに表示する
      * -c --compact-output | 整形せず、1 つを 1 行で表示する
      * -s --slurp | 入力の JSON をすべて読んで、1 つの配列にしてから処理する
      * -e --exit-status | 最後の結果が false か null なら、終了コードを 1 にする
      * -n --null-input | 入力を読まずに処理する
      * -S --sort-keys | キーの順に並べて表示する
      -R --raw-input | JSON ではなく、1 行ずつの文字列として読む
      -j --join-output | -r と同じで、最後に改行も付けない
      -a --ascii-output | 英数字と記号以外を \\uXXXX 形式で表示する
      -C --color-output | いつも色を付ける
      -M --monochrome-output | 色を付けない
      -f --from-file | フィルターをファイルから読む
      --arg =名前 | 次に書いた文字をフィルターの中の変数 {v} の値にする
      --argjson =名前 | 次に書いた JSON をフィルターの中の変数 {v} の値にする
      --slurpfile =名前 | 次に書いたファイルの JSON を、変数 {v} の値にする
      --rawfile =名前 | 次に書いたファイルの中身を文字のまま、変数 {v} の値にする
      --tab | 字下げにタブを使う
      --indent =数:num | 字下げを {v} 文字の空白にする
    `,
    say: (x) => {
      const files = x.role('ファイル');
      if (x.has('-n') && !files.length) return `入力を読まずに、${x.role('フィルター')[0] || 'フィルター'} の JSON を作って表示する`;
      // .a.b = 値、del(.a) のような、書き換え
      const edit = !x.has('-f') && x.texts[0] ? /^(['"]?)(?:(\.[\w.[\]]+) *(\|?=) *([^=|;][^|;]*)|del\((\.[\w.[\]"-]+)\))\1$/.exec(x.texts[0].text) : null;
      if (edit) return `${files.length ? `${x.join(files)} の` : `${x.input}受け取った`} JSON の、${x.code(edit[2] || edit[5])} ${edit[5] ? 'を消して' : edit[3] === '=' ? `を ${x.code(edit[4])} に変えて` : `に ${x.code(edit[4])} をした結果に変えて`}表示する${files.length ? '（元のファイルは変わらない）' : ''}`;
      return `${files.length ? `${x.join(files)} の` : `${x.input}受け取った`} JSON ${x.texts[0] && /^(['"]?)\.\1$/.test(x.texts[0].text) && !x.has('-f') ? `を${x.has('-c') ? '' : '読みやすく整えて'}表示する` : `から、${x.role('フィルター')[0] || 'フィルター'} の結果を取り出す`}`;
    },
  });
  add('printf', { cat: 'shell', sum: '書式（%s など）に値を当てはめて表示する（最後に改行は付かない）', args: '書式 値*', raw: true, style: 'posix', opts: '-v =変数 | （bash の機能）表示する代わりに、変数 {v} に入れる', say: (x) => (x.has('-v') ? `${x.args.length > 1 ? `${x.join(x.args.slice(1))} を書式 ${x.arg(0)} に当てはめた文字列` : `文字 ${x.arg(0) || ''} `}を、変数 ${x.val('-v')} に入れる` : '') || (x.args.length === 1 && !/%|\$/.test(x.rawArg(0)) ? `${x.arg(0)} を表示する` : x.args.length === 2 && /^%#?[xXo](?:\\n)?$/.test(x.rawArg(0)) ? `${x.arg(1)} を ${/o/.test(x.rawArg(0)) ? 8 : 16} 進数に変えて表示する` : x.args.length > 1 ? `書式 ${x.arg(0)} に、${x.join(x.args.slice(1))} を当てはめて表示する` : `書式 ${x.arg(0) || ''} のとおりに表示する`) });
  // それだけを echo で見ることの多い、決まった変数
  /** @type {Record<string, string>} */
  const ECHO = { '$!': '最後に裏で動かしたプロセスの番号', '$?': '直前のコマンドの終了コード', $$: '今のシェルのプロセスの番号', $0: '今のシェルかスクリプトの名前', '$#': '受け取った引数の数' };
  add('echo', {
    cat: 'shell',
    sum: '文字を表示する',
    args: '文字*',
    // echo は -- を特別に扱わず、最初の引数のあとに書いた - の語も文字として表示する
    style: 'posix',
    noDoubleDash: true,
    onlyKnown: true,
    opts: `
      * -n | 最後に改行を付けない
      * -e | \\n（改行）や \\t（タブ）などの書き方を使えるようにする
      -E | \\n などの書き方をそのまま表示する（書かなくても同じ）
    `,
    say: (x) => (x.args.length ? `${x.texts.every((w) => /^~[-+]?$/.test(w.text)) ? `${x.texts.map((w) => ({ '~': '自分のホームディレクトリ', '~+': '今いるディレクトリ', '~-': '前にいたディレクトリ' })[w.text]).join('と、')}の場所を` : x.args.length === 1 && ECHO[x.texts[0].text.replace(/"/g, '')] ? `${ECHO[x.texts[0].text.replace(/"/g, '')]}（${x.args[0]}）を` : x.args.length && x.args.length < 4 && x.args.every((_, k) => x.said(k)) ? `${x.args.map((_, k) => x.said(k)).join('と、')} を` : x.hole && x.args.length === 1 && x.args[0] === x.hole ? `${x.hole}を` : `${x.args.join(' ')}${/ に合うファイル$/.test(x.args[x.args.length - 1]) ? 'の名前を' : ' と'}`}${x.redirected ? '出力' : '表示'}する${x.has('-n') ? '（改行は付けない）' : ''}` : x.passed ? '渡された値を表示する' : '空の行を表示する'),
  });

  // ---------- 文字コード、変換、ほか ----------

  add('iconv', { last: '-o', modes: '-l', cat: 'text', sum: '文字コードを変える', args: 'ファイル:path*', opts: '* -f --from-code =文字コード | 元の文字コードを {v} とする\n* -t --to-code =文字コード | {v} に変える（あとに //TRANSLIT と書くと、ない文字を近い文字にする）\n* -o --output =ファイル:path | 結果を {v} に書き込む\n-l --list | 使える文字コードの一覧を表示する\n-c | 変えられない文字を捨てる', say: (x) => (x.has('-f', '-t') ? `${x.args.length ? x.join(x.args) : '受け取ったもの'} の文字コードを${x.has('-f') ? ` ${x.val('-f')} から` : ''}${x.has('-t') ? ` ${x.val('-t')} に` : ''}変えて、${x.has('-o') ? `${x.val('-o')} に書き込む` : '出力する'}` : null) });
  add('nkf', { cat: 'text', noman: true, longNames: true, sum: '日本語の文字コードと改行を変える', args: 'ファイル:path*', opts: '* -w --utf8 | UTF-8 に変える\n* -s --sjis | シフト JIS に変える\n* -e --euc | EUC-JP に変える\n* -j --jis | JIS に変える\n* -g --guess | 変えずに、文字コードを調べて表示する\n* -Lu | 改行を Linux 形式（LF）にする\n* -Lw | 改行を Windows 形式（CRLF）にする\n* --overwrite [=名前] | 結果で元のファイルを書き換える（{v} を付けた名前で、元のものを残す）\n-W | 元を UTF-8 とみなす\n-S | 元をシフト JIS とみなす\n-E | 元を EUC-JP とみなす\n-x | 半角のカタカナを全角に変えない\n--in-place [=名前] | 結果で元のファイルを、日時も変えて書き換える（{v} を付けた名前で、元のものを残す）', say: (x) => {
    const to = x.has('-w') ? 'UTF-8' : x.has('-s') ? 'シフト JIS' : x.has('-e') ? 'EUC-JP' : x.has('-j') ? 'JIS' : '';
    const nl = x.has('-Lu') ? 'Linux の改行' : x.has('-Lw') ? 'Windows の改行' : '';
    const src = x.args.length ? x.join(x.args) : '受け取ったもの';
    if (x.has('-g')) return `${src} の文字コードを調べて表示する`;
    return to || nl ? `${src} を${[to, nl].filter(Boolean).join('、')}に変えて、${x.has('--overwrite', '--in-place') ? '元のファイルに書き込む' : '出力する'}` : null;
  } });
  add('dos2unix', { cat: 'text', sum: '改行を Windows 形式（CRLF）から Linux 形式（LF）に変える（ファイルを直接書き換える）', args: 'ファイル:path*', opts: '* -n --newfile | 元のファイルを残し、次に書いた名前で作る（元 先 の順に書く）\n* -k --keepdate | 更新日時を変えない\n-i --info [=項目] | 変えずに、改行の種類などを表示する\n-b --keep-bom | 先頭の BOM を残す\n-q --quiet | 警告や、変えたファイルの知らせを表示しない', say: (x) => (x.has('-i') || !x.args.length ? null : `${x.has('-n') && x.args.length === 2 ? x.arg(0) : x.join(x.args)} の改行を Windows 形式（CRLF）から Linux 形式（LF）に変え${x.has('-n') && x.args.length === 2 ? `て、${x.arg(1)} に書き込む` : 'る（ファイルを直接書き換える）'}`) });
  add('unix2dos', { cat: 'text', sum: '改行を Linux 形式（LF）から Windows 形式（CRLF）に変える（ファイルを直接書き換える）', args: 'ファイル:path*', opts: '* -n --newfile | 元のファイルを残し、次に書いた名前で作る（元 先 の順に書く）\n* -k --keepdate | 更新日時を変えない\n-q --quiet | 警告や、変えたファイルの知らせを表示しない' });
  add('expand', { say: (x) => `${x.args.length ? x.join(x.args) : `${x.input}受け取ったもの`} のタブを空白に変えて出力する${x.has('-t') ? `（幅は ${x.val('-t')}）` : ''}`, cat: 'text', sum: 'タブを空白に変えて出力する', args: 'ファイル:path*', opts: '* -t --tabs =幅 | タブの幅を {v} にする\n-i --initial | 行の始めのタブだけを変える' });
  add('unexpand', { cat: 'text', sum: '空白をタブに変えて出力する', given: ['{*} の空白をタブに変えて出力する'], args: 'ファイル:path*', opts: '* -t --tabs =幅 | タブの幅を {v} にする\n-a --all | 行の始めだけでなく、すべて変える\n--first-only | 行の始めの空白だけを変える' });
  add('fmt', { cat: 'text', sum: '文章を、決まった幅で折り返し直して出力する', given: ['{*} の文章を、決まった幅で折り返し直して出力する'], args: 'ファイル:path*', opts: '* -w --width =幅:num | 幅を {v} 文字にする\n-s --split-only | 長い行を分けるだけで、短い行をつなげない\n-u --uniform-spacing | 空白の数をそろえる\n-t --tagged-paragraph | 1 行目と続きの行の字下げを別に扱う' });
  add('strings', { say: (x) => (x.args.length ? `${x.join(x.args)} から、読める文字だけを取り出して表示する` : null), cat: 'view', noman: true, sum: 'プログラムなどのファイルから、読める文字だけを取り出して表示する', args: 'ファイル:path+', opts: '* -n --bytes =文字数:num | {v} 文字以上続くものだけを表示する\n* -a --all | ファイル全体を調べる\n-t --radix =形式{d:10 進数;x:16 進数;o:8 進数} | 見つけた位置も{v}で表示する\n-e --encoding =種類 | 文字の種類を {v} とする' });
  add('hexdump hd', { cat: 'view', sum: 'ファイルの中身を 16 進数で表示する', args: 'ファイル:path*', opts: '* -C --canonical | 16 進数と文字を並べて表示する\n* -n --length =長さ | 先頭の {v} バイトだけを表示する\n* -s --skip =長さ | 先頭の {v} バイトを飛ばす\n-v --no-squeezing | 同じ行も省略せずに表示する\n-e --format =形式 | {v} の形式で表示する' });
  add('cksum', { cat: 'text', sum: 'ファイルが壊れていないか確かめるための値（CRC）と大きさを表示する', args: 'ファイル:path*', opts: '-a --algorithm =方式 | 計算の方式を {v} にする（sha256 など）\n-c --check | ファイルに書いた値と比べる' });
  add('sha224sum sha384sum b2sum', { cat: 'text', man: 'sha224sum', sum: 'ファイルが同じか、壊れていないかを確かめるための値を計算する', args: 'ファイル:path*', opts: '* -c --check | ファイルに書いた値と比べる\n--quiet | 合っていたものを表示しない\n--status | 何も表示せず、終了コードだけで返す' });
  add('csplit', { say: (x) => (x.args.length > 1 ? `${x.arg(0)} を、${x.join(x.args.slice(1))} の所で、いくつかのファイルに分ける` : null), cat: 'text', sum: 'ファイルを、決まった行やパターンの所で分ける', args: 'ファイル:path 分ける所+', opts: '* -f --prefix =文字 | 作るファイルの名前の始まりを {v} にする\n* -n --digits =桁数:num | 番号を {v} 桁にする\n-z --elide-empty-files | 空のファイルを作らない\n-s --quiet --silent | 大きさを表示しない\n-k --keep-files | 途中で失敗しても、作ったファイルを消さない' });
  add('numfmt', { cat: 'text', sum: '数を見やすい単位（K や M）に変える。または、単位の付いた数を元に戻す', args: '数*', say: (x) => { const n = x.args.length ? `数 ${x.join(x.args)} ` : '受け取った数'; const up = x.has('--to') && x.raw('--to') !== 'none'; const from = x.has('--from') && x.raw('--from') !== 'none'; return up && !from ? `${n}を、見やすい単位（K や M）の付いた数に変える` : from && !up ? `${n}を、単位の付かない数に戻す` : up ? `${n}の単位を変える` : null; }, opts: '* --to =形式{iec:1024 で上がる単位;si:1000 で上がる単位;iec-i:Ki や Mi の単位;none:単位なし} | {v}に変える\n* --from =形式{iec:1024 で上がる単位;si:1000 で上がる単位;iec-i:Ki や Mi の単位;auto:自動;none:単位なし} | 元の数を{v}として読む\n* --field =列 | {v} 列目を変える\n-d --delimiter =文字 | 列を {v} で区切る\n--grouping | 3 桁ごとに区切る\n--suffix =文字 | 数のあとに {v} を付ける' });
  add('envsubst', { cat: 'text', sum: '文章の中の $変数 を環境変数の値に置き換えて出力する', args: '対象の変数?', say: (x) => (x.has('-v') ? `${x.arg(0) || '文章'} に出てくる変数の名前を表示する` : x.args.length ? `${x.input}受け取った文章の中の ${x.arg(0)} だけを、環境変数の値に置き換えて出力する` : x.stdin ? `${x.input}受け取った文章の中の $変数を環境変数の値に置き換えて出力する` : null), opts: '-v --variables | 置き換えずに、変数の名前だけを表示する' });
  add('xmllint', { cat: 'text', longNames: true, sum: 'XML の書き方の誤りを調べる。整えたり、値を取り出したりもする', args: 'ファイル:path*', opts: '* --format | 字下げを付けて、読みやすく整える\n* --noout | 結果の XML を表示しない（誤りだけを調べるとき）\n* --xpath =式 | {v} に合う部分を取り出す\n* --html | HTML として読む\n--schema =ファイル:path | XML スキーマ {v} に合うかを調べる\n--dtdvalid =場所 | DTD {v} に合うかを調べる\n--output =ファイル:path | 結果を {v} に書き込む\n--encode =文字コード | 結果の文字コードを {v} にする\n--recover | 誤りがあっても、読める所を出力する', say: (x) => { const f = x.args.length ? x.join(x.args) : '受け取った XML'; if (x.has('--xpath')) return `${f} から ${x.val('--xpath')} に合う部分を取り出す`; if (x.has('--schema')) return `${f} が XML スキーマ ${x.val('--schema')} に合うかを調べる`; if (x.has('--format')) return `${f} を、字下げを付けて読みやすく整える`; return x.has('--noout') ? `${f} の書き方に誤りがないかを調べる` : null; } });
  add('parallel', { cat: 'text', noman: true, style: 'posix', nest: (x) => (x.has('--dry-run', '--minversion') ? undefined : 0), nestString: true, nestUntil: /^:::/, nestNote: '受け取ったものの名前は {} の所（なければ最後）に入る', say: (x) => (x.has('--minversion') ? `入っている parallel が ${x.val('--minversion')} 以上の版かを調べる` : x.has('--dry-run') ? `受け取ったものごとに動かすコマンドを、実行はせずに表示する` : x.nested && x.texts.length === 0 && x.fixed.length ? `${x.join(x.fixed)} を 1 つずつ使って、次のコマンドを同時にいくつも実行する` : null), sum: '受け取った行ごとに、コマンドを同時にいくつも動かす', args: '実行するコマンド:cmd', opts: '* -j --jobs =数 | 同時に {v} 個まで動かす\n* -0 --null | 入力を NUL 文字で区切る（find -print0 と一緒に使う）\n* --dry-run | 実行せずに、動かすコマンドを表示する\n* --bar | 進み具合を表示する\n-k --keep-order | 結果を入力の順に出す\n-n --max-args =数:num | 1 回に {v} 個ずつ渡す\n--halt =条件 | 失敗したときの止め方を {v} にする\n--minversion =版 | 入っている版が {v} 以上かを調べて、版を表示する\n--joblog =ファイル:path | 1 つごとの結果と時間を {v} に記録する\n--progress | 残りの数などを表示する\n-a --arg-file =ファイル:path | 渡すものを {v} から読む\n-C --colsep =区切り:pattern | 1 行を {v} で列に分けて、{1} {2} で使えるようにする\n--tag | 結果の行の先頭に、渡したものを付ける' });
  add('pv', { cat: 'text', sum: 'パイプを流れるデータの量と速さを表示する', given: ['{*} の中身を出力しながら、量と速さを表示する'], args: 'ファイル:path*', opts: '* -s --size =大きさ | 全体の大きさを {v} として、残りの割合を出す\n* -L --rate-limit =速さ | 速さを 1 秒に {v} までにする\n-p --progress | 進み具合の棒を表示する\n-t --timer | かかった時間を表示する\n-e --eta | 終わるまでの見込みを表示する\n-r --rate | 今の速さを表示する\n-b --bytes | 流れた量を表示する\n-l --line-mode | バイトではなく行で数える\n-N --name =名前 | 表示の始めに {v} を付ける\n-I --fineta | 終わりそうな時刻を出す\n-a --average-rate | 平均の速さを出す\n-8 --bits | 量をビットで出す\n-T --buffer-percent | 途中のバッファにたまっている量の割合を出す\n-A --last-written =バイト数:num | 最後に書いた {v} バイトを見せる\n-F --format =形式 | 表示の形式を {v} にする\n-n --numeric | 図の代わりに、進み具合の数だけを出す\n-q --quiet | 何も表示しない（速さを抑えるだけのときに使う）\n-W --wait | 最初のデータが来るまで、表示を始めない\n-D --delay-start =秒数 | {v} 秒たってから、表示を始める\n-0 --null | ヌル文字で終わるものを 1 行と数える\n-i --interval =秒数 | {v} 秒おきに表示を新しくする\n-m --average-rate-window =秒数 | 平均の速さを最近の {v} 秒で計算する\n-w --width =文字数:num | 画面の幅を {v} 文字とする\n-H --height =行数:num | 画面の高さを {v} 行とする\n-f --force | 画面に出していないときも、進み具合を出す\n-c --cursor | 同じ場所に書き直す（いくつもの pv を並べるときに使う）\n-B --buffer-size =大きさ:size | 途中のバッファの大きさを {v} にする\n-C --no-splice | splice という速い渡し方を使わない\n-E --skip-errors | 読めない所があっても、飛ばして続ける\n-Z --error-skip-block =大きさ:size | -E のとき、{v} ずつ飛ばす\n-S --stop-at-size | -s の大きさまで渡したら止まる\n-Y --sync | 書くたびに、ディスクに書き込まれるのを待つ\n-K --direct-io | OS のキャッシュを通さずに読み書きする\n-X --discard | 受け取ったものを次に渡さずに捨てる\n-d --watchfd =番号 | {v}（プロセスの番号）が読み書きしているファイルの進み具合を見る\n-R --remote =番号 | もう動いている pv（番号 {v}）の設定を変える\n-P --pidfile =ファイル:path | 自分のプロセスの番号を {v} に書き込む' });
  add('sdiff', { cat: 'text', sum: '2 つのファイルを左右に並べて、違いを見る', given: ['{1} を標準入力と左右に並べて、違いを見る', '{1} と {2} を左右に並べて、違いを見る'], args: 'ファイル1:path ファイル2:path', opts: '* -s --suppress-common-lines | 同じ行を表示しない\n* -w --width =幅:num | 幅を {v} 文字にする\n-b --ignore-space-change | 空白の数の違いを無視する\n-i --ignore-case | 大文字と小文字の違いを無視する\n-o --output =ファイル:path | 選びながら 1 つにまとめて、{v} に書き込む' });
  add('diff3', { cat: 'text', sum: '3 つのファイルを比べる', given: ['{1} を比べる', '{1} と {2} を比べる', '{1}、{2}、{3} の 3 つを比べて、違う所を表示する'], args: '自分の:path 元の:path 相手の:path', opts: '* -m --merge | 1 つにまとめて出力する\n-e --ed | まとめるための ed の命令を出力する\n-A --show-all | ぶつかった所に印を付けて、すべての違いを出力する\n-L --label =名前 | 印に使うファイルの名前を {v} にする' });
  add('zdiff', { cat: 'text', noman: true, sum: 'gzip で圧縮したファイルどうしを展開せずに比べる', given: ['{1} を、同じ名前の圧縮していないファイルと比べる', '圧縮した {1} と {2} を、展開せずに比べる'], args: 'ファイル1:path ファイル2:path?', opts: '-u | 前後の行も付けた形で表示する\n-q | 違うかどうかだけを表示する' });
  add('rg', { also: '-r -t -g --sort', cat: 'find', sum: 'ディレクトリの中のファイルから、パターンに合う行を速く探す（ripgrep）', args: 'パターン:pattern 場所:path*', opts: '* -i --ignore-case | 大文字と小文字を区別しない\n* -n --line-number | 行番号も表示する（端末では、書かなくても同じ）\n* -l --files-with-matches | ファイルの名前だけを表示する\n* -t --type =種類 | 種類が {v} のファイルだけを調べる（java など）\n* -g --glob =パターン:pattern | 名前が {v} に合うファイルだけを調べる（! で始めると除く）\n* -F --fixed-strings | 普通の文字として扱う\n* -w --word-regexp | 単語としてまるごと合うものだけを選ぶ\n-v --invert-match | 合わない行を選ぶ\n-c --count | 合った行の数を表示する\n-o --only-matching | 合った部分だけを表示する\n-A --after-context =行数:num | 合った行のあとの {v} 行も表示する\n-B --before-context =行数:num | 合った行の前の {v} 行も表示する\n-C --context =行数:num | 合った行の前後 {v} 行も表示する\n-e --regexp =パターン:pattern | 探すパターンを {v} にする\n-S --smart-case | すべて小文字で書いたときだけ、大文字と小文字を区別しない\n-. --hidden | 隠しファイルも調べる\n-u --unrestricted | 無視する設定のファイルも調べる\n--no-ignore | .gitignore などの設定を使わない\n--files | 探さずに、調べるファイルの一覧を表示する\n-r --replace =文字 | 合った部分を {v} に置き換えて表示する（ファイルは変えない）\n-f --file =ファイル:path | 探すパターンを {v} から読む（1 行に 1 つ）\n-z --search-zip | gz や xz などで圧縮したファイルの中も探す\n--pre =コマンド:prog | ファイルをそのまま読まずに、コマンド {v} の出力の中を探す\n--pre-glob =パターン:pattern | --pre のコマンドは、名前が {v} に合うファイルだけに使う\n-s --case-sensitive | 大文字と小文字を区別する\n--crlf | 行の終わりを CRLF として扱う\n-E --encoding =文字コード | 文字コード {v} として読む\n--engine =種類{default:普通の正規表現;pcre2:PCRE2;auto:書き方に合わせて選ぶ} | 正規表現の種類を {v} にする\n-x --line-regexp | 行全体が合うものだけを選ぶ\n-m --max-count =行数:num | 1 つのファイルから出す行を {v} 行までにする\n--mmap | ファイルをメモリに割り当てて読む\n-U --multiline | 何行かにまたがるものも探す\n--multiline-dotall | -U のとき、. を改行にも合わせる\n--no-unicode | 文字を Unicode として扱わない\n--null-data | 改行の代わりに、ヌル文字を行の区切りにする\n-P --pcre2 | 前後を見る書き方なども使える正規表現（PCRE2）で探す\n--stop-on-nonmatch | 合う行のあとに合わない行が出たら、そのファイルを読むのをやめる\n-a --text | 文字でないファイルも文字として探す\n-j --threads =数:num | {v} 個を並べて動かす\n--binary | 文字でないファイルも探す\n-L --follow | シンボリックリンクの先もたどる\n--glob-case-insensitive | -g のパターンで、大文字と小文字を区別しない\n--iglob =パターン:pattern | 大文字と小文字を区別せずに、名前が {v} に合うファイルだけを調べる（! で始めると除く）\n--ignore-file =ファイル:path | 探さないものの一覧を {v} から読む（.gitignore と同じ書き方）\n--max-depth =段数:num | {v} 段の深さまで探す\n--max-filesize =大きさ:size | {v} より大きいファイルは探さない\n--no-ignore-vcs | .gitignore に書いてあるものも探す\n--no-ignore-dot | .ignore と .rgignore に書いてあるものも探す\n--no-ignore-parent | 上のディレクトリの .gitignore などを見ない\n--no-ignore-global | 使う人ごとの git の設定にある、無視するものの一覧を見ない\n--no-require-git | git のリポジトリの外でも .gitignore に従う\n--one-file-system | 別のファイルシステムには入らない\n-T --type-not =種類 | {v} のファイルは探さない\n--type-add =ルール | ファイルの種類に {v} を加える\n--type-list | 使えるファイルの種類の一覧を表示する\n--block-buffered | 出力をまとめて書き出す\n--line-buffered | 1 行ごとに、すぐ出力する\n-b --byte-offset | 行の始まりがファイルの何バイト目かも表示する\n--color =いつ{auto:画面に出すときだけ;always:いつも;never:付けない;ansi:いつも（ANSI の記号で）} | 色を付けるのを {v} にする\n--colors =ルール | 使う色を {v} にする\n--column | 何文字目かも表示する\n--context-separator =文字 | 離れた行の間に {v} を入れる\n--heading | ファイルの名前をグループの上に 1 回だけ出す\n--no-heading | ファイルの名前を行ごとに出す\n--include-zero | -c のとき、0 件のファイルも出す\n-N --no-line-number | 行の番号を出さない\n-M --max-columns =バイト数:num | {v} バイトより長い行を出さない\n--max-columns-preview | -M で出さない行も始めの部分だけを出す\n-0 --null | ファイルの名前のあとを改行などの代わりにヌル文字にする\n--passthru | 合わない行もすべて出す\n-p --pretty | 色、ファイルの見出し、行の番号を付けて出す\n-q --quiet | 何も表示しない（見つかったかは終了コードで分かる）\n--sort =基準{none:並べ替えない;path:名前の順;modified:更新した順;accessed:読んだ順;created:作った順} | {v}に並べる\n--sortr =基準{none:並べ替えない;path:名前の逆順;modified:更新が新しい順;accessed:読んだのが新しい順;created:作ったのが新しい順} | {v}に並べる\n--trim | 行の始まりの空白を除いて出す\n--vimgrep | 1 つ見つかるごとに 1 行で、行と文字の番号も付けて出す\n-H --with-filename | ファイルの名前を付ける\n-I --no-filename | ファイルの名前を付けない\n--count-matches | 行の数ではなく、合った所の数を出す\n--files-without-match | 合う行のないファイルの名前だけを出す\n--json | 結果を JSON で出す\n--debug | 動きの詳しい記録も表示する\n--no-messages | ファイルを開けないなどのエラーを出さない\n--stats | 探した数や、かかった時間も出す\n--no-config | 設定ファイルを読まない', say: (x) => { const other = x.has('-e', '-f'); const pat = x.has('-e') ? x.val('-e') : x.has('-f') ? `${x.val('-f')} に書いたパターン` : x.arg(0); const places = other ? x.args : x.args.slice(1); if (x.has('--type-list')) return '使えるファイルの種類の一覧を表示する'; if (x.has('--files')) return `${x.args.length ? `${x.join(x.args)} の中で、` : ''}探す対象になるファイルの一覧を表示する`; return pat ? `${places.length ? x.join(places) : x.stdin ? '受け取ったもの' : '今いるディレクトリの中のファイル'} ${x.has('-q') ? 'に' : 'から'}、${pat} に合${x.has('-v') ? 'わない' : 'う'}${x.has('-q') ? '行があるかを調べる（何も表示しない）' : `${x.has('-l') ? '行があるファイルの名前' : x.has('--files-without-match') ? '行がないファイルの名前' : x.has('-c') ? '行の数' : x.has('--count-matches') ? '所の数' : x.has('-o') ? '部分' : '行'}を${x.has('-l', '-c', '-o', '--files-without-match', '--count-matches') ? '' : '探して'}${x.has('--json') ? ' JSON で' : ''}表示する`}` : null; } });
  add('fd fdfind', { cat: 'find', noman: true, nestAfter: ['-x', '-X'], nestNote: '見つけたものの名前は {} の所に入る（書かないと、最後に付く）', sum: '名前からファイルを速く探す（find より書き方が短い）', args: 'パターン:pattern? 場所:path*', opts: '* -t --type =種類{f:ファイル;d:ディレクトリ;l:シンボリックリンク;x:実行できるファイル;e:空のもの} | {v}だけを探す\n* -e --extension =拡張子 | 拡張子が {v} のものだけを探す\n* -H --hidden | 隠しファイルも探す\n* -I --no-ignore | .gitignore などの設定を使わない\n* -d --max-depth =深さ:num | {v} 段の深さまで探す\n-E --exclude =パターン:pattern | {v} に合うものを除く\n-g --glob | パターンを正規表現ではなく、* などの書き方として扱う\n-a --absolute-path | / から始まる場所で表示する\n-x --exec | 見つけたもの 1 つごとに、このあとに書いたコマンドを実行する\n-X --exec-batch | 見つけたものをまとめて渡して、このあとに書いたコマンドを 1 回だけ実行する\n-l --list-details | ls -l の形式で表示する\n-u --unrestricted | 隠しファイルと、.gitignore に書いてあるものも探す\n--no-ignore-vcs | .gitignore に書いてあるものも探す\n--no-ignore-parent | 上のディレクトリの .gitignore などを見ない\n--no-require-git | git のリポジトリの外でも .gitignore に従う\n-s --case-sensitive | 大文字と小文字を区別する\n-i --ignore-case | 大文字と小文字を区別しない\n--regex | パターンを正規表現として扱う（既定）\n-F --fixed-strings | パターンを記号もそのままの文字として扱う\n--and =パターン:pattern | {v} にも合うものだけにする\n-L --follow | シンボリックリンクの先もたどる\n-p --full-path | 名前だけでなく、場所も含めてパターンと比べる\n-0 --print0 | 改行の代わりにヌル文字で区切って出す（xargs -0 と組み合わせる）\n--max-results =件数:num | {v} 件見つけたら終わる\n-1 | 1 件見つけたら終わる\n-q --quiet | 何も表示しない（見つかったかは終了コードで分かる）\n--show-errors | 読めないディレクトリなどのエラーも出す\n--strip-cwd-prefix | 名前の前に ./ を付けない\n--one-file-system --mount --xdev | 別のファイルシステムには入らない\n--min-depth =段数:num | {v} 段より浅いものを出さない\n--exact-depth =段数:num | ちょうど {v} 段の深さのものだけを出す\n--prune | 見つけたディレクトリの中は調べない\n--ignore-file =ファイル:path | 探さないものの一覧を {v} から読む（.gitignore と同じ書き方）\n-c --color =いつ{auto:画面に出すときだけ;always:いつも;never:付けない} | 色を付けるのを {v} にする\n-j --threads =数:num | {v} 個を並べて動かす\n-S --size =大きさ | 大きさが {v} のもの（+10k は 10 キロバイト以上、-1M は 1 メガバイト以下）\n--changed-within --newer --change-newer-than =時間か日付 | {v} よりあとに更新したもの（2h や 1d、2026-01-01 のように書く）\n--changed-before --older --change-older-than =時間か日付 | {v} より前に更新したもの（2w や 2026-01-01 のように書く）\n-o --owner =ユーザー | 所有者が {v} のもの（ユーザー:グループ とも書ける）\n--base-directory =場所:path | {v} に移ってから探す\n--search-path =場所:path | {v} の中を探す\n--path-separator =文字 | パスの区切りを {v} にして出す\n--batch-size =数:num | -X のとき、1 回に渡すものを {v} 個までにする', say: (x) => { const kind = { f: 'ファイル', d: 'ディレクトリ', l: 'シンボリックリンク', x: '実行できるファイル', e: '空のもの' }[x.raw('-t')] || 'ファイルやディレクトリ'; const cond = [x.args.length && `名前が ${x.arg(0)} に合う`, x.has('-e') && `拡張子が ${x.val('-e')} の`, x.has('-S') && `大きさが ${x.val('-S')} の`, x.has('--changed-within') && `${x.val('--changed-within')} よりあとに更新した`, x.has('--changed-before') && `${x.val('--changed-before')} より前に更新した`, x.has('-o') && `所有者が ${x.val('-o')} の`].filter(Boolean).join('、'); return `${x.args.length > 1 ? x.join(x.args.slice(1)) : '今いるディレクトリ'} の中から、${cond}${kind}を探す${x.nested ? (x.has('-X') ? '。見つけたものをまとめて渡して、次のコマンドを実行する' : '。見つけたもの 1 つごとに、次のコマンドを実行する') : ''}`; } });
  add('zless zmore', { cat: 'view', noman: true, sum: 'gzip で圧縮したファイルの中身を、展開せずに 1 画面ずつ表示する', given: ['gzip で圧縮した {*} の中身を、展開せずに 1 画面ずつ表示する'], args: 'ファイル:path+', opts: '' });
  add('bzcat', { cat: 'view', noman: true, sum: 'bzip2 で圧縮したファイルの中身を展開して出力する', given: ['bzip2 で圧縮した {*} の中身を、展開して出力する'], args: 'ファイル:path*', opts: '' });
  add('xzcat', { cat: 'view', noman: true, sum: 'xz で圧縮したファイルの中身を展開して出力する', given: ['xz で圧縮した {*} の中身を、展開して出力する'], args: 'ファイル:path*', opts: '' });
  add('7z 7za', { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    // -sae、-saa、-sas は、名前の付け方を選ぶ 1 つのオプションで、2 つ書くとエラーになる（7-Zip 23.01 で確かめた）
    const two = info.items.filter((/** @type {any} */ i) => i.word && /^-sa[aes]$/i.test(i.word.value)).map((/** @type {any} */ i) => C(i.word.text));
    return two.length > 1 ? `${two[0]} と ${two[1]} は、どちらか 1 つしか書けないので、エラーになり、何もしない` : '';
  }, each: (v, C, k) => (k ? null : { a: 'アーカイブに加える（add）', x: 'ディレクトリの形のまま取り出す（extract）', e: 'ディレクトリに分けずに取り出す', l: '中身の一覧を表示する（list）', t: '壊れていないかを調べる（test）', u: '新しいものに替える（update）', d: 'アーカイブの中から消す（delete）' }[v] || null), cat: 'archive', noman: true, sum: '7z や zip などのアーカイブを作る。または、展開する', args: '操作 アーカイブ:path 入れるもの:path*', style: 'long', glued: ['-o', '-p', '-mx=', '-t'], opts: '* -o =場所:path | {v} の中に展開する（間を空けずに書く）\n* -p [=パスワード] | パスワード {v} を使う（間を空けずに書く）\n* -y | すべての確認に「はい」と答える\n-r | ディレクトリの中も、すべて含める\n-mx= =強さ | 圧縮の強さを {v} にする（0 から 9）\n* -t =形式{7z;zip;tar;gzip;bzip2;xz;wim} | アーカイブを {v} の形式として扱う（間を空けずに書く）\n-sae | アーカイブの名前を、書いたとおりに使う（名前に . がなくても、.7z などを付けない）\n-saa | 名前に . があっても、.7z などを付ける', say: (x) => {
    // 名前に . がなければ、作るときや中身を変えるときに、形式に合う .7z などを付ける
    const type = x.has('-t') ? x.val('-t').replace(/[\u0001\u0002]/g, '') : '7z';
    const end = /** @type {Record<string, string>} */ ({ '7z': '7z', zip: 'zip', tar: 'tar', wim: 'wim', gzip: 'gz', bzip2: 'bz2', xz: 'xz' })[type];
    const file = (/^[aud]$/.test(x.rawArg(0)) && end && !x.has('-sae') ? root.CommandDict.zipName(x.arg(1), end, x.has('-saa')) : x.arg(1)) || 'アーカイブ';
    const rest = x.args.slice(2);
    const to = x.has('-o') ? `${x.val('-o')} の中に` : '';
    const flat = type === 'tar' || !x.has('-t') && /\.tar\u0002?$/.test(file);
    return { a: `${rest.length ? x.join(rest) : '今いるディレクトリの中身'} を ${file} に${flat ? 'まとめる（圧縮はしない）' : 'まとめて圧縮する'}`, x: `${file} の中身をディレクトリの形のまま${to}展開する`, e: `${file} の中身をディレクトリに分けずに${to}展開する`, l: `${file} の中身の一覧を表示する`, t: `${file} が壊れていないかを調べる`, u: `${file} の中身を新しいものに替える`, d: `${file} の中から ${x.join(rest)} を消す` }[x.rawArg(0)] || null;
  } });
  add('cpio', { cat: 'archive', say: (x) => { const file = ['-F', '-I'].find((k) => x.has(k)); const from = file ? `アーカイブ ${x.val(file)} ` : `${x.input}受け取ったアーカイブ`; const to = ['-O', '-F'].find((k) => x.has(k)); return x.has('-t') ? `${from}の中身の一覧を表示する` : x.has('-i') ? (x.has('--only-verify-crc') ? `${from}が壊れていないかだけを調べる` : x.has('--to-stdout') ? `${from}の中のファイルの中身を、そのまま出力する` : `${from}から、ファイルを取り出す`) : x.has('-o') ? `受け取った名前のファイルを 1 つのアーカイブに${to ? `まとめて ${x.val(to)} に${x.has('-A') ? '加える' : '書き込む'}` : 'まとめて出力する'}` : x.has('-p') && x.args.length ? `受け取った名前のファイルを、${x.arg(0)} の中にコピーする` : null; }, sum: 'ファイルの一覧を受け取って、アーカイブを作る。または、取り出す', args: 'パターン:pattern*', opts: '* -i --extract | アーカイブから取り出す\n* -o --create | アーカイブを作る\n* -t --list | 取り出さずに、中身の一覧を表示する\n* -d --make-directories | 必要なディレクトリも作る\n* -v --verbose | 名前を表示する\n-p --pass-through | アーカイブを作らずに、別のディレクトリにコピーする\n-m --preserve-modification-time | 更新日時を引き継ぐ\n-u --unconditional | 新しいファイルがあっても上書きする\n-H --format =形式 | 形を {v} にする\n-0 --null | ファイルの名前の一覧を改行の代わりにヌル文字の区切りで読む（find -print0 と組み合わせる）\n-a --reset-access-time | 読んだあと、最後に読んだ日時を元に戻す\n-A --append | もうあるアーカイブに加える\n-B | 5120 バイトずつ読み書きする\n--block-size =数:num | {v} × 512 バイトずつ読み書きする\n-c | 古い、文字だけの形式を使う\n-C --io-size =バイト数:num | {v} バイトずつ読み書きする\n-E --pattern-file =ファイル:path | 取り出すファイルの名前のパターンを {v} から読む\n-f --nonmatching | パターンに合わないファイルだけを取り出す\n-F --file =ファイル:path | アーカイブとして {v} を使う\n-I =ファイル:path | アーカイブを {v} から読む\n-O =ファイル:path | アーカイブを {v} に書き込む\n--force-local | 名前に : があっても、このマシンのファイルとして扱う\n-l --link | できるときは、コピーする代わりにハードリンクを作る\n-L --dereference | シンボリックリンクの先のファイルをコピーする\n-n --numeric-uid-gid | 所有者とグループを番号で表示する\n--no-absolute-filenames | / で始まる名前のファイルも今いるディレクトリの中に取り出す\n--no-preserve-owner | 所有者を元のままにしない\n--only-verify-crc | 取り出さずに、中身が壊れていないかだけを調べる\n--quiet | コピーした量を表示しない\n-r --rename | 1 つずつ聞きながら、名前を変えて取り出す\n-R --owner =所有者 | 所有者を {v} にする（ユーザー:グループ とも書ける）\n--sparse | 0 だけの部分を、ディスクを使わない穴として書く\n--to-stdout | ファイルを作らずに、中身を標準出力に出す\n-V --dot | 1 つ処理するごとに . を表示する' });
})(typeof window !== 'undefined' ? window : globalThis);
