// Slop Tables: formula syntax errors carry a code and values (FormulaError.code, .vars), and every code has words in the
// English and Swedish tables (tables.formula.<code>), so the editor's toast is in the chosen language.
// Run: node --test tests/node/tables-formula-errors.test.mjs
// Covers: tables/js/engine/lexer.js, tables/js/engine/parser.js, tables/js/ui/editor.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { parse } from '../../tables/js/engine/index.js';

const ROOT = new URL('../../', import.meta.url);
const words = (code) => {
  const out = {}, window = { SlopI18n: { add: (lang, t) => Object.assign(out, t) } };
  vm.runInNewContext(readFileSync(new URL(`tables/i18n/${code}/app.js`, ROOT), 'utf8'), { window });
  return out;
};
const errOf = (f) => { try { parse(f); } catch (e) { return e; } assert.fail('no error for ' + f); };

const CASES = [
  ['SUM(1', 'missing_paren', {}], ['1+', 'unexpected_end', {}], ['(1', 'expected', { tok: ')' }], ['SUM(1 2)', 'expected_arg', {}],
  ['{1,A1}', 'array_values', {}], ['{1,2', 'missing_brace', {}], ['{1,2;3}', 'array_rows', {}], ['1 2', 'unexpected', { tok: '2' }], ['{1 2}', 'expected_array', {}],
  ['Sheet1!', 'bad_sheet_ref', {}],
  ['', 'empty', {}], ['"abc', 'unterminated', {}], ['1+`', 'bad_char', { ch: '`' }],
];

test('each syntax error has its code and values, and the English message stays', () => {
  for (const [f, code, vars] of CASES) {
    const e = errOf(f);
    assert.equal(e.code, code, f);
    assert.deepEqual(e.vars, vars, f);
    assert.ok(typeof e.pos === 'number' && e.message, f);
  }
});
test('every code the engine throws has words in English and Swedish', () => {
  const src = readFileSync(new URL('tables/js/engine/parser.js', ROOT), 'utf8') + readFileSync(new URL('tables/js/engine/lexer.js', ROOT), 'utf8');
  const codes = new Set([...src.matchAll(/(?:fail|FormulaError)\(.*, '([a-z_]+)'(?:, \{[^}]*\})?\);/g)].map((m) => m[1]));
  assert.ok(codes.size >= 15, [...codes].join(' '));
  const en = words('en'), sv = words('sv');
  for (const c of codes) { assert.ok(en['tables.formula.' + c], 'en ' + c); assert.ok(sv['tables.formula.' + c], 'sv ' + c); }
});
test('the editor shows the coded words, not the bare message', () => {
  const ed = readFileSync(new URL('tables/js/ui/editor.js', ROOT), 'utf8');
  assert.match(ed, /'tables\.formula\.' \+ err\.code/);
  assert.match(ed, /bad_formula', \{ error: formulaError\(err\) \}/);
});
