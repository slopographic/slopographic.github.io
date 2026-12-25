/* Slop Stems worker: ONNX Runtime Web for the stem model (vendor/onnxruntime-web). WebGPU when this browser has a GPU adapter
 * (the full build, ort.min.mjs), else WebAssembly (ort.wasm.min.mjs, half the download); one thread, since the site sends no
 * COOP/COEP headers and so has no SharedArrayBuffer. Where WebKit refuses ORT's 4 GB shared memory (iOS 16 and 17) the glue
 * and the wasm are patched in memory to a plain one, with Slop Isolate's patch (shared/cutout/memory.js). A model that
 * WebGPU cannot run falls back to WebAssembly. Classic script for worker.js (importScripts after memory.js).
 *   self.SlopStemsOrt.open(files, { gpu }) → Promise<{ backend: 'webgpu' | 'wasm', run(name, x, dims) → Promise<Float32Array> }>
 *     files: { name: ArrayBuffer }; gpu: false keeps to WebAssembly (the page's choice) */
(function (root) {
  'use strict';
  const BASE = new URL('../../../vendor/onnxruntime-web/', root.location.href).href;
  const MEM = root.SlopCutoutMemory;

  /** A real GPU: a software adapter (SwiftShader, a fallback adapter) is slower than WebAssembly, so it counts as none. */
  async function gpuOK() {
    try {
      const a = root.navigator && root.navigator.gpu && (await root.navigator.gpu.requestAdapter());   // compat-ok: WebGPU only where navigator.gpu exists; WebAssembly otherwise
      const info = (a && a.info) || {};
      return !!a && !a.isFallbackAdapter && !info.isFallbackAdapter && !/swiftshader|llvmpipe|software/i.test(`${info.architecture || ''} ${info.description || ''} ${info.device || ''}`);
    } catch (e) { return false; }
  }
  async function text(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('The AI engine could not load (' + r.status + ')');
    return r.text();
  }
  /** ONNX Runtime with its WebAssembly set up; the plain-memory glue and binary where a shared memory cannot be made. */
  async function start(gpu) {
    const js = gpu ? 'ort.min.mjs' : 'ort.wasm.min.mjs', glue = gpu ? 'ort-wasm-simd-threaded.jsep.mjs' : 'ort-wasm-simd-threaded.mjs';
    const wasm = gpu ? 'ort-wasm-simd-threaded.jsep.wasm' : 'ort-wasm-simd-threaded.wasm';
    const ort = await import(BASE + js);
    const shared = !MEM || MEM.sharedMemoryOK();
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.logLevel = 'error';
    const mjs = shared ? BASE + glue : URL.createObjectURL(new Blob([MEM.patchGlue(await text(BASE + glue))], { type: 'text/javascript' }));
    ort.env.wasm.wasmPaths = { mjs, wasm: BASE + wasm };
    if (!shared) {
      const r = await fetch(BASE + wasm);
      if (!r.ok) throw new Error('The AI engine could not load (' + r.status + ')');
      ort.env.wasm.wasmBinary = MEM.patchWasm(await r.arrayBuffer()).buffer;
    }
    return ort;
  }

  async function open(files, o = {}) {
    const gpu = o.gpu !== false && (await gpuOK());
    const ort = await start(gpu), sessions = {};
    let backend = gpu ? 'webgpu' : 'wasm';
    for (const name of Object.keys(files)) {
      const bytes = new Uint8Array(files[name]);
      let s = null;
      if (backend === 'webgpu') {
        try { s = await ort.InferenceSession.create(bytes, { executionProviders: ['webgpu', 'wasm'], graphOptimizationLevel: 'all' }); }
        catch (e) { console.warn('Slop Stems: WebGPU could not run the model, using WebAssembly', e); backend = 'wasm'; }
      }
      if (!s) s = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      sessions[name] = s;
    }
    async function run(name, x, dims) {
      const s = sessions[name];
      if (!s) throw new Error('The stem model has no part ' + name);
      const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, dims) });
      const y = out[s.outputNames[0]];
      const data = y.data instanceof Float32Array ? y.data : await y.getData();
      return data;
    }
    return { backend, run };
  }
  root.SlopStemsOrt = { open, gpuOK };
})(self);
