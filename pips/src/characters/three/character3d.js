// One 3D buddy in its own small see-through canvas. The canvas is a bit bigger than the box (above and to the
// sides) so hops and stretches never get cut off; the box itself is what the overlay engine places.
import * as THREE from 'three';
import { Chibi, closeupSpec } from './chibi.js';
import { DEFAULT_DESIGN, STARTERS } from './parts.js';

const starter = (name) => STARTERS.find((s) => s.name === name).design;

// The looks of the 3D buddies (built from the same parts as the game's chibis)
export const DESIGNS = {
  pip: { ...DEFAULT_DESIGN, color: 'snow', ears: 'tall', top: 'none', eyes: 'shiny', mouth: 'cat', extra: 'bow', feet: 'paws' },
  ember: { ...starter('Fox'), color: 'peach' },
  mocha: starter('Penguin'),
};

const MOODS = ['content', 'happy', 'joy', 'sad', 'surprised'];
const PAD_TOP = 0.35; // extra canvas above the box, as a share of the box
const PAD_SIDE = 0.2; // extra canvas on each side
const FOOT = 0.035; // a sliver below the feet so the ink outline under them is not cut

/** Build a 3D buddy (throws if WebGL is not available, so the caller can fall back to a picture). */
export function create3d(id, { sizePx }) {
  const el = document.createElement('div');
  el.className = 'sb-character sb-3d';
  Object.assign(el.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '50% 100%', pointerEvents: 'none', overflow: 'visible' });

  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'absolute', display: 'block', pointerEvents: 'none' });
  el.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: false });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();

  const chibi = new Chibi(closeupSpec(DESIGNS[id] || DESIGNS.pip));
  chibi.shadow.visible = false; // nothing see-through on the chroma colour
  chibi.root.rotation.y = 0;
  scene.add(chibi.root);

  // how tall and wide the chibi is, in its own units (feet at y = 0)
  chibi.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(chibi.squash);
  const tall = box.max.y;
  const halfWide = Math.max(-box.min.x, box.max.x);
  // one box = this many units: the head sits just under the top, and wide buddies still fit
  const unitsPerBox = Math.max(tall * 1.04 + FOOT, halfWide * 2 * 1.02);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 20);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);

  let size = 0;
  function setSize(px) {
    const n = Number(px);
    size = Number.isFinite(n) ? Math.round(Math.min(2000, Math.max(16, n))) : 160;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    const cw = size * (1 + PAD_SIDE * 2), ch = size * (1 + PAD_TOP);
    Object.assign(canvas.style, { left: `${-size * PAD_SIDE}px`, top: `${-size * PAD_TOP}px`, width: `${cw}px`, height: `${ch}px` });
    renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
    renderer.setSize(cw, ch, false);
    const u = unitsPerBox;
    camera.left = -u * (0.5 + PAD_SIDE);
    camera.right = u * (0.5 + PAD_SIDE);
    camera.bottom = -FOOT;
    camera.top = -FOOT + u * (1 + PAD_TOP);
    camera.updateProjectionMatrix();
  }
  setSize(sizePx);

  // ---------- moods and talking ----------
  let mood = 'happy';
  let talking = false, nextMouth = 0, mouthOpen = false;
  const openFace = () => (mood === 'joy' ? 'happy' : mood === 'sad' ? 'sad' : 'joy');

  function setMood(m) {
    if (!MOODS.includes(m)) return;
    mood = m;
    chibi.setBaseMood(m);
    chibi.feel(m, 0.01); // show it right away, even over a passing face
    if (m === 'joy') chibi.hop(0.14);
    else if (m === 'surprised') chibi.kick(-0.16);
    else if (m === 'sad') chibi.kick(0.1);
    else chibi.kick(0.08);
  }
  function talk(on) {
    talking = !!on;
    if (!talking) { mouthOpen = false; chibi.face?.set(chibi.mood); }
  }
  function look(x) {
    const n = Number(x);
    chibi.yawTarget = Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) * 0.55 : 0;
  }
  function hop() { chibi.hop(0.14); }

  let lastT = null;
  function update(dt, t) {
    if (destroyed) return;
    const time = Number.isFinite(t) ? t : (lastT ?? 0) + (Number(dt) || 0);
    const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : time - (lastT ?? time)));
    lastT = time;
    chibi.update(step, time, null);
    if (talking && time > nextMouth) {
      // the mouth pops open and shut while words come out, with a tiny bob
      mouthOpen = !mouthOpen;
      chibi.face?.set(mouthOpen ? openFace() : chibi.mood);
      if (mouthOpen) chibi.kick(0.05);
      nextMouth = time + 0.09 + Math.random() * 0.08;
    }
    renderer.render(scene, camera);
  }

  let destroyed = false;
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    // free the graphics memory: shapes, paints, the face picture and the canvas itself
    const geos = new Set(), mats = new Set();
    chibi.root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    });
    chibi.dispose();
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
    el.remove();
  }

  update(0, 0);
  return { el, setSize, setMood, talk, look, hop, update, destroy };
}
