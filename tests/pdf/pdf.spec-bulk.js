/* Slop PDF All pages: the tool opens from the rail, the menus, the toolbars, a command and ?tool=bulk; areas are drawn,
   resized, nudged and removed on its screen, or come from a strip; Cover (in the page's colour or a chosen one), Redact
   and Copy to pages run on the pages chosen (all, odd, even, a range, the grid's picked pages, the first left out, pages
   ticked off in the filmstrip) as one undo step; a page of another size gets the area at the same edges; a page adjusted
   on its own keeps its own area; the selection bar's "On all pages…" opens it round a selected annotation.
   Covers: pdf/js/bulk/bulk.js, pdf/js/bulk/stage.js, pdf/js/bulk/panel.js, pdf/js/bulk/ops.js, pdf/js/bulk/strip.js,
   pdf/css/bulk.css, pdf/js/core/bulk-math.js, pdf/js/core/crop-math.js, pdf/js/crop/stage.js, pdf/js/ui/app.js,
   pdf/js/ui/commands.js, pdf/js/ui/menus.js, pdf/js/ui/context.js, pdf/js/ui/ctxbars.js, pdf/js/ui/icons.js,
   pdf/js/ui/route.js, pdf/js/editor/sel-annot.js, pdf/js/editor/sel-bar.js, pdf/js/editor/para-bar.js,
   pdf/js/editor/obj-bar.js, pdf/js/editor/cross-page.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, sleep } = SlopTest;
  const K = () => BK.K(), D = () => PT.win.document;
  const HEAD = [['Header line', 20, 180, 12]], BODY = [['Body text stays', 20, 60, 14]];
  const three = () => [0, 1, 2].map(() => ({ text: HEAD.concat(BODY) }));

  describe('Slop PDF All pages', () => {
    it('opens from the rail with a card of strips; areas are drawn, resized, nudged, listed and removed', async () => {
      await BK.openDoc(three());
      PT.A.openPage(PT.E.state.pages[0].id);
      D().querySelector('#rail .rail-b[data-tool="bulk"]').click();
      await waitFor(() => K().isOpen() && D().querySelector('#props .bulk-tiles'), { timeout: 15000 });
      expect(D().querySelector('#props .pp-title h2').textContent).toBe('Same area on many pages');
      expect(D().querySelector('.bulk-empty').hidden).toBe(false);
      // a strip from the card
      D().querySelector('.bulk-empty .bulk-chip[data-preset="top"]').click();
      expect(BK.rects(0).length).toBe(1);
      expect(BK.nearBox(BK.rects(0)[0], { x: 0, y: 0, w: 300, h: 20 })).toBe(true);
      expect(D().querySelector('.bulk-empty').hidden).toBe(true);
      // a drag on the page draws a second area; the list shows both with their size in mm
      BK.drag(20, 100, 120, 150);
      expect(BK.rects(0).length).toBe(2);
      expect(BK.nearBox(BK.rects(0)[1], { x: 20, y: 100, w: 100, h: 50 }, 0.8)).toBe(true);
      expect(D().querySelectorAll('#props .bulk-item').length).toBe(2);
      expect(D().querySelector('#props .bulk-item.on .bulk-pick').textContent).toBe('Area 2 · 35.3 × 17.6 mm');
      // a corner handle resizes the selected one; the arrows nudge it; Delete removes it
      BK.drag(120, 150, 140, 160, { target: D().querySelector('.bulk-area.on .bulk-h.h-se') });
      expect(BK.nearBox(BK.rects(0)[1], { x: 20, y: 100, w: 120, h: 60 }, 0.8)).toBe(true);
      BK.key('ArrowRight', { shiftKey: true });
      expect(Math.round(BK.rects(0)[1].x)).toBe(30);
      BK.key('Delete');
      expect(BK.rects(0).length).toBe(1);
      // the × on the selected area removes it, and the card comes back with no area left
      K().select(0);
      await sleep(20);
      D().querySelector('.bulk-area.on .bulk-x').dispatchEvent(new PT.win.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }));
      expect(BK.rects(0).length).toBe(0);
      expect(D().querySelector('.bulk-empty').hidden).toBe(false);
      // Esc leaves for the tool it was opened from
      BK.key('Escape', { on: D().body });
      await waitFor(() => !K().isOpen(), { timeout: 5000 });
      expect(PT.A.tool).toBe('edit');
    }, { timeout: 60000 });

    it('Cover puts a box in the page\'s colour on every page, one undo step; a chosen colour too', async () => {
      await BK.openDoc([{ rects: [[0, 160, 300, 40, [1, 0.9, 0.6]]], text: HEAD }, { rects: [[0, 160, 300, 40, [1, 0.9, 0.6]]], text: HEAD }, { text: HEAD }]);
      await BK.open();
      BK.drag(10, 15, 150, 35);   // over "Header line" (its baseline 180 from the foot: 20 from the top)
      BK.verb('cover');
      expect(D().querySelector('.bulk-stage').dataset.verb).toBe('cover');
      expect(D().querySelector('#props .bulk-apply').textContent).toBe('Cover on 3 pages');
      expect(await BK.apply()).toBe(3);
      expect(BK.count('whiteout')).toEqual([1, 1, 1]);
      const fills = PT.E.state.pages.map((p) => p.annots[0].fill);
      expect(fills[0]).toBe(fills[1]);
      expect(fills[0] !== '#ffffff' && /^#ff/.test(fills[0])).toBe(true);   // the cream band's colour, read round the area
      expect(fills[2]).toBe('#ffffff');
      expect(BK.nearBox(BK.viewRect(PT.E.state.pages[1].annots[0], 1), { x: 10, y: 15, w: 140, h: 20 }, 0.8)).toBe(true);
      expect(K().state.areas.length).toBe(0);   // done: the next areas start afresh
      PT.A.undo();
      expect(BK.count('whiteout')).toEqual([0, 0, 0]);
      // a chosen colour
      BK.drag(10, 15, 150, 35);
      K().state.fill = '#000000';
      expect(await BK.apply()).toBe(3);
      expect(PT.E.state.pages.map((p) => p.annots[0].fill)).toEqual(['#000000', '#000000', '#000000']);
      const r = await PT.read(await PT.E.build({}));
      expect(r.pages[1].text).toContain('Header line');   // Cover leaves the text in the file
      await r.doc.destroy();
      K().state.fill = 'auto';
    }, { timeout: 60000 });

    it('which pages: odd, even, a range, the first left out, and pages ticked off in the filmstrip', async () => {
      await BK.openDoc([0, 1, 2, 3, 4].map(() => ({ text: HEAD })));
      await BK.open();
      BK.drag(10, 10, 100, 40);
      BK.verb('redact');
      BK.scope('Odd');
      expect(D().querySelector('#props .bulk-count').textContent).toBe('Pages: 3 of 5');
      expect(D().querySelectorAll('#props .bulk-thumb').length).toBe(3);
      expect(await BK.apply()).toBe(3);
      expect(BK.count('redact')).toEqual([1, 0, 1, 0, 1]);
      expect(PT.SP.redact.pending().length).toBe(3);
      PT.A.undo();
      BK.drag(10, 10, 100, 40);
      BK.scope('Even');
      expect(K().targets().map((id) => PT.E.indexOf(id))).toEqual([1, 3]);
      BK.scope('Range');
      const range = D().querySelector('#props .bulk-range');
      expect(range.hidden).toBe(false);
      range.value = '2-4'; range.dispatchEvent(new PT.win.Event('input'));
      expect(K().targets().map((id) => PT.E.indexOf(id))).toEqual([1, 2, 3]);
      range.value = '9'; range.dispatchEvent(new PT.win.Event('input'));
      expect(D().querySelector('#props .bulk-bad').hidden).toBe(false);
      expect(D().querySelector('#props .bulk-apply').disabled).toBe(true);
      BK.scope('All');
      D().querySelector('#props .bulk-checks input').click();   // Skip the first page
      expect(K().targets().map((id) => PT.E.indexOf(id))).toEqual([1, 2, 3, 4]);
      // the filmstrip's tick leaves a page out; its picture shows the area
      await waitFor(() => D().querySelectorAll('#props .bulk-thumb .bulk-tarea').length === 4);   // the first page is out of the strip too
      D().querySelector('#props .bulk-thumb[data-id="' + PT.E.state.pages[3].id + '"] .bulk-tick').click();
      expect(D().querySelector('#props .bulk-thumb[data-id="' + PT.E.state.pages[3].id + '"]').classList.contains('off')).toBe(true);
      expect(D().querySelector('#props .bulk-apply').textContent).toBe('Mark on 3 pages');
      expect(await BK.apply()).toBe(3);
      expect(BK.count('redact')).toEqual([0, 1, 1, 0, 1]);
      K().state.skipFirst = false;
      // the grid's picked pages: the toolbar's button opens with them
      PT.A.showGrid();
      PT.SP.organizer.setSelection([PT.E.state.pages[0].id, PT.E.state.pages[3].id], PT.E.state.pages[0].id);
      D().querySelector('#ctxGrid [data-act="bulk"]').click();
      await waitFor(() => K().isOpen());
      expect(K().state.scope).toBe('picked');
      expect(K().scopeIdx()).toEqual([0, 3]);
      K().cancel();
      expect(PT.A.tool).toBe('organize');
      K().state.scope = 'all';
    }, { timeout: 90000 });

    it('Skip pages with nothing inside leaves out the pages that show nothing there', async () => {
      await BK.openDoc([{ text: HEAD }, { text: BODY }, { text: HEAD }]);
      await BK.open({ ids: [] });
      BK.drag(10, 10, 150, 40);
      BK.verb('cover');
      K().state.skipEmpty = true;
      K().changed();
      await waitFor(() => D().querySelectorAll('#props .bulk-thumb.is-empty').length === 1, { timeout: 15000 });
      await waitFor(() => D().querySelector('#props .bulk-count').textContent === 'Pages: 3 of 3 · 1 shows nothing there', { timeout: 5000 });
      expect(await BK.apply()).toBe(2);
      expect(BK.count('whiteout')).toEqual([1, 0, 1]);
      K().state.skipEmpty = false;
    }, { timeout: 60000 });

    it('Copy to pages puts what is in the area on this page in the same place, kept to the edges on another size', async () => {
      await BK.openDoc([{ w: 300, h: 200 }, { w: 300, h: 200 }, { w: 600, h: 400 }]);
      const ids = PT.E.state.pages.map((p) => p.id);
      // a logo at the top right of page 1 and a shape outside the area
      PT.E.commit('add', (st) => {
        st.pages[0].annots.push({ id: 'logo', type: 'rect', cx: 260, cy: 20, w: 40, h: 20, rot: 0, color: '#ff0000', fill: '#ff0000', width: 0, opacity: 1 });
        st.pages[0].annots.push({ id: 'other', type: 'rect', cx: 50, cy: 150, w: 20, h: 20, rot: 0, color: '#0000ff', fill: 'none', width: 1, opacity: 1 });
      });
      PT.A.openPage(ids[0]);
      PT.SP.editor.select('logo');
      await waitFor(() => PT.win.SlopSelBar.isOpen());
      D().querySelector('.selbar [data-act="a-pages"]').click();   // the selection bar: On all pages…
      await waitFor(() => K().isOpen() && D().querySelector('#props .bulk-tiles'));
      expect(K().state.verb).toBe('copy');
      const r0 = BK.rects(0)[0];   // round the logo (240, 10, 40 × 20), a little bigger
      expect([r0.x <= 240 && r0.x > 228, r0.y <= 10 && r0.y > -1, r0.x + r0.w >= 280 && r0.x + r0.w < 292, r0.y + r0.h >= 30 && r0.y + r0.h < 42]).toEqual([true, true, true, true]);
      expect(D().querySelector('#props .bulk-apply').textContent).toBe('Copy to 2 pages');
      expect(await BK.apply()).toBe(2);
      const on = (i) => PT.E.state.pages[i].annots.filter((a) => a.type === 'rect' && a.color === '#ff0000');
      expect([on(0).length, on(1).length, on(2).length]).toEqual([1, 1, 1]);
      expect(BK.nearBox(BK.viewRect(on(1)[0], 1), { x: 240, y: 10, w: 40, h: 20 })).toBe(true);
      expect(BK.nearBox(BK.viewRect(on(2)[0], 2), { x: 540, y: 10, w: 40, h: 20 })).toBe(true);   // the top right of the bigger page
      expect(PT.E.state.pages[1].annots.some((a) => a.color === '#0000ff')).toBe(false);
      PT.A.undo();
      expect([on(1).length, on(2).length]).toEqual([0, 0]);
      // nothing in the area: a message, nothing changes
      BK.drag(100, 120, 160, 190);
      expect(await BK.apply()).toBe(0);
    }, { timeout: 60000 });

    it('a page adjusted on its own keeps its own area; Reset brings the shared one back', async () => {
      await BK.openDoc(three());
      await BK.open({ ids: [] });
      BK.drag(10, 10, 110, 40);
      BK.verb('cover');
      await waitFor(() => D().querySelector('#props .bulk-thumb[data-id="' + PT.E.state.pages[1].id + '"]'));
      D().querySelector('#props .bulk-thumb[data-id="' + PT.E.state.pages[1].id + '"] .bulk-tshow').click();   // the filmstrip shows page 2
      await waitFor(() => K().stage.page() && K().stage.page().id === PT.E.state.pages[1].id, { timeout: 10000 });
      expect(D().querySelector('.bulk-bar .bulk-where').textContent).toBe('Page 2 of 3');
      expect(BK.nearBox(BK.rects(1)[0], { x: 10, y: 10, w: 100, h: 30 })).toBe(true);
      BK.drag(50, 25, 150, 125);   // moved down on page 2 only
      expect(D().querySelector('.bulk-bar .bulk-own')).toBeTruthy();
      expect(BK.nearBox(BK.rects(1)[0], { x: 110, y: 110, w: 100, h: 30 }, 0.8)).toBe(true);
      expect(BK.nearBox(BK.rects(2)[0], { x: 10, y: 10, w: 100, h: 30 })).toBe(true);
      expect(await BK.apply()).toBe(3);
      expect(BK.nearBox(BK.viewRect(PT.E.state.pages[1].annots[0], 1), { x: 110, y: 110, w: 100, h: 30 }, 0.8)).toBe(true);
      expect(BK.nearBox(BK.viewRect(PT.E.state.pages[2].annots[0], 2), { x: 10, y: 10, w: 100, h: 30 }, 0.8)).toBe(true);
      // Reset this page
      BK.drag(10, 10, 110, 40);
      K().setRects(PT.E.state.pages[2], [{ x: 0, y: 0, w: 20, h: 20 }]);
      expect(!!K().state.own[PT.E.state.pages[2].id]).toBe(true);
      K().resetOwn(PT.E.state.pages[2].id);
      expect(K().state.own[PT.E.state.pages[2].id]).toBe(undefined);
      K().cancel();
    }, { timeout: 60000 });

    it('the command, the menus, the page toolbar and ?tool=bulk open it; a turned page gets the area as it is seen', async () => {
      await BK.openDoc([{ w: 300, h: 200, rotate: 90 }, { w: 300, h: 200 }]);
      PT.A.openPage(PT.E.state.pages[0].id);
      expect(!!PT.win.SlopCmd.get('pages.bulk')).toBe(true);
      PT.win.SlopCmd.run('pages.bulk');
      await waitFor(() => K().isOpen() && K().stage.page() && K().stage.page().id === PT.E.state.pages[0].id);
      expect(K().stage.size()).toEqual({ w: 200, h: 300 });
      BK.drag(0, 0, 100, 50);   // the top-left of what is seen
      BK.verb('cover');
      expect(await BK.apply()).toBe(2);
      expect(BK.nearBox(BK.viewRect(PT.E.state.pages[0].annots[0], 0), { x: 0, y: 0, w: 100, h: 50 })).toBe(true);
      const a = PT.E.state.pages[0].annots[0];   // the page's bottom-left in its own space
      expect([Math.round(a.cx), Math.round(a.cy)]).toEqual([25, 150]);
      // the second page (unturned, 300 × 200) gets the same top-left corner
      expect(BK.nearBox(BK.viewRect(PT.E.state.pages[1].annots[0], 1), { x: 0, y: 0, w: 100, h: 50 })).toBe(true);
      K().cancel();
      D().querySelector('#ctxPage [data-act="bulk"]').click();
      await waitFor(() => K().isOpen());
      K().cancel();
      PT.win.SlopUI.closeAll && PT.win.SlopUI.closeAll();
      // ?tool=bulk
      await PT.boot('?tool=bulk');
      expect(PT.A.tool).toBe('bulk');
    }, { timeout: 90000 });
  });
})();
