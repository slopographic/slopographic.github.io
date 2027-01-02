/* Slop AI quick prompts for Slop Trace (the format: shared/ai/quick/engine.js). Words: prompts.trace.* in
 * shared/ai/i18n/<code>/creative2.js. No text selection here: the shared writing prompts are left out. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['trace'] = { skip: ['understand', 'write', 'translate'], prompts: [
    { id: 'logo', when: ['tools'] },
    { id: 'clean_scan', when: ['tools'] },
    { id: 'transparent', when: ['tools'] },
    { id: 'fewer_nodes', when: ['tools'] },
    { id: 'colors', when: ['tools'], vars: [{ name: 'n', kind: 'number', default: 4, min: 2, max: 16 }] },
    { id: 'to_vector', when: ['tools'] },
    { id: 'explain' },
  ] };
})();
