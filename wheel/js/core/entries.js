/* Slop Wheel: the list of entries, read from the text the person types or pastes. Pure; UMD (window.SlopWheel.entries in
 * a page, module.exports in Node). One entry per line; empty lines are skipped. A weight gives an entry more (or less)
 * chance: "Anna *3" (three times the chance of a plain line), or a number in a second column pasted from a spreadsheet
 * ("Anna<Tab>3", "Anna,3" in a .csv). A weight of 0 keeps the line in the list but off the wheel. Decimals take a point
 * or a comma ("*1,5"). Names are kept as typed, up to MAX_LABEL characters.
 *   parse(text) → { entries: [{ label, weight, line }], off: [{ label, line }], problems: [{ line, text, why }], cut }
 *       line: the 0-based line of the text the entry came from (so "remove the winner" takes out that line and no other);
 *       why: 'no_name' (a weight with nothing before it), 'too_heavy' (a weight over MAX_WEIGHT; kept at MAX_WEIGHT);
 *       cut: lines past MAX_ENTRIES were left out
 *   format(entry) → 'Anna *3' (no suffix for weight 1)
 *   removeLine(text, line) → the text without that line (every other line kept byte for byte)
 *   setWeight(text, line, weight) → the text with that line's weight changed
 *   fromRows(rows) → text, for a list read from a file (rows of [name, weight?])
 *   fromCsv(text) → text: the first column of a CSV or TSV (a header row "name"/"weight" is skipped), the second as the weight
 *   sortText(text), shuffleText(text, shuffle) → the lines sorted (by the label, the locale's order) or shuffled
 *   total(entries) → the sum of the weights
 *   MAX_ENTRIES, MAX_LABEL, MAX_WEIGHT */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SlopWheel = root.SlopWheel || {}; root.SlopWheel.entries = api; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const MAX_ENTRIES = 1000, MAX_LABEL = 100, MAX_WEIGHT = 1000;
  const NUM = '(\\d+(?:[.,]\\d+)?|[.,]\\d+)';
  const STAR = new RegExp('^(.*?)\\s*[*×]\\s*' + NUM + '\\s*$');
  const COLUMN = new RegExp('^(.*?)\\t+\\s*' + NUM + '\\s*$');
  const lines = (text) => String(text == null ? '' : text).split(/\r\n|\r|\n/);
  const num = (s) => Number(String(s).replace(',', '.'));
  const clip = (s) => (s.length > MAX_LABEL ? s.slice(0, MAX_LABEL).trim() : s);

  /** One line → { label, weight } or { why }; null for a line with nothing on it. */
  function readLine(raw) {
    const s = String(raw).trim();
    if (!s) return null;
    const m = STAR.exec(s) || COLUMN.exec(s);
    if (!m) return { label: clip(s.replace(/\s*\t\s*/g, ' ')), weight: 1 };   // more columns pasted from a sheet: one line of text
    const label = clip(m[1].trim()), w = num(m[2]);
    if (!label) return { why: 'no_name' };
    if (w > MAX_WEIGHT) return { label, weight: MAX_WEIGHT, why: 'too_heavy' };
    return { label, weight: Math.round(w * 1000) / 1000 };
  }
  function parse(text) {
    const out = { entries: [], off: [], problems: [], cut: false };
    lines(text).forEach((raw, line) => {
      const r = readLine(raw);
      if (!r) return;
      if (r.why) out.problems.push({ line, text: String(raw).trim(), why: r.why });
      if (!r.label) return;
      if (r.weight === 0) { out.off.push({ label: r.label, line }); return; }
      if (out.entries.length >= MAX_ENTRIES) { out.cut = true; return; }
      out.entries.push({ label: r.label, weight: r.weight, line });
    });
    return out;
  }
  const format = (e) => (e.weight === 1 || e.weight == null ? e.label : `${e.label} *${e.weight}`);
  function removeLine(text, line) {
    const ls = lines(text);
    if (line < 0 || line >= ls.length) return String(text);
    ls.splice(line, 1);
    return ls.join('\n');
  }
  function setWeight(text, line, weight) {
    const ls = lines(text), r = ls[line] != null ? readLine(ls[line]) : null;
    if (!r || !r.label) return String(text);
    ls[line] = format({ label: r.label, weight: Math.max(0, Math.min(MAX_WEIGHT, Number(weight) || 0)) });
    return ls.join('\n');
  }
  function fromRows(rows) {
    return rows.map((r) => {
      const label = clip(String(r[0] == null ? '' : r[0]).replace(/\s+/g, ' ').trim()), w = r.length > 1 && String(r[1]).trim() !== '' ? num(r[1]) : 1;
      return label ? format({ label, weight: Number.isFinite(w) && w >= 0 ? Math.min(MAX_WEIGHT, w) : 1 }) : '';
    }).filter(Boolean).join('\n');
  }
  /** One CSV or TSV line → its cells (quotes as in RFC 4180). */
  function cells(line, sep) {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"' && !cur) q = true;
      else if (c === sep) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }
  function fromCsv(text) {
    const ls = lines(text).filter((l) => l.trim());
    if (!ls.length) return '';
    const first = ls[0], sep = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
    const rows = ls.map((l) => cells(l, sep).map((c) => c.trim()));
    if (/^(name|names|entry|entries|option|options|namn|alternativ)$/i.test(rows[0][0] || '') && (rows[0].length < 2 || !Number.isFinite(num(rows[0][1])))) rows.shift();
    return fromRows(rows.map((r) => (r.length > 1 && Number.isFinite(num(r[1])) ? [r[0], r[1]] : [r[0]])));
  }
  const kept = (text) => lines(text).filter((l) => l.trim());
  function sortText(text, locale) {
    const coll = typeof Intl !== 'undefined' ? new Intl.Collator(locale || undefined, { sensitivity: 'base', numeric: true }) : null;
    const key = (l) => { const r = readLine(l); return (r && r.label) || l.trim(); };
    return kept(text).sort((a, b) => (coll ? coll.compare(key(a), key(b)) : key(a) < key(b) ? -1 : 1)).join('\n');
  }
  const shuffleText = (text, shuffle) => shuffle(kept(text)).join('\n');
  const total = (entries) => entries.reduce((s, e) => s + e.weight, 0);
  return { parse, format, removeLine, setWeight, fromRows, fromCsv, sortText, shuffleText, total, readLine, MAX_ENTRIES, MAX_LABEL, MAX_WEIGHT };
});
