/* Slop PDF select tool: the page's own content in a selection group. A box from the empty page takes the text blocks it
   touches and the pictures wholly inside it; Shift+click and Ctrl+click add one or take it away; the group moves together
   (a drag, the arrow keys) and Delete (or the right-click menu) deletes all of it, one undo step each, and the saved file
   follows; the Select setting picks everything, the page's content only, or only what was added; a drag on a big picture
   behind the text draws a box, a click still selects it; Undo waits while a move is still being made; pictures painted
   with no q/cm of their own (and an inline image) move and delete together in one rewrite; a right-click on a selected
   picture or text block opens its own menu (SlopCtx), not the page's.
   Covers: shared/ctxmenu.js, pdf/js/editor/block-mark.js, pdf/js/organize/drag.js, pdf/js/organize/grid.js,
     pdf/js/organize/keys.js, pdf/js/core/history.js, pdf/js/tools/history-panel.js, pdf/js/ui/app.js, pdf/js/editor/multi-content.js, pdf/js/editor/multi-sel.js, pdf/js/editor/obj-derive.js, pdf/js/editor/para-model.js,
     pdf/js/ui/commands.js, pdf/js/ui/context.js, pdf/js/ui/ctxbars.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, sleep } = SlopTest;
  const doc = () => PT.win.document;
  const C = () => SE.S().multi, z = () => SE.Ed().zoom;
  const objs = () => PT.objects();
  /** Two paragraphs (as SE.paras) and two pictures: A at 260,40 (80 × 40, page space from the top-left), B at 260,220
   * (60 × 40). bg: a picture under it all, over most of the page. */
  async function mixed(bg) {
    const pic = await PT.picture(40, 20, '#22aa44', 'jpeg'), back = bg ? await PT.picture(40, 30, '#eeeeee', 'jpeg') : null;
    return PP.pdf(async (pg, f) => {
      if (back) pg.drawImage(await f.doc.embedJpg(back.bytes), { x: 10, y: 10, width: 400, height: 300 });
      PP.lines(pg, f.hel, ['The quick brown fox jumps over', 'the lazy dog and keeps on', 'running until the end of it.'], 40, 280);
      PP.lines(pg, f.hel, ['A second paragraph sits below', 'after a gap.'], 40, 215);
      const im = await f.doc.embedJpg(pic.bytes);
      pg.drawImage(im, { x: 260, y: 240, width: 80, height: 40 });
      pg.drawImage(im, { x: 260, y: 60, width: 60, height: 40 });
    });
  }
  /** Raw content: two pictures drawn with no q/cm of their own inside one outer q … cm (at 40,60 and 160,60, 60 × 40, PDF
   * space), and an inline image at 300,200 (40 × 20). */
  const bare = () => PP.pdf(async (pg, f) => {
    const pic = await PT.picture(30, 20, '#3366cc', 'jpeg'), im = await f.doc.embedJpg(pic.bytes), nm = pg.node.newXObject('Im', im.ref).toString();
    const text = 'q 60 0 0 40 40 60 cm ' + nm + ' Do 1 0 0 1 2 0 cm ' + nm + ' Do Q\nq 40 0 0 20 300 200 cm BI /W 2 /H 2 /CS /G /BPC 8 ID zzzz EI Q\n';
    pg.node.addContentStream(f.doc.context.register(f.doc.context.stream(text)));
  });
  const all = (list) => list.filter((p) => p.kind === 'image' || p.kind === 'inline').map((p) => p.kind + ' ' + p.box[0] + ',' + p.box[1]).sort();
  async function open(name, bg) { const p = await SE.open(await mixed(bg), name); await objs(); return p; }
  const boxes = (list) => list.filter((p) => p.kind === 'image').map((p) => p.box[0] + ',' + p.box[1]).sort();

  describe('Select tool: page content in a group', () => {
    it('a box takes both paragraphs and the picture inside it; a drag moves them together in one undo step', async () => {
      const p0 = await open('mc1.pdf'), f0 = p0.f;
      await SE.drag(SE.at(20, 25), 330 * z(), 105 * z()); // from the empty corner over both paragraphs and picture A
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      expect(C().objs.length).toBe(1);
      expect(SE.Ed().groupSize()).toBe(3);
      expect(doc().querySelectorAll('.sel-box.is-member.is-content').length).toBe(3);
      await SE.drag(SE.at(300, 60), 20 * z(), 10 * z()); // on picture A
      await waitFor(() => PT.E.undoLabel() === 'Move 3 items', { timeout: 20000 });
      const pg = PT.E.state.pages[0];
      expect(pg.f === f0).toBe(false, 'the page shows the rewritten content');
      expect(pg.annots.filter((a) => a.type === 'para').length).toBe(2, 'the moved text is two frames');
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60', '280,230']);
      // the same things stay selected: the frames and the picture where it went
      expect(SE.Ed().groupSize()).toBe(3);
      PT.A.undo();
      expect(PT.E.state.pages[0].f).toBe(f0);
      expect(PT.E.state.pages[0].annots.length).toBe(0);
    }, { timeout: 90000 });

    it('Undo while a move is still being made waits: the earlier step stays and the move lands as its own step', async () => {
      await open('mc-held.pdf');
      SE.Ed().addAnnot(SE.box('U1', 200, 160), 'Add');
      await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
      await waitFor(() => C().blocks.length === 2 && C().objs.length === 1, { timeout: 5000 });
      const ids = SE.S().selectedIds();
      const going = C().apply([5, 0]);
      expect(PT.E.held()).toBe(true);
      expect(PT.A.undo()).toBe(null);
      expect(PT.E.undo()).toBe(null);
      await going;
      expect(PT.E.held()).toBe(false);
      expect(PT.E.undoLabel()).toBe('Move ' + (3 + ids.length) + ' items');
      expect(PT.E.state.pages[0].annots.some((a) => a.id === 'U1')).toBe(true, 'the box added before is still there');
      expect(PT.E.canRedo()).toBe(false);
      PT.A.undo();
      expect(PT.E.undoLabel()).toBe('Add');
    }, { timeout: 90000 });

    it('pictures with no q/cm of their own and an inline image move in one step, then delete in one step', async () => {
      await SE.open(await bare(), 'mc-bare.pdf', { text: false }); await objs(); // pictures only: no text layer to wait for
      expect(all(await PT.painted(await PT.E.build()))).toEqual(['image 160,60', 'image 40,60', 'inline 300,200']);
      const sel = async () => {
        await objs(); // the objects of the content shown now (a move made a new copy)
        await SE.drag(SE.at(20, 90), 340 * z(), 190 * z());
        try { await waitFor(() => C().objs.length === 3, { timeout: 5000 }); } catch (e) { throw new Error('selected ' + JSON.stringify(C().objs) + ' of ' + JSON.stringify((await objs()).map((o) => o.id + ' ' + o.box))); }
      };
      await sel();
      expect(C().blocks.length).toBe(0);
      SE.key(doc().body, 'ArrowRight', { shiftKey: true });
      await waitFor(() => PT.E.undoLabel() === 'Move 3 items', { timeout: 20000 });
      expect(all(await PT.painted(await PT.E.build()))).toEqual(['image 170,60', 'image 50,60', 'inline 310,200']);
      SE.Ed().select(null); C().clear();
      await sel();
      SE.key(doc().body, 'Delete');
      await waitFor(() => PT.E.undoLabel() === 'Delete 3 items', { timeout: 20000 });
      expect(all(await PT.painted(await PT.E.build()))).toEqual([]);
      PT.A.undo();
      expect(all(await PT.painted(await PT.E.build()))).toEqual(['image 170,60', 'image 50,60', 'inline 310,200']);
    }, { timeout: 90000 });

    it('a right-click on a selected picture or text block opens its own menu, whose items act on it', async () => {
      await open('mc-ctx.pdf');
      const menu = () => [...doc().querySelectorAll('.sui-menu .sui-row')].map((r) => r.querySelector('.sui-lbl').textContent);
      const right = (el) => { const r = el.getBoundingClientRect(); el.dispatchEvent(new PT.win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };
      await SE.tap(SE.at(300, 60)); // picture A
      const box = await waitFor(() => doc().querySelector('.obj-layer .obj-box'), { timeout: 5000 });
      right(box);
      expect(menu()).toContain('Arrange');
      expect(menu()).toContain('Turn 90°');
      expect(menu()).not.toContain('Fit page');
      [...doc().querySelectorAll('.sui-menu .sui-row')].find((r) => r.textContent.includes('Delete')).click();
      await waitFor(() => /^Delete/.test(PT.E.undoLabel()), { timeout: 20000 });
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60']);
      await SE.tap(SE.at(60, 45)); // the first paragraph
      const frame = await waitFor(() => SE.P().sel && SE.P().sel.blocks && doc().querySelector('.para-frame'), { timeout: 5000 });
      right(frame);
      expect(menu()).toContain('Edit text');
      expect(menu()).toContain('Mark up');
      expect(menu()).not.toContain('Fit page');
      PT.win.SlopUI.closeMenu();
    }, { timeout: 90000 });

    it('Delete deletes the whole group in one step; the arrow keys move it in one step', async () => {
      await open('mc2.pdf');
      await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      SE.key(doc().body, 'ArrowRight', { shiftKey: true }); SE.key(doc().body, 'ArrowRight', { shiftKey: true });
      await waitFor(() => PT.E.undoLabel() === 'Move 3 items', { timeout: 20000 });
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60', '280,240']);
      PT.A.undo();
      await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      SE.key(doc().body, 'Delete');
      await waitFor(() => PT.E.undoLabel() === 'Delete 3 items', { timeout: 20000 });
      expect(SE.Ed().groupSize()).toBe(0);
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,60']);
      expect((await SE.saved()).some((t) => /quick|second/.test(t.str))).toBe(false, 'the text is gone from the file');
    }, { timeout: 90000 });

    it('Shift+click and Ctrl+click add a paragraph or a picture and take it away; a right-click deletes them all', async () => {
      await open('mc3.pdf');
      await SE.tap(SE.at(60, 45));
      await waitFor(() => SE.P().sel && SE.P().sel.blocks, { timeout: 5000 });
      await SE.tap(SE.at(290, 240), { ctrl: true }); // picture B
      await waitFor(() => C().objs.length === 1, { timeout: 5000 });
      expect(SE.P().sel).toBe(null, 'the paragraph joined the group');
      expect(C().blocks.length).toBe(1);
      await SE.tap(SE.at(60, 110), { shift: true }); // the second paragraph
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      await SE.tap(SE.at(290, 240), { ctrl: true }); // B again: out
      await waitFor(() => C().objs.length === 0, { timeout: 5000 });
      expect(SE.Ed().groupSize()).toBe(2);
      await SE.tap(SE.at(290, 240), { shift: true });
      await waitFor(() => C().objs.length === 1, { timeout: 5000 });
      const at = SE.at(290, 240);
      doc().elementFromPoint(at.clientX, at.clientY).dispatchEvent(new PT.win.MouseEvent('contextmenu', Object.assign({ bubbles: true, cancelable: true, button: 2 }, at)));
      const del = await waitFor(() => [...doc().querySelectorAll('.sui-menu .sui-row')].find((r) => /Delete/.test(r.textContent)), { timeout: 3000 });
      del.click();
      await waitFor(() => PT.E.undoLabel() === 'Delete 3 items', { timeout: 20000 });
      expect(boxes(await PT.painted(await PT.E.build()))).toEqual(['260,240']);
    }, { timeout: 90000 });

    it('the Select setting: everything, only the page content, or only what was added', async () => {
      await open('mc4.pdf');
      SE.Ed().addAnnot(SE.box('AD', 200, 80), 'Add');
      const btn = doc().getElementById('btnPick');
      try {
        expect(btn.textContent.trim()).toBe('Everything');
        btn.click();
        const row = await waitFor(() => [...doc().querySelectorAll('.sui-menu .sui-row')].find((r) => r.textContent.trim() === 'Added items'), { timeout: 3000 });
        row.click();
        expect(SE.Ed().pickMode()).toBe('added');
        expect(btn.textContent.trim()).toBe('Added items');
        SE.Ed().select(null);
        await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
        await sleep(300);
        expect(SE.S().selectedIds()).toEqual(['AD']);
        expect(C().count()).toBe(0);
        SE.Ed().setPickMode('page');
        SE.Ed().select(null);
        await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
        await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
        expect(SE.S().selectedIds()).toEqual([]);
        expect(C().objs.length).toBe(1);
        // a Shift+click on the annotation does not take it in this setting
        await SE.tap(SE.centre(SE.elOf('AD')), { shift: true });
        expect(SE.S().selectedIds()).toEqual([]);
        SE.Ed().setPickMode('all');
        SE.Ed().select(null);
        await SE.drag(SE.at(20, 25), 330 * z(), 105 * z());
        await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
        expect(SE.Ed().groupSize()).toBe(4);
      } finally { SE.Ed().setPickMode('all'); }
    }, { timeout: 90000 });

    it('a drag on a big picture behind the text draws a box; a click on it still selects it', async () => {
      await open('mc5.pdf', true);
      const big = (await objs()).find((o) => o.kind === 'image' && o.box[2] - o.box[0] > 300);
      await SE.drag(SE.at(30, 30), 320 * z(), 100 * z()); // starts on the big picture, not on text
      await waitFor(() => C().blocks.length === 2, { timeout: 5000 });
      expect(C().objs.length).toBe(1, 'picture A');
      expect(C().objs.indexOf(big.id)).toBe(-1, 'the big picture is not wholly inside');
      SE.Ed().select(null);
      await SE.tap(SE.at(30, 300));
      await waitFor(() => SE.S().obj.sel && SE.S().obj.sel.id === big.id, { timeout: 5000 });
      expect(C().count()).toBe(0);
    }, { timeout: 90000 });
  });
})();
