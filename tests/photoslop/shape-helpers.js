/* PhotoSlop shape and fill layer tests: the helpers the pages share (shapes.test.html, shapes-edit.test.html,
 * solid-fill.test.html). Classic script. The page has an iframe with id "app" (about:blank) and calls bootApp() first.
 * Covers: photoslop/js/tools/shape-layer.js, photoslop/js/tools/shape-edit.js, photoslop/js/layers/fill-layer.js */
  let W, win;
  /** Opens PhotoSlop in the frame with no saved documents or tool options, and waits until it is ready. */
  async function bootApp() {
    await new Promise((res) => { const q = indexedDB.deleteDatabase('slopshop'); q.onsuccess = q.onerror = q.onblocked = () => res(); });
    try { for (const k of Object.keys(localStorage)) if (/tools|tool$/.test(k)) localStorage.removeItem(k); } catch (e) { /* none saved */ }
    const f = document.getElementById('app');
    await new Promise((res) => { f.onload = () => { f.onload = null; res(); }; f.src = '../../photoslop/index.html'; });
    win = f.contentWindow;
    await SlopTest.waitFor(() => win.document && win.document.body && win.document.body.classList.contains('ready'), { timeout: 30000 });
    W = new Proxy({}, { get: (_, k) => win.eval(String(k)) });   // not returned: await would ask it for then
  }
  const SHAPE_DEFAULTS = { kind: 'rect', fill: true, fillColor: '#ff0000', stroke: false, strokeColor: '#0000ff', strokeW: 10, strokePos: 'center', radius: 0, sides: 5 };
  /** A new 400 × 300 white document at 100 % with the Shape tool on and its options set (opts over SHAPE_DEFAULTS). */
  function shapeDoc(opts = {}) {
    W.newDocTab(400, 300, '#ffffff', 'Shapes'); W.actualPixels(); W.selectTool('move');
    Object.assign(W.T.shape, SHAPE_DEFAULTS, opts);
    W.selectTool('shape');
    W.syncShapeOptions();   // the bar's values as the last ones seen (no shape layer is active)
  }
  const ev = (type, x, y, mods = {}) => new win.PointerEvent(type, Object.assign({ bubbles: true, cancelable: true, pointerId: 9, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y }, mods));
  /** A drag with the active tool from document point a to b on the viewport (mods: shiftKey, altKey). */
  function drag(a, b, mods) {
    const el = W.V.el, at = (p) => W.toScreen(p.x, p.y), r = el.getBoundingClientRect(), s = at(a), e = at(b);
    el.dispatchEvent(ev('pointerdown', r.left + s.x, r.top + s.y, mods));
    el.dispatchEvent(ev('pointermove', r.left + (s.x + e.x) / 2, r.top + (s.y + e.y) / 2, mods));
    el.dispatchEvent(ev('pointermove', r.left + e.x, r.top + e.y, mods));
    el.dispatchEvent(ev('pointerup', r.left + e.x, r.top + e.y, mods));
  }
  /** An options bar control by its aria-label (the number field of a slider: num = true). */
  const optEl = (label, sel = '') => win.document.querySelector(`#options ${sel}[aria-label="${label}"]`);
  /** The checkbox of an options bar check, by its visible text. */
  const optCheckbox = (text) => [...win.document.querySelectorAll('#options .opt-check')].find((l) => l.textContent.trim() === text).querySelector('input');
  /** Sets a number field or a select of the options bar, as a person does (change event). */
  async function setOpt(label, value, sel = 'input.opt-num') {
    const input = optEl(label, sel);
    input.value = String(value); input.dispatchEvent(new win.Event('change')); await SlopTest.sleep(20);
  }
  /** Picks a kind in the options bar's kind select. */
  async function setKind(kind) { await setOpt('Shape', kind, 'select'); }
  /** Clicks a checkbox of the options bar (its change event). */
  async function toggleOpt(text) { const c = optCheckbox(text); c.checked = !c.checked; c.dispatchEvent(new win.Event('change')); await SlopTest.sleep(20); }
  const dlg = () => [...win.document.querySelectorAll('.sui-dlg')].pop();
  const dlgButton = (label) => [...dlg().querySelectorAll('.sui-btn')].find((b) => b.textContent === label);
  /** In the open colour picker, types a hex colour (live) and presses OK or Cancel. */
  async function pickInDialog(hex, button = 'OK') {
    await SlopTest.waitFor(() => dlg() && dlg().querySelector('.scp-hex'), { timeout: 5000 });
    const f = dlg().querySelector('.scp-hex');
    f.value = hex.replace('#', ''); f.dispatchEvent(new win.Event('input', { bubbles: true }));
    await SlopTest.sleep(30);
    const live = W.activeLayer();
    dlgButton(button).click();
    await SlopTest.waitFor(() => !dlg() || !dlg().querySelector('.scp-hex'), { timeout: 5000 });
    await SlopTest.sleep(30);
    return live;
  }
  /** [r,g,b,a] of a layer at a document point. */
  const at = (L, x, y) => SlopTest.pixel(L.canvas, x - L.x, y - L.y);
  /** True when [r,g,b,a] is the colour (#rrggbb, opaque) within a small tolerance. */
  const isColor = (px, hex) => { const n = parseInt(hex.slice(1), 16), want = [n >> 16, (n >> 8) & 255, n & 255]; return px[3] > 240 && want.every((v, i) => Math.abs(px[i] - v) <= 6); };
  /** The flattened page at a document point. */
  const flatAt = (x, y) => SlopTest.pixel(W.flattenCanvas('#ffffff'), x, y);
