// The pet's mind, in two layers.
// 1. Always on, free: four needs drift over time (energy, tummy, play, love) and it keeps choosing what to do
//    next by how much it wants each thing, plus reacting to what happens (a treat lands, the ball flies, a pat).
// 2. When you talk to it: Claude Haiku (on the server) reads what you said and picks a mood, an action, an emote
//    and a one-line thought. With no server or no key, a small keyword brain does the same job offline.
// Each behaviour is a generator: it runs a little every frame (yield = "wait a frame", the frame time comes back).
import { clampToRoom, onBox, heightAt } from './world.js';

export const ACTIONS = ['come_to_you', 'sit', 'beg', 'play_ball', 'fetch', 'eat', 'sleep', 'hop_on_box', 'spin', 'zoomies', 'look_at_you', 'sniff_around', 'shy_away', 'idle'];
export const EMOTES = ['heart', 'exclaim', 'question', 'zzz', 'note', 'sweat', 'anger', 'none'];
export const MOOD_LIST = ['happy', 'excited', 'curious', 'sleepy', 'sad', 'shy', 'grumpy', 'calm'];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function createBrain(pet, world, { name = 'Pudding' } = {}) {
  const needs = { energy: 0.85, tummy: 0.7, play: 0.55, love: 0.5 }; // love = how loved it feels right now
  const brain = { needs, name, job: 'idle', thought: '', moodOverride: null, log: [] };
  let gen = null, last = '', jobT = 0, petT = 0;

  // ---------------------------------------------------------------- little building blocks
  function* wait(s) { let t = 0; while (t < s) t += yield; }
  function* goTo(x, z, speed = 'walk', arrive = 0.1, timeout = 9) {
    pet.pose = 'stand';
    pet.headDown = 0;
    pet.go(x, z, speed, arrive);
    let t = 0;
    while ((pet.goal || pet.air) && t < timeout) t += yield;
    pet.stop();
  }
  function* face(x, z) { pet.faceTo(x, z); let t = 0; while (!pet.faced() && t < 2.5) t += yield; }
  function* look(target, s) { pet.lookAt = target; yield* wait(s); }
  function* lookAround(s) {
    let t = 0;
    while (t < s) {
      const things = ['camera', { x: world.ball.x, y: world.ball.y, z: world.ball.z }, { x: world.bowl.x, y: 0.1, z: world.bowl.z }, { x: 0, y: 1.3, z: 4.1 }, { x: rnd(-1.6, 1.6), y: rnd(0, 1), z: rnd(1, 3.8) }];
      pet.lookAt = pick(things);
      const w = rnd(0.9, 2.2);
      let u = 0;
      while (u < w && t < s) { const dt = yield; u += dt; t += dt; }
    }
  }
  const frontSpot = () => ({ x: rnd(-0.45, 0.45), z: rnd(0.7, 0.95) });
  const floorSpot = () => {
    for (let i = 0; i < 20; i++) {
      const p = clampToRoom(rnd(-1.7, 1.7), rnd(0.6, 3.7), 0.3);
      if (!onBox(world, p.x, p.z, 0.3) && Math.hypot(p.x - world.bowl.x, p.z - world.bowl.z) > 0.45) return p;
    }
    return { x: 0, z: 2 };
  };
  const besideBall = () => {
    const b = world.ball;
    const dx = pet.pos.x - b.x, dz = pet.pos.z - b.z, d = Math.hypot(dx, dz) || 1;
    return { x: b.x + (dx / d) * 0.32, z: b.z + (dz / d) * 0.32 };
  };

  // ---------------------------------------------------------------- behaviours
  const JOBS = {
    *idle() {
      if (Math.random() < 0.45) pet.pose = 'sit';
      yield* lookAround(rnd(3, 6));
      pet.pose = 'stand';
    },
    *sit() { pet.pose = 'sit'; yield* look('camera', rnd(3, 5)); },
    *look_at_you() {
      yield* face(0, -3);
      yield* look('camera', 2.5);
    },
    *wander() {
      const p = floorSpot();
      pet.lookAt = null;
      yield* goTo(p.x, p.z, 'walk');
      pet.headDown = 0.85; // sniff the floor
      yield* wait(rnd(0.8, 1.6));
      pet.headDown = 0;
      yield* lookAround(rnd(1, 2.5));
    },
    *sniff_around() {
      for (let i = 0; i < 3; i++) {
        const p = floorSpot();
        pet.lookAt = { x: p.x, y: 0, z: p.z };
        yield* goTo(p.x, p.z, 'walk');
        pet.headDown = 0.9;
        yield* wait(rnd(0.6, 1.2));
        pet.headDown = 0;
      }
    },
    *come_to_you() {
      const p = frontSpot();
      pet.lookAt = 'camera';
      yield* goTo(p.x, p.z, 'trot', 0.12);
      yield* face(p.x * 0.3, -3);
      pet.pose = 'sit';
      pet.emote('heart');
      yield* look('camera', rnd(2.5, 4));
    },
    *beg() {
      const p = frontSpot();
      pet.lookAt = 'camera';
      yield* goTo(p.x, p.z, 'trot', 0.12);
      yield* face(p.x * 0.3, -3);
      pet.pose = 'beg';
      pet.emote(needs.tummy < 0.4 ? 'question' : 'heart');
      yield* look('camera', 2.6);
      pet.pose = 'sit';
      yield* wait(1);
    },
    *eat() {
      const bw = world.bowl;
      if (bw.food < 0.05) {
        // nothing in the bowl: go and look at it, then ask you
        yield* goTo(bw.x + 0.35, bw.z - 0.2, 'walk', 0.12);
        pet.lookAt = { x: bw.x, y: 0.05, z: bw.z };
        yield* wait(1);
        pet.emote('sweat');
        yield* JOBS.beg();
        return;
      }
      const dx = pet.pos.x - bw.x, dz = pet.pos.z - bw.z, d = Math.hypot(dx, dz) || 1;
      pet.lookAt = { x: bw.x, y: 0.05, z: bw.z };
      yield* goTo(bw.x + (dx / d) * 0.34, bw.z + (dz / d) * 0.34, 'trot', 0.06);
      yield* face(bw.x, bw.z);
      pet.headDown = 1;
      let t = 0;
      while (t < 4 && bw.food > 0 && needs.tummy < 0.98) {
        const dt = yield;
        t += dt;
        pet.chomp = 0.2;
        bw.food = Math.max(0, bw.food - dt * 0.07);
        needs.tummy = Math.min(1, needs.tummy + dt * 0.2);
      }
      pet.headDown = 0;
      pet.emote('heart');
      yield* lookAround(1.5);
    },
    *eatTreat() {
      const tr = world.treats[0];
      if (!tr) return;
      pet.lookAt = tr;
      pet.emote('exclaim');
      let t = 0;
      while (world.treats.includes(tr) && t < 8) {
        const dx = pet.pos.x - tr.x, dz = pet.pos.z - tr.z, d = Math.hypot(dx, dz) || 1;
        if (d < 0.45 && tr.y < 0.1 + heightAt(world, tr.x, tr.z)) break;
        pet.pose = 'stand';
        pet.go(tr.x + (dx / d) * 0.3, tr.z + (dz / d) * 0.3, 'run', 0.05);
        t += yield;
      }
      pet.stop();
      yield* face(tr.x, tr.z);
      pet.headDown = 1;
      yield* wait(0.35);
      world.treats = world.treats.filter((x) => x !== tr);
      pet.chomp = 0.9;
      needs.tummy = Math.min(1, needs.tummy + 0.15);
      needs.love = Math.min(1, needs.love + 0.08);
      yield* wait(0.9);
      pet.headDown = 0;
      pet.emote('heart');
      yield* look('camera', 1.2);
    },
    *sleep() {
      const c = world.cushion;
      pet.lookAt = null;
      yield* goTo(c.x, c.z, 'walk', 0.08);
      // turn round on the spot before lying down, like they do
      for (let i = 0; i < 3; i++) { pet.faceYaw = pet.yaw + 2.1; let t = 0; while (!pet.faced() && t < 1.5) t += yield; }
      pet.pose = 'lie';
      brain.sleeping = true;
      let t = 0, z = 0;
      while (needs.energy < 0.98 && t < 40) {
        const dt = yield;
        t += dt;
        z += dt;
        if (z > 2.4) { z = 0; pet.emote('zzz'); }
      }
      brain.sleeping = false;
      pet.pose = 'crouch'; // a big stretch
      yield* wait(0.8);
      pet.pose = 'stand';
      yield* lookAround(1.5);
    },
    *play_ball() {
      for (let round = 0; round < 3; round++) {
        const b = world.ball;
        pet.lookAt = b;
        if (b.held) return;
        const p = besideBall();
        yield* goTo(p.x, p.z, 'run', 0.15, 6);
        yield* face(b.x, b.z);
        // wiggle, then pounce
        pet.pose = 'crouch';
        yield* wait(rnd(0.4, 0.8));
        pet.pose = 'stand';
        const dx = b.x - pet.pos.x, dz = b.z - pet.pos.z, d = Math.hypot(dx, dz) || 1;
        const land = clampToRoom(b.x - (dx / d) * 0.12, b.z - (dz / d) * 0.12, 0.3);
        if (!onBox(world, land.x, land.z, 0.2)) pet.jumpTo(land.x, land.z, 0.25);
        while (pet.air) yield;
        // bat the ball away
        b.vx += (dx / d) * rnd(1.8, 3) + rnd(-0.6, 0.6);
        b.vz += (dz / d) * rnd(1.8, 3) + rnd(-0.6, 0.6);
        b.vy += rnd(1, 2.4);
        needs.play = Math.min(1, needs.play + 0.12);
        pet.emote(round === 2 ? 'note' : 'exclaim');
        yield* wait(0.5);
      }
    },
    *fetch() {
      const b = world.ball;
      if (b.held) return;
      pet.lookAt = b;
      let t = 0;
      while (t < 8) {
        const p = besideBall();
        const d = Math.hypot(b.x - pet.pos.x, b.z - pet.pos.z);
        if (d < 0.38 && b.y < 0.3 + heightAt(world, b.x, b.z) && Math.hypot(b.vx, b.vz) < 1.5) break;
        pet.pose = 'stand';
        pet.go(p.x, p.z, 'run', 0.05);
        t += yield;
      }
      pet.stop();
      yield* face(b.x, b.z);
      pet.headDown = 0.9;
      yield* wait(0.3);
      pet.headDown = 0;
      b.held = 'pet';
      b.vx = b.vy = b.vz = 0;
      pet.carry = b;
      const p = frontSpot();
      pet.lookAt = 'camera';
      yield* goTo(p.x, p.z, 'trot', 0.12);
      yield* face(p.x * 0.3, -3);
      pet.pose = 'sit';
      yield* wait(0.5);
      pet.carry = null;
      b.held = null;
      b.vy = 0.8;
      pet.emote('heart');
      needs.play = Math.min(1, needs.play + 0.2);
      needs.love = Math.min(1, needs.love + 0.1);
      yield* look('camera', 2.5);
    },
    *hop_on_box() {
      const bx = world.box;
      pet.lookAt = { x: bx.x, y: bx.h, z: bx.z };
      yield* goTo(bx.x, bx.z, 'trot', 0.14, 10);
      if (!pet.onTop()) return;
      yield* face(0, -3);
      pet.pose = 'sit';
      pet.emote('note');
      yield* lookAround(rnd(3, 6));
    },
    *spin() {
      pet.pose = 'stand';
      pet.emote('note');
      for (let i = 0; i < 6; i++) { pet.faceYaw = pet.yaw + 2.1; let t = 0; while (!pet.faced() && t < 1) t += yield; }
      yield* look('camera', 1.5);
    },
    *zoomies() {
      pet.lookAt = null;
      for (let i = 0; i < 4; i++) {
        const p = floorSpot();
        yield* goTo(p.x, p.z, 'run', 0.2, 4);
      }
      needs.energy = Math.max(0, needs.energy - 0.1);
      needs.play = Math.min(1, needs.play + 0.15);
      yield* look('camera', 1);
    },
    *shy_away() {
      const p = { x: pet.pos.x < 0 ? -1.45 : 1.45, z: 3.6 };
      pet.lookAt = null;
      yield* goTo(p.x, p.z, 'trot');
      pet.emote('sweat');
      pet.pose = 'sit';
      yield* look('camera', 3);
    },
    *petted() {
      pet.stop();
      if (pet.pose === 'stand') pet.pose = 'sit';
      pet.lookAt = 'camera';
      pet.purr = true;
      let t = 0, h = 0;
      while (pet.pettedBy || t < 0.8) {
        const dt = yield;
        if (pet.pettedBy) t = 0; else t += dt;
        h += dt;
        if (h > 0.6 && pet.pettedBy) { h = 0; pet.emote('heart'); }
      }
      pet.purr = false;
      yield* look('camera', 1.2);
    },
  };

  // ---------------------------------------------------------------- choosing
  function start(name) {
    if (!JOBS[name]) name = 'idle';
    if (brain.sleeping && name !== 'sleep' && name !== 'petted') { brain.sleeping = false; }
    if (pet.carry && name !== 'fetch') { pet.carry.held = null; pet.carry = null; }
    pet.purr = false;
    pet.headDown = 0;
    pet.stop();
    if (name !== 'sleep' && pet.pose === 'lie') pet.pose = 'stand';
    gen = JOBS[name]();
    gen.next();
    last = brain.job;
    brain.job = name;
    jobT = 0;
  }

  function choose() {
    const n = needs;
    const s = {
      sleep: (1 - n.energy) ** 2 * 2.4 + (n.energy < 0.25 ? 0.8 : 0),
      eat: (1 - n.tummy) ** 2 * 2,
      play_ball: n.play * n.energy * 0.9,
      fetch: n.play * n.energy * 0.5,
      come_to_you: (1 - n.love) * 0.8,
      beg: (1 - n.love) * 0.25,
      hop_on_box: 0.2,
      idle: 0.45,
      wander: 0.4,
      sniff_around: 0.18,
      zoomies: n.energy > 0.75 && n.play > 0.7 ? 0.25 : 0,
      spin: 0.05,
    };
    let best = 'idle', top = -1;
    for (const [k, v] of Object.entries(s)) {
      const score = v * rnd(0.6, 1.4) * (k === brain.job || k === last ? 0.4 : 1);
      if (score > top) { top = score; best = k; }
    }
    start(best);
  }

  // ---------------------------------------------------------------- every frame
  brain.update = (dt) => {
    jobT += dt;
    const running = Math.abs(pet.speed) > 1;
    needs.energy = clamp01(needs.energy + dt * (brain.sleeping ? 0.03 : running ? -0.012 : -0.003));
    needs.tummy = clamp01(needs.tummy - dt * 0.0035);
    needs.play = clamp01(needs.play - dt * 0.006 + (running ? dt * 0.01 : 0));
    needs.love = clamp01(needs.love - dt * 0.004 + (pet.pettedBy ? dt * 0.15 : 0));

    // things that interrupt whatever it's doing
    if (pet.pettedBy && brain.job !== 'petted') { petT += dt; if (petT > 0.12) start('petted'); }
    else if (!pet.pettedBy) petT = 0;
    if (brain.job !== 'eatTreat' && brain.job !== 'petted' && world.treats.length && (!brain.sleeping || needs.energy > 0.5)) start('eatTreat');
    if (brain.ballThrown) {
      brain.ballThrown = false;
      if (!brain.sleeping && brain.job !== 'petted' && brain.job !== 'eatTreat' && needs.energy > 0.2) start(Math.random() < 0.55 ? 'fetch' : 'play_ball');
    }

    if (!gen) choose();
    const r = gen.next(dt);
    if (r.done) gen = null;

    // mood: what it was told (for a while), else how its needs feel
    if (brain.moodOverride && brain.moodOverride.until > performance.now()) pet.mood = brain.moodOverride.mood;
    else pet.mood = feeling();
  };
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  function feeling() {
    if (brain.sleeping || needs.energy < 0.2) return 'sleepy';
    if (pet.pettedBy) return 'happy';
    if (needs.tummy < 0.15) return 'sad';
    if (needs.love < 0.15) return 'sad';
    if (brain.job === 'play_ball' || brain.job === 'fetch' || brain.job === 'zoomies') return 'excited';
    if (brain.job === 'sniff_around' || brain.job === 'wander') return 'curious';
    return needs.love > 0.55 ? 'happy' : 'calm';
  }

  /** Act on a reply from the AI (or the keyword brain). */
  brain.command = (r) => {
    if (!r) return;
    if (MOOD_LIST.includes(r.mood)) brain.moodOverride = { mood: r.mood, until: performance.now() + 9000 };
    if (r.emote && r.emote !== 'none' && EMOTES.includes(r.emote)) pet.emote(r.emote);
    brain.thought = r.thought || '';
    needs.love = clamp01(needs.love + 0.1);
    if (ACTIONS.includes(r.action)) start(r.action);
  };

  /** What the AI is told about the pet right now. */
  brain.snapshot = () => ({
    name,
    mood: pet.mood,
    doing: brain.job,
    needs: Object.fromEntries(Object.entries(needs).map(([k, v]) => [k, Math.round(v * 100)])),
    bowl: world.bowl.food > 0.05 ? 'has food' : 'empty',
    ball: Math.hypot(world.ball.x - pet.pos.x, world.ball.z - pet.pos.z) < 1 ? 'nearby' : 'across the room',
    onBox: pet.onTop(),
  });

  return brain;
}

// ---------------------------------------------------------------- the offline brain
const RULES = [
  [/\b(ball|fetch|throw|catch)\b/, { mood: 'excited', action: 'fetch', emote: 'exclaim', thought: 'BALL?! the ball!!' }],
  [/\b(play|game|toy)\b/, { mood: 'excited', action: 'play_ball', emote: 'exclaim', thought: 'play time, play time' }],
  [/\b(hungry|food|eat|dinner|breakfast|snack|treat)\b/, { mood: 'excited', action: 'eat', emote: 'heart', thought: 'did someone say food' }],
  [/\b(sleep|nap|bed|tired|night|rest)\b/, { mood: 'sleepy', action: 'sleep', emote: 'zzz', thought: 'a little nap sounds perfect' }],
  [/\b(come|here|over)\b/, { mood: 'happy', action: 'come_to_you', emote: 'heart', thought: 'coming!' }],
  [/\b(sit|stay)\b/, { mood: 'calm', action: 'sit', emote: 'none', thought: 'sitting nicely, like a good one' }],
  [/\b(beg|please|pretty)\b/, { mood: 'happy', action: 'beg', emote: 'heart', thought: 'paws up!' }],
  [/\b(spin|dance|twirl|trick)\b/, { mood: 'excited', action: 'spin', emote: 'note', thought: 'look what I can do' }],
  [/\b(box|jump|up|climb)\b/, { mood: 'curious', action: 'hop_on_box', emote: 'note', thought: 'the box is my throne' }],
  [/\b(run|zoom|crazy|go go)\b/, { mood: 'excited', action: 'zoomies', emote: 'exclaim', thought: 'ZOOM' }],
  [/\b(bad|no|stop|naughty)\b/, { mood: 'sad', action: 'shy_away', emote: 'sweat', thought: 'oh no… was it me?' }],
  [/\b(love|good|cute|sweet|best|pretty|hi|hello|hey)\b/, { mood: 'happy', action: 'come_to_you', emote: 'heart', thought: 'you’re my favourite person' }],
  [/\b(sniff|explore|look around)\b/, { mood: 'curious', action: 'sniff_around', emote: 'question', thought: 'what’s that smell…' }],
];
export function keywordBrain(text) {
  const t = String(text || '').toLowerCase();
  for (const [re, r] of RULES) if (re.test(t)) return { ...r };
  return { mood: 'curious', action: 'look_at_you', emote: 'question', thought: 'tilts head… what does that mean?' };
}

/** Ask the server's AI; falls back to the keyword brain when there is no server or no key. */
export async function askBrain(text, snapshot, history) {
  try {
    const res = await fetch('/api/brain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, pet: snapshot, history }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const r = await res.json();
    if (!ACTIONS.includes(r.action)) throw new Error('bad reply');
    return { ...r, source: 'ai' };
  } catch {
    return { ...keywordBrain(text), source: 'keywords' };
  }
}
