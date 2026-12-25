/* Slop Compress: "Try it with sample pictures", made in the page (nothing is fetched): two photos as JPEG from the
 * shared sample scenes (shared/samples), the same kind of photo saved as PNG (a big file: lossy PNG shows what it
 * saves), and a chart on a see-through background, the kind of PNG a screenshot or a logo is. Classic script; sets
 * SlopCompress.sample(): Promise<File[]> */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const rename = (f, name) => new File([f], name, { type: f.type, lastModified: Date.now() });

  /** A bar chart card with soft shadows on a see-through background. */
  function chart() {
    const w = 1200, h = 760, c = S.decode.canvas(w, h), x = c.getContext('2d');
    x.shadowColor = 'rgba(20, 30, 60, 0.25)'; x.shadowBlur = 30; x.shadowOffsetY = 10;
    x.fillStyle = '#ffffff';
    x.beginPath(); x.roundRect ? x.roundRect(40, 40, w - 80, h - 80, 28) : x.rect(40, 40, w - 80, h - 80); x.fill();
    x.shadowColor = 'transparent';
    x.fillStyle = '#1f2937'; x.font = 'bold 44px system-ui, sans-serif'; x.fillText('Sales by month', 100, 130);   // i18n-ignore: sample content
    x.fillStyle = '#6b7280'; x.font = '26px system-ui, sans-serif'; x.fillText('Units sold, 2026', 100, 175);   // i18n-ignore: sample content
    const bars = [42, 55, 48, 70, 66, 82, 91, 77, 88, 96, 84, 102], bw = 62, base = h - 120;
    bars.forEach((v, i) => {
      const bx = 110 + i * 82, bh = v * 4, gr = x.createLinearGradient(0, base - bh, 0, base);
      gr.addColorStop(0, '#6366f1'); gr.addColorStop(1, '#22d3ee');
      x.fillStyle = gr; x.fillRect(bx, base - bh, bw, bh);
    });
    x.strokeStyle = '#e5e7eb'; x.lineWidth = 2;
    for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(100, base - i * 100); x.lineTo(w - 100, base - i * 100); x.stroke(); }
    return new Promise((res) => c.toBlob((b) => res(new File([b], 'Sample chart.png', { type: 'image/png' })), 'image/png'));   // i18n-ignore: a file name
  }
  S.sample = async function () {
    const photos = await g.SlopSamples.photos(2, { width: 1800, height: 1200 });
    const [png] = await g.SlopSamples.photos(1, { width: 1500, height: 1000, type: 'image/png' });
    return [...photos, rename(png, 'Sample photo.png'), await chart()];   // i18n-ignore: a file name
  };
})(window);
