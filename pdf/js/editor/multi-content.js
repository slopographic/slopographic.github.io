/* Slop PDF — the page's own content in the selection group (select tool): its pictures and drawings (obj-mode.js) and its
   text blocks (para-blocks.js) join the annotations of multi-sel.js. A selection rectangle takes the text blocks it touches
   and the objects wholly inside it; Shift+click, Ctrl+click or ⌘+click adds one or takes it away. A press on a big object
   (a table's lines, a background: a quarter of the page or more) that is not selected starts a rectangle; a click there
   still selects it. The group moves together (a drag on any of them, the arrow keys) and Delete deletes all of it, one undo
   step each: the objects in one rewrite of the content (obj-derive.js op 'many'), the blocks' text taken off the page once
   (text-strip.js) and each moved block a frame annotation in its new place (para-model.js), as one block's move makes.
   Ed.pickMode ('all' | 'page' | 'added', remembered) says what a rectangle and a Shift or Ctrl click take: everything, the
   page's content only, or only what was added to it (the annotations). Classic script, loaded after multi-sel.js. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, Ed = SP.editor, S = Ed._, P = S.para, O = S.obj, Ob = window.SlopPdfObjs, Mv = window.SlopPdfMove;
  var C = S.multi = { pid: null, objs: [], blocks: [], off: null }, setting = false, busy = false, nudge = null;
  var KEY = 'slop-pdf.pick', MODES = ['all', 'page', 'added'];
  var mode = (function () { try { var v = localStorage.getItem(KEY); return MODES.indexOf(v) >= 0 ? v : 'all'; } catch (e) { return 'all'; } })();
  Ed.pickMode = function () { return mode; };
  Ed.setPickMode = function (m) { if (MODES.indexOf(m) < 0) return; mode = m; try { localStorage.setItem(KEY, m); } catch (e) { /* not kept */ } if (Ed.onPickMode) Ed.onPickMode(); };

  /** How many page objects and text blocks are in the group (on the page shown). */
  C.count = function () { return Ed.pid && C.pid === Ed.pid ? C.objs.length + C.blocks.length : 0; };
  /** Everything selected: the annotations and the page's content. */
  Ed.groupSize = function () { return S.selectedIds().length + C.count(); };
  function quiet(fn) { setting = true; try { return fn(); } finally { setting = false; } }
  function changed() { Ed.paint(); if (SP.app) SP.app.editorSelectionChanged(); if (window.SlopSelBar) SlopSelBar.update(); }
  C.clear = function () { flush(true); if (!C.objs.length && !C.blocks.length) return; C.objs = []; C.blocks = []; C.pid = null; changed(); };
  // another selection made the usual way lets the content go
  var select = Ed.select;
  Ed.select = function () { if (!setting && !S.groupSetting) C.clear(); return select.apply(this, arguments); };
  var oSelect = O.select;
  O.select = function (o) { if (o && !setting) C.clear(); return oSelect.apply(this, arguments); };
  ['selectBlocks', 'selectAnnot'].forEach(function (k) { var f = P[k]; P[k] = function () { if (!setting) C.clear(); return f.apply(this, arguments); }; });

  var keyOf = function (b) { return b.top.toFixed(2) + ':' + b.x0.toFixed(2); };
  function objOf(p, id) { return (O.list(p) || []).filter(function (o) { return o.id === id; })[0] || null; }
  function blockRect(b) { return { x: b.x0, y: b.top, w: b.x1 - b.x0, h: b.bottom - b.top }; }
  /** The content in the group with its page-space rectangles. */
  function members(p) {
    var out = [];
    C.objs.forEach(function (id) { var o = objOf(p, id); if (o) out.push({ o: o, r: O.rect(p, o) }); });
    C.blocks.forEach(function (b) { out.push({ b: b, r: blockRect(b) }); });
    return out;
  }
  function within(r, pt, pad) { return pt[0] >= r.x - pad && pt[0] <= r.x + r.w + pad && pt[1] >= r.y - pad && pt[1] <= r.y + r.h + pad; }
  function viewRect(c, r) {
    var a = E.toView(c.R, c.W, c.H, r.x, r.y), b = E.toView(c.R, c.W, c.H, r.x + r.w, r.y + r.h);
    return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) };
  }
  function delta(c, d, toView) {
    var f = toView ? E.toView : E.toPage, a = f(c.R, c.W, c.H, 0, 0), b = f(c.R, c.W, c.H, d[0], d[1]);
    return [b[0] - a[0], b[1] - a[1]];
  }

  /** A frame or a page object selected alone joins the group (Shift or Ctrl is held: more is being added). */
  function absorb(p) {
    if (C.pid !== p.id) { C.objs = []; C.blocks = []; C.pid = p.id; }
    quiet(function () {
      var s = P.sel;
      if (s && s.pid === p.id && !P.editor) {
        if (s.kind === 'block') C.blocks = C.blocks.concat(s.blocks);
        var aid = s.kind === 'annot' ? s.id : null;
        P.clear();
        if (aid) S.groupSet(S.selectedIds().concat([aid]), aid);
      }
      var o = O.selected(); if (o) { C.objs.push(o.id); O.select(null); }
    });
  }
  /** One thing left: it is selected the usual way (its handles, its bar). */
  function settle(p) {
    if (C.count() === 1 && !S.selectedIds().length) {
      var o = C.objs[0] && objOf(p, C.objs[0]), b = C.blocks[0];
      C.objs = []; C.blocks = [];
      if (o) O.select(o); else if (b) P.selectBlocks(p, [b], true);
    }
    changed();
  }
  function toggle(p, list, item, same) {
    absorb(p);
    var i = -1; list().forEach(function (x, k) { if (same(x, item)) i = k; });
    if (i >= 0) list().splice(i, 1); else list().push(item);
    settle(p);
  }
  var toggleObj = function (p, o) { toggle(p, function () { return C.objs; }, o.id, function (x, y) { return x === y; }); };
  var toggleBlock = function (p, b) { toggle(p, function () { return C.blocks; }, b, function (x, y) { return keyOf(x) === keyOf(y); }); };

  /** The rectangle's content (multi-sel.js), from page point a to b: the blocks it touches, the objects inside it. */
  S.marqueeContent = function (p, a, b, add) {
    if (!add) { C.objs = []; C.blocks = []; }
    C.pid = p.id;
    if (mode === 'added') { changed(); return Promise.resolve(); }
    var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    (O.list(p) || []).forEach(function (o) {
      var r = O.rect(p, o);
      if (r.x >= x0 && r.y >= y0 && r.x + r.w <= x1 && r.y + r.h <= y1 && C.objs.indexOf(o.id) < 0) C.objs.push(o.id);
    });
    return P.blocksOf(p).then(function (bs) {
      if (C.pid !== p.id) return;
      var have = C.blocks.map(keyOf);
      P.blocksIn(bs, [x0, y0], [x1, y1]).forEach(function (k) { if (have.indexOf(keyOf(k)) < 0) C.blocks.push(k); });
      settle(p);
    }, function () { settle(p); });
  };

  /* ------------------------------------------------------------ presses */
  function annotAt(e) { var g = e.target.closest('.annots [data-aid]') || (S.annotElAt && S.annotElAt(e)); return g ? g.getAttribute('data-aid') : null; }
  function big(p, o) { var r = O.rect(p, o), g = E.geom(p); return r.w * r.h >= 0.25 * g.W * g.H; }
  /** Whether a press is on the group (an annotation of it, or inside one of its content's rectangles). */
  function onGroup(e, p) {
    var aid = annotAt(e), pt = S.pagePt(e);
    if (aid) return S.selectedIds().indexOf(aid) >= 0;
    return members(p).some(function (m) { return within(m.r, pt, 2 / Ed.zoom); });
  }
  Ed.groupHit = function (e) { var p = Ed.page(); return !!(p && Ed.groupSize() > 1 && e.target.closest && onGroup(e, p)); };
  var down = S.onDown;
  S.onDown = function (e) {
    var p = Ed.page(), t = e.target;
    if (!Ed.uniOn() || busy || e.button > 0 || !p || !t.closest || S.editing || S.callDraft || S.runEdit || P.editor || t.closest('.handle, .sel-rot, .note-pop, .obj-h, .obj-rot')) return down.apply(this, arguments);
    var pt = S.pagePt(e), aid = annotAt(e), mod = e.shiftKey || e.ctrlKey || e.metaKey;
    if (mod) {
      if (aid && mode !== 'page') { e.preventDefault(); absorb(p); quiet(function () { S.groupToggle(aid); }); settle(p); return; }
      if (mode !== 'added') {
        var o = O.list(p) ? O.at(p, pt) : null, text = !!t.closest('.pv-textlayer span');
        if (text || (o && !big(p, o))) {
          e.preventDefault(); absorb(p);
          P.blocksOf(p).then(function (bs) { var b = text ? P.blocksIn(bs, pt, pt)[0] : null; if (b) toggleBlock(p, b); else if (o) toggleObj(p, o); });
          return;
        }
      }
      absorb(p); // the empty page, a big object: a rectangle that adds (multi-sel.js)
      if (S.marquee(e, p)) return;
    }
    if (C.count() && !mod) {
      if (onGroup(e, p)) { e.preventDefault(); drag(e, p); return; }
      C.clear();
    }
    if (!mod && !aid && e.pointerType === 'mouse' && !t.closest('.pv-textlayer span') && O.list(p)) {
      var ob = O.at(p, pt);
      if (ob && big(p, ob) && !(O.sel && O.sel.id === ob.id)) { // a drag on a table or a background draws a rectangle
        if (P.sel) P.clear();
        Ed.select(null);
        S.marquee(e, p, function () { O.select(ob); });
        return;
      }
    }
    return down.apply(this, arguments);
  };

  /* ------------------------------------------------------------ moving: a drag or the arrow keys */
  /** Copies of the content's pixels, to follow the move until the new content shows. */
  function ghosts(p) {
    var s = S.slots.get(p.id), src = s && s.canvas, g = E.geom(p), z = Ed.zoom, wrap = U.h('div', { class: 'obj-layer', 'aria-hidden': 'true' });
    members(p).forEach(function (m) {
      var r = m.r, c = U.h('canvas', { class: 'obj-ghost' });
      if (src && src.width) {
        var k = src.width / g.W, dpr = Math.min(2, window.devicePixelRatio || 1);
        c.width = Math.max(1, Math.round(r.w * z * dpr)); c.height = Math.max(1, Math.round(r.h * z * dpr));
        c.getContext('2d').drawImage(src, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, c.width, c.height);
      }
      c.style.left = r.x * z + 'px'; c.style.top = r.y * z + 'px'; c.style.width = r.w * z + 'px'; c.style.height = r.h * z + 'px';
      wrap.appendChild(c);
    });
    if (s && s.layer) s.layer.appendChild(wrap);
    return wrap;
  }
  /** A move being shown: the annotations moved for real (put back before the commit), the content's ghosts. */
  function preview(p) {
    var orig = {};
    S.selectedIds().forEach(function (id) { var a = S.findAnnot(id); if (a && !a.locked) orig[id] = JSON.parse(JSON.stringify(a)); });
    // g: what moves is what is selected now (C.apply may run after the selection or the active page changed)
    return { p: p, orig: orig, gh: ghosts(p), d: [0, 0], g: { pid: p.id, ids: Object.keys(orig), objs: C.objs.slice(), blocks: C.blocks.slice() } };
  }
  function show(st, d) {
    var c = S.ctx(), dv = delta(c, d, true), z = Ed.zoom;
    st.d = d;
    Object.keys(st.orig).forEach(function (id) { var x = S.findAnnot(id); if (x) { Object.assign(x, JSON.parse(JSON.stringify(st.orig[id]))); S.nudge(x, dv[0], dv[1]); } });
    st.gh.style.transform = 'translate(' + d[0] * z + 'px,' + d[1] * z + 'px)';
    C.off = dv;
    Ed.paint();
  }
  function putBack(st) {
    Object.keys(st.orig).forEach(function (id) { var x = S.findAnnot(id); if (x) { Object.keys(x).forEach(function (k) { delete x[k]; }); Object.assign(x, st.orig[id]); } });
    C.off = null;
  }
  function drag(e, p) {
    flush(false);
    var st = preview(p), p0 = S.pagePt(e), moved = false;
    S.pageEl.setPointerCapture(e.pointerId); // touch-ok: the page view is a touch surface (view-zoom.js)
    function mv(ev) {
      var q = S.pagePt(ev), d = [q[0] - p0[0], q[1] - p0[1]];
      if (!moved && Math.hypot(d[0], d[1]) * Ed.zoom < 2) return;
      moved = true; show(st, d);
    }
    function up() {
      S.pageEl.removeEventListener('pointermove', mv); S.pageEl.removeEventListener('pointerup', up); S.pageEl.removeEventListener('pointercancel', up);
      putBack(st);
      if (!moved) { st.gh.remove(); Ed.paint(); return; }
      C.apply(st.d, st.gh);
    }
    S.pageEl.addEventListener('pointermove', mv); S.pageEl.addEventListener('pointerup', up); S.pageEl.addEventListener('pointercancel', up);
  }
  var nudgeOne = Ed.nudgeSelected;
  Ed.nudgeSelected = function (dx, dy) {
    var p = Ed.page();
    if (!C.count() || !p) return nudgeOne.apply(this, arguments);
    if (busy) return;
    if (!nudge) nudge = preview(p);
    var d = delta(S.ctx(), [dx, dy], false);
    show(nudge, [nudge.d[0] + d[0], nudge.d[1] + d[1]]);
    clearTimeout(nudge.t);
    nudge.t = setTimeout(function () { flush(false); }, 500); // a run of presses: one step
  };
  /** Commits a run of arrow presses now: its time is up, or the group or the active page is about to change (leave: the
   * group is let go, so the moved things are not selected again). */
  function flush(leave) { var n = nudge; if (!n) return; nudge = null; clearTimeout(n.t); putBack(n); n.g.leave = leave; C.apply(n.d, n.gh, n.g); }
  var activate = S.activate;
  S.activate = function () { flush(true); return activate.apply(this, arguments); };
  var delOne = Ed.deleteSelected;
  Ed.deleteSelected = function () { if (!C.count()) return delOne.apply(this, arguments); if (!busy) C.apply(null, null); };

  /* ------------------------------------------------------------ the change */
  function afterRaster(pid, done) {
    var t0 = Date.now();
    (function tick() { var s = S.slots.get(pid); if (!s || (s.key && s.key === S.keyOf(s)) || Date.now() - t0 > 5000) done(); else requestAnimationFrame(tick); })();
  }
  /** Moves the group by d (page points) or deletes it (d null): one undo step. gh: the ghosts, kept until the page shows.
   * g: the group as it was when the move started ({ pid, ids, objs, blocks, leave }), else the one selected now. */
  C.apply = async function (d, gh, g) {
    var p = g ? E.pageById(g.pid) : Ed.page(); if (!p || busy || (g && g.pid !== Ed.pid)) { if (gh) gh.remove(); return false; }
    var c = S.ctx(), dv = d ? delta(c, d, true) : null, pid = p.id, X = S.strip;
    var ids = (g ? g.ids : S.selectedIds()).filter(function (id) { var a = S.findAnnot(id); return a && !SP.layers.isLocked(a); });
    var objs = (g ? g.objs : C.objs).map(function (id) { return objOf(p, id); }).filter(Boolean), blocks = (g ? g.blocks : C.blocks).slice();
    var label = U.t(d ? 'pdf.se.undo_move_n' : 'pdf.se.undo_delete_n', { n: ids.length + objs.length + blocks.length });
    var cur = p, used = [], made = [], covers = [];
    busy = true; SP.app.status(label + '…'); E.holdBegin();
    try {
      if (objs.length) {
        var A = O.toPage(p), T = d ? Ob.mul(Ob.mul(A, Mv.move(d[0], d[1])), Ob.inv(A)).map(function (v) { return +v.toFixed(6); }) : null;
        var r = await X.edit(p, { kind: 'obj', op: 'many', list: objs.map(function (o) { return { id: o.id, op: d ? 'transform' : 'delete', T: T }; }) });
        if (!r.to) { SlopUI.toast(U.t('pdf.ed.obj_not_changed_here')); return false; }
        cur = Object.assign({}, p, { f: r.to }); used.push(r.to);
      }
      if (blocks.length) {
        var runsOf = function (b) { var rs = []; b.lines.forEach(function (l) { l.items.forEach(function (it) { rs.push(it.run); }); }); return rs; };
        var targets = [], from = [];
        blocks.forEach(function (b) { from.push(targets.length); runsOf(b).forEach(function (run) { targets.push(X.targetOfRun(run)); }); });
        await X.ready(cur);
        var took = await X.take(cur, targets);
        if (took.to) used.push(took.to);
        for (var k = 0; k < blocks.length; k++) {
          var n = runsOf(blocks[k]).length, m = await P.fromBlocks(cur, [blocks[k]], { to: took.to, paper: (took.paper || []).slice(from[k], from[k] + n) });
          covers = covers.concat(m.covers);
          if (d) { S.nudge(m.annot, dv[0], dv[1]); made.push(m.annot); }
        }
      }
      var to = used[used.length - 1] || null;
      E.commit(label, function (st) {
        var q = st.pages.filter(function (x) { return x.id === pid; })[0]; if (!q) return;
        used.forEach(function (id) { var f = E.files.get(id); if (f) f.used = true; });
        X.use(q, to);
        if (d) q.annots.forEach(function (a) { if (ids.indexOf(a.id) >= 0) S.nudge(a, dv[0], dv[1]); });
        else q.annots = q.annots.filter(function (a) { return ids.indexOf(a.id) < 0; });
        covers.concat(made).forEach(function (a) { q.annots.push(JSON.parse(JSON.stringify(a))); });
      });
      // the same things stay selected where they went (the moved blocks are frames now)
      var now = d && objs.length ? await O.load(E.pageById(pid)) : [], left = (now || []).slice(), pick = [];
      if (d) objs.forEach(function (o) {
        var want = [o.box[0] + d[0], o.box[1] - d[1], o.box[2] + d[0], o.box[3] - d[1]], best = null, bd = Infinity;
        left.forEach(function (x) { if (x.kind !== o.kind || x.name !== o.name) return; var e = Math.abs(x.box[0] - want[0]) + Math.abs(x.box[1] - want[1]) + Math.abs(x.box[2] - want[2]) + Math.abs(x.box[3] - want[3]); if (e < bd) { bd = e; best = x; } });
        if (best) { pick.push(best.id); left.splice(left.indexOf(best), 1); }
      });
      if (g && g.leave) { Ed.paint(); return true; } // the group was let go while the change was made
      quiet(function () {
        C.objs = d ? pick : []; C.blocks = []; C.pid = pid;
        S.groupSet(d ? ids.concat(made.map(function (a) { return a.id; })) : []);
      });
      settle(E.pageById(pid));
      return true;
    } catch (err) {
      console.error(err);
      SlopUI.toast(U.t('pdf.ed.op_failed', { err: String((err && err.message) || '') }));
      return false;
    } finally {
      busy = false; SP.app.status(''); E.holdEnd();
      if (gh) afterRaster(pid, function () { gh.remove(); });
    }
  };

  // the content of the group: an outline each (moved along while it is dragged)
  var draw = S.drawSelection;
  S.drawSelection = function () {
    var r = draw.apply(this, arguments), p = Ed.page();
    if (!C.count() || !S.overlay || !p) return r;
    var c = S.ctx(), z = c.z, off = C.off || [0, 0];
    members(p).forEach(function (m) {
      var q = viewRect(c, m.r), el = U.h('div', { class: 'sel-box is-member is-content' });
      el.style.left = (q.x + off[0]) * z + 'px'; el.style.top = (q.y + off[1]) * z + 'px'; el.style.width = q.w * z + 'px'; el.style.height = q.h * z + 'px';
      S.overlay.appendChild(el);
    });
    return r;
  };
})();
