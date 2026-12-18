// Fur for the simple-shapes Pip: shell fur. Each furry part gets a stack of see-through copies of itself, each one a
// little further out along the surface. Every copy only keeps the dots where a hair still reaches that height, and the
// dots shrink with height, so the stack reads as soft tapered hairs. Roots are a touch darker (fur shades itself),
// the hairs droop a little and sway, and the face is kept bare so the eyes and expressions stay clear.
// Same light as toon.js, so the fur matches the rest of the toon look.
import * as THREE from '/vendor/three/three.module.js';

const LIGHT = new THREE.Vector3(-0.42, 0.78, 0.48).normalize();
export const FUR_TIME = { value: 0 }; // shared clock for the sway; room3d.js moves it every frame

const vertex = /* glsl */ `
  uniform float uLayer, uLen, uDroop, uTime;
  varying vec3 vN;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(normal);
    vec3 p = position + n * (uLayer * uLen);
    // hairs bend down (in the part's own frame) and sway a little, more at the tips
    float k = uLayer * uLayer;
    p.y -= k * uDroop;
    p.x += k * uDroop * 0.4 * sin(uTime * 2.1 + position.y * 7.0);
    p.z += k * uDroop * 0.4 * cos(uTime * 1.7 + position.x * 6.0);
    vN = normalize(normalMatrix * n);
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;

const fragment = /* glsl */ `
  uniform vec3 uColor, uShade, uLight;
  uniform float uLayer, uDensity, uFace;
  varying vec3 vN;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    // bare face: a patch around the front of the head (the face sticker sits there)
    float reach = 1.0; // how long the fur is here (0 = bare)
    if (uFace > 0.5) {
      vec2 a = vec2((vUv.x - 0.5) * 6.2832 * 0.85, (vUv.y - 0.52) * 3.1416);
      reach = smoothstep(0.85, 1.35, length(a)); // bare in the middle of the face, growing in toward the cheeks
    }
    vec2 g = vUv * vec2(uDensity * 2.0, uDensity);
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5 + (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.35;
    float h = (0.55 + 0.45 * hash(cell)) * reach; // this hair's height, 0..1 of the full fur length
    float t = uLayer / max(h, 0.001);
    float edge = 0.5 * (1.0 - t * 0.8); // the hair gets thinner toward its tip
    float a = (1.0 - smoothstep(edge - 0.08, edge, length(f))) * (1.0 - smoothstep(0.85, 1.0, t));
    if (a < 0.02) discard;
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    float lit = smoothstep(-0.06, 0.10, dot(n, uLight));
    vec3 col = mix(uShade, uColor, lit) * mix(0.93, 1.03, uLayer); // a little darker at the roots, bright tips
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }`;

const cache = new Map();
function layerMaterial(color, shade, layer, len, density, droop, face) {
  const key = [color, shade, layer, len, density, droop, face].join('|');
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) }, uShade: { value: new THREE.Color(shade) }, uLight: { value: LIGHT },
      uLayer: { value: layer }, uLen: { value: len }, uDensity: { value: density }, uDroop: { value: droop },
      uFace: { value: face ? 1 : 0 }, uTime: FUR_TIME,
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    alphaToCoverage: true, // soft hair edges without sorting see-through layers
  });
  cache.set(key, m);
  return m;
}

/**
 * Give a part fur. The part keeps its own surface as the skin; the fur shells are its children, so they follow every
 * move, squash and stretch. len is in the part's own units (its shapes are unit spheres, so 0.1 = a tenth of it).
 */
export function addFur(mesh, { color = 0xfffaf0, shade = 0xe9d6bd, layers = 16, len = 0.14, density = 36, droop = 0.04, face = false } = {}) {
  // the ink outline would peek through between the hairs as dark specks: the fur's own fuzzy edge is the outline now
  for (const ch of mesh.children) if (ch.isMesh && ch.material?.uniforms?.uThickness) ch.visible = false;
  const group = new THREE.Group();
  group.name = 'fur';
  for (let i = 1; i <= layers; i++) {
    const shell = new THREE.Mesh(mesh.geometry, layerMaterial(color, shade, i / layers, len, density, droop, face));
    shell.raycast = () => {}; // touching Pip goes by the skin, not the fur
    group.add(shell);
  }
  mesh.add(group);
  return group;
}
