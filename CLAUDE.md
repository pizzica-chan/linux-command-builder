# このプロジェクトのルール

## PowerShell 版への横展開

このツールをもとにした PowerShell 版があります。

https://github.com/pizzica-chan/powershell-command-builder

横展開の漏れは、両方のリポジトリに同じものを置いた `tools/shared/` で見つけます。両方を隣どうしのフォルダーに置いて動かします（下の「横展開のしかた」）。

開発や調査の中で分かったことのうち、PowerShell 版にも横展開が必要なものは、作業の報告の中でユーザーに伝えてください。

- 特に関係しやすい所
  - 画面：`app.js`、`complete-app.js`、`index.html`。両方に同じ名前のファイルがあり、同じコードが多く残っているが、中身は別なので、手で写す
  - AWS CLI、`git`、`docker` など、両方で説明しているコマンドの事実
  - 変更が起きるか、注意、説明の文の考え方。コードは別だが、同じ誤りがあるかもしれない
- 伝えなくてよいもの：bash や zsh の文法、Linux だけのコマンドのように、こちらにしか関係しないこと
- 伝える前に、できれば PowerShell 版のコードを読んで、同じことが当てはまるかを確かめる。確かめていないときは、そう書く
- 伝える内容：何が分かったか、こちらではどう直したか、PowerShell 版のどのファイルに当てはまるか
- PowerShell 版を直すのは、ユーザーに頼まれてから。それまでは、横展開の表に「PowerShell版：未対応（理由）」と書いておく。下の「同じ中身のファイル」は、片方だけ直すとテストが落ちるので、両方に入れる

### 横展開のしかた

注意を足したり直したりしたとき：

1. `tools/shared/warnings.txt` に、試す入力と、出るはずの注意を 1 行足す。書き方はファイルの冒頭にある
2. `node tools/shared/warnings.js --both` を動かす。もう片方で「違う」と出た行が、横展開の漏れになる
3. もう片方も直すか、違いの列に、違ってよい理由か「未対応」を書く。未対応の一覧は `--todo` で見られる
4. `node tools/shared/files.js --copy` で、表をもう片方に写す

変数の値、`readonly`、今いる場所（`cd`）、エイリアス、`export` のように、前の行で変わるものは、すべて `var-values.js` の 1 つの仕組みで追う。`readonly` や `cd` は、仮の名前（`lock:x`、`dir:` など）の変数として入れてある。別のファイルで、正規表現や専用の処理を足して追わない。別々に追うと、`if`、関数、`eval`、`sh -c` のどれかで漏れる。直したら、`node tools/test/state.js 種` を、種を変えて何回か動かす。

コマンドがファイルをどう変えるか（`mv`、`ln`、`sed -i`、`dd` など）と、受け取った文字から何を出すか（`sed`、`base64 -d` など）は、`file-acts.js` の表だけに書く。`env` や `find -exec` で包んだもの、`bash f` の中で書いたものも、`var-values.js` が中身を取り出して、同じ表で見る。包むものごとに書き足さない。ファイルの中身は `file:名前`、リンクの指す先は `link:名前` の変数として追う。直したら `node tools/test/files.js 種` を、種を変えて何回か動かす。

ファイルの中身は、どこまでも追うことはしない。読み取れない変え方は、分からない印（`var-values.js` の `UNREAD`）にしておけば、そのファイルを動かす所で「中身は、ここからは分かりません」と必ず知らせる。知らないコマンドの動きを当てるための処理は、足さない。入力の前からあったファイル（`bash deploy.sh` や、`cp x f` で写しただけのもの）は、`OLD` の印で分けていて、知らせない。

中身を見たかどうかは、見た所で、そのファイルの分からない印を `SEEN`（ダウンロードしたものは `SEEN_WEB`）に書き直して表す（`file-acts.js` の `looks` と、`var-values.js` の `perform` の `look`）。もとからあったファイルの `OLD` とは分ける。見たあとで書き足したり書き換えたりしたら、`unsee` で分からない印に戻す。中身を変える処理を足すときは、必ずこれを通す。チェックサムや署名で確かめたと数えるのは、正しい値がここで作ったものではないときだけ（`homemade`）。見たと数えるのは、中身のどの行も画面に出るときだけ。行の絞り込みかどうかは、名前で決めずに、見本の文を通して確かめる。`git clone` や、ダウンロードした `tar` から取り出したファイルのように、名前の分からないものは、取ってきたディレクトリの名前だけを `broughtFrom` に残しておき、その中のファイルを動かす所で知らせる。

もとからあったファイルから作ったものを知らせるかは、道具の名前ではなく、することの種類で決める。圧縮やアーカイブを戻すだけのものは、`cp` と同じで知らせない（`file-acts.js` の `PACKS` と `boxOf`）。復号や `base64 -d` のように、読めない形から作るものと、行を選んだり変えたりするものは、知らせる。版の付いた名前で取ってくるコマンドは `GETS`、置く場所を別に書くオプションは `DIR` に足す。辞書にないコマンドの出力先は、`var-values.js` の `OUTWARD` が、オプションの名前に入っている言葉で見分ける。

`var-values.js` で調べた答えを覚えるときは、`memo.js` の `table` を使う。自分で `Map` を作って覚えると、どの道を通ったときの答えかの区別や、消し忘れで誤る。たどる深さの限りで途中でやめた答えには、`memo.cut` で印を付ける。区別が足りているかは `node tools/shared/memo.js 種` で確かめる。

要約と注意の候補は、同じ所から集める。受け取った文字を動かすもの（`echo … | bash` など）は `fed-run.js` の `drinks` と `heard`、値の候補は `var-values.js` と `command-list.js` の `expand` を使う。食い違いは `node tools/shared/agree.js` で確かめる。

`exit`、`return`、`break`、`exec` などで次にどこへ進むかは、`jumps.js` に聞く。名前を並べた正規表現を、別に書かない。`command exit` や、引数のない `exec`、`( exit )` の扱いがずれる。`readonly` への代入の失敗で動かなくなる所は、`var-values.js` の `failures` が決める。直したら `node tools/test/jumps.js` を動かす。

語を続けて読む所は、`shell-parse.js` の `takeWord` を使い、null なら抜ける。`readWord` は 1 文字も進まないことがあるので、そのままくり返すと戻ってこない。`case`、`for`、`function` の言葉は、打っている途中だと null になる。直したら `node tools/test/typing.js` を動かす。

オプションや環境変数に書いたプログラムをツールが動かすものは、辞書の値の種類に `prog`（ファイルの名前を渡す）か `filter`（標準入力だけを渡す）と書く。環境変数は `risk-rules.js` の表に書く。判定と注意は、どちらも `RiskRules.programs()` から読む。PowerShell 版の要約（`unix-say.js`）も、同じ所から読む。それでも判定だけが見落としたときのために、「危険」の注意が出ていれば、画面には「変更は見つからず」と出さない（`RiskRules.doubt`）。

サブコマンドのオプションを、サブコマンドより前にも書けるコマンド（`svn -v log`）には、辞書に `early: 'any'` を付ける。`gh` や `kubectl` のように Cobra で作ったコマンドは、`commands/base.js` の `AHEAD` で決まり、本物の手順をそのまま写した `command-info.js` の `seek` で読む。その段にないオプションは、すぐ後ろの語を 1 つ読み飛ばすので、`gh --squash pr merge 1` はエラーになり、`gh --squash --auto pr merge 1` はマージする。`docker` の仲間は `steps`（上から順に読み、その段にないオプションはエラー）。どちらも「エラーになり、何もしない」と言い切るので、サブコマンドの集まり（`docker compose` など）に前から書けるオプションは、漏らさずに辞書か `globals` に書く。`docker`、`podman`、`nerdctl` は 1 つの辞書を使うので、どれに書けるかを `roots` に分けて書く。`bun` のように、`-` で始まらないはじめの語だけがサブコマンドになるものは `lead`、`npm` のように操作の名前を短く書けるものは `cmds` を付ける。`-h` で使い方を表示するだけのコマンドは、`base.js` の `TELLS` に名前を足す（マニュアルに `-h` のあるものは、足さなくてよい）。`--dry-run=false` のように `=` で打ち消せるコマンドは、`command-info.js` の `SWITCHES` に足す。説明のない共通のオプションは、名前と、値を取るかだけを `globals` に書く。どのサブコマンドでも同じオプションなら、上のコマンドに書いて `globalAnywhere` を付ける。`-P=d` の `=` は、多くのコマンドで値に入る。Go の Cobra で作ったコマンドは入らないので、`commands/base.js` の `COBRA` に名前を足す。

`*` や `?` がファイルの名前に広がるかは、`w.glob` ではなく `ShellScan.isWide` で調べる。`https://x.jp/f?v=1` は広がらない。

ダウンロード先を決めるオプションは、`file-acts.js` の `DIR`（置く場所）と `SAVE`（ファイルの名前）に、名前だけを書く。離した形や `=` の形は `valuesOf` が読む。`ansible` の部品は、同じことをするシェルのコマンドを `risk-rules.js` の `PARTS` に書く。`ansible` に付いてくる部品（`ansible.builtin`）と、`ansible.posix` のうち、マシンを変えるものは入れてある。

`sudo`、`xargs`、`command` などのあとの文には `far` の印が付き、シェルの関数として読まない。中の文を作るときは `command-info.js` の `nestWords` を使う。

`if` などの条件が値をどう絞るかは `guards.js` で読む。でたらめなスクリプトを作るテストの乱数は、`tools/shared/random.js` を使う。自分で掛け算の式を書くと、すぐに同じ並びに戻ることがある。

`tools/shared/files.txt` に並べた、同じ中身のファイル（画面の `dom.js` や `style.css`、シェルを読む `shell-parse.js`、`jumps.js`、`fd-flow.js`、`file-acts.js`、`var-values.js`、`memo.js`、`guards.js`、`alias-scope.js`、`fed-run.js`、`near-files.js`、`program-files.js`、コマンドごとの注意の `risk.js`、`risk-rules.js`、`inner-run.js`、`aws-check.js` など）を直したとき：

1. 片方だけの違いは、`own.js`、`own.css`、`tools/shared/app.js` に書く。この 3 つは、アプリごとに中身が違う
2. `node tools/shared/files.js --copy` で写し、両方で `node tools/shared/screen.js` と `node tools/shared/all.js` を動かす
   - `commands/` の辞書を直したら、先に `node tools/test/brief.js --update` を動かす。注意に要る分だけの辞書（`commands/brief.js`）を作り直す。直さないと、テストが落ちる
   - 注意の文は、Linux の言葉（「ディレクトリ」「マシン」）で書く。PowerShell 版は、`unix.js` が「フォルダー」「パソコン」に言い換えて出す
   - PowerShell 版だけの注意は、PowerShell 版の `unix-own.js` に書く
3. 両方を push する。push する前に `node tools/shared/files.js` を動かし、ずれがないことを確かめる

どちらかに push すると、GitHub Actions が、そのアプリのテスト（`node tools/shared/all.js`）と、もう片方の main とのずれを調べます（`.github/workflows/test.yml`）。

- `tools/shared/files.txt` のファイルを変えたら、両方を 10 分以内に続けて push する。順番はどちらが先でもよい。main では、ずれがなくなるのを 10 分まで待つ
- push したあとに、両方の実行結果が成功になったことを確かめる
- 間に合わずに落ちたときは、もう片方を push してから、落ちた実行を GitHub の画面でやり直す（Re-run jobs）
- jsdom などが要るテスト（`screen.js`、`ui.js`、`ui-script.js`）と、TypeScript の型チェックは、ここでは動かない。手元で動かす
