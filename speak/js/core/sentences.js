/* Slop Speak: a text cut into the pieces it is read in, each with its place in the text (for the highlight). A line is a
 * piece of its own (a heading, a list item, a subtitle cue), an empty line ends a paragraph, and a line is cut after . ! ?
 * … and their CJK forms, but not after "Mr.", "e.g.", an initial ("J. R. R.") or a number's point. A piece longer than
 * `max` characters is cut again at a comma or a dash, else between words (a browser voice stops in the middle of a very
 * long utterance; the voice model reads at most 510 sounds). Pure, Node-tested (tests/node/speak-core.test.mjs).
 * Classic script (SlopSpeak.sentences); also a CommonJS module.
 *   split(text, { max }) → [{ text, start, end, para, pause }]   start/end index the text; pause: 'para' | 'line' | ''
 *   at(list, index) → the piece that holds a character index (or the next one) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopSpeak = root.SlopSpeak || {}).sentences = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const ABBR = /(?:^|[\s("“])(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt|vs|No|Fig|Vol|approx|Inc|Ltd|Co|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|e\.g|i\.e|cf|al|[A-Z])\.$/;
  const END = /[.!?…]+["'”’)\]]*(?=\s|$)|[。！？]+[」』”）]*/g;
  const BREAK = /[,;:—–、，；：]\s+|\s[-–—]\s/g;

  /** The sentence ends in one line: offsets just after each end mark. */
  function ends(line) {
    const out = [];
    for (const m of line.matchAll(END)) {
      const stop = m.index + m[0].length;
      if (m[0] === '.' && ABBR.test(line.slice(0, stop))) continue;   // Mr. Smith, e.g. this, J. Smith
      if (m[0] === '.' && /^\s+[a-z]/.test(line.slice(stop))) continue;  // "approx. ten": a lower-case word goes on
      out.push(stop);
    }
    return out;
  }
  /** A piece longer than max: cut after a comma or a dash, else at the last space before max. */
  function cut(piece, start, max) {
    const out = [];
    let s = piece, at = start;
    while (s.length > max) {
      let k = -1;
      for (const m of s.slice(0, max).matchAll(BREAK)) if (m.index > max / 3) k = m.index + m[0].length;
      if (k < 0) { k = s.lastIndexOf(' ', max); if (k < max / 3) k = max; }
      const head = s.slice(0, k), lead = head.length - head.trimStart().length;
      if (head.trim()) out.push({ text: head.trim(), start: at + lead, end: at + head.trimEnd().length });
      at += k; s = s.slice(k);
    }
    const lead = s.length - s.trimStart().length;
    if (s.trim()) out.push({ text: s.trim(), start: at + lead, end: at + s.trimEnd().length });
    return out;
  }

  function split(text, opts) {
    const max = (opts && opts.max) || 220, src = String(text || ''), out = [];
    let para = 0, pos = 0, blank = false;
    for (const line of src.split('\n')) {
      const base = pos;
      pos += line.length + 1;
      if (!line.trim()) { if (out.length) blank = true; continue; }
      if (blank) { para++; out[out.length - 1].pause = 'para'; blank = false; }
      else if (out.length) out[out.length - 1].pause = out[out.length - 1].pause || 'line';
      let from = 0;
      const marks = ends(line).concat(line.length);
      for (const stop of marks) {
        if (stop <= from) continue;
        for (const p of cut(line.slice(from, stop), base + from, max)) out.push(Object.assign(p, { para, pause: '' }));
        from = stop;
      }
    }
    return out;
  }
  function at(list, index) {
    for (let i = 0; i < list.length; i++) if (index < list[i].end) return i;
    return list.length ? list.length - 1 : -1;
  }
  return { split, at };
});
