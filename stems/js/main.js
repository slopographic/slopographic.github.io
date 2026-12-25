/* Slop Stems: boot and the view. The header is SlopAppBar (Open song…, plus the shell's buttons); the suite's View · Panel
 * (shared/frame, SlopFrame): the song in the middle (its name, tempo and key, the waveform with the playhead, Play, the
 * mixer), the settings and the main button on the right, a bottom sheet on phones. Songs come in only through shared/intake
 * (spec 'stems': Open song…, the empty page's drop zone with "Try a sample song", a drop anywhere on the view, a paste,
 * ?drive= from another app's Open in…). Space plays and pauses when no control has the focus. Classic script, after the
 * other parts: SlopStems.view (for the tests).
 */
(function (g) {
  'use strict';
  const S = g.SlopStems, $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let frame = null, bar = null, zone = null, shownSplit = null;
  const A = () => S.app, P = () => S.player;
  const clock = (s) => S.mixer.clock(s);

  function actions() { return [{ id: 'open', label: t('stems.app.open'), icon: 'open', onClick: () => A().pick() }]; }
  function songHead() {
    const st = A().state(), f = st.facts;
    $('st-name').textContent = st.song ? st.song.name.replace(/\.[a-z0-9]{1,5}$/i, '') : '';
    const chips = [];
    if (st.song) {
      if (!f) chips.push([t('stems.facts.finding'), '']);
      else {
        chips.push([f.tempo ? S.words.bpmText(f.tempo.bpm) : t('stems.facts.no_tempo'), 'tempo']);
        chips.push([f.key ? `${S.words.keyText(f.key)} · ${f.key.camelot}` : t('stems.facts.no_key'), 'key']);
      }
      chips.push([clock(st.song.seconds), 'length']);
    }
    $('st-facts').replaceChildren(...chips.map(([text, kind]) => { const c = document.createElement('span'); c.className = 'st-chip'; if (kind) c.dataset.kind = kind; c.textContent = text; return c; }));
  }
  function time() {
    const st = A().state(), at = P().position();
    $('st-time').textContent = `${clock(at)} / ${clock(st.song ? st.song.seconds : 0)}`;
    S.wave.playhead(at);
  }
  function playButton() {
    const on = P().playing();
    $('st-play').setAttribute('aria-pressed', String(on));
    $('st-play-label').textContent = on ? t('stems.app.pause') : t('stems.app.play');
    $('st-play').classList.toggle('st-on', on);
  }
  /** After any change of the app's state: what changed decides what is drawn again. */
  function onChange(what) {
    const st = A().state();
    $('st-empty').hidden = !!st.song;
    $('st-work').hidden = !st.song;
    if (zone && zone.empty) zone.empty(!st.song);
    if (what === 'song') {   // a new song: the last one stops, its click and mixer go
      P().reset(); shownSplit = null; $('st-click').checked = false;
      songHead(); S.wave.show(st.song.buffer, null);
      if (frame && frame.isPhone && frame.isPhone()) frame.showView();
    }
    if (what === 'facts') { songHead(); S.wave.show(st.song.buffer, st.facts.tempo); P().click($('st-click').checked, st.facts.tempo); }
    if (st.split && st.split !== shownSplit) {
      shownSplit = st.split;
      P().set(st.split.stems);
      S.mixerUI.show(st.split.stems, st.mix);
    } else if (st.split) S.mixerUI.update(st.mix);
    if (st.split) P().gains(S.mixer.heard(st.mix));
    $('st-note').textContent = st.note;
    $('st-click').disabled = !(st.facts && st.facts.tempo);
    time();
    S.panel.paint();
  }
  function menuFor(i) {
    const st = A().state(), s = st.split && st.split.stems[i], app = A();
    if (!s) return null;
    const m = st.mix[i], name = t('stems.stem.' + s.id), fmt = st.out.format === 'mp3' ? 'MP3' : 'WAV';
    const quiet = (p) => p.catch((e) => { if (e && e.name !== 'AbortError') g.SlopUI.toast(e.message); });
    return [
      { label: t('stems.mix.solo'), check: !!m.solo, act: () => app.change(i, { solo: !m.solo }, null) },
      { label: t('stems.mix.mute'), check: !!m.mute, act: () => app.change(i, { mute: !m.mute }, null) },
      { label: t('stems.mix.reset'), disabled: m.gain === 1, act: () => app.change(i, { gain: 1 }, null) },
      '-',
      { label: t('stems.mix.download_one', { stem: name, format: fmt }), act: () => quiet(app.download({ only: i })) },
      { label: t('stems.mix.drive_one', { stem: name }), act: () => quiet(app.toDrive({ only: i })) },
    ];
  }
  function keys() {
    document.addEventListener('keydown', (e) => {
      if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey || !A().state().song) return;
      const tg = e.target, typing = g.SlopTyping ? g.SlopTyping.isTyping(tg) : /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName);
      if (typing || (tg.closest && tg.closest('button, a, [role="menu"], [role="dialog"], .sui-back'))) return;
      e.preventDefault();
      P().toggle();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.split.job() && !document.querySelector('.sui-back, .ai-ov')) A().cancel(); });
  }
  function boot() {
    bar = g.SlopAppBar.mount($('st-bar'), { home: '../', title: 'Slop Stems', subtitle: t('stems.app.subtitle'), actions: actions(), menu: [] });   // i18n-ignore: the app's name
    frame = g.SlopFrame.mount($('st-main'), { list: null, view: $('st-view'), panel: $('st-panel'), panelLabel: 'stems.app.panel',
      storageKey: 'stems', command: false, phone: '(max-width: 860px)', phoneButton: false, width: 330, min: 280, max: 480 });
    S.model.install();
    S.panel.mount($('st-panel'));
    S.mixerUI.mount($('st-mixer'), { change: (i, patch, key) => A().change(i, patch, key), menu: menuFor });
    S.wave.mount($('st-wave'), { canvas: $('st-canvas'), head: $('st-head'), onSeek: (s) => P().seek(s), words: (s, total) => t('stems.app.position_of', { at: clock(s), total: clock(total) }) });
    A().onChange(onChange);
    S.split.on(() => { S.panel.footer(); const busy = !!S.split.job(); $('st-mixer').classList.toggle('st-busy', busy); });
    P().on(() => { playButton(); time(); });
    let raf = 0;
    const tick = () => { time(); raf = P().playing() ? g.requestAnimationFrame(tick) : 0; };
    P().on((s) => { if (s.playing && !raf) raf = g.requestAnimationFrame(tick); });
    $('st-play').addEventListener('click', () => P().toggle());
    $('st-rewind').addEventListener('click', () => P().seek(0));
    $('st-click').addEventListener('change', (e) => { const f = A().state().facts; P().click(e.target.checked, f && f.tempo); });
    $('st-panel-open').addEventListener('click', () => frame.openSheet());
    g.SlopIntake.register({ id: 'stems', limit: 1,
      accept: { types: ['audio/*', 'video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska', 'video/ogg'], exts: ['.mp3', '.wav', '.flac', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.aif', '.aiff', '.weba', '.mp4', '.m4v', '.webm', '.mov', '.mkv'], noun: 'stems.app.noun' },
      process: (file) => A().open(file) });
    zone = g.SlopDrop.attach($('st-drop'), {
      intake: 'stems', targets: [$('st-drop'), $('st-view')], label: 'stems.drop.label', hint: 'stems.drop.hint',
      preview: { steps: ['stems.drop.step1', 'stems.drop.step2', 'stems.drop.step3'] },
      sample: { label: 'stems.drop.sample', files: () => [S.audio.sample()] },
    });
    keys();
    onChange('boot');
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => {
      bar.setSubtitle(t('stems.app.subtitle')); bar.setActions(actions());
      S.panel.redraw(); songHead(); playButton();
      const st = A().state(); if (st.split) S.mixerUI.show(st.split.stems, st.mix);
    });
    if (g.SlopHub) g.SlopHub.register('stems');
    g.SlopIntake.launch({ to: 'stems' });
  }
  S.view = { frame: () => frame, bar: () => bar, zone: () => zone };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('stems.app.boot_failed', { why: e.message })); }
    document.body.classList.add('ready');
  });
})(window);
