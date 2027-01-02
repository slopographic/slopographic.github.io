// Slop Unzip: WinZip AES (unzip/js/core/zip-aes.js): the AES block cipher against FIPS-197's vectors, SHA-1 and HMAC-SHA1
// against Node's crypto, and AES-128 and AES-256 ZIPs from the libarchive test suite opened with their password.
// Covers: unzip/js/core/zip-aes.js
// Run: node --test tests/node/unzip-aes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, createCipheriv } from 'node:crypto';
import { ZIP, CRYPT, AES, fixture, text } from './unzip-env.mjs';

const hex = (b) => Buffer.from(b).toString('hex');
const bytes = (h) => new Uint8Array(Buffer.from(h, 'hex'));
const open = (blob, e, password) => ZIP.open(blob, e, { password, crypt: CRYPT, aes: AES }).then(text);

test('AES-128, 192 and 256: the FIPS-197 appendix C vectors, and Node\'s AES on random blocks', () => {
  const block = (key, input) => { const out = new Uint8Array(16); AES.aes(bytes(key)).block(bytes(input), out); return hex(out); };
  const pt = '00112233445566778899aabbccddeeff';
  assert.equal(block('000102030405060708090a0b0c0d0e0f', pt), '69c4e0d86a7b0430d8cdb78070b4c55a');
  assert.equal(block('000102030405060708090a0b0c0d0e0f1011121314151617', pt), 'dda97ca4864cdfe06eaf70a0ec0d7191');
  assert.equal(block('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', pt), '8ea2b7ca516745bfeafc49904b496089');
  let seed = 99;
  const rnd = (n) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) >>> 0; b[i] = seed >>> 24; } return b; };
  for (const kl of [16, 24, 32]) for (let i = 0; i < 20; i++) {
    const key = rnd(kl), input = rnd(16), out = new Uint8Array(16);
    AES.aes(key).block(input, out);
    const c = createCipheriv('aes-' + kl * 8 + '-ecb', key, null); c.setAutoPadding(false);
    assert.equal(hex(out), hex(c.update(input)));
  }
});

test('SHA-1 and HMAC-SHA1 in pieces: the same as Node\'s, for every length around the 64-byte blocks', () => {
  const s = AES.sha1(); s.update(new TextEncoder().encode('abc'));
  assert.equal(hex(s.digest()), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000]) {
    const data = new Uint8Array(n).map((_, i) => (i * 7 + n) & 255), h = AES.sha1();
    h.update(data.subarray(0, n >> 1)); h.update(data.subarray(n >> 1));
    assert.equal(hex(h.digest()), createHash('sha1').update(data).digest('hex'), 'length ' + n);
    const key = new Uint8Array(32).fill(n & 255), m = AES.hmac(key);
    m.update(data);
    assert.equal(hex(m.digest()), createHmac('sha1', key).update(data).digest('hex'), 'hmac length ' + n);
  }
});

test('AES ZIPs (WinZip AE-2, 128 and 256 bits, deflated and stored): the password opens them, a wrong one is refused', async () => {
  for (const name of ['aes128', 'aes256', 'aes256stored']) {
    const z = fixture(name), r = await ZIP.list(z), readme = r.entries.find((e) => e.name === 'README');
    assert.ok(readme.aes, name + ': an AES entry');
    assert.equal(readme.size, 6818);
    assert.equal(readme.encrypted, true);
    const t = await open(z, readme, 'password');
    assert.equal(t.length, 6818, name);
    assert.match(t, /libarchive/i);
    await assert.rejects(open(z, readme, 'invalid_pass'), (e) => e.code === 'badpass', name);
    await assert.rejects(open(z, readme, ''), (e) => e.code === 'password', name);
    await assert.rejects(ZIP.open(z, readme, { password: 'password' }), (e) => e.code === 'aes', 'without the AES part: says so');
  }
});

test('a damaged AES entry fails its authentication code', async () => {
  const raw = new Uint8Array(await fixture('aes256stored').arrayBuffer()), r = await ZIP.list(new Blob([raw])), e = r.entries.find((x) => x.name === 'README');
  const start = e.offset + 30 + raw[e.offset + 26] + (raw[e.offset + 27] << 8) + raw[e.offset + 28] + (raw[e.offset + 29] << 8);
  raw[start + 16 + 2 + 100] ^= 1;   // past the salt and the check value: a data byte
  await assert.rejects(open(new Blob([raw]), e, 'password'), (err) => err.code === 'crc');
});
