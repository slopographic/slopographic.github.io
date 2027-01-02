/* Slop Shrink for the assistant: SlopCmd commands with argument schemas (the AI panel, Ctrl+K, macros and WebMCP), loaded by
 * SlopCmd.prepare() (commands.js). The work is the page's own (SlopShrink.app, settings, save), so the assistant and the
 * buttons do the same thing.
 *   new_shrink      the settings for the next shrink (goal, picture, sound, format, engine); the plan for the video shown
 *   add_video       a video from Slop Drive (name or id) joins the list
 *   set_goal        the size it must fit: a preset (8, 10, 25, 50 MB) or any size in MB
 *   shrink_video    makes the file (the one shown, or every one not made with these settings) and says how it came out
 *   remove_video    takes a video off the list
 *   export_video    download it, save it to Slop Drive, or both */
(function () {
  'use strict';
  const C = window.SlopCmd, S = window.SlopShrink;
  if (!C || !S || C.get('shrink.ai.new-shrink')) return;
  const A = S.app, P = S.plan;
  const add = C.aiAdder('shrink');   // shared/commands/commands.js
  const SETTINGS = [
    { name: 'target', type: 'enum', values: P.PRESETS.map(([k]) => k), description: 'the size goal in MB, or custom (then custom)' },
    { name: 'custom', type: 'number', min: 0.2, max: 4000, step: 0.1, description: 'the size goal in MB when target is custom' },
    { name: 'size', type: 'enum', values: P.SIZES, description: 'the short side of the picture: auto picks the sharpest for the size, orig keeps it' },
    { name: 'fps', type: 'enum', values: P.RATES, description: 'frames per second: auto keeps it, at most 30 when space is short' },
    { name: 'audio', type: 'enum', values: P.SOUNDS, description: 'the sound in kbps, auto, or off for no sound' },
    { name: 'mono', type: 'boolean', description: 'one sound channel (speech)' },
    { name: 'format', type: 'enum', values: P.FORMATS, description: 'mp4 (H.264, plays everywhere) or webm' },
    { name: 'engine', type: 'enum', values: P.ENGINES, description: 'browser (its own encoder, fast), ffmpeg (the video engine), or auto' },
    { name: 'twoPass', type: 'boolean', description: 'a second pass to land closest to the goal' },
  ];
  const mb = (b) => P.mb(b) + ' MB';
  const pick = (a) => { const o = {}; for (const k of Object.keys(a || {})) if (a[k] !== undefined && a[k] !== '') o[k] = a[k]; return o; };
  const find = (name) => {
    const st = A.state();
    if (!name) { if (!st.item) throw new Error('No video is open: add_video first'); return st.item; }
    const it = st.items.find((x) => x.name === name) || st.items.find((x) => x.name.toLowerCase().includes(String(name).toLowerCase()));
    if (!it) throw new Error(`No video called ${name}; open: ${st.items.map((x) => x.name).join(', ') || 'none'}`);
    return it;
  };
  function planText(it) {
    const p = A.planFor(it);
    if (it.info.needsProbe) return 'The length is read by the video engine when it shrinks.';
    if (!p.ok) return `${mb(p.target)} is too small for ${P.clock(p.duration)} of video: it needs at least ${mb(p.minBytes)}.`;
    return `About ${mb(p.expected)}: ${p.w}×${p.h} at ${p.fps} fps, video ${p.videoKbps} kbps, sound ${p.audioKbps ? p.audioKbps + ' kbps' : 'none'}, looks ${p.look}.`;
  }
  const result = (r) => (r.ok ? `${r.name}: ${mb(r.size)}${r.over ? ' (over the goal)' : ''} by ${r.engine}, ${r.passes} pass${r.passes === 1 ? '' : 'es'}` : `${r.name}: ${r.why}`);

  C.register([
    add('new_shrink', 'Set up a new shrink', SETTINGS.map((x) => Object.assign({}, x)), (a) => {
      if (A.state().busy) throw new Error('A video is being shrunk; cancel it first');
      S.settings.edit(Object.assign({}, P.DEFAULTS, pick(a)));
      const it = A.state().item;
      return 'Ready: goal ' + mb(P.targetBytes(S.settings.get())) + '. ' + (it ? planText(it) : 'Add a video next.');
    }, { description: 'Choose the size goal and how the next video is shrunk (picture size, frame rate, sound, format, engine). Unset settings go back to their defaults.' }),
    add('add_video', 'Open a video from Slop Drive', [{ name: 'file', type: 'string', required: true, maxLength: 300, description: 'Slop Drive name or id' }], async (a) => {
      const r = await window.SlopCmdSources.driveFile(a.file);
      await A.open(new File([r.blob], r.name, { type: r.type || r.blob.type || '' }));
      return `Opened ${r.name}. ` + planText(A.state().item);
    }),
    add('set_goal', 'Set the size goal', [{ name: 'mb', type: 'number', required: true, min: 0.2, max: 4000, step: 0.1, description: 'the most the file may be, in MB (10 for Discord, 25 for email)' }], (a) => {
      const preset = P.PRESETS.find(([, n]) => n === Number(a.mb));
      S.settings.edit(preset ? { target: preset[0] } : { target: 'custom', custom: a.mb });
      const it = A.state().item;
      return 'Goal ' + mb(P.targetBytes(S.settings.get())) + '. ' + (it ? planText(it) : '');
    }),
    add('shrink_video', 'Shrink the video', [{ name: 'all', type: 'boolean', description: 'every video in the list not made with these settings (default: the one shown)' },
      { name: 'name', type: 'string', maxLength: 300, description: 'a video in the list, by name' }], async (a) => {
      const it = find(a.name);
      if (!a.all) A.select(it);
      const out = await A.run(a.all ? {} : { only: it });
      if (!out) throw new Error('Nothing to shrink');
      return out.map(result).join('; ') + '.';
    }, { description: 'Makes the file to fit the goal (this can take a while for long videos). Says the size it came out at.' }),
    add('remove_video', 'Remove a video from the list', [{ name: 'name', type: 'string', maxLength: 300 }], (a) => {
      const it = find(a.name);
      A.remove(it);
      return `Removed ${it.name} (undo brings it back).`;
    }, { destructive: true }),
    add('export_video', 'Save the shrunk video', [{ name: 'to', type: 'enum', values: ['drive', 'download', 'both'], default: 'drive' }, { name: 'name', type: 'string', maxLength: 300 }], async (a) => {
      const it = find(a.name);
      if (!it.result) throw new Error(`${it.name} is not shrunk yet: shrink_video first`);
      A.select(it);
      const out = [];
      if (a.to !== 'download') { const r = await A.toDrive(); out.push(`Saved ${r.name} to Slop Drive (id ${r.id})`); }
      if (a.to !== 'drive') { const r = await A.download(); out.push(`downloaded ${r.name}`); }
      return out.join(' and ') + '.';
    }, { description: 'The shrunk file to Slop Drive and/or a download.' }),
  ]);
  C.provide({ state: () => {
    const st = A.state();
    return { app: 'Slop Shrink', busy: st.busy, settings: S.settings.get(), goalBytes: P.targetBytes(S.settings.get()), current: st.item ? st.item.name : null,
      plan: st.item ? planText(st.item) : null,
      videos: st.items.map((x) => ({ name: x.name, bytes: x.info.size, seconds: Math.round(x.info.duration * 10) / 10, width: x.info.width, height: x.info.height,
        status: x.status, result: x.result ? { bytes: x.result.blob.size, over: !!x.result.over, engine: x.result.engine, upToDate: A.fresh(x) } : null })) };
  }, checkpoint: () => () => true });
})();
