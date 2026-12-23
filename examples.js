/*
 * 「やりたいこと」から選ぶ例。name は目的、cmd はコマンド。cat は commands/base.js の分類
 * 目的で探せるように、name には探すときに使いそうな言葉を入れる
 */
(function (root) {
  'use strict';
  root.CommandExamples = [
    { cat: 'find', name: '名前でファイルを探す', cmd: "find . -type f -name '*.log'" },
    { cat: 'find', name: '7 日より前に更新したファイルを探す', cmd: "find /var/log -type f -name '*.log' -mtime +7" },
    { cat: 'find', name: '古いファイルをまとめて消す（先に一覧を確かめる）', cmd: "find /var/log -type f -name '*.gz' -mtime +30 -print" },
    { cat: 'find', name: '大きいファイルを大きい順に探す', cmd: "find . -type f -size +100M -exec ls -lhS {} +" },
    { cat: 'find', name: 'ファイルの中身から文字を探す', cmd: "grep -rn --include='*.java' 'TODO' src" },
    { cat: 'find', name: '見つけたファイルの中をまとめて調べる', cmd: "find . -name '*.xml' -print0 | xargs -0 grep -l 'select'" },

    { cat: 'file', name: '隠しファイルも含めて、詳しい一覧を見る', cmd: 'ls -lah' },
    { cat: 'file', name: 'ディレクトリごとコピーする', cmd: 'cp -a src/ backup/' },
    { cat: 'file', name: 'ディレクトリを同じ内容にそろえる（試すだけ）', cmd: 'rsync -avn --delete src/ backup/' },
    { cat: 'file', name: 'シンボリックリンクを付け替える', cmd: 'ln -sfn /opt/app-2.0 /opt/app' },

    { cat: 'view', name: 'ログを追いかけて見る', cmd: 'tail -F /var/log/syslog' },
    { cat: 'view', name: 'ログからエラーの行だけを前後も付けて見る', cmd: "grep -n -C 3 -i 'error' app.log" },
    { cat: 'view', name: 'ファイルの 100 行目から 120 行目を見る', cmd: "sed -n '100,120p' app.log" },

    { cat: 'text', name: '同じ行の数を数えて、多い順に並べる', cmd: "awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -n 10" },
    { cat: 'text', name: 'ファイルの中の文字を置き換える（元のファイルも残す）', cmd: "sed -i.bak 's/old/new/g' config.txt" },
    { cat: 'text', name: 'CSV の 2 列目だけを取り出す', cmd: "cut -d ',' -f 2 data.csv" },
    { cat: 'text', name: 'JSON から値を取り出す', cmd: "curl -s https://example.com/api/items | jq -r '.items[].name'" },

    { cat: 'archive', name: 'ディレクトリを圧縮する（tar.gz）', cmd: 'tar -czvf backup.tar.gz dir/' },
    { cat: 'archive', name: '圧縮したファイルを場所を決めて展開する', cmd: 'tar -xzvf backup.tar.gz -C /tmp' },
    { cat: 'archive', name: 'zip を文字化けしないように展開する', cmd: 'unzip -O cp932 data.zip' },

    { cat: 'process', name: '動いているプロセスを探す', cmd: 'pgrep -af java' },
    { cat: 'process', name: 'メモリを多く使っているプロセスを見る', cmd: 'ps aux --sort=-%mem | head -n 11' },
    { cat: 'process', name: 'ログアウトしても動き続けるように、裏で動かす', cmd: 'nohup ./batch.sh > batch.log 2>&1 &' },

    { cat: 'service', name: 'サービスの状態を見る', cmd: 'systemctl status nginx' },
    { cat: 'service', name: 'サービスの今日のログを見る', cmd: 'journalctl -u nginx --since today --no-pager' },
    { cat: 'service', name: '平日の朝 9 時に動かす（cron）', cmd: '0 9 * * 1-5 /opt/app/bin/report.sh >> /var/log/report.log 2>&1' },

    { cat: 'net', name: 'ポートを使っているプロセスを調べる', cmd: "sudo ss -ltnp 'sport = :8080'" },
    { cat: 'net', name: 'JSON を POST で送る', cmd: "curl -X POST -H 'Content-Type: application/json' -d '{\"name\":\"test\"}' https://example.com/api/items" },
    { cat: 'net', name: '応答の状態の番号だけを見る', cmd: "curl -s -o /dev/null -w '%{http_code}\\n' https://example.com/" },
    { cat: 'net', name: '踏み台を通して SSH でつなぐ', cmd: 'ssh -J user@bastion.example.com user@10.0.0.5' },
    { cat: 'net', name: '離れた所のデータベースに、手元のポートからつなぐ', cmd: 'ssh -N -L 13306:db.internal:3306 user@bastion.example.com' },
    { cat: 'net', name: '証明書の期限を調べる', cmd: 'openssl s_client -connect example.com:443 -servername example.com < /dev/null | openssl x509 -noout -dates' },

    { cat: 'user', name: 'スクリプトを実行できるようにする', cmd: 'chmod +x deploy.sh' },
    { cat: 'user', name: 'ユーザーをグループに加える', cmd: 'sudo usermod -aG docker alice' },

    { cat: 'disk', name: 'ディスクの空き容量を見る', cmd: 'df -h' },
    { cat: 'disk', name: '容量を使っているディレクトリを大きい順に見る', cmd: 'sudo du -xh --max-depth=1 /var | sort -rh' },

    { cat: 'package', name: 'パッケージを入れる（Ubuntu、Debian）', cmd: 'sudo apt update && sudo apt install -y nginx' },

    { cat: 'dev', name: 'コンテナを裏で動かす', cmd: 'docker run -d --name web -p 8080:80 -v "$PWD/html:/usr/share/nginx/html:ro" nginx' },
    { cat: 'dev', name: '動いているコンテナの中に入る', cmd: 'docker exec -it web bash' },
    { cat: 'dev', name: 'データベースのバックアップを取る（MySQL）', cmd: 'mysqldump -h db.example.com -u app -p --single-transaction mydb | gzip > mydb.sql.gz' },
    { cat: 'dev', name: 'Redis のキーを止めずに一覧で見る', cmd: "redis-cli -h redis.example.com --scan --pattern 'session:*' | head -n 20" },
    { cat: 'dev', name: 'Java のアプリをメモリの上限を決めて動かす', cmd: 'java -Xmx1g -jar app.jar' },
    { cat: 'dev', name: '直前のコミットを取り消す（変更は残す）', cmd: 'git reset --soft HEAD~1' },
    { cat: 'dev', name: 'コミットの履歴を枝分かれも付けて見る', cmd: 'git log --oneline --graph --all' },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
