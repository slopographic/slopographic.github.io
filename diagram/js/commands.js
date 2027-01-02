/* Slop Diagram: SlopCmd commands (Ctrl+K and the shortcut editor), the same functions as the buttons; the keys that need
 * Ctrl or ⌘ live here (the canvas's own keys: js/keys.js). Keys that would fight a text field (Ctrl+Z, Ctrl+C…) only act
 * while no text field has the focus, so a field keeps its own. The assistant gets the app state, the "Undo all AI
 * changes" checkpoint and the commands with arguments (js/ai-commands.js, loaded by SlopCmd.prepare() when first asked).
 * Classic script, after main.js. */
(function (g) {
  'use strict';
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const load = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, HERE).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  /** Is the focus in a field that takes text (its own undo, copy and select all win)? */
  const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
  const onCanvas = () => !typing() && !(g.SlopUI && g.SlopUI.openDialogs);
  function state() {
    const DG = g.DG, doc = DG.state.doc(), D = g.SlopDiagram;
    return { app: 'Slop Diagram', title: doc.title, direction: doc.direction, boxes: doc.nodes.length, links: doc.edges.length,
      selected: DG.state.selected().map((id) => { const n = D.model.nodeById(doc, id); return n ? { box: n.key, text: n.text } : { link: id }; }),
      view: DG.state.ui().mode, mermaid: D.mermaidWrite.write(doc).slice(0, 6000),
      units: 'Boxes are named by their key (A, B…) as in the Mermaid text; x and y are the top-left corner, in pixels at 100 %.' };
  }
  function init() {
    const C = g.SlopCmd, DG = g.DG;
    if (!C || !DG || !DG.state) return;
    C.init({ app: 'diagram' });
    const S = DG.state, O = DG.ops, V = DG.view, t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
    const has = () => S.doc().nodes.length > 0, sel = () => S.selected().length > 0;
    const safe = (fn) => () => Promise.resolve().then(fn).catch((e) => g.SlopUI.toast(e.message));
    const list = () => {
      const G = { file: t('menu.file'), edit: t('menu.edit'), view: t('menu.view'), add: t('diagram.cmd.g_add'), arrange: t('diagram.cmd.g_arrange') };
      const shape = (s) => ({ id: 'diagram.add-' + s, title: t('diagram.cmd.add', { shape: t('diagram.shape.' + s) }), group: G.add, keywords: ['shape', 'node', 'box', s], run: () => O.add(s) });
      return [
        { id: 'diagram.export', title: t('diagram.cmd.export'), group: G.file, keys: ['Mod+Shift+E'], keywords: ['download', 'svg', 'png', 'save as', 'image'], when: () => has() || S.ui().format === 'json', run: safe(() => DG.out.download()) },
        { id: 'diagram.export-svg', title: t('diagram.cmd.export_as', { fmt: 'SVG' }), group: G.file, keywords: ['vector', 'download'], when: has, run: safe(() => DG.out.download('svg')) },
        { id: 'diagram.export-png', title: t('diagram.cmd.export_as', { fmt: 'PNG' }), group: G.file, keywords: ['picture', 'image', 'download'], when: has, run: safe(() => DG.out.download('png')) },
        { id: 'diagram.save', title: t('diagram.cmd.save'), group: G.file, keys: ['Mod+S'], keywords: ['json', 'keep', 'download'], run: safe(() => DG.out.download('json')) },
        { id: 'diagram.drive', title: t('diagram.cmd.drive'), group: G.file, when: has, run: safe(() => DG.out.saveToDrive()) },
        { id: 'diagram.open', title: t('diagram.cmd.open'), group: G.file, keys: ['Mod+O'], keywords: ['import', 'json', 'mermaid', 'mmd'], run: () => g.SlopIntake.pick({ to: 'diagram' }) },
        { id: 'diagram.new', title: t('diagram.cmd.new'), group: G.file, keywords: ['blank', 'clear', 'start'], run: () => O.fresh() },
        ...g.SlopDiagram.examples.map((x) => ({ id: 'diagram.example-' + x.id, title: t('diagram.cmd.example', { name: t('diagram.ex.' + x.id) }), group: G.file, keywords: ['sample', 'example', 'template'], run: () => O.example(x.id) })),
        { id: 'diagram.copy-text', title: t('diagram.cmd.copy_text'), group: G.edit, keywords: ['mermaid', 'markdown', 'text'], when: has, run: () => DG.textmode.copy() },
        { id: 'diagram.undo', title: t('ui.undo'), group: G.edit, keys: ['Mod+Z'], when: () => S.canUndo() && onCanvas(), run: () => S.undo() },
        { id: 'diagram.redo', title: t('ui.redo'), group: G.edit, keys: ['Mod+Shift+Z', 'Mod+Y'], when: () => S.canRedo() && onCanvas(), run: () => S.redo() },
        { id: 'diagram.select-all', title: t('diagram.cmd.select_all'), group: G.edit, keys: ['Mod+A'], when: () => has() && onCanvas(), run: () => O.selectAll() },
        { id: 'diagram.copy', title: t('diagram.cmd.copy'), group: G.edit, keys: ['Mod+C'], when: () => S.nodes().length > 0 && onCanvas(), run: () => O.copy() },
        { id: 'diagram.cut', title: t('diagram.cmd.cut'), group: G.edit, keys: ['Mod+X'], when: () => S.nodes().length > 0 && onCanvas(), run: () => O.cut() },
        { id: 'diagram.paste', title: t('diagram.cmd.paste'), group: G.edit, keys: ['Mod+V'], when: () => O.hasClip() && onCanvas(), run: () => O.paste() },
        { id: 'diagram.duplicate', title: t('diagram.cmd.duplicate'), group: G.edit, keys: ['Mod+D'], when: () => S.nodes().length > 0 && onCanvas(), run: () => O.duplicate() },
        { id: 'diagram.delete', title: t('diagram.cmd.delete'), group: G.edit, when: sel, run: () => O.remove() },
        ...g.SlopDiagram.model.SHAPES.map(shape),
        { id: 'diagram.connect', title: t('diagram.cmd.connect'), group: G.add, keywords: ['link', 'arrow', 'edge', 'join'], when: () => S.nodes().length > 1, run: () => O.connect() },
        ...['left', 'center', 'right', 'top', 'middle', 'bottom'].map((a) => ({ id: 'diagram.align-' + a, title: t('diagram.cmd.align', { how: t('diagram.panel.align_' + a) }), group: G.arrange, keywords: ['align', a], when: () => S.nodes().length > 1, run: () => O.align(a) })),
        { id: 'diagram.spread-h', title: t('diagram.panel.spread_h'), group: G.arrange, keywords: ['distribute', 'space', 'even'], when: () => S.nodes().length > 2, run: () => O.distribute('h') },
        { id: 'diagram.spread-v', title: t('diagram.panel.spread_v'), group: G.arrange, keywords: ['distribute', 'space', 'even'], when: () => S.nodes().length > 2, run: () => O.distribute('v') },
        { id: 'diagram.tidy', title: t('diagram.cmd.tidy'), group: G.arrange, keywords: ['layout', 'auto', 'arrange', 'clean up'], when: has, run: () => O.tidy() },
        { id: 'diagram.snap', title: t('diagram.cmd.snap'), group: G.view, keywords: ['grid', 'snap'], checked: () => S.ui().snap, run: () => S.setUi({ snap: !S.ui().snap }) },
        { id: 'diagram.grid', title: t('diagram.cmd.grid'), group: G.view, keywords: ['grid', 'dots'], checked: () => S.ui().showGrid, run: () => S.setUi({ showGrid: !S.ui().showGrid }) },
        { id: 'diagram.zoom-in', title: t('diagram.tb.zoom_in'), group: G.view, keys: ['Mod+='], run: () => V.zoomBy(1.25) },
        { id: 'diagram.zoom-out', title: t('diagram.tb.zoom_out'), group: G.view, keys: ['Mod+-'], run: () => V.zoomBy(0.8) },
        { id: 'diagram.fit', title: t('diagram.tb.fit'), group: G.view, keywords: ['zoom', 'whole', 'all'], run: () => V.fit() },
        ...['diagram', 'split', 'text'].map((m) => ({ id: 'diagram.mode-' + m, title: t('diagram.cmd.mode', { mode: t('diagram.mode.' + m) }), group: G.view, keywords: ['mermaid', 'text', 'code', m], checked: () => S.ui().mode === m, run: () => S.setUi({ mode: m }) })),
      ];
    };
    C.register(list());
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => C.register(list()));
    C.provide({
      prepare: () => (g.SlopCmdSources ? Promise.resolve() : load('../../shared/commands/sources.js')).then(() => (C.get('diagram.ai.new-diagram') ? null : load('ai-commands.js'))),
      state,
      checkpoint: () => { const snap = S.snapshot(); return () => S.restore(snap); },
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  g.DG = g.DG || {};
  g.DG.commands = { state };
})(window);
