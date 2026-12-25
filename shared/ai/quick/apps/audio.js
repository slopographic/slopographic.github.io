/* Slop AI quick prompts for Slop Audio (the format: shared/ai/quick/engine.js). Words: prompts.audio.* in shared/ai/i18n/<code>/media.js. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['audio'] = { skip: ['understand', 'translate'], prompts: [
    { id: 'clean', when: ['tools'] },
    { id: 'ringtone', when: ['tools'], vars: [{ name: 'part', kind: 'text', hint: true }] },
    { id: 'join', when: ['tools'] },
    { id: 'practice', when: ['tools'], vars: [{ name: 'speed', kind: 'text', hint: true }] },
    { id: 'louder', when: ['tools'] },
    { id: 'format', vars: [{ name: 'use', kind: 'text', hint: true }] },
  ] };
})();
