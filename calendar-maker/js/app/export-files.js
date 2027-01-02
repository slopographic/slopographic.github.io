/* Slop Calendar Maker: the days as an .ics file, and the design as a file to open again: a small .calendar.json, or with
 * photos a .calendar.zip holding design.json and the pictures (photos/01.jpg, … one for each month that has one). Classic
 * script, after export.js.
 *   CalApp.out += { ics() -> Promise<number>, saveDesign() -> Promise, openDesign(file) -> Promise<true> (throws in words) } */
(function (g) {
  'use strict';
  const app = g.CalApp, { guard, safely, script, save, name } = app.out;
  const t = (k, v) => g.SlopI18n.t(k, v);
  const toast = (m, ms) => g.SlopUI.toast(m, ms || 3500);

  /** What the months shown carry: each holiday as an all-day event, each own date once with its repeat. */
  const ics = () => guard(async () => {
    await script('SlopRecur', '../shared/calendar/rrule.js');
    await script('SlopIcs', '../shared/calendar/ics.js');
    await script('CalIcsEvents', 'js/core/ics-events.js');
    const d = app.design, months = g.SlopDates.months(d.year, d.start, d.count), last = months[months.length - 1];
    const from = g.SlopDates.key(d.year, d.start, 1), to = g.SlopDates.key(last.y, last.m, g.SlopDates.daysIn(last.y, last.m));
    const tz = g.SlopTime.deviceZone();
    const items = await g.SlopHolidays.collect({ from, to, countries: d.countries, observances: d.observances, sets: d.sets, extras: d.extras.filter((x) => x !== 'moon'), zone: tz });
    const meta = await g.SlopHolidays.index();
    const countryLang = Object.fromEntries(d.countries.map((c) => [c.cc, (meta.countries[c.cc] || {}).l || '']));
    const events = g.CalIcsEvents.build(items, d, { lang: app.lang(), from, to, countryLang, tz });
    if (!events.length) { toast(t('calendar-maker.date.none_found')); return 0; }
    save(new Blob([g.SlopIcs.build(events, { name: d.title || t('calendar-maker.sec.holidays') })], { type: 'text/calendar' }), name('ics'));
    return events.length;
  });

  /* the design */
  const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/svg+xml': 'svg', 'image/heic': 'heic', 'image/heif': 'heif' };
  const LARGE = 12e6, PIXELS = 16e6;   // 16 million pixels: more than a page prints, and what a canvas on a phone holds
  const extOf = (blob) => TYPES[blob.type] || (/\.(\w{2,4})$/.exec(blob.name || '') || [])[1] || 'jpg';
  /** A photo as it goes into the file: the original, unless that is so large that two dozen of them could not be saved. */
  async function packed({ blob, image }) {
    if (blob.size <= LARGE) return blob;
    const w = image.naturalWidth, h = image.naturalHeight, k = Math.min(1, Math.sqrt(PIXELS / (w * h))), c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff';   // what a see-through picture stands on in the calendar
    x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(image, 0, 0, c.width, c.height);
    const small = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
    c.width = c.height = 0;
    return small && small.size < blob.size ? small : blob;
  }

  const saveDesign = () => safely(async () => {
    const file = { app: 'calendar-maker', v: 1, design: app.design, watermark: app.watermark }, photos = [], files = [];
    for (let slot = 0; slot < app.photos.length; slot++) {   // one at a time: only the one in hand is read into memory
      const p = app.photos[slot];
      if (!p) continue;
      const data = await packed(p), at = `photos/${String(slot + 1).padStart(2, '0')}.${extOf(data)}`;
      files.push({ name: at, data });
      photos.push(Object.assign({ slot, file: at }, p.at ? { at: p.at } : {}));
    }
    const json = new Blob([JSON.stringify(photos.length ? Object.assign(file, { photos }) : file, null, 1)], { type: 'application/json' });
    if (!photos.length) { save(json, name('calendar.json')); return true; }
    await script('SlopZip', '../shared/backup/zip.js');
    save(await g.SlopZip.zip([{ name: 'design.json', data: json }, ...files]), name('calendar.zip'));
    toast(t('calendar-maker.done.design_saved', { n: photos.length }));
    return true;
  });

  /** A zip as its names and how to read each, so that the photos are never in memory all at once; null when it is none. */
  async function unzip(file) {
    const view = async (from, to) => new DataView(await file.slice(from, to).arrayBuffer());
    const start = await view(0, 4);
    if (start.byteLength < 4 || start.getUint32(0, true) !== 0x04034b50) return null;
    const tail = await view(Math.max(0, file.size - 65557), file.size), out = new Map();
    let e = tail.byteLength - 22;
    while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return out;
    const at = tail.getUint32(e + 16, true), list = await view(at, at + tail.getUint32(e + 12, true));
    for (let p = 0; p + 46 <= list.byteLength && list.getUint32(p, true) === 0x02014b50;) {
      const method = list.getUint16(p + 10, true), size = list.getUint32(p + 20, true), n = list.getUint16(p + 28, true), head = list.getUint32(p + 42, true);
      out.set(new TextDecoder().decode(new Uint8Array(list.buffer, p + 46, n)), async () => {
        const h = await view(head, head + 30), from = head + 30 + h.getUint16(26, true) + h.getUint16(28, true), part = file.slice(from, from + size);
        return new Response(method === 8 ? part.stream().pipeThrough(new DecompressionStream('deflate-raw')) : part).arrayBuffer();
      });
      p += 46 + n + list.getUint16(p + 30, true) + list.getUint16(p + 32, true);
    }
    return out;
  }

  const fraction = (n) => typeof n === 'number' && n >= 0 && n <= 1;
  async function openDesign(file) {
    let data = null, zip = null, folder = '';
    try {
      zip = await unzip(file);
      // packed again by hand, the files may be in a folder
      const inside = zip && [...zip.keys()].find((n) => /(^|\/)design\.json$/.test(n) && !n.startsWith('__MACOSX'));
      if (inside) folder = inside.slice(0, -'design.json'.length);
      data = JSON.parse(zip ? new TextDecoder().decode(await zip.get(inside)()) : await file.text());
    } catch (e) { data = null; }
    if (!data || data.app !== 'calendar-maker' || !data.design) throw new Error(t('calendar-maker.done.bad_design'));
    await app.watermarkUI.load();
    return app.together(() => put(data, zip, folder));
  }
  /** The file's design in place of the one on the page: one step of undo, pictures and all. */
  async function put(data, zip, folder) {
    if (data.watermark) {
      const spec = data.watermark.spec ? g.SlopWatermarkSpec.normalize(data.watermark.spec) : null;
      app.setWatermark({ on: !!data.watermark.on && !!spec, spec });
      app.watermarkUI.refresh();
    }
    app.set(data.design);
    const photos = (Array.isArray(data.photos) ? data.photos : []).filter((p) => p && Number.isInteger(p.slot) && typeof p.file === 'string');
    let lost = 0;
    if (zip) app.clearPhotos();   // the pictures here belong to another calendar
    for (const p of photos) {
      const read = zip && zip.get(folder + p.file), ext = p.file.split('.').pop(), type = Object.keys(TYPES).find((k) => TYPES[k] === ext) || '';
      const at = p.at && fraction(p.at.x) && fraction(p.at.y) ? { x: p.at.x, y: p.at.y } : undefined;
      // a copy in the browser's keeping: a slice of the file would be gone as soon as the file is moved
      const ok = read && await read().then((b) => app.setPhoto(p.slot, new File([b], p.file.split('/').pop(), { type }), { at })).catch((e) => { console.warn(e); return false; });
      if (!ok) lost++;
    }
    toast(lost ? t('calendar-maker.done.photos_lost', { n: lost }) : t('calendar-maker.done.design_opened'), lost ? 7000 : 0);
    return true;
  }

  Object.assign(app.out, { ics, saveDesign, openDesign });
})(window);
