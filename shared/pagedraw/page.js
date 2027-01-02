// A printed page as a list of drawing operations in millimetres, measured from the top left of the trimmed page. An app
// lays out once; svg.js shows it, canvas.js makes a picture and pdf.js writes a PDF from the same list, so the three
// agree. Negative coordinates and ones past the page reach into the bleed. Pure; also module.exports.
//   SlopPage.create(w, h, { measure })     measure(text, { font, bold, italic, size }) -> width in mm
//   page.rect(x, y, w, h, style)  line(x1, y1, x2, y2, style)  circle(cx, cy, r, style)  path(d, style)
//   page.image(x, y, w, h, ref)            ref: { url } a picture already cropped to w:h
//   page.clip(x, y, w, h, draw)            what draw() adds is cut to the rectangle
//   style.alpha 0..1 makes a shape see-through
//   page.text(x, y, string, style)         y is the baseline; style { font, size, bold, italic, fill, align, max }
//   page.fit(string, style, max) -> string cut with … to fit      page.wrap(string, style, max, lines) -> [string]
//   page.ops, page.w, page.h
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopPage = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const rough = (text, s) => Array.from(text).reduce((w, c) => w + (c.codePointAt(0) > 0x2e7f ? 1 : /[ilI.,:;'|! ]/.test(c) ? 0.3 : /[MW@]/.test(c) ? 0.85 : 0.55), 0) * s.size;
  const round = (n) => Math.round(n * 1000) / 1000;

  function create(w, h, opts = {}) {
    const measure = opts.measure || rough;
    const ops = [];
    const add = (op) => { ops.push(op); return op; };
    const style = (s) => Object.assign({ font: 'sans', size: 3, bold: false, italic: false, fill: '#111111', align: 'left' }, s);
    const width = (text, s) => measure(String(text), style(s));

    function fit(text, s, max) {
      const chars = Array.from(String(text == null ? '' : text));
      if (width(chars.join(''), s) <= max) return chars.join('');
      let lo = 0, hi = chars.length;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (width(chars.slice(0, mid).join('').trimEnd() + '…', s) <= max) lo = mid; else hi = mid - 1; }
      return lo ? chars.slice(0, lo).join('').trimEnd() + '…' : '';
    }
    /** Words onto at most `lines` lines; scripts without spaces break between characters; the last line is cut with …. */
    function wrap(text, s, max, lines) {
      const source = String(text == null ? '' : text).trim();
      if (!source || lines < 1) return [];
      const tokens = source.match(/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]|[^\s\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]+|\s+/g) || [];
      const out = [];
      let line = '';
      for (let i = 0; i < tokens.length; i++) {
        const next = line + tokens[i];
        if (width(next.trimEnd(), s) <= max) { line = next; continue; }
        if (out.length === lines - 1) { out.push(fit((line + tokens.slice(i).join('')).trim(), s, max)); return out.filter(Boolean); }
        if (line.trim()) out.push(line.trim());
        line = tokens[i].trim() ? tokens[i] : '';
        if (width(line, s) > max) line = fit(line, s, max);
      }
      if (line.trim() && out.length < lines) out.push(line.trim());
      return out;
    }

    return {
      w, h, ops,
      rect: (x, y, rw, rh, s = {}) => add(Object.assign({ t: 'rect', x: round(x), y: round(y), w: round(rw), h: round(rh) }, s)),
      line: (x1, y1, x2, y2, s = {}) => add(Object.assign({ t: 'line', x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2), stroke: '#111111', sw: 0.2 }, s)),
      circle: (cx, cy, r, s = {}) => add(Object.assign({ t: 'circle', cx: round(cx), cy: round(cy), r: round(r) }, s)),
      path: (d, s = {}) => add(Object.assign({ t: 'path', d }, s)),
      image: (x, y, iw, ih, ref) => add({ t: 'image', x: round(x), y: round(y), w: round(iw), h: round(ih), ref }),
      clip(x, y, cw, ch, draw) {
        add({ t: 'clip', x: round(x), y: round(y), w: round(cw), h: round(ch) });
        try { draw(); } finally { add({ t: 'unclip' }); }
      },
      text(x, y, string, s = {}) {
        const st = style(s);
        const value = st.max != null ? fit(string, st, st.max) : String(string == null ? '' : string);
        if (!value) return null;
        return add({ t: 'text', x: round(x), y: round(y), s: value, font: st.font, size: round(st.size), bold: !!st.bold, italic: !!st.italic, fill: st.fill, align: st.align });
      },
      width, fit, wrap,
    };
  }

  /** The same colour as a grey (for a black-and-white print). */
  function grey(hex) {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const v = Math.round(0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)).toString(16).padStart(2, '0');
    return '#' + v + v + v;
  }
  /** A page with every colour turned grey; pictures are marked to be drawn grey. */
  const toGrey = (page) => ({ w: page.w, h: page.h, ops: page.ops.map((op) => Object.assign({}, op, op.fill ? { fill: grey(op.fill) } : null,
    op.stroke ? { stroke: grey(op.stroke) } : null, op.t === 'image' ? { grey: true } : null)) });

  return { create, grey, toGrey };
});
