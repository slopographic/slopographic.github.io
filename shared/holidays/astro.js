// Easter, moon phases and the seasons, worked out on the device (no tables, no network). Pure; also module.exports.
// Methods: the anonymous Gregorian computus and the Julian one for Easter; Jean Meeus, "Astronomical Algorithms",
// chapter 49 (phases of the moon: within a minute) and chapter 27 (equinoxes and solstices,
// mean values with the periodic terms: within a few minutes). A phase or season is an instant; its date depends on the
// time zone it is read in. window.SlopAstro:
//   easter(year) -> 'YYYY-MM-DD'           orthodoxEaster(year) -> 'YYYY-MM-DD' (Julian computus, on the Gregorian calendar)
//   moonPhases(fromMs, toMs) -> [{ time, phase }]   phase 0 new, 1 first quarter, 2 full, 3 last quarter
//   seasons(year) -> [{ time, season }]             season 0 March equinox, 1 June solstice, 2 September, 3 December
//   dateIn(ms, timeZone) -> 'YYYY-MM-DD'
(function (root, factory) {
  const api = factory(root.SlopDates || (typeof require === 'function' ? require('../calendar/grid.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopAstro = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D) {
  'use strict';
  const RAD = Math.PI / 180;
  const sin = (d) => Math.sin(d * RAD), cos = (d) => Math.cos(d * RAD);

  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return D.key(y, month, day);
  }
  function orthodoxEaster(y) {
    const d = (19 * (y % 19) + 15) % 30, e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7;
    const month = Math.floor((d + e + 114) / 31), day = ((d + e + 114) % 31) + 1;
    const shift = Math.floor(y / 100) - Math.floor(y / 400) - 2;   // Julian to Gregorian (13 days from 1900 to 2099)
    return D.add(D.key(y, month, day), shift);
  }

  const jdToMs = (jde) => (jde - 2440587.5) * 86400000;
  /** Seconds that terrestrial time runs ahead of UTC (about right for this century). */
  const deltaT = (y) => 69 + 0.3 * (y - 2026);
  const msFromJde = (jde, y) => jdToMs(jde) - deltaT(y) * 1000;

  // [coefficient, multiple of M, of M', of F, power of E]
  const NEW = [[-0.4072, 0, 1, 0, 0], [0.17241, 1, 0, 0, 1], [0.01608, 0, 2, 0, 0], [0.01039, 0, 0, 2, 0], [0.00739, -1, 1, 0, 1],
    [-0.00514, 1, 1, 0, 1], [0.00208, 2, 0, 0, 2], [-0.00111, 0, 1, -2, 0], [-0.00057, 0, 1, 2, 0], [0.00056, 1, 2, 0, 1],
    [-0.00042, 0, 3, 0, 0], [0.00042, 1, 0, 2, 1], [0.00038, 1, 0, -2, 1], [-0.00024, -1, 2, 0, 1], [-0.00007, 2, 1, 0, 0],
    [0.00004, 0, 2, -2, 0], [0.00004, 3, 0, 0, 0], [0.00003, 1, 1, -2, 0], [0.00003, 0, 2, 2, 0], [-0.00003, 1, 1, 2, 0],
    [0.00003, -1, 1, 2, 0], [-0.00002, -1, 1, -2, 0], [-0.00002, 1, 3, 0, 0], [0.00002, 0, 4, 0, 0]];
  const FULL = [[-0.40614, 0, 1, 0, 0], [0.17302, 1, 0, 0, 1], [0.01614, 0, 2, 0, 0], [0.01043, 0, 0, 2, 0], [0.00734, -1, 1, 0, 1],
    [-0.00515, 1, 1, 0, 1], [0.00209, 2, 0, 0, 2], [-0.00111, 0, 1, -2, 0], [-0.00057, 0, 1, 2, 0], [0.00056, 1, 2, 0, 1],
    [-0.00042, 0, 3, 0, 0], [0.00042, 1, 0, 2, 1], [0.00038, 1, 0, -2, 1], [-0.00024, -1, 2, 0, 1]];
  const QUARTER = [[-0.62801, 0, 1, 0, 0], [0.17172, 1, 0, 0, 1], [-0.01183, 1, 1, 0, 1], [0.00862, 0, 2, 0, 0], [0.00804, 0, 0, 2, 0],
    [0.00454, -1, 1, 0, 1], [0.00204, 2, 0, 0, 2], [-0.0018, 0, 1, -2, 0], [-0.0007, 0, 1, 2, 0], [-0.0004, 0, 3, 0, 0],
    [-0.00034, -1, 2, 0, 1], [0.00032, 1, 0, 2, 1], [0.00032, 1, 0, -2, 1], [-0.00028, 2, 1, 0, 2]];

  // the planetary terms of chapter 49: [start, step per lunation, coefficient]
  const PLANETS = [[299.77, 0.107408, 0.000325], [251.88, 0.016321, 0.000165], [251.83, 26.651886, 0.000164], [349.42, 36.412478, 0.000126],
    [84.66, 18.206239, 0.00011], [141.74, 53.303771, 0.000062], [207.14, 2.453732, 0.00006], [154.84, 7.30686, 0.000056], [34.52, 27.261239, 0.000047],
    [207.19, 0.121824, 0.000042], [291.34, 1.844379, 0.00004], [161.72, 24.198154, 0.000037], [239.56, 25.513099, 0.000035], [331.55, 3.592518, 0.000023]];

  /** The instant of lunation k (k an integer plus 0, .25, .5 or .75 for the four phases). */
  function phaseTime(k) {
    const T = k / 1236.85, phase = Math.round((k - Math.floor(k)) * 4) % 4;
    let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T * T * T;
    const E = 1 - 0.002516 * T - 0.0000074 * T * T;
    const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T;
    const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T;
    const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T;
    const terms = phase === 0 ? NEW : phase === 2 ? FULL : QUARTER;
    for (const [c, m, mp, f, e] of terms) jde += c * Math.pow(E, e) * sin(m * M + mp * Mp + f * F);
    jde += -0.00017 * sin(124.7746 - 1.56375588 * k + 0.0020672 * T * T);
    for (const [a, step, c] of PLANETS) jde += c * sin(a + step * k - (step === 0.107408 ? 0.009173 * T * T : 0));
    if (phase === 1 || phase === 3) {
      const W = 0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(Mp) - 0.00002 * cos(Mp - M) + 0.00002 * cos(Mp + M) + 0.00002 * cos(2 * F);
      jde += phase === 1 ? W : -W;
    }
    return { time: msFromJde(jde, 2000 + T * 100), phase };
  }

  function moonPhases(fromMs, toMs) {
    const year = 1970 + fromMs / (365.2425 * 86400000);
    let k = Math.floor((year - 2000) * 12.3685) - 1;
    const out = [];
    for (let i = 0; ; i++) {
      const p = phaseTime(k + i / 4);
      if (p.time > toMs) return out;
      if (p.time >= fromMs) out.push(p);
    }
  }

  // Meeus table 27.B (years 1000 to 3000) and 27.C
  const MEAN = [[2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057], [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
    [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078], [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032]];
  const TERMS = [[485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112],
    [156, 73.14, 45036.886], [136, 171.52, 22518.443], [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513],
    [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226], [45, 247.54, 29929.562], [44, 325.15, 31555.956],
    [29, 60.93, 4443.417], [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921],
    [12, 95.39, 14577.848], [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074]];
  function seasons(year) {
    const Y = (year - 2000) / 1000;
    return MEAN.map((c, season) => {
      const j0 = c[0] + c[1] * Y + c[2] * Y * Y + c[3] * Y ** 3 + c[4] * Y ** 4;
      const T = (j0 - 2451545) / 36525, W = 35999.373 * T - 2.47;
      const dl = 1 + 0.0334 * cos(W) + 0.0007 * cos(2 * W);
      const S = TERMS.reduce((s, [a, b, d]) => s + a * cos(b + d * T), 0);
      return { time: msFromJde(j0 + (0.00001 * S) / dl, year), season };
    });
  }

  const fmts = new Map();
  function dateIn(ms, timeZone) {
    const tz = timeZone || 'UTC';
    if (!fmts.has(tz)) fmts.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }));
    const p = {};
    for (const x of fmts.get(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
    return `${p.year}-${p.month}-${p.day}`;
  }

  return { easter, orthodoxEaster, moonPhases, seasons, dateIn };
});
