/* ファイルとディレクトリ、探す、圧縮と展開のコマンド。書き方は base.js を参照 */
(function (root) {
  'use strict';
  const { add } = root.CommandDict;

  /** @type {any} */
  const LS = {
    cat: 'file',
    sum: 'ファイルとディレクトリの一覧を表示する',
    args: '見る場所:path*',
    opts: `
      * -l | 1 行に 1 つずつ、権限、所有者、大きさ、更新日時も表示する
      * -a --all | 名前が . で始まる隠しファイルも表示する
      -A --almost-all | 隠しファイルも表示する（. と .. は除く）
      * -h --human-readable | 大きさを 1K や 234M のような読みやすい単位で表示する（-l や -s と一緒に使う）
      * -t | 更新日時の新しい順に並べる
      * -r --reverse | 並び順を逆にする
      * -R --recursive | 中のディレクトリの中身もすべてたどって表示する
      * -S | 大きい順に並べる
      * -d --directory | ディレクトリの中身ではなく、ディレクトリそのものを表示する
      -1 | 1 行に 1 つずつ、名前だけを表示する
      -F --classify [=いつ] | 名前のあとに、種類を示す記号を付ける（ディレクトリは /、実行できるファイルは *、シンボリックリンクは @ など）
      -i --inode | inode の番号も表示する
      -n --numeric-uid-gid | -l と同じ表示で、所有者とグループを番号で表示する
      -s --size | 使っているディスクの量も表示する
      -X | 拡張子の順に並べる
      -v | 名前の中の数字を数の大きさの順に並べる
      -c | -lt と一緒のときは ctime（属性などが変わった日時）で並べて表示し、-l だけのときは ctime を表示して名前順に並べる
      -u | -lt と一緒のときはアクセス日時で並べて表示し、-l だけのときはアクセス日時を表示して名前順に並べる
      -g | -l と同じ表示で、所有者を出さない
      -o | -l と同じ表示で、グループを出さない
      -L --dereference | シンボリックリンクのときは、リンク先のファイルの情報を表示する
      -Z --context | SELinux のセキュリティコンテキストを表示する
      -U | 並べ替えず、ディレクトリに記録されている順に表示する
      -I --ignore =パターン:pattern | {v} に合う名前を表示しない
      --color [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 種類ごとに色を付ける
      --sort =並べ方{none:並べ替えない;size:大きさ;time:日時;version:名前の中の数字;extension:拡張子;width:名前の長さ} | 並べ方を {v} にする
      --time =日時の種類{atime:アクセス日時;ctime:属性などが変わった日時;mtime:更新日時;birth:作成日時} | 表示や並べ替えに使う日時を {v} にする
      --time-style =形式{full-iso:秒より細かい所まで;long-iso:2026-01-31 09:30 の形式;iso:短い形;locale:言語の設定に合わせた形} | -l の日時の形式を {v} にする
      --full-time | -l と同じ表示で、日時を秒より細かい所まで表示する
      --group-directories-first | ディレクトリをファイルより先に並べる
      -Q --quote-name | 名前を " で囲んで表示する
    -m | 名前をカンマで区切って並べる
    -C | 名前を、縦の順に列に分けて並べる
    -x | 名前を、横の順に列に分けて並べる
    -p | ディレクトリの名前の後ろに / を付ける
    --file-type | 種類を示す印を付ける（-F から、実行できるファイルの * を除いたもの）
    --indicator-style =形式{none:付けない;slash:ディレクトリに / だけ;file-type:* を除く印;classify:すべての印} | 名前の後ろに付ける印を「{v}」にする
    --format =形式{across:横の順の列;commas:カンマ区切り;long:詳しい形;single-column:1 行に 1 つ;verbose:詳しい形;vertical:縦の順の列} | 並べ方を「{v}」にする
    -w --width =文字数:num | 画面の幅を {v} 文字とみなして並べる（0 は無制限）
    -T --tabsize =文字数:num | タブの幅を {v} 文字とみなす
    -N --literal | 名前を引用符で囲まずに、そのまま表示する
    -b --escape | 表示できない文字や空白を、バックスラッシュを付けた形で表示する
    -q --hide-control-chars | 表示できない文字を ? にする
    --show-control-chars | 表示できない文字も、そのまま出す
    --quoting-style =形式 | 名前の引用符の付け方を {v} にする（literal、shell、c など）
    -f | 並べ替えずに、. で始まるものも含めてすべて表示する
    -B --ignore-backups | 名前が ~ で終わるものを表示しない
    --hide =パターン:pattern | {v} に合うものを表示しない（-a か -A を付けると表示する）
    -H --dereference-command-line | 引数に書いたシンボリックリンクは、リンク先を表示する
    --dereference-command-line-symlink-to-dir | 引数に書いたシンボリックリンクがディレクトリを指すとき、その中を表示する
    -k --kibibytes | -s などの大きさを、1024 バイト単位で表示する
    --block-size =単位 | 大きさを {v}（K や M など）の単位で表示する
    --si | -h と同じ形で、1000 を 1K とする
    -G --no-group | -l のとき、グループを表示しない
    --author | -l のとき、ファイルの作者も表示する
    -D --dired | Emacs で読み込むための情報を付ける
    --hyperlink [=いつ]{auto:画面に出すときだけ;always:いつも;never:付けない} | 名前を、クリックして開けるリンクにする
    --zero | 1 件ごとの区切りを、改行の代わりにヌル文字にする
    `,
    say: (x) => {
      const where = x.args.length ? `${x.join(x.args)} の` : x.has('-d') ? '今いるディレクトリ' : '今いるディレクトリの';
      const what = x.has('-d') ? (x.args.length ? '情報' : 'そのものの情報') : `一覧${x.has('-R') ? '（中のディレクトリもたどる）' : ''}`;
      // ls -d */ はディレクトリの名前だけを見るときの決まった書き方
      if (x.has('-d') && x.args.length === 1 && x.rawArg(0) === '*/' && !x.has('-l') && x.name !== 'll') return '今いるディレクトリの中の、ディレクトリの名前だけを表示する';
      const extra = [];
      if (x.has('-i')) extra.push('inode の番号も付けて');
      if (x.has('-a', '-A')) extra.push('隠しファイルも含めて');
      if (x.name === 'll' || x.has('-l', '-n', '-g', '-o', '--full-time')) extra.push('権限や大きさなどの詳しい情報付きで');
      const back = x.has('-r');
      const order = x.has('-t') ? (back ? '更新日時の古い順に' : '更新日時の新しい順に') : x.has('-S') ? (back ? '小さい順に' : '大きい順に') : x.has('-v') ? `名前の中の数を、数の大きさで比べた${back ? '逆の' : ''}順に` : x.has('-X') ? '拡張子の順に' : x.has('-U') ? '並べ替えずに' : back ? '名前の逆の順に' : '';
      const by = x.raw('--sort');
      const sorted = { none: '並べ替えずに', size: back ? '小さい順に' : '大きい順に', time: back ? '更新日時の古い順に' : '更新日時の新しい順に', version: `名前の中の数を、数の大きさで比べた${back ? '逆の' : ''}順に`, extension: '拡張子の順に', width: back ? '名前の長い順に' : '名前の短い順に' }[by || ''] || order;
      if (sorted) extra.push(sorted);
      return `${where}${what}を、${extra.join('、')}${extra.length ? '' : ''}表示する`.replace('を、表示', 'を表示');
    },
  };
  add('ls dir', LS);
  // 多くの環境で、はじめから付いている別名
  add('ll', { ...LS, man: 'ls', sum: 'ファイルとディレクトリの一覧を、詳しい情報付きで表示する（ls -l に付けた別名）' });
  add('la', { ...LS, man: 'ls', sum: '隠しファイルも含めて、ファイルとディレクトリの一覧を表示する（ls -A に付けた別名）', say: (x) => LS.say({ ...x, has: (/** @type {string[]} */ ...k) => k.includes('-A') || x.has(...k) }) });

  add('cp', {
   also: '-i -n -u -p',
    cat: 'file',
    sum: 'ファイルやディレクトリをコピーする',
    args: (x) => (x.has('-t') ? 'コピー元:path+' : 'コピー元:path+ コピー先:path'),
    opts: `
      * -r -R --recursive | ディレクトリを中身ごとコピーする
      * -a --archive | ディレクトリを中身ごと、権限、日時、所有者、シンボリックリンクなどもできるだけ保ってコピーする（-d、-R、--preserve=all をまとめたもの）
      * -p | 権限、所有者、日時を保つ（--preserve=mode,ownership,timestamps と同じ）
      * -i --interactive | 同じ名前のファイルを上書きする前に、確認する
      * -v --verbose | コピーしたものを表示する
      * -u --update [=いつ]{all:=同じ名前のファイルがあれば、いつも上書きする;none:=同じ名前のファイルがあれば、上書きしない;none-fail:=同じ名前のファイルがあれば、エラーにする;older:先のほうが古いときだけ} | コピー先のほうが古いときと、コピー先にないときだけコピーする
      * -n --no-clobber | 同じ名前のファイルがあれば、上書きしない
      -f --force | コピー先のファイルを開けないときは、消してからやり直す
      -d | シンボリックリンクをリンクのままコピーし、ハードリンクの関係も保つ
      -L --dereference | シンボリックリンクはリンク先の中身をコピーする
      -P --no-dereference | シンボリックリンクをリンクのままコピーする
      -l --link | コピーせずに、ハードリンクを作る
      -s --symbolic-link | コピーせずに、シンボリックリンクを作る
      -t --target-directory =コピー先:path | {v} の中へコピーする
      -T --no-target-directory | コピー先をいつもファイルとして扱う（中に入れない）
      -b | 上書きするファイルのバックアップを作る
      --backup [=方式] | 上書きするファイルのバックアップを作る
      -S --suffix =文字 | バックアップのファイル名の終わりを {v} にする
      --preserve [=項目] | 指定した属性（省くと権限、所有者、日時）を保つ
      --parents | コピー先に、コピー元と同じディレクトリの並びを作る
      -x --one-file-system | 別のファイルシステムのディレクトリには入らない
    --reflink [=いつ]{auto:できるときだけ;always:いつも（できなければエラー）;never:この方法を使わない} | 中身をコピーせずに共有し、あとで変わった分だけを別に持つ
    --sparse =いつ{auto:元に合わせる;always:いつも;never:作らない} | 0 が続く部分の、ディスクを使わない穴（スパース）の扱いを「{v}」にする
    --attributes-only | 中身はコピーせずに、権限や日時だけをコピーする
    --no-preserve =属性 | {v}（mode や timestamps など）は引き継がない
    --remove-destination | コピーする前に、同じ名前のファイルを消す
    --strip-trailing-slashes | 元の名前の終わりの / を除く
    -H | 引数に書いたシンボリックリンクだけ、リンク先の中身をコピーする
    -Z | SELinux のラベルを、コピー先の既定のものにする
    --context [=ラベル] | SELinux のラベルを {v} にする
    --copy-contents | -r のとき、デバイスなどの特別なファイルも中身をコピーする
    --debug | どうコピーしたかを、詳しく表示する
    `,
    say: (x) => {
      const to = x.val('-t') || x.role('コピー先')[0];
      const link = x.has('-l') ? 'のハードリンクを作る' : x.has('-s') ? 'のシンボリックリンクを作る' : '';
      const how = `${x.has('-a') ? '中身ごと、権限や日時なども保って' : x.has('-r') ? '中身ごと' : ''}`;
      if (link) return `${x.join(x.role('コピー元')) || 'コピー元'} を指すリンクを${to || '指定した場所'} に作る（中身はコピーしない）`;
      return `${x.join(x.role('コピー元')) || 'ファイル'} を${how ? `、${how}` : ''} ${to || '指定した場所'} へコピーする`;
    },
  });

  add('mv', {
   also: '-n -u -i',
    cat: 'file',
    sum: 'ファイルやディレクトリを移動する。名前も変えられる',
    args: (x) => (x.has('-t') ? '移動元:path+' : '移動元:path+ 移動先:path'),
    opts: `
      * -i --interactive | 同じ名前のファイルを上書きする前に、確認する
      * -n --no-clobber | 同じ名前のファイルがあれば、上書きしない
      * -v --verbose | 移動したものを表示する
      * -f --force | 確認せずに上書きする
      -u --update [=いつ]{all:=同じ名前のファイルがあれば、いつも上書きする;none:=同じ名前のファイルがあれば、上書きしない;none-fail:=同じ名前のファイルがあれば、エラーにする;older:先のほうが古いときだけ} | 移動先のほうが古いときと、移動先にないときだけ移動する
      -b | 上書きするファイルのバックアップを作る
      --backup [=方式] | 上書きするファイルのバックアップを作る
      -S --suffix =文字 | バックアップのファイル名の終わりを {v} にする
      -t --target-directory =移動先:path | {v} の中へ移動する
      -T --no-target-directory | 移動先をいつもファイルとして扱う（中に入れない）
      -Z --context | SELinux の情報を移動先のルールに合わせる
    --strip-trailing-slashes | 元の名前の終わりの / を除く
    --no-copy | 別のファイルシステムへは、コピーして移すことになるので、移さずにエラーにする
    --debug | どう移したかを、詳しく表示する
    `,
    say: (x) => (`${x.join(x.role('移動元')) || 'ファイル'} を ${x.val('-t') || x.role('移動先')[0] || '指定した場所'} へ移動する${x.has('-t') || x.args.length > 2 || /\/$|^\.{1,2}$/.test(x.rawArg(1) || '') || /[*?]/.test(x.rawArg(0) || '') ? '' : '（移動先が今ないなら、その名前に変える）'}`),
  });

  add('rm', {
    also: '-i -I',
    cat: 'file',
    sum: 'ファイルを消す（ごみ箱には入らない）',
    args: '消すもの:path*',
    opts: `
      * -r -R --recursive | ディレクトリを中身ごと消す
      * -f --force | 確認せずに消す。ないファイルを指定しても、エラーにしない
      * -i | 1 つ消すごとに確認する
      * -I | 4 つ以上消すときと、中身ごと消すときに、最初に 1 度だけ確認する
      * -v --verbose | 消したものを表示する
      -d --dir | 空のディレクトリも消す
      --interactive [=いつ]{never:確認しない;once:最初に 1 度だけ;always:1 つごと} | いつ確認するかを決める
      --one-file-system | -r のとき、別のファイルシステムのディレクトリは消さない
      --no-preserve-root | / も特別扱いせずに消す
      --preserve-root [=all] | / を消さない（書かなくても同じ）
    `,
    say: (x) => `${x.join(x.args) || (x.stdin || x.passed ? '受け取った名前のもの' : '指定したもの')} を${x.has('-r') ? '、ディレクトリなら中身ごと' : ''}${x.has('-f') ? '、確認せずに' : ''}消す（元に戻せない）`,
  });

  add('mkdir', {
    also: '-m',
    cat: 'file',
    sum: 'ディレクトリを作る',
    args: '作る場所:path+',
    opts: `
      * -p --parents | 途中のディレクトリもなければ作る。もうあるときも、エラーにしない
      * -m --mode =権限:mode | 作るディレクトリの権限を {v} にする
      * -v --verbose | 作ったものを表示する
      -Z | SELinux のセキュリティコンテキストを既定のものにする
    --context [=ラベル] | SELinux のラベルを {v} にする
    `,
    say: (x) => `ディレクトリ ${x.join(x.args)} を${x.has('-p') ? '、途中のディレクトリも含めて' : ''}作る`,
  });

  add('rmdir', {
    cat: 'file',
    sum: '空のディレクトリを消す（中身があると消さない）', given: ['空のディレクトリ {*} を消す（中身があると消さない）'],
    args: '消すディレクトリ:path+',
    opts: `
      * -p --parents | 指定したディレクトリを消したあと、上のディレクトリも空なら順に消す
      -v --verbose | 消したものを表示する
      --ignore-fail-on-non-empty | 空でないために消せなかったときの失敗を無視する
    `,
  });

  add('ln', {
    cat: 'file',
    sum: 'ファイルを指すリンクを作る',
    args: (x) => (x.has('-t') ? 'リンク先:path+' : x.count > 2 ? 'リンク先:path+ リンクを作る場所:path' : 'リンク先:path 作るリンク:path?'),
    opts: `
      * -s --symbolic | シンボリックリンク（別の場所を指す、ショートカットのようなもの）を作る。付けないとハードリンクになる
      * -f --force | 作る場所に同じ名前のファイルがあれば、消してから作る
      * -n --no-dereference | 作る場所が、ディレクトリを指すシンボリックリンクのとき、その中に入らず普通のファイルとして扱う
      * -v --verbose | 作ったリンクを表示する
      -r --relative | -s と一緒に使い、リンク先を相対パスで記録する
      -i --interactive | 同じ名前のファイルを置き換える前に、確認する
      -b | 置き換えるファイルのバックアップを作る
      -t --target-directory =場所:path | {v} の中にリンクを作る
      -T --no-target-directory | 作るリンクの名前をいつも普通のファイルとして扱う（中に入れない）
    --backup [=方式] | 同じ名前のファイルがもうあれば、名前を変えて残す（{v} は名前の付け方）
    -S --suffix =文字 | 残すファイルの名前の終わりを ~ の代わりに {v} にする
    -L --logical | 元がシンボリックリンクなら、そのリンク先へのハードリンクを作る
    -P --physical | 元がシンボリックリンクでも、リンクそのものへのハードリンクを作る
    -d -F --directory | 管理者のとき、ディレクトリへのハードリンクを試す（普通は失敗する）
    `,
    say: (x) => { const many = !x.has('-t') && x.args.length > 2; const to = x.has('-t') ? x.join(x.args) : many ? x.join(x.args.slice(0, -1)) : x.role('リンク先')[0]; return `${to || 'ファイル'} を指す${x.has('-s') ? 'シンボリックリンク' : 'ハードリンク（同じ中身を指す別の名前）'}を${x.has('-t') ? ` ${x.val('-t')} の中に` : many ? ` ${x.arg(x.args.length - 1)} の中に` : x.role('作るリンク')[0] ? `${x.role('作るリンク')[0]} に` : '今いるディレクトリに同じ名前で'}作る${x.has('-f') ? `（${!many && !x.has('-t') && x.role('作るリンク')[0] ? `${x.role('作るリンク')[0]} ` : '同じ名前のファイル'}がもうあれば、${x.has('-n', '-T') ? 'ディレクトリを指すリンクのときも、' : ''}消してから作る）` : ''}`; },
  });

  add('touch', {
    cat: 'file',
    sum: 'ファイルの日時を今にする。ファイルがなければ、空のファイルを作る',
    args: 'ファイル:path+',
    opts: `
      * -c --no-create | ファイルがなくても作らない
      * -d --date =日時 | 今の代わりに {v} の日時にする
      * -t =日時 | 今の代わりに {v} の日時（[[CC]YY]MMDDhhmm[.ss] の形式）にする
      -r --reference =ファイル:path | 今の代わりに {v} と同じ日時にする
      -a | アクセス日時だけを変える
      -m | 更新日時だけを変える
      -h --no-dereference | シンボリックリンクのときは、リンク先ではなくリンクの日時を変える
    --time =種類{access:読んだ日時;atime:読んだ日時;use:読んだ日時;modify:更新した日時;mtime:更新した日時} | {v}だけを変える
    -f | 何もしない（古いスクリプトのために残してある）
    `,
    say: (x) => {
      if (!x.args.length) return null;
      const when = x.val('-d') || x.val('-t') || (x.val('-r') ? `${x.val('-r')} と同じ日時` : '今');
      return `${x.join(x.args)} の日時を${when === '今' ? '今' : ` ${when} `}にする${x.has('-c') ? '' : '（ファイルがなければ、空のファイルを作る）'}`;
    },
  });

  add('file', {
    say: (x) => (x.has('-C') ? `判定の一覧${x.has('-m') ? ` ${x.val('-m')} ` : ''}を、すぐに読める形のファイル（名前の終わりは .mgc）に変える` : x.args.length ? `${x.join(x.args)} の中身を調べて、${x.has('-i') ? '種類を MIME 形式で' : x.has('--mime-type') ? '種類を text/plain のような形で' : x.has('--mime-encoding') ? '文字コードだけを' : 'ファイルの種類を'}表示する` : null),
    cat: 'view',
    sum: '中身を調べて、ファイルの種類を表示する',
    args: 'ファイル:path+',
    opts: `
      * -b --brief | ファイル名を付けずに、種類だけを表示する
      * -i --mime | text/plain; charset=us-ascii のような MIME 形式で表示する
      --mime-type | text/plain のような MIME の種類だけを表示する
      --mime-encoding | us-ascii のような文字コードだけを表示する
      -h --no-dereference | シンボリックリンクのときは、リンクそのものを調べる
      -k --keep-going | 最初に合った種類だけでなく、合うものをすべて表示する
      -0 --print0 | 名前のあとに、ヌル文字を出す
      -L --dereference | シンボリックリンクのときは、リンク先を調べる
      -z --uncompress | 圧縮したファイルの中も調べる
      -f --files-from =一覧:path | 調べるファイルの名前を {v} から読む
      -s --special-files | デバイスのファイルなども中身を読んで調べる
    -C --compile | 判定の一覧のファイルを作り直す
    -c --checking-printout | 読み取った判定の一覧を表示して確かめる
    -d | 詳しい記録を標準エラー出力に出す
    -e --exclude =種類 | 判定の方法 {v} を使わない
    --exclude-quiet =種類 | 判定の方法 {v} を使わない（知らない名前でもエラーにしない）
    --extension | 合う拡張子の一覧を表示する
    --apple | Mac で使う種類と作者の記号を表示する
    -F --separator =文字 | 名前と結果の間を : の代わりに {v} にする
    -l --list | 判定の一覧を、強い順に表示する
    -m --magic-file =ファイル:path | 判定の一覧として {v} を使う
    -N --no-pad | 結果の位置をそろえない
    -n --no-buffer | 1 件ごとに、すぐに表示する
    -p --preserve-date | 読んだ日時を変えないようにする
    -P --parameter =名前=値 | 調べる量などの上限を変える（{v}）
    -r --raw | 表示できない文字も、そのまま出す
    -S --no-sandbox | 安全のために動きを絞る仕組みを使わない
    -Z --uncompress-noreport | 圧縮したファイルの中身だけを調べ、圧縮の種類は表示しない
    `,
  });

  add('stat', {
    cat: 'file',
    sum: 'ファイルの大きさ、権限、日時などの詳しい情報を表示する',
    args: 'ファイル:path+',
    opts: `
      * -c --format =形式 | 情報を {v} の形式で表示する（%a は権限の数字、%s は大きさ、%n は名前、%U は所有者、%y は更新日時）
      * -f --file-system | ファイルの代わりに、それがあるファイルシステムの情報を表示する
      -L --dereference | シンボリックリンクのときは、リンク先の情報を表示する
      -t --terse | 1 行の短い形で表示する
      --printf =形式 | -c と同じで、\\n などの書き方を使え、最後に改行を付けない
    --cached =扱い{always:いつも使う;never:使わない;default:ファイルシステムに任せる} | 覚えてある情報を「{v}」にする
    `,
    say: (x) => {
      const NAMES = { a: '権限の数字', A: '権限', s: '大きさ（バイト）', n: '名前', N: '名前', U: '所有者', G: 'グループ', u: '所有者の番号', g: 'グループの番号', y: '更新日時', Y: '更新日時（1970 年からの秒数）', x: '最後に読んだ日時', w: '作った日時', i: 'inode の番号', h: 'ハードリンクの数', F: '種類' };
      const form = x.has('-c') ? '-c' : x.has('--printf') ? '--printf' : '';
      const of = x.has('-f') ? `${x.join(x.args)} があるファイルシステム` : x.join(x.args);
      if (!x.args.length) return null;
      const items = form && !x.has('-f') ? [...new Set([...(x.raw(form) || '').matchAll(/%[-#0\d.]*([A-Za-z])/g)].map((m) => NAMES[m[1]]))] : [];
      return items.length && items.every(Boolean) ? `${of} の${items.join('、')}を表示する` : `${of} の${x.has('-f') ? '情報' : '大きさ、権限、日時などの詳しい情報'}を${form ? `、${x.val(form)} の形式で` : ''}表示する`;
    },
  });

  add('chmod', {
    cat: 'user',
    sum: 'ファイルの権限（読み、書き、実行）を変える',
    args: (x) => (x.has('--reference') ? '対象:path+' : '権限:mode 対象:path+'),
    dashOperand: /^-[rwxXst]+(?:,[ugoa]*[-+=][rwxXstugo]*)*$/,
    opts: `
      * -R --recursive | ディレクトリの中身もすべてたどって変える
      * -v --verbose | 1 つずつ結果を表示する
      -c --changes | 変わったものだけを表示する
      -f --silent --quiet | エラーの表示をほとんど出さない
      --reference =ファイル:path | {v} と同じ権限にする
      --no-preserve-root | / も特別扱いせずに変える
      --preserve-root | / を中身までたどって変えない
    `,
    say: (x) => {
      const w = x.word('権限');
      const t = w && !w.dynamic && x.mode(w.value);
      const deep = x.has('-R') ? '、中身もすべてたどって' : '';
      const what = x.join(x.role('対象')) || 'ファイル';
      const bad = w && !w.dynamic && w.value && x.role('対象').length && x.modeError(w.value);
      if (bad) return `${what} の権限を変えようとするが、${bad}、エラーになり、何も変わらない`;
      if (w && /^[ugoa]*\+x$/.test(w.value)) return `${what} を${deep ? `${deep}、` : ''}${w.value[0] === '+' ? '、' : /^(?:a|ugo)\+/.test(w.value) ? '、所有者も、グループも、そのほかの人も、' : w.value[0] === 'u' ? '所有者が' : ''}実行できるようにする${w.value[0] === '+' ? '（umask で禁じている人のほかは、全員）' : ''}`.replace('を、中身', 'の中身').replace('たどって、', 'たどって');
      return `${what} の権限を${deep} ${x.role('権限')[0] || `${x.val('--reference')} と同じ`} に変える${t ? `（${t}）` : ''}`;
    },
  });

  add('chown', {
    cat: 'user',
    sum: 'ファイルの所有者とグループを変える',
    args: (x) => (x.has('--reference') ? '対象:path+' : '所有者:owner 対象:path+'),
    opts: `
      * -R --recursive | ディレクトリの中身もすべてたどって変える
      * -v --verbose | 1 つずつ結果を表示する
      -c --changes | 変わったものだけを表示する
      -h --no-dereference | シンボリックリンクのときは、リンク先ではなくリンクそのものを変える
      -f --silent --quiet | エラーの表示をほとんど出さない
      -H | -R のとき、引数に書いたシンボリックリンクがディレクトリを指していれば、その中もたどる
      -L | -R のとき、途中で見つけたシンボリックリンクがディレクトリを指していれば、その中もたどる
      -P | -R のとき、シンボリックリンクの先をたどらない（書かなくても同じ）
      --reference =ファイル:path | {v} と同じ所有者とグループにする
      --from =今の所有者 | 今の所有者とグループが {v} のものだけを変える
    --dereference | シンボリックリンクなら、リンク先の所有者を変える（書かなくても同じ）
    --preserve-root | / の中すべてを変えようとしたら止める
    --no-preserve-root | / を特別に扱わない（書かなくても同じ）
    `,
    say: (x) => {
      const who = x.word('所有者');
      if (!x.role('対象').length) return null;
      const m = who && !who.dynamic && !x.has('--reference') && /^([\w.-]*)([:.]?)([\w-]*)$/.exec(who.value);
      const deep = x.has('-R') ? '、中身もすべてたどって' : '';
      const on = x.join(x.role('対象'));
      if (m && m[2] === ':' && (m[1] || m[3])) return m[1] ? `${on} の所有者を ${x.code(m[1])} に、グループを ${m[3] ? x.code(m[3]) : `${x.code(m[1])} がログインしたときのグループ`} に${deep}変える` : `${on} のグループを ${x.code(m[3])} に${deep}変える`;
      return `${on} の所有者を ${x.role('所有者')[0] || `${x.val('--reference')} と同じ`} に${deep}変える`;
    },
  });

  add('chgrp', {
    cat: 'user',
    sum: 'ファイルのグループを変える',
    say: (x) => { const on = x.role('対象'); return on.length ? `${x.join(on)} のグループを ${x.has('--reference') ? `${x.val('--reference')} と同じもの` : x.role('グループ')[0]} に${x.has('-R') ? '、中身もすべてたどって' : ''}変える` : null; },
    args: (x) => (x.has('--reference') ? '対象:path+' : 'グループ 対象:path+'),
    opts: `
      * -R --recursive | ディレクトリの中身もすべてたどって変える
      -v --verbose | 1 つずつ結果を表示する
      -c --changes | 変わったものだけを表示する
      -h --no-dereference | シンボリックリンクのときは、リンク先ではなくリンクそのものを変える
      --reference =ファイル:path | {v} と同じグループにする
    `,
  });

  add('tree', {
   also: '-a -I -P',
    cat: 'file',
    sum: 'ディレクトリの中身を木の形で表示する',
    args: '見る場所:path*',
    opts: `
      * -L =深さ:num | {v} 段の深さまで表示する
      * -a | 隠しファイルも表示する
      * -d | ディレクトリだけを表示する
      * -I =パターン:pattern | {v} に合うものを表示しない
      * -P =パターン:pattern | {v} に合うファイルだけを表示する
      -h | 大きさを読みやすい単位で表示する
      -p | 権限も表示する
      -f | それぞれの名前を、たどってきたパス付きで表示する
      -D | 更新日時も表示する
      -C | いつも色を付ける
      -o =ファイル:path | 結果を {v} に書き込む
      --du | ディレクトリごとに、中身の大きさの合計も表示する
      --dirsfirst | ディレクトリをファイルより先に並べる
      --prune | 空のディレクトリを表示しない
    `,
    say: (x) => `${x.args.length ? x.join(x.args) : '今いるディレクトリ'} の中身${x.has('-d') ? 'のうち、ディレクトリだけ' : ''}を${x.has('-L') ? `、${x.val('-L')} 段の深さまで、` : ''}木の形で表示する${x.has('-o') ? `。結果は ${x.val('-o')} に書き込む` : ''}`,
  });

  add('du', {
   also: '-a -c -x --exclude',
    cat: 'disk',
    sum: 'ファイルとディレクトリが使っているディスクの量を表示する',
    args: '調べる場所:path*',
    opts: `
      * -h --human-readable | 1K、234M、2G のような読みやすい単位で表示する
      * -s --summarize | 指定した場所ごとの合計だけを表示する
      * -d --max-depth =深さ:num | {v} 段の深さのディレクトリまで合計を表示する
      * -c --total | 最後に全体の合計も表示する
      * -a --all | ディレクトリだけでなく、ファイルごとの量も表示する
      -b --bytes | 実際のファイルの大きさをバイト単位で表示する
      -k | 1K バイト単位で表示する
      -m | 1M バイト単位で表示する
      -x --one-file-system | 別のファイルシステムのディレクトリは調べない
      -L --dereference | シンボリックリンクの先もたどる
      -0 --null | 行の終わりを改行の代わりにヌル文字にする
      -S --separate-dirs | ディレクトリの量に、中のディレクトリの分を含めない
      --exclude =パターン:pattern | {v} に合うものを除く
      -t --threshold =大きさ | {v} より小さいものを表示しない（負の数のときは、大きいものを表示しない）
      --apparent-size | 使っているディスクの量ではなく、ファイルの大きさを表示する
      --time [=種類] | 中のファイルで最後に更新された日時も表示する
    -B --block-size =単位 | {v}（K、M、G など）の単位で表示する
    --si | -h と同じ形で、1000 を 1K とする
    --inodes | 大きさの代わりに、ファイルなどの数を表示する
    -l --count-links | ハードリンクされたものも、毎回数える
    -D -H --dereference-args | 引数に書いたシンボリックリンクだけ、リンク先を数える
    -P --no-dereference | シンボリックリンクの先を数えない（書かなくても同じ）
    -X --exclude-from =ファイル:path | 除くパターンを {v} から読む
    --files0-from =ファイル:path | 調べるものの一覧を、{v} からヌル文字の区切りで読む
    --time-style =形式 | --time の日時を {v} の形式で表示する
    `,
    say: (x) => `${x.args.length ? x.join(x.args) : '今いるディレクトリ'} が使っているディスクの量を${x.has('-s') ? '、合計だけ' : x.has('-d') ? `、${x.val('-d')} 段の深さのディレクトリまで` : '、中のディレクトリごとに'}表示する`,
  });

  add('df', {
    also: '-T -x -t',
    cat: 'disk',
    sum: 'ファイルシステムごとの空き容量を表示する',
    args: '場所:path*',
    opts: `
      * -h --human-readable | 1023M のような読みやすい単位（1024 倍ごと）で表示する
      * -T --print-type | ファイルシステムの種類も表示する
      * -i --inodes | 容量の代わりに、inode（ファイルの管理情報。ファイル 1 つにつき 1 つ使う）の使った数と残りを表示する
      -H --si | 1.1G のような読みやすい単位（1000 倍ごと）で表示する
      -k | 1K バイト単位で表示する
      -a --all | ダミーのものなども含めて表示する
      -t --type =種類 | 種類が {v} のものだけを表示する
      -x --exclude-type =種類 | 種類が {v} のものを表示しない
      -l --local | このマシンにあるものだけを表示する
      -P --portability | 1 つを必ず 1 行に収める、POSIX 形式で表示する
      --total | 最後に合計も表示する
      --output [=項目] | 表示する項目を選ぶ
    -B --block-size =単位 | {v}（K、M、G など）の単位で表示する
    --sync | 調べる前に、書き込みを済ませる
    --no-sync | 調べる前に、書き込みを済ませない（書かなくても同じ）
    -v | 何もしない（古いスクリプトのために残してある）
    `,
    say: (x) => `${x.args.length ? `${x.join(x.args)} があるファイルシステム` : 'ファイルシステムごと'}の${x.has('-i') ? 'inode の使用状況' : '使用量と空き容量'}を表示する`,
  });

  add('mktemp', {
    cat: 'file',
    sum: 'ほかと重ならない名前の、一時ファイルを作る',
    args: 'ひな形:path?',
    opts: `
      * -d --directory | ファイルの代わりにディレクトリを作る
      -p =場所:path | {v} の中に作る
      --tmpdir [=場所:path] | {v} の中に作る
      -t | ひな形をファイル名だけとみなし、一時ファイル用のディレクトリの中に作る
      -u --dry-run | 作らずに、名前だけを表示する
      -q --quiet | 作れなかったときのエラーを表示しない
    `,
    say: (x) => {
      const dir = x.val('-p') || x.val('--tmpdir');
      if (x.has('-u')) return `ほかと重ならない名前を${dir ? ` ${dir} の中で` : ''}決めて、作らずに表示する`;
      return `ほかと重ならない名前の、一時${x.has('-d') ? 'ディレクトリ' : 'ファイル'}を${dir ? ` ${dir} の中に` : ''}作り、その名前を表示する${x.args.length ? `（${x.arg(0)} の X の所がランダムな文字になる）` : ''}`;
    },
  });

  add('basename', {
    say: (x) => (x.has('-a') || x.has('-s') ? (x.args.length ? `${x.join(x.args)} から、ファイル名の部分だけを取り出す${x.has('-s') ? `（終わりの ${x.val('-s')} も除く）` : ''}` : null) : x.args.length ? `${x.arg(0)} から、ファイル名の部分だけを取り出す${x.args.length > 1 ? `（終わりの ${x.arg(1)} も除く）` : ''}` : null),
    cat: 'file',
    sum: 'パスから、最後の名前だけを取り出す',
    args: (x) => (x.has('-a', '-s') ? 'パス:path+' : 'パス:path 除く終わり?'),
    opts: `
      * -s --suffix =終わり | 名前の終わりの {v} も除く
      * -a --multiple | パスをいくつも指定できるようにする
      -z --zero | 行の終わりを改行の代わりにヌル文字にする
    `,
  });
  add('dirname', {
    say: (x) => (x.args.length ? `${x.join(x.args)} から、ディレクトリの部分だけを取り出す` : null),
    cat: 'file',
    sum: 'パスから、最後の名前を除いたディレクトリの部分を取り出す',
    args: 'パス:path+',
    opts: '-z --zero | 行の終わりを改行の代わりにヌル文字にする',
  });
  add('realpath', {
    say: (x) => (x.args.length ? (x.has('--relative-to') ? `${x.join(x.args)} の、${x.val('--relative-to')} から見た相対パスを表示する` : `${x.join(x.args)} の${x.has('-s') ? '絶対パスを表示する（シンボリックリンクはそのまま）' : '本当の絶対パスを表示する（シンボリックリンクや .. はたどる）'}`) : null),
    cat: 'file',
    sum: 'シンボリックリンクや .. をなくした、本当の絶対パスを表示する',
    args: 'パス:path+',
    opts: `
      * -e --canonicalize-existing | パスのどこかが存在しなければエラーにする
      -m --canonicalize-missing | 存在しない部分があってもよい
      -s --strip --no-symlinks | シンボリックリンクはそのままにする
      --relative-to =場所:path | {v} からの相対パスで表示する
      -q --quiet | エラーをほとんど表示しない
    `,
  });
  add('readlink', {
    say: (x) => (x.args.length ? (x.has('-f', '-e', '-m') ? `${x.join(x.args)} の本当の絶対パスを表示する（シンボリックリンクは最後までたどる）` : `シンボリックリンク ${x.join(x.args)} が指している先を表示する`) : null),
    cat: 'file',
    sum: 'シンボリックリンクが指している先を表示する',
    args: 'リンク:path+',
    opts: `
      * -f --canonicalize | リンクを最後までたどり、本当の絶対パスを表示する（最後の名前はなくてもよい）
      -e --canonicalize-existing | リンクを最後までたどり、本当の絶対パスを表示する（すべて存在しなければならない）
      -m --canonicalize-missing | リンクを最後までたどり、本当の絶対パスを表示する（存在しなくてもよい）
      -n --no-newline | 最後に改行を付けない
      -q -s --quiet --silent | エラーを表示しない
    `,
  });
  add('truncate', {
    cat: 'file',
    sum: 'ファイルの大きさを、指定した大きさに縮めるか広げる',
    args: 'ファイル:path+',
    opts: `
      * -s --size =大きさ | 大きさを {v} にする（+ や - を付けると、今の大きさから増減する）
      -c --no-create | ファイルがなくても作らない
      -r --reference =ファイル:path | {v} と同じ大きさにする
    `,
    say: (x) => {
      const m = /^([-+<>/%])\s*(\w+)$/.exec(x.raw('-s') || ''), who = x.join(x.args);
      if (x.raw('-s') === '0') return `${who} の中身を空にする（ファイルは残す）`;
      if (!m) return `${who} の大きさを ${x.val('-s') || `${x.val('-r')} と同じ`} にする（縮めた分の中身は消える）`;
      const n = x.code(m[2]);
      return `${who} の大きさを、${{ '+': `今より ${n} 大きくする（増えた分は、0 で埋まったものとして読める）`, '-': `今より ${n} 小さくする（縮めた分の中身は消える）`, '<': `${n} までにする（超えた分の中身は消える）`, '>': `${n} より小さければ、${n} まで広げる`, '/': `${n} の倍数になるように、切り捨てる（縮めた分の中身は消える）`, '%': `${n} の倍数になるように、切り上げる` }[/** @type {'+'} */ (m[1])]}`;
    },
  });
  add('shred', {
    say: (x) => (x.args.length ? `${x.join(x.args)} を${x.has('-n') ? ` ${x.val('-n')} 回` : '繰り返し'}上書きして、中身を復元しにくくする${x.has('-u') ? '。そのあと消す' : ''}` : null),
    cat: 'file',
    sum: 'ファイルを繰り返し上書きして、中身を復元しにくくする',
    args: 'ファイル:path+',
    opts: `
      * -u | 上書きしたあとで、ファイルを消す
      * -n --iterations =回数:num | {v} 回上書きする（指定しないと 3 回）
      * -v --verbose | 進み具合を表示する
      * -z --zero | 最後に 0 で上書きして、消したことを分かりにくくする
      -f --force | 書き込めないときは、権限を変えてから上書きする
    `,
  });

  // ---------- 探す ----------

  const SIZE = '（単位は c がバイト、k が 1024 バイト、M が 1024k、G が 1024M。単位がないときは 512 バイト単位）';
  add('find', {
    cat: 'find',
    style: 'find',
    fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
      const bad = info.items.find((/** @type {any} */ i) => i.type === 'misplaced' && !i.word.dynamic);
      if (bad && bad.word.value === '--') return `${C('--')} を探す場所や条件のあとに書いているので、エラーになり、何も探さない（書けるのは、探す場所より前だけ）`;
      return bad ? `条件の後ろに ${C(bad.word.text)} があるので、エラーになり、何も探さない（探す場所は、条件より前に書く）` : '';
    },
    sum: '条件に合うファイルやディレクトリを、中のディレクトリまでたどって探す',
    args: '探す場所:path*',
    // 場所より前に書くオプション
    preOpts: ['-H', '-L', '-P', '-O', '-D'],
    opts: `
      * -name =パターン:pattern | 名前が {v} に合うもの（大文字と小文字を区別する）
      * -iname =パターン:pattern | 名前が {v} に合うもの（大文字と小文字を区別しない）
      * -type =種類{f:普通のファイル;d:ディレクトリ;l:シンボリックリンク;b:ブロックデバイス;c:キャラクターデバイス;p:名前付きパイプ;s:ソケット} | 種類が {v} のもの
      * -mtime =日数:days | 最後に中身を更新したのが {v}
      * -mmin =分:minutes | 最後に中身を更新したのが {v}
      * -size =大きさ:fsize | 大きさが {v}
      * -maxdepth =深さ:num | {v} 段の深さまで探す（1 なら、指定した場所のすぐ下まで）
      * -exec =コマンド:cmd | 見つけたものに、コマンドを実行する
      * -delete | 見つけたものを消す
      * -print0 | 名前を、改行の代わりにヌル文字（名前には使えない、区切り専用の文字）で区切って表示する。空白の入った名前も正しく渡せる（xargs -0 と組み合わせる）
      * -empty | 空のファイルか、空のディレクトリ
      -print | 見つけたものを、1 行に 1 つずつ表示する（動作を何も書かないときと同じ）
      -ls | 見つけたものを ls -dils の形式で表示する
      -printf =形式 | 見つけたものを {v} の形式で表示する
      -path -wholename =パターン:pattern | 探す場所から始まるパス全体が {v} に合うもの
      -ipath -iwholename =パターン:pattern | パス全体が {v} に合うもの（大文字と小文字を区別しない）
      -regex =正規表現:pattern | パス全体が正規表現 {v} に合うもの
      -iregex =正規表現:pattern | パス全体が正規表現 {v} に合うもの（大文字と小文字を区別しない）
      -regextype =種類 | あとに書く -regex などの正規表現の書き方を {v} にする
      -user =ユーザー | 所有者が {v} のもの
      -group =グループ | グループが {v} のもの
      -nouser | 所有者の番号に当たるユーザーがいないもの
      -nogroup | グループの番号に当たるグループがないもの
      -perm =権限:perm | 権限が {v}
      -newer =ファイル:path | {v} より新しく更新したもの
      -newermt =日時 | {v} より新しく更新したもの
      -newerct =日時 | 権限などの属性か中身を {v} よりあとに変えたもの
      -newerat =日時 | {v} よりあとに読んだもの
      -newerBt =日時 | {v} よりあとに作ったもの
      -atime =日数:days | 最後に読んだのが {v}
      -ctime =日数:days | 権限などの属性か中身を最後に変えたのが {v}
      -amin =分:minutes | 最後に読んだのが {v}
      -cmin =分:minutes | 権限などの属性か中身を最後に変えたのが {v}
      -links =数:num | ハードリンクの数が {v} のもの
      -inum =番号:num | inode の番号が {v} のもの
      -samefile =ファイル:path | {v} と同じ inode のもの（ハードリンク）
      -readable | 自分が読めるもの
      -writable | 自分が書けるもの
      -executable | 自分が実行できるもの（ディレクトリなら、中に入れるもの）
      -mindepth =深さ:num | {v} 段より浅い所のものを除く
      -depth | ディレクトリより先に、その中身を調べる
      -xdev -mount | 別のファイルシステムのディレクトリには入らない
      -prune | ディレクトリなら、その中に入らない
      -quit | ここですぐに終える
      -true | いつも成り立つ
      -false | いつも成り立たない
      -execdir =コマンド:cmd | 見つけたものがあるディレクトリに移ってから、コマンドを実行する
      -ok =コマンド:cmd | 1 つずつ確認してから、コマンドを実行する
      -okdir =コマンド:cmd | 1 つずつ確認してから、見つけたものがあるディレクトリでコマンドを実行する
      -fprint =ファイル:path | 見つけたものの名前を {v} に書き込む
      -daystart | 日数を、今からではなく今日の始まりから数える
      -follow | シンボリックリンクの先をたどる（今は -L を使う）
      -noleaf | ディレクトリのリンクの数を使った高速化をしない
      -not | 次の条件が成り立たないもの
      -a -and | 前と次の条件の両方が成り立つもの（書かなくても同じ）
      -o -or | 前と次の条件のどちらかが成り立つもの
      -H | 引数に書いたシンボリックリンクだけ、先をたどる
      -L | シンボリックリンクの先をたどる
      -P | シンボリックリンクの先をたどらない（書かなくても同じ）
      -O | 条件を調べる順番の工夫のしかたを決める（場所より前に書く。見つかるものは変わらない）
      -D =種類 | find の動きを調べるための情報 {v} を表示する（場所より前に書く）
      -uid =番号:num | 所有者の番号が {v} のもの
      -gid =番号:num | グループの番号が {v} のもの
      -xtype =種類{f:普通のファイル;d:ディレクトリ;l:先のないシンボリックリンク} | シンボリックリンクの先まで見たときの種類が {v} のもの
      -fls =ファイル:path | 見つけたものを ls -dils の形式で {v} に書き込む
      -fprintf =ファイル:path | 見つけたものを、このあとに書く形で {v} に書き込む
      -fprint0 =ファイル:path | 見つけたものの名前を、ヌル文字で区切って {v} に書き込む
      -used =日数:days | 属性を変えてから、読むまでの日数が {v}
      -lname =パターン:pattern | リンク先が {v} に合うシンボリックリンク
      -ilname =パターン:pattern | リンク先が {v} に合うシンボリックリンク（大文字と小文字を区別しない）
      -context =パターン:pattern | SELinux の情報が {v} に合うもの
      -ignore_readdir_race | 探している間に消えたファイルがあっても、エラーにしない
    -anewer =ファイル:path | 読んだ日時が、{v} の更新した日時より新しいもの
    -cnewer =ファイル:path | 権限などの変わった日時が、{v} の更新した日時より新しいもの
    -fstype =種類 | ファイルシステムの種類が {v} のもの
    -files0-from =ファイル:path | 探し始める場所を、{v} からヌル文字の区切りで読む
    -d | 中のものを、ディレクトリより先に調べる（-depth と同じ）
    -warn | 書き方の注意を表示する
    -nowarn | 書き方の注意を表示しない
    -noignore_readdir_race | 探している間になくなったファイルがあれば、エラーを表示する
    `,
    sizeNote: SIZE,
  });

  add('locate plocate', {
    given: ['あらかじめ作ってある一覧から、名前に {*} を含むファイルを探す'],
    cat: 'find',
    sum: 'あらかじめ作ってある一覧から、名前にその文字を含むファイルを探す',
    args: 'パターン:pattern+',
    opts: `
      * -i --ignore-case | 大文字と小文字を区別しない
      * -c --count | 見つけた数だけを表示する
      * -l --limit =数:num | {v} 件まで表示する
      * -e --existing | 今も存在するファイルだけを表示する
      -b --basename | パス全体ではなく、最後の名前だけを調べる
      -r --regexp =正規表現:pattern | 正規表現 {v} で探す
      -0 --null | 改行の代わりにヌル文字で区切って表示する
    `,
  });
  add('which', {
    cat: 'find',
    sum: 'コマンドの実行ファイルがある場所を表示する',
    args: 'コマンド+',
    opts: '* -a | 見つかった場所をすべて表示する',
  });
  add('whereis', {
    cat: 'find',
    sum: 'コマンドの実行ファイル、ソース、マニュアルの場所を表示する',
    args: 'コマンド+',
    opts: `
      * -b | 実行ファイルだけを探す
      * -m | マニュアルだけを探す
      -s | ソースだけを探す
    `,
  });

  // ---------- 圧縮と展開 ----------

  const tarSay = (/** @type {any} */ x) => {
    const f = x.raw('-f') === '-' ? x.from || '標準入力から受け取ったアーカイブ' : x.val('-f') || (x.has('-c') ? '標準出力' : '標準入力のアーカイブ');
    const zip = x.has('-I') ? `${x.val('-I')} で` : x.has('--lzma') ? 'lzma で' : x.has('-Z') ? '古い方式（.Z）で' : x.has('-z') ? 'gzip で' : x.has('-j') ? 'bzip2 で' : x.has('-J') ? 'xz で' : x.has('--zstd') ? 'zstd で' : x.has('-a') ? 'ファイル名に合わせた方式で' : '';
    const dir = x.val('-C');
    if (x.has('-c')) return `${dir ? `${dir} に移ってから、` : ''}${x.join(x.args) || 'ファイル'} を ${x.raw('-f') === '-' || !x.has('-f') ? '1 つにまとめて、標準出力に出す' : `${f} にまとめる`}${zip ? `（${zip}圧縮する）` : '（圧縮はしない）'}`;
    if (x.has('-x') && x.has('-O')) return `${f} の中身${x.args.length ? `のうち ${x.join(x.args)}` : ''} を、ファイルに書かずに、標準出力に出す`;
    if (x.has('-x')) return `${f} の中身${x.args.length ? `のうち ${x.join(x.args)}` : ''} を${dir || '今いるディレクトリ'} に${x.has('--strip-components') ? `、名前の先頭のディレクトリを ${x.val('--strip-components')} 段除いて` : ''}取り出す（同じ名前のファイルは${x.has('-k', '--skip-old-files') ? '上書きしない' : x.has('--keep-newer-files') ? '、古いものだけ置き換える' : '置き換える'}）`;
    if (x.has('-t')) return `${f} を取り出さずに、中身の一覧を表示する`;
    if (x.has('-d')) return `${f} を取り出さずに、中身と、今あるファイルの違いを調べる`;
    if (x.has('--delete')) return `${f} から、${x.join(x.args) || '指定したもの'} を消す`;
    if (x.has('-A')) return `${f} の最後に、アーカイブ ${x.join(x.args) || 'の中身'} をつなげる`;
    if (x.has('-r', '-u')) return `${f} の最後に、${x.join(x.args) || 'ファイル'} を加える`;
    return null;
  };
  add('tar', {
    also: '--exclude',
    cat: 'archive',
    style: 'tar',
    sum: 'いくつものファイルを 1 つのファイル（アーカイブ）にまとめる。または、取り出す',
    args: (x) => (x.has('-x', '-t') ? '取り出すもの:path*' : 'まとめるもの:path*'),
    needOne: ['-c', '-x', '-t', '-r', '-u', '-d', '-A', '--delete', '--test-label'],
    onlyOne: [['-z', '-j', '-J', '-Z', '-I', '--zstd', '--lzma', '--lzip', '--lzop']],
    opts: `
      * -c --create | 新しいアーカイブを作る
      * -x --extract --get | アーカイブから取り出す
      * -t --list | アーカイブの中身の一覧を表示する
      * -f --file =ファイル:path | アーカイブのファイルを {v} にする
      * -v --verbose | 処理したファイルの名前を表示する
      * -z --gzip --gunzip --ungzip | gzip（.gz）で圧縮や展開をする
      * -j --bzip2 | bzip2（.bz2）で圧縮や展開をする
      * -J --xz | xz（.xz）で圧縮や展開をする
      * -C --directory =場所:path | {v} に移ってから、このあとの処理をする
      * --exclude =パターン:pattern | {v} に合うものを除く
      * -a --auto-compress | ファイル名の終わりから、圧縮の方式を決める
      * -p --preserve-permissions --same-permissions | 権限を記録されているとおりに戻す
      * --strip-components =段数:num | 取り出すとき、名前の先頭から {v} 段のディレクトリを除く
      --zstd | zstd（.zst）で圧縮や展開をする
      --lzma | lzma（.lzma）で圧縮や展開をする
      -Z --compress --uncompress | 古い方式（.Z）で圧縮や展開をする
      -r --append | アーカイブの最後に加える（圧縮したアーカイブには使えない）
      -u --update | アーカイブの中のものより新しいファイルだけを加える
      -d --diff --compare | アーカイブと、今あるファイルの違いを調べる
      -A --catenate --concatenate | アーカイブに、別のアーカイブをつなげる
      --delete | アーカイブから消す
      -k --keep-old-files | 取り出すとき、もうあるファイルは上書きせずにエラーにする
      --skip-old-files | 取り出すとき、もうあるファイルは上書きせずに飛ばす
      --keep-newer-files | 取り出すとき、もうあるファイルのほうが新しければ上書きしない
      --overwrite | 取り出すとき、もうあるファイルを上書きする
      -h --dereference | シンボリックリンクの代わりに、リンク先のファイルを入れる
      -O --to-stdout | 取り出した中身をファイルに書かずに出力する
      -T --files-from =一覧:path | 対象のファイル名を {v} から読む
      -X --exclude-from =一覧:path | 除くパターンを {v} から読む
      -P --absolute-names | 名前の先頭の / を取り除かない
      -W --verify | 書き込んだあとで、正しいか確かめる
      -w --interactive --confirmation | 1 つずつ確認する
      -m --touch | 取り出すとき、更新日時を戻さない
      -I --use-compress-program =コマンド:filter | 圧縮と展開に {v} を使う
      -g --listed-incremental =記録:path | {v} の記録を使って、増分バックアップをする
      -N --newer --after-date =日時 | {v} より新しいファイルだけを入れる
      --wildcards | 取り出すものの名前に、* などのパターンを使えるようにする
      --same-owner | 取り出したものの所有者を記録されているとおりにする
      --no-same-owner | 取り出したものの所有者を自分にする
      --numeric-owner | 所有者とグループをいつも番号で扱う
      --remove-files | アーカイブに加えたあとで、元のファイルを消す
      --one-file-system | 別のファイルシステムのディレクトリには入らない
      --owner =所有者 | 加えるファイルの所有者を {v} として記録する
      --group =グループ | 加えるファイルのグループを {v} として記録する
      --force-local | 名前に : があっても、別のマシンの場所とみなさない
    -S --sparse | 0 が続く部分の、ディスクを使わない穴（スパース）を小さくまとめる
    -U --unlink-first | 取り出す前に、同じ名前のファイルを消す
    -i --ignore-zeros | 途中に空のかたまりがあっても、終わりとみなさない
    -B --read-full-records | 読み込みが細切れでも、決まった大きさになるまで読む
    -R --block-number | メッセージに、アーカイブの中の位置を付ける
    -l --check-links | ハードリンクの数が合わないときに知らせる
    -n --seek | アーカイブの中を、読み飛ばしながら進む
    -o | 作るときは古い形にし、取り出すときは所有者を自分にする
    -s --same-order --preserve-order | 取り出すものの一覧は、アーカイブと同じ順に並んでいるものとして読む
    -F --info-script --new-volume-script =コマンド:script | 1 本が終わるたびに {v} を動かす
    -H --format =形式{gnu:GNU の形式;oldgnu:古い GNU の形式;pax:POSIX の新しい形;posix:POSIX の新しい形;ustar:POSIX の古い形;v7:とても古い形} | アーカイブの形式を「{v}」にする
    -K --starting-file =名前 | アーカイブの中の {v} から始める
    -L --tape-length =大きさ | {v}（KB の単位）書いたら、次の 1 本に替える
    -M --multi-volume | 何本にも分けて作る。または、分けたものを扱う
    -V --label =名前 | アーカイブに {v} という名前を付ける
    -b --blocking-factor =数:num | 1 回に {v} × 512 バイトずつ読み書きする
    --record-size =大きさ | 1 回に {v} バイトずつ読み書きする
    -G --incremental | 前からの差分だけをまとめる古い方式を使う
    --acls | 細かい権限（ACL）もまとめるか、元に戻す
    --no-acls | 細かい権限（ACL）を扱わない
    --xattrs | 拡張した属性もまとめるか、元に戻す
    --no-xattrs | 拡張した属性を扱わない
    --xattrs-include =パターン:pattern | 拡張した属性のうち、{v} に合うものを扱う
    --xattrs-exclude =パターン:pattern | 拡張した属性のうち、{v} に合うものを扱わない
    --selinux | SELinux のラベルもまとめるか、元に戻す
    --no-selinux | SELinux のラベルを扱わない
    --transform --xform =式 | 名前を、sed の形の {v} で書き換える
    --show-transformed-names --show-stored-names | 書き換えたあとの名前を表示する
    --one-top-level [=場所:path] | すべてを {v} の中に取り出す（書かないと、アーカイブの名前のディレクトリ）
    --exclude-vcs | .git や .svn など、バージョン管理のものを除く
    --exclude-vcs-ignores | .gitignore などに書いたものを除く
    --exclude-backups | 名前が ~ で終わるものなど、バックアップのファイルを除く
    --exclude-caches | 印のファイル（CACHEDIR.TAG）のあるディレクトリの中身を除く
    --exclude-caches-all | 印のファイル（CACHEDIR.TAG）のあるディレクトリを、丸ごと除く
    --exclude-caches-under | 印のファイル（CACHEDIR.TAG）のあるディレクトリの中を、すべて除く
    --exclude-ignore =ファイル名 | それぞれのディレクトリの {v} に書いたものを除く
    --exclude-ignore-recursive =ファイル名 | それぞれのディレクトリの {v} に書いたものを、その下でもすべて除く
    --exclude-tag =ファイル名 | {v} のあるディレクトリの中身を除く
    --exclude-tag-all =ファイル名 | {v} のあるディレクトリを、丸ごと除く
    --exclude-tag-under =ファイル名 | {v} のあるディレクトリの中を、すべて除く
    --no-wildcards | 名前の * などを、普通の文字として扱う
    --wildcards-match-slash | * が / にも合うようにする
    --no-wildcards-match-slash | * が / に合わないようにする
    --anchored | パターンを、名前の先頭からだけ合わせる
    --no-anchored | パターンを、名前の / の後ろからでも合わせる
    --ignore-case | パターンで、大文字と小文字を区別しない
    --no-ignore-case | パターンで、大文字と小文字を区別する（書かなくても同じ）
    --no-recursion | ディレクトリの中には入らない
    --recursion | ディレクトリの中もすべて扱う（書かなくても同じ）
    --no-same-permissions | 取り出すとき、権限に umask を当てはめる（管理者以外は、書かなくても同じ）
    --no-overwrite-dir | もうあるディレクトリの権限や日時を変えない
    --overwrite-dir | もうあるディレクトリの権限や日時を、アーカイブのものにする
    --keep-directory-symlink | ディレクトリを指すシンボリックリンクを、置き換えずに残す
    --recursive-unlink | ディレクトリを取り出す前に、同じ名前のディレクトリを中身ごと消す
    --delay-directory-restore | ディレクトリの日時と権限を、最後にまとめて元に戻す
    --no-delay-directory-restore | ディレクトリの日時と権限を、その場で元に戻す
    --hard-dereference | ハードリンクを、別々のファイルとしてまとめる
    --null | -T の一覧を、改行ではなくヌル文字の区切りで読む
    --no-null | -T の一覧を改行の区切りで読む（書かなくても同じ）
    --verbatim-files-from | -T の一覧の行を、- で始まってもオプションとして読まない
    --add-file =ファイル:path | 名前が - で始まっていても、{v} を加える
    --ignore-failed-read | 読めないファイルがあっても、失敗にしない
    --ignore-command-error | 渡したコマンドが失敗しても続ける
    --sort =順{name:名前の順;inode:inode の順;none:並べない} | 加える順を「{v}」にする
    --mode =権限 | 加えるファイルの権限を {v} として記録する
    --mtime =日時 | 加えるファイルの更新した日時を {v} として記録する
    --clamp-mtime | --mtime より新しいファイルだけ、日時を変える
    --owner-map =ファイル:path | 所有者の対応を {v} から読んで、書き換えて記録する
    --group-map =ファイル:path | グループの対応を {v} から読んで、書き換えて記録する
    --newer-mtime =日時 | 中身を更新した日時が {v} より新しいものだけに絞る
    --atime-preserve [=方式] | まとめたファイルの、読んだ日時を変えないようにする
    --backup [=方式] | 取り出すとき、もうある同じ名前のファイルは、名前を変えて残す
    --suffix =文字 | 残すファイルの名前の終わりを ~ の代わりに {v} にする
    --to-command =コマンド:script | 取り出したファイルを、1 つずつ {v} に渡す
    --checkpoint [=数:num] | {v} 個のかたまりごとに、進み具合を表示する
    --checkpoint-action =動作 | 進み具合を知らせるときに {v} をする
    --totals [=シグナル] | 終わりに、合計の大きさを表示する
    --full-time | 一覧の日時を、細かい所まで表示する
    --utc | 一覧の日時を、協定世界時（UTC）で表示する
    --quoting-style =形式 | 名前の引用符の付け方を {v} にする
    --index-file =ファイル:path | -v の出力を {v} に書き込む
    --warning =種類 | 出す注意を {v} で選ぶ
    --show-omitted-dirs | 飛ばしたディレクトリも表示する
    --show-defaults | 既定の設定を表示する
    --test-label | アーカイブに付けた名前を調べて表示する
    --occurrence [=番号:num] | 同じ名前が何度もあるとき、{v} 番目のものだけを扱う（書かないと、最初のもの）
    --check-device | 差分のとき、デバイスの番号も比べる（書かなくても同じ）
    --no-check-device | 差分のとき、デバイスの番号を比べない
    --level =段:num | 差分の段を {v} にする（0 なら、すべてをまとめる）
    --lzip | lzip で圧縮、または展開する
    --lzop | lzop で圧縮、または展開する
    --no-auto-compress | 名前から圧縮の方式を決めない
    --rsh-command =コマンド:filter | 離れたマシンに、ssh などの {v} でつなぐ
    --rmt-command =コマンド:filter | 離れたマシンで動かすプログラムを {v} にする
    --posix | 新しい POSIX 形式（pax）にする
    --old-archive --portability | とても古い形（v7）にする
    --pax-option =設定 | pax の形の設定 {v} を使う
    --restrict | 危険な使い方のオプションを使えなくする
    `,
    say: tarSay,
  });
  // libarchive の tar。macOS の tar は、これと同じもの
  add('bsdtar', {
    also: '--exclude',
    cat: 'archive',
    style: 'tar',
    sum: 'ファイルをアーカイブにまとめる。または、取り出す。zip や 7z、ISO なども取り出せる（macOS の tar と同じもの）',
    args: (x) => (x.has('-x', '-t') ? '取り出すもの:pattern*' : 'まとめるもの:path*'),
    needOne: ['-c', '-x', '-t', '-r', '-u'],
    opts: `
      * -c --create | 新しいアーカイブを作る
      * -x --extract | アーカイブから取り出す
      * -t --list | アーカイブの中身の一覧を表示する
      * -f --file =ファイル:path | アーカイブのファイルを {v} にする
      * -v --verbose | 処理したファイルの名前を表示する
      * -C --cd --directory =場所:path | {v} に移ってから、このあとの処理をする
      * -z --gzip --gunzip | gzip（.gz）で圧縮する（取り出すときは、書かなくても見分ける）
      * -j -y --bzip2 --bzip --bunzip2 | bzip2（.bz2）で圧縮する（取り出すときは、書かなくても見分ける）
      * -J --xz | xz（.xz）で圧縮する（取り出すときは、書かなくても見分ける）
      * -a --auto-compress | ファイル名の終わりから、アーカイブの形式と圧縮の方式を決める（.zip なら zip にする）
      * --exclude =パターン:pattern | {v} に合うものを除く
      * --include =パターン:pattern | {v} に合うものだけを扱う
      * --strip-components =段数:num | 取り出すとき、名前の先頭から {v} 段のディレクトリを除く
      * -k --keep-old-files | 取り出すとき、もうあるファイルは上書きしない
      --keep-newer-files | 取り出すとき、もうあるファイルのほうが新しければ上書きしない
      -r --append | アーカイブの最後に加える（圧縮したアーカイブには使えない）
      -u --update | アーカイブの中のものより新しいファイルだけを加える
      -O --to-stdout | 取り出した中身をファイルに書かずに出力する
      -p --preserve-permissions --insecure | 権限を記録されているとおりに戻す
      -P --absolute-paths | 名前の先頭の / を取り除かず、.. を含む名前も取り出す
      -T -I --files-from =一覧:path | 対象のファイル名を {v} から読む
      -X --exclude-from =一覧:path | 除くパターンを {v} から読む
      -L -h --dereference | シンボリックリンクの代わりに、リンク先のファイルを入れる
      -H | 引数に書いたシンボリックリンクだけは、リンク先のファイルを入れる
      -w --interactive --confirmation | 1 つずつ確認する
      -m --modification-time | 取り出すとき、更新日時を戻さない
      -q --fast-read | 書いた名前に合うものが見つかったら、残りを読まずに終わる
      -s =式 | 名前を、/前/後/ の形の {v} で書き換える
      -n --norecurse --no-recursion | ディレクトリの中には入らない
      -U --unlink --unlink-first | 取り出す前に、同じ名前のファイルを消す
      --format =形式 | アーカイブの形式を {v} にする（zip、7zip、cpio、pax、ustar など）
      --options =設定 | 形式や圧縮ごとの設定 {v} を使う
      --passphrase =パスワード | 暗号化したアーカイブの作成や取り出しに、{v} を使う
      --zstd | zstd（.zst）で圧縮する
      --lz4 | lz4（.lz4）で圧縮する
      --lzma | lzma（.lzma）で圧縮する
      --lzop | lzop で圧縮する
      --lrzip | lrzip で圧縮する
      -Z --compress --uncompress | 古い方式（.Z）で圧縮する
      --use-compress-program =コマンド:filter | 圧縮と展開に {v} を使う
    -S | 取り出すとき、0 が続く部分を、ディスクを使わない穴（スパース）にする
    -B --read-full-blocks | 何もしない（ほかの tar と合わせるためにある）
    -b --block-size =数:num | 1 回に {v} × 512 バイトずつ読み書きする
    -l --check-links | ハードリンクのうち、入っていないものがあるときに知らせる
    -o | 作るときは古い ustar の形式にし、取り出すときは所有者を自分にする
    --acls | 細かい権限（ACL）もまとめるか、元に戻す
    --no-acls | 細かい権限（ACL）を扱わない
    --xattrs | 拡張した属性もまとめるか、元に戻す
    --no-xattrs | 拡張した属性を扱わない
    --fflags | ファイルの属性（フラグ）もまとめるか、元に戻す
    --no-fflags | ファイルの属性（フラグ）を扱わない
    --mac-metadata | macOS だけの属性もまとめるか、元に戻す
    --no-mac-metadata | macOS だけの属性を取り出さない
    --exclude-vcs | .git や .svn など、バージョン管理のものを除く
    --same-owner | 取り出したものの所有者を記録されているとおりにする
    --no-same-owner | 取り出したものの所有者を自分にする
    --no-same-permissions | 取り出すとき、setuid などの特別な権限を戻さない
    --numeric-owner | 所有者とグループをいつも番号で扱う
    --uid =番号:num | 所有者の番号を {v} にする
    --gid =番号:num | グループの番号を {v} にする
    --uname =名前 | 所有者の名前を {v} にする
    --gname =名前 | グループの名前を {v} にする
    --one-file-system | 別のファイルシステムのディレクトリには入らない
    --newer =日時 | {v} より新しいファイルだけを入れる
    --newer-mtime =日時 | 中身を更新した日時が {v} より新しいファイルだけを入れる
    --newer-than =ファイル:path | {v} より新しいファイルだけを入れる
    --newer-mtime-than =ファイル:path | 中身を更新した日時が {v} より新しいファイルだけを入れる
    --older =日時 | {v} より古いファイルだけを入れる
    --older-mtime =日時 | 中身を更新した日時が {v} より古いファイルだけを入れる
    --older-than =ファイル:path | {v} より古いファイルだけを入れる
    --older-mtime-than =ファイル:path | 中身を更新した日時が {v} より古いファイルだけを入れる
    --nodump | バックアップしない印（nodump）の付いたファイルを飛ばす
    --null | -T の一覧を、改行ではなくヌル文字の区切りで読む
    --ignore-zeros | 途中に空のかたまりがあっても、終わりとみなさない
    --posix | 新しい POSIX 形式（pax）にする
    --read-sparse | ディスクを使わない穴（スパース）を調べて、小さくまとめる（書かなくても同じ）
    --no-read-sparse | ディスクを使わない穴（スパース）を調べない
    --safe-writes | 別の名前で書き終えてから、元のファイルと入れ替える
    --no-safe-writes | 元のファイルを消してから、同じ名前で書く（書かなくても同じ）
    --totals | 終わりに、合計の大きさを表示する
    --chroot | 取り出す前に、今いるディレクトリを、いちばん上のディレクトリ（/）として扱うようにする
    --clear-nochange-fflags | 変更を禁じる属性（フラグ）を外してから、置き換える
    --hfsCompression | macOS で、取り出したファイルを、ファイルシステムの機能で圧縮する
    --nopreserveHFSCompression | macOS で、取り出したファイルを、ファイルシステムの機能では圧縮しない
    `,
    say: tarSay,
  });

  const GZ = `
      * -k --keep | 元のファイルを残す
      * -d --decompress --uncompress | 圧縮したファイルを元に戻す
      * -c --stdout --to-stdout | 結果をファイルではなく標準出力に出し、元のファイルを残す
      * -f --force | 同じ名前のファイルがあっても、上書きする
      * -v --verbose | 名前と、どれだけ小さくなったかを表示する
      * -r --recursive | ディレクトリの中のファイルもすべてたどって処理する
      * -l --list | 圧縮したファイルの、大きさや圧縮率を表示する
      -t --test | 圧縮したファイルが壊れていないか調べる
      -1 --fast | 速さを優先する（あまり小さくならない）
      -9 --best | 小ささを優先する（時間がかかる）
      -2 | 圧縮の強さを 2 にする（1 が最も速く、9 が最も小さい）
      -3 | 圧縮の強さを 3 にする（1 が最も速く、9 が最も小さい）
      -4 | 圧縮の強さを 4 にする（1 が最も速く、9 が最も小さい）
      -5 | 圧縮の強さを 5 にする（1 が最も速く、9 が最も小さい）
      -6 | 圧縮の強さを 6 にする（指定しないときと同じ）
      -7 | 圧縮の強さを 7 にする（1 が最も速く、9 が最も小さい）
      -8 | 圧縮の強さを 8 にする（1 が最も速く、9 が最も小さい）
      -n --no-name | 元の名前と日時を記録しない（展開のときは、記録された名前に戻さない）
      -N --name | 元の名前と日時を記録する（展開のときは、記録された名前と日時に戻す）
      -q --quiet | 警告を表示しない
      -S --suffix =終わり | 圧縮したファイルの名前の終わりを {v} にする
    -a --ascii | 改行をこのマシンの形式に直す（Linux では何も変わらない）
    -L --license | ライセンスを表示する
    --rsyncable | rsync で変わった分だけを送りやすい形にする
    --synchronous | 書き込みがディスクに済むまで待つ
  `;
  // always は、いつも展開するもの。keeps は、--rm を付けないと元のファイルが残るもの
  const zipSay = (/** @type {string} */ ext, /** @type {string} */ tool, always = false, keeps = false) => (/** @type {any} */ x) => {
    const keep = x.has('-k') || keeps && !x.has('--rm') ? '（元のファイルは残す）' : '（元のファイルは残らない）';
    const what = x.join(x.args) || (x.passed ? '受け取った名前のファイル' : x.from ? `${x.from} の中身` : x.here ? `文字列 ${x.here}` : x.doc ? '下に書いた文' : x.stdin ? '前のコマンドの出力' : '標準入力');
    if (x.has('--info-memory')) return '使えるメモリの上限などを表示する';
    if (x.has('--train')) return `${what} から、圧縮に使う辞書を作って、${x.val('-o') || x.code('dictionary')} に書き込む`;
    if (x.has('-b')) return `ファイルは作らずに、${what} を圧縮して、速さと、どれだけ小さくなるかを測る`;
    if (x.has('-l')) return `${what} の大きさと圧縮率を表示する`;
    if (x.has('-t')) return `${what} が壊れていないか調べる`;
    const un = always || x.has('-d');
    if (x.has('-o') && x.raw('-o') !== '-') return `${what} を${x.has('--patch-from') ? `、${x.val('--patch-from')} との違いだけにして、` : ' '}${tool} で${un ? '展開' : '圧縮'}して、${x.val('-o')} に書き込む${x.has('--rm') ? '（終わったら、元のファイルを消す）' : ''}`;
    if (x.raw('-o') === '-' || x.has('-c') || !x.args.length && !x.passed) return `${what} を ${tool} で${un ? '展開' : '圧縮'}して、標準出力に出す`;
    return un ? `${what} を展開して、元のファイルに戻す${x.has('-k') || keeps && !x.has('--rm') ? '（圧縮したファイルも残す）' : '（圧縮したファイルは残らない）'}` : `${what} を ${tool} で圧縮して、名前の最後に ${ext} を付けたファイルにする${keep}`;
  };
  root.CommandDict.zipSay = zipSay;
  add('gzip', { also: '-r', cat: 'archive', sum: 'ファイルを gzip（.gz）で圧縮する', args: 'ファイル:path*', opts: GZ, say: zipSay('.gz', 'gzip') });
  add('gunzip', { cat: 'archive', sum: 'gzip（.gz）で圧縮したファイルを元に戻す', args: 'ファイル:path*', opts: GZ, man: 'gzip', say: zipSay('.gz', 'gzip', true) });
  add('zcat', { cat: 'view', sum: 'gzip（.gz）で圧縮したファイルの中身を、展開して表示する', args: 'ファイル:path*', given: ['gzip で圧縮した {*} の中身を、展開して表示する'], opts: '-f --force | 圧縮していないファイルもそのまま表示する', man: 'gzip' });

  add('bzip2', {
    cat: 'archive',
    sum: 'ファイルを bzip2（.bz2）で圧縮する',
    args: 'ファイル:path*',
    opts: `
      * -k --keep | 元のファイルを残す
      * -d --decompress | 圧縮したファイルを元に戻す
      * -c --stdout | 結果をファイルではなく標準出力に出す
      * -f --force | 同じ名前のファイルがあっても、上書きする
      -v --verbose | ファイルごとの圧縮率を表示する
      -t --test | 圧縮したファイルが壊れていないか調べる
      -q --quiet | 大事ではない警告を表示しない
      -9 --best | 900k のブロックで圧縮する（指定しないときと同じ）
      -1 --fast | 100k のブロックで圧縮する
    `,
    say: zipSay('.bz2', 'bzip2'),
  });
  add('bunzip2', { cat: 'archive', sum: 'bzip2（.bz2）で圧縮したファイルを元に戻す', args: 'ファイル:path*', man: 'bzip2', opts: '* -k --keep | 圧縮したファイルを残す\n-f --force | 同じ名前のファイルがあっても、上書きする\n-c --stdout | 結果を標準出力に出す\n-v --verbose | 途中でしていることも表示する\n-d --decompress | 元に戻す（書かなくても同じ）', say: zipSay('.bz2', 'bzip2', true) });
  add('xz', {
    modes: '-H',
    cat: 'archive',
    sum: 'ファイルを xz（.xz）で圧縮する',
    args: 'ファイル:path*',
    opts: `
      * -k --keep | 元のファイルを残す
      * -d --decompress --uncompress | 圧縮したファイルを元に戻す
      * -c --stdout --to-stdout | 結果をファイルではなく標準出力に出し、元のファイルを残す
      * -T --threads =数:num | {v} 個のスレッドで処理する（0 なら、CPU の数に合わせる）
      * -v --verbose | 進み具合などを表示する
      * -l --list | 圧縮したファイルの情報を表示する
      -f --force | 同じ名前のファイルがあっても、上書きする
      -z --compress | 圧縮する
      -t --test | 圧縮したファイルが壊れていないか調べる
      -e --extreme | もっと時間をかけて、さらに小さくしようとする
      -q --quiet | 警告を表示しない
      -0 | 圧縮の強さを 0 にする（0 が最も速く、9 が最も小さい）
      -1 | 圧縮の強さを 1 にする（0 が最も速く、9 が最も小さい）
      -2 | 圧縮の強さを 2 にする（0 が最も速く、9 が最も小さい）
      -3 | 圧縮の強さを 3 にする（0 が最も速く、9 が最も小さい）
      -4 | 圧縮の強さを 4 にする（0 が最も速く、9 が最も小さい）
      -5 | 圧縮の強さを 5 にする（0 が最も速く、9 が最も小さい）
      -6 | 圧縮の強さを 6 にする（指定しないときと同じ）
      -7 | 圧縮の強さを 7 にする（0 が最も速く、9 が最も小さい）
      -8 | 圧縮の強さを 8 にする（0 が最も速く、9 が最も小さい）
      -9 | 圧縮の強さを 9 にする（最も小さくなるが、メモリを多く使う）
    --best | いちばん小さくする（-9 と同じ）
    --fast | いちばん速く圧縮する（-0 と同じ）
    --block-size =大きさ | {v} ごとに分けて圧縮する
    -C --check =方式 | 壊れていないかを確かめる値（チェックサム）の方式を {v} にする（crc32、sha256 など）
    --files [=ファイル:path] | 対象の名前を {v} から 1 行ずつ読む
    --files0 [=ファイル:path] | 対象の名前を {v} から、ヌル文字区切りで読む
    -F --format =形式 | 圧縮の形式を {v} にする（xz、lzma、raw など）
    --ignore-check | 取り出すとき、壊れていないかを確かめない
    --info-memory | 使えるメモリの上限などを表示する
    -H --long-help | 詳しい使い方を表示する
    -M --memlimit --memory =大きさ | 使うメモリの上限を {v} にする
    --memlimit-compress =大きさ | 圧縮で使うメモリの上限を {v} にする
    --memlimit-decompress =大きさ | 取り出すときに使うメモリの上限を {v} にする
    --no-adjust | メモリが足りないとき、設定を下げずに失敗にする
    --no-sparse | 取り出すとき、ゼロの続く所も、そのまま書く
    -Q --no-warn | 警告があっても、成功として終わる
    --robot | ほかのプログラムが読みやすい形で表示する
    --single-stream | いくつかつながっていても、はじめの 1 つだけを取り出す
    -S --suffix =終わり | 名前の終わりを .xz の代わりに {v} にする
    `,
    say: zipSay('.xz', 'xz'),
  });
  add('unxz', { cat: 'archive', sum: 'xz（.xz）で圧縮したファイルを元に戻す', args: 'ファイル:path*', man: 'xz', opts: '* -k --keep | 圧縮したファイルを残す\n-f --force | 同じ名前のファイルがあっても、上書きする\n-c --stdout | 結果を標準出力に出す\n-v --verbose | 進み具合などを表示する', say: zipSay('.xz', 'xz', true) });

  // 名前に . がなければ、zip は .zip を、7z は .7z などを付ける
  const zipName = (/** @type {string | undefined} */ text, end = 'zip', always = false) => {
    const name = (text || '').replace(/[\u0001\u0002]/g, '');
    const last = name.replace(/^.*\//, '');
    if (!last || !/^\u0001/.test(text || '') || last === '-' || (always ? /[$*?`]/ : /[.$*?`]/).test(last)) return text;
    return root.ShellScan.C(/["']$/.test(name) ? `${name.slice(0, -1)}.${end}${name.slice(-1)}` : `${name}.${end}`);
  };
  root.CommandDict.zipName = zipName;
  add('zip', {
   also: '-j -e',
    cat: 'archive',
    // zip は -sf のように、2 文字の名前のオプションがある
    longNames: true,
    sum: 'ファイルを zip（.zip）にまとめて圧縮する',
    args: 'zipファイル:path まとめるもの:path*',
    opts: `
      * -r --recurse-paths | ディレクトリの中身もすべてたどって入れる
      * -e --encrypt | パスワードを付ける（パスワードは画面で尋ねる）
      * -x --exclude =パターン:patterns | {v} に合うものを除く
      * -j --junk-paths | ディレクトリの部分を記録せず、ファイル名だけにする
      * -q --quiet | 進み具合を表示しない
      -v --verbose | 圧縮の進み具合や割合も表示する
      -u --update | zip の中のものより新しいファイルと、まだないファイルだけを入れる
      -f --freshen | zip の中にあるファイルのうち、新しくなったものだけを入れ直す
      -m --move | 入れたあとで、元のファイルを消す
      -d --delete | zip の中から、指定したものを消す
      -P --password =パスワード | パスワードを {v} にする（ほかの人に見られることがある）
      -y --symlinks | シンボリックリンクをリンクのまま入れる
      -T --test | 作った zip が正しいか確かめる
      -s --split-size =大きさ | {v} ごとの大きさに分けて作る
      -0 | 圧縮せずにまとめるだけにする
      -1 | 速さを優先する（あまり小さくならない）
      -9 | 小ささを優先する（時間がかかる）
      -i --include =パターン:patterns | {v} に合うものだけを入れる
    -@ --names-stdin | まとめるファイルの名前を、標準入力から 1 行ずつ読む
    -A --adjust-sfx | 自分で展開する形（.exe など）の、中の位置の情報を直す
    -F --fix | 壊れたアーカイブを直す
    -FF --fixfix | 壊れたアーカイブを、先頭から調べて直す
    -FS --filesync | アーカイブを、今のファイルとぴったり同じにそろえる（なくなったものは消す）
    -FI --fifo | 名前付きパイプの中身も読む
    -D --no-dir-entries | ディレクトリそのものは入れない
    -DF --difference-archive | 前からの差分だけを、新しいアーカイブにする
    -J --junk-sfx | 自分で展開する形の、先頭のプログラムを取り除く
    -O --output-file =ファイル:path | 元は変えずに、結果を {v} に書き込む
    -R --recurse-patterns | 今いる場所の中から、パターンに合うファイルをすべて入れる
    -U --copy-entries | アーカイブの中のものを選んでコピーする（-O と使う）
    -X --no-extra | 所有者などの、余分な情報を入れない
    -Z --compression-method =方式{store:圧縮しない;deflate:普通の方式;bzip2:bzip2} | 圧縮の方式を「{v}」にする
    -b --temp-path =場所:path | 途中のファイルを {v} に置く
    -c --entry-comments | ファイルごとに、短い説明を付ける
    -dc --display-counts | 残りの数を表示する
    -dg --display-globaldots | 全体の進み具合を点で表示する
    -db --display-bytes | 終わった量と残りの量を表示する
    -du --display-usize | 元の大きさも表示する
    -ds --dot-size =大きさ | {v} 進むごとに、点を 1 つ表示する
    -g --grow | 作り直さずに、今のアーカイブの後ろに足す
    -ic --ignore-case | アーカイブの中の名前で、大文字と小文字を区別しない
    -k --DOS-names | 名前を古い DOS 形式（8 文字と 3 文字）にする
    -l --to-crlf | 改行を LF から CR LF（Windows の形式）に変える
    -ll --from-crlf | 改行を CR LF から LF に変える
    -la --log-append | 記録のファイルに書き足す
    -lf --logfile-path =ファイル:path | 記録を {v} に書き込む
    -li --log-info | 記録に、普通の知らせも書く
    -MM --must-match | 合うファイルのないパターンがあれば、エラーにする
    -n --suffixes =拡張子 | {v}（.zip:.png の形式）のファイルは圧縮しない
    -nw --no-wild | * などを、普通の文字として扱う
    -o --latest-time | アーカイブの日時を、中のいちばん新しいファイルと同じにする
    -p --paths | 場所の名前も入れる（書かなくても同じ）
    -sf --show-files | 実際には作らずに、対象のファイルを表示する
    -so --show-options | 使えるオプションの一覧を表示する
    -sc --show-command | 読み取ったコマンドを表示して終わる
    -sp --split-pause | 分けるとき、1 つごとに止まる
    -t --from-date =日付 | {v}（mmddyyyy の形式）より前のファイルを除く
    -tt --before-date =日付 | {v}（mmddyyyy の形式）以降のファイルを除く
    -UN --unicode =扱い | 名前の文字コードの扱いを {v} にする
    -w --VMS-versions | VMS のファイルの版の番号も入れる
    -ws --wild-stop-dirs | * が / に合わないようにする
    -z --archive-comment | アーカイブ全体に説明を付ける
    -L --license | ライセンスを表示する
    -h2 --more-help | 詳しい使い方を表示する
    -TT --unzip-command =コマンド:script | -T のとき、{v} で調べる
    `,
    say: (x) => (x.has('-T') && x.args.length === 1 && !x.has('-m', '-r') ? `${zipName(x.role('zipファイル')[0])} が壊れていないかを調べる` : x.has('-sf') ? `実際には作らずに、${x.join(x.role('まとめるもの')) || 'ファイル'} のうち、zip に入るものを表示する` : x.has('-d') ? `${zipName(x.role('zipファイル')[0]) || 'zip のファイル'} の中から ${x.join(x.role('まとめるもの')) || '指定したもの'} を消す` : `${x.join(x.role('まとめるもの')) || 'ファイル'} を${x.has('-r') ? '、中身ごと' : ''} ${/^\u0001?-\u0002?$/.test(x.role('zipファイル')[0] || '') ? 'zip にまとめて圧縮して、標準出力に出す' : `${zipName(x.role('zipファイル')[0]) || 'zip'} にまとめて圧縮する`}${x.has('-i') ? `（${x.join(x.vals('-i'))} に合うものだけ${x.has('-x') ? `。${x.join(x.vals('-x'))} に合うものは除く` : ''}）` : x.has('-x') ? `（${x.join(x.vals('-x'))} に合うものは除く）` : ''}`),
  });
  add('unzip', {
    also: '-O',
    cat: 'archive',
    sum: 'zip（.zip）の中身を取り出す',
    args: 'zipファイル:path 取り出すもの:path*',
    opts: `
      * -l | 取り出さずに、中身の一覧を表示する
      * -d =場所:path | {v} に取り出す
      * -o | 同じ名前のファイルを確認せずに上書きする
      * -n | 同じ名前のファイルを上書きしない
      * -q | 進み具合を表示しない
      -t | 取り出さずに、壊れていないか調べる
      -j | zip の中のディレクトリを作らず、すべて同じ場所に取り出す
      -u | 今あるファイルより新しいものと、まだないものだけを取り出す
      -p | 中身をファイルに書かずに標準出力に出す
      -c | 中身をファイルに書かずに、名前と一緒に標準出力に出す
      -f | 今あるファイルのうち、zip の中のほうが新しいものだけを置き換える
      -z | アーカイブに付いているコメントを表示する
      -Z | zipinfo と同じように、中身の一覧を表示する
      -L | 大文字しか使えない OS で作った名前を、小文字にする
      -1 | -Z と一緒に書いて、名前だけを 1 行に 1 つずつ表示する
      -C | 大文字と小文字を区別せずに、名前を探す
      -P =パスワード | パスワードを {v} にする（ほかの人に見られることがある）
      -x =パターン:patterns | {v} に合うものを除く
      -v | 圧縮の方式や割合も付けて、一覧を表示する
      -O =文字コード | （Ubuntu などで使える機能）DOS、Windows、OS/2 で作った zip のファイル名を {v} の文字コードとして読む
      -a | テキストのファイルの改行などを変換する
    -K | 特別な権限（SUID など）も元に戻す
    -X | 所有者とグループも元に戻す
    -D | ディレクトリの日時を元に戻さない（重ねると、ファイルの日時も戻さない）
    -B | 上書きするファイルを、名前の終わりに ~ を付けて残す
    -M | 1 画面ずつ表示する
    -U | 名前の UTF-8 の扱いを変える（重ねると、UTF-8 の情報を使わない）
    -W | * が / に合わないようにする
    -: | ../ のある場所にも取り出せるようにする（危険）
    -^ | 名前の中の制御文字を許す
    -b | すべてを、文字でないファイルとして扱う
    -T | アーカイブの日時を、中のいちばん新しいファイルと同じにする
    -V | VMS のファイルの版の番号を残す
    -I =文字コード | UNIX で作ったアーカイブの、名前の文字コードを {v} とみなす
    `,
    say: (x) => {
      const z = x.role('zipファイル')[0] || 'zip';
      if (x.has('-l', '-v', '-Z')) return x.args.length ? `${z} を取り出さずに、中身の一覧を${x.has('-l') ? '' : x.has('-1') ? '、名前だけ' : '、詳しく'}表示する` : x.has('-v') ? 'unzip のバージョンと、組み込まれている機能を表示する' : 'zip の中身の一覧を表示する';
      if (x.has('-z')) return `${z} に付いているコメントを表示する`;
      if (x.has('-t')) return `${z} を取り出さずに、壊れていないかを調べる`;
      const some = x.role('取り出すもの');
      const part = `${z} の中身${some.length ? `のうち ${x.join(some)}` : ''} を`;
      const but = x.has('-x') ? `。${x.join(x.vals('-x'))} に合うものは除く` : '';
      if (x.has('-p', '-c')) return `${part}、ファイルに書かずに標準出力に出す${x.has('-c') ? '（ファイルごとに名前も出す）' : ''}${but}`;
      return `${part}${x.val('-d') || '今いるディレクトリ'} に取り出す${x.has('-o') ? '（同じ名前のファイルは、確認せずに置き換える）' : x.has('-n') ? '（同じ名前のファイルは置き換えない）' : ''}${but}`;
    },
  });
  add('zstd', { shortOptional: ['-b'], also: '-r', say: zipSay('.zst', 'zstd', false, true),
    cat: 'archive',
    sum: 'ファイルを zstd（.zst）で圧縮する',
    args: 'ファイル:path*',
    opts: `
      * -d --decompress --uncompress | 圧縮したファイルを元に戻す
      * -c --stdout | 結果をファイルではなく標準出力に出す
      * -o =ファイル:path | 結果を {v} に書き込む
      * -T =数:num | {v} 個のスレッドで処理する（0 なら、CPU の数に合わせる）
      * --rm | 終わったあとで、元のファイルを消す（標準出力に出すときは消さない）
      -f --force | 同じ名前のファイルがあっても、上書きする
      -k --keep | 元のファイルを残す（書かなくても同じ）
      -r | ディレクトリの中のファイルもすべてたどって処理する
      -t --test | 圧縮したファイルが壊れていないか調べる
      -l --list | 圧縮したファイルの情報を表示する
      -v --verbose | 途中でしていることも表示する
      -q --quiet | 警告や知らせを表示しない
    -D =ファイル:path | 辞書 {v} を使う
    -z --compress | 圧縮する（書かなくても同じ）
    --adapt [=範囲] | 送る速さに合わせて、圧縮の強さを変える（{v} の間で）
    -C --check | 壊れていないかを確かめる値（チェックサム）を付ける（書かなくても同じ）
    --no-check | 壊れていないかを確かめる値（チェックサム）を付けない
    --content-size | 元の大きさを記録する（書かなくても同じ）
    --no-content-size | 元の大きさを記録しない
    --no-dictID | 使った辞書の番号を記録しない
    --fast [=段階:num] | 圧縮の強さを下げて、とても速くする（段階 {v}）
    --filelist =ファイル:path | 対象の名前を {v} から読む
    --format =形式 | 圧縮の形式を {v} にする（gzip、xz、lz4 など）
    --long [=大きさ:num] | 遠くの同じ並びも探して、小さくする（2 の {v} 乗バイトまで）
    -M --memory =大きさ | 取り出すときに使うメモリの上限を {v} にする
    --output-dir-flat =場所:path | 結果を、すべて {v} に置く
    --output-dir-mirror =場所:path | 結果を、元と同じディレクトリの形で {v} に置く
    --patch-from =ファイル:path | {v} との違いだけを圧縮する
    --no-progress | 進み具合だけを表示しない
    --rsyncable | rsync で送りやすい形にする
    --single-thread | 1 つの流れだけで処理する
    --sparse | 取り出すとき、ゼロの続く所を、実際には書かずに済ませる
    --no-sparse | 取り出すとき、ゼロの続く所も、そのまま書く
    --train | 書いたファイルから、辞書を作る
    --maxdict =大きさ | --train で作る辞書の大きさを {v} までにする
    --ultra | 20 から 22 の、とても強い圧縮も使えるようにする
    -b [=段階:num] | 速さと、どれだけ小さくなるかを測る（段階 {v} から）
    `,
  });

  add('install', { cat: 'file', sum: 'ファイルをコピーして、同時に権限と所有者も決める（cp と chmod と chown をまとめて行う）', args: '元:path+ 先:path', opts: '* -m --mode =権限:mode | 権限を {v} にする\n* -o --owner =ユーザー | 所有者を {v} にする\n* -g --group =グループ | グループを {v} にする\n* -d --directory | 引数の名前でディレクトリを作る\n* -D | 必要なディレクトリも作る\n-b | 上書きする前に、元のファイルを別の名前で残す\n-v --verbose | したことを表示する\n-t --target-directory =場所:path | {v} の中にコピーする\n-p --preserve-timestamps | 日時を引き継ぐ', say: (x) => { const how = [x.has('-m') && `権限を ${x.val('-m')} に`, x.has('-o') && `所有者を ${x.val('-o')} に`, x.has('-g') && `グループを ${x.val('-g')} に`].filter(Boolean).join('、'); if (x.has('-d')) return x.args.length ? `ディレクトリ ${x.join(x.args)} を${how ? `、${how}して` : ''}作る` : null; return x.args.length > 1 ? `${x.join(x.args.slice(0, -1))} を ${x.arg(x.args.length - 1)} にコピーする${how || x.has('-D') ? `（${[how && `${how}する`, x.has('-D') && 'コピー先のディレクトリがなければ作る'].filter(Boolean).join('。')}）` : ''}` : null; } });
  add('rename', { cat: 'file', noman: true, sum: 'たくさんのファイルの名前をまとめて変える（Ubuntu などでは s/前/後/ の形式で書く）', args: '変え方 ファイル:path+', opts: '* -n --nono | 変えずに、することだけを表示する\n* -v --verbose | 変えた名前を表示する\n-f --force | 同じ名前があっても上書きする', say: (x) => (x.args.length > 1 ? `${x.has('-n') ? '実際には変えずに、' : ''}${x.join(x.args.slice(1))} の名前を ${x.arg(0)} のとおりに変える${x.has('-n') ? 'とどうなるかを表示する' : ''}` : null) });
  add('mkfifo', { cat: 'file', sum: '名前の付いたパイプ（プロセスどうしでデータを渡すためのファイル）を作る', args: '名前:path+', opts: '-m --mode =権限:mode | 権限を {v} にする' });
  add('fallocate', { cat: 'file', sum: '中身を書かずに、決まった大きさの領域を確保して、ファイルを作る', given: ['{1} の大きさの領域を確保する'], args: 'ファイル:path', opts: '* -l --length =大きさ | 大きさを {v} にする（1G などと書ける）\n-o --offset =位置 | {v} の位置から始める\n-d --dig-holes | 中の 0 が続く部分の領域を空ける', say: (x) => (x.has('-d') ? `${x.arg(0)} の、中の 0 が続く部分の領域を空ける` : x.has('-l') && x.args.length ? `${x.arg(0)} に、大きさ ${x.val('-l')} の領域を取る（ファイルがなければ作る）` : null) });
  add('ncdu', { cat: 'disk', sum: '画面で中をたどりながら、容量を使っている場所を調べる（q で終わる）', given: ['{1} の中をたどりながら、容量を使っている場所を画面で調べる（q で終わる）'], args: '場所:path?', opts: '* -x --one-file-system | ほかのファイルシステムに入らない\n-r | 消せないようにする\n--exclude =パターン:pattern | {v} に合うものを除く\n-o =ファイル:path | 調べた結果を {v} に書き込む\n-f =ファイル:path | 前に調べた結果 {v} を読む' });
  add('updatedb', { cat: 'find', noman: true, sum: 'locate で使う、ファイルの名前の一覧を新しくする', args: '', opts: '' });
})(typeof window !== 'undefined' ? window : globalThis);
