/* Slop Wheel: drawing the wheel on its canvas. The slices and their names are drawn once into a picture of the wheel
 * (bake: again only when the entries, the size or the theme change); each frame of a spin only turns that picture, so a
 * spin of a thousand entries stays smooth. Colours: the theme's tokens (--sl-*, read from the page) and the slice
 * palette made from its accent (core/palette.js). The pointer sits at the top, a triangle pointing into the wheel.
 *   WH.draw.tokens() → { background, surface, text, accent, border, dark }
 *   WH.draw.bake(entries, slices, px, tokens) → { canvas, r }   px: the canvas's size in device pixels
 *   WH.draw.frame(ctx, baked, rot, tokens, { win, hub, empty })   one frame; win: the index to keep bright (the others
 *       dimmed, after a spin); hub: the word in the middle; empty: no entries (a dashed outline only)
 * Classic script. */
(function (g) {
  'use strict';
  const P = () => g.SlopWheel.palette, TAU = Math.PI * 2, UP = -Math.PI / 2;
  function tokens() {
    const cs = g.getComputedStyle(document.documentElement), v = (k, d) => (cs.getPropertyValue(k) || '').trim() || d;
    const out = { background: v('--sl-background', '#161616'), surface: v('--sl-surface', '#1f1f1f'), text: v('--sl-text', '#ececec'),
      accent: v('--sl-accent', '#d4ff3a'), border: v('--sl-border', '#444444'), onAccent: v('--sl-on-accent', '#0b1300') };
    const rgb = P().hexToRgb(out.background);
    out.dark = rgb ? (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 < 0.5 : true;
    return out;
  }
  const FONT = (px, weight) => `${weight || 600} ${Math.round(px)}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
  /** The text cut with an ellipsis to fit max px (binary search on the length). */
  function fit(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    let lo = 0, hi = text.length;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ctx.measureText(text.slice(0, m) + '…').width <= max) lo = m; else hi = m - 1; }
    return lo ? text.slice(0, lo).trimEnd() + '…' : '';
  }
  function bake(entries, sl, px, tk) {
    const c = document.createElement('canvas');
    c.width = c.height = Math.max(1, Math.round(px));
    const ctx = c.getContext('2d'), r = c.width / 2 - Math.max(6, c.width * 0.035), n = entries.length;
    ctx.translate(c.width / 2, c.width / 2);
    if (!n) return { canvas: c, r };
    const pal = P().palette(tk.accent, tk.dark, 8);
    sl.forEach((s, i) => {
      const col = pal[P().colourOf(i, n, pal.length)];
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, s.start + UP, s.end + UP); ctx.closePath();
      ctx.fillStyle = col.fill; ctx.fill();
      if (n > 1 && n <= 240) { ctx.strokeStyle = tk.surface; ctx.lineWidth = Math.max(1, px / 400); ctx.stroke(); }
    });
    // the names, along the radius, ending near the rim
    const hub = r * 0.17, inner = hub + r * 0.06, outer = r - r * 0.05, room = outer - inner;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    sl.forEach((s, i) => {
      const w = s.end - s.start, chord = 2 * (r * 0.72) * Math.sin(Math.min(w, Math.PI) / 2);
      const size = Math.min(r * 0.1, chord * 0.62, Math.max(px / 36, 11));
      if (size < Math.max(8, px / 90)) return;   // too thin to read: the colour alone
      ctx.save();
      ctx.rotate(s.mid + UP);
      ctx.font = FONT(size);
      ctx.fillStyle = pal[P().colourOf(i, n, pal.length)].ink;
      const label = fit(ctx, entries[i].label, room);
      if (label) ctx.fillText(label, outer, 0);
      ctx.restore();
    });
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
    ctx.lineWidth = Math.max(2, px / 160); ctx.strokeStyle = tk.border; ctx.stroke();
    return { canvas: c, r };
  }
  function pointer(ctx, cx, top, size, tk) {
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.62, top - size * 0.2);
    ctx.lineTo(cx + size * 0.62, top - size * 0.2);
    ctx.lineTo(cx, top + size);
    ctx.closePath();
    ctx.fillStyle = tk.accent; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, size / 9); ctx.strokeStyle = tk.text; ctx.stroke();
  }
  function frame(ctx, baked, rot, tk, o = {}) {
    const W = ctx.canvas.width, cx = W / 2, r = baked.r;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, W);
    if (o.empty) {
      ctx.beginPath(); ctx.arc(cx, cx, r, 0, TAU);
      ctx.fillStyle = tk.surface; ctx.fill();
      ctx.setLineDash([W / 60, W / 80]); ctx.lineWidth = Math.max(2, W / 200); ctx.strokeStyle = tk.border; ctx.stroke(); ctx.setLineDash([]);
      return;
    }
    ctx.save();
    ctx.translate(cx, cx); ctx.rotate(rot); ctx.drawImage(baked.canvas, -cx, -cx);
    if (o.win != null && o.slices && o.slices[o.win]) {
      const s = o.slices[o.win];
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.globalAlpha = 0.6; ctx.fillStyle = tk.background; ctx.fill(); ctx.globalAlpha = 1;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, s.start + UP, s.end + UP); ctx.closePath(); ctx.clip();
      ctx.drawImage(baked.canvas, -cx, -cx);
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, s.start + UP, s.end + UP); ctx.closePath();
      ctx.lineWidth = Math.max(3, W / 120); ctx.strokeStyle = tk.text; ctx.stroke();
    }
    ctx.restore();
    // the hub: the word that says a tap spins
    const hub = r * 0.17;
    ctx.beginPath(); ctx.arc(cx, cx, hub, 0, TAU);
    ctx.fillStyle = tk.surface; ctx.fill(); ctx.lineWidth = Math.max(2, W / 200); ctx.strokeStyle = tk.border; ctx.stroke();
    if (o.hub) {
      ctx.fillStyle = tk.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = FONT(Math.max(10, hub * 0.42), 700);
      const word = fit(ctx, o.hub, hub * 1.7);
      if (word) ctx.fillText(word, cx, cx);
    }
    pointer(ctx, cx, cx - r - W * 0.012, Math.max(14, W * 0.055), tk);
  }
  g.WH = g.WH || {};
  g.WH.draw = { tokens, bake, frame, fit };
})(window);
