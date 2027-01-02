// Node tests for putting new material into a SlopCut project (slopcut/js/core/place.js): a freeze frame splits the clip
// and its sound, moves the rest right and holds a still with the clip's look; a free track for a voiceover. Loaded in a vm
// context so the browser files run unchanged. Covers: slopcut/js/core/place.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ctx = { console };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['shared/video/presets.js', 'slopcut/js/core/util.js', 'slopcut/js/core/model.js', 'slopcut/js/core/edit.js', 'slopcut/js/core/place.js']) {
  vm.runInContext(readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const { SE } = ctx, M = SE.model, E = SE.edit, P = SE.place;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

/** A 6 s video with its linked sound on V1/A1, a title after it on V1 at 8 s, and a title on V2 from 1 to 3 s. */
function project() {
  const p = M.newProject({ w: 160, h: 90, fps: 10 });
  const [v1, v2] = M.videoTracks(p), [a1] = M.audioTracks(p);
  const vid = M.newClip({ kind: 'video', media: 'm', track: v1.id, start: 0, dur: 6, in: 1, link: 'l1', x: 12, scale: 1.5, sat: -100 });
  const snd = M.newClip({ kind: 'audio', media: 'm', track: a1.id, start: 0, dur: 6, in: 1, link: 'l1' });
  p.clips.push(vid, snd);
  const after = E.addGenerated(p, 'title', v1.id, 8, 2);
  const over = E.addGenerated(p, 'title', v2.id, 1, 2);
  return { p, vid: vid.id, snd: snd.id, after, over, v1, a1 };
}

test('a freeze frame splits the clip and its sound at t, moves what follows by its length and holds a still with the look', () => {
  const { p, vid, snd, after, over, v1 } = project();
  const id = P.freeze(p, vid, 2, 2, 'still');
  assert.ok(id);
  const s = M.clip(p, id);
  assert.equal(s.kind, 'image'); assert.equal(s.media, 'still'); assert.equal(s.track, v1.id);
  assert.ok(near(s.start, 2) && near(s.dur, 2));
  assert.equal(s.x, 12); assert.equal(s.scale, 1.5); assert.equal(s.sat, -100);
  assert.ok(near(M.clip(p, vid).dur, 2));                                  // the left part ends at the freeze
  const right = p.clips.filter((c) => c.kind === 'video' && c.id !== vid);
  assert.equal(right.length, 1);
  assert.ok(near(right[0].start, 4) && near(right[0].in, 3) && near(right[0].dur, 4));   // the rest of the source, 2 s later
  const sounds = p.clips.filter((c) => c.kind === 'audio');
  assert.equal(sounds.length, 2);
  assert.ok(near(M.clip(p, snd).dur, 2));
  assert.ok(sounds.some((c) => c.id !== snd && near(c.start, 4)));       // silence under the still
  assert.ok(near(M.clip(p, after).start, 10));
  assert.ok(near(M.clip(p, over).start, 1));                              // a clip that began before t stays
  assert.ok(!p.clips.some((c) => c.id !== id && c.track === v1.id && c.start < 4 - 1e-6 && M.end(c) > 2 + 1e-6));
});

test('a freeze at the first frame needs no split; outside the clip, on a still or a locked track there is none', () => {
  const { p, vid, after } = project();
  const id = P.freeze(p, vid, 0, 1.5, 'still');
  assert.ok(near(M.clip(p, id).start, 0));
  assert.ok(near(M.clip(p, vid).start, 1.5) && near(M.clip(p, vid).dur, 6));
  assert.equal(P.freeze(p, vid, 20, 2, 'still'), null);
  assert.equal(P.freeze(p, after, 10, 2, 'still'), null);
  M.track(p, M.clip(p, vid).track).lock = true;
  assert.equal(P.freeze(p, vid, 3, 2, 'still'), null);
});

test('a free track is the first unlocked one with nothing in the range, else a new one', () => {
  const { p, a1 } = project();
  const [, a2] = M.audioTracks(p);
  assert.equal(P.freeTrack(p, 'audio', 1, 3).id, a2.id);                  // A1 has the video's sound
  assert.equal(P.freeTrack(p, 'audio', 7, 9).id, a1.id);
  p.clips.push(M.newClip({ kind: 'audio', media: 'x', track: a2.id, start: 0, dur: 10 }));
  const n = p.tracks.length, t = P.freeTrack(p, 'audio', 1, 3);
  assert.equal(p.tracks.length, n + 1);
  assert.equal(t.kind, 'audio');
  assert.ok(near(P.srcTime({ start: 2, in: 1, speed: 2 }, 3), 3));
});
