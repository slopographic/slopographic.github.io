/* Slop Stems worker: the heavy work, off the page. Every message carries an id; the worker answers
 * { id, type: 'progress', data: 0..1 } while it works, then { id, type: 'done', data } or { id, type: 'error', message }.
 *   song      { left, right, rate }      keeps the song (the page sends a copy) for the jobs below
 *   analyse   {}                         → { tempo, key, sameness }                     (core/analysis.js, core/karaoke.js)
 *   karaoke   { opts }                   → { vocals: [l, r], instrumental: [l, r] }     (core/karaoke.js; transferred)
 *   load      { files, gpu }             → { backend }   the stem model's four files (ArrayBuffers from the page)
 *   separate  {}                         → { vocals, drums, bass, other, backend }       (core/spleeter.js; transferred)
 *   encode    { channels, rate, format: 'wav' | 'mp3', kbps, gain }   → Uint8Array      (core/wav.js, vendor/lamejs)
 * Cancel is the page ending this worker (engine.js). Classic worker. */
/* global importScripts, SlopStems, SlopStemsOrt */
'use strict';
importScripts('../core/fft.js', '../core/stft.js', '../core/karaoke.js', '../core/tempo.js', '../core/key.js', '../core/analysis.js',
  '../core/spleeter.js', '../core/wav.js', '../../../shared/cutout/memory.js', 'ort.js');

let song = null, model = null, modelFiles = null, lame = null;
const S = self.SlopStems;
const stereo = (pair) => [pair[0], pair[1]];
const buffers = (obj) => Object.values(obj).flatMap((v) => (Array.isArray(v) ? v.map((a) => a.buffer) : []));

const jobs = {
  song: (d) => { song = { left: d.left, right: d.right, rate: d.rate }; return { length: d.left.length }; },
  analyse: () => {
    need();
    const a = S.analysis.analyse(song.left, song.right, song.rate);
    return { tempo: a.tempo, key: a.key, sameness: S.karaoke.sameness(song.left, song.right) };
  },
  karaoke: (d, progress) => {
    need();
    const r = S.karaoke.split(song.left, song.right, song.rate, d.opts || {}, progress);
    return { vocals: stereo(r.vocals), instrumental: stereo(r.instrumental) };
  },
  load: async (d) => {
    model = await SlopStemsOrt.open(d.files, { gpu: d.gpu });
    modelFiles = d.files;   // kept: a GPU that fails while it runs hands over to WebAssembly (separate)
    return { backend: model.backend };
  },
  separate: async (d, progress) => {
    need();
    if (!model) throw new Error('The stem model is not loaded');
    if (song.rate !== S.spleeter.RATE) throw new Error('The stem model needs the song at 44.1 kHz');
    const dims = [2, 1, S.spleeter.T, S.spleeter.F];
    const infer = async (stem, x) => {
      try { return await model.run(stem, x, dims); } catch (e) {
        if (model.backend !== 'webgpu') throw e;
        console.warn('Slop Stems: the GPU failed while running the model, going on with WebAssembly', e);
        model = await SlopStemsOrt.open(modelFiles, { gpu: false });
        return model.run(stem, x, dims);
      }
    };
    const out = await S.spleeter.separate(song.left, song.right, infer, { progress });
    return Object.assign(out, { backend: model.backend });
  },
  encode: (d, progress) => {
    if (d.format === 'mp3') {
      if (!lame) { importScripts('../../../vendor/lamejs/lame.min.js'); lame = self.lamejs; }
      return S.wav.mp3(lame, d.channels, d.rate, d.kbps || 192, d.gain || 1, progress);
    }
    return S.wav.wav(d.channels, d.rate, d.gain || 1);
  },
};
function need() { if (!song) throw new Error('No song was handed to the worker'); }

self.onmessage = async (e) => {
  const { id, type, data } = e.data || {};
  const job = jobs[type];
  if (!job) { self.postMessage({ id, type: 'error', message: 'Unknown job ' + type }); return; }   // i18n-ignore: a programming error, never shown
  let last = -1;
  const progress = (p) => { const v = Math.round(p * 100); if (v !== last) { last = v; self.postMessage({ id, type: 'progress', data: p }); } };
  try {
    const out = await job(data || {}, progress);
    const transfer = out instanceof Uint8Array ? [out.buffer] : out && typeof out === 'object' ? buffers(out) : [];
    self.postMessage({ id, type: 'done', data: out }, transfer);
  } catch (err) {
    self.postMessage({ id, type: 'error', message: (err && err.message) || String(err) });
  }
};
