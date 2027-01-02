/* SlopCut: putting new material into a project at a time. Pure (no DOM): tests/node/slopcut-place.test.mjs runs it.
     freeze(p, id, t, dur, mediaId) → the new still's id (or null): the video clip is split at t (with its linked sound),
       everything from t on moves right by dur, and the still (mediaId: a picture of the clip's frame at t, in the bin)
       fills the gap on the clip's track with the clip's look (transform, crop, colour, mask, green screen)
     freeTrack(p, kind, a, b) → the first unlocked track of that kind with nothing in [a, b); a new one when there is none
     srcTime(c, t) → the source time of clip c at timeline time t */
(function () {
  'use strict';
  const SE = window.SE, M = SE.model, E = SE.edit;
  const P = SE.place = {};
  const EPS = 1e-6;
  /** What a still made from a clip keeps of it. */
  const LOOK = ['x', 'y', 'scale', 'rot', 'opacity', 'cropL', 'cropT', 'cropR', 'cropB', 'bright', 'contrast', 'sat', 'temp'];
  const copy = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

  P.srcTime = (c, t) => c.in + (t - c.start) * c.speed;

  P.freeze = function (p, id, t, dur, mediaId) {
    const c = M.clip(p, id), tk = c && M.track(p, c.track);
    if (!c || c.kind !== 'video' || !tk || tk.lock || !(dur > 0) || t < c.start - EPS || t >= M.end(c) - EPS) return null;
    E.split(p, t, [id]);                        // nothing to split at the clip's first frame
    E.rippleShift(p, t, dur);
    const still = M.newClip({ kind: 'image', media: mediaId, track: c.track, start: t, dur });
    for (const k of LOOK) still[k] = c[k];
    still.mask = copy(c.mask);
    still.key = copy(c.key);
    p.clips.push(still);
    return still.id;
  };

  P.freeTrack = function (p, kind, a, b) {
    const busy = (tk) => tk.lock || p.clips.some((c) => c.track === tk.id && c.start < b - EPS && M.end(c) > a + EPS);
    return p.tracks.find((tk) => tk.kind === kind && !busy(tk)) || M.addTrack(p, kind);
  };
})();
