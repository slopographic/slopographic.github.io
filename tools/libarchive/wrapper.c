/* Slop Unzip's archive engine: a thin C layer over libarchive, built to WebAssembly by tools/libarchive/build.sh into
 * vendor/libarchive/libarchive.js and .wasm. It reads RAR, 7z, XZ, BZ2, CAB, ISO, CPIO, AR, LHA and the rest of
 * libarchive's formats for unzip/js/engine/worker.js.
 *
 * The archive is never copied into the WebAssembly memory as a whole: libarchive asks for bytes through the read, skip
 * and seek callbacks below, and the worker answers each request from the page's File with FileReaderSync (uzRead), so a
 * 4 GB archive opens with about 1 MB of buffer. One handle is one pass over the archive: uz_next moves to the next
 * entry, uz_read reads its data in pieces, uz_skip passes over it. With raw, a file that is only compressed (notes.txt.xz)
 * is one entry, its format "raw".
 *
 * Built without a crypto library (no OpenSSL, Nettle or mbed TLS): ZIP's old PKWARE encryption still opens with a
 * password, AES-encrypted entries report that they cannot be read. */
#include <emscripten.h>
#include <archive.h>
#include <archive_entry.h>
#include <errno.h>
#include <locale.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Reads len bytes at pos from the worker's file number src into buf; returns the count, or -1. */
EM_JS(int, uz_js_read, (int src, double pos, void *buf, int len), {
  var bytes = Module.uzRead(src, pos, len);
  if (!bytes) return -1;
  HEAPU8.set(bytes, buf);
  return bytes.length;
});

typedef struct { int src; double size; double pos; void *buf; int cap; } Source;
typedef struct { struct archive *a; struct archive_entry *e; Source in; int status; } Handle;

static la_ssize_t on_read(struct archive *a, void *data, const void **out) {
  Source *s = data;
  double left = s->size - s->pos;
  int n = left < s->cap ? (int)left : s->cap;
  *out = s->buf;
  if (n <= 0) return 0;
  int got = uz_js_read(s->src, s->pos, s->buf, n);
  if (got < 0) { archive_set_error(a, EIO, "The file could not be read"); return ARCHIVE_FATAL; }
  s->pos += got;
  return got;
}
static la_int64_t on_skip(struct archive *a, void *data, la_int64_t want) {
  Source *s = data;
  double left = s->size - s->pos;
  if (want < 0) return 0;
  if ((double)want > left) want = (la_int64_t)left;
  s->pos += (double)want;
  return want;
}
static la_int64_t on_seek(struct archive *a, void *data, la_int64_t offset, int whence) {
  Source *s = data;
  double to = whence == SEEK_SET ? (double)offset : whence == SEEK_CUR ? s->pos + (double)offset : s->size + (double)offset;
  if (to < 0) return ARCHIVE_FATAL;
  if (to > s->size) to = s->size;
  s->pos = to;
  return (la_int64_t)to;
}
static int on_close(struct archive *a, void *data) { return ARCHIVE_OK; }

/** Opens file number src (size bytes) for one pass. raw: also take a single compressed file (.xz, .bz2, .lzma, .Z) as
 *  one entry. pass: a password to try, or an empty string. Read uz_status for the result (ARCHIVE_OK is 0). */
EMSCRIPTEN_KEEPALIVE Handle *uz_open(int src, double size, int raw, const char *pass) {
  setlocale(LC_ALL, "C.UTF-8");
  Handle *h = calloc(1, sizeof(Handle));
  if (!h) return NULL;
  h->in.src = src; h->in.size = size; h->in.cap = 1 << 20; h->in.buf = malloc(h->in.cap);
  h->a = archive_read_new();
  archive_read_support_filter_all(h->a);
  /* the formats people send each other; not mtree or WARC, whose readers would claim a plain text file */
  archive_read_support_format_7zip(h->a);
  archive_read_support_format_ar(h->a);
  archive_read_support_format_cab(h->a);
  archive_read_support_format_cpio(h->a);
  archive_read_support_format_empty(h->a);
  archive_read_support_format_iso9660(h->a);
  archive_read_support_format_lha(h->a);
  archive_read_support_format_rar(h->a);
  archive_read_support_format_rar5(h->a);
  archive_read_support_format_tar(h->a);
  archive_read_support_format_zip(h->a);
  if (raw) archive_read_support_format_raw(h->a);
  if (pass && *pass) archive_read_add_passphrase(h->a, pass);
  archive_read_set_read_callback(h->a, on_read);
  archive_read_set_skip_callback(h->a, on_skip);
  archive_read_set_seek_callback(h->a, on_seek);
  archive_read_set_close_callback(h->a, on_close);
  archive_read_set_callback_data(h->a, &h->in);
  h->status = archive_read_open1(h->a);
  return h;
}
EMSCRIPTEN_KEEPALIVE int uz_status(Handle *h) { return h->status; }

/** The next entry: 1 when there is one (0 at the end, -1 on an error; uz_error says why). */
EMSCRIPTEN_KEEPALIVE int uz_next(Handle *h) {
  int r = archive_read_next_header(h->a, &h->e);
  h->status = r;
  if (r == ARCHIVE_EOF) return 0;
  if (r == ARCHIVE_OK || r == ARCHIVE_WARN) return 1;
  return -1;
}
EMSCRIPTEN_KEEPALIVE const char *uz_path(Handle *h) {
  const char *p = archive_entry_pathname_utf8(h->e);
  return p ? p : archive_entry_pathname(h->e);
}
EMSCRIPTEN_KEEPALIVE double uz_size(Handle *h) { return archive_entry_size_is_set(h->e) ? (double)archive_entry_size(h->e) : -1; }
EMSCRIPTEN_KEEPALIVE double uz_mtime(Handle *h) {
  if (!archive_entry_mtime_is_set(h->e)) return -1;
  return (double)archive_entry_mtime(h->e) * 1000.0 + (double)archive_entry_mtime_nsec(h->e) / 1e6;
}
EMSCRIPTEN_KEEPALIVE int uz_type(Handle *h) { return (int)archive_entry_filetype(h->e); }
EMSCRIPTEN_KEEPALIVE int uz_encrypted(Handle *h) { return archive_entry_is_encrypted(h->e); }
EMSCRIPTEN_KEEPALIVE const char *uz_link(Handle *h) {
  const char *l = archive_entry_symlink_utf8(h->e);
  if (!l) l = archive_entry_symlink(h->e);
  if (!l) l = archive_entry_hardlink_utf8(h->e);
  if (!l) l = archive_entry_hardlink(h->e);
  return l ? l : "";
}
/** Reads up to len bytes of the current entry's data into buf: the count, 0 at its end, a negative status on an error. */
EMSCRIPTEN_KEEPALIVE int uz_read(Handle *h, void *buf, int len) {
  la_ssize_t n = archive_read_data(h->a, buf, (size_t)len);
  return (int)n;
}
EMSCRIPTEN_KEEPALIVE int uz_skip(Handle *h) { return archive_read_data_skip(h->a); }
EMSCRIPTEN_KEEPALIVE const char *uz_error(Handle *h) { const char *s = archive_error_string(h->a); return s ? s : ""; }
EMSCRIPTEN_KEEPALIVE int uz_errno(Handle *h) { return archive_errno(h->a); }
EMSCRIPTEN_KEEPALIVE const char *uz_format(Handle *h) { const char *s = archive_format_name(h->a); return s ? s : ""; }
EMSCRIPTEN_KEEPALIVE int uz_format_code(Handle *h) { return archive_format(h->a); }
EMSCRIPTEN_KEEPALIVE int uz_filter_count(Handle *h) { return archive_filter_count(h->a); }
EMSCRIPTEN_KEEPALIVE const char *uz_filter(Handle *h, int i) { const char *s = archive_filter_name(h->a, i); return s ? s : ""; }
EMSCRIPTEN_KEEPALIVE void uz_close(Handle *h) {
  if (!h) return;
  archive_read_free(h->a);
  free(h->in.buf);
  free(h);
}
EMSCRIPTEN_KEEPALIVE const char *uz_version(void) { return archive_version_details(); }
