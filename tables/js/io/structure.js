/* Slop Tables: inserting and deleting whole rows or columns, as Excel does. Each returns a new workbook made through the
   native JSON (like undo): cells, sizes, merges, frozen panes, formulas in every sheet, defined names, chart ranges and
   pivot tables move with the lines, and references to deleted lines become #REF!. Used by the Edit menu, the header
   menus (ui/actions.js) and the assistant (ui/ai-ops.js, ui/ai-create.js). axis is 'r' (rows) or 'c' (columns). */
import { parse } from '../engine/parser.js';
import { print, adjustForStructure } from '../engine/printer.js';
import { MAX_ROWS, MAX_COLS } from '../engine/refs.js';
import { toNative, fromNative } from './native.js';

/** Every formula, chart range, pivot source and name in the workbook, passed through fix(text, sheetName). */
function fixAll(obj, fix) {
  for (const so of obj.sheets) {
    for (const e of so.cells) if (e[2].f !== undefined) e[2].f = fix(e[2].f, so.name);
    for (const ch of so.charts || []) ch.range = fix(ch.range, so.name);
    for (const p of so.pivots || []) p.source.ref = fix(p.source.ref, p.source.sheet || so.name);
  }
  for (const d of obj.names || []) d.ref = fix(d.ref, d.scope != null && obj.sheets[d.scope] ? obj.sheets[d.scope].name : '');
}
const fixer = (name, axis, at, count) => (f, cur) => { try { return print(adjustForStructure(parse(String(f).replace(/^=/, '')), name, cur, axis, at, count)); } catch (e) { return f; } };
const done = (wb, obj) => { const out = fromNative(obj); out.active = wb.active; return out; };

/** The workbook with `count` blank rows or columns inserted before index `at` of sheet si. Lines pushed past the grid's
    last row or column are dropped; a merge the insert falls inside grows. */
export function insertLines(wb, si, axis, at, count = 1) {
  const obj = toNative(wb), target = obj.sheets[si], R = axis === 'r' ? 0 : 1, max = axis === 'r' ? MAX_ROWS : MAX_COLS;
  target.cells = target.cells.map((e) => { if (e[R] >= at) e[R] += count; return e; }).filter((e) => e[R] < max).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const lines = axis === 'r' ? 'rows' : 'cols';
  target[lines] = target[lines].map(([i, p]) => [i >= at ? i + count : i, p]).filter(([i]) => i < max);
  const lo = axis === 'r' ? 'r1' : 'c1', hi = axis === 'r' ? 'r2' : 'c2', fz = axis === 'r' ? 'r' : 'c';
  target.merges = target.merges.map((m) => ({ ...m, [lo]: m[lo] >= at ? m[lo] + count : m[lo], [hi]: m[hi] >= at ? Math.min(max - 1, m[hi] + count) : m[hi] })).filter((m) => m[lo] < max);
  if (target.freeze[fz] > at) target.freeze[fz] = Math.min(max - 1, target.freeze[fz] + count);
  for (const p of target.pivots || []) if (p.at[fz] >= at) p.at[fz] += count;
  fixAll(obj, fixer(target.name, axis, at, count));
  return done(wb, obj);
}

/** The workbook with `count` rows or columns removed at `at` on sheet si: what was below or to the right moves up or
    left, and references into the removed lines become #REF!. */
export function removeLines(wb, si, axis, at, count = 1) {
  const obj = toNative(wb), target = obj.sheets[si], R = axis === 'r' ? 0 : 1, end = at + count;
  target.cells = target.cells.filter((e) => e[R] < at || e[R] >= end).map((e) => { if (e[R] >= end) e[R] -= count; return e; }).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const lines = axis === 'r' ? 'rows' : 'cols';
  target[lines] = target[lines].filter(([i]) => i < at || i >= end).map(([i, p]) => [i >= end ? i - count : i, p]);
  const lo = axis === 'r' ? 'r1' : 'c1', hi = axis === 'r' ? 'r2' : 'c2', fz = axis === 'r' ? 'r' : 'c';
  target.merges = target.merges.filter((m) => m[hi] < at || m[lo] >= end).map((m) => (m[lo] >= end ? { ...m, [lo]: m[lo] - count, [hi]: m[hi] - count } : m));
  if (target.freeze[fz] > at) target.freeze[fz] = Math.max(at, target.freeze[fz] - count);
  fixAll(obj, fixer(target.name, axis, at, -count));
  return done(wb, obj);
}
