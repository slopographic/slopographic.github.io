// Covers: shared/calendar/grid.js, shared/holidays/astro.js, shared/holidays/religious.js, shared/holidays/calendars.js,
// shared/holidays/days.js
// Every date the calendars work out, against what other libraries say (tests/node/fixtures/calendar-oracle.json, written
// by tools/holidays/oracle.py). Run with: node --test tests/node/calendar-dates.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const D = require('../../shared/calendar/grid.js');
const A = require('../../shared/holidays/astro.js');
const C = require('../../shared/holidays/calendars.js');
const F = require('../../shared/holidays/religious.js');
const O = JSON.parse(readFileSync(new URL('fixtures/calendar-oracle.json', import.meta.url), 'utf8'));
const YEARS = Object.keys(O.jewish).map(Number);
const span = (y) => [`${y}-01-01`, `${y}-12-31`];

test('1900 to 2100: the weekday and length of every month, the ISO weeks, and every day follows the one before', () => {
  for (const [year, [jan1, days, firstWeek, lastWeek, months]] of Object.entries(O.weeks)) {
    const y = +year;
    assert.equal(D.weekday(D.key(y, 1, 1)), jan1, year);
    assert.equal(D.diff(D.key(y, 1, 1), D.key(y + 1, 1, 1)), days, year);
    assert.equal(D.isoWeek(D.key(y, 1, 1)).week, firstWeek, year);
    assert.equal(D.isoWeek(D.key(y, 12, 31)).week, lastWeek, year);
    months.forEach(([first, length], i) => {
      assert.equal(D.weekday(D.key(y, i + 1, 1)), first, `${year}-${i + 1}`);
      assert.equal(D.daysIn(y, i + 1), length, `${year}-${i + 1}`);
    });
  }
});

test('a month grid holds each date once, in order, each under its own weekday, for every week start', () => {
  for (let y = 2024; y <= 2040; y++) for (let m = 1; m <= 12; m++) for (let start = 0; start < 7; start++) {
    const grid = D.monthGrid(y, m, start);
    const inside = grid.flatMap((week) => week.map((d, column) => ({ ...d, column }))).filter((d) => d.in);
    assert.deepEqual(inside.map((d) => d.d), Array.from({ length: D.daysIn(y, m) }, (_, i) => i + 1));
    for (const d of inside) assert.equal((start + d.column) % 7, new Date(Date.UTC(y, m - 1, d.d)).getUTCDay(), `${y}-${m}-${d.d} start ${start}`);
  }
});

test('Western and Orthodox Easter, 1900 to 2099, as dateutil has them', () => {
  for (const [y, [western, orthodox]] of Object.entries(O.easter)) assert.deepEqual([A.easter(+y), A.orthodoxEaster(+y)], [western, orthodox], y);
});

test('every moon phase 2024 to 2040 falls on the date PyEphem gives', () => {
  const ours = A.moonPhases(Date.UTC(2024, 0, 1), Date.UTC(2040, 11, 31, 23, 59)).map((p) => `${A.dateIn(p.time, 'UTC')}:${p.phase}`);
  assert.equal(ours.join(' '), O.moon);
});

test('equinoxes and solstices 2024 to 2040', () => {
  const ours = [];
  for (let y = 2024; y <= 2040; y++) for (const s of A.seasons(y)) ours.push(A.dateIn(s.time, 'UTC'));
  assert.deepEqual(ours, O.seasons);
});

test('Jewish holidays 2024 to 2040 as pyluach dates them', () => {
  for (const y of YEARS) {
    const ours = F.items('jewish', ...span(y));
    for (const [name, date] of Object.entries(O.jewish[y])) assert.ok(ours.some((r) => r.en === name && r.date === date), `${y} ${name}: expected ${date}, got ${ours.filter((r) => r.en === name).map((r) => r.date)}`);
  }
});

test('Islamic New Year, Ramadan and both Eids 2024 to 2040 as the Umm al-Qura tables have them', () => {
  for (const y of YEARS) {
    const ours = F.items('islamic', ...span(y));
    for (const [name, date] of O.islamic[y]) assert.ok(ours.some((r) => r.en === name && r.date === date), `${y} ${name}: expected ${date}, got ${ours.filter((r) => r.en === name).map((r) => r.date)}`);
  }
});

test('every Umm al-Qura month from 2024 to 2040 begins on the day the official tables give', () => {
  for (const entry of O.islamicMonths.split(' ')) {
    const [date, month] = entry.split(':');
    const p = C.parts('islamic', date);
    assert.deepEqual([p.d, p.m], [1, +month], date);
    assert.ok(C.parts('islamic', D.add(date, -1)).d >= 29, date);
  }
  assert.equal(C.parts('islamic', '2030-05-03').d, 1);   // 1 Muharram 1452; the built-in calendar says the 4th
});

test('the days the clocks change, 2024 to 2040, north and south', () => {
  const Days = require('../../shared/holidays/days.js');
  for (const [region, want] of Object.entries(O.clocks)) {
    const ours = Days.clocks(region, '2024-01-01', '2040-12-31').map((r) => r.date + (r.en.endsWith('forward') ? '+' : '-')).join(' ');
    assert.equal(ours, want, region);
  }
  assert.deepEqual(Days.clocks('JP', '2027-01-01', '2027-12-31'), []);
});

test('Persian New Year 2024 to 2040', () => {
  for (const y of YEARS) assert.deepEqual(F.items('persian', ...span(y)).filter((r) => r.en === 'Nowruz').map((r) => r.date), [O.persian[y]], String(y));
});

test('every Chinese month from 2024 to 2040 begins on the day lunar_python gives, with its number and leap months', () => {
  for (const entry of O.chinese.split(' ')) {
    const [date, month] = entry.split(':');
    const p = C.parts('chinese', date);
    assert.deepEqual([p.d, p.leap ? -p.m : p.m], [1, +month], date);
  }
});
