/* Slop Unzip: WinZip AES, the strong ZIP password (AES-128, 192 or 256; what 7-Zip, WinZip and WinRAR write when AES is
 * chosen). The keys come from the password by PBKDF2-HMAC-SHA1 with 1000 rounds (Web Crypto), a 2-byte value tells a
 * wrong password at once, the data is AES in counter mode with a little-endian counter from 1, and an HMAC-SHA1 of the
 * encrypted bytes (its first 10 bytes stored after them) proves the data and the password right. Web Crypto has neither
 * that counter nor a streaming HMAC, so AES (encryption only: counter mode needs no other) and SHA-1 are written out here
 * from FIPS-197 and FIPS-180, a block at a time, so a big entry streams through in little memory. UMD factory: needs
 * bytes.js.
 *   decrypt(password, strength) → TransformStream: salt, check value, data and code in; the plain (still compressed)
 *       bytes out; it errors with 'badpass' for a wrong password and 'crc' when the code does not match
 *   aes(key) → { block(in16, out16) }   sha1() → { update(bytes), digest() }   hmac(key) → { update, digest }  (tests) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else { const U = (root.SlopUnzip = root.SlopUnzip || {}); U.zipAes = factory(U.bytes); }
})(typeof window !== 'undefined' ? window : globalThis, function (B) {
  'use strict';
  // The S-box from the inverse in GF(2^8) and the affine map, and the four round tables (bytes 2s, s, s, 3s, rotated).
  const S = new Uint8Array(256), T0 = new Uint32Array(256), T1 = new Uint32Array(256), T2 = new Uint32Array(256), T3 = new Uint32Array(256);
  (function () {
    const x2 = (a) => ((a << 1) ^ (a & 0x80 ? 0x11b : 0)) & 255, exp = new Uint8Array(256), log = new Uint8Array(256);
    for (let i = 0, v = 1; i < 255; i++) { exp[i] = v; log[v] = i; v ^= x2(v); }
    const rot = (b, n) => ((b << n) | (b >> (8 - n))) & 255;
    for (let a = 0; a < 256; a++) {
      const inv = a ? exp[(255 - log[a]) % 255] : 0, s = inv ^ rot(inv, 1) ^ rot(inv, 2) ^ rot(inv, 3) ^ rot(inv, 4) ^ 0x63;
      S[a] = s;
      const w = ((x2(s) << 24) | (s << 16) | (s << 8) | (x2(s) ^ s)) >>> 0;
      T0[a] = w; T1[a] = ((w >>> 8) | (w << 24)) >>> 0; T2[a] = ((w >>> 16) | (w << 16)) >>> 0; T3[a] = ((w >>> 24) | (w << 8)) >>> 0;
    }
  })();
  function aes(key) {
    const nk = key.length / 4, nr = nk + 6, w = new Uint32Array(4 * (nr + 1));
    for (let i = 0; i < nk; i++) w[i] = ((key[4 * i] << 24) | (key[4 * i + 1] << 16) | (key[4 * i + 2] << 8) | key[4 * i + 3]) >>> 0;
    const sub = (x) => ((S[x >>> 24] << 24) | (S[(x >>> 16) & 255] << 16) | (S[(x >>> 8) & 255] << 8) | S[x & 255]) >>> 0;
    for (let i = nk, rc = 1; i < w.length; i++) {
      let x = w[i - 1];
      if (i % nk === 0) { x = (sub(((x << 8) | (x >>> 24)) >>> 0) ^ (rc << 24)) >>> 0; rc = ((rc << 1) ^ (rc & 0x80 ? 0x11b : 0)) & 255; }
      else if (nk > 6 && i % nk === 4) x = sub(x);
      w[i] = (w[i - nk] ^ x) >>> 0;
    }
    function block(src, dst) {
      let s0 = ((src[0] << 24) | (src[1] << 16) | (src[2] << 8) | src[3]) ^ w[0], s1 = ((src[4] << 24) | (src[5] << 16) | (src[6] << 8) | src[7]) ^ w[1];
      let s2 = ((src[8] << 24) | (src[9] << 16) | (src[10] << 8) | src[11]) ^ w[2], s3 = ((src[12] << 24) | (src[13] << 16) | (src[14] << 8) | src[15]) ^ w[3];
      for (let r = 1; r < nr; r++) {
        const k = 4 * r;
        const t0 = T0[s0 >>> 24] ^ T1[(s1 >>> 16) & 255] ^ T2[(s2 >>> 8) & 255] ^ T3[s3 & 255] ^ w[k];
        const t1 = T0[s1 >>> 24] ^ T1[(s2 >>> 16) & 255] ^ T2[(s3 >>> 8) & 255] ^ T3[s0 & 255] ^ w[k + 1];
        const t2 = T0[s2 >>> 24] ^ T1[(s3 >>> 16) & 255] ^ T2[(s0 >>> 8) & 255] ^ T3[s1 & 255] ^ w[k + 2];
        const t3 = T0[s3 >>> 24] ^ T1[(s0 >>> 16) & 255] ^ T2[(s1 >>> 8) & 255] ^ T3[s2 & 255] ^ w[k + 3];
        s0 = t0; s1 = t1; s2 = t2; s3 = t3;
      }
      const k = 4 * nr, out = [
        ((S[s0 >>> 24] << 24) | (S[(s1 >>> 16) & 255] << 16) | (S[(s2 >>> 8) & 255] << 8) | S[s3 & 255]) ^ w[k],
        ((S[s1 >>> 24] << 24) | (S[(s2 >>> 16) & 255] << 16) | (S[(s3 >>> 8) & 255] << 8) | S[s0 & 255]) ^ w[k + 1],
        ((S[s2 >>> 24] << 24) | (S[(s3 >>> 16) & 255] << 16) | (S[(s0 >>> 8) & 255] << 8) | S[s1 & 255]) ^ w[k + 2],
        ((S[s3 >>> 24] << 24) | (S[(s0 >>> 16) & 255] << 16) | (S[(s1 >>> 8) & 255] << 8) | S[s2 & 255]) ^ w[k + 3]];
      for (let i = 0; i < 4; i++) { dst[4 * i] = out[i] >>> 24; dst[4 * i + 1] = (out[i] >>> 16) & 255; dst[4 * i + 2] = (out[i] >>> 8) & 255; dst[4 * i + 3] = out[i] & 255; }
    }
    return { block };
  }

  /** SHA-1 over bytes given in pieces. */
  function sha1() {
    const h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]), W = new Uint32Array(80), buf = new Uint8Array(64);
    let fill = 0, total = 0;
    function chunk(b, o) {
      for (let i = 0; i < 16; i++) W[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
      for (let i = 16; i < 80; i++) { const x = W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16]; W[i] = (x << 1) | (x >>> 31); }
      let a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4];
      for (let i = 0; i < 80; i++) {
        const f = i < 20 ? (bb & c) | (~bb & d) : i < 40 ? bb ^ c ^ d : i < 60 ? (bb & c) | (bb & d) | (c & d) : bb ^ c ^ d;
        const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
        const x = (((a << 5) | (a >>> 27)) + f + e + k + W[i]) >>> 0;
        e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = x;
      }
      h[0] += a; h[1] += bb; h[2] += c; h[3] += d; h[4] += e;
    }
    function update(b) {
      let i = 0;
      total += b.length;
      if (fill) { while (fill < 64 && i < b.length) buf[fill++] = b[i++]; if (fill === 64) { chunk(buf, 0); fill = 0; } }
      for (; i + 64 <= b.length; i += 64) chunk(b, i);
      while (i < b.length) buf[fill++] = b[i++];
    }
    function digest() {
      const bits = total * 8, pad = new Uint8Array(((fill < 56 ? 56 : 120) - fill) + 8);
      pad[0] = 0x80;
      const v = new DataView(pad.buffer);
      v.setUint32(pad.length - 8, Math.floor(bits / 4294967296)); v.setUint32(pad.length - 4, bits >>> 0);
      update(pad);
      const out = new Uint8Array(20);
      for (let i = 0; i < 5; i++) { out[4 * i] = h[i] >>> 24; out[4 * i + 1] = (h[i] >>> 16) & 255; out[4 * i + 2] = (h[i] >>> 8) & 255; out[4 * i + 3] = h[i] & 255; }
      return out;
    }
    return { update, digest };
  }
  function hmac(key) {
    const k = new Uint8Array(64);
    k.set(key.length > 64 ? sha1Of(key) : key);
    const inner = sha1(), outer = sha1();
    inner.update(k.map((x) => x ^ 0x36)); outer.update(k.map((x) => x ^ 0x5c));
    return { update: (b) => inner.update(b), digest: () => { outer.update(inner.digest()); return outer.digest(); } };
  }
  const sha1Of = (b) => { const s = sha1(); s.update(b); return s.digest(); };

  const SALT = { 1: 8, 2: 12, 3: 16 };
  async function keys(password, salt, strength) {
    const kl = SALT[strength] * 2, C = globalThis.crypto && globalThis.crypto.subtle;
    if (!C) throw B.fail('aes', 'No Web Crypto here');
    const base = await C.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await C.deriveBits({ name: 'PBKDF2', salt, iterations: 1000, hash: 'SHA-1' }, base, (2 * kl + 2) * 8));
    return { cipher: aes(bits.subarray(0, kl)), mac: hmac(bits.subarray(kl, 2 * kl)), check: bits.subarray(2 * kl) };
  }
  function decrypt(password, strength) {
    const saltLen = SALT[strength];
    if (!saltLen) throw B.fail('aes', 'An unknown AES strength');
    let head = new Uint8Array(0), k = null, tail = new Uint8Array(0), n = 0;
    const ctr = new Uint8Array(16), pad = new Uint8Array(16);
    let used = 16;
    /** Undoes the counter mode on bytes (the counter little-endian from 1, a new block every 16 bytes). */
    function run(b) {
      const out = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) {
        if (used === 16) { for (let j = 0; j < 16 && ++ctr[j] === 256; j++) ctr[j] = 0; k.cipher.block(ctr, pad); used = 0; }
        out[i] = b[i] ^ pad[used++];
      }
      return out;
    }
    return new TransformStream({
      async transform(chunk, ctl) {
        let b = chunk;
        if (!k) {
          const all = new Uint8Array(head.length + b.length); all.set(head); all.set(b, head.length);
          if (all.length < saltLen + 2) { head = all; return; }
          k = await keys(password, all.slice(0, saltLen), strength);
          if (k.check[0] !== all[saltLen] || k.check[1] !== all[saltLen + 1]) { ctl.error(B.fail('badpass', 'Wrong password')); return; }
          b = all.subarray(saltLen + 2);
        }
        const joined = new Uint8Array(tail.length + b.length); joined.set(tail); joined.set(b, tail.length);
        const keepFrom = Math.max(0, joined.length - 10), data = joined.subarray(0, keepFrom);
        tail = joined.slice(keepFrom);
        if (data.length) { k.mac.update(data); n += data.length; ctl.enqueue(run(data)); }
      },
      flush(ctl) {
        if (!k || tail.length < 10) { ctl.error(B.fail('damaged', 'The encrypted entry is too short')); return; }
        const code = k.mac.digest();
        for (let i = 0; i < 10; i++) if (code[i] !== tail[i]) { ctl.error(B.fail('crc', 'The authentication code does not match')); return; }
      },
    });
  }
  return { decrypt, aes, sha1, hmac };
});
