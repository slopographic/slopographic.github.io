/* Slop Translate: subtitle files (SubRip .srt and WebVTT .vtt) read into cues and written back with every number, time
 * and setting as it was, so only the words change. Pure, Node-tested (tests/node/translate-subs.test.mjs). Classic
 * script: SlopTranslate.subs; also a CommonJS module.
 *   kindOf(text, name)     'srt' | 'vtt' | 'md' | 'text': from the file name's extension, else from the text itself
 *   parse(text, kind)      { kind, bom, eol, blocks: [{ type: 'cue', id, timing, lines } | { type: 'raw', text }] }
 *                          the WebVTT header and its NOTE, STYLE and REGION blocks are 'raw' blocks, kept as they are
 *   write(doc, texts?, { lang }?)   the file again; texts[i] (when given) replaces the lines of the i-th cue, and lang
 *                          the WebVTT header's "Language:" line
 *   cues(doc)              the cue blocks, in order
 *   wrap(text, lines, max) the text broken into at most `lines` lines near the middle (subtitles keep their line count)
 * A file that is not a subtitle file (no line with -->) has no cues; the caller then treats it as text. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTranslate = root.SlopTranslate || {}).subs = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const TIMING = /^\s*(?:\d+:)?\d{1,2}:\d{2}[,.]\d{1,3}\s*-->\s*(?:\d+:)?\d{1,2}:\d{2}[,.]\d{1,3}/;
  function kindOf(text, name) {
    const ext = (String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
    if (ext === 'srt' || ext === 'vtt') return ext;
    if (ext === 'md' || ext === 'markdown') return 'md';
    const s = String(text || '').replace(/^﻿/, '').slice(0, 2000);
    if (/^WEBVTT(?:[ \t]|\r?\n|$)/.test(s)) return 'vtt';
    if (/^\s*\d+\s*\r?\n\s*\d{1,2}:\d{2}:\d{2},\d{1,3}\s*-->/.test(s)) return 'srt';
    return ext === 'txt' || ext === 'text' ? 'text' : /^#{1,6} \S|^\s*[-*] \S[\s\S]*\n\s*[-*] \S|\[[^\]]+\]\([^)]+\)/m.test(s) ? 'md' : 'text';
  }
  function parse(text, kind) {
    let s = String(text || '');
    const bom = s.charCodeAt(0) === 0xfeff;
    if (bom) s = s.slice(1);
    const eol = /\r\n/.test(s) ? '\r\n' : '\n';
    s = s.replace(/\r\n?/g, '\n');
    const k = kind === 'vtt' || kind === 'srt' ? kind : kindOf(s);
    const blocks = [];
    const chunks = s.split(/\n[ \t]*\n+/).filter((c) => c.trim() !== '');
    chunks.forEach((chunk, i) => {
      const lines = chunk.replace(/^\n+|\n+$/g, '').split('\n');
      if (k === 'vtt' && (i === 0 && /^WEBVTT/.test(lines[0]) || /^(NOTE|STYLE|REGION)(\s|$)/.test(lines[0]))) { blocks.push({ type: 'raw', text: lines.join('\n') }); return; }
      const at = lines.findIndex((l) => TIMING.test(l));
      if (at < 0 || at > 1) { blocks.push({ type: 'raw', text: lines.join('\n') }); return; }
      blocks.push({ type: 'cue', id: at ? lines[0] : '', timing: lines[at], lines: lines.slice(at + 1) });
    });
    return { kind: k, bom, eol, blocks };
  }
  const cues = (doc) => doc.blocks.filter((b) => b.type === 'cue');
  function write(doc, texts, { lang = '' } = {}) {
    let n = 0;
    const out = doc.blocks.map((b, i) => {
      if (b.type === 'raw') return lang && !i && doc.kind === 'vtt' ? b.text.replace(/^(Language:[ \t]*)\S+/m, '$1' + lang) : b.text;
      const t2 = texts && texts[n] != null ? String(texts[n]).split('\n') : b.lines;
      n++;
      return (b.id ? b.id + '\n' : '') + b.timing + (t2.length ? '\n' + t2.join('\n') : '');
    });
    const body = out.join('\n\n') + '\n';
    return (doc.bom ? '﻿' : '') + (doc.eol === '\r\n' ? body.replace(/\n/g, '\r\n') : body);
  }
  /** Breaks text into at most `lines` lines of about equal length, at spaces; one line when it is short enough. */
  function wrap(text, lines, max = 42) {
    const s = String(text || '').replace(/\s*\n\s*/g, ' ').trim();
    if (lines < 2 || s.length <= max || !/ /.test(s)) return s;
    const words = s.split(' '), want = Math.min(lines, Math.ceil(s.length / max));
    if (want < 2) return s;
    const per = s.length / want, out = [];
    let line = '';
    for (const w of words) {
      if (line && out.length < want - 1 && (line + ' ' + w).length > per && Math.abs(line.length - per) <= Math.abs(line.length + w.length + 1 - per)) { out.push(line); line = w; }
      else line = line ? line + ' ' + w : w;
    }
    out.push(line);
    return out.join('\n');
  }
  return { kindOf, parse, write, cues, wrap, TIMING };
});
