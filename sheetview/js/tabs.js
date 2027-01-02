/* Slop Sheets viewer: the open files as the suite's document tabs (SlopDocTabs, shared/doctabs): arrow keys and one Tab
 * stop, Ctrl+W, drag to reorder, the tab menu (rename, Save to Slop Drive, close others), and the open files back after
 * a reload (session.js keeps each file's sheets in this browser). The store keeps the files; the strip keeps their order
 * and which one is on screen, and hands both back (store.setOrder) after every change. A blank tab (the +, or the last
 * file closed) shows the empty page with Open, and a file opened while it is on screen takes its place.
 * mountTabs(store, host) -> { api, restore() } or null without SlopDocTabs. */
import { read } from '../../shared/sheets/read.js';
import { exportSheet, toXlsxBlob } from '../../shared/sheets/write.js';

const t = (k, v) => (window.SlopI18n ? window.SlopI18n.t(k, v) : k);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function mountTabs(store, host) {
  if (!window.SlopDocTabs || !host) return null;
  const adapter = {
    newDoc: () => store.blank(),
    // the file's sheets (plain data, Maps, Sets and Dates, which IndexedDB keeps) and the sheet on screen; sort and filters
    // are the view's and start fresh
    serialize: (d) => (d.blank ? { blank: true } : { name: d.fileName, format: d.format, sheets: d.sheets, sheet: d.sheet, title: d.name }),
    restore(s) {
      if (s && s.blank) return store.blank();
      if (!s || !Array.isArray(s.sheets) || !s.sheets.length) throw new Error('no sheets stored');
      const d = store.makeDoc(s, { name: String(s.name || '') });
      if (s.title) d.name = String(s.title);
      return d;
    },
    title: (d) => (d.blank ? t('sheetview.tabs.blank') : d.name),
    dirty: () => false,   // a viewer: nothing to lose, the file is where it came from
    activate() {}, deactivate() {},
    drive: {
      ext: '.xlsx', mime: XLSX,
      toBlob: (d) => toXlsxBlob(d.sheets.map((s) => exportSheet(s))),
      fromBlob: async (blob, name) => store.makeDoc(await read(blob, { name }), { name }),
    },
  };
  const api = SlopDocTabs.mount(host, adapter, { appId: 'sheetview' });
  const onlyBlank = () => { const all = api.tabs(); return all.length === 1 && all[0].doc.blank; };
  const sync = () => { store.setOrder(api.tabs().map((r) => r.doc), api.current()); host.hidden = onlyBlank(); };
  api.on((why, tab) => {
    // a rename on the strip (double-click, F2, its menu) renames the file here too: the status line and exports follow it
    if (why === 'content' && tab && !tab.doc.blank) {
      const row = api.tabs().find((r) => r.doc === tab.doc);
      if (row && row.name) { tab.doc.name = row.name; api.setName(tab.doc, null); return; }
    }
    sync();
  });
  store.link({
    open(doc) {
      const cur = api.current();
      api.openDoc(doc, { origName: doc.fileName });
      if (cur && cur.blank) api.close(cur);
    },
    select: (doc) => api.activate(doc),
    close: (doc) => api.close(doc),
    changed: (doc) => { if (doc) api.changed(doc); },
  });
  const session = SlopDocTabs.session('sheetview', api, { notice: (msg) => window.SlopUI && window.SlopUI.toast(msg, 4200) });
  return { api, restore: () => session.restore().then((n) => { sync(); return n; }), flush: () => session.flush() };
}
