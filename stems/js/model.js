/* Slop Stems: the stem model in the site's model index (aitools/model-registry.js, the one every on-device model uses), so it
 * is downloaded, checked and kept the same way: nothing is fetched until the person presses Download in the Get more dialog
 * (aitools/get-more.js), which names the model, its licence, its source and its size; each file must have its exact length
 * and SHA-256 before it is stored (aitools/models.js, IndexedDB "slop-aitools"); a cancel or a bad file stores nothing.
 * The model: Deezer's Spleeter 4 stems (vocals, drums, bass, other), four U-Nets of 9.8 M parameters, as the fp16 ONNX
 * export of Best-Practice/spleeter-4stems-onnx on Hugging Face, pinned to one revision. Weights MIT (Deezer), export
 * Apache-2.0 (from sherpa-onnx). Never committed: about 75 MB in four files of 18.8 MB.
 * Classic script, also a CommonJS module for the Node test of the entry. Page: SlopStems.model.
 *   ID, ENTRY, REVISION, FILES (stem → file name)
 *   install()             adds the entry to SlopAIModels (once)
 *   status() → 'installed' | 'needs-download' | 'unavailable'
 *   get() → Promise<boolean>   opens Get more; true once the model is stored, false when the dialog is closed
 *   files() → Promise<{ [file name]: ArrayBuffer }>   the four files, read from this device and checked again
 *   remove(), bytes() */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).model = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const ID = 'spleeter-4stems', REPO = 'Best-Practice/spleeter-4stems-onnx', REVISION = '486643021f18a4d057d282fff1d11b89a30e9887';
  const HF = 'https://huggingface.co/';
  const SIZES = {
    vocals: [19714141, 'db47148ab1c52709ce694893f532c91abfe3edc4d46238939570e036a22878ca'],
    drums: [19714140, '7ae4002e5633634674f74dc3356d5875b0da894d59ce0f60e844bb8f9cb8aa92'],
    bass: [19714139, 'ba4c4949a27222492cca49859901a873b4b71461dc48c7c5a51f93d31eb11f55'],
    other: [19714140, '3cc59116cb7195946ab9596d8ca25984d09c0f8a70db8cf85d063132f97bc61d'],
  };
  const FILES = {};
  for (const s of Object.keys(SIZES)) FILES[s] = s + '.fp16.onnx';
  const T = (k, en) => { const I = globalThis.SlopI18n; return I && I.has && I.has(k) ? I.t(k) : en; };
  const ENTRY = {
    id: ID, tool: 'stems', licence: 'Apache-2.0', upstream: 'https://github.com/deezer/spleeter', source: HF + REPO,
    files: Object.keys(SIZES).map((s) => ({ name: FILES[s], size: SIZES[s][0], sha256: SIZES[s][1], url: `${HF}${REPO}/resolve/${REVISION}/${FILES[s]}` })),
  };
  // the words the Get more dialog shows, in the page's language when they are asked for
  Object.defineProperty(ENTRY, 'name', { enumerable: true, get: () => T('stems.model.name', 'Spleeter 4 stems') });
  Object.defineProperty(ENTRY, 'arch', { enumerable: true, get: () => T('stems.model.arch', 'Four U-Nets (9.8 million parameters each) that hear the vocals, the drums, the bass and the rest of a song.') });
  Object.defineProperty(ENTRY, 'sourceNote', { enumerable: true, get: () => T('stems.model.source', 'Weights by Deezer (MIT), as the ONNX export of Best-Practice on Hugging Face (Apache-2.0).') });

  const R = () => root.SlopAIModels, M = () => root.SlopAIManager;
  function install() { const r = R(); if (r && !r.byId(ID)) r.add([ENTRY]); return !!r; }
  const bytes = () => ENTRY.files.reduce((n, f) => n + f.size, 0);
  async function status() {
    if (!install() || !M()) return 'unavailable';
    const s = await M().status(ID);
    return s === 'installed' ? 'installed' : 'needs-download';
  }
  function get() {
    install();
    return new Promise((resolve) => {
      const dlg = root.SlopAIGetMore && root.SlopAIGetMore.open(ID, { onInstalled: () => resolve(true), onClose: () => resolve(false) });
      if (!dlg) resolve(false);
    });
  }
  async function files() { install(); return M().readAll(ID); }
  async function remove() { install(); await M().remove(ID); }
  return { ID, ENTRY, REVISION, FILES, install, status, get, files, remove, bytes };
});
