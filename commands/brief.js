/*
 * コマンドの辞書のうち、注意（risk.js など）を調べるのに要る分だけ。PowerShell 版と同じファイル。
 * 手で直さない。もとは Linux 版の commands/ の辞書で、node tools/test/brief.js --update が作る
 */
(function (root) {
  'use strict';

  const { add } = root.CommandDict;
  const o = (/** @type {string} */ t) => t.split(', ').map((l) => `${l} | -`).join('\n');
  const spoiled = (/** @type {string} */ f) => !root.ShellScan.NOWHERE.test(f) && !root.ShellScan.DISK.test(f);
  const sedKnown = new WeakMap();
  const sedRead = (/** @type {any} */ info) => { if (!sedKnown.has(info)) sedKnown.set(info, sedLook(info)); return sedKnown.get(info); };
  const sedLook = (/** @type {any} */ info) => {
    const none = { bad: '', why: '', opened: /** @type {string[]} */ ([]) };
    const given = info.opts.filter((/** @type {any} */ o) => o.key === '-e' && o.value !== null);
    const first = info.operands.find((/** @type {any} */ o) => o.role && o.role.name === '編集の内容');
    if (given.some((/** @type {any} */ o) => o.valueWord && o.valueWord.dynamic) || first && first.word.dynamic) return none;
    const has = (/** @type {string} */ k) => info.opts.some((/** @type {any} */ o) => o.key === k);
    if (!given.length && (has('-f') || !first)) return none;
    return root.ShellScan.sedScan(given.length ? given.map((/** @type {any} */ o) => o.value).join('\n') : first.word.value, { extended: has('-E'), part: has('-f') });
  };
  const DD_NUMBER = /^\s*\+?(?:\d+B?|\d*(?:[kKMGTPEZYRQ](?:iB|[BD])?|[cwb]B?))(?:x(?:\d+B?|\d*(?:[kKMGTPEZYRQ](?:iB|[BD])?|[cwb]B?)))*$/;
  const ddSize = (text) => {
    const list = text.trim().replace(/^\+/, '').split('x').map((t) => {
      const m = /^(\d*)(.*)$/.exec(t) || ['', '', ''];
      const unit = m[2] ? 'KMGTPEZYRQ'.indexOf(m[2][0].toUpperCase()) : -1;
      return BigInt(m[1] || 1) * (unit >= 0 ? (/^.B/.test(m[2]) ? 1000n : 1024n) ** BigInt(unit + 1) : m[2][0] === 'b' ? 512n : m[2][0] === 'w' ? 2n : 1n);
    });
    return list.reduce((a, b) => a * b, 1n);
  };
  const DD_FLAGS = ['append', 'count_bytes', 'direct', 'directory', 'dsync', 'nocache', 'noatime', 'noctty', 'nofollow', 'nonblock', 'seek_bytes', 'skip_bytes', 'sync'];
  const DD_WORDS = {
    conv: ['ascii', 'ebcdic', 'ibm', 'block', 'unblock', 'lcase', 'ucase', 'sparse', 'swab', 'sync', 'excl', 'nocreat', 'notrunc', 'noerror', 'fdatasync', 'fsync'],
    iflag: [...DD_FLAGS, 'fullblock'], oflag: DD_FLAGS, status: ['none', 'noxfer', 'progress'],
  };
  const sshSet = (o) => { const m = o.key === '-o' && /^\s*(\w+)(?:\s*=\s*|\s+)(\S.*?)\s*$/.exec(o.value || ''); return m ? [m[1].toLowerCase(), m[2]] : null; };
  const jumpFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    let seen = '';
    for (const o of info.opts) {
      if (o.key === '-J' && o.value) {
        if (seen) return seen === '-J' ? `${C('-J')} は 1 つしか書けないので、エラーになり、つながない（いくつも経由するときは、${C('-J a,b')} のように , で並べる）` : `前に ${C(`-o ${seen}`)} があると ${C('-J')} は書けないので、エラーになり、つながない`;
        seen = '-J';
      }
      const set = sshSet(o);
      if (set && !seen && /^proxy(?:jump|command)$/.test(set[0])) seen = set[0] === 'proxyjump' ? 'ProxyJump' : 'ProxyCommand';
    }
    return '';
  };
  const sshPlace = (name, v) => {
    const place = (/** @type {any} */ p) => ({ host: '', user: '', port: '', path: '', uri: false, bad: false, ...p });
    if (v.startsWith(`${name}://`)) {
      // [ ] で囲んだ IPv6 のアドレスは、この形では受け付けない（OpenSSH の 7.8 から今まで、: のある名前を断っている）
      const m = /^\w+:\/\/(?:([^@/]+)@)?([^@:/?#\s]+)(?::([^/:@]*))?(?:\/(.*))?$/.exec(v);
      const off = !m || m[3] && portBad(m[3]) || name === 'ssh' && m[4] || name !== 'ssh' && m[3] === '';
      return place(off ? { uri: true, bad: true } : { uri: true, user: (m[1] || '').replace(/;.*/, ''), host: m[2], port: m[3] || '', path: m[4] || '' });
    }
    const m = name === 'ssh' ? /^(?:(.+)@)?([^@\s]+)()$/.exec(v) : /^(?:([^/:]+)@)?(\[[^\]/]+\]|[^/:@\s]+)(?::(.*))?$/.exec(v);
    return !m || name === 'scp' && !/^[^/]*:/.test(v) ? null : place({ user: m[1] || '', host: name === 'ssh' ? m[2] : m[2].replace(/^\[(.*)\]$/, '$1'), path: m[3] || '' });
  };
  const portBad = (/** @type {string} */ v) => (/^\s*[+-]?\d+$/.test(v) ? Number(v) < 1 || Number(v) > 65535 : !/^[\w.+-]+$/.test(v));
  const beaten = (name) => (/** @type {any} */ info, /** @type {any} */ o) => info.opts.some((/** @type {any} */ p) => { const set = sshSet(p); return p.start < o.start && set && set[0] === name; })
    || info.operands[0] && info.operands[0].word.start < o.start && (name === 'user' ? /^(?:ssh:\/\/)?[^@/]+@/ : /^ssh:\/\/[^/]*:\d+/).test(info.operands[0].word.value);
  const ncArgs = (/** @type {any} */ x) => (x.has('-U') ? 'ソケット:path?' : !x.has('-l') ? '相手:host? ポート*' : x.count > 1 ? '待ち受けるアドレス:host ポート' : x.has('-p') ? '' : 'ポート?');
  const SET_DO = {
    e: 'どこかで失敗したら、そこで終わる', u: '決めていない変数を使ったら、エラーにする', x: '実行するコマンドを表示する', f: '* などをファイル名に広げない', n: '実行せずに、書き方の誤りだけを調べる',
    v: '読んだ行を、そのまま表示する', a: '決めた変数をすべて環境変数にする', C: '> で、もうあるファイルを上書きしない', E: 'ERR の trap を関数の中でも有効にする', T: 'DEBUG と RETURN の trap を関数の中でも有効にする',
    m: 'ジョブの管理を有効にする', h: 'コマンドの場所を覚える', b: '裏で動くものが終わったことをすぐに知らせる', B: '{a,b} の書き方を広げる', H: '! で履歴を呼び出す書き方を使う', P: 'cd で、シンボリックリンクの元の場所をたどる',
    p: '特権モードで動かす', t: 'コマンドを 1 つ実行したら終わる', k: 'コマンドのあとに書いた 変数=値 も環境変数として渡す',
  };
  const SET_O = {
    pipefail: 'パイプのどれかが失敗したら、全体を失敗とみなす', errexit: SET_DO.e, nounset: SET_DO.u, xtrace: SET_DO.x, noglob: SET_DO.f, noexec: SET_DO.n, verbose: SET_DO.v, allexport: SET_DO.a, noclobber: SET_DO.C,
    errtrace: SET_DO.E, functrace: SET_DO.T, monitor: SET_DO.m, hashall: SET_DO.h, notify: SET_DO.b, braceexpand: SET_DO.B, histexpand: SET_DO.H, physical: SET_DO.P, privileged: SET_DO.p, onecmd: SET_DO.t, keyword: SET_DO.k,
    vi: 'vi と同じキーで行を編集する', emacs: 'Emacs と同じキーで行を編集する', history: '打ったコマンドを履歴に残す', ignoreeof: 'Ctrl+D を打っても、シェルを終わらない', 'interactive-comments': '打ち込むときも、# のあとをコメントとみなす', posix: 'POSIX の仕様に合わせて動く',
  };
  const LIMITS = [['-n', '開けるファイルの数'], ['-u', 'プロセスの数'], ['-c', 'コアファイルの大きさ'], ['-v', '仮想メモリ'], ['-s', 'スタックの大きさ'], ['-t', 'CPU を使える時間'], ['-f', '作れるファイルの大きさ'], ['-m', '実際に使うメモリ'], ['-l', 'スワップに出さずに置けるメモリ'], ['-d', 'データの領域'], ['-i', '待たせておけるシグナルの数'], ['-q', 'メッセージキューの大きさ'], ['-p', 'パイプにためておける量'], ['-e', '優先度（nice）'], ['-r', 'リアルタイムの優先度'], ['-x', 'ファイルのロックの数'], ['-b', 'ソケットにためておける量']];
  const WITH_ARG = /^(?:create|drop|kill|password)$/;
  const awsFail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    if (root.AwsCheck.stance(info).kind === 'help') return '';
    if (root.AwsCheck.refusal(info)) return root.AwsCheck.refusal(info);
    const o = info.opts.find((/** @type {any} */ p) => p.bare);
    if (o) return `${C(o.name)} の値がないので、エラーになり、何もしない`;
    if (info.opts.some((/** @type {any} */ p) => p.key === '--output' && /^(?:--output=)?(?:""|'')?$/.test((p.valueWord || { text: '-' }).text))) return `${C('--output')} の値が空なので、エラーになり、何もしない`;
    const out = info.opts.find((/** @type {any} */ p) => p.key === '--output' && p.value && !/[$`]/.test(p.value) && !/^(?:json|text|table|yaml|yaml-stream|off)$/.test(p.value));
    return out ? `${C(out.value)} という形式はないので、エラーになり、何もしない` : '';
  };
  const ssmParams = (/** @type {string} */ text, /** @type {string[]} */ twice = []) => {
    const t = (text || '').trim();
    if (!t || /^(?:fileb?|https?):\/\//.test(t)) return null;
    /** @type {Record<string, string>} */
    const got = {};
    if (t[0] === '{') {
      // "portNumber":[$P] のように、変数を囲まずに書いたものも読む
      for (const v of [t, t.replace(/([[:,]\s*)(\$\{[^}]*\}|\$\w+)/g, '$1"$2"')]) {
        try {
          for (const [k, one] of Object.entries(JSON.parse(v))) { const l = [one].flat(); if (l.length === 1) got[k] = String(l[0]); }
          return got;
        } catch { /* 次の読み方を試す */ }
      }
      return null;
    }
    for (const part of t.match(/(?:\$\{[^}]*\}|\$\((?:[^()]|\([^()]*\))*\)|"[^"]*"|'[^']*'|\[[^\]]*\]|[^,])+/g) || []) {
      const m = /^\s*(\w+)=\[?\s*(["']?)(.*?)\2\s*\]?\s*$/.exec(part);
      if (!m) return null;
      if (m[1] in got) twice.push(m[1]);
      got[m[1]] = m[3];
    }
    return got;
  };
  const ssmDoc = (/** @type {string} */ name) => /^(?:arn:[^/]*:document\/)?AWS-StartPortForwardingSession(ToRemoteHost)?$/.exec(name || '');
  const FD = { re: /^\d+(?:,\d+)*$/, what: '渡すファイルの番号' };
  const HOW = { re: /^(?:acpi|agent|initctl|signal|paravirt)(?:,(?:acpi|agent|initctl|signal|paravirt))*$/, what: '止め方（acpi、agent など）' };
  const VALUES = /** @type {Record<string, { re: RegExp, what: string }>} */ ({ start: FD, create: FD, shutdown: HOW, reboot: HOW });


  add('ls dir', { args: '見る場所:path*', opts: o('-l, -a --all, -A --almost-all, -h --human-readable, -t, -r --reverse, -R --recursive, -S, -d --directory, -1, -F --classify [=v], -i --inode, -n --numeric-uid-gid, -s --size, -X, -v, -c, -u, -g, -o, -L --dereference, -Z --context, -U, -I --ignore =v, --color [=v], --sort =v, --time =v, --time-style =v, --full-time, --group-directories-first, -Q --quote-name, -m, -C, -x, -p, --file-type, --indicator-style =v, --format =v, -w --width =v, -T --tabsize =v, -N --literal, -b --escape, -q --hide-control-chars, --show-control-chars, --quoting-style =v, -f, -B --ignore-backups, --hide =v, -H --dereference-command-line, --dereference-command-line-symlink-to-dir, -k --kibibytes, --block-size =v, --si, -G --no-group, --author, -D --dired, --hyperlink [=v], --zero') });
  add('ll', { args: '見る場所:path*', opts: o('-l, -a --all, -A --almost-all, -h --human-readable, -t, -r --reverse, -R --recursive, -S, -d --directory, -1, -F --classify [=v], -i --inode, -n --numeric-uid-gid, -s --size, -X, -v, -c, -u, -g, -o, -L --dereference, -Z --context, -U, -I --ignore =v, --color [=v], --sort =v, --time =v, --time-style =v, --full-time, --group-directories-first, -Q --quote-name, -m, -C, -x, -p, --file-type, --indicator-style =v, --format =v, -w --width =v, -T --tabsize =v, -N --literal, -b --escape, -q --hide-control-chars, --show-control-chars, --quoting-style =v, -f, -B --ignore-backups, --hide =v, -H --dereference-command-line, --dereference-command-line-symlink-to-dir, -k --kibibytes, --block-size =v, --si, -G --no-group, --author, -D --dired, --hyperlink [=v], --zero') });
  add('la', { args: '見る場所:path*', opts: o('-l, -a --all, -A --almost-all, -h --human-readable, -t, -r --reverse, -R --recursive, -S, -d --directory, -1, -F --classify [=v], -i --inode, -n --numeric-uid-gid, -s --size, -X, -v, -c, -u, -g, -o, -L --dereference, -Z --context, -U, -I --ignore =v, --color [=v], --sort =v, --time =v, --time-style =v, --full-time, --group-directories-first, -Q --quote-name, -m, -C, -x, -p, --file-type, --indicator-style =v, --format =v, -w --width =v, -T --tabsize =v, -N --literal, -b --escape, -q --hide-control-chars, --show-control-chars, --quoting-style =v, -f, -B --ignore-backups, --hide =v, -H --dereference-command-line, --dereference-command-line-symlink-to-dir, -k --kibibytes, --block-size =v, --si, -G --no-group, --author, -D --dired, --hyperlink [=v], --zero') });
  add('cp', { args: (x) => (x.has('-t') ? 'コピー元:path+' : 'コピー元:path+ コピー先:path'), opts: o('-r -R --recursive, -a --archive, -p, -i --interactive, -v --verbose, -u --update [=v], -n --no-clobber, -f --force, -d, -L --dereference, -P --no-dereference, -l --link, -s --symbolic-link, -t --target-directory =v, -T --no-target-directory, -b, --backup [=v], -S --suffix =v, --preserve [=v], --parents, -x --one-file-system, --reflink [=v], --sparse =v, --attributes-only, --no-preserve =v, --remove-destination, --strip-trailing-slashes, -H, -Z, --context [=v], --copy-contents, --debug') });
  add('mv', { args: (x) => (x.has('-t') ? '移動元:path+' : '移動元:path+ 移動先:path'), opts: o('-i --interactive, -n --no-clobber, -v --verbose, -f --force, -u --update [=v], -b, --backup [=v], -S --suffix =v, -t --target-directory =v, -T --no-target-directory, -Z --context, --strip-trailing-slashes, --no-copy, --debug') });
  add('rm', { args: '消すもの:path*', opts: o('-r -R --recursive, -f --force, -i, -I, -v --verbose, -d --dir, --interactive [=v], --one-file-system, --no-preserve-root, --preserve-root [=v]') });
  add('mkdir', { args: '作る場所:path+', opts: o('-p --parents, -m --mode =v, -v --verbose, -Z, --context [=v]') });
  add('rmdir', { args: '消すディレクトリ:path+', opts: o('-p --parents, -v --verbose, --ignore-fail-on-non-empty') });
  add('ln', { args: (x) => (x.has('-t') ? 'リンク先:path+' : x.count > 2 ? 'リンク先:path+ リンクを作る場所:path' : 'リンク先:path 作るリンク:path?'), opts: o('-s --symbolic, -f --force, -n --no-dereference, -v --verbose, -r --relative, -i --interactive, -b, -t --target-directory =v, -T --no-target-directory, --backup [=v], -S --suffix =v, -L --logical, -P --physical, -d -F --directory') });
  add('touch', { args: 'ファイル:path+', opts: o('-c --no-create, -d --date =v, -t =v, -r --reference =v, -a, -m, -h --no-dereference, --time =v, -f') });
  add('file', { args: 'ファイル:path+', opts: o('-b --brief, -i --mime, --mime-type, --mime-encoding, -h --no-dereference, -k --keep-going, -0 --print0, -L --dereference, -z --uncompress, -f --files-from =v, -s --special-files, -C --compile, -c --checking-printout, -d, -e --exclude =v, --exclude-quiet =v, --extension, --apple, -F --separator =v, -l --list, -m --magic-file =v, -N --no-pad, -n --no-buffer, -p --preserve-date, -P --parameter =v, -r --raw, -S --no-sandbox, -Z --uncompress-noreport') });
  add('stat', { args: 'ファイル:path+', opts: o('-c --format =v, -f --file-system, -L --dereference, -t --terse, --printf =v, --cached =v') });
  add('chmod', { dashOperand: /^-[rwxXst]+(?:,[ugoa]*[-+=][rwxXstugo]*)*$/, args: (x) => (x.has('--reference') ? '対象:path+' : '権限:mode 対象:path+'), opts: o('-R --recursive, -v --verbose, -c --changes, -f --silent --quiet, --reference =v, --no-preserve-root, --preserve-root') });
  add('chown', { args: (x) => (x.has('--reference') ? '対象:path+' : '所有者:owner 対象:path+'), opts: o('-R --recursive, -v --verbose, -c --changes, -h --no-dereference, -f --silent --quiet, -H, -L, -P, --reference =v, --from =v, --dereference, --preserve-root, --no-preserve-root') });
  add('chgrp', { args: (x) => (x.has('--reference') ? '対象:path+' : 'グループ 対象:path+'), opts: o('-R --recursive, -v --verbose, -c --changes, -h --no-dereference, --reference =v') });
  add('tree', { args: '見る場所:path*', opts: o('-L =v, -a, -d, -I =v, -P =v, -h, -p, -f, -D, -C, -o =v, --du, --dirsfirst, --prune') });
  add('du', { args: '調べる場所:path*', opts: o('-h --human-readable, -s --summarize, -d --max-depth =v, -c --total, -a --all, -b --bytes, -k, -m, -x --one-file-system, -L --dereference, -0 --null, -S --separate-dirs, --exclude =v, -t --threshold =v, --apparent-size, --time [=v], -B --block-size =v, --si, --inodes, -l --count-links, -D -H --dereference-args, -P --no-dereference, -X --exclude-from =v, --files0-from =v, --time-style =v') });
  add('df', { args: '場所:path*', opts: o('-h --human-readable, -T --print-type, -i --inodes, -H --si, -k, -a --all, -t --type =v, -x --exclude-type =v, -l --local, -P --portability, --total, --output [=v], -B --block-size =v, --sync, --no-sync, -v') });
  add('mktemp', { args: 'ひな形:path?', opts: o('-d --directory, -p =v, --tmpdir [=v], -t, -u --dry-run, -q --quiet') });
  add('basename', { args: (x) => (x.has('-a', '-s') ? 'パス:path+' : 'パス:path 除く終わり?'), opts: o('-s --suffix =v, -a --multiple, -z --zero') });
  add('dirname', { args: 'パス:path+', opts: o('-z --zero') });
  add('realpath', { args: 'パス:path+', opts: o('-e --canonicalize-existing, -m --canonicalize-missing, -s --strip --no-symlinks, --relative-to =v, -q --quiet') });
  add('readlink', { args: 'リンク:path+', opts: o('-f --canonicalize, -e --canonicalize-existing, -m --canonicalize-missing, -n --no-newline, -q -s --quiet --silent') });
  add('truncate', { args: 'ファイル:path+', opts: o('-s --size =v, -c --no-create, -r --reference =v') });
  add('shred', { args: 'ファイル:path+', opts: o('-u, -n --iterations =v, -v --verbose, -z --zero, -f --force') });
  add('find', { style: 'find', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
      const bad = info.items.find((/** @type {any} */ i) => i.type === 'misplaced' && !i.word.dynamic);
      return bad ? `条件の後ろに ${C(bad.word.text)} があるので、エラーになり、何も探さない（探す場所は、条件より前に書く）` : '';
    }, preOpts: ['-H','-L','-P','-O','-D'], args: '探す場所:path*', opts: o('-name =v, -iname =v, -type =v, -mtime =v, -mmin =v, -size =v, -maxdepth =v, -exec =v:cmd, -delete, -print0, -empty, -print, -ls, -printf =v, -path -wholename =v, -ipath -iwholename =v, -regex =v, -iregex =v, -regextype =v, -user =v, -group =v, -nouser, -nogroup, -perm =v, -newer =v, -newermt =v, -newerct =v, -newerat =v, -newerBt =v, -atime =v, -ctime =v, -amin =v, -cmin =v, -links =v, -inum =v, -samefile =v, -readable, -writable, -executable, -mindepth =v, -depth, -xdev -mount, -prune, -quit, -true, -false, -execdir =v:cmd, -ok =v:cmd, -okdir =v:cmd, -fprint =v, -daystart, -follow, -noleaf, -not, -a -and, -o -or, -H, -L, -P, -O, -D =v, -uid =v, -gid =v, -xtype =v, -fls =v, -fprintf =v, -fprint0 =v, -used =v, -lname =v, -ilname =v, -context =v, -ignore_readdir_race, -anewer =v, -cnewer =v, -fstype =v, -files0-from =v, -d, -warn, -nowarn, -noignore_readdir_race') });
  add('locate plocate', { args: 'パターン:pattern+', opts: o('-i --ignore-case, -c --count, -l --limit =v, -e --existing, -b --basename, -r --regexp =v, -0 --null') });
  add('which', { args: 'コマンド+', opts: o('-a') });
  add('whereis', { args: 'コマンド+', opts: o('-b, -m, -s') });
  add('tar', { cat: 'archive', style: 'tar', needOne: ['-c','-x','-t','-r','-u','-d','-A','--delete','--test-label'], args: (x) => (x.has('-x', '-t') ? '取り出すもの:path*' : 'まとめるもの:path*'), opts: o('-c --create, -x --extract --get, -t --list, -f --file =v, -v --verbose, -z --gzip --gunzip --ungzip, -j --bzip2, -J --xz, -C --directory =v, --exclude =v, -a --auto-compress, -p --preserve-permissions --same-permissions, --strip-components =v, --zstd, --lzma, -Z --compress --uncompress, -r --append, -u --update, -d --diff --compare, -A --catenate --concatenate, --delete, -k --keep-old-files, --skip-old-files, --keep-newer-files, --overwrite, -h --dereference, -O --to-stdout, -T --files-from =v, -X --exclude-from =v, -P --absolute-names, -W --verify, -w --interactive --confirmation, -m --touch, -I --use-compress-program =v, -g --listed-incremental =v, -N --newer --after-date =v, --wildcards, --same-owner, --no-same-owner, --numeric-owner, --remove-files, --one-file-system, --owner =v, --group =v, --force-local, -S --sparse, -U --unlink-first, -i --ignore-zeros, -B --read-full-records, -R --block-number, -l --check-links, -n --seek, -o, -s --same-order --preserve-order, -F --info-script --new-volume-script =v:script, -H --format =v, -K --starting-file =v, -L --tape-length =v, -M --multi-volume, -V --label =v, -b --blocking-factor =v, --record-size =v, -G --incremental, --acls, --no-acls, --xattrs, --no-xattrs, --xattrs-include =v, --xattrs-exclude =v, --selinux, --no-selinux, --transform --xform =v, --show-transformed-names --show-stored-names, --one-top-level [=v], --exclude-vcs, --exclude-vcs-ignores, --exclude-backups, --exclude-caches, --exclude-caches-all, --exclude-caches-under, --exclude-ignore =v, --exclude-ignore-recursive =v, --exclude-tag =v, --exclude-tag-all =v, --exclude-tag-under =v, --no-wildcards, --wildcards-match-slash, --no-wildcards-match-slash, --anchored, --no-anchored, --ignore-case, --no-ignore-case, --no-recursion, --recursion, --no-same-permissions, --no-overwrite-dir, --overwrite-dir, --keep-directory-symlink, --recursive-unlink, --delay-directory-restore, --no-delay-directory-restore, --hard-dereference, --null, --no-null, --verbatim-files-from, --add-file =v, --ignore-failed-read, --ignore-command-error, --sort =v, --mode =v, --mtime =v, --clamp-mtime, --owner-map =v, --group-map =v, --newer-mtime =v, --atime-preserve [=v], --backup [=v], --suffix =v, --to-command =v:script, --checkpoint [=v], --checkpoint-action =v, --totals [=v], --full-time, --utc, --quoting-style =v, --index-file =v, --warning =v, --show-omitted-dirs, --show-defaults, --test-label, --occurrence [=v], --check-device, --no-check-device, --level =v, --lzip, --lzop, --no-auto-compress, --rsh-command =v, --rmt-command =v, --posix, --old-archive --portability, --pax-option =v, --restrict') });
  add('bsdtar', { cat: 'archive', style: 'tar', needOne: ['-c','-x','-t','-r','-u'], args: (x) => (x.has('-x', '-t') ? '取り出すもの:pattern*' : 'まとめるもの:path*'), opts: o('-c --create, -x --extract, -t --list, -f --file =v, -v --verbose, -C --cd --directory =v, -z --gzip --gunzip, -j -y --bzip2 --bzip --bunzip2, -J --xz, -a --auto-compress, --exclude =v, --include =v, --strip-components =v, -k --keep-old-files, --keep-newer-files, -r --append, -u --update, -O --to-stdout, -p --preserve-permissions --insecure, -P --absolute-paths, -T -I --files-from =v, -X --exclude-from =v, -L -h --dereference, -H, -w --interactive --confirmation, -m --modification-time, -q --fast-read, -s =v, -n --norecurse --no-recursion, -U --unlink --unlink-first, --format =v, --options =v, --passphrase =v, --zstd, --lz4, --lzma, --lzop, --lrzip, -Z --compress --uncompress, --use-compress-program =v, -S, -B --read-full-blocks, -b --block-size =v, -l --check-links, -o, --acls, --no-acls, --xattrs, --no-xattrs, --fflags, --no-fflags, --mac-metadata, --no-mac-metadata, --exclude-vcs, --same-owner, --no-same-owner, --no-same-permissions, --numeric-owner, --uid =v, --gid =v, --uname =v, --gname =v, --one-file-system, --newer =v, --newer-mtime =v, --newer-than =v, --newer-mtime-than =v, --older =v, --older-mtime =v, --older-than =v, --older-mtime-than =v, --nodump, --null, --ignore-zeros, --posix, --read-sparse, --no-read-sparse, --safe-writes, --no-safe-writes, --totals, --chroot, --clear-nochange-fflags, --hfsCompression, --nopreserveHFSCompression') });
  add('gzip', { cat: 'archive', args: 'ファイル:path*', opts: o('-k --keep, -d --decompress --uncompress, -c --stdout --to-stdout, -f --force, -v --verbose, -r --recursive, -l --list, -t --test, -1 --fast, -9 --best, -2, -3, -4, -5, -6, -7, -8, -n --no-name, -N --name, -q --quiet, -S --suffix =v, -a --ascii, -L --license, --rsyncable, --synchronous') });
  add('gunzip', { cat: 'archive', args: 'ファイル:path*', opts: o('-k --keep, -d --decompress --uncompress, -c --stdout --to-stdout, -f --force, -v --verbose, -r --recursive, -l --list, -t --test, -1 --fast, -9 --best, -2, -3, -4, -5, -6, -7, -8, -n --no-name, -N --name, -q --quiet, -S --suffix =v, -a --ascii, -L --license, --rsyncable, --synchronous') });
  add('zcat', { args: 'ファイル:path*', opts: o('-f --force') });
  add('bzip2', { cat: 'archive', args: 'ファイル:path*', opts: o('-k --keep, -d --decompress, -c --stdout, -f --force, -v --verbose, -t --test, -q --quiet, -9 --best, -1 --fast') });
  add('bunzip2', { cat: 'archive', args: 'ファイル:path*', opts: o('-k --keep, -f --force, -c --stdout, -v --verbose, -d --decompress') });
  add('xz', { cat: 'archive', args: 'ファイル:path*', opts: o('-k --keep, -d --decompress --uncompress, -c --stdout --to-stdout, -T --threads =v, -v --verbose, -l --list, -f --force, -z --compress, -t --test, -e --extreme, -q --quiet, -0, -1, -2, -3, -4, -5, -6, -7, -8, -9, --best, --fast, --block-size =v, -C --check =v, --files [=v], --files0 [=v], -F --format =v, --ignore-check, --info-memory, -H --long-help, -M --memlimit --memory =v, --memlimit-compress =v, --memlimit-decompress =v, --no-adjust, --no-sparse, -Q --no-warn, --robot, --single-stream, -S --suffix =v') });
  add('unxz', { cat: 'archive', args: 'ファイル:path*', opts: o('-k --keep, -f --force, -c --stdout, -v --verbose') });
  add('zip', { cat: 'archive', longNames: true, args: 'zipファイル:path まとめるもの:path*', opts: o('-r --recurse-paths, -e --encrypt, -x --exclude =v:patterns, -j --junk-paths, -q --quiet, -v --verbose, -u --update, -f --freshen, -m --move, -d --delete, -P --password =v, -y --symlinks, -T --test, -s --split-size =v, -0, -1, -9, -i --include =v:patterns, -@ --names-stdin, -A --adjust-sfx, -F --fix, -FF --fixfix, -FS --filesync, -FI --fifo, -D --no-dir-entries, -DF --difference-archive, -J --junk-sfx, -O --output-file =v, -R --recurse-patterns, -U --copy-entries, -X --no-extra, -Z --compression-method =v, -b --temp-path =v, -c --entry-comments, -dc --display-counts, -dg --display-globaldots, -db --display-bytes, -du --display-usize, -ds --dot-size =v, -g --grow, -ic --ignore-case, -k --DOS-names, -l --to-crlf, -ll --from-crlf, -la --log-append, -lf --logfile-path =v, -li --log-info, -MM --must-match, -n --suffixes =v, -nw --no-wild, -o --latest-time, -p --paths, -sf --show-files, -so --show-options, -sc --show-command, -sp --split-pause, -t --from-date =v, -tt --before-date =v, -UN --unicode =v, -w --VMS-versions, -ws --wild-stop-dirs, -z --archive-comment, -L --license, -h2 --more-help, -TT --unzip-command =v:script') });
  add('unzip', { cat: 'archive', args: 'zipファイル:path 取り出すもの:path*', opts: o('-l, -d =v, -o, -n, -q, -t, -j, -u, -p, -c, -f, -z, -Z, -L, -1, -C, -P =v, -x =v:patterns, -v, -O =v, -a, -K, -X, -D, -B, -M, -U, -W, -:, -^, -b, -T, -V, -I =v') });
  add('zstd', { cat: 'archive', shortOptional: ['-b'], args: 'ファイル:path*', opts: o('-d --decompress --uncompress, -c --stdout, -o =v, -T =v, --rm, -f --force, -k --keep, -r, -t --test, -l --list, -v --verbose, -q --quiet, -D =v, -z --compress, --adapt [=v], -C --check, --no-check, --content-size, --no-content-size, --no-dictID, --fast [=v], --filelist =v, --format =v, --long [=v], -M --memory =v, --output-dir-flat =v, --output-dir-mirror =v, --patch-from =v, --no-progress, --rsyncable, --single-thread, --sparse, --no-sparse, --train, --maxdict =v, --ultra, -b [=v]') });
  add('install', { args: '元:path+ 先:path', opts: o('-m --mode =v, -o --owner =v, -g --group =v, -d --directory, -D, -b, -v --verbose, -t --target-directory =v, -p --preserve-timestamps') });
  add('rename', { args: '変え方 ファイル:path+', opts: o('-n --nono, -v --verbose, -f --force') });
  add('mkfifo', { args: '名前:path+', opts: o('-m --mode =v') });
  add('fallocate', { args: 'ファイル:path', opts: o('-l --length =v, -o --offset =v, -d --dig-holes') });
  add('ncdu', { args: '場所:path?', opts: o('-x --one-file-system, -r, --exclude =v, -o =v, -f =v') });
  add('updatedb', {});
  add('cat', { args: 'ファイル:path*', opts: o('-n --number, -b --number-nonblank, -A --show-all, -s --squeeze-blank, -E --show-ends, -T --show-tabs, -v --show-nonprinting, -e, -t, -u') });
  add('tac', { args: 'ファイル:path*', opts: o('-s --separator =v') });
  add('nl', { args: 'ファイル:path*', opts: o('-b --body-numbering =v, -w --number-width =v, -s --number-separator =v, -v --starting-line-number =v') });
  add('less', { plus: '開いたときに、`{v}` を less の中で打ったのと同じことをする（`+F` は増えた分を表示し続け、`+G` は最後へ移る）', args: 'ファイル:path*', opts: o('-N --LINE-NUMBERS, -S --chop-long-lines, -R --RAW-CONTROL-CHARS, -i --ignore-case, -F --quit-if-one-screen, -X --no-init, -I --IGNORE-CASE, -n --line-numbers, -p --pattern =v, -s --squeeze-blank-lines, -g --hilite-search, -M --LONG-PROMPT, -V --version, -m --long-prompt, -r --raw-control-chars, -E --QUIT-AT-EOF, -x --tabs =v, -G --HILITE-SEARCH, -e --quit-at-eof, -K --quit-on-intr, -J --status-column, -W --HILITE-UNREAD, -w --hilite-unread, -a --search-skip-screen, -c --clear-screen, -f --force, -j --jump-target =v, -P --prompt =v, -q --quiet --silent, -Q --QUIET --SILENT, -t --tag =v, -T --tag-file =v, -u --underline-special, -U --UNDERLINE-SPECIAL, -y --max-forw-scroll =v, -h --max-back-scroll =v, -z --window =v, -b --buffers =v, -B --auto-buffers, -A --SEARCH-SKIP-SCREEN, -L --no-lessopen, -o --log-file =v, -O --LOG-FILE =v, -~ --tilde, -# --shift =v, --mouse, --wheel-lines =v, --follow-name, --incsearch, --use-color, --save-marks, --file-size, --header =v, --line-num-width =v, --no-keypad, --no-histdups, --lesskey-file =v, --lesskey-src =v, --rscroll =v, --intr =v') });
  add('more', { args: 'ファイル:path*', opts: o('-d --silent, -s --squeeze, -f --logical, -l --no-pause, -c --print-over, -p --clean-print, -e --exit-on-eof, -u --plain, -n --lines =v') });
  add('head', { numUnit: true, num: '最初の {v} 行を表示する（古い書き方。-n {v} と同じ）', args: 'ファイル:path*', opts: o('-n --lines =v, -c --bytes =v, -q --quiet --silent, -v --verbose, -z --zero-terminated') });
  add('tail', { numUnit: true, num: '最後の {v} 行を表示する（古い書き方。-n {v} と同じ）', plus: '{v} 行目から最後までを表示する（古い書き方。-n +{v} と同じ）', plusFirst: true, args: 'ファイル:path*', opts: o('-f --follow [=v], -n --lines =v, -F, -c --bytes =v, -q --quiet --silent, -v --verbose, -s --sleep-interval =v, --pid =v, --retry, -z --zero-terminated, --max-unchanged-stats =v') });
  add('wc', { args: 'ファイル:path*', opts: o('-l --lines, -w --words, -c --bytes, -m --chars, -L --max-line-length, --files0-from =v, --total =v') });
  add('grep', { num: '合った行の前後 {v} 行も表示する', args: (x) => (x.has('-e', '-f') ? '調べるファイル:path*' : 'パターン:pattern 調べるファイル:path*'), opts: o('-i --ignore-case, -v --invert-match, -r --recursive, -n --line-number, -E --extended-regexp, -l --files-with-matches, -c --count, -o --only-matching, -w --word-regexp, -F --fixed-strings, -A --after-context =v, -B --before-context =v, -C --context =v, -q --quiet --silent, --include =v, --exclude =v, --exclude-dir =v, -R --dereference-recursive, -e --regexp =v, -f --file =v, -P --perl-regexp, -G --basic-regexp, -x --line-regexp, -L --files-without-match, -m --max-count =v, -h --no-filename, -H --with-filename, -s --no-messages, -a --text, -I, -b --byte-offset, -z --null-data, -Z --null, -y, --color --colour [=v], --line-buffered, --binary-files =v, -T --initial-tab, -U --binary, -D --devices =v, -d --directories =v, --exclude-from =v, --group-separator =v, --no-group-separator, --label =v, --no-ignore-case') });
  add('egrep', { num: '合った行の前後 {v} 行も表示する', args: (x) => (x.has('-e', '-f') ? '調べるファイル:path*' : 'パターン:pattern 調べるファイル:path*'), opts: o('-i --ignore-case, -v --invert-match, -r --recursive, -n --line-number, -E --extended-regexp, -l --files-with-matches, -c --count, -o --only-matching, -w --word-regexp, -F --fixed-strings, -A --after-context =v, -B --before-context =v, -C --context =v, -q --quiet --silent, --include =v, --exclude =v, --exclude-dir =v, -R --dereference-recursive, -e --regexp =v, -f --file =v, -P --perl-regexp, -G --basic-regexp, -x --line-regexp, -L --files-without-match, -m --max-count =v, -h --no-filename, -H --with-filename, -s --no-messages, -a --text, -I, -b --byte-offset, -z --null-data, -Z --null, -y, --color --colour [=v], --line-buffered, --binary-files =v, -T --initial-tab, -U --binary, -D --devices =v, -d --directories =v, --exclude-from =v, --group-separator =v, --no-group-separator, --label =v, --no-ignore-case') });
  add('fgrep', { num: '合った行の前後 {v} 行も表示する', args: (x) => (x.has('-e', '-f') ? '調べるファイル:path*' : 'パターン:pattern 調べるファイル:path*'), opts: o('-i --ignore-case, -v --invert-match, -r --recursive, -n --line-number, -E --extended-regexp, -l --files-with-matches, -c --count, -o --only-matching, -w --word-regexp, -F --fixed-strings, -A --after-context =v, -B --before-context =v, -C --context =v, -q --quiet --silent, --include =v, --exclude =v, --exclude-dir =v, -R --dereference-recursive, -e --regexp =v, -f --file =v, -P --perl-regexp, -G --basic-regexp, -x --line-regexp, -L --files-without-match, -m --max-count =v, -h --no-filename, -H --with-filename, -s --no-messages, -a --text, -I, -b --byte-offset, -z --null-data, -Z --null, -y, --color --colour [=v], --line-buffered, --binary-files =v, -T --initial-tab, -U --binary, -D --devices =v, -d --directories =v, --exclude-from =v, --group-separator =v, --no-group-separator, --label =v, --no-ignore-case') });
  add('zgrep', { num: '合った行の前後 {v} 行も表示する', args: (x) => (x.has('-e', '-f') ? '調べるファイル:path*' : 'パターン:pattern 調べるファイル:path*'), opts: o('-i --ignore-case, -v --invert-match, -r --recursive, -n --line-number, -E --extended-regexp, -l --files-with-matches, -c --count, -o --only-matching, -w --word-regexp, -F --fixed-strings, -A --after-context =v, -B --before-context =v, -C --context =v, -q --quiet --silent, --include =v, --exclude =v, --exclude-dir =v, -R --dereference-recursive, -e --regexp =v, -f --file =v, -P --perl-regexp, -G --basic-regexp, -x --line-regexp, -L --files-without-match, -m --max-count =v, -h --no-filename, -H --with-filename, -s --no-messages, -a --text, -I, -b --byte-offset, -z --null-data, -Z --null, -y, --color --colour [=v], --line-buffered, --binary-files =v, -T --initial-tab, -U --binary, -D --devices =v, -d --directories =v, --exclude-from =v, --group-separator =v, --no-group-separator, --label =v, --no-ignore-case') });
  add('sed', { shortOptional: ['-i'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
      const { bad, why, opened: all } = sedRead(info);
      const opened = all.filter(spoiled);
      if (!why && bad !== 'L') return '';
      const said = bad === 'L' ? `編集の命令 ${C('L')} は、今の sed では使えないので、エラーに` : `編集の内容の誤り（${why}）で、エラーに`;
      // w の書き込み先は、誤りを見つける前に開くので、元の中身が消える
      return opened.length ? `${said}なり、${bad === 'L' ? 'そこで止まる' : '編集はしない'}。ただし、書き込み先の ${opened.map(C).join('、')} は、元の中身が消える（なければ、新しくできる）` : `${said}なり、${bad === 'L' ? 'そこで止まる' : '何もしない'}`;
    }, args: (x) => (x.has('-e', '-f') ? 'ファイル:path*' : '編集の内容:sed ファイル:path*'), opts: o('-i --in-place [=v], -n --quiet --silent, -E -r --regexp-extended, -e --expression =v, -f --file =v, -s --separate, -u --unbuffered, -z --null-data, --posix, -l --line-length =v, --debug, --sandbox, --follow-symlinks') });
  add('awk gawk mawk nawk', { style: 'posix', args: (x) => (x.has('-f') ? '読むファイル:path*' : 'プログラム:awk 読むファイル:path*'), opts: o('-F --field-separator =v, -v --assign =v, -f --file =v, -i --include =v') });
  add('sort', { fail: (info, C) => {
    const all = info.opts.filter((o) => o.key === '-o' && o.value !== null);
    return all.some((o) => o.valueWord && o.valueWord.dynamic) || new Set(all.map((o) => o.value)).size < 2 ? '' : `書き込み先の ${C('-o')} を 2 つ以上書いているので、エラーになり、何もしない`;
  }, args: 'ファイル:path*', opts: o('-n --numeric-sort, -r --reverse, -k --key =v, -t --field-separator =v, -u --unique, -h --human-numeric-sort, -V --version-sort, -o --output =v, -f --ignore-case, -b --ignore-leading-blanks, -g --general-numeric-sort, -M --month-sort, -R --random-sort, -s --stable, -c --check [=v], -m --merge, -z --zero-terminated, -d --dictionary-order, -S --buffer-size =v, -T --temporary-directory =v, --parallel =v, -i --ignore-nonprinting, --sort =v, --debug, --files0-from =v, --random-source =v, --compress-program =v, --batch-size =v') });
  add('uniq', { args: '読むファイル:path? 書くファイル:path?', opts: o('-c --count, -d --repeated, -u --unique, -i --ignore-case, -D, -f --skip-fields =v, -s --skip-chars =v, -w --check-chars =v, -z --zero-terminated, --all-repeated [=v], --group [=v]') });
  add('cut', { args: 'ファイル:path*', opts: o('-d --delimiter =v, -f --fields =v, -c --characters =v, -b --bytes =v, -s --only-delimited, --complement, --output-delimiter =v, -z --zero-terminated, -n') });
  add('tr', { args: (x) => (x.has('-d') && !x.has('-s') ? '消す文字:trset' : x.has('-s') && !x.has('-d') ? '元の文字:trset 変える文字:trset?' : '元の文字:trset 変える文字:trset'), opts: o('-d --delete, -s --squeeze-repeats, -c -C --complement, -t --truncate-set1') });
  add('paste', { args: 'ファイル:path*', opts: o('-d --delimiters =v, -s --serial') });
  add('join', { args: '1つ目のファイル:path 2つ目のファイル:path', opts: o('-t =v, -1 =v, -2 =v, -a =v, -v =v, -i --ignore-case, -o =v, -e =v') });
  add('column', { args: 'ファイル:path*', opts: o('-t --table, -s --separator =v, -o --output-separator =v, -N --table-columns =v, -J --json') });
  add('tee', { args: 'ファイル:path*', opts: o('-a --append, -i --ignore-interrupts, -p, --output-error [=v]') });
  add('xargs', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-0 --null, -I =v, -n --max-args =v, -P --max-procs =v, -t --verbose, -r --no-run-if-empty, -p --interactive, -d --delimiter =v, -L =v, -a --arg-file =v, -s --max-chars =v, -x --exit, -E =v, -o --open-tty, --show-limits, --process-slot-var =v') });
  add('diff', { args: '比べる元:path 比べる先:path', opts: o('-u, -r --recursive, -q --brief, -i --ignore-case, -w --ignore-all-space, -b --ignore-space-change, -B --ignore-blank-lines, -y --side-by-side, -U =v, --unified [=v], -d --minimal, -p --show-c-function, -e --ed, -E --ignore-tab-expansion, -I --ignore-matching-lines =v, -N --new-file, -s --report-identical-files, -c, -a --text, -x --exclude =v, -W --width =v, --suppress-common-lines, --strip-trailing-cr, --color [=v], --label =v, -n --rcs, --normal, -T --initial-tab, -t --expand-tabs, --tabsize =v, -Z --ignore-trailing-space, -l --paginate, -F --show-function-line =v, -D --ifdef =v, -S --starting-file =v, -X --exclude-from =v, --from-file =v, --to-file =v, --unidirectional-new-file, --no-dereference, --ignore-file-name-case, --no-ignore-file-name-case, --left-column, --suppress-blank-empty, --line-format =v, --horizon-lines =v, --speed-large-files, --palette =v') });
  add('cmp', { args: '1つ目のファイル:path 2つ目のファイル:path', opts: o('-s --quiet --silent, -l --verbose, -n --bytes =v') });
  add('comm', { args: '1つ目のファイル:path 2つ目のファイル:path', opts: o('-1, -2, -3') });
  add('patch', { cat: 'dev', args: '直すファイル:path? パッチ:path?', opts: o('-p --strip =v, -R --reverse, -i --input =v, --dry-run, -b --backup, -d --directory =v, -N --forward, -o --output =v, -E --remove-empty-files, -f --force, -s --silent --quiet') });
  add('split', { args: 'ファイル:path? 名前の始まり?', opts: o('-l --lines =v, -b --bytes =v, -n --number =v, -d, -a --suffix-length =v, -C --line-bytes =v, --additional-suffix =v') });
  add('factor', { args: '素因数分解する数*', opts: o('-h --exponents') });
  add('seq', { numericArgs: true, args: '数:num+', opts: o('-w --equal-width, -s --separator =v, -f --format =v') });
  add('rev', { args: 'ファイル:path*' });
  add('shuf', { fail: (info, C) => {
    const all = info.opts.filter((o) => o.key === '-o' && o.value !== null);
    return all.some((o) => o.valueWord && o.valueWord.dynamic) || new Set(all.map((o) => o.value)).size < 2 ? '' : `書き込み先の ${C('-o')} を 2 つ以上書いているので、エラーになり、何もしない`;
  }, args: 'ファイル:path?', opts: o('-n --head-count =v, -e --echo, -i --input-range =v, -r --repeat, -o --output =v, -z --zero-terminated, --random-source =v') });
  add('fold', { args: 'ファイル:path*', opts: o('-w --width =v, -s --spaces, -b --bytes') });
  add('od', { args: 'ファイル:path*', opts: o('-t --format =v, -A --address-radix =v, -c, -x, -b, -d, -o, -s, -a, -i, -l, -f, -w --width [=v], --endian =v, -N --read-bytes =v, -j --skip-bytes =v, -v --output-duplicates') });
  add('xxd', { longNames: true, args: 'ファイル:path? 書くファイル:path?', opts: o('-r, -p -ps -plain, -l -len =v, -s =v, -c -cols =v, -g =v, -u, -i, -b') });
  add('base64', { args: 'ファイル:path?', opts: o('-d --decode, -w --wrap =v, -i --ignore-garbage') });
  add('md5sum', { args: 'ファイル:path*', opts: o('-c --check, -b --binary, -t --text, --quiet, --status') });
  add('sha1sum', { args: 'ファイル:path*', opts: o('-c --check, -b --binary, -t --text, --quiet, --status') });
  add('sha256sum', { args: 'ファイル:path*', opts: o('-c --check, -b --binary, -t --text, --quiet, --status') });
  add('sha512sum', { args: 'ファイル:path*', opts: o('-c --check, -b --binary, -t --text, --quiet, --status') });
  add('jq', { pairAfter: ['--arg','--argjson','--slurpfile','--rawfile'], args: (x) => (x.has('-f') ? 'ファイル:path*' : 'フィルター:jq ファイル:path*'), opts: o('-r --raw-output, -c --compact-output, -s --slurp, -e --exit-status, -n --null-input, -S --sort-keys, -R --raw-input, -j --join-output, -a --ascii-output, -C --color-output, -M --monochrome-output, -f --from-file, --arg =v, --argjson =v, --slurpfile =v, --rawfile =v, --tab, --indent =v') });
  add('printf', { style: 'posix', args: '書式 値*', opts: o('-v =v') });
  add('echo', { style: 'posix', noDoubleDash: true, onlyKnown: true, args: '文字*', opts: o('-n, -e, -E') });
  add('iconv', { args: 'ファイル:path*', opts: o('-f --from-code =v, -t --to-code =v, -o --output =v, -l --list, -c') });
  add('nkf', { longNames: true, args: 'ファイル:path*', opts: o('-w --utf8, -s --sjis, -e --euc, -j --jis, -g --guess, -Lu, -Lw, --overwrite [=v], -W, -S, -E, -x, --in-place [=v]') });
  add('dos2unix', { args: 'ファイル:path*', opts: o('-n --newfile, -k --keepdate, -i --info [=v], -b --keep-bom, -q --quiet') });
  add('unix2dos', { args: 'ファイル:path*', opts: o('-n --newfile, -k --keepdate, -q --quiet') });
  add('expand', { args: 'ファイル:path*', opts: o('-t --tabs =v, -i --initial') });
  add('unexpand', { args: 'ファイル:path*', opts: o('-t --tabs =v, -a --all, --first-only') });
  add('fmt', { args: 'ファイル:path*', opts: o('-w --width =v, -s --split-only, -u --uniform-spacing, -t --tagged-paragraph') });
  add('strings', { args: 'ファイル:path+', opts: o('-n --bytes =v, -a --all, -t --radix =v, -e --encoding =v') });
  add('hexdump hd', { args: 'ファイル:path*', opts: o('-C --canonical, -n --length =v, -s --skip =v, -v --no-squeezing, -e --format =v') });
  add('cksum', { args: 'ファイル:path*', opts: o('-a --algorithm =v, -c --check') });
  add('sha224sum sha384sum b2sum', { args: 'ファイル:path*', opts: o('-c --check, --quiet, --status') });
  add('csplit', { args: 'ファイル:path 分ける所+', opts: o('-f --prefix =v, -n --digits =v, -z --elide-empty-files, -s --quiet --silent, -k --keep-files') });
  add('numfmt', { args: '数*', opts: o('--to =v, --from =v, --field =v, -d --delimiter =v, --grouping, --suffix =v') });
  add('envsubst', { args: '対象の変数?', opts: o('-v --variables') });
  add('xmllint', { longNames: true, args: 'ファイル:path*', opts: o('--format, --noout, --xpath =v, --html, --schema =v, --dtdvalid =v, --output =v, --encode =v, --recover') });
  add('parallel', { style: 'posix', nest: (x) => (x.has('--dry-run', '--minversion') ? undefined : 0), nestString: true, nestUntil: /^:::/, args: '実行するコマンド:cmd', opts: o('-j --jobs =v, -0 --null, --dry-run, --bar, -k --keep-order, -n --max-args =v, --halt =v, --minversion =v, --joblog =v, --progress, -a --arg-file =v, -C --colsep =v, --tag') });
  add('pv', { args: 'ファイル:path*', opts: o('-s --size =v, -L --rate-limit =v, -p --progress, -t --timer, -e --eta, -r --rate, -b --bytes, -l --line-mode, -N --name =v, -I --fineta, -a --average-rate, -8 --bits, -T --buffer-percent, -A --last-written =v, -F --format =v, -n --numeric, -q --quiet, -W --wait, -D --delay-start =v, -0 --null, -i --interval =v, -m --average-rate-window =v, -w --width =v, -H --height =v, -f --force, -c --cursor, -B --buffer-size =v, -C --no-splice, -E --skip-errors, -Z --error-skip-block =v, -S --stop-at-size, -Y --sync, -K --direct-io, -X --discard, -d --watchfd =v, -R --remote =v, -P --pidfile =v') });
  add('sdiff', { args: 'ファイル1:path ファイル2:path', opts: o('-s --suppress-common-lines, -w --width =v, -b --ignore-space-change, -i --ignore-case, -o --output =v') });
  add('diff3', { args: '自分の:path 元の:path 相手の:path', opts: o('-m --merge, -e --ed, -A --show-all, -L --label =v') });
  add('zdiff', { args: 'ファイル1:path ファイル2:path?', opts: o('-u, -q') });
  add('rg', { args: 'パターン:pattern 場所:path*', opts: o('-i --ignore-case, -n --line-number, -l --files-with-matches, -t --type =v, -g --glob =v, -F --fixed-strings, -w --word-regexp, -v --invert-match, -c --count, -o --only-matching, -A --after-context =v, -B --before-context =v, -C --context =v, -e --regexp =v, -S --smart-case, -. --hidden, -u --unrestricted, --no-ignore, --files, -r --replace =v, -f --file =v, -z --search-zip, --pre =v, --pre-glob =v, -s --case-sensitive, --crlf, -E --encoding =v, --engine =v, -x --line-regexp, -m --max-count =v, --mmap, -U --multiline, --multiline-dotall, --no-unicode, --null-data, -P --pcre2, --stop-on-nonmatch, -a --text, -j --threads =v, --binary, -L --follow, --glob-case-insensitive, --iglob =v, --ignore-file =v, --max-depth =v, --max-filesize =v, --no-ignore-vcs, --no-ignore-dot, --no-ignore-parent, --no-ignore-global, --no-require-git, --one-file-system, -T --type-not =v, --type-add =v, --type-list, --block-buffered, --line-buffered, -b --byte-offset, --color =v, --colors =v, --column, --context-separator =v, --heading, --no-heading, --include-zero, -N --no-line-number, -M --max-columns =v, --max-columns-preview, -0 --null, --passthru, -p --pretty, -q --quiet, --sort =v, --sortr =v, --trim, --vimgrep, -H --with-filename, -I --no-filename, --count-matches, --files-without-match, --json, --debug, --no-messages, --stats, --no-config') });
  add('fd fdfind', { nestAfter: ['-x','-X'], args: 'パターン:pattern? 場所:path*', opts: o('-t --type =v, -e --extension =v, -H --hidden, -I --no-ignore, -d --max-depth =v, -E --exclude =v, -g --glob, -a --absolute-path, -x --exec, -X --exec-batch, -l --list-details, -u --unrestricted, --no-ignore-vcs, --no-ignore-parent, --no-require-git, -s --case-sensitive, -i --ignore-case, --regex, -F --fixed-strings, --and =v, -L --follow, -p --full-path, -0 --print0, --max-results =v, -1, -q --quiet, --show-errors, --strip-cwd-prefix, --one-file-system --mount --xdev, --min-depth =v, --exact-depth =v, --prune, --ignore-file =v, -c --color =v, -j --threads =v, -S --size =v, --changed-within --newer --change-newer-than =v, --changed-before --older --change-older-than =v, -o --owner =v, --base-directory =v, --search-path =v, --path-separator =v, --batch-size =v') });
  add('zless zmore', { args: 'ファイル:path+' });
  add('bzcat', { args: 'ファイル:path*' });
  add('xzcat', { args: 'ファイル:path*' });
  add('7z 7za', { cat: 'archive', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    // -sae、-saa、-sas は、名前の付け方を選ぶ 1 つのオプションで、2 つ書くとエラーになる（7-Zip 23.01 で確かめた）
    const two = info.items.filter((/** @type {any} */ i) => i.word && /^-sa[aes]$/i.test(i.word.value)).map((/** @type {any} */ i) => C(i.word.text));
    return two.length > 1 ? `${two[0]} と ${two[1]} は、どちらか 1 つしか書けないので、エラーになり、何もしない` : '';
  }, style: 'long', glued: ['-o','-p','-mx=','-t'], args: '操作 アーカイブ:path 入れるもの:path*', opts: o('-o =v, -p [=v], -y, -r, -mx= =v, -t =v, -sae, -saa') });
  add('cpio', { cat: 'archive', args: 'パターン:pattern*', opts: o('-i --extract, -o --create, -t --list, -d --make-directories, -v --verbose, -p --pass-through, -m --preserve-modification-time, -u --unconditional, -H --format =v, -0 --null, -a --reset-access-time, -A --append, -B, --block-size =v, -c, -C --io-size =v, -E --pattern-file =v, -f --nonmatching, -F --file =v, -I =v, -O =v, --force-local, -l --link, -L --dereference, -n --numeric-uid-gid, --no-absolute-filenames, --no-preserve-owner, --only-verify-crc, --quiet, -r --rename, -R --owner =v, --sparse, --to-stdout, -V --dot') });
  add('ps', { style: 'ps', opts: o('a, u, x, -e -A, -f, f, -u -U U --user =v, -p p --pid =v, -o o --format =v, --sort =v, -C =v, -l, -F, -H, -L, -T, -a, -d, -w w, -t t --tty =v, l, e, -j, j, m, --ppid =v, --forest, --no-headers --no-heading, -h h') });
  add('top', { opts: o('-b, -n =v, -d =v, -u -U =v, -p =v, -o =v, -c, -H, -i, -O, -w --width [=v], -e --scale-task-mem =v, -E --scale-summary-mem =v, -1 --single-cpu-toggle, -S --accum-time-toggle, -s --secure-mode, -h -V --version') });
  add('pgrep', { args: 'パターン:pattern?', opts: o('-f --full, -l --list-name, -a --list-full, -u --euid =v, -c --count, -n --newest, -o --oldest, -v --inverse, -x --exact, -i --ignore-case, -P --parent =v, -t --terminal =v, -d --delimiter =v, -G --group =v, -U --uid =v, -g --pgroup =v, -s --session =v, -r --runstates =v, -O --older =v, -F --pidfile =v, -L --logpidfile, -A --ignore-ancestors, -w --lightweight, --ns =v, --nslist =v, --cgroup =v') });
  add('pstree', { args: '番号かユーザー?', opts: o('-p --show-pids, -a --arguments, -s --show-parents, -u --uid-changes, -c --compact-not, -g --show-pgids, -h --highlight-all, -H --highlight-pid =v, -l --long, -n --numeric-sort, -t --thread-names, -T --hide-threads, -V --version') });
  add('pkill', { signal: true, args: 'パターン:pattern?', opts: o('-f --full, -u --euid =v, -x --exact, --signal =v, -e --echo, -n --newest, -o --oldest, -i --ignore-case, -c --count, -P --parent =v, -t --terminal =v, -G --group =v, -U --uid =v, -g --pgroup =v, -s --session =v, -r --runstates =v, -O --older =v, -F --pidfile =v, -L --logpidfile, -A --ignore-ancestors, -q --queue =v, --ns =v, --nslist =v, --cgroup =v, -H --require-handler') });
  add('kill', { signal: true, args: 'プロセスの番号*', opts: o('-s --signal =v, -l --list [=v], -n =v, -L --table, -q --queue =v') });
  add('killall', { signal: true, args: '名前+', opts: o('-s --signal =v, -i --interactive, -u --user =v, -w --wait, -I --ignore-case, -r --regexp, -e --exact, -q --quiet, -v --verbose') });
  add('nohup', { style: 'posix', nest: 0, args: '実行するコマンド:cmd' });
  add('nice', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-n --adjustment =v') });
  add('ionice', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-c --class =v, -n --classdata =v, -p --pid =v') });
  add('gosu su-exec', { style: 'posix', nest: 1, args: 'ユーザー 実行するコマンド:cmd' });
  add('setpriv', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('--reuid =v, --regid =v, --ruid =v, --euid =v, --rgid =v, --egid =v, --clear-groups, --groups =v, --init-groups, --keep-groups, --inh-caps =v, --ambient-caps =v, --bounding-set =v, --no-new-privs, --reset-env, --pdeathsig =v, --securebits =v, --selinux-label =v, --apparmor-profile =v, -d --dump, --list-caps') });
  add('timeout', { style: 'posix', nest: 1, args: '時間:duration 実行するコマンド:cmd', opts: o('-s --signal =v, -k --kill-after =v, --preserve-status, --foreground, -v --verbose') });
  add('watch', { style: 'posix', nest: 0, nestString: true, args: '実行するコマンド:cmd', opts: o('-n --interval =v, -d --differences [=v], -t --no-title, -g --chgexit, -e --errexit, -b --beep, -c --color, -x --exec') });
  add('time', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-p --portability, -v --verbose, -f --format =v, -o --output =v, -a --append, -q --quiet') });
  add('free', { opts: o('-h --human, -m --mebi, -g --gibi, -s --seconds =v, -c --count =v, -t --total, -w --wide, -k --kibi, -b --bytes, -l --lohi, -L --line, -v --committed, --kilo, --mega, --giga, --tera, --peta, --tebi, --pebi, --si') });
  add('uptime', { opts: o('-p --pretty, -s --since') });
  add('vmstat', { args: '間隔の秒数:num? 表示する回数:num?', opts: o('-S --unit =v, -a --active, -d --disk, -s --stats, -w --wide, -t --timestamp') });
  add('lsof', { shortOptional: ['-i','-s','-r','-F','+L'], valueNext: ['-i','-s','-r','-F','+L'], args: 'ファイル:path*', opts: o('-i [=v], -p =v, -u =v, -c =v, -P, -n, -t, -a, +D =v, +d =v, -s [=v], +L [=v], -d =v, -R, -U, -l, -r [=v], -F [=v], +c =v, -w') });
  add('fuser', { signal: true, args: 'ファイルか番号/tcp:path+', opts: o('-k --kill, -v --verbose, -n --namespace =v, -m --mount, -i --interactive, -u --user') });
  add('jobs', { args: 'ジョブ*', opts: o('-l, -p, -r, -s') });
  add('fg', { args: 'ジョブ?' });
  add('bg', { args: 'ジョブ*' });
  add('disown', { args: 'ジョブ*', opts: o('-h, -a, -r') });
  add('wait', { args: 'ジョブか番号*', opts: o('-n') });
  add('sleep', { args: '待つ時間:duration+' });
  add('systemctl', { cat: 'service', globalAnywhere: true, opts: o('--now, --no-pager, -t --type =v, -l --full, --user, -a --all, --state =v, --failed, -n --lines =v, -q --quiet, -f --force, -H --host =v, -p --property =v, --no-block, --no-legend, --value, --system, --plain, --no-ask-password, --root =v, -s --signal =v, --after, --before, --reverse, --with-dependencies, -r --recursive, --runtime, --global, --fail, --job-mode =v, --dry-run, --wait, --show-transaction, -T, -P =v, -o --output =v, -M --machine =v, -i, --check-inhibitors =v, --no-wall, --message =v, --when =v, --no-reload, --no-warn, --kill-whom --kill-who =v, --kill-value =v, --what =v, --preset-mode =v, --firmware-setup, --boot-loader-entry =v, --reboot-argument =v, --image =v, --drop-in =v, --timestamp =v, --legend =v, --marked, --mkdir, --read-only, --show-types'), subs: {
    'status': { args: 'サービス*' },
    'start': { args: 'サービス*' },
    'stop': { args: 'サービス*' },
    'restart': { args: 'サービス*' },
    'reload': { args: 'サービス*' },
    'reload-or-restart': { args: 'サービス*' },
    'try-restart': { args: 'サービス*' },
    'enable': { args: 'サービス*' },
    'disable': { args: 'サービス*' },
    'mask': { args: 'サービス*' },
    'unmask': { args: 'サービス*' },
    'is-active': { args: 'サービス*' },
    'is-enabled': { args: 'サービス*' },
    'is-failed': { args: 'サービス*' },
    'daemon-reload': {},
    'list-units': { args: 'パターン:pattern*' },
    'list-unit-files': { args: 'パターン:pattern*' },
    'list-timers': { args: 'パターン:pattern*' },
    'list-sockets': { args: 'パターン:pattern*' },
    'list-jobs': { args: 'パターン:pattern*' },
    'is-system-running': {},
    'show-environment': {},
    'set-environment': { args: '変数=値+' },
    'unset-environment': { args: '変数+' },
    'import-environment': { args: '変数*' },
    'daemon-reexec': {},
    'try-reload-or-restart': { args: 'サービス*' },
    'reenable': { args: 'サービス*' },
    'preset': { args: 'サービス*' },
    'set-property': { args: 'サービス 設定=値+' },
    'help': { args: 'サービス*' },
    'halt': {},
    'hibernate': {},
    'hybrid-sleep': {},
    'rescue': {},
    'emergency': {},
    'default': {},
    'list-dependencies': { args: 'サービス*' },
    'cat': { args: 'サービス*' },
    'edit': { args: 'サービス*' },
    'show': { args: 'サービス*' },
    'reset-failed': { args: 'サービス*' },
    'kill': { args: 'サービス*' },
    'poweroff': {},
    'reboot': {},
    'suspend': {},
    'get-default': {},
    'set-default': { args: 'ターゲット' },
    'isolate': { args: 'ターゲット' },
    'clean': { args: 'サービス+', opts: o('--what =v') },
    'freeze': { args: 'サービス+' },
    'thaw': { args: 'サービス+' },
    'revert': { args: 'サービス+' },
    'soft-reboot': {},
    'whoami': { args: '番号*' },
  } });
  add('journalctl', { cat: 'service', shortOptional: ['-b','-n'], valueNextSigned: ['-b','--boot','-n','--lines'], args: '条件*', opts: o('-u --unit =v, -f --follow, -n --lines [=v], -b --boot [=v], -r --reverse, -p --priority =v, -S --since =v, -U --until =v, --no-pager, -e --pager-end, -x --catalog, -k --dmesg, -g --grep =v, -o --output =v, -t --identifier =v, -a --all, -q --quiet, --disk-usage, --vacuum-size =v, --vacuum-time =v, --vacuum-files =v, --rotate, --flush, --sync, --relinquish-var, --smart-relinquish-var, --header, --verify, -F --field =v, -N --fields, --list-boots, --user, -m --merge, -D --directory =v, --file =v, --root =v, --image =v, -M --machine =v, --namespace =v, --system, --user-unit =v, --facility =v, -c --cursor =v, --after-cursor =v, --cursor-file =v, --show-cursor, --case-sensitive [=v], --truncate-newline, --output-fields =v, --no-hostname, --no-full, -l --full, --no-tail, --utc, --force, --interval =v, --setup-keys, --verify-key =v, --list-catalog [=v], --dump-catalog [=v], --update-catalog') });
  add('service', { cat: 'service', args: 'サービス 操作 その他*', opts: o('--status-all') });
  add('shutdown', { cat: 'service', args: '時刻? 知らせる文*', opts: o('-r --reboot, -h, -c, -P --poweroff, -H --halt, -k, --no-wall') });
  add('reboot', { cat: 'service', opts: o('-f --force, -p --poweroff, --halt') });
  add('poweroff', { cat: 'service', opts: o('-f --force, --reboot, --halt') });
  add('halt', { cat: 'service', opts: o('-f --force, -p --poweroff, --reboot') });
  add('crontab', { cat: 'service', args: '予定のファイル:path?', opts: o('-l, -e, -r, -u =v, -i') });
  add('at', { cat: 'service', args: '日時+', opts: o('-f =v, -l, -d -r, -c, -q =v, -m, -t =v') });
  add('dmesg', { cat: 'service', opts: o('-T --ctime, -w --follow, -H --human, -l --level =v, -n --console-level =v, -D --console-off, -E --console-on, -W --follow-new, -C --clear, -c --read-clear, -k --kernel, -x --decode') });
  add('sudo', { style: 'posix', nest: (x) => (x.has('-l', '-e') ? undefined : 0), nestAssign: true, args: (x) => (x.has('-l') ? '調べるコマンド? その引数*' : x.has('-e') ? 'ファイル:path+' : '実行するコマンド:cmd'), opts: o('-u --user =v, -i --login, -E --preserve-env [=v], -s --shell, -l --list, -b --background, -n --non-interactive, -S --stdin, -k --reset-timestamp, -K --remove-timestamp, -v --validate, -H --set-home, -g --group =v, -e --edit, -A --askpass, -B --bell, -C --close-from =v, -D --chdir =v, -R --chroot =v, -h --host =v, -N --no-update, -P --preserve-groups, -p --prompt =v, -r --role =v, -t --type =v, -T --command-timeout =v, -U --other-user =v') });
  add('su', { dashIs: '-l', args: 'ユーザー? シェルへの引数*', opts: o('-l --login, -c --command =v:script, -s --shell =v, -m -p --preserve-environment, -f --fast, -g --group =v, -G --supp-group =v, -P --pty, --session-command =v:script, -w --whitelist-environment =v') });
  add('useradd', { args: 'ユーザー?', opts: o('-m --create-home, -s --shell =v, -G --groups =v, -g --gid =v, -d --home-dir =v, -u --uid =v, -c --comment =v, -r --system, -M --no-create-home, -e --expiredate =v, -N --no-user-group, -p --password =v, -D --defaults, -k --skel =v, -b --base-dir =v, -f --inactive =v, -K --key =v, -l --no-log-init, -U --user-group, -o --non-unique, -F --add-subids-for-system, -R --root =v, -P --prefix =v, -Z --selinux-user =v, --badname') });
  add('usermod', { args: 'ユーザー', opts: o('-a --append, -G --groups =v, -s --shell =v, -L --lock, -U --unlock, -g --gid =v, -d --home =v, -m --move-home, -l --login =v, -u --uid =v, -c --comment =v, -e --expiredate =v, -r --remove, -f --inactive =v, -o --non-unique, -p --password =v, -v --add-subuids =v, -V --del-subuids =v, -w --add-subgids =v, -W --del-subgids =v, -R --root =v, -P --prefix =v, -Z --selinux-user =v, -b --badname') });
  add('userdel', { args: 'ユーザー', opts: o('-r --remove, -f --force, -R --root =v, -P --prefix =v, -Z --selinux-user') });
  add('groupadd', { args: 'グループ', opts: o('-g --gid =v, -r --system, -f --force, -K --key =v, -o --non-unique, -p --password =v, -U --users =v, -R --root =v, -P --prefix =v') });
  add('groupdel', { args: 'グループ' });
  add('passwd', { args: 'ユーザー?', opts: o('-l --lock, -u --unlock, -e --expire, -S --status, -d --delete, -a --all, -i --inactive =v, -k --keep-tokens, -n --mindays =v, -x --maxdays =v, -w --warndays =v, -q --quiet, -r --repository =v, -R --root =v') });
  add('chage', { args: 'ユーザー', opts: o('-l --list, -M --maxdays =v, -m --mindays =v, -W --warndays =v, -E --expiredate =v, -d --lastday =v, -I --inactive =v') });
  add('id', { args: 'ユーザー*', opts: o('-u --user, -g --group, -G --groups, -n --name, -r --real, -Z --context, -z --zero, -a') });
  add('getenforce', {});
  add('setenforce', { args: '制限するか' });
  add('groups', { args: 'ユーザー*' });
  add('whoami', {});
  add('who', { args: 'ファイル:path*', opts: o('-b --boot, -H --heading, -a --all, -r --runlevel, -q --count, -T -w --mesg --message --writable, -d --dead, -l --login, -p --process, -s --short, -t --time, -u --users, -m, --lookup') });
  add('w', { args: 'ユーザー?', opts: o('-h --no-header, -s --short, -i --ip-addr, -f --from, -o --old-style, -u --no-current, -p --pids') });
  add('last', { num: '{v} 行まで表示する', args: 'ユーザーか端末*', opts: o('-n --limit =v, -x --system, -F --fulltimes, -i --ip, -a --hostlast, -f --file =v, -d --dns, -R --nohostname, -w --fullnames, -s --since =v, -t --until =v, -p --present =v, --time-format =v') });
  add('setfacl', { args: 'ファイル:path+', opts: o('-m --modify =v, -x --remove =v, -b --remove-all, -R --recursive, -d --default') });
  add('getfacl', { args: 'ファイル:path+', opts: o('-R --recursive, -p --absolute-names') });
  add('mount', { args: 'デバイス:path? マウントする場所:path?', opts: o('-t --types =v, -o --options =v, -a --all, -r --read-only, -B --bind, -v --verbose, -L --label =v, -U --uuid =v, -n --no-mtab, -R --rbind, -M --move, -c --no-canonicalize, -F --fork, -f --fake, -i --internal-only, -l --show-labels, -m --mkdir [=v], -N --namespace =v, -O --test-opts =v, -s, -T --fstab =v, -w --rw --read-write, --source =v, --target =v, --target-prefix =v, --onlyonce, --options-mode =v') });
  add('umount', { args: 'デバイスか場所:path*', opts: o('-l --lazy, -f --force, -a --all, -R --recursive, -v --verbose') });
  add('lsblk', { args: 'デバイス:path*', opts: o('-f --fs, -o --output =v, -p --paths, -a --all, -d --nodeps, -l --list, -n --noheadings, -b --bytes, -J --json, -m --perms, -P --pairs') });
  add('blkid', { args: 'デバイス:path*', opts: o('-s --match-tag =v, -o --output =v, -U --uuid =v, -L --label =v') });
  add('fdisk', { shortOptional: ['-u'], shortEq: true, args: 'デバイス:path*', opts: o('-l --list, -u --units [=v], -x --list-details') });
  add('mkfs', { args: 'デバイス:path ファイルシステムの大きさ?', opts: o('-t --type =v, -V --verbose') });
  add('mkfs.ext4', { args: 'デバイス:path ファイルシステムの大きさ?', opts: o('-L =v, -F, -m =v, -n, -q') });
  add('mkfs.ext3', { args: 'デバイス:path ファイルシステムの大きさ?', opts: o('-L =v, -F, -m =v, -n, -q') });
  add('mkfs.xfs', { args: 'デバイス:path', opts: o('-f, -L =v, -N, -b =v, -d =v, -i =v, -l =v, -m =v, -n =v, -r =v, -s =v, -K, -q, -V') });
  add('mkswap', { args: 'デバイス:path', opts: o('-L --label =v, -f --force') });
  add('swapon', { args: 'デバイス:path*', opts: o('-s --summary, --show [=v], -a --all') });
  add('swapoff', { args: 'デバイス:path*', opts: o('-a --all') });
  add('dd', { style: 'dd', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
      const stop = 'エラーになり、何もしない';
      for (const i of info.items) {
        const w = i.word;
        if (i.type === 'unknown' && !w.dynamic && !/^--(?:help|version)?$/.test(i.name)) {
          if (/^-/.test(i.name)) return `${C(i.name)} は dd にないオプションなので、${stop}`;
          return i.name.includes('=') ? `${C(i.name)} は dd にない指定なので、${stop}` : `${C(i.name)} は ${C('if=')} や ${C('of=')} のような形になっていないので、${stop}`;
        }
        if (i.type !== 'opt' || !i.value || w && w.dynamic || i.valueWord && i.valueWord.dynamic) continue;
        const said = C(`${i.key}=${i.value}`);
        const parts = i.value.split(',');
        if (/^(?:[io]?bs|cbs|count|skip|seek|iseek|oseek)$/.test(i.key)) {
          const upper = i.value.replace(/[mgt](?=i?b?$)/i, (/** @type {string} */ c) => c.toUpperCase()).replace(/b$/, 'B');
          if (!DD_NUMBER.test(i.value)) return `${said} の ${C(i.value)} は、数として読めないので、${stop}${upper !== i.value && DD_NUMBER.test(upper) ? `（大きさは、${C(upper)} のように大文字で書く）` : ''}`;
          if (ddSize(i.value) >= 2n ** 63n - (/^[io]?bs$/.test(i.key) ? 1n : 0n)) return `${said} の ${C(i.value)} は、数が大きすぎるので、${stop}`;
          if (/bs$/.test(i.key) && /(?:^\s*\+?|x)0+(?!\d)/.test(i.value)) return `${said} のように大きさを 0 にはできないので、${stop}`;
        } else if (DD_WORDS[i.key]) {
          const bad = parts.find((/** @type {string} */ v) => !DD_WORDS[i.key].includes(v));
          if (bad !== undefined) return `${said} の ${bad ? C(bad) : '空の値'} は、${C(`${i.key}=`)} に書けないので、${stop}`;
          const clash = i.key === 'conv' && [['ascii', 'ebcdic', 'ibm'], ['lcase', 'ucase'], ['excl', 'nocreat']].map((l) => l.filter((v) => parts.includes(v))).find((l) => l.length > 1);
          if (clash) return `${said} の ${clash.map(C).join(' と ')} は、一緒には使えないので、${stop}`;
        }
      }
      return '';
    }, opts: o('if =v, of =v, bs =v, count =v, status =v, conv =v, skip =v, seek =v, ibs =v, obs =v, cbs =v, iseek =v, oseek =v, iflag =v, oflag =v') });
  add('fsck', { args: 'デバイス:path*', opts: o('-A, -N, -n, -t =v, -y, -p -a, -f, -M, -R, -V') });
  add('sync', { args: 'ファイル:path*', opts: o('-d --data, -f --file-system') });
  add('parted', { args: 'デバイス:path? 操作*', opts: o('-l --list, -s --script') });
  add('wipefs', { args: 'デバイス:path+', opts: o('-a --all, -n --no-act, -f --force, -t --types =v, -o --offset =v, -b --backup, -q --quiet, -J --json, -i --noheadings, -p --parsable, -O --output =v, --lock [=v]') });
  add('apt', { cat: 'package', globalAnywhere: true, opts: o('-y --yes --assume-yes, -s --simulate --just-print --dry-run --recon --no-act, --no-install-recommends, --only-upgrade, -q --quiet, -d --download-only, -f --fix-broken, --reinstall, --allow-downgrades, --purge, -t --target-release --default-release =v, --allow-change-held-packages, --allow-insecure-repositories, --allow-releaseinfo-change, --allow-remove-essential, --allow-unauthenticated, --assume-no, --auto-remove --autoremove, --diff-only, --dsc-only, --tar-only, -b --compile --build, -m --ignore-missing --fix-missing, --ignore-hold, --install-suggests, -c --config-file =v, -o --option =v, --no-download, --no-remove, --no-upgrade, --no-show-upgraded, --print-uris, --show-progress, --trivial-only, -V --verbose-versions, --with-new-pkgs, -P --build-profiles =v, -a --host-architecture =v, --arch-only, --indep-only, --only-source, --error-on =v'), subs: {
    'update': {},
    'upgrade': {},
    'install': { args: 'パッケージ+' },
    'remove': { args: 'パッケージ+' },
    'purge': { args: 'パッケージ+' },
    'autoremove': {},
    'clean': {},
    'autoclean': {},
    'download': { args: 'パッケージ+' },
    'full-upgrade': {},
    'search': { args: 'パターン:pattern+' },
    'show': { args: 'パッケージ+' },
    'list': { args: 'パターン:pattern*', opts: o('--installed, --upgradable, -a --all-versions') },
    'depends': { args: 'パッケージ+' },
    'rdepends': { args: 'パッケージ+' },
    'policy': { args: 'パッケージ*' },
    'edit-sources': {},
    'reinstall': { args: 'パッケージ+', opts: o('-y --yes --assume-yes') },
    'build-dep': { args: 'パッケージ+', opts: o('-y --yes --assume-yes') },
    'source': { args: 'パッケージ+' },
    'changelog': { args: 'パッケージ+' },
    'showsrc': { args: 'パッケージ+' },
  } });
  add('apt-get', { cat: 'package', globalAnywhere: true, opts: o('-y --yes --assume-yes, -s --simulate --just-print --dry-run --recon --no-act, --no-install-recommends, --only-upgrade, -q --quiet, -d --download-only, -f --fix-broken, --reinstall, --allow-downgrades, --purge, -t --target-release --default-release =v, --allow-change-held-packages, --allow-insecure-repositories, --allow-releaseinfo-change, --allow-remove-essential, --allow-unauthenticated, --assume-no, --auto-remove --autoremove, --diff-only, --dsc-only, --tar-only, -b --compile --build, -m --ignore-missing --fix-missing, --ignore-hold, --install-suggests, -c --config-file =v, -o --option =v, --no-download, --no-remove, --no-upgrade, --no-show-upgraded, --print-uris, --show-progress, --trivial-only, -V --verbose-versions, --with-new-pkgs, -P --build-profiles =v, -a --host-architecture =v, --arch-only, --indep-only, --only-source, --error-on =v'), subs: {
    'update': {},
    'upgrade': {},
    'install': { args: 'パッケージ+' },
    'remove': { args: 'パッケージ+' },
    'purge': { args: 'パッケージ+' },
    'autoremove': {},
    'clean': {},
    'autoclean': {},
    'download': { args: 'パッケージ+' },
    'dist-upgrade': {},
    'source': { args: 'パッケージ+' },
    'build-dep': { args: 'パッケージ+' },
    'check': {},
  } });
  add('dpkg', { cat: 'package', args: 'パッケージ:path*', opts: o('-i --install, -l --list, -L --listfiles, -S --search, -r --remove, -P --purge, -s --status, -c --contents, -I --info, -x --extract, --configure, --unpack, -V --verify, -C --audit, --print-architecture, --print-foreign-architectures, --add-architecture =v, --set-selections, --validate-version, --triggers-only, --dry-run --no-act --simulate, -a --pending, --get-selections, --compare-versions, --abort-after =v, --admindir =v, --root =v, --instdir =v, -B --auto-deconfigure, -R --recursive, -G --refuse-downgrade, -E --skip-same-version, -O --selected-only, --clear-avail, --clear-selections, --forget-old-unavail, --ignore-depends =v, --log =v, --no-triggers, --triggers, --no-debsig, --no-pager, --path-exclude =v, --path-include =v, --pre-invoke =v:script, --post-invoke =v:script, --remove-architecture =v, --force-help, --robot, --status-fd =v, --verify-format =v, --yet-to-unpack, -A --record-avail, -p --print-avail, -b --build, -e --control, -X --vextract, --fsys-tarfile, -f --field') });
  add('dnf', { cat: 'package', globalAnywhere: true, opts: o('-y --assumeyes, -q --quiet, --enablerepo =v, --disablerepo =v, -v --verbose, --assumeno, -x --exclude --excludepkgs =v, --nobest, --downloadonly, --allowerasing, --showduplicates, --installroot =v, -C --cacheonly, --advisory =v, --best, --bugfix, --enhancement, --newpackage, --security, --sec-severity --secseverity =v, --cve =v, --bz =v, --color =v, --comment =v, -c --config =v, -d --debuglevel =v, -e --errorlevel =v, --debugsolver, --destdir --downloaddir =v, --disableexcludes --disableexcludepkgs =v, --disableplugin =v, --enableplugin =v, --noplugins, --forcearch =v, --noautoremove, --nodocs, --nogpgcheck, -R --randomwait =v, --refresh, --releasever =v, --repo --repoid =v, --repofrompath =v, --setopt =v, --skip-broken, --rpmverbosity =v, -4, -6'), subs: {
    'install in': { args: 'パッケージ+' },
    'update upgrade up': { args: 'パッケージ*' },
    'remove erase rm': { args: 'パッケージ+' },
    'search se': { args: 'パターン:pattern+' },
    'info': { args: 'パッケージ*' },
    'list ls': { args: '種類かパッケージ*', opts: o('--installed, --available, --upgrades --updates, --extras, --obsoletes, --recent, --showduplicates') },
    'provides whatprovides prov': { args: 'ファイル:pattern+' },
    'check-update': { args: 'パッケージ*' },
    'repolist': { args: '種類?' },
    'clean': { args: '種類' },
    'makecache': {},
    'history hist': { args: '操作? 番号*' },
    'autoremove': {},
    'reinstall rei': { args: 'パッケージ+' },
    'downgrade dg': { args: 'パッケージ+' },
    'group grp': { args: '操作 集まり*' },
    'groupinstall': { args: '集まり+' },
    'groupremove grouperase': { args: '集まり+' },
    'groupupdate groupupgrade': { args: '集まり+' },
    'grouplist': {},
    'groupinfo': { args: '集まり+' },
    'module': { args: '操作 モジュール*' },
    'repoquery': { args: 'パッケージ*' },
  } });
  add('yum', { cat: 'package', globalAnywhere: true, opts: o('-y --assumeyes, -q --quiet, --enablerepo =v, --disablerepo =v, -v --verbose, --assumeno, -x --exclude --excludepkgs =v, --nobest, --downloadonly, --allowerasing, --showduplicates, --installroot =v, -C --cacheonly, --advisory =v, --best, --bugfix, --enhancement, --newpackage, --security, --sec-severity --secseverity =v, --cve =v, --bz =v, --color =v, --comment =v, -c --config =v, -d --debuglevel =v, -e --errorlevel =v, --debugsolver, --destdir --downloaddir =v, --disableexcludes --disableexcludepkgs =v, --disableplugin =v, --enableplugin =v, --noplugins, --forcearch =v, --noautoremove, --nodocs, --nogpgcheck, -R --randomwait =v, --refresh, --releasever =v, --repo --repoid =v, --repofrompath =v, --setopt =v, --skip-broken, --rpmverbosity =v, -4, -6'), subs: {
    'install in': { args: 'パッケージ+' },
    'update upgrade up': { args: 'パッケージ*' },
    'remove erase rm': { args: 'パッケージ+' },
    'search se': { args: 'パターン:pattern+' },
    'info': { args: 'パッケージ*' },
    'list ls': { args: '種類かパッケージ*', opts: o('--installed, --available, --upgrades --updates, --extras, --obsoletes, --recent, --showduplicates') },
    'provides whatprovides prov': { args: 'ファイル:pattern+' },
    'check-update': { args: 'パッケージ*' },
    'repolist': { args: '種類?' },
    'clean': { args: '種類' },
    'makecache': {},
    'history hist': { args: '操作? 番号*' },
    'autoremove': {},
    'reinstall rei': { args: 'パッケージ+' },
    'downgrade dg': { args: 'パッケージ+' },
    'group grp': { args: '操作 集まり*' },
    'groupinstall': { args: '集まり+' },
    'groupremove grouperase': { args: '集まり+' },
    'groupupdate groupupgrade': { args: '集まり+' },
    'grouplist': {},
    'groupinfo': { args: '集まり+' },
    'module': { args: '操作 モジュール*' },
    'repoquery': { args: 'パッケージ*' },
  } });
  add('rpm', { cat: 'package', args: 'パッケージ:path*', opts: o('-q --query, -i --install, -U --upgrade, -e --erase, -v --verbose, -h --hash, -a --all, -l --list, -f --file, -F --freshen, -p --package, -c --configfiles, -V --verify, -K --checksig, --nodeps, --force, --import, --changelog, -R --requires, --test, --qf --queryformat =v, -E --eval =v, --showrc, --macros =v, --allmatches, --badreloc, --changes, --conflicts, -d --docfiles, -L --licensefiles, -s --state, --dump, --filesbypkg, --fileprovide, --filerequire, --fileclass, --filecaps, --last, --obsoletes, --provides, --recommends, --suggests, --supplements, --enhances, --scripts, --triggers --triggerscripts, --filetriggers, -g --group =v, --specfile =v, --whatprovides =v, --whatrequires =v, --whatconflicts =v, --whatobsoletes =v, --whatrecommends =v, --whatsuggests =v, --dbpath =v, --root =v, -D --define =v, --undefine =v, --rcfile =v, --pipe =v:script, --quiet, --excludedocs, --includedocs, --excludepath =v, --ignorearch, --ignoreos, --ignoresize, --justdb, --nodigest, --nosignature, --nofiledigest, --noorder, --noplugins, --noscripts, --nopre, --nopost, --nopreun, --nopostun, --notriggers, --noverify, --oldpackage, --percent, --prefix =v, --relocate =v, --replacefiles, --replacepkgs, --nogroup, --nouser, --nomode, --nomtime, --nosize, --nolinkto, --nordev, --nocaps, --nofiles, --noconfig') });
  add('curl', { cat: 'net', args: 'URL:url*', opts: o('-o --output =v, -O --remote-name, -L --location, -s --silent, -S --show-error, -f --fail, -I --head, -i --show-headers --include, -v --verbose, -X --request =v, -H --header =v, -d --data --data-ascii =v, -u --user =v, -k --insecure, -F --form =v, -A --user-agent =v, -b --cookie =v, -c --cookie-jar =v, -D --dump-header =v, -e --referer =v, -x --proxy =v, -m --max-time =v, -w --write-out =v, -C --continue-at =v, -T --upload-file =v, -G --get, -K --config =v, -n --netrc, -N --no-buffer, -# --progress-bar, -4 --ipv4, -6 --ipv6, -E --cert =v, --key =v, --cacert =v, --data-raw =v, --data-binary =v, --data-urlencode =v, --json =v, --connect-timeout =v, --retry =v, --resolve =v, --compressed, --create-dirs, --limit-rate =v, --http1.1, --http2, --tlsv1.2, --fail-with-body, -J --remote-header-name, -Z --parallel, --trace =v, --trace-ascii =v, --trace-time, --trace-ids, --trace-config =v, --stderr =v, -0 --http1.0, --http0.9, --http2-prior-knowledge, --http3, --http3-only, -1 --tlsv1, --tlsv1.0, --tlsv1.1, --tlsv1.3, --tls-max =v, -2 --sslv2, -3 --sslv3, --ssl, --ssl-reqd, --ciphers =v, --tls13-ciphers =v, --curves =v, --pinnedpubkey =v, --capath =v, --ca-native, --crlfile =v, --cert-status, --cert-type =v, --key-type =v, --pass =v, --pubkey =v, --hostpubsha256 =v, --hostpubmd5 =v, --compressed-ssh, --anyauth, --basic, --digest, --negotiate, --ntlm, --oauth2-bearer =v, --aws-sigv4 =v, --netrc-file =v, --netrc-optional, --login-options =v, -a --append, -B --use-ascii, -l --list-only, -P --ftp-port =v, -Q --quote =v, --ftp-pasv, --ftp-create-dirs, --ftp-method =v, -r --range =v, -R --remote-time, -z --time-cond =v, --etag-save =v, --etag-compare =v, --output-dir =v, --remote-name-all, --no-clobber, --remove-on-error, --create-file-mode =v, --xattr, --max-filesize =v, --max-redirs =v, --location-trusted, --post301, --post302, --post303, --request-target =v, --url =v, --url-query =v, --path-as-is, -g --globoff, -j --junk-session-cookies, --no-sessionid, --no-keepalive, --keepalive-time =v, --raw, --tr-encoding, --ignore-content-length, --expect100-timeout =v, --form-string =v, --form-escape, --retry-delay =v, --retry-max-time =v, --retry-connrefused, --retry-all-errors, --fail-early, --rate =v, -y --speed-time =v, -Y --speed-limit =v, --parallel-max =v, --parallel-immediate, --interface =v, --local-port =v, --connect-to =v, --unix-socket =v, --abstract-unix-socket =v, --dns-servers =v, --dns-interface =v, --doh-url =v, --doh-insecure, --happy-eyeballs-timeout-ms =v, --haproxy-protocol, --hsts =v, --alt-svc =v, --noproxy =v, -U --proxy-user =v, -p --proxytunnel, --preproxy =v, --proxy-header =v, --proxy-insecure, --proxy-cacert =v, --proxy-cert =v, --proxy-key =v, --proxy-basic, --proxy-digest, --proxy-ntlm, --proxy-negotiate, --proxy-anyauth, --proxy1.0 =v, --socks4 =v, --socks4a =v, --socks5 =v, --socks5-hostname =v, --proto =v, --proto-default =v, --proto-redir =v, --mail-from =v, --mail-rcpt =v, --mail-auth =v, --crlf, --suppress-connect-headers, --no-progress-meter, --styled-output, --tcp-nodelay, --tcp-fastopen, --libcurl =v, --variable =v, -q --disable, -M --manual, --engine =v, --delegation =v, -t --telnet-option =v, --tftp-blksize =v') });
  add('wget', { cat: 'net', longNames: true, args: 'URL:url*', opts: o('-O --output-document =v, -P --directory-prefix =v, -c --continue, -q --quiet, -r --recursive, -b --background, -N --timestamping, --no-check-certificate, -i --input-file =v, -l --level =v, -np --no-parent, -k --convert-links, -p --page-requisites, -m --mirror, -nc --no-clobber, -nv --no-verbose, -o --output-file =v, -t --tries =v, -T --timeout =v, -w --wait =v, -A --accept =v, -R --reject =v, -U --user-agent =v, -S --server-response, --user =v, --password =v, --header =v, --limit-rate =v, --spider, --post-data =v, --show-progress, --content-disposition, -4 --inet4-only, -6 --inet6-only, -a --append-output =v, -d --debug, -v --verbose, -e --execute =v, -B --base =v, -F --force-html, -E --adjust-extension, -K --backup-converted, -H --span-hosts, -L --relative, -D --domains =v, --exclude-domains =v, -I --include-directories =v, -X --exclude-directories =v, --accept-regex =v, --reject-regex =v, --follow-tags =v, --ignore-tags =v, --follow-ftp, --ignore-case, -nd --no-directories, -x --force-directories, -nH --no-host-directories, --protocol-directories, --cut-dirs =v, --default-page =v, --restrict-file-names =v, --trust-server-names, --backups =v, --unlink, --save-headers, --start-pos =v, -Q --quota =v, --delete-after, --connect-timeout =v, --read-timeout =v, --dns-timeout =v, --waitretry =v, --random-wait, --retry-connrefused, --retry-on-host-error, --retry-on-http-error =v, --max-redirect =v, --bind-address =v, --prefer-family =v, --no-dns-cache, --no-cache, --no-cookies, --load-cookies =v, --save-cookies =v, --keep-session-cookies, --referer =v, --http-user =v, --http-password =v, --ask-password, --auth-no-challenge, --proxy-user =v, --proxy-password =v, --no-proxy, --method =v, --body-data =v, --body-file =v, --post-file =v, --compression =v, --content-on-error, --ignore-length, --no-http-keep-alive, --no-use-server-timestamps, --no-if-modified-since, --ca-certificate =v, --ca-directory =v, --certificate =v, --private-key =v, --crl-file =v, --ciphers =v, --secure-protocol =v, --https-only, --no-hsts, --progress =v, --report-speed =v, --config =v, --rejected-log =v, --no-glob, --no-passive-ftp, --ftp-user =v, --ftp-password =v, --retr-symlinks, --no-remove-listing, --preserve-permissions, --no-iri, --local-encoding =v, --remote-encoding =v, --warc-file =v, --strict-comments, --xattr') });
  add('ssh', { cat: 'net', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const stop = 'エラーになり、つながない';
    const jump = jumpFail(info, C);
    if (jump) return jump;
    const host = info.operands[0];
    for (const o of info.opts) {
      if (o.value === null || o.valueWord && o.valueWord.dynamic) continue;
      const set = sshSet(o);
      const no = (/** @type {string} */ t) => `${C(t)} は、ポートの番号（1〜65535）ではないので、${stop}`;
      if (set && set[0] === 'port' && portBad(set[1].replace(/^"(.*)"$/, '$1'))) return no(o.value);
      // ssh の -p は、前に決まっていれば、中身を見ない
      if (info.name === 'ssh' ? o.key === '-p' && !beaten('port')(info, o) && info.opts.find((/** @type {any} */ p) => p.key === '-p') === o : o.key === '-P') if (portBad(o.value)) return no(`${o.key} ${o.value}`);
      if (info.name !== 'ssh' && o.key === '-l' && !(/^\s*\+?\d+$/.test(o.value) && Number(o.value) >= 1 && Number(o.value) <= 104857600)) return `${C(`-l ${o.value}`)} は、帯域の数（1〜104857600）ではないので、${stop}${info.name === 'sftp' && /^[A-Za-z_][\w.-]*$/.test(o.value) && host ? `（ユーザーは ${C(`${o.value}@${host.word.text}`)} のように書く）` : ''}`;
    }
    const at = info.operands.find((/** @type {any} */ o, /** @type {number} */ k) => (info.name === 'scp' || !k) && !o.word.dynamic && (sshPlace(info.name, o.word.value) || { bad: false }).bad);
    if (!at) return '';
    const in6 = root.ShellScan.sixIn(at.word.value);
    const six = in6 && in6.ok && /^\w+:\/\/(?:([^@/]+@))?\[([^\]/]*)\](?::(\d+))?(?:\/(.*))?$/.exec(at.word.value);
    if (in6 && !in6.ok) return `${C(in6.addr)} は、IPv6 のアドレスとして正しくないので、${stop}`;
    if (!six) return `${C(at.word.text)} は、${C(`${info.name}://`)} の書き方が正しくないので、${stop}`;
    const port = six[3] ? `${info.name === 'ssh' ? '-p' : '-P'} ${six[3]} ` : '';
    const to = info.name === 'ssh' ? `${six[1] || ''}${six[2]}` : `'${six[1] || ''}[${six[2]}]${six[4] || info.name === 'scp' ? `:${six[4] || ''}` : ''}'`;
    return `${C(`${info.name}://`)} の形では、IPv6 のアドレスを書けないので、${stop}（${C(`${port}${to}`)} のように書く）`;
  }, style: 'posix', nest: 1, nestString: true, args: '接続先:host 実行するコマンド:cmd', opts: o('-i =v, -o =v, -F =v, -J =v, -C, -4, -6, -v, -q, -c =v, -p =v, -L =v, -N, -f, -A, -l =v, -R =v, -D =v, -t, -T, -X, -Y, -n, -g, -G, -E =v, -a, -W =v, -M, -O =v, -S =v, -B =v, -b =v, -e =v, -I =v, -k, -K, -m =v, -P =v, -Q =v, -s, -w =v, -x, -y, -V') });
  add('scp', { cat: 'net', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const stop = 'エラーになり、つながない';
    const jump = jumpFail(info, C);
    if (jump) return jump;
    const host = info.operands[0];
    for (const o of info.opts) {
      if (o.value === null || o.valueWord && o.valueWord.dynamic) continue;
      const set = sshSet(o);
      const no = (/** @type {string} */ t) => `${C(t)} は、ポートの番号（1〜65535）ではないので、${stop}`;
      if (set && set[0] === 'port' && portBad(set[1].replace(/^"(.*)"$/, '$1'))) return no(o.value);
      // ssh の -p は、前に決まっていれば、中身を見ない
      if (info.name === 'ssh' ? o.key === '-p' && !beaten('port')(info, o) && info.opts.find((/** @type {any} */ p) => p.key === '-p') === o : o.key === '-P') if (portBad(o.value)) return no(`${o.key} ${o.value}`);
      if (info.name !== 'ssh' && o.key === '-l' && !(/^\s*\+?\d+$/.test(o.value) && Number(o.value) >= 1 && Number(o.value) <= 104857600)) return `${C(`-l ${o.value}`)} は、帯域の数（1〜104857600）ではないので、${stop}${info.name === 'sftp' && /^[A-Za-z_][\w.-]*$/.test(o.value) && host ? `（ユーザーは ${C(`${o.value}@${host.word.text}`)} のように書く）` : ''}`;
    }
    const at = info.operands.find((/** @type {any} */ o, /** @type {number} */ k) => (info.name === 'scp' || !k) && !o.word.dynamic && (sshPlace(info.name, o.word.value) || { bad: false }).bad);
    if (!at) return '';
    const in6 = root.ShellScan.sixIn(at.word.value);
    const six = in6 && in6.ok && /^\w+:\/\/(?:([^@/]+@))?\[([^\]/]*)\](?::(\d+))?(?:\/(.*))?$/.exec(at.word.value);
    if (in6 && !in6.ok) return `${C(in6.addr)} は、IPv6 のアドレスとして正しくないので、${stop}`;
    if (!six) return `${C(at.word.text)} は、${C(`${info.name}://`)} の書き方が正しくないので、${stop}`;
    const port = six[3] ? `${info.name === 'ssh' ? '-p' : '-P'} ${six[3]} ` : '';
    const to = info.name === 'ssh' ? `${six[1] || ''}${six[2]}` : `'${six[1] || ''}[${six[2]}]${six[4] || info.name === 'scp' ? `:${six[4] || ''}` : ''}'`;
    return `${C(`${info.name}://`)} の形では、IPv6 のアドレスを書けないので、${stop}（${C(`${port}${to}`)} のように書く）`;
  }, args: 'コピー元:remote+ コピー先:remote', opts: o('-i =v, -o =v, -F =v, -J =v, -C, -4, -6, -v, -q, -c =v, -r, -P =v, -p, -l =v, -3, -O, -A, -R, -T, -D =v, -S =v, -s, -X =v') });
  add('sftp', { cat: 'net', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const stop = 'エラーになり、つながない';
    const jump = jumpFail(info, C);
    if (jump) return jump;
    const host = info.operands[0];
    for (const o of info.opts) {
      if (o.value === null || o.valueWord && o.valueWord.dynamic) continue;
      const set = sshSet(o);
      const no = (/** @type {string} */ t) => `${C(t)} は、ポートの番号（1〜65535）ではないので、${stop}`;
      if (set && set[0] === 'port' && portBad(set[1].replace(/^"(.*)"$/, '$1'))) return no(o.value);
      // ssh の -p は、前に決まっていれば、中身を見ない
      if (info.name === 'ssh' ? o.key === '-p' && !beaten('port')(info, o) && info.opts.find((/** @type {any} */ p) => p.key === '-p') === o : o.key === '-P') if (portBad(o.value)) return no(`${o.key} ${o.value}`);
      if (info.name !== 'ssh' && o.key === '-l' && !(/^\s*\+?\d+$/.test(o.value) && Number(o.value) >= 1 && Number(o.value) <= 104857600)) return `${C(`-l ${o.value}`)} は、帯域の数（1〜104857600）ではないので、${stop}${info.name === 'sftp' && /^[A-Za-z_][\w.-]*$/.test(o.value) && host ? `（ユーザーは ${C(`${o.value}@${host.word.text}`)} のように書く）` : ''}`;
    }
    const at = info.operands.find((/** @type {any} */ o, /** @type {number} */ k) => (info.name === 'scp' || !k) && !o.word.dynamic && (sshPlace(info.name, o.word.value) || { bad: false }).bad);
    if (!at) return '';
    const in6 = root.ShellScan.sixIn(at.word.value);
    const six = in6 && in6.ok && /^\w+:\/\/(?:([^@/]+@))?\[([^\]/]*)\](?::(\d+))?(?:\/(.*))?$/.exec(at.word.value);
    if (in6 && !in6.ok) return `${C(in6.addr)} は、IPv6 のアドレスとして正しくないので、${stop}`;
    if (!six) return `${C(at.word.text)} は、${C(`${info.name}://`)} の書き方が正しくないので、${stop}`;
    const port = six[3] ? `${info.name === 'ssh' ? '-p' : '-P'} ${six[3]} ` : '';
    const to = info.name === 'ssh' ? `${six[1] || ''}${six[2]}` : `'${six[1] || ''}[${six[2]}]${six[4] || info.name === 'scp' ? `:${six[4] || ''}` : ''}'`;
    return `${C(`${info.name}://`)} の形では、IPv6 のアドレスを書けないので、${stop}（${C(`${port}${to}`)} のように書く）`;
  }, args: '接続先:host 保存先:path?', opts: o('-i =v, -o =v, -F =v, -J =v, -C, -4, -6, -v, -q, -c =v, -P =v, -b =v, -r, -l =v') });
  add('rsync', { cat: 'net', args: 'コピー元:remote+ コピー先:remote', opts: o('-a --archive, -v --verbose, -z --compress, -n --dry-run, -h --human-readable, -P, --delete, --exclude =v, -e --rsh =v, -r --recursive, -u --update, --progress, -l --links, -L --copy-links, -p --perms, -t --times, -g --group, -o --owner, -D, -c --checksum, -H --hard-links, -A --acls, -X --xattrs, -x --one-file-system, -R --relative, -q --quiet, -i --itemize-changes, -W --whole-file, -b --backup, -S --sparse, --exclude-from =v, --include =v, --bwlimit =v, --partial, --stats, --info =v, --existing, --ignore-existing, --remove-source-files, --delete-after, --delete-excluded, --backup-dir =v, --link-dest =v, --size-only, --chmod =v, --chown =v, --rsync-path =v, --port =v, -0 --from0, -4 --ipv4, -6 --ipv6, -8 --8-bit-output, -@ --modify-window =v, -B --block-size =v, -C --cvs-exclude, -E --executability, -F, -I --ignore-times, -J --omit-link-times, -K --keep-dirlinks, -k --copy-dirlinks, -M --remote-option =v, -N --crtimes, -O --omit-dir-times, -T --temp-dir =v, -U --atimes, -d --dirs --old-dirs, -f --filter =v, -m --prune-empty-dirs, -s --secluded-args --protect-args, -y --fuzzy, --append, --append-verify, --partial-dir =v, --inplace, --files-from =v, --include-from =v, --delete-before, --delete-during --del, --delete-delay, --delete-missing-args, --ignore-missing-args, --ignore-errors, --force, --max-delete =v, --max-size =v, --min-size =v, --compare-dest =v, --copy-dest =v, --copy-unsafe-links, --safe-links, --munge-links, --devices, --specials, --copy-devices, --write-devices, --numeric-ids, --usermap =v, --groupmap =v, --super, --fake-super, --list-only, --out-format =v, --log-file =v, --log-file-format =v, --no-motd, --password-file =v, --timeout =v, --contimeout =v, --stop-after =v, --stop-at =v, --mkpath, --delay-updates, --sockopts =v, --address =v, --daemon, --config =v, --no-detach, --checksum-choice --cc =v, --compress-choice --zc =v, --compress-level --zl =v, --skip-compress =v, --no-whole-file --no-W, --no-inc-recursive --no-i-r, --no-implied-dirs, --preallocate, --fsync, --open-noatime, --suffix =v, --write-batch =v, --only-write-batch =v, --read-batch =v, --iconv =v, --outbuf =v, --stderr =v, --debug =v, --trust-sender, --max-alloc =v, --protocol =v, --checksum-seed =v, --copy-as =v, --blocking-io') });
  add('ping', { cat: 'net', args: '相手:host+', opts: o('-c =v, -i =v, -W =v, -w =v, -4, -6, -s =v, -n, -q, -I =v, -M =v, -t =v, -D, -f') });
  add('traceroute', { cat: 'net', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const o = info.operands[1];
    return o && !o.word.dynamic && !o.word.glob && !/^\d+$/.test(o.word.value) ? `2 つ目の ${C(o.word.text)} が、パケットの大きさを表す数ではないので、エラーになり、調べない` : '';
  }, args: '相手:host パケットの大きさ（バイト）?', opts: o('-n, -m =v, -I --icmp, -T --tcp, -p =v, -w =v, -q =v') });
  add('tracepath', { cat: 'net', args: '相手:host', opts: o('-n, -m =v, -b') });
  add('ip', { cat: 'net', style: 'long', eqOnly: true, fail: (info, C) => {
    const sub = info.sub ? info.sub.name : '';
    const own = info.operands.map((/** @type {any} */ o) => o.word);
    if (own.some((/** @type {any} */ w) => w.dynamic)) return '';
    const v = own.map((/** @type {any} */ w) => w.value);
    if (/^(?:sr|ioam)$/.test(sub) && /^(?:show|list|add|del|delete|set)$/.test(v[0] || '')) return `${C(`ip ${sub}`)} のすぐ後ろに ${C(v[0])} は書けないので、エラーになる（${C(sub === 'sr' ? 'hmac show' : 'namespace show')} のように、何を${/^(?:show|list)$/.test(v[0]) ? '見る' : '変える'}かを先に書く）`;
    if (sub === 'tunnel' && /^(?:prl|6rd)$/.test(v[0] || '') && /^(?:show|list)$/.test(v[1] || '')) return `${C(`ip tunnel ${v[0]}`)} の後ろに ${C(v[1])} は書けないので、エラーになる`;
    return '';
  }, shortSubs: ['address','addrlabel','maddress','route','rule','neighbour','neighbor','ntable','ntbl','link','l2tp','fou','ila','macsec','tunnel','tunl','tuntap','tap','token','tcpmetrics','tcp_metrics','monitor','xfrm','mroute','mrule','netns','netconf','vrf','sr','nexthop','mptcp','ioam','stats'], opts: o('-br -brief, -4, -6, -c -color [=v], -s -stats -statistics, -d -details, -o -oneline, -j -json, -p -pretty, -n -netns =v, -b -batch =v, -force, -r -resolve, -N -Numeric, -a -all'), subs: {
    'address addr a ad': { args: '操作? その他*' },
    'link l li': { args: '操作? その他*' },
    'route r ro': { args: '操作? その他*' },
    'neighbour neighbor neigh n': { args: '操作? その他*' },
    'rule ru': { args: '操作? その他*' },
    'netns': { nest: (x) => (/^e(?:x(?:ec?)?)?$/.test(x.args[0] || '') ? 2 : undefined), args: '操作? その他*' },
    'monitor': { args: '操作? その他*' },
    'maddress maddr': { args: '操作? その他*' },
    'tunnel tunl': { args: '操作? その他*' },
    'tuntap tap': { args: '操作? その他*' },
    'nexthop': { args: '操作? その他*' },
    'mroute': { args: '操作? その他*' },
    'mrule': { args: '操作? その他*' },
    'addrlabel': { args: '操作? その他*' },
    'token': { args: '操作? その他*' },
    'ntable ntbl': { args: '操作? その他*' },
    'tcp_metrics tcpmetrics': { args: '操作? その他*' },
    'netconf': { args: '操作? その他*' },
    'stats': { args: '操作? その他*' },
    'xfrm': { args: '操作? その他*' },
    'vrf': { nest: (x) => (/^e(?:x(?:ec?)?)?$/.test(x.args[0] || '') ? 2 : undefined), args: '操作? その他*' },
    'l2tp': { args: '操作? その他*' },
    'fou': { args: '操作? その他*' },
    'macsec': { args: '操作? その他*' },
    'mptcp': { args: '操作? その他*' },
    'sr': { args: '操作? その他*' },
    'ila': { args: '操作? その他*' },
    'ioam': { args: '操作? その他*' },
  } });
  add('ss', { cat: 'net', args: '条件*', opts: o('-t --tcp, -u --udp, -l --listening, -n --numeric, -p --processes, -a --all, -s --summary, -r --resolve, -4 --ipv4, -6 --ipv6, -x --unix, -e --extended, -i --info, -o --options, -m --memory, -H --no-header, -K --kill') });
  add('netstat', { cat: 'net', opts: o('-t --tcp, -u --udp, -l --listening, -n --numeric, -p --program, -a --all, -r --route, -i --interfaces, -s --statistics, -e --extend, -c --continuous') });
  add('ifconfig', { cat: 'net', args: 'インターフェース? 設定*', opts: o('-a, -s') });
  add('dig', { cat: 'net', plusWords: {'+short':'答えだけを、短く表示する','+noall':'すべての表示を消す（+answer などと組み合わせる）','+answer':'答えの部分を表示する','+trace':'いちばん上のサーバーから、順にたどって調べる','+tcp':'TCP で問い合わせる','+dnssec':'DNSSEC の情報も求める','+norecurse':'ほかのサーバーに問い合わせないように頼む','+multiline':'読みやすいように、いくつかの行に分けて表示する'}, args: '調べるもの*', opts: o('-x =v, -t =v, -p =v, -4, -6, -f =v') });
  add('nslookup', { cat: 'net', style: 'long', looseDash: true, args: '調べるもの? サーバー?', opts: o('-type -query =v, -debug') });
  add('host', { cat: 'net', args: '調べるもの サーバー?', opts: o('-t =v, -a, -v, -W =v') });
  add('nc netcat', { cat: 'net', longFrom: 'ncat', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const own = info.operands;
    const has = (/** @type {string} */ n) => info.opts.some((/** @type {any} */ o) => o.opt.names.includes(n));
    const ncat = info.spec.name === 'ncat', listen = has('-l');
    // ほかに何を書いても、使い方を表示して終わる
    if (has('-h')) return `${C(info.nameWord.text)} の使い方を表示する`;
    const stop = `エラーになり、${listen ? '待ち受けない' : 'つながない'}`;
    const sure = own.filter((/** @type {any} */ o) => !o.word.dynamic && !o.word.glob);
    if (has('-U')) return sure.length > 1 ? `${C('-U')} では、ソケットのファイルのほかに、ポートなどを書けないので、${stop}` : '';
    if (ncat && listen && has('-z')) return `${C('-l')} と ${C('-z')} は、一緒に書けないので、${stop}`;
    if (sure.length < own.length) return '';
    if (listen && own.length > 2) return `ポートを 2 つ以上書いているので、${stop}`;
    if (listen && own.length === 2 && /^\d+$/.test(own[0].word.value)) return `1 つ目の ${C(own[0].word.text)} が、待ち受けるアドレスとして読まれるので、${stop}`;
    if (listen && ncat && own.length === 1 && (has('-p') ? /^\d+$/ : /^\d{6,}$/).test(own[0].word.value)) return `${C(own[0].word.text)} が、待ち受けるアドレスとして読まれるので、${stop}`;
    if (!listen && own.length > 2 && ncat) return `${C('ncat')} では、ポートを 1 つしか書けないので、${stop}`;
    // サービスの名前（http など）は、nc では通る。待ち受けるときの大きすぎる番号も、nc ではエラーにならない
    const ports = listen ? (own.length > 1 ? own.slice(1) : ncat && !has('-p') && /^\d{1,5}$/.test(own[0] ? own[0].word.value : '') ? own : []) : own.slice(1);
    for (const o of ports) {
      const v = o.word.value;
      if (ncat && !/^\d+$/.test(v)) return `${C('ncat')} では、ポートを、${/^\d+-\d+$/.test(v) ? `${C(v)} のような範囲では書けない` : `${C(v)} のような名前では書けない`}ので、${stop}`;
      const list = /^\d+(?:-\d+)?$/.test(v) && (ncat || !listen) ? v.split('-').map(Number) : [];
      if (list.some((/** @type {number} */ n) => n > 65535 || !n && !ncat)) return `ポートの番号は ${C(ncat ? '0' : '1')} から ${C('65535')} までなので、${C(v)} はエラーになり、${listen ? '待ち受けない' : 'つながない'}`;
    }
    return '';
  }, args: (/** @type {any} */ x) => (x.has('-U') ? 'ソケット:path?' : !x.has('-l') ? '相手:host? ポート*' : x.count > 1 ? '待ち受けるアドレス:host ポート' : x.has('-p') ? '' : 'ポート?'), opts: o('-z, -v, -l, -u, -w =v, -n, -p =v, -U, -k, -4, -6, -x =v, -e =v, -c =v, -o =v, -g =v, -G =v, -h, -r') });
  add('ncat', { cat: 'net', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const own = info.operands;
    const has = (/** @type {string} */ n) => info.opts.some((/** @type {any} */ o) => o.opt.names.includes(n));
    const ncat = info.spec.name === 'ncat', listen = has('-l');
    // ほかに何を書いても、使い方を表示して終わる
    if (has('-h')) return `${C(info.nameWord.text)} の使い方を表示する`;
    const stop = `エラーになり、${listen ? '待ち受けない' : 'つながない'}`;
    const sure = own.filter((/** @type {any} */ o) => !o.word.dynamic && !o.word.glob);
    if (has('-U')) return sure.length > 1 ? `${C('-U')} では、ソケットのファイルのほかに、ポートなどを書けないので、${stop}` : '';
    if (ncat && listen && has('-z')) return `${C('-l')} と ${C('-z')} は、一緒に書けないので、${stop}`;
    if (sure.length < own.length) return '';
    if (listen && own.length > 2) return `ポートを 2 つ以上書いているので、${stop}`;
    if (listen && own.length === 2 && /^\d+$/.test(own[0].word.value)) return `1 つ目の ${C(own[0].word.text)} が、待ち受けるアドレスとして読まれるので、${stop}`;
    if (listen && ncat && own.length === 1 && (has('-p') ? /^\d+$/ : /^\d{6,}$/).test(own[0].word.value)) return `${C(own[0].word.text)} が、待ち受けるアドレスとして読まれるので、${stop}`;
    if (!listen && own.length > 2 && ncat) return `${C('ncat')} では、ポートを 1 つしか書けないので、${stop}`;
    // サービスの名前（http など）は、nc では通る。待ち受けるときの大きすぎる番号も、nc ではエラーにならない
    const ports = listen ? (own.length > 1 ? own.slice(1) : ncat && !has('-p') && /^\d{1,5}$/.test(own[0] ? own[0].word.value : '') ? own : []) : own.slice(1);
    for (const o of ports) {
      const v = o.word.value;
      if (ncat && !/^\d+$/.test(v)) return `${C('ncat')} では、ポートを、${/^\d+-\d+$/.test(v) ? `${C(v)} のような範囲では書けない` : `${C(v)} のような名前では書けない`}ので、${stop}`;
      const list = /^\d+(?:-\d+)?$/.test(v) && (ncat || !listen) ? v.split('-').map(Number) : [];
      if (list.some((/** @type {number} */ n) => n > 65535 || !n && !ncat)) return `ポートの番号は ${C(ncat ? '0' : '1')} から ${C('65535')} までなので、${C(v)} はエラーになり、${listen ? '待ち受けない' : 'つながない'}`;
    }
    return '';
  }, args: (x) => (x.has('-l', '--listen') && x.count === 1 && x.has('-p') ? '待ち受けるアドレス:host' : ncArgs(x)), opts: o('-l --listen, -k --keep-open, -v --verbose, -z, -u --udp, --ssl, -p --source-port =v, -w --wait =v, -i --idle-timeout =v, -U --unixsock, -e --exec =v, -c --sh-exec =v, -n --nodns, -s --source =v, -m --max-conns =v, -d --delay =v, -o --output =v, -x --hex-dump =v, -C --crlf, -4, -6, --append-output, --send-only, --recv-only, --allow =v, --deny =v, --broker, --chat, --proxy =v, --proxy-type =v, --proxy-auth =v, --ssl-cert =v, --ssl-key =v, --ssl-verify, --sctp, -t --telnet, --no-shutdown, --lua-exec =v, --allowfile =v, --denyfile =v, --proxy-dns =v, --ssl-trustfile =v, --ssl-ciphers =v, --ssl-servername =v, --ssl-alpn =v, --vsock, -g =v, -G =v, -h') });
  add('telnet', { cat: 'net', args: '相手:host? ポート?' });
  add('tcpdump', { cat: 'net', longNames: true, args: '条件:raw*', opts: o('-i --interface =v, -n, -c =v, -w =v, -r =v, -A, -X, -v, -e, -s --snapshot-length =v, -q, -t, -D --list-interfaces, -l, -C =v, -W =v, -G =v, -# --number, -B --buffer-size =v, --count, -Q --direction =v, -K --dont-verify-checksums, --immediate-mode, -y --linktype =v, -L --list-data-link-types, -J --list-time-stamp-types, -j --time-stamp-type =v, --time-stamp-precision =v, -I --monitor-mode, -O --no-optimize, -p --no-promiscuous-mode, -U --packet-buffered, --print, -S --absolute-tcp-sequence-numbers, -F =v, -N, -T =v, -H, -V =v, -XX, -x, -xx, -Z --relinquish-privileges =v, -b, -d, -f, -h, -tt, -ttt, -tttt, -ttttt, -vv, -vvv, -z =v') });
  add('route', { cat: 'net', args: '操作? 設定*', opts: o('-n --numeric, -e --extend, -v --verbose, -V --version') });
  add('hostname', { cat: 'net', args: '新しい名前?', opts: o('-I --all-ip-addresses, -f --fqdn --long, -s --short, -d --domain, -i --ip-address') });
  add('hostnamectl', { cat: 'net', args: '操作? 名前?', opts: o('--static, --pretty, --transient') });
  add('ufw', { cat: 'net', args: '操作 その他*', opts: o('--dry-run, --force') });
  add('firewall-cmd', { cat: 'net', opts: o('--list-all, --add-port =v, --add-service =v, --remove-port =v, --remove-service =v, --permanent, --reload, --zone =v, --state, --list-ports, --list-services, --get-active-zones, --get-default-zone, --add-rich-rule =v, --add-source =v, --timeout =v, -q --quiet, --complete-reload, --runtime-to-permanent, --check-config, --reset-to-defaults, --set-default-zone =v, --get-zones, --get-services, --get-zone-of-interface =v, --get-zone-of-source =v, --list-all-zones, --list-interfaces, --list-sources, --list-rich-rules, --list-forward-ports, --list-protocols, --list-source-ports, --list-icmp-blocks, --info-zone =v, --info-service =v, --new-zone =v, --delete-zone =v, --new-service =v, --delete-service =v, --service =v, --add-interface =v, --change-interface =v, --remove-interface =v, --query-interface =v, --change-source =v, --remove-source =v, --query-source =v, --query-port =v, --query-service =v, --remove-rich-rule =v, --query-rich-rule =v, --add-forward-port =v, --remove-forward-port =v, --query-forward-port =v, --add-masquerade, --remove-masquerade, --query-masquerade, --add-protocol =v, --remove-protocol =v, --add-icmp-block =v, --remove-icmp-block =v, --get-icmptypes, --get-log-denied, --set-log-denied =v, --panic-on, --panic-off, --query-panic') });
  add('iptables', { cat: 'net', extraOpts: {'--dport':'送り先のポートが {v} のものに対して行う','--sport':'送り元のポートが {v} のものに対して行う','--state':'接続の状態が {v} のものに対して行う','--ctstate':'接続の状態が {v} のものに対して行う','--dports':'送り先のポートが {v} のどれかのものに対して行う','--to-destination':'送り先を {v} に書き換える','--to-source':'送り元を {v} に書き換える','--to-ports':'ポート {v} に送る','--limit':'{v} の速さまでの通信に合わせる','--limit-burst':'続けて {v} 個までは、速さの制限より多くても合わせる','--comment':'ルールに、説明 {v} を付ける','--icmp-type':'ICMP の種類が {v} のものに対して行う','--reject-with':'断るときに、{v} を返す','--log-prefix':'記録の先頭に {v} を付ける','--mac-source':'送り元の MAC アドレスが {v} のものに対して行う'}, args: '番号など:raw*', opts: o('-A --append =v, -I --insert =v, -D --delete =v, -L --list, -F --flush, -p --protocol =v, -s --source =v, -d --destination =v, -j --jump =v, -n --numeric, -i --in-interface =v, -o --out-interface =v, -t --table =v, -P --policy =v, -v --verbose, -S --list-rules, -m --match =v, --line-numbers, -N --new-chain =v, -X --delete-chain, -Z --zero') });
  add('ip6tables', { cat: 'net', extraOpts: {'--dport':'送り先のポートが {v} のものに対して行う','--sport':'送り元のポートが {v} のものに対して行う','--to-destination':'送り先を {v} に書き換える','--to-source':'送り元を {v} に書き換える','--to-ports':'ポート {v} に送る','--limit':'{v} の速さまでの通信に合わせる','--limit-burst':'続けて {v} 個までは、速さの制限より多くても合わせる','--comment':'ルールに、説明 {v} を付ける','--icmp-type':'ICMP の種類が {v} のものに対して行う','--reject-with':'断るときに、{v} を返す','--log-prefix':'記録の先頭に {v} を付ける','--mac-source':'送り元の MAC アドレスが {v} のものに対して行う'}, args: '番号など:raw*', opts: o('-A --append =v, -I --insert =v, -D --delete =v, -L --list, -F --flush, -p --protocol =v, -s --source =v, -d --destination =v, -j --jump =v, -n --numeric, -i --in-interface =v, -o --out-interface =v, -t --table =v, -P --policy =v, -v --verbose, -S --list-rules, -m --match =v, --line-numbers, -N --new-chain =v, -X --delete-chain, -Z --zero') });
  add('whois', { cat: 'net', args: '調べるもの+', opts: o('-h =v') });
  add('mail mailx', { cat: 'net', args: '宛先*', opts: o('-s =v, -c =v, -b =v, -u =v, -a =v') });
  add('ftp', { cat: 'net', args: '相手:host? ポート?', opts: o('-i, -n, -p, -v') });
  add('sshfs', { cat: 'net', args: '相手の場所:remote 手元の場所:path', opts: o('-p =v, -o =v, -C') });
  add('sshpass', { cat: 'net', style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-p =v, -e, -f =v') });
  add('dhclient', { cat: 'net', args: 'インターフェース*', opts: o('-r, -v') });
  add('git', { cat: 'dev', style: 'posix', opts: o('-C =v, -c =v, -p --paginate, -P --no-pager, --git-dir =v, --exec-path [=v], --html-path, --man-path, --work-tree =v, --version -v'), subs: {
    'init': { negate: ' --shared ', args: '場所:path?', opts: o('-b --initial-branch =v, --bare, -q --quiet, --template =v, --shared [=v], --separate-git-dir =v, --object-format =v') },
    'clone': { negate: ' --ipv4 --ipv6 ', args: 'リポジトリ:url 場所:path?', opts: o('-b --branch =v, --depth =v, --recurse-submodules [=v], --single-branch, --bare, --mirror, -q --quiet, -o --origin =v, -n --no-checkout, --filter =v, --sparse, --no-single-branch, --no-tags, --shallow-since =v, --shallow-exclude =v, --shallow-submodules, --remote-submodules, -j --jobs =v, -l --local, --no-hardlinks, -s --shared, --reference =v, --reference-if-able =v, --dissociate, -c --config =v, --template =v, --separate-git-dir =v, -v --verbose, --progress, -4 --ipv4, -6 --ipv6') },
    'status': { shortOptional: ['-u'], negate: ' --find-renames ', args: 'ファイル:path*', opts: o('-s --short, -b --branch, --ignored [=v], --porcelain [=v], --long, -u --untracked-files [=v], --show-stash, -v --verbose, -z, --ahead-behind, --no-ahead-behind, --no-renames, --find-renames [=v], --column [=v], --ignore-submodules [=v]') },
    'add': { negate: '  ', args: 'ファイル:path*', opts: o('-A --all --no-ignore-removal, -p --patch, -u --update, -f --force, -n --dry-run, -N --intent-to-add, -v --verbose, -i --interactive, -e --edit, --renormalize, --refresh, --ignore-errors, --ignore-missing, --ignore-removal --no-all, --sparse, --chmod =v, --pathspec-from-file =v') },
    'commit': { shortOptional: ['-u','-S'], negate: ' --trailer ', args: 'ファイル:path*', opts: o('-m --message =v, -a --all, --amend, --no-edit, --allow-empty, -n --no-verify, -v --verbose, -F --file =v, -s --signoff, -S --gpg-sign [=v], -C --reuse-message =v, --author =v, --date =v, --fixup =v, -q --quiet, -c --reedit-message =v, --squash =v, --reset-author, --trailer =v, -t --template =v, -e --edit, --cleanup =v, -i --include, -o --only, -p --patch, --interactive, --dry-run, --short, --porcelain, --allow-empty-message, --no-gpg-sign, --no-post-rewrite, --status, --no-status, -u --untracked-files [=v]') },
    'push': { negate: ' --ipv4 --ipv6 ', args: 'リモート? ブランチ*', opts: o('-u --set-upstream, -f --force, --force-with-lease [=v], -d --delete, --tags, --all --branches, -n --dry-run, --follow-tags, --no-verify, -q --quiet, --mirror, --atomic, --prune, --force-if-includes, -o --push-option =v, --signed [=v], --recurse-submodules =v, --no-recurse-submodules, --porcelain, --progress, -v --verbose, --repo =v, --receive-pack --exec =v, --thin, -4 --ipv4, -6 --ipv6') },
    'pull': { negate: ' --ff-only --unshallow ', args: 'リモート? ブランチ*', opts: o('-r --rebase [=v], --ff-only, --no-rebase, --autostash, -p --prune, -q --quiet, --ff, --no-ff, --squash, --commit, --no-commit, -e --edit, --no-edit, --stat, -n --no-stat, --signoff, --no-verify, -S --gpg-sign [=v], -s --strategy =v, -X --strategy-option =v, --allow-unrelated-histories, --no-autostash, --all, -a --append, -f --force, -t --tags, --no-tags, -j --jobs =v, --dry-run, -k --keep, --depth =v, --deepen =v, --unshallow, --recurse-submodules [=v], --set-upstream, --verify-signatures, -v --verbose, --progress, -4 --ipv4, -6 --ipv6') },
    'fetch': { negate: ' --unshallow --refetch --refmap --ipv4 --ipv6 ', args: 'リモート? ブランチ*', opts: o('-p --prune, --all, -t --tags, --depth =v, --unshallow, -f --force, -n --no-tags, -P --prune-tags, -a --append, --atomic, -m --multiple, -j --jobs =v, --recurse-submodules [=v], --no-recurse-submodules, --dry-run, --porcelain, -k --keep, -u --update-head-ok, --deepen =v, --shallow-since =v, --shallow-exclude =v, --refetch, --filter =v, --set-upstream, --refmap =v, -q --quiet, -v --verbose, --progress, -4 --ipv4, -6 --ipv6') },
    'checkout': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const find = (/** @type {string} */ n) => info.opts.find((/** @type {any} */ o) => o.name === n || o.opt.names.includes(n));
    const had = (/** @type {string[]} */ ...list) => list.map(find).filter(Boolean).map((/** @type {any} */ o) => C(o.name));
    const file = info.sub.name === 'checkout';
    const stop = 'エラーになり、切り替えない';
    const both = (/** @type {string[]} */ list) => `${list.join(' と ')} は、一緒に書けないので、${stop}`;
    const makers = file ? ['-b', '-B', '--orphan'] : ['-c', '-C', '--orphan'];
    const make = had(...makers);
    const eaten = makers.map(find).find((/** @type {any} */ o) => o && /^-./.test(o.value || ''));
    if (eaten) return `${C(eaten.name)} のすぐあとの ${C(eaten.value)} が、ブランチの名前として読まれるので、${stop}`;
    const own = info.operands;
    // 変数は、空かもしれず、いくつになるかも分からないので、数えない
    const sure = (/** @type {any[]} */ l) => l.filter((o) => !o.word.dynamic);
    const why = () => {
      const bad = info.opts.find((/** @type {any} */ o) => o.value && !(o.valueWord && o.valueWord.dynamic) && (o.opt.names.includes('--conflict') ? !/^(?:merge|diff3|zdiff3)$/.test(o.value) : o.opt.names.includes('--track') && !/^(?:direct|inherit)$/.test(o.value)));
      if (bad) return `${C(bad.name)} の値に ${C(bad.value)} は書けないので、${stop}`;
      const detach = had('--detach'), force = had('-f'), merge = had('-m', '--conflict'), side = had('--ours', '--theirs'), track = had('-t', '--no-track'), one = had('-p');
      if (make.length > 1) return both(make);
      if (make.length && detach.length) return both([make[0], detach[0]]);
      if (find('--orphan') && track.length) return both([make[0], track[0]]);
      if (detach.length && track.length) return both([detach[0], track[0]]);
      if (force.length && merge.length) return both([force[0], merge[0]]);
      if (file) {
        // ファイルを戻すときだけのものと、ブランチを切り替えるときだけのもの
        const back = [...side, ...had('--overlay', '--no-overlay'), ...one];
        const move = [...make, ...detach, ...track, ...had('-l')];
        if (side.length && (force.length || merge.length)) return both([side[0], [...force, ...merge][0]]);
        if (one.length && (force.length || merge.length)) return both([one[0], [...force, ...merge][0]]);
        if (one.length && find('--overlay')) return both([one[0], C('--overlay')]);
        if (back.length && move.length) return both([move[0], back[0]]);
        const after = info.afterDash === null ? [] : own.slice(info.afterDash);
        const before = info.afterDash === null ? own : own.slice(0, info.afterDash);
        if (move.length && (sure(own).length > 1 || sure(after).length)) return make.length ? `ブランチを作るのと、ファイルを元に戻すのは、一緒にできないので、${stop}` : `${C((sure(after)[0] || sure(own)[1]).word.text)} が、元に戻すファイルとして読まれ、${move[0]} とは一緒に使えないので、エラーになり、何も変わらない`;
        if (back.length && !one.length && sure(before).length && info.afterDash !== null && !after.length) return `${back[0]} は、ブランチを切り替えるときには書けないので、${stop}`;
        if ((side.length || merge.length) && sure(before).length && sure(after).length) return `${[...side, ...merge][0]} は、${C(sure(before)[0].word.text)} のように、戻す元を書いたときには使えないので、エラーになり、何も変わらない`;
      }
      if (own.length === 1 && track.length && !make.length && !own[0].word.dynamic && !/^(?:refs\/)?(?:remotes\/)?[^/]+\/./.test(own[0].word.value)) return `${track[0]} には、${C('origin/a')} のように、リモートの名前から書いたブランチが必要なので、${stop}`;
      if (file) return '';
      if (sure(own).length && find('--orphan')) return `${C('--orphan')} には、元にするものを書けないので、${stop}`;
      return sure(own).length > 1 ? `${make.length ? '元にするもの' : '切り替える先'}を 2 つ以上書いているので、${stop}` : '';
    };
    const text = why();
    const blank = text && makers.map(find).find((/** @type {any} */ o) => o && o.missing);
    return blank ? `${C(blank.name)} に、ブランチの名前を書いていないので、${stop}` : text;
  }, shortOptional: ['-t'], negate: ' --ours --theirs ', args: 'ブランチかファイル:path*', opts: o('-b =v, -B =v, -f --force, -t --track [=v], -d --detach, -2 --ours, -3 --theirs, -p --patch, -m --merge, --orphan =v, --conflict =v, --no-track, --guess, --no-guess, --overlay, --no-overlay, --ignore-other-worktrees, --recurse-submodules, --no-recurse-submodules, --pathspec-from-file =v, -l, -q --quiet, --progress') },
    'switch': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const find = (/** @type {string} */ n) => info.opts.find((/** @type {any} */ o) => o.name === n || o.opt.names.includes(n));
    const had = (/** @type {string[]} */ ...list) => list.map(find).filter(Boolean).map((/** @type {any} */ o) => C(o.name));
    const file = info.sub.name === 'checkout';
    const stop = 'エラーになり、切り替えない';
    const both = (/** @type {string[]} */ list) => `${list.join(' と ')} は、一緒に書けないので、${stop}`;
    const makers = file ? ['-b', '-B', '--orphan'] : ['-c', '-C', '--orphan'];
    const make = had(...makers);
    const eaten = makers.map(find).find((/** @type {any} */ o) => o && /^-./.test(o.value || ''));
    if (eaten) return `${C(eaten.name)} のすぐあとの ${C(eaten.value)} が、ブランチの名前として読まれるので、${stop}`;
    const own = info.operands;
    // 変数は、空かもしれず、いくつになるかも分からないので、数えない
    const sure = (/** @type {any[]} */ l) => l.filter((o) => !o.word.dynamic);
    const why = () => {
      const bad = info.opts.find((/** @type {any} */ o) => o.value && !(o.valueWord && o.valueWord.dynamic) && (o.opt.names.includes('--conflict') ? !/^(?:merge|diff3|zdiff3)$/.test(o.value) : o.opt.names.includes('--track') && !/^(?:direct|inherit)$/.test(o.value)));
      if (bad) return `${C(bad.name)} の値に ${C(bad.value)} は書けないので、${stop}`;
      const detach = had('--detach'), force = had('-f'), merge = had('-m', '--conflict'), side = had('--ours', '--theirs'), track = had('-t', '--no-track'), one = had('-p');
      if (make.length > 1) return both(make);
      if (make.length && detach.length) return both([make[0], detach[0]]);
      if (find('--orphan') && track.length) return both([make[0], track[0]]);
      if (detach.length && track.length) return both([detach[0], track[0]]);
      if (force.length && merge.length) return both([force[0], merge[0]]);
      if (file) {
        // ファイルを戻すときだけのものと、ブランチを切り替えるときだけのもの
        const back = [...side, ...had('--overlay', '--no-overlay'), ...one];
        const move = [...make, ...detach, ...track, ...had('-l')];
        if (side.length && (force.length || merge.length)) return both([side[0], [...force, ...merge][0]]);
        if (one.length && (force.length || merge.length)) return both([one[0], [...force, ...merge][0]]);
        if (one.length && find('--overlay')) return both([one[0], C('--overlay')]);
        if (back.length && move.length) return both([move[0], back[0]]);
        const after = info.afterDash === null ? [] : own.slice(info.afterDash);
        const before = info.afterDash === null ? own : own.slice(0, info.afterDash);
        if (move.length && (sure(own).length > 1 || sure(after).length)) return make.length ? `ブランチを作るのと、ファイルを元に戻すのは、一緒にできないので、${stop}` : `${C((sure(after)[0] || sure(own)[1]).word.text)} が、元に戻すファイルとして読まれ、${move[0]} とは一緒に使えないので、エラーになり、何も変わらない`;
        if (back.length && !one.length && sure(before).length && info.afterDash !== null && !after.length) return `${back[0]} は、ブランチを切り替えるときには書けないので、${stop}`;
        if ((side.length || merge.length) && sure(before).length && sure(after).length) return `${[...side, ...merge][0]} は、${C(sure(before)[0].word.text)} のように、戻す元を書いたときには使えないので、エラーになり、何も変わらない`;
      }
      if (own.length === 1 && track.length && !make.length && !own[0].word.dynamic && !/^(?:refs\/)?(?:remotes\/)?[^/]+\/./.test(own[0].word.value)) return `${track[0]} には、${C('origin/a')} のように、リモートの名前から書いたブランチが必要なので、${stop}`;
      if (file) return '';
      if (sure(own).length && find('--orphan')) return `${C('--orphan')} には、元にするものを書けないので、${stop}`;
      return sure(own).length > 1 ? `${make.length ? '元にするもの' : '切り替える先'}を 2 つ以上書いているので、${stop}` : '';
    };
    const text = why();
    const blank = text && makers.map(find).find((/** @type {any} */ o) => o && o.missing);
    return blank ? `${C(blank.name)} に、ブランチの名前を書いていないので、${stop}` : text;
  }, shortOptional: ['-t'], negate: '  ', args: (x) => (x.has('--orphan') ? '' : x.has('-c', '-C') ? '元にするもの?' : 'ブランチ?'), opts: o('-c --create =v, -C --force-create =v, -d --detach, -f --force --discard-changes, -t --track [=v], -m --merge, --orphan =v, --conflict =v, --no-track, --guess, --no-guess, --ignore-other-worktrees, --recurse-submodules, -q --quiet, --progress') },
    'restore': { negate: ' --ours --theirs ', args: 'ファイル:path*', opts: o('-S --staged, -s --source =v, -W --worktree, -p --patch, -2 --ours, -3 --theirs, -m --merge, --conflict =v, --ignore-unmerged, --overlay, --no-overlay, --recurse-submodules, --pathspec-from-file =v, -q --quiet, --progress') },
    'branch': { valueNext: ['--merged','--no-merged','--contains','--no-contains'], negate: ' --all --remotes --merged --contains ', args: 'ブランチ? 元にするもの?', opts: o('-d --delete, -D, -a --all, -r --remotes, -m --move, -v -vv --verbose, --show-current, -u --set-upstream-to =v, -f --force, --merged [=v], -M, -l --list [=v], --contains [=v], --no-contains [=v], --no-merged [=v], --points-at =v, --sort =v, --format =v, -c --copy, -C, -t --track [=v], --no-track, --unset-upstream, --edit-description, --create-reflog, -i --ignore-case, --abbrev [=v], --no-abbrev, --column [=v], --no-column, --color [=v], --no-color, -q --quiet') },
    'merge': { negate: ' --ff-only --file ', args: 'ブランチ*', opts: o('--no-ff, --abort, --squash, --ff-only, --continue, --no-commit, -m =v, --no-edit, -X --strategy-option =v, --ff, --commit, -e --edit, -F --file =v, --quit, -s --strategy =v, --allow-unrelated-histories, --autostash, --no-autostash, --stat, -n --no-stat, --log [=v], --signoff, --no-verify, -S --gpg-sign [=v], --verify-signatures, -q --quiet, -v --verbose, --progress') },
    'rebase': { shortOptional: ['-r'], negate: ' --interactive --continue --abort --skip --quit --edit-todo --show-current-patch --empty --stat --merge --apply ', args: (x) => (x.has('--onto') ? 'ここまでは含めないコミット? ブランチ?' : '付け直す先? ブランチ?'), opts: o('-i --interactive, --continue, --abort, --skip, --onto =v, --autosquash, --autostash, --root, --quit, --edit-todo, --show-current-patch, --keep-base, -x --exec =v:script, -r --rebase-merges [=v], --update-refs, --no-autosquash, --no-autostash, -f --force-rebase --no-ff, --signoff, -S --gpg-sign [=v], -s --strategy =v, -X --strategy-option =v, --empty =v, --no-verify, --committer-date-is-author-date, --reset-author-date --ignore-date, --ignore-whitespace, --fork-point, --no-fork-point, --reapply-cherry-picks, --stat, -n --no-stat, -m --merge, --apply, -q --quiet, -v --verbose') },
    'log': { shortOptional: ['-M','-C','-B','-X'], num: '{v} 件まで表示する', negate: ' --after --all --all-match --ancestry-path --anchored --author --author-date-order --before --boundary --branches --break-rewrites --check --cherry --cherry-mark --cherry-pick --children --color-words --date --date-order --diff-algorithm --diff-filter --dirstat --dst-prefix --encoding --exclude --extended-regexp --find-object --find-renames --first-parent --fixed-strings --format --full-history --glob --grep --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --invert-grep --irreversible-delete --left-right --line-prefix --max-count --minimal --name-only --name-status --not --numstat --oneline --output --parents --patch-with-stat --patience --perl-regexp --pickaxe-all --pickaxe-regex --pretty --raw --reflog --regexp-ignore-case --relative-date --remotes --reverse --shortstat --simplify-by-decoration --since --skip --src-prefix --stdin --submodule --tags --topo-order --unified --until --walk-reflogs --word-diff --word-diff-regex --ws-error-highlight --binary --cc --committer --left-only --right-only --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: '範囲かファイル:path*', opts: o('--oneline, --graph, -n --max-count =v, -p -u --patch, --stat [=v], --all, --author =v, --grep =v, --since --after =v, --until --before =v, -S =v, -G =v, --follow, --decorate [=v], --reverse, --merges, --no-merges, --pretty [=v], --format =v, --name-only, --name-status, -L =v, --abbrev-commit, --date =v, --branches [=v], --tags [=v], --remotes [=v], --glob =v, --exclude =v, --not, --first-parent, --skip =v, --committer =v, -i --regexp-ignore-case, -E --extended-regexp, -F --fixed-strings, -P --perl-regexp, --all-match, --invert-grep, --min-parents =v, --max-parents =v, --left-right, --left-only, --right-only, --cherry-pick, --cherry-mark, --cherry, --boundary, --ancestry-path [=v], --simplify-by-decoration, --full-history, --no-walk [=v], --topo-order, --date-order, --author-date-order, --parents, --children, --reflog, --stdin, --quiet -q, -g --walk-reflogs, --no-decorate, --decorate-refs =v, --decorate-refs-exclude =v, --source, --relative-date, --no-abbrev-commit, --show-signature, --notes [=v], --no-notes, --encoding =v, --no-mailmap, --mailmap --use-mailmap, -m, -c, --cc, --diff-merges =v, -s --no-patch, -U --unified =v, -W --function-context, --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'diff': { shortOptional: ['-M','-C','-B','-X'], negate: ' --anchored --break-rewrites --cached --check --color-words --diff-algorithm --diff-filter --dirstat --dst-prefix --find-object --find-renames --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --irreversible-delete --line-prefix --merge-base --minimal --name-only --name-status --numstat --output --patch-with-stat --patience --pickaxe-all --pickaxe-regex --raw --shortstat --src-prefix --staged --submodule --unified --word-diff --word-diff-regex --ws-error-highlight --binary --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: 'コミットかファイル:path*', opts: o('--staged --cached, --stat [=v], --name-only, -w --ignore-all-space, --name-status, -b --ignore-space-change, --no-index, --merge-base, --quiet, --word-diff [=v], -U --unified =v, --color-words [=v], -p -u --patch, -s --no-patch, -W --function-context, --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff-regex =v, --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'show': { shortOptional: ['-M','-C','-B','-X'], negate: ' --after --all --all-match --ancestry-path --anchored --author --author-date-order --before --boundary --branches --break-rewrites --check --cherry --cherry-mark --cherry-pick --children --color-words --date --date-order --diff-algorithm --diff-filter --dirstat --dst-prefix --encoding --exclude --extended-regexp --find-object --find-renames --first-parent --fixed-strings --format --full-history --glob --grep --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --invert-grep --irreversible-delete --left-right --line-prefix --minimal --name-only --name-status --not --numstat --oneline --output --parents --patch-with-stat --patience --perl-regexp --pickaxe-all --pickaxe-regex --pretty --raw --reflog --regexp-ignore-case --relative-date --remotes --shortstat --simplify-by-decoration --since --skip --src-prefix --stdin --submodule --tags --topo-order --unified --until --walk-reflogs --word-diff --word-diff-regex --ws-error-highlight --binary --cc --committer --left-only --right-only --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: 'コミットなど*', opts: o('--stat [=v], --name-only, --oneline, -s --no-patch, -g --walk-reflogs, --no-decorate, --decorate [=v], --decorate-refs =v, --decorate-refs-exclude =v, --source, --pretty [=v], --format =v, --date =v, --relative-date, --no-abbrev-commit, --show-signature, --notes [=v], --no-notes, --encoding =v, --no-mailmap, --mailmap --use-mailmap, -m, -c, --cc, --diff-merges =v, -L =v, --all, --branches [=v], --tags [=v], --remotes [=v], --glob =v, --exclude =v, --not, --first-parent, --skip =v, --merges, --no-merges, --author =v, --grep =v, --since --after =v, --until --before =v, --committer =v, -i --regexp-ignore-case, -E --extended-regexp, -F --fixed-strings, -P --perl-regexp, --all-match, --invert-grep, --min-parents =v, --max-parents =v, --left-right, --left-only, --right-only, --cherry-pick, --cherry-mark, --cherry, --boundary, --ancestry-path [=v], --simplify-by-decoration, --full-history, --no-walk [=v], --topo-order, --date-order, --author-date-order, --parents, --children, --reflog, --stdin, --quiet -q, -p -u --patch, -U --unified =v, -W --function-context, --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --name-status, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'reset': { negate: ' --soft --mixed --hard --keep --merge ', args: 'コミットかファイル:path*', opts: o('--soft, --mixed, --hard, --keep, --merge, -p --patch, -q --quiet, -N --intent-to-add, --no-refresh, --recurse-submodules, --pathspec-from-file =v') },
    'revert': { negate: ' --abort --continue --skip --quit ', args: 'コミット*', opts: o('-n --no-commit, --no-edit, -m --mainline =v, --abort, --continue, --skip, --quit, -e --edit, -s --signoff, -S --gpg-sign [=v], --strategy =v, -X --strategy-option =v, --reference') },
    'cherry-pick': { negate: ' --abort --continue --skip --quit ', args: 'コミット*', opts: o('-n --no-commit, -x, --abort, --continue, -e --edit, -m --mainline =v, --skip, --quit, -s --signoff, -S --gpg-sign [=v], --strategy =v, -X --strategy-option =v, --ff, --allow-empty, --allow-empty-message, --keep-redundant-commits') },
    'stash': { negate: '  ', twins: ['--all','--include-untracked'], opts: o('-u --include-untracked, -m --message =v, -p --patch, -k --keep-index, -S --staged, -a --all, -q --quiet'), subs: {
      'push': { negate: '  ', twins: ['--all','--include-untracked'], args: 'ファイル:path*', opts: o('-u --include-untracked, -m --message =v, -p --patch, -k --keep-index, -q --quiet, -S --staged, -a --all, --no-keep-index, --pathspec-from-file =v') },
      'pop': { negate: '  ', args: '記録?', opts: o('--index, -q --quiet') },
      'apply': { negate: '  ', args: '記録?', opts: o('--index, -q --quiet') },
      'list': {},
      'show': { negate: ' --anchored --break-rewrites --check --color-words --diff-algorithm --diff-filter --dirstat --dst-prefix --find-object --find-renames --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --irreversible-delete --line-prefix --minimal --name-only --name-status --numstat --only-untracked --output --patch-with-stat --patience --pickaxe-all --pickaxe-regex --raw --shortstat --src-prefix --submodule --unified --word-diff --word-diff-regex --ws-error-highlight --binary --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes --no-quiet ', args: '記録?', opts: o('-p --patch, --stat [=v], --name-only, --name-status, -u --include-untracked, --only-untracked, -s --no-patch, -U --unified =v, -W --function-context, --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
      'drop': { negate: '  ', args: '記録?', opts: o('-q --quiet') },
      'clear': {},
    } },
    'remote': { negate: '  ', opts: o('-v --verbose'), subs: {
      'add': { negate: '  ', args: '名前 URL:url', opts: o('-f, -t =v, -m =v, --tags, --no-tags, --mirror =v') },
      'remove rm': { args: '名前' },
      'set-url': { negate: '  ', args: '名前 URL:url', opts: o('--push, --add, --delete') },
      'rename': { args: '今の名前 新しい名前' },
      'show': { args: '名前*', opts: o('-n') },
      'prune': { negate: '  ', args: '名前+', opts: o('-n --dry-run') },
      'get-url': { negate: '  ', args: '名前', opts: o('--push, --all') },
    } },
    'tag': { valueNext: ['--merged','--no-merged','--contains','--no-contains','--points-at'], shortOptional: ['-n'], negate: ' --message --delete --list --verify --contains --merged ', args: 'タグ? コミット?', opts: o('-a --annotate, -m --message =v, -d --delete, -l --list, -f --force, -n [=v], -v --verify, -s --sign, -u --local-user =v, -F --file =v, -e --edit, --sort =v, --contains [=v], --no-contains [=v], --merged [=v], --no-merged [=v], --points-at [=v], --format =v, --column [=v], -i --ignore-case, --color [=v], --create-reflog') },
    'clean': { negate: ' --exclude ', args: 'ファイル:path*', opts: o('-n --dry-run, -f --force, -d, -x, -X, -i --interactive, -e --exclude =v, -q --quiet') },
    'rm': { negate: '  ', args: 'ファイル:path*', opts: o('--cached, -r, -f --force, -n --dry-run, -q --quiet, --ignore-unmatch, --sparse, --pathspec-from-file =v') },
    'mv': { negate: '  ', args: '元:path+ 先:path', opts: o('-f --force, -n --dry-run, -k, -v --verbose, --sparse') },
    'config': { negate: ' --bool --int --path --bool-or-int --expiry-date ', args: '項目? 値? 条件?', opts: o('--type =v, --bool, --int, --global, -l --list, --unset, --local, --system, -e --edit, --get, --show-origin, -f --file =v, --worktree, --blob =v, --get-all, --get-regexp, --get-urlmatch, --add, --replace-all, --unset-all, --rename-section, --remove-section, --fixed-value, --show-scope, --name-only, --includes, --no-includes, --default =v, --path, --bool-or-int, --expiry-date, -z --null') },
    'blame': { negate: ' --date --first-parent --since --reverse ', whole: true, loose: ' --no-incremental --no-score-debug --no-show-stats --no-contents ', args: 'コミットかファイル:path+', opts: o('-L =v, -w, -C, -M, -e --show-email, -s, -l, -t, -n --show-number, -f --show-name, -b, -p --porcelain, --line-porcelain, --root, --date =v, --since =v, --ignore-rev =v, --ignore-revs-file =v, --reverse, --first-parent, --abbrev =v, --color-lines, --color-by-age, --progress') },
    'grep': { negate: ' --and --or --not --max-depth ', args: (x) => (x.has('-e', '-f') ? 'コミットかファイル:path*' : 'パターン:pattern コミットかファイル:path*'), opts: o('-n --line-number, -i --ignore-case, -l --files-with-matches --name-only, -w --word-regexp, -E --extended-regexp, -F --fixed-strings, -c --count, --cached, -q --quiet, -v --invert-match, -e =v, -f =v, --and, --or, --not, --all-match, -G --basic-regexp, -P --perl-regexp, -h, -H, -L --files-without-match, -o --only-matching, -A --after-context =v, -B --before-context =v, -C --context =v, -p --show-function, -W --function-context, -m --max-count =v, --max-depth =v, -r --recursive, --no-recursive, --column, --heading, --break, --full-name, --untracked, --no-index, --exclude-standard, --no-exclude-standard, --recurse-submodules, -a --text, -I, -z --null, -O --open-files-in-pager [=v], --threads =v, --color [=v], --no-color') },
    'hash-object': { negate: '  ', args: 'ファイル:path*', opts: o('-w, -t =v, --stdin, --stdin-paths, --no-filters, --path =v, --literally') },
    'diff-index': { negate: ' --anchored --break-rewrites --cached --check --color-words --diff-algorithm --diff-filter --dirstat --dst-prefix --find-object --find-renames --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --irreversible-delete --line-prefix --minimal --name-only --name-status --numstat --output --patch-with-stat --patience --pickaxe-all --pickaxe-regex --raw --shortstat --src-prefix --submodule --unified --word-diff --word-diff-regex --ws-error-highlight --binary --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: 'コミット ファイル:path*', opts: o('--cached, --quiet, --check, --name-only, -p -u --patch, -s --no-patch, -U --unified =v, -W --function-context, --stat [=v], --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --name-status, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'update-index': { negate: ' --refresh --assume-unchanged --skip-worktree --chmod --really-refresh --cacheinfo --index-info --stdin ', args: 'ファイル:path*', opts: o('--refresh, --assume-unchanged, --no-assume-unchanged, --skip-worktree, --no-skip-worktree, --chmod =v, -q, --add, --remove, --force-remove, --replace, --really-refresh, --cacheinfo =v, --index-info, --stdin, -z, --ignore-missing, --index-version =v, --untracked-cache, --verbose') },
    'symbolic-ref': { negate: '  ', args: '名前 指す先?', opts: o('--short, -q --quiet, -d --delete, -m =v') },
    'ls-tree': { negate: ' --name-only --long --name-status --object-only --format ', args: 'コミット 場所:path*', opts: o('-r, --name-only, -l --long, -d, -t, -z, --name-status, --object-only, --full-name, --full-tree, --abbrev [=v], --format =v') },
    'cat-file': { negate: ' --batch --batch-check --batch-all-objects --textconv --filters ', args: '番号か名前+', opts: o('-p, -t, -s, -e, --batch [=v], --batch-check [=v], --batch-all-objects, --follow-symlinks, --textconv, --filters, --path =v') },
    'for-each-ref': { negate: ' --merged --contains ', args: 'パターン*', opts: o('--format =v, --sort =v, --count =v, --merged [=v], --contains [=v], --no-contains [=v], --no-merged [=v], --points-at =v, --exclude =v, --ignore-case, --shell, --python, --color [=v]') },
    'show-ref': { negate: '  ', args: 'パターン*', opts: o('--verify, -q --quiet, --tags, --heads --branches, --head, -d --dereference, -s --hash [=v], --exists, --abbrev [=v]') },
    'merge-base': { negate: ' --is-ancestor --octopus --independent --fork-point ', args: 'コミット+', opts: o('--is-ancestor, -a --all, --octopus, --independent, --fork-point') },
    'rev-list': { negate: ' --after --all --all-match --ancestry-path --author --author-date-order --before --bisect --boundary --branches --cherry --cherry-mark --cherry-pick --children --count --date-order --disk-usage --exclude --extended-regexp --first-parent --fixed-strings --full-history --glob --grep --header --invert-grep --left-right --max-count --not --objects --parents --perl-regexp --reflog --regexp-ignore-case --remotes --reverse --simplify-by-decoration --since --skip --stdin --tags --topo-order --until --committer --left-only --right-only ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes --no-graph --no-show-signature --no-progress --no-filter --no-object-names --no-commit-header ', args: '範囲+ ファイル:path*', opts: o('--count, --objects, --disk-usage [=v], --abbrev-commit, --header, --bisect, --since --after =v, --until --before =v, -n --max-count =v, --all, --reverse, --no-merges, --left-right, --branches [=v], --tags [=v], --remotes [=v], --glob =v, --exclude =v, --not, --first-parent, --skip =v, --merges, --author =v, --grep =v, --committer =v, -i --regexp-ignore-case, -E --extended-regexp, -F --fixed-strings, -P --perl-regexp, --all-match, --invert-grep, --min-parents =v, --max-parents =v, --left-only, --right-only, --cherry-pick, --cherry-mark, --cherry, --boundary, --ancestry-path [=v], --simplify-by-decoration, --full-history, --no-walk [=v], --topo-order, --date-order, --author-date-order, --parents, --children, --reflog, --stdin, --quiet -q') },
    'ls-remote': { negate: '  ', args: 'リモート? パターン*', opts: o('--heads, --tags, --exit-code, -q --quiet, --refs, --get-url, --sort =v, --symref, --upload-pack =v') },
    'check-ignore': { negate: '  ', args: 'ファイル:path+', opts: o('-v --verbose, -q --quiet, --stdin, -z, -n --non-matching, --no-index') },
    'count-objects': { negate: '  ', opts: o('-v --verbose, -H --human-readable') },
    'reflog': { num: '{v} 件まで表示する', negate: ' --all --date --expire --max-count ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: '操作か対象*', opts: o('-n --max-count =v, --all, --date =v, --expire =v') },
    'rev-parse': { args: '名前*', opts: o('--short [=v], --abbrev-ref [=v], --show-toplevel, --verify, --git-dir, --is-inside-work-tree, -q --quiet, --sq-quote, --default =v, --prefix =v, --not, --symbolic, --symbolic-full-name, --all, --branches [=v], --tags [=v], --remotes [=v], --glob =v, --exclude =v, --disambiguate =v, --path-format =v, --git-common-dir, --git-path =v, --absolute-git-dir, --is-inside-git-dir, --is-bare-repository, --is-shallow-repository, --show-cdup, --show-prefix, --show-superproject-working-tree') },
    'submodule': { passThrough: true, args: '操作? その他*', opts: o('-q --quiet') },
    'worktree': { subs: {
      'add': { negate: '  ', args: '場所:path ブランチなど?', opts: o('-b =v, -B =v, -f --force, -d --detach') },
      'list': { negate: '  ', opts: o('--porcelain') },
      'remove': { negate: '  ', args: '場所:path', opts: o('-f --force') },
      'prune': { negate: '  ', opts: o('-n --dry-run, -v --verbose') },
    } },
    'bisect': { subs: {
      'start': { args: '不具合のあるコミット:ref? 不具合のないコミット:ref*', opts: o('--term-new --term-bad =v, --term-old --term-good =v, --no-checkout, --first-parent') },
      'good': { args: 'コミット:ref*' },
      'bad': { args: 'コミット:ref?' },
      'old': { args: 'コミット:ref*' },
      'new': { args: 'コミット:ref?' },
      'skip': { args: 'コミット:ref*' },
      'reset': { args: 'コミット:ref?' },
      'run': { style: 'posix', nest: 0, args: '実行するコマンド:cmd' },
      'log': {},
      'replay': { args: '記録のファイル:path' },
      'visualize view': {},
      'terms': {},
      'next': {},
    } },
    'describe': { negate: '  ', args: 'コミット*', opts: o('--tags, --always, --dirty [=v], --abbrev =v, --all, --long, --contains, --exact-match, --match =v, --exclude =v, --first-parent, --candidates =v, --broken [=v], --debug') },
    'ls-files': { negate: ' --exclude-standard --exclude --exclude-from --full-name --format ', args: 'ファイル:path*', opts: o('-o --others, -m --modified, -d --deleted, --exclude-standard, -i --ignored, -s --stage, -u --unmerged, -k --killed, -t, -v, -z, -f, -x --exclude =v, -X --exclude-from =v, --exclude-per-directory =v, --directory, --no-empty-directory, --error-unmatch, --full-name, --recurse-submodules, --eol, --deduplicate, --abbrev [=v], --format =v') },
    'apply': { negate: ' --exclude --include --whitespace --directory ', args: 'パッチ:path*', opts: o('--check, --stat, --index, --cached, -R --reverse, -3 --3way, --reject, --whitespace =v, -p =v, -v --verbose, --exclude =v, --include =v, --directory =v, --numstat, --summary, --apply, -N --intent-to-add, --ignore-space-change --ignore-whitespace, --unidiff-zero, --recount, --inaccurate-eof, --unsafe-paths, --allow-empty, --no-add, -z, -q --quiet') },
    'am': { negate: ' --abort --continue --resolved --skip --quit --show-current-patch --allow-empty --empty ', args: 'パッチ:path*', opts: o('-3 --3way, --abort, --continue --resolved -r, --skip, -s --signoff, -q --quiet, -i --interactive, -n --no-verify, --quit, --show-current-patch [=v], -k --keep, --keep-non-patch, -m --message-id, --keep-cr, --whitespace =v, --ignore-space-change --ignore-whitespace, --directory =v, --exclude =v, --include =v, --patch-format =v, --reject, --allow-empty, --empty =v, --committer-date-is-author-date, --ignore-date, -S --gpg-sign [=v]') },
    'format-patch': { num: '新しい順に {v} 個のコミットに対して行う', negate: ' --anchored --break-rewrites --check --color-words --diff-algorithm --diff-filter --dirstat --dst-prefix --find-object --find-renames --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inline --inter-hunk-context --irreversible-delete --keep-subject --line-prefix --minimal --name-only --name-status --numstat --output --output-directory --patch-with-stat --patience --pickaxe-all --pickaxe-regex --raw --shortstat --src-prefix --subject-prefix --submodule --unified --word-diff --word-diff-regex --ws-error-highlight --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes --no-filename-max-length --no-description-file --no-creation-factor --no-cover-from-description --no-progress --no-force-in-body-from ', args: '範囲*', opts: o('-o --output-directory =v, --stdout, -s --signoff, --cover-letter, -v --reroll-count =v, -n --numbered, -N --no-numbered, --start-number =v, --numbered-files, --suffix =v, --rfc, --subject-prefix =v, -k --keep-subject, --to =v, --cc =v, --from [=v], --in-reply-to =v, --add-header =v, --thread [=v], --attach [=v], --inline [=v], --signature =v, --no-signature, --signature-file =v, --base =v, --interdiff =v, --range-diff =v, --ignore-if-in-upstream, --zero-commit, --no-binary, -q --quiet, -p -u --patch, --no-patch, -U --unified =v, -W --function-context, --stat [=v], --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --name-only, --name-status, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'gc': { negate: '  ', opts: o('--prune [=v], --aggressive, --auto, -q --quiet, --force, --keep-largest-pack, --cruft') },
    'fsck': { negate: '  ', args: '対象*', opts: o('--full, --lost-found, --unreachable, --no-dangling, --tags, --root, --cache, --no-reflogs, --connectivity-only, --strict, --dangling, --name-objects, --progress') },
    'mergetool': { args: 'ファイル:path*', opts: o('-t --tool =v, -y --no-prompt') },
    'difftool': { negate: ' --anchored --break-rewrites --cached --check --color-words --diff-algorithm --diff-filter --dirstat --dst-prefix --find-object --find-renames --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --irreversible-delete --line-prefix --minimal --name-only --name-status --numstat --output --patch-with-stat --patience --pickaxe-all --pickaxe-regex --raw --shortstat --src-prefix --staged --submodule --unified --word-diff --word-diff-regex --ws-error-highlight --binary --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: 'コミットかファイル:path*', opts: o('-t --tool =v, -d --dir-diff, --staged --cached, -y --no-prompt, -g --gui, -x --extcmd =v:script, --tool-help, --trust-exit-code, --no-symlinks, -p -u --patch, -s --no-patch, -U --unified =v, -W --function-context, --stat [=v], --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --name-only, --name-status, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'cherry': { args: '相手? ブランチ?', opts: o('-v') },
    'range-diff': { negate: ' --anchored --break-rewrites --check --color-words --diff-algorithm --diff-filter --dirstat --dst-prefix --find-object --find-renames --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --irreversible-delete --line-prefix --minimal --name-only --name-status --numstat --output --patch-with-stat --patience --pickaxe-all --pickaxe-regex --raw --shortstat --src-prefix --submodule --unified --word-diff --word-diff-regex --ws-error-highlight --binary --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: false, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: '範囲*', opts: o('--no-dual-color, --creation-factor =v, --left-only, --right-only, -s --no-patch, --stat [=v], -p -u --patch, -U --unified =v, -W --function-context, --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --name-only, --name-status, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'whatchanged': { negate: ' --after --all --all-match --ancestry-path --anchored --author --author-date-order --before --boundary --branches --break-rewrites --check --cherry --cherry-mark --cherry-pick --children --color-words --date --date-order --diff-algorithm --diff-filter --dirstat --dst-prefix --encoding --exclude --extended-regexp --find-object --find-renames --first-parent --fixed-strings --format --full-history --glob --grep --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --invert-grep --irreversible-delete --left-right --line-prefix --minimal --name-only --name-status --not --numstat --oneline --output --parents --patch-with-stat --patience --perl-regexp --pickaxe-all --pickaxe-regex --pretty --raw --reflog --regexp-ignore-case --relative-date --remotes --shortstat --simplify-by-decoration --since --skip --src-prefix --stdin --submodule --tags --topo-order --unified --until --walk-reflogs --word-diff --word-diff-regex --ws-error-highlight --binary --cc --committer --left-only --right-only --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: '範囲かファイル:path*', opts: o('-p --patch, --stat [=v], --all, --branches [=v], --tags [=v], --remotes [=v], --glob =v, --exclude =v, --not, --first-parent, --skip =v, --merges, --no-merges, --author =v, --grep =v, --since --after =v, --until --before =v, --committer =v, -i --regexp-ignore-case, -E --extended-regexp, -F --fixed-strings, -P --perl-regexp, --all-match, --invert-grep, --min-parents =v, --max-parents =v, --left-right, --left-only, --right-only, --cherry-pick, --cherry-mark, --cherry, --boundary, --ancestry-path [=v], --simplify-by-decoration, --full-history, --no-walk [=v], --topo-order, --date-order, --author-date-order, --parents, --children, --reflog, --stdin, --quiet -q, -g --walk-reflogs, --no-decorate, --decorate [=v], --decorate-refs =v, --decorate-refs-exclude =v, --source, --pretty [=v], --format =v, --date =v, --relative-date, --oneline, --no-abbrev-commit, --show-signature, --notes [=v], --no-notes, --encoding =v, --no-mailmap, --mailmap --use-mailmap, -m, -c, --cc, --diff-merges =v, -L =v, -u, -s --no-patch, -U --unified =v, -W --function-context, --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --name-only, --name-status, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'notes': { negate: '  ', args: '操作? 対象や値*', opts: o('-m =v, --ref =v') },
    'sparse-checkout': { args: '操作? 場所*', opts: o('--cone, --no-cone') },
    'filter-branch': { args: '範囲*', opts: o('--tree-filter =v:script, --index-filter =v:script, --msg-filter =v:script, --env-filter =v:script, --subdirectory-filter =v, --prune-empty, -f --force') },
    'bundle': { args: '操作 ファイル:path 範囲*', opts: o('--all') },
    'maintenance': { args: '操作', opts: o('--task =v, --auto') },
    'prune': { negate: '  ', args: '対象*', opts: o('-n --dry-run, -v --verbose, --expire =v, --progress') },
    'repack': { negate: ' --max-pack-size ', opts: o('-a, -d, -A, -q --quiet, -f, -F, -l --local, -n, -k --keep-unreachable, -b --write-bitmap-index, --window =v, --depth =v, --window-memory =v, --threads =v, --max-pack-size =v, --cruft') },
    'pack-refs': { negate: '  ', opts: o('--all, --prune, --no-prune') },
    'update-ref': { negate: '  ', args: '名前 コミット? 今のコミット?', opts: o('-d, -m =v, --stdin, --no-deref') },
    'commit-tree': { args: 'ツリー', opts: o('-p =v, -m =v, -F =v') },
    'write-tree': { negate: '  ', opts: o('--prefix =v') },
    'read-tree': { negate: ' --prefix ', args: 'ツリー*', opts: o('-m, -u, --reset, --empty, --prefix =v, -i, -v') },
    'checkout-index': { negate: ' --stage ', args: 'ファイル:path*', opts: o('-a --all, -f --force, --prefix =v, --stage =v, --temp, -u --index, -q --quiet, -z, --stdin') },
    'merge-file': { negate: '  ', args: '今のもの:path 元のもの:path 相手のもの:path', opts: o('-p --stdout, -q --quiet, --ours, --theirs, --union, -L =v, --diff3, --zdiff3, --marker-size =v, --object-id') },
    'diff-tree': { negate: ' --anchored --break-rewrites --check --color-words --diff-algorithm --diff-filter --dirstat --dst-prefix --find-object --find-renames --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --irreversible-delete --line-prefix --minimal --name-only --name-status --numstat --output --patch-with-stat --patience --pickaxe-all --pickaxe-regex --raw --root --shortstat --src-prefix --submodule --unified --word-diff --word-diff-regex --ws-error-highlight --binary --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes --no-quiet --no-show-signature --no-abbrev-commit ', args: 'コミット*', opts: o('-r, -p, --name-only, --name-status, --no-commit-id, --stat [=v], --root, -m, --diff-filter =v, -u --patch, -s --no-patch, -U --unified =v, -W --function-context, --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], --ignore-submodules [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'diff-files': { negate: ' --anchored --break-rewrites --check --color-words --diff-algorithm --diff-filter --dirstat --dst-prefix --find-object --find-renames --histogram --ignore-all-space --ignore-blank-lines --ignore-cr-at-eol --ignore-matching-lines --ignore-space-at-eol --ignore-space-change --ignore-submodules --inter-hunk-context --irreversible-delete --line-prefix --minimal --name-only --name-status --numstat --output --patch-with-stat --patience --pickaxe-all --pickaxe-regex --raw --shortstat --src-prefix --submodule --unified --word-diff --word-diff-regex --ws-error-highlight --binary --stat --summary ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: true, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: 'ファイル:path*', opts: o('--quiet, --name-only, -p, --ignore-submodules [=v], -u --patch, -s --no-patch, -U --unified =v, -W --function-context, --stat [=v], --numstat, --shortstat, --compact-summary, --summary, --patch-with-stat, -X --dirstat [=v], --raw, --name-status, --diff-filter =v, -M --find-renames [=v], -C --find-copies [=v], --find-copies-harder, --no-renames, -B --break-rewrites [=v], -D --irreversible-delete, -w --ignore-all-space, -b --ignore-space-change, --ignore-space-at-eol, --ignore-cr-at-eol, --ignore-blank-lines, -I --ignore-matching-lines =v, --word-diff [=v], --word-diff-regex =v, --color-words [=v], --color [=v], --no-color, --color-moved [=v], --color-moved-ws =v, --ws-error-highlight =v, --patience, --histogram, --minimal, --indent-heuristic, --no-indent-heuristic, --diff-algorithm =v, --anchored =v, --relative [=v], -a --text, --binary, -R, -z, --full-index, --abbrev [=v], --no-prefix, --src-prefix =v, --dst-prefix =v, --line-prefix =v, --inter-hunk-context =v, --check, --exit-code, --output =v, --ext-diff, --no-ext-diff, --textconv, --no-textconv, --submodule [=v], -O =v, --find-object =v, --pickaxe-regex, --pickaxe-all, -l =v') },
    'name-rev': { negate: '  ', args: 'コミット*', opts: o('--name-only, --tags, --refs =v, --exclude =v, --all, --always, --annotate-stdin') },
    'verify-commit': { negate: '  ', args: 'コミット+', opts: o('-v --verbose, --raw') },
    'verify-tag': { negate: '  ', args: 'タグ+', opts: o('-v --verbose, --raw') },
    'stripspace': { negate: ' --strip-comments --comment-lines ', opts: o('-s --strip-comments, -c --comment-lines') },
    'interpret-trailers': { negate: ' --parse ', args: 'ファイル:path*', opts: o('--trailer =v, --parse, --in-place, --trim-empty, --where =v, --if-exists =v, --if-missing =v, --only-trailers, --only-input, --unfold') },
    'rerere': { args: '操作? 場所*' },
    'var': { args: '名前?', opts: o('-l') },
    'help': { negate: ' --all --guides ', args: 'サブコマンド?', opts: o('-a --all, -g --guides, -m --man, -w --web, -i --info') },
    'lfs': { args: '操作 対象*' },
    'archive': { negate: ' --mtime ', args: 'コミット:text ファイル:path*', opts: o('-o --output =v, --format =v, --prefix =v, -l --list, --remote =v, --add-file =v, --worktree-attributes, --mtime =v') },
    'shortlog': { shortOptional: ['-w'], negate: ' --after --all --all-match --ancestry-path --author --author-date-order --before --boundary --branches --cherry --cherry-mark --cherry-pick --children --date-order --exclude --extended-regexp --first-parent --fixed-strings --full-history --glob --grep --invert-grep --left-right --not --parents --perl-regexp --reflog --regexp-ignore-case --remotes --simplify-by-decoration --since --skip --stdin --tags --topo-order --until --left-only --right-only ', keeps: ' --color-moved-ws --commit-id --committer --compact-summary --find-copies --group --interdiff --merges --prefix --renames --stat --walk ', whole: true, exact: false, loose: ' --no-rename-empty --no-standard-notes --no-expand-tabs --no-notes  ', args: '範囲*', opts: o('-s --summary, -n --numbered, -e --email, --group =v, -w [=v], --all, --branches [=v], --tags [=v], --remotes [=v], --glob =v, --exclude =v, --not, --first-parent, --skip =v, --merges, --no-merges, --author =v, --grep =v, --since --after =v, --until --before =v, --committer =v, -i --regexp-ignore-case, -E --extended-regexp, -F --fixed-strings, -P --perl-regexp, --all-match, --invert-grep, --min-parents =v, --max-parents =v, --left-right, --left-only, --right-only, --cherry-pick, --cherry-mark, --cherry, --boundary, --ancestry-path [=v], --simplify-by-decoration, --full-history, --no-walk [=v], --topo-order, --date-order, --author-date-order, --parents, --children, --reflog, --stdin, --quiet -q') },
  } });
  add('docker podman', { cat: 'dev', style: 'posix', opts: o('-H --host =v, -c --context =v, -v --version'), subs: {
    'run': { style: 'posix', nest: 1, args: 'イメージ 実行するコマンド:cmd', opts: o('-d --detach, -i --interactive, -t --tty, --rm, --name =v, -p --publish =v, -v --volume =v, -e --env =v, -w --workdir =v, -u --user =v, --network =v, --restart =v, --env-file =v, -P --publish-all, --entrypoint =v, -h --hostname =v, -m --memory =v, --cpus =v, --mount =v, --privileged, -l --label =v, --link =v, --add-host =v, --init, --pull =v, --platform =v, --cap-add =v, --gpus =v, --read-only, --shm-size =v, -a --attach =v, --blkio-weight =v, --cap-drop =v, --cgroup-parent =v, --cidfile =v, --cpu-shares =v, --cpuset-cpus =v, --cpu-period =v, --cpu-quota =v, --detach-keys =v, --device =v, --device-read-bps =v, --device-write-bps =v, --device-read-iops =v, --device-write-iops =v, --dns =v, --dns-search =v, --dns-option =v, --domainname =v, --expose =v, --group-add =v, --ip =v, --ip6 =v, --ipc =v, --label-file =v, --log-driver =v, --log-opt =v, --mac-address =v, --memory-reservation =v, --memory-swap =v, --memory-swappiness =v, --network-alias =v, --oom-kill-disable, --oom-score-adj =v, --pid =v, --pids-limit =v, --security-opt =v, --sig-proxy, --stop-signal =v, --stop-timeout =v, --storage-opt =v, --sysctl =v, --tmpfs =v, --ulimit =v, --userns =v, --uts =v, --volume-driver =v, --volumes-from =v') },
    'exec': { style: 'posix', nest: 1, args: 'コンテナ 実行するコマンド:cmd', opts: o('-i --interactive, -t --tty, -u --user =v, -e --env =v, -w --workdir =v, -d --detach') },
    'ps': { opts: o('-a --all, -q --quiet, -f --filter =v, -n --last =v, -l --latest, -s --size, --format =v, --no-trunc') },
    'logs': { args: 'コンテナ', opts: o('-f --follow, -n --tail =v, -t --timestamps, --since =v, --until =v') },
    'stop': { args: 'コンテナ+', opts: o('-t --timeout --time =v') },
    'start': { args: 'コンテナ+', opts: o('-a --attach, -i --interactive') },
    'port': { args: 'コンテナ ポート?' },
    'diff': { args: 'コンテナ' },
    'wait': { args: 'コンテナ+' },
    'pause': { args: 'コンテナ+' },
    'unpause': { args: 'コンテナ+' },
    'restart': { args: 'コンテナ+', opts: o('-t --timeout --time =v') },
    'kill': { args: 'コンテナ+', opts: o('-s --signal =v') },
    'rm': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => (info.name === 'docker' && info.opts.some((/** @type {any} */ o) => o.key === '-a') ? `${C('docker')} の ${C(info.path.map((/** @type {any} */ p) => p.name).join(' '))} に ${C('-a')} はないので、エラーになり、何もしない（${C('podman')} にだけある）` : ''), args: 'コンテナ+', opts: o('-f --force, -a --all, -v --volumes') },
    'images': { args: 'イメージ?', opts: o('-a --all, -q --quiet, -f --filter =v, --format =v') },
    'rmi': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => (info.name === 'docker' && info.opts.some((/** @type {any} */ o) => o.key === '-a') ? `${C('docker')} の ${C(info.path.map((/** @type {any} */ p) => p.name).join(' '))} に ${C('-a')} はないので、エラーになり、何もしない（${C('podman')} にだけある）` : ''), args: 'イメージ+', opts: o('-f --force, -a --all') },
    'pull': { args: 'イメージ', opts: o('-a --all-tags, -q --quiet, --platform =v') },
    'push': { args: 'イメージ', opts: o('-a --all-tags, -q --quiet') },
    'build': { args: '場所:path', opts: o('-t --tag =v, -f --file =v, --no-cache, --build-arg =v, --pull, --target =v, --platform =v, -q --quiet') },
    'tag': { args: '元のイメージ 新しい名前' },
    'cp': { args: 'コピー元:path コピー先:path', opts: o('-a --archive, -L --follow-link') },
    'inspect': { args: '対象+', opts: o('-f --format =v, -s --size') },
    'stats': { args: 'コンテナ*', opts: o('--no-stream, --format =v, -a --all, --no-trunc') },
    'top': { args: 'コンテナ' },
    'attach': { args: 'コンテナ' },
    'login': { args: 'サーバー?', opts: o('-u --username =v, -p --password =v, --password-stdin') },
    'logout': { args: 'サーバー?' },
    'info': {},
    'version': {},
    'rename': { args: '今の名前 新しい名前' },
    'commit': { args: 'コンテナ 名前?', opts: o('-m --message =v') },
    'save': { args: 'イメージ+', opts: o('-o --output =v') },
    'load': { opts: o('-i --input =v, -q --quiet') },
    'history': { args: 'イメージ', opts: o('--no-trunc') },
    'container': { subs: {
      'ls ps list': { opts: o('-a --all, -q --quiet, -f --filter =v, -n --last =v, -l --latest, -s --size, --format =v, --no-trunc') },
      'run': { style: 'posix', nest: 1, args: 'イメージ 実行するコマンド:cmd', opts: o('-d --detach, -i --interactive, -t --tty, --rm, --name =v, -p --publish =v, -v --volume =v, -e --env =v, -w --workdir =v, -u --user =v, --network =v, --restart =v, --env-file =v, -P --publish-all, --entrypoint =v, -h --hostname =v, -m --memory =v, --cpus =v, --mount =v, --privileged, -l --label =v, --link =v, --add-host =v, --init, --pull =v, --platform =v, --cap-add =v, --gpus =v, --read-only, --shm-size =v, -a --attach =v, --blkio-weight =v, --cap-drop =v, --cgroup-parent =v, --cidfile =v, --cpu-shares =v, --cpuset-cpus =v, --cpu-period =v, --cpu-quota =v, --detach-keys =v, --device =v, --device-read-bps =v, --device-write-bps =v, --device-read-iops =v, --device-write-iops =v, --dns =v, --dns-search =v, --dns-option =v, --domainname =v, --expose =v, --group-add =v, --ip =v, --ip6 =v, --ipc =v, --label-file =v, --log-driver =v, --log-opt =v, --mac-address =v, --memory-reservation =v, --memory-swap =v, --memory-swappiness =v, --network-alias =v, --oom-kill-disable, --oom-score-adj =v, --pid =v, --pids-limit =v, --security-opt =v, --sig-proxy, --stop-signal =v, --stop-timeout =v, --storage-opt =v, --sysctl =v, --tmpfs =v, --ulimit =v, --userns =v, --uts =v, --volume-driver =v, --volumes-from =v') },
      'exec': { style: 'posix', nest: 1, args: 'コンテナ 実行するコマンド:cmd', opts: o('-i --interactive, -t --tty, -u --user =v, -e --env =v, -w --workdir =v, -d --detach') },
      'logs': { args: 'コンテナ', opts: o('-f --follow, -n --tail =v, -t --timestamps, --since =v, --until =v') },
      'stop': { args: 'コンテナ+', opts: o('-t --timeout --time =v') },
      'rm remove': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => (info.name === 'docker' && info.opts.some((/** @type {any} */ o) => o.key === '-a') ? `${C('docker')} の ${C(info.path.map((/** @type {any} */ p) => p.name).join(' '))} に ${C('-a')} はないので、エラーになり、何もしない（${C('podman')} にだけある）` : ''), args: 'コンテナ+', opts: o('-f --force, -a --all, -v --volumes') },
      'prune': { opts: o('-f --force') },
      'start': { args: 'コンテナ+', opts: o('-a --attach, -i --interactive') },
      'restart': { args: 'コンテナ+', opts: o('-t --timeout --time =v') },
      'kill': { args: 'コンテナ+', opts: o('-s --signal =v') },
      'inspect': { args: '対象+', opts: o('-f --format =v, -s --size') },
      'top': { args: 'コンテナ' },
      'stats': { args: 'コンテナ*', opts: o('--no-stream, --format =v, -a --all, --no-trunc') },
      'cp': { args: 'コピー元:path コピー先:path', opts: o('-a --archive, -L --follow-link') },
      'pause': { args: 'コンテナ+' },
      'unpause': { args: 'コンテナ+' },
      'rename': { args: '今の名前 新しい名前' },
      'attach': { args: 'コンテナ' },
      'commit': { args: 'コンテナ 名前?', opts: o('-m --message =v') },
      'diff': { args: 'コンテナ' },
      'port': { args: 'コンテナ ポート?' },
      'update': { args: 'コンテナ+', opts: o('-m --memory =v, --cpus =v, --pids-limit =v, --restart =v, --memory-swap =v, -c --cpu-shares =v') },
      'wait': { args: 'コンテナ+' },
      'create': { style: 'posix', nest: 1, args: 'イメージ 実行するコマンド:cmd', opts: o('-i --interactive, -t --tty, --rm, --name =v, -p --publish =v, -v --volume =v, -e --env =v, -w --workdir =v, -u --user =v, --network =v, --restart =v, --env-file =v, -P --publish-all, --entrypoint =v, -h --hostname =v, -m --memory =v, --cpus =v, --mount =v, --privileged, -l --label =v, --link =v, --add-host =v, --init, --pull =v, --platform =v, --cap-add =v, --gpus =v, --read-only, --shm-size =v, -a --attach =v, --blkio-weight =v, --cap-drop =v, --cgroup-parent =v, --cidfile =v, --cpu-shares =v, --cpuset-cpus =v, --cpu-period =v, --cpu-quota =v, --device =v, --device-read-bps =v, --device-write-bps =v, --device-read-iops =v, --device-write-iops =v, --dns =v, --dns-search =v, --dns-option =v, --domainname =v, --expose =v, --group-add =v, --ip =v, --ip6 =v, --ipc =v, --label-file =v, --log-driver =v, --log-opt =v, --mac-address =v, --memory-reservation =v, --memory-swap =v, --memory-swappiness =v, --network-alias =v, --oom-kill-disable, --oom-score-adj =v, --pid =v, --pids-limit =v, --security-opt =v, --stop-signal =v, --stop-timeout =v, --storage-opt =v, --sysctl =v, --tmpfs =v, --ulimit =v, --userns =v, --uts =v, --volume-driver =v, --volumes-from =v') },
      'export': { args: 'コンテナ', opts: o('-o --output =v') },
    } },
    'image': { subs: {
      'ls list': { args: 'イメージ?', opts: o('-a --all, -q --quiet, -f --filter =v, --format =v') },
      'rm remove': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => (info.name === 'docker' && info.opts.some((/** @type {any} */ o) => o.key === '-a') ? `${C('docker')} の ${C(info.path.map((/** @type {any} */ p) => p.name).join(' '))} に ${C('-a')} はないので、エラーになり、何もしない（${C('podman')} にだけある）` : ''), args: 'イメージ+', opts: o('-f --force, -a --all') },
      'build': { args: '場所:path', opts: o('-t --tag =v, -f --file =v, --no-cache, --build-arg =v, --pull, --target =v, --platform =v, -q --quiet') },
      'prune': { opts: o('-a --all, --filter =v, -f --force') },
      'inspect': { args: '対象+', opts: o('-f --format =v, -s --size') },
      'pull': { args: 'イメージ', opts: o('-a --all-tags, -q --quiet, --platform =v') },
      'push': { args: 'イメージ', opts: o('-a --all-tags, -q --quiet') },
      'tag': { args: '元のイメージ 新しい名前' },
      'history': { args: 'イメージ', opts: o('--no-trunc') },
      'save': { args: 'イメージ+', opts: o('-o --output =v') },
      'load': { opts: o('-i --input =v, -q --quiet') },
      'import': { args: 'ファイルかURL:path 名前?', opts: o('-m --message =v, -c --change =v') },
    } },
    'volume': { subs: {
      'ls list': { opts: o('-q --quiet') },
      'create': { args: '名前?' },
      'rm remove': { args: '名前+', opts: o('-f --force') },
      'inspect': { args: '名前+' },
      'prune': { opts: o('-a --all, -f --force') },
    } },
    'network': { subs: {
      'ls list': { opts: o('-q --quiet') },
      'create': { args: '名前', opts: o('-d --driver =v, --subnet =v') },
      'rm remove': { args: '名前+' },
      'inspect': { args: '名前+' },
      'connect': { args: 'ネットワーク コンテナ' },
      'disconnect': { args: 'ネットワーク コンテナ' },
      'prune': { opts: o('-f --force') },
    } },
    'system': { subs: {
      'df': { opts: o('-v --verbose') },
      'prune': { opts: o('-a --all, --volumes, -f --force') },
      'info': {},
      'events': { opts: o('--since =v, --until =v, -f --filter =v, --format =v') },
    } },
    'update': { args: 'コンテナ+', opts: o('-m --memory =v, --cpus =v, --pids-limit =v, --restart =v, --memory-swap =v, -c --cpu-shares =v') },
    'context': { subs: {
      'show': {},
      'ls list': { opts: o('-q --quiet') },
      'use': { args: '名前' },
      'inspect': { args: '名前*' },
    } },
    'buildx': { subs: {
      'build b': { args: '場所:path', opts: o('-t --tag =v, -f --file =v, --no-cache, --build-arg =v, --pull, --target =v, --platform =v, -q --quiet, --push, --load, --cache-from =v, --cache-to =v, --builder =v, --progress =v, --secret =v, -o --output =v') },
      'ls list': {},
      'create': { args: '名前*', opts: o('--name =v, --use, --driver =v, --bootstrap') },
      'use': { args: '名前' },
      'inspect': { args: '名前?', opts: o('--bootstrap') },
      'rm': { args: '名前*' },
      'prune': { opts: o('-a --all, -f --force') },
      'bake': { args: '作るもの*', opts: o('-f --file =v, --push, --print') },
    } },
    'compose': { style: 'posix', opts: o('-f --file =v, -p --project-name =v, --profile =v, --env-file =v, --project-directory =v, --dry-run'), subs: {
      'run': { style: 'posix', nest: 1, args: 'サービス 実行するコマンド:cmd', opts: o('--rm, --build, -P --service-ports, -e --env =v, -d --detach, --no-deps, --entrypoint =v, --name =v, -p --publish =v, -u --user =v, -v --volume =v, -w --workdir =v, -T --no-tty') },
      'cp': { args: '元:path 先:path', opts: o('-a --archive, -L --follow-link') },
      'ls': { opts: o('-a --all') },
      'top': { args: 'サービス*' },
      'images': { args: 'サービス*' },
      'rm': { args: 'サービス*', opts: o('-f --force, -s --stop, -v --volumes') },
      'kill': { args: 'サービス*', opts: o('-s --signal =v') },
      'up': { args: 'サービス*', opts: o('-d --detach, --build, --force-recreate, --remove-orphans') },
      'down': { args: 'サービス*', opts: o('-v --volumes, --rmi =v, --remove-orphans') },
      'ps': { args: 'サービス*', opts: o('-a --all, -q --quiet') },
      'logs': { args: 'サービス*', opts: o('-f --follow, -n --tail =v, -t --timestamps') },
      'exec': { style: 'posix', nest: 1, args: 'サービス 実行するコマンド:cmd', opts: o('-T --no-TTY, -u --user =v') },
      'build': { args: 'サービス*', opts: o('--no-cache') },
      'stop': { args: 'サービス*' },
      'start': { args: 'サービス*' },
      'restart': { args: 'サービス*' },
      'pull': { args: 'サービス*' },
      'config': {},
    } },
    'create': { style: 'posix', nest: 1, args: 'イメージ 実行するコマンド:cmd', opts: o('-i --interactive, -t --tty, --rm, --name =v, -p --publish =v, -v --volume =v, -e --env =v, -w --workdir =v, -u --user =v, --network =v, --restart =v, --env-file =v, -P --publish-all, --entrypoint =v, -h --hostname =v, -m --memory =v, --cpus =v, --mount =v, --privileged, -l --label =v, --link =v, --add-host =v, --init, --pull =v, --platform =v, --cap-add =v, --gpus =v, --read-only, --shm-size =v, -a --attach =v, --blkio-weight =v, --cap-drop =v, --cgroup-parent =v, --cidfile =v, --cpu-shares =v, --cpuset-cpus =v, --cpu-period =v, --cpu-quota =v, --device =v, --device-read-bps =v, --device-write-bps =v, --device-read-iops =v, --device-write-iops =v, --dns =v, --dns-search =v, --dns-option =v, --domainname =v, --expose =v, --group-add =v, --ip =v, --ip6 =v, --ipc =v, --label-file =v, --log-driver =v, --log-opt =v, --mac-address =v, --memory-reservation =v, --memory-swap =v, --memory-swappiness =v, --network-alias =v, --oom-kill-disable, --oom-score-adj =v, --pid =v, --pids-limit =v, --security-opt =v, --stop-signal =v, --stop-timeout =v, --storage-opt =v, --sysctl =v, --tmpfs =v, --ulimit =v, --userns =v, --uts =v, --volume-driver =v, --volumes-from =v') },
    'export': { args: 'コンテナ', opts: o('-o --output =v') },
    'import': { args: 'ファイルかURL:path 名前?', opts: o('-m --message =v, -c --change =v') },
    'events': { opts: o('--since =v, --until =v, -f --filter =v, --format =v') },
    'search': { args: '言葉', opts: o('-f --filter =v, --limit =v, --no-trunc, --format =v') },
    'swarm': { subs: {
      'init': { opts: o('--advertise-addr =v') },
      'join': { args: '接続先', opts: o('--token =v') },
      'leave': { opts: o('-f --force') },
      'join-token': { args: '役割', opts: o('--rotate, -q --quiet') },
    } },
    'service': { subs: {
      'ls list': { opts: o('-f --filter =v, -q --quiet') },
      'ps': { args: 'サービス+', opts: o('-f --filter =v, --no-trunc') },
      'inspect': { args: 'サービス+', opts: o('--pretty') },
      'logs': { args: 'サービス', opts: o('-f --follow, -n --tail =v, -t --timestamps') },
      'rm remove': { args: 'サービス+' },
      'rollback': { args: 'サービス' },
      'scale': { args: 'サービス=数+' },
    } },
    'node': { subs: {
      'ls list': { opts: o('-f --filter =v, -q --quiet') },
      'ps': { args: 'マシン*' },
      'inspect': { args: 'マシン+', opts: o('--pretty') },
      'rm remove': { args: 'マシン+', opts: o('-f --force') },
    } },
    'stack': { subs: {
      'deploy up': { args: '名前', opts: o('-c --compose-file =v') },
      'ls list': {},
      'ps': { args: '名前' },
      'services': { args: '名前' },
      'rm remove down': { args: '名前+' },
    } },
  } });
  add('openssl', { cat: 'dev', style: 'posix', subs: {
    'x509': { style: 'long', opts: o('-in =v, -text, -noout, -dates, -subject, -issuer, -enddate, -startdate, -hash -subject_hash, -issuer_hash, -pubkey, -purpose, -modulus, -email, -sha256, -CA =v, -CAkey =v, -CAcreateserial, -extfile =v, -extensions =v, -signkey -key =v, -fingerprint, -serial, -out =v, -inform =v, -outform =v, -checkend =v, -ext =v, -req, -days =v') },
    'req': { style: 'long', opts: o('-new, -x509, -newkey =v, -nodes, -keyout =v, -out =v, -days =v, -noenc, -key =v, -in =v, -subj =v, -text, -noout, -config =v, -addext =v') },
    's_client': { style: 'long', args: '接続先?', opts: o('-connect =v, -servername =v, -showcerts, -starttls =v, -brief, -CAfile =v, -tls1_2, -tls1_3, -quiet, -host =v, -port =v, -proxy =v, -unix =v, -4, -6, -noservername, -cert =v, -key =v, -cert_chain =v, -pass =v, -verify =v, -verify_return_error, -verify_quiet, -verify_hostname =v, -verify_ip =v, -CApath =v, -CRL =v, -crl_check, -reconnect, -prexit, -state, -debug, -msg, -trace, -msgfile =v, -crlf, -ign_eof, -no_ign_eof, -nocommands, -psk =v, -psk_identity =v, -cipher =v, -ciphersuites =v, -curves =v, -groups =v, -sigalgs =v, -alpn =v, -tlsextdebug, -status, -sess_out =v, -sess_in =v, -keylogfile =v, -no_ticket, -no_ssl3, -no_tls1, -no_tls1_1, -no_tls1_2, -no_tls1_3, -tls1, -tls1_1, -dtls, -dtls1_2, -min_protocol =v, -max_protocol =v') },
    'rand': { style: 'long', args: 'バイト数:num', opts: o('-base64, -hex, -out =v') },
    'genrsa': { style: 'long', args: 'ビット数:num?', opts: o('-out =v, -aes256') },
    'enc': { style: 'long', opts: o('-aes-256-cbc, -aes-128-cbc, -aes-256-ctr, -d, -e, -in =v, -out =v, -pbkdf2, -iter =v, -salt, -base64 -a, -A, -pass =v, -k =v, -K =v, -iv =v') },
    'dgst sha256 sha1 sha512 md5': { style: 'long', args: 'ファイル:path*', opts: o('-sha256, -sha512, -sha1, -md5, -sign =v, -verify =v, -signature =v, -hmac =v, -out =v, -binary, -hex, -r') },
    'pkcs12': { style: 'long', opts: o('-export, -in =v, -out =v, -inkey =v, -certfile =v, -name =v, -nokeys, -nocerts, -nodes -noenc, -info, -noout, -clcerts, -cacerts, -passin =v, -passout =v, -legacy') },
    'rsa ec pkey': { style: 'long', opts: o('-in =v, -out =v, -pubout, -text, -noout, -check, -pubin, -modulus, -aes256, -passin =v, -passout =v, -inform =v, -outform =v') },
    'genpkey': { style: 'long', opts: o('-algorithm =v, -out =v, -pkeyopt =v, -aes256, -pass =v') },
    'ecparam': { style: 'long', opts: o('-name =v, -genkey, -out =v, -noout, -list_curves') },
    'pkcs8': { style: 'long', opts: o('-topk8, -in =v, -out =v, -nocrypt, -inform =v, -outform =v') },
    'verify': { style: 'long', args: '証明書:path*', opts: o('-CAfile =v, -untrusted =v, -CApath =v, -verbose') },
    'passwd': { style: 'long', args: 'パスワード*', opts: o('-6, -5, -1, -apr1, -salt =v, -stdin') },
    'crl': { style: 'long', opts: o('-in =v, -text, -noout, -inform =v, -out =v') },
    'ca': { style: 'long', opts: o('-in =v, -out =v, -config =v, -revoke =v, -gencrl, -days =v, -batch, -extensions =v') },
    'ciphers': { style: 'long', args: '条件?', opts: o('-v, -V, -s, -tls1_3') },
    'speed': { style: 'long', args: '種類*', opts: o('-seconds =v, -multi =v, -evp =v') },
    'dhparam': { style: 'long', args: 'ビット数:num?', opts: o('-out =v, -dsaparam, -in =v, -text, -noout') },
    'rehash': { style: 'long', args: '場所:path*', opts: o('-v, -n') },
    's_server': { style: 'long', opts: o('-accept =v, -cert =v, -key =v, -www, -WWW') },
    'version': { style: 'long', opts: o('-a') },
  } });
  add('make', { cat: 'dev', shortOptional: ['-j'], valueNextNum: ['-j'], args: '作るもの*', opts: o('-j --jobs [=v], -f --file --makefile =v, -C --directory =v, -n --just-print --dry-run --recon, -B --always-make, -k --keep-going, -s --silent --quiet') });
  add('strace', { cat: 'dev', longNames: true, style: 'posix', nest: 0, args: '調べるコマンド:cmd', opts: o('-f --follow-forks, -p --attach =v, -e =v, -o --output =v, -c --summary-only, -t, -T --syscall-times, -s --string-limit =v, -A --output-append-mode, -C, -D, -d --debug, -E --env =v, -F, -i --instruction-pointer, -k --stack-trace, -n --syscall-number, -P --trace-path =v, -q --quiet [=v], -qq, -r --relative-timestamps, -tt, -ttt, -S --summary-sort-by =v, -u --user =v, -v --no-abbrev, -w --summary-wall-clock, -x, -xx, -y --decode-fds [=v], -yy, -z --successful-only, -Z --failed-only, -a --columns =v, --trace =v, --signal =v, --status =v, --inject =v, --fault =v, --kill-on-exit') });
  add('cd', { fail: (/** @type {any} */ info) => (info.operands.length > 1 && !info.operands.some((/** @type {any} */ o) => o.word.dynamic || o.word.glob) ? '移る先を 2 つ以上書いているので、エラーになり、移らない' : ''), dashOperand: /^-$/, args: '移る先:path?', opts: o('-L, -P') });
  add('pwd', { opts: o('-P --physical, -L --logical') });
  add('export', { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const list = info.operands.map((/** @type {any} */ o) => o.word.text);
    if (root.ShellParse.isZsh() || !list.length || info.opts.some((/** @type {any} */ o) => /^-[fp]$/.test(o.key)) || !list.every((/** @type {string} */ t) => /^[A-Za-z_]\w*\[[^\]]+\](?:\+?=|$)/.test(t))) return '';
    return `配列の要素（${list.map((/** @type {string} */ t) => C((/^[^=+]*/.exec(t) || [''])[0])).join('、')}）だけを${info.name === 'export' ? '環境変数にする' : '変えられないようにする'}ことはできないので、エラーになり、何もしない`;
  }, args: '変数か変数=値:assign*', opts: o('-n, -p, -f') });
  add('source .', { style: 'posix', args: 'ファイル:path 引数*' });
  add('bash sh dash zsh', { style: 'posix', plusToggle: () => '', args: (x) => (x.has('-c', '-s') ? '引数*' : 'スクリプト:path? 引数*'), opts: o('-c =v:script, -x, -e, -n, -u, -l --login, -i, -s, -v, -f, -o =v, --norc, --posix, --emulate =v') });
  add('set', { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    // bash にない文字や名前があると、ほかの設定も変えない（bash 5.2 で確かめた）
    const odd = (/** @type {any} */ i) => (i.type === 'plusoff' && !i.word.dynamic ? [...i.word.value.slice(1)].find((c) => c !== 'o' && !SET_DO[c]) : undefined);
    const bad = info.items.find((/** @type {any} */ i) => odd(i) || i.type === 'unknown' && /^-[A-Za-z\d]/.test(i.name) && !i.word.dynamic || i.type === 'opt' && i.key === '-o' && i.value && !(i.valueWord && i.valueWord.dynamic) && !SET_O[i.value] && i.value !== 'nolog');
    return !bad ? '' : `${bad.type === 'opt' ? `設定 ${C(bad.value)}` : C(odd(bad) ? `+${odd(bad)}` : bad.name)} は bash にないので、エラーになり、設定は変わらない`;
  }, style: 'posix', plusToggle: () => '', valueNext: ['-o'], args: '引数*', opts: o('-e, -u, -x, -f, -n, -v, -a, -C, -E, -T, -m, -h, -b, -B, -H, -P, -p, -t, -k, -o [=v]') });
  add('unset', { args: '名前+', opts: o('-v, -f') });
  add('alias', { args: '名前=コマンド:assign*', opts: o('-p') });
  add('unalias', { args: '名前*', opts: o('-a') });
  add('history', { args: '件数?', opts: o('-c, -d =v, -a, -r, -w') });
  add('env', { style: 'posix', nest: (x) => (x.has('-S') ? undefined : 0), nestAssign: true, args: '変数=値:assign* 実行するコマンド:cmd', opts: o('-i --ignore-environment, -u --unset =v, -C --chdir =v, -S --split-string =v:script, -0 --null, -v --debug') });
  add('printenv', { args: '変数*', opts: o('-0 --null') });
  add('read', { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const u = info.opts.find((/** @type {any} */ o) => o.key === '-u' && typeof o.value === 'string');
    return u && !root.ShellParse.isZsh() && !/^\s*\+?\d+\s*$|[$`]/.test(u.value) ? `${C('-u')} の後ろの ${C(u.value)} が番号ではないので、エラーになり、何も読まない` : '';
  }, args: '変数*', opts: o('-r, -p =v, -s, -t =v, -a =v, -n =v, -N =v, -e, -i =v, -d =v, -u =v') });
  add('test', { style: 'test' });
  add('exit', { args: '終了コード?' });
  add('return', { args: '終了コード?' });
  add('break', { args: 'やめる繰り返しの数:num?' });
  add('continue', { args: '何番目の繰り返しか:num?' });
  add('shift', { args: 'ずらす数:num?' });
  add('exec', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-a =v, -c, -l') });
  add('eval', { style: 'posix', evalWords: true, args: 'コマンド*' });
  add('true :', { args: '引数*' });
  add('false', { args: '引数*' });
  add('trap', { args: (x) => (x.has('-p') || x.count === 1 ? 'シグナル*' : 'コマンド:script? シグナル*'), opts: o('-p, -l') });
  add('umask', { args: 'umaskの値:umask?', opts: o('-S, -p') });
  add('ulimit', { args: (x) => { const what = LIMITS.find(([k]) => x.has(k)); return `${what ? what[1].replace(/ /g, '') : '書けるファイルの大きさ'}の上限?`; }, opts: o('-a, -n, -u, -c, -S, -H, -v, -s, -t, -f, -m, -l, -d, -i, -q, -p, -e, -r, -x, -b') });
  add('type', { args: '名前+', opts: o('-a, -t, -p, -P') });
  add('command', { style: 'posix', nest: (x) => (x.has('-v', '-V') ? undefined : 0), args: (x) => (x.has('-v', '-V') ? '調べる名前+' : '実行するコマンド:cmd'), opts: o('-v, -V, -p') });
  add('local', { args: '変数か変数=値:assign*', opts: o('-a, -A, -i, -r, -n, -x') });
  add('declare typeset', { args: '変数か変数=値:assign*', opts: o('-n, -l, -u, -F, -a, -A, -i, -r, -x, -p, -f, -g') });
  add('readonly', { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const list = info.operands.map((/** @type {any} */ o) => o.word.text);
    if (root.ShellParse.isZsh() || !list.length || info.opts.some((/** @type {any} */ o) => /^-[fp]$/.test(o.key)) || !list.every((/** @type {string} */ t) => /^[A-Za-z_]\w*\[[^\]]+\](?:\+?=|$)/.test(t))) return '';
    return `配列の要素（${list.map((/** @type {string} */ t) => C((/^[^=+]*/.exec(t) || [''])[0])).join('、')}）だけを${info.name === 'export' ? '環境変数にする' : '変えられないようにする'}ことはできないので、エラーになり、何もしない`;
  }, args: '変数か変数=値:assign*', opts: o('-a, -A, -f, -p') });
  add('let', { args: '式:raw+' });
  add('man', { args: '章か名前*', opts: o('-k --apropos, -f --whatis, -a --all, --config-file -C =v, -d --debug, -e --extension =v, -i --ignore-case, -I --match-case, -K --global-apropos, -l --local-file, -L --locale =v, -M --manpath =v, -P --pager =v, -r --prompt =v, -R --recode =v, -E --encoding =v, -S -s --sections =v, -t --troff, -T --troff-device [=v], -H --html [=v], -u --update, -w --where --path --location, -W --where-cat --location-cat, -7 --ascii, --names-only, --regex, --wildcard, --no-subpages, --no-hyphenation --nh, --no-justification --nj, --warnings [=v]') });
  add('clear', { opts: o('-x') });
  add('date', { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => { const o = info.operands[0]; return o && !o.word.dynamic && !o.word.glob && !/^[+\d]/.test(o.word.value) ? `${C(o.word.text)} の先頭に ${C('+')} がなく、日時としても読めないので、エラーになり、何もしない` : ''; }, shortOptional: ['-I'], args: '日時の形:datefmt?', opts: o('-d --date =v, -u --utc --universal, -s --set =v, -I --iso-8601 [=v], -r --reference =v, -R --rfc-email, -f --file =v, --rfc-3339 =v, --debug, --resolution') });
  add('cal', { args: '月か年*', opts: o('-3, -y') });
  add('uname', { opts: o('-a --all, -r --kernel-release, -m --machine, -s --kernel-name, -n --nodename, -o --operating-system, -v --kernel-version, -p --processor, -i --hardware-platform') });
  add('nproc', { opts: o('--all, --ignore =v') });
  add('yes', { args: '文字*' });
  add('expr', { style: 'posix', args: '式:raw+' });
  add('bc', { args: 'ファイル:path*', opts: o('-l --mathlib, -q --quiet') });
  add('tmux', { chain: true, opts: o('-L =v, -S =v, -f =v, -2, -u, -C, -v, -V'), subs: {
    'new-session new': { style: 'posix', nest: 0, nestString: true, args: '実行するコマンド:cmd', opts: o('-s =v, -d, -A, -n =v, -t =v, -x =v, -y =v, -D, -E, -X, -f =v, -c =v, -e =v, -F =v, -P') },
    'attach-session attach a at': { opts: o('-t =v, -d, -r, -x, -E, -c =v, -f =v') },
    'detach-client detach': { opts: o('-s =v, -t =v, -a, -P, -E =v') },
    'list-sessions ls': { opts: o('-F =v, -f =v') },
    'list-windows lsw': { opts: o('-a, -t =v, -F =v, -f =v') },
    'list-panes lsp': { opts: o('-a, -s, -t =v, -F =v, -f =v') },
    'list-clients lsc': { opts: o('-t =v, -F =v, -f =v') },
    'list-keys lsk': { args: 'キー?', opts: o('-N, -T =v, -1, -a, -P =v') },
    'list-commands lscm': { args: 'コマンド?', opts: o('-F =v') },
    'has-session has': { opts: o('-t =v') },
    'kill-session': { opts: o('-t =v, -a, -C') },
    'kill-server': {},
    'kill-window killw': { opts: o('-t =v, -a') },
    'kill-pane killp': { opts: o('-t =v, -a') },
    'new-window neww': { style: 'posix', nest: 0, nestString: true, args: '実行するコマンド:cmd', opts: o('-n =v, -d, -t =v, -a, -b, -k, -S, -c =v, -e =v, -F =v, -P') },
    'split-window splitw': { style: 'posix', nest: 0, nestString: true, args: '実行するコマンド:cmd', opts: o('-h, -v, -t =v, -l =v, -p =v, -d, -b, -f, -Z, -I, -c =v, -e =v, -F =v, -P') },
    'send-keys send': { args: 'キー*', opts: o('-t =v, -l, -R, -X, -N =v, -H, -M, -K, -F, -c =v') },
    'capture-pane capturep': { opts: o('-t =v, -p, -S =v, -E =v, -J, -e, -b =v, -a, -q, -C, -N, -T, -P') },
    'select-window selectw': { opts: o('-t =v, -l, -n, -p, -T') },
    'select-pane selectp': { opts: o('-t =v, -L, -R, -U, -D, -l, -m, -M, -d, -e, -Z, -T =v') },
    'next-window next': { opts: o('-t =v, -a') },
    'previous-window prev': { opts: o('-t =v, -a') },
    'last-window last': { opts: o('-t =v') },
    'last-pane lastp': { opts: o('-t =v, -Z, -d, -e') },
    'switch-client switchc': { opts: o('-t =v, -n, -p, -l, -r, -c =v, -T =v, -E, -Z') },
    'rename-session rename': { args: '新しい名前', opts: o('-t =v') },
    'rename-window renamew': { args: '新しい名前', opts: o('-t =v') },
    'resize-pane resizep': { args: '動かす量?', opts: o('-t =v, -L, -R, -U, -D, -Z, -x =v, -y =v, -M, -T') },
    'resize-window resizew': { args: '動かす量?', opts: o('-t =v, -L, -R, -U, -D, -x =v, -y =v, -a, -A') },
    'select-layout selectl': { args: '並べ方?', opts: o('-t =v, -E, -n, -p, -o') },
    'swap-pane swapp': { opts: o('-s =v, -t =v, -U, -D, -d, -Z') },
    'swap-window swapw': { opts: o('-s =v, -t =v, -d') },
    'move-window movew': { opts: o('-s =v, -t =v, -r, -a, -b, -d, -k') },
    'break-pane breakp': { opts: o('-s =v, -t =v, -n =v, -d, -a, -b, -P, -F =v') },
    'join-pane joinp move-pane movep': { opts: o('-s =v, -t =v, -h, -v, -l =v, -b, -d, -f') },
    'respawn-pane respawnp': { style: 'posix', nest: 0, nestString: true, args: '実行するコマンド:cmd', opts: o('-t =v, -k, -c =v, -e =v') },
    'pipe-pane pipep': { style: 'posix', nest: 0, nestString: true, args: '実行するコマンド:cmd', opts: o('-t =v, -o, -O, -I') },
    'run-shell run': { style: 'posix', nest: 0, nestString: true, args: '実行するコマンド:cmd', opts: o('-t =v, -b, -d =v, -C, -c =v') },
    'if-shell if': { args: '調べるコマンド:script 成功したときの操作 失敗したときの操作?', opts: o('-t =v, -b, -F') },
    'set-option set': { args: '設定 値?', opts: o('-g, -a, -u, -s, -w, -p, -q, -o, -F, -U, -t =v') },
    'set-window-option setw': { args: '設定 値?', opts: o('-g, -a, -u, -q, -o, -F, -t =v') },
    'show-options show': { args: '設定?', opts: o('-g, -v, -s, -w, -p, -q, -A, -H, -t =v') },
    'bind-key bind': { style: 'posix', args: 'キー 割り当てる操作*', opts: o('-n, -r, -T =v, -N =v') },
    'unbind-key unbind': { args: 'キー?', opts: o('-a, -n, -T =v, -q') },
    'source-file source': { args: 'ファイル:path+', opts: o('-n, -v, -q, -F, -t =v') },
    'display-message display': { args: '文?', opts: o('-t =v, -p, -a, -d =v, -F =v, -I, -l, -N, -v, -c =v') },
    'set-environment setenv': { args: '名前 値?', opts: o('-g, -u, -r, -h, -F, -t =v') },
    'show-environment showenv': { args: '名前?', opts: o('-g, -s, -h, -t =v') },
    'show-buffer showb': { opts: o('-b =v') },
    'list-buffers lsb': { opts: o('-F =v, -f =v') },
    'save-buffer saveb': { args: 'ファイル:path', opts: o('-b =v, -a') },
    'load-buffer loadb': { args: 'ファイル:path', opts: o('-b =v, -w, -t =v') },
    'set-buffer setb': { args: '文字?', opts: o('-b =v, -a, -n =v, -w, -t =v') },
    'paste-buffer pasteb': { opts: o('-t =v, -b =v, -d, -p, -r, -s =v') },
    'clear-history clearhist': { opts: o('-t =v, -H') },
    'wait-for wait': { args: '合図の名前', opts: o('-S, -L, -U') },
    'start-server start': {},
    'choose-tree': { args: '操作?', opts: o('-t =v, -s, -w, -Z, -F =v, -f =v, -O =v, -r, -N, -G, -K =v') },
    'copy-mode': { opts: o('-t =v, -u, -e, -H, -M, -q, -s =v') },
  } });
  add('vi vim nano', { plus: (/** @type {string} */ v) => (!v ? '開いたときに、最後の行へ移る' : /^\d+$/.test(v) ? '開いたときに {v} 行目へ移る' : /^\//.test(v) ? '開いたときに、{v} で探した所へ移る' : '開いたあとに、: の操作 {v} をする'), args: 'ファイル:path*', opts: o('-c =v, --cmd =v, -R, -u =v, -o, -O, -p, -d, -n, -b, -S =v') });
  add('logger', { cat: 'service', args: '文*', opts: o('-t --tag =v, -p --priority =v, -s --stderr') });
  add('whatis', { args: '名前+' });
  add('apropos', { args: '言葉+', opts: o('-a --and, -s --sections =v') });
  add('info', { args: '名前*' });
  add('arch', {});
  add('tty', { opts: o('-s --silent --quiet') });
  add('logname', {});
  add('logout', { args: '終了コード?' });
  add('hash', { args: '名前*', opts: o('-r, -d, -t') });
  add('builtin', { style: 'posix', nest: 0, args: '実行するコマンド:cmd' });
  add('getopts', { args: '使えるオプション 変数 引数*' });
  add('shopt', { args: '設定*', opts: o('-s, -u, -q, -p, -o') });
  add('getopt', { style: 'posix', args: '引数*', opts: o('-o --options =v, -l --longoptions --long =v, -n --name =v, -q --quiet, -Q --quiet-output, -a --alternative, -s --shell =v, -u --unquoted, -T --test') });
  add('mapfile readarray', { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const u = info.opts.find((/** @type {any} */ o) => o.key === '-u' && typeof o.value === 'string');
    return u && !root.ShellParse.isZsh() && !/^\s*\+?\d+\s*$|[$`]/.test(u.value) ? `${C('-u')} の後ろの ${C(u.value)} が番号ではないので、エラーになり、何も読まない` : '';
  }, args: '配列?', opts: o('-t, -n =v, -s =v, -d =v, -u =v, -O =v, -C =v, -c =v') });
  add('compgen', { args: '始めの文字?', opts: o('-W =v, -f, -d, -c, -v, -u, -A =v, -a, -b, -k, -F =v, -G =v, -X =v, -P =v, -S =v') });
  add('complete', { args: 'コマンド*', opts: o('-F =v, -W =v, -o =v, -p, -r, -f, -d, -c, -u, -C =v, -A =v, -D, -E') });
  add('pushd', { args: '場所:path?', opts: o('-n') });
  add('popd', { opts: o('-n') });
  add('dirs', { opts: o('-v, -p, -c, -l') });
  add('tput', { args: '項目 値*', opts: o('-T =v') });
  add('stty', { dashOperand: /^-[a-z]{3,}$/, args: '設定*', opts: o('-a --all, -g --save') });
  add('reset', {});
  add('script', { args: 'ファイル:path?', opts: o('-a --append, -c --command =v:script, -q --quiet, -f --flush') });
  add('screen', { style: 'posix', nest: (x) => (x.has('-X', '-r', '-x', '-ls', '-R', '-RR', '-wipe', '-Q', '-v') ? undefined : 0), longNames: true, valueNext: ['-r','-x','-R','-wipe'], args: (x) => (x.has('-X') ? '命令+' : '実行するコマンド:cmd'), opts: o('-S =v, -r [=v], -ls -list, -d, -x [=v], -dm, -m, -L, -X, -D, -R [=v], -RR, -p =v, -t =v, -c =v, -h =v, -s =v, -T =v, -e =v, -U, -q, -wipe [=v], -Q, -v') });
  add('gpg', { cat: 'dev', args: 'ファイル:path*', opts: o('-c --symmetric, -d --decrypt, -e --encrypt, -r --recipient =v, -s --sign, --verify, --import, -k --list-keys --list-public-keys, -o --output =v, -a --armor, -b --detach-sign, -K --list-secret-keys, --export, --gen-key --full-generate-key, --dearmor, --batch, --yes, -n --dry-run, --with-colons, --with-fingerprint, --clear-sign --clearsign, -u --local-user =v, --default-key =v, -R --hidden-recipient =v, --store, --fingerprint, --show-keys, --check-signatures --check-sigs, --list-packets, --export-secret-keys, --export-secret-subkeys, --export-ssh-key =v, --delete-keys --delete-key, --delete-secret-keys --delete-secret-key, --delete-secret-and-public-key --delete-secret-and-public-keys, --quick-generate-key --quick-gen-key, --generate-key, --full-gen-key, --edit-key, --sign-key, --lsign-key, --change-passphrase --passwd, --generate-revocation --gen-revoke, --keyserver =v, --recv-keys --receive-keys, --send-keys, --search-keys, --refresh-keys, --fetch-keys, --import-ownertrust, --export-ownertrust, --update-trustdb, --check-trustdb, --enarmor, --print-md =v, --card-status, --keyring =v, --no-default-keyring, --homedir =v, --trust-model =v, --always-trust, --pinentry-mode =v, --keyid-format =v, --passphrase =v, --passphrase-file =v, --passphrase-fd =v, --cipher-algo =v, --digest-algo =v, --compress-algo =v, -z --compress-level =v, -t --textmode, --multifile, --no-tty, -q --quiet, -v --verbose, -i --interactive, --expert, --status-fd =v, --status-file =v, --logger-file --log-file =v, --no-symkey-cache') });
  add('docker-compose', { cat: 'dev', opts: o('-f --file =v, -p --project-name =v, --profile =v, --env-file =v, --project-directory =v, --dry-run'), subs: {
    'run': { style: 'posix', nest: 1, args: 'サービス 実行するコマンド:cmd', opts: o('--rm, --build, -P --service-ports, -e --env =v, -d --detach, --no-deps, --entrypoint =v, --name =v, -p --publish =v, -u --user =v, -v --volume =v, -w --workdir =v, -T --no-tty') },
    'cp': { args: '元:path 先:path', opts: o('-a --archive, -L --follow-link') },
    'ls': { opts: o('-a --all') },
    'top': { args: 'サービス*' },
    'images': { args: 'サービス*' },
    'rm': { args: 'サービス*', opts: o('-f --force, -s --stop, -v --volumes') },
    'kill': { args: 'サービス*', opts: o('-s --signal =v') },
    'up': { args: 'サービス*', opts: o('-d --detach, --build, --force-recreate, --remove-orphans') },
    'down': { args: 'サービス*', opts: o('-v --volumes, --rmi =v, --remove-orphans') },
    'ps': { args: 'サービス*', opts: o('-a --all, -q --quiet') },
    'logs': { args: 'サービス*', opts: o('-f --follow, -n --tail =v, -t --timestamps') },
    'exec': { style: 'posix', nest: 1, args: 'サービス 実行するコマンド:cmd', opts: o('-T --no-TTY, -u --user =v') },
    'build': { args: 'サービス*', opts: o('--no-cache') },
    'stop': { args: 'サービス*' },
    'start': { args: 'サービス*' },
    'restart': { args: 'サービス*' },
    'pull': { args: 'サービス*' },
    'config': {},
  } });
  add('mysql mariadb', { cat: 'db', shortOptional: ['-p'], args: 'データベース?', opts: o('-u --user =v, -p --password [=v], -h --host =v, -P --port =v, -S --socket =v, -C --compress, --protocol =v, --default-character-set =v, --defaults-file =v, --defaults-extra-file =v, --login-path =v, -e --execute =v, -D --database =v, -N --skip-column-names, -B --batch, -t --table, -E --vertical, -s --silent, -r --raw, -f --force, -q --quick, -A --no-auto-rehash, -U --safe-updates --i-am-a-dummy, -H --html, -X --xml, -w --wait, -v --verbose, -V --version, --auto-vertical-output, --auto-rehash, --binary-as-hex, --binary-mode, --bind-address =v, --column-names, --column-type-info, -c --comments, --connect-expired-password, --connect-timeout =v, --defaults-group-suffix =v, --delimiter =v, --enable-cleartext-plugin, --get-server-public-key, -i --ignore-spaces, --init-command =v, --line-numbers, -L --skip-line-numbers, --max-allowed-packet =v, -b --no-beep, --no-defaults, -o --one-database, --print-defaults, --prompt =v, --reconnect, --select-limit =v, --show-warnings, --sigint-ignore, -j --syslog, --tee =v, --tls-version =v, -n --unbuffered, -T --debug-info, -G --named-commands, --default-auth =v, --compression-algorithms =v') });
  add('mysqldump', { cat: 'db', shortOptional: ['-p'], args: (x) => (x.has('-A') ? '名前*' : x.has('-B') ? 'データベース+' : 'データベース テーブル*'), opts: o('-u --user =v, -p --password [=v], -h --host =v, -P --port =v, -S --socket =v, -C --compress, --protocol =v, --default-character-set =v, --defaults-file =v, --defaults-extra-file =v, --login-path =v, --single-transaction, -B --databases, -A --all-databases, -d --no-data, -t --no-create-info, -R --routines, --triggers, -E --events, -r --result-file =v, -w --where =v, --ignore-table =v, -q --quick, --opt, --skip-opt, --add-drop-table, -c --complete-insert, -n --no-create-db, -y --no-tablespaces, -l --lock-tables, -x --lock-all-tables, --set-gtid-purged =v, --hex-blob, --compact, --tables, -v --verbose, -V --version, --add-drop-database, --add-drop-trigger, --add-locks, --bind-address =v, --column-statistics, -i --comments, --skip-comments, --compatible =v, -a --create-options, --delete-source-logs --delete-master-logs, -K --disable-keys, --dump-date, --dump-replica --dump-slave [=v], -e --extended-insert, --fields-terminated-by =v, --fields-enclosed-by =v, --fields-optionally-enclosed-by =v, --fields-escaped-by =v, --lines-terminated-by =v, -F --flush-logs, --flush-privileges, -f --force, --get-server-public-key, --ignore-error =v, --insert-ignore, --replace, --log-error =v, --source-data --master-data [=v], --max-allowed-packet =v, --no-autocommit, --no-defaults, -N --no-set-names, --order-by-primary, -Q --quote-names, --set-charset, -T --tab =v, --tz-utc, -X --xml, -Y --all-tablespaces, --print-defaults') });
  add('redis-cli', { cat: 'db', style: 'posix', extraOpts: {'--cluster':'クラスターを管理する操作 {v} をする'}, args: 'Redisのコマンド 引数*', opts: o('-h =v, -p =v, -a --pass =v, --user =v, -n =v, -c, --tls, --scan, --pattern =v, --bigkeys, --memkeys, --hotkeys, --stat, --latency, --latency-history, -r =v, -i =v, -x, -e, -s =v, -u =v, --askpass, --no-auth-warning, --raw, --no-raw, --csv, --json, --rdb =v, --pipe, --eval =v, --cacert =v, --cert =v, --key =v, --sni =v, --insecure, --verbose, --version') });
  add('valkey-cli', { cat: 'db', style: 'posix', extraOpts: {'--cluster':'クラスターを管理する操作 {v} をする'}, args: 'Valkeyのコマンド 引数*', opts: o('-h =v, -p =v, -a --pass =v, --user =v, -n =v, -c, --tls, --scan, --pattern =v, --bigkeys, --memkeys, --hotkeys, --stat, --latency, --latency-history, -r =v, -i =v, -x, -e, -s =v, -u =v, --askpass, --no-auth-warning, --raw, --no-raw, --csv, --json, --rdb =v, --pipe, --eval =v, --cacert =v, --cert =v, --key =v, --sni =v, --insecure, --verbose, --version, --count =v') });
  add('mysqladmin', { cat: 'db', shortOptional: ['-p','-w'], steps: (/** @type {string[]} */ words) => {
      const spec = root.CommandDict.get('mysqladmin');
      /** @type {string[]} */
      const list = [];
      for (let k = 0; k < words.length; k++) { list.push(root.CommandDict.opName(spec, words[k])); if (WITH_ARG.test(list[list.length - 1])) k++; }
      return list;
    }, ops: ['status','ping','processlist','variables','extended-status','create','drop','password','kill','flush-logs','flush-privileges','flush-tables','reload','refresh','version','shutdown','debug','flush-hosts','flush-status','flush-threads','start-replica','start-slave','stop-replica','stop-slave'], shortOps: '=', args: '操作 引数*', opts: o('-u --user =v, -p --password [=v], -h --host =v, -P --port =v, -S --socket =v, -C --compress, --protocol =v, --default-character-set =v, --defaults-file =v, --defaults-extra-file =v, --login-path =v, -i --sleep =v, -c --count =v, -r --relative, -f --force, -s --silent, -w --wait [=v], -v --verbose, -V --version') });
  add('psql', { cat: 'db', args: (x) => (x.has('-d') ? 'ユーザー?' : 'データベース? ユーザー?'), opts: o('-h --host =v, -p --port =v, -U --username =v, -w --no-password, -W --password, -d --dbname =v, -c --command =v, -f --file =v, -l --list, -t --tuples-only, -A --no-align, --csv, -x --expanded, -o --output =v, -v --set --variable =v, -F --field-separator =v, -R --record-separator =v, -P --pset =v, -1 --single-transaction, -X --no-psqlrc, -q --quiet, -a --echo-all, -e --echo-queries, -b --echo-errors, -E --echo-hidden, -L --log-file =v, -H --html, -s --single-step, -V --version') });
  add('pg_dump', { cat: 'db', args: (x) => (x.has('-d') ? '' : 'データベース?'), opts: o('-h --host =v, -p --port =v, -U --username =v, -w --no-password, -W --password, -d --dbname =v, -f --file =v, -F --format =v, -t --table =v, -n --schema =v, -s --schema-only, -a --data-only, -c --clean, -C --create, --if-exists, -O --no-owner, -x --no-privileges --no-acl, -N --exclude-schema =v, -j --jobs =v, --disable-triggers, --role =v, -v --verbose, -V --version, -T --exclude-table =v, --exclude-table-data =v, -Z --compress =v, --inserts, --column-inserts --attribute-inserts, -E --encoding =v') });
  add('pg_dumpall', { cat: 'db', opts: o('-h --host =v, -p --port =v, -U --username =v, -w --no-password, -W --password, -f --file =v, -g --globals-only, -r --roles-only, -s --schema-only, -a --data-only, -c --clean, --exclude-database =v, -V --version') });
  add('pg_restore', { cat: 'db', args: 'ファイル:path?', opts: o('-h --host =v, -p --port =v, -U --username =v, -w --no-password, -W --password, -d --dbname =v, -l --list, -f --file =v, -F --format =v, -t --table =v, -n --schema =v, -s --schema-only, -a --data-only, -c --clean, -C --create, --if-exists, -O --no-owner, -x --no-privileges --no-acl, -N --exclude-schema =v, -j --jobs =v, --disable-triggers, --role =v, -v --verbose, -V --version, -1 --single-transaction, -e --exit-on-error, -L --use-list =v, -I --index =v') });
  add('createdb', { cat: 'db', args: 'データベース? 説明?', opts: o('-h --host =v, -p --port =v, -U --username =v, -w --no-password, -W --password, -O --owner =v, -E --encoding =v, -T --template =v, -l --locale =v, -e --echo, -V --version') });
  add('dropdb', { cat: 'db', args: 'データベース', opts: o('-h --host =v, -p --port =v, -U --username =v, -w --no-password, -W --password, --if-exists, -i --interactive, -f --force, -e --echo, -V --version') });
  add('pg_isready', { cat: 'db', opts: o('-h --host =v, -p --port =v, -d --dbname =v, -U --username =v, -t --timeout =v, -q --quiet, -V --version') });
  add('sqlite3', { cat: 'db', style: 'long', args: 'ファイル:path? SQL:sql*', opts: o('-header, -csv, -json, -column, -box, -line, -readonly, -separator =v, -cmd =v, -table, -markdown, -list, -tabs, -html, -noheader, -nullvalue =v, -init =v, -bail, -batch, -echo, -version') });
  add('exp expdp', { cat: 'db', args: 'つなぎ方と名前=値*' });
  add('imp impdp', { cat: 'db', args: 'つなぎ方と名前=値*' });
  add('sqlldr', { cat: 'db', args: 'つなぎ方と名前=値*' });
  add('sqlplus', { cat: 'db', style: 'long', args: 'つなぎ方 役割やスクリプト*', opts: o('-S -s -SILENT -silent, -L -l -LOGON -logon, -M -m -MARKUP -markup =v, -F -f -FAST -fast, -R -r -RESTRICT -restrict =v, -C -c -COMPATIBILITY -compatibility =v, -NOLOGINTIME -nologintime, -V -v -VERSION -version, -H -h -HELP -help') });
  add('mongosh', { cat: 'db', shortOptional: ['-p'], valueNext: ['-p','--password'], args: '接続先やデータベース:url? ファイル:path*', opts: o('--host =v, --port =v, -u --username =v, -p --password [=v], --authenticationDatabase =v, --authenticationMechanism =v, --eval =v, --quiet, -f --file =v, --json [=v], --tls, --tlsCAFile =v, --tlsCertificateKeyFile =v, --tlsAllowInvalidCertificates, --nodb, --norc, --shell, --verbose, --version') });
  add('mongodump', { cat: 'db', shortOptional: ['-p'], valueNext: ['-p','--password'], args: '接続先:url?', opts: o('--host -h =v, --port =v, -u --username =v, -p --password [=v], --authenticationDatabase =v, --authenticationMechanism =v, --uri =v, --config =v, --quiet, -v --verbose, --version, -d --db =v, -c --collection =v, --gzip, --archive [=v], -j --numParallelCollections =v, -o --out =v, -q --query =v, --excludeCollection =v, --oplog') });
  add('mongoexport', { cat: 'db', shortOptional: ['-p'], valueNext: ['-p','--password'], args: '接続先:url?', opts: o('--host -h =v, --port =v, -u --username =v, -p --password [=v], --authenticationDatabase =v, --authenticationMechanism =v, --uri =v, --config =v, --quiet, -v --verbose, --version, -d --db =v, -c --collection =v, -o --out =v, -q --query =v, -f --fields =v, --type =v, --queryFile =v, --fieldFile =v, --noHeaderLine, --jsonArray, --jsonFormat =v, --pretty, --sort =v, --limit =v, --skip =v') });
  add('mongoimport', { cat: 'db', shortOptional: ['-p'], valueNext: ['-p','--password'], args: 'ファイル:path?', opts: o('--host -h =v, --port =v, -u --username =v, -p --password [=v], --authenticationDatabase =v, --authenticationMechanism =v, --uri =v, --config =v, --quiet, -v --verbose, --version, -d --db =v, -c --collection =v, --file =v, --type =v, --headerline, --drop, --jsonArray, -f --fields =v, --fieldFile =v, --mode =v, --upsertFields =v, --ignoreBlanks, --columnsHaveTypes, --stopOnError, --maintainInsertionOrder, -j --numInsertionWorkers =v') });
  add('mongorestore', { cat: 'db', shortOptional: ['-p'], valueNext: ['-p','--password'], args: '戻す場所:path?', opts: o('--host -h =v, --port =v, -u --username =v, -p --password [=v], --authenticationDatabase =v, --authenticationMechanism =v, --uri =v, --config =v, --quiet, -v --verbose, --version, -d --db =v, -c --collection =v, --gzip, --archive [=v], -j --numParallelCollections =v, --drop, --dryRun, --nsInclude =v, --nsExclude =v, --nsFrom =v, --nsTo =v, --dir =v, --stopOnError, --noIndexRestore, --oplogReplay') });
  add('mysqlimport', { cat: 'db', shortOptional: ['-p'], args: 'データベース ファイル:path+', opts: o('-u --user =v, -p --password [=v], -h --host =v, -P --port =v, -S --socket =v, -C --compress, --protocol =v, --default-character-set =v, --defaults-file =v, --defaults-extra-file =v, --login-path =v, -L --local, --fields-terminated-by =v, --ignore-lines =v, -D --delete, -r --replace, -i --ignore, -c --columns =v') });
  add('mysqlbinlog', { cat: 'db', shortOptional: ['-p'], args: 'ファイル:path+', opts: o('--start-datetime =v, --stop-datetime =v, -v --verbose, -d --database =v, -j --start-position =v, --stop-position =v, --base64-output =v, -R --read-from-remote-server, -r --result-file =v, -h --host =v, -u --user =v, -p --password [=v]') });
  add('mysqlcheck', { cat: 'db', shortOptional: ['-p'], args: 'データベース? テーブル*', opts: o('-u --user =v, -p --password [=v], -h --host =v, -P --port =v, -S --socket =v, -C --compress, --protocol =v, --default-character-set =v, --defaults-file =v, --defaults-extra-file =v, --login-path =v, -c --check, -a --analyze, -o --optimize, -r --repair, -A --all-databases, -B --databases') });
  add('lsnrctl', { cat: 'db', args: '操作? リスナーや値*' });
  add('tnsping', { cat: 'db', args: '接続先 調べる回数:num?' });
  add('java', { cat: 'dev', style: 'long', endAfter: ['-jar','-m'], passThrough: true, glued: ['-Xmx','-Xms','-Xmn','-Xss','-D','-Xlog:','-XX:','-javaagent:','-agentlib:','-verbose:'], args: (x) => (x.has('-jar') || x.has('-m') ? 'プログラムへの引数*' : '動かすクラス プログラムへの引数*'), opts: o('-jar =v, -cp -classpath --class-path =v, -Xmx =v, -Xms =v, -D =v, -XX: =v, -Xss =v, -Xmn =v, -Xlog: =v, -javaagent: =v, -agentlib: =v, -verbose: =v, -m --module =v, -p --module-path =v, -ea -enableassertions, --enable-preview, --add-opens =v, -version, --version, -showversion') });
  add('jps', { cat: 'dev', args: 'ホスト?', opts: o('-l, -v, -m, -q, -V') });
  add('jstack', { cat: 'dev', args: 'プロセス:num', opts: o('-l, -e') });
  add('jmap', { cat: 'dev', style: 'long', glued: ['-dump:','-histo:'], args: 'プロセス:num', opts: o('-dump: =v, -histo, -histo: =v, -clstats, -finalizerinfo') });
  add('jstat', { cat: 'dev', style: 'long', glued: ['-h'], args: 'プロセス:num 間隔? 回数:num?', opts: o('-gcutil, -gc, -gccause, -class, -gccapacity, -gcnew, -gcold, -compiler, -t, -h =v, -options') });
  add('jinfo', { cat: 'dev', style: 'long', args: 'プロセス:num', opts: o('-flag =v, -flags, -sysprops') });
  add('jcmd', { cat: 'dev', style: 'posix', args: 'プロセス 命令 命令の設定*', opts: o('-l, -f =v') });
  add('mvn', { cat: 'dev', style: 'long', glued: ['-D','-P','-T','-pl','-f'], args: '作業+', opts: o('-D --define =v, -P --activate-profiles =v, -U --update-snapshots, -o --offline, -q --quiet, -X --debug, -pl --projects =v, -am --also-make, -amd --also-make-dependents, -f --file =v, -s --settings =v, -T --threads =v, -B --batch-mode, -ntp --no-transfer-progress, -e --errors, -N --non-recursive, -rf --resume-from =v, -fae --fail-at-end, -fn --fail-never, -v --version') });
  add('npm', { cat: 'dev', opts: o('-v --version'), subs: {
    'install i add': { args: 'パッケージ*', opts: o('-D --save-dev, -g --global, -E --save-exact, --no-save, --omit =v, --legacy-peer-deps, -f --force, --ignore-scripts, --dry-run, -w --workspace =v') },
    'ci': { opts: o('--omit =v, --ignore-scripts, --dry-run, -w --workspace =v') },
    'uninstall remove rm un': { args: 'パッケージ+', opts: o('-g --global, --ignore-scripts, --dry-run, -w --workspace =v') },
    'update up upgrade': { args: 'パッケージ*', opts: o('-g --global, --ignore-scripts, --dry-run, -w --workspace =v') },
    'run run-script': { args: 'スクリプト? 渡す引数*', opts: o('--if-present, -w --workspace =v') },
    'start': { args: '渡す引数*' },
    'test t': { args: '渡す引数*' },
    'list ls': { args: 'パッケージ*', opts: o('-g --global, --depth =v, -a --all, --json') },
    'outdated': { args: 'パッケージ*', opts: o('-g --global, --json') },
    'audit': { args: '操作?', opts: o('--fix, --json, --omit =v, --production, --audit-level =v, -f --force') },
    'init create': { args: 'ひな形*', opts: o('-y --yes') },
    'exec x': { args: 'コマンド 渡す引数*', opts: o('-y --yes, -c --call =v:script, --package =v') },
    'link ln': { args: 'パッケージ*' },
    'publish': { args: '場所:path?', opts: o('--access =v, --dry-run, --tag =v, --otp =v') },
    'unpublish': { args: 'パッケージ?', opts: o('-f --force, --dry-run') },
    'pack': { args: '場所:path*', opts: o('--dry-run, --pack-destination =v') },
    'version': { args: '上げ方?', opts: o('--no-git-tag-version, -m --message =v') },
    'config c': { args: '操作? 名前や値*', opts: o('-g --global, -l --long, --location =v') },
    'cache': { args: '操作 対象*', opts: o('-f --force') },
    'prune': { args: 'パッケージ*', opts: o('--omit =v, --production, --dry-run') },
    'dedupe ddp': { opts: o('--dry-run') },
    'rebuild rb': { args: 'パッケージ*' },
    'search': { args: '言葉+', opts: o('--json') },
    'explain why': { args: 'パッケージ+', opts: o('--json') },
    'root': { opts: o('-g --global') },
    'prefix': { opts: o('-g --global') },
    'login adduser': { opts: o('--registry =v') },
    'logout': { opts: o('--registry =v') },
    'whoami': {},
    'fund': { args: 'パッケージ*' },
    'doctor': {},
    'ping': {},
    'stop': { args: '渡す引数*' },
    'restart': { args: '渡す引数*' },
    'help': { args: 'サブコマンド?' },
    'view info show': { args: 'パッケージ 項目*', opts: o('--json') },
    'dist-tag': { args: '操作 値*' },
    'owner': { args: '操作 値*' },
    'deprecate': { args: 'パッケージ@版 案内' },
    'pkg': { args: '操作 値*' },
    'get': { args: '項目*' },
    'set': { args: '項目=値+' },
    'diff': { args: '場所*', opts: o('--diff =v') },
    'query': { args: '条件' },
  } });
  add('npx', { cat: 'dev', style: 'posix', args: 'コマンド 渡す引数*', opts: o('-y --yes, --no, -p --package =v, -c --call =v') });
  add('node nodejs', { cat: 'dev', style: 'posix', args: (x) => (x.has('-e', '-p') ? '渡す引数*' : 'スクリプト:path? 渡す引数*'), opts: o('-e --eval =v, -p --print =v, -v --version, -c --check, -r --require =v, --watch, --inspect, --test, --max-old-space-size =v') });
  add('svn', { cat: 'dev', globalAnywhere: true, opts: o('--username =v, --password =v, --non-interactive, --no-auth-cache, --version'), subs: {
    'log': { args: 'ファイルかURL:path*', opts: o('-r --revision =v, -l --limit =v, -v --verbose, --diff, --search =v, -c --change =v, -q --quiet, --stop-on-copy, -g --use-merge-history, --xml') },
    'diff di': { args: 'ファイルかURL:path*', opts: o('-r --revision =v, -c --change =v, --summarize, --old =v, --new =v, -x --extensions =v, --git') },
    'blame praise annotate ann': { args: 'ファイル:path+', opts: o('-r --revision =v, -v --verbose, -g --use-merge-history, --force') },
    'info': { args: '対象:path*', opts: o('-r --revision =v, --show-item =v, -R --recursive, --xml') },
    'status stat st': { args: '対象:path*', opts: o('-u --show-updates, -q --quiet, -v --verbose, --no-ignore') },
    'update up': { args: '対象:path*', opts: o('-r --revision =v, --accept =v, --set-depth =v, --force, -q --quiet') },
    'checkout co': { args: 'URL:url 場所:path?', opts: o('-r --revision =v, --depth =v, --force, -q --quiet') },
    'commit ci': { args: '対象:path*', opts: o('-m --message =v, -F --file =v, --no-unlock, -q --quiet') },
    'add': { args: 'ファイル:path+', opts: o('--force, --no-ignore, --parents, --depth =v') },
    'delete del remove rm': { args: 'ファイルかURL:path+', opts: o('--keep-local, -m --message =v, -F --file =v, --force') },
    'revert': { args: '対象:path+', opts: o('-R --recursive, --remove-added') },
    'cat': { args: 'ファイルかURL:path+', opts: o('-r --revision =v') },
    'list ls': { args: 'URL:path*', opts: o('-r --revision =v, -v --verbose, -R --recursive') },
    'switch sw': { args: 'URL:url 場所:path?', opts: o('-r --revision =v, --ignore-ancestry') },
    'merge': { args: '元:path* ', opts: o('-r --revision =v, -c --change =v, --dry-run, --accept =v, --record-only') },
    'resolve': { args: '対象:path*', opts: o('--accept =v, -R --recursive') },
    'copy cp': { args: 'コピー元:path+ コピー先:path', opts: o('-r --revision =v, -m --message =v, -F --file =v, --parents') },
    'move mv rename ren': { args: '移動元:path+ 移動先:path', opts: o('-m --message =v, -F --file =v') },
    'export': { args: '元:path 場所:path?', opts: o('-r --revision =v, --force') },
    'cleanup': { args: '場所:path*', opts: o('--remove-unversioned, --remove-ignored') },
    'propset pset ps': { args: '属性 値 対象:path+', opts: o('-R --recursive, -F --file =v, --revprop, -r --revision =v, -q --quiet') },
    'propget pget pg': { args: '属性 対象:path*', opts: o('-R --recursive, --strict, -r --revision =v') },
    'proplist plist pl': { args: '対象:path*', opts: o('-v --verbose, -R --recursive, -q --quiet') },
    'propdel pdel pd': { args: '属性 対象:path*', opts: o('-R --recursive, -q --quiet') },
    'propedit pedit pe': { args: '属性 対象:path+', opts: o('--editor-cmd =v, -m --message =v, -F --file =v') },
    'import': { args: '元:path URL:url?', opts: o('-m --message =v, -F --file =v, --no-ignore, -q --quiet') },
    'mkdir': { args: '場所+', opts: o('--parents, -m --message =v, -F --file =v') },
    'lock': { args: '対象+', opts: o('-m --message =v, --force') },
    'unlock': { args: '対象+', opts: o('--force') },
    'relocate': { args: 'URL:url*' },
    'changelist cl': { args: '名前 対象:path*', opts: o('--remove') },
    'upgrade': { args: '場所:path*' },
    'patch': { args: 'パッチ:path 場所:path?', opts: o('--dry-run, --strip =v') },
    'mergeinfo': { args: '元 先:path?', opts: o('--show-revs =v') },
    'help': { args: 'サブコマンド*' },
  } });
  add('kubectl', { cat: 'dev', globalAnywhere: true, opts: o('-n --namespace =v, --context =v, --kubeconfig =v, --cluster =v, --user =v, --as =v, -s --server =v, --request-timeout =v, --insecure-skip-tls-verify'), subs: {
    'get': { args: '種類 名前*', opts: o('-o --output =v, -A --all-namespaces, -l --selector =v, -w --watch, --sort-by =v, --show-labels, --field-selector =v, --no-headers, --ignore-not-found, -L --label-columns =v, -f --filename =v') },
    'describe': { args: '種類 名前*', opts: o('-A --all-namespaces, -l --selector =v, -f --filename =v') },
    'logs': { args: 'Pod コンテナ?', opts: o('-f --follow, --tail =v, -c --container =v, -p --previous, --since =v, --since-time =v, --timestamps, --all-containers, --prefix, -l --selector =v') },
    'exec': { dashNest: true, args: 'Pod', opts: o('-i --stdin, -t --tty, -c --container =v, -q --quiet') },
    'apply': { opts: o('-f --filename =v, -k --kustomize =v, -R --recursive, --dry-run [=v], -o --output =v, -l --selector =v, --prune, --server-side, --force') },
    'create': { args: '種類? 名前や設定*', opts: o('-f --filename =v, -o --output =v, --dry-run [=v], --image =v, --from-literal =v, --from-file =v, --from-env-file =v, --docker-server =v, --docker-username =v, --docker-password =v, --cert =v, --key =v, --tcp =v, --schedule =v, --replicas =v') },
    'delete': { args: '種類 名前*', opts: o('-f --filename =v, -k --kustomize =v, -l --selector =v, --all, -A --all-namespaces, --force, --grace-period =v, --now, --ignore-not-found, -i --interactive, --dry-run [=v], -o --output =v') },
    'edit': { args: '種類 名前*', opts: o('-f --filename =v') },
    'scale': { args: '種類 名前*', opts: o('--replicas =v, --current-replicas =v, --all, -l --selector =v, -f --filename =v, --dry-run [=v], -o --output =v') },
    'rollout': { subs: {
      'status': { args: '種類 名前*', opts: o('-w --watch, --timeout =v') },
      'restart': { args: '種類 名前*', opts: o('-l --selector =v, -f --filename =v') },
      'undo': { args: '種類 名前*', opts: o('--to-revision =v, --dry-run [=v], -o --output =v') },
      'history': { args: '種類 名前*', opts: o('--revision =v') },
      'pause': { args: '種類 名前*' },
      'resume': { args: '種類 名前*' },
    } },
    'port-forward': { args: '対象 ポート:ports+', opts: o('--address =v') },
    'cp': { args: 'コピー元:path コピー先:path', opts: o('-c --container =v, --no-preserve') },
    'top': { subs: {
      'pod pods po': { args: 'Pod?', opts: o('-A --all-namespaces, -l --selector =v, --containers, --sort-by =v, --no-headers') },
      'node nodes no': { args: 'ノード?', opts: o('--sort-by =v, --no-headers') },
    } },
    'config': { subs: {
      'view': { opts: o('--minify, --raw, -o --output =v, --flatten') },
      'current-context': {},
      'get-contexts': { args: '名前*', opts: o('-o --output =v') },
      'use-context use': { args: '名前' },
      'set-context': { args: '名前?', opts: o('--current') },
      'get-clusters': {},
      'get-users': {},
      'set': { args: '項目 値' },
      'unset': { args: '項目' },
      'rename-context': { args: '今の名前 新しい名前' },
      'delete-context': { args: '名前' },
      'delete-cluster': { args: '名前' },
      'delete-user': { args: '名前' },
      'set-cluster': { args: '名前', opts: o('--server =v, --certificate-authority =v, --insecure-skip-tls-verify') },
      'set-credentials': { args: '名前', opts: o('--token =v, --client-certificate =v, --client-key =v') },
    } },
    'explain': { args: '種類や項目', opts: o('--recursive') },
    'events': { opts: o('-A --all-namespaces, --types =v, -w --watch, --for =v') },
    'set': { subs: {
      'image': { args: '対象 コンテナ=イメージ+', opts: o('--all, --dry-run [=v], -o --output =v') },
      'env': { args: '対象 名前=値*', opts: o('--from =v, --list, --dry-run [=v], -o --output =v') },
      'resources': { args: '対象', opts: o('--limits =v, --requests =v, --dry-run [=v], -o --output =v') },
    } },
    'run': { dashNest: true, args: '名前 コンテナに渡す引数*', opts: o('--image =v, -i --stdin, -t --tty, --rm, --restart =v, --env =v, --command, --dry-run [=v], -o --output =v') },
    'expose': { args: '種類 名前*', opts: o('--port =v, --target-port =v, --type =v, --name =v, -f --filename =v, --dry-run [=v], -o --output =v') },
    'label': { args: '種類 名前や値*', opts: o('--overwrite, --all, -l --selector =v, --dry-run [=v], -o --output =v') },
    'annotate': { args: '種類 名前や値*', opts: o('--overwrite, --all, -l --selector =v, --dry-run [=v], -o --output =v') },
    'patch': { args: '種類 名前*', opts: o('-p --patch =v, --patch-file =v, --type =v, -f --filename =v, --dry-run [=v], -o --output =v') },
    'cordon': { args: 'ノード+' },
    'uncordon': { args: 'ノード+' },
    'drain': { args: 'ノード+', opts: o('--ignore-daemonsets, --delete-emptydir-data, --force, --grace-period =v, --timeout =v, --dry-run [=v]') },
    'taint': { args: '種類 ノード 印*', opts: o('--overwrite, --all, -l --selector =v, --dry-run [=v], -o --output =v') },
    'wait': { args: '種類 名前*', opts: o('--for =v, --timeout =v, --all, -l --selector =v, -f --filename =v') },
    'autoscale': { args: '種類 名前*', opts: o('--min =v, --max =v, --cpu-percent =v, -f --filename =v, --dry-run [=v], -o --output =v') },
    'auth': { subs: {
      'can-i': { args: '操作 種類?', opts: o('--list, --as =v') },
      'whoami': {},
    } },
    'diff': { opts: o('-f --filename =v, -k --kustomize =v') },
    'cluster-info': {},
    'api-resources': {},
    'completion': { args: 'シェル' },
    'version': { opts: o('--client, -o --output =v') },
    'replace': { opts: o('-f --filename =v, -R --recursive, -k --kustomize =v, --force, --dry-run [=v]') },
    'debug': { args: '対象 動かすコマンド*', opts: o('-i --stdin, -t --tty, --image =v, --target =v, --copy-to =v, --share-processes') },
    'proxy': { opts: o('-p --port =v, --address =v, --accept-hosts =v') },
    'attach': { args: 'Pod', opts: o('-c --container =v, -i --stdin, -t --tty') },
    'api-versions': {},
    'kustomize': { args: '場所:path?', opts: o('-o --output =v') },
    'options': {},
    'certificate': { subs: {
      'approve': { args: 'CSRの名前+' },
      'deny': { args: 'CSRの名前+' },
    } },
    'plugin': { subs: {
      'list': {},
    } },
  } });
  add('javac', { cat: 'dev', style: 'long', args: 'ソース:path+', opts: o('-d =v, -cp -classpath --class-path =v, -encoding =v, --release =v, -source --source =v, -target --target =v, -parameters, -g, -verbose, -version --version') });
  add('jar', { cat: 'dev', style: 'tar', args: 'ファイル:path*', opts: o('-c --create, -x --extract, -t --list, -u --update, -f --file =v, -v --verbose, -m --manifest =v, -e --main-class =v, -C =v, -0 --no-compress') });
  add('keytool', { cat: 'dev', style: 'long', opts: o('-list, -importcert -import, -exportcert -export, -genkeypair -genkey, -delete, -printcert, -keystore =v, -alias =v, -file =v, -cacerts, -storepass =v, -keypass =v, -storetype =v, -keyalg =v, -keysize =v, -validity =v, -dname =v, -certreq, -storepasswd, -sslserver =v, -rfc, -noprompt, -trustcacerts, -v') });
  add('gradle', { cat: 'dev', args: '作業*', opts: o('-x --exclude-task =v, -p --project-dir =v, -D --system-prop =v, -P --project-prop =v, -i --info, --refresh-dependencies, --offline, -q --quiet, -d --debug, -s --stacktrace, --no-daemon, --stop, --parallel, --tests =v, --continue, -m --dry-run, -v --version') });
  add('gcc cc g++ c++ clang clang++', { cat: 'dev', style: 'long', glued: ['-l','-I','-L','-D','-U','-W','-Wno-','-f','-fno-','-std=','-march=','-mtune=','-fsanitize='], args: 'ソース:path+', opts: o('-fsyntax-only, -M, -MM, -dumpversion, -dumpfullversion, -dumpmachine, -o =v, -c, -S, -E, -g, -Wall, -O2, -l =v, -I =v, -L =v, -D =v, -Wextra, -Werror, -O0, -O3, -shared, -fPIC, -W =v, -Wno- =v, -w, -pedantic -Wpedantic, -U =v, -f =v, -fno- =v, -fsanitize= =v, -O1 -O, -Os, -Og, -ggdb, -march= =v, -mtune= =v, -m64, -m32, -pthread, -static, -s, -v, -MMD, -MP, -include =v, -x =v, -std= =v, --version') });
  add('python3 python', { cat: 'dev', style: 'posix', args: (x) => (x.has('-c', '-m') ? '渡す引数*' : 'スクリプト:path? 渡す引数*'), opts: o('-c =v, -m =v, -V --version, -u, -i, -B, -O, -v') });
  add('perl', { cat: 'dev', shortOptional: ['-i'], args: (x) => (x.has('-e', '-E') ? 'ファイル:path*' : 'スクリプト:path? 渡す引数*'), opts: o('-e =v, -n, -p, -i [=v], -E =v, -l, -a, -w, -c, -v') });
  add('php', { cat: 'dev', style: 'posix', args: 'スクリプト:path? 渡す引数*', opts: o('-r =v, -l, -v --version, -i, -m, -S =v, -t =v, -d =v, --ini, -a --interactive, -b --bindpath =v, -c --php-ini =v, -n --no-php-ini, -e, -f --file =v, -H --hide-args, -B --process-begin =v:script, -R --process-code =v:script, -F --process-file =v, -E --process-end =v:script, -s --syntax-highlight, -w --strip, -z --zend-extension =v, --rf --rfunction =v, --rc --rclass =v, --re --rextension =v, --ri --rextinfo =v') });
  add('yarn', { cat: 'dev', args: 'スクリプト? 引数*', opts: o('-D --dev, --frozen-lockfile, -v --version') });
  add('ldd', { cat: 'dev', args: 'プログラム:path+', opts: o('-v --verbose, -r --function-relocs, -u --unused') });
  add('sshd', { cat: 'net', opts: o('-t, -T, -G, -C =v, -f =v, -p =v, -D, -d, -e, -E =v, -o =v, -h =v, -c =v, -g =v, -u =v, -i, -q, -4, -6, -V') });
  add('nginx', { cat: 'service', opts: o('-t, -T, -s =v, -c =v, -v, -V, -q, -g =v, -p =v') });
  add('apachectl apache2ctl httpd', { cat: 'service', args: '操作?', opts: o('-t, -S, -M, -v, -V, -k =v, -f =v') });
  add('aws', { cat: 'dev', noDashValue: true, fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    if (root.AwsCheck.stance(info).kind === 'help') return '';
    if (root.AwsCheck.refusal(info)) return root.AwsCheck.refusal(info);
    const o = info.opts.find((/** @type {any} */ p) => p.bare);
    if (o) return `${C(o.name)} の値がないので、エラーになり、何もしない`;
    if (info.opts.some((/** @type {any} */ p) => p.key === '--output' && /^(?:--output=)?(?:""|'')?$/.test((p.valueWord || { text: '-' }).text))) return `${C('--output')} の値が空なので、エラーになり、何もしない`;
    const out = info.opts.find((/** @type {any} */ p) => p.key === '--output' && p.value && !/[$`]/.test(p.value) && !/^(?:json|text|table|yaml|yaml-stream|off)$/.test(p.value));
    return out ? `${C(out.value)} という形式はないので、エラーになり、何もしない` : '';
  }, globalAnywhere: true, opts: o('--profile =v, --region =v, --output =v, --query =v, --endpoint-url =v, --no-cli-pager, --no-paginate, --no-sign-request, --no-verify-ssl, --debug, --cli-read-timeout =v, --cli-connect-timeout =v, --cli-binary-format =v, --filters =v'), subs: {
    'configure': { subs: {
      'list': {},
      'list-profiles': {},
      'sso': {},
    } },
    'sso': { subs: {
      'login': {},
      'logout': {},
    } },
    's3': { subs: {
      'ls': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => { const w = info.operands[0] && info.operands[0].word; return w && !w.dynamic && /^\.{1,2}(?:\/|$)/.test(w.value) ? `${C(w.text)} は、S3 の場所として正しくないので、エラーになり、何も表示しない` : awsFail(info, C); }, args: '場所?', opts: o('--recursive, --human-readable, --summarize') },
      'cp': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const words = info.operands.map((/** @type {any} */ o) => o.word), n = info.sub.roles.length; // n は、書く場所の数
    if (root.AwsCheck.stance(info).kind) return awsFail(info, C);
    return words.length === n && words.every((/** @type {any} */ w) => !w.dynamic && !/^s3:\/\//.test(w.value)) ? `${n > 1 ? '元と先のどちらにも' : `${C(words[0].text)} の前に`} ${C('s3://')} がないので、エラーになり、何も変わらない` : awsFail(info, C);
  }, args: 'コピー元 コピー先', opts: o('--recursive, --dryrun, --exclude =v, --include =v, --acl =v, --storage-class =v, --sse =v, --content-type =v, --cache-control =v, --quiet, --only-show-errors, --no-progress, --no-follow-symlinks') },
      'mv': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const words = info.operands.map((/** @type {any} */ o) => o.word), n = info.sub.roles.length; // n は、書く場所の数
    if (root.AwsCheck.stance(info).kind) return awsFail(info, C);
    return words.length === n && words.every((/** @type {any} */ w) => !w.dynamic && !/^s3:\/\//.test(w.value)) ? `${n > 1 ? '元と先のどちらにも' : `${C(words[0].text)} の前に`} ${C('s3://')} がないので、エラーになり、何も変わらない` : awsFail(info, C);
  }, args: '移動元 移動先', opts: o('--recursive, --dryrun, --exclude =v, --include =v, --acl =v, --storage-class =v, --sse =v, --content-type =v, --cache-control =v, --quiet, --only-show-errors, --no-progress, --no-follow-symlinks') },
      'sync': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const words = info.operands.map((/** @type {any} */ o) => o.word), n = info.sub.roles.length; // n は、書く場所の数
    if (root.AwsCheck.stance(info).kind) return awsFail(info, C);
    return words.length === n && words.every((/** @type {any} */ w) => !w.dynamic && !/^s3:\/\//.test(w.value)) ? `${n > 1 ? '元と先のどちらにも' : `${C(words[0].text)} の前に`} ${C('s3://')} がないので、エラーになり、何も変わらない` : awsFail(info, C);
  }, args: 'コピー元 コピー先', opts: o('--delete, --size-only, --exact-timestamps, --dryrun, --exclude =v, --include =v, --acl =v, --storage-class =v, --sse =v, --content-type =v, --cache-control =v, --quiet, --only-show-errors, --no-progress, --no-follow-symlinks') },
      'rm': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const words = info.operands.map((/** @type {any} */ o) => o.word), n = info.sub.roles.length; // n は、書く場所の数
    if (root.AwsCheck.stance(info).kind) return awsFail(info, C);
    return words.length === n && words.every((/** @type {any} */ w) => !w.dynamic && !/^s3:\/\//.test(w.value)) ? `${n > 1 ? '元と先のどちらにも' : `${C(words[0].text)} の前に`} ${C('s3://')} がないので、エラーになり、何も変わらない` : awsFail(info, C);
  }, args: '場所', opts: o('--recursive, --dryrun, --exclude =v, --include =v, --quiet') },
      'mb': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const words = info.operands.map((/** @type {any} */ o) => o.word), n = info.sub.roles.length; // n は、書く場所の数
    if (root.AwsCheck.stance(info).kind) return awsFail(info, C);
    return words.length === n && words.every((/** @type {any} */ w) => !w.dynamic && !/^s3:\/\//.test(w.value)) ? `${n > 1 ? '元と先のどちらにも' : `${C(words[0].text)} の前に`} ${C('s3://')} がないので、エラーになり、何も変わらない` : awsFail(info, C);
  }, args: '場所' },
      'rb': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const words = info.operands.map((/** @type {any} */ o) => o.word), n = info.sub.roles.length; // n は、書く場所の数
    if (root.AwsCheck.stance(info).kind) return awsFail(info, C);
    return words.length === n && words.every((/** @type {any} */ w) => !w.dynamic && !/^s3:\/\//.test(w.value)) ? `${n > 1 ? '元と先のどちらにも' : `${C(words[0].text)} の前に`} ${C('s3://')} がないので、エラーになり、何も変わらない` : awsFail(info, C);
  }, args: '場所', opts: o('--force') },
      'presign': { args: '場所', opts: o('--expires-in =v') },
    } },
    'sts': { subs: {
      'get-caller-identity': {},
      'assume-role': { opts: o('--role-arn =v, --role-session-name =v, --duration-seconds =v') },
    } },
    'ec2': { subs: {
      'describe-instances': { emptyOk: true, many: ['--filters','--instance-ids'], opts: o('--filters =v, --instance-ids =v') },
      'wait': { subs: {
        'instance-exists': { waits: ['--instance-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--instance-ids','--filters'], opts: o('--filters =v, --instance-ids =v') },
        'instance-running': { waits: ['--instance-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--instance-ids','--filters'], opts: o('--filters =v, --instance-ids =v') },
        'instance-status-ok': { waits: ['--instance-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--instance-ids','--filters'], opts: o('--filters =v, --instance-ids =v') },
        'system-status-ok': { waits: ['--instance-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--instance-ids','--filters'], opts: o('--filters =v, --instance-ids =v') },
        'instance-stopped': { waits: ['--instance-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--instance-ids','--filters'], opts: o('--filters =v, --instance-ids =v') },
        'instance-terminated': { waits: ['--instance-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--instance-ids','--filters'], opts: o('--filters =v, --instance-ids =v') },
        'password-data-available': { waits: ['--instance-id','','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: [], opts: o('--instance-id =v') },
        'spot-instance-request-fulfilled': { waits: ['--spot-instance-request-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--spot-instance-request-ids','--filters'], opts: o('--filters =v, --spot-instance-request-ids =v') },
        'image-exists': { waits: ['--image-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--image-ids','--filters'], opts: o('--filters =v, --image-ids =v') },
        'image-available': { waits: ['--image-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--image-ids','--filters'], opts: o('--filters =v, --image-ids =v') },
        'store-image-task-complete': { waits: ['--image-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--image-ids','--filters'], opts: o('--filters =v, --image-ids =v') },
        'image-usage-report-available': { waits: ['--report-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids','--image-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--report-ids','--filters'], opts: o('--filters =v, --report-ids =v') },
        'snapshot-completed': { waits: ['--snapshot-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--snapshot-ids','--filters'], opts: o('--filters =v, --snapshot-ids =v') },
        'snapshot-imported': { waits: ['--import-task-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--import-task-ids','--filters'], opts: o('--filters =v, --import-task-ids =v') },
        'volume-available': { waits: ['--volume-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--volume-ids','--filters'], opts: o('--filters =v, --volume-ids =v') },
        'volume-in-use': { waits: ['--volume-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--volume-ids','--filters'], opts: o('--filters =v, --volume-ids =v') },
        'volume-deleted': { waits: ['--volume-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--volume-ids','--filters'], opts: o('--filters =v, --volume-ids =v') },
        'vpc-exists': { waits: ['--vpc-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--vpc-ids','--filters'], opts: o('--filters =v, --vpc-ids =v') },
        'vpc-available': { waits: ['--vpc-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--vpc-ids','--filters'], opts: o('--filters =v, --vpc-ids =v') },
        'subnet-available': { waits: ['--subnet-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--subnet-ids','--filters'], opts: o('--filters =v, --subnet-ids =v') },
        'security-group-exists': { waits: ['--group-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids','--group-names'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--group-ids','--filters'], opts: o('--filters =v, --group-ids =v') },
        'network-interface-available': { waits: ['--network-interface-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--network-interface-ids','--filters'], opts: o('--filters =v, --network-interface-ids =v') },
        'internet-gateway-exists': { waits: ['--internet-gateway-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--internet-gateway-ids','--filters'], opts: o('--filters =v, --internet-gateway-ids =v') },
        'nat-gateway-available': { waits: ['--nat-gateway-ids','--filter','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--nat-gateway-ids','--filter'], opts: o('--filter =v, --nat-gateway-ids =v') },
        'nat-gateway-deleted': { waits: ['--nat-gateway-ids','--filter','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--nat-gateway-ids','--filter'], opts: o('--filter =v, --nat-gateway-ids =v') },
        'customer-gateway-available': { waits: ['--customer-gateway-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--customer-gateway-ids','--filters'], opts: o('--filters =v, --customer-gateway-ids =v') },
        'vpn-connection-available': { waits: ['--vpn-connection-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--vpn-connection-ids','--filters'], opts: o('--filters =v, --vpn-connection-ids =v') },
        'vpn-connection-deleted': { waits: ['--vpn-connection-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--vpn-connection-ids','--filters'], opts: o('--filters =v, --vpn-connection-ids =v') },
        'vpc-peering-connection-exists': { waits: ['--vpc-peering-connection-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--vpc-peering-connection-ids','--filters'], opts: o('--filters =v, --vpc-peering-connection-ids =v') },
        'vpc-peering-connection-deleted': { waits: ['--vpc-peering-connection-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--vpc-peering-connection-ids','--filters'], opts: o('--filters =v, --vpc-peering-connection-ids =v') },
        'key-pair-exists': { waits: ['--key-names','--filters','--cluster','--owner-ids','--restorable-by-user-ids','--key-pair-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--key-names','--filters'], opts: o('--filters =v, --key-names =v') },
        'conversion-task-completed': { waits: ['--conversion-task-ids','','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--conversion-task-ids'], opts: o('--conversion-task-ids =v') },
        'conversion-task-cancelled': { waits: ['--conversion-task-ids','','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--conversion-task-ids'], opts: o('--conversion-task-ids =v') },
        'conversion-task-deleted': { waits: ['--conversion-task-ids','','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--conversion-task-ids'], opts: o('--conversion-task-ids =v') },
        'export-task-completed': { waits: ['--export-task-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--export-task-ids','--filters'], opts: o('--filters =v, --export-task-ids =v') },
        'export-task-cancelled': { waits: ['--export-task-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--export-task-ids','--filters'], opts: o('--filters =v, --export-task-ids =v') },
        'bundle-task-complete': { waits: ['--bundle-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--bundle-ids','--filters'], opts: o('--filters =v, --bundle-ids =v') },
        'security-group-vpc-association-associated': { waits: ['--filters','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--filters','--filters'], opts: o('--filters =v') },
        'security-group-vpc-association-disassociated': { waits: ['--filters','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--filters','--filters'], opts: o('--filters =v') },
        'secondary-network-create-complete': { waits: ['--secondary-network-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--secondary-network-ids','--filters'], opts: o('--filters =v, --secondary-network-ids =v') },
        'secondary-network-delete-complete': { waits: ['--secondary-network-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--secondary-network-ids','--filters'], opts: o('--filters =v, --secondary-network-ids =v') },
        'secondary-subnet-create-complete': { waits: ['--secondary-subnet-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--secondary-subnet-ids','--filters'], opts: o('--filters =v, --secondary-subnet-ids =v') },
        'secondary-subnet-delete-complete': { waits: ['--secondary-subnet-ids','--filters','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--secondary-subnet-ids','--filters'], opts: o('--filters =v, --secondary-subnet-ids =v') },
      } },
      'start-instances': { args: 'ほかの番号*', opts: o('--instance-ids =v') },
      'stop-instances': { args: 'ほかの番号*', opts: o('--instance-ids =v') },
      'reboot-instances': { args: 'ほかの番号*', opts: o('--instance-ids =v') },
      'terminate-instances': { args: 'ほかの番号*', opts: o('--instance-ids =v') },
      'describe-security-groups': { emptyOk: true, many: ['--filters','--group-ids'], opts: o('--group-ids =v') },
    } },
    'ssm': { subs: {
      'start-session': { fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const value = (/** @type {string} */ key) => (info.opts.find((/** @type {any} */ o) => o.key === key) || {}).value;
    /** @type {string[]} */
    const twice = [];
    const p = ssmDoc(value('--document-name')) && ssmParams(value('--parameters'), twice);
    if (twice.length) return `${C('--parameters')} に ${C(twice[0])} が 2 回あるので、エラーになり、つながない`;
    // portNumber=,localPortNumber=80 のように、値が空のもの。portNumber= で終わるものは、書きかけとして扱う
    const text = value('--parameters');
    if (ssmDoc(value('--document-name')) && (text === '' || p && Object.keys(p).some((k) => p[k] === '' && !new RegExp(`${k}=$`).test(text)))) return `${C('--parameters')} に空の値があるので、エラーになり、つながない`;
    for (const [k, min] of /** @type {[string, number][]} */ ([['portNumber', 1], ['localPortNumber', 0]])) {
      const v = p && p[k];
      if (v && !/[$`]/.test(v) && !(/^\d{1,5}$/.test(v) && Number(v) >= min && Number(v) <= 65535)) return `ポートの番号は ${C(String(min))} から ${C('65535')} までなので、${C(v)} はエラーになり、つながない`;
    }
    return awsFail(info, C);
  }, opts: o('--target =v, --document-name =v, --parameters =v') },
      'send-command': { many: ['--instance-ids','--targets'], opts: o('--document-name =v, --instance-ids =v, --targets =v, --parameters =v, --comment =v') },
      'get-parameter': { opts: o('--name =v, --with-decryption') },
      'put-parameter': { opts: o('--name =v, --value =v, --type =v, --overwrite') },
    } },
    'logs': { subs: {
      'tail': { args: 'ロググループ', opts: o('--follow, --since =v, --filter-pattern =v, --format =v') },
      'describe-log-groups': { opts: o('--log-group-name-prefix =v') },
    } },
    'ecr': { subs: {
      'get-login-password': {},
      'describe-repositories': {},
    } },
    'ecs': { subs: {
      'list-clusters': {},
      'list-services': { opts: o('--cluster =v') },
      'describe-services': { many: ['--services','--include'], opts: o('--cluster =v, --services =v, --include =v') },
      'list-tasks': { opts: o('--cluster =v, --service-name =v, --desired-status =v') },
      'describe-tasks': { many: ['--tasks','--include'], opts: o('--cluster =v, --tasks =v, --include =v') },
      'execute-command': { opts: o('--cluster =v, --task =v, --container =v, --command =v, --interactive') },
      'update-service': { opts: o('--cluster =v, --service =v, --force-new-deployment, --desired-count =v, --task-definition =v') },
      'wait': { subs: {
        'services-stable': { waits: ['--services','','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--services'], opts: o('--cluster =v, --services =v') },
        'services-inactive': { waits: ['--services','','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--services'], opts: o('--cluster =v, --services =v') },
        'tasks-running': { waits: ['--tasks','','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--tasks'], opts: o('--cluster =v, --tasks =v') },
        'tasks-stopped': { waits: ['--tasks','','--cluster','--owner-ids','--restorable-by-user-ids'], fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
        const ids = info.sub.waits;
        const strange = info.items.filter((/** @type {any} */ i) => i.type === 'unknown').map((/** @type {any} */ i) => i.name.replace(/=.*/, ''));
        // --filters は、aws のどこにでも書けるものとして辞書に入れてある
        const bad = [...strange, ...info.opts.map((/** @type {any} */ o) => o.name).filter((/** @type {string} */ n) => n === '--filters')].find((/** @type {string} */ n) => /^--(?:[a-z-]+-(?:ids?|names?)|filters?|services|tasks)$/.test(n) && !ids.some((/** @type {string} */ i) => i && i.startsWith(n)));
        if (bad) return `${C(bad)} というオプションはないので、エラーになり、待たない`;
        const extra = !strange.length && info.operands.find((/** @type {any} */ o) => !o.word.dynamic);
        return extra ? `余分な引数 ${C(extra.word.text)} があるので、エラーになり、待たない` : awsFail(info, C);
      }, many: ['--tasks'], opts: o('--cluster =v, --tasks =v') },
      } },
    } },
    'rds': { subs: {
      'describe-db-instances': { opts: o('--db-instance-identifier =v') },
      'describe-db-clusters': { opts: o('--db-cluster-identifier =v') },
    } },
    'elasticache': { subs: {
      'describe-cache-clusters': { opts: o('--cache-cluster-id =v, --show-cache-node-info') },
      'describe-replication-groups': { opts: o('--replication-group-id =v') },
    } },
    'lambda': { subs: {
      'list-functions': {},
      'invoke': { args: '結果のファイル:path', opts: o('--function-name =v, --payload =v, --invocation-type =v') },
    } },
    'secretsmanager': { subs: {
      'get-secret-value': { opts: o('--secret-id =v') },
      'list-secrets': {},
    } },
  } });
  add('terraform tofu', { cat: 'dev', style: 'long', opts: o('-chdir =v'), subs: {
    'init': { style: 'long', opts: o('-upgrade, -reconfigure, -migrate-state, -backend-config =v, -input =v, -no-color') },
    'plan': { style: 'long', opts: o('-out =v, -destroy, -detailed-exitcode, -generate-config-out =v, -var =v, -var-file =v, -target =v, -replace =v, -refresh-only, -refresh =v, -parallelism =v, -lock =v, -lock-timeout =v, -input =v, -no-color, -compact-warnings, -json') },
    'apply': { style: 'long', args: '保存した計画:path?', opts: o('-auto-approve, -destroy, -var =v, -var-file =v, -target =v, -replace =v, -refresh-only, -refresh =v, -parallelism =v, -lock =v, -lock-timeout =v, -input =v, -no-color, -compact-warnings, -json') },
    'destroy': { style: 'long', opts: o('-auto-approve, -var =v, -var-file =v, -target =v, -replace =v, -refresh-only, -refresh =v, -parallelism =v, -lock =v, -lock-timeout =v, -input =v, -no-color, -compact-warnings, -json') },
    'fmt': { style: 'long', args: '場所:path*', opts: o('-recursive, -check, -diff') },
    'validate': { style: 'long', opts: o('-json') },
    'show': { style: 'long', args: 'ファイル:path?', opts: o('-json') },
    'output': { style: 'long', args: '名前?', opts: o('-json, -raw') },
    'import': { style: 'long', args: '対象 番号', opts: o('-var =v, -var-file =v, -target =v, -replace =v, -refresh-only, -refresh =v, -parallelism =v, -lock =v, -lock-timeout =v, -input =v, -no-color, -compact-warnings, -json') },
    'state': { style: 'long', subs: {
      'list': { args: '対象*' },
      'show': { args: '対象' },
      'mv': { args: '今の名前 新しい名前' },
      'rm': { args: '対象+' },
      'pull': {},
      'push': { style: 'long', args: 'ファイル:path', opts: o('-force') },
      'replace-provider': { style: 'long', args: '元 新しいもの', opts: o('-auto-approve') },
    } },
    'workspace': { style: 'long', subs: {
      'list': {},
      'show': {},
      'select': { args: '名前' },
      'new': { args: '名前' },
      'delete': { args: '名前' },
    } },
    'version': {},
    'refresh': { style: 'long', opts: o('-target =v, -var =v, -var-file =v, -no-color') },
    'console': { style: 'long', opts: o('-var =v, -var-file =v') },
    'graph': { style: 'long', opts: o('-type =v') },
    'get': { style: 'long', opts: o('-update') },
    'taint': { style: 'long', args: 'リソース' },
    'untaint': { style: 'long', args: 'リソース' },
    'providers': { style: 'long', subs: {
      'lock': { style: 'long', args: 'プロバイダー*', opts: o('-platform =v') },
      'schema': { style: 'long', opts: o('-json') },
      'mirror': { style: 'long', args: '場所:path' },
    } },
    'force-unlock': { style: 'long', args: '番号', opts: o('-force') },
    'login': { style: 'long', args: 'ホスト?' },
    'logout': { style: 'long', args: 'ホスト?' },
    'test': { style: 'long', opts: o('-filter =v, -verbose') },
  } });
  add('helm', { cat: 'dev', globalAnywhere: true, opts: o('-n --namespace =v, --kube-context =v, --kubeconfig =v, --debug'), subs: {
    'install': { args: '名前 チャート:path?', opts: o('-f --values =v, --set =v, --set-string =v, --set-file =v, --set-json =v, --version =v, --repo =v, --create-namespace, --wait, --wait-for-jobs, --atomic, --timeout =v, --dry-run [=v], --description =v, -o --output =v, -g --generate-name') },
    'upgrade': { args: '名前 チャート:path', opts: o('-i --install, --reuse-values, --reset-values, --force, --cleanup-on-fail, --history-max =v, -f --values =v, --set =v, --set-string =v, --set-file =v, --set-json =v, --version =v, --repo =v, --create-namespace, --wait, --wait-for-jobs, --atomic, --timeout =v, --dry-run [=v], --description =v, -o --output =v') },
    'uninstall': { args: '名前+', opts: o('--keep-history, --wait, --dry-run') },
    'rollback': { args: '名前 回?', opts: o('--wait, --timeout =v, --dry-run') },
    'list ls': { opts: o('-A --all-namespaces, -a --all, -o --output =v, -q --short') },
    'status': { args: '名前' },
    'history': { args: '名前' },
    'template': { args: '名前 チャート:path?', opts: o('-f --values =v, --set =v, --set-string =v, --set-file =v, --set-json =v, --version =v, --repo =v, -s --show-only =v') },
    'lint': { args: '場所:path*', opts: o('-f --values =v, --strict') },
    'repo': { subs: {
      'add': { args: '名前 場所' },
      'update': { args: '名前*' },
      'list': {},
      'remove': { args: '名前+' },
    } },
    'search': { subs: {
      'repo': { args: '言葉?', opts: o('-l --versions') },
      'hub': { args: '言葉?' },
    } },
    'version': {},
    'get': { subs: {
      'values': { args: 'リリース', opts: o('-a --all, --revision =v, -o --output =v') },
      'manifest': { args: 'リリース', opts: o('--revision =v') },
      'notes': { args: 'リリース' },
      'hooks': { args: 'リリース' },
      'all': { args: 'リリース' },
    } },
    'show inspect': { subs: {
      'values': { args: 'チャート', opts: o('--version =v') },
      'chart': { args: 'チャート', opts: o('--version =v') },
      'readme': { args: 'チャート', opts: o('--version =v') },
      'all': { args: 'チャート', opts: o('--version =v') },
    } },
    'pull fetch': { args: 'チャート+', opts: o('--untar, --version =v, -d --destination =v') },
    'create': { args: '名前:path' },
    'package': { args: '場所:path+', opts: o('-d --destination =v, --version =v') },
    'push': { args: 'ファイル:path 送り先' },
    'dependency dep dependencies': { subs: {
      'list ls': { args: '場所:path' },
      'update up': { args: '場所:path' },
      'build': { args: '場所:path' },
    } },
    'test': { args: 'リリース', opts: o('--logs') },
    'env': {},
  } });
  add('gh', { cat: 'dev', subs: {
    'auth': { subs: {
      'login': { opts: o('-w --web, --with-token, -h --hostname =v') },
      'status': {},
      'logout': {},
      'token': {},
    } },
    'repo': { subs: {
      'clone': { args: 'リポジトリ 場所:path?' },
      'create': { args: '名前?', opts: o('--public, --private, --internal, --source =v, --push, -c --clone, -d --description =v, -r --remote =v') },
      'view': { args: 'リポジトリ?', opts: o('-w --web, --json =v, -q --jq =v, -t --template =v, -b --branch =v') },
      'list': { args: '持ち主?', opts: o('-L --limit =v, --json =v') },
      'fork': { args: 'リポジトリ?', opts: o('--clone') },
      'delete': { args: 'リポジトリ?', opts: o('--yes') },
      'edit': { args: 'リポジトリ?', opts: o('-d --description =v, --default-branch =v, --visibility =v') },
      'rename': { args: '新しい名前?', opts: o('-y --yes, -R --repo =v') },
      'sync': { args: 'リポジトリ?', opts: o('-b --branch =v, --force') },
      'archive': { args: 'リポジトリ?', opts: o('-y --yes') },
    } },
    'pr': { subs: {
      'create': { opts: o('-f --fill, -B --base =v, -H --head =v, -d --draft, -r --reviewer =v, -w --web, -t --title =v, -b --body =v, -F --body-file =v, -l --label =v, -a --assignee =v, -m --milestone =v, -p --project =v, -R --repo =v') },
      'list': { opts: o('-s --state =v, -L --limit =v, -l --label =v, -A --author =v, -a --assignee =v, -S --search =v, -B --base =v, -H --head =v, -d --draft, -w --web, --json =v, -q --jq =v, -t --template =v, -R --repo =v') },
      'view': { args: '番号?', opts: o('-c --comments, -w --web, --json =v, -q --jq =v, -t --template =v, -R --repo =v') },
      'diff': { args: '番号?', opts: o('--name-only, -R --repo =v') },
      'checkout': { args: '番号', opts: o('-b --branch =v, -f --force, -R --repo =v') },
      'checks': { args: '番号?', opts: o('--watch, -R --repo =v') },
      'merge': { args: '番号?', opts: o('-s --squash, -m --merge, -r --rebase, -d --delete-branch, --auto, --admin, -R --repo =v') },
      'review': { args: '番号?', opts: o('-a --approve, -r --request-changes, -c --comment, -b --body =v, -R --repo =v') },
      'comment': { args: '番号?', opts: o('-b --body =v, -F --body-file =v, -R --repo =v') },
      'close': { args: '番号', opts: o('-d --delete-branch, -R --repo =v') },
      'status': {},
      'edit': { args: '番号かブランチ?', opts: o('-t --title =v, -b --body =v, --add-label =v, --add-reviewer =v, -B --base =v') },
      'ready': { args: '番号かブランチ?', opts: o('--undo') },
      'reopen': { args: '番号かブランチ' },
    } },
    'issue': { subs: {
      'create': { opts: o('-t --title =v, -b --body =v, -F --body-file =v, -l --label =v, -a --assignee =v, -m --milestone =v, -p --project =v, -w --web, -R --repo =v') },
      'list': { opts: o('-s --state =v, -L --limit =v, -l --label =v, -A --author =v, -a --assignee =v, -S --search =v, -w --web, --json =v, -q --jq =v, -t --template =v, -R --repo =v') },
      'view': { args: '番号', opts: o('-c --comments, -w --web, --json =v, -q --jq =v, -t --template =v, -R --repo =v') },
      'close': { args: '番号', opts: o('-c --comment =v, -R --repo =v') },
      'comment': { args: '番号', opts: o('-b --body =v, -F --body-file =v, -R --repo =v') },
      'edit': { args: '番号+', opts: o('-t --title =v, -b --body =v, --add-label =v, --add-assignee =v') },
      'reopen': { args: '番号' },
      'delete': { args: '番号', opts: o('--yes') },
      'status': {},
    } },
    'run': { subs: {
      'list': { opts: o('-L --limit =v, -w --workflow =v, -b --branch =v, -s --status =v, --json =v, -q --jq =v, -t --template =v, -R --repo =v') },
      'view': { args: '実行の番号?', opts: o('--log, --log-failed, -j --job =v, --exit-status, -w --web, --json =v, -q --jq =v, -t --template =v, -R --repo =v') },
      'watch': { args: '実行の番号?', opts: o('--exit-status, -i --interval =v, -R --repo =v') },
      'rerun': { args: '実行の番号?', opts: o('--failed, -R --repo =v') },
      'cancel': { args: '実行の番号?', opts: o('-R --repo =v') },
      'download': { args: '実行の番号?', opts: o('-n --name =v, -D --dir =v, -R --repo =v') },
    } },
    'workflow': { subs: {
      'list': { opts: o('-R --repo =v') },
      'run': { args: '名前?', opts: o('-r --ref =v, -f --raw-field =v, -R --repo =v') },
    } },
    'release': { subs: {
      'create': { args: 'タグ? ファイル:path*', opts: o('-t --title =v, -n --notes =v, --generate-notes, -F --notes-file =v, -d --draft, -p --prerelease, --target =v, -R --repo =v') },
      'list': { opts: o('-R --repo =v') },
      'view': { args: 'タグ?', opts: o('-w --web, -R --repo =v') },
      'download': { args: 'タグ?', opts: o('-p --pattern =v, -D --dir =v, -R --repo =v') },
      'edit': { args: 'タグ' },
      'upload': { args: 'タグ ファイル:path+', opts: o('--clobber') },
      'delete': { args: 'タグ', opts: o('-y --yes, --cleanup-tag') },
    } },
    'api': { args: '場所', opts: o('-X --method =v, -f --raw-field =v, -F --field =v, -H --header =v, --paginate, -q --jq =v, --input =v, -i --include, --silent') },
    'browse': { args: '場所?', opts: o('-R --repo =v') },
    'status': {},
    'secret': { subs: {
      'list ls': {},
      'set': { args: '名前', opts: o('-b --body =v, -e --env =v, -R --repo =v') },
      'delete remove': { args: '名前' },
    } },
    'variable': { subs: {
      'list ls': {},
      'set': { args: '名前', opts: o('-b --body =v') },
      'delete remove': { args: '名前' },
    } },
    'gist': { subs: {
      'create new': { args: 'ファイル:path*', opts: o('-p --public, -d --desc =v') },
      'list ls': {},
      'view': { args: '番号かURL?' },
      'edit': { args: '番号かURL' },
      'delete': { args: '番号かURL' },
    } },
  } });
  add('pidof', { args: '名前+', opts: o('-s, -x, -o =v, -c') });
  add('renice', { numericArgs: true, args: (x) => `${x.has('-n', '--relative') ? '' : '優先度 '}${x.has('-u') ? 'ユーザー' : x.has('-g') ? 'プロセスグループの番号' : 'プロセスの番号'}+`, opts: o('-n --priority =v, -p --pid, -u --user, -g --pgrp, --relative =v') });
  add('pmap', { args: 'プロセスの番号+', opts: o('-x --extended, -X, -q --quiet, -p --show-path') });
  add('pwdx', { args: 'プロセスの番号+' });
  add('htop', { shortOptional: ['-u'], valueNext: ['-u'], opts: o('-u --user [=v], -p --pid =v, -t --tree, -s --sort-key =v, -d --delay =v, -C --no-color') });
  add('iostat', { shortOptional: ['-p'], valueNext: ['-p'], args: '間隔やディスク*', opts: o('-x, -d, -c, -h, -k, -m, -p [=v], -t, -y, -z') });
  add('mpstat', { args: '間隔? 回数?', opts: o('-P =v, -u, -I =v, -A') });
  add('sar', { args: '間隔? 回数?', opts: o('-u, -r, -d, -n =v, -q, -f =v, -s =v, -e =v, -b, -S, -W, -P =v, -A, -o =v') });
  add('pidstat', { args: '間隔? 回数?', opts: o('-u, -r, -d, -p =v, -t, -w, -C =v, -l, -h') });
  add('iotop', { opts: o('-o --only, -b --batch, -a --accumulated, -P --processes, -n --iter =v, -d --delay =v, -p --pid =v, -u --user =v, -k --kilobytes') });
  add('setsid', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-f --fork, -w --wait, -c --ctty') });
  add('taskset', { style: 'posix', nest: (x) => (x.has('-p') ? undefined : 1), args: (x) => { const cpu = x.has('-c') ? '使うCPUの番号' : '使うCPUを表す16進数'; return x.has('-p') ? (x.count > 1 ? `${cpu} プロセスの番号` : 'プロセスの番号') : `${cpu} 実行するコマンド:cmd`; }, opts: o('-c --cpu-list, -p --pid, -a --all-tasks') });
  add('ipcs', { opts: o('-m --shmems, -q --queues, -s --semaphores, -a --all, -l --limits, -u --summary, -p --pid') });
  add('lslocks', { opts: o('-p --pid =v, -u --notruncate, -o --output =v, -n --noheadings, -J --json') });
  add('lscpu', { opts: o('-e --extended [=v], -p --parse [=v], -J --json') });
  add('lspci', { longNames: true, opts: o('-v, -k, -nn, -n, -s =v, -t') });
  add('lsusb', { opts: o('-v --verbose, -t --tree, -s =v, -d =v') });
  add('lsmod', {});
  add('modprobe', { args: 'モジュール 設定*', opts: o('-r --remove, -n --dry-run --show, -v --verbose, -f --force, -a --all') });
  add('dmidecode', { opts: o('-t --type =v, -s --string =v, -q --quiet') });
  add('sysctl', { cat: 'service', shortOptional: ['-p'], valueNext: ['-p'], args: '設定*', opts: o('-a --all, -w --write, -p --load [=v], -n --values, --system, -e --ignore, -q --quiet') });
  add('getconf', { args: '項目? 場所:path?', opts: o('-a') });
  add('locale', { args: '項目*', opts: o('-a --all-locales, -m --charmaps') });
  add('lsb_release', { opts: o('-a --all, -d --description, -i --id, -r --release, -c --codename, -s --short') });
  add('timedatectl', { cat: 'service', opts: o('--no-pager'), subs: {
    'status': {},
    'show': {},
    'list-timezones': {},
    'set-timezone': { args: 'タイムゾーン' },
    'set-time': { args: '日時' },
    'set-ntp': { args: 'trueかfalse' },
    'timesync-status': {},
  } });
  add('loginctl', { opts: o('--no-pager'), subs: {
    'list-sessions': {},
    'list-users': {},
    'session-status': { args: '番号*' },
    'show-session': { args: '番号*' },
    'show-user': { args: 'ユーザー*' },
    'enable-linger': { args: 'ユーザー*' },
    'disable-linger': { args: 'ユーザー*' },
    'terminate-session': { args: '番号+' },
    'terminate-user': { args: 'ユーザー+' },
  } });
  add('localectl', { cat: 'service', subs: {
    'status': {},
    'list-locales': {},
    'set-locale': { args: '設定+' },
    'list-keymaps': {},
    'set-keymap': { args: '配列' },
  } });
  add('logrotate', { cat: 'service', args: '設定ファイル:path+', opts: o('-d --debug, -f --force, -v --verbose, -s --state =v') });
  add('atq', { cat: 'service', opts: o('-q =v') });
  add('atrm', { cat: 'service', args: '予定の番号+' });
  add('chkconfig', { cat: 'service', args: 'サービス? 自動で起動するか?', opts: o('--list, --add, --del, --level =v') });
  add('runlevel', { cat: 'service' });
  add('mtr', { cat: 'net', args: '相手:host+', opts: o('-r --report, -c --report-cycles =v, -n --no-dns, -w --report-wide, -T --tcp, -P --port =v, -i --interval =v, -4, -6, -F --filename =v, -x --xml, -t --curses, --displaymode =v, -g --gtk, -l --raw, -C --csv, -j --json, -p --split, -b --show-ips, -o --order =v, -y --ipinfo =v, -z --aslookup, -s --psize =v, -B --bitpattern =v, -G --gracetime =v, -Q --tos =v, -e --mpls, -I --interface =v, -a --address =v, -f --first-ttl =v, -m --max-ttl =v, -U --max-unknown =v, -u --udp, -S --sctp, -L --localport =v, -Z --timeout =v, -M --mark =v') });
  add('arp', { cat: 'net', args: '相手:host*', opts: o('-n --numeric, -a, -d --delete, -s --set, -i --device =v, -e') });
  add('nmap', { cat: 'net', longNames: true, glued: ['-p'], args: '相手:host+', opts: o('-p =v, -sV, -sT, -sS, -sn, -Pn, -sU, -A, -O, -F, -n, -v, -T4, --open, -oN =v, -oX =v, -iL =v, --exclude =v, --excludefile =v, -sL, -sN, -sF, -sX, -sA, -sO, -sC, --script =v, --script-args =v, --script-updatedb, -R, --dns-servers =v, --top-ports =v, -r, --version-intensity =v, --version-light, --version-all, --osscan-guess --fuzzy, --osscan-limit, --max-retries =v, --host-timeout =v, --scan-delay =v, --min-rate =v, --max-rate =v, -e =v, -S =v, -g --source-port =v, --traceroute, --reason, --packet-trace, --iflist, -d, -oG =v, -oA =v, --append-output, --resume =v, -6') });
  add('ethtool', { cat: 'net', args: 'インターフェース', opts: o('-i --driver, -S --statistics, -k --show-features --show-offload, -s --change, -p --identify') });
  add('nmcli', { cat: 'net', shortSubs: ['general','monitor','networking','radio','connection','device','agent'], opts: o('-t --terse, -p --pretty, -f --fields =v'), subs: {
    'general g': { args: '操作*' },
    'networking n': { args: '状態?' },
    'radio r': { args: '設定*' },
    'connection con c': { shortSubs: ['show','up','down','add','edit','delete','reload','load','modify','clone','import','export','monitor'], opts: o('--active'), subs: {
      'show s': { args: '名前*', opts: o('--active') },
      'up': { args: '名前' },
      'down': { args: '名前' },
      'modify mod': { args: '名前 設定と値+' },
      'add': { args: '設定と値+' },
      'delete del': { args: '名前' },
      'reload': {},
      'load': { args: 'ファイル:path+' },
      'edit': { args: '名前*' },
      'clone': { args: '元の名前 新しい名前' },
      'monitor': { args: '名前*' },
      'import': { args: '設定と値+' },
      'export': { args: '名前 ファイル:path?' },
    } },
    'device dev d': { shortSubs: ['status','show','connect','reapply','modify','disconnect','delete','monitor','wifi'], subs: {
      'status s': {},
      'show': { args: 'インターフェース?' },
      'connect': { args: 'インターフェース' },
      'disconnect': { args: 'インターフェース+' },
      'reapply': { args: 'インターフェース' },
      'modify': { args: 'インターフェース 設定と値+' },
      'delete': { args: 'インターフェース+' },
      'set': { args: '設定と値+' },
      'monitor': { args: 'インターフェース*' },
      'wifi': { args: '操作*' },
    } },
    'monitor': {},
    'agent': { args: '操作' },
  } });
  add('iperf3', { cat: 'net', opts: o('-s --server, -c --client =v, -p --port =v, -t --time =v, -R --reverse, -u --udp, -P --parallel =v, -b --bitrate =v, -i --interval =v, -J --json, -f --format =v, -I --pidfile =v, -F --file =v, -A --affinity =v, -B --bind =v, --bind-dev =v, -V --verbose, --logfile =v, --forceflush, -d --debug, -D --daemon, -1 --one-off, --idle-timeout =v, --sctp, --connect-timeout =v, -n --bytes =v, -k --blockcount =v, -l --length =v, --cport =v, --bidir, -w --window =v, -M --set-mss =v, -N --no-delay, -4 --version4, -6 --version6, -S --tos =v, -Z --zerocopy, -O --omit =v, -T --title =v, -C --congestion =v, --get-server-output') });
  add('resolvectl', { cat: 'net', opts: o('--no-pager'), subs: {
    'status': { args: 'インターフェース*' },
    'query': { args: '名前:host+' },
    'flush-caches': {},
    'statistics': {},
    'dns': { args: 'インターフェース? サーバー*' },
    'domain': { args: 'インターフェース? ドメイン*' },
    'default-route': { args: 'インターフェース? 使うか?' },
    'llmnr': { args: 'インターフェース? 使うか?' },
    'mdns': { args: 'インターフェース? 使うか?' },
    'dnssec': { args: 'インターフェース? 使うか?' },
    'dnsovertls': { args: 'インターフェース? 使うか?' },
    'revert': { args: 'インターフェース' },
    'reset-statistics': {},
    'reset-server-features': {},
    'monitor': {},
  } });
  add('getent', { args: '種類 名前*', opts: o('-s --service =v') });
  add('socat', { cat: 'net', args: '接続先（1つ目） 接続先（2つ目）', opts: o('-u, -v, -d, -T =v') });
  add('ab', { cat: 'net', args: 'URL:url', opts: o('-n =v, -c =v, -t =v, -k, -H =v, -p =v, -T =v, -A =v, -C =v, -s =v, -l') });
  add('nft', { cat: 'net', args: '操作 対象*', opts: o('-f --file =v, -a --handle, -n --numeric, -c --check') });
  add('visudo', { args: 'ファイル:path?', opts: o('-c --check, -f --file =v, -s --strict') });
  add('users', { args: 'ファイル:path?' });
  add('lastlog', { opts: o('-u --user =v, -t --time =v, -b --before =v') });
  add('lastb', { num: '{v} 件まで表示する', args: 'ユーザーか端末*', opts: o('-n --limit =v, -a --hostlast, -F --fulltimes, -i --ip') });
  add('gpasswd', { args: 'グループ', opts: o('-a --add =v, -d --delete =v, -A --administrators =v, -M --members =v, -r --remove-password') });
  add('newgrp', { args: 'グループ?' });
  add('chsh', { args: 'ユーザー?', opts: o('-s --shell =v') });
  add('chroot', { style: 'posix', nest: 1, args: '場所:path 実行するコマンド:cmd', opts: o('--userspec =v, --groups =v') });
  add('sestatus', { opts: o('-v, -b') });
  add('restorecon', { args: '対象:path+', opts: o('-R -r, -v, -n, -F') });
  add('chcon', { args: (x) => (x.has('--reference', '-t', '-u') ? 'ファイル:path+' : '印 ファイル:path+'), opts: o('-t --type =v, -R --recursive, --reference =v, -v --verbose, -u --user =v') });
  add('findmnt', { args: '場所か機器:path*', opts: o('-t --types =v, -T --target =v, -l --list, -o --output =v, -n --noheadings, --verify, -J --json, -A --all, -a --ascii, -b --bytes, -D --df, -d --direction =v, -e --evaluate, -f --first-only, -i --invert, -k --kernel, -m --mtab, -s --fstab, -M --mountpoint =v, -N --task =v, -O --options =v, -S --source =v, -P --pairs, -p --poll [=v], -R --submounts, -r --raw, -u --notruncate, -U --uniq, -w --timeout =v, -v --nofsroot, -C --nocanonicalize, -c --canonicalize, -F --tab-file =v, --tree, --real, --pseudo, --output-all') });
  add('pvs', { args: '機器:path*', opts: o('-S --select =v, --nameprefixes, -a --all, -o --options =v, --units =v, --noheadings') });
  add('vgs', { args: '名前*', opts: o('-S --select =v, --nameprefixes, -a --all, -o --options =v, --units =v, --noheadings') });
  add('lvs', { args: '名前*', opts: o('-S --select =v, --nameprefixes, -a --all, -o --options =v, --units =v, --noheadings') });
  add('pvcreate', { args: '機器:path+', opts: o('-f --force, -y --yes, -t --test') });
  add('vgcreate', { args: '名前 機器:path+', opts: o('-s --physicalextentsize =v, -t --test') });
  add('vgextend', { args: '名前 機器:path+', opts: o('-t --test') });
  add('lvcreate', { args: 'ボリュームグループ', opts: o('-L --size =v, -l --extents =v, -n --name =v, -s --snapshot, -t --test, -y --yes') });
  add('lvextend', { args: '領域:path 機器:path*', opts: o('-L --size =v, -l --extents =v, -r --resizefs, -t --test') });
  add('lvremove', { args: '領域:path+', opts: o('-f --force, -y --yes, -t --test') });
  add('resize2fs', { args: '機器:path 変えたあとの大きさ?', opts: o('-p, -M, -P, -f') });
  add('xfs_growfs', { args: '場所:path', opts: o('-d, -D =v, -n') });
  add('tune2fs', { args: '機器:path', opts: o('-l, -L =v, -c =v, -i =v, -m =v, -U =v, -O =v, -o =v, -e =v, -E =v, -r =v, -C =v, -T =v, -j, -u =v, -g =v, -f') });
  add('mdadm', { args: '機器:path*', opts: o('-D --detail, -E --examine, -C --create, -a --add, -A --assemble, -S --stop, -f --fail, -r --remove, -s --scan, -l --level =v, -n --raid-devices =v, -Q --query, -Y --export, -G --grow, -R --run, -F --monitor --follow, --wait-clean, -o --readonly, -w --readwrite, --zero-superblock, -x --spare-devices =v') });
  add('smartctl', { args: '機器:path', opts: o('-a --all, -H --health, -i --info, -t --test =v, -x --xall, -A --attributes, -l --log =v, -d --device =v, -s --smart =v, -o --offlineauto =v, -S --saveauto =v') });
  add('losetup', { args: '機器やファイル:path*', opts: o('-a --all, -f --find, -d --detach =v, -P --partscan, -l --list, --show, -j --associated =v, -O --output =v, -n --noheadings, -D --detach-all, -r --read-only, -o --offset =v, --sizelimit =v, -J --json, -c --set-capacity =v') });
  add('partprobe', { args: '機器:path*', opts: o('-s --summary, -d --dry-run') });
  add('cryptsetup', { args: '操作 機器や名前:path*', opts: o('-d --key-file =v, --token-id =v, --key-description =v, -S --key-slot =v, --type =v, -c --cipher =v, -s --key-size =v, -h --hash =v, --header =v, --label =v, --readonly -r, --allow-discards, --test-passphrase, -v --verbose, -q --batch-mode') });
  add('chattr', { dashOperand: /^-[aAcCdDeijmsStTux]+$/, args: '属性 ファイル:path+', opts: o('-R, -V, -f') });
  add('lsattr', { args: '対象:path*', opts: o('-d, -R, -a') });
  add('snap', { cat: 'package', subs: {
    'find': { args: '言葉*' },
    'info': { args: '名前+' },
    'install': { args: '名前+', opts: o('--classic, --channel =v') },
    'remove': { args: '名前+', opts: o('--purge') },
    'refresh': { args: '名前*', opts: o('--list') },
    'list': { args: '名前*' },
    'revert': { args: '名前' },
    'services': { args: '名前*' },
    'connections': { args: 'アプリ?' },
    'connect': { args: '権限 相手?' },
    'disconnect': { args: '権限 相手?' },
    'enable': { args: 'アプリ' },
    'disable': { args: 'アプリ' },
    'start': { args: 'サービス+', opts: o('--enable') },
    'stop': { args: 'サービス+', opts: o('--disable') },
    'restart': { args: 'サービス+' },
    'logs': { args: 'サービス+', opts: o('-f, -n =v') },
    'get': { args: 'アプリ 項目*' },
    'set': { args: 'アプリ 項目=値+' },
    'changes': {},
    'version': {},
  } });
  add('apk', { cat: 'package', globalAnywhere: true, opts: o('--no-cache, -U --update-cache, -q --quiet, -v --verbose'), subs: {
    'add': { args: 'パッケージ+', opts: o('-t --virtual =v') },
    'del': { args: 'パッケージ+' },
    'update': {},
    'upgrade': {},
    'search': { args: '言葉*' },
    'info': { args: 'パッケージ*', opts: o('-L --contents') },
  } });
  add('pip pip3', { cat: 'package', opts: o('-V --version, -q --quiet'), subs: {
    'install': { args: 'パッケージ*', opts: o('-r --requirement =v, -U --upgrade, --user, -e --editable =v, -t --target =v, -i --index-url =v, --no-cache-dir, --break-system-packages, --dry-run, --cert =v, --compile, --no-compile, --extra-index-url =v, -f --find-links =v, --no-index, --force-reinstall, -I --ignore-installed, --no-deps, --pre, --proxy =v, --timeout =v, --root =v, --src =v, --no-clean, --log =v, --exists-action =v, -v --verbose') },
    'uninstall': { args: 'パッケージ*', opts: o('-y --yes, -r --requirement =v') },
    'list': { opts: o('-o --outdated, --format =v') },
    'freeze': {},
    'show': { args: 'パッケージ+', opts: o('-f --files') },
    'check': {},
    'download': { args: 'パッケージ*', opts: o('-d --dest =v, -r --requirement =v') },
    'config': { args: '操作 値*' },
    'cache': { args: '操作 値*' },
    'wheel': { args: 'パッケージ*', opts: o('-w --wheel-dir =v, -r --requirement =v, --no-deps') },
    'index': { args: '操作 パッケージ' },
    'hash': { args: 'ファイル:path+', opts: o('-a --algorithm =v') },
    'inspect': {},
  } });
  add('update-alternatives alternatives', { cat: 'package', style: 'long', args: '名前と設定*', opts: o('--config =v, --display =v, --list =v, --set =v, --install =v, --auto =v, --query =v, --remove =v, --remove-all =v, --slave =v, --set-selections, --skip-auto, --force, --get-selections') });
  add('flock', { style: 'posix', nest: 1, args: 'ロックのファイルか番号:path 実行するコマンド:cmd', opts: o('-n --nb --nonblock, -w --wait --timeout =v, -x -e --exclusive, -s --shared, -u --unlock, -c --command =v:script, -o --close, -E --conflict-exit-code =v, -F --no-fork, --verbose') });
  add('ts', { args: '形:datefmt?', opts: o('-i, -s, -r, -m') });
  add('sponge', { args: 'ファイル:path?', opts: o('-a') });
  add('stdbuf', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-i --input =v, -o --output =v, -e --error =v') });
  add('inotifywait', { args: '場所:path+', opts: o('-m --monitor, -r --recursive, -e --event =v, -q --quiet, -t --timeout =v, --format =v, --timefmt =v, --exclude =v, --include =v, -d --daemon, -o --outfile =v, -c --csv') });
  add('expect', { style: 'posix', args: 'スクリプト:path? 引数*', opts: o('-c =v, -f =v, -d, -i') });
  add('dialog whiptail', { args: '文や大きさや項目*', opts: o('--title =v, --backtitle =v, --msgbox, --yesno, --inputbox, --passwordbox, --menu, --checklist, --radiolist, --gauge, --textbox, --infobox, --defaultno') });
  add('autossh', { cat: 'net', style: 'posix', onlyKnown: true, args: 'sshに渡すもの*', opts: o('-M =v, -f, -V') });
  add('nsenter', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-t --target =v, -a --all, -m --mount [=v], -n --net [=v], -p --pid [=v], -u --uts [=v], -i --ipc [=v], -U --user [=v], -C --cgroup [=v], -r --root [=v], -w --wd [=v], -F --no-fork') });
  add('systemd-run', { cat: 'service', style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('--user, --scope, -u --unit =v, -p --property =v, -t --pty, -P --pipe, --wait, --on-calendar =v, --on-active =v, --on-boot =v, --on-startup =v, --on-unit-active =v, --on-unit-inactive =v, --uid =v, --gid =v, -E --setenv =v, --working-directory =v, -d --same-dir, -G --collect, -q --quiet, --description =v') });
  add('coredumpctl', { cat: 'service', opts: o('--no-pager, -r --reverse, -S --since =v, -U --until =v, -1'), subs: {
    'list': { args: '番号や名前*' },
    'info': { args: '番号や名前*' },
    'dump': { args: '番号や名前*', opts: o('-o --output =v') },
    'debug gdb': { args: '番号や名前*' },
  } });
  add('supervisorctl', { cat: 'service', opts: o('-c --configuration =v, -s --serverurl =v, -u --username =v, -p --password =v'), subs: {
    'status': { args: '名前*' },
    'start': { args: '名前+' },
    'stop': { args: '名前+' },
    'restart': { args: '名前+' },
    'reread': {},
    'update': { args: '名前*' },
    'tail': { args: '名前 種類?', opts: o('-f') },
    'reload': {},
  } });
  add('sendmail', { cat: 'net', style: 'long', args: '宛先*', opts: o('-t, -i -oi, -f =v, -F =v, -bp, -q, -v') });
  add('postqueue', { cat: 'net', opts: o('-p, -f, -j, -i =v, -s =v') });
  add('postsuper', { cat: 'net', opts: o('-d =v, -h =v, -H =v, -r =v') });
  add('getcap', { args: 'ファイル:path+', opts: o('-r, -v, -n') });
  add('setcap', { args: '権限 ファイル:path', opts: o('-r, -q, -v, -n =v') });
  add('groupmod', { args: 'グループ', opts: o('-n --new-name =v, -g --gid =v, -o --non-unique') });
  add('vipw vigr', { opts: o('-g --group, -p --passwd, -s --shadow, -q --quiet') });
  add('getfattr', { args: 'ファイル:path+', opts: o('-d --dump, -n --name =v, -m --match =v, -R --recursive, --only-values, -h --no-dereference') });
  add('setfattr', { args: 'ファイル:path+', opts: o('-n --name =v, -v --value =v, -x --remove =v, -h --no-dereference') });
  add('e2fsck', { args: 'デバイス:path', opts: o('-n, -p, -y, -f, -c, -C =v, -b =v, -v') });
  add('badblocks', { args: 'デバイス:path 最後のブロック? 最初のブロック?', opts: o('-s, -v, -n, -w, -b =v, -o =v') });
  add('sfdisk', { args: 'デバイス:path? パーティションの番号*', opts: o('-l --list, -d --dump, -J --json, -n --no-act, -f --force, -N =v, --delete, -a --append, -q --quiet, -s --show-size') });
  add('hdparm', { style: 'posix', shortOptional: ['-B','-W','-a','-A','-M','-r'], valueNextNum: ['-B','-W','-a','-A','-M','-r'], args: 'デバイス:path+', opts: o('-I, -i, -t, -T, -C, -g, -y, -Y, -B [=v], -S =v, -W [=v], -a [=v], -A [=v], -M [=v], -r [=v], -z, -f, -v, -q, --user-master =v, --security-set-pass =v, --security-unlock =v, --security-disable =v, --security-erase =v, --security-erase-enhanced =v, --security-freeze') });
  add('growpart', { args: 'ディスク:path パーティションの番号', opts: o('-N --dry-run, -v --verbose, -u --update =v') });
  add('pigz', { cat: 'archive', args: 'ファイル:path*', opts: o('-d --decompress --uncompress, -k --keep, -c --stdout --to-stdout, -p --processes =v, -f --force, -l --list, -t --test, -r --recursive, -v --verbose, -q --quiet, -1 --fast, -9 --best') });
  add('lz4', { cat: 'archive', args: '入力:path? 出力:path?', opts: o('-d --decompress --uncompress, -z --compress, -c --stdout --to-stdout, -k --keep, --rm, -f --force, -m --multiple, -r, -t --test, -v --verbose, -q --quiet, -1, -9') });
  add('unrar', { cat: 'archive', style: 'long', args: '操作 RARのファイル:path 出す場所やファイル:path*', opts: o('-p =v, -o+, -o-, -y') });
  add('ar', { cat: 'archive', style: 'tar', args: '操作 書庫:path ファイル:path*' });
  add('pr', { plus: (/** @type {string} */ v) => { const m = /^(\d+):(\d+)$/.exec(v); return m ? `${m[1]} ページ目から ${m[2]} ページ目までを表示する` : '{v} ページ目から表示する'; }, num: '{v} 段に並べて表示する', shortOptional: ['-n'], args: 'ファイル:path*', opts: o('-l --length =v, -h --header =v, -n --number-lines [=v], -d --double-space, -t --omit-header, -T --omit-pagination, --pages =v, -w --width =v, -m --merge, -a --across, -o --indent =v, -r --no-file-warnings') });
  add('tsort', { args: 'ファイル:path?' });
  add('ptx', { args: 'ファイル:path*', opts: o('-f --ignore-case, -w --width =v, -i --ignore-file =v, -o --only-file =v, -r --references, -A --auto-reference') });
  add('look', { args: '始まりの文字 ファイル:path?', opts: o('-f --ignore-case, -d --alphanum, -t --terminate =v, -a --alternative') });
  add('col', { opts: o('-b --no-backspaces, -x --spaces, -f --fine, -h --tabs') });
  add('colrm', { args: '始まりの位置:num? 終わりの位置:num?' });
  add('sum', { args: 'ファイル:path*', opts: o('-r, -s --sysv') });
  add('base32', { args: 'ファイル:path?', opts: o('-d --decode, -w --wrap =v, -i --ignore-garbage') });
  add('basenc', { args: 'ファイル:path?', opts: o('--base64, --base64url, --base32, --base32hex, --base16, --base2msbf, --base2lsbf, --z85, -d --decode, -w --wrap =v, -i --ignore-garbage') });
  add('ed red', { args: 'ファイル:path?', opts: o('-s --quiet --silent, -p --prompt =v, -E --extended-regexp, -G --traditional, -l --loose-exit-status, -r --restricted, -v --verbose') });
  add('m4', { args: 'ファイル:path*', opts: o('-D --define =v, -U --undefine =v, -I --include =v, -P --prefix-builtins, -s --synclines, -E --fatal-warnings') });
  add('uuencode', { args: 'ファイル:path? 元に戻すときの名前', opts: o('-m --base64, -e --encode-file-name') });
  add('uudecode', { args: 'ファイル:path*', opts: o('-o --output-file =v, -c --ignore-chmod') });
  add('zegrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('zfgrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('bzgrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('bzegrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('bzfgrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('xzgrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('xzegrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('xzfgrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('zstdgrep', { args: (/** @type {any} */ x) => (x.has('-e', '-f') ? 'ファイル:path*' : 'パターン:pattern ファイル:path*'), opts: o('-i, -n, -v, -c, -l, -E, -F, -h, -H, -o, -w, -q, -e =v, -A =v, -B =v, -C =v') });
  add('bzless bzmore', { args: 'ファイル:path+' });
  add('xzless xzmore', { args: 'ファイル:path+' });
  add('zstdless', { args: 'ファイル:path+' });
  add('bzdiff', { args: 'ファイル:path 比べるファイル:path?', opts: o('-u, -i, -w, -q') });
  add('xzdiff', { args: 'ファイル:path 比べるファイル:path?', opts: o('-u, -i, -w, -q') });
  add('zcmp', { args: 'ファイル:path 比べるファイル:path?', opts: o('-s, -l') });
  add('zstdcat', { args: 'ファイル:path*' });
  add('unzstd', { cat: 'archive', args: 'ファイル:path*', opts: o('-o =v, -f --force, -c --stdout, -k --keep, --rm, -q --quiet') });
  add('compress', { cat: 'archive', args: 'ファイル:path*', opts: o('-d, -c, -f, -r, -v, -b =v') });
  add('uncompress', { cat: 'archive', args: 'ファイル:path*', opts: o('-c, -f, -v, -k') });
  add('lzma', { cat: 'archive', args: 'ファイル:path*', opts: o('-d --decompress --uncompress, -k --keep, -c --stdout --to-stdout, -f --force, -v --verbose') });
  add('unlzma', { cat: 'archive', args: 'ファイル:path*', opts: o('-k --keep, -c --stdout --to-stdout, -f --force, -v --verbose') });
  add('lzcat', { args: 'ファイル:path*' });
  add('zipinfo', { cat: 'archive', args: 'ファイル:path 一覧に出すもの*', opts: o('-1, -2, -s, -x =v:patterns, -T, -z, -M, -l, -m, -v, -h, -t') });
  add('zipgrep', { cat: 'archive', args: 'パターン:pattern ファイル:path 対象*', opts: o('-i, -n, -v, -l, -c, -w, -h, -x') });
  add('pax', { cat: 'archive', args: 'ファイル:path*', opts: o('-w, -r, -f =v, -v, -z, -x =v, -a, -d, -k, -s =v, -t') });
  add('vdir', { args: '場所:path*', opts: o('-a --all, -h --human-readable, -t, -S, -r --reverse, -R --recursive, -d --directory') });
  add('dircolors', { args: 'ファイル:path?', opts: o('-b --sh --bourne-shell, -c --csh --c-shell, -p --print-database, --print-ls-colors') });
  add('link', { args: 'ファイル:path 新しい名前:path' });
  add('unlink', { args: 'ファイル:path' });
  add('mknod', { args: '名前:path ファイルの種類 機器の番号*', opts: o('-m --mode =v, -Z --context [=v]') });
  add('pathchk', { args: '名前:path+', opts: o('-p, -P, --portability') });
  add('mountpoint', { args: '場所:path', opts: o('-q --quiet, -d --fs-devno, -x --devno, --nofollow') });
  add('namei', { args: '場所:path+', opts: o('-l --long, -m --modes, -o --owners, -n --nosymlinks, -x --mountpoints, -v --vertical') });
  add('hardlink', { args: '場所:path+', opts: o('-n --dry-run, -v --verbose, -c --content, -t --ignore-time, -p --ignore-mode, -o --ignore-owner, -f --respect-name, -s --minimum-size =v, -x --exclude =v') });
  add('wall', { args: '文*', opts: o('-n --nobanner, -t --timeout =v, -g --group =v') });
  add('write', { args: 'ユーザー 端末?' });
  add('mesg', { args: 'yかn?', opts: o('-v --verbose') });
  add('talk', { args: 'ユーザー 端末?' });
  add('pinky', { args: 'ユーザー*', opts: o('-l, -s, -q') });
  add('tabs', { num: 'タブの幅を {v} 文字にする', args: 'タブの幅や位置?', opts: o('-T =v') });
  add('scriptreplay', { args: '時刻の記録:path? 画面の記録:path? 再生する速さの倍率?', opts: o('-t --timing =v, -s --typescript =v, -d --divisor =v, -m --maxdelay =v') });
  add('hwclock', { cat: 'service', opts: o('-r --show, -s --hctosys, -w --systohc, --set, --date =v, -u --utc, -l --localtime, --adjust, --test, -v --verbose, -f --rtc =v') });
  add('ncal', { args: '月か年*', opts: o('-3, -w, -M, -S, -b, -y, -j, -A =v, -B =v, -m =v, -h') });
  add('tzselect', { cat: 'service', opts: o('-n =v, -c =v') });
  add('zdump', { cat: 'service', args: 'タイムゾーン+', opts: o('-v, -V, -c =v, -i') });
  add('ntpdate', { cat: 'service', args: 'サーバー:host+', opts: o('-q, -u, -b, -B, -d, -s, -v, -t =v') });
  add('ntpq', { cat: 'service', args: 'サーバー:host*', opts: o('-p --peers, -n --numeric, -c --command =v, -4 --ipv4, -6 --ipv6') });
  add('ntpd', { cat: 'service', args: 'サーバー:host*', opts: o('-g, -q, -n, -c =v, -p =v, -u =v, -x') });
  add('chronyd', { cat: 'service', args: '設定*', opts: o('-f =v, -q, -Q, -d, -n, -s, -v --version, -u =v, -4, -6') });
  add('chronyc', { cat: 'service', style: 'posix', args: '命令? 引数*', opts: o('-n, -a, -c, -h =v, -m, -p =v') });
  add('adduser', { args: (x) => (x.has('--group') && !x.has('--system') ? 'グループ' : 'ユーザー グループ?'), opts: o('--disabled-password, --system, --ingroup =v, --group, --home =v, --no-create-home, --shell =v, --uid =v, --gid =v, --gecos =v, --comment =v, --disabled-login, --quiet') });
  add('deluser', { args: (x) => (x.has('--group') ? 'グループ' : 'ユーザー グループ?'), opts: o('--remove-home, --remove-all-files, --backup, --backup-to =v, --system, --group, --quiet') });
  add('addgroup', { args: 'グループ', opts: o('--system, --gid =v, --quiet') });
  add('delgroup', { args: 'グループ', opts: o('--only-if-empty, --system, --quiet') });
  add('chpasswd', { opts: o('-e --encrypted, -c --crypt-method =v, -m --md5, -s --sha-rounds =v, -R --root =v') });
  add('newusers', { args: 'ファイル:path?', opts: o('-r --system, --badname') });
  add('chfn', { args: 'ユーザー?', opts: o('-f --full-name =v, -r --room =v, -w --work-phone =v, -h --home-phone =v, -o --other =v') });
  add('pwck', { args: 'ファイル:path*', opts: o('-r --read-only, -s --sort, -q --quiet') });
  add('grpck', { args: 'ファイル:path*', opts: o('-r --read-only, -s --sort, -S --silence-warnings') });
  add('pwconv', {});
  add('pwunconv', {});
  add('grpconv', {});
  add('grpunconv', {});
  add('faillog', { opts: o('-u --user =v, -a --all, -r --reset, -m --maximum =v, -l --lock-secs =v, -t --time =v') });
  add('faillock', { opts: o('--user =v, --reset, --dir =v') });
  add('login', { args: 'ユーザー? 環境変数*', opts: o('-f =v, -h =v, -p') });
  add('nologin', {});
  add('sg', { dashIs: '-', args: 'グループ コマンド:script?', opts: o('-c =v:script, -') });
  add('sudoedit', { args: 'ファイル:path+', opts: o('-u --user =v, -g --group =v, -n --non-interactive') });
  add('runuser', { dashIs: '-l', nest: (x) => (x.has('-u') ? 0 : undefined), args: (x) => (x.has('-u') ? '実行するコマンド:cmd' : 'ユーザー? 引数*'), opts: o('-l --login, -u --user =v, -c --command =v:script, -s --shell =v, -g --group =v, -G --supp-group =v, -m -p --preserve-environment, -f --fast') });
  add('pkexec', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('--user =v, --disable-internal-agent, --keep-cwd') });
  add('doas', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-u =v, -s, -n, -C =v, -L') });
  add('mkpasswd', { shortOptional: [], args: 'パスワード? 混ぜる文字?', opts: o('-m --method =v, -s --stdin, -S --salt =v, -R --rounds =v, -5') });
  add('batch', { cat: 'service' });
  add('anacron', { cat: 'service', args: '作業*', opts: o('-f, -n, -T, -d, -s, -u, -t =v, -S =v, -q') });
  add('chrt', { style: 'posix', nest: (x) => (x.has('-m', '-p') ? undefined : 1), args: (x) => (x.has('-m') ? '' : x.has('-p') ? (x.count > 1 ? 'リアルタイムの優先度 プロセスの番号' : 'プロセスの番号') : 'リアルタイムの優先度 実行するコマンド:cmd'), opts: o('-p --pid, -f --fifo, -r --rr, -o --other, -b --batch, -i --idle, -m --max, -a --all-tasks') });
  add('prlimit', { style: 'posix', args: 'コマンド*', opts: o('-p --pid =v, -n --nofile [=v], -u --nproc [=v], -c --core [=v], -l --memlock [=v], -s --stack [=v], -v --as [=v], -f --fsize [=v], -t --cpu [=v], -o --output =v, --noheadings') });
  add('lsns', { args: '名前空間の番号?', opts: o('-t --type =v, -p --task =v, -l --list, -J --json, -n --noheadings, -o --output =v, -r --raw') });
  add('unshare', { style: 'posix', nest: 0, shortOptional: [], args: '実行するコマンド:cmd', opts: o('-m --mount [=v], -n --net [=v], -p --pid [=v], -f --fork, -r --map-root-user, -U --user [=v], -u --uts [=v], -i --ipc [=v], -C --cgroup [=v], --mount-proc [=v], --kill-child [=v]') });
  add('ipcrm', { shortOptional: ['-a'], args: '種類? 番号*', opts: o('-m --shmem-id =v, -s --semaphore-id =v, -q --queue-id =v, -M --shmem-key =v, -S --semaphore-key =v, -Q --queue-key =v, -a --all [=v]') });
  add('lsipc', { opts: o('-m --shmems, -q --queues, -s --semaphores, -i --id =v, -g --global, -J --json') });
  add('lsmem', { opts: o('-a --all, -b --bytes, -J --json, -o --output =v, --summary [=v]') });
  add('lslogins', { args: 'ユーザー?', opts: o('-u --user-accs, -s --system-accs, -L --last, -p --pwd, -G --supp-groups, -a --acc-expiration, -f --failed, -l --logins =v, -g --groups =v, -o --output =v') });
  add('slabtop', { opts: o('-o --once, -d --delay =v, -s --sort =v') });
  add('tload', { args: '端末?', opts: o('-d --delay =v, -s --scale =v') });
  add('pidwait', { args: 'パターン:pattern', opts: o('-f --full, -e --echo, -u --euid =v, -x --exact, -n --newest, -o --oldest') });
  add('insmod', { args: 'ファイル:path 設定*' });
  add('rmmod', { args: 'モジュール+', opts: o('-f --force, -v --verbose, -s --syslog') });
  add('modinfo', { args: 'モジュール+', opts: o('-F --field =v, -p --parameters, -n --filename, -d --description, -a --author, -l --license, -k =v') });
  add('depmod', { args: '版? ファイル:path*', opts: o('-a --all, -A --quick, -n --dry-run --show, -b --basedir =v, -e --errsyms, -F --filesyms =v, -v --verbose') });
  add('udevadm', { opts: o('-d --debug, --version'), subs: {
    'info': { args: '機器:path*', opts: o('-q --query =v, -n --name =v, -p --path =v, -a --attribute-walk, -r --root, -x --export, -e --export-db') },
    'monitor': { opts: o('-k --kernel, -u --udev, -p --property, -s --subsystem-match =v') },
    'control': { opts: o('-R --reload, -l --log-level =v, -s --stop-exec-queue, -S --start-exec-queue, -e --exit') },
    'trigger': { args: '機器:path*', opts: o('-s --subsystem-match =v, -c --action =v, -n --dry-run, -v --verbose') },
    'settle': { opts: o('-t --timeout =v, -E --exit-if-exists =v') },
    'test': { args: '場所:path', opts: o('-a --action =v') },
  } });
  add('lshw', { style: 'long', opts: o('-short, -class -C =v, -businfo, -html, -xml, -json, -sanitize, -numeric, -quiet') });
  add('lsscsi', { opts: o('-s --size, -g --generic, -t --transport, -l --long, -H --hosts, -v --verbose') });
  add('init telinit', { cat: 'service', args: 'ランレベル' });
  add('systemd-cat', { cat: 'service', style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-t --identifier =v, -p --priority =v, --stderr-priority =v, --level-prefix =v') });
  add('systemd-inhibit', { cat: 'service', style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('--what =v, --who =v, --why =v, --mode =v, --list') });
  add('networkctl', { cat: 'net', opts: o('-a --all, --no-pager, -s --stats'), subs: {
    'list': { args: 'インターフェース*' },
    'status': { args: 'インターフェース*' },
    'up': { args: 'インターフェース+' },
    'down': { args: 'インターフェース+' },
    'renew': { args: 'インターフェース+' },
    'reload': {},
    'reconfigure': { args: 'インターフェース+' },
    'delete': { args: 'インターフェース+' },
    'lldp': { args: 'インターフェース*' },
  } });
  add('mkinitramfs', { args: '版?', opts: o('-o =v, -c =v, -d =v, -k, -v') });
  add('dracut', { args: 'ファイル:path? 版?', opts: o('-f --force, --kver =v, --regenerate-all, -H --hostonly, -N --no-hostonly, -a --add =v, --add-drivers =v, -v --verbose, -q --quiet') });
  add('ldconfig', { cat: 'package', args: '場所:path*', opts: o('-p --print-cache, -v --verbose, -n, -f =v, -C =v, -N, -X, -r =v') });
  add('localedef', { cat: 'service', args: '名前', opts: o('-i --inputfile =v, -f --charmap =v, -c --force, --list-archive, --delete-from-archive, --no-archive, --quiet') });
  add('help', { args: 'コマンド*', opts: o('-d, -m, -s') });
  add('enable', { args: 'コマンド*', opts: o('-n, -a, -p, -s, -f =v, -d') });
  add('fc', { num: '{v} 個前のコマンドに対して行う', args: '始まり? 終わり?', opts: o('-l, -s, -e =v, -n, -r') });
  add('caller', { args: 'いくつ前の呼び出しか:num?' });
  add('times', {});
  add('suspend', { opts: o('-f') });
  add('bind', { args: 'ルール*', opts: o('-p, -P, -l, -v, -V, -s, -S, -x =v, -f =v, -q =v, -u =v, -r =v, -m =v') });
  add('compopt', { args: 'コマンド*', opts: o('-o =v, +o =v, -D, -E, -I') });
  add('runcon', { style: 'posix', nest: (x) => (x.has('-t', '-u', '-r', '-l', '-c') ? 0 : 1), args: (x) => (x.has('-t', '-u', '-r', '-l', '-c') ? '実行するコマンド:cmd' : 'ラベル 実行するコマンド:cmd'), opts: o('-t --type =v, -u --user =v, -r --role =v, -l --range =v, -c --compute') });
  add('hostid', {});
  add('lpr', { cat: 'service', args: 'ファイル:path*', opts: o('-P =v, -# =v, -o =v, -T =v, -r, -l, -q, -H =v') });
  add('lpq', { cat: 'service', args: '更新の間隔?', opts: o('-P =v, -a, -l, -h =v') });
  add('lprm', { cat: 'service', args: '印刷待ちの番号*', opts: o('-P =v, -h =v') });
  add('lpc', { cat: 'service', args: '命令? プリンター*' });
  add('lp', { cat: 'service', args: 'ファイル:path*', opts: o('-d =v, -n =v, -o =v, -P =v, -t =v, -q =v, -i =v, -H =v, -s') });
  add('lpstat', { cat: 'service', valueNext: ['-p','-a','-o','-v'], args: 'プリンター*', opts: o('-t, -p [=v], -d, -a [=v], -o [=v], -v [=v], -r, -s, -e, -l, -W =v') });
  add('cancel', { cat: 'service', args: '番号かプリンター*', opts: o('-a, -u =v, -x') });
  add('cupsenable', { cat: 'service', args: 'プリンター+', opts: o('--release') });
  add('cupsdisable', { cat: 'service', args: 'プリンター+', opts: o('-c, -r =v, --hold') });
  add('cupsaccept', { cat: 'service', args: 'プリンター+' });
  add('cupsreject', { cat: 'service', args: 'プリンター+', opts: o('-r =v') });
  add('lpadmin', { cat: 'service', opts: o('-p =v, -E, -v =v, -m =v, -x =v, -d =v, -o =v, -D =v, -L =v, -P =v, -c =v, -r =v, -u =v') });
  add('lpinfo', { cat: 'service', opts: o('-v, -m, -l') });
  add('lpoptions', { cat: 'service', opts: o('-p =v, -l, -o =v, -d =v, -r =v, -x =v') });
  add('mailq', { cat: 'net' });
  add('newaliases', { cat: 'net' });
  add('postfix', { cat: 'net', style: 'posix', args: '操作 引数*', opts: o('-c =v, -v, -D') });
  add('postconf', { cat: 'net', args: '設定*', opts: o('-n, -e, -d, -h, -m, -M, -c =v') });
  add('postmap', { cat: 'net', args: 'ファイル+', opts: o('-q =v, -d =v, -s, -f, -r, -v') });
  add('exim exim4', { cat: 'net', style: 'long', args: '宛先*', opts: o('-bp, -bpc, -qff, -bt, -Mrm, -M, -Mvh, -Mvb, -bV, -bd') });
  add('quota', { args: '名前*', opts: o('-u --user, -g --group, -s --human-readable [=v], -v --verbose, -q --quiet') });
  add('edquota', { args: '名前*', opts: o('-u --user, -g --group, -t --edit-period, -p --prototype =v, -T --edit-times, -f --filesystem =v') });
  add('setquota', { args: '名前や上限*', opts: o('-u --user, -g --group, -a --all, -t --edit-period, -p --prototype =v, -b --batch') });
  add('repquota', { args: '場所:path*', opts: o('-a --all, -s --human-readable [=v], -g --group, -u --user, -v --verbose, -n --no-names') });
  add('quotaon', { args: '場所:path*', opts: o('-a --all, -u --user, -g --group, -v --verbose, -p --print-state, -f --off') });
  add('quotaoff', { args: '場所:path*', opts: o('-a --all, -u --user, -g --group, -v --verbose, -p --print-state') });
  add('quotacheck', { args: '場所:path*', opts: o('-c --create-files, -u --user, -g --group, -a --all, -v --verbose, -m --no-remount, -M --try-remount, -f --force') });
  add('mke2fs mkfs.ext2', { args: 'デバイス:path ファイルシステムの大きさ?', opts: o('-t =v, -L =v, -j, -n, -b =v, -F, -m =v, -c, -O =v, -U =v, -q') });
  add('mkfs.vfat mkfs.fat mkfs.msdos', { args: 'デバイス:path ファイルシステムの大きさ?', opts: o('-F =v, -n =v, -c, -I, -s =v, -S =v, -i =v, -v') });
  add('mkfs.btrfs', { args: 'デバイス:path+', opts: o('-L --label =v, -f --force, -d --data =v, -m --metadata =v, -q --quiet') });
  add('btrfs', { subs: {
    'filesystem fi': { subs: {
      'show': { args: '場所:path?' },
      'df': { args: '場所:path', opts: o('-h') },
      'usage': { args: '場所:path', opts: o('-h') },
      'resize': { args: '大きさ 場所:path' },
      'defragment defrag': { shortOptional: ['-c'], args: '場所:path+', opts: o('-r, -v, -c [=v]') },
    } },
    'subvolume sub': { subs: {
      'list': { args: '場所:path', opts: o('-s') },
      'create': { args: '場所:path+' },
      'delete del': { args: '場所:path+' },
      'snapshot snap': { args: '元の場所:path 作る場所:path', opts: o('-r') },
      'show': { args: '場所:path' },
    } },
    'scrub': { subs: {
      'start': { args: '場所:path', opts: o('-B') },
      'status': { args: '場所:path' },
      'cancel': { args: '場所:path' },
    } },
    'balance': { subs: {
      'start': { onlyKnown: false, args: '場所:path' },
      'status': { args: '場所:path' },
      'cancel': { args: '場所:path' },
    } },
    'device': { subs: {
      'add': { args: 'デバイス:path+' },
      'remove delete': { args: 'デバイス:path+' },
      'scan': { args: 'デバイス:path*' },
      'stats': { args: '場所:path' },
    } },
    'check': { args: 'デバイス:path', opts: o('--repair, --readonly') },
  } });
  add('dumpe2fs', { args: 'デバイス:path', opts: o('-h, -b, -x') });
  add('debugfs', { args: 'デバイス:path?', opts: o('-w, -R =v, -f =v, -c') });
  add('e2label', { args: 'デバイス:path ラベル?' });
  add('filefrag', { args: 'ファイル:path+', opts: o('-v, -e') });
  add('xfs_repair', { args: 'デバイス:path', opts: o('-n, -L, -v, -l =v, -m =v, -f') });
  add('xfs_info', { args: '場所:path' });
  add('xfs_admin', { args: 'デバイス:path', opts: o('-l, -u, -L =v, -U =v') });
  add('xfs_db', { args: 'デバイス:path', opts: o('-r, -c =v, -x, -f') });
  add('xfs_fsr', { args: '場所:path*', opts: o('-v, -t =v, -p =v') });
  add('xfs_metadump', { args: 'デバイス:path ファイル:path', opts: o('-g, -o, -e') });
  add('xfs_freeze', { args: '場所:path', opts: o('-f, -u') });
  add('fstrim', { args: '場所:path?', opts: o('-a --all, -v --verbose, -n --dry-run, -A --fstab, -m --minimum =v, --quiet-unsupported') });
  add('blockdev', { style: 'long', args: 'デバイス:path+', opts: o('--getsize64, --getro, --setro, --setrw, --report, --rereadpt, --getss, --getpbsz, --getbsz, --getsz, --getra, --setra =v, --flushbufs') });
  add('blkdiscard', { args: 'デバイス:path', opts: o('-f --force, -s --secure, -z --zeroout, -o --offset =v, -l --length =v, -v --verbose') });
  add('findfs', { args: 'LABEL=かUUID=の値' });
  add('swaplabel', { args: 'デバイス:path', opts: o('-L --label =v, -U --uuid =v') });
  add('zramctl', { args: 'デバイス:path*', opts: o('-f --find, -s --size =v, -a --algorithm =v, -r --reset, -t --streams =v, -n --noheadings, -o --output =v') });
  add('cfdisk', { args: 'デバイス:path?', opts: o('-r --read-only, -z --zero') });
  add('gdisk', { args: 'デバイス:path', opts: o('-l') });
  add('sgdisk', { args: 'デバイス:path', opts: o('-p --print, -n --new =v, -d --delete =v, -t --typecode =v, -c --change-name =v, -Z --zap-all, -z --zap, -o --clear, -i --info =v, -v --verify, -b --backup =v, -l --load-backup =v, -R --replicate =v, -G --randomize-guids, -N --largest-new =v') });
  add('eject', { args: '機器:path?', opts: o('-t --trayclose, -v --verbose, -n --noop, -i --manualeject =v') });
  add('genisoimage mkisofs', { cat: 'archive', style: 'long', args: '元の場所:path+', opts: o('-o =v, -V =v, -J, -r, -R, -b =v, -c =v, -no-emul-boot, -boot-load-size =v, -boot-info-table, -quiet') });
  add('pvdisplay', { args: '名前*', opts: o('-c --colon, -C --columns, --units =v, -v --verbose, -m --maps, -s --short') });
  add('vgdisplay', { args: '名前*', opts: o('-c --colon, -C --columns, --units =v, -v --verbose, -s --short') });
  add('lvdisplay', { args: '名前*', opts: o('-c --colon, -C --columns, --units =v, -v --verbose, -m --maps') });
  add('pvscan', { args: '名前*', opts: o('--cache, -s --short, -u --uuid, -v --verbose') });
  add('vgscan', { args: '名前*', opts: o('--mknodes, -v --verbose') });
  add('lvscan', { args: '名前*', opts: o('-v --verbose') });
  add('lvreduce', { args: '領域:path', opts: o('-L --size =v, -l --extents =v, -r --resizefs, -f --force, -y --yes, -t --test, -v --verbose') });
  add('lvresize', { args: '領域:path ディスク:path*', opts: o('-L --size =v, -l --extents =v, -r --resizefs, -f --force, -y --yes, -t --test, -v --verbose') });
  add('lvrename', { args: '名前+', opts: o('-t --test, -v --verbose') });
  add('vgrename', { args: '名前 新しい名前', opts: o('-t --test, -v --verbose') });
  add('lvchange', { args: '領域:path+', opts: o('-a --activate =v, -p --permission =v, --refresh, -y --yes, -t --test, -v --verbose') });
  add('vgchange', { args: 'ボリュームグループ*', opts: o('-a --activate =v, --refresh, -u --uuid, -y --yes, -t --test, -v --verbose') });
  add('vgreduce', { args: 'ボリュームグループ ディスク:path*', opts: o('-a --all, --removemissing, -f --force, -y --yes, -t --test, -v --verbose') });
  add('vgremove', { args: 'ボリュームグループ+', opts: o('-f --force, -y --yes, -t --test, -v --verbose') });
  add('pvremove', { args: 'ディスク:path+', opts: o('-f --force, -y --yes, -t --test, -v --verbose') });
  add('pvresize', { args: 'ディスク:path+', opts: o('--setphysicalvolumesize =v, -y --yes, -t --test, -v --verbose') });
  add('pvmove', { args: 'ディスク:path? 移す先:path*', opts: o('-n --name =v, -b --background, -i --interval =v, --abort, -t --test, -v --verbose') });
  add('dmsetup', { style: 'posix', args: '操作 名前*' });
  add('exportfs', { cat: 'net', args: '相手と場所*', opts: o('-a, -r, -v, -u, -s, -o =v, -i, -f') });
  add('showmount', { cat: 'net', args: 'サーバー:host?', opts: o('-e --exports, -a --all, -d --directories, --no-headers') });
  add('rpcinfo', { cat: 'net', args: '相手:host? プログラムや版の番号*', opts: o('-p, -s, -t, -u') });
  add('mount.nfs mount.nfs4', { cat: 'net', args: '相手と場所 場所:path', opts: o('-o =v, -r, -v, -w, -f, -n, -s') });
  add('mount.cifs', { cat: 'net', args: '共有 場所:path', opts: o('-o =v, -r, -v --verbose') });
  add('smbclient', { cat: 'net', args: '共有? パスワード?', opts: o('-L --list =v, -U --user =v, -N --no-pass, -c --command =v, -p --port =v, -W --workgroup =v, -I --ip-address =v, -D --directory =v, -m --max-protocol =v') });
  add('smbpasswd', { args: 'ユーザー?', opts: o('-a, -x, -d, -e, -n, -s, -r =v, -U =v') });
  add('testparm', { cat: 'net', args: 'ファイル:path?', opts: o('-s --suppress-prompt, -v --verbose, --parameter-name =v') });
  add('aptitude', { cat: 'package', opts: o('-y --assume-yes, -s --simulate, -q --quiet'), subs: {
    'install': { args: 'パッケージ+', opts: o('-y --assume-yes, -s --simulate, -q --quiet') },
    'remove': { args: 'パッケージ+', opts: o('-y --assume-yes, -s --simulate, -q --quiet') },
    'purge': { args: 'パッケージ+', opts: o('-y --assume-yes, -s --simulate, -q --quiet') },
    'update': {},
    'safe-upgrade': { args: 'パッケージ*', opts: o('-y --assume-yes, -s --simulate, -q --quiet') },
    'full-upgrade': { args: 'パッケージ*', opts: o('-y --assume-yes, -s --simulate, -q --quiet') },
    'search': { args: 'パターン+', opts: o('-y --assume-yes, -s --simulate, -q --quiet') },
    'show': { args: 'パッケージ+', opts: o('-y --assume-yes, -s --simulate, -q --quiet') },
    'why': { args: 'パッケージ+', opts: o('-y --assume-yes, -s --simulate, -q --quiet') },
    'clean': {},
    'autoclean': {},
    'hold': { args: 'パッケージ+' },
    'unhold': { args: 'パッケージ+' },
  } });
  add('debsums', { cat: 'package', args: 'パッケージ*', opts: o('-c --changed, -s --silent, -a --all, -e --config, -l --list-missing') });
  add('rpm2cpio', { cat: 'package', args: 'ファイル:path?' });
  add('yumdownloader', { cat: 'package', args: 'パッケージ+', opts: o('--resolve, --destdir =v, --source, --url --urls') });
  add('repoquery', { cat: 'package', args: 'パッケージ*', opts: o('-i --info, -l --list, -f --file =v, --whatprovides =v, --whatrequires =v, --requires, --provides, --installed') });
  add('zypper', { cat: 'package', fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
      const bad = info.sub && info.items.find((/** @type {any} */ i) => i.type === 'unknown' && /^(?:-y|--no-confirm)$/.test(i.name));
      // 操作の前には、どの操作でも書けない
      const sub = bad && info.items.find((/** @type {any} */ i) => i.type === 'sub');
      if (sub && bad.start < sub.start) return `${C('zypper')} の操作の前に ${C(bad.name)} は書けないので、エラーになり、何もしない（質問をせずに進めるときは、${C(`zypper -n ${info.sub.name}`)} と書く）`;
      return bad ? `${C(`zypper ${info.sub.name}`)} に ${C(bad.name)} は書けないので、エラーになり、何もしない${/^(?:refresh|addrepo|removerepo|clean)$/.test(info.sub.name) ? `（質問をせずに進めるときは、${C(`zypper -n ${info.sub.name}`)} と書く）` : ''}` : '';
    }, opts: o('-n --non-interactive, -q --quiet, -v --verbose'), subs: {
    'install in': { args: 'パッケージ+', opts: o('-y --no-confirm, -D --dry-run, -f --force, -l --auto-agree-with-licenses') },
    'remove rm': { args: 'パッケージ+', opts: o('-y --no-confirm, -u --clean-deps, -D --dry-run') },
    'update up': { args: 'パッケージ*', opts: o('-y --no-confirm, -D --dry-run') },
    'dist-upgrade dup': { opts: o('-y --no-confirm, -D --dry-run') },
    'refresh ref': { args: '場所*', opts: o('-f --force') },
    'search se': { args: '言葉*', opts: o('-i --installed-only, -s --details') },
    'info if': { args: 'パッケージ+' },
    'repos lr': { args: '場所*', opts: o('-d --details, -u --uri') },
    'addrepo ar': { args: 'URL:url 名前?', opts: o('-f --refresh') },
    'removerepo rr': { args: '場所+' },
    'list-updates lu': {},
    'patch': { opts: o('-y --no-confirm, -D --dry-run') },
    'clean cc': { args: '場所*', opts: o('-a --all') },
    'what-provides wp': { args: '名前+' },
    'packages pa': { args: '場所*' },
    'ps': {},
  } });
  add('rpmbuild', { cat: 'package', style: 'long', args: 'ファイル:path+', opts: o('-ba, -bb, -bs, -bp, -bc, -bi, --rebuild, --clean, --nodeps, --define =v, --target =v') });
  add('pacman', { cat: 'package', args: 'パッケージ*', opts: o('-S --sync, -R --remove, -Q --query, -U --upgrade, -F --files, -y --refresh, -u --sysupgrade, -s --search --recursive, -i --info, -l --list, -o --owns, -c --clean --cascade, -n --nosave, -d --deps --nodeps, -e --explicit, -t --unrequired, -m --foreign, -q --quiet, -p --print, --noconfirm, -v --verbose') });
  add('ifup', { cat: 'net', args: 'インターフェース*', opts: o('-a --all, -v --verbose, --force, -n --no-act, -i --interfaces =v') });
  add('ifdown', { cat: 'net', args: 'インターフェース*', opts: o('-a --all, -v --verbose, --force, -n --no-act, -i --interfaces =v') });
  add('ping6', { cat: 'net', args: '相手:host', opts: o('-c =v, -i =v, -I =v, -W =v, -n, -q, -s =v') });
  add('traceroute6', { cat: 'net', args: '相手:host パケットの大きさ（バイト）?', opts: o('-n, -m =v, -I, -w =v, -q =v') });
  add('tracepath6', { cat: 'net', args: '相手:host', opts: o('-n, -m =v, -b') });
  add('arping', { cat: 'net', args: '相手:host', opts: o('-c =v, -I =v, -w =v, -D, -q') });
  add('fping', { cat: 'net', args: '相手:host*', opts: o('-a --alive, -u --unreach, -g --generate, -c --count =v, -q --quiet, -s --stats, -e --elapsed, -f --file =v, -t --timeout =v, -r --retry =v, -n --name, -A --addr') });
  add('nmtui', { cat: 'net', args: '画面? 名前?' });
  add('tc', { cat: 'net', eqOnly: true, style: 'posix', longNames: true, args: '対象 操作 設定*', opts: o('-c -color [=v], -s -stats -statistics, -d -details, -p -pretty, -j -json, -n -net -netns =v, -b -batch =v, -force') });
  add('bridge', { cat: 'net', eqOnly: true, style: 'posix', longNames: true, args: '対象 操作 設定*', opts: o('-s -stats -statistics, -d -details, -c -color [=v], -j -json, -n -net -netns =v, -o -oneline, -t -timestamp, -b -batch =v, -force') });
  add('brctl', { cat: 'net', args: '操作 名前*' });
  add('nstat', { cat: 'net', args: 'パターン*', opts: o('-a --ignore, -z --zeros, -n --nooutput, -r --reset, -s --noupdate, -j --json') });
  add('nsupdate', { cat: 'net', args: 'ファイル:path?', opts: o('-k =v, -v, -y =v, -d, -l, -g') });
  add('rndc', { cat: 'net', style: 'posix', args: '命令 引数*', opts: o('-s =v, -c =v, -k =v, -p =v') });
  add('iftop', { cat: 'net', opts: o('-i =v, -n, -P, -N, -B, -f =v, -F =v, -t, -s =v') });
  add('tshark', { cat: 'net', args: '条件*', opts: o('-i =v, -r =v, -w =v, -f =v, -Y =v, -c =v, -n, -V, -T =v, -e =v, -a =v, -D, -q, -z =v') });
  add('certbot', { cat: 'net', opts: o('-d --domain --domains =v, --nginx, --apache, --webroot, --standalone, -w --webroot-path =v, -n --non-interactive, --dry-run, -m --email =v, --agree-tos, --force-renewal, -q --quiet, -c --config =v, --preferred-challenges =v, --preferred-chain =v, --keep-until-expiring --keep --reinstall, --expand, --reuse-key, --new-key, --key-type =v, --rsa-key-size =v, --must-staple, --redirect, --no-redirect, --hsts, --test-cert --staging, --http-01-port =v, --pre-hook =v:script, --post-hook =v:script, --deploy-hook =v:script, --manual, --manual-auth-hook =v:script, --manual-cleanup-hook =v:script, --dns-cloudflare, --dns-cloudflare-credentials =v, --dns-route53, --server =v, --register-unsafely-without-email, --no-eff-email, --eff-email, --no-autorenew, --config-dir =v, --logs-dir =v, --cert-name =v'), subs: {
    'certonly': { opts: o('-d --domain --domains =v, --nginx, --apache, --webroot, --standalone, -w --webroot-path =v, -n --non-interactive, --dry-run, -m --email =v, --agree-tos, --force-renewal, -q --quiet, -c --config =v, --preferred-challenges =v, --preferred-chain =v, --keep-until-expiring --keep --reinstall, --expand, --reuse-key, --new-key, --key-type =v, --rsa-key-size =v, --must-staple, --redirect, --no-redirect, --hsts, --test-cert --staging, --http-01-port =v, --pre-hook =v:script, --post-hook =v:script, --deploy-hook =v:script, --manual, --manual-auth-hook =v:script, --manual-cleanup-hook =v:script, --dns-cloudflare, --dns-cloudflare-credentials =v, --dns-route53, --server =v, --register-unsafely-without-email, --no-eff-email, --eff-email, --no-autorenew, --config-dir =v, --logs-dir =v, --cert-name =v') },
    'renew': { opts: o('-d --domain --domains =v, --nginx, --apache, --webroot, --standalone, -w --webroot-path =v, -n --non-interactive, --dry-run, -m --email =v, --agree-tos, --force-renewal, -q --quiet, -c --config =v, --preferred-challenges =v, --preferred-chain =v, --keep-until-expiring --keep --reinstall, --expand, --reuse-key, --new-key, --key-type =v, --rsa-key-size =v, --must-staple, --redirect, --no-redirect, --hsts, --test-cert --staging, --http-01-port =v, --pre-hook =v:script, --post-hook =v:script, --deploy-hook =v:script, --manual, --manual-auth-hook =v:script, --manual-cleanup-hook =v:script, --dns-cloudflare, --dns-cloudflare-credentials =v, --dns-route53, --server =v, --register-unsafely-without-email, --no-eff-email, --eff-email, --no-autorenew, --config-dir =v, --logs-dir =v, --cert-name =v') },
    'certificates': {},
    'revoke': { opts: o('--cert-name =v, --cert-path =v') },
    'delete': { opts: o('--cert-name =v') },
    'install': { opts: o('-d --domain --domains =v, --nginx, --apache, --webroot, --standalone, -w --webroot-path =v, -n --non-interactive, --dry-run, -m --email =v, --agree-tos, --force-renewal, -q --quiet, -c --config =v, --preferred-challenges =v, --preferred-chain =v, --keep-until-expiring --keep --reinstall, --expand, --reuse-key, --new-key, --key-type =v, --rsa-key-size =v, --must-staple, --redirect, --no-redirect, --hsts, --test-cert --staging, --http-01-port =v, --pre-hook =v:script, --post-hook =v:script, --deploy-hook =v:script, --manual, --manual-auth-hook =v:script, --manual-cleanup-hook =v:script, --dns-cloudflare, --dns-cloudflare-credentials =v, --dns-route53, --server =v, --register-unsafely-without-email, --no-eff-email, --eff-email, --no-autorenew, --config-dir =v, --logs-dir =v') },
  } });
  add('a2ensite', { cat: 'net', args: '名前*', opts: o('-q --quiet') });
  add('a2dissite', { cat: 'net', args: '名前*', opts: o('-q --quiet') });
  add('a2enmod', { cat: 'net', args: '名前*', opts: o('-q --quiet') });
  add('a2dismod', { cat: 'net', args: '名前*', opts: o('-q --quiet, -f --force') });
  add('a2enconf', { cat: 'net', args: '名前*', opts: o('-q --quiet') });
  add('a2disconf', { cat: 'net', args: '名前*', opts: o('-q --quiet') });
  add('w3m', { cat: 'net', style: 'long', args: 'URLかファイル*', opts: o('-dump, -T =v, -cols =v') });
  add('lynx', { cat: 'net', style: 'long', args: 'URLかファイル*', opts: o('-dump, -source, -nolist, -listonly') });
  add('links elinks', { cat: 'net', style: 'long', args: 'URLかファイル*', opts: o('-dump, -source') });
  add('startx', { args: '渡すもの*' });
  add('xinit', { args: '渡すもの*' });
  add('xhost', { style: 'posix', onlyKnown: true, args: '相手*' });
  add('xauth', { style: 'posix', args: '命令? 引数*', opts: o('-f =v, -q, -v') });
  add('xwininfo', { style: 'long', opts: o('-root, -id =v, -name =v, -tree, -all') });
  add('xdpyinfo', { style: 'long', opts: o('-display =v, -ext =v') });
  add('xrandr', { opts: o('--output =v, --mode =v, --auto, --off, --primary, --rate =v, --left-of =v, --right-of =v, --above =v, --below =v, --same-as =v, --rotate =v, -s =v, -q --query, --listmonitors, --verbose') });
  add('xset', { longNames: true, numericArgs: true, looseDash: true, args: '設定*', opts: o('-q, -dpms, -r, -b, -c') });
  add('xclip', { style: 'long', args: 'ファイル:path*', opts: o('-selection -sel =v, -o -out, -i -in, -r -rmlastnl') });
  add('xsel', { opts: o('-b --clipboard, -i --input, -o --output, -c --clear, -p --primary, -a --append') });
  add('sensors', { args: '部品*', opts: o('-f --fahrenheit, -u, -j, -A --no-adapter') });
  add('ex', { plus: (/** @type {string} */ v) => (/^\d+$/.test(v) ? '開いたときに {v} 行目へ移る' : '開いたときに {v} を実行する'), args: 'ファイル:path*', opts: o('-s, -c =v, -R') });
  add('emacs', { style: 'long', plus: '{v} 行目から開く', args: 'ファイル:path*', opts: o('-nw --no-window-system, -Q --quick, -q --no-init-file, --daemon, --batch') });
  add('ctags', { cat: 'dev', args: 'ファイル:path*', opts: o('-R --recurse, -f -o =v, -a, -e, -x, --exclude =v, --languages =v') });
  add('flex lex', { cat: 'dev', args: 'ファイル:path*', opts: o('-o --outfile =v, -t --stdout, -i --case-insensitive, -v --verbose') });
  add('bison yacc', { cat: 'dev', args: 'ファイル:path', opts: o('-d, -o --output =v, -v --verbose, -t --debug') });
  add('nm', { cat: 'dev', args: 'ファイル:path*', opts: o('-D --dynamic, -C --demangle, -u --undefined-only, -g --extern-only, -A --print-file-name, -n --numeric-sort, -S --print-size, --defined-only') });
  add('objdump', { cat: 'dev', args: 'ファイル:path*', opts: o('-d --disassemble [=v], -t --syms, -h --headers, -x --all-headers, -p --private-headers, -S --source, -s --full-contents, -T --dynamic-syms, -C --demangle, -j --section =v, -m --architecture =v, -M --disassembler-options =v, -D --disassemble-all, -l --line-numbers, -r --reloc, -f --file-headers') });
  add('readelf', { cat: 'dev', args: 'ファイル:path+', opts: o('-h --file-header, -d --dynamic, -s --syms --symbols, -S --section-headers --sections, -a --all, -l --program-headers --segments, -n --notes, -W --wide') });
  add('strip', { cat: 'dev', args: 'ファイル:path+', opts: o('-s --strip-all, -g -S -d --strip-debug, --strip-unneeded, -o =v, -p --preserve-dates, -v --verbose') });
  add('ltrace', { cat: 'dev', style: 'posix', nest: 0, args: '調べるコマンド:cmd', opts: o('-p =v, -c, -f, -e =v, -o =v, -S, -t') });
  add('gdb', { cat: 'dev', style: 'long', args: 'プログラム:path? 記録か番号?', opts: o('-p -pid --pid =v, -ex =v, -batch --batch, -x =v, --args, -q -quiet, -c -core =v') });
  add('cmake', { cat: 'dev', shortOptional: ['-j'], valueNextNum: ['-j','--parallel'], many: ['--target'], args: '場所:path*', opts: o('-S =v, -B =v, -D =v, -G =v, --build =v, --install =v, -j --parallel [=v], --target -t =v, --config =v, --prefix =v, --clean-first, --preset =v') });
  add('gettext', { cat: 'dev', args: '領域や文*', opts: o('-d --domain =v, -s, -e') });
  add('ngettext', { cat: 'dev', args: '領域や文*', opts: o('-d --domain =v, -e') });
  add('ruby', { cat: 'dev', style: 'posix', args: (x) => (x.has('-e') ? 'ファイル:path*' : 'スクリプト:path? 渡す引数*'), opts: o('-e =v, -v --version, -c, -n, -p, -w, -r =v, -I =v') });
  add('msgfmt', { cat: 'dev', args: 'ファイル:path+', opts: o('-o --output-file =v, -c --check, -v --verbose, --statistics, -f --use-fuzzy') });
  add('xgettext', { cat: 'dev', args: 'ファイル:path*', opts: o('-o --output =v, -k --keyword [=v], -L --language =v, -d --default-domain =v, -j --join-existing, -f --files-from =v, --from-code =v') });
  add('virsh', { slotTable: {'hostname':{'slots':[],'named':[],'many':false},'iface-begin':{'slots':[],'named':[],'many':false},'iface-commit':{'slots':[],'named':[],'many':false},'iface-list':{'slots':[],'named':[],'many':false},'iface-rollback':{'slots':[],'named':[],'many':false},'list':{'slots':[],'named':[],'many':false},'net-list':{'slots':[],'named':[],'many':false},'nodecpumap':{'slots':[],'named':[],'many':false},'nodeinfo':{'slots':[],'named':[],'many':false},'nodesevinfo':{'slots':[],'named':[],'many':false},'nwfilter-binding-list':{'slots':[],'named':[],'many':false},'nwfilter-list':{'slots':[],'named':[],'many':false},'pool-capabilities':{'slots':[],'named':[],'many':false},'secret-list':{'slots':[],'named':[],'many':false},'sysinfo':{'slots':[],'named':[],'many':false},'uri':{'slots':[],'named':[],'many':false},'version':{'slots':[],'named':[],'many':false},'hypervisor-cpu-models':{'slots':[],'named':['virttype','emulator','arch','machine'],'many':false},'capabilities':{'slots':[],'named':['xpath'],'many':false},'cpu-models':{'slots':['arch'],'named':[],'many':false},'nwfilter-binding-delete':{'slots':['binding'],'named':[],'many':false},'nwfilter-binding-dumpxml':{'slots':['binding'],'named':['xpath'],'many':false},'iface-unbridge':{'slots':['bridge'],'named':[],'many':false},'nodedev-list':{'slots':['cap'],'named':[],'many':false},'nodememstats':{'slots':['cell'],'named':[],'many':false},'freecell':{'slots':['cellno'],'named':[],'many':false},'freepages':{'slots':['cellno','pagesize'],'named':[],'many':false},'nodecpustats':{'slots':['cpu'],'named':[],'many':false},'nodedev-autostart':{'slots':['device'],'named':[],'many':false},'nodedev-destroy':{'slots':['device'],'named':[],'many':false},'nodedev-info':{'slots':['device'],'named':[],'many':false},'nodedev-reattach':{'slots':['device'],'named':[],'many':false},'nodedev-reset':{'slots':['device'],'named':[],'many':false},'nodedev-start':{'slots':['device'],'named':[],'many':false},'nodedev-undefine':{'slots':['device'],'named':[],'many':false},'nodedev-dumpxml':{'slots':['device'],'named':['xpath'],'many':false},'nodedev-detach':{'slots':['device','driver'],'named':[],'many':false},'nodedev-dettach':{'slots':['device','driver'],'named':[],'many':false},'nodedev-event':{'slots':['device','event','timeout'],'named':[],'many':false},'nodedev-update':{'slots':['device','file'],'named':[],'many':false},'autostart':{'slots':['domain'],'named':[],'many':false},'destroy':{'slots':['domain'],'named':[],'many':false},'domblkerror':{'slots':['domain'],'named':[],'many':false},'domblklist':{'slots':['domain'],'named':[],'many':false},'domcontrol':{'slots':['domain'],'named':[],'many':false},'domfsinfo':{'slots':['domain'],'named':[],'many':false},'domid':{'slots':['domain'],'named':[],'many':false},'domiflist':{'slots':['domain'],'named':[],'many':false},'dominfo':{'slots':['domain'],'named':[],'many':false},'domjobabort':{'slots':['domain'],'named':[],'many':false},'domjobinfo':{'slots':['domain'],'named':[],'many':false},'domlaunchsecinfo':{'slots':['domain'],'named':[],'many':false},'domname':{'slots':['domain'],'named':[],'many':false},'dompmwakeup':{'slots':['domain'],'named':[],'many':false},'domstate':{'slots':['domain'],'named':[],'many':false},'domthrottlegrouplist':{'slots':['domain'],'named':[],'many':false},'domuuid':{'slots':['domain'],'named':[],'many':false},'edit':{'slots':['domain'],'named':[],'many':false},'guestinfo':{'slots':['domain'],'named':[],'many':false},'inject-nmi':{'slots':['domain'],'named':[],'many':false},'iothreadinfo':{'slots':['domain'],'named':[],'many':false},'managedsave':{'slots':['domain'],'named':[],'many':false},'managedsave-edit':{'slots':['domain'],'named':[],'many':false},'managedsave-remove':{'slots':['domain'],'named':[],'many':false},'migrate-getmaxdowntime':{'slots':['domain'],'named':[],'many':false},'migrate-getspeed':{'slots':['domain'],'named':[],'many':false},'migrate-postcopy':{'slots':['domain'],'named':[],'many':false},'reset':{'slots':['domain'],'named':[],'many':false},'resume':{'slots':['domain'],'named':[],'many':false},'suspend':{'slots':['domain'],'named':[],'many':false},'ttyconsole':{'slots':['domain'],'named':[],'many':false},'vcpucount':{'slots':['domain'],'named':[],'many':false},'vcpuinfo':{'slots':['domain'],'named':[],'many':false},'vncdisplay':{'slots':['domain'],'named':[],'many':false},'await':{'slots':['domain'],'named':['condition','timeout'],'many':false},'dommemstat':{'slots':['domain'],'named':['period'],'many':false},'migrate-compcache':{'slots':['domain'],'named':['size'],'many':false},'guest-agent-timeout':{'slots':['domain'],'named':['timeout'],'many':false},'domdisplay-reload':{'slots':['domain'],'named':['type'],'many':false},'backup-dumpxml':{'slots':['domain'],'named':['xpath'],'many':false},'dumpxml':{'slots':['domain'],'named':['xpath'],'many':false},'managedsave-dumpxml':{'slots':['domain'],'named':['xpath'],'many':false},'detach-device-alias':{'slots':['domain','alias'],'named':[],'many':false},'update-memory-device':{'slots':['domain','alias','node','requested-size'],'named':[],'many':false},'backup-begin':{'slots':['domain','backupxml','checkpointxml'],'named':[],'many':false},'migrate-setspeed':{'slots':['domain','bandwidth'],'named':[],'many':false},'checkpoint-delete':{'slots':['domain','checkpointname'],'named':[],'many':false},'checkpoint-edit':{'slots':['domain','checkpointname'],'named':[],'many':false},'checkpoint-info':{'slots':['domain','checkpointname'],'named':[],'many':false},'checkpoint-parent':{'slots':['domain','checkpointname'],'named':[],'many':false},'checkpoint-dumpxml':{'slots':['domain','checkpointname'],'named':['xpath'],'many':false},'lxc-enter-namespace':{'slots':['domain','cmd'],'named':[],'many':true},'qemu-monitor-command':{'slots':['domain','cmd'],'named':['pass-fds'],'many':true},'qemu-agent-command':{'slots':['domain','cmd'],'named':['timeout'],'many':true},'setvcpus':{'slots':['domain','count'],'named':[],'many':false},'emulatorpin':{'slots':['domain','cpulist'],'named':[],'many':false},'guestvcpus':{'slots':['domain','cpulist'],'named':[],'many':false},'migrate':{'slots':['domain','desturi','migrateuri','graphicsuri','listen-address','dname','timeout','xml','migrate-disks','disks-port','disks-uri','comp-methods','comp-mt-level','comp-mt-threads','comp-mt-dthreads','comp-xbzrle-cache','auto-converge-initial','auto-converge-increment','persistent-xml','postcopy-bandwidth','parallel-connections','bandwidth','tls-destination','comp-zlib-level','comp-zstd-level'],'named':['migrate-disks-detect-zeroes','migrate-disks-target-zero','available-switchover-bandwidth'],'many':false},'domblkthreshold':{'slots':['domain','dev','threshold'],'named':[],'many':false},'domblkinfo':{'slots':['domain','device'],'named':[],'many':false},'domblkstat':{'slots':['domain','device'],'named':[],'many':false},'blkdeviotune':{'slots':['domain','device','total-bytes-sec','read-bytes-sec','write-bytes-sec','total-iops-sec','read-iops-sec','write-iops-sec','total-bytes-sec-max','read-bytes-sec-max','write-bytes-sec-max','total-iops-sec-max','read-iops-sec-max','write-iops-sec-max','size-iops-sec','group-name','total-bytes-sec-max-length','read-bytes-sec-max-length','write-bytes-sec-max-length','total-iops-sec-max-length','read-iops-sec-max-length','write-iops-sec-max-length'],'named':[],'many':false},'console':{'slots':['domain','devname'],'named':[],'many':false},'migrate-setmaxdowntime':{'slots':['domain','downtime'],'named':[],'many':false},'perf':{'slots':['domain','enable','disable'],'named':[],'many':false},'event':{'slots':['domain','event','timeout'],'named':[],'many':false},'qemu-monitor-event':{'slots':['domain','event','timeout'],'named':[],'many':false},'attach-device':{'slots':['domain','file'],'named':[],'many':false},'detach-device':{'slots':['domain','file'],'named':[],'many':false},'update-device':{'slots':['domain','file'],'named':[],'many':false},'dump':{'slots':['domain','file','format'],'named':[],'many':false},'screenshot':{'slots':['domain','file','screen'],'named':[],'many':false},'save':{'slots':['domain','file','xml'],'named':['parallel-channels','image-format'],'many':false},'checkpoint-list':{'slots':['domain','from'],'named':[],'many':false},'snapshot-list':{'slots':['domain','from'],'named':[],'many':false},'domthrottlegroupdel':{'slots':['domain','group-name'],'named':[],'many':false},'domthrottlegroupinfo':{'slots':['domain','group-name'],'named':[],'many':false},'domthrottlegroupset':{'slots':['domain','group-name'],'named':['total-bytes-sec','read-bytes-sec','write-bytes-sec','total-iops-sec','read-iops-sec','write-iops-sec','total-bytes-sec-max','read-bytes-sec-max','write-bytes-sec-max','total-iops-sec-max','read-iops-sec-max','write-iops-sec-max','size-iops-sec','total-bytes-sec-max-length','read-bytes-sec-max-length','write-bytes-sec-max-length','total-iops-sec-max-length','read-iops-sec-max-length','write-iops-sec-max-length'],'many':false},'memtune':{'slots':['domain','hard-limit','soft-limit','swap-hard-limit','min-guarantee'],'named':[],'many':false},'iothreadadd':{'slots':['domain','id'],'named':[],'many':false},'iothreaddel':{'slots':['domain','id'],'named':[],'many':false},'iothreadset':{'slots':['domain','id','poll-max-ns','poll-grow','poll-shrink','thread-pool-min','thread-pool-max'],'named':['poll-weight'],'many':false},'domif-getlink':{'slots':['domain','interface'],'named':[],'many':false},'domifannounce':{'slots':['domain','interface'],'named':[],'many':false},'domifstat':{'slots':['domain','interface'],'named':[],'many':false},'domiftune':{'slots':['domain','interface','inbound','outbound'],'named':[],'many':false},'domifaddr':{'slots':['domain','interface','source'],'named':[],'many':false},'domif-setlink':{'slots':['domain','interface','state'],'named':[],'many':false},'iothreadpin':{'slots':['domain','iothread','cpulist'],'named':[],'many':false},'send-key':{'slots':['domain','keycode'],'named':['codeset','holdtime'],'many':true},'domfstrim':{'slots':['domain','minimum','mountpoint'],'named':[],'many':false},'reboot':{'slots':['domain','mode'],'named':[],'many':false},'shutdown':{'slots':['domain','mode'],'named':[],'many':false},'numatune':{'slots':['domain','mode','nodeset'],'named':[],'many':false},'domfsfreeze':{'slots':['domain','mountpoint'],'named':[],'many':true},'domfsthaw':{'slots':['domain','mountpoint'],'named':[],'many':true},'checkpoint-create-as':{'slots':['domain','name','description','diskspec'],'named':[],'many':true},'snapshot-create-as':{'slots':['domain','name','description','diskspec'],'named':['memspec'],'many':true},'dom-fd-associate':{'slots':['domain','name','pass-fds'],'named':[],'many':false},'desc':{'slots':['domain','new-desc'],'named':[],'many':true},'domrename':{'slots':['domain','new-name'],'named':[],'many':false},'start':{'slots':['domain','pass-fds'],'named':[],'many':false},'blockjob':{'slots':['domain','path','bandwidth'],'named':[],'many':false},'blockpull':{'slots':['domain','path','bandwidth','base','timeout'],'named':[],'many':false},'blockcommit':{'slots':['domain','path','bandwidth','base','top','timeout'],'named':[],'many':false},'blockcopy':{'slots':['domain','path','dest','bandwidth','timeout','xml','format','granularity','buf-size'],'named':[],'many':false},'blockresize':{'slots':['domain','path','size'],'named':[],'many':false},'change-media':{'slots':['domain','path','source'],'named':[],'many':false},'send-process-signal':{'slots':['domain','pid','signame'],'named':[],'many':false},'domdirtyrate-calc':{'slots':['domain','seconds','mode'],'named':[],'many':false},'schedinfo':{'slots':['domain','set'],'named':['weight','cap'],'many':true},'domsetlaunchsecstate':{'slots':['domain','set-address'],'named':['secrethdr','secret'],'many':false},'setmaxmem':{'slots':['domain','size'],'named':[],'many':false},'setmem':{'slots':['domain','size'],'named':[],'many':false},'snapshot-current':{'slots':['domain','snapshotname'],'named':[],'many':false},'snapshot-delete':{'slots':['domain','snapshotname'],'named':[],'many':false},'snapshot-edit':{'slots':['domain','snapshotname'],'named':[],'many':false},'snapshot-info':{'slots':['domain','snapshotname'],'named':[],'many':false},'snapshot-parent':{'slots':['domain','snapshotname'],'named':[],'many':false},'snapshot-revert':{'slots':['domain','snapshotname'],'named':[],'many':false},'snapshot-dumpxml':{'slots':['domain','snapshotname'],'named':['xpath'],'many':false},'domhostname':{'slots':['domain','source'],'named':[],'many':false},'attach-disk':{'slots':['domain','source','target','targetbus','driver','subdriver','iothread','cache','io','type','mode','sourcetype','serial','wwn','alias','address','source-protocol','source-host-name','source-host-transport','source-host-socket'],'named':['throttle-groups'],'many':false},'cpu-stats':{'slots':['domain','start','count'],'named':[],'many':false},'undefine':{'slots':['domain','storage'],'named':[],'many':false},'detach-disk':{'slots':['domain','target'],'named':[],'many':false},'dompmsuspend':{'slots':['domain','target'],'named':['duration'],'many':false},'domtime':{'slots':['domain','time'],'named':[],'many':false},'domdisplay':{'slots':['domain','type'],'named':[],'many':false},'set-lifecycle-action':{'slots':['domain','type','action'],'named':[],'many':false},'detach-interface':{'slots':['domain','type','mac'],'named':[],'many':false},'attach-interface':{'slots':['domain','type','source','target','mac','script','model','alias','inbound','outbound','source-mode'],'named':[],'many':false},'metadata':{'slots':['domain','uri','key','set'],'named':[],'many':false},'get-user-sshkeys':{'slots':['domain','user'],'named':[],'many':false},'set-user-sshkeys':{'slots':['domain','user','file'],'named':[],'many':false},'set-user-password':{'slots':['domain','user','password'],'named':[],'many':false},'vcpupin':{'slots':['domain','vcpu','cpulist'],'named':[],'many':false},'setvcpu':{'slots':['domain','vcpulist'],'named':[],'many':false},'blkiotune':{'slots':['domain','weight','device-weights','device-read-iops-sec','device-write-iops-sec','device-read-bytes-sec','device-write-bytes-sec'],'named':[],'many':false},'managedsave-define':{'slots':['domain','xml'],'named':[],'many':false},'checkpoint-create':{'slots':['domain','xmlfile'],'named':[],'many':false},'snapshot-create':{'slots':['domain','xmlfile'],'named':[],'many':false},'domstats':{'slots':['domain'],'named':[],'many':true},'cpu-baseline':{'slots':['file'],'named':[],'many':false},'cpu-compare':{'slots':['file'],'named':[],'many':false},'define':{'slots':['file'],'named':[],'many':false},'iface-define':{'slots':['file'],'named':[],'many':false},'net-create':{'slots':['file'],'named':[],'many':false},'net-define':{'slots':['file'],'named':[],'many':false},'nodedev-create':{'slots':['file'],'named':[],'many':false},'nodedev-define':{'slots':['file'],'named':[],'many':false},'nwfilter-binding-create':{'slots':['file'],'named':[],'many':false},'nwfilter-define':{'slots':['file'],'named':[],'many':false},'pool-create':{'slots':['file'],'named':[],'many':false},'pool-define':{'slots':['file'],'named':[],'many':false},'save-image-edit':{'slots':['file'],'named':[],'many':false},'secret-define':{'slots':['file'],'named':[],'many':false},'save-image-dumpxml':{'slots':['file'],'named':['xpath'],'many':false},'create':{'slots':['file','pass-fds'],'named':[],'many':false},'hypervisor-cpu-compare':{'slots':['file','virttype','emulator','arch','machine'],'named':[],'many':false},'hypervisor-cpu-baseline':{'slots':['file','virttype','emulator','arch','machine','model'],'named':[],'many':false},'save-image-define':{'slots':['file','xml'],'named':[],'many':false},'restore':{'slots':['file','xml'],'named':['parallel-channels'],'many':false},'domxml-from-native':{'slots':['format','config'],'named':[],'many':false},'domxml-to-native':{'slots':['format','xml'],'named':['domain'],'many':false},'iface-destroy':{'slots':['interface'],'named':[],'many':false},'iface-edit':{'slots':['interface'],'named':[],'many':false},'iface-mac':{'slots':['interface'],'named':[],'many':false},'iface-name':{'slots':['interface'],'named':[],'many':false},'iface-start':{'slots':['interface'],'named':[],'many':false},'iface-undefine':{'slots':['interface'],'named':[],'many':false},'iface-dumpxml':{'slots':['interface'],'named':['xpath'],'many':false},'iface-bridge':{'slots':['interface','bridge','delay'],'named':[],'many':false},'connect':{'slots':['name'],'named':[],'many':false},'pool-create-as':{'slots':['name','type','source-host','source-path','source-dev','source-name','target','source-format','auth-type','auth-username','secret-usage','secret-uuid','adapter-name','adapter-wwnn','adapter-wwpn','adapter-parent','adapter-parent-wwnn','adapter-parent-wwpn','adapter-parent-fabric-wwn','source-protocol-ver','source-initiator'],'named':[],'many':false},'pool-define-as':{'slots':['name','type','source-host','source-path','source-dev','source-name','target','source-format','auth-type','auth-username','secret-usage','secret-uuid','adapter-name','adapter-wwnn','adapter-wwpn','adapter-parent','adapter-parent-wwnn','adapter-parent-wwpn','adapter-parent-fabric-wwn','source-protocol-ver','source-initiator'],'named':[],'many':false},'net-autostart':{'slots':['network'],'named':[],'many':false},'net-destroy':{'slots':['network'],'named':[],'many':false},'net-edit':{'slots':['network'],'named':[],'many':false},'net-info':{'slots':['network'],'named':[],'many':false},'net-name':{'slots':['network'],'named':[],'many':false},'net-port-list':{'slots':['network'],'named':[],'many':false},'net-start':{'slots':['network'],'named':[],'many':false},'net-undefine':{'slots':['network'],'named':[],'many':false},'net-uuid':{'slots':['network'],'named':[],'many':false},'net-dumpxml':{'slots':['network'],'named':['xpath'],'many':false},'net-update':{'slots':['network','command','section','xml','parent-index'],'named':[],'many':false},'net-event':{'slots':['network','event','timeout'],'named':[],'many':false},'net-port-create':{'slots':['network','file'],'named':[],'many':false},'net-dhcp-leases':{'slots':['network','mac'],'named':[],'many':false},'net-desc':{'slots':['network','new-desc'],'named':[],'many':true},'net-port-delete':{'slots':['network','port'],'named':[],'many':false},'net-port-dumpxml':{'slots':['network','port'],'named':['xpath'],'many':false},'net-metadata':{'slots':['network','uri','key','set'],'named':[],'many':false},'nwfilter-edit':{'slots':['nwfilter'],'named':[],'many':false},'nwfilter-undefine':{'slots':['nwfilter'],'named':[],'many':false},'nwfilter-dumpxml':{'slots':['nwfilter'],'named':['xpath'],'many':false},'allocpages':{'slots':['pagesize','pagecount','cellno'],'named':[],'many':false},'qemu-attach':{'slots':['pid'],'named':[],'many':false},'pool-autostart':{'slots':['pool'],'named':[],'many':false},'pool-build':{'slots':['pool'],'named':[],'many':false},'pool-delete':{'slots':['pool'],'named':[],'many':false},'pool-destroy':{'slots':['pool'],'named':[],'many':false},'pool-edit':{'slots':['pool'],'named':[],'many':false},'pool-info':{'slots':['pool'],'named':[],'many':false},'pool-name':{'slots':['pool'],'named':[],'many':false},'pool-refresh':{'slots':['pool'],'named':[],'many':false},'pool-start':{'slots':['pool'],'named':[],'many':false},'pool-undefine':{'slots':['pool'],'named':[],'many':false},'pool-uuid':{'slots':['pool'],'named':[],'many':false},'vol-list':{'slots':['pool'],'named':[],'many':false},'pool-dumpxml':{'slots':['pool'],'named':['xpath'],'many':false},'pool-event':{'slots':['pool','event','timeout'],'named':[],'many':false},'vol-create':{'slots':['pool','file'],'named':[],'many':false},'vol-create-from':{'slots':['pool','file','vol','inputpool'],'named':[],'many':false},'vol-create-as':{'slots':['pool','name','capacity','allocation','format','backing-vol','backing-vol-format'],'named':[],'many':false},'secret-get-value':{'slots':['secret'],'named':[],'many':false},'secret-undefine':{'slots':['secret'],'named':[],'many':false},'secret-dumpxml':{'slots':['secret'],'named':['xpath'],'many':false},'secret-set-value':{'slots':['secret','base64'],'named':['file'],'many':false},'secret-event':{'slots':['secret','event','timeout'],'named':[],'many':false},'node-memory-tune':{'slots':['shm-pages-to-scan','shm-sleep-millisecs','shm-merge-across-nodes'],'named':[],'many':false},'nodesuspend':{'slots':['target','duration'],'named':[],'many':false},'maxvcpus':{'slots':['type'],'named':[],'many':false},'pool-list':{'slots':['type'],'named':[],'many':false},'find-storage-pool-sources-as':{'slots':['type','host','port','initiator'],'named':[],'many':false},'find-storage-pool-sources':{'slots':['type','srcSpec'],'named':[],'many':false},'domcapabilities':{'slots':['virttype','emulatorbin','arch','machine'],'named':['xpath'],'many':false},'vol-name':{'slots':['vol'],'named':[],'many':false},'vol-pool':{'slots':['vol'],'named':[],'many':false},'vol-resize':{'slots':['vol','capacity','pool'],'named':[],'many':false},'vol-download':{'slots':['vol','file','pool','offset','length'],'named':[],'many':false},'vol-upload':{'slots':['vol','file','pool','offset','length'],'named':[],'many':false},'vol-clone':{'slots':['vol','newname','pool'],'named':[],'many':false},'vol-delete':{'slots':['vol','pool'],'named':[],'many':false},'vol-info':{'slots':['vol','pool'],'named':[],'many':false},'vol-key':{'slots':['vol','pool'],'named':[],'many':false},'vol-path':{'slots':['vol','pool'],'named':[],'many':false},'vol-dumpxml':{'slots':['vol','pool'],'named':['xpath'],'many':false},'vol-wipe':{'slots':['vol','pool','algorithm'],'named':[],'many':false}}, fail: (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
    const fill = info.slots;
    if (!fill) return '';
    const stop = 'エラーになり、何もしない';
    if (fill.twice) return `${C(`--${fill.twice}`)} の値を 2 つ書いているので、${stop}`;
    // 変数は、いくつの引数になるかが分からない
    if (info.operands.some((/** @type {any} */ o) => o.word.dynamic || o.word.glob)) return '';
    if (fill.extra) return `${C(fill.extra.word.text)} は余分な引数なので、${stop}`;
    const rule = VALUES[fill.op], it = fill.got[1];
    const v = it && (it.type === 'opt' ? it.value : it.word.value);
    return rule && v && !(it.valueWord && it.valueWord.dynamic) && !rule.re.test(v) ? `${C(v)} は、${rule.what}として読めないので、${stop}` : '';
  }, args: '命令? 引数*', opts: o('--condition =v, --timeout =v, -c --connect =v, -q --quiet, -r --readonly, --all, --live, --config, --current, --persistent, --mode =v, --nodeset =v, --remove-all-storage, --storage =v, --wipe-storage, --nvram, --keep-nvram, --snapshots-metadata, --checkpoints-metadata, --managed-save, --tpm, --keep-tpm, --graceful, --disable, --inactive, --name, --uuid, --title, --description =v, --disk-only, --atomic, --quiesce, --no-metadata, --diskspec =v, --metadata, --children, --tree, --undefinesource, --copy-storage-all, --copy-storage-inc, --verbose, --unsafe, --console, --paused, --force-boot, --bypass-cache, --force, --maximum, --source =v, --full, --security-info, --domain, --pool =v, --format =v, --mac =v, --model =v, --driver =v, --subdriver =v, --targetbus =v, --cache =v') });
  add('getsebool', { args: '設定*', opts: o('-a') });
  add('setsebool', { args: '設定 値?', opts: o('-P, -N, -V') });
  add('semanage', { subs: {
    'port': { args: 'ポート', opts: o('-l --list, -a --add, -d --delete, -m --modify, -C --locallist, -t --type =v, -p --proto =v, -n --noheading, -D --deleteall') },
    'fcontext': { args: '場所', opts: o('-l --list, -a --add, -d --delete, -m --modify, -C --locallist, -t --type =v, -e --equal =v, -n --noheading, -D --deleteall') },
    'boolean': { args: '設定', opts: o('-l --list, -m --modify, -C --locallist, -1 --on, -0 --off, -n --noheading, -D --deleteall') },
    'login': { args: 'ユーザー', opts: o('-l --list, -a --add, -d --delete, -m --modify, -C --locallist, -s --seuser =v, -r --range =v, -n --noheading, -D --deleteall') },
    'user': { args: 'ユーザー', opts: o('-l --list, -a --add, -d --delete, -m --modify, -C --locallist, -R --roles =v, -r --range =v, -n --noheading, -D --deleteall') },
    'permissive': { args: '種類', opts: o('-l --list, -a --add, -d --delete, -n --noheading, -D --deleteall') },
  } });
  add('ausearch', { style: 'long', opts: o('-m --message =v, -ts --start =v, -te --end =v, -k --key =v, -i --interpret, -ua --uid-all =v, -c --comm =v, -f --file =v, -p --pid =v, -sv --success =v') });
  add('aureport', { style: 'long', opts: o('-au --auth, -l --login, -x --executable, -f --file, -i --interpret, --failed, --success, --summary, -ts --start =v, -te --end =v') });
  add('auditctl', { opts: o('-l, -s, -w =v, -p =v, -k =v, -a =v, -D, -W =v, -F =v, -S =v, -e =v, -R =v') });
  add('audit2allow', { opts: o('-a --all, -M =v, -w --why, -i --input =v, -m --module =v, -d --dmesg, -l --lastreload') });
  add('fzf', { shortOptional: [], opts: o('-m --multi [=v], -q --query =v, --preview =v:script, -e --exact, --height =v, --reverse, -i, -1 --select-1, -0 --exit-0, -f --filter =v, -d --delimiter =v, -n --nth =v') });
  add('bat batcat', { args: 'ファイル:path*', opts: o('-p --plain, -n --number, -l --language =v, -r --line-range =v, -A --show-all, --paging =v, --style =v, --theme =v, -H --highlight-line =v, -d --diff') });
  add('entr', { style: 'posix', nest: 0, args: '実行するコマンド:cmd', opts: o('-c, -r, -d, -s, -p, -n, -z') });
  add('dc', { args: 'ファイル:path*', opts: o('-e --expression =v, -f --file =v') });
  add('units', { args: '元の量? 変える先?', opts: o('-t --terse, -v --verbose') });
  add('eza exa', { args: '場所:path*', opts: o('-l --long, -a --all, -T --tree, -L --level =v, --git, --icons [=v], -r --reverse, -s --sort =v, -D --only-dirs, -1 --oneline, -h --header, -R --recurse') });
  add('duf', { args: '場所:path*', opts: o('--all, --json, --only =v, --hide =v') });
  add('dust', { args: '場所:path*', opts: o('-d --depth =v, -n --number-of-lines =v, -r --reverse') });
  add('btop', {});
  add('glances', { opts: o('-t --time =v, -w --webserver') });
  add('ag', { args: 'パターン:pattern 場所:path*', opts: o('-i --ignore-case, -l --files-with-matches, -w --word-regexp, -Q --literal, -g =v, --hidden, -A --after =v, -B --before =v, -C --context =v') });
  add('flatpak', { cat: 'package', opts: o('--version'), subs: {
    'install': { args: '配布元かアプリ アプリ*', opts: o('-y --assumeyes, --noninteractive, --or-update, --reinstall, --user, --system') },
    'uninstall remove': { args: 'アプリ*', opts: o('--unused, --all, --delete-data, -y --assumeyes, --noninteractive, --user, --system') },
    'update upgrade': { args: 'アプリ*', opts: o('-y --assumeyes, --noninteractive, --commit =v, --user, --system') },
    'run': { style: 'posix', args: 'アプリ 渡す引数*', opts: o('--command =v, --branch =v, --devel, --filesystem =v, --nofilesystem =v, --share =v, --unshare =v, --socket =v, --env =v') },
    'list': { opts: o('--app, --runtime, --columns =v, -d --show-details, --user, --system') },
    'search': { args: '言葉+', opts: o('--columns =v') },
    'info': { args: 'アプリ', opts: o('-m --show-metadata, --show-permissions, -s --show-size') },
    'remotes': { opts: o('-d --show-details, --user, --system') },
    'remote-add': { args: '名前 場所', opts: o('--if-not-exists, --user, --system') },
    'remote-delete': { args: '名前', opts: o('--force, --user, --system') },
    'remote-ls': { args: '名前?', opts: o('--app, --updates') },
    'override': { args: 'アプリ?', opts: o('--filesystem =v, --nofilesystem =v, --env =v, --socket =v, --share =v, --unshare =v, --reset, --show, --user, --system') },
    'ps': { opts: o('--columns =v') },
    'kill': { args: 'アプリ' },
    'history': {},
    'repair': { opts: o('--dry-run, --user, --system') },
    'mask': { args: 'アプリ*', opts: o('--remove') },
  } });
  add('zoxide', { args: '操作 言葉*', opts: o('-l --list, -i --interactive, -s --score, --exclude =v, --cmd =v, --hook =v') });
  add('hyperfine', { cat: 'dev', args: 'コマンド:script+', opts: o('-w --warmup =v, -r --runs =v, -p --prepare =v, --export-markdown =v') });
  add('tldr', { args: 'コマンド*', opts: o('-u --update, -l --list') });
  add('direnv', { args: '操作 値*' });
  add('yq', { args: '式:jq ファイル:path*', opts: o('-i --inplace, -r --unwrapScalar, -o --output-format =v, -p --input-format =v, -n --null-input, -P --prettyPrint') });
  add('jo', { args: '名前=値*', opts: o('-a, -p') });
  add('mlr', { style: 'posix', longNames: true, args: '操作 値*', opts: o('--icsv, --ojson, --opprint, --csv, --json, -I') });
  add('pandoc', { args: 'ファイル:path*', opts: o('-f --from =v, -t --to =v, -o --output =v, -s --standalone, --toc') });
  add('shellcheck', { cat: 'dev', args: 'ファイル:path+', opts: o('-s --shell =v, -e --exclude =v, -x --external-sources, -S --severity =v, -f --format =v') });
  add('shfmt', { cat: 'dev', longNames: true, args: 'ファイル:path*', opts: o('-w, -d, -i =v, -l') });
  add('ffmpeg', { style: 'long', args: '出力:path*', opts: o('-i =v, -y, -n, -ss =v, -t =v, -to =v, -c -codec =v, -c:v -vcodec =v, -c:a -acodec =v, -crf =v, -r =v, -vf =v, -af =v, -b:v =v, -b:a =v, -vn, -an, -f =v, -map =v, -preset =v, -loglevel =v, -hide_banner') });
  add('ffprobe', { style: 'long', args: 'ファイル:path?', opts: o('-i =v, -v =v, -show_format, -show_streams, -show_entries =v, -of -print_format =v, -hide_banner') });
  add('convert magick', { style: 'long', args: '元の画像:path 作る画像:path*', opts: o('-resize =v, -quality =v, -crop =v, -rotate =v, -strip, -density =v, -background =v, -gravity =v, -colorspace =v') });
  add('identify', { style: 'long', args: '画像:path+', opts: o('-verbose, -format =v') });
  add('exiftool', { longNames: true, args: 'ファイル:path+', opts: o('-all =v, -overwrite_original, -r, -j, -csv, -n') });
  add('aria2c', { cat: 'net', args: 'URL:url*', opts: o('-x --max-connection-per-server =v, -s --split =v, -d --dir =v, -o --out =v, -c --continue, -i --input-file =v') });
  add('go', { cat: 'dev', longNames: true, subs: {
    'run': { style: 'long', args: '対象:path 渡す引数*', opts: o('-race') },
    'build': { style: 'long', args: '対象:path*', opts: o('-o =v, -v, -ldflags =v, -race') },
    'test': { style: 'long', args: '対象*', opts: o('-v, -run =v, -cover, -race, -bench =v, -count =v') },
    'get': { args: 'パッケージ*', opts: o('-u') },
    'install': { args: '対象*' },
    'mod': { subs: {
      'init': { args: '名前?' },
      'tidy': {},
      'download': {},
      'graph': {},
      'vendor': {},
      'why': { args: 'パッケージ+' },
      'verify': {},
    } },
    'fmt': { args: '対象*' },
    'vet': { args: '対象*' },
    'env': { args: '名前*', opts: o('-w') },
    'version': {},
    'list': { style: 'long', args: '対象*', opts: o('-m, -u, -json') },
    'clean': { style: 'long', args: '対象*', opts: o('-cache, -modcache') },
    'generate': { args: '対象*' },
    'doc': { args: '名前*' },
    'work': { args: '操作 値*' },
    'tool': { args: '名前 渡す引数*' },
  } });
  add('cargo', { cat: 'dev', opts: o('-V --version'), subs: {
    'build b': { opts: o('-r --release, -p --package =v, --features =v, --all-features, -v --verbose, -q --quiet') },
    'run r': { args: '渡す引数*', opts: o('-r --release, -p --package =v, --features =v, --all-features, -v --verbose, -q --quiet, --bin =v, --example =v') },
    'test t': { args: '名前?', opts: o('-r --release, -p --package =v, --features =v, --all-features, -v --verbose, -q --quiet') },
    'check c': { opts: o('-r --release, -p --package =v, --features =v, --all-features, -v --verbose, -q --quiet') },
    'clippy': { opts: o('-r --release, -p --package =v, --features =v, --all-features, -v --verbose, -q --quiet, --fix') },
    'fmt': { opts: o('--check, --all') },
    'add': { args: 'パッケージ+', opts: o('--dev, -F --features =v') },
    'remove rm': { args: 'パッケージ+' },
    'install': { args: 'パッケージ*', opts: o('--path =v, --locked, -f --force') },
    'uninstall': { args: 'パッケージ+' },
    'update': { args: 'パッケージ*' },
    'new': { args: '場所:path', opts: o('--lib, --bin') },
    'init': { args: '場所:path?' },
    'clean': {},
    'doc': { opts: o('--open, --no-deps') },
    'tree': {},
    'search': { args: '言葉' },
    'bench': { args: '名前?' },
    'publish': { opts: o('--dry-run') },
  } });
  add('rustc', { cat: 'dev', args: 'ファイル:path?', opts: o('-o =v, -O, -V --version') });
  add('javap', { cat: 'dev', longNames: true, args: 'クラス+', opts: o('-c, -p -private, -v -verbose, -cp -classpath =v') });
  add('jshell', { cat: 'dev', args: 'ファイル:path*', opts: o('--class-path =v') });
  add('jdeps', { cat: 'dev', longNames: true, args: 'ファイル:path+', opts: o('-s -summary, -cp -classpath =v, --print-module-deps, --ignore-missing-deps') });
  add('ant', { cat: 'dev', style: 'long', args: '作るもの*', opts: o('-f -buildfile =v, -p -projecthelp, -version, -q -quiet') });
  add('pnpm', { cat: 'dev', opts: o('-C --dir =v, --filter =v, -r --recursive, -v --version'), subs: {
    'install i': { args: 'パッケージ*', opts: o('--frozen-lockfile, -g --global, -D --save-dev --dev') },
    'add a': { args: 'パッケージ+', opts: o('-D --save-dev --dev -d, -g --global') },
    'remove rm uninstall': { args: 'パッケージ+' },
    'run': { args: 'スクリプト 渡す引数*' },
    'update': { args: 'パッケージ*' },
    'outdated': {},
    'list ls': {},
    'exec': { args: 'コマンド 渡す引数*' },
    'dlx': { args: 'パッケージ 渡す引数*' },
    'test t': { args: '渡す引数*' },
    'dev': {},
    'build': {},
    'start': {},
  } });
  add('bun', { cat: 'dev', args: 'ファイル:path? 渡す引数*', opts: o('--watch, --hot, -v --version'), subs: {
    'install i': { args: 'パッケージ*', opts: o('--frozen-lockfile, -g --global, -D --save-dev --dev') },
    'add a': { args: 'パッケージ+', opts: o('-D --save-dev --dev -d, -g --global') },
    'remove rm uninstall': { args: 'パッケージ+' },
    'run': { args: 'スクリプト 渡す引数*' },
    'update': { args: 'パッケージ*' },
    'outdated': {},
    'x': { args: 'パッケージ 渡す引数*' },
    'test': { args: 'ファイル:path*' },
    'build': { args: 'ファイル:path+', opts: o('--outdir =v, --outfile =v') },
    'init': {},
    'create': { args: 'ひな形 場所:path?' },
  } });
  add('deno', { cat: 'dev', opts: o('-V --version'), subs: {
    'run': { args: 'ファイル:path 渡す引数*', opts: o('-A --allow-all, --allow-net [=v], --allow-read [=v], --allow-write [=v], --allow-env [=v], --allow-run [=v], --watch') },
    'test': { args: 'ファイル:path*', opts: o('-A --allow-all') },
    'fmt': { args: 'ファイル:path*', opts: o('--check') },
    'lint': { args: 'ファイル:path*' },
    'check': { args: 'ファイル:path+' },
    'task': { args: '名前? 渡す引数*' },
    'install': { args: '対象*', opts: o('-g --global, -A --allow-all') },
    'repl': {},
  } });
  add('uv', { cat: 'dev', opts: o('-V --version'), subs: {
    'pip': { subs: {
      'install': { args: 'パッケージ*', opts: o('-r --requirement =v, -U --upgrade, -e --editable =v') },
      'uninstall': { args: 'パッケージ+' },
      'list': {},
      'freeze': {},
      'compile': { args: 'ファイル:path+', opts: o('-o --output-file =v') },
    } },
    'venv': { args: '場所:path?', opts: o('-p --python =v') },
    'run': { style: 'posix', args: 'コマンド 渡す引数*', opts: o('--with =v, -p --python =v') },
    'add': { args: 'パッケージ+', opts: o('--dev') },
    'remove': { args: 'パッケージ+' },
    'sync': { opts: o('--frozen') },
    'lock': { opts: o('-U --upgrade') },
    'init': { args: '場所:path?' },
    'python': { subs: {
      'install': { args: '版*' },
      'list': {},
      'pin': { args: '版?' },
    } },
    'tool': { subs: {
      'install': { args: 'パッケージ' },
      'run': { args: '名前 渡す引数*' },
      'list': {},
    } },
  } });
  add('poetry', { cat: 'dev', opts: o('-V --version, -C --directory =v'), subs: {
    'install': { opts: o('--no-root, --only =v, --without =v, --with =v') },
    'add': { args: 'パッケージ+', opts: o('-G --group =v') },
    'remove': { args: 'パッケージ+' },
    'run': { style: 'posix', args: 'コマンド 渡す引数*' },
    'update': { args: 'パッケージ*' },
    'lock': {},
    'show': { args: 'パッケージ?', opts: o('--tree, --outdated') },
    'build': {},
    'publish': { opts: o('--build') },
    'shell': {},
    'new': { args: '場所:path' },
    'init': {},
  } });
  add('conda mamba', { cat: 'package', opts: o('-V --version'), subs: {
    'create': { args: 'パッケージ*', opts: o('-n --name =v, -y --yes, -c --channel =v, -f --file =v') },
    'activate': { args: '名前?' },
    'deactivate': {},
    'install': { args: 'パッケージ*', opts: o('-n --name =v, -c --channel =v, -y --yes') },
    'remove uninstall': { args: 'パッケージ*', opts: o('-n --name =v, --all, -y --yes') },
    'update upgrade': { args: 'パッケージ*', opts: o('--all, -n --name =v, -y --yes') },
    'list': { args: 'パッケージ?', opts: o('-n --name =v') },
    'search': { args: 'パッケージ' },
    'info': { opts: o('-e --envs') },
    'env': { subs: {
      'list': {},
      'create': { opts: o('-f --file =v, -n --name =v') },
      'export': { opts: o('-n --name =v') },
      'remove': { opts: o('-n --name =v') },
      'update': { opts: o('-f --file =v') },
    } },
    'clean': { opts: o('-a --all, -y --yes') },
    'init': { args: 'シェル?' },
  } });
  add('pyenv rbenv', { cat: 'dev', args: '操作 版*', opts: o('-l --list, -s --skip-existing, -f --force') });
  add('nvm', { cat: 'dev', args: '操作 版*', opts: o('--lts') });
  add('gem', { cat: 'package', args: '操作 名前*', opts: o('-v --version =v, -N --no-document') });
  add('bundle bundler', { cat: 'dev', args: '操作? 値*', opts: o('--path =v, -j --jobs =v') });
  add('composer', { cat: 'package', args: '操作 値*', opts: o('--no-dev, --dev, -o --optimize-autoloader, -n --no-interaction') });
  add('valgrind', { cat: 'dev', style: 'posix', nest: 0, args: '調べるコマンド:cmd', opts: o('--leak-check =v, --tool =v, --track-origins =v, -v --verbose, --log-file =v') });
  add('ansible', { cat: 'net', args: '相手', opts: o('-m --module-name =v, -a --args =v, --list-hosts, -i --inventory =v, -b --become, -K --ask-become-pass, -u --user =v, -e --extra-vars =v, -l --limit =v, -C --check, -D --diff, -f --forks =v, -v --verbose, -k --ask-pass, --private-key --key-file =v, --vault-password-file =v, -J --ask-vault-pass') });
  add('vagrant', { cat: 'dev', args: '操作 名前*', opts: o('-f --force, --provision') });
  add('minikube', { cat: 'dev', args: '操作 値*', opts: o('--driver =v, --cpus =v, --memory =v') });
  add('kind', { cat: 'dev', args: '操作 対象 値*', opts: o('--name =v, --config =v, --image =v') });
  add('k9s', { cat: 'dev', opts: o('-n --namespace =v, --context =v, --readonly') });
  add('kubectx', { cat: 'dev', args: '名前?', opts: o('-c --current') });
  add('kubens', { cat: 'dev', args: '名前?', opts: o('-c --current') });
  add('stern', { cat: 'dev', args: 'Podの名前:pattern', opts: o('-n --namespace =v, -s --since =v, --tail =v, -l --selector =v, -c --container =v, -A --all-namespaces') });
  add('trivy', { cat: 'dev', args: '種類 対象*', opts: o('--severity =v, -f --format =v, -o --output =v, --exit-code =v, --ignore-unfixed') });
  add('skopeo', { cat: 'dev', args: '操作 対象*', opts: o('--src-tls-verify =v, --dest-tls-verify =v') });
  add('pm2', { args: '操作 対象*', opts: o('--name -n =v, -i --instances =v, --watch, --lines =v') });
  add('etcdctl', { cat: 'db', args: '操作 値*', opts: o('--endpoints =v, --prefix, --keys-only, --cacert =v, --cert =v, --key =v, -w --write-out =v') });
  add('vault', { cat: 'net', longNames: true, args: '操作 値*', opts: o('-address =v, -namespace -ns =v, -format =v, -field =v, -mount =v, -version =v, -versions =v, -cas =v, -method =v, -path =v, -policy =v, -ttl =v, -period =v, -increment =v, -explicit-max-ttl =v, -default-lease-ttl =v, -max-lease-ttl =v, -description =v, -orphan, -self, -accessor =v, -wrap-ttl =v, -no-store, -no-print, -non-interactive, -f -force, -prefix, -key-shares =v, -key-threshold =v, -config =v, -dev, -ca-cert =v, -tls-skip-verify, -output-curl-string, -output-policy, -detailed, -plugin =v') });
  add('mosh', { cat: 'net', style: 'posix', args: '相手:host コマンド*', opts: o('--ssh =v, -p --port =v') });
  add('wg', { cat: 'net', args: '操作 値*' });
  add('rclone', { cat: 'net', args: '操作 対象*', opts: o('-P --progress, -n --dry-run, -v --verbose, --transfers =v, --exclude =v, --include =v') });
  add('restic', { cat: 'archive', args: '操作 対象*', opts: o('-r --repo =v, -t --target =v, --password-file =v, --exclude =v, --tag =v, --keep-daily =v, --keep-weekly =v, --keep-monthly =v, --keep-yearly =v, --keep-within =v, --keep-last =v, --prune, --cleanup, --max-age =v, --no-size, -n --dry-run') });
  add('tig', { cat: 'dev', args: '対象*', opts: o('--all') });
  add('lazygit', { cat: 'dev', opts: o('-p --path =v') });
  add('lazydocker', { cat: 'dev' });
  add('memcached', { cat: 'db', opts: o('-m --memory-limit =v, -p --port =v, -d --daemon, -u --user =v, -l --listen =v, -c --conn-limit =v') });
  add('zfs', { opts: o('--version'), subs: {
    'list ls': { args: '名前*', opts: o('-t =v, -r, -o =v, -d =v, -H, -p, -s =v, -S =v') },
    'create': { args: '名前', opts: o('-o =v, -V =v, -p, -s, -n, -v, -u') },
    'destroy': { args: '名前', opts: o('-r, -R, -n, -v, -f, -d') },
    'snapshot snap': { args: '名前（領域に@と名前を付ける）+', opts: o('-r, -o =v') },
    'rollback': { args: 'スナップショット', opts: o('-r, -R, -f') },
    'clone': { args: 'スナップショット 作る領域', opts: o('-p, -o =v') },
    'promote': { args: '領域' },
    'rename': { args: '今の名前 新しい名前', opts: o('-r, -p, -f') },
    'get': { args: '設定 名前*', opts: o('-r, -H, -o =v, -p, -s =v, -t =v') },
    'set': { args: '設定=値 名前+' },
    'inherit': { args: '設定 名前+', opts: o('-r') },
    'mount': { args: '名前?', opts: o('-a, -o =v, -l') },
    'unmount umount': { args: '名前か場所?', opts: o('-a, -f') },
    'send': { args: 'スナップショット', opts: o('-i =v, -I =v, -R, -v, -n, -c, -w, -p') },
    'receive recv': { args: '名前', opts: o('-F, -u, -v, -n, -s, -d') },
    'diff': { args: 'スナップショット 比べるもの?', opts: o('-F, -H, -t') },
    'load-key': { args: '名前?', opts: o('-a, -r') },
  } });
  add('zpool', { opts: o('--version'), subs: {
    'status': { args: 'プール*', opts: o('-v, -x, -P, -t') },
    'list ls': { args: 'プール*', opts: o('-v, -o =v, -H, -p') },
    'iostat': { args: 'プール 秒数?', opts: o('-v, -l, -y') },
    'create': { args: 'プール 形とディスク+', opts: o('-f, -n, -o =v, -O =v, -m =v, -R =v') },
    'destroy': { args: 'プール', opts: o('-f') },
    'add': { args: 'プール 形とディスク+', opts: o('-n, -f') },
    'attach': { args: 'プール 今のディスク 加えるディスク', opts: o('-f') },
    'detach': { args: 'プール ディスク' },
    'replace': { args: 'プール 今のディスク 新しいディスク?', opts: o('-f') },
    'remove': { args: 'プール ディスク+', opts: o('-n, -s') },
    'scrub': { args: 'プール+', opts: o('-s, -p, -w') },
    'import': { args: 'プール? 新しい名前?', opts: o('-a, -f, -d =v, -R =v, -N, -o =v') },
    'export': { args: 'プール+', opts: o('-f, -a') },
    'get': { args: '設定 プール*', opts: o('-H, -p, -o =v') },
    'set': { args: '設定=値 プール' },
    'history': { args: 'プール*', opts: o('-i, -l') },
    'clear': { args: 'プール ディスク?' },
    'offline': { args: 'プール ディスク+', opts: o('-t') },
    'online': { args: 'プール ディスク+', opts: o('-e') },
    'trim': { args: 'プール ディスク*', opts: o('-w') },
    'upgrade': { args: 'プール?', opts: o('-a, -v') },
  } });
  add('borg', { cat: 'archive', opts: o('--version'), subs: {
    'init': { args: '置き場所:path?', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, -e --encryption =v, --append-only, --make-parent-dirs') },
    'create': { args: '置き場所とバックアップの名前 バックアップするもの:path*', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, -s --stats, -e --exclude =v, -C --compression =v, --list, -n --dry-run, -x --one-file-system, --exclude-from =v, --exclude-caches') },
    'extract': { args: '置き場所とバックアップの名前 取り出すもの:path*', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, --list, -n --dry-run, --strip-components =v, -e --exclude =v') },
    'list': { args: '置き場所? 見るもの:path*', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, --short, --format =v, --json, --last =v') },
    'info': { args: '置き場所?', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, --json') },
    'prune': { args: '置き場所?', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, -d --keep-daily =v, -w --keep-weekly =v, -m --keep-monthly =v, -y --keep-yearly =v, -H --keep-hourly =v, --keep-last =v, --keep-within =v, --list, -n --dry-run, -s --stats, -a --glob-archives =v, -P --prefix =v') },
    'delete': { args: '置き場所? 名前*', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, -n --dry-run, -s --stats, --force') },
    'compact': { args: '置き場所?', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v') },
    'check': { args: '置き場所?', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, --verify-data, --repair, --repository-only, --archives-only') },
    'mount': { args: '置き場所 マウントする場所:path', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v, -f --foreground') },
    'umount': { args: 'マウントした場所:path' },
    'diff': { args: '置き場所とバックアップの名前 比べる名前 見るもの:path*', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v') },
    'rename': { args: '置き場所とバックアップの名前 新しい名前', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v') },
    'break-lock': { args: '置き場所?', opts: o('-v --verbose, --info, -p --progress, --lock-wait =v, --rsh =v') },
  } });
  add('http https', { cat: 'net', args: 'メソッドかURL 送るもの*', opts: o('-f --form, -j --json, -a --auth =v, -h --headers, -b --body, -d --download, -v --verbose, -o --output =v, -F --follow, -p --print =v, --verify =v, --timeout =v, --check-status, --ignore-stdin, --offline, -A --auth-type =v') });
  add('dotnet', { cat: 'dev', args: 'プログラム:path? 渡す引数*', opts: o('--version, --info, --list-sdks, --list-runtimes'), subs: {
    'new': { args: 'ひな形 ほか*', opts: o('-n --name =v, -o --output =v, --force, -f --framework =v') },
    'run': { args: '渡す引数*', opts: o('-c --configuration =v, -o --output =v, -f --framework =v, -r --runtime =v, --no-restore, -v --verbosity =v, --project =v, --no-build, --launch-profile =v') },
    'build': { args: 'プロジェクト:path?', opts: o('-c --configuration =v, -o --output =v, -f --framework =v, -r --runtime =v, --no-restore, -v --verbosity =v') },
    'test': { args: 'プロジェクト:path?', opts: o('-c --configuration =v, -o --output =v, -f --framework =v, -r --runtime =v, --no-restore, -v --verbosity =v, --filter =v, --no-build, -l --logger =v') },
    'publish': { args: 'プロジェクト:path?', opts: o('-c --configuration =v, -o --output =v, -f --framework =v, -r --runtime =v, --no-restore, -v --verbosity =v, --self-contained') },
    'restore': { args: 'プロジェクト:path?', opts: o('-v --verbosity =v') },
    'pack': { args: 'プロジェクト:path?', opts: o('-c --configuration =v, -o --output =v, -f --framework =v, -r --runtime =v, --no-restore, -v --verbosity =v, --no-build, --include-symbols, --include-source, --version-suffix =v') },
    'format': { args: '対象:path*', opts: o('--verify-no-changes, --no-restore, --include =v, --exclude =v, --severity =v') },
    'nuget': { args: '操作 対象*', opts: o('-s --source =v, -k --api-key =v, -c --clear, -l --list, -n --name =v, --skip-duplicate, --non-interactive') },
    'remove': { args: '外すもの+' },
    'list': { args: '対象*', opts: o('--outdated, --vulnerable, --deprecated, --include-transitive') },
    'sln': { args: '対象*' },
    'workload': { args: '操作 名前*' },
    'dev-certs': { args: '種類', opts: o('--trust, --clean, -c --check, --export-path =v, -p --password =v') },
    'user-secrets': { args: '操作 名前と値*' },
    'msbuild': { args: 'プロジェクトなど*' },
    'vstest': { args: 'ファイル:path*' },
    'build-server': { args: '操作', opts: o('--msbuild, --vbcscompiler, --razor') },
    'help': { args: 'サブコマンド?' },
    'store': { opts: o('-m --manifest =v, -r --runtime =v, -f --framework =v, -o --output =v, -w --working-dir =v, --skip-optimization, --skip-symbols') },
    'fsi': { args: 'スクリプト:path? 渡す引数*', opts: o('--use =v, --load =v, --reference =v, --exec, --quiet') },
    'clean': { args: 'プロジェクト:path?', opts: o('-c --configuration =v, -o --output =v, -f --framework =v, -r --runtime =v, --no-restore, -v --verbosity =v') },
    'watch': { args: '操作*', opts: o('--project =v') },
    'add': { args: '加えるもの+', opts: o('-v --version =v') },
    'tool': { args: '操作 名前*', opts: o('-g --global, --version =v') },
    'ef': { args: '対象 操作 名前*', opts: o('--project =v, -f --force') },
  } });
  add('pytest py.test', { cat: 'dev', args: 'ファイルなど:path*', opts: o('-k =v, -x --exitfirst, -v --verbose, -s, -q --quiet, -m =v, --lf --last-failed, --maxfail =v, --ff --failed-first, -n =v, --cov [=v], --tb =v, --pdb, --collect-only, --durations =v, --junitxml =v') });
  add('tsc', { cat: 'dev', longNames: true, args: 'ファイル:path*', opts: o('--noEmit, -p --project =v, -w --watch, --init, --outDir =v, -b --build, --strict, --target =v, --module =v, --showConfig, -v --version') });
  add('eslint', { cat: 'dev', args: '場所:path*', opts: o('--fix, --fix-dry-run, --ext =v, -c --config =v, --quiet, --max-warnings =v, -f --format =v, -o --output-file =v, --cache, --cache-location =v, --init') });
  add('prettier', { cat: 'dev', args: '場所:path*', opts: o('-w --write, -c --check, -l --list-different, --config =v, --ignore-path =v') });
  add('setopt', { args: '設定*', opts: o('-o =v, -m') });
  add('unsetopt', { args: '設定*', opts: o('-o =v, -m') });
  add('emulate', { args: 'シェル? 引数*', opts: o('-L, -R, -l, -c =v:script') });
  add('autoload', { args: '関数*', opts: o('-U, -z, -k, -R, -r, -d, -X, -t, -T, -w, -m, +X, -W') });
  add('functions', { args: '関数*', opts: o('-c, -t, -T, -u, -U, -M, -s, -W, -m, -x =v') });
  add('zmodload', { args: '部品 機能*', opts: o('-F, -s, -i, -u, -a, -e, -d, -L, -l, -m, -b, -p, -f, -c, -A, -R, -P =v') });
  add('compinit', { opts: o('-d =v, -u, -i, -C, -D') });
  add('compaudit', { args: '場所:path*' });
  add('bashcompinit', {});
  add('compdef', { args: '関数 コマンド*', opts: o('-d, -n, -e, -a, -p, -P, -k') });
  add('zstyle', { style: 'posix', args: '場面 設定 値*', opts: o('-e, -d, -L, -s, -b, -a, -g, -t, -T, -m') });
  add('zparseopts', { style: 'posix', args: 'オプションの形*', opts: o('-D, -E, -F, -K, -M, -a =v, -A =v') });
  add('vcs_info', {});
  add('colors', {});
  add('promptinit', {});
  add('prompt', { args: 'テーマ? 引数*', opts: o('-l, -p, -c, -h, -s') });
  add('zcompile', { args: 'ファイル:path 中に入れるもの:path*', opts: o('-U, -R, -M, -c, -a, -m, -t, -z, -k') });
  add('bindkey', { args: 'キー 動き*', opts: o('-e, -v, -a, -M =v, -s, -r, -L, -l, -d, -D, -A, -N, -m, -p, -R') });
  add('zle', { style: 'posix', args: '操作 引数*', opts: o('-N, -l, -D, -A, -C, -R, -M, -U, -K, -F, -I, -L, -a, -c, -w') });
  add('vared', { args: '変数', opts: o('-p =v, -c, -r =v, -a, -A, -h, -e, -g, -t =v, -M =v, -m =v, -i =v, -f =v') });
  add('print', { dashIs: '-', args: '文字*', opts: o('-l, -r, -n, -P, -u =v, -N, -c, -C =v, -a, -o, -O, -i, -m, -D, -s, -S, -z, -p, -R, -b, -f =v, -v =v, -x =v, -X =v, -') });
  add('whence', { args: '名前+', opts: o('-v, -w, -a, -p, -c, -f, -m, -s, -S, -x =v') });
  add('where', { args: '名前+', opts: o('-w, -p, -m, -s, -S, -x =v') });
  add('strftime', { args: '形 秒数? ナノ秒?', opts: o('-s =v, -r, -n, -q') });
  add('integer', { args: '変数か変数=値:assign*', opts: o('-i, -g, -x, -r, -l, -u, -H, -h, -t, -p, -L, -R, -Z') });
  add('float', { args: '変数か変数=値:assign*', opts: o('-F, -E, -g, -x, -r, -l, -u, -H, -h, -t, -p, -L, -R, -Z') });
  add('private', { args: '変数か変数=値:assign*', opts: o('-a, -A, -i, -F, -E, -U, -g, -x, -r, -l, -u, -H, -h, -t, -p, -L, -R, -Z') });
  add('noglob', { style: 'posix', nest: 0, args: '実行するコマンド:cmd' });
  add('nocorrect', { style: 'posix', nest: 0, args: '実行するコマンド:cmd' });
  add('rehash', { opts: o('-f, -d') });
  add('unhash', { args: '名前+', opts: o('-a, -f, -s, -d, -m') });
  add('disable', { args: '名前*', opts: o('-a, -f, -r, -s, -p, -m') });
  add('limit', { args: '種類? 上限?', opts: o('-h, -s') });
  add('unlimit', { args: '種類*', opts: o('-h, -s') });
  add('sched', { style: 'posix', dashOperand: /^-\d+$/, args: '時刻? コマンド:raw*', opts: o('-o') });
  add('ttyctl', { opts: o('-f, -u') });
  add('chdir', { fail: (/** @type {any} */ info) => (info.operands.length > 1 && !info.operands.some((/** @type {any} */ o) => o.word.dynamic || o.word.glob) ? '移る先を 2 つ以上書いているので、エラーになり、移らない' : ''), dashOperand: /^-$/, args: '移る先:path?', opts: o('-L, -P') });
  add('bye', { args: '終了コード?' });
  add('getln', { args: '変数+', opts: o('-A, -e, -E') });
  add('pushln', { args: '文字*' });
  add('zselect', { args: '番号*', opts: o('-t =v, -r, -w, -e, -a =v, -A =v') });
  add('zmv', { args: '元の名前の形 新しい名前の形', opts: o('-n, -v, -i, -f, -w, -W, -s, -Q, -q, -C, -L, -M, -p =v, -P =v, -o =v') });
  add('zcp', { args: '元の名前の形 新しい名前の形', opts: o('-n, -v, -i, -f, -w, -W, -s, -Q, -q, -C, -L, -M, -p =v, -P =v, -o =v') });
  add('zln', { args: '元の名前の形 新しい名前の形', opts: o('-n, -v, -i, -f, -w, -W, -s, -Q, -q, -C, -L, -M, -p =v, -P =v, -o =v') });
  add('zargs', { style: 'posix', args: '渡すもの:raw*', opts: o('-n =v, -P =v, -p, -t, -r, -l, -i, -I =v, -s =v, -x') });
  for (const n of '[ systemd-detect-virt grub-install grub2-install grub-mkconfig grub2-mkconfig update-grub update-initramfs wl-copy wl-paste xdg-open aa-status aa-enforce aa-complain notify-send add-zsh-hook add-zle-hook-widget'.split(' ')) root.CommandDict.QUIET.add(n);
})(typeof window !== 'undefined' ? window : globalThis);
