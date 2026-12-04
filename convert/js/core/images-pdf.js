/* Images to PDF, the catalog's entry (catalog.js spreads it in): one PDF of the pictures, or one per picture (each.js), on
 * A4, Letter or pages fitted to each picture, with a margin.
 * Photos of receipts and papers: "Find the document and crop" (CROP) finds the document in each photo and makes it flat,
 * and the Look (LOOK: original, clean greyscale, black and white) cleans it, both by Slop Scan's own code (doc-crop.js,
 * loaded the first time either is used). A photo with no document found is kept whole, and the status line names it
 * (the run's info). With the crop on, Fit gives each page the document's own shape at A4's width (A4's height across a
 * wide one), as Slop Scan's Auto does, so a long thin receipt fills its page rather than a strip of an A4 sheet.
 * Ticking the crop sets Fit (the option's `sets`, ui/options.js); A4 and Letter can still be chosen. */
import { imageForPdf } from './image.js';
import { imagesToPdf, PAGE_SIZES } from './pdf-images.js';
import { docForPdf } from './doc-crop.js';
import { OUTPUT } from './each.js';
import { stemOf } from '../io/files.js';
import { tr } from './i18n.js';

const ch = (v, label) => Object.defineProperty([v], 1, { get: label, enumerable: true });
export const IMAGE = ['png', 'jpg', 'webp', 'bmp', 'gif', 'svg', 'avif', 'ico'];
export const LOOKS = ['original', 'gray', 'bw'];

export const CROP = { key: 'crop', type: 'checkbox', get label() { return tr('convert.opt.crop'); }, get hint() { return tr('convert.opt.crop_hint'); }, value: false, sets: { page: 'fit' } };
export const LOOK = { key: 'look', type: 'select', get label() { return tr('convert.opt.look'); }, value: 'original',
  options: LOOKS.map((v) => ch(v, () => tr('convert.opt.look_' + v))) };
const PAGE = { key: 'page', type: 'select', get label() { return tr('convert.opt.page_size'); }, value: 'a4', options: [['a4', 'A4'], ch('letter', () => tr('convert.opt.page_letter')), ch('fit', () => tr('convert.opt.page_fit'))] };
const MARGIN = { key: 'margin', type: 'select', get label() { return tr('convert.opt.margin'); }, value: 36, options: [ch(0, () => tr('convert.opt.margin_none')), ch(18, () => tr('convert.opt.margin_small')), ch(36, () => tr('convert.opt.margin_normal'))] };

const on = (v) => v === true || v === 'true' || v === 'on';
/** A cropped document's width on a Fit page, in points: A4's width less the margins (A4's height for a wide one). */
export const fitWidth = (w, h, margin) => (w > h ? PAGE_SIZES.a4[1] : PAGE_SIZES.a4[0]) - 2 * Math.max(0, margin);

export async function imagesPdf(files, o = {}) {
  const crop = on(o.crop), look = LOOKS.includes(o.look) ? o.look : 'original', margin = Number(o.margin) || 0;
  const items = [], kept = [];
  for (const f of files) {
    if (!crop && look === 'original') { items.push(await imageForPdf(f.file, f.kind)); continue; }
    const r = await docForPdf(f.file, f.kind, { crop, look, name: f.name });
    if (crop && !r.found) kept.push(f.name);
    items.push(crop && o.page === 'fit' ? { ...r, ptW: fitWidth(r.width, r.height, margin) } : r);
  }
  const bytes = await imagesToPdf(items, { page: o.page, margin });
  const out = [{ name: files.length === 1 ? `${stemOf(files[0].name)}.pdf` : 'images.pdf', blob: new Blob([bytes], { type: 'application/pdf' }) }];
  if (kept.length) out.info = tr('convert.crop.kept', { n: kept.length, names: kept.join(', ') });
  return out;
}

export const IMAGES_TO_PDF = { id: 'images-to-pdf', get label() { return tr('convert.conv.images_to_pdf'); }, group: 'PDF', from: IMAGE, ext: 'pdf', mode: 'combine',   // i18n-ignore: group is an id (groupLabel)
  options: [OUTPUT, CROP, LOOK, PAGE, MARGIN], run: imagesPdf };
