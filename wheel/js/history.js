/* Slop Wheel: the history of results, newest first, kept in this browser (localStorage 'slop-wheel.history', at most MAX;
 * a private window keeps it for the visit). Each result: { at (ms), tool, text (what it said, in the language of the
 * moment), title? }. The view's History card lists them with the time; Copy puts them on the clipboard as lines, Download
 * as a CSV file; Clear can be undone. WH.history.add(tool, text), list(), clear(), csv(), lines(), paint(), wire(). */
(function (g) {
  'use strict';
  const KEY = 'slop-wheel.history', MAX = 100;
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let items = [];
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(v)) items = v.filter((x) => x && typeof x.text === 'string').slice(0, MAX); } catch (e) { /* none kept */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* not kept */ } };

  function add(tool, text, title) {
    items.unshift(Object.assign({ at: Date.now(), tool, text: String(text) }, title ? { title } : {}));
    if (items.length > MAX) items.length = MAX;
    save(); paint();
  }
  const list = () => items.slice();
  /** Clears it; Undo (the toast, Ctrl+Z) puts every result back. */
  function clear() {
    if (!items.length) return;
    const before = items.slice();
    items = []; save(); paint();
    const undo = () => { items = before; save(); paint(); return { ok: true }; };
    const what = t('wheel.hist.cleared', { n: before.length });
    if (g.WH.undo) g.WH.undo.push(what, undo);
    if (g.SlopUndo) g.SlopUndo.toast(what, () => g.WH.undoLast());
  }
  const toolName = (tool) => t('wheel.tab.' + tool);
  const when = (ms) => (g.SlopI18n && g.SlopI18n.date ? g.SlopI18n.date(new Date(ms), { dateStyle: 'short', timeStyle: 'short' }) : new Date(ms).toLocaleString());
  const q = (s) => (/[",\n\r;]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s));
  /** The results as a CSV file: time (ISO), tool, title, result. */
  const csv = () => ['time,tool,title,result', ...items.map((x) => [new Date(x.at).toISOString(), x.tool, x.title || '', x.text].map(q).join(','))].join('\r\n') + '\r\n';
  const lines = () => items.map((x) => `${when(x.at)}  ${toolName(x.tool)}${x.title ? ' (' + x.title + ')' : ''}: ${x.text}`).join('\n');

  function paint() {
    const ol = $('wh-hist');
    if (!ol) return;
    ol.replaceChildren(...items.map((x) => {
      const li = el('li', 'wh-hist-row');
      const time = el('time', 'wh-hist-at', when(x.at));
      time.dateTime = new Date(x.at).toISOString();
      const text = el('span', 'wh-hist-text');
      if (x.title) text.append(el('span', 'wh-hist-title', x.title), ' ');
      text.append(x.text);
      li.append(time, el('span', 'wh-hist-tool', toolName(x.tool)), text);
      return li;
    }));
    $('wh-hist-empty').hidden = items.length > 0;
    $('wh-hist-copy').disabled = $('wh-hist-dl').disabled = $('wh-hist-clear').disabled = !items.length;
  }
  async function copy() {
    if (!items.length) return;
    try { await navigator.clipboard.writeText(lines()); g.SlopUI.toast(t('wheel.hist.copied', { n: items.length })); } catch (e) { g.SlopUI.toast(t('wheel.app.copy_failed')); }
  }
  function download() {
    if (!items.length) return null;
    const name = 'wheel-history.csv';
    g.SlopUI.download(new Blob([csv()], { type: 'text/csv' }), name);
    return name;
  }
  function wire() {
    $('wh-hist-copy').addEventListener('click', copy);
    $('wh-hist-dl').addEventListener('click', download);
    $('wh-hist-clear').addEventListener('click', clear);
    paint();
  }
  g.WH = g.WH || {};
  g.WH.history = { add, list, clear, csv, lines, paint, wire, copy, download, MAX, KEY };
})(window);
