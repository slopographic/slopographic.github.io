/* Slop Compress for the assistant: SlopCmd commands with argument schemas. The work is the page's own (the list, the
 * settings through SlopCompress.app.change, the queue, the outputs), so the assistant, the panel and the palette mean
 * the same by every setting. ES module, imported by commands.js when SlopCmd.prepare() first asks.
 *   cp.ai.new-batch         new_batch          (none)               destructive: empties the list
 *   cp.ai.add-pictures      add_pictures       files[], urls[]      Slop Drive names or ids, pictures on this site
 *   cp.ai.set-compression   set_compression    format, mode, quality, target_kb, png, colours, dither, resize, size, metadata, keep_smaller
 *   cp.ai.compress-all      compress_all       (none)               compresses every picture and waits
 *   cp.ai.save-results      save_results       to: drive | download | both */
const C = window.SlopCmd, S = window.SlopCompress;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const kb = (n) => S.size.bytes(n);

async function filesOf(a) {
  const src = window.SlopCmdSources, out = [];
  for (const q of a.files || []) { const r = await src.driveFile(q); out.push(new File([r.blob], r.name, { type: r.type || r.blob.type || '' })); }
  for (const u of a.urls || []) { const r = await src.siteFile(u); out.push(new File([r.blob], r.name, { type: r.blob.type || '' })); }
  if (!out.length) throw new Error('Give files (Slop Drive names or ids) or urls (pictures on this site)');
  return out;
}
async function addPictures(a) {
  const r = await window.SlopIntake.take(await filesOf(a), { to: 'compress', source: 'api' });
  const ok = r.added.length, bad = r.skipped.map((x) => `${x.name}: ${x.reason}`);
  if (!ok) throw new Error('No picture could be added (' + bad.join('; ') + ')');
  return `Added ${plural(ok, 'picture', 'pictures')} (${S.items.count()} in the list); they are being compressed.` + (bad.length ? ` Not added: ${bad.join('; ')}.` : '');
}
function said() {
  const s = S.queue.settings(), how = s.mode === 'size' ? `to fit ${s.target} KB each` : `at quality ${s.quality}`;
  const png = s.png === 'lossy' ? `PNG with up to ${s.colours} colours, dithering ${s.dither}%` : 'PNG lossless';
  const size = s.resize === 'none' ? 'no resize' : s.resize === 'scale' ? `resized to ${s.scale}%` : `resized to ${s[s.resize]} px ${s.resize === 'long' ? 'on the long edge' : 'wide'}`;
  return `Format ${s.format}, ${how}; ${png}; ${size}; metadata ${s.meta}${s.smaller ? '; an original that is already smaller is kept' : ''}.`;
}
function setCompression(a) {
  const p = {};
  for (const k of ['format', 'mode', 'quality', 'png', 'colours', 'dither', 'resize']) if (a[k] != null) p[k] = a[k];
  if (a.target_kb != null) { p.target = a.target_kb; if (a.mode == null) p.mode = 'size'; }
  if (a.size != null) { const r = a.resize || S.queue.settings().resize; if (r === 'none') throw new Error('size needs resize: long, width or scale'); p[r] = a.size; }
  if (a.metadata != null) p.meta = a.metadata;
  if (a.keep_smaller != null) p.smaller = !!a.keep_smaller;
  if (!Object.keys(p).length) throw new Error('Nothing to change: give format, quality, target_kb, resize…');
  if (p.format && p.format !== 'auto' && p.format !== 'jpeg' && p.format !== 'png' && !S.queue.can()[p.format]) throw new Error(`This browser cannot write ${p.format.toUpperCase()}`);
  S.app.change(p, 'ai');
  return said();
}
async function compressAll() {
  if (!S.items.count()) throw new Error('The list is empty: add_pictures first');
  S.queue.start();
  await S.queue.idle();
  const all = S.items.all(), done = all.filter((x) => x.status === 'done'), bad = all.filter((x) => x.status === 'error'), t = S.items.totals();
  if (!done.length) throw new Error('Nothing was compressed' + (bad.length ? ': ' + bad[0].err : ''));
  return `Compressed ${plural(done.length, 'picture', 'pictures')}: ${kb(t.before)} → ${kb(t.after)} (${S.pct(t.before, t.after)}). `
    + done.slice(0, 6).map((x) => `${S.output.nameOf(x)} ${kb(x.out.size)}${x.out.notes.length ? ' (' + x.out.notes.join(' ') + ')' : ''}`).join('; ') + (done.length > 6 ? '; …' : '') + (bad.length ? ` ${bad.length} failed: ${bad[0].err}` : '');
}
async function saveResults(a) {
  await S.queue.idle();
  const done = S.output.done();
  if (!done.length) throw new Error('Nothing is compressed yet: run compress_all first');
  const out = [];
  if (a.to !== 'download') {
    const used = new Set(), ids = [];
    for (const x of done) ids.push(await window.SlopCmdSources.put(x.out.blob, S.output.nameOf(x, used), 'compress'));
    out.push(`Saved ${plural(ids.length, 'picture', 'pictures')} to Slop Drive (${done.slice(0, 5).map((x, i) => `id ${ids[i]}`).join(', ')})`);
  }
  if (a.to !== 'drive') { await S.output.downloadZip(); out.push(done.length > 1 ? `downloaded ${S.output.ZIP_NAME}` : `downloaded ${S.output.nameOf(done[0])}`); }
  return out.join(' and ') + '.';
}
function state() {
  const s = S.queue.settings(), t = S.items.totals();
  return { app: 'Slop Compress', busy: S.queue.busy(), settings: s, can: S.queue.can(), count: t.n, done: t.done, before: t.before, after: t.after,
    pictures: S.items.all().slice(0, 40).map((x) => ({ name: x.name, type: x.type, width: x.w, height: x.h, bytes: x.size, status: x.status, error: x.err || null,
      output: x.out ? { name: S.output.nameOf(x), format: x.out.fmt, width: x.out.w, height: x.out.h, bytes: x.out.size, kept_original: x.out.kept, notes: x.out.notes } : null })) };
}
function checkpoint() {
  const snap = S.queue.settings();
  return () => { S.app.change(snap, 'ai'); return true; };
}

const base = { group: 'AI', hidden: true };
const FILES = [{ name: 'files', type: 'array', maxItems: 500, items: { type: 'string' }, description: 'Slop Drive file names or ids' },   // i18n-ignore: for the assistant (English: API)
  { name: 'urls', type: 'array', maxItems: 50, items: { type: 'string' }, description: 'or addresses of pictures on this site' }];   // i18n-ignore: for the assistant (English: API)
const SETTINGS = [
  { name: 'format', type: 'enum', options: [['auto', 'each picture keeps its type'], ['jpeg', 'JPEG'], ['webp', 'WebP'], ['png', 'PNG'], ['avif', 'AVIF']] },
  { name: 'mode', type: 'enum', options: [['quality', 'a quality'], ['size', 'a file size per picture']] },
  { name: 'quality', type: 'number', min: 1, max: 100, description: 'JPEG, WebP and AVIF quality (mode quality)' },   // i18n-ignore: for the assistant (English: API)
  { name: 'target_kb', type: 'number', min: 5, max: 500000, description: 'the file size each picture must fit, in KB (sets mode size)' },   // i18n-ignore: for the assistant (English: API)
  { name: 'png', type: 'enum', options: [['lossy', 'fewer colours, like TinyPNG'], ['lossless', 'the same pixels, written smaller']] },
  { name: 'colours', type: 'number', min: 2, max: 256, description: 'PNG colours (png lossy)' },   // i18n-ignore: for the assistant (English: API)
  { name: 'dither', type: 'number', min: 0, max: 100, description: 'PNG dithering strength in % (png lossy)' },   // i18n-ignore: for the assistant (English: API)
  { name: 'resize', type: 'enum', options: [['none', 'keep the size'], ['long', 'long edge in px'], ['width', 'width in px'], ['scale', 'percent']] },
  { name: 'size', type: 'number', min: 5, max: 16384, description: 'the long edge or width in px, or the percent (with resize)' },   // i18n-ignore: for the assistant (English: API)
  { name: 'metadata', type: 'enum', options: [['strip', 'remove all'], ['nogps', 'keep, without the location'], ['keep', 'keep all']] },
  { name: 'keep_smaller', type: 'boolean', description: 'keep an original that is already smaller than the result' },   // i18n-ignore: for the assistant (English: API)
];
C.register([
  Object.assign({ id: 'cp.ai.new-batch', tool: 'new_batch', title: 'Start a new batch', destructive: true, args: [],   // i18n-ignore: for the assistant (English: API)
    run: () => { const n = S.items.count(); S.app.clear(); return `Emptied the list (${plural(n, 'picture', 'pictures')} removed; the settings stay).`; },
    description: 'Empty the list of pictures to start a new batch.' }, base),   // i18n-ignore: for the assistant (English: API)
  Object.assign({ id: 'cp.ai.add-pictures', tool: 'add_pictures', title: 'Add pictures', destructive: false, args: FILES, run: addPictures,   // i18n-ignore: for the assistant (English: API)
    description: 'Add pictures (JPEG, PNG, WebP, AVIF, HEIC, GIF, BMP) from Slop Drive or this site to the list; they are compressed with the settings.' }, base),   // i18n-ignore: for the assistant (English: API)
  Object.assign({ id: 'cp.ai.set-compression', tool: 'set_compression', title: 'Set the compression', destructive: false, args: SETTINGS, run: setCompression,   // i18n-ignore: for the assistant (English: API)
    description: 'Change how the pictures are compressed: format, quality or a file size, PNG colours, resize, metadata. Only the options given change.' }, base),   // i18n-ignore: for the assistant (English: API)
  Object.assign({ id: 'cp.ai.compress-all', tool: 'compress_all', title: 'Compress all', destructive: false, args: [], run: compressAll,   // i18n-ignore: for the assistant (English: API)
    description: 'Compress every picture in the list with the settings and wait until it is done; says the sizes before and after.' }, base),   // i18n-ignore: for the assistant (English: API)
  Object.assign({ id: 'cp.ai.save-results', tool: 'save_results', title: 'Save the results', destructive: false,   // i18n-ignore: for the assistant (English: API)
    args: [{ name: 'to', type: 'enum', options: [['drive', 'Slop Drive'], ['download', 'a download (a ZIP for several)'], ['both', 'both']], default: 'drive' }], run: saveResults,
    description: 'Save the compressed pictures to Slop Drive and/or download them.' }, base),   // i18n-ignore: for the assistant (English: API)
]);
C.provide({ state, checkpoint });
