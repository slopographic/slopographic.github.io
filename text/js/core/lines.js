/* Slop Text: the line tools and the space clean-up. Pure. Each tool keeps the text's own line breaks (\r\n stays \r\n)
 * and whether it ends with one, and says how many lines it changed, so the page can say what it did.
 *   TOOLS                                  the ids in the panel's order
 *   run(id, text, { locale, ignoreCase, random }) → { text, n }
 *     sort, sortDesc   A to Z and Z to A in the language's own order (Intl.Collator: å after z in Swedish, 2 before 10);
 *                      empty lines go to the end
 *     reverse          the last line first
 *     shuffle          a random order (crypto.getRandomValues; random() for tests); empty lines go to the end
 *     dedupe           each line once, the first kept (ignoreCase: Apple and apple are the same); empty lines stay
 *     number           1. 2. 3. before each line that holds text
 *     trim             the spaces at both ends of each line
 *     empty            the empty lines (only spaces counts as empty) taken out
 *     join             the line breaks inside each paragraph taken out (a text copied from a PDF); empty lines stay
 *     spaces           runs of spaces and tabs made one space, the spaces at the ends of lines taken out, and more than
 *                      one empty line in a row made one
 *   split(text) → { lines, eol, end }      join(lines, eol, end) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else (root.SlopText = root.SlopText || {}).lines = factory(root.Intl, root.crypto);
})(typeof window !== 'undefined' ? window : globalThis, function (I, CR) {
  'use strict';
  const TOOLS = ['sort', 'sortDesc', 'reverse', 'shuffle', 'dedupe', 'number', 'trim', 'empty', 'join', 'spaces'];
  const EOL = /\r\n|\r|\n/;
  function split(text) {
    const s = String(text == null ? '' : text), m = EOL.exec(s), eol = m ? m[0] : '\n';
    const end = /(?:\r\n|\r|\n)$/.test(s);
    const lines = s === '' ? [] : (end ? s.replace(/(?:\r\n|\r|\n)$/, '') : s).split(EOL);
    return { lines, eol, end };
  }
  const join = (lines, eol, end) => lines.join(eol) + (end && lines.length ? eol : '');
  const blank = (l) => !l.trim();
  const H = /[ \t\u00a0 \u2000-\u200a\u202f\u205f]/;   // spaces in a line (an ideographic space, part of CJK typesetting, stays)
  const HS = new RegExp(H.source + '+', 'g'), LEAD = new RegExp('^' + H.source + '+'), TAIL = new RegExp(H.source + '+$');

  function collator(locale) {
    try { return new I.Collator(locale || undefined, { numeric: true }); } catch (e) { return new I.Collator(undefined, { numeric: true }); }
  }
  const lower = (s, locale) => { try { return s.toLocaleLowerCase(locale || undefined); } catch (e) { return s.toLowerCase(); } };
  function rnd(random) {
    if (random) return random;
    return () => { const a = new Uint32Array(1); CR.getRandomValues(a); return a[0] / 4294967296; };
  }
  /** The lines in a new order: the ones with text, then the empty ones. */
  function order(lines, fn) {
    const full = lines.filter((l) => !blank(l)), empty = lines.filter(blank);
    return fn(full).concat(empty);
  }
  const moved = (a, b) => a.reduce((n, l, i) => n + (l !== b[i] ? 1 : 0), 0);

  function run(id, text, { locale, ignoreCase = false, random } = {}) {
    const { lines, eol, end } = split(text);
    let out = lines, n = 0;
    if (id === 'sort' || id === 'sortDesc') {
      const c = collator(locale), dir = id === 'sort' ? 1 : -1;
      out = order(lines, (full) => full.slice().sort((a, b) => dir * c.compare(a.trim(), b.trim())));
      n = moved(lines, out);
    } else if (id === 'reverse') {
      out = lines.slice().reverse(); n = moved(lines, out);
    } else if (id === 'shuffle') {
      const r = rnd(random);
      out = order(lines, (full) => { const a = full.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; });
      n = moved(lines, out);
    } else if (id === 'dedupe') {
      const seen = new Set(), key = (l) => (ignoreCase ? lower(l.trim(), locale).normalize('NFKC') : l);
      out = lines.filter((l) => { if (blank(l)) return true; const k = key(l); if (seen.has(k)) return false; seen.add(k); return true; });
      n = lines.length - out.length;
    } else if (id === 'number') {
      let k = 0;
      out = lines.map((l) => (blank(l) ? l : `${++k}. ${l}`)); n = k;
    } else if (id === 'trim') {
      out = lines.map((l) => l.replace(LEAD, '').replace(TAIL, '')); n = moved(lines, out);
    } else if (id === 'empty') {
      out = lines.filter((l) => !blank(l)); n = lines.length - out.length;
    } else if (id === 'join') {
      out = [];
      for (const l of lines) {
        const last = out.length - 1;
        if (!blank(l) && last >= 0 && !blank(out[last])) { out[last] = out[last].replace(TAIL, '') + ' ' + l.replace(LEAD, ''); n++; } else out.push(l);
      }
    } else if (id === 'spaces') {
      out = [];
      for (const l of lines) {
        const c = l.replace(HS, ' ').replace(/^ | $/g, '');
        if (!c && out.length && !out[out.length - 1]) { n++; continue; }   // a second empty line in a row
        if (c !== l) n++;
        out.push(c);
      }
    } else throw new Error('No line tool called ' + id);
    return { text: join(out, eol, end), n };
  }
  return { TOOLS, run, split, join };
});
