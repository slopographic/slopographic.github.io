/* Slop Diagram: the words in a box. Pure, no DOM; a UMD module (window.SlopDiagram.text, or require() in Node).
 * The screen and the exports draw a box's text the same way, so it is laid out here once, from a width estimate per
 * character (no canvas needed, the same in Node and in every browser):
 *   measure(s, size)            the width of one line at a font size
 *   wrap(s, maxWidth, size)     the lines: the text's own line breaks, then words wrapped to the width (a word that is
 *                               longer than the width is broken)
 *   area(node)                  the part of a shape the text may use { w, h, cy } (a diamond's and a circle's middle)
 *   lines(node)                 { lines, size, lineH }: the wrapped lines that fit, the last one cut with … when not all do
 *   fitSize(shape, text)        [w, h] a new box needs so its text fits on a few lines (the shape's size at least) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).text = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const SIZE = 14, LINE = 1.3, PAD_X = 12, PAD_Y = 8;
  const MIN = { box: [140, 60], rounded: [140, 60], diamond: [150, 90], circle: [90, 90], cylinder: [120, 80], note: [150, 80] };
  const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/;
  /** A character's width in em. */
  function em(ch) {
    if (WIDE.test(ch)) return 1;
    if (/\p{Extended_Pictographic}/u.test(ch)) return 1.15;
    if (/[mwMW@%]/.test(ch)) return 0.86;
    if (/[il.,:;|!'`]/.test(ch)) return 0.3;
    if (/[fjrt()[\]{} \-/"]/.test(ch)) return 0.38;
    if (/[A-Z]/.test(ch)) return 0.66;
    if (/[0-9]/.test(ch)) return 0.57;
    return 0.54;
  }
  const measure = (s, size = SIZE) => { let w = 0; for (const ch of String(s)) w += em(ch); return w * size; };

  function wrap(s, maxWidth, size = SIZE) {
    const out = [];
    for (const para of String(s == null ? '' : s).split('\n')) {
      const words = para.split(/ +/);
      let line = '';
      for (const w of words) {
        if (measure(w, size) > maxWidth) {   // a word longer than the line: on lines of its own, broken where it must
          if (line) out.push(line);
          let chunk = '';
          for (const ch of w) { if (chunk && measure(chunk + ch, size) > maxWidth) { out.push(chunk); chunk = ch; } else chunk += ch; }
          line = chunk;
          continue;
        }
        const next = line ? line + ' ' + w : w;
        if (line && measure(next, size) > maxWidth) { out.push(line); line = w; } else line = next;
      }
      out.push(line);
    }
    return out;
  }
  function lidOf(n) { return Math.min(n.h * 0.18, 18); }
  function area(n) {
    if (n.shape === 'diamond') return { w: n.w * 0.62, h: n.h * 0.62, cy: n.y + n.h / 2 };
    if (n.shape === 'circle') return { w: n.w * 0.74, h: n.h * 0.74, cy: n.y + n.h / 2 };
    if (n.shape === 'cylinder') { const l = lidOf(n); return { w: n.w - 2 * PAD_X, h: n.h - 2 * l - PAD_Y, cy: n.y + l + (n.h - l) / 2 }; }
    if (n.shape === 'note') return { w: n.w - 2 * PAD_X - 6, h: n.h - 2 * PAD_Y, cy: n.y + n.h / 2 };
    return { w: n.w - 2 * PAD_X, h: n.h - 2 * PAD_Y, cy: n.y + n.h / 2 };
  }
  function lines(n, size = SIZE) {
    const a = area(n), lineH = size * LINE, all = wrap(n.text || '', Math.max(size, a.w), size);
    const fit = Math.max(1, Math.floor((a.h + size * 0.35) / lineH));
    if (all.length <= fit) return { lines: all, size, lineH, cy: a.cy };
    const kept = all.slice(0, fit);
    let last = kept[fit - 1];
    while (last && measure(last + '…', size) > a.w) last = last.slice(0, -1);
    kept[fit - 1] = last + '…';
    return { lines: kept, size, lineH, cy: a.cy };
  }
  /** The size of a new box: as wide as its longest line (up to a limit), as tall as its lines. */
  function fitSize(shape, s) {
    const [mw, mh] = MIN[shape] || MIN.box, size = SIZE, lineH = size * LINE;
    const scale = shape === 'diamond' ? 1 / 0.62 : shape === 'circle' ? 1 / 0.74 : 1;
    const widest = Math.max(0, ...String(s || '').split('\n').map((l) => measure(l, size)));
    const inner = Math.min(Math.max(widest, 40), 220), ls = wrap(s || '', inner, size);
    const textW = Math.max(...ls.map((l) => measure(l, size)), 0);
    let w = Math.max(mw, Math.ceil(((textW + 2 * PAD_X + 4) * scale) / 10) * 10);
    let h = Math.max(mh, Math.ceil(((ls.length * lineH + 2 * PAD_Y + (shape === 'cylinder' ? 28 : 0)) * scale) / 10) * 10);
    if (shape === 'circle') w = h = Math.max(w, h);
    return [w, h];
  }
  return { SIZE, LINE, measure, wrap, area, lines, fitSize };
});
