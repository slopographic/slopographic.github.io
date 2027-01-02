/* Slop PDF — the Bookmarks dock section: the document's outline (E.state.outline, core/outline.js), nested as the PDF's
   own bookmark sidebar shows it. A click on a bookmark goes to its page; each row renames, moves up or down, goes under
   the one above or back out, and deletes; "Add bookmark" adds one for the page in view after the one chosen. Each change
   is one undo step. Opening a PDF reads its bookmarks (A.readOutline), saving writes them (io/export.js). Classic script. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, Ed = SP.editor, A = SP.app, O = SP.organizer, D = SP.dock, B = window.SlopPdfOutline, h = U.h, t = U.t;
  var chosen = null; // the bookmark last clicked: Add puts the new one after it

  function items() { return E.state.outline || []; }
  /** One undo step that edits the outline (fn(list) → true when it changed something). */
  function change(label, fn) {
    var copy = JSON.parse(JSON.stringify(items()));
    if (!fn(copy)) return false;
    E.commit(label, function (st) { st.outline = copy; });
    return true;
  }
  /** The page in view (page view), else the first selected or focused page in the grid. */
  function pageId() { if (A.mode === 'page' && Ed.pid) return Ed.pid; var s = O.selected(); return s[0] || O.focusId || (E.state.pages[0] && E.state.pages[0].id) || null; }
  function go(it) { chosen = it.id; if (it.pid && E.pageById(it.pid)) A.openPage(it.pid, true); D.refresh(); }

  A.addBookmark = async function () {
    var pid = pageId(); if (!pid) return;
    var n = E.indexOf(pid) + 1, title = await SlopUI.prompt(t('pdf.tool.outline.add'), t('pdf.tool.outline.name'), t('pdf.tool.outline.page_n', { n: n }));
    if (title == null || !String(title).trim()) return;
    var it = { id: B.uid(), title: String(title).trim(), pid: pid, kids: [] };
    if (change(t('pdf.tool.outline.undo_add'), function (l) { return B.add(l, it, chosen && B.find(l, chosen) ? chosen : null); })) chosen = it.id;
  };
  async function rename(it) {
    var title = await SlopUI.prompt(t('pdf.tool.outline.rename'), t('pdf.tool.outline.name'), it.title);
    if (title != null) change(t('pdf.tool.outline.undo_rename'), function (l) { return B.rename(l, it.id, title); });
  }
  function act(key, label, icon, fn, off) {
    var b = h('button', { type: 'button', class: 'lyr-b', 'data-key': key, 'aria-label': label, title: label, html: U.icon(icon) });
    b.disabled = !!off;
    b.addEventListener('click', fn);
    return b;
  }
  function row(x) {
    var it = x.it, id = it.id, gone = it.pid && !E.pageById(it.pid), page = it.pid && !gone ? E.indexOf(it.pid) + 1 : null;
    var f = B.find(items(), id), first = f.i === 0, last = f.i === f.list.length - 1, nm = it.title || t('pdf.tool.outline.untitled');
    var move = function (dir) { return function () { change(t('pdf.tool.outline.undo_move'), function (l) { return B.move(l, id, dir); }); }; };
    return h('li', { class: 'bm' + (chosen === id ? ' on' : ''), style: { '--depth': String(x.depth) }, 'data-bid': id },
      h('button', { type: 'button', class: 'lyr-name bm-name', 'data-key': 'go:' + id, 'aria-current': chosen === id ? 'true' : null, title: nm,
        onclick: function () { go(it); } }, nm, page ? h('span', { class: 'bm-page' }, t('pdf.tool.outline.page_short', { n: page })) : null),
      act('ren:' + id, t('pdf.tool.outline.rename_one', { name: nm }), 'edit', function () { rename(it); }),
      act('up:' + id, t('pdf.tool.outline.up', { name: nm }), 'up', move('up'), first),
      act('down:' + id, t('pdf.tool.outline.down', { name: nm }), 'down', move('down'), last),
      act('in:' + id, t('pdf.tool.outline.in', { name: nm }), 'next', move('in'), first),
      act('out:' + id, t('pdf.tool.outline.out', { name: nm }), 'prev', move('out'), !f.parent),
      act('del:' + id, t('pdf.tool.outline.delete', { name: nm }), 'trash', function () { change(t('pdf.tool.outline.undo_delete'), function (l) { return B.remove(l, id); }); }));
  }
  function render(body) {
    if (!E.state.pages.length) { body.appendChild(h('p', { class: 'pp-note' }, t('pdf.tool.outline.no_doc'))); return; }
    var flat = B.flat(items());
    if (!flat.length) body.appendChild(h('p', { class: 'pp-note' }, t('pdf.tool.outline.empty')));
    else {
      var list = h('ul', { class: 'lyr-list bm-list', 'aria-label': t('pdf.tool.outline.list_aria') });
      flat.forEach(function (x) { list.appendChild(row(x)); });
      body.appendChild(list);
    }
    body.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn sm', 'data-key': 'bm-add', onclick: function () { A.addBookmark(); } }, t('pdf.tool.outline.add'))));
  }
  D.add({
    id: 'outline', title: function () { return t('pdf.tool.outline.title'); }, open: false, render: render,
    meta: function () { var n = B.flat(items()).length; return n ? String(n) : ''; },
  });

  /** The bookmarks of an opened file (f.doc, pdf.js), its targets as the file's page ids; [] when it has none. */
  A.readOutline = function (f) { return f && f.doc ? B.read(f.doc, E.pagesForFile(f).map(function (p) { return p.id; })).catch(function () { return []; }) : Promise.resolve([]); };
  /** The outline after adding files' bookmarks (got: [{ f, items }]): a document of one file keeps its own; merged
   * files each get a bookmark named after the file, theirs under it. */
  A.mergeOutline = function (cur, got, wasEmpty) {
    var list = (cur || []).slice(), withAny = got.filter(function (g) { return g.items.length; });
    if (wasEmpty && got.length === 1) return withAny.length ? withAny[0].items : list;
    withAny.forEach(function (g) { list.push({ id: B.uid(), title: U.baseName(g.f.name), pid: E.pagesForFile(g.f)[0].id, kids: g.items }); });
    return list;
  };
})();
