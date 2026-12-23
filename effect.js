/*
 * コマンドが見るだけのもの（参照のみ）か、何かを変えるもの（変更あり）かを調べる。
 *
 * level
 *   read    参照のみ。ファイル、設定、動いているもの、送り先のどれも変えない
 *   shell   今のシェルの中（今いる場所、変数など）だけが変わる
 *   maybe   ここからは決められない（スクリプトの中身や、つないだ先でする操作による）
 *   change  変更が起きる。what に、何が変わるかを書く
 *
 * 変わるのに「参照のみ」と出すと、確かめずに実行されてしまう。決められないものは必ず maybe にする。
 * 辞書のすべてのコマンドを RULES に書く（tools/test/effect.js が、抜けを調べる）
 */
(function (root) {
  'use strict';

  const { C } = root.CommandValues;
  const { specPath } = root.CommandAnalyze;

  /** @typedef {(...what: string[]) => EffectResult} Result */
  const READ = /** @type {EffectResult} */ ({ level: 'read', what: [] });
  const SHELL = /** @type {EffectResult} */ ({ level: 'shell', what: [] });
  const PASS = null; // sudo のように、中のコマンドで決まるもの
  /** @type {Result} */
  const change = (...what) => ({ level: 'change', what: what.filter(Boolean) });
  /** @type {Result} */
  const maybe = (...what) => ({ level: 'maybe', what: what.filter(Boolean) });

  // 捨てる先や画面は、書き込んでもファイルが変わらない
  const NOWHERE = /^(?:-|\/dev\/(?:null|stdout|stderr|tty|fd\/\d+))$/;
  const writes = (word, raw) => (raw !== undefined && raw !== null && !NOWHERE.test(raw) ? `${word} に書き込む` : '');
  const toFile = (text) => (text ? change(text) : READ);

  const all = (level, names) => Object.fromEntries(names.trim().split(/\s*[,\n]\s*/).map((n) => [n, level]));

  // 圧縮するコマンド。ふつうは、新しいファイルを作って元のファイルを消す
  const packer = (made, keeps) => (x) => {
    if (x.has('-l', '-t') || x.has('-c') || (!x.args.length && !x.has('-o'))) return x.has('--rm') ? change('元のファイルを消す') : READ;
    if (x.raw('-o') && NOWHERE.test(x.raw('-o'))) return READ;
    return change(made, (keeps ? x.has('--rm') : !x.has('-k')) && '元のファイルを消す');
  };

  // sed の w（ファイルに書き込む）と e（コマンドを動かす）を探す。s/…/…/ と /…/ の中の文字は見ない
  function sedEffect(code) {
    let flags = '';
    const rest = code
      .replace(/s([^\w\s\\])(?:\\[\s\S]|(?!\1)[^\\])*\1(?:\\[\s\S]|(?!\1)[^\\])*\1(\w*)/g, (m, d, f) => { flags += f; return ' '; })
      .replace(/\/(?:\\.|[^/\\\n])*\/I?/g, '0');
    if (/w/i.test(flags) || /(?:^|[;{}\n\d$!\s])[wW]\s+\S/.test(rest)) return change('編集の中の w で指定したファイルに書き込む');
    return /e/.test(flags) || /(?:^|[;{}\n\d$!])\s*e(?:\s|$)/.test(rest) ? maybe('編集の中で、別のコマンドを動かす') : READ;
  }

  const SQL_READ = /^(?:select|show|desc|describe|explain|use|set\s+names|status|help)\b/i;
  const SQL_CHANGE = /^(?:insert|update|delete|replace|create|alter|drop|truncate|rename|grant|revoke|load|flush|kill|reset|purge|lock|call|analyze|optimize|repair|start|stop|change|set\s+(?:global|persist|password))\b/i;
  // MySQL のほかでは、\ は文字列の終わりを打ち消さず、# はコメントにならない
  const MYSQL_SKIP = [/'(?:[^'\\]|\\.|'')*'|"(?:[^"\\]|\\.|"")*"|`[^`]*`/g, /\/\*(?!!)[\s\S]*?\*\/|--\s[^\n]*|#[^\n]*/g];
  const SQL_SKIP = [/'(?:[^']|'')*'|"(?:[^"]|"")*"/g, /\/\*[\s\S]*?\*\/|--[^\n]*/g];
  // 変数などが入っているときは、変更があると分かるものだけを決める
  const sure = (e, loose) => (loose && e.level !== 'change' ? maybe('実行する SQL による') : e);
  function sqlEffect(sql, mysql) {
    // 文字列とコメントの中の ; や語を文の区切りや命令と間違えない
    const [text, comment] = mysql ? MYSQL_SKIP : SQL_SKIP;
    const plain = sql.replace(text, "''").replace(comment, ' ');
    const list = plain.split(/;|\\G|\\g/).map((s) => s.trim().replace(/^\(+\s*/, '')).filter(Boolean);
    if (!list.length) return maybe('SQL の内容による');
    // EXPLAIN ANALYZE は調べるために実際に実行する。SELECT … INTO は、MySQL のほかでは新しい表を作る
    const run = (s) => (/^explain\b[^]*?\banaly[sz]e\b/i.test(s) ? s.replace(/^explain\s*(?:\([^)]*\)|(?:(?:analy[sz]e|verbose)\s+)+|\w+\s*=\s*\w+\s+)*\s*/i, '') : s);
    const hit = list.map(run).find((s) => SQL_CHANGE.test(s) || /\binto\s+(?:out|dump)file\b/i.test(s) || (!mysql && (/^(?:vacuum|reindex|cluster|refresh|comment|merge|attach|detach|do)\b|^copy\b[^]*\bfrom\b|^(?:begin|start)\b/i.test(s) || /^select\b[^]*\sinto\s/i.test(s))));
    if (hit) return /^(?:begin|start)\b/i.test(hit) && list.length === 1 ? maybe('SQL の内容による') : change(`${C(/^\w+/.exec(hit)[0].toUpperCase())} で、データベースを変える`);
    return list.every((s) => SQL_READ.test(s)) ? READ : maybe('SQL の内容による');
  }

  // Redis 7.0 の COMMAND が返す印（readonly、write）と照らし合わせた一覧。印のないもの（INFO など）は、説明を読んで分けた
  const REDIS_READ = new Set('get mget getrange substr strlen exists type ttl pttl expiretime pexpiretime keys scan randomkey dbsize dump object info ping echo time lastsave role hget hmget hgetall hkeys hvals hlen hexists hstrlen hscan hrandfield httl lrange llen lindex lpos smembers sismember smismember scard srandmember sinter sintercard sunion sdiff sscan zrange zrevrange zrangebyscore zrevrangebyscore zrangebylex zrevrangebylex zscore zmscore zcard zcount zlexcount zrank zrevrank zrandmember zscan zdiff zinter zintercard zunion xrange xrevrange xread xlen xinfo xpending getbit bitcount bitpos pfcount geopos geodist geohash geosearch lolwut lcs touch sort_ro bitfield_ro georadius_ro georadiusbymember_ro command monitor subscribe psubscribe'.split(' '));
  const REDIS_WRITE = new Set('set setnx setex psetex mset msetnx append setrange incr incrby incrbyfloat decr decrby getset getdel getex del unlink expire pexpire expireat pexpireat persist rename renamenx copy move restore migrate flushdb flushall swapdb hset hmset hsetnx hdel hincrby hincrbyfloat hexpire lpush rpush lpushx rpushx lpop rpop lmpop lset lrem ltrim linsert lmove rpoplpush blpop brpop sadd srem spop smove sinterstore sunionstore sdiffstore zadd zrem zincrby zpopmin zpopmax zremrangebyrank zremrangebyscore zremrangebylex zrangestore zinterstore zunionstore zdiffstore xadd xdel xtrim xack xclaim xautoclaim xgroup xreadgroup setbit bitop pfadd pfmerge geoadd geosearchstore publish save bgsave bgrewriteaof blmove blmpop brpoplpush bzpopmin bzpopmax bzmpop zmpop bitfield georadius georadiusbymember xsetid shutdown failover replicaof slaveof'.split(' '));
  const REDIS_SUB = { memory: /^(?:usage|stats|doctor|malloc-stats|help)$/i, config: /^(?:get|help)$/i, client: /^(?:list|info|id|getname|help)$/i, cluster: /^(?:info|nodes|slots|shards|myid|keyslot|countkeysinslot|help)$/i, slowlog: /^(?:get|len|help)$/i, latency: /^(?:latest|history|graph|doctor|histogram|help)$/i, acl: /^(?:list|whoami|users|cat|getuser|help)$/i };

  // SQL*Plus に渡す文。SQL のほかに、画面の設定などの命令が混ざる
  function plusEffect(text) {
    const what = [];
    let unknown = false;
    const sql = text.split('\n').filter((l) => {
      const t = l.trim();
      const spool = /^spo(?:ol)?\s+(\S+)/i.exec(t);
      if (spool && !/^(?:off|out)\b/i.test(spool[1])) what.push(`${C(spool[1].replace(/;$/, ''))} に結果を書き込む`);
      if (/^(?:@|start\s|host\b|ho\s|!)/i.test(t)) unknown = true;
      return !/^(?:@|!|\/$|(?:set|spo(?:ol)?|exit|quit|prompt|pro|col(?:umn)?|ttitle|btitle|break|compute|whenever|def(?:ine)?|undef(?:ine)?|var(?:iable)?|conn(?:ect)?|disc(?:onnect)?|host|ho|start|desc(?:ribe)?|show|rem(?:ark)?|print|clear|pause|accept)\b)/i.test(t);
    }).join('\n');
    const own = sql.trim() ? sqlEffect(sql, false) : READ;
    if (what.length || own.level === 'change') return change(...what, ...(own.level === 'change' ? own.what : []));
    return unknown ? maybe('読み込むスクリプトや、動かすコマンドによる') : own;
  }

  function redisEffect(x, server) {
    if (x.has('--rdb')) return change(writes(x.val('--rdb'), x.raw('--rdb')));
    if (x.has('--pipe', '--eval')) return maybe('送る内容による');
    if (x.has('--scan', '--bigkeys', '--memkeys', '--hotkeys', '--stat', '--latency', '--latency-history', '--version')) return READ;
    const name = (x.args[0] || '').toLowerCase();
    if (name === 'sort') return x.args.some((a) => /^store$/i.test(a)) ? change('並べ替えた結果を別のキーに書き込む') : READ;
    if (REDIS_READ.has(name)) return READ;
    if (REDIS_WRITE.has(name)) return change(`${server} のデータや状態を変える（${C(name.toUpperCase())}）`);
    if (REDIS_SUB[name] && x.args[1]) return REDIS_SUB[name].test(x.args[1]) ? READ : change(`${server} の設定や状態を変える`);
    return maybe(`実行する ${server} のコマンドによる`);
  }

  const RANK = { read: 0, shell: 1, maybe: 2, change: 3 };
  // いくつも実行するときは、いちばん影響の大きいものにそろえる
  const worst = (list) => {
    const top = list.reduce((a, b) => (RANK[b.level] > RANK[a.level] ? b : a), READ);
    return top.what ? { level: top.level, what: [...new Set(list.filter((e) => e.level === top.level).flatMap((e) => e.what))] } : top;
  };
  // psql の \ で始まる命令
  function psqlEffect(sql) {
    const s = sql.trim();
    if (s[0] !== '\\') return sqlEffect(s);
    if (/^\\(?:d\w*[+S]*|l\+?|z|sf|sv|x|t|a|timing|conninfo|encoding|echo|\?|h)(?:\s|$)/.test(s)) return READ;
    if (/^\\copy\b/i.test(s)) return /\bfrom\b/i.test(s.replace(/\([^]*\)/, '')) ? change('データベースにデータを入れる') : change('ファイルに書き込む');
    return maybe('実行する SQL による');
  }
  // sqlite3 の . で始まる命令
  function liteEffect(sql) {
    const s = sql.trim();
    if (s[0] !== '.') return /^pragma\s+\w+(?:\(\s*\w+\s*\))?\s*;?$/i.test(s) ? READ : sqlEffect(s);
    if (/^\.(?:tables?|schema|dump|databases|indexes|indices|fullschema|headers?|mode|show|help|separator|width|nullvalue|timeout|timer|version|dbinfo|quit|exit)\b/.test(s)) return READ;
    if (/^\.(?:backup|save|output|once|clone|excel)\b/.test(s)) return change('ファイルに書き込む');
    if (/^\.(?:import|restore)\b/.test(s)) return change('データベースにデータを入れる');
    return maybe('実行する命令による');
  }
  const MONGO_READ = new Set('find findOne count countDocuments estimatedDocumentCount distinct sort limit skip project toArray pretty explain hint getCollection getCollectionNames getCollectionInfos getSiblingDB getIndexes stats serverStatus currentOp version hello isMaster hostInfo getName getUsers getRoles getMongo getDBNames getDBs status conf printReplicationInfo printSecondaryReplicationInfo print printjson dataSize storageSize totalSize totalIndexSize latencyStats ObjectId ISODate Date NumberLong NumberInt'.split(' '));
  function mongoEffect(code) {
    const plain = code.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, (t) => (/^.\$(?:out|merge).$/.test(t) ? '$out' : "''"));
    const calls = [...plain.matchAll(/([\w$]+)\s*\(/g)].map((m) => m[1]);
    const hit = calls.find((n) => /^(?:insert|update|delete|replace|drop|create|rename|remove|save|bulkWrite|findOneAnd|findAndModify|shutdown|kill|grant|revoke|compact|reIndex|convertToCapped|hide|unhide|setProfilingLevel|changeUserPassword)/.test(n));
    if (hit) return change(`${C(hit)} で、データベースを変える`);
    if (calls.includes('aggregate') && /\$(?:out|merge)\b/.test(plain)) return change('集計の結果をコレクションに書き込む');
    if (/^\s*show\s+(?:dbs|databases|collections|tables|users|roles|profile|logs?)\s*;?\s*$/.test(plain)) return READ;
    return calls.length && calls.every((n) => MONGO_READ.has(n) || n === 'aggregate') ? READ : maybe('実行する内容による');
  }

  const SHOW = /^(?:s|sh|sho|show|l|li|lis|list|ls|g|ge|get)$/; // ip では短く書いてもよい
  const ipSub = (x) => (x.args[0] === undefined || SHOW.test(x.args[0]) ? READ : change('ネットワークの設定を変える'));

  const RULES = {
    ...all(READ, `ls, factor, getopt, file, stat, du, df, basename, dirname, realpath, readlink, locate, which, whereis, zcat, cat, tac, nl, less, more, head, tail, wc,
      grep, egrep, fgrep, zgrep, cut, tr, paste, join, column, diff, cmp, comm, seq, rev, fold, od, base64, md5sum, sha1sum, sha256sum, sha512sum, jq, printf, echo,
      ps, top, pgrep, pstree, free, uptime, vmstat, lsof, sleep, id, groups, whoami, who, w, last, getfacl, lsblk, blkid, sync,
      ping, traceroute, tracepath, netstat, dig, nslookup, host, whois, pwd, printenv, test, [, true, false, type, man, clear, cal, uname, nproc, yes, expr, bc,
      apt search, apt show, apt list, apt depends, apt rdepends, apt policy, apt-get check, apt-cache, apt-cache search, apt-cache show, apt-cache policy, apt-cache depends, apt-cache rdepends,
      systemctl, systemctl status, systemctl is-active, systemctl is-enabled, systemctl is-failed, systemctl list-units, systemctl list-unit-files, systemctl list-timers, systemctl list-dependencies, systemctl cat, systemctl show, systemctl get-default,
      ip, ip monitor,
      git, git ls-tree, git cat-file, git for-each-ref, git show-ref, git merge-base, git rev-list, git ls-remote, git check-ignore, git count-objects, git diff-index, git status, git log, git diff, git show, git blame, git grep, git rev-parse, git describe, git ls-files, git shortlog, git stash list, git stash show, git remote, git remote show, git remote get-url,
      expand, unexpand, fmt, strings, hexdump, cksum, sha224sum, numfmt, envsubst, diff3, zdiff, rg, zless, bzcat, xzcat, pv,
      whatis, apropos, info, arch, tty, logname, tput, reset, ldd,
      pidof, pmap, pwdx, htop, iostat, mpstat, pidstat, iotop, ipcs, lslocks, lscpu, lspci, lsusb, lsmod, dmidecode, getconf, locale, lsb_release,
      systemd-analyze, systemd-analyze time, systemd-analyze blame, systemd-analyze critical-chain, systemd-analyze calendar, systemd-analyze verify, systemd-analyze security,
      timedatectl, timedatectl status, timedatectl show, timedatectl list-timezones, timedatectl timesync-status,
      loginctl, loginctl list-sessions, loginctl list-users, loginctl session-status, loginctl show-session, loginctl show-user, localectl, localectl status, localectl list-locales, localectl list-keymaps,
      atq, runlevel, mtr, nmcli, nmcli connection, nmcli connection show, nmcli device, nmcli device status, nmcli device show,
      resolvectl, resolvectl status, resolvectl query, resolvectl statistics, getent, ssh-keyscan, users, lastlog, lastb, sestatus, findmnt, pvs, vgs, lvs, lsattr,
      snap, snap find, snap info, snap list, snap services, apk, apk search, apk info, pip, pip list, pip freeze, pip show, pip check, dpkg-query, tnsping,
      docker context, docker context show, docker context ls, docker context inspect, docker compose ls, docker compose top, docker compose images,
      jps, jstack, jstat, getenforce, pg_isready,
      svn, svn log, svn diff, svn blame, svn info, svn status, svn cat, svn list,
      npm, npm list, npm outdated, npm view,
      docker buildx, docker buildx ls, docker buildx inspect, kubectl, kubectl completion, kubectl get, kubectl describe, kubectl logs, kubectl explain, kubectl events, kubectl diff, kubectl cluster-info, kubectl api-resources, kubectl version, kubectl top, kubectl top pod, kubectl top node,
      kubectl rollout, kubectl rollout status, kubectl rollout history, kubectl config, kubectl config view, kubectl config current-context, kubectl config get-contexts,
      docker, docker ps, docker logs, docker images, docker inspect, docker stats, docker top, docker port, docker diff, docker wait, docker info, docker version, docker history,
      docker container, docker container ls, docker container logs, docker image, docker image ls, docker volume, docker volume ls, docker volume inspect, docker network, docker network ls, docker network inspect, docker system, docker system df, docker system info,
      docker compose, docker compose ps, docker compose logs, docker compose config,
      openssl, openssl version, openssl s_client`),
    ...all(SHELL, 'complete, pushd, popd, dirs, hash, mapfile, getopts, logout, newgrp, jobs, fg, bg, disown, wait, cd, export, set, unset, alias, unalias, read, exit, return, break, continue, shift, trap, umask, ulimit, local, declare, readonly, let, shopt'),
    // 何が変わるかは辞書の説明の文を使う
    ...all(() => change(), `cp, mv, rm, mkdir, rmdir, ln, touch, chmod, chown, chgrp, truncate, shred, split,
      systemctl start, systemctl stop, systemctl restart, systemctl reload, systemctl reload-or-restart, systemctl try-restart, systemctl enable, systemctl disable, systemctl mask, systemctl unmask, systemctl daemon-reload, systemctl edit, systemctl reset-failed, systemctl kill, systemctl poweroff, systemctl reboot, systemctl suspend, systemctl set-default, systemctl isolate,
      shutdown, reboot, poweroff, halt, useradd, usermod, userdel, groupadd, groupdel, setfacl, umount, mkswap, swapoff, logger,
      ssh-copy-id, scp,
      git init, git clone, git commit, git pull, git fetch, git checkout, git switch, git restore, git merge, git rebase, git reset, git revert, git cherry-pick, git stash, git stash push, git stash pop, git stash apply, git stash drop, git stash clear, git remote add, git remote remove, git remote set-url, git remote rename, git remote prune,
      install, mkfifo, fallocate, updatedb, unix2dos, csplit, renice, atrm, chsh, chcon, vgcreate, vgextend, pvcreate, lvcreate, lvextend, lvremove, chattr,
      timedatectl set-timezone, timedatectl set-time, timedatectl set-ntp, loginctl enable-linger, loginctl disable-linger, loginctl terminate-session, loginctl terminate-user, localectl set-locale, localectl set-keymap,
      nmcli connection up, nmcli connection down, nmcli connection modify, nmcli connection add, nmcli connection delete, nmcli connection reload, nmcli device connect, nmcli device disconnect,
      resolvectl flush-caches, snap install, snap remove, snap revert, apk add, apk del, apk update, apk upgrade, pip uninstall, pip download, add-apt-repository, mysqlimport,
      docker update, docker context use, docker compose run, docker compose rm, docker compose kill, setenforce, createdb, dropdb,
      svn update, svn checkout, svn commit, svn add, svn delete, svn revert, svn switch, svn resolve, svn copy, svn move, svn export, svn cleanup,
      npm install, npm ci, npm uninstall, npm update, npm init,
      kubectl edit, kubectl rollout restart, kubectl rollout pause, kubectl rollout resume, kubectl cp, kubectl config use-context, kubectl config set-context,
      docker buildx build, docker buildx create, docker buildx use, docker buildx rm, docker buildx prune, docker run, docker pause, docker unpause, docker stop, docker start, docker restart, docker kill, docker rm, docker rmi, docker pull, docker push, docker build, docker tag, docker login, docker logout, docker rename, docker commit, docker load,
      docker container run, docker container stop, docker container rm, docker container prune, docker image rm, docker image build, docker image prune, docker volume create, docker volume rm, docker volume prune,
      docker network create, docker network rm, docker network connect, docker network disconnect, docker network prune, docker system prune,
      docker compose up, docker compose down, docker compose build, docker compose stop, docker compose start, docker compose restart, docker compose pull`),
    ...Object.fromEntries(['git add', 'git push', 'git rm', 'git mv', 'git clean'].map((n) => [n, (x) => (x.has('-n') ? READ : change())])),

    // 説明の文だけでは、何を止めるのかなどが分からないもの
    ...Object.fromEntries(Object.entries({ start: 'サービスを起動する', stop: 'サービスを止める', restart: 'サービスを起動し直す', 'try-restart': 'サービスを起動し直す', reload: 'サービスに設定を読み直させる', 'reload-or-restart': 'サービスに設定を読み直させるか、起動し直す', enable: 'サービスを自動で起動するようにする', disable: 'サービスを自動で起動しないようにする', mask: 'サービスを起動できないようにする', unmask: 'サービスを起動できるように戻す' })
      .map(([n, what]) => [`systemctl ${n}`, (x) => change(what, x.has('--now') && (n === 'enable' ? 'サービスを今すぐ起動する' : 'サービスを今すぐ止める'))])),

    'git restore': (x) => (x.has('--staged') && !x.has('--worktree') ? change('次のコミットに入れる予定から外す') : change()),

    // ---- あとから足したもの ----
    ...all(READ, `systemd-cgtop, coredumpctl, coredumpctl list, coredumpctl info, supervisorctl status, supervisorctl reread, supervisorctl tail,
      getcap, getfattr, ts,
      kubectl set, kubectl wait, kubectl auth, kubectl auth can-i, kubectl auth whoami,
      aws configure list, aws configure list-profiles, aws s3 ls, aws s3 presign, aws sts get-caller-identity, aws sts assume-role,
      aws ec2 describe-instances, aws ec2 describe-security-groups, aws ssm get-parameter, aws logs tail, aws logs describe-log-groups,
      aws ecr get-login-password, aws ecr describe-repositories, aws ecs list-clusters, aws ecs list-services, aws ecs describe-services,
      aws rds describe-db-instances, aws rds describe-db-clusters, aws elasticache describe-cache-clusters, aws elasticache describe-replication-groups,
      aws lambda list-functions, aws secretsmanager get-secret-value, aws secretsmanager list-secrets,
      terraform validate, terraform show, terraform output, terraform state list, terraform state show, terraform state pull,
      terraform workspace list, terraform workspace show, terraform version,
      helm list, helm status, helm history, helm template, helm lint, helm repo list, helm search repo, helm search hub, helm version,
      gh auth status, gh auth token, gh repo view, gh repo list, gh pr list, gh pr view, gh pr diff, gh pr checks, gh pr status,
      gh issue list, gh issue view, gh run list, gh run view, gh run watch, gh workflow list, gh release list, gh release view, gh browse`),
    ...all(() => change(), `supervisorctl start, supervisorctl stop, supervisorctl restart, supervisorctl update, supervisorctl reload,
      sendmail, postsuper, groupmod, vipw, setfattr,
      kubectl cordon, kubectl uncordon, kubectl taint, kubectl autoscale,
      aws configure, aws configure sso, aws sso login, aws sso logout, aws s3 mb, aws s3 rb,
      aws ec2 start-instances, aws ec2 stop-instances, aws ec2 reboot-instances, aws ec2 terminate-instances,
      aws ssm put-parameter, aws ecs update-service,
      terraform init, terraform destroy, terraform import, terraform state mv, terraform state rm,
      terraform workspace select, terraform workspace new, terraform workspace delete,
      helm repo add, helm repo update, helm repo remove,
      gh auth login, gh auth logout, gh repo clone, gh repo create, gh repo fork, gh repo delete,
      gh pr create, gh pr checkout, gh pr merge, gh pr review, gh pr comment, gh pr close, gh issue create, gh issue close, gh issue comment,
      gh run rerun, gh run cancel, gh run download, gh workflow run, gh release create, gh release download`),
    ...all(() => maybe('操作による'), `supervisorctl, aws, aws sso, aws s3, aws sts, aws ec2, aws ssm, aws logs, aws ecr, aws ecs, aws rds, aws elasticache, aws lambda, aws secretsmanager,
      terraform, terraform state, terraform workspace, helm, helm repo, helm search, gh, gh auth, gh repo, gh pr, gh issue, gh run, gh workflow, gh release`),
    ...Object.fromEntries(['set image', 'set env', 'set resources', 'run', 'expose', 'label', 'annotate', 'patch', 'drain'].map((n) => [`kubectl ${n}`, (x) => ((x.has('--dry-run') && x.raw('--dry-run') !== 'none') || x.has('--list') ? READ : change())])),
    ...Object.fromEntries(['install', 'upgrade', 'uninstall', 'rollback'].map((n) => [`helm ${n}`, (x) => (x.has('--dry-run') ? READ : change())])),
    ...Object.fromEntries(['cp', 'mv', 'sync', 'rm'].map((n) => [`aws s3 ${n}`, (x) => (x.has('--dryrun') || (n === 'cp' && x.args[1] && x.args[1] === '-') ? READ : change({ cp: 'ファイルをコピーする', mv: 'ファイルを移動する', sync: 'ファイルをコピーする', rm: 'S3 のファイルを消す' }[n], x.has('--delete') && '元にないファイルを先から消す'))])),
    'aws ssm start-session': () => maybe('つないだ先でする操作による'),
    'aws lambda invoke': () => maybe('動かす関数の中身による'),
    'terraform plan': (x) => (x.has('-out') || x.has('-generate-config-out') ? toFile(writes(x.val('-out') || x.val('-generate-config-out'), x.raw('-out') || x.raw('-generate-config-out'))) : READ),
    'terraform apply': (x) => change(x.has('-destroy') ? '作ったものをすべて消す' : '環境を変える'),
    'terraform fmt': (x) => (x.has('-check') ? READ : change('設定のファイルを書き換える')),
    'gh api': (x) => (/^(?:GET)?$/i.test(x.raw('-X') || '') && !(!x.has('-X') && x.has('-f', '-F', '--input')) ? READ : change('GitHub のデータを変えることがある')),
    flock: (x) => (x.nested ? PASS : x.has('-c') ? maybe('動かすコマンドによる') : SHELL),
    stdbuf: PASS,
    nsenter: (x) => (x.nested ? PASS : maybe('開いたシェルでする操作による')),
    'systemd-run': (x) => (x.nested ? PASS : maybe('動かすコマンドによる')),
    autossh: () => maybe('つないだ先でする操作による'),
    expect: () => maybe('スクリプトの中身による'),
    dialog: READ,
    'run-parts': (x) => (x.has('--test', '--list') ? READ : maybe('動かすスクリプトの中身による')),
    'start-stop-daemon': (x) => (x.has('-t', '-T') ? READ : x.has('-K') ? change('プログラムを止める') : change('プログラムを起動する')),
    sponge: (x) => (x.args.length ? change(writes(C(x.args[0]), x.args[0])) : READ),
    inotifywait: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    'coredumpctl dump': (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    'coredumpctl debug': () => maybe('デバッガーでする操作による'),
    postqueue: (x) => (x.has('-f', '-i', '-s') ? change('待っているメールを送り直す') : READ),
    setcap: (x) => (x.has('-v') ? READ : change()),
    e2fsck: (x) => (x.has('-n') ? READ : change('誤りがあれば、ファイルシステムを直す')),
    badblocks: (x) => (x.has('-w') ? change('ディスクの中のデータをすべて消す') : toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o')))),
    sfdisk: (x) => (x.has('-l', '-d', '-J', '-n', '-s') ? READ : change('ディスクの区切りを変える')),
    hdparm: (x) => (x.has('-I', '-i', '-t', '-T', '-C', '-g') && !x.has('-y') ? READ : maybe('設定による')),
    growpart: (x) => (x.has('-N') ? READ : change()),
    pigz: packer('圧縮したファイルを作る'),
    lz4: (x) => (x.has('-t', '-c') || !x.args.length ? READ : change('ファイルを作る', x.has('--rm') && '元のファイルを消す')),
    unrar: (x) => (/^[xe]$/.test(x.args[0] || '') ? change('展開したファイルを作る') : /^[lt]/.test(x.args[0] || '') ? READ : maybe('操作による')),
    ar: (x) => (/^-?[a-z]*[tp]/i.test(x.args[0] || '') ? READ : x.args.length ? change('ファイルを作るか、書き換える') : maybe('操作による')),
    'dpkg-deb': (x) => (x.has('-b') ? change('.deb のファイルを作る') : x.has('-x', '-X', '-e', '-R') ? change('ファイルを取り出す') : READ),

    ...Object.fromEntries(['pvcreate', 'vgcreate', 'vgextend', 'lvcreate', 'lvextend', 'lvremove'].map((n) => [n, (x) => (x.has('-t') ? READ : change())])),
    rename: (x) => (x.has('-n') ? READ : change()),
    ncdu: (x) => (x.has('-o') ? change(writes(x.val('-o'), x.raw('-o'))) : x.has('-r', '-f') ? READ : maybe('画面の中で消す操作をすると、ファイルが消える')),
    iconv: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    nkf: (x) => (x.has('--overwrite', '--in-place') ? change('ファイルを直接書き換える') : READ),
    dos2unix: (x) => (x.has('-i') ? READ : change()),
    xmllint: (x) => toFile(x.has('--output') && writes(x.val('--output'), x.raw('--output'))),
    parallel: (x) => (x.has('--dry-run') ? READ : maybe('動かすコマンドによる')),
    sdiff: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    fd: (x) => (x.has('-x') ? (x.nested ? PASS : maybe('動かすコマンドによる')) : READ),
    '7z': (x) => (/^[lt]$/.test(x.args[0] || '') || !x.args.length ? READ : /^[xe]$/.test(x.args[0]) ? change('展開したファイルを作る') : change('アーカイブを作るか、中身を変える')),
    cpio: (x) => (x.has('-t') || (x.has('-o') && !x.has('-F')) ? READ : change('ファイルを作る')),
    mail: (x) => (x.args.length ? change('メールを送る') : maybe('開いたあとの操作による')),
    ftp: () => maybe('つないだあとの操作による'),
    sshfs: () => change('手元のディレクトリに、離れたマシンの場所をつなげる'),
    compgen: () => READ,
    setpriv: (x) => (x.nested ? PASS : READ),
    gosu: (x) => (x.nested ? PASS : READ),
    sshpass: (x) => (x.nested ? PASS : READ),
    builtin: (x) => (x.nested ? PASS : READ),
    setsid: (x) => (x.nested ? PASS : READ),
    chroot: (x) => (x.nested ? PASS : maybe('開いたシェルでする操作による')),
    dhclient: () => change('IP アドレスの割り当てを変える'),
    stty: (x) => (!x.args.length || (x.args.length === 1 && x.args[0] === 'size') ? READ : SHELL),
    script: (x) => change(`${x.args.length ? x.arg(0) : 'ファイル typescript'} に画面の記録を${x.has('-a') ? '書き足す' : '書き込む'}`),
    screen: (x) => (x.has('-ls') ? READ : maybe('開いた画面でする操作による')),
    gpg: (x) => {
      if (x.has('-o')) return toFile(writes(x.val('-o'), x.raw('-o')));
      if (x.has('--import', '--gen-key')) return change('鍵を保存する');
      return x.has('-d', '--verify', '-k', '-K', '--export', '--dearmor') ? READ : x.has('-c', '-e', '-s', '-b') ? change('結果のファイルを作る') : maybe('ファイルの内容による');
    },
    mysqlbinlog: (x) => toFile(x.has('-r') && writes(x.val('-r'), x.raw('-r'))),
    mysqlcheck: (x) => (x.has('-a', '-o', '-r') ? change('テーブルや統計を作り直す') : READ),
    'redis-server': (x) => (x.has('-v') ? READ : change('サーバーを動かす')),
    'redis-benchmark': () => change('測るためのキーを書き込む'),
    lsnrctl: (x) => (/^(?:status|services|version|help)$/i.test(x.args[0] || '') ? READ : /^(?:start|stop|reload)$/i.test(x.args[0] || '') ? change('リスナーの動きを変える') : maybe('あとから打つ命令による')),
    javac: (x) => (x.has('-version') ? READ : change('クラスのファイルを作る')),
    jar: (x) => (x.has('-t') ? READ : change(x.has('-x') ? '取り出したファイルを作る' : 'JAR を作るか、変える')),
    keytool: (x) => (x.has('-list', '-printcert') ? READ : x.has('-exportcert', '-certreq') ? toFile(x.has('-file') && writes(x.val('-file'), x.raw('-file'))) : change('キーストアの中身を変える')),
    gradle: (x) => (x.has('-v', '-m') ? READ : x.args.length && x.args.every((a) => /^(?:.*:)?(?:tasks|projects|properties|help)$/.test(a)) ? maybe('必要なものを取ってくることがある') : x.args.some((a) => /^(?:.*:)?(?:build|clean|assemble|jar|bootJar|test|check)$/.test(a)) ? change('build の中のファイルを作り直す') : maybe('動かす作業による')),
    gcc: (x) => (x.has('--version') ? READ : change('できたファイルを書き込む')),
    python3: (x) => (x.has('-V') || x.raw('-m') === 'json.tool' && x.args.length < 2 ? READ : /^(?:venv|ensurepip)$/.test(x.raw('-m') || '') ? change('Python の環境を作る') : maybe('プログラムの内容による')),
    perl: (x) => (x.has('-v', '-c') ? READ : x.has('-i') ? change('ファイルを直接書き換える') : maybe('プログラムの内容による')),
    php: (x) => (x.has('-l', '-v', '-i', '-m', '--ini') ? READ : maybe('プログラムの内容による')),
    yarn: (x) => (x.has('-v') || /^(?:list|why|info|outdated|audit)$/.test(x.args[0] || '') ? READ : /^(?:|install|add|remove|upgrade|init)$/.test(x.args[0] || '') ? change('パッケージを入れ替える') : maybe('スクリプトの内容による')),
    sshd: (x) => (x.has('-t', '-T', '-G', '-V') ? READ : change('SSH のサーバーを動かす')),
    nginx: (x) => (x.has('-t', '-T', '-v', '-V') ? READ : change(x.has('-s') ? 'nginx の動きを変える' : 'nginx を動かす')),
    apachectl: (x) => (x.has('-t', '-S', '-M', '-v', '-V') || /^(?:configtest|status|fullstatus)$/.test(x.args[0] || '') ? READ : change('Apache の動きを変える')),
    sar: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    taskset: (x) => (x.has('-p') ? (x.args.length > 1 ? change('プロセスが使う CPU を変える') : READ) : maybe('動かすコマンドによる')),
    modprobe: (x) => (x.has('-n') ? READ : change('OS に読み込む部品を変える')),
    sysctl: (x) => (x.has('-p', '--system') || x.args.some((a) => /=/.test(a)) ? change('カーネルの設定を変える') : READ),
    logrotate: (x) => (x.has('-d') ? READ : change('ログのファイルを切り替える')),
    chkconfig: (x) => (x.has('--list') || (x.args.length < 2 && !x.has('--add', '--del')) ? READ : change('サービスを自動で起動する設定を変える')),
    arp: (x) => (x.has('-d', '-s') ? change('対応の一覧を変える') : READ),
    nmap: (x) => toFile(x.has('-oN') && writes(x.val('-oN'), x.raw('-oN'))),
    ethtool: (x) => (x.has('-s') ? change('ネットワークの口の設定を変える') : READ),
    'nmcli general': (x) => (x.args.length > 1 || x.args[0] === 'logging' && x.args.length > 1 ? change('ネットワークの設定を変える') : READ),
    'nmcli networking': (x) => (/^(?:on|off)$/.test(x.args[0] || '') ? change('ネットワークを入れるか切る') : READ),
    'nmcli radio': (x) => (/^(?:on|off)$/.test(x.args[x.args.length - 1] || '') ? change('無線を入れるか切る') : READ),
    'nmcli device wifi': (x) => (/^(?:|list|show)$/.test(x.args[0] || '') ? READ : change('無線の接続を変える')),
    iperf3: READ,
    'resolvectl dns': (x) => (x.args.length > 1 ? change('DNS サーバーの設定を変える') : READ),
    socat: () => maybe('つなぐ相手による'),
    ab: (x) => (x.has('-p') ? change('サーバーに POST の要求を送る（相手のデータが変わることがある）') : READ),
    nft: (x) => (x.args[0] === 'list' || x.has('-c') ? READ : change('パケットを通す規則を変える')),
    'ssh-agent': (x) => change(x.has('-k') ? 'ssh-agent を終わらせる' : 'ssh-agent を動かす'),
    visudo: (x) => (x.has('-c') ? READ : maybe('エディターで保存すると、sudo の設定が変わる')),
    gpasswd: () => change('グループの設定を変える'),
    restorecon: (x) => (x.has('-n') ? READ : change()),
    resize2fs: (x) => (x.has('-P') ? READ : change('ファイルシステムの大きさを変える')),
    xfs_growfs: (x) => (x.has('-n') ? READ : change()),
    tune2fs: (x) => (x.has('-l') && !x.has('-L', '-c', '-i', '-m', '-U') ? READ : change('ファイルシステムの設定を変える')),
    mdadm: (x) => (x.has('-D', '-E') ? READ : change('RAID の構成を変える')),
    smartctl: (x) => (x.has('-t') ? change('ディスクの検査を始める') : READ),
    losetup: (x) => (x.has('-a', '-l') || (!x.args.length && !x.has('-d')) ? READ : change('ファイルを機器としてつなげるか、切り離す')),
    partprobe: (x) => (x.has('-d') ? READ : change()),
    cryptsetup: (x) => (/^(?:status|luksDump|isLuks|luksUUID|benchmark)$/.test(x.args[0] || '') ? READ : change('暗号化したディスクの状態を変える')),
    'snap refresh': (x) => (x.has('--list') ? READ : change()),
    'pip install': (x) => (x.has('--dry-run') ? READ : change()),
    'update-alternatives': (x) => (x.has('--display', '--list', '--get-selections') ? READ : change('使うコマンドの設定を変える')),

    // ---- ファイル ----
    tree: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    mktemp: (x) => (x.has('-u') ? READ : change(x.has('-d') ? 'ほかと重ならない名前の、一時ディレクトリを作る' : '')),
    // -exec の中のコマンドはそれぞれで調べる
    find: (x) => (x.has('-delete') ? change('見つけたものを消す') : x.has('-fprint') ? change(writes(x.val('-fprint'), x.raw('-fprint'))) : READ),
    tar: (x) => {
      if (x.has('-t', '-d')) return READ;
      if (x.has('-x')) return x.has('-O') ? READ : change(`取り出したファイルを${x.has('-C') ? ` ${x.val('-C')} の中に` : ''}作る（同じ名前があれば置き換える）`);
      const gone = x.has('--remove-files') && '元のファイルを消す';
      if (x.has('-c')) return x.has('-f') && !NOWHERE.test(x.raw('-f')) ? change(`アーカイブ ${x.val('-f')} を作る`, gone) : gone ? change(gone) : READ;
      return x.has('-r', '-u', '-A', '--delete') ? change(`アーカイブ ${x.val('-f')} の中身を変える`, gone) : maybe('することを決めるオプションがない');
    },
    gzip: (x) => packer(x.has('-d') ? '展開したファイルを作る' : '圧縮したファイルを作る')(x),
    gunzip: packer('展開したファイルを作る'),
    bzip2: (x) => packer(x.has('-d') ? '展開したファイルを作る' : '圧縮したファイルを作る')(x),
    bunzip2: packer('展開したファイルを作る'),
    xz: (x) => packer(x.has('-d') ? '展開したファイルを作る' : '圧縮したファイルを作る')(x),
    unxz: packer('展開したファイルを作る'),
    zstd: (x) => packer(x.has('-d') ? '展開したファイルを作る' : '圧縮したファイルを作る', true)(x),
    zip: (x) => (x.args[0] === '-' && !x.has('-m') ? READ : change(`${x.args.length ? x.arg(0) : 'zip のファイル'} を${x.has('-d') ? '変える' : '作るか、中身を加える'}`, x.has('-m') && '元のファイルを消す')),
    unzip: (x) => (x.has('-l', '-t', '-p') || (x.has('-v') && !x.has('-d')) ? READ : change('取り出したファイルを作る')),

    // ---- 文字の加工 ----
    sed: (x) => {
      if (x.has('-i')) return change('ファイルを直接書き換える');
      const code = [...x.raws('-e'), x.word('編集の内容')].filter((v) => v !== undefined).join('\n');
      // "s|__TAG__|$TAG|g" のように、置き換える文字にだけ変数が入っているものは、出力を変えるだけ
      const plain = x.texts('-e', '編集の内容').every((t) => /^"s([^\w\s\\"$])(?:(?!\1)[^\n])*\1(?:(?!\1)[^\n])*\1[gIip\d]*"$/.test(t) || !/[$`]/.test(t));
      if (x.has('-f') || (x.loose('-e', '編集の内容') && !plain)) return maybe('編集の内容による');
      if (plain && x.loose('-e', '編集の内容')) return READ;
return sedEffect(code);
    },
    awk: (x) => {
      const code = x.word('プログラム') || '';
      // 文字列と正規表現の中は見ない。比べる > と書き込む > を見分けるため、print のあとだけを調べる
      if (x.has('-f') || x.loose('プログラム')) return maybe('プログラムの内容による');
      if (/\bsystem\s*\(|\|\s*(?:"|getline|&)|"\s*\|\s*getline/.test(code)) return maybe('プログラムの中で、別のコマンドを動かす');
      return /\bprintf?\b[^;}\n]*>/.test(code) ? change('プログラムの中で、ファイルに書き込む') : READ;
    },
    sort: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    uniq: (x) => toFile(x.args.length > 1 && writes(x.arg(1), x.args[1])),
    shuf: READ,
    tee: (x) => toFile(x.args.filter((a) => !NOWHERE.test(a)).length && `${x.words(x.args.filter((a) => !NOWHERE.test(a)))} ${x.has('-a') ? 'に書き足す' : 'に書き込む'}`),
    xargs: (x) => (x.nested ? PASS : READ),
    patch: (x) => (x.has('--dry-run') ? READ : change('ファイルを書き換える')),
    xxd: (x) => toFile(x.args.length > 1 && writes(x.arg(1), x.args[1])),

    // ---- プロセスとサービス ----
    kill: (x) => (x.has('-l', '-L') || x.signal === '0' || x.raw('-s') === '0' ? READ : change('プロセスを終わらせる。または、シグナルを送る')),
    pkill: (x) => (x.signal === '0' || x.raw('--signal') === '0' ? READ : change('プロセスを終わらせる。または、シグナルを送る')),
    killall: (x) => (x.signal === '0' || x.raw('-s') === '0' ? READ : change('プロセスを終わらせる。または、シグナルを送る')),
    nohup: (x) => (x.redirected ? PASS : change('端末から動かすと、nohup.out に書き足す')),
    nice: PASS,
    ionice: (x) => (x.has('-p') ? (x.has('-c', '-n') ? change('動いているプロセスの優先度を変える') : READ) : PASS),
    timeout: PASS,
    watch: PASS,
    time: PASS,
    fuser: (x) => (x.has('-k') ? change('使っているプロセスを終わらせる') : READ),
    journalctl: (x) => (x.has('--vacuum-size', '--vacuum-time') ? change('古いログを消す') : READ),
    service: (x) => (x.args[1] === 'status' || x.args[0] === '--status-all' ? READ : x.args.length > 1 ? change(`サービス ${x.arg(0)} を操作する`) : maybe('操作による')),
    crontab: (x) => (x.has('-l') ? READ : change(x.has('-r') ? 'cron の予定をすべて消す' : 'cron の予定を変える')),
    at: (x) => (x.has('-l') ? READ : change(x.has('-d') ? '予定を消す' : '予定を入れる')),
    dmesg: (x) => (x.has('-C', '-c') ? change('カーネルのメッセージを消す') : READ),

    // ---- ユーザーとディスク ----
    sudo: (x) => (x.has('-e') ? change('ファイルを編集する') : x.has('-l') ? READ : x.nested ? PASS : x.has('-k', '-K', '-v') ? SHELL : maybe('開いたシェルでする操作による')),
    su: (x) => (x.nested ? PASS : maybe('切り替えたあとの操作による')),
    passwd: (x) => (x.has('-S') ? READ : change('パスワードの設定を変える')),
    chage: (x) => (x.has('-l') ? READ : change()),
    mount: (x) => (!x.args.length && !x.has('-a', '-L', '-U') ? READ : change('ディスクなどをディレクトリにつなげる')),
    fdisk: (x) => (x.has('-l', '-x') ? READ : maybe('対話でする操作による（w で書き込むと、変わる）')),
    mkfs: () => change('ディスクの中のデータを消して、作り直す'),
    'mkfs.ext4': (x) => (x.has('-n') ? READ : change('ディスクの中のデータを消して、作り直す')),
    'mkfs.ext3': (x) => (x.has('-n') ? READ : change('ディスクの中のデータを消して、作り直す')),
    'mkfs.xfs': () => change('ディスクの中のデータを消して、作り直す'),
    swapon: (x) => (x.has('-s', '--show') || (!x.args.length && !x.has('-a')) ? READ : change('スワップを使い始める')),
    dd: (x) => toFile(x.has('of') && writes(x.val('of'), x.raw('of'))),
    fsck: (x) => (x.has('-N') ? READ : change('誤りがあれば、ファイルシステムを直す')),
    parted: (x) => (x.has('-l') || (x.args.length && ['print', 'p', 'help'].includes(x.args[x.args.length - 1]) && !x.args.some((a) => /^(?:rm|mk|resize|set|name|toggle|move|rescue|disk_set)/.test(a))) ? READ : maybe('操作による')),
    wipefs: (x) => (x.has('-n') || !x.has('-a') ? READ : change('ファイルシステムなどの印を消す')),

    // ---- パッケージ ----
    apt: () => maybe('操作による'),
    'apt-get': () => maybe('操作による'),
    'apt-mark': () => maybe('操作による'),
    ...all(READ, 'apt-mark showhold, apt-mark showauto, apt-mark showmanual'),
    ...Object.fromEntries(['hold', 'unhold', 'auto', 'manual'].map((n) => [`apt-mark ${n}`, () => change('パッケージの印を変える')])),
    ...Object.fromEntries(['update', 'upgrade', 'install', 'remove', 'purge', 'autoremove', 'clean', 'autoclean', 'download', 'full-upgrade', 'dist-upgrade', 'source', 'build-dep', 'edit-sources']
      .flatMap((n) => [`apt ${n}`, `apt-get ${n}`].map((k) => [k, (x) => (x.has('-s') ? READ : change())]))),
    dpkg: (x) => (x.has('-i', '-r', '-P', '-x', '--configure') ? change(x.has('-i') ? 'パッケージを入れる' : x.has('-x') ? 'ファイルを取り出す' : x.has('--configure') ? 'パッケージの設定を終える' : 'パッケージを消す') : x.has('-l', '-L', '-S', '-s', '-c', '-I', '--get-selections') ? READ : maybe('することを決めるオプションがない')),
    ...Object.fromEntries(['dnf', 'yum'].flatMap((d) => [
      [d, () => maybe('操作による')],
      ...['search', 'info', 'list', 'provides', 'check-update', 'repolist', 'repoquery'].map((n) => [`${d} ${n}`, READ]),
      ...['install', 'update', 'remove', 'clean', 'makecache', 'autoremove', 'reinstall', 'downgrade', 'groupinstall'].map((n) => [`${d} ${n}`, (x) => (x.has('--assumeno') ? READ : change())]),
      [`${d} history`, (x) => (/^(?:undo|redo|rollback|store|replay)$/.test(x.args[0] || '') ? change('前の操作を取り消すか、やり直す') : READ)],
      [`${d} group`, (x) => (/^(?:list|info|summary)$/.test(x.args[0] || 'summary') ? READ : change('グループのパッケージを変える'))],
      [`${d} module`, (x) => (/^(?:list|info|provides|repoquery)$/.test(x.args[0] || '') ? READ : x.args.length ? change('モジュールの設定やパッケージを変える') : maybe('操作による'))],
    ])),
    rpm: (x) => (x.has('-q', '-V', '-K', '--test') ? READ : x.has('-i', '-U', '-F', '-e', '--import') ? change(x.has('-e') ? 'パッケージを消す' : x.has('--import') ? '署名を確かめる鍵を登録する' : 'パッケージを入れる') : maybe('することを決めるオプションがない')),

    // ---- ネットワーク ----
    curl: (x) => {
      const m = (x.raw('-X') || '').toUpperCase();
      const body = x.has('-d', '--data-raw', '--data-binary', '--data-urlencode', '--json', '-F', '-T') && !x.has('-G');
      const list = [];
      if (body || (m && !/^(?:GET|HEAD|OPTIONS)$/.test(m))) list.push(`サーバーに ${C(m || (x.has('-T') ? 'PUT' : 'POST'))} の要求を送る（相手のデータが変わることがある）`);
      if (x.has('-o')) list.push(writes(x.val('-o'), x.raw('-o')));
      if (x.has('-O')) list.push('取ってきたものをファイルに保存する');
      if (x.has('-c')) list.push(writes(x.val('-c'), x.raw('-c')));
      if (list.some(Boolean)) return change(...list);
      return x.has('-K') ? maybe('設定ファイルの内容による') : READ;
    },
    wget: (x) => {
      const post = x.has('--post-data') && 'サーバーにデータを送る';
      if (x.has('--spider') || (x.has('-O') && NOWHERE.test(x.raw('-O')))) return post ? change(post) : READ;
      return change('取ってきたものをファイルに保存する', post);
    },
    ssh: (x) => (x.nested ? PASS : x.has('-G', '-N') ? READ : maybe('つないだ先でする操作による')),
    sftp: () => maybe('つないだ先でする操作による'),
    'ssh-keygen': (x) => (x.has('-l', '-F', '-y') ? READ : change(x.has('-R') ? 'known_hosts から消す' : x.has('-p') ? '鍵のパスフレーズを変える' : '鍵のファイルを作る')),
    'ssh-add': (x) => (x.has('-l', '-L') ? READ : change('認証エージェントの登録を変える')),
    rsync: (x) => (x.has('-n') ? READ : change('コピー先のファイルを作るか、置き換える', x.has('--delete', '--delete-after', '--delete-excluded') && 'コピー元にないファイルをコピー先から消す', x.has('--remove-source-files') && '元のファイルを消す')),
    'ip address': ipSub, 'ip link': ipSub, 'ip route': ipSub, 'ip neighbour': ipSub, 'ip rule': ipSub,
    'ip netns': (x) => (x.args[0] === 'exec' ? maybe('中で動かすコマンドによる') : /^(?:list|ls|identify|pids|monitor)$/.test(x.args[0] || 'list') ? READ : change('ネットワークの設定を変える')),
    ss: (x) => (x.has('-K') ? change('合った接続を切る') : READ),
    ifconfig: (x) => (x.args.length > 1 ? change('ネットワークの設定を変える') : READ),
    nc: (x) => (x.has('-z') ? READ : maybe('やり取りする内容による')),
    telnet: () => maybe('つないだ先でする操作による'),
    tcpdump: (x) => toFile(x.has('-w') && writes(x.val('-w'), x.raw('-w'))),
    hostname: (x) => (x.args.length ? change('マシンの名前を変える') : READ),
    hostnamectl: (x) => (/^(?:status|)$/.test(x.args[0] || '') || (x.args[0] === 'hostname' && x.args.length === 1) ? READ : change('マシンの名前などを変える')),
    ufw: (x) => (/^(?:status|show|version)$/.test(x.args[0] || '') || (x.args[0] === 'app' && /^(?:list|info)$/.test(x.args[1] || '')) ? READ : x.args.length ? change('ファイアウォールの設定を変える') : maybe('操作による')),
    'firewall-cmd': (x) => (x.names.some((n) => /^--(?:add|remove|reload|complete-reload|set|new|delete|change|runtime-to-permanent|panic)/.test(n)) ? change('ファイアウォールの設定を変える') : x.names.some((n) => /^--(?:list|get|state|query|info)/.test(n)) ? READ : maybe('操作による')),
    ...Object.fromEntries(['iptables', 'ip6tables'].map((n) => [n, (x) => (x.has('-L', '-S') && !x.has('-Z') ? READ : x.has('-A', '-I', '-D', '-F', '-P', '-N', '-X', '-Z') ? change('ファイアウォールの設定を変える') : maybe('操作による'))])),

    // ---- 開発 ----
    'git hash-object': (x) => (x.has('-w') ? change('ファイルの中身を Git に保存する') : READ),
    'git update-index': () => change('次のコミットに入れるものの記録を変える'),
    'git symbolic-ref': (x) => (x.args.length > 1 ? change('名前が指す先を変える') : READ),
    'docker buildx bake': (x) => (x.has('--print') ? READ : change('イメージを作る')),
    'git branch': (x) => (x.has('-d', '-D', '-m', '-M', '-u', '-f') ? change('ブランチを消すか、変える') : x.args.length && !x.has('-l', '-a', '-r', '--merged') ? change('ブランチを作る') : READ),
    'git tag': (x) => (x.has('-d', '-f', '-a', '-m') || (x.args.length && !x.has('-l', '-n')) ? change('タグを作るか、消す') : READ),
    'git config': (x) => (x.has('--get', '-l') ? READ : x.has('--unset', '-e') || x.args.length > 1 ? change('設定を変える') : READ),
    'git reflog': (x) => (/^(?:expire|delete)$/.test(x.args[0] || '') ? change('記録を消す') : READ),
    'git submodule': (x) => (/^(?:status|summary|)$/.test(x.args[0] || '') ? READ : x.args[0] === 'foreach' ? maybe('中で動かすコマンドによる') : change('サブモジュールを変える')),
    ...all(READ, 'git worktree, git worktree list'),
    'git worktree add': () => change('作業する場所を作る'),
    'git worktree remove': () => change('作業する場所を消す'),
    'git worktree prune': (x) => (x.has('-n') ? READ : change()),
    'git bisect': (x) => (/^(?:log|view|visualize|terms|help|)$/.test(x.args[0] || '') ? READ : change('調べるコミットに切り替える')),
    'git archive': (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    'docker exec': (x) => (x.nested ? PASS : maybe('中で動かすコマンドによる')),
    'docker container exec': (x) => (x.nested ? PASS : maybe('中で動かすコマンドによる')),
    'docker compose exec': (x) => (x.nested ? PASS : maybe('中で動かすコマンドによる')),
    'docker attach': () => maybe('つないだあとの操作による'),
    'docker cp': (x) => (x.args[1] === '-' ? READ : change()),
    'docker save': (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    'openssl x509': (x) => toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out'))),
    'openssl req': (x) => (x.has('-newkey', '-keyout') ? change('秘密鍵のファイルを作る', x.has('-out') && writes(x.val('-out'), x.raw('-out'))) : toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out')))),
    'openssl rand': (x) => toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out'))),
    'openssl genrsa': (x) => toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out'))),
    make: (x) => (x.has('-n') ? READ : maybe('Makefile の内容による')),
    strace: (x) => (x.has('-o') ? change(writes(x.val('-o'), x.raw('-o'))) : x.nested ? PASS : READ),
    mysql: (x) => {
      if (x.has('-V')) return READ;
      const list = x.raws('-e');
      if (!list.length && x.doc !== undefined) return sure(sqlEffect(x.doc, true), x.docLoose);
      return list.length ? sure(sqlEffect(list.join(';'), true), x.loose('-e')) : maybe('実行する SQL による');
    },
    mysqldump: (x) => toFile(x.has('-r') && writes(x.val('-r'), x.raw('-r'))),
    'redis-cli': (x) => redisEffect(x, 'Redis'),
    'valkey-cli': (x) => redisEffect(x, 'Valkey'),
    mysqladmin: (x) => (/^(?:status|extended-status|ping|processlist|proc|variables|version)$/.test(x.args[0] || '') || x.has('-V') ? READ : x.args.length ? change('サーバーの状態やデータベースを変える') : maybe('指定する操作による')),
    psql: (x) => {
      const out = x.has('-o') && writes(x.val('-o'), x.raw('-o'));
      const list = x.raws('-c');
      if (x.has('-l', '-V') && !list.length) return toFile(out);
      const doc = !x.has('-f') && !list.length && x.doc !== undefined;
      if (doc) list.push(x.doc);
      if (x.has('-f') || !list.length) return maybe('実行する SQL による');
      return worst([sure(worst(list.map(psqlEffect)), doc ? x.docLoose : x.loose('-c')), out ? change(out) : READ]);
    },
    pg_dump: (x) => toFile(x.has('-f') && writes(x.val('-f'), x.raw('-f'))),
    pg_dumpall: (x) => toFile(x.has('-f') && writes(x.val('-f'), x.raw('-f'))),
    pg_restore: (x) => (x.has('-l') ? READ : x.has('-d') ? change('データベースに、データや定義を入れる', x.has('-c') && '今あるものを消す') : toFile(x.has('-f') && writes(x.val('-f'), x.raw('-f')))),
    sqlite3: (x) => {
      const list = [...x.raws('-cmd'), ...x.args.slice(1)];
      if (x.has('-version')) return READ;
      const doc = !list.length && x.doc !== undefined;
      if (doc) list.push(x.doc);
      if (x.has('-init') || !list.length) return x.has('-readonly') ? READ : maybe('実行する SQL による');
      const loose = doc ? x.docLoose : x.loose('-cmd', 'SQL');
      if (loose && x.has('-readonly')) return READ;
      const e = sure(worst(list.map(liteEffect)), loose);
      return x.has('-readonly') && e.level === 'change' && !/ファイル/.test(e.what.join('')) ? READ : e;
    },
    sqlplus: (x) => (x.has('-V', '-H') ? READ : x.doc !== undefined && !x.args.some((a) => a[0] === '@') ? sure(plusEffect(x.doc), x.docLoose) : maybe('実行する SQL による')),
    exp: change('書き出したファイルを作る'),
    imp: change('データベースにデータを入れる'),
    sqlldr: change('データベースにデータを入れる'),
    mongosh: (x) => {
      const list = [...x.raws('--eval')];
      if (x.has('--version')) return READ;
      return list.length && !x.has('-f') && !x.has('--shell') && x.args.length < 2 && !x.loose('--eval') ? worst(list.map(mongoEffect)) : maybe('実行する内容による');
    },
    mongodump: (x) => {
      if (x.has('--archive')) return toFile(x.val('--archive') && writes(x.val('--archive'), x.raw('--archive')));
      return x.has('-o') ? toFile(writes(x.val('-o'), x.raw('-o'))) : change('ディレクトリ dump に書き込む');
    },
    mongorestore: (x) => (x.has('--dryRun') ? READ : change('データベースにデータを入れる', x.has('--drop') && '同じ名前のコレクションを消す')),
    jmap: (x) => (x.has('-dump:') ? change('ヒープの中身を書き出したファイルを作る') : READ),
    jinfo: (x) => (x.raws('-flag').some((v) => /[=+-]/.test(v)) ? change('動いている Java の設定を変える') : READ),
    jcmd: (x) => {
      const cmd = x.args[1] || '';
      if (!cmd || /^(?:help|Thread\.print|GC\.(?:heap_info|class_histogram|finalizer_info)|VM\.(?:flags|system_properties|command_line|version|uptime|info|classloader_stats|metaspace)|JFR\.check)$/.test(cmd)) return x.has('-f') ? maybe('送る命令による') : READ;
      if (/^(?:GC\.heap_dump|JFR\.dump|JFR\.stop)$/.test(cmd)) return change('ファイルを作る');
      return /^(?:GC\.run|VM\.set_flag|JFR\.start|VM\.log)$/.test(cmd) ? change('動いている Java の状態を変える') : maybe('送る命令による');
    },
    mvn: (x) => {
      if (x.has('-v')) return READ;
      const has = (re) => x.args.some((a) => re.test(a));
      const what = [has(/^clean$/) && '前に作ったものを消す', has(/^(?:compile|test-compile|test|package|verify|install|deploy|integration-test)$/) && '作ったファイルを書き込む', has(/^install$/) && '自分のマシンのリポジトリに入れる', has(/^deploy$/) && '共有のリポジトリに送る'].filter(Boolean);
      return what.length ? change(...what) : maybe('必要なライブラリを取ってくることがある。ほかは動かす作業による');
    },
    'npm run': (x) => (x.args.length ? maybe('スクリプトの内容による') : READ),
    'npm start': () => maybe('スクリプトの内容による'),
    'npm test': () => maybe('スクリプトの内容による'),
    'npm audit': (x) => (x.args[0] === 'fix' || x.has('--fix') ? change('パッケージを入れ替える') : READ),
    npx: () => maybe('動かすコマンドによる'),
    node: (x) => (x.has('-v', '-c') ? READ : maybe('プログラムの内容による')),
    'svn merge': (x) => (x.has('--dry-run') ? READ : change()),
    route: (x) => (x.args.length ? change('通信の経路を変える') : READ),
    ...Object.fromEntries(['apply', 'create', 'delete', 'scale', 'rollout undo'].map((n) => [`kubectl ${n}`, (x) => (x.has('--dry-run') && x.raw('--dry-run') !== 'none' ? READ : change())])),
    'kubectl exec': (x) => (x.nested ? PASS : maybe('中で動かすコマンドによる')),
    'kubectl port-forward': () => maybe('つないだあとの操作による'),
    'docker compose cp': (x) => (x.args[1] === '-' ? READ : change()),
    java: (x) => (x.has('-version', '--version') ? READ : maybe('プログラムの内容による')),

    // ---- シェル ----
    source: () => maybe('スクリプトの内容による'),
    bash: (x) => (x.has('-n') ? READ : x.nested ? PASS : maybe(x.args.length || x.has('-s') || x.piped ? 'スクリプトの内容による' : '開いたシェルでする操作による')),
    eval: (x) => (x.nested ? PASS : maybe('実行する文字の内容による')),
    exec: (x) => (x.nested ? PASS : SHELL),
    env: (x) => (x.nested ? PASS : READ),
    command: (x) => (x.nested && !x.has('-v', '-V') ? PASS : READ),
    history: (x) => (x.has('-a', '-w') ? change('履歴のファイルに書き込む') : x.has('-c', '-d', '-r') ? SHELL : READ),
    date: (x) => (x.has('-s') || (x.args.length && !/^\+/.test(x.args[0])) ? change('マシンの日時を変える') : READ),
    tmux: (x) => (/^(?:ls|list-)/.test(x.args[0] || '') ? READ : maybe('開いた画面でする操作による')),
    vi: () => maybe('保存すると、ファイルが変わる'),
  };
  // docker-compose は、docker compose と同じ
  for (const [k, v] of Object.entries(RULES)) if (k.startsWith('docker compose')) RULES[k.replace(' ', '-')] = v;

  const ORDER = { read: 0, shell: 1, maybe: 2, change: 3 };

  // ヒアドキュメント
  const docIn = (node) => node.redirs.find((x) => /^<<-?$/.test(x.op) && x.body);

  // 規則に渡すもの。args と raw は引用符を外した値。val と arg は説明の文に入れる形
  function helper(cmd) {
    const { info, node } = cmd;
    const find = (keys) => info.opts.filter((o) => keys.includes(o.key) || keys.some((k) => o.opt.names.includes(k)));
    const own = info.operands.filter((o) => !o.fixedRole);
    const code = (w) => C(w.value === undefined ? '' : w.text);
    const pick = (keys) => [...find(keys).map((o) => o.valueWord).filter(Boolean), ...own.filter((o) => o.role && keys.includes(o.role.name)).map((o) => o.word)];
    const last = (key) => { const l = find([key]).filter((o) => o.value !== null); return l[l.length - 1]; };
    return {
      has: (...keys) => find(keys).length > 0,
      raw: (key) => (last(key) ? last(key).value : undefined),
      raws: (key) => find([key]).filter((o) => o.value !== null).map((o) => o.value),
      val: (key) => (last(key) ? C(last(key).valueText || last(key).value) : ''),
      names: info.opts.map((o) => o.name),
      args: own.map((o) => o.word.value),
      arg: (k) => (own[k] ? code(own[k].word) : ''),
      words: (list) => C(list.join(' ')),
      word: (role) => { const o = own.find((x) => x.role && x.role.name === role); return o ? o.word.value : undefined; },
      // 名前を渡したオプションの値や引数に、変数などが入っているか。loose は判定だけ、texts は書いたままの文字
      loose: (...keys) => pick(keys).some((w) => w.dynamic),
      texts: (...keys) => pick(keys).map((w) => w.text),
      // どこかに変数などが入っていて、内容が決まらないか
      dynamic: own.some((o) => o.word.dynamic) || info.opts.some((o) => o.valueWord && o.valueWord.dynamic),
      nested: info.nested.length > 0,
      signal: info.signal,
      piped: Boolean(cmd.prev),
      // ヒアドキュメントの中身（ないときは undefined）と、その中に、値に置き換わる変数などがあるか
      doc: docIn(node) ? docIn(node).body.text : undefined,
      docLoose: Boolean(docIn(node) && !docIn(node).target.quoted && /[$`]/.test(docIn(node).body.text)),
      redirected: node.redirs.some((r) => /^(?:>|>>|&>|&>>|>\|)$/.test(r.op) && r.fd !== 2),
    };
  }

  // 辞書の説明の文から、かっこの中と「。または、…」を除いたもの
  const sumOf = (spec) => spec.sum.replace(/（[^）]*）/g, '').replace(/。.*$/, '');

  // 1 つのコマンドだけの判定。中で動くコマンドで決まるものは null を返す
  /** @param {FoundCommand} cmd @returns {EffectResult | null} */
  function of(cmd) {
    const { info } = cmd;
    if (!info.nameWord || info.func) return null;
    if (info.prefix) return PASS;
    if (!info.name) return maybe('コマンドの名前が変数で決まる');
    const spec = info.sub || info.spec;
    if (!spec) return maybe(`${C(info.nameWord.text)} は辞書にないので、分からない`);
    if (info.unknownSub) return maybe(`${C(info.unknownSub.text)} は辞書にないので、分からない`);
    // 使い方や版を表示するだけのとき
    if (info.items.some((i) => i.type === 'unknown' && /^--(?:help|version)$/.test(i.name))) return READ;
    const rule = RULES[specPath(spec)];
    let r = typeof rule === 'function' ? rule(helper(cmd)) : rule;
    if (r === undefined) r = maybe('分からない');
    if (r && r.level === 'change' && !r.what.length) r = change(sumOf(spec));
    // 説明のないオプションが、書き込む動きをすることがある
    const opts = info.items.find((i) => i.type === 'optvar');
    if (opts && r !== null && ORDER[r.level] < ORDER.maybe) return maybe(`${C(opts.word.text)} に入っているオプションによる`);
    const unknown = info.items.find((i) => i.type === 'unknown' && i.reason === 'opt');
    if (unknown && (r === null || ORDER[r.level] < ORDER.maybe)) return maybe(`${C(unknown.name)} の説明がないので、分からない`);
    return r;
  }

  // > などの書き込み
  /** @param {ShellRedir[] | undefined} redirs */
  function redirEffect(redirs) {
    const list = [];
    for (const r of redirs || []) {
      if (!r.target || !/^(?:>|>>|>\||&>|&>>|<>)$/.test(r.op) || NOWHERE.test(r.target.value) || /^>\(/.test(r.target.text)) continue;
      list.push(`${C(r.target.text)} ${/>>/.test(r.op) ? 'に書き足す' : 'に書き込む'}`);
    }
    return list;
  }

  // ( ) や done のあとに書いた > も集める
  function blockRedirs(asts) {
    const out = [];
    const seen = new Set();
    const go = (n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (Array.isArray(n)) { n.forEach(go); return; }
      if (n.type && n.type !== 'simple' && Array.isArray(n.redirs)) out.push(...redirEffect(n.redirs));
      for (const v of Object.values(n)) go(v);
    };
    go(asts);
    return out;
  }

  // 1 つのコマンドと、その > などを合わせた判定
  /** @param {FoundCommand} cmd @returns {EffectResult | null} */
  function ofCommand(cmd) {
    const own = of(cmd);
    const files = redirEffect(cmd.node.redirs);
    if (!files.length) return own;
    return { level: 'change', what: [...(own && own.level === 'change' ? own.what : []), ...files] };
  }

  // 入力全体の判定。{ level, what }。コマンドがなければ null
  /** @param {FoundCommand[]} commands @param {ShellScript[]} asts @returns {EffectResult | null} */
  function summary(commands, asts) {
    let level = null;
    const what = { maybe: [], change: [] };
    const add = (r) => {
      if (!r) return;
      if (level === null || ORDER[r.level] > ORDER[level]) level = r.level;
      for (const w of r.what || []) if (what[r.level] && !what[r.level].includes(w)) what[r.level].push(w);
    };
    for (const c of commands) add(ofCommand(c));
    const block = blockRedirs(asts);
    if (block.length) add({ level: 'change', what: block });
    if (level === null) return commands.some((c) => c.info.nameWord) ? maybe('中で動かすコマンドがまだない') : null;
    return { level, what: what[level] || [], also: level === 'change' ? what.maybe : [] };
  }

  root.CommandEffect = { of, ofCommand, redirs: redirEffect, summary, RULES };
})(typeof window !== 'undefined' ? window : globalThis);
