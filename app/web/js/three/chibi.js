// Procedural 3D chibis in the style of austin's sheet: soft mochi bodies, brown ink outlines,
// pink cheeks. Every viewer gets their own buddy, picked from their id so it never changes.
// Built from code, so new buddies cost nothing to make.
import * as THREE from 'three';
import { toon, inked, blobShadow } from './toon.js';
import { Face } from './face.js';

// ---------------------------------------------------------------- palette
export const COLORS = {
  cream: 0xfff1cf, butter: 0xffe7a8, peach: 0xffe0c8, pink: 0xfcd8dc, mint: 0xd5efd8,
  sky: 0xd6ecf7, lilac: 0xe6dcf6, cocoa: 0xc39a74,
  innerPink: 0xf7b8b0, beak: 0xf2b54e, gold: 0xffcf4d, leaf: 0x9fd07a,
};
const TINTS = ['cream', 'cream', 'cream', 'butter', 'peach', 'pink', 'mint', 'sky', 'lilac'];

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

// ---------------------------------------------------------------- species
// Modelled on austin's sheet (fox-eared puff, antlered owl, chick, sprout blob, bunny-birds) plus a few extras.
export const SPECIES = {
  sprout: { body: { w: 0.66, h: 0.9, belly: 0.36, bottom: 0.5, top: 0.92 }, top: 'sprout', mouth: true },
  fox: { body: { w: 0.55, h: 1, belly: 0.42, bottom: 0.6 }, top: 'fox', mouth: true, feet: 'body' },
  owl: { body: { w: 0.56, h: 1, belly: 0.42, bottom: 0.6 }, top: 'antlers', mask: true, color: 'cocoa', mouth: true, feet: 'cocoa' },
  chick: { body: { w: 0.53, h: 1.02, belly: 0.42, bottom: 0.62, top: 1 }, top: 'crest', beak: true, feet: 'beak', wings: true, mouth: false },
  bunbird: { body: { w: 0.54, h: 1, belly: 0.42, bottom: 0.6 }, top: 'bunny', beak: true, feet: 'innerPink', wings: true, mouth: false },
  bunny: { body: { w: 0.54, h: 1, belly: 0.42, bottom: 0.6 }, top: 'longbunny', mouth: true, feet: 'body' },
  bear: { body: { w: 0.57, h: 0.98, belly: 0.42, bottom: 0.58 }, top: 'bear', mouth: true, feet: 'body' },
  cat: { body: { w: 0.55, h: 0.98, belly: 0.42, bottom: 0.6 }, top: 'cat', mouth: true, feet: 'body' },
};
export const SPECIES_NAMES = Object.keys(SPECIES);

function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
function rng(seed) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A viewer's buddy: same id, same buddy, every stream. */
export function specFor(id) {
  const r = rng(hash(id));
  const kind = SPECIES_NAMES[Math.floor(r() * SPECIES_NAMES.length)];
  const base = SPECIES[kind];
  const tint = base.color || TINTS[Math.floor(r() * TINTS.length)];
  const extras = ['none', 'none', 'none', 'flower', 'leaf', 'bow'];
  return { kind, tint, accessory: extras[Math.floor(r() * extras.length)], ink: 0.034, segs: 32, faceSize: 256 };
}

/** The central chibi for a growth stage (0 egg ... 5 grand). Placeholder growth: austin's call later. */
export function centralSpec(stage) {
  if (stage <= 0) return { kind: 'egg', tint: 'cream', ink: 0.022, segs: 48, faceSize: 512 };
  const acc = ['shell', null, 'feet', 'bloom', 'crown'][Math.min(4, stage - 1)];
  return { kind: 'sprout', tint: 'cream', accessory: acc, ink: 0.022, segs: 48, faceSize: 512, hero: true, stage };
}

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
    const sp = s.kind === 'egg' ? null : SPECIES[s.kind];
    const ink = s.ink ?? 0.03;
    const body = COLORS[sp?.color || s.tint] ?? COLORS.cream;
    const add = (geo, color, { pos, rot, ink: k = ink, parent = this.squash } = {}) => {
      const m = inked(geo, toon(color), k);
      if (pos) m.position.set(...pos);
      if (rot) m.rotation.set(...rot);
      parent.add(m);
      this.disposables.push(geo);
      return m;
    };

    if (s.kind === 'egg') return this.buildEgg(add, ink);

    const prof = bodyProfile(sp.body, s.segs ? 44 : 40);
    const { w, h } = { w: sp.body.w, h: sp.body.h };
    this.width = w;
    this.height = h;
    const bodyGeo = new THREE.LatheGeometry(prof, s.segs || 40);
    add(bodyGeo, body);

    // face sticker on the front of the body
    const faceCy = h * 0.45;
    const faceSize = w * 1.7;
    this.face = new Face({
      size: s.faceSize || 256,
      mouth: sp.mouth !== false,
      mask: sp.mask ? '#fff1cf' : null,
      eyeGap: sp.top === 'sprout' ? 0.36 : 0.34,
      eyeY: 0.1,
    });
    const fp = facePatch(bodyGeo, faceCy, faceSize, 0.004);
    const faceMesh = new THREE.Mesh(fp, toon(0xffffff, { decal: this.face.texture }));
    faceMesh.renderOrder = 2;
    this.squash.add(faceMesh);
    this.disposables.push(fp);

    // little arms (or wing nubs) on the sides
    const armY = h * 0.34;
    for (const side of [-1, 1]) {
      const r = radiusAt(prof, armY);
      if (sp.wings) add(ellipsoid(0.14, 0.55, 1.05, 0.8), body, { pos: [side * (r - 0.02), armY + 0.02, 0.02], rot: [0, 0, side * 0.9] });
      else add(ellipsoid(0.13, 0.72, 1, 0.78), body, { pos: [side * (r - 0.015), armY, 0.05], rot: [0, 0, side * 0.55] });
    }

    // feet
    const footColor = sp.feet === 'body' ? body : sp.feet ? COLORS[sp.feet] : null;
    if (footColor || s.accessory === 'feet') {
      for (const side of [-1, 1]) add(ellipsoid(0.115, 1.05, 0.55, 1.25), footColor ?? body, { pos: [side * w * 0.4, 0.045, w * 0.66] });
    }

    // beak
    if (sp.beak) {
      const by = faceCy + (0.1 - 0.17) * faceSize * 0.5;
      const bz = radiusAt(prof, by);
      const g = new THREE.ConeGeometry(0.07, 0.11, 20);
      g.rotateX(Math.PI / 2);
      add(g, COLORS.beak, { pos: [0, by, bz + 0.035], rot: [0.25, 0, 0] });
    }

    // what sits on top of the head
    const top = (x) => topAt(prof, x);
    const earPair = (geo, inner, x, tilt, color = body, innerColor = COLORS.innerPink) => {
      for (const side of [-1, 1]) {
        const e = add(geo, color, { pos: [side * x, top(x) - 0.06, -0.01], rot: [0, 0, -side * tilt] });
        if (inner) {
          this.disposables.push(inner);
          const m = new THREE.Mesh(inner, toon(innerColor));
          m.position.set(0, 0.03, 0.035);
          e.add(m);
        }
        this.ears.push({ mesh: e, side, tilt });
      }
    };
    switch (sp.top) {
      case 'sprout':
        for (const side of [-1, 1]) {
          const leaf = add(petal({ w: 0.11, h: 0.29, a: 0.8, b: 0.9, depth: 0.55 }), body, { pos: [side * 0.04, h - 0.04, 0], rot: [0, 0, -side * 0.68] });
          this.ears.push({ mesh: leaf, side, tilt: 0.7 });
        }
        break;
      case 'fox':
        earPair(petal({ w: 0.2, h: 0.44, a: 0.6, b: 1, depth: 0.5 }), petal({ w: 0.12, h: 0.3, a: 0.6, b: 1, depth: 0.4 }), w * 0.5, 0.5, body, 0xfff8e8);
        for (const r of [-0.5, 0, 0.5]) add(petal({ w: 0.05, h: 0.17, a: 0.7, depth: 0.6 }), body, { pos: [r * 0.06, h - 0.04, 0.04], rot: [0.2, 0, r] });
        break;
      case 'cat':
        earPair(petal({ w: 0.18, h: 0.3, a: 0.55, b: 1.1, depth: 0.55 }), petal({ w: 0.1, h: 0.19, a: 0.55, b: 1.1, depth: 0.45 }), w * 0.52, 0.38);
        break;
      case 'bunny':
        earPair(petal({ w: 0.12, h: 0.46, a: 1, b: 0.6, depth: 0.5 }), petal({ w: 0.065, h: 0.33, a: 1, b: 0.6, depth: 0.4 }), w * 0.36, 0.36);
        break;
      case 'longbunny':
        earPair(petal({ w: 0.11, h: 0.62, a: 1, b: 0.55, depth: 0.5 }), petal({ w: 0.06, h: 0.46, a: 1, b: 0.55, depth: 0.4 }), w * 0.32, 0.22);
        break;
      case 'bear':
        for (const side of [-1, 1]) {
          const x = w * 0.55;
          const e = add(ellipsoid(0.16, 1, 1, 0.65), body, { pos: [side * x, top(x) - 0.03, -0.02] });
          const ig = ellipsoid(0.09, 1, 1, 0.5);
          this.disposables.push(ig);
          const inner = new THREE.Mesh(ig, toon(COLORS.innerPink));
          inner.position.set(0, 0, 0.06);
          e.add(inner);
          this.ears.push({ mesh: e, side, tilt: 0 });
        }
        break;
      case 'crest':
        add(petal({ w: 0.09, h: 0.32, a: 0.8, depth: 0.55 }), body, { pos: [0, h - 0.05, 0.03], rot: [-0.35, 0, -0.32] });
        add(petal({ w: 0.07, h: 0.22, a: 0.8, depth: 0.55 }), body, { pos: [0.03, h - 0.05, 0.02], rot: [-0.2, 0, 0.5] });
        break;
      case 'antlers': {
        const antler = 0xa87d58;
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
            add(tube(b, r), antler, { parent: g });
            add(ellipsoid(r * 1.05), antler, { parent: g, pos: b[b.length - 1] });
          }
          this.ears.push({ mesh: g, side, tilt: 0 });
        }
        break;
      }
      default:
        break;
    }

    // accessories
    if (s.accessory === 'flower' || s.accessory === 'bloom') {
      const fx = s.accessory === 'bloom' ? 0 : w * 0.42;
      const fy = s.accessory === 'bloom' ? h + 0.2 : top(fx) + 0.02;
      this.flower(add, [fx, fy, s.accessory === 'bloom' ? 0.02 : 0.08], s.accessory === 'bloom' ? 2.1 : 1.15);
    } else if (s.accessory === 'leaf') {
      add(petal({ w: 0.08, h: 0.22, a: 0.8, depth: 0.35 }), COLORS.leaf, { pos: [-w * 0.42, top(w * 0.42) - 0.02, 0.05], rot: [0.1, 0, 0.9] });
    } else if (s.accessory === 'bow') {
      const bx = w * 0.46, by = top(bx) - 0.02;
      for (const side of [-1, 1]) add(petal({ w: 0.075, h: 0.15, a: 1, b: 0.7, depth: 0.5 }), 0xf7a7bd, { pos: [bx, by, 0.08], rot: [0, 0, -side * 1.35] });
      add(ellipsoid(0.04), 0xf7a7bd, { pos: [bx, by, 0.09] });
    } else if (s.accessory === 'crown') {
      this.crown(add, h);
    } else if (s.accessory === 'shell') {
      this.shell(add, w, h);
    }
    this.headTop = h + (sp.top === 'longbunny' ? 0.5 : sp.top === 'antlers' ? 0.4 : 0.25);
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
