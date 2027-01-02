// Slop Upscale worker (upscale/js/engine/worker.js): the per-tile work around the network, run in a vm with a stand-in
// ONNX session (nearest-neighbour RGB), so no model is needed. Run: node --test tests/node/upscale-worker.test.mjs
// Covers: upscale/js/engine/worker.js, upscale/js/core/lanczos.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url)), app = path.join(here, '..', '..', 'upscale', 'js');
const LZ = require(path.join(app, 'core', 'lanczos.js'));
const ctx = { self: { location: { href: 'https://example.test/upscale/js/engine/worker.js' }, SlopUpscaleLanczos: LZ }, importScripts() {}, URL, Uint8ClampedArray, Float32Array, Math };
vm.createContext(ctx);
vm.runInContext(readFileSync(path.join(app, 'engine', 'worker.js'), 'utf8'), ctx, { filename: 'worker.js' });

/** A stand-in for an RGB model at 2×: nearest-neighbour, planar float RGB in and out, like Real-ESRGAN. */
function rgbModel(w, h, scale) {
  class Tensor { constructor(type, data) { this.data = data; } }
  const s = {
    inputNames: ['in'], outputNames: ['out'],
    async run(feeds) {
      const x = feeds.in.data, n = w * h, ow = w * scale, oh = h * scale, on = ow * oh, y = new Float32Array(3 * on);
      for (let yy = 0; yy < oh; yy++) for (let xx = 0; xx < ow; xx++) {
        const p = Math.floor(yy / scale) * w + Math.floor(xx / scale), q = yy * ow + xx;
        for (let c = 0; c < 3; c++) y[c * on + q] = x[c * n + p];
      }
      return { out: { data: y } };
    },
  };
  return { s, o: { Tensor }, m: { channels: 'rgb' } };
}

test('an RGB model keeps the transparency of the tile (alpha from Lanczos), not an opaque black background', async () => {
  const w = 8, h = 8, rgba = new Uint8ClampedArray(w * h * 4);
  rgba.set([255, 0, 0, 255], (5 * w + 5) * 4);   // one opaque red pixel; the rest is transparent (RGB 0)
  const out = await ctx.infer(rgbModel(w, h, 2), rgba, w, h, 2);
  assert.equal(out[3], 0, 'the far corner stays transparent');
  assert.ok(out[(11 * 16 + 11) * 4 + 3] > 0, 'the red pixel stays visible');
});

test('an opaque tile stays fully opaque through an RGB model', async () => {
  const w = 3, h = 2, rgba = new Uint8ClampedArray(w * h * 4).fill(200);
  for (let p = 3; p < rgba.length; p += 4) rgba[p] = 255;
  const out = await ctx.infer(rgbModel(w, h, 2), rgba, w, h, 2);
  for (let p = 3; p < out.length; p += 4) assert.equal(out[p], 255);
});
