/* Slop Collage: photos in. One way only (shared/intake, spec 'collage'): the header's Open…, the strip's Add photos…, a
 * tap on an empty cell, a drop (on a cell: into that cell), a paste, Slop Drive, a photo another app sends (?drive=) and
 * the sample. Each photo is read (js/photos.js); when the batch is in, its photos go into the collage as one undo step:
 * the cell they were meant for (data.cell), then the empty cells, then the strip. iPhone HEIC photos are read by Safari,
 * elsewhere by the shared decoder (asked for before its first download). Classic script; window.CL.io. */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif', '.heic', '.heif', '.svg'];

  async function take(file) { return (await CL.photos.add(file)).id; }
  /** The batch's photos into the collage, one undo step. */
  function after(ids, batch) {
    const list = (ids || []).filter(Boolean);
    if (!list.length) return;
    const at = batch && batch.data && Number.isInteger(batch.data.cell) ? batch.data.cell : null, S = CL.state;
    S.change(t('collage.undo.add', { n: list.length }), (d) => C.doc.add(d, list, at, C.templates, S.aspect()));
    S.select(at != null ? at : -1);
    if (CL.main) CL.main.added(list.length);
  }
  function register() {
    g.SlopIntake.register({
      id: 'collage',
      accept: { types: ['image/*'], exts: EXTS, noun: 'collage.io.noun', maxBytes: 100 * 1024 * 1024 },
      driveAccept: ['image/*'],
      limit: 40,
      concurrency: 2,
      process: take,
      after,
    });
  }
  /** Sample photos: four painted scenes (shared/samples), the same as a real drop. */
  const sample = () => g.SlopSamples.photos(4, { width: 1200, height: 900 });
  CL.io = { register, take, after, sample, EXTS };
})(window);
