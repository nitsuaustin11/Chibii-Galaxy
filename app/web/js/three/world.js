// The chibi world: a little floating meadow island with the central chibi in the middle and
// the buddies of recently active viewers wandering around it. Taps make sprites pop off the chibi.
import * as THREE from 'three';
import { toon, inked, outline } from './toon.js';
import { Chibi, specFor, centralSpec } from './chibi.js';

const ISLAND_R = 4.2;
const STAGE_SCALE = [1.4, 1.55, 1.7, 1.82, 1.94, 2.05];
const BUDDY_SCALE = 0.58;
const MAX_BUDDIES = 8;
// On a busy stream the list of recent helpers changes every second. A buddy stays at least this long
// after its viewer last helped, so the island doesn't fill up with buddies dropping in and popping out.
const MIN_STAY_S = 10;
const QUIET_LEAVE_S = 75; // a little longer than the server's one-minute "active" list, so it drops them first
// where buddies may stand: the part of the island the camera can see
const AREA = { xMin: -2.15, xMax: 2.15, zMin: -1.4, zMax: 3.3 };

/** Island top height at a point: a gentle dome so it reads as a little hill. */
export const groundY = (x, z) => 0.12 * Math.max(0, 1 - (x * x + z * z) / (ISLAND_R * ISLAND_R));

// ---------------------------------------------------------------- small geometry helpers
function merge(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const n = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => {
  const g = new THREE.SphereGeometry(r, 20, 14);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
};

/** The sprite: a puffy four-point sparkle, the game's currency. */
export function sparkleGeometry(size = 1) {
  const s = new THREE.Shape();
  const k = 0.2;
  s.moveTo(0, 1);
  s.quadraticCurveTo(k, k, 1, 0);
  s.quadraticCurveTo(k, -k, 0, -1);
  s.quadraticCurveTo(-k, -k, -1, 0);
  s.quadraticCurveTo(-k, k, 0, 1);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.14, bevelSegments: 4, curveSegments: 10 });
  g.center();
  smoothNormals(g);
  g.scale(size, size, size);
  return g;
}

/** Smooth shading (and an unbroken ink outline) for non-indexed geometry: average normals of shared corners. */
function smoothNormals(g) {
  const pos = g.attributes.position;
  const acc = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(a.clone().sub(b));
    for (let k = 0; k < 3; k++) {
      const id = key(i + k);
      if (!acc.has(id)) acc.set(id, new THREE.Vector3());
      acc.get(id).add(n);
    }
  }
  const nor = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = acc.get(key(i)).clone().normalize();
    nor.set([v.x, v.y, v.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
}

// ---------------------------------------------------------------- sprites
// Each sprite pops out of the chibi, then flies up into the growth bar (target), so viewers see
// their taps turn into sprites that fill the bar. Celebration bursts (home = false) just pop and fade.
class Sprites {
  constructor(scene, max = 160) {
    const geo = sparkleGeometry(0.085);
    this.mesh = new THREE.InstancedMesh(geo, toon(0xffd862, { shade: 0xf6b845, rim: 0.25 }), max);
    this.ink = new THREE.InstancedMesh(geo, outline(0.028), max);
    for (const m of [this.mesh, this.ink]) {
      m.count = 0;
      m.frustumCulled = false;
      scene.add(m);
    }
    this.max = max;
    this.list = [];
    this.tmp = new THREE.Object3D();
    this.target = new THREE.Vector3(0, 5, 1);
    this.arrived = 0; // sprites that reached the bar (the HUD bumps the bar when this grows)
  }

  burst(from, n = 1, power = 1, home = true) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const a = Math.random() * Math.PI * 2;
      const out = (0.5 + Math.random() * 0.9) * power;
      this.list.push({
        p: from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.2)),
        v: new THREE.Vector3(Math.cos(a) * out, (2.6 + Math.random() * 1.6) * Math.sqrt(power), Math.abs(Math.sin(a)) * out * 0.5 + 0.4),
        r: Math.random() * 6, spin: (Math.random() - 0.5) * 9, age: 0, home,
        pop: home ? 0.34 + Math.random() * 0.2 : 0.9 + Math.random() * 0.5,
        fly: 0.5 + Math.random() * 0.2,
        from: null, ctrl: null,
      });
    }
  }

  update(dt) {
    const t = this.tmp;
    const keep = [];
    let n = 0;
    for (const s of this.list) {
      s.age += dt;
      let scale;
      if (s.age < s.pop) {
        s.v.y -= 6 * dt;
        s.v.multiplyScalar(1 - 0.8 * dt);
        s.p.addScaledVector(s.v, dt);
        scale = Math.min(1, s.age / 0.1) * (s.home ? 1 : Math.min(1, (s.pop - s.age) / 0.3));
      } else if (!s.home) {
        continue;
      } else {
        if (!s.from) {
          s.from = s.p.clone();
          s.ctrl = s.p.clone().lerp(this.target, 0.25).add(new THREE.Vector3(0, 0.8, 0));
        }
        const u = Math.min(1, (s.age - s.pop) / s.fly);
        if (u >= 1) { this.arrived++; continue; }
        const e = u * u; // speeds up as it is pulled into the bar
        const a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
        s.p.set(
          a * s.from.x + b * s.ctrl.x + c * this.target.x,
          a * s.from.y + b * s.ctrl.y + c * this.target.y,
          a * s.from.z + b * s.ctrl.z + c * this.target.z,
        );
        scale = 1 - 0.4 * e;
      }
      s.r += s.spin * dt;
      t.position.copy(s.p);
      t.rotation.set(0, s.r, Math.sin(s.r) * 0.3);
      t.scale.setScalar(Math.max(0.001, scale));
      t.updateMatrix();
      this.mesh.setMatrixAt(n, t.matrix);
      this.ink.setMatrixAt(n, t.matrix);
      n++;
      keep.push(s);
    }
    this.list = keep;
    this.mesh.count = this.ink.count = n;
    this.mesh.instanceMatrix.needsUpdate = this.ink.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the world
export class ChibiWorld {
  constructor(canvas, { width = 600, height = 880 } = {}) {
    this.width = width;
    this.height = height;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setSize(width, height, false);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 80);
    this.camera.position.set(0, 3.4, 12.6);
    this.camera.lookAt(0, 1.3, 0);
    this.clock = 0;
    this.buddies = new Map(); // viewer id -> { chibi, nickname, idleUntil, leaving }
    this.lastActive = -999;
    this.stage = -1;
    this.central = null;
    this.onFrame = null;
    this.buildIsland();
    this.sprites = new Sprites(this.scene);
    this.loop = this.loop.bind(this);
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  /** Render sharper when the pane is shown bigger than its design size. */
  setPixelRatio(r) { this.renderer.setPixelRatio(Math.max(0.5, Math.min(2.5, r))); this.renderer.setSize(this.width, this.height, false); }

  buildIsland() {
    const sc = this.scene;
    // grass cap with a little overhang, soil underneath
    const R = ISLAND_R;
    const capPts = [];
    for (let i = 0; i <= 24; i++) {
      const r = (i / 24) * R;
      capPts.push(new THREE.Vector2(r, groundY(r, 0)));
    }
    capPts.push(new THREE.Vector2(R + 0.1, -0.06), new THREE.Vector2(R + 0.12, -0.18), new THREE.Vector2(R + 0.02, -0.26));
    // ordered rim -> center so the surface faces up
    const cap = inked(new THREE.LatheGeometry(capPts.reverse(), 72), toon(0xa9d98a, { shade: 0x86bf6c, rim: 0.08 }), 0.05);
    sc.add(cap);
    const soilPts = [[0, -2.1], [R * 0.32, -1.95], [R * 0.62, -1.45], [R * 0.86, -0.85], [R * 0.98, -0.4], [R - 0.02, -0.16]].map(([x, y]) => new THREE.Vector2(x, y));
    sc.add(inked(new THREE.LatheGeometry(soilPts, 72), toon(0xe0b384, { shade: 0xc18a5c }), 0.05));
    // a few stones stuck in the soil
    for (const [a, y, r] of [[0.4, -0.7, 0.22], [1.2, -1.1, 0.16], [-0.5, -1.3, 0.19], [-1.0, -0.6, 0.14]]) {
      const rr = R * (y > -0.8 ? 0.93 : 0.8);
      const m = inked(new THREE.SphereGeometry(r, 16, 12), toon(0xcdb59a), 0.04);
      m.position.set(Math.sin(a) * rr, y, Math.cos(a) * rr);
      m.scale.set(1.2, 0.8, 0.6);
      sc.add(m);
    }

    // trees at the back
    const tree = (x, z, s = 1) => {
      const g = new THREE.Group();
      g.position.set(x, groundY(x, z), z);
      g.scale.setScalar(s);
      const trunk = inked(new THREE.CylinderGeometry(0.13, 0.19, 0.9, 14), toon(0xc9956a), 0.045);
      trunk.position.y = 0.45;
      g.add(trunk);
      const crown = merge([ball(0.62, 0, 1.35, 0), ball(0.48, -0.45, 1.12, 0.1), ball(0.5, 0.46, 1.1, 0.05), ball(0.42, 0.05, 1.8, -0.05)]);
      g.add(inked(crown, toon(0xa3d47f, { shade: 0x7fb866 }), 0.045));
      sc.add(g);
    };
    tree(-2.7, -2.3, 1.05);
    tree(2.6, -2.9, 1.2);
    tree(-0.6, -3.5, 0.85);
    // bushes at the rim
    for (const [x, z, s] of [[-3.5, 0.6, 1], [3.4, 1.0, 0.9], [1.4, -3.4, 0.8], [-1.8, 3.3, 0.7]]) {
      const b = inked(merge([ball(0.42, 0, 0.2, 0), ball(0.32, -0.36, 0.12, 0.05), ball(0.3, 0.34, 0.1, 0.05)]), toon(0x98cd76, { shade: 0x79b062 }), 0.05);
      b.position.set(x, groundY(x, z) - 0.04, z);
      b.scale.setScalar(s);
      sc.add(b);
    }
    // rocks
    for (const [x, z, s] of [[2.3, 2.4, 1], [-2.6, 2.0, 0.8]]) {
      const r = inked(new THREE.SphereGeometry(0.22, 18, 12), toon(0xe6dccd, { shade: 0xc8b8a2 }), 0.05);
      r.position.set(x, groundY(x, z) + 0.06, z);
      r.scale.set(1.3 * s, 0.75 * s, 1 * s);
      sc.add(r);
    }

    // flowers and grass tufts scattered on the meadow (instanced: one draw each)
    const rand = mulberry(7);
    const spots = [];
    while (spots.length < 46) {
      const a = rand() * Math.PI * 2, r = 0.9 + Math.sqrt(rand()) * (ISLAND_R - 1.1);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (Math.abs(x) < 1.3 && z > -0.8 && z < 1.4) continue; // keep the chibi's spot clear
      spots.push([x, z]);
    }
    const petals = merge([0, 1, 2, 3, 4].map((i) => ball(0.055, Math.cos((i / 5) * Math.PI * 2) * 0.06, 0, Math.sin((i / 5) * Math.PI * 2) * 0.06, 1, 0.45, 1)));
    const center = ball(0.04, 0, 0.02, 0, 1, 0.6, 1);
    const fl = new THREE.InstancedMesh(petals, toon(0xffffff, { rim: 0.05 }), spots.length);
    const flInk = new THREE.InstancedMesh(petals, outline(0.018), spots.length);
    const fc = new THREE.InstancedMesh(center, toon(0xffcf4d), spots.length);
    const tufts = new THREE.InstancedMesh(merge([-0.5, 0, 0.5].map((r) => { const g = new THREE.ConeGeometry(0.035, 0.2, 6); g.translate(0, 0.1, 0); g.rotateZ(r * 0.6); return g; })), toon(0x8cc76d, { shade: 0x6fae58 }), spots.length);
    const o = new THREE.Object3D();
    const cols = [0xf7b6c2, 0xffffff, 0xd8c8f2, 0xffffff, 0xf9c9a8];
    spots.forEach(([x, z], i) => {
      o.position.set(x, groundY(x, z) + 0.05, z);
      o.rotation.set(0, rand() * 6, 0);
      o.scale.setScalar(0.85 + rand() * 0.5);
      o.updateMatrix();
      fl.setMatrixAt(i, o.matrix);
      flInk.setMatrixAt(i, o.matrix);
      fc.setMatrixAt(i, o.matrix);
      fl.setColorAt(i, new THREE.Color(cols[i % cols.length]));
      o.position.set(x + 0.25, groundY(x, z), z + 0.12);
      o.updateMatrix();
      tufts.setMatrixAt(i, o.matrix);
    });
    sc.add(fl, flInk, fc, tufts);

    // clouds drifting behind
    this.clouds = [];
    for (const [x, y, z, s] of [[-3.2, 5.6, -8, 1.1], [3.4, 6.6, -10, 1.3], [0.6, 7.6, -14, 1.5], [-5.5, 7.2, -15, 1.2]]) {
      const c = inked(merge([ball(0.6, 0, 0, 0), ball(0.45, -0.62, -0.12, 0), ball(0.5, 0.6, -0.1, 0), ball(0.36, 1.05, -0.22, 0)]), toon(0xffffff, { shade: 0xe7f0f5, rim: 0 }), 0.04);
      c.position.set(x, y, z);
      c.scale.set(s * 1.3, s, s * 0.7);
      sc.add(c);
      this.clouds.push({ mesh: c, speed: 0.12 + Math.random() * 0.1 });
    }
    // soft far hills for depth (no ink, they sit in the haze)
    for (const [x, z, sx, sy, col] of [[-6, -22, 9, 2.6, 0xcfe6c4], [7, -26, 11, 3.2, 0xc4e0bd]]) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), toon(col, { shade: col, rim: 0 }));
      h.position.set(x, -2.4, z);
      h.scale.set(sx, sy, 3);
      sc.add(h);
    }
  }

  // ---------------------------------------------------------------- central chibi
  setStage(index) {
    if (index === this.stage) return;
    const grew = this.stage >= 0 && index > this.stage;
    this.stage = index;
    if (this.central) this.central.dispose();
    const c = new Chibi(centralSpec(index));
    c.root.position.set(0, 0, 0.3);
    c.root.scale.setScalar(this.centralScale());
    this.scene.add(c.root);
    this.central = c;
    if (grew) {
      c.kick(-0.5);
      c.feel('surprised', 1.2);
      setTimeout(() => c.feel('joy', 2.5), 1200);
      this.sprites.burst(this.chibiTop(), 30, 1.6, false);
    }
  }

  centralScale() { return STAGE_SCALE[Math.min(Math.max(0, this.stage), STAGE_SCALE.length - 1)]; }

  /** Pane pixel -> world point on the plane z = planeZ (used to aim sprites at the HTML growth bar). */
  screenToWorld(x, y, planeZ = 1.2) {
    const p = new THREE.Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5).unproject(this.camera);
    const dir = p.sub(this.camera.position).normalize();
    return this.camera.position.clone().addScaledVector(dir, (planeZ - this.camera.position.z) / dir.z);
  }

  /** Where flying sprites go: the end of the growth bar's fill, in pane pixels. */
  setSpriteTarget(x, y) { this.sprites.target.copy(this.screenToWorld(x, y)); }

  chibiTop() {
    const c = this.central;
    return new THREE.Vector3(0, (c?.height ?? 1) * c.root.scale.y * 0.8, 0.5);
  }

  // ---------------------------------------------------------------- buddies
  /** Keep a buddy on the island for each recently active viewer. */
  syncBuddies(list) {
    for (const u of list) {
      const b = this.buddies.get(u.id);
      if (b) { b.nickname = u.nickname; continue; }
      const here = [...this.buddies.values()].filter((x) => !x.leaving);
      if (here.length >= MAX_BUDDIES) {
        // make room only by sending home the buddy that has been quiet the longest, and only if it had its turn
        const quietest = here.reduce((a, x) => (x.lastActive < a.lastActive ? x : a));
        if (this.clock - quietest.lastActive < MIN_STAY_S) continue;
        this.leave(quietest.id);
      }
      this.arrive(u);
    }
    for (const [id, b] of this.buddies) if (!b.leaving && this.clock - b.lastActive > QUIET_LEAVE_S) this.leave(id);
  }

  arrive(u) {
    const c = new Chibi(specFor(u.id, u.design)); // u.design: a viewer's own studio design, once accounts exist
    const [x, z] = this.freeSpot();
    c.root.position.set(x, 0, z);
    c.root.scale.setScalar(BUDDY_SCALE);
    c.hy = 2.6; // plops in from above
    c.speed = 0.7 + Math.random() * 0.35;
    this.scene.add(c.root);
    this.buddies.set(u.id, { id: u.id, chibi: c, nickname: u.nickname, lastActive: this.clock, idleUntil: this.clock + 1.5 + Math.random() * 2, leaving: false });
  }

  leave(id) {
    const b = this.buddies.get(id);
    if (!b) return;
    b.leaving = true;
    b.chibi.hop(0.25);
    b.goneAt = this.clock + 0.45;
  }

  freeSpot() {
    let best = null, bestD = -1;
    for (let i = 0; i < 12; i++) {
      const x = AREA.xMin + Math.random() * (AREA.xMax - AREA.xMin);
      const z = AREA.zMin + Math.random() * (AREA.zMax - AREA.zMin);
      const k = this.centralScale();
      if (Math.hypot(x, z - 0.3) < 0.75 + 0.55 * k) continue; // not inside the chibi
      if (z < 0.3 && Math.abs(x) < 0.45 + 0.62 * k) continue; // not hidden behind it either
      let d = 9;
      for (const b of this.buddies.values()) d = Math.min(d, Math.hypot(b.chibi.root.position.x - x, b.chibi.root.position.z - z));
      if (d > bestD) { bestD = d; best = [x, z]; }
    }
    return best || [AREA.xMax * (Math.random() < 0.5 ? -1 : 1), 2];
  }

  // ---------------------------------------------------------------- reactions to game events
  fx(f) {
    const c = this.central;
    if (!c) return;
    const b = f.user && this.buddies.get(f.user.id);
    if (b && !b.leaving) {
      b.lastActive = this.clock;
      b.chibi.hop(f.kind === 'gain' ? 0.22 : 0.4);
      b.idleUntil = this.clock + 1.2;
      b.chibi.target = null;
      if (f.kind !== 'gain') b.chibi.feel('joy', 1.4);
    }
    switch (f.kind) {
      case 'gain':
        this.lastActive = this.clock;
        if (f.reason === 'like') {
          c.kick(0.05 + Math.min(10, f.amount) * 0.006);
          this.queueSprites(Math.min(3, 1 + Math.floor(Math.log10(1 + f.amount))));
          if (c.mood !== 'joy') c.feel('happy', 2);
        } else if (f.reason === 'comment') {
          c.kick(0.06);
          this.queueSprites(2);
        } else if (f.reason === 'gift') {
          this.queueSprites(Math.min(24, 6 + Math.floor(f.amount / 500)), 1.3);
        } else {
          this.queueSprites(1);
        }
        break;
      case 'likeShout':
      case 'gift':
      case 'evolve':
        c.hop(0.35);
        c.feel('joy', 2.6);
        this.sprites.burst(this.chibiTop(), f.kind === 'gift' ? 10 : 16, 1.4, false);
        break;
      case 'share':
      case 'follow':
        c.hop(0.25);
        c.feel('joy', 1.8);
        break;
      default:
        break;
    }
  }

  // like bursts can arrive dozens a second: spread sprites out so it reads as a stream, not a blob
  queueSprites(n, power = 1) {
    this.pendingSprites = Math.min(40, (this.pendingSprites || 0) + n);
    this.spritePower = Math.max(this.spritePower || 1, power);
  }

  /** world point -> pixel position inside the pane */
  toScreen(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x + 1) * 0.5 * this.width, y: (1 - p.y) * 0.5 * this.height, visible: p.z < 1 };
  }

  headOf(id) {
    const b = this.buddies.get(id);
    return b && !b.leaving ? this.toScreen(b.chibi.headPosition()) : null;
  }

  centralHead() { return this.central ? this.toScreen(this.central.headPosition()) : null; }

  // ---------------------------------------------------------------- frame loop
  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt;
    const t = this.clock;

    // the chibi's resting mood follows how busy the room is
    const quiet = t - this.lastActive;
    this.central?.setBaseMood(this.stage === 0 ? 'content' : quiet < 12 ? 'happy' : quiet < 150 ? 'content' : 'sad');
    this.central?.update(dt, t, this.camera, groundY);

    // release queued sprites at a steady rate
    if (this.pendingSprites > 0) {
      this.spriteAcc = (this.spriteAcc || 0) + dt * 26;
      const n = Math.min(this.pendingSprites, Math.floor(this.spriteAcc));
      if (n > 0) {
        this.spriteAcc -= n;
        this.pendingSprites -= n;
        this.sprites.burst(this.chibiTop(), n, this.spritePower);
        if (!this.pendingSprites) this.spritePower = 1;
      }
    }

    for (const [id, b] of this.buddies) {
      const c = b.chibi;
      if (b.leaving) {
        const k = Math.max(0, (b.goneAt - t) / 0.45);
        c.root.scale.setScalar(BUDDY_SCALE * k);
        if (k <= 0) { c.dispose(); this.buddies.delete(id); continue; }
      } else if (!c.target && t > b.idleUntil && c.hy === 0) {
        const [x, z] = this.freeSpot();
        c.walkTo(x, z);
        b.idleUntil = t + 3 + Math.random() * 5;
      }
      c.update(dt, t, this.camera, groundY);
    }
    for (const cl of this.clouds) {
      cl.mesh.position.x += cl.speed * dt;
      if (cl.mesh.position.x > 9) cl.mesh.position.x = -9;
    }
    this.sprites.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.(t);
  }
}

function mulberry(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
