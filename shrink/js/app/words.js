/* Slop Shrink: the page's words (shrink/i18n tables, through SlopI18n) and the way numbers are written: sizes in MB, bitrates
 * in kbps, lengths and the time left. The choices of the panel's lists are drawn here too, so a language change redraws
 * them. Classic script: SlopShrink.words.
 *   t(key, vars), on(fn)          a word; fn runs after every language change
 *   size(bytes), kbps(n)          '9.62 MB', '1,180 kbps' (the language's digits and separators)
 *   len(sec), left(sec)           '1:05'; 'About 40 seconds left' / 'About 2:10 left'
 *   options()                     fills the Picture size, Frame rate, Sound, Format and Engine lists */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const num = (n) => (g.SlopI18n && g.SlopI18n.num ? g.SlopI18n.num(n) : String(n));
  const on = (fn) => { if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(fn); };

  const size = (bytes) => t('shrink.unit.mb', { n: num(S.plan.mb(bytes)) });
  const kbps = (n) => t('shrink.unit.kbps', { n: num(Math.round(n)) });
  const len = (sec) => S.plan.clock(sec);
  const left = (sec) => (sec < 60 ? t('shrink.prog.left_sec', { n: Math.max(1, Math.round(sec)) }) : t('shrink.prog.left_min', { time: S.plan.clock(sec) }));
  const goal = (s) => t('shrink.unit.mb', { n: num(S.plan.targetMb(S.plan.clean(s))) });

  function fill(id, list) {
    const sel = document.getElementById(id);
    if (!sel) return;
    const v = sel.value;
    sel.replaceChildren(...list.map(([value, text]) => Object.assign(document.createElement('option'), { value, textContent: text })));
    if (list.some(([value]) => value === v)) sel.value = v;
  }
  function options(info) {
    const P = S.plan, short = info ? Math.min(info.width, info.height) : 0;
    fill('sk-size', P.SIZES.map((v) => [v, v === 'auto' ? t('shrink.set.size_auto') : v === 'orig' ? (info && info.width ? t('shrink.set.size_keep', { w: String(info.width), h: String(info.height) }) : t('shrink.set.size_orig'))
      : t(short && Number(v) >= short ? 'shrink.set.size_n_same' : 'shrink.set.size_n', { n: v })]));
    fill('sk-fps', P.RATES.map((v) => [v, v === 'auto' ? t('shrink.set.fps_auto') : v === 'orig' ? t('shrink.set.fps_orig') : t('shrink.set.fps_n', { n: v })]));
    fill('sk-audio', P.SOUNDS.map((v) => [v, v === 'auto' ? t('shrink.set.audio_auto') : v === 'off' ? t('shrink.set.audio_off') : t('shrink.set.audio_n', { n: v })]));
    fill('sk-format', P.FORMATS.map((v) => [v, t('shrink.set.fmt_' + v)]));
    fill('sk-engine', P.ENGINES.map((v) => [v, t('shrink.set.eng_' + v)]));
  }
  S.words = { t, on, num, size, kbps, len, left, goal, options };
})(typeof window !== 'undefined' ? window : globalThis);
