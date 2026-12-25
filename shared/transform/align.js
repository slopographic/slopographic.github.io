/* Shared transform helper: align and distribute boxes. Pure maths on axis-aligned { x, y, w, h } boxes (an app passes
   each object's bounds with its rotation in them) that returns how far each box moves; the app applies the moves as
   one undo step. Used by Slides and Slop Press. window.SlopAlign: bounds, align and distribute. Classic script, no
   dependencies. See HANDOFF.md. */
(function (root) {
  'use strict';
  const num = (n) => (typeof n === 'number' && isFinite(n) ? n : 0);

  /** The box around all boxes, or null for none. */
  function bounds(boxes) {
    if (!boxes || !boxes.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    boxes.forEach((b) => {
      x0 = Math.min(x0, num(b.x)); y0 = Math.min(y0, num(b.y));
      x1 = Math.max(x1, num(b.x) + num(b.w)); y1 = Math.max(y1, num(b.y) + num(b.h));
    });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** The moves [{ dx, dy }] (in box order) that line the boxes up. how: left, hcenter, right, top, vcenter or bottom.
      ref is the box they line up with (a page or the slide); by default the box around the selection. */
  function align(boxes, how, ref) {
    const r = ref || bounds(boxes);
    return (boxes || []).map((b) => {
      let dx = 0, dy = 0;
      if (r) {
        if (how === 'left') dx = r.x - b.x;
        else if (how === 'hcenter') dx = r.x + r.w / 2 - (b.x + b.w / 2);
        else if (how === 'right') dx = r.x + r.w - (b.x + b.w);
        else if (how === 'top') dy = r.y - b.y;
        else if (how === 'vcenter') dy = r.y + r.h / 2 - (b.y + b.h / 2);
        else if (how === 'bottom') dy = r.y + r.h - (b.y + b.h);
      }
      return { dx, dy };
    });
  }

  /** The moves [{ dx, dy }] (in box order) that spread three or more boxes between the outermost two, which stay put.
      how: 'h' or 'v' for equal gaps across or down, 'hcenter' or 'vcenter' for equal steps between the centres.
      Fewer than three boxes do not move. */
  function distribute(boxes, how) {
    const list = boxes || [], out = list.map(() => ({ dx: 0, dy: 0 }));
    if (list.length < 3) return out;
    const across = how === 'h' || how === 'hcenter', centres = how === 'hcenter' || how === 'vcenter';
    const pos = (b) => (across ? b.x : b.y), size = (b) => (across ? b.w : b.h);
    const order = list.map((b, i) => i).sort((a, b) => pos(list[a]) + size(list[a]) / 2 - (pos(list[b]) + size(list[b]) / 2));
    const first = list[order[0]], last = list[order[order.length - 1]], n = order.length;
    const set = (i, to) => { out[i] = across ? { dx: to - list[i].x, dy: 0 } : { dx: 0, dy: to - list[i].y }; };
    if (centres) {
      const c0 = pos(first) + size(first) / 2, c1 = pos(last) + size(last) / 2;
      order.forEach((i, k) => set(i, c0 + (c1 - c0) * k / (n - 1) - size(list[i]) / 2));
    } else {
      const total = order.reduce((s, i) => s + size(list[i]), 0);
      const gap = (pos(last) + size(last) - pos(first) - total) / (n - 1);
      let at = pos(first);
      order.forEach((i) => { set(i, at); at += size(list[i]) + gap; });
    }
    return out;
  }

  root.SlopAlign = { bounds, align, distribute };
})(typeof window !== 'undefined' ? window : globalThis);
