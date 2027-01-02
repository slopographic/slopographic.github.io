/* Slop AI quick prompts for Slop Calendar Maker (the format: shared/ai/quick/engine.js). Words: prompts.calendar_maker.* in
 * shared/ai/i18n/<code>/creative.js. No text selection here: the shared writing prompts are left out. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['calendar-maker'] = { skip: ['understand', 'write', 'translate'], prompts: [
    { id: 'family', when: ['tools'] },
    { id: 'school', when: ['tools'] },
    { id: 'poster', when: ['tools'] },
    { id: 'holidays', when: ['tools'] },
    { id: 'birthdays', when: ['tools'] },
    { id: 'explain' },
  ] };
})();
