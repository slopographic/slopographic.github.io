/* Slop PDF bookmarks: a PDF's outline is read when it opens and shown in the Bookmarks section; the saved file keeps it,
   its entries following the pages (a deleted page's bookmark goes, its own entries move up); a bookmark added for a page,
   renamed, nested and deleted, one undo step each; two files merged each get a bookmark named after the file.
   Covers: pdf/js/core/outline.js, pdf/js/tools/outline-panel.js, pdf/js/io/export.js, pdf/js/ui/actions.js,
     pdf/js/io/doc-state.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, topDialog } = SlopTest;
  const doc = () => PT.win.document;
  const B = () => PT.win.SlopPdfOutline;
  const titles = (items) => items.map((it) => [it.title, (it.kids || []).length ? titles(it.kids) : null].filter((x) => x !== null));
  /** Three pages with an outline: Chapter 1 (page 1) › Part 1.1 (page 2) › Detail (page 3), and Chapter 2 (page 3). */
  async function withOutline(name) {
    if (!PT.SP) await PT.boot();
    const L = PT.win.PDFLib, d = await L.PDFDocument.create(), refs = {};
    ['p0', 'p1', 'p2'].forEach((k) => { refs[k] = d.addPage(PT.win.Array.of(300, 200)).ref; });
    const tree = PT.win.JSON.parse(JSON.stringify([
      { id: 'a', title: 'Chapter 1', pid: 'p0', kids: [{ id: 'b', title: 'Part 1.1', pid: 'p1', kids: [{ id: 'c', title: 'Detail', pid: 'p2', kids: [] }] }] },
      { id: 'd', title: 'Chapter 2', pid: 'p2', kids: [] }]));
    B().write(L, d, tree, (pid) => refs[pid]);
    d.setTitle(name);
    return d.save();
  }
  /** The saved file's outline as [title, page number, kids] from pdf.js. */
  async function savedOutline() {
    const r = await PT.read(await PT.E.build()), out = [];
    async function walk(list, into) {
      for (const it of list || []) {
        const n = (await r.doc.getPageIndex(it.dest[0])) + 1, kids = [];
        into.push(it.items && it.items.length ? [it.title, n, kids] : [it.title, n]);
        await walk(it.items, kids);
      }
    }
    await walk(await r.doc.getOutline(), out);
    return out;
  }
  const section = () => doc().querySelector('.bm-list');
  /** The id of the bookmark with this title (reading a file gives its bookmarks new ids). */
  const idOf = (title) => B().flat(PT.E.state.outline).find((x) => x.it.title === title).it.id;

  describe('bookmarks', () => {
    it('opening keeps the outline; the section lists it; a deleted page takes its bookmark, its entries move up', async () => {
      PT.reset();
      await PT.open(await withOutline('bm1.pdf'), 'bm1.pdf');
      expect(titles(PT.E.state.outline)).toEqual([['Chapter 1', [['Part 1.1', [['Detail']]]]], ['Chapter 2']]);
      PT.SP.dock.setOpen('outline', true); PT.SP.dock.refresh();
      await waitFor(() => section());
      expect([...section().querySelectorAll('.bm-name')].map((b) => b.firstChild.textContent)).toEqual(['Chapter 1', 'Part 1.1', 'Detail', 'Chapter 2']);
      expect(await savedOutline()).toEqual([['Chapter 1', 1, [['Part 1.1', 2, [['Detail', 3]]]]], ['Chapter 2', 3]]);
      PT.A.remove([PT.E.state.pages[1].id]);
      expect(await savedOutline()).toEqual([['Chapter 1', 1, [['Detail', 2]]], ['Chapter 2', 2]]);
      PT.A.undo();
      expect(await savedOutline()).toEqual([['Chapter 1', 1, [['Part 1.1', 2, [['Detail', 3]]]]], ['Chapter 2', 3]]);
    }, { timeout: 60000 });

    it('the row buttons nest, move and delete, one undo step each; a click goes to the page', async () => {
      PT.SP.dock.refresh();
      const btn = (act, title) => section().querySelector('[data-key="' + act + ':' + idOf(title) + '"]');
      btn('in', 'Chapter 2').click(); // Chapter 2 under Chapter 1
      expect(titles(PT.E.state.outline)).toEqual([['Chapter 1', [['Part 1.1', [['Detail']]], ['Chapter 2']]]]);
      expect(PT.E.undoLabel()).toBe('Move bookmark');
      PT.SP.dock.refresh();
      btn('out', 'Chapter 2').click();
      btn('up', 'Chapter 2').click();
      expect(titles(PT.E.state.outline)).toEqual([['Chapter 2'], ['Chapter 1', [['Part 1.1', [['Detail']]]]]]);
      PT.SP.dock.refresh();
      btn('del', 'Part 1.1').click();
      expect(PT.E.undoLabel()).toBe('Delete bookmark');
      expect(titles(PT.E.state.outline)).toEqual([['Chapter 2'], ['Chapter 1']]);
      PT.A.undo();
      expect(titles(PT.E.state.outline)[1]).toEqual(['Chapter 1', [['Part 1.1', [['Detail']]]]]);
      PT.SP.dock.refresh();
      btn('go', 'Detail').click();
      await waitFor(() => PT.A.mode === 'page' && PT.SP.editor.pid === PT.E.state.pages[2].id);
    }, { timeout: 60000 });

    it('Add bookmark adds one for the page in view; merging a second file puts its bookmarks under its name', async () => {
      const add = PT.A.addBookmark();
      const dlg = await waitFor(() => { const d = topDialog(doc()); return d && d.querySelector('.sui-input') ? d : null; });
      const input = dlg.querySelector('.sui-input');
      expect(input.value).toBe('Page 3');
      input.value = 'Summary';
      dlg.querySelector('.sui-primary').click();
      await add;
      expect(PT.E.undoLabel()).toBe('Add bookmark');
      const made = B().flat(PT.E.state.outline).find((x) => x.it.title === 'Summary');
      expect(!!made && made.it.pid === PT.E.state.pages[2].id).toBe(true);
      await PT.A.addFiles([new PT.win.File([await withOutline('second.pdf')], 'second.pdf', { type: 'application/pdf' })]);
      const last = PT.E.state.outline[PT.E.state.outline.length - 1];
      expect(titles([last])).toEqual([['second', [['Chapter 1', [['Part 1.1', [['Detail']]]]], ['Chapter 2']]]]);
      expect(last.pid).toBe(PT.E.state.pages[3].id);
      const saved = await savedOutline();
      expect(saved[saved.length - 1][1]).toBe(4);
    }, { timeout: 60000 });
  });
})();
