# shared/trace: pictures to SVG (window.SlopTrace)

The site's one image tracer: a raster picture (a logo, a scan, an icon, a drawing) becomes filled SVG paths. Black and
white traces one shape from the grey levels (or the transparency); colour finds a small palette and traces one path per
colour. Written here from the published method (Peter Selinger, "Potrace: a polygon-based tracing algorithm", 2003);
no third-party code. Pure: no DOM, no randomness, the same picture and options give the same SVG. Slop Trace (`trace/`)
is the app on top of it; SlopVector's Image Trace command is meant to be the next one (below).

## Files (load in this order; each is a classic script that is also a CommonJS module for Node)

| File | What |
|---|---|
| `bitmap.js` | `SlopTrace.bitmap`: grey levels laid on white, Otsu's threshold, one-channel resampling (bilinear up, box means down), `cut` a channel into a bitmap of 0/1 |
| `paths.js` | `SlopTrace.paths.decompose(bitmap, { turdsize, turnpolicy })`: every ink/paper boundary as a closed path of pixel corners, outlines and holes nested (an XOR inside each path found), specks no bigger than `turdsize` dropped |
| `polygon.js` | `SlopTrace.polygon.polygon(path)`: the fewest-sided polygon within half a pixel of the corners (straight runs, then a shortest-cycle search weighted by distance), each vertex moved to where its sides' fitted lines meet; a short bevel at a corner the pixels could not reach becomes the corner |
| `curve.js` | `SlopTrace.curve`: `smooth(vertices, alphamax)` corners or Bézier curves per vertex; `optimize(segments, tolerance)` joins runs of curves into single curves (same area, touching each polygon side within the tolerance) |
| `quantize.js` | `SlopTrace.quantize`: the palette (a 32 768-box histogram, median cut, k-means, near colours merged, anti-aliased edge colours dropped), the background (the colour along the picture's edge) and what of it reaches the edge, and the soft layer masks |
| `svg.js` | `SlopTrace.svg`: path data (relative, rounded without drift, short) and the SVG document |
| `trace.js` | `SlopTrace.run`, `outlines`, `normalize`, `scaleFor`, `tolerance`, `DEFAULTS`, `PRESETS`, `LIMITS` (requires the others in Node) |
| `worker.js` | `SlopTrace.worker()`: the same work in a Web Worker (this file is both the page's client and the worker) |

```html
<script src="…/shared/trace/bitmap.js"></script> <script src="…/shared/trace/paths.js"></script>
<script src="…/shared/trace/polygon.js"></script> <script src="…/shared/trace/curve.js"></script>
<script src="…/shared/trace/quantize.js"></script> <script src="…/shared/trace/svg.js"></script>
<script src="…/shared/trace/trace.js"></script>   <script src="…/shared/trace/worker.js"></script>
```

## API

```js
const r = SlopTrace.run(imageData, { mode: 'color', colors: 6 }, (p) => {/* { step: 'layer', index, count } */});
r.svg            // '<svg xmlns=… width= height= viewBox="0 0 w h">\n<path fill="#…" fill-rule="evenodd" d="…"/>…</svg>'
r.layers         // [{ fill, d, paths, nodes }] bottom first (each one SVG <path>, even-odd)
r.palette        // colour only: [{ fill, count, share, background, hidden }] in stack order
r.threshold      // black and white: the grey level used (Otsu's when none was given), null for the transparency
r.source         // 'light' | 'alpha' | 'color'
r.stats          // { paths, nodes, bytes, ms };  r.scale: the traced bitmap's size against the picture's

const tr = SlopTrace.worker();                 // off the main thread; a newer run stops the one going
tr.run(imageData, opts).then((r) => …, (e) => { if (!e.cancelled) … });
SlopTrace.outlines(bitmap, { turdsize, alphamax, tolerance, turnpolicy })   // one bitmap → [[segment]] (pixels, y down)
SlopTrace.svg.pathData(outlines, { scale, decimals })                       // → 'M…z…'
```

Options (`SlopTrace.DEFAULTS`, ranges in `LIMITS`; `normalize` brings anything into range):

| Option | Default | Meaning |
|---|---|---|
| `mode` | `'mono'` | `'mono'` (black and white) or `'color'` |
| `threshold` | `null` | 1 … 255: ink darker than this; `null`: Otsu's |
| `invert` | `false` | trace the light parts |
| `source` | `'auto'` | `'light'`, `'alpha'` (opaque = ink), or `'auto'`: the transparency when the picture has some and no threshold is set |
| `fill` | `'#000000'` | the black-and-white result's colour |
| `colors` | `6` | colour: at most this many (2 … 16); fewer when the picture has fewer |
| `background` | `'keep'` | `'remove'`: the background colour where it reaches the picture's edge is left clear; enclosed by a shape it stays, as the top layer |
| `hidden` | `[]` | colour: `'#rrggbb'` of palette colours to leave out (their pixels are clear) |
| `detail` | `5` | 1 … 10: the traced bitmap's long side (250 … 3200 px); small pictures are traced at up to 2× (3× at 9 and 10) |
| `smoothing` | `2` | 0 … 10: how far (in the picture's pixels, 0 … 4) joined curves may stray; 0 keeps every curve |
| `corners` | `1` | 0 … 1.34 (potrace's alphamax): below it a vertex is a curve, above a corner; 0 is all corners |
| `speckle` | `4` | specks and holes up to this many of the picture's pixels are dropped |
| `turnpolicy` | `'minority'` | how diagonal touches are joined: `minority`, `majority`, `black`, `white`, `left`, `right` |
| `decimals` | `2` | 0 … 3 decimals in the path data (the picture's pixels) |
| `scale` | detail's | a fixed scale for the traced bitmap instead (1/16 … 4) |

Presets (`SlopTrace.PRESETS`): `logo` (colour, up to 6), `lineart` (black and white, more speckle removal), `icon`
(black and white, sharper corners), `photo` (colour, 10, smoother). Apply one on top of the current options.

## How it works (one bitmap)

1. **Bitmap.** Black and white: the grey levels (transparent pixels count as white paper) are resampled to the traced
   size first and cut after, so anti-aliased edges keep their place within a pixel. Colour: each layer's mask is soft
   (how close a pixel's colour is to the layer's colours against the others, times its opacity), resampled, then cut at
   half. Upsampling twice halves the edge error against tracing at the picture's size; more starts rounding corners.
2. **Paths.** The boundary is walked with the ink on the left; at a corner where ink meets ink only diagonally the turn
   policy decides. After each path the bitmap is inverted inside it, so holes and islands come out as their own paths,
   and the even-odd rule fills exactly the ink. Paths enclosing no more than `turdsize` pixels are dropped.
3. **Polygon.** A run of corners is straight when it does not step in all four directions and one line passes within
   half a pixel of each (bounds tightened at each turn of the path); a side from i to j needs i − 1 … j + 1 straight.
   A shortest-cycle search through corner 0 keeps the fewest sides, then the least weight (length × RMS distance).
4. **Vertices.** Each vertex moves within its half-pixel square to the point nearest the two lines that best fit its
   sides' corners. A side under 3 px between two sides turning by 60° or more becomes the point where those meet.
5. **Curves.** Each vertex owns the piece between its sides' midpoints: a corner when its alpha (how close a curve may
   pass, × 4/3) is above `alphamax`, else a cubic with handles at 0.55 … 1 of the way to the vertex.
6. **Joining.** A run of curves that turn one way by under 179° becomes one cubic on the first and last tangents, its
   handles as far along as keeps the area; it fits when it touches each polygon side within the tolerance and cuts
   inside no old curve by more. A shortest-path search keeps the fewest pieces, then the least squared miss.
7. **Colour.** Layers stack from the background up, each covering the colours above it (no hairline gaps); a layer that
   no pixel is left for is skipped. With the background taken away its colour goes on top with only its enclosed parts.

## For SlopVector's Image Trace (next)

Load the eight files on its page (or `SlopLoad.script` them when the command first runs), take the picture's pixels
(`getImageData` of a placed image at its natural size), and call `SlopTrace.worker().run(pixels, opts)`. Each
`r.layers[i]` is one path for the document: its `d` is already in the picture's pixels, so place it with the image's
transform (scale = shown width / natural width) and fill `fill` with the even-odd rule (`st.rule = 'evenodd'` in
`slopvector/js/io/svg-import.js`). Or import `r.svg` whole through the SVG importer as a group. The options and presets
are the ones Slop Trace shows (its panel is a good model for a dialog: `trace/js/panel.js`).

## Tests

`tests/node/trace-core.test.mjs` (bitmap, paths, polygon, curves, SVG; the traces drawn back into pixels and compared
with the true shapes), `tests/node/trace-color.test.mjs` (palette, background, masks, stacking, hidden colours,
speckles), helpers in `tests/node/trace-env.mjs`. The worker and the app: `tests/trace/trace.test.html`.
