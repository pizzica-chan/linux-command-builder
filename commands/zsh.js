/* zsh だけのコマンドと、zsh ではオプションの違う組み込みコマンド */
(function (root) {
  'use strict';

  const { add, addZsh, get } = root.CommandDict;
  const SHELL = { cat: 'shell', builtin: true, noman: true, zsh: true };
  // autoload で読み込んで使う関数
  const FUNC = { cat: 'shell', noman: true, zsh: true };

  // ---------- 設定 ----------

  /** @param {any} x @param {boolean} on */
  const setText = (x, on) => {
    const names = [...x.texts.map((/** @type {any} */ w) => w.value), ...x.vals('-o').map((/** @type {string} */ v) => v.replace(/[\u0001\u0002]/g, ''))];
    if (!names.length) return on ? '今の zsh の設定のうち、初期状態から変えてあるものを表示する' : '今は無効になっている zsh の設定を表示する';
    if (x.has('-m')) return `名前が ${x.join(x.args)} に合う zsh の設定を、すべて${on ? '有効' : '無効'}にする`;
    const said = names.length === 1 ? root.ZshText.option(names[0], on) : '';
    return `zsh の設定 ${x.join(names.map(x.code))} を${on ? '有効' : '無効'}にする${said ? `（${said}）` : ''}`;
  };
  /** @param {boolean} on @returns {(v: string) => string} */
  const eachOption = (on) => (v) => root.ZshText.option(v, on) || '';
  add('setopt', { ...SHELL, sum: 'zsh の設定を有効にする（引数がないと、変えてある設定を表示する）', args: '設定*', opts: '-o =設定 | 設定 {v} を有効にする\n-m | 引数を * などの形として読み、名前の合う設定すべてに対して行う', say: (x) => setText(x, true), each: eachOption(true), does: (x) => (x.args.length || x.has('-o') ? 'shell' : 'read') });
  add('unsetopt', { ...SHELL, sum: 'zsh の設定を無効にする（引数がないと、無効になっている設定を表示する）', args: '設定*', opts: '-o =設定 | 設定 {v} を無効にする\n-m | 引数を * などの形として読み、名前の合う設定すべてに対して行う', say: (x) => setText(x, false), each: eachOption(false), does: (x) => (x.args.length || x.has('-o') ? 'shell' : 'read') });
  add('emulate', {
    ...SHELL, sum: 'zsh の設定を、ほかのシェルや zsh の初期状態に合わせる（引数がないと、今どのシェルに合わせているかを表示する）', args: 'シェル? 引数*', opts: '* -L | 今の関数の中だけで変え、関数を出たら元に戻す\n* -R | 変えられる設定をすべて、初期状態に戻す\n-l | 変えずに、変わる設定の一覧を表示する\n-c =コマンド:script | その設定で、コマンド {v} だけを実行する',
    say: (x) => (!x.args.length ? '今どのシェルに合わせているかを表示する' : x.has('-c') ? `設定を ${x.arg(0)} に合わせて、${x.val('-c')} だけを実行する` : x.has('-l') ? `${x.arg(0)} に合わせるときに変わる設定の一覧を表示する` : `${x.has('-L') ? '今の関数の中だけ、' : ''}シェルの設定を ${x.rawArg(0) === 'zsh' ? 'zsh の初期状態にする' : `${x.arg(0)} に合わせる`}`),
    does: (x) => (x.has('-c') ? 'inner' : x.args.length && !x.has('-l') ? 'shell' : 'read'),
  });

  // zsh の set の 1 文字の書き方と、設定の名前。bash とは違うものが多い（zsh 5.9 で 1 つずつ動かして確かめた）
  /** @type {Record<string, string>} */
  const LETTERS = {
    a: 'allexport', e: 'errexit', u: 'nounset', x: 'xtrace', v: 'verbose', n: 'noexec', F: 'noglob', f: 'norcs', C: 'noclobber', p: 'privileged', m: 'monitor', l: 'login', r: 'restricted', t: 'singlecommand', s: 'shinstdin', d: 'noglobalrcs',
    B: 'nobeep', D: 'pushdtohome', E: 'pushdsilent', g: 'histignorespace', G: 'nullglob', h: 'histignoredups', H: 'rmstarsilent', I: 'ignorebraces', J: 'autocd', k: 'interactivecomments', K: 'nobanghist', L: 'sunkeyboardhack', M: 'singlelinezle', N: 'autopushd', O: 'correctall',
    P: 'rcexpandparam', Q: 'pathdirs', R: 'longlistjobs', S: 'recexact', T: 'cdablevars', U: 'mailwarning', V: 'nopromptcr', w: 'chaselinks', W: 'autoresume', X: 'listtypes', y: 'shwordsplit', Y: 'menucomplete',
    0: 'correct', 1: 'printexitvalue', 2: 'nobadpattern', 3: 'nonomatch', 4: 'globdots', 5: 'notify', 6: 'bgnice', 7: 'ignoreeof', 8: 'markdirs', 9: 'autolist',
  };
  // 設定の動き。説明のない名前は、名前だけを書く
  const nameText = (/** @type {string} */ name, /** @type {boolean} */ on) => root.ZshText.option(name, on) || `zsh の設定 ${root.ShellScan.C(name)} を${on ? '有効' : '無効'}にする`;
  const letterText = (/** @type {string} */ c, /** @type {boolean} */ on) => `${nameText(LETTERS[c], on)}${c === 'f' && on ? '（bash の -f と違って、* はそのまま広がる）' : ''}`;
  /** @type {(word: string, name: string | null) => string} */
  const zshOff = (word, name) => {
    const list = [...word.slice(1)].filter((c) => c !== 'o').map((c) => (LETTERS[c] ? letterText(c, false) : `設定 ${c} を使うのをやめる`));
    if (/o/.test(word) && name) list.push(nameText(name, false));
    return list.length ? list.join('。') : '今の設定を、もう一度使える形で表示する';
  };
  addZsh('set', {
    ...get('set'), fail: undefined, plusToggle: zshOff, valueNext: ['-o', '-A'],
    opts: `${Object.keys(LETTERS).map((c) => `${'eux'.includes(c) ? '* ' : ''}-${c} | ${c === 's' ? '引数を、名前の順に並べ替える' : letterText(c, true)}`).join('\n')}\n* -o [=設定] | zsh の設定 {v} を有効にする\n-A =配列 | 配列 {v} に、引数を入れる`,
    does: (/** @type {any} */ x) => (x.args.length || x.off || x.dash || x.names.some((/** @type {string} */ n) => n !== '-o' || x.raw('-o')) ? 'shell' : 'read'),
    say: (/** @type {any} */ x) => {
      if (x.has('-A')) return `配列 ${x.val('-A')} ${x.args.length ? `に、${x.join(x.args)} を入れる` : 'を、空にする'}`;
      if (x.has('-s') && x.args.length) return `${x.join(x.args)} を名前の順に並べ替えて、スクリプトの引数に決め直す`;
      if (x.args.length) return `スクリプトの引数を ${x.join(x.args)} に決め直す`;
      if (x.dash !== null) return 'スクリプトの引数を、すべて消す';
      const on = Object.keys(LETTERS).filter((c) => x.has(`-${c}`)).map((c) => letterText(c, true));
      for (const v of x.raws ? x.raws('-o') : x.vals('-o').map((/** @type {string} */ t) => t.replace(/[\u0001\u0002]/g, ''))) on.push(nameText(v, true));
      const out = [...on, x.has('-o') && !x.val('-o') ? '設定の一覧を表示する' : '', ...x.off].filter(Boolean);
      return out.length ? out.join('。') : '変数と関数の一覧を、値と一緒に表示する';
    },
  });

  // ---------- 関数、モジュール、補完 ----------

  add('autoload', {
    ...SHELL, sum: '関数を、はじめて使うときにファイルから読み込むようにする（$fpath の場所から探す）', args: '関数*',
    opts: '* -U | 読み込むときに、エイリアスを置き換えない\n* -z | zsh の形式のファイルとして読み込む\n-k | ksh の形式のファイルとして読み込む\n-R | 場所をすぐに調べて覚え、見つからなければエラーにする\n-r | 場所をすぐに調べて覚える\n-d | 指定した場所になければ、$fpath からも探す\n-X | 今の関数の中身をファイルから読み込み、すぐに実行する\n-t | 実行するときに、動きを 1 行ずつ表示する\n-T | その関数の中だけ、動きを 1 行ずつ表示する\n-w | zcompile で作ったファイルの名前として読む\n-m | 引数を * などの形として読む\n+X | 関数を読み込むだけで、実行しない\n-W | その関数の中で、外の変数の値を変えたときに知らせる',
    say: (x) => (x.args.length && !x.has('-X', '+X', '-m') ? `関数 ${x.join(x.args)} を、はじめて使うときにファイルから読み込むようにする（変数 ${x.code('$fpath')} の場所から探す）` : null),
    does: 'shell',
  });
  add('functions', { ...SHELL, sum: '関数の中身を表示する。または、関数の設定を変える', args: '関数*', given: ['関数 {*} の中身を表示する'], opts: '-c | 1 つ目の関数を、2 つ目の名前でコピーする\n-t | 実行するときに、動きを 1 行ずつ表示するようにする\n-T | その関数の中だけ、動きを 1 行ずつ表示するようにする\n-u | はじめて使うときにファイルから読み込むようにする\n-U | はじめて使うときに、エイリアスを置き換えずに読み込むようにする\n-M | 計算の式の中で使える関数にする\n-s | 計算の関数に、引数を 1 つの文字列として渡す（-M と一緒に使う）\n-W | その関数の中で、外の変数の値を変えたときに知らせる\n-m | 引数を * などの形として読む\n-x =数:num | 字下げを空白 {v} 個にして表示する', say: (x) => (x.has('-c') && x.args.length === 2 ? `関数 ${x.arg(0)} を、${x.arg(1)} という名前でコピーする` : x.has('-M') && x.args.length ? `関数 ${x.arg(0)} を、計算の式の中で使えるようにする` : x.args.length && x.has('-t', '-T') ? `関数 ${x.join(x.args)} を動かすときに、動きを 1 行ずつ表示するようにする` : x.args.length && x.has('-u', '-U') ? `関数 ${x.join(x.args)} を、はじめて使うときにファイルから読み込むようにする` : null), does: (x) => (x.has('-c', '-t', '-T', '-u', '-U', '-M') ? 'shell' : 'read') });
  add('zmodload', {
    ...SHELL, sum: 'zsh に機能を足す部品（モジュール）を読み込む（引数がないと、読み込んである部品の一覧を表示する）', args: '部品 機能*', given: ['zsh の部品 {1} を読み込んで、機能を足す'],
    opts: '* -F | 部品の機能のうち、使うものを選ぶ\n-s | 部品がなくても、エラーを表示しない\n-i | もう読み込んであっても、エラーにしない\n* -u | 読み込んだ部品を外す\n-a | はじめて使うときに読み込むようにする\n-e | 読み込んであるかを調べる\n-d | 部品どうしの、先に読み込む順番を決める\n-L | もう一度使える形で表示する\n-l | 部品の機能の一覧を表示する\n-m | 機能の名前を * などの形として読む\n-b | 組み込みコマンドに対して行う\n-p | 変数に対して行う\n-f | 計算の関数に対して行う\n-c | 条件の書き方に対して行う\n-A | 部品に別名を付ける\n-R | 部品の別名を消す\n-P =配列 | 機能の一覧を、配列 {v} に入れる（-F と一緒に使う）',
    say: (x) => (!x.args.length ? '読み込んである zsh の部品（モジュール）の一覧を表示する' : x.has('-u') ? `zsh の部品 ${x.join(x.args)} を外す` : x.has('-e') ? `zsh の部品 ${x.join(x.args)} を読み込んであるか調べる` : x.has('-F') && x.args.length > 1 && !x.has('-l', '-L') ? `zsh の部品 ${x.arg(0)} を読み込み、機能 ${x.join(x.args.slice(1))} を使えるようにする` : null),
    does: (x) => (x.args.length && !x.has('-e', '-l', '-L') ? 'shell' : 'read'),
  });
  add('compinit', { ...FUNC, sum: 'zsh の補完（Tab キーで続きを補う機能）を使えるようにする', args: '', opts: '* -d =ファイル:path | 調べた結果を {v} に残し、次からはそれを読む\n* -u | 持ち主や権限の怪しいファイルがあっても、確かめずに使う\n* -i | 持ち主や権限の怪しいファイルを、確かめずに読み飛ばす\n* -C | 新しい補完がないかと、権限を調べずに、残してある結果を使う\n-D | 調べた結果をファイルに残さない', say: (x) => `zsh の補完（Tab キーで続きを補う機能）を使えるようにする${x.has('-d') ? `（調べた結果は ${x.val('-d')} に残す）` : x.has('-D') ? '（調べた結果はファイルに残さない）' : ''}`, does: (x) => (x.has('-D') ? 'shell' : 'change:調べた結果をファイル（.zcompdump）に書き込む') });
  add('compaudit', { ...FUNC, sum: '補完に使うファイルのうち、ほかの人が書き換えられるものを表示する', args: '場所:path*', opts: '', does: 'read' });
  add('bashcompinit', { ...FUNC, sum: 'bash 用に書かれた補完を、zsh でも使えるようにする', args: '', opts: '', does: 'shell' });
  add('compdef', { ...FUNC, sum: 'コマンドの引数を補完するときに使う関数を決める', args: '関数 コマンド*', given: [null, 'コマンド {2} の引数を、関数 {1} で補完するようにする'], opts: '-d | 決めてあるものを消す\n-n | もう決めてあるときは、変えない\n-e | 1 つ目の引数を、関数の名前ではなくコマンドとして読む\n-a | 関数を、はじめて使うときに読み込むようにする\n-p | 名前を * などの形として読み、先に調べる\n-P | 名前を * などの形として読み、最後に調べる\n-k | キーを押したときの動きにする', say: (x) => { const m = /^([^=]+)=(.+)$/.exec(x.rawArg(0) || ''); return x.has('-d') && x.args.length ? `コマンド ${x.join(x.args)} の補完を消す` : m && x.args.length === 1 ? `コマンド ${x.code(m[1])} の引数を、${x.code(m[2])} と同じように補完する` : x.args.length > 2 && !x.has('-k') ? `コマンド ${x.join(x.args.slice(1))} の引数を、関数 ${x.arg(0)} で補完するようにする` : null; }, does: 'shell' });
  add('zstyle', {
    ...SHELL, style: 'posix', sum: 'zsh の補完などの細かい動き方（スタイル）を決める。または、調べる', args: '場面 設定 値*',
    opts: '-e | 値を、使うたびにコマンドとして実行して決める\n-d | 決めた設定を消す\n-L | もう一度使える形で、一覧を表示する\n-s | 設定の値を、文字列として変数に入れる\n-b | 設定の値を、yes か no にして変数に入れる\n-a | 設定の値を、配列に入れる\n-g | 決めてある設定を、配列に入れる\n-t | 設定が有効かを調べる\n-T | 設定が有効か、決まっていないかを調べる\n-m | 設定の値が、形に合うかを調べる',
    say: (x) => {
      const where = x.args.length ? `場面 ${x.arg(0)} の` : '';
      if (x.has('-s', '-b', '-a')) return x.args.length > 2 ? `${where}設定 ${x.arg(1)} の値を、${x.has('-a') ? '配列' : '変数'} ${x.arg(2)} に入れる` : null;
      if (x.has('-t', '-T')) return x.args.length > 1 ? `${where}設定 ${x.arg(1)} が有効かを調べる` : null;
      if (x.has('-d')) return x.args.length ? `${where}設定${x.args.length > 1 ? ` ${x.join(x.args.slice(1))} ` : ''}を消す` : '決めたスタイルをすべて消す';
      if (x.has('-g', '-m')) return null;
      if (!x.args.length || x.has('-L')) return '決めてあるスタイルの一覧を表示する';
      const about = STYLES[x.rawArg(1) || ''];
      return x.args.length > 2 ? `${/^:completion:/.test(x.rawArg(0) || '') ? '補完の' : /^:vcs_info:/.test(x.rawArg(0) || '') ? 'Git などの状態の表示の' : ''}設定 ${x.arg(1)} を ${x.join(x.args.slice(2))} にする${about ? `（${about}）` : ''}` : null;
    },
    does: (x) => (x.args.length && !x.has('-L', '-s', '-b', '-a', '-g', '-t', '-T', '-m') || x.has('-d') ? 'shell' : x.has('-s', '-b', '-a', '-g') ? 'shell' : 'read'),
  });
  // よく決めるスタイル。zshcompsys(1) の説明による
  /** @type {Record<string, string>} */
  const STYLES = { menu: '候補を順に選べるようにするか', 'matcher-list': '候補の合わせ方。大文字と小文字を区別しない、など', 'list-colors': '候補の一覧の色', 'use-cache': '候補を覚えておいて、次から速く出すか', 'cache-path': '覚えておく候補を置く場所', completer: '候補の探し方', format: '候補のまとまりの上に出す見出し', 'group-name': '候補を種類ごとに分けて出すか', verbose: '候補に説明を付けるか', rehash: '新しく入れたコマンドも候補に出すか', 'special-dirs': '. と .. も候補に出すか', enable: '使う対象', formats: '表示の形', actionformats: 'マージの途中などの、表示の形', 'check-for-changes': '変更があるかも調べるか', stagedstr: 'ステージした変更があるときの印', unstagedstr: 'ステージしていない変更があるときの印', 'accept-exact': 'ぴったり合うものがあれば、ほかに候補があってもそれにするか', 'squeeze-slashes': '続けて書いた / を 1 つとして読むか' };
  add('zparseopts', { ...SHELL, style: 'posix', sum: 'スクリプトや関数に渡されたオプションを読んで、配列に入れる', args: 'オプションの形*', opts: '* -D | 読んだオプションを、引数の一覧から取り除く\n* -E | 知らない引数があっても止まらずに、最後まで調べる\n* -F | 知らないオプションがあったら、エラーにする\n-K | オプションが渡されなかった配列は、前の値を残す\n-M | 別の名前のオプションを、同じものとしてまとめる\n* -a =配列 | 入れる先を決めていないオプションを、配列 {v} に入れる\n* -A =配列 | オプションの名前と値を、名前で引く配列 {v} に入れる', dashNames: true, say: (x) => `渡されたオプションを読んで、配列に入れる${x.has('-D') ? '（読んだものは、引数の一覧から取り除く）' : ''}`, does: 'shell' });
  add('add-zsh-hook', { ...FUNC, sum: '決まった時に自動で動く関数を足す。または、外す', args: '時 関数', opts: '* -d | 関数を外す\n-D | 名前が形に合う関数を外す\n-L | 今の一覧を表示する\n-U | 関数を読み込むときに、エイリアスを置き換えない\n-z | 関数を zsh の形式で読み込む\n-k | 関数を ksh の形式で読み込む', say: (x) => { const when = root.ZshText.HOOKS[x.rawArg(0) || '']; return x.has('-L') && x.args.length ? `${when || `${x.arg(0)} のとき`}に自動で動く関数の一覧を表示する` : x.args.length < 2 ? null : x.has('-d', '-D') ? `${when || `${x.arg(0)} のとき`}に動く関数から、${x.arg(1)} を外す` : `${when || `${x.arg(0)} のとき`}に、関数 ${x.arg(1)} が自動で動くようにする`; }, does: (x) => (x.has('-L') ? 'read' : 'shell') });
  add('add-zle-hook-widget', { ...FUNC, sum: '行の編集中の決まった時に、自動で動く編集の操作（ウィジェット）を足す。または、外す', args: '時 操作', opts: '-d | 操作を外す\n-D | 名前が形に合う操作を外す\n-L | 今の一覧を表示する\n-U | 関数を読み込むときに、エイリアスを置き換えない\n-z | 関数を zsh の形式で読み込む\n-k | 関数を ksh の形式で読み込む', does: 'shell' });
  add('vcs_info', { ...FUNC, sum: '今いる場所の Git などの状態（ブランチの名前など）を調べて、変数 vcs_info_msg_0_ などに入れる', args: '', opts: '', does: 'shell' });
  add('colors', { ...FUNC, sum: '色の名前で文字の色を変えられるように、変数 fg や bg などを用意する', args: '', opts: '', does: 'shell' });
  add('promptinit', { ...FUNC, sum: 'プロンプトの見た目を選ぶコマンド prompt を使えるようにする', args: '', opts: '', does: 'shell' });
  add('prompt', { ...FUNC, sum: 'プロンプトの見た目（テーマ）を選ぶ。または、一覧を表示する', args: 'テーマ? 引数*', given: ['プロンプトの見た目を、テーマ {1} にする'], opts: '* -l | 選べるテーマの一覧を表示する\n* -p | テーマの見本を表示する\n-c | 今のテーマを表示する\n-h | テーマの使い方を表示する\n-s | テーマにして、その状態を残す', say: (x) => (x.has('-p') ? `プロンプトのテーマ${x.args.length ? ` ${x.arg(0)} ` : ''}の見本を表示する` : x.has('-h') && x.args.length ? `プロンプトのテーマ ${x.arg(0)} の使い方を表示する` : null), modes: '-l -c', does: (x) => (x.args.length && !x.has('-p', '-h') ? 'shell' : 'read') });
  add('zcompile', { ...SHELL, sum: '関数やスクリプトを、速く読み込める形（.zwc のファイル）にする', args: 'ファイル:path 中に入れるもの:path*',  opts: '-U | エイリアスを置き換えない\n-R | メモリに読み込んで使うファイルにする\n-M | メモリに直接つなげて使うファイルにする\n-c | 今ある関数を入れる\n-a | 自動で読み込む関数を入れる\n-m | 名前を * などの形として読む\n-t | 作ったファイルの中身を調べる\n-z | zsh の形式で読み込むファイルにする\n-k | ksh の形式で読み込むファイルにする', say: (x) => (x.has('-t') && x.args.length ? `${x.arg(0)} の中に入っているものを調べる` : x.args.length === 1 && !x.has('-c', '-a') ? `${x.arg(0)} を、速く読み込める形にして ${x.code(`${x.rawArg(0)}.zwc`)} に書き込む` : x.args.length > 1 ? `${x.has('-c', '-a') ? '関数 ' : ''}${x.join(x.args.slice(1))} を、速く読み込める形にして ${x.arg(0)} にまとめる` : null), does: (x) => (x.has('-t') ? 'read' : 'change:.zwc のファイルを作る') });

  // ---------- 行の編集 ----------

  /** @type {Record<string, string>} */
  const KEYS = { '^M': 'Enter', '^I': 'Tab', '^[': 'Esc', '^?': 'Backspace', '^[[A': '↑', '^[[B': '↓', '^[[C': '→', '^[[D': '←', '^[OA': '↑', '^[OB': '↓', '^[OC': '→', '^[OD': '←', '^[[H': 'Home', '^[[F': 'End', '^[[1~': 'Home', '^[[4~': 'End', '^[[3~': 'Delete', '^[[5~': 'Page Up', '^[[6~': 'Page Down', '^[[Z': 'Shift+Tab', '^[[1;5C': 'Ctrl+→', '^[[1;5D': 'Ctrl+←' };
  // ^X^E や ^[[A のような、キーの書き方
  /** @param {string} v */
  function keyText(v) {
    const t = v.replace(/\\(?:e|E|033|x1b)/g, '^[').replace(/\\C-(.)/g, (_, c) => `^${c.toUpperCase()}`);
    if (Object.prototype.hasOwnProperty.call(KEYS, t)) return KEYS[t];
    if (/^(?:\^[A-Za-z_@\]\\])+$/.test(t)) return (t.match(/\^./g) || []).map((k) => `Ctrl+${k[1].toUpperCase()}`).join('のあとに ');
    if (/^\^\[[^[O]$/.test(t)) return `Alt+${t[2].toUpperCase()}`;
    const m = /^((?:\^[A-Za-z])+)([a-z])$/.exec(t);
    return m ? `${(m[1].match(/\^./g) || []).map((k) => `Ctrl+${k[1].toUpperCase()}`).join('のあとに ')}のあとに ${m[2]}` : '';
  }
  /** @type {Record<string, string>} */
  const WIDGETS = { 'history-incremental-search-backward': '打った文字で、履歴を新しいほうから探す', 'history-incremental-search-forward': '打った文字で、履歴を古いほうから探す', 'history-incremental-pattern-search-backward': '* なども使って、履歴を新しいほうから探す', 'up-line-or-history': '上の行か、1 つ前の履歴に移る', 'down-line-or-history': '下の行か、1 つ後の履歴に移る', 'up-line-or-search': '上の行に移るか、最初の語が同じ履歴を探す', 'down-line-or-search': '下の行に移るか、最初の語が同じ履歴を探す', 'history-beginning-search-backward': 'カーソルまでが同じ、前の履歴を探す', 'history-beginning-search-forward': 'カーソルまでが同じ、後の履歴を探す', 'beginning-of-line': '行の先頭に移る', 'end-of-line': '行の終わりに移る', 'forward-word': '1 語進む', 'backward-word': '1 語戻る', 'kill-word': '後ろの 1 語を消す', 'backward-kill-word': '前の 1 語を消す', 'kill-line': 'カーソルから行の終わりまでを消す', 'backward-kill-line': '行の先頭からカーソルまでを消す', 'kill-whole-line': '行をすべて消す', 'delete-char': 'カーソルの位置の文字を消す', 'backward-delete-char': '前の文字を消す', 'reverse-menu-complete': '1 つ前の候補を選ぶ', 'expand-or-complete': '広げるか、補完する', 'edit-command-line': '入力中の行を、エディターで編集する', 'push-line': '入力中の行をいったん片付けて、次の行のあとで戻す', undo: '直前の編集を取り消す', redo: '取り消した編集をやり直す', yank: '消した文字を貼り付ける', 'clear-screen': '画面を消す', 'accept-line': '行を実行する', 'autosuggest-accept': '薄く出ている候補を入れる', 'magic-space': '履歴の書き方を広げて、空白を入れる' };
  add('bindkey', {
    ...SHELL, sum: 'キーを押したときの動きを決める。または、一覧を表示する', args: 'キー 動き*', dashNames: true,
    opts: '* -e | emacs の操作で行を編集する\n* -v | vi の操作で行を編集する\n-a | vi のコマンドモードのキーに対して行う\n* -M =種類 | キーの割り当て {v} に対して行う\n* -s | 動きの代わりに、打ったことにする文字を書く\n* -r | キーの動きを外す\n-L | もう一度使える形で表示する\n-l | キーの割り当ての種類の一覧を表示する\n-d | 初期状態に戻す\n-D | 割り当ての種類を消す\n-A | 割り当ての種類に、別の名前を付ける\n-N | 新しい割り当ての種類を作る\n-m | Alt キーの動きを足す\n-p | キーの始まりが同じものに対して行う\n-R | キーを、2 つの文字の間の範囲として読む',
    each: (v, show, k) => (k === 0 ? keyText(v) && `${keyText(v)} キー` : WIDGETS[v] || ''),
    say: (x) => {
      const key = x.args.length ? `${keyText(x.rawArg(0) || '') || x.arg(0)} キー` : '';
      const mode = x.has('-e') ? 'emacs の操作で行を編集する' : x.has('-v') ? 'vi の操作で行を編集する' : '';
      if (x.has('-l')) return 'キーの割り当ての種類の一覧を表示する';
      if (x.has('-d')) return 'キーの動きを、すべて初期状態に戻す';
      if (x.has('-D', '-A', '-N', '-m')) return null;
      if (!x.args.length) return mode || 'キーを押したときの動きの一覧を表示する';
      if (x.has('-r')) return `${key}の動きを外す`;
      if (x.args.length < 2) return `${key}を押したときの動きを表示する`;
      const does = WIDGETS[x.rawArg(1) || ''];
      return `${key}を押したら、${x.has('-s') ? `${x.arg(1)} と打ったことにする` : does ? `${does}ようにする（${x.arg(1)}）` : `${x.arg(1)} が動くようにする`}`;
    },
    does: (x) => (x.has('-l') || x.args.length < 2 && !(x.args.length && x.has('-r')) && !x.has('-e', '-v', '-d', '-D', '-A', '-N', '-m') ? 'read' : 'shell'),
  });
  add('zle', {
    ...SHELL, style: 'posix', sum: '行を編集する操作（ウィジェット）を作る。または、動かす', args: '操作 引数*', given: ['行を編集する操作 {1} を動かす'],
    opts: '* -N | 関数を、行を編集する操作として登録する\n-l | 登録した操作の一覧を表示する\n-D | 登録した操作を消す\n-A | 操作に、別の名前を付ける\n-C | 補完をする操作を登録する\n-R | 入力の行を描き直す\n-M | 入力の行の下に、文を出す\n-U | 打ったことにする文字を入れる\n-K | キーの割り当ての種類を選ぶ\n-F | ファイルディスクリプターから読めるようになったら、関数を動かす\n-I | 出力のために、入力の行の表示をいったん消す\n-L | もう一度使える形で表示する\n-a | はじめからある操作も含める\n-c | 下に出した一覧を消す\n-w | 関数ではなく、操作を動かす',
    say: (x) => { const [a, b] = [x.arg(0), x.arg(1)]; return x.has('-N') && a ? `関数 ${b || a} を、行を編集する操作（ウィジェット）${b ? `${a} ` : ''}として登録する` : x.has('-l') ? '行を編集する操作（ウィジェット）の一覧を表示する' : x.has('-D') && a ? `行を編集する操作 ${x.join(x.args)} を消す` : x.has('-A') && b ? `行を編集する操作 ${a} に、${b} という名前も付ける` : x.has('-M') && a ? `入力の行の下に、${a} と出す` : x.has('-U') && a ? `${a} と打ったことにする` : x.has('-R') ? '入力の行を描き直す' : x.has('-I') ? '入力の行の表示をいったん消して、出力できるようにする' : x.rawArg(0) === 'reset-prompt' ? 'プロンプトを描き直す' : x.args.length === 1 && WIDGETS[x.rawArg(0) || ''] ? `${WIDGETS[x.rawArg(0) || '']}（行を編集する操作 ${a}）` : x.args.length ? null : '行の編集中かを調べる'; },
    does: (x) => (x.has('-l') || !x.args.length ? 'read' : 'shell'),
  });
  add('vared', { ...SHELL, sum: '変数の値を、画面で編集する', args: '変数', given: ['変数 {1} の値を、画面で編集する'], opts: '* -p =文 | 左に {v} と表示する\n* -c | 変数がなければ作る\n-r =文 | 右に {v} と表示する\n-a | 配列にする\n-A | 名前で引く配列にする\n-h | 履歴も使えるようにする\n-e | 空のときに Ctrl+D で終われるようにする\n-g | 変数を作ったことの警告を出さない\n-t =端末 | 端末 {v} を使う\n-M =種類 | キーの割り当て {v} を使う\n-m =種類 | vi のコマンドモードに、キーの割り当て {v} を使う\n-i =操作 | 始めるときに、操作 {v} を動かす\n-f =操作 | 終わるときに、操作 {v} を動かす', does: 'shell' });

  // ---------- 表示と確認 ----------

  add('print', {
    ...SHELL, sum: '文字を表示する（echo より、並べ方などを細かく決められる）', args: '文字*', given: ['{*} と表示する'], dashIs: '-',
    opts: '* -l | 1 行に 1 つずつ表示する\n* -r | \\n などを読み替えずに、そのまま表示する\n* -n | 終わりに改行を付けない\n* -P | プロンプトの書き方（%F{red} や %n など）を置き換えて表示する\n* -u =番号:num | ファイルディスクリプター {v} に出す（2 なら標準エラー出力）\n-N | 改行の代わりに、ヌル文字で区切って表示する\n-c | 列をそろえて表示する\n-C =数:num | {v} 列に並べて表示する\n-a | 列に並べるときに、横の順に並べる\n-o | 小さい順に並べ替えて表示する\n-O | 大きい順に並べ替えて表示する\n-i | 並べ替えるときに、大文字と小文字を区別しない\n-m | 1 つ目の引数の形に合うものだけを表示する\n-D | ホームディレクトリなどを ~ の形に縮めて表示する\n-s | 表示せずに、履歴に残す\n-S | 表示せずに、1 つの引数をコマンドとして履歴に残す\n-z | 表示せずに、次の入力の行に入れる\n-p | 裏で動かしているコプロセスに渡す\n-R | BSD の echo と同じように表示する\n-b | bindkey のキーの書き方を読み替える\n-f =形 | printf の形 {v} に合わせて表示する\n-v =変数 | 表示せずに、変数 {v} に入れる\n-x =幅:num | 行の先頭のタブを、{v} 文字ごとの空白にする\n-X =幅:num | すべてのタブを、{v} 文字ごとの空白にする\n- | これ以降は、- で始まるものも文字として扱う',
    say: (x) => {
      if (!x.args.length) return x.has('-v') ? `変数 ${x.val('-v')} を空にする` : x.has('-n') ? null : '空の行を表示する';
      const said = x.args.length === 1 && x.said(0);
      const what = said || (x.has('-l', '-o', '-O', '-c', '-C', '-N') ? x.join(x.args) : x.args.join(' '));
      const lines = x.has('-l') ? '1 行に 1 つずつ' : x.has('-c', '-C') ? '列をそろえて' : x.has('-N') ? 'ヌル文字で区切って' : '';
      const how = [x.has('-P') && 'プロンプトの書き方を置き換えて', x.has('-o') && '小さい順に', x.has('-O') && '大きい順に', lines].filter(Boolean).join('、');
      if (x.has('-z')) return `${what} を、次の入力の行に入れる`;
      if (x.has('-s', '-S')) return `${what} を、実行せずに履歴に残す`;
      if (x.has('-v')) return `${what} を、変数 ${x.val('-v')} に入れる`;
      return `${what} ${said || how ? 'を' : 'と'}${how ? `、${how}` : ''}${x.raw('-u') === '2' ? '標準エラー出力に出す' : '表示する'}`;
    },
    does: (x) => (x.has('-v') || x.args.length && x.has('-z', '-s', '-S') ? 'shell' : 'read'),
  });
  add('whence', { ...SHELL, sum: '名前を打ったときに、何が動くか（コマンド、エイリアス、関数など）を調べる', args: '名前+', given: ['{*} を打ったときに、何が動くかを調べる'], opts: '* -v | 種類を文で表示する\n* -w | 種類を 1 語で表示する\n* -a | 合うものをすべて表示する\n* -p | エイリアスや関数があっても、ファイルの場所を探す\n-c | csh の形で表示する\n-f | 関数なら、中身も表示する\n-m | 引数を * などの形として読む\n-s | リンクなら、リンク先の場所も表示する\n-S | リンクを、途中の場所もすべて表示する\n-x =数:num | 関数の字下げを、空白 {v} 個にして表示する', does: 'read' });
  add('where', { ...SHELL, sum: '同じ名前のコマンド、エイリアス、関数を、すべて表示する', args: '名前+', given: ['{*} という名前のコマンド、エイリアス、関数を、すべて表示する'], opts: '-w | 種類を 1 語で表示する\n-p | ファイルの場所だけを探す\n-m | 引数を * などの形として読む\n-s | リンクなら、リンク先の場所も表示する\n-S | リンクを、途中の場所もすべて表示する\n-x =数:num | 関数の字下げを、空白 {v} 個にして表示する', does: 'read' });
  add('strftime', { ...SHELL, sum: '日時を、決めた形で表示する', args: '形 秒数? ナノ秒?', given: ['今の日時を、{1} の形で表示する', '1970 年からの秒数 {2} を、{1} の形の日時で表示する'], opts: '* -s =変数 | 表示せずに、変数 {v} に入れる\n* -r | 逆に、日時の文字を 1970 年からの秒数にする\n-n | 終わりに改行を付けない\n-q | エラーを表示しない', say: (x) => { const to = x.has('-s') ? `にして、変数 ${x.val('-s')} に入れる` : 'で表示する'; return x.has('-r') && x.args.length > 1 ? `${x.arg(0)} の形の日時 ${x.arg(1)} を、1970 年からの秒数${to}` : x.has('-s') && x.args.length ? `${x.args.length > 1 ? `1970 年からの秒数 ${x.arg(1)}` : '今の日時'} を、${x.arg(0)} の形${to}` : null; }, does: (x) => (x.has('-s') ? 'shell' : 'read') });

  // ---------- 変数 ----------

  // 変数を作る文。bash の local の文から、始まりだけを替える
  /** @param {any} x @param {string} what */
  const makes = (x, what) => (x.args.length ? get('local').say(x).replace(/^関数の中だけで使う(?:、名前で引く配列|配列|整数の変数|変数)/, what) : null);
  const NUMBER = '-g | 関数の中でも、全体で使える変数にする\n-x | 環境変数にする\n-r | あとから変えられないようにする\n-l | 使うときに小文字にする\n-u | 使うときに大文字にする\n-H | 一覧で、値を表示しない\n-h | 特別な変数と同じ名前でも、普通の変数にする\n-t | 印を付ける\n-p | もう一度使える形で表示する\n-L | 左にそろえる\n-R | 右にそろえる\n-Z | 足りない桁を 0 で埋める';
  add('integer', { ...SHELL, sum: '整数を入れる変数を作る', args: '変数か変数=値:assign*', say: (x) => makes(x, '整数の変数'), opts: `-i | 整数にする（書かなくても同じ）\n${NUMBER}`, does: 'shell' });
  add('float', { ...SHELL, sum: '小数を入れる変数を作る', args: '変数か変数=値:assign*', say: (x) => makes(x, '小数の変数'), opts: `-F | 1.5 のような形で表示する\n-E | 1.5e+00 のような形で表示する\n${NUMBER}`, does: 'shell' });
  add('private', { ...SHELL, sum: '関数の中だけで使い、そこから呼んだ関数からも見えない変数を作る', args: '変数か変数=値:assign*', say: (x) => { const t = makes(x, `この関数だけで使う${x.has('-A') ? '、名前で引く配列' : x.has('-a') ? '配列' : '変数'}`); return t && `${t}（呼んだ関数からも見えない）`; }, opts: `-a | 番号で引く配列にする\n-A | 名前で引く配列（連想配列）にする\n-i | 整数にする\n-F | 小数にする\n-E | 小数にして、1.5e+00 のような形で表示する\n-U | 重複を除く\n${NUMBER}`, does: 'shell' });

  // ---------- コマンドの前に書くもの、そのほか ----------

  add('noglob', { ...SHELL, style: 'posix', nest: 0, sum: '* や ? を、ファイル名に広げずに、コマンドを実行する', args: '実行するコマンド:cmd', opts: '', say: () => '引数の * や ? を、ファイル名に広げずにそのまま渡して、次のコマンドを実行する', does: 'inner' });
  add('nocorrect', { ...SHELL, style: 'posix', nest: 0, sum: '打ち間違いを直すか聞かずに、コマンドを実行する', args: '実行するコマンド:cmd', opts: '', say: () => '打ち間違いを直すか聞かずに、次のコマンドを実行する', does: 'inner' });
  add('rehash', { ...SHELL, sum: '覚えているコマンドの場所を忘れて、探し直す（新しく入れたコマンドを使えるようにする）', args: '', opts: '-f | すぐにすべて調べ直す\n-d | コマンドではなく、名前を付けたディレクトリに対して行う', does: 'shell' });
  add('unhash', { ...SHELL, sum: '覚えているコマンドの場所や、エイリアス、関数を消す', args: '名前+', opts: '* -a | エイリアスを消す\n* -f | 関数を消す\n-s | 拡張子に付けたエイリアスを消す\n-d | ディレクトリに付けた名前を消す\n-m | 引数を * などの形として読む', say: (x) => (x.args.length ? `${x.has('-a', '-s') ? 'エイリアス' : x.has('-f') ? '関数' : x.has('-d') ? 'ディレクトリに付けた名前' : '覚えているコマンドの場所'} ${x.join(x.args)} を消す` : null), does: 'shell' });
  add('disable', { ...SHELL, sum: '組み込みコマンドなどを、使えないようにする（enable で戻る）', args: '名前*', opts: '* -a | エイリアスに対して行う\n* -f | 関数に対して行う\n* -r | if などの、シェルの構文の言葉に対して行う\n-s | 拡張子に付けたエイリアスに対して行う\n-p | * などの、形の記号に対して行う\n-m | 引数を * などの形として読む', say: (x) => { const what = x.has('-a', '-s') ? 'エイリアス' : x.has('-f') ? '関数' : x.has('-r') ? 'シェルの構文の言葉' : x.has('-p') ? '形の記号' : '組み込みコマンド'; return x.args.length ? `${what} ${x.join(x.args)} を使えないようにする` : `使えないようにしてある${what}の一覧を表示する`; }, does: (x) => (x.args.length ? 'shell' : 'read') });
  add('limit', { ...SHELL, sum: 'このシェルから動かすコマンドが使える量の上限を表示する。または、変える', args: '種類? 上限?', given: ['{1} の上限を表示する', '{1} の上限を {2} にする'], opts: '-h | いちばん上の上限（ハードリミット）に対して行う\n-s | 今のシェルに対しても行う', does: (x) => (x.args.length > 1 || x.has('-s') ? 'shell' : 'read') });
  add('unlimit', { ...SHELL, sum: 'このシェルから動かすコマンドが使える量の上限を、いちばん上まで上げる', args: '種類*', given: ['{*} の上限を、いちばん上まで上げる'], opts: '-h | いちばん上の上限（ハードリミット）をなくす\n-s | 今のシェルに対しても行う', does: 'shell' });
  add('sched', { ...SHELL, style: 'posix', sum: 'シェルを開いている間の決めた時刻に、コマンドを実行する（引数がないと、予定の一覧を表示する）', args: '時刻? コマンド:raw*', opts: '-o | 入力の行を消してから実行し、あとで描き直す', say: (x) => { const t = x.rawArg(0) || ''; const after = /^\+(\d+)(?::(\d\d))?(?::(\d\d))?$/.exec(t); const when = after ? (after[2] ? `${[[after[1], '時間'], [after[2], '分'], [after[3], '秒']].filter(([v]) => Number(v)).map(([v, unit]) => `${Number(v)} ${unit}`).join(' ')}後` : `${after[1]} 秒後`) : x.arg(0); return /^-\d+$/.test(t) ? `${x.code(t.slice(1))} 番の予定を取り消す` : x.args.length > 1 ? `${when}に、${x.words(x.args.slice(1))} を実行する（このシェルを開いている間だけ）` : null; }, does: (x) => (x.args.length ? 'maybe:決めた時刻に動かすコマンドで決まる' : 'read'), dashOperand: /^-\d+$/ });
  add('ttyctl', { ...SHELL, sum: '端末の設定を、ほかのコマンドに変えられないようにする', args: '', opts: '* -f | 変えられないようにする\n* -u | 変えられるようにする', say: (x) => (x.has('-f') ? '端末の設定を、ほかのコマンドに変えられないようにする' : x.has('-u') ? '端末の設定を、ほかのコマンドが変えられるようにする' : '端末の設定が、変えられないようになっているかを表示する'), does: (x) => (x.has('-f', '-u') ? 'shell' : 'read') });
  add('chdir', { ...get('cd'), zsh: true, noman: true, does: 'shell' });
  add('bye', { ...SHELL, sum: 'シェルを終わらせる（exit と同じ）', given: ['終了コード {1} で、シェルを終える'], args: '終了コード?', opts: '', does: 'shell' });
  add('getln', { ...SHELL, sum: '積んである入力（print -z などで入れたもの）から 1 つ取り出して、変数に入れる', args: '変数+', given: ['積んである入力から 1 つ取り出して、変数 {1} に入れる'], opts: '-A | 配列に入れる\n-e | 変数に入れずに、表示する\n-E | 変数に入れて、表示もする', does: 'shell' });
  add('pushln', { ...SHELL, sum: '次の入力の行に入れる文字を積む', args: '文字*', given: ['{*} を、次の入力の行に入れる'], opts: '', does: 'shell' });
  add('zselect', { ...SHELL, sum: '読み書きできるようになるのを待つ。または、短い時間だけ待つ', args: '番号*', opts: '* -t =時間:num | 100 分の {v} 秒まで待つ\n-r | 読めるようになるのを待つ\n-w | 書き込めるようになるのを待つ\n-e | 特別な状態になるのを待つ\n-a =配列 | 結果を配列 {v} に入れる\n-A =配列 | 結果を、名前で引く配列 {v} に入れる', say: (x) => (!x.args.length && /^\d+$/.test(x.raw('-t')) ? `${Number(x.raw('-t')) / 100} 秒待つ` : null), does: 'read' });

  // ---------- autoload で読み込んで使う、ファイルの操作 ----------

  const PATTERN = '* -n | 実際にはせずに、することを表示する\n* -v | 動かすコマンドを表示しながら行う\n* -i | 1 つずつ、行うか聞く\n* -f | 同じ名前のファイルがあっても、上書きする\n* -w | 元の名前の * などを、( ) で囲んだものとして扱う\n* -W | -w に加えて、新しい名前の * なども、順に $1、$2 と同じに扱う\n-s | シンボリックリンクにする（-L のとき）\n-Q | *(.) のような、ファイルの条件も使えるようにする\n-q | ファイルの条件を使わない（書かなくても同じ）\n-C | cp を使ってコピーする\n-L | ln を使ってリンクを作る\n-M | mv を使って名前を変える\n-p =コマンド:prog | cp や mv の代わりに、{v} を使う\n-P =コマンド:prog | -- の書き方を使えないコマンド {v} を使う\n-o =オプション | cp や mv に、オプション {v} を渡す';
  /** @param {string} verb */
  const byPattern = (verb) => (/** @type {any} */ x) => {
    if (x.args.length !== 2) return null;
    const how = x.has('-C') ? 'コピーする' : x.has('-L') ? 'リンクを作る' : verb;
    const to = `${x.arg(1)} の形の名前${how === '変える' ? 'に' : how === 'コピーする' ? 'で' : 'で、'}${how}`;
    const plain = `名前が ${x.arg(0)} に合うファイルを、まとめて${to}`.replace('ファイルを、まとめて', how === 'リンクを作る' ? 'ファイルに、まとめて' : 'ファイルを、まとめて');
    return x.has('-n') ? `実際にはせずに、${plain}ときの動きを表示する` : `${plain}${/\$\d/.test(x.rawArg(1) || '') ? `（${x.code('$1')} は、( ) の 1 つ目に合った部分）` : ''}`;
  };
  add('zmv', { ...FUNC, sum: '形に合うファイルの名前を、まとめて変える', args: '元の名前の形 新しい名前の形', opts: PATTERN, say: byPattern('変える'), does: (x) => (x.has('-n') ? 'read' : 'change:形に合うファイルの名前を変える') });
  add('zcp', { ...FUNC, sum: '形に合うファイルを、まとめて別の名前でコピーする', args: '元の名前の形 新しい名前の形', opts: PATTERN, say: byPattern('コピーする'), does: (x) => (x.has('-n') ? 'read' : 'change:形に合うファイルをコピーする') });
  add('zln', { ...FUNC, sum: '形に合うファイルに、まとめて別の名前のリンクを作る', args: '元の名前の形 新しい名前の形', opts: PATTERN, say: byPattern('リンクを作る'), does: (x) => (x.has('-n') ? 'read' : 'change:形に合うファイルのリンクを作る') });
  add('zargs', { ...FUNC, style: 'posix', sum: '引数の並びを分けて、コマンドに渡して実行する（xargs と似ているが、-- の間に書いた引数を使う）', args: '渡すもの:raw*', opts: '* -n =数:num | 1 回に渡す引数を {v} 個までにする\n* -P =数:num | {v} 個まで同時に動かす\n* -p | 1 回ごとに、実行するか聞く\n* -t | 動かすコマンドを表示しながら行う\n-r | 渡すものがなければ、実行しない\n-l | 1 行分ずつ渡す\n-i | 渡すものを、{} の所に入れる\n-I =印 | 渡すものを、{v} の所に入れる\n-s =文字数:num | 1 回のコマンドの長さを {v} 文字までにする\n-x | 長すぎるときは終わる', does: 'maybe:中で動かすコマンドで決まる' });

  // ---------- zsh ではオプションの違うもの ----------

  const VAR_OPTS = '-U | 重複を除く（配列の、同じ要素の 2 つ目からを捨てる）\n-T | 文字列の変数と配列を、同じ中身としてつなげる（PATH と path のように）\n-F | 小数にする\n-E | 小数にして、1.5e+00 のような形で表示する\n-L | 左にそろえる\n-R | 右にそろえる\n-Z | 足りない桁を 0 で埋める\n-H | 一覧で、値を表示しない\n-h | 特別な変数と同じ名前でも、普通の変数にする\n-t | 印を付ける\n-m | 引数を * などの形として読む';
  for (const name of ['typeset', 'local', 'export', 'readonly']) {
    const spec = get(name);
    const base = 'a | 番号で引く配列にする/A | 名前で引く配列（連想配列）にする/i | 整数にする/r | あとから変えられないようにする/x | 環境変数にする/g | 関数の中でも、全体で使える変数にする/l | 使うときに小文字にする/u | 使うときに大文字にする/p | もう一度使える形で表示する/f | 変数ではなく、関数に対して行う'.split('/').map((t) => `-${t}`).join('\n');
    addZsh(name === 'typeset' ? 'typeset declare' : name, {
      ...spec, opts: `${base}\n${VAR_OPTS}`, does: (x) => (x.args.length && !x.has('-p', '-f', '-m') ? 'shell' : 'read'),
      say: (x) => (x.has('-U') && x.args.length ? `${x.has('-g') ? 'どこからでも使える' : ''}変数 ${x.join(x.args)} を、重複を除く配列にする` : x.has('-T') && x.args.length > 1 ? `変数 ${x.arg(0)} と配列 ${x.arg(1)} を、同じ中身としてつなげる` : spec.say ? spec.say(x) : null),
    });
  }
  addZsh('read', {
    ...get('read'), args: '変数*', opts: '* -r | \\ を、特別な意味のない文字として読む\n* -q | y か n の 1 文字だけを読む（y なら成功、ほかは失敗）\n* -k [=文字数:num] | Enter を待たずに、決めた数の文字（書かなければ 1 文字）を読む\n* -s | 打った文字を画面に出さない（パスワードなど）\n* -t [=秒数:num] | 決めた秒数だけ待っても入力がなければ、失敗とする\n* -A | 語ごとに分けて、配列に入れる\n-d =区切り | 改行の代わりに、{v} まで読む\n-u =番号:num | ファイルディスクリプター {v} から読む\n-p | 裏で動かしているコプロセスから読む\n-e | 変数に入れずに、表示する\n-E | 変数に入れて、表示もする\n-z | 積んである入力から読む\n-c | 補完の関数の中で、今のコマンドの語を読む\n-l | 補完の関数の中で、今の行を読む\n-n | -c や -l と一緒に使い、カーソルの位置を読む', each: (v, show) => { const m = /^([^?]*)\?([^]*)$/.exec(v); return m ? `読んだものを入れる変数 ${show(m[1] || 'REPLY')}。先に ${show(m[2])} と表示する` : ''; }, shortOptional: ['-k', '-t'], valueNextNum: ['-k', '-t'],
    say: (x) => {
      const [name, ask] = (() => { const m = /^([^?]*)\?([^]*)$/.exec(x.rawArg(0) || ''); return m ? [m[1], m[2]] : ['', '']; })();
      const vars = [...(ask ? (name ? [x.code(name)] : []) : x.args.slice(0, 1)), ...x.args.slice(1)];
      const to = `${x.has('-A') ? '配列' : '変数'} ${vars.length ? x.join(vars) : x.code(x.has('-A') ? 'reply' : 'REPLY')}`;
      const from = x.from ? `${x.from} から ` : x.here ? `文字 ${x.here} を ` : x.stdin ? '受け取ったものから ' : '';
      const how = `${ask ? `${x.code(ask)} と表示し、` : ''}${x.has('-s') ? `打った文字を画面に出さずに${x.has('-q', '-k') ? '、' : ''}` : ''}`;
      if (x.has('-q')) return `${how}y か n の 1 文字を読む（y なら成功、ほかは失敗）${vars.length ? `。結果は ${to} に入れる` : ''}`;
      if (x.has('-k')) return `${how}${from}Enter を待たずに ${x.raw('-k') || 1} 文字読んで、${to} に入れる`;
      return `${how}${from}${x.has('-d') ? `${x.raw('-d') === '' ? 'ヌル文字' : x.val('-d')} まで` : `${x.has('-s') && !from ? ' ' : ''}1 行`}読んで、${to} に入れる`;
    },
  });
  addZsh('alias', {
    ...get('alias'), opts: '* -g | 行のどこに書いても置き換わる別名にする\n* -s | 拡張子に、開くコマンドを決める\n-r | 普通の別名だけに絞る\n-L | もう一度使える形で表示する\n-m | 引数を * などの形として読む',
    say: (x) => {
      const m = x.texts.length === 1 && !x.texts[0].dynamic && /^([^=]+)=([^]*)$/.exec(x.texts[0].value);
      if (m && x.has('-g')) return `${x.code(m[1])} と書くと、行のどこでも ${x.code(m[2])} に置き換わるようにする`;
      if (x.has('-g') && x.texts.length > 1) return `${x.join(x.args)} という、行のどこに書いても置き換わる別名を付ける`;
      if (x.has('-s') && m) return `${x.code(`.${m[1]}`)} で終わるファイルの名前だけを打ったら、${x.code(m[2])} で開くようにする`;
      // alias -s {jpg,png}=open のように、いくつかの拡張子をまとめて決めたもの
      const each = x.has('-s') && x.texts.length > 1 ? x.texts.map((/** @type {ShellWord} */ w) => (w.dynamic ? null : /^([^=]+)=([^]+)$/.exec(w.value))) : [];
      if (each.length && each.every((e) => e && e[2] === each[0][2])) return `${x.join(each.map((e) => x.code(`.${e[1]}`)))} で終わるファイルの名前だけを打ったら、${x.code(each[0][2])} で開くようにする`;
      const base = get('alias').say;
      return base ? base(x) : null;
    },
  });
  addZsh('hash', { ...get('hash'), opts: '* -d | コマンドではなく、名前を付けたディレクトリ（~名前 で使えるもの）に対して行う\n* -r | 覚えている場所をすべて忘れる\n-f | すぐにすべて調べ直す\n-L | もう一度使える形で表示する\n-m | 引数を * などの形として読む\n-v | 足したものを表示する', args: '名前=場所:assign*', say: (x) => { const m = x.texts.length === 1 && /^([^=]+)=([^]+)$/.exec(x.texts[0].text); return x.has('-d') ? (m ? `ディレクトリ ${x.code(m[2])} を、${x.code(`~${m[1]}`)} という名前で使えるようにする` : !x.args.length && !x.has('-r') ? '名前を付けたディレクトリの一覧を表示する' : null) : x.has('-r') ? '覚えているコマンドの場所を、すべて忘れる' : !x.args.length ? '覚えているコマンドの場所の一覧を表示する' : m ? `${x.code(m[1])} と打つと ${x.code(m[2])} が動くように、シェルに覚えさせる` : null; } });
  addZsh('which', { ...get('which'), sum: '名前を打ったときに、何が動くか（場所、エイリアス、関数の中身など）を表示する', given: ['{*} を打ったときに、何が動くかを表示する'], opts: '* -a | 合うものをすべて表示する\n-w | 種類を 1 語で表示する\n-p | エイリアスや関数があっても、ファイルの場所を探す\n-m | 引数を * などの形として読む\n-s | リンクなら、リンク先の場所も表示する\n-S | リンクを、途中の場所もすべて表示する\n-x =数:num | 関数の字下げを、空白 {v} 個にして表示する' });
  addZsh('fc', { ...get('fc'), opts: `* -l | 実行せずに、一覧を表示する\n* -e =エディター | エディターに {v} を使う（- で開かない）\n-s | エディターを開かずに、すぐに実行し直す\n-n | 一覧に番号を付けない\n-r | 新しい順に並べる\n-i | 打った日時も 2026-01-31 10:20 の形で表示する\n-d | 打った時刻も表示する\n-f | 打った日時も 1/31/2026 10:20 の形で表示する\n-E | 打った日時も 31.1.2026 10:20 の形で表示する\n-D | かかった時間も表示する\n-t =形 | 打った日時も {v} の形で表示する\n-m =形 | {v} に合うものだけに絞る\n-L | このシェルで打ったものだけに絞る\n-W | 履歴を、ファイルに書き込む\n-R | 履歴を、ファイルから読み込む\n-A | 履歴を、ファイルに書き足す\n-I | まだ書き込んでいないもの（読むときは、新しいもの）だけに絞る\n-p | 履歴を、別のものに切り替える\n-P | 切り替えた履歴を、元に戻す`,
    say: (x) => (x.has('-W', '-A', '-R') ? `履歴を、${x.args.length ? x.arg(0) : `既定のファイル（変数 ${x.code('$HISTFILE')}）`} ${x.has('-R') ? 'から読み込む' : x.has('-A') ? 'に書き足す' : 'に書き込む'}`.replace('） ', '）') : x.has('-p') ? '履歴を、いったん別のものに切り替える' : x.has('-P') ? '切り替えた履歴を、元に戻す' : get('fc').say(x)),
    does: (x) => (x.has('-W', '-A') ? 'change:履歴のファイルに書き込む' : x.has('-R', '-p', '-P') ? 'shell' : x.has('-l') ? 'read' : 'maybe:実行し直すコマンドで決まる') });
  const TIMES = '* -i | 打った日時も 2026-01-31 10:20 の形で表示する\n-d | 打った時刻も表示する\n-f | 打った日時も 1/31/2026 10:20 の形で表示する\n-E | 打った日時も 31.1.2026 10:20 の形で表示する\n-D | かかった時間も表示する\n-t =形 | 打った日時も {v} の形で表示する\n-n | 番号を付けない\n-r | 新しい順に並べる\n-m =形 | {v} に合うものだけに絞る\n-L | このシェルで打ったものだけに絞る';
  addZsh('history', { ...get('history'), modes: '', args: '始まり? 終わり?', opts: TIMES, dashOperand: /^-\d+$/, given: null, say: (x) => { const [a, b] = [x.rawArg(0), x.rawArg(1)]; return a === '1' && !b || a === '0' && !b ? 'これまでに打ったコマンドを最初からすべて表示する' : a && /^-\d+$/.test(a) && !b ? `これまでに打ったコマンドの最後の ${a.slice(1)} 件を表示する` : !a ? '最近打ったコマンド（16 件）を表示する' : null; }, does: 'read' });
  addZsh('cd', { ...get('cd'), fail: undefined, args: '移る先:path? 置き換える文字?', dashOperand: /^-\d*$/, opts: '-q | 移ったときに自動で動く関数を、動かさない\n-s | リンクを含む場所には移らない\n-L | シンボリックリンクを名前のとおりに扱う\n-P | シンボリックリンクの先の、本当の場所に移る', say: (x) => { const m = /^([-+])(\d+)$/.exec(x.rawArg(0) || ''); return x.args.length === 2 ? `今いる場所の名前の ${x.arg(0)} を ${x.arg(1)} に変えた場所に移る` : m ? `覚えてある場所の、${m[1] === '-' ? '後ろ' : '前'}から ${m[2]} 番目（0 から数える）に移る` : get('cd').say(x); } });
})(typeof window !== 'undefined' ? window : globalThis);
