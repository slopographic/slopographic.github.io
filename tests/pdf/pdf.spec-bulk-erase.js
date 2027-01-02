/* Slop PDF All pages, Erase and the text in the area: Erase takes the text in the area out of every page's content (the
   saved PDF no longer has it, the rest of the page is where it was) and needs no cover when nothing is left; a picture
   wholly inside is deleted, one partly inside is covered in the colour round it, an annotation inside goes; a scan's
   invisible words go (a picture that still shows there would be covered); one undo step brings it all back and redo makes it again; a run can be
   stopped with nothing changed; the derived copy's maker is there before the tool loads (a saved session replays it);
   Copy text reads each page's text in the area into a table, copied as CSV; the assistant's area_on_pages command.
   Covers: pdf/js/bulk/erase.js, pdf/js/bulk/ops.js, pdf/js/bulk/text.js, pdf/js/bulk/bulk.js, pdf/js/ui/ai-bulk.js,
   pdf/js/core/content-strip.js, pdf/js/core/content-glyphs.js, pdf/js/core/bulk-math.js, pdf/js/editor/text-strip.js,
   pdf/js/io/edit-log.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, sleep } = SlopTest;
  const K = () => BK.K(), D = () => PT.win.document;
  const page = (n) => ({ text: [['Header ' + n, 20, 180, 12], ['Body text stays', 20, 60, 14]] });
  /** The operators page i (0-based) of bytes paints: { images, text }. */
  async function paints(bytes, i) {
    const lib = await PT.E.pdfjs(), doc = await lib.getDocument(PT.E.docParams(new PT.win.Uint8Array(bytes))).promise;
    const ol = await (await doc.getPage(i + 1)).getOperatorList(), O = lib.OPS;
    const n = (op) => ol.fnArray.filter((f) => f === op).length;
    const out = { images: n(O.paintImageXObject) + n(O.paintInlineImageXObject), text: (await (await doc.getPage(i + 1)).getTextContent()).items.map((t) => t.str).join(' ') };
    await doc.destroy();
    return out;
  }

  describe('Slop PDF All pages: Erase and text', () => {
    it('the derived copy\'s maker is there before the tool is opened (a saved session replays it)', async () => {
      await PT.boot();
      expect(typeof PT.SP.editor._.strip.kinds.area.derive).toBe('function');
      expect(PT.SP.bulk.ui).toBe(null);   // the screen and the panel load on first use
    }, { timeout: 30000 });

    it('Erase takes the text in the area out of every page; the rest stays in place; one undo step, and redo', async () => {
      await BK.openDoc([page(1), page(2), page(3)]);
      const before = PT.E.state.pages.map((p) => p.f);
      await BK.open();
      BK.drag(10, 8, 200, 26);   // round "Header n" (baseline 20 from the top, 12 pt)
      expect(K().state.verb).toBe('erase');
      expect(D().querySelector('#props .bulk-apply').textContent).toBe('Erase on 3 pages');
      expect(await BK.apply()).toBe(3);
      const after = PT.E.state.pages.map((p) => p.f);
      expect(after.every((f, i) => f !== before[i])).toBe(true);
      expect(new Set(after).size).toBe(1);   // one copy of the file for every page
      expect(BK.count('whiteout')).toEqual([0, 0, 0]);   // nothing left to cover
      const bytes = await PT.E.build({});
      const r = await PT.read(bytes);
      expect(r.pages.map((p) => p.text)).toEqual(['Body text stays', 'Body text stays', 'Body text stays']);
      await r.doc.destroy();
      expect(await PT.win.SlopPdfFind.search('Header', {}).then((m) => m.length)).toBe(0);
      PT.A.undo();
      expect(PT.E.state.pages.map((p) => p.f)).toEqual(before);
      const r2 = await PT.read(await PT.E.build({}));
      expect(r2.pages[1].text).toContain('Header 2');
      await r2.doc.destroy();
      PT.A.redo();
      expect(PT.E.state.pages.map((p) => p.f)).toEqual(after);
    }, { timeout: 90000 });

    it('a picture wholly inside goes, one partly inside is covered in the colour round it, an annotation inside goes', async () => {
      await BK.openDoc([
        { images: [[40, 150, 30, 30]], text: [['Keep', 20, 60, 14]] },                       // wholly inside the area
        { rects: [[0, 0, 300, 200, [0.85, 0.92, 1]]], images: [[40, 120, 30, 60]], text: [['Keep', 20, 60, 14]] }    // half in, on a blue page
      ]);
      PT.E.commit('add', (st) => { st.pages[0].annots.push({ id: 'n1', type: 'rect', cx: 150, cy: 30, w: 20, h: 10, rot: 0, color: '#ff0000', fill: '#ff0000', width: 0, opacity: 1 }); });
      await BK.open();
      BK.drag(20, 10, 260, 60);   // view y 10..60 = PDF y 140..190
      expect(await BK.apply()).toBe(2);
      const bytes = await PT.E.build({});
      expect((await paints(bytes, 0)).images).toBe(0);
      expect((await paints(bytes, 1)).images).toBe(1);   // half outside: it stays …
      const p0 = PT.E.state.pages[0], p1 = PT.E.state.pages[1];
      expect(p0.annots.length).toBe(0);                   // the annotation inside went, no cover needed
      const cover = p1.annots.filter((a) => a.type === 'whiteout');
      expect(cover.length).toBe(1);                       // … and the part inside is covered
      const rgb = [1, 3, 5].map((k) => parseInt(cover[0].fill.slice(k, k + 2), 16));   // the page's light blue (217, 235, 255)
      expect(Math.abs(rgb[0] - 217) < 8 && Math.abs(rgb[1] - 235) < 8 && rgb[2] > 247).toBe(true, cover[0].fill);
      expect(BK.nearBox(BK.viewRect(cover[0], 1), { x: 20, y: 10, w: 240, h: 50 }, 0.8)).toBe(true);
      expect((await paints(bytes, 0)).text).toBe('Keep');
    }, { timeout: 90000 });

    it('a scan: its invisible words in the area leave the file; its flat picture needs no cover', async () => {
      if (!PT.SP) await PT.boot();
      PT.reset();
      const L = PT.win.PDFLib, doc = await L.PDFDocument.create(), font = await doc.embedFont(L.StandardFonts.Helvetica);
      const img = await doc.embedPng(await BK.png(10, 10, '#e8e8e8'));
      const pg = doc.addPage(PT.win.Array.of(300, 200));
      pg.drawImage(img, { x: 0, y: 0, width: 300, height: 200 });
      pg.pushOperators(L.setTextRenderingMode(L.TextRenderingMode.Invisible));
      pg.drawText('Secret 4711', { x: 20, y: 170, size: 14, font });
      pg.drawText('Visible', { x: 20, y: 40, size: 14, font });
      doc.setCreationDate(new PT.win.Date(PT.win.Date.UTC(2023, 5, 1) + (++PT._nonce) * 1000));
      await PT.open(await doc.save(), 'scan.pdf');
      await BK.open();
      BK.drag(10, 10, 200, 40);
      expect(await BK.apply()).toBe(1);
      const r = await PT.read(await PT.E.build({}));
      expect(r.pages[0].text).toBe('Visible');
      await r.doc.destroy();
      const c = PT.E.state.pages[0].annots.filter((a) => a.type === 'whiteout');
      expect(c.length).toBe(0);   // the grey picture is flat there: nothing shows in the area once the words are gone
    }, { timeout: 60000 });

    it('a run stopped part way changes nothing', async () => {
      await BK.openDoc([page(1), page(2), page(3), page(4)]);
      const depth = PT.E.canUndo(), before = PT.E.state.pages.map((p) => p.f);
      await BK.open();
      BK.drag(10, 8, 200, 26);
      const run = K().apply();
      K().stop();
      expect(await run).toBe(-1);
      expect(PT.E.state.pages.map((p) => p.f)).toEqual(before);
      expect(PT.E.canUndo()).toBe(depth);
      expect(K().isBusy()).toBe(null);
      K().cancel();
    }, { timeout: 60000 });

    it('Copy text reads the text in the area of each page into a table, copied as CSV', async () => {
      await BK.openDoc([1, 2, 3].map((n) => ({ text: [['Invoice 100' + n, 200, 180, 12], ['Total, ' + (n * 10) + ' kr', 200, 165, 12], ['Other', 20, 60, 14]] })));
      PT.E.commit('blank', (st) => { st.pages.push(PT.E.blankPage(300, 200)); });
      await BK.open();
      BK.drag(190, 5, 299, 45);
      D().querySelector('#props .bulk-read').click();
      await waitFor(() => D().querySelector('#props .bulk-text tbody'), { timeout: 15000 });
      expect([...D().querySelectorAll('#props .bulk-text tbody tr')].map((tr) => tr.textContent)).toEqual(['1Invoice 1001\nTotal, 10 kr', '2Invoice 1002\nTotal, 20 kr', '3Invoice 1003\nTotal, 30 kr', '4—']);
      expect(D().querySelector('#props .bulk-text-wrap').previousSibling.textContent).toBe('Pages with text there: 3 of 4');
      const cap = PT.captureDownloads();
      try {
        D().querySelector('#props .bulk-csv').click();
        expect(cap.list.length).toBe(1);
        expect(cap.list[0].name).toMatch(/\.csv$/);
        expect(await cap.list[0].blob.text()).toBe('Page,Text\r\n1,"Invoice 1001\nTotal, 10 kr"\r\n2,"Invoice 1002\nTotal, 20 kr"\r\n3,"Invoice 1003\nTotal, 30 kr"\r\n4,\r\n');
      } finally { cap.restore(); }
      expect(K().textTSV(K().state.text).split('\n')[1]).toBe('1\tInvoice 1001 Total, 10 kr');
      D().querySelector('#props .bulk-text').closest('section').querySelector('.btn-row .btn:last-child').click();
      await waitFor(() => !D().querySelector('#props .bulk-text'));
      K().cancel();
    }, { timeout: 60000 });

    it('the assistant: area_on_pages covers, erases and reads the area on the pages asked', async () => {
      await BK.openDoc([page(1), page(2), page(3)]);
      const C = PT.win.SlopCmd;
      await C.prepare();
      const run = async (args) => { const r = await C.exec('pdf.ai.area-on-pages', args); if (!r.ok) throw new Error(r.error); return r.value; };
      expect(await run({ action: 'cover', page: 1, x: 10, y: 8, width: 190, height: 18, pages: [1, 3] })).toBe('Covered the area on 2 pages.');
      expect(BK.count('whiteout')).toEqual([1, 0, 1]);
      expect(await run({ action: 'text', page: 1, x: 10, y: 8, width: 190, height: 18 })).toBe('Page 1: Header 1\nPage 2: Header 2\nPage 3: Header 3');
      expect(await run({ action: 'erase', page: 2, x: 10, y: 8, width: 190, height: 18, skip_first: true })).toBe('Erased the area on 2 pages.');
      const r = await PT.read(await PT.E.build({}));
      expect(r.pages.map((p) => p.text.includes('Header'))).toEqual([true, false, false]);
      await r.doc.destroy();
      expect((await C.exec('pdf.ai.area-on-pages', { action: 'cover', page: 1, x: 900, y: 8, width: 10, height: 10 })).ok).toBe(false);
    }, { timeout: 90000 });
  });
})();
