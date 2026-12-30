/*
 * 取り返しのつかない操作（danger）と、気を付けたほうがよい操作（caution）を、コマンドごとに知らせる。
 * PowerShell 版と同じファイル。文は Linux の言葉で書き、PowerShell 版は、出すときに「フォルダー」などに言い換える。
 * 片方の版だけの注意は、CommandRisk.own に入れた関数で足す（PowerShell 版の unix-own.js）
 *
 * check(x)        集めたコマンドを調べて、x.add に知らせる
 * warnings(src)   文字列を読んで、注意の { level, text } を返す
 */
(function (root) {
  'use strict';

  const { C } = root.ShellScan;
  // 止めると、離れた所からつながらなくなることのあるサービス
  const LINK = /^(?:sshd?|network|networking|NetworkManager|systemd-networkd|firewalld)(?:\.service|\.socket)?$/;
  const DEVICE = root.ShellScan.DISK;
  const SYSTEM = /^\/(?:\*|(?:bin|boot|dev|etc|home|lib|lib64|opt|proc|root|run|sbin|srv|sys|usr|var)(?:\/\*?)?)?$/;
  const OPEN = 'このマシンを使うほかの人も、読んだり、書き換えたり、実行したりできるようになります。自分だけなら 700、ほかの人は読むだけなら 755 のように、必要な分だけ付けるほうが安全です';
  // ほかの人のホームディレクトリ
  const THEIRS = /^(?:\/home\/|~(?=[a-zA-Z_]))([\w.-]+)\/?$/;
  const HOME = /^(?:~|\$HOME|\$\{HOME\}|"\$HOME"|"\$\{HOME\}")\/?\*?$/;

  // 文の中のオプション名もコードの書体にする。ハイフンの所で行が分かれるのも防ぐ
  const markOptions = (text) => text.replace(/\u0001[^\u0002]*\u0002|(^|[^\w-])(--?[A-Za-z0-9][\w-]*)/g, (m, before, name) => (name ? before + C(name) : m));

  // マシンを止めるコマンドの注意。どうなるかは、コマンドによって違う
  /** @param {string} how */
  const stopNote = (how) => `マシンが${how === 'reboot' ? '再起動して' : '止まって'}、使っている人の作業も途中で切れます。先に ${C('who')} で、使っている人がいないかを確かめてください${how === 'reboot' ? '' : how === 'halt' ? '。電源は入ったままで、離れた所からは起動し直せないことがあります' : '。離れた所からは、電源を入れ直せないことがあります'}`;

  // tar は、テープに書き込むための道具なので、テープには伝えない
  const wipes = (/** @type {string} */ to) => `${root.ShellScan.media(to)} ${C(to)} に直接書き込みます。中のデータは失われます${root.ShellScan.media(to) === 'テープ' ? '' : '。lsblk で、相手が正しいか確かめてください'}`;
  // SQL の 1 文の注意
  /** @param {string} part @param {(level: string, text: string) => void} add */
  function sqlRisk(part, add) {
    const m = /^(drop\s+(?:database|schema|table)|truncate)\b/i.exec(part);
    if (m) add('danger', `${C(m[1].replace(/\s+/g, ' ').toUpperCase())} で消したデータは元に戻せません。先に、バックアップがあるかを確かめてください`);
    else if (/^(?:delete|update)\b/i.test(part) && !/\bwhere\b|\blimit\b/i.test(part)) add('danger', /^delete/i.test(part) ? 'WHERE がないので、テーブルのすべての行が消えます。先に同じ条件の SELECT で、対象の行を確かめてください' : 'WHERE がないので、テーブルのすべての行が書き換わります。先に同じ条件の SELECT で、対象の行を確かめてください');
  }

  /** @param {{ asts: ShellScript[], src: string, commands: FoundCommand[], values: () => any, infoOf: (node: any) => CommandInfo, add: (level: string, node: any, message: string) => void, at: (c: FoundCommand | null) => void }} x */
  function check(x) { root.CommandList.expand(x, checkAll); }
  /** @param {{ asts: ShellScript[], src: string, commands: FoundCommand[], values: () => any, infoOf: (node: any) => CommandInfo, add: (level: string, node: any, message: string) => void, at: (c: FoundCommand | null) => void, skip?: (c: FoundCommand) => boolean, temp?: () => any }} x */
  function checkAll({ asts, src, commands, values, infoOf, add: put, at, skip = () => false, temp }) {
    // --dry-run などで試すだけのコマンドか。書き間違いと、> で書き込むものは、そのときも伝える
    let trial = false;
    const add = (/** @type {string} */ level, /** @type {any} */ node, /** @type {string} */ message) => { if (!trial || level === 'pitfall' || node && node.op) put(level, node, message); };
    const tell = add;
    const isTemp = temp ? temp() : root.TempDir.of(asts, commands, src);
    // rm -rf $(echo /) の / のように、渡る言葉が分かるものの中から、re に合うもの
    const sent = (/** @type {any} */ w, /** @type {any} */ c, /** @type {RegExp} */ re) => (w.dynamic ? values().places(w, c).find((/** @type {string} */ t) => re.test(t)) : undefined);
    // 書き込む先がディスクなら、その名前
    const disk = (/** @type {any} */ w, /** @type {any} */ c, shown = w.text) => { const to = values().places(w, c).find((/** @type {string} */ t) => DEVICE.test(t)); return to === w.value ? shown : to; };

    // tar cf - d > /dev/st0 のように、まとめたものをテープに書くのは、ふつうの使い方
    const archive = (/** @type {string} */ to, /** @type {any} */ c) => root.ShellScan.media(to) === 'テープ' && [c, ...(c.group || [])].some((/** @type {any} */ g) => /^(?:g|bsd|s)?tar$|^(?:cpio|pax|dump|xfsdump)$/.test(g.info.name || ''));

    for (const c of commands) {
      // 実行しても動かないものに、注意は要らない
      if (c.dead && !c.info.foreign || skip(c)) continue;
      const { info, node } = c;
      at(c);
      trial = Boolean(root.CommandDict.trialOf(info));
      const has = (/** @type {string[]} */ ...keys) => info.opts.some((o) => keys.some((k) => o.name === k || o.opt.names.includes(k)));
      const words = info.operands.map((o) => o.word);
      // xargs rm の rm は、受け取ったものも引数になる
      const passed = /** @type {any} */ (info).given ? /** @type {any} */ (info).given.operands.map((/** @type {any} */ o) => o.word).filter((/** @type {any} */ w) => w.hole).map((/** @type {any} */ w) => ({ ...w, start: node.start, end: node.end })) : [];
      const sub = info.path.map((s) => s.name).join(' ');
      // rm() { … } のように、同じ名前で作った関数を動かすときは、中のコマンドのほうで知らせる
      const name = info.func ? null : info.name;
      // コマンドの名前に * などがあると、そこにあるファイルの名前に置き換わる
      if (info.nameWord && info.nameWord.glob && info.nameWord.text[0] !== '!' && !info.func && !info.alias) add('caution', info.nameWord, `${C(info.nameWord.text)} は、合うファイルがあると、その名前に置き換わってから動きます。そこにあるファイルしだいで、思わぬコマンドが動くことがあります`);
      // 辞書ではサブコマンドを引数として書いているコマンドの、はじめの引数
      const verb = words[0] ? words[0].value : '';
      // 使い方や版を表示するだけのときは、何も起きない
      if (info.items.some((i) => i.type === 'unknown' && /^--(?:help|version)$/.test(i.name))) continue;
      // xargs sudo rm のように、間に sudo などがあっても、xargs や find から呼ばれたものとして見る
      let caller = c.parent;
      while (caller && caller.parent && /^(?:sudo|doas|env|nice|ionice|nohup|time|command|busybox)$/.test(caller.info.name || '')) caller = caller.parent;
      const viaXargs = caller && caller.info.name === 'xargs';
      root.RiskRules.check({ c, node, info, name: name || '', sub, words, has, places: (/** @type {any} */ w) => values().places(w, c), add });
      if (api.own) api.own({ c, inside: root.CommandInnerRun.inside(), add, has, words, sub, name, values, viaXargs, asts, src, commands });
      // mktemp で作った一時的な場所を消すのは、後始末なので、注意しない
      const cleanup = words.length && words.every((w) => { const v = /^"?\$(?:(\w+)|\{(\w+)(?::?\?[^{}$`]*)?\})"?$/.exec(w.text); return v && isTemp(v[1] || v[2], c); });
      if (name === 'rm' && !cleanup) {
        let hit = false;
        const add = (/** @type {string} */ level, /** @type {any} */ w, /** @type {string} */ text) => { if (level === 'danger') hit = true; tell(level, w, text); };
        const deep = has('-r') || words.some((w) => sent(w, c, /^-[a-zA-Z]*[rR]/));
        const system = (/** @type {any} */ w, /** @type {string} */ t, v = t) => add('danger', w, `${C(t)} は、システムが使っている大事な場所です。中身ごと消すと、${/^\/(?:home|opt|srv)\b/.test(v) ? 'ほかの人のファイルや、あとから入れたものも、すべてなくなります' : 'マシンが動かなくなります'}${v === '/' && !has('--no-preserve-root') ? '（GNU の rm は、/ だけは --no-preserve-root を付けないと消しません）' : ''}`);
        for (const w of [...words, ...passed]) {
          const t = w.text;
          const far = !deep || w.dynamic ? null : values().places(w, c).find((/** @type {string} */ p) => SYSTEM.test(p) && !(w.quoted && p.includes('*')));
          if (far) system(w, far === w.value ? t : far, far);
          else if (deep && HOME.test(t)) add('danger', w, 'ホームディレクトリを中身ごと消します。自分のファイルがすべてなくなります');
          else if (deep && /^"?\$\{?[A-Za-z_]\w*\}?"?\/["*]*/.test(t) && !/:\?/.test(t) && !values().filled((/\w+/.exec(t) || [''])[0], c)) add('danger', w, `変数が空だと、${C(t)} は / から始まる場所になり、関係のないファイルまで消します。${C('${変数:?}')} と書くと、空のときに止まります`);
          else if (deep && /^(?:\.|\.\/|\*|\.\/\*)$/.test(w.value) && !w.quoted && (w.glob || !/\*/.test(w.value))) add('danger', w, '今いるディレクトリの中身をすべて消します。先に pwd と ls で、場所と中身を確かめてください');
          else if (deep && w.dynamic) {
            const own = sent(w, c, SYSTEM);
            if (own) system(w, own); else if (sent(w, c, HOME)) add('danger', w, 'ホームディレクトリを中身ごと消します。自分のファイルがすべてなくなります');
          }
        }
        const pure = words.filter((w) => w.value !== '{}');
        // xargs rm や parallel rm ::: a のように、外側のコマンドが引数を足すもの。sudo rm は、何も足さない。sh -c '…' やエイリアスの中には、外側の引数は足されない
        const given = () => { for (let p = caller; p && !p.info.nested.some((/** @type {any} */ n) => n.type === 'script'); p = p.parent) if (/^(?:xargs|find|fd|parallel)$/.test(p.info.name || '') || p.info.func) return true; return false; };
        if (!hit) {
          if (!words.length && !given()) { /* 引数のない rm は、何も消さない */ }
          else if (deep) add('danger', node, `ディレクトリを中身ごと消します。ごみ箱には入らず、元に戻せません${pure.length ? '。先に ls で、消えるものを確かめてください' : ''}`);
          else if (viaXargs || (caller && caller.info.name === 'find')) add('danger', node, 'まとめて消します。元に戻せません。先に rm を ls に変えて、対象を確かめてください');
          else add('caution', node, '消したファイルはごみ箱に入らず、元に戻せません');
        }
      }

      if (name === 'tmux' && /^kill-(?:server|session)$/.test(sub) && !has('-C')) add('caution', node, `${sub === 'kill-server' ? 'すべてのセッション' : has('-a') ? 'ほかのすべてのセッション' : 'そのセッション'}で動いているコマンドも、途中で終わります。${C('tmux ls')} で、動いているセッションを先に確かめてください`);
      if (name === 'find') {
        const i = info.opts.findIndex((o) => o.key === '-delete');
        if (i >= 0) {
          // -o や ) より後ろは、別の条件
          const all = info.items.slice(info.items.indexOf(info.opts[i]) + 1);
          const stop = all.findIndex((/** @type {any} */ x) => x.type === 'findsym' && /^(?:\)|,)$/.test(x.word.value) || /^-or?$/.test(x.key || ''));
          const after = (stop < 0 ? all : all.slice(0, stop)).filter((/** @type {any} */ x) => x.type === 'opt').find((/** @type {any} */ o) => /^-(?:i?name|type|[mca]?(?:time|min)|size|i?path|i?regex|user|group|perm|newer|empty)$/.test(o.key));
          const before = info.opts.slice(0, i).some((o) => /^-(?:i?name|type|[mca](?:time|min)|size|i?path|i?regex|user|group|perm|newer|empty|nouser|links|samefile)$/.test(o.key));
          if (after) add('danger', info.opts[i], `-delete より後ろの条件（${C(after.name)}）は、消したあとに調べるので効きません。-delete は最後に書いてください`);
          else if (!before) add('danger', info.opts[i], '条件がないので、中身をすべて消します');
          else add('danger', info.opts[i], '見つけたものを消します。元に戻せません。先に -delete を外して、対象を確かめてください');
        }
      }

      if (name === 'dd') {
        // 2 つ以上書くと、最後のものだけが使われる
        const of = info.opts.filter((o) => o.key === 'of').pop();
        const to = of && disk(root.VarValues.optWord(of), c, of.valueText);
        if (of && to && !archive(to, c)) add('danger', of, wipes(to).replace('データは', 'データはすべて'));
      }
      if ((name === 'cp' && words.length > 1) || name === 'tee') {
        for (const w of name === 'cp' ? words.slice(-1) : words) { const to = disk(w, c); if (to) add('danger', w, wipes(to)); }
      }
      // tar -cf /dev/sda や curl -o /dev/sda のように、オプションの値で渡すもの
      const feeds = /^(?:bsd|g)?tar$/.test(name || '') && has('-c', '-r', '-u') ? '-f' : name === 'curl' || name === 'sort' ? '-o' : name === 'wget' ? '-O' : '';
      if (feeds) for (const o of info.opts) if (o.key === feeds && o.valueWord) { const to = disk(root.VarValues.optWord(o), c, o.valueText); if (to && !(root.ShellScan.media(to) === 'テープ' && /tar$/.test(name || ''))) add('danger', o, wipes(to)); }
      if (name === 'uniq' && info.operands[1]) { const w = info.operands[1].word; const to = disk(w, c); if (to) add('danger', w, wipes(to)); }
      if (name === 'mv' && words.length > 1 && disk(words[words.length - 1], c)) add('danger', words[words.length - 1], `ディスクに書き込むのではなく、ディスクを使うための特別なファイル ${C(disk(words[words.length - 1], c) || '')} が、普通のファイルに置き換わります`);
      if (name === 'mv' && words.length === 2 && words[1].value === '/dev/null') add('danger', words[1], `捨てるつもりなら rm を使ってください。root で動かすと、${C('/dev/null')} が普通のファイルに置き換わり、出力を捨てる先として使えなくなります`);
      if (/^mkfs(?:\.|$)|^(?:mkswap|mke2fs|mkntfs|blkdiscard)$/.test(name || '') && !info.opts.some((o) => o.key === '-n' && o.value === null) && !(name === 'mkfs.xfs' && has('-N')) && !(name === 'mkswap' && info.operands.length && info.operands.every((o) => o.word && !o.word.dynamic && !/^\/dev\//.test(o.word.value)))) add('danger', node, 'ディスクの中のデータはすべて失われます。lsblk で、相手が正しいか確かめてください');
      if (name === 'hdparm' && has('--security-erase', '--security-erase-enhanced')) add('danger', node, 'ディスクの中のデータはすべて失われます。lsblk で、相手が正しいか確かめてください');
      if (name === 'wipefs' && has('-a') && !has('-n')) add('danger', node, 'ファイルシステムの種類を示す情報が消えて、中のデータを読めなくなります。lsblk で、相手が正しいか確かめてください');
      if (name === 'parted' && words.some((w) => /^(?:mklabel|mktable)$/.test(w.value))) add('danger', node, 'ディスクのパーティションの一覧を新しく作り直すので、中のデータを読めなくなります。lsblk で、相手が正しいか確かめてください');
      if (name === 'sgdisk' && has('-Z', '-z', '-o')) add('danger', node, 'パーティションの情報が消えて、中のデータを読めなくなります。lsblk で、相手が正しいか確かめてください');
      if (name === 'pvremove' && !has('-t')) add('danger', node, 'LVM の情報（ラベル）が消えます。中のデータを使っていないか、先に pvs で確かめてください');
      if (/^(?:lvreduce|vgremove)$/.test(name || '') && !has('-t')) add('danger', node, name === 'vgremove' ? 'ボリュームグループの中の論理ボリュームと、中のデータは元に戻せません' : `小さくした分のデータは元に戻せません。${has('-r') ? '' : '先に中のファイルシステムを小さくするか、-r を付けてください。'}先にバックアップを取ってください`);
      if (name === 'xfs_repair' && has('-L')) add('danger', node, '変更の記録を捨てるので、書きかけのデータが失われます。ほかの方法で直らないときだけ使ってください');
      if (name === 'deluser' && has('--remove-all-files')) add('danger', node, 'ホームディレクトリの外も含めて、そのユーザーのファイルをすべて消します。元に戻せません');
      if (name === 'rmmod' && has('-f')) add('danger', node, '使われているカーネルモジュールを無理に外すと、マシンが止まることがあります');
      if (name === 'xhost' && words.some((w) => w.value === '+')) add('danger', node, 'ネットワークの先からも、画面やキーの入力を見られるようになります');
      if (name === 'virsh' && words[0] && words[0].value === 'undefine' && (has('--remove-all-storage', '--storage') || words.length > 2)) add('danger', node, '仮想マシンの設定だけでなく、ディスクも中身ごと消します。元に戻せません。先に virsh domblklist で、消えるディスクを確かめてください');
      if (name === 'virsh' && words[0] && words[0].value === 'destroy' && !has('--graceful')) add('caution', node, '電源を抜くのと同じ止め方なので、書きかけのデータが失われることがあります。普段は virsh shutdown を使ってください');
      if (name === 'shred') add('danger', node, '中身を上書きするので、元に戻せません');
      // -n や mkpart は、区切りを足すか変える。sfdisk は、一覧を丸ごと書き直す
      const looks = node.words.some((/** @type {any} */ w) => /^(?:-[lxsdJgFpVT]|--(?:list|list-details|list-free|list-types|dump|json|show-\S+|print|verify|getsz|version))$/.test(w.value));
      if (name === 'sfdisk' && words.length && !looks && !has('-n', '--no-act')) add('danger', node, 'ディスクのパーティションの一覧を書き直すので、中のデータを読めなくなることがあります。lsblk で、相手が正しいか確かめてください');
      if ((name === 'fdisk' || name === 'gdisk') && !looks && words.length || name === 'sgdisk' && node.words.some((/** @type {any} */ w) => /^(?:-[ndtGR]\S*|--(?:new|delete|typecode|load-backup|replicate|mbrtogpt)\b.*)$/.test(w.value)) || name === 'parted' && !words.some((w) => /^mk(?:label|table)$/.test(w.value)) && words.some((w) => /^(?:mkpart|rm|resizepart|rescue)$/.test(w.value))) add('caution', node, 'パーティションを変えると、中のデータを失うことがあります');
      if (name === 'truncate' && !info.opts.some((o) => o.key === '-s' && /^[+>%]/.test(o.value || ''))) add('caution', node, '縮めた分の中身は元に戻せません');

      if ((name === 'chmod' || name === 'chown') && has('-R')) {
        const t = info.operands.filter((o) => o.role && o.role.name === '対象').find((o) => (o.word.dynamic ? sent(o.word, c, SYSTEM) : SYSTEM.test(o.word.value)));
        const own = t && (sent(t.word, c, SYSTEM) || t.word.value);
        if (t && own) add('danger', t, `${C(t.word.dynamic ? own : t.word.text)} の中身すべての${name === 'chmod' ? '権限' : '所有者'}が変わ${/^\/(?:home|opt|srv)\b/.test(own) ? 'ります' : 'り、マシンが動かなくなることがあります'}。元の状態には、簡単には戻せません`);
      }
      if (name === 'chown' && has('-R')) {
        // 自分のものに戻すのは、よくある使い方。持ち主の名前がディレクトリの名前と違うときだけ知らせる
        const to = String((info.operands.find((o) => o.role && o.role.name !== '対象') || { word: { value: '' } }).word.value).split(/[:.]/)[0];
        // ~ は誰のものかが分からないので、root などのときだけ
        const t = to && !/[$`]/.test(to) && info.operands.find((o) => o.role && o.role.name === '対象' && (HOME.test(o.word.text) && /^(?:root|0|nobody|www-data|nginx|apache|daemon|bin)$/.test(to) || THEIRS.test(o.word.value) && /** @type {any} */ (THEIRS.exec(o.word.value))[1] !== to));
        if (t) add('caution', t, `${C(t.word.text)} の中身すべての所有者が変わります。元のユーザーは、鍵や設定を読めなくなり、ログインできなくなることがあります`);
      }
      if (name === 'mv') for (const o of info.operands.slice(0, has('-t') ? undefined : -1)) {
        const own = HOME.test(o.word.text) && !/\*$/.test(o.word.text);
        if (own || THEIRS.test(o.word.value) && !/^~root\b/.test(o.word.value)) add(own ? 'danger' : 'caution', o, `ホームディレクトリ ${C(o.word.text)} がなくなります。ログインや、設定を読むプログラムが、動かなくなることがあります`);
      }
      if (name === 'umount') for (const o of info.operands) if (SYSTEM.test(o.word.value) && !/^\/(?:home|opt|srv|root)\b|\*/.test(o.word.value)) add(has('-l', '-f') ? 'danger' : 'caution', o, `${C(o.word.text)} は、動いているシステムが使っています。${has('-l', '-f') ? '無理に外すと、マシンが動かなくなることがあります' : 'ふつうは「使用中」というエラーになります。外せたときは、マシンが動かなくなることがあります'}`);
      // 権限を決めて、置いたり作ったりするもの
      if (name === 'install' || name === 'mkdir') { const o = info.opts.find((x) => x.key === '-m' && /^0?[0-7]?777$|^(?:a|ugo)?=?\+?rwx$/.test(x.value || '')); if (o) add('caution', o, OPEN); }
      if (name === 'chmod') {
        const s = info.operands.find((o) => o.role && o.role.name === '権限');
        if (s && (/^0?[4-7][0-7]{3}$/.test(s.word.value) || /(?:^|,)(?:[ugoa]*[ua][ugoa]*|)[+=][rwxXt]*s/.test(s.word.value))) add('caution', s, `setuid を付けると、誰が動かしても、所有者の権限で動きます。所有者が root のプログラムに付けると、誰でも管理者の権限で動かせます`);
        const m = info.operands.find((o) => o.role && o.role.name === '権限');
        if (m && /^0?[0-7]?777$|^(?:a|ugo)?[+=]rwx$/.test(m.word.value)) add('caution', m, OPEN);
        else if (m && (/^0?[0-3]?[0-7][0-7][2367]$/.test(m.word.value) ? !/^0?1/.test(m.word.value.padStart(4, '0')) : /(?:^|,)(?:[ugoa]*[oa][ugoa]*)?[+=][rwxXst]*w/.test(m.word.value) && !/^\+/.test(m.word.value))) add('caution', m, 'このマシンを使うほかの人も、書き換えられるようになります。グループの人だけでよければ、g+w のように書けます');
      }

      if (name === 'git') {
        const h = (k) => has(k);
        const lose = `作業中の変更（コミットしていないもの）が消えて、元に戻せません。先に ${C('git diff')} で消えるものを確かめるか、${C('git stash')} で退避してください`;
        if (sub === 'reset' && h('--hard')) add('danger', node, lose);
        if (sub === 'clean' && (h('-f') || h('-i')) && !h('-n')) add('danger', node, 'git add したことのないファイルを消します。元に戻せません。先に -n を付けて、消えるものを確かめてください');
        const refs = sub === 'push' ? words.slice(1).filter((w) => !w.dynamic) : [];
        if (sub === 'push' && !h('-n') && (h('-d') || refs.some((w) => /^\+?:./.test(w.value)))) add('caution', node, 'リモートのブランチが消えます。ほかの人が使っていないか確かめてください');
        if (sub === 'push' && (h('-f') || refs.some((w) => /^\+[^:]/.test(w.value)))) add('danger', node, 'リモートの履歴を置き換えます。ほかの人のコミットが消えることがあります。--force-with-lease のほうが安全です');
        if (sub === 'push' && h('--mirror')) add('danger', node, '手元にないブランチやタグはリモートから消えます');
        if (sub === 'branch' && h('-D')) add('caution', node, `マージしていないコミットがあっても、ブランチを消します。${C('-d')} なら、マージしていないときに止まります`);
        if (sub === 'restore' && (!h('-S') || h('-W')) && !h('-p')) add('danger', node, lose);
        if (sub === 'checkout' && (info.afterDash !== null || (words[0] && words[0].value === '.') || h('-f'))) add('danger', node, lose);
        if (sub === 'stash drop' || sub === 'stash clear') add('caution', node, 'スタッシュに退避した変更は元に戻しにくくなります');
      }

      if (name === 'docker-compose' && sub === 'down' && has('-v')) add('danger', node, 'ボリュームの中のデータ（データベースの中身など）も消えて、元に戻せません');
      if (name === 'lvremove' && !has('-t')) add('danger', node, '領域の中のデータは元に戻せません');
      if (name === 'pvcreate' && !has('-t')) add('danger', node, 'ディスクに入っているデータが使えなくなります。機器の名前が合っているか確かめてください');
      if (name === 'mdadm' && has('-C')) add('danger', node, 'ディスクに入っているデータが使えなくなります。機器の名前が合っているか確かめてください');
      if (name === 'cryptsetup' && words[0] && words[0].value === 'luksFormat') add('danger', node, '入っているデータが消えて、元に戻せません。機器の名前が合っているか確かめてください');
      if (name === 'zpool' && /^(?:create|add|attach|replace)$/.test(sub) && !has('-n')) add('danger', node, 'ディスクに入っているデータが使えなくなります。機器の名前が合っているか確かめてください');
      if (name === 'zpool' && sub === 'destroy') add('danger', node, 'プールの中のデータ（領域とスナップショットのすべて）が消えます。名前が合っているか、先に zfs list で確かめてください');
      if (name === 'zfs' && sub === 'destroy' && !has('-n')) add('danger', node, `中のデータは元に戻せません。先に ${C('-nv')} を付けて、消えるものを確かめてください`);
      if (name === 'zfs' && sub === 'rollback') add('danger', node, 'スナップショットを取ったあとの変更は、すべて消えて、元に戻せません');
      if (name === 'zfs' && sub === 'receive' && has('-F') && !has('-n')) add('danger', node, '受け取る側だけにある変更やスナップショットは消えます');
      if (name === 'borg' && /^(?:delete|prune)$/.test(sub) && !has('-n')) add('danger', node, `消したバックアップは元に戻せません。先に ${C('--dry-run --list')} を付けて、消えるものを確かめてください`);
      if (name === 'dotnet' && sub === 'ef' && words[0] && words[0].value === 'database' && words[1] && words[1].value === 'drop') add('danger', node, 'データベースのデータは元に戻せません。先にバックアップがあるか確かめてください');
      if (name === 'resize2fs' && has('-M')) add('caution', node, 'マウントを外してから進めてください。小さくする前に、バックアップを取ってください');
      if (name === 'keytool' && has('-storepass')) add('caution', node, 'パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります');
      if (name === 'sshpass' && has('-p')) add('caution', node, 'パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります。鍵を使うほうが安全です');
      if (name === 'nmap' && !has('--iflist', '-sL', '--script-updatedb') || name === 'ab' || name === 'iperf3' && !has('-s')) add('caution', node, '許可のない相手に使うと、攻撃とみなされることがあります。自分のマシンか、許可をもらった相手だけに使ってください');
      if (name === 'gpasswd' && has('-M')) add('caution', node, '書いていないユーザーはグループから外れます');
      if (name === 'sysctl' && words.some((w) => /=/.test(w.value))) add('caution', node, `再起動すると元に戻ります。残すには ${C('/etc/sysctl.d/')} のファイルに書きます`);
      if (name === 'docker' || name === 'podman' || name === 'nerdctl') {
        if (/^(?:system|volume|image|container|network) prune$/.test(sub)) {
          const vol = has('--volumes') || sub === 'volume prune';
          const image = has('-a') ? 'どのコンテナも使っていないイメージのすべて' : '名前のないイメージ';
          const gone = { system: `止まっているコンテナ、使っていないネットワーク、${image}`, container: '止まっているコンテナ', image, network: '使っていないネットワーク', volume: '使っていないボリューム' }[/** @type {'system'} */ (sub.split(' ')[0])];
          const lost = vol ? 'ボリュームの中のデータ（データベースの中身など）は元に戻せません' : /^(?:system|container)/.test(sub) ? 'コンテナの中に書いたデータは元に戻せません' : /^image/.test(sub) ? 'イメージは、もう一度使うときに、取ってくるか作り直すことになります' : '';
          const look = { system: 'docker ps -a', container: 'docker ps -a', image: 'docker images', network: 'docker network ls', volume: 'docker volume ls' }[/** @type {'system'} */ (sub.split(' ')[0])];
          add(vol ? 'danger' : 'caution', node, `${gone}${vol && sub !== 'volume prune' ? 'と、使っていないボリューム' : ''}が消えます。${lost ? `${lost}。` : ''}先に ${C(look.replace('docker', name))} で確かめてください`);
        }
        // podman rm -a と、docker rm $(docker ps -aq)
        const rm = /^(?:container )?rm$/.test(sub), rmi = /^(?:rmi|image rm)$/.test(sub);
        // $(docker ps -aq) は、すべて。$(docker ps -q) は、動いているものだけ。-f がなければ、動いているものは消せない
        // docker ps -aq | xargs docker rm -f も、同じ
        const line = viaXargs ? caller.group || [] : [];
        const before = line[line.findIndex((/** @type {any} */ g) => g.node === caller.node) - 1];
        const piped = before && !words.length && /^(?:docker|podman|nerdctl)$/.test(before.info.name || '') ? /^(?:docker|podman|nerdctl)\s+(ps|images|(?:container|image)\s+ls)((?:\s[^|;]*)?)$/.exec(before.node.words.map((/** @type {any} */ w) => w.text).join(' ')) : null;
        const every = (/** @type {RegExpExecArray | null | undefined} */ m) => m && /\s-(?:[a-z]*q|-quiet)/.test(m[2]) && !/\s-(?:[a-z]*[fnl]|-filter|-last|-latest)/.test(m[2]);
        const inline = words.map((w) => (w.dynamic ? /^"?(?:\$\(|`)\s*(?:sudo\s+)?(?:docker|podman|nerdctl)\s+(ps|images|(?:container|image)\s+ls)(\s[^|;]*)[)`]"?$/.exec(w.text) : null)).find(every);
        const from = inline || (every(piped) ? piped : null);
        const all = name === 'podman' && has('-a') || from && (rmi || /\s-(?:[a-z]*a|-all\b)/.test(from[2]));
        if (rm && (all || from && has('-f'))) add(has('-f') ? 'danger' : 'caution', node, `${all ? `${has('-f') ? '動いているものも止めて、' : ''}コンテナがまとめて消えます` : '動いているコンテナを、すべて止めて消します（止まっているものは残ります）'}。コンテナの中に書いたデータは元に戻せません。先に ${C(`${name} ps${all ? ' -a' : ''}`)} で確かめてください`);
        if (rmi && all) add('caution', node, `イメージがまとめて消えます。もう一度使うときに、取ってくるか作り直すことになります。先に ${C(`${name} images`)} で確かめてください`);
        if (sub === 'volume rm') add('danger', node, 'ボリュームの中のデータは元に戻せません');
        if (sub === 'compose down' && has('-v')) add('danger', node, 'ボリュームの中のデータ（データベースの中身など）も消えて、元に戻せません');
        if (/run$/.test(sub) && has('--privileged')) add('caution', node, 'コンテナから、ホストのほとんどすべてを操作できるようになります');
      }

      if (name === 'redis-cli' || name === 'valkey-cli') {
        const cmd = words[0] ? words[0].value.toUpperCase() : '';
        if (cmd === 'FLUSHALL' || cmd === 'FLUSHDB') add('danger', words[0], `${cmd === 'FLUSHALL' ? 'すべてのデータベース' : 'つないだデータベース'}のキーがすべて消えます。元に戻せません`);
        if (cmd === 'KEYS') add('caution', words[0], `キーが多いと、調べ終わるまで、サーバーがほかの処理を受け付けなくなります。--scan のほうが安全です`);
        if (has('-a')) add('caution', node, `パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります。環境変数 REDISCLI_AUTH${name === 'valkey-cli' ? '（新しい版では VALKEYCLI_AUTH）' : ''} で渡すほうが安全です`);
      }
      /** @type {[Span, string][]} */
      const sqls = /^(?:mysql|mariadb|psql|clickhouse-client)$/.test(name || '') || name === 'duckdb' && has('-c') && !has('-readonly') ? info.opts.filter((o) => (o.key === '-e' || o.key === '-c' || o.key === '-q' && name === 'clickhouse-client') && o.value).map((o) => [o, o.value]) : /^(?:sqlite3|duckdb)$/.test(name || '') && !has('-readonly') ? words.slice(1).map((w) => [w, w.value]) : [];
      const doc = /^(?:mysql|mariadb|psql|sqlite3|sqlplus|duckdb|clickhouse-client)$/.test(name) && !sqls.length && root.ShellParse.docOf(node);
      if (doc) sqls.push([doc.body, doc.body.text]);
      for (const [place, sql] of sqls) {
        for (const part of root.ShellScan.sqlParts(sql, /^m/.test(name || ''))) {
          sqlRisk(part, (/** @type {string} */ level, /** @type {string} */ text) => add(level, place, text));
        }
      }
      if (name === 'mongosh' || name === 'mongo') {
        for (const o of info.opts.filter((q) => q.key === '--eval' && q.value)) {
          if (/\b(?:dropDatabase|drop)\s*\(/.test(o.value)) add('danger', o, '消したデータは元に戻せません。先に、バックアップがあるかを確かめてください');
          else if (/\b(?:deleteMany|remove|updateMany)\s*\(\s*\{\s*\}/.test(o.value)) add('danger', o, `条件がないので、コレクションのすべてのデータが${/updateMany/.test(o.value) ? '書き換わります' : '消えます'}。先に find で、対象のデータを確かめてください`);
        }
      }
      if (name === 'dropdb' || (name === 'mysqladmin' && info.spec.steps(words.map((w) => w.value)).includes('drop'))) add('danger', node, 'データベースのデータは元に戻せません。先にバックアップがあるか確かめてください');
      if (name === 'pg_restore' && has('-c') && has('-d')) add('danger', node, '今あるテーブルなどを消してから戻します。接続先が合っているか確かめてください');
      if (/^mongo(?:restore|import)$/.test(name || '') && has('--drop') && !has('--dryRun')) add('danger', node, `今あるコレクションを消してから${name === 'mongoimport' ? '入れます' : '戻します'}。接続先が合っているか確かめてください`);
      if (name === 'sqlplus' && words[0] && /^[^/@]+\/[^@]/.test(words[0].value)) add('caution', words[0], `パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります。${C(words[0].value.replace(/\/[^@]*/, ''))} のように省くと、聞いてくれます`);
      if (/^(?:mongosh|mongo|mongodump|mongorestore|mongoexport|mongoimport|psql|pg_dump|pg_restore)$/.test(name || '') && [...words.map((w) => w.value), ...info.opts.map((o) => o.value)].some((v) => /^(?:mongodb(?:\+srv)?|postgres(?:ql)?):\/\/[^/@\s:]+:[^/@\s]+@/.test(v || ''))) add('caution', node, '接続先の URL にパスワードを書くと、履歴に残り、同じマシンのほかの人から見えることがあります');

      if (name === 'kubectl') {
        if (sub === 'delete' && !has('--dry-run')) add(has('--all') || words.some((w) => /^(?:ns|namespaces?|pvc|persistentvolumeclaims?|pv)(?:\/|$)/.test(w.value)) ? 'danger' : 'caution', node, has('--all') ? 'その種類のものがすべて消えます' : words.some((w) => /^(?:ns|namespaces?)(?:\/|$)/.test(w.value)) ? '名前空間の中のものがすべて消えて、元に戻せません' : words.some((w) => /^(?:pvc|persistentvolumeclaims?|pv)(?:\/|$)/.test(w.value)) ? '保存しているデータも消えることがあります' : `接続先が合っているか、先に ${C('kubectl config current-context')} で確かめてください`);
        if (sub === 'config view' && has('--raw')) add('caution', node, '隠してある証明書やパスワードがそのまま表示されます。ほかの人に渡さないでください');
      }
      if (name === 'kubectl' && sub === 'drain' && !has('--dry-run')) add('caution', node, 'そのマシンで動いている Pod がすべて止まります。ほかのマシンに空きがあるか確かめてください');
      if (name === 'terraform' || name === 'tofu') {
        if (sub === 'destroy' || (sub === 'apply' && has('-destroy'))) add('danger', node, `作ったものがすべて消えます。先に ${C('terraform plan -destroy')} で、何が消えるか確かめてください`);
        else if (sub === 'apply' && has('-auto-approve')) add('caution', node, '確かめる所がないので、思わぬものが消えたり作り直されたりしても止められません。先に plan の結果を確かめてください');
      }
      if (name === 'helm' && sub === 'uninstall' && !has('--dry-run')) add('caution', node, 'アプリが止まります。データが消えることもあります');
      if (name === 'gh' && sub === 'repo delete') add('danger', node, '課題やプルリクエストも一緒に消えます');
      if (name === 'badblocks' && has('-w')) add('danger', node, 'ディスクの中のデータはすべて失われます');
      if (name === 'postsuper' && has('-d') && info.opts.some((o) => o.key === '-d' && o.value === 'ALL')) add('danger', node, '待っているメールがすべて消えて、元に戻せません');
      if (name === 'svn') {
        if (sub === 'revert') add('caution', node, '手元の変更を捨てます。元に戻せません');
        if (sub === 'cleanup' && has('--remove-unversioned')) add('danger', node, '管理していないファイルは元に戻せません');
      }
      if ((name === 'jmap' && has('-dump:')) || (name === 'jcmd' && words[1] && words[1].value === 'GC.heap_dump')) add('caution', node, '書き出す間は、プログラムが止まります。ファイルはヒープと同じくらい大きくなり、パスワードなどが入っていることもあります');

      if (name === 'crontab' && has('-r')) add('danger', node, has('-u') ? 'そのユーザーの cron の予定がすべて消えます。先に crontab -l の結果を保存しておいてください' : 'cron の予定がすべて消えます。先に crontab -l の結果を保存しておいてください（-e と打ち間違えやすいので、気を付けてください）');
      if (name === 'userdel' && has('-r')) add('danger', node, 'ホームディレクトリの中身も消えて、元に戻せません');
      if (name === 'usermod' && has('-G') && !has('-a') && !has('-r')) add('danger', node, '-a がないので、書いていないグループ（sudo など）から外れます。加えるだけなら -aG と書いてください');
      if ((name === 'kill' || name === 'pkill' || name === 'killall') && info.signal && /^(?:9|(?:SIG)?KILL)$/i.test(info.signal)) add('caution', node, '書きかけのデータを保存するなどの後始末をせずに終わるので、データが壊れることがあります。先に、番号なしの kill（TERM）を試してください');
      if (name === 'kill' && words.some((w) => w.value === '-1')) add('danger', node, '自分が止められるプロセスのすべてに、シグナルを送ります');
      if (/^(?:shutdown|reboot|poweroff|halt)$/.test(name || '') && !has('-c') && !has('-k')) add('caution', node, stopNote(name === 'reboot' || has('-r', '--reboot') ? 'reboot' : (name === 'halt' && !has('-p')) || has('-H') ? 'halt' : 'off'));
      if (name === 'systemctl' && /^(?:poweroff|reboot|halt)$/.test(sub) && !has('--dry-run')) add('caution', node, stopNote(sub === 'poweroff' ? 'off' : sub));
      if (name === 'systemctl' && node.words.some((/** @type {any} */ w) => w.value === 'kexec')) add('caution', node, stopNote('reboot'));
      if (/^(?:init|telinit)$/.test(name || '') && /^[06]$/.test(verb)) add('caution', node, stopNote(verb === '6' ? 'reboot' : 'off'));
      if (name === 'systemctl' && /^(?:stop|disable|mask)$/.test(sub) && words.some((w) => LINK.test(w.value)) || name === 'service' && LINK.test(verb) && words[1] && words[1].value === 'stop') add('danger', node, '離れた所からつないでいると、つながらなくなることがあります');
      if ((name === 'iptables' || name === 'ip6tables') && (has('-F') || has('-P'))) add('danger', node, '離れた所からつないでいると、つながらなくなることがあります');
      if (name === 'rsync' && info.opts.some((o) => o.opt && o.opt.names.some((/** @type {string} */ n) => /^--delete/.test(n))) && !has('-n')) add('danger', node, 'コピー元にないファイルはコピー先から消えます。先に -n を付けて、何が消えるか確かめてください');
      if (name === 'gpg' && has('--delete-secret-keys', '--delete-secret-and-public-key')) add('danger', node, '秘密鍵を消すと、その鍵で暗号化したものを元に戻せなくなります。先に --export-secret-keys で書き出して、保存しておいてください');
      if (name === 'firewall-cmd' && has('--panic-on', '--complete-reload', '--reset-to-defaults')) add('danger', node, '離れた所からつないでいると、つながらなくなることがあります');
      if (name === 'rclone' && !has('-n')) {
        if (verb === 'sync') add('danger', node, 'コピー元にないファイルはコピー先から消えます。先に --dry-run を付けて、何が消えるか確かめてください');
        if (verb === 'purge' || verb === 'delete') add('danger', node, '中のファイルがすべて消えます。先に --dry-run を付けて、何が消えるか確かめてください');
      }
      if (name === 'restic' && verb === 'forget' && has('--prune') && !has('-n')) add('caution', node, '選ばれなかったバックアップが消えます。先に --dry-run を付けて、何が消えるか確かめてください');
      if (name === 'vagrant' && verb === 'destroy') add('danger', node, '仮想マシンが中のデータごと消えます');
      if (name === 'ufw' && verb === 'enable' && !has('--dry-run')) add('caution', node, `ssh でつないでいるなら、先に ${C('ufw allow ssh')} で通しておいてください。つながらなくなることがあります`);
      if (/^(?:ssh|scp|sftp)$/.test(name || '') && info.opts.some((o) => o.key === '-o' && /^StrictHostKeyChecking[= ]\s*(?:no|off)$/i.test(o.value || ''))) add('caution', node, `相手が本物かを確かめずにつなぐので、偽物でも気づけません。初めての相手だけ受け入れるなら、${C('StrictHostKeyChecking=accept-new')} と書けます`);
      if (name === 'zip' && has('-m')) add('caution', node, 'まとめたあとで、元のファイルを消します');
      if (name === 'curl' && has('-k')) add('caution', node, 'サーバーの証明書を確かめないので、相手が偽物でも気づけません');
      if (name === 'wget' && has('--no-check-certificate')) add('caution', node, 'サーバーの証明書を確かめないので、相手が偽物でも気づけません');
      if ((name === 'curl' && info.opts.some((o) => o.key === '-u' && /:./.test(o.value || ''))) || (name === 'gpg' && has('--passphrase')) || (name === 'wget' && has('--password')) || (name === 'docker' && sub === 'login' && has('-p')) || ((name === 'zip' || name === 'unzip') && has('-P')) || (/^(?:mysql|mariadb|mongo)/.test(name || '') && info.opts.some((o) => (o.key === '-p' || o.key === '-u') && o.name !== '-u' && o.name !== '--username' && o.value))) add('caution', node, 'パスワードをコマンドに書くと、履歴に残り、同じマシンのほかの人から見えることがあります');
      if (name === 'sed' && info.opts.some((o) => o.key === '-i' && !o.value) && !viaXargs) add('caution', node, `ファイルを直接書き換えます。${C('-i.bak')} と書くと、元のファイルを残せます`);
      if (name === 'apk' && sub === 'del' || name === 'zypper' && sub === 'remove') add('caution', node, '一緒に消えるパッケージの一覧を確かめてから進めてください');
      if (name === 'dnf' || name === 'yum' || name === 'apt' || name === 'apt-get') {
        if (/^(?:purge|autoremove|remove|erase|groupremove|grouperase)$/.test(sub) || sub === 'group' && verb === 'remove') add('caution', node, '一緒に消えるパッケージの一覧を確かめてから進めてください');
      }

      // grep x a | tee a のように、読んでいる途中のファイルに書き込むもの
      if (name === 'tee' && !has('-a')) for (const w of words) if (!w.dynamic && (c.group || []).some((x) => x !== c && x.node !== node && (x.info.operands.some((o) => o.word.value === w.value) || x.node.redirs.some((q) => q.op === '<' && q.target && q.target.value === w.value)) && !/^(?:echo|printf)$/.test(x.info.name))) add('danger', w, `読み終わる前に ${C(w.text)} の中身が空になることがあります。別の名前に書き出してから、置き換えてください`);
      // 出力先が、読んでいるファイルと同じ
      for (const r of node.redirs) {
        // >&ファイル は、&>ファイル と同じ（番号や - のときは、ファイルではない）
        if (!r.target || !(/^(?:>|>\||&>)$/.test(r.op) || root.ShellParse.toBoth(r))) continue;
        const dev = disk(r.target, c);
        if (dev && !archive(dev, c)) add('danger', r, wipes(dev).replace(/。lsblk.*$/, ''));
        const same = c.group || [];
        if (r.target.value !== '/dev/null' && !r.target.dynamic && same.some((x) => x.info.operands.some((o) => o.word.value === r.target.value) || x.node.redirs.some((q) => q.op === '<' && q.target && q.target.value === r.target.value)) && !/^(?:echo|printf)$/.test(name)) add('danger', r, `読む前に ${C(r.target.text)} の中身が空になります。別の名前に書き出してから、置き換えてください`);
      }
    }
    trial = false;

    at(null);
    if (api.blocks) api.blocks({ asts, commands, add });
    root.CommandInnerRun.check({ commands, asts, src, add, C, values, at, skip });
    at(null);

    // その関数が、シェルを終わらせることがあるか
    const quits = (/** @type {string} */ name, /** @type {Map<string, any>} */ all, /** @type {Set<string>} */ seen = new Set()) => {
      if (!all.has(name) || seen.has(name)) return false;
      seen.add(name);
      let out = false;
      root.ShellParse.eachSimple(all.get(name), (s) => { const w = infoOf(s).nameWord; if (w && (w.dynamic || /^(?:exit|exec|set|kill|source|\.|eval)$/.test(w.value) || quits(w.value, all, seen))) out = true; });
      return out;
    };
    // 上から順に見て、必ず自分を呼ぶか。前に return などや、&& や || があれば、決めない。a が b を呼び、b が a を呼ぶ形は、by に、間に入る関数を入れる
    const endless = (/** @type {any} */ body, /** @type {string} */ name, /** @type {Map<string, any>} */ all, /** @type {string[]} */ by, /** @type {Set<string>} */ seen = new Set()) => {
      if (!body || body.type !== 'group' || !body.body) return false;
      for (const item of body.body.items) {
        const cmds = item.node.cmds;
        if (cmds.length === 1 && cmds[0].type === 'simple' && !item.node.coproc) { const w = infoOf(cmds[0]).nameWord; if (w && w.value === name) return true; if (w && all.has(w.value) && !seen.has(w.value)) { seen.add(w.value); by.push(w.value); if (endless(all.get(w.value), name, all, by, seen)) return true; by.pop(); } }
        if (item.op && /^(?:&&|\|\||&)$/.test(item.op.text)) return false;
        // source や eval などの中で抜けるかは、ここからは分からない
        let leaves = cmds.some((/** @type {any} */ x) => root.Jumps.any(root.Jumps.out(x)));
        for (const x of cmds) root.ShellParse.eachSimple({ type: 'script', items: [{ node: { type: 'pipeline', cmds: [x] } }] }, (s) => { const w = infoOf(s).nameWord; if (w && (w.dynamic || /^(?:set|kill|source|\.|eval)$/.test(w.value) || quits(w.value, all))) leaves = true; });
        if (leaves) return false;
      }
      return false;
    };

    // フォーク爆弾。bash -c '…' の中も見る
    /** @type {[FoundCommand | null, any][]} */
    const scripts = [...asts.map((a) => /** @type {[null, any]} */ ([null, a])), ...commands.filter((c) => !c.dead).flatMap((c) => c.info.nested.filter((n) => n.type === 'script').map((n) => /** @type {[FoundCommand, any]} */ ([c, n])))];
    for (const [c, a] of scripts) {
      /** @type {Map<string, any>} */
      const all = new Map();
      /** @type {Set<string>} */
      const told = new Set();
      root.ShellParse.eachFunction(c ? a.ast : a, (/** @type {any} */ f) => { if (f.name) all.set(f.name.value, f.body); });
      root.ShellParse.eachFunction(c ? a.ast : a, (/** @type {any} */ f) => {
        const n = f.name && f.name.value;
        /** @type {string[]} */
        const by = [];
        let calls = 0;
        root.ShellParse.eachSimple(f.body, (s) => { const i = infoOf(s); if (i.nameWord && i.nameWord.value === n) calls++; });
        if (n && calls >= 2) add('danger', c ? c.node : f, '自分自身を呼び続ける関数です。動かすと、プロセスが増え続けて、マシンが動かなくなります');
        // 途中で抜ける所も、条件もなしに自分を呼ぶもの
        else if (n && calls < 2 && !told.has(n) && endless(f.body, n, all, by)) {
          by.forEach((x) => told.add(x));
          add('caution', c ? c.node : f, `関数 ${C(n)} は、やめる条件がないまま${by.length ? `、${by.map(C).join(' と ')} を通して` : ''}自分を呼ぶので、エラーで止まるまで終わりません${root.CommandDict.COMMANDS.has(n) ? `。もとの ${C(n)} を動かすなら、${C(`command ${n}`)} と書いてください` : ''}`);
        }
      });
    }
  }

  /**
   * 注意を集める入れ物。at で、いま調べているコマンドを渡しておくと、引用符の中のコマンドの注意は、外側のコマンドの所に出す。
   * 同じ注意は 1 回だけ。script なら、場所ごとに出す
   * @param {boolean} [script]
   */
  function collector(script = false) {
    /** @type {any[]} */
    const out = [];
    /** @type {Set<string>} */
    const seen = new Set();
    /** @type {FoundCommand | null} */
    let now = null;
    const add = (/** @type {string} */ level, /** @type {any} */ node, /** @type {string} */ message) => {
      const text = markOptions(message);
      // 引用符の中のコマンドは、位置が元の文字とずれるので、外側のコマンドの位置を使う
      let outer = now;
      while (outer && outer.detached && outer.parent) outer = outer.parent;
      if (now && outer && now.detached) node = { start: outer.node.start, end: outer.node.end, detached: outer.detached };
      const key = script ? `${node.start} ${text}` : text;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ level, text, start: node.start, end: node.end, detached: Boolean(node.detached) });
    };
    return { out, add, at: (/** @type {FoundCommand | null} */ c) => { now = c; } };
  }

  // 文字列を読んで、危険と注意だけを、重い順に返す。中で動かすものを読むとき（inner-run.js）と、PowerShell 版が使う。
  // all を付けると、risk.js と inner-run.js で見つけた、間違えやすい書き方も返す
  /** @param {string} src @param {boolean} [all] @param {boolean | null} [zsh] @returns {{ level: string, text: string, start: number, end: number }[]} */
  function warnings(src, all = false, zsh = null) {
    const { out, add, at } = collector();
    try {
      root.CommandList.read(src, (/** @type {any} */ x) => check({ ...x, add, at }), zsh);
    } catch (e) {
      // 入れ子が何千段もあると、読む処理の呼び出しが深くなりすぎて止まる
      if (!(e instanceof RangeError)) throw e;
      return [];
    }
    return [...out.filter((w) => w.level === 'danger'), ...out.filter((w) => w.level === 'caution'), ...(all ? out.filter((w) => w.level === 'pitfall') : [])];
  }

  /** @type {{ check: typeof check, warnings: typeof warnings, collector: typeof collector, sql: typeof sqlRisk, own: ((x: any) => void) | null, blocks: ((x: any) => void) | null }} */
  const api = { check, warnings, collector, sql: sqlRisk, own: null, blocks: null };
  root.CommandRisk = api;
})(typeof window !== 'undefined' ? window : globalThis);
