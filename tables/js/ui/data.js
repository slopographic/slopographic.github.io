/* Slop Tables: the Data menu and the column header's sort and filter rows. The range is the selection when it is more
 * than one cell, else the block of filled cells around the active cell (objects/region.js); whether its first row is a
 * header is guessed (data-ops.js) and the Sort range dialog lets the person say. Filter hides the rows whose column fails
 * a value list and a condition; Clear filter shows them again. Each action is one undo step. */
import { S, sheet, range, redraw, toast } from './state.js';
import { transact } from './history.js';
// a sort or a filter changes the range's cells and its rows' filter flags: the step keeps just those (history-scope.js)
const scopeOf = (g) => ({ cells: [g], rows: [g.r1, g.r2] });
import { sortRange, guessHeader, distinct, filterRange } from './data-ops.js';
import { OPS, clearFilter, filteredCount } from './ai-ops.js';
import { currentRegion } from '../objects/region.js';
import { colName, rangeText, MAX_ROWS, MAX_COLS } from '../engine/refs.js';
import { t } from '../i18n.js';

const MAX_KEYS = 3;

/** The range to act on: the region around the active cell (or, with whole columns selected, around the first filled cell
 *  of column c, so a sort from a column header moves whole rows of the table), or a selection of more than one cell. */
export function target(c = S.sel.c) {
  const g = range(), sh = sheet();
  if (g.r1 === g.r2 && g.c1 === g.c2) return currentRegion(sh, g.r1, g.c1);
  if (g.r1 === 0 && g.r2 === MAX_ROWS - 1) {
    const u = sh.usedRange(false);
    if (!u) return null;
    for (let r = u.r1; r <= u.r2; r++) { const v = sh.value(r, c); if (v !== null && v !== undefined && v !== '') return currentRegion(sh, r, c); }
    return null;
  }
  if (g.c2 === MAX_COLS - 1) {
    const u = sh.usedRange(false);
    if (!u) return null;
    return { r1: Math.max(g.r1, u.r1), c1: Math.max(g.c1, u.c1), r2: g.r2 === MAX_ROWS - 1 ? u.r2 : g.r2, c2: g.c2 === MAX_COLS - 1 ? u.c2 : g.c2 };
  }
  return g;
}
const tooSmall = (g) => !g || g.r2 <= g.r1;

/** Sort the range by column c (default: the active cell's) A to Z, or Z to A. */
export function sortBy(desc, c = S.sel.c) {
  const g = target(c), sh = sheet();
  if (tooSmall(g)) { toast(t('tables.toast.nothing_to_sort')); return 0; }
  const n = transact(() => sortRange(S.wb, sh, g, [{ c: Math.min(Math.max(c, g.c1), g.c2), desc }], { header: guessHeader(S.wb, sh, g) }), scopeOf(g));
  redraw();
  return n;
}

const colLabel = (sh, g, c, header) => {
  const name = header ? String(sh.value(g.r1, c) ?? '').trim() : '';
  return name ? `${colName(c)} (${name})` : t('tables.sort.column', { col: colName(c) });
};

/** Data ▸ Sort range…: the range, a header-row check box and up to three keys, each A to Z or Z to A. */
export function sortDialog() {
  const g = target(), sh = sheet(), ui = window.SlopUI, el = ui.el;
  if (tooSmall(g)) { toast(t('tables.toast.nothing_to_sort')); return null; }
  const head = el('input', { type: 'checkbox' });
  head.checked = guessHeader(S.wb, sh, g);
  const keysBox = el('div', { class: 'sort-keys' });
  const cols = () => Array.from({ length: g.c2 - g.c1 + 1 }, (_, i) => [String(g.c1 + i), colLabel(sh, g, g.c1 + i, head.checked)]);
  const rows = [];
  for (let i = 0; i < MAX_KEYS; i++) {
    const col = ui.select([...(i ? [['', t('tables.sort.none')]] : []), ...cols()], i ? '' : String(Math.min(Math.max(S.sel.c, g.c1), g.c2)));
    const dir = ui.select([['asc', t('tables.sort.asc')], ['desc', t('tables.sort.desc')]], 'asc');
    col.setAttribute('aria-label', t(i ? 'tables.sort.then' : 'tables.sort.by')); dir.setAttribute('aria-label', t('tables.sort.order'));
    rows.push({ col, dir });
    keysBox.append(el('div', { class: 'sort-key' }, ui.field(t(i ? 'tables.sort.then' : 'tables.sort.by'), col), dir));
  }
  head.addEventListener('change', () => rows.forEach(({ col }, i) => { const v = col.value; col.replaceChildren(...[...(i ? [['', t('tables.sort.none')]] : []), ...cols()].map(([k, l]) => el('option', { value: k }, l))); col.value = v; }));
  const body = el('div', { class: 'sort-dlg-body' }, el('label', { class: 'sort-head' }, head, ' ', t('tables.sort.header')), keysBox);
  return new Promise((res) => ui.dialog({
    title: t('tables.sort.title', { range: rangeText(g.r1, g.c1, g.r2, g.c2) }), body, cls: 'sort-dlg',
    buttons: [{ label: t('menu.cancel') }, { label: t('tables.sort.ok'), primary: true, act: () => {
      const keys = rows.filter((x) => x.col.value !== '').map((x) => ({ c: Number(x.col.value), desc: x.dir.value === 'desc' }));
      const n = transact(() => sortRange(S.wb, sh, g, keys, { header: head.checked }), scopeOf(g));
      redraw();
      res(n);
    } }],
    onClose: (ok) => { if (!ok) res(null); },
  }));
}

/** Filter by column c (default: the active cell's): a list of its values to keep, and an optional condition. */
export function filterDialog(c = S.sel.c) {
  const g = target(c), sh = sheet(), ui = window.SlopUI, el = ui.el;
  if (tooSmall(g)) { toast(t('tables.toast.nothing_to_sort')); return null; }
  c = Math.min(Math.max(c, g.c1), g.c2);
  const header = guessHeader(S.wb, sh, g), values = distinct(S.wb, sh, g, c, header);
  const boxes = values.map((v) => { const b = el('input', { type: 'checkbox' }); b.checked = true; b.dataset.v = v; return el('label', { class: 'flt-item' }, b, ' ', v === '' ? t('tables.filter.blank') : v); });
  const op = ui.select([['', t('tables.filter.op_none')], ...OPS.map((o) => [o, t('tables.filter.op_' + o)])], '');
  op.setAttribute('aria-label', t('tables.filter.condition'));
  const val = el('input', { class: 'sui-input', type: 'text', autocomplete: 'off', 'aria-label': t('tables.filter.value') });
  const body = el('div', { class: 'flt-dlg-body' }, el('p', { class: 'flt-h' }, t('tables.filter.values')), el('div', { class: 'flt-list' }, ...boxes),
    el('div', { class: 'flt-cond' }, ui.field(t('tables.filter.condition'), op), ui.field(t('tables.filter.value'), val)));
  return new Promise((res) => ui.dialog({
    title: t('tables.filter.title', { col: colLabel(sh, g, c, header) }), body, cls: 'flt-dlg',
    buttons: [{ label: t('menu.cancel') }, { label: t('tables.filter.ok'), primary: true, act: () => {
      const keep = boxes.map((l) => l.firstChild).filter((b) => b.checked).map((b) => b.dataset.v);
      const spec = { values: keep.length === values.length ? null : new Set(keep), op: op.value, value: val.value };
      if (spec.op && !['is_blank', 'not_blank'].includes(spec.op) && !String(spec.value).trim()) { toast(t('tables.filter.need_value')); return false; }
      const r = transact(() => filterRange(S.wb, sh, g, c, spec, header), scopeOf(g));
      redraw();
      toast(t('tables.toast.filtered', { shown: r.shown, total: r.total }));
      res(r);
    } }],
    onClose: (ok) => { if (!ok) res(null); },
  }));
}

export const hasFilter = () => !!S.wb && filteredCount(sheet()) > 0;   // the menu bar is built before the first workbook opens
export function clearFilters() {
  const n = transact(() => clearFilter(sheet()), { rows: [0, MAX_ROWS - 1] });
  redraw();
  if (n) toast(t('tables.toast.filter_cleared', { n }));
  return n;
}

/** The Data menu's commands (commands.js lists them with the others). */
export const commands = (idle) => [
  { id: 'data.sortAsc', tk: 'data_sort_asc', group: 'data', run: () => sortBy(false), when: idle },
  { id: 'data.sortDesc', tk: 'data_sort_desc', group: 'data', run: () => sortBy(true), when: idle },
  { id: 'data.sortRange', tk: 'data_sort_range', group: 'data', run: () => sortDialog(), when: idle },
  { id: 'data.filter', tk: 'data_filter', group: 'data', run: () => filterDialog(), when: idle },
  { id: 'data.clearFilter', tk: 'data_clear_filter', group: 'data', run: () => clearFilters(), when: () => idle() && hasFilter() },
];
