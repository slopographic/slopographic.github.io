/* Slop Translate: a document cut into the pieces that are translated one at a time, and put back together. Text and
 * Markdown go line by line (a list marker, a heading's #, a quote's > and the indent stay; code blocks, empty lines and
 * lines with no words are copied); a subtitle file goes cue by cue (the cue's lines joined, then broken again into as
 * many lines; a dialogue cue, every line starting with "-", line by line). So the translation always has the same
 * shape as the source: line i of a text is line i of its translation, cue i is cue i. Pure, Node-tested
 * (tests/node/translate-core.test.mjs). Classic script: SlopTranslate.units; also a CommonJS module. Needs subs.js.
 *   build(text, kind)            { kind, eol, lines | doc, units: [{ i, body, pre, post, skip, cue?, part?, lines? }] }
 *   rebuild(model, outs, o)      the translated text: outs[i] is unit i's translation (null keeps the source); with
 *                                o.partial the text stops before the first unit still waiting; o.lang names a WebVTT
 *                                header's language
 *   pairs(model, outs)           [{ i, src, out, label }] the rows of the side by side Lines view (no skipped lines)
 *   counts(text)                 { chars, words } (words in scripts without spaces counted by character) */
(function (root, factory) {
  const S = typeof module === 'object' && module.exports ? require('./subs.js') : (root.SlopTranslate || {}).subs;
  const api = factory(S);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTranslate = root.SlopTranslate || {}).units = api;
})(typeof window !== 'undefined' ? window : globalThis, function (S) {
  'use strict';
  const MD_PRE = /^(\s*(?:#{1,6}\s+|>\s?|[-*+•]\s+(?:\[[ xX]\]\s+)?|\d{1,3}[.)]\s+)*)/;
  const TXT_PRE = /^(\s*(?:[-*•–]\s+|\d{1,3}[.)]\s+)?)/;
  const FENCE = /^\s*(```|~~~)/;
  const WORDLESS = /^[^\p{L}]*$/u;
  const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
  const DIALOGUE = /^\s*[-–—]\s?/;

  function textUnits(text, kind) {
    const lines = text.split('\n'), units = [];
    let fence = false;
    lines.forEach((line, i) => {
      if (kind === 'md' && FENCE.test(line)) { fence = !fence; units.push({ i, body: '', pre: line, post: '', skip: true }); return; }
      if (fence || WORDLESS.test(line) || (kind === 'md' && TABLE_RULE.test(line))) { units.push({ i, body: '', pre: line, post: '', skip: true }); return; }
      const pre = (line.match(kind === 'md' ? MD_PRE : TXT_PRE) || [''])[0];
      const rest = line.slice(pre.length), post = (rest.match(/\s*$/) || [''])[0];
      const body = rest.slice(0, rest.length - post.length);
      units.push({ i, body, pre, post, skip: WORDLESS.test(body) });
    });
    return { lines, units };
  }
  function subUnits(doc) {
    const units = [];
    S.cues(doc).forEach((cue, c) => {
      const lines = cue.lines.filter((l) => l.trim() !== '');
      if (lines.length > 1 && lines.every((l) => DIALOGUE.test(l))) {
        lines.forEach((l, part) => { const pre = l.match(DIALOGUE)[0]; units.push({ i: units.length, cue: c, part, parts: lines.length, pre, post: '', body: l.slice(pre.length).trim(), skip: WORDLESS.test(l) }); });
        return;
      }
      const body = lines.join(' ').replace(/\s+/g, ' ').trim();
      units.push({ i: units.length, cue: c, part: 0, parts: 1, lines: Math.max(1, lines.length), pre: '', post: '', body, skip: !body || WORDLESS.test(body) });
    });
    return units;
  }
  function build(text, kind) {
    let s = String(text == null ? '' : text);
    const eol = /\r\n/.test(s) ? '\r\n' : '\n';
    s = s.replace(/\r\n?/g, '\n');
    const k = kind || S.kindOf(s);
    if (k === 'srt' || k === 'vtt') {
      const doc = S.parse(s, k);
      doc.eol = eol;
      if (S.cues(doc).length) return { kind: k, eol, doc, units: subUnits(doc) };
    }
    const bom = s.charCodeAt(0) === 0xfeff;
    const t = textUnits(bom ? s.slice(1) : s, k === 'md' ? 'md' : 'text');
    return { kind: k === 'md' ? 'md' : 'text', eol, bom, lines: t.lines, units: t.units };
  }
  const piece = (u, out) => (u.skip ? u.pre + u.body + u.post : u.pre + String(out).replace(/\s*\n\s*/g, ' ').trim() + u.post);
  /** The index of the first unit still waiting (partial output stops there), or the number of units. */
  function upTo(model, outs, partial) {
    if (!partial) return model.units.length;
    const n = model.units.findIndex((u) => !u.skip && outs[u.i] == null);
    return n < 0 ? model.units.length : n;
  }
  function rebuild(model, outs, o = {}) {
    outs = outs || [];
    const end = upTo(model, outs, o.partial);
    if (model.doc) {
      const per = [], kept = [];
      for (const u of model.units.slice(0, end)) {
        const out = outs[u.i];
        if (u.skip || out == null) { (per[u.cue] = per[u.cue] || []).push(u.parts > 1 ? u.pre + u.body : u.body); continue; }
        (kept[u.cue] = true);
        (per[u.cue] = per[u.cue] || []).push(u.parts > 1 ? u.pre + String(out).replace(/\s*\n\s*/g, ' ').trim() : S.wrap(out, u.lines));
      }
      // a cue nothing was translated in keeps its own lines exactly (a ♪, an empty cue, a cue still waiting)
      const texts = per.map((x, c) => (x && kept[c] ? x.join('\n') : null));
      let doc = model.doc;
      if (o.partial && end < model.units.length) {
        const stop = model.units[end].cue;
        let n = 0, out = false;
        doc = Object.assign({}, doc, { blocks: doc.blocks.filter((b) => { if (b.type === 'cue' && n++ >= stop) out = true; return !out; }) });
      }
      return S.write(doc, texts, { lang: o.lang });
    }
    const lines = model.units.slice(0, end).map((u) => (outs[u.i] == null ? u.pre + u.body + u.post : piece(u, outs[u.i])));
    return (model.bom ? '﻿' : '') + lines.join(model.eol);
  }
  function pairs(model, outs) {
    outs = outs || [];
    const cues = model.doc ? S.cues(model.doc) : null;
    return model.units.filter((u) => !u.skip).map((u) => ({
      i: u.i, src: u.body, out: outs[u.i] == null ? null : String(outs[u.i]),
      label: cues ? cues[u.cue].timing.replace(/\s+-->\s+/, ' → ').replace(/\s.*$/, '').replace(/,\d+$/, '') : String(u.i + 1),
    }));
  }
  function counts(text) {
    const s = String(text || ''), bare = s.replace(/<[^<>]{1,200}>|\{\\[^{}]{1,80}\}/g, ' ');   // tags are not words
    const dense = (bare.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu) || []).length;
    const words = (bare.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu, ' ').match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu) || []).length;
    return { chars: [...s].length, words: words + dense };
  }
  return { build, rebuild, pairs, counts };
});
