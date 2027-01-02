# Slop Collage (collage/)

A photo collage maker: 2 to 9 photos in a grid, a mosaic or freeform, for social sizes or print at 300 dpi, out as PNG,
JPEG or PDF. Everything runs in the page; the photos are never uploaded or stored (they are gone when the page closes;
the look, the layout and the file settings are remembered in `localStorage['slop-collage']`).

## Files

| File | What |
|---|---|
| `js/core/templates.js` | The 40 layouts: grids, mosaics (cells as `[x, y, w, h]` in 0..1) and one freeform per count; `spots()` scatters freeform photos. Pure. |
| `js/core/layout.js` | Geometry: lengths in thousandths of the page's shorter side, cells with spacing, freeform frames, a photo covering its cell (`fit`, `panBy`, `zoomAt`), `hit`, `near`. Pure. |
| `js/core/sizes.js` | Page sizes: social in pixels, print in mm at 300 dpi (upright or sideways), custom (200 to 8000 px, at most 16 million pixels, the Safari limit). Pure. |
| `js/core/doc.js` | The collage as JSON: cells hold `{ photo, zoom, cx, cy, turn, caption }` (a swap moves all of it), `extra` the photos in no cell, `spots` for freeform. Every change returns a new document. Pure. |
| `js/core/history.js` | Undo and redo of document copies; steps with one key close together join (a slider drag). Pure. |
| `js/core/draw.js` | Draws a collage on a 2D context: the preview and the file use the same code. |
| `js/photos.js` | Reads a photo once (upright; HEIC by Safari or shared/heic), keeps a 1280 px copy for the preview, a thumbnail for the strip and the file; `full(id)` reads it again at full size for the file. |
| `js/state.js` | The document, the selected cell, a waiting swap, the history; `change()` is one undo step, `live()` + `commit()` a drag. |
| `js/stage.js` | The board at the page's shape, the canvas, and one focusable cell per frame over it. |
| `js/drag.js`, `js/keys.js` | Pointer (drag to move, drag onto a cell to swap, wheel and two fingers zoom, freeform move and size) and keyboard. |
| `js/actions.js` | Every action, one undo step with its name; the cell menu (SlopCtx). |
| `js/tray.js` | The photo strip: click puts a photo in the selected cell, a drag up onto a cell, × takes it out. |
| `js/panel.js`, `js/panel-photo.js`, `js/panel-parts.js` | The right panel (SlopFrame): Layout, the selected cell, Page size, Spacing and borders, Captions, File; Download at its foot. |
| `js/io.js` | The intake spec `collage` (a batch goes in as one undo step; `data.cell` puts the first photo in that cell). |
| `js/export.js` | The file: drawn at full size one photo at a time; PNG, JPEG or PDF (pdf-lib from the `cl-pdf` template); download, Slop Drive, Open in…. |
| `js/main.js` | Boot, the toolbar, the drop zone, the cell menu, `?size=`, `?layout=` / `?n=` presets. |
| `js/commands.js`, `js/ai-commands.js` | Ctrl+K commands and shortcuts (Ctrl+Enter downloads, Ctrl+Z, Ctrl+Shift+Z); the assistant's tools with schemas. |

## Notes

- A photo always covers its cell (zoom 1 just covers); its centre `cx, cy` is a point of the photo, so a zoom or move made
  on the preview is the same in a 300 dpi file.
- Freeform frames take the photo's own shape; the photo border is the print's white edge there, with a soft shadow.
- The first photos added to an empty collage choose a layout for that many (2 to 9) of the kind shown; later photos fill
  empty cells, then wait in the strip.
- Empty cells show a + in the preview and nothing (the background) in the file; empty freeform frames are left out.

## Languages

English and Swedish (`i18n/en`, `i18n/sv`); the other languages read English until translated. The shared words the app
added: `ui.appdesc.collage` (shared/i18n/ui/<code>/shell2.js), `prompts.collage.*` (shared/ai/i18n/<code>/creative2.js),
`seo.app.collage.*`, `seo.landing.collage.*`, `seo.reg.collage.*` and `seo.task.collage.*` (shared/seo/i18n/<code>/).

## Tests

`tests/node/collage-core.test.mjs` (the pure parts), `tests/collage/collage.test.html` (the app in a frame: photos in,
layouts, drags, keys, the menu, freeform, the look, PNG, PDF and JPEG out, commands, a link preset, 390 px, Swedish),
`tests/a11y/sweep-55.test.html` (readable text in every theme).
