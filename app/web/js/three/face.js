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
   * opts.size: canvas pixels. opts.mouth: false for beaked species (the beak is 3D).
   * opts.mask: color of a face patch (owl-deer), or null. opts.cheek: blush color.
   */
  constructor({ size = 256, mouth = true, mask = null, cheek = '#f39c9a', eyeGap = 0.3, eyeY = 0.08 } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.g = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    Object.assign(this, { size, mouth, mask, cheek, eyeGap, eyeY });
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

    if (this.mask) {
      // two soft circles around the eyes plus a chin patch, like the owl in austin's sheet
      for (const s of [-1, 1]) this.ellipse(s * ex * 0.92, ey - 0.02, 0.3, 0.29, this.mask);
      this.ellipse(0, ey - 0.24, 0.36, 0.24, this.mask);
    }

    // cheeks
    const blush = mood === 'joy' ? 1 : mood === 'sad' ? 0.55 : 0.85;
    for (const s of [-1, 1]) {
      const [cx, cy] = this.P(s * (ex + 0.2), ey - 0.2);
      const r = this.W(0.17);
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grd.addColorStop(0, hexA(this.cheek, 0.95 * blush));
      grd.addColorStop(0.55, hexA(this.cheek, 0.75 * blush));
      grd.addColorStop(1, hexA(this.cheek, 0));
      g.save();
      g.translate(cx, cy);
      g.scale(1, 0.62);
      g.translate(-cx, -cy);
      g.fillStyle = grd;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    const openEye = (s, r = 1) => {
      const x = s * ex;
      if (blink) { this.stroke([[x - 0.09, ey], [x, ey - 0.03], [x + 0.09, ey]], 0.04); return; }
      this.ellipse(x, ey, 0.1 * r, 0.13 * r, EYE);
      this.ellipse(x - 0.032 * r, ey + 0.048 * r, 0.042 * r, 0.045 * r, '#ffffff');
      this.ellipse(x + 0.036 * r, ey - 0.056 * r, 0.018 * r, 0.018 * r, '#ffffff');
    };

    if (mood === 'happy') {
      openEye(-1); openEye(1);
      if (this.mouth) this.openMouth(0, ey - 0.2, 0.17, 0.12);
    } else if (mood === 'content') {
      for (const s of [-1, 1]) this.stroke([[s * ex - 0.1, ey + 0.02], [s * ex, ey - 0.07], [s * ex + 0.1, ey + 0.02]], 0.04);
      if (this.mouth) this.stroke([[-0.06, ey - 0.18], [0, ey - 0.24], [0.06, ey - 0.18]], 0.036);
    } else if (mood === 'joy') {
      for (const s of [-1, 1]) this.stroke([[s * ex - 0.1, ey - 0.03], [s * ex, ey + 0.09], [s * ex + 0.1, ey - 0.03]], 0.044);
      if (this.mouth) this.openMouth(0, ey - 0.18, 0.25, 0.18);
    } else if (mood === 'sad') {
      for (const s of [-1, 1]) {
        // worried brows (inner ends up) and droopy closed eyes
        this.stroke([[s * (ex + 0.1), ey + 0.15], [s * (ex - 0.08), ey + 0.22]], 0.032);
        this.stroke([[s * ex - 0.09, ey - 0.02], [s * ex, ey + 0.05], [s * ex + 0.09, ey - 0.02]], 0.04);
        // tear at the outer corner
        const tx = s * (ex + 0.08), ty = ey - 0.1;
        const g2 = this.g;
        const [px, py] = this.P(tx, ty);
        const r = this.W(0.04);
        g2.beginPath();
        g2.moveTo(px, py - r * 2.2);
        g2.quadraticCurveTo(px + r * 1.2, py - r * 0.3, px, py + r);
        g2.quadraticCurveTo(px - r * 1.2, py - r * 0.3, px, py - r * 2.2);
        g2.fillStyle = TEAR;
        g2.fill();
        g2.lineWidth = this.W(0.012);
        g2.strokeStyle = '#4f9bc4';
        g2.stroke();
      }
      if (this.mouth) this.stroke([[-0.08, ey - 0.21], [-0.04, ey - 0.18], [0, ey - 0.21], [0.04, ey - 0.18], [0.08, ey - 0.21]], 0.032);
    } else if (mood === 'surprised') {
      openEye(-1, 1.15); openEye(1, 1.15);
      this.stroke([[ex - 0.09, ey + 0.24], [ex, ey + 0.29], [ex + 0.09, ey + 0.25]], 0.032);
      if (this.mouth) {
        this.ellipse(0, ey - 0.22, 0.05, 0.062, INK);
        this.ellipse(0, ey - 0.226, 0.032, 0.042, MOUTH);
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
    g.lineWidth = this.W(0.032);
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
