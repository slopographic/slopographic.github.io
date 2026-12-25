/* Slop Stems: the song's waveform, the playhead and seeking. The waveform is drawn once per size (the highest and lowest
 * sample of each pixel's column), with a line on the first beat of every bar when the tempo is known. Seeking: press or drag
 * on it (pointer events, so a finger works: the surface is marked data-touch-surface in index.html), or the keys of its
 * slider role: Left and Right 5 seconds (with Shift 15), Page Up and Page Down 30, Home and End. Colours are the theme's
 * (--st-* in css/stems.css, from the --sl-* tokens). Classic script: SlopStems.wave.
 *   mount(host, { canvas, head, onSeek(sec), words(sec, total) })
 *   show(buffer, tempo)     the song to draw (null: none) and its tempo ({ bpm, beat } or null)
 *   playhead(sec)           moves the playhead and the slider's value
 *   peaks(channels, width) → Float32Array (min, max per column);  paint(canvas, peaks, colour)  (the mixer's small waves) */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  let host = null, canvas = null, head = null, o = null, buffer = null, tempo = null, at = 0, ro = null;

  function peaks(chs, width) {
    const len = chs[0].length, out = new Float32Array(width * 2), step = len / width;
    for (let x = 0; x < width; x++) {
      let lo = 0, hi = 0;
      const a = Math.floor(x * step), b = Math.min(len, Math.floor((x + 1) * step)), skip = Math.max(1, Math.floor((b - a) / 400));
      for (const c of chs) for (let i = a; i < b; i += skip) { const v = c[i]; if (v < lo) lo = v; else if (v > hi) hi = v; }
      out[2 * x] = lo; out[2 * x + 1] = hi;
    }
    return out;
  }
  function paint(cv, pk, colour, lines) {
    const dpr = Math.min(2, g.devicePixelRatio || 1), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const x = cv.getContext('2d'), cols = pk.length / 2, mid = h / 2;
    x.clearRect(0, 0, w, h);
    if (lines) { x.fillStyle = lines.colour; for (const p of lines.at) x.fillRect(Math.round(p * w), 0, Math.max(1, dpr), h); }
    x.fillStyle = colour;
    for (let i = 0; i < w; i++) {
      const k = Math.min(cols - 1, Math.floor((i / w) * cols)), lo = pk[2 * k], hi = pk[2 * k + 1];
      const top = mid - Math.max(hi, 0.004) * mid * 0.95, bottom = mid - Math.min(lo, -0.004) * mid * 0.95;
      x.fillRect(i, top, 1, Math.max(1, bottom - top));
    }
  }
  const css = (name, d) => (host && g.getComputedStyle(host).getPropertyValue(name).trim()) || d;

  function draw() {
    if (!host || !buffer) return;
    const w = Math.max(50, Math.round(canvas.clientWidth * Math.min(2, g.devicePixelRatio || 1)));
    const chs = [buffer.getChannelData(0), buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0)];
    let lines = null;
    if (tempo && tempo.bpm) {
      const bar = (4 * 60) / tempo.bpm, list = [];
      for (let p = tempo.beat || 0; p < buffer.duration && list.length < 2000; p += bar) list.push(p / buffer.duration);
      lines = { colour: css('--st-grid', 'rgba(128,128,128,.25)'), at: list };
    }
    paint(canvas, peaks(chs, w), css('--st-wave', '#8a8a8a'), lines);
    playhead(at);
  }
  function playhead(sec) {
    at = sec;
    if (!host) return;
    const total = buffer ? buffer.duration : 0;
    head.style.left = total ? `${(Math.min(sec, total) / total) * 100}%` : '0';
    host.setAttribute('aria-valuemax', String(Math.round(total)));
    host.setAttribute('aria-valuenow', String(Math.round(sec)));
    host.setAttribute('aria-valuetext', o.words(sec, total));
  }
  function seekTo(clientX) {
    if (!buffer) return;
    const r = host.getBoundingClientRect(), f = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
    o.onSeek(f * buffer.duration);
  }
  function mount(el, opts) {
    host = el; canvas = opts.canvas; head = opts.head; o = opts;
    host.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      try { host.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic event */ }
      seekTo(e.clientX);
      const move = (ev) => seekTo(ev.clientX), up = () => { host.removeEventListener('pointermove', move); host.removeEventListener('pointerup', up); host.removeEventListener('pointercancel', up); };
      host.addEventListener('pointermove', move); host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
    });
    host.addEventListener('keydown', (e) => {
      if (!buffer || e.ctrlKey || e.metaKey || e.altKey) return;
      const big = e.shiftKey ? 15 : 5, total = buffer.duration;
      const to = { ArrowLeft: at - big, ArrowDown: at - big, ArrowRight: at + big, ArrowUp: at + big, PageDown: at - 30, PageUp: at + 30, Home: 0, End: total }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      o.onSeek(Math.max(0, Math.min(total, to)));
    });
    if (g.ResizeObserver) { ro = new g.ResizeObserver(() => draw()); ro.observe(host); }
  }
  function show(buf, tp) { buffer = buf; tempo = tp || null; if (!buf) at = 0; draw(); }
  S.wave = { mount, show, playhead, peaks, paint, redraw: draw };
})(window);
