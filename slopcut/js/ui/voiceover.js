/* SlopCut: Record voiceover (Sequence ▸ Record voiceover…, tl.voiceover). A SlopUI dialog picks the microphone and shows
   its level; Record counts 3-2-1, then plays the timeline from the playhead (muted when asked, against echo) while
   MediaRecorder records the microphone; Stop ends both. Keep puts the recording in the bin and on the first free audio
   track at the start time (core/place.js freeTrack), one undo step; Retake records again. A refused microphone is a toast.
     SE.voice.open() → resolves when the dialog is up (false when the microphone was refused);
     SE.voice.record(), stop(), keep() → the new clip id, retake(), close()   (the dialog's buttons; also for the tests) */
(function () {
  'use strict';
  const SE = window.SE, U = SE.util, h = U.h;
  const V = SE.voice = { COUNT: 3 };
  const MIC = { echoCancellation: true, noiseSuppression: true };
  const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  let st = null;   // the open dialog: { dlg, stream, src, an, raf, ui, rec, chunks, at, blob, len, gen }

  const tc = (t) => U.timecode(t, SE.doc.fps);
  async function mic(deviceId) {
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia || typeof MediaRecorder !== 'function') throw new Error(U.t('slopedit.voice.no_mic'));
    return md.getUserMedia({ audio: deviceId ? Object.assign({ deviceId: { exact: deviceId } }, MIC) : MIC });
  }
  /** The stream to record and to meter (an earlier one is stopped). */
  function use(stream) {
    if (st.stream) st.stream.getTracks().forEach((tk) => tk.stop());
    if (st.src) st.src.disconnect();
    st.stream = stream;
    const ac = SE.player.audioContext();
    if (ac) { st.src = ac.createMediaStreamSource(stream); st.an = st.an || ac.createAnalyser(); st.an.fftSize = 512; st.src.connect(st.an); }
  }
  function meter() {
    if (!st) return;
    if (st.an) {
      const d = new Uint8Array(st.an.fftSize); st.an.getByteTimeDomainData(d);
      let sum = 0; for (const v of d) sum += ((v - 128) / 128) ** 2;
      st.ui.bar.style.width = Math.min(100, Math.sqrt(sum / d.length) * 300).toFixed(1) + '%';
    }
    if (st.rec) st.ui.say.textContent = U.t('slopedit.voice.recording', { time: tc(Math.max(0, SE.player.time - st.at)) });
    st.raf = requestAnimationFrame(meter);
  }
  /** Which buttons show: ready (Record), count and rec (Stop), review (Keep, Retake). */
  function paint(phase) {
    const b = st.ui.btn;
    b.record.hidden = phase !== 'ready'; b.stop.hidden = phase !== 'rec' && phase !== 'count';
    b.keep.hidden = b.retake.hidden = phase !== 'review';
    st.ui.dev.disabled = phase !== 'ready' && phase !== 'review';
    if (phase === 'ready') st.ui.say.textContent = U.t('slopedit.voice.ready', { time: tc(SE.player.time) });
    if (phase === 'review') st.ui.say.textContent = U.t('slopedit.voice.review', { len: U.dur(st.len) });
  }
  function refused(e) {
    const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    SlopUI.toast(denied ? U.t('slopedit.voice.denied') : U.t('slopedit.voice.failed', { why: (e && e.message) || e }));
  }

  V.open = async function () {
    if (st) return true;
    SE.player.pause();
    let stream;
    try { stream = await mic(); } catch (e) { refused(e); return false; }
    const devs = await navigator.mediaDevices.enumerateDevices().then((l) => l.filter((d) => d.kind === 'audioinput')).catch(() => []);
    const dev = SlopUI.select([['', U.t('slopedit.voice.default_mic')]].concat(devs.filter((d) => d.deviceId && d.deviceId !== 'default').map((d, i) => [d.deviceId, d.label || U.t('slopedit.voice.mic_n', { n: i + 1 })])), '');
    const mute = SlopUI.check(U.t('slopedit.voice.mute'), true);
    const bar = h('span', { class: 'vo-bar' }), say = h('p', { class: 'sui-p vo-say', role: 'status', 'aria-live': 'polite' });
    const btn = {
      record: h('button', { type: 'button', class: 'sui-btn sui-primary', onclick: () => V.record() }, U.t('slopedit.voice.record')),
      stop: h('button', { type: 'button', class: 'sui-btn sui-primary', onclick: () => V.stop() }, U.t('slopedit.voice.stop')),
      keep: h('button', { type: 'button', class: 'sui-btn sui-primary', onclick: () => V.keep() }, U.t('slopedit.voice.keep')),
      retake: h('button', { type: 'button', class: 'sui-btn', onclick: () => V.retake() }, U.t('slopedit.voice.retake')),
    };
    st = { stream: null, src: null, an: null, raf: 0, rec: null, chunks: [], at: 0, blob: null, len: 0, gen: 0, ui: { dev, mute: mute.input, bar, say, btn } };
    use(stream);
    dev.addEventListener('change', async () => { try { use(await mic(dev.value)); } catch (e) { refused(e); } });
    const body = h('div', { class: 'vo-body' }, SlopUI.field(U.t('slopedit.voice.mic'), dev),
      h('div', { class: 'vo-meter', role: 'meter', 'aria-label': U.t('slopedit.voice.level') }, bar), mute.el, say,
      h('div', { class: 'vo-btns' }, btn.record, btn.stop, btn.keep, btn.retake));
    st.dlg = SlopUI.dialog({ title: U.t('slopedit.voice.title'), cls: 'sui-narrow vo-dlg', body, buttons: [{ label: U.t('menu.close') }], onClose: () => V.close() });
    paint('ready');
    meter();
    return true;
  };
  V.record = async function () {
    if (!st || st.rec) return;
    const gen = ++st.gen;
    st.blob = null; paint('count');
    for (let n = V.COUNT; n > 0; n--) { st.ui.say.textContent = String(n); await U.sleep(1000); if (!st || st.gen !== gen) return; }
    const type = TYPES.find((x) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(x));
    const rec = new MediaRecorder(st.stream, type ? { mimeType: type } : undefined);
    st.chunks = []; st.rec = rec; st.at = SE.player.time;
    rec.ondataavailable = (e) => { if (st && e.data && e.data.size) st.chunks.push(e.data); };
    SE.player.mute(st.ui.mute.checked);
    rec.start(250);
    SE.player.play(1);
    paint('rec');
  };
  V.stop = async function () {
    if (!st) return null;
    if (!st.rec) { st.gen++; paint('ready'); return null; }   // during the countdown: nothing was recorded
    const rec = st.rec, done = new Promise((res) => { rec.onstop = res; });
    st.rec = null;
    rec.stop(); SE.player.pause(); SE.player.mute(false);
    await done;
    st.len = Math.max(0, SE.player.time - st.at);
    st.blob = new Blob(st.chunks, { type: (rec.mimeType || 'audio/webm').split(';')[0] });
    SE.player.seek(st.at);
    paint('review');
    return st.blob;
  };
  V.retake = function () { if (!st) return null; st.blob = null; return V.record(); };
  V.keep = async function () {
    if (!st || !st.blob) return null;
    const { blob, at } = st, ext = /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
    const name = U.t('slopedit.voice.file', { time: tc(at).replace(/:/g, '-') }) + '.' + ext, len = st.len;
    st.dlg.close(true);
    const [meta] = await SE.media.importFiles([new File([blob], name, { type: blob.type })], { from: 'voiceover' });
    if (!meta) return null;
    let id = null;
    SE.change(U.t('slopedit.cmd.record_voiceover'), (p) => {
      const dur = meta.dur > 0 ? meta.dur : len, tk = SE.place.freeTrack(p, 'audio', at, at + dur);
      id = SE.edit.addMedia(p, Object.assign({}, meta, { dur }), tk.id, at)[0] || null;
    });
    if (id) { SE.app.select([id]); SE.app.status(U.t('slopedit.voice.added', { time: tc(at) })); }
    return id;
  };
  /** The dialog closed: a recording going on is thrown away, the microphone is let go. */
  V.close = function () {
    if (!st) return;
    const s = st; st = null;
    cancelAnimationFrame(s.raf);
    if (s.rec && s.rec.state !== 'inactive') { s.rec.stop(); SE.player.pause(); }
    SE.player.mute(false);
    if (s.src) s.src.disconnect();
    if (s.stream) s.stream.getTracks().forEach((tk) => tk.stop());
    s.dlg.close(false);
  };
  V.isOpen = () => !!st;
})();
