/* Slop Compress: the before and after slider, with zoom. The original sits underneath and the compressed picture on top,
 * cut at the divider; both are drawn at the original's size, so a resized result is compared at the same scale and its
 * loss shows. Fit shows the whole picture; 100 % and 200 % show its pixels (where compression shows), and then a drag
 * away from the divider moves the picture. Pointer capture drags (mouse, pen, finger: the stage is a touch surface);
 * the divider is a focusable slider (arrows, Shift for 10, Home, End); + and − zoom, 0 fits, arrows move a zoomed picture.
 * Classic script; sets SlopCompress.slider:
 *   mount(stage) -> { show({ before, after, w, h, beforeTag, afterTag }), zoom(z), zoomBy(f), pos(p), state() } */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const t = (k, v) => S.t(k, v);
  const KEYS = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
  const el = (tag, cls, attrs) => { const n = document.createElement(tag); n.className = cls; for (const k in attrs || {}) n.setAttribute(k, attrs[k]); return n; };

  function mount(stage) {
    const before = el('img', 'cp-img', { alt: '', draggable: 'false' }), after = el('img', 'cp-img', { alt: '', draggable: 'false' });
    const picB = el('div', 'cp-pic'), picA = el('div', 'cp-pic'), layB = el('div', 'cp-layer cp-before'), layA = el('div', 'cp-layer cp-after');
    const divider = el('div', 'cp-divider'), handle = el('div', 'cp-handle', { role: 'slider', tabindex: '0', 'aria-valuemin': '0', 'aria-valuemax': '100', 'data-touch-surface': '' });
    const tagB = el('span', 'cp-tag cp-tag-before'), tagA = el('span', 'cp-tag cp-tag-after');
    picB.append(before); picA.append(after); layB.append(picB); layA.append(picA);
    stage.replaceChildren(layB, layA, divider, handle, tagB, tagA);
    let pos = 50, z = 'fit', k = 1, ox = 0, oy = 0, w = 1, h = 1, drag = null;

    const box = () => stage.getBoundingClientRect();
    const fitK = () => { const r = box(); return Math.min(r.width / w, r.height / h) || 1; };
    /** Keeps a zoomed picture over the stage (centred when it is smaller than the stage). */
    function clampPan() {
      const r = box(), pw = w * k, ph = h * k;
      ox = pw <= r.width ? (r.width - pw) / 2 : Math.min(0, Math.max(r.width - pw, ox));
      oy = ph <= r.height ? (r.height - ph) / 2 : Math.min(0, Math.max(r.height - ph, oy));
    }
    function paint() {
      if (z === 'fit') k = fitK();
      clampPan();
      const tf = `translate(${ox}px, ${oy}px) scale(${k})`;
      for (const p of [picB, picA]) { p.style.width = w + 'px'; p.style.height = h + 'px'; p.style.transform = tf; }
      for (const im of [before, after]) { im.style.width = w + 'px'; im.style.height = h + 'px'; }
      layA.style.clipPath = `inset(0 0 0 ${pos}%)`;
      divider.style.left = handle.style.left = pos + '%';
      handle.setAttribute('aria-valuenow', String(Math.round(pos)));
      handle.setAttribute('aria-valuetext', t('compress.view.slider_value', { a: Math.round(pos), b: Math.round(100 - pos) }));
      handle.setAttribute('aria-label', t('compress.view.slider'));
      stage.classList.toggle('is-zoomed', z !== 'fit');
      stage.dataset.zoom = z;
      // image-rendering: pixels stay square when they are looked at closely
      stage.classList.toggle('is-pixels', k >= 1.5);
    }
    function setPos(p) { pos = Math.min(100, Math.max(0, Math.round(p * 10) / 10)); paint(); }
    /** Zoom to fit, or to a scale (1 = one picture pixel a CSS pixel), keeping the point (cx, cy) of the stage still. */
    function zoom(next, cx, cy) {
      const r = box(), ax = cx == null ? r.width / 2 : cx, ay = cy == null ? r.height / 2 : cy;
      const px = (ax - ox) / k, py = (ay - oy) / k;
      z = next;
      k = next === 'fit' ? fitK() : Math.min(16, Math.max(0.05, next));
      ox = ax - px * k; oy = ay - py * k;
      paint();
      stage.dispatchEvent(new CustomEvent('cp-zoom', { detail: { zoom: z } }));
    }
    const zoomBy = (f, cx, cy) => zoom(Math.min(16, Math.max(0.05, k * f)), cx, cy);

    // touch-ok: the stage and the handle are marked data-touch-surface (touch-action: none in view.css)
    stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const r = box(), onHandle = e.target === handle || Math.abs(e.clientX - (r.left + (r.width * pos) / 100)) < 14;
      drag = { mode: z === 'fit' || onHandle ? 'divide' : 'pan', x: e.clientX, y: e.clientY, ox, oy, id: e.pointerId };
      e.preventDefault();
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* the pointer already ended */ }
      stage.classList.add('is-dragging');
      handle.focus({ preventScroll: true });
      if (drag.mode === 'divide') setPos(((e.clientX - r.left) / r.width) * 100);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const r = box();
      if (drag.mode === 'divide') setPos(((e.clientX - r.left) / r.width) * 100);
      else { ox = drag.ox + e.clientX - drag.x; oy = drag.oy + e.clientY - drag.y; paint(); }
    });
    const end = (e) => { if (drag && drag.id === e.pointerId) { drag = null; stage.classList.remove('is-dragging'); } };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('lostpointercapture', end);
    stage.addEventListener('dblclick', (e) => { const r = box(); zoom(z === 'fit' ? 1 : 'fit', e.clientX - r.left, e.clientY - r.top); });
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;   // a plain wheel scrolls the page; Ctrl and the wheel (or a pinch) zoom
      e.preventDefault();
      const r = box();
      zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    handle.addEventListener('keydown', (e) => {
      const step = KEYS[e.key];
      if (step !== undefined && (z === 'fit' || !/^Arrow(Up|Down)$/.test(e.key))) { e.preventDefault(); setPos(pos + (e.shiftKey && Math.abs(step) === 1 ? step * 10 : step)); }
      else if (e.key === 'Home') { e.preventDefault(); setPos(0); }
      else if (e.key === 'End') { e.preventDefault(); setPos(100); }
      else if (z !== 'fit' && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); oy += e.key === 'ArrowUp' ? 40 : -40; paint(); }
    });
    if (g.ResizeObserver) new g.ResizeObserver(() => paint()).observe(stage);
    else g.addEventListener('resize', paint);

    /** A picture to compare: before and after are addresses (after may be empty while it is being made). */
    function show(o) {
      const fresh = o.key !== stage.dataset.key;
      w = Math.max(1, o.w); h = Math.max(1, o.h);
      if (before.getAttribute('src') !== o.before) before.src = o.before || '';
      if (o.after) { if (after.getAttribute('src') !== o.after) after.src = o.after; layA.hidden = false; } else layA.hidden = true;
      tagB.textContent = o.beforeTag || t('compress.view.before');
      tagA.textContent = o.afterTag || t('compress.view.after');
      tagA.hidden = !o.after;
      stage.dataset.key = o.key || '';
      if (fresh) { z = 'fit'; ox = oy = 0; }
      paint();
    }
    return { show, zoom, zoomBy, pos: setPos, paint, state: () => ({ pos, zoom: z, scale: k }), handle, images: () => ({ before, after }) };
  }

  S.slider = { mount };
})(window);
