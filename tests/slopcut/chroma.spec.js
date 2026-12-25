/* SlopCut tests: green screen. A green key on a picture over a blue background: the green goes, the blue below shows, the
   red stays (the compositor that preview and export share, on the GPU like the CPU reference); the Inspector section turns
   it on, its fields change it in one undo step, and the eyedropper takes the key colour from the monitor.
   Covers: slopcut/js/core/chroma.js, slopcut/js/render/grade.js, slopcut/js/ui/insp-key.js, slopcut/js/ui/inspector.js,
   slopcut/js/core/model.js, slopcut/js/timeline/actions.js, slopcut/css/panels.css */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, sleep } = SlopTest;
  const BLUE = [0, 0, 255, 255], RED = [255, 0, 0, 255];
  /** A 160×90 picture: green on the left half, red on the right. */
  function greenRed(doc) {
    const c = doc.createElement('canvas'); c.width = 160; c.height = 90;
    const g = c.getContext('2d'); g.fillStyle = '#00ff00'; g.fillRect(0, 0, 80, 90); g.fillStyle = '#ff0000'; g.fillRect(80, 0, 80, 90);
    return c;
  }

  describe('green screen', () => {
    it('keys the green out over the track below and keeps the red; without the key the green shows', () => {
      const p = ST.project(), SE = ST.SE, src = greenRed(ST.win.document);
      p.media.push({ id: 'gs', name: 'gs.png', kind: 'image', w: 160, h: 90 });
      ST.matte(p, 0, 0, 5, '#0000ff');
      const id = ST.E.addGenerated(p, 'image', ST.M.videoTracks(p)[1].id, 0, 5, { media: 'gs', key: SE.chroma.make('#00ff00') });
      const at = () => { const c = ST.renderAt(p, 1, { source: () => src }); return [ST.px(c, 40, 45), ST.px(c, 120, 45)]; };
      let [left, right] = at();
      expect(ST.near(left, BLUE)).toBe(true);
      expect(ST.near(right, RED)).toBe(true);
      // the GPU pass matches the CPU reference on a colour between the two (a soft edge)
      const P = SE.chroma.params({ color: '#00ff00', threshold: 10, softness: 100, spill: 0 }), want = SE.chroma.pixel([90, 200, 90], P);
      ST.M.clip(p, id).key = { color: '#00ff00', threshold: 10, softness: 100, spill: 0 };
      const mid = ST.win.document.createElement('canvas'); mid.width = 160; mid.height = 90;
      mid.getContext('2d').fillStyle = 'rgb(90,200,90)'; mid.getContext('2d').fillRect(0, 0, 160, 90);
      const got = ST.px(ST.renderAt(p, 1, { source: (c) => (c.kind === 'image' ? mid : src) }), 80, 45);
      const mix = [0, 1, 2].map((i) => want[i] * want[3] + BLUE[i] * (1 - want[3]));
      expect(got.slice(0, 3).every((v, i) => Math.abs(v - mix[i]) <= 6)).toBe(true);
      ST.M.clip(p, id).key = null;
      [left, right] = at();
      expect(ST.near(left, [0, 255, 0, 255])).toBe(true);
    });

    it('the Inspector turns it on, Threshold is one undo step, and the eyedropper picks the red from the monitor', async () => {
      await ST.reset();
      const SE = ST.SE, W = ST.win, D = W.document;
      const png = await new Promise((res) => greenRed(D).toBlob(res, 'image/png'));
      const [meta] = await SE.media.importFiles([new W.File([png], 'gs.png', { type: 'image/png' })]);
      let id;
      SE.change('clip', (p) => { id = SE.edit.addMedia(p, meta, ST.M.videoTracks(p)[0].id, 0)[0]; });
      SE.app.select([id]); SE.player.seek(1);
      await waitFor(() => D.querySelector('#insp .ins-chips[aria-label="Remove"]'));
      [...D.querySelectorAll('#insp .ins-chips[aria-label="Remove"] button')].find((b) => b.textContent === 'Green').click();
      expect(ST.M.clip(SE.doc, id).key.color).toBe('#00ff00');
      await waitFor(() => D.querySelector('#insp input[type="number"][aria-label="Threshold (%)"]'));
      const num = D.querySelector('#insp input[type="number"][aria-label="Threshold (%)"]');
      num.value = '55'; num.dispatchEvent(new W.Event('change', { bubbles: true }));
      expect(ST.M.clip(SE.doc, id).key.threshold).toBe(55);
      SE.history.undo();
      expect(ST.M.clip(SE.doc, id).key.threshold).toBe(30);
      [...D.querySelectorAll('#insp button')].find((b) => b.textContent === 'Pick from the monitor').click();
      expect(D.getElementById('monStage').classList.contains('key-picking')).toBe(true);
      await sleep(150);
      const r = D.getElementById('preview').getBoundingClientRect();
      D.getElementById('monStage').dispatchEvent(new W.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: r.left + r.width * 0.75, clientY: r.top + r.height / 2 }));
      const k = ST.M.clip(SE.doc, id).key, rgb = SE.chroma.rgb(k.color);
      expect(rgb[0]).toBeGreaterThan(0.9); expect(rgb[1]).toBeLessThan(0.1);
      expect(SE.chroma.bypass).toBe(false);
      SE.cmd.run('clip.reset');
      expect(ST.M.clip(SE.doc, id).key).toBe(null);
      expect(ST.errors).toEqual([]);
    });
  });
})();
