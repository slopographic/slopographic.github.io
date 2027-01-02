/* SlopPrint: the one print dialog for every Slopographic app. Classic script.
 * Uses SlopUI (dialogs, toasts) and SlopCmd (the "Print" command) when present. Exposes window.SlopPrint.
 * Load after shared/slopui.js; printing HTML also needs SlopSanitize (vendor/dompurify/purify.min.js, then
 * shared/sanitize/sanitize.js), which cleans it; the preview and print frames are sandboxed without scripts too.
 * A PDF is shown as the picture its app gives of it, else by the browser's own viewer, which does not run in a sandbox.
 * A browser without a viewer (most phones) cannot print a PDF from a page either: there the dialog saves the file under
 * its name and says to print it from there.
 * Apps call SlopPrint.register(appId, provider) once, then open() or print(). */
(function () {
  'use strict';
  if (window.SlopPrint) return;
  const PAPERS = { A4: [210, 297], Letter: [216, 279], A5: [148, 210], Legal: [216, 356] };
  const SHEETS = { A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148], Letter: [216, 279], Legal: [216, 356], Tabloid: [279, 432] };
  const CSS_PAPER = { A4: 'A4', Letter: 'letter', A5: 'A5', Legal: 'legal' };
  const MARGIN_MM = { normal: 15, narrow: 6, none: 0 };
  const mm = (v) => (v * 96) / 25.4; // millimetres to CSS pixels
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const providers = new Map();
  let lastApp = null, dialogOpen = false, cmdDone = false;

  const say = (k, v) => { const I = window.SlopI18n; return I && I.t ? I.t(k, v) : k; };   // words: shared/i18n/ui/<code>/print.js and the shared tables
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const toast = (msg, ms, act) => { if (window.SlopUI) SlopUI.toast(msg, ms, act); };
  const activeApp = () => { const sc = window.SlopCmd && SlopCmd.app; return sc && providers.has(sc) ? sc : lastApp; };
  const hasProvider = () => providers.has(activeApp());

  /** Page range: '' means all pages; otherwise '1-3, 5'. Returns { ok, text }. */
  function parsePages(s) {
    const parts = String(s || '').split(',').map((p) => p.trim()).filter((p) => p !== '');
    if (!parts.length) return { ok: true, text: '' };
    for (const p of parts) {
      const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(p);
      if (!m || +m[1] < 1 || (m[2] && +m[2] < +m[1])) return { ok: false, text: '' };
    }
    return { ok: true, text: parts.join(', ').replace(/\s*-\s*/g, '-') };
  }

  /** Removes anything that could load or run: scripts, frames, handlers, links and non-local URLs (SlopSanitize). */
  const clean = (html) => window.SlopSanitize.html(html, { urls: 'local', links: false });

  /** The page's own CSS (style blocks and same-origin sheets), read from the CSSOM: nothing is fetched. */
  function pageCss() {
    const out = [];
    for (const sheet of document.styleSheets) {
      if (sheet.href && new URL(sheet.href, location.href).origin !== location.origin) continue;
      try { out.push([...sheet.cssRules].map((r) => r.cssText).join('\n')); } catch (e) { /* unreadable sheet: skip */ }
    }
    return out.join('\n').replace(/<\/style/gi, '<\\/style');
  }
  function rootAttrs() {
    const out = {};
    for (const a of document.documentElement.attributes) if (a.name === 'class' || a.name.startsWith('data-')) out[a.name] = a.value;
    return out;
  }

  /** The srcdoc for the preview ('preview': first page only) or the print frame ('print'). */
  function buildDoc(job, o, mode) {
    const [w, h] = PAPERS[o.paper];
    const land = o.orientation === 'landscape';
    const pw = land ? h : w, ph = land ? w : h;
    const m = MARGIN_MM[o.margin];
    const pages = o.pages || 'all'; // validated text: digits, commas and hyphens only
    const page = `@page{size:${CSS_PAPER[o.paper]} ${o.orientation};margin:${m}mm;/* pages: ${pages} */}`;
    const fit = o.scale === 'fit' ? '.sp-root img,.sp-root svg,.sp-root video,.sp-root canvas,.sp-root table,.sp-root pre{max-width:100%}' : '';
    const base = 'html,body{margin:0!important;background:#fff!important;color:#111!important}' + fit;
    const preview = mode === 'preview' ? `html{overflow:hidden;background:#8a8a8a!important}.sp-root{box-sizing:border-box;width:${pw}mm;height:${ph}mm;padding:${m}mm;background:#fff;overflow:hidden}` : '';
    const root = Object.entries(job.root || {}).map(([k, v]) => ` ${k}="${esc(v)}"`).join('') + ` data-sp-pages="${esc(pages)}"`;
    return '<!doctype html><html lang="en"' + root + '><head><meta charset="utf-8">' +
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline' data: blob:; font-src data: blob:">` +
      `<title>${esc(job.title)}</title><style>${job.css}</style><style>${page}${base}${preview}</style></head>` +
      `<body><div class="sp-root">${job.html}</div></body></html>`;
  }

  /** Prints a srcdoc (or a same-origin blob URL) from a hidden iframe. The iframe is removed on afterprint. */
  function printFrame(src) {
    const f = document.createElement('iframe');
    f.className = 'sp-print';
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    // HTML prints from a frame that runs no script (print() from the parent needs allow-modals; a PDF needs its viewer)
    if (src.srcdoc != null) { f.setAttribute('sandbox', 'allow-same-origin allow-modals'); f.srcdoc = src.srcdoc; } else f.src = src.url;
    document.body.append(f);
    let timer = 0;
    const done = () => { clearTimeout(timer); f.remove(); };
    f.addEventListener('load', () => {
      const w = f.contentWindow;
      timer = setTimeout(done, 600000); // safety net if afterprint never fires
      w.addEventListener('afterprint', done, { once: true });
      try { w.focus(); w.print(); } catch (e) { done(); toast(say('ui.print.refused', { error: String(e.message || e) }), 6000); }
    }, { once: true });
  }

  /** The size of a PDF's paper in words: "A3, 297 × 420 mm, Portrait" ({ w, h } in mm). */
  function sheetText({ w, h }) {
    const near = (a, b) => Math.abs(a - b) <= 1, I = window.SlopI18n, num = (v) => { const r = Math.round(v * 10) / 10; return I && I.num ? I.num(r) : String(r); };
    const name = Object.keys(SHEETS).find((k) => near(SHEETS[k][0], Math.min(w, h)) && near(SHEETS[k][1], Math.max(w, h)));
    return [name, `${num(w)} × ${num(h)} mm`, near(w, h) ? '' : say(w > h ? 'ui.print.landscape' : 'ui.print.portrait')].filter(Boolean).join(', ');
  }
  /** The dialog for a PDF. Paper, margins and scale are in the file, and pages and copies in the browser's own print
   * window, so it has no fields: the pages, the size of the paper, and what to do. o: open()'s. */
  function openPdf(o, title) {
    const U = window.SlopUI, el = U.el, viewer = navigator.pdfViewerEnabled !== false;
    // these frames have no sandbox, so what is in them is opened as a PDF and as nothing else
    const own = o.blob ? URL.createObjectURL(o.blob.type === 'application/pdf' ? o.blob : new Blob([o.blob], { type: 'application/pdf' })) : '', url = own || o.pdfUrl;
    const name = o.name || (o.blob && o.blob.name) || title.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf';
    const shown = o.picture || (viewer ? el('iframe', { class: 'sp-frame', title: say('ui.print.preview'), src: url + (url.startsWith('blob:') ? '#toolbar=0&view=Fit' : '') }) : null);
    const body = el('div', { class: 'sp-body' }, shown ? el('div', { class: 'sp-wrap sp-pdf', role: o.picture ? 'img' : null, 'aria-label': o.picture ? say('ui.print.preview') : null }, shown) : null,
      o.sheet ? el('p', { class: 'sui-p sp-sheet' }, el('b', null, say('ui.print.paper')), ' ', sheetText(o.sheet)) : null,
      el('p', { class: 'sui-p sp-help', role: 'status' }, viewer ? say(o.sheet ? 'ui.print.copies_one' : 'ui.print.pdf_own') : say('ui.print.no_viewer')));
    const save = async () => {
      U.download(o.blob || (await (await fetch(url)).blob()), name);
      if (!viewer) toast(say('ui.print.saved', { name }), 9000);
    };
    dialogOpen = true;
    return U.dialog({ title, cls: 'sp-dlg', body,
      buttons: [{ label: say('menu.cancel') }, { label: say('ui.print.save_pdf'), primary: !viewer, act: save },
        ...(viewer ? [{ label: say('menu.print'), primary: true, act: () => { setTimeout(() => printFrame({ url }), 0); } }] : [])],
      onClose: () => { dialogOpen = false; if (own) setTimeout(() => URL.revokeObjectURL(own), 300000); } });   // a queued print may still need it
  }

  /** Opens the dialog. o: { title, html? | blob? | pdfUrl?, pages?, paper?, orientation?, margin?, scale? }; with a PDF also
   * { name: its file name, sheet: { w, h } the paper in mm, picture: a node that shows its first page (else the browser's
   * viewer shows the file, where there is one) }.
   * Returns the SlopUI dialog or null. */
  function open(o = {}) {
    if (!window.SlopUI || dialogOpen) return null;
    const job = { title: String(o.title || document.title || say('menu.print')), root: o.root || rootAttrs(), css: '' };
    if (o.html == null && (o.blob || (typeof o.pdfUrl === 'string' && /^(blob:|data:application\/pdf[;,])/i.test(o.pdfUrl)))) return openPdf(o, job.title);
    if (o.html == null) { toast(say('ui.print.nothing')); return null; }
    if (!window.SlopSanitize) { toast(say('ui.print.not_ready')); return null; }
    job.html = clean(o.html); job.css = pageCss();
    const U = window.SlopUI, el = U.el;
    const init = { paper: PAPERS[o.paper] ? o.paper : 'A4', orientation: o.orientation === 'landscape' ? 'landscape' : 'portrait',
      margin: Object.prototype.hasOwnProperty.call(MARGIN_MM, o.margin) ? o.margin : 'normal', scale: o.scale === '100' ? '100' : 'fit', pages: String(o.pages || '').trim() };

    const paper = U.select(Object.keys(PAPERS).map((k) => [k, k]), init.paper);
    const orient = U.select([['portrait', say('ui.print.portrait')], ['landscape', say('ui.print.landscape')]], init.orientation);
    const margin = U.select([['normal', say('ui.print.normal')], ['narrow', say('ui.print.narrow')], ['none', say('ui.none')]], init.margin);
    const scale = U.select([['fit', say('ui.print.fit')], ['100', say('ui.print.actual')]], init.scale);
    const pagesIn = el('input', { class: 'sui-input', type: 'text', placeholder: say('ui.print.pages_hint'), value: init.pages, 'aria-label': say('ui.print.range'), autocomplete: 'off', spellcheck: 'false' });
    const copiesIn = U.number(1, 1, 99);
    const help = el('p', { class: 'sui-p sp-help', role: 'status' });
    const frame = el('iframe', { class: 'sp-frame', title: say('ui.print.preview'), scrolling: 'no', tabindex: '-1', sandbox: 'allow-same-origin' });
    const wrap = el('div', { class: 'sp-wrap' }, frame);
    const body = el('div', { class: 'sp-body' }, wrap,
      el('div', { class: 'sp-grid' },
        U.field(say('ui.print.paper'), paper), U.field(say('ui.print.orientation'), orient), U.field(say('ui.print.margins'), margin),
        U.field(say('ui.print.scale'), scale), U.field(say('ui.print.pages'), pagesIn), U.field(say('ui.print.copies'), copiesIn)),
      help);

    const copies = () => Math.min(99, Math.max(1, parseInt(copiesIn.value, 10) || 1));
    const readOpts = () => ({ paper: paper.value, orientation: orient.value, margin: margin.value, scale: scale.value, pages: parsePages(pagesIn.value).text, copies: copies() });
    function updateHelp() {
      const r = parsePages(pagesIn.value), n = copies();
      pagesIn.setAttribute('aria-invalid', String(!r.ok));
      help.classList.toggle('sp-err', !r.ok);
      if (!r.ok) { help.textContent = say('ui.print.range_bad'); return; }
      const parts = [];
      if (r.text) parts.push(say('ui.print.set_pages', { pages: r.text }));
      parts.push(n > 1 ? say('ui.print.copies_n', { n }) : say('ui.print.copies_one'));
      help.textContent = parts.join(' ');
    }
    const fit = () => {
      const land = orient.value === 'landscape', [w0, h0] = PAPERS[paper.value];
      const pw = mm(land ? h0 : w0), ph = mm(land ? w0 : h0), k = wrap.clientWidth / pw;
      Object.assign(frame.style, { width: pw + 'px', height: ph + 'px', transform: `scale(${k})` });
      wrap.style.height = ph * k + 'px';
    };
    function showPreview() {
      frame.srcdoc = buildDoc(job, readOpts(), 'preview');
      fit();
    }
    /** Print (or Save as PDF, which is the same path with a hint). Returns false to keep the dialog open. */
    function go(mode) {
      updateHelp();
      const r = parsePages(pagesIn.value);
      if (!r.ok) { pagesIn.focus(); return false; }
      if (mode === 'save') toast(say('ui.print.save_hint'), 6000);
      const e = Object.assign(readOpts(), { pages: r.text });
      setTimeout(() => printFrame({ srcdoc: buildDoc(job, e, 'print') }), 0);
    }
    const onOpt = () => { updateHelp(); showPreview(); };
    for (const s of [paper, orient, margin, scale]) s.addEventListener('change', onOpt);
    pagesIn.addEventListener('change', onOpt);
    copiesIn.addEventListener('input', updateHelp);
    const onResize = () => fit();
    addEventListener('resize', onResize);

    dialogOpen = true;
    const dlg = U.dialog({
      title: job.title, cls: 'sp-dlg', body,
      buttons: [
        { label: say('menu.cancel') },
        { label: say('ui.print.save_pdf'), act: () => go('save') },
        { label: say('menu.print'), primary: true, act: () => go('print') },
      ],
      onClose: () => {
        dialogOpen = false;
        removeEventListener('resize', onResize);
      },
    });
    updateHelp();
    showPreview();
    requestAnimationFrame(fit);
    return dlg;
  }

  /** Opens the dialog for an element: its outer HTML is cloned, with the page's print CSS. */
  function fromElement(el, opts = {}) {
    if (!el) return null;
    return open(Object.assign({ title: el.getAttribute('aria-label') || document.title, html: el.outerHTML }, opts));
  }

  /** Registers an app's provider: () => { title, html } or { blob } (or a Promise of one) for its current document. */
  function register(appId, provider) {
    if (typeof provider !== 'function') throw new TypeError('SlopPrint.register needs a provider function');
    const id = String(appId);
    providers.set(id, provider);
    lastApp = id;
    return () => { providers.delete(id); };
  }

  /** Prints the registered provider's document: print(appId), or the page's current app when omitted. */
  async function print(appId) {
    const provider = providers.get(appId ? String(appId) : activeApp());
    if (!provider) { toast(say('ui.print.nothing_page')); return null; }
    let r;
    try { r = await provider(); } catch (e) { toast(say('ui.print.prepare_failed', { error: String(e.message || e) })); return null; }
    return r ? open(r) : null;
  }

  /* Ctrl+P (Cmd+P on Mac): only when the page registered a provider. Otherwise the browser's own print runs. */
  function isPrintKey(e) {
    const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
    return mod && !e.shiftKey && !e.altKey && (e.key === 'p' || e.key === 'P');
  }
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || !isPrintKey(e) || !hasProvider()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!dialogOpen && !(window.SlopUI && SlopUI.openDialogs)) print();
  }, true);

  /* The "Print" command in the palette. SlopCmd shows Mod+P; its own dispatcher skips the key when this listener took it. */
  const command = () => SlopCmd.register([{ id: 'print.open', title: say('ui.print.cmd'), group: say('menu.file'), keys: ['Mod+P'], keywords: ['print', 'pdf', 'save as pdf', 'page setup', 'copies'], when: hasProvider, run: () => print() }]);
  function addCommand() {
    if (cmdDone || !window.SlopCmd || !SlopCmd.register) return;
    cmdDone = true;
    command();
    if (window.SlopI18n && SlopI18n.on) SlopI18n.on(command);   // the palette follows a language change
  }
  addCommand();
  addEventListener('load', addCommand);

  /* The stylesheet sits next to this script; add it when the page has not linked it. */
  const me = document.currentScript;
  if (me && me.src) {
    const href = me.src.replace(/print\.js(\?.*)?$/, 'print.css');
    if (![...document.querySelectorAll('link[rel=stylesheet]')].some((l) => l.href === href)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      document.head.append(link);
    }
  }

  window.SlopPrint = { open, print, fromElement, register };
})();
