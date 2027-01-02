// Covers: calendar-maker/js/layouts/common.js, calendar-maker/js/layouts/month.js, calendar-maker/js/layouts/list.js,
// calendar-maker/js/layouts/birthday.js, calendar-maker/js/layouts/planner.js, calendar-maker/js/layouts/week.js
// Every date on the printed page sits under, beside or above its right weekday: every month from 2024 to 2040, read back
// from the drawn page and checked with Zeller's congruence (not with the code that laid it out).
// Run with: node --test tests/node/calendar-placement.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Build = require('../../calendar-maker/js/layouts/build.js');

/** 0 Sunday … 6 Saturday. */
function zeller(y, m, d) {
  const [mm, yy] = m < 3 ? [m + 12, y - 1] : [m, y];
  const k = yy % 100, j = Math.floor(yy / 100);
  return ((d + Math.floor((13 * (mm + 1)) / 5) + k + Math.floor(k / 4) + Math.floor(j / 4) + 5 * j) % 7 + 6) % 7;
}
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const length = (y, m) => [31, (y % 4 === 0 && y % 100) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
const YEARS = Array.from({ length: 17 }, (_, i) => 2024 + i);
const plain = (o) => Design.normalize({ art: '', header: 'classic', mini: false, adjacent: false, theme: 'clean', ...o });
const pages = (o, lang = 'en-GB') => Build.pages(plain(o), { lang, days: new Map() });
const texts = (p) => p.page.ops.filter((o) => o.t === 'text');
const days = (p) => texts(p).filter((o) => /^\d{1,2}$/.test(o.s));

test('month grid: each number is in the column of its weekday, for every week start, and reads in order', () => {
  for (const y of YEARS) for (const weekStart of [0, 1, 6]) {
    pages({ year: y, weekStart }).forEach((page, i) => {
      const numbers = days(page);
      const columns = [...new Set(numbers.map((o) => o.x))].sort((a, b) => a - b);
      assert.equal(columns.length, 7);
      const read = numbers.slice().sort((a, b) => a.y - b.y || a.x - b.x).map((o) => +o.s);
      assert.deepEqual(read, Array.from({ length: length(y, i + 1) }, (_, k) => k + 1), `${y}-${i + 1}`);
      for (const o of numbers) assert.equal((weekStart + columns.indexOf(o.x)) % 7, zeller(y, i + 1, +o.s), `${y}-${i + 1}-${o.s} start ${weekStart}`);
    });
  }
});

test('list calendar: a line a date in order, each with its own weekday beside it', () => {
  for (const y of YEARS) for (const halves of [false, true]) {
    pages({ year: y, layout: 'list', halves }).forEach((page, i) => {
      const all = texts(page);
      const seen = [];
      for (const n of days(page)) {
        const day = all.find((o) => /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)/.test(o.s) && Math.abs(o.y - n.y) < n.size && o.x > n.x && o.x - n.x < 25);   // "Monday", or "Mon" where narrow
        assert.ok(day, `${y}-${i + 1}-${n.s} has a weekday`);
        assert.ok(NAMES[zeller(y, i + 1, +n.s)].startsWith(day.s), `${y}-${i + 1}-${n.s}: ${day.s}`);
        seen.push(+n.s);
      }
      assert.deepEqual(seen.sort((a, b) => a - b), Array.from({ length: length(y, i + 1) }, (_, k) => k + 1), `${y}-${i + 1}`);
    });
  }
});

test('planner: the letter beside each date is its weekday', () => {
  const letter = NAMES.map((n) => n[0]);
  for (const y of YEARS) {
    const [page] = pages({ year: y, layout: 'planner' });
    const all = texts(page);
    let month = 0, last = 99, checked = 0;
    for (let i = 0; i < all.length - 1; i++) {
      if (!/^\d{1,2}$/.test(all[i].s)) continue;
      const d = +all[i].s;
      if (d < last) month++;
      last = d;
      assert.equal(all[i + 1].s, letter[zeller(y, month, d)], `${y}-${month}-${d}`);
      checked++;
    }
    assert.equal(month, 12);
    assert.equal(checked, y % 4 === 0 ? 366 : 365);
  }
});

test('wall planner: each date stands under the heading of its weekday', () => {
  for (const y of YEARS) {
    const [page] = pages({ year: y, layout: 'linear', weekStart: 1 });
    const all = texts(page);
    const heads = all.filter((o) => /^[MTWFS]$/.test(o.s));
    assert.equal(heads.length, 37);
    const columns = heads.map((o) => o.x).sort((a, b) => a - b);
    const rows = [...new Set(days(page).map((o) => o.y))].sort((a, b) => a - b);
    assert.equal(rows.length, 12);
    for (const o of days(page)) {
      const column = columns.findIndex((x) => Math.abs(x - o.x) < 0.01), month = rows.indexOf(o.y) + 1;
      assert.equal((1 + column) % 7, zeller(y, month, +o.s), `${y}-${month}-${o.s}`);
    }
  }
});

test('week pages: every box is headed by the right weekday and date, and no date is left out', () => {
  const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
  for (const y of YEARS) {
    const seen = new Set();
    for (const page of pages({ year: y, layout: 'week' })) for (const o of texts(page)) {
      const m = /^(\w+day) (\d{1,2}) (\w+)$/.exec(o.s);
      if (!m) continue;
      const month = SHORT.indexOf(m[3]) + 1, d = +m[2];
      assert.ok(month > 0, o.s);
      const around = [y - 1, y, y + 1].filter((yy) => NAMES[zeller(yy, month, d)] === m[1]);
      assert.ok(around.length > 0, o.s);
      if (around.includes(y)) seen.add(`${month}-${d}`);
    }
    for (let month = 1; month <= 12; month++) for (let d = 1; d <= length(y, month); d++) assert.ok(seen.has(`${month}-${d}`), `${y}-${month}-${d}`);
  }
});

test('birthday calendar: all 366 dates, February with its 29th, and an own date on its line', () => {
  const list = pages({ layout: 'birthday', year: 2027, events: [{ date: '1996-02-29', text: 'Leap', yearly: true }] });
  assert.equal(list.length, 12);
  assert.deepEqual(list.map((p) => days(p).length), [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
  const february = texts(list[1]), leap = february.find((o) => o.s === 'Leap (1996)'), line = days(list[1]).find((o) => o.s === '29');
  assert.ok(leap && Math.abs(leap.y - line.y) < 0.01);
});
