/* Slop Slides: the selection's Arrange actions: Group and Ungroup, Align (left, centre, right, top, middle, bottom) and
   Distribute (equal gaps across or down), and the objects a selection box takes. Each action is one undo step
   (A.change). Align and Distribute use the shared box maths (shared/transform/align.js, SlopAlign) on each object's
   bounds with its rotation in them; one object aligns to the slide, several to the box around them.
   Exposes window.SS.arrange. */
(function () {
  'use strict';
  var SS = window.SS, A = SS.app, O = SS.objects, SU = SS.util;
  var R = SS.arrange = {};
  R.ALIGN = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'];
  R.DISTRIBUTE = ['h', 'v'];

  /** The selected objects that sit on the slide itself (not inside a group). */
  function topSel() {
    var s = A.slide();
    return s ? s.objects.filter(function (o) { return A.sel.indexOf(o.id) >= 0; }) : [];
  }
  /** Ids of the slide's objects whose bounds meet the box r (slide points), bottom to top. */
  R.inBox = function (slide, r) {
    return slide.objects.filter(function (o) {
      var b = O.bounds(o);
      return b.x <= r.x + r.w && b.x + b.w >= r.x && b.y <= r.y + r.h && b.y + b.h >= r.y;
    }).map(function (o) { return o.id; });
  };

  R.canAlign = function () { return topSel().length > 0; };
  R.canDistribute = function () { return topSel().length >= 3; };
  R.canGroup = function () { return topSel().length >= 2; };
  R.canUngroup = function () { return topSel().some(function (o) { return o.type === 'group'; }); };

  function moveBy(objs, moves, label) {
    if (!moves.some(function (m) { return Math.abs(m.dx) > 1e-9 || Math.abs(m.dy) > 1e-9; })) return;
    A.change(label, function () { objs.forEach(function (o, i) { o.x += moves[i].dx; o.y += moves[i].dy; }); });
  }
  /** how: one of R.ALIGN. */
  R.align = function (how) {
    var objs = topSel();
    if (!objs.length || !window.SlopAlign) return;
    var ref = objs.length === 1 ? { x: 0, y: 0, w: A.deck.size.w, h: A.deck.size.h } : null;
    moveBy(objs, SlopAlign.align(objs.map(O.bounds), how, ref), SU.t('slides.op.align'));
  };
  /** how: 'h' (equal gaps across) or 'v' (down). Needs three objects or more. */
  R.distribute = function (how) {
    var objs = topSel();
    if (objs.length < 3 || !window.SlopAlign) return;
    moveBy(objs, SlopAlign.distribute(objs.map(O.bounds), how), SU.t('slides.op.distribute'));
  };
  /** Groups the selected objects into one, selected. */
  R.group = function () {
    var slide = A.slide(), objs = topSel(), g = null;
    if (objs.length < 2) return null;
    A.change(SU.t('slides.op.group'), function () { g = O.group(slide.objects, objs); });
    if (g) A.select([g.id]);
    return g;
  };
  /** Ungroups every selected group; its objects come back selected, where they were on the slide. */
  R.ungroup = function () {
    var slide = A.slide(), groups = topSel().filter(function (o) { return o.type === 'group'; }), ids = [];
    if (!groups.length) return;
    A.change(SU.t('slides.op.ungroup'), function () {
      groups.forEach(function (g) { O.ungroup(slide.objects, g).forEach(function (o) { ids.push(o.id); }); });
    });
    A.select(ids);
  };

  /** The Arrange items of the right-click menu for the selection (empty when there is nothing to arrange). */
  R.menuItems = function (keyOf) {
    var out = [];
    if (R.canAlign()) {
      out.push({ label: SU.t('slides.ctx.align'), sub: R.ALIGN.map(function (h) {
        return { label: SU.t('slides.ctx.align_' + h), key: keyOf('arrange.align.' + h), act: function () { R.align(h); } };
      }) });
    }
    if (R.canDistribute()) {
      out.push({ label: SU.t('slides.ctx.distribute'), sub: R.DISTRIBUTE.map(function (h) {
        return { label: SU.t('slides.ctx.distribute_' + h), key: keyOf('arrange.distribute.' + h), act: function () { R.distribute(h); } };
      }) });
    }
    if (R.canGroup()) out.push({ label: SU.t('slides.ctx.group'), key: keyOf('arrange.group'), act: R.group });
    if (R.canUngroup()) out.push({ label: SU.t('slides.ctx.ungroup'), key: keyOf('arrange.ungroup'), act: R.ungroup });
    return out;
  };
})();
