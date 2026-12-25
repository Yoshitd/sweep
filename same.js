// Is a copied picture this screenshot? A wrong yes throws away somebody's file, so one pixel that differs is a no.
const OFF = 16;      // of 255 per colour: a copy that passed through another app can come back a shade off
const ROWS = 256;    // looked at in strips, because a full screen is 60 MB of pixels

/** @param {ImageBitmap} a @param {ImageBitmap} b */
export function samePicture(a, b) {
  if (a.width !== b.width || a.height !== b.height) return false;
  const { width, height } = a;
  const pixels = (img, y, h) => {
    const g = new OffscreenCanvas(width, h).getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, width, h); // the shadow around a window is see-through
    g.drawImage(img, 0, -y);
    return g.getImageData(0, 0, width, h).data;
  };
  for (let y = 0; y < height; y += ROWS) {
    const h = Math.min(ROWS, height - y), p = pixels(a, y, h), q = pixels(b, y, h);
    for (let i = 0; i < p.length; i++) if (Math.abs(p[i] - q[i]) > OFF) return false;
  }
  return true;
}
