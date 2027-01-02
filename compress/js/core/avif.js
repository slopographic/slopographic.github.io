/* Slop Compress core: the AVIF file around AV1 frames. Most browsers' canvas cannot write AVIF, but many can encode AV1
 * video (WebCodecs); one key frame of it, put in the HEIF boxes AVIF defines, is an AVIF picture (engine/av1.js does the
 * encoding). The colour frame is item 1; a see-through picture adds its alpha as a second AV1 frame, an auxiliary item
 * (auxC "…:auxiliary:alpha", referenced by auxl). Properties: ispe (size), av1C (from the frame's sequence header,
 * which is read here), pixi (bits a channel) and colr (nclx: sRGB primaries and transfer, the matrix and range the
 * frame was made with). Pure; Node tests: tests/node/compress-avif.test.mjs. Classic script; sets SlopCompress.avif:
 *   obus(u8) -> [{ type, start, end, payload }]        the OBUs of an AV1 chunk
 *   sequence(payload) -> { profile, level, tier, high, twelve, mono, ssx, ssy, csp }
 *   item(chunk) -> { data, av1C, seq }                 a chunk without its temporal delimiter, and its av1C
 *   mux({ w, h, colour, alpha?, nclx: { cp, tc, mc, full } }) -> Uint8Array
 *   boxes(u8, from?, to?) -> [{ type, start, end, body }]   (for the tests) */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const ALPHA_URN = 'urn:mpeg:mpegB:cicp:systems:auxiliary:alpha';
  const enc = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  const cat = (parts) => { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; };
  const u16 = (v) => Uint8Array.of((v >> 8) & 255, v & 255);
  const u32 = (v) => Uint8Array.of((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  function box(type, ...parts) { const body = cat(parts); return cat([u32(body.length + 8), enc(type), body]); }
  const full = (type, version, flags, ...parts) => box(type, Uint8Array.of(version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...parts);

  function leb128(u8, p) {
    let v = 0;
    for (let i = 0; i < 8; i++) { const b = u8[p++]; v += (b & 0x7f) * 2 ** (7 * i); if (!(b & 0x80)) break; }
    return [v, p];
  }
  function obus(u8) {
    const out = [];
    for (let p = 0; p < u8.length;) {
      const h = u8[p], type = (h >> 3) & 15, ext = (h >> 2) & 1, sized = (h >> 1) & 1;
      let q = p + 1 + ext, n;
      if (sized) [n, q] = leb128(u8, q); else n = u8.length - q;
      if (q + n > u8.length) throw new Error('AV1: an OBU runs past the end of the chunk');
      out.push({ type, start: p, payload: q, end: q + n });
      p = q + n;
    }
    return out;
  }
  /** The fields of an AV1 sequence header OBU that av1C repeats (AV1 spec 5.5). */
  function sequence(p) {
    let bit = 0;
    const r = (n) => { let v = 0; for (let i = 0; i < n; i++, bit++) v = v * 2 + ((p[bit >> 3] >> (7 - (bit & 7))) & 1); return v; };
    const uvlc = () => { let z = 0; while (!r(1)) z++; return z >= 32 ? 2 ** 32 - 1 : r(z) + 2 ** z - 1; };
    const profile = r(3);
    r(1);
    const reduced = r(1);
    let level = 0, tier = 0;
    if (reduced) level = r(5);
    else {
      let model = 0, delayLen = 0;
      if (r(1)) { r(32); r(32); if (r(1)) uvlc(); model = r(1); if (model) { delayLen = r(5) + 1; r(32); r(5); r(5); } }
      const display = r(1), count = r(5) + 1;
      for (let i = 0; i < count; i++) {
        r(12);
        const lv = r(5), tr = lv > 7 ? r(1) : 0;
        if (model && r(1)) { r(delayLen); r(delayLen); r(1); }
        if (display && r(1)) r(4);
        if (!i) { level = lv; tier = tr; }
      }
    }
    const wb = r(4) + 1, hb = r(4) + 1;
    r(wb); r(hb);
    if (!reduced && r(1)) { r(4); r(3); }
    r(3);
    if (!reduced) {
      r(4);
      const order = r(1);
      if (order) r(2);
      const tools = r(1) ? 2 : r(1);
      if (tools > 0 && !r(1)) r(1);
      if (order) r(3);
    }
    r(3);
    const high = r(1), twelve = profile === 2 && high ? r(1) : 0, mono = profile === 1 ? 0 : r(1);
    let cp = 2, tc = 2, mc = 2, ssx = 1, ssy = 1, csp = 0;
    if (r(1)) { cp = r(8); tc = r(8); mc = r(8); }
    if (mono) r(1);
    else if (cp === 1 && tc === 13 && mc === 0) { ssx = ssy = 0; }
    else {
      r(1);
      if (profile === 1) ssx = ssy = 0;
      else if (profile === 2) { if (high && twelve) { ssx = r(1); ssy = ssx ? r(1) : 0; } else { ssx = 1; ssy = 0; } }
      if (ssx && ssy) csp = r(2);
    }
    return { profile, level, tier, high, twelve, mono, ssx, ssy, csp };
  }
  /** An AVIF item from one encoded chunk: its OBUs without temporal delimiters and padding, and its av1C property. */
  function item(chunk) {
    const list = obus(chunk), seqObu = list.find((o) => o.type === 1);
    if (!seqObu) throw new Error('AV1: the key frame has no sequence header');
    const q = sequence(chunk.subarray(seqObu.payload, seqObu.end));
    const data = cat(list.filter((o) => o.type !== 2 && o.type !== 15).map((o) => chunk.subarray(o.start, o.end)));
    const head = Uint8Array.of(0x81, (q.profile << 5) | q.level,
      (q.tier << 7) | (q.high << 6) | (q.twelve << 5) | (q.mono << 4) | (q.ssx << 3) | (q.ssy << 2) | q.csp, 0);
    return { data, seq: q, av1C: box('av1C', head, chunk.subarray(seqObu.start, seqObu.end)) };
  }

  /** The AVIF file: ftyp, meta (hdlr, pitm, iloc, iinf, iref, iprp) and mdat. colour and alpha are item() results. */
  function mux(o) {
    const items = [o.colour].concat(o.alpha ? [o.alpha] : []), depth = o.colour.seq.high ? 10 : 8;
    const ispe = full('ispe', 0, 0, u32(o.w), u32(o.h));
    const n = o.nclx || { cp: 1, tc: 13, mc: 6, full: 1 };
    const props = [ispe, o.colour.av1C, full('pixi', 0, 0, Uint8Array.of(3, depth, depth, depth)), box('colr', enc('nclx'), u16(n.cp), u16(n.tc), u16(n.mc), Uint8Array.of(n.full ? 0x80 : 0))];
    const assoc = [[1, [[1, 0], [2, 1], [3, 0], [4, 0]]]];
    if (o.alpha) {
      props.push(o.alpha.av1C, full('pixi', 0, 0, Uint8Array.of(1, depth)), full('auxC', 0, 0, enc(ALPHA_URN + '\0')));
      assoc.push([2, [[1, 0], [5, 1], [6, 0], [7, 1]]]);
    }
    const ipma = full('ipma', 0, 0, u32(assoc.length), ...assoc.map(([id, list]) => cat([u16(id), Uint8Array.of(list.length), ...list.map(([k, ess]) => Uint8Array.of((ess << 7) | k))])));
    const infe = (id) => full('infe', 2, 0, u16(id), u16(0), enc('av01'), Uint8Array.of(0));
    const parts = (offsets) => [
      full('hdlr', 0, 0, u32(0), enc('pict'), new Uint8Array(12), Uint8Array.of(0)),
      full('pitm', 0, 0, u16(1)),
      full('iloc', 0, 0, Uint8Array.of(0x44, 0x00), u16(items.length), ...items.map((it, i) => cat([u16(i + 1), u16(0), u16(1), u32(offsets[i]), u32(it.data.length)]))),
      full('iinf', 0, 0, u16(items.length), ...items.map((it, i) => infe(i + 1))),
      ...(o.alpha ? [full('iref', 0, 0, box('auxl', u16(2), u16(1), u16(1)))] : []),
      box('iprp', box('ipco', ...props), ipma),
    ];
    const ftyp = box('ftyp', enc('avif'), u32(0), enc('avif'), enc('mif1'), enc('miaf'), ...(o.colour.seq.profile === 0 ? [enc('MA1B')] : []));
    const metaLen = full('meta', 0, 0, ...parts(items.map(() => 0))).length;   // the offsets do not change the length
    let at = ftyp.length + metaLen + 8;
    const offsets = items.map((it) => { const v = at; at += it.data.length; return v; });
    return cat([ftyp, full('meta', 0, 0, ...parts(offsets)), box('mdat', ...items.map((it) => it.data))]);
  }

  /** The boxes in u8[from, to): type, where it starts and ends, and its body (for the tests and the probe). */
  function boxes(u8, from = 0, to = u8.length) {
    const out = [];
    for (let p = from; p + 8 <= to;) {
      const size = ((u8[p] << 24) >>> 0) + (u8[p + 1] << 16) + (u8[p + 2] << 8) + u8[p + 3], type = String.fromCharCode(...u8.subarray(p + 4, p + 8));
      if (size < 8 || p + size > to) break;
      out.push({ type, start: p, end: p + size, body: u8.subarray(p + 8, p + size) });
      p += size;
    }
    return out;
  }

  S.avif = { obus, sequence, item, mux, boxes, ALPHA_URN };
})(typeof window !== 'undefined' ? window : globalThis);
