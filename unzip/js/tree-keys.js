/* Slop Unzip: the tree's pointer and keys (tree-view.js draws it). A click on a row puts it in hand and shows it (a
 * folder opens or closes); a click on its box ticks it (a folder: everything in it); Ctrl or Cmd with a click ticks the
 * row, Shift ticks the rows from the last one in hand. Keys, the ARIA tree pattern: Up and Down, Home and End, Page Up
 * and Page Down move; Right opens a folder or goes into it, Left closes it or goes up; Enter shows a file or opens a
 * folder; Space ticks; Ctrl+A ticks everything, Escape clears the ticks; Delete takes the ticked files (or the one in
 * hand) out of a new ZIP, with Undo. The Menu key, Shift+F10 or a right-click: the row's menu (actions.menu).
 * Classic script; sets window.SlopUnzip.treeKeys.
 *   wire({ host, onShow(node), onRemove(nodes), menu(node) → items }) */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), D = U.docs, V = U.treeView;
  let anchor = -1;

  function toggle(node) {
    const d = D.active();
    if (!node || !node.dir || d.query) return;
    if (d.open.has(node.path)) d.open.delete(node.path); else d.open.add(node.path);
    V.render();
  }
  function tickRows(from, to, on) {
    const d = D.active(), a = Math.min(from, to), b = Math.max(from, to), list = V.list().slice(a, b + 1);
    D.tick(d, list, on);
  }
  function flip(node) { const d = D.active(); D.tick(d, [node], D.state(d, node) !== 'all'); }

  function wire(o) {
    const host = o.host;
    host.addEventListener('click', (e) => {
      const row = e.target.closest('.uz-row');
      if (!row || !D.active()) return;
      const i = Number(row.dataset.i), node = V.at(i);
      if (!node) return;
      host.focus({ preventScroll: true });
      if (e.target.classList.contains('uz-tick')) { e.preventDefault(); flip(node); anchor = i; V.move(i); return; }
      if (e.shiftKey && anchor >= 0) { tickRows(anchor, i, true); V.move(i); return; }
      if (e.ctrlKey || e.metaKey) { flip(node); anchor = i; V.move(i); return; }
      anchor = i;
      if (node.dir) toggle(node);
      V.move(V.index(node), { show: true });
    });
    host.addEventListener('keydown', (e) => {
      const d = D.active();
      if (!d || e.altKey) return;
      const list = V.list(), i = V.cursor(), node = V.at(i), page = Math.max(1, Math.floor(host.clientHeight / V.rowHeight()) - 1);
      const mod = e.ctrlKey || e.metaKey;
      const go = (j, show) => { e.preventDefault(); if (e.shiftKey && !mod) { if (anchor < 0) anchor = Math.max(0, i); V.move(j); tickRows(anchor, V.cursor(), true); } else { V.move(j, { show }); if (!e.shiftKey) anchor = V.cursor(); } };
      if (!list.length) return;
      switch (e.key) {
        case 'ArrowDown': go(i < 0 ? 0 : i + 1, true); break;
        case 'ArrowUp': go(i < 0 ? 0 : i - 1, true); break;
        case 'Home': go(0, true); break;
        case 'End': go(list.length - 1, true); break;
        case 'PageDown': go(i + page, true); break;
        case 'PageUp': go(i - page, true); break;
        case 'ArrowRight':
          e.preventDefault();
          if (node && node.dir && !d.query) { if (!d.open.has(node.path)) toggle(node); else if (V.at(i + 1) && V.at(i + 1).parent === node) V.move(i + 1, { show: true }); }
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (node && node.dir && d.open.has(node.path) && !d.query) toggle(node);
          else if (node && node.parent && node.parent.depth >= 0 && !d.query) V.move(V.index(node.parent), { show: true });
          break;
        case 'Enter': e.preventDefault(); if (node) { if (node.dir) toggle(node); if (o.onShow) o.onShow(node, true); } break;
        case ' ': e.preventDefault(); if (node) { flip(node); anchor = i; } break;
        case 'Escape': if (d.ticks.size) { e.preventDefault(); D.clearTicks(d); } break;
        case 'Delete': case 'Backspace':
          if (d.kind === 'pack' && o.onRemove) { e.preventDefault(); const sel = D.ticked(d); o.onRemove(sel.length ? sel : node ? [node] : []); }
          break;
        default:
          if (mod && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); D.tick(d, [d.root], true); }
          else if (e.key.length === 1 && !mod && /\S/.test(e.key)) {   // type to jump to the next name with that letter
            const k = e.key.toLowerCase(), n = list.length;
            for (let s = 1; s <= n; s++) { const j = (Math.max(i, 0) + s) % n; if (list[j].name.toLowerCase().startsWith(k)) { V.move(j, { show: true }); break; } }
          }
      }
    });
    host.addEventListener('focus', () => { if (V.cursor() < 0 && V.list().length) V.move(0); });
    if (g.SlopCtx && o.menu) {
      g.SlopCtx.bind(host, (target) => {
        const row = target && target.closest ? target.closest('.uz-row') : null;
        const i = row ? Number(row.dataset.i) : V.cursor(), node = V.at(i);
        if (!node) return null;
        if (i !== V.cursor()) V.move(i);
        return o.menu(node);
      });
    }
  }
  U.treeKeys = { wire, toggle };
})(window);
