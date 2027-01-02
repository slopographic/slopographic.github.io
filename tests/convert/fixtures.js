/* Shared test helper: a small PNG with a coloured block, made on a canvas. */
export async function pngOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#3b82f6';
  x.fillRect(0, 0, w, h);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

/** The bytes of a 1 × 1 GIF89a of n frames (red, then blue, …), 10 ms each, looping: an animation for the GIF tests. */
export function gifBytes(n) {
  const out = [...'GIF89a'].map((c) => c.charCodeAt(0));
  out.push(1, 0, 1, 0, 0x80, 0, 0, 255, 0, 0, 0, 0, 255);   // 1 × 1, a two-colour table: red, blue
  out.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);   // loop for ever
  for (let i = 0; i < n; i++) {
    out.push(0x21, 0xf9, 4, 0, 1, 0, 0, 0);   // 10 ms
    out.push(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, i % 2 ? 0x4c : 0x44, 0x01, 0);   // the pixel: colour 0 or 1
  }
  out.push(0x3b);
  return new Uint8Array(out);
}
