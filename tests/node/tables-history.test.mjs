// Slop Tables undo: a scoped step keeps only the cells, lines and charts it touches, so an edit on a big sheet stays small
// and quick; undo and redo put the scope back exactly (formulas, values, errors, styles, row flags), and a scoped step
// still works after a whole-workbook step rebuilt the style table.
// Run: node --test tests/node/tables-history.test.mjs
// Covers: tables/js/ui/history.js, tables/js/ui/history-scope.js
import './tables-dom-shim.mjs';
import './tables-i18n-en.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.requestAnimationFrame = globalThis.requestAnimationFrame || (() => 0);   // state.js repaints on the next frame
const { Workbook } = await import('../../tables/js/engine/index.js');
const { S } = await import('../../tables/js/ui/state.js');
const H = await import('../../tables/js/ui/history.js');
const { capture, apply } = await import('../../tables/js/ui/history-scope.js');

function fresh(rows = 0, cols = 10) {
  const wb = new Workbook(), sh = wb.sheets[0];
  wb.batch(() => { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) wb.setValue(sh, r, c, r * cols + c); });
  Object.assign(S, { wb, si: 0, sel: { r: 0, c: 0, er: 0, ec: 0 }, edit: null, hist: { undo: [], redo: [] } });
  return { wb, sh };
}

test('capture and apply round-trip a range: formulas, values, errors, styles and row flags', () => {
  const { wb, sh } = fresh();
  wb.input(sh, 0, 0, '2'); wb.input(sh, 1, 0, '=A1*3'); wb.input(sh, 2, 0, '#N/A'); sh.get(0, 0).s = wb.styleId({ b: true, bg: '#ffeecc' });
  sh.rowProp(1).filtered = true;
  const scope = { cells: [{ r1: 0, c1: 0, r2: 3, c2: 1 }], rows: [0, 3] };
  const before = capture(wb, sh, scope);
  wb.clear(sh, 0, 0, 3, 1, 'all'); wb.input(sh, 3, 1, 'new'); delete sh.rows.get(1).filtered;
  apply(wb, sh, scope, before);
  assert.equal(sh.value(1, 0), 6);
  assert.equal(sh.get(1, 0).f, 'A1*3');
  assert.equal(sh.value(2, 0).code, '#N/A');
  assert.deepEqual(wb.style(sh.get(0, 0).s), { b: true, bg: '#ffeecc' });
  assert.equal(sh.value(3, 1), null);
  assert.equal(sh.isRowHidden(1), true);
});

test('typing in one cell of a 100,000-cell sheet is a step of a few bytes, and undo and redo put it back', () => {
  const { wb, sh } = fresh(10000, 10);
  const t0 = performance.now();
  H.transact(() => wb.input(sh, 5000, 3, 'hello'), H.cellScope(5000, 3));
  const ms = performance.now() - t0;
  const step = S.hist.undo[0];
  assert.equal(S.hist.undo.length, 1);
  assert.ok(step.bytes < 200, 'step size ' + step.bytes);
  assert.ok(ms < 100, 'took ' + ms + ' ms');
  assert.equal(sh.value(5000, 3), 'hello');
  H.undo();
  assert.equal(S.wb.sheets[0].value(5000, 3), 50003);
  H.redo();
  assert.equal(S.wb.sheets[0].value(5000, 3), 'hello');
});

test('a step that changes nothing is not recorded; a step without a scope is a snapshot; the oldest steps drop off', () => {
  const { wb, sh } = fresh();
  wb.input(sh, 0, 0, 'x');
  H.transact(() => wb.input(sh, 0, 0, 'x'), H.cellScope(0, 0));
  assert.equal(S.hist.undo.length, 0);
  H.transact(() => { wb.input(sh, 0, 0, 'y'); });   // no scope: a snapshot, still undoable
  assert.equal(S.hist.undo[0].full, true);
  H.undo();
  assert.equal(S.wb.sheets[0].value(0, 0), 'x');
  for (let i = 0; i < 520; i++) H.transact(() => S.wb.input(S.wb.sheets[0], 1, 0, String(i)), H.cellScope(1, 0));
  assert.equal(S.hist.undo.length, 500);
  assert.equal(S.hist.bytes, S.hist.undo.reduce((n, st) => n + st.bytes, 0));
});

test('a scoped step after a snapshot step: undo through both, styles found by their look', () => {
  const { wb, sh } = fresh();
  wb.input(sh, 0, 0, 'a');
  H.transact(() => { sh.get(0, 0).s = wb.styleId({ i: true }); }, H.rectScope({ r1: 0, c1: 0, r2: 0, c2: 0 }));
  H.transact(() => { S.wb.addSheet('Two'); });
  H.transact(() => S.wb.input(S.wb.sheets[0], 0, 0, 'b'), H.cellScope(0, 0));
  H.undo(); H.undo();
  assert.equal(S.wb.sheets.length, 1);
  assert.equal(S.wb.sheets[0].value(0, 0), 'a');
  assert.deepEqual(S.wb.style(S.wb.sheets[0].get(0, 0).s), { i: true });
  H.undo();
  assert.equal(S.wb.sheets[0].get(0, 0).s || 0, 0);
  H.redo(); H.redo(); H.redo();
  assert.equal(S.wb.sheets.length, 2);
  assert.equal(S.wb.sheets[0].value(0, 0), 'b');
  assert.deepEqual(S.wb.style(S.wb.sheets[0].get(0, 0).s), { i: true });
});
