// Covers: 404.html, offline.html, shared/nav/notfound.js
// The 404 page and the offline page. GitHub Pages serves 404.html at the missing address
// and the service worker serves offline.html at any page it has no copy of, so a relative script path resolves under that
// address (/de/pdf/old/shared/theme/theme.js) and 404s: no theme, no language. Every asset is root-absolute, the words
// are in the shared tables (English and Swedish) and the colours follow the theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const keysOf = (f) => new Set([...read(f).matchAll(/^\s*'([a-z0-9_.-]+)':/gim)].map((m) => m[1]));

for (const page of ['404.html', 'offline.html']) {
  const html = read(page);
  test(`${page}: every script, stylesheet and icon is root-absolute`, () => {
    const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)="([^"]+)"/gi)].map((m) => m[1]);
    assert.ok(refs.includes('/shared/theme/theme.js') && refs.includes('/shared/i18n/i18n.js'), 'loads the theme and the language');
    for (const r of refs) assert.match(r, /^\//, `${page}: ${r} resolves under the missing address`);
  });
  test(`${page}: the words are marked, and each key is in the English and Swedish tables`, () => {
    const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(keys.length >= 2);
    const en = keysOf('shared/i18n/strings.js'), sv = keysOf('shared/i18n/sv.js');
    for (const k of keys) { assert.ok(en.has(k), `${k} in strings.js`); assert.ok(sv.has(k), `${k} in sv.js`); }
    assert.ok(/<h1 data-i18n=/.test(html), 'the heading is translated');
  });
  test(`${page}: the colours come from the chosen theme`, () => {
    const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
    for (const m of css.matchAll(/#[0-9a-f]{3,8}\b/gi)) assert.ok(/var\(--sl-[a-z-]+, *$/.test(css.slice(0, m.index)), `${page}: ${m[0]} is a fallback of a --sl- token`);
  });
}

test('a missing address searches the apps for its words; a missing file stays a 404', () => {
  const { search } = createRequire(import.meta.url)('../../shared/nav/notfound.js');
  assert.equal(search('/kalender'), 'kalender');
  assert.equal(search('/sv/sl%C3%A5-ihop-pdf/'), 'slå ihop pdf');
  assert.equal(search('/qr'), 'qr');
  assert.equal(search('/pdf/old%3Cb%3E'), 'pdf old b');
  for (const p of ['/', '/img/x.png', '/shared/gone.js', '/404.html', '/%E0%A4%A']) assert.equal(search(p), '', p);
  assert.ok(read('404.html').includes('src="/shared/nav/notfound.js"'));
});
