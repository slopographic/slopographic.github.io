// Covers: shared/holidays/days.js, shared/holidays/holidays.js, shared/calendar/grid.js
// What depends on the place: the days the clocks change in a region, and the day a week starts on where nobody chose a
// country. Run with: node --test tests/node/holidays-places.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, Days, H, span } from './holidays-env.mjs';

const clocks = (place, year) => { const [cc, region] = place.split(':'); return Days.clocks(cc, ...span(year), region).map((r) => r.date.slice(5)).join(' '); };

test('clocks change only in the regions that change them', () => {
  for (const place of ['AU:QLD', 'AU:WA', 'AU:NT', 'AU:Brisbane', 'US:AZ', 'US:HI', 'US:PR', 'US:GU', 'CA:SK', 'CA:YT', 'FR:971', 'FR:974', 'FR:NC', 'CL:MA']) assert.equal(clocks(place, 2027), '', place);
  assert.deepEqual(['AU:NSW', 'AU:SA', 'AU:TAS', 'AU'].map((p) => clocks(p, 2027)), Array(4).fill('04-04 10-03'));
  assert.deepEqual(['US:CA', 'US', 'CA:ON', 'CA', 'FR:PM'].map((p) => clocks(p, 2027)), Array(5).fill('03-14 11-07'));
  assert.deepEqual(['FR:57', 'DE:BY', 'NO:21', 'ES:CN'].map((p) => clocks(p, 2027)), Array(4).fill('03-28 10-31'));
});

test('western Canada and Cuba as the time zone database has them since 2026, whatever this runtime knows', () => {
  for (const region of ['BC', 'AB', 'MB', 'NT']) assert.deepEqual([clocks('CA:' + region, 2026), clocks('CA:' + region, 2027)], ['03-08', ''], region);
  assert.deepEqual([clocks('CU', 2026), clocks('CU', 2027), clocks('CU', 2028)], ['03-08', '11-07', '03-12 11-05']);
});

test('collect hands the region on', async () => {
  const [from, to] = span(2027), at = async (region) => (await H.collect({ from, to, countries: [{ cc: 'AU', region }], extras: ['clocks'], zone: 'UTC' })).filter((x) => x.set === 'clocks').length;
  assert.deepEqual([await at('QLD'), await at('VIC'), await at('')], [0, 2, 2]);
});

test('the week of a place, of a language that points to one, and of nowhere', () => {
  assert.deepEqual(['SE', 'GB', 'US', 'JP'].map((r) => D.weekRules(r).first), [1, 1, 0, 0]);
  assert.deepEqual(['sv', 'de', 'fr', 'nb', 'pt-PT', 'en-GB', 'en-US', 'ja'].map((l) => D.weekRules('', l).first), [1, 1, 1, 1, 0, 1, 0, 0]);
  assert.equal(D.weekRules('US', 'sv').first, 0);                       // a country goes before the language
  for (const nowhere of [[], [''], ['', ''], [undefined, 'not a language'], ['', 'zzz']]) assert.deepEqual(D.weekRules(...nowhere), { first: 1, weekend: [6, 0] }, JSON.stringify(nowhere));
  assert.deepEqual(['sv', 'sv-FI', 'he', 'zh-Hant', ''].map(D.regionOf), ['SE', 'FI', 'IL', 'TW', '']);
});
