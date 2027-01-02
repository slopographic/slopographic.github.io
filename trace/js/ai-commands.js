/* Slop Trace for the assistant: SlopCmd commands with argument schemas (the AI panel, Ctrl+K, macros and WebMCP), loaded
 * by SlopCmd.prepare() (commands.js). The work is the page's own (SlopTraceApp.state, run, io), so the assistant and the
 * buttons do the same thing, and each settings change is one step of the page's undo.
 *   new_trace           start again: no picture, the settings of a preset (logo, lineart, icon, photo)
 *   add_picture         a picture from Slop Drive (name or id), or a sample (the logo or the pen drawing), to trace
 *   set_trace_settings  black and white or colour, threshold, colours, background, colours to leave out, detail,
 *                       smoothing, corners, speckles, fill, decimals, or a preset; answers with what the trace made
 *   export_svg          download the SVG, save it to Slop Drive, open it in SlopVector, copy it, or download a PNG */
(function () {
  'use strict';
  const C = window.SlopCmd, A = window.SlopTraceApp, T = window.SlopTrace;
  if (!C || C.get('trace.ai.new-trace')) return;
  const add = C.aiAdder('trace');   // shared/commands/commands.js
  const S = A.state, L = T.LIMITS;
  const range = (name, k, description) => ({ name, type: 'number', min: L[k][0], max: L[k][1], description });
  const SETTINGS = [
    { name: 'preset', type: 'enum', values: S.PRESETS, description: 'start from a preset; the other settings given change it' },   // i18n-ignore: for the assistant (English: API)
    { name: 'mode', type: 'enum', values: ['mono', 'color'], description: 'mono: black and white, one shape; color: one layer per colour' },   // i18n-ignore: for the assistant (English: API)
    Object.assign(range('threshold', 'threshold', 'mono: ink is darker than this grey level (1-255)'), { integer: true }),   // i18n-ignore: for the assistant (English: API)
    { name: 'auto_threshold', type: 'boolean', description: 'mono: let the threshold be found (Otsu)' },   // i18n-ignore: for the assistant (English: API)
    { name: 'invert', type: 'boolean', description: 'mono: trace the light parts instead' },   // i18n-ignore: for the assistant (English: API)
    { name: 'fill', type: 'string', maxLength: 7, description: 'mono: the result colour, #rrggbb' },   // i18n-ignore: for the assistant (English: API)
    Object.assign(range('colors', 'colors', 'color: at most this many colours'), { integer: true }),   // i18n-ignore: for the assistant (English: API)
    { name: 'background', type: 'enum', values: ['keep', 'remove'], description: 'color: remove leaves the outer background clear (transparent)' },   // i18n-ignore: for the assistant (English: API)
    { name: 'leave_out', type: 'array', maxItems: 16, items: { type: 'string' }, description: 'color: #rrggbb colours of the palette (app_state) to leave out' },   // i18n-ignore: for the assistant (English: API)
    Object.assign(range('detail', 'detail', 'how finely the picture is read, 1-10'), { integer: true }),   // i18n-ignore: for the assistant (English: API)
    Object.assign(range('smoothing', 'smoothing', 'how far joined curves may stray, 0 (none) to 10'), { integer: true }),   // i18n-ignore: for the assistant (English: API)
    range('corners', 'corners', 'corner threshold 0-1.34: lower keeps more sharp corners'),   // i18n-ignore: for the assistant (English: API)
    range('speckle', 'speckle', 'specks and holes up to this many pixels are removed'),   // i18n-ignore: for the assistant (English: API)
    Object.assign(range('decimals', 'decimals', 'decimals in the path data'), { integer: true }),   // i18n-ignore: for the assistant (English: API)
  ];
  function patch(a) {
    if (a.preset) S.usePreset(a.preset);
    const p = {};
    for (const k of ['mode', 'threshold', 'invert', 'fill', 'colors', 'background', 'detail', 'smoothing', 'corners', 'speckle', 'decimals']) if (a[k] != null && a[k] !== '') p[k] = a[k];
    if (a.auto_threshold) p.threshold = null;
    if (Array.isArray(a.leave_out)) p.hidden = a.leave_out.map((h) => String(h).toLowerCase());
    if (Object.keys(p).length) S.set(p);
  }
  function describe(r) {
    if (!r) return 'Nothing traced yet.';   // i18n-ignore: for the assistant (English: API)
    if (!r.layers.length) return 'The trace is empty: nothing in the picture passed the settings (try another threshold, invert, or less speckle removal).';   // i18n-ignore: for the assistant (English: API)
    const what = r.mode === 'color' ? `${r.layers.length} colour layers (${r.layers.map((l) => l.fill).join(', ')})` : `one ${r.layers[0].fill} shape${r.threshold != null ? ` at threshold ${r.threshold}` : ' from the transparency'}`;   // i18n-ignore: for the assistant (English: API)
    return `Traced ${what}: ${r.stats.paths} paths, ${r.stats.nodes} nodes, ${Math.round(r.stats.bytes / 102.4) / 10} KB of SVG.`;   // i18n-ignore: for the assistant (English: API)
  }

  C.register([
    add('new_trace', 'Start a new trace', [{ name: 'preset', type: 'enum', values: S.PRESETS, default: 'logo' }], (a) => {
      S.setPicture(null);
      S.usePreset(a.preset || 'logo');
      return 'Ready: no picture yet. Add one (add_picture), or ask the person to open or drop a picture.';   // i18n-ignore: for the assistant (English: API)
    }, { destructive: true, description: 'Removes the picture and sets the settings of a preset.' }),   // i18n-ignore: for the assistant (English: API)
    add('add_picture', 'Add a picture to trace', [{ name: 'file', type: 'string', maxLength: 300, description: 'Slop Drive name or id of a picture' },   // i18n-ignore: for the assistant (English: API)
      { name: 'sample', type: 'enum', values: ['logo', 'drawing'], description: 'a sample instead: a colour logo or a pen drawing' }], async (a) => {   // i18n-ignore: for the assistant (English: API)
      const files = a.sample || !a.file ? await A.sample(a.sample || 'logo') : [await window.SlopCmdSources.driveAsFile(a.file)];
      await A.io.take(files[0]);
      A.app.added();
      return describe(await A.run.now());
    }),
    add('set_trace_settings', 'Change the trace settings', SETTINGS, async (a) => {
      patch(a);
      return S.pic ? describe(await A.run.now()) : 'Settings set; add a picture to trace (add_picture).';   // i18n-ignore: for the assistant (English: API)
    }, { description: 'Each call is one undo step. Answers with what the trace made.' }),   // i18n-ignore: for the assistant (English: API)
    add('export_svg', 'Save the traced SVG', [{ name: 'to', type: 'enum', values: ['download', 'drive', 'vector', 'copy', 'png'], default: 'download' },
      { name: 'filename', type: 'string', maxLength: 120 }], async (a) => {
      if (a.filename) S.fileName = a.filename;
      await A.run.now();
      if (a.to === 'drive') { const r = await A.io.saveToDrive(); return `Saved ${r.name} to Slop Drive (id ${r.id}).`; }
      if (a.to === 'vector') { await A.io.toVector(); return 'Opened in SlopVector.'; }   // i18n-ignore: for the assistant (English: API)
      if (a.to === 'copy') { const n = await A.io.copy(); return `Copied the SVG (${n} characters).`; }   // i18n-ignore: for the assistant (English: API)
      if (a.to === 'png') return `Downloaded ${await A.io.png()}.`;
      return `Downloaded ${A.io.download()}.`;
    }, { description: 'The SVG of the current trace.' }),   // i18n-ignore: for the assistant (English: API)
  ]);
  C.provide({ state: () => {
    const r = S.result;
    return {
      app: 'Slop Trace', picture: S.pic ? { name: S.pic.name, width: S.pic.width, height: S.pic.height, scaledDown: S.pic.scaled } : null,
      preset: S.preset, settings: Object.assign({}, S.opts), view: A.view.mode(), outlines: !!document.querySelector('.is-lines'),
      result: r ? { mode: r.mode, layers: r.layers.map((l) => ({ fill: l.fill, paths: l.paths, nodes: l.nodes })), palette: r.palette, threshold: r.threshold, stats: r.stats } : null,
      error: S.error || null, file: A.io.name(),
    };
  }, checkpoint: () => () => true });
})();
