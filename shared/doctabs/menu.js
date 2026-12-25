/* SlopDocTabs.menu: the menu of one document tab. A right-click on a tab, the Menu key or Shift+F10 on the focused tab, or
 * a long press on a touch screen opens it: Rename, Save to Slop Drive (when the app saves to Drive and the hub is on the
 * page), Close, Close other tabs, Close tabs to the right. Every close asks first for a tab with unsaved changes; a Cancel
 * stops the rest. tabs.js calls NS.menu(host, api) for every strip it mounts, so the menu needs no setup in an app.
 * Uses SlopUI.menu (shared/slopui.js); without it the browser's own menu stays. Classic script; load after tabs.js. */
(function () {
  'use strict';
  const NS = window.SlopDocTabs || (window.SlopDocTabs = {});
  if (NS.menu) return;
  function tr(key, en) { const I = globalThis.SlopI18n; return I && I.has && I.has(key) ? I.t(key) : en; }   // shared/i18n/ui/en.js, else the English
  const HOLD_MS = 550, SLOP_PX = 8;   // a long press: held this long without moving further than this

  /** The items for the tab of doc (SlopUI.menu rows). */
  function items(api, doc) {
    const list = api.tabs(), i = list.findIndex((t) => t.doc === doc);
    if (i < 0) return [];
    const others = list.filter((t) => t.doc !== doc).map((t) => t.doc), right = list.slice(i + 1).map((t) => t.doc);
    const drive = !!(api.adapter && api.adapter.drive && window.SlopHub);
    return [
      { label: tr('ui.tabs.m_rename', 'Rename'), key: 'F2', act: () => api.rename(doc) },
      drive ? { label: tr('ui.tabs.m_save', 'Save to Slop Drive'), act: () => { api.activate(doc); return api.saveToDrive(doc); } } : null,
      '-',
      { label: tr('menu.close', 'Close'), key: NS.keyOf ? NS.keyOf('W') : 'Alt+W', act: () => api.close(doc) },
      { label: tr('ui.tabs.m_close_others', 'Close other tabs'), disabled: !others.length, act: () => closeEach(api, others) },
      { label: tr('ui.tabs.m_close_right', 'Close tabs to the right'), disabled: !right.length, act: () => closeEach(api, right) },
    ];
  }
  /** Closes the docs one after the other; a tab whose close is cancelled stops the rest. Resolves with how many closed. */
  async function closeEach(api, docs) {
    let n = 0;
    for (const doc of docs) { if (!(await api.close(doc))) break; n++; }
    return n;
  }

  /** Binds the menu to a strip's host. Returns the unbind function. */
  function bind(host, api) {
    const win = host.ownerDocument.defaultView;
    const tabAt = (el) => { const n = el && el.closest ? el.closest('.sl-doctab') : null; return n && host.contains(n) ? n : null; };
    const docOf = (n) => { const row = api.tabs().find((t) => t.id === n.getAttribute('data-id')); return row ? row.doc : null; };
    function open(n, x, y) {
      const doc = n && docOf(n), UI = win.SlopUI;
      if (!doc || !UI || !UI.menu) return false;
      UI.menu(items(api, doc).filter(Boolean), x, y);
      return true;
    }
    let hold = null, held = false;   // the long press under way, and whether one just opened the menu
    const stopHold = () => { if (hold) { clearTimeout(hold.timer); hold = null; } };
    const onContext = (e) => { const n = tabAt(e.target); if (n && (held || open(n, e.clientX, e.clientY))) e.preventDefault(); held = false; };
    const onKey = (e) => {
      if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
      const n = tabAt(e.target);
      if (!n) return;
      const r = n.getBoundingClientRect();
      if (open(n, r.left + Math.min(24, r.width / 2), r.bottom)) { e.preventDefault(); e.stopPropagation(); }
    };
    const onDown = (e) => {
      stopHold(); held = false;
      const n = e.pointerType === 'touch' ? tabAt(e.target) : null;
      if (!n || e.target.closest('.sl-doctab-x, .sl-doctab-edit')) return;
      hold = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { hold = null; held = open(n, e.clientX, e.clientY); }, HOLD_MS) };
    };
    const onMove = (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > SLOP_PX) stopHold(); };
    const onClick = (e) => { if (held) { e.preventDefault(); e.stopPropagation(); held = false; } };   // the lift after a long press is not a tap
    host.addEventListener('contextmenu', onContext);
    host.addEventListener('keydown', onKey);
    host.addEventListener('pointerdown', onDown);
    host.addEventListener('pointermove', onMove);
    ['pointerup', 'pointercancel', 'dragstart'].forEach((k) => host.addEventListener(k, stopHold));
    host.addEventListener('click', onClick, true);
    return () => {
      stopHold();
      host.removeEventListener('contextmenu', onContext); host.removeEventListener('keydown', onKey);
      host.removeEventListener('pointerdown', onDown); host.removeEventListener('pointermove', onMove);
      ['pointerup', 'pointercancel', 'dragstart'].forEach((k) => host.removeEventListener(k, stopHold));
      host.removeEventListener('click', onClick, true);
    };
  }

  NS.menu = bind;
  NS.menuItems = items;   // for tests and an app's own menus
  NS.closeEach = closeEach;
})();
