/* Slop Compress test helpers: the app in the page's iframe (#app), pictures made on a canvas, adding them the one way in,
 * waiting for the work, reading a result's pixels. Classic script, after tests/harness.js. Sets window.CP. */
(function () {
  'use strict';
  const { waitFor, sleep } = SlopTest;
  const f = () => document.getElementById('app');
  const CP = (window.CP = { W: null, D: null, S: null, got: [] });
  CP.$ = (id) => CP.D.getElementById(id);
  CP.shown = (el) => !!el && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
  /** Opens the app fresh at a width, with downloads caught in CP.got. */
  CP.boot = async function (width = 1280) {
    localStorage.removeItem('slop.compress.settings');
    const fr = f();
    fr.style.width = width + 'px';
    fr.src = 'about:blank';
    await waitFor(() => fr.contentWindow && fr.contentWindow.location.href === 'about:blank', { timeout: 5000 });
    fr.src = '../../compress/index.html';
    await waitFor(() => { const w = fr.contentWindow; return w && w.SlopCompress && w.SlopCompress.app && w.document.body.classList.contains('ready') && w.document.getElementById('cp-go'); }, { timeout: 20000 });
    CP.W = fr.contentWindow; CP.D = CP.W.document; CP.S = CP.W.SlopCompress; CP.got = [];
    CP.W.SlopUI.download = (blob, name) => CP.got.push({ blob, name });
    await CP.S.queue.ready();
  };
  /** A picture made on a canvas: a gradient with noise (a photo) or flat blocks (a chart), see-through corner optional. */
  CP.picture = async function (name, type, w, h, { flat = false, clear = false, q = 0.95 } = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (flat) { ['#f4f4f5', '#2563eb', '#16a34a', '#111827'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i * w / 4, 0, w / 4, h); }); }
    else {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d97706'); gr.addColorStop(0.5, '#0ea5e9'); gr.addColorStop(1, '#7c3aed');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const img = g.getImageData(0, 0, w, h);
      let seed = 7;
      for (let i = 0; i < img.data.length; i += 4) { seed = (seed * 16807) % 2147483647; const n = (seed / 2147483647 - 0.5) * 40; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
      g.putImageData(img, 0, 0);
    }
    if (clear) g.clearRect(0, 0, Math.round(w / 5), Math.round(h / 5));
    return new File([await new Promise((r) => c.toBlob(r, type, q))], name, { type });
  };
  CP.add = (files) => CP.W.SlopIntake.take(files, { to: 'compress' });
  CP.settle = async () => { await sleep(30); await CP.S.queue.idle(); await sleep(30); };
  CP.byName = (n) => CP.S.items.all().find((x) => x.name === n);
  /** The pixels of a picture file, decoded by this page. */
  CP.pixels = async function (blob) {
    const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, data: g.getImageData(0, 0, bmp.width, bmp.height).data };
  };
  CP.click = (el) => { el.dispatchEvent(new CP.W.PointerEvent('pointerdown', { bubbles: true })); el.click(); };
})();
