// What each day carries, ready to draw: holidays, faith days, other days, moon phases and the person's own dates, each
// named in the right language and with same-named entries of one day joined. Pure; also module.exports. window.CalMarks:
//   build(items, design, { lang, from, to, countryLang }) -> Map(dateKey -> { off, moon, list: [{ text, kind, color, approx, run?, often? }] })
//       items: SlopHolidays.collect(); countryLang: { SE: 'sv', … } the country's own language
//       run: { id, first, last } for an own date over several days; often: it comes back within weeks (bins, shifts)
//       off: a public holiday of one of the chosen countries, or an own date marked as a day off. kind: public own faith observance day season
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalDesign', './design.js'), need('CalOwn', './own.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalMarks = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, Design, Own) {
  'use strict';
  const ORDER = { public: 0, own: 1, faith: 2, observance: 3, day: 4, season: 5 };
  /** The language alone: 'sv' of 'sv-SE'. Norwegian is one language here, as bokmål, as nynorsk and as the tables' 'no'. */
  const primary = (tag) => String(tag || '').split(/[-_]/)[0].toLowerCase().replace(/^(nb|nn)$/, 'no');

  function nameOf(item, design, lang, countryLang) {
    const mine = primary(lang);
    if (item.cc) {
      const local = design.names === 'local' || (design.names === 'auto' && primary(countryLang && countryLang[item.cc]) === mine);
      if (local && item.local) return item.local;
      if (design.names === 'english') return item.en;
    }
    return mine === 'sv' && item.sv ? item.sv : item.en;
  }

  /** The person's own dates, one entry for each day they cover. */
  function own(events, from, to, lang) {
    const out = [];
    (events || []).forEach((e, id) => {
      const often = e.repeat === 'day' || e.repeat === 'week', since = D.parts(e.date).y;
      for (const { first, last } of Own.falls(e, from, to)) {
        const years = D.parts(first).y - since, moved = e.yearly && first.slice(8) !== e.date.slice(8);   // a 29 February in a common year
        const day = moved ? new Intl.DateTimeFormat(lang || 'en', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(Date.UTC(2024, 1, 29)) : '';
        const more = [e.age && years > 0 ? String(years) : '', day].filter(Boolean).join(', '), text = more ? `${e.text} (${more})` : e.text;
        const run = last > first ? { id: id + ':' + first, first, last } : undefined;
        for (let date = first < from ? from : first; date <= last && date <= to; date = D.add(date, 1)) out.push({ date, text, color: e.color, off: !!e.off, run, often });
      }
    });
    return out;
  }

  function build(items, design, opts) {
    const { lang, from, to, countryLang } = opts;
    const days = new Map(), mine = Design.renameMap(design.renames);
    const day = (date) => { if (!days.has(date)) days.set(date, { off: false, moon: null, list: [] }); return days.get(date); };
    const put = (date, entry, cc) => {
      const list = day(date).list, key = entry.text.toLowerCase();
      const same = list.find((x) => x.text.toLowerCase() === key);
      if (!same) { list.push(Object.assign(entry, { cc: cc ? [cc] : [] })); return; }
      if (cc && !same.cc.includes(cc)) same.cc.push(cc);
      if (ORDER[entry.kind] < ORDER[same.kind]) same.kind = entry.kind;
      same.approx = same.approx && entry.approx;
    };
    for (const item of items || []) {
      if (item.date < from || item.date > to) continue;
      if (item.kind === 'moon') { day(item.date).moon = item.phase; continue; }
      if (item.kind === 'public') day(item.date).off = true;
      const name = nameOf(item, design, lang, countryLang);
      put(item.date, { text: mine.get(name.toLocaleLowerCase()) || name, kind: item.kind, color: '', approx: !!item.approx }, item.cc);
    }
    for (const e of own(design.events, from, to, lang)) {
      if (e.off) day(e.date).off = true;
      put(e.date, { text: e.text, kind: 'own', color: e.color, approx: false, run: e.run, often: e.often });
    }
    const countries = new Set(design.countries.map((c) => c.cc));
    for (const value of days.values()) {
      value.list.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
      for (const m of value.list) {   // with more than one country chosen, a name says whose it is unless all share it
        if (countries.size > 1 && m.cc.length && m.cc.length < countries.size) m.text += ` (${m.cc.join(', ')})`;
      }
    }
    return days;
  }

  return { build, own };
});
