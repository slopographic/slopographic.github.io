// Pages (page.js) as a PDF with real text and shapes: the bundled fonts are embedded as subsets, a character a family
// lacks is set in Arimo or in the Noto font for its script (downloaded once, when the person agrees), right-to-left text
// runs the right way, and a print shop's bleed and crop marks can be added. Classic script (browser), after fonts.js.
// Text is pdf-text.js, loaded with the PDF library when the first PDF is made.
// window.SlopPagePdf:
//   prepare(pages, { lang }) -> Promise<boolean>
//       the language fonts the pages need, asked for once and then used for measuring and on screen too. True when they
//       change the measure of a text: lay the pages out again before build(). Throws an error with name 'FontsNeeded'
//       and langs: [words] when the person says no or the download fails (why: what went wrong, when that is known);
//       then there is no PDF to make
//   build(pages, { bleed = 0, marks = false, title, lang, onProgress }) -> Promise<{ bytes, missing, sheet }>
//       lang: the document's language; with its other text it says whether Chinese characters are Japanese, Korean …
//       missing: characters no font on this computer can draw       sheet: { w, h } the paper in mm, with bleed and marks
//   Besides the shapes of page.js, a text or an image may carry turn { deg, x, y } (clockwise about a point) and alpha.
(function () {
  'use strict';
  if (window.SlopPagePdf) return;
  const SELF = (document.currentScript && document.currentScript.src) || location.href;
  const at = (p) => new URL(p, SELF).href;
  const PT = 72 / 25.4, MARK = 6;
  const loaded = new Map();
  function script(global, path) {
    if (window[global]) return Promise.resolve();
    if (!loaded.has(path)) {
      loaded.set(path, new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = at(path);
        s.onload = () => res();
        s.onerror = () => { loaded.delete(path); s.remove(); rej(new Error('Could not load ' + path)); };
        document.head.append(s);
      }));
    }
    return loaded.get(path);
  }
  // in this order where one needs another: fontkit shapes Hindi, Bengali, Tamil and their like with the regenerator runtime,
  // and bidi.js takes the script tables as it loads
  const libs = () => Promise.all([script('PDFLib', '../../vendor/pdf-lib/pdf-lib.min.js'), script('SlopPdfRuns', '../fonts/pdf-runs.js'), script('SlopPagePdfText', 'pdf-text.js'),
    script('regeneratorRuntime', '../../vendor/regenerator-runtime/runtime.js').then(() => script('fontkit', '../../vendor/fontkit/fontkit.min.js')),
    script('SlopScripts', '../fonts/scripts.js').then(() => script('SlopBidi', '../fonts/bidi.js')).then(() => script('SlopFontJIT', '../fonts/jit.js'))]);

  const rgb01 = (hex) => { const m = /^#([0-9a-f]{6})$/i.exec(hex || ''); const n = m ? parseInt(m[1], 16) : 0x111111; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  async function greyBytes(url) {
    const im = new Image();
    im.src = url;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) { const v = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = v; }
    g.putImageData(d, 0, 0);
    return (await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92))).arrayBuffer();
  }
  function pictures(doc) {
    const made = new Map();
    return (op) => {
      const key = op.ref.url + (op.grey ? '|g' : '');
      if (!made.has(key)) {
        made.set(key, (async () => {
          const data = new Uint8Array(op.grey ? await greyBytes(op.ref.url) : await (await fetch(op.ref.url)).arrayBuffer());
          return data[0] === 0x89 && data[1] === 0x50 ? doc.embedPng(data) : doc.embedJpg(data);
        })().catch(() => null));
      }
      return made.get(key);
    };
  }

  function cropMarks(PL, page, box, bleed) {
    const { x, y, w, h } = box, gap = bleed * PT + 1, len = (MARK - 1) * PT;
    const line = (x1, y1, x2, y2) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.3, color: PL.rgb(0, 0, 0) });
    for (const [cx, sx] of [[x, -1], [x + w, 1]]) for (const [cy, sy] of [[y, -1], [y + h, 1]]) {
      line(cx + sx * gap, cy, cx + sx * (gap + len), cy);
      line(cx, cy + sy * gap, cx, cy + sy * (gap + len));
    }
  }

  /** The letters neither their text's own font nor Arimo has, their packs, and whose Chinese characters they are. */
  async function needs(pages, lang) {
    await libs();
    const S = window.SlopScripts, text = await window.SlopPagePdfText.uncovered(pages), han = S.hanFor(text, lang || navigator.language);
    return { text, han, packs: S.packsFor(text, null, { han }) };
  }
  async function fetched({ text, packs }, lang) {
    if (!packs.length) return false;
    let why = '', got = false, changed = false;
    try {
      got = await window.SlopFontJIT.ready(text, null, { lang });
      if (got) changed = await window.SlopPageFonts.language(packs);
    } catch (e) { console.warn(e); got = false; why = /fetch|load|network/i.test(e && e.message) ? e.message : ''; }   // what a person can act on
    if (got) return changed;
    throw Object.assign(new Error('A font was not downloaded'), { name: 'FontsNeeded', why, langs: packs.map((id) => window.SlopScripts.PACKS[id].label) });
  }

  const prepare = async (pages, opts = {}) => fetched(await needs(pages, opts.lang), opts.lang);

  async function build(pages, opts = {}) {
    const need = await needs(pages, opts.lang);
    await fetched(need, opts.lang);
    const PL = window.PDFLib, bleed = opts.bleed || 0, outer = bleed + (opts.marks ? bleed + MARK : 0);
    const doc = await PL.PDFDocument.create({ updateMetadata: false });
    doc.registerFontkit(window.fontkit);
    if (opts.title) doc.setTitle(opts.title, { showInWindowTitleBar: true });
    const picture = pictures(doc), words = window.SlopPagePdfText.create(PL, doc, need);
    for (let n = 0; n < pages.length; n++) {
      const p = pages[n];
      const W = (p.w + 2 * outer) * PT, H = (p.h + 2 * outer) * PT;
      const page = doc.addPage([W, H]);
      const trim = { x: outer * PT, y: outer * PT, w: p.w * PT, h: p.h * PT };
      page.setTrimBox(trim.x, trim.y, trim.w, trim.h);
      page.setBleedBox(trim.x - bleed * PT, trim.y - bleed * PT, trim.w + 2 * bleed * PT, trim.h + 2 * bleed * PT);
      const place = { x: (mm) => (mm + outer) * PT, y: (mm) => H - (mm + outer) * PT };
      const color = (hex) => PL.rgb(...rgb01(hex));
      const paint = (op) => Object.assign({}, op.fill ? { color: color(op.fill) } : null, op.stroke ? { borderColor: color(op.stroke), borderLineCap: PL.LineCapStyle.Round } : null,
        op.alpha == null ? null : { opacity: op.alpha, borderOpacity: op.alpha });
      page.pushOperators(PL.pushGraphicsState(), PL.rectangle(trim.x - bleed * PT, trim.y - bleed * PT, trim.w + 2 * bleed * PT, trim.h + 2 * bleed * PT), PL.clip(), PL.endPath());
      for (const op of p.ops) {
        if (op.t === 'clip') page.pushOperators(PL.pushGraphicsState(), PL.rectangle(place.x(op.x), place.y(op.y + op.h), op.w * PT, op.h * PT), PL.clip(), PL.endPath());
        else if (op.t === 'unclip') page.pushOperators(PL.popGraphicsState());
        else if (op.t === 'rect' && !op.r) page.drawRectangle(Object.assign({ x: place.x(op.x), y: place.y(op.y + op.h), width: op.w * PT, height: op.h * PT, borderWidth: op.stroke ? (op.sw || 0.2) * PT : 0 }, paint(op)));
        else if (op.t === 'rect') {
          const r = Math.min(op.r, op.w / 2, op.h / 2);
          const d = `M${r} 0H${op.w - r}Q${op.w} 0 ${op.w} ${r}V${op.h - r}Q${op.w} ${op.h} ${op.w - r} ${op.h}H${r}Q0 ${op.h} 0 ${op.h - r}V${r}Q0 0 ${r} 0Z`;
          page.drawSvgPath(d, Object.assign({ x: place.x(op.x), y: place.y(op.y), scale: PT, borderWidth: op.stroke ? op.sw || 0.2 : 0 }, paint(op)));
        } else if (op.t === 'line') {
          page.drawLine({ start: { x: place.x(op.x1), y: place.y(op.y1) }, end: { x: place.x(op.x2), y: place.y(op.y2) }, thickness: op.sw * PT, color: color(op.stroke), dashArray: op.dash ? op.dash.map((v) => v * PT) : undefined, opacity: op.alpha == null ? undefined : op.alpha });
        } else if (op.t === 'circle') page.drawCircle(Object.assign({ x: place.x(op.cx), y: place.y(op.cy), size: op.r * PT, borderWidth: op.stroke ? (op.sw || 0.2) * PT : 0 }, paint(op)));
        else if (op.t === 'path') page.drawSvgPath(op.d, Object.assign({ x: place.x(0), y: place.y(0), scale: PT, borderWidth: op.stroke ? op.sw || 0.2 : 0 }, paint(op)));
        else if (op.t === 'image' && op.ref && op.ref.url) {
          const im = await picture(op);
          if (im && op.turn) page.pushOperators(PL.pushGraphicsState(), window.SlopPagePdfText.turned(PL, op.turn, place));
          if (im) page.drawImage(im, { x: place.x(op.x), y: place.y(op.y + op.h), width: op.w * PT, height: op.h * PT, opacity: op.alpha == null ? undefined : op.alpha });
          if (im && op.turn) page.pushOperators(PL.popGraphicsState());
        } else if (op.t === 'text') await words.draw(page, op, place);
      }
      page.pushOperators(PL.popGraphicsState());
      if (opts.marks) cropMarks(PL, page, trim, bleed);
      if (opts.onProgress) opts.onProgress((n + 1) / pages.length);
      if (n % 3 === 2) await new Promise((r) => setTimeout(r, 0));
    }
    return { bytes: await doc.save(), missing: [...words.missing], sheet: pages.length ? { w: pages[0].w + 2 * outer, h: pages[0].h + 2 * outer } : null };
  }

  window.SlopPagePdf = { prepare, build };
})();
