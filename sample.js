// Made-up data for the preview outside the installed app.
const ago = (min) => new Date(Date.now() - min * 60_000);
const two = (n) => String(n).padStart(2, '0');
const entry = (min, back = false) => {
  const t = ago(min), day = `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`;
  return { from: `/Users/you/Desktop/Screenshot ${day} at ${two(t.getHours())}.${two(t.getMinutes())}.${two(t.getSeconds())}.png`, dir: `${t.getTime()}-1`, at: ago(min - 1).toISOString(), back };
};
export const sampleData = () => ({ v: 1, started: true, on: true, notify: true, hidden: false, spared: [], swept: [entry(4), entry(19), entry(33, true), entry(130)] });

/** A made-up little window, so no real screenshot is shown. */
export function samplePicture(i) {
  const c = new OffscreenCanvas(288, 184), g = c.getContext('2d'), css = getComputedStyle(document.body), ink = (n) => css.getPropertyValue(n);
  g.fillStyle = ink('--scrap'); g.fillRect(0, 0, 288, 184);
  g.fillStyle = ink('--accent'); g.fillRect(0, 0, 288, 28);
  g.fillStyle = ink('--on-scrap');
  for (let y = 0; y < 5; y++) g.fillRect(24, 52 + y * 24, 90 + ((i + 2) * (y + 3) * 37) % 140, 8);
  return c;
}
