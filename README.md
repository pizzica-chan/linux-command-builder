# Linuxコマンドビルダー

Linux のコマンドを画面で組み立て、内容を日本語で説明する静的 Web サイトです。コマンドを貼り付けて意味を確かめることも、項目を選んで新しく組み立てることもできます。シェルスクリプトを丸ごと貼り付けると、動く順番を図にして説明します。

コマンドは実行しません。入力した内容をサーバーに送る処理もありません。

## 使い方

ファイル一式を Web サーバーに置き、`index.html` を開きます。ビルドは要りません。`index.html` をファイルのまま開いても使えます。

### ローカル版（1 つの HTML ファイル）

公開しているサイトの右上にある「ローカル版をダウンロード」で、`linux-command-builder.html` を保存できます。CSS と JS をすべて埋め込んでいるので、インターネットにつながっていなくても、ブラウザで開くだけで使えます。

このファイルはボタンを押したときに `local-html.js` が公開中のファイルを読んで組み立てます。JS や CSS のファイルを足したときは、`index.html` に書けばローカル版にも入ります。

### 機能

- 「コマンド」の欄：コマンドを貼り付けるか、直接書きます。部品の種類ごとに色を分け、書き方に誤りがあれば知らせます。手順書などから写したときの行頭の `$` は外します
- bash と zsh の書き方：普通は bash として読みます。`${(U)x}`、`*(.om[1])`、`setopt` のように zsh だけの書き方があるか、1 行目に `#!/bin/zsh` とあれば、zsh として読み、そのことを知らせます
- Tab キーでの補完（「コマンド」と「スクリプト」）：端末と同じように、書きかけのコマンド、サブコマンド、オプション、その値、変数、`then` や `done` などの構文の言葉の続きを補います。候補が 2 つ以上あるときは、日本語の説明を付けた一覧を出します（Tab か ↑↓ で選んで Enter）。スマートフォンでは「候補」のボタンを使います。スクリプトでは、行の頭の Tab は字下げになります。行を選んで Tab を押すと、まとめて字下げします（Shift+Tab で戻します）。Esc のあとの Tab は、次の欄へ移ります。マシンの中のファイルの名前は見えないので、`/etc/hosts` のようによくある場所だけを出します
- 種類の表示：入力欄や図のコードにマウスを乗せると、そこがコマンド、オプション、変数、文字列などのどれなのかを、意味と一緒に出します。スマートフォンでは、文字を押すと出ます。画面の上の「文字の種類を表示」で、出すかどうかを切り替えられます
- 「意味」の欄：コマンドがすることを順に並べた要約（ひとことで）と、オプションや引数ごとの説明（詳しく）を出します。項目にマウスを乗せるか押すと、上のコマンドの対応する部分に色が付きます
- 「変更あり」の表示：コマンドがファイルや設定などを変えるかどうかと、何が変わるかを出します（下の「変更が起きるか」）
- 注意の表示：元に戻せない操作（`rm -rf` など）と、思ったとおりに動かないことが多い書き方（引用符のない `find -name *.log` など）を知らせます
- 「組み立てる」の欄：コマンドを目的の言葉（圧縮、ポートなど）で探して選び、オプションに印を付け、値を入れると、上のコマンドが書き換わります。空白や記号の入った値は引用符で囲みます。パイプや `&&` でのつなぎ、ファイルへの書き込み、`sudo` もボタンで付けられます。貼り付けたコマンドの続きを組み立てることもできます
- 使用例：コマンドやオプションにマウスを乗せると、種類と意味の下に、使用例と、それが何をするかを 1 つ出します。「組み立てる」の欄では、「使用例」や、オプションの右の「例」を押すと、使用例と、それが何をするかを出し、選ぶと、確認のあとで上のコマンドと入れ替わります。Tab キーの候補では、選んでいるものの使用例を、一覧の下に出します。見にくくならないように、使用例は、乗せるか押したときだけ出します。あまり使わないオプションには、使用例のないものもあります
- 「やりたいことから例を選ぶ」：よく使うコマンドの例を、目的の言葉、分類、変更が見つからないものかどうかで絞り込んで選べます
- 「エイリアスを登録」：`gs` を `git status` のように、自分の使っている短い名前を登録すると、中身のコマンドに置き換えて説明します。`~/.bashrc` の `alias` の行をまとめて貼り付けることも、登録したものを `alias` の行にしてコピーすることもできます
- 「共有」のボタン：今のコマンドを開く URL をコピーします。コマンドは URL の `#` より後ろに入るので、サイトのサーバーには送られません

「スクリプト」のタブ：

- スクリプトの中身を丸ごと貼り付けるか、ファイルを読み込むと、動く順番を上から下への図にします。`if` や `case` は枝分かれ、`for` や `while` は囲みで表し、箱ごとに日本語の説明を付けます
- 変更が起きる箱には印を付け、変更が起きる所、危険な操作、受け取る引数、スクリプトの中で決めていない変数を、上にまとめて出します
- 関数を呼ぶ箱では、その場で関数の中身を開けます
- `for` の囲みには、繰り返しに使う値がどこから来るか（その行に書いた値か、何行目で値を入れた変数か）を出します
- スクリプトがほかのスクリプトを呼ぶときは、つながりを線で結んだ図を出します。`source` で読み込むものと、別に動かすものは、線の種類を分けます。まだ貼り付けていないスクリプトは点線の箱になり、押すと中身を足せます
- 箱の「詳しく」を押すと、その文を「コマンド」のタブで開き、オプションごとの説明を見られます

「cron」のタブ：

- `0 9 * * 1-5 コマンド` のような、cron の設定に書く行を貼り付けると、いつ動くかを文で説明し、次に動く日時を出します。`crontab -e` で開く画面や `/etc/crontab` に書く行で、シェルに打つコマンドではないので、タブを分けています。「コマンド」のタブに貼り付けたときは、コマンドではないことを知らせます

書きかけのコマンド、スクリプト、cron の行はタブを閉じるまでブラウザの中に残します。パスワードなどが入ることがあるので、アドレス欄には自動で入れません。登録したエイリアスは、このブラウザの中（localStorage）に、消すまで残します。種類の表示を切ったことも、同じ所に残します。

## 対応しているコマンド

1041 のコマンドと、1567 のサブコマンド（`git commit`、`docker run`、`kubectl get` など）です。coreutils、bash と zsh の組み込みコマンド、POSIX にあって今の Linux で使うもの、資格試験（LPIC と LinuC のレベル 1）の範囲のコマンドは、今の Linux で使わないものを除いて入っています。

| 分類 | コマンド |
|---|---|
| ファイルとディレクトリ | ls cp mv rm mkdir rmdir ln touch stat tree mktemp basename dirname realpath readlink truncate shred install rename chattr など |
| 探す | find locate which whereis rg fd など |
| 中身を見る | file cat tac zcat nl less more head tail od xxd hexdump strings vi など |
| 文字を加工する | grep sed awk sort uniq cut tr paste join column wc tee xargs diff cmp comm split iconv nkf dos2unix jq yq xmllint md5sum sha256sum base64 pr col ed など |
| 圧縮と展開 | tar gzip gunzip bzip2 xz zip unzip zstd 7z cpio compress pax など |
| プロセスとメモリ | ps top htop pgrep pidof pstree pkill kill killall nohup nice renice timeout watch time free uptime vmstat iostat sar lsof fuser taskset lscpu lsmod modprobe modinfo lsns virsh など |
| サービスと予定 | systemctl journalctl service nginx apachectl shutdown reboot crontab at logrotate timedatectl sysctl dmesg init hwclock chronyc lpr lpstat など |
| ネットワーク | curl wget ssh scp sftp rsync ssh-keygen ping traceroute mtr ip ss netstat route arp dig nslookup nc nmap telnet tcpdump nmcli ufw firewall-cmd iptables tc smbclient showmount postfix certbot ab など |
| ユーザーと権限 | chmod chown chgrp sudo su visudo useradd usermod userdel gpasswd passwd chage id who last lastlog getent setfacl getenforce adduser wall write faillock semanage など |
| ディスク | du df ncdu mount umount findmnt lsblk blkid fdisk parted mkfs dd fsck pvs vgs lvs lvextend resize2fs xfs_growfs mdadm smartctl quota repquota xfs_repair btrfs grub-install など |
| ソフトウェアの導入 | apt apt-get dpkg dnf yum rpm apk snap pip zypper pacman aptitude dpkg-reconfigure ldconfig conda gem など |
| データベース | mysql mysqldump mysqladmin mysqlbinlog psql pg_dump pg_restore sqlite3 sqlplus expdp impdp lsnrctl mongosh mongodump mongorestore redis-cli valkey-cli など |
| 開発 | git svn docker podman docker-compose kubectl java javac jar keytool jstack jcmd jmap jstat mvn gradle npm npx node python3 perl php gcc openssl gpg make cmake gdb nm strace go cargo terraform ansible-playbook aws など。クラウドの gcloud az gsutil pulumi cdk、公開の firebase vercel netlify fly、ほかに brew nerdctl lxc qm duckdb など |
| シェルの機能 | echo printf cd export source set alias history env test read bash date bc man help tmux など。zsh だけのものは setopt autoload bindkey zstyle print whence zmv など。パイプ、リダイレクト、変数、`if`、`for`、`while`、関数などの構文も読めます |

辞書にないコマンドとオプションは「説明はまだありません」のように出し、意味を推測しません。

## 変更が起きるか

| 表示 | 意味 |
|---|---|
| 変更は見つからず | ファイル、設定、動いているプロセス、送り先への変更が、書いた文字からは見つからない。変わらないことを保証するものではない |
| シェルの中だけ変わる | `cd` や `export` のように、今のシェルの中だけが変わる |
| 変更あり | 変更が起きることがある。何が変わるかも出す |
| 場合による | スクリプトの中身や、つないだ先でする操作などによるので、コマンドの文字だけでは決められない |

同じコマンドでも、オプションや引数を見て決めます（`sed` では見つからず、`sed -i` は変更あり。`crontab -l` では見つからず、`crontab -r` は変更あり）。`>` での書き込みと、`sudo`、`xargs`、`sh -c`、`find -exec`、`$( )` などの中で動くコマンドも調べます。`mysql -e`、`psql -c`、`sqlite3` は SQL の文、`redis-cli` と `valkey-cli` は送るコマンド、`mongosh --eval` は呼び出すメソッドの名前で決めます。

アクセスした時刻の更新や、接続先のアクセスログへの記録のように、読むだけの操作でも起きることは変更に数えていません。`GET` の要求で相手のデータが変わる作りのサーバーも見分けられません。

`less`、`man`、`top` のように見るための画面を開くものは、そのままの使い方で決めて、変更は見つからないものにしています。開いたあとのキーの操作でプロセスを止めることや、ほかのコマンドを動かすこともできますが、それは数えていません。`vi` のように書き換えるための画面を開くものは、場合によるにしています。関数は、作るだけでは中身が動きませんが、動かしたときに起きることが分かるように、中身で決めています。

## 説明の正しさの確かめ方

- オプションの名前と、値を取るかどうかは、Ubuntu 24.04 のマニュアル（`man`）と照らし合わせています（`tools/man-check/`）。マニュアルにあって辞書にないオプションは、名前だけを `option-names.js` に入れ、「説明はまだありません」と出すのに使います。説明の文はすべて自作で、マニュアルの文は入れていません
- macOS や BSD、Alpine Linux（BusyBox）では、同じ名前のオプションでも意味が違うことがあります
- 構文の読み取りは、本物の bash と zsh の判定と照らし合わせています（`tools/test/parse-bash.js`、`tools/test/parse-zsh.js`）。csh、fish、PowerShell の書き方は読めません

## ファイル

| ファイル | 中身 |
|---|---|
| `index.html`、`style.css` | 画面と見た目（OS の設定に合わせてダークモードにも切り替わる） |
| `own.js`、`own.css` | PowerShell 版と同じ中身のファイルから使う、こちらだけの決まりと見た目 |
| `tools/shared/` | PowerShell 版への横展開の漏れを見つける道具。使い方は `CLAUDE.md` |
| `app.js` | 「コマンド」のタブの動き。入力欄のコマンドの文字列だけを元にして、説明と「組み立てる」の欄を描く |
| `script-app.js` | 「スクリプト」のタブの動き。図を描く |
| `flow.js` | スクリプトを読んで、流れの図のもとになる木と、スクリプトどうしのつながりを作る |
| `script-examples.js` | スクリプトの例 |
| `dom.js` | どのタブでも使う、HTML を作る関数、知らせ、コピー、色分け |
| `shell-parse.js` | コマンドを bash か zsh の文法で読んで木にする。どちらで読むかも、ここで決める |
| `commands/` | コマンドの辞書。書き方は `commands/base.js` の冒頭。`virsh` の操作ごとの引数の並びは `commands/virsh.js`。`virsh net-start` のように、操作の名前ごとに変わる文は `commands/acts.js` と `commands/acts-rare.js`、引数の呼び名と Tab キーで出す操作は `commands/words.js`。あまり使わない、ハードウェアやディスクの復旧などの道具は `commands/more.js`、クラウドの道具と、別に入れて使う開発の道具は `commands/cloud.js` |
| `commands/aws.js` | AWS CLI のサービスと操作の名前の一覧。PowerShell 版と同じファイル |
| `commands/brief.js` | 辞書のうち、注意を調べるのに要る分だけ。`node tools/test/brief.js --update` で作るので、直接は直さない。使うのは PowerShell 版だけで、この版の画面では読まない |
| `aws-check.js` | AWS CLI（`aws`）の注意のすべて。PowerShell 版と同じファイル |
| `commands/aws-options.js` | AWS CLI の、よく使う 22 サービスの操作ごとのオプションの名前の一覧（`tools/aws/options.js` で作る）。PowerShell 版と同じファイル |
| `option-names.js` | マニュアルにあるオプションの名前の一覧（`tools/man-check/check.py --write` で作る） |
| `aliases.js`、`alias-app.js` | 登録したエイリアスの読み書きと、登録する画面。説明での置き換えは `explain.js` がする |
| `command-info.js` | どの語がオプションで、どれがその値かを、辞書と照らし合わせて決める。PowerShell 版と同じファイル |
| `command-list.js` | `sudo` や `bash -c`、`$( )` の中で動くものまで、コマンドをすべて集める。PowerShell 版と同じファイル |
| `shell-scan.js` | `sed` の命令、SQL、シグナル、IPv6 のアドレス、見えない文字を読む小さな道具。PowerShell 版と同じファイル |
| `values.js` | オプションの値（権限の数字、日時の形、`sed` の編集の内容など）の意味を日本語にする |
| `zsh.js` | zsh だけの書き方（変数の `${(U)x}`、ファイルの条件 `*(.om[1])`、`setopt` の設定）の説明 |
| `explain.js` | 日本語の説明を作る |
| `cron.js`、`cron-app.js` | cron の行を読む。後者が「cron」のタブを出す |
| `risk.js` | 元に戻せない操作と、気を付けたほうがよい操作を、`rm` や `git` などのコマンドごとに見つける。PowerShell 版と同じファイル |
| `risk-rules.js` | コマンドの名前と引数だけで決まる注意の表。秘密のファイルを送るもの、`ssh -o ProxyCommand` のように設定の値が動くものも、ここで見る。PowerShell 版と同じファイル |
| `near-files.js` | `/etc/*` のような印に、大事なファイルが合うかと、`ln -s` で作ったリンクの先を調べる。PowerShell 版と同じファイル |
| `temp-dir.js` | `rm` で消すのが、`mktemp` で作った一時的な場所かを調べる。PowerShell 版と同じファイル |
| `danger.js` | 間違えやすい書き方を見つけて、`risk.js` の注意と合わせる |
| `alias-scope.js` | 同じ入力の中の `alias` が、どの行で、どの中身で効くかを答える。何が付いているかは `var-values.js` が調べる。PowerShell 版と同じファイル |
| `fed-run.js` | パイプや `<` で受け取ったもの、ダウンロードしたもの、変数の値が、コマンドとして動くかを調べる。PowerShell 版と同じファイル |
| `program-files.js` | `python3 f.py`、`awk -f f`、`make` などが読むファイルの中身を、`python3 -c '…'` のように、引数で渡す書き方に直す。直したものは、入力に書いたコマンドと同じように調べる。PowerShell 版と同じファイル |
| `inner-run.js` | `python3 -c` や `awk` のように、文字列で渡して動かすものの中身を調べて、注意を足す。PowerShell 版と同じファイル |
| `fd-flow.js` | 番号（標準入力の 0、`exec 3< f` の 3 など）が、どこにつながっているかを、1 つの表で調べる。PowerShell 版と同じファイル |
| `shell-text.js` | `${c#a}` や `${c:1:2}` のように、変数の値の一部を取り出したり書き換えたりする形を読む。PowerShell 版と同じファイル |
| `file-acts.js` | どのコマンドが、どのファイルを、どう変えるか（`cp`、`mv`、`ln`、`sed -i` など）と、`sed` などが、受け取った文字から何を出すかの表。PowerShell 版と同じファイル |
| `var-values.js` | 変数の値、`readonly`、今いる場所、エイリアス、`export` が、その場所でどうなっているかを調べる。PowerShell 版と同じファイル |
| `jumps.js` | `exit`、`return`、`break`、`continue`、`exec` で、次にどこへ進むかを読む。この判断は、すべてここに聞く。PowerShell 版と同じファイル |
| `memo.js` | 値の追い方で、一度調べた答えを覚えておく棚。どんなときの答えかの区別と、忘れることは、すべてここでする。PowerShell 版と同じファイル |
| `guards.js` | `if`、`while`、`case`、`&&` の条件が、変数の値をどう絞るかを読む。PowerShell 版と同じファイル |
| `effect.js` | 変更が起きるかを決める |
| `complete.js`、`complete-app.js` | Tab キーでの補完。前者が候補を探し、後者が一覧を出して入れる |
| `kinds.js`、`kind-app.js` | マウスを乗せた所が、コマンド、変数、文字列などのどれか。前者が調べ、後者が出す |
| `builder.js` | 「組み立てる」の欄の操作を、コマンドの文字列の書き換えにする |
| `examples.js` | 「やりたいこと」の例 |
| `usages.js` | コマンドとオプションの使用例。コマンドだけを 1 行に 1 つ書く。どのオプションの例かは辞書で読んで決め、説明には要約を使う |
| `local-html.js` | アプリ全体を 1 つの HTML ファイル（ローカル版）にまとめて、ダウンロードする |
| `favicon.svg`、`favicon.ico`、`apple-touch-icon.png` | アイコン。`.ico` と `.png` は `python tools/make_favicons.py` で作る（Pillow が要る） |

## 確かめる道具

| 道具 | 確かめること |
|---|---|
| `node tools/test/parse-bash.js` | 構文の誤りの判定と単語の分け方が、本物の bash と同じか（bash が要る） |
| `node tools/test/parse-zsh.js` | zsh として読んだときの誤りの判定が、本物の zsh と同じか。bash と zsh を見分けられるか（zsh がなければ、書いてある判定と比べる） |
| `node tools/test/builder.js` | 「組み立てる」の欄の書き換えと、引用符の付け方（bash が要る） |
| `node tools/test/effect.js` | 辞書のすべてのコマンドに、変更が起きるかの判定があるか。例の判定が合っているか |
| `node tools/test/brief.js` | `commands/brief.js` が今の辞書と合っているか。大きい辞書のときと、同じ注意が出るか |
| `node tools/test/cases.js` | 要約の文、判定、注意の文、中で動くコマンドの文が、読んで確かめた正解（`cases.tsv`）と同じか |
| `node tools/test/texts.js` | 辞書のすべてのオプションで、説明の文が崩れないか（値がまだないときも） |
| `node tools/test/usages.js` | 使用例（`usages.js`）が、辞書で正しく読めるか。`--todo` を付けると、例のないコマンドとオプションを並べる |
| `node tools/test/vars.js` | 変数や配列の値の候補に、本物の bash で動かしたときの値が入っているか。でたらめに作ったスクリプトで調べる（bash が要る） |
| `node tools/test/words.js` | 「詳しく」の行の、引数の呼び名が、読んで確かめた正解（`words.tsv`）と同じか |
| `node tools/test/subst.js` | `$(コマンド)` と `` `コマンド` `` の中の説明と、位置 |
| `node tools/test/complete.js` | Tab キーでの補完。出した候補が、辞書のすべてのコマンドで、そのオプションとして読めるか |
| `node tools/test/typing.js` | 打っている途中の形でも、説明が止まらないか（`node tools/test/typing.js 種 本数`） |
| `node tools/test/kinds.js` | マウスを乗せた所の種類。例と正解のすべてのコマンドで、どの位置でも決まるか |
| `node tools/test/jumps.js` | `exit`、`break`、`readonly` への代入の失敗などで、次にどこへ進むか。抜け方と包み方の組み合わせ 1 万通りほどを、本物の bash、sh、zsh と比べる |
| `node tools/test/state.js` | 変数、`readonly`、今いる場所、エイリアスが、`if`、関数、`eval`、`sh -c` などのどこを通っても、本物の bash、sh、zsh と同じに読めるか。でたらめに作ったスクリプトで調べる（`node tools/test/state.js 種 本数`） |
| `node tools/test/alias.js` | 登録したエイリアスの置き換えが、本物の bash と同じか（bash が要る） |
| `node tools/test/ui.js` | 画面の操作。ローカル版を組み立てて開くので、ほかのファイルを読まずに動くことも確かめられる（jsdom が要る） |
| `node tools/test/flow.js` | スクリプトの分かれ道、繰り返し、関数、つながりの読み取りと、図の文 |
| `node tools/test/ui-script.js` | 「スクリプト」のタブの操作と図（jsdom が要る） |
| `npx -p typescript tsc -p tools/types` | TypeScript の型チェック。JS のまま、ファイルどうしで受け渡すものの形（`tools/types/types.d.ts`）と合っているかを調べる。何も出なければ合格 |
| `node tools/shared/all.js` | 環境を足さずに動くテストを、まとめて動かす。GitHub Actions でも、push のたびに動く |
| `node tools/shared/warnings.js --both` | 同じ入力に、PowerShell 版と同じ重さと種類の注意が出るか（`warnings.txt`）。`--both` を付けなければ、こちらだけを調べる |
| `node tools/shared/fd-bash.js` | 受け取ったものが動くときだけ、注意が出るか。つなぎ方を自動で組み合わせて、本物の bash と比べる（bash が要る） |
| `node tools/shared/split-shell.js` | 変数の値が、いくつの言葉に分かれるか。IFS や zsh の設定を組み合わせて、本物の bash と zsh に比べる（bash と zsh が要る） |
| `node tools/shared/mixes.js` | 変数が 2 つ以上あるとき、値の組み合わせをすべて調べているか。1 つずつ値を書いた行の注意と比べる |
| `node tools/shared/files.js` | PowerShell 版と同じ中身にしたファイルが、ずれていないか。隣のフォルダーになければ、GitHub の main と比べる |
| `node tools/shared/screen.js` | 同じ中身にした画面のファイルが、こちらで動くか（jsdom が要る） |
| `node tools/test/show.js 'コマンド'` | 説明を端末に出す |
| `python tools/man-check/check.py` | 辞書とマニュアルの照合（使い方はファイルの冒頭） |
| `node tools/aws/options.js` | AWS CLI の公式のリファレンスを読んで、`commands/aws-options.js` を作り直す（使い方はファイルの冒頭） |

## 対応していないこと

- コマンドの実行と、結果の表示
- `awk` や `jq` のプログラムの細かい説明（よく使う形だけを説明する）
- macOS、BSD、BusyBox だけにあるオプション
- `case` や関数などの制御構文を、「組み立てる」の欄で作ること（貼り付けて意味を見ることはできる）
