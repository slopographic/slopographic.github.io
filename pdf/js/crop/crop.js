/* Slop PDF — Crop (rail tool "crop", ?tool=crop): the page operations and the panel's entry. A crop is p.crop on the page
   (core/crop-math.js), saved as the page's /CropBox by io/export.js; the /MediaBox and the content stay, so it is quick,
   undoable and reversible (Reset crop). A.cropPages and A.resetCrop are one undo step each; A.autoCropBox finds a page's
   inked area (a pdf.js render plus its annotations) for "Trim white margins". The tool's screen (the crop box on the page,
   crop/stage.js) and its panel (crop/panel.js, css/crop.css) are loaded on first use from <template id="pdf-crop">.
   Classic script, in the later group after ui/actions.js. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, A = SP.app, Ed = SP.editor, O = SP.organizer, P = SP.panels, M = window.SlopPdfCrop, t = U.t;
  var K = SP.crop = { ui: null, state: { scope: 'page', other: 'box', sel: [], back: 'edit' } };

  /** The view rectangle of page p's crop (view points of its uncropped page at its rotation); the whole page without one. */
  K.viewRect = function (p) {
    var bg = E.baseGeom(p), R = E.rotation(p), vs = M.viewSize(R, bg.W, bg.H);
    return p.crop ? M.baseToView(R, bg.W, bg.H, p.crop) : { x: 0, y: 0, w: vs.w, h: vs.h };
  };
  /** The uncropped view size of page p. */
  K.viewSize = function (p) { var bg = E.baseGeom(p); return M.viewSize(E.rotation(p), bg.W, bg.H); };
  /** The pages a scope means: 'page' (the page on screen), 'all', or 'selected' (the pages picked in the grid). */
  K.idsFor = function (scope) {
    if (scope === 'all') return E.state.pages.map(function (p) { return p.id; });
    if (scope === 'selected' && K.state.sel.length) return K.state.sel.filter(function (id) { return !!E.pageById(id); });
    var id = Ed.pid || O.selected()[0] || (E.state.pages[0] && E.state.pages[0].id);
    return id ? [id] : [];
  };

  /** Crops pages, one undo step. spec: { rect (view points on the source page), src (its id), other: 'box' | 'margins'
   *  (what the other pages get: the same rectangle or the same distance from each edge), bases: Map id → unrotated box
   *  (Auto-crop's own box for a page) }. Returns the number of pages cropped. */
  A.cropPages = function (ids, spec) {
    var set = new Set(ids), src = E.pageById(spec.src) || E.pageById(ids[0]), n = 0;
    if (!src || !set.size) return 0;
    var sv = K.viewSize(src), bases = spec.bases || new Map();
    E.commit(t('pdf.crop.undo_crop'), function (st) {
      st.pages.forEach(function (p) {
        if (!set.has(p.id)) return;
        var bg = E.baseGeom(p), R = E.rotation(p), vs = M.viewSize(R, bg.W, bg.H), b = bases.get(p.id);
        if (!b && !spec.rect) return;
        if (!b) b = M.viewToBase(R, bg.W, bg.H, p.id === src.id ? M.clamp(spec.rect, vs.w, vs.h) : M.forPage(spec.other || 'box', spec.rect, sv, vs));
        M.setCrop(p, b, bg.W, bg.H); n++;
      });
    });
    A.announce(t('pdf.crop.done', { n: n }));
    return n;
  };
  /** Takes the crop off pages (the whole page shows again), one undo step. Returns how many had one. */
  A.resetCrop = function (ids) {
    var set = new Set(ids || K.idsFor('page')), n = 0;
    E.commit(t('pdf.crop.undo_reset'), function (st) {
      st.pages.forEach(function (p) { if (set.has(p.id) && p.crop) { var bg = E.baseGeom(p); M.setCrop(p, null, bg.W, bg.H); n++; } });
    });
    A.announce(t('pdf.crop.reset_done', { n: n }));
    return n;
  };

  /** The unrotated box (uncropped page points) of what page p shows: the inked part of its render and its annotations,
   *  grown by pad points (default 6). null for an empty page. */
  A.autoCropBox = async function (p, pad) {
    var bg = E.baseGeom(p), box = null, f = E.fileOfPage(p);
    if (!p.blank && f) {
      var k = Math.min(2, 1000 / Math.max(bg.W, bg.H)), c = await E.renderToCanvas(f, p.i, k);
      var px = M.contentBox(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      c.width = c.height = 0;
      if (px) box = { x: px.x / k, y: px.y / k, w: px.w / k, h: px.h / k };
    }
    var g = E.geom(p), off = p.crop || { x: 0, y: 0 };
    (p.annots || []).forEach(function (a) {
      if (a.hidden) return;
      var r = E.annotViewRect(a, 0, g.W, g.H), x0 = r.x + off.x, y0 = r.y + off.y;
      if (!box) { box = { x: x0, y: y0, w: r.w, h: r.h }; return; }
      var x1 = Math.max(box.x + box.w, x0 + r.w), y1 = Math.max(box.y + box.h, y0 + r.h);
      box.x = Math.min(box.x, x0); box.y = Math.min(box.y, y0); box.w = x1 - box.x; box.h = y1 - box.y;
    });
    return box ? M.pad(box, pad == null ? 6 : pad, bg.W, bg.H) : null;
  };
  /** Trims the white margins of pages (each its own box), one undo step. Resolves the number cropped. */
  A.autoCrop = async function (ids, pad) {
    ids = ids || K.idsFor('all');
    var bases = new Map();
    for (var i = 0; i < ids.length; i++) { var p = E.pageById(ids[i]); var b = p && await A.autoCropBox(p, pad); if (b) bases.set(p.id, b); }
    if (!bases.size) { A.announce(t('pdf.crop.auto_none')); return 0; }
    return A.cropPages(Array.from(bases.keys()), { src: Array.from(bases.keys())[0], bases: bases });
  };

  /** Loads the tool's screen and panel (once). Offline they are in the file already. */
  K.load = function () {   // the group runs once (shared/load); offline its scripts ran at the start and only its style is added
    return (window.SlopLoad && document.getElementById('pdf-crop') ? SlopLoad.group('pdf-crop') : Promise.resolve()).then(function () { return K.ui; });
  };
  /** Opens Crop. ids: the pages picked in the grid (more than one: "Selected pages"); Crop and Cancel come back here. */
  var opening = false;
  A.openCrop = function (ids) {
    ids = (ids || []).filter(function (id) { return !!E.pageById(id); });
    K.state.sel = ids.length > 1 ? ids.slice() : [];
    K.state.scope = K.state.sel.length ? 'selected' : 'page';
    if (A.tool !== 'crop') K.state.back = A.mode === 'page' ? (A.tool === 'organize' ? 'edit' : A.tool) : 'organize';
    opening = true;
    try { if (ids.length && (A.mode !== 'page' || Ed.pid !== ids[0])) A.openPage(ids[0], true); A.setTool('crop'); } finally { opening = false; }
  };
  /** Whether the crop box is on screen (keys: ui/commands.js). */
  K.isOpen = function () { return !!(K.ui && K.ui.isOpen()); };
  /** The crop screen follows the tool, the page view and the page on screen. */
  K.sync = function () {
    var on = A.tool === 'crop' && A.mode === 'page' && !!Ed.page();
    if (on) K.load().then(function (ui) { if (ui && A.tool === 'crop' && A.mode === 'page') ui.open(); }).catch(function (e) { console.warn('Slop PDF: crop failed to load', e); });
    else if (K.ui) K.ui.close();
  };
  var setTool = A.setTool;
  A.setTool = function (tool) {
    if (tool === 'crop' && A.tool !== 'crop' && !opening) { // the rail, a link or a command: the grid's picked pages, if several
      var sel = A.mode === 'page' ? [] : O.selected();
      K.state.sel = sel.length > 1 ? sel : []; K.state.scope = K.state.sel.length ? 'selected' : 'page';
      K.state.back = A.mode === 'page' && A.tool !== 'organize' ? A.tool : 'edit';
    }
    var r = setTool.apply(this, arguments); K.sync(); return r;
  };

  P.PANELS.crop = {
    get title() { return t('pdf.crop.title'); }, icon: 'crop', build: function (b) {
      var np = P.helpers.needPages(); if (np) { b.appendChild(np); return; }
      if (K.ui) { K.ui.build(b); return; }
      b.appendChild(P.helpers.note(t('ui.loading')));
      K.load().then(function () { if (A.tool === 'crop' && P.rebuild) P.rebuild(); });
    }
  };
  U.onLang(function () { if (A.tool === 'crop' && P.rebuild) P.rebuild(); });
})();
