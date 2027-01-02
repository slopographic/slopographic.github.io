/* Slop PDF Crop: a box dragged on the page is saved as the page's /CropBox (the /MediaBox stays) and pdf.js reads the
   cropped size back; Enter crops and Esc cancels; undo and Reset crop bring the whole page back; on a turned page the box
   crops the area the person saw; this page, all pages (the same box or the same margins) and the grid's picked pages;
   Trim white margins finds the content; the page's text, Find and its annotations survive the crop; thumbnails, the page
   view and the text layer show the cropped page; the command, the toolbars and ?tool=crop.
   Covers: pdf/js/crop/crop.js, pdf/js/crop/stage.js, pdf/js/crop/panel.js, pdf/css/crop.css, pdf/js/core/crop-math.js,
   pdf/js/core/model.js, pdf/js/core/pdfjs.js, pdf/js/io/export.js, pdf/js/ui/sheet.js, pdf/js/editor/view-pages.js,
   pdf/js/editor/textlayer.js, pdf/js/editor/texthl.js, pdf/js/editor/edit-text.js, pdf/js/find/search.js,
   pdf/js/core/covered.js, pdf/js/redact/find.js, pdf/js/redact/apply.js, pdf/js/ui/cover-save.js, pdf/js/ocr/recognise.js,
   pdf/js/editor/obj-files.js, pdf/js/ui/pane-preview.js, pdf/js/ui/app.js, pdf/js/ui/ctxbars.js, pdf/js/ui/commands.js,
   pdf/js/ui/context.js, pdf/js/ui/actions.js, pdf/js/ui/menus.js, pdf/js/ui/icons.js, pdf/js/ui/route.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, sleep } = SlopTest;
  const K = () => PT.SP.crop;
  const near = (a, b, eps = 0.6) => expect(Math.abs(a - b) <= eps).toBe(true, a + ' is not near ' + b);
  const nearBox = (a, b, eps) => ['x', 'y', 'w', 'h'].forEach((k) => near(a[k], b[k], eps));
  const nearArr = (a, b, eps) => b.forEach((v, i) => near(a[i], v, eps));

  /** A PDF made with the app's pdf-lib. pages: [{ w, h, rotate, text: [[str, x, y]], rects: [[x, y, w, h, [r, g, b]]] }] */
  async function make(pages) {
    const L = PT.win.PDFLib, doc = await L.PDFDocument.create(), font = await doc.embedFont(L.StandardFonts.Helvetica);
    for (const p of pages) {
      const pg = doc.addPage(PT.win.Array.of(p.w || 300, p.h || 200));
      (p.rects || []).forEach((r) => pg.drawRectangle({ x: r[0], y: r[1], width: r[2], height: r[3], color: L.rgb(r[4][0], r[4][1], r[4][2]) }));
      (p.text || []).forEach((tx) => pg.drawText(tx[0], { x: tx[1], y: tx[2], size: 14, font }));
      if (p.rotate) pg.setRotation(L.degrees(p.rotate));
    }
    doc.setCreationDate(new PT.win.Date(PT.win.Date.UTC(2022, 0, 1) + (++PT._nonce) * 1000));
    return doc.save();
  }
  async function openDoc(pages, name) {
    if (!PT.SP) await PT.boot();
    PT.reset();
    await PT.open(await make(pages), name || 'crop.pdf');
    return PT.E.state.pages;
  }
  async function openCrop(ids) {
    PT.A.openCrop(ids);
    await waitFor(() => K().isOpen() && PT.win.document.querySelector('.crop-stage .crop-box'), { timeout: 15000 });
    await sleep(50);
    return K().stage;
  }
  const media = async (bytes, i) => { const d = await PT.win.PDFLib.PDFDocument.load(bytes); const m = d.getPage(i).getMediaBox(); return [m.x, m.y, m.x + m.width, m.y + m.height]; };
  /** A pointer event on the crop stage at view point (x, y) of the uncropped page. */
  function ptr(type, x, y, o = {}) {
    const d = PT.win.document, sheet = d.querySelector('.crop-sheet'), b = sheet.getBoundingClientRect(), s = b.width / K().stage.size().w;
    const target = o.target || (type === 'pointerdown' ? d.elementFromPoint(b.left + x * s, b.top + y * s) : d.querySelector('.crop-stage'));
    target.dispatchEvent(new PT.win.PointerEvent(type, { clientX: b.left + x * s, clientY: b.top + y * s, pointerId: 7, pointerType: o.touch ? 'touch' : 'mouse', button: 0, buttons: 1, bubbles: true, cancelable: true }));
  }
  function drag(x0, y0, x1, y1, o) { ptr('pointerdown', x0, y0, o); ptr('pointermove', (x0 + x1) / 2, (y0 + y1) / 2, o); ptr('pointermove', x1, y1, o); ptr('pointerup', x1, y1, o); }
  const key = (k) => PT.win.document.body.dispatchEvent(new PT.win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

  describe('Slop PDF Crop', () => {
    it('a dragged box is saved as the CropBox, pdf.js reads the cropped size, and the MediaBox stays', async () => {
      const pages = await openDoc([{ text: [['Hello crop', 20, 30]] }, { text: [['Second', 20, 30]] }]);
      PT.A.openPage(pages[0].id);
      const G = await openCrop([pages[0].id]);
      expect(PT.win.document.querySelector('#props .pp-title h2').textContent).toBe('Crop pages');
      drag(10, 100, 210, 195);
      nearBox(G.rect(), { x: 10, y: 100, w: 200, h: 95 }, 0.8);
      // a drag on a corner handle resizes from that corner
      const h = PT.win.document.querySelector('.crop-h.h-nw');
      drag(10, 100, 15, 90, { target: h });
      nearBox(G.rect(), { x: 15, y: 90, w: 195, h: 105 }, 0.8);
      G.setRect({ x: 10, y: 100, w: 200, h: 95 });
      // the margin fields show the box (mm by default)
      const top = PT.win.document.querySelector('.crop-margins input[data-side="top"]');
      expect(top.value).toBe(String(PT.U.round(100 * 25.4 / 72, 1)));
      key('Enter');
      await waitFor(() => !K().isOpen(), { timeout: 5000 });
      expect(PT.A.tool).toBe('edit');
      const p = PT.E.state.pages[0];
      nearBox(p.crop, { x: 10, y: 100, w: 200, h: 95 }, 0.01);
      expect(PT.E.state.pages[1].crop).toBe(undefined);
      expect(PT.E.viewSize(p)).toEqual({ w: 200, h: 95 });
      const bytes = await PT.E.build({});
      const r = await PT.read(bytes);
      nearArr(r.pages[0].view, [10, 5, 210, 100], 0.01);
      nearArr(r.pages[1].view, [0, 0, 300, 200], 0.01);
      expect(await media(bytes, 0)).toEqual([0, 0, 300, 200]);
      expect(r.pages[0].text).toContain('Hello crop');   // the text is still in the file
      await r.doc.destroy();
      // the page view and the thumbnail are the cropped size
      const slot = PT.SP.editor._.slots.get(p.id);
      await waitFor(() => slot && slot.el.classList.contains('loaded'), { timeout: 10000 });
      near(slot.el.offsetWidth / slot.el.offsetHeight, 200 / 95, 0.02);
    }, { timeout: 60000 });

    it('Esc cancels; undo and redo, and Reset crop, bring the whole page back', async () => {
      const p = PT.E.state.pages[0], was = JSON.stringify(p.crop);
      const G = await openCrop([p.id]);
      G.setRect({ x: 0, y: 0, w: 50, h: 50 });
      key('Escape');
      await waitFor(() => !K().isOpen(), { timeout: 5000 });
      expect(JSON.stringify(PT.E.state.pages[0].crop)).toBe(was);
      PT.A.undo();
      expect(PT.E.state.pages[0].crop).toBe(undefined);
      expect(PT.E.viewSize(PT.E.state.pages[0])).toEqual({ w: 300, h: 200 });
      PT.A.redo();
      expect(JSON.stringify(PT.E.state.pages[0].crop)).toBe(was);
      expect(PT.A.resetCrop([PT.E.state.pages[0].id])).toBe(1);
      expect(PT.E.state.pages[0].crop).toBe(undefined);
      const r = await PT.read(await PT.E.build({}));
      nearArr(r.pages[0].view, [0, 0, 300, 200], 0.01);
      await r.doc.destroy();
      PT.A.undo();   // the reset is one step too
      expect(JSON.stringify(PT.E.state.pages[0].crop)).toBe(was);
    }, { timeout: 30000 });

    it('a turned page crops the area the person saw', async () => {
      // 300 × 200 turned 90°: seen as 200 × 300. A red square at the page's bottom left shows at the seen top left.
      const pages = await openDoc([{ rotate: 90, rects: [[10, 10, 30, 30, [1, 0, 0]], [200, 150, 80, 40, [0, 0, 1]]] }], 'turned.pdf');
      const p = pages[0];
      expect(PT.E.viewSize(p)).toEqual({ w: 200, h: 300 });
      const G = await openCrop([p.id]);
      expect(G.size()).toEqual({ w: 200, h: 300 });
      G.setRect({ x: 0, y: 0, w: 100, h: 150 });   // the top-left of what is seen
      await K().apply();
      nearBox(PT.E.state.pages[0].crop, { x: 0, y: 100, w: 150, h: 100 }, 0.01);
      expect(PT.E.viewSize(PT.E.state.pages[0])).toEqual({ w: 100, h: 150 });
      const bytes = await PT.E.build({});
      const r = await PT.read(bytes);
      nearArr(r.pages[0].view, [0, 0, 150, 100], 0.01);
      expect(r.pages[0].rotate).toBe(90);
      await r.doc.destroy();
      const c = await PT.render(bytes, 0, 1);
      expect([c.width, c.height]).toEqual([100, 150]);
      expect(PT.isRed(PT.px(c, 25, 25))).toBe(true);   // the red square, where it was seen
      let blue = 0;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 200 && d[i] < 60) blue++;
      expect(blue).toBe(0);   // the blue box was outside the seen box
    }, { timeout: 40000 });

    it('this page, all pages with the same box or the same margins, and the pages picked in the grid', async () => {
      const pages = await openDoc([{ w: 300, h: 200 }, { w: 300, h: 200 }, { w: 600, h: 400 }], 'pages.pdf');
      const ids = pages.map((q) => q.id);
      let G = await openCrop([ids[0]]);
      expect(K().state.scope).toBe('page');
      G.setRect({ x: 20, y: 10, w: 250, h: 170 });
      await K().apply();
      expect(PT.E.state.pages.map((q) => !!q.crop)).toEqual([true, false, false]);
      PT.A.undo();
      G = await openCrop([ids[0]]);
      K().state.scope = 'all'; K().state.other = 'box';
      G.setRect({ x: 20, y: 10, w: 250, h: 170 });
      await K().apply();
      PT.E.state.pages.forEach((q) => nearBox(q.crop, { x: 20, y: 10, w: 250, h: 170 }, 0.01));
      PT.A.undo();
      expect(PT.E.state.pages.every((q) => !q.crop)).toBe(true);   // one undo step for every page
      G = await openCrop([ids[0]]);
      K().state.scope = 'all'; K().state.other = 'margins';
      G.setRect({ x: 20, y: 10, w: 250, h: 170 });   // margins 10 / 30 / 20 / 20
      await K().apply();
      nearBox(PT.E.state.pages[2].crop, { x: 20, y: 10, w: 550, h: 370 }, 0.01);
      PT.A.undo();
      // the grid's picked pages: the toolbar's Crop opens with them
      PT.A.showGrid();
      PT.SP.organizer.setSelection([ids[1], ids[2]], ids[1]);
      PT.win.document.querySelector('#ctxGrid [data-act="crop"]').click();
      G = await waitFor(() => K().isOpen() && K().stage);
      expect([K().state.scope, PT.SP.editor.pid]).toEqual(['selected', ids[1]]);
      expect(PT.win.document.querySelectorAll('#props .seg-b').length >= 5).toBe(true);   // mm in pt, this / all / selected
      G.setRect({ x: 0, y: 0, w: 150, h: 100 });
      await K().apply();
      expect(PT.E.state.pages.map((q) => !!q.crop)).toEqual([false, true, true]);
      expect(PT.A.tool).toBe('organize');   // back where Crop was opened from
      expect(PT.A.mode).toBe('grid');
      // the thumbnails are the cropped shape
      await sleep(200);
      const sheet = PT.win.document.querySelector('#grid .thumb[data-id="' + ids[1] + '"] .sheet');
      near(sheet.offsetWidth / sheet.offsetHeight, 1.5, 0.05);
    }, { timeout: 60000 });

    it('Trim white margins finds the content and keeps a little white', async () => {
      const pages = await openDoc([{ rects: [[100, 60, 100, 80, [0, 0, 0]]] }, { rects: [[20, 20, 40, 40, [0, 0, 0]]] }], 'auto.pdf');
      const b = await PT.A.autoCropBox(pages[0], 0);
      nearBox(b, { x: 100, y: 60, w: 100, h: 80 }, 2);
      const G = await openCrop([pages[0].id]);
      await K().autoBox();
      nearBox(G.rect(), { x: 94, y: 54, w: 112, h: 92 }, 2);
      K().cancel();
      expect(await PT.A.autoCrop(null, 6)).toBe(2);   // every page its own box, one step
      nearBox(PT.E.state.pages[1].crop, { x: 14, y: 134, w: 52, h: 52 }, 2);
      expect(await PT.A.autoCropBox(PT.E.blankPage(200, 200))).toBe(null);
    }, { timeout: 40000 });

    it('text, Find, the text layer and annotations survive the crop, in place on the paper', async () => {
      const pages = await openDoc([{ text: [['Keep me', 60, 120], ['Cut away', 200, 20]] }], 'keep.pdf');
      const id = pages[0].id;
      PT.E.commit('add', (st) => { st.pages[0].annots.push({ id: 'a1', type: 'rect', cx: 100, cy: 50, w: 40, h: 20, rot: 0, color: '#ff0000', fill: '#ff0000', width: 0, opacity: 1 }); });
      PT.A.openPage(id);
      const G = await openCrop([id]);
      expect(PT.win.document.querySelectorAll('.crop-annots rect, .crop-annots path, .crop-annots g').length > 0).toBe(true);
      G.setRect({ x: 40, y: 20, w: 140, h: 110 });   // Keep me and the annotation in, Cut away out
      await K().apply();
      const a = PT.E.state.pages[0].annots[0];
      expect([a.cx, a.cy]).toEqual([60, 30]);   // the same spot on the paper, from the new corner
      const found = await PT.win.SlopPdfFind.search('Keep me', {});
      expect(found.length).toBe(1);
      near(found[0].boxes[0].x, 20, 4);   // from the crop's corner: 60 - 40
      expect(found[0].boxes[0].y > 35 && found[0].boxes[0].y < 62).toBe(true, 'y ' + found[0].boxes[0].y);
      expect((await PT.win.SlopPdfFind.search('Cut away', {})).length).toBe(0);
      // the text layer is laid out on the cropped page
      const slot = PT.SP.editor._.slots.get(id);
      const spanX = () => {
        const span = [...slot.el.querySelectorAll('.pv-textlayer span')].find((s) => /Keep/.test(s.textContent));
        return span ? (span.getBoundingClientRect().left - slot.el.getBoundingClientRect().left) / PT.SP.editor.zoom : null;
      };
      await waitFor(() => { const x = spanX(); return x != null && Math.abs(x - 20) < 3; }, { timeout: 15000 });
      const bytes = await PT.E.build({});
      const r = await PT.read(bytes);
      expect(r.pages[0].text).toContain('Keep me');
      await r.doc.destroy();
      const c = await PT.render(bytes, 0, 1);
      expect([c.width, c.height]).toEqual([140, 110]);
      expect(PT.isRed(PT.px(c, 60, 30))).toBe(true);   // the annotation, where it was
    }, { timeout: 60000 });

    it('the commands, the page toolbar and ?tool=crop open Crop', async () => {
      const C = PT.win.SlopCmd;
      for (const id of ['pages.crop', 'pages.autoCrop', 'pages.cropReset', 'panel.crop']) expect(!!C.get(id)).toBe(true);
      PT.A.openPage(PT.E.state.pages[0].id);
      const btn = PT.win.document.querySelector('#ctxPage [data-act="crop"]');
      btn.focus(); btn.click();
      await waitFor(() => K().isOpen(), { timeout: 5000 });
      expect(PT.A.tool).toBe('crop');
      // the focus left the toolbar button, so Enter crops (and does not press that button again)
      expect(PT.win.document.activeElement === btn).toBe(false);
      K().stage.setRect({ x: 5, y: 5, w: 100, h: 100 });
      key('Enter');
      await waitFor(() => !K().isOpen(), { timeout: 5000 });
      nearBox(PT.E.state.pages[0].crop, { x: 5, y: 5, w: 100, h: 100 }, 0.01);
      await PT.boot('?tool=crop');
      expect(PT.A.tool).toBe('crop');
      expect(PT.win.document.querySelector('.rail-b[data-tool="crop"]').getAttribute('aria-selected')).toBe('true');
    }, { timeout: 40000 });
  });
})();
