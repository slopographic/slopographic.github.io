# Slop Compress (compress/)

An image compressor in the TinyPNG / Squoosh style, in the browser. Drop many pictures; each is compressed at once with
the settings, and again whenever a setting changes (the picture on show first). Nothing is uploaded; once the page has
loaded it works offline (the service worker precaches the page, its scripts and the PNG worker).

## What it does

- **Formats.** Auto (each picture keeps its type; HEIC, TIFF and other photos become JPEG, GIF and BMP become PNG),
  JPEG, WebP, PNG, AVIF. A type this browser cannot write is greyed out with the reason, and a picture asked for in one
  falls back (WebP → PNG or JPEG, AVIF → WebP) with a note.
- **Quality or file size.** A quality (1–100) for JPEG, WebP and AVIF; or a largest file size per picture: the best
  quality that fits (binary search, 5 to 95), and smaller in pixels (0.85 a step) when even the lowest does not fit.
  For PNG the search is on the number of colours (2–256).
- **PNG.** Fewer colours (lossy, like TinyPNG): median cut on the colour histogram, k-means, Floyd–Steinberg dithering
  at the chosen strength, colours compared premultiplied so see-through edges hold, written as a palette PNG with
  tRNS. Lossless: the same pixels in the smallest colour type (palette at 1–8 bits, grey, grey + alpha, RGB, RGBA), a
  filter chosen per row, the platform's zlib (CompressionStream). A picture with no more colours than asked is written
  losslessly.
- **Resize on the way.** Off, long edge, width or percent; never bigger. Shrinking halves in steps, then one smooth draw.
- **Metadata.** Remove all (the canvas keeps none), Keep without the location, Keep all: the original's EXIF (read with
  SlopClean's parsers, clean/js/core) is rewritten (no thumbnail, upright, the new pixel size, GPS only when kept) and
  written into the JPEG (APP1), PNG (eXIf) or WebP (EXIF chunk; a simple WebP becomes VP8X). AVIF keeps none. The colour
  profile is not copied: canvas pixels are sRGB.
- **Keep the original when it is already smaller** (same type and size): the original is kept, cleaned the same way.
- **Before and after.** A slider (the original under, the result on top cut at the divider), drawn at the original's
  size so a resized result shows its loss; Fit, 100 %, 200 %, Ctrl + wheel and double-click zoom; a zoomed picture is
  moved by dragging away from the divider. Keys on the divider: arrows (Shift: 10), Home, End; in the view + − 0 1 2
  zoom and [ ] go to the previous and next picture.
- **Out.** Download one (its own name, the new extension), Download each, Download all (ZIP, stored), Save to Slop
  Drive… (a folder, starting in Slop Compress's own), Open in… (SlopOuttake).
- **Undo.** Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y for settings (a run of one slider is one step), removing pictures and
  clearing the list. Each picture keeps its last three results by settings signature, so undo shows its result at once.

## AVIF without a canvas encoder

No browser's canvas writes AVIF today, so where WebCodecs has an AV1 encoder (Chrome, Edge) the picture is turned
into I420 here (BT.601, full range), one key frame is encoded (quantizer = (100 − quality) × 0.63), and core/avif.js
writes the AVIF boxes: ftyp, meta (hdlr, pitm, iloc, iinf, iref, iprp with ispe, av1C from the sequence header, pixi,
colr nclx 1/13/6 full) and mdat. A see-through picture adds its alpha as a second AV1 frame, an auxiliary item (auxC,
auxl). Nothing is assumed: on first use a 33 × 17 picture with see-through corners is encoded and decoded again, and
AVIF (or its alpha) is offered only when it comes back right; without alpha the picture is flattened on the background
colour, with a note. Odd sizes are padded to even planes with the visible size kept.

## Files (all ≤ 300 lines)

| File | What |
|---|---|
| `index.html` | Markup and the load order. Shared: slopui, apps, hub, intake, drop, samples, ctxmenu, frame, SlopClean's core, commands, shell. |
| `css/compress.css`, `css/view.css` | Tokens (`--sl-*`), the list and the panel's controls; the welcome, the stage and the slider. |
| `js/core/png.js` | PNG writer: colour-type reduction, filters, palettes, eXIf, chunks. Pure. |
| `js/core/quant.js` | Histogram, median cut, k-means, remap with dithering. Pure. |
| `js/core/settings.js` | Settings, the output type, the signature of a result, output names. Pure. |
| `js/core/size.js` | Resize sizes, file sizes in words, the saving, the file-size search. Pure. |
| `js/core/meta.js` | EXIF out of JPEG/WebP/PNG, rewritten, into JPEG/PNG/WebP; the cleaned original. Pure (needs clean/js/core). |
| `js/core/avif.js` | OBUs, the AV1 sequence header, av1C, the AVIF boxes. Pure. |
| `js/engine/worker.js` | The PNG worker (quantise + write, or fit a file size); in the page it sets `SlopCompress.work` as the fallback. |
| `js/engine/codecs.js` | What the browser writes (probed), canvas encoders, the worker client. |
| `js/engine/av1.js` | AVIF with WebCodecs' AV1 encoder, and its round-trip probe. |
| `js/engine/decode.js` | Type sniffing, decoding (HEIC through shared/heic, as File convert), drawing at size, thumbnails. |
| `js/engine/run.js` | One picture with the settings: type, size, quality or file size, metadata, the original kept. |
| `js/app/*.js` | util, items, queue, history, output (intake and outputs), sample, slider, view, list, panel, foot, main, commands, ai-commands. |

## Keys and commands

Ctrl+O add, Ctrl+Shift+O from Slop Drive, Ctrl+Enter compress, Esc cancel, Ctrl+S download all, Ctrl+Shift+S save to
Slop Drive, Ctrl+Z / Ctrl+Shift+Z undo and redo; the palette also has the formats, the modes, next and previous, the
zoom. Assistant (`js/app/ai-commands.js`, loaded by `SlopCmd.prepare()`): `new_batch`, `add_pictures`,
`set_compression`, `compress_all`, `save_results`, with `state` and a settings checkpoint.

## Address

`?format=png|jpeg|webp|avif|auto`, `?png=lossy|lossless`, `?quality=N`, `?kb=N` (file size), `?resize=long|width|scale`
with `?size=N`, `?meta=strip|nogps|keep`: the task pages (shared/seo/tasks/compress.mjs) link with them.

## Tests

- Node: `tests/node/compress-png.test.mjs` (every pixel read back by an independent reader), `compress-core.test.mjs`,
  `compress-meta.test.mjs`, `compress-avif.test.mjs`.
- Browser: `tests/compress/compress.test.html` (the sample, lossy and lossless PNG, undo, a file size, resize, WebP and
  AVIF decoded again, JPEG fill, ZIP and each, the slider and zoom, remove and undo, metadata, the original kept,
  plain errors, the assistant, 390 px), `tests/i18n/compress-sv.test.html`, the contrast sweep `tests/a11y/sweep-61.test.html`.

## Limits

- JPEG and WebP are the browser's own encoders (as File convert's): no MozJPEG trellis or progressive JPEG.
- PNG deflate is the platform's (zlib level 6); no Zopfli.
- Animated GIF, APNG and animated WebP: the first frame only.
- HEIC and AVIF originals: their metadata is not copied (a note says so).
- The other 15 languages read English until their tables are translated.
