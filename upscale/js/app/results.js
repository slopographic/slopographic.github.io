/* Slop Upscale: what each picture in the list keeps in memory. The list holds up to 50 files, and a 4× result has 16
 * times the pixels of its source, so no file keeps a canvas: the source is its file (decoded again for each run), and
 * a finished picture is one lossless PNG blob (a browser may keep a large blob on disk; a canvas stays in memory).
 * The file on screen shows its result (the PNG, or the video) through one object URL, revoked when another file shows.
 * Download, the ZIP, Save to Slop Drive and Open in… encode the PNG to the chosen format and quality at that moment.
 * Classic script; adds SlopUpscale.results.
 *   source(file) → Promise of a canvas of the file   keep(canvas, scale) → Promise of { scale, w, h, png }
 *   encode(out, fmt, q) → Promise of a Blob           release(canvas): empties a canvas no longer needed
 *   showBefore(box, it) ; showAfter(box, it) (the before and after slider, or the two videos) ; unshow() */
(function (g) {
  'use strict';
  const U = (g.SlopUpscale = g.SlopUpscale || {}), IO = U.io, R = (U.results = {});
  const t = (k, v) => (U.t ? U.t(k, v) : k);
  let shown = '';   // the object URL of the result on screen

  /** Gives a canvas's pixels back at once (setting the size to 0 frees its backing store without waiting for GC). */
  R.release = (c) => { if (c && c.width) { c.width = 0; c.height = 0; } };

  /** The file's picture, for one run. The caller releases it when the run is over. */
  R.source = (file) => IO.decode(file);

  /** A result as the list keeps it: its size and its pixels as a PNG. The canvas is released. */
  R.keep = async function (canvas, scale) {
    try {
      const png = await IO.encode(canvas, 'png');
      return { scale, w: canvas.width, h: canvas.height, png };
    } finally { R.release(canvas); }
  };

  /** The result in a format: the PNG itself, or the PNG drawn again and encoded as JPEG or WebP at quality q. */
  R.encode = async function (out, fmt, q) {
    if (fmt === 'png') return out.png;
    const c = await IO.decode(out.png);
    try { return await IO.encode(c, fmt, q); } finally { R.release(c); }
  };

  /** The original alone: a picture, or a video with its controls. */
  R.showBefore = function (box, it) {
    box.replaceChildren(it.kind === 'image' ? Object.assign(document.createElement('img'), { src: it.url, alt: t('upscale.stage.original') }) : video(it.url, 'upscale.stage.original_video'));
  };
  /** A finished file: a picture as the before and after slider (app/slider.js), a video beside its result. */
  R.showAfter = function (box, it) {
    R.unshow();
    shown = URL.createObjectURL(it.kind === 'image' ? it.out.png : it.outBlob);
    if (it.kind === 'image') {
      const before = Object.assign(document.createElement('img'), { src: it.url, alt: t('upscale.stage.original') });
      const after = Object.assign(document.createElement('img'), { src: shown, alt: t('upscale.stage.upscaled'), className: 'up-result' });
      U.slider.show(box, before, after);
      return;
    }
    const row = document.createElement('div'); row.className = 'up-videos';
    row.append(video(it.url, 'upscale.stage.original_video'), video(shown, 'upscale.stage.upscaled_video'));
    box.replaceChildren(row);
  };
  /** Lets the result on screen go (another file shows, or the list empties). */
  R.unshow = () => { if (shown) { URL.revokeObjectURL(shown); shown = ''; } };
  function video(src, label) {
    const v = document.createElement('video');
    v.src = src; v.controls = true; v.muted = true; v.playsInline = true; v.setAttribute('aria-label', t(label));
    return v;
  }
})(typeof window !== 'undefined' ? window : globalThis);
