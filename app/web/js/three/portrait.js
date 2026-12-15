// Pictures of viewers' buddies for the flat panes (leaderboard, keeper card, banners), rendered
// once from the same 3D model the chibi world uses, then cached as an image.
import * as THREE from 'three';
import { Chibi, specFor, closeupSpec, centralSpec } from './chibi.js';
import { encode } from './parts.js';

let renderer = null, scene = null, camera = null, failed = false;
const cache = new Map();

function setup() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(1);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(22, 1, 0.1, 60);
  } catch {
    failed = true;
  }
}

/** Data URL of a picture of any chibi spec, or '' if 3D isn't available. size is in pixels (square). */
export function render(spec, size = 160, mood = 'happy', yaw = -0.32) {
  if (!renderer && !failed) setup();
  if (failed) return '';
  renderer.setSize(size, size, false);
  const c = new Chibi(spec);
  c.shadow.removeFromParent();
  c.face.set(mood);
  c.root.rotation.y = yaw;
  scene.add(c.root);
  c.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(c.root);
  const mid = box.getCenter(new THREE.Vector3());
  const span = Math.max(box.max.y - box.min.y, (box.max.x - box.min.x) * 0.95);
  const dist = (span * 0.56) / Math.tan(THREE.MathUtils.degToRad(11));
  camera.position.set(mid.x, mid.y + span * 0.18, mid.z + dist);
  camera.lookAt(mid);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  c.dispose();
  return url;
}

function cached(key, make) {
  if (cache.has(key)) return cache.get(key);
  const url = make();
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  if (url) cache.set(key, url);
  return url;
}

/** Data URL of a viewer's buddy at a level. */
export const portrait = (id, size = 160, mood = 'happy', lv = 1) => cached(`${id}|${lv}|${size}|${mood}`, () => render(specFor(id, { lv }), size, mood));

/** Data URL of the central chibi at an evolution count. */
export const centralPortrait = (index, size = 120) => cached(`central|${index}|${size}`, () => render(centralSpec(index), size, 'happy', -0.25));

/** Data URL of a design (the studio's thumbnails and saved characters). */
export const designPortrait = (design, size = 160, mood = 'happy') => cached(`${encode(design)}|${size}|${mood}`, () => render({ ...closeupSpec(design), faceSize: size >= 200 ? 512 : 256 }, size, mood));

/** <img> markup for a viewer's buddy. */
export const buddyImg = (id, size = 96, cls = 'buddy', lv = 1) => {
  const url = portrait(id, Math.round(size * 2), 'happy', lv);
  return url ? `<img class="${cls}" src="${url}" width="${size}" height="${size}" alt="" draggable="false">` : `<span class="${cls} none"></span>`;
};
