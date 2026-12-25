/* Slop Wheel: the wheel on the page. It draws the entries (js/draw.js) at the canvas's own pixel size, and spins: the
 * winner is drawn first, fairly, from the weights (core/random.js, the browser's secure generator), then the wheel turns
 * to it with a long easing finish (core/spin.js) and a tick at each slice edge (Web Audio, when Sound is on). With
 * "reduce motion" set in the system the wheel does not turn: it shows the result at once. A click or tap on the wheel,
 * Space or Enter on it (it is a button), Ctrl+Enter anywhere, the panel's Spin and the command all call spin(). A drag
 * turns the wheel by hand and spins it on release (a finger on the wheel never scrolls the page: data-touch-surface).
 * When it stops, the winner's slice stays bright and the pop (js/winner.js) says who won.
 *   WH.wheel.wire(), paint(), spin({ fast }) → Promise<{ label, weight, line, index } | null>, spinning(), last(), reduced() */
(function (g) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const SW = () => g.SlopWheel.spin;
  let canvas = null, ctx = null, baked = null, bakedKey = '', tk = null, rot = 0, busy = null, win = null, lastWin = null;
  let audio = null, lastTick = 0;
  const reduced = () => !!(g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /** The canvas at its size in device pixels, and the baked wheel when the entries, size or theme changed. */
  function prepare() {
    const box = canvas.parentElement.getBoundingClientRect(), css = Math.max(120, Math.floor(Math.min(box.width, box.height || box.width)));
    const px = Math.round(css * Math.min(3, g.devicePixelRatio || 1));
    if (canvas.width !== px) { canvas.width = canvas.height = px; }
    if (!tk) tk = g.WH.draw.tokens();
    const p = g.WH.state.parsed(), key = [px, tk.accent, tk.background, tk.surface, tk.border, g.WH.state.get().text].join('|');
    if (key !== bakedKey) {
      const sl = SW().slices(p.entries.map((e) => e.weight));
      baked = Object.assign(g.WH.draw.bake(p.entries, sl, px, tk), { slices: sl, entries: p.entries });
      bakedKey = key;
    }
    return p;
  }
  function draw() {
    if (!canvas || !canvas.isConnected) return;
    const p = prepare();
    g.WH.draw.frame(ctx, baked, rot, tk, { empty: !p.entries.length, hub: t('wheel.wheel.hub'), win: busy ? null : win, slices: baked.slices });
  }
  /** After any change: the wheel again, its empty state and its label. */
  function paint() {
    if (!canvas) return;
    const n = g.WH.state.parsed().entries.length;
    if (!busy && win != null && (!baked || baked.entries !== g.WH.state.parsed().entries)) win = null;   // the list changed: no winner to show
    $('wh-empty').hidden = n > 0;
    const box = $('wh-wheel');
    box.setAttribute('aria-disabled', String(!n));
    box.setAttribute('aria-label', n ? t('wheel.wheel.label', { n }) : t('wheel.wheel.label_empty'));
    const title = g.WH.state.get().title;
    $('wh-title-out').textContent = title;
    $('wh-title-out').hidden = !title;
    draw();
  }
  /** The sound, made ready while the click or key that started the spin still counts as the person's (browsers start
   * audio only then). */
  function unlock() {
    if (!g.WH.state.get().sound) return;
    try {
      const AC = g.AudioContext || g.webkitAudioContext;   // compat-ok: webkitAudioContext is the old Safari name, feature-detected
      if (!AC) return;
      if (!audio) audio = new AC();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch (e) { audio = null; }
  }
  function tick() {
    if (!g.WH.state.get().sound || !audio || audio.state !== 'running') return;
    const now = performance.now();
    if (now - lastTick < 28) return;
    lastTick = now;
    try {
      const o = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime;
      o.type = 'triangle'; o.frequency.value = 1400;
      gain.gain.setValueAtTime(0.12, at); gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.035);
      o.connect(gain); gain.connect(audio.destination); o.start(at); o.stop(at + 0.04);
    } catch (e) { /* no sound here */ }
  }
  /** Spins to a winner drawn now. fast: no turning (the assistant, a test, reduced motion). */
  function spin(o = {}) {
    if (busy) return busy;
    if (g.WH.parts) g.WH.parts.flush();
    const p = prepare(), entries = p.entries;
    if (!entries.length) { g.SlopUI.toast(t('wheel.wheel.need_entries')); return Promise.resolve(null); }
    const R = g.WH.rng(), index = R.weighted(entries.map((e) => e.weight));
    const sp = SW().plan(baked.slices, index, SW().mod(rot, SW().TAU), { turns: SW().turnsFor(g.WH.state.get().seconds), u: R.float() });
    const entry = Object.assign({ index, text: g.WH.state.get().text }, entries[index]);
    win = null;
    const ms = o.fast || reduced() ? 0 : g.WH.state.get().seconds * 1000;
    if (ms) unlock();
    $('wh-wheel').classList.add('is-spinning');
    const foot = () => { if (g.WH.panel) g.WH.panel.footer(g.WH.state.get()); };
    busy = new Promise((done) => {
      const t0 = performance.now();
      let prev = sp.from;
      const step = (now) => {
        const p01 = ms ? Math.min(1, (now - t0) / ms) : 1;
        rot = SW().angleAt(sp, p01);
        if (ms && SW().crossed(baked.slices, prev, rot)) tick();
        prev = rot;
        draw();
        if (p01 < 1) { g.requestAnimationFrame(step); return; }
        rot = SW().mod(sp.to, SW().TAU);
        done(entry);
      };
      if (ms) g.requestAnimationFrame(step); else step(performance.now());
    });
    foot();
    busy = busy.then((e) => {
      busy = null; win = index; lastWin = e;
      $('wh-wheel').classList.remove('is-spinning');
      draw(); foot();
      finish(e, o);
      return e;
    });
    return busy;
  }
  /** The result: said, kept in the history, the pop, and the winner taken off when the panel says so. */
  function finish(e, o) {
    const title = g.WH.state.get().title;
    $('wh-result').textContent = t('wheel.wheel.picked', { name: e.label });
    g.WH.history.add('wheel', e.label, title);
    const removed = g.WH.state.get().removeWinner && g.WH.state.parsed().entries.length > 1 ? removeWinner(e, { toast: false }) : false;
    if (!o.quiet && g.WH.winner) g.WH.winner.show(e, { removed, title });
  }
  /** Takes the winner's line out of the list (the very line it came from, when the list is as it was at the spin). */
  function removeWinner(e = lastWin, opts = {}) {
    if (!e) return false;
    const S = g.WH.state, E = g.SlopWheel.entries, s = S.get();
    let line = e.line;
    if (s.text !== e.text) { const same = S.parsed().entries.find((x) => x.label === e.label); if (!same) return false; line = same.line; }
    S.edit(t('wheel.wheel.removed', { name: e.label }), { text: E.removeLine(s.text, line) }, opts);
    win = null; lastWin = null;
    paint();
    return true;
  }
  function wire() {
    canvas = $('wh-canvas'); ctx = canvas.getContext('2d');
    const box = $('wh-wheel');
    box.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); spin(); }
    });
    // a tap spins; a drag turns the wheel by hand, and letting go spins it
    let drag = null;
    const angle = (e) => { const r = box.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
    box.addEventListener('pointerdown', (e) => {
      if (busy || e.button > 0 || !g.WH.state.parsed().entries.length) return;
      drag = { id: e.pointerId, a: angle(e) };
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* not captured: the drag ends at the edge */ }
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const a = angle(e), d = SW().mod(a - drag.a + Math.PI, SW().TAU) - Math.PI;
      drag.a = a; rot += d; win = null;
      draw();
    });
    const up = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; if (e.type === 'pointerup') spin(); };
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
    if (g.ResizeObserver) new g.ResizeObserver(() => draw()).observe(box);
    g.addEventListener('slop-theme', () => { tk = null; draw(); });
    if (g.matchMedia) { const mq = g.matchMedia('(prefers-color-scheme: dark)'); const re = () => { tk = null; draw(); }; if (mq.addEventListener) mq.addEventListener('change', re); }
    paint();
  }
  g.WH = g.WH || {};
  g.WH.wheel = { wire, paint, spin, removeWinner, spinning: () => !!busy, last: () => lastWin, reduced, angle: () => rot };
})(window);
