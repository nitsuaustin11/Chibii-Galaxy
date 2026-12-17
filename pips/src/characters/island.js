// A cute floating island drawn as a small SVG picture: a grassy top with a few flowers and a warm dirt-and-rock
// underside that tapers to a point. All solid colours with a crisp brown outline (no fades), so it keys cleanly.
// Only numbers we make ourselves go into the picture, never anything typed by a user.

const INK = '#5a3a22';
const VB_W = 200, VB_H = 132; // the drawing's own size
const STAND = 24; // where feet stand on the grass, in drawing units from the top

// one little flower: five round petals and a middle
function flower(x, y, petal, r = 3.4) {
  let out = '';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    out += `<circle cx="${(x + Math.cos(a) * r).toFixed(2)}" cy="${(y + Math.sin(a) * r).toFixed(2)}" r="${r * 0.72}" fill="${petal}" stroke="${INK}" stroke-width="1.1"/>`;
  }
  return out + `<circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="#ffd85a" stroke="${INK}" stroke-width="1.1"/>`;
}

/**
 * The island picture for a width in pixels.
 * Returns { svg: '<svg ...>', height: px, standY: px from the top where the buddy's feet go (middle of the grass) }.
 */
export function islandSvg(widthPx) {
  const n = Number(widthPx);
  const w = Number.isFinite(n) ? Math.min(4000, Math.max(20, n)) : 300;
  const k = w / VB_W;
  const h = VB_H * k;

  const dirt = 'M8,36 C14,62 40,74 62,92 C76,104 88,124 100,128 C112,124 124,104 138,92 C160,74 186,62 192,36 Z';
  const rocks = 'M30,58 C50,64 70,62 88,70 C80,78 60,76 44,70 Z M112,72 C130,66 150,64 170,58 C160,70 140,76 120,80 Z M84,98 C94,102 106,102 116,98 C112,108 106,114 100,116 C94,114 88,108 84,98 Z';
  const stones = [[56, 80, 4.2], [140, 84, 3.6], [100, 90, 3], [36, 54, 2.6], [164, 52, 3]];
  const grass = 'M4,34 C4,16 44,10 100,10 C156,10 196,16 196,34 C196,44 186,48 176,44 C168,52 154,50 146,45 C136,53 120,52 112,46 C104,54 90,54 84,46 C74,53 58,52 52,45 C42,52 28,50 22,44 C14,49 4,46 4,34 Z';
  const top = 'M18,26 C24,18 56,15 100,15 C144,15 176,18 182,26 C176,32 144,34 100,34 C56,34 24,32 18,26 Z';

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="0 0 ${VB_W} ${VB_H}" aria-hidden="true" focusable="false">` +
    `<path d="${dirt}" fill="#c98d5a" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` +
    `<path d="${rocks}" fill="#a8703f"/>` +
    stones.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e4b98a" stroke="${INK}" stroke-width="1.4"/>`).join('') +
    `<path d="${grass}" fill="#8fcf6b" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` +
    `<path d="${top}" fill="#b4e38c"/>` +
    flower(30, 30, '#ffffff') + flower(48, 21, '#ff9fc0', 3) + flower(158, 22, '#ffffff', 3) + flower(172, 31, '#ff9fc0') +
    `</svg>`;
  return { svg, height: h, standY: STAND * k };
}
