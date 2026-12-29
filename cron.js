/*
 * crontab の 1 行（分 時 日 月 曜日 コマンド）を読んで、いつ動くかを日本語にする。
 * 決まりは crontab(5) のマニュアルに合わせる
 */
(function (root) {
  'use strict';

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
  const FIELDS = [
    { name: '分', min: 0, max: 59 },
    { name: '時', min: 0, max: 23 },
    { name: '日', min: 1, max: 31 },
    { name: '月', min: 1, max: 12, names: MONTHS, base: 1 },
    { name: '曜日', min: 0, max: 7, names: DAYS, base: 0 },
  ];
  const SPECIAL = { '@reboot': 'マシンが起動したとき', '@yearly': '毎年 1 月 1 日の 0:00', '@annually': '毎年 1 月 1 日の 0:00', '@monthly': '毎月 1 日の 0:00', '@weekly': '毎週日曜日の 0:00', '@daily': '毎日 0:00', '@midnight': '毎日 0:00', '@hourly': '毎時 0 分' };

  /** @param {string} text @param {any} f @param {{ why?: string, turned?: boolean }} [note] turned は、範囲が逆向きのとき */
  function parseField(text, f, note = {}) {
    const bad = (/** @type {string} */ why) => { note.why = why; return null; };
    const num = (s) => {
      if (/^\d+$/.test(s)) return Number(s);
      const k = f.names ? f.names.indexOf(s.toLowerCase()) : -1;
      return k < 0 ? NaN : k + f.base;
    };
    const parts = [];
    for (const p of text.split(',')) {
      const m = /^(\*|[A-Za-z]+|\d+)(?:-([A-Za-z]+|\d+))?(?:\/(\d+))?$/.exec(p);
      if (!m || (m[1] === '*' && m[2])) return bad(root.FedRun.badField(p, FIELDS.indexOf(f)) ? `${f.name}の「${p}」は、cron で使える書き方ではありません` : `${f.name}の「${p}」は、cron の種類によって、使えないことがあります`);
      const all = m[1] === '*';
      const from = all ? f.min : num(m[1]);
      const to = all ? f.max : m[2] !== undefined ? num(m[2]) : from;
      const stepBy = m[3] ? Number(m[3]) : 1;
      // 5/10 のような、範囲のない / は、cron の種類によって扱いが違うので読まない
      if (m[3] && !all && m[2] === undefined) return bad(`${f.name}の「${p}」のように、範囲を書かずに / を使う書き方は、cron の種類によって扱いが違います。${m[1]}-${f.max}/${m[3]} のように書いてください`);
      if ([from, to].some((x) => Number.isNaN(x))) return bad(`${f.name}の「${p}」は、cron で使える書き方ではありません`);
      if ([from, to].some((x) => x < f.min || x > f.max)) return bad(`${f.name}は ${f.min} から ${f.max} までの数で書きます（「${p}」は使えません）`);
      if (from > to) return (note.turned = true) && bad(`${f.name}の「${p}」は、範囲の始まりが終わりより大きくなっています`);
      if (stepBy < 1) return bad(`${f.name}の「${p}」の / のあとには、1 以上の数を書きます`);
      // */45 は 0 と 45 のことで、45 分ごとではない。当てはまる数が 2 つまでなら、その数で説明する
      if (stepBy > 1 && from + stepBy * 2 > to) for (let v = from; v <= (all && f.name === '曜日' ? 6 : to); v += stepBy) parts.push({ all: false, from: v, to: v, step: 1 });
      else parts.push({ all, from, to, step: stepBy });
    }
    const values = new Set();
    for (const p of parts) for (let v = p.from; v <= p.to; v += p.step) values.add(f.name === '曜日' && v === 7 ? 0 : v);
    return { text, any: text === '*', star: text[0] === '*', parts, values: [...values].sort((a, b) => a - b) };
  }

  const two = (n) => String(n).padStart(2, '0');

  function describePart(p, unit, show = (/** @type {number} */ n) => String(n)) {
    if (p.all) return p.step === 1 ? '' : `${p.step} ${unit}ごと`;
    const range = p.from === p.to ? show(p.from) : `${show(p.from)} から ${show(p.to)} まで`;
    return p.step > 1 ? `${range}の間の ${p.step} ${unit}ごと` : range;
  }

  // */7 は、毎月 1 日から数え直すので「7 日ごと」にはならない。当てはまる数を並べて書く
  /** @param {any} f @param {string} unit @param {string} every @param {(n: number) => string} show @param {number} most */
  function describeDays(f, unit, every, show, most) {
    if (f.any) return '';
    if (f.parts.every((/** @type {any} */ p) => p.step === 1)) return f.parts.map((/** @type {any} */ p) => describePart(p, every, show)).join('と');
    const v = f.values.filter((/** @type {number} */ n) => n <= most);
    if (v.length <= 6) return `${v.join('、')} ${unit}`;
    return f.parts.length === 1 ? `${v.slice(0, 3).join('、')} … ${v[v.length - 1]} ${unit}（${show(v[0])}から ${f.parts[0].step} ${every}ごと）` : f.parts.map((/** @type {any} */ p) => describePart(p, every, show)).join('と');
  }

  function describe(min, hour, dom, mon, dow) {
    // 日付
    const month = describeDays(mon, '月', 'か月', (n) => `${n} 月`, 12);
    const most = Math.max(...mon.values.map((/** @type {number} */ v) => (v === 2 ? 29 : [4, 6, 9, 11].includes(v) ? 30 : 31)));
    const day = describeDays(dom, '日', '日', (n) => `${n} 日`, most);
    let week = '';
    if (!dow.any) {
      const v = dow.values.join(',');
      week = v === '1,2,3,4,5' ? '平日（月曜から金曜）' : v === '0,6' ? '土曜と日曜' : v === '0,1,2,3,4,5,6' ? '毎日' : dow.values.map((d) => `${WEEK[d]}曜`).join('と');
    }
    const WK = (w) => (w === '毎日' || w.startsWith('平日') ? w : `毎週${w}`);
    let date;
    if (!day && !week) date = month ? `${month}の毎日` : '毎日';
    else if (day && week) date = `${month ? `${month}の、` : '毎月 '}${day}と、${WK(week)}${dom.star || dow.star ? 'の両方に当たる日' : 'のどちらか'}`;
    else if (day) date = month ? (mon.parts.length === 1 && dom.parts.length === 1 && mon.values.length === 1 ? `毎年 ${month} ${day}` : `${month}の ${day}`) : `毎月 ${day}`;
    else date = `${month ? `${month}の` : ''}${WK(week)}`;

    // 時刻
    const m = min.values;
    const h = hour.values;
    let time;
    const simpleMin = min.parts.every((p) => !p.all && p.from === p.to);
    const simpleHour = hour.parts.every((p) => !p.all && p.from === p.to);
    if (simpleMin && simpleHour && m.length * h.length <= 6) {
      time = `${h.flatMap((x) => m.map((y) => `${x}:${two(y)}`)).join('と')}`;
      return `${date.startsWith('平日') || date.endsWith('）') ? `${date}の` : date} ${time}`;
    }
    const minutes = min.any ? '1 分ごと' : min.parts.map((p) => describePart(p, '分', (n) => `${n} 分`)).join('と');
    if (hour.any) {
      if (min.any || (min.parts.length === 1 && min.parts[0].all)) return date === '毎日' ? minutes : `${date}の、${minutes}`;
      return date === '毎日' ? `毎時 ${minutes}` : `${date}の、毎時 ${minutes}`;
    }
    const hours = hour.parts.map((p) => (p.all ? `${p.step} 時間ごと（${h.length > 6 ? `${h.slice(0, 3).join('、')} 時など` : `${h.join('、')} 時`}）` : p.step > 1 ? `${p.from} 時から ${p.to} 時台までの ${p.step} 時間ごと` : p.from === p.to ? `${p.from} 時台` : `${p.from} 時台から ${p.to} 時台まで`)).join('と');
    // 9-18 のように続いた時間で、分が 1 つのとき
    if (simpleMin && hour.parts.length === 1 && hour.parts[0].step === 1) return `${date}の、${hour.parts[0].from} 時から ${hour.parts[0].to} 時まで、毎時 ${minutes}`;
    return `${date}の、${hours}の、${minutes}`;
  }

  // 次に動く日時を count 個返す
  function nextRuns(fields, from, count) {
    const [min, hour, dom, mon, dow] = fields;
    const out = [];
    const d = new Date(from.getTime());
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() + 1);
    for (let guard = 0; guard < 20000 && out.length < count; guard++) {
      const domOk = dom.values.includes(d.getDate());
      const dowOk = dow.values.includes(d.getDay());
      // 日と曜日の両方を決めたときは、どちらかに合えば動く
      const dayOk = dom.star || dow.star ? domOk && dowOk : domOk || dowOk;
      if (mon.values.includes(d.getMonth() + 1) && dayOk) {
        const day = d.getDate();
        for (; d.getDate() === day && out.length < count; d.setMinutes(d.getMinutes() + 1)) {
          if (hour.values.includes(d.getHours()) && min.values.includes(d.getMinutes())) out.push(new Date(d.getTime()));
        }
      } else {
        d.setDate(d.getDate() + 1);
        d.setHours(0, 0, 0, 0);
      }
    }
    return out;
  }

  // 時刻の欄に書ける形（数、*、/、範囲、曜日や月の名前、Quartz の ? など）
  // 書き間違いや、cron の種類によって違うものも入れて、時刻の欄に見える形
  const LIKE = /^(?:[\d*?~-][\d*\/,~?#.LW-]*|[\d,-]*(?:[A-Za-z]{3}[\d,-]*)+)$/;
  const TIME = /^(?:[*?]|\d+)(?:[-/,\d*]*)$|^(?:sun|mon|tue|wed|thu|fri|sat|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:[-,](?:sun|mon|tue|wed|thu|fri|sat|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))*$/i;
  // 秒から書く、6 つの欄の形（Spring や Quartz など）。cron では動かないので、読むとどうなるかだけを返す
  /** @param {string} line */
  function sixFields(line) {
    const m = /^(\s*)((?:\S+\s+){5}\S+)(?:(\s+)(?=\S)|\s*$)/.exec(line);
    if (!m) return null;
    const list = m[2].split(/\s+/);
    if (!/^[\d*]/.test(list[0]) || !list.every((t) => TIME.test(t)) || !/[*?/]/.test(m[2])) return null;
    const fields = list.slice(1).map((t, k) => parseField(t.replace(/^\?$/, '*').replace(/^0\//, '*/'), FIELDS[k]));
    const sure = /^\d+$/.test(list[0]) && fields.every(Boolean) && !/\d/.test(list[5]);
    let at = m[1].length;
    const spans = list.map((t, k) => {
      const start = line.indexOf(t, at);
      at = start + t.length;
      return { start, end: at, name: k ? FIELDS[k - 1].name : '秒' };
    });
    const when = sure ? `${describe(...fields)}${list[0] === '0' ? '' : `（${Number(list[0])} 秒）`}` : '';
    return {
      when: '', six: when, bad: `時刻の欄が 6 つあります。cron の時刻は 5 つなので、6 つ目の「${list[5]}」はコマンドとして動かされます。秒から書く形（Spring や Quartz など）は、cron では使えません`,
      badSpan: { start: spans[0].start, end: at }, start: spans[0].start, end: at, cmdStart: m[3] === undefined ? line.length : m[0].length, fields: null, spans,
    };
  }

  // 読めない時刻の行。how は、どの cron でもエラーになる（refused）か、登録はできても動かない（never）か、逆向きの範囲の所だけが当てはまらない（part）か、cron の種類による（unsure）か。
  // 判断は、crontab - に渡す行と同じ所（fed-run.js）でする
  /** @param {string} line @param {number} start @param {number} end @param {number} cmdStart @param {string} bad @param {any[]} spans @param {boolean} [turned] @returns {any} */
  function wrongLine(line, start, end, cmdStart, bad, spans, turned = false) {
    const { badCron, neverCron } = root.FedRun;
    return { when: '', bad, badSpan: { start, end }, how: badCron(line) ? 'refused' : neverCron(line) ? 'never' : turned ? 'part' : 'unsure', start, end, cmdStart, fields: null, spans };
  }

  // cron の行なら { when, start, cmdStart, fields } を返す。そうでなければ null
  function parseLine(line) {
    const sp = /^(\s*)(@[a-z]+)(\s+)(?=\S)/.exec(line);
    if (sp && SPECIAL[sp[2]]) return { when: SPECIAL[sp[2]], start: sp[1].length, end: sp[1].length + sp[2].length, cmdStart: sp[0].length, fields: null, spans: [] };
    const at0 = /^\s*/.exec(line)[0].length;
    // @bogus や @every_minute のように、決まった名前ではないもの
    const word = /^\s*(@\w+)\s+(?=\S)/.exec(line);
    if (word) return wrongLine(line, at0, at0 + word[1].length, word[0].length, root.FedRun.badCron(line) ? `「${word[1]}」は、cron で使える書き方ではありません` : `「${word[1]}」は、cron の種類によって、使えないことがあります`, []);
    const six = sixFields(line);
    if (six) return six;
    const m = /^(\s*)(\S+)(\s+)(\S+)(\s+)(\S+)(\s+)(\S+)(\s+)(\S+)(?:(\s+)(?=\S)|\s*$)/.exec(line);
    // 欄が 4 つしかなく、次がもうコマンドになっているもの
    const four = /^\s*((?:\S+\s+){3}\S+)(\s+)(?=[^\s*\d])/.exec(line);
    if (four && !(m && LIKE.test(m[10])) && four[1].split(/\s+/).every((t) => LIKE.test(t)) && four[1].split(/\s+/).filter((t) => t[0] === '*').length > 1) return wrongLine(line, at0, at0 + four[1].length, four[0].length, '時刻の欄が 4 つしかありません。分、時、日、月、曜日の 5 つを書きます', []);
    if (!m || !/^[\d*?~]/.test(m[2])) return null;
    const texts = [m[2], m[4], m[6], m[8], m[10]];
    /** @type {{ why?: string, turned?: boolean }[]} */
    const notes = texts.map(() => ({}));
    const fields = texts.map((t, k) => parseField(t, FIELDS[k], notes[k]));
    const wrong = fields.findIndex((x) => !x);
    // 5 つとも cron で使う文字だけなら、書き間違えた cron の行とみなす
    if (wrong >= 0 && !(m[11] !== undefined && texts.every((t) => LIKE.test(t)) && texts.filter((t) => t[0] === '*').length + texts.filter((t) => /^\d/.test(t)).length > 1)) return null;
    let at = m[1].length;
    const spans = texts.map((t, k) => {
      const s = { start: at, end: at + t.length, name: FIELDS[k].name };
      at += t.length + ([m[3], m[5], m[7], m[9]][k] || '').length;
      return s;
    });
    const hasCmd = m[11] !== undefined;
    if (wrong >= 0) return { ...wrongLine(line, m[1].length, spans[4].end, m[0].length, notes[wrong].why || '', spans, notes.every((n) => !n.why || n.turned)), badSpan: spans[wrong] };
    return { when: describe(...fields), start: m[1].length, end: spans[4].end, cmdStart: hasCmd ? m[0].length : line.length, fields, spans };
  }

  root.CronText = { parseLine, nextRuns };
})(typeof window !== 'undefined' ? window : globalThis);
