# Slop Unzip (unzip/)

An archive extractor: opens ZIP, RAR, 7z, TAR, TAR.GZ, GZ, BZ2, XZ, CAB, ISO, CPIO, AR and LHA in the browser, shows the
folder tree, previews files and extracts one, the ticked ones or all; also makes a new ZIP from dropped files and
folders. Nothing is uploaded. Registry id `unzip` (shared/apps.js), group business, `tool: true`.

## Readers

| Format | Read by | Notes |
|---|---|---|
| ZIP | `js/core/zip-read.js` | the central directory only to list (a 4 GB ZIP lists from its last kilobytes); ZIP64, data descriptors, a prefix (self-extractors), Info-ZIP Unicode names, CP437 or a chosen encoding; Store and Deflate (DecompressionStream), each entry checked against its CRC |
| ZIP passwords | `js/core/zip-crypt.js`, `js/core/zip-aes.js` | ZipCrypto; WinZip AES 128/192/256 (PBKDF2 by Web Crypto, AES-CTR and HMAC-SHA1 written out, streamed) |
| TAR | `js/core/tar.js` | headers only to list (a 1 MB window), entries are slices; ustar, GNU long names, PAX, links |
| GZ, TGZ | `js/core/gz.js` | DecompressionStream('gzip') into a Blob, then TAR or the one file |
| everything else | `js/engine/` | libarchive in WebAssembly (vendor/libarchive, built by tools/libarchive/build.sh), in a worker that reads the File with FileReaderSync as libarchive asks; also a ZIP with bzip2, LZMA or XZ entries |

`js/archive.js` picks the reader (`js/core/detect.js`: the first bytes, the name only for ties) and gives every format the
same entries; `js/core/tree.js` makes the folder tree and safe names (no `..`, drive letters or Windows-refused
characters: a "zip slip" name stays inside, and the panel warns).

Not yet: encrypted 7z and RAR (libarchive has no decryption for them), split archives (.z01, .part2.rar, .001),
Zstandard, Deflate64, DMG. Each says so in plain words (`unzip.err.<code>`, `js/util.js` words()).

## Layout and flow

SlopFrame (shared/frame): the list is the tree (`js/tree-view.js` draws only the rows in sight; `js/tree-keys.js` the
pointer and the ARIA tree keys; tabs over it for several archives and the new ZIP, `js/tabs.js` on the shared strip SlopPaneTabs, shared/doctabs/pane-tabs.js), the view the file in
hand (`js/preview.js`), the panel (`js/panel.js`) the archive's facts, password, names' encoding, the file's actions and
the extract settings, with Extract all / Extract N ticked, Save to Slop Drive and Download as ZIP at its foot (a new ZIP:
name, compression, Make ZIP). Phones (≤ 900 px): the tree is the page, a file opens over it, the panel a bottom sheet
whose foot stays.

In: one intake spec `unzip` (`js/main.js`): an archive opens as a tab; any other file, a dropped folder's files, or a drop
on the new ZIP's tab go into the new ZIP (`js/pack.js`). Out (`js/extract.js`, `js/save.js`): a folder by
showDirectoryPicker where the browser has it (each file streamed to disk; an existing file kept beside, replaced or
skipped), else downloads after asking; Slop Drive with the folders made; one ZIP (`js/core/zip-write.js`: a ZIP's
entries copied raw); Open in… through SlopOuttake. Undo (shared/ui/undo.js) for what is taken out of a new ZIP.

Commands: `js/commands.js` (Ctrl+K; Ctrl+Enter is the panel's main button), `js/ai-commands.js` (open_archive,
list_entries, get_file_text, tick_files, new_zip, add_files, add_text_file, remove_files, save_to_drive, download_zip).

## Tests

Node: `tests/node/unzip-zip.test.mjs`, `unzip-tar.test.mjs`, `unzip-aes.test.mjs` (fixtures in `tests/unzip/fixtures.js`:
made with Python, and from the libarchive test suite). Browser: `tests/unzip/unzip.test.html` (the real page: sample,
keys, search, ZIP and folder output, downloads, TAR.GZ, RAR 4/5 and 7z through the engine, passwords, errors, the new
ZIP, phone, Swedish, the assistant), `tests/a11y/sweep-63.test.html` (contrast in every theme).
