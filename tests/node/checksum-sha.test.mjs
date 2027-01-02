// Checksum's sliced hashing (checksum/js/sha.js): SHA-1, SHA-256, SHA-384 and SHA-512 fed in pieces give the same hex as
// Node's crypto for the empty input, the FIPS "abc" vectors and random data cut at every awkward place (block edges,
// the padding's length field), and hashFile reads a Blob in slices.
// Covers: checksum/js/sha.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import '../../checksum/js/sha.js';

const S = globalThis.SlopSha;
const NODE = { 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-384': 'sha384', 'SHA-512': 'sha512' };
const want = (alg, bytes) => createHash(NODE[alg]).update(bytes).digest('hex');
/** The hash of bytes fed in pieces of these sizes (the rest at the end). */
function inPieces(alg, bytes, sizes) {
  const h = S.create(alg);
  let at = 0;
  for (const n of sizes) { h.update(bytes.subarray(at, at + n)); at += n; }
  h.update(bytes.subarray(at));
  return h.digest();
}

test('the published "abc" vectors', () => {
  const abc = new TextEncoder().encode('abc');
  assert.equal(inPieces('SHA-1', abc, []), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.equal(inPieces('SHA-256', abc, []), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(inPieces('SHA-384', abc, []), want('SHA-384', abc));
  assert.equal(inPieces('SHA-512', abc, [1]), 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f');
});

test('every length around the block and padding edges, whole and in pieces, matches Node', () => {
  const data = randomBytes(300);
  for (const alg of S.algorithms) {
    for (let n = 0; n <= 260; n++) {
      const bytes = new Uint8Array(data.subarray(0, n));
      assert.equal(inPieces(alg, bytes, []), want(alg, bytes), `${alg} of ${n} bytes`);
      assert.equal(inPieces(alg, bytes, [1, 63, 7, 129]), want(alg, bytes), `${alg} of ${n} bytes in pieces`);
    }
  }
});

test('hashFile reads a Blob a slice at a time and says how far it is', async () => {
  const bytes = randomBytes(1 << 20), seen = [];
  for (const alg of S.algorithms) {
    const hex = await S.hashFile(alg, new Blob([bytes]), { slice: 100000, onProgress: (done, total) => seen.push([done, total]) });
    assert.equal(hex, want(alg, bytes), alg);
  }
  assert.deepEqual(seen.at(-1), [1 << 20, 1 << 20]);
  assert.equal(await S.hashFile('SHA-256', new Blob([])), want('SHA-256', new Uint8Array(0)));
  assert.throws(() => S.create('MD5'), /Unknown hash/);
});
