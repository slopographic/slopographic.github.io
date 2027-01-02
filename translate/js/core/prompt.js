/* Slop Translate: what the on-device language model is asked, and how its answer is read back. A small model follows a
 * short, strict instruction best, so: one system message, the lines to translate numbered, and the same numbers asked
 * back. Pure, Node-tested (tests/node/translate-core.test.mjs). Classic script: SlopTranslate.prompt; also CommonJS.
 *   groups(texts, { max, chars })   [[index…]] consecutive texts sent together (at most max lines, about chars long)
 *   messages(texts, from, to)       [{ role, content }] for the engine's chat(); from and to are language names in
 *                                   English ('Swedish'); from may be '' (the model works it out)
 *   read(reply, n)                  string[n] from a numbered reply, or null when the numbers do not add up (the caller
 *                                   then asks one line at a time)
 *   clean(reply, source)            one translation without the extras small models add: "Translation:", quotes around
 *                                   it, a code fence, a note after a blank line, line breaks the source did not have */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTranslate = root.SlopTranslate || {}).prompt = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function groups(texts, { max = 8, chars = 700 } = {}) {
    const out = [];
    let cur = [], size = 0;
    texts.forEach((s, i) => {
      const len = String(s).length;
      if (cur.length && (cur.length >= max || size + len > chars)) { out.push(cur); cur = []; size = 0; }
      cur.push(i); size += len;
    });
    if (cur.length) out.push(cur);
    return out;
  }
  function system(from, to, many) {
    return [
      `You are a translation engine. Translate ${from ? 'from ' + from + ' ' : ''}into ${to}.`,
      many ? 'Each input line starts with a number in square brackets, like [1]. Answer with exactly the same numbered lines, in the same order, each one translated. Never merge or split lines.'   // i18n-ignore: the model's instructions
        : 'Answer with the translation only.',   // i18n-ignore: the model's instructions
      'Do not explain, do not add notes, quotes or a title. Keep names, numbers and punctuation.',   // i18n-ignore: the model's instructions
      'Copy every mark like ⟦0⟧ or ⟦12⟧ exactly where it belongs in the sentence.',   // i18n-ignore: the model's instructions
    ].join('\n');
  }
  function messages(texts, from, to) {
    const many = texts.length > 1;
    const user = many ? texts.map((s, i) => `[${i + 1}] ${String(s).replace(/\s*\n\s*/g, ' ')}`).join('\n') : String(texts[0]);
    return [{ role: 'system', content: system(from, to, many) }, { role: 'user', content: user }];
  }
  function read(reply, n) {
    const got = new Array(n).fill(null);
    for (const line of String(reply || '').split(/\r?\n/)) {
      const m = /^\s*[[(]?(\d{1,3})[\])\].:]\s*(.*)$/.exec(line);
      if (!m) continue;
      const i = +m[1] - 1;
      if (i < 0 || i >= n || got[i] != null) continue;
      got[i] = m[2].trim();
    }
    return got.every((x) => x != null && x !== '') ? got : null;
  }
  function clean(reply, source) {
    let s = String(reply || '').replace(/^\s*```[\w-]*\n?|\n?```\s*$/g, '').trim();
    s = s.replace(/^(?:translation|translated text|here is the translation)[^:\n]{0,40}:\s*/i, '');
    const src = String(source || '');
    if (!/\n/.test(src)) s = s.split(/\n\s*\n/)[0].replace(/\s*\n\s*/g, ' ');   // a note after a blank line goes
    const q = /^(["'«“„『「])([\s\S]*)(["'»”“』」])$/.exec(s);
    if (q && !/^["'«“„『「]/.test(src.trim())) s = q[2];
    return s.trim();
  }
  return { groups, messages, read, clean, system };
});
