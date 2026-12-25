/* Slop Tables: sort and filter on a range of the engine model (no DOM), for the Data menu (data.js) and the assistant
   (ai-ops.js). A range is { r1, c1, r2, c2 }; with header the first row stays where it is.
     sortRange(wb, sh, g, keys, { header })  keys: [{ c, desc }] (the first decides, the next break ties). Whole rows of
                                             the range move: formulas shift like Excel's, styles and filter flags go along
     guessHeader(wb, sh, g)                  true when the first row reads as a header (text over values, or bold text)
     distinct(wb, sh, g, c, header)          the texts a column shows, A to Z, at most 500 ('' for blanks)
     filterRange(wb, sh, g, c, spec, header) hides the rows that fail spec { values: Set of texts | null, op, value }
   Blanks and errors sort last in either direction. Tests: tests/node/tables-data-ops.test.mjs. */
import { compare, isErr } from '../engine/values.js';
import { cellText } from '../objects/region.js';
import { passes } from './ai-ops.js';

const rank = (v) => (v === null || v === undefined || v === '' ? 2 : isErr(v) ? 1 : 0);

/** Order the rows of g (under its header row when header) by keys. Returns how many rows moved (0 when already in order). */
export function sortRange(wb, sh, g, keys, { header = false } = {}) {
  const top = g.r1 + (header ? 1 : 0), rows = [];
  if (top > g.r2 || !keys.length) return 0;
  for (let r = top; r <= g.r2; r++) {
    const cells = [];
    for (let k = g.c1; k <= g.c2; k++) { const cl = sh.get(r, k); cells.push(cl ? { f: cl.f, v: cl.v, s: cl.s } : null); }
    const p = sh.rows.get(r);
    rows.push({ r, keys: keys.map((k) => sh.value(r, k.c)), cells, filtered: !!(p && p.filtered) });
  }
  const cmp = (a, b) => {
    for (let i = 0; i < keys.length; i++) {
      const x = a.keys[i], y = b.keys[i], d = rank(x) - rank(y) || (rank(x) ? 0 : (keys[i].desc ? -1 : 1) * compare(x, y));
      if (d) return d;
    }
    return a.r - b.r;
  };
  rows.sort(cmp);
  if (rows.every((x, i) => x.r === top + i)) return 0;
  wb.batch(() => {
    wb.clear(sh, top, g.c1, g.r2, g.c2, 'all');
    rows.forEach((row, i) => {
      const r = top + i, dr = r - row.r;
      setFiltered(sh, r, row.filtered);
      row.cells.forEach((cl, j) => {
        if (!cl) return;
        const cc = g.c1 + j;
        if (cl.f) wb.setFormula(sh, r, cc, dr ? wb.shiftFormula(cl.f, dr, 0) : cl.f, { lenient: true });
        else if (cl.v !== null && cl.v !== undefined) wb.setValue(sh, r, cc, cl.v);
        if (cl.s) sh.ensure(r, cc).s = cl.s;
      });
    });
  });
  return rows.length;
}

export function setFiltered(sh, r, on) {
  if (on) { sh.rowProp(r).filtered = true; return; }
  const p = sh.rows.get(r);
  if (!p) return;
  delete p.filtered;
  if (!Object.keys(p).length) sh.rows.delete(r);
}

/** A first row of text (every filled cell) over a row that holds a number, a date or a formula somewhere, or a bold one. */
export function guessHeader(wb, sh, g) {
  if (g.r2 <= g.r1) return false;
  let any = false, bold = true;
  for (let c = g.c1; c <= g.c2; c++) {
    const v = sh.value(g.r1, c);
    if (v === null || v === undefined || v === '') continue;
    if (typeof v !== 'string') return false;
    any = true;
    const cell = sh.get(g.r1, c);
    if (!(cell && wb.style(cell.s).b)) bold = false;
  }
  if (!any) return false;
  if (bold) return true;
  for (let r = g.r1 + 1; r <= Math.min(g.r2, g.r1 + 20); r++) for (let c = g.c1; c <= g.c2; c++) {
    const v = sh.value(r, c), cell = sh.get(r, c);
    if ((v !== null && v !== undefined && v !== '' && typeof v !== 'string') || (cell && cell.f !== undefined)) return true;
  }
  return false;
}

/** The texts column c shows in g (under the header), distinct, A to Z, blanks last. */
export function distinct(wb, sh, g, c, header, limit = 500) {
  const seen = new Set();
  for (let r = g.r1 + (header ? 1 : 0); r <= g.r2 && seen.size < limit; r++) seen.add(cellText(wb, sh, r, c));
  return [...seen].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

/** Hide the rows of g (under the header) whose column c fails spec; rows already hidden by a filter stay hidden.
 *  spec: { values: Set of shown texts or null for any, op: an ai-ops OPS condition or '' for none, value }. */
export function filterRange(wb, sh, g, c, spec, header) {
  let shown = 0, total = 0;
  for (let r = g.r1 + (header ? 1 : 0); r <= g.r2; r++) {
    total++;
    const p = sh.rows.get(r);
    if (p && p.filtered) continue;
    const okValue = !spec.values || spec.values.has(cellText(wb, sh, r, c));
    const okCond = !spec.op || passes(sh.value(r, c), spec.op, spec.value, wb.locale);
    if (okValue && okCond) shown++; else setFiltered(sh, r, true);
  }
  return { shown, total };
}
