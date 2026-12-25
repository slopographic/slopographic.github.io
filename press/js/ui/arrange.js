/* Slop Press — Object ▸ Align, Distribute, Group and Ungroup. Align lines the selected frames up with the box around
   them, or with the page margins or the page (Align To; one frame always aligns to the margins unless the page is
   chosen). Distribute spreads three frames or more with equal gaps, or equal steps between their centres. The box maths
   is shared (shared/transform/align.js, SlopAlign) on each frame's bounds with its rotation in them. Group tags the
   frames with one group id (it.group): a click or a marquee on one takes them all, so they move and align together,
   and each keeps its own page coordinates, so drawing, PDF and PNG need nothing new. Each command is one undo step. */
(function () {
  'use strict';
  var PR = window.PR, A = PR.actions, S = PR.state, H = PR.history, I = PR.items, U = PR.util, P = PR.pages;
  var ARR = PR.arrange = { to: 'selection' };
  var ALIGN = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'], DIST = ['h', 'v', 'hcenter', 'vcenter'];

  function movable() { return PR.selected().filter(function (it) { return !PR.layers.locked(S.doc, it); }); }
  /** The page box or its margin box, in page coordinates, of the page (or master side) being edited. */
  function pageBox(margins) {
    var d = S.doc, w = d.size.w, h = d.size.h;
    if (!margins) return { x: 0, y: 0, w: w, h: h };
    var m = S.editMaster ? P.marginsSide(d, P.masterSideName(d, S.editMaster.side)) : P.margins(d, S.page);
    return { x: m.left, y: m.top, w: w - m.left - m.right, h: h - m.top - m.bottom };
  }
  function apply(items, moves, label) {
    if (!moves.some(function (m) { return Math.abs(m.dx) > 1e-6 || Math.abs(m.dy) > 1e-6; })) return false;
    items.forEach(function (it, i) { it.x += moves[i].dx; it.y += moves[i].dy; });
    H.commit(U.t(label));
    return true;
  }
  /** how: one of ALIGN. to: 'selection', 'margins' or 'page' (default ARR.to). */
  ARR.align = function (how, to) {
    var items = movable(); to = to || ARR.to;
    if (!items.length || !window.SlopAlign) return false;
    var ref = to === 'page' ? pageBox(false) : to === 'margins' || items.length === 1 ? pageBox(true) : null;
    return apply(items, SlopAlign.align(items.map(I.bounds), how, ref), 'press.edit.undo_align');
  };
  /** how: 'h' or 'v' (equal gaps), 'hcenter' or 'vcenter' (equal steps between centres). */
  ARR.distribute = function (how) {
    var items = movable();
    if (items.length < 3 || !window.SlopAlign) { U.toast(U.t('press.app.distribute_three')); return false; }
    return apply(items, SlopAlign.distribute(items.map(I.bounds), how), 'press.edit.undo_distribute');
  };
  ARR.group = function () {
    var items = PR.selected();
    if (items.length < 2) return false;
    var gid = U.uid('G');
    items.forEach(function (it) { it.group = gid; });
    H.commit(U.t('press.edit.undo_group'));
    return true;
  };
  ARR.ungroup = function () {
    var items = PR.selected().filter(function (it) { return it.group; });
    if (!items.length) return false;
    items.forEach(function (it) { delete it.group; });
    H.commit(U.t('press.edit.undo_ungroup'));
    return true;
  };
  /** The ids of ids' groups on the same pages: what a click or a marquee on a grouped frame selects. */
  ARR.withGroups = function (ids) {
    var out = ids.slice(), groups = {};
    ids.forEach(function (id) { var f = PR.model.findItem(S.doc, id); if (f && f.item.group) groups[f.item.group] = f.items; });
    Object.keys(groups).forEach(function (g) { groups[g].forEach(function (it) { if (it.group === g && out.indexOf(it.id) < 0) out.push(it.id); }); });
    return out;
  };
  /** New group ids for copies (duplicate, paste), so a copy of a group is a group of its own. */
  ARR.regroup = function (items) {
    var map = {};
    items.forEach(function (it) { if (it.group) it.group = map[it.group] || (map[it.group] = U.uid('G')); });
    return items;
  };

  var two = function () { return PR.selected().length > 1 && !S.text; };
  var any = function () { return PR.selected().length > 0 && !S.text; };
  var cmds = ALIGN.map(function (h) {
    return { id: 'align.' + h, title: 'press.cmd.align_' + h, group: 'press.menu.object', keywords: ['align'], when: any, run: function () { ARR.align(h); } };
  }).concat(DIST.map(function (h) {
    return { id: 'distribute.' + h, title: 'press.cmd.distribute_' + h, group: 'press.menu.object', keywords: ['distribute', 'space'], when: function () { return PR.selected().length > 2 && !S.text; }, run: function () { ARR.distribute(h); } };
  })).concat(['selection', 'margins', 'page'].map(function (to) {
    return { id: 'align.to.' + to, title: 'press.cmd.align_to_' + to, group: 'press.menu.object', checked: function () { return ARR.to === to; }, run: function () { ARR.to = to; PR.store.pref('alignTo', to); } };
  }), [
    { id: 'object.group', title: 'press.cmd.object_group', group: 'press.menu.object', keys: ['Mod+G'], when: two, run: ARR.group },
    { id: 'object.ungroup', title: 'press.cmd.object_ungroup', group: 'press.menu.object', keys: ['Shift+Mod+G'], when: function () { return any() && PR.selected().some(function (it) { return it.group; }); }, run: ARR.ungroup }
  ]);
  A.register(cmds);
  var saved = PR.store.pref('alignTo');
  if (saved === 'margins' || saved === 'page') ARR.to = saved;
  ARR.ALIGN = ALIGN; ARR.DIST = DIST;
})();
