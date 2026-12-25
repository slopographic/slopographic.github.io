/* SlopCut: autosave of the project to IndexedDB (media blobs are stored as they are imported),
   restore on start, new project, and Slop Hub launch (?drive=<id>). While an edit is kept nowhere (autosave is off or
   failed, and no project file was saved since) SlopGuard (shared/guard.js) asks before the page is left.
   One tab keeps the autosave: the first SlopCut tab holds the 'slopcut-autosave' lock (Web Locks). A second tab (Send to
   SlopCut, Open in SlopCut) starts on its own empty project and neither restores nor autosaves, so it never replaces
   the first tab's project or its media; it says so, and its edits are kept by saving a project file. */
(function () {
  'use strict';
  const SE = window.SE, U = SE.util, M = SE.model;
  const S = SE.session = {};
  let restoring = false, warned = false;
  const HOST = /[?&]macro-host=1(&|$)/.test(location.search);   // the hidden copy keeps nothing (ai/host.js)
  /** Whether leaving the page would lose edits; kept(): the project is saved (autosaved, or as a project file). */
  const dirty = (v) => { if (!HOST && window.SlopGuard) window.SlopGuard.setUnsaved('slopcut', v); };
  S.kept = () => dirty(false);
  // 'writer' (this tab keeps the autosave) or 'other' (another SlopCut tab does). A reload waits a moment for the lock
  // its old page still holds; a tab that does not get it gives up its place, so it never takes over later.
  S.role = null;   // not known yet: nothing is autosaved until it is
  const roleP = HOST || !(navigator.locks && navigator.locks.request) ? Promise.resolve('writer') : new Promise((done) => {
    const ctl = new AbortController(), wait = setTimeout(() => ctl.abort(), 1500);
    navigator.locks.request('slopcut-autosave', { signal: ctl.signal }, () => { clearTimeout(wait); done('writer'); return new Promise(() => {}); })
      .catch(() => done('other'));
  }).then((r) => { S.role = r; return r; });

  S.enabled = () => U.store.get('autosave', true);
  S.save = async function () {
    if (!S.enabled() || restoring || S.role !== 'writer') return;
    try {
      await U.idb.set('project', { v: 1, time: Date.now(), playhead: SE.player ? SE.player.time : 0, doc: M.snapshot(SE.doc) });
      warned = false; dirty(false); SE.emit('saved', {});
    } catch (e) {
      console.warn('SlopCut: autosave failed', e);
      if (!warned) { warned = true; SlopUI.toast(U.t('slopedit.io.autosave_failed'), 10000, { label: U.t('slopedit.io.save_project'), run: () => SE.act.saveProject() }); }
    }
  };
  /** File ▸ Autosave project in this browser: off deletes the stored project, so what is open is kept nowhere. */
  S.setEnabled = function (v) {
    U.store.set('autosave', v);
    if (v) S.save(); else { U.idb.del('project').catch(() => null); if (SE.doc.clips.length || SE.doc.media.length) dirty(true); }
  };
  const later = U.debounce(S.save, 700);
  const quiet = { boot: 1, lang: 1 };   // a redraw, not an edit
  const edited = (e) => { if (!restoring && !(e && quiet[e.label]) && (SE.doc.clips.length || SE.doc.media.length)) dirty(true); later(); };
  SE.on('change', edited);
  SE.on('autosave', edited);
  SE.on('media-ready', later);
  addEventListener('pagehide', () => later.flush());

  /** Restore the autosaved project. Returns true when something was restored. */
  S.restore = async function () {
    if ((await roleP) !== 'writer') { SlopUI.toast(U.t('slopedit.io.other_tab'), 10000); return false; }
    if (!S.enabled()) return false;
    let rec = null;
    try { rec = await U.idb.get('project'); } catch (e) { return false; }
    if (!rec || !rec.doc) { SE.media.gc(); return false; }   // stored files of no project (a second tab's, a crash's)
    restoring = true;
    try {
      SE.setDoc(rec.doc);
      await SE.media.restore(SE.doc.media);
      if (SE.player && rec.playhead) SE.player.seek(rec.playhead);
      SE.emit('change', { label: 'Restore', history: true }); // i18n-ignore: an event label for the code
    } catch (e) { console.warn('SlopCut: could not restore', e); return false; }
    finally { restoring = false; }
    SE.media.gc();
    return true;
  };
  /** Start over. Media blobs of the old project are deleted. */
  S.newProject = async function (ask = true) {
    if (ask && SE.doc.clips.length && !(await SlopUI.confirm(U.t('slopedit.cmd.new_project'), U.t('slopedit.io.new_body'), U.t('slopedit.cmd.new_project'), { danger: true }))) return;
    if (SE.player) SE.player.pause();
    SE.media.clear();
    SE.setDoc(M.newProject());
    SE.project.driveId = null;
    if (SE.player) SE.player.seek(0);
    SE.app.select([]);
    dirty(false);   // nothing to lose in an empty project
    await S.save();
  };
  SE.act.newProject = () => S.newProject(true);

  /** Opened from another app (?drive=<id>: a file, a reel from Slop Gallery, a matte pair from SlopIsolate) or as the
   *  installed app with files: through the intake (io/intake.js). */
  S.launch = () => SE.intake.launch();
})();
