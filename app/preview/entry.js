import { WINDOWS } from '../web/js/windows.js';
import { mountWindow } from '../web/js/frame.js';
import { sim, randomEvent } from './mock-client.js';
import { useInlineAssets } from '../web/js/assets.js';

useInlineAssets(window.__CG_ASSETS || {});

// the 4 panes as they sit on the /studio screen (1920x1080)
const canvas = document.getElementById('canvas');
const fit = () => {
  const wrap = document.getElementById('wrap');
  const s = wrap.clientWidth / 1920;
  const bottom = Math.max(...WINDOWS.map((w) => w.pos[1] + w.size[1])) + 30;
  canvas.style.transform = `scale(${s})`;
  wrap.style.height = `${bottom * s}px`;
};
new ResizeObserver(fit).observe(document.getElementById('wrap'));
for (const def of WINDOWS) {
  const el = document.createElement('div');
  el.className = 'slot';
  const [x, y] = def.pos, [w, h] = def.size;
  Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  canvas.append(el);
  mountWindow(el, def);
}
fit();

let auto = setInterval(randomEvent, 220);
const $ = (id) => document.getElementById(id);
const who = () => $('who').value.trim() || 'you';
$('auto').onclick = () => {
  if (auto) { clearInterval(auto); auto = 0; $('auto').textContent = 'Pretend viewers: off'; }
  else { auto = setInterval(randomEvent, 220); $('auto').textContent = 'Pretend viewers: on'; }
};
$('like').onclick = () => { for (let i = 0; i < 20; i++) setTimeout(() => sim({ user: who(), type: 'like', count: 15 }), i * 100); };
$('gift').onclick = () => sim({ user: who(), type: 'gift', diamonds: 299, giftName: 'Corgi' });
$('share').onclick = () => sim({ user: who(), type: 'share' });
$('follow').onclick = () => sim({ user: who(), type: 'follow' });
$('profile').onclick = () => sim({ user: who(), type: 'comment', text: '#profile' });
$('multi').onclick = () => sim({ user: who(), type: 'comment', text: '#usemulti 5' });
$('big').onclick = () => sim({ user: who(), type: 'gift', diamonds: 10000, giftName: 'Universe' });
$('evolve').onclick = () => sim({ user: who(), type: 'comment', text: '#evolve like' });
