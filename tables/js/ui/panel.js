/* Slop Tables: the panel on the right (the suite rule, shared/frame/HANDOFF.md). The sheets, templates and functions stay
 * in the sidebar on the left; the panel holds what acts on the selection: its cell format (bold, italic, alignment,
 * colours, borders, number format), sort and filter, and the selected chart or pivot table. Save, the main button, and
 * Download sit in its footer. Every button runs the menus' own commands (commands.js), so the two cannot disagree. The
 * top bar's panel button, View ▸ and Ctrl+Alt+B (view.panel) hide and show it, remembered; its edge resizes it
 * (shared/ui/resize-panel.js). On a phone (720 px and under) it is a bottom sheet whose closed state still shows Save. */
import { S, $, range, sheet, redraw } from './state.js';
import * as cmd from './commands.js';
import * as OBJ from './objects.js';
import { NUMBER_FORMATS } from './numfmt.js';
import { hasFilter } from './data.js';
import { pivotAt } from '../objects/pivot-write.js';
import { rangeText } from '../engine/refs.js';
import { t, onLang } from '../i18n.js';

const PHONE = '(max-width: 720px)', KEY = 'slop-tables-panel';
const ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M15 4.5v15"/></svg>';
let p = null, sheetUi = null, shut = false, drawn = '';
const rows = (list) => list.filter((x) => x && typeof x === 'object');   // a panel menu has no separators
const run = (id) => () => cmd.run(id);

/** What the panel shows now; drawn again only when this changes. */
function signature() {
  const g = range(), pv = pivotAt(sheet(), S.sel.r, S.sel.c);
  return [S.si, g.r1, g.c1, g.r2, g.c2, S.chart || '', pv ? pv.id : '', hasFilter()].join('|');
}
function sections() {
  const g = range(), pv = OBJ.pivotItems(S.sel.r, S.sel.c);
  const out = [
    { key: 'cell', title: t('tables.panel.format'), rows: [[t('tables.panel.selection'), rangeText(g.r1, g.c1, g.r2, g.c2)]], actions: [
      { id: 'tp-bold', label: t('tables.cmd.format_bold'), run: run('format.bold') },
      { id: 'tp-italic', label: t('tables.cmd.format_italic'), run: run('format.italic') },
      { id: 'tp-align', label: t('tables.menu.align'), menu: () => cmd.items(['format.alignLeft', 'format.alignCenter', 'format.alignRight']) },
      { id: 'tp-fg', label: t('tables.cmd.format_text_color'), run: run('format.textColor') },
      { id: 'tp-bg', label: t('tables.cmd.format_fill_color'), run: run('format.fillColor') },
      { id: 'tp-borders', label: t('tables.menu.borders'), menu: () => cmd.items(['format.bordersAll', 'format.bordersOuter', 'format.bordersNone']) },
      { id: 'tp-nf', label: t('tables.app.number_format'), menu: () => cmd.items(NUMBER_FORMATS.map((_, i) => 'format.nf' + i)) },
    ] },
    { key: 'data', title: t('tables.menu.data'), actions: [
      { id: 'tp-sort-asc', label: t('tables.cmd.data_sort_asc'), run: run('data.sortAsc') },
      { id: 'tp-sort-desc', label: t('tables.cmd.data_sort_desc'), run: run('data.sortDesc') },
      { id: 'tp-sort', label: t('tables.cmd.data_sort_range'), run: run('data.sortRange') },
      { id: 'tp-filter', label: t('tables.cmd.data_filter'), run: run('data.filter') },
      { id: 'tp-unfilter', label: t('tables.cmd.data_clear_filter'), run: run('data.clearFilter'), disabled: !hasFilter() },
    ] },
  ];
  if (S.chart) out.push({ key: 'chart', title: t('tables.panel.chart'), actions: rows(OBJ.chartItems(S.chart)).map((it, i) => ({ id: 'tp-chart-' + i, label: it.label, run: it.act })) });
  else if (pv) out.push({ key: 'pivot', title: t('tables.panel.pivot'), actions: rows(pv).map((it, i) => ({ id: 'tp-pivot-' + i, label: it.label, run: it.act })) });
  else out.push({ key: 'insert', title: t('ui.mb.insert'), actions: rows(cmd.menus().Insert).map((it, i) => ({ id: 'tp-ins-' + i, label: it.label, run: it.act, disabled: it.disabled })) });
  return out;
}
function footer() {
  p.footer([{ el: $('btnSave'), primary: true }, { id: 'tp-download', label: t('ui.download'), menu: () => rows(cmd.downloadItems()) }],
    { more: t('tables.panel.title'), onMore: () => sheetUi && sheetUi.toggle() });
}

/** Draws the panel when what it shows changed (the paint calls it on every frame it repaints). */
export function render(force = false) {
  if (!p || !S.wb || (shut && !(sheetUi && sheetUi.isPhone()))) return;   // nothing to show before the first workbook opens
  const sig = signature();
  if (!force && sig === drawn) return;
  drawn = sig;
  p.setTitle(t('tables.panel.title'));
  p.render(sections());
}

export function toggle() {
  if (sheetUi && sheetUi.isPhone()) { sheetUi.toggle(); return; }
  shut = !shut;
  paintShut();
  try { localStorage.setItem(KEY, shut ? 'shut' : 'open'); } catch (e) { /* not kept */ }
  if (!shut) render(true);
  redraw();   // the grid takes the room
}
const app = () => document.querySelector('.app');
function paintShut() { app().classList.toggle('tp-shut', shut); const b = $('btnPanel'); if (b) b.setAttribute('aria-pressed', String(!shut)); }
export const shown = () => !shut;

export function init() {
  const el = $('tPanel');
  if (!el || !window.SlopFramePanel || p) return;
  try { shut = localStorage.getItem(KEY) === 'shut'; } catch (e) { /* not kept */ }
  sheetUi = window.SlopSheet ? SlopSheet.attach({ root: app(), panel: el, side: 'bottom', phone: PHONE, label: t('tables.panel.title') }) : null;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'tb'; btn.id = 'btnPanel'; btn.innerHTML = ICON;
  const words = () => { btn.setAttribute('aria-label', t('tables.panel.toggle')); btn.title = t('tables.panel.toggle'); };
  words();
  btn.addEventListener('click', toggle);
  $('btnSave').before(btn);   // where Save was, before Save moves into the panel's footer
  p = SlopFramePanel.create(el, { title: t('tables.panel.title') });
  footer();
  if (window.SlopResizePanel) {
    SlopResizePanel.attach(el, { app: 'tables', id: 'sheet-panel', edge: 'start', width: 220, min: 190, max: 400, phone: PHONE, label: t('tables.panel.title'),
      apply: (px) => { if (px != null) app().style.setProperty('--tp-w', px + 'px'); redraw(); } });
  }
  paintShut();
  render(true);
  onLang(() => { words(); footer(); render(true); });
}
