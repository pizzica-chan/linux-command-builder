/*
 * コマンドとオプションの使用例。マウスを乗せたときの説明、「組み立てる」の欄、Tab キーの候補で使う。
 * LIST には、実行できる形のコマンドだけを 1 行に 1 つ書く。どのコマンドのどのオプションの例かは、辞書で読んで決める。
 *   - 先に書いたものから使う。オプションの例には、ほかのオプションがいちばん少ないものを選ぶ
 *   - パイプの後ろのコマンドの例にするときは、頭に @名前 を付ける（@sort du -sh * | sort -h）
 *   - # で始まる行は見出し
 * 説明は書かない。explain.js が作る要約を使う。足したら node tools/test/usages.js で、正しく読めるかを確かめる
 */
(function (root) {
  'use strict';

  // 例の文を別に書かなくてよい、中身が同じコマンド。[書いた名前, 例を借りる名前]
  /** @type {[RegExp, string][]} */
  const SAME = [
    [/^docker-compose(?= |$)/, 'docker compose'],
    [/^docker container ls$/, 'docker ps'],
    [/^docker container (?=(?:run|exec|logs|stop|start|restart|kill|pause|unpause|rm|inspect|top|stats|cp|rename|attach|commit|diff|port|update|wait|create|export)$)/, 'docker '],
    [/^docker image (?=(?:build|pull|push|tag|history|save|load|import)$)/, 'docker '],
    [/^yum(?= |$)/, 'dnf'],
    [/^[ef]grep$/, 'grep'],
  ];
  // egrep と fgrep は、調べ方を選ぶオプションを重ねると、エラーになるか、意味が変わる
  const UNFIT = /^[ef]grep (?:.* )?-\w*[EFPG]/;

  const LIST = String.raw`
# ファイルと文字
ls -la
ls -lh /var/log
ls -ltr /var/log
ls -lhS
ls -R src
ls -ld /tmp
ls -A
ls -1 *.log
ls -F
ls -li
ls --color=auto
ls --sort=size
ls --time-style=long-iso -l
ls -l --group-directories-first
ls -I '*.bak'
ls -n
ls -sh
ls -X
ls -v
ls -lL /etc/localtime
ls -lZ /var/www
ll -h /var/log
ll -tr
ll -a
ll -S
ll -d /tmp
ll -R src
ll -l
la /etc/skel
la -lh
la -tr
la -S
la -d .ssh
la -R src
la -a
cp app.conf app.conf.bak
cp -r src/ backup/
cp -a /etc/nginx /root/nginx-backup
cp -ip app.conf /etc/app/
cp -uv *.txt /backup/
cp -n default.conf app.conf
cp -f new.conf app.conf
cp -t /backup a.txt b.txt
mv old.txt new.txt
mv *.log /var/backup/
mv -i report.txt docs/
mv -n a.txt docs/
mv -fv tmp.txt docs/
mv -t /backup a.txt b.txt
rm old.log
rm -r build/
rm -i *.txt
rm -I *.log
rm -fv core.1234
rm -d empty_dir
mkdir logs
mkdir -p /opt/app/logs
mkdir -m 700 ~/.ssh
mkdir -v backup
rmdir empty_dir
rmdir -p a/b/c
ln -s /opt/app-2.0 /opt/app
ln -sfn /opt/app-2.0 /opt/app
ln -sv /usr/bin/python3 ~/bin/python
ln data.txt data-link.txt
ln -sr ../shared/config.yml config.yml
touch new.txt
touch -c app.log
touch -d '2026-01-31 09:30' report.txt
touch -t 202601310930 report.txt
touch -r old.txt new.txt
file photo.jpg
file -b data.bin
file -i index.html
stat app.conf
stat -c '%a %U %n' *.conf
stat -f /
chmod 644 index.html
chmod +x deploy.sh
chmod -R u+rwX,go-w /var/www/html
chmod -v 600 ~/.ssh/id_ed25519
chmod --reference=a.txt b.txt
chown www-data:www-data index.html
chown -Rv app:app /opt/app
chgrp developers shared.txt
chgrp -R developers /srv/share
tree -L 2 /opt/app
tree -a -I 'node_modules|.git'
tree -d src
tree -P '*.java' src
tree -h
du -sh /var/log
du -h --max-depth=1 /var
du -ah /opt/app
du -ch *.log
du -xh --max-depth=1 /
du --exclude='*.log' -sh /opt/app
@sort du -sh * | sort -h
basename /var/log/app.log
basename -s .log /var/log/app.log
basename -a /tmp/a.txt /tmp/b.txt
dirname /var/log/app.log
realpath ../conf/app.conf
realpath -e app.conf
realpath --relative-to=/opt /opt/app/conf
readlink /opt/app
readlink -f /usr/bin/java
shred -u secret.txt
shred -vz -n 3 /dev/sdb
truncate -s 0 app.log
mktemp
mktemp -d
mktemp -d /tmp/app.XXXXXX
find . -type f -name '*.log'
find /etc -iname '*nginx*'
find /var/log -type f -name '*.log' -mtime +7
find . -mmin -30
find . -maxdepth 2 -type d
find /tmp -name '*.tmp' -delete
find . -type f -empty
find . -type f -size +100M -exec ls -lhS {} +
find . -name '*.sh' -exec chmod +x {} \;
find . -name '*.txt' -print0 | xargs -0 wc -l
find /home -user taro
find /srv -group developers
find . -perm -4000
find . -newer app.conf
find . \( -name '*.tmp' -o -name '*.bak' \) -print
find . -path './node_modules' -prune -o -name '*.js' -print
find . ! -name '*.txt'
find . -name '*.bak' -ok rm {} \;
find . -type f -printf '%s %p\n'
find / -xdev -name core
find . -mindepth 1 -type d
find . -regex '.*\.\(jpg\|png\)'
find . -type f -ls
find -L /opt -name '*.conf'
locate nginx.conf
locate -i readme
locate -c '*.log'
locate -l 10 nginx
locate -e app.conf
which python3
which -a python3
whereis nginx
whereis -b nginx
whereis -m nginx
tar -czvf backup.tar.gz dir/
tar -xzvf backup.tar.gz -C /tmp
tar -tf backup.tar.gz
tar -cjf backup.tar.bz2 dir/
tar -cJf backup.tar.xz dir/
tar --zstd -cf backup.tar.zst dir/
tar -caf backup.tar.xz dir/
tar -xpf backup.tar.gz
tar -xzf app.tar.gz --strip-components=1 -C /opt/app
tar -czf app.tar.gz --exclude='*.log' app/
tar -rf backup.tar new.txt
tar -uf backup.tar dir/
tar -df backup.tar
tar -xkf backup.tar
tar -xOf backup.tar dir/app.conf
tar -czhf backup.tar.gz dir/
tar -czf backup.tar.gz -T files.txt
tar -czf app.tar.gz -X exclude.txt app/
tar -I 'gzip -9' -cf backup.tar.gz dir/
tar -cf backup.tar -g snapshot.snar dir/
tar -xf backup.tar --wildcards '*.conf'
tar -czf app.tar.gz --exclude-vcs app/
tar -cf done.tar --remove-files done/
tar -cPf etc.tar /etc/hosts
tar --delete -f backup.tar old.txt
bsdtar -czvf backup.tar.gz dir/
bsdtar -xvf app.zip -C /tmp
bsdtar -tf backup.tar.gz
bsdtar -cjf backup.tar.bz2 dir/
bsdtar -cJf backup.tar.xz dir/
bsdtar -caf backup.zip dir/
bsdtar -czf app.tar.gz --exclude='*.log' app/
bsdtar -xf app.tar --include='*.conf'
bsdtar -xkf app.tar --strip-components=1
gzip access.log
gzip -k access.log
gzip -d access.log.gz
gzip -c access.log > access.log.gz
gzip -fv access.log
gzip -r logs/
gzip -l access.log.gz
gzip -9 access.log
gunzip access.log.gz
gunzip -k access.log.gz
gunzip -c mydb.sql.gz | mysql -u app -p mydb
gunzip -d access.log.gz
gunzip -fv access.log.gz
gunzip -r logs/
gunzip -l access.log.gz
bzip2 access.log
bzip2 -k access.log
bzip2 -d access.log.bz2
bzip2 -c access.log > access.log.bz2
bzip2 -f access.log
bunzip2 access.log.bz2
bunzip2 -k access.log.bz2
xz access.log
xz -kv access.log
xz -d access.log.xz
xz -dc access.log.xz | less
xz -l access.log.xz
xz -T 0 big.img
unxz access.log.xz
unxz -k access.log.xz
zip docs.zip a.txt b.txt
zip -r docs.zip docs/
zip -r app.zip app/ -x '*.log'
zip -j conf.zip /etc/nginx/nginx.conf
zip -qr docs.zip docs/
zip -er secret.zip docs/
unzip data.zip
unzip -l data.zip
unzip data.zip -d /tmp/data
unzip -o data.zip
unzip -n data.zip
unzip -q data.zip
unzip -O cp932 data.zip
unzip -p data.zip readme.txt
zstd big.log
zstd -d big.log.zst
zstd -c big.log > big.log.zst
zstd -T0 big.log
zstd --rm big.log
install -m 755 app.sh /usr/local/bin/
install -m 644 -o root -g root app.conf /etc/app/
install -d /opt/app/logs
install -D app.conf /etc/app/conf.d/app.conf
rename 's/\.txt$/.md/' *.txt
rename -n 's/old/new/' *.txt
rename -v 's/old/new/' *.txt
mkfifo /tmp/pipe
fallocate -l 1G /swapfile
ncdu /var
ncdu -x /
cat /etc/hosts
cat -n app.conf
cat -b app.conf
cat -A data.csv
cat a.txt b.txt > all.txt
tac app.log
nl app.conf
nl -b a app.conf
less /var/log/syslog
less -N app.conf
less -S data.csv
less +F app.log
less -i app.log
less -FX app.log
@less git log --color | less -R
more /etc/services
head -n 20 app.log
head -c 100 data.bin
head -q -n 1 *.csv
head -v -n 5 *.conf
tail -n 50 app.log
tail -f app.log
tail -F /var/log/syslog
tail -c 200 app.log
tail -n +2 data.csv
wc -l access.log
wc -w report.txt
wc -c data.bin
wc -m report.txt
grep -n error app.log
egrep -n error app.log
fgrep -n error app.log
grep -n -i error app.log
grep -rn 'TODO' src
grep -v '^#' app.conf
grep -E 'error|warn' app.log
grep -rl 'TODO' src
grep -c error app.log
grep -o '[0-9]*' data.txt
grep -w root /etc/group
grep -F '192.168.0.1' access.log
grep -A 3 -B 1 ERROR app.log
grep -C 3 ERROR app.log
grep -q error app.log && echo found
grep -rn --include='*.java' 'TODO' src
grep -rn --exclude='*.min.js' 'TODO' src
grep -rn --exclude-dir=node_modules 'TODO' .
grep -P '\d{4}-\d{2}' app.log
grep -e error -e warn app.log
grep -f words.txt app.log
grep -L TODO *.c
grep -m 5 error app.log
grep -h error *.log
grep -H error app.log
grep --color=auto error app.log
grep -s error *.log
grep -x yes answers.txt
@grep ps aux | grep nginx
zgrep -n ERROR app.log.gz
zegrep -n ERROR app.log.gz
zfgrep -n ERROR app.log.gz
zgrep -i error app.log.gz
zegrep -i error app.log.gz
zfgrep -i error app.log.gz
zgrep -v DEBUG app.log.gz
zegrep -v DEBUG app.log.gz
zfgrep -v DEBUG app.log.gz
zgrep -c ERROR app.log.gz
zegrep -c ERROR app.log.gz
zfgrep -c ERROR app.log.gz
zgrep -l ERROR *.gz
zegrep -l ERROR *.gz
zfgrep -l ERROR *.gz
zgrep -E 'ERROR|WARN' app.log.gz
zegrep -E 'ERROR|WARN' app.log.gz
bzgrep -n ERROR app.log.bz2
bzegrep -n ERROR app.log.bz2
bzfgrep -n ERROR app.log.bz2
bzgrep -i error app.log.bz2
bzegrep -i error app.log.bz2
bzfgrep -i error app.log.bz2
bzgrep -v DEBUG app.log.bz2
bzegrep -v DEBUG app.log.bz2
bzfgrep -v DEBUG app.log.bz2
bzgrep -c ERROR app.log.bz2
bzegrep -c ERROR app.log.bz2
bzfgrep -c ERROR app.log.bz2
bzgrep -l ERROR *.bz2
bzegrep -l ERROR *.bz2
bzfgrep -l ERROR *.bz2
bzgrep -E 'ERROR|WARN' app.log.bz2
bzegrep -E 'ERROR|WARN' app.log.bz2
xzgrep -n ERROR app.log.xz
xzegrep -n ERROR app.log.xz
xzfgrep -n ERROR app.log.xz
xzgrep -i error app.log.xz
xzegrep -i error app.log.xz
xzfgrep -i error app.log.xz
xzgrep -v DEBUG app.log.xz
xzegrep -v DEBUG app.log.xz
xzfgrep -v DEBUG app.log.xz
xzgrep -c ERROR app.log.xz
xzegrep -c ERROR app.log.xz
xzfgrep -c ERROR app.log.xz
xzgrep -l ERROR *.xz
xzegrep -l ERROR *.xz
xzfgrep -l ERROR *.xz
xzgrep -E 'ERROR|WARN' app.log.xz
xzegrep -E 'ERROR|WARN' app.log.xz
zstdgrep -n ERROR app.log.zst
zstdgrep -i error app.log.zst
zstdgrep -v DEBUG app.log.zst
zstdgrep -c ERROR app.log.zst
zstdgrep -l ERROR *.zst
zstdgrep -E 'ERROR|WARN' app.log.zst
zgrep -w root app.log.gz
zgrep -A 3 -B 1 ERROR app.log.gz
zgrep -C 3 ERROR app.log.gz
zgrep -o 'id=[0-9]*' app.log.gz
zgrep -F '192.168.0.1' access.log.gz
zgrep -q ERROR app.log.gz
sed 's/old/new/g' config.txt
sed -i 's/old/new/g' config.txt
sed -i.bak 's/old/new/g' config.txt
sed -n '100,120p' app.log
sed -E 's/([0-9]+)/[\1]/g' data.txt
sed -e 's/a/b/' -e 's/c/d/' data.txt
sed '/^#/d' app.conf
sed -f edit.sed data.txt
awk '{print $1}' access.log
awk -F, '{print $2}' data.csv
awk -v min=100 '$3 > min' data.txt
awk '{s += $1} END {print s}' data.txt
awk -f report.awk data.txt
sort names.txt
sort -n numbers.txt
sort -rn numbers.txt
sort -t, -k2,2 data.csv
sort -u names.txt
sort -V versions.txt
sort -f names.txt
sort -o names.txt names.txt
sort -R names.txt
sort -M months.txt
sort -c names.txt
sort -b names.txt
sort -s -k1,1 data.txt
sort -m sorted1.txt sorted2.txt
@uniq sort names.txt | uniq
@uniq sort names.txt | uniq -c
@uniq sort names.txt | uniq -d
@uniq sort names.txt | uniq -u
@uniq sort names.txt | uniq -i
cut -d, -f2 data.csv
cut -d: -f1,3 /etc/passwd
cut -c1-10 data.txt
cut -b1-4 data.bin
cut -d, -f2 --complement data.csv
tr 'a-z' 'A-Z' < names.txt
tr -d '\r' < win.txt > unix.txt
tr -s ' ' < data.txt
tr -c 'A-Za-z\n' ' ' < data.txt
@tr echo hello | tr 'a-z' 'A-Z'
paste names.txt ages.txt
paste -sd, ids.txt
join names.txt ages.txt
join -t, -1 2 -2 1 a.csv b.csv
column -t data.txt
column -t -s, data.csv
@tee ./build.sh | tee build.log
@tee ./build.sh | tee -a build.log
@tee echo '127.0.0.1 app' | sudo tee -a /etc/hosts
@xargs cat files.txt | xargs ls -l
@xargs find . -name '*.tmp' -print0 | xargs -0 rm
@xargs cat hosts.txt | xargs -I {} ping -c 1 {}
@xargs cat ids.txt | xargs -n 1 echo
@xargs cat urls.txt | xargs -P 4 -n 1 curl -O
@xargs cat files.txt | xargs -t rm
@xargs cat files.txt | xargs -r rm
diff old.conf new.conf
diff -u old.conf new.conf
diff -r dir1 dir2
diff -rq dir1 dir2
diff -i a.txt b.txt
diff -w a.txt b.txt
diff -bB a.txt b.txt
diff -y old.conf new.conf
diff --color=auto -u old.conf new.conf
cmp a.bin b.bin
cmp -s a.bin b.bin
comm a.txt b.txt
comm -12 a.txt b.txt
comm -23 a.txt b.txt
patch -p1 < change.patch
patch --dry-run -p1 < change.patch
patch -R -p1 < change.patch
patch -i change.patch old.conf
split -l 1000 data.csv part_
split -b 100M big.iso part_
split -n 4 data.bin part_
split -d -l 1000 data.csv part_
factor 1234
rev names.txt
fold -w 80 long.txt
fold -s -w 80 long.txt
od -c data.bin
od -A x -t x1 data.bin
xxd data.bin
xxd -l 64 data.bin
xxd -p data.bin
xxd -r dump.txt data.bin
base64 photo.jpg > photo.b64
base64 -d photo.b64 > photo.jpg
base64 -w 0 photo.jpg
md5sum app.iso
sha1sum app.iso
sha224sum app.iso
sha256sum app.iso
sha512sum app.iso
md5sum -c checksums.txt
sha1sum -c checksums.txt
sha224sum -c checksums.txt
sha256sum -c checksums.txt
sha512sum -c checksums.txt
cksum app.iso
jq . data.json
jq '.items[].name' data.json
jq -r '.version' package.json
jq -c . data.json
jq -s . a.json b.json
jq -e '.enabled' data.json
jq -n '{name: "app"}'
jq -S . data.json
jq --arg id 5 '.[] | select(.id == $id)' data.json
echo 'hello'
echo -n 'hello'
echo -e 'a\tb'
printf '%s\n' hello
printf '%05d\n' 42
iconv -f SJIS -t UTF-8 in.csv > out.csv
iconv -f SJIS -t UTF-8 -o out.csv in.csv
iconv -l
nkf -g data.csv
nkf -w data.csv > utf8.csv
nkf -s data.csv > sjis.csv
nkf -e data.txt > euc.txt
nkf -j mail.txt > jis.txt
nkf -w -Lu --overwrite data.csv
nkf -s -Lw --overwrite data.csv
dos2unix deploy.sh
dos2unix -n win.txt unix.txt
dos2unix -k deploy.sh
unix2dos readme.txt
unix2dos -n unix.txt win.txt
unix2dos -k readme.txt
expand -t 4 main.c > spaces.c
unexpand -t 4 main.c > tabs.c
fmt -w 72 mail.txt
strings app.bin
strings -n 8 app.bin
strings -a app.bin
hexdump -C data.bin
hexdump -C -n 64 data.bin
hexdump -C -s 512 data.bin
csplit report.txt '/^Chapter/' '{*}'
csplit -f chap -n 3 report.txt '/^Chapter/' '{*}'
numfmt --to=iec 1048576
numfmt --from=iec 10M
numfmt --field=2 --to=iec sizes.txt
envsubst < app.conf.tmpl > app.conf
xmllint --format data.xml
xmllint --noout data.xml
xmllint --xpath '//item/name' data.xml
xmllint --html --format index.html
parallel gzip ::: *.log
parallel -j 4 gzip ::: *.log
parallel --dry-run gzip ::: *.log
parallel --bar gzip ::: *.log
@parallel find . -name '*.log' -print0 | parallel -0 gzip
sdiff old.conf new.conf
sdiff -s -w 160 old.conf new.conf
diff3 mine.txt base.txt yours.txt
diff3 -m mine.txt base.txt yours.txt
zdiff app.log.1.gz app.log.2.gz
bzdiff -u app.log.1.bz2 app.log.2.bz2
xzdiff -u app.log.1.xz app.log.2.xz
zcmp a.gz b.gz
rg TODO
rg -i error logs/
rg -l TODO src
rg -t py 'import os'
rg -F '192.168.0.1' access.log
rg -w id src
rg -n TODO src
rg -g '*.js' TODO
rg -A 2 -B 2 ERROR app.log
fd readme
fd -e log
fd -t d conf
fd -H -I node_modules
fd -d 2 conf
fd -e tmp -x rm
zless app.log.1.gz
bzless app.log.1.bz2
xzless app.log.1.xz
zstdless app.log.1.zst
zcat app.log.1.gz
bzcat app.log.1.bz2
xzcat app.log.1.xz
zstdcat app.log.1.zst
lzcat data.lzma
lz4cat data.lz4
brcat data.br
7z a docs.7z docs/
7z x data.7z -oout
7z l data.7z
7z a -p secret.7z docs/
7z a -tzip docs.zip docs/
7z x -y data.7z
cpio -idv < backup.cpio
cpio -t < backup.cpio
@cpio find . | cpio -o > backup.cpio
pigz big.log
pigz -k -p 4 big.log
pigz -d big.log.gz
pigz -c big.log > big.log.gz
pigz -f big.log
lz4 big.log
lz4 -z big.log big.log.lz4
lz4 -d big.log.lz4
lz4 -k big.log
lz4 -c big.log > big.log.lz4
unlz4 big.log.lz4
unlz4 -c big.log.lz4 > big.log
unlz4 -f big.log.lz4 big.log
unzstd big.log.zst
unzstd -f -o big.log big.log.zst
brotli index.html
brotli -k -q 11 index.html
brotli -d index.html.br
brotli -c index.html > index.html.br
brotli -o out.br index.html
unbrotli index.html.br
unbrotli -c index.html.br
unbrotli -o index.html index.html.br
compress data.txt
compress -d data.txt.Z
compress -c data.txt > data.txt.Z
uncompress data.txt.Z
uncompress -c data.txt.Z
lzma data.txt
lzma -k data.txt
lzma -d data.txt.lzma
lzma -c data.txt > data.txt.lzma
unlzma data.txt.lzma
unlzma -k data.txt.lzma
unlzma -c data.txt.lzma
zipinfo data.zip
zipinfo -1 data.zip
zipgrep error logs.zip
zipgrep -i error logs.zip
zipgrep -n error logs.zip
zipgrep -v debug logs.zip
zipgrep -l error logs.zip
pax -w -f backup.tar dir/
pax -r -f backup.tar
pax -v -f backup.tar
pr report.txt
pr -l 60 -h '売上の報告' report.txt
pr -n report.txt
pr -d report.txt
tsort deps.txt
ptx words.txt
ptx -f -w 100 words.txt
look app
look -f app /usr/share/dict/words
@col man ls | col -b > ls.txt
@col man ls | col -bx > ls.txt
@colrm cat data.txt | colrm 10 20
sum app.iso
base32 data.bin
base32 -d data.b32
base32 -w 0 data.bin
basenc --base64 data.bin
basenc --base64url data.bin
basenc --base16 -w 0 data.bin
basenc --base16 -d data.hex
ed config.txt
ed -s config.txt < edit.ed
ed -p '> ' config.txt
m4 config.m4 > config.txt
m4 -D NAME=app -I macros config.m4
uuencode photo.jpg photo.jpg > photo.uu
uuencode -m photo.jpg photo.jpg > photo.b64
uudecode photo.uu
uudecode -o out.jpg photo.uu
vdir /var/log
vdir -a
vdir -ht /var/log
dircolors -b
dircolors -p > ~/.dircolors
link data.txt data2.txt
unlink old-link
mknod /tmp/pipe p
mknod -m 666 /dev/null2 c 1 3
pathchk -p 'my file.txt'
namei -l /var/www/html/index.html
namei -m /var/www/html
hardlink -n /srv/data
hardlink -v /srv/data
yq '.services' docker-compose.yml
yq -i '.version = "2.0"' config.yml
yq -r '.name' config.yml
yq -o json config.yml
jo name=app port=80
jo -p name=app port=80
jo -a 1 2 3
mlr --icsv --ojson cat data.csv
mlr --icsv --opprint sort -f name data.csv
mlr --csv head -n 5 data.csv
mlr --json sort -f name data.json
ag TODO src
ag -i error logs/
ag -l TODO src
ag -w id src
bat app.py
bat -n app.py
bat -p app.py
bat -l json data.txt
bat -r 10:20 app.py
bat -A data.csv
eza -la
eza -T -L 2
eza -l --git
pandoc report.md -o report.docx
pandoc -f markdown -t html report.md
pandoc -s report.md -o report.html
zstd -o out.zst big.log
zgrep -r ERROR logs/
seq -s , 1 5
shuf names.txt
shuf -n 1 names.txt
@pv pv big.img | dd of=/dev/sdb bs=4M
pv -L 1m big.img > /backup/big.img
@pv tar -cf - dir/ | pv -s 1G | gzip > dir.tar.gz
unrar x data.rar
ar t libapp.a
# プロセス、サービス、ユーザー
ps aux
ps -ef
ps -ef --forest
ps -eo pid,user,%cpu,%mem,cmd --sort=-%cpu
ps -u www-data
ps -p 1234 -o pid,etime,cmd
ps -C nginx
ps axf
ps -L -p 1234
top
top -u www-data
top -d 1
top -p 1234
top -b -n 1
htop -u www-data
htop -p 1234,5678
htop -t
htop -s PERCENT_MEM
pgrep nginx
pgrep -u www-data
pgrep -fl java
pgrep -a nginx
pidof nginx
pidof -s nginx
pstree
pstree -p
pstree -a
pstree -s 1234
pstree -u
kill 1234
kill -9 1234
kill -HUP 1234
kill -s TERM 1234
kill -l
killall node
killall -u bob
killall -s HUP nginx
killall -i node
killall -w nginx
pkill node
pkill -f 'python app.py'
pkill -HUP nginx
pkill -u bob
nohup ./batch.sh > batch.log 2>&1 &
nice -n 10 ./batch.sh
renice -n 10 -p 1234
renice -n 5 -u bob
ionice -c 3 ./backup.sh
ionice -c 2 -n 7 ./backup.sh
ionice -p 1234
timeout 30 ./check.sh
timeout -s KILL 10s ./check.sh
timeout -k 5 30 ./check.sh
watch df -h
watch -n 5 'ls -l /tmp'
watch -d free -m
watch -t date
/usr/bin/time -v ./build.sh
free -h
free -m
free -g
free -h -s 5
uptime
uptime -p
uptime -s
vmstat 1 5
vmstat -S M 1
iostat -x 1 5
iostat -d -k 1
iostat -c 1
iostat -h
mpstat 1 5
mpstat -P ALL 1
sar -u 1 5
sar -r 1 5
sar -d 1 5
sar -q
sar -n DEV 1 5
sar -f /var/log/sa/sa15
pidstat 1 5
pidstat -u 1
pidstat -d 1
pidstat -r -p 1234 1
iotop -o
iotop -b -n 3
iotop -aoP
lsof app.log
lsof -i :8080
lsof -p 1234
lsof -u bob
lsof -c nginx
lsof +D /var/log
lsof -nP -iTCP -sTCP:LISTEN
fuser app.log
fuser -v 80/tcp
fuser -n tcp 80
fuser -vm /mnt
fuser -k 8080/tcp
taskset -p 1234
taskset -c 0,1 ./app
jobs
jobs -l
fg %1
bg %1
disown %1
disown -h %1
pmap 1234
pmap -x 1234
pwdx 1234
setsid ./server.sh
ipcs -m
ipcs -q
ipcs -s
ipcs -a
ipcrm -m 5
ipcrm -s 3
ipcrm -q 2
lslocks
lslocks -p 1234
lslocks -u
lscpu
lscpu -e
lspci
lspci -v
lspci -nn
lspci -k
lsusb
lsusb -v
lsusb -t
lsmod
modprobe br_netfilter
modprobe -r br_netfilter
modprobe -n -v br_netfilter
modinfo e1000e
modinfo -p e1000e
modinfo -n e1000e
insmod ./mymod.ko
rmmod mymod
depmod -a
depmod -A
depmod -n
dmidecode -t memory
dmidecode -s system-serial-number
sysctl -a
sysctl -n net.ipv4.ip_forward
sysctl -w net.ipv4.ip_forward=1
sysctl -p
getconf PAGE_SIZE
getconf -a
locale
locale -a
lsb_release -a
lsb_release -d
uname -a
uname -r
uname -m
nproc
slabtop -d 5
slabtop -s c
pidwait -f backup.sh
pidwait -e backup.sh
prlimit --pid 1234
prlimit --nofile=4096 --pid 1234
chrt -p 1234
chrt -f 50 ./app
chrt -r 50 ./app
chrt -o 0 ./app
chrt -m
lsns
lsns -t net
lsns -p 1234
lsns -l
unshare -m bash
unshare -n bash
unshare -pf --mount-proc bash
unshare -r -U bash
nsenter -t 1234 -n ip addr
nsenter -t 1234 -m -p bash
nsenter -t 1234 -u -i bash
nsenter -t 1234 -a bash
lsipc
lsipc -m
lsipc -q
lsipc -s
lsmem
lsmem -a
numactl -H
numactl -N 0 -m 0 ./app
numactl -i all ./app
systemctl status nginx
systemctl start nginx
systemctl stop nginx
systemctl restart nginx
systemctl reload nginx
systemctl reload-or-restart nginx
systemctl try-restart nginx
systemctl try-reload-or-restart nginx
systemctl enable nginx
systemctl disable nginx
systemctl reenable nginx
systemctl mask nginx
systemctl unmask nginx
systemctl is-active nginx
systemctl is-enabled nginx
systemctl is-failed nginx
systemctl reset-failed nginx
systemctl cat nginx
systemctl show nginx
systemctl list-dependencies nginx
systemctl preset nginx
systemctl freeze nginx
systemctl thaw nginx
systemctl revert nginx
systemctl enable --now nginx
systemctl --user status app
systemctl daemon-reload
systemctl edit nginx
systemctl list-units --type=service
systemctl list-unit-files --type=service
systemctl list-timers --all
systemctl --failed
systemctl set-environment APP_ENV=prod
systemctl unset-environment APP_ENV
systemctl import-environment PATH
systemctl kill nginx
systemctl set-default multi-user.target
systemctl isolate rescue.target
systemctl clean --what=logs app
systemctl whoami 1234
journalctl -u nginx
journalctl -u nginx -f
journalctl -u nginx -n 50
journalctl -b
journalctl -r -n 20
journalctl -p err
journalctl --since today
journalctl -S '1 hour ago' -U now
journalctl -xe
journalctl -k
journalctl -u nginx -o json-pretty
journalctl --no-pager -n 100
journalctl --disk-usage
journalctl --vacuum-time=7d
service nginx status
service nginx restart
nginx -t
nginx -T
nginx -s reload
nginx -c /etc/nginx/test.conf -t
nginx -v
apachectl -t
apachectl -S
apachectl -v
apachectl graceful
shutdown -h now
shutdown -r now
shutdown -r +10 '再起動します'
shutdown -c
reboot
crontab -l
crontab -e
crontab -u www-data -l
crontab -ir
crontab my.cron
at -f job.sh 23:00
at -l
at 23:00 tomorrow
atrm 3
logrotate -d /etc/logrotate.conf
logrotate -f /etc/logrotate.d/nginx
logrotate -v /etc/logrotate.conf
timedatectl status
timedatectl set-timezone Asia/Tokyo
timedatectl set-ntp true
timedatectl set-time '2026-01-31 09:30:00'
dmesg -T
dmesg -H
dmesg -w
dmesg -T --level=err,warn
systemd-analyze blame
systemd-analyze critical-chain nginx.service
systemd-analyze calendar 'Mon *-*-* 09:00:00'
systemd-analyze verify /etc/systemd/system/app.service
systemd-analyze dot nginx.service
systemd-analyze cat-config systemd/journald.conf
systemd-analyze timestamp tomorrow
systemd-analyze timespan 90min
systemd-analyze condition 'ConditionPathExists=/etc/hosts'
systemd-analyze exit-status 203
systemd-analyze security nginx.service
systemd-analyze plot > boot.svg
loginctl session-status 2
loginctl show-session 2
loginctl show-user bob
loginctl enable-linger bob
loginctl disable-linger bob
loginctl terminate-session 2
loginctl terminate-user bob
localectl set-locale LANG=ja_JP.UTF-8
localectl set-keymap jp106
hostnamectl set-hostname web01
hwclock -r
hwclock -w
hwclock -s
hwclock -u -w
chronyc tracking
chronyc sources
chronyc -n sources
chronyc -a makestep
chronyd -Q
chronyd -q 'server ntp.nict.jp iburst'
chronyd -f /etc/chrony.conf
ntpdate ntp.nict.jp
ntpdate -q ntp.nict.jp
ntpdate -u ntp.nict.jp
ntpq -p
ntpq -pn
ntpq -c rv
ntpd -gq
ntpd -n
ncal
ncal -3
ncal -w
ncal -M
ncal -b
zdump Asia/Tokyo
zdump -v America/New_York
lpr report.pdf
lpr -P office report.pdf
lpr -o sides=two-sided-long-edge report.pdf
lpr -# 2 report.pdf
lpq -a
lpq -P office
lprm 12
lprm -P office
lp report.pdf
lp -d office -n 2 report.pdf
lp -o landscape -P 1-3 report.pdf
lpstat -t
lpstat -p office
lpstat -d
lpstat -a office
lpstat -o office
cancel 12
cancel -a
cupsenable office
cupsdisable office
cupsaccept office
cupsreject office
lpadmin -p office -E -v ipp://192.168.0.20/ipp/print -m everywhere
lpadmin -x office
lpadmin -d office
lpinfo -v
lpinfo -m
lpoptions -d office
lpoptions -p office -l
lpoptions -p office -o sides=two-sided-long-edge
udevadm info -a -p /sys/class/net/eth0
udevadm info /dev/sda
udevadm monitor -k
udevadm monitor -u -p
udevadm control -R
udevadm trigger -s block -c change
udevadm settle -t 10
udevadm test /sys/class/net/eth0
lshw -short
lshw -class network
lshw -businfo
lsscsi -s
lsscsi -g
systemd-cat -t backup ./backup.sh
systemd-cat -p err echo '失敗しました'
systemd-cgls
systemd-cgls -u nginx.service
systemd-cgtop
systemd-cgtop -m
systemd-cgtop -c
systemd-tmpfiles --create
systemd-tmpfiles --clean
systemd-tmpfiles --remove app.conf
systemd-detect-virt
systemd-detect-virt -c
systemd-detect-virt -v
systemd-detect-virt -q
systemd-escape 'my app'
systemd-escape -p /mnt/data
systemd-inhibit --what=sleep ./backup.sh
systemd-inhibit --what=shutdown --who=backup --why='バックアップ中' ./backup.sh
systemd-run ./batch.sh
systemd-run -u batch ./batch.sh
systemd-run --user ./batch.sh
systemd-run -t bash
systemd-run -P --wait ./check.sh
systemd-run --on-calendar='*-*-* 03:00:00' /opt/app/batch.sh
networkctl list
networkctl status eth0
networkctl up eth0
networkctl down eth0
networkctl renew eth0
networkctl reconfigure eth0
networkctl lldp eth0
networkctl delete eth0
networkctl -a status
coredumpctl list
coredumpctl info 1234
coredumpctl debug 1234
coredumpctl dump 1234 -o core.1234
supervisorctl status
supervisorctl -c /etc/supervisord.conf status
supervisorctl start app
supervisorctl stop app
supervisorctl restart app
supervisorctl tail app
supervisorctl update app
start-stop-daemon -S -b -m -p /run/app.pid -x /opt/app/app
start-stop-daemon -K -p /run/app.pid
start-stop-daemon -S -t -x /opt/app/app
start-stop-daemon -K -o -q -n app
start-stop-daemon -S -u app -x /opt/app/app
flock -n /tmp/batch.lock ./batch.sh
flock -w 10 /tmp/batch.lock ./batch.sh
flock -x /tmp/batch.lock ./batch.sh
flock -s /tmp/batch.lock ./read.sh
run-parts /etc/cron.daily
run-parts --test /etc/cron.daily
run-parts --list /etc/cron.daily
@ts ./batch.sh | ts
@ts ./batch.sh | ts -i
@ts ./batch.sh | ts -s '%H:%M:%S'
@sponge sort names.txt | sponge names.txt
@sponge cat new.txt | sponge -a all.txt
stdbuf -oL ./app | tee app.log
stdbuf -o0 -e0 ./app
inotifywait -mr src
inotifywait -e modify app.conf
inotifywait -q -e close_write app.conf
expect login.exp
expect -f login.exp
expect -c 'spawn ssh host; interact'
dialog --msgbox '終わりました' 8 40
dialog --title 確認 --yesno '続けますか' 8 40
dialog --inputbox '名前' 8 40
dialog --menu '選んでください' 12 40 2 1 開始 2 終了
autossh -M 0 -f -N -L 13306:db:3306 user@server
@ausearch ausearch -m avc -ts recent
ausearch -k passwd_changes -i
ausearch -ts today -te now
aureport
aureport -au
aureport -l -i
aureport -x
aureport -f
auditctl -l
auditctl -s
auditctl -w /etc/passwd -p wa -k passwd_changes
auditctl -a always,exit -F arch=b64 -S execve
audit2allow -a -w
audit2allow -a -M myapp
audit2allow -i avc.log
virsh list --all
virsh start vm1
virsh shutdown vm1
virsh setmem vm1 2G --current
virsh attach-disk vm1 /data/disk.img vdb --persistent
virsh undefine vm1 --remove-all-storage --snapshots-metadata
pm2 start app.js --name api
pm2 restart api
pm2 logs api
sudo systemctl restart nginx
sudo -u www-data ls /var/www
sudo -i
sudo -s
sudo -l
sudo -E ./deploy.sh
sudo -k
su -
su - postgres
su -c 'whoami' bob
su -s /bin/bash www-data
su -l bob
useradd -m bob
useradd -m -s /bin/bash bob
useradd -m -G sudo,docker bob
useradd -u 1500 -g developers bob
useradd -r app
usermod -aG docker bob
usermod -s /bin/zsh bob
usermod -L bob
usermod -l newname bob
usermod -d /home/new -m bob
userdel bob
userdel -r bob
groupadd developers
groupadd -g 2000 developers
groupdel developers
groupmod -n devs developers
groupmod -g 2001 developers
passwd
passwd bob
passwd -l bob
passwd -u bob
passwd -e bob
passwd -S bob
chage -l bob
chage -M 90 bob
chage -d 0 bob
chage -E 2026-12-31 bob
id
id bob
id -u
id -g
id -nG bob
groups bob
getenforce
setenforce 0
getent passwd bob
getent hosts example.com
whoami
who
who -a
w
w bob
last
last -n 5
last bob
last reboot
lastb -n 10
lastb -a
lastlog
lastlog -u bob
lastlog -t 7
setfacl -m u:bob:rw report.txt
setfacl -x u:bob report.txt
setfacl -b report.txt
setfacl -R -m g:developers:rx /srv/share
getfacl report.txt
gpasswd -a bob docker
gpasswd -d bob docker
newgrp docker
chsh -s /bin/zsh
chsh -s /bin/zsh bob
chroot /mnt /bin/bash
visudo
visudo -c
visudo -f /etc/sudoers.d/app
adduser bob
adduser bob sudo
adduser --system --group --no-create-home --home /opt/app app
adduser --shell /bin/zsh bob
adduser --ingroup developers bob
deluser bob
deluser --remove-home bob
deluser --remove-all-files --backup bob
addgroup developers
addgroup --system --gid 2000 app
delgroup developers
delgroup --only-if-empty developers
chpasswd < users.txt
chpasswd -e < users.txt
chpasswd -c SHA512 < users.txt
newusers users.txt
chfn bob
chfn -f 'Bob Smith' bob
pwck
pwck -r
pwck -s
pwck -q
grpck
grpck -r
grpck -s
faillog -u bob
faillog -a
faillog -r -u bob
faillock --user bob
faillock --user bob --reset
sudoedit /etc/hosts
sudoedit -u www-data /var/www/html/index.html
runuser -u app -- ./batch.sh
runuser -l app -c 'whoami'
runuser -s /bin/bash app
pkexec visudo
pkexec --user bob whoami
doas apk update
doas -u www-data ls
doas -s
mkpasswd -m sha-512
mkpasswd -s < pass.txt
setpriv --reuid=1000 --regid=1000 --clear-groups ./app
setpriv --reuid=1000 --init-groups ./app
gosu app ./server.sh
lslogins
lslogins -u
lslogins -s
lslogins -L
pinky
pinky -l bob
wall '10 分後に再起動します'
wall -n '10 分後に再起動します'
wall -g developers '会議です'
write bob
mesg n
talk bob
sestatus
semanage port -l
semanage port -a -t http_port_t -p tcp 8080
semanage port -m -t http_port_t -p tcp 8080
semanage port -d -t http_port_t -p tcp 8080
semanage fcontext -l
semanage fcontext -a -t httpd_sys_content_t '/srv/www(/.*)?'
semanage fcontext -m -t httpd_sys_content_t '/srv/www(/.*)?'
semanage fcontext -d '/srv/www(/.*)?'
semanage fcontext -a -e /var/www /srv/www
semanage boolean -l
semanage boolean -m -1 httpd_can_network_connect
semanage boolean -m -0 httpd_can_network_connect
semanage login -l
semanage login -a -s staff_u bob
semanage login -m -s user_u bob
semanage login -d bob
semanage user -l
semanage user -a -R staff_r bob_u
semanage user -m -R staff_r bob_u
semanage user -d bob_u
semanage permissive -a httpd_t
semanage permissive -d httpd_t
semanage permissive -l
setsebool httpd_can_network_connect on
setsebool -P httpd_can_network_connect on
getsebool -a
restorecon -Rv /var/www
restorecon -nRv /var/www
chcon -t httpd_sys_content_t index.html
chcon -R -t httpd_sys_content_t /srv/www
chcon --reference=a.html b.html
runcon -t httpd_t ./app
getcap /usr/bin/ping
getcap -r /usr/bin
setcap cap_net_bind_service=+ep ./server
setcap -r ./server
aa-enforce /usr/sbin/nginx
aa-complain /usr/sbin/nginx
aa-disable /usr/sbin/nginx
aa-audit /usr/sbin/nginx
aa-genprof /usr/sbin/nginx
aa-unconfined --paranoid
apparmor_parser -r /etc/apparmor.d/usr.sbin.nginx
apparmor_parser -a /etc/apparmor.d/usr.sbin.nginx
apparmor_parser -R /etc/apparmor.d/usr.sbin.nginx
pkill -x nginx
lsof -ti :8080
systemctl status --no-pager -l nginx
systemctl enable --now --user app
systemctl list-units -t service
systemctl list-sockets
systemctl set-property nginx MemoryMax=512M
systemctl help nginx
service --status-all
useradd -m -d /srv/bob bob
usermod -U bob
who -b
mpstat -u 1
pidstat -t -p 1234 1
systemd-analyze unit-files nginx.service
systemd-analyze syscall-filter @network-io
chkconfig --list nginx
chkconfig nginx on
crontab -l > my.cron
adduser --disabled-password bob
faillog -m 5
login bob
sg docker 'docker ps'
anacron -T
anacron -f -n
anacron -d
fakeroot dpkg-deb -b mypkg/
dbus-run-session ./app
slabtop -o
modinfo -F version e1000e
udevadm info -q path -n /dev/sda
init 3
update-rc.d nginx defaults
systemd-escape -u mnt-data
systemd-inhibit --list
systemd-run --scope -p MemoryMax=512M ./app
localedef -i ja_JP -f UTF-8 ja_JP.UTF-8
localedef --list-archive
eject
eject -t
fail2ban-client status sshd
auditctl -D
gpg-agent --daemon
virsh setvcpus vm1 4 --config --live
strace -o trace.txt ./app
# ディスクとパッケージ
df -h
df -i
df -hT
df -h /var
df -h -x tmpfs
mount
mount /dev/sdb1 /mnt
mount -t nfs nas:/export /mnt
mount -o ro /dev/sdb1 /mnt
mount -r /dev/sdb1 /mnt
mount -a
umount /mnt
umount -l /mnt
umount -f /mnt
lsblk
lsblk -f
lsblk -p
lsblk -o NAME,SIZE,MOUNTPOINT
blkid
blkid /dev/sda1
findmnt
findmnt /mnt
findmnt -t ext4
findmnt -T /var/log
findmnt -l
fdisk -l
fdisk /dev/sdb
parted -l
parted /dev/sdb print
parted -s /dev/sdb mklabel gpt
mkfs -t ext4 /dev/sdb1
mkfs.ext4 /dev/sdb1
mkfs.ext3 /dev/sdb1
mkfs.ext4 -L data /dev/sdb1
mkfs.ext3 -L data /dev/sdb1
mkfs.ext4 -F disk.img
mkfs.ext3 -F disk.img
mkfs.xfs /dev/sdb1
mkfs.xfs -f -L data /dev/sdb1
mke2fs -t ext4 -L data /dev/sdb1
mke2fs -j /dev/sdb1
mkfs.vfat -F 32 -n USB /dev/sdb1
mkfs.btrfs /dev/sdb
mkfs.btrfs -f -L data -d raid1 -m raid1 /dev/sdb /dev/sdc
mkfs.ntfs -f -L data /dev/sdb1
mkfs.exfat -n USB /dev/sdb1
fsck /dev/sdb1
fsck -n /dev/sdb1
fsck -y /dev/sdb1
fsck.exfat -y /dev/sdb1
fsck.exfat -r /dev/sdb1
e2fsck -f /dev/sdb1
e2fsck -p /dev/sdb1
swapon /swapfile
swapon -a
swapon -s
swapon --show
swapoff /swapfile
mkswap /swapfile
wipefs /dev/sdb
wipefs -n -a /dev/sdb
wipefs -a /dev/sdb
dd if=/dev/zero of=test.img bs=1M count=100
dd if=ubuntu.iso of=/dev/sdb bs=4M status=progress
sync
pvs
pvs -a
pvs -o pv_name,pv_size
vgs
vgs -a
vgs -o vg_name,vg_free
lvs
lvs -a
lvs -o lv_name,lv_size
pvcreate /dev/sdb1
vgcreate vg0 /dev/sdb1
vgextend vg0 /dev/sdc1
lvcreate -L 10G -n data vg0
lvcreate -l 100%FREE -n data vg0
lvextend -r -L +5G /dev/vg0/data
lvextend -l +100%FREE /dev/vg0/data
lvremove /dev/vg0/data
lvreduce -r -L 5G /dev/vg0/data
lvreduce -r -l -20%LV /dev/vg0/data
lvresize -r -L +5G /dev/vg0/data
lvresize -r -l +100%FREE /dev/vg0/data
lvrename vg0 data data2
vgrename vg0 vgdata
lvchange -ay /dev/vg0/data
lvchange -p r /dev/vg0/data
vgchange -ay vg0
vgreduce vg0 /dev/sdc1
vgreduce -a vg0
vgreduce --removemissing vg0
vgremove vg0
vgremove -f vg0
pvremove /dev/sdb1
pvremove -f /dev/sdb1
pvresize /dev/sdb1
pvmove /dev/sdb1
pvmove /dev/sdb1 /dev/sdc1
pvmove -n data /dev/sdb1
pvmove -b /dev/sdb1
pvdisplay /dev/sdb1
pvdisplay -c
pvdisplay -m /dev/sdb1
vgdisplay vg0
vgdisplay -c
vgdisplay -s
lvdisplay /dev/vg0/data
lvdisplay -c
lvdisplay -m /dev/vg0/data
pvscan --cache
vgscan --mknodes
resize2fs /dev/vg0/data
resize2fs /dev/vg0/data 10G
resize2fs -p /dev/vg0/data
resize2fs -M /dev/vg0/data
xfs_growfs /mnt
xfs_growfs -d /mnt
xfs_repair /dev/sdb1
xfs_repair -n /dev/sdb1
xfs_repair -L /dev/sdb1
xfs_info /mnt
xfs_admin -l /dev/sdb1
xfs_admin -u /dev/sdb1
xfs_admin -L data /dev/sdb1
xfs_db -r -c frag /dev/sdb1
xfs_fsr /mnt
xfs_fsr -v /mnt
xfs_metadump /dev/sdb1 meta.dump
tune2fs -l /dev/sdb1
tune2fs -L data /dev/sdb1
dumpe2fs -h /dev/sdb1
debugfs /dev/sdb1
debugfs -R 'stat /etc/hosts' /dev/sda1
debugfs -w /dev/sdb1
e2label /dev/sdb1
e2label /dev/sdb1 data
filefrag big.img
filefrag -v big.img
fstrim /
fstrim -av
blockdev --getsize64 /dev/sdb
blockdev --getro /dev/sdb
blockdev --setro /dev/sdb
blockdev --setrw /dev/sdb
blockdev --report
blockdev --rereadpt /dev/sdb
blkdiscard /dev/sdb
blkdiscard -f /dev/sdb
blkdiscard -s /dev/sdb
findfs LABEL=data
swaplabel /dev/sdb2
swaplabel -L swap1 /dev/sdb2
zramctl
zramctl -f -s 1G -a zstd
mdadm --detail /dev/md0
mdadm -E /dev/sdb1
mdadm -C /dev/md0 -l 1 -n 2 /dev/sdb1 /dev/sdc1
mdadm /dev/md0 -a /dev/sdd1
smartctl -a /dev/sda
smartctl -H /dev/sda
smartctl -i /dev/sda
smartctl -t short /dev/sda
losetup -a
losetup -f disk.img
losetup -d /dev/loop0
partprobe /dev/sdb
chattr +i /etc/resolv.conf
chattr -i /etc/resolv.conf
chattr -R +i /srv/archive
lsattr app.conf
lsattr -d /srv
lsattr -R /srv
badblocks -sv /dev/sdb
badblocks -w /dev/sdb
sfdisk -l /dev/sda
sfdisk -d /dev/sda > sda.dump
sfdisk -n /dev/sdb < sda.dump
hdparm -I /dev/sda
hdparm -tT /dev/sda
growpart /dev/sda 1
growpart -N /dev/sda 1
gdisk /dev/sdb
gdisk -l /dev/sda
sgdisk -p /dev/sda
sgdisk -d 2 /dev/sdb
sgdisk -c 1:data /dev/sdb
sgdisk -Z /dev/sdb
genisoimage -o data.iso -J -r -V DATA dir/
mountpoint /mnt
mountpoint -q /mnt && echo ok
quota
quota -u bob
quota -g developers
quota -s
edquota -u bob
edquota -g developers
edquota -t
edquota -p alice bob
setquota -u bob 1G 2G 0 0 /home
setquota -g developers 10G 12G 0 0 /home
setquota -a -u bob 1G 2G 0 0
repquota -a
repquota -s /home
repquota -g /home
quotaon -v /home
quotaon -u /home
quotaon -g /home
quotaoff -a
quotaoff -uv /home
quotaoff -g /home
quotacheck -cug /home
quotacheck -avug
quotacheck -m /home
btrfs filesystem show /mnt
btrfs filesystem usage /mnt
btrfs filesystem df /mnt
btrfs filesystem resize +5G /mnt
btrfs filesystem defragment -r /mnt
btrfs subvolume list /mnt
btrfs subvolume show /mnt
btrfs subvolume create /mnt/data
btrfs subvolume delete /mnt/data
btrfs subvolume snapshot -r /mnt/data /mnt/data-snap
btrfs scrub start /mnt
btrfs scrub status /mnt
btrfs scrub cancel /mnt
btrfs balance start /mnt
btrfs balance status /mnt
btrfs balance cancel /mnt
btrfs device add /dev/sdc /mnt
btrfs device remove /dev/sdc /mnt
btrfs device scan
btrfs device stats /mnt
btrfs check /dev/sdb
btrfs check --repair /dev/sdb
zfs list
zfs create tank/data
zfs create -p tank/a/b
zfs destroy tank/data@old
zfs destroy -r tank/data
zfs destroy -R tank/data@old
zfs snapshot tank/data@2026-01-31
zfs snapshot -r tank@2026-01-31
zfs rollback tank/data@2026-01-31
zfs rollback -r tank/data@2026-01-31
zfs clone tank/data@2026-01-31 tank/copy
zfs promote tank/copy
zfs rename tank/data tank/archive
zfs get compression tank/data
zfs get -r -H quota tank
zfs set compression=lz4 tank/data
zfs inherit compression tank/data
zfs mount tank/data
zfs unmount tank/data
zfs unmount -a
zfs send tank/data@b > data.zfs
zfs send -v -i tank/data@a tank/data@b | ssh backup zfs receive pool/data
zfs send -R tank@2026-01-31 > tank.zfs
zfs send -I tank/data@a tank/data@c > inc.zfs
zfs receive tank/restore < data.zfs
zfs receive -F tank/restore < data.zfs
zfs diff tank/data@a tank/data@b
zfs load-key tank/secret
zpool status
zpool status -x
zpool list
zpool list -v
zpool list -o name,size,free
zpool create tank mirror /dev/sdb /dev/sdc
zpool create -n tank raidz /dev/sdb /dev/sdc /dev/sdd
zpool create -f -o ashift=12 -O compression=lz4 tank /dev/sdb
zpool destroy tank
zpool add tank mirror /dev/sdd /dev/sde
zpool add -n tank mirror /dev/sdd /dev/sde
zpool add -f tank mirror /dev/sdd /dev/sde
zpool attach tank /dev/sdb /dev/sdc
zpool detach tank /dev/sdc
zpool replace tank /dev/sdb /dev/sdd
zpool remove tank /dev/sdd
zpool scrub tank
zpool scrub -p tank
zpool import
zpool import tank
zpool import -a
zpool import -d /dev/disk/by-id tank
zpool export tank
zpool get all tank
zpool set autoexpand=on tank
zpool history tank
zpool clear tank
zpool trim tank
zpool upgrade tank
zpool offline tank /dev/sdb
zpool online tank /dev/sdb
qemu-img create -f qcow2 disk.qcow2 20G
qemu-img create -f qcow2 -b base.qcow2 -F qcow2 disk.qcow2
qemu-img info disk.qcow2
qemu-img info -f raw disk.img
qemu-img convert -p -f raw -O qcow2 disk.img disk.qcow2
qemu-img convert -c -O qcow2 disk.img disk.qcow2
qemu-img resize disk.qcow2 +10G
qemu-img resize --shrink disk.qcow2 10G
qemu-img check disk.qcow2
qemu-img check -r all disk.qcow2
qemu-img snapshot -l disk.qcow2
qemu-img snapshot -c before disk.qcow2
qemu-img snapshot -a before disk.qcow2
qemu-img snapshot -d before disk.qcow2
nvme list
nvme list -o json
nvme id-ctrl /dev/nvme0n1
nvme id-ns /dev/nvme0n1
nvme list-ns /dev/nvme0n1
nvme smart-log /dev/nvme0n1
nvme error-log /dev/nvme0n1
nvme fw-log /dev/nvme0n1
nvme smart-log -o json /dev/nvme0n1
nvme format -s 1 /dev/nvme0n1
ddrescue /dev/sdb disk.img rescue.map
ddrescue -n /dev/sdb disk.img rescue.map
ddrescue -d -r 3 /dev/sdb disk.img rescue.map
ddrescue -f /dev/sdb /dev/sdc rescue.map
partclone.ext4 -c -s /dev/sda1 -o sda1.img
partclone.ext4 -r -s sda1.img -o /dev/sda1
partclone.restore -s sda1.img -o /dev/sda1
partclone.info sda1.img
fatlabel /dev/sdb1 USB
duf
duf --all
dust
dust -n 20 /var
exportfs -v
exportfs -ra
exportfs -u client:/srv/share
showmount -e nas
showmount -a nas
rpcinfo -p nas
rpcinfo -s nas
mount.nfs nas:/export /mnt
mount.nfs nas:/export /mnt -o ro
mount.cifs //nas/share /mnt -o username=bob
smbclient -L nas -U bob
smbclient -N -L nas
smbclient //nas/share -U bob -c 'ls'
smbpasswd bob
smbpasswd -a bob
smbpasswd -d bob
smbpasswd -e bob
smbpasswd -x bob
testparm
testparm -s
testparm -v
borg init -e repokey /backup
borg create --stats /backup::'{now}' ~/docs
borg create -C zstd --list /backup::'{now}' ~/docs
borg create -p /backup::'{now}' ~/docs
borg extract /backup::monday
borg extract -n --list /backup::monday
borg list /backup
borg list --short /backup
borg info /backup
borg check /backup
borg compact /backup
borg break-lock /backup
borg check --verify-data /backup
borg prune -d 7 -w 4 -m 6 /backup
borg prune -n --list -d 7 /backup
borg delete /backup::monday
borg delete -n /backup::monday
borg mount /backup /mnt
borg umount /mnt
borg diff /backup::monday tuesday
borg rename /backup::monday old
rclone copy docs/ remote:docs
rclone sync -v docs/ remote:docs
rclone ls remote:docs
apt update
apt install nginx
apt install -y nginx
apt install -s nginx
apt install --no-install-recommends nginx
apt install --only-upgrade nginx
apt remove nginx
apt purge nginx
apt show nginx
apt search nginx
apt download nginx
apt depends nginx
apt rdepends nginx
apt policy nginx
apt reinstall nginx
apt source nginx
apt changelog nginx
apt showsrc nginx
apt build-dep nginx
apt list --installed
apt list --upgradable
apt autoremove
apt-get update
apt-get install -y nginx
apt-get install -s nginx
apt-get install --no-install-recommends nginx
apt-get install --only-upgrade nginx
apt-get remove nginx
apt-get purge nginx
apt-get download nginx
apt-get source nginx
apt-get build-dep nginx
apt-mark hold nginx
apt-mark unhold nginx
apt-mark auto nginx
apt-mark manual nginx
apt-cache search nginx
apt-cache show nginx
apt-cache depends nginx
apt-cache rdepends nginx
apt-cache showpkg nginx
apt-cache showsrc nginx
apt-cache policy nginx
apt-cache pkgnames nginx
apt-file search bin/ifconfig
apt-file search -x '/nginx\.conf$'
apt-file search -l bin/ifconfig
apt-file list nginx
aptitude install nginx
aptitude remove nginx
aptitude purge nginx
aptitude search nginx
aptitude show nginx
aptitude why nginx
aptitude hold nginx
aptitude unhold nginx
aptitude install -y nginx
aptitude install -s nginx
aptitude safe-upgrade
dpkg -i package.deb
dpkg -l
dpkg -l 'nginx*'
dpkg -L nginx
dpkg -S /usr/bin/curl
dpkg -s nginx
dpkg -r nginx
dpkg -P nginx
dpkg-query -S /usr/bin/curl
dpkg-query -l 'nginx*'
dpkg-reconfigure tzdata
dpkg-reconfigure -p low postfix
dpkg-divert --list
dpkg-divert --add --rename --divert /usr/bin/app.real /usr/bin/app
dpkg-divert --remove --rename /usr/bin/app
dpkg-deb -I package.deb
dpkg-deb -c package.deb
dpkg-deb -x package.deb out/
dpkg-deb -b mypkg/
debsums nginx
debsums -c
debsums -s
debsums -a
debsums -e
add-apt-repository ppa:git-core/ppa
add-apt-repository -y ppa:git-core/ppa
add-apt-repository -r ppa:git-core/ppa
update-alternatives --config editor
update-alternatives --display java
update-alternatives --list java
dnf install nginx
dnf install -y nginx
dnf install --enablerepo=epel htop
dnf update --disablerepo=epel
dnf -q list --installed
dnf remove nginx
dnf update nginx
dnf search nginx
dnf info nginx
dnf check-update nginx
dnf reinstall nginx
dnf downgrade nginx
dnf repoquery nginx
dnf list --installed
dnf list --available
dnf list --upgrades
dnf provides /bin/ls
dnf history
dnf groupinstall 'Development Tools'
dnf groupremove 'Development Tools'
dnf groupupdate 'Development Tools'
dnf groupinfo 'Development Tools'
dnf group list
dnf module list
dnf clean all
dnf repolist all
rpm -qa
rpm -qi nginx
rpm -ql nginx
rpm -qf /usr/bin/curl
rpm -ivh package.rpm
rpm -Uvh package.rpm
rpm -e nginx
rpm -V nginx
rpm2cpio package.rpm | cpio -idv
yumdownloader nginx
yumdownloader --resolve --destdir=rpms nginx
yumdownloader --source nginx
yumdownloader --url nginx
repoquery -i nginx
repoquery -l nginx
repoquery -f /usr/bin/curl
repoquery --whatprovides webserver
repoquery --whatrequires openssl-libs
repoquery --requires nginx
yum-config-manager --enable epel
yum-config-manager --disable epel
yum-config-manager --add-repo=https://example.com/app.repo
needs-restarting
needs-restarting -r
needs-restarting -s
zypper install nginx
zypper install -y nginx
zypper install -D nginx
zypper -n install nginx
zypper remove nginx
zypper update nginx
zypper info nginx
zypper search nginx
zypper what-provides nginx
zypper remove -y -u nginx
zypper update -y
zypper search -i nginx
zypper search -s nginx
zypper repos -d
zypper addrepo https://example.com/repo app
zypper removerepo app
zypper dist-upgrade -y
zypper patch -y
rpmbuild -ba app.spec
rpmbuild -bb app.spec
rpmbuild -bs app.spec
rpmbuild -bp app.spec
rpmbuild --rebuild app.src.rpm
pacman -S nginx
pacman -Syu
pacman -Ss nginx
pacman -Qi nginx
pacman -Rs nginx
pacman -R nginx
apk add nginx
apk add --no-cache curl
apk del nginx
apk info nginx
apk search nginx
snap install hello-world
snap find nextcloud
snap info nextcloud
snap remove nextcloud
snap list nextcloud
snap revert nextcloud
snap services nextcloud
snap connections nextcloud
snap enable nextcloud
snap disable nextcloud
snap start nextcloud
snap stop nextcloud
snap restart nextcloud
snap connect nextcloud:removable-media
snap disconnect nextcloud:removable-media
snap logs nextcloud
snap logs -f nextcloud
snap logs -n=50 nextcloud
snap get nextcloud
snap set nextcloud ports.http=81
flatpak install flathub org.gimp.GIMP
flatpak uninstall org.gimp.GIMP
flatpak update org.gimp.GIMP
flatpak run org.gimp.GIMP
flatpak info org.gimp.GIMP
flatpak kill org.gimp.GIMP
flatpak uninstall -y org.gimp.GIMP
flatpak update -y
flatpak run --command=sh org.gimp.GIMP
flatpak info -m org.gimp.GIMP
flatpak search gimp
flatpak remote-add --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
flatpak remote-delete flathub
flatpak remote-ls flathub
brew install jq
brew install --cask firefox
brew uninstall jq
brew upgrade jq
brew info jq
brew search jq
brew pin jq
brew deps jq
brew list jq
brew uninstall --cask --zap firefox
brew tap hashicorp/tap
brew untap hashicorp/tap
brew bundle dump
pip install requests
pip install -r requirements.txt
pip install -U pip
pip install --user black
pip install -e .
pip uninstall requests
pip uninstall -y requests
pip list
pip list -o
pip show requests
pip freeze > requirements.txt
pip download requests
pip wheel -r requirements.txt -w wheels
pip hash package.whl
pipx install black
pipx install --python 3.12 black
pipx install -f black
pipx upgrade black
pipx uninstall black
pipx inject black black-plugin
gem install bundler
ldconfig
ldconfig -p
ldconfig -v
ldconfig -n ./lib
grub-install /dev/sda
grub-install --target=x86_64-efi --efi-directory=/boot/efi --bootloader-id=ubuntu
grub-install --boot-directory=/mnt/boot /dev/sda
grub-mkconfig -o /boot/grub/grub.cfg
update-initramfs -u
update-initramfs -u -k all
update-initramfs -c -k 6.8.0-45-generic
mkinitramfs -o initrd.img
dracut -f
dracut --kver 5.14.0-427.el9.x86_64
dracut --regenerate-all -f
lsinitramfs /boot/initrd.img
lsinitramfs -l /boot/initrd.img
efibootmgr -v
efibootmgr -b 0003 -B
kexec -l /boot/vmlinuz --initrd=/boot/initrd.img --reuse-cmdline
kexec -e
mokutil --sb-state
mokutil -l
mokutil -i key.der
mokutil -d key.der
dkms status
dkms status -m nvidia
dkms add -m nvidia -v 550.54
dkms build -m nvidia -v 550.54
dkms install -m nvidia -v 550.54
dkms uninstall -m nvidia -v 550.54
dkms remove -m nvidia -v 550.54
dkms build -m nvidia -v 550.54 -k 6.8.0-45-generic
dkms install -m nvidia -v 550.54 -k 6.8.0-45-generic
rfkill list
rfkill block wifi
rfkill unblock wifi
rfkill -o DEVICE,SOFT
ipmitool sdr
ipmitool -I lanplus -H 10.0.0.5 -U admin -a power status
fwupdmgr update
fwupdmgr -y update
fwupdmgr --force install firmware.cab
flashrom -p internal -r bios.bin
flashrom -p internal -w bios.bin
flashrom -p internal -E
sensors
sensors -f
sensors -u
sensors -j
nvidia-smi
nvidia-smi -L
nvidia-smi -q
nvidia-smi -l 1
blkid -s UUID -o value /dev/sda1
mkfs.xfs -N /dev/sdb1
swapoff -a
fsck -A
fsck -N /dev/sdb1
e2fsck -n /dev/sdb1
e2fsck -y /dev/sdb1
badblocks -n /dev/sdb
dd if=/dev/sda of=sda.img bs=4M conv=sync,noerror
mke2fs -n /dev/sdb1
xfs_admin -U generate /dev/sdb1
xfs_freeze -f /mnt
xfs_freeze -u /mnt
cfdisk /dev/sdb
cfdisk -r /dev/sda
sgdisk -n 1:0:+10G -t 1:8300 /dev/sdb
quotaon -a
cryptsetup luksFormat /dev/sdb1
cryptsetup open /dev/sdb1 data
dmsetup ls
ntfsfix /dev/sdb1
ntfsfix -n /dev/sdb1
ntfsfix -d /dev/sdb1
exfatlabel /dev/sdb1 USB
fsck.exfat -n /dev/sdb1
testdisk /dev/sdb
photorec /dev/sdb
dust -d 2 /var
kopia snapshot create ~/docs
kopia snapshot list
kopia snapshot delete abc123 --delete
restic -r /backup init
restic -r /backup backup ~/docs
restic -r /backup restore latest -t /tmp/restore
rclone copy -P docs/ remote:docs
rclone sync -n docs/ remote:docs
zfs list -t snapshot
zfs list -r -o name,used tank
zfs create -V 10G tank/vol
zfs create -o compression=lz4 tank/logs
zfs destroy -nv tank/data@old
zfs mount -a
zpool status -v
zpool iostat -v 5
zpool scrub -s tank
zpool import -f tank
borg create -e '*.tmp' /backup::'{now}' ~/docs
apt-mark showhold 'linux*'
apt-cache madison nginx
apt -y install nginx
dpkg-query -W nginx
dpkg-query -L nginx
dpkg-reconfigure -f noninteractive tzdata
update-alternatives --set editor /usr/bin/vim.basic
aptitude remove -y nginx
aptitude purge -y nginx
aptitude remove -s nginx
aptitude purge -s nginx
aptitude safe-upgrade -s nginx
aptitude full-upgrade -s
zypper refresh
pacman -S --noconfirm nginx
snap refresh nextcloud
flatpak install -y flathub org.gimp.GIMP
flatpak uninstall --unused
flatpak list --app
flatpak override --filesystem=home org.gimp.GIMP
brew --prefix jq
brew cleanup jq
brew services start redis
pip config list
pip cache dir
pip index versions requests
gem install bundler -v 2.5.0
fwupdmgr get-updates
fwupdmgr get-devices
fwupdmgr install firmware.cab
efibootmgr -o 0001,0000
efibootmgr -n 0002
efibootmgr -c -d /dev/sda -p 1 -L Linux -l '\EFI\ubuntu\shimx64.efi'
kexec -u
dkms autoinstall -k 6.8.0-45-generic
nvme list-subsys
nvme sanitize -a 2 /dev/nvme0n1
nvme sanitize-log /dev/nvme0n1
nvme id-ns -n 1 /dev/nvme0
nvme id-ctrl -o json /dev/nvme0
nvme flush -n 1 /dev/nvme0
nvme reset /dev/nvme0
nvidia-smi -i 0
nvidia-smi --query-gpu=name,memory.used --format=csv
update-ca-certificates
update-ca-certificates -f
# ネットワークと暗号
curl https://example.com/
curl -o page.html https://example.com/
curl -O https://example.com/app.tar.gz
curl -L https://example.com/
curl -fsSL https://example.com/install.sh -o install.sh
curl -I https://example.com/
curl -i https://example.com/api
curl -v https://example.com/
curl -X DELETE https://example.com/api/items/5
curl -H 'Accept: application/json' https://example.com/api
curl -d 'name=app' https://example.com/api/items
curl -H 'Content-Type: application/json' -d '{"name":"app"}' https://example.com/api/items
curl -u user https://example.com/private
curl -k https://localhost:8443/
curl -F 'file=@photo.jpg' https://example.com/upload
curl -A 'Mozilla/5.0' https://example.com/
curl -b cookie.txt -c cookie.txt https://example.com/
curl -e https://example.com/ https://example.com/page
curl -x http://proxy:8080 https://example.com/
curl -m 10 https://example.com/
curl -s -o /dev/null -w '%{http_code}\n' https://example.com/
curl -C - -O https://example.com/big.iso
curl -T report.pdf ftp://example.com/
curl -G -d 'q=linux' https://example.com/search
curl --connect-timeout 5 https://example.com/
curl --retry 3 --retry-delay 5 https://example.com/
curl --resolve example.com:443:127.0.0.1 https://example.com/
curl --compressed https://example.com/
curl --create-dirs -o out/page.html https://example.com/
curl --limit-rate 1M -O https://example.com/big.iso
curl --data-binary @data.bin https://example.com/api
curl --data-urlencode 'q=日本語' https://example.com/search
curl --json '{"name":"app"}' https://example.com/api/items
curl --cacert ca.pem https://example.com/
curl --cert client.pem --key client.key https://example.com/
curl -D headers.txt https://example.com/
curl -4 https://example.com/
curl -6 https://example.com/
curl --http2 -I https://example.com/
curl -r 0-99 https://example.com/data.bin
curl --unix-socket /var/run/docker.sock http://localhost/info
curl -# -O https://example.com/big.iso
curl -N https://example.com/stream
curl --socks5 127.0.0.1:1080 https://example.com/
wget https://example.com/app.tar.gz
wget -O app.tar.gz https://example.com/latest
wget -c https://example.com/big.iso
wget -q https://example.com/app.tar.gz
wget -b https://example.com/big.iso
wget -N https://example.com/data.csv
wget --no-check-certificate https://localhost:8443/
wget -r -l 2 https://example.com/docs/
wget -i urls.txt
wget -P /tmp https://example.com/app.tar.gz
ssh user@server
ssh -p 2222 user@server
ssh -i ~/.ssh/id_ed25519 user@server
ssh user@server 'df -h'
ssh -L 13306:db:3306 user@server
ssh -N -f -L 8080:localhost:80 user@server
ssh -R 8080:localhost:3000 user@server
ssh -D 1080 user@server
ssh -J bastion user@server
ssh -A user@server
ssh -v user@server
ssh -t user@server 'sudo systemctl restart nginx'
ssh -o StrictHostKeyChecking=no user@server
ssh -X user@server
scp app.conf user@server:/tmp/
scp user@server:/var/log/app.log .
scp -r dist/ user@server:/var/www/
scp -P 2222 app.conf user@server:/tmp/
scp -i ~/.ssh/id_ed25519 app.conf user@server:/tmp/
scp -p app.conf user@server:/tmp/
sftp user@server
sftp -P 2222 user@server
sftp -i ~/.ssh/id_ed25519 user@server
ssh-keygen -t ed25519
ssh-keygen -t rsa -b 4096
ssh-keygen -t ed25519 -f ~/.ssh/id_work -C 'work'
ssh-keygen -R server
ssh-keygen -lf ~/.ssh/id_ed25519.pub
ssh-keygen -p -f ~/.ssh/id_ed25519
ssh-copy-id user@server
ssh-copy-id -p 2222 user@server
ssh-copy-id -i ~/.ssh/id_ed25519.pub user@server
ssh-add
ssh-add ~/.ssh/id_ed25519
ssh-add -l
ssh-add -d ~/.ssh/id_ed25519
ssh-add -D
ssh-agent bash
ssh-agent -k
ssh-keyscan server >> ~/.ssh/known_hosts
ssh-keyscan -H -t ed25519 server
ssh-keyscan -p 2222 server
sshd -t
sshd -T
sshd -t -f /etc/ssh/sshd_config.new
sshd -D -p 2222
sshd -d
rsync -av src/ backup/
rsync -avn --delete src/ backup/
rsync -a --delete src/ backup/
rsync -avz dist/ user@server:/var/www/
rsync -avz -e 'ssh -p 2222' dist/ user@server:/var/www/
rsync -av --exclude='*.log' src/ backup/
rsync -ah --progress big.iso /backup/
rsync -aP big.iso user@server:/data/
rsync -r src/ backup/
rsync -au src/ backup/
rsync -ac src/ backup/
rsync -ai src/ backup/
rsync -av --exclude-from=exclude.txt src/ backup/
rsync -av --include='*.conf' --exclude='*' etc/ backup/
rsync -av --bwlimit=1000 src/ user@server:/data/
rsync -av --ignore-existing src/ backup/
rsync -av --remove-source-files done/ archive/
rsync -a --link-dest=/backup/monday /home/ /backup/tuesday/
rsync -av --files-from=list.txt src/ backup/
rsync -av --chown=www-data:www-data dist/ /var/www/
rsync -av --stats src/ backup/
ping example.com
ping -c 4 example.com
ping -i 0.5 example.com
ping -W 2 -c 1 192.168.0.1
ping -w 10 example.com
ping -4 example.com
ping -6 example.com
ping -s 1400 example.com
ping6 -c 4 ::1
ping6 -i 2 ::1
ping6 -I eth0 fe80::1
traceroute example.com
traceroute -n example.com
traceroute -m 15 example.com
traceroute6 -n -m 15 example.com
tracepath example.com
tracepath -n example.com
tracepath6 -n example.com
mtr example.com
mtr -n example.com
mtr -rwc 10 example.com
ip addr
ip addr show eth0
ip -br addr
ip -c addr
ip -4 addr
ip -6 addr
ip route
ip route get 8.8.8.8
ip addr add 192.168.0.10/24 dev eth0
ip addr del 192.168.0.10/24 dev eth0
ip link show
ip link set eth0 up
ip route add default via 192.168.0.1
ip neigh show
ip rule list
ip maddress show
ip mroute show
ip mrule show
ip addrlabel show
ip ntable show
ip tcp_metrics show
ip netconf show
ip vrf show
ip macsec show
ip -s link
ip netns exec ns1 ip addr
ss -tlnp
ss -tulpn
ss -ta
ss -un
ss -s
ss -l
ss -tp state established
netstat -tlnp
netstat -an
netstat -ulnp
netstat -rn
netstat -s
ifconfig
ifconfig -a
ifconfig eth0
arp -a
arp -n
arp -d 192.168.0.1
route -n
route add default gw 192.168.0.1
dig example.com
dig +short example.com
dig -t mx example.com
dig -x 8.8.8.8
dig @1.1.1.1 example.com
host example.com
host -t mx example.com
host -a example.com
nslookup example.com
nslookup example.com 1.1.1.1
nslookup -type=TXT example.com
nc -zv example.com 443
nc -l 8080
nc -u 192.168.0.1 53
nc -w 3 -zv example.com 80
nc -nzv 192.168.0.1 22
ncat -l 8080
ncat -v example.com 80
ncat -u 192.168.0.1 53
ncat -w 3 example.com 80
telnet example.com 80
nmap 192.168.0.1
nmap -p 22,80,443 192.168.0.1
nmap -sn 192.168.0.0/24
nmap -sV 192.168.0.1
nmap -sS 192.168.0.1
nmap -sT 192.168.0.1
nmap -Pn 192.168.0.1
tcpdump -i eth0
tcpdump -i eth0 -n port 80
tcpdump -i eth0 -c 100
tcpdump -i eth0 -w capture.pcap
tcpdump -r capture.pcap
tcpdump -i eth0 -X port 53
tcpdump -i eth0 -A port 80
tshark -i eth0
tshark -i eth0 -f 'port 80' -c 100
tshark -i eth0 -w capture.pcap
tshark -r capture.pcap -Y http
tshark -n -r capture.pcap
hostname
hostname -I
hostname -f
firewall-cmd --list-all
firewall-cmd --permanent --add-service=http
firewall-cmd --permanent --add-port=8080/tcp
firewall-cmd --permanent --remove-port=8080/tcp
firewall-cmd --permanent --remove-service=http
firewall-cmd --reload
firewall-cmd --zone=public --list-all
ufw status
ufw allow 22/tcp
ufw enable
iptables -L -n -v
iptables -A INPUT -p tcp --dport 80 -j ACCEPT
iptables -I INPUT -s 192.168.0.0/24 -j ACCEPT
iptables -D INPUT 3
iptables -A OUTPUT -d 203.0.113.5 -j DROP
iptables -F INPUT
iptables -t nat -L -n
ip6tables -L -n
ip6tables -A INPUT -p tcp --dport 80 -j ACCEPT
ip6tables -I INPUT -s 2001:db8::/32 -j ACCEPT
ip6tables -D INPUT 3
ip6tables -A OUTPUT -d 2001:db8::5 -j DROP
ip6tables -F INPUT
iptables-save > rules.v4
iptables-save -t nat
ip6tables-save > rules.v6
ip6tables-save -t filter
iptables-restore < rules.v4
ip6tables-restore < rules.v6
ip6tables-restore -n < rules.v6
ip6tables-restore -t < rules.v6
nft list ruleset
nft -a list ruleset
nft -n list ruleset
whois example.com
@mail echo '本文' | mail -s '件名' user@example.com
@mail echo '本文' | mail -s '件名' -c boss@example.com user@example.com
ftp example.com
sshfs user@server:/data /mnt
sshfs -p 2222 user@server:/data /mnt
sshfs -o reconnect user@server:/data /mnt
sshpass -f pass.txt ssh user@server
sshpass -e ssh user@server
sshpass -f ~/.ssh/pass.txt ssh user@server
dhclient eth0
dhclient -v eth0
dhclient -r eth0
ethtool eth0
ethtool -i eth0
ethtool -S eth0
nmcli device status
nmcli networking off
nmcli radio wifi off
nmcli connection show
nmcli connection show --active
nmcli connection up office
nmcli connection down office
nmcli connection edit office
nmcli connection monitor office
nmcli connection delete office
nmcli connection export office
nmcli connection add type ethernet ifname eth0 con-name office
nmcli connection modify office ipv4.method auto
nmcli connection load /etc/NetworkManager/system-connections/office.nmconnection
nmcli connection clone office office2
nmcli connection import type openvpn file client.ovpn
nmcli device show eth0
nmcli device connect eth0
nmcli device disconnect eth0
nmcli device reapply eth0
nmcli device monitor eth0
nmcli device modify eth0 ipv4.method auto
nmcli device set eth0 managed no
nmcli device delete br0
nmcli device wifi list
iperf3 -s
iperf3 -c server
iperf3 -c server -t 30 -R
iperf3 -c server -u
iperf3 -c server -p 5202
resolvectl status
resolvectl query example.com
resolvectl dns eth0 1.1.1.1
resolvectl domain eth0 example.com
resolvectl default-route eth0 yes
resolvectl mdns eth0 no
resolvectl dnssec eth0 yes
resolvectl dnsovertls eth0 yes
resolvectl flush-caches
ab -n 1000 -c 10 http://localhost/
ab -t 30 http://localhost/
ab -n 1000 -k http://localhost/
ab -n 100 -H 'Accept: text/html' http://localhost/
arping -c 3 -I eth0 192.168.0.1
fping -a -g 192.168.0.0/24
fping -u < hosts.txt
fping -c 3 server1 server2
fping -q -c 3 server1
ifup eth0
ifup -v eth0
ifdown eth0
ifdown -a
ifdown -v eth0
tc qdisc show dev eth0
tc -s qdisc show dev eth0
bridge link show
bridge -s link show
nstat
nstat -a
nstat -z
nsupdate < update.txt
nsupdate -v -k /etc/ddns.key update.txt
named-checkconf
named-checkconf -z /etc/named.conf
named-checkconf -p
named-checkzone example.com example.com.zone
rndc status
rndc reload
rndc -s 192.168.0.5 status
iftop -i eth0
iftop -n -P
certbot --nginx -d example.com
certbot --apache -d example.com
certbot --standalone -d example.com
certbot --webroot -w /var/www/html -d example.com
certbot -n --nginx -d example.com
certbot certonly --standalone -d example.com
certbot certonly --webroot -w /var/www/html -d example.com
certbot certonly --nginx -d example.com --dry-run
certbot certonly --apache -d example.com
certbot certonly -n --standalone -d example.com
certbot renew
certbot renew --dry-run
certbot delete --cert-name example.com
certbot install --nginx -d example.com
certbot install --apache -d example.com
a2ensite example
a2dissite example
a2enconf example
a2disconf example
a2enmod rewrite
a2dismod rewrite
w3m https://example.com/
w3m -dump https://example.com/
lynx https://example.com/
lynx -dump https://example.com/
lynx -source https://example.com/
links https://example.com/
links -dump https://example.com/
postqueue
mailq
postqueue -p
postqueue -f
postsuper -d ALL
postsuper -h ALL
postconf -n
postconf -d
postconf -e 'myhostname = mail.example.com'
postmap /etc/postfix/virtual
postmap -q bob@example.com /etc/postfix/virtual
postfix reload
postfix -c /etc/postfix2 start
exim -bp
exim -bpc
exim -qff
exim -bt bob@example.com
exim -Mrm 1rABCD-000000-00
sendmail user@example.com < mail.txt
sendmail -i -f app@example.com user@example.com < mail.txt
ipset create blocklist hash:ip
ipset add blocklist 203.0.113.5 -exist
netplan try
netplan status eth0
grpcurl -plaintext localhost:50051 list
grpcurl -insecure -H 'authorization: token' localhost:443 list
grpcurl -plaintext -d '{"id": 5}' localhost:50051 app.Items/Get
http https://example.com/api
http POST https://example.com/api/items name=app
http -f POST https://example.com/login user=bob
http -j POST https://example.com/api name=app
http -a user:pass https://example.com/private
http -h https://example.com/
http -b https://example.com/api
http -v https://example.com/api
http -d https://example.com/app.tar.gz
aria2c https://example.com/big.iso
aria2c -x 8 -s 8 https://example.com/big.iso
aria2c -d /tmp -o app.iso https://example.com/big.iso
mosh user@server
mosh --ssh='ssh -p 2222' user@server
kinit bob
kinit -k -t /etc/app.keytab app
kinit -l 10h bob
klist
klist -e
klist -k /etc/krb5.keytab
kdestroy -A
xhost +local:
xrandr
xrandr --output HDMI-1 --mode 1920x1080
xrandr --output HDMI-1 --auto --primary
xrandr --output HDMI-1 --off
xauth list
xauth -f ~/.Xauthority list
xwininfo -root
xwininfo -name xterm
xwininfo -id 0x1e00006
xdpyinfo -display :0
@xclip cat key.pub | xclip -selection clipboard
xclip -selection clipboard -o
@xsel cat key.pub | xsel -b -i
xsel -b -o
@wl-copy cat key.pub | wl-copy
@wl-copy cat key.pub | wl-copy -n
wl-copy -c
wl-paste > out.txt
wl-paste -n
xvfb-run ./test.sh
xvfb-run -a -s '-screen 0 1280x1024x24' ./test.sh
openssl x509 -in cert.pem -text -noout
openssl x509 -in cert.pem -noout -dates -subject -issuer
openssl req -new -newkey rsa:2048 -nodes -keyout key.pem -out req.csr
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 365
openssl s_client -connect example.com:443 -servername example.com
openssl s_client -connect example.com:443 -showcerts
openssl rand -base64 32
openssl rand -hex 16
openssl genrsa -out key.pem 2048
openssl enc -aes-256-cbc -pbkdf2 -in data.txt -out data.enc
openssl enc -d -aes-256-cbc -pbkdf2 -in data.enc -out data.txt
openssl dgst -sha256 app.iso
openssl dgst -sha512 app.iso
openssl dgst -sha256 -sign key.pem -out app.sig app.iso
openssl dgst -sha256 -verify pub.pem -signature app.sig app.iso
openssl pkcs12 -export -in cert.pem -inkey key.pem -out cert.p12
openssl pkcs12 -in cert.p12 -nokeys -out cert.pem
openssl pkcs12 -in cert.p12 -nocerts -out key.pem
openssl rsa -in key.pem -pubout -out pub.pem
openssl rsa -in key.pem -text -noout
openssl rsa -in key.pem -check
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out key.pem
openssl ecparam -name prime256v1 -genkey -out key.pem
openssl pkcs8 -topk8 -nocrypt -in key.pem -out key8.pem
openssl verify -CAfile ca.pem cert.pem
openssl verify -CAfile ca.pem -untrusted chain.pem cert.pem
openssl passwd -6
openssl passwd -6 -salt abcd
openssl passwd -6 -stdin < pass.txt
openssl crl -in crl.pem -text
openssl ca -in req.csr -out cert.pem
openssl speed rsa2048
openssl dhparam -out dh.pem 2048
openssl s_server -accept 4433 -cert cert.pem -key key.pem
gpg -c secret.txt
gpg -d secret.txt.gpg > secret.txt
gpg -e -r bob secret.txt
gpg -o out.txt -d secret.txt.gpg
gpg -s report.txt
gpg --verify app.tar.gz.sig app.tar.gz
gpg --import key.asc
gpg --list-keys
gpg --gen-key
gpg -a --export bob > bob.asc
keytool -list -keystore app.jks
keytool -importcert -alias ca -file ca.pem -keystore app.jks
keytool -exportcert -alias app -file app.cer -keystore app.jks
keytool -genkeypair -alias app -keystore app.jks
keytool -delete -alias ca -keystore app.jks
keytool -printcert -file cert.pem
keytool -list -cacerts
firejail firefox
firejail --private=/tmp/home firefox
firejail --net=none vlc video.mp4
firejail --noprofile --read-only=/srv ./app
firejail --profile=app.profile ./app
firejail --whitelist=~/Downloads firefox
firejail --blacklist=~/.ssh ./app
bwrap --ro-bind / / --unshare-net bash
bwrap --ro-bind / / --tmpfs /tmp --bind work /work --unshare-all --share-net --die-with-parent bash
clamscan -r /home
clamscan -r --move=/quarantine /home
sftp -b commands.txt user@server
ssh-keygen -t ed25519 -N '' -f ~/.ssh/id_deploy
ip monitor route
ip tunnel show
ip tuntap add dev tap0 mode tap
ip nexthop show
ip token list
ip stats show
ip xfrm state
ncat -l -k 8080
ncat -z example.com 443
ncat --ssl example.com 443
iptables-restore -n < rules.v4
iptables-restore -t < rules.v4
openssl ciphers -v HIGH
openssl rehash /etc/ssl/certs
nmcli general status
resolvectl llmnr eth0 no
resolvectl revert eth0
socat TCP-LISTEN:8080,fork TCP:localhost:80
nft -f /etc/nftables.conf
ssh-agent -s
sendmail -t < mail.txt
ifup -a
brctl show
xset q
xdg-open https://example.com/
certbot renew -n
certbot --nginx -d example.com --dry-run
netplan try --timeout 30
netplan get ethernets
netplan set ethernets.eth0.dhcp4=true
clamscan -r -i /home
clamscan -r --remove /quarantine
wg show
wg-quick up wg0
# git、コンテナ、クラウド
git -C ~/app status
git init
git init -b main
git clone https://github.com/git/git.git
git clone -b develop https://example.com/app.git
git clone --depth 1 https://example.com/app.git app
git status
git status -sb
git add README.md
git add -A
git add -p
git add -u
git commit -m '誤字を直す'
git commit -am '誤字を直す'
git commit --amend --no-edit
git commit --fixup a1b2c3d
git push
git push -u origin main
git push --force-with-lease
git push -f origin topic
git push origin --delete topic
git push --tags
git pull
git pull -r
git pull --ff-only
git pull origin main
git fetch
git fetch --prune
git fetch --all
git checkout main
git checkout -b topic
git checkout -- README.md
git switch main
git switch -c topic
git switch -
git restore README.md
git restore --staged README.md
git restore -s HEAD~1 README.md
git branch
git branch -a
git branch -d topic
git branch -D topic
git branch -m new-name
git branch -vv
git merge topic
git merge --no-ff topic
git merge --squash topic
git merge --abort
git rebase main
git rebase -i HEAD~3
git rebase --continue
git rebase --abort
git rebase --skip
git log --oneline --graph --all
git log -n 5
git log -p README.md
git log --stat
git log --since='1 week ago' --author=bob
git log --grep='fix'
git diff
git diff --staged
git diff main topic
git diff -w
git diff --stat
git diff --name-only HEAD~1
git show HEAD
git show --stat HEAD
git reset README.md
git reset --soft HEAD~1
git reset --mixed HEAD~1
git reset --hard origin/main
git revert a1b2c3d
git revert --no-edit a1b2c3d
git cherry-pick a1b2c3d
git cherry-pick -x a1b2c3d
git cherry-pick -n a1b2c3d
git cherry-pick --abort
git stash
git stash -u
git stash push -m '作業中'
git stash pop
git stash apply stash@{1}
git stash drop stash@{1}
git stash show stash@{1}
git stash list
git remote -v
git remote add origin https://example.com/app.git
git remote remove origin
git remote show origin
git remote get-url origin
git remote prune origin
git remote set-url origin https://example.com/new.git
git remote rename origin upstream
git tag v1.0
git tag -a v1.0 -m '最初の版'
git tag -l 'v1.*'
git tag -d v1.0
git rm old.txt
git rm --cached secret.env
git rm -r old_dir
git mv old.txt new.txt
git config --global user.name 'Taro'
git config -l
git blame app.py
git blame -L 10,20 app.py
git blame -w app.py
git grep TODO
git grep -n TODO
git grep -il todo
git clean -n
git clean -fd
git reflog
git hash-object README.md
git diff-index --cached HEAD
git diff-index --quiet HEAD
git update-index --refresh
git update-index --assume-unchanged config.yml
git update-index --no-assume-unchanged config.yml
git symbolic-ref HEAD
git ls-files
git ls-tree HEAD
git ls-tree -r --name-only HEAD
git cat-file -p HEAD
git cat-file -t a1b2c3d
git for-each-ref refs/heads
git for-each-ref --sort=-committerdate --format='%(refname:short)' refs/heads
git show-ref main
git show-ref --verify -q refs/heads/main
git merge-base main topic
git rev-parse HEAD
git rev-parse --abbrev-ref HEAD
git rev-list --count HEAD
git rev-list -n 1 main
git ls-remote origin
git ls-remote --heads origin
git check-ignore -v app.log
git count-objects -vH
git worktree add ../hotfix main
git worktree remove ../hotfix
git worktree list
git bisect start HEAD v1.0
git bisect good v1.0
git bisect bad
git bisect old a1b2c3d
git bisect skip a1b2c3d
git bisect run ./test.sh
git bisect replay bisect.log
git submodule update --init --recursive
git apply fix.patch
git apply --stat fix.patch
git apply --index fix.patch
git apply --check fix.patch
git am fix.patch
git am -3 fix.patch
git am --continue
git am --skip
git format-patch -3
git archive --format=tar.gz -o app.tar.gz HEAD
git describe --tags
git shortlog -sn
git fsck
git fsck --lost-found
git gc
git mergetool
git mergetool -t vimdiff
git difftool main topic
git difftool -d --staged
git difftool -t vimdiff
git whatchanged main..topic
git filter-branch --tree-filter 'rm -f secret.env' HEAD
git prune -n
git repack -a -d
git update-ref refs/heads/topic a1b2c3d
git commit-tree a1b2c3d -m '最初のコミット'
git read-tree HEAD
git checkout-index -a
git merge-file mine.txt base.txt yours.txt
git diff-tree -r HEAD
git diff-files --name-only
git name-rev a1b2c3d
git verify-commit HEAD
git verify-tag v1.0
git var GIT_EDITOR
git interpret-trailers message.txt
git lfs track '*.psd'
docker run hello-world
docker run -it --rm ubuntu bash
docker run -d --name web -p 8080:80 nginx
docker run -v ./data:/data alpine ls /data
docker run -e APP_ENV=prod app:1.0
docker run -w /app -v .:/app node npm test
docker run --network host nginx
docker run --restart=always -d nginx
docker ps
docker ps -a
docker ps -q
docker ps -f status=exited
docker exec -it web bash
docker exec -u root web id
docker exec -e DEBUG=1 web ./check.sh
docker exec -w /app web ls
docker logs web
docker logs -f --tail 100 web
docker logs --since 1h web
docker logs -t web
docker stop web
docker start web
docker restart web
docker kill web
docker pause web
docker unpause web
docker wait web
docker port web
docker diff web
docker top web
docker attach web
docker rm web
docker inspect web
docker rm -f web
docker rm -v web
docker inspect -f '{{.State.Status}}' web
docker images
docker images -a
docker images -q
docker rmi app:1.0
docker rmi -f app:1.0
docker pull nginx:1.27
docker push registry.example.com/app:1.0
docker build -t app:1.0 .
docker build -f docker/Dockerfile -t app:1.0 .
docker build --no-cache -t app:1.0 .
docker build --build-arg VERSION=1.0 -t app:1.0 .
docker tag app:1.0 registry.example.com/app:1.0
docker stats
docker stats --no-stream
docker stats --format '{{.Name}}: {{.CPUPerc}}'
docker login registry.example.com
docker logout registry.example.com
docker rename web web-old
docker commit web app:test
docker save -o app.tar app:1.0
docker load -i app.tar
docker history app:1.0
docker cp web:/etc/nginx/nginx.conf .
docker update -m 512m --cpus 2 web
docker update --restart=always web
docker update --pids-limit 100 web
docker create --name web -p 8080:80 nginx
docker create -it --rm alpine
docker create -v ./data:/data -e APP_ENV=prod -w /app app:1.0
docker export -o web.tar web
docker import web.tar app:imported
docker events --since 1h
docker events --since 1h --until 10m
docker events -f container=web
docker search nginx
docker search --limit 5 nginx
docker search -f is-official=true nginx
docker container ls
docker container ls -a
docker container ls -q
docker container ls -f status=exited
docker container prune
docker container cp web:/etc/hosts .
docker container rename web web-old
docker container commit web app:test
docker image ls
docker image ls -a
docker image ls -q
docker image rm -f app:1.0
docker image prune -a
docker image import web.tar app:imported
docker volume create data
docker volume rm data
docker volume inspect data
docker volume prune -a
docker network ls
docker network create app-net
docker network rm app-net
docker network inspect app-net
docker network connect app-net web
docker network disconnect app-net web
docker system df
docker system prune
docker system prune -a --volumes
docker system events --since 1h
docker system events --since 1h --until 10m -f container=web
docker context use prod
docker context inspect prod
docker buildx build -t app:1.0 --push .
docker buildx build -t app:1.0 --load .
docker buildx build --platform linux/amd64,linux/arm64 -t app:1.0 .
docker buildx build -f docker/Dockerfile --no-cache --build-arg VERSION=1.0 .
docker buildx create --name builder
docker buildx use builder
docker buildx inspect builder
docker buildx rm builder
docker buildx bake web
docker compose up -d
docker compose up --build
docker compose down
docker compose down -v
docker compose ps
docker compose logs -f web
docker compose build web
docker compose stop web
docker compose start web
docker compose restart web
docker compose pull web
docker compose top web
docker compose images web
docker compose rm web
docker compose kill web
docker compose exec web bash
docker compose run --rm web bash
docker compose run --build web ./test.sh
docker compose run -d -P web
docker compose run -e DEBUG=1 web ./test.sh
docker compose cp web:/app/log.txt .
docker compose config
docker compose -f compose.prod.yml up -d
docker compose -p myapp up -d
docker compose --profile debug up -d
docker swarm init --advertise-addr 192.168.0.10
docker swarm join --token SWMTKN-1-abc 192.168.0.10:2377
docker swarm leave -f
docker swarm join-token worker
docker service ls
docker service ls -f name=web
docker service ps web
docker service rollback web
docker service rm web
docker service ps -f desired-state=running web
docker service inspect --pretty web
docker service logs -f web
docker service logs -n 100 web
docker service scale web=3
docker node ls
docker node ls -f role=worker
docker node ps node1
docker node inspect --pretty node1
docker node rm node1
docker stack deploy -c compose.yml app
docker stack ps app
docker stack services app
docker stack rm app
podman run -it --rm alpine sh
podman ps -a
buildah bud -t app:1.0 -f Dockerfile .
cosign sign -y --key cosign.key registry.example.com/app:1.0
cosign verify --key cosign.pub registry.example.com/app:1.0
kubectl get pods
kubectl get pods -A
kubectl get pods -n app -o wide
kubectl get pods -l app=web
kubectl get pods -w
kubectl get -f app.yaml
kubectl --context=prod get nodes
kubectl describe pod web-1
kubectl describe pods -A
kubectl describe -f app.yaml
kubectl logs web-1
kubectl logs -f web-1 -c app
kubectl logs --previous web-1
kubectl exec -it web-1 -- bash
kubectl exec web-1 -c app -- ls /app
kubectl apply -f app.yaml
kubectl apply -R -f manifests/
kubectl apply -f app.yaml -l app=web
kubectl apply -f app.yaml -o yaml
kubectl create -f app.yaml
kubectl create namespace dev
kubectl create deployment web --image=nginx
kubectl delete pod web-1
kubectl delete -f app.yaml
kubectl delete pods --all
kubectl delete pods -l app=web -A
kubectl delete pod web-1 -o name
kubectl edit deployment web
kubectl edit -f app.yaml
kubectl scale deployment web --replicas=3
kubectl scale -f app.yaml --replicas=3
kubectl scale deployment -l app=web --replicas=3
kubectl scale deployment web --replicas=3 -o yaml
kubectl rollout status deployment/web
kubectl rollout restart deployment/web
kubectl rollout restart -f app.yaml
kubectl rollout undo deployment/web
kubectl rollout undo deployment/web -o yaml
kubectl rollout history deployment/web
kubectl port-forward svc/web 8080:80
kubectl port-forward --address 0.0.0.0 pod/web-1 8080:80
kubectl cp web-1:/app/log.txt log.txt
kubectl cp web-1:/app/log.txt log.txt -c app
kubectl top nodes
kubectl top pod
kubectl top pod -l app=web --containers
kubectl config view --minify
kubectl config view --raw -o json
kubectl config get-contexts
kubectl config get-contexts -o name
kubectl config use-context prod
kubectl config set-context --current --namespace=dev
kubectl config set clusters.dev.server https://10.0.0.5:6443
kubectl config unset current-context
kubectl config rename-context old new
kubectl config delete-context dev
kubectl config delete-cluster dev
kubectl config delete-user dev
kubectl config set-cluster dev --server=https://10.0.0.5:6443
kubectl config set-credentials bob --token=abc
kubectl get events
kubectl events -A
kubectl set image deployment/web web=nginx:1.27
kubectl set image deployment --all web=nginx:1.27 -o yaml
kubectl set env deployment/web APP_ENV=prod
kubectl set env deployment/web APP_ENV=prod -o yaml
kubectl set resources deployment/web --limits=cpu=500m,memory=512Mi
kubectl set resources deployment/web --limits=cpu=500m -o yaml
kubectl run web --image=nginx
kubectl run tmp -it --rm --image=busybox -- sh
kubectl expose deployment web --port=80
kubectl expose -f app.yaml --port=80
kubectl label pod web-1 env=dev
kubectl label pods -l app=web env=dev -o yaml
kubectl annotate pod web-1 note='調査中'
kubectl annotate pods -l app=web note=test -o yaml
kubectl patch deployment web -p '{"spec":{"replicas":3}}'
kubectl patch -f app.yaml -p '{"spec":{"replicas":3}}' -o yaml
kubectl cordon node1
kubectl uncordon node1
kubectl drain node1
kubectl taint nodes node1 dedicated=db:NoSchedule
kubectl taint nodes -l role=db dedicated=db:NoSchedule -o yaml
kubectl wait --for=condition=Ready pod/web-1 --timeout=60s
kubectl wait --for=delete -f app.yaml
kubectl autoscale deployment web --min=2 --max=5
kubectl autoscale -f app.yaml --max=5 -o yaml
kubectl diff -f app.yaml
kubectl version
kubectl version -o json
kubectl replace -f app.yaml
kubectl replace --force -f app.yaml
kubectl replace --dry-run=server -f app.yaml
kubectl debug web-1 -it --image=busybox --target=app
kubectl proxy
kubectl proxy -p 8001
kubectl attach web-1 -it
kubectl attach web-1 -c app
kubectl explain pod.spec
kubectl certificate approve csr-1
kubectl certificate deny csr-1
helm install web bitnami/nginx
helm install web ./chart -f values.yaml --set replicaCount=3
helm install web bitnami/nginx --version 15.0.0 --create-namespace -n dev
helm install web ./chart --wait --timeout 5m
helm install web ./chart --atomic
helm install web ./chart --dry-run=client
helm upgrade web ./chart
helm upgrade --install web ./chart -f values.yaml
helm upgrade web ./chart --set replicaCount=3 --version 15.0.0
helm upgrade --install web ./chart -n dev --create-namespace --wait --timeout 5m
helm upgrade web ./chart --atomic
helm list
helm list -A
helm status web
helm history web
helm uninstall web
helm test web
helm rollback web 3
helm get manifest web
helm get notes web
helm get hooks web
helm get all web
helm get values web
helm template web ./chart
helm template web ./chart -f values.yaml --set replicaCount=3
helm template web bitnami/nginx --version 15.0.0
helm lint ./chart
helm repo add bitnami https://charts.bitnami.com/bitnami
helm repo remove bitnami
helm repo update
helm search repo nginx
helm search hub nginx
helm show chart bitnami/nginx
helm show readme bitnami/nginx
helm show all bitnami/nginx
helm show values bitnami/nginx
helm pull bitnami/nginx --untar --version 15.0.0
helm create chart
helm package ./chart
helm push chart-1.0.0.tgz oci://registry.example.com/charts
helm dependency list ./chart
helm dependency update ./chart
helm dependency build ./chart
kustomize build overlays/prod
kustomize build -o out.yaml overlays/prod
kustomize edit set image nginx=nginx:1.27
kind create cluster
kind create cluster --name dev
kind delete cluster --name dev
k9s -n app
stern web
stern -n app -s 10m web
trivy image nginx:1.27
trivy image -f json nginx:1.27
etcdctl get /app --prefix
etcdctl --endpoints=https://10.0.0.5:2379 endpoint health
vault status
vault kv get -mount=secret app
vault kv get -mount=secret -version=2 app
vault kv delete -mount=secret -versions=2 app
consul members
consul agent -dev
consul kv get -recurse app/
terraform init
terraform init -upgrade
terraform init -reconfigure
terraform init -backend-config=prod.hcl
terraform -chdir=infra plan
terraform plan
terraform plan -out=plan.tfplan
terraform plan -var='region=ap-northeast-1'
terraform plan -var-file=prod.tfvars
terraform plan -target=aws_instance.web
terraform apply
terraform apply plan.tfplan
terraform apply -auto-approve
terraform apply -var='region=ap-northeast-1'
terraform destroy
terraform destroy -target=aws_instance.web
terraform destroy -auto-approve -var='env=dev' -var-file=dev.tfvars
terraform fmt -recursive
terraform fmt -check -diff
terraform validate
terraform show
terraform show -json plan.tfplan
terraform output
terraform output -json
terraform import aws_instance.web i-0123456789
terraform import -var-file=prod.tfvars -var='env=prod' aws_instance.web i-0123456789
terraform state list
terraform state show aws_instance.web
terraform state mv aws_instance.web aws_instance.app
terraform state rm aws_instance.web
terraform state push terraform.tfstate
terraform state replace-provider hashicorp/aws registry.example.com/aws
terraform workspace new dev
terraform workspace select dev
terraform workspace delete dev
terraform refresh -target=aws_instance.web
terraform refresh -var='env=dev' -var-file=dev.tfvars
terraform console -var='env=dev'
terraform get -update
terraform taint aws_instance.web
terraform untaint aws_instance.web
terraform providers lock -platform=linux_amd64
terraform providers schema -json
terraform providers mirror ./mirror
terraform logout app.terraform.io
terraform test -filter=tests/web.tftest.hcl
ansible all -m ping
ansible web -i hosts -a 'uptime'
ansible web -b -K -m apt -a 'name=nginx state=present'
ansible all -u admin -m ping
ansible all -l web1 -m ping
ansible all -e env=prod -m debug -a 'var=env'
ansible all -D -C -m copy -a 'src=app.conf dest=/etc/app.conf'
ansible-playbook -i hosts site.yml
ansible-playbook -i hosts site.yml --check --diff
ansible-playbook site.yml --limit web --tags deploy
ansible-playbook site.yml -b -K -u admin
ansible-playbook site.yml -e env=prod
ansible-vault encrypt secret.yml
ansible-vault edit secret.yml
aws --region ap-northeast-1 ec2 describe-instances
aws --profile dev sts get-caller-identity
aws configure
aws configure --profile dev
aws configure set region ap-northeast-1
aws configure get region
aws sso login
aws s3 ls
aws s3 ls s3://my-bucket/ --recursive --human-readable --summarize
aws s3 cp app.zip s3://my-bucket/
aws s3 cp s3://my-bucket/logs/ logs/ --recursive
aws s3 cp dist/ s3://my-bucket/ --recursive --exclude '*' --include '*.html' --dryrun
aws s3 mv old.txt s3://my-bucket/
aws s3 mv logs/ s3://my-bucket/logs/ --recursive --exclude '*' --include '*.gz' --dryrun
aws s3 sync dist/ s3://my-bucket/
aws s3 sync dist/ s3://my-bucket/ --delete --dryrun
aws s3 sync dist/ s3://my-bucket/ --exclude '*' --include '*.html'
aws s3 rm s3://my-bucket/old.txt
aws s3 rm s3://my-bucket/logs/ --recursive --dryrun
aws s3 rm s3://my-bucket/logs/ --recursive --exclude '*' --include '*.tmp'
aws s3 mb s3://my-bucket
aws s3 rb s3://my-bucket
aws s3 rb s3://my-bucket --force
aws s3 presign s3://my-bucket/report.pdf --expires-in 3600
aws sts get-caller-identity
aws sts assume-role --role-arn arn:aws:iam::123456789012:role/dev --role-session-name test
aws ec2 describe-instances
aws ec2 describe-instances --instance-ids i-0123456789abcdef0
aws ec2 describe-instances --filters Name=tag:Name,Values=web
aws ec2 start-instances --instance-ids i-0123456789abcdef0
aws ec2 stop-instances --instance-ids i-0123456789abcdef0
aws ec2 reboot-instances --instance-ids i-0123456789abcdef0
aws ec2 terminate-instances --instance-ids i-0123456789abcdef0
aws ec2 describe-security-groups --group-ids sg-0123456789abcdef0
aws ec2 wait instance-exists --instance-ids i-0123456789abcdef0
aws ec2 wait instance-running --instance-ids i-0123456789abcdef0
aws ec2 wait instance-stopped --instance-ids i-0123456789abcdef0
aws ec2 wait instance-status-ok --instance-ids i-0123456789abcdef0
aws ec2 wait system-status-ok --instance-ids i-0123456789abcdef0
aws ec2 wait instance-terminated --instance-ids i-0123456789abcdef0
aws ec2 wait image-exists --image-ids ami-0123456789abcdef0
aws ec2 wait image-available --image-ids ami-0123456789abcdef0
aws ec2 wait snapshot-completed --snapshot-ids snap-0123456789abcdef0
aws ec2 wait volume-available --volume-ids vol-0123456789abcdef0
aws ec2 wait volume-in-use --volume-ids vol-0123456789abcdef0
aws ec2 wait volume-deleted --volume-ids vol-0123456789abcdef0
aws ec2 wait vpc-exists --vpc-ids vpc-0123456789abcdef0
aws ec2 wait vpc-available --vpc-ids vpc-0123456789abcdef0
aws ec2 wait subnet-available --subnet-ids subnet-0123456789abcdef0
aws ec2 wait security-group-exists --group-ids sg-0123456789abcdef0
aws ec2 wait nat-gateway-available --nat-gateway-ids nat-0123456789abcdef0
aws ec2 wait nat-gateway-deleted --nat-gateway-ids nat-0123456789abcdef0
aws ec2 wait network-interface-available --network-interface-ids eni-0123456789abcdef0
aws ec2 wait internet-gateway-exists --internet-gateway-ids igw-0123456789abcdef0
aws ec2 wait key-pair-exists --key-names mykey
aws cloudformation deploy --template-file app.yaml --stack-name app
aws cloudformation deploy --template-file app.yaml --stack-name app --parameter-overrides Env=prod --capabilities CAPABILITY_IAM
aws cloudformation deploy --template-file app.yaml --stack-name app --no-execute-changeset
aws cloudformation package --template-file app.yaml --s3-bucket my-bucket --output-template-file out.yaml
aws ssm start-session --target i-0123456789abcdef0
aws ssm send-command --document-name AWS-RunShellScript --instance-ids i-0123456789abcdef0 --parameters commands=uptime
aws ssm send-command --document-name AWS-RunShellScript --targets Key=tag:Name,Values=web --parameters commands=uptime
aws ssm get-parameter --name /app/db/password --with-decryption
aws ssm put-parameter --name /app/env --value prod --type String --overwrite
aws logs tail /ecs/app --follow --since 1h
aws logs tail /ecs/app --filter-pattern ERROR
aws logs describe-log-groups --log-group-name-prefix /ecs/
aws ecr get-login-password | docker login --username AWS --password-stdin 123456789012.dkr.ecr.ap-northeast-1.amazonaws.com
aws ecs list-services --cluster app
aws ecs describe-services --cluster app --services web
aws ecs list-tasks --cluster app --service-name web
aws ecs describe-tasks --cluster app --tasks 0123456789abcdef
aws ecs execute-command --cluster app --task 0123456789abcdef --container web --interactive --command /bin/sh
aws ecs update-service --cluster app --service web --force-new-deployment
aws ecs update-service --cluster app --service web --desired-count 3
aws ecs wait services-stable --cluster app --services web
aws ecs wait services-inactive --cluster app --services web
aws ecs wait tasks-running --cluster app --tasks 0123456789abcdef
aws ecs wait tasks-stopped --cluster app --tasks 0123456789abcdef
aws rds describe-db-instances --db-instance-identifier mydb
aws rds describe-db-clusters --db-cluster-identifier mydb
aws elasticache describe-cache-clusters --cache-cluster-id mycache --show-cache-node-info
aws elasticache describe-replication-groups --replication-group-id mycache
aws lambda invoke --function-name app --cli-binary-format raw-in-base64-out --payload '{"id":5}' out.json
aws secretsmanager get-secret-value --secret-id app/db
gcloud compute instances list
gcloud config set project my-project
gcloud compute ssh web --project=my-project --zone=asia-northeast1-a
gcloud run deploy web --region=asia-northeast1 -q
az vm list
az vm list -g my-group -o table
az vm start -g my-group -n web
az group delete -n my-group -y
az account set -s my-subscription
gsutil ls gs://my-bucket
gsutil ls -l gs://my-bucket
gsutil cat gs://my-bucket/a.txt
gsutil du -sh gs://my-bucket
gsutil stat gs://my-bucket/a.txt
gsutil cp a.txt gs://my-bucket/
gsutil cp -n a.txt gs://my-bucket/
gsutil -m cp -r dist gs://my-bucket/
gsutil mv a.txt gs://my-bucket/
gsutil rsync -n -d -r dist gs://my-bucket
gsutil rm gs://my-bucket/a.txt
gsutil mb -l asia-northeast1 gs://my-bucket
gsutil rb gs://my-bucket
gsutil acl get gs://my-bucket
gsutil lifecycle get gs://my-bucket
pulumi up -s dev
pulumi up -y
pulumi up --skip-preview
pulumi new aws-typescript
pulumi config set region ap-northeast-1
pulumi config set --secret dbPassword
cdk deploy --all
cdk deploy MyStack --require-approval never
cdk --profile dev deploy
cdk destroy MyStack
cdk destroy --all
cdk synth MyStack
cdk init app -l typescript
sam init -r python3.12
sam build --use-container
sam deploy --guided
sam deploy --stack-name app
sam --profile dev deploy
sam logs --stack-name app -n MyFunction
sam local invoke MyFunction
sam sync --watch --stack-name app
sam delete --stack-name app
firebase deploy
firebase deploy -P prod
vercel deploy -y
netlify deploy -d dist
fly deploy -a my-app
qm list
qm destroy 100 --purge --destroy-unreferenced-disks
pct list
pct destroy 101 --purge
lxc list
lxc delete -f web
docker image inspect nginx:1.27
docker container export -o web.tar web
git fetch -t
git branch -r
git revert -n a1b2c3d
git stash -m '作業中'
git stash push -u
git remote update origin
git remote set-head origin -a
git remote set-branches origin main
git clean -fdx
git config --unset user.name
git ls-remote --tags origin
git reflog -n 20
git rev-parse --short HEAD
git worktree add -b hotfix ../hotfix main
git bisect reset main
git apply -R fix.patch
git apply --cached fix.patch
git am --abort
git format-patch origin/main -o patches/
git format-patch -1 --stdout > fix.patch
git gc --aggressive --prune=now
git fsck --full
git cherry -v origin/main
git range-diff main...topic
git notes add -m '確認済み' HEAD
git sparse-checkout set src
git bundle create app.bundle main
git maintenance run
git help commit
docker image inspect -f '{{.Id}}' nginx:1.27
podman build -t app:1.0 .
kubectl get events --sort-by=.lastTimestamp
kubectl -n app get pods
kubectl describe pods -l app=web
kubectl logs --tail=100 web-1
kubectl logs --since=10m web-1
kubectl logs -l app=web
kubectl apply -k overlays/prod
kubectl create deployment web --image=nginx -o yaml --dry-run=client
kubectl rollout restart deployment -l app=web
kubectl rollout undo deployment/web --to-revision=2
kubectl rollout pause deployment/web
kubectl rollout resume deployment/web
kubectl top pod -A --sort-by=memory
kubectl run web --image=nginx -o yaml --dry-run=client
kubectl expose deployment web --port=80 --target-port=8080
kubectl expose deployment web --port=80 -o yaml --dry-run=client
kubectl patch service web --type=merge -p '{"spec":{"type":"NodePort"}}'
kubectl drain node1 --ignore-daemonsets --delete-emptydir-data
kubectl wait --for=delete pod -l app=web
kubectl auth can-i create pods
kubectl completion bash > kubectl.bash
kubectl kustomize overlays/prod
aws --region ap-northeast-1 s3 ls
aws --output table ec2 describe-instances
aws --query Account --output text sts get-caller-identity
terraform plan -destroy
terraform apply -var-file=prod.tfvars
terraform apply -target=aws_instance.web
terraform output -raw db_host
terraform force-unlock -force 0123-4567
terraform login app.terraform.io
helm -n dev list
helm upgrade web ./chart --dry-run=client
helm get values -a web
gsutil -m rm -r gs://my-bucket/old
pulumi -s dev preview
pulumi stack ls
pulumi login s3://my-state
pulumi -y up
cdk diff MyStack
cdk bootstrap aws://123456789012/ap-northeast-1
sam validate --stack-name app
firebase deploy --only hosting
vercel --prod
minikube start --driver=docker
kubectx prod
kubens dev
trivy image --severity HIGH,CRITICAL nginx:1.27
skopeo inspect docker://docker.io/library/nginx:1.27
vagrant up
ansible-galaxy install -r requirements.yml
# データベース、開発、シェル
mysql -u app -p mydb
mysql -h db.example.com -P 3306 -u app -p
mysql -u app -p -e 'SHOW TABLES' mydb
mysql -u app -p mydb < backup.sql
mysql -u app -p -D mydb
mysql -u app -p -N -B -e 'SELECT id FROM users' mydb
mysqldump -u app -p mydb > backup.sql
mysqldump -u app -p --single-transaction mydb > backup.sql
mysqldump -h db.example.com -P 3306 -u app -p mydb > backup.sql
mysqldump -u root -p -A > all.sql
mysqldump -u app -p -B db1 db2 > dbs.sql
mysqldump -u app -p -t mydb > data.sql
mysqldump -u app -p -d mydb > schema.sql
mysqldump -u root -p -R -E mydb > backup.sql
mysqldump -u app -p -r backup.sql mydb
mysqladmin -u root -p status
mysqladmin -u root -p processlist
mysqladmin -h db.example.com -P 3306 -u root -p ping
mysqlimport -u app -p -L mydb users.csv
mysqlimport -h db.example.com -P 3306 -u app -p mydb users.txt
mysqlimport -u app -p --fields-terminated-by=, --ignore-lines=1 mydb users.csv
mysqlbinlog binlog.000001
mysqlbinlog -v binlog.000001
mysqlbinlog --start-datetime='2026-01-31 09:00:00' --stop-datetime='2026-01-31 10:00:00' binlog.000001
mysqlbinlog -d mydb binlog.000001
mysqlcheck -u root -p mydb
mysqlcheck -h db.example.com -P 3306 -u root -p -c mydb
mysqlcheck -u root -p -A -a
mysqlcheck -u root -p -o mydb
mysqlcheck -u root -p -r mydb
psql -U app -d mydb
psql -h db.example.com -p 5432 -U app -d mydb
psql -d mydb -c 'SELECT count(*) FROM users'
psql -d mydb -f migrate.sql
psql -l
psql -d mydb -At -c 'SELECT id FROM users' -o ids.txt
pg_dump mydb > backup.sql
pg_dump -h db.example.com -p 5432 -U app -Fc -f mydb.dump mydb
pg_dump -d mydb -t users > users.sql
pg_dump -n public mydb > public.sql
pg_dump -s mydb > schema.sql
pg_dump -a mydb > data.sql
pg_dump -c -C mydb > backup.sql
pg_dumpall > all.sql
pg_dumpall -h db.example.com -p 5432 -U postgres -f all.sql
pg_dumpall -g > globals.sql
pg_dumpall -r > roles.sql
pg_dumpall -s > schema.sql
pg_restore -d mydb mydb.dump
pg_restore -l mydb.dump
pg_restore -h db.example.com -p 5432 -U app -d mydb mydb.dump
pg_restore -f out.sql mydb.dump
pg_restore -d mydb -t users mydb.dump
pg_restore -d mydb -n public mydb.dump
pg_restore -s -d mydb mydb.dump
pg_restore -a -d mydb mydb.dump
pg_restore -c -C -d postgres mydb.dump
createdb mydb
createdb -O app -E UTF8 -T template0 mydb
createdb -h db.example.com -p 5432 -U postgres mydb
dropdb mydb
dropdb --if-exists mydb
dropdb -i mydb
dropdb -f mydb
dropdb -h db.example.com -p 5432 -U postgres mydb
createuser app
createuser -P app
createuser -s admin
createuser -d -r app
dropuser app
dropuser -i app
dropuser --if-exists app
pg_isready -h db.example.com
sqlite3 app.db
sqlite3 app.db 'SELECT * FROM users'
sqlite3 -csv -header app.db 'SELECT * FROM users'
sqlite3 -json app.db 'SELECT * FROM users'
sqlite3 -box app.db 'SELECT * FROM users'
sqlite3 -column app.db 'SELECT * FROM users'
sqlite3 -line app.db 'SELECT * FROM users'
sqlite3 -readonly app.db .tables
sqlite3 -separator '|' app.db 'SELECT * FROM users'
sqlite3 -cmd '.timeout 5000' app.db
redis-cli ping
valkey-cli ping
redis-cli -h cache.example.com -p 6379 info
valkey-cli -h cache.example.com -p 6379 info
redis-cli -n 1 get user:5
valkey-cli -n 1 get user:5
redis-cli --askpass ping
valkey-cli --askpass ping
redis-cli --user app --askpass ping
valkey-cli --user app --askpass ping
redis-cli -c -h node1 get user:5
valkey-cli -c -h node1 get user:5
redis-cli --tls -h cache.example.com ping
valkey-cli --tls -h cache.example.com ping
redis-cli --scan --pattern 'user:*'
valkey-cli --scan --pattern 'user:*'
redis-cli --bigkeys
valkey-cli --bigkeys
redis-server /etc/redis/redis.conf
redis-server --port 6380
redis-server --daemonize yes
redis-benchmark -q
redis-benchmark -h cache.example.com -p 6379 -c 50 -n 10000
redis-benchmark -t get,set -q
mongosh mydb
mongosh --host db.example.com --port 27017 -u app --authenticationDatabase admin
mongosh --eval 'db.users.countDocuments()' mydb
mongosh -f script.js
mongosh --json=relaxed --eval 'db.stats()' mydb
mongosh --tls --host db.example.com
mongodump -d mydb -o backup/
mongodump -d mydb -c users -q '{"age": {"$gt": 20}}'
mongodump --host db.example.com --port 27017 -u app --authenticationDatabase admin
mongodump --uri='mongodb://localhost/mydb' --gzip --archive=mydb.gz
mongorestore backup/
mongorestore --drop backup/
mongorestore -d mydb -c users backup/mydb/users.bson
mongorestore --host db.example.com --port 27017 -u app --authenticationDatabase admin backup/
mongorestore --uri='mongodb://localhost' --nsInclude='mydb.*' backup/
mongoexport -d mydb -c users -o users.json
mongoexport -d mydb -c users --type=csv -f name,age -o users.csv
mongoexport -d mydb -c users -q '{"age": 20}'
mongoexport --host db.example.com --port 27017 -u app --authenticationDatabase admin -d mydb -c users
mongoexport --uri='mongodb://localhost/mydb' -c users
mongoimport -d mydb -c users --file=users.json
mongoimport -d mydb -c users --type=csv --headerline --file=users.csv
mongoimport -d mydb -c users --drop --jsonArray --file=users.json
mongoimport --host db.example.com --port 27017 -u app --authenticationDatabase admin -d mydb -c users users.json
mongoimport --uri='mongodb://localhost/mydb' -c users users.json
sqlplus scott@orcl
sqlplus -s scott@orcl @report.sql
sqlplus -M 'CSV ON' scott@orcl @report.sql
exp scott/tiger@orcl file=scott.dmp owner=scott
imp scott/tiger@orcl file=scott.dmp full=y
sqlldr scott/tiger@orcl control=load.ctl
expdp scott/tiger@orcl schemas=scott dumpfile=scott.dmp
impdp scott/tiger@orcl schemas=scott dumpfile=scott.dmp
tnsping orcl
tnsping orcl 5
lsnrctl status
duckdb mydb.duckdb
duckdb -c "SELECT * FROM 'data.csv'"
duckdb -csv -c "SELECT * FROM 'data.parquet'"
duckdb -json -c "SELECT * FROM 'data.parquet'"
duckdb -readonly mydb.duckdb
clickhouse-client -q 'SELECT 1'
clickhouse-client -h db.example.com -d mydb
clickhouse-client -q 'SELECT 1' -f JSON
memcached -m 128 -p 11211
memcached -d -u memcache
java -jar app.jar
java -Xms512m -Xmx1g -jar app.jar
java -cp lib/app.jar com.example.Main
java -Denv=prod -jar app.jar
java -XX:+UseG1GC -jar app.jar
java -version
javac Main.java
javac -d out src/Main.java
javac -cp lib/a.jar -encoding UTF-8 Main.java
javac --release 17 Main.java
jar -cvf app.jar -C out .
jar -tf app.jar
jar -xf app.jar
jar -uf app.jar config.properties
javap com.example.Main
javap -c Main.class
javap -p Main.class
javap -v Main.class
jdeps app.jar
jdeps -s app.jar
jps
jps -lv
jps -m
jstack 1234
jcmd 1234 VM.flags
jmap -dump:live,format=b,file=heap.hprof 1234
jmap -histo 1234
jstat -gcutil 1234 1000
jstat -gc 1234
jstat -gccause 1234
jstat -class 1234
jinfo 1234
jinfo -flags 1234
jinfo -flag MaxHeapSize 1234
jinfo -sysprops 1234
mvn clean package
mvn test
mvn clean install -DskipTests
mvn -P prod package
mvn -U package
mvn -o package
mvn -X test
mvn -pl api -am package
gradle build
gradle build -x test
gradle -p app build
gradle build -Dorg.gradle.debug=true
gradle build -Penv=prod
gradle build -i
gradle build --refresh-dependencies
ant -f build.xml deploy
ant -p
npm install
npm install express
npm install --save-dev typescript
npm install -g npm
npm ci
npm run build
npm test
npm update lodash
npm update -g npm
npm list
npm list -g --depth=0
npm init
npm init -y
npm outdated
npm audit
npm unpublish my-package@1.0.0
npm pack
npm rebuild node-sass
npm search express
npm explain lodash
npm prefix -g
npm fund lodash
npm help install
npm dist-tag add my-package@1.0.0 latest
npm owner ls my-package
npm deprecate my-package@1.0.0 '新しい版を使ってください'
npm get registry
npm set registry=https://registry.example.com/
npm diff --diff=lodash@4.17.20 --diff=lodash@4.17.21
npm query ':outdated'
npm uninstall lodash
npx create-react-app web
npx -y prettier --check .
node app.js
node -e 'console.log(1 + 1)'
node -p 'process.version'
node -v
pnpm install
pnpm add express
pnpm add -D typescript
pnpm remove lodash
pnpm update lodash
pnpm run build
pnpm dlx create-vite web
bun app.ts
bun --watch app.ts
bun install
bun add express
bun add -D typescript
bun remove lodash
bun update lodash
bun run dev
bun x cowsay hi
bun test math.test.ts
bun build index.ts
bun create vite web
yarn add express
yarn install
deno run app.ts
deno run -A app.ts
deno run --allow-net=example.com --allow-read=data --allow-write=out app.ts
deno test app_test.ts
deno fmt app.ts
deno lint app.ts
deno check app.ts
deno task dev
deno install -g app.ts
python3 app.py
python3 -m venv .venv
python3 -m http.server 8000
python3 -c 'print(1 + 1)'
python3 -V
virtualenv .venv
virtualenv -p 3.12 .venv
virtualenv --system-site-packages .venv
uv pip install requests
uv pip uninstall requests
uv pip compile requirements.in
uv venv .venv
uv add requests
uv remove requests
uv run app.py
uv init app
uv python install 3.12
uv python pin 3.12
uv tool install ruff
uv tool run ruff check
poetry add requests
poetry remove requests
poetry update requests
poetry show requests
poetry new app
poetry run pytest
conda create -n ml python=3.12
conda create -y -n ml python=3.12
conda activate ml
conda install numpy
conda install -n ml -c conda-forge -y numpy
conda remove numpy
conda remove -n ml --all
conda update numpy
conda list numpy
conda search numpy
conda env create -f environment.yml
conda env export > environment.yml
conda env remove -n ml
conda env update -f environment.yml
conda clean -a
conda init bash
pytest
pytest tests/test_app.py
pytest -k login -v
pytest -x
pytest -s
pytest -q
pytest -m slow
black .
black --check .
black --diff app.py
black -l 100 app.py
ruff check .
ruff check --fix .
ruff check --watch
ruff format app.py
ruff format --check
ruff format --diff
ruff rule F401
perl -pe 's/old/new/g' data.txt
perl -i.bak -pe 's/old/new/g' data.txt
perl -ne 'print if /error/' app.log
perl -e 'print "hello\n"'
perl -E 'say "hello"'
ruby app.rb
ruby -e 'puts 1 + 1'
ruby -c app.rb
php app.php
php -r 'echo PHP_VERSION;'
php -l index.php
php -m
php -v
php -S localhost:8000
composer install
composer install --no-dev
composer require --dev phpunit/phpunit
gcc -o app main.c
gcc -Wall -O2 -o app main.c
gcc -g -o app main.c
gcc -c main.c
gcc -fsyntax-only main.c
g++ -std=c++17 -o app main.cpp
make
make -j4
make clean
make -f Makefile.prod
make -C src
make -n install
cmake -S . -B build
cmake -S . -B build -D CMAKE_BUILD_TYPE=Release
cmake -S . -B build -G Ninja
cmake --build build --target app
cmake --install build
meson setup build
meson setup build --buildtype=release
meson compile -C build
meson configure build -D prefix=/usr
ninja -C build
ninja -C build -j 4
ninja -C build -v
pkg-config --cflags --libs gtk4
pkg-config --modversion gtk4
pkg-config --exists gtk4
pkg-config --list-all
gdb ./app
gdb ./app core
gdb -p 1234
gdb -batch -ex bt ./app core
gdb -x commands.gdb ./app
valgrind ./app
valgrind --leak-check=full ./app
strace ./app
strace -p 1234
strace -f -e trace=openat ./app
ltrace ./app
ltrace -p 1234
ltrace -c ./app
ltrace -f ./app
ltrace -e malloc ./app
ltrace -o trace.txt ./app
nm app.o
nm -C app.o
nm -u app.o
nm -g libapp.a
objdump -d app
objdump -t app
objdump -h app
objdump -x app
objdump -p app
readelf -h app
readelf -S app
readelf -s app
readelf -a app
ldd ./app
strip app
strip -g app
strip -s app
strip -o app.stripped app
ctags -R .
ctags -R -f tags src
flex lexer.l
flex -o lexer.c lexer.l
flex -t lexer.l > lexer.c
bison parser.y
bison -d parser.y
bison -o parser.c parser.y
bison -v parser.y
msgfmt ja.po -o ja.mo
msgfmt -c ja.po
msgfmt -v ja.po
xgettext -o app.pot main.c
xgettext -k _ -L C -d app main.c
gettext -d app 'Hello'
gettext -s 'Hello'
ngettext -d app 'file' 'files' 3
perf stat ./app
perf stat -a sleep 5
perf stat -e cycles -r 5 ./app
perf record ./app
perf record -g -p 1234
perf record -a -F 99 sleep 10
perf record -e cycles ./app
perf trace ./app
perf trace -p 1234
perf trace -a sleep 5
perf trace -e openat ./app
perf top -p 1234
perf top -a
perf top -e cycles
perf report -i perf.data
perf script -i perf.data
perf annotate -i perf.data
perf report --stdio
perf annotate --stdio
perf annotate main
perf list hw
go run .
go build -o app
go test ./...
go test -v -run TestLogin ./...
go get github.com/spf13/cobra
go install github.com/go-delve/delve/cmd/dlv@latest
go mod init example.com/app
go mod why github.com/spf13/cobra
go fmt ./...
go vet ./...
go env GOPATH
go list ./...
go list -m all
go clean -cache
go generate ./...
go doc fmt.Println
gofmt -l .
gofmt -w main.go
gofmt -d main.go
gofmt -s -w main.go
cargo build
cargo build --release
cargo run
cargo run -r
cargo run -- --port 80
cargo test
cargo test login
cargo test -r
cargo check
cargo check -r
cargo clippy
cargo clippy -r
cargo add serde
cargo remove serde
cargo update serde
cargo search serde
cargo install ripgrep
cargo uninstall ripgrep
cargo new app
cargo init app
cargo bench parse
rustc main.rs
rustc -o app main.rs
zig run main.zig
zig run -O ReleaseFast main.zig
zig test main.zig
zig build-exe main.zig
zig build-exe -O ReleaseSmall -target aarch64-linux main.zig
zig build-lib main.zig
zig build-obj main.zig
zig ast-check main.zig
zig cc -o app main.c
zig cc -target aarch64-linux -o app main.c
zig fmt main.zig
zig translate-c main.c
zig fetch https://example.com/pkg.tar.gz
dotnet new console -o App
dotnet build
dotnet run
dotnet test
dotnet publish -c Release
dotnet publish --self-contained -r linux-x64
dotnet restore App.csproj
dotnet format --verify-no-changes
dotnet add package Newtonsoft.Json
dotnet add package Newtonsoft.Json -v 13.0.3
dotnet remove package Newtonsoft.Json
dotnet list package --outdated
dotnet nuget push app.nupkg -k KEY -s https://api.nuget.org/v3/index.json
dotnet clean App.csproj
dotnet watch run
dotnet msbuild App.csproj
dotnet dev-certs https --clean
tsc
tsc app.ts
tsc --init
tsc --outDir dist
tsc --noEmit
eslint src
eslint --fix src
eslint --ext .ts src
eslint -c eslint.config.js src
prettier --write src
prettier --check src
prettier -l src
jest
jest login.test.js
jest --watch
jest --coverage
jest -t 'login'
jest -u
vite dev
vite build
vite --port 3000
vite --host 0.0.0.0
next dev -p 3000
next dev -H 0.0.0.0
flutter run
flutter run -d chrome
hugo server -D
hugo --minify
hugo -d public
mkdocs serve
mkdocs serve -a 0.0.0.0:8000
mkdocs build -d site
bazel build //app:main
bazel build -c opt //app:main
bazel test //app:all
bazel test --test_output=errors //app:all
bazel run //app:main
bazel query 'deps(//app:main)'
bazel clean --expunge
bazel info workspace
shellcheck deploy.sh
shellcheck -s bash deploy.sh
shellcheck -e SC2086 deploy.sh
shfmt deploy.sh
shfmt -d deploy.sh
shfmt -i 2 -w deploy.sh
hyperfine './app'
hyperfine -w 3 -r 20 './app' './app2'
code .
code -n .
code -r app.py
code -d old.txt new.txt
code -w message.txt
code -g app.py:10
code --install-extension ms-python.python
ex -s script.vim
emacs app.py
emacs -nw app.py
emacs -Q
tclsh app.tcl
swipl app.pl
guile -c '(display 1)'
ocaml -e 'print_int 1'
sbcl --eval '(print 1)'
clisp -x '(+ 1 1)'
ghci -e '1 + 1'
octave --eval '1 + 1'
pypy -c 'print(1)'
jruby -e 'puts 1'
qjs -e 'console.log(1)'
ts-node app.ts
ts-node -e 'console.log(1)'
elixir -e 'IO.puts(1)'
scala -e 'println(1)'
racket -e '(display 1)'
swift -e 'print(1)'
gnuplot -e 'plot sin(x)'
gnuplot plot.gp
csh -c 'echo hi'
nu -c 'ls'
elvish -c 'echo hi'
xonsh -c 'ls'
fish -c 'ls'
svn status
svn status -u
svn status -q
svn update
svn checkout https://example.com/svn/trunk app
svn checkout -r 120 https://example.com/svn/trunk
svn commit -m '誤字を直す'
svn log
svn log -l 5
svn log -r 100:120
svn log --diff -l 1
svn log --search bob
svn diff
svn diff -r 100:120
svn diff --summarize -r 100:120
svn add new.txt
svn add --force .
svn delete old.txt
svn delete --keep-local local.conf
svn delete -m '不要なので消す' https://example.com/svn/branches/old
svn revert app.py
svn info
svn info app.py
svn info -r HEAD
svn blame app.py
svn blame -v -r 120 app.py
svn cat app.py
svn cat -r 100 app.py
svn list https://example.com/svn
svn list -vR https://example.com/svn/trunk
svn list -r 100 https://example.com/svn/trunk
svn switch https://example.com/svn/branches/topic
svn switch -r 120 https://example.com/svn/trunk
svn merge https://example.com/svn/branches/topic
svn merge --dry-run https://example.com/svn/branches/topic
svn merge -r 100:120 https://example.com/svn/trunk
svn resolve --accept=mine-full app.py
svn copy https://example.com/svn/trunk https://example.com/svn/tags/v1.0 -m 'v1.0'
svn copy -r 120 https://example.com/svn/trunk https://example.com/svn/tags/v1.0
svn move old.txt new.txt
svn move https://example.com/svn/a https://example.com/svn/b -m '名前を変える'
svn export https://example.com/svn/trunk app
svn export -r 120 https://example.com/svn/trunk app
svn cleanup
svn cleanup app
svn propset svn:ignore '*.log' .
svn propset svn:ignore -F ignore.txt .
svn propset -R svn:eol-style native src
svn propget svn:ignore .
svn propget -R svn:ignore .
svn proplist app.py
svn proplist -vR .
svn propdel svn:ignore .
svn propdel -R svn:ignore .
svn propedit svn:ignore .
svn propedit svn:externals -m '直した説明' https://example.com/svn/trunk
svn import app https://example.com/svn/trunk -m '最初の登録'
svn mkdir docs
svn mkdir --parents docs/img
svn mkdir https://example.com/svn/branches -m '作る'
svn lock logo.psd
svn lock -m '編集中' logo.psd
svn unlock logo.psd
svn relocate https://new.example.com/svn
svn changelist review app.py
svn upgrade app
svn patch fix.patch
svn patch --dry-run fix.patch
svn mergeinfo https://example.com/svn/branches/topic
svn mergeinfo --show-revs=eligible https://example.com/svn/branches/topic
svn help commit
gh auth login
gh repo clone cli/cli
gh repo create my-app --private
gh repo create my-app --public --source=. --push
gh repo view cli/cli
gh repo view -w
gh repo view --json name,url -q .url
gh repo list cli
gh repo list -L 50
gh repo fork owner/app
gh repo sync owner/app
gh repo archive owner/app
gh repo edit owner/app
gh repo delete owner/app
gh repo rename new-name
gh pr create --fill
gh pr create -t 'ログインを直す' -b '説明'
gh pr create -B main -F body.md -l bug
gh pr create -w
gh pr list
gh pr list -A bob
gh pr list -w
gh pr list -R cli/cli
gh pr view 12
gh pr view 12 -c
gh pr view 12 --json title,state -q .title
gh pr diff 12
gh pr checkout 12
gh pr checks 12
gh pr review 12
gh pr comment 12
gh pr close 12
gh pr ready 12
gh pr reopen 12
gh pr merge 12
gh pr diff -R cli/cli
gh pr checkout -R cli/cli
gh pr checks -R cli/cli
gh pr review -R cli/cli
gh pr comment -R cli/cli
gh pr close -R cli/cli
gh pr merge -R cli/cli
gh pr view -R cli/cli
gh pr create -R cli/cli
gh pr checks 12 --watch
gh pr merge 12 --squash --delete-branch
gh pr merge 12 -m
gh pr merge 12 -r
gh pr edit 12 -t '新しい題名' -b '新しい説明'
gh issue create -t '動かない' -b '手順'
gh issue create -F body.md -l bug
gh issue create -w
gh issue create -R cli/cli
gh issue list
gh issue list -L 50 -A bob
gh issue list -w
gh issue list --json number,title -q '.[].title'
gh issue list -R cli/cli
gh issue view 5
gh issue view 5 -c
gh issue view 5 -w
gh issue view 5 --json title -q .title
gh issue view 5 -R cli/cli
gh issue close 5
gh issue comment 5
gh issue reopen 5
gh issue delete 5
gh issue close 5 -R cli/cli
gh issue comment 5 -R cli/cli
gh issue edit 5 -t '新しい題名' -b '新しい説明'
gh run list
gh run list -L 5 -b main
gh run list --json status,name -q '.[].name'
gh run list -R cli/cli
gh run view 1234567890
gh run view 1234567890 --log
gh run view 1234567890 --json status -q .status
gh run view 1234567890 -R cli/cli
gh run watch 1234567890 -R cli/cli
gh run rerun 1234567890 -R cli/cli
gh run cancel 1234567890 -R cli/cli
gh run download 1234567890 -R cli/cli
gh run rerun 1234567890 --failed
gh workflow list
gh workflow list -R cli/cli
gh workflow run ci.yml
gh workflow run ci.yml -R owner/app
gh release create v1.0
gh release create v1.0 app.zip -t 'v1.0' -n '最初の版'
gh release create v1.0 -R owner/app
gh release list -R cli/cli
gh release view v1.0
gh release view v1.0 -w
gh release view -R cli/cli
gh release download v1.0
gh release download -R cli/cli
gh release edit v1.0
gh release upload v1.0 app.zip
gh release delete v1.0
gh api repos/cli/cli
gh api repos/cli/cli/issues --paginate -q '.[].title'
gh api -X POST repos/owner/app/issues -f title='動かない'
gh api -X PATCH repos/owner/app -F has_wiki=false
gh browse
gh browse 12
gh browse -R cli/cli
gh secret set API_KEY
gh variable set API_KEY
gh secret set API_KEY < api_key.txt
gh variable set API_KEY -b value
gh secret delete API_KEY
gh variable delete API_KEY
gh gist create a.txt
gh gist create -p -d '例' a.txt
gh gist view 0123456789abcdef
gh gist edit 0123456789abcdef
gh gist delete 0123456789abcdef
tig
tig README.md
tmux
tmux -L work new-session
tmux new-session -s work
tmux new-session -d -s work 'htop'
tmux new-session -c ~/app -s app
tmux attach-session -t work
tmux attach-session -d -t work
tmux detach-client -s work
tmux list-sessions
tmux list-sessions -F '#{session_name}'
tmux list-windows -a
tmux list-windows -t work -F '#{window_name}'
tmux list-panes -a
tmux list-panes -t work -F '#{pane_id}'
tmux list-clients -F '#{client_name}'
tmux list-keys
tmux list-commands split-window
tmux kill-session -t work
tmux kill-session -a
tmux kill-window -t work:1
tmux kill-pane -t 1
tmux new-window
tmux new-window -n log 'tail -f app.log'
tmux new-window -d -t work -c ~/app
tmux split-window -h
tmux split-window -v -l 10
tmux split-window -t work -c ~/app
tmux send-keys -t work 'ls' Enter
tmux send-keys -l 'hello'
tmux capture-pane -p
tmux capture-pane -p -S -100 -E -1
tmux select-pane -L
tmux select-pane -R
tmux select-pane -U
tmux select-pane -D
tmux select-pane -t 1
tmux last-pane -t work
tmux switch-client -t work
tmux rename-session -t work dev
tmux rename-window -t work:1 log
tmux resize-pane -L 10
tmux resize-pane -R 10
tmux resize-pane -U 5
tmux resize-pane -D 5
tmux resize-pane -Z
tmux resize-pane -t 1 -x 80 -y 20
tmux resize-window -t work -x 120
tmux select-layout even-horizontal
tmux select-layout -t work tiled
tmux swap-pane -s 0 -t 1
tmux swap-window -s 1 -t 2
tmux move-window -s work:1 -t dev:2
tmux move-window -r
tmux break-pane -s 1 -t work:3
tmux join-pane -s work:1 -t work:2
tmux join-pane -h -s work:1
tmux join-pane -v -s work:1
tmux respawn-pane -k -t 1
tmux pipe-pane -o 'cat >> pane.log'
tmux pipe-pane -t 1 'cat >> pane.log'
tmux run-shell ./status.sh
tmux run-shell -b -t work ./status.sh
tmux if-shell 'test -f ~/.tmux.local' 'source-file ~/.tmux.local'
tmux if-shell -t work 'true' 'kill-window'
tmux set-option -g mouse on
tmux set-option -ga status-right ' %H:%M'
tmux set-option -u mouse
tmux set-window-option -g mode-keys vi
tmux show-options -g
tmux show-options -gv mouse
tmux bind-key r source-file ~/.tmux.conf
tmux bind-key -n F5 new-window
tmux bind-key -r H resize-pane -L 5
tmux unbind-key C-b
tmux unbind-key -n F5
tmux unbind-key -a
tmux source-file ~/.tmux.conf
tmux display-message '終わりました'
tmux display-message -p -t work '#{pane_current_path}'
tmux set-environment -g APP_ENV prod
tmux set-environment -u APP_ENV
tmux show-environment -g
tmux list-buffers -F '#{buffer_name}'
tmux save-buffer out.txt
tmux load-buffer in.txt
tmux set-buffer 'hello'
tmux paste-buffer
tmux paste-buffer -t work
tmux clear-history -t work
tmux wait-for build-done
tmux wait-for -S build-done
tmux choose-tree -s
tmux choose-tree -w -t work
tmux copy-mode -t work
screen -S work
screen -r work
screen -ls
nano app.conf
nano -l app.conf
nano -c app.conf
nano -B app.conf
nano -w app.conf
vi app.conf
vim +10 app.conf
logger '処理を始めます'
logger -t backup '終わりました'
logger -p user.err '失敗しました'
man ls
man 5 crontab
man -k network
whatis ls
apropos network
info coreutils
cd /var/log
cd ..
cd -
pwd
bash deploy.sh
bash -c 'echo hello'
bash -x deploy.sh
bash -n deploy.sh
bash -e deploy.sh
bash -u deploy.sh
source ~/.bashrc
export APP_ENV=prod
unset APP_ENV
unalias ll
alias ll='ls -l'
env
env APP_ENV=prod ./app
env -i ./app
env -u HOME ./app
printenv
printenv PATH
read name
read -p '名前: ' name
read -s -p 'パスワード: ' pass
read -t 5 answer
read -r line
test -f app.conf && echo ok
eval 'echo hello'
ulimit -a
ulimit -n 4096
type ls
type -a python3
command -v git
local name=app
declare -A map
readonly VERSION=1.0
shift
exit 1
return 1
trap 'rm -f /tmp/work' EXIT
wait
sleep 5
set -euo pipefail
seq 1 10
seq -w 1 10
history
history 20
builtin cd /tmp
getopts ab:c opt
shopt
shopt -s globstar
shopt -u globstar
getopt -o ab: -l all,name: -n app -- -a -b 5
mapfile -t lines < names.txt
compgen -c git
compgen -f app
compgen -d /var/
compgen -W 'start stop' st
complete -W 'start stop' app
pushd /var/log
popd
dirs -v
stty -a
stty -echo
script
script -a session.log
script -q -c './build.sh' build.log
scriptreplay -t time.log session.log
scriptreplay -d 2 -t time.log session.log
scriptreplay -m 1 -t time.log session.log
help cd
help -d cd
help -m cd
enable -n test
enable -a
fc -l
fc -s
fc -e vim 100
caller 0
bind -P
bind '"\C-l": clear-screen'
compopt +o nospace
date
date '+%Y-%m-%d %H:%M:%S'
date -d '3 days ago' +%Y%m%d
date -u
date -s '2026-01-31 09:30:00'
date -I
cal
cal 2026
cal 1 2026
cal -3
expr 1 + 2
@bc echo '1 + 2' | bc
@bc echo 'scale=3; 10 / 3' | bc -l
dc -e '1 2 + p'
units '10 miles' km
units -t '10 miles' km
fzf
fzf -m
fzf -q app
fzf -e
fzf --height 40% --preview 'cat {}'
@entr ls *.py | entr pytest
@entr ls *.py | entr -c pytest
@entr ls app.py | entr -r python3 app.py
@entr ls -d src | entr -d make
@entr ls *.py | entr -s 'make && make test'
uuidgen
uuidgen -t
fc-list
fc-list :lang=ja
fc-list -v
notify-send '終わりました'
notify-send -t 5000 -i info 'ビルド' '終わりました'
tldr tar
tldr -u
glances
glances -t 5
ffmpeg -i in.mp4 out.mkv
ffmpeg -i in.mov -c:v libx264 -crf 23 -c:a aac out.mp4
ffmpeg -y -i in.mp4 -ss 10 -to 20 -c copy cut.mp4
ffprobe in.mp4
ffprobe -show_format -show_streams -i in.mp4
convert in.png out.jpg
convert in.png -resize 50% out.png
convert in.png -quality 80 out.jpg
convert in.png -crop 100x100+0+0 out.png
convert in.png -rotate 90 out.png
identify photo.jpg
identify -verbose photo.jpg
identify -format '%w x %h\n' photo.jpg
exiftool photo.jpg
exiftool -all= -overwrite_original photo.jpg
yt-dlp https://example.com/video
yt-dlp -F https://example.com/video
yt-dlp -f best -o video.mp4 https://example.com/video
yt-dlp -x https://example.com/video
eatmydata apt install nginx
chronic ./batch.sh
getfattr photo.jpg
getfattr -d photo.jpg
getfattr -n user.note photo.jpg
getfattr -d -m - photo.jpg
setfattr -n user.note -v 'memo' photo.jpg
setfattr -x user.note photo.jpg
bindkey -v
bindkey '^R' history-incremental-search-backward
bindkey -M viins '^A' beginning-of-line
bindkey -s '^G' 'git status\n'
bindkey -r '^R'
print -P '%F{red}error%f'
print -n 'hello'
whence ls
whence -v ls
whence -w ls
whence -a python3
strftime '%Y-%m-%d' 0
strftime -s today '%Y-%m-%d'
noglob find . -name *.log
nocorrect mv a.txt b.txt
unhash ls
unhash -f myfunc
disable ls
disable -f myfunc
disable -r time
zmodload zsh/datetime
zmodload -u zsh/datetime
autoload -Uz compinit
compinit -u
compinit -i
compinit -C
prompt -l
prompt -p adam1
zmv '(*).txt' '$1.md'
zmv -n '(*).txt' '$1.md'
zcp -n '(*).txt' '$1.md'
zln -n '(*).txt' '$1.md'
zmv -v '(*).txt' '$1.md'
zcp -v '(*).txt' '$1.md'
zln -v '(*).txt' '$1.md'
zmv -i '(*).txt' '$1.md'
zcp -i '(*).txt' '$1.md'
zln -i '(*).txt' '$1.md'
zmv -f '(*).txt' '$1.md'
zcp -f '(*).txt' '$1.md'
zln -f '(*).txt' '$1.md'
zmv -W '*.txt' '*.md'
zcp -W '*.txt' '*.md'
zln -W '*.txt' '*.md'
zmv -w '*.txt' '$1.md'
zcp -w '*.txt' '$1.md'
zln -w '*.txt' '$1.md'
zargs -n 10 -- *.log -- gzip
zargs -P 4 -n 1 -- *.log -- gzip
zargs -t -- *.log -- gzip
zargs -p -- *.log -- rm
sleep 1m
set -x
history -c
history -d 5
break
continue
exec ./app
umask 022
let i=i+1
yes | ./install.sh
tmux new-session -A -s work
tmux has-session -t work
tmux capture-pane -p -t work
tmux select-window -t work:1
nano -v app.conf
hash -r
complete -F _app app
tput cols
screen -d -r work
screen -x work
bind -p
bind -x '"\C-t": "ls"'
bind -f ~/.inputrc
compopt -o nospace
mysqldump -u app -p --triggers mydb > backup.sql
mysqladmin -u root -p -i 5 status
psql -d mydb --csv -c 'SELECT * FROM users' > users.csv
psql -d mydb -x -c 'SELECT * FROM users'
psql -d mydb -v ON_ERROR_STOP=1 -f migrate.sql
pg_isready -h db.example.com -p 5432
sqlplus -L scott@orcl
mongosh --quiet --eval 'db.stats()' mydb
mongorestore --gzip --archive=mydb.gz
mongorestore --dryRun -v backup/
jstack -l 1234
jmap -histo:live 1234
jcmd -l
mvn -q package
npm ci --omit=dev
npm uninstall -g yarn
npm start -- --port 3000
npm exec prettier -- --check .
npm link my-package
npm publish --access public
npm publish --dry-run
npm publish --tag beta
npm version patch
npm config get registry
npm cache verify
npm root -g
npm view express version
npm pkg get version
svn log -v -l 5
svn diff -c 120
svn update -r 120
svn revert -R .
svn merge -c 120 https://example.com/svn/trunk
gcc -o app main.c -lm
php -i
yarn add -D typescript
gh pr create --fill -d
gh pr list -s all
gh pr list -l bug -L 50
gh pr list --json number,title -q '.[].title'
gh pr view 12 -w
gh issue list -s closed
gh issue list -l bug
gh run list -w ci.yml
gh run view 1234567890 --log-failed
gh run view 1234567890 -w
gh release create v1.0 --generate-notes
nm -D libapp.so
readelf -d app
cmake --build build -j 4
ruby -v
ninja -C build -n
ninja -C build -t clean
uuidgen -r
fc-cache -fv
flutter build apk --release
perf stat -p 1234
perf script --stdio
zoxide query app
direnv allow
ffmpeg -i in.mp4 -t 30 -c copy cut.mp4
go test -cover ./...
go work init ./app
go tool pprof cpu.out
jshell start.jsh
pnpm exec prettier .
lua app.lua
lua -e 'print(1)'
julia app.jl
julia -e 'print(1)'
irb app.rb
groovy app.groovy
groovy -e 'println 1'
clojure app.clj
osascript -e 'display notification "done"'
R -e '1 + 1'
pwsh -c 'Get-Date'
zig build run
zig run -target x86_64-linux main.zig
uv pip install -r requirements.txt
pyenv install 3.12
nvm install 22
nvm use 22
bundle install
bundle exec rspec
pm2 start app.js -i max
notify-send -u critical 'ディスク' '残りが少なくなりました'
dotnet --version
dotnet --info
dotnet new webapi -n Api
dotnet run --project Api
dotnet test --filter Name~Login
dotnet pack App.csproj
dotnet sln add Api/Api.csproj
dotnet workload list
dotnet dev-certs https --trust
dotnet user-secrets set ApiKey secret
dotnet tool install -g dotnet-ef
dotnet ef database update
pytest --lf
tsc -w
tsc -p tsconfig.build.json
setopt extendedglob
unsetopt beep
emulate -L zsh
emulate -R zsh
functions myfunc
zmodload -F zsh/stat b:zstat
compinit -d ~/.cache/zcompdump
compdef g=git
zstyle ':completion:*' menu select
zparseopts -D -E -F -a opts h v
zparseopts -A opts n: o:
add-zsh-hook precmd vcs_info
add-zsh-hook -d precmd vcs_info
zcompile ~/.zshrc
bindkey -e
zle -N my-widget
vared -p '名前: ' name
vared -c name
print -l a b c
print -r '\n'
print -u2 'error'
whence -p ls
where python3
strftime -r '%Y-%m-%d' 2026-01-31
integer i=0
float x=1.5
private x=1
unhash -a ll
disable -a ll
limit coredumpsize 0
unlimit coredumpsize
sched +5 'echo done'
ttyctl -f
ttyctl -u
zselect -t 100
`;

  /** @typedef {{ cmd: string, name: string }} Line */
  /** level は、変更が起きるか。危険の注意が出るものは danger @typedef {{ cmd: string, text: string, opts: Set<any>, level: EffectLevel | 'danger' }} Usage */

  /** @type {Map<string, Line[]> | null} */
  let index = null;
  // 例の行を、コマンドの名前（git commit のように、サブコマンドまで）ごとに分ける。読むのは、使うときまで待つ
  function lines() {
    if (index) return index;
    index = new Map();
    for (const raw of LIST.split('\n')) {
      if (!raw || raw.startsWith('# ')) continue;
      const m = /^@(\S+) (.*)$/.exec(raw);
      const cmd = m ? m[2] : raw;
      const words = m ? [m[1]] : cmd.replace(/^sudo (?=[a-z])/, '').split(' ');
      const name = words[0].replace(/^.*\//, '');
      let spec = root.CommandDict.COMMANDS.get(name);
      let path = name;
      for (let k = 1; spec && spec.subMap && spec.subMap.has(words[k]); k++) { spec = spec.subMap.get(words[k]); path += ` ${words[k]}`; }
      const key = pathOf(spec) || path;
      if (!index.has(key)) index.set(key, []);
      index.get(key).push({ cmd, name });
    }
    return index;
  }
  // サブコマンドの名前が別名でも、同じものになるように、辞書の名前でつなぐ
  /** @param {any} spec @returns {string} */
  function pathOf(spec) {
    if (!spec) return '';
    if (!spec.parent) return spec.name;
    for (const [n, s] of spec.parent.subMap) if (s === spec) return `${pathOf(spec.parent)} ${n}`;
    return spec.name;
  }

  // 例に付ける判定。「危険」の注意が出るものは danger、ほかは、変更が起きるか
  /** @type {Map<string, EffectLevel | 'danger'>} */
  const levels = new Map();
  /** @param {string} cmd @param {Explained} [now] 読んだ結果があれば @returns {EffectLevel | 'danger'} */
  function levelOf(cmd, now = root.CommandExplain.explain(cmd)) {
    let level = levels.get(cmd);
    if (!level) {
      level = now.warnings.some((/** @type {any} */ w) => w.level === 'danger') ? 'danger' : root.CommandEffect.summary(now.commands, now.asts).level;
      levels.set(cmd, level);
    }
    return level;
  }
  // 例が何をするかの説明。パイプでつないだ例では、全体の要約
  /** @type {Map<string, string>} */
  const texts = new Map();
  /** @param {string} cmd @param {Explained} [now] 読んだ結果があれば @returns {string} */
  function textOf(cmd, now = undefined) {
    let text = texts.get(cmd);
    if (text === undefined) {
      text = (now || root.CommandExplain.explain(cmd)).steps.map((/** @type {any} */ s) => s.text).join('。');
      texts.set(cmd, text);
    }
    return text;
  }

  /** @type {Map<any, Usage[]>} */
  const made = new Map();
  /** コマンドかサブコマンド（辞書の中身）の例。なければ空
   * @param {any} spec @returns {Usage[]} */
  function of(spec) {
    if (!spec) return [];
    let list = made.get(spec);
    if (list) return list;
    const path = pathOf(spec);
    const own = lines().get(path) || [];
    const other = SAME.find(([re]) => re.test(path));
    const from = other ? path.replace(other[0], other[1]) : '';
    const lent = from ? (lines().get(from) || []).filter((x) => x.cmd.startsWith(from)).map((x) => ({ cmd: path + x.cmd.slice(from.length), name: path.split(' ')[0] })).filter((x) => !UNFIT.test(x.cmd)) : [];
    list = [];
    const seen = new Set();
    for (const { cmd, name } of [...own, ...lent]) {
      if (seen.has(cmd)) continue;
      seen.add(cmd);
      const now = root.CommandExplain.explain(cmd);
      const hit = now.commands.find((/** @type {any} */ c) => c.info.name === name && (c.info.sub || c.info.spec) === spec || c.info.name === name && spec.subMap && [c.info.spec, ...c.info.path].includes(spec));
      if (!hit) continue;
      // パイプの後ろの例でも、つないだもの全体の要約を出す
      // fgrep で ^# を探すような、記号の意味がなくなる例は借りない
      if (/^fgrep/.test(cmd) && /[\^$*|\\[]/.test(hit.info.operands.length ? hit.info.operands[0].word.value : '')) continue;
      list.push({ cmd, level: levelOf(cmd, now), text: textOf(cmd, now), opts: new Set(hit.info.opts.map((/** @type {any} */ o) => o.opt).filter(Boolean)) });
    }
    made.set(spec, list);
    return list;
  }

  /** 「組み立てる」の欄でコマンドに出す例。git のように、サブコマンドを選ぶものでは、よく使う順に書いた、サブコマンドの例を出す
   * @param {any} spec @param {number} max @returns {Usage[]} */
  function some(spec, max) {
    if (!spec || !spec.subMap) return of(spec).slice(0, max);
    const path = pathOf(spec);
    const out = [];
    for (const [key, list] of lines()) {
      if (!key.startsWith(`${path} `)) continue;
      const sub = key.slice(path.length + 1).split(' ').reduce((/** @type {any} */ s, n) => s && s.subMap && s.subMap.get(n), spec);
      const first = list.length && of(sub)[0];
      if (first) out.push(first);
      if (out.length >= max) break;
    }
    return out.length ? out : of(spec).slice(0, max);
  }

  /** オプションの例。ほかのオプションが少ないものから並べる。specs は、今のサブコマンド、オプションを持つ親、の順に書く。
   * not は、出さないもの（今の入力と同じもの）
   * @param {any[]} specs @param {any} opt @param {string} [not] @returns {Usage[]} */
  function ofOption(specs, opt, not = '') {
    for (const spec of specs) {
      const list = of(spec).filter((u) => u.opts.has(opt) && u.cmd !== not);
      if (list.length) return list.sort((a, b) => a.opts.size - b.opts.size);
    }
    return [];
  }

  /** いちばん合う例のコマンド 1 つ。なければ空
   * @param {any[]} specs @param {any} [opt] @param {string} [not] @returns {string} */
  function one(specs, opt, not = '') {
    const list = opt ? ofOption(specs, opt, not) : of(specs[0]).filter((u) => u.cmd !== not);
    return list.length ? list[0].cmd : '';
  }

  root.CommandUsages = { of, some, ofOption, one, levelOf, textOf, pathOf, LIST };
})(typeof window !== 'undefined' ? window : globalThis);
