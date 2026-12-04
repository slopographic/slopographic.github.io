// File convert: "One file" or "One per file" for a combine conversion, and runs of only some files (a row's Convert,
// Convert selected): the grouping in ui/run.js, the route runner's per-file units, and the catalog's declarations.
// Run: node --test tests/node/convert-each.test.mjs
// Covers: convert/js/core/each.js, convert/js/ui/run.js, convert/js/core/chain-run.js, convert/js/core/catalog.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OUTPUT, eachRun, offersEach, runOpts, shownSpecs } from '../../convert/js/core/each.js';
import { convertAll, runGroups, scopeGroups } from '../../convert/js/ui/run.js';
import { runChain } from '../../convert/js/core/chain-run.js';
import { conversionById, CONVERSIONS } from '../../convert/js/core/catalog.js';

/** A combine conversion that records every run: one output named after its files and the values it got. */
function fakeCombine(runs, more = {}) {
  return { id: 'fake-pdf', ext: 'pdf', mode: 'combine', options: [OUTPUT], run: async (files, o) => {
    runs.push({ names: files.map((f) => f.name), output: o.output });
    return [{ name: files.length === 1 ? files[0].name.replace(/\.\w+$/, '.pdf') : 'images.pdf', blob: { size: files.length } }];
  }, ...more };
}
const items = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `p${i + 1}.jpg`, kind: 'jpg', file: {} }));

test('the catalog: Images to PDF and Add to ZIP offer the choice; Merge PDFs and the 3D models do not', () => {
  assert.equal(offersEach(conversionById('images-to-pdf')), true);
  assert.equal(offersEach(conversionById('zip-files')), true);
  assert.equal(offersEach(conversionById('merge-pdf')), false);
  for (const c of CONVERSIONS.filter((x) => x.id.startsWith('3d-to-'))) assert.equal(offersEach(c), false, c.id);
  for (const c of CONVERSIONS) if (offersEach(c)) assert.equal(c.mode, 'combine', c.id);
  assert.equal(conversionById('images-to-pdf').options[0].value, 'one');   // "One file" stays the default
});

test('eachRun needs "each", two files and a conversion that offers it; the multi option shows from two files', () => {
  const c = fakeCombine([]);
  assert.equal(eachRun(c, { output: 'each' }, 2), true);
  assert.equal(eachRun(c, { output: 'each' }, 1), false);
  assert.equal(eachRun(c, { output: 'one' }, 3), false);
  assert.equal(eachRun({ ...c, options: [] }, { output: 'each' }, 3), false);
  assert.equal(eachRun({ ...c, mode: 'each' }, { output: 'each' }, 3), false);
  assert.deepEqual(runOpts(c, { output: 'each', page: 'a4' }, false), { output: 'one', page: 'a4' });
  assert.deepEqual(runOpts({ options: [] }, { output: 'mp3' }, false), { output: 'mp3' });   // another conversion's own 'output' is left alone
  const specs = [OUTPUT, { key: 'page' }];
  assert.deepEqual(shownSpecs(specs, 1).map((o) => o.key), ['page']);
  assert.deepEqual(shownSpecs(specs, 2).map((o) => o.key), ['output', 'page']);
});

test('convertAll: "One file" makes one output of all, "One per file" one per file, each naming its source', async () => {
  const runs = [], conv = fakeCombine(runs);
  const one = await convertAll(conv, items(3), { output: 'one' });
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0].names, ['p1.jpg', 'p2.jpg', 'p3.jpg']);
  assert.deepEqual(one.outputs.map((o) => [o.name, o.src]), [['images.pdf', [1, 2, 3]]]);
  runs.length = 0;
  const each = await convertAll(conv, items(3), { output: 'each' });
  assert.deepEqual(runs.map((r) => [r.names, r.output]), [[['p1.jpg'], 'each'], [['p2.jpg'], 'each'], [['p3.jpg'], 'each']]);
  assert.deepEqual(each.outputs.map((o) => [o.name, o.src]), [['p1.pdf', [1]], ['p2.pdf', [2]], ['p3.pdf', [3]]]);
  runs.length = 0;
  await convertAll(conv, items(1), { output: 'each' });   // a lone file: the hidden choice does not count
  assert.equal(runs[0].output, 'one');
});

test('runGroups counts a per-file combine as one unit per file', async () => {
  const runs = [], conv = fakeCombine(runs), seen = [];
  const res = await runGroups([{ key: 'fake-pdf', conv, items: items(3) }], () => ({ output: 'each' }), (d, t) => seen.push([d, t]));
  assert.equal(res.outputs.length, 3);
  assert.deepEqual(seen, [[0, 3], [1, 3], [2, 3]]);
});

test('scopeGroups: only the chosen files (with their companions); groups without one are dropped', () => {
  const a = items(4), mtl = { id: 9, name: 'm.mtl', kind: 'mtl' };
  const groups = [{ key: 'x', items: [a[0], a[1], a[2]] }, { key: 'y', items: [a[3], mtl] }];
  assert.deepEqual(scopeGroups(groups, [1, 3]).map((g) => [g.key, g.items.map((i) => i.id)]), [['x', [1, 3]]]);
  assert.deepEqual(scopeGroups(groups, [4], (i) => i.kind === 'mtl').map((g) => [g.key, g.items.map((i) => i.id)]), [['y', [4, 9]]]);
  assert.deepEqual(scopeGroups(groups, [2], (i) => i.kind === 'mtl').map((g) => g.items.map((i) => i.id)), [[2]]);   // no model in y: y does not run
  assert.equal(groups[0].items.length, 3);   // the groups given are not changed
});

test('a route ending in a combine step: "One per file" makes one output per original file', async () => {
  const runs = [], toJpg = { id: 'heic-jpg', ext: 'jpg', mode: 'each', options: [], run: async (f) => [{ name: f[0].name.replace('.heic', '.jpg'), blob: { size: 1 } }] };
  const conv = fakeCombine(runs), src = [1, 2, 3].map((i) => ({ id: i, name: `p${i}.heic`, kind: 'heic', file: {} }));
  const steps = [{ conv: toJpg, to: 'jpg' }, { conv, to: 'pdf' }];
  const each = await runChain(steps, src, { optsFor: (c) => (c === conv ? { output: 'each' } : {}) });
  assert.deepEqual(each.outputs.map((o) => [o.name, o.src]), [['p1.pdf', [1]], ['p2.pdf', [2]], ['p3.pdf', [3]]]);
  runs.length = 0;
  const one = await runChain(steps, src, { optsFor: () => ({ output: 'one' }) });
  assert.deepEqual(runs.map((r) => r.names), [['p1.jpg', 'p2.jpg', 'p3.jpg']]);
  assert.deepEqual(one.outputs.map((o) => o.src), [[1, 2, 3]]);
});

test('Add to ZIP: per file, each ZIP is named after its file; one ZIP keeps its ZIP name', async () => {
  const zip = conversionById('zip-files');
  const f = (name) => ({ name, kind: 'txt', file: new Blob([name]) });
  const each = await convertAll(zip, [f('a.txt'), f('b.csv')].map((x, i) => ({ ...x, id: i + 1 })), { output: 'each', zipName: 'files' });
  assert.deepEqual(each.outputs.map((o) => o.name), ['a.zip', 'b.zip']);
  const one = await convertAll(zip, [f('a.txt'), f('b.csv')].map((x, i) => ({ ...x, id: i + 1 })), { output: 'one', zipName: 'bundle' });
  assert.deepEqual(one.outputs.map((o) => o.name), ['bundle.zip']);
});
