/* Slop Unzip: ZIP's old password protection (PKWARE "traditional" encryption, ZipCrypto: what Windows, 7-Zip and
 * Info-ZIP write by default for a ZIP with a password). Three keys stirred with CRC-32 by the password, then by every
 * byte; a 12-byte header first, whose last byte tells a wrong password at once (about 1 in 256 wrong ones pass that
 * check, and the entry's CRC catches them). The cipher is weak; it is here to open such files, never to make them.
 * UMD factory: needs bytes.js.
 *   decrypt(password, checkByte) → TransformStream: the encrypted bytes in, the plain (still compressed) bytes out; it
 *       errors with code 'badpass' when the header's check byte does not match
 *   keys(password) → { next(byte) } the keystream, for the tests */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else { const U = (root.SlopUnzip = root.SlopUnzip || {}); U.zipCrypt = factory(U.bytes); }
})(typeof window !== 'undefined' ? window : globalThis, function (B) {
  'use strict';
  const enc = new TextEncoder();
  function keys(password) {
    let k0 = 0x12345678, k1 = 0x23456789, k2 = 0x34567890;
    const update = (c) => {
      k0 = B.crcByte(k0, c);
      k1 = (Math.imul((k1 + (k0 & 255)) >>> 0, 134775813) + 1) >>> 0;
      k2 = B.crcByte(k2, k1 >>> 24);
    };
    for (const c of enc.encode(password)) update(c);
    return {
      /** One encrypted byte in, its plain byte out (the keys move on with the plain byte). */
      next(c) { const t = (k2 | 2) & 0xffff, p = c ^ ((Math.imul(t, t ^ 1) >>> 8) & 255); update(p); return p; },
    };
  }
  function decrypt(password, checkByte) {
    const k = keys(password);
    let head = 0, last = 0;
    return new TransformStream({
      transform(chunk, ctl) {
        const out = new Uint8Array(chunk.length);
        let o = 0;
        for (let i = 0; i < chunk.length; i++) {
          const p = k.next(chunk[i]);
          if (head < 12) { head++; last = p; if (head === 12 && last !== checkByte) { ctl.error(B.fail('badpass', 'Wrong password')); return; } }
          else out[o++] = p;
        }
        if (o) ctl.enqueue(o === out.length ? out : out.subarray(0, o));
      },
      flush(ctl) { if (head < 12) ctl.error(B.fail('damaged', 'The encrypted entry is too short')); },
    });
  }
  return { decrypt, keys };
});
