// "How to play": a wide, short card that viewers can read at a glance.
import { icon } from '../assets.js';

const WAYS = [['like', 'Tap'], ['comment', 'Chat'], ['share', 'Share'], ['follow', 'Follow'], ['gift', 'Gift']];
const CMDS = [['#usemulti 1', 'boost your likes'], ['#useidle 1', 'earn while you watch'], ['#useshare 1', 'stronger shares'], ['#profile', 'show your card'], ['#evolve like', 'evolve at 1M']];

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel cmd-panel">
      <div class="left">
        <div class="cg-title pink">How to play</div>
        <div class="ways">${WAYS.map(([i, t]) => `<span>${icon(i)}${t}</span>`).join('')}</div>
        <div class="lead">Everything earns ${icon('sprite')} sprites!</div>
      </div>
      <ul>${CMDS.map(([c, t]) => `<li><code>${c}</code> ${t}</li>`).join('')}</ul>
    </div>
    <style>
      .cmd-panel { flex-direction: row; align-items: center; padding: 10px 20px; gap: 18px; }
      .cmd-panel .left { flex: 1.1; display: flex; flex-direction: column; align-items: center; gap: 6px; }
      .cmd-panel .cg-title { margin: 0; font-size: 24px; padding: 3px 20px 6px; }
      .cmd-panel .ways { display: flex; gap: 14px; font-weight: 700; font-size: 16px; }
      .cmd-panel .ways span { display: flex; flex-direction: column; align-items: center; }
      .cmd-panel .ways .cg-icon { width: 40px; height: 40px; animation: cg-wiggle 2.4s ease-in-out infinite; }
      .cmd-panel .ways span:nth-child(2n) .cg-icon { animation-delay: -1.2s; }
      .cmd-panel .lead { font-size: 18px; font-weight: 700; }
      .cmd-panel ul { flex: 1; margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; font-size: 17px; font-weight: 600; }
      .cmd-panel code { font-family: inherit; font-weight: 700; background: #fff; border: 3px solid var(--cg-ink); border-radius: 10px; padding: 0 8px; margin-right: 4px; }
    </style>`;
}
