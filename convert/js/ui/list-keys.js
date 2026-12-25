/* The file list's right-click menu and keys, as in Gallery and Slop Drive. A right-click on a card (or the Menu key,
 * Shift+F10 on a focused one: shared/ctxmenu.js, SlopCtx) offers Convert to…, Convert, Options, Remove and Select all;
 * on a selected card they act on the whole selection. The keys are SlopCmd commands (shared/commands), so Ctrl+K lists
 * them with their keys: Delete removes the selected files, Ctrl+A (Cmd+A) selects every file while focus is in the list,
 * Ctrl+Enter (Cmd+Enter) converts. Only the page's own tool takes the keys (a Convert dialog in another app does not).
 *   installListKeys(tool)   -> unbind() */
import '../../../shared/ctxmenu.js';   // window.SlopCtx
import { tr, onLang } from '../core/i18n.js';

/** The menu for the card under the pointer: its own file, or the selection when the card is selected. */
export function cardItems(tool, li) {
  const it = li && tool.items.find((i) => i.id === Number(li.dataset.id));
  if (!it) return null;
  const sel = it.selected ? tool.selected() : [it], ids = new Set(sel.map((i) => i.id));
  const remove = { label: tr('ui.remove'), act: () => { tool.items = tool.items.filter((i) => !ids.has(i.id)); tool.render(); } };
  if (tool.skipReason(it)) return [remove];
  const to = () => (it.selected && sel.length > 1 && tool.ui.bulk.querySelector('.cv-bulk-to')) || li.querySelector('.cv-to:not([disabled])');
  const opts = () => li.querySelector('details.cv-file-opts');
  const runs = sel.some((i) => tool.ui.list.querySelector(`li.cv-file[data-id="${i.id}"] [data-run]`));   // a card with a target
  return [
    { label: tr('convert.ctx.convert_to'), disabled: !to(), act: () => { const b = to(); if (b && b.menu) { b.focus({ preventScroll: true }); b.menu.open(); } } },
    { label: tr('convert.tool.convert'), disabled: tool.busy || !runs, act: () => tool.runFiles(sel) },
    { label: tr('convert.opts.options'), disabled: !opts(), act: () => { const d = opts(); d.open = true; const s = d.querySelector('summary'); if (s) s.focus(); } },
    '-',
    remove,
    { label: tr('ui.select_all'), act: () => selectAll(tool) },
  ];
}

function selectAll(tool) { for (const i of tool.active()) i.selected = true; tool.render(); }

export function installListKeys(tool) {
  const ui = tool.ui, C = window.SlopCmd;
  const off = window.SlopCtx ? window.SlopCtx.bind(ui.list, (target) => cardItems(tool, target.closest && target.closest('li.cv-file[data-id]'))) : () => {};
  if (!C || tool.ns !== 'cv' || tool.opts.compact) return off;
  const inList = () => { const a = document.activeElement; return !!a && (ui.list.contains(a) || ui.bulk.contains(a)); };
  const inTool = () => { const a = document.activeElement; return !a || a === document.body || tool.root.contains(a); };
  const cmds = () => [
    { id: 'convert.removeSelected', title: tr('convert.cmd.remove_sel'), group: tr('menu.edit'), keys: ['Delete'], when: () => !tool.busy && inTool() && tool.selected().length > 0,
      run: () => { const sel = new Set(tool.selected()); tool.items = tool.items.filter((i) => !sel.has(i)); tool.render(); } },
    { id: 'convert.selectAll', title: tr('convert.cmd.select_all'), group: tr('menu.edit'), keys: ['Mod+A'], when: () => inList() && tool.active().length > 0, run: () => selectAll(tool) },
    { id: 'convert.run', title: tr('convert.cmd.run'), group: tr('menu.file'), keys: ['Mod+Enter'], when: () => !tool.busy && inTool() && tool.active().length > 0, run: () => tool.run() },
  ];
  C.register(cmds());
  const offLang = onLang(() => C.register(cmds()));
  return () => { off(); if (offLang) offLang(); C.unregister(['convert.removeSelected', 'convert.selectAll', 'convert.run']); };
}
