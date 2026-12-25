# vendor/libarchive: Slop Unzip's archive engine

libarchive 3.7.7 built to WebAssembly with Emscripten 3.1.74, for the formats the browser cannot read on its own: RAR (4
and 5), 7z, XZ, BZIP2, LZMA, LZIP, Unix compress (.Z), CAB, ISO 9660, CPIO, AR and LHA, and ZIP entries packed with
bzip2, LZMA or XZ. `unzip/js/engine/worker.js` runs it in a worker; ZIP, TAR and gzip are read in JavaScript
(`unzip/js/core/`).

| File | What |
|---|---|
| `libarchive.js` | Emscripten's loader (a classic script for a worker: `SlopLibarchive(options) → Promise<module>`) |
| `libarchive.wasm` | libarchive, liblzma, zlib and bzip2, with `tools/libarchive/wrapper.c` (the `uz_*` functions) |
| `LICENSE-*.txt` | the licence of each part |

What is inside and its licence (all permissive):

- libarchive 3.7.7, https://libarchive.org: BSD 2-Clause (`LICENSE-libarchive.txt`, its COPYING file)
- liblzma from XZ Utils 5.6.3, https://tukaani.org/xz/: 0BSD (`LICENSE-xz.txt`)
- zlib 1.2.13 (Emscripten's port): the zlib licence (`LICENSE-zlib.txt`)
- bzip2 / libbzip2 1.0.6 (Emscripten's port): the bzip2 licence, BSD-style (`LICENSE-bzip2.txt`)
- Emscripten's runtime and the libc it links (musl), https://emscripten.org: MIT / University of Illinois (`LICENSE-emscripten.txt`)
- `tools/libarchive/wrapper.c`: this repository's MIT licence

No crypto library is linked (no OpenSSL, Nettle or mbed TLS), so the binary holds no code under another licence: ZIP's
classic password (ZipCrypto) still opens, and AES-encrypted entries and encrypted 7z and RAR files report that they
cannot be read.

The archive is never copied into the WebAssembly memory as a whole: libarchive's read, skip and seek callbacks ask the
worker for the bytes they need, and the worker reads them from the File with FileReaderSync.

Rebuild (by hand, when a version changes; the outputs are committed): `bash tools/libarchive/build.sh`. It fetches emsdk
and the pinned sources (checked by SHA-256), builds liblzma and libarchive without their tools, links the wrapper and
copies the licences here.
