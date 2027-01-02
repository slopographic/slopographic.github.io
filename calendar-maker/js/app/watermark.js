/* Slop Calendar Maker: the watermark switch and the site's one watermark panel (shared/watermark): text or logo layers,
 * position, opacity, tiling, and the watermarks saved in other apps. Off until the person turns it on; the text starts as
 * their calendar's title, or empty: never words of ours on a printed page. The scripts load after the page is up. Classic script.
 *   CalApp.watermarkUI = { load() -> Promise, build() -> element, set(on), spec() } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const t = (k, v) => g.SlopI18n.t(k, v);
  const FILES = ['ui/menubutton', 'watermark/spec', 'watermark/spec-layout', 'watermark/spec-convert', 'watermark/core', 'watermark/apply',
    'watermark/saved', 'watermark/panel-fields', 'watermark/panel-saved', 'watermark/panel'];
  let loading = null, panel = null, host = null;

  const tag = (name, attrs) => new Promise((res, rej) => {
    const n = Object.assign(document.createElement(name), attrs);
    n.onload = () => res();
    n.onerror = () => { n.remove(); rej(new Error('Could not load ' + (attrs.src || attrs.href))); };
    document.head.append(n);
  });
  function load() {
    if (!loading) {
      const have = (p) => document.querySelector(`script[src$="shared/${p}.js"]`);
      loading = FILES.reduce((chain, p) => chain.then(() => (have(p) ? null : tag('script', { src: `../shared/${p}.js` }))), tag('link', { rel: 'stylesheet', href: '../shared/watermark/panel.css' }))
        .then(() => {   // a spec kept from before or read from a file is made whole and in range
          if (app.watermark.spec) app.watermark.spec = g.SlopWatermarkSpec.normalize(app.watermark.spec);
        });
      loading.catch(() => { loading = null; });
    }
    return loading;
  }

  /** The person's spec, else one soft dark line (white, the engine's default, would not show on paper) carrying the
   * calendar's title when it has one. */
  function spec() {
    if (app.watermark.spec) return app.watermark.spec;
    const S = g.SlopWatermarkSpec, base = S.defaults();
    const look = { colour: '#555555', shadow: false, opacity: 0.45, size: 0.022, margin: 0.015, position: 'bc' };
    return S.updateLayer(base, base.layers[0].id, Object.assign(look, { text: app.design.title }));
  }
  function set(on) {
    return load().then(() => {
      app.setWatermark({ on: !!on, spec: spec() });
      if (panel) { panel.set(app.watermark.spec); panel.sync(); }
      return true;
    });
  }

  function mount() {
    if (!host) return;
    if (panel) panel.destroy();
    panel = g.SlopWatermarkPanel.mount(host, {
      value: spec(), saved: true, intake: 'calendar-maker.logo',
      onChange: (next) => app.setWatermark({ spec: next }),
      toggle: { get: () => app.watermark.on, set: (on) => set(on), label: 'calendar-maker.wm.on', note: (on) => t(on ? 'calendar-maker.wm.note_on' : 'calendar-maker.wm.note_off') },
    });
  }

  function build() {
    host = app.fields.el('div', { class: 'cm-wm-panel' });
    const mine = host;
    load().then(() => { if (mine === host) mount(); }, (e) => { mine.textContent = e.message; });
    return host;
  }

  app.watermarkUI = { load, build, set, spec, refresh: () => { if (panel) { panel.set(spec()); panel.sync(); } } };
})(window);
