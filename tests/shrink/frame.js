/* Slop Shrink test helpers: load the real app in an iframe of a tests/shrink page and drive it with the clicks and keys a
 * person makes; make small sample videos with the app's own sample maker. Classic script, after tests/harness.js.
 * Exposes window.SKT. */
(function () {
  'use strict';
  const { waitFor, sleep } = SlopTest;
  let f = null;
  const W = () => f.contentWindow;
  const D = () => f.contentDocument;
  const q = (sel) => D().querySelector(sel);
  const qa = (sel) => [...D().querySelectorAll(sel)];
  const S = () => W().SlopShrink;
  const visible = (n) => !!n && n.getBoundingClientRect().width > 0 && n.getBoundingClientRect().height > 0;

  /** The app fresh in a frame of this width (settings cleared unless keep), once its boot has run. */
  async function open(width = 1280, { keep = false, query = '' } = {}) {
    if (!keep) { try { localStorage.removeItem('slop.shrink.settings'); localStorage.setItem('slop-firstrun:convert', '1'); } catch (e) { /* private */ } }
    f = document.createElement('iframe');
    f.style.cssText = `width:${width}px;height:800px;border:0;display:block`;
    f.src = '../../shrink/index.html' + query;
    document.body.replaceChildren(f);
    await waitFor(() => { const d = f.contentDocument; return d && d.readyState === 'complete' && d.body.classList.contains('ready') && d.querySelector('#sk-bar .sab-name') && d.querySelector('#sk-run'); }, { timeout: 30000 });
    return W();
  }
  /** A short sample video made by the app (seconds, size, frame rate, bitrate). */
  const sample = (o = {}) => S().sample.make(Object.assign({ seconds: 2, width: 320, height: 240, fps: 15, kbps: 3000 }, o));
  /** Videos into the app through the intake, as a drop would; resolves when the last is in the list. */
  async function take(files) {
    const n = S().app.state().items.length + files.length;
    await S().app.take(files);
    await waitFor(() => S().app.state().items.length === n, { timeout: 20000 });
    return S().app.state().item;
  }
  /** Shrink with these settings and wait until it is done (the result, or the reason in the note). */
  async function shrink(settings, timeout = 120000) {
    if (settings) S().settings.set(settings);
    const out = await S().app.run();
    await waitFor(() => !S().app.state().busy, { timeout });
    return out;
  }
  /** The engine the plan picks for the video shown (it is worked out in the background). */
  async function engine() {
    const A = S().app, it = A.state().item;
    await waitFor(() => A.engineFor(it, S().settings.get()), { timeout: 10000 });
    return A.engineFor(it, S().settings.get()).engine;
  }
  const key = (k, o = {}) => D().dispatchEvent(new (W().KeyboardEvent)('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
  const head = async (blob, n) => new Uint8Array(await blob.slice(0, n).arrayBuffer());
  const panelText = () => q('#sk-panel').textContent.replace(/\s+/g, ' ');
  window.SKT = { open, sample, take, shrink, engine, key, head, panelText, visible, q, qa, W, D, S, sleep, waitFor, frame: () => f };
})();
