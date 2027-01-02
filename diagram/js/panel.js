/* Slop Diagram: the right panel (shared/frame/panel.js, the suite's rule): the selection (js/panel-sel.js), the
 * diagram's own settings (name, direction and Tidy up, the grid, a new diagram or an example), the export's choices
 * (format, background, PNG size) and the keys; at its foot Download (the main button, named after the format; Ctrl+Shift+E),
 * Save to Slop Drive…, Copy Mermaid text and Open in…. On a phone it is the shared bottom sheet whose foot stays in view.
 *   DG.panel.mount(el)   render() (the sections, when the selection's kind changes)   paint()   footer()   Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, S = () => g.DG.state, O = () => g.DG.ops, OUT = () => g.DG.out;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n; };
  let side = null, P = null, lastKind = null, lastN = -1;
  const phone = g.matchMedia('(max-width: 900px)');
  const field = (label, control, note) => { const l = el('label', { class: 'sf-field' }, el('span', { class: 'sf-lab' }, label), control); if (note) l.append(el('span', { class: 'sf-note' }, note)); return l; };
  const group = (label, control) => el('div', { class: 'sf-field', role: 'group', 'aria-label': label }, el('span', { class: 'sf-lab', 'aria-hidden': 'true' }, label), control);
  const check = (id) => { const i = el('input', { type: 'checkbox', id }); return { input: i, label: el('label', { class: 'dg-check' }, i, el('span')) }; };
  function seg(id, values, set) {
    const row = el('div', { class: 'sf-seg', id });
    for (const v of values) { const b = el('button', { type: 'button', class: 'sui-btn', 'data-value': String(v), 'aria-pressed': 'false' }); b.addEventListener('click', () => set(v)); row.append(b); }
    return row;
  }
  function build() {
    P = { title: el('input', { type: 'text', id: 'dg-p-title', maxlength: String(M.LIMITS.title), autocomplete: 'off' }), dir: el('select', { id: 'dg-p-dir' }),
      grid: el('select', { id: 'dg-p-gridsize' }), snap: check('dg-p-snap'), show: check('dg-p-showgrid'),
      tidy: el('button', { type: 'button', class: 'sui-btn', id: 'dg-p-tidy' }), fresh: el('button', { type: 'button', class: 'sui-btn', id: 'dg-p-new' }),
      examples: el('select', { id: 'dg-p-example' }),
      format: seg('dg-p-format', OUT().FORMATS.map((f) => f.id), (v) => S().setUi({ format: v })), bg: seg('dg-p-bg', ['white', 'none'], (v) => S().setUi({ bg: v })),
      scale: seg('dg-p-scale', [1, 2, 3], (v) => S().setUi({ scale: v })), keys: el('p', { class: 'sf-note dg-keys' }), outNote: el('p', { class: 'sf-note' }) };
    P.title.addEventListener('input', () => S().commit(t('diagram.undo.rename'), (d) => { d.title = P.title.value.slice(0, M.LIMITS.title) || t('diagram.app.untitled'); }, { tag: 'title' }));
    P.dir.addEventListener('change', () => O().tidy(P.dir.value));
    P.tidy.addEventListener('click', () => O().tidy());
    P.fresh.addEventListener('click', () => O().fresh());
    P.examples.addEventListener('change', () => { if (P.examples.value) O().example(P.examples.value); P.examples.value = ''; });
    P.grid.addEventListener('change', () => S().setUi({ grid: +P.grid.value }));
    P.snap.input.addEventListener('change', () => S().setUi({ snap: P.snap.input.checked }));
    P.show.input.addEventListener('change', () => S().setUi({ showGrid: P.show.input.checked }));
  }
  function words() {
    P.dir.replaceChildren(...M.DIRS.map((d) => el('option', { value: d }, t('diagram.dir.' + d))));
    P.grid.replaceChildren(...[10, 20, 40].map((n) => el('option', { value: String(n) }, t('diagram.panel.grid_n', { n }))));
    P.examples.replaceChildren(el('option', { value: '' }, t('diagram.panel.example_pick')), ...D.examples.map((x) => el('option', { value: x.id }, t('diagram.ex.' + x.id))));
    P.snap.label.lastChild.textContent = t('diagram.panel.snap');
    P.show.label.lastChild.textContent = t('diagram.panel.show_grid');
    P.tidy.textContent = t('diagram.panel.tidy'); P.fresh.textContent = t('diagram.panel.new');
    for (const b of P.format.children) b.textContent = t('diagram.format.' + b.dataset.value);
    for (const b of P.bg.children) b.textContent = t('diagram.panel.bg_' + b.dataset.value);
    for (const b of P.scale.children) b.textContent = b.dataset.value + '×';
    P.keys.textContent = t('diagram.panel.keys_text');
    P.outNote.textContent = t('diagram.panel.out_note');
  }
  function sections() {
    if (!P) build();
    words();
    const fmt = S().ui().format, pic = fmt === 'svg' || fmt === 'png';
    return [
      g.DG.panelSel.section(),
      { title: t('diagram.panel.diagram'), key: 'doc', settings: [field(t('diagram.panel.name'), P.title), field(t('diagram.panel.direction'), P.dir),
        el('div', { class: 'dg-acts' }, P.tidy, P.fresh), field(t('diagram.panel.example'), P.examples),
        el('div', { class: 'dg-checks' }, P.snap.label, P.show.label), field(t('diagram.panel.grid'), P.grid)] },
      { title: t('diagram.panel.export'), key: 'export', settings: [group(t('diagram.panel.format'), P.format)].concat(pic ? [group(t('diagram.panel.background'), P.bg)] : [],
        fmt === 'png' ? [group(t('diagram.panel.png_size'), P.scale)] : [], pic ? [P.outNote] : []) },
      { title: t('diagram.panel.keys'), key: 'keys', settings: [P.keys] },
    ];
  }
  function render() {
    if (!side) return;
    lastKind = g.DG.panelSel.kind(); lastN = S().selected().length;
    side.setTitle(t('diagram.panel.title'));
    side.render(sections());
    paint();
  }
  const press = (row, v) => { for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.value === String(v))); };
  function paint() {
    if (!P) return;
    const doc = S().doc(), ui = S().ui();
    if (document.activeElement !== P.title) P.title.value = doc.title;
    P.dir.value = doc.direction; P.grid.value = String(ui.grid);
    P.snap.input.checked = ui.snap; P.show.input.checked = ui.showGrid;
    P.tidy.disabled = !doc.nodes.length;
    press(P.format, ui.format); press(P.bg, ui.bg); press(P.scale, ui.scale);
    g.DG.panelSel.paint();
    footer();
  }
  function footer() {
    if (!side) return;
    const doc = S().doc(), ui = S().ui(), any = doc.nodes.length > 0, needs = ui.format !== 'json' && ui.format !== 'mmd';
    const fail = (e) => g.SlopUI.toast(t('diagram.out.failed', { msg: e.message }));
    const main = { id: 'dg-download', label: t('diagram.panel.download', { fmt: t('diagram.format.' + ui.format) }), primary: true, disabled: needs && !any, run: () => OUT().download().catch(fail) };
    const drive = { id: 'dg-drive', label: t('diagram.panel.drive'), disabled: !any, run: () => OUT().saveToDrive().catch(fail) };
    const copy = { id: 'dg-copy-text', label: t('diagram.panel.copy_text'), disabled: !any, run: () => g.DG.textmode.copy() };
    const note = any ? [t('diagram.panel.boxes', { n: doc.nodes.length }), t('diagram.panel.links', { n: doc.edges.length })].join(' · ') : t('diagram.panel.empty');
    // a phone keeps its foot to one row: the main button, and the rest under More (the sheet adds Settings)
    const acts = phone.matches
      ? [main, { id: 'dg-more', label: t('diagram.panel.more'), disabled: !any, menu: () => [{ label: drive.label, act: drive.run }, { label: copy.label, act: copy.run }, { heading: t('diagram.panel.open_in') }, ...OUT().openInItems()] }]
      : [main, drive, copy, { id: 'dg-openin', label: t('diagram.panel.open_in'), disabled: !any, menu: () => OUT().openInItems() }];
    side.footer(acts, { stack: !phone.matches, more: t('ui.settings'), note });
  }
  function mount(panelEl) {
    side = g.SlopFrame.panel(panelEl, { title: t('diagram.panel.title') });
    render();
    S().on('sel', () => { if (g.DG.panelSel.kind() !== lastKind || (lastKind === 'many' && S().selected().length !== lastN)) render(); else paint(); });
    S().on('doc', (i) => { if (i.preview) return; if (g.DG.panelSel.kind() !== lastKind) render(); else paint(); });
    S().on('ui', () => render());
    if (phone.addEventListener) phone.addEventListener('change', footer);
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(render);
    return side;
  }
  g.DG.panel = { mount, render, paint, footer };
})(window);
