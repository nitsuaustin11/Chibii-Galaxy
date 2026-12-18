// The 3D room and the bunny, drawn with three.js in the same toon look as Chibi Galaxy (flat pastel fills, warm
// shade, brown ink outlines). The game itself still lives in world.js (ball physics, treats, the box, bowl and
// cushion) and bunny.js (the bunny's rig); this file only draws them.
//
// The camera is the exact same pinhole camera as world.js's makeCamera, so clicks, the ball drag, petting and dream
// mode's close-up all line up with the 3D picture with no changes. world.js has x running left to right as you look
// into the room; three.js's camera, looking the same way, has x running right to left, so every x is flipped (M).
import * as THREE from '/vendor/three/three.module.js';
import { toon, inked, outline, blobShadow, INK } from './toon.js';
import { ROOM, CAMERA_POS } from './world.js';
import { HEAD_R, EAR_LEN, K } from './bunny.js';
import { addFur, FUR_TIME } from './fur.js';

const M = (x, y, z) => new THREE.Vector3(-x, y, z);
/** The flat green behind the bunny in dream mode's character layer (keyed out again afterwards). */
export const GREEN = 0x00b140;
const MV = (v) => M(v.x, v.y, v.z);
const FUR = 0xfffaf0, FUR_SHADE = 0xe9d6bd, EAR_PINK = 0xf6b6b2;

// ---------------------------------------------------------------- textures drawn once on canvases
function canvasTex(w, h, paint, repeat = null) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const woodTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#e2c49c';
  g.fillRect(0, 0, w, h);
  const rows = 6;
  for (let i = 0; i < rows; i++) {
    const y = (i * h) / rows;
    g.fillStyle = i % 2 ? '#dcbb91' : '#e6caa4';
    g.fillRect(0, y, w, h / rows);
    g.strokeStyle = 'rgba(140, 95, 60, .35)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    const cut = ((i * 197) % w);
    g.beginPath(); g.moveTo(cut, y); g.lineTo(cut, y + h / rows); g.stroke();
    g.strokeStyle = 'rgba(160, 115, 75, .12)';
    g.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) {
      const yy = y + (h / rows) * (0.25 + k * 0.25);
      g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + 4, w * 0.6, yy - 4, w, yy); g.stroke();
    }
  }
}, [1.5, 3]);
const wallTex = () => canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#f7ecdc';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#efdfc8';
  for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 28, h);
  g.fillStyle = 'rgba(214, 186, 150, .5)';
  for (let x = 30; x < w; x += 64) g.fillRect(x, 0, 2, h);
}, [3, 1]);
const rugTex = () => canvasTex(512, 384, (g, w, h) => {
  const r = 70;
  g.fillStyle = '#fbf3e3';
  g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, r); g.fill();
  g.strokeStyle = '#e7b48a';
  g.lineWidth = 9;
  g.beginPath(); g.roundRect(44, 44, w - 88, h - 88, r * 0.6); g.stroke();
  g.strokeStyle = 'rgba(225, 205, 175, .9)';
  g.lineWidth = 4;
  g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, r); g.stroke();
  g.fillStyle = 'rgba(230, 210, 180, .45)';
  for (let i = 0; i < 120; i++) { g.beginPath(); g.ellipse((i * 97) % w, (i * 61) % h, 7, 2, (i % 7) * 0.4, 0, 6.3); g.fill(); }
});
const skyTex = () => canvasTex(256, 256, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#a8d5f0');
  grd.addColorStop(1, '#e6f4fb');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.9)';
  for (const [x, y, s] of [[60, 80, 1], [180, 60, 0.7], [150, 150, 0.8]]) {
    g.beginPath();
    g.ellipse(x, y, 34 * s, 13 * s, 0, 0, 6.3);
    g.ellipse(x + 20 * s, y - 8 * s, 22 * s, 13 * s, 0, 0, 6.3);
    g.fill();
  }
  g.fillStyle = '#b9d9a8';
  g.beginPath(); g.ellipse(70, 260, 140, 60, 0, 0, 6.3); g.ellipse(220, 270, 120, 70, 0, 0, 6.3); g.fill();
});
const ballTex = () => canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#f08e7e';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff4e6';
  g.fillRect(0, h * 0.42, w, h * 0.16);
  g.fillStyle = '#f6c45f';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(w * (0.125 + i * 0.25), h * 0.2, 9, 0, 6.3); g.fill(); g.beginPath(); g.arc(w * (0.25 + i * 0.25), h * 0.8, 9, 0, 6.3); g.fill(); }
});

// ---------------------------------------------------------------- the face, painted like a sticker on the head
// The patch covers 2.0 radians across and 1.7 radians up and down the front of the head; canvas centre = nose line.
const FACE_W = 2.0, FACE_H = 1.7, FS = 256;
function faceKey(b) {
  const sleeping = b.mood === 'sleepy' && b.pose === 'lie';
  let eyes = 'open';
  if (b.blink > 0 || sleeping) eyes = 'closed';
  else if (b.pettedBy || b.purr) eyes = 'happy';
  else if (b.mood === 'grumpy') eyes = 'grumpy';
  else if (b.mood === 'sad') eyes = 'sad';
  else if (b.mood === 'excited') eyes = 'sparkle';
  let mouth = 'small';
  if (b.chomp > 0) mouth = Math.sin(b.t * 18) > 0 ? 'open' : 'small';
  else if (b.mood === 'excited' || (b.mood === 'happy' && b.pettedBy)) mouth = 'open';
  else if (b.mood === 'sad' || b.mood === 'grumpy') mouth = 'frown';
  const blush = b.mood === 'shy' || b.pettedBy ? 1.3 : 1;
  return `${eyes}|${mouth}|${blush}`;
}
function paintFace(g, key) {
  const [eyes, mouth, blushS] = key.split('|');
  const X = (a) => FS / 2 + (a / FACE_W) * FS, Y = (a) => FS / 2 - (a / FACE_H) * FS; // radians to pixels
  g.clearRect(0, 0, FS, FS);
  // blush
  g.fillStyle = 'rgba(246, 168, 150, .62)';
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X(s * 0.66), Y(-0.2), 20 * blushS, 15 * blushS, 0, 0, 6.3); g.fill(); }
  // eyes
  const ink = '#2b1d14';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const x = X(s * 0.44), y = Y(0.04);
    g.strokeStyle = ink;
    g.fillStyle = ink;
    if (eyes === 'closed') {
      g.lineWidth = 4.5;
      g.beginPath(); g.arc(x, y - 4, 11, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    } else if (eyes === 'happy') {
      g.lineWidth = 4.5;
      g.beginPath(); g.arc(x, y + 6, 11, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke();
    } else {
      g.beginPath(); g.ellipse(x, y, 12.5, 15.5, 0, 0, 6.3); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(x - 4, y - 6, eyes === 'sparkle' ? 5 : 4.2, 0, 6.3); g.fill();
      if (eyes === 'sparkle') { g.beginPath(); g.arc(x + 4, y + 5, 2.2, 0, 6.3); g.fill(); }
      if (eyes === 'grumpy') { g.fillStyle = '#fffaf0'; g.fillRect(x - 13, y - 16, 26, 13); g.strokeStyle = ink; g.lineWidth = 3.5; g.beginPath(); g.moveTo(x - 12, y - 3); g.lineTo(x + 12, y - 3); g.stroke(); }
      if (eyes === 'sad') { g.strokeStyle = ink; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 11 * s * -1, y - 22); g.lineTo(x + 10 * s * -1, y - 27); g.stroke(); }
    }
  }
  // nose
  const nx = X(0), ny = Y(-0.16);
  g.fillStyle = '#f39aa0';
  g.beginPath(); g.moveTo(nx - 6, ny - 3); g.lineTo(nx + 6, ny - 3); g.lineTo(nx, ny + 4); g.closePath(); g.fill();
  // mouth
  g.strokeStyle = '#6b4330';
  g.lineWidth = 2.6;
  const my = ny + 5;
  if (mouth === 'open') {
    g.fillStyle = '#9c4a43';
    g.beginPath(); g.moveTo(nx - 8, my + 2); g.quadraticCurveTo(nx, my + 18, nx + 8, my + 2); g.closePath(); g.fill();
    g.fillStyle = '#f59c98';
    g.beginPath(); g.ellipse(nx, my + 10, 4.5, 3, 0, 0, 6.3); g.fill();
  } else if (mouth === 'frown') {
    g.beginPath(); g.moveTo(nx, my); g.lineTo(nx, my + 4); g.moveTo(nx - 7, my + 10); g.quadraticCurveTo(nx, my + 3, nx + 7, my + 10); g.stroke();
  } else {
    g.beginPath(); g.moveTo(nx, my); g.lineTo(nx, my + 4); g.moveTo(nx - 6, my + 8); g.quadraticCurveTo(nx - 3, my + 4, nx, my + 4); g.quadraticCurveTo(nx + 3, my + 4, nx + 6, my + 8); g.stroke();
  }
  // whiskers, faint
  g.strokeStyle = 'rgba(120, 90, 70, .45)';
  g.lineWidth = 1.4;
  for (const s of [-1, 1]) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(X(s * 0.86), Y(-0.12 + k * 0.03)); g.lineTo(X(s * 0.99), Y(-0.1 + k * 0.07)); g.stroke(); }
}

// ---------------------------------------------------------------- building the scene
export function makeStage(world, bunny) {
  const scene = new THREE.Scene();
  const roomG = new THREE.Group(), thingsG = new THREE.Group(), bunnyG = new THREE.Group();
  const movingG = new THREE.Group(); // the ball and treats: the things that move (drawn over a painted room picture)
  scene.add(roomG, thingsG, bunnyG, movingG);
  const { x0, x1, z0, z1, wallH } = ROOM;

  // room: floor, walls, skirting, window
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 0.02, z1 - z0 + 1.4), toon(0xffffff, { map: woodTex(), shade: 0xe2c6a8, rim: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.copy(M(0, 0, (z1 + z0 - 1.4) / 2));
  roomG.add(floor);
  const wallMat = toon(0xffffff, { map: wallTex(), shade: 0xf1e2cc, rim: 0 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, wallH), wallMat);
  back.position.copy(M(0, wallH / 2, z1));
  back.rotation.y = Math.PI; // faces the camera
  roomG.add(back);
  for (const sx of [x0, x1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(z1 + 1.5, wallH), toon(0xffffff, { map: wallTex(), shade: 0xe9d6bc, rim: 0 }));
    w.position.copy(M(sx, wallH / 2, (z1 - 1.5) / 2));
    w.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    roomG.add(w);
  }
  const trim = toon(0xead6bb, { shade: 0xd9bf9c, rim: 0 });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.12, 0.03), trim);
  skirt.position.copy(M(0, 0.06, z1 - 0.015));
  roomG.add(skirt);
  for (const sx of [x0, x1]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, z1 + 1.5), trim);
    s.position.copy(M(sx + (sx < 0 ? 0.015 : -0.015), 0.06, (z1 - 1.5) / 2));
    roomG.add(s);
  }
  // window with a little sky, frame and curtains
  const win = new THREE.Group();
  win.position.copy(M(0, 1.275, z1 - 0.01));
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.85), new THREE.MeshBasicMaterial({ map: skyTex() }));
  sky.rotation.y = Math.PI;
  win.add(sky);
  const frameMat = toon(0xfbf6ee, { shade: 0xe8dccb });
  for (const [w, h, x, y] of [[1.2, 0.06, 0, 0.455], [1.2, 0.08, 0, -0.455], [0.06, 0.96, 0.58, 0], [0.06, 0.96, -0.58, 0], [0.035, 0.85, 0, 0], [1.1, 0.035, 0, 0]]) {
    const b = inked(new THREE.BoxGeometry(w, h, 0.04), frameMat, 0.006);
    b.position.set(x, y, -0.02);
    win.add(b);
  }
  const curtainMat = toon(0xf3e6cf, { shade: 0xe2cba9 });
  for (const s of [-1, 1]) {
    const c = inked(new THREE.BoxGeometry(0.24, 1.15, 0.03), curtainMat, 0.006);
    c.position.set(s * 0.74, 0.02, -0.05);
    win.add(c);
  }
  roomG.add(win);
  // a potted plant in the back corner (decoration only, out of the way)
  const plant = new THREE.Group();
  const pot = inked(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 24), toon(0xd98c6a), 0.008);
  pot.position.y = 0.11;
  plant.add(pot);
  const leafMat = toon(0x9cc98a, { shade: 0x76a86a });
  for (let i = 0; i < 6; i++) {
    const leaf = inked(new THREE.SphereGeometry(1, 16, 12), leafMat, 0.04);
    const a = (i / 6) * Math.PI * 2;
    leaf.scale.set(0.05, 0.13, 0.025);
    leaf.position.set(Math.cos(a) * 0.07, 0.32 + (i % 2) * 0.05, Math.sin(a) * 0.07);
    leaf.rotation.set(Math.sin(a) * 0.6, -a, Math.cos(a) * 0.6);
    plant.add(leaf);
  }
  plant.position.copy(M(x0 + 0.28, 0, z1 - 0.28));
  roomG.add(plant);
  // the rug (flat sticker on the floor)
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.7), toon(0xffffff, { decal: rugTex(), rim: 0 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.copy(M(0.05, 0.003, 1.9));
  roomG.add(rug);

  // things: box, bowl, cushion, ball, treats
  const { box, bowl, cushion, ball } = world;
  const boxMesh = inked(new THREE.BoxGeometry(box.w, box.h, box.d), toon(0xd9a873, { shade: 0xb98656 }), 0.008);
  boxMesh.position.copy(M(box.x, box.h / 2, box.z));
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.004, box.d + 0.002), toon(0xe9c99a));
  tape.position.y = box.h / 2 + 0.002;
  boxMesh.add(tape);
  thingsG.add(boxMesh);
  const boxShadow = blobShadow(0.55);
  boxShadow.position.copy(M(box.x, 0.004, box.z));
  thingsG.add(boxShadow);

  const bowlG = new THREE.Group();
  const prof = [[0.12, 0], [0.16, 0.005], [bowl.r, bowl.h], [bowl.r - 0.025, bowl.h], [bowl.r - 0.04, 0.025], [0, 0.025]].map(([x, y]) => new THREE.Vector2(x, y));
  bowlG.add(inked(new THREE.LatheGeometry(prof, 40), toon(0xf6efe2, { shade: 0xe1d3bd, side: THREE.DoubleSide }), 0.006));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(bowl.r - 0.004, bowl.r - 0.012, 0.02, 40, 1, true), toon(0xd98c6a));
  band.position.y = bowl.h - 0.03;
  bowlG.add(band);
  const food = new THREE.Group();
  const kibble = toon(0xc98a4e, { shade: 0xa86c38 });
  for (let i = 0; i < 26; i++) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), kibble);
    const a = i * 2.4, r = 0.03 + (i % 5) * 0.025;
    k.position.set(Math.cos(a) * r, 0.045 + (i % 3) * 0.008, Math.sin(a) * r);
    food.add(k);
  }
  bowlG.add(food);
  bowlG.position.copy(M(bowl.x, 0, bowl.z));
  thingsG.add(bowlG);
  const bowlShadow = blobShadow(0.3);
  bowlShadow.position.copy(M(bowl.x, 0.004, bowl.z));
  thingsG.add(bowlShadow);

  const bed = new THREE.Group();
  const rim = inked(new THREE.TorusGeometry(1, 0.32, 16, 40), toon(0xe8d2b0, { shade: 0xcfb38c }), 0.03);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.32;
  bed.add(rim);
  const pad = inked(new THREE.CylinderGeometry(0.95, 0.95, 0.3, 40), toon(0xf6ead6, { shade: 0xe5d2b5 }), 0.02);
  pad.position.y = 0.15;
  bed.add(pad);
  bed.scale.set(cushion.rx * 0.82, cushion.h * 1.5, cushion.rz * 0.82);
  bed.position.copy(M(cushion.x, 0, cushion.z));
  thingsG.add(bed);
  const bedShadow = blobShadow(0.6);
  bedShadow.position.copy(M(cushion.x, 0.004, cushion.z));
  thingsG.add(bedShadow);

  const ballMesh = inked(new THREE.SphereGeometry(ball.r, 32, 20), toon(0xffffff, { map: ballTex() }), 0.006);
  movingG.add(ballMesh);
  const ballShadow = blobShadow(ball.r * 1.6);
  movingG.add(ballShadow);

  const carrotMat = toon(0xf29a4a, { shade: 0xd9772f }), leafy = toon(0x8cc47a);
  const treats = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const c = inked(new THREE.ConeGeometry(0.028, 0.11, 12), carrotMat, 0.004);
    c.rotation.z = Math.PI / 2;
    g.add(c);
    const l = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 6), leafy);
    l.rotation.z = -Math.PI / 2;
    l.position.x = -0.07;
    g.add(l);
    g.visible = false;
    movingG.add(g);
    treats.push(g);
  }

  // ---------------------------------------------------------------- the bunny's parts
  const fur = toon(FUR, { shade: FUR_SHADE }), pinkMat = toon(EAR_PINK, { shade: 0xe79d99, rim: 0 });
  const unit = new THREE.SphereGeometry(1, 40, 28);
  const part = (mat = fur, ink = 0.035) => { const m = inked(unit, mat, ink); bunnyG.add(m); return m; };
  const haunches = [0, 1].map(() => part(fur, 0.05));
  const body = part(fur, 0.03), head = part(fur, 0.03), tail = part(toon(0xffffff, { shade: 0xeee2d2 }), 0.06);
  const feet = [0, 1, 2, 3].map(() => part(fur, 0.07));
  const ears = [0, 1].map(() => {
    const g = new THREE.Group();
    const outer = inked(unit, fur, 0.05);
    outer.scale.set(0.024 * K, EAR_LEN * 0.52, 0.052 * K);
    outer.position.y = EAR_LEN * 0.5;
    const inner = new THREE.Mesh(unit, pinkMat);
    inner.scale.set(0.012 * K, EAR_LEN * 0.4, 0.031 * K);
    inner.position.set(0.015 * K, EAR_LEN * 0.53, 0);
    g.add(outer, inner);
    bunnyG.add(g);
    return g;
  });
  // the face sticker on the front of the head (local +x is forward)
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = faceCanvas.height = FS;
  const faceG = faceCanvas.getContext('2d');
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = 4;
  const faceGeo = new THREE.SphereGeometry(1.004, 40, 30, Math.PI - FACE_W / 2, FACE_W, Math.PI / 2 - FACE_H / 2, FACE_H);
  const face = new THREE.Mesh(faceGeo, toon(0xffffff, { decal: faceTex, rim: 0 }));
  head.add(face);
  let faceNow = '';
  // fluffy fur on every soft part (not the ears, which stay smooth with their pink insides showing). The face is
  // kept bare so the eyes and expressions read.
  const COAT = { color: FUR, shade: FUR_SHADE };
  addFur(body, { ...COAT, len: 0.16, density: 36, droop: 0.05 });
  addFur(head, { ...COAT, len: 0.11, density: 34, droop: 0.02, face: true });
  for (const h of haunches) addFur(h, { ...COAT, len: 0.16, density: 22, droop: 0.05 });
  feet.forEach((f, i) => addFur(f, { ...COAT, len: i % 2 === 0 ? 0.14 : 0.18, density: 14, droop: 0.03 }));
  addFur(tail, { color: 0xffffff, shade: 0xeee2d2, layers: 18, len: 0.5, density: 16, droop: 0.06 });
  const shadow = blobShadow(0.3 * K);
  bunnyG.add(shadow);

  // orient a mesh: local x along f, local y along u (both world directions), scaled by r
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), mat = new THREE.Matrix4();
  function orient(obj, f, u, pos, sx, sy, sz) {
    X.copy(MV(f)).normalize();
    Y.copy(MV(u));
    Y.addScaledVector(X, -Y.dot(X)).normalize();
    Z.crossVectors(X, Y);
    mat.makeBasis(X, Y, Z);
    obj.quaternion.setFromRotationMatrix(mat);
    obj.position.copy(MV(pos));
    obj.scale.set(sx, sy, sz);
  }

  // ---------------------------------------------------------------- every frame: move things to where the game has them
  function sync(r = bunny.rig) {
    FUR_TIME.value = performance.now() / 1000;
    ballMesh.position.copy(M(ball.x, ball.y, ball.z));
    ballMesh.rotation.z = -ball.spin;
    ballShadow.position.copy(M(ball.x, 0.005 + (Math.abs(ball.x - box.x) < box.w / 2 && Math.abs(ball.z - box.z) < box.d / 2 ? box.h : 0), ball.z));
    const lift = Math.max(0, ball.y - ball.r - (ballShadow.position.y - 0.005));
    ballShadow.scale.setScalar(Math.max(0.4, 1 - lift * 0.8));
    food.visible = bowl.food > 0.05;
    food.scale.set(1, Math.max(0.3, bowl.food), 1);
    treats.forEach((g, i) => {
      const t = world.treats[i];
      g.visible = !!t;
      g.userData.z = t ? t.z : 0;
      if (t) { g.position.copy(M(t.x, t.y + 0.02, t.z)); g.rotation.y = t.rot; }
    });

    if (!r) return;
    const UPV = { x: 0, y: 1, z: 0 };
    orient(body, r.body.f, r.body.u, r.body.c, r.body.r[0], r.body.r[1], r.body.r[2]);
    orient(head, r.head.f, r.head.u, r.head.c, HEAD_R * 1.04, HEAD_R * 0.96, HEAD_R * 1.08);
    r.ears.forEach((e, i) => {
      const dir = { x: e.tip.x - e.base.x, y: e.tip.y - e.base.y, z: e.tip.z - e.base.z };
      // local y runs up the ear; local x (the pink side) faces the way the head faces
      orient(ears[i], { x: r.head.f.x, y: r.head.f.y, z: r.head.f.z }, dir, e.base, 1, 1, 1);
      // orient() keeps x exact; swap so y (the ear's length) is exact instead
      Y.copy(MV(dir)).normalize();
      X.copy(MV(r.head.f));
      X.addScaledVector(Y, -X.dot(Y)).normalize();
      Z.crossVectors(X, Y);
      mat.makeBasis(X, Y, Z);
      ears[i].quaternion.setFromRotationMatrix(mat);
    });
    r.feet.forEach((f, i) => {
      if (f.kind === 'back') orient(feet[i], f.f, f.up || UPV, f.p, 0.085 * K, 0.035 * K, 0.05 * K);
      else orient(feet[i], f.f, f.up || UPV, f.p, 0.045 * K, 0.035 * K, 0.04 * K);
    });
    tail.position.copy(MV(r.tail));
    tail.scale.setScalar(0.055 * K);
    r.haunches.forEach((h, i) => orient(haunches[i], h.f, h.u, h.c, h.r[0], h.r[1], h.r[2]));
    const key = faceKey(bunny);
    if (key !== faceNow) { faceNow = key; paintFace(faceG, key); faceTex.needsUpdate = true; }
    shadow.position.copy(M(r.shadow.x, r.shadow.y + 0.006, r.shadow.z));
    shadow.scale.setScalar(Math.max(0.45, 1 - r.shadow.lift * 1.5));
  }

  // ---------------------------------------------------------------- touching the bunny
  // Which part of the bunny is under the screen point, and where exactly: the part, the point and its surface
  // direction in that part's own coordinates (so something stuck there, like foam, moves with the bunny).
  const ray = new THREE.Raycaster(), pickCam = new THREE.PerspectiveCamera(), ndc = new THREE.Vector2();
  pickCam.position.set(CAMERA_POS.x, CAMERA_POS.y, CAMERA_POS.z);
  pickCam.lookAt(CAMERA_POS.x, CAMERA_POS.y, CAMERA_POS.z + 10);
  pickCam.updateMatrixWorld();
  const earMeshes = ears.map((g) => g.children[0]);
  const pickable = [head, body, ...haunches, ...feet, tail, ...earMeshes];
  function pick(cm, sx, sy) {
    const near = 0.05;
    pickCam.projectionMatrix.makePerspective((-cm.cx / cm.F) * near, ((cm.W - cm.cx) / cm.F) * near, (cm.cy / cm.F) * near, ((cm.cy - cm.H) / cm.F) * near, near, 40);
    pickCam.projectionMatrixInverse.copy(pickCam.projectionMatrix).invert();
    ndc.set((sx / cm.W) * 2 - 1, -(sy / cm.H) * 2 + 1);
    sync();
    bunnyG.updateMatrixWorld(true);
    ray.setFromCamera(ndc, pickCam);
    const hit = ray.intersectObjects(pickable, false)[0];
    if (!hit) return null;
    const obj = hit.object, local = obj.worldToLocal(hit.point.clone());
    let zone = 'back';
    if (obj === head || earMeshes.includes(obj)) zone = 'head';
    else if (obj === body) {
      // body's own frame: x points to the nose, y up the back, z to the side. The middle of the chest and the underside are belly.
      const v = local.clone().normalize();
      if ((v.x > 0.45 && Math.abs(v.z) < 0.6) || v.y < -0.45) zone = 'belly'; // the sides count as back
    }
    const n = hit.face ? hit.face.normal.clone() : local.clone().normalize();
    return { zone, obj, local, n, at: { x: -hit.point.x, y: hit.point.y, z: hit.point.z } };
  }
  /** Where a point stuck to a part (from pick) is now, in world.js coordinates, and whether it faces the camera. */
  const tmp = new THREE.Vector3(), tmpN = new THREE.Vector3(), nm = new THREE.Matrix3();
  function locate(obj, local, n) {
    tmp.copy(local).applyMatrix4(obj.matrixWorld);
    nm.getNormalMatrix(obj.matrixWorld);
    tmpN.copy(n).applyMatrix3(nm).normalize();
    const toCam = new THREE.Vector3(CAMERA_POS.x, CAMERA_POS.y, CAMERA_POS.z).sub(tmp).normalize();
    return { x: -tmp.x, y: tmp.y, z: tmp.z, facing: tmpN.dot(toCam) };
  }
  /** Pose the bunny meshes from a rig (a past one, for dream mode's delay) and refresh their world matrices. */
  function poseAt(r) { sync(r); bunnyG.updateMatrixWorld(true); }

  ballShadow.userData.back = true;
  // ---------------------------------------------------------------- Pip v2: wear 3D parts made from austin's art
  // kit: { head, ear, body, haunch, backFoot, frontPaw, tail }, each a loaded GLB scene (any can be missing: that part
  // keeps its simple shape). Each part is recoloured in the same toon look (its own texture kept), outlined, turned
  // so its front faces the part's front, and stretched to fill exactly the space the simple shape filled, so the rig
  // and every animation drive it unchanged. The face stays the animated sticker on top of the head.
  function fit(src, turn, box) {
    const model = src.clone(true);
    const meshes = [];
    model.traverse((m) => { if (m.isMesh) meshes.push(m); }); // list first: adding outlines while walking never ends
    for (const m of meshes) {
      const map = m.material?.map || null;
      if (map) map.colorSpace = THREE.SRGBColorSpace;
      m.material = toon(0xffffff, { map, shade: 0xe9d6bd, vertexColors: !map && !!m.geometry.attributes.color });
      m.add(new THREE.Mesh(m.geometry, outline(0.02)));
    }
    model.rotation.y = turn;
    const holder = new THREE.Group();
    holder.add(model);
    holder.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(model), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    model.position.sub(c);
    const [x0, x1, y0, y1, z0, z1] = box;
    holder.scale.set((x1 - x0) / (size.x || 1), (y1 - y0) / (size.y || 1), (z1 - z0) / (size.z || 1));
    holder.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return holder;
  }
  const hideShape = (m, keep = []) => {
    if (m.material) m.material.visible = false;
    for (const ch of m.children) if (!keep.includes(ch)) ch.visible = false;
  };
  const UNIT = [-1, 1, -1, 1, -1, 1];
  function wear(kit) {
    const q = Math.PI / 2; // image fronts face +z; the parts' fronts face +x
    if (kit.head) { hideShape(head, [face]); head.add(fit(kit.head, q, [-0.97, 0.97, -0.97, 0.97, -0.97, 0.97])); }
    if (kit.body) { hideShape(body); body.add(fit(kit.body, q, [-1.04, 1.04, -1.04, 1.04, -1.04, 1.04])); }
    if (kit.tail) { hideShape(tail); tail.add(fit(kit.tail, 0, [-1.1, 1.1, -1.1, 1.1, -1.1, 1.1])); }
    for (const h of haunches) if (kit.haunch) { hideShape(h); h.add(fit(kit.haunch, 0, UNIT)); }
    feet.forEach((f, i) => {
      const back = i % 2 === 0, src = back ? kit.backFoot : kit.frontPaw;
      if (src) { hideShape(f); f.add(fit(src, back ? 0 : q, UNIT)); }
    });
    if (kit.ear) {
      for (const g of ears) {
        for (const ch of g.children) ch.visible = false;
        g.add(fit(kit.ear, q, [-0.026 * K, 0.026 * K, 0, EAR_LEN * 1.02, -0.056 * K, 0.056 * K]));
      }
    }
  }

  return { scene, roomG, thingsG, bunnyG, movingG, ballMesh, bunnyShadow: shadow, sync, pick, locate, poseAt, wear };
}

// ---------------------------------------------------------------- drawing into a 2D canvas
// One renderer per place we draw (the page, dream mode's feed): each keeps its own size.
export function makePainter(stage) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0xefe2d2, 1);
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(CAMERA_POS.x, CAMERA_POS.y, CAMERA_POS.z);
  camera.lookAt(CAMERA_POS.x, CAMERA_POS.y, CAMERA_POS.z + 10);
  camera.updateMatrixWorld();
  let w = 0, h = 0;

  function frustum(c, cm) {
    const T = c.getTransform(), near = 0.05;
    const px0 = -T.e / T.a, px1 = (c.canvas.width - T.e) / T.a, py0 = -T.f / T.d, py1 = (c.canvas.height - T.f) / T.d;
    // world x runs left to right on screen; in three.js's flipped x the camera's right is +x of the camera's own frame
    camera.projectionMatrix.makePerspective(
      ((px0 - cm.cx) / cm.F) * near, ((px1 - cm.cx) / cm.F) * near,
      ((cm.cy - py0) / cm.F) * near, ((cm.cy - py1) / cm.F) * near, near, 40);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  function shoot(c) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(renderer.domElement, 0, 0);
    c.restore();
  }
  /**
   * Draw the room into canvas context c, as seen by world.js camera cm, honouring c's current transform (the
   * page's pixel ratio, dream mode's close-up pan). opts.guide: room dimmed, bunny at full brightness on top.
   */
  return function paint(c, cm, opts = {}) {
    if (c.canvas.width !== w || c.canvas.height !== h) { w = c.canvas.width; h = c.canvas.height; renderer.setSize(w, h, false); }
    frustum(c, cm);
    stage.sync(opts.rig);
    if (opts.only === 'moving') {
      // just the ball and treats, on nothing: behind the bunny (front: false) or in front of it (front: true)
      stage.roomG.visible = stage.thingsG.visible = stage.bunnyG.visible = false;
      const kids = stage.movingG.children, was = kids.map((k) => k.visible);
      for (const k of kids) {
        const z = k === stage.ballMesh ? k.position.z : k.userData.back ? Infinity : k.userData.z ?? k.position.z;
        k.visible = k.visible && (opts.front ? z < opts.splitZ : z >= opts.splitZ);
      }
      renderer.setClearAlpha(0);
      renderer.render(stage.scene, camera);
      shoot(c);
      kids.forEach((k, i) => { k.visible = was[i]; });
      stage.roomG.visible = stage.thingsG.visible = stage.bunnyG.visible = true;
      renderer.setClearColor(0xefe2d2, 1);
      return;
    }
    if (opts.only === 'bunny' || opts.noBunny) {
      // only = 'bunny': the bunny alone, on flat green (dream mode's character layer) or on nothing (opts.clear, a mask)
      // noBunny: the room and its things without the bunny (the backdrop behind the AI's bunny)
      const solo = opts.only === 'bunny';
      stage.roomG.visible = stage.thingsG.visible = stage.movingG.visible = !solo;
      stage.bunnyG.visible = solo;
      stage.bunnyShadow.visible = !solo;
      if (solo && opts.clear) renderer.setClearAlpha(0);
      else { renderer.setClearColor(solo ? GREEN : 0xefe2d2, 1); }
      renderer.render(stage.scene, camera);
      shoot(c);
      stage.roomG.visible = stage.thingsG.visible = stage.movingG.visible = stage.bunnyG.visible = stage.bunnyShadow.visible = true;
      renderer.setClearColor(0xefe2d2, 1);
      return;
    }
    if (!opts.guide) {
      renderer.setClearAlpha(1);
      renderer.render(stage.scene, camera);
      shoot(c);
      return;
    }
    stage.bunnyG.visible = false;
    renderer.setClearAlpha(1);
    renderer.render(stage.scene, camera);
    shoot(c);
    stage.bunnyG.visible = true;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = 'rgba(28, 22, 36, 0.62)';
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
    stage.roomG.visible = stage.thingsG.visible = stage.movingG.visible = false;
    renderer.setClearAlpha(0);
    renderer.render(stage.scene, camera);
    shoot(c);
    stage.roomG.visible = stage.thingsG.visible = stage.movingG.visible = true;
  };
}

export { INK };
