/* Slop Calendar Maker: the design being made, its pictures and its watermark, with undo and redo over all three
 * (shared/ui/undo.js) and an autosave in this browser (keep.js). Everything else reads CalApp.design and listens with
 * CalApp.on; changes go through CalApp.set. Classic script. window.CalApp (extended by the other app/*.js):
 *   design, watermark { on, spec }, photos [ { blob, url, image, at?: { x, y } } | undefined ] (one slot per month of the
 *     calendar; at, 0 to 1: which part shows when the picture is cut to its frame)
 *   set(patch, { undo = true }) -> design      undo() / redo() -> bool      canUndo() / canRedo()      reset()
 *   on(fn(what)) -> off      what: 'design' | 'photos' | 'watermark'          restore() -> Promise
 *   setPhoto(index, blob | null, { at }) -> Promise    addPhotos(blobs) -> Promise<number>    setPhotoAt(index, at)
 *   together(async fn): its changes are one step of undo
 *   movePhoto(from, to)    setWatermark(patch)    take(kept, photos): another tab's calendar, as one step of undo */
(function (g) {
  'use strict';
  const D = g.CalDesign, MAX_PHOTOS = 24;
  const listeners = new Set();
  const app = (g.CalApp = { design: D.defaults(), watermark: { on: false, spec: null }, photos: [] });
  const emit = (what) => { for (const fn of [...listeners]) fn(what); };
  const keep = (what) => { if (app.keep) app.keep.touch(what); };
  const changed = (what) => { keep(what); emit(what); };

  const history = g.SlopUndo.history({ limit: 100, coalesce: 900,
    snapshot: () => ({ design: app.design, photos: app.photos.slice(), watermark: app.watermark }),
    restore: (s) => {
      const was = { design: app.design, photos: app.photos, watermark: app.watermark };
      Object.assign(app, { design: s.design, photos: s.photos.slice(), watermark: s.watermark });
      if (was.design !== s.design) changed('design');
      if (was.photos.length !== s.photos.length || was.photos.some((p, i) => p !== s.photos[i]) || s.photos.some((p, i) => p !== was.photos[i])) changed('photos');
      if (was.watermark !== s.watermark) { changed('watermark'); if (app.watermarkUI) app.watermarkUI.refresh(); }
    } });
  let group = 0;   // 1: the next step is the one a group of changes makes; 2: it is made
  const step = (key) => { if (group === 2) return; history.push('', key); if (group) group = 2; };
  /** Several changes as one step of undo: a whole design opened from a file. */
  app.together = async (work) => { group = 1; try { return await work(); } finally { group = 0; } };

  app.on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  app.onHistory = (fn) => history.on(fn);
  app.canUndo = () => history.canUndo();
  app.canRedo = () => history.canRedo();
  app.undo = () => !!history.undo();
  app.redo = () => !!history.redo();
  app.set = (patch, opts = {}) => {
    const next = D.normalize(Object.assign({}, app.design, patch));
    if (JSON.stringify(next) === JSON.stringify(app.design)) return app.design;
    if (opts.undo !== false) step();
    app.design = next;
    changed('design');
    return next;
  };

  const isHeic = (blob) => /image\/hei[cf]/.test(blob.type || '') || /\.(heic|heif)$/i.test(blob.name || '');
  /** An iPhone photo this browser cannot read, through the site's HEIC decoder (asks before its first download). */
  async function fromHeic(blob) {
    if (!g.SlopHeicEngine) {
      await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '../shared/heic/engine.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the HEIC decoder')); document.head.append(s); });
    }
    const r = await g.SlopHeicEngine.decode(new Uint8Array(await blob.arrayBuffer()), { ask: true });
    const c = document.createElement('canvas');
    c.width = r.width; c.height = r.height;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
  }
  /** A picture is decoded once; one that cannot be is refused (null). Its URL stays valid, for undo. */
  async function read(blob) {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.src = url;
    try { await image.decode(); } catch (e) { URL.revokeObjectURL(url); return null; }
    return { blob, url, image };
  }
  async function prepare(blob) {
    const made = await read(blob);
    if (made || !isHeic(blob)) return made;
    try { return await read(await fromHeic(blob)); } catch (e) { console.warn(e); return null; }
  }
  const spot = (at) => (at && Number.isFinite(at.x) && Number.isFinite(at.y) ? { x: Math.min(1, Math.max(0, at.x)), y: Math.min(1, Math.max(0, at.y)) } : null);
  const placed = (photo, at) => { const ok = spot(at); return ok ? Object.assign({}, photo, { at: ok }) : photo; };
  function put(change, key) {
    step(key);
    app.photos = app.photos.slice();   // undo keeps the list as it was
    change(app.photos);
    changed('photos');
  }

  app.setPhoto = async (index, blob, opts = {}) => {
    if (index < 0 || index >= MAX_PHOTOS) return false;
    const next = blob ? await prepare(blob) : null;
    if (blob && !next) return false;
    put((list) => { if (next) list[index] = placed(next, opts.at); else delete list[index]; });
    return true;
  };
  app.setPhotoAt = (index, at) => { if (app.photos[index] && spot(at)) put((list) => { list[index] = placed(list[index], at); }, 'at' + index); };
  /** To another month; a picture that is there already comes back the other way. */
  app.movePhoto = (from, to) => put((list) => { const a = list[from], b = list[to]; if (a) list[to] = a; else delete list[to]; if (b) list[from] = b; else delete list[from]; });
  /** The first month without a picture, or -1. */
  app.freeMonth = () => { const room = Math.min(MAX_PHOTOS, app.design.count); for (let i = 0; i < room; i++) if (!app.photos[i]) return i; return -1; };
  /** Into the empty months in order. */
  app.addPhotos = async (blobs) => {
    let added = 0;
    for (const blob of blobs) {
      const i = app.freeMonth();
      if (i < 0) break;
      if (await app.setPhoto(i, blob)) added++;
    }
    return added;
  };
  app.clearPhotos = () => { if (app.photos.some(Boolean)) put((list) => { list.length = 0; }); };

  app.setWatermark = (patch) => {
    step('watermark');   // typing its text is one step
    app.watermark = Object.assign({}, app.watermark, patch);
    changed('watermark');
  };

  app.reset = () => {
    step();
    app.design = D.defaults();
    app.photos = [];
    app.watermark = { on: false, spec: app.watermark.spec };
    for (const what of ['design', 'photos', 'watermark']) changed(what);
  };

  const unpack = async (kept) => {
    const out = [];
    await Promise.all((Array.isArray(kept) ? kept : []).slice(0, MAX_PHOTOS).map(async (p, i) => {
      const blob = p instanceof Blob ? p : p && p.blob;   // kept before pictures could be moved: the blob alone
      const made = blob instanceof Blob ? await prepare(blob) : null;
      if (made) out[i] = placed(made, p.at);
    }));
    return out;
  };
  const wm = (kept) => ({ on: !!kept.on, spec: kept.spec || null });
  /** What was kept from before. Resolves true when there was a design. */
  app.restore = async () => {
    if (!app.keep) return false;
    const { kept, photos } = await app.keep.load();
    if (kept && kept.design) app.design = D.normalize(kept.design);
    if (kept && kept.watermark) app.watermark = wm(kept.watermark);
    app.photos = await unpack(photos);
    app.keep.start();
    return !!(kept && kept.design);
  };
  app.take = async (kept, photos) => {
    const list = photos === undefined ? app.photos : await unpack(photos), design = D.normalize(kept && kept.design);
    if (JSON.stringify(design) !== JSON.stringify(app.design) || list !== app.photos) step();
    app.design = design;
    app.photos = list;
    if (kept && kept.watermark) app.watermark = wm(kept.watermark);
    for (const what of ['design', 'photos', 'watermark']) emit(what);
    if (app.watermarkUI) app.watermarkUI.refresh();
  };
})(window);
