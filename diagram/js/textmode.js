/* Slop Diagram: the text mode. The diagram as Mermaid flowchart text in a text area beside the canvas (Split) or instead
 * of it (Text). Both ways, live: typing redraws the diagram a moment after the last key (Ctrl+Enter at once), keeping
 * the boxes that were already drawn where they are (core/sync.js); a change on the canvas writes the text again
 * (core/mermaid-write.js). While the text has a mistake the drawing keeps the last text that worked, and the mistakes are
 * listed under it with their line, in plain words; a click on one selects that line.
 *   DG.textmode.mount(pane, area, list)   apply() → true when the text was drawn   refresh()   text() → the diagram's text
 *   copy()  the text to the clipboard. Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, S = () => g.DG.state;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let pane = null, area = null, list = null, timer = 0, shown = [], madeAt = -1;
  const visible = () => S().ui().mode !== 'diagram';
  /** A problem in the page's words (diagram.err.<code>), else the parser's English. */
  const words = (p) => (g.SlopI18n && g.SlopI18n.has('diagram.err.' + p.code) ? t('diagram.err.' + p.code, p.vars) : p.message);
  const text = () => D.mermaidWrite.write(S().doc());

  function show(errors, warnings = []) {
    shown = errors;
    list.replaceChildren();
    area.setAttribute('aria-invalid', errors.length ? 'true' : 'false');
    const items = errors.map((p) => [p, 'is-error']).concat(warnings.map((p) => [p, 'is-warn']));
    for (const [p, cls] of items) {
      const li = document.createElement('li'), b = document.createElement('button');
      li.className = cls;
      b.type = 'button';
      b.textContent = t('diagram.text.at_line', { n: p.line, msg: words(p) });
      b.addEventListener('click', () => goLine(p.line));
      li.append(b);
      list.append(li);
    }
    if (errors.length) {
      const li = document.createElement('li');
      li.className = 'dg-text-keep';
      li.textContent = t('diagram.text.kept');
      list.append(li);
    }
  }
  function goLine(n) {
    const lines = area.value.split('\n'), start = lines.slice(0, n - 1).reduce((s, l) => s + l.length + 1, 0);
    area.focus();
    area.setSelectionRange(start, start + (lines[n - 1] || '').length);
  }
  function apply() {
    clearTimeout(timer);
    const r = D.sync.fromText(area.value, S().doc());
    if (r.errors.length) { show(r.errors, r.warnings); return false; }
    show([], r.warnings);
    r.doc.title = S().doc().title;
    S().replace(r.doc, t('diagram.undo.text_mode'), { tag: 'mermaid', keepSel: true, from: 'text' });
    madeAt = S().version();   // the text the person wrote stays as written until the diagram changes elsewhere
    return true;
  }
  /** The text again from the diagram (unless forced: not while it is the text the diagram was drawn from). */
  function refresh(force) {
    if (!area || !visible()) return;
    if (!force && (document.activeElement === area || madeAt === S().version())) return;
    const next = text();
    if (area.value !== next) area.value = next;
    if (shown.length || list.children.length) show([]);
  }
  async function copy() {
    const s = text();
    try { await navigator.clipboard.writeText(s); g.SlopUI.toast(t('diagram.text.copied')); } catch (e) { g.SlopUI.toast(t('diagram.text.copy_failed')); }
    return s;
  }
  function mount(paneEl, areaEl, listEl) {
    pane = paneEl; area = areaEl; list = listEl;
    area.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 380); });
    area.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); apply(); }
      if (e.key === 'Escape' && document.activeElement === area) { e.preventDefault(); document.getElementById('dg-stage').focus(); }
    });
    S().on('doc', (info) => { if (!info.preview && info.from !== 'text') refresh(true); });
    S().on('ui', () => refresh(false));
    refresh(true);
  }
  g.DG.textmode = { mount, apply, refresh, text, copy, errors: () => shown };
})(window);
