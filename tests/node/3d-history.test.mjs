// Slop 3D undo history with a big picture in the scene: the steps share the picture instead of copying it.
// Covers: 3d/js/core/history.js, 3d/js/core/model.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { load, plain } from './3d-env.mjs';

const S = await load();
const { model: M, ops: O, history: H } = S;
v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');

test('clone follows JSON rules and same() compares like JSON', () => {
  const v = { a: 1, b: undefined, c: [1, undefined, NaN, () => 1], d: { e: 'x', f: null }, g: () => 2, h: Infinity };
  assert.deepEqual(plain(M.clone(v)), JSON.parse(JSON.stringify(v)));
  assert.deepEqual(Object.keys(M.clone(v)), Object.keys(JSON.parse(JSON.stringify(v))));
  assert.equal(M.same({ a: [1, { b: 'x' }], u: undefined }, { a: [1, { b: 'x' }] }), true);
  assert.equal(M.same({ a: [1, 2] }, { a: [1, 2, 3] }), false);
  assert.equal(M.same({ a: [1] }, { a: { 0: 1 } }), false);
  assert.equal(M.same({ a: 'x' }, { a: 'y' }), false);
  assert.equal(M.same({ a: null }, { a: {} }), false);
});

test('300 edits on a textured plane keep one copy of the picture and stay quick', () => {
  const h = H.createHistory({ limit: 300 });
  const url = 'data:image/png;base64,' + 'A'.repeat(2e6);
  const r = M.addNode(M.defaultScene('Photo'), { type: 'mesh', name: 'P', geom: { kind: 'plane' }, material: { map: url } }, null, -1);
  let doc = r.scene;
  h.reset(doc);
  gc();
  const before = process.memoryUsage().heapUsed, t0 = performance.now();
  for (let i = 0; i < 300; i++) {
    const next = O.setField(doc, r.id, 'name', 'n' + i);
    assert.equal(M.same(next, doc), false);
    doc = next;
    assert.equal(h.record(doc, null), true);
  }
  const ms = (performance.now() - t0) / 300;
  gc();
  const grown = (process.memoryUsage().heapUsed - before) / 1e6;
  assert.equal(h.length, 300);
  assert.ok(grown < 50, `the history grew by ${grown.toFixed(0)} MB (one copy of the picture per step)`);
  assert.ok(ms < 20, `${ms.toFixed(1)} ms per edit`);
  assert.equal(h.undo().nodes[r.id].material.map, url);
});
