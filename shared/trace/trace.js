/* SlopTrace: a picture traced into SVG, the whole way (shared/trace/HANDOFF.md). Black and white: the picture's grey
 * levels cut at a threshold (Otsu's unless one is given; the transparency instead for a cut-out logo), one filled path.
 * Colour: a palette of a few colours (quantize.js), then one path per colour, stacked so each covers the colours drawn
 * above it and no hairline gaps open between them. Each bitmap goes through paths.js (outlines, specks dropped),
 * polygon.js (the fewest straight sides), curve.js (corners and curves, then joined curves) and svg.js. Pure (no DOM);
 * loads after the other parts (in Node, require this file alone). window.SlopTrace in a page or a worker.
 *   SlopTrace.run(img, opts, onProgress?) → result   img: { data: RGBA, width, height }; opts: DEFAULTS, any left out
 *   SlopTrace.outlines(bitmap, { turdsize, alphamax, tolerance, turnpolicy }) → [[segment]]  one bitmap's outlines
 *   SlopTrace.scaleFor(w, h, detail), SlopTrace.tolerance(smoothing), SlopTrace.normalize(opts)
 *   SlopTrace.DEFAULTS, SlopTrace.PRESETS (logo, lineart, icon, photo), SlopTrace.LIMITS (each setting's range)
 * result: { svg, width, height, scale, mode, threshold, source, layers: [{ fill, d, paths, nodes }],
 *   palette: [{ fill, count, share, background, hidden }], stats: { paths, nodes, bytes, ms } } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const dir = './';
    module.exports = factory(require(dir + 'bitmap.js'), require(dir + 'paths.js'), require(dir + 'polygon.js'), require(dir + 'curve.js'), require(dir + 'quantize.js'), require(dir + 'svg.js'));
  } else {
    const T = (root.SlopTrace = root.SlopTrace || {});
    Object.assign(T, factory(T.bitmap, T.paths, T.polygon, T.curve, T.quantize, T.svg));
  }
})(typeof window !== 'undefined' ? window : globalThis, function (B, PA, PO, CU, QU, SV) {
  'use strict';
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  /** The traced bitmap's long side for each step of detail (1 … 10): a big photo is traced at a size that stays quick, a
   *  small icon at up to twice its size (edges placed within a quarter of a pixel; more rounds its corners, a step of
   *  the picture becoming more than the half pixel a straight side may stray), three times at the top two steps. */
  const SIDES = [250, 400, 600, 800, 1000, 1300, 1600, 2000, 2500, 3200];
  /** The curve tolerance in the picture's pixels for each step of smoothing (0 … 10; a bitmap traced larger gets it
   *  times its scale, so a step means the same at any detail); 0 keeps every curve as it was fitted. */
  const TOLERANCE = [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1, 1.5, 2, 3, 4];
  const LIMITS = { threshold: [1, 255], colors: [2, 16], detail: [1, 10], smoothing: [0, 10], corners: [0, 1.34], speckle: [0, 500], decimals: [0, 3] };
  const DEFAULTS = Object.freeze({ mode: 'mono', threshold: null, invert: false, source: 'auto', fill: '#000000', colors: 6, background: 'keep',
    hidden: Object.freeze([]), detail: 5, smoothing: 2, corners: 1, speckle: 4, turnpolicy: 'minority', decimals: 2 });
  const PRESETS = Object.freeze({
    logo: Object.freeze({ mode: 'color', colors: 6, detail: 6, smoothing: 2, corners: 1, speckle: 6 }),
    lineart: Object.freeze({ mode: 'mono', threshold: null, invert: false, detail: 6, smoothing: 3, corners: 1.1, speckle: 12 }),
    icon: Object.freeze({ mode: 'mono', threshold: null, invert: false, detail: 5, smoothing: 1, corners: 0.8, speckle: 2 }),
    photo: Object.freeze({ mode: 'color', colors: 10, detail: 4, smoothing: 4, corners: 1.2, speckle: 30 }),
  });
  const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
  const HEX = /^#[0-9a-f]{6}$/i;
  /** The options with every one in range and the missing ones from DEFAULTS. */
  function normalize(o = {}) {
    const x = Object.assign({}, DEFAULTS, o);
    const n = (k, round) => { const v = Number(x[k]); x[k] = clamp(Number.isFinite(v) ? (round ? Math.round(v) : v) : DEFAULTS[k], LIMITS[k]); };
    x.mode = x.mode === 'color' ? 'color' : 'mono';
    x.threshold = x.threshold == null || x.threshold === '' ? null : clamp(Math.round(Number(x.threshold)) || 128, LIMITS.threshold);
    n('colors', true); n('detail', true); n('smoothing', true); n('corners'); n('speckle'); n('decimals', true);
    x.invert = !!x.invert;
    x.source = ['auto', 'light', 'alpha'].includes(x.source) ? x.source : 'auto';
    x.fill = HEX.test(x.fill) ? x.fill.toLowerCase() : DEFAULTS.fill;
    x.background = x.background === 'remove' ? 'remove' : 'keep';
    x.hidden = Array.isArray(x.hidden) ? x.hidden.filter((h) => HEX.test(h)).map((h) => h.toLowerCase()) : [];
    x.turnpolicy = PA.POLICIES.includes(x.turnpolicy) ? x.turnpolicy : DEFAULTS.turnpolicy;
    x.scale = Number(o.scale) > 0 ? Number(o.scale) : 0;   // a fixed scale instead of the one detail gives (tests, SlopVector)
    return x;
  }
  function scaleFor(w, h, detail) {
    const side = SIDES[clamp(Math.round(detail) || 5, LIMITS.detail) - 1];
    return clamp(side / Math.max(1, w, h), [1 / 16, detail >= 9 ? 3 : 2]);
  }
  const tolerance = (s) => TOLERANCE[clamp(Math.round(s) || 0, LIMITS.smoothing)];

  function outlines(bitmap, o = {}) {
    const alphamax = o.alphamax == null ? 1 : o.alphamax, tol = o.tolerance == null ? 0.2 : o.tolerance;
    return PA.decompose(bitmap, { turdsize: o.turdsize == null ? 2 : o.turdsize, turnpolicy: o.turnpolicy })
      .map((p) => CU.optimize(CU.smooth(PO.polygon(p), alphamax), tol)).filter((s) => s.length);
  }
  function layer(bitmap, fill, x, scale) {
    const outs = outlines(bitmap, { turdsize: x.speckle * scale * scale, alphamax: x.corners, tolerance: tolerance(x.smoothing) * Math.max(1, scale), turnpolicy: x.turnpolicy });
    return { fill, d: SV.pathData(outs, { scale, decimals: x.decimals }), paths: outs.length, nodes: SV.nodes(outs) };
  }
  function mono(img, x, scale) {
    const alpha = x.source === 'alpha' || (x.source === 'auto' && x.threshold == null && B.hasAlpha(img));
    let level = null, ch;
    if (alpha) ch = B.resample(B.alpha(img), img.width, img.height, scale);
    else { const g = B.gray(img); level = x.threshold == null ? B.otsu(g) : x.threshold; ch = B.resample(g, img.width, img.height, scale); }
    const bm = B.cut(ch, alpha ? 128 : level, alpha ? !x.invert : x.invert);
    return { layers: [layer(bm, x.fill, x, scale)], palette: [], threshold: level, source: alpha ? 'alpha' : 'light' };
  }
  function color(img, x, scale, progress) {
    const w = img.width, h = img.height, n = w * h, Q = QU.quantize(img, x.colors), L = Q.labels;
    const fills = Q.colors.map((c) => SV.hex(c)), bg = QU.border(L, w, h);
    const removed = x.background === 'remove' && bg >= 0 ? QU.outside(L, w, h, bg) : new Uint8Array(n), near = x.background === 'remove' && bg >= 0 ? QU.grow(removed, w, h) : null;
    // the stack: the background colour at the bottom, then the others from the most pixels to the fewest. With the
    // background taken away its colour goes on top instead, holding only what is left of it inside the shapes
    const order = Q.colors.map((c, i) => i).filter((i) => i !== bg);
    if (bg >= 0) { if (near) order.push(bg); else order.unshift(bg); }
    const rank = new Int16Array(256).fill(-1), own = new Float64Array(Q.colors.length);
    order.forEach((ci, r) => { if (!x.hidden.includes(fills[ci])) rank[ci] = r; });
    for (let p = 0; p < n; p++) if (!removed[p] && L[p] !== QU.CLEAR) own[L[p]]++;
    const layers = [], live = order.filter((ci) => rank[ci] >= 0 && own[ci] > 0), present = QU.keys(img);
    live.forEach((ci, k) => {
      if (progress) progress({ step: 'layer', index: k, count: live.length });
      // with the outer background taken away, its pixels and the edge pixels touching them read without its colour
      const r = rank[ci], alt = near ? { near, inSet: (i) => i !== bg && rank[i] >= r } : null;
      const mask = QU.membership(img, Q.colors, (i) => rank[i] >= r, alt, present);
      layers.push(layer(B.cut(B.resample(mask, w, h, scale), 128, true), fills[ci], x, scale));
    });
    const total = own.reduce((a, v) => a + v, 0) || 1;
    const palette = order.map((ci) => ({ fill: fills[ci], count: Q.counts[ci], share: own[ci] / total, background: ci === bg, hidden: rank[ci] < 0 || own[ci] === 0 }));
    return { layers, palette, threshold: null, source: 'color' };
  }
  function run(img, opts, progress) {
    const t0 = now(), x = normalize(opts);
    if (!img || !img.width || !img.height || !img.data) throw new Error('SlopTrace.run needs { data, width, height }');
    const scale = x.scale > 0 ? Math.max(1 / 16, Math.min(4, x.scale)) : scaleFor(img.width, img.height, x.detail);
    const r = x.mode === 'color' ? color(img, x, scale, progress) : mono(img, x, scale);
    const layers = r.layers.filter((l) => l.d);
    const svg = SV.document(layers, { width: img.width, height: img.height });
    const stats = { paths: layers.reduce((a, l) => a + l.paths, 0), nodes: layers.reduce((a, l) => a + l.nodes, 0), bytes: svg.length, ms: Math.round(now() - t0) };
    return { svg, width: img.width, height: img.height, scale, mode: x.mode, threshold: r.threshold, source: r.source, layers, palette: r.palette, stats };
  }

  return { run, outlines, scaleFor, tolerance, normalize, DEFAULTS, PRESETS, LIMITS };
});
