/* Slop AI quick prompts for Slop Speak (the format: shared/ai/quick/engine.js). Words: prompts.speak.* in shared/ai/i18n/<code>/media*.js. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['speak'] = { skip: ['understand'], prompts: [
    { id: 'script', vars: [{ name: 'topic', kind: 'text', hint: true }, { name: 'length', kind: 'choice', options: 'length' }] },
    { id: 'listen', when: ['tools'] },
    { id: 'summary', when: ['tools'] },
    { id: 'voice', when: ['tools'], vars: [{ name: 'what', kind: 'text', hint: true }] },
    { id: 'words', when: ['tools'] },
    { id: 'audio', when: ['tools'] },
  ] };
})();
