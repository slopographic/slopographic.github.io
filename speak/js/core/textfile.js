/* Slop Speak: the words to read from the files it opens, without what is not meant to be heard: Markdown's marks, a
 * subtitle file's numbers and timings, a web page's tags, a Word document's XML, a PDF's broken lines. Pure, Node-tested
 * (tests/node/speak-core.test.mjs); the reading of the files themselves (zip, pdf.js) is files.js. Classic script
 * (SlopSpeak.textfile); also a CommonJS module.
 *   kindOf(name, type)        'text' | 'markdown' | 'subtitles' | 'html' | 'docx' | 'pdf' | '' (not a file Speak reads)
 *   fromMarkdown(md), fromSubtitles(srtOrVtt), fromHtml(html), fromDocx(documentXml), fromPdf([[line]]) → text
 *   clean(text)               line ends, tabs, invisible characters and runs of empty lines tidied */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopSpeak = root.SlopSpeak || {}).textfile = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const EXT = { txt: 'text', text: 'text', md: 'markdown', markdown: 'markdown', srt: 'subtitles', vtt: 'subtitles', html: 'html', htm: 'html', docx: 'docx', pdf: 'pdf' };
  const TYPE = { 'text/plain': 'text', 'text/markdown': 'markdown', 'text/x-markdown': 'markdown', 'application/x-subrip': 'subtitles', 'text/vtt': 'subtitles',
    'text/html': 'html', 'application/pdf': 'pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx' };
  function kindOf(name, type) {
    const m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return (m && EXT[m[1].toLowerCase()]) || TYPE[String(type || '').split(';')[0].trim().toLowerCase()] || '';
  }
  function clean(text) {
    return String(text || '').replace(/\r\n?/g, '\n').replace(/[​-‍⁠﻿­]/g, '').replace(/\t/g, ' ')
      .replace(/[  ]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '');
  }
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©' };
  const decode = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] !== undefined ? ENT[e.toLowerCase()] : m;
  });

  function fromMarkdown(md) {
    let s = clean(md).replace(/^---\n[\s\S]*?\n---\n/, '');                // front matter
    s = s.replace(/^(```|~~~)[^\n]*\n([\s\S]*?)\n\1[^\n]*$/gm, '$2');         // fences go, the code stays
    s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>\n]+>/g, '');
    // whole lines: [ \t] and not \s, so a pattern never reaches into the next line
    s = s.replace(/^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*(\n|$)/gm, '')   // a table's rule row
      .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (m, row) => row.split('|').map((c) => c.trim()).filter(Boolean).join(', '));
    s = s.replace(/^[ \t]{0,3}([-*_])([ \t]*\1){2,}[ \t]*(\n|$)/gm, '')                // horizontal rules
      .replace(/^[ \t]{0,3}#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*$/gm, '$1')
      .replace(/^[ \t]{0,3}>[ \t]?/gm, '')
      .replace(/^([ \t]*)[-*+][ \t]+\[[ xX]\][ \t]+/gm, '$1')
      .replace(/^([ \t]*)[-*+][ \t]+/gm, '$1');
    s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\^[^\]]+\]:?/g, '')
      .replace(/^[ \t]*\[[^\]]+\]:[ \t]*\S+.*$/gm, '').replace(/<(https?:\/\/[^>]+)>/g, '$1');
    s = s.replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(^|[^\w*])[*_]([^*_\n]+)[*_](?=[^\w*]|$)/gm, '$1$2').replace(/~~(.+?)~~/g, '$1').replace(/`([^`]+)`/g, '$1');
    return clean(decode(s));
  }
  function fromSubtitles(text) {
    const blocks = clean(text).replace(/^WEBVTT[^\n]*(\n[^\n]+)*/, '').split(/\n\s*\n/), lines = [];
    for (const b of blocks) {
      const rows = b.split('\n').map((r) => r.trim()).filter(Boolean);
      if (!rows.length || /^(NOTE|STYLE|REGION)\b/.test(rows[0])) continue;
      const at = rows.findIndex((r) => r.includes('-->'));
      const words = (at < 0 ? rows.filter((r) => !/^\d+$/.test(r)) : rows.slice(at + 1)).join(' ')
        .replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '').replace(/^\s*-\s*/, '').replace(/\s+/g, ' ').trim();
      const line = decode(words);
      if (line && line !== lines[lines.length - 1]) lines.push(line);
    }
    return lines.join('\n');
  }
  function fromHtml(html) {
    let s = String(html || '').replace(/<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
    s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(p|div|section|article|header|footer|h[1-6]|li|tr|blockquote|pre|table|ul|ol|dt|dd|figcaption)\b[^>]*>/gi, '\n\n')
      .replace(/<\/t[dh]>/gi, ', ').replace(/<[^>]+>/g, '');
    return clean(decode(s).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n'));
  }
  /** word/document.xml of a .docx: one paragraph per w:p (an empty line between them), tabs and breaks kept, a table's
   *  cells one after another. */
  function fromDocx(xml) {
    const out = [];
    for (const m of String(xml || '').matchAll(/<w:p[\s>][\s\S]*?<\/w:p>|<w:p\/>/g)) {
      let line = '';
      for (const r of m[0].matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g)) line += r[1] !== undefined ? decode(r[1]) : r[2] === 'tab' ? ' ' : '\n';
      out.push(line);
    }
    return clean(out.filter((l) => l.trim()).join('\n\n'));
  }
  /** A PDF's lines, page by page: joined into paragraphs (a word split by a hyphen at a line's end is made whole again); a
   *  short line that ends a sentence ends its paragraph; each page starts a new one. */
  function fromPdf(pages) {
    const paras = [];
    for (const lines of pages || []) {
      const rows = lines.map((l) => String(l).trim()).filter(Boolean);
      const width = Math.max(1, ...rows.map((l) => l.length));
      let cur = '';
      rows.forEach((l, i) => {
        if (/[A-Za-z]-$/.test(cur) && /^[a-z]/.test(l)) cur = cur.slice(0, -1) + l;
        else cur = cur ? cur + ' ' + l : l;
        const next = rows[i + 1];
        if (!next || (/[.!?:…"”]$/.test(l) && l.length < width * 0.8) || (/^([•▪◦·*-]|\d+[.)])\s/.test(next))) { paras.push(cur); cur = ''; }
      });
      if (cur) paras.push(cur);
    }
    return clean(paras.join('\n\n'));
  }
  return { kindOf, clean, fromMarkdown, fromSubtitles, fromHtml, fromDocx, fromPdf, decode };
});
