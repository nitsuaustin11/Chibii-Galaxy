// Pictures of viewers' buddies for the flat panes (leaderboard, keeper card, banners), rendered
// once from the same 3D model the chibi world uses, then cached as an image.
import * as THREE from 'three';
import { Chibi, specFor } from './chibi.js';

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

/** Data URL of a viewer's buddy, or '' if 3D isn't available. size is in pixels (square). */
export function portrait(id, size = 160, mood = 'happy') {
  const key = `${id}|${size}|${mood}`;
  if (cache.has(key)) return cache.get(key);
  if (!renderer && !failed) setup();
  if (failed) return '';
  renderer.setSize(size, size, false);
  const c = new Chibi(specFor(id));
  c.shadow.removeFromParent();
  c.face.set(mood);
  c.root.rotation.y = -0.32;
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
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  cache.set(key, url);
  return url;
}

/** <img> markup for a viewer's buddy. */
export const buddyImg = (id, size = 96, cls = 'buddy') => {
  const url = portrait(id, Math.round(size * 2));
  return url ? `<img class="${cls}" src="${url}" width="${size}" height="${size}" alt="" draggable="false">` : `<span class="${cls} none"></span>`;
};
