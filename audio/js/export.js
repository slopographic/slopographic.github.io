/* Slop Audio: the file to save, and where it goes (Download, Save to Slop Drive, Open in…: SlopOuttake, the one way out).
 * Classic script, after edit.js: SlopAudio.out.
 *   FORMATS             mp3 (lamejs, vendor/lamejs, loaded on first use), wav, m4a and m4r (AAC through the video engine,
 *                       convert/js/core/ffmpeg-engine.js, downloaded once after its notice; m4r is the iPhone ringtone)
 *   clean(o)            the save settings checked: { format, kbps, depth, aac, channels: 'keep' | 'mono', part: 'all' | 'sel',
 *                       ends (soft start and end, 0.3 s), name }
 *   make(o, { signal }) → Promise<{ blob, name, type, seconds }> in a job (progress, Cancel); the same settings and document
 *                       give the file made last time without making it again
 *   download(o), toDrive(o), openInItems(o)   o: the settings (the panel's, by default) */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), S = A.state, D = A.doc, X = A.dsp;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const ROOT = new URL('../../', document.currentScript ? document.currentScript.src : g.location.href).href;
  const FORMATS = ['mp3', 'wav', 'm4a', 'm4r'];
  const TYPES = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', m4r: 'audio/mp4' };
  const IPHONE_MAX = 40;
  let lame = null, made = null;

  function clean(o = {}) {
    const pick = (v, list, d) => (list.includes(String(v)) ? String(v) : d);
    return {
      format: pick(o.format, FORMATS, 'mp3'), kbps: Number(pick(o.kbps, A.mp3.KBPS.map(String), '192')),
      depth: Number(pick(o.depth, ['16', '24', '32'], '16')), aac: Number(pick(o.aac, ['128', '192', '256'], '192')),
      channels: pick(o.channels, ['keep', 'mono'], 'keep'), part: pick(o.part, ['all', 'sel'], 'all'),
      ends: o.ends === true || o.ends === 'true', name: String(o.name || '').slice(0, 120),
    };
  }
  const opts = (o) => clean(o || (A.panel ? A.panel.saveSettings() : {}));
  /** [a, b] of what is saved: the selection when asked for and there is one, else all of it. */
  const rangeOf = (o) => (o.part === 'sel' && S.sel ? [S.sel.a, S.sel.b] : [0, S.doc ? S.doc.len : 0]);
  const nameOf = (o) => A.time.outName(o.name || S.name || t('audio.app.untitled'), o.format);
  const keyOf = (o) => { const [a, b] = rangeOf(o); return JSON.stringify([o, a, b]); };

  function loadLame() {
    if (lame) return lame;
    lame = new Promise((res, rej) => {
      if (g.lamejs) { res(g.lamejs); return; }
      const s = document.createElement('script');
      s.src = new URL('vendor/lamejs/lame.min.js', ROOT).href;
      s.onload = () => (g.lamejs ? res(g.lamejs) : rej(new Error(t('audio.err.mp3_load'))));
      s.onerror = () => { lame = null; rej(new Error(t('audio.err.mp3_load'))); };
      document.head.append(s);
    });
    return lame;
  }
  async function aac(chans, rate, o, tick, signal) {
    const E = await import(new URL('convert/js/core/ffmpeg-engine.js', ROOT).href);
    if (!(await E.firstUseGate())) throw A.pace.aborted();
    const wav = new File([A.wav.encode(chans, rate, 16)], 'sound.wav', { type: 'audio/wav' });
    await tick(0.2);
    const r = await E.convertVideo(wav, { name: 'sound', output: 'm4a', args: (i, out) => ['-i', i, '-c:a', 'aac', '-b:a', o.aac + 'k', '-movflags', '+faststart', out],
      progress: (p) => { tick(0.2 + p * 0.8).catch(() => {}); }, signal });
    return r.blob;
  }
  async function build(o, tick, signal) {
    const d = S.doc, [a, b] = rangeOf(o);
    let ch = D.read(d, a, b);
    if (o.channels === 'mono' && ch.length > 1) ch = X.mono(ch);
    if (o.ends) ch = X.fadeEnds(ch, 0.3 * d.rate);
    if (o.format === 'wav') return new Blob([A.wav.encode(ch, d.rate, o.depth)], { type: TYPES.wav });
    if (o.format === 'mp3') {
      const L = await loadLame(), rate = A.mp3.rateFor(d.rate);
      if (rate !== d.rate) ch = await X.resample(ch, d.rate / rate, d.rate, (p) => tick(p * 0.2));
      return new Blob(await A.mp3.encode(L, ch, rate, o.kbps, (p) => tick(rate !== d.rate ? 0.2 + p * 0.8 : p)), { type: TYPES.mp3 });
    }
    return aac(ch, d.rate, o, tick, signal);
  }
  async function make(o) {
    o = opts(o);
    if (!S.doc || !S.doc.len) throw new Error(t('audio.err.no_file'));
    const key = keyOf(o);
    if (made && made.doc === S.doc && made.key === key) return made.out;
    const [a, b] = rangeOf(o), doc = S.doc;
    const blob = await A.job.run(t('audio.job.making', { format: o.format.toUpperCase() }), (tick, signal) => build(o, tick, signal));
    if (!blob) return null;   // cancelled
    const out = { blob, name: nameOf(o), type: blob.type || TYPES[o.format], seconds: (b - a) / doc.rate };
    made = { doc, key, out };
    return out;
  }
  async function download(o) {
    const out = await make(o);
    if (out) g.SlopUI.download(out.blob, out.name);
    return out;
  }
  async function toDrive(o) {
    const out = await make(o);
    if (!out) return null;
    if (!g.SlopHub || !g.SlopHub.put) throw new Error(t('ui.no_drive'));
    const id = await g.SlopHub.put(out.blob, { name: out.name, from: 'audio' });
    if (g.SlopUI) g.SlopUI.toast(t('audio.out.saved_drive', { name: out.name }));
    return { id, name: out.name };
  }
  /** Open in…: every app that takes the file (Slop Transcribe, Slop Music, SlopCut…), then Save to Slop Drive…. */
  function openInItems(o) {
    const O = g.SlopOuttake;
    if (!O || !S.doc) return [];
    const s = opts(o);
    return O.items({ get: () => make(s).then((x) => { if (!x) throw A.pace.aborted(); return x.blob; }), name: () => nameOf(s), type: TYPES[s.format], from: 'audio' });
  }
  /** A word for the panel when the file will not do what its format promises (an iPhone ringtone past 40 s). */
  function warning(o) {
    o = opts(o);
    if (!S.doc) return '';
    const [a, b] = rangeOf(o), sec = (b - a) / S.doc.rate;
    return o.format === 'm4r' && sec > IPHONE_MAX ? t('audio.out.too_long_iphone', { len: A.time.span(sec), max: IPHONE_MAX }) : '';
  }
  A.out = { FORMATS, TYPES, clean, make, download, toDrive, openInItems, warning, rangeOf, nameOf, stale: () => { made = null; } };
})(typeof window !== 'undefined' ? window : globalThis);
