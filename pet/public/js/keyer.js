// Dream mode's character layer: the AI is shown only the bunny on flat green, and what it sends back is cut out
// again here and laid over the room, which the AI never touches.
//
// Two cut-outs are combined, so nothing the AI smudges outside the bunny can leak through:
//   1. a green key: green pixels go see-through, and green spill on the edges is taken out of the colour;
//   2. the game's own outline of the bunny (rendered from the game, a little blurred so it is a bit bigger).
// The AI runs a fraction of a second behind the game, so the outline, the shadow and anything stuck to the bunny
// (foam) are drawn from the bunny as it was that long ago. How long is measured live: the game's bunny path and the
// AI's bunny path are compared, and the delay that lines them up best wins.

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `#version 300 es
precision mediump float;
uniform sampler2D vid; uniform sampler2D msk;
in vec2 uv; out vec4 o;
void main() {
  vec3 c = texture(vid, uv).rgb;
  float g = c.g - max(c.r, c.b);              // how green this pixel is
  float a = 1.0 - smoothstep(0.07, 0.24, g);  // green goes see-through, with a soft edge
  a *= smoothstep(0.04, 0.3, texture(msk, uv).a);
  if (g > 0.0) c.g = min(c.g, max(c.r, c.b) + 0.03); // no green glow on the fur's edge
  o = vec4(c * a, a);
}`;

export function makeKeyer() {
  const out = document.createElement('canvas');
  const gl = out.getContext('webgl2', { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = (unit, name) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(gl.getUniformLocation(prog, name), unit);
    return t;
  };
  const vidT = tex(0, 'vid'), mskT = tex(1, 'msk');

  // the game's outline of the bunny, small and blurred (a little bigger than the bunny, soft-edged)
  const mask = document.createElement('canvas'), mctx = mask.getContext('2d');
  mask.width = 320;
  mask.height = 176;

  // ---------------------------------------------------------------- the delay between the game and the AI
  const game = []; // { t, x, y }: where the game's bunny was on screen (0..1), every frame
  const ai = []; // { t, x, y }: where the AI's bunny was, a few times a second
  const probe = document.createElement('canvas'), pctx = probe.getContext('2d', { willReadFrequently: true });
  probe.width = 64;
  probe.height = 36;
  let lastProbe = 0;
  const keyer = {
    delay: 400, // ms; replaced by the model's own number when it reports one, then by the measured one
    measured: false,
    mask, mctx,
    /** Remember where the game's bunny is right now (screen position, 0..1 each way). */
    record(t, x, y) {
      game.push({ t, x, y });
      while (game.length && t - game[0].t > 4000) game.shift();
    },
    /** A few times a second: where is the AI's bunny? Then re-fit the delay. */
    probe(video, t) {
      if (t - lastProbe < 150 || !video.videoWidth) return;
      lastProbe = t;
      pctx.drawImage(video, 0, 0, 64, 36);
      const d = pctx.getImageData(0, 0, 64, 36).data;
      let n = 0, sx = 0, sy = 0;
      for (let i = 0, k = 0; i < d.length; i += 4, k++) {
        const g = d[i + 1] - Math.max(d[i], d[i + 2]);
        if (g < 30) { n++; sx += k % 64; sy += (k / 64) | 0; }
      }
      if (n < 12 || n > 64 * 36 * 0.6) return; // nothing there, or the green is gone (can't tell)
      ai.push({ t, x: sx / n / 64, y: sy / n / 36 });
      while (ai.length && t - ai[0].t > 4000) ai.shift();
      fit();
    },
    /** Key the AI's latest picture through the outline; returns a canvas to draw over the room. */
    draw(video) {
      if (!video.videoWidth) return null;
      if (out.width !== video.videoWidth || out.height !== video.videoHeight) { out.width = video.videoWidth; out.height = video.videoHeight; }
      gl.viewport(0, 0, out.width, out.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, vidT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mskT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return out;
    },
    reset() { game.length = 0; ai.length = 0; keyer.measured = false; },
  };
  const at = (t) => { // the game's bunny position at time t (in between frames, blended)
    if (!game.length || t < game[0].t) return null;
    let i = game.length - 1;
    while (i > 0 && game[i - 1].t > t) i--;
    const a = game[Math.max(0, i - 1)], b = game[i];
    const u = b.t === a.t ? 0 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  };
  function fit() {
    if (ai.length < 10) return;
    // only when the bunny has moved enough to tell delays apart
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const s of ai) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y); }
    if (maxX - minX + maxY - minY < 0.04) return;
    let best = keyer.delay, bestErr = Infinity;
    for (let L = 0; L <= 2000; L += 20) {
      let e = 0, n = 0;
      for (const s of ai) { const g = at(s.t - L); if (g) { e += Math.hypot(g.x - s.x, g.y - s.y); n++; } }
      if (n >= ai.length * 0.7 && e / n < bestErr) { bestErr = e / n; best = L; }
    }
    if (bestErr < 0.05) {
      keyer.delay = keyer.measured ? keyer.delay * 0.7 + best * 0.3 : best;
      keyer.measured = true;
    }
  }
  return keyer;
}
