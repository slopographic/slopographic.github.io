// Covers: shared/holidays/holidays.js, shared/holidays/religious.js, shared/holidays/calendars.js, shared/holidays/astro.js,
// shared/holidays/days.js, shared/calendar/grid.js
// Holiday dates pinned against published lists (GOV.UK bank holidays, Japan's Cabinet Office, Hebcal, the Hong Kong
// Observatory's lunar dates), and the calendar arithmetic under them. Run with: node --test tests/node/holidays.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const D = require('../../shared/calendar/grid.js');
const A = require('../../shared/holidays/astro.js');
const C = require('../../shared/holidays/calendars.js');
const F = require('../../shared/holidays/religious.js');
const Days = require('../../shared/holidays/days.js');
const H = require('../../shared/holidays/holidays.js');
const root = new URL('../../vendor/holidays/', import.meta.url);
H.loader = (path) => { new Function('self', readFileSync(new URL(path, root), 'utf8'))(globalThis); };

const dates = (rows) => [...new Set(rows.map((r) => r.date.slice(5)))].sort();
const publicDays = async (cc, region, year) => { await H.load(cc); return H.rows(cc, region, `${year}-01-01`, `${year}-12-31`).filter((r) => r.cat === 'p'); };
const on = (set, year, name, packs) => F.items(set, `${year}-01-01`, `${year}-12-31`, packs).filter((r) => r.en === name).map((r) => r.date);

test('dates, weeks and month grids', () => {
  assert.equal(D.add('2028-02-28', 1), '2028-02-29');
  assert.equal(D.weekday('2027-01-01'), 5);
  assert.deepEqual(D.isoWeek('2027-01-01'), { year: 2026, week: 53 });
  assert.deepEqual(D.isoWeek('2027-12-31'), { year: 2027, week: 52 });
  assert.equal(D.usWeek('2027-01-01'), 1);
  assert.deepEqual(D.months(2027, 8, 12).map((m) => `${m.y}-${m.m}`).slice(0, 7), ['2027-8', '2027-9', '2027-10', '2027-11', '2027-12', '2028-1', '2028-2']);
  const grid = D.monthGrid(2027, 2, 1);
  assert.equal(grid.length, 4);                       // February 2027 starts on a Monday and has 28 days
  assert.equal(D.monthGrid(2027, 2, 1, 6).length, 6);
  assert.equal(grid[0][0].key, '2027-02-01');
  assert.deepEqual(D.weekRules('US'), { first: 0, weekend: [6, 0] });
  assert.equal(D.weekRules('SE').first, 1);
  assert.ok(D.weekRules('IL').weekend.includes(5));
});

test('Easter, the Orthodox Pascha, the seasons and the moon', () => {
  assert.deepEqual([2024, 2025, 2026, 2027, 2038].map(A.easter), ['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25']);
  assert.deepEqual([2024, 2026, 2027].map(A.orthodoxEaster), ['2024-05-05', '2026-04-12', '2027-05-02']);
  assert.deepEqual(A.seasons(2027).map((s) => A.dateIn(s.time, 'UTC')), ['2027-03-20', '2027-06-21', '2027-09-23', '2027-12-22']);
  const january = A.moonPhases(Date.UTC(2027, 0, 1), Date.UTC(2027, 1, 7)).map((p) => `${p.phase} ${A.dateIn(p.time, 'UTC')}`);
  assert.deepEqual(january, ['0 2027-01-07', '1 2027-01-15', '2 2027-01-22', '3 2027-01-29', '0 2027-02-06']);
  // the new moon of 6 February 2027 falls four minutes before midnight in China
  const moon = A.moonPhases(Date.UTC(2027, 1, 5), Date.UTC(2027, 1, 8)).find((p) => p.phase === 0);
  assert.ok(Math.abs(moon.time - Date.UTC(2027, 1, 6, 15, 56)) < 120000);
});

test('Chinese New Year 2024 to 2040, including 2027 where the built-in calendar is a day late', () => {
  const found = [];
  for (let y = 2024; y <= 2040; y++) found.push(C.find('chinese', `${y}-01-15`, `${y}-02-28`, (p) => p.m === 1 && p.d === 1 && !p.leap)[0]);
  assert.deepEqual(found.map((k) => k.slice(5)), ['02-10', '01-29', '02-17', '02-06', '01-26', '02-13', '02-03', '01-23', '02-11', '01-31', '02-19', '02-08', '01-28', '02-15', '02-04', '01-24', '02-12']);
  assert.equal(C.label('chinese', '2027-02-05', 'en'), '29');
  assert.equal(C.label('chinese', '2027-02-06', 'en'), '1/1');
});

test('Jewish holidays of 2027 as Hebcal lists them', () => {
  for (const [name, date] of [['Purim', '2027-03-23'], ['Passover', '2027-04-22'], ['Yom HaShoah', '2027-05-04'], ["Yom Ha'atzmaut", '2027-05-12'],
    ['Shavuot', '2027-06-11'], ["Tisha B'Av", '2027-08-12'], ['Rosh Hashanah', '2027-10-02'], ['Yom Kippur', '2027-10-11'], ['Sukkot', '2027-10-16'],
    ['Simchat Torah', '2027-10-24'], ['Hanukkah begins', '2027-12-25']]) assert.deepEqual(on('jewish', 2027, name), [date], name);
});

test('Islamic dates are marked approximate; Christian, Orthodox, Persian and Chinese sets give their days', () => {
  assert.deepEqual(on('islamic', 2027, 'Eid al-Fitr'), ['2027-03-09']);
  assert.ok(F.items('islamic', '2027-01-01', '2027-12-31').every((r) => r.approx));
  assert.deepEqual(on('christian', 2027, 'Ascension Day'), ['2027-05-06']);
  assert.deepEqual(on('christian', 2027, 'Advent 1'), ['2027-11-28']);
  assert.deepEqual(on('orthodox', 2027, 'Pascha'), ['2027-05-02']);
  assert.deepEqual(on('persian', 2027, 'Nowruz'), ['2027-03-21']);
  assert.deepEqual(on('persian', 2027, 'Chaharshanbe Suri'), ['2027-03-16']);   // a Tuesday evening
  assert.deepEqual(on('chinese', 2027, 'Mid-Autumn Festival'), ['2027-09-15']);
  assert.deepEqual(on('chinese', 2027, 'Qingming Festival'), ['2027-04-05']);
});

test('Hindu, Buddhist and Sikh days come from the country tables', async () => {
  await Promise.all([H.load('IN'), H.load('TH')]);
  const packs = { IN: H.rows('IN', '', '2027-01-01', '2027-12-31'), TH: H.rows('TH', '', '2027-01-01', '2027-12-31') };
  assert.deepEqual(on('hindu', 2027, 'Diwali', packs), ['2027-10-29']);
  assert.deepEqual(on('buddhist', 2027, 'Vesak', packs), ['2027-05-20']);
  assert.deepEqual(on('sikh', 2027, 'Vaisakhi', packs), ['2027-04-14']);
});

test('England and Wales 2027 holds every date on GOV.UK; Japan 2026 and 2027 match the Cabinet Office list exactly', async () => {
  const england = dates(await publicDays('GB', 'ENG', 2027));
  for (const d of ['01-01', '03-26', '03-29', '05-03', '05-31', '08-30', '12-27', '12-28']) assert.ok(england.includes(d), d);
  const japan = { 2026: '01-01 01-12 02-11 02-23 03-20 04-29 05-03 05-04 05-05 05-06 07-20 08-11 09-21 09-22 09-23 10-12 11-03 11-23',
    2027: '01-01 01-11 02-11 02-23 03-21 03-22 04-29 05-03 05-04 05-05 07-19 08-11 09-20 09-23 10-11 11-03 11-23' };
  for (const [y, list] of Object.entries(japan)) assert.equal(dates(await publicDays('JP', '', +y)).join(' '), list, y);
});

test('a country whose holidays are worked this year still has them, not as days off', async () => {
  const rows = await H.collect({ from: '2027-01-01', to: '2027-12-31', countries: [{ cc: 'UA' }] });
  assert.ok(rows.length >= 8 && rows.every((r) => r.kind === 'observance'));
  assert.ok(rows.some((r) => r.date === '2027-08-24' && r.en === 'Independence Day'));
});

test('2027 as the governments of France and Hong Kong list it (calendrier.api.gouv.fr, 1823.gov.hk)', async () => {
  assert.equal(dates(await publicDays('FR', '', 2027)).join(' '), '01-01 03-29 05-01 05-06 05-08 05-17 07-14 08-15 11-01 11-11 12-25');
  assert.equal(dates(await publicDays('HK', '', 2027)).join(' '), '01-01 02-06 02-08 02-09 03-26 03-27 03-29 04-05 05-01 05-13 06-09 07-01 09-16 10-01 10-08 12-25 12-27');
});

test('a country with no region chosen still has its federal or everywhere-kept days', async () => {
  const canada = dates(await publicDays('CA', '', 2027)), australia = dates(await publicDays('AU', '', 2027));
  for (const d of ['05-24', '09-30', '10-11']) assert.ok(canada.includes(d), d);       // Victoria Day, Truth and Reconciliation, Thanksgiving
  for (const d of ['12-27', '12-28']) assert.ok(australia.includes(d), d);             // every state's substitute days
});

test('a region adds its own days and drops the ones it does not keep', async () => {
  const national = dates(await publicDays('DE', '', 2027)), bavaria = dates(await publicDays('DE', 'BY', 2027));
  assert.equal(national.length, 9);
  assert.ok(bavaria.includes('01-06') && !national.includes('01-06'));
  assert.ok(national.every((d) => bavaria.includes(d)));
});

test("Mother's and Father's Day follow the country; international days are fixed", () => {
  const day = (region, name) => Days.family(region, '2027-01-01', '2027-12-31').find((r) => r.en === name).date;
  assert.equal(day('US', "Mother's Day"), '2027-05-09');
  assert.equal(day('SE', "Mother's Day"), '2027-05-30');
  assert.equal(day('GB', "Mother's Day"), '2027-03-07');
  assert.equal(day('SE', "Father's Day"), '2027-11-14');
  assert.ok(Days.world('2027-01-01', '2027-12-31').some((r) => r.date === '2027-04-22' && r.en === 'Earth Day'));
});

test('collect: countries, observances only when asked, faiths, moon and seasons in one sorted list', async () => {
  const q = { from: '2027-01-01', to: '2027-12-31', countries: [{ cc: 'SE' }, { cc: 'US', region: 'CA' }], zone: 'Europe/Stockholm' };
  const plain = await H.collect(q), all = await H.collect({ ...q, observances: true, sets: ['jewish'], extras: ['moon', 'seasons', 'family', 'world'] });
  assert.ok(plain.every((x) => x.kind === 'public'));
  assert.ok(all.length > plain.length + 80);
  for (const kind of ['public', 'observance', 'faith', 'day', 'moon', 'season']) assert.ok(all.some((x) => x.kind === kind), kind);
  assert.deepEqual(all.map((x) => x.date), all.map((x) => x.date).slice().sort());
  assert.ok(all.every((x) => x.date >= q.from && x.date <= q.to && x.en));
});

test('every country table loads, and every entry in it can be read', async () => {
  const index = await H.index();
  const codes = Object.keys(index.countries);
  assert.equal(codes.length, readdirSync(new URL('data/', root)).length);
  assert.ok(codes.length >= 240);
  for (const cc of codes) {
    assert.ok(await H.load(cc), cc);
    const pack = globalThis.holidayPacks[cc];
    for (const packed of Object.values(pack.d)) for (const token of packed.split(' ')) assert.match(token, /^(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[pfbow]\d+~?$/, cc);
  }
});
