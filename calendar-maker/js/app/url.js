/* Slop Calendar Maker: the settings kept in the address, after the #, so a bookmark or a sent link brings them back and
 * the browser's Back and Forward step through the changes. What a person types (title, column names, own names, own
 * dates) stays out of the address: it is kept by this browser and in the design file. Pure parts also module.exports.
 *   window.CalUrl: pack(design) -> '#layout=list&…' | ''    unpack(hash, design) -> patch | null
 *   start(app, { closeTop }): closeTop() closes what covers the page and says whether there was something */
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('CalDesign', '../core/design.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalUrl = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D) {
  'use strict';
  const TYPED = ['v', 'title', 'renames', 'events', 'columns'];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const BLANK = ['art', 'titleFont'];   // '' there means "none", and is written so
  const plain = (v) => encodeURIComponent(v).replace(/%3A/g, ':').replace(/%23/g, '');
  const place = (c) => (c.region ? plain(c.cc) + ':' + plain(c.region) : plain(c.cc));

  function write(key, value) {
    if (key === 'countries') return value.map(place).join(',');
    if (key === 'custom') return value.w + 'x' + value.h;
    if (Array.isArray(value)) return value.map(plain).join(',');
    if (typeof value === 'boolean') return value ? '1' : '0';
    if (value === '' && BLANK.includes(key)) return 'none';
    return plain(value);
  }
  /** One value back from its text, shaped like the usual value of that setting; CalDesign.normalize checks it. */
  function parse(key, text, usual) {
    const items = () => text.split(',').filter(Boolean).map(decodeURIComponent);
    if (key === 'countries') return text.split(',').filter(Boolean).map((c) => { const [cc, region = ''] = c.split(':').map(decodeURIComponent); return { cc, region }; });
    if (key === 'custom') { const [w, h] = text.split('x').map(Number); return { w, h }; }
    if (key === 'colSizes') return items().map(Number);
    if (Array.isArray(usual)) return items();
    if (typeof usual === 'boolean') return text === '1';
    if (typeof usual === 'number') return Number(text);
    if (text === 'none' && BLANK.includes(key)) return '';
    const value = decodeURIComponent(text);
    return key === 'accent' && value ? '#' + value.replace(/^#/, '') : value;
  }

  /** "#layout=list&lang=sv-SE&countries=SE": only what differs from the usual, readable and short. */
  function pack(design) {
    const usual = D.defaults(), out = [];
    for (const key of Object.keys(usual)) if (!TYPED.includes(key) && !same(design[key], usual[key])) out.push(key + '=' + write(key, design[key]));
    if (design.columns.length !== usual.columns.length) out.push('cols=' + design.columns.length);
    // the usual year moves on every August: a link names its year, so that it opens the same calendar later too
    if (out.length && design.year === usual.year) out.unshift('year=' + design.year);
    return out.length ? '#' + out.join('&') : '';
  }

  /** The settings named in an address, or null when it is not one of ours. Links made before (#c={json}) still open. */
  function named(hash, usual) {
    const body = String(hash || '').replace(/^#/, '');
    try {
      if (body.startsWith('c=')) {
        const kept = JSON.parse(decodeURIComponent(body.slice(2)));
        return kept && typeof kept === 'object' ? Object.assign({ cols: kept.n }, kept) : null;
      }
      const kept = {};
      for (const pair of body.split('&')) {
        const at = pair.indexOf('='), key = pair.slice(0, at), text = pair.slice(at + 1);
        if (at < 1) continue;
        if (key === 'cols') kept.cols = Number(text);
        else if (Object.prototype.hasOwnProperty.call(usual, key) && !TYPED.includes(key)) kept[key] = parse(key, text, usual[key]);
      }
      return !body || Object.keys(kept).length ? kept : null;
    } catch (e) { return null; }
  }

  /** Every setting the address speaks for: the ones it names, and the usual value of the rest. */
  function unpack(hash, design) {
    const usual = D.defaults(), kept = named(hash, usual), patch = {};
    if (!kept) return null;
    for (const key of Object.keys(usual)) if (!TYPED.includes(key)) patch[key] = key in kept ? kept[key] : usual[key];
    const n = Math.min(8, Math.max(1, Number(kept.cols) || usual.columns.length));
    patch.columns = Array.from({ length: n }, (_, i) => design.columns[i] || '');
    return patch;
  }

  function start(app, { closeTop = () => false, win = window } = {}) {
    let pushed = 0, reading = false;
    const names = [];   // column names past a shorter list, for when Back makes it long again
    const remember = () => app.design.columns.forEach((c, i) => { names[i] = c; });
    const address = (hash) => win.location.pathname + win.location.search + hash;
    const read = () => {
      const patch = unpack(win.location.hash, app.design);
      if (!patch) return;
      patch.columns = patch.columns.map((c, i) => c || names[i] || '');
      reading = true;
      try { app.set(patch, { undo: false }); } finally { reading = false; }
    };
    const write = (push) => {
      const hash = pack(app.design);
      if (hash === win.location.hash) return;
      const now = Date.now(), add = push && now - pushed > 800;   // quick changes in a row are one step back
      if (push) pushed = now;
      try { win.history[add ? 'pushState' : 'replaceState'](win.history.state, '', address(hash)); } catch (e) { /* blocked: no link */ }
    };
    const back = () => {
      if (!closeTop()) { read(); return; }
      const hash = pack(app.design);
      if (hash === win.location.hash) return;   // the step the dialog itself had taken
      try { win.history.pushState(win.history.state, '', address(hash)); } catch (e) { /* blocked */ }   // Back was for the dialog
    };
    remember();
    if (win.location.hash.includes('=')) read();
    write(false);
    app.on((what) => { if (what !== 'design') return; remember(); if (!reading) write(true); });
    win.addEventListener('popstate', back);
  }

  return { pack, unpack, start };
});
