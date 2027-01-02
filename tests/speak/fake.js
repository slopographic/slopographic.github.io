/* Fakes for the Slop Speak tests: a speechSynthesis that "speaks" a word every few milliseconds (boundary events, then
 * end; cancel fires 'interrupted' as browsers do), and the voice model's engine (support, status, install with progress,
 * coverage, synth with a tone per phrase), so the page runs its real code without a voice or a 100 MB model.
 *   SpeakFake.voices(win, { voices, boundary, ms }) → { spoken: [utterance], synth }   installs them in the app's frame
 *   SpeakFake.engine(win, { status, known }) → { calls }                                 replaces SlopSpeak.engine's model parts */
(function (g) {
  'use strict';
  const VOICES = [
    { name: 'Samantha', lang: 'en-US', localService: true, default: true, voiceURI: 'Samantha' },
    { name: 'Daniel', lang: 'en-GB', localService: true, default: false, voiceURI: 'Daniel' },
    { name: 'Alva', lang: 'sv-SE', localService: true, default: false, voiceURI: 'Alva' },
    { name: 'Google US English', lang: 'en-US', localService: false, default: false, voiceURI: 'Google US English' },
  ];
  function voices(W, o = {}) {
    const list = o.voices || VOICES, spoken = [], ms = o.ms || 8;
    let cur = null, timer = 0, queue = [];
    class Utterance { constructor(text) { this.text = text; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; this.lang = ''; } }
    function next() {
      if (cur || !queue.length) return;
      const u = (cur = queue.shift()), words = [...u.text.matchAll(/\S+/g)];
      let k = 0;
      const step = () => {
        if (cur !== u) return;
        if (k < words.length) {
          const m = words[k++];
          if (o.boundary !== false && u.onboundary) u.onboundary({ name: 'word', charIndex: m.index, charLength: m[0].length });
          timer = W.setTimeout(step, ms);
        } else { cur = null; if (u.onend) u.onend({}); next(); }
      };
      timer = W.setTimeout(step, ms);
    }
    const synth = {
      paused: false, get speaking() { return !!cur; }, get pending() { return queue.length > 0; },
      getVoices: () => list.slice(),
      speak(u) { spoken.push(u); queue.push(u); next(); },
      cancel() { W.clearTimeout(timer); const u = cur; cur = null; queue = []; if (u && u.onerror) u.onerror({ error: 'interrupted' }); },
      pause() {}, resume() {}, addEventListener() {}, removeEventListener() {},
    };
    Object.defineProperty(W, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(W, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
    const S = W.SlopSpeak;
    S.app.reader().use(synth, Utterance);
    S.settings.refresh();
    S.app.refresh();
    return { spoken, synth, Utterance };
  }
  /** A tone of `secs` seconds at 24 kHz for each phrase. */
  function tone(secs) { const n = Math.round(secs * 24000), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = 0.2 * Math.sin(i / 8); return a; }
  function engine(W, o = {}) {
    const E = W.SlopSpeak.engine, calls = { install: 0, synth: [], coverage: 0 };
    let status = o.status || 'installed';
    E.support = () => o.support || '';
    E.status = async () => status;
    E.install = async (onProgress, signal) => {
      calls.install++;
      for (let i = 1; i <= 4; i++) {
        await new Promise((r) => W.setTimeout(r, 15));
        if (signal && signal.aborted) throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
        onProgress({ loaded: i * 25e6, total: 100e6 });
      }
      status = 'installed';
    };
    E.coverage = async (text) => { calls.coverage++; const n = W.SlopSpeak.voices.words(text); return { words: n, known: Math.round(n * (o.known == null ? 1 : o.known)) }; };
    E.synth = async (pieces, opts) => {
      calls.synth.push({ pieces, opts });
      const list = pieces.filter((p) => /\w/.test(p.text));
      opts.onProgress(0, list.length);
      const parts = [];
      for (let i = 0; i < list.length; i++) {
        await new Promise((r) => W.setTimeout(r, o.slow || 5));
        if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
        parts.push(tone(0.2));
        opts.onProgress(i + 1, list.length);
      }
      return E.join(parts, list);
    };
    return { calls, setStatus: (s) => { status = s; } };
  }
  g.SpeakFake = { voices, engine, VOICES };
})(window);
