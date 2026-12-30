/*
 * コマンドが何かを変えるか（変更あり）を調べる。
 *
 * level
 *   read    変更が見つからない。ファイル、設定、動いているもの、送り先のどれも変えないはずのもの
 *   shell   今のシェルの中（今いる場所、変数など）だけが変わる
 *   maybe   ここからは決められない（スクリプトの中身や、つないだ先でする操作による）
 *   change  変更が起きる。what に、何が変わるかを書く
 *
 * 見落としは必ず残るので、画面では「変えない」と言い切らず、「変更は見つからず」と出す。それでも、決められないと分かるものは、必ず maybe にする。
 * 辞書のすべてのコマンドを RULES に書く（tools/test/effect.js が、抜けを調べる）
 */
(function (root) {
  'use strict';

  const { C, explainHistory } = root.CommandValues;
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
  const { NOWHERE } = root.CommandValues;
  const writes = (word, raw) => (raw !== undefined && raw !== null && !NOWHERE.test(raw) ? `${word} に書き込む` : '');
  const toFile = (text) => (text ? change(text) : READ);

  const all = (level, names) => Object.fromEntries(names.trim().split(/\s*[,\n]\s*/).map((n) => [n, level]));

  // 圧縮するコマンド。普通は、新しいファイルを作って元のファイルを消す
  const packer = (made, keeps) => (x) => {
    if (x.has('--info-memory', '-H', '-b')) return READ;
    if (x.has('--train')) return change('辞書のファイルを作る');
    // 標準出力に出すときは、--rm を付けても消さない
    if (x.has('-l', '-t', '-c') || x.raw('-o') === '-' || (!x.args.length && !x.has('-o'))) return READ;
    if (x.raw('-o') && NOWHERE.test(x.raw('-o'))) return x.has('--rm') ? change('元のファイルを消す') : READ;
    return change(made, (keeps ? x.has('--rm') : !x.has('-k')) && '元のファイルを消す');
  };

  // sed の w（ファイルに書き込む）と e（コマンドを動かす）を探す。s/…/…/ と /…/ の中の文字は見ない
  function sedEffect(code) {
    let flags = '';
    const rest = code
      .replace(/s([^\w\s\\])(?:\\[\s\S]|(?!\1)[^\\])*\1(?:\\[\s\S]|(?!\1)[^\\])*\1(\w*)/g, (m, d, f) => { flags += f; return ' '; })
      .replace(/\/(?:\\.|[^/\\\n])*\/I?/g, '0');
    // 書き込み先が /dev/null などだけなら、何も変わらない
    const reads = [false, true].map((extended) => root.ShellScan.sedScan(code, { extended })).find((r) => !r.why);
    if ((/w/i.test(flags) || /(?:^|[;{}\n\d$!\s])[wW]\s+\S/.test(rest)) && !(reads && reads.opened.every((f) => NOWHERE.test(f)))) {
      // ファイルの名前まで読めたら、それを書く
      const to = [...new Set([...(root.CommandValues.explainSed(code) || '').matchAll(/ファイル (\u0001[^\u0002]*\u0002) にも書き込む/g)].map((m) => m[1]))].filter((v) => !NOWHERE.test(v.slice(1, -1)));
      return change(to.length ? `${to.join('、')} に書き込む` : '編集の中の w で指定したファイルに書き込む');
    }
    return /e/.test(flags) || /(?:^|[;{}\n\d$!])\s*e(?:\s|$)/.test(rest) ? maybe('編集の中で、別のコマンドを動かす') : READ;
  }

  const SQL_READ = /^(?:select|show|desc|describe|explain|use|set\s+names|status|help)\b/i;
  const SQL_CHANGE = /^(?:insert|update|delete|replace|create|alter|drop|truncate|rename|grant|revoke|load|flush|kill|reset|purge|lock|call|analyze|optimize|repair|start|stop|change|set\s+(?:global|persist|password))\b/i;
  // 変数などが入っているときは、変更があると分かるものだけを決める
  const sure = (e, loose) => (loose && e.level !== 'change' ? maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる') : e);
  function sqlEffect(sql, mysql) {
    const list = root.ShellScan.sqlParts(sql, mysql);
    if (!list.length) return maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる');
    // EXPLAIN ANALYZE は調べるために実際に実行する。SELECT … INTO は、MySQL のほかでは新しい表を作る
    const run = (s) => (/^explain\b[^]*?\banaly[sz]e\b/i.test(s) ? s.replace(/^explain\s*(?:\([^)]*\)|(?:(?:analy[sz]e|verbose)\s+)+|\w+\s*=\s*\w+\s+)*\s*/i, '') : s);
    const hit = list.map(run).find((s) => SQL_CHANGE.test(s) || /\binto\s+(?:out|dump)file\b/i.test(s) || (!mysql && (/^(?:vacuum|reindex|cluster|refresh|comment|merge|attach|detach|do)\b|^copy\b[^]*\bfrom\b|^(?:begin|start)\b/i.test(s) || /^select\b[^]*\sinto\s/i.test(s))));
    if (hit) return /^(?:begin|start)\b/i.test(hit) && list.length === 1 ? maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる') : change(`${C(/^\w+/.exec(hit)[0].toUpperCase())} で、データベースを変える`);
    return list.every((s) => SQL_READ.test(s)) ? READ : maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる');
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
    return unknown ? maybe('読み込むスクリプトや、動かすコマンドの中身で決まる') : own;
  }

  function redisEffect(x, server) {
    if (x.has('--rdb')) return change(writes(x.val('--rdb'), x.raw('--rdb')));
    if (x.has('--pipe', '--eval')) return maybe('送る命令の中身で決まる');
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
    return maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる');
  }
  // sqlite3 の . で始まる命令
  function liteEffect(sql) {
    const s = sql.trim();
    if (s[0] !== '.') return /^pragma\s+\w+(?:\(\s*\w+\s*\))?\s*;?$/i.test(s) ? READ : sqlEffect(s);
    if (/^\.(?:tables?|schema|dump|databases|indexes|indices|fullschema|headers?|mode|show|help|separator|width|nullvalue|timeout|timer|version|dbinfo|quit|exit)\b/.test(s)) return READ;
    if (/^\.(?:backup|save|output|once|clone|excel)\b/.test(s)) return change('ファイルに書き込む');
    if (/^\.(?:import|restore)\b/.test(s)) return change('データベースにデータを入れる');
    return maybe('実行する命令で決まる');
  }
  const MONGO_READ = new Set('find findOne count countDocuments estimatedDocumentCount distinct sort limit skip project toArray pretty explain hint getCollection getCollectionNames getCollectionInfos getSiblingDB getIndexes stats serverStatus currentOp version hello isMaster hostInfo getName getUsers getRoles getMongo getDBNames getDBs status conf printReplicationInfo printSecondaryReplicationInfo print printjson dataSize storageSize totalSize totalIndexSize latencyStats ObjectId ISODate Date NumberLong NumberInt'.split(' '));
  function mongoEffect(code) {
    const plain = code.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, (t) => (/^.\$(?:out|merge).$/.test(t) ? '$out' : "''"));
    const calls = [...plain.matchAll(/([\w$]+)\s*\(/g)].map((m) => m[1]);
    const hit = calls.find((n) => /^(?:insert|update|delete|replace|drop|create|rename|remove|save|bulkWrite|findOneAnd|findAndModify|shutdown|kill|grant|revoke|compact|reIndex|convertToCapped|hide|unhide|setProfilingLevel|changeUserPassword)/.test(n));
    if (hit) return change(`${C(hit)} で、データベースを変える`);
    if (calls.includes('aggregate') && /\$(?:out|merge)\b/.test(plain)) return change('集計の結果をコレクションに書き込む');
    if (/^\s*show\s+(?:dbs|databases|collections|tables|users|roles|profile|logs?)\s*;?\s*$/.test(plain)) return READ;
    return calls.length && calls.every((n) => MONGO_READ.has(n) || n === 'aggregate') ? READ : maybe('実行する中身で決まる。find などで探すだけなら見るだけ、insert や delete などがあれば変わる');
  }

  // ip では操作を短く書ける。ip link s eth0 up の s は show ではなく set
  const ipOp = (x, sub) => root.CommandDict.opName(root.CommandDict.get('ip').subMap.get(sub), x.args[0]);
  // ファイルに書いた操作を動かすもの
  const batch = (/** @type {any} */ x) => maybe(`${x.val('-b') || 'ファイル'} に書いた操作で決まる。表示だけなら、何も変わらない`);
  const ipSub = (sub) => (x) => (x.args[0] === undefined || sub === 'nexthop' && ipOp(x, sub) === 'bucket' || /^(?:show|list|get|save|test|identify|pids|monitor)$/.test(ipOp(x, sub)) ? READ : change('ネットワークの設定を変える'));

  const RULES = {
    ...all(READ, `ls, ll, la, factor, getopt, stat, du, df, basename, dirname, realpath, readlink, locate, which, whereis, zcat, cat, tac, nl, more, head, tail, wc,
      grep, egrep, fgrep, zgrep, cut, tr, paste, join, column, diff, cmp, comm, seq, rev, fold, od, base64, md5sum, sha1sum, sha256sum, sha512sum, jq, printf, echo,
      ps, top, pgrep, pstree, free, uptime, vmstat, lsof, sleep, id, groups, whoami, who, w, last, getfacl, lsblk, blkid, sync,
      ping, traceroute, tracepath, netstat, dig, nslookup, host, whois, pwd, printenv, test, [, true, false, type, man, clear, cal, uname, nproc, yes, expr, bc,
      apt search, apt show, apt list, apt depends, apt rdepends, apt policy, apt-get check, apt-cache, apt-cache search, apt-cache show, apt-cache policy, apt-cache depends, apt-cache rdepends,
      systemctl, systemctl list-sockets, systemctl list-jobs, systemctl is-system-running, systemctl show-environment, systemctl help, systemctl status, systemctl is-active, systemctl is-enabled, systemctl is-failed, systemctl list-units, systemctl list-unit-files, systemctl list-timers, systemctl list-dependencies, systemctl cat, systemctl show, systemctl get-default,
      ip monitor,
      git, git bisect, git bisect log, git bisect visualize, git bisect terms, git cherry, git difftool, git name-rev, git verify-commit, git verify-tag, git stripspace, git var, git help, git cat-file, git for-each-ref, git show-ref, git merge-base, git rev-list, git ls-remote, git check-ignore, git count-objects, git status, git blame, git grep, git rev-parse, git describe, git ls-files, git shortlog, git stash list, git remote, git remote show, git remote get-url,
      expand, unexpand, fmt, strings, hexdump, cksum, sha224sum, numfmt, envsubst, diff3, zdiff, rg, zless, bzcat, xzcat, pv,
      whatis, apropos, info, arch, tty, logname, tput, reset, ldd,
      pidof, pmap, pwdx, htop, iostat, mpstat, pidstat, iotop, ipcs, lslocks, lscpu, lspci, lsusb, lsmod, dmidecode, getconf, locale, lsb_release,
      systemd-analyze, systemd-analyze plot, systemd-analyze dot, systemd-analyze dump, systemd-analyze unit-paths, systemd-analyze unit-files, systemd-analyze cat-config, systemd-analyze timestamp, systemd-analyze timespan, systemd-analyze condition, systemd-analyze exit-status, systemd-analyze syscall-filter, systemd-analyze time, systemd-analyze blame, systemd-analyze critical-chain, systemd-analyze calendar, systemd-analyze verify, systemd-analyze security,
      timedatectl, timedatectl status, timedatectl show, timedatectl list-timezones, timedatectl timesync-status,
      loginctl, loginctl list-sessions, loginctl list-users, loginctl session-status, loginctl show-session, loginctl show-user, localectl, localectl status, localectl list-locales, localectl list-keymaps,
      atq, runlevel, mtr, nmcli, nmcli connection, nmcli connection show, nmcli connection monitor, nmcli device monitor, nmcli device, nmcli device status, nmcli device show,
      resolvectl, resolvectl monitor, resolvectl status, resolvectl query, resolvectl statistics, getent, ssh-keyscan, users, lastlog, lastb, sestatus, findmnt, pvs, vgs, lvs, lsattr,
      snap, snap find, snap info, snap list, snap services, apk, apk search, apk info, pip, pip list, pip freeze, pip show, pip check, dpkg-query, tnsping,
      docker context, docker context show, docker context ls, docker context inspect, docker compose ls, docker compose top, docker compose images,
      jps, jstack, jstat, getenforce, pg_isready,
      svn, svn log, svn diff, svn blame, svn info, svn status, svn cat, svn list,
      npm, npm search, npm explain, npm root, npm prefix, npm whoami, npm fund, npm doctor, npm ping, npm help, npm list, npm outdated, npm view,
      docker buildx, docker buildx ls, docker buildx inspect, kubectl, kubectl completion, kubectl get, kubectl describe, kubectl logs, kubectl explain, kubectl events, kubectl diff, kubectl cluster-info, kubectl api-resources, kubectl version, kubectl top, kubectl top pod, kubectl top node,
      kubectl rollout, kubectl rollout status, kubectl rollout history, kubectl config, kubectl config view, kubectl config current-context, kubectl config get-contexts,
      docker, docker ps, docker logs, docker images, docker inspect, docker stats, docker top, docker port, docker diff, docker wait, docker info, docker version, docker history,
      docker container, docker container ls, docker container logs, docker image, docker image ls, docker volume, docker volume ls, docker volume inspect, docker network, docker network ls, docker network inspect, docker system, docker system df, docker system info,
      docker compose, docker compose ps, docker compose logs, docker compose config,
      openssl, openssl version, openssl s_client, openssl verify, openssl passwd, openssl ciphers, openssl speed`),
    ...all(SHELL, 'pushd, popd, mapfile, getopts, logout, newgrp, fg, bg, disown, wait, cd, unset, unalias, read, exit, return, break, continue, shift, local, let'),
    complete: (x) => (x.has('-p') || !x.args.length && !x.has('-r', '-D', '-E') ? READ : SHELL),
    // 中身を表示するだけの書き方と、このシェルの中を変える書き方がある
    jobs: READ,
    dirs: (x) => (x.has('-c') ? SHELL : READ),
    hash: (x) => (x.has('-r', '-d', '-p') || x.args.length && !x.has('-t', '-l') ? SHELL : READ),
    export: (x) => (x.args.length ? SHELL : READ),
    readonly: (x) => (x.args.length ? SHELL : READ),
    declare: (x) => (x.args.length && !x.has('-p', '-f', '-F') ? SHELL : READ),
    set: (x) => (x.args.length || x.dash || x.off || x.names.some((n) => n !== '-o' || x.raw('-o')) ? SHELL : READ),
    alias: (x) => (x.dynamic || x.args.some((a) => /=/.test(a)) ? SHELL : READ),
    trap: (x) => (x.args.length && !x.has('-p', '-l') ? SHELL : READ),
    umask: (x) => (x.args.length ? SHELL : READ),
    ulimit: (x) => (x.args.length ? SHELL : READ),
    shopt: (x) => (x.has('-s', '-u') ? SHELL : READ),
    enable: (x) => (x.args.length || x.has('-f', '-d') ? SHELL : READ),
    bind: (x) => (x.args.length || x.has('-f', '-x', '-u', '-r') ? SHELL : READ),
    // 何が変わるかは辞書の説明の文を使う
    ...all(() => change(), `cp, mv, rm, mkdir, rmdir, ln, chmod, chown, chgrp, truncate, shred,
      systemctl set-environment, systemctl unset-environment, systemctl import-environment, systemctl daemon-reexec, systemctl try-reload-or-restart, systemctl reenable, systemctl preset, systemctl set-property, systemctl halt, systemctl hibernate, systemctl hybrid-sleep, systemctl rescue, systemctl emergency, systemctl default,
      systemctl start, systemctl stop, systemctl restart, systemctl reload, systemctl reload-or-restart, systemctl try-restart, systemctl enable, systemctl disable, systemctl mask, systemctl unmask, systemctl daemon-reload, systemctl edit, systemctl reset-failed, systemctl kill, systemctl poweroff, systemctl reboot, systemctl suspend, systemctl set-default, systemctl isolate,
      reboot, poweroff, halt, useradd, usermod, userdel, groupadd, groupdel, setfacl, umount, mkswap, swapoff, logger,
      scp,
      git am, git gc, git mergetool, git filter-branch, git repack, git pack-refs, git update-ref, git commit-tree, git write-tree, git read-tree, git checkout-index,
      git init, git clone, git switch, git restore, git merge, git rebase, git revert, git cherry-pick, git stash, git stash push, git stash pop, git stash apply, git stash drop, git stash clear, git remote add, git remote remove, git remote set-url, git remote rename, git remote prune,
      install, mkfifo, fallocate, updatedb, unix2dos, csplit, renice, atrm, chsh, chcon, vgcreate, vgextend, pvcreate, lvcreate, lvextend, lvremove, chattr,
      timedatectl set-timezone, timedatectl set-time, timedatectl set-ntp, loginctl enable-linger, loginctl disable-linger, loginctl terminate-session, loginctl terminate-user, localectl set-locale, localectl set-keymap,
      nmcli connection up, nmcli connection down, nmcli connection modify, nmcli connection add, nmcli connection delete, nmcli connection reload, nmcli connection load, nmcli connection edit, nmcli connection clone, nmcli connection import, nmcli device reapply, nmcli device modify, nmcli device delete, nmcli device set, nmcli device connect, nmcli device disconnect,
      resolvectl revert, resolvectl reset-statistics, resolvectl reset-server-features, resolvectl flush-caches, snap install, snap remove, snap revert, apk add, apk del, apk update, apk upgrade, pip uninstall, pip download, add-apt-repository, mysqlimport,
      docker update, docker context use, docker compose run, docker compose rm, docker compose kill, setenforce, createdb, dropdb,
      svn update, svn checkout, svn commit, svn add, svn delete, svn revert, svn switch, svn resolve, svn copy, svn move, svn export, svn cleanup,
      npm link, npm rebuild, npm login, npm logout, npm init,
      kubectl edit, kubectl rollout restart, kubectl rollout pause, kubectl rollout resume, kubectl cp, kubectl config use-context, kubectl config set-context,
      docker buildx build, docker buildx create, docker buildx use, docker buildx rm, docker buildx prune, docker run, docker pause, docker unpause, docker stop, docker start, docker restart, docker kill, docker rm, docker rmi, docker pull, docker push, docker build, docker tag, docker login, docker logout, docker rename, docker commit, docker load,
      docker container run, docker container stop, docker container rm, docker container prune, docker image rm, docker image build, docker image prune, docker volume create, docker volume rm, docker volume prune,
      docker network create, docker network rm, docker network connect, docker network disconnect, docker network prune, docker system prune,
      docker compose up, docker compose down, docker compose build, docker compose stop, docker compose start, docker compose restart, docker compose pull`),
    // u+t や u+ のように、どの指定も何も変えないもの
    // 書き方が誤っていれば、エラーになるだけで、何も変えない
    chmod: (x) => { const mode = x.word('権限'); if (mode && x.args.length > 1 && !x.loose('権限') && root.CommandValues.modeError(mode)) return READ; const said = x.args.length > 1 && !x.has('--reference') && root.CommandValues.symbolicMode(x.args[0] || ''); return said && said.split('。').every((/** @type {string} */ t) => t.endsWith('何も変わらない')) ? READ : change(); },
    ...Object.fromEntries(['git add', 'git rm', 'git mv'].map((n) => [n, (x) => (x.has('-n') ? READ : change())])),

    // 説明の文だけでは、何を止めるのかなどが分からないもの
    ...Object.fromEntries(Object.entries({ start: 'サービスを起動する', stop: 'サービスを止める', restart: 'サービスを起動し直す', 'try-restart': 'サービスを起動し直す', reload: 'サービスに設定を読み直させる', 'reload-or-restart': 'サービスに設定を読み直させるか、起動し直す', enable: 'サービスを自動で起動するようにする', disable: 'サービスを自動で起動しないようにする', mask: 'サービスを起動できないようにする', unmask: 'サービスを起動できるように戻す' })
      .map(([n, what]) => [`systemctl ${n}`, (x) => change(x.args.length && x.args.length < 4 ? what.replace('サービス', `サービス ${x.args.map((/** @type {string} */ _, /** @type {number} */ k) => x.arg(k)).join('、')} `) : what, x.has('--now') && (n === 'enable' ? 'サービスを今すぐ起動する' : 'サービスを今すぐ止める'))])),

    // --dry-run が効くのは、マシンの状態を変える操作だけ
    ...Object.fromEntries(Object.entries({ poweroff: 'マシンの電源を切る', reboot: 'マシンを再起動する', halt: 'マシンを止める', suspend: 'マシンをスリープさせる', hibernate: 'マシンを休止させる', 'hybrid-sleep': 'マシンをスリープさせる', rescue: 'マシンの動かし方を切り替える', emergency: 'マシンの動かし方を切り替える', default: 'マシンの動かし方を切り替える' })
      .map(([n, what]) => [`systemctl ${n}`, (x) => (x.has('--dry-run') ? READ : change(what))])),

    'git apply': (x) => (x.has('--check', '--stat', '--numstat', '--summary') && !x.has('--apply') ? READ : change()),
    ...Object.fromEntries(['git log', 'git diff', 'git show', 'git whatchanged', 'git diff-index', 'git diff-tree', 'git diff-files', 'git range-diff', 'git stash show'].map((n) => [n, (x) => toFile(x.has('--output') && writes(x.val('--output'), x.raw('--output')))])),
    'git ls-tree': READ,
    'git format-patch': (x) => (x.has('--stdout') ? READ : change('パッチのファイルを作る')),
    'git fsck': (x) => (x.has('--lost-found') ? change('見つけたものを .git/lost-found に書き出す') : READ),
    'git notes': (x) => (/^(?:list|show|)$/.test(x.args[0] || '') ? READ : change('コミットのメモを変える')),
    'git sparse-checkout': (x) => (x.args[0] === 'list' || !x.args.length ? READ : change('作業する場所に出すファイルを変える')),
    'git bundle': (x) => (/^(?:verify|list-heads)$/.test(x.args[0] || '') ? READ : change(x.args[0] === 'create' ? 'ファイルを作る' : 'リポジトリに取り込む')),
    'git maintenance': () => change('リポジトリの手入れをするか、その予定を変える'),
    'git prune': (x) => (x.has('-n') ? READ : change()),
    'git merge-file': (x) => (x.has('-p') ? READ : change('1 つ目のファイルを書き換える')),
    'git interpret-trailers': (x) => (x.has('--in-place') ? change('ファイルを書き換える') : READ),
    'git rerere': (x) => (/^(?:status|diff|remaining)$/.test(x.args[0] || '') ? READ : change('直し方の記録を変える')),
    'git commit': (x) => (x.has('--dry-run', '--short', '--porcelain') ? READ : change()),
    'git pull': (x) => (x.has('--dry-run') ? READ : change()),
    'git fetch': (x) => (x.has('--dry-run') ? READ : change()),
    'git push': (x) => { const gone = x.has('-d') || x.args.slice(1).some((a) => /^\+?:./.test(a)); return x.has('-n') ? READ : change((!gone || (!x.has('-d') && x.args.slice(1).some((a) => !/^\+?:./.test(a)))) && '手元のコミットをリモートに送る', gone && 'リモートのブランチを消す'); },
    'git lfs': (x) => (/^(?:ls-files|status|env|version|)$/.test(x.args[0] || '') || x.args[0] === 'track' && x.args.length === 1 ? READ : /^(?:install|uninstall|track|untrack|pull|fetch|push|prune|checkout|lock|unlock|migrate)$/.test(x.args[0]) ? change('Git LFS の設定かファイルを変える') : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる')),
    'git reset': (x) => {
      const file = x.dash || x.args.length > 1 || /^(?:HEAD|@)?$/.test(x.args[0] || '') || /^\.{1,2}(?:\/|$)|[*]|\/$/.test(x.args[0]);
      if (x.has('--hard')) return change('作業中の変更を捨てる', !/^(?:HEAD|@)?$/.test(x.args[0] || '') && '今のブランチの位置を戻す');
      return change(file && !x.has('--soft', '--keep', '--merge') ? 'ステージ（次のコミットに入れる指定）から外す' : '今のブランチの位置を戻す');
    },
    'git checkout': (x) => change(x.dash || x.args.length > 1 && !x.has('-b', '-B') || /^\.{1,2}(?:\/|$)|[*]|\/$/.test(x.args[0] || '') ? 'ファイルの変更を捨てて、元に戻す' : 'ブランチを切り替える'),
    'git restore': (x) => (x.has('--staged') && !x.has('--worktree') ? change('ステージ（次のコミットに入れる指定）から外す') : change()),

    // ---- あとから足したもの ----
    ...all(READ, `systemd-cgtop, coredumpctl, coredumpctl list, coredumpctl info, supervisorctl status, supervisorctl reread, supervisorctl tail,
      getcap, getfattr, ts,
      kubectl set, kubectl wait, kubectl auth, kubectl auth can-i, kubectl auth whoami,
      aws configure list, aws configure list-profiles, aws s3 ls, aws s3 presign, aws sts get-caller-identity, aws sts assume-role,
      aws ec2 describe-instances, aws ec2 describe-security-groups, aws ssm get-parameter, aws logs tail, aws logs describe-log-groups,
      aws ecr get-login-password, aws ecr describe-repositories, aws ecs list-clusters, aws ecs list-services, aws ecs describe-services, aws ecs wait, aws ecs wait services-stable, aws ecs wait services-inactive, aws ecs wait tasks-running, aws ecs wait tasks-stopped, aws ecs list-tasks, aws ecs describe-tasks,
      aws ec2 wait,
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
    ...all(() => maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる'), `supervisorctl, aws, aws cloudformation, aws sso, aws s3, aws sts, aws ec2, aws ssm, aws logs, aws ecr, aws ecs, aws rds, aws elasticache, aws lambda, aws secretsmanager,
      terraform, terraform state, terraform workspace, helm, helm repo, helm search, gh, gh auth, gh repo, gh pr, gh issue, gh run, gh workflow, gh release`),
    ...Object.fromEntries(['set image', 'set env', 'set resources', 'run', 'expose', 'label', 'annotate', 'patch', 'drain'].map((n) => [`kubectl ${n}`, (x) => ((x.has('--dry-run') && x.raw('--dry-run') !== 'none') || x.has('--list') ? READ : change())])),
    'perf stat': (x) => (x.has('-o') ? change(writes(x.val('-o'), x.raw('-o'))) : x.nested ? PASS : READ),
    'perf trace': (x) => (x.has('-o') ? change(writes(x.val('-o'), x.raw('-o'))) : x.nested ? PASS : READ),
    'perf record': (x) => change(writes(x.has('-o') ? x.val('-o') : 'perf.data', x.raw('-o'))),
    'aws cloudformation deploy': () => change('CloudFormation で、AWS のものを作るか、変える'),
    'aws cloudformation package': () => change('手元のファイルを S3 に置く'),
    ...Object.fromEntries(['install', 'upgrade', 'uninstall', 'rollback'].map((n) => [`helm ${n}`, (x) => (x.has('--dry-run') ? READ : change())])),
    ...Object.fromEntries(['cp', 'mv', 'sync', 'rm'].map((n) => [`aws s3 ${n}`, (x) => (x.has('--dryrun') || (n === 'cp' && x.args[1] && x.args[1] === '-') ? READ : change({ cp: 'ファイルをコピーする', mv: 'ファイルを移動する', sync: 'ファイルをコピーする', rm: 'S3 のファイルを消す' }[n], x.has('--delete') && '元にないファイルを先から消す'))])),
    'git clean': (x) => (x.has('-n') ? READ : x.has('-f', '-i') || /^clean\.requireforce=(?:false|no|off|0)$/i.test(x.raw('-c')) ? change() : maybe('-f がないので、ふつうはエラーになり、何も消えない。設定（clean.requireForce）を false にしていると、消える')),
    'aws ssm start-session': (x) => maybe(`${/^(?:arn:[^/]*:document\/)?AWS-StartPortForwardingSession(ToRemoteHost)?$/.test(x.raw('--document-name') || '') ? 'つないだあとの操作' : 'つないだ先で打つコマンド'}で決まる。つなぐだけなら、何も変わらない`),
    'aws ssm send-command': () => change('送った先のマシンで、コマンドを動かす'),
    'aws ecs execute-command': (x) => {
      const code = x.raw('--command');
      const inner = code && !/[$`]/.test(code) ? root.CommandExplain.explain(code, {}) : null;
      const e = inner && !inner.errors.length ? summary(inner.commands, inner.asts) : null;
      return e && e.level !== 'maybe' ? e : maybe('コンテナの中で動かすコマンドで決まる');
    },
    'aws lambda invoke': () => maybe('動かす関数の中身で決まる'),
    'terraform plan': (x) => (x.has('-out') || x.has('-generate-config-out') ? toFile(writes(x.val('-out') || x.val('-generate-config-out'), x.raw('-out') || x.raw('-generate-config-out'))) : READ),
    'terraform apply': (x) => change(x.has('-destroy') ? '作ったものをすべて消す' : '環境を変える'),
    'terraform fmt': (x) => (x.has('-check') ? READ : change('設定のファイルを書き換える')),
    'gh api': (x) => (/^(?:GET)?$/i.test(x.raw('-X') || '') && !(!x.has('-X') && x.has('-f', '-F', '--input')) ? READ : change('GitHub のデータを変えることがある')),
    flock: (x) => (x.nested ? PASS : x.has('-c') ? maybe('動かすコマンドがすることで決まる') : SHELL),
    stdbuf: PASS,
    nsenter: (x) => (x.nested ? PASS : maybe('開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない')),
    'systemd-run': (x) => (x.nested ? PASS : maybe('動かすコマンドがすることで決まる')),
    autossh: () => maybe('つないだ先で打つコマンドで決まる。つなぐだけなら、何も変わらない'),
    expect: () => maybe('スクリプトの中身で決まる'),
    dialog: READ,
    'run-parts': (x) => (x.has('--test', '--list') ? READ : maybe('動かすスクリプトの中身で決まる')),
    'start-stop-daemon': (x) => (x.has('-t', '-T') ? READ : x.has('-K') ? change('プログラムを止める') : change('プログラムを起動する')),
    sponge: (x) => (x.args.length ? change(writes(C(x.args[0]), x.args[0])) : READ),
    inotifywait: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    'coredumpctl dump': (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    'coredumpctl debug': () => maybe('デバッガーでする操作で決まる'),
    postqueue: (x) => (x.has('-f', '-i', '-s') ? change('待っているメールを送り直す') : READ),
    setcap: (x) => (x.has('-v') ? READ : change()),
    e2fsck: (x) => (x.has('-n') ? READ : change('誤りがあれば、ファイルシステムを直す')),
    badblocks: (x) => (x.has('-w') ? change('ディスクの中のデータをすべて消す') : x.has('-n') ? change('ディスクに書き込んで調べ、元の中身に戻す', x.has('-o') && writes(x.val('-o'), x.raw('-o'))) : toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o')))),
    sfdisk: (x) => (x.has('-l', '-d', '-J', '-n', '-s') ? READ : change('ディスクのパーティションを変える')),
    hdparm: (x) => {
      if (x.has('--security-erase', '--security-erase-enhanced')) return change('ディスクの中のデータをすべて消す');
      if (x.has('-y', '-Y', '-S', '-z', '--security-set-pass', '--security-disable', '--security-unlock', '--security-freeze')) return change('ディスクの設定を変える');
      return ['-B', '-W', '-a', '-A', '-M', '-r'].some((k) => x.raw(k)) ? change('ディスクの設定を変える') : READ;
    },
    growpart: (x) => (x.has('-N') ? READ : change()),
    pigz: packer('圧縮したファイルを作る'),
    lz4: (x) => (x.has('-t') || !x.args.length ? READ : x.has('-c') ? (x.has('--rm') ? change('元のファイルを消す') : READ) : change('ファイルを作る', x.has('--rm') && '元のファイルを消す')),
    unrar: (x) => (/^[xe]$/.test(x.args[0] || '') ? change('展開したファイルを作る') : /^[lvtpi]/.test(x.args[0] || '') ? READ : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる')),
    ar: (x) => (/^-?[a-z]*[tp]/i.test(x.args[0] || '') ? READ : x.args.length && !/^-?[a-z]*[rqdxms]/i.test(x.args[0]) ? maybe(`${C(x.args[0])} はこのツールの辞書にないので、判定できない。${C('ar --help')} などで確かめる必要がある`) : x.args.length ? change('ファイルを作るか、書き換える') : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる')),
    'dpkg-deb': (x) => (x.has('-b') ? change('.deb のファイルを作る') : x.has('-x', '-X', '-e', '-R') ? change('ファイルを取り出す') : READ),

    ...Object.fromEntries(['pvcreate', 'vgcreate', 'vgextend', 'lvcreate', 'lvextend', 'lvremove'].map((n) => [n, (x) => (x.has('-t') ? READ : change())])),
    rename: (x) => (x.has('-n') ? READ : change()),
    ncdu: (x) => (x.has('-o') ? change(writes(x.val('-o'), x.raw('-o'))) : x.has('-r', '-f') ? READ : maybe('画面の中で消す操作をすると、ファイルが消える')),
    iconv: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    nkf: (x) => (x.has('--overwrite', '--in-place') ? change('ファイルを直接書き換える') : READ),
    dos2unix: (x) => (x.has('-i') ? READ : change()),
    xmllint: (x) => toFile(x.has('--output') && writes(x.val('--output'), x.raw('--output'))),
    parallel: (x) => (x.has('--dry-run', '--minversion') ? READ : x.nested ? PASS : maybe('動かすコマンドがすることで決まる')),
    sdiff: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    fd: (x) => (x.has('-x', '-X') ? (x.nested ? PASS : maybe('動かすコマンドがすることで決まる')) : READ),
    '7z': (x) => (/^[lt]$/.test(x.args[0] || '') || !x.args.length ? READ : /^[xe]$/.test(x.args[0]) ? change('展開したファイルを作る') : change('アーカイブを作るか、中身を変える')),
    cpio: (x) => (x.has('-t') || (x.has('-i') && x.has('--only-verify-crc', '--to-stdout')) || (x.has('-o') && !x.has('-F', '-O')) ? READ : change(x.has('-o') ? 'アーカイブのファイルを作るか、書き足す' : 'ファイルを作る')),
    mail: (x) => (x.args.length ? change('メールを送る') : maybe('開いたあとの操作で決まる。開くだけなら、何も変わらない')),
    ftp: () => maybe('つないだあとの操作で決まる。つなぐだけなら、何も変わらない'),
    sshfs: () => change('手元のディレクトリに、離れたマシンの場所をマウントする'),
    compgen: () => READ,
    setpriv: (x) => (x.nested ? PASS : READ),
    gosu: (x) => (x.nested ? PASS : READ),
    sshpass: (x) => (x.nested ? PASS : READ),
    builtin: (x) => (x.nested ? PASS : READ),
    setsid: (x) => (x.nested ? PASS : READ),
    fakeroot: (x) => (x.has('-s') ? change(writes(x.val('-s'), x.raw('-s'))) : x.nested ? PASS : maybe('開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない')),
    chronic: (x) => (x.nested ? PASS : READ),
    eatmydata: (x) => (x.nested ? PASS : READ),
    'xvfb-run': (x) => (x.has('-e') ? change(writes(x.val('-e'), x.raw('-e'))) : x.nested ? PASS : READ),
    'dbus-run-session': (x) => (x.nested ? PASS : READ),
    chroot: (x) => (x.nested ? PASS : maybe('開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない')),
    dhclient: () => change('IP アドレスの割り当てを変える'),
    stty: (x) => (!x.args.length || (x.args.length === 1 && x.args[0] === 'size') ? READ : SHELL),
    script: (x) => change(`${x.args.length ? x.arg(0) : 'ファイル typescript'} に画面の記録を${x.has('-a') ? '書き足す' : '書き込む'}`),
    screen: (x) => (x.has('-ls', '-v') ? READ : x.has('-wipe') ? change('もう動いていない画面の記録を消す') : x.nested ? PASS : x.has('-X') ? (x.args[0] === 'quit' ? change('中で動いているコマンドも終わる') : maybe('送った命令で決まる')) : maybe('開いた画面でする操作で決まる。開くだけなら、何も変わらない')),
    gpg: (x) => {
      if (x.has('-o')) return toFile(writes(x.val('-o'), x.raw('-o')));
      if (x.has('--import', '--gen-key', '--generate-key', '--full-gen-key', '--quick-generate-key', '--recv-keys', '--fetch-keys')) return change('鍵を保存する');
      if (x.has('--delete-keys', '--delete-secret-keys', '--delete-secret-and-public-key')) return change('鍵を消す');
      if (x.has('--edit-key', '--sign-key', '--lsign-key', '--change-passphrase', '--refresh-keys')) return change('鍵を変える');
      if (x.has('--import-ownertrust', '--update-trustdb', '--check-trustdb')) return change('信用の度合いの記録を変える');
      if (x.has('--send-keys')) return change('鍵のサーバーに公開鍵を送る');
      if (x.has('--search-keys')) return maybe('見つけた鍵を選ぶと、取り込む');
      return x.has('-d', '--verify', '-k', '-K', '--export', '--dearmor', '--fingerprint', '--show-keys', '--check-signatures', '--list-packets', '--export-secret-keys', '--export-secret-subkeys', '--export-ssh-key', '--export-ownertrust', '--print-md', '--card-status', '--generate-revocation') || (x.fed || x.piped) && !x.args.length && x.has('--clear-sign', '--enarmor', '--store', '-c', '-e', '-s', '-b') ? READ : x.has('--clear-sign', '--enarmor', '--store') ? change('結果のファイルを作る') : x.has('-c', '-e', '-s', '-b') ? change('結果のファイルを作る') : maybe('ファイルの中身で決まる');
    },
    mysqlbinlog: (x) => toFile(x.has('-r') && writes(x.val('-r'), x.raw('-r'))),
    mysqlcheck: (x) => (x.has('-a', '-o', '-r') ? change('テーブルや統計を作り直す') : READ),
    'aws-emulator': (x) => (x.has('-h', '-v') ? READ : change('サーバーを動かし、キーや設定のファイルを ~/.aws/emulator に作る')),
    'redis-server': (x) => (x.has('-v') ? READ : change('サーバーを動かす')),
    'redis-benchmark': () => change('測るためのキーを書き込む'),
    lsnrctl: (x) => (/^(?:status|services|version|help)$/i.test(x.args[0] || '') ? READ : /^(?:start|stop|reload)$/i.test(x.args[0] || '') ? change('リスナーの動きを変える') : maybe('このあとに打つ命令で決まる')),
    javac: (x) => (x.has('-version') ? READ : change('クラスのファイルを作る')),
    jar: (x) => (x.has('-t') ? READ : change(x.has('-x') ? '取り出したファイルを作る' : 'JAR を作るか、変える')),
    keytool: (x) => (x.has('-list', '-printcert') ? READ : x.has('-exportcert', '-certreq') ? toFile(x.has('-file') && writes(x.val('-file'), x.raw('-file'))) : change('キーストアの中身を変える')),
    gradle: (x) => (x.has('-v', '-m') ? READ : x.args.length && x.args.every((a) => /^(?:.*:)?(?:tasks|projects|properties|help)$/.test(a)) ? maybe('必要なものを取ってくることがある') : x.args.some((a) => /^(?:.*:)?(?:build|clean|assemble|jar|bootJar|test|check)$/.test(a)) ? change('build の中のファイルを作り直す') : maybe('動かす作業（タスク）の中身で決まる。設定ファイルで確かめられる')),
    gcc: (x) => (x.has('--version', '-dumpversion', '-dumpfullversion', '-dumpmachine', '-fsyntax-only') || (x.has('-E', '-M', '-MM') && !x.has('-o')) ? READ : change('できたファイルを書き込む')),
    python3: (x) => (x.has('-V') || x.raw('-m') === 'json.tool' && x.args.filter((/** @type {string} */ a, /** @type {number} */ k) => !/^-./.test(a) && x.args[k - 1] !== '--indent').length < 2 ? READ : x.raw('-m') === 'json.tool' ? change('整えた JSON をファイルに書き込む') : /^(?:venv|ensurepip)$/.test(x.raw('-m') || '') ? change('Python の環境を作る') : maybe('プログラムの中身で決まる。ファイルへの書き込み、通信、ほかのコマンドの実行があれば、変わることがある')),
    perl: (x) => (x.has('-v', '-c') ? READ : x.has('-i') ? change('ファイルを直接書き換える') : maybe('プログラムの中身で決まる。ファイルへの書き込み、通信、ほかのコマンドの実行があれば、変わることがある')),
    php: (x) => (x.has('-l', '-v', '-i', '-m', '--ini', '-w', '-s', '--rf', '--rc', '--re', '--ri') ? READ : maybe('プログラムの中身で決まる。ファイルへの書き込み、通信、ほかのコマンドの実行があれば、変わることがある')),
    yarn: (x) => (x.has('-v') || /^(?:list|why|info|outdated|audit)$/.test(x.args[0] || '') ? READ : /^(?:|install|add|remove|upgrade|init)$/.test(x.args[0] || '') ? change('パッケージを入れ替える') : maybe('package.json の scripts に書いたコマンドで決まる')),
    sshd: (x) => (x.has('-t', '-T', '-G', '-V') ? READ : change('SSH のサーバーを動かす')),
    nginx: (x) => (x.has('-t', '-T', '-v', '-V') ? READ : change(x.has('-s') ? 'nginx の動きを変える' : 'nginx を動かす')),
    apachectl: (x) => (x.has('-t', '-S', '-M', '-v', '-V') || /^(?:configtest|status|fullstatus)$/.test(x.args[0] || '') ? READ : change(x.args[0] === 'start' ? 'Apache を動かす' : 'Apache の動きを変える')),
    sar: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    taskset: (x) => (x.has('-p') ? (x.args.length > 1 ? change('プロセスが使う CPU を変える') : READ) : x.nested ? PASS : maybe('動かすコマンドがすることで決まる')),
    modprobe: (x) => (x.has('-n') ? READ : change('読み込むカーネルモジュールを変える')),
    sysctl: (x) => (x.has('-p', '--system') || x.args.some((a) => /=/.test(a)) ? change('カーネルの設定を変える') : READ),
    logrotate: (x) => (x.has('-d') ? READ : change('ログのファイルを切り替える')),
    chkconfig: (x) => (x.has('--list') || (x.args.length < 2 && !x.has('--add', '--del')) ? READ : change('サービスを自動で起動する設定を変える')),
    arp: (x) => (x.has('-d', '-s') ? change('対応の一覧を変える') : READ),
    nmap: (x) => {
      const key = ['-oN', '-oX', '-oG', '-oA', '--resume'].find((k) => x.has(k));
      return x.has('--script-updatedb') ? change('確認用のスクリプトの一覧を書き直す') : key === '-oA' ? change(`名前が ${x.val(key)} で始まるファイルに書き込む`) : key === '--resume' ? change('結果のファイルに書き足す') : toFile(key && writes(x.val(key), x.raw(key)));
    },
    ethtool: (x) => (x.has('-f', '-E', '-s', '-A', '-C', '-G', '-K', '-L', '-N', '-X', '-r', '--set-eee', '--set-priv-flags', '--set-fec', '--reset') ? change() : x.has('-Q', '-t') ? maybe(x.has('-t') ? '`offline` を付けると、少しの間、通信が切れる' : '後ろに書いた操作で決まる') : READ),
    'nmcli general': (x) => (x.args.length > 1 ? change('ネットワークの設定を変える') : READ),
    'nmcli connection export': (x) => (x.args[1] ? change('設定のファイルを作る') : READ),
    'nmcli networking': (x) => (/^(?:on|off)$/.test(x.args[0] || '') ? change('ネットワークを入れるか切る') : READ),
    'nmcli radio': (x) => (/^(?:on|off)$/.test(x.args[x.args.length - 1] || '') ? change('無線を入れるか切る') : READ),
    'nmcli device wifi': (x) => (/^(?:|list|show)$/.test(x.args[0] || '') ? READ : change('無線の接続を変える')),
    iperf3: (x) => (x.has('-s') && x.has('-F') ? change(`${x.val('-F')} に書き込む`) : READ),
    ...Object.fromEntries(['domain', 'default-route', 'llmnr', 'mdns', 'dnssec', 'dnsovertls'].map((n) => [`resolvectl ${n}`, (x) => (x.args.length > 1 ? change('DNS の設定を変える') : READ)])),
    'resolvectl dns': (x) => (x.args.length > 1 ? change('DNS サーバーの設定を変える') : READ),
    socat: () => maybe('何と何をつなぐかで決まる'),
    ab: (x) => (x.has('-p') ? change('サーバーに POST の要求を送る（相手のデータが変わることがある）') : READ),
    nft: (x) => (x.args[0] === 'list' || x.has('-c') ? READ : change('パケットを通す規則を変える')),
    'ssh-agent': (x) => change(x.has('-k') ? 'ssh-agent を終わらせる' : 'ssh-agent を動かす'),
    visudo: (x) => (x.has('-c') ? READ : maybe('エディターで保存すると、sudo の設定が変わる')),
    gpasswd: () => change('グループの設定を変える'),
    restorecon: (x) => (x.has('-n') ? READ : change()),
    resize2fs: (x) => (x.has('-P') ? READ : change('ファイルシステムの大きさを変える')),
    xfs_growfs: (x) => (x.has('-n') ? READ : change()),
    tune2fs: (x) => (x.has('-l') && !x.has('-L', '-c', '-i', '-m', '-U') ? READ : change('ファイルシステムの設定を変える')),
    mdadm: (x) => (x.has('-D', '-E', '-Q', '--wait-clean', '-F') ? READ : change('RAID の構成を変える')),
    smartctl: (x) => (x.has('-t') ? change('ディスクの検査を始める') : x.has('-s', '-o', '-S') ? change('ディスクの、健康を調べる仕組みの設定を変える') : READ),
    losetup: (x) => (x.has('-a', '-l', '-j') || (!x.args.length && !x.has('-d', '-D', '-c')) ? READ : change('ファイルを機器としてつなげるか、切り離す')),
    partprobe: (x) => (x.has('-d') ? READ : change()),
    cryptsetup: (x) => (/^(?:status|luksDump|isLuks|luksUUID|benchmark)$/.test(x.args[0] || '') ? READ : change('暗号化したディスクの状態を変える')),
    'snap refresh': (x) => (x.has('--list') ? READ : change()),
    'pip install': (x) => (x.has('--dry-run') ? READ : change()),
    'update-alternatives': (x) => (x.has('--display', '--list', '--get-selections', '--query') ? READ : change('使うコマンドの設定を変える')),

    // ---- 標準のコマンドの残り（commands/std.js、commands/ops.js） ----
    ...all(READ, `pr, tsort, ptx, look, col, colrm, sum, base32, basenc, zegrep, zfgrep, bzgrep, bzegrep, bzfgrep, xzgrep, xzegrep, xzfgrep, zstdgrep, bzless, xzless, zstdless, bzdiff, xzdiff, zcmp, zstdcat, zipinfo, zipgrep,
      vdir, dircolors, pathchk, mountpoint, namei, pinky, tabs, scriptreplay, tzselect, zdump, nologin, mkpasswd, lsns, lsipc, lsmem, lslogins, slabtop, tload, pidwait,
      modinfo, udevadm, udevadm info, udevadm monitor, udevadm settle, udevadm test, lshw, lsscsi, systemd-cgls, systemd-detect-virt, systemd-escape, networkctl, networkctl list, networkctl status, networkctl lldp,
      help, caller, times, hostid, lpq, lpstat, lpinfo, mailq, quota, repquota, btrfs, btrfs filesystem, btrfs filesystem show, btrfs filesystem df, btrfs filesystem usage, btrfs subvolume, btrfs subvolume list, btrfs subvolume show,
      btrfs scrub, btrfs scrub status, btrfs balance, btrfs balance status, btrfs device, btrfs device stats, dumpe2fs, filefrag, xfs_info, findfs, pvdisplay, vgdisplay, lvdisplay, lvscan,
      showmount, rpcinfo, testparm, apt-file, apt-file search, apt-file list, aptitude search, aptitude show, aptitude why, debsums, rpm2cpio, repoquery, needs-restarting,
      zypper, zypper search, zypper info, zypper repos, zypper list-updates, zypper what-provides, zypper packages, zypper ps,
      ping6, traceroute6, tracepath6, arping, fping, named-checkconf, iftop, certbot certificates, w3m, lynx, links, xwininfo, xdpyinfo, sensors, wl-paste,
      nm, objdump, readelf, gettext, getsebool, ausearch, aureport, aa-status, fzf, bat, units, ncal, lzcat, ngettext`),
    ...all(SHELL, 'suspend, compopt'),
    ...all(() => change(), `uudecode, link, unlink, mknod, wall, write, talk, addgroup, delgroup, newusers, chfn, pwconv, pwunconv, grpconv, grpunconv, ipcrm, insmod, rmmod, init, systemd-tmpfiles,
      udevadm control, networkctl up, networkctl down, networkctl renew, networkctl reload, networkctl reconfigure, networkctl delete, grub-install, update-grub, update-initramfs, mkinitramfs, dracut,
      lpr, lprm, lp, cancel, cupsenable, cupsdisable, cupsaccept, cupsreject, newaliases, setquota,
      btrfs device scan, btrfs filesystem resize, btrfs filesystem defragment, btrfs subvolume create, btrfs subvolume delete, btrfs subvolume snapshot, btrfs scrub start, btrfs scrub cancel, btrfs balance start, btrfs balance cancel, btrfs device add, btrfs device remove,
      mkfs.vfat, mkfs.btrfs, xfs_fsr, xfs_metadump, xfs_freeze, blkdiscard, mount.cifs, smbpasswd, dpkg-reconfigure, apt-file update, aptitude clean, aptitude autoclean, aptitude hold, aptitude unhold, rpmbuild,
      zypper addrepo, zypper removerepo, zypper clean, zypper refresh, nsupdate, certbot revoke, certbot delete, certbot install, a2ensite, a2dissite, a2enmod, a2dismod, a2enconf, a2disconf, startx, xinit, wl-copy, setsebool, aa-enforce, aa-complain`),
    ed: () => maybe('このあとに打つ命令で決まる'),
    ex: () => maybe('このあとに打つ命令で決まる'),
    emacs: () => maybe('開いたあとの操作で決まる。開くだけなら、何も変わらない'),
    uuencode: READ,
    lzma: (x) => packer(x.has('-d') ? '展開したファイルを作る' : '圧縮したファイルを作る')(x),
    unlzma: packer('展開したファイルを作る'),
    'gpg-agent': () => change('gpg-agent を動かす'),
    ruby: (x) => (x.has('-i') && !x.has('-c') ? change('ファイルを直接書き換える') : x.has('-c') || (x.has('-v') && !x.args.length && !x.has('-e')) ? READ : maybe('プログラムの中身で決まる。ファイルへの書き込み、通信、ほかのコマンドの実行があれば、変わることがある')),
    pacman: (x) => (x.has('-p') || x.has('-Q', '-F') && !x.has('-y') || (x.has('-S') && x.has('-s', '-i') && !x.has('-y')) ? READ : x.has('-S', '-R', '-U', '-F') ? change(x.has('-R') ? 'パッケージを消す' : x.has('-S') && x.has('-c') ? '取ってきたファイルを消す' : 'パッケージや一覧を新しくする') : READ),
    unzstd: packer('展開したファイルを作る', true),
    brotli: (x) => packer(x.has('-d') ? '展開したファイルを作る' : '圧縮したファイルを作る', true)(x),
    unbrotli: packer('展開したファイルを作る', true),
    brcat: READ,
    unlz4: (x) => (x.has('-t') || !x.args.length ? READ : x.has('-c') ? (x.has('--rm') ? change('元のファイルを消す') : READ) : change('展開したファイルを作る', x.has('--rm') && '元のファイルを消す')),
    lz4cat: READ,
    compress: packer('圧縮したファイルを作る'),
    uncompress: packer('展開したファイルを作る'),
    deluser: (x) => change(x.has('--group') ? 'グループを消す' : x.args.length > 1 ? 'ユーザーをグループから外す' : 'ユーザーを消す'),
    adduser: (x) => (x.args.length > 1 ? change('ユーザーをグループに加える') : x.has('--group') ? change(x.has('--system') ? 'ユーザーとグループを作る' : 'グループを作る') : change('ユーザーを作る')),
    chpasswd: () => change('ユーザーのパスワードを変える'),
    lpadmin: (x) => (x.has('-x') ? change('プリンターを消す') : x.has('-v') ? change('プリンターを登録する') : change('プリンターの設定を変える')),
    pax: (x) => (x.has('-r') && x.has('-w') ? change('ファイルやディレクトリをコピーする') : x.has('-r') ? change('取り出したファイルを作る') : x.has('-w') && x.has('-f') ? change(writes(x.val('-f'), x.raw('-f'))) : READ),
    hardlink: (x) => (x.has('-n') ? READ : change('同じ中身のファイルをまとめる')),
    mesg: (x) => (x.args.length ? SHELL : READ),
    hwclock: (x) => (x.has('--test') || !x.has('-s', '-w', '--set', '--adjust') ? READ : change('時計の日時を変える')),
    ntpdate: (x) => (x.has('-q', '-d') ? READ : change('時計の日時を変える')),
    ntpq: (x) => (x.has('-p') ? READ : maybe('このあとに打つ命令で決まる')),
    ntpd: () => change('時計を合わせるサーバーを動かす'),
    chronyd: (x) => (x.has('-Q', '-v') ? READ : change(x.has('-q') ? '時計の日時を変える' : '時計を合わせるサーバーを動かす')),
    chronyc: (x) => (/^(?:tracking|sources|sourcestats|activity|clients|ntpdata|waitsync|serverstats|help)$/.test(x.args[0] || '') ? READ : /^(?:makestep|online|offline|burst|add|delete)$/.test(x.args[0] || '') ? change('時刻合わせの動きを変える') : maybe('このあとに打つ命令で決まる')),
    pwck: (x) => (x.has('-r') ? READ : maybe('おかしい所があると、直すかを聞かれる')),
    grpck: (x) => (x.has('-r') ? READ : maybe('おかしい所があると、直すかを聞かれる')),
    faillog: (x) => (x.has('-r', '-m', '-l') ? change('失敗した回数の記録やルールを変える') : READ),
    faillock: (x) => (x.has('--reset') ? change('失敗した記録を消す') : READ),
    login: () => maybe('ログインしたあとに打つコマンドで決まる'),
    sg: (x) => (x.nested ? PASS : maybe('開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない')),
    // ! のあとは、シェルで動くコマンド（!< と !> と != は、数を比べる命令）
    dc: (x) => ([...x.raws('-e'), x.doc || ''].some((v) => /!(?![<>=])/.test(v)) || x.has('-f') || x.args.length ? maybe('式の中身で決まる。計算だけなら、何も変わらない。! で始まる命令があれば、ほかのコマンドも動く') : READ),
    m4: () => maybe('マクロの中で、ほかのコマンドを動かせる'),
    lpc: (x) => (/^(?:status|help|\?|)$/.test(x.args[0] || '') ? READ : change('プリンターの動きを変える')),
    sudoedit: () => maybe('エディターで保存すると、ファイルが変わる'),
    runuser: (x) => (x.nested ? PASS : maybe('開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない')),
    ...Object.fromEntries(['pkexec', 'doas', 'unshare'].map((n) => [n, (x) => (x.nested ? PASS : n === 'doas' && x.has('-C') ? READ : maybe('開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない'))])),
    bwrap: (x) => (x.nested ? PASS : READ),
    firejail: (x) => (x.has('--shutdown') ? change('サンドボックスを終わらせる') : x.has('--list', '--tree', '--top', '--netstats') ? READ : x.nested ? PASS : maybe('開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない')),
    batch: () => change('動かすコマンドを予約する'),
    'mount.nfs': (x) => (x.has('-f') ? READ : change()),
    'ssh-copy-id': (x) => (x.has('-n') ? READ : change()),
    anacron: (x) => (x.has('-T') ? READ : maybe('動かす作業（タスク）の中身で決まる。設定ファイルで確かめられる')),
    chrt: (x) => (x.has('-m') || (x.has('-p') && x.args.length < 2) ? READ : x.has('-p') ? change('プロセスの優先度を変える') : x.nested ? PASS : maybe('動かすコマンドがすることで決まる')),
    prlimit: (x) => (x.has('-p') && ['-n', '-u', '-c', '-l', '-s', '-v', '-f', '-t'].some((k) => x.raw(k)) ? change('使える量の上限を変える') : x.nested ? PASS : READ),
    depmod: (x) => (x.has('-n') ? READ : change('モジュールの一覧を作り直す')),
    'udevadm trigger': (x) => (x.has('-n') ? READ : change()),
    'update-rc.d': () => change('サービスを自動で起動する設定を変える'),
    'systemd-cat': (x) => (x.nested ? PASS : change('ログに記録する')),
    'systemd-inhibit': (x) => (x.nested ? PASS : READ),
    'grub-mkconfig': (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    ldconfig: (x) => (x.has('-p') ? READ : change()),
    localedef: (x) => (x.has('--list-archive') ? READ : change('ロケールを作るか、消す')),
    fc: (x) => (x.has('-l') ? READ : maybe('実行し直すコマンドがすることで決まる')),
    runcon: (x) => (x.nested ? PASS : READ),
    lpoptions: (x) => (x.has('-o', '-r', '-d', '-x') ? change('印刷の設定を変える') : READ),
    postfix: (x) => (/^(?:check|status)$/.test(x.args[0] || '') ? READ : change('Postfix の動きを変える')),
    postconf: (x) => (x.has('-e') || x.args.some((a) => /=/.test(a)) ? change('Postfix の設定を変える') : READ),
    postmap: (x) => (x.has('-q', '-s') ? READ : change()),
    exim: (x) => (x.has('-bp', '-bpc', '-bt', '-Mvh', '-Mvb', '-bV') ? READ : change(x.has('-Mrm') ? '待っているメールを消す' : 'メールを送る')),
    edquota: () => maybe('エディターで保存すると、上限が変わる'),
    quotaon: (x) => (x.has('-p') ? READ : change()),
    quotaoff: (x) => (x.has('-p') ? READ : change()),
    quotacheck: () => change('使用量の記録を作り直す'),
    mke2fs: (x) => (x.has('-n') ? READ : change('ディスクの中のデータを消す')),
    'btrfs check': (x) => (x.has('--repair') ? change('ファイルシステムを直す') : READ),
    debugfs: (x) => (x.has('-w') ? maybe('このあとに打つ命令で決まる') : READ),
    e2label: (x) => (x.args.length > 1 ? change('ラベルを変える') : READ),
    xfs_repair: (x) => (x.has('-n') ? READ : change()),
    xfs_admin: (x) => (x.has('-L', '-U') ? change('ラベルや番号を変える') : READ),
    xfs_db: (x) => (x.has('-x') && !x.has('-r') ? maybe('このあとに打つ命令で決まる') : READ),
    fstrim: (x) => (x.has('-n') ? READ : change()),
    blockdev: (x) => (x.has('--setro', '--setrw', '--setra', '--rereadpt') ? change('ディスクの設定を変える') : READ),
    swaplabel: (x) => (x.has('-L', '-U') ? change('ラベルや番号を変える') : READ),
    zramctl: (x) => (x.has('-f', '-s', '-r') ? change('メモリの中のディスクを作るか、変える') : READ),
    cfdisk: (x) => (x.has('-r') ? READ : maybe('開いた画面で書き込む操作をすると、ディスクのパーティションが変わる')),
    gdisk: (x) => (x.has('-l') ? READ : maybe('開いた画面で書き込む操作をすると、ディスクのパーティションが変わる')),
    sgdisk: (x) => (x.has('-n', '-d', '-t', '-c', '-Z', '-z', '-o', '-l', '-R', '-G', '-N') ? change('ディスクのパーティションを変える') : toFile(x.has('-b') && writes(x.val('-b'), x.raw('-b')))),
    eject: (x) => (x.has('-n') ? READ : change(x.has('-t') ? 'トレイを閉じる' : x.has('-i') && '取り出しボタンの設定を変える')),
    genisoimage: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    pvscan: (x) => (x.has('--cache') ? change('見つけたディスクを記録する') : READ),
    vgscan: (x) => (x.has('--mknodes') ? change('機器のファイルを作る') : READ),
    ...Object.fromEntries(['lvreduce', 'lvresize', 'lvrename', 'vgrename', 'lvchange', 'vgchange', 'vgreduce', 'vgremove', 'pvremove', 'pvresize', 'pvmove'].map((n) => [n, (x) => (x.has('-t') ? READ : change())])),
    dmsetup: (x) => (/^(?:ls|info|table|status|deps|targets|version)$/.test(x.args[0] || '') ? READ : change('仮のディスクを変える')),
    exportfs: (x) => (x.has('-s') || !(x.args.length || x.has('-a', '-r', '-u', '-o', '-f')) ? READ : change('共有するディレクトリを変える')),
    smbclient: (x) => (x.has('-L') ? READ : maybe('つないだあとの操作で決まる。つなぐだけなら、何も変わらない')),
    'dpkg-divert': (x) => (x.has('--list', '--test', '--listpackage', '--truename') ? READ : change()),
    aptitude: (x) => (x.has('-s') ? READ : maybe('開いた画面でする操作で決まる。開くだけなら、何も変わらない')),
    ...Object.fromEntries(['install', 'remove', 'purge', 'update', 'safe-upgrade', 'full-upgrade'].map((n) => [`aptitude ${n}`, (x) => (x.has('-s') ? READ : change())])),
    yumdownloader: (x) => (x.has('--url') ? READ : change()),
    'yum-config-manager': (x) => (x.has('--enable', '--disable', '--add-repo', '--save', '--setopt') ? change('パッケージを取ってくる場所の設定を変える') : READ),
    ...Object.fromEntries(['install', 'remove', 'update', 'dist-upgrade', 'patch'].map((n) => [`zypper ${n}`, (x) => (x.has('-D') ? READ : change())])),
    ifup: (x) => (x.has('-n') ? READ : change()),
    ifdown: (x) => (x.has('-n') ? READ : change()),
    nmtui: () => maybe('開いた画面でする操作で決まる。開くだけなら、何も変わらない'),
    tc: (x) => (x.has('-b') ? batch(x) : /^(?:|show|list|ls|get)$/.test(x.args[1] || '') ? READ : change('通信の速さや順番のルールを変える')),
    bridge: (x) => (x.has('-b') ? batch(x) : /^(?:|show|list|ls|get)$/.test(x.args[1] || '') || x.args[0] === 'monitor' ? READ : change('ブリッジの設定を変える')),
    brctl: (x) => (/^show/.test(x.args[0] || '') ? READ : change('ブリッジの設定を変える')),
    'named-checkzone': (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    rndc: (x) => (/^(?:status|zonestatus)$/.test(x.args[0] || '') ? READ : change('DNS サーバーの動きを変える')),
    tshark: (x) => toFile(x.has('-w') && writes(x.val('-w'), x.raw('-w'))),
    certbot: (x) => (x.has('--dry-run') ? READ : change('証明書を取って、サーバーの設定を変える')),
    'certbot certonly': (x) => (x.has('--dry-run') ? READ : change('証明書のファイルを作る')),
    'certbot renew': (x) => (x.has('--dry-run') ? READ : change('証明書のファイルを新しくする')),
    xhost: (x) => (x.args.length ? change('画面を使ってよい相手を変える') : READ),
    xauth: (x) => (/^(?:list|nlist|info|extract|nextract|)$/.test(x.args[0] || '') ? (x.args[0] ? READ : maybe('このあとに打つ命令で決まる')) : change('画面を使うための鍵を変える')),
    xrandr: (x) => (x.has('--output', '--auto', '--mode', '--rotate', '-s', '-o') ? change('画面の設定を変える') : READ),
    xset: (x) => (x.args[0] === 'q' || x.has('-q') ? READ : change('画面やキーの設定を変える')),
    xclip: (x) => (x.has('-o') ? READ : change('クリップボードの中身を置き換える')),
    xsel: (x) => (x.has('-i', '-c', '-a') || !x.has('-o') && (x.piped || x.fed) ? change('クリップボードの中身を変える') : READ),
    'xdg-open': () => maybe('開くアプリがすることで決まる'),
    ctags: (x) => (x.has('-x') || NOWHERE.test(x.raw('-f') || '') ? READ : change(writes(x.has('-f') ? x.val('-f') : 'ファイル tags', x.raw('-f') || 'tags'))),
    flex: (x) => (x.has('-t') ? READ : change('プログラムのファイルを作る')),
    bison: () => change('プログラムのファイルを作る'),
    strip: (x) => change(x.has('-o') ? writes(x.val('-o'), x.raw('-o')) : 'ファイルを直接書き換える'),
    ltrace: (x) => (x.has('-o') ? change(writes(x.val('-o'), x.raw('-o'))) : x.nested ? PASS : READ),
    gdb: () => maybe('動かすプログラムと、このあとに打つ命令で決まる'),
    cmake: (x) => change(x.has('--install') ? 'できたものを、使う場所に入れる' : x.has('--build') ? 'プログラムを作る' : 'プログラムを作る手順のファイルを作る'),
    msgfmt: (x) => (NOWHERE.test(x.raw('-o') || '') ? READ : change(writes(x.has('-o') ? x.val('-o') : 'messages.mo', x.raw('-o') || 'messages.mo'))),
    xgettext: (x) => (NOWHERE.test(x.raw('-o') || '') ? READ : change('訳の一覧のファイルを作る')),
    virsh: (x) => (x.args[0] === 'numatune' ? (x.has('--mode', '--nodeset') ? change() : READ) : x.has('-r') || /^(?:list|dominfo|domstate|dumpxml|domiflist|domblklist|domifaddr|nodeinfo|version|\w+-(?:list|info|dumpxml))$/.test(x.args[0] || '') ? READ : !x.args.length || x.args[0] === 'console' ? maybe('このあとに打つ命令で決まる') : change('仮想マシンの状態や設定を変える')),
    semanage: () => maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる'),
    ...Object.fromEntries(['port', 'fcontext', 'boolean', 'login', 'user', 'permissive'].map((n) => [`semanage ${n}`, (x) => (x.has('-l') || !(x.args.length || x.has('-D')) ? READ : change('SELinux のポリシーを変える'))])),
    auditctl: (x) => (x.has('-l', '-s') ? READ : change('監査のルールを変える')),
    audit2allow: (x) => (x.has('-M') ? change('ルールのファイルを作る') : READ),
    'fail2ban-client': (x) => (x.has('-t') || /^(?:status|ping|get|version)$/.test(x.args[0] || '') ? READ : change('締め出しの動きを変える')),
    entr: (x) => (x.nested ? PASS : maybe('動かすコマンドがすることで決まる')),

    // ---- ファイル ----
    tree: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    mktemp: (x) => (x.has('-u') ? READ : change(x.has('-d') ? 'ほかと重ならない名前の、一時ディレクトリを作る' : '')),
    // -exec の中のコマンドはそれぞれで調べる
    find: (x) => (x.has('-delete') ? change('見つけたものを消す') : toFile(['-fprint', '-fprint0', '-fprintf', '-fls'].map((k) => x.has(k) && writes(x.val(k), x.raw(k))).filter(Boolean).join('。'))),
    bsdtar: (x) => RULES.tar(x),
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
    zip: (x) => ((x.args[0] === '-' && !x.has('-m')) || (x.has('-T') && x.args.length === 1 && !x.has('-m', '-F', '-FF', '-r')) || x.has('-sf') ? READ : change(`${x.args.length ? root.CommandDict.zipName(x.arg(0)) : 'zip のファイル'} を${x.has('-d') ? '変える' : '作るか、中身を加える'}`, x.has('-m') && '元のファイルを消す')),
    unzip: (x) => (x.has('-l', '-t', '-p', '-c', '-z', '-Z') || (x.has('-v') && !x.has('-d')) ? READ : change('取り出したファイルを作る')),

    // 権限も写すときは、/dev/null の権限が変わる
    cp: (x) => (x.args.length > 1 && NOWHERE.test(x.args[x.args.length - 1]) && x.args[x.args.length - 1] !== '-' && !x.has('-a', '-p', '--preserve', '-l', '-s', '-b', '--backup', '-S', '-t', '--remove-destination') ? READ : change()),

    // ---- 文字の加工 ----
    sed: (x) => {
      if (x.has('-i')) return change('ファイルを直接書き換える');
      const code = [...x.raws('-e'), x.word('編集の内容')].filter((v) => v !== undefined).join('\n');
      // "s|__TAG__|$TAG|g" のように、置き換える文字にだけ変数が入っているものは、出力を変えるだけ
      const plain = x.texts('-e', '編集の内容').every((t) => /^"s([^\w\s\\"$])(?:(?!\1)[^\n])*\1(?:(?!\1)[^\n])*\1[gIip\d]*"$/.test(t) || !/[$`]/.test(t));
      if (x.has('-f') || (x.loose('-e', '編集の内容') && !plain)) return maybe('編集の中身で決まる');
      if (plain && x.loose('-e', '編集の内容')) return READ;
      return sedEffect(code);
    },
    awk: (x) => {
      if (x.has('-i') && x.raw('-i') === 'inplace') return change('ファイルを書き換える');
      const code = x.word('プログラム') || '';
      // 文字列と正規表現の中は見ない。比べる > と書き込む > を見分けるため、print のあとだけを調べる
      if (x.has('-f') || x.loose('プログラム')) return maybe('プログラムの中身で決まる。ファイルへの書き込み、通信、ほかのコマンドの実行があれば、変わることがある');
      // 文字列、正規表現、( ) の中の > は、書き込む印ではない
      let bare = code.replace(/"(?:\\[\s\S]|[^"\\])*"|((?:^|[(,~!&|{;=]|\b(?:printf?|return|in)\b)\s*)\/(?:\\.|[^/\\\n])+\//g, (all, before) => (before !== undefined ? `${before}0` : /^"\/dev\/(?:std(?:out|err)|null|tty)"$/.test(all) ? '"-"' : '""')).replace(/>>?\s*"-"/g, '');
      if (/\bsystem\s*\(|\|\s*(?:"|getline|&)|"\s*\|\s*getline/.test(bare)) return maybe('プログラムの中で、別のコマンドを動かす');
      for (let was = ''; was !== bare;) { was = bare; bare = bare.replace(/\([^()]*\)/g, ' 0 '); }
      if (/\bprintf?\b[^;}\n]*[^|]\|[^|]/.test(bare)) return maybe('プログラムの中で、別のコマンドを動かす');
      return /\bprintf?\b[^;}\n]*>/.test(bare) ? change('プログラムの中で、ファイルに書き込む') : READ;
    },
    split: (x) => (x.has('--filter') ? PASS : change()),
    sort: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    uniq: (x) => toFile(x.args.length > 1 && writes(x.arg(1), x.args[1])),
    shuf: (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    // >(コマンド) に渡すときは、中のコマンドで決まる
    tee: (x) => toFile(x.args.filter((a) => !NOWHERE.test(a) && !/^>\(/.test(a)).length && `${x.words(x.args.filter((a) => !NOWHERE.test(a) && !/^>\(/.test(a)))} ${x.has('-a') ? 'に書き足す' : 'に書き込む'}`),
    xargs: (x) => (x.nested ? PASS : READ),
    shutdown: (x) => (x.has('-k') ? change('ログインしている人に、文を送る') : change(x.has('-c') ? '予定していた電源オフや再起動を取り消す' : x.has('-r') ? 'マシンを再起動する' : x.has('-H') ? 'マシンを止める' : 'マシンの電源を切る')),
    touch: change(),
    // -o は、パイプなどで受け取ったときだけ働く
    less: (x) => toFile(!x.args.length && (x.piped || x.fed) && (x.has('-o') ? writes(x.val('-o'), x.raw('-o')) : x.has('-O') && writes(x.val('-O'), x.raw('-O')))),
    nstat: (x) => (x.has('-n', '-r') ? change('統計の差を出すための記録を新しくする') : READ),
    time: (x) => (x.has('-o') ? change(x.has('-a') ? `${x.val('-o')} に書き足す` : writes(x.val('-o'), x.raw('-o'))) : PASS),
    patch: (x) => (x.has('--dry-run') ? READ : change('ファイルを書き換える')),
    xxd: (x) => toFile(x.args.length > 1 && writes(x.arg(1), x.args[1])),

    // ---- プロセスとサービス ----
    kill: (x) => (x.has('-l', '-L') || x.signal === '0' || x.raw('-s') === '0' || x.raw('-n') === '0' ? READ : change()),
    pkill: (x) => (x.signal === '0' || x.raw('--signal') === '0' ? READ : change()),
    killall: (x) => (x.signal === '0' || x.raw('-s') === '0' ? READ : change()),
    nohup: (x) => (x.redirected || x.next ? PASS : change('端末から動かすと、nohup.out に書き足す')),
    nice: (x) => (x.nested ? PASS : READ),
    ionice: (x) => (!x.nested && !x.has('-c', '-n', '-p', '-t') ? READ : x.has('-p') ? (x.has('-c', '-n') ? change('動いているプロセスの優先度を変える') : READ) : PASS),
    timeout: PASS,
    watch: PASS,
    fuser: (x) => (x.has('-k') ? change('使っているプロセスを終わらせる') : READ),
    journalctl: (x) => (x.has('--vacuum-size', '--vacuum-time', '--vacuum-files') ? change('古いログを消す') : x.has('--rotate') ? change('ログのファイルを新しいものに切り替える') : x.has('--flush', '--sync', '--relinquish-var', '--smart-relinquish-var') ? change('ログを書き込む場所か、ディスクの中身を変える') : x.has('--setup-keys') ? change('鍵を作る') : x.has('--update-catalog') ? change('メッセージの説明の一覧を作り直す') : toFile(x.has('--cursor-file') && writes(x.val('--cursor-file'), x.raw('--cursor-file')))),
    service: (x) => (x.args[1] === 'status' || x.has('--status-all') ? READ : x.args.length > 1 ? change(`サービス ${x.arg(0)} を操作する`) : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる')),
    crontab: (x) => (x.has('-l') ? READ : change(x.has('-r') ? 'cron の予定をすべて消す' : 'cron の予定を変える')),
    at: (x) => (x.has('-l', '-c') ? READ : change(x.has('-d') ? '予定を消す' : '予定を入れる')),
    dmesg: (x) => (x.has('-C', '-c') ? change('カーネルのメッセージを消す') : x.has('-n', '-D', '-E') ? change('画面に出すメッセージの設定を変える') : READ),

    // ---- ユーザーとディスク ----
    sudo: (x) => (x.has('-e') ? change('ファイルを編集する') : x.has('-l') ? READ : x.nested ? PASS : x.has('-k', '-K', '-v') ? SHELL : !x.has('-s', '-i') ? PASS : maybe('開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない')),
    su: (x) => (x.nested ? PASS : maybe('切り替えたあとに打つコマンドで決まる。切り替えるだけなら、何も変わらない')),
    passwd: (x) => (x.has('-S') ? READ : change('パスワードの設定を変える')),
    chage: (x) => (x.has('-l') ? READ : change()),
    mount: (x) => (x.has('-f') || (!x.args.length && !x.has('-a', '-L', '-U', '--source', '--target')) ? READ : change('ディスクなどをディレクトリにマウントする')),
    fdisk: (x) => (x.has('-l', '-x') ? READ : maybe('対話でする操作による（w で書き込むと、変わる）')),
    mkfs: () => change('ディスクの中のデータを消して、作り直す'),
    'mkfs.ext4': (x) => (x.has('-n') ? READ : change('ディスクの中のデータを消して、作り直す')),
    'mkfs.ext3': (x) => (x.has('-n') ? READ : change('ディスクの中のデータを消して、作り直す')),
    'mkfs.xfs': (x) => (x.has('-N') ? READ : change('ディスクの中のデータを消して、作り直す')),
    swapon: (x) => (x.has('-s', '--show') || (!x.args.length && !x.has('-a')) ? READ : change('スワップを使い始める')),
    dd: (x) => toFile(x.has('of') && writes(x.val('of'), x.raw('of'))),
    fsck: (x) => (x.has('-N', '-n') ? READ : change('誤りがあれば、ファイルシステムを直す')),
    parted: (x) => { const op = x.args.slice(1).find((a) => /^(?:rm|mk|resize|set|name|toggle|type|disk_)/.test(a)); return op ? change('パーティションの情報を変える') : x.has('-l') || (x.args.length > 1 && x.args.slice(1).some((a) => /^(?:p|print|help|align-check|version)$/.test(a))) ? READ : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる'); },
    wipefs: (x) => (x.has('-n') || !x.has('-a', '-o') ? READ : change('ファイルシステムなどの署名（種類を見分ける情報）を消す')),

    // ---- パッケージ ----
    apt: () => maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる'),
    'apt-get': () => maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる'),
    'apt-mark': () => maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる'),
    ...all(READ, 'apt-mark showhold, apt-mark showauto, apt-mark showmanual'),
    ...Object.fromEntries(['hold', 'unhold', 'auto', 'manual'].map((n) => [`apt-mark ${n}`, () => change('パッケージの記録（自動で入れたか、版を固定するか）を変える')])),
    ...Object.fromEntries(['update', 'upgrade', 'install', 'remove', 'purge', 'autoremove', 'clean', 'autoclean', 'download', 'full-upgrade', 'dist-upgrade', 'source', 'build-dep', 'edit-sources']
      .flatMap((n) => [`apt ${n}`, `apt-get ${n}`].map((k) => [k, (x) => (x.has('-s', '--print-uris') ? READ : change())]))),
    dpkg: (x) => (x.has('--dry-run') ? READ : x.has('-b', '-e', '-X') ? change(x.has('-b') ? '.deb のファイルを作る' : 'ファイルを取り出す') : x.has('-A', '--clear-avail', '--clear-selections', '--forget-old-unavail', '--remove-architecture') ? change('パッケージの記録や印を変える') : x.has('--fsys-tarfile', '-f', '-p', '--yet-to-unpack', '--force-help') ? READ : x.has('--unpack', '--triggers-only', '--add-architecture', '--set-selections') ? change('パッケージの状態を変える') : x.has('-i', '-r', '-P', '-x', '--configure') ? change(x.has('-i') ? 'パッケージを入れる' : x.has('-x') ? 'ファイルを取り出す' : x.has('--configure') ? 'パッケージの設定を終える' : 'パッケージを消す') : x.has('-l', '-L', '-S', '-s', '-c', '-I', '--get-selections', '-V', '-C', '--print-architecture', '--print-foreign-architectures', '--compare-versions', '--validate-version') ? READ : maybe('することを決めるオプションがない')),
    ...Object.fromEntries(['dnf', 'yum'].flatMap((d) => [
      [d, () => maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる')],
      ...['search', 'info', 'list', 'provides', 'check-update', 'repolist', 'repoquery', 'grouplist', 'groupinfo'].map((n) => [`${d} ${n}`, READ]),
      ...['install', 'update', 'remove', 'clean', 'makecache', 'autoremove', 'reinstall', 'downgrade', 'groupinstall', 'groupremove', 'groupupdate'].map((n) => [`${d} ${n}`, (x) => (x.has('--assumeno') ? READ : change())]),
      [`${d} history`, (x) => (/^(?:undo|redo|rollback|store|replay)$/.test(x.args[0] || '') ? change('前の操作を取り消すか、やり直す') : READ)],
      [`${d} group`, (x) => (/^(?:list|info|summary)$/.test(x.args[0] || 'summary') ? READ : change('グループのパッケージを変える'))],
      [`${d} module`, (x) => (/^(?:list|info|provides|repoquery)$/.test(x.args[0] || '') ? READ : x.args.length ? change('モジュールの設定やパッケージを変える') : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる'))],
    ])),
    rpm: (x) => (x.has('-q', '-V', '-K', '--test', '-E', '--showrc') ? READ : x.has('-i', '-U', '-F', '-e', '--import') ? change(x.has('-e') ? 'パッケージを消す' : x.has('--import') ? '署名を確かめる鍵を登録する' : 'パッケージを入れる') : maybe('することを決めるオプションがない')),

    // ---- ネットワーク ----
    curl: (x) => {
      const m = (x.raw('-X') || '').toUpperCase();
      const body = x.has('-d', '--data-raw', '--data-binary', '--data-urlencode', '--json', '-F', '-T') && !x.has('-G');
      const list = [];
      if (body || (m && !/^(?:GET|HEAD|OPTIONS)$/.test(m))) list.push(`サーバーに ${C(m || (x.has('-T') ? 'PUT' : 'POST'))} の要求を送る（相手のデータが変わることがある）`);
      const { used, urls, all } = root.CommandDict.get('curl').saves(x, x.raws('-o'));
      list.push(...new Set([...used, ...(all && urls > used.length ? [null] : [])].map((/** @type {string | null} */ v) => (v === null ? '取ってきたものをファイルに保存する' : writes(C(v), v)))));
      for (const o of ['-c', '-D', '--trace', '--trace-ascii', '--stderr', '--libcurl', '--etag-save', '--hsts', '--alt-svc']) if (x.has(o) && x.raw(o)) list.push(writes(x.val(o), x.raw(o)));
      if (x.has('-Q')) list.push('サーバーに命令を送る');
      if (list.some(Boolean)) return change(...list);
      return x.has('-K') ? maybe('設定ファイルの中身で決まる') : READ;
    },
    wget: (x) => {
      const m = (x.raw('--method') || '').toUpperCase();
      const post = (x.has('--post-data', '--post-file', '--body-data', '--body-file') || (m && !/^(?:GET|HEAD|OPTIONS)$/.test(m))) && 'サーバーにデータを送る';
      const logs = [x.order('-o', '-a').pop() || '', '--save-cookies', '--rejected-log', '--warc-file'].filter((o) => x.has(o) && x.raw(o)).map((o) => writes(x.val(o), x.raw(o))).filter(Boolean);
      if (x.has('--spider') || (x.has('-O') && NOWHERE.test(x.raw('-O')))) return post || logs.length ? change(post, ...logs) : READ;
      return change(x.has('--delete-after') ? '取ってきたものをファイルに保存して、あとで消す' : '取ってきたものをファイルに保存する', post, ...logs);
    },
    ssh: (x) => (x.has('-G', '-Q') || x.has('-O') && x.raw('-O') === 'check' ? READ : x.has('-O') ? change('使い回している接続を変える') : x.nested ? PASS : x.has('-N') ? READ : maybe(x.fed || x.piped ? 'つないだ先で実行するコマンドで決まる' : 'つないだ先で打つコマンドで決まる。つなぐだけなら、何も変わらない')),
    sftp: () => maybe('つないだ先で打つコマンドで決まる。つなぐだけなら、何も変わらない'),
    'ssh-keygen': (x) => (x.has('-l', '-F', '-y') ? READ : change(x.has('-R') ? 'known_hosts から消す' : x.has('-p') ? '鍵のパスフレーズを変える' : '鍵のファイルを作る')),
    'ssh-add': (x) => (x.has('-l', '-L') ? READ : change('認証エージェントの登録を変える')),
    rsync: (x) => (x.has('-n') ? READ : change('コピー先のファイルを作るか、置き換える', x.has('--delete', '--delete-after', '--delete-excluded') && 'コピー元にないファイルをコピー先から消す', x.has('--remove-source-files') && '元のファイルを消す')),
    ip: (x) => (x.has('-b') ? batch(x) : READ),
    'ip address': ipSub('address'), 'ip link': ipSub('link'), 'ip route': ipSub('route'), 'ip neighbour': ipSub('neighbour'), 'ip rule': ipSub('rule'),
    ...Object.fromEntries(['maddress', 'tunnel', 'tuntap', 'nexthop', 'mroute', 'mrule', 'addrlabel', 'token', 'ntable', 'tcp_metrics', 'netconf', 'stats', 'fou', 'ila'].map((n) => [`ip ${n}`, ipSub(n)])),
    'ip macsec': (x) => (/^offload$/.test(ipOp(x, 'macsec')) || !/^(?:show|)$/.test(ipOp(x, 'macsec') || '') ? change('ネットワークの設定を変える') : READ),
    'ip xfrm': READ, 'ip l2tp': READ, 'ip mptcp': READ,
    'ip vrf': (x) => (ipOp(x, 'vrf') === 'exec' ? (x.nested ? PASS : maybe('中で動かすコマンドがすることで決まる')) : READ),
    'ip sr': (x) => (x.args.some((a) => /^(?:add|del|set|flush)/.test(a)) ? change('ネットワークの設定を変える') : READ), 'ip ioam': (x) => (x.args.some((a) => /^(?:add|del|set|flush)/.test(a)) ? change('ネットワークの設定を変える') : READ),
    'ip netns': (x) => (ipOp(x, 'netns') === 'exec' ? (x.nested ? PASS : maybe('中で動かすコマンドがすることで決まる')) : ipSub('netns')(x)),
    ss: (x) => (x.has('-K') ? change('合った接続を切る') : READ),
    ifconfig: (x) => (x.args.length > 1 ? change('ネットワークの設定を変える') : READ),
    nc: (x) => (x.has('-z') ? READ : maybe('やり取りする中身で決まる')),
    ncat: (x) => { const out = [writes(x.val('-o'), x.raw('-o')), writes(x.val('-x'), x.raw('-x'))].filter(Boolean); return out.length ? change(...out) : x.has('-z') ? READ : maybe('やり取りする中身で決まる'); },
    telnet: () => maybe('つないだ先で打つコマンドで決まる。つなぐだけなら、何も変わらない'),
    tcpdump: (x) => toFile(x.has('-w') && writes(x.val('-w'), x.raw('-w'))),
    hostname: (x) => (x.args.length ? change('マシンの名前を変える') : READ),
    hostnamectl: (x) => (/^(?:status|)$/.test(x.args[0] || '') || (x.args[0] === 'hostname' && x.args.length === 1) ? READ : change('マシンの名前などを変える')),
    ufw: (x) => (x.has('--dry-run') || /^(?:status|show|version)$/.test(x.args[0] || '') || (x.args[0] === 'app' && /^(?:list|info)$/.test(x.args[1] || '')) ? READ : x.args.length ? change('ファイアウォールの設定を変える') : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる')),
    'firewall-cmd': (x) => (x.names.some((n) => /^--(?:add|remove|reload|complete-reload|reset|set|new|delete|change|load|runtime-to-permanent|panic|lockdown-o)/.test(n)) ? change('ファイアウォールの設定を変える') : x.names.some((n) => /^--(?:list|get|state|query|info|path|check-config)/.test(n)) ? READ : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる')),
    ...Object.fromEntries(['iptables', 'ip6tables'].map((n) => [n, (x) => (x.has('-L', '-S') && !x.has('-Z') ? READ : x.has('-A', '-I', '-D', '-F', '-P', '-N', '-X', '-Z') ? change('ファイアウォールの設定を変える') : maybe('操作の種類で決まる。一覧や表示なら見るだけ、追加、変更、削除なら変わる'))])),

    // ---- 開発 ----
    'git hash-object': (x) => (x.has('-w') ? change('ファイルの中身を Git に保存する') : READ),
    'git update-index': () => change('ステージの記録（インデックス）を変える'),
    'git symbolic-ref': (x) => (x.args.length > 1 || x.has('-d') ? change('名前が指す先を変える') : READ),
    'docker buildx bake': (x) => (x.has('--print') ? READ : change('イメージを作る')),
    'git branch': (x) => (x.has('-d', '-D', '-m', '-M', '-c', '-C', '-u', '-f', '--unset-upstream', '--edit-description') ? change(x.has('-d', '-D') ? 'ブランチを消す' : x.has('-c', '-C') ? 'ブランチをコピーする' : 'ブランチを変える') : x.args.length && !x.has('-l', '-a', '-r', '--merged', '--no-merged', '--contains', '--no-contains', '--points-at', '--show-current') ? change('ブランチを作る') : READ),
    'git tag': (x) => (x.has('-d') ? change('タグを消す') : x.has('-f', '-a', '-m', '-s', '-u', '-F') || (x.args.length && !x.has('-l', '-n', '-v', '--contains', '--no-contains', '--merged', '--no-merged', '--points-at')) ? change('タグを付ける') : READ),
    'git config': (x) => (x.has('--get', '--get-all', '--get-regexp', '--get-urlmatch', '-l') || /^(?:list|get)$/.test(x.args[0] || '') ? READ : x.has('--unset', '--unset-all', '--add', '--replace-all', '--rename-section', '--remove-section', '-e') || x.args.length > 1 || /^edit$/.test(x.args[0] || '') ? change('設定を変える') : READ),
    'git reflog': (x) => (/^(?:expire|delete)$/.test(x.args[0] || '') ? change('記録を消す') : READ),
    'git submodule': (x) => (/^(?:status|summary|)$/.test(x.args[0] || '') ? READ : x.args[0] === 'foreach' ? maybe('中で動かすコマンドがすることで決まる') : change('サブモジュールを変える')),
    ...all(READ, 'git worktree, git worktree list'),
    'git worktree add': () => change('作業する場所を作る'),
    'git worktree remove': () => change('作業する場所を消す'),
    'git worktree prune': (x) => (x.has('-n') ? READ : change()),
    ...Object.fromEntries('start good bad old new skip run replay next'.split(' ').map((s) => [`git bisect ${s}`, () => change('調べるコミットに切り替える')])),
    'git bisect reset': () => change('元のブランチに切り替える'),
    'git archive': (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    'docker exec': (x) => (x.nested ? PASS : maybe('中で動かすコマンドがすることで決まる')),
    'docker container exec': (x) => (x.nested ? PASS : maybe('中で動かすコマンドがすることで決まる')),
    'docker compose exec': (x) => (x.nested ? PASS : maybe('中で動かすコマンドがすることで決まる')),
    'docker attach': () => maybe('つないだあとの操作で決まる。つなぐだけなら、何も変わらない'),
    'docker cp': (x) => (x.args[1] === '-' ? READ : change()),
    'docker save': (x) => toFile(x.has('-o') && writes(x.val('-o'), x.raw('-o'))),
    'openssl s_server': () => change('サーバーを動かす'),
    'openssl rehash': () => change(),
    'openssl ca': () => change('証明書を出すか、記録を変える'),
    ...Object.fromEntries(['enc', 'dgst', 'pkcs12', 'rsa', 'genpkey', 'ecparam', 'pkcs8', 'crl', 'dhparam'].map((n) => [`openssl ${n}`, (x) => toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out')))])),
    'openssl x509': (x) => toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out'))),
    'openssl req': (x) => (x.has('-newkey', '-keyout') ? change('秘密鍵のファイルを作る', x.has('-out') && writes(x.val('-out'), x.raw('-out'))) : toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out')))),
    'openssl rand': (x) => toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out'))),
    'openssl genrsa': (x) => toFile(x.has('-out') && writes(x.val('-out'), x.raw('-out'))),
    make: (x) => (x.has('-n') ? READ : maybe(`Makefile に書いた手順で決まる。${C('make -n')} で、実行せずに手順を見られる`)),
    strace: (x) => (x.has('-o') ? change(writes(x.val('-o'), x.raw('-o'))) : x.nested ? PASS : READ),
    mysql: (x) => {
      if (x.has('-V', '--print-defaults')) return READ;
      const list = x.raws('-e');
      if (!list.length && x.doc !== undefined) return sure(sqlEffect(x.doc, true), x.docLoose);
      return list.length ? sure(sqlEffect(list.join(';'), true), x.loose('-e')) : maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる');
    },
    mysqldump: (x) => {
      const list = ['-r', '--log-error'].filter((o) => x.has(o)).map((o) => writes(x.val(o), x.raw(o))).filter(Boolean);
      if (x.has('-T')) list.push('テーブルごとのファイルを作る');
      if (x.has('-F')) list.push('サーバーのログを切り替える');
      if (x.has('--delete-source-logs')) list.push('サーバーの変更の記録を消す');
      return list.length ? change(...list) : READ;
    },
    'redis-cli': (x) => redisEffect(x, 'Redis'),
    'valkey-cli': (x) => redisEffect(x, 'Valkey'),
    mysqladmin: (x) => {
      if (x.has('-V')) return READ;
      const spec = root.CommandDict.get('mysqladmin');
      if (!x.args.length) return maybe('操作の種類で決まる。状態の表示なら見るだけ、作成、削除、停止なら変わる');
      const steps = spec.told(x.args, x.arg);
      const strange = steps.find((/** @type {any} */ s) => !spec.words.map.has(s.op));
      if (strange) return maybe(`${C(strange.op)} はこのツールの辞書にないので、判定できない。${C('mysqladmin --help')} などで確かめる必要がある`);
      // 続けて書いた操作のうち、変えるものだけを、要約と同じ文で書く
      const list = steps.filter((/** @type {any} */ s) => !/^(?:status|extended-status|ping|processlist|variables|version)$/.test(s.op));
      return list.length ? change(spec.joined(x, list.map((/** @type {any} */ s) => s.text))) : READ;
    },
    psql: (x) => {
      const out = x.has('-o') && writes(x.val('-o'), x.raw('-o'));
      const list = x.raws('-c');
      if (x.has('-l', '-V') && !list.length) return toFile(out);
      const doc = !x.has('-f') && !list.length && x.doc !== undefined;
      if (doc) list.push(x.doc);
      if (x.has('-f') || !list.length) return maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる');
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
      if (x.has('-init') || !list.length) return x.has('-readonly') ? READ : maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる');
      const loose = doc ? x.docLoose : x.loose('-cmd', 'SQL');
      if (loose && x.has('-readonly')) return READ;
      const e = sure(worst(list.map(liteEffect)), loose);
      return x.has('-readonly') && e.level === 'change' && !/ファイル/.test(e.what.join('')) ? READ : e;
    },
    sqlplus: (x) => (x.has('-V', '-H') ? READ : x.doc !== undefined && !x.args.some((a) => a[0] === '@') ? sure(plusEffect(x.doc), x.docLoose) : maybe('SQL の中身で決まる。SELECT や SHOW だけなら見るだけ、INSERT、UPDATE、DELETE などがあれば変わる')),
    exp: change('書き出したファイルを作る'),
    imp: change('データベースにデータを入れる'),
    sqlldr: change('データベースにデータを入れる'),
    mongosh: (x) => {
      const list = [...x.raws('--eval')];
      if (x.has('--version')) return READ;
      return list.length && !x.has('-f') && !x.has('--shell') && x.args.length < 2 && !x.loose('--eval') ? worst(list.map(mongoEffect)) : maybe('実行する中身で決まる。find などで探すだけなら見るだけ、insert や delete などがあれば変わる');
    },
    mongodump: (x) => {
      if (x.has('--archive')) return toFile(x.val('--archive') && writes(x.val('--archive'), x.raw('--archive')));
      return x.has('-o') ? toFile(writes(x.val('-o'), x.raw('-o'))) : change('ディレクトリ dump に書き込む');
    },
    mongoexport: (x) => (x.val('-o') ? toFile(writes(x.val('-o'), x.raw('-o'))) : READ),
    mongoimport: (x) => change('データベースにデータを入れる', x.has('--drop') && '同じ名前のコレクションを消す'),
    mongorestore: (x) => (x.has('--dryRun') ? READ : change('データベースにデータを入れる', x.has('--drop') && '同じ名前のコレクションを消す')),
    jmap: (x) => (x.has('-dump:') ? change('ヒープの中身を書き出したファイルを作る') : READ),
    jinfo: (x) => (x.raws('-flag').some((v) => /[=+-]/.test(v)) ? change('動いている Java の設定を変える') : READ),
    jcmd: (x) => {
      const cmd = x.args[1] || '';
      if (!cmd || /^(?:help|Thread\.print|GC\.(?:heap_info|class_histogram|finalizer_info)|VM\.(?:flags|system_properties|command_line|version|uptime|info|classloader_stats|metaspace)|JFR\.check)$/.test(cmd)) return x.has('-f') ? maybe('送る命令で決まる') : READ;
      if (/^(?:GC\.heap_dump|JFR\.dump|JFR\.stop)$/.test(cmd)) return change('ファイルを作る');
      return /^(?:GC\.run|VM\.set_flag|JFR\.start|VM\.log)$/.test(cmd) ? change('動いている Java の状態を変える') : maybe('送る命令で決まる');
    },
    mvn: (x) => {
      if (x.has('-v')) return READ;
      const has = (re) => x.args.some((a) => re.test(a));
      const what = [has(/^clean$/) && '前に作ったものを消す', has(/^(?:compile|test-compile|test|package|verify|install|deploy|integration-test)$/) && '作ったファイルを書き込む', has(/^install$/) && '自分のマシンのリポジトリに入れる', has(/^deploy$/) && '共有のリポジトリに送る'].filter(Boolean);
      return what.length ? change(...what) : maybe('動かす作業で決まる。必要なライブラリを取ってくることもある');
    },
    'npm run': (x) => (x.args.length ? maybe(`package.json の scripts に書いたコマンドで決まる。${C('npm run')} だけを打つと、一覧を見られる`) : READ),
    'npm start': () => maybe(`package.json の scripts に書いたコマンドで決まる。${C('npm run')} だけを打つと、一覧を見られる`),
    'npm test': () => maybe(`package.json の scripts に書いたコマンドで決まる。${C('npm run')} だけを打つと、一覧を見られる`),
    'npm audit': (x) => (x.args[0] === 'fix' || x.has('--fix') ? change('パッケージを入れ替える') : READ),
    'npm stop': () => maybe(`package.json の scripts に書いたコマンドで決まる。${C('npm run')} だけを打つと、一覧を見られる`),
    'npm restart': () => maybe(`package.json の scripts に書いたコマンドで決まる。${C('npm run')} だけを打つと、一覧を見られる`),
    'npm exec': () => maybe('動かすコマンドがすることで決まる'),
    ...Object.fromEntries(['install', 'ci', 'uninstall', 'update', 'publish', 'unpublish', 'pack', 'prune', 'dedupe'].map((n) => [`npm ${n}`, (x) => (x.has('--dry-run') ? READ : change())])),
    'npm version': (x) => (x.args.length ? change('package.json の版を変える', !x.has('--no-git-tag-version') && 'コミットとタグを作る') : READ),
    'npm config': (x) => (/^(?:set|delete|edit|fix)$/.test(x.args[0] || '') ? change('npm の設定を変える') : READ),
    'npm cache': (x) => (x.args[0] === 'ls' ? READ : change('残しているファイルを変える')),
    npx: () => maybe('動かすコマンドがすることで決まる'),
    node: (x) => (x.has('-v', '-c') ? READ : maybe('プログラムの中身で決まる。ファイルへの書き込み、通信、ほかのコマンドの実行があれば、変わることがある')),
    'svn merge': (x) => (x.has('--dry-run') ? READ : change()),
    route: (x) => (x.args.length ? change('通信の経路を変える') : READ),
    ...Object.fromEntries(['apply', 'create', 'delete', 'scale', 'rollout undo'].map((n) => [`kubectl ${n}`, (x) => (x.has('--dry-run') && x.raw('--dry-run') !== 'none' ? READ : change())])),
    'kubectl exec': (x) => (x.nested ? PASS : maybe('中で動かすコマンドがすることで決まる')),
    'kubectl port-forward': () => maybe('つないだあとの操作で決まる。つなぐだけなら、何も変わらない'),
    'docker compose cp': (x) => (x.args[1] === '-' ? READ : change()),
    java: (x) => (x.has('-version', '--version') ? READ : maybe('プログラムの中身で決まる。ファイルへの書き込み、通信、ほかのコマンドの実行があれば、変わることがある')),

    // ---- シェル ----
    source: () => maybe('スクリプトの中身で決まる。「スクリプト」のタブに中身を貼ると、することが分かる'),
    bash: (x) => (x.dry ? READ : x.nested ? PASS : maybe(x.args.length || x.has('-s') || x.piped || x.fed ? 'スクリプトの中身で決まる。「スクリプト」のタブに中身を貼ると、することが分かる' : '開いたシェルで打つコマンドで決まる。開くだけなら、何も変わらない')),
    eval: (x) => (x.nested && !x.dynamic ? PASS : maybe('実行する文字列の中身で決まる')),
    exec: (x) => (x.nested ? PASS : SHELL),
    env: (x) => (x.nested ? PASS : READ),
    command: (x) => (x.nested && !x.has('-v', '-V') ? PASS : READ),
    file: (x) => (x.has('-C') ? change('判定の一覧のファイルを作る') : READ),
    history: (x) => (x.has('-a', '-w') ? change('履歴のファイルに書き込む') : x.has('-c', '-d', '-r') ? SHELL : READ),
    date: (x) => (x.has('-s') || (x.args.length && !/^\+/.test(x.args[0])) ? change('マシンの日時を変える') : READ),
    tmux: (x) => (x.has('-V') ? READ : maybe('開いた画面でする操作で決まる。開くだけなら、何も変わらない')),
    vi: () => maybe('保存すると、ファイルが変わる'),
    nano: (x) => (x.has('-v', '-z') ? READ : maybe('保存すると、ファイルが変わる')),
  };
  // docker-compose は、docker compose と同じ
  // commands/subs.js のように、辞書の does に書いた判定
  /** @param {any} spec */
  const fromDoes = (spec) => {
    const read = (/** @type {string} */ text) => {
      const [level, ...rest] = text.split(':');
      const what = rest.join(':');
      if (level === 'shell') return SHELL;
      if (level === 'inner') return PASS;
      return level === 'read' ? READ : level === 'maybe' ? maybe(what) : what ? change(what) : change();
    };
    if (typeof spec.does === 'function') return (/** @type {any} */ x) => read(spec.does(x));
    return spec.does.startsWith('same:') ? RULES[spec.does.slice(5)] : read(spec.does);
  };
  /** @param {Map<string, any> | null} map */
  const eachDoes = (map) => { for (const spec of new Set((map || new Map()).values())) { if (spec.does) RULES[specPath(spec)] = fromDoes(spec); eachDoes(spec.subMap); } };
  eachDoes(root.CommandDict.COMMANDS);
  // aws ec2 wait の操作は、どれも待つだけ
  for (const spec of new Set(root.CommandDict.get('aws').subMap.get('ec2').subMap.get('wait').subMap.values())) RULES[specPath(spec)] = READ;
  for (const [k, v] of Object.entries(RULES)) if (k.startsWith('docker compose')) RULES[k.replace(' ', '-')] = v;

  const ORDER = { read: 0, shell: 1, maybe: 2, change: 3 };

  // xargs から渡される引数の呼び方
  const HOLE = '受け取ったもの';
  // ヒアドキュメント
  const docIn = (node) => root.ShellParse.docOf(node);

  // 規則に渡すもの。args と raw は引用符を外した値。val と arg は説明の文に入れる形
  function helper(cmd) {
    const { info, node } = cmd;
    const find = (keys) => info.opts.filter((o) => keys.includes(o.key) || keys.some((k) => o.opt.names.includes(k)));
    const own = info.operands.filter((o) => !o.fixedRole);
    const code = (w) => (w.hole ? HOLE : w.run ? root.CommandExplain.meant(w) : C(w.value === undefined ? '' : w.text));
    const pick = (keys) => [...find(keys).map((o) => o.valueWord).filter(Boolean), ...own.filter((o) => o.role && keys.includes(o.role.name)).map((o) => o.word)];
    const last = (key) => { const l = find([key]).filter((o) => o.value !== null); return l[l.length - 1]; };
    return {
      has: (...keys) => find(keys).length > 0,
      raw: (key) => (last(key) ? last(key).value : undefined),
      raws: (key) => find([key]).filter((o) => o.value !== null).map((o) => o.value),
      val: (key) => (last(key) ? C(last(key).valueText || last(key).value) : ''),
      names: info.opts.map((o) => o.name),
      order: (...keys) => find(keys).map((o) => o.key),
      args: own.map((_, k) => root.CommandDict.opValue(info, own, k)),
      arg: (k) => (own[k] ? code(own[k].word) : ''),
      words: (list) => C(list.join(' ')),
      word: (role) => { const o = own.find((x) => x.role && x.role.name === role); return o ? o.word.value : undefined; },
      // 名前を渡したオプションの値や引数に、変数などが入っているか。loose は判定だけ、texts は書いたままの文字
      loose: (...keys) => pick(keys).some((w) => w.dynamic),
      texts: (...keys) => pick(keys).map((w) => w.text),
      // どこかに変数などが入っていて、内容が決まらないか
      dynamic: /** @type {any} */ (info).evaled === undefined && own.some((o) => o.word.dynamic) || info.opts.some((o) => o.valueWord && o.valueWord.dynamic),
      // set +e のように、やめるほうの書き方があるか
      off: info.items.some((i) => i.type === 'plusoff' && !/^今の設定を/.test(i.text)),
      dry: root.ShellParse.isDry(info),
      // -- を書いたか
      dash: info.afterDash !== null,
      nested: info.nested.some((/** @type {any} */ n) => !(n.info && n.info.follows)),
      signal: info.signal,
      piped: Boolean(cmd.prev),
      // うしろのコマンドにパイプで渡しているか
      next: Boolean(cmd.next),
      // < などで、標準入力に渡しているか
      fed: node.redirs.some((r) => /^<(?:<-?|<<)?$/.test(r.op)),
      // ヒアドキュメントの中身（ないときは undefined）と、その中に、値に置き換わる変数などがあるか
      doc: docIn(node) ? docIn(node).body.text : undefined,
      docLoose: Boolean(docIn(node) && !docIn(node).target.quoted && /[$`]/.test(docIn(node).body.text)),
      redirected: node.redirs.some((r) => /^(?:>|>>|&>|&>>|>\|)$/.test(r.op) && r.fd !== 2),
    };
  }

  // 辞書の説明の文から、かっこの中と「。または、…」を除いたもの
  const sumOf = (spec) => {
    let t = side(spec.sum, 'change');
    // 括弧の中の括弧から順に外す
    for (let before = ''; before !== t;) { before = t; t = t.replace(/（[^（）]*）/g, ''); }
    return t.replace(/。.*$/, '');
  };
  // 何が変わるかを、書いた名前を入れて言う文。ここにないコマンドは、説明の文の後ろに名前を付ける
  // 同じ名前のファイルがあるとき、どうなるか
  const clash = (/** @type {any} */ x) => { const u = x.has('-u') ? x.raw('-u') || 'older' : ''; return `（同じ名前のファイルがあれば、${x.has('-n') || /^none/.test(u) ? '何もしない' : u === 'older' ? '先のほうが古いときだけ、置き換わる' : x.has('-i') ? '確認してから、置き換わる' : '置き換わる'}）`; };
  /** @type {Record<string, (list: string, last: string, x: any) => string>} */
  const WHAT = {
    cp: (list, last, x) => (x.has('-t') && !x.val('-t') ? '' : x.args.length > 1 || x.has('-t') ? `${x.has('-t') ? x.val('-t') : last} にファイルができる${clash(x)}` : ''),
    mv: (list, last, x) => (x.args.length > 1 || x.has('-t') ? `${list} が ${x.has('-t') ? x.val('-t') : last} に移る${clash(x)}` : ''),
    rm: (list) => `${list} が消える`,
    ln: (list, last, x) => (x.args.length === 2 && !x.has('-t') ? `リンク ${last} ができる` : ''),
    chmod: (list, last, x) => (x.args.length > 1 && !x.has('--reference') ? `${list.split('、').slice(1).join('、')} の権限が変わる` : ''),
    chown: (list, last, x) => (x.args.length > 1 && !x.has('--reference') ? `${list.split('、').slice(1).join('、')} の所有者かグループが変わる` : ''),
    chgrp: (list, last, x) => (x.args.length > 1 && !x.has('--reference') ? `${list.split('、').slice(1).join('、')} のグループが変わる` : ''),
    scp: (list, last, x) => (x.args.length > 1 ? `${last} にファイルができる（同じ名前のファイルがあれば、置き換わる）` : ''),
    rmdir: (list) => `空のディレクトリ ${list} が消える`,
    mkdir: (list) => `ディレクトリ ${list} ができる`,
    touch: (list) => `${list} の日時が変わる（なければ、空のファイルができる）`,
    kill: (list, last, x) => ending(`プロセス ${list} `, x),
    pkill: (list, last, x) => ending(`${list} に合うプロセス`, x),
    killall: (list, last, x) => ending(`名前が ${list} のプロセス`, x),
  };
  /** @param {string} who @param {any} x */
  function ending(who, x) {
    const sig = String(x.signal || x.raw('-s') || x.raw('-n') || x.raw('--signal') || 'TERM').replace(/^SIG/i, '').toUpperCase();
    return /^(?:9|KILL)$/.test(sig) ? `${who}が、強制的に終わる` : /^(?:15|TERM|2|INT|3|QUIT)$/.test(sig) ? `${who}が終わる` : `${who}にシグナルを送る`;
  }
  // 見ることを書いた要約。変わることは、別に書かないと分からない
  const LOOKS = /(?:表示する|出す|出力する|調べる|見る|見続ける|読む|試す|待つ|実行する|動かす|開く|受け取る|探す|取ってくる)(?:（[^]*）)?$/;
  // できるファイルや、消えるものを書いた文。要約より、こちらのほうが、何が変わるかが分かる
  const MAKES = /^(?:(?:結果|画像|鍵|クラス|辞書|展開した|取り出した|圧縮した|動画や音声)の?ファイルを作る|元のファイルを消す|取ってきたものを.*|.*のファイルに書き込む|.*終わる)$/;
  // 要約の文を作る途中か。文を作るのにも判定を使うので、行ったり来たりし続けないようにする
  let telling = false;
  // 「ひとことで」の要約と同じ文。何が変わるかを言えないときは空
  /** @param {any} cmd @returns {string} */
  function plainOf(cmd) {
    if (telling) return '';
    telling = true;
    try {
      const said = root.CommandExplain.plainText(cmd.info, cmd.node, cmd.given);
      if (said.includes('（対象は ') || /たり、?[^、。]*たりする/.test(said)) return '';
      // 「ユーザー x の設定を変える」だけでは分からないので、オプションでどう変わるかも書く
      return /(?:変える|から外す)$/.test(said) ? root.CommandExplain.fullText(cmd.info, cmd.node, cmd.given) : said;
    } finally {
      telling = false;
    }
  }
  /** @param {any} cmd @param {any} spec */
  function whatOf(cmd, spec) {
    const { info } = cmd;
    const code = (/** @type {any} */ o) => (o.word.hole ? HOLE : o.word.run ? root.CommandExplain.meant(o.word) : C(o.word.text));
    const words = info.operands.filter((/** @type {any} */ o) => !o.fixedRole).map(code);
    const x = helper(cmd);
    const own = spec === info.spec && Object.prototype.hasOwnProperty.call(WHAT, spec.name) && WHAT[spec.name];
    if (own && words.length) {
      const said = own((spec.name === 'mv' && !x.has('-t') ? words.slice(0, -1) : words).join('、'), words[words.length - 1], x);
      if (said) return said.replace(/個 (?=[のがをにへ])/g, '個');
    }
    const same = plainOf(cmd);
    if (same) return same;
    const roles = info.operands.filter((/** @type {any} */ o) => !o.fixedRole && o.role && !/^(?:操作|命令)/.test(o.role.name)).map(code);
    return `${sumOf(spec)}${roles.length && roles.length < 4 ? `（対象は ${roles.join('、')}）` : ''}`;
  }

  // 「…を表示する。または、変える」のような説明の文から、実際にすること（読むか、変えるか）に合う側を選ぶ
  /** @param {string} sum @param {string} level @returns {string} */
  function side(sum, level) {
    const at = sum.indexOf('。または、');
    if (at < 0 || level === 'maybe') return sum;
    const reads = (/** @type {string} */ s) => /(?:表示する|調べる|見る|読む)$/.test(s);
    const note = (sum.match(/（[^（）]*）$/) || [''])[0];
    const first = sum.slice(0, at);
    const other = sum.slice(at + 5, sum.length - note.length);
    if (!reads(first) || reads(other)) return sum;
    if (level === 'read') return first + note;
    const target = other.includes('を') ? '' : first.slice(0, first.lastIndexOf('を') + 1);
    return target + other + note;
  }

  // 辞書にない AWS の操作。describe- や delete- で始まる決まった名前なので、名前から分かる
  /** @param {any} info @returns {string} */
  function awsOp(info) {
    if (info.name !== 'aws' || !info.unknownSub) return '';
    const at = info.items.findIndex((/** @type {any} */ i) => i.type === 'unknownsub');
    const words = info.items.slice(at, at + 2).filter((/** @type {any} */ i) => (i.type === 'unknownsub' || i.type === 'arg') && !i.word.dynamic).map((/** @type {any} */ i) => i.word.value);
    // scan や publish のように、1 つの言葉だけの操作もある
    return words.find((/** @type {string} */ w) => /^[a-z]+(?:-[a-z\d]+)+$/.test(w)) || (words[1] && root.AwsCheck.verb(words[1]) ? words[1] : '');
  }
  /** @param {any} info @returns {EffectResult | null} */
  function awsVerb(info) {
    const op = awsOp(info);
    if (op === 'get-object') return change('取ってきたものをファイルに書き込む');
    const verb = op && root.AwsCheck.verb(op);
    if (verb === 'r') return READ;
    if (verb === 'c') return change(`AWS の中のものを変える（${C(op)}）`);
    return null;
  }

  // 途中で動かすプログラムの判定。読めない書き方なら maybe
  /** @param {string} text @returns {EffectResult} */
  function programEffect(text) {
    /** @type {EffectResult | null} */
    let out = null;
    root.CommandList.read(text, (/** @type {any} */ x) => { out = summary(x.commands, x.asts); });
    return out || maybe();
  }

  // 1 つのコマンドだけの判定。中で動くコマンドで決まるものは null を返す
  /** @param {FoundCommand} cmd @returns {EffectResult | null} */
  function of(cmd) {
    const { info } = cmd;
    if (info.given) {
      const r = of(/** @type {any} */ ({ ...cmd, info: info.given, node: info.given.node, given: true }));
      return r && r.what ? { ...r, what: r.what.map((t) => t.split(C('{}')).join(HOLE).replace(/ ?受け取ったもの ?/g, HOLE).replace(/([ァ-ヶー]+)受け取ったもの/g, '受け取った$1')) } : r;
    }
    if (!info.nameWord || info.func) return info.nested.length ? PASS : null;
    // 登録したエイリアスは、置き換えた中身のコマンドで決まる
    if (info.alias) return PASS;
    if (info.prefix) return PASS;
    if (!info.name) return maybe('コマンドの名前が変数で決まる');
    const spec = info.sub || info.spec;
    const past = !spec && explainHistory(info.nameWord.text);
    if (past) return past.print ? READ : maybe('前に打ったコマンドがすることで決まる');
    if (!spec) return maybe(/^(?:[.~]{0,2}|\$\w+)\//.test(info.nameWord.text) ? `${C(info.nameWord.text)} の中身で決まる。スクリプトなら、「スクリプト」のタブに中身を貼ると、することが分かる` : `${C(info.nameWord.text)} はこのツールの辞書にないので、判定できない。${C(`${info.nameWord.text} --help`)} や ${C(`man ${info.nameWord.text}`)} で確かめる必要がある`);
    if (root.AwsCheck.stance(info).kind) return READ;
    const aws = awsVerb(info);
    if (aws) return aws;
    if (info.unknownSub && info.unknownSub.text === 'help') return READ;
    if (info.unknownSub) return maybe(`${C(info.unknownSub.text)} はこのツールの辞書にないので、判定できない。${C(`${info.nameWord.text} --help`)} などで確かめる必要がある`);
    // 使い方や版を表示するだけのとき
    if (info.items.some((i) => i.type === 'unknown' && /^--(?:help|version)$/.test(i.name)) || info.opts.some((o) => o.opt && /^(?:版|使い方)を表示する$/.test(o.opt.desc))) return READ;
    // 辞書にない操作は、変わるとも、変わらないとも言い切れない
    const strange = root.CommandDict.strangeOp(info);
    if (strange && /^(?:help|version)$/.test(strange.text)) return READ;
    if (strange) return maybe(`${C(strange.text)} はこのツールの辞書にないので、判定できない。${C(`${info.nameWord.text} --help`)} などで確かめる必要がある`);
    if (root.CommandDict.lackOp(info).length && !(spec.say && !/まだ書いていない$/.test(plainOf(cmd)))) return maybe('このあとに書く操作で決まる');
    // zsh だけでオプションの違うコマンドは、そちらの決め方を使う
    const own = spec.does && root.CommandDict.ZSH.get(spec.name) === spec;
    const rule = own ? fromDoes(spec) : RULES[specPath(spec)];
    // 操作の名前で決まるもの（辞書の acts）
    const words = spec.acts ? info.operands.map((o) => o.word.value).filter((v) => !/^-./.test(v)) : [];
    const act = root.CommandDict.actOf(spec, words) || root.CommandDict.actOf(spec, words, true);
    let r = act ? fromDoes(act) : typeof rule === 'function' ? rule(helper(cmd)) : rule;
    if (r === undefined) r = maybe('このコマンドは、まだ判定できない');
    if (r && r.level === 'change' && !r.what.length) r = change(whatOf(cmd, spec));
    else if (r && r.level === 'change' && r.what.length === 1 && !r.what[0].includes('\u0001')) {
      // 「ファイアウォールの設定を変える」のような大まかな文より、要約のほうが、何をどう変えるかが分かる
      const said = plainOf(cmd);
      if (said && !LOOKS.test(said) && !/^(?:compinit|mysqladmin)$/.test(spec.name) && !MAKES.test(r.what[0])) r = change(said);
    }
    // --dry-run などを付ければ、どの操作でも、実際には何も変えない
    if (r && r.level === 'change' && root.CommandDict.trialOf(info)) r = READ;
    // 表示するだけのコマンドでも、結果や記録を書き込むファイルを指定するオプションがある
    if (r && r.level === 'read') {
      const out = root.CommandDict.writesOf(info).find(({ opt }) => !NOWHERE.test(opt.value));
      if (out) r = change(`${C(out.opt.value)} に${out.add ? '書き足す' : '書き込む'}`);
    }
    // ページャや --pre のように、途中で別のプログラムを動かすもの。動かすものが見るだけだと分かるときのほかは、そのプログラムで決まる
    // -n で試すだけのときは、動かさない
    if ((r === null || r && r.level !== 'change') && !root.CommandDict.trialOf(info)) {
      const calm = r === null || r.level === 'read';
      for (const { written, text, edits, same } of root.RiskRules.programs({ name: info.name, info, node: cmd.node, sub: info.path.map((/** @type {any} */ s) => s.name).join(' '), words: info.operands.map((/** @type {any} */ o) => o.word) })) {
        // ansible の部品のように、することがほかのコマンドと同じもの
        if (same) { r = programEffect(text); continue; }
        if (!calm) break;
        // ssh は、つなぐために使うだけ
        if (edits || /^\s*(?:\S*\/)?(?:ssh|rsh)(?:\s|$)/.test(text)) continue;
        const e = programEffect(text);
        if (e.level === 'change') r = change(...(r && r.level === 'change' ? r.what : []), `途中で ${C(written)} を動かす`);
        else if (e.level === 'maybe' && !(r && r.level === 'change')) r = maybe(`途中で動かす ${C(written)} がすることで決まる`);
      }
    }
    // 説明のないオプションが、書き込む動きをすることがある
    const opts = info.items.find((i) => i.type === 'optvar');
    if (opts && r !== null && ORDER[r.level] < ORDER.maybe) return maybe(`${C(opts.word.text)} に入っているオプションによる`);
    // aws は、変えるかどうかが操作の名前で決まるので、本当にあるオプションなら、説明がなくてもよい
    const unknown = info.items.find((i) => i.type === 'unknown' && i.reason === 'opt' && !(info.name === 'aws' && i.man && i.man.known));
    if (unknown && (r === null || ORDER[r.level] < ORDER.maybe)) return maybe(`${C(unknown.name)} の説明がないので、分からない`);
    return r;
  }

  // > などの書き込み
  /** @param {ShellRedir[] | undefined} redirs */
  function redirEffect(redirs) {
    const list = [];
    if ((redirs || []).some((r) => r.broken)) return list;
    for (const r of redirs || []) {
      // >&file は &>file と同じで、出力もエラーも書き込む。番号（>&2）や、変数に入れた番号は書き込みではない
      const both = r.op === '>&' && r.target && !/^(?:\d+-?|-)$/.test(r.target.value) && !/^"?\$(?:\w+|\{\w+(?:\[\w+\])?\})"?$/.test(r.target.text);
      if (!r.target || !(both || /^(?:>|>>|>\||&>|&>>|<>)$/.test(r.op)) || NOWHERE.test(r.target.value) || /^>\(/.test(r.target.text)) continue;
      list.push(`${r.target.brace || r.target.glob ? root.CommandExplain.meant(r.target) : C(r.target.text)} ${/>>/.test(r.op) ? 'に書き足す' : 'に書き込む'}`.replace('ファイル に', 'ファイルに'));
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
    // o=-delete; find . $o は、値に置き換えた形で決める。値がいくつかあれば、いちばん重いもの
    if (cmd.covered) return null;
    if (cmd.runs) return cmd.runs.map((r) => ofCommand({ ...r, dead: r.dead || cmd.dead })).reduce((a, b) => (!a || b && ORDER[b.level] > ORDER[a.level] ? b : a), null);
    // > {a,b} のように、出力先が決まらずにエラーになるものは、コマンドも動かない
    if (cmd.dead === 'redir' || cmd.dead === 'check') return READ;
    // sed の w のように、エラーになっても、その前に変わるもの（辞書の spoils）
    const lost = cmd.dead === 'fail' && cmd.info.spec && /** @type {any} */ (cmd.info.spec).spoils && root.CommandDict.failOf(cmd.info) ? /** @type {any} */ (cmd.info.spec).spoils(cmd.info, C) : [];
    const own = lost.length ? change(...lost) : cmd.dead ? READ : of(cmd);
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

  root.CommandEffect = { awsOp, of, ofCommand, side, redirs: redirEffect, summary, RULES };
})(typeof window !== 'undefined' ? window : globalThis);
