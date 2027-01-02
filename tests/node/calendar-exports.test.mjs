// Covers: calendar-maker/js/core/ics-events.js, shared/calendar/ics.js, shared/pagedraw/mark.js, shared/pagedraw/pdf-text.js,
// shared/pagedraw/screen.js, shared/pagedraw/art/scenery.js, shared/fonts/bidi.js, shared/fonts/pdf-runs.js
// What the calendar's files are made of: the .ics events (ids, repeats, last days), the watermark in page units, which
// characters are drawn as pictures, right-to-left lines, a PNG's resolution and the skies without stripes.
// Run with: node --test tests/node/calendar-exports.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const require = createRequire(import.meta.url), at = (f) => new URL('../../' + f, import.meta.url);
require('../../shared/calendar/tz.js'); require('../../shared/calendar/rrule.js'); require('../../shared/calendar/ics.js');
const Ics = globalThis.SlopIcs, Own = require('../../calendar-maker/js/core/own.js'), Events = require('../../calendar-maker/js/core/ics-events.js');
const Design = require('../../calendar-maker/js/core/design.js');

const YEAR = { lang: 'en', from: '2027-01-01', to: '2027-12-31', tz: 'UTC', countryLang: {} };
const design = (over) => Design.normalize(Object.assign({ year: 2027, countries: [{ cc: 'SE' }] }, over));
const day = (cc, date, en, local = '') => ({ cc, date, en, local, kind: 'public' });

test('an event keeps its id when another country, language or name is chosen, and two countries never share one', () => {
  const se = [day('SE', '2027-01-06', 'Epiphany', 'Trettondedag jul'), day('SE', '2027-05-01', 'May Day', 'Första maj')];
  const no = [day('NO', '2027-01-01', "New Year's Day", 'Nyttårsdag'), day('NO', '2027-05-01', 'Labour Day', 'Arbeidernes dag')];
  const ids = (items, over, o) => new Map(Events.build(items, design(over), Object.assign({}, YEAR, o)).map((e) => [e.title.replace(/ \(.*/, ''), e.uid]));
  const one = ids(se), both = ids([...no, ...se].sort((a, b) => (a.date < b.date ? -1 : 1)), { countries: [{ cc: 'SE' }, { cc: 'NO' }] });
  assert.equal(both.get('Epiphany'), one.get('Epiphany'));
  assert.equal(both.get('May Day'), one.get('May Day'));
  const local = ids(se, { names: 'local' }), renamed = ids(se, { renames: [{ from: 'May Day', to: 'Our picnic' }] });
  assert.equal(local.get('Trettondedag jul'), one.get('Epiphany'));
  assert.ok([...renamed.values()].includes(one.get('May Day')), 'a holiday of another name is the same event');
  const gb = ids([day('GB', '2027-05-31', 'Spring Bank Holiday')]), us = ids([day('US', '2027-05-31', 'Memorial Day')]);
  assert.notEqual([...gb.values()][0], [...us.values()][0]);
  assert.equal(new Set(both.values()).size, both.size);
});

test('an own date is written once with its repeat and its last day, free in the calendar, and reads back the same', () => {
  const own = [
    { date: '1987-05-03', text: 'Anna', yearly: true }, { date: '2027-07-05', end: '2027-07-18', text: 'Sea, sun; sand' },
    { date: '2027-01-05', text: 'Bins', repeat: 'week', every: 2, until: '2027-06-30', skip: ['2027-02-02'] },
    { date: '2027-01-12', text: 'Book club', repeat: 'nth' }, { date: '2027-01-29', text: 'Pay day', repeat: 'last' },
    { date: '2027-01-31', text: 'Rent', repeat: 'month' }, { date: '2027-03-01', end: '2027-03-02', text: 'Shift', repeat: 'day', every: 8 }, { date: '2027-09-09', text: 'Once' },
  ].map(Own.event);
  const events = Events.build([], design({ countries: [], events: own }), YEAR);
  assert.equal(events.length, own.length);
  const text = Ics.build(events, { now: 0 });
  assert.equal((text.match(/TRANSP:TRANSPARENT/g) || []).length, own.length);
  assert.match(text, /RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20270630\r\nEXDATE;VALUE=DATE:20270202/);
  for (const e of Ics.parse(text, { rules: true }).events) {
    const mine = own.find((o) => o.text === e.title), [back = { date: e.startDay }] = e.rule ? Own.fromRule(e.rule, e.startDay) : [];
    const again = Own.event(Object.assign({ text: e.title, end: e.endDay, skip: e.exdates }, back));
    assert.deepEqual(Own.falls(again, '2027-01-01', '2028-12-31'), Own.falls(mine, '2027-01-01', '2028-12-31'), e.title);
    assert.equal(again.date, mine.date, e.title);
  }
});

test('"the last Friday" typed on another Friday starts on the first one that is the last; what is over is left out', () => {
  const list = Events.build([], design({ countries: [], events: [{ date: '2027-01-08', text: 'Pay', repeat: 'last' }, { date: '2020-01-01', text: 'Old', repeat: 'week', until: '2021-01-01' }] }), YEAR);
  assert.deepEqual(list.map((e) => [e.title, e.startDay, e.rule]), [['Pay', '2027-01-29', 'FREQ=MONTHLY;BYDAY=-1FR']]);
});

test('other apps write their events as before: no TRANSP, a simple repeat', () => {
  const text = Ics.build([{ uid: 'a', title: 'A', allDay: true, startDay: '2027-01-05', endDay: '2027-01-05', freq: 'weekly', until: '2027-02-02', tz: 'UTC' }], { now: 0 });
  assert.match(text, /RRULE:FREQ=WEEKLY;UNTIL=20270202/);
  assert.doesNotMatch(text, /TRANSP/);
});

test('the watermark in page units: on the page for any paper, leaning on its side, turned about its middle', () => {
  globalThis.SlopWatermarkSpec = require('../../shared/watermark/spec.js');
  require('../../shared/watermark/spec-layout.js');
  const Mark = require('../../shared/pagedraw/mark.js');
  const o = { page: 0, pages: 2, measure: (s, L, px) => ({ width: s.length * px * 0.5, rise: px }), logo: () => ({ url: 'data:image/png;base64,AA', w: 20, h: 10 }) };
  const make = (L, size = { w: 210, h: 297 }, more) => Mark.ops({ layers: [Object.assign({ kind: 'text', text: 'SAMPLE', size: 0.05, margin: 0.03 }, L)] }, size, Object.assign({}, o, more));
  const [br] = make({ position: 'br' });
  assert.equal(br.align, 'right');
  assert.ok(Math.abs(br.x - (210 - 210 * 0.03)) < 0.01, 'its right edge stands the margin from the side');
  assert.ok(br.y > 280 && br.y < 297);
  assert.ok(Math.abs(br.size - 10.5) < 0.01, 'a twentieth of the short side');
  assert.equal(make({ position: 'tl' })[0].align, 'left');
  const [turned] = make({ position: 'mc', rotate: 30 });
  assert.deepEqual([turned.turn.deg, Math.round(turned.turn.x), Math.round(turned.turn.y)], [30, 105, 149]);
  assert.ok(make({ tile: true }).length > 10);
  const [pic] = make({ kind: 'logo', logo: 'data:image/png;base64,AA', size: 0.2, opacity: 0.4, position: 'tr' });
  assert.deepEqual([pic.t, Math.round(pic.w), Math.round(pic.h), pic.alpha], ['image', 42, 21, 0.4]);
  assert.equal(make({ pages: '2' }).length, 0, 'a mark for the second page is not on the first');
  assert.equal(make({ pages: '2' }, undefined, { page: 1 }).length, 1);
  assert.ok(Mark.seen({ layers: [{ kind: 'text', text: 'a', size: 0.005 }] }, { w: 210, h: 297 }).layers[0].size > 0.008, 'as small as the preview draws it, no smaller');
});

test('an emoji with its joiners is one picture; letters with their marks stay together and are text', () => {
  const T = require('../../shared/pagedraw/pdf-text.js');
  assert.deepEqual(T.clusters('a👨‍👩‍👧❤️🇸🇪👍🏽1️⃣b'), ['a', '👨‍👩‍👧', '❤️', '🇸🇪', '👍🏽', '1️⃣', 'b']);
  assert.deepEqual(T.clusters('A\u030asa'), ['Å', 's', 'a'], 'a name typed on a Mac has its ring apart');
  for (const c of ['👨‍👩‍👧', '❤️', '🇸🇪', '🎂', '1️⃣']) assert.equal(T.isPicture(c), true, c);
  for (const c of ['♥', '★', '1', '©', 'ی\u200c', 'क्\u200d']) assert.equal(T.isPicture(c), false, c);
});

test('a time in a right-to-left line keeps its order, and brackets turn with the line', () => {
  const B = require('../../shared/fonts/bidi.js'), R = require('../../shared/fonts/pdf-runs.js');
  const seen = (s) => B.segments(s, {}).map((r) => R.visualChars(r.text, r.rtl).join('')).join('');
  assert.equal(seen('דני (בית) 17:30'), '17:30 (תיב) ינד');
  assert.equal(seen('موعد 3/4'), '3/4 دعوم');
  // a font without layout tables: fontkit hands the glyphs over as written, and the run is turned here
  const glyph = (c) => ({ id: c.codePointAt(0), advanceWidth: 500, codePoints: [c.codePointAt(0)] });
  const font = { unitsPerEm: 1000, availableFeatures: [], layout: (s) => ({ glyphs: [...s].map(glyph), positions: [...s].map(() => ({ xAdvance: 500, xOffset: 0, yOffset: 0 })) }) };
  const drawn = (run) => R.glyphs({ embedder: { font } }, Object.assign({ x: 0, y: 0, size: 10, shaped: true }, run)).map((q) => String.fromCodePoint(q.g.id)).join('');
  assert.equal(drawn({ text: ' (', rtl: true, mirror: true }), ') ');
  assert.equal(drawn({ text: ' (', rtl: false, mirror: true }), ' (');
});

test('a mark the font gives no place for stays where it is, and does not stop the PDF (Malayalam, Telugu, Punjabi)', () => {
  const R = require('../../shared/fonts/pdf-runs.js');
  class Gpos { applyAnchor(mark, base) { this.placed = base.xCoordinate - mark.markAnchor.xCoordinate; } }   // as fontkit's own
  const gpos = new Gpos(), font = { _layoutEngine: { engine: { GPOSProcessor: gpos } } };
  assert.equal(R.mend(font), font);
  R.mend(font);
  gpos.applyAnchor({ markAnchor: { xCoordinate: 1 } }, null, 0);
  assert.equal(gpos.placed, undefined);
  gpos.applyAnchor({ markAnchor: { xCoordinate: 1 } }, { xCoordinate: 5 }, 0);
  assert.equal(gpos.placed, 4);
  assert.deepEqual(R.mend({}), {}, 'a font without layout tables');
});

test('a PNG says how large it is in print, once', () => {
  const window = {};
  vm.runInNewContext(readFileSync(at('shared/pagedraw/screen.js'), 'utf8'), { window, document: {}, Uint8Array, DataView, Math, String, Map, Object });
  const { withDpi } = window.SlopPageScreen;
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  const out = Buffer.from(withDpi(png, 300)), i = out.indexOf('pHYs');
  assert.equal(out.length, png.length + 21);
  assert.equal(i, 37, 'straight after the header');
  assert.equal(out.readUInt32BE(i + 4), 11811);
  assert.equal(out[i + 12], 1);
  assert.equal(out.readUInt32BE(i + 13), 0x78a53f76, 'the checksum every 300 dpi PNG has');
  const twice = Buffer.from(withDpi(out, 150));
  assert.equal(twice.length, out.length);
  assert.equal(twice.readUInt32BE(twice.indexOf('pHYs') + 4), 5906);
});

test('a sky is painted in solid bands that leave no stripe where they meet', () => {
  const Page = require('../../shared/pagedraw/page.js'), Art = require('../../shared/pagedraw/art/art.js');
  for (const style of ['night', 'mountains', 'sea']) {
    const page = Page.create(210, 297);
    Art.draw(page, style, { x: 0, y: 0, w: 210, h: 120 }, { month: 10, seed: 1, place: 'full' });
    const bands = page.ops.filter((o) => o.t === 'rect' && o.x === 0 && o.w === 210 && o.h < 20);
    assert.ok(bands.length > 20, style);
    assert.ok(bands.every((b) => b.alpha == null), style);
    for (let i = 1; i < bands.length; i++) assert.ok(bands[i - 1].y + bands[i - 1].h > bands[i].y, 'no paper between two bands');
    const light = bands.map((b) => parseInt(b.fill.slice(1, 3), 16)), up = light[light.length - 1] >= light[0];
    assert.ok(light.every((v, i) => !i || (up ? v >= light[i - 1] : v <= light[i - 1])), 'the colour only ever goes one way');
  }
});
