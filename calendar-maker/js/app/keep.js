/* Slop Calendar Maker: keeps the calendar in this browser (shared/session): the design with its watermark, and the
 * pictures apart from it. Says so once when the browser will not take the pictures (its storage is full). With the page
 * open in two tabs, a change in one shows in the other, so neither writes over what the other added. Classic script.
 *   CalApp.keep = { load() -> Promise<{ kept, photos }>, start(), touch(what), flush() } */
(function (g) {
  'use strict';
  const app = g.CalApp, APP = 'calendar-maker', S = g.SlopSession;
  if (!S) return;
  const JOBS = {
    design: { delay: 400, value: () => ({ design: app.design, watermark: app.watermark }) },
    photos: { delay: 800, value: () => Array.from(app.photos, (p) => (p ? { blob: p.blob, at: p.at || null } : null)) },
  };
  let on = false, told = false;
  const tabs = g.BroadcastChannel ? new g.BroadcastChannel('slop-' + APP) : null;   // compat-ok: without it the tabs just do not follow each other

  async function write(key) {
    const job = JOBS[key];
    clearTimeout(job.timer);
    if (!job.dirty) return;
    job.dirty = false;
    const ok = await S.save(APP, key, job.value());
    if (ok && tabs) tabs.postMessage(key);
    if (!ok && key === 'photos' && !told && app.photos.some(Boolean)) { told = true; g.SlopUI.toast(g.SlopI18n.t('calendar-maker.pic.not_kept'), 9000); }
  }
  function touch(what) {
    if (!on) return;
    const key = what === 'photos' ? 'photos' : 'design', job = JOBS[key];
    job.dirty = true;
    clearTimeout(job.timer);
    job.timer = setTimeout(() => write(key), job.delay);
  }
  const flush = () => Promise.all(Object.keys(JOBS).map(write));
  const load = async () => {
    const [kept, photos] = await Promise.all([S.load(APP, 'design', null), S.load(APP, 'photos', null)]);
    return { kept, photos };
  };

  const news = new Set();
  let reading = 0;
  async function follow(key) {
    news.add(key);
    if (reading || JOBS.design.dirty || JOBS.photos.dirty) return;   // this tab's own change is newer: it is written next
    reading = 1;
    try {
      while (news.size) {
        const pictures = news.has('photos');
        news.clear();
        const { kept, photos } = await load();
        if (kept && !JOBS.design.dirty && !JOBS.photos.dirty) await app.take(kept, pictures ? photos : undefined);
      }
    } finally { reading = 0; }
  }
  function start() {
    on = true;
    g.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    if (tabs) tabs.onmessage = (e) => { if (JOBS[e.data]) follow(e.data); };
  }

  app.keep = { load, start, touch, flush };
})(window);
