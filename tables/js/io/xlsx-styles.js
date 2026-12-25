/* XLSX export: the style part (xl/styles.xml). StyleTable deduplicates the cell formats the workbook uses: bold, italic,
   text colour (fg), fill colour (bg), borders (bd: the sides 't', 'r', 'b', 'l' that have a thin line), horizontal
   alignment (al: 'l', 'c', 'r') and the number format. Fonts, fills and borders are deduplicated on their own, so a
   colour used in many styles is written once. No DOM; tests/node/tables-xlsx-styles.test.mjs. */
import { escAttr, doc } from '../../../shared/office/xml.js';

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const BUILTIN_NF = { General: 0, '0': 1, '0.00': 2, '#,##0': 3, '#,##0.00': 4, '0%': 9, '0.00%': 10 };
const ALIGN = { l: 'left', c: 'center', r: 'right' };
const SIDES = [['l', 'left'], ['r', 'right'], ['t', 'top'], ['b', 'bottom']];
/** '#3366aa' → 'FF3366AA' (the ARGB SpreadsheetML wants), or '' for anything that is not a 6-digit colour. */
export const argb = (hex) => (/^#[0-9a-f]{6}$/i.test(String(hex || '')) ? 'FF' + hex.slice(1).toUpperCase() : '');

/** A small list that hands out the index of each distinct key. */
function pool(first) {
  const keys = [...first], at = new Map(first.map((k, i) => [k, i]));
  return { keys, id(k) { let i = at.get(k); if (i === undefined) { i = keys.push(k) - 1; at.set(k, i); } return i; } };
}

export class StyleTable {
  constructor() {
    this.fonts = pool(['0|0|']);
    this.fills = pool(['none', 'gray125']);
    this.borders = pool(['']);
    this.xfs = [{ nf: 'General', font: 0, fill: 0, border: 0, al: '' }];
    this.index = new Map([['General|0|0|0|', 0]]);
    this.nfs = [];
  }
  nfId(code) {
    if (code === undefined || code === null || code === '') code = 'General';
    if (code in BUILTIN_NF) return BUILTIN_NF[code];
    let i = this.nfs.indexOf(code);
    if (i < 0) i = this.nfs.push(code) - 1;
    return 164 + i;
  }
  /** Index of the cellXfs entry for a style { b, i, nf, fg, bg, bd, al } (0 for the default). */
  xf(st = {}) {
    const nf = st.nf || 'General', fg = argb(st.fg), bg = argb(st.bg);
    const bd = SIDES.map(([s]) => s).filter((s) => String(st.bd || '').includes(s)).join('');
    const font = this.fonts.id(`${st.b ? 1 : 0}|${st.i ? 1 : 0}|${fg}`), fill = bg ? this.fills.id(bg) : 0;
    const border = this.borders.id(bd), al = ALIGN[st.al] ? st.al : '';
    const key = `${nf}|${font}|${fill}|${border}|${al}`;
    let id = this.index.get(key);
    if (id === undefined) { this.nfId(nf); id = this.xfs.length; this.xfs.push({ nf, font, fill, border, al }); this.index.set(key, id); }
    return id;
  }
  xml() {
    const nfs = this.nfs.map((c, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escAttr(c)}"/>`);
    const fonts = this.fonts.keys.map((k) => {
      const [b, i, fg] = k.split('|');
      return `<font>${b === '1' ? '<b/>' : ''}${i === '1' ? '<i/>' : ''}<sz val="11"/>${fg ? `<color rgb="${fg}"/>` : ''}<name val="Calibri"/><family val="2"/></font>`;
    });
    const fills = this.fills.keys.map((k) => (k === 'none' || k === 'gray125' ? `<fill><patternFill patternType="${k}"/></fill>`
      : `<fill><patternFill patternType="solid"><fgColor rgb="${k}"/><bgColor indexed="64"/></patternFill></fill>`));
    const borders = this.borders.keys.map((k) => `<border>${SIDES.map(([s, name]) => (k.includes(s) ? `<${name} style="thin"><color indexed="64"/></${name}>` : `<${name}/>`)).join('')}<diagonal/></border>`);
    const xfs = this.xfs.map((x) => `<xf numFmtId="${this.nfId(x.nf)}" fontId="${x.font}" fillId="${x.fill}" borderId="${x.border}" xfId="0" applyNumberFormat="1" applyFont="1"` +
      `${x.fill ? ' applyFill="1"' : ''}${x.border ? ' applyBorder="1"' : ''}${x.al ? ` applyAlignment="1"><alignment horizontal="${ALIGN[x.al]}"/></xf>` : '/>'}`);
    return doc(`<styleSheet xmlns="${NS_MAIN}">` +
      (nfs.length ? `<numFmts count="${nfs.length}">${nfs.join('')}</numFmts>` : '') +
      `<fonts count="${fonts.length}">${fonts.join('')}</fonts>` +
      `<fills count="${fills.length}">${fills.join('')}</fills>` +
      `<borders count="${borders.length}">${borders.join('')}</borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>` +
      `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  }
}
