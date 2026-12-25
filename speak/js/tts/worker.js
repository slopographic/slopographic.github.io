/* Slop Speak: the voice model's worker. ONNX Runtime Web (vendor/onnxruntime-web, WebAssembly, one thread: the site sends
 * no COOP/COEP headers) runs Kokoro-82M here, never on the page's main thread; the pronunciation (js/g2p) runs here too.
 * Where WebKit refuses ORT's 4 GB shared memory (iOS and iPadOS), the runtime is patched to a plain memory as the
 * background remover does it (shared/cutout/memory.js). The page may start several of these and give each a phrase.
 * Protocol (every message has an id): page → { id, type, data }, worker → { id, type: 'done' | 'error', data | message }.
 *   load     { files: { name: Blob } }       the model's files from the installer (speak/js/tts/models.js); the model's
 *                                            session starts with the first phrase, the pronunciation needs only the dictionaries
 *   speak    { text, voice, speed }          → { samples: Float32Array (24 kHz mono), phonemes } (transferred)
 *   phonemes { text, voice }                 → { phonemes, chunks }
 *   coverage { text, voice }                 → { words, known } (how much of the text the dictionaries know) */
/* global importScripts, SlopSpeakG2P, SlopCutoutMemory */
'use strict';
importScripts('../g2p/normalize.js', '../g2p/lexicon.js', '../g2p/rules.js', '../g2p/phonemize.js', '../../../shared/cutout/memory.js');

const VENDOR = new URL('../../../vendor/onnxruntime-web/', self.location.href).href;
const STYLE = 256;
let ortp = null, session = null, files = null;
const g2p = {}, voices = {};
const text = async (b) => new TextDecoder('utf-8').decode(await b.arrayBuffer());

/** ONNX Runtime, started once: the plain-memory glue and wasm where a shared memory cannot be made. */
function runtime() {
  if (!ortp) ortp = (async () => {
    const ort = await import(VENDOR + 'ort.wasm.min.mjs');
    const shared = SlopCutoutMemory.sharedMemoryOK(), glue = VENDOR + 'ort-wasm-simd-threaded.mjs', wasm = VENDOR + 'ort-wasm-simd-threaded.wasm';
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.logLevel = 'error';
    if (shared) ort.env.wasm.wasmPaths = { mjs: glue, wasm };
    else {
      const src = await (await fetch(glue)).text();
      ort.env.wasm.wasmPaths = { mjs: URL.createObjectURL(new Blob([SlopCutoutMemory.patchGlue(src)], { type: 'text/javascript' })), wasm };
      ort.env.wasm.wasmBinary = SlopCutoutMemory.patchWasm(await (await fetch(wasm)).arrayBuffer()).buffer;
    }
    return ort;
  })().catch((e) => { ortp = null; throw new Error('ONNX Runtime could not start: ' + (e && e.message)); });
  return ortp;
}

/** The model's files; the session is made when the first phrase is spoken (the pronunciation alone needs no model). */
function load(d) {
  files = d.files || {};
  return { ok: true, files: Object.keys(files).length };
}
async function model() {
  if (!session) {
    const f = files && files['model_quantized.onnx'];
    if (!f) throw new Error('The voice model is not loaded');
    const ort = await runtime();
    try { session = await ort.InferenceSession.create(new Uint8Array(await f.arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); }
    catch (e) { throw new Error(SlopCutoutMemory.isLowMemory(e) ? 'There is not enough memory on this device for the voice model. Close other tabs and try again.' : 'The voice model could not start: ' + ((e && e.message) || e)); }
  }
  return session;
}
/** The pronunciation for an accent, its dictionaries read the first time a voice of that accent speaks. */
async function speller(accent) {
  if (!g2p[accent]) {
    if (!files) throw new Error('The voice model is not loaded');
    const [gold, silver] = await Promise.all([text(files[accent + '_gold.json']), text(files[accent + '_silver.json'])]);
    g2p[accent] = SlopSpeakG2P.phonemize.create({ gold: JSON.parse(gold), silver: JSON.parse(silver), british: accent === 'gb' });
  }
  return g2p[accent];
}
const accentOf = (voice) => (/^b/.test(voice || '') ? 'gb' : 'us');
async function styles(voice) {
  if (!voices[voice]) {
    const f = files && files[voice + '.bin'];
    if (!f) throw new Error('Unknown voice ' + voice);
    voices[voice] = new Float32Array(await f.arrayBuffer());
  }
  return voices[voice];
}

async function speak(d) {
  const g = await speller(accentOf(d.voice)), table = await styles(d.voice), sess = await model(), ort = await runtime();
  const speed = Math.min(2, Math.max(0.5, Number(d.speed) || 1)), parts = [], rows = table.length / STYLE;
  const chunks = g.chunks(d.text);
  for (const c of chunks) {
    if (!c.ids.length) continue;
    const row = Math.min(c.ids.length, rows - 1) * STYLE;   // the style for a phrase of this many sounds
    const feeds = {
      input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...c.ids, 0].map(BigInt)), [1, c.ids.length + 2]),
      style: new ort.Tensor('float32', table.slice(row, row + STYLE), [1, STYLE]),
      speed: new ort.Tensor('float32', new Float32Array([speed]), [1]),
    };
    const out = await sess.run(feeds);
    parts.push(out[sess.outputNames[0]].data);
  }
  const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return { samples: all, phonemes: chunks.map((c) => c.phonemes).join(' '), transfer: [all.buffer] };
}

const handlers = {
  load: async (d) => load(d),
  speak,
  phonemes: async (d) => { const g = await speller(accentOf(d.voice)); const ch = g.chunks(d.text); return { phonemes: ch.map((c) => c.phonemes).join(' '), chunks: ch.length }; },
  coverage: async (d) => (await speller(accentOf(d.voice))).coverage(d.text),
};

self.onmessage = async (e) => {
  const { id, type, data } = e.data || {};
  const h = handlers[type];
  if (!h) { self.postMessage({ id, type: 'error', message: 'Unknown message ' + type }); return; }   // i18n-ignore: a developer error
  try {
    const out = await h(data || {});
    const transfer = (out && out.transfer) || [];
    if (out) delete out.transfer;
    self.postMessage({ id, type: 'done', data: out }, transfer);
  } catch (err) {
    self.postMessage({ id, type: 'error', message: (err && err.message) || String(err) });
  }
};
