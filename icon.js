// The app icon and the menu bar icon: a screenshot's corner marks, and the stroke that sweeps it away.
const BG = '#0b1026', INK = '#04060f', PINK = '#ff5fa2', CREAM = '#eadfc8', EDGE = '#fffaf0', BLUE = '#2440ff';

/** Four corner marks around a box. */
function corners(g, x, y, w, h, n) {
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) {
    g.beginPath(); g.moveTo(cx + dx * n, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + dy * n); g.stroke();
  }
}

export function drawIcon(g, size) {
  g.scale(size / 256, size / 256);
  g.fillStyle = BG; g.beginPath(); g.roundRect(20, 20, 216, 216, 48); g.fill();
  g.save(); g.translate(120, 108); g.rotate(-0.13);
  g.fillStyle = INK; g.fillRect(-54, -42, 118, 96);
  g.fillStyle = EDGE; g.fillRect(-62, -50, 118, 96);
  g.fillStyle = BLUE; g.fillRect(-54, -42, 102, 80);
  g.fillStyle = CREAM; g.beginPath(); g.moveTo(-54, 38); g.lineTo(-20, -10); g.lineTo(2, 16); g.lineTo(18, 0); g.lineTo(48, 38); g.closePath(); g.fill();
  g.restore();
  // the sweep, with a hard shadow under it
  for (const [c, d] of [[INK, 6], [PINK, 0]]) {
    g.fillStyle = c; g.beginPath(); g.moveTo(44 + d, 186 + d);
    g.bezierCurveTo(96 + d, 214 + d, 168 + d, 196 + d, 212 + d, 128 + d); g.bezierCurveTo(186 + d, 160 + d, 120 + d, 176 + d, 44 + d, 162 + d);
    g.closePath(); g.fill();
  }
}

/** Black on transparent, as the menu bar wants it. */
export function trayIcon(on) {
  const c = Object.assign(document.createElement('canvas'), { width: 36, height: 36 }), g = c.getContext('2d');
  g.lineWidth = 3; g.lineJoin = g.lineCap = 'round';
  corners(g, 5, 6, 26, 22, 6);
  g.beginPath();
  if (on) { g.moveTo(10, 21); g.quadraticCurveTo(20, 23, 26, 12); } else { g.moveTo(6, 32); g.lineTo(30, 3); }
  g.stroke();
  return c.toDataURL('image/png');
}
