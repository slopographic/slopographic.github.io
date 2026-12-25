/* Slop Audio: the document (pure, Node-tested: tests/node/audio-doc.test.mjs). Classic script: SlopAudio.doc; also a
 * CommonJS module.
 * A document never copies sound to cut, delete, move or paste it. It is a list of segments, each a run of frames of a
 * source (a decoded file, a pasted piece, the result of an effect), and an edit makes a new list over the same sources.
 * Documents are frozen, so the undo history (core/history.js) keeps old ones for the price of their lists: only the
 * sound an effect makes costs memory. Each segment carries the name of the file it came from (its tag), so the joins
 * between files stay where they are through edits and are drawn on the wave and listed in the panel.
 *   source(chans)            { id, data: Float32Array[] (1 or 2), len }: sound in -1..1, never changed afterwards
 *   whole(src, rate, tag)    a document of a whole source; empty(rate, ch); make(rate, ch, segs) (joins what touches)
 *   slice(d, a, b)           the segments of frames [a, b)
 *   remove(d, a, b), keep(d, a, b), insert(d, at, segs), append(d, segs), replace(d, a, b, src)
 *                            replace puts a new source over [a, b) (an effect's result, any length: a speed change), with
 *                            the files' tags spread over it in proportion
 *   read(d, a, b)            frames [a, b) as new Float32Arrays, one per channel of the document
 *   stereo(d)                the document with two channels (a mono source reads twice: nothing is copied)
 *   parts(d)                 [{ a, b, tag }]: the runs of one file, in order
 *   tagAt(d, x), bytes(docs) the file at frame x; the bytes of the sources some documents use, each counted once */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).doc = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  let next = 1;
  function source(chans) {
    if (!chans || !chans.length) throw new Error('A source needs at least one channel.');   // i18n-ignore: for code
    return Object.freeze({ id: next++, data: Object.freeze(chans.slice(0, 2)), len: chans[0].length });
  }
  const seg = (src, at, len, tag) => Object.freeze({ src, at, len, tag: tag == null ? '' : String(tag) });

  /** A document from segments: empty ones dropped, neighbours that continue each other joined. */
  function make(rate, ch, segs) {
    const out = [];
    let len = 0;
    for (const s of segs) {
      if (!s || s.len <= 0) continue;
      const p = out[out.length - 1];
      if (p && p.src === s.src && p.at + p.len === s.at && p.tag === s.tag) out[out.length - 1] = seg(p.src, p.at, p.len + s.len, p.tag);
      else out.push(s);
      len += s.len;
    }
    return Object.freeze({ rate, ch: ch > 1 ? 2 : 1, len, segs: Object.freeze(out) });
  }
  const whole = (src, rate, tag) => make(rate, src.data.length, [seg(src, 0, src.len, tag)]);
  const empty = (rate, ch) => make(rate, ch, []);
  const clamp = (d, x) => Math.max(0, Math.min(d.len, Math.round(Number(x) || 0)));

  function slice(d, a, b) {
    a = clamp(d, a); b = clamp(d, b);
    const out = [];
    let pos = 0;
    for (const s of d.segs) {
      const s0 = pos, s1 = pos + s.len;
      pos = s1;
      if (s1 <= a) continue;
      if (s0 >= b) break;
      const x0 = Math.max(a, s0), x1 = Math.min(b, s1);
      out.push(seg(s.src, s.at + (x0 - s0), x1 - x0, s.tag));
    }
    return out;
  }
  const remove = (d, a, b) => make(d.rate, d.ch, slice(d, 0, a).concat(slice(d, b, d.len)));
  const keep = (d, a, b) => make(d.rate, d.ch, slice(d, a, b));
  const insert = (d, at, segs) => make(d.rate, Math.max(d.ch, ...segs.map((s) => s.src.data.length)), slice(d, 0, at).concat(segs, slice(d, at, d.len)));
  const append = (d, segs) => insert(d, d.len, segs);

  /** The file at frame x: the segment that holds it, or the last one before it (the end of the document). */
  function tagAt(d, x) {
    let pos = 0, tag = '';
    for (const s of d.segs) { tag = s.tag; if (x < pos + s.len) return tag; pos += s.len; }
    return tag;
  }
  /** [a, b) replaced by a whole new source. The tags of the old run spread over it in proportion. */
  function replace(d, a, b, src) {
    a = clamp(d, a); b = clamp(d, b);
    const old = slice(d, a, b), k = b > a ? src.len / (b - a) : 1, segs = [];
    let o = 0;
    old.forEach((s, i) => {
      const x0 = Math.round(o * k);
      o += s.len;
      const x1 = i === old.length - 1 ? src.len : Math.round(o * k);
      segs.push(seg(src, x0, x1 - x0, s.tag));
    });
    if (!old.length) segs.push(seg(src, 0, src.len, tagAt(d, a)));
    return make(d.rate, Math.max(d.ch, src.data.length), slice(d, 0, a).concat(segs, slice(d, b, d.len)));
  }

  function read(d, a, b) {
    a = clamp(d, a); b = Math.max(a, clamp(d, b));
    const out = [];
    for (let c = 0; c < d.ch; c++) out.push(new Float32Array(b - a));
    let o = 0;
    for (const s of slice(d, a, b)) {
      for (let c = 0; c < d.ch; c++) {
        const ch = s.src.data[Math.min(c, s.src.data.length - 1)];
        out[c].set(ch.subarray(s.at, s.at + s.len), o);
      }
      o += s.len;
    }
    return out;
  }
  const stereo = (d) => make(d.rate, 2, d.segs);

  function parts(d) {
    const out = [];
    let pos = 0;
    for (const s of d.segs) {
      const p = out[out.length - 1];
      if (p && p.tag === s.tag) p.b += s.len; else out.push({ a: pos, b: pos + s.len, tag: s.tag });
      pos += s.len;
    }
    return out;
  }
  function bytes(docs) {
    const seen = new Set();
    let n = 0;
    for (const d of docs) if (d) for (const s of d.segs) for (const arr of s.src.data) if (!seen.has(arr)) { seen.add(arr); n += arr.byteLength; }
    return n;
  }
  return { source, seg, make, whole, empty, slice, remove, keep, insert, append, replace, read, stereo, parts, tagAt, bytes };
});
