/* SlopCut: Reverse clip (Clip ▸ Reverse clip, the clip menu, clip.reverse). The part of the source that the selected video
   clip shows, at its speed, with its linked sound, is rendered backwards into a new bin item "<name> (reversed)" (frame-exact,
   io/encode.js with reverse: the picture read forward a second at a time and written last first, the sound's samples
   flipped), with progress and Cancel. The clip and its sound then play the new item from its start: in 0, speed 1, the same
   length and look. One undo step; the reversed item stays in the bin. Needs WebCodecs (as Export does).
     SE.reverse.target() → the clip; SE.reverse.run() → the new media id (or null) */
(function () {
  'use strict';
  const SE = window.SE, U = SE.util, M = SE.model;
  const R = SE.reverse = {};
  /** Only the source: the transform, colour, fades and volume stay on the timeline clip. */
  const PLAIN = { x: 0, y: 0, scale: 1, rot: 0, opacity: 1, cropL: 0, cropT: 0, cropR: 0, cropB: 0, bright: 0, contrast: 0, sat: 0, temp: 0,
    fadeIn: 0, fadeOut: 0, afIn: 0, afOut: 0, vol: 1, keys: null, anim: null, mask: null, key: null, trIn: null, link: null };

  R.target = function () {
    const c = SE.app.primary();
    return c && c.kind === 'video' && c.media && SE.media.ready(c.media) ? c : null;
  };
  /** A project of the clip alone (and its linked sound) from 0, at the source's size. */
  function alone(c) {
    const meta = M.media(SE.doc, c.media) || {}, w = meta.w || SE.doc.w, h = meta.h || SE.doc.h;
    const p = M.newProject({ w: w + (w % 2), h: h + (h % 2), fps: SE.doc.fps });
    const put = (x, track) => p.clips.push(M.newClip(Object.assign({}, x, PLAIN, { id: x.id, track, start: x.start - c.start })));
    put(c, M.videoTracks(p)[0].id);
    const snd = c.link && SE.doc.clips.find((x) => x.link === c.link && x.kind === 'audio' && x.media === c.media);
    if (snd) put(snd, M.audioTracks(p)[0].id);
    return { p, snd };
  }
  R.run = async function () {
    const c = R.target();
    if (!c) { SlopUI.toast(U.t('slopedit.rev.pick')); return null; }
    if (typeof VideoEncoder !== 'function') { SlopUI.toast(U.t('slopedit.rev.no_codecs')); return null; }
    SE.player.pause();
    const { p, snd } = alone(c), signal = { cancelled: false };
    const prog = SE.progress.open(U.t('slopedit.rev.making'), { onCancel: () => { signal.cancelled = true; } });
    let out;
    try {
      await SE.text.ready(p);
      out = await SE.encode.run({ project: p, format: 'mp4', w: p.w, h: p.h, fps: p.fps, quality: 'high', a: 0, b: c.dur, reverse: true, audio: !!snd, signal, progress: (f, text) => prog.set(f, text) });
    } catch (e) {
      if (e && e.name !== 'AbortError') SlopUI.toast(U.t('slopedit.rev.failed', { why: e.message }));
      return null;
    } finally { prog.close(); }
    const meta = M.media(SE.doc, c.media) || {};
    const name = U.t('slopedit.rev.name', { name: U.baseName(meta.name) }) + '.mp4';
    const [rev] = await SE.media.importFiles([new File([out.blob], name, { type: out.blob.type || 'video/mp4' })], { from: 'reverse' });
    if (!rev) return null;
    SE.change(U.t('slopedit.cmd.reverse_clip'), (d) => {
      for (const id of [c.id].concat(snd ? [snd.id] : [])) { const x = M.clip(d, id); if (x) Object.assign(x, { media: rev.id, in: 0, speed: 1 }); }
    });
    SE.app.status(U.t('slopedit.rev.done', { name }));
    return rev.id;
  };
})();
