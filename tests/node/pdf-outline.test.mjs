// Bookmarks (pdf/js/core/outline.js): read from a pdf.js document (named destinations too), written as /Outlines with the
// vendored pdf-lib and read back, entries of a deleted page dropped (their own entries move up), and the edits.
// Run with: node --test tests/node/pdf-outline.test.mjs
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
vm.runInContext(readFileSync(path.join(ROOT, 'pdf/js/core/outline.js'), 'utf8'), ctx);
const O = ctx.SlopPdfOutline, L = ctx.PDFLib, VArray = vm.runInContext('Array', ctx); // pdf-lib checks arrays of its own realm
const plain = (x) => JSON.parse(JSON.stringify(x));
const shape = (items) => items.map((it) => [it.title, it.pid, shape(it.kids || [])]);

const TREE = () => [
  { id: 'a', title: 'Chapter 1', pid: 'p0', kids: [
    { id: 'b', title: 'Part 1.1', pid: 'p1', kids: [{ id: 'c', title: 'Läsa mer', pid: 'p2', kids: [] }] }] },
  { id: 'd', title: 'Chapter 2', pid: 'p2', kids: [] },
];

/** The /Outlines of saved bytes as [title, page index, kids]. */
async function readBack(bytes) {
  const doc = await L.PDFDocument.load(bytes), N = (k) => L.PDFName.of(k), refs = doc.getPages().map((p) => p.ref.toString());
  const root = doc.catalog.lookup(N('Outlines'));
  if (!root) return null;
  const walk = (ref) => {
    const out = [];
    for (let r = ref; r; ) {
      const d = doc.context.lookup(r), dest = d.lookup(N('Dest'));
      out.push([d.lookup(N('Title')).decodeText(), dest ? refs.indexOf(dest.get(0).toString()) : null, d.get(N('First')) ? walk(d.get(N('First'))) : []]);
      r = d.get(N('Next'));
    }
    return out;
  };
  return { list: walk(root.get(N('First'))), count: root.lookup(N('Count')).asNumber() };
}
async function save(items, pids) {
  const out = await L.PDFDocument.create(), refs = {};
  pids.forEach((pid) => { refs[pid] = out.addPage(VArray.of(200, 200)).ref; });
  const n = O.write(L, out, items, (pid) => refs[pid] || null);
  return { bytes: await out.save(), n };
}

test('writes a three-level outline that reads back with its titles and pages', async () => {
  const { bytes, n } = await save(TREE(), ['p0', 'p1', 'p2']);
  assert.equal(n, 4);
  const r = await readBack(bytes);
  assert.deepEqual(plain(r.list), [['Chapter 1', 0, [['Part 1.1', 1, [['Läsa mer', 2, []]]]]], ['Chapter 2', 2, []]]);
  assert.equal(r.count, 4);
});

test('the pages follow their new order, and a deleted page takes its entries with it while theirs move up', async () => {
  const { bytes } = await save(TREE(), ['p2', 'p0']); // p1 deleted, p2 moved first
  assert.deepEqual(plain((await readBack(bytes)).list), [['Chapter 1', 1, [['Läsa mer', 0, []]]], ['Chapter 2', 0, []]]);
  const none = await save(TREE(), ['px']);
  assert.equal(none.n, 0);
  assert.equal(await readBack(none.bytes), null, 'no outline at all when no entry has a page');
});

test('reads a pdf.js outline: explicit and named destinations, entries with no page dropped', async () => {
  const pageRef = (i) => ({ num: 10 + i, gen: 0 });
  const doc = {
    getOutline: async () => [
      { title: ' Intro ', dest: [pageRef(0), { name: 'XYZ' }], items: [{ title: 'Named', dest: 'sec2', items: [] }] },
      { title: 'Broken', dest: 'nowhere', items: [] },
      { title: 'By index', dest: [2], items: [] },
    ],
    getDestination: async (n) => (n === 'sec2' ? [pageRef(1)] : null),
    getPageIndex: async (ref) => ref.num - 10,
  };
  const items = await O.read(doc, ['f.0', 'f.1', 'f.2']);
  assert.deepEqual(plain(shape(items)), [['Intro', 'f.0', [['Named', 'f.1', []]]], ['By index', 'f.2', []]]);
  assert.deepEqual(plain(await O.read({ getOutline: async () => null }, [])), []);
});

test('edits: add after, rename, move up, down, in and out, remove', () => {
  const t = TREE();
  assert.equal(O.add(t, { id: 'e', title: 'New', pid: 'p1', kids: [] }, 'a'), true);
  assert.deepEqual(plain(t.map((x) => x.id)), ['a', 'e', 'd']);
  assert.equal(O.rename(t, 'e', '  Named  '), true); assert.equal(O.find(t, 'e').it.title, 'Named');
  assert.equal(O.rename(t, 'e', '  '), false);
  assert.equal(O.move(t, 'a', 'up'), false);
  assert.equal(O.move(t, 'd', 'up'), true); assert.deepEqual(t.map((x) => x.id), ['a', 'd', 'e']);
  assert.equal(O.move(t, 'd', 'in'), true); assert.deepEqual(t.map((x) => x.id), ['a', 'e']);
  assert.deepEqual(t[0].kids.map((x) => x.id), ['b', 'd']);
  assert.equal(O.move(t, 'c', 'out'), true); assert.deepEqual(t[0].kids.map((x) => x.id), ['b', 'c', 'd']);
  assert.deepEqual(plain(O.flat(t).map((x) => x.it.id + x.depth)), ['a0', 'b1', 'c1', 'd1', 'e0']);
  assert.equal(O.remove(t, 'b'), true); assert.equal(O.find(t, 'b'), null);
  O.remap(t, (pid) => (pid === 'p2' ? 'q2' : null));
  assert.equal(O.find(t, 'c').it.pid, 'q2');
});
