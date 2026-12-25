/* Slop Stems test helpers: the real app in an iframe (stems/index.html), the sample song opened through the drop zone's
 * "Try a sample song", a WAV read back, and the keys pressed the way a person presses them. Used by tests/stems/*.test.html. */
(function (g) {
  'use strict';
  const { waitFor } = g.SlopTest;
  /** The app at a width, with its settings forgotten; resolves the iframe's document once the app and the shell are up. */
  async function open(width, q = '') {
    try { g.localStorage.removeItem('slop.stems.settings'); g.localStorage.removeItem('slop-frame:stems'); } catch (e) { /* none */ }
    const f = document.createElement('iframe');
    f.style.width = width + 'px'; f.style.height = '800px'; f.style.border = '0'; f.style.display = 'block';
    f.src = '../../stems/index.html' + q;
    document.body.replaceChildren(f);
    await waitFor(() => { const D = f.contentDocument; return D && D.readyState === 'complete' && D.body.classList.contains('ready') && D.querySelector('header .sh-switch') && D.querySelector('#st-bar .sab-btn, #st-bar button'); }, { timeout: 40000 });
    return f.contentDocument;
  }
  /** Presses "Try a sample song" and waits for the instant karaoke (the tempo and key found first). */
  async function sample(D) {
    const S = D.defaultView.SlopStems;
    const b = [...D.querySelectorAll('#st-drop button')].find((x) => /sample/i.test(x.textContent));
    if (!b) throw new Error('no sample button');
    b.click();
    await waitFor(() => { const st = S.app.state(); return st.facts && st.split && st.split.mode === 'instant' && !S.split.job(); }, { timeout: 90000 });
    return S;
  }
  /** Every button of the panel's foot, by its text. */
  const foot = (D) => [...D.querySelectorAll('#st-panel .sf-foot button, #st-panel .sf-foot-acts button')];
  const footButton = (D, re) => foot(D).find((b) => re.test(b.textContent.trim()));
  /** SlopUI.download stood in: every file the app hands out, as { blob, name }. */
  function catchDownloads(D) {
    const got = [], U = D.defaultView.SlopUI;
    U.download = (blob, name) => { got.push({ blob, name }); };
    return got;
  }
  /** A 16-bit WAV's header and its channels as floats. */
  async function readWav(blob) {
    const b = new DataView(await blob.arrayBuffer()), ch = b.getUint16(22, true), rate = b.getUint32(24, true), bits = b.getUint16(34, true);
    const n = b.getUint32(40, true) / (2 * ch), chans = Array.from({ length: ch }, () => new Float32Array(n));
    for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) chans[c][i] = b.getInt16(44 + 2 * (i * ch + c), true) / 32768;
    return { riff: String.fromCharCode(b.getUint8(0), b.getUint8(1), b.getUint8(2), b.getUint8(3)), ch, rate, bits, chans, seconds: n / rate };
  }
  /** How much of a part is in a signal: the part's share by projection (1: all of it, 0: none). */
  function share(sig, part) {
    let d = 0, e = 0;
    for (let c = 0; c < 2; c++) for (let i = 0; i < part[c].length && i < sig[c].length; i++) { d += sig[c][i] * part[c][i]; e += part[c][i] * part[c][i]; }
    return e ? d / e : 0;
  }
  /** A key pressed on an element (default the iframe's body), as SlopCmd and the page read it. */
  function key(D, k, o = {}, target) {
    const W = D.defaultView, el = target || D.body;
    const code = /^[0-9]$/.test(k) ? 'Digit' + k : k === ' ' ? 'Space' : /^[a-z]$/i.test(k) ? 'Key' + k.toUpperCase() : k;
    el.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, code, bubbles: true, cancelable: true }, o)));
  }
  const visible = (n) => !!n && n.getBoundingClientRect().width > 0 && n.getBoundingClientRect().height > 0;
  g.StemsTest = { open, sample, foot, footButton, catchDownloads, readWav, share, key, visible };
})(window);
