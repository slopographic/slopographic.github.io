/* Slop AI quick prompts for Slop Diagram (the format: shared/ai/quick/engine.js). Words: prompts.diagram.* in
 * shared/ai/i18n/<code>/creative2.js. No text selection here: the shared writing prompts are left out. */
(function () {
  'use strict';
  const K = (window.SlopAIKit = window.SlopAIKit || {}), L = (K.quickLists = K.quickLists || {});
  L['diagram'] = { skip: ['understand', 'write', 'translate'], prompts: [
    { id: 'process', when: ['tools'], vars: [{ name: 'process', kind: 'text', hint: true }] },
    { id: 'explain', when: ['tools'] },
    { id: 'missing', when: ['tools'] },
    { id: 'tidy', when: ['tools'] },
    { id: 'colour', when: ['tools'] },
    { id: 'mermaid', when: ['tools'] },
  ] };
})();
