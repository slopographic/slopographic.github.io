/* Slop Audio: drawing the wave. Classic script, after the core scripts: SlopAudio.draw.
 * Every colour is the theme's (--sl-* tokens from shared/theme/theme.js), read when the theme changes; the wave is the accent,
 * darkened or lightened until it reads on the panel colour (3:1), so it shows in every theme, light and dark.
 *   colours()                          the palette, made again on 'slop-theme'
 *   main(cv, st)                       the zoomed wave: st { doc, start, fpp, sel, cursor, play, parts, hover }
 *   overview(cv, st)                   the whole file, the part on screen as a box
 *   RULER                              the time ruler's height on the main wave (CSS px) */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), P = A.peaks, T = A.time;
  const RULER = 20;
  let pal = null;

  /** Any CSS colour as [r, g, b] (a canvas normalises what it is given to #rrggbb or rgba()). */
  const probe = document.createElement('canvas').getContext('2d');
  function rgb(css, fallback) {
    probe.fillStyle = fallback; probe.fillStyle = css || fallback;
    const s = String(probe.fillStyle);
    if (s[0] === '#') return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    const m = s.match(/[\d.]+/g) || [0, 0, 0];
    return m.slice(0, 3).map(Number);
  }
  const mix = (a, b, k) => a.map((v, i) => Math.round(v * (1 - k) + b[i] * k));
  const css = (c, alpha = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  function colours() {
    if (pal) return pal;
    const s = getComputedStyle(document.documentElement), v = (n, f) => rgb(s.getPropertyValue(n).trim(), f);
    const bg = v('--sl-surface', '#1f1f1f'), page = v('--sl-background', '#161616'), text = v('--sl-text', '#ececec');
    const line = v('--sl-border', '#333333');
    let wave = v('--sl-accent', '#d4ff3a');
    for (let k = 0.15; contrast(wave, bg) < 3 && k <= 1; k += 0.15) wave = mix(v('--sl-accent', '#d4ff3a'), text, k);
    pal = { bg, page, text, line, wave, rms: mix(wave, text, 0.35), dim: mix(wave, bg, 0.45), sel: css(wave, 0.2), selEdge: css(wave, 0.9),
      muted: css(text, 0.62), faint: css(text, 0.16), head: css(text, 1), cursor: css(text, 0.7), box: css(wave, 0.12) };
    return pal;
  }
  g.addEventListener('slop-theme', () => { pal = null; });

  /** The canvas at its CSS size in device pixels; returns its 2D context with CSS-pixel units, and the size. */
  function prepare(cv) {
    const dpr = Math.max(1, Math.min(3, g.devicePixelRatio || 1)), w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const x = cv.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { x, w, h, dpr };
  }
  /** A tick step in seconds that leaves at least `px` pixels between labels. */
  function step(fpp, rate, px) {
    const steps = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
    const per = (px * fpp) / rate;
    return steps.find((s) => s >= per) || 3600;
  }
  /** The wave in [top, top + height): a bar per device pixel from the lowest to the highest sample under it (and the
   *  loudness inside), or, zoomed in past one sample a pixel, a line through the samples (with a dot on each up close). */
  function wave(x, d, start, fpp, w, top, height, dpr, colour, rmsColour, from, to) {
    const mid = top + height / 2, amp = height / 2 - 2, f = fpp / dpr, u = 1 / dpr;
    const y = (v) => mid - Math.max(-1, Math.min(1, v)) * amp;
    if (f < 1) {
      const first = Math.max(0, Math.floor(start)), last = Math.min(d.len, Math.ceil(start + fpp * w) + 1);
      const pts = P.columns(d, first, 1, Math.max(0, last - first)), px = (k) => (first + k - start) / fpp;
      x.strokeStyle = colour[0]; x.lineWidth = 1.25; x.beginPath();
      for (let k = 0; k < pts.max.length; k++) { if (k) x.lineTo(px(k), y(pts.max[k])); else x.moveTo(px(k), y(pts.max[k])); }
      x.stroke();
      if (f < 0.25) { x.fillStyle = colour[0]; for (let k = 0; k < pts.max.length; k++) x.fillRect(px(k) - 1.5, y(pts.max[k]) - 1.5, 3, 3); }
      return;
    }
    const cols = Math.round(w * dpr), c = P.columns(d, start, f, cols);
    let last = '';
    for (let i = 0; i < cols; i++) {
      const fr = start + i * f, fill = from != null && (fr < from || fr >= to) ? colour[1] : colour[0];
      if (fill !== last) { x.fillStyle = fill; last = fill; }
      const y0 = y(c.max[i]), y1 = y(c.min[i]);
      x.fillRect(i * u, y0, u, Math.max(u, y1 - y0));
    }
    if (rmsColour && f > 2) {
      x.fillStyle = rmsColour;
      for (let i = 0; i < cols; i++) { const r = Math.min(1, c.rms[i]) * amp; if (r > 0.5) x.fillRect(i * u, mid - r, u, r * 2); }
    }
  }

  function main(cv, st) {
    const { x, w, h, dpr } = prepare(cv), p = colours();
    x.fillStyle = css(p.bg); x.fillRect(0, 0, w, h);
    const d = st.doc;
    if (!d || !d.len) return;
    const fx = (fr) => (fr - st.start) / st.fpp, top = RULER, height = h - RULER;
    // the ruler
    x.fillStyle = css(p.page); x.fillRect(0, 0, w, RULER);
    x.fillStyle = p.faint; x.fillRect(0, RULER - 1, w, 1);
    const s = step(st.fpp, d.rate, 84), t0 = Math.floor((st.start / d.rate) / s) * s, places = s < 0.01 ? 3 : s < 0.1 ? 2 : s < 1 ? 1 : 0;
    x.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif'; x.textBaseline = 'middle';
    for (let sec = t0; sec * d.rate <= st.start + st.fpp * w; sec += s) {
      const px = Math.round(fx(sec * d.rate)) + 0.5;
      if (px < -1) continue;
      x.fillStyle = p.faint; x.fillRect(px, RULER - 7, 1, 6); x.fillRect(px, RULER, 1, height);
      x.fillStyle = p.muted; x.fillText(T.clock(Math.max(0, Math.round(sec / s) * s), places), px + 4, RULER / 2);
    }
    // the selection, the wave, the middle line
    const sel = st.sel;
    if (sel) {
      const a = Math.max(0, fx(sel.a)), b = Math.min(w, fx(sel.b));
      if (b > a) { x.fillStyle = p.sel; x.fillRect(a, top, Math.max(1, b - a), height); }
      x.fillStyle = p.selEdge;
      for (const e of [fx(sel.a), fx(sel.b)]) if (e >= -2 && e <= w + 2) { x.fillRect(Math.round(e) - 1, top, 2, height); x.beginPath(); x.moveTo(e - 6, top); x.lineTo(e + 6, top); x.lineTo(e, top + 8); x.fill(); }
    }
    x.fillStyle = p.faint; x.fillRect(0, top + height / 2, w, 1);
    wave(x, d, st.start, st.fpp, w, top, height, dpr, [css(p.wave), css(sel ? p.dim : p.wave)], css(p.rms), sel ? sel.a : null, sel ? sel.b : null);
    // the files joined, each named where it starts
    if (st.parts && st.parts.length > 1) {
      x.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
      st.parts.forEach((pt, i) => {
        const px = fx(pt.a);
        if (px > w || fx(pt.b) < 0) return;
        if (i) { x.fillStyle = p.muted; for (let y = top; y < h; y += 6) x.fillRect(Math.round(px), y, 1, 3); }
        const label = pt.tag || '', lx = Math.max(2, px + 4), tw = Math.min(180, x.measureText(label).width + 8);
        x.fillStyle = css(p.page, 0.85); x.fillRect(lx, top + 4, tw, 16);
        x.fillStyle = css(p.text); x.save(); x.beginPath(); x.rect(lx, top + 4, tw, 16); x.clip(); x.fillText(label, lx + 4, top + 12); x.restore();
      });
    }
    // where pasting goes, and what is heard now
    const cx = fx(st.cursor);
    if (cx >= 0 && cx <= w) { x.fillStyle = p.cursor; x.fillRect(Math.round(cx), 0, 1, h); }
    if (st.play != null) { const px = fx(st.play); if (px >= 0 && px <= w) { x.fillStyle = p.head; x.fillRect(Math.round(px) - 1, 0, 2, h); } }
  }

  function overview(cv, st) {
    const { x, w, h, dpr } = prepare(cv), p = colours();
    x.fillStyle = css(p.page); x.fillRect(0, 0, w, h);
    const d = st.doc;
    if (!d || !d.len) return;
    const fpp = d.len / w, fx = (fr) => fr / fpp;
    if (st.sel) { x.fillStyle = p.sel; x.fillRect(fx(st.sel.a), 0, Math.max(1, fx(st.sel.b) - fx(st.sel.a)), h); }
    wave(x, d, 0, fpp, w, 2, h - 4, dpr, [p.muted, p.muted], null, null, null);
    const a = fx(st.start), b = fx(st.start + st.fpp * st.width);
    x.fillStyle = p.box; x.fillRect(a, 0, Math.max(3, b - a), h);
    x.strokeStyle = p.selEdge; x.lineWidth = 1.5; x.strokeRect(a + 0.75, 0.75, Math.max(3, b - a) - 1.5, h - 1.5);
    if (st.play != null) { x.fillStyle = p.head; x.fillRect(Math.round(fx(st.play)), 0, 1, h); }
  }
  A.draw = { colours, main, overview, RULER };
})(typeof window !== 'undefined' ? window : globalThis);
