/* Slop AI quick prompts for the wheel and random picker (the format: shared/ai/quick/engine.js). Words: prompts.wheel.* in
 * shared/ai/i18n/<code>/creative2.js. No text selection here: the shared writing prompts are left out. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['wheel'] = { skip: ['understand', 'write', 'translate'], prompts: [
    { id: 'ideas', when: ['tools'], vars: [{ name: 'topic', kind: 'text', hint: true }, { name: 'n', kind: 'number', default: 8, min: 2, max: 30 }] },
    { id: 'spin', when: ['tools'] },
    { id: 'raffle', when: ['tools'], vars: [{ name: 'n', kind: 'number', default: 3, min: 1, max: 20 }] },
    { id: 'teams', when: ['tools'], vars: [{ name: 'n', kind: 'number', default: 2, min: 2, max: 20 }] },
    { id: 'decide', when: ['tools'] },
    { id: 'weights' },
    { id: 'fair' },
  ] };
})();
