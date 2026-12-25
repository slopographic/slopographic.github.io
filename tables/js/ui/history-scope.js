/* Slop Tables undo: what a scoped step keeps. Most edits touch a known part of one sheet (a cell typed, a range styled,
   cleared, pasted, sorted or filtered, some rows or columns hidden or resized, its charts moved), so the step keeps only
   that part, before and after, instead of the whole workbook. No DOM; tests/node/tables-history.test.mjs.
     scope = { cells: [{ r1, c1, r2, c2 }], rows: [a, b], cols: [a, b], charts: true }   (every key optional)
     capture(wb, sh, scope) -> state   apply(wb, sh, scope, state)   size(state) -> its JSON length
   A cell keeps its input (formula text or value, or an error code) and its style as the style object, not its id, so a
   step stays right after a whole-workbook step rebuilt the style table. */
import { FErr, ERR, errFrom } from '../engine/values.js';

const inRange = (k, ab) => ab && k >= ab[0] && k <= ab[1];
const lineOut = (wb, p) => { const o = { ...p }; if (p.s) o.st = wb.style(p.s); delete o.s; return o; };
const lineIn = (wb, o) => { const p = { ...o }; delete p.st; if (o.st) p.s = wb.styleId(o.st); return p; };

export function capture(wb, sh, scope) {
  const cells = new Map();
  for (const g of scope.cells || []) {
    sh.eachIn(g.r1, g.c1, g.r2, g.c2, (r, c, cell) => {
      const rec = {};
      if (cell.f !== undefined) rec.f = cell.f;
      else if (cell.v instanceof FErr) rec.e = cell.v.code;
      else if (cell.v !== null && cell.v !== undefined) rec.v = cell.v;
      if (cell.s) rec.st = wb.style(cell.s);
      cells.set(r * 16384 + c, [r, c, rec]);
    });
  }
  const state = { cells: [...cells.values()] };
  if (scope.rows) state.rows = [...sh.rows].filter(([r]) => inRange(r, scope.rows)).map(([r, p]) => [r, lineOut(wb, p)]);
  if (scope.cols) state.cols = [...sh.cols].filter(([c]) => inRange(c, scope.cols)).map(([c, p]) => [c, lineOut(wb, p)]);
  if (scope.charts) state.charts = JSON.parse(JSON.stringify(sh.charts));
  return state;
}

/** Puts the scope of sh back to state (formulas recalculate, spills follow). */
export function apply(wb, sh, scope, state) {
  wb.batch(() => {
    for (const g of scope.cells || []) wb.clear(sh, g.r1, g.c1, g.r2, g.c2, 'all');
    for (const [r, c, rec] of state.cells) {
      if (rec.f !== undefined) wb.setFormula(sh, r, c, rec.f, { lenient: true });
      else if (rec.e !== undefined) wb.setValue(sh, r, c, errFrom(rec.e) || ERR.VALUE);
      else if (rec.v !== undefined) wb.setValue(sh, r, c, rec.v);
      if (rec.st) sh.ensure(r, c).s = wb.styleId(rec.st);
    }
    for (const [key, map] of [['rows', sh.rows], ['cols', sh.cols]]) {
      if (!scope[key]) continue;
      for (const k of [...map.keys()]) if (inRange(k, scope[key])) map.delete(k);
      for (const [k, o] of state[key]) map.set(k, lineIn(wb, o));
    }
    if (scope.charts) sh.charts = JSON.parse(JSON.stringify(state.charts));
  });
  sh.bounds();
}

export const size = (state) => JSON.stringify(state).length;
