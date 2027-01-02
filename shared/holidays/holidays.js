// Public holidays for 250 countries and territories and their regions, plus the sets people add on top: faiths
// (religious.js), Mother's and Father's Day, international days (days.js), the customary days and flag days of the Nordic
// countries (customs.js), moon phases and the seasons. Country tables are read from
// vendor/holidays/ one at a time, only when asked for (a script tag, so an offline copy works too). Nothing is sent
// anywhere. Also module.exports (Node reads the tables with `loader`). window.SlopHolidays:
//   index() -> Promise<{ from, to, countries: { SE: { l, s?, y? } } }>     load(cc) -> Promise<boolean>
//   years(cc) -> [first, last] complete year of a country's table, or null when it has none    after index()
//   covers(cc, fromKey, toKey) -> boolean     the country's table is complete for all of these days; after index(). A
//          faith calendar read from tables needs the same of each of its SETS' packs
//   rows(cc, region, fromKey, toKey) -> [{ date, cat, en, local, est }]   after load(cc); cat p, f, b, o, w (no day off)
//   EXTRAS -> [{ id, en, sv }]
//   collect({ from, to, countries: [{ cc, region }], observances, sets: [ids], extras: [ids], zone })
//       -> Promise<[{ date, en, local, sv, kind, cc?, set?, cat?, approx, phase?, flag? }]>   sorted by date
//          kind: 'public' | 'observance' | 'faith' | 'day' | 'moon' | 'season'      flag: an official flag day
//          A faith day or international day that a chosen country keeps too has that country's cc and names.
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(root, need('SlopDates', '../calendar/grid.js'), need('SlopAstro', './astro.js'), need('SlopFaiths', './religious.js'), need('SlopDays', './days.js'), need('SlopCustoms', './customs.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopHolidays = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root, D, A, F, Days, Customs) {
  'use strict';
  const SELF = (root.document && root.document.currentScript && root.document.currentScript.src) || (root.location && root.location.href) || '';
  const loading = new Map();
  const api = { loader: null };

  function script(path) {
    if (api.loader) return Promise.resolve().then(() => api.loader(path));
    return new Promise((resolve, reject) => {
      const s = root.document.createElement('script');
      s.src = new URL('../../vendor/holidays/' + path, SELF).href;
      s.onload = () => resolve();
      s.onerror = () => { s.remove(); reject(new Error('Could not load ' + path)); };
      root.document.head.append(s);
    });
  }
  function once(path, done) {
    if (done()) return Promise.resolve(true);
    if (!loading.has(path)) loading.set(path, script(path).then(() => done(), () => { loading.delete(path); return false; }));
    return loading.get(path);
  }
  const index = () => once('index.js', () => !!root.holidayIndex).then(() => root.holidayIndex || null);
  async function load(cc) {
    const meta = await index();
    if (!meta || !Object.prototype.hasOwnProperty.call(meta.countries, cc)) return false;
    return once('data/' + cc + '.js', () => !!(root.holidayPacks && root.holidayPacks[cc]));
  }

  function years(cc) {
    const meta = root.holidayIndex, c = meta && Object.prototype.hasOwnProperty.call(meta.countries, cc) ? meta.countries[cc] : null;
    if (!c) return null;
    return c.y ? (c.y.length ? c.y.slice() : null) : [meta.from, meta.to];
  }
  function covers(cc, from, to) {
    const span = years(cc);
    return !!span && D.parts(from).y >= span[0] && D.parts(to).y <= span[1];
  }

  const ENTRY = /^(\d\d)(\d\d)([a-z])(\d+)(~?)$/;
  /** One pack's year → rows. */
  function decode(pack, packed, year) {
    const out = [];
    for (const token of String(packed || '').split(' ')) {
      const m = ENTRY.exec(token);
      if (!m) continue;
      const name = pack.n[+m[4]] || ['?'];
      out.push({ date: D.key(year, +m[1], +m[2]), cat: m[3], en: name[0], local: name[1] || '', est: m[5] === '~' });
    }
    return out;
  }
  const same = (a) => a.date + '|' + a.en;
  function rows(cc, region, from, to) {
    const pack = root.holidayPacks && root.holidayPacks[cc];
    if (!pack) return [];
    const delta = region && pack.s ? pack.s[region] : null;
    const out = [];
    for (let y = D.parts(from).y; y <= D.parts(to).y; y++) {
      let list = decode(pack, pack.d[y], y);
      if (delta) {
        const gone = new Set(decode(pack, delta.r && delta.r[y], y).map(same));
        const added = decode(pack, delta.a && delta.a[y], y), swapped = new Set(added.map(same));
        list = list.filter((r) => !gone.has(same(r)) && !swapped.has(same(r))).concat(added);
      }
      out.push(...list.filter((r) => r.date >= from && r.date <= to));
    }
    return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  const EXTRAS = [
    { id: 'family', en: "Mother's and Father's Day", sv: 'Mors dag och fars dag' },
    { id: 'flags', en: 'Flag days', sv: 'Flaggdagar' },   // Sweden, Norway, Denmark and Finland
    { id: 'world', en: 'International days', sv: 'Internationella dagar' },
    { id: 'moon', en: 'Moon phases', sv: 'Månens faser' },
    { id: 'seasons', en: 'Equinoxes and solstices', sv: 'Dagjämningar och solstånd' },
    { id: 'clocks', en: 'Daylight saving time', sv: 'Sommartid' },
  ];
  const MOON = [['New moon', 'Nymåne'], ['First quarter', 'Första kvarteret'], ['Full moon', 'Fullmåne'], ['Last quarter', 'Sista kvarteret']];
  const SEASON = [['March equinox', 'Vårdagjämning'], ['June solstice', 'Sommarsolstånd'], ['September equinox', 'Höstdagjämning'], ['December solstice', 'Vintersolstånd']];

  /** One day under two names, one in a country's table and one in another list: the other list's → the tables'. */
  const ALSO = { "St Stephen's Day": ['Second Day of Christmas', "Saint Stephen's Day"], "Workers' Day": ['Labor Day', 'Labour Day', 'May Day'],
    "World Children's Day": ["Day of Children's Rights"] };

  async function collect(q) {
    const from = q.from, to = q.to, out = [], named = new Map();   // named: date|English name -> the countries' items
    const at = (date, en) => named.get(date + '|' + en) || [];
    const put = (item) => { const k = item.date + '|' + item.en; named.set(k, [...at(item.date, item.en), item]); out.push(item); };
    /** A customary day or flag day: added to the country's own item of that name, if it has one. */
    const custom = (item) => {
      const mine = at(item.date, item.en).filter((x) => x.cc === item.cc);
      for (const x of mine) { x.sv = x.sv || item.sv; if (item.flag) x.flag = true; }
      if (!mine.length) put(item);
    };
    /** A day of no country. One that a chosen country keeps takes the country's names, so that it prints once. */
    const other = (item, name = item.en) => {
      const same = [name, ...(ALSO[name] || [])].flatMap((en) => at(item.date, en));
      for (const x of same) x.sv = x.sv || item.sv;
      out.push(same.length ? Object.assign(item, { en: same[0].en, local: same[0].local, cc: same[0].cc }) : item);
    };
    const countries = (q.countries || []).filter((c) => c && c.cc);
    const sets = (q.sets || []).filter((id) => F.SETS.some((s) => s.id === id));
    const extras = q.extras || [];
    const tables = [...new Set(sets.flatMap((id) => F.SETS.find((s) => s.id === id).packs || []))];
    await Promise.all([...countries.map((c) => c.cc), ...tables].map(load));
    for (const c of countries) {
      for (const r of rows(c.cc, c.region, from, to)) {
        if ((r.cat === 'o' || r.cat === 'b') && !q.observances) continue;   // bank and half days are extras too
        put({ date: r.date, en: r.en, local: r.local, kind: r.cat === 'p' || r.cat === 'f' ? 'public' : 'observance', cc: c.cc, cat: r.cat, approx: r.est });
      }
    }
    for (const cc of Customs ? new Set(countries.map((c) => c.cc)) : []) {   // no Customs: a page from before it existed
      if (q.observances) for (const r of Customs.days(cc, from, to)) custom(Object.assign({ kind: 'observance', cat: 'o', cc }, r));
      if (extras.includes('flags')) for (const r of Customs.flags(cc, from, to)) custom(Object.assign({ kind: 'day', set: 'flags', cc }, r));
    }
    const packs = Object.fromEntries(tables.map((cc) => [cc, rows(cc, '', from, to)]));
    for (const id of sets) for (const r of F.items(id, from, to, packs)) other({ date: r.date, en: r.en, sv: r.sv, kind: 'faith', set: id, approx: r.approx }, r.table);
    const first = countries[0] || {}, region = first.cc || '';
    if (extras.includes('family')) for (const r of Days.family(region, from, to)) other(Object.assign({ kind: 'day', set: 'family' }, r));
    if (extras.includes('world')) for (const r of Days.world(from, to)) other(Object.assign({ kind: 'day', set: 'world' }, r));
    if (extras.includes('clocks')) for (const r of Days.clocks(region, from, to, first.region)) out.push(Object.assign({ kind: 'season', set: 'clocks' }, r));
    const inside = (date) => date >= from && date <= to;
    const start = Date.parse(from + 'T00:00:00Z') - 2 * 86400000, end = Date.parse(to + 'T00:00:00Z') + 2 * 86400000;
    if (extras.includes('moon')) {
      for (const p of A.moonPhases(start, end)) {
        const date = A.dateIn(p.time, q.zone);
        if (inside(date)) out.push({ date, en: MOON[p.phase][0], sv: MOON[p.phase][1], kind: 'moon', phase: p.phase, approx: false });
      }
    }
    if (extras.includes('seasons')) {
      for (let y = D.parts(from).y; y <= D.parts(to).y; y++) {
        for (const s of A.seasons(y)) {
          const date = A.dateIn(s.time, q.zone);
          if (inside(date)) out.push({ date, en: SEASON[s.season][0], sv: SEASON[s.season][1], kind: 'season', approx: false });
        }
      }
    }
    return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  return Object.assign(api, { index, load, years, covers, rows, collect, EXTRAS });
});
