/* Slop Diagram test helpers (tests/diagram/*.test.html): open the app fresh in the frame, and drive the canvas with
 * pointer events at the screen points of boxes (the stage listens; the events start on what is under the point).
 *   DT.open(frame, { keep }) → { W, D, S }   DT.center(W, id) → { x, y } (client)   DT.drag(W, from, to, opts)
 *   DT.tap(W, at, opts)   DT.key(W, el, key, mods)   DT.wait(ms) */
(function () {
  'use strict';
  const { waitFor } = SlopTest;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function open(fr, { keep = false } = {}) {
    if (!keep) { fr.src = 'about:blank'; await wait(30); for (const k of ['slop-diagram', 'slop-diagram-ui', 'slop-frame:diagram']) localStorage.removeItem(k); }
    // a reload (keep) sets the same address: the page that is there is ready too, so wait for the new document
    const old = fr.contentDocument;
    fr.src = '../../diagram/index.html';
    await waitFor(() => { try { const w = fr.contentWindow; return w.document !== old && w.DG && w.DG.main && w.document.body.classList.contains('ready') && w.document.getElementById('dg-download'); } catch (e) { return false; } }, { timeout: 30000 });
    const W = fr.contentWindow;
    await wait(60);
    return { W, D: W.document, S: W.DG.state };
  }
  function center(W, id) {
    const el = W.document.querySelector(`[data-node="${id}"] .dg-shape`), r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  const init = (W, p, o = {}) => Object.assign({ clientX: p.x, clientY: p.y, pointerId: o.id || 1, pointerType: o.type || 'mouse', isPrimary: true, bubbles: true, cancelable: true,
    button: o.button || 0, buttons: 1, shiftKey: !!o.shift, altKey: !!o.alt, ctrlKey: !!o.ctrl }, {});
  const at = (W, p) => W.document.elementFromPoint(p.x, p.y) || W.document.getElementById('dg-stage');
  /** A drag from one screen point to another in steps (pointerdown on what is under the first point). */
  async function drag(W, from, to, o = {}) {
    const target = o.target || at(W, from), stage = W.document.getElementById('dg-stage');
    target.dispatchEvent(new W.PointerEvent('pointerdown', init(W, from, o)));
    const n = o.steps || 6;
    for (let i = 1; i <= n; i++) {
      const p = { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n };
      stage.dispatchEvent(new W.PointerEvent('pointermove', init(W, p, o)));
      await wait(5);
    }
    stage.dispatchEvent(new W.PointerEvent('pointerup', Object.assign(init(W, to, o), { buttons: 0 })));
    await wait(40);
  }
  async function tap(W, p, o = {}) {
    const target = o.target || at(W, p), stage = W.document.getElementById('dg-stage');
    target.dispatchEvent(new W.PointerEvent('pointerdown', init(W, p, o)));
    stage.dispatchEvent(new W.PointerEvent('pointerup', Object.assign(init(W, p, o), { buttons: 0 })));
    await wait(30);
  }
  function key(W, el, k, m = {}) {
    const ev = new W.KeyboardEvent('keydown', { key: k, code: m.code || '', bubbles: true, cancelable: true, shiftKey: !!m.shift, altKey: !!m.alt, ctrlKey: !!m.ctrl, metaKey: !!m.meta });
    el.dispatchEvent(ev);
    return ev;
  }
  window.DT = { open, center, drag, tap, key, wait };
})();
