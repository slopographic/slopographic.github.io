// Text in a page's PDF (pdf.js): which font sets each character, and how it is drawn. The fonts are taken in the order the
// browser takes them for the preview (the text's own, Arimo, then the Noto font of the script), so a line is as wide on
// paper as on the screen. An emoji or a sign none of them has is drawn by the browser on a small canvas and placed as a
// picture that still reads as its character, and so is a word the font library cannot shape. Classic script, loaded by pdf.js; also module.exports (the pure parts).
// window.SlopPagePdfText:
//   clusters(text) -> [string]     what is seen as one character: a letter with its marks, a family of emoji
//   isPicture(cluster)             an emoji, which the browser takes from its emoji font whatever the text is set in
//   uncovered(pages) -> Promise<string>      the letters that need a Noto font
//   create(PL, doc, { han }) -> { draw(page, op, place) -> Promise, missing: Set }     han: 'jp' 'kr' 'sc' 'tc'
//       op.turn { deg, x, y } turns the text clockwise about a point; op.alpha makes it see-through
//   turned(PL, turn, place) -> the operator that does so
//       missing: characters not even the browser can draw (they come out as its empty box, as on the screen)
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopPagePdfText = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const PT = 72 / 25.4;
  const CLUSTER = /(?:\p{Regional_Indicator}{2}|[^])(?:\p{M}|\p{Emoji_Modifier}|[\u{e0020}-\u{e007f}]|\u200d\p{Extended_Pictographic}|[\u200c\u200d])*/gu;
  const EMOJI = /\ufe0f|\u20e3|\p{Emoji_Presentation}|\p{Regional_Indicator}|\p{Extended_Pictographic}\u200d/u;
  // characters that say something about their neighbours and are never seen: joiners, direction and variation marks
  const HIDDEN = /[\u00ad\u061c\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff\u{e0000}-\u{e0fff}]/u;
  const JOINER = /[\u200c\u200d]/;
  const clusters = (text) => String(text || '').normalize('NFC').match(CLUSTER) || [];
  const isPicture = (cluster) => EMOJI.test(cluster);
  const seen = (cluster) => Array.from(cluster).filter((ch) => !HIDDEN.test(ch));
  const rgb01 = (hex) => { const m = /^#([0-9a-f]{6})$/i.exec(hex || ''), n = m ? parseInt(m[1], 16) : 0x111111; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  /* A font file is read for its glyphs once for all documents; it goes into a document only when a run is set in it. */
  const kits = new Map();
  function parsed(key, load) {
    if (!kits.has(key)) {
      kits.set(key, Promise.resolve().then(load).then((list) => list.filter(Boolean).map((data) => ({ data, kit: root.SlopPdfRuns.mend(root.fontkit.create(new Uint8Array(data))) })))
        .catch(() => []).then((list) => { if (!list.length) kits.delete(key); return list; }));
    }
    return kits.get(key);
  }
  const family = (id, bold, italic) => parsed(`${id}|${!!bold}|${!!italic}`, () => root.SlopPageFonts.bytes(id, bold, italic));
  const noto = (pack, bold) => parsed(`noto:${pack}|${!!bold}`, async () => [await root.SlopFontJIT.bytes(pack, { bold })]);
  const has = (face, ch) => !!face && face.kit.hasGlyphForCodePoint(ch.codePointAt(0));
  /** The faces the page brings along for a text, by key, in the order they are tried. */
  async function bundled(op) {
    const [own, sans] = await Promise.all([family(root.SlopPageFonts.used(op.font, op.s), op.bold, op.italic), family('sans', op.bold, op.italic)]);
    return new Map([...own.map((f, i) => ['own' + i, f]), ['sans', sans[0]]]);
  }

  async function uncovered(pages) {
    const rest = new Set();
    for (const op of pages.flatMap((p) => p.ops.filter((o) => o.t === 'text'))) {
      const faces = [...(await bundled(op)).values()];
      for (const c of clusters(op.s)) if (!isPicture(c)) for (const ch of seen(c)) if (!faces.some((f) => has(f, ch)) && root.SlopScripts.packOf(ch.codePointAt(0))) rest.add(ch);
    }
    return [...rest].join('');
  }

  /* Characters drawn by the browser: one picture for each look, kept sharp at the size it is printed. */
  const SIZES = [128, 256, 512, 1024];
  function paint(cluster, op, px) {
    const canvas = document.createElement('canvas'), font = `${op.italic ? 'italic ' : ''}${op.bold ? 700 : 400} ${px}px ${root.SlopPageFonts.css(op.font, op.s)}`;
    let g = canvas.getContext('2d');
    g.font = font;
    const m = g.measureText(cluster), pad = Math.ceil(px / 16);
    const left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)) + pad, up = Math.ceil(Math.max(0, m.actualBoundingBoxAscent)) + pad;
    canvas.width = left + Math.ceil(Math.max(1, m.actualBoundingBoxRight)) + pad;
    canvas.height = up + Math.ceil(Math.max(0, m.actualBoundingBoxDescent)) + pad;
    g = canvas.getContext('2d');
    g.font = font;
    g.fillStyle = op.fill;
    g.fillText(cluster, left, up);
    return { canvas, url: canvas.toDataURL('image/png'), advance: m.width / px, left: left / px, up: up / px, w: canvas.width / px, h: canvas.height / px };
  }

  function create(PL, doc, opts = {}) {
    const missing = new Set(), embedded = new Map(), pictures = new Map();
    const embed = (face) => { if (!embedded.has(face)) embedded.set(face, root.SlopPdfRuns.embed(doc, face.data)); return embedded.get(face); };

    async function picture(cluster, op) {
      const px = SIZES.find((n) => n >= (op.size / 25.4) * 450) || SIZES[SIZES.length - 1], key = [cluster, op.font, op.bold, op.italic, op.fill, px].join('|');
      if (!pictures.has(key)) {
        const made = paint(cluster, op, px);
        // the same box as a character that cannot exist: the browser has no font for this one either
        if (Array.from(cluster).length === 1 && made.url === paint('\u{10fffd}', op, px).url) missing.add(cluster);
        pictures.set(key, doc.embedPng(made.url).then((image) => Object.assign(made, { image, canvas: null, url: '' })));
      }
      return pictures.get(key);
    }

    /** The text as characters, each with the key of what sets it. A whole cluster takes the first face that has all of it. */
    async function plan(op) {
      const byKey = await bundled(op), chars = [], keys = [], signs = [];
      const face = async (ch) => {
        for (const [k, f] of byKey) if (has(f, ch)) return k;
        const pack = root.SlopScripts.packOf(ch.codePointAt(0), { han: opts.han });
        if (pack && !byKey.has(pack)) byKey.set(pack, (await noto(pack, op.bold))[0]);
        return pack && has(byKey.get(pack), ch) ? pack : null;
      };
      for (const c of clusters(op.s)) {
        const shown = seen(c);
        if (!shown.length) continue;
        const whole = [...byKey].find(([, f]) => shown.every((ch) => has(f, ch)));
        const mine = [];
        if (!isPicture(c)) for (const ch of shown) mine.push(whole ? whole[0] : await face(ch));
        if (!mine.length || mine.includes(null)) { chars.push(String.fromCodePoint(0xf0000 + signs.length)); keys.push('sign'); signs.push(c); continue; }
        let i = -1;
        for (const ch of c) {
          if (!HIDDEN.test(ch)) { chars.push(ch); keys.push(mine[++i]); }
          // a joiner shapes the letters of a language font (Persian, Hindi); in the others it has nothing to do
          else if (JOINER.test(ch) && /^noto/.test(mine[i]) && has(byKey.get(mine[i]), ch)) { chars.push(ch); keys.push(mine[i]); }
        }
      }
      return { chars, keys, signs, byKey };
    }

    /** A run of a CFF font (the Chinese, Japanese and Korean packs) drawn as its outlines. Their subsets come out broken for
     * some characters (the font library drops subroutines a glyph needs: 成 vanished from 成人の日), so the shapes are taken
     * from the whole font instead. Sharp at any size; not selectable as text. */
    function outline(page, face, text, x, y, size, look) {
      const run = face.kit.layout(text), k = size / face.kit.unitsPerEm;
      let pen = x;
      run.glyphs.forEach((glyph, i) => {
        const at = run.positions[i], d = glyph.path.scale(1, -1).toSVG();
        if (d) page.drawSvgPath(d, { x: pen + at.xOffset * k, y: y + at.yOffset * k, scale: k, color: PL.rgb(...look.color), opacity: look.opacity, borderWidth: 0 });
        pen += at.xAdvance * k;
      });
    }
    function place1(page, pic, text, x, y, size, look) {
      page.pushOperators(PL.PDFOperator.of(PL.PDFOperatorNames.BeginMarkedContentSequence, [PL.PDFName.of('Span'), doc.context.obj({ ActualText: PL.PDFHexString.fromText(text) })]));
      page.drawImage(pic.image, { x: x - pic.left * size, y: y + (pic.up - pic.h) * size, width: pic.w * size, height: pic.h * size, opacity: look.opacity });
      page.pushOperators(PL.endMarkedContent());
    }

    async function draw(page, op, place) {
      const { chars, keys, signs, byKey } = await plan(op), size = op.size * PT, set = [];
      if (!chars.length) return;
      const look = { color: rgb01(op.fill), opacity: op.alpha == null ? undefined : op.alpha };
      let n = 0;
      // asked once for each character, in order (bidi.js): the key goes by place, as a mark may take another font than usual
      for (const r of root.SlopBidi.segments(chars.join(''), { fontOf: () => keys[n++] })) {
        if (r.font === 'sign') {
          const pics = [];
          for (const ch of r.text) { const c = signs[ch.codePointAt(0) - 0xf0000]; pics.push([await picture(c, op), c]); }
          for (const [pic, text] of r.rtl ? pics.reverse() : pics) set.push({ pic, text, width: pic.advance * size });
        } else {
          const face = byKey.get(r.font);
          let wide = null;
          // fontkit cannot shape every word: some Sinhala vowels stop it, and Burmese ones stay on the wrong side of their
          // letter. The browser can, and draws such a run
          if (r.font !== 'noto-myanmar') try { wide = face.kit.layout(r.text).advanceWidth; } catch (e) { wide = null; }
          if (wide !== null) set.push({ face, r, width: (wide / face.kit.unitsPerEm) * size });
          else { const pic = await picture(r.text, op); set.push({ pic, text: r.text, width: pic.advance * size }); }
        }
      }
      const total = set.reduce((sum, s) => sum + s.width, 0), y = place.y(op.y);
      let x = place.x(op.x) - (op.align === 'center' ? total / 2 : op.align === 'right' ? total : 0);
      if (op.turn) page.pushOperators(PL.pushGraphicsState(), turned(PL, op.turn, place));
      for (const { pic, text, face, r, width } of set) {
        if (pic) place1(page, pic, text, x, y, size, look);
        else if (face.kit['CFF '] && !r.rtl) outline(page, face, r.text, x, y, size, look);
        else root.SlopPdfRuns.drawRun(PL, page, await embed(face), { text: r.text, x, y, size, rtl: r.rtl, shaped: true, mirror: true }, look);
        x += width;
      }
      if (op.turn) page.pushOperators(PL.popGraphicsState());
    }
    return { draw, missing };
  }

  /** The operator that turns what follows clockwise about a point of the page. */
  function turned(PL, turn, place) {
    const a = (-turn.deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), x = place.x(turn.x), y = place.y(turn.y);
    return PL.concatTransformationMatrix(c, s, -s, c, x - x * c + y * s, y - x * s - y * c);
  }

  return { clusters, isPicture, uncovered, create, turned };
});
