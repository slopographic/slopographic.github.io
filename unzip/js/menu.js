/* Slop Unzip: the menu of a row in the tree (a right-click, a long press, the Menu key or Shift+F10; SlopCtx in
 * tree-keys.js): show or open it, extract it, download it, open it in another app (SlopOuttake), save it to Slop Drive,
 * tick it, copy its path, and in a new ZIP take it out. The same functions as the panel's buttons (actions.js, save.js).
 * Classic script; sets window.SlopUnzip.menu(node) → SlopUI.menu items. */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), D = U.docs, K = U.kinds, { t } = U.util;
  U.menu = function (node) {
    const d = D.active();
    if (!d || !node) return null;
    const ticked = D.state(d, node) === 'all', items = [];
    if (node.dir) {
      if (!d.query) items.push({ label: d.open.has(node.path) ? t('unzip.menu.close_folder') : t('unzip.menu.open_folder'), act: () => U.treeKeys.toggle(node) });
      items.push({ label: t('unzip.panel.extract_folder'), act: () => U.actions.extract([node]) }, { label: t('unzip.panel.zip_folder'), act: () => U.extract.zip(d, [node]) });
    } else {
      items.push({ label: t('unzip.menu.show'), act: () => { D.setCurrent(d, node); const f = U.main.frame(); if (f && f.isPhone()) f.showView(); } },
        { label: t('unzip.panel.download'), act: () => U.save.download(d, node) });
      const open = U.save.openIn(d, node);
      if (open.length) items.push({ label: t('unzip.panel.open_in'), sub: open });
      if (K.of(node.name).kind === 'text') items.push({ label: t('unzip.panel.copy_text'), act: () => U.save.copyText(d, node) });
    }
    items.push({ label: t('unzip.panel.drive'), act: () => U.save.toDrive(d, [node]) }, '-',
      { label: ticked ? t('unzip.menu.untick') : t('unzip.menu.tick'), key: 'Space', act: () => D.tick(d, [node], !ticked) },
      { label: t('unzip.menu.copy_path'), act: () => U.save.copyPath(node) });
    if (d.kind === 'pack') items.push('-', { label: t('unzip.pack.remove_one'), key: 'Delete', act: () => U.actions.remove([node]) });
    return items;
  };
})(window);
