/*
 * 「参照のみ」か「変更あり」かの判定を確かめる。使い方: node tools/test/effect.js
 * 1. 辞書のすべてのコマンドとサブコマンドが、effect.js の RULES にあるか
 * 2. 決まったコマンドの判定を、書いてある答えと比べる
 * 3. オプションで判定が入れ替わるとき、要約の文も変わるか
 */
'use strict';
require('./load.js');
const { COMMANDS } = globalThis.CommandDict;
const { RULES, summary } = globalThis.CommandEffect;
const { specPath } = globalThis.CommandAnalyze;
const { explain, looksCron } = globalThis.CommandExplain;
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
  read: `git branch --merged main | git branch --contains abc | git branch --no-merged | git tag --contains abc | git tag -v v1 | git config --get-regexp a | git config list | git config get a.b | git commit --dry-run | git pull --dry-run | git apply --numstat a | git diff --quiet | at -l | rpm -V a | tar -df a.tar | hwclock | mesg | ldconfig -p | xfs_repair -n /dev/a | exportfs | sgdisk -p /dev/a | tc qdisc show | bridge link | virsh list --all | zypper se a | pacman -Qi a | certbot renew --dry-run | strip --help | fc -l | chronyc sources | ntpdate -q a | smbclient -L a | semanage port -l | auditctl -l | prlimit -p 1 | xhost | unshare -n ls | bwrap --ro-bind / / ls | firejail --list | base32 a | uuencode a b | lpstat -t | pax -f a.tar | flock -n /tmp/a ls | aws s3 ls | aws s3 cp s3://a/b - | aws s3 sync a s3://b --dryrun | aws ec2 describe-instances | terraform plan | terraform fmt -check | helm list -A | helm upgrade a b --dry-run | gh pr list | gh api repos/a/b | kubectl drain a --dry-run=client | e2fsck -n /dev/a | sfdisk -l | run-parts --test /a | ar t a.a | dpkg-deb -c a.deb | lz4 -t a.lz4 | iostat 1 | mtr -r a | ipcs | chage -l a | apt-mark showhold | lvs | tune2fs -l /dev/sda1 | mount | parted -l | wipefs /dev/sda | update-alternatives --list java | psql -l | psql -c '\\dt' | psql -d a -c '\\d users' | psql -c 'select 1' | psql -c 'explain analyze select 1' | psql --csv -c "select 'x''; delete from t'" | pg_dump a | pg_restore -l a.dump | pg_restore a.dump | pg_dumpall -g | pg_isready
    sqlite3 a.db .tables | sqlite3 a.db 'select * from t' | sqlite3 a.db .dump | sqlite3 a.db 'pragma table_info(t)' | sqlite3 -readonly a.db | sqlplus -V | mongosh --eval 'db.a.find().limit(5)' | mongosh --eval 'show dbs' | mongosh --eval 'db.a.countDocuments({x:"drop("})' | mongodump --archive | mongorestore --dryRun
    mysqladmin ping | mysqladmin -u a -p status | valkey-cli GET a | valkey-cli --scan --count 10 | valkey-cli SLOWLOG GET 10 | jps -l | jstack 1 | jstat -gcutil 1 1000 | jmap -histo 1 | jcmd | jcmd 1 Thread.print | jcmd 1 GC.heap_info | jinfo -flag MaxHeapSize 1
    svn log -l 5 | svn diff -c 1 | svn info | svn merge --dry-run ^/trunk | kubectl get pods -A | kubectl logs -f a | kubectl exec a -- ls | kubectl apply -f a.yml --dry-run=client | kubectl delete pod a --dry-run=server | kubectl config view | kubectl config current-context | kubectl rollout status deploy/a
    npm ls | npm outdated | npm audit | npm run | node -v | mvn -v | route -n | getenforce | docker context ls | docker compose ls | pstree -ap 1 | lsof +L1 | lsof -i :80
    ls -la | cat /etc/passwd | grep -rn foo . | find . -name x | ls 2>/dev/null | ls > /dev/null 2>&1 | tar tzf a.tgz | tar -c dir | gzip -c a | sed -n 1,5p f | sed 's/w x/y/' f | awk '{print $1}' f | awk '$3 > 5 {print $1}' f
    sort a | tee | tee /dev/null | rsync -avn a b | curl https://a.example/ | curl -s -o /dev/null https://a.example/ | curl -G -d a=1 https://a.example/ | curl -X GET https://a.example/ | wget -qO- https://a.example/
    bind -p | hash | trap -l | declare -p | umask | set | alias | hdparm -W /dev/a | wipefs /dev/a | wipefs -n -a /dev/a | xsel
    git status | git branch -a | git branch | git tag | git config --get user.name | git config user.name | git clean -n | git stash list | docker ps -a | docker compose logs -f | systemctl status x | journalctl -u x | crontab -l
    ip a | ip addr show eth0 | ip r get 1.1.1.1 | iptables -L -n | ufw status | rpm -qi bash | rpm -ivh --test a.rpm | dpkg -l | apt list --installed | apt-get install -s x | dnf search x | mount | fdisk -l | date +%F | date -d yesterday
    mysql -e 'select 1' db | mysql -e "SHOW TABLES; SELECT ';drop table x'" db | mysqldump db | redis-cli GET a | redis-cli --scan | redis-cli CONFIG GET maxmemory | redis-cli SORT a | redis-cli MEMORY USAGE a | java -version | kill -0 12 | kill -l | sudo ls /root | sudo -l
    find . -name x -exec grep -l y {} + | find . -print0 @ xargs -0 wc -l | bash -n a.sh | sh -c 'ls -l' | env | crontab -l @ grep x | openssl x509 -in a -noout -text | make -n | timeout 5 ping a | command -v ls | unzip -l a.zip | xxd a | uniq a | docker exec web ls | rm --help | dd if=a bs=1 count=1 | xz -l a.xz | git push -n`,
  shell: 'mesg n | bind -f ~/.inputrc | set +x | set -- a | hash -r | shopt -s extglob | cd /tmp | export A=1 | set -e | umask 022 | cd x && ls | history -c',
  change: `git branch -c a b | git branch --unset-upstream | git branch -dr origin/a | git tag -s v1 | git config --add a.b c | git config set a.b c | git config --unset-all a.b | git diff --output=a.txt | git symbolic-ref -d A | hdparm -S 120 /dev/a | hdparm -W 0 /dev/a | hdparm --security-erase p /dev/a | wipefs -o 0x438 /dev/a | xrandr --auto | hwclock -w | wall a | ldconfig | xfs_repair /dev/a | exportfs -ra | sgdisk -n 1:0:0 /dev/a | tc qdisc add dev a root netem | virsh start a | zypper in a | pacman -Syu | strip a | chronyc makestep | semanage port -a -t a -p tcp 80 | prlimit -p 1 --nofile=10 | xhost +a | unshare -n rm a | bwrap --bind / / rm a | firejail --net=none rm a | firejail --shutdown=a | lpr a | pax -rf a.tar | mknod a p | unlink a | adduser a | init 0 | mke2fs /dev/a | grub-mkconfig -o a | cmake --build a | aws s3 rm s3://a/b | aws s3 cp a s3://b/ | terraform plan -out=p | terraform apply p | terraform fmt | helm upgrade a b | gh pr merge 1 | gh api repos/a/b/issues -f title=x | gh api -X DELETE a | kubectl set image a b=c | flock /tmp/a rm b | sponge a | e2fsck /dev/a | badblocks -w /dev/a | ar rcs a.a b.o | pigz a | systemd-run rm a | start-stop-daemon -K -n a | apt-mark hold a | chage -M 9 a | setfacl -b a | lvextend -L +1G /dev/v/a | renice 5 1 | mkswap /s | swapoff -a | fallocate -l 1G a | update-alternatives --set java /a | wipefs -a /dev/sda | psql -c 'drop table t' | psql -c 'select 1' -c 'delete from t' | psql -c 'explain analyze delete from t' | psql -c 'explain (analyze, verbose) update t set a=1' | psql -c 'select * into b from a' | psql -c "select 'a\\'; delete from t --'" | psql -o a.txt -c 'select 1' | psql -c "\\copy t from 'a.csv'" | psql -c "\\copy t to 'a.csv'" | psql -c 'vacuum' | pg_dump -f a a | pg_restore -d a a.dump | dropdb a
    sqlite3 a.db 'delete from t' | sqlite3 a.db '.backup b.db' | mongosh --eval 'db.a.drop()' | mongosh --eval 'db.a.aggregate([{"$out":"b"}])' | mongodump | mongodump --archive=a.gz | mongorestore --drop | mysqladmin drop a | valkey-cli DEL a | valkey-cli FLUSHALL
    jmap -dump:format=b,file=a.hprof 1 | jcmd 1 GC.heap_dump a.hprof | jinfo -flag +HeapDumpOnOutOfMemoryError 1 | svn update | svn revert a | svn commit -m x | kubectl apply -f a.yml | kubectl delete pod a | kubectl exec a -- rm x | kubectl scale deploy/a --replicas=3 | kubectl rollout restart deploy/a | kubectl config use-context a
    npm install | npm ci | npm audit fix | mvn clean package | mvn deploy | route add default gw 10.0.0.1 | setenforce 0 | docker update -m 1g a | docker context use a | docker compose run app ls | fuser -k 80/tcp
    rm x | cp a b | ls > out.txt | ls >> out.txt | echo a &> x | find . -delete | find . -exec rm {} + | sed -i s/a/b/ f | sed -n 's/a/b/w out' f | sed '/x/w out' f | awk '{print > "out"}' f | tar xzf a.tgz | tar -czf a.tgz d | gzip a | gzip -k a
    sort -o a a | uniq a b | tee a.txt | ls @ tee -a x | rsync -a a b | curl -O https://a.example/x | curl -d a=1 https://a.example/ | curl -X DELETE https://a.example/1 | wget https://a.example/ | git commit -m x | git commit -n -m x | git branch new | git tag v1 | git config user.name x | git push
    git fetch | git stash | docker run x | docker rm x | systemctl restart x | crontab -r | crontab f | crontab -e | ip addr add 10.0.0.1/24 dev eth0 | ip link set eth0 up | iptables -F | ufw allow 80 | rpm -ivh a.rpm | apt update | dnf install x | mount /dev/sda1 /mnt | date -s 10:00
    mysql -e 'delete from t where id=1' db | mysql -e 'select 1; drop table t' | redis-cli DEL a | redis-cli CONFIG SET a 1 | redis-cli SORT a STORE b | kill 12 | kill -9 12 | sudo rm x | sh -c 'rm x' | ls @ xargs rm | (ls; pwd) > f | for i in a; do ls; done > f | echo $(rm x) | nohup ls | dd if=a of=b | touch a
    0 5 * * * /bin/rm x | if ls; then rm x; fi | openssl genrsa -out k 2048 | ssh h rm x | time rm x | unzip a.zip | mktemp | split a | ssh-keygen -t ed25519 | watch -n 1 'rm x' | cat a >| b | docker exec web rm x`,
  maybe: `m4 a | ed a | gdb a | unshare -n | firejail | fc -s | sudoedit a | edquota a | runuser -l a -c b | curl $CURL_OPTS http://a | ls "\${opts[@]}" | aws iam help-me | run-parts /a | nsenter -t 1 -a | autossh a | psql | psql -f a.sql | psql -c '\\i a.sql' | psql -c 'begin' | sqlite3 a.db | sqlplus / as sysdba | mongosh | mongosh --eval 'load("a.js")' | mongosh --eval 'db.runCommand({x:1})' | valkey-cli | jcmd 1 Foo.bar | npm run build | npm test | npx eslint . | node a.js | mvn exec:java | kubectl exec -it a -- bash | kubectl port-forward a 80
    ./deploy.sh | foo | bash a.sh | curl https://a.example/ @ sh | ssh host | sudo -i | make | java -jar a.jar | mysql db | redis-cli | vi a | $CMD x | ls --unknown-option | eval "$X" | systemctl foo | mysql -e "$SQL" | awk '{system("rm " $1)}' f | awk -f a.awk f | source a.sh | xargs | sed -f a.sed f | ls --zzz`,
};
let count = 0;
for (const [want, text] of Object.entries(CASES)) {
  for (const raw of text.split(/ \| |\n/)) {
    const src = raw.trim().replace(/ @ /g, ' | ');
    if (!src || (src === 'xargs' && want === 'maybe')) continue;
    const e = explain(src, { cron: looksCron(src) });
    const got = summary(e.commands, e.asts);
    count++;
    if (!got || got.level !== want) { bad++; console.log(`違う: ${src}  → ${got && got.level}（正しくは ${want}）`, got && got.what); }
  }
}
// オプションを付けて「参照のみ」と「変更あり」が入れ替わるなら、要約の文も変わっていないといけない
let flips = 0;
{
  const KIND = { path: 'p.txt', num: '5', host: 'h', port: '80', url: 'http://h', cmd: 'ls', script: 'ls', perm: '644', owner: 'u', signal: 'TERM' };
  const sample = (a, n) => (a.choices && a.choices.length ? a.choices[0].value : a.kind === 'path' ? `p${n}.txt` : KIND[a.kind] || `v${n}`);
  // 必ず一緒に書くものがそろっていない、書きかけの形
  const HALF = /^(?:dd |git branch -f |git tag -[amfF] |exportfs -o )/;
  const run = (src) => { const e = explain(src); const g = summary(e.commands, e.asts); return e.steps.length && g ? { text: e.steps[0].text, level: g.level } : null; };
  const seen = new Set();
  const walk = (spec, name) => {
    if (seen.has(spec)) return;
    seen.add(spec);
    if (spec.subMap) for (const [n, sub] of spec.subMap) walk(sub, `${name} ${n}`);
    const roles = Array.isArray(spec.roles) ? spec.roles : [];
    const args = roles.filter((r) => !r.optional || r.many).map((r, k) => sample(r, k + 1)).join(' ');
    for (const a of new Set(['', args])) {
      const base = run(`${name} ${a}`);
      if (!base || base.level === 'maybe') continue;
      for (const o of spec.optList || []) {
        const n = o.names[0];
        const src = `${name} ${!o.arg || o.arg.optional ? n : n.startsWith('--') ? `${n}=${sample(o.arg, 9)}` : `${n} ${sample(o.arg, 9)}`} ${a}`;
        const got = run(src);
        if (!got || got.level === 'maybe' || got.level === base.level) continue;
        flips++;
        if (got.text === base.text && !HALF.test(src)) { bad++; console.log(`違う: 判定が ${base.level} から ${got.level} に変わるのに、要約が同じ: ${src}`); }
      }
    }
  };
  for (const [n, spec] of COMMANDS) walk(spec, n);
}
console.log(`オプションで判定が変わるもの: ${flips} 通り`);
console.log(`判定: コマンド ${paths.size} 種類、例 ${count} 件`);
console.log(bad ? `${bad} 件が違う` : 'すべて合っている');
process.exit(bad ? 1 : 0);
