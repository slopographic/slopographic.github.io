// The ready-made looks: each sets the artwork, colours, fonts and header together, and leaves the person's year, paper,
// countries, dates and pictures alone. Names are i18n keys 'calendar-maker.style.<id>'. Pure; also module.exports.
// window.CalPresets:  LIST -> [{ id, patch }]       match(design) -> the id of the look the design has now, or ''
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalPresets = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const look = (id, art, theme, titleFont, font, more) => ({ id, patch: Object.assign({ art, theme, titleFont, font, artPlace: 'banner', header: 'centered', accent: '' }, more) });
  const LIST = [
    look('birthflowers', 'flowers', 'blush', 'script', 'humanist'),
    look('blossom', 'blossom', 'rose', 'hand', 'humanist'),
    look('eucalyptus', 'botanical', 'sage', 'elegant', 'humanist'),
    look('meadow', 'meadow', 'forest', 'hand', 'modern'),
    look('garland', 'flowers', 'warm', 'script', 'serif', { artPlace: 'corners' }),
    look('mountains', 'mountains', 'nordic', 'editorial', 'modern'),
    look('sea', 'sea', 'nordic', 'elegant', 'modern'),
    look('bauhaus', 'bauhaus', 'clean', '', 'display', { header: 'classic' }),
    look('starry', 'night', 'night', 'elegant', 'modern'),
    look('lavender', 'botanical', 'lavender', 'script', 'serif', { artPlace: 'corners' }),
    look('minimal', '', 'clean', '', 'sans', { header: 'classic' }),
  ];
  const match = (design) => (LIST.find((l) => Object.entries(l.patch).every(([k, v]) => design[k] === v)) || { id: '' }).id;
  return { LIST, match };
});
