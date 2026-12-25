// Slop Ledger journal, the pure part (ledger/js/core/journal.js): the search and period filter of the Journal tab.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ctx = vm.createContext({});
vm.runInContext(readFileSync(path.join(ROOT, 'ledger/js/core/journal.js'), 'utf8'), ctx);
const J = ctx.SlopLedger.journal;
const ids = (list) => list.map((e) => e.id);

const entries = [
  { id: 'a', date: '2026-01-05', memo: 'Office rent January', source: 'manual:1', lines: [{ account: '5000' }, { account: '1010' }] },
  { id: 'b', date: '2026-03-10', memo: 'Coffee', source: 'expense:42', lines: [{ account: '5010' }, { account: '1000' }] },
  { id: 'c', date: '2025-12-31', memo: '', source: 'sie:5566:20250101:A:17', lines: [{ account: '1930' }, { account: '3001' }] },
];
const names = new Map([['5000', 'Rent'], ['5010', 'Office supplies'], ['1010', 'Bank'], ['1000', 'Cash']]);

test('filter: no search and no dates keeps every entry in its order', () => {
  assert.deepEqual(ids(J.filter(entries)), ['a', 'b', 'c']);
});

test('filter: every word must be found in the memo, the source, the date or an account code or name, in any case', () => {
  assert.deepEqual(ids(J.filter(entries, { q: 'office' }, names)), ['a', 'b']);   // a's memo, b's account name
  assert.deepEqual(ids(J.filter(entries, { q: 'OFFICE  cash' }, names)), ['b']);
  assert.deepEqual(ids(J.filter(entries, { q: 'sie:5566' }, names)), ['c']);
  assert.deepEqual(ids(J.filter(entries, { q: '1930' }, names)), ['c']);
  assert.deepEqual(ids(J.filter(entries, { q: '2026-03' }, names)), ['b']);
  assert.deepEqual(ids(J.filter(entries, { q: 'nothing here' }, names)), []);
});

test('filter: from and to are included, either may be left out, and combine with the search', () => {
  assert.deepEqual(ids(J.filter(entries, { from: '2026-01-01', to: '2026-12-31' })), ['a', 'b']);
  assert.deepEqual(ids(J.filter(entries, { to: '2026-01-05' })), ['a', 'c']);
  assert.deepEqual(ids(J.filter(entries, { from: '2026-03-10' })), ['b']);
  assert.deepEqual(ids(J.filter(entries, { q: 'office', from: '2026-02-01' }, names)), ['b']);
});
