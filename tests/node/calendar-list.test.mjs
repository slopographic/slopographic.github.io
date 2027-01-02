// Covers: calendar-maker/js/layouts/list.js, calendar-maker/js/layouts/names.js
// The list calendar on every paper: readable sizes, the name under its weekday, one line height all year, the second date.
// Run with: node --test tests/node/calendar-list.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Build = require('../../calendar-maker/js/layouts/build.js');

const DAY = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/;
const mark = (text, kind = 'public') => ({ off: kind === 'public', moon: null, list: [{ text, kind, color: '' }] });
const days = new Map([['2027-01-01', mark('New Year')], ['2027-05-06', mark('Ascension Day')], ['2027-06-08', mark('Ann 40', 'own')]]);
const list = (more, env) => Build.pages(Design.normalize({ year: 2027, layout: 'list', ...more }), { lang: 'en-GB', days, ...env });
const texts = (p) => p.page.ops.filter((o) => o.t === 'text');

test('on every paper a name stands under its weekday, inside its line, large enough to read', () => {
  for (const paper of [...Design.PAPERS.filter((p) => p !== 'custom'), 'custom']) for (const orient of ['portrait', 'landscape']) for (const text of ['s', 'm', 'l']) {
    const pages = list({ paper, orient, text, custom: { w: 210, h: 100 } }), id = `${paper} ${orient} ${text}`;
    assert.equal(pages.length, 12);
    assert.ok(pages.every((p) => texts(p).every((o) => o.size > 1.4 && o.size < 60 && o.y > 0 && o.y < p.page.h)), id);
    assert.equal(new Set(pages.flatMap((p) => texts(p).filter((o) => DAY.test(o.s)).map((o) => o.size))).size, 1, id + ': one weekday size');
    for (const [month, word] of [[0, 'New Year'], [4, 'Ascension Day'], [5, 'Ann 40']]) {
      const all = texts(pages[month]), name = all.find((o) => o.s === word);
      assert.ok(name, `${id}: ${word}`);
      const day = all.filter((o) => DAY.test(o.s) && o.x === name.x && o.y < name.y).sort((a, b) => b.y - a.y)[0];
      assert.ok(name.y - day.y < name.size * 1.5 && name.y - day.y > name.size * 0.7, id + ': just under the weekday');
      assert.ok(name.size <= day.size + 0.001 && name.size >= (paper === 'card' || paper === 'bookmark' ? 1.45 : 1.55), `${id}: ${name.size}`);
    }
  }
});

test('every month has the same line height, on low pages in blocks side by side', () => {
  for (const [paper, orient, blocks] of [['A4', 'portrait', 1], ['A5', 'landscape', 2], ['A6', 'landscape', 2], ['card', 'landscape', 3]]) {
    const heights = list({ paper, orient, art: '' }).map((p) => {
      const numbers = texts(p).filter((o) => /^\d+$/.test(o.s)), columns = new Set(numbers.map((o) => o.x));
      assert.equal(columns.size, blocks, paper + ' ' + p.label);
      assert.deepEqual(numbers.map((o) => +o.s), Array.from({ length: numbers.length }, (_, i) => i + 1));
      return (numbers[1].y - numbers[0].y).toFixed(2);
    });
    assert.equal(new Set(heights).size, 1, paper);
  }
});

test('the day in another calendar is printed on every line, on ordinary paper too, and clear of the names', () => {
  for (const paper of ['A3', 'A4', 'A5', 'A6', 'letter', 'sq210', 'slim']) for (const halves of [false, true]) {
    const page = list({ paper, halves }, { second: (k) => '~' + k.slice(8) })[4], all = texts(page), other = all.filter((o) => o.s.startsWith('~'));
    assert.equal(other.length, 31, paper);
    for (const o of other) assert.ok(all.every((w) => !DAY.test(w.s) || Math.abs(w.y - o.y) > 0.01 || w.x > o.x || w.x + w.size * w.s.length * 0.55 < o.x - o.size * 3 * 0.5), `${paper} ${o.s}`);
    assert.ok(other.every((o) => o.size >= 1.4), paper);
  }
});

test('larger text is larger for the date, the weekday and the name, and so is a larger date', () => {
  const sizes = (more) => { const all = texts(list(more)[4 * more.monthPages]), at = all.find((o) => o.s === 'Ascension Day'); return [all.find((o) => o.s === '15').size, all.find((o) => DAY.test(o.s)).size, at.size]; };
  for (const paper of ['A4', 'A3', 'letter', 'sq210', 'slim', 'A5']) for (const monthPages of [1, 2]) {
    const [s, m, l] = ['s', 'm', 'l'].map((text) => sizes({ paper, monthPages, text })), small = sizes({ paper, monthPages, numberSize: 70 }), big = sizes({ paper, monthPages, numberSize: 130 });
    for (const i of [0, 1, 2]) {
      assert.ok(s[i] < m[i] && m[i] < l[i], `${paper} ${monthPages} text ${[s[i], m[i], l[i]]}`);
      assert.ok(small[i] < m[i] && m[i] < big[i], `${paper} ${monthPages} dates ${[small[i], m[i], big[i]]}`);
    }
    const names = [50, 75, 100].map((subSize) => sizes({ paper, monthPages, subSize })[2]);
    assert.ok(names[0] < names[1] && names[1] < names[2], `${paper} ${monthPages} names ${names}`);
  }
});

test('one weekday size and form all year, also beside dates of another calendar of uneven length, moons, and photos for some months only', () => {
  const second = (k) => (/-0[17]$/.test(k) ? '1 Dhu’l-Hijja' : k.slice(8)), moon = new Map(Array.from({ length: 12 }, (_, i) => ['2027-' + String(i + 1).padStart(2, '0') + '-20', { off: false, moon: 1, list: [] }]));
  for (const env of [{ second }, { second, days: moon }, { photo: (i) => (i % 3 ? null : { url: 'data:,' }) }]) {
    for (const more of [{}, { halves: true }, { paper: 'A5', orient: 'landscape' }, { paper: 'card', orient: 'landscape' }, { monthPages: 2 }]) for (const numberSize of [100, 130]) {
      const pages = list({ ...more, numberSize, art: '', photo: env.photo ? 'top' : 'none' }, env), all = pages.flatMap(texts), days = all.filter((o) => DAY.test(o.s)), id = JSON.stringify([more, numberSize]);
      assert.equal(days.length, 365);
      assert.equal(new Set(days.map((o) => o.size)).size, 1, id + ' one size');
      assert.equal(new Set(days.map((o) => o.s)).size, 7, id + ' one form');
      if (!env.second) continue;
      for (const p of pages) for (const o of texts(p).filter((t) => t.s === '1 Dhu’l-Hijja')) {
        const day = texts(p).find((t) => DAY.test(t.s) && Math.abs(t.y - o.y) < 0.01 && t.x < o.x && o.x - t.x < 60);
        const wide = (t) => [...t.s].reduce((w, c) => w + (/[ilI.,:;'|! ]/.test(c) ? 0.3 : /[MW@]/.test(c) ? 0.85 : 0.55), 0) * t.size;
        assert.ok(o.x - wide(o) >= day.x + wide(day) - 0.01, id + ' beside each other');
      }
    }
  }
});
