// The Slop PDF macro step Crop (pdf/js/macro/ops-edit.js OPS.crop, pdf/js/macro/model.js, the page frame of
// pdf/js/macro/frame.js) in a vm context with the vendored pdf-lib, read back with the vendored pdf.js: the margins, as
// the page is shown, become the /CropBox on an upright and a turned page, the /MediaBox stays, a second crop is measured
// from the first, and margins that leave nothing are refused.
// Run with: node --test tests/node/pdf-crop-macro.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const toDataUrl = (s) => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64');
const MACRO_FILES = ['core/watermark', 'macro/pattern', 'macro/model', 'macro/frame', 'macro/text', 'macro/ops-edit', 'macro/ops-draw', 'macro/runner'].map((n) => `pdf/js/${n}.js`);
MACRO_FILES.unshift('shared/watermark/spec.js');   // the watermark's page ranges
MACRO_FILES.unshift('shared/i18n/i18n.js', 'shared/i18n/ui/en.js', 'shared/i18n/ui/en/watermark.js');   // its messages' words

// pdf.js 5 reads a few browser geometry classes when it loads. Node has none, so give it minimal stand-ins: the text
// positions here come from pdf.js's own transform helpers, not from these classes.
if (!globalThis.DOMMatrix) globalThis.DOMMatrix = class DOMMatrix { constructor(init) { [this.a, this.b, this.c, this.d, this.e, this.f] = Array.isArray(init) ? init : [1, 0, 0, 1, 0, 0]; } };
if (!globalThis.ImageData) globalThis.ImageData = class ImageData { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
if (!globalThis.Path2D) globalThis.Path2D = class Path2D {};

// pdf.js runs in this realm (its fake worker is the handler module); pdf-lib and the macro code run in the vm realm.
globalThis.pdfjsWorker = { WorkerMessageHandler: (await import(toDataUrl(read('vendor/pdfjs/pdf.worker.min.js')))).WorkerMessageHandler };
const pdfjs = await import(toDataUrl(read('vendor/pdfjs/pdf.min.js')));

async function load() {
  const ctx = { console, atob: (s) => Buffer.from(s, 'base64').toString('binary') };
  ctx.window = ctx;
  ctx.self = ctx; // pdf-lib's UMD wrapper reads self when it is not a module
  vm.createContext(ctx);
  vm.runInContext(read('vendor/pdf-lib/pdf-lib.min.js'), ctx, { filename: 'pdf-lib.min.js' });
  for (const f of MACRO_FILES) vm.runInContext(read(f), ctx, { filename: f });
  ctx.SlopPdfMacro.text.setLib(pdfjs);
  // Builds a PDF in the vm realm: pages: [{ w, h, rotate, texts: [{ text, x, y, size, font, spacing }] }]
  ctx.makePdf = vm.runInContext(`(async function (pages) {
    var L = PDFLib, doc = await L.PDFDocument.create();
    var helv = await doc.embedFont(L.StandardFonts.Helvetica), times = await doc.embedFont(L.StandardFonts.TimesRoman);
    pages.forEach(function (pg) {
      var p = doc.addPage([pg.w || 300, pg.h || 200]);
      if (pg.rotate) p.setRotation(L.degrees(pg.rotate));
      (pg.texts || []).forEach(function (t) {
        if (t.spacing) p.pushOperators(L.setCharacterSpacing(t.spacing));
        p.drawText(t.text, { x: t.x, y: t.y, size: t.size || 12, font: t.font === 'times' ? times : helv });
      });
    });
    return await doc.save();
  })`, ctx);
  ctx.pageCount = vm.runInContext('(async function (b) { return (await PDFLib.PDFDocument.load(b)).getPageCount(); })', ctx);
  return ctx;
}
const M = (ctx) => ctx.SlopPdfMacro;
const macro = (ctx, steps, extra) => Object.assign({ id: 'test', name: 'Test', pattern: '', auto: 'off', steps: steps.map((s) => {
  const st = M(ctx).newStep(s.type);
  if (s.type === 'addWatermark' && !s.layers) delete st.layers; // a flat watermark step: its own fields are the layer
  return Object.assign(st, s);
}) }, extra || {});


/** Each page's pdf.js view box (the crop) and its /MediaBox (pdf-lib), as plain numbers. */
async function boxes(ctx, bytes) {
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 }).promise, out = [];
  for (let i = 1; i <= doc.numPages; i++) out.push([...(await doc.getPage(i)).view].map((v) => Math.round(v * 100) / 100));
  await doc.destroy();
  const media = await vm.runInContext('(async function (b) { return (await PDFLib.PDFDocument.load(b)).getPages().map(function (p) { var m = p.getMediaBox(); return [m.x, m.y, m.x + m.width, m.y + m.height]; }); })', ctx)(bytes);
  return { view: out, media: JSON.parse(JSON.stringify(media)) };
}

test('the Crop step is a step type with mm margins, and says what it does', async () => {
  const ctx = await load();
  const st = M(ctx).newStep('crop');
  assert.deepEqual([st.top, st.right, st.bottom, st.left, st.pages], [10, 10, 10, 10, '']);
  assert.ok(M(ctx).TYPE_ORDER.includes('crop'));
  assert.equal(M(ctx).stepLabel(Object.assign(st, { top: 5 })), 'Crop 5 / 10 / 10 / 10 mm');
  assert.match(M(ctx).normalizeStep({ type: 'crop', left: -1 }).errors[0], /at least 0/);
});

test('crop: the margins as shown become the CropBox of an upright and a turned page; the MediaBox stays', async () => {
  const ctx = await load();
  const src = await ctx.makePdf([{ w: 300, h: 200, texts: [{ text: 'A', x: 20, y: 150 }] }, { w: 300, h: 200, rotate: 90, texts: [{ text: 'B', x: 20, y: 150 }] }]);
  // 25.4 mm = 72 pt, 12.7 mm = 36 pt, 6.35 mm = 18 pt
  const r = await M(ctx).runMacro(macro(ctx, [{ type: 'crop', top: 25.4, right: 12.7, bottom: 0, left: 6.35 }]), src);
  assert.equal(r.ok, true, r.log.map((l) => l.message).join(' | '));
  assert.match(r.log[0].message, /Cropped 2 pages/);
  const b = await boxes(ctx, r.bytes);
  assert.deepEqual(b.view[0], [18, 0, 264, 128]);
  // turned 90° clockwise: the top of what is seen is the page's left edge, its left is the page's bottom
  assert.deepEqual(b.view[1], [72, 18, 300, 164]);
  assert.deepEqual(b.media, [[0, 0, 300, 200], [0, 0, 300, 200]]);
  // a second crop is measured from the first one's edges
  const again = await M(ctx).runMacro(macro(ctx, [{ type: 'crop', top: 0, right: 0, bottom: 25.4, left: 0, pages: '1' }]), r.bytes);
  assert.deepEqual((await boxes(ctx, again.bytes)).view[0], [18, 72, 264, 128]);
});

test('crop: margins that leave nothing of the page are refused', async () => {
  const ctx = await load();
  const src = await ctx.makePdf([{ w: 300, h: 200 }]);
  const r = await M(ctx).runMacro(macro(ctx, [{ type: 'crop', top: 40, right: 0, bottom: 40, left: 0 }]), src);
  assert.equal(r.ok, false);
  assert.match(r.log.map((l) => l.message).join(' '), /leave nothing/);
});
