/* SlopTrace, the output: outlines (shared/trace/curve.js) as SVG path data and a whole SVG document. Coordinates are
 * scaled from the traced bitmap to the picture's own pixels and rounded; the commands are relative, each step measured
 * from the rounded point before it, so rounding never drifts. Pure (no DOM): module.exports in Node,
 * window.SlopTrace.svg in a page or a worker.
 *   pathData(outlines, { scale = 1, decimals = 2 }) → 'M…z M…z'   outlines: [[segment]]; scale divides the coordinates
 *   document(layers, { width, height, title? }) → SVG text   layers: [{ fill: '#rrggbb', d }]: one <path> each, even-odd
 *   nodes(outlines) → the number of anchor points (a corner is one)
 *   hex([r, g, b]) → '#rrggbb' */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTrace = root.SlopTrace || {}).svg = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /** A number as short as SVG allows: no trailing zeros, no leading zero, no "-0". */
  function num(v, decimals) {
    let s = v.toFixed(decimals);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    if (s === '-0') s = '0';
    return s.replace(/^(-?)0\./, '$1.');
  }
  /** Path data built the short way: a command letter only when it changes, and a space only where the next number would
   *  run into the last (no space before a minus, nor before a point when the last number already has one). */
  function writer(dec) {
    let out = '', cmd = '', prev = '';
    return {
      add(letter, nums) {
        if (letter !== cmd) { out += letter; cmd = letter; prev = ''; }
        for (const v of nums) {
          const s = num(v, dec);
          if (prev && s[0] !== '-' && !(s[0] === '.' && prev.indexOf('.') >= 0)) out += ' ';
          out += s; prev = s;
        }
      },
      close() { out += 'z'; cmd = ''; prev = ''; },
      text: () => out,
    };
  }
  function pathData(outlines, o = {}) {
    const k = 1 / (o.scale || 1), dec = o.decimals == null ? 2 : o.decimals, f = Math.pow(10, dec);
    const r = (v) => Math.round(v * k * f) / f, W = writer(dec);
    for (const segs of outlines) {
      if (!segs.length) continue;
      const last = segs[segs.length - 1].p;
      let cx = r(last.x), cy = r(last.y);
      W.add('M', [cx, cy]);
      // a point from the current one, rounded the same way; to() then moves the current point there
      const from = (p) => [Math.round((r(p.x) - cx) * f) / f, Math.round((r(p.y) - cy) * f) / f];
      const to = (p) => { const o = from(p); cx = r(p.x); cy = r(p.y); return o; };
      for (const s of segs) {
        if (s.corner) W.add('l', to(s.v).concat(to(s.p)));
        else W.add('c', from(s.c1).concat(from(s.c2), to(s.p)));   // both handles and the end measured from the start
      }
      W.close();
    }
    return W.text();
  }
  const nodes = (outlines) => outlines.reduce((n, s) => n + s.length, 0);
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const esc = (s) => String(s).replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[ch]);
  function svgDocument(layers, o = {}) {
    const w = Math.max(1, Math.round(o.width || 1)), h = Math.max(1, Math.round(o.height || 1));
    const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
    const title = o.title ? `<title>${esc(o.title)}</title>` : '';
    const body = layers.filter((l) => l.d).map((l) => `<path fill="${esc(l.fill)}" fill-rule="evenodd" d="${l.d}"/>`).join('\n');
    return head + title + (body ? '\n' + body + '\n' : '') + '</svg>\n';
  }

  return { pathData, document: svgDocument, nodes, hex, num };
});
