/* Slop AI quick prompts for Slop Text (the format: shared/ai/quick/engine.js). Words: prompts.text.* in shared/ai/i18n/<code>/office2.js. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['text'] = { skip: ['quiz'], prompts: [
    { id: 'shorten', when: ['tools'], vars: [{ name: 'words', kind: 'number', default: 150, min: 10, max: 5000 }] },
    { id: 'plain', when: ['tools'] },
    { id: 'proofread_all', when: ['tools'] },
    { id: 'keywords', when: ['tools'] },
    { id: 'titles', when: ['tools'] },
    { id: 'tidy_list', when: ['tools'] },
    { id: 'fit', when: ['tools'], vars: [{ name: 'chars', kind: 'number', default: 280, min: 20, max: 100000 }] },
  ] };
})();
