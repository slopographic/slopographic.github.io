/* Slop Stems: a song from a file, always at 44.1 kHz in stereo (the stem model's rate: the browser resamples while it decodes;
 * a mono file plays the same on both sides). Songs are kept as AudioBuffers, which the player plays and the export reads
 * (getChannelData), so a song is in memory once. Classic script: SlopStems.audio.
 *   RATE, MAX_SECONDS (20 minutes: three stereo copies of a song stay in memory), AI_SECONDS (10 minutes: five, for the AI split)
 *   decode(file) → Promise<{ buffer, mono, seconds }>     plain-word errors: no sound, too long
 *   toBuffer([l, r], rate) → AudioBuffer
 *   sample() → File                                       the sample song (core/sample.js) as a WAV file, so it comes in
 *                                                         like any song (the drop zone's "Try a sample song", shared/intake)
 *   channels(buffer) → [l, r]                             the buffer's own arrays (not copies) */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  const RATE = 44100, MAX_SECONDS = 20 * 60, AI_SECONDS = 10 * 60;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);

  function toBuffer(chs, rate = RATE) {
    const len = chs[0].length, b = new AudioBuffer({ length: Math.max(1, len), numberOfChannels: 2, sampleRate: rate });
    b.copyToChannel(chs[0], 0);
    b.copyToChannel(chs[1] || chs[0], 1);
    return b;
  }
  const channels = (b) => [b.getChannelData(0), b.getChannelData(b.numberOfChannels > 1 ? 1 : 0)];

  async function decode(file) {
    let buf;
    try {
      const bytes = await file.arrayBuffer();
      buf = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(bytes);
    } catch (e) {
      throw new Error(t('stems.err.decode', { name: file.name || '' }));
    }
    if (!buf || !buf.length || !buf.numberOfChannels) throw new Error(t('stems.err.silent', { name: file.name || '' }));
    if (buf.duration > MAX_SECONDS) throw new Error(t('stems.err.too_long', { max: MAX_SECONDS / 60 }));
    const mono = buf.numberOfChannels === 1;
    const out = buf.numberOfChannels === 2 && buf.sampleRate === RATE ? buf : toBuffer(channels(buf), buf.sampleRate);
    return { buffer: out, mono, seconds: out.duration };
  }
  function sample() {
    const s = S.sample.make({ rate: RATE });
    return new File([S.wav.wav([s.left, s.right], RATE)], sampleName(), { type: 'audio/wav' });
  }
  const sampleName = () => t('stems.app.sample_name') + '.wav';
  S.audio = { RATE, MAX_SECONDS, AI_SECONDS, decode, toBuffer, sample, sampleName, channels };
})(window);
