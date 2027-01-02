/* Photos from Images to PDF to Slop Scan, to set a document's corners by hand: where "Find the document and crop" found
 * none (the card says so after Convert) or whenever the person wants (a button at the end of the options of a file on
 * Images to PDF, or of the selected files). The original photos go to Slop Drive together and Slop Scan opens on all of
 * them (SlopOuttake.sendAll), each a page with its corners found where they can be, ready to drag.
 *   scanButton(items, target) → div | null            "Adjust the crop in Slop Scan" when the target ends in Images to PDF
 *   missNote(tool, it, target) → p | null             a card's line after Convert: no document was found, the photo is whole
 *   toScan(items)                                     the hand-over; Slop Drive and the outtake load first where missing */
import { h } from './dom.js';
import { tr } from '../core/i18n.js';
import { cropped } from '../core/doc-crop.js';
import { isRoute, stepsOf } from '../core/chain.js';
import { conversionById } from '../core/catalog.js';

const ROOT = new URL('../../../', import.meta.url);
const one = (rel) => new Promise((res, rej) => {
  const src = new URL(rel, ROOT).href;
  if ([...document.scripts].some((s) => s.src === src)) { res(); return; }
  document.head.append(Object.assign(document.createElement('script'), { src, async: false, onload: res, onerror: () => rej(new Error('Could not load ' + rel)) }));
});
const app = () => (window.slopAppName ? window.slopAppName('scan') : 'Slop Scan');   // i18n-ignore: the app's name (the registry's, when loaded)
const toast = (m) => { if (window.SlopUI && window.SlopUI.toast) window.SlopUI.toast(m); };

/** The conversion a target ends in: Images to PDF itself, or a route's last step (HEIC → JPG → PDF). */
const lastConv = (target) => (!target ? null : isRoute(target) ? stepsOf(target).pop().conv : conversionById(target));
const onPdf = (target) => { const c = lastConv(target); return c && c.id === 'images-to-pdf' ? c : null; };

export async function toScan(items) {
  if (!window.SLOP_APPS) await one('shared/apps.js');
  if (!window.SlopHub) await one('shared/hub.js');
  if (!window.SlopOuttake) await one('shared/intake/outtake.js');
  return window.SlopOuttake.sendAll('scan', items.map((i) => i.file), { from: 'convert' });
}
function button(items) {
  const b = h('button', { type: 'button', class: 'cv-btn cv-small cv-to-scan' }, tr('convert.crop.to_scan', { app: app() }));
  b.addEventListener('click', () => {
    b.disabled = true;
    toScan(items).catch((e) => toast(tr('convert.crop.scan_failed', { msg: (e && e.message) || String(e) }))).finally(() => { b.disabled = false; });
  });
  return b;
}

export const scanButton = (items, target) => (items.length && onPdf(target) ? h('div', { class: 'cv-opt cv-scan-fix' }, button(items)) : null);

export function missNote(tool, it, target) {
  const c = onPdf(target);
  if (!c || !tool.valuesOf(it, c).crop || cropped(it.name) !== false) return null;
  return h('p', { class: 'cv-file-msg cv-crop-miss' }, h('span', null, tr('convert.crop.miss_row')), ' ', button([it]));
}
