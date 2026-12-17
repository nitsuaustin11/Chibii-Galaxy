// The storefront (index.html): buddy cards, the price from our server, and a small live demo of a buddy
// peeking into a pretend stream. All text that goes on the page is set with textContent.
import { CHARACTERS } from '../characters/index.js';
import { defaults, sanitize } from '../shared/config.js';
import { publicConfig } from './api.js';

const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// ---------- meet the buddies ----------
function renderBuddies() {
  const list = $('buddy-list');
  if (!list) return;
  for (const c of CHARACTERS) {
    const card = el('article', 'card lift buddy');
    const thumb = el('div', 'thumb');
    const img = el('img');
    img.src = c.thumb;
    img.alt = `${c.name}, the ${c.blurb}`;
    img.loading = 'lazy';
    img.width = 160;
    img.height = 160;
    thumb.append(img);
    const tag = el('span', c.kind === '3d' ? 'tag' : 'tag tag-gold', { '3d': '3D', clip: '2D animated' }[c.kind] || '2D');
    card.append(thumb, el('h3', '', c.name), el('p', '', c.blurb), tag);
    list.append(card);
  }
}

// ---------- price ----------
async function renderPrice() {
  try {
    const cfg = await publicConfig();
    const label = typeof cfg?.price?.label === 'string' ? cfg.price.label.trim().slice(0, 60) : '';
    if (label) $('price-label').textContent = label;
  } catch {
    // no server answer (e.g. a plain preview): the generic label stays
  }
}

// ---------- the live demo ----------
const DEMO_LINES = [
  { to: 'mia_plays', q: 'hiii first time here!', text: 'Welcome in, Mia! Grab a comfy seat, you’re family now!' },
  { to: 'leo', q: '#pip what game is next?', text: 'Cozy farming time next, I already packed the carrots!' },
  { to: 'sunny.days', q: 'this overlay is so cute', text: 'Aww, thank you! I practised my peeking all week!' },
  { to: 'kai_88', q: '@Pip are you a real bunny?', text: 'Real fluffy, real hoppy, and really happy you’re here!' },
];

// lines for a ferret demo (when the demo box says data-character="ferret")
const BIZ_LINES = [
  { to: 'mira.plays', q: 'hi biz!! 👋', text: 'Hey Mira! Welcome to the business, grab a desk!' },
  { to: 'leo', q: 'what are we playing next?', text: 'Cozy farming next. I already filed the paperwork.' },
  { to: 'sunny.days', q: 'love the tie lol', text: 'Thank you! Casual Friday, but make it business.' },
  { to: 'kai_88', q: 'are you a real ferret?', text: 'Real ferret, real tie, really happy you’re here!' },
];

async function startDemo() {
  const box = $('demo');
  if (!box) return;
  const who = box.dataset.character || '';
  const lines = who === 'ferret' ? BIZ_LINES : DEMO_LINES;
  let stage;
  try {
    const { createStage } = await import('../overlay/engine.js');
    const base = defaults();
    const cfg = sanitize({
      ...base,
      ...(who ? { character: who } : {}),
      chroma: '#efe9ff', // same soft colour as the pretend stream, so no key colour is ever visible
      size: 0.34,
      shroud: { style: 'cloud', color: '#fff4e0' },
      entries: [
        { edge: 3, t: 0.72, kind: 'peek', depth: 1 },
        { edge: 2, t: 0.35, kind: 'walk', t2: 0.7, depth: 1 },
        { edge: 1, t: 0.45, kind: 'peek', depth: 0.9 },
      ],
      sound: { voice: false, volume: 0 },
    });
    const { characterTuning } = await import('./api.js');
    stage = await createStage(box, cfg, { mode: 'live', tuning: await characterTuning() });
  } catch {
    return; // the demo is a nice extra: the page works fine without it
  }

  let visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries.some((e) => e.isIntersecting); }).observe(box);
  }
  let i = 0;
  const next = async () => {
    if (visible && !document.hidden) {
      const line = lines[i++ % lines.length];
      try { await stage.say(line.text, { to: line.to, q: line.q }); } catch { /* keep looping */ }
    }
    setTimeout(next, 9000);
  };
  setTimeout(next, 1200);
}

const year = $('year');
if (year) year.textContent = String(new Date().getFullYear());
renderBuddies();
renderPrice();
startDemo();
