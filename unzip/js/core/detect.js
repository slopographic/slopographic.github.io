/* Slop Unzip: what kind of archive a file is, from its first bytes (its name only breaks a tie). Pure; UMD factory
 * (needs tar.js's isTar).
 *   sniff(head, name) → { id, label, reader }   head: the first 64 KB (ISO needs 36 KB)
 *     reader 'zip' | 'tar' | 'gzip': read here in JavaScript; 'engine': the libarchive engine (unzip/js/engine);
 *     'none': known but not readable (id 'zst', 'split', 'dmg'); null id: not an archive this app knows
 *   isArchiveName(name)    the extensions the page treats as archives (a drop of these opens them, the rest are packed)
 *   LABELS                 id → the format's name as people know it */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else { const U = (root.SlopUnzip = root.SlopUnzip || {}); U.detect = factory(U.tar); }
})(typeof window !== 'undefined' ? window : globalThis, function (TAR) {
  'use strict';
  const LABELS = { zip: 'ZIP', tar: 'TAR', gzip: 'GZIP', tgz: 'TAR.GZ', rar: 'RAR', '7z': '7z', xz: 'XZ', bz2: 'BZIP2', lzma: 'LZMA', lzip: 'LZIP', z: 'Unix compress (.Z)',
    cab: 'CAB', iso: 'ISO', cpio: 'CPIO', ar: 'AR', lha: 'LHA', zst: 'Zstandard', split: 'split archive', dmg: 'DMG', xar: 'XAR' };
  const starts = (h, sig, at = 0) => sig.every((b, i) => h[at + i] === b);
  const ascii = (h, at, s) => s.split('').every((c, i) => h[at + i] === c.charCodeAt(0));
  const ARCHIVE = /\.(zip|zipx|jar|war|ear|apk|aab|xpi|crx|ipa|appx|msix|nupkg|vsix|whl|egg|kmz|cbz|cbr|cb7|cbt|epub|tar|tgz|taz|tbz2?|txz|tlz|gz|gzip|bz2|bzip2|xz|lzma|lz|z|7z|rar|r00|cab|iso|cpio|rpm|deb|ar|a|lha|lzh|zst|tzst|z01|001)$/i;
  const isArchiveName = (n) => ARCHIVE.test(String(n || ''));

  function sniff(h, name = '') {
    const n = String(name).toLowerCase(), out = (id, reader) => ({ id, label: LABELS[id] || id, reader });
    if (starts(h, [0x50, 0x4b, 0x03, 0x04]) || starts(h, [0x50, 0x4b, 0x05, 0x06]) || starts(h, [0x50, 0x4b, 0x07, 0x08])) return out('zip', 'zip');
    if (ascii(h, 0, 'Cr24') || (ascii(h, 0, 'MZ') && /\.(zip|exe)$/.test(n))) return out('zip', 'zip');   // a Chrome extension or a self-extracting ZIP: the reader finds the archive at the end
    if (h[0] === 0x1f && h[1] === 0x8b) return out(/\.(tgz|taz|tar\.gz)$/.test(n) ? 'tgz' : 'gzip', 'gzip');
    if (ascii(h, 0, 'Rar!\x1a\x07')) return out('rar', 'engine');
    if (starts(h, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return out('7z', 'engine');
    if (starts(h, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return out('xz', 'engine');
    if (ascii(h, 0, 'BZh') && h[3] >= 0x31 && h[3] <= 0x39) return out('bz2', 'engine');
    if (ascii(h, 0, 'LZIP')) return out('lzip', 'engine');
    if (h[0] === 0x1f && h[1] === 0x9d) return out('z', 'engine');
    if (h[0] === 0x5d && h[1] === 0 && h[2] === 0 && /\.(lzma|tlz)$/.test(n)) return out('lzma', 'engine');
    if (ascii(h, 0, 'MSCF')) return out('cab', 'engine');
    if (ascii(h, 0, '!<arch>\n')) return out('ar', 'engine');
    if (ascii(h, 0, '070701') || ascii(h, 0, '070702') || ascii(h, 0, '070707') || starts(h, [0xc7, 0x71]) || starts(h, [0x71, 0xc7])) return out('cpio', 'engine');
    if (h.length > 0x8006 && ascii(h, 0x8001, 'CD001')) return out('iso', 'engine');
    if (h[2] === 0x2d && h[3] === 0x6c && h[4] === 0x68 && h[6] === 0x2d) return out('lha', 'engine');   // "-lh?-" at 2
    if (TAR.isTar(h)) return out('tar', 'tar');
    if (starts(h, [0x28, 0xb5, 0x2f, 0xfd])) return out('zst', 'none');
    if (ascii(h, 0, 'xar!')) return out('xar', 'none');
    if (/\.(z\d\d|\d{3})$/.test(n) || /\.part0*[2-9]\d*\.rar$/.test(n)) return out('split', 'none');
    if (/\.dmg$/.test(n)) return out('dmg', 'none');
    if (/\.(zip|jar|apk|epub)$/.test(n)) return out('zip', 'zip');   // a ZIP with something before it: the end record decides
    return { id: null, label: '', reader: null };
  }
  return { sniff, isArchiveName, LABELS };
});
