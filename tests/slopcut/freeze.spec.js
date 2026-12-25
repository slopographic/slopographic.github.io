/* SlopCut tests: Freeze frame and Reverse clip. The frame of a video clip at the playhead becomes a still in the bin, held
   for N seconds on the clip's track; the clip, its sound and what follows move by N; one undo restores it all. Reverse
   renders the clip backwards into a new bin item that the clip and its sound then play. A synthetic video is encoded in the
   page with VideoEncoder; the tests skip (pass with a note) when WebCodecs is missing.
   Covers: slopcut/js/ui/freeze.js, slopcut/js/ui/reverse.js, slopcut/js/io/encode.js, slopcut/js/core/place.js,
   slopcut/js/ui/commands.js, slopcut/js/ui/menus.js, slopcut/js/timeline/menu.js, slopcut/index.html */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  let vid = null, meta = null;

  describe('freeze frame', () => {
    it('holds the frame at the playhead for 1.5 s: the rest of the clip, its sound and the next clip move by 1.5 s; one undo', async () => {
      await ST.boot('app');
      await ST.reset();
      const SE = ST.SE, M = ST.M;
      expect(SE.cmd.list.some((c) => c.id === 'clip.freeze')).toBe(true);
      if (!(await ST.canEncode())) { console.log('freeze frame: no VideoEncoder here, skipped'); return; }
      [meta] = await SE.media.importFiles([await ST.colorVideo(20, 10)]);
      await waitFor(() => SE.media.ready(meta.id), { timeout: 20000 });
      let title;
      SE.change('clips', (p) => { vid = SE.edit.addMedia(p, meta, M.videoTracks(p)[0].id, 0)[0]; title = ST.E.addGenerated(p, 'title', M.videoTracks(p)[0].id, 3, 1); });
      const n = SE.doc.clips.length, dur0 = M.clip(SE.doc, vid).dur;
      SE.app.select([vid]); SE.player.seek(1);
      expect(SE.freeze.target(1).id).toBe(vid);
      const id = await SE.freeze.run(1.5);
      const still = M.clip(SE.doc, id);
      expect(still.kind).toBe('image');
      expect([still.start, still.dur]).toEqual([1, 1.5]);
      expect(M.clip(SE.doc, vid).dur).toBeCloseTo(1, 1e-6);
      const rest = SE.doc.clips.filter((c) => c.kind === 'video' && c.id !== vid);
      expect(rest.length).toBe(1);
      expect(rest[0].start).toBeCloseTo(2.5, 1e-6);
      expect(SE.doc.clips.filter((c) => c.kind === 'audio').map((c) => c.start).sort()).toEqual([0, 2.5]);
      expect(M.clip(SE.doc, title).start).toBeCloseTo(4.5, 1e-6);
      // the still is frame 10 of the source (red 120, the white bar at x 40), at the source's size
      const bmp = SE.media.get(still.media).bmp, c = ST.win.document.createElement('canvas');
      c.width = 160; c.height = 90; c.getContext('2d').drawImage(bmp, 0, 0);
      expect([bmp.width, bmp.height]).toEqual([160, 90]);
      const px = ST.px(c, 80, 30);
      expect(Math.abs(px[0] - 120)).toBeLessThan(20);
      expect(ST.px(c, 41, 82)[1]).toBeGreaterThan(150);
      SE.history.undo();
      expect(SE.doc.clips.length).toBe(n);
      expect(M.clip(SE.doc, title).start).toBe(3);
      expect(M.clip(SE.doc, vid).dur).toBe(dur0);
      expect(ST.errors).toEqual([]);
    }, { timeout: 60000 });

    it('Reverse clip: the clip and its sound play a new bin item that runs backwards (its first frame is the last one)', async () => {
      if (!vid) { console.log('reverse: no VideoEncoder here, skipped'); return; }
      const SE = ST.SE, M = ST.M, snd = SE.doc.clips.find((c) => c.kind === 'audio' && c.link === M.clip(SE.doc, vid).link);
      SE.app.select([vid]);
      expect(SE.reverse.target().id).toBe(vid);
      const id = await SE.reverse.run();
      const rev = M.media(SE.doc, id);
      expect(rev.name).toBe('colors (reversed).mp4');
      const c = M.clip(SE.doc, vid);
      expect([c.media, c.in, c.speed]).toEqual([id, 0, 1]);
      expect(M.clip(SE.doc, snd.id).media).toBe(id);
      expect(rev.dur).toBeGreaterThan(1.8);
      expect(rev.hasAudio).toBe(true);
      const first = await ST.firstFrame(SE.media.get(id).blob);
      expect(ST.px(first, 80, 30)[0]).toBeGreaterThan(200);                     // frame 19 (red 228), not frame 0 (red 0)
      SE.history.undo();
      expect(M.clip(SE.doc, vid).media).toBe(meta.id);
      expect(ST.errors).toEqual([]);
    }, { timeout: 90000 });
  });
})();
