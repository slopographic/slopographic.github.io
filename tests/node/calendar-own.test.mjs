// Covers: calendar-maker/js/core/own.js, calendar-maker/js/core/marks.js
// The person's own dates in the calendar maker: repeats, trips over several days, an .ics rule and a pasted list.
// Run with: node --test tests/node/calendar-own.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Own = require('../../calendar-maker/js/core/own.js');
const Design = require('../../calendar-maker/js/core/design.js');
const Marks = require('../../calendar-maker/js/core/marks.js');

const days = (e, from = '2027-01-01', to = '2027-12-31') => Own.falls(Own.event({ text: 'x', ...e }), from, to).map((f) => f.first);

test('an own date keeps only what it says, and an old one reads as before', () => {
  assert.deepEqual(Own.event({ date: '2027-03-02', text: ' Alva ', yearly: true }), { date: '2027-03-02', text: 'Alva', yearly: true, color: '' });
  assert.equal(Own.event({ date: '2027-02-30', text: 'x' }), null);
  assert.equal(Own.event({ date: '2027-03-02', text: '  ' }), null);
  const e = Own.event({ date: '2027-07-05', end: '2027-07-01', text: 'x', repeat: 'hour', every: 3, until: '2020-01-01', skip: ['no'], off: 'yes', age: true });
  assert.deepEqual(e, { date: '2027-07-05', text: 'x', yearly: false, color: '' });
});

test('every second week, monthly, the second Tuesday, the last Friday and a shift pattern', () => {
  assert.deepEqual(days({ date: '2027-01-05', repeat: 'week', every: 2 }, '2027-02-01', '2027-03-10'), ['2027-02-02', '2027-02-16', '2027-03-02']);
  assert.deepEqual(days({ date: '2027-01-31', repeat: 'month' }, '2027-01-01', '2027-06-30'), ['2027-01-31', '2027-03-31', '2027-05-31']);
  assert.deepEqual(days({ date: '2027-01-12', repeat: 'nth' }, '2027-01-01', '2027-04-30'), ['2027-01-12', '2027-02-09', '2027-03-09', '2027-04-13']);
  assert.deepEqual(days({ date: '2027-01-29', repeat: 'last' }, '2027-01-01', '2027-04-30'), ['2027-01-29', '2027-02-26', '2027-03-26', '2027-04-30']);
  const shift = Own.falls(Own.event({ date: '2026-12-30', end: '2026-12-31', text: 'Night', repeat: 'day', every: 8 }), '2027-01-08', '2027-01-16');
  assert.deepEqual(shift, [{ first: '2027-01-07', last: '2027-01-08' }, { first: '2027-01-15', last: '2027-01-16' }]);
});

test('a repeat stops at its end day and leaves out the days taken from it; 29 February is the 28th in a common year', () => {
  assert.deepEqual(days({ date: '2027-01-04', repeat: 'week', until: '2027-01-25', skip: ['2027-01-11'] }), ['2027-01-04', '2027-01-18', '2027-01-25']);
  assert.deepEqual(days({ date: '2024-02-29', yearly: true }, '2024-01-01', '2028-12-31'), ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  const leap = Marks.build([], Design.normalize({ year: 2027, events: [{ date: '2016-02-29', text: 'Leo', yearly: true, age: true }] }), { lang: 'sv-SE', from: '2027-01-01', to: '2027-12-31' });
  assert.equal(leap.get('2027-02-28').list[0].text, 'Leo (11, 29 feb.)');
  assert.deepEqual(days({ date: '2027-01-01', repeat: 'day' }, '2027-02-27', '2027-03-02'), ['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02']);
});

test('the days carry the trip, the age and a day off', () => {
  const d = Design.normalize({ year: 2027, events: [
    { date: '2027-07-05', end: '2027-07-07', text: 'Trip', off: true }, { date: '2017-03-02', text: 'Alva', yearly: true, age: true }, { date: '2027-01-05', text: 'Bins', repeat: 'week', every: 2 }] });
  const on = Marks.build([], d, { lang: 'en-GB', from: '2026-12-01', to: '2028-01-31' });
  assert.deepEqual(['2027-07-05', '2027-07-06', '2027-07-07'].map((k) => [on.get(k).off, on.get(k).list[0].run.first]), Array(3).fill([true, '2027-07-05']));
  assert.equal(on.has('2027-07-08'), false);
  assert.equal(on.get('2027-03-02').list[0].text, 'Alva (10)');
  assert.equal(on.get('2027-01-19').list[0].often, true);
  assert.equal(on.has('2027-01-12'), false);
});

test('an .ics rule becomes the same days', () => {
  const all = (rule, date, to = '2027-03-31') => Own.fromRule(rule, date).flatMap((p) => days({ date, ...p }, date, to)).sort();
  assert.deepEqual(all('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU', '2027-01-05', '2027-02-10'), ['2027-01-05', '2027-01-19', '2027-02-02']);
  assert.deepEqual(all('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR;COUNT=4', '2027-01-08'), ['2027-01-08', '2027-01-18', '2027-01-22', '2027-02-01']);
  assert.deepEqual(all('FREQ=MONTHLY;BYDAY=2TU', '2027-01-12'), ['2027-01-12', '2027-02-09', '2027-03-09']);
  assert.deepEqual(all('FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20270301', '2027-01-29'), ['2027-01-29', '2027-02-26']);
  assert.deepEqual(Own.fromRule('FREQ=YEARLY', '2020-05-01'), [{ date: '2020-05-01', yearly: true }]);
  for (const odd of ['FREQ=HOURLY', 'FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=1', 'FREQ=YEARLY;BYWEEKNO=20', '']) assert.deepEqual(Own.fromRule(odd, '2027-01-04'), []);
});

test('a pasted list: dates as people write them, before or after the name', () => {
  const read = (text, lang = 'sv-SE') => Own.read(text, { year: 2027, lang }).events.map((e) => [e.date, e.text, e.yearly, ...(e.end ? [e.end] : [])]);
  assert.deepEqual(read('2017-03-02\tAlva\n"Ben";2/4/2015\n14 maj Farmor\n2027-06-10 Skolavslutning\n2027-07-05 – 2027-07-25 Semester'), [
    ['2017-03-02', 'Alva', true], ['2015-04-02', 'Ben', true], ['2027-05-14', 'Farmor', true], ['2027-06-10', 'Skolavslutning', false], ['2027-07-05', 'Semester', false, '2027-07-25']]);
  assert.deepEqual(read('3/4/2015 Ann\nMarch 2, 2027: Dentist\nSept 9 Tom', 'en-US'), [['2015-03-04', 'Ann', true], ['2027-03-02', 'Dentist', false], ['2027-09-09', 'Tom', true]]);
  assert.deepEqual(read('3.4.2015 Jörg\n12. Dezember Oma', 'de-DE'), [['2015-04-03', 'Jörg', true], ['2027-12-12', 'Oma', true]]);
  const r = Own.read('Name;Birthday\n\nno date here\n31/2/2020 Never', { year: 2027, lang: 'en-GB' });
  assert.deepEqual([r.events, r.skipped], [[], 3]);
  assert.deepEqual(['en-US', 'en-GB', 'sv-SE', 'ja-JP'].map(Own.order), ['mdy', 'dmy', 'dmy', 'dmy']);
});
