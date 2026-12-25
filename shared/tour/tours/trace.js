/* SlopTour: Slop Trace. Targets are ids in trace/index.html (the panel's are made at boot). The words are keys in
 * trace/i18n (trace.tour.title, trace.tour.<step>_title and _text), read when the tour shows them (shared/tour/HANDOFF.md). */
SlopTour.define({
  app: 'trace',
  steps: [
    { id: 'open', target: '#tr-drop' },
    { id: 'start', target: '#tr-panel' },
    { id: 'trace', target: '#tr-panel' },
    { id: 'shape', target: '#tr-panel' },
    { id: 'view', target: '#tr-view' },
    { id: 'save', target: '#tr-panel' },
  ],
});
