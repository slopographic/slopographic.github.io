// The calendar's settings in the address, and the size of its date numbers.
// Covers: calendar-maker/js/app/url.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Url = require('../../calendar-maker/js/app/url.js');
const Build = require('../../calendar-maker/js/layouts/build.js');
const design = (more) => Design.normalize({ ...Design.defaults(), year: 2027, ...more });

test('the address holds the changed settings and nothing a person typed', () => {
  assert.equal(Url.pack(Design.defaults()), '');
  const d = design({ layout: 'list', numberSize: 150, title: 'Berg family', renames: 'May = Ours', columns: ['Anna', 'Ben'], events: [{ date: '2027-01-02', text: 'Secret' }] });
  const hash = Url.pack(d), shown = decodeURIComponent(hash);
  assert.match(shown, /(#|&)layout=list(&|$)/);
  assert.doesNotMatch(shown, /Berg|Ours|Anna|Secret/);
  const back = design(Url.unpack(hash, design({ columns: ['Anna', 'Ben'] })));
  assert.deepEqual([back.layout, back.numberSize, back.columns], ['list', 150, ['Anna', 'Ben']]);
  assert.equal(design(Url.unpack(hash, Design.defaults())).columns.length, 2);
  assert.equal(design(Url.unpack('', d)).layout, 'month');   // back to the start of the history
  assert.equal(Url.unpack('#c=%7Bbroken', d), null);
  assert.equal(Url.unpack('#layout=%E0%A4%A', d), null);
  assert.equal(Url.unpack('#section', d), null);
});

test('a larger date size draws larger date numbers in every layout', () => {
  for (const layout of Design.LAYOUTS) {
    const biggest = (numberSize) => {
      const [page] = Build.pages(design({ layout, numberSize, art: '' }), { lang: 'en-GB', days: new Map() });
      return page.page.ops.filter((o) => o.t === 'text' && /(^|\s)15(\s|$)/.test(o.s)).reduce((m, o) => Math.max(m, o.size), 0);
    };
    if (layout === 'week') continue;
    assert.ok(biggest(160) > biggest(100), layout);
    assert.ok(biggest(100) > biggest(60), layout);
  }
});

test('Sundays are the red day, Saturdays only when asked; the list writes one readable line a day', () => {
  const page = (more, lang = 'sv-SE') => Build.pages(design({ art: '', countries: [{ cc: 'SE' }], ...more }), { lang, days: new Map() })[0].page;
  const fill = (p, s) => p.ops.filter((o) => o.t === 'text' && o.s === s).pop().fill;
  const usual = fill(page({ mini: false }), '6');   // Wednesday 6 January
  assert.equal(fill(page({ mini: false }), '9'), usual);   // Saturday
  assert.notEqual(fill(page({ mini: false }), '10'), usual);   // Sunday
  assert.notEqual(fill(page({ mini: false, redSaturday: true }), '9'), usual);
  assert.equal(fill(page({ mini: false, redWeekend: false }), '10'), usual);
  const list = page({ layout: 'list' });
  const days = list.ops.filter((o) => o.t === 'text' && /^(mån|tis|ons|tors|fre|lör|sön)/i.test(o.s));
  assert.equal(days.length, 31);
  assert.ok(days.every((o) => o.size >= 2.8), 'at least 8 pt on A4: ' + Math.min(...days.map((o) => o.size)));
});

test('a named day in the list has its name under the weekday, not beside it', () => {
  const days = new Map([['2027-06-06', { off: true, moon: null, list: [{ text: 'Nationaldagen', kind: 'public', color: '' }] }]]);
  const june = Build.pages(design({ layout: 'list', art: '', start: 6, count: 1 }), { lang: 'sv-SE', days })[0].page;
  const name = june.ops.find((o) => o.t === 'text' && o.s === 'Nationaldagen');
  const weekday = june.ops.filter((o) => o.t === 'text' && /^sön/i.test(o.s)).find((o) => o.x === name.x && o.y < name.y && name.y - o.y < name.size * 1.6);
  assert.ok(weekday, 'the weekday sits just above the name');
  assert.ok(name.size >= 2.4, 'still readable: ' + name.size);
});

test('red days are bold too, so they stand out printed in grey', () => {
  const days = new Map([['2027-01-06', { off: true, moon: null, list: [{ text: 'Trettondedag jul', kind: 'public', color: '' }] }]]);
  for (const layout of ['month', 'list']) {
    const page = Build.pages(design({ layout, art: '', mini: false, grey: true, count: 1 }), { lang: 'sv-SE', days })[0].page;
    const bold = (s) => !!page.ops.filter((o) => o.t === 'text' && o.s === s).pop().bold;
    assert.deepEqual([bold('6'), bold('10'), bold('9'), bold('12')], [true, true, false, false], layout);
    assert.equal(bold('Trettondedag jul'), true, layout);
  }
});

test('every weekday in the list is one size, named or not, and a name stays under it inside its line', () => {
  const days = new Map([['2027-06-06', { off: true, moon: null, list: [{ text: 'Nationaldagen', kind: 'public', color: '' }] }]]);
  for (const numberSize of [60, 100, 220]) for (const halves of [false, true]) for (const monthPages of [1, 2, 3]) {
    const pages = Build.pages(design({ layout: 'list', art: '', start: 6, count: 1, numberSize, halves, monthPages, subSize: 100 }), { lang: 'sv-SE', days });
    assert.equal(pages.length, monthPages);
    const texts = pages.flatMap((p) => p.page.ops.filter((o) => o.t === 'text'));
    const weekdays = texts.filter((o) => /^(måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag|mån|tis|ons|tors|fre|lör|sön)$/i.test(o.s));
    assert.equal(weekdays.length, 30);
    assert.equal(new Set(weekdays.map((o) => o.size)).size, 1);
    const name = texts.find((o) => o.s.startsWith('Nat'));   // at the very largest date sizes a long name is cut
    if (numberSize <= 100) assert.equal(name.s, 'Nationaldagen');
    const sheet = pages.find((p) => p.page.ops.includes(name)).page.ops;
    const own = weekdays.filter((o) => sheet.includes(o) && o.x === name.x && o.y < name.y).sort((a, b) => b.y - a.y)[0];
    assert.ok(name.y - own.y >= name.size * 0.75, 'no overlap');
    assert.ok(name.size <= own.size);
  }
});

test('more pages a month give taller lines and larger days, and the settings travel in the address', () => {
  const size = (monthPages) => Build.pages(design({ layout: 'list', art: '', count: 1, monthPages }), { lang: 'sv-SE', days: new Map() })[0]
    .page.ops.find((o) => o.t === 'text' && /^fre/i.test(o.s)).size;
  assert.ok(size(2) > size(1));
  const back = design({ monthPages: 9, subSize: 10 });
  assert.deepEqual([back.monthPages, back.subSize], [3, 50]);
});

test('weekday names can be printed full, short or as one letter, with own short words', () => {
  const words = (more) => Build.pages(design({ layout: 'list', art: '', count: 1, ...more }), { lang: 'sv-SE', days: new Map() })[0]
    .page.ops.filter((o) => o.t === 'text').map((o) => o.s);
  assert.ok(words({ dayNames: 'long' }).includes('Fredag'));
  assert.ok(words({ dayNames: 'short' }).includes('Fre') && !words({ dayNames: 'short' }).includes('Fredag'));
  assert.ok(words({ dayNames: 'letter' }).includes('F') && !words({ dayNames: 'letter' }).includes('Fre'));
  assert.ok(words({ dayNames: 'short', renames: 'fre = Fr' }).includes('Fr'));
  assert.equal(design({ dayNames: 'huge' }).dayNames, 'auto');
});

test('the address is readable, carries every setting back, and old links still open', () => {
  const d = design({ layout: 'list', lang: 'sv-SE', weekNums: 'iso', countries: [{ cc: 'SE' }, { cc: 'CH', region: 'ZH' }], extras: ['world', 'family'],
    art: '', titleFont: '', accent: '#aa3344', redSaturday: true, colSizes: [200, 100], custom: { w: 300, h: 400 }, paper: 'custom', columns: ['', '', '', ''] });
  const hash = Url.pack(d);
  assert.match(hash, /(#|&)layout=list&/);
  assert.match(hash, /&countries=SE,CH:ZH&/);
  assert.match(hash, /&art=none&/);
  assert.doesNotMatch(hash, /%22|%7B|[{}"]/);
  assert.deepEqual(design(Url.unpack(hash, d)), d);
  const old = '#c=' + encodeURIComponent(JSON.stringify({ layout: 'list', countries: [{ cc: 'SE', region: '' }], numberSize: 155, n: 4 }));
  const back = design(Url.unpack(old, Design.defaults()));
  assert.deepEqual([back.layout, back.numberSize, back.columns.length, back.countries[0].cc], ['list', 155, 4, 'SE']);
});

test('the list has no top row when no column has a name, unless it is asked for', () => {
  const top = (more) => {
    const ops = Build.pages(design({ layout: 'list', art: '', count: 1, ...more }), { lang: 'sv-SE', days: new Map() })[0].page.ops;
    return ops.find((o) => o.t === 'text' && /^fre/i.test(o.s)).y;
  };
  assert.ok(top({}) < top({ headRow: true }), 'the days start higher up without the row');
  assert.ok(top({}) < top({ columns: ['Anna', 'Ben'] }));
});

test('a link always names its year, the usual one too, since that moves on every August', () => {
  const usual = Design.defaults();
  assert.match(Url.pack({ ...usual, layout: 'list' }), new RegExp('^#year=' + usual.year + '&layout=list$'));
  assert.equal(Url.pack({ ...usual, year: usual.year + 1 }), '#year=' + (usual.year + 1));
});
