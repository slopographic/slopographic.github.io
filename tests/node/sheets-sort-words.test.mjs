// Shared sheets: the status line's sort text and the grid's "no rows match" line come from the shared word tables
// (shared/i18n/ui/<code>/sheets.js) in the page's language, with English where SlopI18n is not loaded.
// Run: node --test tests/node/sheets-sort-words.test.mjs
// Covers: shared/sheets/query.js, shared/sheets/table.js, shared/i18n/ui/en/sheets.js, shared/i18n/ui/sv/sheets.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { describeSort } from '../../shared/sheets/query.js';

const ROOT = new URL('../../', import.meta.url);
const col = (c) => String.fromCharCode(65 + c);
/** The words of one shared table, read the way a page loads it. */
function words(code) {
  const out = {}, window = { SlopI18n: { add: (lang, t) => Object.assign(out, t) } };
  vm.runInNewContext(readFileSync(new URL(`shared/i18n/ui/${code}/sheets.js`, ROOT), 'utf8'), { window });
  return out;
}

test('without SlopI18n the sort text is English', () => {
  assert.equal(describeSort(null, col), '');
  assert.equal(describeSort({ col: 1, dir: 1 }, col), 'Sorted by column B (A to Z)');
  assert.equal(describeSort({ col: 1, dir: -1 }, col), 'Sorted by column B (Z to A)');
});
test('with SlopI18n the sort text is the chosen language\'s', () => {
  const sv = words('sv');
  globalThis.SlopI18n = { has: (k) => k in sv, t: (k, v) => sv[k].replace('{col}', v.col) };
  try {
    assert.equal(describeSort({ col: 1, dir: 1 }, col), 'Sorterad efter kolumn B (A till Ö)');
    assert.equal(describeSort({ col: 2, dir: -1 }, col), 'Sorterad efter kolumn C (Ö till A)');
  } finally { delete globalThis.SlopI18n; }
});
test('the grid reads its "no rows match" line from the shared table, which has it in English and Swedish', () => {
  assert.match(readFileSync(new URL('shared/sheets/table.js', ROOT), 'utf8'), /say\('ui\.sheets\.no_match'\)/);
  for (const code of ['en', 'sv']) for (const k of ['ui.sheets.sorted_asc', 'ui.sheets.sorted_desc', 'ui.sheets.no_match']) assert.ok(words(code)[k], `${code} ${k}`);
});
