// The room: a little 3D diorama drawn with flat 2D shapes. Everything lives in world units (about metres):
// x runs left to right, y is up, z runs away from you (0 = the front of the room, 5 = the back wall).
// The camera is a plain pinhole a little above and in front of the room, so things far away get smaller and
// higher on screen. That, plus drawing far things first, is what makes the flat drawings feel 3D.

export const ROOM = { x0: -1.9, x1: 1.9, z0: 0.25, z1: 4.1, wallH: 2.1 };
const CAM_H = 1.9, CAM_D = 3.4; // camera height, and how far in front of z = 0 it stands
export const CAMERA_POS = { x: 0, y: CAM_H, z: -CAM_D };

export const INK = '#2a2530';
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** Fit the camera to a canvas of W x H css pixels. */
export function makeCamera(W, H) {
  // fit the whole floor front and the top of the back wall on screen
  const span = CAM_H / (ROOM.z0 + CAM_D) - (CAM_H - ROOM.wallH) / (ROOM.z1 + CAM_D);
  const fitH = (H * 0.93) / span;
  const fitW = ((W / 2) * 1.02 * (ROOM.z0 + CAM_D)) / ROOM.x1;
  const F = Math.min(fitH, fitW);
  const top = (CAM_H - ROOM.wallH) / (ROOM.z1 + CAM_D) * F; // where the wall top sits, from the horizon
  const used = span * F;
  const cy = (H - used) / 2 - top;
  const cx = W / 2;
  return {
    W, H, F, cx, cy,
    /** World point to screen: { x, y, s } where s is pixels per world unit at that depth. */
    p(x, y, z) {
      const dz = Math.max(0.3, z + CAM_D);
      const s = F / dz;
      return { x: cx + x * s, y: cy + (CAM_H - y) * s, s };
    },
    /** Screen point to the floor (y = h): { x, z }, or null above the horizon. */
    floor(sx, sy, h = 0) {
      const dy = sy - cy;
      if (dy <= 1) return null;
      const dz = (F * (CAM_H - h)) / dy;
      return { x: ((sx - cx) * dz) / F, z: dz - CAM_D };
    },
  };
}

// ---------------------------------------------------------------- things in the room
export function makeWorld() {
  return {
    box: { x: 1.15, z: 2.55, w: 0.72, d: 0.62, h: 0.42 },
    bowl: { x: -1.3, z: 3.2, r: 0.2, h: 0.09, food: 1 },
    cushion: { x: -1.05, z: 1.15, rx: 0.45, rz: 0.34, h: 0.12 },
    ball: { x: 0.55, y: 0.13, z: 1.7, vx: 0, vy: 0, vz: 0, r: 0.13, spin: 0, held: null },
    treats: [], // { x, y, z, vy, id }
    hearts: [], // little floating effects: { x, y, z, t, kind }
  };
}

/** The ground height under (x, z): the top of the box where it stands, else the floor. */
export function heightAt(world, x, z) {
  const b = world.box;
  if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2) return b.h;
  return 0;
}

export function onBox(world, x, z, pad = 0) {
  const b = world.box;
  return Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;
}

/** Keep a point inside the room. */
export function clampToRoom(x, z, pad = 0.2) {
  return { x: clamp(x, ROOM.x0 + pad, ROOM.x1 - pad), z: clamp(z, ROOM.z0 + pad, ROOM.z1 - pad) };
}

let treatId = 0;
export function dropTreat(world, x, z) {
  const c = clampToRoom(x, z, 0.35);
  world.treats.push({ x: c.x, y: 1.4, z: c.z, vy: 0, id: ++treatId, rot: Math.random() * 6 });
  if (world.treats.length > 6) world.treats.shift();
}

// ---------------------------------------------------------------- physics
export function stepWorld(world, dt) {
  const ball = world.ball, b = world.box;
  if (!ball.held) {
    ball.vy -= 9.8 * dt;
    const px = ball.x, pz = ball.z, py = ball.y;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    // the box: land on its top, or bounce off its sides
    if (Math.abs(ball.x - b.x) < b.w / 2 + ball.r * 0.6 && Math.abs(ball.z - b.z) < b.d / 2 + ball.r * 0.6 && ball.y < b.h + ball.r) {
      if (py >= b.h + ball.r - 0.02) {
        ball.y = b.h + ball.r;
        if (ball.vy < 0) ball.vy = -ball.vy * 0.55;
      } else {
        const ox = Math.abs(px - b.x) - b.w / 2, oz = Math.abs(pz - b.z) - b.d / 2;
        if (ox > oz) { ball.x = px; ball.vx *= -0.6; } else { ball.z = pz; ball.vz *= -0.6; }
      }
    }
    const g = heightAt(world, ball.x, ball.z) + ball.r;
    if (ball.y < g) {
      ball.y = g;
      if (ball.vy < -0.6) ball.vy = -ball.vy * 0.55; else ball.vy = 0;
    }
    const grounded = ball.y <= g + 0.002;
    const fr = grounded ? Math.pow(0.45, dt) : Math.pow(0.97, dt); // rolling friction
    ball.vx *= fr;
    ball.vz *= fr;
    // walls
    if (ball.x < ROOM.x0 + ball.r) { ball.x = ROOM.x0 + ball.r; ball.vx = Math.abs(ball.vx) * 0.6; }
    if (ball.x > ROOM.x1 - ball.r) { ball.x = ROOM.x1 - ball.r; ball.vx = -Math.abs(ball.vx) * 0.6; }
    if (ball.z < ROOM.z0 + ball.r) { ball.z = ROOM.z0 + ball.r; ball.vz = Math.abs(ball.vz) * 0.6; }
    if (ball.z > ROOM.z1 - ball.r) { ball.z = ROOM.z1 - ball.r; ball.vz = -Math.abs(ball.vz) * 0.6; }
    ball.spin += (Math.hypot(ball.vx, ball.vz) * dt) / ball.r * Math.sign(ball.vx || 1);
  }
  for (const t of world.treats) {
    if (t.y <= 0.02 && t.vy === 0) continue;
    t.vy -= 9.8 * dt;
    t.y += t.vy * dt;
    const g = heightAt(world, t.x, t.z) + 0.02;
    if (t.y < g) { t.y = g; t.vy = t.vy < -1 ? -t.vy * 0.3 : 0; }
  }
  for (const h of world.hearts) { h.t += dt; h.y += dt * 0.35; }
  world.hearts = world.hearts.filter((h) => h.t < 1.4);
  world.bowl.food = Math.min(1, world.bowl.food); // refilled by the button
}

// ---------------------------------------------------------------- drawing
function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

/** Ellipse lying flat on the floor at height y, by sampling it in 3D (so it foreshortens properly). */
export function floorEllipse(ctx, cam, x, y, z, rx, rz, n = 36) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(cam.p(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz));
  }
  poly(ctx, pts);
}

export function shadow(ctx, cam, x, z, r, alpha = 0.22, y = 0) {
  ctx.fillStyle = `rgba(60, 40, 30, ${alpha})`;
  floorEllipse(ctx, cam, x, y + 0.002, z, r, r * 0.8, 24);
  ctx.fill();
}

/** The walls, floor and rug: everything behind all the things. */
export function drawRoom(ctx, cam, t) {
  const P = (x, y, z) => cam.p(x, y, z);
  const { x0, x1, z0, z1, wallH } = ROOM;
  ctx.fillStyle = '#efe2d2';
  ctx.fillRect(0, 0, cam.W, cam.H);
  // back wall
  ctx.fillStyle = '#f6e9d8';
  poly(ctx, [P(x0, 0, z1), P(x1, 0, z1), P(x1, wallH, z1), P(x0, wallH, z1)]);
  ctx.fill();
  // side walls
  ctx.fillStyle = '#ecdcc7';
  poly(ctx, [P(x0, 0, z1), P(x0, wallH, z1), P(x0, wallH, -1.5), P(x0, 0, -1.5)]);
  ctx.fill();
  poly(ctx, [P(x1, 0, z1), P(x1, wallH, z1), P(x1, wallH, -1.5), P(x1, 0, -1.5)]);
  ctx.fill();
  // window with a slow sky
  const w0 = P(-0.55, 1.7, z1), w1 = P(0.55, 0.85, z1);
  const sky = ctx.createLinearGradient(0, w0.y, 0, w1.y);
  sky.addColorStop(0, '#9fd0f0');
  sky.addColorStop(1, '#dff1fb');
  ctx.fillStyle = sky;
  ctx.fillRect(w0.x, w0.y, w1.x - w0.x, w1.y - w0.y);
  ctx.save();
  ctx.beginPath();
  ctx.rect(w0.x, w0.y, w1.x - w0.x, w1.y - w0.y);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  const cx = w0.x + ((t * 6) % (w1.x - w0.x + 60)) - 30;
  ctx.beginPath();
  ctx.ellipse(cx, w0.y + (w1.y - w0.y) * 0.35, 18, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 12, w0.y + (w1.y - w0.y) * 0.3, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#fbf7f0';
  ctx.lineWidth = Math.max(3, 0.05 * w0.s);
  ctx.strokeRect(w0.x, w0.y, w1.x - w0.x, w1.y - w0.y);
  ctx.beginPath();
  ctx.moveTo((w0.x + w1.x) / 2, w0.y);
  ctx.lineTo((w0.x + w1.x) / 2, w1.y);
  ctx.moveTo(w0.x, (w0.y + w1.y) / 2);
  ctx.lineTo(w1.x, (w0.y + w1.y) / 2);
  ctx.stroke();
  // skirting board
  ctx.fillStyle = '#e2cdb3';
  poly(ctx, [P(x0, 0, z1), P(x1, 0, z1), P(x1, 0.12, z1), P(x0, 0.12, z1)]);
  ctx.fill();
  // floor boards
  ctx.fillStyle = '#d8b38a';
  poly(ctx, [P(x0, 0, z0 - 1.2), P(x1, 0, z0 - 1.2), P(x1, 0, z1), P(x0, 0, z1)]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150, 105, 70, .28)';
  ctx.lineWidth = 1;
  for (let x = x0; x <= x1 + 1e-6; x += 0.4) {
    const a = P(x, 0, z0 - 1.2), b = P(x, 0, z1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let i = 0, z = z1 - 0.9; z > z0 - 1.2; z -= 0.9, i++) {
    for (let x = x0 + (i % 2) * 0.4; x < x1; x += 0.8) {
      const a = P(x, 0, z), b = P(x + 0.4, 0, z);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // rug
  ctx.fillStyle = '#c9d8c0';
  floorEllipse(ctx, cam, 0.05, 0.001, 1.9, 1.1, 0.75, 60);
  ctx.fill();
  ctx.strokeStyle = '#f4efe2';
  ctx.lineWidth = 3;
  floorEllipse(ctx, cam, 0.05, 0.002, 1.9, 0.93, 0.6, 60);
  ctx.stroke();
}

/** The things in the room, each as a draw item with a depth key (bigger = farther = drawn first). */
export function worldItems(world, cam, t) {
  const items = [];
  const { box, bowl, cushion, ball } = world;
  const P = (x, y, z) => cam.p(x, y, z);

  // cushion
  items.push({ key: cushion.z + 0.2, draw(ctx) {
    shadow(ctx, cam, cushion.x, cushion.z, cushion.rx * 1.05, 0.15);
    ctx.fillStyle = '#e98f8f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    floorEllipse(ctx, cam, cushion.x, 0.05, cushion.z, cushion.rx, cushion.rz);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3aaa6';
    floorEllipse(ctx, cam, cushion.x, cushion.h, cushion.z - 0.02, cushion.rx * 0.78, cushion.rz * 0.72);
    ctx.fill();
  } });

  // bowl
  items.push({ key: bowl.z, draw(ctx) {
    shadow(ctx, cam, bowl.x, bowl.z, bowl.r * 1.2, 0.2);
    const a = P(bowl.x - bowl.r, bowl.h, bowl.z), b = P(bowl.x + bowl.r, bowl.h, bowl.z);
    const c = P(bowl.x + bowl.r * 0.75, 0, bowl.z), d = P(bowl.x - bowl.r * 0.75, 0, bowl.z);
    ctx.fillStyle = '#5b8fd6';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    poly(ctx, [a, b, c, d]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8fb6ea';
    floorEllipse(ctx, cam, bowl.x, bowl.h, bowl.z, bowl.r, bowl.r * 0.55, 28);
    ctx.fill();
    ctx.stroke();
    if (bowl.food > 0.02) {
      ctx.fillStyle = '#a8653a';
      floorEllipse(ctx, cam, bowl.x, bowl.h + 0.005, bowl.z, bowl.r * 0.8 * Math.sqrt(bowl.food), bowl.r * 0.42 * Math.sqrt(bowl.food), 24);
      ctx.fill();
      ctx.fillStyle = '#c98552';
      for (let i = 0; i < 7 * bowl.food; i++) {
        const q = P(bowl.x + Math.cos(i * 2.3) * bowl.r * 0.5, bowl.h + 0.01, bowl.z + Math.sin(i * 2.3) * bowl.r * 0.25);
        ctx.beginPath();
        ctx.arc(q.x, q.y, Math.max(1.5, 0.018 * q.s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } });

  // box (drawn as its visible faces)
  items.push({ key: box.z, isBox: true, draw(ctx) {
    shadow(ctx, cam, box.x + 0.05, box.z, box.w * 0.62, 0.18);
    const X0 = box.x - box.w / 2, X1 = box.x + box.w / 2, Z0 = box.z - box.d / 2, Z1 = box.z + box.d / 2, H = box.h;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    // the side you can see
    const sideX = X0 > 0 ? X0 : X1 < 0 ? X1 : null;
    if (sideX !== null) {
      ctx.fillStyle = '#b98650';
      poly(ctx, [P(sideX, 0, Z0), P(sideX, 0, Z1), P(sideX, H, Z1), P(sideX, H, Z0)]);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#cf9c63';
    poly(ctx, [P(X0, 0, Z0), P(X1, 0, Z0), P(X1, H, Z0), P(X0, H, Z0)]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ddb07a';
    poly(ctx, [P(X0, H, Z0), P(X1, H, Z0), P(X1, H, Z1), P(X0, H, Z1)]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(240, 225, 190, .8)'; // tape
    poly(ctx, [P(box.x - 0.05, H, Z0), P(box.x + 0.05, H, Z0), P(box.x + 0.05, H, Z1), P(box.x - 0.05, H, Z1)]);
    ctx.fill();
    poly(ctx, [P(box.x - 0.05, H, Z0), P(box.x + 0.05, H, Z0), P(box.x + 0.05, H - 0.12, Z0), P(box.x - 0.05, H - 0.12, Z0)]);
    ctx.fill();
  } });

  // treats
  for (const tr of world.treats) {
    items.push({ key: tr.z, draw(ctx) {
      shadow(ctx, cam, tr.x, tr.z, 0.06, 0.2 * Math.max(0.2, 1 - tr.y), heightAt(world, tr.x, tr.z));
      const q = P(tr.x, tr.y, tr.z);
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(tr.rot);
      ctx.fillStyle = '#e7b06d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      const s = q.s * 0.05;
      ctx.beginPath(); // a little bone
      ctx.roundRect(-s, -s * 0.35, s * 2, s * 0.7, s * 0.3);
      ctx.arc(-s, -s * 0.35, s * 0.4, 0, Math.PI * 2);
      ctx.moveTo(-s + s * 0.4, s * 0.35);
      ctx.arc(-s, s * 0.35, s * 0.4, 0, Math.PI * 2);
      ctx.moveTo(s + s * 0.4, -s * 0.35);
      ctx.arc(s, -s * 0.35, s * 0.4, 0, Math.PI * 2);
      ctx.moveTo(s + s * 0.4, s * 0.35);
      ctx.arc(s, s * 0.35, s * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    } });
  }

  // ball
  items.push({ key: ball.held === 'pet' ? ball.z - 0.12 : ball.z, draw(ctx) {
    if (!ball.held) shadow(ctx, cam, ball.x, ball.z, ball.r * Math.max(0.5, 1.2 - (ball.y - ball.r) * 0.6), 0.25, heightAt(world, ball.x, ball.z));
    drawBall(ctx, cam, ball);
  } });

  // hearts and notes floating up
  for (const h of world.hearts) {
    items.push({ key: h.z - 0.5, draw(ctx) { drawEmote(ctx, cam.p(h.x, h.y, h.z), h.kind, 1 - h.t / 1.4); } });
  }
  return items;
}

export function drawBall(ctx, cam, ball) {
  const q = cam.p(ball.x, ball.y, ball.z);
  const r = ball.r * q.s;
  ctx.save();
  ctx.beginPath();
  ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#e8524a';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#fff3e8';
  ctx.translate(q.x, q.y);
  ctx.rotate(ball.spin);
  ctx.fillRect(-r, -r * 0.18, r * 2, r * 0.36);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath();
  ctx.arc(q.x - r * 0.35, q.y - r * 0.4, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

/** A little symbol: heart, exclaim, question, zzz, note, sweat, anger. */
export function drawEmote(ctx, q, kind, alpha = 1, size = 1) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.translate(q.x, q.y);
  const s = Math.max(9, q.s * 0.09) * size;
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  if (kind === 'heart') {
    ctx.fillStyle = '#ef5d7a';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.45, -s * 1.05, 0, -s * 0.45);
    ctx.bezierCurveTo(s * 0.45, -s * 1.05, s * 1.1, -s * 0.35, 0, s * 0.35);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'note') {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(-s * 0.2, s * 0.3, s * 0.3, s * 0.22, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(s * 0.05, -s * 0.8, s * 0.12, s * 1.1);
    ctx.fillRect(s * 0.05, -s * 0.8, s * 0.45, s * 0.14);
  } else if (kind === 'sweat') {
    ctx.fillStyle = '#7cc0ef';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.7);
    ctx.quadraticCurveTo(s * 0.55, 0, 0, s * 0.35);
    ctx.quadraticCurveTo(-s * 0.55, 0, 0, -s * 0.7);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'anger') {
    ctx.strokeStyle = '#e0453c';
    ctx.lineWidth = 3;
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(a * s * 0.15, b * s * 0.6);
      ctx.quadraticCurveTo(a * s * 0.15, b * s * 0.15, a * s * 0.6, b * s * 0.15);
      ctx.stroke();
    }
  } else {
    const text = { exclaim: '!', question: '?', zzz: 'z' }[kind] || '';
    ctx.font = `800 ${s * 1.6}px ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = kind === 'zzz' ? '#6d7fd1' : INK;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fffaf2';
    ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);
  }
  ctx.restore();
}
