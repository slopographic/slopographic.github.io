/* Slop AI quick prompts for Slop Stems (the format: shared/ai/quick/engine.js). Words: prompts.stems.* in shared/ai/i18n/<code>/creative2.js. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['stems'] = { skip: ['understand', 'write', 'translate'], prompts: [
    { id: 'karaoke', when: ['tools'] },
    { id: 'acapella', when: ['tools'] },
    { id: 'practice', when: ['tools'], vars: [{ name: 'part', kind: 'choice', options: ['drums', 'bass', 'vocals', 'other'] }] },
    { id: 'dj', when: ['tools'] },
    { id: 'mashup', when: ['tools'] },
    { id: 'better', when: ['tools'] },
  ] };
})();
