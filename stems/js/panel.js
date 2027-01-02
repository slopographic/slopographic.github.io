/* Slop Stems: the right panel (SlopFrame's panel; a bottom sheet on phones whose foot always shows). Its sections are the
 * page's own controls (#st-settings in index.html): Split (Instant karaoke or AI: 4 stems, and the model's state), Karaoke
 * (strength and the two cut-offs), Tempo and key (what was found, Copy, Tap tempo) and Export (what you hear or each stem,
 * WAV or MP3). The main button is at the foot: Open song…, Split into 4 stems, Download (with Save to Slop Drive and
 * Open in…), or Cancel while a job runs. The controls only ask main.js (SlopStems.app) for changes. Classic script:
 * SlopStems.panel.
 *   mount(panelEl)   the sections and the wiring;  paint()   every value, note and the foot from the app's state
 *   footer()         the foot alone (after a job's step) */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const A = () => S.app;
  let side = null, taps = [], modelState = 'needs-download';
  const NOTE = { C: 'c', 'C♯': 'cs', 'D♭': 'db', D: 'd', 'E♭': 'eb', E: 'e', F: 'f', 'F♯': 'fs', G: 'g', 'G♯': 'gs', 'A♭': 'ab', A: 'a', 'B♭': 'bb', B: 'b' };

  /** 'A minor' in the page's language (the note names too: Swedish says H for B). */
  const keyText = (k) => t('stems.key.' + k.mode, { note: t('stems.note.' + (NOTE[k.note] || 'c')) });
  const sure = (v) => (v >= 0.6 ? 'high' : v >= 0.3 ? 'medium' : 'low');   // as core/analysis.js confidence()
  const bpmText = (v) => t('stems.facts.bpm', { bpm: Number.isInteger(v) ? String(v) : v.toFixed(1) });
  S.words = { keyText, bpmText };

  let groups = [];   // the page's own groups, found once: render() moves them into the panel
  function sections() {
    if (!groups.length) groups = [...document.querySelectorAll('#st-settings > .st-group')];
    side.render(groups.map((gr) => ({ key: gr.id, title: t(gr.dataset.key), settings: gr })));
  }
  function seg(id, value) { for (const b of document.querySelectorAll(`#${id} button`)) b.setAttribute('aria-pressed', String(b.dataset.v === value)); }
  const outputs = (o) => {
    $('st-strength-out').textContent = Math.round(o.strength * 100) + ' %';
    $('st-low-out').textContent = o.low ? t('stems.panel.hz', { n: Math.round(o.low) }) : t('stems.panel.off');
    $('st-high-out').textContent = o.high >= 20000 ? t('stems.panel.off') : t('stems.panel.khz', { n: Math.round(o.high / 1000) });
  };

  function facts() {
    const st = A().state(), f = st.facts, box = $('st-facts-grid');
    box.replaceChildren();
    const row = (label, value, more) => {
      const r = document.createElement('div'); r.className = 'st-fact';
      const a = document.createElement('span'); a.className = 'st-fact-k'; a.textContent = label;
      const b = document.createElement('strong'); b.className = 'st-fact-v'; b.textContent = value;
      const c = document.createElement('span'); c.className = 'st-fact-more'; c.textContent = more || '';
      r.append(a, b, c); box.append(r);
    };
    if (!st.song) { row(t('stems.facts.tempo'), '–'); row(t('stems.facts.key'), '–'); return; }
    if (!f) { row(t('stems.facts.tempo'), t('stems.facts.finding')); row(t('stems.facts.key'), t('stems.facts.finding')); return; }
    const tp = f.tempo, k = f.key;
    row(t('stems.facts.tempo'), tp ? bpmText(tp.bpm) : t('stems.facts.none'), tp ? t('stems.facts.tempo_more', { half: bpmText(tp.half), double: bpmText(tp.double), sure: t('stems.conf.' + sure(tp.confidence)) }) : '');
    row(t('stems.facts.key'), k ? `${keyText(k)} · ${k.camelot}` : t('stems.facts.none'), k ? t('stems.facts.key_more', { relative: keyText(k.relative), sure: t('stems.conf.' + sure(k.confidence)) }) : '');
  }

  async function model() {
    const st = A().state();
    $('st-model').hidden = st.mode !== 'ai';
    if (st.mode !== 'ai') return;
    modelState = await S.model.status();
    const size = g.SlopFirstRun ? g.SlopFirstRun.size(S.model.bytes()) : Math.round(S.model.bytes() / 1048576) + ' MB';
    $('st-model-line').textContent = modelState === 'installed' ? t('stems.panel.model_ready', { size }) : modelState === 'unavailable' ? t('stems.err.no_store') : t('stems.panel.model_missing', { size });
    $('st-model-get').hidden = modelState !== 'needs-download';
    $('st-model-remove').hidden = modelState !== 'installed';
    footer();
  }

  function paint() {
    const st = A().state();
    seg('st-mode', st.mode);
    $('st-mode-note').textContent = t(st.mode === 'ai' ? 'stems.panel.ai_note' : 'stems.panel.instant_note');
    $('st-g-karaoke').hidden = st.mode !== 'instant';
    const sec = $('st-g-karaoke').closest('.sf-sec');
    if (sec) sec.hidden = st.mode !== 'instant';
    $('st-strength').value = String(Math.round(st.opts.strength * 100));
    $('st-low').value = String(st.opts.low);
    $('st-high').value = String(Math.min(20, Math.round(st.opts.high / 1000)));
    outputs(st.opts);
    seg('st-what', st.out.what);
    seg('st-format', st.out.format);
    for (const op of $('st-kbps').options) op.textContent = t('stems.panel.kbps_n', { n: op.value });
    $('st-kbps').value = String(st.out.kbps);
    $('st-kbps-row').hidden = st.out.format !== 'mp3';
    $('st-export-note').textContent = st.split ? t('stems.panel.export_note', { file: S.exporter.describe(st.out) }) : '';
    facts();
    model();
    footer();
  }

  function footer() {
    if (!side) return;
    const st = A().state(), job = S.split.job(), busy = job && !job.quiet, app = A();
    let acts;
    if (busy || st.exporting) acts = [{ id: 'st-cancel', label: t('menu.cancel'), primary: true, run: () => app.cancel() }];
    else if (!st.song) acts = [{ id: 'st-open', label: t('stems.app.open'), primary: true, run: () => app.pick() }];
    else {
      const needAi = st.mode === 'ai' && (!st.split || st.split.mode !== 'ai'), ready = !!st.split;
      const open = ready ? S.exporter.openInItems(st.out) : [];
      acts = [
        needAi ? { id: 'st-run', label: modelState === 'installed' ? t('stems.panel.split_ai') : t('stems.panel.split_ai_get'), primary: true, run: () => app.run() } : null,
        ready ? { id: 'st-download', label: t('ui.download'), primary: !needAi, run: () => app.download() } : null,
        ready ? { id: 'st-drive', label: t('stems.panel.to_drive'), run: () => app.toDrive() } : null,
        open.length ? { id: 'st-openin', label: t('stems.panel.open_in'), menu: open } : null,
      ];
    }
    side.footer(acts.filter(Boolean), { stack: true, more: t('ui.settings'), note: st.song && !busy ? t('stems.panel.foot_note') : '' });
  }

  function wire() {
    const app = A();
    for (const b of document.querySelectorAll('#st-mode button')) b.addEventListener('click', () => app.setMode(b.dataset.v));
    for (const b of document.querySelectorAll('#st-what button')) b.addEventListener('click', () => app.setOut({ what: b.dataset.v }));
    for (const b of document.querySelectorAll('#st-format button')) b.addEventListener('click', () => app.setOut({ format: b.dataset.v }));
    $('st-kbps').addEventListener('change', (e) => app.setOut({ kbps: Number(e.target.value) }));
    // the karaoke: the numbers follow the slider at once; the song is split again when it is let go
    const read = () => ({ strength: Number($('st-strength').value) / 100, low: Number($('st-low').value), high: Number($('st-high').value) >= 20 ? 20000 : Number($('st-high').value) * 1000 });
    for (const id of ['st-strength', 'st-low', 'st-high']) {
      $(id).addEventListener('input', () => outputs(read()));
      $(id).addEventListener('change', () => app.setOpts(read(), id));
    }
    $('st-model-get').addEventListener('click', () => S.model.get().then(() => model()));
    $('st-model-remove').addEventListener('click', () => app.removeModel());
    $('st-copy').addEventListener('click', () => app.copyFacts());
    $('st-tap').addEventListener('click', () => {
      const now = g.performance.now();
      taps.push(now);
      const bpm = S.tempo.fromTaps(taps);
      if (taps.length > 40) taps = taps.slice(-20);
      $('st-tap-note').textContent = bpm ? t('stems.panel.tapped', { bpm: bpmText(bpm) }) : t('stems.panel.tap_more');
    });
  }
  function mount(el) {
    side = g.SlopFrame.panel(el, { title: t('stems.app.panel') });
    sections();
    wire();
    paint();
  }
  S.panel = { mount, paint, footer, redraw: () => { if (side) { side.setTitle(t('stems.app.panel')); sections(); paint(); } }, keyText, bpmText };
})(window);
