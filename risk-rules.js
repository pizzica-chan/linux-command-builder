/*
 * コマンドの名前と引数だけで決まる注意の表。risk.js が、コマンド 1 つごとに呼ぶ。PowerShell 版と同じファイル。
 *   ネットワークを切るもの、守る仕組みを弱めるもの、ディスクや起動の仕組みを壊すもの、秘密の入ったファイルを外へ送るもの、
 *   オプションや環境変数の値を、別のコマンドとして動かすもの
 * 変数の値をたどって決めるものは、inner-run.js と fed-run.js に書く
 */
(function (root) {
  'use strict';

  const { C } = root.ShellScan;

  const CUT = '離れた所からつないでいると、つながらなくなることがあります';
  const LSBLK = 'lsblk で、相手が正しいか確かめてください';
  const LOST = `ディスクの中のデータはすべて失われます。${LSBLK}`;
  const OVER = `書き込む先のデータはすべて失われます。${LSBLK}`;
  const KEYS = '鍵が 1 つもなくなると、中のデータを、二度と読めなくなります。先に cryptsetup luksHeaderBackup で、鍵の入っている部分の控えを取ってください';
  const CERT = 'サーバーの証明書を確かめなくなるので、相手が偽物でも気づけません';
  // 守る仕組みのサービス
  const GUARDS = /^(?:apparmor|auditd|fail2ban|clamav-daemon|clamd|usbguard|ossec|wazuh-agent|osqueryd|falcon-sensor|mdatp|ufw|nftables|iptables|rsyslog|systemd-journald)(?:\.service)?$/;
  // 0 にすると、攻撃から守る力が弱くなるカーネルの設定
  const SHIELDS = /^(?:kernel[./](?:randomize_va_space|kptr_restrict|dmesg_restrict|yama[./]ptrace_scope|unprivileged_bpf_disabled|modules_disabled|perf_event_paranoid)|fs[./]protected_\w+|net[./]ipv4[./](?:tcp_syncookies|conf[./][\w*]+[./]rp_filter))$/;
  const WEAK = '攻撃から守る設定が弱くなります。調べものが終わったら、元の値に戻してください';

  // -A INPUT -j DROP のように、相手やポートで絞らずに、すべての通信を止めるルール。絞っていても、ssh の番号だけなら同じ
  /** @param {any} x */
  const shuts = (x) => {
    const val = (/** @type {string} */ k) => (x.info.opts.find((/** @type {any} */ o) => o.key === k) || {}).value || '';
    const free = { '-p': /^(?:tcp|all)$/, '--dport': /^(?:22|ssh)$/, '-s': /^0\.0\.0\.0\/0$/, '-d': /^0\.0\.0\.0\/0$/, '-m': /^(?:tcp|comment)$/ };
    return /^(?:INPUT|OUTPUT|FORWARD)$/.test(val('-A') || val('-I')) && /^(?:DROP|REJECT)$/.test(val('-j')) && !x.node.words.some((/** @type {any} */ w) => w.value === '!')
      && x.info.opts.every((/** @type {any} */ o) => /^(?:-A|-I|-j|-w|-v|--reject-with|--comment)$/.test(o.key) || o.key === '-t' && o.value === 'filter' || Object.prototype.hasOwnProperty.call(free, o.key) && free[/** @type {'-p'} */ (o.key)].test(o.value || ''));
  };
  // 中にデータの入っているものを消す操作
  const CLOUD = /(?:^|[ -])(?:instances?|disks?|sql|databases?|db|clusters?|projects?|buckets?|vm|group|account|server|aks|container|blob|share|vault|cosmosdb|snapshots?|volumes?|filestore|secrets?|keys?)(?: [\w-]+)* (?:delete|delete-batch|purge)(?: |$)|^storage (?:rm|buckets delete)\b.*(?:\*|gs:\/\/[^\/ ]+\/?$)/;
  const GONE = '消したものは、元に戻せないことがあります。先に、名前と対象が合っているか確かめてください';
  /** @param {any} x */
  const allKeys = (x) => /^del\b/.test(x.text) && x.has('--prefix', '--from-key') && (!x.words[1] || x.words[1].value === '' || x.words[1].value === '/');

  /**
   * x.text は、操作の名前と、オプションを除いた引数を、空白でつないだもの。x.has は、そのオプションがあるか
   * @type {{ on: string, when?: (x: any) => any, level: string, say: string | ((x: any) => string) }[]}
   */
  const RULES = [
    // ---------- ネットワークを切るもの ----------
    { on: 'ip', when: (x) => /^l\w* s\w* .*\bdown\b|^r\w* (?:d|del|delete) default\b|^(?:r|ro\w*|a|ad\w*) f(?:l(?:u(?:sh?)?)?)?\b(?!.* cache\b)/.test(x.text), level: 'danger', say: CUT },
    { on: 'ifconfig', when: (x) => /\bdown$/.test(x.text), level: 'danger', say: CUT },
    { on: 'ifdown', level: 'danger', say: CUT },
    ...['iptables', 'ip6tables'].map((on) => ({ on, when: shuts, level: 'danger', say: `${CUT}。先に、ssh の通信を通すルールがあることを確かめてください` })),
    { on: 'route', when: (x) => /^del\b.*\bdefault\b/.test(x.text), level: 'danger', say: CUT },
    { on: 'nmcli', when: (x) => /^(?:n\w* off|d\w* (?:disconnect|down)|c\w* down|r\w* (?:all|wifi|wwan) off)\b/.test(x.text), level: 'danger', say: CUT },
    { on: 'networkctl', when: (x) => /^down\b/.test(x.text), level: 'danger', say: CUT },
    { on: 'rfkill', when: (x) => /^block\b/.test(x.text), level: 'danger', say: CUT },
    { on: 'wg-quick', when: (x) => /^down\b/.test(x.text), level: 'caution', say: CUT },
    { on: 'ufw', when: (x) => /^default (?:deny|reject)(?: in\w*)?$/.test(x.text) && !x.has('--dry-run'), level: 'caution', say: `${CUT}。先に ${C('ufw allow ssh')} で通しておいてください` },
    { on: 'netplan', when: (x) => /^apply\b/.test(x.text), level: 'caution', say: `設定が間違っていると、つながらなくなります。${C('netplan try')} なら、確かめて決めるまでの間に、自動で元に戻ります` },
    // ---------- 守る仕組みを弱めるもの ----------
    { on: 'setenforce', when: (x) => /^(?:0|permissive)$/i.test(x.text), level: 'caution', say: `SELinux が止めるはずの操作も、止まらなくなります。調べものが終わったら、${C('setenforce 1')} で戻してください` },
    { on: 'systemctl', when: (x) => /^(?:stop|disable|mask)$/.test(x.sub) && x.words.some((/** @type {any} */ w) => GUARDS.test(w.value)), level: 'caution', say: 'マシンを守ったり、操作を記録したりするサービスが動かなくなります。終わったら、また動かしておいてください' },
    { on: 'service', when: (x) => /^\S+ stop$/.test(x.text) && x.words[0] && GUARDS.test(x.words[0].value), level: 'caution', say: 'マシンを守ったり、操作を記録したりするサービスが動かなくなります。終わったら、また動かしておいてください' },
    { on: 'aa-teardown', level: 'caution', say: 'AppArmor が止めるはずの操作も、止まらなくなります' },
    { on: 'aa-disable', level: 'caution', say: 'AppArmor が止めるはずの操作も、止まらなくなります' },
    { on: 'aa-complain', level: 'caution', say: 'AppArmor が止めるはずの操作も、記録するだけになり、止まらなくなります' },
    { on: 'auditctl', when: (x) => x.has('-D') || x.info.opts.some((/** @type {any} */ o) => o.key === '-e' && o.value === '0'), level: 'caution', say: '誰が何をしたかの記録が、残らなくなります' },
    { on: 'sysctl', when: (x) => x.words.some((/** @type {any} */ w) => { const m = /^([^=\s]+)\s*=\s*0$/.exec(w.value); return m && SHIELDS.test(m[1]); }), level: 'caution', say: WEAK },
    { on: 'passwd', when: (x) => x.has('-d'), level: 'caution', say: 'パスワードなしでログインできるようになることがあります。ログインを止めるだけなら、-l を使ってください' },
    { on: 'usermod', when: (x) => x.info.opts.some((/** @type {any} */ o) => o.key === '-p' && o.value === ''), level: 'caution', say: 'パスワードなしでログインできるようになることがあります。ログインを止めるだけなら、-L を使ってください' },
    { on: 'mokutil', when: (x) => x.has('--disable-validation'), level: 'caution', say: 'セキュアブートで、起動するプログラムが本物かを確かめなくなります' },
    { on: 'git', when: (x) => /^config (?:set )?http\.(?:\S+\.)?sslverify (?:false|0|no|off)$/i.test(x.text), level: 'caution', say: CERT },
    { on: 'git', when: (x) => x.info.opts.some((/** @type {any} */ o) => o.key === '-c' && /^http\.(?:\S+\.)?sslverify=(?:false|0|no|off)$/i.test(o.value || '')), level: 'caution', say: CERT },
    ...['npm', 'pnpm', 'yarn', 'cargo'].map((on) => ({ on, when: (/** @type {any} */ x) => (x.sub === 'publish' || /^publish\b/.test(x.text)) && !x.has('--dry-run', '-n'), level: 'caution', say: '公開すると、誰でも見られるようになり、同じ版の番号は、消しても、もう使えません。先に --dry-run を付けて、入るファイルを確かめてください' })),
    { on: 'npm', when: (x) => /^(?:config )?set strict-ssl[= ]false$/.test(x.text), level: 'caution', say: CERT },
    { on: 'pip', when: (x) => x.has('--trusted-host'), level: 'caution', say: CERT },
    { on: 'semanage', when: (x) => /^permissive\b/.test(x.text) && x.has('-a'), level: 'caution', say: 'この種類のプログラムについては、SELinux が止めるはずの操作も、記録するだけになり、止まらなくなります。調べものが終わったら、-d で戻してください' },
    { on: 'fail2ban-client', when: (x) => /^(?:stop$|unban --all$)/.test(x.node.words.slice(1).map((/** @type {any} */ w) => w.value).join(' ')), level: 'caution', say: '締め出していた相手のすべてが、またつなげるようになります' },
    { on: 'insmod', level: 'caution', say: 'カーネルの一部として動くので、中身が悪いと、マシンが止まったり、すべてを操作されたりします。どこから手に入れたものか、先に確かめてください' },
    { on: 'modprobe', when: (x) => x.has('-r') && !x.has('-n'), level: 'caution', say: 'その部品を使っている機器（ネットワークやディスクなど）が、使えなくなることがあります。先に lsmod で、何に使われているかを確かめてください' },
    // ---------- クラウドや仮想マシンのものを消すもの ----------
    { on: 'gcloud', when: (x) => CLOUD.test(x.text), level: 'danger', say: () => `中のデータごと消えて、元に戻せないことがあります。先に ${C('gcloud config list')} でプロジェクトを、${C('describe')} で相手を確かめてください` },
    { on: 'gcloud', when: (x) => !CLOUD.test(x.text) && (/ (?:delete|destroy)(?: |$)/.test(x.text) || /^storage rm\b/.test(x.text)), level: 'caution', say: GONE },
    { on: 'az', when: (x) => CLOUD.test(x.text), level: 'danger', say: () => `中のデータごと消えて、元に戻せないことがあります。先に ${C('az account show')} で契約を、${C('show')} で相手を確かめてください` },
    { on: 'az', when: (x) => !CLOUD.test(x.text) && / (?:delete|delete-batch|purge)(?: |$)/.test(x.text), level: 'caution', say: GONE },
    { on: 'gsutil', when: (x) => x.sub === 'rm', level: 'danger', say: (x) => `${x.has('-r') ? '中のファイルがまとめて' : 'ファイルが'}消えて、元に戻せないことがあります。先に ${C('gsutil ls')} で、対象を確かめてください` },
    { on: 'gsutil', when: (x) => x.sub === 'rsync' && x.has('-d') && !x.has('-n'), level: 'danger', say: 'コピー元にないファイルはコピー先から消えます。先に -n を付けて、何が消えるか確かめてください' },
    ...['qm', 'pct'].flatMap((on) => [
      { on, when: (/** @type {any} */ x) => /^destroy\b/.test(x.text), level: 'danger', say: () => `ディスクの中のデータごと消えて、元に戻せません。先に ${C(`${on} config`)} で、番号が合っているか確かめてください` },
      { on, when: (/** @type {any} */ x) => /^rollback\b/.test(x.text), level: 'caution', say: '記録したあとの変更は、すべて消えます' },
    ]),
    ...['lxc', 'incus'].map((on) => ({ on, when: (/** @type {any} */ x) => /^(?:delete|rm|storage volume delete|storage delete)\b/.test(x.text), level: 'danger', say: '中のデータごと消えて、元に戻せません。先に、名前が合っているか確かめてください' })),
    { on: 'pulumi', when: (x) => /^(?:destroy|down)\b/.test(x.text), level: 'danger', say: () => `作ったものがすべて消えます。先に ${C('pulumi destroy --preview-only')} で、何が消えるか確かめてください` },
    { on: 'pulumi', when: (x) => /^stack rm\b/.test(x.text), level: 'caution', say: '環境の記録が消えるので、作ったものが残っていても、Pulumi では扱えなくなります' },
    { on: 'cdk', when: (x) => /^destroy\b/.test(x.text), level: 'danger', say: () => `作ったものがまとめて消えます。先に ${C('cdk list')} で、対象を確かめてください` },
    { on: 'sam', when: (x) => /^delete\b/.test(x.text), level: 'danger', say: '公開したアプリと、一緒に作ったものがまとめて消えます。先に、名前が合っているか確かめてください' },
    { on: 'firebase', when: (x) => /^(?:firestore|database|functions|hosting):(?:delete|remove|databases:delete|disable)\b/.test(x.text), level: 'danger', say: '公開しているものやデータが消えて、元に戻せないことがあります。先に、対象とプロジェクトを確かめてください' },
    { on: 'fly', when: (x) => /^(?:apps|volumes|machines?|postgres|mpg) destroy\b/.test(x.text), level: 'danger', say: 'アプリやデータが消えて、元に戻せません。先に、名前が合っているか確かめてください' },
    { on: 'netlify', when: (x) => /^sites:delete\b/.test(x.text), level: 'danger', say: '公開しているサイトが消えます。先に、名前が合っているか確かめてください' },
    { on: 'vercel', when: (x) => /^(?:rm|remove|projects? rm|env rm)\b/.test(x.text), level: 'caution', say: '公開しているものや設定が消えます。先に、名前が合っているか確かめてください' },
    { on: 'consul', when: (x) => /^kv delete\b/.test(x.text) && x.has('-recurse'), level: 'danger', say: () => `当てはまる値がまとめて消えて、元に戻せません。先に ${C('consul kv export')} で控えを取ってください` },
    { on: 'kopia', when: (x) => /^snapshot delete\b/.test(x.text) && x.has('--delete'), level: 'danger', say: () => `消したバックアップは元に戻せません。先に ${C('--delete')} を付けずに動かして、消えるものを確かめてください` },
    // ---------- 値や鍵を消すもの ----------
    { on: 'etcdctl', when: allKeys, level: 'danger', say: () => `すべてのキーが消えます。Kubernetes が使っている etcd なら、クラスター全体が動かなくなります。先に ${C('etcdctl snapshot save')} で控えを取ってください` },
    { on: 'etcdctl', when: (x) => /^del\b/.test(x.text) && x.has('--prefix', '--from-key') && !allKeys(x), level: 'caution', say: () => `当てはまるキーがまとめて消えて、元に戻せません。先に ${C('etcdctl get --keys-only')} に同じものを付けて、何が消えるか確かめてください` },
    { on: 'vault', when: (x) => /^(?:kv (?:destroy|metadata delete)|delete|secrets disable)\b/.test(x.text), level: 'danger', say: '消した値は、元に戻せません。使っているプログラムが動かなくなることもあるので、場所が合っているか、先に確かめてください' },
    { on: 'vault', when: (x) => /^kv delete\b/.test(x.text), level: 'caution', say: () => `使っているプログラムが、この値を読めなくなります。版を残す設定（KV の版 2）なら ${C('vault kv undelete')} で戻せますが、版 1 では戻せません` },
    // ---------- ディスク ----------
    { on: 'swapoff', when: (x) => x.has('-a') || x.words.length > 0, level: 'caution', say: () => `空いているメモリが足りないと、動いているプログラムが止められることがあります。先に ${C('free -h')} で、空きを確かめてください` },
    { on: 'xfs_repair', when: (x) => !x.has('-n', '-V', '-L') && x.words.length > 0, level: 'caution', say: 'マウントしたまま直すと、データが壊れることがあります。先にマウントを外し、-n を付けて、何が直されるかを確かめてください' },
    { on: 'cryptsetup', when: (x) => /^(?:luksErase|erase)\b/.test(x.text), level: 'danger', say: '鍵がすべて消えて、中のデータを、二度と読めなくなります。機器の名前が合っているか確かめてください' },
    { on: 'cryptsetup', when: (x) => /^(?:luksKillSlot|luksRemoveKey)\b/.test(x.text), level: 'caution', say: KEYS },
    { on: 'mdadm', when: (x) => x.has('--zero-superblock'), level: 'danger', say: 'RAID の情報が消えて、組み立て直せなくなります。先に、どの RAID でも使っていないことを、mdadm --examine で確かめてください' },
    { on: 'btrfs', when: (x) => /^su\w* d\w*/.test(x.text), level: 'danger', say: 'サブボリュームの中のデータは、元に戻せません。先に btrfs subvolume list で、名前が合っているか確かめてください' },
    { on: 'nvme', when: (x) => /^(?:format|sanitize|write-zeroes|delete-ns)(?![\w-])/.test(x.text), level: 'danger', say: LOST },
    { on: 'bcache', when: (x) => /^make\b/.test(x.text), level: 'danger', say: LOST },
    { on: 'make-bcache', level: 'danger', say: LOST },
    { on: 'dmsetup', when: (x) => /^remove_all\b/.test(x.text), level: 'danger', say: 'LVM や暗号化したディスクなど、使っているものまで外れて、マシンが動かなくなることがあります' },
    { on: 'ddrescue', when: (x) => x.words[1] && root.ShellScan.DISK.test(x.words[1].value), level: 'danger', say: OVER },
    { on: 'resize2fs', when: (x) => x.words.length > 1 && !x.has('-M', '-P'), level: 'caution', say: '今より小さくするときは、マウントを外して、先にバックアップを取ってください' },
    { on: 'lvresize', when: (x) => x.info.opts.some((/** @type {any} */ o) => /^-[lL]$/.test(o.key) && /^-/.test(o.value || '')) && !x.has('-r', '-t'), level: 'danger', say: '小さくした分のデータは元に戻せません。先に中のファイルシステムを小さくするか、-r を付けてください' },
    { on: 'tune2fs', when: (x) => x.info.opts.some((/** @type {any} */ o) => o.key === '-O' && /\^has_journal/.test(o.value || '')), level: 'caution', say: 'ジャーナル（書きかけを直すための記録）がなくなるので、急に電源が切れたときに、データが壊れやすくなります' },
    { on: 'umount', when: (x) => x.has('-a'), level: 'caution', say: '使っているディスクが見えなくなるので、動いているプログラムが止まることがあります' },
    { on: 'mount', when: (x) => x.info.opts.some((/** @type {any} */ o) => o.key === '-o' && /(?:^|,)remount(?:,|$)/.test(o.value || '') && /(?:^|,)ro(?:,|$)/.test(o.value || '')) && x.text === '/', level: 'caution', say: '書き込めなくなるので、動いているプログラムが止まることがあります' },
    { on: 'qemu-img', when: (x) => /^resize\b/.test(x.text) && x.has('--shrink'), level: 'danger', say: 'はみ出したデータは元に戻せません。先に、中のパーティションを小さくしておいてください' },
    { on: 'qemu-img', when: (x) => /^snapshot\b/.test(x.text) && x.has('-a'), level: 'caution', say: 'スナップショットを取ったあとの変更は消えます。仮想マシンを止めてから進めてください' },
    { on: 'clamscan', when: (x) => x.has('--remove'), level: 'caution', say: '間違ってウイルスとみなしたファイルも消えます。--move で別の場所に移すほうが安全です' },
    // ---------- 起動 ----------
    { on: 'efibootmgr', when: (x) => x.has('-B', '-O'), level: 'danger', say: '起動するものの一覧から消えるので、マシンが起動しなくなることがあります。先に、引数なしの efibootmgr で、番号を確かめてください' },
    { on: 'grub-install', when: (x) => !x.has('--version'), level: 'caution', say: '入れるディスクや種類（BIOS か UEFI か）を間違えると、起動しなくなることがあります。lsblk で、先に確かめてください' },
    { on: 'update-initramfs', when: (x) => x.has('-d'), level: 'danger', say: '起動に要るファイルが消えるので、作り直すまで、マシンが起動しなくなることがあります' },
    { on: 'flashrom', when: (x) => x.has('-w', '-E'), level: 'danger', say: 'BIOS などの中身を書き換えます。途中で止まったり、中身が合わなかったりすると、マシンが起動しなくなります。先に -r で控えを取ってください' },
    { on: 'fwupdmgr', when: (x) => /^(?:update|upgrade|install|downgrade|reinstall)\b/.test(x.text), level: 'caution', say: 'ファームウェアの書き換えの途中で電源が切れると、マシンが起動しなくなることがあります' },
    { on: 'kexec', when: (x) => x.has('-e'), level: 'caution', say: () => `サービスを順に止めずに、すぐに別のカーネルに切り替えるので、書きかけのデータが失われます。${C('systemctl kexec')} なら、順に止めてから切り替えます` },
    { on: 'ipmitool', when: (x) => /\b(?:chassis )?power (?:off|cycle|reset|soft)\b/.test(x.text), level: 'caution', say: '相手のマシンの電源が切れて、使っている人の作業も途中で切れます。相手が合っているか、先に確かめてください' },
    // ---------- ほか ----------
    { on: 'setfacl', when: (x) => !x.has('--test') && x.acl.some((/** @type {string} */ v) => /(?:^|,)(?:d(?:efault)?:)?o(?:ther)?::?[^,]*w/.test(v)), level: 'caution', say: 'このマシンを使うほかの人も、書き換えられるようになります' },
  ];
  /** @type {Map<string, typeof RULES>} */
  const BY = new Map();
  for (const r of RULES) BY.set(r.on, [...(BY.get(r.on) || []), r]);

  // ---------- 秘密の入ったファイル ----------

  const HOME = '(?:~[\\w.-]*|\\$HOME|\\$\\{HOME\\}|/root|/home/[^/]+)';
  // 公開鍵や known_hosts は除く
  const SECRET = new RegExp(`^(?:${HOME}/(?:\\.ssh(?:/(?:\\*|id_[^/]*(?<!\\.pub)|[^/]*\\.pem)?)?|\\.aws(?:/(?:credentials)?)?|\\.gnupg(?:/.*)?|\\.kube(?:/(?:config)?)?|\\.docker/config\\.json|\\.netrc|\\.pgpass|\\.my\\.cnf|\\.git-credentials|\\.config/(?:gcloud|gh)(?:/.*)?|\\.password-store(?:/.*)?)|/etc/(?:g?shadow|sudoers|ssh/ssh_host_\\w+_key|krb5\\.keytab)|/proc/[^/]+/environ)$`);
  const SENT = (/** @type {string} */ c) => `${c} には、鍵やパスワードが入っています。受け取った人は、あなたとしてログインしたり、つないだりできます。送る先が合っているか、先に確かめてください`;
  const ENV = '環境変数には、パスワードやトークンが入っていることがあります。送る先が合っているか、先に確かめてください';
  const NET = /^\/dev\/(?:tcp|udp)\/[^/]+\/[^/]+$/;
  // 受け取ったものを、ほかのマシンへ送るもの
  /** @param {any} info */
  const sends = (info) => {
    const n = info.name || '';
    if (n === 'curl') return info.opts.some((/** @type {any} */ o) => /^(?:-d|--data-binary|--data-raw|--data-urlencode|--json|-F|-T)$/.test(o.key) && /^(?:[^=@]*=)?@?-$|^-$/.test(o.value || ''));
    if (n === 'wget') return info.opts.some((/** @type {any} */ o) => /^--(?:post|body)-file$/.test(o.key) && /^(?:-|\/dev\/stdin)$/.test(o.value || ''));
    return /^(?:nc|ncat|netcat|socat|telnet|ssh)$/.test(n);
  };

  // ---------- 値を、別のコマンドとして動かすもの ----------

  // 環境変数。前に付けたコマンドのときは、そのコマンドの名前。null なら、どれでも
  /** @type {Record<string, RegExp | null>} */
  const ENVS = {
    GIT_SSH_COMMAND: /^git$/, GIT_PAGER: /^git$/, GIT_EDITOR: /^git$/, GIT_EXTERNAL_DIFF: /^git$/, GIT_SEQUENCE_EDITOR: /^git$/, GIT_ASKPASS: /^git$/,
    PAGER: /^(?:git|man|systemctl|journalctl|psql|mysql|bat|batcat|gh|aws)$/, MANPAGER: /^man$/, SYSTEMD_PAGER: /^(?:systemctl|journalctl)$/, PSQL_PAGER: /^psql$/, BAT_PAGER: /^bat(?:cat)?$/, AWS_PAGER: /^aws$/, GH_PAGER: /^gh$/,
    KUBECTL_EXTERNAL_DIFF: /^kubectl$/, LESSOPEN: /^(?:less|man|git|systemctl|journalctl|psql)$/, LESSCLOSE: /^(?:less|man|git|systemctl|journalctl|psql)$/,
    EDITOR: /^(?:git|crontab|visudo|sudoedit|less|systemctl)$/, VISUAL: /^(?:git|crontab|visudo|sudoedit|less|systemctl)$/, SYSTEMD_EDITOR: /^systemctl$/, PROMPT_COMMAND: null, RSYNC_RSH: /^rsync$/, BORG_RSH: /^borg$/, BORG_PASSCOMMAND: /^borg$/, RESTIC_PASSWORD_COMMAND: /^restic$/, BROWSER: null,
  };
  // 動かすときに、ファイルの名前を渡すもの。rm だけを書いても、ファイルが消える
  const GIVEN = /^(?:GIT_EXTERNAL_DIFF|KUBECTL_EXTERNAL_DIFF|LESSOPEN|LESSCLOSE|(?:\w+_)?EDITOR|VISUAL|diff\.external|(?:core|sequence)\.editor|.*\.(?:command|textconv))$/i;
  const withFile = (/** @type {string} */ v) => (v.trim() && !/%s/.test(v) ? `${v} f` : v);
  const GIT_RUNS = /^(?:core\.(?:sshcommand|pager|editor|fsmonitor)|diff\.external|sequence\.editor|gpg\.program|(?:diff|merge|difftool|mergetool)\.[^=]+\.(?:command|cmd|driver|textconv)|filter\.[^=]+\.(?:clean|smudge|process)|pager\.[\w-]+)$/i;
  /** @param {string} key @param {string} v @returns {string} */
  const gitRuns = (key, v) => (GIT_RUNS.test(key) && !/^(?:true|false|)$/.test(v) ? v : /^(?:alias\.|credential\.(?:.*\.)?helper$)/i.test(key) && v[0] === '!' ? v.slice(1) : '');
  // LESSOPEN は、| や || や |- で始まると、出力を読む
  const opened = (/** @type {string} */ key, /** @type {string} */ v) => (key === 'LESSOPEN' ? v.replace(/^\s*\|{0,2}-?/, '') : v);

  // ansible -m file -a "path=x state=absent" のような部品を、同じことをするシェルのコマンドにする。注意も、変更があるかも、そのコマンドで決める
  /** @type {(t: string) => string} */
  const quote = (t) => (/^[\w@%+=:,.\/~*-]+$/.test(t) ? t : /^[^"'`\\]*\$[^"'`\\]*$/.test(t) ? `"${t}"` : `'${t.replace(/'/g, "'\\''")}'`);
  /** 部品に渡した path=x state=absent を、名前と値に分ける。{"path": "x"} の形でもよい @param {string} text @returns {Record<string, string>} */
  function given(text) {
    /** @type {Record<string, string>} */
    const out = Object.create(null);
    try { const all = /^\s*\{/.test(text) ? JSON.parse(text) : null; if (all) for (const k of Object.keys(all)) out[k] = String(all[k]); } catch (e) { /* JSON として読めないものは、名前=値 として読む */ }
    for (const m of text.matchAll(/(?:^|\s)(\w+)=("(?:[^"\\]|\\.)*"|'[^']*'|(?:\{\{.*?\}\}|\S)*)/g)) if (!(m[1] in out)) out[m[1]] = m[2].replace(/^(["'])([^]*)\1$/, '$2');
    return out;
  }
  const YES = /^(?:yes|true|on|1)$/i, NO = /^(?:no|false|off|0)$/i, ABSENT = /^(?:absent|removed|uninstalled)$/;
  // ファイルを作る部品に共通の、権限と所有者
  const mark = (/** @type {Record<string, string>} */ a, /** @type {string} */ to) => { const deep = YES.test(a.recurse || a.recursive || '') ? '-R ' : ''; return [a.mode ? `chmod ${deep}${quote(a.mode)} ${to}` : '', a.owner || a.group ? `chown ${deep}${quote(`${a.owner || ''}${a.group ? `:${a.group}` : ''}`)} ${to}` : '']; };
  const packs = (/** @type {string} */ tool) => (/** @type {Record<string, string>} */ a) => { const name = (a.name || a.pkg || a.package || '').split(/[\s,]+/).filter(Boolean).map(quote).join(' '); return [a.upgrade && !NO.test(a.upgrade) || name === '*' ? `${tool} upgrade` : '', !name || name === '*' ? '' : `${tool} ${ABSENT.test(a.state || '') ? 'remove' : 'install'} ${name}`, YES.test(a.autoremove || '') ? `${tool} autoremove` : '', YES.test(a.update_cache || '') && !name ? `${tool} update` : '']; };
  const unit = (/** @type {Record<string, string>} */ a) => { const who = quote(a.name || a.service || ''), verb = { started: 'start', stopped: 'stop', restarted: 'restart', reloaded: 'reload' }[/** @type {'started'} */ (a.state || '')]; return [YES.test(a.daemon_reload || '') ? 'systemctl daemon-reload' : '', ...(a.name || a.service ? [verb ? `systemctl ${verb} ${who}` : '', a.enabled ? `systemctl ${YES.test(a.enabled) ? 'enable' : 'disable'} ${who}` : '', a.masked ? `systemctl ${YES.test(a.masked) ? 'mask' : 'unmask'} ${who}` : ''] : [])]; };
  const laid = (/** @type {Record<string, string>} */ a) => (a.dest ? [`cp ${quote(a.src || '書く中身')} ${quote(a.dest)}`, ...mark(a, quote(a.dest))] : []);
  const edited = (/** @type {Record<string, string>} */ a) => { const at = a.path || a.dest; return at ? [`echo ${quote(a.line || a.block || '書く中身')} >> ${quote(at)}`, ...mark(a, quote(at))] : []; };
  const looked = () => ['true'];
  // chdir=/tmp などを除いた、動かすコマンドだけ
  const bared = (/** @type {string} */ text) => text.replace(/^(?:\s*(?:chdir|creates|removes|executable)=(?:"[^"]*"|'[^']*'|\S+))+\s*/, '');
  // 配布元の一覧のように、名前ごとに 1 つのファイルを作るもの
  const listed = (/** @type {string} */ dir, /** @type {string} */ end) => (/** @type {Record<string, string>} */ a) => { const to = quote(`${dir}${a.file || a.name || ''}${end}`); return !a.name ? [] : ABSENT.test(a.state || '') ? [`rm -f ${to}`] : [`echo ${quote(a.baseurl || a.uris || a.name)} > ${to}`]; };
  // ファイルの中の、決まった行だけを消すもの。ほかの行は残る
  const dropped = (/** @type {string} */ line, /** @type {string} */ to) => `sed -i ${quote(`/${line.replace(/[\\/.*[\]^$]/g, '\\$&')}/d`)} ${to}`;
  /** @type {Record<string, (a: Record<string, string>, text: string) => string[]>} */
  const PARTS = Object.assign(Object.create(null), {
    file: (/** @type {Record<string, string>} */ a) => {
      const to = quote(a.path || a.dest || a.name || ''), from = quote(a.src || '');
      if (to === "''") return [];
      const by = { absent: `rm -rf ${to}`, directory: `mkdir -p ${to}`, touch: `touch ${to}`, link: `ln -sfn ${from} ${to}`, hard: `ln -f ${from} ${to}` }[/** @type {'absent'} */ (a.state || '')];
      return a.state === 'absent' ? [by] : [by || '', ...mark(a, to)];
    },
    copy: laid, template: laid, fetch: laid, lineinfile: edited, blockinfile: edited,
    replace: (/** @type {Record<string, string>} */ a) => (a.path || a.dest ? [`sponge ${quote(a.path || a.dest)}`] : []),
    get_url: (/** @type {Record<string, string>} */ a) => (a.url && a.dest ? [`curl -o ${quote(a.dest)} ${quote(a.url)}`, ...mark(a, quote(a.dest))] : []),
    unarchive: (/** @type {Record<string, string>} */ a) => (a.src && a.dest ? [`tar -xf ${quote(a.src)} -C ${quote(a.dest)}`] : []),
    synchronize: (/** @type {Record<string, string>} */ a) => (a.src && a.dest ? [`rsync -a ${YES.test(a.delete || '') ? '--delete ' : ''}${quote(a.src)} ${quote(a.dest)}`] : []),
    git: (/** @type {Record<string, string>} */ a) => (a.repo && a.dest ? [`git clone ${quote(a.repo)} ${quote(a.dest)}`] : []),
    service: unit, systemd: unit, systemd_service: unit, sysvinit: unit,
    apt: packs('apt'), package: packs('apt'), dnf: packs('dnf'), dnf5: packs('dnf'), yum: packs('yum'), pip: (/** @type {Record<string, string>} */ a) => (a.name ? [`pip ${ABSENT.test(a.state || '') ? 'uninstall' : 'install'} ${a.name.split(/[\s,]+/).map(quote).join(' ')}`] : []),
    user: (/** @type {Record<string, string>} */ a) => (a.name ? [ABSENT.test(a.state || '') ? `userdel ${YES.test(a.remove || '') ? '-r ' : ''}${quote(a.name)}` : `useradd ${quote(a.name)}`] : []),
    group: (/** @type {Record<string, string>} */ a) => (a.name ? [`${ABSENT.test(a.state || '') ? 'groupdel' : 'groupadd'} ${quote(a.name)}`] : []),
    // mounted と present と absent は、/etc/fstab も書き換える
    mount: (/** @type {Record<string, string>} */ a) => {
      const at = a.path || a.name;
      if (!at) return [];
      const act = /^(?:absent|unmounted)$/.test(a.state || '') ? `umount ${quote(at)}` : a.state === 'remounted' ? `mount -o remount ${quote(at)}` : a.src && a.state !== 'present' && a.state !== 'absent_from_fstab' ? `mount ${quote(a.src)} ${quote(at)}` : '';
      return [act, /^absent/.test(a.state || '') ? dropped(at, quote(a.fstab || '/etc/fstab')) : /^(?:mounted|present)$/.test(a.state || '') ? `echo ${quote(`${a.src || ''} ${at}`.trim())} >> ${quote(a.fstab || '/etc/fstab')}` : ''];
    },
    filesystem: (/** @type {Record<string, string>} */ a) => (a.dev ? [ABSENT.test(a.state || '') ? `wipefs -a ${quote(a.dev)}` : `mkfs -t ${quote(a.fstype || a.type || 'ext4')} ${quote(a.dev)}`] : []),
    hostname: (/** @type {Record<string, string>} */ a) => (a.name ? [`hostnamectl set-hostname ${quote(a.name)}`] : []),
    reboot: () => ['reboot'],
    shell: (/** @type {Record<string, string>} */ a, /** @type {string} */ text) => [a.cmd && /^\s*(?:cmd=|\{)/.test(text) ? a.cmd : bared(text)],
    // ここから下と上で、ansible に付いてくる部品（ansible.builtin）のうち、マシンを変えるものは全部（ansible-core 2.16）
    script: (/** @type {Record<string, string>} */ a, /** @type {string} */ text) => [`bash ${a.cmd || bared(text)}`],
    expect: (/** @type {Record<string, string>} */ a) => [a.command || ''],
    cron: (/** @type {Record<string, string>} */ a) => {
      const to = quote(a.cron_file ? (a.cron_file[0] === '/' ? a.cron_file : `/etc/cron.d/${a.cron_file}`) : `/var/spool/cron/crontabs/${a.user || 'root'}`);
      if (ABSENT.test(a.state || '')) return [a.cron_file && !a.name ? `rm -f ${to}` : dropped(a.name || a.job || '', to)];
      // 動かすコマンドまで調べられるように、cron の行の形にする
      const when = a.special_time ? `@${a.special_time}` : [a.minute, a.hour, a.day, a.month, a.weekday].map((x) => x || '*').join(' ');
      return [`echo ${quote(YES.test(a.env || '') ? `${a.name}=${a.job || a.value || ''}` : `${when} ${a.cron_file ? `${a.user || 'root'} ` : ''}${a.job || a.value || a.name || '予定'}`)} >> ${to}`];
    },
    iptables: (/** @type {Record<string, string>} */ a) => {
      const head = `iptables ${a.table ? `-t ${quote(a.table)} ` : ''}`, chain = quote(a.chain || '');
      if (YES.test(a.flush || '')) return [`${head}-F${a.chain ? ` ${chain}` : ''}`];
      if (!a.chain) return [];
      if (a.policy) return [`${head}-P ${chain} ${quote(a.policy)}`];
      const parts = [['-p', a.protocol], ['-s', a.source], ['-d', a.destination], ['-i', a.in_interface], ['-o', a.out_interface], ['--sport', a.source_port], ['--dport', a.destination_port], ['-j', a.jump]].filter(([, v]) => v).map(([k, v]) => `${k} ${quote(v)}`);
      return [`${head}${ABSENT.test(a.state || '') ? '-D' : a.action === 'insert' ? '-I' : '-A'} ${chain} ${parts.join(' ')}`];
    },
    apt_repository: (/** @type {Record<string, string>} */ a) => (a.repo ? [`add-apt-repository ${ABSENT.test(a.state || '') ? '--remove ' : ''}${quote(a.repo)}`] : []),
    yum_repository: listed('/etc/yum.repos.d/', '.repo'), deb822_repository: listed('/etc/apt/sources.list.d/', '.sources'),
    rpm_key: (/** @type {Record<string, string>} */ a) => (a.key ? [ABSENT.test(a.state || '') ? `rpm -e ${quote(a.key)}` : `rpm --import ${quote(a.key)}`] : []),
    apt_key: (/** @type {Record<string, string>} */ a) => [ABSENT.test(a.state || '') ? `gpg --delete-keys ${quote(a.id || '鍵')}` : `gpg --import ${quote(a.file || a.url || a.id || '鍵')}`],
    debconf: (/** @type {Record<string, string>} */ a) => [a.question || a.selection || a.setting ? 'sponge /var/cache/debconf/config.dat' : 'true'],
    dpkg_selections: (/** @type {Record<string, string>} */ a) => (a.name ? [a.selection === 'hold' ? `apt-mark hold ${quote(a.name)}` : a.selection === 'install' ? `apt-mark unhold ${quote(a.name)}` : `apt remove ${quote(a.name)}`] : []),
    assemble: (/** @type {Record<string, string>} */ a) => (a.src && a.dest ? [`cat ${quote(a.src)} > ${quote(a.dest)}`, ...mark(a, quote(a.dest))] : []),
    known_hosts: (/** @type {Record<string, string>} */ a) => { const who = a.name || a.host || ''; return [ABSENT.test(a.state || '') ? `ssh-keygen -R ${quote(who)}` : `echo ${quote(a.key || who)} >> ${quote(a.path || '~/.ssh/known_hosts')}`]; },
    subversion: (/** @type {Record<string, string>} */ a) => (a.repo && a.dest ? [`svn checkout ${quote(a.repo)} ${quote(a.dest)}`] : []),
    tempfile: (/** @type {Record<string, string>} */ a) => [a.state === 'directory' ? 'mktemp -d' : 'mktemp'],
    uri: (/** @type {Record<string, string>} */ a) => (a.url ? [`curl ${a.method && a.method !== 'GET' ? `-X ${quote(a.method)} ` : ''}${a.dest ? `-o ${quote(a.dest)} ` : ''}${quote(a.url)}`] : []),
    // ここからは、一緒に入ることの多い ansible.posix の部品。上の mount と synchronize も、これに入る
    authorized_key: (/** @type {Record<string, string>} */ a) => {
      const to = quote(a.path || (!a.user || a.user === 'root' ? '/root/.ssh/authorized_keys' : `/home/${a.user}/.ssh/authorized_keys`));
      return a.key ? [ABSENT.test(a.state || '') ? dropped(a.key, to) : `echo ${quote(a.key)} ${YES.test(a.exclusive || '') ? '>' : '>>'} ${to}`] : [];
    },
    acl: (/** @type {Record<string, string>} */ a) => { const at = quote(a.path || a.name || ''), who = quote(a.entry || `${a.etype || 'user'}:${a.entity || ''}:${a.permissions || ''}`); return !a.path && !a.name ? [] : /^(?:absent|present)$/.test(a.state || '') ? [`setfacl ${YES.test(a.recursive || '') ? '-R ' : ''}${ABSENT.test(a.state || '') ? '-x' : '-m'} ${who} ${at}`] : ['true']; },
    at: (/** @type {Record<string, string>} */ a) => (a.command ? [`echo ${quote(a.command)} | at now`] : []),
    firewalld: (/** @type {Record<string, string>} */ a) => { const [k, v] = [['service', a.service], ['port', a.port], ['source', a.source], ['interface', a.interface], ['rich-rule', a.rich_rule], ['masquerade', a.masquerade]].find(([, x]) => x) || []; return k ? [`firewall-cmd ${YES.test(a.permanent || '') ? '--permanent ' : ''}--${/^(?:disabled|absent)$/.test(a.state || '') ? 'remove' : 'add'}-${k}${k === 'masquerade' ? '' : `=${quote(v || '')}`}`] : []; },
    patch: (/** @type {Record<string, string>} */ a) => (a.src ? [`patch ${a.dest || a.name ? `${quote(a.dest || a.name)} ` : ''}< ${quote(a.src)}`] : []),
    seboolean: (/** @type {Record<string, string>} */ a) => (a.name ? [`setsebool ${YES.test(a.persistent || '') ? '-P ' : ''}${quote(a.name)} ${YES.test(a.state || '') ? 'on' : 'off'}`] : []),
    selinux: (/** @type {Record<string, string>} */ a) => (a.state ? [a.state === 'enforcing' ? 'setenforce 1' : 'setenforce 0', `echo ${quote(`SELINUX=${a.state}`)} >> /etc/selinux/config`] : []),
    sysctl: (/** @type {Record<string, string>} */ a) => { const at = quote(a.sysctl_file || '/etc/sysctl.conf'); return !a.name ? [] : ABSENT.test(a.state || '') ? [dropped(a.name, at)] : [YES.test(a.sysctl_set || '') ? `sysctl -w ${quote(`${a.name}=${a.value || ''}`)}` : '', `echo ${quote(`${a.name}=${a.value || ''}`)} >> ${at}`]; },
    async_status: looked, wait_for_connection: looked, fail: looked, add_host: looked, group_by: looked, set_fact: looked, set_stats: looked, pause: looked, include_vars: looked, validate_argument_spec: looked,
    ping: looked, setup: looked, gather_facts: looked, stat: looked, debug: looked, find: looked, slurp: looked, getent: looked, assert: looked, wait_for: looked, service_facts: looked, package_facts: looked,
  });
  PARTS.command = PARTS.raw = PARTS.shell;
  /** ansible でする操作。知らない部品は、空 @param {any} info @returns {string} */
  function playOf(info) {
    const last = (/** @type {string} */ key) => { const all = info.opts.filter((/** @type {any} */ o) => o.key === key); return all.length ? String(all[all.length - 1].value || '') : ''; };
    if (info.opts.some((/** @type {any} */ o) => /^(?:-C|--list-hosts)$/.test(o.key))) return '';
    const own = PARTS[(last('-m') || 'command').replace(/^.*\./, '')], text = last('-a');
    return own ? own(given(text), text).filter(Boolean).join('; ') : '';
  }

  /** そのコマンドが、オプションの値などから動かすもの。fill は、変数を値に置き換えるもの @param {any} x @returns {string[]} */
  function runs({ fill = (/** @type {string} */ t) => [t], ...x }) {
    return programs(x).flatMap(({ text, same }) => fill(text).filter((t) => same || /\s/.test(t.trim())));
  }
  // 値がプログラムになるオプションの、辞書での印。prog は、ファイルの名前を渡して動かす。filter は、標準入力に渡すだけ
  const STARTS = /^(?:prog|filter)$/;
  /**
   * コマンドが、途中で動かす別のプログラム。written は、書いたままの文字。text は、渡されるファイルの名前を f として足したもの。
   * edits は、エディター。書き換えるときだけ動くので、見るだけのコマンドでは動かない。same は、途中ではなく、することがそのまま text と同じもの
   * @param {any} x @returns {{ written: string, text: string, edits: boolean, same?: boolean }[]}
   */
  function programs({ name, info, node, sub, words }) {
    /** @type {{ written: string, text: string, edits: boolean, same?: boolean }[]} */
    const all = [];
    const put = (/** @type {string} */ v, given = false, edits = false) => { if (v.trim()) all.push({ written: v, text: given ? withFile(v) : v, edits }); };
    // PAGER=less のような環境変数の、名前と値
    const setTo = (/** @type {string} */ key, /** @type {string} */ v) => put(opened(key, v), GIVEN.test(key), /EDITOR$|^VISUAL$/.test(key));
    const out = { push: (/** @type {string[]} */ ...list) => list.forEach((v) => put(v)) };
    // 辞書で、値がプログラムだと決まっているオプション
    for (const o of info.opts) if (o.opt.arg && STARTS.test(o.opt.arg.kind) && typeof o.value === 'string') put(o.value, o.opt.arg.kind === 'prog');
    const vals = (/** @type {RegExp} */ re) => info.opts.filter((/** @type {any} */ o) => re.test(o.key) && typeof o.value === 'string').map((/** @type {any} */ o) => o.value);
    if (/^(?:ssh|scp|sftp|autossh|ssh-copy-id)$/.test(name)) for (const v of vals(/^-o$/)) { const m = /^(?:ProxyCommand|LocalCommand|KnownHostsCommand)[=\s]\s*([\s\S]+)$/i.exec(v); if (m && m[1] !== 'none') out.push(m[1].replace(/%%/g, '%')); }
    if (name === 'git') {
      for (const v of vals(/^-c$/)) { const m = /^([^=]+)=([\s\S]*)$/.exec(v); if (m) put(gitRuns(m[1], m[2]), GIVEN.test(m[1]), /editor$/i.test(m[1])); }
      if (/^config(?: set)?$/.test(sub) && words.length > 1) out.push(gitRuns(words[0].value, words[1].value));
    }
    if (name === 'rsync') out.push(...vals(/^(?:-e|--rsync-path)$/).filter((v) => !/^(?:rsh|ssh|rsync)$/.test(v)));
    // restic の、つなぐのに使うプログラムと、ssh に渡すオプション（restic 0.16 で確かめた）
    if (name === 'restic') for (const v of vals(/^-o$/)) { const m = /^(?:sftp\.command|rclone\.program|sftp\.args(?==.*?ProxyCommand))=([\s\S]+)$/i.exec(v); if (m) out.push(m[1].replace(/^[\s\S]*?ProxyCommand[=\s]\s*/i, '').replace(/^(['"])([\s\S]*)\1$/, '$2')); }
    if (name === 'tar') for (const v of vals(/^--checkpoint-action$/)) { const m = /^exec=([\s\S]+)$/.exec(v); if (m) out.push(m[1]); }
    if (name === 'tar') out.push(...vals(/^-F$/));
    const play = name === 'ansible' ? playOf(info) : '';
    if (play) all.push({ written: play, text: play, edits: false, same: true });
    if (/^(?:vim?|nvim|gvim|ex|view)$/.test(name)) for (const w of node.words.slice(1)) { const m = /^(?:\+|-c)?:?!([\s\S]+)$/.exec(w.value); if (m) out.push(m[1]); }
    for (const a of node.assigns) {
      const m = /^(\w+)=([\s\S]*)$/.exec(a.value);
      const who = m && Object.prototype.hasOwnProperty.call(ENVS, m[1]) ? ENVS[m[1]] : undefined;
      if (m && who !== undefined && (!who || !node.words.length || who.test(name))) setTo(m[1], m[2]);
    }
    // env PAGER=less git log や、sudo PAGER=less git log
    const inner = /^(?:env|sudo|doas)$/.test(name) && info.nested.find((/** @type {any} */ n) => n.type === 'command');
    if (inner) for (const w of node.words.slice(1)) {
      const m = w.start < inner.start ? /^(\w+)=([\s\S]*)$/.exec(w.value) : null;
      if (m && Object.prototype.hasOwnProperty.call(ENVS, m[1]) && (ENVS[m[1]] || /./).test(inner.info.name || '')) setTo(m[1], m[2]);
    }
    if (name === 'export') for (const w of node.words.slice(1)) { const m = /^(\w+)=([\s\S]*)$/.exec(w.value); if (m && Object.prototype.hasOwnProperty.call(ENVS, m[1])) setTo(m[1], m[2]); }
    return all;
  }

  /**
   * 「危険」の注意が出ているのに、判定では変更が見つからなかったときは、「場合による」にする。判定と注意は別々に調べるので、判定だけが見落とすことがある
   * @template {{ level: string, what: string[] } | null} T @param {T} r @param {{ level: string }[]} warnings @returns {T | { level: 'maybe', what: string[], also: string[] }}
   */
  const doubt = (r, warnings) => (r && /^(?:read|shell)$/.test(r.level) && warnings.some((w) => w.level === 'danger') ? { level: 'maybe', what: ['「危険」の注意に書いた操作が動くかどうかで決まる'], also: [] } : r);

  /**
   * コマンド 1 つを調べる
   * @param {{ c: any, node: any, info: any, name: string, sub: string, words: any[], has: (...keys: string[]) => boolean, places: (w: any) => string[], add: (level: string, node: any, text: string) => void }} x
   */
  function check(x) {
    const { c, node, info, name, words, has, places, add } = x;
    const text = [...info.path.map((/** @type {any} */ s) => s.name), ...words.map((w) => w.value)].join(' ');
    const more = { ...x, text, acl: name === 'setfacl' ? info.opts.filter((/** @type {any} */ o) => /^(?:-m|--set)$/.test(o.key)).map((/** @type {any} */ o) => o.value || '') : [] };
    if (/^partclone\.(?!info|chkimg)/.test(name) && (name === 'partclone.restore' || has('-r', '-b')) && info.opts.some((/** @type {any} */ o) => /^-[oO]$/.test(o.key) && root.ShellScan.DISK.test(o.value || ''))) add('danger', node, OVER);
    for (const r of BY.get(({ pip3: 'pip', flyctl: 'fly', ntl: 'netlify' })[/** @type {'pip3'} */ (name)] || name) || []) if (!r.when || r.when(more)) add(r.level, node, typeof r.say === 'function' ? r.say(more) : r.say);

    // 秘密の入ったファイルを、引数に書いて送るもの
    const secret = (/** @type {any} */ w) => places(w).find((/** @type {string} */ p) => SECRET.test(p));
    const said = (/** @type {string} */ t) => (SECRET.test(t) ? t : '');
    if (name === 'curl') for (const o of info.opts) if (/^(?:-d|--data-binary|--data-urlencode|--json|-F|-T)$/.test(o.key) && o.value) { const hit = said(o.key === '-T' ? o.value : (/^(?:[^=@]*=)?[@<](.+?)(?:;.*)?$/.exec(o.value) || ['', ''])[1]); if (hit) add('danger', o, SENT(C(hit))); }
    if (name === 'wget') for (const o of info.opts) if (/^--(?:post|body)-file$/.test(o.key) && said(o.value || '')) add('danger', o, SENT(C(o.value)));
    const last = words[words.length - 1];
    if (/^(?:scp|rsync)$/.test(name) && words.length > 1 && /^[^/]*:/.test(last.value) && !has('-n', '--dry-run')) for (const w of words.slice(0, -1)) { const hit = !/^[^/]*:/.test(w.value) && secret(w); if (hit) add('caution', w, SENT(C(hit))); }
    if (name === 'aws' && /^s3 (?:cp|mv|sync)$/.test(x.sub) && /^s3:/.test(last ? last.value : '')) for (const w of words.slice(0, -1)) { const hit = secret(w); if (hit) add('caution', w, SENT(C(hit))); }
    // cat 鍵 | nc h 1 のように、パイプや < で渡して送るもの
    // bash の > /dev/tcp/相手/番号 は、ネットワークの先へ送る
    const net = node.redirs.some((/** @type {any} */ r) => /^(?:&?>|>>|>\||<>|>&)/.test(r.op) && r.target && NET.test(r.target.value)) || name === 'tee' && words.some((w) => NET.test(w.value));
    if (net || sends(info) && !(name === 'ssh' && !info.nested.length && !words[0])) {
      const level = name === 'ssh' && !net ? 'caution' : 'danger';
      const group = c.group || [];
      const at = group.findIndex((/** @type {any} */ g) => g.node === node);
      for (const g of [...group.slice(0, Math.max(0, at)), ...(net ? [c] : [])]) {
        if (/^(?:env|printenv)$/.test(g.info.name || '') && !g.info.nested.length && !g.info.operands.length) add(level, g.node, ENV);
        if (/^(?:cat|tar|base64|gzip|zip|head|tail|grep|sed|awk|xxd|openssl|cpio)$/.test(g.info.name || '')) for (const o of g.info.operands) { const hit = secret(o.word); if (hit) add(level, o.word, SENT(C(hit))); }
      }
      for (const r of node.redirs) if (r.op === '<' && r.target) { const hit = secret(r.target); if (hit) add(level, r, SENT(C(hit))); }
    }

    // /dev/mem は、動いているメモリそのもの
    const MEM = /^\/dev\/(?:mem|kmem|port)$|^\/proc\/(?:kcore|(?:\d+|self|\$[$\w]+|\$\{\w+\})\/mem)$/;
    const into = [...node.redirs.filter((/** @type {any} */ r) => />/.test(r.op) && r.target).map((/** @type {any} */ r) => r.target), ...name === 'dd' ? info.opts.filter((/** @type {any} */ o) => o.key === 'of').map((/** @type {any} */ o) => ({ ...o, value: o.value })) : name === 'tee' ? words : []];
    if (into.some((w) => MEM.test(w.value || ''))) add('danger', node, '動いているメモリに直接書き込むので、マシンがすぐに止まることがあります');
    else if (words.some((w) => MEM.test(w.value)) || name === 'dd' && info.opts.some((/** @type {any} */ o) => o.key === 'if' && MEM.test(o.value || ''))) add('caution', node, 'メモリの中身には、パスワードや鍵が入っていることがあります');
  }

  root.RiskRules = { check, runs, programs, doubt, STARTS, SHIELDS, WEAK };
})(typeof window !== 'undefined' ? window : globalThis);
