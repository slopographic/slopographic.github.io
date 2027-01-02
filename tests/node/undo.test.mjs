// SlopUndo (shared/ui/undo.js): closure steps with an optional redo, the snapshot history the editors share (undo, redo,
// coalescing, limits, change events) and the keys (Ctrl+Z, Ctrl+Shift+Z, Cmd+Shift+Z, Ctrl+Y). The script runs in a vm
// context with a small document that records the key listener.
// Covers: shared/ui/undo.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const listeners = [];
const document = { addEventListener: (t, fn) => listeners.push(fn), removeEventListener: (t, fn) => listeners.splice(listeners.indexOf(fn), 1), querySelector: () => null };
const ctx = { document, console };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(await readFile(path.join(ROOT, 'shared/ui/undo.js'), 'utf8'), ctx, { filename: 'undo.js' });
const U = ctx.SlopUndo;
const press = (key, mods = {}) => { const e = { key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods, prevented: false, preventDefault() { this.prevented = true; } }; for (const fn of listeners.slice()) fn(e); return e.prevented; };

test('closure steps: undo reverses the newest, redo does it again when it was given one, a new edit drops the redo', async () => {
  const h = U.create();
  let v = 0;
  const set = (n) => () => { v = n; return { ok: true }; };
  v = 1; h.push('one', set(0), set(1));
  v = 2; h.push('two', set(1), set(2));
  assert.equal((await h.undo()).label, 'two'); assert.equal(v, 1);
  assert.equal(h.redoNext, 'two');
  assert.equal((await h.redo()).label, 'two'); assert.equal(v, 2);
  await h.undo();
  v = 5; h.push('five', set(1));   // no redo given, and the undone 'two' cannot come back
  assert.equal(h.redoSize, 0);
  assert.equal((await h.redo()).ok, false);
  await h.undo(); assert.equal(h.redoSize, 0);   // a step without a redo is not offered again
});

test('snapshot history: push before a change, undo and redo restore, the same key within the window is one step', () => {
  let state = { n: 0 };
  ctx.t = 1000;
  vm.runInContext('Date.now = () => globalThis.t;', ctx);   // the clock coalescing reads, in the script's own realm
  const tick = (ms) => { ctx.t += ms; };
  {
    const h = U.history({ snapshot: () => JSON.stringify(state), restore: (s) => { state = JSON.parse(s); }, coalesce: 800, limit: 3 });
    let changes = 0; const off = h.on(() => changes++);
    h.push('drag', 'x'); state.n = 1;
    tick(300); h.push('drag', 'x'); state.n = 2;   // within 800 ms, same key: still the one step
    assert.equal(h.size, 1);
    tick(2000); h.push('type'); state.n = 3;
    assert.deepEqual([h.canUndo(), h.canRedo(), h.label('undo')], [true, false, 'type']);
    assert.equal(h.undo(), 'type'); assert.equal(state.n, 2);
    assert.equal(h.undo(), 'drag'); assert.equal(state.n, 0);
    assert.equal(h.undo(), false);
    assert.equal(h.redo(), 'drag'); assert.equal(state.n, 2);
    assert.equal(h.label('redo'), 'type');
    h.push('new'); assert.equal(h.canRedo(), false);   // a new change: the redo is gone
    for (let i = 0; i < 5; i++) { tick(1000); h.push('step ' + i); }
    assert.equal(h.size, 3);   // the limit keeps the newest
    assert.ok(changes > 5);
    off(); const before = changes; h.clear(); assert.equal(changes, before);
  }
});

test('keys: Ctrl+Z undoes; Ctrl+Shift+Z, Cmd+Shift+Z and Ctrl+Y redo only when there is something to redo', async () => {
  const h = U.create(), ran = [];
  const off = U.keys(h, () => ran.push('undo'), { redo: () => ran.push('redo') });
  assert.equal(press('z', { ctrlKey: true }), false);   // nothing to undo: the key is left to the page
  h.push('a', () => ({ ok: true }), () => ({ ok: true }));
  assert.equal(press('z', { ctrlKey: true }), true);
  assert.equal(press('z', { ctrlKey: true, shiftKey: true }), false);   // nothing undone yet
  await h.undo();
  assert.equal(press('z', { ctrlKey: true, shiftKey: true }), true);
  assert.equal(press('Z', { metaKey: true, shiftKey: true }), true);
  assert.equal(press('y', { ctrlKey: true }), true);
  assert.equal(press('y', { ctrlKey: true, shiftKey: true }), false);
  assert.equal(press('z', { ctrlKey: true, altKey: true }), false);
  assert.deepEqual(ran, ['undo', 'redo', 'redo', 'redo']);
  off();
});
