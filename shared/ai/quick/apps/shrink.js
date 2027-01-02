/* Slop AI quick prompts for Slop Shrink (the format: shared/ai/quick/engine.js). Words: prompts.shrink.* in
 * shared/ai/i18n/<code>/media.js. No text selection here: the shared writing prompts are left out. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['shrink'] = { skip: ['understand', 'write', 'translate'], prompts: [
    { id: 'discord', when: ['tools'] },
    { id: 'email', when: ['tools'] },
    { id: 'goal', when: ['tools'], vars: [{ name: 'mb', kind: 'number', default: 10, min: 1, max: 4000 }] },
    { id: 'settings', when: ['tools'] },
    { id: 'all', when: ['tools'] },
    { id: 'explain' },
  ] };
})();
