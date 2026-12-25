/* Slop Shrink: the middle of the page. The empty page (the drop zone with a sample, js/app/layout.js attaches it), the video
 * with Original and Shrunk to compare (the playhead stays where it was), what the video is, the progress of a shrink
 * (what it is doing, a bar, the time left) and the result card (the new size against the old and the goal, the picture,
 * how long it took). Classic script: SlopShrink.view.
 *   show(item)                 the video (null: the empty page)
 *   compare(which)             'orig' | 'out'
 *   progress(state)            { stage, pass, frac, left, two } or null
 *   result(item, stale)        the card for a finished video (null hides it); stale: made with other settings
 *   note(text)                 the status line under it */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {}), $ = (id) => document.getElementById(id);
  let item = null, which = 'orig';
  const W = () => S.words;

  function facts(it) {
    const i = it.info, w = W(), bits = [w.size(i.size), w.len(i.duration)];
    if (i.width) bits.push(w.t('shrink.stage.dims', { w: String(i.width), h: String(i.height) }));
    if (i.fps && i.video) bits.push(w.t('shrink.set.fps_n', { n: w.num(Math.round(i.fps * 100) / 100) }));
    const codecs = [i.video && i.video.label, i.audio && i.audio.label].filter(Boolean);
    if (codecs.length) bits.push(codecs.join(', '));
    return bits.join(' · ');
  }
  function show(it) {
    item = it || null;
    $('sk-empty').hidden = !!item;
    $('sk-stage').hidden = !item;
    const v = $('sk-video');
    if (!item) { v.removeAttribute('src'); try { v.load(); } catch (e) { /* none */ } result(null); progress(null); return; }
    which = item.result ? 'out' : 'orig';
    paint();
    $('sk-facts').textContent = facts(item);
  }
  /** The player shows the original or the result; the playhead and play state carry over. */
  function paint() {
    const v = $('sk-video'), it = item, out = which === 'out' && it.result;
    const url = out ? it.result.url : it.url, plays = out ? it.result.plays !== false : it.info.playable;
    $('sk-compare').hidden = !it.result;
    for (const b of document.querySelectorAll('#sk-compare button')) b.setAttribute('aria-pressed', String(b.dataset.v === (out ? 'out' : 'orig')));
    $('sk-noplay').hidden = plays;
    $('sk-noplay').textContent = W().t(out ? 'shrink.stage.no_play_out' : 'shrink.stage.no_play');
    v.hidden = !plays;
    if (!plays || v.dataset.url === url) return;
    const at = v.currentTime || 0, playing = !v.paused;
    v.dataset.url = url;
    v.src = url;
    v.addEventListener('loadedmetadata', () => { try { v.currentTime = Math.min(at, v.duration || at); } catch (e) { /* not seekable */ } if (playing) v.play().catch(() => {}); }, { once: true });
    v.onerror = () => { if (out) it.result.plays = false; else it.info.playable = false; paint(); };
  }
  function compare(w) { if (!item) return; which = w === 'out' && item.result ? 'out' : 'orig'; paint(); }

  function stepText(st) {
    const w = W(), pct = Math.round(Math.max(0, Math.min(1, st.frac || 0)) * 100) + ' %';
    if (st.stage === 'probe') return w.t('shrink.prog.probe');
    if (st.stage === 'engine') return w.t('shrink.prog.engine');
    if (st.stage === 'audio') return w.t('shrink.prog.audio', { pct });
    if (st.stage === 'video') return st.pass > 1 ? w.t('shrink.prog.video_pass', { pass: st.pass, pct }) : w.t('shrink.prog.video', { pct });
    if (st.pass > 1) return w.t('shrink.prog.ff_again', { pct });
    if (!st.two) return w.t('shrink.prog.ff_one', { pct });
    return st.frac < 0.4 ? w.t('shrink.prog.ff_measure', { pct: Math.round((st.frac / 0.4) * 100) + ' %' }) : w.t('shrink.prog.ff_encode', { pct: Math.round(((st.frac - 0.4) / 0.6) * 100) + ' %' });
  }
  function progress(st) {
    $('sk-progress').hidden = !st;
    if (!st) return;
    $('sk-step').textContent = stepText(st);
    const m = $('sk-meter');
    if (st.stage === 'probe' || st.stage === 'engine') m.removeAttribute('value'); else m.value = Math.max(0, Math.min(1, st.frac || 0));
    $('sk-left').textContent = st.left != null ? W().left(st.left) : '';
  }

  function result(it, stale) {
    const box = $('sk-result');
    if (!it || !it.result) { box.hidden = true; box.replaceChildren(); return; }
    const w = W(), r = it.result, p = r.plan, el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text || '' });
    const smaller = Math.max(0, Math.round((1 - r.blob.size / it.info.size) * 100));
    const head = el('div', 'sk-res-head');
    head.append(el('span', 'sk-res-size', w.size(r.blob.size)), el('span', 'sk-badge ' + (r.over ? 'sk-over' : 'sk-fits'), w.t(r.over ? 'shrink.res.over' : 'shrink.res.fits', { goal: w.size(p.target) })));
    const rows = el('dl', 'sk-res-rows');
    const row = (k, v) => { const d = el('div', 'sk-res-row'); d.append(el('dt', '', k), el('dd', '', v)); rows.append(d); };
    row(w.t('shrink.res.was'), w.t('shrink.res.was_v', { was: w.size(it.info.size), pct: smaller + ' %' }));
    row(w.t('shrink.plan.picture'), w.t('shrink.plan.picture_v', { w: String(p.w), h: String(p.h), fps: String(p.fps) }));
    row(w.t('shrink.plan.video'), w.kbps(r.videoKbps) + (r.audioKbps ? ' · ' + w.t('shrink.res.sound_v', { kbps: w.kbps(r.audioKbps) }) : ''));
    row(w.t('shrink.res.took'), w.t(r.passes === 1 ? 'shrink.res.took_one' : 'shrink.res.took_v', { time: w.len(r.seconds), n: r.passes }) + ' · ' + w.t('shrink.plan.eng_' + r.engine));
    box.replaceChildren(head, rows);
    if (r.over) {
      box.append(el('p', 'sk-res-note', w.t('shrink.res.over_note', { size: w.size(r.blob.size), goal: w.size(p.target) })));
      if (r.engine === 'browser') {
        const b = el('button', 'sui-btn sk-res-ffmpeg', w.t('shrink.res.use_ffmpeg'));
        b.type = 'button'; b.id = 'sk-use-ffmpeg';
        b.addEventListener('click', () => S.app.withEngine('ffmpeg'));
        box.append(b);
      }
    } else if (r.fellBack) box.append(el('p', 'sk-res-note', w.t('shrink.res.why_ffmpeg')));
    if (stale) box.append(el('p', 'sk-res-note', w.t('shrink.res.stale', { goal: w.size(p.target) })));
    box.hidden = false;
  }
  const note = (text) => { $('sk-note').textContent = text || ''; };
  function wire() {
    for (const b of document.querySelectorAll('#sk-compare button')) b.addEventListener('click', () => compare(b.dataset.v));
  }
  S.view = { show, compare, progress, result, note, wire, current: () => item, showing: () => which };
})(typeof window !== 'undefined' ? window : globalThis);
