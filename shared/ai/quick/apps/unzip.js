/* Slop AI quick prompts for Slop Unzip (the format: shared/ai/quick/engine.js). Words: prompts.unzip.* in shared/ai/i18n/<code>/media.js. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['unzip'] = { skip: ['write', 'translate'], prompts: [
    { id: 'inside', when: ['tools'] },
    { id: 'find', when: ['tools'], vars: [{ name: 'what', kind: 'text', hint: true }] },
    { id: 'to_zip', when: ['tools'] },
    { id: 'safe', when: ['tools'] },
    { id: 'readme', when: ['tools'] },
    { id: 'formats' },
  ] };
})();
