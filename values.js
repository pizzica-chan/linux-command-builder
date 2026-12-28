/*
 * オプションの値や引数の意味を日本語にする。
 * 種類（kind）ごとの関数は { text, note } を返す。text は説明の {v} に入り、note は値の下に添える。
 * 読めない形の値は null を返す。推測で説明しない
 */
(function (root) {
  'use strict';

  // 入力した文字を、画面でコードとして見せる印を付ける（app.js が <code> にする）
  const MAX = 80;
  const C = (s) => `\u0001${String(s).length > MAX ? `${String(s).slice(0, MAX)}…` : s}\u0002`;
  const uncode = (s) => s.replace(/[\u0001\u0002]/g, '');

  const SIGNALS = {
    HUP: [1, '端末などとの接続が切れたことを知らせる。設定を読み直させるのにもよく使う'],
    INT: [2, 'Ctrl+C と同じ割り込み'],
    QUIT: [3, '終わらせて、異常終了の記録（コアファイル）を残させる。Java は終わらずに、スレッドダンプを出力する'],
    KILL: [9, '強制的に終わらせる。相手は後始末ができない'],
    USR1: [10, '意味はプログラムが決める'],
    USR2: [12, '意味はプログラムが決める'],
    TERM: [15, '終わるように頼む。相手は後始末をしてから終われる'],
    CHLD: [17, '子プロセスの状態が変わったことを知らせる'],
    CONT: [18, '止めていたものを、また動かす'],
    STOP: [19, '一時的に止める'],
    TSTP: [20, 'Ctrl+Z と同じ一時停止'],
  };
  function signalName(s) {
    const v = String(s).toUpperCase().replace(/^SIG/, '');
    if (SIGNALS[v]) return { name: v, num: SIGNALS[v][0], desc: SIGNALS[v][1] };
    const hit = Object.entries(SIGNALS).find(([, x]) => String(x[0]) === v);
    if (hit) return { name: hit[0], num: hit[1][0], desc: hit[1][1] };
    if (v === '0') return { name: '0', num: 0, desc: '何も送らず、プロセスがあるかどうかだけを確かめる' };
    return /^\d+$/.test(v) && Number(v) <= 64 ? { name: v, num: Number(v), desc: '' } : null;
  }

  // ---------- 権限 ----------

  /** @type {[number, string][]} */
  const BITS = [[4, '読み'], [2, '書き'], [1, '実行']];
  const bits = (d) => (d === 0 ? '何もできない' : BITS.filter(([b]) => d & b).map(([, t]) => t).join('と'));
  function octalMode(v) {
    const m = /^=?([0-7])?([0-7])([0-7])([0-7])$/.exec(v);
    if (!m) return null;
    const [u, g, o] = [m[2], m[3], m[4]].map(Number);
    const same = g === o;
    const list = same ? [`所有者は${bits(u)}`, `グループとそのほかの人は${bits(g)}`] : [`所有者は${bits(u)}`, `グループは${bits(g)}`, `そのほかの人は${bits(o)}`];
    if (u === g && g === o) list.splice(0, list.length, `所有者も、グループも、そのほかの人も、${bits(u)}${u ? 'ができる' : ''}`);
    const sp = Number(m[1] || 0);
    const extra = [sp & 4 && 'setuid（所有者として実行される）', sp & 2 && 'setgid（グループとして実行される。ディレクトリでは、中に作るものが同じグループになる）', sp & 1 && 'スティッキービット（ディレクトリの中のものを持ち主しか消せない）'].filter(Boolean);
    return list.join('、') + (extra.length ? `。${extra.join('、')}も付ける` : '');
  }
  // 権限の指定が誤っているとき、その理由（「…ので」まで）。正しければ空
  /** @param {string} v @returns {string} */
  function modeError(v) {
    if (/^[-+=]?0*[0-7]{1,4}$/.test(v)) return '';
    if (/^\d+$/.test(v)) return /[89]/.test(v) ? '権限の数に使えるのは 0 から 7 までなので' : '権限の数が大きすぎるので';
    for (const part of v.split(',')) {
      if (/^[ugoa]*(?:[-+=](?:[rwxXst]*|[ugo]|[0-7]{1,4}))+$/.test(part)) continue;
      const m = /^([^-+=]*)([-+=])(.*)$/.exec(part);
      if (!m) return `権限の指定 ${C(part)} に、${C('+')}、${C('-')}、${C('=')} のどれもないので`;
      const who = m[1].match(/[^ugoa]/);
      if (who) return /[rwxXst]/.test(who[0]) ? `権限 ${C(who[0])} が、${C(m[2])} の前に書いてあるので` : `だれの権限かを表す文字に、${C(who[0])} はないので`;
      const perm = m[3].match(/[^-+=rwxXstugo]/);
      if (perm) return `権限を表す文字に、${C(perm[0])} はないので`;
      return `${C(part)} のように、${C('u')}、${C('g')}、${C('o')} の権限を写す文字を、ほかの文字と一緒には書けないので`;
    }
    return '';
  }
  function symbolicMode(v) {
    const WHO = { u: '所有者', g: 'グループ', o: 'そのほかの人', a: '全員' };
    const PERM = { r: '読み', w: '書き', x: '実行', X: '実行（ディレクトリか、もう誰かが実行できるものだけ）', s: 'setuid や setgid', t: 'スティッキービット' };
    const out = [];
    for (const part of v.split(',')) {
      const m = /^([ugoa]*)((?:[-+=](?:[rwxXst]*|[ugo]))+)$/.exec(part);
      if (!m) return null;
      const who = m[1] ? (m[1].includes('a') || new Set(m[1]).size === 3 ? '全員' : [...new Set(m[1])].map((c) => WHO[c]).join('と')) : '全員（umask で外す権限を除く）';
      for (const a of m[2].match(/[-+=][^-+=]*/g)) {
        const p = a.slice(1);
        const perm = /^[ugo]$/.test(p) ? `${WHO[p]}と同じ権限` : p ? [...p].map((c) => (c === 's' && /^[ug]$/.test(m[1]) ? { u: 'setuid（プログラムが所有者として実行される）', g: 'setgid（プログラムなら、そのグループとして実行される。ディレクトリなら、中に作るものが同じグループになる）' }[m[1]] : PERM[c])).join('と') : '';
        // u+t や o+s は、エラーにならずに、何も変えない
        const none = a[0] !== '=' && m[1] && !m[1].includes('a') && p && [...p].every((c) => (c === 't' ? !m[1].includes('o') : c === 's' && !/[ug]/.test(m[1])));
        if (none) { out.push(`${p === 't' ? `${C('t')}（スティッキービット）は、${C('o')} か ${C('a')} に付けるもの` : `${C('s')}（setuid と setgid）は、${C('u')} か ${C('g')} に付けるもの`}なので、何も変わらない`); continue; }
        // chmod u+ は、エラーにならずに、何も変えない
        if (!p && a[0] !== '=') out.push(`${who}${a[0] === '+' ? 'に加える' : 'から外す'}権限が書かれていないので、何も変わらない`);
        else if (p === 's' && /^[ug]$/.test(m[1]) && a[0] !== '=') out.push(`${perm}を${a[0] === '+' ? '付ける' : '外す'}`);
        else if (p === 't' && a[0] !== '=') out.push(`スティッキービット（ディレクトリの中のものを、持ち主しか消せない）を${a[0] === '+' ? '付ける' : '外す'}`);
        else if (a[0] === '+') out.push(`${who}に${perm}${/権限$|^[^と]*(?:ビット|setgid)$/.test(perm) ? '' : 'の権限'}を加える`);
        else if (a[0] === '-') out.push(`${who}から${perm}${/権限$|^[^と]*(?:ビット|setgid)$/.test(perm) ? '' : 'の権限'}を外す`);
        else out.push(p ? `${who}の権限を${perm}だけにする` : `${who}の権限をなくす`);
      }
    }
    return out.join('。');
  }

  // ---------- 日時の形式（date の +%Y など） ----------

  const DATE = { Y: '年（4 桁）', y: '年の下 2 桁', m: '月', d: '日', e: '日（1 桁のときは空白を付ける）', H: '時（24 時間）', I: '時（12 時間）', M: '分', S: '秒', F: '年-月-日', T: '時:分:秒', D: '月/日/年の下 2 桁', R: '時:分', s: '1970 年からの秒数', N: 'ナノ秒', j: '1 年の中の何日目か', a: '曜日（短い形）', A: '曜日', b: '月の名前（短い形）', B: '月の名前', u: '曜日の番号（1 が月曜）', w: '曜日の番号（0 が日曜）', Z: 'タイムゾーンの名前', z: 'タイムゾーンの時差', p: '午前か午後', V: '週の番号（ISO）', n: '改行', t: 'タブ', '%': '% の文字', c: '日時（言語の設定に合わせた形）', x: '日付（言語の設定に合わせた形）', X: '時刻（言語の設定に合わせた形）', '3N': 'ミリ秒' };
  function dateFormat(v) {
    const list = [];
    for (const m of v.matchAll(/%[-_0^#]?(3N|:*[A-Za-z%])/g)) {
      const d = DATE[m[1]];
      if (!d) return null;
      if (!list.some((x) => x[0] === m[0])) list.push([m[0], d]);
    }
    return list.length ? list.map(([k, d]) => `${C(k)} は${d}`).join('、') : null;
  }

  // ---------- 種類ごとの値 ----------

  const UNIT = { c: 'バイト', w: '2 バイト', b: '512 バイト', k: 'KiB', M: 'MiB', G: 'GiB', '': '512 バイト' };

  // systemd の設定のうち、名前だけでは分かりにくいもの
  /** @type {Record<string, (v: string) => string>} */
  const SDPROP = {
    MemoryMax: (v) => `使えるメモリを ${v} までにする。超えると、強制的に終わらせる`,
    MemoryHigh: (v) => `メモリを ${v} より多く使うと、動きを遅くして減らさせる`,
    CPUQuota: (v) => `使える CPU の時間を ${v} までにする（100% で CPU 1 つ分）`,
    CPUWeight: (v) => `CPU を取り合うときの割合を ${v} にする（何もしていなければ 100）`,
    IOWeight: (v) => `ディスクを取り合うときの割合を ${v} にする（何もしていなければ 100）`,
    TasksMax: (v) => `作れるプロセスとスレッドの数を、合わせて ${v} までにする`,
    RuntimeMaxSec: (v) => `${v} の時間がたったら終わらせる`,
    WorkingDirectory: (v) => `ディレクトリ ${v} で動かす`,
    User: (v) => `ユーザー ${v} として動かす`,
    Restart: (v) => `終わったときに、自動で起動し直すかを ${v} にする`,
  };
  /** @type {Record<string, string>} */
  const INOTIFY = { access: '読まれた', modify: '中身が変わった', attrib: '権限や日時が変わった', close_write: '書き込みが終わって閉じた', close_nowrite: '読むだけで閉じた', close: '閉じた', open: '開いた', moved_to: 'ほかから移ってきた', moved_from: 'ほかへ移った', move: '移った', create: 'ファイルができた', delete: 'ファイルが消えた', delete_self: '見張っているもの自体が消えた', move_self: '見張っているもの自体が移った', unmount: 'マウントが外れた' };
  const KINDS = {
    // ssh の -o に書く設定のうち、よく使うもの
    sshopt(v) {
      const m = /^(\w+)[= ]\s*(.+)$/.exec(v);
      if (!m) return null;
      const val = m[2].toLowerCase();
      const t = {
        stricthostkeychecking: { no: '相手が本物か（前と同じ鍵か）を確かめずにつなぐ', off: '相手が本物か（前と同じ鍵か）を確かめずにつなぐ', 'accept-new': '初めての相手は受け入れ、前と鍵が変わった相手は断る', yes: '記録にない相手や、鍵が変わった相手を断る', ask: '初めての相手のとき、つないでよいかを聞く' }[val],
        userknownhostsfile: val === '/dev/null' ? 'つないだ相手の記録を残さない' : `つないだ相手の記録に ${C(m[2])} を使う`,
        connecttimeout: `つながるまで、${m[2]} 秒より長くは待たない`,
        serveraliveinterval: `${m[2]} 秒ごとに合図を送って、接続が切れないようにする`,
        serveralivecountmax: `合図に ${m[2]} 回続けて返事がなければ、切る`,
        batchmode: val === 'yes' ? 'パスワードなどを聞かない（鍵で入れなければ、失敗で終わる）' : '',
        passwordauthentication: val === 'no' ? 'パスワードでのログインを使わない' : '',
        pubkeyauthentication: val === 'no' ? '鍵でのログインを使わない' : '',
        identitiesonly: val === 'yes' ? '指定した鍵だけを使う' : '',
        proxyjump: `${C(m[2])} を経由してつなぐ`,
        loglevel: val === 'error' || val === 'quiet' ? '警告や案内を表示しない' : '',
      }[m[1].toLowerCase()];
      return t ? { text: C(v), note: t } : null;
    },
    // inotifywait の -e に書く出来事
    inotify(v) {
      const list = v.split(',').map((k) => [k, INOTIFY[k.toLowerCase()]]);
      return list.every(([, t]) => t) ? { text: C(v), note: list.map(([k, t]) => `${C(k || '')} は、${t}とき`).join('。') } : null;
    },
    // setfacl の u:alice:rw
    acl(v) {
      const list = v.split(',').map((s) => {
        const m = /^(d(?:efault)?:)?([ugom])(?:ser|roup|ther|ask)?:([^:]*)(?::([rwxX-]*))?$/.exec(s);
        if (!m) return null;
        const who = { u: m[3] ? `ユーザー ${C(m[3])}` : '所有者', g: m[3] ? `グループ ${C(m[3])}` : '所有しているグループ', o: 'そのほかの人', m: '加えた権限の上限' }[m[2]];
        const perm = m[4] === undefined ? '' : [['r', '読み'], ['w', '書き'], ['x', '実行'], ['X', '実行（ディレクトリなど）']].filter(([k]) => (m[4] || '').includes(k)).map(([, t]) => t).join('と') || '何もできない';
        return `${m[1] ? '中に新しく作るものでは、' : ''}${who}${perm ? `は${perm}` : ''}`;
      });
      return list.every(Boolean) ? { text: C(v), note: list.join('。') } : null;
    },
    // umask の 022。新しいファイルは 666 から、ディレクトリは 777 から、その分を外す
    umask(v) {
      if (!/^[0-7]{1,4}$/.test(v)) return null;
      const d = v.padStart(3, '0').slice(-3).split('').map(Number);
      const file = d.map((n) => 6 & ~n).join('');
      return { text: C(v), note: `新しいファイルの権限は ${file}（${octalMode(file)}）、新しいディレクトリの権限は ${d.map((n) => 7 & ~n).join('')} になる` };
    },
    sdprop(v) {
      const m = /^(\w+)=([\w.%/:+-]+)$/.exec(v);
      return m && Object.prototype.hasOwnProperty.call(SDPROP, m[1]) ? { text: C(v), note: SDPROP[m[1]](m[2]) } : null;
    },
    mode(v) {
      const t = octalMode(v) || symbolicMode(v);
      return t ? { text: C(v), note: t } : null;
    },
    signal(v) {
      const s = signalName(v);
      return s ? { text: `${C(v)}${s.desc ? `（${s.desc}）` : ''}` } : null;
    },
    datefmt(v) {
      const t = v[0] === '+' ? dateFormat(v.slice(1)) : null;
      return t ? { text: C(v), note: t } : null;
    },
    // find の -mtime など。24 時間を 1 日と数え、端数は切り捨てて比べる
    days(v) {
      const m = /^([-+]?)(\d+)$/.exec(v);
      if (!m) {
        const name = /^"?([-+]?)"?(\$\{?\w+\}?)"?$/.exec(v);
        return name ? { text: `${C(name[2])} 日${name[1] === '+' ? 'より前' : name[1] === '-' ? '以内' : '前'}のもの` } : null;
      }
      const d = Number(m[2]);
      if (m[1] === '+') return { text: `${d + 1} 日以上前のもの`, note: `24 時間を 1 日と数え、端数を切り捨ててから比べます。そのため、+${d} は「${d} 日より前」ではなく、${d + 1} 日（${(d + 1) * 24} 時間）以上前のものです` };
      if (m[1] === '-') return { text: d === 0 ? '今より先のもの' : `${d} 日以内のもの` };
      return { text: d === 0 ? '24 時間以内のもの' : `${d} 日以上、${d + 1} 日より短い前のもの` };
    },
    minutes(v) {
      const m = /^"?([-+]?)"?(\d+|\$\{?\w+\}?)"?$/.exec(v);
      if (!m) return null;
      if (m[2][0] === '$') m[2] = C(m[2]);
      if (m[1] === '+') return { text: `${m[2]} 分より前のもの` };
      if (m[1] === '-') return { text: `${m[2]} 分以内のもの` };
      return { text: `ちょうど ${m[2]} 分前のもの` };
    },
    // find の -size は単位の大きさに切り上げてから比べる
    fsize(v) {
      const m = /^([-+]?)(\d+)([cwbkMG]?)$/.exec(v);
      if (!m) return null;
      const n = Number(m[2]);
      const show = (x) => (m[3] === 'w' || m[3] === 'b' || m[3] === '' ? `${x} × ${UNIT[m[3]]}` : `${x} ${UNIT[m[3]]}`);
      if (m[1] === '+') return { text: `${show(n)} より大きいもの` };
      if (m[1] === '-') return n <= 1 && m[3] !== 'c' ? { text: '0 バイトのもの', note: '大きさを単位に切り上げてから比べるので、1 バイトのファイルも 1 と数えます。そのため、空のファイルだけが合います' } : { text: m[3] === 'c' ? `${show(n)} より小さいもの` : `${show(n - 1)} 以下のもの` };
      return { text: m[3] === 'c' || n === 0 ? `ちょうど ${show(n)} のもの` : `${show(n - 1)} より大きく、${show(n)} 以下のもの` };
    },
    perm(v) {
      const m = /^([-/]?)([0-7]{3,4})$/.exec(v);
      if (m) {
        const t = octalMode(m[2]);
        if (!m[1]) return { text: `ちょうど ${C(m[2])} のもの`, note: t };
        return { text: m[1] === '-' ? `${C(m[2])} の権限をすべて含むもの` : `${C(m[2])} の権限のどれかを含むもの`, note: `${C(m[2])} は、${t}` };
      }
      return { text: `${C(v)} に合うもの` };
    },
    headnum(v, opt) {
      const unit = opt.key === '-c' ? '' : ' 行';
      const what = (s) => (unit ? `${s} 行` : byteSize(s));
      const m = /^(-?)(\d+\w*)$/.exec(v);
      if (!m) return null;
      return { text: m[1] ? `最後の ${what(m[2])}を除いて、残りを` : `最初の ${what(m[2])}を` };
    },
    tailnum(v, opt) {
      const what = (s) => (opt.key === '-c' ? byteSize(s) : `${s} 行`);
      const m = /^([-+]?)(\d+\w*)$/.exec(v);
      if (!m) return null;
      if (m[1] === '+') return { text: `${m[2]} ${opt.key === '-c' ? 'バイト目' : '行目'}から最後までを` };
      return { text: `最後の ${what(m[2])}を` };
    },
    sortkey(v) {
      const m = /^(\d+)(?:\.(\d+))?([bdfgiMhnRrV]*)(?:,(\d+)(?:\.(\d+))?([bdfgiMhnRrV]*))?$/.exec(v);
      if (!m) return null;
      const from = `${m[1]} 列目${m[2] ? `の ${m[2]} 文字目` : ''}`;
      const where = !m[4] ? `${from}から行の終わりまで` : m[4] === m[1] && !m[2] && !m[5] ? from : `${from}から ${m[4]} 列目${m[5] ? `の ${m[5]} 文字目` : 'の終わり'}まで`;
      const FLAGS = { n: '数の大きさで比べる', r: '逆の順', h: '単位付きの数で比べる', f: '大文字と小文字を区別しない', V: 'バージョン番号で比べる', g: '小数なども含む数で比べる', b: '先頭の空白を無視する', M: '月の名前で比べる', d: '英数字と空白だけで比べる', i: '表示できない文字を無視する', R: 'ランダムな順に並べる' };
      const fl = [...new Set(m[3] + (m[6] || ''))].map((c) => FLAGS[c]);
      return { text: where, note: fl.length ? `この列は${fl.join('、')}` : '' };
    },
    cutlist(v, opt) {
      const unit = { '-f': '列目', '-c': '文字目', '-b': 'バイト目' }[opt.key];
      const out = [];
      for (const p of v.split(',')) {
        const m = /^(\d*)(-?)(\d*)$/.exec(p);
        if (!m || !p || p === '-') return null;
        out.push(!m[2] ? `${m[1]} ${unit}` : m[1] && m[3] ? `${m[1]} から ${m[3]} ${unit}まで` : m[1] ? `${m[1]} ${unit}から最後まで` : `最初から ${m[3]} ${unit}まで`);
      }
      return { text: out.join('と') };
    },
    duration(v) {
      const m = /^(\d+(?:\.\d+)?)([smhd]?)$/.exec(v);
      return m ? { text: `${m[1]} ${{ s: '秒', m: '分', h: '時間', d: '日', '': '秒' }[m[2]]}` } : null;
    },
    owner(v) {
      const m = /^([^:]*)(:?)([^:]*)$/.exec(v);
      if (!m) return null;
      if (m[1] && m[3]) return { text: C(v), note: `所有者を ${C(m[1])}、グループを ${C(m[3])} にする` };
      if (m[1] && m[2]) return { text: C(v), note: `所有者を ${C(m[1])}、グループをそのユーザーの主なグループにする` };
      if (m[3]) return { text: C(v), note: `グループだけを ${C(m[3])} にする` };
      return { text: C(v) };
    },
    remote(v) {
      const m = /^(?:([^@/:\s]+)@)?(\[[^\]/]+\]|[^/:\s]+):(?!\/\/)(.*)$/.exec(v);
      if (!m) return null;
      return { text: C(v), note: `マシン ${C(m[2].replace(/^\[(.*)\]$/, '$1'))}${m[1] ? ` に、ユーザー ${C(m[1])} としてつないだとき` : ' '}の ${m[3] ? C(m[3]) : 'ホームディレクトリ'}` };
    },
    host(v) {
      const m = /^([^@\s]+)@([^@\s]+)$/.exec(v);
      return m ? { text: C(v), note: `マシン ${C(m[2])} に、ユーザー ${C(m[1])} として` } : null;
    },
    forward(v) {
      const m = /^(?:([^:]*):)?(\d+):([^:]+):(\d+)$/.exec(v);
      return m ? { text: `手元のポート ${m[2]} への接続を、つないだ先から見た ${C(`${m[3]}:${m[4]}`)} に転送する` } : { text: `手元への接続を、つないだ先を通して転送する（${C(v)}）` };
    },
    ports(v) {
      const m = /^(?:([\d.]+):)?(\d+):(\d+)(?:\/(tcp|udp))?$/.exec(v);
      return m ? { text: `手元のポート ${m[2]} への接続を、コンテナのポート ${m[3]} につなぐ${m[1] ? `（手元のアドレス ${C(m[1])} だけ）` : ''}` } : { text: `ポートを公開する（${C(v)}）` };
    },
    volume(v) {
      const m = /^([^:]+):([^:]+)(?::([a-zA-Z,]+))?$/.exec(v);
      if (!m) return { text: `ボリュームをつなげる（${C(v)}）` };
      const src = /^[/.~$`]/.test(m[1]) ? `手元の ${C(m[1])}` : `ボリューム ${C(m[1])}`;
      const ro = Boolean(m[3] && m[3].split(',').includes('ro'));
      return { text: `${src} を、コンテナの中の ${C(m[2])} から${ro ? '読めるようにする（書き込みはできない）' : '読み書きできるようにする'}`, note: 'コピーではなく、同じものを共有します' };
    },
    // エラーになる書き方のときは、何をするかを書かない。-E があるかはここでは分からないので、どちらでも誤りになるものだけ
    sed(v) { const t = [false, true].every((extended) => sedScan(v, { extended, part: true }).why) ? '' : explainSed(v); return { text: C(v), note: t || '' }; },
    awk(v) { const t = explainAwk(v); return { text: C(v), note: t || '' }; },
    trset(v) {
      const CLASS = { alpha: '英字', digit: '数字', alnum: '英数字', upper: '大文字', lower: '小文字', space: '空白や改行', blank: '空白とタブ', punct: '記号', cntrl: '制御文字', print: '表示できる文字', graph: '空白以外の表示できる文字', xdigit: '16 進数の文字' };
      const m = /^\[?:?([a-z]+):\]$/.exec(v);
      if (m && CLASS[m[1]]) return { text: C(v), note: CLASS[m[1]] };
      const E = { '\\n': '改行', '\\t': 'タブ', '\\r': 'CR（Windows の改行の一部）', '\\0': 'ヌル文字', '\\000': 'ヌル文字', ' ': '空白' };
      if (E[v]) return { text: C(v), note: E[v] };
      const R = { 'a-z': '小文字の英字', 'A-Z': '大文字の英字', '0-9': '数字', 'a-zA-Z': '英字', 'A-Za-z': '英字', 'a-zA-Z0-9': '英数字', 'A-Za-z0-9': '英数字' };
      return R[v] ? { text: C(v), note: R[v] } : null;
    },
    jq(v) {
      if (v === '.') return { text: C(v), note: '入力をそのまま（読みやすく整えて）出力する' };
      if (v === 'keys') return { text: C(v), note: 'キーの一覧' };
      if (v === 'length') return { text: C(v), note: '長さや、項目の数' };
      const m = /^(?:\.(?:[A-Za-z_]\w*|"[^"]+")?(?:\[\d*\])?)+$/.exec(v);
      if (!m) return null;
      const steps = v.match(/\.?(?:[A-Za-z_]\w*|"[^"]+")|\[\d*\]/g) || [];
      const out = steps.map((s) => (s === '[]' ? 'すべての要素' : s[0] === '[' ? `${Number(s.slice(1, -1)) + 1} 番目の要素` : `項目 ${C(s.replace(/^\./, ''))}`));
      return { text: C(v), note: `${out.join(' の中の ')} を取り出す` };
    },
  };
  function byteSize(s) {
    const m = /^(\d+)(.*)$/.exec(s);
    return m[2] ? `${C(s)} バイト`.replace(' バイト', '') : `${m[1]} バイト`;
  }

  // ---------- sed ----------

  // 区切りの文字までを、\ で消した区切りを飛ばして読む。regex なら、[ ] の中の区切りも飛ばす（s/[/]/x/。sed 4.9 で確かめた）
  /** @param {string} s @param {number} i @param {string} d @param {boolean} [regex] @returns {[string, number] | null} */
  function until(s, i, d, regex = false) {
    let out = '';
    while (i < s.length) {
      if (s[i] === '\\' && i + 1 < s.length) { out += s[i + 1] === d && d !== '/' ? s[i + 1] : s.slice(i, i + 2); i += 2; continue; }
      if (s[i] === d) return [out, i + 1];
      const set = regex && s[i] === '[' ? /^\[\^?\]?(?:\[([:.=])[\s\S]*?\1\]|[^\]])*\]/.exec(s.slice(i)) : null;
      if (set && !set[0].includes('\n')) { out += set[0]; i += set[0].length; continue; }
      if (regex && s[i] === '[') return null;
      out += s[i++];
    }
    return null;
  }

  /** 1 文字だけで書く命令。%s には、どの行に対してするかが入る @type {Record<string, string>} */
  const SED_ONE = {
    d: '%sを消す', p: '%sを表示する', '=': '%sの行番号を表示する', l: '%sを、見えない文字も記号にして表示する',
    n: '%sを読んだら、次の行に進む', N: '%sに、次の行を改行でつなげる', D: '%sの、最初の改行までを消してやり直す', P: '%sの、最初の改行までを表示する',
    h: '%sを覚えておく', H: '%sを、覚えておいたものの後ろに足す', g: '%sを、覚えておいたものに置き換える', z: '%sを空にする', F: '%sを読んだときに、ファイルの名前を表示する', G: '%sの後ろに、覚えておいたものを足す', x: '%sと、覚えておいたものを入れ替える',
  };
  // 画面などに出すだけの場所
  const SCREEN = /^\/dev\/(?:std(?:out|err)|tty\d*|console|fd\/[12]|pts\/\d+)$/;
  // 書いても、ファイルなどが何も変わらない場所。/dev/shm/x のような普通のファイルと、/dev/fd/3 のような、先がファイルかもしれない番号は入れない
  const NOWHERE = /^(?:-|\/dev\/(?:null|zero|full|std(?:out|err)|tty\d*|console|fd\/[12]|pts\/\d+))$/;
  // ディスクを表すもの。開くだけでは、中身は消えない
  const DISK = /^\/dev\/(?:(?:[shv]d|xvd)[a-z]+\d*|(?:nvme|mmcblk|loop|dm-|md|sr|nbd)\d\w*|(?:mapper|disk)\/\S+)$/;
  /**
   * http://[::1]:80 や user@[::1] のような、[ ] で囲んだ IPv6 のアドレスを探す。
   * addr は中身、ok は正しいアドレスか、lead は前に付けたもの、rest は後ろに付けたもの
   * @param {string} text @returns {{ addr: string, ok: boolean, lead: string, rest: string } | null}
   */
  function sixIn(text) {
    const m = /^((?:\w[\w+.-]*:(?:\/\/)?)?(?:[^@/\s]*@)?)\[(?=[^\]]*:[^\]]*:)([0-9a-fA-F:.]+)((?:%[\w.-]+)?)\](?=[:/]|$)/.exec(text);
    if (!m) return null;
    // 終わりの 4 つの数（1.2.3.4）は、2 組分
    const t = m[2].replace(/(^|:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/, (all, a, ...n) => (n.slice(0, 4).every((x) => Number(x) < 256) ? `${a}0:0` : all));
    const halves = t.split('::');
    const list = halves.flatMap((h) => (h ? h.split(':') : []));
    const ok = halves.length < 3 && list.every((g) => /^[0-9a-fA-F]{1,4}$/.test(g)) && (halves.length === 2 ? list.length < 8 : list.length === 8);
    return { addr: m[2] + m[3], ok, lead: m[1], rest: text.slice(m[0].length) };
  }
  /**
   * sed の命令を 1 つずつ読む。prints は、-n を付けても何かを表示する命令（p、=、s///p など）があるか。
   * why は、エラーになるときの理由（sed 4.9 で確かめた）。bad は、sed にない命令の文字。
   * opened は、エラーになる前に w で開いた、書き込み先のファイル（開いた時点で空になる）。clears は、どの行にも何も残らないか。most は、はじめの何行かしか残らないか
   * @param {string} src @param {{ extended?: boolean, part?: boolean, quiet?: boolean }} [how] extended は -E があるか。part は、-f のファイルに続きがあるか。quiet は -n があるか
   * @returns {{ prints: boolean, bad: string, why: string, opened: string[], runs: (string | null)[], clears: boolean, most: boolean }}
   */
  function sedScan(src, { extended = false, part = false, quiet = false } = {}) {
    let i = 0;
    let prints = false;
    /** @type {string[]} */
    const opened = [];
    // 動かすコマンド。null は、読み込んだ行をそのまま動かすもの
    /** @type {(string | null)[]} */
    const runs = [];
    let old = '';
    const stop = (/** @type {string} */ why, bad = '') => ({ prints, bad, why, opened, runs, clears: !why && (gone || (quiet || blanked) && !prints), most: !why && most });
    // すべての行を消す d があるか、すべての行を空にする z のあとか。それまでに、条件で飛ばすことがあれば、分からない
    let gone = false;
    let blanked = false;
    let maybe = false;
    // N;d や 1!d のように、行の終わりか、選んだ 1 行だけが残るものか。pulled は、飛ばすことのあるものが、N だけか
    let most = false;
    let pulled = true;
    let stepped = false; // 1~1 のように、どの行も選ぶものか
    /** @type {{ first: number, step: number } | null} */
    let jump = null; // 2~3 のように、とびとびに選ぶもの
    const FEW = 10; // 残る行が、これまでなら、ほとんど消えるとみなす
    /** @type {boolean[]} */
    const blocks = [];
    let re = ''; // 最後に読んだ、行を選ぶ正規表現
    // 行を選ぶ書き方（3、$、/…/、\%…%、+5、~4）を 1 つ読む。なければ ''、閉じていなければ null
    const address = () => {
      const m = /^(?:[+~]?\d+|[+~]|\$)/.exec(src.slice(i));
      if (m) {
        i += m[0].length;
        const step = /^\d/.test(m[0]) ? /^[ \t]*~[ \t]*\d*/.exec(src.slice(i)) : null;
        if (step) i += step[0].length;
        jump = step ? { first: Number(m[0]), step: Number(step[0].replace(/\D/g, '')) } : null;
        stepped = Boolean(jump && jump.step === 1 && jump.first <= 1);
        return !/^0+$/.test(m[0]) ? m[0] : step && /[1-9]/.test(step[0]) ? '1' : '0';
      }
      re = '';
      const at = src[i] === '/' ? 1 : src[i] === '\\' ? 2 : 0;
      if (!at) return '';
      const r = src[i + at - 1] ? until(src, i + at, src[i + at - 1], true) : null;
      if (!r || BROKEN.test(src.slice(i + at, r[1]))) return null;
      i = r[1] + (/^(?:[ \t]*[IM])*/.exec(src.slice(r[1])) || [''])[0].length;
      re = r[0];
      return groupsOf(r[0]) < 0 ? '(' : '/';
    };
    const line = () => { const m = (/^[^\n]*/.exec(src.slice(i)) || [''])[0]; i += m.length; return m.trim(); };
    const blank = () => { i += (/^[ \t]*/.exec(src.slice(i)) || [''])[0].length; };
    // 正規表現の ( ) の組の数。閉じていないものや、余分なものがあれば -1
    const groupsOf = (/** @type {string} */ re) => {
      const [open, close] = extended ? ['(', ')'] : ['\\(', '\\)'];
      let n = 0;
      let deep = 0;
      for (const x of re.match(/\\[\s\S]|\[\^?\]?(?:\[([:.=])[\s\S]*?\1\]|[^\]])*\]|[\s\S]/g) || []) {
        if (x === open) { n++; deep++; } else if (x === close && --deep < 0) return -1;
      }
      return deep ? -1 : n;
    };
    const UNPAIRED = `${C(extended ? '( )' : '\\( \\)')} の組が、そろっていない`;
    // 正規表現の途中に、そのまま書いた改行
    const BROKEN = /(?:^|[^\\])(?:\\\\)*\n/;
    const OPEN = '行を選ぶ正規表現が閉じていない';
    // w の書き込み先を読む。名前がなければ false
    const file = () => {
      const to = line();
      if (SCREEN.test(to)) prints = true; else if (to && !opened.includes(to)) opened.push(to);
      return Boolean(to);
    };
    const NAMELESS = (/** @type {string} */ c) => `${C(c)} の後ろに、ファイルの名前がない`;
    let depth = 0;
    /** @type {string[]} */
    const marks = [];
    /** @type {string[]} */
    const jumps = [];
    while (i < src.length) {
      if (/[\s;]/.test(src[i])) { i++; continue; }
      stepped = false;
      jump = null;
      const from = address();
      if (from === null) return stop(OPEN);
      if (from === '(') return stop(UNPAIRED);
      if (/^[+~]/.test(from)) return stop(`${C(from)} を、${C(',')} の後ろではない所に書いている`);
      let to = '';
      blank();
      if (from && src[i] === ',') {
        i++;
        blank();
        const next = address();
        if (next === null) return stop(OPEN);
        if (next === '(') return stop(UNPAIRED);
        if (!next) return stop(`${C(',')} の後ろに、どこまでかを書いていない`);
        to = next;
        blank();
      }
      const zero = from === '0' && to !== '/'; // 0r だけは、最初の行の前に入れる書き方
      if (zero && !/^r/.test(src.slice(i))) return stop(`行の指定の ${C('0')} は、${C('0,/…/')} の形でだけ使える`);
      const not = src[i] === '!';
      if (not) { i++; blank(); if (src[i] === '!') return stop(`${C('!')} を 2 つ続けて書いている`); }
      const c = src[i++];
      if (c === undefined) return stop('することを書いていない');
      if (/[;\n]/.test(c)) return stop(`${c === ';' ? `${C(';')} の前` : '行の終わり'}に、することを書いていない`);
      // 1~1、/./、/^/ のように、どの行にも（/./ は、空の行のほかに）合うもの
      const every = !to && (stepped || from === '/' && /^(?:\^|\$|\.|(?:\^?\.\*\$?))$/.test(re));
      const whole = !not && blocks.every(Boolean) && (!from || from === '1' && to === '$' || every);
      const always = whole && !maybe;
      if (c === '{') { depth++; blocks.push(always); continue; }
      if (c === '#') { if (from) return stop('コメントの前に、行の指定がある'); line(); continue; }
      if (c === '}') {
        if (!depth) return stop(`${C('}')} に合う ${C('{')} がない`);
        if (from) return stop(`${C('}')} の前に、行の指定がある`);
        depth--;
        blocks.pop();
      } else if (c === ',') return stop(`${C(',')} の使い方が正しくない`);
      else if (!/[a-zDFGHLNPQRTW=:]/.test(c) || /[fjkmou]/.test(c)) return stop(`sed の命令にない ${C(c)} がある`, c);
      // L は、読むときは通り、動かしたときにエラーになる
      if (c === 'L') old = 'L';
      if (/[dD]/.test(c) && always && !prints) gone = true;
      // 選んだ行を消す（! があれば、選んだ行だけを残す）と、ほとんど残らないか。2~1 は 2 行目からあと、1~5 は 5 行に 1 行、2~0 は 2 行目だけを選ぶ
      const few = jump && !to ? (not ? !jump.step || jump.step >= 5 : jump.step === 1 && jump.first > 1 && jump.first <= FEW + 1)
        : not ? !to && /^(?:\d+|\$)$/.test(from) || from === '1' && Number(to) <= FEW : Number(from) > 1 && Number(from) <= FEW + 1 && to === '$';
      if (c === 'd' && !prints && (pulled && whole || !maybe && blocks.every(Boolean) && few)) most = true;
      if (c === 'z' && always) blanked = true;
      if (/[btTnqQ]/.test(c)) pulled = false;
      // $!N は、最後の行では動かないので、そこで終わることはない
      if (/[btTnNqQ]/.test(c) && !(c === 'N' && not && from === '$' && !to)) maybe = true;
      if (/[sGgxyN]/.test(c)) blanked = false;
      if (/[pPl=aicFrRe]/.test(c)) prints = true;
      if (c === 's' || c === 'y') {
        const d = src[i++];
        if (d === undefined || d === '\n' || d === '\\') return d === '\\' ? { prints: true, bad: '', why: '', opened, runs, clears: false, most: false } : stop(`${C(c)} の後ろに、置き換える中身がない`);
        const OPENED = `${C(`${c}${d}`)} の書き方が、終わりの ${C(d)} で閉じていない`;
        const a = until(src, i, d, c === 's');
        const b = a && until(src, a[1], d);
        if (!a || !b || BROKEN.test(src.slice(i, b[1]))) return stop(OPENED);
        i = b[1];
        if (c === 'y') {
          // \\ や \n や \t と、\ で消した区切りは、1 文字と数える。\x41 のような書き方があれば、数えない
          const size = (/** @type {string} */ t) => [...t.replace(/\\[\\nafvt/]/g, '_')].length;
          if (!/\\[cdox]/.test(a[0] + b[0]) && size(a[0]) !== size(b[0])) return stop(`${C('y')} の、置き換える前と後の文字の数が違う`);
        } else {
          let seen = '';
          for (;;) {
            blank();
            const f = src[i];
            if (f === undefined || /[;\n}#]/.test(f)) break;
            if (f === 'w') { i++; if (!file()) return stop(NAMELESS('w')); break; }
            const n = (/^\d+/.exec(src.slice(i)) || [''])[0];
            if (n ? /\d/.test(seen) : /[gp]/.test(f) && seen.includes(f)) return stop(n ? `${C('s')} の後ろに、何番目かの数を 2 つ書いている` : `${C('s')} の後ろに、${C(f)} を 2 つ書いている`);
            if (n && !Number(n)) return stop(`${C('s')} の後ろの、何番目かの数が ${C(n)} になっている`);
            if (!n && !/[gpiIMme]/.test(f)) return stop(`${C('s')} の後ろに、書けない文字 ${C(f)} がある`);
            if (/[IiMm]/.test(f) && !a[0]) return stop(`${C('s')} の、探す文字を空にしたときに書けない ${C(f)} がある`);
            if (/[pe]/.test(f)) prints = true;
            if (f === 'e') runs.push(null, /\\\d|(?:^|[^\\])&/.test(b[0]) ? '' : b[0].replace(/\\([\s\S])/g, '$1'));
            seen += n || f;
            i += (n || f).length;
          }
          // 正規表現は、後ろの w で書き込み先を開いたあとに調べられる
          const groups = groupsOf(a[0]);
          if (groups < 0) return stop(UNPAIRED);
          const refs = (b[0].replace(/\\\\/g, '').match(/\\[1-9]/g) || []).map((x) => Number(x[1]));
          // s/.*// と s/./ /g は、もとの中身をすべて消す
          if (always && !/&|\\\d/.test(b[0]) && (/^\^?\.\*\$?$/.test(a[0]) || /^\.$/.test(a[0]) && /g/.test(seen)) && !/[\dpe]/.test(seen)) blanked = true;
          const lack = a[0] ? refs.find((n) => n > groups) : undefined;
          if (lack) return stop(`${C(`\\${lack}`)} に当たる ${lack} つ目の ${C(extended ? '( )' : '\\( \\)')} がない`);
        }
      } else if (/[wW]/.test(c)) { if (!file()) return stop(NAMELESS(c)); }
      // a、i、c の文は、行の終わりの \ で次の行に続く
      else if (/[aic]/.test(c)) {
        const text = (/^(?:[^\\\n]|\\[\s\S]|\\$)*/.exec(src.slice(i)) || [''])[0];
        if (!text.trim() && i + text.length >= src.length) return stop(`${C(c)} の後ろに、${c === 'c' ? '置き換える' : '加える'}文がない`);
        i += text.length;
      } else if (/[rR]/.test(c)) { if (!line()) return stop(NAMELESS(c)); }
      else if (c === 'e') runs.push(line() || null);
      else if (/[:btT]/.test(c)) {
        blank();
        const name = (/^[^\s;}]*/.exec(src.slice(i)) || [''])[0];
        i += name.length;
        if (c === ':' && from) return stop(`印を付ける ${C(':')} の前に、行の指定がある`);
        if (c === ':' && !name) return stop(`${C(':')} の後ろに、印の名前がない`);
        if (c === ':') marks.push(name); else if (name) jumps.push(name);
        continue;
      } else if (c === 'v') { i += (/^[^;\n}]*/.exec(src.slice(i)) || [''])[0].length; continue; }
      else if (/[qQlL]/.test(c)) {
        if (/[qQ]/.test(c) && to) return stop(`${C(c)} の前に、行の指定を 2 つ書いている`);
        i += (/^[ \t]*\d*/.exec(src.slice(i)) || [''])[0].length;
      }
      blank();
      if (i < src.length && !/[;}#\n]/.test(src[i])) return stop(`${C(c)} の後ろに、余分な ${C((/^[^\s;}]+/.exec(src.slice(i)) || [''])[0])} がある`);
    }
    if (depth && !part) return stop(`${C('{')} に合う ${C('}')} がない`);
    const lost = part ? undefined : jumps.find((n) => !marks.includes(n));
    return lost === undefined ? stop('', old) : stop(`移る先の印 ${C(lost)} がない`);
  }
  // declare -i の変数に入れるとき、計算をする値か。数だけのものや、$( ) と変数を 1 つだけ書いたものは、そのまま入る
  // declare a[0] の a。値を書いていない、配列の要素の形でなければ ''
  const unset = (/** @type {string} */ v) => (/^([A-Za-z_]\w*)\[[^\]]+\]$/.exec(v) || ['', ''])[1];
  const summed = (/** @type {string} */ v) => !/^\(/.test(v) && /[^\s\d"']/.test(v.replace(/^["']?-/, '')) && !/^["']?\$(?:\w+|\{[^{}]*\}|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))["']?$/.test(v);
  // "A=b c" のように、全体を囲んだものを、A="b c" の形にする。囲まなくてよければ、引用符は外す
  /** @param {string} text */
  function outerQuote(text) {
    const m = /^(["'])([A-Za-z_]\w*\+?=)([\s\S]*)\1$/.exec(text);
    if (!m || m[3].replace(/\\[\s\S]/g, '').includes(m[1])) return text;
    return m[2] + (/^[\w./:@%+,-]*$/.test(m[3]) ? m[3] : m[1] + m[3] + m[1]);
  }
  /** @param {string} src */
  const sedPrints = (src) => sedScan(src).prints;
  /** @param {string} src @returns {string | null} */
  function explainSed(src) {
    // 改行を置き換えるときの決まった書き方。:a;N;$!ba;s/\n/ /g
    const join = /^\s*:(\w+)\s*[;\n]\s*N\s*[;\n]\s*\$!\s*b\s*(\w+)\s*[;\n]\s*s\/\\n\/((?:[^/\\]|\\.)*)\/g\s*$/.exec(src);
    if (join && join[1] === join[2]) return `すべての行をつないで、間の改行を${join[3] ? ` ${C(join[3])} に置き換える` : '消す'}`;
    // 決まった書き方の、短い手順。1 つずつ書くと、かえって何をするのか分からない
    const plain = src.replace(/[\s;]+/g, ';').replace(/^;|;$/g, '');
    const every = /^(?:n;)+d$/.test(plain) ? plain.length / 2 + 0.5 : 0;
    if (every) return every === 2 ? '偶数番目の行を消す（奇数番目の行だけが残る）' : `${every} 行ごとに、${every} 行目を消す`;
    if (plain === '$!N;$!D') return '最後の 2 行だけを残す';
    if (/^1!G;h;\$!d$/.test(plain)) return '行の順番を、上下逆にする';
    if (/^\$!N;\/\^\\\(\.\*\\\)\\n\\1\$\/!P;D$/.test(plain)) return '同じ行が続いたら、1 行だけを残す';
    let i = 0;
    const list = block(0);
    return list && list.length ? few(list.map((x) => x.t), '。続けて、', '編集', '。') : null;

    /**
     * 全体か、{ } の中を読む。読めない命令があれば null。target は、どの行に対してするかを書いたもの
     * @param {number} depth
     * @returns {{ t: string, target: string }[] | null}
     */
    function block(depth) {
      /** @type {{ t: string, target: string }[]} */
      const out = [];
      let moved = false; // n で次の行に進んだあとか
      const skip = () => { while (i < src.length && /[\s;#]/.test(src[i])) i += src[i] === '#' ? (/^[^\n]*/.exec(src.slice(i)) || [''])[0].length : 1; };
      function address() {
        const m = /^(\d+(?:~\d+)?|\$)/.exec(src.slice(i));
        if (m) {
          i += m[0].length;
          if (m[0] === '$') return { t: '最後の行', line: true };
          if (m[0].includes('~')) { const [a, b] = m[0].split('~'); 
            // 0~5 と 5~5 は、5、10、15 行目。2~1 は 2 行目からあとのすべて。2~0 は 2 行目だけ
            const [first, step] = [Number(a), Number(b)];
            if (step === 0) return { t: `${a} 行目`, line: true };
            if (step === 1) return { t: first > 1 ? `${a} 行目から最後までの行` : 'すべての行', line: false };
            return { t: !first || first === step ? `${b} 行ごとの行（${step}、${step * 2}、${step * 3} 行目…）` : `${a} 行目から ${b} 行ごとの行`, line: false };
          }
          return { t: `${m[0]} 行目`, line: true };
        }
        if (src[i] === '/' || (src[i] === '\\' && src[i + 1])) {
          const d = src[i] === '/' ? '/' : src[i + 1];
          const r = until(src, i + (src[i] === '/' ? 1 : 2), d, true);
          if (!r) return null;
          i = r[1];
          const f = /^[IM]*/.exec(src.slice(i))[0];
          i += f.length;
          return { t: `${r[0] ? `${C(r[0])} に合う行` : '最後に使った正規表現に合う行'}${f.includes('I') ? '（大文字と小文字を区別しない）' : ''}`, line: false };
        }
        return undefined;
      }
      while (i < src.length) {
        skip();
        if (i >= src.length) break;
        if (depth && src[i] === '}') { i++; return out; }
        let where = '';
        const a = address();
        if (a === null) return null;
        if (a) {
          while (src[i] === ' ') i++;
          where = a.t;
          if (src[i] === ',') {
            i++;
            while (src[i] === ' ') i++;
            const plus = /^\+(\d+)/.exec(src.slice(i));
            if (plus) { i += plus[0].length; where = `${a.t}と、そのあとの ${plus[1]} 行`; } else {
              const b = address();
              if (!b) return null;
              where = `${a.t}から${b.t}まで`;
            }
          }
        }
        while (src[i] === ' ') i++;
        if (src[i] === '!') { i++; where = `${where || 'すべての行'}以外`; }
        while (src[i] === ' ') i++;
        const c = src[i++];
        const target = where;
        const lines = target || (moved ? 'その行' : depth ? '選んだ行' : 'すべての行');
        const put = (/** @type {string} */ t) => { out.push({ t, target }); };
        // 改行までを読む（ファイルの名前や、加える文）
        const rest = () => { const m = /^[^\n]*/.exec(src.slice(i)); i += m[0].length; return m[0].trim(); };
        // v 4.0 は、版を確かめるだけ
        if (c === 'v') { i += (/^[^;\n}]*/.exec(src.slice(i)) || [''])[0].length; continue; }
        if (c === 's') {
          const d = src[i++];
          if (!d || d === '\n' || d === '\\') return null;
          const from = until(src, i, d, true);
          if (!from) return null;
          const to = until(src, from[1], d);
          if (!to) return null;
          i = to[1];
          const f = /^[gpiIMme\d \t]*/.exec(src.slice(i))[0];
          i += f.length;
          // s/a/b/w ファイル は、行の終わりまでがファイルの名前になる
          const file = src[i] === 'w' ? (i++, rest()) : '';
          const more = [/i/i.test(f) && '大文字と小文字を区別しない', /m/i.test(f) && `${C('^')} と ${C('$')} を、各行の始めと終わりとみなす`, f.includes('p') && '置き換えた行を表示する', f.includes('e') && '置き換えたあとの文字を、コマンドとして実行し、その出力に入れ替える', file && `置き換えた行を、ファイル ${C(file)} にも書き込む`].filter(Boolean);
          const n = /\d+/.exec(f);
          const which = f.includes('g') ? (n ? `${n[0]} 番目以降のすべて` : 'すべて') : n ? `${n[0]} 番目だけ` : '最初の 1 つだけ';
          const act = to[0] ? `${C(to[0])} に置き換える` : '消す';
          put(`${target ? `${target}で、` : ''}${from[0] ? `${C(from[0])} に` : '最後に使った正規表現に'}合う部分を${to[0] ? ' ' : ''}${act}（1 行の中で${which}${more.map((x) => `。${x}`).join('')}）`);
        } else if (c === '{') {
          const inner = block(depth + 1);
          if (!inner || !inner.length) return null;
          const only = inner.length === 1 && target;
          // 1 つだけなら、1 つの文にまとめる
          if (only) put(inner[0].t.startsWith('選んだ行') ? target + inner[0].t.slice('選んだ行'.length) : `${target}${inner[0].target ? 'のうち' : 'で'}、${inner[0].t}`.replace(/^((?:(?!のうち).)*行)以外のうち、((?:(?!のうち).)*行)以外/, '$1でも、$2でもない行'));
          else if (target) put(`${target}に、次の ${inner.length} つを順に行う（${inner.map((x) => x.t).join('、そのあと、')}）`);
          else for (const x of inner) out.push(x);
        } else if (c === 'G' && !/[hHx]/.test(src)) put(`${lines}の後ろに、空の行を足す`);
        else if (SED_ONE[c]) { put(SED_ONE[c].replace('%s', () => lines)); if (c === 'n' && !target) moved = true; }
        else if (c === 'q') { i += /^\s*\d*/.exec(src.slice(i))[0].length; put(depth && !target ? '残りの行を読まずに終わる' : `${target || '最初の行'}まで表示したら終わる`); }
        else if (c === 'Q') { i += /^\s*\d*/.exec(src.slice(i))[0].length; put(`${target || '最初の行'}の前まで表示したら終わる`); }
        else if (c === ':') {
          const m = /^\s*([^\s;]+)/.exec(src.slice(i));
          if (!m) return null;
          i += m[0].length;
          put(`ここに ${C(m[1])} という印を付ける`);
        }
        else if (c === 'b' || c === 't') {
          const m = /^\s*([^\s;}]*)/.exec(src.slice(i));
          i += m[0].length;
          put(`${target ? `${target}なら、` : ''}${c === 't' ? '置き換えができていれば、' : ''}${m[1] ? `印 ${C(m[1])} の所に移る` : '残りの編集をせずに、次の行に進む'}`);
        } else if (/[rwRW]/.test(c)) {
          const name = rest();
          if (!name) return null;
          put(a && a.t === '0 行目' && c === 'r' ? `最初の行の前に、ファイル ${C(name)} の中身を入れる` : c === 'R' ? `${lines}の後ろに、ファイル ${C(name)} の行を、上から 1 行ずつ入れる` : c === 'r' ? `${lines}の後ろに、ファイル ${C(name)} の中身を入れる` : `${lines}${c === 'W' ? 'の、最初の改行まで' : ''}を、ファイル ${C(name)} にも書き込む`);
        }
        else if (c === 'e') {
          const run = rest();
          put(run ? `${lines}の前に、コマンド ${C(run)} を実行した結果を出力する` : `${lines}を、コマンドとして実行した結果に置き換える`);
        }
        else if (c === 'a' || c === 'i' || c === 'c') {
          const m = /^\s*\\?\n?((?:[^\n\\]|\\[\s\S])*)/.exec(src.slice(i));
          i += m[0].length;
          if (!m[1]) return null; // 加える文字がまだない
          put(`${lines}${c === 'a' ? 'の後ろに' : c === 'i' ? 'の前に' : 'を'} ${C(m[1])} ${c === 'c' ? 'に置き換える' : 'の行を加える'}`);
        } else if (c === 'y') {
          const d = src[i++];
          const from = d && until(src, i, d);
          const to = from && until(src, from[1], d);
          if (!to) return null;
          i = to[1];
          put(`${target ? `${target}で、` : ''}${C(from[0])} の文字をそれぞれ ${C(to[0])} の文字に置き換える`);
        } else return null;
        while (src[i] === ' ') i++;
        if (i < src.length && !(/[;\n]/.test(src[i]) || depth && src[i] === '}')) return null;
      }
      return depth ? null : out;
    }
  }

  // ---------- awk ----------

  // print で並べた値。短いものは「1 列目と 2 列目」「1 列目、2 列目、3 列目」のように並べる
  const awkList = (/** @type {string[]} */ list) => (list.some((t) => /[、を]/.test(t.replace(/\u0001[^\u0002]*\u0002/g, ''))) ? list.join('と、') : list.length === 2 ? `${list[0]}${/\u0002$/.test(list[0]) ? ' ' : ''}と${/^[\u0001\d]/.test(list[1]) ? ' ' : ''}${list[1]}` : list.join('、'));

  // `x` の後ろには、空白を入れてから言葉を続ける
  const gap = (/** @type {string} */ t) => (/\u0002$/.test(t) ? `${t} ` : t);
  // この後ろの / は、割り算ではなく、正規表現の始まり
  const AWK_REGEX = /(?:^|[(,~!&|{;=]|\b(?:printf?|return|in))$/;
  // 式の全体が 1 つの ( ) に入っているかを調べる。toupper(substr($0,1,1)) の中の値にも使う
  const awkWhole = (/** @type {string} */ s) => {
    let depth = 0;
    return [...s.replace(/"(?:[^"\\]|\\.)*"/g, '')].every((c) => (c === '(' ? ++depth : c === ')' ? --depth : 0) >= 0) && depth === 0;
  };
  // print の中の 1 つの値
  function awkExpr(e) {
    const s = e.trim();
    let m;
    // 変数などを置き換えた印（explain.js の holes）
    if (/^[\ue000-\ue0ff]$/.test(s)) return C(s);
    if (s === '$0') return '行全体';
    if ((m = /^\$(\d+)$/.exec(s))) return `${m[1]} 列目`;
    if (s === '$NF') return '最後の列';
    if ((m = /^\$([a-z]\w*)$/.exec(s))) return `${C(m[1])} 番目の列`;
    if ((m = /^\$\(NF-(\d+)\)$/.exec(s))) return `最後から ${Number(m[1]) + 1} 番目の列`;
    if (s === 'NR') return '行の番号';
    if (s === 'FNR') return 'そのファイルの中での行の番号';
    if (s === 'NF') return '列の数';
    if (s === 'FILENAME') return 'ファイルの名前';
    if (s === 'length' || s === 'length()') return '行の文字の数';
    if ((m = /^(length|toupper|tolower)\((.+)\)$/.exec(s)) && awkWhole(m[2]) && awkExpr(m[2])) return m[2].trim() === '$0' && m[1] === 'length' ? '行の文字の数' : `${awkExpr(m[2])}${/\u0002$/.test(awkExpr(m[2])) ? ' ' : ''}${{ length: 'の文字の数', toupper: 'を大文字にしたもの', tolower: 'を小文字にしたもの' }[m[1]]}`;
    if ((m = /^substr\(\s*([^,()]+?)\s*,\s*(\d+)\s*(?:,\s*(\d+)\s*)?\)$/.exec(s)) && awkExpr(m[1])) return `${awkExpr(m[1])}の ${m[2]} 文字目から${m[3] ? ` ${m[3]} 文字` : 'あと'}`;
    if ((m = /^"((?:[^"\\]|\\.)*)"$/.exec(s))) return `文字 ${C(m[1])}`;
    if (/^[A-Za-z_]\w*(?:\/NR|\[[\w$]+\])?$/.test(s)) return C(s);
    // ($1 > 3) は、成り立つかどうかを 1 か 0 で表す
    if ((m = /^\((.+)\)$/.exec(s)) && awkWhole(m[1])) { const c = awkCond(m[1]); if (c && /行$/.test(c)) return `${c.replace(/の?行$/, '')}か（成り立てば 1、違えば 0）`; }
    if ((m = /^\/((?:[^/\\]|\\.)*)\/$/.exec(s))) return `行が ${C(m[1])} に合うか（合えば 1、違えば 0）`;
    if ((m = /^!\s*(\$?\w+)$/.exec(s)) && awkExpr(m[1])) return `${gap(awkExpr(m[1]))}が空か 0 か（そうなら 1、違えば 0）`;
    if ((m = /^-\s*(\$\w+|[A-Za-z_]\w*)$/.exec(s)) && awkExpr(m[1])) return `${gap(awkExpr(m[1]))}の、プラスとマイナスを逆にした数`;
    if ((m = /^(int|match|index|strftime|systime|sprintf)\((.*)\)$/.exec(s)) && awkWhole(m[2])) {
      const list = m[2].trim() ? splitOut(m[2], ',').map((x) => x.trim()) : [];
      const [a, b] = list.map(awkExpr);
      const text = list[0] && /^"(?:[^"\\]|\\.)*"$/.test(list[0]) ? C(list[0].slice(1, -1)) : '';
      if (m[1] === 'systime' && !list.length) return '今の時刻（1970 年からの秒数）';
      if (m[1] === 'int' && list.length === 1 && a) return `${gap(a)}の、小数点より下を切り捨てた数`;
      if (m[1] === 'strftime' && (!list.length || text && list.length < 3 && (list.length === 1 || b))) return `${list.length > 1 && list[1] !== 'systime()' ? `時刻 ${b}` : '今の日時'}${/\u0002$/.test(b || '') && list.length > 1 ? ' ' : ''}を${text ? ` ${text} の形` : 'ふつうの形'}にしたもの`;
      if (m[1] === 'match' && list.length === 2 && a && /^(?:\/.*\/|".*")$/.test(list[1])) return `${gap(a)}の中で、${C(list[1].slice(1, -1))} に合う所が始まる位置（なければ 0）`;
      if (m[1] === 'index' && list.length === 2 && a && b) return `${gap(a)}の中で、${gap(b)}が始まる位置（なければ 0）`;
      if (m[1] === 'sprintf' && text && list.slice(1).every(awkExpr)) return `${list.length > 1 ? `${gap(awkList(list.slice(1).map(/** @type {(s: string) => string} */ (awkExpr))))}を ` : ''}${text} の形にした文字`;
      return null;
    }
    // プログラムの中で作った関数
    if ((m = /^([A-Za-z_]\w*)\((.*)\)$/.exec(s)) && !AWK_OWN.test(m[1]) && awkWhole(m[2])) { const list = m[2].trim() ? splitOut(m[2], ',').map(awkValue) : []; if (list.every(Boolean)) return `関数 ${C(m[1])} ${list.length ? `に${/^\u0001/.test(list[0] || '') ? ' ' : ''}${awkList(/** @type {string[]} */ (list))}を渡した` : 'の'}結果`; }
    // a+b や $2/1024 のような計算
    return /^(?:\$?\w+(?:\[[\w$]+\])?|\d+\.\d+)(?:\s*[-+*/%]\s*(?:\$?\w+(?:\[[\w$]+\])?|\d+\.\d+))+$/.test(s) ? `${C(s)} の計算の結果` : null;
  }
  // 数と文字は、そのまま書く
  const awkValue = (/** @type {string} */ v) => { const s = v.trim(); return /^-?\d+(?:\.\d+)?$/.test(s) ? s : /^"[^"]+"$/.test(s) ? C(s.slice(1, -1)) : awkExpr(s); };
  // awk がはじめから持っている関数
  const AWK_OWN = /^(?:length|substr|index|split|g?sub|gensub|match|sprintf|tolower|toupper|sin|cos|atan2|exp|log|sqrt|int|rand|srand|system|close|fflush|strftime|systime|mktime|getline|if|while|for|print|printf|return)$/;
  function awkCond(p) {
    const s = p.trim();
    let m;
    const any = splitOut(s, '||');
    if (any.length > 1) { const parts = any.map(awkCond); return parts.every(Boolean) ? parts.join('か、') : null; }
    const all = splitOut(s, '&&');
    if (all.length > 1) { const parts = all.map(awkCond); return parts.every(Boolean) ? parts.join('のうち、').replace(/行のうち、/g, '行のうち、') : null; }
    // /始め/,/終わり/ のような範囲
    const span = splitOut(s, ',');
    if (span.length === 2) { const [a, b] = span.map(awkCond); return a && b ? `${a}から、${b}まで` : null; }
    if (s === 'NF') return '空でない行';
    // $1 だけなら、空の文字と 0 のときに成り立たない
    if ((m = /^(!?)\s*(\$(?:[1-9]\d*|NF))$/.exec(s))) return `${awkExpr(m[2])}が${m[1] ? '、空か 0 の' : '空でも 0 でもない'}行`;
    if (/^NR\s*==\s*FNR$/.test(s)) return '1 つ目のファイルの行';
    if ((m = /^NR\s*%\s*(\d+)$/.exec(s))) return m[1] === '2' ? '奇数の番号の行' : `番号を ${m[1]} で割り切れない行`;
    if ((m = /^NR\s*%\s*(\d+)\s*==\s*(\d+)$/.exec(s))) return m[1] === '2' ? (m[2] === '0' ? '偶数の番号の行' : '奇数の番号の行') : `番号を ${m[1]} で割った余りが ${m[2]} の行`;
    if ((m = /^(!?)\s*\(?\s*(\$\w+)\s+in\s+(\w+)\s*\)?$/.exec(s)) && awkExpr(m[2])) return `${awkExpr(m[2])}が、${C(m[3])} に覚えた値の中に${m[1] ? 'ない' : 'ある'}行`;
    if ((m = /^\/((?:[^/\\]|\\.)*)\/$/.exec(s))) return `${C(m[1])} に合う行`;
    if ((m = /^!\s*\/((?:[^/\\]|\\.)*)\/$/.exec(s))) return `${C(m[1])} に合わない行`;
    if ((m = /^(\$\w+|\$\(NF-\d+\)|length(?:\([^()]*\))?|[A-Za-z_]\w*(?:\[[^\]]+\])?)\s*(==|!=|>=|<=|>|<|!~|~)\s*(.+)$/.exec(s))) {
      const l = awkExpr(m[1]);
      const raw = m[3].trim();
      const r = /^-?\d+(?:\.\d+)?$/.test(raw) ? raw : /^"[^"]*"$/.test(raw) ? C(raw.slice(1, -1)) : /^[\ue000-\ue0ff]$/.test(raw) ? C(raw) : /^\/.*\/$/.test(raw) ? C(raw.slice(1, -1)) : /^\$\w+$|^NF$/.test(raw) ? awkExpr(raw) : /^[a-z]\w*(?:\[[^\]]+\])?$/.test(raw) ? C(raw) : null;
      if (!l || !r) return null;
      if (m[1] === 'NR') return { '==': `${raw} 行目`, '!=': `${raw} 行目以外の行`, '>': `${raw} 行目よりあとの行`, '>=': `${raw} 行目以降の行`, '<': `${raw} 行目より前の行`, '<=': `${raw} 行目までの行` }[m[2]] || null;
      if (/^(?:==|!=)$/.test(m[2]) && /^(?:\$\w+|[a-z]\w*)$/.test(raw)) return `${l}と${/^\u0001/.test(r) ? ' ' : ''}${r}${/\u0002$/.test(r) ? ' ' : ''}が${m[2] === '==' ? '同じ' : '違う'}行`;
      return { '==': `${l}が ${r} の行`, '!=': `${l}が ${r} ではない行`, '>': `${l}が ${r} より大きい行`, '>=': `${l}が ${r} 以上の行`, '<': `${l}が ${r} より小さい行`, '<=': `${l}が ${r} 以下の行`, '~': `${l}が ${r} に合う行`, '!~': `${l}が ${r} に合わない行` }[m[2]];
    }
    return null;
  }
  // 区切りの文字で分ける。文字列と正規表現の中では分けない。first は、はじめの 1 つだけでよいとき
  function splitOut(s, sep, first = false) {
    const out = [];
    let cur = '';
    let q = '';
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') { cur += c + (s[i + 1] || ''); i++; continue; }
      if (q) { if (c === q) q = ''; cur += c; continue; }
      if (c === '"' || (c === '/' && AWK_REGEX.test(s.slice(0, i).trimEnd()))) q = c;
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (!depth && s.startsWith(sep, i)) { if (first) return [cur]; out.push(cur); cur = ''; i += sep.length - 1; } else cur += c;
    }
    out.push(cur);
    return out;
  }
  // 文字列の外の空白を除いたもの
  const bare = (/** @type {string} */ s) => s.replace(/\s+(?=(?:[^"]*"[^"]*")*[^"]*$)/g, '');
  // 空白で並べた値は、つなげて 1 つになる
  /** @param {string} p @returns {string | null} */
  function awkJoin(p) {
    const one = awkExpr(p);
    if (one) return one;
    const parts = p.trim().match(/"(?:[^"\\]|\\.)*"|\$\(NF-\d+\)|(?:length|toupper|tolower|substr)\([^()]*\)|(?:\$?\w+(?:\[[\w$]+\])?|\d+\.\d+)(?:\s*[-+*/%]\s*(?:\$?\w+(?:\[[\w$]+\])?|\d+\.\d+))*/g);
    if (!parts || parts.map(bare).join('') !== bare(p)) return null;
    const each = parts.map(awkExpr);
    return each.every(Boolean) ? `${each.join('、')}をつなげたもの` : null;
  }
  // 1 つの文。if や for は awkBody が分けてから渡す
  /** @param {string} src @returns {string | null} */
  function awkStep(src) {
    /** @type {string[]} */
    const out = [];
    let s = src.trim();
    let m;
    // print … > "file" や、print … | "sort"
    let to = '';
    if (/^printf?\b/.test(s)) {
      const parts = ['>>', '>', '|&', '|'].map((x) => ({ x, list: splitOut(s, x) })).find((p) => p.list.length === 2 && p.list[1].trim());
      if (parts) {
        const std = /^"\/dev\/(stdout|stderr|null)"$/.exec(parts.list[1].trim());
        const dest = awkJoin(parts.list[1].trim().replace(/^\((.*)\)$/, '$1'));
        if (!dest) return null;
        const name = dest.replace(/^文字 /, '');
        to = parts.x === '|&' ? `、コマンド ${name} に渡す（結果をあとで読めるように、つないだままにする）` : parts.x === '|' ? `、コマンド ${name}に渡す` : std ? { stdout: '表示する', stderr: '、エラー出力に出す', null: `、${name} に捨てる` }[std[1]] || '' : `、${/^文字 /.test(dest) || /^[\ue000-\ue0ff]$/.test(parts.list[1].trim()) ? `ファイル ${name} ` : /^\u0001/.test(name) ? `変数 ${name} の値を名前にしたファイル` : `${name}を名前にしたファイル`}に${parts.x === '>>' ? '書き足す' : '書き込む'}`;
        s = parts.list[0].trim();
      }
    }
    if (/^fflush\(.*\)$/.test(s)) return 'ためてある出力を、すぐに書き出す';
    if ((m = /^close\((.+)\)$/.exec(s)) && awkWhole(m[1]) && awkJoin(m[1])) return /^"/.test(m[1].trim()) ? `${awkJoin(m[1]).replace(/^文字 /, '')} とのやり取りを終える（次に使うときは、はじめからになる）` : `${gap(awkJoin(m[1]))}に書いた相手とのやり取りを終える（次に使うときは、はじめからになる）`;
    if (s === 'nextfile') return '残りの行を読まずに、次のファイルに進む';
    // getline は、行を 1 つ読む。読む相手と、入れる変数を書ける
    if ((m = /^(?:("(?:[^"\\]|\\.)*"|\w+)\s*\|\s*)?getline(?:\s+([A-Za-z_]\w*))?(?:\s*<\s*("[^"]*"|[A-Za-z_]\w*))?$/.exec(s)) && !(m[1] && m[3])) return `${awkFrom(m[1], m[3]) || '次の行'}を${m[1] || m[3] ? ' 1 行' : ''}読んで、${m[2] ? `${C(m[2])} に入れる` : '今の行と入れ替える'}`;
    if (s === 'print') out.push('行全体を表示する');
    else if ((m = /^print(?!f)\s*(.+)$/.exec(s)) && splitOut(m[1], '>').length === 1 && splitOut(m[1], '|').length === 1) {
      const list = splitOut(m[1].replace(/^\((.*)\)$/, (t, x) => (awkWhole(x) && !/[<>=~]/.test(x.replace(/"[^"]*"/g, '')) ? x : t)), ',').map(awkJoin);
      if (!list.every(Boolean)) return null;
      out.push(`${awkList(list)}を表示する`);
    } else if ((m = /^(\w+)\s*\+=\s*(\S+)$/.exec(s)) && awkExpr(m[2])) out.push(`${C(m[1])} に${/^[A-Za-z]/.test(m[2]) ? ' ' : ' '}${awkExpr(m[2])}を足していく`);
    else if ((m = /^(\w+)(\+\+|--)$/.exec(s))) out.push(`${C(m[1])} を 1 ${m[2] === '++' ? '増やす' : '減らす'}`);
    else if ((m = /^delete\s+(\w+)(?:\[([^\]]+)\])?$/.exec(s))) out.push(m[2] ? `${C(m[1])} から ${C(m[2])} の分を消す` : `${C(m[1])} に覚えたものをすべて消す`);
    else if ((m = /^(?:(\w+)\s*=\s*)?split\(\s*([^,]+?)\s*,\s*(\w+)\s*(?:,\s*(?:"([^"]*)"|\/([^/]*)\/)\s*)?\)$/.exec(s)) && awkExpr(m[2])) out.push(`${awkExpr(m[2])}を${m[4] || m[5] ? ` ${C(m[4] || m[5])} で` : '空白で'}分けて、${C(m[3])} に順に入れ${m[1] ? `、分けた数を ${C(m[1])} に入れ` : ''}る`);
    else if ((m = /^system\((.+)\)$/.exec(s)) && awkJoin(m[1])) out.push(`${awkJoin(m[1])}を、コマンドとして実行する`);
    else if ((m = /^(FS|OFS|RS|ORS)\s*=\s*"((?:[^"\\]|\\.)*)"$/.exec(s))) out.push(`${{ FS: '読むときの列の区切り', OFS: '表示するときの列の区切り', RS: '読むときの行の区切り', ORS: '表示するときの行の区切り' }[m[1]]}を ${C(m[2])} にする`);
    else if (s === 'next') out.push('次の行に進む');
    else if ((m = /^(g?sub)\(\s*(?:\/((?:[^/\\]|\\.)*)\/|"((?:[^"\\]|\\.)*)")\s*,\s*"((?:[^"\\]|\\.)*)"\s*(?:,\s*(\$?\w+)\s*)?\)$/.exec(s)) && (!m[5] || awkExpr(m[5]))) out.push(`${m[5] ? `${awkExpr(m[5])}の` : '行の中の'} ${C(m[2] === undefined ? m[3] : m[2])} に合う部分を${m[1] === 'sub' ? '、最初の 1 つだけ' : 'すべて'}${m[4] ? ` ${C(m[4])} に置き換える` : '消す'}`.replace(/\u0002の /, '\u0002 の ').replace('だけ消す', 'だけ消す'));
    else if ((m = /^(\w+)\[([^\]]+)\]$/.exec(s)) && awkExpr(m[2])) out.push(`${C(m[1])} に、${awkExpr(m[2])}を覚える`);
    else if ((m = /^(\w+)\[([^\]]+)\]\s*=\s*([^=].*)$/.exec(s)) && awkExpr(m[2]) && awkExpr(m[3])) out.push(`${C(m[1])} に、${awkExpr(m[2])}${m[2] === 'NR' ? '' : 'の値'}ごとに${awkExpr(m[3])}を覚える`);
    else if ((m = /^(\$\w+)\s*=\s*([^=].*)$/.exec(s)) && awkExpr(m[1]) && awkExpr(m[2])) out.push(m[2].trim() === '""' ? `${awkExpr(m[1])}を空にする` : `${awkExpr(m[1])}を、${awkExpr(m[2])}にする`);
    else if ((m = /^exit(?:\s+(.+))?$/.exec(s))) out.push(m[1] ? `終了コードを ${C(m[1])} にして終わる` : 'そこで終わる');
    else if ((m = /^(\w+)\[([^\]]+)\]\+\+$/.exec(s)) && awkExpr(m[2])) out.push(`${awkExpr(m[2])}${/[\u0002]$/.test(awkExpr(m[2])) ? ' ' : ''}の値ごとに、回数を ${C(m[1])} に数える`);
    else if ((m = /^(\w+)\[([^\]]+)\]\s*\+=\s*(\S+)$/.exec(s)) && awkExpr(m[2]) && awkExpr(m[3])) out.push(`${awkExpr(m[2])}の値ごとに、${awkExpr(m[3])}を ${C(m[1])} に足していく`);
    // i=1 のように、数を入れるもの。x=(条件)?a:b は、条件で値を選ぶもの
    else if ((m = /^([A-Za-z_]\w*)\s*=\s*(-?\d+(?:\.\d+)?)$/.exec(s))) out.push(`${C(m[1])} を ${m[2]} にする`);
    else if ((m = /^([A-Za-z_]\w*)\s*=\s*([^=?][^?]*)\?([^?:]+):([^?:]+)$/.exec(s)) && splitOut(m[2], '=').length < 3 && /行$/.test(awkCond(m[2].trim().replace(/^\(([^()]*)\)$/, '$1')) || '') && awkValue(m[3]) && awkValue(m[4])) {
      const when = /** @type {string} */ (awkCond(m[2].trim().replace(/^\(([^()]*)\)$/, '$1'))).replace(/行$/, 'とき').replace(/ とき$/, ' のとき');
      out.push(`${C(m[1])} を、${when}は ${awkValue(m[3])}、そうでないときは ${awkValue(m[4])} にする`.replace(/ {2,}/g, ' '));
    }
    else if ((m = /^(\w+)\s*=\s*([^=].*)$/.exec(s)) && awkJoin(m[2])) out.push(m[2].trim() === '""' ? `${C(m[1])} を空にする` : `${C(m[1])} を${/^\u0001/.test(awkJoin(m[2])) ? ' ' : ''}${awkJoin(m[2])}にする`);
    else if ((m = /^printf\s*\(?\s*"((?:[^"\\]|\\.)*)"\s*(?:,\s*(.+?))?\)?$/.exec(s)) && !/[>|]/.test((m[2] || '').replace(/"[^"]*"/g, ''))) {
      const list = m[2] ? splitOut(m[2], ',').map(awkExpr) : [];
      if (!list.every(Boolean)) return null;
      out.push(`${C(m[1])} の形式で${list.length ? `、${awkList(list)}を` : ''}表示する`);
    } else return null;
    return to ? out[0].replace(/(?:を表示する|表示する)$/, (t) => (t === '表示する' ? to.replace(/^、/, '') : `を${to}`)) : out[0];
  }
  // getline が読む相手。コマンドかファイル。どちらもなければ空
  /** @param {string | undefined} cmd @param {string | undefined} file */
  function awkFrom(cmd, file) {
    const own = (/** @type {string} */ v, /** @type {string} */ what) => (v[0] === '"' ? `${what} ${C(v.slice(1, -1))} ` : `変数 ${C(v)} の値を${what === 'ファイル' ? '名前にしたファイル' : 'コマンドとして実行した'}`);
    return cmd ? `${own(cmd, 'コマンド')}${cmd[0] === '"' ? 'の' : ''}出力` : file ? own(file, 'ファイル') : '';
  }
  // ( や { から、対応する閉じる記号の次までの長さ。なければ 0
  /** @param {string} s @param {string} open @param {string} close */
  function awkSpan(s, open, close) {
    let depth = 0;
    let q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') { i++; continue; }
      if (q) { if (c === q) q = ''; continue; }
      if (c === '"' || (c === '/' && AWK_REGEX.test(s.slice(0, i).trimEnd()))) q = c;
      else if (c === open) depth++;
      else if (c === close && --depth === 0) return i + 1;
    }
    return 0;
  }
  // はじめの文を読んで、[説明, 残り] を返す。読めない書き方なら null
  /** @param {string} src @returns {[string, string] | null} */
  function awkFirst(src) {
    const s = src.replace(/^[\s;]+/, '');
    if (s[0] === '{') {
      const n = awkSpan(s, '{', '}');
      const t = n ? awkBody(s.slice(1, n - 1)) : null;
      return t ? [t, s.slice(n)] : null;
    }
    // do … while (条件)
    if (/^do\b/.test(s)) {
      const once = awkFirst(s.slice(2));
      const end = once && /^[\s;]*while\s*(?=\()/.exec(once[1]);
      const size = end && awkSpan(once[1].slice(end[0].length), '(', ')');
      if (!once || !end || !size) return null;
      const test = once[1].slice(end[0].length + 1, end[0].length + size - 1).trim();
      const until = !/^(?:NR|FNR)\b/.test(test) && awkCond(test);
      return [`「${once[0]}」を 1 回して、そのあとも、${until && /行$/.test(until) ? until.replace(/行$/, '間') : `${C(test)} が成り立つ間`}は繰り返す`, once[1].slice(end[0].length + size)];
    }
    const head = /^(if|for|while)\s*(?=\()/.exec(s);
    if (!head) {
      // ; か改行までが 1 つの文。, の後ろの改行は続き
      const line = splitOut(splitOut(s.replace(/,\s*\n\s*/g, ', '), ';', true)[0], '\n', true)[0];
      // 文にできない書き方は、コードのまま見せる
      const t = awkStep(line) || (/^[\w$]/.test(line) && !/[{}]/.test(line) ? `${C(line.trim())} を行う` : null);
      return t ? [t, s.replace(/,\s*\n\s*/g, ', ').slice(line.length)] : null;
    }
    const n = awkSpan(s.slice(head[0].length), '(', ')');
    if (!n) return null;
    const test = s.slice(head[0].length + 1, head[0].length + n - 1).trim();
    const body = awkFirst(s.slice(head[0].length + n));
    if (!body) return null;
    if (head[1] === 'if') {
      const c = awkCond(test);
      const when = `${c ? c.replace(/行$/, 'とき') : `${C(test)} が成り立つとき`}は、${body[0]}`;
      const other = /^[\s;]*else\b/.exec(body[1]);
      if (!other) return [when, body[1]];
      const no = awkFirst(body[1].slice(other[0].length));
      return no ? [`${when}。そうでなければ、${no[0]}`, no[1]] : null;
    }
    // while ((getline line < "f") > 0) は、ファイルを終わりまで読む決まった書き方
    const got = /^\(?\s*getline(?:\s+([A-Za-z_]\w*))?\s*<\s*("[^"]*"|\w+)\s*\)?(?:\s*>\s*0)?$/.exec(test);
    const run = /^\(?\s*("(?:[^"\\]|\\.)*"|\w+)\s*\|\s*getline(?:\s+([A-Za-z_]\w*))?\s*\)?(?:\s*>\s*0)?$/.exec(test);
    if (head[1] === 'while' && run) return [`${awkFrom(run[1], undefined)}を 1 行ずつ${run[2] ? ` ${C(run[2])} に` : ''}読んで、終わりまで「${body[0]}」を繰り返す`, body[1]];
    if (head[1] === 'while' && got) return [`${got[2][0] === '"' ? `ファイル ${C(got[2].slice(1, -1))}` : `変数 ${C(got[2])} の値を名前にしたファイル`} を 1 行ずつ${got[1] ? ` ${C(got[1])} に` : ''}読んで、終わりまで「${body[0]}」を繰り返す`, body[1]];
    // 「i が 3 より小さい行」を「i が 3 より小さい間」にする
    const until = head[1] === 'while' && !/^(?:NR|FNR)\b/.test(test) && awkCond(test);
    if (until && /行$/.test(until)) return [`${until.replace(/行$/, '間')}、「${body[0]}」を繰り返す`, body[1]];
    if (head[1] === 'while') return [`${C(test)} が成り立つ間、「${body[0]}」を繰り返す`, body[1]];
    const each = /^(\w+)\s+in\s+(\w+)$/.exec(test);
    if (each) return [`${C(each[2])} に集めたものを 1 つずつ ${C(each[1])} に入れて、${body[0]}`, body[1]];
    const step = /^(\w+)\s*=\s*([^;]+);\s*\1\s*(<=|<|>=|>)\s*([^;]+);\s*(?:\1(\+\+|--)|(\+\+|--)\1)$/.exec(test);
    // i<10 は 9 まで、i>0 は 1 まで
    const near = step && step[3].length === 1 && /^\d+$/.test(step[4].trim());
    const [from, to] = step ? [step[2], near ? String(Number(step[4]) + (step[3] === '<' ? -1 : 1)) : step[4]].map((x) => (/^\d+$/.test(x.trim()) ? ` ${x.trim()} ` : awkExpr(x))) : [];
    if (!step || !from || !to) return [`${C(`for (${test})`)} の間、「${body[0]}」を繰り返す`, body[1]];
    const down = (step[5] || step[6]) === '--';
    return [`${C(step[1])} を${from}から${to}${step[3].length === 1 && !near ? 'の 1 つ手前' : ''}まで 1 ずつ${down ? '減らし' : '増やし'}ながら、${body[0]}`, body[1]];
  }
  /** @param {string} b @returns {string | null} */
  function awkBody(b) {
    const out = [];
    let rest = b.replace(/(^|\n)\s*#[^\n]*/g, '$1');
    while (/[^\s;]/.test(rest)) {
      const r = awkFirst(rest);
      if (!r || r[1].length >= rest.length) return null;
      out.push(r[0]);
      rest = r[1];
      if (rest && !/^\s*(?:[;\n}]|$)/.test(rest) && !/[;\n}]\s*$/.test(b.slice(0, b.length - rest.length))) return null;
    }
    return out.length ? out.join('。次に、') : null;
  }
  /** @param {string} src @returns {string | null} */
  function explainAwk(src) { const list = awkParts(src); return list && list.join('。'); }
  // 「各行で、…」「すべて読み終えたら、…」のような、まとまりごとの文
  /** @param {string} src @returns {string[] | null} */
  function awkParts(src) {
    const out = [];
    /** @type {string[]} */
    const funcs = [];
    let rest = src.trim();
    if (!rest) return null;
    if (/^!seen\[\$0\]\+\+$|^!\w+\[\$0\]\+\+$/.test(rest)) return ['初めて出てきた行だけを表示する（並べ替えずに、同じ行を 1 つにする）'];
    while (rest) {
      // { の前の条件
      let k = 0;
      let q = '';
      for (; k < rest.length; k++) {
        const c = rest[k];
        if (c === '\\') { k++; continue; }
        if (q) { if (c === q) q = ''; continue; }
        if (c === '"' || (c === '/' && !rest.slice(0, k).trim().match(/[\w$)]$/))) q = c;
        else if (c === '{') break;
      }
      const cond = rest.slice(0, k).trim();
      let body = null;
      if (k < rest.length) {
        let depth = 0;
        let e = k;
        let s = '';
        for (; e < rest.length; e++) {
          const c = rest[e];
          if (c === '\\') { e++; continue; }
          if (s) { if (c === s) s = ''; continue; }
          if (c === '"' || (c === '/' && AWK_REGEX.test(rest.slice(k + 1, e).trimEnd()))) s = c;
          else if (c === '{') depth++;
          else if (c === '}' && --depth === 0) break;
        }
        if (depth) return null;
        body = rest.slice(k + 1, e);
        rest = rest.slice(e + 1).trim();
      } else rest = '';
      const act = body === null ? '行全体を表示する' : /^func(?:tion)?\s/.test(cond) ? '関数' : awkBody(body);
      if (!act) return null;
      const func = /^func(?:tion)?\s+(\w+)\s*\(/.exec(cond);
      if (func) funcs.push(C(func[1]));
      else if (cond === 'BEGIN') out.push(`読む前に、${act}`);
      else if (cond === 'BEGINFILE') out.push(`ファイルを読み始めるたびに、${act}`);
      else if (cond === 'ENDFILE') out.push(`ファイルを 1 つ読み終えるたびに、${act.replace(/そのファイルの中での行の番号/g, 'そのファイルの行の数')}`);
      // 読み終えたあとの行の番号は、読んだ行の数になる
      else if (cond === 'END') out.push(`すべて読み終えたら、${act.replace(/行の番号/g, '行の数')}`);
      else if (!cond) out.push(`各行で、${act}`);
      else if (/^\d+$/.test(cond)) out.push(Number(cond) ? `すべての行で、${act}` : `どの行でも何もしない`);
      else out.push(`${awkCond(cond) || `${C(cond)} が成り立つ行`}で、${act}`);
    }
    if (funcs.length && out.length) out[out.length - 1] += `。関数 ${funcs.join('、')} がすることは、プログラムの中に書いてある`;
    return out.length ? out : null;
  }

  function explainValue(kind, raw, opt) {
    const f = KINDS[kind];
    return f ? f(raw, opt || {}) : null;
  }

  // ---------- 履歴を使い回す書き方（!!、!$、!grep、^a^b など） ----------

  const PICK = { h: 'から最後の / よりあとを除いたもの', t: 'の最後の / よりあとの部分', r: 'から拡張子を除いたもの', e: 'の拡張子', q: 'を引用符で囲んだもの', x: 'を単語ごとに引用符で囲んだもの' };
  /**
   * 端末で打つと、前に打ったコマンドに置き換わるもの。違うときは null
   * whole はコマンドの全体を使い回すとき、print は :p で表示だけするとき、rest は後ろに付いた文字
   * @param {string} text @returns {{ text: string, whole: boolean, print: boolean, named: boolean, rest: string } | null}
   */
  function explainHistory(text) {
    const swap = /^\^([^^]+)\^([^^]*)(?:\^(.*))?$/.exec(text);
    if (swap) return { text: `1 つ前に打ったコマンドの中の ${C(swap[1])} を${swap[2] ? ` ${C(swap[2])} に置き換えた` : '消した'}もの`, whole: true, print: false, named: false, rest: swap[3] || '' };
    const m = /^!(?:(!)|(-?)(\d+)|\?([^?]+)(?:\?|$)|([A-Za-z][^\s:;|&]*)|(#)|(?=[$^*:]))/.exec(text);
    if (!m) return null;
    let out = m[3] ? (m[2] ? `${m[3]} 個前に打ったコマンド` : `履歴の ${m[3]} 番のコマンド`)
      : m[4] ? `${C(m[4])} を含むコマンドのうち、最後に打ったもの`
      : m[5] ? `${C(m[5])} で始まるコマンドのうち、最後に打ったもの`
      : m[6] ? '今の行の、ここまでに打ったもの' : '1 つ前に打ったコマンド';
    let rest = text.slice(m[0].length);
    const part = /^(?::?([$^*])|:(\d+)(?:(-)(\d+|\$)?|(\*))?)/.exec(rest);
    if (part) {
      rest = rest.slice(part[0].length);
      const nth = (/** @type {string} */ n) => (n === '0' ? 'コマンドの名前' : `${n} 番目の引数`);
      out += `の${part[1] ? { $: '最後の引数', '^': '最初の引数', '*': 'すべての引数' }[part[1]]
        : part[5] || part[4] === '$' ? `${nth(part[2])}から最後まで`
        : part[4] ? `${nth(part[2])}から ${part[4]} 番目まで`
        : part[3] ? `${nth(part[2])}から、最後の 1 つ前まで` : nth(part[2])}`;
    }
    let print = false;
    for (;;) {
      const s = /^:(g?)s([^\w\s])(.*?)\2(.*?)(?:\2|$)/.exec(rest);
      const k = s ? null : /^:([htreqxp])/.exec(rest);
      if (s) out += `の中の${s[1] ? 'すべての' : '最初の'} ${C(s[3])} を${s[4] ? ` ${C(s[4])} に置き換えた` : '消した'}もの`;
      else if (k && k[1] === 'p') print = true;
      else if (k) out += PICK[/** @type {keyof typeof PICK} */ (k[1])];
      else break;
      rest = rest.slice((s || k)[0].length);
    }
    return { text: out, whole: !part, print, named: Boolean(m[5] || m[4]) && !part, rest };
  }

  // PS1 などのプロンプトの書き方を、画面に出る形にする。読めない書き方があれば空
  /** @param {string} text 引用符を外した値 @param {boolean} zsh */
  function promptText(text, zsh) {
    /** @type {Record<string, string>} */
    const BASH = { u: 'ユーザー名', h: 'マシン名', H: 'マシン名', w: '今いる場所', W: '今いるディレクトリの名前', t: '時刻', T: '時刻', '@': '時刻', A: '時刻', d: '日付', '!': '履歴の番号', '#': 'コマンドの番号', j: '裏で動いている数', s: 'シェルの名前', v: 'bash の版', $: '$', n: '（改行）', '[': '', ']': '', '\\': '\\' };
    /** @type {Record<string, string>} */
    const ZSH = { n: 'ユーザー名', m: 'マシン名', M: 'マシン名', '~': '今いる場所', '/': '今いる場所', d: '今いる場所', c: '今いるディレクトリの名前', '.': '今いるディレクトリの名前', T: '時刻', '*': '時刻', t: '時刻', '@': '時刻', D: '日付', w: '日付', W: '日付', '!': '履歴の番号', h: '履歴の番号', '#': '%', '%': '%', '?': '終了コード', j: '裏で動いている数' };
    const plain = text.replace(/\\(?:e|033|x1b)\[[\d;]*m|\u001b\[[\d;]*m/g, '').replace(/^\$?(["'])([^]*)\1$/, '$2');
    let ok = true;
    let out = zsh
      ? plain.replace(/%[BbUuSsfkE]|%[FK]\{[^}]*\}|%\{|%\}/g, '').replace(/%(-?\d*)([^\s])/g, (_, num, c) => { if (/^[c~/d.]$/.test(c) && num === '1') return '今いるディレクトリの名前'; if (!Object.prototype.hasOwnProperty.call(ZSH, c)) ok = false; return ZSH[c]; })
      : plain.replace(/\\([^\d])/g, (_, c) => { if (!Object.prototype.hasOwnProperty.call(BASH, c)) ok = false; return BASH[c]; });
    out = out.replace(/\\n/g, '（改行）').replace(/\n/g, '（改行）');
    if (!ok || /\$[({A-Za-z_]|`|\\/.test(out)) return '';
    return /[^\x20-\x7e]/.test(out) ? out : '';
  }

  // 長く並べたものは、はじめのほうだけを書く。sep は、つなぐ言葉。30 個までは、そのまま並べる
  const MANY = 30, SOME = 20;
  /** @param {string[]} list @param {string} sep @param {string} what @param {string} [stop] */
  function few(list, sep, what, stop) {
    if (list.length <= MANY) return list.join(sep);
    // 省くものの中に、コマンドを動かすものや、ファイルに書き込むものがあれば、それは書く
    const heavy = list.slice(SOME).filter((t) => /コマンドとして|コマンド .*を実行|ファイル .*に書き込む/.test(t));
    const rest = `同じように、あと ${list.length - SOME} 個の${what}が続く${heavy.length ? `。その中で、${heavy.slice(0, 3).join('。また、')}${heavy.length > 3 ? '。ほかにもある' : ''}` : ''}`;
    return `${list.slice(0, SOME).join(sep)}${stop ? `${stop}${rest}` : `（${rest}）`}`;
  }

  root.CommandValues = { few, MANY, SOME, NOWHERE, DISK, sixIn, C, promptText, SIGNALS, explainHistory, uncode, explainValue, signalName, explainSed, outerQuote, summed, unset, sedPrints, sedScan, explainAwk, awkParts, octalMode, symbolicMode, modeError, DATE };
})(typeof window !== 'undefined' ? window : globalThis);
