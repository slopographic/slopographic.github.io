// Photos of receipts drawn in the page, the same every run, for the browser tests of File convert's "Find the document
// and crop" (tests/convert/receipts.test.html) and Slop Scan's one PDF per page (tests/scan/receipts.test.html): a long,
// thin, bright receipt with lines of print, tilted, on a dark or a light table with some grain; or the table alone.
//   receiptPhoto({ name, w, h, rw, rh, deg, desk, paper, seed, type, paperless }) → Promise<File>
//     w × h the photo, rw × rh the receipt in it (pixels, before the tilt of deg degrees), desk and paper their grey
//   ASPECT(o)   the receipt's own width over its height, what a cropped page should have
//   RECEIPTS    the photos the tests share: a receipt on a dark table, one on a light table, a table with no paper
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export async function receiptPhoto(o = {}) {
  const { name = 'receipt.jpg', w = 900, h = 1200, rw = 260, rh = 960, deg = 7, desk = 60, paper = 246, seed = 3, type = 'image/jpeg', paperless = false } = o;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d'), r = rnd(seed);
  x.fillStyle = `rgb(${Math.min(255, desk * 1.08)},${desk * 0.97},${desk * 0.85})`;
  x.fillRect(0, 0, w, h);
  if (!paperless) {
    x.save();
    x.translate(w / 2 + (r() - 0.5) * 40, h / 2 + (r() - 0.5) * 40);
    x.rotate((deg * Math.PI) / 180);
    x.fillStyle = `rgb(${paper},${paper},${paper - 4})`;
    x.fillRect(-rw / 2, -rh / 2, rw, rh);
    x.fillStyle = '#2f2f2f';
    x.fillRect(-rw * 0.25, -rh / 2 + rh * 0.05, rw * 0.5, rh * 0.025);   // the shop's name
    for (let y = -rh / 2 + rh * 0.12; y < rh / 2 - rh * 0.08; y += rh * 0.032) {
      let px = -rw / 2 + rw * 0.08;
      const end = rw / 2 - rw * 0.08;
      while (px < end - 4) { const ww = rw * (0.06 + r() * 0.2); x.fillRect(px, y, Math.min(ww, end - px), rh * 0.011); px += ww + rw * 0.05; }
    }
    x.restore();
  }
  const img = x.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0);
  const blob = await new Promise((res) => c.toBlob(res, type, 0.92));
  c.width = c.height = 0;
  return new File([blob], name, { type });
}
export const ASPECT = (o = {}) => (o.rw || 260) / (o.rh || 960);
export const RECEIPTS = [
  { name: 'cafe.jpg', deg: 7 },
  { name: 'hardware.png', type: 'image/png', desk: 200, paper: 250, rw: 300, rh: 900, deg: -5, seed: 11 },
  { name: 'table.jpg', paperless: true, seed: 5 },
];
