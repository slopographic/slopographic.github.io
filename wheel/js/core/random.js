/* Slop Wheel: fair randomness for every tool. Pure; UMD (window.SlopWheel.random in a page, module.exports in Node).
 * Every draw comes from 32-bit words of the browser's cryptographic generator (crypto.getRandomValues), with rejection
 * sampling so no outcome is likelier than another (no "% n" bias). Tests pass their own word source (seeded()).
 *   create(words?) → rng, where words() gives one unsigned 32-bit integer (default: crypto)
 *   rng.float()                     [0, 1) with 53 random bits
 *   rng.int(n)                      an integer in [0, n), n up to 2^53
 *   rng.range(min, max)             an integer in [min, max], both ends included
 *   rng.weighted(weights)           an index, each with the chance weight / sum (weights > 0)
 *   rng.shuffle(list)               a new array in random order (Fisher–Yates)
 *   rng.coins(n)                    n flips: ['heads' | 'tails']
 *   rng.dice(n, sides)              n rolls of a die with that many sides
 *   rng.numbers(min, max, count, { unique })   count integers in the range; unique: no number twice (an Error when
 *                                   the range has fewer numbers than asked, with .code 'too_few' and .n the range's size)
 *   rng.teams(items, { teams } | { size })     the items dealt into teams after a shuffle; sizes differ by one at most
 *   seeded(seed) → words            a small repeatable source (mulberry32) for tests and the assistant's checks
 *   teamCount(n, { teams, size })   how many teams n people make */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SlopWheel = root.SlopWheel || {}; root.SlopWheel.random = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (g) {
  'use strict';
  const TWO32 = 4294967296;
  /** The browser's generator, 256 words at a time. */
  function cryptoWords() {
    const C = g.crypto || (typeof globalThis !== 'undefined' && globalThis.crypto);
    if (!C || !C.getRandomValues) throw new Error('This browser has no secure random numbers');
    const buf = new Uint32Array(256);
    let i = buf.length;
    return () => { if (i >= buf.length) { C.getRandomValues(buf); i = 0; } return buf[i++]; };
  }
  function seeded(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let x = a;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return (x ^ (x >>> 14)) >>> 0;
    };
  }
  function teamCount(n, o) {
    if (!n) return 0;
    if (o && o.size) return Math.max(1, Math.ceil(n / Math.max(1, Math.floor(o.size))));
    return Math.max(1, Math.min(n, Math.floor((o && o.teams) || 2)));
  }

  function create(words) {
    const w = words || cryptoWords();
    const float = () => ((w() >>> 5) * 67108864 + (w() >>> 6)) / 9007199254740992;
    function int(n) {
      n = Math.floor(n);
      if (!(n >= 1)) throw new Error('int(n) needs n of 1 or more');
      if (n <= TWO32) {
        const lim = TWO32 - (TWO32 % n);   // the largest multiple of n that fits: words at or above it are drawn again
        let x;
        do x = w(); while (x >= lim);
        return x % n;
      }
      const lim = 9007199254740992 - (9007199254740992 % n);
      let x;
      do x = (w() >>> 11) * TWO32 + w(); while (x >= lim);
      return x % n;
    }
    const range = (min, max) => { const a = Math.ceil(Math.min(min, max)), b = Math.floor(Math.max(min, max)); return a + int(b - a + 1); };
    function weighted(weights) {
      const sum = weights.reduce((s, x) => s + (x > 0 ? x : 0), 0);
      if (!(sum > 0)) throw new Error('weighted() needs a weight above 0');
      // integers when every weight is a whole number (exact chances), else a float in [0, sum)
      const whole = weights.every((x) => Number.isInteger(x) || !(x > 0)) && sum <= 9007199254740992;
      let r = whole ? int(sum) : float() * sum;
      for (let i = 0; i < weights.length; i++) { const x = weights[i] > 0 ? weights[i] : 0; if (r < x) return i; r -= x; }
      for (let i = weights.length - 1; i >= 0; i--) if (weights[i] > 0) return i;   // float rounding at the very end
      return 0;
    }
    function shuffle(list) {
      const a = Array.from(list);
      for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); const x = a[i]; a[i] = a[j]; a[j] = x; }
      return a;
    }
    const coins = (n) => Array.from({ length: Math.max(1, Math.floor(n) || 1) }, () => (int(2) ? 'tails' : 'heads'));
    const dice = (n, sides) => Array.from({ length: Math.max(1, Math.floor(n) || 1) }, () => 1 + int(Math.max(2, Math.floor(sides) || 6)));
    function numbers(min, max, count, o = {}) {
      const a = Math.ceil(Math.min(min, max)), b = Math.floor(Math.max(min, max)), size = b - a + 1, k = Math.max(1, Math.floor(count) || 1);
      if (!(size >= 1)) { const e = new Error('There is no whole number in that range'); e.code = 'empty'; throw e; }
      if (!o.unique) return Array.from({ length: k }, () => a + int(size));
      if (k > size) { const e = new Error(`Only ${size} different numbers in that range`); e.code = 'too_few'; e.n = size; throw e; }
      if (size <= 200000) {   // a partial Fisher–Yates over the range itself: exact and fast
        const pool = new Map(), out = [];
        for (let i = 0; i < k; i++) {
          const j = i + int(size - i), vi = pool.has(i) ? pool.get(i) : i, vj = pool.has(j) ? pool.get(j) : j;
          pool.set(j, vi); out.push(a + vj);
        }
        return out;
      }
      const seen = new Set(), out = [];
      while (out.length < k) { const x = a + int(size); if (!seen.has(x)) { seen.add(x); out.push(x); } }
      return out;
    }
    function teams(items, o = {}) {
      const n = teamCount(items.length, o), out = Array.from({ length: n }, () => []);
      shuffle(items).forEach((x, i) => out[i % n].push(x));
      return out;
    }
    return { float, int, range, weighted, shuffle, coins, dice, numbers, teams };
  }
  return { create, seeded, teamCount };
});
