/* Slop PDF — bookmarks (the PDF outline) as plain data, shared by the open, the save, the Bookmarks section and the node
   tests (tests/node/pdf-outline.test.mjs). The document keeps them in E.state.outline, a tree of
   { id, title, pid (the page it goes to, by page id, so it follows a move and goes with a deleted page), kids: [] }, so
   every change is an undo step like any other.
     read(doc, pageIds)       the outline of a pdf.js document, its targets turned into page ids (named destinations too)
     prune(items, live)       the tree without the entries whose page is gone (their own entries move up in their place)
     write(L, out, items, refOf)  /Outlines in a pdf-lib document: refOf(pid) is the output page's ref (none: left out)
     find, add, rename, remove, move(items, id, 'up' | 'down' | 'in' | 'out')  edits in place, true when something changed
   Classic script (window.SlopPdfOutline); works in Node too. */
(function (root) {
  'use strict';
  var O = {}, seq = 0;
  O.uid = function () { return 'bm' + Date.now().toString(36) + (++seq).toString(36); };

  /** The page index of a pdf.js destination (an explicit array or a name), or null. */
  async function pageIndex(doc, dest) {
    try {
      if (typeof dest === 'string') dest = await doc.getDestination(dest);
      if (!Array.isArray(dest) || dest[0] == null) return null;
      return typeof dest[0] === 'number' ? dest[0] : await doc.getPageIndex(dest[0]);
    } catch (e) { return null; }
  }
  O.read = async function (doc, pageIds) {
    var top = await doc.getOutline().catch(function () { return null; });
    async function walk(list, depth) {
      var out = [];
      for (var i = 0; i < (list || []).length && depth < 32; i++) {
        var it = list[i], idx = await pageIndex(doc, it.dest);
        out.push({ id: O.uid(), title: String(it.title || '').trim(), pid: idx != null && pageIds[idx] ? pageIds[idx] : null, kids: await walk(it.items, depth + 1) });
      }
      return out;
    }
    return O.prune(await walk(top, 0), null);
  };
  /** A copy of the tree without entries that go nowhere: no page in live (a Set of page ids; null: any page) and no kids. */
  O.prune = function (items, live) {
    var out = [];
    (items || []).forEach(function (it) {
      var kids = O.prune(it.kids, live), ok = it.pid && (!live || live.has(it.pid));
      if (ok) out.push({ id: it.id, title: it.title, pid: it.pid, kids: kids });
      else if (kids.length && !it.pid) out.push({ id: it.id, title: it.title, pid: null, kids: kids }); // a folder
      else out.push.apply(out, kids); // its page went: its own entries take its place
    });
    return out;
  };

  /** Writes the tree as the catalog's /Outlines (or takes it away when there is nothing to write). */
  O.write = function (L, out, items, refOf) {
    var ctx = out.context, N = function (k) { return L.PDFName.of(k); };
    var live = new Set();
    (function mark(list) { list.forEach(function (it) { if (it.pid && refOf(it.pid)) live.add(it.pid); mark(it.kids || []); }); })(items || []);
    var tree = O.prune(items, live);
    if (!tree.length) { out.catalog.delete(N('Outlines')); return 0; } // i18n-ignore: PDF names / font names / producer, not UI
    var root = ctx.obj({ Type: 'Outlines' }), rootRef = ctx.register(root), total = 0; // i18n-ignore: PDF names / font names / producer, not UI
    function level(list, parentRef, parent) {
      var refs = list.map(function () { return ctx.nextRef(); }), count = 0;
      list.forEach(function (it, i) {
        var d = ctx.obj({}), kids = it.kids || [];
        d.set(N('Title'), L.PDFHexString.fromText(it.title || '')); // i18n-ignore: PDF names / font names / producer, not UI
        d.set(N('Parent'), parentRef); // i18n-ignore: PDF names / font names / producer, not UI
        if (i > 0) d.set(N('Prev'), refs[i - 1]); // i18n-ignore: PDF names / font names / producer, not UI
        if (i < list.length - 1) d.set(N('Next'), refs[i + 1]); // i18n-ignore: PDF names / font names / producer, not UI
        var target = it.pid ? refOf(it.pid) : null;
        if (target) d.set(N('Dest'), ctx.obj([target, N('XYZ'), L.PDFNull, L.PDFNull, L.PDFNull])); // i18n-ignore: PDF names / font names / producer, not UI
        var under = kids.length ? level(kids, refs[i], d) : 0;
        if (under) d.set(N('Count'), L.PDFNumber.of(under)); // open: its entries show; i18n-ignore: PDF names / font names / producer, not UI
        ctx.assign(refs[i], d);
        count += 1 + under; total++;
      });
      parent.set(N('First'), refs[0]); parent.set(N('Last'), refs[refs.length - 1]); // i18n-ignore: PDF names / font names / producer, not UI
      return count;
    }
    root.set(N('Count'), L.PDFNumber.of(level(tree, rootRef, root))); // i18n-ignore: PDF names / font names / producer, not UI
    out.catalog.set(N('Outlines'), rootRef); // i18n-ignore: PDF names / font names / producer, not UI
    return total;
  };

  /* ---------- edits (in place, on the state's copy inside a commit) ---------- */
  /** { list, i, it, parent } of the entry with this id, or null. */
  O.find = function (items, id, parent) {
    for (var i = 0; i < (items || []).length; i++) {
      if (items[i].id === id) return { list: items, i: i, it: items[i], parent: parent || null };
      var r = O.find(items[i].kids, id, items[i]);
      if (r) return r;
    }
    return null;
  };
  /** Adds an entry after the one with id `after` (its sibling), else at the end. */
  O.add = function (items, entry, after) {
    var at = after ? O.find(items, after) : null;
    if (at) at.list.splice(at.i + 1, 0, entry); else items.push(entry);
    return true;
  };
  O.rename = function (items, id, title) { var r = O.find(items, id); if (!r || !String(title).trim()) return false; r.it.title = String(title).trim(); return true; };
  O.remove = function (items, id) { var r = O.find(items, id); if (!r) return false; r.list.splice(r.i, 1); return true; };
  /** up / down among its siblings; in: under the one above it (its last entry); out: after its parent. */
  O.move = function (items, id, dir) {
    var r = O.find(items, id); if (!r) return false;
    var l = r.list, i = r.i;
    if (dir === 'up' || dir === 'down') {
      var j = dir === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= l.length) return false;
      l.splice(i, 1); l.splice(j, 0, r.it); return true;
    }
    if (dir === 'in') {
      if (i === 0) return false;
      l.splice(i, 1); (l[i - 1].kids = l[i - 1].kids || []).push(r.it); return true;
    }
    if (dir === 'out') {
      if (!r.parent) return false;
      var up = O.find(items, r.parent.id);
      l.splice(i, 1); up.list.splice(up.i + 1, 0, r.it); return true;
    }
    return false;
  };
  /** The entries in reading order with their depth: [{ it, depth }]. */
  O.flat = function (items) {
    var out = [];
    (function walk(list, d) { (list || []).forEach(function (it) { out.push({ it: it, depth: d }); walk(it.kids, d + 1); }); })(items, 0);
    return out;
  };
  /** Page ids changed (a file opened again under a new id, io/doc-state.js): map(old) → new, or the old one. */
  O.remap = function (items, map) { O.flat(items).forEach(function (x) { if (x.it.pid) x.it.pid = map(x.it.pid) || x.it.pid; }); return items; };

  root.SlopPdfOutline = O;
  if (typeof module === 'object' && module.exports) module.exports = O;
})(typeof window !== 'undefined' ? window : globalThis);
