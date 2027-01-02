// Links added in Slop PDF (pdf/js/io/export-links.js): only http, https and mailto addresses are kept (javascript: is
// refused), and a link is written as /Link with /A /URI or /Dest [page /Fit] to the output page it names, with no border.
// Run with: node --test tests/node/pdf-links.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ctx = { console };
ctx.window = ctx; ctx.self = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(path.join(ROOT, 'vendor/pdf-lib/pdf-lib.min.js'), 'utf8'), ctx);
vm.runInContext(readFileSync(path.join(ROOT, 'pdf/js/io/export-links.js'), 'utf8'), ctx);
const K = ctx.SlopPdfLinks, L = ctx.PDFLib, VArray = vm.runInContext('Array', ctx);

test('safeUrl keeps web and mail addresses and refuses the rest', () => {
  assert.equal(K.safeUrl('https://slopographic.com/pdf?a=1#x'), 'https://slopographic.com/pdf?a=1#x');
  assert.equal(K.safeUrl(' http://example.org '), 'http://example.org');
  assert.equal(K.safeUrl('www.example.org/cv'), 'https://www.example.org/cv');
  assert.equal(K.safeUrl('anna@example.se'), 'mailto:anna@example.se');
  assert.equal(K.safeUrl('mailto:anna@example.se'), 'mailto:anna@example.se');
  for (const bad of ['javascript:alert(1)', 'JavaScript:void(0)', 'data:text/html,hi', 'file:///etc/passwd', 'example.org', 'http://', 'https://a b', '', null, 'vbscript:x'])
    assert.equal(K.safeUrl(bad), null, String(bad));
});

test('writes a URI link and a page link that points at the page given, and nothing for a link that goes nowhere', async () => {
  const out = await L.PDFDocument.create(), a = out.addPage(VArray.of(300, 200)), b = out.addPage(VArray.of(300, 200));
  const g = { x0: 0, y0: 0, W: 300, H: 200 }, refs = { pA: a.ref, pB: b.ref };
  const refOf = (pid) => refs[pid] || null;
  assert.equal(K.write(L, out, a, { cx: 50, cy: 20, w: 60, h: 10, url: 'www.example.org' }, g, refOf), true);
  assert.equal(K.write(L, out, a, { cx: 150, cy: 100, w: 40, h: 20, pid: 'pB' }, g, refOf), true);
  assert.equal(K.write(L, out, a, { cx: 150, cy: 100, w: 40, h: 20, url: 'javascript:alert(1)' }, g, refOf), false);
  assert.equal(K.write(L, out, a, { cx: 150, cy: 100, w: 40, h: 20, pid: 'gone' }, g, refOf), false);
  const back = await L.PDFDocument.load(await out.save()), N = (k) => L.PDFName.of(k), p0 = back.getPages()[0], p1 = back.getPages()[1];
  const annots = p0.node.Annots().asArray().map((r) => back.context.lookup(r));
  assert.equal(annots.length, 2);
  assert.equal(annots[0].lookup(N('Subtype')).asString(), '/Link');
  assert.deepEqual([...annots[0].lookup(N('Rect')).asArray().map((n) => n.asNumber())], [20, 175, 80, 185]);
  assert.deepEqual([...annots[0].lookup(N('Border')).asArray().map((n) => n.asNumber())], [0, 0, 0]);
  assert.equal(annots[0].lookup(N('A')).lookup(N('URI')).decodeText(), 'https://www.example.org');
  const dest = annots[1].lookup(N('Dest'));
  assert.equal(dest.get(0).toString(), p1.ref.toString());
  assert.equal(dest.get(1).asString(), '/Fit');
});
