// Calendar dates as YYYY-MM-DD strings: month grids, week numbers, and which day a week starts on in a country. Pure (no
// DOM), UTC arithmetic only, so no time zone or daylight saving can move a date. Classic script, also module.exports.
// window.SlopDates:
//   key(y, m, d)  parts(key)  add(key, days)  diff(a, b)  weekday(key) (0 Sunday … 6 Saturday)  daysIn(y, m)
//   months(year, startMonth, count) -> [{ y, m }]        isoWeek(key) -> { year, week }     usWeek(key) -> number
//   monthGrid(y, m, weekStart, rows?) -> weeks of 7 { key, d, in }      weekStartOf(key, weekStart) -> key
//   weekRules(region, lang?) -> { first (0-6), weekend: [0-6, …] }     without a region, the one the language points to
//   regionOf(lang) -> 'SE' for 'sv', 'FI' for 'sv-FI', '' when it points nowhere
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopDates = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const DAY = 86400000;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const utc = (y, m, d) => { const t = new Date(Date.UTC(2000, m - 1, d, 12)); t.setUTCFullYear(y, m - 1, d); return t; };
  const fromTime = (t) => `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
  const key = (y, m, d) => fromTime(utc(y, m, d));
  const parts = (k) => ({ y: +k.slice(0, 4), m: +k.slice(5, 7), d: +k.slice(8, 10) });
  const time = (k) => { const p = parts(k); return utc(p.y, p.m, p.d).getTime(); };
  const add = (k, n) => fromTime(new Date(time(k) + n * DAY));
  const diff = (a, b) => Math.round((time(b) - time(a)) / DAY);
  const weekday = (k) => new Date(time(k)).getUTCDay();
  const daysIn = (y, m) => utc(y, m + 1, 0).getUTCDate();

  /** count months from startMonth of year, running on into the following years. */
  function months(year, startMonth, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const n = startMonth - 1 + i;
      out.push({ y: year + Math.floor(n / 12), m: (((n % 12) + 12) % 12) + 1 });
    }
    return out;
  }

  /** ISO 8601: weeks start on Monday and week 1 holds the year's first Thursday. */
  function isoWeek(k) {
    const thursday = add(k, 3 - ((weekday(k) + 6) % 7));
    const year = parts(thursday).y;
    return { year, week: Math.floor(diff(key(year, 1, 1), thursday) / 7) + 1 };
  }
  /** The North American count: week 1 holds 1 January and weeks start on Sunday. */
  function usWeek(k) {
    const sat = add(k, 6 - weekday(k)), y = parts(sat).y;
    return Math.floor((diff(key(y, 1, 1), sat) + weekday(key(y, 1, 1))) / 7) + 1;
  }
  const weekStartOf = (k, weekStart) => add(k, -((weekday(k) - weekStart + 7) % 7));

  /** The weeks of a month. rows: a fixed number of rows (6 keeps every month the same height), else as many as needed. */
  function monthGrid(y, m, weekStart, rows) {
    const first = key(y, m, 1), days = daysIn(y, m);
    let at = weekStartOf(first, weekStart);
    const need = rows || Math.ceil((diff(at, first) + days) / 7);
    const out = [];
    for (let r = 0; r < need; r++) {
      const week = [];
      for (let c = 0; c < 7; c++, at = add(at, 1)) { const p = parts(at); week.push({ key: at, d: p.d, in: p.m === m && p.y === y }); }
      out.push(week);
    }
    return out;
  }

  // Where Intl has no week data (Firefox): the countries whose week does not start on Monday, and the other weekends.
  const SUNDAY = 'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS ZA ZW YE'.split(' ');
  const SATURDAY = 'AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'.split(' ');
  const FRI_SAT = 'BH DZ EG IL IQ JO KW LY MV OM QA SA SD SY YE'.split(' ');
  const FRI = ['DJ', 'IR'];
  function regionOf(lang) {
    try { return (lang && new Intl.Locale(lang).maximize().region) || ''; } catch (e) { return ''; }
  }
  function weekRules(region, lang) {
    const r = String(region || regionOf(lang)).toUpperCase();
    if (!r) return { first: 1, weekend: [6, 0] };   // nobody's in particular: as most countries and ISO 8601 do
    try {
      const l = new Intl.Locale('und', { region: r });
      const info = typeof l.getWeekInfo === 'function' ? l.getWeekInfo() : l.weekInfo;
      if (info && info.firstDay) return { first: info.firstDay % 7, weekend: info.weekend.map((d) => d % 7) };
    } catch (e) { /* an unknown region: the table below */ }
    const first = SUNDAY.includes(r) ? 0 : SATURDAY.includes(r) ? 6 : 1;
    const weekend = FRI_SAT.includes(r) ? [5, 6] : FRI.includes(r) ? [5] : r === 'NP' ? [6] : r === 'IN' ? [0] : [6, 0];
    return { first, weekend };
  }

  return { key, parts, add, diff, weekday, daysIn, months, isoWeek, usWeek, weekStartOf, monthGrid, weekRules, regionOf };
});
