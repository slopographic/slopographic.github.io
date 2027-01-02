/* Slop Wheel: the slices' colours, made from the theme's accent (--sl-accent) so the wheel belongs to every theme, light
 * and dark. Pure; UMD (window.SlopWheel.palette in a page, module.exports in Node).
 *   palette(accent, dark, n = 8) → [{ fill, ink }]   n colours: the accent's hue first, then hues 135° apart (neighbours
 *       never look alike), lightness alternating; ink is black or white text, whichever reads better, and every pair
 *       reaches 4.5:1 (WCAG AA for normal text): the fill is lightened or darkened until it does
 *   colourOf(i, count, n) → the palette index for slice i of count (the last slice never matches the first)
 *   contrast(a, b) → the WCAG ratio of two '#rrggbb' colours; hexToRgb, rgbToHex, hsl(h, s, l) → '#rrggbb' */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SlopWheel = root.SlopWheel || {}; root.SlopWheel.palette = api; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const BLACK = '#111111', WHITE = '#ffffff';
  function hexToRgb(hex) {
    let s = String(hex || '').trim().replace(/^#/, '');
    if (s.length === 3) s = s.split('').map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}/i.test(s)) return null;
    const n = parseInt(s.slice(0, 6), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  const rgbToHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  function hueOf(rgb) {
    const [r, g, b] = rgb.map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    return h < 0 ? h + 360 : h;
  }
  /** hsl → hex (h in degrees, s and l 0..1). */
  function hsl(h, s, l) {
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
  }
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  function contrast(a, b) { const x = lum(hexToRgb(a)), y = lum(hexToRgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /** The fill and its ink, the fill moved in lightness until the ink reads at 4.5:1. */
  function pair(h, s, l) {
    let fill = hsl(h, s, l);
    const black = contrast(fill, BLACK) >= contrast(fill, WHITE);
    for (let i = 0; i < 40 && contrast(fill, black ? BLACK : WHITE) < 4.5; i++) { l = Math.max(0, Math.min(1, l + (black ? 0.015 : -0.015))); fill = hsl(h, s, l); }
    return { fill, ink: black ? BLACK : WHITE };
  }
  function palette(accent, dark, n = 8) {
    const rgb = hexToRgb(accent) || [212, 255, 58], h0 = hueOf(rgb), out = [];
    const s = dark ? 0.62 : 0.68, L = dark ? [0.56, 0.68] : [0.62, 0.74];
    for (let i = 0; i < n; i++) out.push(pair((h0 + i * 135) % 360, s, L[i % 2]));
    return out;
  }
  function colourOf(i, count, n) {
    if (n < 3) return i % n;
    if (count > 1 && i === count - 1 && (count - 1) % n === 0) return 1;   // would match slice 0 beside it
    return i % n;
  }
  return { palette, colourOf, contrast, hexToRgb, rgbToHex, hsl, BLACK, WHITE };
});
