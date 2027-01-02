/* Slop Audio: the tools under the wave: Play/Pause, Stop, Loop and the time; Undo and Redo; Cut, Copy, Paste, Delete,
 * Trim and More (fades, normalise, reverse, silence, insert silence, select all, a ringtone); the zoom. The same edits are
 * on the wave's right-click menu (SlopCtx: also the Menu key and Shift+F10) and in Ctrl+K (commands.js). Each button says
 * its shortcut in its tooltip. Classic script, after panel.js: SlopAudio.tools.
 *   init(guard)          wires the buttons and menus
 *   togglePlay(), play(), stop()   Space plays the selection (or from the playhead) and pauses where it is; Stop goes back
 *   menuItems()          the edits as SlopUI menu items (the More button and the wave's menu)
 *   sync()               the buttons' states again */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), S = A.state, P = A.player, E = A.edit;
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let guard = (p) => p, loop = false, from = 0, timeFrame = 0;
  // id → [the words, the shortcut shown in the tooltip]
  const TIPS = {
    'au-play': ['audio.tools.play', 'Space'], 'au-stop': ['audio.tools.stop', ''], 'au-loop': ['audio.tools.loop', 'L'],
    'au-undo': ['ui.undo', 'Ctrl+Z'], 'au-redo': ['ui.redo', 'Ctrl+Shift+Z'], 'au-cut': ['ui.cut', 'Ctrl+X'], 'au-copy': ['ui.copy', 'Ctrl+C'],
    'au-paste': ['ui.paste', 'Ctrl+V'], 'au-del': ['ui.delete', 'Delete'], 'au-trim': ['audio.tools.trim_tip', 'T'], 'au-more': ['audio.tools.more', ''],
    'au-zoom-out': ['ui.zoom_out', '-'], 'au-zoom-in': ['ui.zoom_in', '+'], 'au-zoom-sel': ['audio.tools.zoom_sel', 'Z'], 'au-zoom-fit': ['audio.tools.zoom_fit', '0'],
  };
  const mac = /Mac|iPhone|iPad/.test(g.navigator.platform || g.navigator.userAgent || '');
  const keyText = (k) => (mac ? k.replace('Ctrl+', '⌘').replace('Shift+', '⇧') : k);
  function tips() {
    for (const id in TIPS) {
      const b = $(id), [k, key] = TIPS[id], words = id === 'au-play' && P.playing() ? t('audio.tools.pause') : t(k);
      b.title = key ? `${words} (${keyText(key)})` : words;
      b.setAttribute('aria-label', words);
    }
  }

  function play() {
    const d = S.doc;
    if (!d || !d.len) return;
    from = S.cursor >= d.len ? 0 : S.cursor;
    if (S.sel) P.play(d, S.sel.a, S.sel.b, { loop });
    else P.play(d, from, d.len, { loop });
    sync(); A.wave.redraw(); clock();
  }
  /** Pause: the playhead stays where it was heard (inside the selection, the selection stays). */
  function pause() {
    const at = P.position(), was = P.previewing();
    P.stop(true);
    if (at != null && !was) S.setCursor(at);
    sync(); A.wave.redraw();
  }
  function togglePlay() { if (P.playing()) pause(); else play(); }
  function stop() { const was = P.playing() && !P.previewing(); P.stop(true); if (was) S.setCursor(S.sel ? S.sel.a : from); sync(); A.wave.redraw(); clock(); }
  /** A click on the wave while playing goes on from there. */
  function seek(x) { if (P.playing() && !P.previewing() && !S.sel) { from = x; P.play(S.doc, x, S.doc.len, { loop }); } clock(); }
  function setLoop(on) { loop = !!on; $('au-loop').setAttribute('aria-pressed', String(loop)); if (P.playing() && !P.previewing()) play(); }

  function clock() {
    cancelAnimationFrame(timeFrame);
    const at = P.playing() ? P.position() : null, T = A.time;
    $('au-time').textContent = `${T.clock(S.secs(at != null ? at : S.cursor))} / ${T.clock(S.duration())}`;
    if (P.playing()) timeFrame = requestAnimationFrame(clock);
  }
  function selInfo() {
    const T = A.time;
    $('au-selinfo').textContent = !S.doc ? '' : S.sel ? t('audio.tools.sel_info', { a: T.clock(S.secs(S.sel.a)), b: T.clock(S.secs(S.sel.b)), len: T.span(S.secs(S.sel.b - S.sel.a)) }) : t('audio.tools.no_sel_info');
  }
  function sync() {
    const has = !!(S.doc && S.doc.len), busy = A.job.busy(), sel = !!S.sel, playing = P.playing();
    $('au-play').classList.toggle('au-on', playing);
    $('au-play').querySelector('svg').innerHTML = playing ? '<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>' : '<path d="M7 5v14l12-7z"/>';
    $('au-play').querySelector('.au-tb-txt').textContent = playing ? t('audio.tools.pause') : t('audio.tools.play');
    const off = { 'au-play': !has, 'au-stop': !playing, 'au-undo': !S.canUndo || busy, 'au-redo': !S.canRedo || busy, 'au-cut': !sel || busy, 'au-copy': !sel,
      'au-paste': !has || !S.clip || busy, 'au-del': !sel || busy, 'au-trim': !sel || busy, 'au-more': !has, 'au-zoom-sel': !sel, 'au-zoom-in': !has, 'au-zoom-out': !has, 'au-zoom-fit': !has };
    for (const id in off) $(id).disabled = off[id];
    tips(); selInfo();
  }

  const run = (fn) => () => guard(Promise.resolve().then(fn));
  function menuItems() {
    const has = !!(S.doc && S.doc.len), sel = !!S.sel, busy = A.job.busy(), fx = (k) => A.fx.values(k);
    return [
      { label: t('ui.cut'), key: 'Ctrl+X', disabled: !sel || busy, act: run(E.cut) },
      { label: t('ui.copy'), key: 'Ctrl+C', disabled: !sel, act: run(E.copy) },
      { label: t('ui.paste'), key: 'Ctrl+V', disabled: !has || !S.clip || busy, act: run(E.paste) },
      { label: t('ui.delete'), key: 'Delete', disabled: !sel || busy, act: run(E.del) },
      { label: t('audio.tools.trim_tip'), key: 'T', disabled: !sel || busy, act: run(E.trim) },
      '-',
      { label: t('audio.op.fade_in'), disabled: !has || busy, act: run(() => E.fade('in', fx('fade_in'))) },
      { label: t('audio.op.fade_out'), disabled: !has || busy, act: run(() => E.fade('out', fx('fade_out'))) },
      { label: t('audio.op.normalise'), disabled: !has || busy, act: run(() => E.normalise(fx('normalise').db)) },
      { label: t('audio.op.reverse'), disabled: !has || busy, act: run(E.reverse) },
      { label: t('audio.op.silence'), disabled: !sel || busy, act: run(E.silence) },
      { label: t('audio.tools.insert_silence'), disabled: !has || busy, act: () => insertSilence() },
      '-',
      { label: t('ui.select_all'), key: 'Ctrl+A', disabled: !has, act: run(E.selectAll) },
      { label: t('audio.panel.ring'), disabled: !has, act: () => $('au-ring').click() },
    ];
  }
  async function insertSilence() {
    if (!g.SlopUI || !g.SlopUI.prompt) return;
    const v = await g.SlopUI.prompt(t('audio.tools.insert_silence'), t('audio.tools.silence_len'), '1');
    if (v == null) return;
    const sec = A.time.parse(v);
    if (Number.isNaN(sec) || sec <= 0) { A.job.note(t('audio.err.time', { text: v })); return; }
    guard(Promise.resolve().then(() => E.insertSilence(sec)));
  }
  function undo() { const l = S.undo(); if (l) A.job.note(t('audio.tools.undone', { what: l })); }
  function redo() { const l = S.redo(); if (l) A.job.note(t('audio.tools.redone', { what: l })); }

  function init(gd) {
    guard = gd || guard;
    const on = (id, fn) => $(id).addEventListener('click', fn);
    on('au-play', togglePlay); on('au-stop', stop); on('au-loop', () => setLoop(!loop));
    on('au-undo', undo); on('au-redo', redo);
    on('au-cut', run(E.cut)); on('au-copy', run(E.copy)); on('au-paste', run(E.paste)); on('au-del', run(E.del)); on('au-trim', run(E.trim));
    on('au-more', () => { const r = $('au-more').getBoundingClientRect(); g.SlopUI.menu(menuItems(), r.left, r.bottom + 4); });
    on('au-zoom-in', () => A.wave.zoom(2, S.cursor)); on('au-zoom-out', () => A.wave.zoom(0.5, S.cursor));
    on('au-zoom-fit', () => A.wave.fit()); on('au-zoom-sel', () => { if (S.sel) A.wave.zoomTo(S.sel.a, S.sel.b); });
    if (g.SlopCtx) g.SlopCtx.bind($('au-wave'), (target, e) => {
      if (!S.doc) return null;
      if (e) { const f = A.wave.frameAt(e.clientX); if (!S.sel || f < S.sel.a || f > S.sel.b) { S.setSel(null); S.setCursor(f); } }
      return menuItems();
    });
    P.onEnd(() => { sync(); A.wave.redraw(); clock(); });
    S.on(() => { sync(); clock(); });
    A.job.on(sync);
    sync(); clock();
  }
  A.tools = { init, play, pause, togglePlay, stop, seek, setLoop, loop: () => loop, menuItems, sync, undo, redo, insertSilence };
})(typeof window !== 'undefined' ? window : globalThis);
