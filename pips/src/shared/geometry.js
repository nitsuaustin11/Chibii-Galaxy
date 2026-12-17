// Shape math for the overlay: the edges of the opening the character peeks through, which way is "into the
// screen" for each edge, and where the character's feet are (and how it is turned) while it peeks or walks.
// Pure math, no page needed, so the editor, the overlay and the tests all share it.
//
// A shape is a list of corners [x, y] in 0..1 overlay coordinates (y goes down). It can be any simple polygon,
// drawn clockwise or anticlockwise: we work out which side is "inside" from the polygon itself.
// Edge i runs from corner i to corner i+1 (the last edge closes the loop back to corner 0).

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Twice the signed area of the shape in pixel space (its sign tells which way the corners go round). */
export function signedArea2(shape, W = 1, H = 1) {
  let a = 0;
  const n = shape.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = shape[i], [x2, y2] = shape[(i + 1) % n];
    a += x1 * W * (y2 * H) - x2 * W * (y1 * H);
  }
  return a;
}

/**
 * Every edge of the shape in pixels: start (ax, ay), end (bx, by), length, the direction along it (tx, ty) and
 * the unit normal pointing INTO the shape (nx, ny).
 */
export function edges(shape, W = 1, H = 1) {
  const n = shape.length;
  // positive area: the inside is on the left of each edge's direction; negative: on the right
  const side = signedArea2(shape, W, H) >= 0 ? 1 : -1;
  const out = [];
  for (let i = 0; i < n; i++) {
    const ax = shape[i][0] * W, ay = shape[i][1] * H;
    const bx = shape[(i + 1) % n][0] * W, by = shape[(i + 1) % n][1] * H;
    const len = Math.hypot(bx - ax, by - ay);
    const tx = len > 1e-9 ? (bx - ax) / len : 1, ty = len > 1e-9 ? (by - ay) / len : 0;
    out.push({ i, ax, ay, bx, by, len, tx, ty, nx: -ty * side, ny: tx * side });
  }
  return out;
}

/** The point at `t` (0..1) along edge `edge`, with the inward normal and the edge direction, in pixels. */
export function pointOnEdge(shape, edge, t, W = 1, H = 1) {
  const list = edges(shape, W, H);
  const e = list[((Math.floor(num(edge)) % list.length) + list.length) % list.length];
  const u = clamp(num(t, 0.5), 0, 1);
  return { x: e.ax + (e.bx - e.ax) * u, y: e.ay + (e.by - e.ay) * u, nx: e.nx, ny: e.ny, tx: e.tx, ty: e.ty, len: e.len };
}

/** The turn (radians, clockwise, as CSS rotate) that makes an upright character's head point along (nx, ny). */
export const rotationFor = (nx, ny) => Math.atan2(nx, -ny);

/** The character's height in pixels: cfg.size times the overlay's shorter side. */
export const sizePx = (cfg, W, H) => num(cfg?.size, 0.16) * Math.min(W, H);

/** Keep a spot far enough from the corners that the character's body fits on the edge. */
function safeT(t, len, size) {
  const m = len > 0 ? Math.min(0.5, (size * 0.42) / len) : 0.5;
  return clamp(num(t, 0.5), m, 1 - m);
}

/**
 * Where the character is for an entry.
 *   inAmt: 0 = just hidden outside the edge, 1 = in as far as entry.depth (a bit more than 1 is fine for a bounce)
 *   u:     0..1 = how far it has walked from t towards t2 (peek entries ignore it)
 * Returns the feet (x, y), the turn (rot), the inward normal, the edge direction, the middle of the head (hx, hy),
 * the size in pixels and the spot on the edge it came through (ex, ey).
 */
export function pose(entry, inAmt, u, cfg, W, H) {
  const shape = cfg.shape;
  const size = sizePx(cfg, W, H);
  const depth = clamp(num(entry?.depth, 0.7), 0, 1);
  const edgeIdx = num(entry?.edge, 0);
  const base = pointOnEdge(shape, edgeIdx, 0, W, H);
  const len = base.len;
  const t1 = safeT(entry?.t, len, size);
  const t2 = entry?.kind === 'walk' ? safeT(entry?.t2, len, size) : t1;
  const along = t1 + (t2 - t1) * clamp(num(u, 0), 0, 1);
  const p = pointOnEdge(shape, edgeIdx, along, W, H);
  // the way it comes in: straight along the inward normal, or turned by entry.angle degrees (+ = clockwise)
  const a = (clamp(num(entry?.angle, 0), -60, 60) * Math.PI) / 180;
  const nx = p.nx * Math.cos(a) - p.ny * Math.sin(a), ny = p.nx * Math.sin(a) + p.ny * Math.cos(a);
  // how much of the character's height is inside the edge; the feet sit that much minus a full height along the way in
  const inside = depth * size * clamp(num(inAmt, 0), 0, 1.15);
  const off = inside - size * 1.02;
  const x = p.x + nx * off, y = p.y + ny * off;
  return {
    x, y, rot: rotationFor(nx, ny), nx, ny, tx: p.tx, ty: p.ty,
    hx: x + nx * size * 0.55, hy: y + ny * size * 0.55, size, ex: p.x, ey: p.y,
  };
}

/**
 * One number 0..1 for a whole visit. Peek: how far in. Walk: the first 30% slides in at t, the rest walks to t2.
 */
export function poseFor(entry, progress, cfg, W, H) {
  const pr = clamp(num(progress, 0), 0, 1);
  if (entry?.kind !== 'walk') return pose(entry, pr, 0, cfg, W, H);
  return pr < 0.3 ? pose(entry, pr / 0.3, 0, cfg, W, H) : pose(entry, 1, (pr - 0.3) / 0.7, cfg, W, H);
}

/** The middle of the shape (average of its corners), in pixels. */
export function centerOf(shape, W = 1, H = 1) {
  let x = 0, y = 0;
  for (const [px, py] of shape) { x += px; y += py; }
  return { x: (x / shape.length) * W, y: (y / shape.length) * H };
}

/** CSS clip-path for the shape on a W x H box. */
export const clipPathFor = (shape, W, H) =>
  `polygon(${shape.map(([x, y]) => `${(x * W).toFixed(1)}px ${(y * H).toFixed(1)}px`).join(', ')})`;

/** An island's box in pixels: centre (cx, cy) and width (w is a fraction of the overlay's width). */
export const islandBox = (island, W, H) => ({ cx: num(island?.x, 0.5) * W, cy: num(island?.y, 0.8) * H, w: num(island?.w, 0.3) * W });
