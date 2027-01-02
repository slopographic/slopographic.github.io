/* Slop Audio: the panel's Effect section: one effect chosen at a time (volume, normalise, fades, speed and pitch, the
 * equaliser with its curve, noise reduction with a learned noise sample), its settings, Preview and Apply. The controls are
 * the page's own (#au-g-fx in index.html). The last effect and its settings are kept in this browser
 * (localStorage 'slop.audio.fx'). Classic script, after edit.js: SlopAudio.fx.
 *   init(guard)          wires the controls; guard(promise) shows an error in plain words
 *   kind(), values(kind) the effect chosen and its options for SlopAudio.edit.apply
 *   set(kind, o)         chooses an effect and fills its settings (the assistant, the tests)
 *   redraw()             the notes and the outputs again (a selection, a language change) */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), S = A.state, KEY = 'slop.audio.fx';
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const KINDS = ['gain', 'normalise', 'fade_in', 'fade_out', 'speed', 'eq', 'denoise'];
  const num = (id) => Number($(id).value);
  const n1 = (v, d = 1) => (g.SlopI18n && g.SlopI18n.num ? g.SlopI18n.num(Number(v), { minimumFractionDigits: d, maximumFractionDigits: d }) : Number(v).toFixed(d));
  const signed = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v), d);
  let guard = (p) => p;

  const kind = () => (KINDS.includes($('au-fx').value) ? $('au-fx').value : 'gain');
  const eqValues = () => ({ bass: num('au-eq-bass'), mid: num('au-eq-mid'), treble: num('au-eq-treble'), lowcut: $('au-eq-lowcut').checked });
  function values(k = kind()) {
    if (k === 'gain') return { db: num('au-gain') };
    if (k === 'normalise') return { db: num('au-norm') };
    if (k === 'fade_in' || k === 'fade_out') return { curve: $('au-curve').value, len: num('au-fade-len') };
    if (k === 'speed') return { speed: num('au-speed'), keepPitch: $('au-keep').checked, semitones: num('au-pitch') };
    if (k === 'eq') return eqValues();
    return { amount: num('au-nr-amount'), sensitivity: num('au-nr-sens') };
  }
  function set(k, o = {}) {
    if (!KINDS.includes(k)) throw new Error('Unknown effect: ' + k);   // i18n-ignore: for code
    $('au-fx').value = k;
    const put = (id, v) => { if (v != null && v !== '') $(id).value = String(v); };
    if (k === 'gain') put('au-gain', o.db);
    if (k === 'normalise') put('au-norm', o.db);
    if (k === 'fade_in' || k === 'fade_out') { put('au-curve', o.curve); put('au-fade-len', o.len); }
    if (k === 'speed') { put('au-speed', o.speed); if (o.keepPitch != null) $('au-keep').checked = !!o.keepPitch; put('au-pitch', o.semitones); }
    if (k === 'eq') { put('au-eq-bass', o.bass); put('au-eq-mid', o.mid); put('au-eq-treble', o.treble); if (o.lowcut != null) $('au-eq-lowcut').checked = !!o.lowcut; matchPreset(); }
    if (k === 'denoise') { put('au-nr-amount', o.amount); put('au-nr-sens', o.sensitivity); }
    show(); save();
  }
  function matchPreset() {
    const v = eqValues(), hit = Object.keys(A.eq.PRESETS).find((p) => { const q = A.eq.PRESETS[p]; return q.bass === v.bass && q.mid === v.mid && q.treble === v.treble && q.lowcut === v.lowcut; });
    $('au-eq-preset').value = hit || '';
  }
  function save() {
    const o = { kind: kind() };
    for (const k of KINDS) o[k] = values(k);
    try { g.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* not kept */ }
  }
  function restore() {
    let o = null;
    try { o = JSON.parse(g.localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return;
    for (const k of KINDS) if (o[k] && typeof o[k] === 'object') try { set(k, o[k]); } catch (e) { /* an old value */ }
    if (KINDS.includes(o.kind)) $('au-fx').value = o.kind;
  }

  /** The equaliser's curve, 20 Hz to 20 kHz on a log scale, ±12 dB. */
  function curve() {
    const cv = $('au-eq-curve');
    if (!cv || !cv.clientWidth) return;
    const dpr = Math.max(1, g.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight || 72, P = A.draw.colours();
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const x = cv.getContext('2d'), rate = S.doc ? S.doc.rate : 44100, n = Math.max(2, Math.round(w));
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    const col = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
    x.fillStyle = col(P.text, 0.12);
    for (const hz of [100, 1000, 10000]) { const px = (Math.log10(hz / 20) / 3) * w; x.fillRect(Math.round(px), 0, 1, h); }
    x.fillRect(0, Math.round(h / 2), w, 1);
    const freqs = Array.from({ length: n }, (_, i) => 20 * Math.pow(1000, i / (n - 1))), db = A.eq.response(A.eq.filters(eqValues()), rate, freqs);
    x.strokeStyle = col(P.wave, 1); x.lineWidth = 2; x.beginPath();
    db.forEach((v, i) => { const y = h / 2 - (Math.max(-15, Math.min(15, v)) / 15) * (h / 2 - 3); if (i) x.lineTo((i / (n - 1)) * w, y); else x.moveTo(0, y); });
    x.stroke();
  }
  function outputs() {
    $('au-gain-out').textContent = signed(num('au-gain')) + ' dB';
    $('au-norm-out').textContent = signed(num('au-norm')) + ' dB';
    $('au-speed-out').textContent = n1(num('au-speed'), 2) + '×';
    $('au-pitch-out').textContent = t('audio.fx.semitones', { n: num('au-pitch'), v: signed(num('au-pitch'), 0) });
    for (const b of ['bass', 'mid', 'treble']) $(`au-eq-${b}-out`).textContent = signed(num(`au-eq-${b}`), 0) + ' dB';
    $('au-nr-amount-out').textContent = n1(num('au-nr-amount'), 0) + ' dB';
    $('au-nr-sens-out').textContent = n1(num('au-nr-sens'), 2);
  }
  /** What the effect will change, in words: the selection, the whole file, or the part a fade takes. */
  function where() {
    const T = A.time, k = kind();
    let s = '';
    if (!S.doc) s = '';
    else if (S.sel) s = t('audio.fx.on_sel', { a: T.clock(S.secs(S.sel.a), 1), b: T.clock(S.secs(S.sel.b), 1), len: T.span(S.secs(S.sel.b - S.sel.a)) });
    else if (k === 'fade_in' || k === 'fade_out') s = t(k === 'fade_in' ? 'audio.fx.on_first' : 'audio.fx.on_last', { len: T.span(Math.min(S.duration(), num('au-fade-len') || 3)) });
    else s = t('audio.fx.on_all', { len: T.span(S.duration()) });
    $('au-fx-where').textContent = s;
    const N = S.noise;
    $('au-nr-note').textContent = N ? t('audio.fx.noise_learned', { a: T.clock(S.secs(N.a), 1), b: T.clock(S.secs(N.b), 1) }) : t('audio.fx.noise_auto');
    $('au-nr-learn').disabled = !S.sel || A.job.busy();
    $('au-nr-forget').hidden = !N;
  }
  function show() {
    const k = kind();
    for (const box of document.querySelectorAll('#au-g-fx .au-fx')) box.hidden = !box.dataset.fx.split(' ').includes(k);
    outputs(); where();
    if (k === 'eq') g.requestAnimationFrame(curve);
  }
  function busy() { for (const id of ['au-fx-preview', 'au-fx-apply']) $(id).disabled = A.job.busy() || !S.doc; where(); }

  function init(gd) {
    guard = gd || guard;
    restore();
    $('au-fx').addEventListener('change', () => { show(); save(); });
    for (const el of document.querySelectorAll('#au-g-fx input, #au-g-fx select')) {
      if (el.id === 'au-fx' || el.id === 'au-eq-preset') continue;
      el.addEventListener('input', () => { if (/^au-eq-/.test(el.id)) { matchPreset(); curve(); } outputs(); where(); });
      el.addEventListener('change', save);
    }
    $('au-eq-preset').addEventListener('change', () => { const p = A.eq.PRESETS[$('au-eq-preset').value]; if (p) set('eq', p); });
    $('au-fx-apply').addEventListener('click', () => guard(A.edit.apply(kind(), values())));
    $('au-fx-preview').addEventListener('click', () => guard(A.edit.preview(kind(), values())));
    $('au-nr-learn').addEventListener('click', () => guard(A.edit.learnNoise().then((n) => { if (n && g.SlopUI) g.SlopUI.toast(t('audio.fx.noise_got')); })));
    $('au-nr-forget').addEventListener('click', () => A.edit.forgetNoise());
    S.on(busy);
    A.job.on(busy);
    if (g.ResizeObserver) new g.ResizeObserver(() => { if (kind() === 'eq') curve(); }).observe($('au-eq-curve'));
    g.addEventListener('slop-theme', () => g.requestAnimationFrame(curve));
    show(); busy();
  }
  A.fx = { init, kind, values, set, redraw: show, KINDS };
})(typeof window !== 'undefined' ? window : globalThis);
