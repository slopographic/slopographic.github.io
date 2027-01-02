// CSV exports never hand a spreadsheet a formula: a text cell starting with = + - @ (or a tab or CR) gets a leading ', and a
// plain number such as -12.50 stays a number. The writers of Expenses, Timesheets, Ledger and Reports (Projects and Serials
// have their own tests).
// Covers: expenses/js/core/expenses.js, timesheets/js/core/time.js, ledger/js/core/csv.js, reports/js/engine.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const X = require('../../expenses/js/core/expenses.js');
const T = require('../../timesheets/js/core/time.js');
require('../../shared/data/money.js');
const plain = (m, c) => globalThis.SlopData.money.plainMinor(m, c || 'USD');
const load = (path) => vm.runInThisContext(readFileSync(new URL(path, import.meta.url), 'utf8'), { filename: path });
load('../../ledger/js/core/csv.js');
load('../../reports/js/engine.js');
const L = globalThis.SlopLedger.csv, R = globalThis.SlopReports.engine;
const LINK = '=HYPERLINK("http://example.com","Open")';

test('Expenses CSV: a formula-like supplier or note is text', () => {
  const line = X.csv([{ date: '2026-01-01', supplier: LINK, amount: 500, account: '5000', status: 'posted', currency: 'USD', notes: '@SUM(A1)' }], {}, plain).split('\r\n')[1];
  assert.ok(line.startsWith(`2026-01-01,"'=HYPERLINK(""http://example.com"",""Open"")",`), line);
  assert.ok(line.endsWith(",'@SUM(A1)"), line);
});

test('Timesheets CSV: a formula-like description is text; amounts stay numbers', () => {
  const line = T.csv([{ date: '2026-01-01', description: '+1+1', minutes: 60, rate: 1000, currency: 'USD', billable: true, state: 'open' }], () => 1000, plain).split('\r\n')[1];
  assert.equal(line, "2026-01-01,,,'+1+1,1.00,1:00,10.00,10.00,USD,yes,open");
});

test('Ledger CSV cell: memo text is guarded, negative amounts are not', () => {
  assert.equal(L.cell('-12.50'), '-12.50');
  assert.equal(L.cell('-5'), '-5');
  assert.equal(L.cell('-cmd'), "'-cmd");
  assert.equal(L.cell('\tx'), "'\tx");
  assert.equal(L.cell(LINK), `"'=HYPERLINK(""http://example.com"",""Open"")"`);
  assert.equal(L.cell('Rent, May'), '"Rent, May"');
  assert.equal(L.cell(120), '120');
});

test('Reports CSV: a formula-like customer name is text, a negative money cell a number', () => {
  const cols = [{ field: 'name', label: 'Customer', type: 'text' }, { field: 'total', label: 'Total', type: 'money' }];
  const text = R.toCsv(cols, [{ name: '=1+2', total: -1250 }], { currency: 'USD' });
  assert.equal(text.split('\r\n')[1], "'=1+2,-12.50");
});
