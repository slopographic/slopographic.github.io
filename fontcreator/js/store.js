/* Slop Font: the project kept in this browser between visits (IndexedDB through shared/db, SlopDb: database
 * 'slop-fontcreator', store 'projects', record 'current'), written a moment after each change. A private window or
 * blocked storage simply starts fresh each visit. A change the browser does not keep (storage full or blocked) is said
 * once, with Download project in the toast, and leaving the page then asks first. Classic script, after state.js.
 *   FC.store.restore() → Promise<boolean>   the kept project loaded into the state (true), or a new one (false)
 *   FC.store.flush() → Promise<boolean>     write now (tests, before leaving the page): false when it was not kept
 *   FC.store.kept()                         the last write was kept */
(function (g) {
  'use strict';
  const S = () => g.FC.state;
  let db = null, timer = 0, opening = null, kept = true, warned = false;
  function open() {
    if (opening) return opening;
    opening = g.SlopDb ? g.SlopDb.open('slop-fontcreator', { version: 1, stores: { projects: { keyPath: 'id' } } }).catch(() => null) : Promise.resolve(null);
    return opening.then((d) => { db = d; return d; });
  }
  /** The first change that is not kept says so, with a way to keep the work. */
  function lost() {
    kept = false;
    if (warned || !g.SlopUI) return;
    warned = true;
    g.SlopUI.toast(g.FC.t('fontcreator.store.not_kept'), 12000, { label: g.FC.t('fontcreator.app.download_project'), run: () => g.FC.io.download('sfont') });
  }
  async function flush() {
    clearTimeout(timer); timer = 0;
    const d = await open();
    if (!d) { lost(); return false; }
    try { await d.put('projects', { id: 'current', json: S().snapshot(), at: Date.now() }); kept = true; } catch (e) { lost(); }   // storage full or blocked
    return kept;
  }
  function later() { clearTimeout(timer); timer = setTimeout(flush, 600); }
  async function restore() {
    const d = await open();
    let row = null;
    try { row = d ? await d.get('projects', 'current') : null; } catch (e) { row = null; }
    S().on((e) => { if (e.what !== 'select' && e.what !== 'settings') later(); });
    if (!row || !row.json) return false;
    try { S().boot(JSON.parse(row.json)); return true; } catch (e) { console.warn('Slop Font: the kept project could not be read', e); return false; }
  }
  g.addEventListener('pagehide', () => { if (timer) flush(); });
  g.addEventListener('beforeunload', (e) => { if (!kept && S().dirty()) { e.preventDefault(); e.returnValue = ''; return ''; } });
  g.FC.store = { restore, flush, kept: () => kept };
})(window);
