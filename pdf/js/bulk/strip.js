/* Slop PDF — All pages: the filmstrip in the panel. Every page of the choice as a small picture (turned as it is shown)
   with its areas drawn on it: a press shows that page on the screen (to look, or to adjust its areas there); the tick
   leaves it out or puts it back; "Nothing inside" marks a page whose areas hold no ink and no annotation (read from the
   picture, so it is quick and rough: Apply reads a sharper render); "Adjusted" a page with its own areas. Pictures load
   as they scroll into view (an IntersectionObserver on the strip) from the shared thumbnail cache (E.thumbURL). Loaded on
   demand (<template id="pdf-bulk">). Classic script. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, Ed = SP.editor, K = SP.bulk, B = window.SlopPdfBulk, h = U.h, t = U.t;
  var TH = 84;   // the pictures' height, CSS px
  var seen = new Map();   // page id → { key, some } what its picture showed in its areas
  var cur = null;         // { el, items: Map id → item, io }

  function keyOf(p, rects) { return p.f + '|' + p.i + '|' + E.rotation(p) + E.cropKey(p) + '|' + JSON.stringify(rects); }
  /** Whether the page's picture showed nothing in its areas (null: not read yet). */
  K.seenEmpty = function (id) {
    var p = E.pageById(id), s = seen.get(id);
    if (!p || !s || s.key !== keyOf(p, K.rectsOf(p))) return null;
    return !s.some;
  };
  /** The unturned picture drawn turned by R (clockwise) on a canvas of the view size. */
  function drawTurned(ctx, img, R, cw, ch) {
    ctx.save();
    if (R === 90) { ctx.translate(cw, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(img, 0, 0, ch, cw); }
    else if (R === 180) { ctx.translate(cw, ch); ctx.rotate(Math.PI); ctx.drawImage(img, 0, 0, cw, ch); }
    else if (R === 270) { ctx.translate(0, ch); ctx.rotate(-Math.PI / 2); ctx.drawImage(img, 0, 0, ch, cw); }
    else ctx.drawImage(img, 0, 0, cw, ch);
    ctx.restore();
  }
  /** Tells the panel (its count) once a burst of readings is over. */
  var told = 0;
  function tell() { clearTimeout(told); told = setTimeout(function () { K.changed(); }, 120); }
  /** Reads what the picture shows in the page's areas (and its annotations there), and marks the item. True when it read
   * something new (the panel's count may change). */
  function measure(it) {
    var p = E.pageById(it.id), fresh = false; if (!p || !it.loaded) return false;
    var rects = K.rectsOf(p), key = keyOf(p, rects), s = seen.get(it.id);
    if (!s || s.key !== key) {
      var c = it.canvas, k = c.width / E.viewSize(p).w, data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      var some = K.annotsIn(p, rects).length > 0 || rects.some(function (r) {
        var q = { x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k };
        return B.ink(data, c.width, c.height, q, B.ring(data, c.width, c.height, q, 2), 48) > 0.004;
      });
      fresh = !s || s.some !== some;
      seen.set(it.id, (s = { key: key, some: some }));
    }
    it.el.classList.toggle('is-empty', !s.some);
    return fresh;
  }
  function load(it) {
    var p = E.pageById(it.id); if (!p || it.loading) return;
    it.loading = true;
    var vs = E.viewSize(p), dpr = Math.min(2, window.devicePixelRatio || 1), ch = Math.round(TH * dpr), cw = Math.max(1, Math.round(ch * vs.w / vs.h));
    it.canvas.width = cw; it.canvas.height = ch;
    var ctx = it.canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
    var done = function () { it.loaded = true; if (measure(it)) tell(); };
    if (p.blank) { done(); return; }
    E.thumbURL(p, Math.max(cw, ch) * 1.5).then(function (url) {
      if (!url) { done(); return; }
      var img = new Image();
      img.onload = function () { drawTurned(ctx, img, E.rotation(p), cw, ch); done(); };
      img.onerror = done;
      img.src = url;
    }).catch(done);
  }
  /** The areas drawn on an item, and its marks (left out, adjusted, on screen). */
  function paintItem(it) {
    var p = E.pageById(it.id); if (!p) return;
    var vs = E.viewSize(p), w = TH * vs.w / vs.h, k = TH / vs.h, out = K.state.skip.indexOf(it.id) >= 0;
    it.sheet.style.width = w + 'px';
    it.areas.replaceChildren.apply(it.areas, K.rectsOf(p).map(function (r) {
      return h('span', { class: 'bulk-tarea', style: 'left:' + (r.x * k) + 'px;top:' + (r.y * k) + 'px;width:' + (r.w * k) + 'px;height:' + (r.h * k) + 'px' });
    }));
    it.el.classList.toggle('off', out);
    it.el.classList.toggle('is-own', !!K.state.own[it.id]);
    it.el.classList.toggle('is-src', K.state.src === it.id);
    it.el.classList.toggle('is-cur', Ed.pid === it.id);
    it.tick.setAttribute('aria-checked', String(!out));
  }
  function item(id) {
    var n = E.indexOf(id) + 1, it = { id: id, canvas: h('canvas', { class: 'bulk-tcanvas' }), areas: h('span', { class: 'bulk-tareas' }) };
    it.sheet = h('span', { class: 'bulk-tsheet' }, it.canvas, it.areas);
    it.tick = h('button', { type: 'button', class: 'bulk-tick slop-hit', role: 'checkbox', 'aria-checked': 'true', 'aria-label': t('pdf.bulk.include', { n: n }), title: t('pdf.bulk.include', { n: n }),
      onclick: function (e) { e.stopPropagation(); K.toggleSkip(id); } });
    var show = h('button', { type: 'button', class: 'bulk-tshow', 'aria-label': t('pdf.bulk.show_page', { n: n }), title: t('pdf.bulk.show_page', { n: n }),
      onclick: function () { K.show(id); } }, it.sheet);
    it.el = h('div', { class: 'bulk-thumb', 'data-id': id }, show, it.tick, h('span', { class: 'bulk-tnum' }, String(n)),
      h('span', { class: 'bulk-badge b-empty' }, t('pdf.bulk.nothing')), h('span', { class: 'bulk-badge b-own' }, t('pdf.bulk.adjusted')));
    paintItem(it);
    return it;
  }
  /** Leaves page id out of the action, or puts it back. */
  K.toggleSkip = function (id) {
    var s = K.state, i = s.skip.indexOf(id);
    if (i >= 0) s.skip.splice(i, 1); else s.skip.push(id);
    K.changed();
  };

  /** The filmstrip element for the panel (built again when the choice of pages changes). */
  K.filmstrip = function () {
    if (cur && cur.io) cur.io.disconnect();
    var ids = [];
    try { ids = K.scopeIdx().map(function (i) { return E.state.pages[i].id; }); } catch (e) { /* a bad range: the panel says so */ }
    var el = h('div', { class: 'bulk-strip', role: 'group', 'aria-label': t('pdf.bulk.strip_aria') }), items = new Map(), sig = ids.join(',');
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { var it = items.get(en.target.dataset.id); if (it) load(it); } });
    }, { root: el, rootMargin: '0px 200px' }) : null;
    ids.forEach(function (id) { var it = item(id); items.set(id, it); el.appendChild(it.el); if (io) io.observe(it.el); else load(it); });
    if (!ids.length) el.appendChild(h('p', { class: 'pp-note' }, t('pdf.bulk.no_pages')));
    cur = { el: el, items: items, io: io, sig: sig };
    return el;
  };
  /** Brings the filmstrip up to date: the areas and marks of every item; false when the pages changed (build it again). */
  K.paintStrip = function () {
    if (!cur || !cur.el.isConnected) return false;
    var ids = [];
    try { ids = K.scopeIdx().map(function (i) { return E.state.pages[i].id; }); } catch (e) { return false; }
    if (ids.join(',') !== cur.sig) return false;
    cur.items.forEach(paintItem);
    var on = cur.items.get(Ed.pid), mine = cur;
    if (on && cur.pid !== Ed.pid && on.el.scrollIntoView) on.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    cur.pid = Ed.pid;
    // what the pictures show is read again once the areas stop moving
    clearTimeout(cur.mt);
    cur.mt = setTimeout(function () { var any = false; if (cur === mine) mine.items.forEach(function (it) { any = measure(it) || any; }); if (any) tell(); }, 200);
    return true;
  };
  /** The pages of the choice whose picture showed nothing in their areas. */
  K.emptySeen = function () { return K.targets().filter(function (id) { return K.seenEmpty(id) === true; }).length; };
})();
