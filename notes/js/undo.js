/* Slop Notes: undo for moves and the Trash. Each step says what it did in a toast with Undo (SlopUndo, shared/ui/undo.js),
 * and Ctrl+Z (⌘Z) outside the note's text runs the newest step. Editing a note keeps the text field's own undo. */
import { t } from './dom.js';

const U = () => window.SlopUndo;
let history = null;
const toast = (m) => { if (window.SlopUI) SlopUI.toast(m); };

/** Reverses the newest step and says so. */
export async function undo() {
  if (!history) return;
  const r = await history.undo();
  toast(r.ok ? t('notes.undo.done', { what: r.label }) : r.message);
}
/** Records a step: label says what was done, back() reverses it (it may be async). */
export function step(label, back) {
  if (!U()) { toast(label); return; }
  if (!history) history = U().create({ limit: 30 });
  history.push(label, async () => { await back(); return { ok: true }; });
  U().toast(label, undo);
}
/** Ctrl+Z / ⌘Z for the steps, once at boot. */
export function wireUndo() {
  if (!U()) return;
  if (!history) history = U().create({ limit: 30 });
  U().keys(history, undo);
}
