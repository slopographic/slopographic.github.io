/* Slop Speak: English text made speakable before the pronunciation step (lexicon.js): numbers, money, percentages,
 * ordinals, years, times, symbols, common abbreviations and web addresses become words. Only the voice model's path uses it
 * (the device voices read numbers themselves, in their own language). Pure, Node-tested (tests/node/speak-g2p.test.mjs).
 * Classic script for the page and the worker (SlopSpeakG2P.normalize); also a CommonJS module.
 *   cardinal(n)      123 → 'one hundred twenty-three' (up to the trillions; negative numbers say minus)
 *   ordinal(n)       21 → 'twenty-first'
 *   year(n)          1984 → 'nineteen eighty-four', 2005 → 'two thousand five', 2026 → 'twenty twenty-six'
 *   digits(s)        '0712' → 'zero seven one two'
 *   expand(text)     the whole text with every number and symbol in words */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopSpeakG2P = root.SlopSpeakG2P || {}).normalize = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
    'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const SCALES = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];
  const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

  function under100(n) {
    if (n < 20) return ONES[n];
    return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
  }
  function under1000(n) {
    const h = Math.floor(n / 100), r = n % 100;
    return (h ? ONES[h] + ' hundred' + (r ? ' ' : '') : '') + (r || !h ? under100(r) : '');
  }
  function cardinal(n) {
    n = Math.trunc(Number(n));
    if (!isFinite(n)) return '';
    if (n < 0) return 'minus ' + cardinal(-n);
    if (n >= 1e15) return digits(String(n));
    if (n < 1000) return under1000(n);
    const out = [];
    for (const [v, w] of SCALES) if (n >= v) { out.push(under1000(Math.floor(n / v)) + ' ' + w); n %= v; }
    if (n) out.push(under1000(n));
    return out.join(' ');
  }
  function ordinal(n) {
    const w = cardinal(n), m = /([a-z]+)$/.exec(w), last = m[1];
    const o = ORD[last] || (last.endsWith('y') ? last.slice(0, -1) + 'ieth' : last + 'th');
    return w.slice(0, -last.length) + o;
  }
  function year(n) {
    n = Number(n);
    if (n >= 2000 && n < 2010) return cardinal(n);
    if (n % 100 === 0 && n % 1000 !== 0 && n < 10000) return cardinal(n / 100) + ' hundred';
    if (n >= 1100 && n < 10000) { const r = n % 100; return cardinal(Math.floor(n / 100)) + ' ' + (r < 10 ? 'oh ' + ONES[r] : under100(r)); }
    return cardinal(n);
  }
  const digits = (s) => String(s).replace(/\D/g, '').split('').map((d) => ONES[+d]).join(' ');

  /** A number as written ('1,234.5', '3.14', '007'): its words. */
  function number(s) {
    const clean = s.replace(/,/g, ''), [int, frac] = clean.split('.');
    if (/^0\d/.test(int) && !frac) return digits(int);
    let w = int.length > 15 ? digits(int) : cardinal(int || '0');
    if (frac !== undefined && frac !== '') w += ' point ' + digits(frac);
    return w;
  }
  const MONEY = { $: ['dollar', 'dollars', 'cent', 'cents'], '£': ['pound', 'pounds', 'penny', 'pence'], '€': ['euro', 'euros', 'cent', 'cents'], '¥': ['yen', 'yen', '', ''] };
  function money(sym, amount) {
    const [u1, uN, c1, cN] = MONEY[sym], clean = amount.replace(/,/g, ''), [int, frac = ''] = clean.split('.');
    const whole = Number(int || 0), cents = frac && c1 ? Math.round(Number('0.' + frac) * 100) : 0;
    const parts = [];
    if (whole || !cents) parts.push(cardinal(whole) + ' ' + (whole === 1 ? u1 : uN));
    if (cents) parts.push(cardinal(cents) + ' ' + (cents === 1 ? c1 : cN));
    return parts.join(' and ');
  }
  function time(h, m, suffix) {
    const hh = Number(h), mm = Number(m);
    let w = cardinal(hh) + (mm === 0 ? (suffix ? '' : " o'clock") : ' ' + (mm < 10 ? 'oh ' + ONES[mm] : under100(mm)));
    if (suffix) w += ' ' + suffix.replace(/\./g, '').toUpperCase().split('').join(' ');
    return w;
  }
  const NUM = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?';   // 1,234,567.89 or 1234.5 (not a list such as 1,2,3)
  const FRACTIONS = { '1/2': 'one half', '1/3': 'one third', '2/3': 'two thirds', '1/4': 'one quarter', '3/4': 'three quarters' };
  // Abbreviations read as words (a period after them does not end the sentence: core/sentences.js knows the same list).
  const ABBR = { 'Mr.': 'Mister', 'Mrs.': 'Missus', 'Ms.': 'Miz', 'Dr.': 'Doctor', 'Prof.': 'Professor', 'Mt.': 'Mount',
    'Jr.': 'Junior', 'Sr.': 'Senior', 'vs.': 'versus', 'etc.': 'et cetera', 'e.g.': 'for example', 'i.e.': 'that is', 'approx.': 'approximately',
    'Inc.': 'Incorporated', 'Ltd.': 'Limited', 'Co.': 'Company', 'Fig.': 'Figure', 'Jan.': 'January', 'Feb.': 'February', 'Aug.': 'August',
    'Sept.': 'September', 'Oct.': 'October', 'Nov.': 'November', 'Dec.': 'December' };
  const SYMBOLS = { '&': ' and ', '+': ' plus ', '=': ' equals ', '@': ' at ', '%': ' percent', '°': ' degrees', '×': ' times ', '÷': ' divided by ',
    '~': ' about ', '#': ' ', '§': ' section ', '©': ' copyright ', '®': '', '™': '', '<': ' less than ', '>': ' more than ', '*': ' ', '_': ' ', '|': ', ', '/': ' slash ', '\\': ' ' };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ABBR_RE = new RegExp('(^|[\\s("“])(' + Object.keys(ABBR).map(esc).join('|') + ')(?=\\s|$|[,;:)])', 'g');

  /** A web address or an email as words: 'example dot org', 'anna at example dot com'. */
  function address(s) {
    const t = s.replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
    return ' ' + t.replace(/@/g, ' at ').replace(/\./g, ' dot ').replace(/\//g, ' slash ').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  }

  function expand(text) {
    let s = String(text || '').replace(/[’‘]/g, "'").replace(/ /g, ' ');
    s = s.replace(/\b(?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,;:!?)]/gi, address)
      .replace(/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, address);
    s = s.replace(ABBR_RE, (m, pre, ab) => pre + ABBR[ab]);
    s = s.replace(/\bSt\.(?=\s+[A-Z])/g, 'Saint').replace(/\bSt\.(?=\s|$|[,;:)])/g, 'Street');
    s = s.replace(/\bNo\.\s?(?=\d)|#(?=\d)/g, 'number ');
    // money before plain numbers: $1,250.50, £3, €0.99, 5$
    s = s.replace(new RegExp('([$£€¥])\\s?(' + NUM + ')(\\s?(?:million|billion|thousand|trillion)\\b)?', 'g'), (m, sym, amt, scale) => (scale ? number(amt) + scale + ' ' + MONEY[sym][1] : money(sym, amt)));
    s = s.replace(new RegExp('(' + NUM + ')\\s?%', 'g'), (m, n) => number(n) + ' percent');
    s = s.replace(/\b(\d{1,2}):(\d{2})\s?([ap]\.?m\.?)?(?=\W|$)/gi, (m, h, mm, suf) => time(h, mm, suf));
    s = s.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (m, n) => ordinal(n));
    s = s.replace(/\b([1-3])\/([2-4])\b/g, (m, a, b) => FRACTIONS[a + '/' + b] || m);
    s = s.replace(/(^|[^\d.,])(1[1-9]\d\d|20\d\d)(s?)(?![\d,.]\d)/g, (m, pre, y, plural) => pre + (plural ? year(y).replace(/y$/, 'ie') + 's' : year(y)));
    s = s.replace(/\d{10,}/g, (m) => ' ' + digits(m) + ' ');
    s = s.replace(/(^|[\s(])-(?=\d)/g, '$1minus ');
    s = s.replace(new RegExp(NUM, 'g'), (m) => ' ' + number(m) + ' ');
    s = s.replace(/[&+=@%°×÷~#§©®™<>*_|/\\]/g, (c) => SYMBOLS[c]);
    return s.replace(/[ \t]+/g, ' ').replace(/ ([,.;:!?)])/g, '$1').replace(/\( /g, '(').replace(/^ +| +$/gm, '');
  }

  return { cardinal, ordinal, year, digits, number, money, expand, ABBR };
});
