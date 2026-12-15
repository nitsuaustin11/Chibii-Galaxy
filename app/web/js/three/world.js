// The chibi world: a little floating meadow island with a villain in the middle and the buddies of
// recently active viewers wandering around it. Their taps fire sprites at the villain. When its HP runs
// out: K.O., it goes poof, and after a 5 second wait the next villain rises out of the ground.
import * as THREE from 'three';
import { toon, inked, outline } from './toon.js';
import { Chibi, specFor, centralSpec } from './chibi.js';

const ISLAND_R = 4.2;
const BUDDY_SCALE = 0.58;
const MAX_BUDDIES = 100;
// The field grows with the crowd: at 25, 50 and 100 buddies the island gets bigger and the camera
// pulls back, so there is always room to land. (k = how much bigger than the starting island.)
const FIELD_TIERS = [[100, 2.4], [50, 1.8], [25, 1.4], [0, 1]];
const fieldFor = (n) => FIELD_TIERS.find(([at]) => n >= at)[1];
const LITE_FROM = 40; // with more buddies than this, new ones are built a little lighter
// On a busy stream the list of recent helpers changes every second. A buddy stays at least this long
// after its viewer last helped, so the island doesn't fill up with buddies dropping in and popping out.
const MIN_STAY_S = 10;
const QUIET_LEAVE_S = 31; // austin: leave 30s after the viewer's last interaction (server: rates.fieldLeaveMs)
// where buddies may stand on the starting island: the part the camera can see (scaled by the field size)
const AREA = { xMin: -2.15, xMax: 2.15, zMin: -2.0, zMax: 3.3 };
let fieldK = 1;

/** Island top height at a point: a gentle dome so it reads as a little hill. */
export const groundY = (x, z) => {
  const R = ISLAND_R * fieldK;
  return 0.12 * Math.max(0, 1 - (x * x + z * z) / (R * R));
};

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
// Each sprite pops out of the buddy of the viewer who earned it, then flies into the villain (target),
// so viewers see their own taps hit it. Celebration bursts (home = false) just pop and fade.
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
          s.fly += Math.min(0.5, s.p.distanceTo(this.target) * 0.035); // from far away it takes a little longer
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
    this.buddies = new Map(); // viewer id -> { chibi, nickname, lv, idleUntil, leaving }
    this.arrivals = []; // viewers waiting to land, one at a time so a rush still looks like a rain of chibis
    this.held = new Map(); // viewers whose welcome card is showing: they land when it ends
    this.field = { k: 1, target: 1, shrinkSince: 0 };
    this.camHome = { pos: new THREE.Vector3(0, 3.4, 12.6), look: new THREE.Vector3(0, 1.3, 0) };
    this.spot = { id: null, w: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() }; // the spotlight camera
    this.cardSpots = new Map(); // viewer id -> welcome card picture (pane pixels) while it shows
    this.spriteQueue = []; // { id, n, power }: sprites waiting to pop out of a buddy (or the chibi)
    this.spriteAim = null; // growth bar end, in pane pixels
    this.lastActive = -999;
    this.stage = -1;
    this.central = null;
    this.hp = 1; // the villain's HP left, 0..1 (the HUD tells us)
    // the K.O. show: { phase: 'ko' | 'poof' | 'arrive', t0, next } (null when not running)
    this.ko = null;
    this.onKo = null; // HUD callback: (phase, secondsLeft) for the "K.O.!" and "a new enemy is arriving" overlays
    this.arriveS = 5; // austin: a 5 second wait before the next villain
    this.portal = null;
    this.onFrame = null;
    this.buildIsland();
    this.sprites = new Sprites(this.scene);
    this.loop = this.loop.bind(this);
    this.last = performance.now();
    this.wall = this.last / 1000;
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
    // the ground stretches when the field grows; everything standing on it just moves outward
    this.ground = new THREE.Group();
    sc.add(this.ground);
    this.ground.add(cap);
    this.decor = []; // { obj, x, z, y, soil } at the starting size
    const soilPts = [[0, -2.1], [R * 0.32, -1.95], [R * 0.62, -1.45], [R * 0.86, -0.85], [R * 0.98, -0.4], [R - 0.02, -0.16]].map(([x, y]) => new THREE.Vector2(x, y));
    this.soil = inked(new THREE.LatheGeometry(soilPts, 72), toon(0xe0b384, { shade: 0xc18a5c }), 0.05);
    this.ground.add(this.soil);
    // a few stones stuck in the soil
    for (const [a, y, r] of [[0.4, -0.7, 0.22], [1.2, -1.1, 0.16], [-0.5, -1.3, 0.19], [-1.0, -0.6, 0.14]]) {
      const rr = R * (y > -0.8 ? 0.93 : 0.8);
      const m = inked(new THREE.SphereGeometry(r, 16, 12), toon(0xcdb59a), 0.04);
      m.scale.set(1.2, 0.8, 0.6);
      sc.add(m);
      this.decor.push({ obj: m, x: Math.sin(a) * rr, z: Math.cos(a) * rr, y, soil: true });
    }

    // trees at the back
    const tree = (x, z, s = 1) => {
      const g = new THREE.Group();
      g.scale.setScalar(s);
      this.decor.push({ obj: g, x, z, y: 0 });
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
      b.scale.setScalar(s);
      sc.add(b);
      this.decor.push({ obj: b, x, z, y: -0.04 });
    }
    // rocks
    for (const [x, z, s] of [[2.3, 2.4, 1], [-2.6, 2.0, 0.8]]) {
      const r = inked(new THREE.SphereGeometry(0.22, 18, 12), toon(0xe6dccd, { shade: 0xc8b8a2 }), 0.05);
      r.scale.set(1.3 * s, 0.75 * s, 1 * s);
      sc.add(r);
      this.decor.push({ obj: r, x, z, y: 0.06 });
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
    const cols = [0xf7b6c2, 0xffffff, 0xd8c8f2, 0xffffff, 0xf9c9a8];
    spots.forEach((_, i) => fl.setColorAt(i, new THREE.Color(cols[i % cols.length])));
    this.flowers = { spots: spots.map(([x, z]) => ({ x, z, rot: rand() * 6, s: 0.85 + rand() * 0.5 })), meshes: [fl, flInk, fc], tufts };
    sc.add(fl, flInk, fc, tufts);
    this.applyField(1);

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

  /** Size the island for the crowd: k = 1 is the starting island, 2.4 holds 100 buddies. */
  applyField(k) {
    fieldK = k;
    this.ground.scale.set(k, 1, k);
    const deep = Math.pow(k, 0.6); // the soil gets a bit deeper too
    this.soil.scale.y = deep;
    for (const d of this.decor) {
      const x = d.x * k, z = d.z * k;
      d.obj.position.set(x, d.soil ? d.y * deep : groundY(x, z) + d.y, z);
    }
    const o = new THREE.Object3D();
    const { spots, meshes, tufts } = this.flowers;
    spots.forEach((f, i) => {
      const x = f.x * k, z = f.z * k;
      o.position.set(x, groundY(x, z) + 0.05, z);
      o.rotation.set(0, f.rot, 0);
      o.scale.setScalar(f.s);
      o.updateMatrix();
      for (const m of meshes) m.setMatrixAt(i, o.matrix);
      o.position.set(x + 0.25, groundY(x, z), z + 0.12);
      o.updateMatrix();
      tufts.setMatrixAt(i, o.matrix);
    });
    for (const m of [...meshes, tufts]) m.instanceMatrix.needsUpdate = true;
    // camera pulls back with the field, so the island fills the pane the same way
    this.camHome.pos.set(0, 3.4 * k, 12.6 * k);
    this.camHome.look.set(0, 1.3 + (k - 1) * 0.35, 0);
    this.placeCamera();
    if (this.central) this.central.root.scale.setScalar(this.centralScale());
    for (const b of this.buddies.values()) if (!b.leaving) b.chibi.root.scale.setScalar(this.buddyScale());
  }

  buddyScale() { return BUDDY_SCALE * (1 + (fieldK - 1) * 0.12); }

  // ---------------------------------------------------------------- the villain
  /** index = villains defeated so far (server). A higher number than before = the villain was beaten. */
  setStage(index) {
    if (index === this.stage) return;
    const beaten = this.stage >= 0 && index > this.stage;
    this.stage = index;
    if (beaten) {
      if (!this.ko) this.startKo();
      return; // the K.O. show builds the newest villain when it's done
    }
    this.ko = null;
    this.placeVillain(index);
  }

  placeVillain(index, y = 0) {
    if (this.central) { this.central.dispose(); this.villainBox?.removeFromParent(); }
    const c = new Chibi(centralSpec(index));
    // a holder that can sink it into the ground (the chibi itself keeps standing on the ground)
    const box = new THREE.Group();
    box.position.set(0, y, 0.3);
    box.add(c.root);
    c.root.scale.setScalar(this.centralScale());
    this.scene.add(box);
    this.central = c;
    this.villainBox = box;
    this.villainAt = index;
    return c;
  }

  startKo() {
    this.ko = { phase: 'ko', t0: this.wall };
    const c = this.central;
    if (c) { c.feel('ko', 99); c.kick(0.35); }
    this.sprites.burst(this.chibiTop(), 24, 1.3, false);
    this.onKo?.('ko', 0);
  }

  /** The K.O. show, run every frame: shake (1.4s), poof (0.4s), then the next villain rises (5s).
   *  t is the real clock, so the 5 seconds stay 5 seconds even when the computer draws slowly. */
  updateKo(t) {
    const k = this.ko;
    if (!k) return;
    const u = t - k.t0;
    const box = this.villainBox;
    if (k.phase === 'ko') {
      if (box) { box.position.x = Math.sin(u * 46) * 0.07 * Math.max(0, 1 - u / 1.4); box.rotation.z = Math.sin(u * 23) * 0.08; }
      if (u > 1.4) { k.phase = 'poof'; k.t0 = t; this.onKo?.('poof'); }
    } else if (k.phase === 'poof') {
      const e = Math.min(1, u / 0.4);
      if (box) { box.scale.setScalar(1 + e * 0.35 - e * e * 1.3); box.rotation.z = e * 1.2; }
      if (u >= 0.4) {
        // gone in a puff of sparkles; the ground opens for the next one
        const p = this.chibiTop(); p.y *= 0.6;
        this.sprites.burst(p, 46, 1.7, false);
        this.central?.dispose(); this.villainBox?.removeFromParent();
        this.central = null; this.villainBox = null;
        const next = this.placeVillain(this.stage, -this.villainSink());
        next.feel('content', 99);
        this.villainBox.visible = false;
        this.showPortal(true);
        k.phase = 'arrive'; k.t0 = t;
        this.onKo?.('arrive', this.arriveS);
      }
    } else if (k.phase === 'arrive') {
      const n = this.arriveS;
      const e = Math.min(1, u / n);
      // the first second is just the dark spot on the ground, then it rises slowly with a little rumble
      const rise = Math.max(0, (e * n - 1) / (n - 1));
      const ease = 1 - Math.pow(1 - rise, 3);
      if (box) {
        box.visible = rise > 0;
        box.position.y = -this.villainSink() * (1 - ease);
        box.position.x = Math.sin(u * 30) * 0.025 * (1 - ease);
      }
      if (this.portal) this.portal.scale.setScalar(Math.min(1, u * 1.5) * (1 - Math.max(0, e - 0.85) / 0.15));
      this.onKo?.('arrive', Math.max(0, n - u));
      if (u >= n) {
        this.ko = null;
        if (box) box.position.set(0, 0, 0.3);
        this.showPortal(false);
        const c = this.central;
        if (c) { c.feel('joy', 2.2); c.kick(-0.5); c.hop(0.3); }
        this.onKo?.('appear', 0);
        // more than one beaten during the show (a huge gift): bring the newest one now
        if (this.villainAt !== this.stage) this.placeVillain(this.stage);
      }
    }
  }

  /** How far down the next villain starts, so it is fully hidden under the meadow. */
  villainSink() { return (this.central?.height ?? 1.2) * this.centralScale() * 1.25 + 0.3; }

  showPortal(on) {
    if (on && !this.portal) {
      const g = new THREE.CircleGeometry(1, 40);
      g.rotateX(-Math.PI / 2);
      this.portal = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x4b3566, transparent: true, opacity: 0.55, depthWrite: false }));
      this.portal.position.set(0, groundY(0, 0.3) + 0.015, 0.3);
      this.portal.renderOrder = 1;
      this.scene.add(this.portal);
    }
    if (this.portal) {
      this.portal.visible = on;
      const r = (this.central?.width ?? 0.7) * this.centralScale() * 1.25;
      this.portal.geometry.dispose();
      const g = new THREE.CircleGeometry(r, 40);
      g.rotateX(-Math.PI / 2);
      this.portal.geometry = g;
      this.portal.scale.setScalar(0.01);
    }
  }

  /** Tells the villain how hurt it is (0 = dead, 1 = full HP): it looks worried when it's low. */
  setHp(hp) { this.hp = hp; }

  /** The villain gets a little bigger with each one, and stays easy to see when the field grows. */
  centralScale() {
    const step = Math.max(0, this.stage) % 20;
    return (1.4 + step * 0.034) * (1 + (fieldK - 1) * 0.22);
  }

  /** Pane pixel -> world point on the plane z = planeZ (used to aim sprites at the HTML growth bar).
   *  Never closer than 4 to the camera, so it still works while the spotlight camera is up close. */
  screenToWorld(x, y, planeZ = 1.2, out = new THREE.Vector3()) {
    const p = new THREE.Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5).unproject(this.camera);
    const dir = p.sub(this.camera.position).normalize();
    const d = Math.max(4, (planeZ - this.camera.position.z) / dir.z);
    return out.copy(this.camera.position).addScaledVector(dir, d);
  }

  /** Where flying sprites go when there's no villain (during the K.O. show): pane pixels. */
  setSpriteTarget(x, y) { this.spriteAim = { x, y }; }

  // ---------------------------------------------------------------- spotlight camera
  /** Fly the camera in to one buddy and follow it wherever it wanders (it keeps doing its own thing).
   *  focus(null) flies back out. */
  focus(id) {
    const b = id && this.buddies.get(id);
    this.spot.id = b && !b.leaving ? id : null;
    return !!this.spot.id;
  }

  /** Buddies the spotlight could pick: landed, staying, and not hidden behind the big chibi. */
  spotCandidates() {
    const ck = this.centralScale();
    const out = [];
    for (const [id, b] of this.buddies) {
      const p = b.chibi.root.position;
      if (b.leaving || this.clock - b.born < 2) continue; // not one still dropping in
      if (this.clock - b.lastActive > QUIET_LEAVE_S - 7) continue; // nor one about to leave mid-spotlight
      if (p.z < 0.6 && Math.abs(p.x) < 0.8 * ck + 0.4) continue;
      out.push(id);
    }
    return out;
  }

  /** Mix the normal camera and the spotlight camera (w: 0 = normal, 1 = spotlight). */
  placeCamera() {
    const s = this.spot;
    const e = s.w * s.w * (3 - 2 * s.w);
    const h = this.camHome;
    this.camera.position.lerpVectors(h.pos, s.pos, e);
    this._look = (this._look || new THREE.Vector3()).lerpVectors(h.look, s.look, e);
    this.camera.lookAt(this._look);
  }

  chibiTop() {
    const c = this.central;
    return new THREE.Vector3(0, (c?.height ?? 1) * (c?.root.scale.y ?? 1.4) * 0.8, 0.5);
  }

  /** The middle of the villain's body: where sprites hit. */
  villainCenter(out) {
    const c = this.central;
    return out.set(0, (c?.height ?? 1) * (c?.root.scale.y ?? 1.4) * 0.5 + (this.villainBox?.position.y ?? 0), 0.5);
  }

  // ---------------------------------------------------------------- buddies
  /** Keep a buddy on the island for each recently active viewer (up to 100). */
  syncBuddies(list) {
    for (const u of list) {
      const b = this.buddies.get(u.id);
      if (b) {
        b.nickname = u.nickname;
        if (!b.leaving && u.lv && u.lv !== b.lv) this.relook(u.id, u.lv);
        continue;
      }
      if (this.held.has(u.id)) { this.held.get(u.id).user = u; continue; } // waiting for its welcome card
      if (this.arrivals.some((x) => x.id === u.id)) continue;
      const here = [...this.buddies.values()].filter((x) => !x.leaving);
      if (here.length + this.arrivals.length >= MAX_BUDDIES) {
        // make room only by sending home the buddy that has been quiet the longest, and only if it had its turn
        const quietest = here.reduce((a, x) => (x.lastActive < a.lastActive ? x : a), here[0]);
        if (!quietest || this.clock - quietest.lastActive < MIN_STAY_S) continue;
        this.leave(quietest.id);
      }
      this.arrivals.push(u);
    }
    for (const [id, b] of this.buddies) if (!b.leaving && this.clock - b.lastActive > QUIET_LEAVE_S) this.leave(id);
  }

  /** How many buddies are on (or about to land on) the island. */
  crowd() { return [...this.buddies.values()].filter((b) => !b.leaving).length + this.arrivals.length + this.held.size; }

  /** Keep a viewer's buddy off the island while their welcome card shows. */
  hold(user) {
    if (this.buddies.has(user.id) && !this.buddies.get(user.id).leaving) return false;
    this.arrivals = this.arrivals.filter((x) => x.id !== user.id);
    this.held.set(user.id, { user, since: this.clock });
    return true;
  }

  /** Pick where a held buddy will land, and where that is on screen (pane pixels). */
  landingSpot() {
    const [x, z] = this.freeSpot();
    return { x, z, screen: this.toScreen(new THREE.Vector3(x, groundY(x, z), z)) };
  }

  /** The welcome card is done: the buddy jumps onto the island (at the spot the card picked). */
  release(id, spot) {
    const h = this.held.get(id);
    if (!h) return;
    this.held.delete(id);
    const c = this.arrive(h.user, spot ? [spot.x, spot.z] : null);
    c.hy = 0.9;
    c.hv = 3;
    c.feel('joy', 2);
    this.sprites.burst(new THREE.Vector3(c.root.position.x, 0.5, c.root.position.z), 10, 0.8, false);
  }

  arrive(u, at = null) {
    const lite = this.buddies.size >= LITE_FROM;
    const c = new Chibi(specFor(u.id, { design: u.design, lv: u.lv || 1, lite })); // u.design: their studio design, once accounts exist
    const [x, z] = at || this.freeSpot();
    c.root.position.set(x, 0, z);
    c.root.scale.setScalar(this.buddyScale());
    c.hy = 2.6 * Math.sqrt(fieldK); // plops in from above
    c.speed = 0.7 + Math.random() * 0.35;
    this.scene.add(c.root);
    this.buddies.set(u.id, { id: u.id, chibi: c, nickname: u.nickname, lv: u.lv || 1, lastActive: this.clock, born: this.clock, idleUntil: this.clock + 1.5 + Math.random() * 2, leaving: false });
    return c;
  }

  /** A viewer levelled up: swap in their new look with a little poof. */
  relook(id, lv) {
    const b = this.buddies.get(id);
    if (!b || b.leaving || b.lv === lv) return;
    const old = b.chibi;
    const c = new Chibi(specFor(id, { lv, lite: this.buddies.size >= LITE_FROM }));
    c.root.position.copy(old.root.position);
    c.root.scale.setScalar(this.buddyScale());
    c.yaw = old.yaw;
    this.scene.add(c.root);
    old.dispose();
    b.chibi = c;
    b.lv = lv;
    c.hop(0.45);
    c.feel('joy', 2.2);
    this.sprites.burst(new THREE.Vector3(c.root.position.x, 0.6, c.root.position.z), 14, 0.9, false);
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
    const k = fieldK, ck = this.centralScale();
    for (let i = 0; i < 14; i++) {
      const x = (AREA.xMin + Math.random() * (AREA.xMax - AREA.xMin)) * k;
      const z = (AREA.zMin + Math.random() * (AREA.zMax - AREA.zMin)) * k;
      if (Math.hypot(x, z - 0.3) < 0.75 + 0.55 * ck) continue; // not inside the chibi
      if (z < 0.3 && Math.abs(x) < 0.45 + 0.62 * ck) continue; // not hidden behind it either
      let d = 9;
      for (const b of this.buddies.values()) d = Math.min(d, Math.hypot(b.chibi.root.position.x - x, b.chibi.root.position.z - z));
      if (d > bestD) { bestD = d; best = [x, z]; }
    }
    return best || [AREA.xMax * k * (Math.random() < 0.5 ? -1 : 1), 2 * k];
  }

  // ---------------------------------------------------------------- reactions to game events
  fx(f) {
    const c = this.ko ? null : this.central; // during the K.O. show the villain doesn't react
    const uid = f.user?.id;
    const b = uid && this.buddies.get(uid);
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
          this.queueSprites(Math.min(3, 1 + Math.floor(Math.log10(1 + f.amount))), 1, uid);
        } else if (f.reason === 'comment') {
          this.queueSprites(2, 1, uid);
        } else if (f.reason === 'gift') {
          this.queueSprites(Math.min(24, 6 + Math.floor(f.amount / 500)), 1.3, uid);
        } else {
          this.queueSprites(1, 1, uid);
        }
        break;
      case 'likeShout':
      case 'gift':
      case 'evolve': {
        c?.kick(0.3);
        c?.feel(f.kind === 'gift' ? 'surprised' : 'sad', 1.6); // a big hit: shocked / ouch
        const src = this.spriteSource(uid); // the celebration pops around the viewer who did it
        if (src) this.sprites.burst(src.p, f.kind === 'gift' ? 10 : 16, 1.1, false);
        break;
      }
      case 'share':
      case 'follow':
        c?.kick(0.2);
        c?.feel('surprised', 1.2);
        break;
      case 'levelup':
        if (f.user) this.relook(f.user.id, f.level);
        break;
      default:
        break;
    }
  }

  // like bursts can arrive dozens a second: spread sprites out so it reads as a stream, not a blob
  queueSprites(n, power = 1, id = null) {
    const q = this.spriteQueue;
    const last = q[q.length - 1];
    if (last && last.id === id) { last.n += n; last.power = Math.max(last.power, power); } else q.push({ id, n, power });
    let total = q.reduce((a, x) => a + x.n, 0);
    while (total > 40 && q.length > 1) total -= q.shift().n; // too many waiting: drop the oldest
    if (total > 40) q[0].n = 40;
  }

  /** Where a viewer's sprites pop out: the top of their buddy (also mid-hop: taps make it hop), or the
   *  picture on their welcome card while that shows. Never the big chibi: sprites always come from viewers.
   *  null = their buddy isn't here yet (waiting to land), so those sprites aren't drawn. */
  spriteSource(id) {
    const b = id && this.buddies.get(id);
    if (b && !b.leaving) return { p: b.chibi.headPosition(), power: 0.55, buddy: b };
    const card = id && this.cardSpots.get(id);
    if (card) return { p: this.screenToWorld(card.x, card.y, 2.4), power: 0.7 };
    return null;
  }

  /** The welcome card tells the world where its picture is, so a new viewer's first sprites come from it. */
  setCardSpot(id, xy) { if (xy) this.cardSpots.set(id, xy); else this.cardSpots.delete(id); }

  /** Every buddy on the island with where its head is on screen (for the name tags). */
  onField() {
    const out = [];
    for (const [id, b] of this.buddies) {
      if (b.leaving) continue;
      const p = this.toScreen(b.chibi.headPosition());
      if (p.visible && b.chibi.root.visible) out.push({ id, nickname: b.nickname, lv: b.lv, x: p.x, y: p.y, active: b.lastActive });
    }
    return out;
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
    this.wall = now / 1000;
    const t = this.clock;

    // the villain's resting mood: smug, worried when its HP is low, cackling when nobody is attacking
    const quiet = t - this.lastActive;
    if (!this.ko) this.central?.setBaseMood(this.hp < 0.25 ? 'sad' : quiet > 20 ? 'joy' : quiet > 6 ? 'happy' : 'content');
    this.updateKo(this.wall);
    this.central?.update(dt, t, this.camera, groundY);

    // the spotlight camera: follow the buddy, face-on, a little above its eyes
    const s = this.spot;
    const sb = s.id && this.buddies.get(s.id);
    if (s.id && (!sb || sb.leaving)) s.id = null;
    if (sb) {
      const p = sb.chibi.root.position;
      const h = Math.max(0.3, sb.chibi.headPosition().y);
      const want = this._spotWant || (this._spotWant = new THREE.Vector3());
      want.set(p.x, h * 1.1, p.z + h * 6); // a little above its eyes, close enough to fill a third of the pane
      if (s.w === 0) s.pos.copy(want); else s.pos.lerp(want, Math.min(1, dt * 4));
      want.set(p.x, h * 0.85, p.z); // the buddy sits low in the frame, so its name and numbers fit above it
      if (s.w === 0) s.look.copy(want); else s.look.lerp(want, Math.min(1, dt * 4));
    }
    const sw = s.w;
    s.w = Math.max(0, Math.min(1, s.w + (sb ? dt : -dt) / 0.8));
    if (s.w !== sw || s.w > 0) this.placeCamera();
    // up close, hide the buddies standing between the camera and the one in the spotlight
    const close = sb && s.w > 0.25;
    for (const [id, b] of this.buddies) {
      let show = true;
      if (close && id !== s.id) {
        // anything nearer the camera than the featured buddy and inside the view gets out of the way
        const p = b.chibi.root.position, q = sb.chibi.root.position;
        const dz = p.z - q.z, toCam = this.camera.position.z - p.z;
        show = !(dz > 0.12 && toCam > -0.5 && Math.abs(p.x - this.camera.position.x) < 0.2 * Math.max(0, toCam) + 0.9);
      }
      b.chibi.root.visible = show;
    }

    // release queued sprites at a steady rate, each from the buddy that earned it, aimed at the villain
    // (while there is none, at the HP bar)
    if (this.central && !this.ko) this.villainCenter(this.sprites.target);
    else if (this.spriteAim) this.screenToWorld(this.spriteAim.x, this.spriteAim.y, 1.2, this.sprites.target);
    const q = this.spriteQueue;
    if (q.length) {
      this.spriteAcc = (this.spriteAcc || 0) + dt * 26;
      while (q.length && this.spriteAcc >= 1) {
        const head = q[0];
        const n = Math.min(head.n, Math.floor(this.spriteAcc), 4);
        this.spriteAcc -= n;
        head.n -= n;
        // during the spotlight only the featured viewer's sprites fly (the rest still count, just unseen)
        if (!this.spot.w || head.id === this.spot.id) {
          const src = this.spriteSource(head.id);
          if (src) {
            this.sprites.burst(src.p, n, head.power * src.power);
            src.buddy?.chibi.kick(0.04);
          }
        }
        if (head.n <= 0) q.shift();
      }
    } else this.spriteAcc = 0

    // land waiting buddies one at a time (faster when many are waiting)
    this.arriveAcc = (this.arriveAcc || 0) + dt;
    const gap = this.arrivals.length > 20 ? 0.12 : this.arrivals.length > 5 ? 0.22 : 0.35;
    if (this.arrivals.length && this.arriveAcc > gap) { this.arriveAcc = 0; this.arrive(this.arrivals.shift()); }
    for (const [id, h] of this.held) if (t - h.since > 12) this.release(id); // never strand one

    // the field follows the crowd: grows right away, shrinks only after the crowd stays smaller a while
    const want = fieldFor(this.crowd());
    const f = this.field;
    if (want > f.target) { f.target = want; f.shrinkSince = 0; }
    else if (want < f.target) {
      f.shrinkSince ||= t;
      if (t - f.shrinkSince > 20) { f.target = want; f.shrinkSince = 0; }
    } else f.shrinkSince = 0;
    if (Math.abs(f.k - f.target) > 0.002) {
      f.k += (f.target - f.k) * Math.min(1, dt * 1.4);
      if (Math.abs(f.k - f.target) <= 0.002) f.k = f.target;
      this.applyField(f.k);
    }

    for (const [id, b] of this.buddies) {
      const c = b.chibi;
      if (b.leaving) {
        const k = Math.max(0, (b.goneAt - t) / 0.45);
        c.root.scale.setScalar(this.buddyScale() * k);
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
    // sprites hitting the villain: it flinches, and now and then says ouch
    const got = this.sprites.arrived - (this.lastArrived || 0);
    this.lastArrived = this.sprites.arrived;
    if (got > 0 && this.central && !this.ko) {
      this.central.kick(Math.min(0.12, 0.04 + got * 0.015));
      if (t > (this.nextOuch || 0) && Math.random() < 0.3) { this.central.feel('sad', 0.6); this.nextOuch = t + 3 + Math.random() * 3; }
    }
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
