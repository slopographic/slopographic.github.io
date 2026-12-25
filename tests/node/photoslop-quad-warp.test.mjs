// PhotoSlop's projective map for Free Transform's Distort, Skew and Perspective (photoslop/js/tools/quad-warp.js, a
// classic script with no DOM, run here in a bare context).
// Run: node --test tests/node/photoslop-quad-warp.test.mjs
// Covers: photoslop/js/tools/quad-warp.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const Q = vm.createContext({});
vm.runInContext((await readFile(path.join(ROOT, 'photoslop/js/tools/quad-warp.js'), 'utf8')) + '\n;globalThis.api = { homography, mapPoint, rectQuad, quadConvex, warpToQuad };', Q);
const { homography, mapPoint, rectQuad, quadConvex, warpToQuad } = Q.api;

/** A w × h RGBA image, every pixel from px(x, y). */
function image(w, h, px) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(px(x, y), (y * w + x) * 4);
  return { data, width: w, height: h };
}
const at = (img, x, y) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

test('the homography takes each of the four corners to its quad corner, and the middle where the diagonals cross', () => {
  const from = rectQuad(0, 0, 100, 50), to = [{ x: 10, y: 5 }, { x: 120, y: 0 }, { x: 90, y: 70 }, { x: 0, y: 60 }];
  const H = homography(from, to);
  from.forEach((p, i) => { const q = mapPoint(H, p.x, p.y); assert.ok(Math.abs(q.x - to[i].x) < 1e-6 && Math.abs(q.y - to[i].y) < 1e-6); });
  // A projective map keeps straight lines: the rectangle's centre lands where the quad's diagonals cross.
  const c = mapPoint(H, 50, 25), d = to[0], e = to[2], f = to[1], g = to[3];
  const cross = ((e.x - d.x) * (c.y - d.y) - (e.y - d.y) * (c.x - d.x));
  assert.ok(Math.abs(cross) < 1e-6);
  assert.ok(Math.abs((g.x - f.x) * (c.y - f.y) - (g.y - f.y) * (c.x - f.x)) < 1e-6);
});

test('a Perspective trapezoid whose sides meet on the line through 0, 0 still has a map, both ways', () => {
  // The sides of 70,30 90,30 100,60 60,60 meet at 80, 0, so a map that fixes its last term at 1 from there has none.
  const box = rectQuad(60, 30, 40, 30), trap = [{ x: 70, y: 30 }, { x: 90, y: 30 }, { x: 100, y: 60 }, { x: 60, y: 60 }];
  for (const [from, to] of [[box, trap], [trap, rectQuad(0, 0, 40, 30)]]) {
    const H = homography(from, to);
    assert.ok(H, 'a map');
    from.forEach((p, i) => { const q = mapPoint(H, p.x, p.y); assert.ok(Math.abs(q.x - to[i].x) < 1e-6 && Math.abs(q.y - to[i].y) < 1e-6); });
  }
  const out = warpToQuad(image(40, 30, () => [255, 0, 0, 255]), trap, 200, 100);
  assert.equal(at(out, 80, 31)[3], 255);
  assert.equal(at(out, 62, 31)[3], 0);
});

test('three corners on one line have no map; a bow tie is not convex, a skewed box is', () => {
  assert.equal(homography([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }], rectQuad(0, 0, 10, 10)), null);
  assert.equal(quadConvex([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }]), false);
  assert.equal(quadConvex([{ x: 5, y: 0 }, { x: 15, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]), true);
});

test('warping onto the image\'s own rectangle gives the same pixels back', () => {
  const src = image(6, 4, (x, y) => [x * 40, y * 60, 100, 255]);
  const out = warpToQuad(src, rectQuad(0, 0, 6, 4), 6, 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) assert.deepEqual(at(out, x, y), at(src, x, y));
});

test('a corner moved alone carries its pixel there; outside the quad stays transparent', () => {
  // A 10 × 10 image, red with one blue pixel in its bottom-right corner, drawn with that corner pulled out to (30, 20).
  const src = image(10, 10, (x, y) => (x === 9 && y === 9 ? [0, 0, 255, 255] : [255, 0, 0, 255]));
  const out = warpToQuad(src, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 30, y: 20 }, { x: 0, y: 10 }], 32, 22);
  const blue = at(out, 27, 17);   // the quad is thin out there, so the corner's pixels are part covered
  assert.ok(blue[2] > 200 && blue[0] < 60 && blue[3] > 60, 'the blue corner pixel follows its corner: ' + blue);
  assert.deepEqual(at(out, 2, 2).slice(0, 3), [255, 0, 0]);
  assert.equal(at(out, 25, 2)[3], 0);   // above the pulled corner's side: not in the quad
  assert.equal(at(out, 2, 20)[3], 0);
});

test('soft edges blend premultiplied: a red picture\'s edge fades in alpha, never toward black', () => {
  const src = image(4, 4, () => [255, 0, 0, 255]);
  const out = warpToQuad(src, rectQuad(0.5, 0.5, 4, 4), 6, 6);
  const edge = at(out, 0, 2);
  assert.ok(edge[3] > 0 && edge[3] < 255);
  assert.equal(edge[0], 255);
});
