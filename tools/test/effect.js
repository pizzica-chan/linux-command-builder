/*
 * 「参照のみ」か「変更あり」かの判定を確かめる。使い方: node tools/test/effect.js
 * 1. 辞書のすべてのコマンドとサブコマンドが、effect.js の RULES にあるか
 * 2. 決まったコマンドの判定を、書いてある答えと比べる
 */
'use strict';
require('./load.js');
const { COMMANDS } = globalThis.CommandDict;
const { RULES, summary } = globalThis.CommandEffect;
const { specPath } = globalThis.CommandAnalyze;
const { explain } = globalThis.CommandExplain;
let bad = 0;
const seen = new Set();
const go = (s) => {
  if (seen.has(s)) return;
  seen.add(s);
  if (!(specPath(s) in RULES)) { bad++; console.log(`判定がない: ${specPath(s)}`); }
  if (s.subMap) for (const x of new Set(s.subMap.values())) go(x);
};
for (const s of COMMANDS.values()) go(s);
const paths = new Set([...seen].map(specPath));
for (const k of Object.keys(RULES)) if (!paths.has(k) && !/^apt(?:-get)? /.test(k)) { bad++; console.log(`辞書にないものの判定がある: ${k}`); }

const CASES = {
  read: `ls -la | cat /etc/passwd | grep -rn foo . | find . -name x | ls 2>/dev/null | ls > /dev/null 2>&1 | tar tzf a.tgz | tar -c dir | gzip -c a | sed -n 1,5p f | sed 's/w x/y/' f | awk '{print $1}' f | awk '$3 > 5 {print $1}' f
    sort a | tee | tee /dev/null | rsync -avn a b | curl https://a.example/ | curl -s -o /dev/null https://a.example/ | curl -G -d a=1 https://a.example/ | curl -X GET https://a.example/ | wget -qO- https://a.example/
    git status | git branch -a | git branch | git tag | git config --get user.name | git config user.name | git clean -n | git stash list | docker ps -a | docker compose logs -f | systemctl status x | journalctl -u x | crontab -l
    ip a | ip addr show eth0 | ip r get 1.1.1.1 | iptables -L -n | ufw status | rpm -qi bash | rpm -ivh --test a.rpm | dpkg -l | apt list --installed | apt-get install -s x | dnf search x | mount | fdisk -l | date +%F | date -d yesterday
    mysql -e 'select 1' db | mysql -e "SHOW TABLES; SELECT ';drop table x'" db | mysqldump db | redis-cli GET a | redis-cli --scan | redis-cli CONFIG GET maxmemory | redis-cli SORT a | redis-cli MEMORY USAGE a | java -version | kill -0 12 | kill -l | sudo ls /root | sudo -l
    find . -name x -exec grep -l y {} + | find . -print0 @ xargs -0 wc -l | bash -n a.sh | sh -c 'ls -l' | env | crontab -l @ grep x | openssl x509 -in a -noout -text | make -n | timeout 5 ping a | command -v ls | unzip -l a.zip | xxd a | uniq a | docker exec web ls | rm --help | dd if=a bs=1 count=1 | xz -l a.xz | git push -n`,
  shell: 'cd /tmp | export A=1 | set -e | umask 022 | cd x && ls | history -c',
  change: `rm x | cp a b | ls > out.txt | ls >> out.txt | echo a &> x | find . -delete | find . -exec rm {} + | sed -i s/a/b/ f | sed -n 's/a/b/w out' f | sed '/x/w out' f | awk '{print > "out"}' f | tar xzf a.tgz | tar -czf a.tgz d | gzip a | gzip -k a
    sort -o a a | uniq a b | tee a.txt | ls @ tee -a x | rsync -a a b | curl -O https://a.example/x | curl -d a=1 https://a.example/ | curl -X DELETE https://a.example/1 | wget https://a.example/ | git commit -m x | git commit -n -m x | git branch new | git tag v1 | git config user.name x | git push
    git fetch | git stash | docker run x | docker rm x | systemctl restart x | crontab -r | crontab f | crontab -e | ip addr add 10.0.0.1/24 dev eth0 | ip link set eth0 up | iptables -F | ufw allow 80 | rpm -ivh a.rpm | apt update | dnf install x | mount /dev/sda1 /mnt | date -s 10:00
    mysql -e 'delete from t where id=1' db | mysql -e 'select 1; drop table t' | redis-cli DEL a | redis-cli CONFIG SET a 1 | redis-cli SORT a STORE b | kill 12 | kill -9 12 | sudo rm x | sh -c 'rm x' | ls @ xargs rm | (ls; pwd) > f | for i in a; do ls; done > f | echo $(rm x) | nohup ls | dd if=a of=b | touch a
    0 5 * * * /bin/rm x | if ls; then rm x; fi | openssl genrsa -out k 2048 | ssh h rm x | time rm x | unzip a.zip | mktemp | split a | ssh-keygen -t ed25519 | watch -n 1 'rm x' | cat a >| b | docker exec web rm x`,
  maybe: `./deploy.sh | foo | bash a.sh | curl https://a.example/ @ sh | ssh host | sudo -i | make | java -jar a.jar | mysql db | redis-cli | vi a | $CMD x | ls --unknown-option | eval "$X" | systemctl foo | mysql -e "$SQL" | awk '{system("rm " $1)}' f | awk -f a.awk f | source a.sh | xargs | sed -f a.sed f | ls -Q`,
};
let count = 0;
for (const [want, text] of Object.entries(CASES)) {
  for (const raw of text.split(/ \| |\n/)) {
    const src = raw.trim().replace(/ @ /g, ' | ');
    if (!src || (src === 'xargs' && want === 'maybe')) continue;
    const e = explain(src);
    const got = summary(e.commands, e.asts);
    count++;
    if (!got || got.level !== want) { bad++; console.log(`違う: ${src}  → ${got && got.level}（正しくは ${want}）`, got && got.what); }
  }
}
console.log(`判定: コマンド ${paths.size} 種類、例 ${count} 件`);
console.log(bad ? `${bad} 件が違う` : 'すべて合っている');
process.exit(bad ? 1 : 0);
