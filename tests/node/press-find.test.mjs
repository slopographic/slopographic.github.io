// Slop Press Find/Change on the stories (press/js/core/find.js), run in Node on the real model and story code: the
// search order, match case, whole word, regular expressions, the page-number marker, master pages, and replacing
// with the character attributes of the replaced text.
// Covers: press/js/core/find.js, press/js/core/story.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const win = { navigator: { platform: 'Linux', userAgent: 'node' }, PR: {}, console };
win.window = win;
const ctx = vm.createContext(win);
for (const f of ['press/js/core/util.js', 'press/js/core/model.js', 'press/js/core/story.js', 'press/js/core/find.js']) {
  vm.runInContext(readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const { model: M, find: F, story: ST } = win.PR;

/** A two-page document: page 1 has a threaded story's first frame, page 2 a second story; the master has a folio. */
function doc() {
  const d = M.create({ pages: 2, facing: false });
  const add = (items, text) => { const s = M.story(text); d.stories[s.id] = s; const it = M.item('text', 10, 10, 100, 100, { story: s.id }); items.push(it); return s; };
  const a = add(d.pages[0].items, 'The Harbour cat. harbour boats.\nHarbourmaster');
  const b = add(d.pages[1].items, 'Page  of the harbour');
  const m = d.masters[0] ? add(d.masters[0].pages[0].items, 'Harbour Times') : null;
  return { d, a, b, m };
}

test('every match in page order, case-insensitive by default; match case and whole word narrow it', () => {
  const { d, a, b } = doc();
  const all = F.all(d, 'harbour', {});
  assert.deepEqual([...all].map((m) => [m.story === a.id ? 'a' : 'b', m.a]), [['a', 4], ['a', 17], ['a', 32], ['b', 14]]);
  assert.equal(F.all(d, 'harbour', { matchCase: true }).length, 2);
  assert.equal(F.all(d, 'harbour', { wholeWord: true }).length, 3);   // not Harbourmaster
  assert.equal(F.all(d, 'harbour', { story: b.id }).length, 1);
});

test('master pages are searched only when asked', () => {
  const { d, m } = doc();
  if (!m) return;
  assert.equal(F.all(d, 'times', {}).length, 0);
  const hit = F.all(d, 'times', { masters: true });
  assert.equal(hit.length, 1);
  assert.equal(hit[0].master.id, d.masters[0].id);
});

test('the page-number marker never matches, and no match runs across it', () => {
  const { d } = doc();
  assert.equal(F.all(d, 'Page . of', { regex: true }).length, 0);
  assert.equal(F.all(d, '.', { regex: true, story: Object.keys(d.stories)[1] }).some((m) => m.b - m.a !== 1), false);
  assert.equal(F.regex('(', { regex: true }), null);
  assert.equal(F.all(d, '', {}).length, 0);
});

test('replace keeps the replaced text\'s character style; replace all changes every match and says how many', () => {
  const { d, a } = doc();
  a.runs = [{ n: 4, cs: null, ov: {} }, { n: 7, cs: 'Emphasis', ov: { color: '#ff0000' } }, { n: a.text.length - 11, cs: null, ov: {} }];
  const first = F.all(d, 'Harbour', { matchCase: true })[0];
  const end = F.replaceOne(d, first, 'Harbour', 'Port', {});
  assert.equal(end, 8);
  assert.ok(a.text.startsWith('The Port cat.'));
  assert.equal(ST.attrsAt(a, 5).cs, 'Emphasis');
  assert.equal(ST.attrsAt(a, 5).ov.color, '#ff0000');
  assert.equal(a.runs.reduce((n, r) => n + r.n, 0), a.text.length);
  assert.equal(F.replaceAll(d, 'harbour', 'bay', { wholeWord: true }), 2);
  assert.equal(F.all(d, 'harbour', { wholeWord: true }).length, 0);
  assert.ok(a.text.includes('Harbourmaster'));
});

test('a regular expression fills in $1 in the replacement', () => {
  const { d, a } = doc();
  assert.equal(F.replaceAll(d, '(\\w+) cat', 'cat of $1', { regex: true }), 1);
  assert.ok(a.text.startsWith('The cat of Harbour.'));
});
