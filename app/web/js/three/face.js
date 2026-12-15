// Faces are painted with vector strokes onto a small canvas that sits on the front of each body
// like a sticker. Moods come from austin's emotion reel: content, happy, joyful, sad, surprised.
import * as THREE from 'three';

const INK = '#4a2c18';
const EYE = '#3a2314';
const MOUTH = '#d65a4c';
const TONGUE = '#f59c98';
const TEAR = '#8fd3f4';


export const MOODS = ['content', 'happy', 'joy', 'sad', 'surprised'];

export class Face {
  /**
   * opts.size: canvas pixels. opts.mouth: 'smile' | 'cat' | 'tiny' | 'none' (beaks are 3D, so 'none').
   * opts.eyes: 'dot' | 'shiny' | 'small' | 'brows'. opts.mark: { type: 'mask'|'hood'|'belly', color } or null.
   * opts.cheek: blush color. eyeGap / eyeY: where the eyes sit, in -1..1 face units.
   */
  constructor({ size = 256, mouth = 'smile', eyes = 'dot', mark = null, mask = null, cheek = '#f6a5a0', eyeGap = 0.42, eyeY = 0.12 } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.g = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    if (mouth === true) mouth = 'smile';
    if (mouth === false) mouth = 'none';
    if (mask && !mark) mark = { type: 'mask', color: mask };
    Object.assign(this, { size, mouth, eyes, mark, cheek, eyeGap, eyeY });
    this.mood = null;
    this.blink = false;
    this.draw('happy');
  }

  set(mood, blink = false) {
    if (mood === this.mood && blink === this.blink) return;
    this.draw(mood, blink);
  }

  // normalized coords: -1..1 both ways, y up
  P(x, y) { const h = this.size / 2; return [h + x * h, h - y * h]; }
  W(w) { return (w * this.size) / 2; }

  ellipse(x, y, rx, ry, fill, rot = 0) {
    const g = this.g;
    const [px, py] = this.P(x, y);
    g.beginPath();
    g.ellipse(px, py, this.W(rx), this.W(ry), rot, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  }

  stroke(points, width = 0.03, color = INK) {
    const g = this.g;
    g.beginPath();
    const [sx, sy] = this.P(points[0][0], points[0][1]);
    g.moveTo(sx, sy);
    if (points.length === 3) {
      const [cx, cy] = this.P(points[1][0], points[1][1]);
      const [ex, ey] = this.P(points[2][0], points[2][1]);
      g.quadraticCurveTo(cx, cy, ex, ey);
    } else {
      for (const p of points.slice(1)) g.lineTo(...this.P(p[0], p[1]));
    }
    g.lineWidth = this.W(width);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = color;
    g.stroke();
  }

  draw(mood = 'happy', blink = false) {
    this.mood = mood;
    this.blink = blink;
    const g = this.g;
    g.clearRect(0, 0, this.size, this.size);
    const ex = this.eyeGap, ey = this.eyeY;
    const style = this.eyes;
    const mouth = this.mouth;

    // markings sit under everything else
    const mk = this.mark;
    if (mk?.type === 'mask') {
      // two soft circles around the eyes plus a chin patch, like the owl in austin's sheet
      for (const s of [-1, 1]) this.ellipse(s * ex * 0.9, ey - 0.01, 0.31, 0.3, mk.color);
      this.ellipse(0, ey - 0.2, 0.42, 0.24, mk.color);
    } else if (mk?.type === 'hood') {
      // a rounded face window, like the penguin, lion and yak
      this.ellipse(0, ey - 0.07, ex + 0.36, 0.42, mk.color);
    } else if (mk?.type === 'belly') {
      this.ellipse(0, ey - 0.9, 0.62, 0.48, mk.color);
    }

    // cheeks: soft pink ovals just under and outside the eyes
    const blush = mood === 'joy' ? 1 : mood === 'sad' ? 0.55 : 0.85;
    for (const s of [-1, 1]) {
      const [cx, cy] = this.P(s * (ex + 0.17), ey - 0.12);
      const r = this.W(0.13);
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grd.addColorStop(0, hexA(this.cheek, 0.95 * blush));
      grd.addColorStop(0.6, hexA(this.cheek, 0.8 * blush));
      grd.addColorStop(1, hexA(this.cheek, 0));
      g.save();
      g.translate(cx, cy);
      g.scale(1, 0.66);
      g.translate(-cx, -cy);
      g.fillStyle = grd;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // round, glossy dot eyes (austin's sheet), a little bigger when shiny
    const eyeR = style === 'shiny' ? 0.118 : style === 'small' ? 0.075 : 0.095;
    const openEye = (s, k = 1) => {
      const x = s * ex, r = eyeR * k;
      if (blink) { this.stroke([[x - r, ey], [x, ey - r * 0.35], [x + r, ey]], 0.036); return; }
      this.ellipse(x, ey, r, r * 1.1, EYE);
      this.ellipse(x - r * 0.3, ey + r * 0.4, r * (style === 'shiny' ? 0.42 : 0.38), r * (style === 'shiny' ? 0.42 : 0.38), '#ffffff');
      this.ellipse(x + r * 0.38, ey - r * 0.45, r * 0.17, r * 0.17, '#ffffff');
      if (style === 'shiny') this.ellipse(x + r * 0.1, ey - r * 0.1, r * 0.1, r * 0.1, 'rgba(255,255,255,.7)');
    };
    const brows = (lift = 0) => {
      if (style !== 'brows') return;
      for (const s of [-1, 1]) this.stroke([[s * (ex - 0.07), ey + 0.2 + lift], [s * (ex + 0.06), ey + 0.17 + lift]], 0.026, '#c99a6c');
    };
    const arcEye = (s, up) => {
      const x = s * ex, w = Math.max(0.075, eyeR * 0.95);
      this.stroke(up ? [[x - w, ey - 0.02], [x, ey + 0.08], [x + w, ey - 0.02]] : [[x - w, ey + 0.02], [x, ey - 0.06], [x + w, ey + 0.02]], 0.036);
    };
    const my = ey - 0.11; // where the mouth sits: just under the eye line, tiny
    const smallSmile = (w = 0.06) => this.stroke([[-w, my + 0.015], [0, my - 0.04], [w, my + 0.015]], 0.03);
    const catMouth = () => {
      for (const s of [-1, 1]) this.stroke([[0, my + 0.01], [s * 0.035, my - 0.04], [s * 0.07, my + 0.01]], 0.028);
    };

    if (mood === 'happy') {
      openEye(-1); openEye(1); brows();
      if (mouth === 'smile') this.openMouth(0, my + 0.02, 0.11, 0.075);
      else if (mouth === 'cat') catMouth();
      else if (mouth === 'tiny') smallSmile(0.055);
    } else if (mood === 'content') {
      arcEye(-1, false); arcEye(1, false); brows();
      if (mouth === 'cat') catMouth();
      else if (mouth !== 'none') smallSmile(0.045);
    } else if (mood === 'joy') {
      arcEye(-1, true); arcEye(1, true); brows(0.02);
      if (mouth !== 'none') this.openMouth(0, my + 0.03, 0.16, 0.115);
    } else if (mood === 'sad') {
      for (const s of [-1, 1]) {
        // worried brows (inner ends up) and droopy closed eyes
        this.stroke([[s * (ex + 0.09), ey + 0.14], [s * (ex - 0.07), ey + 0.2]], 0.028);
        this.stroke([[s * ex - 0.08, ey - 0.02], [s * ex, ey + 0.045], [s * ex + 0.08, ey - 0.02]], 0.034);
        // tear at the outer corner
        const tx = s * (ex + 0.07), ty = ey - 0.09;
        const g2 = this.g;
        const [px, py] = this.P(tx, ty);
        const r = this.W(0.035);
        g2.beginPath();
        g2.moveTo(px, py - r * 2.2);
        g2.quadraticCurveTo(px + r * 1.2, py - r * 0.3, px, py + r);
        g2.quadraticCurveTo(px - r * 1.2, py - r * 0.3, px, py - r * 2.2);
        g2.fillStyle = TEAR;
        g2.fill();
        g2.lineWidth = this.W(0.01);
        g2.strokeStyle = '#4f9bc4';
        g2.stroke();
      }
      if (mouth !== 'none') this.stroke([[-0.06, my - 0.02], [-0.03, my + 0.005], [0, my - 0.02], [0.03, my + 0.005], [0.06, my - 0.02]], 0.028);
    } else if (mood === 'surprised') {
      openEye(-1, 1.15); openEye(1, 1.15);
      this.stroke([[ex - 0.08, ey + 0.23], [ex, ey + 0.27], [ex + 0.08, ey + 0.24]], 0.028);
      this.stroke([[-ex + 0.08, ey + 0.23], [-ex, ey + 0.27], [-ex - 0.08, ey + 0.24]], 0.028);
      if (mouth !== 'none') {
        this.ellipse(0, my - 0.02, 0.04, 0.05, INK);
        this.ellipse(0, my - 0.025, 0.026, 0.034, MOUTH);
      }
    }
    this.texture.needsUpdate = true;
  }

  // a "D" mouth: flat top, round bottom, with a little tongue
  openMouth(x, y, w, h) {
    const g = this.g;
    const [l, t] = this.P(x - w / 2, y);
    const [r] = this.P(x + w / 2, y);
    const [, b] = this.P(x, y - h);
    const path = new Path2D();
    path.moveTo(l, t);
    path.quadraticCurveTo((l + r) / 2, t - (b - t) * 0.12, r, t);
    path.bezierCurveTo(r, t + (b - t) * 0.9, l, t + (b - t) * 0.9, l, t);
    path.closePath();
    g.fillStyle = MOUTH;
    g.fill(path);
    g.save();
    g.clip(path);
    const [tx, ty] = this.P(x, y - h * 0.85);
    g.beginPath();
    g.ellipse(tx, ty, this.W(w * 0.32), this.W(h * 0.42), 0, 0, Math.PI * 2);
    g.fillStyle = TONGUE;
    g.fill();
    g.restore();
    g.lineWidth = this.W(0.026);
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    g.stroke(path);
  }

  dispose() { this.texture.dispose(); }
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
