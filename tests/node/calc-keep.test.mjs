// Per-viewer storage of the Calculator and Nodes (shared/calc/keep.js): lists and objects both come back after a reload.
// Covers: shared/calc/keep.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SRC = await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'shared', 'calc', 'keep.js'), 'utf8');

/** A fresh window with a working localStorage, or one whose every access throws. */
function load(store = new Map(), blocked = false) {
  const ls = {
    getItem: (k) => { if (blocked) throw new Error('blocked'); return store.has(k) ? store.get(k) : null; },
    setItem: (k, v) => { if (blocked) throw new Error('blocked'); store.set(k, String(v)); },
  };
  const ctx = { localStorage: ls };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { K: ctx.SlopCalcKeep, store };
}

test('an object (the Nodes graph) is read back after a reload', () => {
  const { K, store } = load();
  const graph = { nodes: [{ id: 'n1', kind: 'value', value: '5' }], links: [] };
  assert.equal(K.write('slopnodes.graph', graph), true);
  const { K: again } = load(store);
  assert.deepEqual(JSON.parse(JSON.stringify(again.read('slopnodes.graph', null))), graph);
});

test('the Calculator variables (an object with an object fallback) are read back', () => {
  const { K, store } = load();
  K.write('slopcalc.vars', { price: { t: 'n', v: 4 } });
  const { K: again } = load(store);
  assert.equal(again.read('slopcalc.vars', {}).price.v, 4);
});

test('a list is read back for a list fallback', () => {
  const { K, store } = load();
  K.write('slopcalc.history', ['1+1', '2*3']);
  assert.deepEqual([...load(store).K.read('slopcalc.history', [])], ['1+1', '2*3']);
});

test('data of the wrong shape, an old version, corrupt or blocked storage give the fallback', () => {
  const store = new Map([['list', JSON.stringify({ v: 1, data: { a: 1 } })], ['obj', JSON.stringify({ v: 1, data: [1] })],
    ['old', JSON.stringify({ v: 0, data: [1] })], ['bad', '{nope'], ['nul', JSON.stringify({ v: 1, data: null })]]);
  const { K } = load(store);
  const fb = [], ob = {};
  assert.equal(K.read('list', fb), fb);
  assert.equal(K.read('obj', ob), ob);
  assert.equal(K.read('old', fb), fb);
  assert.equal(K.read('bad', fb), fb);
  assert.equal(K.read('nul', null), null);
  assert.equal(K.read('missing', ob), ob);
  const { K: blocked } = load(new Map(), true);
  assert.equal(blocked.read('x', fb), fb);
  assert.equal(blocked.write('x', [1]), false);
});
