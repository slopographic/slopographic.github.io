/* Slop PDF links: a link box on a page saves as a PDF link (a web address, or a page that it still finds after the pages
   are reordered); Edit link… asks where it goes and refuses javascript:; the dashed box shows on the page.
   Covers: pdf/js/editor/links.js, pdf/js/io/export-links.js, pdf/js/ui/sheet.js, pdf/js/ui/context.js, pdf/js/ui/commands.js,
     pdf/js/core/model.js, pdf/js/core/layers.js, pdf/js/editor/sel-annot.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, topDialog } = SlopTest;
  const doc = () => PT.win.document;
  /** Answers the open prompt with text. */
  async function answer(text) {
    const dlg = await waitFor(() => { const d = topDialog(doc()); return d && d.querySelector('.sui-input') ? d : null; });
    dlg.querySelector('.sui-input').value = text;
    dlg.querySelector('.sui-primary').click();
  }
  async function links(bytes, i) {
    const r = await PT.read(bytes), pg = await r.doc.getPage(i + 1);
    return (await pg.getAnnotations()).filter((a) => a.subtype === 'Link');
  }

  describe('links', () => {
    it('a link to a web address and one to a page save as PDF links; the page link follows its page', async () => {
      if (!PT.SP) await PT.boot();
      PT.reset();
      await PT.open(await PT.makePdf([{ text: 'one' }, { text: 'two' }, { text: 'three' }]), 'links.pdf');
      const [p1, , p3] = PT.E.state.pages;
      PT.A.openPage(p1.id);
      await waitFor(() => doc().querySelector('.pv-page') && PT.SP.editor.pid === p1.id);
      PT.SP.editor.addAnnot({ id: 'L1', type: 'link', rot: 0, cx: 60, cy: 30, w: 80, h: 14, url: 'https://example.org/a' }, 'Add link');
      PT.SP.editor.addAnnot({ id: 'L2', type: 'link', rot: 0, cx: 60, cy: 60, w: 80, h: 14, pid: p3.id }, 'Add link');
      await waitFor(() => doc().querySelector('.pv-page .an-link'));
      let l = await links(await PT.E.build(), 0);
      expect(l.length).toBe(2);
      expect(l.find((a) => a.url).url).toBe('https://example.org/a');
      PT.E.commit('Move', (st) => PT.E.ops.move(st, [p3.id], 0)); // page three first: the link still goes to it
      const r = await PT.read(await PT.E.build()), pg = await r.doc.getPage(2), ann = (await pg.getAnnotations()).filter((a) => a.subtype === 'Link' && a.dest);
      expect(ann.length).toBe(1);
      expect(await r.doc.getPageIndex(ann[0].dest[0])).toBe(0);
      PT.A.undo(); PT.A.undo(); PT.A.undo();
    }, { timeout: 60000 });

    it('Edit link… changes where it goes, refuses javascript:, and takes a page number', async () => {
      const ed = PT.SP.editor, p1 = PT.E.state.pages[0];
      ed.addAnnot({ id: 'L3', type: 'link', rot: 0, cx: 60, cy: 90, w: 80, h: 14, url: 'https://example.org/b' }, 'Add link');
      ed.select('L3');
      let going = ed.editLink();
      await answer('javascript:alert(1)');
      expect(await going).toBe(false);
      expect(p1.annots.find((a) => a.id === 'L3').url).toBe('https://example.org/b');
      going = ed.editLink();
      await answer('2');
      expect(await going).toBe(true);
      const a = PT.E.state.pages[0].annots.find((x) => x.id === 'L3');
      expect(a.pid).toBe(PT.E.state.pages[1].id);
      expect(a.url).toBe(undefined);
      expect(PT.E.undoLabel()).toBe('Edit link');
      expect(!!PT.win.SlopCmd.get('annot.link')).toBe(true);
      // its right-click menu offers Edit link…
      const el = doc().querySelector('.pv-page .annots [data-aid="L3"]'), r = el.getBoundingClientRect();
      el.dispatchEvent(new PT.win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + 4, clientY: r.top + 4 }));
      const rows = [...doc().querySelectorAll('.sui-menu .sui-row .sui-lbl')].map((x) => x.textContent);
      expect(rows).toContain('Edit link…');
      PT.win.SlopUI.closeMenu();
    }, { timeout: 60000 });
  });
})();
