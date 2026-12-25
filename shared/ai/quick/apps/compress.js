/* Slop AI quick prompts for Slop Compress (the format: shared/ai/quick/engine.js). Words: prompts.compress.* in
 * shared/ai/i18n/<code>/creative2.js. No text selection here: the shared writing prompts are left out. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['compress'] = { skip: ['understand', 'write', 'translate'], prompts: [
    { id: 'web', when: ['tools'] },
    { id: 'limit', when: ['tools'], vars: [{ name: 'kb', kind: 'number', default: 200, min: 10, max: 20000 }] },
    { id: 'png', when: ['tools'] },
    { id: 'private', when: ['tools'] },
    { id: 'email', when: ['tools'] },
    { id: 'which', vars: [{ name: 'topic', kind: 'text', hint: true }] },
  ] };
})();
