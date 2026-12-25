/* Slop PDF — links: Link… on the text selection's bar (sel-bar.js) and Edit ▸ Add link make a link over the selected words
   (one box per line, annotations of type 'link', moved and sized like the other boxes) to a web or mail address or to a
   page of this document; Edit link… on a selected link (its right-click menu) changes where it goes. One undo step each.
   Only http, https and mailto addresses are taken (io/export-links.js safeUrl: javascript: is refused). Saving writes them
   as PDF links (io/export-links.js). Classic script, loaded after sel-actions.js. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, Ed = SP.editor, S = Ed._, T = S.sel, A = S.selAct, K = window.SlopPdfLinks;

  /** The field's text for a link: its address, or its page's number. */
  function shown(a) { return a ? (a.url || (a.pid && E.pageById(a.pid) ? String(E.indexOf(a.pid) + 1) : '')) : ''; }
  /** Asks where a link goes: resolves { url } or { pid }, or null (cancelled, or refused with a message). */
  Ed.askLink = async function (a) {
    var v = await SlopUI.prompt(U.t(a ? 'pdf.ed.link_edit' : 'pdf.ed.link_add'), U.t('pdf.ed.link_target'), shown(a), { placeholder: U.t('pdf.ed.link_ph') });
    if (v == null) return null;
    v = String(v).trim();
    if (/^\d+$/.test(v)) {
      var p = E.state.pages[+v - 1];
      if (!p) { SlopUI.toast(U.t('pdf.ed.link_no_page', { n: v, total: E.state.pages.length })); return null; }
      return { pid: p.id };
    }
    var url = K.safeUrl(v);
    if (!url) { SlopUI.toast(U.t('pdf.ed.link_refused')); return null; }
    return { url: url };
  };
  /** Link… for the text selection (or snap): a link box over each line, one undo step. Resolves the links made. */
  A.link = async function (snap) {
    snap = snap || T.snap; if (!snap) return [];
    var geo = await A.geometry(snap), made = [];
    var to = await Ed.askLink(null);
    if (!to) return [];
    geo.forEach(function (g) { g.boxes.forEach(function (b) { made.push({ pid: g.pid, a: Object.assign({ id: U.uid('a'), type: 'link', rot: 0, cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: Math.max(4, b.w), h: Math.max(4, b.h) }, to) }); }); });
    if (!made.length) { SlopUI.toast(U.t('pdf.ed.sel_no_text')); return []; }
    E.commit(U.t('pdf.ed.undo_add_link'), function (st) {
      made.forEach(function (m) { var q = st.pages.filter(function (x) { return x.id === m.pid; })[0]; if (q) q.annots.push(JSON.parse(JSON.stringify(m.a))); });
    });
    if (window.getSelection) window.getSelection().removeAllRanges();
    Ed.select(made[0].a.id); Ed.paint();
    return made.map(function (m) { return m.a; });
  };
  /** Edit link… on the selected link. */
  Ed.editLink = async function () {
    var a = Ed.getSelected(); if (!a || a.type !== 'link') return false;
    var to = await Ed.askLink(a), id = a.id;
    if (!to) return false;
    S.commitPage(U.t('pdf.ed.undo_edit_link'), function (p) { p.annots.forEach(function (x) { if (x.id === id) { delete x.url; delete x.pid; Object.assign(x, to); } }); });
    return true;
  };
})();
