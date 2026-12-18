// The bunny's body: a procedural 3D rig, worked out live every frame, like Pudding's, but simpler and bunny-shaped.
// It moves in hops: it turns on the ground, crouches a moment, then the whole body flies in a short arc and lands
// with a squash. Its position only changes in the air, so its feet never slide. Ears are springs that lag behind
// the head, the cotton tail wiggles, the head turns to look at things, and the body blends smoothly between poses
// (stand, crouch, sit, beg, lie). It answers to the same brain as Pudding (brain.js), so it has all the same
// behaviours. room3d.js draws this rig with 3D shapes.
//
// World units are about metres, same as world.js: x left to right, y up, z away from you.
import { heightAt, onBox, clampToRoom, CAMERA_POS, clamp, lerp } from './world.js';

const V = (x, y, z) => ({ x, y, z });
const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, k) => V(a.x * k, a.y * k, a.z * k);
const len = (a) => Math.hypot(a.x, a.y, a.z);
const norm = (a) => { const l = len(a) || 1; return V(a.x / l, a.y / l, a.z / l); };
const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const UP = V(0, 1, 0);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const follow = (rate, dt) => 1 - Math.exp(-rate * dt);

// Shapes of each pose, in metres from the spot on the ground under the bunny (f = forward, y = up).
// body: centre and radii (front-back, up-down, side to side); tilt: how far the front dips (radians);
// head: centre; paws: 0 = front paws on the ground, 1 = held up at the chest.
// K scales the whole bunny (the numbers below are for a bunny 1/K as big).
export const K = 1.5;
const RAW = {
  stand: { bf: -0.03, by: 0.16, rf: 0.22, ru: 0.155, rs: 0.175, tilt: 0.12, hf: 0.17, hy: 0.27, paws: 0 },
  crouch: { bf: -0.04, by: 0.13, rf: 0.23, ru: 0.13, rs: 0.18, tilt: 0.22, hf: 0.19, hy: 0.19, paws: 0 },
  sit: { bf: -0.05, by: 0.18, rf: 0.17, ru: 0.195, rs: 0.18, tilt: -0.15, hf: 0.035, hy: 0.39, paws: 0.8 },
  beg: { bf: -0.06, by: 0.2, rf: 0.155, ru: 0.22, rs: 0.17, tilt: -0.4, hf: 0.0, hy: 0.47, paws: 1 },
  lie: { bf: -0.02, by: 0.12, rf: 0.24, ru: 0.12, rs: 0.195, tilt: 0.04, hf: 0.21, hy: 0.15, paws: 0 },
};
const POSES = Object.fromEntries(Object.entries(RAW).map(([k, p]) => [k, Object.fromEntries(Object.entries(p).map(([n, v]) => [n, n === 'tilt' || n === 'paws' ? v : v * K]))]));
export const HEAD_R = 0.15 * K;
export const EAR_LEN = 0.25 * K;
// one hop for each speed the brain asks for: how far, how long in the air, how high, and the pause between hops
const PAD = 0.24, BOWL = 0.38; // how close it gets to the box and the bowl
const HOPS = {
  walk: { dist: 0.2, dur: 0.3, h: 0.06, rest: 0.2 },
  trot: { dist: 0.32, dur: 0.34, h: 0.1, rest: 0.1 },
  run: { dist: 0.5, dur: 0.4, h: 0.15, rest: 0.04 },
};

export function createBunny(world) {
  const pet = {
    pos: { x: -0.3, z: 2.1 }, yaw: -0.5, speed: 0, g: 0,
    goal: null, faceYaw: null, lookAt: null,
    pose: 'stand', mood: 'happy', headDown: 0, perk: 1, wag: 0.3, purr: false, carry: null, pettedBy: null, chomp: 0,
    air: null, // a big jump (onto the box): { from, to, t, dur, peak, y }
    hop: null, // a little travelling hop: { from, to, t, dur, h }
    rest: 0, // time left before the next hop may start
    sq: 0, sqV: 0, t: 0, blink: 0, nextBlink: 2, breath: 0,
    shape: { ...POSES.stand }, head: { yaw: 0, pitch: 0, roll: 0 },
    ears: [], tailWig: 0, rig: null, last: {},
  };
  for (const s of [1, -1]) pet.ears.push({ side: s, tip: null, vel: V(0, 0, 0) });

  const fwd = () => V(Math.cos(pet.yaw), 0, Math.sin(pet.yaw));
  const side = () => V(-Math.sin(pet.yaw), 0, Math.cos(pet.yaw));
  const flying = () => pet.air || pet.hop;

  // ---------------------------------------------------------------- actions the brain uses (same as Pudding's)
  pet.go = (x, z, speed = 'walk', arrive = 0.08) => { pet.goal = { x, z, speed, arrive }; pet.faceYaw = null; };
  pet.stop = () => { pet.goal = null; };
  pet.arrived = () => !pet.goal && !flying();
  pet.faceTo = (x, z) => { pet.faceYaw = Math.atan2(z - pet.pos.z, x - pet.pos.x); };
  pet.faced = () => pet.faceYaw === null || Math.abs(wrap(pet.faceYaw - pet.yaw)) < 0.12;
  pet.onTop = () => pet.g > 0.2;
  pet.jumpTo = (x, z, peak = 0.34) => {
    if (pet.air) return;
    pet.hop = null;
    const y0 = pet.g, y1 = heightAt(world, x, z);
    pet.air = { from: { x: pet.pos.x, z: pet.pos.z, y: y0 }, to: { x, z, y: y1 }, t: -0.14, dur: 0.42 + Math.hypot(x - pet.pos.x, z - pet.pos.z) * 0.25, peak: peak + Math.max(0, y1 - y0), y: y0 };
    pet.yaw = Math.atan2(z - pet.pos.z, x - pet.pos.x);
    pet.goal = null;
  };
  /** Put the bunny somewhere at once, already settled into a pose (dream mode's still start frame). */
  pet.place = (x, z, yaw, pose = 'stand') => {
    Object.assign(pet, { goal: null, faceYaw: null, air: null, hop: null, rest: 0, speed: 0, yaw, pose, sq: 0, sqV: 0, headDown: 0 });
    pet.pos.x = x;
    pet.pos.z = z;
    pet.g = Math.max(heightAt(world, x, z), 0);
    pet.shape = { ...(POSES[pose] || POSES.stand) };
    pet.head = { yaw: 0, pitch: 0, roll: 0 };
    for (const e of pet.ears) { e.tip = null; e.vel = V(0, 0, 0); }
    pet.blink = 0;
    pet.nextBlink = 3;
  };
  pet.emote = (kind) => {
    const h = pet.headPos();
    world.hearts.push({ x: h.x + (Math.random() - 0.5) * 0.1, y: h.y + 0.3, z: h.z, t: 0, kind });
  };
  pet.headPos = () => pet.last.head || V(pet.pos.x, 0.45, pet.pos.z);
  pet.mouth = () => pet.last.mouth || V(pet.pos.x, 0.35, pet.pos.z);

  // ---------------------------------------------------------------- moving: turn on the ground, travel in the air
  const solid = (x, z) => onBox(world, x, z, PAD) || Math.hypot(x - world.bowl.x, z - world.bowl.z) < BOWL;
  function steer(dt) {
    const g = pet.goal;
    if (pet.pose !== 'stand' && pet.pose !== 'crouch') { pet.speed = 0; return; }
    if (!g) {
      pet.speed = 0;
      if (pet.faceYaw !== null) {
        const diff = wrap(pet.faceYaw - pet.yaw);
        pet.yaw += clamp(diff, -3.2 * dt, 3.2 * dt);
        if (Math.abs(diff) < 0.05) pet.faceYaw = null;
      }
      return;
    }
    const dx = g.x - pet.pos.x, dz = g.z - pet.pos.z, dist = Math.hypot(dx, dz);
    if (dist < g.arrive) { pet.goal = null; pet.speed = 0; return; }
    const H = HOPS[g.speed] || HOPS.walk;
    const diff = wrap(Math.atan2(dz, dx) - pet.yaw);
    pet.yaw += clamp(diff, -5 * dt, 5 * dt); // a quick shuffle round on the ground
    pet.speed = H.dist / (H.dur + H.rest); // what the brain reads: average speed while hopping
    pet.rest -= dt;
    if (pet.rest > 0 || Math.abs(diff) > 0.6) return;

    // take the next hop
    const F = fwd(), b = world.box, goalOnBox = onBox(world, g.x, g.z);
    const step = Math.min(H.dist, dist);
    let nx = pet.pos.x + F.x * step, nz = pet.pos.z + F.z * step;
    if (!pet.onTop()) {
      if (onBox(world, nx, nz, PAD)) {
        if (goalOnBox) {
          const tx = clamp(nx + F.x * 0.35, b.x - b.w / 2 + 0.15, b.x + b.w / 2 - 0.15);
          const tz = clamp(nz + F.z * 0.35, b.z - b.d / 2 + 0.12, b.z + b.d / 2 - 0.12);
          pet.jumpTo(tx, tz);
          pet.goal = { ...g, arrive: 0.25 };
          return;
        }
        // hop round it: drop the part of the hop that goes into it
        if (!onBox(world, nx, pet.pos.z, PAD)) nz = pet.pos.z;
        else if (!onBox(world, pet.pos.x, nz, PAD)) nx = pet.pos.x;
        else { nx = pet.pos.x + (Math.random() - 0.5) * 0.1; nz = pet.pos.z - 0.1; }
      }
    } else if (!onBox(world, nx, nz, -0.08)) {
      if (!goalOnBox) {
        const out = clampToRoom(nx + F.x * 0.5, nz + F.z * 0.5, 0.3);
        pet.jumpTo(out.x, out.z, 0.18);
        pet.goal = g;
      } else pet.goal = null;
      return;
    }
    // the bowl is solid
    const bw = world.bowl, bd = Math.hypot(nx - bw.x, nz - bw.z);
    if (bd < BOWL) { nx = bw.x + ((nx - bw.x) / bd) * BOWL; nz = bw.z + ((nz - bw.z) / bd) * BOWL; }
    const c = clampToRoom(nx, nz, 0.33);
    if (Math.hypot(c.x - pet.pos.x, c.z - pet.pos.z) < 0.02 || (!pet.onTop() && solid(c.x, c.z) && !solid(pet.pos.x, pet.pos.z))) {
      pet.goal = null; // stuck against something: give up, the brain picks something else
      return;
    }
    pet.hop = { from: { x: pet.pos.x, z: pet.pos.z }, to: c, t: 0, dur: H.dur, h: H.h, rest: H.rest };
    pet.sq = Math.max(pet.sq, 0.35); // a little crouch to push off
  }
  function hopStep(dt) {
    const h = pet.hop;
    h.t += dt;
    const u = Math.min(1, h.t / h.dur);
    pet.pos.x = lerp(h.from.x, h.to.x, u);
    pet.pos.z = lerp(h.from.z, h.to.z, u);
    pet.lift = h.h * 4 * u * (1 - u);
    if (u >= 1) {
      pet.hop = null;
      pet.lift = 0;
      pet.rest = h.rest;
      pet.sq = Math.max(pet.sq, 0.45 + h.h * 3); // squash on landing
    }
  }
  function fly(dt) {
    const a = pet.air;
    a.t += dt;
    if (a.t < 0) { pet.sq = Math.max(pet.sq, 0.6); return; } // crouch before take-off
    const u = Math.min(1, a.t / a.dur);
    pet.pos.x = lerp(a.from.x, a.to.x, u);
    pet.pos.z = lerp(a.from.z, a.to.z, u);
    a.y = lerp(a.from.y, a.to.y, u) + a.peak * 4 * u * (1 - u);
    pet.sq = -0.3 * Math.sin(u * Math.PI);
    if (u >= 1) { pet.air = null; pet.g = a.to.y; pet.sq = 1; }
  }

  // ---------------------------------------------------------------- update
  pet.update = (dt) => {
    pet.t += dt;
    pet.lift = pet.lift || 0;
    if (pet.air) fly(dt);
    else if (pet.hop) hopStep(dt);
    else steer(dt);
    if (!pet.air) pet.g = lerp(pet.g, Math.max(heightAt(world, pet.pos.x, pet.pos.z), 0), follow(20, dt));

    // blend toward the pose's shape
    const P = POSES[pet.pose] || POSES.stand, S = pet.shape, k = follow(9, dt);
    for (const key in P) S[key] = lerp(S[key], P[key], k);
    // squash and stretch is a spring
    pet.sqV += (-pet.sq * 170 - pet.sqV * 15) * dt;
    pet.sq += pet.sqV * dt;
    // breathing, blinking, chewing
    const sleeping = pet.mood === 'sleepy' && pet.pose === 'lie';
    pet.breath += dt * (sleeping ? 1.5 : pet.mood === 'excited' ? 6 : 3);
    pet.nextBlink -= dt;
    if (pet.nextBlink <= 0) { pet.blink = 0.14; pet.nextBlink = 1.8 + Math.random() * 3.5; }
    pet.blink = Math.max(0, pet.blink - dt);
    if (pet.chomp > 0) pet.chomp -= dt;
    pet.rig = rig(dt);
  };

  // ---------------------------------------------------------------- the rig: where every part is this frame
  function rig(dt) {
    const S = pet.shape, F = fwd(), Sd = side();
    const groundY = pet.air ? pet.air.y : pet.g + (pet.lift || 0);
    const base = V(pet.pos.x, groundY, pet.pos.z);
    // how far through a hop (0 on the ground), for stretching the body and swinging the legs
    const hopU = pet.hop ? Math.min(1, pet.hop.t / pet.hop.dur) : pet.air && pet.air.t > 0 ? Math.min(1, pet.air.t / pet.air.dur) : -1;
    const inAir = hopU >= 0 ? Math.sin(hopU * Math.PI) : 0;
    const sq = pet.sq, breathe = Math.sin(pet.breath) * 0.012;
    // body: squash flattens and widens it, the hop tips it nose-down at take-off and nose-up for landing
    const tilt = S.tilt + (hopU >= 0 ? (0.5 - hopU) * 0.55 : 0) + sq * 0.12;
    const bf = norm(add(mul(F, Math.cos(tilt)), mul(UP, -Math.sin(tilt))));
    const bu = norm(cross(cross(bf, UP), bf)); // up, square to the body
    const ru = S.ru * (1 - sq * 0.16 + breathe) * (1 + inAir * 0.04), rf = S.rf * (1 + sq * 0.07 + inAir * 0.12), rs = S.rs * (1 + sq * 0.09 + breathe);
    const body = { c: add(add(base, mul(F, S.bf)), mul(UP, S.by * (1 - sq * 0.16))), f: bf, u: bu, r: [rf, ru, rs] };

    // head: sits on the front of the body and turns to what it looks at
    const headBase = add(add(base, mul(F, S.hf + pet.headDown * 0.06 * K)), mul(UP, S.hy * (1 - sq * 0.12) - pet.headDown * Math.max(0, S.hy - 0.16 * K)));
    const H = pet.head;
    let wantYaw = 0, wantPitch = 0, wantRoll = 0;
    const target = pet.lookAt === 'camera' ? CAMERA_POS : pet.lookAt;
    if (target) {
      const d = sub(target, headBase);
      wantYaw = clamp(Math.atan2(F.x * d.z - F.z * d.x, F.x * d.x + F.z * d.z), -1.2, 1.2);
      wantPitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.6, 0.45);
    }
    if (pet.headDown > 0.3) wantPitch = -0.8 * pet.headDown;
    if (pet.mood === 'curious') wantRoll = 0.28 * Math.sin(pet.t * 0.7 + 1);
    if (pet.pettedBy) wantRoll = -0.22;
    if (pet.mood === 'sad') wantPitch -= 0.22;
    H.yaw = lerp(H.yaw, wantYaw, follow(6, dt));
    H.pitch = lerp(H.pitch, wantPitch, follow(6, dt));
    H.roll = lerp(H.roll, wantRoll, follow(4, dt));
    const f0 = norm(add(mul(F, Math.cos(H.yaw)), mul(Sd, Math.sin(H.yaw))));
    const s0 = cross(UP, f0); // the head's side, before rolling
    const hfw = norm(add(mul(f0, Math.cos(H.pitch)), mul(UP, Math.sin(H.pitch))));
    const hup0 = norm(cross(hfw, s0));
    const hs = norm(add(mul(s0, Math.cos(H.roll)), mul(hup0, Math.sin(H.roll))));
    const hu = norm(cross(hfw, hs));
    const nod = pet.chomp > 0 ? Math.abs(Math.sin(pet.t * 18)) * 0.02 : 0;
    const head = { c: add(headBase, mul(UP, -nod)), f: hfw, u: hu, s: hs, r: HEAD_R };

    // ears: springs chasing where each ear wants to point (up when perky, back and down when sad or sleepy)
    const perkWant = { excited: 1.1, curious: 1, happy: 0.9, calm: 0.8, shy: 0.5, sleepy: 0.3, sad: 0.15, grumpy: 0.3 }[pet.mood] ?? 0.8;
    pet.perk = lerp(pet.perk, pet.pettedBy ? 0.2 : pet.pose === 'lie' ? Math.min(perkWant, 0.35) : perkWant, follow(3, dt));
    const ears = pet.ears.map((e) => {
      const b = add(add(head.c, mul(hu, HEAD_R * 0.8)), add(mul(hs, e.side * HEAD_R * 0.42), mul(hfw, -HEAD_R * 0.18)));
      const dir = norm(add(add(mul(hu, 0.2 + pet.perk), mul(hs, e.side * (0.12 + (1.1 - pet.perk) * 0.45))), mul(hfw, -0.18 - (1 - pet.perk) * 0.55)));
      const want = add(b, mul(dir, EAR_LEN));
      if (!e.tip) e.tip = want;
      const force = add(mul(sub(want, e.tip), 230), mul(e.vel, -10));
      e.vel = add(e.vel, mul(force, dt));
      e.tip = add(e.tip, mul(e.vel, dt));
      e.tip = add(b, mul(norm(sub(e.tip, b)), EAR_LEN));
      return { base: b, tip: e.tip, side: e.side, u: hu };
    });

    // feet: big back feet flat on the ground, small front paws in front (or held up at the chest)
    const floorY = pet.air ? pet.air.y : pet.g;
    const hipsC = add(body.c, mul(bf, -rf * 0.45));
    const feet = [];
    for (const s of [1, -1]) {
      // back foot: flat under the haunch; in the air it swings out behind
      let p = add(add(base, mul(F, S.bf - 0.02)), mul(Sd, s * rs * 0.62));
      p = V(p.x, floorY + 0.03 * K, p.z);
      if (inAir) p = add(p, add(mul(F, -0.14 * K * inAir), mul(UP, (pet.lift || 0) + 0.04 * K * inAir + (pet.air ? pet.air.y - floorY : 0))));
      feet.push({ kind: 'back', p, f: norm(add(F, mul(UP, inAir * -0.6))), s });
      // front paw
      const ground = V(base.x + F.x * (S.bf + rf * 0.78) + Sd.x * s * 0.06 * K, floorY + 0.025 * K, base.z + F.z * (S.bf + rf * 0.78) + Sd.z * s * 0.06 * K);
      const chest = add(add(body.c, mul(F, rf * 0.8)), add(mul(Sd, s * 0.06 * K), mul(UP, -S.ru * 0.2 + S.paws * 0.06 * K)));
      let q = add(mul(ground, 1 - S.paws), mul(chest, S.paws));
      if (inAir) q = add(add(base, mul(F, S.bf + rf * 0.95 + 0.06 * K * inAir)), add(mul(Sd, s * 0.06 * K), mul(UP, (0.02 + 0.03 * inAir) * K)));
      if (pet.pose === 'beg') q = add(q, mul(UP, 0.015 * K * Math.sin(pet.t * 7 + s)));
      feet.push({ kind: 'front', p: q, f: F, s });
    }

    // haunches: the round thighs low on each side at the back, which give the body its pear shape
    const haunches = [1, -1].map((s) => ({ c: add(add(body.c, mul(bf, -rf * 0.3)), add(mul(Sd, s * rs * 0.5), mul(bu, -ru * 0.38))), f: bf, u: bu, r: [rf * 0.55, ru * 0.55, rs * 0.5] }));
    // the cotton tail, with a little wiggle when happy
    const wagWant = (pet.pettedBy ? 1 : 0) + ({ excited: 1, happy: 0.5, calm: 0.15, curious: 0.3, shy: 0.1, sleepy: 0, sad: 0, grumpy: 0.05 }[pet.mood] ?? 0.3);
    pet.wag = lerp(pet.wag, Math.min(1.2, wagWant), follow(2, dt));
    const wig = Math.sin(pet.t * 16) * pet.wag * 0.018 * K;
    const tail = add(add(body.c, mul(bf, -rf * 0.98)), add(mul(bu, ru * 0.15), mul(Sd, wig)));

    if (pet.carry) {
      const m = add(add(head.c, mul(hfw, HEAD_R * 1.15)), mul(hu, -HEAD_R * 0.6));
      pet.carry.x = m.x; pet.carry.y = m.y; pet.carry.z = m.z;
    }
    const fr = { F, S: Sd, base, hips: hipsC, chest: add(body.c, mul(bf, rf * 0.5)) };
    pet.last = { fr, head: head.c, mouth: add(add(head.c, mul(hfw, HEAD_R * 0.9)), mul(hu, -HEAD_R * 0.4)) };
    return { body, haunches, head, ears, feet, tail, shadow: { x: pet.pos.x, z: pet.pos.z, y: pet.g, r: 0.26 * K, lift: groundY - pet.g } };
  }
  pet.rig = rig(0);

  /** Is the screen point (sx, sy) on the bunny? */
  pet.hit = (cam, sx, sy) => {
    const r = pet.rig;
    if (!r) return false;
    const b = cam.p(r.body.c.x, r.body.c.y, r.body.c.z), h = cam.p(r.head.c.x, r.head.c.y, r.head.c.z);
    return Math.hypot(sx - b.x, sy - b.y) < Math.max(r.body.r[0], r.body.r[1]) * b.s * 1.1 || Math.hypot(sx - h.x, sy - h.y) < HEAD_R * h.s * 1.2;
  };
  return pet;
}
