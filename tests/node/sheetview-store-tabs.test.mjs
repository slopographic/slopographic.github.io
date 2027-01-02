// Slop Sheets viewer: the store with a tab strip linked (sheetview/js/tabs.js). The strip owns the order and the file on
// screen: addDoc, selectDoc and closeDoc go to it, and it hands the order back through setOrder, where a blank tab is no file.
// Run: node --test tests/node/sheetview-store-tabs.test.mjs
// Covers: sheetview/js/state.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sheetFromGrid } from '../../shared/sheets/csv.js';
import { createStore } from '../../sheetview/js/state.js';

const parsed = (name) => ({ name, format: 'csv', sheets: [sheetFromGrid(name, [['Name', 'Qty'], ['a', '1']])] });

/** A stand-in for the strip: a list of docs and the current one, handed back as tabs.js does. */
function fakeStrip(store) {
  const s = { docs: [], cur: null, changed: [] };
  const back = () => store.setOrder(s.docs.slice(), s.cur);
  store.link({
    open(doc) { const was = s.cur; s.docs.push(doc); s.cur = doc; if (was && was.blank) s.docs.splice(s.docs.indexOf(was), 1); back(); },
    select(doc) { s.cur = doc; back(); },
    close(doc) { const i = s.docs.indexOf(doc); s.docs.splice(i, 1); if (s.cur === doc) s.cur = s.docs[Math.min(i, s.docs.length - 1)] || null; if (!s.docs.length) { s.cur = store.blank(); s.docs.push(s.cur); } back(); },
    changed(doc) { s.changed.push(doc); },
  });
  s.cur = store.blank(); s.docs.push(s.cur); back();
  return s;
}

test('a blank tab is no file; a file opened over it takes its place', () => {
  let renders = 0;
  const store = createStore(() => renders++);
  const strip = fakeStrip(store);
  assert.equal(store.doc(), null);
  assert.deepEqual(store.docs, []);
  const a = store.addDoc(parsed('a.csv'));
  assert.equal(strip.docs.length, 1);
  assert.equal(store.doc(), a);
  assert.equal(a.name, 'a');
  assert.ok(renders >= 2);
});

test('select and close go through the strip; the last file closed leaves a blank tab and no file', () => {
  const store = createStore();
  const strip = fakeStrip(store);
  const a = store.addDoc(parsed('a.csv')), b = store.addDoc(parsed('b.csv'));
  assert.deepEqual(store.docs, [a, b]);
  store.selectDoc(0);
  assert.equal(strip.cur, a);
  assert.equal(store.active, 0);
  store.closeDoc(0);
  assert.deepEqual(store.docs, [b]);
  assert.equal(store.doc(), b);
  store.closeDoc(0);
  assert.deepEqual(store.docs, []);
  assert.equal(store.doc(), null);
  assert.equal(strip.docs.length, 1);
  assert.ok(strip.docs[0].blank);
});

test('a sheet picked or added is told to the strip, so the session keeps it', () => {
  const store = createStore();
  const strip = fakeStrip(store);
  const a = store.addDoc({ name: 'two.xlsx', format: 'xlsx', sheets: [sheetFromGrid('One', [['x']]), sheetFromGrid('Two', [['y']])] });
  store.selectSheet(1);
  assert.equal(a.sheet, 1);
  assert.deepEqual(strip.changed, [a]);
  store.addSheet(sheetFromGrid('Three', [['z']]));
  assert.equal(a.sheet, 2);
  assert.equal(strip.changed.length, 2);
});

test('makeDoc keeps a stored sheet index within the file', () => {
  const store = createStore();
  const d = store.makeDoc({ name: 'x.csv', format: 'csv', sheets: [sheetFromGrid('S', [['1']])], sheet: 4 }, { name: 'x.csv' });
  assert.equal(d.sheet, 0);
});
