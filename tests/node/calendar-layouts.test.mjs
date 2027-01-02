// Covers: calendar-maker/js/layouts/common.js, calendar-maker/js/layouts/year.js, calendar-maker/js/layouts/planner.js,
// calendar-maker/js/layouts/week.js, calendar-maker/js/layouts/month.js, calendar-maker/js/layouts/list.js, calendar-maker/js/core/design.js
// What a printed page must always say: its year, whole dates, the same week number everywhere, words in the right form.
// Run with: node --test tests/node/calendar-layouts.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Build = require('../../calendar-maker/js/layouts/build.js');

const design = (more) => Design.normalize({ year: 2027, art: '', ...more });
const pages = (more, lang = 'en-GB', days = new Map(), env = {}) => Build.pages(design(more), { lang, days, ...env });
const texts = (p) => p.page.ops.filter((o) => o.t === 'text');
const words = (p) => texts(p).map((o) => o.s);

test('year, planner and wall planner pages say their year beside a title, however long', () => {
  for (const layout of ['year', 'planner', 'linear']) for (const paper of ['A4', 'A6']) {
    for (const title of ['The Smiths', 'The Smiths and the Joneses of Little Puddleton on the Marsh, their family year']) {
      const both = pages({ layout, paper, title, count: 24, perPage: 12 });
      assert.equal(both.length, 2);
      both.forEach((p, i) => assert.ok(words(p).some((s) => /^The Smiths/.test(s) && s.endsWith(String(2027 + i))), `${layout} ${paper}: ${words(p)[0]}`));
      assert.ok(both[1].label.includes('2028'));
    }
    assert.ok(words(pages({ layout, paper, title: 'Our 2027' })[0]).includes('Our 2027'), 'not twice');
    assert.ok(words(pages({ layout, paper })[0]).includes('2027'));
  }
});

test('a week page heads each day with its whole weekday and date, on any paper, in any language, at any size', () => {
  const second = (k) => 'Second ' + k.slice(5);
  for (const lang of ['en-GB', 'fi-FI', 'pt-BR', 'de-DE', 'ja-JP']) for (const orient of ['portrait', 'landscape']) for (const paper of ['A4', 'A6']) {
    for (const more of [{}, { text: 'l' }, { numberSize: 220 }]) {
      const list = pages({ layout: 'week', start: 9, count: 1, orient, paper, ...more }, lang, new Map(), { second });
      const date = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date('2027-09-15T12:00:00Z'));
      const on = list.flatMap(texts).filter((o) => o.s.endsWith(' ' + date));
      assert.ok(on.length >= 1, `${lang} ${orient} ${paper} ${JSON.stringify(more)}`);
      assert.ok(list.flatMap(words).every((s) => !s.includes('…')));
      assert.ok(on[0].size >= 1.4, 'readable: ' + on[0].size);
      assert.equal(new Set(list.flatMap(texts).filter((o) => o.bold && o.s.includes(' ')).map((o) => o.size)).size, 1, 'one size in every box');
    }
  }
});

test('the week of 1 January is US week 1 on month and week pages, whatever day weeks start on; no number when they are off', () => {
  for (const year of [2026, 2027, 2028, 2029, 2033]) for (const weekStart of [0, 1, 6]) {
    const [week] = pages({ year, layout: 'week', weekStart, weekNums: 'us', count: 1 });
    const jan = new Date(Date.UTC(year, 0, 1)).getUTCDay(), column = (jan - weekStart + 7) % 7;
    // the week shown belongs to the US week that holds its middle day: with 1 January late in it, still the old year's
    const mid = new Date(Date.UTC(year, 0, 1 - column + 3)), sunday = new Date(Date.UTC(year, 0, 1 - jan));
    if (mid < sunday) continue;
    const number = mid - sunday < 7 * 864e5 ? 1 : 2;
    assert.ok(words(week).includes('#' + number), `${year} from ${weekStart}: ${words(week).filter((s) => s[0] === '#')}`);
    const [month] = pages({ year, weekStart, weekNums: 'us', count: 1, mini: false, adjacent: false });
    const numbers = texts(month).filter((o) => /^\d+$/.test(o.s)), left = Math.min(...numbers.map((o) => o.x));
    assert.deepEqual(numbers.filter((o) => o.x === left).slice(0, 3).map((o) => +o.s), [number, number + 1, number + 2], `${year} from ${weekStart}`);
  }
  const off = pages({ layout: 'week', count: 1 });
  assert.ok(off.every((p) => words(p).every((s) => !s.includes('#')) && !p.label.includes('#')));
  assert.ok(words(pages({ layout: 'week', count: 1, weekNums: 'iso' })[0]).includes('#53'));
});

test('looking at the weeks does not cut a two-year calendar down to one', () => {
  const week = design({ layout: 'week', count: 24 });
  assert.equal(Build.pages(week, { lang: 'en-GB', days: new Map() }).length, 53);
  assert.equal(Design.normalize({ ...week, layout: 'month' }).count, 24);
  assert.ok(Build.range(week).to < '2028-03-01');
});

test('text size and the size of the dates change the names in the month and planner too, and Large is never smaller', () => {
  const days = new Map([['2027-01-06', { off: true, moon: null, list: [{ text: 'Easter', kind: 'public', color: '' }] }]]);
  for (const layout of ['month', 'planner']) for (const paper of ['A4', 'A3', 'slim']) {
    const size = (more) => { const all = texts(pages({ layout, paper, mini: false, adjacent: false, ...more }, 'en-GB', days)[0]); return ['6', 'Easter'].map((s) => all.find((o) => o.s === s).size); };
    const [s, m, l] = ['s', 'm', 'l'].map((text) => size({ text })), [small, big] = [60, 160].map((numberSize) => size({ numberSize }));
    for (const i of [0, 1]) {
      assert.ok(s[i] < m[i] && m[i] < l[i], `${layout} ${paper} text: ${[s[i], m[i], l[i]]}`);
      assert.ok(small[i] < m[i] && m[i] < big[i], `${layout} ${paper} dates: ${[small[i], m[i], big[i]]}`);
    }
  }
});

test('the planner and wall planner carry the artwork or the photo along their top, at the size asked for', () => {
  const picture = (more, env) => { const [p] = pages({ art: 'mountains', ...more }, 'en-GB', new Map(), env); return p.page.ops.find((o) => o.t === 'clip' || o.t === 'image'); };
  for (const layout of ['planner', 'linear', 'year']) {
    const strip = picture({ layout }), large = picture({ layout, picture: 150 });
    assert.ok(strip && strip.w >= 297 * 0.7 && strip.h > 15 && strip.y <= 0, layout);
    assert.ok(large.h > strip.h * 1.3);
    assert.equal(picture({ layout, art: '' }), undefined);
    const asked = [], photo = (i) => { asked.push(i); return { url: 'data:,' + i }; };
    assert.equal(picture({ layout, photo: 'top' }, { photo }).t, 'image', layout);
    const list = pages({ layout, art: 'mountains', photo: 'left', perPage: 3 }, 'en-GB', new Map(), { photo: (i) => (i > 2 ? null : { url: 'data:,' + i }) });
    assert.equal(list[0].page.ops.find((o) => o.t === 'image').ref.url, 'data:,0');
  }
});

test('the planner puts as many months on a page as can be read, and no month is stretched over the last page', () => {
  const sizes = (more) => pages({ layout: 'planner', ...more }).map((p) => words(p).filter((s) => s === '28').length);
  assert.deepEqual(sizes({}), [12]);
  assert.deepEqual(sizes({ paper: 'letter' }), [12]);
  assert.deepEqual(sizes({ orient: 'portrait' }), [6, 6]);
  assert.deepEqual(sizes({ paper: 'A5', orient: 'portrait' }), [6, 6]);
  assert.deepEqual(sizes({ paper: 'A6', orient: 'portrait' }), [4, 4, 4]);
  assert.deepEqual(sizes({ count: 13 }), [7, 6]);
  assert.deepEqual(sizes({ count: 13, perPage: 3 }), [3, 3, 3, 2, 2]);
  const row = (p) => { const days = texts(p).filter((o) => o.s === '1').map((o) => o.y).sort((a, b) => a - b); return days[1] - days[0]; };
  const wall = pages({ layout: 'linear', count: 13 });
  assert.equal(wall.length, 2);
  assert.ok(row(wall[1]) / row(wall[0]) < 1.25, 'rows of one height on both pages');
  assert.deepEqual(wall.map((p) => p.label), ['2027', '2027–2028']);
});

test('names, numbers and the week number keep clear of the flowers in the corners', () => {
  const red = (n) => new Map(Array.from({ length: n }, (_, i) => [`2027-${String(1 + (i % 12)).padStart(2, '0')}-${String(2 + ((i * 5) % 26)).padStart(2, '0')}`, { off: true, moon: null, list: [{ text: 'Holiday ' + i, kind: 'public', color: '' }] }]));
  const flowers = { art: 'flowers', artPlace: 'corners', weekNums: 'iso', title: 'The Smiths' };
  for (const layout of ['year', 'linear', 'planner', 'list', 'week', 'month', 'birthday']) for (const paper of ['A4', 'A5', 'A6']) for (const orient of ['portrait', 'landscape']) for (const lang of ['en-GB', 'ar-EG']) for (const header of ['centered', 'classic']) {
    for (const p of pages({ layout, paper, orient, header, ...flowers }, lang, red(40)).slice(0, 3)) {
      const { w, h } = p.page, short = Math.min(w, h), id = `${layout} ${paper} ${orient} ${lang} ${header}`;
      for (const o of texts(p)) {
        const wide = o.size * 0.45 * o.s.length, x = o.align === 'right' ? o.x - wide : o.align === 'center' ? o.x - wide / 2 : o.x;
        // the large flower in the lower left corner, and the one in the upper right
        assert.ok(x > short * 0.13 || o.y < h - short * 0.165, `${id}: ${o.s} at ${o.x}, ${o.y}`);
        assert.ok(x + wide < w - short * 0.12 || o.y - o.size * 0.7 > short * 0.14, `${id}: ${o.s} at ${o.x}, ${o.y}`);
      }
    }
  }
  const mountains = pages({ art: 'mountains', artPlace: 'corners' })[0].page.ops.find((o) => o.t === 'clip');
  assert.ok(mountains.h < 297 / 2, 'artwork that has no corners is a picture above the days, not behind them');
});

test('dates as large as they go stay clear of moons, dots, week numbers and the date in another calendar', () => {
  const days = new Map(Array.from({ length: 28 }, (_, i) => ['2027-01-' + String(i + 1).padStart(2, '0'), { off: false, moon: i % 4, list: [{ text: 'Name' + i, kind: 'faith', color: '' }] }]));
  for (const numberSize of [100, 130, 160, 220]) for (const text of ['s', 'l']) for (const art of ['', 'sea']) {
    const wall = pages({ layout: 'linear', numberSize, text, art, legend: false, theme: 'clean' }, 'en-GB', days)[0];
    for (const c of wall.page.ops.filter((o) => o.t === 'circle')) for (const o of texts(wall).filter((t) => /^\d+$/.test(t.s))) {
      if (Math.abs(o.x - c.cx) < 2.5) assert.ok(c.cy - c.r >= o.y - 0.01 || c.cy + c.r <= o.y - o.size * 0.7, `linear ${numberSize} ${text}: ${o.s}`);
    }
    const month = pages({ numberSize, text, art, mini: false, adjacent: false, weekNums: 'iso' }, 'de-DE', days, { second: () => '1 Jum. II' })[0], all = texts(month);
    for (const o of all.filter((t) => t.s.startsWith('1 J') || t.s.endsWith('…'))) {
      const number = all.find((t) => /^\d+$/.test(t.s) && t.x < o.x && o.x - t.x < 30 && Math.abs(t.y - o.y) < 12 && t.size >= o.size && t.bold !== undefined && o.x - t.x > 15);
      if (number) assert.ok(number.x + number.size * 0.55 * number.s.length <= o.x - o.size * 0.5 * 4, `month ${numberSize}: ${number.s}`);
    }
  }
  const monday = new Map([['2027-05-17', { off: true, moon: null, list: [{ text: 'Pfingstmontag', kind: 'public', color: '' }] }]]);
  const plan = texts(pages({ layout: 'planner', numberSize: 130, weekNums: 'iso' }, 'de-DE', monday)[0]), name = plan.find((o) => o.s.startsWith('Pfingst')), week = plan.find((o) => o.s === '20' && !o.bold);
  assert.ok(name.x + name.size * 0.5 * name.s.length <= week.x - week.size, 'the name ends before the week number');
});

test('full day names are printed when asked for, in the long German and Portuguese words too', () => {
  const measure = (text, o) => Array.from(text).length * o.size * 0.68;   // capitals as wide as the real fonts set them
  const heads = (lang, more) => { const [p] = pages({ mini: false, adjacent: false, ...more }, lang, new Map(), { measure }); return words(p).join('').toLocaleUpperCase(lang); };
  for (const header of ['centered', 'classic']) {
    for (const s of ['MONTAG', 'DONNERSTAG', 'SAMSTAG']) assert.ok(heads('de-DE', { dayNames: 'long', header }).includes(s), s);
    for (const s of ['SEGUNDA-FEIRA', 'TERÇA-FEIRA', 'SÁBADO']) assert.ok(heads('pt-BR', { dayNames: 'long', header }).includes(s), s);
  }
  assert.ok(!heads('pt-BR', { dayNames: 'short' }).includes('FEIRA'));
  assert.ok(heads('pt-BR', { dayNames: 'long', paper: 'A3' }).includes('QUARTA-FEIRA'));
});

test('a Greek month is headed by its name, and Icelandic is printed by a browser that does not know it', () => {
  const greek = pages({ count: 3 }, 'el-GR');
  assert.deepEqual(greek.map((p) => p.label), ['Ιανουάριος 2027', 'Φεβρουάριος 2027', 'Μάρτιος 2027']);
  assert.ok(words(pages({ layout: 'year' }, 'el-GR')[0]).includes('Αύγουστος'));
  // the whole calendar drawn afresh where Intl answers Icelandic in English, as Chromium does
  const real = Intl.DateTimeFormat, kept = Object.keys(require.cache).filter((f) => f.includes('/calendar-maker/js/layouts/'));
  const old = kept.map((f) => [f, require.cache[f]]);
  for (const f of kept) delete require.cache[f];
  const globals = ['CalLayout', 'CalNames', 'CalMonth', 'CalList', 'CalYear', 'CalPlanner', 'CalWeek', 'CalBirthday', 'CalBuild'].map((g) => [g, globalThis[g]]);
  for (const [g] of globals) delete globalThis[g];
  Intl.DateTimeFormat = class extends real { constructor(lang, o) { super(String(lang).startsWith('is') ? 'en-GB' : lang, o); } };
  try {
    const Fresh = require('../../calendar-maker/js/layouts/build.js');
    const draw = (more) => Fresh.pages(design(more), { lang: 'is-IS', days: new Map() }).flatMap(words).join('|');
    assert.match(draw({ layout: 'list', start: 3, count: 1 }), /Mars 2027.*Mánudagur/);
    assert.match(draw({ layout: 'week', count: 1 }), /Mánudagur 4\. jan\./);
    assert.match(draw({ layout: 'linear' }), /M\|Þ\|M\|F\|F\|L\|S/);
    assert.doesNotMatch(draw({ layout: 'month' }), /March|Monday/i);
  } finally {
    Intl.DateTimeFormat = real;
    for (const f of Object.keys(require.cache).filter((x) => x.includes('/calendar-maker/js/layouts/'))) delete require.cache[f];
    for (const [f, m] of old) require.cache[f] = m;
    for (const [g, v] of globals) globalThis[g] = v;
  }
});

test('names of uncertain days are in italics in every layout, and only those', () => {
  const day = (text, approx) => ({ off: true, moon: null, list: [{ text, kind: approx ? 'faith' : 'public', color: '', approx }] });
  const days = new Map([['2027-01-03', day('Eid', true)], ['2027-01-04', day('Sure', false)], ['2027-01-05', { off: true, moon: null, list: [...day('Both', false).list, ...day('Mawlid', true).list] }]]);
  for (const layout of ['month', 'list', 'year', 'planner', 'linear', 'week']) for (const paper of layout === 'month' ? ['A4', 'A6', 'card'] : ['A4']) {
    const all = pages({ layout, paper, count: layout === 'week' ? 1 : 12 }, 'en-GB', days).flatMap(texts), at = (s) => all.filter((o) => new RegExp('(^|\\s)' + s + ',?$').test(o.s));
    for (const s of ['Eid', 'Mawlid']) assert.ok(at(s).length && at(s).every((o) => o.italic), `${layout} ${paper} ${s}`);
    for (const s of ['Sure', 'Both']) assert.ok(at(s).length && at(s).every((o) => !o.italic), `${layout} ${paper} ${s}`);
    assert.ok(all.every((o) => !(o.bold && o.italic)), 'a face whose letters go missing in the PDF');
  }
});

test('small words and the days of the months beside are dark enough to print in every colour theme', () => {
  const light = (hex) => { const f = (i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const theme of Design.THEMES) {
    const [month] = pages({ theme, mini: false, weekNums: 'iso' }), paper = month.page.ops[0].fill, all = texts(month);
    const beside = all.find((o) => o.s === '28' && !o.bold && o.y < 60), number = all.find((o) => o.s === '53');
    assert.ok(contrast(beside.fill, paper) >= 2.5, `${theme} ${contrast(beside.fill, paper)}`);
    assert.ok(contrast(beside.fill, paper) < contrast(all.find((o) => o.s === '5').fill, paper) / 2, theme + ': still recedes');
    assert.ok(contrast(number.fill, paper) >= 4.5, theme);
    const week = texts(pages({ theme, layout: 'week', weekNums: 'iso', count: 1 })[0]).find((o) => o.s === '#53');
    assert.ok(contrast(week.fill, paper) >= 2.5, theme);
  }
});

test('the line under a written title is clear of its loops, and a long title never pushes the year out', () => {
  const deep = { script: 0.38, hand: 0.28 };   // how far J and y reach below the line, measured in the fonts
  for (const titleFont of ['script', 'hand']) {
    const week = texts(pages({ layout: 'week', titleFont, count: 1 })[1]), name = week.find((o) => o.s.startsWith('January')), line = week.find((o) => o.s.includes(' – '));
    assert.ok(line.y - line.size * 0.72 > name.y + name.size * deep[titleFont], 'week ' + titleFont);
    for (const [paper, orient] of [['A4', 'portrait'], ['A4', 'landscape'], ['A6', 'portrait']]) {
      const month = texts(pages({ titleFont, paper, orient, title: 'Ö', mini: false })[0]), big = month.find((o) => o.s === 'January'), small = month.find((o) => o.s === 'Ö');
      assert.ok(small.y - small.size * 0.72 > big.y + big.size * deep[titleFont], `month ${titleFont} ${paper}`);
      const days = month.find((o) => o.bold && o.y > small.y + 1);
      assert.ok(days.y - days.size * 0.72 > small.y, 'the weekdays come under it');
    }
  }
  const long = words(pages({ title: 'The Smiths and the Joneses of Little Puddleton on the Marsh and their neighbours', paper: 'A6' })[0]).join('');
  assert.match(long, /THE ?SMITHS.*·\s*2027/);
});

test('a paper size of one\'s own keeps the width and height typed, unless it is asked to lie or stand', () => {
  for (const layout of Design.LAYOUTS) for (const art of ['', 'sea']) for (const [w, h] of [[300, 200], [200, 300], [210, 100], [150, 150]]) {
    const [p] = pages({ layout, art, paper: 'custom', custom: { w, h }, count: 1 });
    assert.deepEqual([p.page.w, p.page.h], [w, h], layout);
  }
  assert.equal(pages({ paper: 'custom', custom: { w: 200, h: 300 }, orient: 'landscape' })[0].page.w, 300);
});

test('a cover before the months: the title and the years, over the first photo or the artwork; off unless asked for', () => {
  assert.equal(pages({}).length, 12);
  for (const paper of ['A4', 'A6', 'card', 'slim']) for (const orient of ['portrait', 'landscape']) for (const art of ['', 'sea', 'flowers']) {
    const all = pages({ cover: true, paper, orient, art, title: 'The Smiths and the Joneses of Little Puddleton', start: 7 });
    assert.equal(all.length, 13);
    const [front] = all, said = texts(front);
    assert.match(said.map((o) => o.s).join(' '), /The Smiths.*2027–2028/);
    assert.ok(said.every((o) => o.y > 0 && o.y < front.page.h && o.size > 1.4 && !o.s.includes('…')), paper);
    const clip = front.page.ops.find((o) => o.t === 'clip');
    if (art) assert.deepEqual([clip.w, clip.h], [front.page.w, front.page.h], 'the picture fills the page');
  }
  const asked = [], front = pages({ cover: true, photo: 'top', bleed: 3 }, 'en-GB', new Map(), { photo: (i, w, h) => { asked.push([i, w, h]); return { url: 'data:,' + i }; } })[0];
  assert.equal(front.page.ops.find((o) => o.t === 'image').ref.url, 'data:,0');
  assert.deepEqual(asked[0], [0, 216, 303], 'into the bleed');
  assert.equal(pages({ cover: true, layout: 'year' }).length, 1);
});

test('a week without dates: one page with the seven weekdays and nothing of the year on it', () => {
  const days = new Map([['2026-12-28', { off: true, moon: 1, list: [{ text: 'Holiday', kind: 'public', color: '' }] }]]);
  for (const lang of ['en-GB', 'sv-SE', 'ar-EG']) for (const orient of ['portrait', 'landscape']) for (const art of ['', 'sea']) {
    const all = pages({ layout: 'week', undated: true, weekNums: 'iso', orient, art }, lang, days, { second: () => '12' });
    assert.equal(all.length, 1);
    assert.equal(texts(all[0]).length, 7, 'the weekdays only');
    assert.ok(words(all[0]).every((s) => !/[\d\u0660-\u0669#]/.test(s)));
  }
  assert.deepEqual(words(pages({ layout: 'week', undated: true, weekStart: 1, title: 'Our week' })[0]), ['Our week', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
  assert.equal(pages({ layout: 'month', undated: true, count: 1 }).length, 1);
});

test('a language with no country starts its week as the country it is most used in does', () => {
  const first = (lang) => { const [p] = pages({ mini: false, header: 'classic', art: '', dayNames: 'long' }, lang); return texts(p).filter((o) => o.bold && o.align === 'center').sort((a, b) => a.x - b.x)[0].s; };
  assert.deepEqual([first('sv'), first('de'), first('fr'), first('en-US')], ['Måndag', 'Montag', 'Lundi', 'Sunday']);
});
