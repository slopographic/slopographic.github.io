/* Slop Speak: boot. The suite's View · Panel layout (shared/frame, SlopFrame): the text in the middle (view.js), on the
 * right the voice, speed and pitch, the reading view and the audio file settings, with the main button at the panel's
 * foot (Read aloud, then Pause or Resume and Stop; Save as audio, then Download, Save to Slop Drive and Open in…), a
 * bottom sheet on phones whose closed state keeps that foot in view. The header is SlopAppBar (Open a file…). Files come
 * in through shared/intake (spec 'speak': Open, a drop on the text, Slop Drive, ?drive=), read by files.js.
 * Classic script, after the other Speak scripts. Exposes SlopSpeak.app for commands.js, ai-commands.js and the tests. */
(function (g) {
  'use strict';
  const R = g.SlopSpeak, $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const toast = (m) => g.SlopUI.toast(m);
  let reader = null, frame = null, side = null, bar = null, pieces = null, piecesOf = null, fileName = '';

  /** The text's pieces, cut again only when the text changed. */
  function list() {
    const text = R.view.text();
    if (piecesOf !== text) { pieces = R.sentences.split(text); piecesOf = text; }
    return pieces;
  }
  const state = () => (reader ? reader.state : 'idle');
  function stats() {
    const text = R.view.text(), n = R.voices.words(text), on = state() !== 'idle';
    R.view.stats(n, R.voices.seconds(n, R.settings.get().rate), on ? reader.index : 0, on ? list().length : 0);
  }
  function syncFooter() {
    const st = state(), sv = R.save.state(), made = R.save.result(), has = !!R.view.text().trim(), can = R.reader.available();
    const p = R.save.progress(), fmt = R.settings.get().format.toUpperCase();
    const acts = [
      { id: 'sp-play', label: st === 'playing' ? t('speak.app.pause') : st === 'paused' ? t('speak.app.resume') : t('speak.app.read'), primary: true, disabled: !has || !can, run: () => toggle() },
      st !== 'idle' ? { id: 'sp-stop', label: t('speak.app.stop'), run: () => stop() } : null,
      sv === 'idle' ? { id: 'sp-make', label: made ? t('speak.save.again') : t('speak.save.make'), disabled: !has, run: () => R.save.make() }
        : { id: 'sp-cancel', label: sv === 'download' ? t('speak.save.cancel_download') : t('speak.save.cancel_n', { done: p.done, total: p.total }), run: () => R.save.cancel() },
      made ? { id: 'sp-download', label: t('speak.save.download', { format: fmt }), run: () => R.save.download() } : null,
      made ? { id: 'sp-drive', label: t('speak.save.to_drive'), run: () => R.save.toDrive().catch((e) => toast(e.message)) } : null,
      made ? { id: 'sp-openin', label: t('speak.save.open_in'), menu: () => R.save.openInItems() } : null,
      made ? { id: 'sp-discard', label: t('speak.save.discard'), run: () => R.save.discard() } : null,
    ];
    side.footer(acts.filter(Boolean), { stack: true, more: t('ui.settings'), note: t('speak.app.keys', { key: g.SlopCmd && g.SlopCmd.format ? g.SlopCmd.format('Mod+Enter') : 'Ctrl+Enter' }) });
    R.view.mode(st === 'playing' ? t('speak.app.reading') : st === 'paused' ? t('speak.app.paused') : '');
    bar.setActions([{ id: 'open', label: t('speak.app.open'), icon: 'open', onClick: () => open() }]);
    stats();
  }
  function applyVoice() { if (reader) reader.set({ voice: R.settings.voice(), rate: R.settings.get().rate, pitch: R.settings.get().pitch }); }

  /** Read aloud from piece `from`, from the caret's sentence when nothing is being read, or go on where it paused. */
  function play(from) {
    if (!R.view.text().trim()) { toast(t('speak.err.no_text')); return false; }
    if (!R.reader.available()) { toast(t('speak.set.no_voices')); return false; }
    const ps = list();
    if (reader.pieces !== ps) reader.load(ps);
    R.view.reading(ps);
    applyVoice();
    const at = from != null ? from : state() === 'idle' ? Math.max(0, R.sentences.at(ps, R.view.caret())) : null;
    reader.play(at);
    if (frame.isPhone()) frame.showView();
    return true;
  }
  function toggle() { if (state() === 'idle') return play(); reader.toggle(); return true; }
  function stop() { if (reader) reader.stop(); edit(); }
  /** Back to the text box, the caret at the sentence that was being read. */
  function edit() {
    const i = R.view.current(), p = pieces && pieces[i];
    if (reader && reader.state !== 'idle') reader.stop();
    R.view.reading(null);
    const box = $('sp-text');
    if (p) { box.focus({ preventScroll: true }); box.setSelectionRange(p.start, p.start); }
    syncFooter();
  }
  function open() { if (state() !== 'idle') stop(); return g.SlopIntake.pick({ to: 'speak', multiple: false }); }
  function name(n) { fileName = n || ''; $('sp-name').textContent = n || t('speak.app.untitled'); if (!n) $('sp-name').setAttribute('data-i18n', 'speak.app.untitled'); else $('sp-name').removeAttribute('data-i18n'); }
  function setText(text, o) { if (state() !== 'idle') stop(); R.view.setText(text, { undoable: true }); name(o && o.name); if (!o || !o.keep) R.save.discard(); }
  function sample() { setText(t('speak.app.sample_text')); R.view.focus(); }

  /** A file from the intake: its text replaces the box's, or goes after it (the Add or New question). */
  async function openFile(file, ctx) {
    const r = await R.files.read(file), before = R.view.text().trim();
    if (ctx && ctx.mode === 'add' && before) setText(before + '\n\n' + r.text, { name: fileName || r.name });
    else setText(r.text, { name: r.name });
    return r.name;
  }

  function boot() {
    bar = g.SlopAppBar.mount($('sp-bar'), { home: '../', title: 'Slop Speak', subtitle: t('speak.app.subtitle'), actions: [], menu: [] });   // i18n-ignore: the app's own name
    frame = g.SlopFrame.mount($('sp-main'), { list: null, view: $('sp-view'), panel: $('sp-panel'), panelLabel: 'speak.app.settings',
      storageKey: 'speak', command: false, phone: '(max-width: 860px)', phoneButton: false, width: 320, min: 280, max: 480 });
    side = g.SlopFrame.panel($('sp-panel'), { title: t('speak.app.panel') });
    const groups = [...document.querySelectorAll('#sp-settings > .sp-group')];
    const sections = () => side.render(groups.map((gr) => ({ key: gr.dataset.key, title: t(gr.dataset.key), settings: gr })));
    sections();
    $('sp-panel-open').addEventListener('click', () => frame.openSheet());
    reader = R.reader.create({
      onPiece(i) { R.view.mark(i); stats(); },
      onWord(i, s, e) { R.view.word(i, s, e); },
      onState() { syncFooter(); },
      onEnd() { R.view.reading(null); syncFooter(); },
      onError(code) { toast(t('speak.err.voice', { code })); R.view.reading(null); syncFooter(); },
    });
    R.view.wire({ changed: () => syncFooter(), playFrom: (i) => play(i), toggle, stop, next: () => reader.next(), prev: () => reader.prev(), edit });
    R.settings.init((what) => {
      if (what === 'voice' || what === 'rate') applyVoice();
      if (what === 'size') R.view.size(R.settings.get().size);
      if (what === 'file' && R.save.result()) R.save.encode(R.settings.get().format);
      syncFooter();
    });
    R.view.size(R.settings.get().size);
    $('sp-try').addEventListener('click', () => tryVoice());
    $('sp-sample').addEventListener('click', sample);
    $('sp-open').addEventListener('click', () => open());
    R.save.init(syncFooter);
    g.SlopIntake.register({ id: 'speak', limit: 1, accept: R.files.ACCEPT, hasOpen: () => !!R.view.text().trim(),
      labels: { add: 'speak.app.add_end', new: 'speak.app.replace' }, process: (file, ctx) => openFile(file, ctx) });
    g.SlopIntake.dropTarget($('sp-doc'), { to: 'speak' });
    syncFooter();
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => { sections(); R.settings.redraw(); R.save.line(); name(fileName); syncFooter(); bar.setSubtitle(t('speak.app.subtitle')); });
    if (g.SlopHub) g.SlopHub.register('speak');
    g.SlopIntake.launch({ to: 'speak' });
  }
  /** The chosen voice says the first sentence of the text (or of the sample). */
  function tryVoice() {
    const v = R.settings.voice(), s = R.settings.get();
    if (!v || !R.reader.available()) return;
    const first = R.sentences.split(R.view.text() || t('speak.app.sample_text'))[0];
    if (state() !== 'idle') reader.stop();
    const u = new g.SpeechSynthesisUtterance(first ? first.text : 'Slop Speak');   // i18n-ignore: the app's own name
    u.voice = v; u.lang = v.lang; u.rate = s.rate; u.pitch = s.pitch;
    g.speechSynthesis.cancel(); g.speechSynthesis.speak(u);
  }
  R.app = { play, toggle, stop, edit, open, sample, setText, openFile, state, apply: applyVoice, pieces: list, reader: () => reader, frame: () => frame, refresh: syncFooter, fileName: () => fileName };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) toast(t('speak.app.boot_failed', { why: e.message })); }
    document.body.classList.add('ready');
  });
})(typeof window !== 'undefined' ? window : globalThis);
