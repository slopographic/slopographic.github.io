/* Slop Notes: actions on one note or several picked notes (pick.js): move to a folder or a notebook, pin, export as a
 * zip, and move to the Drive Trash. Moves and the Trash can be undone (undo.js). */
import * as store from './store.js';
import { S } from './state.js';
import * as A from './actions.js';
import { notebookZip } from './export.js';
import { dropNotes } from './tabs.js';
import { step } from './undo.js';
import { t } from './dom.js';

const toast = (m) => { if (window.SlopUI) SlopUI.toast(m); };
/** "Moved 3 notes", or "Moved 1 note" (the key's #one form). */
const what = (key, notes) => t(key, { n: notes.length });

/** Moves notes to `to`: { notebook, folder } (folder null is the top of the notebook). Undo puts each one back. */
export function moveNotes(notes, to) {
  const was = notes.map((n) => ({ n, notebook: n.notebook, folder: n.folder }));
  const put = (n, notebook, folder) => { n.notebook = notebook; n.folder = folder || null; store.touch(n); };
  const moving = notes.filter((n) => n.notebook !== to.notebook || (n.folder || null) !== (to.folder || null));
  if (!moving.length) return 0;
  moving.forEach((n) => put(n, to.notebook, to.folder));
  A.refresh();
  step(what('notes.undo.moved', moving), () => { was.forEach((w) => put(w.n, w.notebook, w.folder)); A.refresh(); });
  return moving.length;
}

/** Pins every note, or unpins them all when they are all pinned. */
export function pinNotes(notes) {
  const on = !notes.every((n) => n.pinned);
  notes.forEach((n) => { n.pinned = on; store.touch(n); });
  A.refresh();
}

/** Moves notes to the Drive Trash after one confirmation. Undo takes them out of the Trash again. */
export async function trashNotes(notes) {
  if (!notes.length) return false;
  if (notes.length === 1) return A.remove(notes[0]);
  const ok = await SlopUI.confirm(t('notes.dlg.trash_q'), t('notes.dlg.trash_notes', { n: notes.length }), t('notes.dlg.trash_ok'), { danger: true });
  if (!ok) return false;
  const ids = notes.map((n) => n.id);
  store.forget(ids);
  try { await store.trash(ids); } catch (e) { toast(t('notes.toast.trash_failed', { error: e.message })); return false; }
  const gone = new Set(ids);
  S.notes = S.notes.filter((n) => !gone.has(n.id));
  dropNotes(ids);
  A.refresh();
  step(what('notes.undo.trashed', notes), () => A.restore(ids, { notes }));
  return true;
}

/** Exports notes as one zip of Markdown files (in their folders). */
export async function exportNotes(notes) {
  const blob = await notebookZip(notes, S.folders, 'md');
  const name = t('notes.bulk.zip_name', { n: notes.length }) + '.zip';
  SlopUI.download(blob, name);
  toast(t('notes.toast.exported_n', { n: notes.length, name }));
}
