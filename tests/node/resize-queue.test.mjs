// Slop Resize's batch queue (resize/js/app/queue.js): run, re-run and cancel, with the picture work stood in, so it runs
// without a browser. Run: node --test tests/node/resize-queue.test.mjs
// Covers: resize/js/app/queue.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'resize', 'js');
globalThis.URL.createObjectURL ||= () => 'blob:x';
let runs = 0, cancelAt = 0;
globalThis.SlopResize = {
  tr: (k, en) => en,
  image: {
    probe: async () => ({ w: 100, h: 100 }),
    run: async () => {
      runs++;
      if (runs === cancelAt) globalThis.SlopResize.queue.cancel();
      return { blob: new Blob(['run ' + runs]), w: 50, h: 50, ext: 'jpg' };
    },
  },
};
vm.runInThisContext(readFileSync(path.join(root, 'core', 'format.js'), 'utf8'), { filename: 'format.js' });
vm.runInThisContext(readFileSync(path.join(root, 'app', 'queue.js'), 'utf8'), { filename: 'queue.js' });
const Q = globalThis.SlopResize.queue;
const opt = { spec: { mode: 'size', w: 50, h: 50 }, image: { mime: 'image/jpeg', quality: 0.9 }, video: {} };

test('cancelling a re-run leaves the pictures it had not reached done, with their earlier results', async () => {
  for (let i = 0; i < 5; i++) await Q.add(new File(['x'], `p${i}.jpg`, { type: 'image/jpeg' }));
  await Q.run(opt);
  assert.deepEqual(Q.items().map((i) => i.status), ['done', 'done', 'done', 'done', 'done']);
  const first = Q.items().map((i) => i.out.blob);
  cancelAt = runs + 2;   // the re-run is cancelled while the second picture is being resized
  await Q.run(opt);
  assert.deepEqual(Q.items().map((i) => i.status), ['done', 'done', 'done', 'done', 'done']);
  assert.ok(Q.items().every((i) => i.out && i.outName));
  assert.equal(Q.items()[4].out.blob, first[4], 'an item not reached keeps its first result');
  assert.notEqual(Q.items()[0].out.blob, first[0], 'an item re-run before the cancel has the new result');
});

test('cancelling a first run marks the pictures not yet started as cancelled', async () => {
  Q.clear();
  for (let i = 0; i < 3; i++) await Q.add(new File(['x'], `q${i}.jpg`, { type: 'image/jpeg' }));
  cancelAt = runs + 1;
  await Q.run(opt);
  assert.deepEqual(Q.items().map((i) => i.status), ['done', 'cancelled', 'cancelled']);
});
