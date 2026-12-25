/* Slop Unzip: the tabs over the list, one per open archive and one for the new ZIP, shown when there is more than one.
 * The strip is the shared one for open documents in a pane (SlopPaneTabs, shared/doctabs/pane-tabs.js: a × beside each
 * tab, a middle click closes, Left and Right move between tabs); the app adds Home and End, and Delete closes the tab
 * in hand. The tabs come from U.docs. Classic script; sets window.SlopUnzip.tabs: mount(el), render(). */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), D = U.docs, { t } = U.util;
  let host = null, strip = null;
  const labelOf = (d) => (d.kind === 'pack' ? t('unzip.pack.tab_n', { n: d.pack.items.length }) : d.title);
  const byId = (id) => D.all().find((d) => d.id === id);
  function render() {
    if (!host || !strip) return;
    const all = D.all();
    host.hidden = all.length < 2 && !(all[0] && all[0].kind === 'pack');
    strip.render();
    strip.el.setAttribute('aria-label', t('unzip.app.tabs_label'));
    const names = strip.el.querySelectorAll('.spt-name');
    all.forEach((d, i) => {   // the strip's names in U.docs order: the one shown takes the Tab key, the new ZIP is marked
      const n = names[i];
      if (!n) return;
      n.tabIndex = d === D.active() ? 0 : -1;
      n.dataset.doc = d.id;
      n.closest('.spt-tab').classList.toggle('is-pack', d.kind === 'pack');
    });
  }
  function mount(node) {
    host = node;
    strip = g.SlopPaneTabs.mount(host, {
      label: t('unzip.app.tabs_label'),
      items: () => D.all().map((d) => ({ id: d.id, title: labelOf(d), active: d === D.active() })),
      pick: (id) => D.activate(byId(id)),
      close: (id) => U.actions.closeTab(byId(id)),
    });
    strip.el.dataset.i18nAttr = 'aria-label:unzip.app.tabs_label';
    host.addEventListener('keydown', (e) => {
      const all = D.all(), at = e.target.closest && e.target.closest('.spt-name');
      if (!at || !all.length) return;
      const doc = byId(at.dataset.doc);
      if (e.key === 'Delete') { e.preventDefault(); if (doc) U.actions.closeTab(doc); return; }
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1;
      if (j < 0) return;
      e.preventDefault();
      D.activate(all[j]);
      const b = strip.el.querySelector('.spt-name[data-doc="' + all[j].id + '"]');
      if (b) b.focus();
    });
    D.on((what) => { if (what === 'tabs' || what === 'tree') render(); });
    render();
  }
  U.tabs = { mount, render };
})(window);
