/* Slop Calendar Maker: SlopCmd commands (Ctrl+K, the shortcut editor, macros) for the page's own actions, and the
 * assistant's commands with arguments (ai-commands.js), loaded by SlopCmd.prepare() when the AI panel or an agent first
 * asks. Classic script, after app/main.js. Ctrl+S saves the design, Ctrl+Z takes back the last change. */
(function (g) {
  'use strict';
  const script = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, g.location.href).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  const loadAI = () => (g.SlopCmdSources ? Promise.resolve() : script('../shared/commands/sources.js')).then(() => script('js/ai-commands.js'));
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);

  function init() {
    const C = g.SlopCmd, app = g.CalApp;
    if (!C || !app) return;
    C.init({ app: 'calendar-maker' });
    const typing = () => !!(C.isTyping && C.isTyping(document.activeElement));
    const idle = () => app.out.busy() === null;
    const file = () => t('menu.file');
    /** A field is read when it is left: what was typed last counts before a shortcut saves or makes a file. */
    const settle = () => { const a = document.activeElement; if (a && a.matches('#cm-panel input:not([type=checkbox]):not([type=range]), #cm-panel textarea')) a.dispatchEvent(new Event('change', { bubbles: true })); };
    const then = (run) => () => { settle(); return run(); };
    const register = () => C.register([
      { id: 'calendar-maker.pdf', title: t('calendar-maker.act.pdf'), group: file(), keys: ['Mod+Enter'], keywords: ['export', 'download', 'vector', 'print shop'], when: idle, run: then(() => app.out.download()) },
      { id: 'calendar-maker.png', title: t('calendar-maker.act.png'), group: file(), keys: [], keywords: ['image', 'picture', 'export'], when: idle, run: then(() => app.out.png()) },
      { id: 'calendar-maker.ics', title: t('calendar-maker.act.ics'), group: file(), keys: [], keywords: ['calendar file', 'export', 'holidays'], when: idle, run: then(() => app.out.ics()) },
      { id: 'calendar-maker.save', title: t('calendar-maker.act.save_design'), group: file(), keys: ['Mod+S'], keywords: ['keep', 'project'], run: then(() => app.out.saveDesign()) },
      { id: 'calendar-maker.open', title: t('calendar-maker.act.open_design'), group: file(), keys: ['Mod+O'], keywords: ['load', 'import'],
        run: () => g.SlopIntake.pick({ to: 'calendar-maker', accept: '.json,.zip,application/json,application/zip', multiple: false }) },
      { id: 'calendar-maker.pictures', title: t('calendar-maker.pic.add'), group: file(), keys: [], keywords: ['photo', 'image'],
        run: () => g.SlopIntake.pick({ to: 'calendar-maker', accept: 'image/*', multiple: true }) },
      { id: 'calendar-maker.date', title: t('calendar-maker.date.add'), group: t('menu.edit'), keys: [], keywords: ['birthday', 'event', 'anniversary'], run: () => app.dates.ask() },
      { id: 'calendar-maker.country', title: t('calendar-maker.hol.add'), group: t('menu.edit'), keys: [], keywords: ['holidays', 'public holiday', 'region'], run: () => app.countries.pick() },
      { id: 'calendar-maker.undo', title: t('calendar-maker.act.undo'), group: t('menu.edit'), keys: ['Mod+Z'], keywords: ['back'], when: () => app.canUndo() && !typing(), run: () => app.undo() },
      { id: 'calendar-maker.redo', title: t('calendar-maker.act.redo'), group: t('menu.edit'), keys: ['Mod+Shift+Z', 'Ctrl+Y'], keywords: ['again'], when: () => app.canRedo() && !typing(), run: () => app.redo() },
      { id: 'calendar-maker.link', title: t('calendar-maker.share.link'), group: file(), keys: [], keywords: ['share', 'url', 'send'], run: () => app.share.link() },
      { id: 'calendar-maker.paste', title: t('calendar-maker.date.paste'), group: t('menu.edit'), keys: [], keywords: ['birthdays', 'csv', 'spreadsheet', 'list'], run: () => app.dateDialogs.paste('') },
      ...g.CalDesign.LAYOUTS.map((id) => ({ id: 'calendar-maker.layout-' + id, title: t('calendar-maker.layout.label') + ': ' + t('calendar-maker.layout.' + id),
        group: t('calendar-maker.layout.label'), keys: [], keywords: ['view', 'calendar'], run: () => app.set({ layout: id }) })),
      ...g.CalPresets.LIST.map((look) => ({ id: 'calendar-maker.style-' + look.id, title: t('calendar-maker.sec.style') + ': ' + t('calendar-maker.style.' + look.id),
        group: t('calendar-maker.sec.style'), keys: [], keywords: ['theme', 'design', 'look'], run: () => app.set(look.patch) })),
    ]);
    register();
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(register);
    if (C.provide) C.provide({ prepare: loadAI });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
