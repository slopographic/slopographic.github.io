/* Slop Audio: boot. The suite's View · Panel layout (shared/frame, SlopFrame): the wave, its tools and the line of news in
 * the middle; Selection, Effect, Files and Save as on the right with Download at the panel's foot (a bottom sheet on
 * phones whose closed state keeps Download in reach). The header is SlopAppBar with Open only (and the shared buttons).
 * Before a file: what the app does, Open and two samples. Files come in through shared/intake (io.js) and go out through
 * SlopOuttake (export.js). Leaving the page with edits not saved asks first. Classic script, after the other audio
 * scripts. Exposes SlopAudio.app for commands.js, ai-commands.js and the tests. */
(function (g) {
  'use strict';
  const A = g.SlopAudio, S = A.state, $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let frame = null, bar = null, dirty = false;

  /** Runs an action; an error is told in plain words (a cancelled job says nothing more). */
  function guard(p) {
    return Promise.resolve(p).catch((e) => {
      if (e && e.name === 'AbortError') return undefined;
      console.warn(e);
      if (g.SlopUI) g.SlopUI.toast((e && e.message) || String(e), 6000);
      return undefined;
    });
  }
  function setDirty(on) { dirty = !!on; if (bar && bar.setDirty) bar.setDirty(dirty); }
  function shape() {
    const has = !!S.doc;
    $('au-empty').hidden = has;
    $('au-editor').hidden = !has;
    document.body.classList.toggle('au-has-doc', has);
    if (has) g.requestAnimationFrame(() => A.wave.redraw());
  }
  function bindOut() {   // a saved file clears the "not saved" mark
    for (const k of ['download', 'toDrive']) {
      const f = A.out[k];
      A.out[k] = (o) => f(o).then((r) => { if (r) setDirty(false); return r; });
    }
  }

  function boot() {
    bar = g.SlopAppBar.mount($('au-bar'), { home: '../', title: g.slopAppName ? g.slopAppName('audio') : 'Slop Audio', subtitle: t('audio.app.subtitle'), actions: [], menu: [] });   // i18n-ignore: the app's name
    const openAction = () => [{ id: 'open', label: t('audio.app.open'), icon: 'open', onClick: () => g.SlopIntake.pick({ to: 'audio', multiple: true }) }];
    bar.setActions(openAction());
    frame = g.SlopFrame.mount($('au-main'), { list: null, view: $('au-view'), panel: $('au-panel'), panelLabel: 'audio.panel.aria',
      storageKey: 'audio', command: false, phone: '(max-width: 860px)', phoneButton: false, width: 330, min: 280, max: 480 });
    A.wave.init({ main: $('au-wave'), over: $('au-over'), onSeek: (x) => A.tools.seek(x) });
    A.panel.init(frame, guard);
    A.tools.init(guard);
    bindOut();
    $('au-panel-open').addEventListener('click', () => frame.openSheet());
    $('au-open-empty').addEventListener('click', () => g.SlopIntake.pick({ to: 'audio', multiple: true }));
    $('au-sample-tune').addEventListener('click', () => guard(A.io.sample('tune')));
    $('au-sample-voice').addEventListener('click', () => guard(A.io.sample('voice')));
    A.io.register();
    g.SlopIntake.dropTarget($('au-view'), { to: 'audio' });
    S.on((what) => {   // an edit not saved yet marks the bar (and asks before leaving); a new file or undoing them all does not
      if (what !== 'doc') return;
      setDirty(S.canUndo);
      shape();
      A.out.stale();
    });
    g.addEventListener('beforeunload', (e) => { if (dirty && S.doc) { e.preventDefault(); e.returnValue = ''; } });
    shape();
    // a language change: the bar's words, the panel's titles and notes, the tools' tooltips
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => { bar.setSubtitle(t('audio.app.subtitle')); bar.setActions(openAction()); A.panel.relabel(); A.tools.sync(); A.wave.redraw(); });
    if (g.SlopHub) g.SlopHub.register('audio');
    A.io.launch();
  }
  A.app = {
    guard, frame: () => frame, dirty: () => dirty,
    open: (files, mode) => A.io.open(files, mode),
    close() { A.player.stop(true); S.load(null, ''); setDirty(false); },
  };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('audio.err.boot', { why: e.message })); }
    document.body.classList.add('ready');
  });
})(typeof window !== 'undefined' ? window : globalThis);
