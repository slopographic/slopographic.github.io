/* Slop Speak: reading aloud with the browser's own voices (speechSynthesis), one utterance per piece of text
 * (core/sentences.js), so the page always knows which sentence is being read and a long text never stops halfway (Chrome
 * ends an utterance after about 15 seconds with some voices). Pause is a cancel that remembers the last word the voice
 * reached and Resume starts again from it: the browsers' own pause() does nothing on Android and loses its place in some
 * voices. A speed or voice change while reading restarts the sentence from that word with the new setting.
 * Classic script: SlopSpeak.reader.
 *   create({ onPiece(i), onWord(i, start, end), onState(state), onEnd(), onError(code) }) → reader
 *   reader.load(pieces), play(from?), pause(), resume(), toggle(), stop(), seek(i), next(), prev(), set({ voice, rate, pitch })
 *   reader.state ('idle' | 'playing' | 'paused'), reader.index, reader.use(synth, Utterance) (a test's fake)
 *   SlopSpeak.reader.available() → true when the browser has speechSynthesis */
(function (g) {
  'use strict';
  const R = (g.SlopSpeak = g.SlopSpeak || {});
  const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/u;

  function create(hooks) {
    const h = Object.assign({ onPiece() {}, onWord() {}, onState() {}, onEnd() {}, onError() {} }, hooks);
    let synth = g.speechSynthesis || null, U = g.SpeechSynthesisUtterance || null;
    let pieces = [], i = 0, from = 0, word = 0, state = 'idle', token = 0, current = null, timer = 0;
    const opts = { voice: null, rate: 1, pitch: 1, volume: 1 };
    const set = (s) => { if (state !== s) { state = s; h.onState(s); } };
    const clampI = (k) => Math.max(0, Math.min(pieces.length - 1, k | 0));
    function quiet() { token++; clearTimeout(timer); current = null; try { if (synth) synth.cancel(); } catch (e) { /* none */ } }

    function speak() {
      const my = ++token, p = pieces[i];
      if (!p) { finish(); return; }
      const base = from, u = new U(p.text.slice(base));
      if (opts.voice) { u.voice = opts.voice; u.lang = opts.voice.lang; }
      u.rate = opts.rate; u.pitch = opts.pitch; u.volume = opts.volume;
      u.onboundary = (e) => {
        if (my !== token || (e.name && e.name !== 'word')) return;
        const s = base + (e.charIndex || 0), m = WORD.exec(p.text.slice(s)), len = e.charLength || (m && m.index === 0 ? m[0].length : 0);
        word = s;
        if (len) h.onWord(i, s, s + len);
      };
      u.onend = () => {
        if (my !== token) return;
        current = null; from = 0; word = 0;
        if (i >= pieces.length - 1) { finish(); return; }
        i++;
        if (state === 'playing') speak();
      };
      u.onerror = (e) => {
        if (my !== token || e.error === 'interrupted' || e.error === 'canceled') return;
        current = null; set('idle'); h.onError(e.error || 'synthesis-failed');
      };
      current = u;   // kept: Chrome drops the events of an utterance it has garbage-collected
      h.onPiece(i);
      try { if (synth.paused) synth.resume(); synth.speak(u); } catch (e) { set('idle'); h.onError('synthesis-failed'); }
    }
    /** After a cancel, a speak() at once is sometimes dropped (Chrome): start a moment later. */
    function later() { const my = ++token; clearTimeout(timer); timer = setTimeout(() => { if (my === token && state === 'playing') speak(); }, 60); }
    function finish() { quiet(); i = 0; from = 0; word = 0; set('idle'); h.onEnd(); }

    const api = {
      load(list) { quiet(); pieces = list || []; i = 0; from = 0; word = 0; set('idle'); },
      play(at) {
        if (!synth || !U || !pieces.length) return false;
        quiet();
        if (at != null) { i = clampI(at); from = 0; word = 0; } else if (state === 'idle') { from = 0; word = 0; }
        set('playing'); later();
        return true;
      },
      pause() { if (state !== 'playing') return; quiet(); from = word; set('paused'); h.onPiece(i); },
      resume() { if (state !== 'paused') return; set('playing'); later(); },
      toggle() { if (state === 'playing') api.pause(); else if (state === 'paused') api.resume(); else api.play(); },
      stop() { quiet(); i = 0; from = 0; word = 0; set('idle'); },
      seek(k) { if (!pieces.length) return; const was = state; quiet(); i = clampI(k); from = 0; word = 0; h.onPiece(i); if (was === 'playing') later(); },
      next() { api.seek(i + 1); },
      prev() { api.seek(i - 1); },
      set(o) {
        const again = state === 'playing' && ['voice', 'rate', 'pitch'].some((k) => k in o && o[k] !== opts[k]);
        Object.assign(opts, o);
        if (again) { quiet(); from = word; later(); }
      },
      use(s, u) { synth = s; U = u; },
      get state() { return state; },
      get index() { return i; },
      get pieces() { return pieces; },
      get utterance() { return current; },
    };
    return api;
  }
  R.reader = { create, available: () => !!(g.speechSynthesis && g.SpeechSynthesisUtterance) };
})(window);
