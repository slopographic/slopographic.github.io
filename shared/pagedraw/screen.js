// A page (page.js) on screen as SVG and as a picture on a canvas. Both take the bleed, so what is printed past the trim
// is visible when asked for. Classic script (browser), after fonts.js. window.SlopPageScreen:
//   svg(page, { bleed = 0 }) -> SVGElement, its viewBox in millimetres
//   canvas(page, { dpi = 150, bleed = 0 }) -> Promise<HTMLCanvasElement>   pictures are waited for; its context is left
//                                                                          in pixels, as a new canvas has it
//   png(canvas, dpi) -> Promise<Blob | null>      the PNG file, saying how large it is in print; null when it is too large
//   withDpi(bytes, dpi) -> the bytes of a PNG with its resolution (pHYs) set
(function () {
  'use strict';
  if (window.SlopPageScreen) return;
  const NS = 'http://www.w3.org/2000/svg';
  const F = () => window.SlopPageFonts;
  const node = (name, attrs) => {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
    return n;
  };
  const paint = (op) => ({ fill: op.fill || 'none', stroke: op.stroke || null, 'stroke-width': op.stroke ? op.sw || 0.2 : null, 'stroke-dasharray': op.dash ? op.dash.join(' ') : null,
    opacity: op.alpha == null ? null : op.alpha });
  let clips = 0;
  const ANCHOR = { left: 'start', center: 'middle', right: 'end' };
  /** Does a line read from the right? Its first letter says so, as in the PDF; else an emoji or a quote that ends an
   * Arabic line would jump to its front. */
  const rtl = (s) => /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test((/\p{L}/u.exec(s) || [''])[0]);

  function svg(page, opts = {}) {
    const b = opts.bleed || 0;
    const root = node('svg', { viewBox: `${-b} ${-b} ${page.w + 2 * b} ${page.h + 2 * b}`, xmlns: NS, 'text-rendering': 'geometricPrecision' });
    root.append(node('rect', { x: -b, y: -b, width: page.w + 2 * b, height: page.h + 2 * b, fill: '#ffffff' }));
    const stack = [root];
    for (const op of page.ops) {
      const host = stack[stack.length - 1];
      if (op.t === 'clip') {
        const id = 'pd-clip-' + ++clips, path = node('clipPath', { id }), group = node('g', { 'clip-path': `url(#${id})` });
        path.append(node('rect', { x: op.x, y: op.y, width: op.w, height: op.h }));
        host.append(path, group);
        stack.push(group);
      } else if (op.t === 'unclip') { if (stack.length > 1) stack.pop(); }
      else if (op.t === 'rect') host.append(node('rect', Object.assign({ x: op.x, y: op.y, width: op.w, height: op.h, rx: op.r || null }, paint(op))));
      else if (op.t === 'line') host.append(node('line', { x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2, stroke: op.stroke, 'stroke-width': op.sw, 'stroke-dasharray': op.dash ? op.dash.join(' ') : null, opacity: op.alpha == null ? null : op.alpha }));
      else if (op.t === 'circle') host.append(node('circle', Object.assign({ cx: op.cx, cy: op.cy, r: op.r }, paint(op))));
      else if (op.t === 'path') host.append(node('path', Object.assign({ d: op.d, 'stroke-linecap': 'round' }, paint(op))));
      else if (op.t === 'image' && op.ref && op.ref.url) {
        const im = node('image', { x: op.x, y: op.y, width: op.w, height: op.h, href: op.ref.url, preserveAspectRatio: 'none' });
        if (op.grey) im.setAttribute('style', 'filter:grayscale(1)');
        if (op.turn) im.setAttribute('transform', `rotate(${op.turn.deg} ${op.turn.x} ${op.turn.y})`);
        if (op.alpha != null) im.setAttribute('opacity', op.alpha);
        host.append(im);
      } else if (op.t === 'text') {
        const back = rtl(op.s), side = back && op.align !== 'center' ? (op.align === 'right' ? 'start' : 'end') : ANCHOR[op.align] || 'start';   // an anchor counts from where the line begins
        const t = node('text', { x: op.x, y: op.y, 'font-size': op.size, fill: op.fill, 'text-anchor': side, direction: back ? 'rtl' : null,
          'font-family': F() ? F().css(op.font, op.s) : 'sans-serif', 'font-weight': op.bold ? 700 : 400, 'font-style': op.italic ? 'italic' : null });
        t.textContent = op.s;
        t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');   // two spaces stay two, as they are measured and printed
        if (op.turn) t.setAttribute('transform', `rotate(${op.turn.deg} ${op.turn.x} ${op.turn.y})`);
        if (op.alpha != null) t.setAttribute('opacity', op.alpha);
        host.append(t);
      }
    }
    return root;
  }

  const pictures = new Map();
  function picture(url) {
    if (!pictures.has(url)) {
      const im = new Image();
      im.src = url;
      pictures.set(url, im.decode().then(() => im, () => null));
      if (pictures.size > 60) pictures.delete(pictures.keys().next().value);
    }
    return pictures.get(url);
  }

  async function canvas(page, opts = {}) {
    const dpi = opts.dpi || 150, b = opts.bleed || 0, k = dpi / 25.4;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((page.w + 2 * b) * k));
    c.height = Math.max(1, Math.round((page.h + 2 * b) * k));
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, b * k, b * k);
    const stroke = (op) => { if (op.fill) { g.fillStyle = op.fill; g.fill(); } if (op.stroke) { g.strokeStyle = op.stroke; g.lineWidth = op.sw || 0.2; g.setLineDash(op.dash || []); g.stroke(); g.setLineDash([]); } };
    for (const op of page.ops) {
      g.globalAlpha = op.alpha == null ? 1 : op.alpha;
      if (op.t === 'clip') { g.save(); g.beginPath(); g.rect(op.x, op.y, op.w, op.h); g.clip(); }
      else if (op.t === 'unclip') g.restore();
      else if (op.t === 'rect') { g.beginPath(); if (op.r && g.roundRect) g.roundRect(op.x, op.y, op.w, op.h, op.r); else g.rect(op.x, op.y, op.w, op.h); stroke(op); }
      else if (op.t === 'line') { g.beginPath(); g.moveTo(op.x1, op.y1); g.lineTo(op.x2, op.y2); stroke({ stroke: op.stroke, sw: op.sw, dash: op.dash }); }
      else if (op.t === 'circle') { g.beginPath(); g.arc(op.cx, op.cy, op.r, 0, Math.PI * 2); stroke(op); }
      else if (op.t === 'path') { g.lineCap = 'round'; const p = new Path2D(op.d); if (op.fill) { g.fillStyle = op.fill; g.fill(p); } if (op.stroke) { g.strokeStyle = op.stroke; g.lineWidth = op.sw || 0.2; g.stroke(p); } }
      else if (op.t === 'image' && op.ref && op.ref.url) {
        const im = await picture(op.ref.url);
        if (!im) continue;
        g.save();
        turn(g, op.turn);
        g.filter = op.grey ? 'grayscale(1)' : 'none';
        g.drawImage(im, op.x, op.y, op.w, op.h);
        g.restore();
      } else if (op.t === 'text') {
        // canvas has no sub-pixel font sizes worth trusting at a few units: draw at 100 and scale down
        g.save();
        turn(g, op.turn);
        g.translate(op.x, op.y);
        g.scale(op.size / 100, op.size / 100);
        g.font = `${op.italic ? 'italic ' : ''}${op.bold ? 700 : 400} 100px ${F() ? F().css(op.font, op.s) : 'sans-serif'}`;
        g.fillStyle = op.fill;
        g.textAlign = op.align;
        g.textBaseline = 'alphabetic';
        g.direction = rtl(op.s) ? 'rtl' : 'ltr';
        g.fillText(op.s, 0, 0);
        g.restore();
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    return c;
  }
  function turn(g, t) {
    if (!t) return;
    g.translate(t.x, t.y);
    g.rotate((t.deg * Math.PI) / 180);
    g.translate(-t.x, -t.y);
  }

  /* A PNG without its resolution is taken for 72 or 96 dots an inch, and an A4 page for a poster. */
  function crc32(bytes) {
    let crc = ~0;
    for (const b of bytes) { crc ^= b; for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1; }
    return ~crc >>> 0;
  }
  function withDpi(bytes, dpi) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), name = (at) => String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const header = 8 + 12 + view.getUint32(8);   // the signature, then the IHDR chunk, which comes first
    let at = header, old = 0;
    while (at < bytes.length && name(at) !== 'IDAT') { const size = 12 + view.getUint32(at); if (name(at) === 'pHYs') { old = size; break; } at += size; }
    const chunk = new Uint8Array(21), c = new DataView(chunk.buffer), perMetre = Math.round(dpi / 0.0254);
    c.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4);
    c.setUint32(8, perMetre); c.setUint32(12, perMetre);
    chunk[16] = 1;   // the unit is the metre
    c.setUint32(17, crc32(chunk.subarray(4, 17)));
    const from = old ? at : header, out = new Uint8Array(bytes.length - old + 21);
    out.set(bytes.subarray(0, from));
    out.set(chunk, from);
    out.set(bytes.subarray(from + old), from + 21);
    return out;
  }
  async function png(c, dpi) {
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    return blob && new Blob([withDpi(new Uint8Array(await blob.arrayBuffer()), dpi)], { type: 'image/png' });
  }

  window.SlopPageScreen = { svg, canvas, png, withDpi };
})();
