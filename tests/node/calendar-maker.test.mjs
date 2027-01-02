// Covers: calendar-maker/js/core/design.js, calendar-maker/js/core/marks.js, calendar-maker/js/core/presets.js,
// calendar-maker/js/layouts/common.js, calendar-maker/js/layouts/month.js, calendar-maker/js/layouts/year.js,
// calendar-maker/js/layouts/planner.js, calendar-maker/js/layouts/week.js, calendar-maker/js/layouts/build.js
// The calendar designs: what a setting may be, what each day carries, and every layout on every paper.
// Run with: node --test tests/node/calendar-maker.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Marks = require('../../calendar-maker/js/core/marks.js');
const Presets = require('../../calendar-maker/js/core/presets.js');
const Build = require('../../calendar-maker/js/layouts/build.js');

const design = (o) => Design.normalize({ year: 2027, ...o });
const build = (d, days = new Map(), lang = 'en-GB') => Build.pages(d, { lang, days });
const texts = (p) => p.page.ops.filter((o) => o.t === 'text').map((o) => o.s);
const broken = (op) => Object.values(op).some((v) => typeof v === 'number' && !Number.isFinite(v)) || (op.t === 'path' && /NaN|undefined|Infinity/.test(op.d));

test('anything handed to normalize becomes a whole, valid design', () => {
  for (const bad of [null, 5, 'x', [], { layout: 'x', year: 'no', paper: 9, countries: [null, { cc: 'xyz' }], sets: 'all', events: [{}, null] }]) {
    const d = Design.normalize(bad, new Date(2027, 2, 1));
    assert.equal(d.layout, 'month'); assert.equal(d.year, 2027); assert.equal(d.paper, 'A4');
    assert.deepEqual([d.countries, d.sets, d.events], [[], [], []]);
  }
  const d = design({ year: 9999, count: 99, margin: -3, weekStart: '3', countries: [{ cc: 'se' }, { cc: 'SE' }], accent: 'red',
    events: [{ date: '2027-02-30', text: 'no such day' }, { date: '2027-02-28', text: '  ok  ' }] });
  assert.deepEqual([d.year, d.count, d.margin, d.weekStart, d.accent], [2100, 24, 0, 3, '']);
  assert.deepEqual(d.countries, [{ cc: 'SE', region: '' }]);
  assert.deepEqual(d.events.map((e) => [e.date, e.text]), [['2027-02-28', 'ok']]);
  assert.equal(Design.defaults(new Date(2027, 9, 1)).year, 2028);   // from August on, next year's
  assert.deepEqual(Design.normalize(d), d);
});

test('a day joins the same name from two countries, names them when not shared, and repeats yearly dates', () => {
  const items = [{ date: '2027-03-26', en: 'Good Friday', local: 'Långfredagen', kind: 'public', cc: 'SE' },
    { date: '2027-03-26', en: 'Good Friday', local: '', kind: 'public', cc: 'GB' }, { date: '2027-06-06', en: 'National Day', local: 'Sveriges nationaldag', kind: 'public', cc: 'SE' },
    { date: '2027-03-28', en: 'Easter Sunday', sv: 'Påskdagen', kind: 'faith' }, { date: '2027-03-22', en: 'Full moon', kind: 'moon', phase: 2 }];
  const d = design({ countries: [{ cc: 'SE' }, { cc: 'GB' }], events: [{ date: '2000-02-29', text: 'Leap', yearly: true }, { date: '2020-05-05', text: 'Old', yearly: false }] });
  const days = Marks.build(items, d, { lang: 'en-GB', from: '2027-01-01', to: '2028-12-31', countryLang: { SE: 'sv', GB: '' } });
  assert.deepEqual(days.get('2027-03-26').list.map((x) => x.text), ['Good Friday']);
  assert.equal(days.get('2027-03-26').off, true);
  assert.deepEqual(days.get('2027-06-06').list.map((x) => x.text), ['National Day (SE)']);
  assert.equal(days.get('2027-03-22').moon, 2);
  assert.ok(days.has('2028-02-29') && days.has('2027-02-28') && !days.has('2027-03-01'));
  const swedish = Marks.build(items, design({ countries: [{ cc: 'SE' }] }), { lang: 'sv-SE', from: '2027-01-01', to: '2027-12-31', countryLang: { SE: 'sv' } });
  assert.equal(swedish.get('2027-06-06').list[0].text, 'Sveriges nationaldag');
  assert.equal(swedish.get('2027-03-28').list[0].text, 'Påskdagen');
});

test('every look in every layout on small, usual and large paper draws finite shapes', () => {
  for (const look of Presets.LIST) for (const layout of Design.LAYOUTS) for (const paper of ['card', 'A4', 'A1', 'bookmark']) {
    const d = design({ ...look.patch, layout, paper, count: 3, binding: true, hole: true, marks: true, bleed: 3, weekNums: 'iso', notes: true });
    const pages = build(d);
    assert.ok(pages.length >= 1, look.id);
    const bad = pages.flatMap((p) => p.page.ops).filter(broken);
    assert.equal(bad.length, 0, `${look.id} ${layout} ${paper} ${JSON.stringify(bad[0])}`);
  }
});

test('month: a page a month with every date; year: one page; week: every week that has a day of the year', () => {
  const months = build(design({}));
  assert.equal(months.length, 12);
  assert.equal(months[1].label, 'February 2027');
  for (let n = 1; n <= 28; n++) assert.ok(texts(months[1]).includes(String(n)), String(n));
  assert.equal(build(design({ layout: 'year' })).length, 1);
  assert.equal(build(design({ layout: 'year', count: 18 })).length, 2);
  assert.equal(build(design({ layout: 'planner' })).length, 1);
  assert.equal(build(design({ layout: 'linear' })).length, 1);
  assert.equal(build(design({ layout: 'week' })).length, 53);   // 1 January 2027 is a Friday, in week 53 of 2026
  assert.equal(build(design({ start: 8 }))[0].label, 'August 2027');
});

test('a holiday is named in its day, a right-to-left calendar runs the other way, and grey has no colour', () => {
  const days = new Map([['2027-01-06', { off: true, moon: null, list: [{ text: 'Epiphany', kind: 'public', color: '' }] }]]);
  const [january] = build(design({ art: '' }), days);
  assert.ok(texts(january).includes('Epiphany'));
  const x = (page, s) => page.page.ops.find((o) => o.t === 'text' && o.s === s).x;
  const [ltr] = build(design({ art: '', header: 'classic', mini: false }));
  const [rtl] = build(design({ art: '', header: 'classic', mini: false }), new Map(), 'he-IL');
  assert.ok(x(ltr, '1') > 0 && x(rtl, '1') > 0);
  assert.ok(x(ltr, '4') < x(ltr, '9'));
  assert.ok(x(rtl, '4') > x(rtl, '9'));
  const [grey] = build(design({ grey: true }));
  assert.ok(grey.page.ops.every((o) => !o.fill || /^#(..)\1\1$/.test(o.fill)));
});

test('a look sets artwork, colours and fonts together and leaves the year, paper and countries alone', () => {
  for (const look of Presets.LIST) {
    const before = design({ paper: 'A3', countries: [{ cc: 'SE' }] });
    const after = Design.normalize({ ...before, ...look.patch });
    assert.equal(Presets.match(after), look.id);
    assert.deepEqual([after.year, after.paper, after.countries], [2027, 'A3', before.countries]);
  }
});

test('the list calendar puts the date column before the columns or after them', () => {
  const at = (more, lang) => {
    const [page] = build(design({ layout: 'list', art: '', columns: ['Anna', 'Ben'], ...more }), new Map(), lang);
    const x = (s) => page.page.ops.find((o) => o.t === 'text' && o.s === s).x;
    return x('15') < x('Anna') ? 'left' : 'right';
  };
  assert.equal(at({}), 'left');
  assert.equal(at({ dateSide: 'end' }), 'right');
  assert.equal(at({}, 'he-IL'), 'right');
  assert.equal(at({ dateSide: 'end' }, 'he-IL'), 'left');
});

test('a shuffle number redraws the artwork and is kept in the design; none leaves it as it was', () => {
  const drawn = (more) => JSON.stringify(build(design(more))[0].page.ops);
  assert.equal(design({}).seed, 0);
  assert.equal(design({ seed: 42 }).seed, 42);
  assert.equal(drawn({ seed: 0 }), drawn({}));
  assert.notEqual(drawn({ seed: 42 }), drawn({}));
});

test('own words replace month, weekday and holiday names as they are printed', () => {
  const Marks = require('../../calendar-maker/js/core/marks.js');
  const d = design({ art: '', mini: false, renames: 'january = Snow month\nMonday=Workday\nepiphany = Three Kings\nbroken line' });
  const items = [{ date: '2027-01-06', kind: 'public', cc: 'SE', en: 'Epiphany', local: 'Trettondedag jul' }];
  const days = Marks.build(items, d, { lang: 'en', from: '2027-01-01', to: '2027-12-31', countryLang: { SE: 'sv' } });
  const words = texts(build(d, days)[0]).join(' | ');
  assert.match(words, /Snow month/);
  assert.match(words, /Three Kings/);
  assert.match(words.replaceAll(' | ', ''), /workday/i);   // a weekday heading is drawn letter by letter
  assert.doesNotMatch(words, /January|Epiphany/);
  assert.equal(Design.renameMap(d.renames).size, 3);
});

test('the date column, each name column and the picture can be made wider, narrower, bigger or smaller', () => {
  const list = (more) => build(design({ layout: 'list', art: '', columns: ['Anna', 'Ben'], ...more }))[0];
  const x = (page, s) => page.page.ops.find((o) => o.t === 'text' && o.s === s).x;
  assert.ok(x(list({ dateSize: 160 }), 'Anna') > x(list({}), 'Anna'));
  const even = list({}), wide = list({ colSizes: [300, 100] });
  assert.ok(x(wide, 'Ben') > x(even, 'Ben'));
  assert.deepEqual(design({ colSizes: [999, 1], dateSize: 5, picture: 999 }).colSizes, [300, 40]);
  assert.deepEqual([design({ dateSize: 5 }).dateSize, design({ picture: 999 }).picture], [60, 150]);
  const top = (picture) => build(design({ picture }))[0].page.ops.find((o) => o.t === 'text' && o.s === '15').y;
  assert.ok(top(130) > top(70));
});
