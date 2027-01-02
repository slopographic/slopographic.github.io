// The country tables and the marks for the holiday tests, read from the working tree.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
export const D = require('../../shared/calendar/grid.js');
export const Customs = require('../../shared/holidays/customs.js');
export const Days = require('../../shared/holidays/days.js');
export const F = require('../../shared/holidays/religious.js');
export const H = require('../../shared/holidays/holidays.js');
export const Design = require('../../calendar-maker/js/core/design.js');
export const Marks = require('../../calendar-maker/js/core/marks.js');
const root = new URL('../../vendor/holidays/', import.meta.url);
H.loader = (path) => { new Function('self', readFileSync(new URL(path, root), 'utf8'))(globalThis); };

export const span = (from, to = from) => [`${from}-01-01`, `${to}-12-31`];
/** A country's rows; where: 'GB' or 'GB:SCT'. */
export async function rows(where, from, to) {
  const [cc, region = ''] = where.split(':');
  await H.load(cc);
  return H.rows(cc, region, ...span(from, to));
}
/** The dates of its days off in a year, "0101 0326 …". */
export const off = async (where, year) => [...new Set((await rows(where, year)).filter((r) => r.cat === 'p' || r.cat === 'f').map((r) => r.date.slice(5).replace('-', '')))].join(' ');
/** What a calendar prints: { '03-26': ['Long Friday', …] }, in a language, with these countries and settings. */
export async function printed(lang, places, year, { observances = false, sets = [], extras = [], names = 'auto' } = {}) {
  const countries = places.map((p) => ({ cc: p.split(':')[0], region: p.split(':')[1] || '' }));
  const [from, to] = span(year), meta = await H.index();
  const items = await H.collect({ from, to, countries, observances, sets, extras, zone: 'UTC' });
  const countryLang = Object.fromEntries(countries.map((c) => [c.cc, meta.countries[c.cc].l]));
  const days = Marks.build(items, Design.normalize({ year, countries, names }), { lang, from, to, countryLang });
  return Object.fromEntries([...days].sort().map(([date, day]) => [date.slice(5), day.list.map((x) => x.text)]));
}
