// Checks the shape math: edges, inward directions, and that the character stays on its edge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edges, pointOnEdge, pose, poseFor, rotationFor, clipPathFor } from '../src/shared/geometry.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const W = 1080, H = 1920;
const RECT = [[0, 0], [1, 0], [1, 1], [0, 1]];
const cfgFor = (shape, size = 0.16) => ({ shape, size });

test('rectangle edges and inward normals', () => {
  const e = edges(RECT, W, H);
  assert.equal(e.length, 4);
  // top edge points down into the screen, right edge left, bottom up, left right
  near(e[0].nx, 0); near(e[0].ny, 1);
  near(e[1].nx, -1); near(e[1].ny, 0);
  near(e[2].nx, 0); near(e[2].ny, -1);
  near(e[3].nx, 1); near(e[3].ny, 0);
  near(e[0].len, W); near(e[1].len, H);
  const p = pointOnEdge(RECT, 1, 0.25, W, H);
  near(p.x, W); near(p.y, H * 0.25);
});

test('anticlockwise input gives the same inward normals', () => {
  const ccw = [...RECT].reverse(); // [0,1],[1,1],[1,0],[0,0]
  const e = edges(ccw, W, H);
  // edge 0 now runs along the bottom, edge 1 up the right side, edge 2 along the top, edge 3 down the left
  near(e[0].ny, -1); near(e[1].nx, -1); near(e[2].ny, 1); near(e[3].nx, 1);
});

test('triangle normals point inside', () => {
  const tri = [[0.1, 0.9], [0.5, 0.1], [0.9, 0.9]];
  for (const shape of [tri, [...tri].reverse()]) {
    const list = edges(shape, W, H);
    const cx = (0.1 + 0.5 + 0.9) / 3 * W, cy = (0.9 + 0.1 + 0.9) / 3 * H;
    for (const e of list) {
      const mx = (e.ax + e.bx) / 2, my = (e.ay + e.by) / 2;
      assert.ok((cx - mx) * e.nx + (cy - my) * e.ny > 0, `edge ${e.i} normal points out`);
      near(Math.hypot(e.nx, e.ny), 1);
    }
  }
});

test('rotation makes the head point along the normal', () => {
  near(rotationFor(0, -1), 0); // from the bottom: upright
  near(rotationFor(1, 0), Math.PI / 2); // from the left: turned right
  near(Math.abs(rotationFor(0, 1)), Math.PI); // from the top: upside down
});

test('peek slides from hidden to depth along the normal', () => {
  const cfg = cfgFor(RECT);
  const entry = { edge: 3, t: 0.5, kind: 'peek', t2: 0.5, depth: 0.7 };
  const size = 0.16 * W;
  const hidden = poseFor(entry, 0, cfg, W, H);
  assert.ok(hidden.x + size <= 0 + 1e-6, 'whole body is outside the left edge'); // head at x <= 0
  const full = poseFor(entry, 1, cfg, W, H);
  near(full.x + size, 0.7 * size, 0.03 * size); // 70% of the height is inside
  near(full.y, H * 0.5);
  near(full.rot, Math.PI / 2);
});

test('walk stays on its edge and ends at t2', () => {
  const shapes = [RECT, [[0.1, 0.9], [0.5, 0.1], [0.9, 0.9]], [[0, 1], [1, 1], [1, 0], [0, 0]]];
  for (const shape of shapes) {
    const cfg = cfgFor(shape, 0.2);
    for (let edge = 0; edge < shape.length; edge++) {
      const entry = { edge, t: 0, kind: 'walk', t2: 1, depth: 1 };
      const e = edges(shape, W, H)[edge];
      for (let k = 0; k <= 10; k++) {
        const p = poseFor(entry, k / 10, cfg, W, H);
        // the spot it came through lies on the edge segment, with room for the body
        const s = (p.ex - e.ax) * e.tx + (p.ey - e.ay) * e.ty;
        assert.ok(s >= 0.42 * p.size - 1e-6 || e.len < p.size, `before the start on edge ${edge}`);
        assert.ok(s <= e.len - 0.42 * p.size + 1e-6 || e.len < p.size, `past the end on edge ${edge}`);
        // and the feet are never further in than the edge itself (depth 1 = standing on it)
        const d = (p.x - p.ex) * e.nx + (p.y - p.ey) * e.ny;
        assert.ok(d <= 1e-6, 'feet went past the edge');
      }
    }
  }
});

test('clip path lists the corners in pixels', () => {
  assert.equal(clipPathFor(RECT, 100, 200), 'polygon(0.0px 0.0px, 100.0px 0.0px, 100.0px 200.0px, 0.0px 200.0px)');
});

test('an angled entry comes in turned, still through the same spot on the edge', () => {
  const cfg = cfgFor(RECT);
  const straight = poseFor({ edge: 3, t: 0.5, kind: 'peek', t2: 0.5, depth: 1 }, 1, cfg, W, H);
  const tilted = poseFor({ edge: 3, t: 0.5, kind: 'peek', t2: 0.5, depth: 1, angle: 45 }, 1, cfg, W, H);
  near(tilted.rot - straight.rot, Math.PI / 4);
  near(tilted.ex, straight.ex);
  near(tilted.ey, straight.ey);
  near(Math.hypot(tilted.nx, tilted.ny), 1);
  // way past the limit is held at 60 degrees
  const wild = poseFor({ edge: 3, t: 0.5, kind: 'peek', t2: 0.5, depth: 1, angle: 400 }, 1, cfg, W, H);
  near(wild.rot - straight.rot, Math.PI / 3);
});
