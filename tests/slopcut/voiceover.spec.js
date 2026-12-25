/* SlopCut tests: Record voiceover. getUserMedia is a WebAudio oscillator in the app's frame; the recording from the playhead
   lands on the first free audio track at the playhead and undo removes it; a refused microphone is a toast; the menus list
   the new commands. Covers: slopcut/js/ui/voiceover.js, slopcut/js/render/player.js, slopcut/js/core/place.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor, sleep } = SlopTest;
  /** A 440 Hz tone in place of the microphone (in the app's frame, so MediaRecorder there can take it). */
  function fakeMic(W) {
    W.navigator.mediaDevices.getUserMedia = async () => {
      const ac = new W.AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination();
      o.frequency.value = 440; o.connect(d); o.start();
      return d.stream;
    };
  }
  const button = (D, label) => [...D.querySelectorAll('.vo-dlg .vo-btns button')].find((b) => b.textContent === label);

  describe('voiceover', () => {
    it('records from the playhead onto the first free audio track; Keep is one undo step', async () => {
      await ST.reset();
      const SE = ST.SE, W = ST.win, D = W.document, M = ST.M;
      const wav = SE.synth.wav(4, (t) => { const v = Math.sin(2 * Math.PI * 220 * t) * 0.2; return [v, v]; });
      const [music] = await SE.media.importFiles([new W.File([wav], 'music.wav', { type: 'audio/wav' })]);
      SE.change('music', (p) => { SE.edit.addMedia(p, music, M.audioTracks(p)[0].id, 0); });
      fakeMic(W);
      SE.voice.COUNT = 0;
      SE.player.seek(1);
      expect(await SE.voice.open()).toBe(true);
      expect(D.querySelector('.vo-dlg .vo-meter')).toBeTruthy();
      expect(button(D, 'Record').hidden).toBe(false);
      button(D, 'Record').click();
      await waitFor(() => !button(D, 'Stop').hidden && SE.player.playing);
      await sleep(1200);
      button(D, 'Stop').click();
      await waitFor(() => !button(D, 'Keep').hidden);
      expect(SE.player.time).toBeCloseTo(1, 1e-6);                              // back at the start
      const n = SE.doc.clips.length;
      const id = await SE.voice.keep();
      const c = M.clip(SE.doc, id);
      expect(c.kind).toBe('audio');
      expect(c.start).toBeCloseTo(1, 1e-6);
      expect(c.track).toBe(M.audioTracks(SE.doc)[1].id);                     // A1 has the music
      expect(c.dur).toBeGreaterThan(0.6);
      expect(M.media(SE.doc, c.media).name).toMatch(/^Voiceover /);
      expect(SE.doc.clips.length).toBe(n + 1);
      expect(SE.voice.isOpen()).toBe(false);
      SE.history.undo();
      expect(M.clip(SE.doc, id)).toBe(undefined);
      expect(ST.errors).toEqual([]);
    }, { timeout: 30000 });

    it('a refused microphone says so in a toast and opens no dialog', async () => {
      const SE = ST.SE, W = ST.win, toasts = [], keep = W.SlopUI.toast;
      W.navigator.mediaDevices.getUserMedia = async () => { throw new W.DOMException('Permission denied', 'NotAllowedError'); };
      W.SlopUI.toast = (m) => { toasts.push(m); };
      try { expect(await SE.voice.open()).toBe(false); } finally { W.SlopUI.toast = keep; }
      expect(toasts[0]).toMatch(/microphone was not allowed/);
      expect(SE.voice.isOpen()).toBe(false);
    });

    it('Sequence lists Record voiceover… and Clip lists Freeze frame', () => {
      const C = ST.win.SlopCmd;
      expect(C.get('tl.voiceover').title).toBe('Record voiceover…');
      expect(C.get('clip.freeze').title).toBe('Freeze frame');
    });
  });
})();
