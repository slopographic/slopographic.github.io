// Other calendars through Intl (nothing downloaded): Hebrew, Islamic (Umm al-Qura), Chinese lunar, Persian, Indian
// national, Thai Buddhist and Japanese. An Islamic month starts when the new moon is seen, so dates of that calendar can
// differ by a day from place to place; a Hebrew day begins at sunset the evening before. The Umm al-Qura months come from
// the official table below, not from the built-in calendar: that one is a day late in about a quarter of the months from
// August 2029 on. Chinese months are counted from
// the new moon in China (astro.js): the built-in calendar is a day late when it falls just before midnight, as for the
// Lunar New Year of 2027. Pure; also module.exports.
// window.SlopCalendars:
//   IDS                                the calendars a day cell can show as a second date
//   parts(cal, key) -> { m, month, d, leap }    m: month number (Chinese, Persian, Islamic), month: English name (Hebrew)
//   find(cal, fromKey, toKey, test) -> keys of the days where test(parts) holds
//   label(cal, key, locale) -> the short text for a day cell: the day, with the month's name on its first day
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../calendar/grid.js'), need('SlopAstro', './astro.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopCalendars = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, A) {
  'use strict';
  const CA = { hebrew: 'hebrew', islamic: 'islamic-umalqura', chinese: 'chinese', persian: 'persian', indian: 'indian', buddhist: 'buddhist', japanese: 'japanese' };
  const IDS = Object.keys(CA);
  const fmts = new Map(), seen = new Map();
  const noon = (k) => { const p = D.parts(k); return new Date(Date.UTC(p.y, p.m - 1, p.d, 12)); };
  function format(locale, cal, opts) {
    const id = locale + cal + JSON.stringify(opts);
    if (!fmts.has(id)) fmts.set(id, new Intl.DateTimeFormat(locale + '-u-ca-' + CA[cal], Object.assign({ timeZone: 'UTC' }, opts)));
    return fmts.get(id);
  }
  const value = (f, date, type) => (f.formatToParts(date).find((p) => p.type === type) || {}).value || '';

  const moons = new Map();   // year -> the days (in China) on which a lunar month begins around it
  function monthStarts(y) {
    if (!moons.has(y)) {
      const from = Date.UTC(y - 1, 10, 1), to = Date.UTC(y + 1, 1, 28);
      moons.set(y, A.moonPhases(from, to).filter((p) => p.phase === 0).map((p) => A.dateIn(p.time, 'Asia/Shanghai')));
    }
    return moons.get(y);
  }
  /** { start: the month's first day, mid: a day well inside it (where the built-in calendar names it right) }. */
  function lunarMonth(key) {
    let start = '';
    for (const s of monthStarts(D.parts(key).y)) if (s <= key) start = s;
    return { start, mid: D.add(start, 14) };
  }
  function chinese(key) {
    const { start, mid } = lunarMonth(key);
    const month = value(format('en', 'chinese', { month: 'numeric', day: 'numeric' }), noon(mid), 'month');
    return { d: D.diff(start, key) + 1, m: parseInt(month, 10) || 0, month, leap: /bis|L/i.test(month) };
  }

  // Umm al-Qura, 1400 to 1500 AH (20 November 1979 to 2077): a year in three hex digits, a bit a month, set for 30 days.
  // From the MIT-licensed tables of the "hijridate" package.
  const UAQ_FIRST = '1979-11-20';
  const UAQ = 'd4b52aa574ae97656cb55aaaa554ad95d2da5d9db2ba4b4aa552b5575b6abd2bc4b89a9552d5adb6a6d4dc9d92aa69562ae56d36ab55aaa94d49d95d2ba5b55aad55a9a92e26e55dada6d46a554ba9754eaae5acba9d92b2564bcab55ab556d2ea5e4aa9552daad36c7596d269552da5b4ba9ba3b4b69b52aa64b696d2ec6d9eb2d54d2aa564ae96dd6ab54b29a9352ba57536ab56aae93';
  let starts = null;   // days after UAQ_FIRST on which each month begins, and one past the last
  function ummAlQura(key) {
    if (!starts) {
      starts = [0];
      for (let i = 0; i < UAQ.length; i += 3) {
        const year = parseInt(UAQ.slice(i, i + 3), 16);
        for (let m = 0; m < 12; m++) starts.push(starts[starts.length - 1] + ((year >> m) & 1 ? 30 : 29));
      }
    }
    const day = D.diff(UAQ_FIRST, key);
    if (day < 0 || day >= starts[starts.length - 1]) return null;   // outside the table: the built-in calendar
    let lo = 0, hi = starts.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (starts[mid] <= day) lo = mid; else hi = mid; }
    const m = (lo % 12) + 1;
    return { d: day - starts[lo] + 1, m, month: String(m), leap: false };
  }

  function parts(cal, key) {
    const id = cal + key;
    let out = seen.get(id);
    if (out) return out;
    if (cal === 'chinese') { out = chinese(key); seen.set(id, out); return out; }
    if (cal === 'islamic' && (out = ummAlQura(key))) { seen.set(id, out); return out; }
    const date = noon(key);
    const numbered = format('en', cal, { month: 'numeric', day: 'numeric' }).formatToParts(date);
    const month = (numbered.find((p) => p.type === 'month') || {}).value || '';
    out = { d: parseInt((numbered.find((p) => p.type === 'day') || {}).value, 10), m: parseInt(month, 10) || 0, month, leap: /bis|L/i.test(month) };
    if (cal === 'hebrew') out.month = value(format('en', cal, { month: 'long', day: 'numeric' }), date, 'month');
    if (seen.size > 20000) seen.clear();
    seen.set(id, out);
    return out;
  }

  function find(cal, from, to, test) {
    const out = [];
    for (let k = from; k <= to; k = D.add(k, 1)) if (test(parts(cal, k), k)) out.push(k);
    return out;
  }

  function label(cal, key, locale) {
    const lang = String(locale || 'en').split('-u-')[0];
    const date = noon(key);
    if (cal === 'buddhist' || cal === 'japanese') {   // the same days under another year count: the year, on New Year's Day
      return key.endsWith('-01-01') ? format(lang, cal, { year: 'numeric' }).format(date) : '';
    }
    const p = parts(cal, key);
    if (p.d !== 1) return String(p.d);
    if (cal === 'chinese' && !/^(zh|ja|ko)/.test(lang)) return p.m + (p.leap ? '+' : '') + '/1';   // month/day: "M01" reads as nothing
    const named = cal === 'chinese' ? noon(lunarMonth(key).mid) : cal === 'islamic' ? noon(D.add(key, 14)) : date;   // mid-month: named right
    return p.d + ' ' + value(format(lang, cal, { month: 'short', day: 'numeric' }), named, 'month');
  }

  return { IDS, parts, find, label };
});
