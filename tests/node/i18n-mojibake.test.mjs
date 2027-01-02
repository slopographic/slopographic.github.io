// No translation holds UTF-8 that was read as Latin-1 and saved again ("mojibake"): Polish "zobaczyć" was shipped as
// "zobaczyÄ" plus an invisible C1 control character in three apps. Every i18n file is scanned for C1 controls and the
// pairs such a misreading leaves behind (Ã·, Å·, â€).
// Run: node --test tests/node/i18n-mojibake.test.mjs
// Covers: eml/i18n/pl/panel.js, crm/i18n/pl/views.js, watermark/i18n/pl/app.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKIP = new Set(['node_modules', 'vendor', '.git']);
const BAD = /[\u0080-\u009f]|Ã[\u0080-¿]|Å[\u0080-¿]|â€/;

/** Every .js file under a folder named i18n. */
function i18nFiles(dir, inI18n = false, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) i18nFiles(p, inI18n || name === 'i18n', out);
    else if (inI18n && name.endsWith('.js')) out.push(p);
  }
  return out;
}

test('the scan finds the misread pair and a C1 control, and leaves real letters alone', () => {
  assert.ok(BAD.test('aby zobaczyÄ\u0087 szczegóły'));
  assert.ok(BAD.test('Ã©té'));
  for (const fine of ['zobaczyć', 'Ärger', 'Åsa', 'ça', '« » § ©']) assert.equal(BAD.test(fine), false, fine);
});

test('no translation file holds mojibake', () => {
  const files = i18nFiles(ROOT);
  assert.ok(files.length > 500, 'found ' + files.length + ' i18n files');
  const hits = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (BAD.test(line)) hits.push(path.relative(ROOT, f) + ':' + (i + 1));
    });
  }
  assert.deepEqual(hits, []);
});
