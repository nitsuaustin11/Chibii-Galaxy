// Every capturable mini window. Each one is its own page at /w/<id> and its own panel in /studio.
// size = design size in pixels; the window scales to fit whatever region you give it.
// pos = default spot on the 1920x1080 studio canvas (press E in /studio to move; saved per browser).
export const WINDOWS = [
  { id: 'chibi', title: 'Central chibi', size: [480, 720], pos: [500, 20], load: () => import('./panels/chibi.js') },
  { id: 'counter', title: 'Community sprites', size: [440, 200], pos: [1010, 20], load: () => import('./panels/counter.js') },
  { id: 'spm', title: 'Sprites per minute', size: [440, 300], pos: [1010, 240], load: () => import('./panels/spm.js') },
  { id: 'heat', title: 'Likes per minute', size: [440, 220], pos: [1010, 560], load: () => import('./panels/heat.js') },
  { id: 'leaderboard', title: 'Top keepers', size: [440, 520], pos: [30, 20], load: () => import('./panels/leaderboard.js') },
  { id: 'commands', title: 'How to play', size: [440, 300], pos: [30, 560], load: () => import('./panels/commands.js') },
  { id: 'feed', title: 'Event feed', size: [440, 520], pos: [1470, 20], load: () => import('./panels/feed.js') },
  { id: 'spotlight', title: 'Viewer card', size: [440, 340], pos: [1470, 560], load: () => import('./panels/spotlight.js') },
  { id: 'toast', title: 'Pop-up alerts', size: [600, 140], pos: [440, 800], load: () => import('./panels/toast.js') },
];
export const byId = (id) => WINDOWS.find((w) => w.id === id);
