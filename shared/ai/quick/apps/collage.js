/* Slop AI quick prompts for the collage maker (the format: shared/ai/quick/engine.js). Words: prompts.collage.* in
 * shared/ai/i18n/<code>/creative2.js. No text selection here: the shared writing prompts are left out. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['collage'] = { skip: ['understand', 'write', 'translate'], prompts: [
    { id: 'layout', when: ['tools'] },
    { id: 'instagram', when: ['tools'] },
    { id: 'print', when: ['tools'] },
    { id: 'captions', when: ['tools'], vars: [{ name: 'topic', kind: 'text', hint: true }] },
    { id: 'colours', when: ['tools'] },
    { id: 'shuffle', when: ['tools'] },
    { id: 'tips' },
  ] };
})();
