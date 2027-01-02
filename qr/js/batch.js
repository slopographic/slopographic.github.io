/* QR SLOP: the Batch tab (a secondary tab). Each non-empty line becomes one code, drawn with the current design and logo.
 * Every card has its own SVG and PNG download, and Download all (ZIP) saves every code as both, each file named after its
 * line (made unique). At most 100 lines are drawn. Classic script; exposes window.QRBatch. */
(function () {
  'use strict';
  if (window.QRBatch) return;
  const MAX = 100;
  const $ = (id) => document.getElementById(id);
  const E = (tag, attrs, ...kids) => window.SlopUI.el(tag, attrs, ...kids);
  const t = (k, v) => (window.SlopI18n ? window.SlopI18n.t(k, v) : k);

  let items = []; // the texts drawn now, in order
  let count = null; // the number of lines read by the last make(), or null before it

  function lines() {
    return $('qr-batch-in').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  }

  /** Reads the textarea and draws one card per line. */
  function make() {
    const all = lines();
    items = all.slice(0, MAX);
    count = all.length;
    note();
    draw();
  }
  /** The line under the button: how many codes, in the current language. */
  function note() {
    const n = count;
    $('qr-batch-note').textContent = !n ? t('qr.app.batch_empty')
      : n > MAX ? t('qr.app.batch_capped', { max: MAX, n }) : t('qr.app.batch_n', { n });
  }

  /** The file names of the codes (without "qr-" and the extension): each line's slug, else its number, made unique. */
  function names(list) {
    const seen = new Map();
    return list.map((text, i) => {
      const base = window.QRSave.slug(text) || String(i + 1), k = (seen.get(base) || 0) + 1;
      seen.set(base, k);
      return k > 1 ? base + '-' + k : base;
    });
  }
  /** One card: the code (or the reason it failed), the text, and the two downloads (named for a screen reader). */
  function card(text, n, name) {
    const app = window.QRApp;
    const art = E('div', { class: 'qr-card-art' });
    let svg = null;
    try { svg = app.svgFor(text); art.innerHTML = svg; } catch (e) { art.textContent = e.message; art.classList.add('qr-card-bad'); }
    const save = (kind) => t('qr.app.batch_save', { kind, n, text });
    return E('figure', { class: 'qr-card' },
      art,
      E('figcaption', { class: 'qr-card-cap', title: text }, text),
      E('div', { class: 'qr-card-btns' },
        E('button', { type: 'button', class: 'sui-btn', disabled: !svg, 'aria-label': save('SVG'), onclick: () => app.saveSvg(svg, name) }, 'SVG'),
        E('button', { type: 'button', class: 'sui-btn', disabled: !svg, 'aria-label': save('PNG'), onclick: () => app.savePng(svg, name) }, 'PNG')));
  }

  function draw() {
    const grid = $('qr-grid'), files = names(items);
    $('qr-batch-zip').disabled = !items.length;
    if (!items.length) { grid.replaceChildren(); return; }
    grid.replaceChildren(...items.map((item, i) => card(item, i + 1, files[i])));
  }

  /** Download all: one ZIP of every code drawn, as SVG and PNG (a line that makes no code is left out). Resolves the files' names. */
  async function zip() {
    if (!items.length) return [];
    const app = window.QRApp, files = names(items), out = [], btn = $('qr-batch-zip');
    btn.disabled = true;
    try {
      for (let i = 0; i < items.length; i++) {
        let svg;
        try { svg = app.svgFor(items[i]); } catch (e) { continue; }
        out.push({ name: 'qr-' + files[i] + '.svg', data: svg, time: Date.now() });
        out.push({ name: 'qr-' + files[i] + '.png', data: await app.pngOf(svg), time: Date.now() });
      }
      if (!out.length) return [];
      window.SlopUI.download(await window.SlopZip.zip(out), 'qr-batch.zip');
      window.SlopUI.toast(t('qr.app.batch_zipped', { n: out.length / 2 }));
    } catch (e) { window.SlopUI.toast(e.message); } finally { btn.disabled = !items.length; }
    return out.map((f) => f.name);
  }

  /** Shown again when the tab opens, so the cards follow the current design. */
  function refresh() { if (items.length) draw(); }

  function init() {
    $('qr-batch-go').addEventListener('click', make);
    $('qr-batch-zip').addEventListener('click', zip);
    if (window.SlopI18n && window.SlopI18n.on) window.SlopI18n.on(() => { if (count !== null) note(); refresh(); });
  }

  window.QRBatch = { init, make, refresh, zip, names, items: () => items.slice() };
})();
