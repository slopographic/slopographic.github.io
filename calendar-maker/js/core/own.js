// The person's own dates: a birthday, a trip over several days, the bins every second week, a shift pattern (two days
// every eight). What one may hold, the days it falls on, and a pasted list turned into dates. Pure; also module.exports.
// window.CalOwn:
//   event(input) -> { date, text, yearly, color, end?, repeat?, every?, until?, skip?, off?, age? } | null
//       repeat: 'day' 'week' 'month' 'nth' (the second Tuesday) 'last' (the last Friday); yearly is a repeat of its own
//   falls(event, from, to) -> [{ first, last }]      how(event) -> 'once' | 'year' | 'month' | …     realDate(s)
//   read(text, { year, order, lang }) -> { events, skipped }       order: 'dmy' | 'mdy' for 3/4/2027     order(lang)
//   fromRule(rrule, date) -> [patch]      an .ics RRULE as the fields above, one patch for each weekday it names; [] when it cannot be told
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalOwn = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D) {
  'use strict';
  const REPEATS = ['day', 'week', 'month', 'nth', 'last'], MAX_SPAN = 366, MAX_SKIP = 200;
  const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  const realDate = (s) => typeof s === 'string' && DATE.test(s) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s;

  function event(e) {
    if (!e || !realDate(e.date) || !String(e.text || '').trim()) return null;
    const out = { date: e.date, text: String(e.text).trim().slice(0, 120), yearly: !!e.yearly, color: /^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color : '' };
    // the rest is there only when it says something, so that a kept design stays small and reads as before
    if (realDate(e.end) && e.end > e.date) out.end = D.diff(e.date, e.end) > MAX_SPAN ? D.add(e.date, MAX_SPAN) : e.end;
    if (!out.yearly && REPEATS.includes(e.repeat)) out.repeat = e.repeat;
    const every = Math.round(Number(e.every));
    if ((out.repeat || out.yearly) && every > 1) out.every = Math.min(every, 400);
    if ((out.repeat || out.yearly) && realDate(e.until) && e.until >= e.date) out.until = e.until;
    const skip = Array.isArray(e.skip) ? [...new Set(e.skip.filter(realDate))].sort().slice(0, MAX_SKIP) : [];
    if (skip.length && (out.repeat || out.yearly)) out.skip = skip;
    if (e.off === true) out.off = true;
    if (e.age === true && out.yearly) out.age = true;
    return out;
  }
  const how = (e) => (e.yearly ? 'year' : e.repeat || 'once');

  /** The nth (1 to 4) or last (-1) weekday of a month. */
  function weekdayOf(y, m, weekday, n) {
    const edge = D.key(y, m, n < 0 ? D.daysIn(y, m) : 1), w = D.weekday(edge);
    return n < 0 ? D.add(edge, -((w - weekday + 7) % 7)) : D.add(edge, ((weekday - w + 7) % 7) + (n - 1) * 7);
  }

  /** Each time it happens that touches from … to. A 31st that a month does not have is left out;
   *  a 29 February is the 28th in a common year, so that nobody's birthday goes missing. */
  function falls(e, from, to) {
    const span = e.end ? D.diff(e.date, e.end) : 0, kind = how(e), step = e.every || 1, out = [];
    const take = (first) => {
      if (!first || first < e.date || first > to || (e.until && first > e.until) || (e.skip && e.skip.includes(first))) return;
      const last = span ? D.add(first, span) : first;
      if (last >= from) out.push({ first, last });
    };
    if (kind === 'once') { take(e.date); return out; }
    const begin = D.add(from, -span);
    if (kind === 'day' || kind === 'week') {
      const days = step * (kind === 'week' ? 7 : 1);
      for (let i = Math.max(0, Math.floor(D.diff(e.date, begin) / days)), k = D.add(e.date, i * days); k <= to; k = D.add(k, days)) take(k);
      return out;
    }
    const a = D.parts(e.date), b = D.parts(begin), z = D.parts(to), months = kind === 'year' ? 12 * step : step;
    const between = (p) => (p.y - a.y) * 12 + p.m - a.m, week = Math.min(4, Math.ceil(a.d / 7));
    for (let i = Math.max(0, Math.floor(between(b) / months)) * months; i <= between(z); i += months) {
      const n = a.m - 1 + i, y = a.y + Math.floor(n / 12), m = (n % 12) + 1;
      if (kind === 'nth' || kind === 'last') take(weekdayOf(y, m, D.weekday(e.date), kind === 'last' ? -1 : week));
      else if (a.d <= D.daysIn(y, m) || (kind === 'year' && a.m === 2)) take(D.key(y, m, Math.min(a.d, D.daysIn(y, m))));
    }
    return out;
  }

  /* an .ics rule */
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  function fromRule(rule, date) {
    const p = Object.fromEntries(String(rule || '').toUpperCase().split(';').map((x) => x.split('=')));
    const every = Number(p.INTERVAL) || 1, kind = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[p.FREQ];
    const named = (p.BYDAY || '').split(',').filter(Boolean).map((v) => /^([+-]?\d+)?([A-Z]{2})$/.exec(v)).map((m) => m && { n: Number(m[1]) || 0, day: DAYS.indexOf(m[2]) });
    if (!kind || named.some((v) => !v || v.day < 0) || p.BYSETPOS || p.BYWEEKNO || p.BYYEARDAY) return [];
    const { m, d } = D.parts(date), only = (v, mine) => !v || v === String(mine);
    if (!only(p.BYMONTHDAY, d) || !only(p.BYMONTH, m)) return [];
    const until = /^(\d{4})(\d\d)(\d\d)/.exec(p.UNTIL || ''), limit = until ? { until: until.slice(1).join('-') } : {};
    let list;
    if (kind === 'week' && named.length) {
      // the week the rule counts from starts on WKST (Monday when it does not say)
      const wkst = Math.max(0, DAYS.indexOf(p.WKST || 'MO')), at = (w) => (w - wkst + 7) % 7;
      list = named.map((v) => { const k = D.add(date, at(v.day) - at(D.weekday(date))); return { date: k < date ? D.add(k, 7 * every) : k, repeat: 'week' }; });
    } else if (kind === 'month' && named.length) {
      if (named.length > 1 || named[0].day !== D.weekday(date) || named[0].n === 0 || named[0].n > 4 || named[0].n < -1) return [];
      list = [{ date, repeat: named[0].n < 0 ? 'last' : 'nth' }];
    } else if (named.length && !(kind === 'day' && named.length === 7)) return [];
    else list = [kind === 'year' ? { date, yearly: true } : { date, repeat: kind }];
    list = list.map((v) => Object.assign(v, every > 1 ? { every } : {}, limit)).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!Number(p.COUNT)) return list;
    // "ten times": the day of the tenth is where it ends
    const all = list.flatMap((v) => falls(event(Object.assign({ text: '-' }, v)), date, D.add(date, 366 * 30))).map((f) => f.first).sort();
    const end = all[Math.min(all.length, Number(p.COUNT)) - 1];
    return end ? list.filter((v) => v.date <= end).map((v) => Object.assign(v, { until: end })) : [];
  }

  /* a pasted list */
  const names = new Map();
  function monthNames(lang) {
    if (!names.has(lang)) {
      const map = new Map([['sept', 9]]);
      for (const tag of [lang, 'en']) for (const style of ['short', 'long']) for (let m = 12; m > 0; m--) {
        const word = new Intl.DateTimeFormat(tag, { month: style, day: 'numeric', timeZone: 'UTC', calendar: 'gregory' }).formatToParts(Date.UTC(2023, m - 1, 15)).find((x) => x.type === 'month').value;
        if (/\p{L}/u.test(word)) map.set(word.toLocaleLowerCase(lang).replace(/\.$/, ''), m);
      }
      names.set(lang, map);
    }
    return names.get(lang);
  }
  /** Is 3/4/2027 the third of April or the fourth of March? As the language writes it. */
  function order(lang) {
    try {
      const parts = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }).formatToParts(0).map((x) => x.type);
      return parts.indexOf('month') < parts.indexOf('day') && parts.indexOf('year') > 0 ? 'mdy' : 'dmy';
    } catch (e) { return 'dmy'; }
  }

  function read(text, opts) {
    const { year, lang = 'en' } = opts, mdy = (opts.order || order(lang)) === 'mdy', months = monthNames(lang);
    const word = [...months.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const FORMS = [
      [/(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/, (m) => [m[1], m[2], m[3]]],
      [/(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/, (m) => (mdy ? [m[3], m[1], m[2]] : [m[3], m[2], m[1]])],
      [new RegExp(`(?<![\\p{L}\\d])(\\d{1,2})(?:st|nd|rd|th|:[ae]|\\.)?\\s+(?:de\\s+)?(${word})\\.?(?!\\p{L})(?:,?\\s+(?:de\\s+)?(\\d{4})(?!\\d))?`, 'iu'), (m) => [m[3], months.get(m[2].toLocaleLowerCase(lang)), m[1]]],
      [new RegExp(`(?<![\\p{L}\\d])(${word})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,?\\s+(\\d{4})(?!\\d))?`, 'iu'), (m) => [m[3], months.get(m[1].toLocaleLowerCase(lang)), m[2]]],
      [/(?<![\d/.-])(\d{1,2})\/(\d{1,2})(?![\d/.-])/, (m) => (mdy ? ['', m[1], m[2]] : ['', m[2], m[1]])],
    ];
    /** The first date in a line: { date, given: it named a year, rest } */
    const find = (line) => {
      for (const [form, parts] of FORMS) {
        const m = form.exec(line);
        if (!m) continue;
        const [y, mo, d] = parts(m), key = `${y || year}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if (realDate(key)) return { date: key, given: !!y, before: line.slice(0, m.index), after: line.slice(m.index + m[0].length) };
      }
      return null;
    };
    const trim = (s) => s.replace(/^[\s,;:|"'–—-]+|[\s,;:|"'–—-]+$/g, '').replace(/"?\s*[\t;]\s*"?/g, ' ').replace(/\s+/g, ' ');
    const events = []; let skipped = 0;
    for (const line of String(text || '').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const a = find(line);
      let rest = a ? a.before + ' ' + a.after : '', end = '';
      const b = a && !trim(a.before) ? /^\s*(?:[-–—,;\t]|to|till|until|bis|t\.?o\.?m\.?)\s*/iu.exec(a.after) : null, second = b && find(a.after.slice(b[0].length));
      if (second && !trim(second.before) && second.date > a.date) { end = second.date; rest = second.after; }
      // a date with no year, or one from before the calendar, comes back every year
      const made = a && event({ date: a.date, end, text: trim(rest), yearly: !end && (!a.given || a.date < `${year}-01-01`) });
      if (made) events.push(made); else skipped++;
    }
    return { events, skipped };
  }

  return { REPEATS, event, falls, how, fromRule, read, order, realDate };
});
