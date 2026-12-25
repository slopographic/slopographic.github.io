#!/usr/bin/env bash
# Builds Slop Unzip's archive engine: vendor/libarchive/libarchive.js and libarchive.wasm, from
# tools/libarchive/wrapper.c and pinned releases of libarchive (BSD-2-Clause), liblzma from XZ Utils (0BSD), and
# Emscripten's zlib (zlib) and bzip2 (bzip2-1.0.6, BSD-style) ports. No crypto library is linked (no OpenSSL).
# Run by hand when a version changes; the outputs are committed. Needs curl, tar, make and about 1 GB for emsdk.
#   bash tools/libarchive/build.sh                  builds in a temporary folder
#   WORK=/some/dir bash tools/libarchive/build.sh   keeps the downloads and the build there
set -euo pipefail
EMSDK_VERSION=3.1.74
LIBARCHIVE=3.7.7  LIBARCHIVE_SHA=4cc540a3e9a1eebdefa1045d2e4184831100667e6d7d5b315bb1cbc951f8ddff
XZ=5.6.3          XZ_SHA=b1d45295d3f71f25a4c9101bd7c8d16cb56348bbef3bbc738da0351e17c73317

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OUT="$ROOT/vendor/libarchive"
WORK="${WORK:-$(mktemp -d)}"
PREFIX="$WORK/prefix"
mkdir -p "$WORK" "$PREFIX" "$OUT"
cd "$WORK"

fetch() { # url file sha256
  [ -f "$2" ] || curl -fsSL -o "$2" "$1"
  echo "$3  $2" | sha256sum -c -
}
[ -d emsdk ] || git clone -q --depth 1 https://github.com/emscripten-core/emsdk.git
./emsdk/emsdk install "$EMSDK_VERSION" >/dev/null
./emsdk/emsdk activate "$EMSDK_VERSION" >/dev/null
# shellcheck disable=SC1091
source ./emsdk/emsdk_env.sh >/dev/null 2>&1
embuilder build zlib bzip2 >/dev/null

fetch "https://github.com/tukaani-project/xz/releases/download/v$XZ/xz-$XZ.tar.gz" "xz-$XZ.tar.gz" "$XZ_SHA"
fetch "https://github.com/libarchive/libarchive/releases/download/v$LIBARCHIVE/libarchive-$LIBARCHIVE.tar.gz" "libarchive-$LIBARCHIVE.tar.gz" "$LIBARCHIVE_SHA"

if [ ! -f "$PREFIX/lib/liblzma.a" ]; then
  rm -rf "xz-$XZ" && tar xzf "xz-$XZ.tar.gz"
  (cd "xz-$XZ" && emconfigure ./configure --prefix="$PREFIX" --host=wasm32-unknown-emscripten --disable-shared --enable-static \
    --disable-threads --disable-assembler --disable-xz --disable-xzdec --disable-lzmadec --disable-lzmainfo --disable-scripts \
    --disable-doc --disable-nls --disable-encoders CFLAGS=-O3 >/dev/null && emmake make -j"$(nproc)" >/dev/null && emmake make install >/dev/null)
fi
if [ ! -f "$PREFIX/lib/libarchive.a" ]; then
  rm -rf "libarchive-$LIBARCHIVE" && tar xzf "libarchive-$LIBARCHIVE.tar.gz"
  (cd "libarchive-$LIBARCHIVE" && emconfigure ./configure --prefix="$PREFIX" --host=wasm32-unknown-emscripten --enable-static --disable-shared \
    --disable-bsdtar --disable-bsdcat --disable-bsdcpio --disable-bsdunzip --disable-acl --disable-xattr \
    --without-openssl --without-nettle --without-mbedtls --without-xml2 --without-expat --without-lz4 --without-zstd \
    --without-lzo2 --without-cng --without-libb2 --with-lzma --with-zlib --with-bz2lib \
    CPPFLAGS="-I$PREFIX/include" LDFLAGS="-L$PREFIX/lib" CFLAGS=-O3 >/dev/null \
    && emmake make -j"$(nproc)" libarchive.la >/dev/null && emmake make install-libLTLIBRARIES install-includeHEADERS >/dev/null)
fi

FUNCS='["_uz_open","_uz_status","_uz_next","_uz_path","_uz_size","_uz_mtime","_uz_type","_uz_encrypted","_uz_link","_uz_read","_uz_skip","_uz_error","_uz_errno","_uz_format","_uz_format_code","_uz_filter_count","_uz_filter","_uz_close","_uz_version","_malloc","_free"]'
emcc "$HERE/wrapper.c" -I"$PREFIX/include" "$PREFIX/lib/libarchive.a" "$PREFIX/lib/liblzma.a" -sUSE_ZLIB=1 -sUSE_BZIP2=1 \
  -O3 -sMODULARIZE=1 -sEXPORT_NAME=SlopLibarchive -sENVIRONMENT=worker -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=16MB \
  -sSTACK_SIZE=1MB -sDYNAMIC_EXECUTION=0 -sEXPORTED_FUNCTIONS="$FUNCS" \
  -sEXPORTED_RUNTIME_METHODS='["cwrap","UTF8ToString","stringToNewUTF8","HEAPU8"]' \
  -o "$OUT/libarchive.js"
cp "libarchive-$LIBARCHIVE/COPYING" "$OUT/LICENSE-libarchive.txt"
cp "xz-$XZ/COPYING.0BSD" "$OUT/LICENSE-xz.txt"
cp "$(em-config CACHE)/ports/zlib/zlib-1.3.1/LICENSE" "$OUT/LICENSE-zlib.txt" 2>/dev/null || cp "$(find "$(em-config CACHE)/ports/zlib" -name LICENSE | head -1)" "$OUT/LICENSE-zlib.txt"
cp "$(find "$(em-config CACHE)/ports/bzip2" -name LICENSE | head -1)" "$OUT/LICENSE-bzip2.txt"
cp "$EMSDK/upstream/emscripten/LICENSE" "$OUT/LICENSE-emscripten.txt"
ls -l "$OUT"
