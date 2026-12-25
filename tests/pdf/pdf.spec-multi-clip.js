/* Slop PDF select tool: a group with the page's own content on the clipboard and the keys. Copy and Cut take every member
   (a picture of each page object, an editable frame of each text block, as each is copied alone), so Cut deletes nothing
   it did not copy; Duplicate copies the whole group beside it; a run of arrow presses is one move even when Escape lets
   the group go before the run's half second is up; Ctrl+A in page view, and the Select setting's menu (a touch screen
   has no selection rectangle), select everything on the page.
   Covers: pdf/js/editor/clip.js, pdf/js/editor/multi-content.js, pdf/js/editor/multi-sel.js, pdf/js/ui/commands.js,
     pdf/js/ui/ctxbars.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, sleep } = SlopTest;
  const doc = () => PT.win.document;
  const C = () => SE.S().multi, z = () => SE.Ed().zoom;
  /** Two paragraphs and two pictures (as pdf.spec-multi-content.js): A at 260,40 (80 × 40, page space from the top-left),
   * B at 260,220 (60 × 40). */
  async function mixed() {
    const pic = await PT.picture(40, 20, '#22aa44', 'jpeg');
    return PP.pdf(async (pg, f) => {
      PP.lines(pg, f.hel, ['The quick brown fox jumps over', 'the lazy dog and keeps on', 'running until the end of it.'], 40, 280);
      PP.lines(pg, f.hel, ['A second paragraph sits below', 'after a gap.'], 40, 215);
      const im = await f.doc.embedJpg(pic.bytes);
      pg.drawImage(im, { x: 260, y: 240, width: 80, height: 40 });
      pg.drawImage(im, { x: 260, y: 60, width: 60, height: 40 });
    });
  }
  async function open(name) { const p = await SE.open(await mixed(), name); await PT.objects(); return p; }
  /** A box from the empty corner over both paragraphs and picture A: a group of 3. */
  async function boxSelect() {
    await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
    await waitFor(() => C().blocks.length === 2 && C().objs.length === 1, { timeout: 5000 });
  }
  const types = (list) => list.map((a) => a.type).sort();
  const boxes = (list) => list.filter((p) => p.kind === 'image').map((p) => p.box[0] + ',' + p.box[1]).sort();

  describe('Select tool: a group with page content, clipboard and keys', () => {
    it('Cut takes every member of the group and deletes only those; Paste puts them all back', async () => {
      await open('mk1.pdf');
      await boxSelect();
      expect(SE.Ed().canCopy()).toBe(true);
      expect(await SE.Ed().cut()).toBe(3);
      expect(types(SE.Ed().clipboard().items.map((it) => it.a))).toEqual(['image', 'para', 'para']);
      await waitFor(() => PT.E.undoLabel() === 'Delete 3 items', { timeout: 20000 });
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60']);
      const made = SE.Ed().paste();
      expect(made.length).toBe(3);
      expect(types(PT.E.state.pages[0].annots.filter((a) => made.indexOf(a.id) >= 0))).toEqual(['image', 'para', 'para']);
    }, { timeout: 90000 });

    it('a group of page content only can be copied, and Duplicate copies it all beside it', async () => {
      await open('mk2.pdf');
      await boxSelect();
      expect(SE.S().selectedIds().length).toBe(0, 'no annotations in the group');
      expect(SE.Ed().canCopy()).toBe(true);
      const before = SE.Ed().clipboard();
      await SE.Ed().duplicateSelected();
      expect(types(PT.E.state.pages[0].annots)).toEqual(['image', 'para', 'para']);
      expect(PT.E.undoLabel()).toBe('Paste 3 items');
      expect(SE.Ed().clipboard()).toBe(before, 'the clipboard is kept');
    }, { timeout: 90000 });

    it('arrow presses then Escape at once: one move of the whole group, and it is let go', async () => {
      await open('mk3.pdf');
      await boxSelect();
      SE.key(doc().body, 'ArrowRight', { shiftKey: true }); SE.key(doc().body, 'ArrowRight', { shiftKey: true });
      SE.key(doc().body, 'Escape');
      await waitFor(() => PT.E.undoLabel() === 'Move 3 items', { timeout: 20000 });
      await sleep(700); // past the run's timer: nothing more happens
      expect(PT.E.undoLabel()).toBe('Move 3 items');
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60', '280,240']);
      expect(SE.Ed().groupSize()).toBe(0);
    }, { timeout: 90000 });

    it('Ctrl+A and the Select setting\'s menu select everything on the page', async () => {
      await open('mk4.pdf');
      SE.Ed().addAnnot(SE.box('AD', 200, 80), 'Add');
      SE.Ed().select(null);
      SE.key(doc().body, 'a', { ctrlKey: true, code: 'KeyA' });
      await waitFor(() => C().blocks.length === 2 && C().objs.length === 2, { timeout: 5000 });
      expect(SE.S().selectedIds()).toEqual(['AD']);
      expect(SE.Ed().groupSize()).toBe(5);
      expect(PT.win.getSelection().isCollapsed).toBe(true, 'not the browser\'s select all');
      SE.Ed().select(null);
      expect(SE.Ed().groupSize()).toBe(0);
      doc().getElementById('btnPick').click();
      const row = await waitFor(() => [...doc().querySelectorAll('.sui-menu .sui-row')].find((r) => r.textContent.trim() === 'Select everything on the page'), { timeout: 3000 });
      row.click();
      await waitFor(() => SE.Ed().groupSize() === 5, { timeout: 5000 });
    }, { timeout: 90000 });
  });
})();
