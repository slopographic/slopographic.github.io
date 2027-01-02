// Paper sizes in millimetres, for every app that lays out printed pages. Portrait as listed (width, height). Pure; also
// module.exports. window.SlopPaper:
//   SIZES -> { id: [w, h] }     NAMES -> { id: 'A4', … } (names that need no translating)
//   size(id, orientation, custom) -> { w, h }   orientation 'portrait' | 'landscape'; id 'custom' takes custom { w, h }
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopPaper = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const SIZES = {
    A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841], A5: [148, 210], A6: [105, 148],
    letter: [215.9, 279.4], legal: [215.9, 355.6], tabloid: [279.4, 431.8],
    '4x6': [101.6, 152.4], '5x7': [127, 177.8], '8x10': [203.2, 254], sq210: [210, 210], sq12: [304.8, 304.8],
    slim: [210, 420], family: [220, 430],   // the tall kitchen-wall formats
    card: [55, 85], bookmark: [55, 180],
  };
  const NAMES = { A4: 'A4', A3: 'A3', A2: 'A2', A1: 'A1', A5: 'A5', A6: 'A6', letter: 'Letter', legal: 'Legal', tabloid: 'Tabloid 11×17″',
    '4x6': '4×6″', '5x7': '5×7″', '8x10': '8×10″', sq210: '210×210 mm', sq12: '12×12″', slim: '210×420 mm', family: '220×430 mm' };
  const limit = (v, fallback) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(2000, Math.max(30, n)) : fallback; };

  function size(id, orientation, custom) {
    const base = id === 'custom' ? [limit(custom && custom.w, 210), limit(custom && custom.h, 297)] : SIZES[id] || SIZES.A4;
    const [short, long] = base[0] <= base[1] ? base : [base[1], base[0]];
    return orientation === 'landscape' ? { w: long, h: short } : { w: short, h: long };
  }

  return { SIZES, NAMES, size };
});
