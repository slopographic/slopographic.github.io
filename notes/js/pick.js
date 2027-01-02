/* Slop Notes: the note list's keys, picking and dragging. One row is the Tab stop (the open note, or the last one moved
 * to); ArrowUp, ArrowDown, Home and End move between rows and Enter opens one. Shift-click (or Shift+arrow) picks a
 * range, Ctrl-click (⌘-click) adds or drops one, Escape lets go. Picked notes are dragged together onto a notebook or a
 * folder in the sidebar (or onto "Whole notebook" for the top of it), and their right-click menu acts on all of them
 * (menus.js, bulk.js). */
import { S, byId, visibleNotes } from './state.js';
import { moveNotes } from './bulk.js';
import { $ } from './dom.js';

export const picked = new Set();
const MIME = 'application/x-slop-notes';
let anchor = null, focusId = null;

const rows = () => [...$('nt-notes').querySelectorAll('.nt-note')];
const ids = () => visibleNotes().map((n) => n.id);

/** The notes an action on note id works on: every picked note when id is one of them, else that note alone. */
export function targets(id) {
  if (picked.size > 1 && picked.has(id)) return S.notes.filter((n) => picked.has(n.id));
  const n = byId(S.notes, id);
  return n ? [n] : [];
}

/** The row's tab stop, picked mark and drag, while list.js draws it. */
export function decorate(btn, id) {
  const stop = focusId && ids().includes(focusId) ? focusId : S.noteId || ids()[0];
  btn.tabIndex = id === stop ? 0 : -1;
  btn.draggable = true;
  btn.classList.toggle('picked', picked.has(id));
  return btn;
}
function repaint() { rows().forEach((r) => decorate(r, r.dataset.id)); }

function range(to) {
  const list = ids(), a = list.indexOf(anchor), b = list.indexOf(to);
  if (a < 0 || b < 0) return false;
  picked.clear();
  list.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((id) => picked.add(id));
  return true;
}
/** A click on a note row. Shift and Ctrl/⌘ pick and return true (the note is not opened); a plain click lets go. */
export function onRowClick(e, id) {
  focusId = id;
  if (e.shiftKey && anchor && range(id)) { repaint(); return true; }
  if (e.ctrlKey || e.metaKey) {
    if (!picked.size && S.noteId && S.noteId !== id) picked.add(S.noteId);
    if (picked.has(id)) picked.delete(id); else picked.add(id);
    anchor = id;
    repaint();
    return true;
  }
  picked.clear();
  anchor = id;
  return false;
}

function onKey(e) {
  const row = e.target.closest && e.target.closest('.nt-note');
  if (!row) return;
  if (e.key === 'Escape' && picked.size) { picked.clear(); repaint(); e.preventDefault(); return; }
  const list = rows(), i = list.indexOf(row);
  const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
  if (to == null || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const next = list[Math.max(0, Math.min(list.length - 1, to))];
  if (!next) return;
  focusId = next.dataset.id;
  if (e.shiftKey) { if (!anchor) anchor = row.dataset.id; range(focusId); } else anchor = focusId;
  repaint();
  next.focus();
}

/** The sidebar row a note can be dropped on: { notebook, folder } it moves to, or null. */
function dropTo(el) {
  const row = el && el.closest ? el.closest('[data-kind="notebook"], [data-kind="folder"], [data-drop="top"]') : null;
  if (!row) return null;
  if (row.dataset.drop === 'top') return { row, to: { notebook: S.notebookId, folder: null } };
  if (row.dataset.kind === 'notebook') return { row, to: { notebook: row.dataset.id, folder: null } };
  const f = byId(S.folders, row.dataset.id);
  return f ? { row, to: { notebook: f.notebook, folder: f.id } } : null;
}
const ours = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes(MIME);
const unmark = () => document.querySelectorAll('.nt-drop').forEach((x) => x.classList.remove('nt-drop'));

/** Wires the list's keys and drag, and the sidebar's drop targets, once at boot. */
export function wirePick() {
  const list = $('nt-notes'), side = $('nt-side');
  list.addEventListener('keydown', onKey);
  list.addEventListener('dragstart', (e) => {
    const row = e.target.closest && e.target.closest('.nt-note');
    if (!row) return;
    e.dataTransfer.setData(MIME, JSON.stringify(targets(row.dataset.id).map((n) => n.id)));
    e.dataTransfer.effectAllowed = 'move';
  });
  side.addEventListener('dragover', (e) => {
    const d = ours(e) && dropTo(e.target);
    if (!d) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    unmark(); d.row.classList.add('nt-drop');
  });
  side.addEventListener('dragleave', (e) => { if (!side.contains(e.relatedTarget)) unmark(); });
  side.addEventListener('drop', (e) => { // intake-ok: notes dragged from the list onto a notebook or folder (no files)
    const d = ours(e) && dropTo(e.target);
    unmark();
    if (!d || !d.to.notebook) return;
    e.preventDefault();
    let moved = [];
    try { moved = JSON.parse(e.dataTransfer.getData(MIME)); } catch (err) { return; }
    moveNotes(S.notes.filter((n) => moved.includes(n.id)), d.to);
    picked.clear();
  });
  list.addEventListener('dragend', unmark);
}
