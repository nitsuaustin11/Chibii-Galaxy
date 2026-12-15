// The four capturable panes. Each is its own page at /w/<id> and its own region in /studio.
// A pane shows ONE screen at a time and rotates through its screens (rotateMs).
// Add ?view=<screen id> to a pane's page to pin one screen (no rotation), e.g. /w/viewers?view=leaderboard.
//
// size = design size in pixels; the pane scales to fit whatever region you give it.
// pos  = default spot on the 1920x1080 studio canvas.
// phone = where the pane sits on a 1080x1920 phone screen (used by the phone preview).
export const ROTATE_MS = 15_000;

export const WINDOWS = [
  {
    id: 'chibi', title: 'Chibi world', size: [600, 880], pos: [30, 100], phone: [20, 470, 600, 880],
    views: [{ id: 'chibi', title: 'Central chibi', load: () => import('./panels/chibi.js') }],
  },
  {
    id: 'viewers', title: 'Viewers', size: [440, 880], pos: [650, 100], phone: [630, 470, 430, 860],
    views: [
      { id: 'profiles', title: 'Viewer profiles', load: () => import('./panels/profiles.js') },
      { id: 'leaderboard', title: 'Top keepers', load: () => import('./panels/leaderboard.js') },
      { id: 'feed', title: 'Big moments', load: () => import('./panels/feed.js') },
    ],
  },
  {
    id: 'sprites', title: 'Total sprites', size: [800, 200], pos: [1110, 100], phone: [20, 190, 1040, 260],
    views: [
      { id: 'counter', title: 'Community sprites', load: () => import('./panels/counter.js') },
      { id: 'commands', title: 'How to play', load: () => import('./panels/commands.js') },
    ],
  },
  {
    id: 'bars', title: 'Progress bars', size: [800, 300], pos: [1110, 330], phone: [20, 1370, 1040, 390],
    views: [
      { id: 'spm', title: 'Sprites per minute', load: () => import('./panels/spm.js') },
      { id: 'heat', title: 'Likes per minute', load: () => import('./panels/heat.js') },
    ],
  },
];
export const byId = (id) => WINDOWS.find((w) => w.id === id);
