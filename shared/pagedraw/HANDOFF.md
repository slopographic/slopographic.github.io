# shared/pagedraw: a printed page, drawn three ways

An app lays a page out once as shapes, text and pictures in millimetres (`page.js`, `SlopPage.create`). The same list is
shown as SVG and painted to a canvas (`screen.js`) and written to a vector PDF (`pdf.js`, with bleed and crop marks), so
preview, PNG and PDF agree. Negative coordinates reach into the bleed. `style.alpha` and `page.clip()` work in all three.

- `fonts.js`: the bundled families. The same files measure, draw and embed. Title families are WOFF2 and are unpacked with
  `vendor/woff2` (fontcreator's worker) for PDFs. A character no bundled font has asks for its Noto font (SlopFontJIT).
  Once this browser has that font it also measures and draws the screen: call `adopt(pages, lang)` after laying out, and
  lay out again when it says true.
- `pdf.js` and `pdf-text.js`: call `prepare(pages, { lang })` first. It asks for the language fonts, throws `FontsNeeded`
  when there are none (then make no file), and says true when the pages must be laid out again in the new font.
- `mark.js`: a watermark spec (`shared/watermark`) as page shapes, so it sits on the trimmed page and uses the page fonts.
- `paper.js`: paper sizes.
- `art/`: vector artwork, seeded per month: `SlopArt.draw(page, style, box, { month, seed, place })`. Load `shapes.js`,
  `flora.js`, `garden.js`, `scenery.js`, `art.js`. No image files and nobody else's artwork.

A text is set the way a browser sets it, so a line is as wide in the PDF as on the screen: each character (with its marks)
in the first font that has it, own family, Arimo, language font. What no font has (emoji, ✈ ★) and what fontkit cannot
shape (Burmese, some Sinhala words) is drawn by the browser on a canvas and placed as a picture with its text behind it.

Runs set in a CFF font (the Noto CJK packs) are drawn as outlines: subsetting them with fontkit loses some glyphs (成 in
成人の日). The same subsetting is used by `shared/fonts/pdf-runs.js` callers (Slop PDF, Slop Docs); not changed here.

Script order matters in `pdf.js`: `shared/fonts/bidi.js` takes `scripts.js` as it loads.
