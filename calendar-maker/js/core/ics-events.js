// The calendar's days as events for an .ics file (shared/calendar/ics.js writes it): one all-day event for each holiday,
// and each own date once, with its repeat and its last day, as it was typed. An id is made of what the event is, never of
// its place in the list, so a file made again updates what is already in the person's calendar, and files of different
// countries do not replace each other's days. Pure; also module.exports. window.CalIcsEvents:
//   build(items, design, { lang, from, to, countryLang, tz }) -> [event]     items: SlopHolidays.collect()
//   rule(own) -> the RRULE of an own date ('' for one that comes once); CalOwn.fromRule reads it back
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalMarks', './marks.js'), need('CalOwn', './own.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalIcsEvents = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, Marks, Own) {
  'use strict';
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const hash = (s) => { let h = 0x811c9dc5; for (const c of new TextEncoder().encode(s)) h = Math.imul(h ^ c, 0x01000193) >>> 0; return h.toString(36); };
  const uid = (whose, date, name) => `${whose}-${date}-${hash(name)}@calendar-maker`.toLowerCase();

  /** The first time it happens: for "the last Friday" typed on another Friday, the first one that is the last. */
  const first = (e) => {
    const days = { once: 1, day: 1, week: 7, year: 366 }[Own.how(e)] || 31, f = Own.falls(e, e.date, D.add(e.date, days * (e.every || 1) * 5))[0];
    return f ? f.first : null;
  };
  function rule(e) {
    const kind = Own.how(e), date = first(e);
    if (kind === 'once' || !date) return '';
    const day = DAYS[D.weekday(date)];
    return [{ year: 'FREQ=YEARLY', day: 'FREQ=DAILY', week: 'FREQ=WEEKLY', month: 'FREQ=MONTHLY', nth: `FREQ=MONTHLY;BYDAY=${Math.ceil(D.parts(date).d / 7)}${day}`, last: `FREQ=MONTHLY;BYDAY=-1${day}` }[kind],
      e.every > 1 ? 'INTERVAL=' + e.every : '', e.until ? 'UNTIL=' + e.until.replace(/-/g, '') : ''].filter(Boolean).join(';');
  }

  function own(design, o) {
    const out = [];
    for (const e of (design.events || []).map(Own.event)) {
      if (!e || !Own.falls(e, o.from, o.to).length) continue;
      const startDay = first(e);
      if (!startDay) continue;
      out.push({ uid: uid('own', e.date, e.text), title: e.text, startDay, endDay: e.end ? D.add(startDay, D.diff(e.date, e.end)) : startDay, rule: rule(e), exdates: e.skip || [] });
    }
    return out;
  }
  function holidays(items, design, o) {
    const list = (items || []).filter((x) => x.kind !== 'moon'), bare = Object.assign({}, design, { events: [], countries: [] }), ids = new Map(), out = [];
    // the id comes from the name in the tables, so a holiday the person renamed, or reads in another language, keeps it
    for (const item of list) {
      for (const [date, day] of Marks.build([item], bare, o)) {
        const key = date + '|' + day.list[0].text.toLowerCase();
        if (!ids.has(key)) ids.set(key, uid(item.cc || item.set || item.kind, date, item.en));
      }
    }
    const plain = Marks.build(list, bare, o);
    for (const [date, day] of Marks.build(list, Object.assign({}, design, { events: [] }), o)) {
      day.list.forEach((m, i) => out.push({ uid: ids.get(date + '|' + plain.get(date).list[i].text.toLowerCase()), title: m.text, startDay: date, endDay: date }));
    }
    return out;
  }

  function build(items, design, o) {
    const ids = new Set(), all = [...holidays(items, design, o), ...own(design, o)].sort((a, b) => (a.startDay < b.startDay ? -1 : a.startDay > b.startDay ? 1 : 0));
    return all.filter((e) => !ids.has(e.uid) && ids.add(e.uid)).map((e) => Object.assign(e, { allDay: true, transparent: true, tz: o.tz }));
  }
  return { build, rule };
});
