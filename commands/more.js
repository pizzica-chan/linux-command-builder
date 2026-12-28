/* コマンドの辞書: ディスクの復旧、起動とファームウェア、AppArmor、証明書、開発の道具など。書き方は base.js */
(function (root) {
  'use strict';
  const { add } = root.CommandDict;
  const when = (/** @type {(x: any) => boolean} */ f) => (/** @type {any} */ x) => (f(x) ? 'change' : 'read');

  // 引数の、書いたままの値。説明（say）と判定（does）の、どちらの x でも使える
  const raws = (/** @type {any} */ x) => (x.rawArg ? x.args.map((/** @type {any} */ _, /** @type {number} */ k) => x.rawArg(k) || '') : x.args);

  // ---------- 無線と電源、ファームウェア ----------

  const RADIO = '番号や種類';
  const RF = (/** @type {string} */ v) => ({ all: 'すべての無線', wifi: 'Wi-Fi', wlan: 'Wi-Fi', bluetooth: 'Bluetooth', wwan: '携帯電話の回線', nfc: 'NFC' }[/** @type {'all'} */ (v)]);
  add('rfkill', { cat: 'net', sum: '無線（Wi-Fi や Bluetooth）を、使えるか止めてあるかを表示する。または、切り替える', args: '', does: 'read', opts: '* -o --output =項目 | 一覧に出す項目を {v} にする\n-J --json | JSON で表示する\n-n --noheadings | 見出しを付けない\n-r --raw | 列をそろえずに表示する\n--output-all | すべての項目を表示する', subs: {
    list: { sum: '無線の機器の一覧と、止めてあるかを表示する', args: `${RADIO}*`, does: 'read' },
    block: { sum: '無線を止める', args: `${RADIO}+`, does: 'change', say: (/** @type {any} */ x) => (x.args.length ? `${RF(x.rawArg(0)) || `無線 ${x.join(x.args)} `}を止める` : null) },
    unblock: { sum: '止めてある無線を、また使えるようにする', args: `${RADIO}+`, does: 'change', say: (/** @type {any} */ x) => (x.args.length ? `止めてある${RF(x.rawArg(0)) || `無線 ${x.join(x.args)} `}を、また使えるようにする` : null) },
    event: { sum: '無線の状態が変わるたびに表示する', args: '', does: 'read' },
  } });
  add('ipmitool', { cat: 'process', style: 'posix', noman: true, sum: 'マシンの管理用の部品（BMC）につないで、電源や温度などを調べたり、操作したりする', args: '操作+', opts: '* -H =相手:host | {v} につなぐ（書かなければ、このマシン）\n* -U =ユーザー | ユーザー {v} としてつなぐ\n* -P =パスワード | パスワードを {v} にする（ほかの人に見られることがある）\n* -I =方式 | つなぎ方を {v} にする（lanplus など）\n-E | パスワードを環境変数 IPMI_PASSWORD から取る\n-f =ファイル:path | パスワードを {v} から読む\n-a | パスワードを聞く\n-L =権限 | 使う権限を {v} までにする\n-v | 詳しく表示する\n-c | カンマ区切りで表示する',
    does: (/** @type {any} */ x) => (/^(?:(?:chassis )?(?:power )?status|(?:sdr|sensor|fru|sel|user|session)(?: (?:e?list|info|print|get|elist).*)?|(?:mc|bmc) info|lan print.*)$/.test(raws(x).join(' ')) ? 'read' : 'change'),
    say: (/** @type {any} */ x) => {
      const a = raws(x).join(' ').replace(/^chassis power/, 'power');
      const to = x.has('-H') ? `${x.val('-H')} の` : 'マシンの';
      const POWER = { 'power on': '電源を入れる', 'power off': '電源を、すぐに切る', 'power soft': '電源を、OS を終わらせてから切る', 'power cycle': '電源を、いったん切って入れ直す', 'power reset': 'リセットボタンを押したときのように、すぐに起動し直す', 'power status': '電源が入っているかを表示する', 'chassis status': '電源や部品の状態を表示する', 'sel list': '部品が記録した出来事の一覧を表示する', 'sel clear': '部品が記録した出来事を、すべて消す', 'mc info': '管理用の部品（BMC）の情報を表示する' };
      if (Object.prototype.hasOwnProperty.call(POWER, a)) return `${to}${POWER[/** @type {'power on'} */ (a)]}`;
      if (/^(?:sdr|sensor)(?: list)?$/.test(a)) return `${to}温度や電圧、ファンの速さなどを表示する`;
      if (/^fru(?: print)?$/.test(a)) return `${to}部品の型番や製造番号を表示する`;
      if (/^lan print/.test(a)) return `${to}管理用の部品（BMC）の、ネットワークの設定を表示する`;
      return null;
    } });
  add('fwupdmgr', { cat: 'package', sum: 'マシンや機器のファームウェア（部品に入っているソフト）を調べたり、新しくしたりする', args: '', does: 'read', opts: '* -y --assume-yes | すべての確認に「はい」と答える\n* --force | できないと言われても、無理に進める\n--json | JSON で表示する\n--no-reboot-check | 再起動するかを聞かない\n-v --verbose | 詳しく表示する', subs: {
    'get-devices': { sum: 'ファームウェアを持つ機器の一覧を表示する', args: '機器*', does: 'read' },
    'get-updates get-upgrades': { sum: '新しくできるファームウェアの一覧を表示する', args: '機器*', does: 'read' },
    refresh: { sum: '新しいファームウェアの一覧を取ってくる', args: 'ファイル*', does: 'change' },
    'update upgrade': { sum: 'ファームウェアを、いちばん新しい版にする', args: '機器*', given: ['機器 {*} のファームウェアを、いちばん新しい版にする'], does: 'change' },
    install: { sum: 'ファイルのファームウェアを、機器に入れる', args: 'ファイル:path 機器や版*', given: ['{1} のファームウェアを、機器に入れる', null], does: 'change' },
    downgrade: { sum: 'ファームウェアを、前の版に戻す', args: '機器?', does: 'change' },
    reinstall: { sum: 'ファームウェアの今の版を、入れ直す', args: '機器?', does: 'change' },
    'get-history': { sum: 'ファームウェアを新しくした記録を表示する', args: '', does: 'read' },
    'get-remotes': { sum: 'ファームウェアを取ってくる先の一覧を表示する', args: '', does: 'read' },
    security: { sum: 'ファームウェアの守りが、どのくらい固いかを表示する', args: '', does: 'read' },
  } });
  add('flashrom', { cat: 'disk', modes: '-r -w -E -v -L', sum: 'BIOS などが入っているチップの中身を、読んだり書き換えたりする', args: '', does: when((x) => x.has('-w', '-E', '-r')), opts: '* -p --programmer =道具 | チップの読み書きに {v} を使う（internal なら、このマシンのもの）\n* -r --read =ファイル:path | チップの中身を読んで {v} に保存する\n* -w --write =ファイル:path | チップの中身を {v} で書き換える\n* -E --erase | チップの中身をすべて消す\n-v --verify =ファイル:path | チップの中身が {v} と同じかを確かめる\n-c --chip =名前 | チップの種類を {v} とする\n-l --layout =ファイル:path | どこに何があるかを {v} から読む\n-i --image =場所 | {v} の所だけを読み書きする\n-L --list-supported | 使えるチップの一覧を表示する\n-n --noverify | 書いたあとで確かめない\n-N --noverify-all | 書いた所のほかは、確かめない\n-f --force | 合わないときも、無理に進める\n-o --output =ファイル:path | 記録を {v} に書き込む\n-V --verbose | 詳しく表示する' });

  // ---------- 起動 ----------

  add('efibootmgr', { cat: 'disk', sum: 'マシンが起動するものの一覧と順番（UEFI の設定）を表示する。または、変える', args: '', opts: '* -v --verbose | 場所なども詳しく表示する\n* -o --bootorder =番号の並び | 起動する順番を {v} にする\n* -n --bootnext =番号 | 次の 1 回だけ、番号 {v} のものを起動する\n* -b --bootnum =番号 | 番号 {v} のものを変える\n* -B --delete-bootnum | -b の番号のものを、一覧から消す\n* -c --create | 新しく作って、順番のはじめに加える\n-C --create-only | 新しく作って、順番には加えない\n-d --disk =ディスク:path | 起動するものが入っているディスクを {v} にする\n-p --part =番号:num | 起動するものが入っているパーティションの番号を {v} にする\n-L --label =名前 | 一覧に出す名前を {v} にする\n-l --loader =場所 | 動かすプログラムを {v} にする\n-u --unicode | 渡す文字を UTF-16 で書く\n-a --active | -b のものを使うようにする\n-A --inactive | -b のものを使わないようにする\n-N --delete-bootnext | 次の 1 回だけの指定をやめる\n-O --delete-bootorder | 起動する順番の設定を消す\n-D --remove-dups | 同じものを順番から省く\n-t --timeout =秒数:num | 選ぶ画面で {v} 秒待つ\n-T --delete-timeout | 待つ秒数の設定を消す\n-q --quiet | 何も表示しない',
    does: when((x) => x.has('-o', '-n', '-B', '-c', '-C', '-a', '-A', '-N', '-O', '-D', '-t', '-T')),
    say: (/** @type {any} */ x) => (x.has('-B') ? `起動するものの一覧から、${x.has('-b') ? `番号 ${x.val('-b')} のもの` : '選んだもの'}を消す` : x.has('-c', '-C') ? `起動するものの一覧に、${x.has('-L') ? `${x.val('-L')} という名前のもの` : '新しいもの'}を加える` : x.has('-o') ? `マシンが起動するものの順番を ${x.val('-o')} にする` : x.has('-n') ? `次の 1 回だけ、番号 ${x.val('-n')} のものを起動するようにする` : x.has('-a', '-A') ? `起動するものの一覧の、${x.has('-b') ? `番号 ${x.val('-b')} のもの` : '選んだもの'}を${x.has('-a') ? '使うようにする' : '使わないようにする'}` : x.has('-O') ? '起動する順番の設定を消す' : x.has('-N') ? '次の 1 回だけの指定をやめる' : x.has('-t') ? `起動するものを選ぶ画面で、${x.val('-t')} 秒待つようにする` : x.has('-T') ? '起動するものを選ぶ画面で待つ秒数の設定を消す' : x.has('-D') ? '起動する順番から、同じものを省く' : 'マシンが起動するものの一覧と順番（UEFI の設定）を表示する') });
  add('kexec', { cat: 'service', sum: 'BIOS などの起動の手順を通らずに、別のカーネルに切り替える', args: 'カーネル:path?', opts: '* -l --load | 切り替え先のカーネルを読み込む（まだ切り替えない）\n* -e --exec | 読み込んであるカーネルに、すぐに切り替える\n* -u --unload | 読み込んであるカーネルを外す\n-p --load-panic | カーネルが止まったときに動かすものとして読み込む\n-f --force | サービスを止めずに、すぐに切り替える\n* --initrd =ファイル:path | 起動のときに使う小さなシステムを {v} にする\n* --reuse-cmdline | 今のカーネルに渡したのと同じ設定を渡す\n--command-line --append =設定 | カーネルに設定 {v} を渡す\n-s --kexec-file-syscall | 署名を確かめられる、新しい方法で読み込む\n-d --debug | 詳しく表示する',
    does: 'change', say: (/** @type {any} */ x) => (x.has('-e') ? '読み込んであるカーネルに、すぐに切り替える（サービスを順に止めない）' : x.has('-u') ? '切り替え先として読み込んであるカーネルを外す' : x.args.length ? `${x.arg(0)} を、${x.has('-p') ? 'カーネルが止まったときに動かすもの' : '切り替え先のカーネル'}として読み込む` : null) });
  add('mokutil', { cat: 'disk', sum: 'セキュアブート（起動するプログラムが本物かを確かめる仕組み）の状態を表示する。または、変える', args: '', does: when((x) => x.has('-i', '-d', '-p', '-c', '-X', '--disable-validation', '--enable-validation', '--revoke-import', '--revoke-delete', '-x')), modes: '--sb-state -l -N -D -i -d -t -X --disable-validation --enable-validation --revoke-import --revoke-delete --pk --kek --db --dbx -x -p -c', opts: '* --sb-state | セキュアブートが有効かを表示する\n* -l --list-enrolled | 登録してある鍵の一覧を表示する\n* -i --import =鍵:path | 鍵 {v} を、次に起動したときに登録するようにする\n* -d --delete =鍵:path | 鍵 {v} を、次に起動したときに消すようにする\n-t --test-key =鍵:path | 鍵 {v} が登録してあるかを調べる\n-N --list-new | これから登録する鍵の一覧を表示する\n-D --list-delete | これから消す鍵の一覧を表示する\n--revoke-import | 登録の予定を取り消す\n--revoke-delete | 消す予定を取り消す\n-X --reset | 登録した鍵を、次に起動したときに、すべて消すようにする\n-x --export | 登録してある鍵を、ファイルに書き出す\n-p --password | 鍵を登録するときのパスワードを決める\n-c --clear-password | 鍵を登録するときのパスワードを消す\n--disable-validation | 次に起動したときから、本物かを確かめないようにする\n--enable-validation | 次に起動したときから、本物かを確かめるようにする\n--pk | マシンの持ち主の鍵を表示する\n--kek | 鍵の一覧を変えてよい鍵を表示する\n--db | 起動してよいものの一覧を表示する\n--dbx | 起動してはいけないものの一覧を表示する' });
  add('lsinitramfs', { cat: 'disk', noman: true, sum: '起動のときに使う小さなシステム（initramfs）に入っているファイルの一覧を表示する（Debian 系）', args: 'ファイル:path+', given: ['{*} に入っているファイルの一覧を表示する'], opts: '* -l | 大きさや権限も表示する', does: 'read' });
  add('dkms', { cat: 'package', sum: 'カーネルを新しくするたびに作り直すモジュール（ドライバーなど）を管理する', args: '', opts: '', does: 'read', subs: Object.fromEntries(/** @type {[string, string, string, string][]} */ ([
    ['status', 'モジュールの一覧と状態を表示する', 'モジュール {1} の状態を表示する', 'read'],
    ['add', 'モジュールを、管理するものに加える', 'モジュール {1} を、管理するものに加える', 'change'],
    ['build', 'モジュールを、カーネルに合わせて作る', 'モジュール {1} を、カーネルに合わせて作る', 'change'],
    ['install', 'モジュールを、カーネルに入れる', 'モジュール {1} を、カーネルに入れる', 'change'],
    ['uninstall', 'モジュールを、カーネルから外す', 'モジュール {1} を、カーネルから外す', 'change'],
    ['remove', 'モジュールを、管理するものから外す', 'モジュール {1} を、管理するものから外す', 'change'],
    ['autoinstall', '今のカーネルに要るモジュールを、まとめて作って入れる', '', 'change'],
  ]).map(([n, sum, given, does]) => [n, { sum, does, args: n === 'autoinstall' ? '' : 'モジュール?', ...(given ? { given: [given], say: (/** @type {any} */ x) => (!x.args.length && x.has('-m') ? given.replace('{1}', x.val('-m')) : null) } : {}), opts: '* -m =モジュール | モジュール {v} を選ぶ\n* -v =版 | モジュールの版を {v} にする\n* -k =版 | カーネルの版を {v} にする\n--all | すべてのカーネルを相手にする\n--force | 今あるものがあっても進める' }])) });
  add('kmod', { cat: 'process', sum: 'カーネルモジュール（OS の部品）を調べる', args: '', opts: '', does: 'read', subs: {
    list: { sum: '読み込まれているカーネルモジュールの一覧を表示する', args: '', does: 'read' },
    'static-nodes': { sum: 'モジュールが使う機器のファイルの一覧を表示する', args: '', does: 'read', opts: '-o --output =ファイル:path | 結果を {v} に書き込む\n-f --format =形式 | 形式を {v} にする' },
    help: { sum: '使い方を表示する', args: '', does: 'read' },
  } });

  // ---------- ディスク ----------

  const NVME = '* -n --namespace-id =番号 | 番号 {v} の領域を相手にする\n* -o --output-format =形式 | {v} の形式で表示する（json など）';
  const nv = (/** @type {string} */ sum, /** @type {string} */ given, /** @type {string} */ does, opts = '') => ({ sum, args: '機器:path?', given: [given], does, opts: opts ? `${opts}\n${NVME}` : NVME });
  add('nvme', { cat: 'disk', sum: 'NVMe のディスク（SSD）を調べたり、操作したりする', args: '', opts: '', does: 'read', subs: {
    list: { sum: 'つながっている NVMe のディスクの一覧を表示する', args: '', opts: '* -o --output-format =形式 | {v} の形式で表示する（json など）\n-v --verbose | 詳しく表示する', does: 'read' },
    'list-subsys': { sum: 'NVMe のディスクと、つながり方の一覧を表示する', args: '機器:path?', opts: '-o --output-format =形式 | {v} の形式で表示する（json など）', does: 'read' },
    'id-ctrl': nv('ディスクの型番や、できることを表示する', '{1} の型番や、できることを表示する', 'read', '-H --human-readable | 値の意味も表示する'),
    'id-ns': nv('領域の大きさや、使い方を表示する', '領域 {1} の大きさや、使い方を表示する', 'read', '-H --human-readable | 値の意味も表示する'),
    'list-ns': nv('ディスクの中の領域の番号を表示する', '{1} の中の領域の番号を表示する', 'read', '-a --all | 使っていない領域も表示する'),
    'smart-log': nv('ディスクの温度や、使った量、残りの寿命の目安を表示する', '{1} の温度や、使った量、残りの寿命の目安を表示する', 'read'),
    'error-log': nv('ディスクのエラーの記録を表示する', '{1} のエラーの記録を表示する', 'read', '-e --log-entries =個数 | {v} 個だけ表示する'),
    'fw-log': nv('ディスクに入っているファームウェアの版を表示する', '{1} に入っているファームウェアの版を表示する', 'read'),
    format: nv('領域の中身をすべて消して、使い始めの状態にする', '{1} の中身をすべて消して、使い始めの状態にする', 'change', '* -s --ses =消し方{0:普通に消す;1:データを消す;2:暗号の鍵を捨てて読めなくする} | {v}\n* -l --lbaf =番号 | 1 つの区切りの大きさなどの形式を、番号 {v} のものにする\n-f --force | 確認せずに進める\n-r --reset | 終わったら、ディスクを初期の状態に戻す'),
    sanitize: nv('ディスクの中身を、元に戻せないように、すべて消す', '{1} の中身を、元に戻せないように、すべて消す', 'change', '* -a --sanact =消し方 | 消し方を {v} にする（2 はデータを消す、3 は上書き、4 は暗号の鍵を捨てる）'),
    'sanitize-log': nv('中身を消す処理の、進み具合を表示する', '{1} の中身を消す処理の、進み具合を表示する', 'read'),
    'create-ns': nv('ディスクの中に、新しい領域を作る', '{1} の中に、新しい領域を作る', 'change'),
    'delete-ns': nv('ディスクの中の領域を、データごと消す', '{1} の中の領域を、データごと消す', 'change'),
    'write-zeroes': nv('ディスクの決めた所を、0 で埋める', '{1} の決めた所を、0 で埋める', 'change', '-s --start-block =番号 | 番号 {v} の所から始める\n-c --block-count =個数 | 区切り {v} 個の次までを埋める'),
    flush: nv('ディスクの中にためてある書き込みを、書き終えさせる', '{1} の中にためてある書き込みを、書き終えさせる', 'change'),
    reset: { sum: 'ディスクを動かし直す（データは残る）', args: '機器:path?', given: ['{1} を動かし直す（データは残る）'], does: 'change' },
    'fw-download': nv('新しいファームウェアを、ディスクに送る（まだ切り替えない）', '新しいファームウェアを、{1} に送る（まだ切り替えない）', 'change', '* -f --fw =ファイル:path | ファイル {v} を送る'),
    'fw-commit fw-activate': nv('送ったファームウェアを使うようにする', '{1} に送ったファームウェアを使うようにする', 'change', '* -s --slot =番号 | 入れる場所を {v} 番にする\n* -a --action =動き | 切り替え方を {v} にする'),
    version: { sum: 'nvme コマンドの版を表示する', args: '', does: 'read' },
  } });
  add('ddrescue', { cat: 'disk', noman: true, sum: '壊れかけたディスクの中身を、読める所から先にコピーする', args: 'コピー元:path コピー先:path 記録:path?', given: [null, '{1} の中身を、読める所から先に {2} にコピーする', '{1} の中身を、読める所から先に {2} にコピーする。どこまで読めたかは {3} に記録するので、途中から続けられる'], does: 'change', opts: '* -f --force | コピー先がディスクでも書き込む\n* -n --no-scrape | 読みにくい所を細かく読むのは、あとにする\n* -r --retry-passes =回数 | 読めなかった所を {v} 回まで読み直す（-1 ならいつまでも）\n* -d --idirect | キャッシュを通さずに、直接読む\n-D --odirect | キャッシュを通さずに、直接書く\n-R --reverse | 後ろから読む\n-N --no-trim | 読めない所の端を調べるのは、あとにする\n-b --sector-size =バイト数 | 1 つの区切りを {v} バイトとする\n-c --cluster-size =個数 | 1 回に区切り {v} 個を読む\n-i --input-position =位置 | コピー元の {v} から始める\n-o --output-position =位置 | コピー先の {v} から書く\n-s --size =大きさ | {v} だけコピーする\n-S --sparse | 中身のない所は、場所を取らないように書く\n-t --truncate | コピー先を、空にしてから始める\n-A --try-again | 読めなかった所を、まだ試していないことにする\n-M --retrim | 読めなかった所の端を、調べ直す\n-T --timeout =時間 | {v} の間、新しく読める所がなければやめる\n-q --quiet | 何も表示しない\n-v --verbose | 詳しく表示する' });
  const FS = ['ext2', 'ext3', 'ext4', 'extfs', 'btrfs', 'xfs', 'ntfs', 'fat', 'fat12', 'fat16', 'fat32', 'vfat', 'exfat', 'f2fs', 'hfsp', 'hfsplus', 'reiserfs', 'jfs', 'minix', 'nilfs2', 'reiser4', 'ufs', 'vmfs', 'apfs'];
  const PC = '* -s --source =コピー元:path | {v} から読む\n* -o --output =コピー先:path | {v} に書き込む\n* -O --overwrite =コピー先:path | {v} に書き込む（あれば上書きする）\n* -d --debug [=段階] | 詳しい記録を残す\n-C --no_check | コピー先の大きさなどを確かめない\n-F --force | 途中で問題があっても続ける\n-L --logfile =ファイル:path | 記録を {v} に書き込む\n-N --ncurses | 進み具合を、画面いっぱいに表示する\n-q --quiet | 進み具合を表示しない';
  const from = (/** @type {any} */ x) => (x.has('-s') ? `${x.val('-s')} ` : '標準入力');
  const into = (/** @type {any} */ x) => { const k = ['-o', '-O'].find((n) => x.has(n)); return k ? x.val(k) : '標準出力'; };
  add(FS.map((n) => `partclone.${n}`).join(' '), { cat: 'disk', man: 'partclone', sum: 'パーティションの、使っている所だけをコピーする', args: '', does: when((x) => x.has('-o', '-O')), opts: `* -c --clone | パーティションをファイルに保存する\n* -r --restore | 保存したファイルから、パーティションに戻す\n* -b --dev-to-dev | パーティションから、別のパーティションにコピーする\n${PC}`, say: (/** @type {any} */ x) => (x.has('-r') ? `${from(x)}に保存したものを、${into(x)} に戻す（今の中身は失われる）` : x.has('-b') ? `${from(x)}の、使っている所だけを、${into(x)} に直接コピーする` : x.has('-c') ? `${from(x)}の、使っている所だけを、${into(x)} に保存する` : null) });
  add('partclone.restore', { cat: 'disk', man: 'partclone', sum: 'partclone で保存したファイルから、パーティションに戻す', args: '', does: 'change', opts: PC, say: (/** @type {any} */ x) => (x.has('-o', '-O') ? `${from(x)}に保存したものを、${into(x)} に戻す（今の中身は失われる）` : null) });
  add('partclone.info partclone.chkimg', { cat: 'disk', man: 'partclone', sum: 'partclone で保存したファイルの中身を調べる', args: 'ファイル:path?', given: ['partclone で保存した {1} の中身を調べる'], does: 'read', opts: '* -s --source =ファイル:path | {v} を調べる\n-L --logfile =ファイル:path | 記録を {v} に書き込む' });
  add('testdisk', { cat: 'disk', style: 'posix', noman: true, sum: '消えたパーティションを探したり、起動できなくなったディスクを直したりする（画面で選んで操作する）', args: '指定*', given: ['{*} の、消えたパーティションを探したり、直したりする（画面で選んで操作する）'], opts: '', does: (/** @type {any} */ x) => (raws(x)[0] === '/list' ? 'read' : 'maybe:画面で「Write」を選ぶと、ディスクの内容が変わる'), say: (/** @type {any} */ x) => (raws(x)[0] === '/list' ? `${x.args[1] ? `${x.arg(1)} の` : ''}パーティションの一覧を表示する` : null) });
  add('photorec', { cat: 'disk', style: 'posix', noman: true, sum: 'ディスクから、消えた写真やファイルを探して取り出す（画面で選んで操作する）', args: '指定*', given: ['{*} から、消えた写真やファイルを探して取り出す（画面で選んで操作する）'], opts: '', does: 'change:取り出したファイルを作る' });
  add('ntfsfix', { cat: 'disk', sum: 'Windows のファイルシステム（NTFS）の、よくある誤りを直す', args: '機器:path', given: ['{1} の NTFS の、よくある誤りを直す（次に Windows が、詳しく調べるようにする）'], does: when((x) => !x.has('-n')), opts: '* -d --clear-dirty | きちんと外さなかったという印を消す\n* -n --no-action | 調べるだけで、直さない\n-b --clear-bad-sectors | 使えない所の一覧を消す', say: (/** @type {any} */ x) => (x.has('-n') && x.args.length ? `${x.arg(0)} の NTFS に、よくある誤りがあるかを調べる（直さない）` : null) });
  const LABEL = (/** @type {string} */ fs, /** @type {string} */ man) => ({ cat: 'disk', man, sum: `${fs} のディスクの名前（ラベル）を表示する。または、付ける`, args: '機器:path 名前?', given: [`{1}（${fs}）の名前（ラベル）を表示する`, `{1}（${fs}）に {2} という名前（ラベル）を付ける`], does: when((/** @type {any} */ x) => x.args.length > 1 || x.has('-i', '-r')), opts: '-i --volume-id | 名前ではなく、番号を相手にする' });
  add('exfatlabel', { ...LABEL('exFAT', 'exfatlabel'), opts: '-i | 名前ではなく、番号を相手にする' });
  add('fatlabel dosfslabel', { ...LABEL('FAT', 'fatlabel'), opts: '* -i --volume-id | 名前ではなく、番号を相手にする\n-r --reset | 名前や番号を、初めの状態に戻す' });
  const BCOPT = '* -B --bdev | 元のディスク（遅いほう）を、この後ろに書く\n* -C --cache | キャッシュにするディスク（速いほう）を、この後ろに書く\n--writeback | 書き込みも、先にキャッシュに書く\n--discard | 使わなくなった所を SSD に知らせる\n--wipe-bcache | 前の bcache の情報があっても、消して進める';
  add('make-bcache', { cat: 'disk', sum: '遅いディスクを、速いディスク（SSD など）で速くするための準備をする', args: '機器:path*', given: ['{*} を、bcache（SSD で遅いディスクを速くする仕組み）で使えるようにする'], opts: BCOPT, does: 'change' });
  add('bcache', { cat: 'disk', sum: '遅いディスクを、速いディスク（SSD など）で速くする仕組みを使う', args: '', opts: '', does: 'read', subs: {
    make: { sum: 'ディスクを bcache で使えるようにする', args: '機器:path*', given: ['{*} を bcache で使えるようにする'], opts: BCOPT, does: 'change' },
    show: { sum: 'bcache で使っているディスクの一覧を表示する', args: '機器:path*', does: 'read' },
    register: { sum: 'ディスクを bcache に知らせて、使い始める', args: '機器:path+', does: 'change' },
    unregister: { sum: 'ディスクを bcache で使うのをやめる', args: '機器:path+', does: 'change' },
    attach: { sum: '元のディスクに、キャッシュをつなぐ', args: 'キャッシュ 機器:path', given: [null, '{2} に、キャッシュ {1} をつなぐ'], does: 'change' },
    detach: { sum: '元のディスクから、キャッシュを外す', args: '機器:path', given: ['{1} から、キャッシュを外す'], does: 'change' },
  } });
  add('mkfs.ntfs mkntfs', { cat: 'disk', man: 'mkntfs', sum: 'ディスクに NTFS（Windows）のファイルシステムを作る', args: '機器:path 個数?', given: ['{1} に NTFS のファイルシステムを作る（中のデータは失われる）', null], does: when((x) => !x.has('-n')), opts: '* -f -Q --fast --quick | 全体を 0 で埋めずに、すぐに作る\n* -L --label =名前 | 名前（ラベル）を {v} にする\n-c --cluster-size =バイト数 | 1 つの区切りを {v} バイトにする\n-F --force | ディスクに見えなくても進める\n-n --no-action | 試すだけで、書き込まない\n-C --enable-compression | 中身を圧縮して入れるようにする\n-q --quiet | 途中の知らせを表示しない\n-v --verbose | 詳しく表示する' });
  add('mkfs.exfat', { cat: 'disk', sum: 'ディスクに exFAT のファイルシステムを作る', args: '機器:path', given: ['{1} に exFAT のファイルシステムを作る（中のデータは失われる）'], does: 'change', opts: '* -n -L --volume-label =名前 | 名前（ラベル）を {v} にする\n-c --cluster-size =大きさ | 1 つの区切りを {v} にする\n-f --full-format | 全体を 0 で埋める\n-q --quiet | 途中の知らせを表示しない\n-v --verbose | 詳しく表示する' });
  add('fsck.exfat', { cat: 'disk', sum: 'exFAT のファイルシステムに誤りがないかを調べて、直す', args: '機器:path', given: ['{1} の exFAT のファイルシステムに誤りがないかを調べて、直す'], does: when((x) => !x.has('-n')), opts: '* -n --repair-no | 調べるだけで、直さない\n* -y --repair-yes | 直すかを聞かずに、すべて直す\n* -r --repair | 直すかを、1 つずつ聞く\n-p --repair-auto | 安全に直せるものを、聞かずに直す\n-v --verbose | 詳しく表示する', say: (/** @type {any} */ x) => (x.has('-n') && x.args.length ? `${x.arg(0)} の exFAT のファイルシステムに誤りがないかを調べる（直さない）` : null) });

  // ---------- 守る仕組みと証明書 ----------

  const PROFILE = { cat: 'service', args: 'プログラムや設定:path+' };
  add('aa-teardown', { cat: 'service', sum: '読み込んである AppArmor（プログラムにできることを絞る仕組み）の設定を、すべて外す', args: '', opts: '', does: 'change' });
  add('aa-disable', { ...PROFILE, sum: 'プログラムの AppArmor の設定を、使わないようにする', given: ['{*} の AppArmor の設定を、使わないようにする'], opts: '-d --dir =場所:path | 設定の場所を {v} にする\n--no-reload | 今は読み直さない', does: 'change' });
  add('aa-audit', { ...PROFILE, sum: 'プログラムの、AppArmor が許した操作も記録するようにする', given: ['{*} の、AppArmor が許した操作も記録するようにする'], opts: '-d --dir =場所:path | 設定の場所を {v} にする\n--no-reload | 今は読み直さない', does: 'change' });
  add('aa-enabled', { cat: 'service', sum: 'AppArmor が使える状態かを調べる', args: '', opts: '-q --quiet | 何も表示せず、結果だけを返す', does: 'read' });
  add('aa-unconfined', { cat: 'service', sum: '通信を待ち受けているのに、AppArmor で守られていないプログラムを表示する', args: '', opts: '* --paranoid | 通信を待っていないものも、すべて調べる', does: 'read' });
  add('aa-genprof', { cat: 'service', sum: 'プログラムを動かした記録から、AppArmor の設定を作る', args: 'プログラム:path', given: ['{1} を動かした記録から、AppArmor の設定を作る'], opts: '-d --dir =場所:path | 設定の場所を {v} にする\n-f --file =ファイル:path | 記録を {v} から読む', does: 'change' });
  add('aa-logprof', { cat: 'service', sum: 'AppArmor が止めた記録を見ながら、設定を直す', args: '', opts: '-d --dir =場所:path | 設定の場所を {v} にする\n-f --file =ファイル:path | 記録を {v} から読む\n-m --mark =文字 | 記録の、{v} がある所から後ろだけを使う', does: 'change' });
  add('apparmor_parser', { cat: 'service', modes: '-r -R', sum: 'AppArmor の設定を、カーネルに読み込む', args: '設定:path*', given: ['{*} の AppArmor の設定を、カーネルに読み込む'], opts: '* -r --replace | もう読み込んである設定も、新しいものに置き換える\n* -R --remove | 読み込んである設定を外す\n* -a --add | 設定を加える（書かなくても同じ）\n-W --write-cache | 次に速く読めるように、結果を取っておく\n-T --skip-read-cache | 取っておいた結果を使わない\n-Q --skip-kernel-load | 調べるだけで、カーネルには読み込まない\n-v --verbose | 詳しく表示する\n-C --Complain | 止めずに、記録するだけにする', does: when((x) => !x.has('-Q')) });
  add('update-ca-certificates', { cat: 'package', sum: '信用する認証局の証明書の一覧を作り直す（Debian 系。/usr/local/share/ca-certificates に置いた .crt も加える）', args: '', opts: '* -f --fresh | 一覧をいったん空にして、初めから作り直す\n-v --verbose | 詳しく表示する', does: 'change' });
  add('update-ca-trust', { cat: 'package', sum: '信用する認証局の証明書の一覧を作り直す（Red Hat 系。/etc/pki/ca-trust/source/anchors に置いたものも加える）', args: '操作?', given: ['信用する認証局の証明書の一覧を作り直す（Red Hat 系）'], opts: '', does: 'change' });
  add('kinit', { cat: 'user', sum: 'Kerberos（会社などで、1 回のログインでいくつものサービスを使う仕組み）にログインする', args: 'ユーザー?', given: ['Kerberos に、ユーザー {1} としてログインする'], opts: '* -k | パスワードの代わりに、鍵のファイルを使う\n* -t =ファイル:path | 鍵のファイルを {v} にする\n* -l =長さ | ログインを {v} の間だけ有効にする\n-R | ログインの期限を延ばす\n-f | ほかのマシンでも使えるようにする\n-r =長さ | {v} まで、期限を延ばせるようにする\n-c =場所 | ログインの記録を {v} に置く\n-V | 詳しく表示する', does: 'change:ログインの記録を作る' });
  add('klist', { cat: 'user', sum: 'Kerberos のログインの記録と、期限を表示する', args: '記録の場所?', opts: '* -e | 暗号の種類も表示する\n* -k | 鍵のファイルの中身を表示する\n-t | 鍵を作った日時も表示する\n-s | 何も表示せず、ログインが有効かだけを返す\n-f | 記録に付いている印も表示する\n-A | すべての記録を表示する\n-l | 記録の一覧を表示する', does: 'read' });
  add('kdestroy', { cat: 'user', sum: 'Kerberos のログインの記録を消す（ログアウトする）', args: '', opts: '* -A | すべての記録を消す\n-c =場所 | {v} の記録を消す\n-q | 記録がないときも、音を鳴らさない', does: 'change' });

  // ---------- ネットワーク ----------

  add('netplan', { cat: 'net', sum: 'ネットワークの設定（/etc/netplan の YAML）を使う（Ubuntu）', args: '', opts: '--debug | 詳しい記録を表示する', does: 'read', subs: {
    apply: { sum: 'ネットワークの設定を、今すぐ反映する', args: '', does: 'change' },
    try: { sum: 'ネットワークの設定を試しに反映して、確かめなければ元に戻す', args: '', opts: '* --timeout =秒数:num | 元に戻すまで {v} 秒待つ\n--config-file =ファイル:path | 設定 {v} も使う', does: 'change' },
    generate: { sum: 'ネットワークの設定から、systemd-networkd などの設定のファイルを作る（まだ反映しない）', args: '', does: 'change' },
    get: { sum: 'ネットワークの設定を、まとめて表示する', args: '項目?', given: ['ネットワークの設定の {1} を表示する'], does: 'read' },
    set: { sum: 'ネットワークの設定を書き換える（まだ反映しない）', args: '項目=値', given: ['ネットワークの設定を {1} にする（まだ反映しない）'], opts: '--origin-hint =名前 | 名前が {v} のファイルに書く', does: 'change' },
    status: { sum: 'ネットワークの今の状態を表示する', args: 'インターフェース?', given: ['ネットワークインターフェース {1} の今の状態を表示する'], opts: '-a --all | 使っていないものも表示する\n-f --format =形式 | {v} の形式で表示する（json、yaml など）\n--diff | 設定と違う所を表示する', does: 'read' },
  } });
  add('ipset', { cat: 'net', style: 'long', sum: 'iptables で使う、IP アドレスなどの集まりを管理する', args: '操作 名前? 値*', opts: '* -exist -! | もうあるときや、ないときも、エラーにしない\n-o -output =形式 | {v} の形式で表示する\n-n -name | 集まりの名前だけを表示する\n-t -terse | 中身を出さずに、情報だけを表示する', does: when((x) => !/^(?:list|save|test|help|version)$/.test(raws(x)[0] || '')), say: (/** @type {any} */ x) => {
    const n = x.args.length > 1 ? ` ${x.arg(1)}` : '', v = x.args.length > 2 ? x.arg(2) : '';
    return { create: n && `アドレスなどの集まり${n} を作る`, add: v && `アドレスなどの集まり${n} に ${v} を加える`, del: v && `アドレスなどの集まり${n} から ${v} を外す`, test: v && `${v} が、アドレスなどの集まり${n} に入っているかを調べる`, destroy: n ? `アドレスなどの集まり${n} を消す` : 'アドレスなどの集まりを、すべて消す', flush: n ? `アドレスなどの集まり${n} の中身を、すべて外す` : 'すべての集まりの中身を外す', list: n ? `アドレスなどの集まり${n} の中身を表示する` : 'アドレスなどの集まりの一覧と中身を表示する', save: 'アドレスなどの集まりを、restore で読める形で表示する', restore: 'save で書き出したものを標準入力から読んで、アドレスなどの集まりを作る', rename: v && `アドレスなどの集まり${n} の名前を ${v} に変える`, swap: v && `アドレスなどの集まり${n} と ${v} の中身を入れ替える` }[/** @type {'add'} */ (raws(x)[0])] || null;
  } });

  // ---------- 開発とそのほか ----------

  add('ninja', { cat: 'dev', sum: 'build.ninja に書いた手順で、プログラムを作る', args: '作るもの*', given: ['build.ninja の手順で {*} を作る'], opts: '* -C =場所:path | {v} に移ってから始める\n* -j =数:num | 同時に {v} 個まで動かす\n* -n | 実行せずに、することだけを表示する\n* -v | 動かすコマンドを、すべて表示する\n* -t =道具 | 作る代わりに、道具 {v} を使う（clean、targets など）\n-f =ファイル:path | 手順を {v} から読む\n-k =数:num | {v} 個失敗するまで続ける\n-l =数:num | マシンの負荷が {v} を超えたら、増やさない\n-d =種類 | 調べるための情報 {v} を表示する\n--quiet | 進み具合を表示しない', say: (/** @type {any} */ x) => (x.has('-t') ? { clean: 'ninja で作ったファイルを消す', targets: 'ninja で作れるものの一覧を表示する', list: 'ninja -t で使える道具の一覧を表示する' }[/** @type {'clean'} */ (x.raw('-t'))] || `ninja の道具 ${x.val('-t')} を使う` : x.has('-n') ? 'build.ninja に書いた手順で、何をするかを表示する（実行しない）' : x.args.length === 1 && x.rawArg(0) === 'clean' ? `build.ninja の ${x.arg(0)} の手順を実行する（ふつうは、作ったものを消す）` : null), does: (/** @type {any} */ x) => (x.has('-n') || /^(?:list|targets|query|commands|deps|graph|browse|compdb|rules)$/.test(x.raw('-t') || '') ? 'read' : x.has('-t') ? 'change' : 'change:ファイルを作る') });
  add('pkg-config pkgconf', { cat: 'dev', sum: 'ライブラリを使うために、gcc などに渡すオプションを表示する', args: 'ライブラリ*', given: ['ライブラリ {*} を使うための情報を表示する'], does: 'read', opts: '* --cflags | コンパイルのときのオプションを表示する\n* --libs | つなげる（リンクする）ときのオプションを表示する\n* --modversion | ライブラリの版を表示する\n* --exists | 入っているかだけを調べる\n* --list-all | 入っているものの一覧を表示する\n--static | 中に取り込むときのオプションを表示する\n--variable =名前 | 変数 {v} の値を表示する\n--atleast-version =版 | 版が {v} 以上かを調べる\n--print-errors | 見つからないときに理由を表示する', say: (/** @type {any} */ x) => (x.has('--list-all') ? '使えるライブラリの一覧を表示する' : !x.args.length ? null : x.has('--modversion') ? `ライブラリ ${x.join(x.args)} の版を表示する` : x.has('--exists', '--atleast-version') ? `ライブラリ ${x.join(x.args)} が${x.has('--atleast-version') ? `、版 ${x.val('--atleast-version')} 以上で` : ''}入っているかを調べる` : x.has('--cflags', '--libs') ? `ライブラリ ${x.join(x.args)} を使うために、${[x.has('--cflags') ? 'コンパイル' : '', x.has('--libs') ? 'リンク' : ''].filter(Boolean).join('と')}のときに要るオプションを表示する` : null) });
  add('virtualenv', { cat: 'dev', sum: 'Python の仮想環境（パッケージを分けて入れる場所）を作る', args: '場所:path', given: ['{1} に Python の仮想環境（パッケージを分けて入れる場所）を作る'], does: 'change', opts: '* -p --python =版 | Python は {v} を使う\n* --system-site-packages | マシンに入っているパッケージも使えるようにする\n--clear | 今あるものを消してから作る\n--prompt =名前 | 使っているときに出す名前を {v} にする\n-q --quiet | 途中の知らせを減らす\n-v --verbose | 詳しく表示する' });
  const PIPX = 'パッケージ {*}';
  add('pipx', { cat: 'package', sum: 'Python で作ったコマンドを、1 つずつ分けた場所に入れる', args: '', opts: '--verbose | 詳しく表示する', does: 'read', subs: {
    install: { sum: 'パッケージを分けた場所に入れて、コマンドを使えるようにする', args: 'パッケージ+', given: [`${PIPX} を分けた場所に入れて、コマンドを使えるようにする`], opts: '* --python =版 | Python は {v} を使う\n* -f --force | もうあっても、入れ直す\n--include-deps | 一緒に入ったもののコマンドも使えるようにする\n-e --editable | 手元のものを、直しながら使えるように入れる', does: 'change' },
    upgrade: { sum: 'パッケージを新しくする', args: 'パッケージ+', given: [`${PIPX} を新しくする`], does: 'change' },
    'upgrade-all': { sum: 'pipx で入れたものを、すべて新しくする', args: '', does: 'change' },
    uninstall: { sum: 'パッケージを消す', args: 'パッケージ', given: ['パッケージ {1} を消す'], does: 'change' },
    'uninstall-all': { sum: 'pipx で入れたものを、すべて消す', args: '', does: 'change' },
    inject: { sum: '入れてあるものに、別のパッケージを足す', args: '入れてあるもの 足すパッケージ+', given: [null, '{1} に、パッケージ {2} を足す', null], does: 'change' },
    list: { sum: 'pipx で入れたものの一覧を表示する', args: '', opts: '--short | 名前と版だけを表示する\n--json | JSON で表示する', does: 'read' },
    ensurepath: { sum: '入れたコマンドが動くように、PATH の設定をシェルの設定ファイルに書く', args: '', does: 'change' },
  } });
  add('uuidgen', { cat: 'text', sum: '重ならない番号（UUID）を作って表示する', args: '', opts: '* -r --random | 乱数で作る\n* -t --time | 時刻とマシンの番号から作る\n-m --md5 | 名前から、MD5 で作る\n-s --sha1 | 名前から、SHA-1 で作る\n-n --namespace =名前空間 | 名前空間を {v} にする（@dns など）\n-N --name =名前 | 名前を {v} にする', does: 'read' });
  add('numactl', { cat: 'process', style: 'posix', nest: 0, sum: '使う CPU とメモリの組（NUMA ノード）を決めて、コマンドを実行する', args: '実行するコマンド:cmd', opts: '* -H --hardware | CPU とメモリの組の一覧を表示する\n* -N --cpunodebind =番号 | {v} 番の組の CPU だけで動かす\n* -m --membind =番号 | {v} 番の組のメモリだけを使う\n* -i --interleave =番号 | メモリを {v} 番の組に、順に分けて取る（all ですべて）\n-C --physcpubind =番号 | {v} 番の CPU だけで動かす\n-p --preferred =番号 | できるだけ {v} 番の組のメモリを使う\n-l --localalloc | 動いている CPU に近いメモリを使う\n-s --show | 今の設定を表示する', does: (/** @type {any} */ x) => (x.nested ? 'inner' : 'read'), say: (/** @type {any} */ x) => (x.nested ? null : x.has('-H') ? 'CPU とメモリの組（NUMA ノード）の一覧を表示する' : x.has('-s') ? '使う CPU とメモリの、今の設定を表示する' : null) });
  add('nvidia-smi', { cat: 'process', sum: 'NVIDIA の GPU の状態（使用率、メモリ、温度、使っているプロセス）を表示する', args: '', opts: '* -l --loop =秒数:num | {v} 秒ごとに、くり返し表示する\n* -i --id =番号 | 番号が {v} の GPU だけを相手にする\n* -q --query | すべての項目を詳しく表示する\n* -L --list-gpus | GPU の一覧を表示する\n* --query-gpu =項目 | GPU の {v} だけを表示する\n--query-compute-apps =項目 | 計算に使っているプロセスの {v} だけを表示する\n* --format =形式 | {v} の形式で表示する（csv など）\n-d --display =項目 | -q で出す項目を {v} だけにする\n-f --filename =ファイル:path | 結果を {v} に書き込む\n-x --xml-format | XML で表示する\n-pm --persistence-mode =値{0:しない;1:する} | 使っていないときも、すぐに使える状態に{v}\n-pl --power-limit =ワット数 | 使う電力を {v} ワットまでにする\n-r --gpu-reset | GPU を動かし直す\n-c --compute-mode =値 | 計算に使えるプロセスの決まりを {v} にする', longNames: true, does: (/** @type {any} */ x) => (x.has('-pm', '-pl', '-r', '-c') ? 'change:GPU の設定を変える' : x.has('-f') ? 'change:結果をファイルに書き込む' : 'read'), say: (/** @type {any} */ x) => (x.has('-r') ? `${x.has('-i') ? `番号が ${x.val('-i')} の ` : ''}GPU を動かし直す` : x.has('-L') ? 'NVIDIA の GPU の一覧を表示する' : x.has('-pl') ? `NVIDIA の GPU が使う電力を、${x.val('-pl')} ワットまでにする` : x.has('-pm', '-c') ? 'NVIDIA の GPU の設定を変える' : x.has('--query-gpu') ? `NVIDIA の GPU の、${x.val('--query-gpu')} を表示する` : null) });
  add('qemu-img', { cat: 'disk', sum: '仮想マシンのディスク（イメージのファイル）を作ったり、変えたりする', args: '', opts: '', does: 'read', subs: {
    create: { sum: '仮想マシンのディスクを作る', args: 'ファイル:path 大きさ?', given: ['仮想マシンのディスク {1} を作る', '大きさが {2} の、仮想マシンのディスク {1} を作る'], opts: '* -f =形式 | 形式を {v} にする（qcow2、raw など）\n* -b =ファイル:path | {v} との違いだけを持つものにする\n-F =形式 | -b のファイルの形式を {v} とする\n-o =設定 | 設定 {v} を付ける\n-q | 結果を表示しない', does: 'change' },
    info: { sum: '仮想マシンのディスクの、形式や大きさを表示する', args: 'ファイル:path', given: ['仮想マシンのディスク {1} の、形式や大きさを表示する'], opts: '* -f =形式 | 形式を {v} とする\n--output =形式 | {v} の形式で表示する（json など）\n--backing-chain | 元になっているものも、順に表示する\n-U --force-share | 使われているときも調べる', does: 'read' },
    convert: { sum: '仮想マシンのディスクを、別の形式に変えてコピーする', args: 'コピー元:path+ コピー先:path', given: [null, '仮想マシンのディスク {1} の形式を変えて、{2} にコピーする', null], opts: '* -f =形式 | コピー元の形式を {v} とする\n* -O =形式 | コピー先の形式を {v} にする\n* -c | 圧縮する\n* -p | 進み具合を表示する\n-o =設定 | 設定 {v} を付ける\n-n | コピー先を新しく作らずに、今あるものに書き込む', does: 'change' },
    resize: { sum: '仮想マシンのディスクの大きさを変える', args: 'ファイル:path 大きさ', given: [null, '仮想マシンのディスク {1} の大きさを {2} にする'], opts: '* --shrink | 小さくする（はみ出したデータは失われる）\n-f =形式 | 形式を {v} とする', does: 'change', say: (/** @type {any} */ x) => { const m = /^([+-])(.+)$/.exec(raws(x)[1] || ''); return m ? `仮想マシンのディスク ${x.arg(0)} を ${m[2]} だけ${m[1] === '+' ? '大きく' : '小さく'}する` : null; } },
    check: { sum: '仮想マシンのディスクに誤りがないかを調べる', args: 'ファイル:path', given: ['仮想マシンのディスク {1} に誤りがないかを調べる'], opts: '* -r =範囲{leaks:むだな場所;all:見つけた誤り} | {v}を直す\n-f =形式 | 形式を {v} とする', does: when((x) => x.has('-r')) },
    snapshot: { sum: '仮想マシンのディスクの、スナップショット（ある時点の記録）を扱う', args: 'ファイル:path', opts: '* -l | 一覧を表示する\n* -c =名前 | {v} という名前で取る\n* -a =名前 | {v} の時点に戻す\n* -d =名前 | {v} を消す', does: when((x) => x.has('-c', '-a', '-d')), say: (/** @type {any} */ x) => { const f = x.args.length ? `仮想マシンのディスク ${x.arg(0)} ` : '仮想マシンのディスク'; return x.has('-c') ? `${f}のスナップショットを ${x.val('-c')} という名前で取る` : x.has('-a') ? `${f}を、スナップショット ${x.val('-a')} の時点に戻す` : x.has('-d') ? `${f}のスナップショット ${x.val('-d')} を消す` : `${f}のスナップショットの一覧を表示する`; } },
  } });
  add('fc-list', { cat: 'process', sum: '入っているフォントの一覧を表示する', args: '条件? 項目*', given: ['フォントのうち、{1} に合うものの一覧を表示する', '{1} に合うフォントの {2} を表示する', null], opts: '* -v --verbose | 詳しく表示する\n-f --format =形式 | {v} の形式で表示する\n-q --quiet | 何も表示せず、あるかだけを返す', does: 'read' });
  add('fc-cache', { cat: 'process', sum: 'フォントの一覧（すばやく探すための記録）を作り直す', args: '場所:path*', given: ['{*} のフォントの一覧（すばやく探すための記録）を作り直す'], opts: '* -f --force | 新しく見えるものも作り直す\n* -v --verbose | 途中でしていることも表示する\n-r --really-force | 今ある記録をすべて消してから作り直す\n-s --system-only | システムのフォントだけを調べる', does: 'change' });
  add('createuser', { cat: 'db', sum: 'PostgreSQL に、ユーザー（ロール）を作る', args: '名前?', given: ['PostgreSQL に、ユーザー {1} を作る'], does: 'change', opts: '* -s --superuser | 何でもできる管理者にする\n* -P --pwprompt | パスワードを聞いて付ける\n* -d --createdb | データベースを作れるようにする\n* -r --createrole | ユーザーを作れるようにする\n-S --no-superuser | 管理者にしない（書かなくても同じ）\n-D --no-createdb | データベースを作れないようにする（書かなくても同じ）\n-R --no-createrole | ユーザーを作れないようにする（書かなくても同じ）\n--interactive | 足りないことを聞く\n-e --echo | サーバーに送る SQL を表示する\n-h --host =相手:host | {v} につなぐ\n-p --port =ポート:num | ポート {v} につなぐ\n-U --username =ユーザー | ユーザー {v} としてつなぐ' });
  add('dropuser', { cat: 'db', sum: 'PostgreSQL から、ユーザー（ロール）を消す', args: '名前?', given: ['PostgreSQL から、ユーザー {1} を消す'], does: 'change', opts: '* -i --interactive | 消す前に確かめる\n* --if-exists | ないときも、エラーにしない\n-e --echo | サーバーに送る SQL を表示する\n-h --host =相手:host | {v} につなぐ\n-p --port =ポート:num | ポート {v} につなぐ\n-U --username =ユーザー | ユーザー {v} としてつなぐ' });
  add('clamscan', { cat: 'service', sum: 'ウイルスが入っていないかを調べる', args: '場所:path*', given: ['{*} に、ウイルスが入っていないかを調べる'], does: when((x) => x.has('--remove', '--move', '--copy', '-l')), opts: '* -r --recursive | 中のディレクトリもたどる\n* -i --infected | 見つかったものだけを表示する\n* --remove | 見つかったものを消す\n* --move =場所:path | 見つかったものを {v} に移す\n--copy =場所:path | 見つかったものを {v} にコピーする\n-l --log =ファイル:path | 記録を {v} に書き込む\n--exclude =パターン | 名前が {v} に合うファイルは調べない\n--exclude-dir =パターン | 名前が {v} に合うディレクトリは調べない\n--bell | 見つかったら音を鳴らす\n-d --database =場所:path | ウイルスの情報を {v} から読む' });
})(typeof window !== 'undefined' ? window : globalThis);
