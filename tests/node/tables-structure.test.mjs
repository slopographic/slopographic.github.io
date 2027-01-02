// Slop Tables: inserting and deleting whole rows and columns (no browser). Cells move, formulas in every sheet follow
// (a range grows when lines go in inside it), references to deleted lines become #REF!, and merges and frozen panes move.
// Run: node --test tests/node/tables-structure.test.mjs
// Covers: tables/js/io/structure.js, tables/js/ui/ai-ops.js
import './tables-i18n-en.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Workbook } from '../../tables/js/engine/index.js';
import { insertLines, removeLines } from '../../tables/js/io/structure.js';
import { insertColumn } from '../../tables/js/ui/ai-ops.js';

function book() {
  const wb = new Workbook({ sheets: 0 }), sh = wb.addSheet('Data'), other = wb.addSheet('Other');
  for (let r = 0; r < 9; r++) wb.input(sh, r, 0, String(r + 1));
  wb.input(sh, 9, 0, '=SUM(A1:A9)');
  wb.input(sh, 0, 1, '=A3*2');
  wb.input(other, 0, 0, '=Data!A5');
  sh.merges.push({ r1: 1, c1: 1, r2: 3, c2: 2 });
  sh.freeze = { r: 2, c: 1 };
  return wb;
}
const f = (wb, si, r, c) => wb.sheets[si].get(r, c) && wb.sheets[si].get(r, c).f;

test('a row inserted above row 3 moves the cells below and grows the ranges around it', () => {
  const out = insertLines(book(), 0, 'r', 2, 1);
  assert.equal(f(out, 0, 10, 0), 'SUM(A1:A10)');
  assert.equal(out.sheets[0].value(10, 0), 45);
  assert.equal(out.sheets[0].value(2, 0), null);              // the new blank row
  assert.equal(out.sheets[0].value(3, 0), 3);
  assert.equal(f(out, 0, 0, 1), 'A4*2');
  assert.equal(f(out, 1, 0, 0), 'Data!A6');                    // another sheet's reference follows too
  assert.deepEqual(out.sheets[0].merges[0], { r1: 1, c1: 1, r2: 4, c2: 2 });
  assert.equal(out.sheets[0].freeze.r, 2);                     // the insert is at the frozen edge: it stays
});
test('two rows inserted below the data and three columns at the left', () => {
  const rows = insertLines(book(), 0, 'r', 9, 2);
  assert.equal(f(rows, 0, 11, 0), 'SUM(A1:A9)');
  const cols = insertLines(book(), 0, 'c', 0, 3);
  assert.equal(f(cols, 0, 9, 3), 'SUM(D1:D9)');
  assert.equal(cols.sheets[0].freeze.c, 4);
  assert.equal(f(cols, 1, 0, 0), 'Data!D5');
});
test('deleting rows moves the rest up, and a reference into them becomes #REF!', () => {
  const out = removeLines(book(), 0, 'r', 2, 1);
  assert.equal(f(out, 0, 8, 0), 'SUM(A1:A8)');
  assert.equal(f(out, 0, 0, 1), '#REF!*2');
  assert.equal(f(out, 1, 0, 0), 'Data!A4');
  assert.equal(out.sheets[0].freeze.r, 2);
});
test('the assistant\'s insertColumn is the same insert', () => {
  const out = insertColumn(book(), 0, 1);
  assert.equal(out.sheets[0].get(0, 2).f, 'A3*2');
  assert.equal(out.sheets[0].value(0, 1), null);
});
