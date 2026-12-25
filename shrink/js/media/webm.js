/* Slop Shrink: a small Matroska / WebM demuxer for WebCodecs, read in pieces (a 2 GB file is never read whole): the tracks
 * (the codec string and description VideoDecoder and AudioDecoder take, the size, the sample rate and channels) and every
 * frame's place, time and key flag. Laced blocks (Xiph, EBML, fixed) are split into frames. A live recording's unknown
 * sizes (MediaRecorder writes them) are followed. Pure: bytes come from read(offset, length) → Promise<Uint8Array>, so the
 * Node tests feed it files made by vendor/webm-muxer (tests/node/shrink-media.test.mjs). Classic script: SlopShrink.webm;
 * also a CommonJS module.
 *   isWebm(head)          the first bytes are an EBML header
 *   demux(read, size)     → { duration, tracks: [{ id, type: 'video' | 'audio', codecId, codec, description, width, height,
 *                           sampleRate, channels, samples: [{ offset, size, pts, dur, key }] }] } (seconds, file order), or null
 *   codecOf(id, priv)     → { codec, description? } for WebCodecs, or null for a codec it does not know
 * Elements: EBML 1A45DFA3, Segment 18538067, Info 1549A966 (TimecodeScale 2AD7B1, Duration 4489), Tracks 1654AE6B > TrackEntry
 * AE (TrackNumber D7, TrackType 83, CodecID 86, CodecPrivate 63A2, DefaultDuration 23E383, Video E0 > PixelWidth B0,
 * PixelHeight BA; Audio E1 > SamplingFrequency B5, Channels 9F), Cluster 1F43B675 (Timecode E7, SimpleBlock A3, BlockGroup A0 >
 * Block A1, ReferenceBlock FB, BlockDuration 9B). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopShrink = root.SlopShrink || {}).webm = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const ID = { EBML: 0x1A45DFA3, SEGMENT: 0x18538067, INFO: 0x1549A966, SCALE: 0x2AD7B1, DURATION: 0x4489, TRACKS: 0x1654AE6B,
    ENTRY: 0xAE, NUMBER: 0xD7, TYPE: 0x83, CODEC: 0x86, PRIVATE: 0x63A2, DEFDUR: 0x23E383, VIDEO: 0xE0, WIDTH: 0xB0, HEIGHT: 0xBA,
    AUDIO: 0xE1, RATE: 0xB5, CHANNELS: 0x9F, CLUSTER: 0x1F43B675, TIMECODE: 0xE7, SIMPLE: 0xA3, GROUP: 0xA0, BLOCK: 0xA1, REF: 0xFB, BLOCKDUR: 0x9B };
  // what a cluster of unknown size holds: anything else is the next element of the segment
  const IN_CLUSTER = new Set([ID.TIMECODE, ID.SIMPLE, ID.GROUP, 0xA7, 0xAB, 0x5854, 0xAF]);
  const hex2 = (n) => n.toString(16).padStart(2, '0');

  /** A variable-length number at i: { v, len, unknown }. keep: the marker bit stays (element IDs are written that way). */
  function vint(b, i, keep) {
    const first = b[i];
    if (first === undefined || first === 0) return null;
    let len = 1;
    while (!(first & (0x80 >> (len - 1)))) len++;
    if (len > 8 || i + len > b.length) return null;
    let v = keep ? first : first & (0xFF >> len), ones = (first & (0xFF >> len)) === (0xFF >> len);
    for (let k = 1; k < len; k++) { v = v * 256 + b[i + k]; if (b[i + k] !== 0xFF) ones = false; }
    return { v, len, unknown: !keep && ones };
  }
  const uint = (b, s = 0, e = b.length) => { let v = 0; for (let i = s; i < e; i++) v = v * 256 + b[i]; return v; };
  function float(b, s, e) {
    const dv = new DataView(b.buffer, b.byteOffset + s, e - s);
    return e - s === 4 ? dv.getFloat32(0) : e - s === 8 ? dv.getFloat64(0) : 0;
  }
  const str = (b, s, e) => String.fromCharCode(...b.subarray(s, e)).replace(/\0+$/, '');
  const isWebm = (h) => !!h && h[0] === 0x1A && h[1] === 0x45 && h[2] === 0xDF && h[3] === 0xA3;

  /** The children of a master element held in memory: [{ id, s, e }] (data start and end). */
  function kids(b, s, e) {
    const out = [];
    for (let p = s; p < e;) {
      const id = vint(b, p, true); if (!id || id.len > 4) break;
      const sz = vint(b, p + id.len); if (!sz) break;
      const d = p + id.len + sz.len, end = sz.unknown ? e : Math.min(e, d + sz.v);
      out.push({ id: id.v, s: d, e: end });
      p = end;
    }
    return out;
  }
  /** One element header in the file at pos: { id, data, size, unknown, end, next }. */
  async function el(read, pos, end) {
    if (pos >= end) return null;
    const b = await read(pos, Math.min(12, end - pos));
    const id = vint(b, 0, true); if (!id || id.len > 4) return null;
    const sz = vint(b, id.len); if (!sz) return null;
    const data = pos + id.len + sz.len, stop = sz.unknown ? end : Math.min(end, data + sz.v);
    return { id: id.v, data, size: stop - data, unknown: sz.unknown, end: stop, next: sz.unknown ? data : stop };
  }

  function codecOf(id, priv) {
    const p = priv && priv.length ? priv : null;
    if (id === 'V_VP8') return { codec: 'vp8' };
    if (id === 'V_VP9') {   // CodecPrivate, when there: [feature id, length, value]… (1 profile, 3 bit depth)
      let profile = 0, depth = 8;
      for (let i = 0; p && i + 2 < p.length; i += 2 + p[i + 1]) { if (p[i] === 1) profile = p[i + 2]; if (p[i] === 3) depth = p[i + 2]; }
      return { codec: `vp09.${String(profile).padStart(2, '0')}.10.${String(depth).padStart(2, '0')}` };
    }
    if (id === 'V_AV1' && p) {
      const prof = p[1] >> 5, lvl = p[1] & 31, tier = p[2] >> 7, hbd = (p[2] >> 6) & 1, twelve = (p[2] >> 5) & 1;
      return { codec: 'av01.' + prof + '.' + String(lvl).padStart(2, '0') + (tier ? 'H' : 'M') + '.' + (hbd ? (twelve ? '12' : '10') : '08'), description: p };
    }
    if (id === 'V_MPEG4/ISO/AVC' && p) return { codec: 'avc1.' + hex2(p[1]) + hex2(p[2]) + hex2(p[3]), description: p };
    if (id === 'V_MPEGH/ISO/HEVC' && p) {
      const ps = p[1] >> 6, tier = (p[1] >> 5) & 1, prof = p[1] & 31;
      let compat = ((p[2] << 24) | (p[3] << 16) | (p[4] << 8) | p[5]) >>> 0, rev = 0;
      for (let i = 0; i < 32; i++) { rev = (rev << 1) | (compat & 1); compat >>>= 1; }
      const cons = [p[6], p[7], p[8], p[9], p[10], p[11]];
      while (cons.length && !cons[cons.length - 1]) cons.pop();
      return { codec: 'hvc1.' + ['', 'A', 'B', 'C'][ps] + prof + '.' + (rev >>> 0).toString(16) + '.' + (tier ? 'H' : 'L') + p[12] + (cons.length ? '.' + cons.map((x) => x.toString(16)).join('.') : ''), description: p };
    }
    if (id === 'A_OPUS') return p ? { codec: 'opus', description: p } : { codec: 'opus' };
    if (id === 'A_VORBIS' && p) return { codec: 'vorbis', description: p };
    if (id === 'A_FLAC' && p) return { codec: 'flac', description: p };
    if (/^A_AAC/.test(id)) return p ? { codec: 'mp4a.40.' + (p[0] >> 3 || 2), description: p } : null;
    if (id === 'A_MPEG/L3') return { codec: 'mp3' };
    return null;
  }

  function trackOf(b, s, e) {
    const t = { id: 0, type: '', codecId: '', priv: null, defDur: 0, samples: [] };
    for (const k of kids(b, s, e)) {
      if (k.id === ID.NUMBER) t.id = uint(b, k.s, k.e);
      else if (k.id === ID.TYPE) { const v = uint(b, k.s, k.e); t.type = v === 1 ? 'video' : v === 2 ? 'audio' : 'other'; }
      else if (k.id === ID.CODEC) t.codecId = str(b, k.s, k.e);
      else if (k.id === ID.PRIVATE) t.priv = b.slice(k.s, k.e);
      else if (k.id === ID.DEFDUR) t.defDur = uint(b, k.s, k.e) / 1e9;
      else if (k.id === ID.VIDEO) for (const v of kids(b, k.s, k.e)) { if (v.id === ID.WIDTH) t.width = uint(b, v.s, v.e); if (v.id === ID.HEIGHT) t.height = uint(b, v.s, v.e); }
      else if (k.id === ID.AUDIO) for (const a of kids(b, k.s, k.e)) { if (a.id === ID.RATE) t.sampleRate = Math.round(float(b, a.s, a.e)); if (a.id === ID.CHANNELS) t.channels = uint(b, a.s, a.e); }
    }
    if (t.type === 'audio') { t.sampleRate = t.sampleRate || 8000; t.channels = t.channels || 1; }
    Object.assign(t, codecOf(t.codecId, t.priv) || { codec: '' });
    return t;
  }

  /** The frames of one block: its lacing split into { offset, size }. b: the block's first bytes, at file offset at. */
  function frames(b, i, at, total, lacing) {
    if (!lacing) return [{ offset: at + i, size: total - i }];
    const n = b[i++] + 1, sizes = [];
    if (lacing === 2) {   // fixed
      const each = Math.floor((total - i) / n);
      for (let k = 0; k < n; k++) sizes.push(each);
    } else if (lacing === 1) {   // Xiph: 255s and a last byte, for every frame but the last
      for (let k = 0; k < n - 1; k++) { let v = 0, x; do { x = b[i++]; v += x; } while (x === 255); sizes.push(v); }
    } else {   // EBML: the first size, then signed differences
      let r = vint(b, i); sizes.push(r.v); i += r.len;
      for (let k = 1; k < n - 1; k++) { r = vint(b, i); sizes.push(sizes[k - 1] + r.v - (Math.pow(2, 7 * r.len - 1) - 1)); i += r.len; }
    }
    if (sizes.length < n) sizes.push(total - i - sizes.reduce((x, y) => x + y, 0));
    let off = at + i;
    return sizes.map((size) => { const f = { offset: off, size }; off += size; return f; });
  }

  async function block(read, e, out, tc, group) {
    const b = await read(e.data, Math.min(e.size, 4096));
    const tn = vint(b, 0); if (!tn) return;
    const tr = out.byNum.get(tn.v); if (!tr) return;
    const i = tn.len, rel = (((b[i] << 8) | b[i + 1]) << 16) >> 16, flags = b[i + 2];
    const pts = ((tc + rel) * out.scale) / 1e9, key = group ? group.key : !!(flags & 0x80);
    const parts = frames(b, i + 3, e.data, e.size, (flags >> 1) & 3);
    const dur = group && group.dur ? (group.dur * out.scale) / 1e9 / parts.length : tr.defDur;
    parts.forEach((f, k) => tr.samples.push({ offset: f.offset, size: f.size, pts: pts + k * (tr.defDur || 0), dur, key }));
  }

  async function cluster(read, c, segEnd, out) {
    const end = c.unknown ? segEnd : c.end;
    let tc = 0;
    for (let p = c.data; p < end;) {
      const e = await el(read, p, end);
      if (!e) return end;
      if (c.unknown && !IN_CLUSTER.has(e.id)) return p;   // the cluster ended where the next element of the segment starts
      if (e.id === ID.TIMECODE) tc = uint(await read(e.data, e.size));
      else if (e.id === ID.SIMPLE) await block(read, e, out, tc, null);
      else if (e.id === ID.GROUP) {
        const g = await read(e.data, e.size), parts = kids(g, 0, g.length), bl = parts.find((k) => k.id === ID.BLOCK), d = parts.find((k) => k.id === ID.BLOCKDUR);
        if (bl) await block(read, { data: e.data + bl.s, size: bl.e - bl.s }, out, tc, { key: !parts.some((k) => k.id === ID.REF), dur: d ? uint(g, d.s, d.e) : 0 });
      }
      p = e.unknown ? e.data : e.end;
    }
    return end;
  }

  async function demux(read, size) {
    if (!isWebm(await read(0, 4))) return null;
    let p = (await el(read, 0, size)).end, seg = null;
    while (p < size && !seg) { const e = await el(read, p, size); if (!e) return null; if (e.id === ID.SEGMENT) seg = e; else p = e.end; }
    if (!seg) return null;
    const out = { scale: 1e6, duration: 0, byNum: new Map(), tracks: [] };
    for (let q = seg.data; q < seg.end;) {
      const e = await el(read, q, seg.end);
      if (!e) break;
      if (e.id === ID.CLUSTER) { q = await cluster(read, e, seg.end, out); continue; }
      if (e.id === ID.INFO || e.id === ID.TRACKS) {
        const b = await read(e.data, e.size);
        if (e.id === ID.INFO) for (const k of kids(b, 0, b.length)) { if (k.id === ID.SCALE) out.scale = uint(b, k.s, k.e) || 1e6; if (k.id === ID.DURATION) out.infoDur = float(b, k.s, k.e); }
        else for (const k of kids(b, 0, b.length)) if (k.id === ID.ENTRY) { const t = trackOf(b, k.s, k.e); out.tracks.push(t); out.byNum.set(t.id, t); }
      }
      q = e.unknown ? e.data : e.end;
    }
    let last = 0;
    for (const t of out.tracks) {
      const s = t.samples;
      for (let k = 0; k < s.length; k++) if (!s[k].dur) s[k].dur = k + 1 < s.length ? Math.max(0, s[k + 1].pts - s[k].pts) : (k ? s[k - 1].dur : 0);
      t.duration = s.length ? s[s.length - 1].pts + s[s.length - 1].dur : 0;
      last = Math.max(last, t.duration);
      delete t.priv; delete t.defDur;
    }
    out.duration = out.infoDur ? (out.infoDur * out.scale) / 1e9 : last;
    return { duration: out.duration, tracks: out.tracks };
  }
  return { isWebm, demux, codecOf, vint };
});
