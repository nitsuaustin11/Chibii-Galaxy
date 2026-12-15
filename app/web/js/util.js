export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** 1234 -> 1,234 ; 1234567 -> 1.23M */
export function short(n) {
  n = Math.floor(n || 0);
  const a = Math.abs(n);
  if (a >= 1e12) return (n / 1e12).toFixed(2).replace(/\.?0+$/, '') + 'T';
  if (a >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return n.toLocaleString();
}

export const h = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};

/** Smoothly counts a number element toward a target; speeds up when the gap is big. */
export function counter(el, format = (n) => Math.floor(n).toLocaleString()) {
  let shown = 0, target = 0, raf = 0;
  const step = () => {
    const gap = target - shown;
    if (Math.abs(gap) < 1) { shown = target; el.textContent = format(shown); raf = 0; return; }
    shown += gap * 0.12 + Math.sign(gap);
    el.textContent = format(shown);
    raf = requestAnimationFrame(step);
  };
  return {
    set(v, instant = false) {
      target = v;
      if (instant) { shown = v; el.textContent = format(v); return; }
      if (!raf) raf = requestAnimationFrame(step);
    },
  };
}

export const initial = (name) => (String(name || '?').trim()[0] || '?').toUpperCase();

/** Eases a value toward a target every frame (slow, smooth). draw(v) is called with the eased value. */
export function easer(draw, speed = 0.05) {
  let v = 0, target = 0, raf = 0, first = true;
  const step = () => {
    v += (target - v) * speed;
    if (Math.abs(target - v) < Math.max(0.0005, Math.abs(target) * 0.0005)) { v = target; raf = 0; draw(v); return; }
    draw(v);
    raf = requestAnimationFrame(step);
  };
  return {
    set(t) {
      target = t;
      if (first) { first = false; v = t; draw(v); return; }
      if (!raf) raf = requestAnimationFrame(step);
    },
  };
}

/** Restart a one-shot CSS animation class on an element. */
export function replay(el, cls = 'bump') { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

/** A viewer's own sprites-per-minute bar: 5 equal steps, filled to where they are, step name on the right.
 *  t = the server's spmTier { index, name, progress, count }. */
export function spmMeter(t) {
  const n = t?.count || 5, pos = t ? t.index + t.progress : 0;
  const marks = Array.from({ length: n - 1 }, (_, i) => `<b style="left:${((i + 1) / n) * 100}%"></b>`).join('');
  return `<div class="cg-spm"><div class="cg-meter"><i style="width:${Math.min(100, (pos / n) * 100).toFixed(1)}%"></i>${marks}</div><em>${esc(t?.name || 'Sprinkle')}</em></div>`;
}
