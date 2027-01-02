/* Slop PDF — All pages (rail tool "bulk", ?tool=bulk): one or more areas drawn on a page, then one action on the same
   area of many pages, as one undo step: Erase (the text and pictures inside leave the file), Cover (a box in the page's
   colour), Redact (marks for Apply redactions) or Copy to pages (what is in the area on this page). The areas are kept in
   view points of the page they are drawn on (as shown: its crop and its turn); every other page gets them by
   SlopPdfBulk.place (core/bulk-math.js), or its own when they were adjusted on it (state.own). This file holds the state,
   the pages a choice means and the ways in (the rail, A.openBulk from the toolbars, menus and selection bars); the screen
   (bulk/stage.js), the panel (bulk/panel.js, bulk/strip.js) and the operations (bulk/ops.js, bulk/erase.js) load on first
   use from <template id="pdf-bulk">. Classic script, in the later group after crop/crop.js. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, A = SP.app, Ed = SP.editor, O = SP.organizer, P = SP.panels, B = window.SlopPdfBulk, t = U.t;
  var VERBS = ['erase', 'cover', 'redact', 'copy'];
  var K = SP.bulk = {
    ui: null, VERBS: VERBS, MAX: 12,
    // areas: [{ id, r }] on page src; own: page id → [rect] (adjusted on that page); sel: the selected area's index on the
    // page on screen; skip: page ids left out by hand
    state: { areas: [], src: null, own: {}, sel: null, verb: 'erase', scope: 'all', range: '', picked: [], skipFirst: false, skip: [], skipEmpty: false, fill: 'auto', back: 'edit' }
  };
  var listeners = [];
  K.onChange = function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; };
  K.changed = function () { listeners.slice().forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } }); };

  /** The areas of page p (view points as it is shown): its own, the drawn ones on their page, else placed from that page. */
  K.rectsOf = function (p) {
    var s = K.state;
    if (!p || !s.areas.length) return [];
    if (s.own[p.id]) return s.own[p.id].map(function (r) { return Object.assign({}, r); });
    var src = E.pageById(s.src);
    if (!src || src.id === p.id) return s.areas.map(function (a) { return Object.assign({}, a.r); });
    var from = E.viewSize(src), to = E.viewSize(p);
    return s.areas.map(function (a) { return B.place(a.r, from, to); });
  };
  /** Sets the areas of page p: on the page they are drawn on (or the first) they are the areas; elsewhere its own. */
  K.setRects = function (p, rects) {
    var s = K.state;
    if (!s.areas.length || !s.src || !E.pageById(s.src)) s.src = p.id;
    if (p.id === s.src) {
      s.areas = rects.map(function (r, i) { var old = s.areas[i]; return { id: old ? old.id : U.uid('ar'), r: r }; });
    } else s.own[p.id] = rects.map(function (r) { return Object.assign({}, r); });
    if (s.sel != null && s.sel >= rects.length) s.sel = null;
    if (!s.areas.length) { s.own = {}; s.src = null; }
    K.changed();
  };
  /** Selects area i of the page on screen (-1: none). */
  K.select = function (i) { K.state.sel = i < 0 ? null : i; K.changed(); };
  /** Page p's areas follow the drawn ones again. */
  K.resetOwn = function (pid) { delete K.state.own[pid]; K.changed(); };
  /** Takes every area away. */
  K.clear = function () { var s = K.state; s.areas = []; s.own = {}; s.src = null; s.sel = null; s.skip = []; K.changed(); };

  /** The page indices of the scope before the pages left out by hand (the filmstrip shows them all). Throws on a bad range. */
  K.scopeIdx = function () {
    var s = K.state, all = E.state.pages, n = all.length, cur = E.indexOf(Ed.pid || (O.selected()[0] || '')), o = { cur: cur < 0 ? 0 : cur, skipFirst: s.skipFirst };
    if (s.scope === 'range') o.range = [].concat.apply([], U.parseRanges(s.range || '1-' + n, n));
    if (s.scope === 'picked') o.picked = s.picked.map(function (id) { return E.indexOf(id); }).filter(function (i) { return i >= 0; });
    return B.pages(s.scope, n, o);
  };
  /** The page ids the action will touch: the scope, less the pages left out (and the page drawn on, for Copy). */
  K.targets = function () {
    var s = K.state, skip = new Set(s.skip), ids;
    try { ids = K.scopeIdx().map(function (i) { return E.state.pages[i].id; }); } catch (e) { return []; }
    return ids.filter(function (id) { return !skip.has(id) && !(s.verb === 'copy' && id === s.src); });
  };
  /** The error of the range field, or ''. */
  K.rangeError = function () { try { K.scopeIdx(); return ''; } catch (e) { return String(e.message || e); } };

  /** Loads the screen, the panel and the operations (once). */
  K.load = function () {
    return (window.SlopLoad && document.getElementById('pdf-bulk') ? SlopLoad.group('pdf-bulk') : Promise.resolve()).then(function () { return K.ui; });
  };
  /** Opens All pages. o: { ids (the grid's picked pages), rect (an area on the page on screen, view points), verb }. */
  var opening = false;
  A.openBulk = function (o) {
    o = o || {};
    var s = K.state, ids = (o.ids || []).filter(function (id) { return !!E.pageById(id); });
    if (ids.length > 1) { s.picked = ids.slice(); s.scope = 'picked'; } else if (s.scope === 'picked') s.scope = 'all';
    if (o.verb && VERBS.indexOf(o.verb) >= 0) s.verb = o.verb;
    if (A.tool !== 'bulk') s.back = A.mode === 'page' ? (A.tool === 'organize' ? 'edit' : A.tool) : 'organize';
    if (window.SlopSelBar && SlopSelBar.isOpen()) SlopSelBar.leave();   // the selection that opened it lets go of its bar
    opening = true;
    try {
      var pid = ids[0] || (A.mode === 'page' && Ed.pid) || O.selected()[0] || (E.state.pages[0] && E.state.pages[0].id);
      if (pid && (A.mode !== 'page' || Ed.pid !== pid)) A.openPage(pid, true);
      if (o.rect && Ed.page()) { K.clear(); s.src = Ed.pid; s.areas = [{ id: U.uid('ar'), r: o.rect }]; s.sel = 0; }
      A.setTool('bulk');
    } finally { opening = false; }
    K.changed();
  };
  /** Opens All pages with an area round what is selected on the page on screen: el, an element or a client rectangle (its
   * box on screen; the selection bars' "On all pages…"), grown by 2 pt. */
  A.openBulkAt = function (el, verb) {
    var p = Ed.page(), slot = p && Ed._.slots && Ed._.slots.get(p.id), c = el && el.getBoundingClientRect ? el.getBoundingClientRect() : el;
    if (!slot || !c || !(c.right > c.left)) { A.openBulk({ verb: verb }); return; }
    var b = slot.el.getBoundingClientRect(), vs = E.viewSize(p), k = vs.w / b.width;
    var r = { x: (c.left - b.left) * k - 2, y: (c.top - b.top) * k - 2, w: (c.right - c.left) * k + 4, h: (c.bottom - c.top) * k + 4 };
    A.openBulk({ verb: verb, rect: window.SlopPdfCrop.clamp(r, vs.w, vs.h, 4) });
  };
  /** Shows page id on the screen (the bar's arrows, the filmstrip): the page view, the panel and the screen follow it. */
  K.show = function (id) {
    if (!E.pageById(id)) return;
    Ed.show(id);
    if (A.pageChanged) A.pageChanged();
    K.sync(); K.changed();
  };
  /** Whether the tool's screen is up (keys: ui/commands.js). */
  K.isOpen = function () { return !!(K.ui && K.ui.isOpen()); };
  /** The screen follows the tool, the page view and the page on screen. */
  K.sync = function () {
    var on = A.tool === 'bulk' && A.mode === 'page' && !!Ed.page();
    if (on) K.load().then(function (ui) { if (ui && A.tool === 'bulk' && A.mode === 'page') ui.open(); }).catch(function (e) { console.warn('Slop PDF: All pages failed to load', e); });
    else if (K.ui) K.ui.close();
  };
  var setTool = A.setTool;
  A.setTool = function (tool) {
    if (tool === 'bulk' && A.tool !== 'bulk' && !opening) {   // the rail, a link or a command: the grid's picked pages, if several
      var sel = A.mode === 'page' ? [] : O.selected();
      if (sel.length > 1) { K.state.picked = sel; K.state.scope = 'picked'; } else if (K.state.scope === 'picked') K.state.scope = 'all';
      K.state.back = A.mode === 'page' && A.tool !== 'organize' ? A.tool : 'edit';
    }
    var r = setTool.apply(this, arguments); K.sync(); return r;
  };
  /** Back to the tool All pages was opened from. */
  K.leave = function () { var b = K.state.back && K.state.back !== 'bulk' ? K.state.back : 'edit'; A.setTool(b); };

  P.PANELS.bulk = {
    get title() { return t('pdf.bulk.title'); }, icon: 'bulk', build: function (b) {
      var np = P.helpers.needPages(); if (np) { b.appendChild(np); return; }
      if (K.ui) { K.ui.build(b); return; }
      b.appendChild(P.helpers.note(t('ui.loading')));
      K.load().then(function () { if (A.tool === 'bulk' && P.rebuild) P.rebuild(); });
    }
  };
  // a page gone (deleted, an undo) takes its own areas and its place in the lists with it
  E.on('change', function () {
    var s = K.state;
    Object.keys(s.own).forEach(function (id) { if (!E.pageById(id)) delete s.own[id]; });
    s.skip = s.skip.filter(function (id) { return !!E.pageById(id); });
    if (s.src && !E.pageById(s.src)) K.clear();
  });
  U.onLang(function () { if (A.tool === 'bulk' && P.rebuild) P.rebuild(); });
})();
