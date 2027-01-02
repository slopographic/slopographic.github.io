/* Slop Shrink: the sample video, made on this device: a night drive past a city of lights, painted on a canvas with film
 * grain (so it is as hard to squeeze as a real video), 10 seconds of 1280 × 720 at 30 fps with a tune for its sound
 * (shared/samples/media.js), encoded by this browser (WebCodecs: H.264, else VP9, in an MP4 at about 12 Mbps, so it comes
 * out near 15 MB, too big for Discord). Without WebCodecs it is the shared sample clip, recorded in real time as WebM.
 * Classic script: SlopShrink.sample.
 *   make({ seconds, width, height, fps, kbps }) → Promise<File> ('Sample night drive.mp4')
 *   paint(ctx, w, h, sec)                       one frame of the scene (without the grain) */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});
  const NAME = 'Sample night drive';   // i18n-ignore: sample content
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /** A row of buildings with lit windows, scrolling at speed (pixels a second) for the parallax. */
  function city(x, w, h, sec, o) {
    const r = rnd(o.seed), span = w * 2, off = (sec * o.speed) % span;
    for (let bx = 0; bx < span;) {
      const bw = w * (0.05 + r() * 0.06), bh = h * (o.base + r() * o.vary), px = bx - off;
      for (const sx of [px, px + span]) {
        if (sx > w || sx + bw < 0) continue;
        x.fillStyle = o.color; x.fillRect(sx, h * 0.78 - bh, bw, bh);
        for (let wy = h * 0.78 - bh + 6; wy < h * 0.78 - 6; wy += 11) for (let wx = sx + 4; wx < sx + bw - 5; wx += 9) {
          if (((wx * 7 + wy * 13 + o.seed) | 0) % 5 < 2) { x.fillStyle = o.lit; x.fillRect(wx, wy, 4, 6); }
        }
      }
      bx += bw + 3;
    }
  }
  function paint(x, w, h, sec) {
    const sky = x.createLinearGradient(0, 0, 0, h * 0.8);
    sky.addColorStop(0, '#070b1e'); sky.addColorStop(0.7, '#20234a'); sky.addColorStop(1, '#58306b');
    x.fillStyle = sky; x.fillRect(0, 0, w, h);
    x.fillStyle = '#f4f1d0'; x.beginPath(); x.arc(w * 0.8, h * 0.18, h * 0.06, 0, Math.PI * 2); x.fill();
    city(x, w, h, sec, { seed: 11, speed: w * 0.05, base: 0.25, vary: 0.35, color: '#151933', lit: '#6a6fb0' });
    city(x, w, h, sec, { seed: 29, speed: w * 0.16, base: 0.12, vary: 0.3, color: '#0b0d1c', lit: '#ffd27a' });
    x.fillStyle = '#121212'; x.fillRect(0, h * 0.78, w, h * 0.22);
    x.fillStyle = '#e8e8e8';   // the road's dashes, rushing past
    for (let i = -1; i < 8; i++) { const dx = ((i * w) / 6 - ((sec * w * 0.9) % (w / 6))); x.fillRect(dx, h * 0.89, w / 14, h * 0.012); }
    for (let i = 0; i < 6; i++) {   // the lights of the cars coming the other way
      const cx = w - ((sec * w * 0.35 + i * w * 0.37) % (w * 1.4)), cy = h * 0.83;
      const glow = x.createRadialGradient(cx, cy, 0, cx, cy, h * 0.06);
      glow.addColorStop(0, 'rgba(255,250,220,.95)'); glow.addColorStop(1, 'rgba(255,250,220,0)');
      x.fillStyle = glow; x.fillRect(cx - h * 0.06, cy - h * 0.06, h * 0.12, h * 0.12);
    }
  }
  /** Film grain: a few tiles of noise, laid over each frame at another place. */
  function grain(w) {
    const n = 192, tiles = [];
    for (let k = 0; k < 3; k++) {
      const c = typeof g.OffscreenCanvas === 'function' ? new g.OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
      const cx = c.getContext('2d'), img = cx.createImageData(n, n), r = rnd(97 + k * 31);
      for (let i = 0; i < img.data.length; i += 4) { const v = (r() * 255) | 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      cx.putImageData(img, 0, 0);
      tiles.push(c);
    }
    return (x, i, cw, ch) => {
      x.save(); x.globalAlpha = 0.16; x.globalCompositeOperation = 'overlay';
      x.fillStyle = x.createPattern(tiles[i % tiles.length], 'repeat');
      x.translate(-((i * 37) % n), -((i * 53) % n)); x.fillRect(0, 0, cw + n, ch + n);
      x.restore();
    };
  }
  /** The tune as 48 kHz stereo planes (the shared sample is a 22.05 kHz mono WAV). */
  async function tune(sec) {
    const M = g.SlopSamples && g.SlopSamples.media;
    if (!M) return null;
    const b = new DataView(await M.melody(sec).arrayBuffer()), n = (b.byteLength - 44) >> 1, mono = new Float32Array(n);
    for (let i = 0; i < n; i++) mono[i] = b.getInt16(44 + i * 2, true) / 32768;
    const out = S.mix.resampler(b.getUint32(24, true), 48000, 1).push([mono])[0];
    return [out, out];
  }

  async function make(o = {}) {
    const sec = o.seconds || 10, w = o.width || 1280, h = o.height || 720, fps = o.fps || 30, kbps = o.kbps || 12000, C = S.codecs;
    let vc = g.Mp4Muxer ? await C.videoOut('mp4', w, h, fps, kbps) : null;
    if (!vc && g.Mp4Muxer) { const v9 = await C.videoOut('webm', w, h, fps, kbps); if (v9 && v9.mux === 'V_VP9') vc = Object.assign(v9, { mux: 'vp9' }); }
    if (!vc) return g.SlopSamples.media.clip(Math.min(sec, 6), { scene: 'hills', width: 640, height: 360, sound: true });
    const steady = Object.assign({}, vc.cfg, { bitrateMode: 'constant' });
    try { if ((await g.VideoEncoder.isConfigSupported(steady)).supported) vc.cfg = steady; } catch (e) { /* variable, then */ }
    const sound = await tune(sec), ac = sound ? await C.audioOut('mp4', 48000, 2, 128) : null;
    const target = new g.Mp4Muxer.ArrayBufferTarget();
    const muxer = new g.Mp4Muxer.Muxer({ target, fastStart: 'in-memory', firstTimestampBehavior: 'offset', video: { codec: vc.mux, width: w, height: h, frameRate: fps },
      audio: ac ? { codec: ac.mux, sampleRate: 48000, numberOfChannels: 2 } : undefined });
    let err = null;
    const enc = new g.VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { err = e; } });
    enc.configure(vc.cfg);
    const cv = typeof g.OffscreenCanvas === 'function' ? new g.OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const x = cv.getContext('2d', { alpha: false }), noise = grain(w);
    for (let i = 0, n = Math.round(sec * fps); i < n; i++) {
      if (err) throw err;
      paint(x, w, h, i / fps); noise(x, i, w, h);
      const f = new g.VideoFrame(cv, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close();
      while (enc.encodeQueueSize > 4) await tick();
      if (i % 10 === 0) await tick();
    }
    await enc.flush(); enc.close();
    if (ac) {
      const aenc = new g.AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { err = e; } });
      aenc.configure(ac.cfg);
      for (let i = 0, len = sound[0].length; i < len; i += 4096) {
        const k = Math.min(4096, len - i), data = new Float32Array(k * 2);
        data.set(sound[0].subarray(i, i + k)); data.set(sound[1].subarray(i, i + k), k);
        const ad = new g.AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round((i / 48000) * 1e6), data });
        aenc.encode(ad); ad.close();
        if (aenc.encodeQueueSize > 16) await tick();
      }
      await aenc.flush(); aenc.close();
    }
    if (err) throw err;
    muxer.finalize();
    return new File([target.buffer], NAME + '.mp4', { type: 'video/mp4' });
  }
  S.sample = { make, paint };
})(typeof window !== 'undefined' ? window : globalThis);
