// Slop Tables: re-pointing formulas after a cut and paste (no browser). A reference wholly inside the cut block follows it,
// absolute parts too; one partly outside, or on another sheet, stays; a move to another sheet names that sheet.
// Run: node --test tests/node/tables-move.test.mjs
// Covers: tables/js/engine/printer.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, print } from '../../tables/js/engine/index.js';
import { moveAst, qualifyAst } from '../../tables/js/engine/printer.js';

const A1 = { r1: 0, c1: 0, r2: 0, c2: 0 };                 // the cut block: A1 alone
const A1B2 = { r1: 0, c1: 0, r2: 1, c2: 1 };               // A1:B2
const move = (f, rect, dr, dc, { from = 'Sheet1', to = 'Sheet1', cur = 'Sheet1' } = {}) => print(moveAst(parse(f), from, to, cur, rect, dr, dc));

test('a reference into the cut cell follows it, relative or absolute', () => {
  assert.equal(move('A1*2', A1, 2, 0), 'A3*2');
  assert.equal(move('$A$1+B1', A1, 2, 0), '$A$3+B1');
});
test('a range moves only when it lies wholly inside the cut block', () => {
  assert.equal(move('SUM(A1:B2)', A1B2, 0, 3), 'SUM(D1:E2)');
  assert.equal(move('SUM(A1:A3)', A1B2, 0, 3), 'SUM(A1:A3)');
  assert.equal(move('SUM(A:A)', A1B2, 0, 3), 'SUM(A:A)');
});
test('the sheet decides: references to other sheets stay, a move to another sheet names it', () => {
  assert.equal(move('Sheet2!A1', A1, 2, 0), 'Sheet2!A1');
  assert.equal(move('A1', A1, 2, 0, { cur: 'Sheet2' }), 'A1');            // Sheet2's own A1
  assert.equal(move('Sheet1!A1', A1, 2, 0, { cur: 'Sheet2' }), 'Sheet1!A3');
  assert.equal(move('A1', A1, 2, 0, { to: 'Sheet2' }), 'Sheet2!A3');
});
test('qualifyAst names the sheet on unqualified references only', () => {
  assert.equal(print(qualifyAst(parse('B1+Data!C2'), 'Sheet1')), 'Sheet1!B1+Data!C2');
});
