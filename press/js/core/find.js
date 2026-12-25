/* Slop Press — Find/Change on the stories. A search runs over the stories in page order (each story once, from its
   first frame), and the master pages' stories too when asked. The page-number marker (U+E000) never matches and no
   match runs across it. Replacing keeps the character attributes of the first character it replaces, so a character
   style or a local override stays on the new text. Pure model code (no UI): ui/find-dialog.js drives it.
   opts: { matchCase, wholeWord, regex, story (one story id: search only it), masters (include master pages) }. */
(function () {
  'use strict';
  var PR = window.PR, M = PR.model;
  var F = PR.find = {};
  var MARK = //g, WORD = /[\p{L}\p{N}_]/u;

  /** The stories to search, in order: [{ id, master: { id, side } | null }]. */
  F.stories = function (doc, opts) {
    opts = opts || {};
    var seen = {}, out = [];
    M.containers(doc).forEach(function (c) {
      if (c.master && !opts.masters) return;
      c.items.forEach(function (it) {
        if (it.type !== 'text' || !it.story || seen[it.story] || !doc.stories[it.story]) return;
        if (opts.story && it.story !== opts.story) return;
        seen[it.story] = true;
        out.push({ id: it.story, master: c.master ? { id: c.master.id, side: c.side } : null });
      });
    });
    return out;
  };

  /** The search as a global RegExp, or null when the query is empty or not a valid expression. */
  F.regex = function (query, opts) {
    opts = opts || {};
    if (!query) return null;
    var src = opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try { return new RegExp(src, 'g' + (opts.matchCase ? '' : 'i') + 'u'); } catch (e) { return null; }
  };
  function wordEdge(text, a, b) {
    return !(a > 0 && WORD.test(text[a - 1])) && !(b < text.length && WORD.test(text[b]));
  }
  /** Every match in one story's text: [{ a, b }]. */
  F.inText = function (text, re, opts) {
    var t = String(text).replace(MARK, '\u0000'), out = [], m;
    re.lastIndex = 0;
    while ((m = re.exec(t))) {
      if (!m[0].length) { re.lastIndex++; continue; }   // an empty match (a regex like x*) finds nothing
      var a = m.index, b = a + m[0].length;
      if (m[0].indexOf('\u0000') < 0 && (!opts.wholeWord || wordEdge(t, a, b))) out.push({ a: a, b: b });
    }
    return out;
  };
  /** Every match in the document: [{ story, a, b, master }], in reading order. */
  F.all = function (doc, query, opts) {
    var re = F.regex(query, opts), out = [];
    if (!re) return out;
    F.stories(doc, opts).forEach(function (s) {
      F.inText(doc.stories[s.id].text, re, opts || {}).forEach(function (m) { out.push({ story: s.id, a: m.a, b: m.b, master: s.master }); });
    });
    return out;
  };
  /** The text that replaces match m: with a regular expression, $1 and the like are filled in from the match. */
  F.replacement = function (doc, m, query, rep, opts) {
    if (!opts || !opts.regex) return rep;
    var re = F.regex(query, opts), found = doc.stories[m.story].text.slice(m.a, m.b);
    return re ? found.replace(new RegExp(re.source, re.flags.replace('g', '')), rep) : rep;
  };
  /** Replaces one match in place (the caller commits the undo step). Returns the offset after the new text. */
  F.replaceOne = function (doc, m, query, rep, opts) {
    var ST = PR.story, st = doc.stories[m.story], text = F.replacement(doc, m, query, rep, opts);
    var attrs = ST.attrsAt(st, m.a + 1);
    attrs = { cs: attrs.cs || null, ov: PR.util.clone(attrs.ov || {}) };
    ST.remove(st, m.a, m.b);
    return text ? ST.insert(st, m.a, text, attrs) : m.a;
  };
  /** Replaces every match (from the end of each story, so the offsets stay right). Returns how many it replaced. */
  F.replaceAll = function (doc, query, rep, opts) {
    var list = F.all(doc, query, opts);
    for (var i = list.length - 1; i >= 0; i--) F.replaceOne(doc, list[i], query, rep, opts);
    return list.length;
  };
})();
