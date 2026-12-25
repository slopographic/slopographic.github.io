/* Slop Text: the right panel (shared/frame/panel.js, the suite's rule): the tools in sections (Change case, Lines,
 * Clean up, Find and replace, Reading speed), built in the page's HTML (#tx-parts) and moved in, so their words follow a
 * language change by their data-i18n marks; at its foot Copy text (the main action, Ctrl+Enter) with Download, Save to
 * Slop Drive… and Open in…. A note above the tools says what they change: the selection, or all of the text. On a phone
 * the panel is a bottom sheet whose closed state still shows the foot.
 * TX.panel = { mount, footer, redraw, scope, reveal(key) }. Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const num = (n) => (g.SlopI18n ? g.SlopI18n.num(n) : String(n));
  const $ = (id) => document.getElementById(id);
  const SECTIONS = [['case', 'text.panel.case'], ['lines', 'text.panel.lines'], ['clean', 'text.panel.clean'], ['find', 'text.panel.find'], ['speed', 'text.panel.speed']];
  let side = null, frame = null, footKey = '';

  function build() {
    return SECTIONS.map(([key, title]) => ({ key, title: t(title), cls: 'tx-sec tx-sec-' + key, settings: $('tx-p-' + key) }));
  }
  /** The foot: drawn again only when what it shows changes (it follows every key press). */
  function footer() {
    if (!side) return;
    const has = !!TX.editor.get(), k = [has, g.SlopI18n ? g.SlopI18n.get() : ''].join();
    if (k === footKey) return;
    footKey = k;
    side.footer([
      { id: 'tx-copy', label: t('text.out.copy'), primary: true, disabled: !has, run: () => TX.io.copy() },
      { id: 'tx-download', label: t('text.out.download'), disabled: !has, run: () => TX.io.download() },
      { id: 'tx-drive', label: t('text.out.drive'), disabled: !has, run: () => TX.io.saveToDrive() },
      { id: 'tx-openin', label: t('text.out.open_in'), disabled: !has, menu: () => TX.io.openInItems() },
    ], { stack: true, more: t('text.panel.tools'), note: t('text.out.note') });
  }
  /** The note over the tools: what a click changes. */
  function scope() {
    const el = $('tx-scope');
    if (!el) return;
    const s = TX.editor.selection();
    if (s.start === s.end) { el.textContent = t('text.panel.scope_all'); el.dataset.sel = ''; return; }
    const part = TX.editor.get().slice(s.start, s.end), w = g.SlopText.count.words(part, TX.state.locale()).length;
    el.textContent = t('text.panel.scope_sel', { n: w, count: num(w) });
    el.dataset.sel = '1';
  }
  /** A section brought into view (and the sheet opened on a phone). */
  function reveal(key) {
    if (frame && frame.isPhone()) frame.openSheet();
    const sec = document.querySelector('.tx-sec-' + key);
    if (sec) { try { sec.scrollIntoView({ block: 'nearest' }); } catch (e) { sec.scrollIntoView(); } }
  }
  function wire() {
    // the tool buttons: a case or a line tool for each data-case / data-line
    $('tx-panel').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-case], button[data-line]');
      if (!b) return;
      if (b.dataset.case) TX.tools.caseTo(b.dataset.case); else TX.tools.line(b.dataset.line);
    });
    const num2 = (id, k) => $(id).addEventListener('change', (e) => TX.state.set({ [k]: e.target.value }));
    num2('tx-wpm-read', 'read'); num2('tx-wpm-speak', 'speak');
    $('tx-ignore-case').addEventListener('change', (e) => TX.state.set({ ignoreCase: e.target.checked }));
    const paint = (o) => { $('tx-wpm-read').value = o.read; $('tx-wpm-speak').value = o.speak; $('tx-ignore-case').checked = o.ignoreCase; };
    TX.state.on(paint); paint(TX.state.get());
    TX.editor.onChange((why) => { if (why !== 'select') footer(); scope(); });
  }
  function mount(panelEl, fr) {
    frame = fr;
    side = g.SlopFrame.panel(panelEl, { title: t('text.panel.title') });
    side.render(build());
    wire();
    footer(); scope();
    return side;
  }
  /** Again in the current language (a language change): the title, the section headings, the foot and the note. */
  function redraw() {
    if (!side) return;
    side.setTitle(t('text.panel.title'));
    side.render(build());
    footKey = ''; footer(); scope();
  }
  TX.panel = { mount, footer, redraw, scope, reveal };
})(window);
