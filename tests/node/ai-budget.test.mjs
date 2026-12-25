// Slop AI's context budget (ai/js/core/budget.js): the room a prompt has in the model's context window, attachments cut
// to fit it, and the oldest turns dropped (never the system message or the last turn) when a chat outgrows it.
// Covers: ai/js/core/budget.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../../ai/js/core/budget.js', import.meta.url), 'utf8');
function load() {
  const w = {};
  w.window = w;
  vm.runInContext(SRC, vm.createContext(w));
  return w.AI.budget;
}

test('promptChars: the context less the reply and the template, at 3 characters a token', () => {
  const B = load();
  assert.equal(B.promptChars(4096, 1024), (4096 - 1024 - 256) * 3);
  assert.equal(B.promptChars(4096, 8192), (4096 - 2048 - 256) * 3);   // the reply takes at most half
  assert.equal(B.promptChars(undefined, undefined), (4096 - 1024 - 256) * 3);
  assert.ok(B.promptChars(4096, 1024) < 24000, 'the old fixed 24,000-character cut did not fit a 4,096-token model');
  assert.equal(B.promptChars(512, 400), B.FLOOR);
});

test('fitAttachments: the files share the room in order, each cut one is marked, short ones stay whole', () => {
  const B = load();
  const atts = [{ name: 'a', text: 'a'.repeat(3000) }, { name: 'b', text: 'b'.repeat(5000) }, { name: 'c', text: 'c'.repeat(100) }];
  const out = B.fitAttachments(atts, 6000);
  assert.equal(out[0], atts[0]);
  assert.equal(out[1].text.length, 3000); assert.equal(out[1].cut, true);
  assert.equal(out[2].text.length, 100); assert.equal(out[2].cut, undefined);
  assert.equal(atts[1].text.length, 5000, 'the originals are not changed');
  const tight = B.fitAttachments([{ name: 'x', text: 'x'.repeat(9000) }], -50);
  assert.equal(tight[0].text.length, B.FLOOR);
});

test('fitTurns: drops the oldest question and its reply first, keeps the system message and the last turn', () => {
  const B = load();
  const sys = { role: 'system', content: 's'.repeat(100) };
  const turn = (role, n) => ({ role, content: role[0].repeat(n) });
  const msgs = [sys, turn('user', 1000), turn('assistant', 1000), turn('user', 1000), turn('assistant', 1000), turn('user', 500)];
  assert.equal(B.fitTurns(msgs, 1e6), msgs);
  const two = B.fitTurns(msgs, 2800);
  assert.deepEqual(Array.from(two, (m) => m.role), ['system', 'user', 'assistant', 'user']);
  assert.equal(two[0], sys); assert.equal(two[two.length - 1], msgs[5]);
  const one = B.fitTurns(msgs, 10);
  assert.deepEqual(Array.from(one, (m) => m.role), ['system', 'user']);
  assert.equal(one[1], msgs[5]);
});
