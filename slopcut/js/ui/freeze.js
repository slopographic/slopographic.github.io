/* SlopCut: Freeze frame (Clip ▸ Freeze frame, the clip menu, clip.freeze). The video clip's own frame at the playhead
   (its source picture at the source's size, read frame-exact by media/frames.js) becomes a PNG in the bin, and the
   timeline makes room for it: the clip is split there and a still of SE.freeze.DUR seconds holds the frame with the
   clip's look before the clip goes on (core/place.js). One undo step; the still is selected, so its length can be dragged.
     SE.freeze.target(t) → the clip it would freeze; SE.freeze.run(dur) → the still's clip id (or null) */
(function () {
  'use strict';
  const SE = window.SE, U = SE.util, M = SE.model;
  const F = SE.freeze = { DUR: 2 };
  const under = (c, t) => c && c.kind === 'video' && c.media && t >= c.start && t < M.end(c);

  /** The selected video clip under the playhead, else the top video clip there. */
  F.target = function (t) {
    const sel = SE.app.selectedIds().map((id) => M.clip(SE.doc, id)).find((c) => under(c, t));
    if (sel) return sel;
    const live = SE.compositor.layers(SE.doc, t).map((L) => L.clip).filter((c) => under(c, t));
    return live.length ? live[live.length - 1] : null;
  };
  /** A PNG of clip c's source picture at timeline time t (no transform or colour: the still gets those as a clip). */
  F.grab = async function (c, t) {
    const meta = M.media(SE.doc, c.media) || {};
    const tracks = SE.doc.tracks.map((tk) => Object.assign({}, tk, { hide: false, mute: false, solo: false }));
    const exp = SE.frames.exporter(Object.assign({}, SE.doc, { tracks, clips: [Object.assign({}, c, { trIn: null })] }));
    try {
      await exp.prepare(t);
      const f = exp.get(c);
      if (!f) throw new Error(U.t('slopedit.freeze.no_frame'));
      const w = meta.w || f.displayWidth || f.videoWidth || f.width, h = meta.h || f.displayHeight || f.videoHeight || f.height;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(f, 0, 0, w, h);
      return await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error(U.t('slopedit.freeze.no_frame')))), 'image/png'));
    } finally { exp.close(); }
  };
  F.run = async function (dur = F.DUR) {
    SE.player.pause();
    const t = U.snapFrame(SE.player.time, SE.doc.fps), c = F.target(t);
    if (!c) { SlopUI.toast(U.t('slopedit.freeze.pick')); return null; }
    let blob;
    try { blob = await F.grab(c, t); } catch (e) { SlopUI.toast(U.t('slopedit.freeze.failed', { why: e.message })); return null; }
    const meta = M.media(SE.doc, c.media) || {};
    const name = U.baseName(meta.name) + ' ' + U.timecode(t, SE.doc.fps).replace(/:/g, '-') + '.png';
    const [still] = await SE.media.importFiles([new File([blob], name, { type: 'image/png' })]);
    if (!still) return null;
    let id = null;
    SE.change(U.t('slopedit.cmd.freeze_frame'), (p) => { id = SE.place.freeze(p, c.id, t, dur, still.id); });
    if (id) { SE.app.select([id]); SE.app.status(U.t('slopedit.freeze.done', { s: dur })); }
    return id;
  };
})();
