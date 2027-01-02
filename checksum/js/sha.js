/* Checksum: SHA-1, SHA-256, SHA-384 and SHA-512 fed a slice at a time, for files too big to read whole (Web Crypto's
 * digest takes the whole file at once). Plain JS; the round constants are worked out at load from the primes, as the
 * standard (FIPS 180-4) defines them, so there is no table to mistype. Classic script, before checksum.js:
 *   const h = SlopSha.create('SHA-256'); h.update(bytes); … h.digest()   → lower-case hex
 *   await SlopSha.hashFile('SHA-512', file, { slice, onProgress(done, total), stop() })   → hex (reads the file in
 *     slices), or null when stop() said true between two slices (the page moved on to another file) */
(function (g) {
  'use strict';
  if (g.SlopSha) return;
  const B32 = 1n << 32n, B64 = 1n << 64n;
  const PRIMES = [];
  for (let n = 2; PRIMES.length < 80; n++) if (PRIMES.every((p) => n % p)) PRIMES.push(n);
  /** The integer root (k = 2n or 3n) of a BigInt, by Newton's method. */
  function iroot(x, k) {
    let r = 1n << BigInt(Math.ceil(x.toString(2).length / Number(k)));
    for (;;) {
      const next = ((k - 1n) * r + x / r ** (k - 1n)) / k;
      if (next >= r) return r;
      r = next;
    }
  }
  /** The first 64 bits of the fraction of a prime's square (k 2n) or cube (3n) root, as [high, low] 32-bit ints. */
  const frac = (p, k) => { const v = iroot(BigInt(p) << (64n * k), k) % B64; return [Number(v / B32) | 0, Number(v % B32) | 0]; };
  const K64 = new Int32Array(160), SQ = new Int32Array(32);
  PRIMES.forEach((p, i) => { const [h, l] = frac(p, 3n); K64[2 * i] = h; K64[2 * i + 1] = l; });
  for (let i = 0; i < 16; i++) { const [h, l] = frac(PRIMES[i], 2n); SQ[2 * i] = h; SQ[2 * i + 1] = l; }
  const K32 = K64.filter((v, i) => i % 2 === 0).slice(0, 64);   // SHA-256: the high halves

  function sha1Block(H, W, v, o) {
    for (let i = 0; i < 16; i++) W[i] = v.getInt32(o + 4 * i);
    for (let i = 16; i < 80; i++) { const x = W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16]; W[i] = (x << 1) | (x >>> 31); }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4];
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (b & c) | (~b & d) : i < 40 || i >= 60 ? b ^ c ^ d : (b & c) | (b & d) | (c & d);
      const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const tmp = (((a << 5) | (a >>> 27)) + f + e + k + W[i]) | 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = tmp;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e;
  }

  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  function sha256Block(H, W, v, o) {
    for (let i = 0; i < 16; i++) W[i] = v.getInt32(o + 4 * i);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3), s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], gg = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & gg)) + K32[i] + W[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = gg; gg = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += gg; H[7] += h;
  }

  // SHA-512 on pairs of 32-bit ints [high, low]; a sum adds the low halves as numbers and carries into the high half.
  const HI = 4294967296;
  function add64(H, i, h, l) { const s = (H[i + 1] >>> 0) + (l >>> 0); H[i] = (H[i] + h + ((s / HI) | 0)) | 0; H[i + 1] = s | 0; }
  function sha512Block(H, W, v, o) {
    for (let i = 0; i < 32; i++) W[i] = v.getInt32(o + 4 * i);
    for (let i = 16; i < 80; i++) {
      const xh = W[2 * i - 4], xl = W[2 * i - 3], yh = W[2 * i - 30], yl = W[2 * i - 29];
      const s1h = ((xh >>> 19) | (xl << 13)) ^ ((xl >>> 29) | (xh << 3)) ^ (xh >>> 6);
      const s1l = ((xl >>> 19) | (xh << 13)) ^ ((xh >>> 29) | (xl << 3)) ^ ((xl >>> 6) | (xh << 26));
      const s0h = ((yh >>> 1) | (yl << 31)) ^ ((yh >>> 8) | (yl << 24)) ^ (yh >>> 7);
      const s0l = ((yl >>> 1) | (yh << 31)) ^ ((yl >>> 8) | (yh << 24)) ^ ((yl >>> 7) | (yh << 25));
      const l = (s1l >>> 0) + (W[2 * i - 13] >>> 0) + (s0l >>> 0) + (W[2 * i - 31] >>> 0);
      W[2 * i] = (s1h + W[2 * i - 14] + s0h + W[2 * i - 32] + ((l / HI) | 0)) | 0;
      W[2 * i + 1] = l | 0;
    }
    let ah = H[0], al = H[1], bh = H[2], bl = H[3], ch = H[4], cl = H[5], dh = H[6], dl = H[7];
    let eh = H[8], el = H[9], fh = H[10], fl = H[11], gh = H[12], gl = H[13], hh = H[14], hl = H[15];
    for (let i = 0; i < 80; i++) {
      const S1h = ((eh >>> 14) | (el << 18)) ^ ((eh >>> 18) | (el << 14)) ^ ((el >>> 9) | (eh << 23));
      const S1l = ((el >>> 14) | (eh << 18)) ^ ((el >>> 18) | (eh << 14)) ^ ((eh >>> 9) | (el << 23));
      const chh = (eh & fh) ^ (~eh & gh), chl = (el & fl) ^ (~el & gl);
      const t1l = (hl >>> 0) + (S1l >>> 0) + (chl >>> 0) + (K64[2 * i + 1] >>> 0) + (W[2 * i + 1] >>> 0);
      const t1h = (hh + S1h + chh + K64[2 * i] + W[2 * i] + ((t1l / HI) | 0)) | 0;
      const S0h = ((ah >>> 28) | (al << 4)) ^ ((al >>> 2) | (ah << 30)) ^ ((al >>> 7) | (ah << 25));
      const S0l = ((al >>> 28) | (ah << 4)) ^ ((ah >>> 2) | (al << 30)) ^ ((ah >>> 7) | (al << 25));
      const mh = (ah & bh) ^ (ah & ch) ^ (bh & ch), ml = (al & bl) ^ (al & cl) ^ (bl & cl);
      const t2l = (S0l >>> 0) + (ml >>> 0), t2h = (S0h + mh + ((t2l / HI) | 0)) | 0;
      hh = gh; hl = gl; gh = fh; gl = fl; fh = eh; fl = el;
      const el2 = (dl >>> 0) + (t1l >>> 0);
      eh = (dh + t1h + ((el2 / HI) | 0)) | 0; el = el2 | 0;
      dh = ch; dl = cl; ch = bh; cl = bl; bh = ah; bl = al;
      const al2 = (t1l >>> 0) + (t2l >>> 0);
      ah = (t1h + t2h + ((al2 / HI) | 0)) | 0; al = al2 | 0;
    }
    add64(H, 0, ah, al); add64(H, 2, bh, bl); add64(H, 4, ch, cl); add64(H, 6, dh, dl);
    add64(H, 8, eh, el); add64(H, 10, fh, fl); add64(H, 12, gh, gl); add64(H, 14, hh, hl);
  }

  const ALGS = {
    'SHA-1': { block: 64, words: 80, len: 8, out: 5, run: sha1Block, iv: () => [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0] },
    'SHA-256': { block: 64, words: 64, len: 8, out: 8, run: sha256Block, iv: () => [...SQ.filter((v, i) => i % 2 === 0).slice(0, 8)] },
    'SHA-384': { block: 128, words: 160, len: 16, out: 12, run: sha512Block, iv: () => [...SQ.slice(16, 32)] },
    'SHA-512': { block: 128, words: 160, len: 16, out: 16, run: sha512Block, iv: () => [...SQ.slice(0, 16)] },
  };

  /** A hash of one of ALGS's names, fed with update(bytes) as often as needed; digest() ends it. */
  function create(alg) {
    const a = ALGS[alg];
    if (!a) throw new Error('Unknown hash ' + alg);
    const H = new Int32Array(a.iv()), W = new Int32Array(a.words), buf = new Uint8Array(a.block), bv = new DataView(buf.buffer);
    let fill = 0, total = 0;
    function update(bytes) {
      let i = 0;
      const n = bytes.length, v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      total += n;
      if (fill) {
        const take = Math.min(n, a.block - fill);
        buf.set(bytes.subarray(0, take), fill); fill += take; i = take;
        if (fill < a.block) return;
        a.run(H, W, bv, 0); fill = 0;
      }
      for (; i + a.block <= n; i += a.block) a.run(H, W, v, i);
      buf.set(bytes.subarray(i), 0); fill = n - i;
    }
    function digest() {
      const bits = BigInt(total) * 8n;
      const pad = new Uint8Array((fill + 1 + a.len <= a.block ? a.block : 2 * a.block) - fill);
      pad[0] = 0x80;
      new DataView(pad.buffer).setBigUint64(pad.length - 8, bits);
      update(pad);
      let hex = '';
      for (let i = 0; i < a.out; i++) hex += (H[i] >>> 0).toString(16).padStart(8, '0');
      return hex;
    }
    return { update, digest };
  }

  /** The hash of a File or Blob, read a slice at a time (default 8 MB): the page stays responsive between slices. */
  async function hashFile(alg, file, o) {
    o = o || {};
    const h = create(alg), size = file.size, step = o.slice || 8 * 1048576;
    for (let at = 0; at < size; at += step) {
      if (o.stop && o.stop()) return null;
      h.update(new Uint8Array(await file.slice(at, Math.min(size, at + step)).arrayBuffer()));
      if (o.onProgress) o.onProgress(Math.min(size, at + step), size);
    }
    return h.digest();
  }

  g.SlopSha = Object.freeze({ create, hashFile, algorithms: Object.keys(ALGS) });
})(typeof window !== 'undefined' ? window : globalThis);
