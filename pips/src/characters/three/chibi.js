// Procedural 3D chibis in the style of austin's sheets: soft mochi bodies, brown ink outlines,
// pink cheeks. Each character is built from a "design" (see parts.js): one body, color, ears,
// head-top, eyes, mouth, markings, arms, feet and extra. Built from code, so new ones cost nothing.
import * as THREE from 'three';
import { toon, inked, blobShadow, shadeOf, INK } from './toon.js';
import { Face } from './face.js';
import { PALETTE, normalize, buddyDesign, villainLook } from './parts.js';

// ---------------------------------------------------------------- palette
export const COLORS = {
  cream: 0xfff1cf, butter: 0xffe7a8, peach: 0xffe0c8, pink: 0xfcd8dc, mint: 0xd5efd8,
  sky: 0xd6ecf7, lilac: 0xe6dcf6, cocoa: 0xc39a74,
  innerPink: 0xf7b8b0, beak: 0xf2b54e, gold: 0xffcf4d, leaf: 0x9fd07a,
};

// ---------------------------------------------------------------- geometry helpers
function resample(raw, n) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < raw.length; i++) {
    const d = Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    seg.push(d);
    total += d;
  }
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k <= n; k++) {
    const target = (k / n) * total;
    while (i < seg.length - 1 && acc + seg[i] < target) acc += seg[i++];
    const t = seg[i] ? Math.min(1, (target - acc) / seg[i]) : 0;
    const a = raw[i], b = raw[i + 1];
    out.push(new THREE.Vector2(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
  }
  return out;
}

/** Mochi silhouette: flat-ish bottom, widest low down, round dome on top. Bottom at y=0, top at y=h. */
function bodyProfile({ w = 0.64, h = 1, belly = 0.38, bottom = 0.5, top = 0.92 }, n = 40) {
  const raw = [];
  const hb = h * belly, ht = h - hb, N = 240;
  for (let i = 0; i <= N; i++) {
    const t = -Math.PI / 2 + (i / N) * Math.PI;
    const c = Math.max(0, Math.cos(t));
    raw.push([i === 0 || i === N ? 0 : w * Math.pow(c, t < 0 ? bottom : top), t < 0 ? hb * (1 + Math.sin(t)) : hb + ht * Math.sin(t)]);
  }
  return resample(raw, n);
}

/** Body radius at a height, from a profile. */
function radiusAt(profile, y) {
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1], b = profile[i];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
  }
  return 0;
}
/** Height of the top of the head at a sideways offset x. */
function topAt(profile, x) {
  for (let i = profile.length - 1; i > 0; i--) {
    const a = profile[i], b = profile[i - 1];
    if (b.x >= x) return a.y + ((x - a.x) / (b.x - a.x || 1)) * (b.y - a.y);
  }
  return profile[profile.length - 1].y;
}

/** Teardrop / leaf / ear shape. a < 1 puts the bulge near the base (pointy tip); b < 1 makes it fuller. */
function petal({ w = 0.1, h = 0.3, a = 0.75, b = 1, depth = 0.6, segs = 18 }) {
  const pts = [];
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(new THREE.Vector2(i === 0 || i === n ? 0 : w * Math.pow(Math.sin(Math.PI * Math.pow(t, a)), b), h * t));
  }
  const g = new THREE.LatheGeometry(pts, segs);
  g.scale(1, 1, depth);
  return g;
}

function ellipsoid(r, sx = 1, sy = 1, sz = 1, ws = 24, hs = 16) {
  const g = new THREE.SphereGeometry(r, ws, hs);
  g.scale(sx, sy, sz);
  return g;
}

/** The front of a body as its own thin shell, with a flat front-on projection for the face sticker. */
function facePatch(geo, cy, size, lift) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const idx = geo.index ? geo.index.array : null;
  const count = idx ? idx.length : pos.count;
  const P = [], N = [], U = [];
  for (let i = 0; i < count; i += 3) {
    const v = idx ? [idx[i], idx[i + 1], idx[i + 2]] : [i, i + 1, i + 2];
    const nz = (nor.getZ(v[0]) + nor.getZ(v[1]) + nor.getZ(v[2])) / 3;
    if (nz < 0.15) continue;
    if (!v.some((k) => Math.abs(pos.getX(k)) < size * 0.6 && Math.abs(pos.getY(k) - cy) < size * 0.6)) continue;
    for (const k of v) {
      const nx = nor.getX(k), ny = nor.getY(k), nzk = nor.getZ(k);
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
      P.push(x + nx * lift, y + ny * lift, z + nzk * lift);
      N.push(nx, ny, nzk);
      U.push(0.5 + x / size, 0.5 + (y - cy) / size);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

function tube(points, r) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, 20, r, 10, false);
}

// ---------------------------------------------------------------- body shapes
// Base silhouettes. "fuzz" bodies get wool scallops, fluffy fur or a spiky mane pressed into the
// sides and back, while the face stays smooth for the face sticker.
const BODIES = {
  mochi: { w: 0.56, h: 1, belly: 0.42, bottom: 0.6, top: 1 },
  chubby: { w: 0.66, h: 0.9, belly: 0.36, bottom: 0.5, top: 0.92 },
  bean: { w: 0.5, h: 1.12, belly: 0.42, bottom: 0.62, top: 1.05 },
  blob: { w: 0.7, h: 0.8, belly: 0.34, bottom: 0.42, top: 0.9 },
  wool: { w: 0.52, h: 0.96, belly: 0.42, bottom: 0.6, top: 0.95, fuzz: 'wool' },
  fluff: { w: 0.55, h: 1, belly: 0.42, bottom: 0.62, top: 1, fuzz: 'fluff' },
  mane: { w: 0.52, h: 0.96, belly: 0.42, bottom: 0.6, top: 0.95, fuzz: 'mane' },
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function fuzz(geo, kind, h) {
  const pos = geo.attributes.position;
  const c = h * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(x, z); // 0 = straight ahead
    const lat = Math.atan2(y - c, r);
    const front = r < 1e-4 ? 0 : Math.cos(a);
    let d = 0;
    if (kind === 'wool') {
      const bump = Math.sqrt((0.5 + 0.5 * Math.cos(a * 12)) * (0.5 + 0.5 * Math.cos(lat * 10)));
      d = 0.06 * bump * Math.max(smooth(0.8, 0.42, front), smooth(0.62 * h, 0.82 * h, y));
    } else if (kind === 'fluff') {
      const bump = (0.5 + 0.5 * Math.cos(a * 16 + lat * 3)) * (0.5 + 0.5 * Math.cos(lat * 14 + a * 2));
      d = 0.032 * bump * Math.max(0.3, smooth(0.85, 0.5, front));
    } else if (kind === 'mane') {
      const spike = (0.5 + 0.5 * Math.cos(a * 8)) * (0.5 + 0.5 * Math.cos(lat * 10));
      d = 0.12 * Math.pow(spike, 2.2) * smooth(0.82, 0.45, front);
    }
    d *= smooth(0.03, 0.16, y); // keep the bottom flat so it sits on the ground
    const dx = x, dy = y - c, dz = z;
    const len = Math.hypot(dx, dy, dz) || 1;
    pos.setXYZ(i, x + (dx / len) * d, y + (dy / len) * d, z + (dz / len) * d);
  }
  weldNormals(geo);
}

/** Smooth normals across the lathe seam and the poles, so the ink outline has no cracks. */
function weldNormals(geo) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const key = (i) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const sum = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const s = sum.get(k) || [0, 0, 0];
    s[0] += nor.getX(i); s[1] += nor.getY(i); s[2] += nor.getZ(i);
    sum.set(k, s);
  }
  for (let i = 0; i < pos.count; i++) {
    const s = sum.get(key(i));
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    nor.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
  }
}

/** A tube that gets thinner toward its tip (horns, curls). */
function taperTube(points, r0, r1, segs = 24, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, segs, r0, radial, false);
  const pos = g.attributes.position;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c);
    const k = 1 + (r1 / r0 - 1) * (i / segs);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(k).add(c);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  return g;
}

const lum = (hex) => (((hex >> 16) & 255) * 0.3 + ((hex >> 8) & 255) * 0.59 + (hex & 255) * 0.11) / 255;
const lighten = (hex, k) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), k).getHex();
const darken = (hex, k) => shadeOf(hex, k).getHex();
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

const PART = { comb: 0xe8553f, horn: 0xeac27e, bull: 0xdcaa74, antler: 0xa87d58, gills: 0xf29a8e, leaf: 0x8fcf6b, spiky: 0xffe39a, bow: 0xf7a7bd };

/**
 * A viewer's buddy: their own studio design once accounts exist, otherwise the look for their level
 * (same id, same chibi). lite: a lighter build for big crowds.
 */
export function specFor(id, { design, lv = 1, lite = false } = {}) {
  return { design: design ? normalize(design) : buddyDesign(id, lv), ink: 0.034, segs: lite ? 24 : 32, faceSize: lite ? 128 : 256 };
}

/** A design shown up close (studio, profile pictures): smoother and with a sharper face. */
export const closeupSpec = (design) => ({ design: normalize(design), ink: 0.026, segs: 48, faceSize: 512 });

/** The villain in the middle for a defeat count (0 Grumble ... 19 King Grumpus, then round 2). */
export function centralSpec(index) {
  const v = villainLook(index);
  return { design: v.design, villain: true, tint: v.tint, detail: v.face || null, accessory: v.acc || null, cape: v.cape, ink: 0.024, segs: 48, faceSize: 512, hero: true, stage: v.step };
}

// darker horns for villains
const VILLAIN_PART = { horn: 0x6a5577, bull: 0x6a5577, antler: 0x7a6286 };

// ---------------------------------------------------------------- the character
export class Chibi {
  constructor(spec) {
    this.spec = spec;
    this.root = new THREE.Group(); // where it stands and which way it faces
    this.lift = new THREE.Group(); // hop height
    this.squash = new THREE.Group(); // squash and stretch, pivot on the ground
    this.root.add(this.lift);
    this.lift.add(this.squash);
    this.ears = [];
    this.disposables = [];
    this.build();
    if (this.headTop == null) {
      this.root.updateMatrixWorld(true);
      this.headTop = new THREE.Box3().setFromObject(this.squash).max.y;
    }
    this.shadow = blobShadow(this.width * 1.05);
    this.shadow.position.y = 0.01;
    this.root.add(this.shadow);
    // motion state
    this.phase = Math.random() * 10;
    this.sq = 0; this.sqv = 0;
    this.hy = 0; this.hv = 0;
    this.yaw = 0; this.yawTarget = 0;
    this.target = null;
    this.walking = false;
    this.speed = 0.9;
    this.nextBlink = 1 + Math.random() * 3;
    this.blinkUntil = 0;
    this.moodUntil = 0;
    this.baseMood = this.baseMood || 'happy';
    this.mood = this.baseMood;
    this.face?.set(this.mood);
    this.clock = 0;
  }

  build() {
    const s = this.spec;
    const ink = s.ink ?? 0.03;
    const add = (geo, color, { pos, rot, ink: k = ink, parent = this.squash } = {}) => {
      const m = inked(geo, toon(color), k);
      if (pos) m.position.set(...pos);
      if (rot) m.rotation.set(...rot);
      parent.add(m);
      this.disposables.push(geo);
      return m;
    };
    if (s.kind === 'egg') return this.buildEgg(add, ink);

    const d = (this.design = normalize(s.design));
    const bp = BODIES[d.body];
    const body = s.tint ?? PALETTE[d.color].hex;
    const PARTS = s.villain ? { ...PART, ...VILLAIN_PART } : PART;
    const dark = lum(body) < 0.8;
    const accent = dark ? 0xfff1d6 : lighten(body, 0.62);
    const inner = dark ? lighten(body, 0.45) : COLORS.innerPink;
    const { w, h } = bp;
    this.width = w;
    this.height = h;

    // body
    const prof = bodyProfile(bp, bp.fuzz ? 84 : 44);
    const bodyGeo = new THREE.LatheGeometry(prof, bp.fuzz ? 72 : s.segs || 40);
    if (bp.fuzz) fuzz(bodyGeo, bp.fuzz, h);
    add(bodyGeo, body);
    const wool = bp.fuzz === 'wool' ? 0.04 : 0;

    // face sticker on the front of the body
    const faceCy = h * 0.45;
    const faceSize = w * 1.7;
    const eyeY = 0.16;
    const beak = d.mouth === 'beak' || d.mouth === 'wattle';
    this.face = new Face({
      size: s.faceSize || 256,
      mouth: beak ? 'none' : d.mouth,
      eyes: d.eyes,
      mark: d.mark === 'none' ? null : { type: d.mark, color: css(accent) },
      eyeGap: 0.42,
      eyeY,
      villain: !!s.villain,
      detail: s.detail,
      cheek: s.villain ? '#ee8fa8' : undefined,
    });
    if (s.villain) this.baseMood = 'content';
    const fp = facePatch(bodyGeo, faceCy, faceSize, 0.004);
    const faceMesh = new THREE.Mesh(fp, toon(0xffffff, { decal: this.face.texture }));
    faceMesh.renderOrder = 2;
    this.squash.add(faceMesh);
    this.disposables.push(fp);

    // arms (or wings) on the sides
    const armY = h * 0.34;
    if (d.arms !== 'none') {
      const wing = dark ? darken(body, 0.25) : darken(body, 0.12);
      for (const side of [-1, 1]) {
        const r = radiusAt(prof, armY) + wool;
        if (d.arms === 'wings') add(ellipsoid(0.14, 0.55, 1.05, 0.8), wing, { pos: [side * (r - 0.02), armY + 0.02, 0.02], rot: [0, 0, side * 0.9] });
        else {
          const k = d.arms === 'tiny' ? 0.72 : 1;
          add(ellipsoid(0.13 * k, 0.72, 1, 0.78), body, { pos: [side * (r - 0.015), armY - (1 - k) * 0.05, 0.05], rot: [0, 0, side * 0.55] });
        }
      }
    }

    // feet
    const fx = w * 0.4, fz = w * 0.64;
    for (const side of [-1, 1]) {
      if (d.feet === 'nubs') add(ellipsoid(0.115, 1.05, 0.55, 1.25), body, { pos: [side * fx, 0.045, fz] });
      else if (d.feet === 'paws') add(ellipsoid(0.13, 1, 0.62, 1.12), dark ? body : lighten(body, 0.2), { pos: [side * fx, 0.05, fz] });
      else if (d.feet === 'bird') {
        for (const k of [-1, 0, 1]) add(ellipsoid(0.048, 0.8, 0.55, 1.7), COLORS.beak, { pos: [side * fx + k * 0.05, 0.03, fz + 0.02 - Math.abs(k) * 0.015], rot: [0, k * 0.45, 0], ink: ink * 0.8 });
      }
    }

    // beak (and a rooster's wattle)
    if (beak) {
      const by = faceCy + (eyeY - 0.14) * faceSize * 0.5;
      const bz = radiusAt(prof, by);
      const g = new THREE.ConeGeometry(0.062, 0.1, 20);
      g.rotateX(Math.PI / 2);
      add(g, COLORS.beak, { pos: [0, by, bz + 0.03], rot: [0.25, 0, 0] });
      if (d.mouth === 'wattle') add(ellipsoid(0.034, 0.85, 1.35, 0.7), PART.comb, { pos: [0, by - 0.075, bz + 0.012] });
    }

    // ears and horns
    const top = (x) => topAt(prof, x);
    const pair = (geo, innerGeo, { x, y, z = -0.01, tilt, color = body, innerColor = inner }) => {
      if (innerGeo) this.disposables.push(innerGeo);
      for (const side of [-1, 1]) {
        const e = add(geo, color, { pos: [side * x, y, z], rot: [0, 0, -side * tilt] });
        if (innerGeo) {
          const m = new THREE.Mesh(innerGeo, toon(innerColor));
          m.position.set(0, 0.03, 0.035);
          e.add(m);
        }
        this.ears.push({ mesh: e, side, tilt });
      }
    };
    const horns = (points, r0, r1, color) => {
      for (const side of [-1, 1]) {
        const pts = points.map(([x, y, z]) => [side * x, y, z]);
        const m = add(taperTube(pts, r0, r1), color);
        add(ellipsoid(r1 * 1.05), color, { pos: pts[pts.length - 1] });
        this.ears.push({ mesh: m, side, tilt: 0 });
      }
    };
    const sideAt = (y) => radiusAt(prof, y);
    switch (d.ears) {
      case 'bunny':
        pair(petal({ w: 0.12, h: 0.44, a: 1, b: 0.6, depth: 0.5 }), petal({ w: 0.065, h: 0.32, a: 1, b: 0.6, depth: 0.4 }), { x: w * 0.36, y: top(w * 0.36) - 0.06, tilt: 0.34 });
        break;
      case 'tall':
        pair(petal({ w: 0.11, h: 0.62, a: 1, b: 0.55, depth: 0.5 }), petal({ w: 0.06, h: 0.46, a: 1, b: 0.55, depth: 0.4 }), { x: w * 0.32, y: top(w * 0.32) - 0.06, tilt: 0.22 });
        break;
      case 'fox':
        pair(petal({ w: 0.2, h: 0.42, a: 0.6, b: 1, depth: 0.5 }), petal({ w: 0.12, h: 0.28, a: 0.6, b: 1, depth: 0.4 }), { x: w * 0.5, y: top(w * 0.5) - 0.06, tilt: 0.5, innerColor: dark ? accent : 0xfff8e8 });
        break;
      case 'cat':
        pair(petal({ w: 0.18, h: 0.3, a: 0.55, b: 1.1, depth: 0.55 }), petal({ w: 0.1, h: 0.19, a: 0.55, b: 1.1, depth: 0.45 }), { x: w * 0.52, y: top(w * 0.52) - 0.06, tilt: 0.38 });
        break;
      case 'bear':
      case 'mouse': {
        const big = d.ears === 'mouse';
        const r = big ? 0.2 : 0.16;
        const x = w * (big ? 0.6 : 0.55);
        for (const side of [-1, 1]) {
          const e = add(ellipsoid(r, 1, 1, 0.6), body, { pos: [side * x, top(x) - (big ? 0.0 : 0.03), -0.02] });
          const ig = ellipsoid(r * 0.58, 1, 1, 0.5);
          this.disposables.push(ig);
          const m = new THREE.Mesh(ig, toon(inner));
          m.position.set(0, 0, r * 0.38);
          e.add(m);
          this.ears.push({ mesh: e, side, tilt: 0 });
        }
        break;
      }
      case 'lop':
        pair(petal({ w: 0.12, h: 0.4, a: 1, b: 0.62, depth: 0.5 }), petal({ w: 0.065, h: 0.28, a: 1, b: 0.62, depth: 0.4 }), { x: w * 0.55, y: top(w * 0.55) - 0.02, z: 0.02, tilt: 2.55 });
        break;
      case 'wide': {
        const y = h * 0.8;
        pair(petal({ w: 0.16, h: 0.38, a: 0.65, b: 1, depth: 0.5 }), petal({ w: 0.095, h: 0.26, a: 0.65, b: 1, depth: 0.4 }), { x: sideAt(y) - 0.06, y, tilt: 1.2 });
        break;
      }
      case 'sheep': {
        const y = h * 0.68;
        pair(petal({ w: 0.075, h: 0.2, a: 0.8, b: 0.9, depth: 0.5 }), null, { x: sideAt(y) + wool - 0.03, y, z: 0.03, tilt: 1.95, color: darken(body, 0.45) });
        break;
      }
      case 'horns': {
        const x = w * 0.3, y = top(x) - 0.05;
        horns([[x, y, 0], [x + 0.03, y + 0.12, -0.01], [x + 0.08, y + 0.21, -0.03], [x + 0.07, y + 0.28, -0.05]], 0.055, 0.016, PARTS.horn);
        break;
      }
      case 'ram': {
        const cx = w * 0.78 + wool, cy = h * 0.68;
        const pts = [];
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          const phi = Math.PI * 0.95 - t * 1.65 * Math.PI;
          const rho = 0.17 * (1 - 0.62 * t);
          pts.push([cx + Math.cos(phi) * rho, cy + Math.sin(phi) * rho, 0.06 + t * 0.03]);
        }
        horns(pts, 0.068, 0.032, PARTS.horn);
        break;
      }
      case 'bull': {
        const x = w * 0.42, y = top(x) - 0.05;
        horns([[x, y, 0], [x + 0.17, y + 0.05, 0], [x + 0.27, y + 0.15, 0], [x + 0.28, y + 0.28, -0.02]], 0.065, 0.02, PARTS.bull);
        break;
      }
      case 'antlers':
        for (const side of [-1, 1]) {
          const x = w * 0.4;
          const g = new THREE.Group();
          g.position.set(side * x, top(x) - 0.05, -0.02);
          this.squash.add(g);
          const r = 0.04;
          const beams = [
            [[0, 0, 0], [side * 0.06, 0.15, 0], [side * 0.18, 0.29, 0], [side * 0.31, 0.35, 0]],
            [[side * 0.08, 0.17, 0], [side * 0.06, 0.3, 0.01], [side * 0.03, 0.4, 0.01]],
            [[side * 0.2, 0.3, 0], [side * 0.24, 0.4, 0], [side * 0.23, 0.5, 0]],
          ];
          for (const b of beams) {
            add(tube(b, r), PARTS.antler, { parent: g });
            add(ellipsoid(r * 1.05), PARTS.antler, { parent: g, pos: b[b.length - 1] });
          }
          this.ears.push({ mesh: g, side, tilt: 0 });
        }
        break;
      case 'gills': {
        const y = h * 0.62;
        for (const side of [-1, 1]) {
          [[0.3, 0.1, 0.3], [0.95, 0, 0.26], [1.6, -0.1, 0.22]].forEach(([tilt, dy, len]) => {
            const m = add(petal({ w: 0.055, h: len, a: 0.85, b: 0.8, depth: 0.55 }), PART.gills, { pos: [side * (sideAt(y + dy) - 0.05), y + dy, -0.02], rot: [0, 0, -side * tilt] });
            this.ears.push({ mesh: m, side, tilt });
          });
        }
        break;
      }
      default:
        break;
    }

    // what sits on top of the head
    switch (d.top) {
      case 'tuft':
        for (const r of [-0.5, 0, 0.5]) add(petal({ w: 0.055, h: r ? 0.15 : 0.19, a: 0.7, depth: 0.6 }), body, { pos: [r * 0.06, h - 0.04, 0.03], rot: [0.2, 0, r] });
        break;
      case 'trio':
        for (const r of [-1, 0, 1]) add(petal({ w: 0.05, h: r ? 0.12 : 0.15, a: 1, b: 0.55, depth: 0.7 }), body, { pos: [r * 0.065, h - 0.035, 0.02], rot: [0.1, 0, -r * 0.5] });
        break;
      case 'sprout':
        for (const side of [-1, 1]) {
          const leaf = add(petal({ w: 0.11, h: 0.29, a: 0.8, b: 0.9, depth: 0.55 }), body, { pos: [side * 0.04, h - 0.04, 0], rot: [0, 0, -side * 0.68] });
          this.ears.push({ mesh: leaf, side, tilt: 0.7 });
        }
        break;
      case 'seedling': {
        const stem = new THREE.CylinderGeometry(0.018, 0.022, 0.1, 10);
        add(stem, PART.leaf, { pos: [0, h + 0.02, 0] });
        for (const side of [-1, 1]) {
          const leaf = add(petal({ w: 0.085, h: 0.2, a: 0.8, b: 0.9, depth: 0.45 }), PART.leaf, { pos: [0, h + 0.06, 0], rot: [0.15, 0, -side * 1.12] });
          this.ears.push({ mesh: leaf, side, tilt: 1.1 });
        }
        break;
      }
      case 'comb':
        // a red fan facing forward, like the rooster on austin's sheet
        [[-0.075, 0.17, 0.55], [0, 0.23, 0], [0.075, 0.18, -0.55]].forEach(([x, len, tilt]) => {
          add(petal({ w: 0.075, h: len, a: 0.9, b: 0.7, depth: 0.45 }), PART.comb, { pos: [x * 0.8, h - 0.05, 0.02], rot: [0.1, 0, tilt] });
        });
        break;
      case 'crest':
        add(petal({ w: 0.09, h: 0.32, a: 0.8, depth: 0.55 }), body, { pos: [0, h - 0.05, 0.03], rot: [-0.35, 0, -0.32] });
        add(petal({ w: 0.07, h: 0.22, a: 0.8, depth: 0.55 }), body, { pos: [0.03, h - 0.05, 0.02], rot: [-0.2, 0, 0.5] });
        break;
      case 'spiky': {
        const color = lum(body) > 0.9 && d.color !== 'snow' ? PART.spiky : lighten(body, 0.3);
        for (let i = 0; i < 7; i++) {
          const g = new THREE.Group();
          g.position.y = h - 0.07;
          g.rotation.y = (i / 7) * Math.PI * 2 + 0.2;
          this.squash.add(g);
          add(petal({ w: 0.075, h: 0.2, a: 0.6, depth: 0.55 }), color, { parent: g, pos: [0, 0, 0.13], rot: [0.75, 0, 0] });
        }
        add(petal({ w: 0.08, h: 0.24, a: 0.6, depth: 0.6 }), color, { pos: [0, h - 0.06, 0.02], rot: [0.1, 0, -0.15] });
        break;
      }
      case 'fringe': {
        // a hair cap that follows the head, with pointy bangs over the forehead
        const color = dark ? lighten(body, 0.25) : lighten(body, 0.38);
        const cut = h * 0.64;
        const pts = prof.filter((p) => p.y >= cut).map((p) => new THREE.Vector2(p.x * 1.045 + 0.005, p.y + 0.012));
        const cap = new THREE.LatheGeometry(pts, 64);
        const pos = cap.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) > pts[0].y + 0.001) continue;
          const ang = Math.atan2(pos.getX(i), pos.getZ(i));
          const front = Math.max(0, Math.cos(ang));
          const swoop = 0.5 + 0.5 * Math.sin(ang + 0.6); // longer on one side
          pos.setY(i, pos.getY(i) - front * (0.05 + 0.07 * swoop) * Math.pow(Math.abs(Math.sin(ang * 4.5)), 0.6));
        }
        weldNormals(cap);
        const m = inked(cap, toon(color, { side: THREE.DoubleSide }), ink);
        this.squash.add(m);
        this.disposables.push(cap);
        // ink line along the bangs (the outline trick only draws the silhouette)
        const rim = [];
        for (let i = 0; i < 64; i++) rim.push(new THREE.Vector3().fromBufferAttribute(pos, i * pts.length).multiplyScalar(1.004));
        const line = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 192, ink * 0.42, 6, true);
        this.squash.add(new THREE.Mesh(line, toon(INK, { shade: INK, rim: 0 })));
        this.disposables.push(line);
        add(petal({ w: 0.07, h: 0.2, a: 0.7, depth: 0.55 }), color, { pos: [0.03, h - 0.01, 0], rot: [-0.25, 0, -0.45] });
        add(petal({ w: 0.055, h: 0.15, a: 0.7, depth: 0.55 }), color, { pos: [-0.04, h - 0.01, -0.02], rot: [-0.3, 0, 0.5] });
        break;
      }
      default:
        break;
    }

    // extras (and the central chibi's growth rewards)
    const acc = s.accessory || d.extra;
    if (acc === 'flower' || acc === 'bloom') {
      const bloom = acc === 'bloom';
      const fx = bloom ? 0 : w * 0.42;
      this.flower(add, [fx, bloom ? h + 0.2 : top(fx) + 0.02, bloom ? 0.02 : 0.08], bloom ? 2.1 : 1.15);
    } else if (acc === 'leaf') {
      add(petal({ w: 0.08, h: 0.22, a: 0.8, depth: 0.35 }), COLORS.leaf, { pos: [-w * 0.42, top(w * 0.42) - 0.02, 0.05], rot: [0.1, 0, 0.9] });
    } else if (acc === 'bow') {
      const bx = w * 0.46, by = top(bx) - 0.02;
      for (const side of [-1, 1]) add(petal({ w: 0.075, h: 0.15, a: 1, b: 0.7, depth: 0.5 }), PART.bow, { pos: [bx, by, 0.08], rot: [0, 0, -side * 1.35] });
      add(ellipsoid(0.04), PART.bow, { pos: [bx, by, 0.09] });
    } else if (acc === 'crown') {
      this.crown(add, h);
      this.cape(add, prof, h, s.cape ?? 0xc8475a);
    } else if (acc === 'cape') {
      this.cape(add, prof, h, s.cape ?? 0xc8475a);
    } else if (acc === 'spikes') {
      // a row of little spikes down the back
      const col = darken(body, 0.3);
      for (let i = 0; i < 4; i++) {
        const y = h * (0.86 - i * 0.19), r = radiusAt(prof, y);
        const k = 1 - i * 0.12;
        add(new THREE.ConeGeometry(0.075 * k, 0.2 * k, 14), col, { pos: [0, y, -r + 0.03], rot: [-1.05 - i * 0.12, 0, 0] });
      }
    } else if (acc === 'witch') {
      // a floppy witch hat
      const g = new THREE.Group();
      g.position.set(0, h - 0.07, -0.02);
      g.rotation.z = 0.12;
      this.squash.add(g);
      const hat = 0x5a3f7e;
      add(new THREE.CylinderGeometry(w * 0.82, w * 0.82, 0.035, 40), hat, { parent: g });
      const cone = new THREE.ConeGeometry(w * 0.45, 0.62, 32, 1, true);
      cone.translate(0, 0.31, 0);
      add(cone, hat, { parent: g, rot: [0, 0, 0.18] });
      add(new THREE.CylinderGeometry(w * 0.47, w * 0.47, 0.07, 32, 1, true), 0xf2c14e, { parent: g, pos: [0, 0.06, 0] });
      this.ears.push({ mesh: g, side: 0, tilt: 0 });
    } else if (acc === 'shell') {
      this.shell(add, w, h);
    }
  }

  // a short cape over the back, open at the front
  cape(add, prof, h, color) {
    const y0 = h * 0.08, y1 = h * 0.66;
    const r0 = radiusAt(prof, y0) + 0.06, r1 = radiusAt(prof, y1) + 0.025;
    const geo = new THREE.CylinderGeometry(r1, r0, y1 - y0, 40, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    const m = inked(geo, toon(color, { side: THREE.DoubleSide }), this.spec.ink);
    m.position.y = (y0 + y1) / 2;
    this.squash.add(m);
    this.disposables.push(geo);
    // a tall collar standing up behind the head, so the cape shows from the front too
    for (const side of [-1, 1]) {
      const r = radiusAt(prof, h * 0.62);
      add(petal({ w: 0.2, h: 0.42, a: 0.9, b: 0.7, depth: 0.25 }), color, { pos: [side * r * 0.62, h * 0.6, -r * 0.62], rot: [-0.35, side * 0.6, -side * 0.55] });
    }
  }

  flower(add, pos, k = 1) {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.rotation.set(0.5, 0, 0.25);
    g.scale.setScalar(k);
    this.squash.add(g);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(ellipsoid(0.055, 1, 1, 0.55), 0xf7b6c2, { parent: g, pos: [Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0], ink: 0.02 });
    }
    add(ellipsoid(0.045, 1, 1, 0.7), COLORS.gold, { parent: g, pos: [0, 0, 0.02], ink: 0.02 });
  }

  crown(add, h) {
    const g = new THREE.Group();
    g.position.set(0, h - 0.08, -0.02);
    g.rotation.z = -0.12;
    g.scale.setScalar(1.45);
    this.squash.add(g);
    const ring = new THREE.CylinderGeometry(0.2, 0.22, 0.12, 32, 1, true);
    add(ring, COLORS.gold, { parent: g, pos: [0, 0.06, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const spike = new THREE.ConeGeometry(0.05, 0.12, 12);
      add(spike, COLORS.gold, { parent: g, pos: [Math.sin(a) * 0.19, 0.17, Math.cos(a) * 0.19] });
      add(ellipsoid(0.026), 0xf59ab0, { parent: g, pos: [Math.sin(a) * 0.19, 0.24, Math.cos(a) * 0.19], ink: 0.015 });
    }
    this.ears.push({ mesh: g, side: 0, tilt: 0 });
  }

  // half an eggshell worn like a hat, with a zigzag edge
  shell(add, w, h) {
    const pts = [];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(new THREE.Vector2(i === n ? 0 : w * 0.62 * Math.cos((t * Math.PI) / 2), 0.38 * Math.sin((t * Math.PI) / 2)));
    }
    const g = new THREE.LatheGeometry(pts, 36);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0.001) {
        const ang = Math.atan2(pos.getX(i), pos.getZ(i));
        pos.setY(i, Math.sign(Math.sin(ang * 9)) * 0.035);
      }
    }
    g.computeVertexNormals();
    const m = inked(g, toon(0xfff8ea, { side: THREE.DoubleSide }), this.spec.ink);
    m.position.set(0.04, h - 0.2, -0.02);
    m.rotation.z = -0.22;
    this.squash.add(m);
    this.disposables.push(g);
    this.ears.push({ mesh: m, side: 0, tilt: 0 });
  }

  buildEgg(add, ink) {
    const prof = bodyProfile({ w: 0.6, h: 1.18, belly: 0.42, bottom: 0.78, top: 1.25 }, 44);
    this.width = 0.6;
    this.height = 1.18;
    const geo = new THREE.LatheGeometry(prof, 48);
    // pastel spots painted in the egg's own wrap-around texture
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 512, 256);
    const spots = [[60, 70, '#f7b6c2'], [180, 150, '#b9e4c9'], [300, 60, '#d6c5f0'], [420, 160, '#bfe4f2'], [470, 70, '#ffd98a'], [130, 210, '#ffd98a'], [380, 225, '#f7b6c2'], [240, 110, '#bfe4f2']];
    for (const [x, y, col] of spots) {
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, 26, 22, 0, 0, Math.PI * 2);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    const egg = inked(geo, toon(0xfff6e2, { map: tex }), ink);
    this.squash.add(egg);
    this.disposables.push(geo, tex);
    this.face = new Face({ size: 512, mouth: true, eyeGap: 0.28, eyeY: 0.02 });
    const fp = facePatch(geo, 0.48, 0.95, 0.004);
    const fm = new THREE.Mesh(fp, toon(0xffffff, { decal: this.face.texture }));
    fm.renderOrder = 2;
    this.squash.add(fm);
    this.disposables.push(fp);
    this.headTop = 1.2;
    this.baseMood = 'content';
  }

  // ---------------------------------------------------------------- behaviour
  /** Squish down (positive) or stretch up (negative), then spring back. */
  kick(amount = 0.12) {
    // a squish that is already deep barely gets deeper, so a flood of taps can't flatten the chibi
    const room = Math.max(0, 1 - Math.abs(this.sq) / 0.12);
    this.sqv = Math.max(-3.2, Math.min(3.2, this.sqv + amount * 11 * room));
  }

  hop(height = 0.35) {
    if (this.hy > 0.02) return; // already in the air: don't keep it floating
    this.hv = Math.sqrt(2 * 22 * height);
    this.kick(-0.12);
  }

  walkTo(x, z) { this.target = new THREE.Vector2(x, z); }

  /** Show a mood for a while, then fall back to the resting mood. */
  feel(mood, seconds = 1.6) {
    this.mood = mood;
    this.moodUntil = this.clock + seconds;
    this.face?.set(mood);
  }

  setBaseMood(mood) {
    if (this.baseMood === mood) return;
    this.baseMood = mood;
    if (!(this.moodUntil > this.clock)) { this.mood = mood; this.face?.set(mood); }
  }

  update(dt, t, camera, groundY = () => 0) {
    this.clock = t;
    // mood timers and blinking
    if (this.moodUntil && t > this.moodUntil) { this.moodUntil = 0; this.mood = this.baseMood; this.face?.set(this.mood); }
    if (this.face && (this.mood === 'happy' || this.mood === 'surprised')) {
      if (t > this.nextBlink) { this.face.set(this.mood, true); this.blinkUntil = t + 0.12; this.nextBlink = t + 2.2 + Math.random() * 3.5; }
      else if (this.blinkUntil && t > this.blinkUntil) { this.blinkUntil = 0; this.face.set(this.mood, false); }
    }

    // squash spring (semi-implicit Euler, stable at 60fps)
    this.sqv += (-130 * this.sq - 10 * this.sqv) * dt;
    this.sq = Math.max(-0.16, Math.min(0.14, this.sq + this.sqv * dt));
    const breathe = Math.sin(t * 2.3 + this.phase) * 0.018;
    const s = this.sq + breathe;
    this.squash.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5);

    // hopping
    if (this.hy > 0 || this.hv > 0) {
      this.hv -= 22 * dt;
      this.hy += this.hv * dt;
      if (this.hy <= 0) { this.hy = 0; this.hv = 0; this.kick(0.2); }
    }

    // walking
    const p = this.root.position;
    this.walking = false;
    if (this.target) {
      const dx = this.target.x - p.x, dz = this.target.y - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.04) this.target = null;
      else {
        const step = Math.min(d, this.speed * dt);
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
        this.yawTarget = Math.atan2(dx, dz);
        this.walking = true;
      }
    }
    if (!this.walking && camera) this.yawTarget = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
    let dy = this.yawTarget - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, dt * 7);
    this.root.rotation.y = this.yaw;
    p.y = groundY(p.x, p.z);

    // waddle while walking, a little bounce in the step
    const w = this.walking ? 1 : 0;
    this.squash.rotation.z += (Math.sin(t * 13 + this.phase) * 0.1 * w - this.squash.rotation.z) * Math.min(1, dt * 12);
    this.lift.position.y = this.hy + Math.abs(Math.sin(t * 13 + this.phase)) * 0.035 * w;

    // ears flop a little after hops
    for (const e of this.ears) e.mesh.rotation.x = -this.sqv * 0.02;

    // shadow shrinks while in the air
    const k = 1 / (1 + this.lift.position.y * 1.8);
    this.shadow.scale.setScalar(k);
    this.shadow.material.opacity = k;
  }

  /** World position of the top of the head (for name tags). */
  headPosition(target = new THREE.Vector3()) {
    target.set(0, (this.headTop ?? 1.2) * this.squash.scale.y + this.lift.position.y + 0.12, 0);
    return this.root.localToWorld(target);
  }

  dispose() {
    this.root.removeFromParent();
    for (const d of this.disposables) d.dispose();
    this.face?.dispose();
    this.shadow.geometry.dispose();
  }
}
