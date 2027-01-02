// Drawn pictures for printed pages: one call, any app. Vector shapes made here (no image files, no one else's artwork),
// a different picture each month, the same every time. Pure; also module.exports. window.SlopArt:
//   STYLES -> [{ id, corners }]       corners: the style can also dress the corners of a page
//   draw(page, style, box { x, y, w, h }, { month 1-12, seed, place 'banner' | 'corners' }) -> bool
// A banner is clipped to its box; corner dressing is drawn over the box given (usually the whole page).
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopArtShapes', './shapes.js'), need('SlopGarden', './garden.js'), need('SlopScenery', './scenery.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopArt = api;
})(typeof window !== 'undefined' ? window : globalThis, function (S, Garden, Scenery) {
  'use strict';
  const PAINT = { flowers: Garden.flowers, blossom: Garden.blossom, botanical: Garden.botanical, meadow: Garden.meadow,
    mountains: Scenery.mountains, sea: Scenery.sea, bauhaus: Scenery.bauhaus, night: Scenery.night };
  const CORNERS = ['flowers', 'blossom', 'botanical', 'meadow', 'night'];
  const STYLES = Object.keys(PAINT).map((id) => ({ id, corners: CORNERS.includes(id) }));

  function draw(page, style, box, opts = {}) {
    const paint = PAINT[style];
    if (!paint) return false;
    const month = Math.min(12, Math.max(1, opts.month || 1));
    const place = opts.place === 'corners' && CORNERS.includes(style) ? 'corners' : 'banner';
    const o = { month, place, rnd: S.random((opts.seed || 0) * 131 + month * 7 + style.length) };
    if (place === 'corners') paint(page, box, o);
    else page.clip(box.x, box.y, box.w, box.h, () => paint(page, box, o));
    return true;
  }

  return { STYLES, draw };
});
