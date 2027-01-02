/* Slop Shrink: what happens to a shrunk video. Download, Save to Slop Drive (the Slop Shrink folder) and Open in… (SlopCut
 * first, then every app that takes the file, through SlopOuttake, the one way out), and all the results as one ZIP.
 * Classic script: SlopShrink.save.
 *   download(item), toDrive(item) → { id, name }, openInItems(item) → menu items, zipAll(items) */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});
  const t = (k, v) => S.words.t(k, v);
  const toast = (m) => { if (g.SlopUI && g.SlopUI.toast) g.SlopUI.toast(m); };
  const need = (it) => { if (!it || !it.result) throw new Error(t('shrink.err.nothing')); return it.result; };

  function download(it) {
    const r = need(it);
    g.SlopUI.download(r.blob, r.name);
    return { name: r.name };
  }
  async function toDrive(it) {
    const r = need(it);
    if (!g.SlopHub) throw new Error(t('shrink.err.no_drive'));
    const id = await g.SlopHub.put(r.blob, { name: r.name, from: 'shrink', app: 'shrink' });
    r.drive = id;
    toast(t('shrink.act.saved_drive', { name: r.name }));
    return { id, name: r.name };
  }
  function openInItems(it) {
    const O = g.SlopOuttake;
    if (!O || !it || !it.result) return [];
    const r = it.result;
    const items = O.items({ get: () => r.blob, name: r.name, type: r.blob.type || 'video/mp4', from: 'shrink' });
    const cut = items.findIndex((x) => x.to === 'slopedit');
    if (cut > 0) items.unshift(items.splice(cut, 1)[0]);
    return items;
  }
  async function zipAll(list) {
    const done = list.filter((x) => x.result);
    if (!done.length || !g.SlopZip) return null;
    const blob = await g.SlopZip.zip(done.map((x) => ({ name: x.result.name, data: x.result.blob })));
    const name = 'shrunk-videos-' + done.length + '.zip';   // i18n-ignore: a file name
    g.SlopUI.download(blob, name);
    return { name, n: done.length };
  }
  S.save = { download, toDrive, openInItems, zipAll };
})(typeof window !== 'undefined' ? window : globalThis);
