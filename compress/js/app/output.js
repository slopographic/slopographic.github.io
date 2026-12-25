/* Slop Compress: files in and out. In: the one way in (shared/intake, spec 'compress'): a drop anywhere on the page or on
 * the zone, Choose files, Add pictures…, a paste, From Slop Drive…, ?drive= (another app's Open in…), a PWA launch and the
 * sample. Out: one picture (its own name, the new type's extension), each picture as its own download, or one ZIP; Save
 * to Slop Drive… (a folder the person picks, starting in Slop Compress's own); Open in… through SlopOuttake.
 * Classic script; sets SlopCompress.io (register, pick, drive) and SlopCompress.output:
 *   done() -> [item]   nameOf(item, used) -> name   downloadOne(item)   downloadEach()   downloadZip()   saveDrive(items?)
 *   openIn(item) -> menu items   ZIP_NAME */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const t = (k, v) => S.t(k, v);
  const ZIP_NAME = 'compressed-pictures.zip';   // i18n-ignore: a file name
  const EXTS = ['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.avif', '.gif', '.bmp', '.tif', '.tiff', '.heic', '.heif', '.ico'];

  S.io = {
    register() {
      g.SlopIntake.register({
        id: 'compress',
        accept: { types: ['image/*'], exts: EXTS, noun: 'compress.drop.noun' },
        driveAccept: ['image/*'],
        process: async (file) => (await S.items.add(file)).id,
        after: () => S.app.added(),
      });
    },
    pick: () => g.SlopIntake.pick({ to: 'compress', multiple: true }),
    drive: () => g.SlopIntake.fromDrive({ to: 'compress' }),
  };

  const done = () => S.items.all().filter((x) => x.status === 'done' && x.out);
  /** The file name of a result: the picture's own name; its extension as it was when the type did not change. */
  function nameOf(x, used) {
    const o = x.out, own = /\.([^.]+)$/.exec(x.name), same = o.kept || S.settings.mime(o.fmt) === x.type;
    return S.settings.outName(x.name, same && own ? own[1] : o.ext, used);
  }
  function downloadOne(x) {
    if (!x || !x.out) return;
    g.SlopUI.download(x.out.blob, nameOf(x));
  }
  /** Each result as its own download, a moment apart (a browser may ask once whether the page may download many). */
  async function downloadEach() {
    const used = new Set(), list = done();
    for (let i = 0; i < list.length; i++) {
      g.SlopUI.download(list[i].out.blob, nameOf(list[i], used));
      if (i < list.length - 1) await new Promise((r) => setTimeout(r, 300));
    }
    return list.length;
  }
  /** One ZIP of every result, stored (the pictures are compressed already). */
  async function downloadZip() {
    const list = done();
    if (!list.length) return 0;
    if (list.length === 1) { downloadOne(list[0]); return 1; }
    const used = new Set(), entries = list.map((x) => ({ name: nameOf(x, used), data: x.out.blob, time: x.file.lastModified || Date.now() }));
    g.SlopUI.download(await g.SlopZip.zip(entries), ZIP_NAME);
    return list.length;
  }
  /** Every result (or the ones given) into a Slop Drive folder the person picks. */
  async function saveDrive(items) {
    const H = g.SlopHub, list = (items || done()).filter((x) => x.out);
    if (!H) { g.SlopUI.toast(t('compress.toast.no_drive')); return 0; }
    if (!list.length) return 0;
    const folderId = await H.pickFolder({ title: t('compress.drive.title', { n: list.length }), start: await H.appFolderId('compress') });
    if (folderId === undefined) return 0;
    const used = new Set();
    for (const x of list) await H.put(x.out.blob, { name: nameOf(x, used), from: 'compress', folderId });
    g.SlopUI.toast(t('compress.toast.saved_n', { n: list.length }));
    return list.length;
  }
  /** Open in… for one result: every app that opens pictures, then Save to Slop Drive… (the site's one builder). */
  function openIn(x) {
    if (!x || !x.out || !g.SlopOuttake) return [];
    return g.SlopOuttake.items({ get: () => x.out.blob, name: () => nameOf(x), type: x.out.blob.type, from: 'compress' });
  }

  S.output = { done, nameOf, downloadOne, downloadEach, downloadZip, saveDrive, openIn, ZIP_NAME };
})(window);
