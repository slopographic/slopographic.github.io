// Days that are not public holidays but that people put on a wall calendar: Mother's and Father's Day (the date differs by
// country), well-known international days and the days the clocks change. Pure; also module.exports. window.SlopDays:
//   family(region, fromKey, toKey) -> [{ date, en, sv }]        world(fromKey, toKey) -> [{ date, en, sv }]
//   clocks(cc, fromKey, toKey, region?) -> [{ date, en, sv }]   from the time zone data Intl carries; [] without summer time
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../calendar/grid.js'), need('SlopAstro', './astro.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopDays = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, A) {
  'use strict';
  /** The nth (1…) weekday of a month, or the last one with n = -1. */
  function nth(y, m, weekday, n) {
    if (n < 0) { const last = D.key(y, m, D.daysIn(y, m)); return D.add(last, -((D.weekday(last) - weekday + 7) % 7)); }
    const first = D.key(y, m, 1);
    return D.add(first, ((weekday - D.weekday(first) + 7) % 7) + (n - 1) * 7);
  }
  const sunday = (m, n) => (y) => nth(y, m, 0, n);
  const fixed = (m, d) => (y) => D.key(y, m, d);
  const lent4 = (y) => D.add(A.easter(y), -21);   // Mothering Sunday
  const ascension = (y) => D.add(A.easter(y), 39);
  const frMother = (y) => { const last = nth(y, 5, 0, -1); return last === D.add(A.easter(y), 49) ? nth(y, 6, 0, 1) : last; };

  // countries that do not follow the common days (second Sunday of May, third Sunday of June)
  const MOTHER = { GB: lent4, IE: lent4, SE: sunday(5, -1), FR: frMother, DZ: sunday(5, -1), MA: sunday(5, -1), DO: sunday(5, -1), HT: sunday(5, -1),
    ES: sunday(5, 1), PT: sunday(5, 1), HU: sunday(5, 1), LT: sunday(5, 1), RO: sunday(5, 1), ZA: sunday(5, 2), NO: sunday(2, 2), AR: sunday(10, 3),
    PL: fixed(5, 26), MX: fixed(5, 10), GT: fixed(5, 10), SV: fixed(5, 10), IN: sunday(5, 2), EG: fixed(3, 21), SA: fixed(3, 21), AE: fixed(3, 21),
    TH: fixed(8, 12), ID: fixed(12, 22), BY: fixed(10, 14), RS: (y) => D.add(nth(y, 12, 0, -1), -14) };
  const FATHER = { SE: sunday(11, 2), NO: sunday(11, 2), FI: sunday(11, 2), EE: sunday(11, 2), IS: sunday(11, 2), ES: fixed(3, 19), PT: fixed(3, 19),
    IT: fixed(3, 19), AU: sunday(9, 1), NZ: sunday(9, 1), DE: ascension, BR: sunday(8, 2), PL: fixed(6, 23), DK: fixed(6, 5), TH: fixed(12, 5),
    RU: fixed(2, 23), LT: sunday(6, 1), CH: sunday(6, 1), BE: sunday(6, 2), AT: sunday(6, 2), TW: fixed(8, 8), KR: fixed(5, 8), BG: fixed(12, 26) };

  const years = (from, to) => { const out = []; for (let y = D.parts(from).y; y <= D.parts(to).y; y++) out.push(y); return out; };
  const within = (from, to) => (r) => r.date >= from && r.date <= to;
  function family(region, from, to) {
    const mother = MOTHER[region] || sunday(5, 2), father = FATHER[region] || sunday(6, 3);
    return years(from, to).flatMap((y) => [{ date: mother(y), en: "Mother's Day", sv: 'Mors dag' }, { date: father(y), en: "Father's Day", sv: 'Fars dag' }]).filter(within(from, to));
  }

  const WORLD = [[1, 24, 'Day of Education', 'Utbildningsdagen'], [2, 4, 'World Cancer Day', 'Världscancerdagen'], [2, 14, "Valentine's Day", 'Alla hjärtans dag'],
    [3, 8, "International Women's Day", 'Internationella kvinnodagen'], [3, 14, 'Pi Day', 'Pi-dagen'], [3, 20, 'Day of Happiness', 'Lyckans dag'],
    [3, 22, 'World Water Day', 'Världsvattendagen'], [4, 7, 'World Health Day', 'Världshälsodagen'], [4, 22, 'Earth Day', 'Jordens dag'],
    [4, 23, 'World Book Day', 'Världsbokdagen'], [5, 1, "Workers' Day", 'Första maj'], [5, 3, 'Press Freedom Day', 'Pressfrihetens dag'],
    [5, 15, 'Day of Families', 'Familjens dag'], [6, 1, "Children's Day", 'Barnens dag'], [6, 5, 'World Environment Day', 'Världsmiljödagen'],
    [6, 8, 'World Oceans Day', 'Världshavsdagen'], [8, 12, 'Youth Day', 'Ungdomsdagen'], [9, 8, 'Literacy Day', 'Läskunnighetsdagen'],
    [9, 21, 'Day of Peace', 'Fredsdagen'], [9, 27, 'World Tourism Day', 'Världsturismdagen'], [10, 5, "World Teachers' Day", 'Lärarnas dag'],
    [10, 10, 'Mental Health Day', 'Psykiska hälsans dag'], [10, 16, 'World Food Day', 'Världslivsmedelsdagen'], [10, 24, 'United Nations Day', 'FN-dagen'],
    [10, 31, 'Halloween', 'Halloween'], [11, 13, 'World Kindness Day', 'Vänlighetens dag'], [11, 19, "International Men's Day", 'Internationella mansdagen'],
    [11, 20, "World Children's Day", 'Barnkonventionens dag'], [12, 10, 'Human Rights Day', 'Mänskliga rättigheternas dag']];
  const world = (from, to) => years(from, to).flatMap((y) => WORLD.map(([m, d, en, sv]) => ({ date: D.key(y, m, d), en, sv }))).filter(within(from, to));

  // one time zone per country that has summer time (the European Union changes at the same moment everywhere)
  const ZONES = {};
  for (const [zone, list] of [['Europe/Paris', 'AD AL AT BA BE CH CZ DE DK ES FR HR HU IT LI LU MC ME MK MT NL NO PL RS SE SI SK SM VA GI FO'],
    ['Europe/London', 'GB IE PT IM JE GG'], ['Europe/Helsinki', 'BG CY EE FI GR LT LV RO UA'], ['America/New_York', 'US'], ['America/Toronto', 'CA'], ['Australia/Sydney', 'AU'],
    ['Pacific/Auckland', 'NZ'], ['America/Santiago', 'CL'], ['Asia/Jerusalem', 'IL'], ['Africa/Cairo', 'EG'], ['Asia/Beirut', 'LB'], ['Europe/Chisinau', 'MD'],
    ['America/Havana', 'CU'], ['America/Nuuk', 'GL'], ['Atlantic/Bermuda', 'BM'], ['America/Nassau', 'BS']]) for (const cc of list.split(' ')) ZONES[cc] = zone;
  // Parts of those countries that leave their clocks alone. Saint-Pierre-et-Miquelon goes with North America.
  const SAME_ALL_YEAR = new Set(['AU-QLD AU-Brisbane AU-WA AU-NT', 'US-AZ US-HI US-AS US-GU US-MP US-PR US-VI US-UM', 'CA-SK CA-YT', 'CL-MA CL-AI',
    'FR-971 FR-972 FR-973 FR-974 FR-976 FR-BL FR-MF FR-NC FR-PF FR-TF FR-WF'].join(' ').split(' '));
  ZONES['FR-PM'] = 'America/Miquelon';
  // What changed lately, which a browser's own time zone data may not know yet: no clock changes after the first date (and
  // before the second). Western Canada keeps the summer time of 2026, and Cuba too, until the autumn of 2027 (the time zone
  // database's releases 2026b to 2026f).
  const STILL = { 'CA-BC': ['2026-03-08'], 'CA-AB': ['2026-03-08'], 'CA-MB': ['2026-03-08'], 'CA-NT': ['2026-03-08'], CU: ['2026-03-08', '2027-11-07'] };
  function clocks(cc, from, to, region) {
    const place = region ? cc + '-' + region : cc, zone = ZONES[place] || ZONES[cc];
    if (!zone || SAME_ALL_YEAR.has(place)) return [];
    const [last, again] = STILL[place] || ['9999-12-31'];
    return changes(zone, from, to).filter((r) => r.date <= last || (again && r.date >= again));
  }
  function changes(zone, from, to) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    const offset = (date) => {
      const at = Date.parse(date + 'T12:00:00Z'), p = {};
      for (const x of f.formatToParts(at)) p[x.type] = +x.value;
      return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at) / 60000);
    };
    const out = [];
    let before = offset(D.add(from, -1));
    for (let k = from; k <= to; k = D.add(k, 1)) {
      const now = offset(k);
      if (now !== before) out.push(now > before ? { date: k, en: 'Clocks go forward', sv: 'Sommartid börjar' } : { date: k, en: 'Clocks go back', sv: 'Sommartid slutar' });
      before = now;
    }
    return out;
  }

  return { family, world, clocks, nth };
});
