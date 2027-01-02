/* Slop Stems: playback of the stems through Web Audio. One AudioBufferSourceNode per stem, each through its own gain (the
 * mixer's heard gains, eased over a few milliseconds so a Mute does not click), into one output; and the beat click (a
 * buffer of short ticks on the beats found, the first of each bar higher) through its own gain. A source cannot be paused,
 * so pause keeps the position and play starts new sources from it. The context starts on the first play (a browser lets
 * sound start only from a press). Classic script: SlopStems.player.
 *   set(stems: [{ id, buffer }])     the stems to play (a new split): playing goes on from the same place
 *   gains(list)                      each stem's gain as heard (core/mixer.js heard)
 *   click(on, tempo)                 the beat click ({ bpm, beat } from the tempo finder)
 *   play(), pause(), toggle(), seek(seconds), position(), duration(), playing()
 *   on(fn) → off                     fn({ playing, position }) after play, pause, seek and the end of the song */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  let ctx = null, out = null, clickGain = null, stems = [], nodes = [], levels = [], sources = [];
  let playingNow = false, offset = 0, startedAt = 0, clickOn = false, tempo = null, clickBuf = null, endTimer = 0;
  const fns = new Set();
  const tell = () => { const st = { playing: playingNow, position: position() }; fns.forEach((f) => f(st)); };

  function context() {
    if (ctx) return ctx;
    const AC = g.AudioContext || g.webkitAudioContext;   // compat-ok: webkitAudioContext only where AudioContext is missing
    ctx = new AC({ latencyHint: 'playback' });
    out = ctx.createGain(); out.connect(ctx.destination);
    clickGain = ctx.createGain(); clickGain.gain.value = clickOn ? 0.5 : 0; clickGain.connect(out);
    nodes = stems.map((s, i) => gainNode(levels[i]));
    return ctx;
  }
  function gainNode(v) { const n = ctx.createGain(); n.gain.value = v == null ? 1 : v; n.connect(out); return n; }
  const duration = () => (stems.length ? stems[0].buffer.duration : 0);
  function position() {
    if (!playingNow || !ctx) return offset;
    return Math.min(duration(), offset + (ctx.currentTime - startedAt));
  }
  function stopSources() {
    for (const s of sources) { try { s.onended = null; s.stop(); s.disconnect(); } catch (e) { /* already stopped */ } }
    sources = [];
    clearTimeout(endTimer);
  }
  function startSources(at) {
    const c = context();
    stopSources();
    const when = c.currentTime + 0.03;
    stems.forEach((s, i) => {
      const src = c.createBufferSource();
      src.buffer = s.buffer; src.connect(nodes[i]); src.start(when, at);
      sources.push(src);
    });
    if (tempo && tempo.bpm) {
      clickBuf = clickBuf || clicks(tempo, duration(), c.sampleRate);
      const src = c.createBufferSource();
      src.buffer = clickBuf; src.connect(clickGain); src.start(when, Math.min(at, clickBuf.duration));
      sources.push(src);
    }
    offset = at; startedAt = when;
    // the end of the song: checked against the clock (a context the browser holds back does not move on)
    const check = () => {
      if (!playingNow) return;
      const left = duration() - position();
      if (left <= 0.05) { playingNow = false; stopSources(); offset = 0; tell(); } else endTimer = setTimeout(check, Math.min(1000, left * 1000 + 30));
    };
    endTimer = setTimeout(check, Math.min(1000, (duration() - at) * 1000 + 30));
  }
  /** A mono buffer of ticks on the beats: 1 kHz, the first of every four 1.6 kHz. */
  function clicks(tp, secs, rate) {
    const len = Math.max(1, Math.ceil(secs * rate)), b = new AudioBuffer({ length: len, numberOfChannels: 1, sampleRate: rate }), d = b.getChannelData(0);
    const per = 60 / tp.bpm, tick = Math.round(0.03 * rate);
    for (let n = 0, at = tp.beat || 0; at < secs; n++, at += per) {
      const s0 = Math.round(at * rate), f = n % 4 ? 1000 : 1600;
      for (let i = 0; i < tick && s0 + i < len; i++) d[s0 + i] = Math.sin((2 * Math.PI * f * i) / rate) * Math.exp(-i / (tick / 5)) * 0.8;
    }
    return b;
  }

  function set(list) {
    const was = playingNow, at = position();
    if (was) stopSources();
    stems = list.slice();
    if (ctx) { nodes.forEach((n) => n.disconnect()); nodes = stems.map((s, i) => gainNode(levels[i])); }
    clickBuf = null;
    offset = Math.min(at, duration());
    if (was) startSources(offset); else tell();
  }
  function gains(list) {
    levels = list.slice();
    if (!ctx) return;
    nodes.forEach((n, i) => n.gain.setTargetAtTime(levels[i] == null ? 1 : levels[i], ctx.currentTime, 0.012));
  }
  function click(on, tp) {
    clickOn = !!on;
    if (tp !== undefined && tp !== tempo) { tempo = tp; clickBuf = null; if (playingNow) startSources(position()); }
    if (clickGain) clickGain.gain.setTargetAtTime(clickOn ? 0.5 : 0, ctx.currentTime, 0.01);
  }
  function play() {
    if (!stems.length || playingNow) return;
    const c = context();
    if (c.state === 'suspended' && c.resume) c.resume().catch(() => {});
    if (offset >= duration() - 0.05) offset = 0;
    playingNow = true;
    startSources(offset);
    tell();
  }
  function pause() {
    if (!playingNow) return;
    offset = position(); playingNow = false; stopSources(); tell();
  }
  function seek(sec) {
    const at = Math.max(0, Math.min(duration(), Number(sec) || 0));
    if (playingNow) startSources(at); else offset = at;
    tell();
  }
  function reset() { stopSources(); playingNow = false; offset = 0; stems = []; tempo = null; clickBuf = null; tell(); }
  S.player = {
    set, gains, click, play, pause, seek, reset, position, duration,
    toggle: () => (playingNow ? pause() : play()), playing: () => playingNow,
    on: (fn) => { fns.add(fn); return () => fns.delete(fn); },
    context: () => ctx,
  };
})(window);
