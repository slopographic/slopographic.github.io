// Align and distribute maths for shared/transform/align.js (window.SlopAlign), used by Slides and Slop Press.
// Loaded as a classic script.
// Covers: shared/transform/align.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = readFileSync(path.join(here, '..', '..', 'shared', 'transform', 'align.js'), 'utf8');
const win = {};
new Function('window', src)(win);
const { bounds, align, distribute } = win.SlopAlign;
const moved = (boxes, moves) => boxes.map((b, i) => ({ ...b, x: b.x + moves[i].dx, y: b.y + moves[i].dy }));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const B = [{ x: 10, y: 50, w: 40, h: 20 }, { x: 100, y: 10, w: 60, h: 30 }, { x: 40, y: 90, w: 20, h: 40 }];

test('bounds is the box around every box', () => {
  assert.deepEqual(bounds(B), { x: 10, y: 10, w: 150, h: 120 });
  assert.equal(bounds([]), null);
});

test('align to the selection lines up the edges and centres', () => {
  assert.deepEqual(moved(B, align(B, 'left')).map((b) => b.x), [10, 10, 10]);
  assert.deepEqual(moved(B, align(B, 'right')).map((b) => b.x + b.w), [160, 160, 160]);
  assert.deepEqual(moved(B, align(B, 'bottom')).map((b) => b.y + b.h), [130, 130, 130]);
  moved(B, align(B, 'hcenter')).forEach((b) => near(b.x + b.w / 2, 85));
  moved(B, align(B, 'vcenter')).forEach((b) => near(b.y + b.h / 2, 70));
  assert.ok(align(B, 'left').every((m) => m.dy === 0));
});

test('align to a reference box (the page or slide)', () => {
  const page = { x: 0, y: 0, w: 960, h: 540 };
  assert.deepEqual(moved(B, align(B, 'top', page)).map((b) => b.y), [0, 0, 0]);
  moved(B, align(B, 'hcenter', page)).forEach((b) => near(b.x + b.w / 2, 480));
});

test('distribute gives equal gaps and keeps the outermost boxes put', () => {
  const out = moved(B, distribute(B, 'h')).sort((a, b) => a.x - b.x);
  near(out[0].x, 10); near(out[2].x + out[2].w, 160);
  near(out[1].x - (out[0].x + out[0].w), out[2].x - (out[1].x + out[1].w));
  const v = moved(B, distribute(B, 'v')).sort((a, b) => a.y - b.y);
  near(v[1].y - (v[0].y + v[0].h), v[2].y - (v[1].y + v[1].h));
});

test('distribute centres spaces the centres evenly; fewer than three boxes stay', () => {
  const c = moved(B, distribute(B, 'hcenter')).map((b) => b.x + b.w / 2).sort((a, b) => a - b);
  near(c[1] - c[0], c[2] - c[1]);
  assert.deepEqual(distribute(B.slice(0, 2), 'h'), [{ dx: 0, dy: 0 }, { dx: 0, dy: 0 }]);
});
