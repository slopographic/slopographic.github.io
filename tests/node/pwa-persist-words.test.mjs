// The storage notes of shared/pwa.js (SlopPWA.persistMessage, shown in Slop Drive's sidebar and in Admin) come from the
// shared tables: in English as before, and in the page's language (here Swedish). pwa.js runs in a vm with a bare window.
// Covers: shared/pwa.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withI18n } from './ui-i18n-env.mjs';

const SRC = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'shared', 'pwa.js'), 'utf8');
/** window.SlopPWA in a fresh window, with SlopI18n in lang (or none). */
function load(lang) {
  const ctx = { navigator: {}, location: { href: 'https://example.test/drive/', search: '' }, URLSearchParams, URL, console };
  ctx.window = ctx;
  vm.createContext(ctx);
  if (lang) withI18n(ctx, lang);
  vm.runInContext(SRC, ctx, { filename: 'shared/pwa.js' });
  return ctx.SlopPWA;
}

test('without the tables: the English notes, and nothing for no answer', () => {
  const P = load(null);
  assert.match(P.persistMessage('granted'), /^Kept by the browser/);
  assert.match(P.persistMessage('denied'), /Backup & restore/);
  assert.match(P.persistMessage('unsupported'), /cannot promise/);
  assert.equal(P.persistMessage(null), '');
});

test('in English the tables give the same words', () => {
  const bare = load(null), P = load('en');
  for (const a of ['granted', 'denied', 'unsupported']) assert.equal(P.persistMessage(a), bare.persistMessage(a));
});

test('in Swedish the notes are Swedish', () => {
  const P = load('sv');
  assert.match(P.persistMessage('granted'), /^Sparas av webbläsaren/);
  assert.match(P.persistMessage('denied'), /Säkerhetskopiera och återställ/);
  assert.match(P.persistMessage('unsupported'), /Den här webbläsaren/);
  assert.equal(P.persistMessage('denied').includes('The browser'), false);
});
