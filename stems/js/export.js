/* Slop Stems: the files out. "What you hear" is the stems mixed at the mixer's gains (solo, mute and volume), one file;
 * "Each stem" is every stem of the split as its own file (a ZIP to download, one file each to Slop Drive). WAV (16-bit) or
 * MP3 (lamejs), encoded in the worker so the page stays smooth; a mix louder than full scale is turned down to fit, never
 * clipped. Out only through the shared ways (the one way out): SlopUI.download, SlopHub.put (Slop Drive) and
 * SlopOuttake.items (Open in…). Classic script: SlopStems.exporter.
 *   files(o) → Promise<[{ name, blob, type }]>    o: { what: 'mix' | 'each', format: 'wav' | 'mp3', kbps, only: stem index }
 *   download(o), toDrive(o), openInItems(o) → menu items;  describe(o) → the file name, or "4 files (ZIP)" */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const A = () => S.app;
  const MIME = { wav: 'audio/wav', mp3: 'audio/mpeg' };

  function plan(o) {
    const st = A().state(), M = S.mixer, base = st.song.name, ext = o.format === 'mp3' ? 'mp3' : 'wav';
    const stems = st.split.stems;
    if (o.only != null) { const s = stems[o.only]; return [{ name: M.fileName(base, t('stems.file.' + s.id), ext), parts: [[s, 1]] }]; }
    if (o.what === 'each' && stems.length > 1) return stems.map((s) => ({ name: M.fileName(base, t('stems.file.' + s.id), ext), parts: [[s, 1]] }));
    const gains = M.heard(st.mix), label = M.label(st.mix, st.split.mode);
    if (label === 'silence') throw new Error(t('stems.err.silence'));
    return [{ name: M.fileName(base, t('stems.file.' + label), ext), parts: stems.map((s, i) => [s, gains[i]]).filter(([, gn]) => gn > 0) }];
  }
  function describe(o) {
    try {
      const p = plan(o);
      return p.length === 1 ? p[0].name : t('stems.file.zip', { n: p.length, format: o.format === 'mp3' ? 'MP3' : 'WAV' });
    } catch (e) { return e.message; }
  }
  async function files(o, progress) {
    const list = plan(o), out = [];
    for (let k = 0; k < list.length; k++) {
      const f = list[k], len = f.parts[0][0].buffer.length;
      const chs = S.mixer.mix(f.parts.map(([s]) => S.audio.channels(s.buffer)), f.parts.map(([, gn]) => gn), len);
      const bytes = await S.engine.encode(chs, S.audio.RATE, { format: o.format, kbps: Number(o.kbps) || 192, gain: S.mixer.fit(chs) },
        (p) => progress && progress((k + p) / list.length));
      out.push({ name: f.name, blob: new Blob([bytes], { type: MIME[o.format] || MIME.wav }), type: MIME[o.format] || MIME.wav });
    }
    return out;
  }
  async function download(o, progress) {
    const fs = await files(o, progress);
    if (fs.length === 1) { g.SlopUI.download(fs[0].blob, fs[0].name); return fs[0].name; }
    const zip = await g.SlopZip.zip(fs.map((f) => ({ name: f.name, data: f.blob, time: Date.now() })));
    const name = S.mixer.fileName(A().state().song.name, t('stems.file.stems'), 'zip');
    g.SlopUI.download(zip, name);
    return name;
  }
  async function toDrive(o, progress) {
    if (!g.SlopHub || !g.SlopHub.put) throw new Error(t('stems.err.no_drive'));
    const fs = await files(o, progress), ids = [];
    for (const f of fs) ids.push(await g.SlopHub.put(f.blob, { name: f.name, from: 'stems' }));
    return { ids, names: fs.map((f) => f.name) };
  }
  /** Open in…: every app that takes the mix you hear (Slop Music, SlopCut, File convert…), then Save to Slop Drive…. */
  function openInItems(o) {
    const O = g.SlopOuttake;
    if (!O || !A().state().split) return [];
    const one = Object.assign({}, o, { what: 'mix' });
    let name = '';
    try { name = plan(one)[0].name; } catch (e) { return []; }
    return O.items({ get: () => files(one).then((fs) => fs[0].blob), name: () => name, type: MIME[one.format] || MIME.wav, from: 'stems' });
  }
  S.exporter = { files, download, toDrive, openInItems, describe, plan };
})(window);
