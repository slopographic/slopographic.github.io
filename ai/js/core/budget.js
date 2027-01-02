/* Slop AI — core/budget: what fits in the model's context window (the catalog's ctx, 4096 tokens for every local model).
 * The tokenizer lives in the engine, so this counts characters at about 3 per token, the safe side for code and for
 * most languages. promptChars(ctx, maxTokens) is the room for the prompt; fitTurns keeps the newest turns that fit. */
'use strict';
window.AI = window.AI || {};
(function (AI) {
  const CHARS_PER_TOKEN = 3;
  const TEMPLATE = 256;   // tokens for the chat template's own markers around each message
  const FLOOR = 1500;     // characters: an attachment always gets at least this much, whatever the settings

  /** Characters the prompt (system message, earlier turns, the new message and its files) may use: the context less the
   *  reply's max tokens (at most half of it) and the template's share. */
  function promptChars(ctx, maxTokens) {
    const c = ctx > 0 ? ctx : 4096, reply = Math.min(maxTokens > 0 ? maxTokens : 1024, Math.floor(c / 2));
    return Math.max(FLOOR, (c - reply - TEMPLATE) * CHARS_PER_TOKEN);
  }

  /** Cuts attachment texts so that together they fit in room characters, in order: a file that does not fit whole keeps
   *  its first part (cut: true), and a file after the room is used up keeps FLOOR characters. Returns new objects. */
  function fitAttachments(atts, room) {
    let left = Math.max(0, room);
    return atts.map((a) => {
      const keep = Math.max(FLOOR, left);
      left = Math.max(0, left - Math.min(a.text.length, keep));
      return a.text.length > keep ? Object.assign({}, a, { text: a.text.slice(0, keep), cut: true }) : a;
    });
  }

  const size = (m) => String(m.content || '').length + 16;
  /** msgs: [system, ...turns] as sent to the engine. Drops the oldest turns (never the system message, never the last
   *  turn) until the characters fit in budget; a reply is dropped with the question before it, so the turns still start
   *  with a user message. */
  function fitTurns(msgs, budget) {
    if (msgs.length < 3) return msgs;
    const head = msgs[0].role === 'system' ? [msgs[0]] : [], turns = msgs.slice(head.length);
    let total = msgs.reduce((n, m) => n + size(m), 0);
    if (total <= budget) return msgs;
    while (turns.length > 1 && total > budget) {
      total -= size(turns.shift());
      while (turns.length > 1 && turns[0].role !== 'user') total -= size(turns.shift());
    }
    return head.concat(turns);
  }

  AI.budget = { promptChars, fitAttachments, fitTurns, CHARS_PER_TOKEN, FLOOR };
})(window.AI);
