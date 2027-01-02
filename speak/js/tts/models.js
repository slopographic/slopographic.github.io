/* Slop Speak: the voice model that makes audio files on this device, as an entry of the site's model index
 * (aitools/model-registry.js, window.SlopAIModels: licence, files, sizes and SHA-256, the hosts allowed), so the one
 * installer (aitools/models.js, SlopAIManager) downloads it after the person agrees, checks every file and keeps it in
 * IndexedDB, and Settings › Storage counts it with the other AI models. Nothing is in the repository: every file comes
 * from Hugging Face, pinned to a revision.
 *   Kokoro-82M v1.0 (hexgrad, Apache-2.0): the 8-bit ONNX export by onnx-community, six of its voices, and the misaki
 *   pronunciation dictionaries (hexgrad/misaki, Apache-2.0) that its phonemes come from (js/g2p/lexicon.js).
 * Pure data; a Node test loads it (module.exports). Classic script after model-registry.js: SlopSpeakModels, and the model
 * added to SlopAIModels. See speak/HANDOFF.md. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopSpeakModels = api;
  if (root.SlopAIModels && root.SlopAIModels.add) root.SlopAIModels.add(api.MODELS);
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const HF = 'https://huggingface.co/';
  const KOKORO = HF + 'onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/';
  const MISAKI = HF + 'datasets/hexgrad/misaki/resolve/7a6093fd11124188077f2dc16397cc465466d59a/';
  const ID = 'kokoro-82m';
  /** The voices offered (Kokoro's best graded ones in each accent): accent 'us' or 'gb', gender 'f' or 'm'. */
  const VOICES = [
    { id: 'af_heart', name: 'Heart', accent: 'us', gender: 'f', sha256: 'd583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b' },   // i18n-ignore: the voice's own name
    { id: 'af_bella', name: 'Bella', accent: 'us', gender: 'f', sha256: 'f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b' },   // i18n-ignore: the voice's own name
    { id: 'am_michael', name: 'Michael', accent: 'us', gender: 'm', sha256: '1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1' },   // i18n-ignore: the voice's own name
    { id: 'am_fenrir', name: 'Fenrir', accent: 'us', gender: 'm', sha256: 'c27989f741f7ee34d273a39d8a595cc0837d35f5ced9a29b7cc162614616df43' },   // i18n-ignore: the voice's own name
    { id: 'bf_emma', name: 'Emma', accent: 'gb', gender: 'f', sha256: '669fe0647f9dd04fcab92f1439a40eeb4c8b4ab1f82e4996fe3d918ce4a63b73' },   // i18n-ignore: the voice's own name
    { id: 'bm_george', name: 'George', accent: 'gb', gender: 'm', sha256: 'c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc' },   // i18n-ignore: the voice's own name
  ];
  const DICTS = [
    { name: 'us_gold.json', size: 3001196, sha256: '8507f89840f0813b10cf584740942f58e9cc9ad3660e24088b442ab0a6b126be' },
    { name: 'us_silver.json', size: 3105352, sha256: 'ea0e1abca0c9b18fb0d3402034633a337154a3153e9a9f49f97d668c908e140c' },
    { name: 'gb_gold.json', size: 2841062, sha256: '090cdecbe6bda9516a2cdc21563d62def0b91f5b55ea74fe6ef729eef682785f' },
    { name: 'gb_silver.json', size: 3677750, sha256: 'cb8655f5e614e6306146e0da1bf93522ac542ebd39dcd9892afcf51c9aa52e1a' },
  ];
  const ONNX = 'model_quantized.onnx';
  const T = (k, v) => (globalThis.SlopI18n ? globalThis.SlopI18n.t(k, v) : k);
  const MODEL = {
    id: ID, tool: 'tts', licence: 'Apache-2.0', upstream: HF + 'hexgrad/Kokoro-82M', source: HF + 'onnx-community/Kokoro-82M-v1.0-ONNX',
    maker: 'hexgrad', params: '82M', languages: ['en'], speed: 3, accuracy: 5,
    get name() { return 'Kokoro 82M'; },   // i18n-ignore: the model's own name
    get arch() { return T('speak.model.arch'); },
    get sourceNote() { return T('speak.model.source'); },
    get note() { return T('speak.model.note'); },
    files: [{ name: ONNX, size: 92361116, sha256: 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478', url: KOKORO + 'onnx/' + ONNX }]
      .concat(VOICES.map((v) => ({ name: v.id + '.bin', size: 522240, sha256: v.sha256, url: KOKORO + 'voices/' + v.id + '.bin' })))
      .concat(DICTS.map((d) => Object.assign({ url: MISAKI + d.name }, d))),
  };
  const RATE = 24000;
  const voice = (id) => VOICES.find((v) => v.id === id) || null;
  return { ID, MODEL, MODELS: [MODEL], VOICES, ONNX, RATE, voice, DEFAULT_VOICE: 'af_heart' };
});
