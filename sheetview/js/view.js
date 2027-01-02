/* Slop Sheets viewer: draws the open file's sheet tabs, the grid and the status line from the store (the file tabs are
 * tabs.js).
 * createView(store, els, appearance) → { render(), grid }. Clicks go back to the store, which the render reads. */
import { mountGrid, colName } from '../../shared/sheets/table.js';
import { describeSort, isActiveFilter } from '../../shared/sheets/query.js';
import { openFilter } from './filter-ui.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const t = (k, v) => (window.SlopI18n ? window.SlopI18n.t(k, v) : k);

export function createView(store, els, appearance) {
  const grid = mountGrid(els.grid, { sortable: true, onSort: (col) => store.cycleSort(col), style: appearance.style, palette: appearance.palette, emptyText: t('sheetview.view.empty_sheet') });
  let shownKey = null;

  // The sheet strip is the suite's view tabs (SlopTabs, shared/ui/tabs.js): one Tab stop, arrow keys, Home and End. The
  // open files are the document tabs in tabs.js.
  const sheetStrip = window.SlopTabs ? window.SlopTabs.mount(els.sheets, { panel: () => null, select: (name) => store.selectSheet(Number(name)) }) : null;
  let sheetsKey = '';
  function sheetTabs(d) {
    els.sheets.hidden = !d;
    const key = d ? d.id + '\n' + d.sheets.map((s) => s.name).join('\n') : '';
    if (key !== sheetsKey) {   // a new file or sheet list: new buttons (the same list keeps its buttons, and the focus)
      sheetsKey = key;
      const focused = els.sheets.contains(document.activeElement);
      els.sheets.replaceChildren(...(d ? d.sheets : []).map((s, i) => {
        const b = el('button', 'sv-sheettab', s.name);
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.dataset.view = String(i);
        b.title = t('sheetview.view.sheet_title', { name: s.name, rows: t('sheetview.view.rows', { n: s.height }), cols: t('sheetview.view.columns', { n: s.width }) });
        if (!sheetStrip) b.addEventListener('click', () => store.selectSheet(i));
        return b;
      }));
      if (focused && d) requestAnimationFrame(() => { const on = els.sheets.children[d.sheet]; if (on) on.focus(); });
    }
    if (!d) return;
    [...els.sheets.children].forEach((b, i) => { b.classList.toggle('on', i === d.sheet); if (!sheetStrip) b.setAttribute('aria-selected', String(i === d.sheet)); });
    if (sheetStrip) sheetStrip.show(String(d.sheet));
  }

  /** Counts leave out the header row (v.head), which always shows. */
  function status(sheet, order, v) {
    const filters = [...v.filters.values()].filter(isActiveFilter).length;
    const parts = [], total = sheet.height - v.head, shown = order.length - v.head;
    parts.push(shown === total ? t('sheetview.view.rows', { n: total }) : t('sheetview.view.rows_of', { shown, total }));
    if (filters) parts.push(t('sheetview.view.filters_on', { n: filters }));
    const sort = describeSort(v.sort, colName);
    if (sort) parts.push(sort);
    return parts.join(' · ');
  }

  function render() {
    const d = store.doc();
    els.empty.hidden = !!d;
    els.view.hidden = !d;
    sheetTabs(d);
    if (!d) { els.name.textContent = ''; els.status.textContent = ''; els.clear.disabled = true; return; }
    const sheet = store.sheet(), v = store.view(), order = store.order();
    const key = `${d.id}:${d.sheet}`;
    const changedSheet = key !== shownKey;
    shownKey = key;
    els.name.textContent = d.fileName;
    els.clear.disabled = !v.sort && ![...v.filters.values()].some(isActiveFilter);
    els.status.textContent = `${sheet.name} · ${status(sheet, order, v)}`;
    grid.update({
      sheet, order, head: v.head, sort: v.sort, filtered: new Set([...v.filters.keys()].filter((c) => isActiveFilter(v.filters.get(c)))),
      onFilter: (col, btn) => openFilter(btn, { sheet, col, spec: store.filterOf(col), onApply: (f) => store.setFilter(col, f), head: v.head }),
      resetScroll: changedSheet,
    });
  }

  return {
    render,
    grid,
    /** Restyle the table at once (the header choices). */
    restyle(a) { grid.update({ style: a.style, palette: a.palette }); },
  };
}
