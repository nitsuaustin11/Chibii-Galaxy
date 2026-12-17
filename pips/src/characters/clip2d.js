// A buddy that plays short see-through video clips (the ferret). Every clip starts and ends on the same idle
// picture, so the still idle and any clip can follow each other with no jump. The "turn" clip ends on the
// idle mirrored: after it the whole buddy is flipped, and the next turn (played flipped) brings it back.
// The hops and little decorations come from the normal 2D buddy (sprite2d.js); the startle pop waits for the clip.
import { createSprite2d, preloadImage } from './sprite2d.js';

// The clips a clip buddy can have (its `anims` list in characters/index.js says which it really has).
// 'walk' is a loop that walks in place: the stage moves the buddy at its studio walk speed while it plays.
export const CLIP_NAMES = ['glance', 'think', 'turn', 'startle', 'talk-left', 'talk-right', 'walk'];
const IDLE = ['glance', 'think', 'turn'];
const TALK = ['talk-left', 'talk-right'];
const FILL = { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', objectFit: 'contain', objectPosition: '50% 100%', display: 'block', userSelect: 'none' };

/** See-through WebM plays only in Chromium browsers (OBS, Chrome, Edge). Elsewhere we show the still picture. */
export function clipsSupported() {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return false;
  const v = document.createElement('video');
  if (!v.canPlayType || !v.canPlayType('video/webm; codecs="vp9"')) return false;
  return /Chrom(e|ium)\//.test(navigator.userAgent || '');
}

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list, not) => {
  const options = list.length > 1 ? list.filter((x) => x !== not) : list;
  return options[Math.floor(Math.random() * options.length)];
};

/** Build a clip buddy. `dir` is the folder holding idle.webp and the clip .webm files. */
export async function createClipCharacter(dir, { sizePx = 160, anims = CLIP_NAMES.slice(0, 6) } = {}) {
  const ALL_CLIPS = CLIP_NAMES.filter((n) => anims.includes(n));
  const IDLE_CLIPS = IDLE.filter((n) => anims.includes(n));
  const TALK_CLIPS = TALK.filter((n) => anims.includes(n));
  const media = document.createElement('div');
  Object.assign(media.style, { position: 'absolute', inset: '0', transformOrigin: '50% 50%' });

  const still = await preloadImage(`${dir}idle.webp`);
  still.alt = '';
  still.draggable = false;
  Object.assign(still.style, FILL);
  media.appendChild(still);

  const vids = {};
  for (const name of ALL_CLIPS) {
    const v = document.createElement('video');
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.setAttribute('aria-hidden', 'true');
    v.src = `${dir}${name}.webm`;
    Object.assign(v.style, FILL, { visibility: 'hidden' });
    media.appendChild(v);
    vids[name] = v;
  }

  const sprite = await createSprite2d(null, { sizePx, media, autoFlip: false, still: true });

  let facing = 1; // 1 = as drawn (looking to the viewer's right), -1 = mirrored
  let current = null; // the clip playing now
  let last = null;
  let talking = false;
  let wantStartle = false;
  let wantTurn = false;
  let lastTurnAt = -Infinity;
  let clock = 0;
  let nextIdle = rnd(2, 5);
  let destroyed = false;
  // the startle pop and spark wait for the moment the startle clip actually jumps (tuning: startleAt seconds in)
  let startleAt = 0.78;
  let sparksDue = false, sparksBy = 0;

  function showStill() {
    media.style.transform = facing < 0 ? 'scaleX(-1)' : '';
    still.style.visibility = 'visible';
    for (const v of Object.values(vids)) v.style.visibility = 'hidden';
  }

  function play(name) {
    const v = vids[name];
    if (!v || destroyed) return;
    current = name;
    last = name;
    const token = {};
    v._token = token;
    const reveal = () => {
      if (v._token !== token || current !== name) return;
      v.style.visibility = 'visible';
      still.style.visibility = 'hidden';
    };
    v.onplaying = reveal;
    v.onended = () => {
      if (v._token !== token) return;
      v.pause();
      if (name === 'turn') facing = -facing;
      current = null;
      showStill();
    };
    try { v.currentTime = 0; } catch { /* not loaded yet */ }
    const p = v.play();
    if (p && p.catch) p.catch(() => { if (current === name) { current = null; showStill(); } });
  }

  function stopClip() {
    if (!current) return;
    const v = vids[current];
    v._token = null;
    v.pause();
    current = null;
    showStill();
  }

  function setTuning(t) {
    if (t && Number.isFinite(Number(t.startleAt))) startleAt = Number(t.startleAt);
    if (t && Number.isFinite(Number(t.feetX))) media.style.transformOrigin = `${t.feetX * 100}% 50%`; // a mirror keeps its feet in place
    sprite.setTuning({ ...t, startleAt: 0 }); // the clip's own clock times the startle, not a delay
  }

  function setMood(m) {
    if (m !== 'surprised' || !vids.startle) sprite.setMood(m); // no startle clip: pop at once
    if (m === 'surprised' && !vids.startle) return;
    if (m === 'surprised') {
      sparksDue = true;
      sparksBy = clock + 2.5; // if the clip can't play, go off anyway
      wantStartle = true;
      if (current && current !== 'turn' && !TALK_CLIPS.includes(current)) stopClip();
    }
  }

  let walking = 0; // -1 / 1 while walking along an edge, 0 standing
  function walk(d) {
    const want = d ? Math.sign(d) : 0;
    if (want === walking) return;
    walking = want;
    if (walking) {
      if (facing !== walking) { facing = walking; if (!current) showStill(); }
      if (current && current !== 'walk') stopClip();
    } else if (current === 'walk') stopClip();
    if (!vids.walk) sprite.walk(walking); // no walk clip: lean that way like a picture buddy
  }

  function talk(on) {
    talking = !!on;
    sprite.talk(on);
    if (talking && current && IDLE_CLIPS.includes(current) && current !== 'turn') stopClip();
  }

  function look(x) {
    sprite.look(x);
    const n = Number(x);
    // turn to face where it looks, but calmly: at most one turn every 8 seconds
    if (Number.isFinite(n) && Math.abs(n) >= 0.5 && Math.sign(n) !== facing && !talking && clock - lastTurnAt > 8) wantTurn = true;
  }

  function update(dt, t) {
    if (destroyed) return;
    sprite.update(dt, t);
    clock = Number.isFinite(t) ? t : clock + (Number(dt) || 0);
    if (sparksDue && ((current === 'startle' && vids.startle.currentTime >= startleAt) || clock > sparksBy)) {
      sparksDue = false;
      sprite.setMood('surprised');
    }
    if (current) return;
    if (wantStartle && vids.startle) { wantStartle = false; play('startle'); return; }
    if (walking && vids.walk) { play('walk'); return; } // loops: each time it ends, the next frame starts it again
    if (walking) return; // no idle glances or turns mid-walk
    if (talking && TALK_CLIPS.length) { play(pick(TALK_CLIPS, last)); return; }
    if (wantTurn) { wantTurn = false; lastTurnAt = clock; nextIdle = clock + rnd(4, 8); play('turn'); return; }
    if (clock >= nextIdle && IDLE_CLIPS.length) {
      nextIdle = clock + rnd(4, 9);
      const name = pick(IDLE_CLIPS, last);
      if (name === 'turn') lastTurnAt = clock;
      play(name);
    }
  }

  function destroy() {
    destroyed = true;
    for (const v of Object.values(vids)) {
      v.onplaying = v.onended = null;
      v.pause();
      v.removeAttribute('src');
      v.load();
    }
    sprite.destroy();
  }

  showStill();
  return { ...sprite, setMood, setTuning, talk, look, walk, update, destroy };
}
