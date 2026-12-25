/* Slop Stems: the app's state and what the buttons, the keys and the assistant ask of it. One song at a time; its splits
 * are kept per kind (instant, ai) while the song is open, so going back to one is instant. What the person edits (the
 * mixer, the karaoke settings, the kind of split) goes through history.js: Ctrl+Z and Ctrl+Shift+Z.
 *   state()  { song: { name, buffer, mono, seconds }, facts: { tempo, key, sameness } | null, mode, opts, split, mix, out, exporting }
 *   open(file), setMode(mode), setOpts(opts, key), setOut(patch), change(index, patch, key), undo(), redo(),
 *   run() (the main action), download(), toDrive(), cancel(), removeModel(), copyFacts(), pick()
 * The view and the panel draw from state(); main.js passes the changes on (onChange). Classic script: SlopStems.app. */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const toast = (m) => g.SlopUI && g.SlopUI.toast(m);
  const KEY = 'slop.stems.settings';
  const load = () => { try { return JSON.parse(g.localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const saved = load();
  const st = {
    song: null, facts: null, mode: saved.mode === 'ai' ? 'ai' : 'instant', opts: S.karaoke.clean(saved.opts), split: null, mix: [], cache: {},
    out: { what: saved.what === 'each' ? 'each' : 'mix', format: saved.format === 'mp3' ? 'mp3' : 'wav', kbps: [128, 192, 320].includes(saved.kbps) ? saved.kbps : 192 },
    exporting: false, note: '',
  };
  const hist = S.history.create();
  let changed = () => {}, seq = 0, timer = 0;
  const persist = () => { try { g.localStorage.setItem(KEY, JSON.stringify({ mode: st.mode, opts: st.opts, what: st.out.what, format: st.out.format, kbps: st.out.kbps })); } catch (e) { /* private mode: not kept */ } };
  const snapshot = () => ({ mode: st.mode, opts: st.opts, mix: st.mix, split: st.split ? st.split.mode : null });
  const note = (m) => { st.note = m || ''; changed('note'); };
  const quiet = (e) => { if (e && e.name !== 'AbortError') { console.error(e); toast(e.message); note(e.message); } };

  /** Shows a split: the mixer as it was left on it (or its start), the player on it. */
  function use(split) {
    st.split = split;
    st.mix = split.mix || S.mixer.fresh(split.stems.map((s) => s.id), split.mode);
    split.mix = st.mix;
    changed('split');
  }
  async function open(file) {
    const song = await S.audio.decode(file), my = ++seq;   // a file that cannot be read leaves the song (and its job) as they were
    S.split.cancel();
    st.song = { name: file.name || t('stems.app.untitled'), buffer: song.buffer, mono: song.mono, seconds: song.seconds, sample: file.name === S.audio.sampleName() };
    st.facts = null; st.cache = {}; st.split = null; hist.clear(); note('');
    changed('song');
    use({ mode: 'original', stems: [{ id: 'original', buffer: song.buffer }] });
    const [l, r] = S.audio.channels(song.buffer);
    S.engine.setSong(l, r, S.audio.RATE);
    auto();   // the karaoke first (it is what most people came for), the tempo and key right after it
    try {
      const f = await S.split.analyse();
      if (my !== seq) return file.name;
      st.facts = f; changed('facts');
      if (f.sameness > 0.97) note(t('stems.app.mono_note'));
    } catch (e) { quiet(e); }
    return file.name;
  }
  /** The instant split runs by itself (it needs no download); the AI split waits for its button. */
  function auto() {
    if (!st.song) return;
    if (st.mode === 'instant') {
      const c = st.cache.instant;
      if (c && JSON.stringify(c.opts) === JSON.stringify(st.opts)) { if (st.split !== c) use(c); return; }
      karaoke().catch(quiet);
    } else if (st.cache.ai) { if (st.split !== st.cache.ai) use(st.cache.ai); }
    else changed('mode');
  }
  async function karaoke() {
    const opts = Object.assign({}, st.opts), my = seq;
    const stems = await S.split.karaoke(opts);
    if (my !== seq) return null;
    const was = st.cache.instant, split = { mode: 'instant', stems, opts, mix: was && was.mix };   // new settings keep the mixer as it was
    st.cache.instant = split;
    use(split);
    return split;
  }
  async function ai() {
    if (!st.song) throw new Error(t('stems.err.no_song'));
    if (st.song.seconds > S.audio.AI_SECONDS) throw new Error(t('stems.err.ai_long', { max: S.audio.AI_SECONDS / 60 }));
    const my = seq, r = await S.split.ai();
    if (!r || my !== seq) { changed('mode'); return null; }
    const split = { mode: 'ai', stems: r.stems, backend: r.backend };
    st.cache.ai = split;
    if (st.mode === 'ai') use(split);
    const ran = t(r.backend === 'webgpu' ? 'stems.app.ran_gpu' : 'stems.app.ran_cpu');
    note(st.song.sample ? `${ran} ${t('stems.app.sample_ai')}` : ran);
    return split;
  }

  /** Back (or forward) to a state: the mixer of the split it was on, the kind of split and the karaoke settings. */
  function apply(s) {
    const modeWas = st.mode, optsWas = JSON.stringify(st.opts), target = s.split && (s.split === 'original' ? null : st.cache[s.split]);
    st.mode = s.mode; st.opts = s.opts; persist();
    if (target) target.mix = s.mix;
    if (st.split && st.split.mode === s.split) { st.mix = s.mix; st.split.mix = s.mix; }
    if (st.mode !== modeWas || JSON.stringify(st.opts) !== optsWas) auto();
    changed('mix');
  }
  function setMode(mode) {
    if (mode === st.mode || !['instant', 'ai'].includes(mode)) return;
    hist.record(snapshot(), null);
    st.mode = mode; persist();
    changed('mode');
    auto();
  }
  function setOpts(opts, key) {
    const next = S.karaoke.clean(Object.assign({}, st.opts, opts));
    if (JSON.stringify(next) === JSON.stringify(st.opts)) return;
    hist.record(snapshot(), key || null);
    st.opts = next; persist();
    changed('opts');
    clearTimeout(timer);
    if (st.mode === 'instant') timer = setTimeout(auto, 200);
  }
  function setOut(patch) { Object.assign(st.out, patch); persist(); changed('out'); }
  function change(i, patch, key) {
    if (!st.mix[i]) return;
    hist.record(snapshot(), key);
    st.mix = st.mix.map((m, k) => (k === i ? Object.assign({}, m, patch) : m));
    if (st.split) st.split.mix = st.mix;
    changed('mix');
  }
  const undo = () => { const s = hist.undo(snapshot()); if (s) apply(s); return !!s; };
  const redo = () => { const s = hist.redo(snapshot()); if (s) apply(s); return !!s; };

  /** Export with the panel's foot showing Cancel; a cancel is quiet, any other failure is said in plain words. */
  async function exporting(work) {
    if (!st.split) throw new Error(t('stems.err.no_song'));
    st.exporting = true; changed('job');
    try { return await work(); } finally { st.exporting = false; changed('job'); }
  }
  const download = (o) => exporting(() => S.exporter.download(Object.assign({}, st.out, o)).then((name) => { toast(t('stems.app.downloaded', { name })); return name; }));
  const toDrive = (o) => exporting(() => S.exporter.toDrive(Object.assign({}, st.out, o)).then((r) => { toast(r.names.length === 1 ? t('stems.app.saved_one', { name: r.names[0] }) : t('stems.app.saved_drive', { n: r.names.length })); return r; }));
  function run() {
    if (!st.song) return pick();
    if (st.mode === 'ai' && (!st.split || st.split.mode !== 'ai')) return ai().catch(quiet);
    return download().catch(quiet);
  }
  function cancel() { S.split.cancel(); if (st.exporting) S.engine.cancel(); note(t('stems.app.cancelled')); }
  async function removeModel() {
    const ok = await g.SlopUI.confirm(t('stems.panel.remove_model'), t('stems.app.remove_model_q', { size: g.SlopFirstRun ? g.SlopFirstRun.size(S.model.bytes()) : '' }), t('stems.panel.remove_model'), { danger: true });
    if (!ok) return false;
    await S.model.remove();
    changed('mode');
    return true;
  }
  function factsText() {
    const f = st.facts;
    if (!f) return '';
    const parts = [];
    if (f.tempo) parts.push(S.words.bpmText(f.tempo.bpm));
    if (f.key) parts.push(`${S.words.keyText(f.key)} (${f.key.camelot})`);
    return parts.join(', ');
  }
  async function copyFacts() {
    const text = factsText();
    if (!text) return '';
    try { await g.navigator.clipboard.writeText(text); toast(t('stems.app.copied', { text })); } catch (e) { toast(text); }   // outtake-ok: the found tempo and key as text, not a file
    return text;
  }
  const pick = () => g.SlopIntake.pick({ to: 'stems', multiple: false });

  S.app = {
    state: () => st, onChange: (fn) => { changed = fn; }, open, setMode, setOpts, setOut, change, undo, redo, run, ai, karaoke,
    download, toDrive, cancel, removeModel, copyFacts, factsText, pick, history: hist,
  };
})(window);
