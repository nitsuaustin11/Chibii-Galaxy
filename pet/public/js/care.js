// Caring for Pip with your hand, a brush or a soapy sponge.
//
// The tool sits under your pointer. Pressing on Pip finds exactly which part you're on (room3d.js pick):
//   head  → Pip sits, bows its head into your hand, ears fold back;
//   back  → Pip flattens into a long loaf and pushes its back up into the strokes;
//   belly → Pip rolls over onto its back, paws in the air.
// The way you move drags Pip's body along a little (a spring in bunny.js), harder with the brush.
// The brush throws off little tufts of fluff. The sponge leaves soap foam stuck to the fur exactly where you scrub,
// moving with Pip, with bubbles rising off it; leave it a few seconds and Pip shakes it all off in a burst of bubbles.
// describe() turns all of this into words for dream mode's AI.
import { K } from './bunny.js';

const PLACE = { head: 'on the top of its head', back: 'along its back', belly: 'on its tummy' };
const rand = (a, b) => a + Math.random() * (b - a);

export function createCare({ stage, pet, getCam }) {
  const care = {
    tool: 'hand', // 'hand' | 'brush' | 'soap'
    pointer: null, // { x, y } on the canvas, while it's over the canvas
    down: false, // pressing on Pip
    hit: null, // what's under the pointer while pressing on Pip
    foam: [], // { obj, local, n, r, born, pop }
    bubbles: [], // { x, y, z, vx, vy, vz, r, t, life, popT }
    tufts: [], // { x, y, z, vx, vy, vz, t, life, rot }
    lastScrub: -1e9, // when the sponge last touched Pip
    brushedAt: -1e9, // when the brush last touched Pip
    shookAt: -1e9,
  };
  let prev = null, travel = 0;

  /** Press: is it on Pip? Then this pointer is caring for Pip until you let go. */
  care.press = (x, y) => {
    const h = stage.pick(getCam(), x, y);
    if (!h) return false;
    care.down = true;
    care.hit = h;
    prev = { x, y, t: performance.now() };
    pet.pettedBy = 'you';
    return true;
  };
  care.move = (x, y) => { care.pointer = { x, y }; };
  care.leave = () => { care.pointer = null; };
  care.release = () => {
    care.down = false;
    care.hit = null;
    pet.touch = null;
    pet.pettedBy = null;
  };

  // ---------------------------------------------------------------- every frame
  care.update = (dt, now) => {
    const cam = getCam();
    if (care.down && care.pointer) {
      const { x, y } = care.pointer;
      const h = stage.pick(cam, x, y);
      care.hit = h;
      pet.pettedBy = h ? 'you' : null;
      const vx = prev ? (x - prev.x) / Math.max(dt, 0.008) : 0, vy = prev ? (y - prev.y) / Math.max(dt, 0.008) : 0;
      const moved = prev ? Math.hypot(x - prev.x, y - prev.y) : 0;
      prev = { x, y, t: now };
      if (h) {
        const s = cam.p(h.at.x, h.at.y, h.at.z).s;
        // screen speed to a push in the world (across the screen and up/down; nothing toward you)
        const push = { x: Math.max(-2, Math.min(2, vx / s)), y: Math.max(-2, Math.min(2, -vy / s)), z: 0 };
        pet.touch = { zone: h.zone, tool: care.tool, at: h.at, push };
        travel += moved;
        if (care.tool === 'brush') {
          care.brushedAt = now;
          if (moved > 2 && Math.random() < 0.5) {
            care.tufts.push({ x: h.at.x, y: h.at.y, z: h.at.z - 0.02, vx: rand(-0.3, 0.3) + push.x * 0.15, vy: rand(0.1, 0.45), vz: rand(-0.1, 0.1), t: 0, life: rand(0.8, 1.4), rot: rand(0, 6) });
          }
        } else if (care.tool === 'soap') {
          care.lastScrub = now;
          // foam where you scrub: a few blobs for every bit of movement, more while you keep going
          const n = Math.min(6, Math.floor(travel / 6));
          travel -= n * 6;
          for (let i = 0; i < n + (Math.random() < dt * 8 ? 1 : 0); i++) {
            const j = h.local.clone();
            j.x += rand(-0.18, 0.18); j.y += rand(-0.18, 0.18); j.z += rand(-0.18, 0.18);
            j.normalize().multiplyScalar(1.02);
            care.foam.push({ obj: h.obj, local: j, n: j.clone().normalize(), r: rand(0.018, 0.042) * K, born: now, pop: 0 });
          }
          if (care.foam.length > 340) care.foam.splice(0, care.foam.length - 340);
          if (Math.random() < dt * 10) bubble(h.at, 0.6);
        }
      } else pet.touch = null;
    }
    // soap left on: bubbles keep drifting off the foam; after a few seconds Pip shakes it all off
    if (care.foam.length && !care.down) {
      if (Math.random() < dt * Math.min(8, care.foam.length / 10)) {
        const f = care.foam[(Math.random() * care.foam.length) | 0];
        if (f.where) bubble(f.where, 0.4);
      }
      if (now - care.lastScrub > 5500 && pet.shake <= 0 && !pet.touchZone) {
        pet.shake = 1.1;
        care.shookAt = now;
      }
    }
    if (pet.shake > 0 && care.foam.length) {
      // the shake flings the foam off as bubbles, a handful every frame
      for (let i = 0; i < 12 && care.foam.length; i++) {
        const f = care.foam.splice((Math.random() * care.foam.length) | 0, 1)[0];
        if (f.where) bubble(f.where, 1.6);
      }
    }
    for (const b of care.bubbles) {
      b.t += dt;
      b.vy += (0.25 - b.vy) * dt * 1.5; // drift up gently
      b.vx *= 1 - dt * 1.2;
      b.vz *= 1 - dt * 1.2;
      b.x += (b.vx + Math.sin(b.t * 3 + b.r * 900) * 0.06) * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
    }
    care.bubbles = care.bubbles.filter((b) => b.t < b.life + 0.15);
    for (const f of care.tufts) { f.t += dt; f.vy -= 0.6 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; }
    care.tufts = care.tufts.filter((f) => f.t < f.life);
  };
  function bubble(p, speed) {
    if (care.bubbles.length > 160) return;
    care.bubbles.push({ x: p.x + rand(-0.03, 0.03), y: p.y + rand(0, 0.03), z: p.z - 0.03, vx: rand(-0.5, 0.5) * speed * 0.6, vy: rand(0.15, 0.5) * speed, vz: rand(-0.3, 0.1) * speed * 0.5, r: rand(0.014, 0.04) * K, t: 0, life: rand(1.4, 3.4) });
  }

  // ---------------------------------------------------------------- drawing
  /**
   * Foam, bubbles and fluff, then the tool under your pointer. The stage must already be posed to the bunny the
   * picture shows (dream mode's character layer draws Pip as it was a moment ago).
   */
  care.draw = (c, cm, now) => {
    // foam stuck to the fur
    const list = [];
    for (const f of care.foam) {
      const w = stage.locate(f.obj, f.local, f.n);
      f.where = w;
      if (w.facing < -0.15) continue; // on the far side of Pip
      const q = cm.p(w.x, w.y, w.z);
      list.push({ q, r: f.r * q.s, a: Math.min(1, (now - f.born) / 120) * Math.min(1, (w.facing + 0.15) * 4), d: q.s });
    }
    list.sort((a, b) => a.d - b.d);
    c.save();
    for (const f of list) {
      c.globalAlpha = f.a;
      c.fillStyle = 'rgba(206, 220, 236, 0.95)';
      c.beginPath(); c.arc(f.q.x + f.r * 0.12, f.q.y + f.r * 0.18, f.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(f.q.x, f.q.y, f.r * 0.9, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.beginPath(); c.arc(f.q.x - f.r * 0.35, f.q.y - f.r * 0.35, f.r * 0.22, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    // bubbles: clear rainbow-edged spheres that wobble up and pop
    for (const b of care.bubbles) {
      const q = cm.p(b.x, b.y, b.z), r = b.r * q.s * (1 + Math.sin(b.t * 9) * 0.04);
      if (b.t > b.life) { // pop
        const u = (b.t - b.life) / 0.15;
        c.strokeStyle = `rgba(255,255,255,${1 - u})`;
        c.lineWidth = 1.5;
        c.beginPath(); c.arc(q.x, q.y, r * (1 + u * 0.8), 0, Math.PI * 2); c.stroke();
        continue;
      }
      const g = c.createRadialGradient(q.x - r * 0.3, q.y - r * 0.3, r * 0.1, q.x, q.y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.15)');
      g.addColorStop(0.75, 'rgba(200,230,255,0.12)');
      g.addColorStop(0.92, 'rgba(190,170,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0.85)');
      c.fillStyle = g;
      c.beginPath(); c.arc(q.x, q.y, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.95)';
      c.beginPath(); c.ellipse(q.x - r * 0.38, q.y - r * 0.38, r * 0.22, r * 0.13, -0.7, 0, Math.PI * 2); c.fill();
    }
    // tufts of fluff from the brush
    for (const f of care.tufts) {
      const q = cm.p(f.x, f.y, f.z), a = 1 - f.t / f.life, s = 0.016 * K * q.s;
      c.save();
      c.globalAlpha = a;
      c.translate(q.x, q.y);
      c.rotate(f.rot + f.t * 2);
      c.strokeStyle = '#fffaf0';
      c.lineWidth = Math.max(1, s * 0.25);
      c.lineCap = 'round';
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 0.6, -s * 0.3 + i * s * 0.2, s * 1.1, -s * 0.5 + i * s * 0.35); c.stroke(); }
      c.restore();
    }
    c.restore();
    drawTool(c, cm, now);
  };

  // the tool under your pointer (shown while you're over Pip or pressing)
  let toolAng = 0;
  function drawTool(c, cm, now) {
    const p = care.pointer;
    if (!p) return;
    if (!care.down && !stage.pick(cm, p.x, p.y)) return;
    const at = care.hit?.at || pet.headPos();
    const s = cm.p(at.x, at.y, at.z).s * K * (care.tool === 'hand' ? 2 : 1.6);
    const moving = care.down && pet.touch ? Math.hypot(pet.touch.push.x, pet.touch.push.y) : 0;
    const want = pet.touch && moving > 0.15 ? Math.atan2(-pet.touch.push.y, pet.touch.push.x) : toolAng;
    toolAng += Math.atan2(Math.sin(want - toolAng), Math.cos(want - toolAng)) * 0.15;
    c.save();
    c.translate(p.x, p.y);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.strokeStyle = '#5a3b28';
    c.lineWidth = Math.max(1.5, s * 0.006);
    if (care.tool === 'brush') {
      // a wooden paddle brush, bristles down into the fur, the handle trailing behind the stroke
      c.rotate(toolAng + Math.PI);
      const press = care.down ? 0.85 : 1;
      c.fillStyle = '#b07848';
      c.beginPath(); c.roundRect(0.05 * s, -0.012 * s, 0.11 * s, 0.024 * s, 0.012 * s); c.fill(); c.stroke();
      c.fillStyle = '#c98b5e';
      c.beginPath(); c.ellipse(0, 0, 0.06 * s, 0.038 * s * press, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#f2e3cf';
      for (let i = -3; i <= 3; i++) for (let j = -1; j <= 1; j++) { c.beginPath(); c.arc(i * 0.014 * s, j * 0.016 * s * press, 0.0045 * s, 0, Math.PI * 2); c.fill(); }
    } else if (care.tool === 'soap') {
      // a squishy yellow sponge with foam on top
      const sq = care.down ? 1 + Math.sin(now / 70) * 0.06 : 1;
      c.rotate(-0.25 + (care.down ? Math.sin(now / 110) * 0.15 : 0));
      c.fillStyle = '#f7d35c';
      c.beginPath(); c.roundRect(-0.05 * s * sq, -0.032 * s / sq, 0.1 * s * sq, 0.064 * s / sq, 0.02 * s); c.fill(); c.stroke();
      c.fillStyle = '#e8b93a';
      for (const [x, y] of [[-0.025, -0.01], [0.012, 0.012], [0.028, -0.014], [-0.008, 0.016]]) { c.beginPath(); c.arc(x * s, y * s, 0.005 * s, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#fff';
      for (const [x, y, r] of [[-0.03, -0.034, 0.014], [-0.008, -0.04, 0.017], [0.018, -0.036, 0.013], [0.036, -0.03, 0.01]]) { c.beginPath(); c.arc(x * s, y * s, r * s, 0, Math.PI * 2); c.fill(); c.stroke(); }
    } else {
      // an open hand, seen from above, fingers forward; it rocks gently while it strokes
      c.rotate(-0.35 + (care.down ? Math.sin(now / 160) * 0.18 : 0));
      const curl = care.down ? 0.85 : 1;
      c.fillStyle = '#f6c9a8';
      for (const [x, len, w] of [[-0.03, 0.05, 0.013], [-0.01, 0.058, 0.014], [0.01, 0.056, 0.014], [0.029, 0.046, 0.012]]) {
        c.beginPath(); c.roundRect(x * s - w * s / 2, -0.035 * s - len * s * curl, w * s, len * s * curl + 0.02 * s, w * s / 2); c.fill(); c.stroke();
      }
      c.beginPath(); c.ellipse(-0.045 * s, 0.0, 0.012 * s, 0.032 * s, -0.9, 0, Math.PI * 2); c.fill(); c.stroke(); // thumb
      c.beginPath(); c.roundRect(-0.04 * s, -0.04 * s, 0.08 * s, 0.075 * s, 0.025 * s); c.fill(); c.stroke(); // palm
      c.beginPath(); c.roundRect(-0.03 * s, 0.03 * s, 0.06 * s, 0.05 * s, 0.01 * s); c.fill(); c.stroke(); // wrist
    }
    c.restore();
  }

  // ---------------------------------------------------------------- words for the AI
  // alone: words for character-only dream mode, where the AI sees only Pip: what Pip's body does, no hand or tools
  care.describe = (now = performance.now(), alone = false) => {
    const zone = pet.touchZone, t = pet.touch;
    if (alone) return describeAlone(zone, t, now);
    if (pet.shake > 0) return 'shaking its whole body hard to fling the soap foam off, soap bubbles flying everywhere around it';
    if (zone && (t || care.down)) {
      const tool = t?.tool || care.tool;
      if (tool === 'hand') {
        if (zone === 'head') return 'being petted on the top of its head by a human hand: head bowed down into the hand, ears folded back, eyes closed, blissful';
        if (zone === 'back') return 'having its back stroked by a human hand: lying flat and stretched out long, pushing its back up into the hand, eyes closed, blissful';
        return 'rolled over onto its back with its paws in the air, getting a belly rub from a human hand, wiggling happily';
      }
      if (tool === 'brush') {
        return `${zone === 'belly' ? 'rolled over onto its back, ' : zone === 'back' ? 'lying flat and stretched out, ' : 'head bowed, '}being brushed ${PLACE[zone]} with a small wooden hairbrush, the fur fluffing up under the brush, eyes closed, content`;
      }
      return `${zone === 'belly' ? 'rolled over onto its back, ' : zone === 'back' ? 'lying flat, ' : ''}being scrubbed ${PLACE[zone]} with a soapy yellow sponge, thick white soap foam and bubbles all over its fur`;
    }
    if (care.foam.length > 20) return 'covered in patches of thick white soap foam, with soap bubbles floating up around it';
    if (now - care.brushedAt < 3000) return 'freshly brushed, its fur extra soft and fluffy';
    if (now - care.shookAt < 2500) return 'fluffy and clean after shaking off the soap, a few bubbles still floating around it';
    return '';
  };
  function describeAlone(zone, t, now) {
    if (pet.shake > 0) return 'shaking its whole body hard, ears flapping, white soap foam flying off';
    if (zone && (t || care.down)) {
      const tool = t?.tool || care.tool;
      const pose = zone === 'head' ? 'head bowed down, ears folded back, eyes closed, blissful'
        : zone === 'back' ? 'lying flat and stretched out long, back arched up, eyes closed, blissful'
          : 'rolled over onto its back with its paws in the air, tummy up, wiggling happily';
      if (tool === 'brush') return `${pose}, its fur fluffing up`;
      if (tool === 'soap') return `${pose}, thick white soap foam on its fur`;
      return pose;
    }
    if (care.foam.length > 20) return 'patches of thick white soap foam on its fur';
    if (now - care.brushedAt < 3000) return 'freshly brushed, fur extra soft and fluffy';
    return '';
  }
  care.clear = () => { care.foam.length = 0; care.bubbles.length = 0; care.tufts.length = 0; care.release(); };
  return care;
}
