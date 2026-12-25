/* Slop Unzip: what a file inside an archive is, from its name, so the view knows how to show it and a download gets
 * the right type. Pure; UMD factory.
 *   of(name) → { kind, mime }   kind: 'image' | 'text' | 'audio' | 'video' | 'pdf' | 'archive' | 'other'
 *   looksText(bytes)            the first bytes have no NUL and read as UTF-8 (a README with no extension, a .cfg)
 *   icon(node) → the glyph name the list draws: 'folder' | 'image' | 'text' | 'audio' | 'video' | 'pdf' | 'archive' | 'file' */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopUnzip = root.SlopUnzip || {}).kinds = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const IMAGE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml' };
  const AUDIO = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac', weba: 'audio/webm' };
  const VIDEO = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime' };
  const TEXT = { txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json',
    xml: 'application/xml', html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', ts: 'text/plain', tsx: 'text/plain', jsx: 'text/plain',
    py: 'text/x-python', rb: 'text/plain', go: 'text/plain', rs: 'text/plain', java: 'text/plain', kt: 'text/plain', c: 'text/plain', h: 'text/plain', cpp: 'text/plain', hpp: 'text/plain',
    cs: 'text/plain', php: 'text/plain', sh: 'text/plain', bat: 'text/plain', ps1: 'text/plain', ini: 'text/plain', cfg: 'text/plain', conf: 'text/plain', toml: 'text/plain',
    yaml: 'text/yaml', yml: 'text/yaml', log: 'text/plain', sql: 'text/plain', srt: 'text/plain', vtt: 'text/vtt', tex: 'text/plain', nfo: 'text/plain', diz: 'text/plain',
    gitignore: 'text/plain', env: 'text/plain', properties: 'text/plain', gradle: 'text/plain', lua: 'text/plain', pl: 'text/plain', swift: 'text/plain', vue: 'text/plain', svelte: 'text/plain', rtf: 'text/rtf', ics: 'text/calendar', vcf: 'text/vcard' };
  const OTHER = { pdf: 'application/pdf', zip: 'application/zip', gz: 'application/gzip', tgz: 'application/gzip', tar: 'application/x-tar', rar: 'application/vnd.rar', '7z': 'application/x-7z-compressed',
    xz: 'application/x-xz', bz2: 'application/x-bzip2', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', odt: 'application/vnd.oasis.opendocument.text', epub: 'application/epub+zip',
    heic: 'image/heic', heif: 'image/heif', tif: 'image/tiff', tiff: 'image/tiff', psd: 'image/vnd.adobe.photoshop', eml: 'message/rfc822', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
    stl: 'model/stl', glb: 'model/gltf-binary', obj: 'model/obj', mkv: 'video/x-matroska', avi: 'video/x-msvideo' };
  const ARCH = /^(zip|gz|tgz|tar|rar|7z|xz|bz2|lzma|cab|iso|cpio|zst)$/;
  function ext(name) { const n = String(name || '').toLowerCase(), base = n.slice(n.lastIndexOf('/') + 1); if (base.startsWith('.') && base.indexOf('.', 1) < 0) return base.slice(1); const i = base.lastIndexOf('.'); return i > 0 ? base.slice(i + 1) : ''; }
  function of(name) {
    const e = ext(name);
    if (IMAGE[e]) return { kind: 'image', mime: IMAGE[e] };
    if (AUDIO[e]) return { kind: 'audio', mime: AUDIO[e] };
    if (VIDEO[e]) return { kind: 'video', mime: VIDEO[e] };
    if (TEXT[e]) return { kind: 'text', mime: TEXT[e] };
    if (e === 'pdf') return { kind: 'pdf', mime: OTHER.pdf };
    if (ARCH.test(e)) return { kind: 'archive', mime: OTHER[e] || 'application/octet-stream' };
    if (!e && /^(readme|license|licence|copying|changelog|authors|makefile|dockerfile|notice|todo)/i.test(String(name).replace(/^.*\//, ''))) return { kind: 'text', mime: 'text/plain' };
    return { kind: 'other', mime: OTHER[e] || 'application/octet-stream' };
  }
  const dec = new TextDecoder('utf-8', { fatal: true });
  function looksText(b) {
    const n = Math.min(b.length, 8192);
    for (let i = 0; i < n; i++) if (b[i] === 0) return false;
    try { dec.decode(b.subarray(0, n), { stream: true }); return true; } catch (e) { return false; }
  }
  function icon(node) {
    if (node.dir) return 'folder';
    const k = of(node.name).kind;
    return k === 'other' ? 'file' : k;
  }
  return { of, looksText, icon, ext };
});
