/* Slop Translate: files in and out. In: the suite's one way (shared/intake, spec 'translate'): a drop anywhere on the
 * page, Open, a paste of a file, Slop Drive (?drive= from another app's Open in…), and the examples. A text file
 * (.txt, .md, .srt, .vtt) fills the Original box; a file in another encoding than UTF-8 is read as Windows-1252, which most
 * older subtitle files are. Out: Copy, Download (the file's own kind and name with the language: Film.sv.srt; typed text
 * as .txt), Download with the original (both languages: a subtitle cue holds the translation over the original line),
 * and Open in… / Save to Slop Drive (shared/intake/outtake.js). Classic script.
 * Exposes SlopTranslate.files = { register(), open(text, o), copy(), download(), both(), moreItems(), outName(), sample(id) }. */
(function (g) {
  'use strict';
  const T = g.SlopTranslate, U = T.util, S = T.state, V = T.view, $ = U.$, t = U.t;
  const EXTS = ['.txt', '.text', '.md', '.markdown', '.srt', '.vtt'];
  const TYPES = ['text/plain', 'text/markdown', 'text/vtt', 'application/x-subrip', 'text/srt'];
  const MAX = 5 * 1048576;
  const MIME = { srt: 'application/x-subrip', vtt: 'text/vtt', md: 'text/markdown', text: 'text/plain' };
  const EXT = { srt: '.srt', vtt: '.vtt', md: '.md', text: '.txt' };

  async function read(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
  }
  /** Puts a text in the Original box (a file, an example): one undo step back to what was there; then translates (a file
   *  only with an engine that is ready, as typing does: a dropped file never starts a download by itself). */
  function open(text, { name = '', kind = '', type = '', label = '', live = true } = {}) {
    const before = S.snapshot();
    $('tl-src').value = text.replace(/^﻿/, '');
    S.file = name ? { name, kind: kind || T.subs.kindOf(text, name), type } : null;
    S.kind = S.file ? S.file.kind : T.subs.kindOf(text);
    Object.assign(S, { detected: null, model: null, outs: [], flags: {}, stale: false, edited: false });
    $('tl-out').value = '';
    V.error(''); V.status('');
    if (before.src.trim()) T.history.push(label || t('translate.undo.open'), async () => { S.restore(before); V.paint(); if (T.panel) T.panel.paint(); return { ok: true }; });
    V.paint(); if (T.panel) T.panel.paint();
    if (T.engineUi) T.engineUi.refresh();
    return T.go.translate({ live });
  }
  function register() {
    g.SlopIntake.register({
      id: 'translate',
      accept: { types: TYPES, exts: EXTS, noun: 'translate.drop.noun', maxBytes: MAX },
      driveAccept: TYPES.concat(['text/*']),
      process: async (file) => {
        const text = await read(file);
        if (!text.trim()) throw new Error(t('translate.drop.empty', { name: file.name }));
        // the translation runs on its own: the next file dropped does not wait for it
        open(text, { name: file.name, type: file.type, label: t('translate.undo.file', { name: file.name }) }).catch((e) => console.warn('Slop Translate:', e));
        return file.name;
      },
    });
  }
  function sample(id) {
    const s = T.samples.pick(id, S.to);
    if (S.from !== 'auto' && S.from !== s.lang) { S.from = 'auto'; S.save(); }
    return open(s.text, { name: s.name, label: t('translate.undo.sample'), live: false });
  }

  /** The file name of the translation: the source's name with the language before the extension (tag: 'en+sv' for a
   *  file with both languages). */
  function outName(tag = S.to) {
    const kind = S.model ? S.model.kind : S.kind, ext = EXT[kind] || '.txt';
    if (S.file) {
      const base = S.file.name.replace(/\.[^.]+$/, '').replace(new RegExp('\\.' + (S.detected ? S.detected.lang : S.from) + '$'), '');
      return base + '.' + tag + (/\.[^.]+$/.test(S.file.name) && EXT[S.file.kind] === ext ? S.file.name.match(/\.[^.]+$/)[0] : ext);
    }
    return t('translate.file.name', { lang: tag }) + ext;
  }
  const blob = (text, kind) => new Blob([text], { type: (MIME[kind] || 'text/plain') + ';charset=utf-8' });
  function copy() {
    const text = $('tl-out').value;
    if (!text) return;
    const done = () => U.toast(t('ui.copied'));
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => U.toast(t('translate.toast.copy_failed')));
    else U.toast(t('translate.toast.copy_failed'));
  }
  function download() {
    const text = $('tl-out').value;
    if (!text) return;
    g.SlopUI.download(blob(text, S.model ? S.model.kind : S.kind), outName());
  }
  /** Both languages in one file: each subtitle cue holds the translation over the original; text alternates lines. */
  function bothText() {
    const m = S.model;
    if (!m || S.edited) return null;
    if (m.doc) {
      const per = [];
      m.units.forEach((u) => { if (S.outs[u.i] != null) (per[u.cue] = per[u.cue] || []).push(u.parts > 1 ? u.pre + S.outs[u.i] : S.outs[u.i]); });
      const src = T.subs.cues(m.doc).map((c) => c.lines.join('\n'));
      return T.subs.write(m.doc, per.map((x, c) => (x ? x.join('\n') + '\n' + src[c] : null)));
    }
    return m.units.map((u) => (u.skip || S.outs[u.i] == null ? u.pre + u.body + u.post : u.pre + S.outs[u.i] + u.post + m.eol + u.pre + u.body + u.post)).join(m.eol);
  }
  function both() {
    const text = bothText();
    if (!text) { U.toast(t('translate.toast.both_edited')); return; }
    g.SlopUI.download(blob(text, S.model.kind), outName((S.from === 'auto' ? (S.detected ? S.detected.lang : '') : S.from) + '+' + S.to));
  }
  /** The More menu: Download with the original, then Open in… and Save to Slop Drive (one builder, SlopOuttake). */
  function moreItems() {
    const kind = S.model ? S.model.kind : S.kind;
    const out = g.SlopOuttake ? g.SlopOuttake.items({ get: () => blob($('tl-out').value, kind), name: () => outName(), type: MIME[kind] || 'text/plain', from: 'translate' }) : [];
    return [{ label: t('translate.foot.both'), act: both, disabled: !S.model || S.edited }, out.length ? { heading: t('translate.foot.send') } : null, ...out.filter((x) => x !== '-')];
  }
  T.files = { register, open, read, copy, download, both, bothText, moreItems, outName, sample, EXTS };
})(window);
