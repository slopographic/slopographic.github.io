// Covers: shared/holidays/holidays.js, shared/holidays/religious.js
// The country tables (vendor/holidays, written by tools/holidays/generate.py with the corrections of fixes.py) against
// official lists, each named beside its dates; whole-country lists; real dates of moved holidays; names of days and
// regions. Run with: node --test tests/node/holidays-official.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, F, H, off, printed, rows, span } from './holidays-env.mjs';

const sorted = (s) => s.split(' ').sort().join(' ');
const names = async (where, year, mmdd) => (await rows(where, year)).filter((r) => r.date === `${year}-${mmdd}`).map((r) => r.en);

test('Spain 2027, every region, as the gazette lists it (BOE-A-2026-21254)', async () => {
  const all = '0101 0106 0326 0501 1012 1101 1206 1208 1225';
  const own = { AN: '0301 0325 0816', AR: '0325 0423 0816', AS: '0325 0816 0908', IB: '0301 0325 0329', CN: '0325 0816', CB: '0325 0728 0915', CM: '0325 0527 0531',
    CL: '0325 0423 0816', CT: '0329 0624 0911', EX: '0325 0908 1011', GA: '0319 0325 0517', MD: '0319 0325 0816', MC: '0319 0325 0609', NC: '0319 0325 0329', PV: '0325 0329 1007',
    RI: '0325 0329 0609', VC: '0319 0329 1009', CE: '0325 0517 0805', ML: '0310 0325 0517' };
  // days that are local by law but hold in the whole region: Navarra (BON, 28 May 2026), Ceuta (BOCCE, 3 November 2026), Melilla
  const local = { NC: '1203', CE: '0310 0902', ML: '0908 0917' };
  for (const [region, days] of Object.entries(own)) assert.equal(await off('ES:' + region, 2027), sorted(`${all} ${days} ${local[region] || ''}`.trim()), region);
});

test('Western Australia from 2028, after the Public and Bank Holiday Amendment Act 2026 (wa.gov.au)', async () => {
  assert.equal(await off('AU:WA', 2027), '0101 0126 0301 0326 0328 0329 0425 0426 0607 0927 1225 1226 1227 1228');
  assert.equal(await off('AU:WA', 2028), '0101 0103 0126 0313 0414 0415 0416 0417 0425 0612 0925 1113 1225 1226');
  assert.equal(await off('AU:WA', 2029), '0101 0126 0319 0330 0331 0401 0402 0425 0611 0924 1112 1225 1226');
  const show = (await rows('AU:WA', 2028)).filter((r) => r.date === '2028-09-25');
  assert.deepEqual(show.map((r) => [r.en, r.est]), [['Show Day', true]]);   // still to be proclaimed
  assert.deepEqual(await names('AU:NSW', 2028, '06-12'), ["King's Birthday"]);
});

test('Hong Kong 2026: each day once, as gov.hk names it, and the Sunday festivals on their Sundays', async () => {
  assert.equal(await off('HK', 2026), '0101 0217 0218 0219 0403 0404 0406 0407 0501 0525 0619 0701 0926 1001 1019 1225 1226');
  const at = async (d) => names('HK', 2026, d);
  assert.deepEqual([await at('04-05'), await at('04-06'), await at('04-07'), await at('05-25'), await at('10-19')],
    [['Ching Ming Festival'], ['The day following Ching Ming Festival'], ['The day following Easter Monday'], ['The day following the Birthday of the Buddha'], ['The day following Chung Yeung Festival']]);
  assert.deepEqual(await names('HK', 2030, '02-03'), ["Lunar New Year's Day"]);                          // a Sunday too
});

test('the Netherlands keeps 5 May by name each year and as a day off every fifth; Bavaria has 15 August off', async () => {
  const may5 = async (y) => (await rows('NL', y)).filter((r) => r.date === `${y}-05-05`).map((r) => r.cat).join('');
  assert.deepEqual([await may5(2027), await may5(2028), await may5(2030)], ['w', 'w', 'p']);
  assert.deepEqual((await printed('nl-NL', ['NL'], 2027))['05-05'], ['Bevrijdingsdag']);
  assert.ok((await off('DE:BY', 2027)).includes('0815') && !(await off('DE:BE', 2027)).includes('0815') && !(await off('DE', 2027)).includes('0815'));
});

test('India 2027: Makar Sankranti on 14 January (Department of Personnel and Training, annexure II), in the Hindu set too', async () => {
  const india = await rows('IN', 2027), on = (en) => india.filter((r) => r.en === en).map((r) => r.date.slice(5));
  assert.deepEqual([on('Makar Sankranti'), on('Magh Bihu'), on('Pongal')], [['01-14'], ['01-14'], ['01-15']]);
  assert.ok(F.items('hindu', ...span(2027), { IN: india }).some((r) => r.en === 'Makar Sankranti' && r.date === '2027-01-14'));
});

test('California: Farmworkers Day, on 10 April from 2027 (AB 2156 and SB 1394 of 2026)', async () => {
  assert.deepEqual([await names('US:CA', 2026, '03-31'), await names('US:CA', 2027, '03-31'), await names('US:CA', 2027, '04-10')], [['Farmworkers Day'], [], ['Farmworkers Day']]);
  assert.deepEqual(await names('US:CA', 2025, '03-31'), ['Cesar Chavez Day']);
  assert.deepEqual(await names('US:TX', 2027, '01-19'), ['Confederate Heroes Day']);                     // Government Code 662.003
});

test('the whole United Kingdom keeps what three of its four nations keep; the nations stay as GOV.UK lists them', async () => {
  const uk = '0101 0326 0329 0503 0531 0830 1225 1226 1227 1228', nations = { ENG: uk, WLS: uk,
    SCT: '0101 0102 0104 0326 0503 0531 0802 1130 1225 1226 1227 1228', NIR: '0101 0317 0326 0329 0503 0531 0712 0830 1225 1226 1227 1228' };
  assert.equal(await off('GB', 2027), uk);
  for (const [nation, days] of Object.entries(nations)) assert.equal(await off('GB:' + nation, 2027), days, nation);
  assert.ok((await off('GB', 2026)).includes('0406') && (await off('GB', 2026)).includes('0831') && !(await off('GB', 2026)).includes('0615'));
  assert.deepEqual([await names('GB', 2027, '05-03'), await names('GB', 2027, '08-30'), await names('GB', 2027, '12-27')],
    [['Early May bank holiday'], ['Summer bank holiday'], ['Christmas Day (substitute day)']]);
});

test('the whole of Switzerland keeps what most cantons keep, the same days every year', async () => {
  assert.equal(await off('CH', 2027), '0101 0326 0329 0506 0517 0801 1225 1226');
  for (let y = 2024; y <= 2040; y++) assert.equal((await off('CH', y)).split(' ').length, 8, String(y));
  assert.ok(!(await off('CH:VS', 2027)).includes('0326') && (await off('CH:ZH', 2027)).includes('0501'));
});

test('a country whose whole list is a real national list keeps it as it was', async () => {
  assert.equal(await off('DE', 2027), '0101 0326 0329 0501 0506 0517 1003 1225 1226');                    // not Reformation Day, kept by nine states
  assert.equal(await off('ES', 2027), '0101 0106 0326 0501 1012 1101 1206 1208 1225');                    // not Maundy Thursday
  assert.ok(!(await off('AU', 2027)).includes('0614'));                                                   // not the King's Birthday, kept on three dates
});

test('a holiday whose day off moves keeps its name on its own date, and the weekday says it stands in', async () => {
  for (const region of ['QLD', 'ACT', 'NT']) assert.deepEqual([await names('AU:' + region, 2027, '04-25'), await names('AU:' + region, 2027, '04-26')], [['Anzac Day'], ['Anzac Day (observed)']], region);
  assert.deepEqual([await names('AU:TAS', 2026, '12-26'), await names('AU:TAS', 2026, '12-28'), await names('AU:TAS', 2028, '01-01')], [['Boxing Day'], ['Boxing Day (observed)'], ["New Year's Day"]]);
  assert.deepEqual([await names('ES', 2026, '11-01'), await names('ES', 2026, '12-06'), await names('ES', 2027, '08-15')], [["All Saints' Day"], ['Constitution Day'], ['Assumption Day']]);
  assert.deepEqual([await names('ES:MD', 2027, '05-02'), await names('JE', 2027, '05-09')], [['Madrid Day'], ['Liberation Day']]);
  assert.ok(!(await off('AU:QLD', 2027)).includes('0425') && !(await off('ES', 2027)).includes('0815'));  // named, not a day off
  assert.deepEqual(await names('NL', 2025, '04-27'), []);                                                 // King's Day itself moves, to the Saturday before
});

test('in every country and region, a moved day off has its real day, and no day off is listed twice', async () => {
  const index = await H.index(), strict = ['AU', 'GB', 'NZ', 'CA', 'US', 'IE', 'IM', 'ZA', 'SG'];
  for (const [cc, c] of Object.entries(index.countries)) {
    for (const region of ['', ...Object.keys(c.s || {})]) {
      const list = (await rows(`${cc}:${region}`, 2024, 2040)).filter((r) => 'pfw'.includes(r.cat)), have = new Set(list.map((r) => r.date + r.en));
      assert.equal(have.size, list.length, `${cc} ${region}`);
      if (!strict.includes(cc)) continue;
      for (const r of list.filter((x) => / \((observed|substitute day)\)$/.test(x.en))) {
        const plain = r.en.replace(/ \((observed|substitute day)\)$/, '');
        assert.ok([-4, -3, -2, -1, 1, 2, 3].some((n) => have.has(D.add(r.date, n) + plain)), `${cc} ${region} ${r.date} ${r.en}`);
      }
    }
  }
});

test('English names are the country’s own, and the Hindu and Sikh sets still find theirs', async () => {
  const has = async (where, year, en) => assert.ok((await rows(where, year)).some((r) => r.en === en), `${where} ${en}`);
  for (const where of ['AU:NSW', 'NZ', 'CA', 'HK', 'SG', 'PK']) await has(where, 2027, 'Labour Day');
  for (const [where, list] of Object.entries({ HK: ['Ching Ming Festival', 'Tuen Ng Festival', 'Chung Yeung Festival'], SG: ['Deepavali', 'Hari Raya Puasa'], IN: ['Id-ul-Zuha (Bakrid)', "Mahatma Gandhi's Birthday", 'Christmas Day'], NZ: ['Anzac Day'], US: ['Labor Day'] })) {
    for (const en of list) await has(where, 2027, en);
  }
  const packs = { IN: await rows('IN', 2027) }, count = (id) => new Set(F.items(id, ...span(2027), packs).map((r) => r.en)).size;
  assert.deepEqual([count('hindu'), count('sikh')], [15, 4]);
  const both = await printed('en-IN', ['IN'], 2027, { observances: true, sets: ['hindu', 'sikh'] });
  assert.deepEqual([both['10-29'], both['11-14'], both['08-25']], [['Diwali (Deepavali)'], ["Guru Nanak's Birthday"], ['Janmashtami (Vaishnava)']]);
});

test('region names are the ones people use, and school zones are no regions', async () => {
  const { countries: c } = await H.index();
  assert.deepEqual([c.NO.s[50], c.NO.s[55], c.NO.s[56], c.IN.s.TS], ['Trøndelag', 'Troms', 'Finnmark', 'Telangana']);
  assert.deepEqual([971, 972, 973, 974, 976].map((n) => c.FR.s[n]), ['Guadeloupe', 'Martinique', 'Guyane', 'La Réunion', 'Mayotte']);
  assert.deepEqual(Object.values(c).flatMap((x) => Object.values(x.s || {})).filter((x) => /^Zone |^[A-Z]{2,3}$/.test(x)), []);
  assert.equal(c.NL.s, undefined);
});

test('the index knows the years a table is complete for, and covers() asks it', async () => {
  await H.index();
  assert.deepEqual(['SE', 'IN', 'NP', 'LK', 'FJ', 'IO'].map(H.years), [[2024, 2040], [2024, 2035], [2024, 2032], [2024, 2027], [2024, 2035], null]);
  const year = (cc, y) => H.covers(cc, ...span(y));
  assert.deepEqual([year('SE', 2027), year('SE', 2040), year('SE', 2041), year('SE', 2023)], [true, true, false, false]);
  assert.deepEqual([year('LK', 2027), year('LK', 2029), year('IN', 2035), year('IN', 2036), year('IO', 2027), year('XX', 2027)], [true, false, true, false, false, false]);
  assert.equal(H.covers('LK', '2027-08-01', '2028-07-31'), false);                                       // half a calendar is not covered
  assert.deepEqual(F.SETS.filter((s) => s.packs && !s.packs.every((cc) => year(cc, 2036))).map((s) => s.id), ['hindu', 'sikh']);
});
