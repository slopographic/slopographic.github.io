/* Slop Diagram: the right-click menus on the canvas (SlopCtx: also a long press, the Menu key and Shift+F10 for what is
 * selected). On a box: edit its text, its shape, a linked box on any side, copy, cut, duplicate, delete, to the front or
 * back. On a link: its text, line, arrows and path, reverse, delete. On the canvas: a box there, paste, select all, Tidy up,
 * fit. The same functions as the panel and Ctrl+K (js/ops.js).   DG.menu.mount(stage)   items(target, point)   Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, S = () => g.DG.state, V = () => g.DG.view, O = () => g.DG.ops;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const key = (id, fb) => (g.SlopCtx ? g.SlopCtx.keyFor(id, fb) : fb || '');
  const radio = (values, cur, label, set) => values.map((v) => ({ label: label(v), check: v === cur, radio: true, act: () => set(v) }));

  function nodeItems(n) {
    return [
      { label: t('diagram.menu.edit_text'), key: 'Enter', act: () => g.DG.edit.open(n.id) },
      { label: t('diagram.menu.shape'), sub: radio(M.SHAPES, n.shape, (s) => t('diagram.shape.' + s), (s) => O().setNodes({ shape: s })) },
      { label: t('diagram.menu.add_linked'), sub: ['up', 'right', 'down', 'left'].map((d) => ({ label: t('diagram.menu.side_' + d), key: 'Alt+' + { up: '↑', down: '↓', left: '←', right: '→' }[d], act: () => O().addNext(d) })) },
      '-',
      { label: t('diagram.menu.copy'), key: key('diagram.copy', 'Ctrl+C'), act: () => O().copy() },
      { label: t('diagram.menu.cut'), key: key('diagram.cut', 'Ctrl+X'), act: () => O().cut() },
      { label: t('diagram.menu.duplicate'), key: key('diagram.duplicate', 'Ctrl+D'), act: () => O().duplicate() },
      { label: t('diagram.menu.delete'), key: 'Delete', act: () => O().remove() },
      '-',
      { label: t('diagram.menu.front'), act: () => O().toFront() },
      { label: t('diagram.menu.back'), act: () => O().toBack() },
    ];
  }
  function edgeItems(e) {
    return [
      { label: t('diagram.menu.edit_text'), key: 'Enter', act: () => g.DG.edit.open(e.id) },
      { label: t('diagram.panel.line'), sub: radio(M.LINES, e.line, (v) => t('diagram.line.' + v), (v) => O().setEdges({ line: v })) },
      { label: t('diagram.panel.arrows'), sub: radio(M.HEADS, e.head, (v) => t('diagram.head.' + v), (v) => O().setEdges({ head: v })) },
      { label: t('diagram.panel.path'), sub: radio(M.ROUTES, e.route, (v) => t('diagram.route.' + v), (v) => O().setEdges({ route: v })) },
      { label: t('diagram.menu.reverse'), act: () => O().reverse() },
      '-',
      { label: t('diagram.menu.delete'), key: 'Delete', act: () => O().remove() },
    ];
  }
  function canvasItems(at) {
    const has = S().doc().nodes.length > 0;
    return [
      { label: t('diagram.menu.add_here'), act: () => { const id = O().add('box', { at, from: null }); g.DG.edit.open(id); } },
      { label: t('diagram.menu.paste'), key: key('diagram.paste', 'Ctrl+V'), disabled: !O().hasClip(), act: () => O().paste() },
      '-',
      { label: t('diagram.menu.select_all'), key: key('diagram.select-all', 'Ctrl+A'), disabled: !has, act: () => O().selectAll() },
      { label: t('diagram.panel.tidy'), disabled: !has, act: () => O().tidy() },
      { label: t('diagram.tb.fit'), key: 'Shift+1', disabled: !has, act: () => V().fit() },
    ];
  }
  /** The items for what is under the pointer (ev null: the keyboard's menu, for the selection). */
  function items(target, ev) {
    const doc = S().doc(), hit = target && target.closest ? target.closest('[data-node],[data-edge]') : null;
    let id = hit ? hit.dataset.node || hit.dataset.edge : null;
    if (!ev && !id) { const sel = S().selected(); id = sel.length === 1 ? sel[0] : null; }
    if (id && !S().isSel(id)) S().select(id);
    const n = id && M.nodeById(doc, id), e = id && M.edgeById(doc, id);
    if (S().selected().length > 1 && id) return nodeItems(n || doc.nodes[0]).filter((x) => x === '-' || !x.sub && x.key !== 'Enter');
    if (n) return nodeItems(n);
    if (e) return edgeItems(e);
    const at = ev ? V().toWorld(ev.clientX, ev.clientY) : V().middle();
    return canvasItems(at);
  }
  function mount(stage) { if (g.SlopCtx) g.SlopCtx.bind(stage, items); }
  g.DG.menu = { mount, items };
})(window);
