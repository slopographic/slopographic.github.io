// The page fonts: the same TrueType files measure the text, draw it on screen and go into the PDF, so lines break in the
// same place everywhere. All are bundled with the site (shared/fonts, OFL). Characters a family lacks fall back to Arimo,
// then to the Noto font of their language once this browser has it (pdf.js asks before downloading one), else to the
// computer's own fonts. The title families come only as WOFF2, which a PDF cannot hold: they are unpacked with the site's
// own decoder (vendor/woff2, in a worker) when a PDF is made. Classic script (browser). window.SlopPageFonts:
//   FAMILIES -> [{ id, name }]      css(id, text?) -> a CSS font-family list       url(id, bold, italic) -> the file's URL
//   used(id, text) -> the family a text asked for in id is set in: Arimo when id is a title family without its letters
//   ready(ids) -> Promise           loads the faces for the screen           bytes(id, bold, italic) -> Promise<[ArrayBuffer]>
//                                   (the TrueType files of a face: Latin and Latin Extended apart for a title family)
//   measure(text, style) -> width in mm (style { font, bold, italic, size: mm })
//   language(packs) -> Promise<boolean>     uses these downloaded language fonts from now on ('noto-arabic' …); true when
//                                           that changes the measure: lay out again
//   adopt(pages, lang) -> Promise<boolean>  the same with the fonts laid-out pages need and this browser has; never asks
(function () {
  'use strict';
  if (window.SlopPageFonts) return;
  const SELF = (document.currentScript && document.currentScript.src) || location.href;
  const DIR = new URL('../fonts/', SELF).href;
  const FAMILIES = [
    { id: 'sans', name: 'Arimo', dir: 'arimo/ttf/Arimo' },
    { id: 'modern', name: 'Inter Tight', dir: 'inter-tight/ttf/InterTight' },
    { id: 'display', name: 'Archivo', dir: 'archivo/ttf/Archivo' },
    { id: 'humanist', name: 'Carlito', dir: 'carlito/ttf/Carlito' },
    { id: 'serif', name: 'Caladea', dir: 'caladea/ttf/Caladea' },
    { id: 'mono', name: 'Cousine', dir: 'cousine/ttf/Cousine' },
    { id: 'script', name: 'Great Vibes', woff2: ['great-vibes/great-vibes-normal-latin', 'great-vibes/great-vibes-normal-latin-ext'] },
    { id: 'hand', name: 'Dancing Script', woff2: ['dancing-script/dancing-script-normal-latin', 'dancing-script/dancing-script-normal-latin-ext'] },
    { id: 'elegant', name: 'Instrument Serif', woff2: ['instrument-serif/instrument-serif-normal-latin', 'instrument-serif/instrument-serif-normal-latin-ext'] },
    { id: 'editorial', name: 'Playfair Display', woff2: ['library/playfair-display/playfair-display-var-normal'] },
  ];
  const family = (id) => FAMILIES.find((f) => f.id === id) || FAMILIES[0];
  const styleName = (bold, italic) => (bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : 'Regular');
  const url = (id, bold, italic) => (family(id).woff2 ? DIR + family(id).woff2[0] + '.woff2' : DIR + family(id).dir + '-' + styleName(bold, italic) + '.ttf');
  const screenName = (id, i) => 'PageDraw ' + family(id).id + (i ? ' ' + i : '');
  const names = (id) => (family(id).woff2 || ['']).map((x, i) => `"${screenName(id, i)}"`);
  let packs = [];   // the language fonts in use
  // the title families are Latin only: "1月" with its 1 in a pen script beside a plain 月 is no heading
  const used = (id, text) => (family(id).woff2 && /\p{L}/u.test(text || '') && !/\p{Script=Latin}/u.test(text) ? 'sans' : family(id).id);
  const css = (id, text) => [...names(used(id, text)), `"${screenName('sans')}"`, ...packs.map((p) => `"PageDraw ${p}"`), 'Arial', 'sans-serif'].join(', ');

  const files = new Map(), faces = new Map();
  function load(u) {
    if (!files.has(u)) {
      const p = fetch(u).then((r) => { if (!r.ok) throw new Error('Could not load ' + u); return r.arrayBuffer(); });
      p.catch(() => files.delete(u));
      files.set(u, p);
    }
    return files.get(u);
  }

  let worker = null, jobs = 0;
  const waiting = new Map(), unpacked = new Map();
  function unpack(u) {
    if (!unpacked.has(u)) {
      const p = load(u).then((buf) => new Promise((resolve, reject) => {
        if (!worker) {
          worker = new Worker(new URL('../../fontcreator/js/io/woff2-worker.js', SELF).href, { name: 'decompress' });
          worker.onmessage = (e) => { const job = waiting.get(e.data.id); waiting.delete(e.data.id); if (job) { if (e.data.error) job.reject(new Error(e.data.error)); else job.resolve(e.data.bytes.buffer); } };
          worker.onerror = () => { for (const job of waiting.values()) job.reject(new Error('The font unpacker did not start')); waiting.clear(); worker = null; };
        }
        const id = ++jobs;
        waiting.set(id, { resolve, reject });
        worker.postMessage({ id, bytes: new Uint8Array(buf.slice(0)) });
      }));
      p.catch(() => unpacked.delete(u));
      unpacked.set(u, p);
    }
    return unpacked.get(u);
  }
  function bytes(id, bold, italic) {
    const f = family(id);
    return f.woff2 ? Promise.all(f.woff2.map((x) => unpack(DIR + x + '.woff2'))) : load(url(id, bold, italic)).then((b) => [b]);
  }

  function face(id, bold, italic) {
    const f = family(id), key = f.id + (bold ? 'b' : '') + (italic ? 'i' : '');
    if (!faces.has(key)) {
      const urls = f.woff2 ? f.woff2.map((x) => DIR + x + '.woff2') : [url(id, bold, italic)];
      const p = Promise.all(urls.map((u, i) => load(u)
        .then((buf) => new FontFace(screenName(id, i), buf.slice(0), { weight: f.woff2 ? '100 900' : bold ? '700' : '400', style: italic ? 'italic' : 'normal' }).load())
        .then((x) => { document.fonts.add(x); return x; })));
      p.catch(() => faces.delete(key));
      faces.set(key, p);
    }
    return faces.get(key);
  }
  async function ready(ids) {
    const want = [...new Set([...(ids || []).filter(Boolean), 'sans'])];
    const all = [];
    for (const id of want) {
      if (family(id).woff2) all.push(face(id, false, false));
      else for (const bold of [false, true]) for (const italic of [false, true]) all.push(face(id, bold, italic));
    }
    await Promise.all(all.map((p) => p.catch(() => null)));   // a face that does not load leaves the system font
  }

  /* language fonts */
  const HAN = /^noto-(sc|tc|jp|kr)$/;
  const packFace = (id) => {
    if (!faces.has(id)) {
      const p = Promise.all([false, true].map(async (bold) => {
        const buf = await window.SlopFontJIT.bytes(id, { bold });
        if (!buf) throw new Error('No font file for ' + id);
        // these have no italic, and the PDF does not slant them: nor may the browser
        document.fonts.add(await new FontFace('PageDraw ' + id, buf, { weight: bold ? '700' : '400', style: 'oblique 0deg 20deg' }).load());
      }));
      p.catch(() => faces.delete(id));
      faces.set(id, p);
    }
    return faces.get(id);
  };
  async function language(ids) {
    await Promise.all(ids.map(packFace));
    // one font for Chinese characters at a time, as each country draws them its own way; the others stay, they never clash
    const next = [...new Set([...ids, ...packs.filter((id) => !HAN.test(id))])].sort(), changed = next.join() !== packs.join();
    packs = next;
    return changed;
  }
  const script = (name, file) => (window[name] ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = new URL(file, DIR).href;
    s.onload = () => res();
    s.onerror = () => { s.remove(); rej(new Error('Could not load ' + file)); };
    document.head.append(s);
  }));
  async function adopt(pages, lang) {
    // what Arimo has (Latin, Greek, Cyrillic) and signs need no language font
    const far = [...new Set(pages.flatMap((p) => p.ops.filter((o) => o.t === 'text').map((o) => o.s.replace(/[\u0000-\u052f\u1e00-\u2bff]/g, ''))).join(''))].join('');
    if (!far) return false;
    try {
      await script('SlopFontJIT', 'jit.js');
      await window.SlopFontJIT.deps();
      const S = window.SlopScripts, have = await window.SlopLibraryInstall.installed();
      return await language(S.packsFor(far, null, { han: S.hanFor(far, lang) }).filter((id) => have[id]));
    } catch (e) { console.warn(e); return false; }   // the computer's own fonts, as before
  }

  let ctx = null;
  function measure(text, s) {
    ctx = ctx || document.createElement('canvas').getContext('2d');
    ctx.font = `${s.italic ? 'italic ' : ''}${s.bold ? 700 : 400} 100px ${css(s.font, text)}`;
    return (ctx.measureText(text).width / 100) * s.size;
  }

  window.SlopPageFonts = { FAMILIES: FAMILIES.map((f) => ({ id: f.id, name: f.name, title: !!f.woff2 })), css, used, url, ready, bytes, measure, language, adopt };
})();
