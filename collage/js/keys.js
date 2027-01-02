/* Slop Collage: the keyboard on a focused cell (Tab goes from cell to cell; the keys are read out by a screen reader from
 * #cl-cell-keys). In a grid or a mosaic: the arrows move the photo in its cell (Shift: further), Alt and an arrow swap it
 * with the next cell that way (the focus goes with it), + and − zoom, 0 fits it again, R turns it a quarter (Shift+R
 * back), Enter adds a photo to an empty cell, Delete or Backspace takes the photo out (it stays in the strip), S starts a
 * swap with the cell chosen next, Escape stops a swap. In freeform the arrows move the photo on the page, + and − size
 * it, [ and ] turn it, Page Up brings it to the front. Classic script; window.CL.keys.mount(). */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const S = () => CL.state, A = () => CL.act, V = () => CL.stage;
  const DIR = { ArrowLeft: ['left', -1, 0], ArrowRight: ['right', 1, 0], ArrowUp: ['up', 0, -1], ArrowDown: ['down', 0, 1] };

  function mount() {
    const layer = V().layer();
    layer.addEventListener('keydown', key);
    layer.addEventListener('focusin', (e) => { const b = e.target.closest && e.target.closest('.cl-cell'); if (b) S().select(Number(b.dataset.i)); });
    document.addEventListener('keydown', (e) => {   // Escape stops a waiting swap wherever the focus is
      if (e.key === 'Escape' && S().swapFrom() >= 0 && !document.querySelector('.sui-dlg, .sui-menu')) { S().armSwap(-1); e.preventDefault(); }
    });
  }
  function key(e) {
    const b = e.target.closest && e.target.closest('.cl-cell');
    if (!b || e.ctrlKey || e.metaKey) return;
    const i = Number(b.dataset.i), d = S().get(), c = d.cells[i], free = C.draw.isFree(d), dir = DIR[e.key];
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Enter' || e.key === ' ') {
      const from = S().swapFrom();
      if (from >= 0) { done(); if (from !== i) A().swap(from, i); else S().armSwap(-1); V().focus(S().sel()); return; }
      if (!c.photo) { done(); A().add(i); }
      return;
    }
    if (dir && e.altKey && !free) {
      const j = C.layout.near(V().frames(), i, dir[0]);
      done();
      if (j >= 0) { A().swap(i, j); V().focus(j); }
      return;
    }
    if (!c.photo) return;
    const f = V().frames()[i];
    if (dir && !e.altKey) {
      done();
      if (free) {
        const step = e.shiftKey ? 0.05 : 0.01;
        A().spot(i, (s) => ({ x: s.x + dir[1] * step, y: s.y + dir[2] * step }), 'move:' + i);
      } else {
        const step = Math.max(1, Math.min(f.w, f.h) * (e.shiftKey ? 0.1 : 0.02));
        A().pan(i, dir[1] * step, dir[2] * step);   // as a drag that way: the photo moves the way the arrow points
      }
      return;
    }
    const zoomBy = (k) => (free ? A().spot(i, (s) => ({ s: s.s * k }), 'size:' + i) : A().zoom(i, c.zoom * k));
    switch (e.key) {
      case '+': case '=': done(); zoomBy(1.1); break;
      case '-': case '_': done(); zoomBy(1 / 1.1); break;
      case '0': done(); if (!free) A().fit(i); break;
      case 'r': case 'R': done(); A().rotate(i, e.shiftKey ? -1 : 1); break;
      case 's': case 'S': if (!free) { done(); A().startSwap(i); } break;
      case '[': case ']': if (free) { done(); const step = (e.shiftKey ? 15 : 5) * (e.key === '[' ? -1 : 1); A().spot(i, (s) => ({ rot: s.rot + step }), 'turn:' + i); } break;
      case 'PageUp': if (free) { done(); A().front(i); V().focus(S().get().cells.length - 1); } break;
      case 'Delete': case 'Backspace': done(); A().remove(i); break;
      default:
    }
  }
  CL.keys = { mount };
})(window);
