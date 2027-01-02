// Covers: calendar-maker/js/layouts/names.js, calendar-maker/js/layouts/year.js, calendar-maker/js/layouts/planner.js,
// calendar-maker/js/layouts/month.js, calendar-maker/js/layouts/week.js, calendar-maker/js/layouts/list.js
// No name goes missing from a page unseen: each is printed, or counted ("+2", "+ 9 more"), and public holidays stay longest.
// Run with: node --test tests/node/calendar-names.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Build = require('../../calendar-maker/js/layouts/build.js');
const Names = require('../../calendar-maker/js/layouts/names.js');

const LEAST = 1.76;   // 5 pt in millimetres
const pages = (more, days, lang = 'en-GB', env = {}) => Build.pages(Design.normalize({ year: 2027, art: '', mini: false, ...more }), { lang, days, ...env });
const texts = (p) => p.page.ops.filter((o) => o.t === 'text');
const pad = (n) => String(n).padStart(2, '0');

/** n marks spread over the year, every fourth a public holiday, each with a name of its own; some days carry several. */
function marked(n) {
  const days = new Map(), all = [];
  for (let i = 0; i < n; i++) {
    const k = `2027-${pad(1 + ((i >> 1) * 5) % 12)}-${pad(1 + ((i >> 1) * 7) % 28)}`, off = i % 4 === 0;
    if (!days.has(k)) days.set(k, { off: false, moon: null, list: [] });
    const mark = { text: `Name${i}x of a day`, kind: off ? 'public' : i % 4 === 1 ? 'own' : 'faith', color: '', approx: false };
    days.get(k).list.push(mark);
    if (off) days.get(k).off = true;
    all.push(mark);
  }
  return { days, all };
}
/** What the pages say was left out: "+3" and "+ 9 more". */
const counted = (list) => list.flatMap(texts).map((o) => /(?:^|\s)\+ ?(\d+)(?: more)?$/.exec(o.s)).filter(Boolean).reduce((a, m) => a + Number(m[1]), 0);

test('every name is on the page or counted there, in every layout, paper and number of names', () => {
  for (const layout of ['month', 'year', 'linear', 'planner', 'week', 'list']) for (const paper of ['A4', 'A5', 'A6', 'card', 'bookmark']) {
    if (layout === 'year' && ['A6', 'card', 'bookmark'].includes(paper)) continue;   // a year on a small card lists no names
    for (const orient of ['portrait', 'landscape']) for (const n of [16, 60, 400]) {
      const { days, all } = marked(n), list = pages({ layout, paper, orient }, days);
      const said = list.flatMap(texts).map((o) => o.s).join('\n'), id = `${layout} ${paper} ${orient} ${n}`;
      const missing = all.filter((m) => !said.includes(m.text.split(' ')[0])).length;
      const cut = list.flatMap(texts).filter((o) => /^N.*…$/.test(o.s) && !/^Name\d+x/.test(o.s)).length;   // "Nam…": there, in a very narrow column
      assert.ok(missing <= counted(list) + cut, `${id}: ${missing} missing, ${counted(list)} counted, ${cut} cut`);
      if (!['planner', 'list'].includes(layout)) assert.equal(cut, 0, id);
      if (layout !== 'list') assert.equal(list.reduce((a, p) => a + (p.left || 0), 0), counted(list), id);
    }
  }
});
test('a year with five countries and faiths worth of names shows them all on A4', () => {
  for (const layout of ['year', 'linear']) {
    const { days, all } = marked(90), [page] = pages({ layout }, days), said = texts(page).map((o) => o.s).join('\n');
    assert.ok(all.every((m) => said.includes(m.text)), layout);
    assert.ok(texts(page).filter((o) => /Name\d/.test(o.s)).every((o) => o.size >= LEAST), 'none under 5 pt');
  }
});

test('when a list is full, own dates go before public holidays, and the rest is counted in the calendar\'s language', () => {
  const { days, all } = marked(400);
  const [page] = pages({ layout: 'year' }, days, 'sv-SE'), said = texts(page).map((o) => o.s);
  const shown = (kind) => all.filter((m) => m.kind === kind && said.some((s) => s.includes(m.text))).length;
  assert.ok(said.some((s) => /^\+ \d+ till$/.test(s)));
  assert.ok(shown('public') > shown('faith'));
  assert.ok(shown('public') === 100 || shown('own') === 0);
  assert.equal(Names.more({ lang: 'de-DE', number: String }, 9), '+ 9 weitere');
  assert.equal(Names.more({ lang: 'xx', number: String }, 9), '+ 9');
});

test('a full day in the month ends with how many more there are; a small month lists what is red in it', () => {
  const day = (n) => new Map([['2027-01-12', { off: false, moon: null, list: Array.from({ length: n }, (_, i) => ({ text: `Birthday ${i + 1}`, kind: 'own', color: '' })) }]]);
  for (const paper of ['A3', 'A4', 'A5']) {
    const said = texts(pages({ paper, count: 1 }, day(12))[0]).map((o) => o.s);
    const shown = said.filter((s) => s.startsWith('Birthday')).length, more = said.find((s) => /^\+\d+$/.test(s));
    assert.equal(shown + Number(more), 12, paper);
  }
  const red = [24, 25, 26, 31], days = new Map(red.map((d) => ['2027-12-' + d, { off: true, moon: null, list: [{ text: 'Holiday ' + d, kind: 'public', color: '' }] }]));
  for (const paper of ['card', 'bookmark']) for (const orient of ['portrait', 'landscape']) {
    const said = texts(pages({ paper, orient, start: 12, count: 1, art: 'flowers' }, days)[0]).map((o) => o.s).join('\n');
    for (const d of red) assert.ok(said.includes('Holiday ' + d), `${paper} ${orient} ${d}`);
  }
});
