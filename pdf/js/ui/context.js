/* Slop PDF — ui/context: right-click and keyboard (Menu key / Shift+F10) menus, through SlopCtx (shared/ctxmenu.js).
   Targets: a page thumbnail in the organizer (A.pageMenuItems, ui/actions.js), and in the page view the page background,
   an annotation, a text annotation, a group, a page picture or drawing (object: its selection bar's actions, obj-bar.js)
   and a block of the page's text (block: para-bar.js's). Every item calls an existing action (Ed.*, A.*); none duplicates
   logic. Items that do not apply to the target are left out. */
(function () {
  'use strict';
  var SP = window.SP, Ed = SP.editor, A = SP.app, S = Ed._, t = SP.util.t;
  var KEY = function (id) { return A.key(id) || undefined; };
  var isMenuKey = function (e) { return e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'); }; // i18n-ignore
  var run = function (fn) { return function () { Promise.resolve().then(fn).catch(function (e) { console.error(e); SlopUI.toast(t('pdf.ed.op_failed', { err: String((e && e.message) || '') })); }); }; };
  var ORDER = [['front', 'pdf.ed.obj_front'], ['forward', 'pdf.ed.obj_forward'], ['backward', 'pdf.ed.obj_backward'], ['back', 'pdf.ed.obj_back']];
  var MARKS = [['highlight', 'pdf.ed.sb_highlight'], ['underline', 'pdf.ed.sb_underline'], ['strike', 'pdf.ed.sb_strike']];

  /** Item lists per target kind. Each returns SlopUI menu items. */
  var KINDS = {
    page: function () {
      var pid = Ed.pid;
      return [
        Ed.canPaste() ? { label: t('pdf.menu.paste_annot'), key: KEY('edit.paste'), act: function () { Ed.paste(); } } : null,
        { label: t('pdf.menu.fit_page'), key: KEY('view.fit'), act: function () { Ed.fit('fit'); } },
        { label: t('pdf.menu.fit_width'), key: KEY('view.fitWidth'), act: function () { Ed.fit('width'); } },
        '-',
        { label: t('pdf.menu.rotate_page_right'), key: KEY('pages.rotateRight'), act: function () { A.rotate([pid], 90); } },
        { label: t('pdf.menu.rotate_page_left'), key: KEY('pages.rotateLeft'), act: function () { A.rotate([pid], -90); } },
        { label: t('pdf.menu.duplicate_page'), key: KEY('pages.duplicate'), act: function () { A.duplicate([pid]); } },
        { label: t('pdf.menu.crop_page'), act: function () { A.openCrop([pid]); } },
        { label: t('pdf.menu.bulk_from_page'), act: function () { A.openBulk({ ids: [pid] }); } },
        !SP.offline && window.SlopAITools ? { label: t('pdf.menu.ocr_run_page'), act: function () { A.recognisePage(); } } : null,
        !SP.offline && window.SlopAITools ? { label: t('pdf.menu.ocr_run_doc'), act: function () { A.recogniseAll(); } } : null,
        '-',
        { label: t('pdf.menu.back_all'), act: function () { A.showGrid(); } },
        { label: t('pdf.menu.delete_page'), key: KEY('pages.delete'), act: function () { A.remove([pid]); } }
      ];
    },
    annotation: function () {
      var a = Ed.getSelected();
      if (!a) return null;
      return [
        { label: t('ui.copy'), key: KEY('edit.copy'), act: function () { Ed.copy(); } },
        Ed.canPaste() ? { label: t('ui.paste'), key: KEY('edit.paste'), act: function () { Ed.paste(); } } : null,
        { label: t('ui.duplicate'), key: KEY('edit.duplicate'), act: function () { Ed.duplicateSelected(); } },
        a.type === 'link' ? { label: t('pdf.ed.link_edit_dots'), act: run(function () { return Ed.editLink(); }) } : null,
        { label: t('pdf.menu.deselect'), act: function () { Ed.select(null); } },
        '-',
        { label: t('ui.delete'), key: KEY('edit.delete'), act: function () { Ed.deleteSelected(); } }
      ];
    },
    /** Several things selected (editor/multi-content.js): a right-click on one of them acts on all of them. */
    group: function () {
      if (!Ed.groupSize || Ed.groupSize() < 2) return null;
      return [
        { label: t('pdf.menu.deselect'), act: function () { Ed.select(null); } },
        '-',
        { label: t('ui.delete'), key: KEY('edit.delete'), act: function () { Ed.deleteSelected(); } }
      ];
    },
    text: function () {
      var rest = KINDS.annotation() || [];
      return [{ label: t('pdf.menu.edit_text'), key: KEY('annot.editText'), act: function () { Ed.editSelectedText(); } }, '-'].concat(rest);
    },
    /** A page picture or drawing the select tool picked: its selection bar's actions (editor/obj-bar.js). */
    object: function (at) {
      var O = S.obj, N = O && O.act, o = O && O.selected();
      if (!o || !N) return null;
      var pic = o.kind === 'image' || o.kind === 'inline';
      return [
        { label: t('pdf.ed.obj_arrange'), sub: ORDER.map(function (d) { return { label: t(d[1]), act: run(function () { return N.order(d[0]); }) }; }) },
        { label: t('pdf.ed.obj_turn90'), act: run(function () { return N.turn(90); }) },
        { label: t('ui.duplicate'), act: run(function () { return N.duplicate(); }) },
        '-',
        pic ? { label: t('pdf.ed.obj_replace_image'), act: run(function () { return N.replace(); }) } : null,
        { label: t(pic ? 'pdf.ed.obj_save_image' : 'pdf.ed.obj_save_svg'), act: run(function () { return N.save(); }) },
        window.SlopOuttake && at ? { label: t('pdf.ed.obj_open_in'), act: run(function () { return N.openIn(at); }) } : null,
        '-',
        { label: t('ui.delete'), key: KEY('edit.delete'), act: run(function () { return N.remove(); }) }
      ];
    },
    /** A block of the page's text, or a frame made from one (para-bar.js's row). */
    block: function () {
      var P = S.para, M = S.blockMark;
      if (!P || !P.sel || !P.sel.uni || P.editor) return null;
      return [
        { label: t('pdf.ed.edit_text'), act: run(function () { return P.edit(); }) },
        { label: t('ui.copy'), key: KEY('edit.copy'), act: run(function () { return Ed.copy(); }) },
        { label: t('pdf.se.cut'), key: KEY('edit.cut'), act: run(function () { return Ed.cut(); }) },
        M && M.mark ? { label: t('pdf.se.mark_up'), sub: MARKS.map(function (m) { return { label: t(m[1]), act: run(function () { return M.mark(m[0]); }) }; }) } : null,
        { label: t('ui.duplicate'), key: KEY('edit.duplicate'), act: run(function () { return Ed.duplicateSelected(); }) },
        '-',
        { label: t('ui.delete'), key: KEY('edit.delete'), act: run(function () { return P.remove(); }) }
      ];
    }
  };

  /** The items of a kind, nulls left out; null when it has nothing to show. */
  function items(kind, at) { var l = KINDS[kind](at); l = l && l.filter(function (it) { return it !== null; }); return l && l.length ? l : null; }
  /** Opens the menu for a kind at (x, y). Returns false when the kind has nothing to show. */
  function open(kind, x, y) { var l = items(kind); if (!l) return false; SlopUI.menu(l, x, y); return true; }
  /** The kind of the selected annotation: 'text' for text annotations, 'annotation' for the rest. */
  function annotKind() { var a = Ed.getSelected(); return a && a.type === 'text' ? 'text' : 'annotation'; }
  /** What the page view's menu is for: el under the pointer (ev) or focused (ev null). */
  function pageKind(el, ev) {
    if (ev && Ed.groupHit && Ed.groupHit(ev) && items('group')) return 'group';
    var g = el.closest('.annots [data-aid]'), id = g && g.getAttribute('data-aid');
    if (id && Ed.selId !== id) Ed.select(id);
    if (id && Ed.getSelected()) return annotKind();
    if (el.closest('.para-frame') && items('block')) return 'block';
    if (el.closest('.obj-box') && items('object', el)) return 'object';
    if (!ev && Ed.getSelected()) return annotKind();
    return 'page';
  }

  /** SlopCtx's resolver: the menu items for a target (a right-click: ev; the Menu key on a focused element: ev null). */
  function resolve(el, ev) {
    if (!el || !el.closest) return null;
    var thumb = A.mode !== 'page' && el.closest('#grid .thumb'), og = SP.organizer && SP.organizer._;
    if (thumb) {
      if (ev && og && og.ctxHeld && og.ctxHeld()) { ev.preventDefault(); return null; } // a long press on touch starts a drag, not a menu
      var O = SP.organizer, id = thumb.dataset.id;
      if (!O.sel.has(id)) O.setSelection([id], id);
      return A.pageMenuItems();
    }
    if (A.mode !== 'page' || !Ed.pid || !S.pageEl || !S.pageEl.contains(el)) return null;
    if (ev && ev.pointerType === 'touch' && el.closest('.para-frame')) { ev.preventDefault(); return null; } // a long press on a frame: its bar (para-xform.js)
    var kind = pageKind(el, ev);
    return items(kind, kind === 'object' ? el.closest('.obj-box') : null) || items('page');
  }
  SlopCtx.bind(document.body, resolve);

  /* the Menu key with nothing focused (the page view's canvas takes no focus): the menu of the selection, or of the page */
  document.addEventListener('keydown', function (e) {
    if (!isMenuKey(e) || A.mode !== 'page' || !Ed.pid) return;
    var a = document.activeElement;
    if (a && a !== document.body) return; // a focused control: SlopCtx
    if (document.querySelector('.sui-menu')) return;
    e.preventDefault();
    var anchor = Ed.getSelected() && S.pageEl.querySelector('.annots [data-aid="' + Ed.selId + '"]');
    var r = (anchor || S.pageEl).getBoundingClientRect();
    open(anchor ? annotKind() : 'page', r.left + 16, r.top + 16);
  });

  Ed.contextKinds = KINDS;
  Ed.openContext = open;
})();
