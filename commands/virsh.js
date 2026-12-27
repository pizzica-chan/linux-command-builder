/*
 * virsh の、操作ごとの引数。
 *
 * 1 行は「引数の名前 …  / ほかの値を取るオプション …: 操作の名前 …」。
 *   引数の名前は、名前を書かずに並べるときの順。--name 値 のように、名前を付けて書いてもよい。* は、いくつでも書けるもの
 *   / のあとは、名前を付けないと書けないもの
 * libvirt のソース（tools/virsh-*.c）の表から作り、virsh 10.0 で、書ける数が合うことを確かめた。
 * attach-disk、blkdeviotune、migrate は、10.5 から並べて書ける数が減ったので、多いほう（10.0）にそろえた
 */
(function (root) {
  'use strict';
  const spec = root.CommandDict.get('virsh');
  /** @type {Map<string, { slots: string[], named: string[], many: boolean }>} */
  const TABLE = new Map();
  for (const line of `
    -: hostname iface-begin iface-commit iface-list iface-rollback list net-list nodecpumap nodeinfo nodesevinfo nwfilter-binding-list nwfilter-list pool-capabilities secret-list sysinfo uri version
     / virttype emulator arch machine: hypervisor-cpu-models
     / xpath: capabilities
    arch: cpu-models
    binding: nwfilter-binding-delete
    binding / xpath: nwfilter-binding-dumpxml
    bridge: iface-unbridge
    cap: nodedev-list
    cell: nodememstats
    cellno: freecell
    cellno pagesize: freepages
    cpu: nodecpustats
    device: nodedev-autostart nodedev-destroy nodedev-info nodedev-reattach nodedev-reset nodedev-start nodedev-undefine
    device / xpath: nodedev-dumpxml
    device driver: nodedev-detach nodedev-dettach
    device event timeout: nodedev-event
    device file: nodedev-update
    domain: autostart destroy domblkerror domblklist domcontrol domfsinfo domid domiflist dominfo domjobabort domjobinfo domlaunchsecinfo domname dompmwakeup domstate domthrottlegrouplist domuuid edit guestinfo inject-nmi iothreadinfo managedsave managedsave-edit managedsave-remove migrate-getmaxdowntime migrate-getspeed migrate-postcopy reset resume suspend ttyconsole vcpucount vcpuinfo vncdisplay
    domain / condition timeout: await
    domain / period: dommemstat
    domain / size: migrate-compcache
    domain / timeout: guest-agent-timeout
    domain / type: domdisplay-reload
    domain / xpath: backup-dumpxml dumpxml managedsave-dumpxml
    domain alias: detach-device-alias
    domain alias node requested-size: update-memory-device
    domain backupxml checkpointxml: backup-begin
    domain bandwidth: migrate-setspeed
    domain checkpointname: checkpoint-delete checkpoint-edit checkpoint-info checkpoint-parent
    domain checkpointname / xpath: checkpoint-dumpxml
    domain cmd*: lxc-enter-namespace
    domain cmd* / pass-fds: qemu-monitor-command
    domain cmd* / timeout: qemu-agent-command
    domain count: setvcpus
    domain cpulist: emulatorpin guestvcpus
    domain desturi migrateuri graphicsuri listen-address dname timeout xml migrate-disks disks-port disks-uri comp-methods comp-mt-level comp-mt-threads comp-mt-dthreads comp-xbzrle-cache auto-converge-initial auto-converge-increment persistent-xml postcopy-bandwidth parallel-connections bandwidth tls-destination comp-zlib-level comp-zstd-level / migrate-disks-detect-zeroes migrate-disks-target-zero available-switchover-bandwidth: migrate
    domain dev threshold: domblkthreshold
    domain device: domblkinfo domblkstat
    domain device total-bytes-sec read-bytes-sec write-bytes-sec total-iops-sec read-iops-sec write-iops-sec total-bytes-sec-max read-bytes-sec-max write-bytes-sec-max total-iops-sec-max read-iops-sec-max write-iops-sec-max size-iops-sec group-name total-bytes-sec-max-length read-bytes-sec-max-length write-bytes-sec-max-length total-iops-sec-max-length read-iops-sec-max-length write-iops-sec-max-length: blkdeviotune
    domain devname: console
    domain downtime: migrate-setmaxdowntime
    domain enable disable: perf
    domain event timeout: event qemu-monitor-event
    domain file: attach-device detach-device update-device
    domain file format: dump
    domain file screen: screenshot
    domain file xml / parallel-channels image-format: save
    domain from: checkpoint-list snapshot-list
    domain group-name: domthrottlegroupdel domthrottlegroupinfo
    domain group-name / total-bytes-sec read-bytes-sec write-bytes-sec total-iops-sec read-iops-sec write-iops-sec total-bytes-sec-max read-bytes-sec-max write-bytes-sec-max total-iops-sec-max read-iops-sec-max write-iops-sec-max size-iops-sec total-bytes-sec-max-length read-bytes-sec-max-length write-bytes-sec-max-length total-iops-sec-max-length read-iops-sec-max-length write-iops-sec-max-length: domthrottlegroupset
    domain hard-limit soft-limit swap-hard-limit min-guarantee: memtune
    domain id: iothreadadd iothreaddel
    domain id poll-max-ns poll-grow poll-shrink thread-pool-min thread-pool-max / poll-weight: iothreadset
    domain interface: domif-getlink domifannounce domifstat
    domain interface inbound outbound: domiftune
    domain interface source: domifaddr
    domain interface state: domif-setlink
    domain iothread cpulist: iothreadpin
    domain keycode* / codeset holdtime: send-key
    domain minimum mountpoint: domfstrim
    domain mode: reboot shutdown
    domain mode nodeset: numatune
    domain mountpoint*: domfsfreeze domfsthaw
    domain name description diskspec*: checkpoint-create-as
    domain name description diskspec* / memspec: snapshot-create-as
    domain name pass-fds: dom-fd-associate
    domain new-desc*: desc
    domain new-name: domrename
    domain pass-fds: start
    domain path bandwidth: blockjob
    domain path bandwidth base timeout: blockpull
    domain path bandwidth base top timeout: blockcommit
    domain path dest bandwidth timeout xml format granularity buf-size: blockcopy
    domain path size: blockresize
    domain path source: change-media
    domain pid signame: send-process-signal
    domain seconds mode: domdirtyrate-calc
    domain set* / weight cap: schedinfo
    domain set-address / secrethdr secret: domsetlaunchsecstate
    domain size: setmaxmem setmem
    domain snapshotname: snapshot-current snapshot-delete snapshot-edit snapshot-info snapshot-parent snapshot-revert
    domain snapshotname / xpath: snapshot-dumpxml
    domain source: domhostname
    domain source target targetbus driver subdriver iothread cache io type mode sourcetype serial wwn alias address source-protocol source-host-name source-host-transport source-host-socket / throttle-groups: attach-disk
    domain start count: cpu-stats
    domain storage: undefine
    domain target: detach-disk
    domain target / duration: dompmsuspend
    domain time: domtime
    domain type: domdisplay
    domain type action: set-lifecycle-action
    domain type mac: detach-interface
    domain type source target mac script model alias inbound outbound source-mode: attach-interface
    domain uri key set: metadata
    domain user: get-user-sshkeys
    domain user file: set-user-sshkeys
    domain user password: set-user-password
    domain vcpu cpulist: vcpupin
    domain vcpulist: setvcpu
    domain weight device-weights device-read-iops-sec device-write-iops-sec device-read-bytes-sec device-write-bytes-sec: blkiotune
    domain xml: managedsave-define
    domain xmlfile: checkpoint-create snapshot-create
    domain*: domstats
    file: cpu-baseline cpu-compare define iface-define net-create net-define nodedev-create nodedev-define nwfilter-binding-create nwfilter-define pool-create pool-define save-image-edit secret-define
    file / xpath: save-image-dumpxml
    file pass-fds: create
    file virttype emulator arch machine: hypervisor-cpu-compare
    file virttype emulator arch machine model: hypervisor-cpu-baseline
    file xml: save-image-define
    file xml / parallel-channels: restore
    format config: domxml-from-native
    format xml / domain: domxml-to-native
    interface: iface-destroy iface-edit iface-mac iface-name iface-start iface-undefine
    interface / xpath: iface-dumpxml
    interface bridge delay: iface-bridge
    name: connect
    name type source-host source-path source-dev source-name target source-format auth-type auth-username secret-usage secret-uuid adapter-name adapter-wwnn adapter-wwpn adapter-parent adapter-parent-wwnn adapter-parent-wwpn adapter-parent-fabric-wwn source-protocol-ver source-initiator: pool-create-as pool-define-as
    network: net-autostart net-destroy net-edit net-info net-name net-port-list net-start net-undefine net-uuid
    network / xpath: net-dumpxml
    network command section xml parent-index: net-update
    network event timeout: net-event
    network file: net-port-create
    network mac: net-dhcp-leases
    network new-desc*: net-desc
    network port: net-port-delete
    network port / xpath: net-port-dumpxml
    network uri key set: net-metadata
    nwfilter: nwfilter-edit nwfilter-undefine
    nwfilter / xpath: nwfilter-dumpxml
    pagesize pagecount cellno: allocpages
    pid: qemu-attach
    pool: pool-autostart pool-build pool-delete pool-destroy pool-edit pool-info pool-name pool-refresh pool-start pool-undefine pool-uuid vol-list
    pool / xpath: pool-dumpxml
    pool event timeout: pool-event
    pool file: vol-create
    pool file vol inputpool: vol-create-from
    pool name capacity allocation format backing-vol backing-vol-format: vol-create-as
    secret: secret-get-value secret-undefine
    secret / xpath: secret-dumpxml
    secret base64 / file: secret-set-value
    secret event timeout: secret-event
    shm-pages-to-scan shm-sleep-millisecs shm-merge-across-nodes: node-memory-tune
    target duration: nodesuspend
    type: maxvcpus pool-list
    type host port initiator: find-storage-pool-sources-as
    type srcSpec: find-storage-pool-sources
    virttype emulatorbin arch machine / xpath: domcapabilities
    vol: vol-name vol-pool
    vol capacity pool: vol-resize
    vol file pool offset length: vol-download vol-upload
    vol newname pool: vol-clone
    vol pool: vol-delete vol-info vol-key vol-path
    vol pool / xpath: vol-dumpxml
    vol pool algorithm: vol-wipe
  `.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const [, left, ops] = /** @type {RegExpExecArray} */ (/^(.*?): (.*)$/.exec(line));
    const [list, named = ''] = ` ${left === '-' ? '' : left}`.split(' /');
    const words = (/** @type {string} */ t) => t.split(' ').filter(Boolean);
    for (const op of ops.split(' ')) TABLE.set(op, { slots: words(list).map((w) => w.replace('*', '')), named: words(named), many: list.endsWith('*') });
  }
  // 操作の名前から、書ける引数を返す。知らない操作は null
  spec.slotsOf = (/** @type {string} */ op) => TABLE.get(op) || null;

  // 決まった値しか書けない引数。ほかの値は、エラーになる
  const FD = { re: /^\d+(?:,\d+)*$/, what: '渡すファイルの番号' };
  const HOW = { re: /^(?:acpi|agent|initctl|signal|paravirt)(?:,(?:acpi|agent|initctl|signal|paravirt))*$/, what: '止め方（acpi、agent など）' };
  const VALUES = /** @type {Record<string, { re: RegExp, what: string }>} */ ({ start: FD, create: FD, shutdown: HOW, reboot: HOW });

  spec.fail = (/** @type {any} */ info, /** @type {(v: string) => string} */ C) => {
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
  };
})(typeof window !== 'undefined' ? window : globalThis);
