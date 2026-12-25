// Slop Unzip's pure modules for the Node tests (unzip/js/core/*.js, UMD factories), wired as the page wires them, and the
// test fixtures (tests/unzip/fixtures.js) as bytes.
import { createRequire } from 'node:module';
import { gunzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
export const B = require('../../unzip/js/core/bytes.js');
export const ZIP = require('../../unzip/js/core/zip-read.js')(B);
export const CRYPT = require('../../unzip/js/core/zip-crypt.js')(B);
export const AES = require('../../unzip/js/core/zip-aes.js')(B);
export const ZW = require('../../unzip/js/core/zip-write.js')(B);
export const TAR = require('../../unzip/js/core/tar.js')(B);
export const GZ = require('../../unzip/js/core/gz.js')(B);
export const DETECT = require('../../unzip/js/core/detect.js')(TAR);
export const TREE = require('../../unzip/js/core/tree.js');
export const KINDS = require('../../unzip/js/core/kinds.js');
const FX = require('../unzip/fixtures.js');

/** A fixture as a Blob (gnutar is kept gzipped in the file; this gives the TAR). */
export function fixture(name) {
  if (name === 'gnutar') return new Blob([gunzipSync(Buffer.from(FX.gnutarGz, 'base64'))]);
  return new Blob([Buffer.from(FX[name], 'base64')]);
}
/** Every byte of a stream, as one Uint8Array. */
export async function bytesOf(stream) { return new Uint8Array(await new Response(stream).arrayBuffer()); }
export const text = async (stream) => new TextDecoder().decode(await bytesOf(stream));
