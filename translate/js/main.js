/* Slop Translate: boot. The header (SlopAppBar: Open, plus From Slop Drive… and Clear in its menu), the languages
 * (remembered; To starts in the page's language, From on Detect; ?from= and ?to= set them), the boxes (Translate as I
 * type after a short pause; a changed text, language or glossary marks the translation out of date until it runs),
 * Swap (the translation becomes the text, the languages change places), Clear and the examples with one undo step each
 * (Ctrl+Z outside the boxes, or Undo in the toast), files from other apps (?drive=), and the ready mark for the tests.
 * Classic script. Exposes SlopTranslate.app = { swap(), clear(), undo(), bar }. */
(function (g) {
  'use strict';
  const T = g.SlopTranslate, U = T.util, S = T.state, V = T.view, $ = U.$, t = U.t;
  let bar = null, typing = 0;
  const changed = () => { V.paint(); T.panel.paint(); };

  function stale() { if ($('tl-out').value) S.stale = true; }
  function later() {
    clearTimeout(typing);
    typing = setTimeout(() => { if (S.live && $('tl-src').value.trim()) T.go.translate({ live: true }); }, 650);
  }
  function setLang(which, code) {
    S[which] = code;
    if (which === 'from' && code !== 'auto') S.detected = null;
    S.save(); stale(); changed();
    T.engineUi.refresh();
    if ($('tl-src').value.trim()) later();
  }
  /** The translation becomes the text, and the languages change places (Detect gives the language it found). */
  function swap() {
    if (S.busy) return;
    const from = S.from === 'auto' ? (S.detected && S.detected.lang) : S.from;
    if (!from) { V.error(t('translate.err.swap')); return; }
    const before = S.snapshot(), src = $('tl-src').value, out = $('tl-out').value, kind = S.model ? S.model.kind : S.kind;
    $('tl-src').value = out; $('tl-out').value = out ? src : '';
    Object.assign(S, { from: S.to, to: from, detected: null, stale: false, flags: {},
      model: out ? T.units.build(out, kind) : null, outs: [], edited: !!out, kind });
    if (S.file) S.file = Object.assign({}, S.file, { name: S.file.name.replace(/(\.[^.]+)?$/, (ext) => '.' + S.from + (ext || '')), kind });
    S.save();
    T.history.push(t('translate.undo.swap'), async () => { S.restore(before); changed(); T.engineUi.refresh(); return { ok: true }; });
    if (T.lines) T.lines.reset();
    V.error(''); V.status(''); changed(); T.engineUi.refresh();
  }
  function clear() {
    if (S.busy) T.go.stop();
    if (!$('tl-src').value && !$('tl-out').value) return;
    const before = S.snapshot();
    $('tl-src').value = ''; $('tl-out').value = '';
    Object.assign(S, { file: null, kind: 'text', detected: null, model: null, outs: [], flags: {}, stale: false, edited: false });
    V.error(''); V.status(''); changed();
    const back = async () => { S.restore(before); changed(); return { ok: true }; };
    T.history.push(t('translate.undo.clear'), back);
    if (g.SlopUndo) g.SlopUndo.toast(t('translate.toast.cleared'), () => undo());
    $('tl-src').focus();
  }
  async function undo() {
    const r = await T.history.undo();
    U.toast(r.ok ? t('translate.toast.undone', { what: r.label }) : r.message);
  }

  function wire() {
    $('tl-from').addEventListener('change', () => setLang('from', $('tl-from').value));
    $('tl-to').addEventListener('change', () => setLang('to', $('tl-to').value));
    $('tl-swap').addEventListener('click', swap);
    $('tl-clear').addEventListener('click', clear);
    $('tl-src').addEventListener('input', () => {
      if (!$('tl-src').value.trim()) { S.model = null; S.outs = []; S.flags = {}; S.file = null; S.detected = null; $('tl-out').value = ''; }
      else { stale(); if (!S.file) S.kind = T.subs.kindOf($('tl-src').value); }
      changed(); later();
    });
    $('tl-out').addEventListener('input', () => { S.edited = true; S.flags = {}; V.paint(); });
    $('tl-empty').addEventListener('click', (e) => { const b = e.target.closest('[data-sample]'); if (b) T.files.sample(b.dataset.sample); });
    if (g.SlopUndo) g.SlopUndo.keys(T.history, undo, { when: () => !S.busy });
  }
  function fromUrl() {
    const q = new URLSearchParams(location.search), L = T.langs;
    const f = q.get('from'), to = q.get('to');
    if (f) S.from = f === 'auto' ? 'auto' : L.known(f) ? L.norm(f) : S.from;
    if (to && L.known(to)) S.to = L.norm(to);
  }

  function boot() {
    bar = g.SlopAppBar.mount($('tl-bar'), {
      home: '../', title: g.slopAppName ? g.slopAppName('translate') : 'Slop Translate', subtitle: t('translate.app.subtitle'),   // i18n-ignore: the app's name
      actions: [{ id: 'open', label: t('translate.bar.open'), icon: 'open', onClick: () => g.SlopIntake.pick({ to: 'translate' }) }],
      menu: [{ id: 'drive', label: t('translate.bar.drive'), onClick: () => g.SlopIntake.fromDrive({ to: 'translate' }) }, { id: 'clear', label: t('translate.app.clear'), onClick: clear }],
    });
    if (!S.to || !T.langs.known(S.to)) S.to = T.langs.guessTarget(U.ui(), navigator.languages || [navigator.language]);
    fromUrl();
    if (S.from !== 'auto' && !T.langs.known(S.from)) S.from = 'auto';
    V.fillLangs();
    T.files.register();
    wire();
    T.panel.wire();
    T.engineUi.init();
    changed();
    if (g.SlopHub) g.SlopHub.register('translate');
    g.SlopIntake.launch({ to: 'translate' });
    U.onLang(() => {
      bar.setSubtitle(t('translate.app.subtitle'));
      bar.setActions([{ id: 'open', label: t('translate.bar.open'), icon: 'open', onClick: () => g.SlopIntake.pick({ to: 'translate' }) }]);
      bar.setMenu([{ id: 'drive', label: t('translate.bar.drive'), onClick: () => g.SlopIntake.fromDrive({ to: 'translate' }) }, { id: 'clear', label: t('translate.app.clear'), onClick: clear }]);
      V.fillLangs(); changed();
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) {
      console.error(e);
      if (g.SlopUI) U.toast(t('translate.toast.start_failed', { msg: e.message }));
    }
    document.body.classList.add('ready');
  });
  T.app = { swap, clear, undo, get bar() { return bar; } };
})(window);
