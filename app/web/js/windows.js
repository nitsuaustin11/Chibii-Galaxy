// The capturable panes. Each is its own page at /w/<id> and its own region in /studio.
// A pane shows ONE screen at a time and rotates through its screens every ROTATE_MS, staggered by `turn`.
// Add ?view=<screen id> to a pane's page to pin one screen (no rotation), e.g. /w/viewers?view=board.
//
// size = design size in pixels; the pane scales to fit whatever region you give it.
// pos  = default spot on the 1920x1080 studio canvas.
export const ROTATE_MS = 15_000;
// Panes take turns: the pane with turn 0 switches, 5s later turn 1 switches, 5s later turn 2 ...
export const STAGGER_MS = 5_000;
// "How to play" slides up inside the chibi pane on turn 2. austin: every 30s, for 5s.
export const HOW_TO_PLAY = { everyMs: 30_000, showMs: 5_000, offsetMs: 2 * STAGGER_MS };
// Spotlight: the chibi pane's camera follows one viewer's buddy with their stats. austin: every 15s for 5s.
// Spotlights start 7.5s after the how-to sheet, so they sit at 7.5-12.5s and 22.5-27.5s of its 30s cycle
// and the sheet (0-5s) never shows while the camera is on a viewer.
export const SPOTLIGHT = { everyMs: 15_000, showMs: 5_000, offsetMs: HOW_TO_PLAY.offsetMs + 7_500 };

export const WINDOWS = [
  {
    // austin: fills the empty strip at the top of a phone-shaped LIVE
    id: 'title', title: 'Title', size: [800, 180], pos: [1110, 570],
    views: [{ id: 'title', title: 'CHIBI Galaxy title', load: () => import('./panels/title.js') }],
  },
  {
    id: 'chibi', title: 'Chibi world', size: [600, 880], pos: [30, 20],
    views: [{ id: 'chibi', title: 'Villain fight', load: () => import('./panels/chibi.js') }],
  },
  {
    id: 'viewers', title: 'Viewers', size: [440, 880], pos: [650, 20],
    turn: 0,
    views: [
      { id: 'board', title: 'Leaderboard + big moments', load: () => import('./panels/board.js') },
      { id: 'profiles', title: 'Keeper cards (3 viewers)', load: () => import('./panels/profiles.js') },
    ],
  },
  {
    id: 'sprites', title: 'Total sprites', size: [800, 200], pos: [1110, 20],
    views: [{ id: 'counter', title: 'Community sprites', load: () => import('./panels/counter.js') }],
  },
  {
    id: 'bars', title: 'Progress bars', size: [800, 300], pos: [1110, 250],
    turn: 1,
    views: [
      { id: 'spm', title: 'Sprites per minute', load: () => import('./panels/spm.js') },
      { id: 'heat', title: 'Likes per minute', load: () => import('./panels/heat.js') },
    ],
  },
  {
    // Pip, the AI helper bunny (austin): a full-screen GREEN window put on top of the whole LIVE and keyed out,
    // so Pip pops in from the edges and hops around in front of every panel. A phone screen: 1080x1920.
    // overlay: the studio and preview lay it over the whole canvas instead of giving it a slot.
    id: 'bunny', title: 'Pip (AI bunny, green-screen overlay)', size: [1080, 1920], pos: [0, 0], overlay: true, bg: 'green',
    views: [{ id: 'bunny', title: 'Pip pops in and answers the chat', load: () => import('./panels/bunny.js') }],
  },
];
export const byId = (id) => WINDOWS.find((w) => w.id === id);
