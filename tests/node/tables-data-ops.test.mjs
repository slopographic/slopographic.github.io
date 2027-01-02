// Slop Tables: sort and filter of a range for the Data menu (no browser). Several keys, the header row kept on top,
// formulas that move with their row, blanks last, the header guess, a column's distinct texts and the value filter.
// Run: node --test tests/node/tables-data-ops.test.mjs
// Covers: tables/js/ui/data-ops.js, tables/js/ui/ai-ops.js, tables/js/ui/data.js, tables/js/ui/state.js
import './tables-dom-shim.mjs';
import './tables-i18n-en.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Workbook } from '../../tables/js/engine/index.js';
import { sortRange, guessHeader, distinct, filterRange } from '../../tables/js/ui/data-ops.js';
import { sortRows } from '../../tables/js/ui/ai-ops.js';
import { hasFilter } from '../../tables/js/ui/data.js';
import { S, setPainter, redraw } from '../../tables/js/ui/state.js';

function people() {
  const wb = new Workbook(), sh = wb.sheets[0];
  [['Name', 'Team', 'Score', 'Double'], ['Cy', 'Blue', '7'], ['Ann', 'Red', '9'], ['Bo', 'Blue', '9'], ['Di', 'Red', '']].forEach((row, r) => row.forEach((v, c) => wb.input(sh, r, c, v)));
  for (let r = 1; r <= 4; r++) wb.input(sh, r, 3, `=C${r + 1}*2`);
  return { wb, sh, g: { r1: 0, c1: 0, r2: 4, c2: 3 } };
}
const col = (sh, c, r1 = 0, r2 = 4) => Array.from({ length: r2 - r1 + 1 }, (_, i) => sh.value(r1 + i, c));

test('sorts by two keys under the header; formulas follow their row, blanks go last', () => {
  const { wb, sh, g } = people();
  const n = sortRange(wb, sh, g, [{ c: 2, desc: true }, { c: 0, desc: false }], { header: true });
  assert.equal(n, 4);
  assert.deepEqual(col(sh, 0), ['Name', 'Ann', 'Bo', 'Cy', 'Di']);
  assert.deepEqual(col(sh, 3), ['Double', 18, 18, 14, 0]);
  assert.equal(sh.get(1, 3).f, 'C2*2');
  assert.equal(sortRange(wb, sh, g, [{ c: 2, desc: true }, { c: 0, desc: false }], { header: true }), 0);   // already in order
});

test('without a header the first row sorts too; the assistant’s sortRows keeps its header row', () => {
  const { wb, sh, g } = people();
  sortRange(wb, sh, { ...g, c2: 1 }, [{ c: 0 }], { header: false });
  assert.deepEqual(col(sh, 0), ['Ann', 'Bo', 'Cy', 'Di', 'Name']);
  const p = people();
  sortRows(p.wb, p.sh, p.g, 0, false);
  assert.deepEqual(col(p.sh, 0), ['Name', 'Ann', 'Bo', 'Cy', 'Di']);
});

test('guessHeader: text over numbers or formulas, or a bold row, is a header; text over text is not', () => {
  const { wb, sh, g } = people();
  assert.equal(guessHeader(wb, sh, g), true);
  assert.equal(guessHeader(wb, sh, { r1: 1, c1: 0, r2: 4, c2: 1 }), false);
  sh.get(1, 0).s = wb.styleId({ b: true }); sh.get(1, 1).s = wb.styleId({ b: true });
  assert.equal(guessHeader(wb, sh, { r1: 1, c1: 0, r2: 4, c2: 1 }), true);
  assert.equal(guessHeader(wb, sh, { r1: 1, c1: 0, r2: 1, c2: 1 }), false);   // one row is no table
});

test('distinct texts of a column, and a value filter combined with a condition', () => {
  const { wb, sh, g } = people();
  assert.deepEqual(distinct(wb, sh, g, 1, true), ['Blue', 'Red']);
  assert.deepEqual(distinct(wb, sh, g, 2, true), ['7', '9', '']);
  const r = filterRange(wb, sh, g, 1, { values: new Set(['Blue']), op: '', value: '' }, true);
  assert.deepEqual(r, { shown: 2, total: 4 });
  assert.deepEqual([1, 2, 3, 4].map((x) => sh.isRowHidden(x)), [false, true, false, true]);
  const r2 = filterRange(wb, sh, g, 2, { values: null, op: 'greater_than', value: '8' }, true);
  assert.deepEqual(r2, { shown: 1, total: 4 });
  assert.equal(sh.isRowHidden(3), false);
  assert.equal(sh.isRowHidden(0), false);   // the header row is never hidden
});

test('Clear filter can be asked about before the first workbook opens (the menu bar is built at start-up)', () => {
  const was = { wb: S.wb, si: S.si };
  try {
    S.wb = null;
    assert.equal(hasFilter(), false);
    const { wb, sh, g } = people();
    S.wb = wb; S.si = 0;
    assert.equal(hasFilter(), false);
    filterRange(wb, sh, g, 1, { values: new Set(['Red']), op: '', value: '' }, true);
    assert.equal(hasFilter(), true);
  } finally { S.wb = was.wb; S.si = was.si; }
});

test('a repaint asked for before the first workbook opens waits for one (the panel asks at start-up)', () => {
  const frames = [], was = { wb: S.wb, raf: globalThis.requestAnimationFrame };
  globalThis.requestAnimationFrame = (fn) => { frames.push(fn); return frames.length; };
  let painted = 0;
  try {
    setPainter(() => { painted++; });
    S.wb = null;
    redraw(); frames.splice(0).forEach((fn) => fn());
    assert.equal(painted, 0);
    S.wb = people().wb;
    redraw(); frames.splice(0).forEach((fn) => fn());
    assert.equal(painted, 1);
  } finally { setPainter(null); S.wb = was.wb; globalThis.requestAnimationFrame = was.raf; }
});
