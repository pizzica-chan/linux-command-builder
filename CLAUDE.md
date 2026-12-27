# このプロジェクトのルール

## PowerShell 版への横展開

このツールをもとにした PowerShell 版があります。

https://github.com/pizzica-chan/powershell-command-builder

開発や調査の中で分かったことのうち、PowerShell 版にも横展開が必要なものは、作業の報告の中でユーザーに伝えてください。

- 特に関係しやすい所
  - 画面：`app.js`、`dom.js`、`complete-app.js`、`kind-app.js`、`local-html.js`、`index.html`、`style.css`。両方に同じ名前のファイルがあり、同じコードが多く残っている
  - AWS CLI、`git`、`docker` など、両方で説明しているコマンドの事実
  - 参照のみか変更ありか、注意、説明の文の考え方。コードは別だが、同じ誤りがあるかもしれない
- 伝えなくてよいもの：bash や zsh の文法、Linux だけのコマンドのように、こちらにしか関係しないこと
- 伝える前に、できれば PowerShell 版のコードを読んで、同じことが当てはまるかを確かめる。確かめていないときは、そう書く
- 伝える内容：何が分かったか、こちらではどう直したか、PowerShell 版のどのファイルに当てはまるか
- PowerShell 版を直すのは、ユーザーに頼まれてから
