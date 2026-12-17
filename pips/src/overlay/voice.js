// The buddy's chirpy voice and a little "boing", made in the browser from code (no sound files).
// Browsers keep a page silent until it is clicked once: until then a small "click for sound" chip shows.
// Volume is passed in on every call (it comes from the overlay's sound settings, 0..1).

let ctx = null, master = null;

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

const running = () => !!ctx && ctx.state === 'running';
const vol01 = (v, d = 0.6) => (Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : d);

function tone({ f = 440, f2 = null, type = 'sine', at = 0, dur = 0.12, gain = 0.3, attack = 0.005, volume = 0.6 }) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * volume), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// Voice styles the streamer can pick. pitch/speed multiply the character's own; up/down shape each squeak.
export const STYLES = {
  chirp: { pitch: 1, speed: 1, up: 1.18, down: 0.86, wave: null, gain: 0.22 },
  bubbly: { pitch: 1.12, speed: 0.85, up: 1.3, down: 1.08, wave: 'sine', gain: 0.22 },
  squeaky: { pitch: 1.5, speed: 0.75, up: 1.22, down: 0.95, wave: 'triangle', gain: 0.18 },
  sleepy: { pitch: 0.72, speed: 1.45, up: 1.04, down: 0.78, wave: 'sine', gain: 0.24 },
  robot: { pitch: 0.85, speed: 0.95, up: 1, down: 1, wave: 'square', gain: 0.07 },
};

/**
 * Chirpy murmurs for a line of text: one tiny squeak per syllable, its pitch from the letters, so the same line
 * always sounds the same. Returns how long it lasts (seconds), so the speech bubble can type along.
 * pitch: base pitch in Hz (880 = Pip). volume: 0..1. style: one of STYLES.
 */
export function chirp(text, { pitch = 880, volume = 0.6, speed = 0.075, style = 'chirp' } = {}) {
  const st = STYLES[style] || STYLES.chirp;
  speed *= st.speed;
  pitch = (Number(pitch) || 880) * st.pitch;
  const s = String(text ?? '');
  const syl = s.toLowerCase().match(/[a-z]*?[aeiouy]+[^aeiouy\s]*|\d+/g) || [];
  const n = Math.min(syl.length, 28);
  const dur = n * speed;
  const v = vol01(volume);
  const base = Math.min(2000, Math.max(200, Number(pitch) || 880));
  if (!running() || v <= 0) return dur;
  let at = 0;
  for (let i = 0; i < n; i++) {
    const h = [...syl[i]].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
    const f = base * 2 ** (((h % 9) - 3) / 12) * (i === n - 1 && /\?/.test(s) ? 1.25 : 1);
    tone({ f, f2: f * (h % 2 ? st.up : st.down), type: st.wave || (h % 3 ? 'sine' : 'triangle'), at, dur: speed * 0.85, gain: st.gain, attack: 0.008, volume: v });
    at += speed * (0.85 + (h % 5) / 20);
  }
  return at;
}

/** The tiny boing when the buddy pops in or hops. */
export function boing({ volume = 0.6 } = {}) {
  const v = vol01(volume);
  if (!running() || v <= 0) return;
  tone({ f: 420, f2: 900, type: 'sine', dur: 0.14, gain: 0.12, volume: v });
}

/** A happy little ta-da for celebrations (a follow, a gift, a raid...). */
export function tada({ volume = 0.6 } = {}) {
  const v = vol01(volume);
  if (!running() || v <= 0) return;
  [784, 988, 1319].forEach((f, i) => tone({ f, type: 'triangle', at: i * 0.09, dur: i === 2 ? 0.32 : 0.1, gain: 0.14, volume: v }));
}

/** Shows a tiny chip until the page may play sound. Returns { remove() }. */
export function soundChip(parent) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'sb-sound-chip';
  chip.textContent = '🔈 click for sound';
  Object.assign(chip.style, {
    position: 'absolute', right: '8px', bottom: '8px', zIndex: '50', font: '600 13px system-ui, sans-serif',
    padding: '4px 10px', borderRadius: '999px', border: '2px solid #17141f', background: '#ffffff', color: '#17141f',
    cursor: 'pointer', pointerEvents: 'auto',
  });
  parent.append(chip);
  const update = () => { chip.style.display = running() ? 'none' : ''; };
  const wake = () => { const a = audio(); if (a) a.resume().then(update, () => {}); };
  addEventListener('pointerdown', wake);
  addEventListener('keydown', wake);
  chip.addEventListener('click', wake);
  wake(); // works straight away if the browser already allows sound
  const timer = setInterval(update, 1000);
  return {
    remove() {
      clearInterval(timer);
      removeEventListener('pointerdown', wake);
      removeEventListener('keydown', wake);
      chip.remove();
    },
  };
}
