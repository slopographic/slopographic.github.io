/* Slop AI quick prompts for Slop Translate (the format: shared/ai/quick/engine.js). Words: prompts.translate.* in shared/ai/i18n/<code>/office2.js.
 * The app gives the assistant both texts and the languages (SlopCmd.provide state, translate/js/commands.js). The shared
 * "Translate the selection" is left out: the app itself does that. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['translate'] = { skip: ['translate'], prompts: [
    { id: 'check', when: ['tools'] },
    { id: 'polish', when: ['tools'] },
    { id: 'tone', when: ['tools'], vars: [{ name: 'tone', kind: 'choice', options: 'tone' }] },
    { id: 'terms', when: ['tools'] },
    { id: 'idioms', when: ['tools'] },
    { id: 'summary', when: ['tools'] },
  ] };
})();
