// Node tests for Slop Transcribe's queue (transcribe/js/queue.js, an ES module with no page): a file put back in line
// (Transcribe again with another model) or added while another file is being read is read by the run going on.
// Run with: node tests/run.mjs transcribe-queue
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from '../../transcribe/js/queue.js';

const file = (name, size = 16000) => ({ name, type: 'audio/mpeg', size });
function gated() {
  const gates = [];
  const engine = {
    prepare: async () => {},
    samples: async (f) => new Float32Array(f.size),
    transcribe: (s, lang, prog, model) => new Promise((res) => gates.push(() => res({ segments: [{ start: 0, end: 1, text: String(model) }], language: 'en' }))),
  };
  const open = async () => { while (!gates.length) await new Promise((r) => setTimeout(r, 1)); gates.shift()(); };
  return { engine, open };
}

test('a redo while another file is being read is read by the same run, with the new model', async () => {
  const { engine, open } = gated();
  const q = createQueue({ engine });
  const [a, b] = q.add([file('a.mp3'), file('b.mp3')]);
  const running = q.run({ choose: () => 'quick' });
  await open();                                     // a is done
  while (q.get(b.id).status !== 'reading') await new Promise((r) => setTimeout(r, 1));
  assert.equal(q.get(a.id).status, 'done');
  assert.equal(q.redo(a.id, { model: 'better' }), true);
  assert.equal(await q.run({}), false);             // busy: the run going on takes it
  await open();                                     // b
  await open();                                     // a again
  assert.equal(await running, true);
  assert.equal(q.get(a.id).status, 'done');
  assert.equal(q.get(a.id).model, 'better');
  assert.equal(q.get(b.id).status, 'done');
});

test('a file added during a run is read too; a file that failed before the run is retried once', async () => {
  let fail = true;
  const engine = { prepare: async () => {}, samples: async (f) => { if (f.name === 'bad.mp3' && fail) throw new Error('broken'); return new Float32Array(f.size); },
    transcribe: async () => ({ segments: [], language: 'en' }) };
  const q = createQueue({ engine });
  q.add([file('bad.mp3')]);
  await q.run({});
  assert.equal(q.items[0].status, 'error');
  const running = q.run({});
  q.add([file('new.mp3')]);
  await running;
  assert.deepEqual(q.items.map((x) => x.status), ['error', 'done']);
  fail = false;
  await q.run({});
  assert.deepEqual(q.items.map((x) => x.status), ['done', 'done']);
});
