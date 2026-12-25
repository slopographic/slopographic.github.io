/* SlopSwitcher: the Spotlight-style app switcher. Ctrl+Space (Cmd+Space on Mac) opens it, the header
 * button opens it too. Lists the Recent apps, the open app tabs and every registry app; typing filters
 * by name. Enter opens, arrow keys move, Escape closes. Built on the SlopShell core (shell/shell.js). */
(function () {
  'use strict';
  if (window.SlopSwitcher) return;
  const S = window.SlopShell;
  let back = null, input = null, listEl = null, items = [], active = 0, returnTo = null, isOpen = false;
  const esc = (s) => window.SlopShell.esc(s);   // the shell's one HTML escape (shell.js)
  const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  /** The text for a key in the chosen language (SlopI18n), else the English given. {name} vars are filled. */
  const tr = (key, en, vars) => {
    const I = window.SlopI18n;
    const s = I ? I.t(key, vars) : '';
    if (s && s !== key) return s;
    return vars ? en.replace(/\{(\w+)\}/g, (m, n) => (n in vars ? String(vars[n]) : m)) : en;
  };

  /* The words an app is found by, the ones the homepage finder searches (home/browse.js): its names and taglines (the
   * chosen language's and the English), its title, the long description and keywords (shared/finder/app-search.js) and
   * its features. Matched case and accent blind, every word somewhere (SlopFinderModel). Both files load on first open. */
  const own = (fn, a) => (window[fn] ? window[fn](a) : '');
  const SPEC = { fields: [{ key: 'all', get: (a) => {
    const d = (window.SLOP_APP_SEARCH || {})[a.id] || {};
    return [a.name, a.id, a.plain, a.title, a.tagline, own('slopAppName', a), own('slopAppTitle', a), own('slopAppTagline', a), d.desc, ...(d.keywords || []), ...(a.features || [])].filter(Boolean);
  } }] };
  let searchData = null;
  function loadSearch() {
    if (!searchData) {
      searchData = Promise.all([window.SlopFinderModel || S.load('shared/finder/model.js'), window.SLOP_APP_SEARCH || S.load('shared/finder/app-search.js')])
        .then(() => { if (isOpen && input.value.trim()) render(); });
    }
    return searchData;
  }
  const matches = (a, q) => {
    const M = window.SlopFinderModel;
    return M ? M.matchesSearch(a, q, SPEC) : SPEC.fields[0].get(a).join(' ').toLowerCase().includes(q.trim().toLowerCase());   // before model.js is in
  };

  /** Sections for the current query. Each item: { kind: 'app', app } or { kind: 'tab', tab }. */
  function sections(q) {
    const all = S.apps();
    const query = q.trim().toLowerCase();
    if (query) {
      // a name that starts with the query leads, then a name that has it, then a match on what the app does
      const rank = (a) => { const n = [a.name, own('slopAppName', a)].map((x) => x.toLowerCase()); return n.some((x) => x.startsWith(query)) ? 0 : n.some((x) => x.includes(query)) ? 1 : 2; };
      const hits = all.filter((a) => matches(a, query)).sort((a, b) => rank(a) - rank(b));
      return [{ title: hits.length ? tr('nav.apps', 'Apps') : '', items: hits.map((app) => ({ kind: 'app', app })) }];
    }
    const cur = S.currentApp && S.currentApp.id;
    const recent = S.recent().filter((id) => id !== cur).map((id) => all.find((a) => a.id === id)).filter(Boolean).slice(0, 5);
    const tabs = window.SlopOpenTabs ? window.SlopOpenTabs.list() : [];
    return [
      { title: tr('switcher.recent', 'Recent'), items: recent.map((app) => ({ kind: 'app', app })) },
      { title: tr('switcher.open_tabs', 'Open tabs'), items: tabs.map((tab) => ({ kind: 'tab', tab })) },
      { title: tr('switcher.all_apps', 'All apps'), items: all.map((app) => ({ kind: 'app', app })) },
    ].filter((s) => s.items.length);
  }
  function label(it) {
    if (it.kind === 'tab') return { name: it.tab.name || tr('switcher.tab_name', 'Open tab'), sub: tr('switcher.tab_sub', 'Open in another window'), letter: (it.tab.name || '?')[0], key: 'tab:' + it.tab.tab };
    const name = window.slopAppName ? window.slopAppName(it.app) : it.app.name;   // the profile's name, in the chosen language
    const sub = window.slopAppTagline ? window.slopAppTagline(it.app) : it.app.tagline;
    return { name, sub: sub || '', letter: name[0], key: 'app:' + it.app.id, status: it.app.status };
  }

  /** The registry status as the tag shows it, short: "Beta", "Preview" (strings.js, the plain tone's word for building). */
  const STATUS_KEYS = { beta: 'status.beta', building: 'plain.status.building' };
  const statusWord = (st) => tr(STATUS_KEYS[st] || 'status.' + st, st);

  function render() {
    const q = input.value;
    const secs = sections(q);
    items = [];
    listEl.textContent = '';
    for (const s of secs) {
      if (s.title) { const h = document.createElement('div'); h.className = 'sh-sec'; h.textContent = s.title; h.setAttribute('role', 'presentation'); listEl.append(h); }
      for (const it of s.items) {
        const i = items.length, L = label(it);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sh-opt';
        b.id = 'sh-opt-' + i;
        b.setAttribute('role', 'option');
        b.dataset.i = String(i);
        b.innerHTML = `<span class="sh-badge" style="--h:${hue(L.name)}">${esc(L.letter.toUpperCase())}</span><span class="sh-opt-text"><span class="sh-opt-name">${esc(L.name)}</span>${L.sub ? `<span class="sh-opt-sub">${esc(L.sub)}</span>` : ''}</span>${L.status && L.status !== 'live' ? `<span class="sh-tag" data-stage="${esc(L.status)}">${esc(statusWord(L.status))}</span>` : ''}`;
        b.addEventListener('click', () => activate(i));
        b.addEventListener('pointermove', () => setActive(i, false));
        listEl.append(b);
        items.push(it);
      }
    }
    if (!items.length) { const p = document.createElement('p'); p.className = 'sh-empty'; p.textContent = tr('switcher.no_match', 'No app matches “{query}”.', { query: q.trim() }); listEl.append(p); }
    active = 0;
    setActive(0, false);
  }
  function setActive(i, scroll = true) {
    if (!items.length) return;
    active = (i + items.length) % items.length;
    listEl.querySelectorAll('.sh-opt').forEach((o) => { const on = Number(o.dataset.i) === active; o.setAttribute('aria-selected', String(on)); o.classList.toggle('sh-on', on); });
    input.setAttribute('aria-activedescendant', 'sh-opt-' + active);
    if (scroll) { const cur = document.getElementById('sh-opt-' + active); if (cur) cur.scrollIntoView({ block: 'nearest' }); }
  }
  function activate(i) {
    const it = items[i];
    if (!it) return;
    close();
    if (it.kind === 'tab') focusTab(it.tab);
    else S.navigate(S.appUrl(it.app));
  }
  /** Brings the other tab forward; where the browser refuses (most do), a toast says so and offers to open it here. */
  function focusTab(tab) {
    if (!window.SlopOpenTabs) return;
    window.SlopOpenTabs.focus(tab.tab).then((ok) => {
      if (ok || !window.SlopUI) return;
      window.SlopUI.toast(tr('switcher.tab_refused', 'The browser kept this tab in front. {name} is open in another tab.', { name: tab.name || tr('switcher.tab_name', 'Open tab') }), 2400,
        tab.url ? { label: tr('switcher.open_here', 'Open here'), run: () => S.navigate(tab.url) } : null);
    });
  }

  function build() {
    back = document.createElement('div');
    back.className = 'sh-back';
    back.hidden = true;
    back.innerHTML = `<div class="sh-sw" role="dialog" aria-modal="true" aria-label="Switch app" data-i18n-attr="aria-label:shell.switch_app">
      <div class="sh-sw-head"><label class="sh-sr" for="sh-q" data-i18n="switcher.search">Search apps</label>
        <input id="sh-q" class="sh-q" type="search" placeholder="Search apps" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="sh-list" aria-autocomplete="list" data-i18n-attr="placeholder:switcher.search">
        <button type="button" class="sh-close" aria-label="Close" data-i18n-attr="aria-label:menu.close"><kbd class="sh-kbd slop-esc-hint" aria-hidden="true" data-i18n="switcher.esc">Esc</kbd><span class="sh-x" aria-hidden="true">×</span></button></div>
      <div class="sh-list" id="sh-list" role="listbox" aria-label="Apps" data-i18n-attr="aria-label:nav.apps"></div>
      <div class="sh-sw-foot"><span class="sh-hint" data-i18n="switcher.hint">Enter to open · ↑ ↓ to move</span><button type="button" class="sh-all" data-i18n="switcher.all_apps">All apps</button></div>
    </div>`;
    document.body.append(back);
    if (window.SlopI18n) window.SlopI18n.apply(); // the static labels, in the chosen language
    input = back.querySelector('#sh-q');
    listEl = back.querySelector('#sh-list');
    input.addEventListener('input', render);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); activate(active); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    // Tab goes round the dialog's three stops (the search, the ×, All apps) and never leaves it
    back.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const stops = [input, back.querySelector('.sh-close'), back.querySelector('.sh-all')], i = stops.indexOf(document.activeElement);
      e.preventDefault();
      stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
    });
    back.querySelector('.sh-all').addEventListener('click', () => { close(); S.drawer.open(); });
    back.querySelector('.sh-close').addEventListener('click', close);   // the × (Esc is the keyboard's way, its hint beside it)
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  }

  function open() {
    if (!back) build();
    if (isOpen) return;
    returnTo = document.activeElement;
    isOpen = true;
    back.hidden = false;
    input.value = '';
    render();
    loadSearch();
    requestAnimationFrame(() => input.focus({ preventScroll: true }));
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    back.hidden = true;
    if (returnTo && returnTo.focus && document.contains(returnTo)) try { returnTo.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function toggle() { isOpen ? close() : open(); }

  /* Ctrl+Space and Cmd+Space. Skipped when a page already used the key (defaultPrevented). */
  document.addEventListener('keydown', (e) => {
    if (isOpen && e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(); return; }
    if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (e.code !== 'Space' && e.key !== ' ') return;
    e.preventDefault();
    toggle();
  });

  window.SlopSwitcher = { open, close, toggle, isOpen: () => isOpen, items: () => items.slice(), searchReady: loadSearch };
})();
