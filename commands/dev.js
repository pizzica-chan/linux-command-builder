/* 開発で使うコマンドと、シェルの機能。書き方は base.js を参照 */
(function (root) {
  'use strict';
  const { add } = root.CommandDict;

  // ---------- git ----------

  const FILES = 'ファイル:path*';
  // git push の、送るブランチの書き方。a:b は手元の a をリモートの b に送り、:b は消す。+ を付けると -f と同じになる
  // git blame -L の範囲
  /** @param {string} v @param {(v: string) => string} code */
  const lineRange = (v, code) => {
    const m = /^(\d+)?(?:(,)([+-]?)(\d+)?)?$/.exec(v);
    if (/^:/.test(v)) return `関数 ${code(v.slice(1))} の範囲`;
    if (!v || !m) return ` ${code(v)} の範囲`;
    const from = `${m[1] || 1} 行目`;
    return ` ${m[3] === '+' ? `${from}から ${m[4]} 行` : m[3] === '-' ? `${from}までの ${m[4]} 行` : m[4] ? `${from}から ${m[4]} 行目まで` : `${from}から最後まで`}`;
  };
  const pushRefs = (x) => {
    const to = x.arg(0) || 'リモート';
    if (x.has('--mirror')) return `手元のブランチとタグをすべて、そのままの形で${to} に送る（手元にないものは、${to} から消える）`;
    if (x.args.length < 2 && x.has('--all', '--tags')) return `手元の${[x.has('--all') && 'ブランチ', x.has('--tags') && 'タグ'].filter(Boolean).join('と')}をすべて${to} に送る`;
    const list = x.args.slice(1).map((t, k) => ({ t, m: /^(\+?)([^:]*)(?::(.*))?$/.exec(x.rawArg(k + 1) || '') || [] }));
    const gone = list.filter((v) => v.m[3] && !v.m[2]);
    const sent = list.filter((v) => !gone.includes(v));
    const name = (v) => (v.m[3] && v.m[2] ? `${x.code(v.m[2])}（送り先では ${x.code(v.m[3])}）` : v.m[1] ? x.code(v.m[2]) : v.t);
    const plus = sent.filter((v) => v.m[1] && v.m[2]);
    return [gone.length && `${to} のブランチ ${x.join(gone.map((v) => x.code(v.m[3])))} を消す`, (sent.length || !gone.length) && `手元の${sent.length ? ` ${x.join(sent.map(name))} ` : 'コミット'}${x.has('--tags') ? 'と、すべてのタグ' : ''}を${to} に送る${plus.length ? '（+ を付けたものは、リモートの履歴を手元のもので置き換える）' : ''}`].filter(Boolean).join('。');
  };
  // 変更の中身を表示するコマンド（diff、log、show など）に共通のオプション
  const DIFF_OPTS = `
    -p -u --patch | 変更の中身を表示する
    -s --no-patch | 変更の中身を表示しない
    -U --unified =行数:num | 前後 {v} 行も表示する
    -W --function-context | 変わった所のある関数の全体を表示する
    --stat [=幅] | 変えたファイルと行数を表示する
    --numstat | 増えた行数と減った行数を、ほかのプログラムで読みやすい形で表示する
    --shortstat | 全体の行数のまとめだけを表示する
    --compact-summary | --stat に、ファイルを作ったか消したかなども付ける
    --summary | 作ったファイルや名前を変えたファイルの、まとめを表示する
    --patch-with-stat | 変えたファイルと行数に続けて、変更の中身も表示する
    -X --dirstat [=方式] | ディレクトリごとの、変更の割合を表示する
    --raw | 変えたファイルを、番号と印を付けた形で表示する
    --name-only | 変えたファイルの名前だけを表示する
    --name-status | 変えたファイルの名前と、変え方だけを表示する
    --diff-filter =印 | 変え方が {v}（A は追加、D は削除、M は変更、R は名前の変更）のファイルだけに絞る
    -M --find-renames [=割合] | 名前を変えたファイルを見つける（{v} 以上似ていれば、名前を変えたとみなす）
    -C --find-copies [=割合] | コピーして作ったファイルも見つける（{v} 以上似ていれば、コピーしたとみなす）
    --find-copies-harder | 変えていないファイルも含めて、コピー元を探す
    --no-renames | 名前を変えたファイルを、消して作ったものとして表示する
    -B --break-rewrites [=割合] | ほとんど書き直したファイルを、消して作ったものとして表示する
    -D --irreversible-delete | 消したファイルの中身を表示しない
    -w --ignore-all-space | 空白の違いを無視する
    -b --ignore-space-change | 空白の数の違いを無視する
    --ignore-space-at-eol | 行末の空白の違いを無視する
    --ignore-cr-at-eol | 行末の CR（Windows の改行）の違いを無視する
    --ignore-blank-lines | 空行だけの変更を無視する
    -I --ignore-matching-lines =パターン:pattern | すべての行が {v} に合う変更を無視する
    --word-diff [=形式] | 行ではなく、語ごとの違いを表示する
    --word-diff-regex =正規表現:pattern | {v} に合うものを 1 つの語とみなす
    --color-words [=正規表現] | 語ごとの違いを色で表示する
    --color [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 色を付ける
    --no-color | 色を付けない
    --color-moved [=方式] | 移しただけの行を、別の色で表示する
    --color-moved-ws =扱い | 移した行を探すときの、空白の違いの扱いを {v} にする
    --ws-error-highlight =範囲 | 余分な空白に色を付ける所を {v} にする
    --patience | 目印になる行をそろえる方式で比べる（読みやすくなることがある）
    --histogram | 目印になる行をそろえる方式を、広げた方式で比べる
    --minimal | 時間をかけて、違いをいちばん小さくする
    --indent-heuristic | 変更のまとまりの区切りを、字下げに合わせて読みやすい所にする（書かなくても同じ）
    --no-indent-heuristic | 変更のまとまりの区切りを、字下げに合わせて動かさない
    --diff-algorithm =方式 | 比べる方式を {v} にする（myers、patience、histogram など）
    --anchored =文字 | {v} で始まる行を、動かさずにそろえて比べる
    --relative [=場所:path] | 今いるディレクトリ（または {v}）の中だけを対象にし、そこからの名前で表示する
    -a --text | 文字でないファイルも文字として扱う
    --binary | 文字でないファイルの変更も、当てられる形で表示する
    -R | 比べる向きを逆にする
    -z | 名前を、改行の代わりにヌル文字で区切る
    --full-index | 中身の番号を省略せずに表示する
    --abbrev [=長さ:num] | 番号を {v} 文字に短くする
    --no-prefix | ファイル名の前の a/ と b/ を付けない
    --src-prefix =文字 | 変える前のファイル名の前に、a/ の代わりに {v} を付ける
    --dst-prefix =文字 | 変えたあとのファイル名の前に、b/ の代わりに {v} を付ける
    --line-prefix =文字 | すべての行の前に {v} を付ける
    --inter-hunk-context =行数:num | 離れた変更も、間が {v} 行までならつなげて表示する
    --check | 衝突の目印（<<<<<<< など）や行末の空白が残っていないかを調べる
    --exit-code | 違いがあれば、終了コードを 1 にする
    --output =ファイル:path | 結果を {v} に書き込む
    --ext-diff | 設定した外のプログラムで比べる
    --no-ext-diff | 設定した外のプログラムを使わない
    --textconv | 文字に直す設定を使って比べる
    --no-textconv | 文字に直す設定を使わない
    --submodule [=形式] | サブモジュールの変更を {v} の形式で表示する（log、diff など）
    --ignore-submodules [=範囲] | サブモジュールの変更を無視する
    -O =ファイル:path | ファイルを、{v} に書いた順に並べる
    --find-object =番号 | 中身の番号が {v} のものに関わる変更だけを表示する
    --pickaxe-regex | -S の文字を、正規表現として扱う
    --pickaxe-all | -S や -G に合うとき、同じコミットのほかのファイルの変更も表示する
    -l =数:num | 名前を変えたファイルを探すのは、ファイルが {v} 個までのときだけにする
  `;
  // 履歴をたどるコマンド（log、rev-list など）に共通のオプション
  const WALK_OPTS = `
    --all | すべてのブランチのコミットを含める
    --branches [=パターン] | {v} に合うブランチのコミットを含める（書かないと、すべてのブランチ）
    --tags [=パターン] | {v} に合うタグのコミットを含める（書かないと、すべてのタグ）
    --remotes [=パターン] | {v} に合うリモートのブランチのコミットを含める（書かないと、すべてのリモートのブランチ）
    --glob =パターン | 名前が {v} に合うブランチやタグのコミットを含める
    --exclude =パターン | 続けて書く --all などから、{v} に合うものを除く
    --not | このあとに書くコミットからたどれるものを除く
    --first-parent | マージのコミットでは、最初の親だけをたどる
    --skip =数:num | はじめの {v} 件を飛ばす
    --merges | マージのコミットだけに絞る
    --no-merges | マージのコミットを除く
    --author =名前:pattern | 作者が {v} に合うものだけに絞る
    --grep =パターン:pattern | 説明が {v} に合うものだけに絞る
    --since --after =日時 | {v} より新しいものだけに絞る
    --until --before =日時 | {v} より古いものだけに絞る
    --committer =名前:pattern | コミットした人が {v} に合うものだけを表示する
    -i --regexp-ignore-case | 探すとき、大文字と小文字を区別しない
    -E --extended-regexp | 探すパターンを、拡張正規表現として扱う
    -F --fixed-strings | 探すパターンを、普通の文字として扱う
    -P --perl-regexp | 探すパターンを、Perl の正規表現として扱う
    --all-match | いくつも書いた --grep の、すべてに合うものだけを表示する
    --invert-grep | --grep に合わないものを表示する
    --min-parents =数:num | 親が {v} 個以上のコミットだけを表示する
    --max-parents =数:num | 親が {v} 個以下のコミットだけを表示する
    --left-right | どちらの側のコミットかを印で示す
    --left-only | A...B の、左の側のコミットだけを表示する
    --right-only | A...B の、右の側のコミットだけを表示する
    --cherry-pick | 反対の側に同じ変更があるコミットを除く
    --cherry-mark | 反対の側に同じ変更があるコミットに印を付ける
    --cherry | 相手の側にまだない、自分の側のコミットに印を付けて表示する
    --boundary | 範囲の境目のコミットも表示する
    --ancestry-path [=コミット] | 範囲の両端をつなぐ道の上にあるコミットだけを表示する
    --simplify-by-decoration | ブランチやタグの付いたコミットだけを表示する
    --full-history | ファイルの履歴を、枝分かれを省かずに表示する
    --no-walk [=順] | 親をたどらず、指定したコミットだけを表示する
    --topo-order | 枝分かれが混ざらない順に表示する
    --date-order | 日時の新しい順に表示する（親は必ずあとになる）
    --author-date-order | 作った日時の新しい順に表示する（親は必ずあとになる）
    --parents | 親のコミットの番号も表示する
    --children | 子のコミットの番号も表示する
    --reflog | 位置が変わった記録にあるコミットも含める
    --stdin | 対象を標準入力からも読む
    --quiet -q | 変更の中身を表示しない
  `;
  // コミットを表示するコマンド（log、show など）に共通のオプション
  const LOG_OPTS = `
    -g --walk-reflogs | コミットのつながりではなく、位置が変わった記録をたどる
    --no-decorate | ブランチやタグの名前を表示しない
    --decorate [=形式] | ブランチやタグの名前も表示する
    --decorate-refs =パターン | {v} に合う名前だけを付ける
    --decorate-refs-exclude =パターン | {v} に合う名前を付けない
    --source | どのブランチからたどったかも表示する
    --pretty [=形式] | {v} の形式で表示する
    --format =形式 | {v} の形式で表示する
    --date =形式 | 日時を {v} の形式で表示する
    --relative-date | 日時を「2 日前」のような形で表示する
    --oneline | 1 件を 1 行で表示する
    --no-abbrev-commit | コミットの番号を省略せずに表示する
    --show-signature | 電子署名が正しいかも表示する
    --notes [=名前] | コミットのメモも表示する
    --no-notes | コミットのメモを表示しない
    --encoding =文字コード | 説明を {v} で出力する
    --no-mailmap | 名前の対応表（mailmap）を使わない
    --mailmap --use-mailmap | 名前の対応表（mailmap）を使って、名前を直す
    -m | マージのコミットでも、それぞれの親との違いを表示する
    -c | マージのコミットで、すべての親との違いをまとめて表示する
    --cc | -c と同じにまとめ、どれかの親と同じ部分は省く
    --diff-merges =方式 | マージのコミットの違いの出し方を {v} にする
    -L =範囲 | {v} の行の履歴だけを表示する
  `;
  // 共通のオプションを、自分のところに書いたもののあとに足す。同じ名前があれば、自分のところの説明を使う
  /** @param {string} own @param {...string} shared @returns {string} */
  const withShared = (own, ...shared) => {
    const names = (/** @type {string} */ line) => line.split(' | ')[0].replace(/^\s*\*?\s*/, '').split(' ').filter((w) => /^-/.test(w));
    const lines = own.split('\n');
    const have = new Set(lines.flatMap(names));
    for (const line of shared.join('\n').split('\n')) {
      const all = names(line);
      const rest = all.filter((w) => !have.has(w));
      if (!rest.length) continue;
      rest.forEach((w) => have.add(w));
      lines.push(rest.length === all.length ? line : line.replace(all.join(' '), rest.join(' ')));
    }
    return lines.join('\n');
  };
  // git switch と git checkout で、一緒に書けないもの（git 2.43 で確かめた）
  const switchFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const find = (/** @type {string} */ n) => info.opts.find((/** @type {any} */ o) => o.name === n || o.opt.names.includes(n));
    const had = (/** @type {string[]} */ ...list) => list.map(find).filter(Boolean).map((/** @type {any} */ o) => C(o.name));
    const file = info.sub.name === 'checkout';
    const stop = 'エラーになり、切り替えない';
    const both = (/** @type {string[]} */ list) => `${list.join(' と ')} は、一緒に書けないので、${stop}`;
    const makers = file ? ['-b', '-B', '--orphan'] : ['-c', '-C', '--orphan'];
    const make = had(...makers);
    const eaten = makers.map(find).find((/** @type {any} */ o) => o && /^-./.test(o.value || ''));
    if (eaten) return `${C(eaten.name)} のすぐあとの ${C(eaten.value)} が、ブランチの名前として読まれるので、${stop}`;
    const own = info.operands;
    // 変数は、空かもしれず、いくつになるかも分からないので、数えない
    const sure = (/** @type {any[]} */ l) => l.filter((o) => !o.word.dynamic);
    const why = () => {
      const bad = info.opts.find((/** @type {any} */ o) => o.value && !(o.valueWord && o.valueWord.dynamic) && (o.opt.names.includes('--conflict') ? !/^(?:merge|diff3|zdiff3)$/.test(o.value) : o.opt.names.includes('--track') && !/^(?:direct|inherit)$/.test(o.value)));
      if (bad) return `${C(bad.name)} の値に ${C(bad.value)} は書けないので、${stop}`;
      const detach = had('--detach'), force = had('-f'), merge = had('-m', '--conflict'), side = had('--ours', '--theirs'), track = had('-t', '--no-track'), one = had('-p');
      if (make.length > 1) return both(make);
      if (make.length && detach.length) return both([make[0], detach[0]]);
      if (find('--orphan') && track.length) return both([make[0], track[0]]);
      if (detach.length && track.length) return both([detach[0], track[0]]);
      if (force.length && merge.length) return both([force[0], merge[0]]);
      if (file) {
        // ファイルを戻すときだけのものと、ブランチを切り替えるときだけのもの
        const back = [...side, ...had('--overlay', '--no-overlay'), ...one];
        const move = [...make, ...detach, ...track, ...had('-l')];
        if (side.length && (force.length || merge.length)) return both([side[0], [...force, ...merge][0]]);
        if (one.length && (force.length || merge.length)) return both([one[0], [...force, ...merge][0]]);
        if (one.length && find('--overlay')) return both([one[0], C('--overlay')]);
        if (back.length && move.length) return both([move[0], back[0]]);
        const after = info.afterDash === null ? [] : own.slice(info.afterDash);
        const before = info.afterDash === null ? own : own.slice(0, info.afterDash);
        if (move.length && (sure(own).length > 1 || sure(after).length)) return make.length ? `ブランチを作るのと、ファイルを元に戻すのは、一緒にできないので、${stop}` : `${C((sure(after)[0] || sure(own)[1]).word.text)} が、元に戻すファイルとして読まれ、${move[0]} とは一緒に使えないので、エラーになり、何も変わらない`;
        if (back.length && !one.length && sure(before).length && info.afterDash !== null && !after.length) return `${back[0]} は、ブランチを切り替えるときには書けないので、${stop}`;
        if ((side.length || merge.length) && sure(before).length && sure(after).length) return `${[...side, ...merge][0]} は、${C(sure(before)[0].word.text)} のように、戻す元を書いたときには使えないので、エラーになり、何も変わらない`;
      }
      if (own.length === 1 && track.length && !make.length && !own[0].word.dynamic && !/^(?:refs\/)?(?:remotes\/)?[^/]+\/./.test(own[0].word.value)) return `${track[0]} には、${C('origin/a')} のように、リモートの名前から書いたブランチが必要なので、${stop}`;
      if (file) return '';
      if (sure(own).length && find('--orphan')) return `${C('--orphan')} には、元にするものを書けないので、${stop}`;
      return sure(own).length > 1 ? `${make.length ? '元にするもの' : '切り替える先'}を 2 つ以上書いているので、${stop}` : '';
    };
    const text = why();
    const blank = text && makers.map(find).find((/** @type {any} */ o) => o && o.missing);
    return blank ? `${C(blank.name)} に、ブランチの名前を書いていないので、${stop}` : text;
  };
  // git switch と git checkout の、-d と -t の文
  const moveSay = (/** @type {any} */ x) => {
    if (x.has('--detach')) return x.args.length ? `${x.arg(0)} のコミットそのものに切り替える（ブランチからは離れる）` : '今のコミットのまま、ブランチから離れる';
    if (!x.has('-t', '--no-track') || x.args.length !== 1) return null;
    const name = (/^(?:refs\/)?(?:remotes\/)?[^/$`]+\/([^$`]+)$/.exec(x.rawArg(0)) || [])[1];
    return `リモートの ${x.arg(0)} から、${name ? `ブランチ ${x.code(name)}` : '同じ名前のブランチ'} を作って、切り替える`.replace('ブランチ を', 'ブランチを') + (x.has('--no-track') ? '（相手としては覚えない）' : '');
  };
  // ブランチではなく、ファイルだと分かる書き方
  const FILE_LIKE = /^\.{1,2}(?:\/|$)|[*]|\/$|\.(?:txt|md|js|ts|jsx|tsx|css|html|json|ya?ml|toml|xml|csv|py|rb|go|rs|java|c|h|cpp|cs|php|sh|sql|lock|conf|cfg|ini|log|svg|png|jpg)$/;
  const checkoutSay = (/** @type {any} */ x) => {
    if (x.has('--orphan')) return `履歴のない、新しいブランチ ${x.val('--orphan')} を${x.args.length ? `、${x.arg(0)} の中身から` : ''}作って、切り替える`;
    if (x.has('-b', '-B')) return `ブランチ ${x.val('-b') || x.val('-B')} を作って、切り替える${x.args.length ? `（${x.arg(0)} から作る）` : ''}`;
    const n = x.args.length;
    const dash = x.afterDash && x.afterDash.length === n && n > 0;
    const file = dash || FILE_LIKE.test(x.rawArg(0) || '');
    const side = x.order('--ours', '--theirs').pop();
    const pick = x.has('-p') ? '1 つずつ選んで、' : '';
    const unless = file ? '' : `。${x.arg(0)} がブランチの名前なら、エラーになる`;
    if (side && n) return `ファイル ${x.join(x.args)} を、${/^-(?:2|-ours)$/.test(side) ? '今の' : '相手の'}ブランチの側の中身にする（今の変更は捨てる${unless}）`;
    if (x.has('-m', '--conflict') && (n > 1 || file)) return `ファイル ${x.join(x.args)} を、ぶつかったときの状態に戻す（今の変更は捨てる${unless}）`;
    const move = moveSay(x);
    if (move) return move;
    if (dash) return pick ? `${x.join(x.args)} の変更を、1 つずつ選んで捨てる` : `${x.join(x.args)} の変更を捨てて、元に戻す`;
    if (n > 1 && !file) return `ファイル ${x.join(x.args.slice(1))} を、${pick}${x.arg(0)} の状態に戻す（今の変更は捨てる）`;
    if (file) return pick ? `${x.join(x.args)} の作業中の変更を、1 つずつ選んで捨てる` : `${x.join(x.args)} の作業中の変更を捨てて、元に戻す`;
    if (pick) return n ? `作業中のファイルを、${pick}${x.arg(0)} の状態に戻す（${x.arg(0)} がファイルの名前なら、その変更を 1 つずつ選んで捨てる）` : '作業中の変更を、1 つずつ選んで捨てる';
    return n ? `${x.arg(0)} に切り替える（ファイルの名前なら、その変更を捨てて元に戻す）` : null;
  };
  add('git', { also: '-C',
    cat: 'dev',
    sum: 'ファイルの変更を記録（コミット）し、前の状態に戻したり、ほかの人の変更と合わせたりする',
    modes: '--exec-path --html-path --man-path',
    style: 'posix',
    args: '',
    man: 'git',
    subMan: (name) => `git-${name}`,
    opts: `
      * -C =場所:path | {v} に移ってから実行する
      -c =設定 | この 1 回だけ、設定 {v} を使う
      -p --paginate | 結果を 1 画面ずつ表示する
      -P --no-pager | 結果を 1 画面ずつに分けない
      --git-dir =場所:path | .git の場所を {v} にする
      --exec-path [=場所:path] | git のプログラムが置いてある場所を表示する（{v} を書くと、その場所を使う）
      --html-path | HTML のマニュアルがある場所を表示する
      --man-path | マニュアルがある場所を表示する
      --work-tree =場所:path | 作業するファイルの場所を {v} にする
      --version -v | 版を表示する
    `,
    subs: {
      init: { sum: '今いるディレクトリ（または指定した場所）を、git で管理できるようにする', given: ['{1} を、git で管理できるようにする（なければ、ディレクトリも作る）'], args: '場所:path?', opts: '* -b --initial-branch =ブランチ | 最初のブランチの名前を {v} にする\n--bare | 作業するファイルを持たないリポジトリにする\n-q --quiet | 途中の知らせを表示しない\n--template =場所:path | {v} の中のファイルを、はじめの中身として使う\n--shared [=範囲] | ほかのユーザーも書き込めるようにする\n--separate-git-dir =場所:path | .git の中身を {v} に置く\n--object-format =方式 | 番号の計算の方式を {v} にする（sha1 か sha256）' },
      clone: { also: '-b --recurse-submodules --filter --sparse -n --mirror --bare', say: (x) => (x.args.length ? `リポジトリ ${x.arg(0)} を手元${x.args.length > 1 ? `の ${x.arg(1)} ` : ''}にコピーする${x.has('--depth') ? `（新しい ${x.val('--depth')} 件の履歴だけ）` : ''}` : null), sum: 'リポジトリを手元にまるごとコピーする', args: 'リポジトリ:url 場所:path?', opts: '* -b --branch =ブランチ | ブランチ {v} を取り出す\n* --depth =数:num | 新しい {v} 件の履歴だけを取る\n--recurse-submodules [=場所] | サブモジュールも取る（{v} だけ）\n--single-branch | 1 つのブランチの履歴だけを取る\n--bare | 作業するファイルを持たない形で作る\n--mirror | すべてのブランチやタグを、そのままの形で複製して作る（ミラー）\n-q --quiet | 途中の知らせを表示しない\n-o --origin =名前 | 元のリポジトリの呼び名を origin ではなく {v} にする\n-n --no-checkout | 履歴だけを取り、ファイルは取り出さない\n--filter =条件 | {v} に当てはまる中身を、必要になるまで取らない（blob:none なら、すべてのファイル）\n--sparse | いちばん上のファイルだけを取り出す（あとで sparse-checkout で増やす）\n--no-single-branch | 履歴を短くするときも、すべてのブランチを取る\n--no-tags | タグを取らない\n--shallow-since =日時 | {v} より新しい履歴だけを取る\n--shallow-exclude =ブランチ | {v} からたどれる履歴を取らない\n--shallow-submodules | サブモジュールの履歴は 1 件だけを取る\n--remote-submodules | サブモジュールを、取ってきた側の新しいコミットにする\n-j --jobs =数:num | サブモジュールを、同時に {v} 個ずつ取る\n-l --local | 同じマシンのリポジトリから、速い方法でコピーする\n--no-hardlinks | 同じマシンでも、実体を共有せずにコピーする\n-s --shared | 中身をコピーせず、元のリポジトリのものを使う（元を消すと壊れる）\n--reference =場所:path | {v} にあるリポジトリの中身を使って、取る量を減らす\n--reference-if-able =場所:path | {v} にリポジトリがあれば、その中身を使って、取る量を減らす\n--dissociate | --reference で使った中身も手元にコピーして、元に頼らないようにする\n-c --config =設定 | 作ったリポジトリに、設定 {v} を入れる\n--template =場所:path | {v} の中のファイルを、はじめの中身として使う\n--separate-git-dir =場所:path | .git の中身を {v} に置く\n-v --verbose | 途中でしていることも表示する\n--progress | 画面でなくても、進み具合を表示する\n-4 --ipv4 | IPv4 だけを使う\n-6 --ipv6 | IPv6 だけを使う' },
      status: { shortOptional: ['-u'], sum: '変更したファイルを、ステージしたもの（次のコミットに入るもの）と、まだのものに分けて表示する', args: FILES, say: (x) => (x.has('-s') ? '変更したファイルを、ステージしたもの（次のコミットに入るもの）と、まだのものが分かる短い形で表示する' : null), opts: '* -s --short | 短い形で表示する\n* -b --branch | -s のときも、ブランチの情報を表示する\n--ignored [=形式] | 無視しているファイルも表示する（{v} の形式で）\n--porcelain [=版] | ほかのプログラムで読みやすい形で表示する\n--long | 長い形で表示する（書かなくても同じ）\n-u --untracked-files [=方式]{no:表示しない;normal:ディレクトリはまとめて表示する;all:1 つずつ表示する} | まだ追跡していない（git add したことのない）ファイルの表示を「{v}」にする（書かないと、すべて 1 つずつ表示する）\n--show-stash | スタッシュに退避した変更の数も表示する\n-v --verbose | ステージした（git add した）変更の中身も表示する\n-z | 名前を、改行の代わりにヌル文字で区切る\n--ahead-behind | リモートのブランチとの差の数も表示する（書かなくても同じ）\n--no-ahead-behind | リモートのブランチとの差の数を数えない\n--no-renames | 名前を変えたファイルを、消して作ったものとして表示する\n--find-renames [=割合] | 名前を変えたファイルを見つける（{v} 以上似ていれば、名前を変えたとみなす）\n--column [=設定] | まだ追跡していない（git add したことのない）ファイルを、列に分けて並べる\n--ignore-submodules [=範囲] | サブモジュールの変更を無視する' },
      add: { say: (x) => (`${x.has('-A') && !x.args.length ? 'すべての変更' : x.args.length ? (x.args.length === 1 && x.rawArg(0) === '.' ? '今いるディレクトリの中の、すべての変更' : `${x.join(x.args)} の変更`) : x.has('-u') ? '管理しているファイルの変更' : '変更'}を${x.has('-p') ? '、1 つずつ選びながら' : ''}ステージする（次のコミットに入れる）`), sum: '変更をステージする（次のコミットに入れる）', args: FILES, opts: '* -A --all --no-ignore-removal | 変更、追加、削除のすべてを入れる\n* -p --patch | 変更を小さく分けて、入れるかを 1 つずつ選ぶ\n* -u --update | もう管理しているファイルの変更だけを入れる\n-f --force | 無視する設定のファイルも入れる\n-n --dry-run | 実際には入れず、入るものを表示する\n-N --intent-to-add | 中身は入れずに、あとで入れることだけを記録する\n-v --verbose | 入れたものを表示する\n-i --interactive | 一覧の画面で選びながら入れる\n-e --edit | 変更の中身をエディターで直してから入れる\n--renormalize | 改行の設定を当て直して、管理しているファイルを入れ直す\n--refresh | 中身は入れずに、ファイルの状態だけを調べ直す\n--ignore-errors | 入れられないファイルがあっても続ける\n--ignore-missing | --dry-run のとき、ないファイルも無視する設定に合うかを調べる\n--ignore-removal --no-all | 消したファイルは入れない\n--sparse | 取り出さない設定のファイルも入れる\n--chmod =実行{+x:できる;-x:できない} | 記録の上で、実行{v}ようにする\n--pathspec-from-file =ファイル:path | 対象の一覧を {v} から読む' },
      commit: { shortOptional: ['-u', '-S'], also: '--fixup --squash', sum: 'ステージした変更を 1 つの記録（コミット）にする', args: FILES, opts: `
        * -m --message =文 | コミットの説明を {v} にする
        * -a --all | もう管理しているファイルの変更を、すべて入れてからコミットする
        * --amend | 直前のコミットを作り直して置き換える
        * --no-edit | 説明を編集せずに、そのまま使う
        --allow-empty | 変更がなくてもコミットする
        -n --no-verify | コミットの前の検査（フック）を動かさない
        -v --verbose | 説明を編集する画面に、変更の中身も表示する
        -F --file =ファイル:path | 説明を {v} から読む
        -s --signoff | 説明の最後に、自分の署名の行を付ける
        -S --gpg-sign [=鍵] | 電子署名を付ける
        -C --reuse-message =コミット | 説明と作者をコミット {v} と同じにする
        --author =作者 | 作者を {v} にする
        --date =日時 | 作った日時を {v} にする
        --fixup =コミット | あとで {v} にまとめるためのコミットにする
        -q --quiet | 途中の知らせを表示しない
        -c --reedit-message =コミット | 説明と作者をコミット {v} からコピーし、説明を編集する
        --squash =コミット | あとで {v} にまとめるためのコミットにする（説明も残す）
        --reset-author | 作者と日時を、今の自分のものにする
        --trailer =項目 | 説明の最後に、{v} の行を足す
        -t --template =ファイル:path | 説明のひな形として {v} を使う
        -e --edit | 説明を編集する
        --cleanup =方式 | 説明の空行や # の行の扱いを {v} にする
        -i --include | 指定したファイルも入れてから、コミットする
        -o --only | 指定したファイルだけをコミットする
        -p --patch | コミットする変更を、1 つずつ選ぶ
        --interactive | 一覧の画面で選びながらコミットする
        --dry-run | 実際にはコミットせず、入るものを表示する
        --short | 実際にはコミットせず、入るものを短い形で表示する
        --porcelain | 実際にはコミットせず、入るものを、ほかのプログラムで読みやすい形で表示する
        --allow-empty-message | 説明が空でもコミットする
        --no-gpg-sign | 電子署名を付けない
        --no-post-rewrite | コミットを作り直したあとの処理（フック）を動かさない
        --status | 説明を編集する画面に、変更したファイルの一覧も出す
        --no-status | 説明を編集する画面に、変更したファイルの一覧を出さない
        -u --untracked-files [=方式]{no:表示しない;normal:ディレクトリはまとめて表示する;all:1 つずつ表示する} | まだ追跡していない（git add したことのない）ファイルの表示を「{v}」にする（書かないと、すべて 1 つずつ表示する）
      `, say: (x) => (x.has('--amend') ? `直前のコミットを作り直して置き換える${x.has('-m') ? `（説明は ${x.val('-m')}）` : x.has('--no-edit') ? '（説明はそのまま）' : ''}` : `${x.has('-a') ? '管理しているファイルの変更をすべて' : x.args.length ? (x.has('-i', '--include') ? `入れておいた変更と、${x.join(x.args)} の変更を` : `${x.join(x.args)} の変更だけを（git add したほかの変更は入れずに）`) : '入れておいた変更を'}、1 つの記録（コミット）にする${x.has('-m') ? `。説明は ${x.val('-m')}` : ''}`) },
      push: { vain: '--force-if-includes', idle: { '--force-if-includes': (/** @type {any} */ info) => !info.opts.some((/** @type {any} */ o) => o.key === '--force-with-lease' && !/:/.test(o.value || '')) }, also: '--follow-tags --no-verify --prune --atomic -o', sum: '手元のコミットをリモート（GitHub など）に送る', args: 'リモート? ブランチ*', opts: `
        * -u --set-upstream | 送ったブランチを次から省略したときの相手として覚える
        * -f --force | リモートの履歴を手元のもので置き換える（ほかの人のコミットが消えることがある）
        * --force-with-lease [=相手] | 自分が最後に見たときから、リモートが変わっていないときだけ置き換える
        * -d --delete | リモートのブランチを消す
        * --tags | すべてのタグも送る
        --all --branches | すべてのブランチを送る
        -n --dry-run | 実際には送らず、試すだけにする
        --follow-tags | 送るコミットに付いているタグも送る
        --no-verify | 送る前の検査（フック）を動かさない
        -q --quiet | 途中の知らせを表示しない
        --mirror | 手元のブランチやタグをすべて、そのままの形で送る（手元にないものはリモートから消える）
        --atomic | すべて送れるときだけ送り、1 つでも断られたら何も変えない
        --prune | 手元にないブランチを、リモートから消す
        --force-if-includes | リモートの新しいコミットを手元に取り込んであるときだけ、置き換える（--force-with-lease と一緒に使う）
        -o --push-option =値 | 相手のサーバーに {v} を伝える
        --signed [=方式] | 送ることに電子署名を付ける
        --recurse-submodules =方式 | サブモジュールの扱いを {v} にする（check、on-demand など）
        --no-recurse-submodules | サブモジュールを確かめずに送る
        --porcelain | ほかのプログラムで読みやすい形で表示する
        --progress | 画面でなくても、進み具合を表示する
        -v --verbose | 途中でしていることも表示する
        --repo =リポジトリ | 送り先を {v} にする
        --receive-pack --exec =プログラム:filter | 相手のマシンで動かすプログラムを {v} にする
        --thin | 相手にあるものとの違いだけを送る（書かなくても同じ）
        -4 --ipv4 | IPv4 だけを使う
        -6 --ipv6 | IPv6 だけを使う
      `, say: (x) => (x.has('-d') ? `${x.arg(0) || 'リモート'} のブランチ ${x.join(x.args.slice(1))} を消す` : `${pushRefs(x)}${x.has('-f') ? '（リモートの履歴を、手元のもので置き換える）' : x.has('--force-with-lease') ? `（自分が最後に見たときから変わっていな${x.has('--force-if-includes') && !/:/.test(x.raw('--force-with-lease') || '') ? 'くて、リモートの新しいコミットも手元に取り込んであれば' : 'ければ'}、リモートの履歴を手元のもので置き換える）` : ''}`) },
      pull: { also: '--no-ff --squash --autostash --no-commit --allow-unrelated-histories', say: (x) => { const from = x.args.length > 1 ? `${x.arg(0)} の ${x.join(x.args.slice(1))} の新しいコミット` : x.args.length ? `${x.arg(0)} の新しいコミット` : 'リモートの新しいコミット'; return x.has('-r') ? `${from}を取ってきて、手元のコミットをその後ろに付け直す` : `${from}を取ってきて、今のブランチに合わせる${x.has('--ff-only') ? '（そのまま進められるときだけ）' : ''}`; }, sum: 'リモートの新しいコミットを取ってきて、今のブランチに合わせる', args: 'リモート? ブランチ*', opts: '* -r --rebase [=方式] | 手元のコミットを、取ってきたものの後ろに付け直す\n* --ff-only | そのまま進められるときだけ合わせる\n--no-rebase | 付け直さずに、マージする\n--autostash | 作業中の変更をスタッシュに退避して、あとで戻す\n-p --prune | リモートで消えたブランチの記録を消す\n-q --quiet | 途中の知らせを表示しない\n--ff | そのまま進められるときは、マージのコミットを作らない（書かなくても同じ）\n--no-ff | いつも、マージしたことを示すコミットを作る\n--squash | 変更を 1 つにまとめる（コミットは自分でする）\n--commit | 合わせた結果をコミットする（書かなくても同じ）\n--no-commit | 合わせたあとで、コミットせずに止まる\n-e --edit | マージのコミットの説明を編集する\n--no-edit | 説明を編集しない\n--stat | 変えたファイルと行数を表示する\n-n --no-stat | 変えたファイルと行数を表示しない\n--signoff | マージのコミットの説明に、自分の署名の行を付ける\n--no-verify | マージの前の検査（フック）を動かさない\n-S --gpg-sign [=鍵] | マージのコミットに電子署名を付ける\n-s --strategy =方式 | マージの方式を {v} にする\n-X --strategy-option =方式 | ぶつかったときの扱いを {v} にする（ours、theirs など）\n--allow-unrelated-histories | 共通の祖先のない履歴どうしでもマージする\n--no-autostash | 作業中の変更を退避しない\n--all | すべてのリモートから取る\n-a --append | 取ってきたものの記録（FETCH_HEAD）に書き足す\n-f --force | 手元のブランチを上書きすることを許す\n-t --tags | すべてのタグも取る\n--no-tags | タグを取らない\n-j --jobs =数:num | 同時に {v} 個ずつ取る\n--dry-run | 実際には変えずに、することだけを表示する\n-k --keep | 取ってきたパックファイル（コミットなどをまとめて圧縮したもの）を残す\n--depth =数:num | 新しい {v} 件の履歴だけを取る\n--deepen =数:num | 取る履歴を、今より {v} 件増やす\n--unshallow | 一部だけ取っていた履歴をすべて取る\n--recurse-submodules [=方式] | サブモジュールも取ってきて、そろえる\n--set-upstream | 取ってきた相手を、次から省略したときの相手として覚える\n--verify-signatures | 電子署名の正しいコミットだけをマージする\n-v --verbose | 途中でしていることも表示する\n--progress | 画面でなくても、進み具合を表示する\n-4 --ipv4 | IPv4 だけを使う\n-6 --ipv6 | IPv6 だけを使う' },
      fetch: { say: (x) => `${x.has('--all') ? 'すべてのリモート' : x.args.length ? x.arg(0) : 'リモート'}${x.args.length || !x.has('--all') ? '' : ''} の${x.args.length > 1 ? ` ${x.join(x.args.slice(1))} の` : ''}新しいコミット${x.has('-t') ? 'とタグ' : ''}を取ってくる（今のブランチは変えない）${x.has('-p') ? '。リモートで消えたブランチの記録も消す' : ''}`, sum: 'リモートの新しいコミットを取ってくる（今のブランチは変えない）', args: 'リモート? ブランチ*', opts: '* -p --prune | リモートで消えたブランチの記録を消す\n* --all | すべてのリモートから取る\n* -t --tags | すべてのタグも取る\n--depth =数:num | 新しい {v} 件の履歴だけを取る\n--unshallow | 一部だけ取っていた履歴をすべて取る\n-f --force | 手元のブランチを上書きすることを許す\n-n --no-tags | タグを取らない\n-P --prune-tags | リモートで消えたタグも、手元から消す\n-a --append | 取ってきたものの記録（FETCH_HEAD）に書き足す\n--atomic | すべて取り込めるときだけ、手元の記録を変える\n-m --multiple | リモートをいくつも並べて指定する\n-j --jobs =数:num | 同時に {v} 個ずつ取る\n--recurse-submodules [=方式] | サブモジュールの新しいコミットも取る\n--no-recurse-submodules | サブモジュールは取らない\n--dry-run | 実際には変えずに、することだけを表示する\n--porcelain | ほかのプログラムで読みやすい形で表示する\n-k --keep | 取ってきたパックファイル（コミットなどをまとめて圧縮したもの）を残す\n-u --update-head-ok | 今のブランチを変えることも許す\n--deepen =数:num | 取る履歴を、今より {v} 件増やす\n--shallow-since =日時 | {v} より新しい履歴だけを取る\n--shallow-exclude =ブランチ | {v} からたどれる履歴を取らない\n--refetch | 手元にあるものも含めて、すべて取り直す\n--filter =条件 | {v} に当てはまる中身を、必要になるまで取らない\n--set-upstream | 取ってきた相手を、次から省略したときの相手として覚える\n--refmap =対応 | 手元の記録の付け方を {v} にする\n-q --quiet | 途中の知らせを表示しない\n-v --verbose | 途中でしていることも表示する\n--progress | 画面でなくても、進み具合を表示する\n-4 --ipv4 | IPv4 だけを使う\n-6 --ipv6 | IPv6 だけを使う' },
      checkout: { sum: 'ブランチを切り替える。または、ファイルを元に戻す', args: 'ブランチかファイル:path*', fail: switchFail, shortOptional: ['-t'], opts: '* -b =ブランチ | ブランチ {v} を新しく作って切り替える\n-B =ブランチ | ブランチ {v} を作って（あれば作り直して）切り替える\n-f --force | 作業中の変更を捨てて切り替える\n-t --track [=方式]{direct:その名前のもの;inherit:元のブランチと同じもの} | リモートのブランチを相手として覚える\n-d --detach | ブランチではなく、コミットそのものに切り替える\n-2 --ours | ぶつかったファイルを今のブランチの側にする\n-3 --theirs | ぶつかったファイルを相手のブランチの側にする\n-p --patch | 戻す変更を、1 つずつ選ぶ\n-m --merge | 作業中の変更を、切り替え先に合わせ直しながら切り替える\n--orphan =ブランチ | 履歴のない、新しいブランチ {v} を作って切り替える\n--conflict =形式 | ぶつかった所の目印（<<<<<<< など）の付け方を {v} にする（merge、diff3 など）\n--no-track | リモートのブランチを相手として覚えない\n--guess | 手元にない名前なら、リモートの同じ名前のブランチから作る（書かなくても同じ）\n--no-guess | リモートの同じ名前のブランチから、自動で作らない\n--overlay | 指定したコミットにないファイルを消さない（書かなくても同じ）\n--no-overlay | 指定したコミットにないファイルは消す\n--ignore-other-worktrees | ほかの作業する場所で使っているブランチにも切り替える\n--recurse-submodules | サブモジュールも合わせて変える\n--no-recurse-submodules | サブモジュールは変えない\n--pathspec-from-file =ファイル:path | 対象の一覧を {v} から読む\n-l | ブランチの位置が変わった記録を作る\n-q --quiet | 途中の知らせを表示しない\n--progress | 画面でなくても、進み具合を表示する', say: checkoutSay },
      switch: { sum: 'ブランチを切り替える', args: (x) => (x.has('--orphan') ? '' : x.has('-c', '-C') ? '元にするもの?' : 'ブランチ?'), fail: switchFail, shortOptional: ['-t'], opts: '* -c --create =ブランチ | ブランチ {v} を新しく作って切り替える\n-C --force-create =ブランチ | ブランチ {v} を作って（あれば作り直して）切り替える\n-d --detach | ブランチではなく、コミットそのものに切り替える\n-f --force --discard-changes | 作業中の変更を捨てて切り替える\n-t --track [=方式] | リモートのブランチを相手として覚える\n-m --merge | 作業中の変更を、切り替え先に合わせ直しながら切り替える\n--orphan =ブランチ | 履歴のない、新しいブランチ {v} を作って切り替える\n--conflict =形式 | ぶつかった所の目印（<<<<<<< など）の付け方を {v} にする（merge、diff3 など）\n--no-track | リモートのブランチを相手として覚えない\n--guess | 手元にない名前なら、リモートの同じ名前のブランチから作る（書かなくても同じ）\n--no-guess | リモートの同じ名前のブランチから、自動で作らない\n--ignore-other-worktrees | ほかの作業する場所で使っているブランチにも切り替える\n--recurse-submodules | サブモジュールも合わせて変える\n-q --quiet | 途中の知らせを表示しない\n--progress | 画面でなくても、進み具合を表示する', say: (x) => (x.has('-c', '-C') ? `ブランチ ${x.val('-c') || x.val('-C')} を${x.args.length ? `、${x.arg(0)} から` : ''}作って、切り替える` : x.has('--orphan') ? `履歴のない、新しいブランチ ${x.val('--orphan')} を作って、切り替える` : moveSay(x) || (x.args.length ? `ブランチ ${x.arg(0)} に切り替える` : null)) },
      restore: { sum: 'ファイルの変更を捨てて、元に戻す', args: 'ファイル:path*', opts: '* -S --staged | ステージした（git add した）ものを、入っていない状態に戻す（ファイルの中身は変えない）\n* -s --source =コミット | {v} の時の中身に戻す\n-W --worktree | 作業中のファイルを戻す（指定しないときと同じ）\n-p --patch | 戻す変更を、1 つずつ選ぶ\n-2 --ours | ぶつかったファイルを今のブランチの側にする\n-3 --theirs | ぶつかったファイルを相手のブランチの側にする\n-m --merge | ぶつかった状態を作り直す\n--conflict =形式 | ぶつかった所の目印（<<<<<<< など）の付け方を {v} にする（merge、diff3 など）\n--ignore-unmerged | ぶつかったままのファイルを飛ばす\n--overlay | 元にするコミットにないファイルを消さない\n--no-overlay | 元にするコミットにないファイルは消す（書かなくても同じ）\n--recurse-submodules | サブモジュールも合わせて変える\n--pathspec-from-file =ファイル:path | 対象の一覧を {v} から読む\n-q --quiet | 途中の知らせを表示しない\n--progress | 画面でなくても、進み具合を表示する', say: (x) => (x.has('-S') && !x.has('-W') ? `${x.join(x.args) || 'ファイル'} を、ステージしていない状態（git add する前）に戻す（中身は変えない）` : `${x.join(x.args) || 'ファイル'} の作業中の変更を捨てて、${x.val('-s') ? `${x.val('-s')} の時の中身に` : '元に'}戻す`) },
      branch: { valueNext: ['--merged', '--no-merged', '--contains', '--no-contains'], also: '-v --contains --no-contains --merged --no-merged --points-at --sort --format', sum: 'ブランチの一覧を表示する。または、作ったり消したりする', args: 'ブランチ? 元にするもの?', opts: '* -d --delete | ブランチを消す（まだマージしていないものは消さない）\n* -D | ブランチをマージしていなくても消す\n* -a --all | リモートのブランチも表示する\n* -r --remotes | リモートのブランチだけを表示する\n* -m --move | ブランチの名前を変える\n* -v -vv --verbose | 最後のコミットも表示する\n--show-current | 今のブランチの名前を表示する\n-u --set-upstream-to =相手 | 相手のブランチを {v} にする\n-f --force | もうあるブランチを別のコミットに付け替える\n--merged [=コミット] | もう {v} にマージしたものだけを表示する（書かないと、今のブランチ）\n-M | ブランチの名前を同じ名前があっても変える\n-l --list [=パターン] | 一覧を表示する\n--contains [=コミット] | {v} を含むものだけを表示する（書かないと、今のコミット）\n--no-contains [=コミット] | {v} を含まないものだけを表示する（書かないと、今のコミット）\n--no-merged [=コミット] | まだ {v} にマージしていないものだけを表示する（書かないと、今のブランチ）\n--points-at =コミット | {v} を指しているものだけを表示する\n--sort =項目 | {v} の順に並べる（先頭に - を付けると逆の順。-committerdate なら新しい順）\n--format =形式 | {v} の形式で表示する\n-c --copy | ブランチを、設定や記録も一緒にコピーする\n-C | ブランチを、同じ名前があってもコピーする\n-t --track [=方式]{direct:元にしたブランチ;inherit:元にしたブランチと同じ相手} | 元にしたブランチを、送ったり取ったりする相手として覚える\n--no-track | 相手を覚えない\n--unset-upstream | 覚えている相手を消す\n--edit-description | ブランチの説明を、エディターで書く\n--create-reflog | 位置が変わった記録を作る\n-i --ignore-case | 大文字と小文字を区別せずに、並べたり選んだりする\n--abbrev [=長さ:num] | 番号を {v} 文字に短くする\n--no-abbrev | 番号を省略せずに表示する\n--column [=設定] | 列に分けて並べる\n--no-column | 1 行に 1 つ並べる\n--color [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 色を付ける\n--no-color | 色を付けない\n-q --quiet | 途中の知らせを表示しない', say: (x) => {
        if (x.has('-d', '-D')) return x.has('-r') ? `リモートのブランチの、手元の記録 ${x.join(x.args)} を消す（リモートのブランチは残る）` : `ブランチ ${x.join(x.args)} を消す${x.has('-D') ? '（マージしていなくても消す）' : ''}`;
        const move = x.has('-m', '-M');
        if (move || x.has('-c', '-C')) return `${x.args.length === 2 ? `ブランチ ${x.arg(0)} ` : '今のブランチ'}${move ? 'の名前' : ''}を${x.args.length ? ` ${x.arg(x.args.length - 1)} ` : '別の名前'}に${move ? '変える' : 'コピーする'}`;
        const one = x.args.length ? `ブランチ ${x.arg(0)} ` : '今のブランチ';
        if (x.has('-u')) return `${one}の、送ったり取ったりする相手を ${x.val('-u')} にする`;
        if (x.has('--unset-upstream')) return `${one}の、送ったり取ったりする相手を消す`;
        if (x.has('--edit-description')) return `${one}の説明を、エディターで書く`;
        if (x.has('--show-current')) return '今のブランチの名前を表示する';
        if (!x.args.length || x.has('-l', '-a', '-r', '--contains', '--no-contains', '--merged', '--no-merged', '--points-at')) return `${x.has('-r') ? 'リモートの' : ''}ブランチ${x.args.length ? `のうち、${x.join(x.args)} に合うもの` : ''}の一覧を表示する${x.has('-a') ? '（リモートのものも含む）' : ''}`;
        const from = x.args.length > 1 ? `、${x.arg(1)} から` : '';
        return x.has('-f') ? `ブランチ ${x.arg(0)} を、${x.arg(1) || '今のコミット'} の位置に付け替える（なければ作る）` : `ブランチ ${x.arg(0)} を${from ? `${from}` : ''}作る（切り替えはしない）`;
      } },
      merge: { also: '--allow-unrelated-histories -s -X', say: (x) => (x.has('--abort') ? 'ぶつかって止まっているマージをやめて、元に戻す' : x.has('--continue') ? 'ぶつかった所を直したあと、マージを続ける' : x.args.length ? `${x.join(x.args)} の変更を今のブランチにマージする${x.has('--squash') ? '（1 つにまとめるだけで、コミットは自分でする）' : x.has('--no-ff') ? '（マージしたことを示すコミットを必ず作る）' : x.has('--ff-only') ? '（そのまま進められるときだけ）' : ''}` : null), sum: '別のブランチの変更を今のブランチにマージする', args: 'ブランチ*', opts: '* --no-ff | いつも、マージしたことを示すコミットを作る\n* --abort | ぶつかって止まっているマージをやめて、元に戻す\n* --squash | 変更を 1 つにまとめる（コミットは自分でする）\n--ff-only | そのまま進められるときだけマージする\n--continue | ぶつかった所を直したあとで、マージを続ける\n--no-commit | マージしたあとで、コミットせずに止まる\n-m =文 | コミットの説明を {v} にする\n--no-edit | 説明を編集しない\n-X --strategy-option =方式 | ぶつかったときの扱いを {v} にする\n--ff | そのまま進められるときは、マージのコミットを作らない（書かなくても同じ）\n--commit | マージした結果をコミットする（書かなくても同じ）\n-e --edit | コミットの説明を編集する\n-F --file =ファイル:path | コミットの説明を {v} から読む\n--quit | マージの途中であることだけを忘れて、今の状態のまま終える\n-s --strategy =方式 | マージの方式を {v} にする（ort、ours、octopus など）\n--allow-unrelated-histories | 共通の祖先のない履歴どうしでもマージする\n--autostash | 作業中の変更をスタッシュに退避して、あとで戻す\n--no-autostash | 作業中の変更を退避しない\n--stat | 変えたファイルと行数を表示する\n-n --no-stat | 変えたファイルと行数を表示しない\n--log [=数:num] | 説明に、マージするコミットの一覧（{v} 件まで）を入れる\n--signoff | 説明の最後に、自分の署名の行を付ける\n--no-verify | マージの前の検査（フック）を動かさない\n-S --gpg-sign [=鍵] | 電子署名を付ける\n--verify-signatures | 電子署名の正しいコミットだけをマージする\n-q --quiet | 途中の知らせを表示しない\n-v --verbose | 途中でしていることも表示する\n--progress | 画面でなくても、進み具合を表示する' },
      rebase: { also: '-x -r --update-refs --autosquash --autostash -X', shortOptional: ['-r'], sum: '今のブランチのコミットを別のコミットの後ろに付け直す（リベース）', args: (x) => (x.has('--onto') ? 'ここまでは含めないコミット? ブランチ?' : '付け直す先? ブランチ?'), opts: '* -i --interactive | まとめる、並べ替えるなどを、一覧で選びながらする\n* --continue | ぶつかった所を直したあとで、続ける\n* --abort | やめて、元に戻す\n* --skip | 今のコミットを飛ばして続ける\n--onto =先 | {v} の後ろに付け直す\n--autosquash | --fixup などで作ったコミットを、自動でまとめる位置に並べる\n--autostash | 作業中の変更をスタッシュに退避して、あとで戻す\n--root | いちばん最初のコミットから対象にする\n--quit | 付け直しの途中であることだけを忘れて、今の状態のまま終える\n--edit-todo | 残りの作業の一覧を、エディターで直す\n--show-current-patch | 今、付け直しているコミットの中身を表示する\n--keep-base | 分かれた所は変えずに、コミットだけを作り直す\n-x --exec =コマンド:script | コミットを 1 つ付け直すたびに、{v} を動かす\n-r --rebase-merges [=方式] | マージのコミットも、形を保って付け直す\n--update-refs | 途中のコミットを指しているほかのブランチも、合わせて動かす\n--no-autosquash | 自動でまとめる位置に並べない\n--no-autostash | 作業中の変更を退避しない\n-f --force-rebase --no-ff | 変わらないコミットも、すべて作り直す\n--signoff | 説明の最後に、自分の署名の行を付ける\n-S --gpg-sign [=鍵] | 電子署名を付ける\n-s --strategy =方式 | マージの方式を {v} にする\n-X --strategy-option =方式 | ぶつかったときの扱いを {v} にする（ours、theirs など。merge のときと、側が逆になる）\n--empty =方式 | 変更のなくなったコミットの扱いを {v} にする（drop、keep など）\n--no-verify | 付け直す前の検査（フック）を動かさない\n--committer-date-is-author-date | コミットした日時を、作った日時と同じにする\n--reset-author-date --ignore-date | 作った日時を、今の日時にする\n--ignore-whitespace | 空白だけの違いを無視して当てる\n--fork-point | 相手のブランチの昔の位置も使って、分かれた所を決める\n--no-fork-point | 相手のブランチの昔の位置を使わない\n--reapply-cherry-picks | 相手にもう同じ変更があるコミットも、付け直す\n--stat | 変わったファイルと行数を表示する\n-n --no-stat | 変わったファイルと行数を表示しない\n-m --merge | マージの仕組みを使って付け直す（書かなくても同じ）\n--apply | パッチを当てる仕組みを使って付け直す\n-q --quiet | 途中の知らせを表示しない\n-v --verbose | 途中でしていることも表示する', say: (x) => (x.has('--continue') ? 'ぶつかった所を直したあとで、付け直しを続ける' : x.has('--abort') ? '付け直しをやめて、元に戻す' : x.has('--skip') ? '今のコミットを飛ばして、付け直しを続ける'
        : x.has('-i') && x.args.length ? `${x.arg(0)} よりあとのコミットを一覧で選びながら、まとめたり並べ替えたりする（対話的なリベース）` : x.has('--onto') && x.args.length ? `${x.args.length > 1 ? `ブランチ ${x.arg(1)}` : '今のブランチ'} の、${x.arg(0)} よりあとのコミットを、${x.val('--onto')} の後ろに付け直す（リベース）`.replace('ブランチ の', 'ブランチの') : x.args.length ? `${x.args.length > 1 ? `ブランチ ${x.arg(1)}` : '今のブランチ'}のコミットを ${x.arg(0)} の後ろに付け直す（リベース）` : null) },
      log: { also: '--all --branches --tags --remotes --first-parent --no-merges --reverse --follow --diff-filter --committer --skip --simplify-by-decoration --no-walk -g --cherry-pick --left-right', shortOptional: ['-M', '-C', '-B', '-X'], sum: 'コミットの履歴を表示する', args: '範囲かファイル:path*', num: '{v} 件まで表示する', opts: withShared('* --oneline | 1 件を 1 行で表示する\n* --graph | 枝分かれを線で表示する\n* -n --max-count =数:num | {v} 件まで表示する\n* -p -u --patch | 変更の中身も表示する\n* --stat [=幅] | 変えたファイルと行数も表示する\n* --all | すべてのブランチのコミットを含める\n--author =名前:pattern | 作者が {v} に合うものだけを表示する\n--grep =パターン:pattern | 説明が {v} に合うものだけを表示する\n--since --after =日時 | {v} より新しいものだけを表示する\n--until --before =日時 | {v} より古いものだけを表示する\n-S =文字 | 文字 {v} の数が変わった変更だけを表示する\n-G =正規表現:pattern | 変わった行が {v} に合う変更だけを表示する\n--follow | ファイルの名前が変わる前もさかのぼる\n--decorate [=形式] | ブランチやタグの名前も表示する\n--reverse | 古い順に表示する\n--merges | マージのコミットだけを表示する\n--no-merges | マージのコミットを除く\n--pretty [=形式] | {v} の形式で表示する\n--format =形式 | {v} の形式で表示する\n--name-only | 変えたファイルの名前も表示する\n--name-status | 変えたファイルの名前と、変え方も表示する\n-L =範囲 | {v} の行の履歴だけを表示する\n--abbrev-commit | コミットの番号を短く表示する\n--date =形式 | 日時を {v} の形式で表示する', WALK_OPTS, LOG_OPTS, DIFF_OPTS), say: (x) => {
        const conds = [];
        const files = x.afterDash || [];
        const rest = x.args.slice(0, x.args.length - files.length);
        if (files.length) conds.push(`${x.join(files)} を変えた`);
        if (x.has('-L')) conds.push(`${x.val('-L')} の行を変えた`);
        if (x.has('--author')) conds.push(`作者が ${x.val('--author')} に合う`);
        if (x.has('--since')) conds.push(`${x.val('--since')} よりあとの`);
        if (x.has('--until')) conds.push(`${x.val('--until')} より前の`);
        if (x.has('--grep')) conds.push(`説明が ${x.val('--grep')} に合う`);
        if (x.has('-S')) conds.push(`文字 ${x.val('-S')} の数が変わった`);
        if (x.has('-G')) conds.push(`変わった行が ${x.val('-G')} に合う`);
        if (x.has('--merges')) conds.push('マージの');
        const range = rest.length === 1 && /^([^.].*?)?\.\.([^.].*)?$/.exec(x.rawArg(0));
        const what = range ? `${x.words([range[2] || 'HEAD'])} にあって ${x.words([range[1] || 'HEAD'])} にはない` : '';
        const how = [x.has('--graph') && '枝分かれの線', x.has('-p') && '変更の中身', x.has('--stat', '--name-only', '--name-status') && '変えたファイル'].filter(Boolean);
        const count = x.has('-n') ? x.val('-n') : x.num ? x.words([x.num]) : '';
        return `${[what, ...conds].filter(Boolean).join('、')}コミットの履歴を${how.length ? `、${how.join('と')}も付けて` : ''}${count ? `${how.length ? '' : '、'}新しい順に ${count} 件まで` : ''}表示する${rest.length && !range ? `（対象は ${x.join(rest)}）` : ''}`;
      } },
      diff: { also: '-w -b --ignore-blank-lines --diff-filter -R --word-diff --merge-base --check --exit-code', shortOptional: ['-M', '-C', '-B', '-X'], sum: '変更の中身を表示する', args: 'コミットかファイル:path*', opts: withShared('* --staged --cached | ステージした（git add した）変更を表示する\n* --stat [=幅] | ファイルごとの行数だけを表示する\n* --name-only | 変えたファイルの名前だけを表示する\n* -w --ignore-all-space | 空白の違いを無視する\n--name-status | 変えたファイルの名前と、変え方だけを表示する\n-b --ignore-space-change | 空白の数の違いを無視する\n--no-index | Git で追跡していないファイルどうしも比べる\n--merge-base | 2 つが分かれた所と比べる\n--quiet | 何も表示せず、違いがあるかだけを終了コードで返す\n--word-diff [=形式] | 行ではなく、語ごとの違いを表示する\n-U --unified =行数:num | 前後 {v} 行も表示する\n--color-words [=正規表現] | 語ごとの違いを色で表示する', DIFF_OPTS), say: (x) => {
        const files = x.afterDash || [];
        const rest = x.args.slice(0, x.args.length - files.length);
        const span = rest.length === 1 && /^([^.].*?)?(\.\.\.?)([^.].*)?$/.exec(x.rawArg(0));
        const from = span ? x.words([span[1] || 'HEAD']) : rest[0];
        const to = span ? x.words([span[3] || 'HEAD']) : rest[1];
        const what = x.has('--staged') ? 'ステージした（git add した）変更'
          : span && span[2] === '...' ? `${from} と分かれてから ${to} に加えた変更`
            : span || (rest.length === 2 && files.length) ? `${from} から ${to} への変更`
              : rest.length === 1 && (files.length || /^(?:HEAD|@)$|[~^]\d*$|^[0-9a-f]{7,40}$/.test(x.rawArg(0) || '')) ? `${from} から、今のファイルへの変更`
                : rest.length ? `${rest.join(' と ')} についての変更` : 'まだステージしていない（git add していない）変更';
        const show = x.has('--quiet') ? 'があるかだけを、終了コードで返す（何も表示しない）' : x.has('--stat', '--numstat') ? 'のあるファイルを、変わった行の数と一緒に表示する' : x.has('--name-only', '--name-status') ? 'のあるファイルを表示する' : x.has('--shortstat') ? 'の、行数のまとめを表示する' : 'の中身を表示する';
        if (x.has('--no-index') && x.args.length === 2) return `${x.arg(0)} と ${x.arg(1)} の違い${show.replace('の中身を', 'を')}（Git で追跡していないファイルも比べられる）`;
        return `${files.length ? `${files.join(' と ')} の、` : ''}${what}${show}`;
      } },
      show: { shortOptional: ['-M', '-C', '-B', '-X'], sum: 'コミットなどの中身を表示する', args: 'コミットなど*', opts: withShared('* --stat [=幅] | 変えたファイルと行数を表示する\n--name-only | 変えたファイルの名前だけを表示する\n--oneline | 説明を 1 行で表示する\n-s --no-patch | 変更の中身を表示しない', LOG_OPTS, WALK_OPTS, DIFF_OPTS), say: (x) => { const m = /^([^:]+):(.+)$/.exec(x.rawArg(0) || ''); return x.args.length === 1 && m ? `${x.code(m[1])} の時点の ${x.code(m[2])} の中身を表示する` : x.args.length < 2 ? `${x.arg(0) || '今のコミット'} の説明${x.has('-s') ? 'を表示する（変更の中身は表示しない）' : `と、${x.has('--stat', '--name-only', '--name-status', '--numstat') ? '変えたファイル' : '変更の中身'}を表示する`}` : null; } },
      reset: { sum: '今のブランチの位置を戻す。または、ステージした（git add した）ものを外す', args: 'コミットかファイル:path*', opts: '* --soft | 位置だけを戻す（変更はステージした状態で残る）\n* --mixed | 位置を戻し、変更は作業中のファイルに残す（指定しないときと同じ）\n* --hard | 位置を戻し、作業中の変更もすべて捨てる\n--keep | 位置を戻し、ぶつからない変更は残す\n--merge | 位置を戻し、ステージした（git add した）変更を捨てる\n-p --patch | 外す変更を、1 つずつ選ぶ\n-q --quiet | 途中の知らせを表示しない\n-N --intent-to-add | 外した新しいファイルを、あとで入れるものとして記録しておく\n--no-refresh | 外したあとで、ファイルの状態を調べ直さない\n--recurse-submodules | サブモジュールも合わせて変える\n--pathspec-from-file =ファイル:path | 対象の一覧を {v} から読む', say: (x) => { const to = x.arg(0) || '今のコミット'; if (x.has('--hard')) return `今のブランチを ${to} の状態にし、作業中の変更もすべて捨てる`; if (x.has('--soft')) return `今のブランチの位置を ${to} に戻す（変更はステージした状態で残る）`; const head = /^(?:HEAD|@)$/.test(x.rawArg(0)); const files = x.dash === 0 ? x.args : x.args.slice(1); if (files.length && (head || x.dash === 0)) return `${x.join(files)} を、ステージから外す（ファイルの中身は変えない）`; if (files.length) return `次のコミットに入る ${x.join(files)} を、${to} の版にする（作業中のファイルの中身は変えない${x.dash ? '' : `。${to} もファイルの名前なら、どちらもステージから外す`}）`; if (/^(?:HEAD|@)$/.test(x.rawArg(0))) return 'ステージした（git add した）ものを、すべて外す（ファイルの中身は変えない）'; if (/^\.{1,2}(?:\/|$)|[*]|\/$/.test(x.rawArg(0) || '')) return `${to} を、ステージから外す（ファイルの中身は変えない）`; return x.args.length ? `今のブランチの位置を ${to} に戻し、変更は作業中のファイルに残す（ファイルの名前なら、ステージから外す）` : 'ステージした（git add した）ものを、すべて外す（ファイルの中身は変えない）'; } },
      revert: { say: (x) => (x.has('--abort') ? '打ち消しをやめて、元に戻す' : x.has('--continue') ? 'ぶつかった所を直したあとで、打ち消しを続ける' : x.args.length && x.has('-n') ? `コミット ${x.join(x.args)} の変更を打ち消す（コミットはしない）` : x.args.length ? `コミット ${x.join(x.args)} の変更を打ち消す、新しいコミットを作る` : null), sum: 'コミットの変更を打ち消す、新しいコミットを作る', args: 'コミット*', opts: '* -n --no-commit | 打ち消すだけで、コミットはしない\n* --no-edit | 説明を編集しない\n-m --mainline =番号:num | マージのコミットのとき、{v} 番目の親を残す側にする\n--abort | やめて、元に戻す\n--continue | ぶつかった所を直したあとで、続ける\n--skip | 今のコミットを飛ばして続ける\n--quit | 打ち消しの途中であることだけを忘れて、今の状態のまま終える\n-e --edit | 説明を編集する\n-s --signoff | 説明の最後に、自分の署名の行を付ける\n-S --gpg-sign [=鍵] | 電子署名を付ける\n--strategy =方式 | マージの方式を {v} にする\n-X --strategy-option =方式 | ぶつかったときの扱いを {v} にする\n--reference | 説明の中で、元のコミットを短い形で書く' },
      'cherry-pick': { sum: '別のコミットの変更を今のブランチにも取り込む', args: 'コミット*', opts: '* -n --no-commit | 取り込むだけで、コミットはしない\n* -x | 説明に、元のコミットの番号を書き足す\n* --abort | やめて、元に戻す\n--continue | ぶつかった所を直したあとで、続ける\n-e --edit | 説明を編集する\n-m --mainline =番号:num | マージのコミットのとき、{v} 番目の親を基準にする\n--skip | 今のコミットを飛ばして続ける\n--quit | 取り込みの途中であることだけを忘れて、今の状態のまま終える\n-s --signoff | 説明の最後に、自分の署名の行を付ける\n-S --gpg-sign [=鍵] | 電子署名を付ける\n--strategy =方式 | マージの方式を {v} にする\n-X --strategy-option =方式 | ぶつかったときの扱いを {v} にする\n--ff | そのまま進められるときは、コミットを作り直さない\n--allow-empty | はじめから変更のないコミットも取り込む\n--allow-empty-message | 説明のないコミットも取り込む\n--keep-redundant-commits | 取り込むと変更のなくなるコミットも残す', say: (x) => (x.has('--abort') ? '取り込みをやめて、元に戻す' : x.has('--continue') ? 'ぶつかった所を直したあとで、取り込みを続ける' : x.args.length ? `コミット ${x.join(x.args)} の変更を今のブランチにも取り込む${x.has('-n') ? '（コミットはしない）' : ''}` : null) },
      stash: { sum: '作業中の変更を、スタッシュに退避する（あとで戻せる）', args: '', opts: '* -u --include-untracked | まだ追跡していない（git add したことのない）ファイルも退避する\n* -m --message =文 | {v} という説明を付ける\n-p --patch | 退避する変更を、1 つずつ選ぶ\n-k --keep-index | ステージした（git add した）ものは、残す\n-S --staged | ステージした（git add した）ものだけを退避する\n-a --all | 無視する設定のファイルも含めて退避する\n-q --quiet | 途中の知らせを表示しない', subs: { push: { sum: '作業中の変更を、スタッシュに退避する（あとで戻せる）', args: FILES, opts: '* -u --include-untracked | まだ追跡していない（git add したことのない）ファイルも退避する\n* -m --message =文 | {v} という説明を付ける\n-p --patch | 退避する変更を、1 つずつ選ぶ\n-k --keep-index | ステージした（git add した）ものは、残す\n-q --quiet | 途中の知らせを表示しない\n-S --staged | ステージした（git add した）ものだけを退避する\n-a --all | 無視する設定のファイルも含めて退避する\n--no-keep-index | ステージした（git add した）ものも残さない\n--pathspec-from-file =ファイル:path | 対象の一覧を {v} から読む', say: (x) => `${x.args.length ? `${x.join(x.args)} の` : ''}作業中の変更${x.has('-S') ? 'のうち、ステージした（git add した）ものだけ' : ''}を${x.has('-a') ? '、無視する設定のファイルも含めて、' : x.has('-u') ? '、まだ追跡していない（git add したことのない）ファイルも含めて、' : ''}スタッシュに退避する${x.has('-k') || x.has('-m') ? `（${[x.has('-k') && 'ステージした（git add した）ものは残す', x.has('-m') && `説明は ${x.val('-m')}`].filter(Boolean).join('。')}）` : ''}` }, pop: { sum: 'スタッシュに退避した変更を戻し、退避の記録を消す', given: ['スタッシュに退避した変更 {1} を戻し、退避の記録を消す'], args: '記録?', opts: '--index | ステージした状態も戻す\n-q --quiet | 途中の知らせを表示しない' }, apply: { sum: 'スタッシュに退避した変更を戻す（退避の記録は残す）', given: ['スタッシュに退避した変更 {1} を戻す（退避の記録は残す）'], args: '記録?', opts: '--index | ステージした状態も戻す\n-q --quiet | 途中の知らせを表示しない' }, list: 'スタッシュに退避した変更の一覧を表示する', show: { sum: 'スタッシュに退避した変更の内容を表示する', given: ['スタッシュに退避した変更 {1} の内容を表示する'], args: '記録?', opts: withShared('-p --patch | 行ごとの違いを表示する\n--stat [=幅] | 変えたファイルと行数を表示する\n--name-only | 変えたファイルの名前だけを表示する\n--name-status | 変えたファイルの名前と、変え方だけを表示する\n-u --include-untracked | まだ管理していなかったファイルも表示する\n--only-untracked | まだ管理していなかったファイルだけを表示する', DIFF_OPTS)}, drop: { opts: '-q --quiet | 途中の知らせを表示しない', sum: 'スタッシュに退避した変更を、1 つ捨てる', given: ['スタッシュに退避した変更 {1} を捨てる'], args: '記録?' }, clear: 'スタッシュに退避した変更をすべて捨てる' } },
      remote: { sum: 'リモート（push や fetch の相手）の一覧を表示する', args: '', opts: '* -v --verbose | URL も表示する', subs: { add: { sum: 'リモートを加える', given: ['リモート {1} を加える', 'リモート {1} として、{2} を加える'], args: '名前 URL:url', opts: '-f | 加えたあとで、すぐに取ってくる\n-t =ブランチ | ブランチ {v} だけを取るようにする\n-m =ブランチ | リモートの中心のブランチを {v} とする\n--tags | 取るときに、すべてのタグも取るようにする\n--no-tags | 取るときに、タグを取らないようにする\n--mirror =方式{fetch:取る;push:送る} | すべてのブランチやタグを、そのままの形で{v}ようにする' }, 'remove rm': { sum: 'リモートを外す', args: '名前' }, 'set-url': { opts: '--push | 送るときの URL だけを変える\n--add | 今の URL を残したまま、もう 1 つ加える\n--delete | 合う URL を消す', sum: 'リモートの URL を変える', given: ['リモート {1} の URL を変える', 'リモート {1} の URL を {2} に変える'], args: '名前 URL:url' }, rename: { sum: 'リモートの名前を変える', given: ['リモート {1} の名前を変える', 'リモート {1} の名前を {2} に変える'], args: '今の名前 新しい名前' }, show: { opts: '-n | リモートにつながずに、手元の記録だけを表示する', sum: 'リモートの情報を表示する', args: '名前*' }, prune: { opts: '-n --dry-run | 実際には消さず、消えるものを表示する', sum: 'リモートで消えたブランチの記録を消す', given: ['リモート {*} で消えたブランチの、手元の記録を消す'], args: '名前+' }, update: { opts: '-p --prune | リモートで消えたブランチの、手元の記録も消す', sum: 'すべてのリモートから、新しいコミットを取ってくる', given: ['リモート {*} から、新しいコミットを取ってくる'], args: 'リモートかグループ*', does: 'change' }, 'set-head': { opts: '-a --auto | リモートに問い合わせて、中心のブランチに合わせる\n-d --delete | 記録を消す', sum: 'リモートの中心のブランチの、手元の記録を変える', given: ['リモート {1} の中心のブランチの、手元の記録を変える', 'リモート {1} の中心のブランチを、手元の記録で {2} とする'], args: '名前 ブランチ?', does: 'change' }, 'set-branches': { opts: '--add | 今のものに加える', sum: '取ってくるブランチを決める', say: (x) => (x.args.length > 1 ? `リモート ${x.arg(0)} から取ってくるブランチ${x.has('--add') ? `に、${x.join(x.args.slice(1))} を加える` : `を ${x.join(x.args.slice(1))} だけにする`}` : null), args: '名前 ブランチ+', does: 'change' }, 'get-url': { opts: '--push | 送るときの URL を表示する\n--all | すべての URL を表示する', sum: 'リモートの URL を表示する', args: '名前' } } },
      tag: { valueNext: ['--merged', '--no-merged', '--contains', '--no-contains', '--points-at'], also: '-n --contains --no-contains --merged --no-merged --points-at --sort --format -s -u', shortOptional: ['-n'], sum: 'タグ（コミットに付ける目印）の一覧を表示する。または、付ける', args: 'タグ? コミット?', opts: '* -a --annotate | 説明や日時の付いたタグにする\n* -m --message =文 | タグの説明を {v} にする\n* -d --delete | タグを消す\n* -l --list | 一覧を表示する\n-f --force | もうあるタグを付け替える\n-n [=行数:num] | 説明も表示する\n-v --verify | タグの電子署名が正しいかを確かめる\n-s --sign | 電子署名の付いたタグにする\n-u --local-user =鍵 | 鍵 {v} で、電子署名の付いたタグにする\n-F --file =ファイル:path | 説明を {v} から読む\n-e --edit | 説明を編集する\n--sort =項目 | {v} の順に並べる（先頭に - を付けると逆の順。-v:refname なら、版の新しい順）\n--contains [=コミット] | {v} を含むものだけを表示する（書かないと、今のコミット）\n--no-contains [=コミット] | {v} を含まないものだけを表示する（書かないと、今のコミット）\n--merged [=コミット] | {v} からたどれるものだけを表示する（書かないと、今のコミット）\n--no-merged [=コミット] | {v} からたどれないものだけを表示する（書かないと、今のコミット）\n--points-at [=コミット] | {v} に付いているものだけを表示する（書かないと、今のコミット）\n--format =形式 | {v} の形式で表示する\n--column [=設定] | 列に分けて並べる\n-i --ignore-case | 大文字と小文字を区別せずに、並べたり選んだりする\n--color [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 色を付ける\n--create-reflog | 位置が変わった記録を作る', say: (x) => (x.has('-d') ? `タグ ${x.join(x.args)} を消す` : x.has('-v') ? `タグ ${x.join(x.args)} の電子署名が正しいかを確かめる` : x.args.length && !x.has('-l', '-n', '--contains', '--no-contains', '--merged', '--no-merged', '--points-at') ? `${x.arg(1) || '今のコミット'} に、タグ ${x.arg(0)} を${x.has('-f') ? '付け替える（なければ付ける）' : '付ける'}` : `タグ${x.args.length ? `のうち、${x.join(x.args)} に合うもの` : ''}の一覧を表示する`) },
      clean: { sum: 'まだ追跡していない（git add したことのない）ファイルを消す（元に戻せない）', args: FILES, opts: '* -n --dry-run | 実際には消さず、消えるものを表示する\n* -f --force | 本当に消す（付けないと消さない設定が多い）\n* -d | ディレクトリも消す\n* -x | 無視する設定のファイルも消す\n-X | 無視する設定のファイルだけを消す\n-i --interactive | 選びながら消す\n-e --exclude =パターン:pattern | {v} に合うものも消さない\n-q --quiet | 消したものを表示しない', say: (x) => {
        const what = `${x.args.length ? `${x.join(x.args)} のうち、` : ''}まだ追跡していない（git add したことのない）ファイル${x.has('-d') ? 'とディレクトリ' : ''}${x.has('-x') ? '（無視する設定のものも含む）' : ''}`;
        const pick = x.has('-i') ? '、選びながら' : '';
        // -f も -i もないと、設定（clean.requireForce）を変えていないかぎり、消さない
        if (!x.has('-n', '-f', '-i') && !x.vals('-c').some((v) => /clean\.requireforce=(?:false|no|off|0)\b/i.test(v))) return `${x.code('-f')} がないので、エラーになり、何も消さない（設定の ${x.code('clean.requireForce')} を false にしていると、${what}を消す）`;
        return x.has('-n') ? `実際には消さずに、${x.args.length ? `${what}で、` : `${what}のうち、`}消えるものを表示する` : x.has('-X') ? `${x.args.length ? `${x.join(x.args)} のうち、` : ''}無視する設定のファイルを${pick}消す（元に戻せない）` : `${what}を${pick}消す（元に戻せない）`;
      } },
      rm: { sum: 'ファイルを消し、消したことをステージする（次のコミットに入れる）', args: FILES, opts: '* --cached | 手元のファイルは残して、管理からだけ外す\n* -r | ディレクトリを中身ごと対象にする\n-f --force | 変更が残っていても消す\n-n --dry-run | 実際には消さず、消えるものを表示する\n-q --quiet | 途中の知らせを表示しない\n--ignore-unmatch | 合うファイルがなくても、エラーにしない\n--sparse | 取り出さない設定のファイルも含める\n--pathspec-from-file =ファイル:path | 対象の一覧を {v} から読む', say: (x) => (x.has('--cached') ? `${x.join(x.args) || 'ファイル'} を手元に残したまま、git の管理から外す` : null) },
      mv: { sum: 'ファイルの名前や場所を変え、ステージする（次のコミットに入れる）', given: ['{1} の名前や場所を変え、ステージする（次のコミットに入れる）', '{1} の名前か場所を {2} に変え、ステージする（次のコミットに入れる）', null], args: '元:path+ 先:path', opts: '-f --force | 同じ名前のファイルがあっても置き換える\n-n --dry-run | 実際には変えず、何をするかを表示する\n-k | できないものを飛ばす\n-v --verbose | 変えたものを表示する\n--sparse | 取り出さない設定のファイルも含める' },
      config: { sum: '設定を表示する。または、変える', args: '項目? 値? 条件?', opts: '--type =種類 | 値を {v}（bool や int）としてそろえる\n--bool | 値を true か false にそろえる\n--int | 値を数にそろえる\n* --global | 自分のすべてのリポジトリの設定に対して行う\n* -l --list | 設定をすべて表示する\n* --unset | 設定を消す\n--local | このリポジトリの設定に対して行う\n--system | マシン全体の設定に対して行う\n-e --edit | 設定ファイルをエディターで開く\n--get | 値を表示する\n--show-origin | どのファイルに書いてあるかも表示する\n-f --file =ファイル:path | {v} の設定に対して行う\n--worktree | この作業する場所だけの設定に対して行う\n--blob =番号か名前 | Git が保存している中身 {v} から読む\n--get-all | 同じ項目の値をすべて表示する\n--get-regexp | 名前が正規表現に合う項目と、その値を表示する\n--get-urlmatch | URL に合う設定の値を表示する\n--add | 今の値を残したまま、値を加える\n--replace-all | 同じ項目の値をすべて、1 つの値に置き換える\n--unset-all | 同じ項目の値をすべて消す\n--rename-section | 設定のセクションの名前を変える\n--remove-section | 設定のセクションを消す\n--fixed-value | 値の条件を、正規表現ではなく普通の文字として扱う\n--show-scope | どの範囲（local、global など）の設定かも表示する\n--name-only | 項目の名前だけを表示する\n--includes | ほかのファイルを読み込む設定（include）にも従う\n--no-includes | ほかのファイルを読み込む設定（include）に従わない\n--default =値 | 設定がないとき、代わりに {v} を表示する\n--path | 値を場所の名前とみなし、先頭の ~ を直して表示する\n--bool-or-int | 値を true か false、または数にそろえる\n--expiry-date | 値を、日時を表す数に直して表示する\n-z --null | 値の終わりを、改行の代わりにヌル文字にする', say: (x) => { const s = x.has('--global') ? '自分のすべてのリポジトリの' : x.has('--system') ? 'マシン全体の' : ''; const op = /^(?:list|get|set|unset|edit|rename-section|remove-section)$/.test(x.rawArg(0) || '') ? x.rawArg(0) : ''; if (op) return ({ list: `${s}設定をすべて表示する`, get: `${s}設定 ${x.arg(1) || ''} の値を表示する`, set: `${s}設定 ${x.arg(1) || ''} を ${x.arg(2) || '指定した値'} にする`, unset: `${s}設定 ${x.arg(1) || ''} を消す`, edit: `${s}設定ファイルを、エディターで開く`, 'rename-section': `${s}設定のセクション ${x.arg(1) || ''} の名前を ${x.arg(2) || '別の名前'} に変える`, 'remove-section': `${s}設定のセクション ${x.arg(1) || ''} を消す` })[op]; if (x.has('--get-regexp')) return `${s}設定のうち、名前が ${x.arg(0)} に合うものと、その値を表示する`; if (x.has('--get-all')) return `${s}設定 ${x.arg(0)} の値をすべて表示する`; if (x.has('--rename-section')) return `${s}設定のセクション ${x.arg(0)} の名前を ${x.arg(1) || '別の名前'} に変える`; if (x.has('--remove-section')) return `${s}設定のセクション ${x.arg(0)} を消す`; if (x.has('--add') && x.args.length > 1) return `${s}設定 ${x.arg(0)} に、値 ${x.arg(1)} を加える（今の値も残す）`; if (x.has('-l')) return `${s}設定をすべて表示する`; if (x.has('-e')) return `${s}設定ファイルを、エディターで開く`; if (x.has('--unset', '--unset-all')) return `${s}設定 ${x.arg(0) || ''} を${x.has('--unset-all') ? 'すべて' : ''}消す`; return x.args.length > 1 ? `${s}設定 ${x.arg(0)} を ${x.arg(1)} にする` : x.args.length ? `${s}設定 ${x.arg(0)} の値を表示する` : null; } },
      blame: { sum: 'ファイルの各行を、最後に変えたコミットと人を表示する', args: 'コミットかファイル:path+', opts: '* -L =範囲 | {v} の行だけを表示する\n* -w | 空白だけの変更を無視する\n-C | ほかのファイルから移した行も元をたどる\n-M | ファイルの中で移した行も元をたどる\n-e --show-email | 名前の代わりにメールアドレスを表示する\n-s | 作者の名前と日時を表示しない\n-l | コミットの番号を省略せずに表示する\n-t | 日時を数のまま表示する\n-n --show-number | 元のコミットでの行番号も表示する\n-f --show-name | 元のコミットでのファイル名も表示する\n-b | 履歴の端のコミットの番号を、空白にする\n-p --porcelain | ほかのプログラムで読みやすい形で表示する\n--line-porcelain | --porcelain の情報を、すべての行に付ける\n--root | いちばん最初のコミットも、普通のコミットと同じに表示する\n--date =形式 | 日時を {v} の形式で表示する\n--since =日時 | {v} より古い変更はたどらない\n--ignore-rev =コミット | コミット {v} の変更を無視する\n--ignore-revs-file =ファイル:path | {v} に並べたコミットの変更を無視する\n--reverse | 後ろではなく先に進んで、その行が最後に残っていたコミットを表示する\n--first-parent | マージのコミットでは、最初の親だけをたどる\n--abbrev =長さ:num | 番号を {v} 文字に短くする\n--color-lines | 前の行と同じコミットの行に、色を付ける\n--color-by-age | 新しさで色を分ける\n--progress | 画面でなくても、進み具合を表示する', say: (x) => (x.has('-L') && x.args.length ? `${x.arg(x.args.length - 1)} の${lineRange(x.raw('-L'), x.code)}を行ごとに、最後に変えたコミットと人を付けて表示する` : x.args.length ? `${x.args.length > 1 ? `${x.arg(0)} の時点の ` : ''}${x.arg(x.args.length - 1)} の各行を、最後に変えたコミットと人を付けて表示する` : null) },
      grep: { sum: '管理しているファイルの中から、パターンに合う行を探す', args: (x) => (x.has('-e', '-f') ? 'コミットかファイル:path*' : 'パターン:pattern コミットかファイル:path*'), opts: '* -n --line-number | 行番号も表示する\n* -i --ignore-case | 大文字と小文字を区別しない\n* -l --files-with-matches --name-only | ファイルの名前だけを表示する\n-w --word-regexp | 単語としてまるごと合うものだけを選ぶ\n-E --extended-regexp | 拡張正規表現を使う\n-F --fixed-strings | 普通の文字として扱う\n-c --count | 合った行の数を表示する\n--cached | 作業中のファイルではなく、ステージした（git add した）中身から探す\n-q --quiet | 何も表示せず、見つかったかだけを終了コードで返す\n-v --invert-match | 合わない行を選ぶ\n-e =パターン:pattern | パターン {v} を探す（いくつも書ける）\n-f =ファイル:path | パターンを {v} から読む\n--and | 前後のパターンの両方に合う行を選ぶ\n--or | 前後のパターンのどちらかに合う行を選ぶ\n--not | 次のパターンに合わない行を選ぶ\n--all-match | いくつも書いたパターンが、すべて出てくるファイルだけを選ぶ\n-G --basic-regexp | 基本正規表現を使う（書かなくても同じ）\n-P --perl-regexp | Perl の正規表現を使う\n-h | ファイルの名前を付けない\n-H | ファイルの名前を付ける（書かなくても同じ）\n-L --files-without-match | 合う行のないファイルの名前だけを表示する\n-o --only-matching | 合った部分だけを表示する\n-A --after-context =行数:num | 合った行の後ろ {v} 行も表示する\n-B --before-context =行数:num | 合った行の前 {v} 行も表示する\n-C --context =行数:num | 合った行の前後 {v} 行も表示する\n-p --show-function | 合った行のある関数の名前も表示する\n-W --function-context | 合った行のある関数の全体を表示する\n-m --max-count =数:num | 1 つのファイルで {v} 行見つけたら、次のファイルに移る\n--max-depth =段:num | ディレクトリを {v} 段までたどる\n-r --recursive | 中のディレクトリもたどる（書かなくても同じ）\n--no-recursive | 中のディレクトリはたどらない\n--column | 合った位置（何文字目か）も表示する\n--heading | ファイルの名前を、行ごとではなく見出しとして表示する\n--break | ファイルごとに空行を入れる\n--full-name | 名前を、リポジトリのいちばん上からの形式で表示する\n--untracked | まだ追跡していない（git add したことのない）ファイルからも探す\n--no-index | Git で追跡していない場所のファイルから探す\n--exclude-standard | 無視する設定のファイルを除く\n--no-exclude-standard | 無視する設定のファイルからも探す\n--recurse-submodules | サブモジュールの中からも探す\n-a --text | 文字でないファイルも文字として扱う\n-I | 文字でないファイルを除く\n-z --null | 名前の後ろに、ヌル文字を付ける\n-O --open-files-in-pager [=プログラム:prog] | 見つかったファイルを、{v} で開く\n--threads =数:num | 同時に {v} 個の処理で探す\n--color [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 合った部分に色を付ける\n--no-color | 色を付けない', say: (x) => { const own = x.has('-e', '-f'); const files = own ? x.args : x.args.slice(1); const pat = own ? (x.has('-e') && !x.has('--and', '--or', '--not', '-f') ? x.join(x.vals('-e')) + (x.vals('-e').length > 1 ? ' のどれか' : '') : '指定したパターン') : x.arg(0); return pat ? `Git で管理しているファイル${files.length ? `（${x.join(files)}）` : ''}の中から、${pat} に合${x.has('-v') ? 'わない' : 'う'}${x.has('-l') ? 'ファイルの名前' : x.has('-c') ? '行の数' : '行'}を${x.has('-q') ? '探す（見つかったかだけを調べる）' : `${x.has('-n') ? '行番号付きで' : ''}表示する`}` : null; } },
      'hash-object': { sum: 'ファイルの中身から、Git が付ける番号（ハッシュ値）を計算して表示する', args: 'ファイル:path*', opts: '-w | 計算した中身を、リポジトリにも保存する\n-t =種類{blob:ファイル;tree:ディレクトリ;commit:コミット;tag:タグ} | 種類を {v} とみなす\n--stdin | 標準入力から読む\n--stdin-paths | ファイルの名前を、標準入力から読む\n--no-filters | 改行などを変換せずに計算する\n--path =場所:path | {v} に置いたファイルとみなして、変換を決める\n--literally | 形式に合わない中身でも計算する' },
      'diff-index': { sum: 'コミットと、作業中のファイルなどの違いを表示する（スクリプト向け）', given: ['コミット {1} と、作業中のファイルなどの違いを表示する（スクリプト向け）', 'コミット {1} と、作業中の {2} などの違いを表示する（スクリプト向け）'], args: 'コミット ファイル:path*', opts: withShared('* --cached | ステージした（git add した）ものと比べる\n* --quiet | 何も表示せず、違いがあるかだけを終了コードで返す\n--check | 衝突の目印（<<<<<<< など）や行末の空白が残っていないかを調べる\n--name-only | 名前だけを表示する', DIFF_OPTS)},
      'update-index': { sum: 'ステージの記録（インデックス）を、直接変える', given: ['{*} の、ステージの記録（インデックス）を直接変える'], args: 'ファイル:path*', opts: '* --refresh | ファイルの状態を調べ直す\n* --assume-unchanged | 変えても、変えていないものとみなす\n* --no-assume-unchanged | その扱いをやめる\n--skip-worktree | 手元だけの変更として、見ないようにする\n--no-skip-worktree | その扱いをやめる\n--chmod =実行{+x:できる;-x:できない} | 実行{v}ようにする\n-q | 途中の知らせを表示しない\n--add | まだ追跡していない（git add したことのない）ファイルも加える\n--remove | なくなったファイルを、記録からも消す\n--force-remove | ファイルが残っていても、記録から消す\n--replace | 名前がぶつかるものを、置き換える\n--really-refresh | 変えていないとみなす扱いにしたものも含めて、調べ直す\n--cacheinfo =情報 | 記録に {v}（モード,番号,名前）を直接入れる\n--index-info | 入れるものの一覧を、標準入力から読む\n--stdin | 対象の名前を、標準入力から読む\n-z | 標準入力の名前を、ヌル文字で区切る\n--ignore-missing | ないファイルがあっても、エラーにしない\n--index-version =版:num | 記録の形の版を {v} にする\n--untracked-cache | まだ追跡していない（git add したことのない）ファイルを調べた結果を覚えて、速くする\n--verbose | したことを表示する' },
      'symbolic-ref': { sum: '今のブランチの名前など、ほかの名前を指す名前を読む。または、変える', args: '名前 指す先?', opts: '--short | 短い名前で表示する\n-q --quiet | エラーを表示しない\n-d --delete | 名前を消す\n-m =理由 | 位置が変わった記録に、理由 {v} を残す', say: (x) => (x.has('-d') ? `名前 ${x.arg(0) || ''} を消す` : x.args.length === 1 ? `${x.arg(0)} が指しているブランチの名前を表示する` : x.args.length === 2 ? `${x.arg(0)} が指すものを ${x.arg(1)} に変える` : null) },
      'ls-tree': { sum: 'コミットの中にあるファイルの一覧を表示する', given: ['{1} の中にあるファイルの一覧を表示する'], args: 'コミット 場所:path*', opts: '* -r | 中のディレクトリも、すべて表示する\n* --name-only | 名前だけを表示する\n-l --long | 大きさも表示する\n-d | ディレクトリだけを表示する\n-t | 中のディレクトリをたどるとき、ディレクトリも表示する\n-z | 名前を、改行の代わりにヌル文字で区切る\n--name-status | 名前だけを表示する\n--object-only | 番号だけを表示する\n--full-name | 名前を、リポジトリのいちばん上からの形式で表示する\n--full-tree | 今いる場所に関係なく、全体に対して行う\n--abbrev [=長さ:num] | 番号を {v} 文字に短くする\n--format =形式 | {v} の形式で表示する' },
      'cat-file': { sum: 'Git が保存しているものの中身や種類を表示する', args: '番号か名前+', opts: '* -p | 中身を読みやすく表示する\n* -t | 種類を表示する\n-s | 大きさを表示する\n-e | あるかどうかだけを調べる\n--batch [=形式] | 番号を標準入力から受け取って、情報と中身を表示する\n--batch-check [=形式] | 番号を標準入力から受け取って、情報だけを表示する\n--batch-all-objects | 保存しているものすべてに対して行う\n--follow-symlinks | シンボリックリンクの先をたどる\n--textconv | 文字に直す設定を使って表示する\n--filters | 取り出すときと同じ変換をして表示する\n--path =場所:path | --textconv などで使う場所を {v} とみなす' },
      'for-each-ref': { sum: 'ブランチやタグを、決めた形式で一覧にする', given: ['{*} に合うブランチやタグを、決めた形式で一覧にする'], args: 'パターン*', opts: '* --format =形式 | {v} の形式で表示する\n* --sort =項目 | {v} の順に並べる（先頭に - を付けると逆の順）\n--count =数:num | {v} 個まで表示する\n--merged [=コミット] | {v} に取り込み済みのものだけを表示する（書かないと、今のコミット）\n--contains [=コミット] | {v} を含むものだけを表示する（書かないと、今のコミット）\n--no-contains [=コミット] | {v} を含まないものだけを表示する（書かないと、今のコミット）\n--no-merged [=コミット] | {v} に取り込んでいないものだけを表示する（書かないと、今のコミット）\n--points-at =コミット | {v} を指しているものだけを表示する\n--exclude =パターン | {v} に合うものを除く\n--ignore-case | 大文字と小文字を区別せずに、並べたり選んだりする\n--shell | 値を、シェルで使える形に引用符で囲む\n--python | 値を、Python で使える形に引用符で囲む\n--color [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 形の中の色の指定を使う' },
      'show-ref': { sum: 'ブランチやタグが指すコミットの番号を一覧で表示する', given: ['{*} に合うブランチやタグが指す、コミットの番号を表示する'], args: 'パターン*', opts: '* --verify | 名前を省かずに書いたものだけを調べる\n* -q --quiet | 何も表示せず、あるかどうかだけを調べる\n--tags | タグだけを表示する\n--heads --branches | ブランチだけを表示する\n--head | 今のコミット（HEAD）も表示する\n-d --dereference | タグが指す先のコミットも表示する\n-s --hash [=長さ:num] | 番号だけを表示する\n--exists | その名前があるかだけを調べる\n--abbrev [=長さ:num] | 番号を {v} 文字に短くする' },
      'merge-base': { sum: '2 つのブランチが分かれた所のコミットを調べる', args: 'コミット+', opts: '--is-ancestor | 1 つ目が 2 つ目に含まれているかだけを、終了コードで返す\n-a --all | 当てはまるものをすべて表示する\n--octopus | すべてに共通する、分かれた所を調べる\n--independent | ほかのものからたどれないコミットだけを表示する\n--fork-point | ブランチの昔の位置も使って、分かれた所を調べる', say: (x) => (x.args.length === 2 ? (x.has('--is-ancestor') ? `${x.arg(0)} が ${x.arg(1)} に含まれているかを調べる` : `${x.arg(0)} と ${x.arg(1)} が分かれた所のコミットの番号を表示する`) : null) },
      'rev-list': { sum: 'コミットの番号を新しい順に一覧で表示する', args: '範囲+ ファイル:path*', opts: withShared('* --count | 一覧の代わりに、数だけを表示する\n--objects | コミットのほかに、中のファイルやディレクトリの番号も表示する\n--disk-usage [=形式] | 一覧の代わりに、使っている量の合計を表示する\n--abbrev-commit | 番号を短く表示する\n--header | コミットの中身も、元の形のまま表示する\n--bisect | 範囲の真ん中にあたるコミットを表示する\n--since --after =日時 | {v} より新しいものだけに絞る\n--until --before =日時 | {v} より古いものだけに絞る\n* -n --max-count =数:num | {v} 個まで表示する\n--all | すべてのブランチとタグからたどる\n--reverse | 古い順に表示する\n--no-merges | マージしただけのコミットを除く\n--left-right | どちらの側のコミットかを印で示す', WALK_OPTS), say: (x) => (x.args.length ? `${x.join(x.args)} のコミットの${x.has('--count') ? '数' : '番号の一覧'}を表示する` : null) },
      'ls-remote': { sum: 'リモートにあるブランチとタグの一覧を、取ってこずに表示する', given: ['{1} にあるブランチとタグの一覧を、取ってこずに表示する', '{1} にあるブランチとタグのうち、{2} に合うものを、取ってこずに表示する'], args: 'リモート? パターン*', opts: '* --heads | ブランチだけを表示する\n* --tags | タグだけを表示する\n--exit-code | 合うものがなければ、終了コードを 2 にする\n-q --quiet | 接続先を表示しない\n--refs | タグの指す先などの、余分な行を表示しない\n--get-url | つながずに、リモートの URL だけを表示する\n--sort =項目 | {v} の順に並べる\n--symref | ほかの名前を指しているものは、その指す先も表示する\n--upload-pack =プログラム:filter | 相手のマシンで動かすプログラムを {v} にする' },
      'check-ignore': { sum: '.gitignore で無視しているファイルかを調べる', given: ['{*} が、.gitignore で無視しているファイルかを調べる'], args: 'ファイル:path+', opts: '* -v --verbose | どの設定で無視しているかも表示する\n-q --quiet | 何も表示せず、終了コードで返す\n--stdin | 名前を標準入力から読む\n-z | 名前を、改行の代わりにヌル文字で区切る\n-n --non-matching | 無視していないものも表示する（-v と使う）\n--no-index | もう管理しているファイルも調べる' },
      'count-objects': { sum: 'Git が保存しているものの数と、使っている量を表示する', args: '', opts: '* -v --verbose | まとめて圧縮したものも含めて、数と大きさを項目ごとに表示する\n* -H --human-readable | 大きさを読みやすい単位で表示する' },
      reflog: { sum: 'ブランチの位置が変わった記録を表示する（消したコミットを探すときに使う）', args: '操作か対象*', num: '{v} 件まで表示する', opts: '* -n --max-count =数:num | {v} 件まで表示する\n--all | すべてのブランチなどの記録を含める\n--date =形式 | 日時を {v} の形式で表示する（iso など）\n--expire =日時 | expire のとき、{v} より古いものを消す', say: (x) => (x.has('-n') || x.num ? `ブランチの位置が変わった記録を新しい順に ${x.has('-n') ? x.val('-n') : x.words([x.num])} 件まで表示する（消したコミットを探すときに使う）` : null) },
      'rev-parse': { modes: '--show-toplevel --git-dir --is-inside-work-tree --sq-quote --all --branches --tags --remotes --glob --disambiguate --git-common-dir --git-path --absolute-git-dir --is-inside-git-dir --is-bare-repository --is-shallow-repository --show-cdup --show-prefix --show-superproject-working-tree', sum: 'ブランチの名前などをコミットの番号に変えて表示する', args: '名前*', opts: '* --short [=長さ] | 短い番号で表示する\n* --abbrev-ref [=方式] | 番号ではなく、短い名前で表示する\n--show-toplevel | リポジトリのいちばん上の場所を表示する\n--verify | 1 つの名前が正しいか確かめる\n--git-dir | .git の場所を表示する\n--is-inside-work-tree | Git で管理している場所の中かを表示する\n-q --quiet | 正しくなくても、エラーを表示しない（--verify と使う）\n--sq-quote | 引数をシェルでそのまま使えるように引用符で囲んで表示する\n--default =名前 | 何も指定がなければ {v} を使う\n--prefix =場所:path | リポジトリの中の {v} にいるものとして動く\n--not | 結果の前に ^ を付ける（もう付いていれば外す）\n--symbolic | できるだけ、書いたままの名前で表示する\n--symbolic-full-name | refs/heads/main のような、省かない名前で表示する\n--all | すべてのブランチやタグを表示する\n--branches [=パターン:pattern] | ブランチを表示する\n--tags [=パターン:pattern] | タグを表示する\n--remotes [=パターン:pattern] | リモートのブランチを表示する\n--glob =パターン:pattern | 名前が {v} に合うブランチやタグを表示する\n--exclude =パターン:pattern | 名前が {v} に合うものを除く\n--disambiguate =文字 | 番号が {v} で始まるものをすべて表示する\n--path-format =形式{absolute:/ から書いた場所;relative:今いる所からの場所} | 場所を {v} で表示する\n--git-common-dir | 作業場所を分けていても、元の .git の場所を表示する\n--git-path =名前:path | .git の中の {v} の場所を表示する\n--absolute-git-dir | .git の場所を / から書いた形で表示する\n--is-inside-git-dir | .git の中にいるかを true か false で表示する\n--is-bare-repository | 作業するファイルのないリポジトリ（bare）かを true か false で表示する\n--is-shallow-repository | 履歴を途中までしか取ってきていないリポジトリかを true か false で表示する\n--show-cdup | リポジトリのいちばん上まで戻る道（../ など）を表示する\n--show-prefix | リポジトリのいちばん上から見た、今いる場所を表示する\n--show-superproject-working-tree | このリポジトリを中に入れている、外側のリポジトリの場所を表示する', say: (x) => (x.has('--show-toplevel') ? 'リポジトリのいちばん上の場所を表示する' : x.has('--git-dir') ? '.git の場所を表示する' : x.has('--is-inside-work-tree') ? '今いる場所が、Git で管理している場所の中かを表示する' : !x.args.length ? null : x.has('--abbrev-ref') ? (x.rawArg(0) === 'HEAD' ? '今のブランチの名前を表示する' : `${x.arg(0)} を短い名前で表示する`) : `${x.join(x.args)} の${x.has('--short') ? '短い' : ''}コミットの番号を${x.has('--verify') ? '、正しい名前かを確かめて' : ''}表示する`) },
      submodule: { say: (x) => ({ update: `サブモジュール（中に入れた別のリポジトリ）を、記録してある版にそろえる${x.args.some((a) => /--init/.test(a)) ? '（まだなら取ってくる）' : ''}`, add: `別のリポジトリ ${x.arg(1)} を、サブモジュールとして中に入れる`, init: 'サブモジュールを使えるようにする設定をする', status: 'サブモジュールの状態を表示する', sync: 'サブモジュールの取得元の URL を、設定ファイルに合わせる', foreach: 'サブモジュールの 1 つずつで、コマンドを実行する', deinit: 'サブモジュールを使わないようにする' }[x.rawArg(0)] || null), sum: 'サブモジュール（中に入れた別のリポジトリ）を、加えたり、新しくしたり、状態を調べたりする', args: '操作? その他*', opts: '-q --quiet | 途中の知らせを表示しない', passThrough: true },
      worktree: { sum: '1 つのリポジトリで、作業する場所をいくつも使う', args: '', subs: {
        add: { sum: '作業する場所を加える', args: '場所:path ブランチなど?', opts: '* -b =ブランチ | ブランチ {v} を新しく作って使う\n-B =ブランチ | ブランチ {v} を作り直して使う\n-f --force | ほかで使っているブランチでも進める\n-d --detach | ブランチを使わずに、コミットをそのまま開く', say: (x) => (x.args.length ? `${x.arg(0)} に${x.has('-b') ? `、新しいブランチ ${x.val('-b')} の` : x.args.length > 1 ? `、${x.arg(1)} の` : ''}作業する場所を作る` : null) },
        list: { sum: '作業する場所の一覧を表示する', args: '', opts: '--porcelain | プログラムで読みやすい形で表示する' },
        remove: { sum: '作業する場所を消す', given: ['作業する場所 {1} を消す'], args: '場所:path', opts: '-f --force | 変更が残っていても消す' },
        prune: { sum: 'なくなった場所の記録を消す', args: '', opts: '-n --dry-run | 実際には消さずに表示する\n-v --verbose | 途中でしていることも表示する' },
      } },
      bisect: { sum: '不具合が入ったコミットを、半分ずつ絞り込んで探す', args: '', opts: '', subs: {
        start: { sum: '不具合が入ったコミットを、半分ずつ絞り込んで探し始める', args: '不具合のあるコミット:ref? 不具合のないコミット:ref*', opts: '--term-new --term-bad =言葉 | bad の代わりに {v} と打つようにする\n--term-old --term-good =言葉 | good の代わりに {v} と打つようにする\n--no-checkout | ファイルは切り替えずに進める\n--first-parent | 取り込んだブランチの中のコミットは調べない', say: (x) => (x.args.length > 1 ? `${x.join(x.args.slice(1))} から ${x.arg(0)} までの間で、不具合が入ったコミットを、半分ずつ絞り込んで探し始める` : null) },
        good: { sum: '今のコミットには不具合がないと伝えて、次に進む', args: 'コミット:ref*', given: ['{*} には不具合がないと伝えて、次に進む'] },
        bad: { sum: '今のコミットには不具合があると伝えて、次に進む', args: 'コミット:ref?', given: ['{1} には不具合があると伝えて、次に進む'] },
        old: { sum: '今のコミットは変わる前だと伝えて、次に進む', args: 'コミット:ref*', given: ['{*} は変わる前だと伝えて、次に進む'] },
        new: { sum: '今のコミットは変わったあとだと伝えて、次に進む', args: 'コミット:ref?', given: ['{1} は変わったあとだと伝えて、次に進む'] },
        skip: { sum: '今のコミットは試せないので、飛ばす', args: 'コミット:ref*', given: ['{*} は試せないので、飛ばす'] },
        reset: { sum: '探すのをやめて、元のブランチに戻る', args: 'コミット:ref?', given: ['探すのをやめて、{1} に移る'] },
        run: { sum: 'コマンドが成功するか失敗するかで、不具合が入ったコミットを自動で探す', args: '実行するコマンド:cmd', style: 'posix', nest: 0, say: (x) => (x.nested ? '次のコマンドが成功するか失敗するかで、不具合が入ったコミットを自動で探す' : null) },
        log: 'これまでに試したコミットの記録を表示する',
        replay: { sum: '保存した記録のとおりに、やり直す', args: '記録のファイル:path', given: ['{1} に保存した記録のとおりに、やり直す'] },
        'visualize view': { sum: 'まだ疑わしいコミットの一覧を見る', args: '' },
        terms: '今使っている、good と bad に当たる言葉を表示する',
        next: '次に試すコミットに切り替える',
      } },
      describe: { say: (x) => (x.raw('--abbrev') === '0' ? `${x.args.length ? `${x.join(x.args)} から` : '今のコミットから'}、いちばん近いタグの名前を表示する` : null), also: '--tags --always --dirty --all --long --contains --exact-match --match --exclude', sum: 'いちばん近いタグを使って、コミットに分かりやすい名前を付けて表示する', given: ['{1} に、いちばん近いタグを使って分かりやすい名前を付けて表示する'], args: 'コミット*', opts: '* --tags | 説明のないタグも使う\n--always | タグがないときは、番号を表示する\n--dirty [=印] | 作業中の変更があれば印を付ける\n--abbrev =長さ:num | 番号を {v} 文字にする\n--all | タグだけでなく、ブランチなども使う\n--long | タグにぴったり合うときも、長い形で表示する\n--contains | 前ではなく、そのコミットを含むタグを探す\n--exact-match | ぴったり合うタグがあるときだけ表示する\n--match =パターン | 名前が {v} に合うタグだけを使う\n--exclude =パターン | 名前が {v} に合うタグを使わない\n--first-parent | マージのコミットでは、最初の親だけをたどる\n--candidates =数:num | タグの候補を {v} 個まで調べる\n--broken [=印] | リポジトリが壊れているとき、止まらずに印を付ける\n--debug | どう選んだかも表示する' },
      'ls-files': { also: '-s -t -v --exclude --exclude-from --directory --error-unmatch --with-tree', say: (x) => { const k = [x.has('-o') && (x.has('-i') ? '管理していない、無視する設定のファイル' : `管理していないファイル${x.has('--exclude-standard') ? '（無視する設定のものを除く）' : ''}`), x.has('-m') && '変更したファイル', x.has('-d') && '消したファイル', x.has('-u') && 'ぶつかったままのファイル', x.has('-c') && '管理しているファイル'].filter(Boolean); return `${x.args.length ? `${x.join(x.args)} に合う、` : ''}${k.length ? k.join('と、') : x.has('-i') ? '管理しているのに、無視する設定に合うファイル' : '管理しているファイル'}の一覧を表示する`; }, sum: '管理しているファイルの一覧を表示する', args: FILES, opts: '-o --others | 管理していないファイルを表示する\n-m --modified | 変更したファイルを表示する\n-d --deleted | 消したファイルを表示する\n--exclude-standard | .gitignore などの、通常の無視する設定を使う\n-i --ignored | 無視しているファイルだけを表示する\n-s --stage | 番号やモードも表示する\n-u --unmerged | ぶつかったままのファイルを表示する\n-k --killed | 切り替えるときにじゃまになるファイルを表示する\n-t | 状態の印を付ける\n-v | -t と同じ印を、変えていないとみなす扱いのものは小文字で付ける\n-z | 名前を、改行の代わりにヌル文字で区切る\n-f | 変わったかの知らせを使っているものを、小文字の印で示す\n-x --exclude =パターン | {v} に合うものを除く\n-X --exclude-from =ファイル:path | 除くパターンを {v} から読む\n--exclude-per-directory =ファイル名 | ディレクトリごとの {v} から、除くパターンを読む\n--directory | 管理していないものは、ディレクトリごとにまとめて表示する\n--no-empty-directory | 空のディレクトリを表示しない\n--error-unmatch | 指定した名前が管理されていなければ、エラーにする\n--full-name | 名前を、リポジトリのいちばん上からの形式で表示する\n--recurse-submodules | サブモジュールの中も表示する\n--eol | 改行の種類も表示する\n--deduplicate | 同じ名前を 1 つにまとめる\n--abbrev [=長さ:num] | 番号を {v} 文字に短くする\n--format =形式 | {v} の形式で表示する' },
      apply: { sum: '変更を書いたファイル（パッチ）を、作業中のファイルに当てる', args: 'パッチ:path*', opts: '* --check | 実際には当てずに、当てられるかだけを調べる\n* --stat | 実際には当てずに、変わる行数を表示する\n* --index | 次のコミットにも入れる\n* --cached | 作業中のファイルは変えずに、次のコミットにだけ入れる\n* -R --reverse | 逆向きに当てる（変更を取り消す）\n-3 --3way | そのまま当てられないときは、マージのやり方で当てる\n--reject | 当てられる所だけを当て、残りを .rej のファイルに書く\n--whitespace =扱い | 余分な空白の扱いを {v} にする\n-p =数:num | 名前の先頭から {v} 段分のディレクトリを除く\n-v --verbose | 進み具合を表示する\n--exclude =パターン | {v} に合うファイルには当てない\n--include =パターン | {v} に合うファイルにだけ当てる\n--directory =場所:path | ファイル名の前に {v} を付ける\n--numstat | 当てずに、増える行数と減る行数を表示する\n--summary | 当てずに、作るファイルなどのまとめを表示する\n--apply | --stat などと一緒に書いても、実際に当てる\n-N --intent-to-add | 新しいファイルを、あとで入れるものとして記録しておく\n--ignore-space-change --ignore-whitespace | 空白の違いを無視して当てる\n--unidiff-zero | 前後の行のないパッチも当てる\n--recount | パッチの中の行数の間違いを無視する\n--inaccurate-eof | ファイルの終わりの改行の違いを許す\n--unsafe-paths | 作業する場所の外のファイルにも当てる\n--allow-empty | 変更のないパッチでもエラーにしない\n--no-add | 増える行を無視する\n-z | --numstat の名前を、ヌル文字で区切る\n-q --quiet | 途中の知らせを表示しない', say: (x) => { const f = x.args.length ? `パッチ ${x.join(x.args)} ` : '受け取ったパッチ'; return x.has('--apply') && !x.has('--check') ? `${f}を、作業中のファイルに当てる` : x.has('--check') ? `ファイルは変えずに、${f}を当てられるかを調べる` : x.has('--numstat') ? `ファイルは変えずに、${f}で増える行数と減る行数を表示する` : x.has('--summary') ? `ファイルは変えずに、${f}で作るファイルなどのまとめを表示する` : x.has('--stat') ? `ファイルは変えずに、${f}で変わるファイルと行数を表示する` : `${f}を${x.has('--cached') ? '、ステージしたものにだけ' : '、作業中のファイルに'}${x.has('-R') ? '逆向きに' : ''}当てる${x.has('--index') ? '（次のコミットにも入れる）' : ''}`; } },
      am: { sum: 'メールの形のパッチ（format-patch で作ったもの）を当てて、コミットする', given: ['メールの形のパッチ {*} を当てて、コミットする'], args: 'パッチ:path*', opts: '* -3 --3way | そのまま当てられないときは、マージのやり方で当てる\n* --abort | やめて、元に戻す\n* --continue --resolved -r | ぶつかった所を直したあとで、続ける\n* --skip | 今のパッチを飛ばして続ける\n-s --signoff | 説明の最後に、自分の署名の行を付ける\n-q --quiet | 途中の知らせを表示しない\n-i --interactive | 当てる前に、1 つずつ確認する\n-n --no-verify | 当てる前の検査（フック）を動かさない\n--quit | 途中であることだけを忘れて、今の状態のまま終える\n--show-current-patch [=形式] | 今、当てているパッチの中身を表示する\n-k --keep | 件名の [ ] を残す\n--keep-non-patch | 件名の [ ] のうち、PATCH と書いたものだけを消す\n-m --message-id | メールの番号（Message-ID）を説明に残す\n--keep-cr | 行末の CR を残す\n--whitespace =扱い | 行末の空白の扱いを {v} にする（fix、warn など）\n--ignore-space-change --ignore-whitespace | 空白の違いを無視して当てる\n--directory =場所:path | ファイル名の前に {v} を付ける\n--exclude =パターン | {v} に合うファイルには当てない\n--include =パターン | {v} に合うファイルにだけ当てる\n--patch-format =形式 | パッチの形式を {v}（mbox など）とみなす\n--reject | 当てられない部分を、.rej のファイルに残す\n--allow-empty | 変更のないメールも、空のコミットにする\n--empty =扱い{stop:止まる;drop:飛ばす;keep:空のコミットにする} | 変更のないメールの扱いを「{v}」にする\n--committer-date-is-author-date | コミットした日時を、作った日時と同じにする\n--ignore-date | 作った日時を、今の日時にする\n-S --gpg-sign [=鍵] | 電子署名を付ける', modes: '--abort --continue --skip' },
      'format-patch': { sum: 'コミットを 1 つずつ、メールの形のパッチのファイルにする', given: ['{*} の範囲のコミットを 1 つずつ、メールの形のパッチのファイルにする'], args: '範囲*', num: '新しい順に {v} 個のコミットに対して行う', opts: withShared('* -o --output-directory =場所:path | {v} の中に作る\n* --stdout | ファイルを作らずに、標準出力に出す\n-s --signoff | 説明の最後に、自分の署名の行を付ける\n--cover-letter | 全体を説明するためのファイルも作る\n-v --reroll-count =版 | {v} 回目に送る版の印を付ける\n-n --numbered | 件名に [PATCH 1/3] のような番号を付ける\n-N --no-numbered | 件名に番号を付けない\n--start-number =番号:num | 番号を {v} から始める\n--numbered-files | ファイル名を番号だけにする\n--suffix =文字 | ファイル名の終わりを {v} にする\n--rfc | 件名を、意見を求める形（RFC PATCH）にする\n--subject-prefix =文字 | 件名の [ ] の中を {v} にする\n-k --keep-subject | 件名に [PATCH] を付けない\n--to =宛先 | To の行に {v} を付ける\n--cc =宛先 | Cc の行に {v} を付ける\n--from [=差出人] | From の行を {v} にする\n--in-reply-to =番号 | メール {v} への返信の形にする\n--add-header =行 | メールの見出しに {v} を足す\n--thread [=方式] | 1 つのつながったやり取りの形にする\n--attach [=区切り] | 変更の中身を、添付ファイルの形にする\n--inline [=区切り] | 変更の中身を、本文に出る添付ファイルの形にする\n--signature =文 | 終わりの署名を {v} にする\n--no-signature | 終わりの署名を付けない\n--signature-file =ファイル:path | 終わりの署名を {v} から読む\n--base =コミット | 元にしたコミット {v} の番号を書いておく\n--interdiff =コミット | 前の版 {v} からの違いも付ける\n--range-diff =範囲 | 前の版 {v} との、コミットごとの違いも付ける\n--ignore-if-in-upstream | 相手にもう同じ変更があるコミットを除く\n--zero-commit | コミットの番号を 0 にする\n--no-binary | 文字でないファイルは、変わったことだけを書く\n-q --quiet | 作ったファイルの名前を表示しない', DIFF_OPTS), say: (x) => (!x.args.length && x.num ? `新しい順に ${x.num} 個のコミットを、メールの形のパッチ${x.has('--stdout') ? 'にして、標準出力に出す' : 'のファイルにする'}` : null) },
      gc: { sum: 'リポジトリの中を整理して、小さくする', args: '', opts: '* --prune [=日時] | どこからも使われていない、{v} より古いものを消す\n* --aggressive | 時間をかけて、より小さくする\n--auto | 整理が必要なときだけする\n-q --quiet | 途中の知らせを表示しない\n--force | ほかで動いていても進める\n--keep-largest-pack | いちばん大きいパックファイルは、そのまま残す\n--cruft | 使われていないものを、1 つのファイルにまとめておく' },
      fsck: { sum: 'リポジトリの中が壊れていないかを調べる', given: ['{*} からたどれるものが壊れていないかを調べる'], args: '対象*', opts: '* --full | まとめたものの中も、すべて調べる\n* --lost-found | どこからも使われていないものを、.git/lost-found に書き出す\n--unreachable | どこからも使われていないものも表示する\n--no-dangling | どこからも使われていないものを表示しない\n--tags | タグの一覧も表示する\n--root | いちばん最初のコミットも表示する\n--cache | ステージした（git add した）ものも、たどる元にする\n--no-reflogs | 位置が変わった記録からだけたどれるものも、使われていないとみなす\n--connectivity-only | つながりだけを調べて、中身は調べない\n--strict | 古い書き方のものも誤りとする\n--dangling | どこからも使われていないものを表示する（書かなくても同じ）\n--name-objects | どこからたどれるかの名前も付ける\n--progress | 画面でなくても、進み具合を表示する' },
      mergetool: { sum: 'ぶつかった所を、マージのためのツールを開いて直す', given: ['{*} のぶつかった所を、マージのためのツールを開いて直す'], args: FILES, opts: '* -t --tool =道具 | 道具 {v} を使う\n-y --no-prompt | 1 つずつ確認しない' },
      difftool: { sum: '変更の中身を、比べるためのツールを開いて見る', given: ['{*} の変更の中身を、比べるためのツールを開いて見る'], args: 'コミットかファイル:path*', opts: withShared('* -t --tool =道具 | 道具 {v} を使う\n* -d --dir-diff | ディレクトリごとまとめて比べる\n* --staged --cached | ステージした（git add した）変更に対して行う\n-y --no-prompt | 1 つずつ確認しない\n-g --gui | 画面のある環境用の設定のツールを使う\n-x --extcmd =コマンド:script | {v} で違いを見る\n--tool-help | 使えるツールの一覧を表示する\n--trust-exit-code | ツールが失敗したら、そこで止まる\n--no-symlinks | 作業用のコピーを作るとき、シンボリックリンクを使わない', DIFF_OPTS)},
      cherry: { sum: 'まだ相手のブランチに入っていないコミットを調べる', given: ['まだ {1} に入っていない、今のブランチのコミットを調べる', 'まだ {1} に入っていない、{2} のコミットを調べる'], args: '相手? ブランチ?', opts: '* -v | コミットの説明も表示する' },
      'range-diff': { sum: '2 つのコミットの並びを比べて、違いを表示する', given: ['2 つのコミットの並び {1} を比べて、違いを表示する', '2 つのコミットの並び {1} と {2} を比べて、違いを表示する', '{1} から分かれた、{2} と {3} のコミットの並びを比べて、違いを表示する'], args: '範囲*', opts: withShared('--no-dual-color | 色を、普通の違いの付け方にする\n--creation-factor =割合:num | 別のコミットとみなす目安を {v} % にする\n--left-only | 1 つ目の範囲に関わるものだけを表示する\n--right-only | 2 つ目の範囲に関わるものだけを表示する\n-s --no-patch | 変更の中身を表示しない\n--stat [=幅] | ファイルごとの行数を表示する', DIFF_OPTS)},
      whatchanged: { sum: 'コミットの履歴を、変えたファイルと一緒に表示する', given: ['{*} のコミットの履歴を、変えたファイルと一緒に表示する'], args: '範囲かファイル:path*', opts: withShared('-p --patch | 変更の中身も表示する\n--stat [=幅] | 行数も表示する', WALK_OPTS, LOG_OPTS, DIFF_OPTS)},
      notes: { sum: 'コミットに付けたメモを、表示したり、加えたり、消したりする', args: '操作? 対象や値*', opts: '-m =文 | メモを {v} にする\n--ref =名前 | メモの置き場所を {v} にする', say: (x) => (/^(?:list|show)?$/.test(x.rawArg(0) || '') ? 'コミットに付けたメモを表示する' : ({ add: 'コミットにメモを付ける', append: 'コミットのメモに書き足す', edit: 'コミットのメモを編集する', remove: 'コミットのメモを消す' })[x.rawArg(0)] || null) },
      'sparse-checkout': { sum: '作業する場所に、リポジトリの一部だけを出しておく', args: '操作? 場所*', opts: '--cone | ディレクトリの単位で選ぶ\n--no-cone | パターンで選ぶ', say: (x) => ({ set: `作業する場所に、${x.join(x.args.slice(1)) || '選んだもの'} だけを出す`, add: `作業する場所に、${x.join(x.args.slice(1)) || '選んだもの'} も出す`, list: '作業する場所に出しているものの一覧を表示する', init: 'リポジトリの一部だけを出せるようにする', disable: '作業する場所に、すべてのファイルを出す', reapply: '一部だけを出すルールを、もう一度当てはめる' }[x.rawArg(0)] || null) },
      'filter-branch': { sum: 'ブランチの履歴のすべてのコミットを、コマンドを動かしながら作り直す', given: ['{*} の履歴のすべてのコミットを、コマンドを動かしながら作り直す'], args: '範囲*', opts: '--tree-filter =コマンド:script | ファイルを {v} で変える\n--index-filter =コマンド:script | ステージの記録（インデックス）を {v} で変える\n--msg-filter =コマンド:script | 説明を {v} で変える\n--env-filter =コマンド:script | 作者や日時を {v} で変える\n--subdirectory-filter =場所:path | {v} の中だけの履歴にする\n--prune-empty | 中身のなくなったコミットを除く\n-f --force | 前に残したバックアップがあっても始める' },
      bundle: { sum: '履歴を 1 つのファイルにまとめて、ネットワークなしで渡せるようにする', args: '操作 ファイル:path 範囲*', opts: '--all | すべてのブランチとタグを入れる', say: (x) => ({ create: `履歴を ${x.arg(1) || '〈ファイル〉'} にまとめる`, verify: `${x.arg(1) || '〈ファイル〉'} が使えるかを調べる`, 'list-heads': `${x.arg(1) || '〈ファイル〉'} に入っているブランチなどの一覧を表示する`, unbundle: `${x.arg(1) || '〈ファイル〉'} の中身をリポジトリに取り込む` }[x.rawArg(0)] || null) },
      maintenance: { sum: 'リポジトリの手入れ（整理など）をする', args: '操作', opts: '--task =作業 | 作業 {v} だけをする\n--auto | 必要なときだけする', say: (x) => ({ run: 'リポジトリの手入れ（整理など）をする', start: 'リポジトリの手入れを、決まった時間に自動でするようにする', stop: 'リポジトリの自動の手入れをやめる', register: 'このリポジトリを、自動の手入れの対象にする', unregister: 'このリポジトリを、自動の手入れの対象から外す' }[x.rawArg(0)] || null) },
      prune: { sum: 'どこからも使われていないものを、リポジトリの中から消す', given: ['どこからも使われていないデータを消す（{*} からたどれるものは残す）'], args: '対象*', opts: '* -n --dry-run | 実際には消さず、消えるものを表示する\n-v --verbose | 消したものを表示する\n--expire =日時 | {v} より古いものだけを消す\n--progress | 画面でなくても、進み具合を表示する' },
      repack: { sum: 'リポジトリの中のものを、まとめ直して小さくする', args: '', opts: '* -a | すべてを 1 つにまとめる\n* -d | まとめ終えて不要になったものを消す\n-A | -a と同じで、使われていないものはばらして残す\n-q --quiet | 途中の知らせを表示しない\n-f | 違いの計算をやり直す\n-F | 違いの計算を、はじめからすべてやり直す\n-l --local | ほかから借りているものは対象にしない\n-n | 相手のサーバー用の一覧を更新しない\n-k --keep-unreachable | 使われていないものも、まとめた中に残す\n-b --write-bitmap-index | 速く数えるための索引も作る\n--window =数:num | 違いを探す相手を {v} 個にする\n--depth =段:num | 違いを {v} 段まで重ねる\n--window-memory =大きさ | 違いを探すときのメモリを {v} までにする\n--threads =数:num | 同時に {v} 個の処理で進める\n--max-pack-size =大きさ | 1 つのファイルを {v} までにする\n--cruft | 使われていないものを、別のファイルにまとめる' },
      'pack-refs': { sum: 'ブランチやタグの記録を 1 つのファイルにまとめる', args: '', opts: '--all | すべてに対して行う\n--prune | まとめたあとで、元の小さなファイルを消す（書かなくても同じ）\n--no-prune | まとめたあとも、元の小さなファイルを残す' },
      'update-ref': { sum: 'ブランチなどの名前が指すコミットを、直接変える', given: [null, '{1} が指すコミットを {2} に変える'], args: '名前 コミット? 今のコミット?', opts: '-d | 名前を消す\n-m =理由 | 記録に理由 {v} を残す\n--stdin | 変えるものを標準入力から読む\n--no-deref | ほかの名前を指しているとき、その名前そのものを変える', say: (x) => (x.has('-d') && x.args.length ? `${x.arg(0)} を消す` : null) },
      'commit-tree': { sum: 'ファイルの一覧（ツリー）から、コミットを直接作る（スクリプト向け）', args: 'ツリー', opts: '-p =親 | 親のコミットを {v} にする\n-m =文 | 説明を {v} にする\n-F =ファイル:path | 説明を {v} から読む' },
      'write-tree': { sum: 'ステージしたものから、ファイルの一覧（ツリー）を作る（スクリプト向け）', args: '', opts: '--prefix =場所 | {v} の中だけに絞る' },
      'read-tree': { sum: 'ファイルの一覧（ツリー）を、ステージしたものとして読み込む（スクリプト向け）', args: 'ツリー*', opts: '-m | 今のものと合わせる\n-u | 作業中のファイルも変える\n--reset | 今のものを捨てて読み込む\n--empty | 空にする\n--prefix =場所 | {v} の中に読み込む\n-i | 作業中のファイルを見ない\n-v | 進み具合を表示する' },
      'checkout-index': { sum: 'ステージした（git add した）中身を、ファイルに書き出す（スクリプト向け）', given: ['ステージした（git add した）{*} の中身を、ファイルに書き出す（スクリプト向け）'], args: 'ファイル:path*', opts: '-a --all | すべてを書き出す\n-f --force | もうあるファイルも置き換える\n--prefix =前に付ける文字 | 書き出す名前の前に {v} を付ける\n--stage =番号 | ぶつかっているとき、{v} 番の版を書き出す\n--temp | 一時ファイルに書き出す\n-u --index | 記録も新しくする\n-q --quiet | エラーを表示しない\n-z | 名前をヌル文字で区切る\n--stdin | 名前を標準入力から読む' },
      'merge-file': { sum: '3 つのファイルを比べて、両方の変更を 1 つ目のファイルに合わせる', given: [null, null, '{1} に、{2} から {3} への変更を合わせる'], args: '今のもの:path 元のもの:path 相手のもの:path', opts: '-p --stdout | 1 つ目のファイルは変えずに、標準出力に出す\n-q --quiet | ぶつかっても知らせない\n--ours | ぶつかった所は、今のものを使う\n--theirs | ぶつかった所は、相手のものを使う\n--union | ぶつかった所は、両方を残す\n-L =名前 | ぶつかった所の目印（<<<<<<< など）に付ける名前を {v} にする\n--diff3 | ぶつかった所に、元の中身も書く\n--zdiff3 | ぶつかった所に、元の中身も短くまとめて書く\n--marker-size =長さ:num | 印の長さを {v} 文字にする\n--object-id | ファイルではなく、Git が保存している番号で指定する' },
      'diff-tree': { sum: '2 つのコミットなどの違いを表示する（スクリプト向け）', given: ['{1} で変わったファイルを表示する（スクリプト向け）', '{1} と {2} の違いを表示する（スクリプト向け）'], args: 'コミット*', opts: withShared('-r | 中のディレクトリもたどる\n-p | 変更の中身を表示する\n--name-only | 名前だけを表示する\n--name-status | 名前と変え方だけを表示する\n--no-commit-id | コミットの番号を表示しない\n--stat [=幅] | 行数を表示する\n--root | 最初のコミットも、空からの変更として表示する\n-m | マージのコミットも含める\n--diff-filter =種類 | 変え方が {v} のものだけを表示する', DIFF_OPTS)},
      'diff-files': { sum: '作業中のファイルと、ステージした（git add した）ものの違いを表示する（スクリプト向け）', given: ['{*} の、作業中のファイルとステージした（git add した）ものの違いを表示する（スクリプト向け）'], args: 'ファイル:path*', opts: withShared('--quiet | 何も表示せず、違いがあるかだけを終了コードで返す\n--name-only | 名前だけを表示する\n-p | 変更の中身を表示する\n--ignore-submodules [=範囲] | サブモジュールの変更を無視する', DIFF_OPTS)},
      'name-rev': { sum: 'コミットの番号を、ブランチやタグを使った名前で表示する', args: 'コミット*', opts: '--name-only | 名前だけを表示する\n--tags | タグだけを使う\n--refs =パターン | {v} に合う名前だけを使う\n--exclude =パターン | {v} に合う名前を使わない\n--all | たどれるコミットすべてを表示する\n--always | 名前が見つからないときは、短い番号を表示する\n--annotate-stdin | 標準入力の中の番号に、名前を書き足す' },
      'verify-commit': { sum: 'コミットの電子署名を確かめる', args: 'コミット+', opts: '-v --verbose | 中身も表示する\n--raw | gpg の結果をそのまま表示する' },
      'verify-tag': { sum: 'タグの電子署名を確かめる', args: 'タグ+', opts: '-v --verbose | 中身も表示する\n--raw | gpg の結果をそのまま表示する' },
      stripspace: { sum: '受け取った文から、余分な空白と空の行を除いて出力する', args: '', opts: '-s --strip-comments | コメントの行も除く\n-c --comment-lines | すべての行をコメントにする' },
      'interpret-trailers': { say: (x) => (x.has('--trailer') ? `${x.args.length ? x.join(x.args) : '受け取ったコミットの説明'} の最後に、${x.vals('--trailer').join('、')} の行を足${x.has('--in-place') ? 'す' : 'して表示する'}` : null), also: '--in-place', sum: 'コミットの説明の最後にある「名前: 値」の行を読む。または、足す', given: ['{*} の最後にある「名前: 値」の行を読む。または、足す'], args: 'ファイル:path*', opts: '--trailer =行 | {v} の行を足す\n--parse | ある行だけを表示する\n--in-place | ファイルを直接書き換える\n--trim-empty | 値のない行を消す\n--where =場所 | 新しい行を入れる場所を {v} にする（after、end など）\n--if-exists =扱い | 同じ行があるときの扱いを {v} にする\n--if-missing =扱い | 同じ行がないときの扱いを {v} にする\n--only-trailers | 終わりの行だけを表示する\n--only-input | 設定から行を足さない\n--unfold | 何行にも分かれた値を、1 行にまとめる' },
      rerere: { sum: 'ぶつかった所をどう直したかを覚えて、次に同じことが起きたときに使う', args: '操作? 場所*', opts: '', say: (x) => ({ status: '直し方を覚えようとしているファイルを表示する', diff: 'ぶつかった所を直している途中の変更を表示する', remaining: 'まだ直っていないファイルを表示する', clear: '直している途中の記録を捨てる', forget: '覚えた直し方を忘れる', gc: '古い直し方の記録を消す' }[x.rawArg(0)] || null) },
      var: { sum: 'git が使う値（作者の名前や、使うエディターなど）を表示する', given: ['git が使う値 {1} を表示する'], args: '名前?', opts: '-l | すべて表示する' },
      help: { sum: 'git の使い方を表示する', given: ['git の {1} の使い方を表示する'], args: 'サブコマンド?', opts: '-a --all | サブコマンドの一覧をすべて表示する\n-g --guides | 案内の文書の一覧を表示する\n-m --man | マニュアルを、端末で表示する\n-w --web | マニュアルを、Web ブラウザで表示する\n-i --info | マニュアルを、info の形式で表示する' },
      lfs: { sum: '大きなファイルを別の場所に置いて管理する（Git LFS）', args: '操作 対象*', opts: '', say: (x) => ({ install: 'Git LFS（大きなファイルを別の場所に置く仕組み）を使えるようにする', track: x.args.length > 1 ? `${x.join(x.args.slice(1))} に合うファイルを、Git LFS で管理する` : 'Git LFS で管理しているパターンの一覧を表示する', untrack: `${x.join(x.args.slice(1))} を Git LFS で管理するのをやめる`, pull: 'Git LFS のファイルを取ってきて、作業中のファイルに置く', fetch: 'Git LFS のファイルを取ってくる', push: 'Git LFS のファイルを送る', 'ls-files': 'Git LFS で管理しているファイルの一覧を表示する', status: 'Git LFS のファイルの状態を表示する', prune: '不要になった、手元の Git LFS のファイルを消す' }[x.rawArg(0)] || null) },
      archive: { say: (x) => (x.args.length ? `${x.arg(0)} の時のファイルを${x.args.length > 1 ? `（${x.join(x.args.slice(1))} だけ）` : ''}${x.has('-o') ? `、${x.val('-o')} に` : ''}まとめる` : null), sum: 'コミットの時のファイルを 1 つのファイルにまとめる', args: 'コミット:text ファイル:path*', opts: '* -o --output =ファイル:path | {v} に書き込む\n* --format =形式 | {v} の形式（tar、zip など）にする\n--prefix =場所 | 中の名前の先頭に {v} を付ける\n-l --list | 使える形の一覧を表示する\n--remote =リポジトリ | 離れた所のリポジトリ {v} から作る\n--add-file =ファイル:path | 管理していないファイル {v} も加える\n--worktree-attributes | 作業中の .gitattributes の設定も使う\n--mtime =日時 | ファイルの更新した日時を {v} にする' },
      shortlog: { shortOptional: ['-w'], sum: 'コミットの履歴を作者ごとにまとめて表示する', given: ['{*} のコミットの履歴を、作者ごとにまとめて表示する'], args: '範囲*', opts: withShared('* -s --summary | 件数だけを表示する\n* -n --numbered | 件数の多い順に並べる\n-e --email | メールアドレスも表示する\n--group =項目 | 作者の代わりに {v} ごとにまとめる\n-w [=幅] | 行を折り返す', WALK_OPTS)},
    },
  });
  // --no-force のように、no- を付けて取り消せる操作。右は、no- を付けた形がないオプションで、付けるとエラーになる（git 2.43 で動かして確かめた）
  const gitOp = (/** @type {string} */ path) => path.split('/').reduce((s, n) => s.subMap.get(n), root.CommandDict.get('git'));
  for (const line of `
    cherry-pick revert: --abort --continue --skip --quit
    blame: --date --first-parent --since --reverse
    add stash stash/push stash/pop stash/apply stash/drop remote/add remote/prune remote/set-url remote/get-url worktree/add worktree/list worktree/prune worktree/remove notes show-ref switch remote rm mv hash-object symbolic-ref ls-remote check-ignore count-objects describe gc fsck prune pack-refs update-ref write-tree merge-file name-rev verify-commit verify-tag:
    init: --shared
    clone: --ipv4 --ipv6
    status: --find-renames
    commit: --trailer
    push: --ipv4 --ipv6
    pull: --ff-only --unshallow
    fetch: --unshallow --refetch --refmap --ipv4 --ipv6
    checkout: --ours --theirs
    restore: --ours --theirs
    branch: --all --remotes --merged --contains
    merge: --ff-only --file
    rebase: --interactive --continue --abort --skip --quit --edit-todo --show-current-patch --empty --stat --merge --apply
    reset: --soft --mixed --hard --keep --merge
    tag: --message --delete --list --verify --contains --merged
    clean: --exclude
    config: --bool --int --path --bool-or-int --expiry-date
    grep: --and --or --not --max-depth
    update-index: --refresh --assume-unchanged --skip-worktree --chmod --really-refresh --cacheinfo --index-info --stdin
    ls-tree: --name-only --long --name-status --object-only --format
    cat-file: --batch --batch-check --batch-all-objects --textconv --filters
    for-each-ref: --merged --contains
    merge-base: --is-ancestor --octopus --independent --fork-point
    ls-files: --exclude-standard --exclude --exclude-from --full-name --format
    apply: --exclude --include --whitespace --directory
    am: --abort --continue --resolved --skip --quit --show-current-patch --allow-empty --empty
    repack: --max-pack-size
    read-tree: --prefix
    checkout-index: --stage
    stripspace: --strip-comments --comment-lines
    interpret-trailers: --parse
    help: --all --guides
    archive: --mtime
  `.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const [names, firm] = line.split(':');
    for (const n of names.split(' ')) gitOp(n).negate = `${firm} `;
  }
  // blame には、短く書けない名前（--date など、log と同じもの）が混じっている
  Object.assign(gitOp('blame'), { whole: true, loose: ' --no-incremental --no-score-debug --no-show-stats --no-contents ' });
  // -a と -u は、どちらを含めるかを決める同じ設定なので、あとに書いたほうになる
  for (const n of ['stash', 'stash/push']) gitOp(n).twins = ['--all', '--include-untracked'];
  // log や diff の仲間。--merges --no-merges のように、no- を付けた形が取り消しにならないもの（keeps）もある
  const NO_NEG = ('after all all-match ancestry-path anchored author author-date-order before bisect boundary branches break-rewrites cached check cherry cherry-mark cherry-pick children color-words count date ' +
    'date-order diff-algorithm diff-filter dirstat disk-usage dst-prefix encoding exclude expire extended-regexp find-object find-renames first-parent fixed-strings format full-history glob grep ' +
    'header histogram ignore-all-space ignore-blank-lines ignore-cr-at-eol ignore-matching-lines ignore-space-at-eol ignore-space-change ignore-submodules index inline inter-hunk-context ' +
    'invert-grep irreversible-delete keep-subject left-right line-prefix max-count merge-base minimal name-only name-status not numstat objects oneline only-untracked output output-directory parents ' +
    'patch-with-stat patience perl-regexp pickaxe-all pickaxe-regex pretty raw reflog regexp-ignore-case relative-date remotes reverse root shortstat simplify-by-decoration since skip src-prefix ' +
    'staged stdin subject-prefix submodule tags topo-order unified until walk-reflogs word-diff word-diff-regex ws-error-highlight').split(' ');
  /** @type {Record<string, string>} */
  const LOOSE = {
    'rev-list': '--no-graph --no-show-signature --no-progress --no-filter --no-object-names --no-commit-header',
    'diff-tree': '--no-quiet --no-show-signature --no-abbrev-commit',
    'stash/show': '--no-quiet',
    'format-patch': '--no-filename-max-length --no-description-file --no-creation-factor --no-cover-from-description --no-progress --no-force-in-body-from',
  };
  for (const line of `
    log show whatchanged: binary cc committer left-only right-only stat summary
    rev-list: committer left-only right-only
    diff difftool diff-index diff-tree diff-files stash/show range-diff: binary stat summary
    format-patch: summary
    shortlog: left-only right-only
    reflog:
  `.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const [names, more] = line.split(':');
    for (const n of names.split(' ')) {
      Object.assign(gitOp(n), {
        negate: ` ${[...NO_NEG, ...more.split(' ').filter(Boolean)].map((w) => `--${w}`).join(' ')} `,
        keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ',
        whole: true,
        // 名前を短く書くとエラーになる。range-diff と shortlog は、短く書けるものが混じる
        exact: !/^(?:range-diff|shortlog)$/.test(n),
        // 辞書にないもののうち、no- を付けた形があるもの
        loose: ` --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes ${LOOSE[n] || ''} `,
      });
    }
  }

  // ---------- docker ----------

  const IMG = 'イメージ';
  const CON = 'コンテナ+';
  const RUN = `
      * -d --detach | 裏で動かし、コンテナの番号を表示する
      * -i --interactive | キーボードなどからの入力を、中のコマンドに渡す（-t と一緒に付けて、対話で使う）
      * -t --tty | 端末につないだときと同じ状態にする（プロンプトや色が出る。-i と一緒に付けて、対話で使う）
      * --rm | 終わったら、コンテナを自動で消す
      * --name =名前 | コンテナの名前を {v} にする
      * -p --publish =公開:ports | {v}
      * -v --volume =つなげる場所:volume | {v}
      * -e --env =変数=値 | 環境変数 {v} を渡す
      * -w --workdir =場所:path | コンテナの中の作業する場所を {v} にする
      -u --user =ユーザー | ユーザー {v} として動かす
      --network =ネットワーク | ネットワーク {v} につなぐ
      --restart =方針{no:起動し直さない;always:いつも;unless-stopped:自分で止めたとき以外;on-failure:失敗したとき} | 終わったときに起動し直すかを {v} にする
      --env-file =ファイル:path | 環境変数を {v} から読む
      -P --publish-all | イメージが使うポートを、すべて空いているポートで公開する
      --entrypoint =コマンド | はじめに動かすコマンドを {v} に替える
      -h --hostname =名前 | コンテナのホスト名を {v} にする
      -m --memory =大きさ | メモリを {v} までにする
      --cpus =数 | CPU を {v} 個分までにする
      --mount =設定 | {v} の設定で、場所をつなげる
      --privileged | ホストのほとんどすべてを操作できる、強い権限を渡す
      -l --label =ラベル | ラベル {v} を付ける
      --link =コンテナ | 別のコンテナ {v} につなぐ（古い書き方）
      --add-host =名前:アドレス | {v} を hosts に書き足す
      --init | 終わったプロセスの後始末をする小さなプロセスを、コンテナの最初に動かす
      --pull =いつ | イメージを取りに行くのを {v} にする
      --platform =種類 | {v} の種類のイメージを使う
      --cap-add =権限 | 権限 {v} を加える
      --gpus =数 | GPU を {v} 使えるようにする
      --read-only | コンテナの中のファイルを読むだけにする
      --shm-size =大きさ | 共有メモリの大きさを {v} にする
    -a --attach =種類 | {v}（stdin、stdout、stderr）を、今の画面につなぐ
    --blkio-weight =重み:num | ディスクの読み書きの優先度を {v} にする
    --cap-drop =権限 | root の特別な権限 {v} を外す
    --cgroup-parent =名前 | 資源のグループ {v} の下に置く
    --cidfile =ファイル:path | コンテナの番号を {v} に書き込む
    --cpu-shares =重み:num | CPU の割り当ての重みを {v} にする
    --cpuset-cpus =番号 | 使う CPU を {v} だけにする
    --cpu-period =マイクロ秒:num | CPU の時間を区切る長さを {v} にする
    --cpu-quota =マイクロ秒:num | 1 つの期間（--cpu-period）の間に使える CPU の時間を {v} にする
    --detach-keys =キー | つないだまま離れるときのキーを {v} にする
    --device =機器 | ホストの機器 {v} を使えるようにする
    --device-read-bps =機器:速さ | 機器から読む速さの上限を {v} にする
    --device-write-bps =機器:速さ | 機器に書く速さの上限を {v} にする
    --device-read-iops =機器:回数 | 機器から読む回数の上限を {v} にする
    --device-write-iops =機器:回数 | 機器に書く回数の上限を {v} にする
    --dns =アドレス | DNS サーバーを {v} にする
    --dns-search =ドメイン | 短い名前のあとに補うドメインを {v} にする
    --dns-option =設定 | DNS の設定 {v} を使う
    --domainname =ドメイン | コンテナのドメインの名前を {v} にする
    --expose =ポート | ポート {v} を使うことを、ほかのコンテナに示す（外には出さない）
    --group-add =グループ | グループ {v} にも入れる
    --ip =アドレス | コンテナの IP アドレスを {v} にする
    --ip6 =アドレス | コンテナの IPv6 のアドレスを {v} にする
    --ipc =方式 | 共有メモリなどを分ける範囲を {v} にする（host、container:名前 など）
    --label-file =ファイル:path | ラベルを {v} から読む
    --log-driver =方式 | ログの残し方を {v} にする（json-file、journald など）
    --log-opt =設定 | ログの設定 {v} を使う
    --mac-address =アドレス | MAC アドレスを {v} にする
    --memory-reservation =大きさ | メモリが足りないとき、{v} まで減らすようにする
    --memory-swap =大きさ | メモリとスワップを合わせた上限を {v} にする
    --memory-swappiness =値:num | スワップの使いやすさを {v}（0 から 100）にする
    --network-alias =名前 | ネットワークの中での別の名前を {v} にする
    --oom-kill-disable | メモリが足りなくても、強制で終わらせない
    --oom-score-adj =値:num | メモリが足りないときの、終わらせやすさを {v} にする
    --pid =方式 | プロセスの番号を分ける範囲を {v} にする（host など）
    --pids-limit =数:num | 動かせるプロセスの数の上限を {v} にする
    --security-opt =設定 | 安全のための設定 {v} を使う
    --sig-proxy | 受け取ったシグナルを、中のプロセスに渡す（書かなくても同じ）
    --stop-signal =シグナル | 止めるときのシグナルを {v} にする
    --stop-timeout =秒数:num | 止めるとき、{v} 秒待ってから強制で終わらせる
    --storage-opt =設定 | 保存する場所の設定 {v} を使う
    --sysctl =名前=値 | カーネルの設定 {v} を、コンテナの中で使う
    --tmpfs =場所 | {v} を、メモリ上の一時的な置き場所にする
    --ulimit =種類=値 | 使える量の上限を {v} にする
    --userns =方式 | ユーザーの番号を分ける範囲を {v} にする
    --uts =方式 | ホストの名前を分ける範囲を {v} にする
    --volume-driver =方式 | ボリュームの保存の方式を {v} にする
    --volumes-from =コンテナ | コンテナ {v} と同じボリュームを使う
  `;
  const C_RUN = { also: '--name -p -v --network', sum: 'イメージから新しいコンテナを作って、動かす', style: 'posix', nest: 1, nestNote: 'コンテナの中で実行する', args: `${IMG} 実行するコマンド:cmd`, opts: RUN, say: (x) => `イメージ ${x.arg(0) || ''} から新しいコンテナを作って、${x.has('-d') ? '裏で' : x.has('-i') && x.has('-t') ? '端末から操作できる形で' : ''}動かす${x.nested ? '。中で実行するのは次のコマンド' : ''}${x.has('--rm') ? '（終わったら消す）' : ''}` };
  const C_EXEC = { sum: '動いているコンテナの中で、コマンドを実行する', style: 'posix', nest: 1, nestNote: 'コンテナの中で実行する', args: 'コンテナ 実行するコマンド:cmd', opts: '* -i --interactive | キーボードなどからの入力を、中のコマンドに渡す（-t と一緒に付けて、対話で使う）\n* -t --tty | 端末につないだときと同じ状態にする（プロンプトや色が出る。-i と一緒に付けて、対話で使う）\n* -u --user =ユーザー | ユーザー {v} として実行する\n* -e --env =変数=値 | 環境変数 {v} を渡す\n* -w --workdir =場所:path | 中の {v} で実行する\n-d --detach | 裏で実行する', say: (x) => `動いているコンテナ ${x.arg(0) || ''} の中で、次のコマンドを実行する` };
  const C_PS = { sum: 'コンテナの一覧を表示する（指定しないと、動いているものだけ）', args: '', opts: '* -a --all | 止まっているコンテナも表示する\n* -q --quiet | 番号だけを表示する\n* -f --filter =条件 | {v} に合うものだけを表示する\n-n --last =数:num | 最後に作った {v} 個を表示する\n-l --latest | 最後に作った 1 つを表示する\n-s --size | 大きさも表示する\n--format =形式 | {v} の形式で表示する\n--no-trunc | 長い所を省略しない', say: (x) => `${x.has('-a') ? '止まっているものも含めて、コンテナ' : '動いているコンテナ'}${x.has('-f') ? `のうち、${x.vals('-f').join(' と ')} に合うもの` : ''}の${x.has('-q') ? '番号' : '一覧'}を表示する` };
  // docker logs の --since と --until。1h は 1 時間前、日付はその日時
  /** @param {string} v @param {(v: string) => string} code */
  const agoText = (v, code) => { const m = /^(\d+)([smh])$/.exec(v); return m ? `${m[1]} ${{ s: '秒', m: '分', h: '時間' }[m[2]]}前` : `${code(v)} `; };
  const C_LOGS = { sum: 'コンテナが出力したログを表示する', args: 'コンテナ', opts: '* -f --follow | 新しく出たログをそのまま表示し続ける\n* -n --tail =行数 | 最後の {v} 行だけを表示する\n* -t --timestamps | 日時も表示する\n--since =日時 | {v} 以降のログだけを表示する\n--until =日時 | {v} までのログだけを表示する', say: (x) => { const n = x.raw('--tail'); return `${x.args.length ? `コンテナ ${x.join(x.args)} の` : ''}${x.raw('--since') ? `、${agoText(x.raw('--since'), x.code)}からの` : ''}${x.raw('--until') ? `${x.raw('--since') ? '' : '、'}${agoText(x.raw('--until'), x.code)}までの` : ''}ログを${n && n !== 'all' ? `最後の ${x.val('--tail')} 行${x.has('-f') ? 'から' : 'だけ'}` : ''}表示${x.has('-f') ? 'し続ける（Ctrl+C で終わる）' : 'する'}`; } };
  // -a（すべて）は、podman にだけある
  const onlyPodman = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => (info.name === 'docker' && info.opts.some((/** @type {any} */ o) => o.key === '-a') ? `${C('docker')} の ${C(info.path.map((/** @type {any} */ p) => p.name).join(' '))} に ${C('-a')} はないので、エラーになり、何もしない（${C('podman')} にだけある）` : '');
  const C_RM = { fail: onlyPodman, say: (x) => (x.has('-a') && !x.args.length ? `コンテナを、すべて消す${x.has('-f') ? '（動いていても、止めて消す）' : ''}` : null), sum: 'コンテナを消す', args: CON, opts: '* -f --force | 動いていても、止めて消す\n-a --all | すべてのコンテナを消す（podman だけ）\n* -v --volumes | コンテナに付いている、名前のないボリュームも消す' };
  const C_STOP = { sum: 'コンテナを止める', args: CON, opts: '-t --timeout --time =秒数:num | {v} 秒待っても止まらなければ、強制的に終わらせる' };
  const C_PRUNE = { sum: '止まっているコンテナをすべて消す', args: '', opts: '-f --force | 確認しない' };
  const I_LS = { sum: '手元にあるイメージの一覧を表示する', given: ['手元にあるイメージのうち、{1} の一覧を表示する'], args: 'イメージ?', opts: '* -a --all | 途中で作られたイメージも表示する\n* -q --quiet | 番号だけを表示する\n-f --filter =条件 | {v} に合うものだけを表示する\n--format =形式 | {v} の形式で表示する' };
  const I_RM = { fail: onlyPodman, say: (x) => (x.has('-a') && !x.args.length ? 'イメージを、すべて消す' : x.args.length ? `イメージ ${x.join(x.args)} を消す` : null), sum: 'イメージを消す', args: 'イメージ+', opts: '* -f --force | 使われていても消す\n-a --all | すべてのイメージを消す（podman だけ）' };
  const I_BUILD = { also: '--no-cache --target --build-arg --pull', sum: 'Dockerfile から、イメージを作る', args: '場所:path', man: 'docker-build docker-image-build', opts: '* -t --tag =名前 | イメージの名前とタグを {v} にする\n* -f --file =ファイル:path | Dockerfile として {v} を使う\n* --no-cache | 前に作ったときの途中の結果を使わない\n* --build-arg =変数=値 | 作るときの変数 {v} を渡す\n--pull | 元にするイメージの新しいものをいつも取りに行く\n--target =段階 | {v} の段階まで作る\n--check | 作らずに、Dockerfile の書き方に、よくない所がないかを調べる\n--platform =種類 | {v} の種類のイメージを作る\n-q --quiet | 終わったら番号だけを表示する', say: (x) => `${x.val('-f') || 'Dockerfile'} から、イメージ${x.val('-t') ? ` ${x.val('-t')} ` : ''}を作る（使うファイルは ${x.arg(0) || '指定した場所'} から読む）` };
  // docker compose の --dry-run は、compose の後ろにも、down などの後ろにも書ける
  const tryable = (/** @type {Record<string, any>} */ subs) => Object.fromEntries(Object.entries(subs).map(([k, v]) => { const d = typeof v === 'string' ? { sum: v, args: '' } : v; return [k, { ...d, opts: `${d.opts ? `${d.opts}\n` : ''}--dry-run | 変えずに、することだけを表示する` }]; }));
  // サブコマンドより前に書けるオプション。docker は 29 の --help、podman は公式のマニュアルから。nerdctl は確かめていないので、ここにないオプションでも、エラーとは言わない
  // docker compose の、サブコマンドより前に書けるオプションのうち、説明のないもの（compose 2 の --help と、動かして確かめたもの）
  const COMPOSE_G = ' --all-resources --ansi= --compatibility --parallel= --progress= --verbose ';
  /** @type {Record<string, string>} */
  const ROOTS = {
    docker: ' --config= --context= -c= --debug -D --host= -H= --log-level= -l= --tls --tlscacert= --tlscert= --tlskey= --tlsverify --version -v ',
    podman: ' --cdi-spec-dir= --cgroup-manager= --config= --conmon= --connection= -c= --context= --events-backend= --hooks-dir= --host= -H= --identity= --imagestore= --log-level= --module= --network-cmd-path= --network-config-dir= --noout --out= --remote -r --root= --runroot= --runtime= --runtime-flag= --ssh= --storage-driver= --storage-opt= --syslog --tls-ca= --tls-cert= --tls-key= --tmpdir= --transient-store --url= --version -v --volumepath= ',
    nerdctl: ' --address= -a= -H= --host= --namespace= -n= --snapshotter= --storage-driver= --bridge-ip= --cgroup-manager= --cni-netconfpath= --cni-path= --data-root= --debug --debug-full --experimental --hosts-dir= --insecure-registry --version -v ',
  };
  add('docker podman nerdctl', {
    cat: 'dev',
    sum: 'コンテナ（アプリを動かすための、分けられた環境）を、作ったり、動かしたり、止めたりする',
    style: 'posix',
    args: '',
    subMan: (name) => `docker-${name}`,
    globals: ROOTS.docker + ROOTS.podman + ROOTS.nerdctl,
    roots: ROOTS,
    opts: '-H --host =接続先 | {v} の Docker につなぐ\n-c --context =名前 | 接続の設定 {v} を使う\n--connection =名前 | 接続の設定 {v} を使う\n--url =接続先 | {v} の Podman につなぐ\n-n --namespace =名前 | 名前空間 {v} のものを扱う\n-v --version | 版を表示する',
    subs: {
      run: C_RUN,
      exec: C_EXEC,
      ps: C_PS,
      logs: C_LOGS,
      stop: C_STOP,
      start: { sum: '止まっているコンテナを動かす', given: ['止まっているコンテナ {*} を動かす'], args: CON, opts: '-a --attach | 出力を表示する\n-i --interactive | 標準入力をつなぐ' },
      port: { sum: 'コンテナのポートが、このマシンのどのポートにつながっているかを表示する', args: 'コンテナ ポート?', given: ['コンテナ {1} のポートが、このマシンのどのポートにつながっているかを表示する', 'コンテナ {1} のポート {2} が、このマシンのどのポートにつながっているかを表示する'] },
      diff: { sum: 'コンテナの中で、作ったり変えたり消したりしたファイルの一覧を表示する', args: 'コンテナ' },
      wait: { sum: 'コンテナが止まるまで待って、終了コードを表示する', args: CON },
      pause: { sum: 'コンテナの中のプロセスを、すべて一時的に止める', args: CON },
      unpause: { sum: 'pause で止めたコンテナを、また動かす', args: CON, given: ['pause で止めたコンテナ {*} を、また動かす'] },
      restart: { sum: 'コンテナを起動し直す', args: CON, opts: '-t --timeout --time =秒数:num | {v} 秒待っても止まらなければ、強制的に終わらせる' },
      kill: { sum: 'コンテナをすぐに強制的に終わらせる', args: CON, opts: '-s --signal =シグナル | {v} のシグナルを送る' },
      rm: C_RM,
      images: I_LS,
      rmi: I_RM,
      pull: { say: (x) => (x.args.length ? `イメージ ${x.arg(0)} をレジストリ（Docker Hub など）から取ってくる` : null), sum: 'イメージをレジストリ（Docker Hub など）から取ってくる', args: 'イメージ', opts: '-a --all-tags | すべてのタグを取る\n-q --quiet | 途中の知らせを表示しない\n--platform =種類 | {v} の種類のものを取る' },
      push: { say: (x) => (x.args.length ? `イメージ ${x.arg(0)} をレジストリ（Docker Hub など）に送る` : null), sum: 'イメージをレジストリ（Docker Hub など）に送る', args: 'イメージ', opts: '-a --all-tags | すべてのタグを送る\n-q --quiet | 途中の知らせを表示しない' },
      build: I_BUILD,
      tag: { say: (x) => (x.args.length === 2 ? `イメージ ${x.arg(0)} に、別の名前 ${x.arg(1)} を付ける` : null), sum: 'イメージに、別の名前を付ける', args: '元のイメージ 新しい名前' },
      cp: { sum: 'コンテナと手元の間で、ファイルをコピーする', args: 'コピー元:path コピー先:path', opts: '-a --archive | 所有者などを保つ\n-L --follow-link | シンボリックリンクの先をコピーする', say: (x) => (x.args.length === 2 ? `${x.arg(0)} を ${x.arg(1)} へコピーする（: が付いているほうが、コンテナの中）` : null) },
      inspect: { say: (x) => (x.args.length ? `${x.join(x.args)} の${x.has('-f') ? `情報を、${x.val('-f')} の形式で` : '詳しい情報を、JSON で'}表示する` : x.has('-f') ? `コンテナやイメージの情報を、${x.val('-f')} の形式で表示する` : null), sum: 'コンテナやイメージの詳しい情報を、JSON で表示する', args: '対象+', opts: '* -f --format =形式 | {v} の形式で表示する\n-s --size | 大きさも表示する' },
      stats: { sum: 'コンテナが使っている CPU やメモリの量を表示し続ける（Ctrl+C で終わる）', args: 'コンテナ*', opts: '* --no-stream | 1 回だけ表示する\n* --format =形式 | {v} の形式で表示する\n-a --all | 止まっているものも表示する\n--no-trunc | 番号などを省略せずに表示する', say: (x) => (x.has('--no-stream') ? `${x.args.length ? `コンテナ ${x.join(x.args)}` : '動いているコンテナ'}が使っている CPU やメモリの量を 1 回だけ表示する` : null) },
      top: { say: (x) => (x.args.length ? `コンテナ ${x.arg(0)} の中で動いているプロセスを表示する` : null), sum: 'コンテナの中で動いているプロセスを表示する', args: 'コンテナ' },
      attach: { sum: '動いているコンテナに、画面をつなぐ', given: ['動いているコンテナ {1} に、画面をつなぐ'], args: 'コンテナ' },
      login: { sum: 'レジストリにログインする', args: 'サーバー?', opts: '-u --username =ユーザー | ユーザー名を {v} にする\n-p --password =パスワード | パスワードを {v} にする（ほかの人に見られることがある）\n--password-stdin | パスワードを標準入力から読む', say: (x) => `${x.args.length ? `レジストリ ${x.arg(0)} ` : 'Docker Hub '}に${x.has('-u') ? `ユーザー ${x.val('-u')} で` : ''}ログインする${x.has('--password-stdin') ? '（パスワードは標準入力から受け取る）' : ''}` },
      logout: { sum: 'レジストリからログアウトする', given: ['レジストリ {1} からログアウトする'], args: 'サーバー?' },
      info: 'Docker の設定や状態を表示する',
      version: 'Docker の版を表示する',
      rename: { sum: 'コンテナの名前を変える', given: ['コンテナ {1} の名前を変える', 'コンテナ {1} の名前を {2} に変える'], args: '今の名前 新しい名前' },
      commit: { say: (x) => (x.args.length ? `コンテナ ${x.arg(0)} の今の状態から、イメージ${x.args.length > 1 ? ` ${x.arg(1)} ` : ''}を作る` : null), sum: 'コンテナの今の状態から、イメージを作る', args: 'コンテナ 名前?', opts: '-m --message =文 | 説明を {v} にする' },
      save: { sum: 'イメージを 1 つのファイルに書き出す', args: 'イメージ+', opts: '* -o --output =ファイル:path | {v} に書き込む', say: (x) => (x.args.length ? `イメージ ${x.join(x.args)} を${x.has('-o') ? ` ${x.val('-o')} に` : '標準出力に'}書き出す（load で戻せる）` : null) },
      load: { sum: 'save で書き出したファイルから、イメージを読み込む', say: (x) => (x.has('-i') || x.from ? `save で書き出した ${x.has('-i') ? x.val('-i') : x.from} から、イメージを読み込む` : null), args: '', opts: '* -i --input =ファイル:path | {v} から読む\n-q --quiet | 途中の知らせを表示しない' },
      history: { say: (x) => (x.args.length ? `イメージ ${x.arg(0)} がどう作られたかを表示する` : null), sum: 'イメージがどう作られたかを表示する', args: 'イメージ', opts: '--no-trunc | 長い所を省略しない' },
      container: { sum: 'コンテナを、調べたり、作って動かしたり、消したりする', args: '', subs: { 'ls ps list': C_PS, run: C_RUN, exec: C_EXEC, logs: C_LOGS, stop: C_STOP, 'rm remove': C_RM, prune: C_PRUNE } },
      image: { sum: 'イメージを、調べたり、作ったり、消したりする', args: '', subs: { 'ls list': I_LS, 'rm remove': I_RM, build: { ...I_BUILD }, prune: { sum: '使われていない、名前のないイメージを消す', args: '', opts: '* -a --all | 名前があっても、使われていなければ消す\n--filter =条件 | {v} に合うものだけを消す（until=168h なら、作ってから 168 時間より古いもの）\n-f --force | 確認しない', say: (x) => `使われていない${x.has('-a') ? '' : '、名前のない'}イメージを${x.has('-a') ? 'すべて' : ''}消す${x.has('--filter') ? `（${x.val('--filter')} に合うものだけ）` : ''}` } } },
      volume: { sum: 'ボリューム（データを残しておく場所）を、調べたり、作ったり、消したりする', args: '', subs: { 'ls list': { sum: 'ボリュームの一覧を表示する', args: '', opts: '-q --quiet | 名前だけを表示する' }, create: { sum: 'ボリュームを作る', args: '名前?' }, 'rm remove': { sum: 'ボリュームを中のデータごと消す', args: '名前+', opts: '-f --force | なくてもエラーにしない' }, inspect: { sum: 'ボリュームの詳しい情報を表示する', args: '名前+' }, prune: { sum: '使われていない、名前のないボリュームを、中のデータごと消す', args: '', opts: '* -a --all | 名前のあるボリュームも含める\n-f --force | 確認しない' } } },
      network: { sum: 'コンテナをつなぐネットワークを、調べたり、作ったり、消したりする', args: '', subs: { 'ls list': { sum: 'ネットワークの一覧を表示する', args: '', opts: '-q --quiet | 番号だけを表示する' }, create: { sum: 'ネットワークを作る', args: '名前', opts: '-d --driver =種類 | 種類を {v} にする\n--subnet =範囲 | アドレスの範囲を {v} にする' }, 'rm remove': { sum: 'ネットワークを消す', args: '名前+' }, inspect: { sum: 'ネットワークの詳しい情報を表示する', args: '名前+' }, connect: { sum: 'コンテナをネットワークにつなぐ', given: [null, 'コンテナ {2} をネットワーク {1} につなぐ'], args: 'ネットワーク コンテナ' }, disconnect: { sum: 'コンテナをネットワークから外す', given: [null, 'コンテナ {2} をネットワーク {1} から外す'], args: 'ネットワーク コンテナ' }, prune: { sum: '使われていないネットワークをすべて消す', args: '', opts: '-f --force | 確認しない' } } },
      system: { sum: 'Docker 全体の使用量や情報を調べたり、使っていないものを消したりする', args: '', subs: { df: { sum: 'Docker が使っているディスクの量を表示する', args: '', opts: '-v --verbose | イメージ、コンテナ、ボリュームの 1 つずつについて、使っている量を表示する' }, prune: { sum: '使われていないコンテナ、ネットワーク、名前のないイメージなどを、まとめて消す', say: (x) => (x.has('-a') || x.has('--volumes') ? `止まっているコンテナ、使われていないネットワーク、${x.has('-a') ? '使われていないすべてのイメージ' : '名前のないイメージ'}${x.has('--volumes') ? '、使われていないボリューム（中のデータごと）' : ''}などを、まとめて消す` : null), args: '', opts: '* -a --all | 名前があっても、使われていないイメージは消す\n* --volumes | 使われていない、名前のないボリュームも、中のデータごと消す\n-f --force | 確認しない' }, info: 'Docker の設定や状態を表示する' } },
      update: { sum: 'コンテナの、使えるメモリなどの上限を変える', args: 'コンテナ+', opts: '* -m --memory =大きさ | メモリを {v} までにする\n* --cpus =数 | CPU を {v} 個分までにする\n* --pids-limit =数 | プロセスとスレッドを {v} 個までにする（-1 で上限なし）\n* --restart =方針{no:起動し直さない;always:いつも;unless-stopped:自分で止めたとき以外;on-failure:失敗したとき} | 終わったときに起動し直すかを {v} にする\n--memory-swap =大きさ | メモリとスワップを合わせて {v} までにする\n-c --cpu-shares =数:num | CPU を分け合うときの割合を {v} にする' },
      context: { sum: '接続先（どの Docker を操作するか）を、調べたり、切り替えたりする', args: '', subs: { show: '今使っている接続先の名前を表示する', 'ls list': { sum: '接続先の一覧を表示する', args: '', opts: '-q --quiet | 名前だけを表示する' }, use: { sum: '接続先を切り替える', args: '名前' }, inspect: { sum: '接続先の詳しい情報を表示する', args: '名前*' } } },
      buildx: { globals: ' --builder= -D --debug ', sum: '新しい仕組み（BuildKit）でイメージを作る。ほかの種類の CPU 向けにも作れる', noman: true, args: '', subs: { 'build b': { ...I_BUILD, man: undefined, noman: true, opts: `${I_BUILD.opts}\n* --push | できたイメージをレジストリに送る\n* --load | できたイメージを手元の docker で使えるようにする\n--cache-from =場所 | 前に作ったときの途中の結果を {v} から読む\n--cache-to =場所 | 途中の結果を {v} に残す\n--builder =名前 | {v} という名前の作る環境を使う\n--progress =形式{plain:すべての行;tty:画面を書き換えながら} | 進み具合を {v} の形式で表示する\n--secret =設定 | イメージに残さずに、秘密の値 {v} を渡す\n-o --output =先 | できたものを {v} に出す`, say: (x) => `${I_BUILD.say(x)}${x.has('--platform') ? `。${x.val('--platform')} 向け` : ''}${x.has('--push') ? '。できたらレジストリに送る' : ''}` }, 'ls list': '作る環境の一覧を表示する', create: { sum: '作る環境を加える', args: '名前*', opts: '--name =名前 | 名前を {v} にする\n--use | 加えた環境を使うようにする\n--driver =種類 | {v} の仕組みで動かす\n--bootstrap | 加えたあと、すぐに動かす' }, use: { sum: '使う環境を切り替える', args: '名前' }, inspect: { sum: '作る環境の詳しい情報を表示する', args: '名前?', opts: '--bootstrap | 動いていなければ、先に動かす' }, rm: { sum: '作る環境を消す', args: '名前*' }, prune: { sum: '途中の結果（キャッシュ）を消す', args: '', opts: '-a --all | 使っているもののほかをすべて消す\n-f --force | 確認しない' }, bake: { sum: 'ファイルに書いたとおりに、いくつものイメージをまとめて作る', given: ['ファイルに書いたとおりに、{*} のイメージをまとめて作る'], args: '作るもの*', opts: '-f --file =ファイル:path | {v} を読む\n--push | できたイメージをレジストリに送る\n--print | 作らずに、設定を表示する' } } },
      compose: { also: '-f -p', sum: '設定ファイル（compose.yaml）に書いた、いくつものコンテナをまとめて動かしたり、止めたりする', style: 'posix', noman: true, globals: COMPOSE_G, args: '', opts: '-v --version | 版を表示する\n* -f --file =ファイル:path | 設定ファイルとして {v} を使う\n* -p --project-name =名前 | プロジェクト（コンテナをまとめる単位）の名前を {v} にする\n* --profile =名前 | プロファイル {v} を付けたサービスも含める\n--env-file =ファイル:path | 環境変数を {v} から読む\n--project-directory =場所:path | 作業する場所を {v} にする\n--dry-run | 変えずに、することだけを表示する', subs: tryable({ run: { also: '--rm --build -d', say: (x) => (x.nested && x.args.length ? `サービス ${x.arg(0)} のコンテナを新しく作って、1 回だけ次のコマンドを動かす` : null), sum: 'サービスのコンテナを新しく作って、1 回だけコマンドを動かす', given: ['サービス {1} のコンテナを新しく作って、既定のコマンドを 1 回だけ動かす'], style: 'posix', nest: 1, nestNote: 'コンテナの中で実行する', args: 'サービス 実行するコマンド:cmd', opts: '* --rm | 終わったら、コンテナを自動で消す\n* --build | 動かす前に、イメージを作る\n* -P --service-ports | 設定ファイルに書いたポートを公開する\n* -e --env =変数=値 | 環境変数 {v} を渡す\n* -d --detach | 裏で動かす\n--no-deps | つながりのある、ほかのサービスを動かさない\n--entrypoint =コマンド | はじめに動かすコマンドを {v} に替える\n--name =名前 | コンテナの名前を {v} にする\n-p --publish =公開:ports | {v}\n-u --user =ユーザー | ユーザー {v} として動かす\n-v --volume =つなげる場所:volume | {v}\n-w --workdir =場所:path | 中の作業する場所を {v} にする\n-T --no-tty | 端末を用意しない（パイプでつなぐときに使う）' }, cp: { sum: 'サービスのコンテナと手元の間で、ファイルをコピーする', given: [null, '{1} を {2} へコピーする（: が付いているほうが、サービスのコンテナの中）'], args: '元:path 先:path', opts: '-a --archive | 所有者なども引き継ぐ\n-L --follow-link | シンボリックリンクの先をコピーする' }, ls: { sum: '動いているプロジェクト（コンテナをまとめる単位）の一覧を表示する', args: '', opts: '-a --all | 止まっているものも表示する' }, top: { say: (x) => (x.args.length ? `コンテナ ${x.arg(0)} の中で動いているプロセスを表示する` : null), sum: 'コンテナの中で動いているプロセスを表示する', args: 'サービス*' }, images: { sum: '使っているイメージの一覧を表示する', args: 'サービス*' }, rm: { sum: '止まっているコンテナを消す', args: 'サービス*', opts: '-f --force | 確認しない\n-s --stop | 動いていれば、止めてから消す\n-v --volumes | 名前のないボリュームも消す' }, kill: { sum: 'コンテナを強制的に終わらせる', args: 'サービス*', opts: '-s --signal =シグナル:signal | {v} を送る' }, up: { also: '-d --build --remove-orphans --force-recreate --no-deps --scale --abort-on-container-exit --wait --pull --renew-anon-volumes',  sum: 'コンテナを作って、まとめて動かす', args: 'サービス*', opts: '* -d --detach | 裏で動かす\n* --build | 動かす前に、イメージを作る\n--force-recreate | 変わっていなくても、コンテナを作り直す\n--remove-orphans | 設定ファイルにないコンテナを消す' }, down: { say: (x) => `${x.args.length ? `サービス ${x.join(x.args)} の` : ''}コンテナを止めて消す。ネットワークも消す${x.has('-v') ? '。ボリュームも、中のデータごと消す' : ''}${x.has('--rmi') ? '。イメージも消す' : ''}`, sum: 'コンテナを止めて消す。ネットワークも消す', args: 'サービス*', opts: '* -v --volumes | ボリュームも中のデータごと消す\n--rmi =種類 | イメージも消す（all か local）\n--remove-orphans | 設定ファイルにないコンテナも消す' }, ps: { sum: 'コンテナの一覧を表示する', args: 'サービス*', opts: '-a --all | 止まっているものも表示する\n-q --quiet | 番号だけを表示する' }, logs: { sum: 'ログを表示する', args: 'サービス*', opts: '* -f --follow | 新しく出たログをそのまま表示し続ける\n-n --tail =行数 | 最後の {v} 行だけを表示する\n-t --timestamps | 日時も表示する', say: (x) => { const n = x.raw('--tail'); return `${x.args.length ? `サービス ${x.join(x.args)} の` : ''}ログを${n && n !== 'all' ? `最後の ${x.val('--tail')} 行${x.has('-f') ? 'から' : 'だけ'}` : ''}表示${x.has('-f') ? 'し続ける（Ctrl+C で終わる）' : 'する'}`; } }, exec: { say: (x) => (x.args.length ? `動いているサービス ${x.arg(0)} の中で、${x.nested ? '次のコマンドを実行する' : 'コマンドを実行する'}` : null), sum: '動いているサービスの中で、コマンドを実行する', style: 'posix', nest: 1, nestNote: 'コンテナの中で実行する', args: 'サービス 実行するコマンド:cmd', opts: '-T --no-TTY | 端末を用意しない（パイプでつなぐときに使う）\n-u --user =ユーザー | ユーザー {v} として実行する' }, build: { sum: 'イメージを作る', args: 'サービス*', opts: '--no-cache | 前に作ったときの途中の結果を使わない' }, stop: { sum: 'コンテナを止める（消さない）', args: 'サービス*' }, start: { sum: '止めたコンテナを動かす', args: 'サービス*' }, restart: { sum: 'コンテナを起動し直す', args: 'サービス*' }, pull: { sum: 'イメージを取ってくる', args: 'サービス*' }, config: '設定ファイルを読んで、最後の形式を表示する' }) },
    },
  });

  add('openssl', {
    cat: 'dev',
    sum: '証明書や鍵を作ったり、中身を調べたりする。ファイルの暗号化もできる',
    style: 'posix',
    args: '',
    subMan: (name) => `${name === 's_client' ? 'openssl-s_client' : `openssl-${name}`}`,
    opts: '',
    subs: {
      x509: { say: (x) => { const what = [['-dates', '使える期間'], ['-enddate', '期限'], ['-subject', '誰の証明書か'], ['-issuer', '誰が出した証明書か'], ['-fingerprint', '指紋'], ['-text', '中身'], ['-serial', '番号'], ['-startdate', '使い始めの日'], ['-pubkey', '公開鍵'], ['-subject_hash', '持ち主の名前から計算したハッシュ値'], ['-issuer_hash', '発行した相手の名前から計算したハッシュ値'], ['-purpose', '使える用途']].filter((o) => x.has(o[0])).map((o) => o[1]); return what.length ? `${x.val('-in') || `${x.input}受け取った証明書`} の${what.join('と')}を表示する`.replace('証明書 の', '証明書の') : null; }, sum: '証明書の中身を表示する。または、形を変える', style: 'long', args: '', opts: '* -in =ファイル:path | {v} から読む\n* -text | 中身を読める形で表示する\n* -noout | 証明書そのものは出力しない\n* -dates | 使える期間を表示する\n* -subject | 誰の証明書かを表示する\n* -issuer | 誰が出した証明書かを表示する\n-enddate | 期限を表示する\n-startdate | 使い始めの日を表示する\n-hash -subject_hash | 証明書の持ち主の名前から計算したハッシュ値を表示する（証明書を置くときの名前に使う）\n-issuer_hash | 発行した相手の名前から計算したハッシュ値を表示する\n-pubkey | 公開鍵を取り出して表示する\n-purpose | 使える用途を表示する\n-modulus | 公開鍵の数の部分を表示する\n-email | メールアドレスを表示する\n-sha256 | 指紋などの計算に SHA-256 を使う\n-CA =ファイル:path | {v} の認証局で署名する\n-CAkey =ファイル:path | 認証局の秘密鍵を {v} から読む\n-CAcreateserial | 番号を記録するファイルがなければ作る\n-extfile =ファイル:path | 拡張の項目を {v} から読む\n-extensions =名前 | 設定ファイルの {v} の部分にある拡張の項目を付ける\n-signkey -key =ファイル:path | {v} の鍵で、自分で署名する\n-fingerprint | 指紋（ハッシュ値）を表示する\n-serial | 番号を表示する\n-out =ファイル:path | {v} に書き込む\n-inform =形式 | 読むファイルの形式を {v} にする\n-outform =形式 | 書くファイルの形式を {v} にする\n-checkend =秒数:num | {v} 秒後までに期限が切れるかを調べる\n-ext =項目 | 拡張の項目 {v} を表示する\n-req | 証明書ではなく、証明書の要求を読む\n-days =日数:num | 作る証明書を {v} 日使えるようにする' },
      req: { say: (x) => { const make = x.has('-newkey') && x.has('-keyout') ? `秘密鍵 ${x.val('-keyout')} と、` : ''; const out = x.has('-out') ? ` ${x.val('-out')} ` : ''; if (x.has('-x509')) { const note = [x.has('-days') ? `${x.raw('-days')} 日使える` : '', x.has('-nodes', '-noenc') ? '秘密鍵は暗号化しない' : ''].filter(Boolean).join('。'); return `${make}自分で署名した証明書${out}を作る${note ? `（${note}）` : ''}`; } return x.has('-new') || make ? `${make}証明書の要求（CSR）${out.trimStart()}を作る` : null; }, sum: '証明書の要求（CSR）を作る。または、中身を表示する', style: 'long', args: '', opts: '* -new | 新しい要求を作る\n* -x509 | 要求の代わりに、自分で署名した証明書を作る\n* -newkey =種類 | 新しい鍵を {v} の種類で作る\n* -nodes | 秘密鍵を暗号化しない（古い書き方。今は -noenc）\n* -keyout =ファイル:path | 秘密鍵を {v} に書き込む\n* -out =ファイル:path | 結果を {v} に書き込む\n* -days =日数:num | -x509 のとき、{v} 日使える証明書にする\n-noenc | 秘密鍵を暗号化しない\n-key =ファイル:path | 秘密鍵 {v} を使う\n-in =ファイル:path | {v} から読む\n-subj =名前 | 証明書の持ち主の名前を {v} にする\n-text | 中身を読める形で表示する\n-noout | 要求そのものは出力しない\n-config =ファイル:path | 設定ファイルとして {v} を使う\n-addext =拡張 | 拡張 {v} を加える' },
      s_client: { say: (x) => (x.has('-connect') ? `${x.val('-connect')} に TLS でつないで、証明書などを調べる` : null), sum: 'TLS（https など）でサーバーにつないで、証明書などを調べる', style: 'long', args: '接続先?', opts: '* -connect =ホスト:ポート | {v} につなぐ\n* -servername =名前 | サーバーの名前（SNI）として {v} を伝える\n* -showcerts | サーバーが送ってきた証明書をすべて表示する\n-starttls =種類 | {v} の手順で、途中から暗号化に切り替える\n-brief | 短く表示する\n-CAfile =ファイル:path | {v} の認証局で確かめる\n-tls1_2 | TLS 1.2 を使う\n-tls1_3 | TLS 1.3 を使う\n-quiet | 証明書などの情報を表示しない\n-host =ホスト | {v} につなぐ（今は -connect を使う）\n-port =番号:num | {v} 番につなぐ（今は -connect を使う）\n-proxy =ホスト:ポート | プロキシ {v} を通してつなぐ\n-unix =ファイル:path | ソケットファイル {v} につなぐ\n-4 | IPv4 だけを使う\n-6 | IPv6 だけを使う\n-noservername | サーバーの名前（SNI）を伝えない\n-cert =ファイル:path | 自分の側の証明書として {v} を使う\n-key =ファイル:path | 自分の側の秘密鍵として {v} を使う\n-cert_chain =ファイル:path | 自分の側の証明書と一緒に送る、途中の証明書を {v} から読む\n-pass =渡し方 | 秘密鍵のパスワードを {v} の方法で受け取る\n-verify =段数:num | サーバーの証明書を {v} 段まで確かめる\n-verify_return_error | 証明書に問題があれば、つながずに終わる\n-verify_quiet | 確かめた結果は、エラーだけを表示する\n-verify_hostname =名前 | 証明書の名前が {v} に合うかも確かめる\n-verify_ip =アドレス | 証明書の IP アドレスが {v} に合うかも確かめる\n-CApath =場所:path | ディレクトリ {v} の中の認証局で確かめる\n-CRL =ファイル:path | 取り消された証明書の一覧として {v} を使う\n-crl_check | 証明書が取り消されていないかも確かめる\n-reconnect | 同じサーバーに 5 回つなぎ直す\n-prexit | 終わるときに、セッションの情報を表示する\n-state | つなぐ手順の進み具合を表示する\n-debug | やり取りの中身を 16 進数でも表示する\n-msg | やり取りの種類を表示する\n-trace | やり取りの中身を詳しく表示する\n-msgfile =ファイル:path | -msg や -trace の結果を {v} に書き込む\n-crlf | 改行を CRLF にして送る\n-ign_eof | 入力が終わっても、つないだままにする\n-no_ign_eof | 入力が終わったら、接続を切る\n-nocommands | Q や R で始まる行も、命令として扱わずに送る\n-psk =鍵 | 前もって決めた鍵 {v}（16 進数）を使う\n-psk_identity =名前 | 前もって決めた鍵の名前を {v} にする\n-cipher =方式 | TLS 1.2 までの暗号の方式を {v} にする\n-ciphersuites =方式 | TLS 1.3 の暗号の方式を {v} にする\n-curves =種類 | 使える曲線の種類を {v} にする\n-groups =種類 | 使える鍵交換の種類を {v} にする\n-sigalgs =方式 | 使える署名の方式を {v} にする\n-alpn =名前 | 使う通信の種類の候補として {v} を伝える（h2,http/1.1 など）\n-tlsextdebug | サーバーが送ってきた TLS の拡張を表示する\n-status | 証明書が取り消されていないかの確認結果（OCSP）も送ってもらう\n-sess_out =ファイル:path | セッションの情報を {v} に書き込む\n-sess_in =ファイル:path | 前のセッションの情報を {v} から読んで、再開する\n-keylogfile =ファイル:path | 暗号を解くための鍵を {v} に書き足す（Wireshark などで使う）\n-no_ticket | つなぎ直すための切符（セッションチケット）を使わない\n-no_ssl3 | SSL 3.0 を使わない\n-no_tls1 | TLS 1.0 を使わない\n-no_tls1_1 | TLS 1.1 を使わない\n-no_tls1_2 | TLS 1.2 を使わない\n-no_tls1_3 | TLS 1.3 を使わない\n-tls1 | TLS 1.0 を使う\n-tls1_1 | TLS 1.1 を使う\n-dtls | TLS の代わりに DTLS（UDP の上の TLS）を使う\n-dtls1_2 | DTLS 1.2 を使う\n-min_protocol =版 | {v} より古い版を使わない\n-max_protocol =版 | {v} より新しい版を使わない' },
      rand: { say: (x) => (x.args.length ? `予測できない、ランダムなデータを ${x.arg(0)} バイト作って${x.has('-base64') ? '、Base64 の文字で' : x.has('-hex') ? '、16 進数で' : ''}${x.has('-out') ? `、${x.val('-out')} に書き込む` : '出力する'}` : null), sum: '予測できない、ランダムなデータを作る', style: 'long', args: 'バイト数:num', opts: '* -base64 | Base64 の文字で出力する\n* -hex | 16 進数で出力する\n-out =ファイル:path | {v} に書き込む' },
      genrsa: { sum: 'RSA の秘密鍵を作る', say: (x) => `${x.args.length ? `${x.arg(0)} ビットの ` : ''}RSA の秘密鍵を作${x.has('-out') ? 'る' : 'って出力する'}`, style: 'long', args: 'ビット数:num?', opts: '* -out =ファイル:path | {v} に書き込む\n-aes256 | 秘密鍵を AES-256 で暗号化する' },
      enc: { sum: 'ファイルを、パスワードや鍵で暗号化する。または、元に戻す', style: 'long', args: '', opts: '* -aes-256-cbc | AES-256（CBC 方式）を使う\n-aes-128-cbc | AES-128（CBC 方式）を使う\n-aes-256-ctr | AES-256（CTR 方式）を使う\n* -d | 暗号化したものを元に戻す\n-e | 暗号化する（書かなくても同じ）\n* -in =ファイル:path | {v} から読む\n* -out =ファイル:path | {v} に書き込む\n* -pbkdf2 | パスワードから鍵を作る方法を、今の安全なものにする\n-iter =回数:num | パスワードから鍵を作るときの計算を {v} 回繰り返す\n-salt | ランダムな値を混ぜる（書かなくても同じ）\n-base64 -a | Base64 の文字で読み書きする\n-A | Base64 の文字を 1 行にする\n-pass =渡し方 | パスワードを {v} の方法で受け取る\n-k =パスワード | パスワードを {v} にする（ほかの人に見られることがある）\n-K =鍵 | 鍵を 16 進数の {v} にする\n-iv =値 | 初期化ベクトル（IV）を 16 進数の {v} にする', say: (x) => { const from = x.val('-in') || `${x.input}受け取ったもの`; const to = x.has('-out') ? `、${x.val('-out')} に書き込む` : '出力する'; const coded = x.has('-aes-256-cbc', '-aes-128-cbc', '-aes-256-ctr'); return x.has('-base64') && !coded ? `${from} を Base64 ${x.has('-d') ? 'から元に戻して' : 'の文字にして'}${to}` : x.has('-d') ? `暗号化した ${from} を元に戻して${to}`.replace('した 受', 'した、受') : `${from} を暗号化して${to}`; } },
      'dgst sha256 sha1 sha512 md5': { sum: 'ファイルのハッシュ値（中身が同じかを確かめるための値）を表示する', given: ['{*} のハッシュ値（中身が同じかを確かめるための値）を表示する'], style: 'long', args: 'ファイル:path*', opts: '* -sha256 | SHA-256 で計算する\n* -sha512 | SHA-512 で計算する\n-sha1 | SHA-1 で計算する\n-md5 | MD5 で計算する\n* -sign =鍵:path | 秘密鍵 {v} で電子署名を作る\n* -verify =鍵:path | 公開鍵 {v} で電子署名を確かめる\n-signature =署名:path | 確かめる署名のファイルを {v} にする\n-hmac =鍵 | 鍵 {v} を使った値（HMAC）を計算する\n-out =ファイル:path | {v} に書き込む\n-binary | 文字にせずに、そのまま出力する\n-hex | 16 進数で出力する\n-r | sha256sum と同じ形で表示する', say: (x) => (x.has('-verify') ? `${x.join(x.args) || '受け取ったもの'} の電子署名を、公開鍵 ${x.val('-verify')} で確かめる` : x.has('-sign') ? `${x.join(x.args) || '受け取ったもの'} の電子署名を、秘密鍵 ${x.val('-sign')} で作${x.has('-out') ? `り、${x.val('-out')} に書き込む` : 'って出力する'}` : null) },
      pkcs12: { sum: '証明書と秘密鍵をまとめたファイル（.p12、.pfx）を作る。または、中身を取り出す', style: 'long', args: '', opts: '* -export | まとめたファイルを作る\n* -in =ファイル:path | {v} から読む\n* -out =ファイル:path | {v} に書き込む\n* -inkey =鍵:path | 秘密鍵 {v} を入れる\n-certfile =ファイル:path | {v} の証明書も入れる\n-name =名前 | 名前を {v} にする\n* -nokeys | 秘密鍵を出力しない\n* -nocerts | 証明書を出力しない\n-nodes -noenc | 秘密鍵を暗号化しない\n-info | 中身の情報を表示する\n-noout | 中身を出力しない\n-clcerts | 自分の証明書だけを出力する\n-cacerts | 認証局の証明書だけを出力する\n-passin =渡し方 | 読むときのパスワードを {v} の方法で受け取る\n-passout =渡し方 | 書くときのパスワードを {v} の方法で受け取る\n-legacy | 古い暗号も使えるようにする', say: (x) => (x.has('-export') ? `証明書 ${x.val('-in') || ''} ${x.has('-inkey') ? `と秘密鍵 ${x.val('-inkey')} ` : ''}を 1 つにまとめたファイル ${x.val('-out') || ''} を作る` : `${x.val('-in') || '受け取ったファイル'} から、${x.has('-nokeys') ? '証明書' : x.has('-nocerts') ? '秘密鍵' : '証明書と秘密鍵'}を取り出${x.has('-out') ? `して、${x.val('-out')} に書き込む` : 'して表示する'}`) },
      'rsa ec pkey': { sum: '鍵の中身を表示する。または、形を変える', style: 'long', args: '', opts: '* -in =ファイル:path | {v} から読む\n* -out =ファイル:path | {v} に書き込む\n* -pubout | 秘密鍵から、公開鍵を取り出す\n* -text | 中身を読める形で表示する\n* -noout | 鍵そのものは出力しない\n* -check | 鍵がおかしくないかを調べる\n-pubin | 公開鍵を読む\n-modulus | 鍵の元になる数を表示する\n-aes256 | 秘密鍵を AES-256 で暗号化する\n-passin =渡し方 | 読むときのパスワードを {v} の方法で受け取る\n-passout =渡し方 | 書くときのパスワードを {v} の方法で受け取る\n-inform =形式 | 読むものの形式を {v}（PEM か DER）とする\n-outform =形式 | 書くものの形式を {v}（PEM か DER）にする', say: (x) => { const from = x.val('-in') || '受け取った鍵'; const to = x.has('-out') ? `、${x.val('-out')} に書き込む` : '出力する'; return x.has('-pubout') ? `秘密鍵 ${from} から公開鍵を取り出して${to}`.replace('秘密鍵 受け取った鍵', '受け取った秘密鍵') : x.has('-check') ? `鍵 ${from} がおかしくないかを調べる`.replace('鍵 受', '受') : x.has('-noout') ? `鍵 ${from} の中身を表示する`.replace('鍵 受', '受') : x.has('-out') ? `鍵 ${from} の形式を変えて${to}`.replace('鍵 受', '受') : null; } },
      genpkey: { sum: '秘密鍵を作る', style: 'long', args: '', opts: '* -algorithm =種類 | {v} の鍵を作る（RSA、EC、ED25519 など）\n* -out =ファイル:path | {v} に書き込む\n* -pkeyopt =設定 | 鍵の設定 {v} を使う（rsa_keygen_bits:4096 など）\n-aes256 | 秘密鍵を AES-256 で暗号化する\n-pass =渡し方 | パスワードを {v} の方法で受け取る', say: (x) => (x.has('-algorithm') ? `${x.val('-algorithm')} の秘密鍵を作${x.has('-out') ? `り、${x.val('-out')} に書き込む` : 'って出力する'}` : null) },
      ecparam: { sum: '楕円曲線の鍵の設定を、作ったり、調べたりする', style: 'long', args: '', opts: '* -name =曲線 | 曲線 {v} を使う\n* -genkey | 秘密鍵を作る\n* -out =ファイル:path | {v} に書き込む\n-noout | 設定そのものは出力しない\n-list_curves | 使える曲線の一覧を表示する', say: (x) => (x.has('-list_curves') ? '使える楕円曲線の一覧を表示する' : x.has('-genkey') ? `${x.val('-name') || '楕円曲線'} の秘密鍵を作${x.has('-out') ? `り、${x.val('-out')} に書き込む` : 'って出力する'}` : null) },
      pkcs8: { sum: '秘密鍵を PKCS#8 の形式に変える', style: 'long', args: '', opts: '* -topk8 | PKCS#8 の形式に変える\n* -in =ファイル:path | {v} から読む\n* -out =ファイル:path | {v} に書き込む\n* -nocrypt | 暗号化しない\n-inform =形式 | 読むものの形式を {v}（PEM か DER）とする\n-outform =形式 | 書くものの形式を {v}（PEM か DER）にする', say: (x) => `秘密鍵${x.has('-in') ? ` ${x.val('-in')} ` : ''}の形式を変えて${x.has('-out') ? `、${x.val('-out')} に書き込む` : '出力する'}` },
      verify: { sum: '証明書が、信頼できる認証局から出たものかを確かめる', given: ['証明書 {*} が、信頼できる認証局から出たものかを確かめる'], style: 'long', args: '証明書:path*', opts: '* -CAfile =ファイル:path | {v} の認証局で確かめる\n* -untrusted =ファイル:path | 間に入る認証局の証明書 {v} も使う\n-CApath =場所:path | {v} の中の認証局で確かめる\n-verbose | 途中でしていることも表示する' },
      passwd: { sum: 'パスワードを、保存に使うハッシュ値に変えて表示する', style: 'long', args: 'パスワード*', opts: '* -6 | SHA-512 の方式を使う（/etc/shadow で使う形）\n-5 | SHA-256 の方式を使う\n-1 | MD5 の方式を使う（古い）\n-apr1 | Apache の MD5 の方式を使う\n* -salt =値 | 混ぜる値を {v} にする\n* -stdin | パスワードを標準入力から読む' },
      crl: { sum: '証明書を取り消した一覧（CRL）の中身を表示する', style: 'long', args: '', opts: '* -in =ファイル:path | {v} から読む\n* -text | 中身を読める形で表示する\n-noout | 一覧そのものは出力しない\n-inform =形式 | 読むものの形式を {v}（PEM か DER）とする\n-out =ファイル:path | {v} に書き込む' },
      ca: { sum: '小さな認証局として、証明書を出したり取り消したりする', style: 'long', args: '', opts: '* -in =ファイル:path | 証明書の要求 {v} を読む\n* -out =ファイル:path | 証明書を {v} に書き込む\n-config =ファイル:path | 設定ファイル {v} を使う\n-revoke =証明書:path | 証明書 {v} を取り消す\n-gencrl | 取り消した一覧を作る\n-days =日数:num | {v} 日使えるようにする\n-batch | 質問せずに進める\n-extensions =名前 | 設定ファイルの {v} の項目を使う' },
      ciphers: { sum: '使える暗号の組み合わせの一覧を表示する', given: ['{1} に当てはまる暗号の組み合わせの一覧を表示する'], style: 'long', args: '条件?', opts: '* -v | 詳しい情報も表示する\n-V | 番号も表示する\n-s | 実際に使えるものだけを表示する\n-tls1_3 | TLS 1.3 のものだけを表示する' },
      speed: { sum: '暗号の計算の速さを測る', given: ['{*} の計算の速さを測る'], style: 'long', args: '種類*', opts: '-seconds =秒数:num | {v} 秒ずつ測る\n-multi =数:num | {v} 個を同時に動かす\n-evp =種類 | {v} を測る' },
      dhparam: { sum: '鍵の交換（DH）に使う数を作る', given: ['鍵の交換（DH）に使う、{1} ビットの数を作る'], style: 'long', args: 'ビット数:num?', opts: '* -out =ファイル:path | {v} に書き込む\n-dsaparam | 速く作れる方法を使う\n-in =ファイル:path | {v} から読む\n-text | 中身を読める形で表示する\n-noout | 数そのものは出力しない' },
      rehash: { sum: '証明書を置いたディレクトリに、探すときに使う名前のリンクを作り直す', given: ['{*} の中の証明書に、探すときに使う名前のリンクを作り直す'], style: 'long', args: '場所:path*', opts: '-v | していることを表示する\n-n | 古いリンクを消さない' },
      s_server: { sum: 'TLS（https など）の試験用のサーバーを動かす', style: 'long', args: '', opts: '* -accept =ポート | {v} で待ち受ける\n* -cert =ファイル:path | 証明書 {v} を使う\n* -key =ファイル:path | 秘密鍵 {v} を使う\n-www | ブラウザに、つないだときの情報を返す\n-WWW | 今いるディレクトリのファイルを返す' },
      version: { sum: '版を表示する', style: 'long', args: '', opts: '-a | すべての情報を表示する' },
    },
    say: null,
  });

  add('make', { also: '-C -f', each: (v, code) => { const m = /^([\w.-]+)(?:[:?+]?=)([\s\S]*)$/.exec(v); return m ? `Makefile の変数 ${code(m[1])} を${m[2] ? ` ${code(m[2])} ` : '空'}にする` : null; }, cat: 'dev', noman: true, sum: 'Makefile に書いた手順で、プログラムなどを作る', args: '作るもの*', opts: '* -j --jobs [=数:num] | 同時に {v} 個まで動かす\n* -f --file --makefile =ファイル:path | Makefile として {v} を使う\n* -C --directory =場所:path | {v} に移ってから実行する\n* -n --just-print --dry-run --recon | 実行せずに、動かすコマンドを表示する\n-B --always-make | 変わっていなくても、すべて作り直す\n-k --keep-going | 失敗しても、できる所まで続ける\n-s --silent --quiet | 動かすコマンドを表示しない', shortOptional: ['-j'], valueNextNum: ['-j'], say: (x) => { const set = x.texts.filter((w) => /^[A-Za-z_]\w*[:+?]?=/.test(w.text)); const own = x.args.filter((_, k) => !set.includes(x.texts[k])); const vars = set.length ? `（変数 ${x.join(set.map((w) => x.code(w.text)))} を渡す）` : ''; return own.length ? `Makefile に書いた ${x.join(own)} の手順を${x.has('-n') ? '実行せずに表示する' : '実行する'}${vars}` : x.has('-n') ? `実行はせずに、Makefile に書いた手順で、動かすコマンドを表示する${vars}` : vars ? `Makefile に書いた手順で、プログラムなどを作る${vars}` : null; } });
  add('strace', { last: '-o', longNames: true, literalEq: true, say: (x) => {
    const at = x.vals('-p');
    const save = x.has('-o') ? `、${x.val('-o')} に書き込む` : '';
    // -e trace=openat や -e trace=network。種類の名前は、% を付けても付けなくてもよい
    const KIND = { file: 'ファイル', network: '通信', process: 'プロセス', memory: 'メモリ', signal: 'シグナル', desc: '開いているファイル', ipc: 'プロセスどうしのやり取り' };
    const m = /^(?:trace=)?(!?)([%\w,]+)$/.exec(x.raw('-e') || x.raw('--trace') || '');
    const names = m ? m[2].split(',') : [];
    const only = !m || m[2] === 'all' ? '' : names.every((n) => KIND[n.replace('%', '')]) ? `のうち、${names.map((n) => KIND[n.replace('%', '')]).join('と')}に関わるもの${m[1] ? '以外' : 'だけ'}` : `のうち、${x.code(m[2])} ${m[1] ? '以外' : 'だけ'}`;
    const what = `OS に頼んだ処理（システムコール）${only}を${x.has('-c') ? '、回数と時間にまとめて' : ''}`;
    const does = save ? `${x.has('-c') ? '' : '調べて'}${save}` : '表示する';
    return at.length ? `動いているプロセス ${x.join(at)} が、${what}${does}` : x.nested ? `コマンドが、${what}${does}` : null;
  }, cat: 'dev', style: 'posix', nest: 0, sum: 'コマンドが OS に頼んだ処理（システムコール）を表示する', args: '調べるコマンド:cmd', opts: '* -f --follow-forks | 途中で作った子プロセスも調べる\n* -p --attach =番号 | 動いているプロセス {v} を調べる\n* -e =条件 | {v} に合うものだけを表示する\n* -o --output =ファイル:path | 結果を {v} に書き込む\n-c --summary-only | 1 つずつではなく、回数と時間をまとめて表示する\n-t | 時刻も表示する\n-T --syscall-times | かかった時間も表示する\n-s --string-limit =文字数:num | 文字を {v} 文字まで表示する\n-A --output-append-mode | -o のファイルに、消さずに書き足す\n-C | 普通の結果のあとに、-c のまとめも表示する\n-D | strace のほうを裏で動かす\n-d --debug | strace 自身のデバッグ用の表示も出す\n-E --env =名前=値 | 環境変数を {v} にして動かす（名前だけなら外す）\n-F | -f と同じ（古い書き方）\n-i --instruction-pointer | 呼び出した場所のアドレスも表示する\n-k --stack-trace | 呼び出しまでの道筋も表示する\n-n --syscall-number | 呼び出しの番号も表示する\n-P --trace-path =場所:path | {v} に触る呼び出しだけを表示する\n-q --quiet [=種類] | つないだことなどの知らせを表示しない\n-qq | つないだことと、終わったことの知らせを表示しない\n-r --relative-timestamps | 前の呼び出しからの時間も表示する\n-tt | 時刻を、マイクロ秒まで表示する\n-ttt | 時刻を、1970 年からの秒で、マイクロ秒まで表示する\n-S --summary-sort-by =項目 | -c の結果を {v} の順に並べる（time、calls など）\n-u --user =ユーザー | ユーザー {v} として動かす\n-v --no-abbrev | 構造の中身を、省略せずに表示する\n-w --summary-wall-clock | -c のとき、CPU を使った時間ではなく、実際にかかった時間を集計する\n-x | 画面に出せない文字を、16 進数で表示する\n-xx | 文字をすべて、16 進数で表示する\n-y --decode-fds [=種類] | 番号と一緒に、開いているファイルの名前も表示する\n-yy | ファイルの名前と、通信の相手なども表示する\n-z --successful-only | 成功した呼び出しだけを表示する\n-Z --failed-only | 失敗した呼び出しだけを表示する\n-a --columns =文字数:num | 結果の値を表示する位置を {v} 文字目にする\n--trace =種類 | {v} の呼び出しだけを調べる\n--signal =シグナル | {v} のシグナルだけを表示する\n--status =種類 | 結果が {v} の呼び出しだけを表示する（failed など）\n--inject =設定 | 呼び出しに、わざと失敗などを起こす（{v}）\n--fault =設定 | 呼び出しを、わざと失敗させる（{v}）\n--kill-on-exit | strace が終わるとき、調べていたプロセスも終わらせる' });

  // ---------- シェルの機能 ----------

  add('cd', { cat: 'shell', builtin: true, sum: '今いるディレクトリを移る', args: '移る先:path?', fail: (/** @type {any} */ info) => (info.operands.length > 1 && !info.operands.some((/** @type {any} */ o) => o.word.dynamic || o.word.glob) ? '移る先を 2 つ以上書いているので、エラーになり、移らない' : ''), opts: '-L | シンボリックリンクを名前のとおりに扱う（書かなくても同じ）\n-P | シンボリックリンクの先の、本当の場所に移る', say: (x) => { const v = x.rawArg(0); return x.texts[0] && /^"?\$\(\s*dirname\s+(?:--\s+)?"?\$(?:0|\{0\}|\{?BASH_SOURCE(?:\[0\])?\}?)"?\s*\)"?$/.test(x.texts[0].text) ? 'このスクリプトがあるディレクトリに移る' : v === undefined || v === '~' ? 'ホームディレクトリに移る' : v === '-' ? '1 つ前にいたディレクトリに戻る' : v === '..' ? '1 つ上のディレクトリに移る' : `${x.arg(0)} に移る`; }, dashOperand: /^-$/ });
  add('pwd', { cat: 'shell', sum: '今いるディレクトリの場所を表示する', args: '', opts: '-P --physical | シンボリックリンクをなくした、本当の場所を表示する\n-L --logical | シンボリックリンクを含んだままの場所を表示する' });
  // local a=1 b のような、変数を決める並び
  // declare -n ref=var のように、ほかの変数の別名を作るもの
  const NAMEREF = (/** @type {any} */ x, head = '変数') => x.texts.map((/** @type {any} */ w) => { const m = /^([A-Za-z_]\w*)=(.+)$/.exec(w.text); return !m ? `${head} ${x.code(w.text)} を、ほかの変数の別名にする` : /^\w+$/.test(m[2]) ? `${head} ${x.code(m[1])} を、変数 ${x.code(m[2])} の別名にする` : `${head} ${x.code(m[1])} を、${x.value(w, m[1].length + 1)} に入っている名前の変数の別名にする`.replace('） に', '）に'); }).join('。');
  // export A=(1 2) の A。配列は、環境変数として渡せない
  const LISTS = (/** @type {any} */ x) => x.texts.flatMap((/** @type {any} */ w) => { const m = /^([A-Za-z_]\w*)\+?=\(/.exec(w.text); return m ? [x.code(m[1])] : []; });
  const PASSED = (/** @type {any} */ x) => { const no = LISTS(x); return !no.length ? 'このあと動かすコマンドにも渡る' : no.length === x.texts.length ? '配列なので、このあと動かすコマンドには渡らない' : `このあと動かすコマンドにも渡る。配列の ${x.join(no)} は渡らない`; };
  // declare a[0] のように、値のない、配列の要素の形だけを書いたもの。zsh では、合うファイルがないとエラーになる
  const BARE = (/** @type {any} */ x) => !root.ShellParse.isZsh() && x.texts.length > 0 && x.texts.every((/** @type {any} */ w) => root.CommandValues.unset(w.text));
  // bash の export と readonly は、a[0] のような要素を受け付けない（bash 5.2 で確かめた）
  const WHOLE = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const list = info.operands.map((/** @type {any} */ o) => o.word.text);
    if (root.ShellParse.isZsh() || !list.length || info.opts.some((/** @type {any} */ o) => /^-[fp]$/.test(o.key)) || !list.every((/** @type {string} */ t) => /^[A-Za-z_]\w*\[[^\]]+\](?:\+?=|$)/.test(t))) return '';
    return `配列の要素（${list.map((/** @type {string} */ t) => C((/^[^=+]*/.exec(t) || [''])[0])).join('、')}）だけを${info.name === 'export' ? '環境変数にする' : '変えられないようにする'}ことはできないので、エラーになり、何もしない`;
  };
  const VARS = (x) => {
    // declare -i n=1+2 には、計算した数が入る
    const sums = (m) => (x.name === 'integer' || x.has('-i')) && root.CommandValues.summed(m[3]);
    // export "A=b c" は、export A="b c" と同じ
    const list = x.texts.map((w) => ({ w, m: /^([A-Za-z_]\w*(?:\[[^\]]*\])?)(\+?=)([\s\S]*)$/.exec(w.text) || /^([A-Za-z_]\w*)(\+?=)([\s\S]*)$/.exec(root.CommandValues.outerQuote(w.text)) }));
    // export "$key=$val" のように、名前が変数に入っているもの
    const named = x.texts.length === 1 && /^"(\$(?:\w+|\{\w+\}))=([^"]*)"$/.exec(x.texts[0].text);
    if (named) return `（名前は ${x.code(named[1])} に入っている）を${named[2] ? ` ${x.code(named[2])} ` : '空'}にする`;
    if (BARE(x)) return `${x.join([...new Set(x.texts.map((/** @type {any} */ w) => x.code(root.CommandValues.unset(w.text))))])} を作る（要素は、まだ入らない）`;
    const names = x.args.map((/** @type {string} */ t, /** @type {number} */ k) => { const own = !root.ShellParse.isZsh() && x.texts[k] && root.CommandValues.unset(x.texts[k].text); return own ? `${x.code(own)}（配列）` : t; });
    if (list.every((v) => !v.m)) return `${x.join(names)} を作る`;
    const bare = list.filter((v) => !v.m).map((v) => x.code(v.w.text));
    return [...list.filter((v) => v.m).map(({ w, m }) => `${x.code(m[1])} ${m[2] === '+=' ? 'に' : 'を'} ${m[3] && !/^\(\s*\)$/.test(m[3]) ? sums(m) ? `、${x.code(m[3])} を計算した数` : /^["']/.test(w.text) ? x.code(m[3]) : x.value(w, m[1].length + m[2].length) : '空'} ${m[2] === '+=' ? 'を足す' : 'にする'}`.replace(/([をに]) (?=[^\u0001])/, '$1').replace(/([^\u0002]) (?=にする$|を足す$)/, '$1')), ...(bare.length ? [`${x.join(bare)} ${/^(?:export|readonly)$/.test(x.name || '') ? 'も同じようにする' : 'も作る'}`] : [])].join('。');
  };
  add('export', { cat: 'shell', builtin: true, fail: WHOLE, sum: '変数を、このあと動かすコマンドにも渡す（環境変数にする）', args: '変数か変数=値:assign*', opts: '-n | 渡すのをやめる\n-p | 渡している変数の一覧を表示する\n-f | 変数ではなく、関数を渡す', say: (x) => (x.has('-f') && x.args.length ? `関数 ${x.join(x.args)} を${x.has('-n') ? '渡すのをやめる' : '、このあと動かす bash にも渡す'}` : x.args.length && !x.has('-n') ? `${x.texts.length === 1 && /^"?\$[^=]*=/.test(x.texts[0].text) ? `名前が ${x.code(x.texts[0].text.replace(/^"([^"=]*)=[\s\S]*$/, '$1').replace(/=[\s\S]*$/, ''))} の値になっている環境変数を、${x.code(x.texts[0].text.replace(/^("?)[^"=]*("?)=/, (_, a, b) => (a && !b ? '"' : '')))} にする` : x.texts.some((w) => /=/.test(w.text)) ? `${LISTS(x).length === x.texts.length ? '配列' : '環境変数'} ${VARS(x).replace(/ を作る/g, ' を環境変数にする')}` : `変数 ${x.join(x.args)} を環境変数にする`}（${PASSED(x)}）` : x.args.length ? `${x.texts.some((w) => /=/.test(w.text)) ? `変数 ${VARS(x)}。` : `変数 ${x.join(x.args)} を、`}このあと動かすコマンドには渡さないようにする` : 'ほかのコマンドにも渡している変数（環境変数）の一覧を表示する') });
  add('source .', { cat: 'shell', builtin: true, style: 'posix', sum: 'ファイルに書いたコマンドを今のシェルで実行する（中で決めた変数や設定が、終わったあとも残る）', args: 'ファイル:path 引数*', opts: '', say: (x) => `${x.arg(0) || 'ファイル'} に書いたコマンドを、別のシェルを始めずに、今のシェルで実行する（中で決めた変数や設定が残る）` });
  // sh -c 'echo $1' sh hello の、$1 に入るもの。中で使っているものだけを書く
  const passedTo = (/** @type {any} */ x) => {
    const code = x.raw('-c') || '';
    const used = (/** @type {string} */ n) => new RegExp(`\\$(?:${n}(?!\\d)|\\{${n}(?!\\d))`).test(code);
    const list = x.args.map((/** @type {string} */ a, /** @type {number} */ k) => (used(String(k)) ? `${x.code(`$${k}`)} には ${a}` : '')).filter(Boolean);
    if (/\$(?:[@*]|\{[@*])/.test(code) && x.args.length > 1) list.push(`${x.code('$@')} には ${x.join(x.args.slice(1))}`);
    return list.length ? `（${list.slice(0, 4).join('、')} が入る）` : '';
  };
  add('bash sh dash zsh ksh mksh ash', { cat: 'shell', sum: 'シェルを動かす。または、スクリプトを実行する', style: 'posix', args: (x) => (x.has('-c', '-s') ? '引数*' : 'スクリプト:path? 引数*'), man: 'bash', plusToggle: (/** @type {string} */ w, /** @type {string | null} */ n) => setOff(w, n), opts: '* -c =コマンド:script | {v} をコマンドとして実行する\n* -x | 実行するコマンドを表示しながら動かす\n* -e | どこかで失敗したら、そこで終わる\n* -n | 実行せずに、書き方の誤りだけを調べる\n* -u | 決めていない変数を使ったら、エラーにする\n-l --login | ログインしたときと同じ設定で動かす\n-i | 対話するシェルとして動かす\n-s | コマンドを標準入力から読む\n-v | 読んだ行をそのまま表示する\n-f | * などをファイル名に広げない（zsh では、設定のファイルを読まずに始める）\n-o =設定 | 設定 {v} を有効にする\n--norc | ~/.bashrc を読まない\n--posix | POSIX に合わせて動く\n--emulate =シェル | {v} に合わせて動く（zsh だけのオプション）', say: (x) => (x.dry && !x.has('-n') ? (x.args.length && !x.has('-c', '-s') ? `スクリプト ${x.arg(0)} を、実行せずに書き方の誤りだけ調べる` : '実行せずに、書き方の誤りだけを調べる') : x.has('-c') || x.nested ? `新しいシェルで、次のコマンドを実行する${passedTo(x)}` : x.from && (!x.args.length || x.has('-s') || x.rawArg(0) === '-' && x.args.length === 1) && root.ShellParse.isQuiet(x.from.replace(/^[^/]|[^/\w]$/g, '')) ? (/null/.test(x.from) ? `新しいシェルを動かす。${x.from} からは何も受け取れないので、すぐに終わる` : `新しいシェルを動かす。コマンドは、端末（${x.from}）で打ったものを受け取る`) : x.has('-s') || x.rawArg(0) === '-' && x.args.length === 1 ? `${x.stdin ? x.input : '標準入力から'}受け取ったものを、コマンドとして実行する${x.has('-s') && x.args.length ? `（引数として ${x.join(x.args)} を渡す）` : ''}` : x.args.length ? `スクリプト ${x.arg(0)} を${x.dry ? '、実行せずに書き方の誤りだけ調べる' : `実行する${x.has('-x') ? '（実行するコマンドを表示しながら）' : ''}`}` : x.stdin ? `${x.input}受け取ったものを、コマンドとして実行する` : '新しいシェルを動かす') });
  // set で切り替える動き
  /** @type {Record<string, string>} */
  const SET_DO = {
    e: 'どこかで失敗したら、そこで終わる', u: '決めていない変数を使ったら、エラーにする', x: '実行するコマンドを表示する', f: '* などをファイル名に広げない', n: '実行せずに、書き方の誤りだけを調べる',
    v: '読んだ行を、そのまま表示する', a: '決めた変数をすべて環境変数にする', C: '> で、もうあるファイルを上書きしない', E: 'ERR の trap を関数の中でも有効にする', T: 'DEBUG と RETURN の trap を関数の中でも有効にする',
    m: 'ジョブの管理を有効にする', h: 'コマンドの場所を覚える', b: '裏で動くものが終わったことをすぐに知らせる', B: '{a,b} の書き方を広げる', H: '! で履歴を呼び出す書き方を使う', P: 'cd で、シンボリックリンクの元の場所をたどる',
    p: '特権モードで動かす', t: 'コマンドを 1 つ実行したら終わる', k: 'コマンドのあとに書いた 変数=値 も環境変数として渡す',
  };
  // set -o に書く名前
  /** @type {Record<string, string>} */
  const SET_O = {
    pipefail: 'パイプのどれかが失敗したら、全体を失敗とみなす', errexit: SET_DO.e, nounset: SET_DO.u, xtrace: SET_DO.x, noglob: SET_DO.f, noexec: SET_DO.n, verbose: SET_DO.v, allexport: SET_DO.a, noclobber: SET_DO.C,
    errtrace: SET_DO.E, functrace: SET_DO.T, monitor: SET_DO.m, hashall: SET_DO.h, notify: SET_DO.b, braceexpand: SET_DO.B, histexpand: SET_DO.H, physical: SET_DO.P, privileged: SET_DO.p, onecmd: SET_DO.t, keyword: SET_DO.k,
    vi: 'vi と同じキーで行を編集する', emacs: 'Emacs と同じキーで行を編集する', history: '打ったコマンドを履歴に残す', ignoreeof: 'Ctrl+D を打っても、シェルを終わらない', 'interactive-comments': '打ち込むときも、# のあとをコメントとみなす', posix: 'POSIX の仕様に合わせて動く',
  };
  // +e や +o pipefail のように、やめるほうの書き方。やめるものがなければ、設定を表示する
  const setOff = (/** @type {string} */ word, /** @type {string | null} */ name) => {
    const list = [...word.slice(1)].filter((c) => c !== 'o').map((c) => SET_DO[c] || `設定 ${c} を使う`);
    if (/o/.test(word) && name) list.push(SET_O[name] || `設定 ${name} を使う`);
    return list.length ? list.map((t) => `${t}のをやめる`).join('。') : '今の設定を、もう一度使える形で表示する';
  };
  add('set', { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    // bash にない文字や名前があると、ほかの設定も変えない（bash 5.2 で確かめた）
    const odd = (/** @type {any} */ i) => (i.type === 'plusoff' && !i.word.dynamic ? [...i.word.value.slice(1)].find((c) => c !== 'o' && !SET_DO[c]) : undefined);
    const bad = info.items.find((/** @type {any} */ i) => odd(i) || i.type === 'unknown' && /^-[A-Za-z\d]/.test(i.name) && !i.word.dynamic || i.type === 'opt' && i.key === '-o' && i.value && !(i.valueWord && i.valueWord.dynamic) && !SET_O[i.value] && i.value !== 'nolog');
    return !bad ? '' : `${bad.type === 'opt' ? `設定 ${C(bad.value)}` : C(odd(bad) ? `+${odd(bad)}` : bad.name)} は bash にないので、エラーになり、設定は変わらない`;
  }, cat: 'shell', builtin: true, style: 'posix', sum: 'シェルの動き方の設定を変える（引数がないと、変数の一覧を表示する）', args: '引数*', plusToggle: setOff, opts: `${Object.entries(SET_DO).map(([k, t]) => `${'eux'.includes(k) ? '* ' : ''}-${k} | ${t}`).join('\n')}\n* -o [=設定]{${Object.entries(SET_O).map(([k, t]) => `${k}:${t}`).join(';')}} | 設定「{v}」を有効にする`, valueNext: ['-o'], say: (x) => {
    if (x.args.length) return `スクリプトの引数を ${x.join(x.args)} に決め直す`;
    if (x.dash !== null) return 'スクリプトの引数を、すべて消す';
    const on = Object.keys(SET_DO).filter((k) => x.has(`-${k}`)).map((k) => SET_DO[k]);
    for (const o of x.opts('-o')) on.push(SET_O[o.value.value] || `設定 ${x.code(o.text)} を使う`);
    const out = [on.length ? `${on.join('。')}ようにする` : x.has('-o') ? '設定の一覧を表示する' : '', ...x.off].filter(Boolean);
    return out.length ? out.join('。') : '変数と関数の一覧を、値と一緒に表示する';
  } });
  add('unset', { cat: 'shell', builtin: true, sum: '変数や関数を消す', args: '名前+', opts: '-v | 変数を消す\n-f | 関数を消す', say: (x) => (x.args.length ? x.args.length === 1 && /^"?\$\{?\w+\}?"?$/.test(x.texts[0].text) ? `名前が ${x.arg(0)} の値になっている${x.has('-f') ? '関数' : '変数'}を消す` : `${x.has('-f') ? '関数' : '変数'} ${x.join(x.args)} を消す` : null) });
  // alias ls='ls -F' の、名前と中身。変数の入ったものは、書いたままの形で見せる
  /** @param {any} w @returns {string[] | null} */
  const aliasParts = (w) => { const t = w.dynamic ? w.text.replace(/^([^=]*=)"([\s\S]*)"$/, '$1$2') : w.value; const m = /^([^\s=$`"'\\]+)=([\s\S]*)$/.exec(t); return m && [m[1], m[2]]; };
  add('alias', { cat: 'shell', builtin: true, sum: 'コマンドに、別の短い名前を付ける（引数がないと、一覧を表示する）', args: '名前=コマンド:assign*', opts: '-p | 一覧を表示する', say: (x) => {
    if (!x.args.length) return '付けてある別名の一覧を表示する';
    if (x.texts.every((w) => !/=/.test(w.text) && !w.dynamic)) return `別名 ${x.join(x.args)} の中身を表示する`;
    const list = x.texts.map(aliasParts);
    if (list.length > 3 || !list.every(Boolean) || list.length > 1 && list.some((p) => !p[1])) return `${x.join(x.args)} という別名を付ける`;
    return list[0][1] ? `${list.map(([name, body]) => `${x.code(body)} に、${x.code(name)}`).join('、')} という別名を付ける` : `${x.code(list[0][0])} を、何もしない別名にする`;
  } });
  add('unalias', { cat: 'shell', builtin: true, sum: 'alias で付けた別の名前を消す', given: ['alias で付けた別の名前 {*} を消す'], args: '名前*', opts: '-a | すべて消す' });
  add('history', { modes: '-c -d -a -r -w', cat: 'shell', builtin: true, sum: 'これまでに打ったコマンドの一覧を表示する', given: ['これまでに打ったコマンドの、最後の {1} 件を表示する'], args: '件数?', opts: '* -c | 打ったコマンドの履歴をすべて消す\n* -d =番号 | {v} 番を消す\n-a | 新しく打った分を履歴のファイルに書き足す\n-r | 履歴のファイルを読み込む\n-w | 今の一覧を履歴のファイルに書き込む' });
  add('env', { also: '-i -u', cat: 'shell', style: 'posix', nest: (x) => (x.has('-S') ? undefined : 0), nestAssign: true, sum: '環境変数を表示する。または、環境変数を変えてコマンドを実行する', args: '変数=値:assign* 実行するコマンド:cmd', opts: '* -i --ignore-environment | 今の環境変数を使わずに始める\n* -u --unset =変数 | 変数 {v} を外す\n-C --chdir =場所:path | {v} に移ってから実行する\n-S --split-string =コマンド:script | {v} を空白で分けて、変数やコマンドとして実行する\n-0 --null | 改行の代わりに、ヌル文字で区切って表示する\n-v --debug | していることを詳しく表示する', say: (x) => { const list = x.role('変数=値').filter((/** @type {string} */ v) => v.includes('=')); const how = [x.has('-i') ? '今の環境変数を渡さずに' : '', list.length ? `環境変数 ${x.join(list)} を付けて` : ''].filter(Boolean).join('、'); return x.nested ? `${how || (x.has('-u', '-C') ? '環境を変えて' : '今の環境変数のまま')}、次のコマンドを実行する` : '環境変数の一覧を表示する'; } });
  add('printenv', { cat: 'shell', sum: '環境変数を表示する', args: '変数*', opts: '-0 --null | 改行の代わりに、ヌル文字で区切って表示する' });
  // read -u a のように、番号ではないものを書いたもの
  const badDoor = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const u = info.opts.find((/** @type {any} */ o) => o.key === '-u' && typeof o.value === 'string');
    return u && !root.ShellParse.isZsh() && !/^\s*\+?\d+\s*$|[$`]/.test(u.value) ? `${C('-u')} の後ろの ${C(u.value)} が番号ではないので、エラーになり、何も読まない` : '';
  };
  add('read', { fail: badDoor, cat: 'shell', builtin: true, sum: '1 行読んで、変数に入れる', args: '変数*', opts: '* -r | \\ を、特別な意味のない文字として読む\n* -p =文 | 読む前に {v} を表示する\n* -s | 打った文字を画面に出さない（パスワードなど）\n* -t =秒数:num | {v} 秒待っても入力がなければ、失敗とする\n-a =配列 | 単語ごとに分けて、配列 {v} に入れる\n-n =文字数:num | {v} 文字読んだら、改行を待たずに終わる\n-N =文字数:num | 改行などがあっても、ちょうど {v} 文字になるまで読む\n-e | 打つときに、履歴や補完を使えるようにする\n-i =文 | -e のとき、はじめから {v} を入れておく\n-d =区切り | 改行の代わりに、{v} まで読む\n-u =番号:num | ファイルディスクリプター {v} から読む', say: (x) => { const used = x.args.filter((a) => a !== x.code('_')); const to = x.has('-a') ? `配列 ${x.val('-a')}` : `変数 ${x.args.length ? x.join(used.length ? used : x.args) : x.code('REPLY')}`; return `${x.has('-p') ? `${x.val('-p')} と表示し、` : ''}${x.from ? `${x.from} から ` : x.here ? `文字 ${x.here} を` : x.stdin ? '受け取ったものから ' : '入力を '}${x.has('-N') ? `ちょうど ${x.val('-N')} 文字` : x.has('-n') ? `${x.has('-d') && x.raw('-d') !== '' ? `${x.val('-d')} が来るか、` : '1 行、または '}${x.val('-n')} 文字まで` : x.has('-d') ? (x.raw('-d') === '' ? 'ヌル文字（なければ最後）まで' : `${x.val('-d')} まで`) : x.here && !x.from ? '' : '1 行'}読んで、${x.set('IFS') ? `${x.code(x.set('IFS'))} で区切り、` : ''}${to} に入れる${x.has('-s') ? '（打った文字は画面に出さない）' : ''}${x.has('-t') ? `。${x.val('-t')} 秒待っても入力がなければ、失敗とする` : ''}`; } });
  add('test', { cat: 'shell', style: 'test', sum: '条件が成り立つかを調べる', args: '', noman: true, opts: '', say: () => '条件が成り立つかを調べる' });
  add('[', { cat: 'shell', style: 'test', sum: '条件が成り立つかを調べる', args: '', noman: true, opts: '', say: () => '条件が成り立つかを調べる' });
  // 終了コードは 0 から 255 までなので、それより大きい数は、256 で割った余りになる
  const codeText = (/** @type {any} */ x) => {
    const n = x.rawArg(0) || '';
    if (n === '0') return '（0 は成功を表す）';
    if (!/^\d+$/.test(n)) return n ? `（結果として ${x.arg(0)} を返す）` : '';
    const real = Number(BigInt(n) % 256n);
    return real === Number(n) ? `（失敗を表す ${x.arg(0)} を返す）` : `（255 より大きいので、${x.arg(0)} ではなく、256 で割った余りの ${real} を返す。${real ? '失敗' : '成功'}を表す）`;
  };
  add('exit', { cat: 'shell', builtin: true, sum: 'シェルやスクリプトを終える', args: '終了コード?', opts: '', say: (x) => `スクリプトを終える${codeText(x)}` });
  add('return', { cat: 'shell', builtin: true, sum: '関数を終えて、呼んだ所に戻る', args: '終了コード?', opts: '', say: (x) => `関数を終えて、呼んだ所に戻る${codeText(x)}` });
  add('break', { cat: 'shell', builtin: true, sum: '繰り返しを途中でやめる', args: 'やめる繰り返しの数:num?', opts: '', say: (x) => (x.args.length ? `外側に向かって ${x.arg(0)} つ分の繰り返しをやめる` : null) });
  add('continue', { cat: 'shell', builtin: true, sum: '今の回の残りを飛ばして、次の回に進む', args: '何番目の繰り返しか:num?', opts: '', say: (x) => (x.args.length ? `外側に向かって ${x.arg(0)} つ目の繰り返しの、次の回に進む` : null) });
  add('shift', { cat: 'shell', builtin: true, sum: 'スクリプトの引数を、1 つずつ前にずらす', args: 'ずらす数:num?', opts: '', say: (x) => `スクリプトや関数の引数を ${x.args.length ? x.arg(0) : 1} つ分、前にずらす（前の分はなくなる）` });
  add('exec', { cat: 'shell', builtin: true, style: 'posix', nest: 0, sum: '今のシェルを別のコマンドに置き換える（元のシェルには戻らない）', args: '実行するコマンド:cmd', opts: '-a =名前 | {v} という名前で動かす\n-c | 環境変数を渡さずに動かす\n-l | ログインシェルとして動かす', say: (x) => (x.nested ? '今のシェルを次のコマンドに置き換える（終わっても、元のシェルには戻らない）' : 'このシェルの、入力や出力の行き先を変える') });
  add('eval', { cat: 'shell', builtin: true, style: 'posix', evalWords: true, sum: '文字列を、もう一度シェルのコマンドとして読んで実行する', args: 'コマンド*', opts: '', say: (x) => (x.nested && !(x.texts[0] && x.texts[0].dynamic && /^"?(?:\$\(|`)/.test(x.texts[0].text)) ? `文字列を${x.texts.length > 1 ? '空白でつなげて、' : ''}もう一度シェルに読ませて、次のコマンドとして実行する` : x.args.length ? `${x.texts.length === 1 && /^"?(?:\$\(|`)[\s\S]*(?:\)|`)"?$/.test(x.texts[0].text) ? '次のコマンドの出力を、' : `${x.args.join(' ')} を値に置き換えてから、もう一度シェルに読ませて、`}コマンドとして実行する` : null) });
  // : "${X:=値}" と : "${X:?文}" は、変数に値があるかを調べるためによく使う
  const defaults = (x) => {
    const list = x.texts.map((w) => /^"?\$\{(\w+):?([=?])([\s\S]*)\}"?$/.exec(w.text));
    if (!list.length || list.some((m) => !m)) return null;
    return list.map((m) => (m[2] === '=' ? `変数 ${x.code(m[1])} に値がなければ、${m[3] ? x.code(m[3]) : '空'} にする` : `変数 ${x.code(m[1])} に値がなければ、エラー${m[3] ? ` ${x.code(m[3])} ` : ''}を出してスクリプトを終える`)).join('。');
  };
  add('true :', { cat: 'shell', sum: '何もせずに、成功として終わる', args: '引数*', noman: true, opts: '', say: defaults });
  add('false', { cat: 'shell', sum: '何もせずに、失敗として終わる', args: '引数*', noman: true, opts: '' });
  // trap で決める、動く時期
  const WHEN = { EXIT: 'シェルやスクリプトが終わるとき', 0: 'シェルやスクリプトが終わるとき', ERR: 'コマンドが失敗したとき', DEBUG: 'コマンドを 1 つ動かす前', RETURN: '関数から戻るとき', INT: 'Ctrl+C で止められたとき', 2: 'Ctrl+C で止められたとき', TERM: '終わるように頼まれたとき（TERM）', 15: '終わるように頼まれたとき（TERM）', QUIT: 'Ctrl+\\ で止められたとき（QUIT）', 3: 'Ctrl+\\ で止められたとき（QUIT）', PIPE: '出力を受け取る相手がいなくなったとき（PIPE）', 13: '出力を受け取る相手がいなくなったとき（PIPE）', CHLD: '裏で動かしたものが終わったとき（CHLD）', 17: '裏で動かしたものが終わったとき（CHLD）', WINCH: '端末の大きさが変わったとき（WINCH）', 28: '端末の大きさが変わったとき（WINCH）', HUP: '端末が切れたとき（HUP）', 1: '端末が切れたとき（HUP）' };
  add('trap', { cat: 'shell', builtin: true, sum: 'シグナル（Ctrl+C など）を受け取ったときや、スクリプトが終わるときに、実行するコマンドを登録する', args: (x) => (x.has('-p') || x.count === 1 ? 'シグナル*' : 'コマンド:script? シグナル*'), opts: '-p | 今の設定を表示する\n-l | シグナルの一覧を表示する', say: (x) => (x.has('-p') ? `${x.args.length ? `${x.args.map((a, k) => WHEN[(x.rawArg(k) || '').toUpperCase().replace(/^SIG/, '')] || `シグナル ${a} を受け取ったとき`).join('か、')}に` : 'シグナルを受け取ったときなどに'}実行するものとして、決めてある内容を表示する` : x.args.length > 1 ? `${x.args.slice(1).map((a, k) => WHEN[(x.rawArg(k + 1) || '').toUpperCase().replace(/^SIG/, '')] || `シグナル ${a} を受け取ったとき`).join('か、')}${x.rawArg(0) === '-' ? 'の動きを元に戻す' : x.rawArg(0) === '' ? 'に、何もしないようにする（無視する）' : 'に、次のコマンドを実行するようにする'}` : x.has('-l') ? 'シグナルの名前と番号の一覧を表示する' : x.args.length === 1 && WHEN[(x.rawArg(0) || '').toUpperCase().replace(/^SIG/, '')] ? `${WHEN[x.rawArg(0).toUpperCase().replace(/^SIG/, '')]}の動きを元に戻す` : x.args.length ? null : 'trap で決めてあるものの一覧を表示する') });
  add('umask', { cat: 'shell', builtin: true, sum: '新しく作るファイルの権限を決める値（umask）を表示する。または、変える', args: 'umaskの値:umask?', opts: '-S | u=rwx,g=rx,o=rx のような形で表示する\n-p | もう一度使える形で表示する', say: (x) => {
    const v = x.rawArg(0) || '';
    if (!x.args.length) return '新しく作るファイルの権限を決める値（umask）を表示する';
    if (/^[0-7]{1,4}$/.test(v)) {
      const d = v.padStart(3, '0').slice(-3).split('').map(Number);
      return `これから作るファイルの権限が ${d.map((n) => 6 & ~n).join('')}、ディレクトリの権限が ${d.map((n) => 7 & ~n).join('')} になるように、umask を ${x.arg(0)} にする`;
    }
    return /=/.test(v) ? `これから作るディレクトリの権限が ${x.arg(0)} になるようにする（ファイルには、実行の権限は付かない）` : `これから作るファイルとディレクトリの権限を ${x.arg(0)} のとおりに変えるように、umask を決め直す`;
  } });
  const LIMITS = [['-n', '開けるファイルの数'], ['-u', 'プロセスの数'], ['-c', 'コアファイルの大きさ'], ['-v', '仮想メモリ'], ['-s', 'スタックの大きさ'], ['-t', 'CPU を使える時間'], ['-f', '作れるファイルの大きさ'], ['-m', '実際に使うメモリ'], ['-l', 'スワップに出さずに置けるメモリ'], ['-d', 'データの領域'], ['-i', '待たせておけるシグナルの数'], ['-q', 'メッセージキューの大きさ'], ['-p', 'パイプにためておける量'], ['-e', '優先度（nice）'], ['-r', 'リアルタイムの優先度'], ['-x', 'ファイルのロックの数'], ['-b', 'ソケットにためておける量']];
  add('ulimit', { modes: '-a', cat: 'shell', builtin: true, sum: 'このシェルから動かすコマンドが使える量の上限を表示する。または、変える', given: ['このシェルから書けるファイルの大きさの上限を {1} にする'], args: (x) => { const what = LIMITS.find(([k]) => x.has(k)); return `${what ? what[1].replace(/ /g, '') : '書けるファイルの大きさ'}の上限?`; }, argNote: (v) => ({ unlimited: '上限なし', soft: '今の上限と同じ値', hard: 'いちばん上の上限と同じ値' })[v] || '', opts: '* -a | すべての上限を表示する\n* -n | 開けるファイルの数の上限を、表示するか変える\n-u | プロセスの数の上限を、表示するか変える\n-c | コアファイル（異常終了の記録）の大きさの上限を、表示するか変える\n-S | 今の上限（ソフトリミット）を、表示するか変える\n-H | いちばん上の上限（ハードリミット）を、表示するか変える\n-v | 仮想メモリの上限を、表示するか変える\n-s | スタック（関数の呼び出しなどに使うメモリ）の上限を、表示するか変える\n-t | CPU を使える時間（秒）の上限を、表示するか変える\n-f | 作れるファイルの大きさの上限を、表示するか変える\n-m | 実際に使うメモリの上限を、表示するか変える（効かない OS が多い）\n-l | スワップに出さずに置いておけるメモリの上限を、表示するか変える\n-d | データの領域の上限を、表示するか変える\n-i | 待たせておけるシグナルの数の上限を、表示するか変える\n-q | メッセージキューの大きさの上限を、表示するか変える\n-p | パイプにためておける量を、表示するか変える\n-e | 優先度（nice）を上げられる限度を、表示するか変える\n-r | リアルタイムの優先度の限度を、表示するか変える\n-x | ファイルのロックの数の上限を、表示するか変える\n-b | ソケットにためておける量の上限を、表示するか変える', say: (x) => { const what = LIMITS.find(([k]) => x.has(k)); return what ? (x.args.length ? x.rawArg(0) === 'unlimited' ? `${what[1]}の上限をなくす` : `${what[1]}の上限を ${x.arg(0)} にする` : `${what[1]}の上限を表示する`) : null; } });
  add('type', { cat: 'shell', builtin: true, sum: '名前が組み込みの機能か、別名か、ファイルかを調べる', args: '名前+', opts: '-a | 見つかったものをすべて表示する\n-t | 種類を 1 語で表示する\n-p | ファイルなら、その場所を表示する\n-P | 実行するファイルの場所だけを探して表示する（別名や組み込みの機能は見ない）' });
  add('busybox', { cat: 'shell', noman: true, sum: '1 つのプログラムにまとめた、小さな ls や sh などを動かす', style: 'posix', nest: (x) => (x.has('--list', '--list-full', '--install', '--help') ? undefined : 0), args: (x) => (x.has('--install') ? '置く場所:path?' : x.has('--list', '--list-full', '--help') ? '' : '動かすコマンド:cmd'), opts: '--list | 入っているコマンドの名前を並べて表示する\n--list-full | 入っているコマンドの、置く場所も付けて表示する\n--install | 入っているコマンドの名前で、リンクを作る\n-s | --install のとき、シンボリックリンクで作る\n--help | 使い方を表示する', say: (x) => (x.has('--install') ? `BusyBox に入っているコマンドの名前で、${x.args.length ? `${x.join(x.args)} に` : ''}リンクを作る` : x.has('--list', '--list-full') ? 'BusyBox に入っているコマンドの一覧を表示する' : 'BusyBox に入っているほうを使って、次のコマンドを実行する'), does: (x) => (x.has('--install') ? 'change' : x.has('--list', '--list-full', '--help') ? 'read' : 'inner') });
  add('command', { cat: 'shell', builtin: true, style: 'posix', nest: (x) => (x.has('-v', '-V') ? undefined : 0), sum: '別名や関数を使わずに、コマンドを実行する', args: (x) => (x.has('-v', '-V') ? '調べる名前+' : '実行するコマンド:cmd'), opts: '* -v | 実行せずに、コマンドの場所などを表示する\n-V | 実行せずに、コマンドの詳しい説明を表示する\n-p | 標準の場所（既定の PATH）からコマンドを探す', say: (x) => (x.has('-v', '-V') ? `コマンド${x.args.length ? ` ${x.join(x.args)} ` : ''}の場所などを、実行はせずに表示する（あるかを調べるのに使う）` : null) });
  add('local', { cat: 'shell', builtin: true, sum: '関数の中だけで使う変数を作る', args: '変数か変数=値:assign*', opts: '-a | 番号で引く配列にする\n-A | 名前で引く配列（連想配列）にする\n-i | 整数にする\n-r | あとから変えられないようにする\n-n | ほかの変数の別名にする\n-x | 環境変数にする', say: (x) => (x.has('-n') && x.args.length ? NAMEREF(x, '関数の中だけで使う変数') : x.args.length ? `関数の中だけで使う${x.has('-A') ? '、名前で引く配列' : x.has('-a') || BARE(x) ? '配列' : x.has('-i') ? '整数の変数' : '変数'} ${VARS(x)}` : null) });
  add('declare typeset', { cat: 'shell', builtin: true, sum: '変数の種類を決めて作る。または、変数の一覧を表示する', args: '変数か変数=値:assign*', opts: '-n | ほかの変数の別名にする\n-l | 入れた値を小文字にする\n-u | 入れた値を大文字にする\n-F | 関数の名前だけを表示する\n-a | 番号で引く配列にする\n-A | 名前で引く配列（連想配列）にする\n-i | 整数にする\n-r | あとから変えられないようにする\n-x | 環境変数にする\n-p | 今の値を表示する\n-f | 関数を表示する\n-g | 関数の中でも、全体で使える変数にする', say: (x) => (x.has('-n') && x.args.length && !x.has('-f', '-F', '-p') ? NAMEREF(x) : x.args.length && !x.has('-f', '-F', '-p') ? `${x.has('-A') ? '名前で引く配列' : x.has('-a') || BARE(x) ? '配列' : x.has('-i') ? '整数の変数' : x.has('-r') ? 'あとから変えられない変数' : x.has('-x') ? LISTS(x).length === x.texts.length ? '配列' : '環境変数' : '変数'} ${VARS(x)}${[x.has('-l') && '入れた値は小文字になる', x.has('-u') && '入れた値は大文字になる', x.has('-r') && x.has('-A', '-a', '-i') && 'あとから変えられない', x.has('-x') && (x.has('-A', '-a') ? '配列なので、このあと動かすコマンドには渡らない' : (x.has('-i', '-r') || LISTS(x).length) && PASSED(x))].filter(Boolean).map((t) => `（${t}）`).join('').replace(/）（/g, '。')}` : x.has('-f', '-F') ? `関数${x.args.length ? ` ${x.join(x.args)} ` : ''}の${x.has('-F') ? '名前' : '中身'}を表示する` : x.args.length ? `変数 ${x.join(x.args)} の種類と値を表示する` : `${x.has('-x') ? '環境変数' : x.has('-A') ? '名前で引く配列' : x.has('-a') ? '配列' : x.has('-i') ? '整数の変数' : x.has('-r') ? 'あとから変えられない変数' : '変数'}の一覧を、値と一緒に表示する`) });
  add('readonly', { cat: 'shell', builtin: true, fail: WHOLE, sum: '変数をあとから変えられないようにする', args: '変数か変数=値:assign*', opts: '-a | 番号で引く配列にする\n-A | 名前で引く配列（連想配列）にする\n-f | 関数に対して行う\n-p | 一覧を表示する', say: (x) => (x.has('-f') && x.args.length ? `関数 ${x.join(x.args)} を、あとから変えられないようにする` : x.args.length && !x.texts.some((w) => /=/.test(w.text)) ? `${x.has('-A') ? '名前で引く配列' : x.has('-a') ? '配列' : '変数'} ${x.join(x.args)} を、あとから変えられないようにする` : x.args.length ? `あとから変えられない${x.has('-A') ? '、名前で引く配列' : x.has('-a') ? '配列' : '変数'} ${VARS(x)}` : x.has('-f') ? 'あとから変えられない関数の一覧を表示する' : 'あとから変えられない変数の一覧を表示する') });
  // readonly a[0]=1 h=3 の a[0] だけは、エラーになるので、ほかと分けて書く
  for (const name of ['export', 'readonly']) {
    const spec = /** @type {any} */ (root.CommandDict.get(name));
    const say = spec && spec.say;
    if (say) spec.say = (/** @type {any} */ x) => {
      const bad = root.ShellParse.isZsh() ? [] : x.texts.filter((/** @type {any} */ w) => /^[A-Za-z_]\w*\[/.test(w.text));
      if (!bad.length || bad.length === x.texts.length) return say(x);
      const left = (/** @type {any} */ _, /** @type {number} */ k) => !bad.includes(x.texts[k]);
      return `${say({ ...x, texts: x.texts.filter(left), args: x.args.filter(left) })}（配列の要素の ${x.join(bad.map((/** @type {any} */ w) => x.code((/^[^=+]*/.exec(w.text) || [''])[0])))} は、エラーになる）`;
    };
  }
  add('let', { cat: 'shell', builtin: true, sum: '計算をして、結果を変数に入れる', args: '式:raw+', opts: '', say: (x) => { const m = x.args.length === 1 && /^\w+$/.test((x.rawArg(0) || '').split('=')[0]) && /^(\w+)=([^=].*)$/.exec(x.rawArg(0) || ''); return m ? `変数 ${x.code(m[1])} を、${x.code(m[2])} を計算した結果にする` : x.args.length ? `${x.join(x.args)} を計算して、変数を変える` : null; } });
  add('man', { modes: '-K -w -W', cat: 'shell', noman: true, sum: 'コマンドのマニュアルを表示する', say: (x) => (x.has('-l') && x.args.length ? `マニュアルのファイル ${x.join(x.args)} を、読める形で表示する` : x.has('-k') && x.args.length ? `名前と短い説明に ${x.join(x.args)} を含むマニュアルを探す` : x.has('-f') && x.args.length ? `${x.join(x.args)} の短い説明を表示する` : null), given: ['コマンド {1} のマニュアルを表示する', 'マニュアルの {1} 章にある {2} を表示する', null], args: '章か名前*', each: (v, C, k, all) => (all.length > 1 && !k && /^[1-9]\w*$/.test(v) ? `マニュアルの章${{ 1: '（普通のコマンド）', 2: '（システムコール）', 3: '（C などの関数）', 4: '（デバイスのファイル）', 5: '（設定ファイルなどの形式）', 6: '（ゲーム）', 7: '（そのほかの解説）', 8: '（管理用のコマンド）' }[v] || ''}` : '調べる名前'), opts: '* -k --apropos | 名前と短い説明から、キーワードで探す\n-f --whatis | 短い説明だけを表示する\n-a --all | 見つかったものをすべて順に表示する\n--config-file -C =ファイル:path | 設定を {v} から読む\n-d --debug | デバッグ用の表示を出す\n-e --extension =種類 | 節の中の、種類が {v} のものだけを表示する\n-i --ignore-case | 名前の大文字と小文字を区別しない（書かなくても同じ）\n-I --match-case | 名前の大文字と小文字を区別する\n-K --global-apropos | すべてのマニュアルの本文から探す\n-l --local-file | マニュアルではなく、書いたファイルを読んで表示する\n-L --locale =言語 | {v} のマニュアルを表示する\n-M --manpath =場所 | マニュアルを {v} から探す\n-P --pager =コマンド:filter | 表示するのに {v} を使う\n-r --prompt =文 | less の下に出る文を {v} にする\n-R --recode =文字コード | もとの文章を、文字コード {v} にして出す\n-E --encoding =文字コード | 出力の文字コードを {v} にする\n-S -s --sections =節 | 節 {v} の中だけから探す\n-t --troff | 印刷用の形式にして標準出力に出す\n-T --troff-device [=機器] | {v} 用の形式にして出す\n-H --html [=ブラウザ] | HTML にして、ブラウザ {v} で表示する\n-u --update | マニュアルの一覧が古くないかも確かめる\n-w --where --path --location | 表示する代わりに、ファイルの場所を表示する\n-W --where-cat --location-cat | 表示する代わりに、整えたあとのファイルの場所を表示する\n-7 --ascii | 出せない文字を、似た ASCII の文字に置き換える\n--names-only | 名前だけから探す（--regex などと使う）\n--regex | 名前を正規表現として探す\n--wildcard | 名前を * や ? のパターンとして探す\n--no-subpages | git diff を git-diff とみなすような探し方をしない\n--no-hyphenation --nh | 語の途中で行を分けない\n--no-justification --nj | 行の右側をそろえない\n--warnings [=種類] | マニュアルの書き方の警告（{v}）も出す' });
  add('clear', { cat: 'shell', noman: true, sum: '画面を消す', args: '', opts: '-x | さかのぼって見られる分は消さない' });
  // +%Y%m%d のような形で書くと、どう出るか。知らない記号があれば、例は出さない
  const SAMPLE = { Y: '2026', y: '26', m: '01', d: '31', e: '31', H: '09', I: '09', M: '05', S: '07', F: '2026-01-31', T: '09:05:07', R: '09:05', D: '01/31/26', j: '031', a: 'Sat', A: 'Saturday', b: 'Jan', B: 'January', p: 'AM', u: '6', w: '6', '%': '%' };
  // -I や -R を付けたときの形の見本
  /** @param {any} x */
  const dateShape = (x) => {
    const iso = { '': '2026-01-31', date: '2026-01-31', hours: '2026-01-31T09+09:00', minutes: '2026-01-31T09:05+09:00', seconds: '2026-01-31T09:05:07+09:00', ns: '2026-01-31T09:05:07,123456789+09:00' };
    const pick = (/** @type {string} */ v) => iso[Object.keys(iso).find((k) => k && k.startsWith(v)) || ''];
    const as = x.has('-I') ? pick(x.raw('-I') || 'date') : x.has('--rfc-3339') ? pick(x.raw('--rfc-3339') || 'date').replace('T', ' ').replace(',', '.') : x.has('-R') ? 'Sat, 31 Jan 2026 09:05:07 +0900' : '';
    return as ? ` ${x.code(as)} のような形で` : '';
  };
  const dateSample = (v) => {
    if (!/^\+/.test(v || '') || /[$`]/.test(v) || !/%/.test(v)) return '';
    let ok = true;
    const t = v.slice(1).replace(/%(.?)/g, (m, c) => { if (!SAMPLE[c]) ok = false; return SAMPLE[c] || ''; });
    return ok ? `（例: ${t}）` : v === '+%s' ? '（1970 年からの秒数）' : '';
  };
  add('date', {
   also: '-u',
    cat: 'shell',
    sum: '今の日時を表示する。または、変える',
    args: '日時の形:datefmt?',
    // + で始まる形か、数字だけの日時しか書けない
    fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => { const o = info.operands[0]; return o && !o.word.dynamic && !o.word.glob && !/^[+\d]/.test(o.word.value) ? `${C(o.word.text)} の先頭に ${C('+')} がなく、日時としても読めないので、エラーになり、何もしない` : ''; },
    plusOperand: true,
    opts: `
      * -d --date =日時 | 今の代わりに {v} の日時を表示する
      * -u --utc --universal | 日本時間などではなく、協定世界時（UTC）で表示する
      * -s --set =日時 | マシンの日時を {v} に変える
      * -I --iso-8601 [=細かさ]{date:日付まで;hours:時まで;minutes:分まで;seconds:秒まで;ns:ナノ秒まで} | 2026-01-31 のような ISO 8601 の形式で表示する
      -r --reference =ファイル:path | ファイル {v} を最後に更新した日時を表示する
      -R --rfc-email | メールで使う形で表示する
      -f --file =ファイル:path | {v} に書いた日時を、1 行ずつ表示する
    --rfc-3339 =細かさ{date:日付まで;seconds:秒まで;ns:ナノ秒まで} | 2026-01-31 10:20:30+09:00 のような形で{v}表示する
    --debug | 日時をどう読み取ったかも表示する
    --resolution | 時計の細かさを表示する
    `,
    shortOptional: ['-I'],
    say: (x) => (x.has('-s') ? `マシンの日時を ${x.val('-s')} に変える` : x.args.length && /^\d/.test(x.rawArg(0) || '') ? `マシンの日時を ${x.arg(0)}（月日時分と年）に変える` : `${x.val('-d') ? `${x.val('-d')} の` : x.val('-r') ? `${x.val('-r')} を最後に更新した` : '今の'}日時を${x.args.length ? ` ${x.arg(0)} の形${dateSample(x.rawArg(0))}で` : dateShape(x)}表示する`),
  });
  add('cal', { cat: 'shell', noman: true, sum: 'カレンダーを表示する', given: ['{1} 年のカレンダーを表示する', '{2} 年 {1} 月のカレンダーを表示する', null], args: '月か年*', opts: '-3 | 前の月と次の月も表示する\n-y | 1 年分を表示する' });
  add('uname', { modes: '-a -r -m -s -n -o -v -p', cat: 'shell', sum: 'OS の名前や版などを表示する', args: '', opts: '* -a --all | カーネル、マシン、OS の名前や版をすべて表示する\n* -r --kernel-release | カーネルの版を表示する\n* -m --machine | CPU の種類を表示する\n-s --kernel-name | カーネルの名前を表示する\n-n --nodename | マシンの名前を表示する\n-o --operating-system | OS の名前を表示する\n-v --kernel-version | カーネルを作った日時などを表示する\n-p --processor | CPU の種類を表示する（分からないと unknown と出る）\n-i --hardware-platform | ハードウェアの種類を表示する（分からないことが多い）' });
  add('nproc', { cat: 'shell', sum: '使える CPU の数を表示する', args: '', opts: '--all | 使えないものも含めた数を表示する\n--ignore =数:num | {v} 個を除いた数を表示する' });
  add('yes', { given: ['文字 {*} を、止めるまで表示し続ける'], cat: 'shell', sum: '同じ文字（指定しないと y）を、止めるまで表示し続ける', args: '文字*', opts: '' });
  add('expr', { cat: 'shell', sum: '計算や文字列の比較をして、結果を表示する', args: '式:raw+', style: 'posix', opts: '', say: (x) => (x.args.length ? `${x.code(x.texts.map((w) => w.text).join(' '))} を計算して、結果を表示する` : null) });
  add('bc', { cat: 'shell', noman: true, sum: '入力に書いた式を計算して、結果を表示する（小数や大きな数も使える）', given: ['{*} に書いた式を計算して、結果を表示する'], args: 'ファイル:path*', opts: '* -l --mathlib | sin などの関数を使えるようにし、小数を 20 桁まで計算する\n-q --quiet | 始めの案内を表示しない' });
  // tmux の、どれに対して行うかを選ぶオプション
  const T_AT = '* -t =相手 | 対象を {v} にする（セッション:ウィンドウ.ペイン の形）';
  const T_NEW = `* -c =ディレクトリ:path | {v} の中で始める\n-e =名前=値 | 環境変数 {v} を渡す\n-F =形式 | -P で表示する内容の形を {v} にする\n-P | 作ったものの情報を表示する`;
  const T_LIST = `* -F =形式 | 表示する内容の形を {v} にする\n-f =条件 | {v} に合うものだけを表示する`;
  // ペインやウィンドウの中で動かすコマンドを、後ろに書けるもの
  const T_RUN = { style: 'posix', nest: 0, nestString: true, args: '実行するコマンド:cmd' };
  const inPane = (/** @type {any} */ x) => (x.nested ? '、その中で次のコマンドを実行する' : '');
  const T_KEYS = { Enter: 'Enter', 'C-m': 'Enter', 'C-c': 'Ctrl+C', 'C-d': 'Ctrl+D', 'C-z': 'Ctrl+Z', 'C-l': 'Ctrl+L', Space: 'スペース', Escape: 'Esc', Tab: 'Tab', Up: '↑', Down: '↓' };
  const at = (/** @type {any} */ x, /** @type {string} */ kind) => (x.has('-t') ? `${kind} ${x.val('-t')} ` : `今の${kind}`);
  /** @type {Record<string, string>} */
  const T_LAYOUT = { 'even-horizontal': '左右に同じ幅で並べる', 'even-vertical': '上下に同じ高さで並べる', 'main-horizontal': '大きなものを上に置いて並べる', 'main-vertical': '大きなものを左に置いて並べる', tiled: '縦と横に、同じ大きさで並べる' };
  const T_OPEN = (/** @type {any} */ x) => (x.nested ? 'inner' : 'maybe:開いた画面でする操作で決まる。開くだけなら、何も変わらない');
  add('tmux', {
    cat: 'shell',
    noman: true,
    sum: '1 つの端末で、いくつもの画面を使う。つなぎ直しても続きから使える',
    args: '',
    chain: true,
    opts: '* -L =名前 | 名前が {v} のサーバー（ほかと分けて動かす tmux）を使う\n-S =ファイル:path | サーバーとの通信に、ソケット {v} を使う\n-f =ファイル:path | 設定を {v} から読む\n-2 | 端末が 256 色を使えるものとして動かす\n-u | 端末が UTF-8 の文字を使えるものとして動かす\n-C | ほかのプログラムから操作しやすい形で動かす\n-v | 動きをログのファイルに書く\n-V | 版を表示する',
    say: (x) => (x.has('-V') || x.sub ? null : `新しいセッションを始める（tmux の画面を開く${x.has('-L') ? `。サーバーは ${x.val('-L')}` : ''}）`),
    subs: {
      'new-session new': { ...T_RUN, also: '-n -t -x -y', sum: '新しいセッションを始める', does: T_OPEN, opts: `* -s =名前 | セッションの名前を {v} にする\n* -d | つながずに、裏で動かす\n* -A | 同じ名前のセッションがあれば、作らずにつなぐ\n-n =名前 | はじめのウィンドウの名前を {v} にする\n-t =セッション | {v} と同じウィンドウを使う、もう 1 つのセッションにする\n-x =桁数:num | 幅を {v} 桁にする\n-y =行数:num | 高さを {v} 行にする\n-D | -A でつなぐとき、ほかの端末からは離す\n-E | 環境変数を読み直さない\n-X | ほかの端末から離すとき、そのシェルも終える\n-f =フラグ | つなぎ方を {v} にする\n${T_NEW}`, say: (x) => (x.has('-A') ? `セッション ${x.val('-s') || ''} があればつなぎ、なければ作って始める` : `新しいセッションを${x.has('-s') ? ` ${x.val('-s')} の名前で` : ''}始め${x.nested ? `て${inPane(x)}` : 'る'}`) + (x.has('-d') ? '（つながずに、裏で動かす）' : '') },
      'attach-session attach a at': { sum: '動いているセッションにつなぎ直す', does: 'read', args: '', opts: '* -t =セッション | セッション {v} につなぐ\n* -d | つないでいる、ほかの端末を離す\n-r | 見るだけにする（操作できない）\n-x | ほかの端末を離して、そのシェルも終える\n-E | 環境変数を読み直さない\n-c =ディレクトリ:path | 始める場所を {v} に変える\n-f =フラグ | つなぎ方を {v} にする', say: (x) => `動いているセッション${x.has('-t') ? ` ${x.val('-t')} ` : ''}につなぎ直す${x.has('-d') ? '（ほかの端末は離す）' : x.has('-r') ? '（見るだけ）' : ''}` },
      'detach-client detach': { sum: 'セッションを動かしたまま、画面から離れる', does: 'read', args: '', opts: '* -s =セッション | セッション {v} につないでいる端末を、すべて離す\n-t =端末 | 端末 {v} を離す\n-a | ほかの端末を、すべて離す\n-P | 離した端末のシェルも終える\n-E =コマンド:script | 離したあとに、端末で {v} を動かす' },
      'list-sessions ls': { sum: 'セッションの一覧を表示する', does: 'read', args: '', opts: T_LIST },
      'list-windows lsw': { sum: 'ウィンドウの一覧を表示する', does: 'read', args: '', opts: `* -a | すべてのセッションの分を表示する\n* -t =セッション | セッション {v} の分を表示する\n${T_LIST}` },
      'list-panes lsp': { sum: 'ペイン（分けた画面）の一覧を表示する', does: 'read', args: '', opts: `* -a | すべてのセッションの分を表示する\n-s | -t をセッションとして、その全部の分を表示する\n* -t =相手 | {v} の分を表示する\n${T_LIST}` },
      'list-clients lsc': { sum: 'つないでいる端末の一覧を表示する', does: 'read', args: '', opts: `-t =セッション | セッション {v} の分を表示する\n${T_LIST}` },
      'list-keys lsk': { sum: 'キーの割り当ての一覧を表示する', does: 'read', args: 'キー?', opts: '-N | キーと説明だけを表示する\n-T =表 | 表 {v} の割り当てだけを表示する\n-1 | はじめの 1 つだけを表示する\n-a | 説明のないキーも表示する\n-P =文字 | キーの前に {v} を付けて表示する' },
      'list-commands lscm': { sum: 'tmux のコマンドの一覧を表示する', given: ['tmux のコマンド {1} の書き方を表示する'], does: 'read', args: 'コマンド?', opts: '-F =形式 | 表示する内容の形を {v} にする' },
      'has-session has': { sum: 'セッションがあるかを調べる（終了コードで返す）', does: 'read', args: '', opts: '* -t =セッション | セッション {v} を調べる', say: (x) => (x.has('-t') ? `セッション ${x.val('-t')} があるかを調べる（終了コードで返す）` : null) },
      'kill-session': { sum: 'セッションを終える', does: 'change:中で動いているコマンドも終わる', args: '', opts: '* -t =セッション | セッション {v} を終える\n* -a | -t のセッションのほかを、すべて終える\n-C | 知らせの印だけを消す', say: (x) => (x.has('-a') ? `${at(x, 'セッション')}のほかの、すべてのセッションを終える（中で動いているコマンドも終わる）` : `${at(x, 'セッション')}を終える（中で動いているコマンドも終わる）`) },
      'kill-server': { sum: 'すべてのセッションを終える（中で動いているコマンドも終わる）', does: 'change:中で動いているコマンドも終わる', args: '', opts: '' },
      'kill-window killw': { sum: 'ウィンドウを閉じる（中で動いているコマンドも終わる）', does: 'change:中で動いているコマンドも終わる', args: '', opts: `${T_AT}\n-a | 対象のウィンドウのほかを、すべて閉じる` },
      'kill-pane killp': { sum: 'ペイン（分けた画面）を閉じる（中で動いているコマンドも終わる）', does: 'change:中で動いているコマンドも終わる', args: '', opts: `${T_AT}\n-a | 対象のペインのほかを、すべて閉じる` },
      'new-window neww': { ...T_RUN, also: '-d -t -k', sum: '新しいウィンドウを作る', does: T_OPEN, opts: `* -n =名前 | ウィンドウの名前を {v} にする\n* -d | 作っても、そちらに移らない\n${T_AT}\n-a | 今のウィンドウの次に作る\n-b | 今のウィンドウの前に作る\n-k | 同じ番号のウィンドウがあれば、閉じてから作る\n-S | 同じ名前のウィンドウがあれば、作らずに移る\n${T_NEW}`, say: (x) => `新しいウィンドウを${x.has('-n') ? ` ${x.val('-n')} の名前で` : ''}作${x.nested ? `って${inPane(x)}` : 'る'}` },
      'split-window splitw': { ...T_RUN, also: '-l -p -d -b -f -Z', sum: '画面を分けて、新しいペインを作る', does: T_OPEN, opts: `* -h | 左右に分ける\n* -v | 上下に分ける\n${T_AT}\n* -l =大きさ | 新しいペインの大きさを {v} にする（行や桁の数か、30% のような割合）\n-p =割合:num | 新しいペインの大きさを {v}% にする（古い書き方）\n-d | 分けても、新しいペインに移らない\n-b | 新しいペインを、左か上に作る\n-f | ウィンドウの端から端まで使って分ける\n-Z | 新しいペインを、画面いっぱいに広げる\n-I | 標準入力から受け取ったものを、新しいペインに表示する\n${T_NEW}`, say: (x) => `${x.has('-t') ? `${x.val('-t')} の` : ''}画面を${x.has('-h') ? '左右' : '上下'}に分けて、新しいペインを作${x.nested ? `り${inPane(x)}` : 'る'}` },
      'send-keys send': { sum: '動いているペインに、キーを打ったのと同じ入力を送る', does: 'maybe:送った入力でペインの中がすることで決まる', args: 'キー*', opts: `${T_AT}\n* -l | Enter などの名前も、普通の文字として送る\n-R | 端末の状態を元に戻す\n-X | コピーモードの操作を送る\n-N =回数:num | {v} 回繰り返す\n-H | キーを 16 進数の文字コードで書く\n-M | マウスの操作をそのまま送る\n-K | つないでいる端末のほうに送る\n-F | #{…} を値に置き換えてから送る\n-c =端末 | 端末 {v} の操作として送る`, each: (/** @type {string} */ v) => (T_KEYS[/** @type {keyof typeof T_KEYS} */ (v)] ? `${T_KEYS[/** @type {keyof typeof T_KEYS} */ (v)]}${/^C-/.test(v) && v !== 'C-m' ? '' : ' キー'}を押す` : null), say: (x) => { if (!x.args.length) return null; const list = x.args.map((/** @type {string} */ a, /** @type {number} */ k) => (!x.has('-l') && T_KEYS[/** @type {keyof typeof T_KEYS} */ (x.rawArg(k))] ? { key: T_KEYS[/** @type {keyof typeof T_KEYS} */ (x.rawArg(k))] } : { text: a })); const out = list.map((/** @type {any} */ i, /** @type {number} */ k) => (i.key ? `${i.key}${/^Ctrl/.test(i.key) ? '' : ' キー'}` : `${i.text}`) + (k + 1 < list.length ? (list[k + 1].key && !i.key ? ' と打ち、続けて ' : '、') : '')).join(''); return `${x.has('-t') ? `${x.val('-t')} の` : '今の'}ペインで、${out}${list[list.length - 1].key ? ' を押したのと同じ入力を送る' : ' と打ったのと同じ入力を送る'}`; } },
      'capture-pane capturep': { sum: 'ペインに出ている文字を取り出す', does: (/** @type {any} */ x) => (x.has('-p') ? 'read' : 'change:tmux の置き場所（バッファ）に入れる'), args: '', opts: `${T_AT}\n* -p | 取り出した文字を、標準出力に出す\n* -S =行 | {v} 行目から取り出す（- なら記録のはじめから、-100 なら 100 行前から）\n* -E =行 | {v} 行目まで取り出す\n-J | 折り返した行をつなげる\n-e | 色などの指定も残す\n-b =名前 | tmux の置き場所（バッファ）{v} に入れる\n-a | 切り替えた画面（vi などの画面）から取り出す\n-q | 失敗しても、エラーを出さない\n-C | 印字できない文字を \\\\ の形で出す\n-N | 行の終わりの空白を残す\n-T | 使われていない位置を無視する\n-P | 途中の、まだ読み終わっていない出力だけを取り出す`, say: (x) => `${x.has('-t') ? `${x.val('-t')} の` : '今の'}ペインに出ている文字を${x.has('-S') ? `、${x.raw('-S') === '-' ? '記録のはじめ' : /^-\d+$/.test(x.raw('-S')) ? `${x.raw('-S').slice(1)} 行前` : `${x.val('-S')} 行目`}から` : ''}取り出${x.has('-p') ? 'して、標準出力に出す' : 'す（tmux の中に入れておく）'}` },
      'select-window selectw': { sum: '使うウィンドウを切り替える', does: 'read', args: '', opts: `${T_AT}\n-l | 前に使っていたものに切り替える\n-n | 次のものに切り替える\n-p | 前のものに切り替える\n-T | 今のものを選んだときは、前に使っていたものに切り替える`, say: (x) => (x.has('-t') ? `使うウィンドウを ${x.val('-t')} に切り替える` : null) },
      'select-pane selectp': { sum: '使うペインを切り替える', does: 'read', args: '', opts: `${T_AT}\n* -L | 左のペインに移る\n* -R | 右のペインに移る\n* -U | 上のペインに移る\n* -D | 下のペインに移る\n-l | 前に使っていたペインに移る\n-m | 印を付ける\n-M | 印を外す\n-d | ペインへの入力を止める\n-e | ペインへの入力をまたできるようにする\n-Z | 広げたままにする\n-T =題名 | 題名を {v} にする`, say: (x) => (x.has('-t') && !x.has('-T', '-d', '-e', '-m') ? `使うペインを ${x.val('-t')} に切り替える` : null) },
      'next-window next': { sum: '次のウィンドウに切り替える', does: 'read', args: '', opts: '-t =セッション | セッション {v} で切り替える\n-a | 知らせのあるウィンドウに移る' },
      'previous-window prev': { sum: '前の番号のウィンドウに切り替える', does: 'read', args: '', opts: '-t =セッション | セッション {v} で切り替える\n-a | 知らせのあるウィンドウに移る' },
      'last-window last': { sum: '前に使っていたウィンドウに切り替える', does: 'read', args: '', opts: '-t =セッション | セッション {v} で切り替える' },
      'last-pane lastp': { sum: '前に使っていたペインに移る', does: 'read', args: '', opts: `${T_AT}\n-Z | 広げたままにする\n-d | 入力を止める\n-e | 入力をまたできるようにする` },
      'switch-client switchc': { sum: 'つないでいるセッションを切り替える', does: 'read', args: '', opts: '* -t =セッション | セッション {v} に切り替える\n-n | 次のセッションに切り替える\n-p | 前のセッションに切り替える\n-l | 前に使っていたセッションに切り替える\n-r | 見るだけかどうかを切り替える\n-c =端末 | 端末 {v} で切り替える\n-T =表 | キーの割り当ての表を {v} にする\n-E | 環境変数を読み直さない\n-Z | 広げたままにする' },
      'rename-session rename': { sum: 'セッションの名前を変える', does: 'change', args: '新しい名前', opts: '* -t =セッション | セッション {v} の名前を変える', say: (x) => (x.args.length ? `${at(x, 'セッション')}の名前を ${x.arg(0)} に変える` : null) },
      'rename-window renamew': { sum: 'ウィンドウの名前を変える', does: 'change', args: '新しい名前', opts: T_AT, say: (x) => (x.args.length ? `${at(x, 'ウィンドウ')}の名前を ${x.arg(0)} に変える` : null) },
      'resize-pane resizep': { sum: 'ペインの大きさを変える', given: ['ペインの大きさを {1} だけ変える'], does: 'change', args: '動かす量?', opts: `${T_AT}\n* -L | 境目を左に動かす\n* -R | 境目を右に動かす\n* -U | 境目を上に動かす\n* -D | 境目を下に動かす\n* -Z | 画面いっぱいに広げる。もう一度行うと戻す\n* -x =幅 | 幅を {v} にする\n* -y =高さ | 高さを {v} にする\n-M | マウスで変える\n-T | 今の位置より下の記録を取り除く` },
      'resize-window resizew': { sum: 'ウィンドウの大きさを変える', given: ['ウィンドウの大きさを {1} だけ変える'], does: 'change', args: '動かす量?', opts: `${T_AT}\n-L | 幅を狭くする\n-R | 幅を広くする\n-U | 高さを低くする\n-D | 高さを高くする\n-x =幅 | 幅を {v} にする\n-y =高さ | 高さを {v} にする\n-a | つないでいる端末のうち、いちばん小さいものに合わせる\n-A | つないでいる端末のうち、いちばん大きいものに合わせる` },
      'select-layout selectl': { sum: 'ペインの並べ方を変える', does: 'change', args: '並べ方?', each: (/** @type {string} */ v) => T_LAYOUT[v] || null, say: (x) => (T_LAYOUT[x.rawArg(0)] ? `ペインを、${T_LAYOUT[x.rawArg(0)]}` : null), opts: `${T_AT}\n-E | 同じ大きさにそろえる\n-n | 次の並べ方にする\n-p | 前の並べ方にする\n-o | 直前の並べ方に戻す` },
      'swap-pane swapp': { sum: '2 つのペインを入れ替える', does: 'change', args: '', opts: '* -s =ペイン | ペイン {v} を入れ替える\n* -t =ペイン | ペイン {v} と入れ替える\n-U | 前のペインと入れ替える\n-D | 次のペインと入れ替える\n-d | 使うペインを変えない\n-Z | 広げたままにする' },
      'swap-window swapw': { sum: '2 つのウィンドウを入れ替える', does: 'change', args: '', opts: '* -s =ウィンドウ | ウィンドウ {v} を入れ替える\n* -t =ウィンドウ | ウィンドウ {v} と入れ替える\n-d | 使うウィンドウを変えない' },
      'move-window movew': { sum: 'ウィンドウを、別の番号やセッションに移す', does: 'change', args: '', opts: '* -s =ウィンドウ | ウィンドウ {v} を移す\n* -t =移す先 | {v} に移す\n* -r | 番号を順に付け直す\n-a | 移す先の次に入れる\n-b | 移す先の前に入れる\n-d | 移しても、そちらに切り替えない\n-k | 移す先にあれば、閉じてから移す' },
      'break-pane breakp': { sum: 'ペインを、別のウィンドウに分ける', does: 'change', args: '', opts: '* -s =ペイン | ペイン {v} を分ける\n* -t =ウィンドウ | {v} の番号に作る\n-n =名前 | ウィンドウの名前を {v} にする\n-d | 分けても、そちらに切り替えない\n-a | 次の番号に作る\n-b | 前の番号に作る\n-P | 作ったものの情報を表示する\n-F =形式 | -P で表示する内容の形を {v} にする' },
      'join-pane joinp move-pane movep': { sum: 'ペインを、別のウィンドウの中に移す', does: 'change', args: '', opts: '* -s =ペイン | ペイン {v} を移す\n* -t =ペイン | {v} の横か下に入れる\n* -h | 左右に並べる\n* -v | 上下に並べる\n-l =大きさ | 大きさを {v} にする\n-b | 左か上に入れる\n-d | 移しても、使うペインを変えない\n-f | ウィンドウの端から端まで使う' },
      'respawn-pane respawnp': { ...T_RUN, sum: 'ペインの中のコマンドを、もう一度動かす', does: T_OPEN, opts: `${T_AT}\n* -k | 動いているコマンドを終わらせてから動かす\n-c =ディレクトリ:path | {v} の中で始める\n-e =名前=値 | 環境変数 {v} を渡す` },
      'pipe-pane pipep': { ...T_RUN, sum: 'ペインに出る文字を、コマンドにも渡し続ける。コマンドを書かなければ、やめる', does: (/** @type {any} */ x) => (x.nested ? 'inner' : 'change'), opts: `${T_AT}\n* -o | もう渡しているときは、やめる\n-O | ペインの出力を渡す\n-I | コマンドの出力を、ペインに打ち込む`, say: (x) => (x.nested ? `${at(x, 'ペイン')}に出る文字を、次のコマンドにも渡し続ける` : `${at(x, 'ペイン')}に出る文字を、コマンドに渡すのをやめる`) },
      'run-shell run': { ...T_RUN, sum: '画面を開かずに、コマンドを実行する', does: 'inner', opts: `${T_AT}\n* -b | 裏で動かす\n-d =秒数:num | {v} 秒待ってから動かす\n-C | tmux のコマンドとして実行する\n-c =ディレクトリ:path | {v} の中で動かす`, say: (x) => (x.nested ? `画面を開かずに、次のコマンドを実行する${x.has('-b') ? '（裏で動かす）' : ''}` : null) },
      'if-shell if': { sum: 'コマンドが成功したときだけ、tmux の操作をする', does: 'maybe:書いた操作で決まる', args: '調べるコマンド:script 成功したときの操作 失敗したときの操作?', opts: `${T_AT}\n-b | 裏で調べる\n-F | コマンドではなく、#{…} の値で決める` },
      'set-option set': { sum: '動いている tmux の設定を変える', does: 'shell', args: '設定 値?', opts: '* -g | すべてのセッションの設定を変える\n* -a | 今の値の後ろに足す\n* -u | 設定を取り消して、元に戻す\n-s | サーバーの設定を変える\n-w | ウィンドウの設定を変える\n-p | ペインの設定を変える\n-q | 知らない設定でも、エラーを出さない\n-o | もう決めてあれば、変えない\n-F | #{…} を値に置き換えてから入れる\n-U | ペインの設定も合わせて取り消す\n-t =相手 | {v} の設定を変える', say: (x) => (x.args.length > 1 ? `tmux の設定 ${x.arg(0)} を ${x.arg(1)} にする${x.has('-g') ? '（すべてのセッション）' : ''}` : x.args.length && x.has('-u') ? `tmux の設定 ${x.arg(0)} を元に戻す` : null) },
      'set-window-option setw': { sum: 'ウィンドウの設定を変える', does: 'shell', args: '設定 値?', opts: '* -g | すべてのウィンドウの設定を変える\n-a | 今の値の後ろに足す\n-u | 設定を取り消して、元に戻す\n-q | 知らない設定でも、エラーを出さない\n-o | もう決めてあれば、変えない\n-F | #{…} を値に置き換えてから入れる\n-t =ウィンドウ | ウィンドウ {v} の設定を変える', given: [null, 'ウィンドウの設定 {1} を {2} にする'] },
      'show-options show': { sum: 'tmux の設定を表示する', does: 'read', args: '設定?', opts: '* -g | すべてのセッションの設定を表示する\n* -v | 値だけを表示する\n-s | サーバーの設定を表示する\n-w | ウィンドウの設定を表示する\n-p | ペインの設定を表示する\n-q | 知らない設定でも、エラーを出さない\n-A | 上の段から受け継いだ設定も表示する\n-H | フック（自動で動く操作）も表示する\n-t =相手 | {v} の設定を表示する', given: ['tmux の設定 {1} を表示する'] },
      'bind-key bind': { sum: 'キーに、tmux の操作を割り当てる', does: 'shell', style: 'posix', args: 'キー 割り当てる操作*', opts: '* -n | プレフィックスキー（Ctrl+B）を押さなくても効くようにする\n* -r | 続けて打てるようにする\n-T =表 | 表 {v} に割り当てる\n-N =説明 | 説明 {v} を付ける', say: (x) => (x.args.length > 1 ? `キー ${x.arg(0)} に、tmux の操作 ${x.code(x.texts.slice(1).map((/** @type {ShellWord} */ w) => w.text).join(' '))} を割り当てる` : null) },
      'unbind-key unbind': { sum: 'キーの割り当てを外す', does: 'shell', args: 'キー?', opts: '* -a | すべて外す\n* -n | プレフィックスキー（Ctrl+B）が不要な割り当てを外す\n-T =表 | 表 {v} から外す\n-q | 失敗しても、エラーを出さない', given: ['キー {1} の割り当てを外す'] },
      'source-file source': { sum: '設定のファイルを読んで、動いている tmux に反映する', does: 'shell', args: 'ファイル:path+', opts: '-n | 読むだけで、実行しない\n-v | 読んだ行を表示する\n-q | ファイルがなくても、エラーを出さない\n-F | #{…} を値に置き換えてから読む\n-t =相手 | {v} に対して実行する', given: ['{*} の設定を読んで、動いている tmux に反映する'] },
      'display-message display': { sum: '画面の下に、短い文を出す', does: 'read', args: '文?', opts: `${T_AT}\n* -p | 標準出力に出す\n-a | 使える #{…} の一覧を表示する\n-d =ミリ秒:num | {v} ミリ秒のあいだ出す\n-F =形式 | 内容を {v} にする\n-I | 標準入力から受け取ったものを、ペインに表示する\n-l | #{…} を置き換えずに出す\n-N | キーを打っても消さない\n-v | 調べた手順も表示する\n-c =端末 | 端末 {v} に出す`, say: (x) => (x.args.length ? `${x.arg(0)} を${x.has('-p') ? '、標準出力に出す' : '、画面の下に出す'}` : null) },
      'set-environment setenv': { sum: '新しく作るペインに渡す環境変数を決める', given: ['新しく作るペインに渡す環境変数 {1} を空にする', '新しく作るペインに渡す環境変数 {1} を {2} にする'], does: 'shell', args: '名前 値?', opts: '* -g | すべてのセッションに渡すものを決める\n* -u | 取り消す\n-r | 新しいペインの環境から取り除く\n-h | ほかには見せない変数にする\n-F | #{…} を値に置き換えてから入れる\n-t =セッション | セッション {v} の分を決める' },
      'show-environment showenv': { sum: '新しく作るペインに渡す環境変数を表示する', given: ['新しく作るペインに渡す環境変数 {1} を表示する'], does: 'read', args: '名前?', opts: '* -g | すべてのセッションに渡すものを表示する\n-s | シェルのコマンドの形で表示する\n-h | ほかには見せない変数を表示する\n-t =セッション | セッション {v} の分を表示する' },
      'show-buffer showb': { sum: 'tmux でコピーした文字を表示する', does: 'read', args: '', opts: '-b =名前 | {v} に入れたものを表示する' },
      'list-buffers lsb': { sum: 'tmux でコピーした文字の一覧を表示する', does: 'read', args: '', opts: T_LIST },
      'save-buffer saveb': { sum: 'tmux でコピーした文字を、ファイルに書き込む', does: (/** @type {any} */ x) => (x.args[0] === '-' ? 'read' : 'change'), args: 'ファイル:path', opts: '-b =名前 | {v} に入れたものを書き込む\n-a | ファイルの後ろに書き足す', given: ['tmux でコピーした文字を {1} に書き込む'] },
      'load-buffer loadb': { sum: 'ファイルの中身を、tmux の置き場所（バッファ）に入れる', does: 'change', args: 'ファイル:path', opts: '-b =名前 | {v} の名前で入れる\n-w | 端末のクリップボードにも入れる\n-t =端末 | -w で使う端末を {v} にする' },
      'set-buffer setb': { sum: '文字を、tmux の置き場所（バッファ）に入れる', does: 'change', args: '文字?', opts: '-b =名前 | {v} の名前で入れる\n-a | 後ろに足す\n-n =名前 | 名前を {v} に変える\n-w | 端末のクリップボードにも入れる\n-t =端末 | -w で使う端末を {v} にする' },
      'paste-buffer pasteb': { sum: 'tmux でコピーした文字を、ペインに貼り付ける', does: 'maybe:貼り付けた文字でペインの中がすることで決まる', args: '', opts: `${T_AT}\n-b =名前 | {v} に入れたものを貼り付ける\n-d | 貼り付けたら消す\n-p | まとめて貼り付けたことを、中のプログラムに知らせる\n-r | 改行をそのまま送る\n-s =文字 | 改行の代わりに {v} を送る` },
      'clear-history clearhist': { sum: 'ペインの、上に流れた記録を消す', does: 'change', args: '', opts: `${T_AT}\n-H | リンクの記録も消す` },
      'wait-for wait': { sum: '合図が来るまで待つ。または、合図を送る', does: 'read', args: '合図の名前', opts: '* -S | 合図を送る\n-L | ほかが使えないようにロックする\n-U | ロックを外す', say: (x) => (x.args.length ? (x.has('-S') ? `合図 ${x.arg(0)} を送って、待っているものを先に進ませる` : x.has('-L', '-U') ? null : `合図 ${x.arg(0)} が来るまで待つ`) : null) },
      'start-server start': { sum: 'セッションを作らずに、tmux のサーバーだけを動かす', does: 'change:tmux のサーバーを動かす', args: '', opts: '' },
      'choose-tree': { sum: 'セッションやウィンドウの一覧から、使うものを選ぶ', does: 'read', args: '操作?', opts: `${T_AT}\n* -s | セッションの一覧から選ぶ\n* -w | ウィンドウの一覧から選ぶ\n-Z | 画面いっぱいに広げる\n-F =形式 | 表示する内容の形を {v} にする\n-f =条件 | {v} に合うものだけを出す\n-O =順 | {v} の順に並べる\n-r | 順を逆にする\n-N | 中身の見本を出さない\n-G | まとめたセッションも、すべて出す\n-K =形式 | 選ぶキーを {v} で決める` },
      'copy-mode': { sum: '上に流れた文字を見たり、コピーしたりする状態にする', does: 'read', args: '', opts: `${T_AT}\n-u | 1 画面分、上に戻る\n-e | いちばん下まで進んだら終わる\n-H | 位置の表示を隠す\n-M | マウスの操作で始める\n-q | この状態をやめる\n-s =ペイン | ペイン {v} の文字を見る` },
    },
  });
  add('nano', { cat: 'view', noman: true, modes: '-z', sum: 'ファイルを端末の中のエディターで開いて編集する', args: 'ファイル:path*', given: ['{*} をエディターで開いて編集する'], plus: (/** @type {string} */ v) => (/^\d+(?:,\d+)?$/.test(v) ? '開いたときに {v} 行目へ移る' : /^\//.test(v) ? '開いたときに、{v} で探した所へ移る' : '開いたときに {v} へ移る'), opts: `
    * -l --linenumbers | 行番号を表示する
    * -v --view | 読み取り専用で開く
    * -c --constantshow | 今いる行と桁を、いつも表示する
    * -B --backup | 保存するときに、前の中身を、名前の後ろに ~ を付けて残す
    * -w --nowrap | 長い行を、保存のときに分けない
    -b --breaklonglines | 長い行を、保存のときに分ける
    -S --softwrap | 長い行を、画面の中だけで折り返す
    -i --autoindent | 新しい行の頭を、前の行にそろえる
    -E --tabstospaces | 打ったタブを、空白にする
    -T --tabsize =幅:num | タブの幅を {v} にする
    -m --mouse | マウスを使えるようにする
    -k --cutfromcursor | 行の切り取りを、カーソルの所からにする
    -C --backupdir =場所:path | 控えを {v} に残す
    -f --rcfile =ファイル:path | 設定を {v} から読む
    -I --ignorercfiles | 設定のファイルを読まない
    -Y --syntax =言語 | {v} として色を付ける
    -r --fill =桁:num | 行を分ける桁を {v} にする
    -R --restricted | できることを絞って、書いたファイルだけを編集する
    -F --multibuffer | 読み込んだファイルを、別の画面で開く
    -H --historylog | 探した文字などを覚えておく
    -P --positionlog | 前に開いたときの位置を覚えておく
    -G --locking | ほかの人が同時に開かないように、印を付ける
    -L --nonewlines | 終わりに改行を足さない
    -N --noconvert | Windows や Mac の改行を、変えずに読む
    -u --unix | 保存するときに、Linux の改行にする
    -U --quickblank | 下の知らせを、1 回のキー操作で消す
    -a --atblanks | 画面の中で折り返すとき、空白の所で分ける
    -o --operatingdir =場所:path | 開けるファイルを {v} の中だけにする
    -s --speller =コマンド:prog | つづりを調べるのに {v} を使う
    -t --saveonexit | 終わるときに、聞かずに保存する
    -x --nohelp | 下の、キーの説明を出さない
    -z --listsyntaxes | 色を付けられる言語の一覧を表示する
  ` });
  add('vi vim', { cat: 'view', noman: true, sum: 'ファイルを端末の中のエディターで開いて編集する', args: 'ファイル:path*', plus: (/** @type {string} */ v) => (!v ? '開いたときに、最後の行へ移る' : /^\d+$/.test(v) ? '開いたときに {v} 行目へ移る' : /^\//.test(v) ? '開いたときに、{v} で探した所へ移る' : '開いたあとに、: の操作 {v} をする'), opts: '-c =操作 | （vim）開いたあとに、: の操作 {v} をする\n--cmd =操作 | （vim）設定を読む前に、: の操作 {v} をする\n-R | （vim）読み取り専用で開く\n-u =ファイル:path | （vim）設定を {v} から読む（NONE なら読まない）\n-o | （vim）ファイルを上下に並べて開く\n-O | （vim）ファイルを左右に並べて開く\n-p | （vim）ファイルごとに、タブを分けて開く\n-d | （vim）違う所に色を付けて、並べて開く\n-n | （vim）途中の内容を残すファイル（スワップ）を作らない\n-b | （vim）バイナリのファイルとして開く\n-S =ファイル:path | （vim）開いたあとに、{v} に書いた操作をする', say: (x) => `${x.join(x.args) || 'ファイル'} を端末の中のエディターで${x.has('-R') ? '、読み取り専用で開く' : x.has('-d') ? '並べて開いて、違う所に色を付ける' : '開いて編集する'}${x.has('-c') ? `。開いたあとに、${x.join(x.vals('-c'))} の操作をする` : /^\d+$/.test(x.plus) ? `。はじめに ${x.code(x.plus)} 行目へ移る` : x.plus[0] === '/' ? `。はじめに ${x.code(x.plus.slice(1))} が出てくる所へ移る` : ''}` });
  add('logger', { cat: 'service', sum: 'システムのログに、文を書き込む', args: '文*', opts: '* -t --tag =名前 | {v} という名前で記録する\n* -p --priority =重要度 | 種類と重要度を {v} にする\n-s --stderr | 画面（標準エラー出力）にも表示する', say: (x) => (x.args.length ? `システムのログに ${x.join(x.args)} と書き込む` : `${x.input}受け取った文を、システムのログに書き込む`) });

  // ---------- 使い方や種類を調べる、画面を扱う ----------

  add('whatis', { cat: 'shell', noman: true, sum: 'コマンドの説明を 1 行で表示する', args: '名前+', opts: '' });
  add('apropos', { cat: 'shell', noman: true, sum: 'コマンドの説明から、言葉に合うものを探す', given: ['コマンドの説明から、{*} に合うものを探す'], args: '言葉+', opts: '-a --and | すべての言葉に合うものだけを表示する\n-s --sections =章 | {v} 章だけを探す' });
  add('info', { given: ['{*} の詳しいマニュアル（info）を表示する（q で終わる）'], cat: 'shell', noman: true, sum: '詳しいマニュアル（info）を表示する（q で終わる）', args: '名前*', opts: '' });
  add('arch', { cat: 'shell', sum: 'CPU の種類（x86_64 など）を表示する', args: '', opts: '' });
  add('tty', { cat: 'shell', sum: '今使っている端末の名前を表示する', args: '', opts: '-s --silent --quiet | 何も表示せず、終了コードだけで返す' });
  add('logname', { cat: 'shell', sum: 'ログインしたユーザーの名前を表示する', args: '', opts: '' });
  add('logout', { cat: 'shell', builtin: true, sum: 'ログインしたシェルを終わる', given: ['終了コード {1} で、ログアウトする'], args: '終了コード?', opts: '' });
  add('hash', { say: (x) => (x.has('-l') ? `${x.args.length ? `コマンド ${x.join(x.args)} の、` : ''}覚えている場所を、もう一度使える形で表示する` : !x.args.length ? (x.has('-r') ? '覚えているコマンドの場所を、すべて忘れる' : null) : x.has('-d') ? `コマンド ${x.join(x.args)} の、覚えている場所を忘れる` : x.has('-t') ? `コマンド ${x.join(x.args)} の、覚えている場所を表示する` : x.has('-p') ? `${x.join(x.args)} と打つと ${x.val('-p')} が動くように、シェルに覚えさせる` : `コマンド ${x.join(x.args)} の場所を調べて、シェルに覚えさせる`), cat: 'shell', builtin: true, sum: 'シェルが覚えているコマンドの場所を表示する。または、忘れさせる', args: '名前*', opts: '* -r | 覚えている場所をすべて忘れる\n-d | 引数の名前の場所だけを忘れる\n-t | 引数の名前の場所を表示する\n-p =場所:path | 引数の名前を打つと、{v} が動くようにする\n-l | もう一度使える形で表示する' });
  add('builtin', { cat: 'shell', builtin: true, style: 'posix', nest: 0, sum: '同じ名前の関数があっても、シェルの組み込みコマンドを使う', args: '実行するコマンド:cmd', opts: '' });
  add('getopts', { cat: 'shell', builtin: true, sum: 'スクリプトに渡されたオプションを、1 つずつ読む', args: '使えるオプション 変数 引数*', opts: '', say: (x) => (x.args.length > 1 ? `渡されたオプションを 1 つ読んで、変数 ${x.arg(1)} に入れる（使えるのは ${x.arg(0)}）` : null) });
  add('shopt', { cat: 'shell', builtin: true, man: 'shopt', sum: 'bash の細かい動き方の設定を表示する。または、切り替える', args: '設定*', opts: '* -s | 設定を有効にする\n* -u | 設定を無効にする\n-q | 表示せずに、結果だけを返す\n-p | もう一度使える形で表示する\n-o | set -o で切り替える設定に対して行う', say: (x) => (x.args.length && x.has('-s', '-u') ? `bash の設定 ${x.join(x.args)} を${x.has('-s') ? '有効' : '無効'}にする` : null) });
  add('getopt', { cat: 'shell', style: 'posix', sum: 'スクリプトに渡されたオプションを、扱いやすい順番に並べ直して表示する', args: '引数*', opts: '* -o --options =文字 | 使える 1 文字のオプションを {v} にする（: を付けると値を取る）\n* -l --longoptions --long =名前 | 使える長い名前のオプションを {v} にする\n* -n --name =名前 | エラーを {v} の名前で表示する\n-q --quiet | エラーを表示しない\n-Q --quiet-output | 並べ直した結果を表示しない\n-a --alternative | 長い名前のオプションを - 1 つで書けるようにする\n-s --shell =シェル | {v} の書き方で引用符を付ける\n-u --unquoted | 引用符を付けずに表示する\n-T --test | どの版の getopt かを調べる' });
  add('mapfile readarray', { fail: badDoor, cat: 'shell', builtin: true, man: 'mapfile', sum: '入力を 1 行ずつ読んで、配列に入れる', args: '配列?', opts: '* -t | 行の終わりの改行を外す\n-n =行数:num | {v} 行まで読む\n-s =行数:num | 始めの {v} 行を飛ばす\n-d =文字 | 行の区切りを {v} にする\n-u =番号:num | ファイルディスクリプター {v} から読む\n-O =番号:num | 配列の {v} 番から入れる\n-C =コマンド | 決まった行数を読むごとに、{v} を実行する\n-c =行数:num | -C のコマンドを、{v} 行ごとに実行する', say: (x) => `${x.from || (x.here ? `文字列 ${x.here} ` : x.doc ? '下に書いた文' : x.stdin ? '受け取ったもの' : '入力')}を ${x.has('-d') ? (x.raw('-d') === '' ? 'ヌル文字' : x.val('-d')) + ' で区切って 1 つずつ' : '1 行ずつ'}読んで、配列 ${x.args.length ? x.arg(0) : x.code('MAPFILE')} に入れる` });
  add('compgen', { cat: 'shell', builtin: true, sum: '条件に合う言葉の一覧を作って表示する（Tab キーで続きを補う仕組みで使う）', given: ['{1} で始まる言葉の一覧を作って表示する（Tab キーで続きを補う仕組みで使う）'], args: '始めの文字?', opts: '* -W =言葉の並び | 言葉を {v} から選ぶ\n* -f | ファイルの名前から選ぶ\n* -d | ディレクトリの名前から選ぶ\n* -c | コマンドの名前から選ぶ\n-v | 変数の名前から選ぶ\n-u | ユーザーの名前から選ぶ\n-A =種類 | {v} の種類の名前から選ぶ（function なら関数）\n-a | 別名（alias）から選ぶ\n-b | 組み込みコマンドの名前から選ぶ\n-k | 予約語から選ぶ\n-F =関数 | 関数 {v} で一覧を作る\n-G =パターン:pattern | {v} に合うファイルの名前から選ぶ\n-X =パターン:pattern | {v} に合うものを除く\n-P =文字 | 先頭に {v} を付ける\n-S =文字 | 終わりに {v} を付ける' });
  add('complete', { cat: 'shell', builtin: true, sum: 'Tab キーで続きを補うときの動きをコマンドごとに決める', given: ['コマンド {*} の引数を、Tab キーで補うときの動きを決める'], args: 'コマンド*', opts: '* -F =関数 | 関数 {v} で候補を作る\n* -W =言葉の並び | 候補を {v} にする\n-o =設定 | 補い方の設定 {v} を使う（nospace なら、あとに空白を入れない）\n-p | 今の設定を表示する\n-r | 設定を消す\n-f | ファイルの名前から補う\n-d | ディレクトリの名前から補う\n-c | コマンドの名前から補う\n-u | ユーザーの名前から補う\n-C =コマンド | {v} を動かした結果から補う\n-A =種類 | {v} の種類の名前から補う\n-D | ルールのないコマンドの動きを決める\n-E | 何も打っていないときの動きを決める', say: (x) => (x.has('-p') || !x.args.length && !x.has('-r', '-D', '-E') ? `${x.args.length ? `コマンド ${x.join(x.args)} の、` : ''}Tab キーで続きを補う設定を表示する` : null) });
  add('pushd', { cat: 'shell', builtin: true, sum: '今いる場所を覚えてから、別のディレクトリに移る（popd で戻る）', given: ['今いる場所を覚えてから、{1} に移る（popd で戻る）'], args: '場所:path?', opts: '-n | 移らずに、覚えるだけにする' });
  add('popd', { cat: 'shell', builtin: true, sum: 'pushd で覚えた前の場所に戻る', args: '', opts: '-n | 移らずに、覚えた場所を消すだけにする' });
  add('dirs', { modes: '-c', cat: 'shell', builtin: true, sum: 'pushd で覚えた場所の一覧を表示する', args: '', opts: '* -v | 番号を付けて、1 行に 1 つ表示する\n-p | 1 行に 1 つ表示する\n-c | 覚えた場所をすべて消す\n-l | ~ を使わずに表示する' });
  add('tput', { cat: 'shell', sum: '端末の色や位置を変える文字を出力する。大きさも調べられる', args: '項目 値*', opts: '-T =種類 | 端末の種類を {v} とする', say: (x) => ({ cols: '端末の幅（文字の数）を表示する', lines: '端末の高さ（行の数）を表示する', clear: '画面を消す', bold: 'このあとの文字を太くする', sgr0: '文字の色や太さを元に戻す', setaf: `このあとの文字の色を番号 ${x.arg(1)} にする`, setab: `このあとの背景の色を番号 ${x.arg(1)} にする` })[x.rawArg(0)] || null });
  add('stty', { modes: '-a -g', cat: 'shell', dashOperand: /^-[a-z]{3,}$/, sum: '端末の設定を表示する。または、変える', args: '設定*', opts: '* -a --all | すべての設定を表示する\n-g --save | あとで元に戻せる形で表示する', say: (x) => (x.args.length === 1 ? ({ size: '端末の高さと幅を表示する', '-echo': '打った文字を表示しないようにする', echo: '打った文字を表示するようにする', sane: '端末の設定を普通の状態に戻す' })[x.rawArg(0)] || null : null) });
  add('reset', { cat: 'shell', noman: true, sum: '乱れた端末の表示を元に戻す', args: '', opts: '' });
  add('script', { given: ['端末の画面に出たものを {1} に記録する（exit で終わる）'], cat: 'shell', sum: '端末の画面に出たものをファイルに記録する（exit で終わる）', args: 'ファイル:path?', opts: '* -a --append | ファイルに書き足す\n* -c --command =コマンド:script | {v} を動かして、その画面を記録する\n* -q --quiet | 始まりと終わりの案内を表示しない\n-f --flush | 出力のたびに書き込む' });
  add('screen', { cat: 'shell', noman: true, style: 'posix', sum: '接続が切れても残る画面を使う（tmux と同じ役目）', args: (x) => (x.has('-X') ? '命令+' : '実行するコマンド:cmd'), nest: (x) => (x.has('-X', '-r', '-x', '-ls', '-R', '-RR', '-wipe', '-Q', '-v') ? undefined : 0), opts: '* -S =名前 | 画面に名前 {v} を付ける\n* -r [=名前] | 前に離れた画面（{v}）に戻る\n* -ls -list | 画面の一覧を表示する\n* -d | ほかでつないでいる画面を離す\n* -x [=名前] | ほかの人もつないでいる画面に、一緒につなぐ\n-dm | 画面を開かずに、裏で始める\n-m | screen の中から動かしたときも、新しい画面を始める\n-L | 出力をファイルに記録する\n-X | 動いている画面に命令を送る\n-D | つないでいる端末を切って、離す\n-R [=名前] | 離れた画面（{v}）があれば戻り、なければ新しく始める\n-RR | 離れた画面が 2 つ以上あれば、はじめのものに戻る\n-p =ウィンドウ | はじめに見るウィンドウ（-X なら命令を送る先）を {v} にする\n-t =題名 | ウィンドウの題名を {v} にする\n-c =ファイル:path | 設定を .screenrc の代わりに {v} から読む\n-h =行数:num | 上に流れた記録を {v} 行まで残す\n-s =シェル | 中で動かすシェルを {v} にする\n-T =種類 | 端末の種類（TERM）を {v} にする\n-e =キー | 操作の始まりのキーを {v} にする\n-U | UTF-8 の文字を使えるようにする\n-q | 始めるときの知らせを出さない\n-wipe [=名前] | もう動いていない画面の記録を片付ける\n-Q | 動いている画面に問い合わせて、答えを標準出力に出す\n-v | 版を表示する', longNames: true, valueNext: ['-r', '-x', '-R', '-wipe'], say: (x) => (x.has('-ls') ? '残っている画面の一覧を表示する' : x.has('-r') ? `前に離れた画面${x.val('-r') ? ` ${x.val('-r')} ` : ''}に戻る${x.has('-D', '-d') ? '（ほかの端末でつないでいれば、離してから）' : ''}` : x.has('-R', '-RR') ? `離れた画面${x.val('-R') || x.val('-S') ? ` ${x.val('-R') || x.val('-S')} ` : ''}があれば戻り、なければ新しく始める${x.has('-D', '-d') ? '（ほかの端末でつないでいれば、離してから）' : ''}` : x.has('-wipe') ? 'もう動いていない画面の記録を片付ける' : x.has('-x') ? `ほかの端末でもつないでいる画面${x.val('-x') ? ` ${x.val('-x')} ` : ''}に、一緒につなぐ` : x.has('-D', '-d') && !x.has('-dm', '-m') && !x.nested ? 'ほかの端末でつないでいる画面を離す（中のコマンドは動き続ける）' : !x.has('-X', '-Q', '-v') ? `接続が切れても残る画面を${x.has('-S') ? ` ${x.val('-S')} の名前で` : ''}始め${x.nested ? 'て、その中で次のコマンドを実行する' : 'る'}${x.has('-dm') || x.has('-d') && x.has('-m') ? '（画面は開かずに、裏で動かす）' : ''}` : x.has('-X') && x.args.length ? `${x.has('-S') ? `画面 ${x.val('-S')} ` : '動いている画面'}${x.rawArg(0) === 'quit' ? 'を終える（中で動いているコマンドも終わる）' : `に、screen の命令 ${x.args.join(' ')} を送る`}` : null) });
  const GPG = '-s -b -k -K --import --export --verify --gen-key --dearmor --clear-sign --store --fingerprint --show-keys --check-signatures --list-packets --export-secret-keys --export-secret-subkeys --export-ssh-key --delete-keys --delete-secret-keys --delete-secret-and-public-key --quick-generate-key --generate-key --full-gen-key --edit-key --sign-key --lsign-key --change-passphrase --generate-revocation --recv-keys --send-keys --search-keys --refresh-keys --fetch-keys --import-ownertrust --export-ownertrust --update-trustdb --check-trustdb --enarmor --print-md --card-status';
  add('gpg', { last: '-o', vain: '-r', idle: { '-r': (/** @type {any} */ info) => !info.opts.some((/** @type {any} */ o) => o.key === '-e') && info.opts.some((/** @type {any} */ o) => ` -s -b --clear-sign -c ${GPG} `.includes(` ${o.key} `) || o.key === '-d') }, modes: GPG, cat: 'dev', noman: true, sum: 'ファイルを暗号化する。署名したり、確かめたりもする', args: 'ファイル:path*', opts: '* -c --symmetric | パスワードで暗号化する\n* -d --decrypt | 暗号を元に戻す\n* -e --encrypt | 相手の公開鍵で暗号化する\n* -r --recipient =相手 | {v} の鍵を使う\n* -s --sign | 署名する\n* --verify | 署名を確かめる\n* --import | 鍵を取り込む\n* -k --list-keys --list-public-keys | 公開鍵の一覧を表示する\n* -o --output =ファイル:path | 結果を {v} に書き込む\n-a --armor | テキスト形式（ASCII armor）で出力する\n-b --detach-sign | 署名だけを、元のファイルとは別に作る\n-K --list-secret-keys | 秘密鍵の一覧を表示する\n--export | 公開鍵を取り出す\n--gen-key --full-generate-key | 鍵を作る\n--dearmor | テキスト形式（ASCII armor）から元のデータに戻す\n--batch | 対話しない\n--yes | 確認に「はい」と答える\n-n --dry-run | 実際には変えずに試す\n--with-colons | プログラムで読みやすい、: で区切った形で表示する\n--with-fingerprint | 指紋も表示する\n--clear-sign --clearsign | 文章を読める形のまま、署名を付ける\n-u --local-user =鍵 | 署名に {v} の鍵を使う\n--default-key =鍵 | 既定の鍵を {v} にする\n-R --hidden-recipient =相手 | {v} の鍵を使う（誰宛てかは書き残さない）\n--store | 暗号化せずに、GPG 形式にまとめる\n--fingerprint | 鍵の一覧を、指紋（鍵を見分ける値）と一緒に表示する\n--show-keys | ファイルの中の鍵を取り込まずに表示する\n--check-signatures --check-sigs | 鍵の一覧を、付いている署名も確かめて表示する\n--list-packets | 中のパケット（データの部品）の並びを表示する\n--export-secret-keys | 秘密鍵を取り出す\n--export-secret-subkeys | 秘密鍵のうち、副鍵だけを取り出す\n--export-ssh-key =鍵 | 鍵 {v} を SSH の公開鍵の形で取り出す\n--delete-keys --delete-key | 公開鍵を消す\n--delete-secret-keys --delete-secret-key | 秘密鍵を消す\n--delete-secret-and-public-key --delete-secret-and-public-keys | 秘密鍵と公開鍵の両方を消す\n--quick-generate-key --quick-gen-key | 質問を減らして、鍵を作る\n--generate-key | 鍵を作る\n--full-gen-key | 細かい所まで聞かれながら、鍵を作る\n--edit-key | 鍵の期限や信用の度合いを画面で変える\n--sign-key | 相手の公開鍵に署名する\n--lsign-key | 相手の公開鍵に、外へ出さない署名をする\n--change-passphrase --passwd | 秘密鍵のパスワードを変える\n--generate-revocation --gen-revoke | 鍵を使えなくするための証明書を作る\n--keyserver =URL | 鍵のサーバーとして {v} を使う\n--recv-keys --receive-keys | 鍵のサーバーから、公開鍵を取り込む\n--send-keys | 鍵のサーバーに、公開鍵を送る\n--search-keys | 鍵のサーバーで鍵を探す\n--refresh-keys | 持っている公開鍵を鍵のサーバーで新しくする\n--fetch-keys | URL から公開鍵を取り込む\n--import-ownertrust | 信用の度合いの記録を取り込む\n--export-ownertrust | 信用の度合いの記録を表示する\n--update-trustdb | 信用の度合いを聞きながら、記録を新しくする\n--check-trustdb | 信用の記録を聞かずに新しくする\n--enarmor | テキスト形式（ASCII armor）に変える\n--print-md =方式 | ハッシュ値を {v} で計算して表示する\n--card-status | IC カードの中身を表示する\n--keyring =ファイル:path | 鍵束（鍵を入れるファイル）として {v} も使う\n--no-default-keyring | 既定の鍵束（鍵を入れるファイル）を使わない\n--homedir =場所:path | 設定と鍵を置く所を {v} にする\n--trust-model =決め方{pgp:署名のつながりで決める;classic:古い決め方;tofu:はじめて見た鍵を信用する;tofu+pgp:両方を使う;direct:自分で決める;always:いつも信用する;auto:記録に合わせる} | 鍵を信用するかの決め方を {v} にする\n--always-trust | 鍵をいつも信用する\n--pinentry-mode =方法{default:通常の画面;ask:聞く;cancel:聞かずにやめる;error:聞かずにエラーにする;loopback:端末や --passphrase で受け取る} | パスワードの受け取り方を {v} にする\n--keyid-format =形式{none:出さない;short:短い形;0xshort:0x の付いた短い形;long:長い形;0xlong:0x の付いた長い形} | 鍵の番号を {v} で表示する\n--passphrase =パスワード | パスワードを {v} にする（ほかの人に見られることがある）\n--passphrase-file =ファイル:path | パスワードを {v} から読む\n--passphrase-fd =番号:num | パスワードを番号 {v} の入力から読む\n--cipher-algo =方式 | 暗号の方式を {v} にする\n--digest-algo =方式 | ハッシュの方式を {v} にする\n--compress-algo =方式 | 圧縮の方式を {v} にする\n-z --compress-level =強さ:num | 圧縮の強さを {v} にする\n-t --textmode | 文字のファイルとして扱う\n--multifile | ファイルをいくつも並べて渡す\n--no-tty | 端末に何も表示しない\n-q --quiet | 途中の知らせを減らす\n-v --verbose | 途中でしていることも表示する\n-i --interactive | ファイルを置き換える前に聞く\n--expert | 普通は勧めない操作も選べるようにする\n--status-fd =番号:num | 進み具合を番号 {v} の出力に書く\n--status-file =ファイル:path | 進み具合を {v} に書き込む\n--logger-file --log-file =ファイル:path | 記録を {v} に書き込む\n--no-symkey-cache | -c のパスワードを覚えておかない', say: (x) => { const fed = !x.args.length && (x.from || x.stdin); const f = x.args.length ? `${x.join(x.args)} ` : x.has('-c', '-d', '-e') ? `${x.input}受け取ったもの` : ''; const to = x.has('-o') ? `、${x.val('-o')} に書き込む` : fed ? '、標準出力に出す' : ''; if (x.has('-c')) return `${f}をパスワードで暗号化${to ? `し${to}` : 'する'}`; if (x.has('-d')) return `${f}の暗号を元に戻${to ? `し${to}` : 'して、出力する'}`; if (x.has('--verify')) return `${f}の署名が正しいかを確かめる`; if (x.has('-e')) return `${f}を${x.has('-r') ? ` ${x.val('-r')} の` : '相手の'}公開鍵で暗号化${to ? `し${to}` : 'する'}`; if (x.has('--dearmor')) return `${f || '受け取ったもの'}を、テキスト形式（ASCII armor）から元のバイナリに戻${to ? `し${to}` : 'して、出力する'}`; if (x.has('--import')) return `${f}の鍵を取り込む`; if (x.has('-k')) return '持っている公開鍵の一覧を表示する'; if (x.has('-K')) return '持っている秘密鍵の一覧を表示する'; if (x.has('--clear-sign')) return `${f || '受け取った文章'}に、読める形のまま署名を付け${to ? `${to.replace(/^、/, 'て、')}` : 'る'}`; const own = x.has('-a', ...GPG.split(' ')); return !own ? `${f || `${x.input}受け取ったもの`}の中身を見て、暗号なら元に戻し、署名なら正しいかを確かめる` : null; } });
  const { sum, opts, subs } = root.CommandDict.get('docker').subMap.get('compose');
  add('docker-compose', { cat: 'dev', noman: true, globals: COMPOSE_G, sum, opts, subs });
})(typeof window !== 'undefined' ? window : globalThis);
