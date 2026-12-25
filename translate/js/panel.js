/* Slop Translate: the page as the suite's View · Panel (shared/frame). The texts in the middle; on the right the Engine
 * (engine-ui.js), the Glossary and the View, with Translate stuck to the panel's foot and the result's Copy, Download and
 * Open in… beside it. On a phone the panel is a bottom sheet whose foot (Translate and Settings) always shows. Classic
 * script. Exposes SlopTranslate.panel = { frame, side, paint() }. */
(function (g) {
  'use strict';
  const T = g.SlopTranslate, U = T.util, S = T.state, $ = U.$, t = U.t;
  const frame = g.SlopFrame.mount($('tl-main'), {
    list: null, view: $('tl-work'), panel: $('tl-panel'), phone: '(max-width: 900px)', panelLabel: 'ui.settings',
    storageKey: 'translate', command: false, phoneButton: false, width: 320, min: 270, max: 520,
  });
  const side = g.SlopFrame.panel($('tl-panel'), { title: t('translate.panel.title') });
  function sections() {
    const n = T.glossary.parse(S.gloss).length;
    side.render([
      { key: 'engine', title: t('translate.panel.engine_h'), settings: $('tl-set-engine') },
      { key: 'glossary', title: n ? t('translate.panel.glossary_n', { n }) : t('translate.panel.glossary'), settings: $('tl-set-glossary') },
      { key: 'view', title: t('translate.panel.view'), settings: $('tl-set-view') },
    ]);
  }
  /** A command's shortcut as this computer writes it (⌘↩ on a Mac), the PC form until the commands are registered. */
  const key = (id, pc) => (g.SlopCmd && g.SlopCmd.keyFor ? g.SlopCmd.keyFor(id) : '') || pc;
  let shape = '';
  /** The footer on every change; the sections only when their headings change (the glossary's count, the language). */
  function paint() {
    const now = String(T.glossary.parse(S.gloss).length) + '|' + U.ui();
    if (now !== shape) { shape = now; sections(); }
    const out = $('tl-out').value, has = !!out.trim(), src = $('tl-src').value.trim();
    const F = T.files;
    side.footer([
      S.busy ? { id: 'tl-stop', label: t('translate.foot.stop'), primary: true, run: () => T.go.stop() }
        : { id: 'tl-run', label: t('translate.foot.run'), primary: true, disabled: !src, title: t('translate.foot.run_tip', { key: key('translate.run', 'Ctrl+Enter') }), run: () => T.go.translate() },
      { id: 'tl-copy', label: t('ui.copy'), disabled: !has || S.busy, run: () => F.copy() },
      { id: 'tl-download', label: t('ui.download'), disabled: !has || S.busy, run: () => F.download() },
      { id: 'tl-more', label: t('translate.foot.more'), disabled: !has || S.busy, menu: () => F.moreItems() },
    ], { stack: true, more: t('ui.settings'), note: t('translate.foot.note', { run: key('translate.run', 'Ctrl+Enter'), swap: key('translate.swap', 'Ctrl+Shift+S') }) });
    for (const b of $('tl-view').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.view === S.view));
  }
  function wire() {
    $('tl-view').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-view]');
      if (!b) return;
      S.view = b.dataset.view; S.save();
      if (T.lines) T.lines.reset();
      T.view.paint(); paint();
    });
    $('tl-live').checked = !!S.live;
    $('tl-live').addEventListener('change', () => { S.live = $('tl-live').checked; S.save(); });
    const gl = $('tl-gloss');
    gl.value = S.gloss;
    let timer = 0;
    gl.addEventListener('input', () => {
      S.gloss = gl.value; S.save();
      clearTimeout(timer);
      timer = setTimeout(() => { paint(); if (S.model && $('tl-out').value) { S.stale = true; T.view.paint(); if (S.live) T.go.translate({ live: true }); } }, 600);
    });
  }
  U.onLang(() => { side.setTitle(t('translate.panel.title')); shape = ''; paint(); });
  T.panel = { frame, side, paint, wire };
})(window);
