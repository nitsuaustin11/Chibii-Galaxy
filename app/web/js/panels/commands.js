// Static "how to play" card that viewers can read.
import { icon } from '../assets.js';

export function mount(root) {
  root.innerHTML = `
    <div class="cg-panel cmd-panel">
      <div class="cg-title pink">How to play</div>
      <div class="cg-body">
        <div class="ways">
          <span>${icon('like')} Tap</span><span>${icon('comment')} Chat</span><span>${icon('share')} Share</span><span>${icon('follow')} Follow</span><span>${icon('gift')} Gift</span>
        </div>
        <p class="lead">Every interaction earns ${icon('sprite')} sprites and grows the chibi!</p>
        <ul>
          <li><code>#usemulti 1</code> boost your likes</li>
          <li><code>#useidle 1</code> earn while you watch</li>
          <li><code>#useshare 1</code> stronger share boost</li>
          <li><code>#profile</code> show your card</li>
          <li><code>#evolve like</code> evolve at 1M sprites</li>
        </ul>
      </div>
    </div>
    <style>
      .cmd-panel .ways { display: flex; justify-content: space-between; font-weight: 700; font-size: 18px; }
      .cmd-panel .ways .cg-icon { width: 26px; height: 26px; display: block; margin: 0 auto 2px; }
      .cmd-panel .ways span { text-align: center; }
      .cmd-panel .lead { margin: 6px 0 6px; font-size: 17px; font-weight: 600; text-align: center; }
      .cmd-panel ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 3px; font-size: 17px; font-weight: 500; }
      .cmd-panel .cg-title { margin-top: 10px; font-size: 22px; padding: 4px 22px 6px; }
      .cmd-panel .cg-body { padding-top: 4px; }
      .cmd-panel code { font-family: inherit; font-weight: 700; background: #fff; border: 3px solid var(--cg-ink); border-radius: 10px; padding: 0 8px; margin-right: 6px; }
    </style>`;
}
