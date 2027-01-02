/* Slop Calendar Maker: the person's own dates (birthdays, holidays of their own, deadlines): added one at a time, read
 * from an .ics file, or taken from the events kept by Slop Calendar in this browser. The dialogs are date-dialogs.js.
 * Classic script.  CalApp.dates = { build() -> element, ask(index?), add(list) -> number, replace(index, event),
 *   importIcs(file) -> Promise<number>, importList(file), fromApp() } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const toast = (m, ms = 3500) => g.SlopUI.toast(m, ms);
  const t = (k, v) => g.SlopI18n.t(k, v);

  /** Adds events, leaving out the ones already there. Returns how many were new. */
  function add(list) {
    const have = new Set(app.design.events.map((e) => e.date + '|' + e.text));
    const fresh = list.filter((e) => e && e.date && String(e.text || '').trim() && !have.has(e.date + '|' + String(e.text).trim()));
    if (!fresh.length) return 0;
    const before = app.design.events.length;
    app.set({ events: sorted([...app.design.events, ...fresh]) });
    return app.design.events.length - before;
  }
  const sorted = (list) => list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const full = () => app.design.events.length >= g.CalDesign.MAX_EVENTS;
  const taken = (what, events) => { app.set({ events }); g.SlopUndo.toast(what, () => app.undo()); };
  const remove = (i) => taken(t('calendar-maker.date.removed', { name: app.design.events[i].text }), app.design.events.filter((_, k) => k !== i));
  /** Puts an own date in the place of another (the date dialog, on one that is there already). */
  const replace = (i, e) => app.set({ events: sorted(app.design.events.map((x, k) => (k === i ? e : x))) });
  const ask = (i) => app.dateDialogs.one(i);

  const loaded = new Set();
  const script = (global, src) => (g[global] || loaded.has(src) ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => { loaded.add(src); res(); };
    s.onerror = () => { s.remove(); rej(new Error('Could not load ' + src)); };
    document.head.append(s);
  }));
  /** An event of the calendar store or of an .ics file as own dates; whole: a repeat that could not be read comes once. */
  function fromEvent(e) {
    const repeats = e.rule || (e.freq && e.freq !== 'none');
    const zone = repeats && e.tz ? e.tz : g.SlopTime.deviceZone();   // "every Tuesday" is Tuesday where the event is
    const date = e.allDay ? e.startDay : g.SlopTime.parts(e.start, zone).day;
    if (!date) return { dates: [], whole: true };
    const usual = { daily: 'day', weekly: 'week', monthly: 'month' }[e.freq];
    const rules = e.rule ? g.CalOwn.fromRule(e.rule, date) : [Object.assign({ date }, e.freq === 'yearly' ? { yearly: true } : usual ? { repeat: usual } : {}, e.until ? { until: e.until } : {})];
    const days = e.allDay && e.endDay > date ? g.SlopDates.diff(date, e.endDay) : 0;
    const dates = (rules.length ? rules : [{ date }]).map((r) => Object.assign({ text: e.title || '', yearly: false, color: '', skip: e.exdates }, r, days ? { end: g.SlopDates.add(r.date, days) } : {}));
    return { dates, whole: rules.length > 0 };
  }
  /** Adds what touches the calendar or comes after it: a phone's calendar holds years of old appointments. */
  function take(events) {
    const from = g.CalBuild.range(app.design).from, made = events.map(fromEvent);
    const all = made.flatMap((m) => m.dates).map(g.CalOwn.event).filter(Boolean);
    const fresh = all.filter((e) => (e.yearly || e.repeat ? !e.until || e.until >= from : (e.end || e.date) >= from));
    const n = add(fresh), odd = made.filter((m) => !m.whole).length;
    toast([t(n ? 'calendar-maker.date.added' : 'calendar-maker.date.none_found', { n }), odd ? t('calendar-maker.date.odd_repeat', { n: odd }) : '', full() ? t('calendar-maker.date.full') : ''].filter(Boolean).join(' '), odd ? 7000 : 3500);
    return n;
  }

  async function importIcs(file) {
    await script('SlopRecur', '../shared/calendar/rrule.js');
    await script('SlopIcs', '../shared/calendar/ics.js');
    return take(g.SlopIcs.parse(await file.text(), { rules: true }).events);
  }
  /** A list in a .csv or .txt file: shown in the paste dialog first, so that nothing is added unseen. */
  const importList = async (file) => { app.dateDialogs.paste(await file.text()); return true; };
  async function fromApp() {
    // the record store of the business apps, loaded only when asked for
    // (the same list, in the same order, as Slop Calendar's own page: the store checks a record with the billing rules)
    for (const file of ['money', 'barcode', 'schema-checks', 'schema-defs', 'schema', 'currency', 'store', 'numbering', 'fx', 'ledger', 'stock', 'billing']) {
      await script('', `../shared/data/${file}.js`);
    }
    const r = await g.SlopData.store.list('events');
    if (!r.ok) throw new Error(r.message);
    take(r.value);
  }

  function build() {
    const { el, bound } = app.fields;
    const list = el('ul', { class: 'cm-dates' });
    let shape = null;
    bound(() => {
      const events = app.design.events, now = JSON.stringify(events);
      if (now === shape) return;
      shape = now;
      list.replaceChildren(...events.slice(0, 60).map((e, i) => el('li', {},
        el('button', { type: 'button', class: 'cm-date-edit', title: t('calendar-maker.date.change'), onclick: () => ask(i) },
          el('span', { class: 'cm-date' }, e.end ? e.date + ' – ' + e.end.slice(e.end.slice(0, 4) === e.date.slice(0, 4) ? 5 : 0) : e.date),
          el('span', { class: 'cm-date-text' }, e.text), g.CalOwn.how(e) === 'once' ? null : el('span', { class: 'cm-date-how' }, app.dateDialogs.how(e))),
        el('button', { type: 'button', class: 'cm-x', 'aria-label': t('calendar-maker.date.remove', { name: e.text }), title: t('calendar-maker.date.remove', { name: e.text }), onclick: () => remove(i) }, '×'))),
      events.length > 60 ? el('li', { class: 'sf-note' }, t('calendar-maker.date.more', { n: events.length - 60 })) : '');
    });
    const button = (label, fn) => el('button', { type: 'button', class: 'sui-btn', onclick: fn }, t(label));
    const clear = button('calendar-maker.date.clear', () => taken(t('calendar-maker.date.cleared'), []));
    bound(() => { clear.hidden = !app.design.events.length; });
    return el('div', {}, list, el('div', { class: 'cm-buttons' },
      button('calendar-maker.date.add', () => ask()),
      button('calendar-maker.date.paste', () => app.dateDialogs.paste('')),
      button('calendar-maker.date.import', () => g.SlopIntake.pick({ to: 'calendar-maker', accept: '.ics,text/calendar', multiple: false })),
      button('calendar-maker.date.from_app', () => fromApp().catch((e) => toast(t('calendar-maker.done.failed', { why: e.message })))),
      clear));
  }

  app.dates = { build, ask, add, replace, importIcs, importList, fromApp };
})(window);
