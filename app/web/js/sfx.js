// Little sound effects and Pip's chirpy voice, made in the browser from code (no sound files, nothing to buy).
// Volumes come from the control page (localStorage cg-sfx-vol / cg-voice-vol, 0-100) and update live.
// Browsers keep a page silent until it is clicked once: until then a small "click for sound" chip shows.

let ctx = null, master = null;
const vol = (key, def) => {
  const v = Number(localStorage.getItem(key));
  return (Number.isFinite(v) && localStorage.getItem(key) !== null ? v : def) / 100;
};
let sfxVol = vol('cg-sfx-vol', 60), voiceVol = vol('cg-voice-vol', 70);
addEventListener('storage', (e) => {
  if (e.key === 'cg-sfx-vol') sfxVol = vol('cg-sfx-vol', 60);
  if (e.key === 'cg-voice-vol') voiceVol = vol('cg-voice-vol', 70);
});

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createDynamicsCompressor(); // keeps piles of sounds from clipping
    master.connect(ctx.destination);
  }
  return ctx;
}

/** Shows a tiny chip until the page may play sound. Call once per pane that makes sound. */
export function soundChip(parent) {
  const chip = document.createElement('button');
  chip.className = 'cg-sound-chip';
  chip.textContent = '🔈 click for sound';
  Object.assign(chip.style, {
    position: 'absolute', right: '8px', bottom: '8px', zIndex: 50, font: '700 13px var(--cg-font, sans-serif)',
    padding: '4px 10px', borderRadius: '999px', border: '2px solid #5a3a22', background: '#fff8e8', color: '#5a3a22', cursor: 'pointer', opacity: 0.85,
  });
  parent.append(chip);
  const update = () => { chip.style.display = ctx && ctx.state === 'running' ? 'none' : ''; };
  const wake = () => { audio()?.resume().then(update); };
  addEventListener('pointerdown', wake);
  addEventListener('keydown', wake);
  chip.onclick = wake;
  wake(); // works straight away if the browser already allows sound
  setInterval(update, 1000);
}

// ---------------------------------------------------------------- building blocks
const now = () => ctx.currentTime;
function tone({ f = 440, f2 = null, type = 'sine', at = 0, dur = 0.12, gain = 0.3, attack = 0.005, bus = 'sfx' }) {
  const t = now() + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const v = gain * (bus === 'voice' ? voiceVol : sfxVol);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise({ at = 0, dur = 0.2, gain = 0.25, from = 3000, to = 300, q = 1 }) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = now() + at;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(gain * sfxVol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}
const N = (semis) => 523.25 * 2 ** (semis / 12); // semitones above C5

// ---------------------------------------------------------------- the sounds
const SOUNDS = {
  // someone new joined in (their welcome card)
  join: () => { tone({ f: N(7), f2: N(12), dur: 0.09, gain: 0.22 }); tone({ f: N(12), f2: N(19), at: 0.08, dur: 0.12, gain: 0.2 }); },
  follow: () => { tone({ f: N(12), type: 'triangle', dur: 0.18, gain: 0.3 }); tone({ f: N(16), type: 'triangle', at: 0.12, dur: 0.28, gain: 0.3 }); },
  share: () => { noise({ dur: 0.28, gain: 0.18, from: 600, to: 4000 }); tone({ f: N(19), at: 0.2, dur: 0.14, gain: 0.18 }); },
  gift: () => [0, 4, 7, 12, 16].forEach((s, i) => tone({ f: N(s + 7), type: 'triangle', at: i * 0.055, dur: 0.22, gain: 0.2 })),
  bigGift: () => {
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone({ f: N(s), type: 'triangle', at: i * 0.06, dur: 0.3, gain: 0.22 }));
    tone({ f: N(24), type: 'sine', at: 0.42, dur: 0.6, gain: 0.18 });
  },
  levelup: () => [0, 4, 7, 12].forEach((s, i) => tone({ f: N(s), type: 'square', at: i * 0.07, dur: 0.12, gain: 0.07 })),
  shout: () => { tone({ f: N(7), type: 'square', dur: 0.1, gain: 0.07 }); tone({ f: N(7), type: 'square', at: 0.12, dur: 0.1, gain: 0.07 }); tone({ f: N(12), type: 'square', at: 0.24, dur: 0.3, gain: 0.08 }); },
  achievement: () => { tone({ f: N(16), dur: 0.5, gain: 0.18 }); tone({ f: N(23), at: 0.1, dur: 0.6, gain: 0.14 }); },
  evolve: () => { for (let i = 0; i < 8; i++) tone({ f: N(i * 2 + 4), at: i * 0.045, dur: 0.18, gain: 0.12 }); },
  // the villain is beaten: a big bonk, then a sad trombone-ish slide
  ko: () => {
    noise({ dur: 0.18, gain: 0.45, from: 1800, to: 120, q: 0.7 });
    tone({ f: 180, f2: 45, type: 'sine', dur: 0.35, gain: 0.55 });
    tone({ f: N(-5), f2: N(-7), type: 'sawtooth', at: 0.45, dur: 0.28, gain: 0.07 });
    tone({ f: N(-7), f2: N(-9), type: 'sawtooth', at: 0.75, dur: 0.28, gain: 0.07 });
    tone({ f: N(-9), f2: N(-14), type: 'sawtooth', at: 1.05, dur: 0.55, gain: 0.07 });
  },
  poof: () => { noise({ dur: 0.45, gain: 0.3, from: 5000, to: 400, q: 0.6 }); [12, 19, 24, 31].forEach((s, i) => tone({ f: N(s), at: 0.1 + i * 0.05, dur: 0.25, gain: 0.1 })); },
  tick: () => { tone({ f: 1250, type: 'sine', dur: 0.05, gain: 0.25 }); tone({ f: 700, type: 'triangle', dur: 0.06, gain: 0.15 }); },
  appear: () => {
    tone({ f: N(-12), f2: N(-5), type: 'sawtooth', dur: 0.4, gain: 0.06 });
    [0, 3, 7, 12].forEach((s, i) => tone({ f: N(s - 5), type: 'square', at: 0.3 + i * 0.09, dur: 0.16, gain: 0.07 }));
  },
};

// austin: "too many dings". Each sound waits a while before it can play again, and small sounds keep at least
// 1.5 seconds apart from each other, so a busy LIVE still sounds calm. The villain's K.O. show always plays.
const GAP = { join: 6000, gift: 3000, bigGift: 2000, shout: 5000, follow: 4000, share: 4000, evolve: 3000, levelup: 8000, achievement: 8000, tick: 0, ko: 0, poof: 0, appear: 0 };
const IMPORTANT = new Set(['ko', 'poof', 'appear', 'tick', 'bigGift', 'evolve']);
const SMALL_GAP = 1500;
const last = {};
let lastSmall = 0;
export function play(name) {
  if (!SOUNDS[name] || !audio() || ctx.state !== 'running' || sfxVol <= 0) return;
  const t = performance.now();
  if (t - (last[name] || 0) < (GAP[name] ?? 2000)) return;
  if (!IMPORTANT.has(name)) {
    if (t - lastSmall < SMALL_GAP) return;
    lastSmall = t;
  }
  last[name] = t;
  SOUNDS[name]();
}

/** The fx the game sends -> which sound. */
export function soundFor(f) {
  switch (f.kind) {
    case 'hello': return f.isNew ? 'join' : null; // only brand-new keepers, not everyone's first like of the stream
    case 'follow': return 'follow';
    case 'share': return 'share';
    case 'gift': return (f.diamonds || 0) >= 99 ? 'bigGift' : (f.diamonds || 0) >= 5 ? 'gift' : null; // roses stay quiet
    case 'likeShout': return 'shout';
    case 'evolve': return 'evolve';
    // level ups and achievements happen all the time: no sound
    default: return null;
  }
}

// ---------------------------------------------------------------- Pip's voice
/**
 * Chirpy murmurs for a line of text: one tiny squeak per syllable, its pitch from the letters, so the same
 * line always sounds the same. Returns how long it lasts (seconds), so the speech bubble can type along.
 */
export function chirp(text, { pitch = 880, speed = 0.075 } = {}) {
  const syl = String(text).toLowerCase().match(/[a-z]*?[aeiouy]+[^aeiouy\s]*|\d+/g) || [];
  const n = Math.min(syl.length, 28);
  const dur = n * speed;
  if (!audio() || ctx.state !== 'running' || voiceVol <= 0) return dur;
  let at = 0;
  for (let i = 0; i < n; i++) {
    const s = syl[i];
    const h = [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
    const f = pitch * 2 ** (((h % 9) - 3) / 12) * (i === n - 1 && /\?/.test(text) ? 1.25 : 1);
    tone({ f, f2: f * (h % 2 ? 1.18 : 0.86), type: h % 3 ? 'sine' : 'triangle', at, dur: speed * 0.85, gain: 0.22, attack: 0.008, bus: 'voice' });
    at += speed * (0.85 + ((h % 5) / 20));
  }
  return at;
}

/** The tiny boing when Pip hops. */
export const boing = () => {
  if (!audio() || ctx.state !== 'running' || voiceVol <= 0) return;
  tone({ f: 420, f2: 900, type: 'sine', dur: 0.14, gain: 0.12, bus: 'voice' });
};
