/* Slop Tables: cell formats beyond bold, italic and the number format: horizontal alignment, text colour, fill colour
   (the shared colour picker, shared/color/picker.js, in a SlopUI dialog) and borders. Style keys: al 'l' | 'c' | 'r',
   fg and bg '#rrggbb', bd the sides with a line ('t', 'r', 'b', 'l'). The grid paints them (grid.js), the XLSX export
   writes them (io/xlsx-styles.js). Every change is one undo step. */
import { S, sheet, range, redraw, toast } from './state.js';
import { transact, rectScope } from './history.js';
import { applyStyle, activeStyle } from './actions.js';
import { t } from '../i18n.js';

export const PALETTE = ['#000000', '#5f6368', '#c0392b', '#d35400', '#b7950b', '#1e8449', '#117a65', '#1f618d', '#6c3483', '#ffffff', '#fadbd8', '#fdebd0', '#fcf3cf', '#d5f5e3', '#d6eaf8', '#e8daef'];
const BORDER_LIMIT = 20000;

export const setAlign = (al) => applyStyle({ al });

/** The sides of cell (r, c) that a border kind draws in the range: 'all' every side, 'outer' the range's edge. */
export function borderSides(kind, g, r, c) {
  if (kind === 'all') return 'trbl';
  if (kind !== 'outer') return '';
  return (r === g.r1 ? 't' : '') + (c === g.c2 ? 'r' : '') + (r === g.r2 ? 'b' : '') + (c === g.c1 ? 'l' : '');
}
/** Borders on the selection: 'all', 'outer' (adds the edge, keeps the lines inside) or 'none' (removes every line). */
export function setBorders(kind) {
  const g = range(), sh = sheet(), wb = S.wb;
  if ((g.r2 - g.r1 + 1) * (g.c2 - g.c1 + 1) > BORDER_LIMIT) { toast(t('tables.toast.borders_too_large', { n: BORDER_LIMIT.toLocaleString() })); return; }
  transact(() => wb.batch(() => {
    for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) {
      const add = borderSides(kind, g, r, c), cell = kind === 'none' ? sh.get(r, c) : sh.ensure(r, c);
      if (!cell || (kind === 'outer' && !add)) continue;
      const have = wb.style(cell.s).bd || '';
      const bd = kind === 'none' ? '' : 'trbl'.split('').filter((s) => have.includes(s) || add.includes(s)).join('');
      cell.s = wb.patchStyle(cell.s, { bd: bd || undefined });
    }
  }), rectScope(g));
  redraw();
}

/** Text colour (key 'fg') or fill colour ('bg') for the selection, picked in a dialog. Resolves once it closes. */
export function colorDialog(key) {
  const cur = activeStyle()[key] || (key === 'bg' ? '#ffffff' : '#000000');
  let value = cur;
  const body = document.createElement('div');
  body.className = 'tb-color';
  const P = window.SlopColorPicker;
  if (P) body.append(P.create({ value: cur, alpha: false, palette: PALETTE, onChange: (hex) => { value = hex; } }).el);
  else {   // without the shared picker (the offline single file): the browser's own
    const inp = Object.assign(document.createElement('input'), { type: 'color', value: cur });
    inp.setAttribute('aria-label', t(key === 'bg' ? 'tables.color.fill' : 'tables.color.text'));
    inp.addEventListener('input', () => { value = inp.value; });
    body.append(inp);
  }
  return new Promise((res) => window.SlopUI.dialog({
    title: t(key === 'bg' ? 'tables.color.fill' : 'tables.color.text'), body, cls: 'tb-color-dlg',
    buttons: [
      { label: t(key === 'bg' ? 'tables.color.no_fill' : 'tables.color.automatic'), act: () => applyStyle({ [key]: undefined }) },
      { label: t('menu.cancel') },
      { label: t('menu.ok'), primary: true, act: () => applyStyle({ [key]: /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined }) },
    ],
    onClose: () => res(),
  }));
}

/** A text colour that reads on a fill (dark text on a light fill and light on a dark one), for a cell with a fill only. */
export function inkOn(bg) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(bg || '');
  if (!m) return '';
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#000000' : '#ffffff';
}
/** The CSS a cell div gets for its fill, text colour and border lines (inset shadows, so the size does not change). */
export function cellPaint(st) {
  const out = {};
  if (st.bg) { out.background = st.bg; out.color = st.fg || inkOn(st.bg); } else if (st.fg) out.color = st.fg;
  const bd = st.bd || '', ink = 'var(--g-text)';
  const sh = [bd.includes('t') && `inset 0 1px 0 0 ${ink}`, bd.includes('b') && `inset 0 -1px 0 0 ${ink}`, bd.includes('l') && `inset 1px 0 0 0 ${ink}`, bd.includes('r') && `inset -1px 0 0 0 ${ink}`].filter(Boolean);
  if (sh.length) out.boxShadow = sh.join(', ');
  return out;
}
