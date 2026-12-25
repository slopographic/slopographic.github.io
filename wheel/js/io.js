/* Slop Wheel: lists in and out. In, one way only (shared/intake, spec 'wheel'): a .txt (one entry a line), a .csv or
 * .tsv (the first column, a second column of numbers as the weights) or a .json list (["Anna", …], or [{ name, weight }])
 * becomes the list, from the header's Open…, a drop anywhere on the page, Slop Drive or another app's Open in…; the list
 * it replaces comes back with Undo. Out: Download list (.txt, the text as typed, weights included), Save to Slop Drive,
 * the history as CSV (js/history.js), Copy result, and Copy link: the address with the list and the title in it
 * (shared/urlstate, ?list=…&title=…), so whoever opens the link gets the same wheel. The list goes into the address only
 * when the person shares it (a link is public: the toast says so), and leaves it again at the next change.
 *   WH.io.register(), take(file), readList(file), downloadList(), saveToDrive(), copyLink(), copyResult(tool),
 *   fromLink() → true when the address carried a list (read once at boot), link() → the share address, MAX_LINK */
(function (g) {
  'use strict';
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => g.WH.state, E = () => g.SlopWheel.entries, U = () => g.SlopUrlState;
  const MAX_LINK = 6000;   // characters of list in a link: longer ones break in some chat apps and mail programs
  const extOf = (name) => (/\.[^.]+$/.exec(String(name || '').toLowerCase()) || [''])[0];
  let shared = null;   // the list and title as they went into the address, while they still are the list and title
  const tidy = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n');
  const keyOf = (s) => tidy(s.text) + '\n#' + (s.title || '');
  const base = (name) => String(name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 80);

  async function readList(file) {
    const ext = extOf(file.name), text = await file.text();
    if (ext === '.json' || /json/.test(file.type || '')) {
      let v;
      try { v = JSON.parse(text); } catch (e) { throw new Error(t('wheel.io.bad_json', { name: file.name })); }
      const arr = Array.isArray(v) ? v : v && Array.isArray(v.entries) ? v.entries : null;
      if (!arr) throw new Error(t('wheel.io.bad_json', { name: file.name }));
      return { text: E().fromRows(arr.map((x) => (x && typeof x === 'object' ? [x.name != null ? x.name : x.label, x.weight] : [x]))), title: (v && v.title) || base(file.name) };
    }
    if (ext === '.csv' || ext === '.tsv' || /csv|tab-separated/.test(file.type || '')) return { text: E().fromCsv(text), title: base(file.name) };
    return { text: text.replace(/^﻿/, ''), title: base(file.name) };
  }
  async function take(file) {
    const r = await readList(file);
    if (!E().parse(r.text).entries.length) throw new Error(t('wheel.io.no_entries', { name: file.name }));
    S().edit(t('wheel.io.opened', { name: file.name }), { text: r.text, title: r.title }, { toast: !!S().get().text.trim() });
    if (S().get().tool !== 'wheel' && S().get().tool !== 'teams') g.WH.main.go('wheel');
    return `${file.name} (${E().parse(r.text).entries.length})`;
  }
  function register() {
    g.SlopIntake.register({
      id: 'wheel',
      accept: { types: ['text/plain', 'text/csv', 'text/tab-separated-values', 'application/json'], exts: ['.txt', '.csv', '.tsv', '.json', '.md', '.list'], noun: 'wheel.io.noun', maxBytes: 2e6 },
      driveAccept: ['text/plain', 'text/csv', 'text/tab-separated-values', 'application/json'],
      paste: false,
      process: take,
    });
  }
  const fileName = () => (S().get().title.replace(/[\\/:*?"<>|]+/g, '').trim() || 'wheel') + '.txt';
  function listBlob() {
    const s = S().get();
    if (!S().parsed().entries.length && !S().parsed().off.length) throw new Error(t('wheel.io.empty'));
    return new Blob([s.text.replace(/\s+$/, '') + '\n'], { type: 'text/plain' });
  }
  function downloadList() {
    try { const name = fileName(); g.SlopUI.download(listBlob(), name); return name; } catch (e) { g.SlopUI.toast(e.message); return null; }
  }
  async function saveToDrive() {
    const name = fileName(), id = await g.SlopHub.put(listBlob(), { name, from: 'wheel' });
    g.SlopUI.toast(t('wheel.io.saved', { name }));
    return { id, name };
  }
  /** The share address: this page with the list and the title (nothing else of the person's). */
  function link() {
    if (g.WH.parts) g.WH.parts.flush();
    const s = S().get(), text = tidy(s.text);
    if (!text) throw new Error(t('wheel.io.empty'));
    if (text.length > MAX_LINK) throw new Error(t('wheel.io.too_long', { max: g.SlopI18n ? g.SlopI18n.num(MAX_LINK) : MAX_LINK }));
    U().set({ list: text, title: s.title || null, tool: s.tool === 'wheel' ? null : s.tool });
    shared = keyOf(s);
    return U().link();
  }
  async function copyLink() {
    let url;
    try { url = link(); } catch (e) { g.SlopUI.toast(e.message); return null; }
    try { await navigator.clipboard.writeText(url); g.SlopUI.toast(t('wheel.io.link_copied'), 6000); } catch (e) { g.SlopUI.prompt(t('wheel.io.link_title'), t('wheel.io.link_label'), url); }
    return url;
  }
  /** The list leaves the address once it changes (the address never holds a list that was not shared as it is). */
  function follow(s) {
    if (shared == null) return;
    if (keyOf(s) !== shared) { shared = null; U().set({ list: null, title: null }); }
  }
  /** A link's list (read once at boot): it replaces this browser's list, which Undo brings back. */
  function fromLink() {
    if (!U()) return false;
    const list = U().get('list', ''), title = U().get('title', '');
    if (!list) return false;
    const text = String(list).slice(0, 100000);
    if (text !== S().get().text) S().edit(t('wheel.io.from_link', { n: E().parse(text).entries.length }), { text, title }, { toast: !!S().get().text.trim() });
    shared = keyOf(S().get());
    return true;
  }
  async function copyResult(tool) {
    const text = g.WH.tools.last(tool);
    if (!text) return null;
    try { await navigator.clipboard.writeText(text); g.SlopUI.toast(t('wheel.io.result_copied')); } catch (e) { g.SlopUI.toast(t('wheel.app.copy_failed')); }
    return text;
  }
  g.WH = g.WH || {};
  g.WH.io = { register, take, readList, downloadList, saveToDrive, link, copyLink, copyResult, fromLink, follow, MAX_LINK };
})(window);
