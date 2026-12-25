// Slop Effects right-click and Menu-key menus (SlopCtx, shared/ctxmenu.js): on a layer row (duplicate, delete, move,
// hide, animate in or out, parent), on a keyframe diamond (ease, copy, delete) and on the preview (the selected layer's
// items, then Add layer). Each item runs the action the commands run (cmd.js), and picks the row or the keys it was
// opened on first, so the menu is about what sits under the pointer. A layer row dragged up or down (mouse or pen; a
// finger scrolls the timeline) moves the layer to where it is dropped, one undo step. Classic script:
// window.SlopEffects.timelineMenu.
(function (g) {
  'use strict';
  const ns = (g.SlopEffects = g.SlopEffects || {});
  const D = () => ns.defs, t = (k, v) => ns.defs.t(k, v);
  const SAME = (a, b) => a.layer === b.layer && a.prop === b.prop && Math.abs(a.t - b.t) < 1e-6;
  const DRAG_PX = 6;

  /** Binds the menus and the row drag. ctx: { S, act, ka, io, timeline (the timeline's host), view (the preview's) }. */
  function mount(ctx) {
    const { S, act, ka, io } = ctx;

    /** The layer as the one the actions act on: kept in the pick when it is in it, else picked alone. */
    function pickLayer(id) {
      if (S.sel.layer === id) return;
      const cur = act.picked();
      S.select(cur.includes(id) ? { layer: id, layers: cur, keys: [], fx: null } : { layer: id, keys: [], fx: null });
    }
    const on = (id, fn) => () => { pickLayer(id); fn(); };

    function layerItems(id) {
      const layer = S.doc.layers.find((l) => l.id === id);
      if (!layer) return null;
      const i = S.doc.layers.indexOf(layer);
      const parents = S.doc.layers.filter((l) => l.id !== id && !ns.values.wouldLoop(S.doc, id, l.id));
      const presets = (dir) => ns.propsFx.presetList().map(([v, l]) => ({ label: l, act: on(id, () => ka.animate(dir, v, id)) }));
      return [
        { label: t('effects.cmd.dup'), key: 'Mod+D', act: on(id, () => act.duplicateLayer()) },
        { label: t('effects.undo.delete_layer'), key: 'Delete', act: on(id, () => act.removeLayer()) },
        '-',
        { label: t('effects.cmd.up'), key: ']', disabled: i <= 0, act: on(id, () => act.moveLayer(-1)) },
        { label: t('effects.cmd.down'), key: '[', disabled: i >= S.doc.layers.length - 1, act: on(id, () => act.moveLayer(1)) },
        { label: t(layer.hidden ? 'effects.tl.show' : 'effects.tl.hide'), act: () => act.setHidden(id, !layer.hidden) },
        '-',
        { label: t('effects.motion.in'), sub: presets('in') },
        { label: t('effects.motion.out'), sub: presets('out') },
        { label: t('effects.props.parent_layer'), sub: [{ label: t('ui.none'), check: !layer.parent, act: () => act.setParent(null, id) }]
          .concat(parents.map((p) => ({ label: p.name, check: layer.parent === p.id, act: () => act.setParent(p.id, id) }))) },
      ];
    }

    function keyItems(refs) {
      const pick = () => { if (!refs.every((r) => S.sel.keys.some((k) => SAME(k, r)))) S.select({ layer: refs[0].layer, fx: null, keys: refs.map((r) => ({ ...r })) }); };
      const onKeys = (fn) => () => { pick(); fn(); };
      return [
        { label: t('effects.graph.ease'), sub: D().EASES.filter((e) => e[0] !== 'bezier').map(([v, l]) => ({ label: D().word('ease', v, l), act: onKeys(() => ka.setEaseAll(v)) })) },
        { label: t('effects.ctx.copy_keys'), key: 'Mod+C', act: onKeys(() => ka.copy()) },
        { label: t('effects.ctx.delete_keys'), key: 'Delete', act: onKeys(() => act.deleteSelection()) },
      ];
    }

    if (g.SlopCtx) {
      g.SlopCtx.bind(ctx.timeline, (target) => {
        const dia = target.closest && target.closest('.fx-diamond');
        const refs = dia && ns.timeline.refsOf(dia);
        if (refs) return keyItems(refs);
        const row = target.closest && target.closest('.fx-lrow[data-layer]');
        return row ? layerItems(row.dataset.layer) : null;
      });
      if (ctx.view) {
        g.SlopCtx.bind(ctx.view, () => {
          const add = { label: t('effects.ctx.add_layer'), sub: ns.menus.layerItems(S, act, io) };
          const mine = S.sel.layer ? layerItems(S.sel.layer) : null;
          return mine ? mine.concat('-', add) : [add];
        });
      }
    }

    /* The row drag: a pointer held on a layer's label cell and moved up or down past DRAG_PX. */
    ctx.timeline.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest && e.target.closest('.fx-lrow[data-layer] > .fx-lcell');
      if (!cell || e.button !== 0 || e.pointerType === 'touch' || e.target.closest('button')) return;   // touch-ok: a finger scrolls the timeline; touch has the menu (a long press)
      const id = cell.parentElement.dataset.layer, startY = e.clientY;
      let dragging = false;
      const rows = () => [...ctx.timeline.querySelectorAll('.fx-lrow[data-layer]')];
      // the row under the pointer: the layer takes its place in the stack (above the pointer's first row, below its last)
      const target = (y) => { const r = rows(); let k = 0; r.forEach((el, n) => { if (el.getBoundingClientRect().top <= y) k = n; }); return k; };
      const mark = (y) => { const k = target(y); rows().forEach((el, n) => el.classList.toggle('is-drop', dragging && n === k)); };
      const move = (ev) => {
        if (!dragging && Math.abs(ev.clientY - startY) < DRAG_PX) return;
        if (!dragging) { dragging = true; try { cell.setPointerCapture(ev.pointerId); } catch (err) { /* synthetic event */ } cell.parentElement.classList.add('is-drag'); }
        mark(ev.clientY);
      };
      const end = (ev) => {
        g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', end); g.removeEventListener('pointercancel', end);
        if (!dragging) return;
        const from = S.doc.layers.findIndex((l) => l.id === id), to = ev.type === 'pointerup' ? target(ev.clientY) : from;
        dragging = false; mark(0);
        cell.parentElement.classList.remove('is-drag');
        if (to !== from) act.moveLayerTo(id, to);
      };
      g.addEventListener('pointermove', move); g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    });
  }

  ns.timelineMenu = { mount };
})(typeof window !== 'undefined' ? window : globalThis);
