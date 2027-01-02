/* Slop Wheel: the wheel's geometry and the spin's motion. Pure; UMD (window.SlopWheel.spin in a page, module.exports in
 * Node). Angles are radians. The wheel's own angle a runs clockwise from the top; its slices are laid one after another
 * from a = 0, each as wide as its share of the weights. The pointer is fixed at the top: with the wheel turned by
 * `rot` (clockwise), the place under the pointer is a = mod(-rot, 2π).
 *   slices(weights) → [{ start, end, mid }]        each slice's span on the wheel (end of the last is 2π)
 *   at(slices, rot) → index                       the slice under the pointer
 *   plan(slices, index, rot, { turns, u })         the spin that ends with slice `index` under the pointer:
 *       { from, to } with to > from + turns·2π; u in [0, 1) picks the place inside the slice (kept off its edges, so the
 *       pointer never stops on a line), drawn by the caller from the same generator as the winner
 *   ease(t) → 0..1                                the spin's speed curve: fast, then a long slow finish (easeOutQuart)
 *   angleAt(spin, t) → the wheel's angle at time t (0..1) of the spin
 *   turnsFor(seconds)                             full turns for a spin of that length (about 1.2 a second, 2 at least)
 *   crossed(slices, a, b) → how many slice edges the pointer passed going from angle a to b (the ticks to play) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SlopWheel = root.SlopWheel || {}; root.SlopWheel.spin = api; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const TAU = Math.PI * 2;
  const mod = (x, m) => ((x % m) + m) % m;
  function slices(weights) {
    const sum = weights.reduce((s, x) => s + x, 0);
    const out = [];
    let a = 0;
    weights.forEach((w, i) => {
      const end = i === weights.length - 1 ? TAU : a + (sum > 0 ? (w / sum) * TAU : TAU / weights.length);
      out.push({ start: a, end, mid: (a + end) / 2 });
      a = end;
    });
    return out;
  }
  function at(sl, rot) {
    if (!sl.length) return -1;
    const a = mod(-rot, TAU);
    let lo = 0, hi = sl.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (a < sl[m].end) hi = m; else lo = m + 1; }
    return lo;
  }
  function plan(sl, index, rot, o = {}) {
    const s = sl[index];
    if (!s) throw new Error('No slice ' + index);
    const width = s.end - s.start, u = o.u == null ? 0.5 : Math.min(0.999, Math.max(0, o.u));
    const edge = Math.min(width * 0.15, 0.05);   // keep off the lines: at most 3° in from each edge, less in a thin slice
    const target = s.start + edge + (width - 2 * edge) * u;
    const turns = Math.max(0, Math.floor(o.turns == null ? 5 : o.turns));
    const delta = mod(-target - rot, TAU);
    return { from: rot, to: rot + turns * TAU + delta, index };
  }
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 4));
  const angleAt = (sp, t) => sp.from + (sp.to - sp.from) * ease(t);
  const turnsFor = (seconds) => Math.max(2, Math.round((Number(seconds) || 5) * 1.2));
  function crossed(sl, a, b) {
    if (sl.length < 2 || b <= a) return 0;
    // the wheel turns clockwise, so the place under the pointer runs backwards over the slices
    let n = Math.floor((b - a) / TAU) * sl.length;
    const pa = mod(-a, TAU), pb = mod(-b, TAU), rest = mod(pa - pb, TAU);
    for (const s of sl) { const d = mod(pa - s.start, TAU); if (d > 0 && d <= rest) n++; }
    return n;
  }
  return { TAU, mod, slices, at, plan, ease, angleAt, turnsFor, crossed };
});
