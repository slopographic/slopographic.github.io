/* Undo and redo. A step that names its scope (history-scope.js: the cells, rows, columns or charts of the active sheet it
   touches) keeps that part before and after, so typing in a cell of a 20,000-row sheet costs a few bytes, not two
   copies of the workbook. A step without a scope (add, rename or delete a sheet, insert or delete lines, pivots, freeze,
   the assistant's checkpoint) keeps a snapshot: the native JSON of the whole workbook, the active sheet and selection.
   transact(fn, scope) records one step if fn changed anything. History is capped by steps and by size. */
import { S, changed } from './state.js';
import { toNative, fromNative } from '../io/native.js';
import { capture, apply, size } from './history-scope.js';

const LIMIT = 500, MAX_BYTES = 48 * 1024 * 1024;   // whichever comes first drops the oldest steps
const json = () => JSON.stringify(toNative(S.wb));
/** The open workbook's steps: S.hist belongs to its tab (ui/tabs.js). */
const undoList = () => S.hist.undo, redoList = () => S.hist.redo;

/** The state before fn: a snapshot of everything, or of the scope on the active sheet. */
function begin(scope) {
  if (!scope) return { full: true, json: json(), si: S.si, sel: { ...S.sel } };
  const state = capture(S.wb, S.wb.sheets[S.si], scope);
  return { full: false, scope, si: S.si, sel: { ...S.sel }, before: state, beforeText: JSON.stringify(state) };
}
/** The step for the change since begin(), or null when nothing changed. */
function finish(b) {
  if (b.full) {
    const now = json();
    return now === b.json ? null : { full: true, json: b.json, si: b.si, sel: b.sel, bytes: b.json.length };
  }
  const sh = S.wb.sheets[b.si];
  if (!sh) return null;
  const after = capture(S.wb, sh, b.scope), afterText = JSON.stringify(after);
  if (afterText === b.beforeText) return null;
  return { full: false, scope: b.scope, si: b.si, sel: b.sel, selAfter: { ...S.sel }, before: b.before, after, bytes: b.beforeText.length + afterText.length };
}
function record(step) {
  if (!step) return;
  const list = undoList();
  list.push(step);
  S.hist.bytes = (S.hist.bytes || 0) + step.bytes;
  while (list.length > 1 && (list.length > LIMIT || S.hist.bytes > MAX_BYTES)) S.hist.bytes -= list.shift().bytes;
  redoList().length = 0;
  changed();
}

/** Run fn as one undoable step. scope: what fn changes on the active sheet (see history-scope.js), or none for anything
 *  else. Returns fn's result. */
export function transact(fn, scope = null) {
  const b = begin(scope);
  try { return fn(); } finally { record(finish(b)); }
}
/** Start of a step that is finished later with commitStep(before) (drags). */
export const beginStep = (scope = null) => begin(scope);
export function commitStep(before) { record(finish(before)); }

/** Moves one step from one list to the other, putting the workbook in the state the step leads to. */
function travel(from, to, back) {
  const s = from.pop();
  S.hist.bytes = Math.max(0, (S.hist.bytes || 0) - (back ? s.bytes : 0));
  if (s.full) {
    const now = { full: true, json: json(), si: S.si, sel: { ...S.sel } };
    now.bytes = now.json.length;
    S.wb = fromNative(JSON.parse(s.json));
    S.si = Math.min(s.si, S.wb.sheets.length - 1);
    S.sel = { ...s.sel };
    to.push(now);
  } else {
    S.si = Math.min(s.si, S.wb.sheets.length - 1);
    apply(S.wb, S.wb.sheets[S.si], s.scope, back ? s.before : s.after);
    S.sel = { ...(back ? s.sel : s.selAfter) };
    to.push(s);
  }
  if (!back) S.hist.bytes = (S.hist.bytes || 0) + to[to.length - 1].bytes;
  S.edit = null;
  changed();
}
export function undo() { if (!undoList().length) return false; travel(undoList(), redoList(), true); return true; }
export function redo() { if (!redoList().length) return false; travel(redoList(), undoList(), false); return true; }
export const canUndo = () => undoList().length > 0;
export const canRedo = () => redoList().length > 0;
/** Forget all steps of the open workbook. */
export function resetHistory() { S.hist.undo = []; S.hist.redo = []; S.hist.bytes = 0; }
/** Scopes for the common edits: one cell, a rectangle (with its whole rows and columns when it spans them), lines. */
export const cellScope = (r, c) => ({ cells: [{ r1: r, c1: c, r2: r, c2: c }] });
export const rectScope = (g, lines = false) => ({ cells: [g], ...(lines ? { rows: [g.r1, g.r2], cols: [g.c1, g.c2] } : {}) });
