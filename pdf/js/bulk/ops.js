/* Slop PDF — All pages: the actions, each one undo step (E.commit) over every page it touches. Cover puts a box in the
   page's colour round each area (read from a render: the commonest colour just outside it), or a chosen colour; Redact
   puts redaction marks there for Apply redactions (redact/); Copy to pages puts a copy of every annotation whose centre is
   in an area of the page drawn on into the same area of each page (kept where it sat in the area: core/bulk-math.js place,
   turned like the page: editor/cross-page.js); Erase is bulk/erase.js. "Skip pages with nothing inside" reads each page's
   render and its annotations first. A long run shows its progress and can be stopped (nothing changes then). Loaded on
   demand (<template id="pdf-bulk">). Classic script. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, A = SP.app, Ed = SP.editor, S = Ed._, K = SP.bulk, B = window.SlopPdfBulk, M = window.SlopPdfCrop, t = U.t;
  var busy = null;   // { stop, done, total } while an action runs
  K.isBusy = function () { return busy; };
  K.stop = function () { if (busy) busy.stop = true; };
  /** Progress (done of total, the total kept when not given); true when the person stopped the run. */
  K.step = function (done, total) { if (busy) { busy.done = done; if (total != null) busy.total = total; K.changed(); } return !!(busy && busy.stop); };
  K.canApply = function () { return !busy && K.state.areas.length > 0 && K.targets().length > 0 && !K.rangeError(); };
  K.applyLabel = function () { return t('pdf.bulk.go_' + K.state.verb, { n: K.targets().length }); };

  /** For each area (view points) of page p: { ink (the share of it that is not the paper), paper ([r, g, b]) }, read from a
   * render of the page as shown (file f: default its own) at most px wide. A blank page: nothing on white. */
  K.look = async function (p, rects, f, px) {
    f = f || E.fileOfPage(p);
    if (p.blank || !f) return rects.map(function () { return { ink: 0, paper: [255, 255, 255] }; });
    var g = E.geom(p), R = E.rotation(p), k = Math.min(2, (px || 1200) / Math.max(g.W, g.H));
    var c = await E.renderToCanvas(f, p.i, k, null, p.crop ? E.viewOf(p) : null), w = c.width, h = c.height;
    var data = c.getContext('2d').getImageData(0, 0, w, h).data;
    c.width = c.height = 0;
    return rects.map(function (r) {
      var b = M.viewToBase(R, g.W, g.H, r), q = { x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k }, paper = B.ring(data, w, h, q, 3);
      return { ink: B.ink(data, w, h, q, paper), paper: paper };
    });
  };
  /** The annotations of page p whose centre is in one of the rects (shown and not locked). */
  K.annotsIn = function (p, rects) {
    var g = E.geom(p), R = E.rotation(p);
    return (p.annots || []).filter(function (a) {
      if (a.hidden || (SP.layers && SP.layers.isLocked(a))) return false;
      var r = E.annotViewRect(a, R, g.W, g.H);
      return rects.some(function (q) { return B.centreIn(r, q); });
    });
  };
  K.INK = 0.0015;   // a share of an area this big that is not paper is something in it
  /** Whether page p has something in its areas: an annotation, or ink on its render. */
  K.hasSomething = async function (p) {
    var rects = K.rectsOf(p);
    if (!rects.length) return false;
    if (K.annotsIn(p, rects).length) return true;
    return (await K.look(p, rects, null, 600)).some(function (x) { return x.ink > K.INK; });
  };

  /** An annotation box over view rect r of page p: a cover ('whiteout', in fill) or a redaction mark ('redact'). */
  function box(p, r, type, fill) {
    var g = E.geom(p), a = { id: U.uid('a'), type: type, cx: 0, cy: 0, w: 1, h: 1, rot: 0 };
    if (type === 'whiteout') { a.fill = fill || '#ffffff'; a.opacity = 1; } else a.label = '';
    E.setAnnotViewRect(a, r, E.rotation(p), g.W, g.H);
    ['cx', 'cy', 'w', 'h'].forEach(function (k) { a[k] = U.round(a[k], 2); });
    return a;
  }
  K.box = box;
  /** One undo step: plan [{ id, add: [annotations], drop: Set of annotation ids, to: a derived file for the page }]. */
  K.commit = function (label, plan) {
    var by = new Map(plan.map(function (x) { return [x.id, x]; }));
    E.commit(label, function (st) {
      st.pages.forEach(function (q) {
        var x = by.get(q.id); if (!x) return;
        if (x.to) S.strip.use(q, x.to);
        if (x.drop && x.drop.size) q.annots = q.annots.filter(function (a) { return !x.drop.has(a.id); });
        (x.add || []).forEach(function (a) { q.annots.push(a); });
      });
    });
    return plan.length;
  };

  /** Covers or redaction marks on every area of the pages; resolves the number of pages, or -1 when stopped. */
  async function marks(ids, type) {
    var plan = [], fill = K.state.fill;
    for (var i = 0; i < ids.length; i++) {
      if (K.step(i)) return -1;
      var p = E.pageById(ids[i]), rects = K.rectsOf(p); if (!rects.length) continue;
      var cols = type === 'whiteout' && fill === 'auto' ? (await K.look(p, rects, null, 900)).map(function (x) { return B.hex(x.paper); }) : null;
      plan.push({ id: p.id, add: rects.map(function (r, j) { return box(p, r, type, cols ? cols[j] : fill); }) });
    }
    return K.commit(t(type === 'redact' ? 'pdf.bulk.undo_redact' : 'pdf.bulk.undo_cover'), plan);
  }
  /** Copies what is in the areas of the page drawn on to the same areas of the pages; the number of pages, 0 with nothing to copy. */
  function copy(ids) {
    var src = E.pageById(K.state.src), sr = K.rectsOf(src), sg = E.geom(src), sR = E.rotation(src);
    var items = K.annotsIn(src, sr).map(function (a) {
      var r = E.annotViewRect(a, sR, sg.W, sg.H);
      return { a: a, r: r, k: sr.findIndex(function (q) { return B.centreIn(r, q); }) };
    });
    if (!items.length) { SlopUI.toast(t('pdf.bulk.copy_none'), 5000); return 0; }
    var plan = ids.map(function (id) {
      var p = E.pageById(id), rects = K.rectsOf(p), g = E.geom(p), R = E.rotation(p);
      return { id: id, add: items.filter(function (it) { return rects[it.k]; }).map(function (it) {
        var a0 = sr[it.k], a1 = rects[it.k], at = B.place({ x: it.r.x - a0.x, y: it.r.y - a0.y, w: it.r.w, h: it.r.h }, a0, a1, true);
        var a = JSON.parse(JSON.stringify(it.a)); a.id = U.uid('a'); delete a.hidden; delete a.locked;
        return S.cross.place(a, sR, { R: R, g: g }, [a1.x + at.x + at.w / 2, a1.y + at.y + at.h / 2]);
      }) };
    }).filter(function (x) { return x.add.length; });
    return K.commit(t('pdf.bulk.undo_copy', { n: plan.length }), plan);
  }

  /** Erase (bulk/erase.js): one copy of each file without what is inside the areas of its pages, then, on each page, a cover
   * in the colour round it where something still shows (a loose line, part of a picture, a scan) and the annotations
   * inside taken off. Resolves the number of pages, 0 when nothing was there, -1 when stopped (the copies let go). */
  K.erase = async function (ids) {
    var files = new Map(), pages = [], made = new Map(), plan = [], step = 0;
    ids.forEach(function (id) {
      var p = E.pageById(id), rects = p ? K.rectsOf(p) : [], f = p && E.fileOfPage(p);
      if (!rects.length) return;
      pages.push({ p: p, rects: rects });
      if (!f || p.blank || f.locked) return;
      var g = E.geom(p), R = E.rotation(p), job = files.get(f.id) || { p: p, by: new Map() };
      files.set(f.id, job);
      job.by.set(p.i, (job.by.get(p.i) || []).concat(rects.map(function (r) { return B.toUser(r, g, R).map(function (v) { return U.round(v, 2); }); })));
    });
    var total = files.size + pages.length, stop = function () { made.forEach(function (id) { S.strip.release(id); }); return -1; };
    for (var [fid, job] of files) {
      if (K.step(step++, total)) return stop();
      var r = await S.strip.edit(job.p, { kind: 'area', page: false, pages: Array.from(job.by.keys()).sort(function (a, b) { return a - b; }).map(function (i) { return { i: i, boxes: job.by.get(i) }; }) });
      if (r.to) made.set(fid, r.to);
    }
    for (var k = 0; k < pages.length; k++) {
      if (K.step(step++, total)) return stop();
      var p = pages[k].p, rects = pages[k].rects, to = made.get(p.f) || null, looks = await K.look(p, rects, to ? E.files.get(to) : null, 1400);
      plan.push({ id: p.id, to: to, drop: new Set(K.annotsIn(p, rects).map(function (a) { return a.id; })),
        add: rects.map(function (q, j) { return looks[j].ink > K.INK ? box(p, q, 'whiteout', B.hex(looks[j].paper)) : null; }).filter(Boolean) });
    }
    plan = plan.filter(function (x) { return x.to || x.add.length || x.drop.size; });
    if (!plan.length) { stop(); SlopUI.toast(t('pdf.bulk.erase_nothing'), 5000); return 0; }
    return K.commit(t('pdf.bulk.undo_erase'), plan);
  };

  /** Runs the chosen action on the chosen pages. Resolves the number of pages changed (0: nothing, -1: stopped). */
  K.apply = async function () {
    if (!K.canApply()) return 0;
    var s = K.state, verb = s.verb, ids = K.targets(), n = 0;
    busy = { stop: false, done: 0, total: ids.length };
    K.changed();
    try {
      if (s.skipEmpty && verb !== 'copy') {
        var keep = [];
        for (var i = 0; i < ids.length && n >= 0; i++) { if (K.step(i)) n = -1; else if (await K.hasSomething(E.pageById(ids[i]))) keep.push(ids[i]); }
        ids = keep; busy.done = 0; busy.total = ids.length;
      }
      if (n < 0) { /* stopped while reading the pages */ } else if (!ids.length) SlopUI.toast(t('pdf.bulk.none_inside'), 5000);
      else n = verb === 'copy' ? copy(ids) : verb === 'erase' ? await K.erase(ids) : await marks(ids, verb === 'redact' ? 'redact' : 'whiteout');
    } catch (e) {
      console.warn('Slop PDF: All pages failed', e);
      SlopUI.toast(t('pdf.bulk.failed'), 6000);
      n = 0;
    } finally { busy = null; K.changed(); }
    if (n < 0) { A.announce(t('pdf.bulk.stopped')); return n; }
    if (!n) return 0;
    var msg = t('pdf.bulk.done_' + verb, { n: n });
    A.announce(msg);
    SlopUI.toast(msg, 7000, verb === 'redact' ? { label: t('pdf.bulk.review'), run: function () { A.setTool('redact'); } } : { label: t('ui.undo'), run: function () { A.undo(); } });
    s.areas = []; s.own = {}; s.src = null; s.sel = null; s.skip = [];   // done: the next areas start afresh
    K.changed();
    return n;
  };
  K.cancel = function () { K.stop(); K.leave(); };
})();
