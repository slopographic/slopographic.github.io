/* Slop Diagram: typing a box's or a link's text where it is. A text area over the box (or the link's label), in the
 * box's font at the zoom; the diagram (and the text mode) follows each key, as one undo step for the whole edit.
 * Enter keeps it (Shift+Enter: a new line), Escape puts the old text back, a click elsewhere keeps it.
 *   DG.edit.mount(stage, area)   open(id, first)  (first: a character typed on a selected box starts the text with it)
 *   commit()  isOpen()  current() → the id being edited   place()  (after a zoom or pan)   Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, S = () => g.DG.state, V = () => g.DG.view, R = () => g.DG.render;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let stage = null, area = null, cur = null;

  function place() {
    if (!cur) return;
    const doc = S().doc(), z = V().zoom(), pan = V().pan(), n = M.nodeById(doc, cur.id);
    let x, y, w, h, size;
    if (n) {
      x = n.x; y = n.y; w = n.w; h = n.h; size = D.text.SIZE;
    } else {
      const m = R().geo().get(cur.id);
      if (!m) return close(false);
      const lines = Math.max(1, area.value.split('\n').length);
      w = Math.max(140, D.text.measure(area.value, 13) + 30); h = lines * 13 * D.text.LINE + 12; size = 13;
      x = m.label.x - w / 2; y = m.label.y - h / 2;
    }
    const lines = Math.max(1, area.value.split('\n').length), lh = size * D.text.LINE;
    Object.assign(area.style, { left: pan.x + x * z + 'px', top: pan.y + y * z + 'px', width: w * z + 'px', height: h * z + 'px', fontSize: size * z + 'px',
      lineHeight: lh * z + 'px', paddingTop: Math.max(2, ((h - lines * lh) / 2) * z) + 'px' });
  }
  function write(value) {
    const id = cur.id;
    S().commit(t('diagram.undo.text'), (d) => { const x = M.nodeById(d, id) || M.edgeById(d, id); if (x) x.text = value.slice(0, M.LIMITS.text); }, { tag: 'text:' + id });
  }
  function open(id, first) {
    if (cur) close(true);
    const doc = S().doc(), x = M.nodeById(doc, id) || M.edgeById(doc, id);
    if (!x) return false;
    if (!S().isSel(id) || S().selected().length !== 1) S().select(id);
    const nd = M.nodeById(doc, id);
    if (nd && V().zoom() < 0.6) {   // too small to type in: zoom to 100 % on the box first
      const c = V().toClient(nd.x + nd.w / 2, nd.y + nd.h / 2);
      V().zoomAt(1 / V().zoom(), c.x, c.y);
      V().reveal(nd);
    }
    S().history.cut();
    cur = { id, orig: x.text };
    area.value = first != null ? first : x.text;
    area.setAttribute('aria-label', t(M.nodeById(doc, id) ? 'diagram.edit.box_label' : 'diagram.edit.link_label'));
    area.hidden = false;
    stage.classList.add('dg-editing');
    place();
    R().draw();
    area.focus({ preventScroll: true });
    if (first != null) { area.setSelectionRange(area.value.length, area.value.length); write(area.value); } else area.select();
    return true;
  }
  function close(keep) {
    if (!cur) return;
    const c = cur;
    cur = null;
    if (!keep && (M.nodeById(S().doc(), c.id) || M.edgeById(S().doc(), c.id))) {
      S().commit(t('diagram.undo.text'), (d) => { const x = M.nodeById(d, c.id) || M.edgeById(d, c.id); if (x) x.text = c.orig; }, { tag: 'text:' + c.id });
    }
    S().history.cut();
    area.hidden = true;
    stage.classList.remove('dg-editing');
    R().draw();
    if (document.activeElement === area || document.activeElement === document.body) stage.focus({ preventScroll: true });
  }
  function mount(stageEl, areaEl) {
    stage = stageEl; area = areaEl;
    area.addEventListener('input', () => { if (cur) { write(area.value); place(); } });
    area.addEventListener('keydown', (e) => {
      e.stopPropagation();   // the canvas's own keys (Delete, the arrows) are not for the text
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); close(true); }
      else if (e.key === 'Escape') { e.preventDefault(); close(false); }
      else if (e.key === 'Tab') { e.preventDefault(); close(true); }
    });
    area.addEventListener('blur', () => { if (cur) close(true); });
    area.addEventListener('pointerdown', (e) => e.stopPropagation());
    V().on(place);
  }
  g.DG.edit = { mount, open, commit: () => close(true), cancel: () => close(false), isOpen: () => !!cur, current: () => (cur ? cur.id : null), place };
})(window);
