/* Slop PDF All pages test helpers (window.BK): fixture PDFs made with the app's pdf-lib (text, rectangles, a picture),
   opening the tool, pointer drags on its screen in view points, and the panel's controls. Used by pdf.spec-bulk.js,
   pdf.spec-bulk-erase.js and bulk-phone.test.html. */
(function () {
  'use strict';
  const { waitFor, sleep } = SlopTest;
  const BK = window.BK = {};
  BK.K = () => PT.SP.bulk;

  /** A small PNG (w×h, one colour) made on a canvas: its bytes. */
  BK.png = async function (w, h, css) {
    const c = PT.win.document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = css || '#1a7f37'; g.fillRect(0, 0, w, h);
    return PT.U.dataURLToBytes(c.toDataURL('image/png'));
  };
  /** A PDF. pages: [{ w, h, rotate, text: [[str, x, y, size]], rects: [[x, y, w, h, [r, g, b]]], images: [[x, y, w, h]] }] */
  BK.make = async function (pages) {
    const L = PT.win.PDFLib, doc = await L.PDFDocument.create(), font = await doc.embedFont(L.StandardFonts.Helvetica);
    const img = await doc.embedPng(await BK.png(8, 8));
    for (const p of pages) {
      const pg = doc.addPage(PT.win.Array.of(p.w || 300, p.h || 200));
      (p.rects || []).forEach((r) => pg.drawRectangle({ x: r[0], y: r[1], width: r[2], height: r[3], color: L.rgb(r[4][0], r[4][1], r[4][2]) }));
      (p.images || []).forEach((r) => pg.drawImage(img, { x: r[0], y: r[1], width: r[2], height: r[3] }));
      (p.text || []).forEach((tx) => pg.drawText(tx[0], { x: tx[1], y: tx[2], size: tx[3] || 14, font }));
      if (p.rotate) pg.setRotation(L.degrees(p.rotate));
    }
    doc.setCreationDate(new PT.win.Date(PT.win.Date.UTC(2023, 0, 1) + (++PT._nonce) * 1000));
    return doc.save();
  };
  BK.openDoc = async function (pages, name) {
    if (!PT.SP) await PT.boot();
    PT.reset();
    await PT.open(await BK.make(pages), name || 'bulk.pdf');
    const K = BK.K();   // every test starts from the tool's first state, whatever the one before left
    K.clear();
    Object.assign(K.state, { verb: 'erase', scope: 'all', range: '', picked: [], skipFirst: false, skipEmpty: false, fill: 'auto', text: null });
    return PT.E.state.pages;
  };
  /** Opens All pages (o: A.openBulk's options) and waits for its screen. */
  BK.open = async function (o) {
    PT.A.openBulk(o || {});
    await waitFor(() => BK.K().isOpen() && BK.K().stage.page() && BK.K().stage.page().id === PT.SP.editor.pid && PT.win.document.querySelector('#props .bulk-tiles'), { timeout: 15000 });
    await sleep(50);
    return BK.K();
  };
  /** A pointer event on the screen at view point (x, y) of the page shown. */
  BK.ptr = function (type, x, y, o = {}) {
    const d = PT.win.document, sheet = d.querySelector('.bulk-sheet'), b = sheet.getBoundingClientRect(), s = b.width / BK.K().stage.size().w;
    const cx = b.left + x * s, cy = b.top + y * s;
    // the press goes to what is under it (or o.target); the rest to the screen, as pointer capture sends them
    const target = type === 'pointerdown' ? o.target || d.elementFromPoint(cx, cy) : d.querySelector('.bulk-stage');
    target.dispatchEvent(new PT.win.PointerEvent(type, { clientX: cx, clientY: cy, pointerId: 7, pointerType: o.touch ? 'touch' : 'mouse', isPrimary: true, button: 0, buttons: 1, bubbles: true, cancelable: true }));
  };
  BK.drag = function (x0, y0, x1, y1, o) { BK.ptr('pointerdown', x0, y0, o); BK.ptr('pointermove', (x0 + x1) / 2, (y0 + y1) / 2, o); BK.ptr('pointermove', x1, y1, o); BK.ptr('pointerup', x1, y1, o); };
  BK.key = (k, o = {}) => (o.on || PT.win.document.querySelector('.bulk-stage')).dispatchEvent(new PT.win.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
  /** The areas of page index i (view points). */
  BK.rects = (i) => BK.K().rectsOf(PT.E.state.pages[i]);
  BK.verb = (v) => PT.win.document.querySelector('#props .bulk-tile[data-verb="' + v + '"]').click();
  BK.scope = (v) => [...PT.win.document.querySelectorAll('#props .seg-b')].find((b) => b.textContent === v).click();
  BK.apply = async function () {
    const n = await BK.K().apply();
    await sleep(30);
    return n;
  };
  /** The annotations of type `type` on each page. */
  BK.count = (type) => PT.E.state.pages.map((p) => p.annots.filter((a) => a.type === type).length);
  const near = (a, b, eps) => Math.abs(a - b) <= eps;
  BK.nearBox = (a, b, eps = 0.6) => ['x', 'y', 'w', 'h'].every((k) => near(a[k], b[k], eps));
  /** The view rect of an annotation on page index i. */
  BK.viewRect = function (a, i) {
    const p = PT.E.state.pages[i], g = PT.E.geom(p);
    return PT.E.annotViewRect(a, PT.E.rotation(p), g.W, g.H);
  };
})();
