/* Slop PDF — All pages: the screen. The page on screen drawn as it is shown (its crop and its turn, with its annotations)
   over the page view, and its areas on it: drag on the page for a new area, press an area to select it, drag it to move
   it, drag a handle to resize it, × or Delete removes it, the arrows nudge it (1 pt, Shift 10 pt). With no area yet, a
   card offers the strips (top, bottom, the margins). On another page than the one drawn on, the areas are where that page
   gets them; changing them there gives that page its own ("Adjusted here", Reset). A bar on the page: the previous and
   next page of the choice, Cancel, and the action with its page count. Pointer events with capture on a touch surface,
   44 px hit areas under a coarse pointer. Loaded on demand (<template id="pdf-bulk">). Classic script. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, A = SP.app, Ed = SP.editor, V = SP.view, K = SP.bulk, M = window.SlopPdfCrop, B = window.SlopPdfBulk, h = U.h, t = U.t;
  var HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'], MIN = 4;
  var st = null;   // { pid, sig, el, sheet, layer, canvas, inner, areas, card, bar, R, g, vs, s }
  var G = K.stage = {};
  G.isOpen = function () { return !!st; };
  G.page = function () { return st ? E.pageById(st.pid) : null; };
  /** The view size of the page on screen (points). */
  G.size = function () { return st ? { w: st.vs.w, h: st.vs.h } : null; };

  function sigOf(p) { return p.id + '|' + E.rotation(p) + '|' + E.cropKey(p) + '|' + p.f + '|' + JSON.stringify(p.annots || []); }
  G.open = function () {
    var p = Ed.page(); if (!p || !E.fileOfPage(p) && !p.blank) { G.close(); return; }
    if (st && st.sig === sigOf(p)) { layout(); return; }
    G.close(true);
    var g = E.geom(p), R = E.rotation(p);
    st = { pid: p.id, sig: sigOf(p), R: R, g: g, vs: E.viewSize(p), s: 1 };
    st.el = h('div', { class: 'bulk-stage', 'data-touch-surface': '', role: 'application', tabindex: '-1', 'aria-label': t('pdf.bulk.stage_aria'), 'data-verb': K.state.verb });
    st.canvas = h('canvas', { class: 'bulk-raster' });
    var svg = U.s('svg', { class: 'bulk-annots', preserveAspectRatio: 'none', 'aria-hidden': 'true', viewBox: '0 0 ' + g.W + ' ' + g.H });
    st.inner = U.s('svg', { preserveAspectRatio: 'none', overflow: 'visible', width: String(g.W), height: String(g.H) });
    svg.appendChild(st.inner);
    st.layer = h('div', { class: 'bulk-layer' }, st.canvas, svg);
    st.areas = h('div', { class: 'bulk-areas' });
    st.sheet = h('div', { class: 'bulk-sheet' }, st.layer, st.areas);
    st.card = h('div', { class: 'bulk-empty' }, h('p', null, t('pdf.bulk.empty')), h('div', { class: 'bulk-chips' }, ['top', 'bottom', 'margins'].map(function (k) {
      return h('button', { type: 'button', class: 'btn bulk-chip', 'data-preset': k, onclick: function () { G.preset(k); } }, t('pdf.bulk.preset_' + k));
    })));
    st.bar = h('div', { class: 'bulk-bar' });
    st.el.append(st.sheet, st.card, st.bar);
    (A._.els.stage || document.body).appendChild(st.el);
    st.el.addEventListener('pointerdown', down);
    st.el.addEventListener('keydown', key);
    st.ro = new ResizeObserver(function () { layout(); });
    st.ro.observe(st.el);
    V.paintAnnots(st.inner, p, E.indexOf(p.id), E.state.pages.length);
    layout();
    raster(p, st);
    var a = document.activeElement;
    if (!a || !a.closest || !a.closest('#props, .sf-sheet, input, select, textarea')) try { st.el.focus({ preventScroll: true }); } catch (e) { /* not focusable yet */ }
  };
  G.close = function () {
    if (!st) return;
    if (st.ro) st.ro.disconnect();
    st.el.remove(); st = null;
  };
  /** The page as it is shown (its crop, unturned; the layer turns it). A blank page stays white. */
  function raster(p, mine) {
    var f = E.fileOfPage(p); if (p.blank || !f) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), k = Math.min(mine.s * dpr, Math.sqrt(12e6 / (mine.g.W * mine.g.H)));
    E.renderToCanvas(f, p.i, k, null, p.crop ? E.viewOf(p) : null).then(function (c) {
      if (st !== mine) return;
      mine.canvas.width = c.width; mine.canvas.height = c.height;
      mine.canvas.getContext('2d').drawImage(c, 0, 0);
      c.width = c.height = 0;
      mine.el.classList.add('loaded');
    }).catch(function (e) { console.warn('Slop PDF: All pages raster failed', e); });
  }
  function layout() {
    if (!st) return;
    var pad = 24, bar = st.barH || 72, cw = Math.max(60, st.el.clientWidth - 2 * pad), ch = Math.max(60, st.el.clientHeight - 2 * pad - bar);
    st.s = Math.min(cw / st.vs.w, ch / st.vs.h);
    var s = st.s;
    st.sheet.style.width = (st.vs.w * s) + 'px'; st.sheet.style.height = (st.vs.h * s) + 'px';
    st.layer.style.width = (st.g.W * s) + 'px'; st.layer.style.height = (st.g.H * s) + 'px';
    st.layer.style.transform = V.layerTransform(st.R, st.g.W, st.g.H, s);
    G.paint();
  }
  /** Draws the areas (the selected one with its handles), the card and the bar. */
  G.paint = function () {
    if (!st) return;
    var p = G.page(), rects = K.rectsOf(p), s = st.s, sel = selIndex(), own = !!K.state.own[st.pid];
    st.el.dataset.verb = K.state.verb;
    st.areas.replaceChildren.apply(st.areas, rects.map(function (r, i) {
      var on = i === sel, small = (r.w * s < 64 ? ' thin-w' : '') + (r.h * s < 64 ? ' thin-h' : '');   // a small area keeps only its corner handles
      var box = h('div', { class: 'bulk-area' + (on ? ' on' : '') + small, 'data-i': String(i), style: 'left:' + (r.x * s) + 'px;top:' + (r.y * s) + 'px;width:' + (r.w * s) + 'px;height:' + (r.h * s) + 'px' });
      if (on) {
        HANDLES.forEach(function (k) { box.appendChild(h('span', { class: 'bulk-h slop-hit h-' + k, 'data-h': k })); });
        box.appendChild(h('button', { type: 'button', class: 'bulk-x slop-hit', 'data-x': String(i), 'aria-label': t('pdf.bulk.remove_area'), title: t('pdf.bulk.remove_area') }, '×'));
      }
      return box;
    }));
    st.card.hidden = rects.length > 0 || !!K.state.areas.length;
    paintBar(p, own);
  };
  function paintBar(p, own) {
    var n = E.state.pages.length, i = E.indexOf(st.pid), list = [];
    try { list = K.scopeIdx(); } catch (e) { /* a bad range: every page */ }
    if (!list.length) for (var j = 0; j < n; j++) list.push(j);
    var before = list.filter(function (k) { return k < i; }), prev = before[before.length - 1], next = list.filter(function (k) { return k > i; })[0];
    var go = function (k) { return function () { if (k != null && E.state.pages[k]) K.show(E.state.pages[k].id); }; };
    var apply = h('button', { type: 'button', class: 'btn primary bulk-bar-apply', onclick: function () { K.apply(); } }, K.applyLabel ? K.applyLabel() : t('pdf.bulk.apply'));
    apply.disabled = !K.canApply || !K.canApply();
    st.bar.replaceChildren.apply(st.bar, [
      h('div', { class: 'bulk-nav' },
        h('button', { type: 'button', class: 'btn bulk-prev', 'aria-label': t('pdf.bulk.prev'), title: t('pdf.bulk.prev'), disabled: !prev, onclick: go(prev) }, '‹'),
        h('span', { class: 'bulk-where' }, t('pdf.bulk.page_of', { n: i + 1, total: n })),
        h('button', { type: 'button', class: 'btn bulk-next', 'aria-label': t('pdf.bulk.next'), title: t('pdf.bulk.next'), disabled: !next, onclick: go(next) }, '›')),
      own ? h('button', { type: 'button', class: 'btn bulk-own', title: t('pdf.bulk.own_reset'), onclick: function () { K.resetOwn(st.pid); } }, t('pdf.bulk.own')) : null,
      h('button', { type: 'button', class: 'btn bulk-bar-cancel', onclick: function () { K.cancel(); } }, t('menu.cancel')), apply].filter(Boolean));
    var bh = st.bar.offsetHeight + 24;
    if (bh > 30 && Math.abs(bh - (st.barH || 0)) > 2) { st.barH = bh; layout(); }   // the bar wraps to two rows on a phone: the page keeps clear of it
  }
  /** The selected area's index on the page on screen, or -1. */
  function selIndex() { return K.state.sel == null ? -1 : K.state.sel; }
  /** This page's areas become rects (sel: the one selected after, -1 none); K.setRects repaints. */
  function setRects(rects, sel) {
    var p = G.page(); if (!p) return;
    if (sel !== undefined) K.state.sel = sel < 0 ? null : sel;
    K.setRects(p, rects);
  }
  /** Adds the strips of a preset (top, bottom, margins) to this page's areas. */
  G.preset = function (kind) {
    if (!st) return;
    var rects = K.rectsOf(G.page()).concat(B.presets(kind, st.vs.w, st.vs.h)).slice(0, K.MAX);
    setRects(rects, rects.length - 1);
  };
  /** Sets area i of this page (view points), kept on the page. */
  G.setRect = function (i, r) {
    if (!st) return;
    var rects = K.rectsOf(G.page()); if (!rects[i]) return;
    rects[i] = M.clamp(r, st.vs.w, st.vs.h, MIN);
    setRects(rects, i);
  };
  G.remove = function (i) {
    var rects = K.rectsOf(G.page()); if (!rects[i]) return;
    rects.splice(i, 1);
    setRects(rects, rects.length ? Math.min(i, rects.length - 1) : -1);
  };

  /* ------------------------------------------------------------ keys */
  function key(e) {
    if (!st || e.target.closest('input, select, textarea')) return;
    var i = selIndex(), rects = K.rectsOf(G.page()), d = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (mv && rects[i]) { e.preventDefault(); e.stopPropagation(); var r = rects[i]; G.setRect(i, { x: U.clamp(r.x + mv[0], 0, st.vs.w - r.w), y: U.clamp(r.y + mv[1], 0, st.vs.h - r.h), w: r.w, h: r.h }); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && rects[i]) { e.preventDefault(); e.stopPropagation(); G.remove(i); }
    else if (e.key === 'Tab' && rects.length > 1 && !e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); setRects(rects, (i + (e.shiftKey ? rects.length - 1 : 1)) % rects.length); }
  }

  /* ------------------------------------------------------------ dragging */
  function pt(e) { var b = st.sheet.getBoundingClientRect(); return { x: U.clamp((e.clientX - b.left) / st.s, 0, st.vs.w), y: U.clamp((e.clientY - b.top) / st.s, 0, st.vs.h) }; }
  function down(e) {
    if (!st || (e.pointerType === 'mouse' && e.button !== 0)) return;
    var x = e.target.closest('.bulk-x');
    if (x) { e.preventDefault(); G.remove(+x.dataset.x); return; }
    if (e.target.closest('.bulk-bar, .bulk-empty button')) return;
    var hd = e.target.closest('.bulk-h'), box = e.target.closest('.bulk-area');
    if (!hd && !box && !e.target.closest('.bulk-sheet') && e.target !== st.el) return;
    e.preventDefault();
    try { st.el.focus({ preventScroll: true }); } catch (er) { /* the press still drags */ }
    var rects = K.rectsOf(G.page()), i = box ? +box.dataset.i : rects.length, k = hd ? hd.dataset.h : box ? 'move' : 'new';
    if (k === 'new' && rects.length >= K.MAX) { A.announce(t('pdf.bulk.max', { n: K.MAX })); return; }
    if (box && i !== selIndex()) K.select(i);
    var r0 = rects[i] ? Object.assign({}, rects[i]) : null, q0 = pt(e), mine = st, moved = false;
    try { st.el.setPointerCapture(e.pointerId); } catch (er) { /* a synthetic event has no pointer to capture */ }
    st.el.classList.add('dragging');
    function move(ev) {
      if (st !== mine) return;
      var q = pt(ev);
      if (!moved && Math.hypot(q.x - q0.x, q.y - q0.y) * st.s < 4) return;   // a tap is not a drag
      moved = true;
      var r = M.dragRect(k, r0 || { x: q0.x, y: q0.y, w: 0, h: 0 }, q0, q, st.vs, MIN), list = K.rectsOf(G.page());
      list[i] = r;
      setRects(list, i);
    }
    function up() {
      mine.el.removeEventListener('pointermove', move); mine.el.removeEventListener('pointerup', up); mine.el.removeEventListener('pointercancel', up);
      mine.el.classList.remove('dragging');
      if (!moved && k === 'new' && st === mine && K.state.sel != null) K.select(-1);   // a tap beside the areas lets go
    }
    st.el.addEventListener('pointermove', move); st.el.addEventListener('pointerup', up); st.el.addEventListener('pointercancel', up);
  }
  K.onChange(function () { if (st) G.paint(); });
})();
