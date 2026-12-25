// Slop Unzip: TAR and gzip (unzip/js/core/tar.js, gz.js), what a file is (detect.js), the folder tree (tree.js) and
// the kinds of files inside (kinds.js), on archives made with Python's tarfile and gzip.
// Covers: unzip/js/core/tar.js, unzip/js/core/gz.js, unzip/js/core/detect.js, unzip/js/core/tree.js, unzip/js/core/kinds.js
// Run: node --test tests/node/unzip-tar.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { B, TAR, GZ, DETECT, TREE, KINDS, fixture, text } from './unzip-env.mjs';

const head = async (blob) => B.at(blob, 0, 65536);

test('a GNU TAR: a long name, a folder, a symbolic link and a hard link that opens as its file', async () => {
  const t = fixture('gnutar'), r = await TAR.list(t);
  const names = r.entries.map((e) => e.name);
  assert.deepEqual(names, ['project/', 'project/' + 'a-very-long-folder-name-'.repeat(5) + '/notes.txt', 'project/main.c', 'project/link-to-main', 'project/hard-main.c']);
  assert.equal(r.entries[0].dir, true);
  assert.equal(r.entries[3].link, true);
  assert.equal(r.entries[3].linkName, 'main.c');
  assert.equal(await text(TAR.open(t, r.entries[1])), 'long name works\n');
  assert.equal(await text(TAR.open(t, r.entries[4], r.entries)), 'int main(void) { return 0; }\n');
  assert.equal(r.entries[2].time, 1715941800000);
  assert.equal(r.entries[2].mode & 0o777, 0o644);
});

test('a PAX TAR.GZ: unpacked by DecompressionStream, Unicode and long paths from the PAX records', async () => {
  const g = fixture('paxtgz'), h = await head(g);
  assert.equal(GZ.isGzip(h), true);
  assert.equal(GZ.header(h).name, 'photos.tar');
  assert.equal(GZ.header(h).time, 1715941800000);
  let seen = 0;
  const inner = await GZ.gunzip(g, { progress: (done, total) => { seen = done; assert.equal(total, g.size); } });
  assert.equal(seen, g.size);
  assert.equal(TAR.isTar(await head(inner)), true);
  const r = await TAR.list(inner);
  assert.deepEqual(r.entries.map((e) => e.name), ['räksmörgås/日本語.txt', 'deep/' + 'x'.repeat(120) + '/y.txt']);
  assert.equal(await text(TAR.open(inner, r.entries[0])), 'こんにちは');
});

test('one gzipped file: its own name from the header, or the archive name without .gz', async () => {
  const g = fixture('gz'), h = GZ.header(await head(g));
  assert.equal(GZ.innerName('whatever.gz', h), 'notes.txt');
  assert.equal(GZ.innerName('report.csv.gz', {}), 'report.csv');
  assert.equal(GZ.innerName('site.tgz', {}), 'site.tar');
  assert.equal(await (await GZ.gunzip(g)).text(), 'Just one file, gzipped.\n');
  await assert.rejects(GZ.gunzip(new Blob([new Uint8Array([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3, 1, 2, 3])])), (e) => e.code === 'damaged');
});

test('detect: each format from its first bytes, the name only for ties', async () => {
  const sniff = async (name, file) => DETECT.sniff(await head(fixture(file)), name);
  assert.equal((await sniff('a.zip', 'descriptor')).reader, 'zip');
  assert.equal((await sniff('noext', 'descriptor')).id, 'zip');
  assert.equal((await sniff('x.tgz', 'paxtgz')).id, 'tgz');
  assert.equal((await sniff('x.gz', 'gz')).id, 'gzip');
  assert.equal((await sniff('x', 'gnutar')).reader, 'tar');
  assert.equal((await sniff('x.rar', 'rar5')).id, 'rar');
  assert.equal((await sniff('x.rar', 'rar4')).reader, 'engine');
  assert.equal((await sniff('x', 'sevenLzma2')).id, '7z');
  assert.equal((await sniff('old.zip', 'sfx')).id, 'zip', 'bytes before a ZIP: the name decides, the end record finds it');
  const mk = (...b) => new Uint8Array([...b, ...new Array(600).fill(0)]);
  assert.equal(DETECT.sniff(mk(0xfd, 0x37, 0x7a, 0x58, 0x5a, 0), 'a.xz').id, 'xz');
  assert.equal(DETECT.sniff(mk(0x42, 0x5a, 0x68, 0x39), 'a.bz2').id, 'bz2');
  assert.equal(DETECT.sniff(mk(0x28, 0xb5, 0x2f, 0xfd), 'a.zst').reader, 'none');
  assert.equal(DETECT.sniff(mk(1, 2, 3), 'photo.z01').id, 'split');
  assert.equal(DETECT.sniff(new TextEncoder().encode('just some text'), 'notes.txt').id, null);
  assert.equal(DETECT.isArchiveName('Holiday.7z'), true);
  assert.equal(DETECT.isArchiveName('photo.jpg'), false);
});

test('safe names: no climbing out, no drive letters, no characters Windows refuses', () => {
  assert.deepEqual(TREE.safe('a/b/c.txt'), { path: 'a/b/c.txt', parts: ['a', 'b', 'c.txt'], unsafe: false });
  assert.equal(TREE.safe('../../etc/passwd').path, 'etc/passwd');
  assert.equal(TREE.safe('../../etc/passwd').unsafe, true);
  assert.equal(TREE.safe('/abs/file').unsafe, true);
  assert.equal(TREE.safe('C:\\Windows\\win.ini').path, 'Windows/win.ini');
  assert.equal(TREE.safe('a/./b//c').path, 'a/b/c');
  assert.equal(TREE.safe('what?.txt').path, 'what_.txt');
  assert.equal(TREE.safe('folder./x').path, 'folder/x');
  assert.equal(TREE.safe('/'), null);
});

test('the tree: folders made from file paths, sizes and counts summed, Mac files hidden on request, rows and search', () => {
  const E = (name, size = 1, extra = {}) => Object.assign({ name, size, dir: name.endsWith('/'), time: 1000 }, extra);
  const entries = [E('b.txt', 5), E('docs/a.txt', 10), E('docs/sub/c.md', 20), E('Pics/'), E('Pics/x.jpg', 100), E('__MACOSX/._x.jpg', 2), E('docs/.DS_Store', 3), E('../evil.sh', 1)];
  let root = TREE.build(entries);
  assert.equal(root.files, 7);
  assert.equal(root.junk, 2);
  assert.equal(root.unsafe, 1);
  root = TREE.build(entries, { hideMac: true });
  assert.equal(root.files, 5);
  assert.equal(TREE.byPath(root, 'docs').size, 30);
  assert.equal(TREE.byPath(root, 'docs').files, 2);
  assert.deepEqual(TREE.rows(root, new Set()).map((n) => n.path), ['docs', 'Pics', 'b.txt', 'evil.sh']);
  assert.deepEqual(TREE.rows(root, new Set(['docs', 'docs/sub'])).map((n) => n.path), ['docs', 'docs/sub', 'docs/sub/c.md', 'docs/a.txt', 'Pics', 'b.txt', 'evil.sh']);
  assert.deepEqual(TREE.rows(root, new Set(), { sort: 'size', desc: true }).map((n) => n.name), ['Pics', 'docs', 'b.txt', 'evil.sh']);
  assert.deepEqual(TREE.find(root, 'A.T').map((n) => n.path), ['docs/a.txt']);
  assert.deepEqual(TREE.filesUnder(TREE.byPath(root, 'docs')).map((n) => n.path).sort(), ['docs/a.txt', 'docs/sub/c.md']);
  assert.deepEqual(TREE.stats(root), { files: 5, dirs: 3, size: 136 });
  assert.equal(TREE.byPath(root, 'docs/sub').depth, 1);
  const dup = TREE.build([E('x/'), E('x', 4)]);
  assert.deepEqual(dup.kids.map((n) => [n.name, n.dir]), [['x', true], ['x (2)', false]], 'a file named like a folder is kept beside it');
});

test('kinds: how the view shows a file, and its type for a download', () => {
  assert.deepEqual(KINDS.of('a/Photo.JPG'), { kind: 'image', mime: 'image/jpeg' });
  assert.equal(KINDS.of('notes.md').kind, 'text');
  assert.equal(KINDS.of('README').kind, 'text');
  assert.equal(KINDS.of('.gitignore').kind, 'text');
  assert.equal(KINDS.of('song.mp3').kind, 'audio');
  assert.equal(KINDS.of('clip.webm').kind, 'video');
  assert.equal(KINDS.of('doc.pdf').kind, 'pdf');
  assert.equal(KINDS.of('inner.zip').kind, 'archive');
  assert.deepEqual(KINDS.of('setup.exe'), { kind: 'other', mime: 'application/octet-stream' });
  assert.equal(KINDS.looksText(new TextEncoder().encode('plain words\n')), true);
  assert.equal(KINDS.looksText(new Uint8Array([80, 0, 1])), false);
  assert.equal(KINDS.icon({ dir: true, name: 'x' }), 'folder');
  assert.equal(KINDS.icon({ dir: false, name: 'x.bin' }), 'file');
});
