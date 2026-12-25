/* Slopnodes selection actions: copy, paste, duplicate, delete and select all, for one node or every selected node, each
 * one undo step. A copy keeps the wires between the copied nodes (and those into them), and the copies' formulas name
 * each other (model.js copy and paste). Classic script, before app.js, which calls
 *   window.SlopNodesGroup(app) → { ids, copySel, pasteAt, duplicate, deleteNodes, deleteSel, selectAll }
 * with app = { S, M, V, node, pushUndo, snapshot, changed, status, t, kindName }. */
(function () {
  'use strict';
  window.SlopNodesGroup = function group(app) {
    const { S, M, V, node, pushUndo, snapshot, changed, status, t, kindName } = app;
    const live = (list) => list.filter((id) => node(id));
    /** The selected nodes that are still on the canvas. */
    const ids = () => (S.sel.kind === 'node' ? live(S.sel.ids || [S.sel.id]) : []);
    /** The nodes a node's menu acts on: every selected node when it is one of them, else that node alone. */
    const around = (id) => (ids().includes(id) ? ids() : [id]);
    const label = (n) => n.name || kindName(n.type);

    function copySel(list = ids()) {
      const keep = live(list);
      if (!keep.length) return status(t('nodes.st.select_copy'));
      S.clip = M.copy(S.g, keep);
      status(keep.length === 1 ? t('nodes.st.copied', { name: label(node(keep[0])) }) : t('nodes.st.copied_n', { n: keep.length }));
    }

    /** Pastes the copied nodes with their top left corner at pt, or a little past the last place the menu was opened. */
    function pasteAt(pt) {
      if (!S.clip || !S.clip.nodes.length) return status(t('nodes.st.nothing_copied'));
      const to = pt || { x: S.last.x + 30, y: S.last.y + 30 };
      const x0 = Math.min(...S.clip.nodes.map((n) => n.x)), y0 = Math.min(...S.clip.nodes.map((n) => n.y));
      pushUndo(snapshot());
      const made = M.paste(S.g, S.clip, to.x - x0, to.y - y0);
      changed(true);
      V.selectNodes(made);
      status(t('nodes.st.pasted'));
    }

    function duplicate(list = ids()) {
      const keep = live(list);
      if (!keep.length) return;
      const first = node(keep[0]);
      pushUndo(snapshot());
      const made = M.paste(S.g, M.copy(S.g, keep), 36, 36);
      changed(true);
      V.selectNodes(made);
      status(keep.length === 1 ? t('nodes.st.duplicated', { name: label(first) }) : t('nodes.st.duplicated_n', { n: keep.length }));
    }

    /** Deletes the nodes and their wires after one question. */
    async function deleteNodes(list) {
      const keep = live(list);
      if (!keep.length) return;
      const set = new Set(keep), n = node(keep[0]);
      const wires = S.g.links.filter((l) => set.has(l.from) && !set.has(l.to)).length;
      const title = keep.length > 1 ? t('nodes.dlg.delete_n', { n: keep.length }) : n.name ? t('nodes.dlg.delete', { name: n.name }) : t('nodes.dlg.delete_this');
      const body = keep.length > 1 ? t('nodes.dlg.delete_n_body') : wires ? t('nodes.dlg.delete_wires', { n: wires }) : t('nodes.dlg.delete_body');
      const ok = await SlopUI.confirm(title, body, t('ui.delete'), { danger: true });
      if (!ok) return;
      pushUndo(snapshot());
      for (const id of keep) M.removeNode(S.g, id);
      V.select(null, null);
      changed(true);
      status(keep.length > 1 ? t('nodes.st.deleted_n', { n: keep.length }) : t('nodes.st.deleted'));
    }

    function deleteSel() {
      if (S.sel.kind === 'link') { pushUndo(snapshot()); M.disconnect(S.g, S.sel.id); V.select(null, null); changed(true); return status(t('nodes.st.wire_removed')); }
      if (ids().length) return deleteNodes(ids());
      status(t('nodes.st.select_first'));
    }

    function selectAll() {
      V.selectNodes(S.g.nodes.map((n) => n.id));
      status(t('nodes.st.selected_n', { n: S.g.nodes.length }));
    }

    return { ids, around, copySel, pasteAt, duplicate, deleteNodes, deleteSel, selectAll };
  };
})();
