// Asset slots. Every picture in the game has a slot name; drop a file with that name into
// app/web/assets/ (any of .png .webp .gif .jpg .svg) and it replaces the placeholder.
// The full list with sizes is in app/web/assets/README.md.
// Windows reload by themselves when files are added or removed.

let files = new Set();
let listing = '';

export async function loadAssets() {
  try {
    const res = await fetch('/api/assets', { cache: 'no-store' });
    const { files: list } = await res.json();
    files = new Set(list);
    listing = list.join('|');
  } catch { /* server down: placeholders */ }
  applyThemeAssets();
  // hot reload when austin drops in new art
  setInterval(async () => {
    try {
      const { files: list } = await (await fetch('/api/assets', { cache: 'no-store' })).json();
      if (list.join('|') !== listing) location.reload();
    } catch { /* ignore */ }
  }, 4000);
}

const EXT = ['png', 'webp', 'gif', 'jpg', 'jpeg', 'svg'];
let inline = null; // { 'backgrounds/chibi-scene.webp': 'data:...' } in the self-contained preview

/** Used by the self-contained preview page: assets come baked in instead of from the server. */
export function useInlineAssets(map) {
  inline = map;
  files = new Set(Object.keys(map));
  applyThemeAssets();
}

/** URL for a slot like "chibi/stage-2", or null if austin hasn't supplied it yet. */
export function assetUrl(slot) {
  for (const ext of EXT) {
    const f = `${slot}.${ext}`;
    if (files.has(f)) return inline ? inline[f] : `/assets/${f}`;
  }
  return null;
}

/** <img> for a slot, or the placeholder SVG markup. */
export function art(slot, placeholder, cls = '') {
  const url = assetUrl(slot);
  return url ? `<img class="${cls}" src="${url}" alt="" draggable="false">` : placeholder;
}

/**
 * Every viewer gets a chibi buddy from chibi/friends/ (picked from their id, so it never changes).
 * Returns a URL, or null if there are no friend images yet.
 */
export function buddyUrl(id) {
  const friends = [...files].filter((f) => f.startsWith('chibi/friends/')).sort();
  if (!friends.length) return null;
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const f = friends[(h >>> 0) % friends.length];
  return inline ? inline[f] : `/assets/${f}`;
}

export const icon = (name) => art(`icons/${name}`, ICONS[name] ? svgIcon(ICONS[name]) : '', 'cg-icon');

function applyThemeAssets() {
  const root = document.documentElement;
  const frame = assetUrl('ui/panel-frame');
  if (frame) { root.style.setProperty('--cg-frame-img', `url(${frame})`); root.classList.add('has-frame'); }
  const title = assetUrl('ui/title-banner');
  if (title) { root.style.setProperty('--cg-title-img', `url(${title})`); root.classList.add('has-title-img'); }
  for (const ext of ['woff2', 'woff', 'ttf', 'otf']) {
    if (files.has(`fonts/display.${ext}`)) {
      const style = document.createElement('style');
      style.textContent = `@font-face{font-family:'CGDisplay';src:url(/assets/fonts/display.${ext});font-display:swap}`;
      document.head.append(style);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Placeholders (simple SVGs in the cozy style; replace with real art any time)
// ---------------------------------------------------------------------------
const INK = '#5a3a22';

const svgIcon = (inner) => `<svg class="cg-icon" viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
const gem = (fill, shine = '#fff') =>
  `<path d="M32 6 54 24 32 58 10 24Z" fill="${fill}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M22 22 32 12 38 20" fill="none" stroke="${shine}" stroke-width="4" stroke-linecap="round" opacity=".8"/>`;

export const ICONS = {
  sprite: `<path d="M32 5 39 24 58 32 39 40 32 59 25 40 6 32 25 24Z" fill="#ffd66b" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
  'upgrade-stone': gem('#8fd3e8'),
  'evolution-stone': gem('#c9a7ef'),
  diamond: gem('#9ee2f5'),
  like: `<path d="M32 56C10 40 6 30 6 21 6 12 13 7 20 7c5 0 9 3 12 7 3-4 7-7 12-7 7 0 14 5 14 14 0 9-4 19-26 35Z" fill="#f59ab0" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
  comment: `<path d="M8 14c0-4 3-7 7-7h34c4 0 7 3 7 7v24c0 4-3 7-7 7H28L16 56V45h-1c-4 0-7-3-7-7Z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><circle cx="22" cy="26" r="3.5" fill="${INK}"/><circle cx="32" cy="26" r="3.5" fill="${INK}"/><circle cx="42" cy="26" r="3.5" fill="${INK}"/>`,
  share: `<path d="M36 8 58 28 36 48V37C22 37 13 42 6 54 8 36 17 22 36 19Z" fill="#9bd7a8" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
  follow: `<circle cx="32" cy="32" r="25" fill="#f7b6c2" stroke="${INK}" stroke-width="5"/><path d="M32 20v24M20 32h24" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
  gift: `<rect x="9" y="26" width="46" height="31" rx="5" fill="#f7b6c2" stroke="${INK}" stroke-width="5"/><rect x="5" y="17" width="54" height="12" rx="4" fill="#ffd66b" stroke="${INK}" stroke-width="5"/><path d="M32 17v40" stroke="${INK}" stroke-width="5"/><path d="M32 17c-6-12-20-10-14-2 3 3 9 2 14 2 5 0 11 1 14-2 6-8-8-10-14 2Z" fill="#ffd66b" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`,
  idle: `<circle cx="32" cy="34" r="24" fill="#fff" stroke="${INK}" stroke-width="5"/><path d="M32 20v15l9 6" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
  combo: `<path d="M36 4 12 36h17l-5 24 28-34H35Z" fill="#ffd66b" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
  trophy: `<path d="M18 8h28v14c0 10-6 17-14 17S18 32 18 22Z" fill="#ffd66b" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M18 14H8c0 10 5 14 11 14M46 14h10c0 10-5 14-11 14" fill="none" stroke="${INK}" stroke-width="5"/><path d="M26 39h12v8H26zM18 56h28v-9H18Z" fill="#e7a84a" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
  'power-generic': gem('#d7d2ca'),
  'power-common': gem('#a9dd8c'),
  'power-rare': gem('#8cc3ef'),
  'power-epic': gem('#c59bef'),
  'power-legendary': gem('#ffd35c'),
  'crown-1': `<path d="M8 50 4 16l16 14L32 8l12 22 16-14-4 34Z" fill="#ffd35c" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
  'crown-2': `<path d="M8 50 4 16l16 14L32 8l12 22 16-14-4 34Z" fill="#dfe3ea" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
  'crown-3': `<path d="M8 50 4 16l16 14L32 8l12 22 16-14-4 34Z" fill="#e8b07c" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
};

/** Placeholder central chibi for a growth stage. mood: 'happy' | 'calm' */
export function chibiPlaceholder(stage, mood = 'calm') {
  const body = '#ffe8a3', shade = '#f5d384', stroke = `stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`;
  const face = (y = 0) => `
    <g transform="translate(0 ${y})">
      <ellipse cx="62" cy="134" rx="12" ry="7" fill="#f5a3a0" opacity=".85"/>
      <ellipse cx="138" cy="134" rx="12" ry="7" fill="#f5a3a0" opacity=".85"/>
      ${mood === 'happy'
        ? `<path d="M68 116q10-13 20 0M112 116q10-13 20 0" fill="none" ${stroke}/><path d="M89 128q11 16 22 0Z" fill="#8a4a2e" ${stroke} stroke-width="4"/>`
        : `<circle cx="78" cy="116" r="7" fill="${INK}"/><circle cx="122" cy="116" r="7" fill="${INK}"/><circle cx="80" cy="113" r="2.4" fill="#fff"/><circle cx="124" cy="113" r="2.4" fill="#fff"/><path d="M92 129q8 8 16 0" fill="none" ${stroke} stroke-width="5"/>`}
    </g>`;
  const blob = `
    <path d="M100 48C150 48 178 88 178 132c0 32-28 46-78 46S22 164 22 132c0-44 28-84 78-84Z" fill="${body}" ${stroke}/>
    <path d="M30 150c14 16 40 22 70 22s56-6 70-22c-4 14-28 26-70 26s-66-12-70-26Z" fill="${shade}"/>
    <ellipse cx="26" cy="138" rx="12" ry="9" fill="${body}" ${stroke}/>
    <ellipse cx="174" cy="138" rx="12" ry="9" fill="${body}" ${stroke}/>`;
  const sprout = `<path d="M96 50q-18-26 2-32q8 14 2 32M104 50q18-26-2-32q-8 14-2 32" fill="${body}" ${stroke}/>`;
  const ears = `<path d="M70 62C58 30 62 8 74 8s20 26 14 50M130 62c12-32 8-54-4-54s-20 26-14 50" fill="${body}" ${stroke}/><path d="M74 22c-3 10-1 22 4 30M126 22c3 10 1 22-4 30" fill="none" stroke="#f5a3a0" stroke-width="7" stroke-linecap="round"/>`;
  const feet = `<ellipse cx="72" cy="180" rx="16" ry="9" fill="${body}" ${stroke}/><ellipse cx="128" cy="180" rx="16" ry="9" fill="${body}" ${stroke}/>`;
  const fluff = `<path d="M60 64q-8-16 8-16q2-14 16-8q8-12 20-2q14-8 18 6q16-2 12 16" fill="${body}" ${stroke}/>`;
  const flower = `<g transform="translate(132 40)"><circle cx="0" cy="-12" r="10" fill="#f7b6c2" ${stroke} stroke-width="4"/><circle cx="12" cy="0" r="10" fill="#f7b6c2" ${stroke} stroke-width="4"/><circle cx="0" cy="12" r="10" fill="#f7b6c2" ${stroke} stroke-width="4"/><circle cx="-12" cy="0" r="10" fill="#f7b6c2" ${stroke} stroke-width="4"/><circle r="7" fill="#ffd66b" ${stroke} stroke-width="4"/></g>`;
  const crown = `<path d="M70 44 64 12l20 16 16-22 16 22 20-16-6 32Z" fill="#ffd35c" ${stroke}/><circle cx="100" cy="30" r="5" fill="#f59ab0"/>`;

  let inner;
  if (stage <= 0) {
    inner = `
      <path d="M100 18c40 0 66 66 66 108 0 36-28 58-66 58s-66-22-66-58C34 84 60 18 100 18Z" fill="#fff3d6" ${stroke}/>
      <circle cx="74" cy="82" r="12" fill="#f7b6c2"/><circle cx="128" cy="64" r="9" fill="#b9e4c9"/><circle cx="134" cy="128" r="14" fill="#d6c5f0"/><circle cx="68" cy="146" r="9" fill="#bfe4f2"/>
      <path d="M58 110l14 10 12-12 14 12 14-12 14 12 14-10" fill="none" ${stroke} stroke-width="5"/>`;
  } else if (stage === 1) {
    inner = `${sprout}${blob}${face()}<path d="M24 150l18-14 16 16 18-16 16 16 16-16 16 16 18-16 16 16 18-14c0 24-36 34-76 34S24 174 24 150Z" fill="#fff3d6" ${stroke}/>`;
  } else if (stage === 2) {
    inner = `${fluff}${blob}${face()}${feet}`;
  } else if (stage === 3) {
    inner = `${ears}${blob}${face()}${feet}`;
  } else if (stage === 4) {
    inner = `${ears}${blob}${flower}${face()}${feet}`;
  } else {
    inner = `${ears}${blob}${crown}${face()}${feet}`;
  }
  const hue = stage > 5 ? `style="filter:hue-rotate(${(stage - 5) * 40}deg)"` : '';
  return `<svg viewBox="0 0 200 200" class="cg-chibi-svg" ${hue} aria-hidden="true">${inner}</svg>`;
}
