// Copied from Chibi Galaxy (app/web/js/three/toon.js) so the bunny matches its look; shadow tint made warm brown for the room.
// Toon look shared by everything in the 3D world: flat pastel fills, a warm hand-picked shadow
// tone (never gray), a soft rim glow, and brown ink outlines like austin's 2D art.
import * as THREE from '/vendor/three/three.module.js';

export const INK = 0x5a3a22;

// Light comes from the upper left, in front of the camera (view space), so every character is lit
// the same way wherever it stands.
const LIGHT = new THREE.Vector3(-0.42, 0.78, 0.48).normalize();
const WARM = new THREE.Color(0xc07a4a);

/** A warm, slightly darker version of a color for the shadow side. */
export function shadeOf(hex, amount = 0.3) {
  return new THREE.Color(hex).lerp(WARM, amount).multiplyScalar(0.93);
}

const vertex = /* glsl */ `
  #include <common>
  #include <color_pars_vertex>
  varying vec3 vN;
  varying vec3 vView;
  varying vec2 vUv;
  void main() {
    #include <color_vertex>
    vec3 p = position;
    vec3 n = normal;
    #ifdef USE_INSTANCING
      n = mat3(instanceMatrix) * n;
      p = (instanceMatrix * vec4(p, 1.0)).xyz;
    #endif
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vN = normalize(normalMatrix * n);
    vView = -mv.xyz;
    vUv = uv;
    gl_Position = projectionMatrix * mv;
  }`;

const fragment = /* glsl */ `
  #include <common>
  #include <color_pars_fragment>
  uniform vec3 uColor;
  uniform vec3 uShade;
  uniform vec3 uLight;
  uniform float uRim;
  uniform float uOpacity;
  #ifdef TOON_MAP
    uniform sampler2D uMap;
  #endif
  varying vec3 vN;
  varying vec3 vView;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    float d = dot(n, uLight);
    float lit = smoothstep(-0.06, 0.10, d);
    vec3 base = uColor;
    vec3 shade = uShade;
    #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
      base *= vColor.rgb;
      shade *= vColor.rgb;
    #endif
    float alpha = uOpacity;
    #ifdef TOON_MAP
      vec4 tex = texture2D(uMap, vUv);
      #ifdef TOON_DECAL
        base = tex.rgb;
        shade = tex.rgb * 0.86;
        alpha *= tex.a;
      #else
        base *= tex.rgb;
        shade *= tex.rgb;
      #endif
    #endif
    vec3 col = mix(shade, base, lit);
    col += smoothstep(0.88, 0.97, d) * 0.05;
    float rim = pow(1.0 - clamp(dot(n, normalize(vView)), 0.0, 1.0), 3.0);
    col += rim * uRim * lit;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }`;

const cache = new Map();

/**
 * Toon material. color: hex. opts.shade: hex for the shadow side (default: warm shade of color).
 * opts.map: texture (multiplied), opts.decal: texture drawn as a sticker (its alpha cuts it out).
 */
export function toon(color = 0xffffff, opts = {}) {
  const key = !opts.map && !opts.decal && !opts.vertexColors && !opts.side ? `${color}|${opts.shade ?? ''}|${opts.rim ?? ''}` : null;
  if (key && cache.has(key)) return cache.get(key);
  const tex = opts.decal || opts.map;
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uShade: { value: opts.shade != null ? new THREE.Color(opts.shade) : shadeOf(color, opts.shadeAmount) },
      uLight: { value: LIGHT },
      uRim: { value: opts.rim ?? 0.12 },
      uOpacity: { value: 1 },
      uMap: { value: tex || null },
    },
    defines: { ...(tex ? { TOON_MAP: '' } : {}), ...(opts.decal ? { TOON_DECAL: '' } : {}) },
    vertexShader: vertex,
    fragmentShader: fragment,
    vertexColors: !!opts.vertexColors,
    side: opts.side ?? THREE.FrontSide,
    transparent: !!opts.decal,
  });
  if (opts.decal) {
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
  }
  if (key) cache.set(key, m);
  return m;
}

const outlineVertex = /* glsl */ `
  #include <common>
  uniform float uThickness;
  void main() {
    vec3 p = position + normal * uThickness;
    #ifdef USE_INSTANCING
      p = (instanceMatrix * vec4(p, 1.0)).xyz;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const outlineFragment = /* glsl */ `
  #include <common>
  uniform vec3 uColor;
  void main() {
    gl_FragColor = vec4(uColor, 1.0);
    #include <colorspace_fragment>
  }`;

const outlines = new Map();
/** Ink outline (inverted hull). Thickness is in the mesh's own units, so it scales with the character. */
export function outline(thickness = 0.03, color = INK) {
  const key = `${thickness}|${color}`;
  if (outlines.has(key)) return outlines.get(key);
  const m = new THREE.ShaderMaterial({
    uniforms: { uThickness: { value: thickness }, uColor: { value: new THREE.Color(color) } },
    vertexShader: outlineVertex,
    fragmentShader: outlineFragment,
    side: THREE.BackSide,
  });
  outlines.set(key, m);
  return m;
}

/** A mesh plus its ink outline, as one group-friendly object. */
export function inked(geometry, material, thickness = 0.03, color = INK) {
  const mesh = new THREE.Mesh(geometry, material);
  if (thickness > 0) mesh.add(new THREE.Mesh(geometry, outline(thickness, color)));
  return mesh;
}

/** Soft round shadow texture for blob shadows under characters. */
let shadowTex = null;
export function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(110, 72, 40, 0.34)');
  grd.addColorStop(0.6, 'rgba(110, 72, 40, 0.16)');
  grd.addColorStop(1, 'rgba(110, 72, 40, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  shadowTex = new THREE.CanvasTexture(c);
  shadowTex.colorSpace = THREE.SRGBColorSpace;
  return shadowTex;
}

export function blobShadow(radius = 0.5) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = -1;
  return m;
}
