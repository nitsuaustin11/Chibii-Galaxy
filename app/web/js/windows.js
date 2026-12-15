// Every capturable mini window. Each one is its own page at /w/<id> and its own panel in /studio.
// size = design size in pixels; the window scales to fit whatever region you give it.
// pos = default spot on the 1920x1080 studio canvas (drag to change, saved per browser).
export const WINDOWS = [
  { id: 'chibi', title: 'Central chibi', size: [560, 560], pos: [680, 30], load: () => import('./panels/chibi.js') },
  { id: 'counter', title: 'Sprite counter', size: [620, 200], pos: [650, 615], load: () => import('./panels/counter.js') },
  { id: 'leaderboard', title: 'Top chibi keepers', size: [440, 520], pos: [40, 30], load: () => import('./panels/leaderboard.js') },
  { id: 'feed', title: 'Event feed', size: [440, 520], pos: [1440, 30], load: () => import('./panels/feed.js') },
  { id: 'spotlight', title: 'Viewer card', size: [480, 340], pos: [1400, 575], load: () => import('./panels/spotlight.js') },
  { id: 'heat', title: 'Room heat', size: [480, 170], pos: [40, 900], load: () => import('./panels/heat.js') },
  { id: 'commands', title: 'How to play', size: [480, 300], pos: [40, 575], load: () => import('./panels/commands.js') },
  { id: 'toast', title: 'Pop-up alerts', size: [600, 140], pos: [660, 840], load: () => import('./panels/toast.js') },
];
export const byId = (id) => WINDOWS.find((w) => w.id === id);
