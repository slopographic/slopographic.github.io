// Slop Tables: the XLSX style part. Alignment, text and fill colours and borders reach xl/styles.xml, each font, fill and
// border is written once, and a template's centred header row is still centred in the exported file (no browser).
// Run: node --test tests/node/tables-xlsx-styles.test.mjs
// Covers: tables/js/io/xlsx-styles.js, tables/js/io/xlsx.js
import './tables-dom-shim.mjs';
import './tables-i18n-en.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Workbook } from '../../tables/js/engine/index.js';
import { toXlsx } from '../../tables/js/io/xlsx.js';
import { StyleTable, argb } from '../../tables/js/io/xlsx-styles.js';
import { readZip, readText } from '../../shared/office/zip.js';

test('argb turns a 6-digit colour into SpreadsheetML ARGB and refuses anything else', () => {
  assert.equal(argb('#3366aa'), 'FF3366AA');
  assert.equal(argb('red'), '');
  assert.equal(argb(undefined), '');
});

test('the style table deduplicates fonts, fills and borders and writes alignment', () => {
  const st = new StyleTable();
  assert.equal(st.xf({}), 0);
  const a = st.xf({ al: 'c', b: true }), b = st.xf({ b: true, al: 'c' });
  assert.equal(a, b);
  const fill1 = st.xf({ bg: '#ffeecc' }), fill2 = st.xf({ bg: '#ffeecc', bd: 'trbl' });
  assert.notEqual(fill1, fill2);
  assert.equal(st.xfs[fill1].fill, st.xfs[fill2].fill);
  assert.equal(st.xf({ bd: 'lbrt' }), st.xf({ bd: 'trbl' }));   // the sides in any order are one border
  const xml = st.xml();
  assert.match(xml, /<alignment horizontal="center"\/>/);
  assert.match(xml, /<fills count="3">.*<patternFill patternType="solid"><fgColor rgb="FFFFEECC"\/>/);
  assert.match(xml, /<borders count="2">/);
  assert.match(xml, /<left style="thin">/);
  assert.equal((xml.match(/<fgColor rgb="FFFFEECC"\/>/g) || []).length, 1);
});

test('a workbook with alignment, colours and borders exports them on its cells', async () => {
  const wb = new Workbook(), sh = wb.sheets[0];
  wb.input(sh, 0, 0, 'Head'); wb.input(sh, 1, 0, '12'); wb.input(sh, 2, 0, 'x');
  sh.get(0, 0).s = wb.styleId({ b: true, al: 'c', bg: '#dcecfb' });
  sh.get(1, 0).s = wb.styleId({ fg: '#c0392b', bd: 'tb' });
  const files = await readZip(await toXlsx(wb));
  const styles = readText(files, 'xl/styles.xml'), sheet = readText(files, 'xl/worksheets/sheet1.xml');
  assert.match(styles, /<alignment horizontal="center"\/>/);
  assert.match(styles, /<fgColor rgb="FFDCECFB"\/>/);
  assert.match(styles, /<color rgb="FFC0392B"\/>/);
  assert.match(styles, /<top style="thin">/);
  const sOf = (ref) => Number((new RegExp(`<c r="${ref}" s="(\\d+)"`).exec(sheet) || [])[1] || 0);
  assert.ok(sOf('A1') > 0 && sOf('A2') > 0 && sOf('A1') !== sOf('A2'));
  assert.equal(sOf('A3'), 0);
});

test('the Invoice template keeps its centred header row A8:F8 in the XLSX export', async () => {
  const { buildWorkbook, builtinById } = await import('../../tables/js/templates/index.js');
  const wb = buildWorkbook(builtinById('invoice'));
  const files = await readZip(await toXlsx(wb));
  const styles = readText(files, 'xl/styles.xml'), sheet = readText(files, 'xl/worksheets/sheet1.xml');
  const s = Number((/<c r="A8" s="(\d+)"/.exec(sheet) || [])[1]);
  const xf = [...styles.matchAll(/<xf numFmtId[^>]*?(?:\/>|>.*?<\/xf>)/g)].map((m) => m[0]).slice(1)[s];   // cellXfs (after the one cellStyleXfs)
  assert.match(xf, /<alignment horizontal="center"\/>/);
});
