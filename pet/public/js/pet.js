// The pet: a 3D skeleton (body, head, ears, tail, four legs) drawn with flat 2D shapes, one piece at a time,
// far pieces first. Nothing here is a canned animation. Every frame the body works out where it should be:
//   - feet stay planted on the ground and step only when the body has moved too far from them (so it never skates)
//   - ears and tail are springs that lag behind and settle (so they flop and wag on their own)
//   - the head turns to look at whatever it's interested in, and the face shows its mood
//   - poses (stand, sit, lie, beg, crouch) just move the hips, chest and feet targets; the legs work out the rest
// The behaviour code (brain.js) only says where to go, what to look at, which pose and which mood.
import { heightAt, onBox, clampToRoom, CAMERA_POS, INK, clamp, lerp, shadow, ROOM } from './world.js';

const V = (x, y, z) => ({ x, y, z });
const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, k) => V(a.x * k, a.y * k, a.z * k);
const len = (a) => Math.hypot(a.x, a.y, a.z);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const mix = (a, b, t) => V(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
const UP = V(0, 1, 0);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => t * t * (3 - 2 * t);
const follow = (rate, dt) => 1 - Math.exp(-rate * dt); // framerate-independent "move this much of the way"

const C = { fur: '#fff4e4', shade: '#f1dcc2', inner: '#f6a7b8', blush: 'rgba(244, 130, 155, .45)', nose: '#e98395', collar: '#e2574c', bell: '#f2c14e', tip: '#ffffff' };

// height of the hips and chest above the ground, and of the head above the chest, per pose
const POSES = {
  stand: { hips: 0.27, chest: 0.29, head: 0.21 },
  crouch: { hips: 0.24, chest: 0.16, head: 0.12 },
  sit: { hips: 0.11, chest: 0.31, head: 0.22 },
  beg: { hips: 0.1, chest: 0.4, head: 0.24 },
  lie: { hips: 0.1, chest: 0.1, head: 0.13 },
};
export const MOODS = ['happy', 'excited', 'curious', 'sleepy', 'sad', 'shy', 'grumpy', 'calm'];
const SPEEDS = { walk: 0.55, trot: 0.95, run: 1.65 };
const LEGS = [
  { front: true, side: 1 }, { front: true, side: -1 }, { front: false, side: 1 }, { front: false, side: -1 },
];
const R = 0.21; // head radius

export function createPet(world) {
  const pet = {
    pos: { x: -0.3, z: 2.1 }, yaw: -0.5, speed: 0, g: 0,
    goal: null, // { x, z, speed: walk|trot|run, arrive }
    faceYaw: null, // turn in place to this heading
    lookAt: null, // a world point to look at, or 'camera'
    pose: 'stand', mood: 'happy', headDown: 0, wag: 0.3, perk: 1, purr: false, carry: null, pettedBy: null,
    air: null, sq: 0, sqV: 0, t: 0, blink: 0, nextBlink: 2, breath: 0, chomp: 0,
    hipsH: 0.27, chestH: 0.29, headH: 0.21, head: { yaw: 0, pitch: 0, roll: 0 },
    feet: [], ears: [], tail: [],
    debug: false, last: {},
  };

  // ---------------------------------------------------------------- the body frame
  const fwd = () => V(Math.cos(pet.yaw), 0, Math.sin(pet.yaw));
  const side = () => V(-Math.sin(pet.yaw), 0, Math.cos(pet.yaw));
  function frame() {
    const F = fwd(), S = side();
    const base = V(pet.pos.x, pet.g + (pet.air ? pet.air.y - pet.g : 0), pet.pos.z);
    const hips = add(add(base, mul(F, -0.17)), mul(UP, pet.hipsH));
    const chest = add(add(base, mul(F, 0.15)), mul(UP, pet.chestH));
    return { F, S, base, hips, chest };
  }
  function anchorOf(i, fr) {
    const L = LEGS[i];
    return L.front
      ? add(add(fr.chest, mul(fr.F, 0.05)), add(mul(fr.S, 0.11 * L.side), mul(UP, -0.09)))
      : add(add(fr.hips, mul(fr.F, -0.02)), add(mul(fr.S, 0.12 * L.side), mul(UP, -0.07)));
  }
  /** Where foot i would like to stand right now. */
  function homeOf(i, fr) {
    const L = LEGS[i], { F, S, chest, hips } = fr;
    let p;
    if (pet.pose === 'sit' || pet.pose === 'beg') {
      p = L.front ? add(add(chest, mul(F, 0.07)), mul(S, 0.09 * L.side)) : add(add(hips, mul(F, 0.14)), mul(S, 0.14 * L.side));
    } else if (pet.pose === 'lie') {
      p = L.front ? add(add(chest, mul(F, 0.27)), mul(S, 0.08 * L.side)) : add(add(hips, mul(F, 0.05)), mul(S, 0.17 * L.side));
    } else {
      const a = anchorOf(i, fr);
      p = add(a, mul(F, clamp(pet.speed, -1, 2) * 0.1));
    }
    return V(p.x, heightAt(world, p.x, p.z), p.z);
  }

  // start standing
  {
    const fr = frame();
    for (let i = 0; i < 4; i++) pet.feet.push({ pos: homeOf(i, fr), step: null, idle: 0 });
    for (const s of [1, -1]) pet.ears.push({ side: s, tip: null, vel: V(0, 0, 0) });
    for (let i = 0; i < 7; i++) pet.tail.push(add(frame().hips, mul(fwd(), -0.17 - i * 0.06)));
  }

  // ---------------------------------------------------------------- actions the brain uses
  pet.go = (x, z, speed = 'walk', arrive = 0.08) => { pet.goal = { x, z, speed, arrive }; pet.faceYaw = null; };
  pet.stop = () => { pet.goal = null; };
  /** Put the pet somewhere at once (dream mode starts every session from the same spot). */
  pet.place = (x, z, yaw) => {
    Object.assign(pet, { goal: null, faceYaw: null, air: null, speed: 0, yaw });
    pet.pos.x = x;
    pet.pos.z = z;
    pet.g = Math.max(heightAt(world, x, z), 0);
    const fr = frame();
    pet.feet.forEach((f, i) => { f.pos = homeOf(i, fr); f.step = null; });
  };
  pet.arrived = () => !pet.goal && !pet.air;
  pet.faceTo = (x, z) => { pet.faceYaw = Math.atan2(z - pet.pos.z, x - pet.pos.x); };
  pet.faced = () => pet.faceYaw === null || Math.abs(wrap(pet.faceYaw - pet.yaw)) < 0.12;
  pet.onTop = () => pet.g > 0.2;
  pet.jumpTo = (x, z, peak = 0.32) => {
    if (pet.air) return;
    const y0 = pet.g, y1 = heightAt(world, x, z);
    pet.air = { from: { x: pet.pos.x, z: pet.pos.z, y: y0 }, to: { x, z, y: y1 }, t: -0.13, dur: 0.42 + Math.hypot(x - pet.pos.x, z - pet.pos.z) * 0.25, peak: peak + Math.max(0, y1 - y0), y: y0 };
    pet.yaw = Math.atan2(z - pet.pos.z, x - pet.pos.x);
    pet.goal = null;
  };
  pet.emote = (kind) => {
    const h = pet.last.head || V(pet.pos.x, 0.6, pet.pos.z);
    world.hearts.push({ x: h.x + (Math.random() - 0.5) * 0.1, y: h.y + 0.24, z: h.z, t: 0, kind });
  };
  pet.mouth = () => pet.last.mouth || V(pet.pos.x, 0.4, pet.pos.z);
  pet.headPos = () => pet.last.head || V(pet.pos.x, 0.6, pet.pos.z);

  // ---------------------------------------------------------------- moving
  function steer(dt) {
    const g = pet.goal;
    let targetSpeed = 0;
    if (g) {
      const dx = g.x - pet.pos.x, dz = g.z - pet.pos.z, dist = Math.hypot(dx, dz);
      if (dist < g.arrive) { pet.goal = null; }
      else {
        const want = Math.atan2(dz, dx), diff = wrap(want - pet.yaw);
        const rate = 3.2 + pet.speed * 1.5;
        pet.yaw += clamp(diff, -rate * dt, rate * dt);
        targetSpeed = SPEEDS[g.speed] * clamp(dist / 0.5, 0.25, 1) * clamp(1 - Math.abs(diff) / 1.8, 0.12, 1);
      }
    } else if (pet.faceYaw !== null) {
      const diff = wrap(pet.faceYaw - pet.yaw);
      pet.yaw += clamp(diff, -3 * dt, 3 * dt);
      if (Math.abs(diff) < 0.05) pet.faceYaw = null;
    }
    if (pet.pose !== 'stand') targetSpeed = 0;
    const acc = targetSpeed > pet.speed ? 2.6 : 5;
    pet.speed += clamp(targetSpeed - pet.speed, -acc * dt, acc * dt);
    if (Math.abs(pet.speed) < 0.001) return;

    const F = fwd();
    let nx = pet.pos.x + F.x * pet.speed * dt, nz = pet.pos.z + F.z * pet.speed * dt;
    const goalOnBox = g && onBox(world, g.x, g.z);
    const b = world.box;
    if (!pet.onTop()) {
      if (onBox(world, nx, nz, 0.17)) {
        if (goalOnBox) {
          // hop up onto the box
          const tx = clamp(nx + F.x * 0.4, b.x - b.w / 2 + 0.15, b.x + b.w / 2 - 0.15);
          const tz = clamp(nz + F.z * 0.4, b.z - b.d / 2 + 0.12, b.z + b.d / 2 - 0.12);
          pet.jumpTo(tx, tz);
          pet.goal = { ...g, arrive: 0.25 };
          return;
        }
        // slide round it: drop the part of the move that goes into it
        if (!onBox(world, nx, pet.pos.z, 0.17)) nz = pet.pos.z;
        else if (!onBox(world, pet.pos.x, nz, 0.17)) nx = pet.pos.x;
        else { nx = pet.pos.x; nz = pet.pos.z; }
      }
    } else if (!onBox(world, nx, nz, -0.08)) {
      if (g && !goalOnBox) {
        // hop down off the box toward where it's going
        const out = clampToRoom(nx + F.x * 0.55, nz + F.z * 0.55, 0.3);
        pet.jumpTo(out.x, out.z, 0.18);
        pet.goal = g;
      }
      pet.speed = 0;
      return;
    }
    // the bowl is solid too
    const bw = world.bowl, bd = Math.hypot(nx - bw.x, nz - bw.z);
    if (bd < 0.3) { nx = bw.x + ((nx - bw.x) / bd) * 0.3; nz = bw.z + ((nz - bw.z) / bd) * 0.3; }
    const c = clampToRoom(nx, nz, 0.28);
    pet.pos.x = c.x;
    pet.pos.z = c.z;
  }

  function fly(dt) {
    const a = pet.air;
    a.t += dt;
    if (a.t < 0) { pet.sq = Math.max(pet.sq, 0.6); return; } // crouch before take-off
    const u = Math.min(1, a.t / a.dur);
    pet.pos.x = lerp(a.from.x, a.to.x, u);
    pet.pos.z = lerp(a.from.z, a.to.z, u);
    a.y = lerp(a.from.y, a.to.y, u) + a.peak * 4 * u * (1 - u);
    pet.sq = -0.35 * Math.sin(u * Math.PI); // stretch in the air
    if (u >= 1) {
      pet.air = null;
      pet.g = a.to.y;
      pet.sq = 1; // squash on landing
      const fr = frame();
      pet.feet.forEach((f, i) => { f.pos = homeOf(i, fr); f.step = null; });
    }
  }

  // ---------------------------------------------------------------- feet
  function feet(dt, fr) {
    const moving = Math.abs(pet.speed) > 0.05 || pet.faceYaw !== null || (pet.goal && !pet.air);
    const stride = 0.11 + Math.abs(pet.speed) * 0.05;
    const dur = clamp(0.24 - Math.abs(pet.speed) * 0.07, 0.11, 0.24);
    pet.feet.forEach((f, i) => {
      const L = LEGS[i];
      if (pet.air) {
        const a = anchorOf(i, fr);
        f.pos = mix(f.pos, add(add(a, mul(UP, -0.15)), mul(fr.F, L.front ? 0.08 : -0.1)), follow(18, dt));
        f.step = null;
        return;
      }
      if (pet.pose === 'beg' && L.front) {
        // front paws up by its chest, waving a little
        const p = add(add(fr.chest, mul(fr.F, 0.13)), add(mul(fr.S, 0.08 * L.side), mul(UP, 0.03 + 0.02 * Math.sin(pet.t * 7 + i))));
        f.pos = mix(f.pos, p, follow(12, dt));
        f.step = null;
        return;
      }
      const home = homeOf(i, fr);
      if (pet.pose !== 'stand') {
        // sitting and lying: the feet glide into place
        f.pos = mix(f.pos, home, follow(9, dt));
        f.step = null;
        return;
      }
      if (f.step) {
        f.step.t += dt / f.step.dur;
        const u = Math.min(1, f.step.t);
        const p = mix(f.step.from, f.step.to, ease(u));
        f.pos = V(p.x, p.y + Math.sin(u * Math.PI) * (0.05 + Math.abs(pet.speed) * 0.03), p.z);
        if (u >= 1) { f.pos = f.step.to; f.step = null; f.idle = 0; }
        return;
      }
      const d = Math.hypot(f.pos.x - home.x, f.pos.z - home.z) + Math.abs(f.pos.y - home.y) * 3;
      f.idle = d > 0.025 ? f.idle + dt : 0;
      // trot: diagonal pairs (front-left + back-right, front-right + back-left) take turns
      const pair = i === 0 || i === 3 ? [1, 2] : [0, 3];
      const otherBusy = pair.some((j) => pet.feet[j].step);
      if (!otherBusy && (d > stride || (!moving && f.idle > 0.35))) {
        const lead = mul(fwd(), pet.speed * dur * 0.6);
        const to = add(home, lead);
        f.step = { from: f.pos, to: V(to.x, heightAt(world, to.x, to.z), to.z), t: 0, dur };
      }
    });
  }

  // ---------------------------------------------------------------- update
  pet.update = (dt, pointerWorld) => {
    pet.t += dt;
    if (pet.air) fly(dt); else steer(dt);
    if (!pet.air) {
      const wantG = Math.max(heightAt(world, pet.pos.x, pet.pos.z), 0);
      pet.g = lerp(pet.g, wantG, follow(20, dt));
    }
    const P = POSES[pet.pose] || POSES.stand;
    const bob = pet.pose === 'stand' ? Math.abs(Math.sin(pet.t * 9)) * Math.min(1, Math.abs(pet.speed)) * 0.02 : 0;
    pet.hipsH = lerp(pet.hipsH, P.hips + bob, follow(8, dt));
    pet.chestH = lerp(pet.chestH, P.chest + bob, follow(8, dt));
    pet.headH = lerp(pet.headH, P.head, follow(8, dt));
    // squash and stretch is a spring
    pet.sqV += (-pet.sq * 160 - pet.sqV * 14) * dt;
    pet.sq += pet.sqV * dt;
    // breathing, blinking
    const sleeping = pet.mood === 'sleepy' && pet.pose === 'lie';
    pet.breath += dt * (sleeping ? 1.6 : pet.mood === 'excited' ? 6 : 3.2);
    pet.nextBlink -= dt;
    if (pet.nextBlink <= 0) { pet.blink = 0.14; pet.nextBlink = 1.5 + Math.random() * 3.5; }
    pet.blink = Math.max(0, pet.blink - dt);
    if (pet.chomp > 0) pet.chomp -= dt;

    const fr = frame();
    feet(dt, fr);

    // head
    const H = pet.head;
    let wantYaw = 0, wantPitch = 0, wantRoll = 0;
    const neck = add(add(fr.chest, mul(fr.F, 0.17 + pet.headDown * 0.08)), mul(UP, pet.headH - pet.headDown * 0.34));
    let target = pet.lookAt === 'camera' ? CAMERA_POS : pet.lookAt;
    if (target) {
      const d = sub(target, neck);
      wantYaw = clamp(Math.atan2(fr.F.x * d.z - fr.F.z * d.x, fr.F.x * d.x + fr.F.z * d.z), -1.35, 1.35);
      wantPitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.8, 0.55);
    }
    if (pet.headDown > 0.3) wantPitch = -0.9 * pet.headDown;
    if (pet.mood === 'curious') wantRoll = 0.3 * Math.sin(pet.t * 0.7 + 1);
    if (pet.pettedBy) wantRoll = -0.25;
    if (pet.mood === 'sad') wantPitch -= 0.25;
    H.yaw = lerp(H.yaw, wantYaw, follow(6, dt));
    H.pitch = lerp(H.pitch, wantPitch, follow(6, dt));
    H.roll = lerp(H.roll, wantRoll, follow(4, dt));

    // ears: springs that chase where the ear "wants" to point
    const perkWant = { excited: 1.1, curious: 1, happy: 0.9, calm: 0.8, shy: 0.45, sleepy: 0.35, sad: 0.1, grumpy: 0.25 }[pet.mood] ?? 0.8;
    pet.perk = lerp(pet.perk, pet.pettedBy ? 0.3 : perkWant, follow(3, dt));
    const hf = headFrame(fr, neck);
    for (const e of pet.ears) {
      const base = earBase(hf, e.side);
      const dir = norm(add(add(mul(hf.u, 0.25 + pet.perk), mul(hf.s, e.side * (0.35 + (1.1 - pet.perk) * 0.5))), add(mul(hf.f, -0.35 - (1 - pet.perk) * 0.3), mul(UP, -(1 - pet.perk) * 0.4))));
      const want = add(base, mul(dir, 0.21));
      if (!e.tip) e.tip = want;
      const force = add(mul(sub(want, e.tip), 260), mul(e.vel, -9));
      e.vel = add(e.vel, mul(force, dt));
      e.tip = add(e.tip, mul(e.vel, dt));
      e.tip = add(base, mul(norm(sub(e.tip, base)), 0.21));
    }

    // tail: a chain where each link chases its ideal spot, the tip lagging most
    const wagWant = (pet.pettedBy ? 1 : 0) + ({ excited: 1, happy: 0.55, calm: 0.2, curious: 0.3, shy: 0.15, sleepy: 0.05, sad: 0, grumpy: 0.1 }[pet.mood] ?? 0.3);
    pet.wag = lerp(pet.wag, Math.min(1.2, wagWant), follow(2, dt));
    const up = { sad: 0.15, sleepy: 0.3, grumpy: 0.4 }[pet.mood] ?? 1;
    let prev = add(add(fr.hips, mul(fr.F, -0.18)), mul(UP, 0.05));
    pet.tail[0] = prev;
    const wagS = Math.sin(pet.t * (6 + pet.wag * 7)) * pet.wag * 0.9;
    for (let i = 1; i < pet.tail.length; i++) {
      const k = i / pet.tail.length;
      const dir = norm(add(add(mul(fr.F, -0.75 + k * up * 1.1), mul(UP, 0.35 + up * 0.75 - k * 0.2)), mul(fr.S, wagS * k * 1.4)));
      const want = add(prev, mul(dir, 0.06));
      pet.tail[i] = mix(pet.tail[i], want, follow(26 - i * 2.6, dt));
      pet.tail[i] = add(prev, mul(norm(sub(pet.tail[i], prev)), 0.06));
      prev = pet.tail[i];
    }

    // carrying the ball
    if (pet.carry) {
      const m = add(add(hf.c, mul(hf.f, R * 1.0)), mul(hf.u, -R * 0.85));
      pet.carry.x = m.x; pet.carry.y = m.y; pet.carry.z = m.z;
    }
    pet.last = { fr, hf, head: hf.c, mouth: add(add(hf.c, mul(hf.f, R * 0.9)), mul(hf.u, -R * 0.35)) };
  };

  function headFrame(fr, neck) {
    const H = pet.head;
    const c = Math.cos(H.yaw), s = Math.sin(H.yaw);
    let f = V(fr.F.x * c - fr.F.z * s, 0, fr.F.x * s + fr.F.z * c);
    f = norm(add(mul(f, Math.cos(H.pitch)), mul(UP, Math.sin(H.pitch))));
    let sd = norm(V(-f.z, 0, f.x));
    if (len(V(f.x, 0, f.z)) < 0.05) sd = fr.S;
    let u = cross(sd, f);
    const cr = Math.cos(H.roll), sr = Math.sin(H.roll);
    const s2 = add(mul(sd, cr), mul(u, sr));
    u = add(mul(u, cr), mul(sd, -sr));
    const purr = pet.purr ? Math.sin(pet.t * 70) * 0.003 : 0;
    const center = add(neck, V(purr, 0, 0));
    return { c: center, f, s: s2, u };
  }
  const earBase = (hf, sd) => add(add(hf.c, mul(hf.u, R * 0.7)), add(mul(hf.s, sd * R * 0.48), mul(hf.f, -R * 0.1)));

  // ---------------------------------------------------------------- drawing
  /** Every piece as a draw item with a depth key, ready to sort in with the room's things. */
  pet.items = (cam) => {
    const { fr, hf } = pet.last;
    if (!fr) return [];
    const items = [];
    const P = (p) => cam.p(p.x, p.y, p.z);
    const toCam = (p) => norm(sub(CAMERA_POS, p));
    const lw = (s) => Math.max(1.6, s * 0.012);
    const topBias = pet.onTop() || (pet.air && pet.air.y > 0.15) ? -1 : 0; // on the box: draw after the box

    // shadow on whatever is under it
    const sy = pet.air ? heightAt(world, pet.pos.x, pet.pos.z) : pet.g;
    const lift = pet.air ? pet.air.y - sy : 0;
    items.push({ key: (topBias ? world.box.z - 0.01 : pet.pos.z + 0.35), draw(ctx) { shadow(ctx, cam, pet.pos.x, pet.pos.z, Math.max(0.15, 0.32 - lift * 0.3), 0.22, sy); } });

    // a capsule (thick round-ended line) with an outline
    const capsule = (ctx, a, b, r, fill, pass = 'both') => {
      const qa = P(a), qb = P(b);
      ctx.lineCap = 'round';
      if (pass !== 'fill') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = r * 2 * ((qa.s + qb.s) / 2) + lw(qa.s) * 2;
        ctx.beginPath(); ctx.moveTo(qa.x, qa.y); ctx.lineTo(qb.x, qb.y); ctx.stroke();
      }
      if (pass === 'outline') return;
      ctx.strokeStyle = fill;
      ctx.lineWidth = r * 2 * ((qa.s + qb.s) / 2);
      ctx.beginPath(); ctx.moveTo(qa.x, qa.y); ctx.lineTo(qb.x, qb.y); ctx.stroke();
    };

    // legs
    pet.feet.forEach((f, i) => {
      const L = LEGS[i], a = anchorOf(i, fr), p = f.pos;
      const d = len(sub(a, p)), half = 0.17;
      const bend = Math.sqrt(Math.max(0, half * half - (d / 2) * (d / 2)));
      const knee = add(mix(a, p, 0.5), mul(fr.F, (L.front ? -1 : 1) * bend * 0.8));
      items.push({ key: (a.z + p.z) / 2 + topBias, draw(ctx) {
        capsule(ctx, a, knee, 0.058, C.shade, 'outline');
        capsule(ctx, knee, p, 0.055, C.fur, 'outline');
        capsule(ctx, a, knee, 0.058, C.shade, 'fill');
        capsule(ctx, knee, p, 0.055, C.fur, 'fill');
        const q = P(add(p, add(mul(fr.F, 0.025), mul(UP, 0.02))));
        ctx.fillStyle = C.fur;
        ctx.strokeStyle = INK;
        ctx.lineWidth = lw(q.s);
        ctx.beginPath();
        ctx.ellipse(q.x, q.y, 0.07 * q.s, 0.045 * q.s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } });
    });

    // tail
    const tm = pet.tail[3];
    items.push({ key: tm.z + 0.03 + topBias, draw(ctx) {
      const q = P(pet.tail[pet.tail.length - 1]);
      for (const pass of ['outline', 'fill']) {
        for (let i = 0; i < pet.tail.length - 1; i++) capsule(ctx, pet.tail[i], pet.tail[i + 1], 0.04 + i * 0.004, C.fur, pass);
        ctx.fillStyle = pass === 'outline' ? INK : C.tip;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 0.075 * q.s + (pass === 'outline' ? lw(q.s) : 0), 0, Math.PI * 2);
        ctx.fill();
      }
    } });

    // body: hips to chest, breathing
    const br = 1 + Math.sin(pet.breath) * 0.025;
    const sqx = 1 + pet.sq * 0.12, sqy = 1 - pet.sq * 0.12;
    items.push({ key: (fr.hips.z + fr.chest.z) / 2 + topBias, draw(ctx) {
      const qh = P(fr.hips), qc = P(fr.chest);
      const rh = 0.2 * qh.s, rc = 0.205 * br * qc.s;
      ctx.fillStyle = C.fur;
      ctx.strokeStyle = INK;
      const body = () => {
        ctx.beginPath();
        ctx.ellipse(qh.x, qh.y, rh * sqx, rh * sqy, 0, 0, Math.PI * 2);
        ctx.ellipse(qc.x, qc.y, rc * sqx, rc * sqy, 0, 0, Math.PI * 2);
      };
      // outline: draw the joined shape fat in ink, then the fill on top
      ctx.lineCap = 'round';
      ctx.lineWidth = (rh + rc) * sqy + lw(qh.s) * 2;
      ctx.strokeStyle = INK;
      ctx.beginPath(); ctx.moveTo(qh.x, qh.y); ctx.lineTo(qc.x, qc.y); ctx.stroke();
      ctx.lineWidth = lw(qh.s) * 2;
      body(); ctx.stroke();
      ctx.fill();
      ctx.lineWidth = (rh + rc) * sqy;
      ctx.strokeStyle = C.fur;
      ctx.beginPath(); ctx.moveTo(qh.x, qh.y); ctx.lineTo(qc.x, qc.y); ctx.stroke();
      // a soft belly shade
      ctx.fillStyle = 'rgba(232, 205, 175, .45)';
      ctx.beginPath();
      ctx.ellipse((qh.x + qc.x) / 2, (qh.y + qc.y) / 2 + rh * 0.45, Math.abs(qc.x - qh.x) / 2 + rh * 0.55, rh * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      // collar and bell
      const col = add(fr.chest, add(mul(fr.F, 0.13), mul(UP, 0.12)));
      const qcol = P(col);
      ctx.strokeStyle = C.collar;
      ctx.lineWidth = 0.035 * qcol.s;
      ctx.beginPath();
      ctx.ellipse(qcol.x, qcol.y, 0.12 * qcol.s, 0.05 * qcol.s, 0, 0, Math.PI);
      ctx.stroke();
      const bell = add(col, add(mul(norm(sub(CAMERA_POS, col)), 0.1), mul(UP, -0.04)));
      if (dot(fr.F, toCam(col)) > -0.3) {
        const qb = P(bell);
        ctx.fillStyle = C.bell;
        ctx.strokeStyle = INK;
        ctx.lineWidth = lw(qb.s);
        ctx.beginPath();
        ctx.arc(qb.x, qb.y, 0.03 * qb.s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } });

    // ears
    for (const e of pet.ears) {
      const base = earBase(hf, e.side);
      const tip = e.tip;
      items.push({ key: (base.z + tip.z) / 2 + topBias, draw(ctx) {
        const a = P(add(base, mul(hf.f, 0.055))), b = P(add(base, mul(hf.f, -0.055))), t = P(tip);
        const mid = P(mix(base, tip, 0.55));
        const wob = 0.06 * mid.s;
        const nx = -(t.y - (a.y + b.y) / 2), ny = t.x - (a.x + b.x) / 2, nl = Math.hypot(nx, ny) || 1;
        const shape = (k) => {
          ctx.beginPath();
          ctx.moveTo(lerp(mid.x, a.x, k), lerp(mid.y, a.y, k));
          ctx.quadraticCurveTo(mid.x + (nx / nl) * wob * k, mid.y + (ny / nl) * wob * k, lerp(mid.x, t.x, k), lerp(mid.y, t.y, k));
          ctx.quadraticCurveTo(mid.x - (nx / nl) * wob * k, mid.y - (ny / nl) * wob * k, lerp(mid.x, b.x, k), lerp(mid.y, b.y, k));
          ctx.closePath();
        };
        ctx.fillStyle = C.fur;
        ctx.strokeStyle = INK;
        ctx.lineWidth = lw(t.s);
        ctx.lineJoin = 'round';
        shape(1); ctx.fill(); ctx.stroke();
        if (dot(hf.f, toCam(base)) > 0.05) { ctx.fillStyle = C.inner; shape(0.62); ctx.fill(); }
      } });
    }

    // head and face
    items.push({ key: hf.c.z - 0.05 + topBias, draw(ctx) { drawHead(ctx, cam, hf); } });

    return items;
  };

  function drawHead(ctx, cam, hf) {
    const P = (p) => cam.p(p.x, p.y, p.z);
    const q = P(hf.c);
    const r = R * q.s;
    const toCam = norm(sub(CAMERA_POS, hf.c));
    const facing = dot(hf.f, toCam); // 1 = looking right at you, -1 = facing away
    ctx.fillStyle = C.fur;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.6, q.s * 0.012);
    // head: a soft round shape, a bit wider at the cheeks
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, r * 1.06, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (facing < -0.25) return; // the back of its head

    // where things sit on the face, and how much each one turns to you
    const at = (f, s, u) => add(hf.c, add(add(mul(hf.f, R * f), mul(hf.s, R * s)), mul(hf.u, R * u)));
    const vis = (p) => dot(norm(sub(p, hf.c)), norm(sub(CAMERA_POS, p)));
    const eyes = [at(0.8, 0.4, 0.06), at(0.8, -0.4, 0.06)];
    const qe = eyes.map(P);
    const tilt = Math.atan2(qe[0].y - qe[1].y, qe[0].x - qe[1].x) + (qe[0].x < qe[1].x ? Math.PI : 0);

    // blush
    for (const sd of [0.62, -0.62]) {
      const p = at(0.66, sd, -0.3), v = vis(p);
      if (v < 0.1) continue;
      const b = P(p);
      ctx.fillStyle = C.blush;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, r * 0.2 * Math.min(1, v + 0.2), r * 0.12, tilt, 0, Math.PI * 2);
      ctx.fill();
    }

    // eyes
    const mood = pet.mood;
    const petted = !!pet.pettedBy;
    let style = { happy: 'round', excited: 'big', curious: 'big', sleepy: 'half', sad: 'sad', shy: 'round', grumpy: 'flat', calm: 'round' }[mood] || 'round';
    if (petted || (mood === 'happy' && pet.wag > 0.9)) style = 'joy';
    if (mood === 'sleepy' && pet.pose === 'lie') style = 'closed';
    if (pet.blink > 0 && style !== 'closed' && style !== 'joy') style = 'blink';
    // where it's looking, in screen space
    let gx = 0, gy = 0;
    if (pet.lookAt && pet.lookAt !== 'camera') {
      const tq = P(pet.lookAt);
      const dx = tq.x - q.x, dy = tq.y - q.y, dl = Math.hypot(dx, dy) || 1;
      gx = dx / dl; gy = dy / dl;
    }
    qe.forEach((e, i) => {
      const v = vis(eyes[i]);
      if (v < 0.12) return;
      const fx = clamp(v * 1.15, 0.3, 1);
      const er = r * (style === 'big' ? 0.2 : 0.17);
      ctx.save();
      ctx.translate(e.x + gx * er * 0.25, e.y + gy * er * 0.2);
      ctx.rotate(tilt);
      ctx.fillStyle = INK;
      ctx.strokeStyle = INK;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, r * 0.07);
      if (style === 'joy') {
        ctx.beginPath(); ctx.arc(0, er * 0.35, er * 0.85 * fx, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      } else if (style === 'closed' || style === 'blink') {
        ctx.beginPath(); ctx.arc(0, -er * 0.4, er * 0.8 * fx, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, er * fx, er * 1.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(-er * 0.3 * fx, -er * 0.4, er * 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(er * 0.3 * fx, er * 0.35, er * 0.16, 0, Math.PI * 2); ctx.fill();
        // lids for the moodier eyes
        ctx.fillStyle = C.fur;
        const sign = i === 0 ? 1 : -1;
        if (style === 'half') { ctx.fillRect(-er * 1.4, -er * 1.6, er * 2.8, er * 1.45); }
        if (style === 'flat') { ctx.beginPath(); ctx.moveTo(-er * 1.4, -er * 1.6); ctx.lineTo(er * 1.4, -er * 1.6); ctx.lineTo(er * 1.4 * sign, -er * 0.1); ctx.lineTo(-er * 1.4 * sign, -er * 0.55); ctx.fill(); }
        if (style === 'sad') { ctx.beginPath(); ctx.moveTo(-er * 1.4, -er * 1.6); ctx.lineTo(er * 1.4, -er * 1.6); ctx.lineTo(er * 1.4 * -sign, -er * 0.2); ctx.lineTo(-er * 1.4 * -sign, -er * 0.75); ctx.fill(); }
      }
      ctx.restore();
    });

    // nose and mouth
    const np = at(0.96, 0, -0.14), nv = vis(np);
    if (nv > 0.15) {
      const n = P(np);
      ctx.fillStyle = C.nose;
      ctx.beginPath();
      ctx.ellipse(n.x, n.y, r * 0.075 * clamp(nv * 1.2, 0.4, 1), r * 0.05, tilt, 0, Math.PI * 2);
      ctx.fill();
      const m = P(at(0.9, 0, -0.3));
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(tilt);
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, r * 0.05);
      ctx.lineCap = 'round';
      const w = r * 0.12 * clamp(nv * 1.2, 0.4, 1);
      const open = pet.chomp > 0 ? Math.abs(Math.sin(pet.t * 16)) : mood === 'excited' ? 0.8 : pet.purr ? 0 : 0;
      if (open > 0.15 && !pet.carry) {
        ctx.fillStyle = '#c9536a';
        ctx.beginPath(); ctx.ellipse(0, w * 0.4, w * 0.7, w * 0.75 * open, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (mood === 'sad' || mood === 'grumpy') {
        ctx.beginPath(); ctx.arc(0, w * 1.1, w * 0.8, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
      } else {
        ctx.beginPath(); // the little "w"
        ctx.arc(-w * 0.5, 0, w * 0.5, 0.1, Math.PI - 0.1);
        ctx.moveTo(w, 0);
        ctx.arc(w * 0.5, 0, w * 0.5, 0.1, Math.PI - 0.1);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** The bones: joints, feet, where each foot wants to be, and what it's looking at. */
  pet.drawDebug = (ctx, cam) => {
    const { fr, hf } = pet.last;
    if (!fr) return;
    const P = (p) => cam.p(p.x, p.y, p.z);
    ctx.save();
    ctx.lineWidth = 2;
    const dotAt = (p, col, r = 4) => { const q = P(p); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill(); };
    const line = (a, b, col) => { const qa = P(a), qb = P(b); ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(qa.x, qa.y); ctx.lineTo(qb.x, qb.y); ctx.stroke(); };
    line(fr.hips, fr.chest, '#2b6fd9');
    line(fr.chest, hf.c, '#2b6fd9');
    pet.feet.forEach((f, i) => {
      const a = anchorOf(i, fr);
      line(a, f.pos, '#2b6fd9');
      dotAt(f.pos, f.step ? '#e0453c' : '#1f9d55', 5);
      const h = homeOf(i, fr);
      const qh = P(h);
      ctx.strokeStyle = '#1f9d55';
      ctx.beginPath(); ctx.arc(qh.x, qh.y, 6, 0, Math.PI * 2); ctx.stroke();
    });
    for (let i = 0; i < pet.tail.length - 1; i++) line(pet.tail[i], pet.tail[i + 1], '#9b59d0');
    for (const e of pet.ears) line(earBase(hf, e.side), e.tip, '#9b59d0');
    dotAt(fr.hips, '#2b6fd9'); dotAt(fr.chest, '#2b6fd9'); dotAt(hf.c, '#2b6fd9', 5);
    if (pet.lookAt) line(hf.c, pet.lookAt === 'camera' ? add(hf.c, mul(norm(sub(CAMERA_POS, hf.c)), 0.6)) : pet.lookAt, 'rgba(224, 69, 60, .6)');
    if (pet.goal) { const q = P(V(pet.goal.x, heightAt(world, pet.goal.x, pet.goal.z), pet.goal.z)); ctx.strokeStyle = '#e0453c'; ctx.strokeRect(q.x - 6, q.y - 6, 12, 12); }
    ctx.restore();
  };

  /** Is this screen point on the pet (for petting)? */
  pet.hit = (cam, sx, sy) => {
    const { fr, hf } = pet.last;
    if (!fr) return false;
    for (const [p, r] of [[hf.c, R * 1.1], [fr.chest, 0.22], [fr.hips, 0.22]]) {
      const q = cam.p(p.x, p.y, p.z);
      if (Math.hypot(sx - q.x, sy - q.y) < r * q.s) return true;
    }
    return false;
  };

  pet.inRoom = () => pet.pos.x > ROOM.x0 && pet.pos.x < ROOM.x1;
  return pet;
}
