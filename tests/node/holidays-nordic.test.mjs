// Covers: shared/holidays/customs.js, shared/holidays/holidays.js, calendar-maker/js/core/marks.js, shared/holidays/days.js
// What a Nordic wall calendar carries besides the public holidays: customary days and the official flag days, each once, and
// in the country's own language. Dates from the lists named in customs.js, timeanddate.no and the almanac office in Helsinki.
// Run with: node --test tests/node/holidays-nordic.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Customs, Days, H, printed, rows, span } from './holidays-env.mjs';

const has = (days, want) => { for (const [date, name] of Object.entries(want)) assert.ok((days[date] || []).includes(name), `${date} ${name}: ${days[date]}`); };

test('a Norwegian calendar prints the Norwegian names, in bokmål and in nynorsk', async () => {
  for (const lang of ['nb-NO', 'nn-NO', 'no', 'nb']) {
    has(await printed(lang, ['NO'], 2027), { '05-01': 'Arbeidernes dag', '05-06': 'Kristi himmelfartsdag', '05-16': 'Første pinsedag', '05-17': 'Grunnlovsdag' });
  }
  has(await printed('nb-NO', ['NO'], 2027, { names: 'english' }), { '05-17': 'Constitution Day' });
  has(await printed('en-GB', ['NO'], 2027), { '05-17': 'Constitution Day' });
});

test('Sweden with observances: the plain eves and the customary days, and not the central bank’s office hours', async () => {
  const days = await printed('sv-SE', ['SE'], 2027, { observances: true }), all = Object.values(days).flat();
  has(days, { '01-05': 'Trettondagsafton', '01-13': 'Tjugondag Knut', '02-09': 'Fettisdagen', '02-14': 'Alla hjärtans dag', '03-25': 'Skärtorsdagen',
    '03-27': 'Påskafton', '04-30': 'Valborgsmässoafton', '05-15': 'Pingstafton', '05-30': 'Mors dag', '10-04': 'Kanelbullens dag', '10-31': 'Halloween',
    '11-05': 'Alla helgons afton', '11-07': 'Alla själars dag', '11-14': 'Fars dag', '11-28': 'Första advent', '12-05': 'Andra advent', '12-12': 'Tredje advent',
    '12-13': 'Lucia', '12-19': 'Fjärde advent' });
  assert.deepEqual(all.filter((x) => /Dag före|Klämdag|kl\. 14/.test(x)), []);
  const plain = Object.values(await printed('sv-SE', ['SE'], 2027)).flat();
  assert.ok(!plain.includes('Lucia') && !plain.includes('Mors dag') && plain.includes('Julafton'));
});

test('Advent, Shrovetide and the Swedish All Souls over the years', () => {
  const on = (cc, en, y) => Customs.days(cc, ...span(y)).filter((r) => r.en === en).map((r) => r.date);
  const first = { 2026: '11-29', 2027: '11-28', 2028: '12-03', 2033: '11-27' }, fourth = { 2026: '12-20', 2027: '12-19', 2028: '12-24', 2033: '12-18' };
  for (const y of Object.keys(first)) { assert.deepEqual(on('SE', 'Advent 1', +y), [`${y}-${first[y]}`]); assert.deepEqual(on('FI', 'Advent 4', +y), [`${y}-${fourth[y]}`]); }
  assert.deepEqual([2026, 2027, 2028].flatMap((y) => on('SE', 'Shrove Tuesday', y)), ['2026-02-17', '2027-02-09', '2028-02-29']);
  assert.deepEqual([2025, 2026, 2027].flatMap((y) => on('SE', "All Souls' Day", y)), ['2025-11-02', '2026-11-01', '2027-11-07']);
  assert.deepEqual(on('NO', "All Saints' Day", 2027), ['2027-11-07']);
  assert.deepEqual(Customs.days('SE', ...span(2045)), []);   // no red days then either
  assert.deepEqual([Customs.days('DE', ...span(2027)), Customs.flags('DE', ...span(2027))], [[], []]);
});

test("Mother's and Father's Day are on the same dates as in the list of their own", () => {
  for (const cc of Customs.COUNTRIES) for (let y = 2024; y <= 2040; y++) {
    const pick = (list) => list.filter((r) => /^(Mother|Father)'s Day$/.test(r.en)).map((r) => r.date + r.en).sort();
    assert.deepEqual(pick(Customs.days(cc, ...span(y))), pick(Days.family(cc, ...span(y))), `${cc} ${y}`);
  }
});

test('Norway, Denmark and Finland have their own short lists', async () => {
  has(await printed('nb-NO', ['NO'], 2027, { observances: true }), { '02-06': 'Samefolkets dag', '02-07': 'Fastelavn', '02-14': 'Morsdag', '03-21': 'Palmesøndag', '03-27': 'Påskeaften',
    '05-08': 'Frigjøringsdagen', '05-15': 'Pinseaften', '06-23': 'Sankthansaften', '07-29': 'Olsok', '11-07': 'Allehelgensdag', '11-14': 'Farsdag', '11-28': 'Første søndag i advent', '12-24': 'Julaften', '12-31': 'Nyttårsaften' });
  has(await printed('da-DK', ['DK'], 2027, { observances: true }), { '02-07': 'Fastelavn', '05-05': 'Befrielsesdagen', '05-09': 'Mors dag', '06-05': 'Fars dag', '06-15': 'Valdemarsdag',
    '06-23': 'Sankt Hans aften', '11-10': 'Mortensaften', '12-05': 'Anden søndag i advent', '12-13': 'Luciadag' });
  const finland = { '02-28': ['Kalevalan päivä, suomalaisen kulttuurin päivä', 'Kalevaladagen, den finska kulturens dag'], '05-09': ['Äitienpäivä', 'Mors dag'],
    '06-04': ['Puolustusvoimain lippujuhlan päivä', 'Dagen för försvarets fanfest'], '02-14': ['Ystävänpäivä', 'Alla hjärtans dag'], '11-14': ['Isänpäivä', 'Fars dag'], '12-31': ['Uudenvuodenaatto', 'Nyårsafton'] };
  for (const [i, lang] of ['fi-FI', 'sv-FI'].entries()) has(await printed(lang, ['FI'], 2027, { observances: true }), Object.fromEntries(Object.entries(finland).map(([d, n]) => [d, n[i]])));
});

test('the official flag days', () => {
  const list = (cc, y) => Customs.flags(cc, ...span(y)).map((r) => r.date.slice(5).replace('-', '')).sort().join(' ');
  assert.equal(list('SE', 2027), '0101 0128 0312 0328 0430 0501 0516 0529 0606 0626 0714 0808 1024 1106 1210 1223 1225');
  assert.ok(list('SE', 2026).includes('0913') && list('SE', 2030).includes('0908'));                   // the elections
  assert.equal(list('NO', 2027), '0101 0121 0206 0328 0501 0508 0516 0517 0607 0704 0720 0729 0819 1225');
  assert.equal(list('NO', 2025), '0101 0121 0206 0221 0420 0501 0508 0517 0607 0608 0704 0720 0729 0819 0908 1225');
  assert.equal(list('DK', 2027), '0101 0205 0206 0326 0328 0409 0416 0421 0429 0505 0506 0516 0526 0605 0607 0615 0621 0729 0905 1015 1225');
  assert.equal(list('FI', 2027), '0205 0228 0319 0409 0418 0427 0501 0509 0509 0512 0516 0604 0626 0706 0828 1001 1010 1024 1106 1114 1120 1206 1208');
  const name = (y) => Customs.flags('NO', `${y}-07-20`, `${y}-07-20`).map((r) => r.local);
  assert.deepEqual([name(2026), name(2027)], [['Kronprins Haakons fødselsdag'], ['Kong Haakons fødselsdag']]);
  assert.deepEqual(Customs.flags('NO', ...span(2029)).filter((r) => r.approx).map((r) => r.date), ['2029-09-10']);
});

test('the flag days are a choice of their own, marked as such, and join the holidays they fall on', async () => {
  assert.deepEqual(H.EXTRAS.find((x) => x.id === 'flags'), { id: 'flags', en: 'Flag days', sv: 'Flaggdagar' });
  const [from, to] = span(2027), q = { from, to, countries: [{ cc: 'SE' }], zone: 'UTC' };
  const items = await H.collect({ ...q, extras: ['flags'] }), without = await H.collect(q);
  assert.equal(items.filter((x) => x.flag).length, 17);
  assert.equal(items.length - without.length, 10);                                                       // the other seven are holidays already
  assert.ok(items.some((x) => x.flag && x.kind === 'public' && x.local === 'Nationaldagen'));
  assert.ok(without.every((x) => !x.flag));
  has(await printed('sv-SE', ['SE'], 2027, { extras: ['flags'] }), { '01-28': 'Kungens namnsdag', '06-06': 'Nationaldagen', '12-10': 'Nobeldagen' });
});

test('with every list on, no day is printed twice', async () => {
  const every = { observances: true, sets: ['christian'], extras: ['family', 'world', 'flags'] };
  // dates with one thing to name, which two or three of the lists hold (Father's Day is in June in Denmark)
  const single = ['01-01', '03-21', '03-26', '03-28', '03-29', '05-01', '05-06', '11-14', '11-28', '12-05', '12-19', '12-24', '12-25', '12-26'];
  for (const [lang, cc] of [['sv-SE', 'SE'], ['nb-NO', 'NO'], ['da-DK', 'DK'], ['fi-FI', 'FI'], ['sv-FI', 'FI'], ['en-GB', 'SE'], ['en-GB', 'NO']]) {
    const days = await printed(lang, [cc], 2027, every);
    for (const date of single) assert.equal((days[date] || ['none']).length, 1, `${lang} ${cc} ${date}: ${days[date]}`);
  }
  const swedish = await printed('sv-SE', ['SE'], 2027, every);
  assert.deepEqual([swedish['02-14'], swedish['05-30'], swedish['10-24'], swedish['06-06']], [['Alla hjärtans dag'], ['Mors dag'], ['FN-dagen'], ['Nationaldagen']]);
});

test('a custom has the same names as the country table where both hold it', async () => {
  for (const cc of Customs.COUNTRIES) {
    const table = new Map((await rows(cc, 2024, 2040)).map((r) => [r.date + r.en, r.local]));
    const shared = [...Customs.days(cc, ...span(2024, 2040)), ...Customs.flags(cc, ...span(2024, 2040))].filter((r) => table.has(r.date + r.en));
    assert.ok(shared.length > 50, `${cc} ${shared.length}`);
    for (const r of shared) assert.equal(r.local, table.get(r.date + r.en), `${cc} ${r.date} ${r.en}`);
  }
  const finnish = (await rows('FI', 2027)).filter((r) => r.cat === 'o').map((r) => r.date + r.en);      // the established flag days
  const flags = new Set(Customs.flags('FI', ...span(2027)).map((r) => r.date + r.en));
  assert.deepEqual(finnish.filter((x) => !flags.has(x)), []);
});
