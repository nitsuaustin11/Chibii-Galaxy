// One icon set for the whole game: simple filled shapes with the same brown ink outline as the
// 3D characters, so nothing looks pasted in. Every icon is drawn on a 64x64 grid.
const INK = '#5a3a22';
const S = `stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;
const gem = (fill, hi = '#ffffff') =>
  `<path d="M32 7 53 25 32 57 11 25Z" fill="${fill}" ${S}/><path d="M11 25h42M23 25l9 32 9-32M21 25l11-18 11 18" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" opacity=".55"/><path d="M19 22l6-8" stroke="${hi}" stroke-width="3.5" stroke-linecap="round" opacity=".8"/>`;
const crown = (fill) => `<path d="M9 48 6 20l14 11 12-18 12 18 14-11-3 28Z" fill="${fill}" ${S}/><circle cx="32" cy="38" r="4" fill="#f59ab0"/>`;

const PATHS = {
  sprite: `<path d="M32 4C34 22 42 30 60 32 42 34 34 42 32 60 30 42 22 34 4 32 22 30 30 22 32 4Z" fill="#ffd25e" ${S}/><path d="M25 22c2-3 4-5 6-6" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".85" fill="none"/>`,
  like: `<path d="M32 55C12 41 7 31 7 22 7 13 14 8 21 8c5 0 9 3 11 7 2-4 6-7 11-7 7 0 14 5 14 14 0 9-5 19-25 33Z" fill="#f78fab" ${S}/><path d="M17 18c1-3 3-4 6-4" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".8" fill="none"/>`,
  comment: `<path d="M9 15c0-4 3-7 7-7h32c4 0 7 3 7 7v22c0 4-3 7-7 7H29L17 55V44h-1c-4 0-7-3-7-7Z" fill="#ffffff" ${S}/><circle cx="22" cy="26" r="3.6" fill="${INK}"/><circle cx="32" cy="26" r="3.6" fill="${INK}"/><circle cx="42" cy="26" r="3.6" fill="${INK}"/>`,
  share: `<path d="M35 9 57 29 35 49V38C21 38 13 42 7 53 9 35 18 22 35 20Z" fill="#9ed7a9" ${S}/>`,
  follow: `<circle cx="32" cy="32" r="24" fill="#f7b6c2" ${S}/><path d="M32 21v22M21 32h22" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
  gift: `<rect x="10" y="27" width="44" height="29" rx="5" fill="#f7b6c2" ${S}/><rect x="6" y="18" width="52" height="12" rx="4" fill="#ffd25e" ${S}/><path d="M32 18v38" stroke="${INK}" stroke-width="4.5"/><path d="M32 18c-6-11-19-9-13-2 3 3 8 2 13 2 5 0 10 1 13-2 6-7-7-9-13 2Z" fill="#ffd25e" ${S}/>`,
  idle: `<circle cx="32" cy="33" r="23" fill="#ffffff" ${S}/><path d="M32 20v14l9 6" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`,
  combo: `<path d="M36 5 13 36h16l-5 23 27-33H35Z" fill="#ffd25e" ${S}/>`,
  trophy: `<path d="M19 9h26v13c0 10-6 16-13 16S19 32 19 22Z" fill="#ffd25e" ${S}/><path d="M19 14H9c0 9 5 13 10 13M45 14h10c0 9-5 13-10 13" fill="none" ${S}/><path d="M27 38h10v7H27zM19 55h26v-9H19Z" fill="#e9a94a" ${S}/>`,
  stone: gem('#8fd3e8'),
  evo: gem('#c9a7ef'),
  diamond: gem('#9ee2f5'),
  'power-generic': gem('#ddd6cc'),
  'power-common': gem('#a9dd8c'),
  'power-rare': gem('#8cc3ef'),
  'power-epic': gem('#c59bef'),
  'power-legendary': gem('#ffd35c'),
  'crown-1': crown('#ffd35c'),
  'crown-2': crown('#dfe3ea'),
  'crown-3': crown('#eab384'),
  heat: `<path d="M33 5c3 11 17 17 17 32 0 11-8 20-18 20S14 48 14 37c0-8 5-12 8-16 1 6 3 8 6 9-2-9 0-17 5-25Z" fill="#ffb37a" ${S}/><path d="M32 57c-6 0-10-4-10-10 0-5 4-8 6-11 1 4 3 5 5 6 0-4 1-7 4-9 2 5 5 8 5 14 0 6-4 10-10 10Z" fill="#ffd25e"/>`,
  heart: `<path d="M32 55C15 43 7 33 7 22.5 7 15 13 9 20 9c5 0 9.3 2.8 12 7 2.7-4.2 7-7 12-7 7 0 13 6 13 13.5C57 33 49 43 32 55Z" fill="#ff8f8f" ${S}/><path d="M18 17c-3 1-5 4-5 7" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".7"/>`,
  star: `<path d="M32 6l7.6 16.5 18 2-13.4 12.3 3.8 17.8L32 45.6l-16 9 3.8-17.8L6.4 24.5l18-2Z" fill="#ffd25e" ${S}/>`,
};

/** Inline SVG markup for an icon. */
export const icon = (name, cls = '') => `<svg class="cg-icon ${cls}" viewBox="0 0 64 64" aria-hidden="true">${PATHS[name] || PATHS.sprite}</svg>`;
export const ICON_NAMES = Object.keys(PATHS);
