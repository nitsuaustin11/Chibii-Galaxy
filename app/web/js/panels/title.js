// Title: "CHIBI Galaxy" in big bubbly letters, with a line under it saying which villain everyone is
// fighting right now. Made to fill the empty strip at the top of a phone-shaped LIVE.
import { on } from '../client.js';
import { icon } from '../icons.js';
import { esc } from '../util.js';

const LETTERS = [['C', '#ffb3c1'], ['H', '#ffd25e'], ['I', '#a8e0a0'], ['B', '#9fd3f2'], ['I', '#d2b8f5']];

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel title-panel">
      <div class="tw tw1">${icon('sprite')}</div><div class="tw tw2">${icon('sprite')}</div><div class="tw tw3">${icon('star')}</div><div class="tw tw4">${icon('sprite')}</div>
      <h1 class="logo">${LETTERS.map(([l, c], i) => `<span class="cg-hero" style="color:${c};animation-delay:${i * 0.12}s">${l}</span>`).join('')}<span class="gx cg-hero">Galaxy</span></h1>
      <div class="now"></div>
    </div>
    <style>
      .title-panel { align-items: center; justify-content: center; gap: 6px; overflow: hidden;
        background: radial-gradient(120% 140% at 50% 0%, #fffaf0 0%, #fbf1df 70%, #f4e3c8 100%); }
      .title-panel .logo { margin: 0; display: flex; align-items: baseline; gap: 2px; line-height: 1; }
      .title-panel .logo span { font-size: 86px; -webkit-text-stroke-width: 13px; display: inline-block; animation: cg-bob 2.4s ease-in-out infinite; }
      .title-panel .logo .gx { margin-left: 18px; font-size: 64px; -webkit-text-stroke-width: 11px; color: #fff3d6; animation: none; }
      @keyframes cg-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
      .title-panel .now { font-size: 21px; font-weight: 500; color: var(--ink-2); min-height: 26px; }
      .title-panel .now b { color: #7c3fa8; font-weight: 700; }
      .title-panel .tw { position: absolute; animation: cg-twinkle 2.2s ease-in-out infinite; }
      .title-panel .tw .cg-icon { width: 100%; height: 100%; }
      .title-panel .tw1 { left: 34px; top: 26px; width: 34px; height: 34px; }
      .title-panel .tw2 { left: 86px; bottom: 30px; width: 22px; height: 22px; animation-delay: .7s; }
      .title-panel .tw3 { right: 40px; top: 30px; width: 30px; height: 30px; animation-delay: 1.1s; }
      .title-panel .tw4 { right: 92px; bottom: 26px; width: 24px; height: 24px; animation-delay: .35s; }
      @keyframes cg-twinkle { 0%, 100% { transform: scale(.75) rotate(0deg); opacity: .55; } 50% { transform: scale(1.1) rotate(12deg); opacity: 1; } }
    </style>`;
  const now = root.querySelector('.now');
  let last = '';
  on('state', (s) => {
    const st = s.community?.stage;
    if (!st) return;
    const html = `Tap together to defeat <b>${esc(st.name)}</b>! · enemy ${st.step + 1} of ${st.count}`;
    if (html !== last) { now.innerHTML = html; last = html; }
  });
}
