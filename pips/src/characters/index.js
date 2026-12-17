// The pips characters: who they are, and one function that builds any of them on screen.
// 3D buddies (pip, ember, mocha) are drawn with WebGL; 2D buddies (lumi, hoot) are pictures moved with small tweens;
// clip buddies (biz) play short see-through video loops (and fall back to their still picture where those can't play).
// The 3D code is loaded only when a 3D buddy is actually shown, so the store page stays light.
import { createSprite2d } from './sprite2d.js';
import { createClipCharacter, clipsSupported } from './clip2d.js';

export const CHARACTERS = [
  { id: 'pip', name: 'Pip', kind: '3d', blurb: 'snow bunny with a bow', voice: 1.0, thumb: '/assets/characters/pip.webp' },
  { id: 'ember', name: 'Ember', kind: '3d', blurb: 'little fox', voice: 0.9, thumb: '/assets/characters/ember.webp' },
  { id: 'mocha', name: 'Mocha', kind: '3d', blurb: 'sleepy penguin', voice: 0.8, thumb: '/assets/characters/mocha.webp' },
  { id: 'lumi', name: 'Lumi', kind: '2d', blurb: 'pink axolotl', voice: 1.15, thumb: '/assets/characters/lumi.webp', art: '/assets/characters/lumi.webp' },
  { id: 'hoot', name: 'Hoot', kind: '2d', blurb: 'wise little owl', voice: 0.85, thumb: '/assets/characters/hoot.webp', art: '/assets/characters/hoot.webp' },
  { id: 'ferret', name: 'Biz', kind: 'clip', blurb: 'business ferret', voice: 0.95, thumb: '/assets/characters/ferret.webp', art: '/assets/characters/ferret/idle.webp', clips: '/assets/characters/ferret/',
    anims: ['glance', 'think', 'turn', 'startle', 'talk-left', 'talk-right'] }, // add 'walk' once walk.webm is in the folder
];

export const MOODS = ['content', 'happy', 'joy', 'sad', 'surprised'];

/** The registry entry for an id (unknown ids get Pip, so nothing ever breaks). */
export function characterInfo(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

/** A safe box size in pixels. */
export function cleanSize(px) {
  const n = Number(px);
  return Number.isFinite(n) ? Math.round(Math.min(2000, Math.max(16, n))) : 160;
}

/**
 * Build a character on screen. Returns { el, setSize, setMood, talk, look, hop, update, destroy }.
 * el is a sizePx x sizePx box with the character's feet at the bottom middle.
 */
export async function createCharacter(id, { sizePx = 160 } = {}) {
  const info = characterInfo(id);
  const size = cleanSize(sizePx);
  if (info.kind === '3d') {
    try {
      const { create3d } = await import('./three/character3d.js');
      return create3d(info.id, { sizePx: size });
    } catch {
      // no WebGL on this computer: show the still picture instead, with the same little tweens
      return createSprite2d(info.thumb, { sizePx: size });
    }
  }
  if (info.kind === 'clip' && clipsSupported()) {
    try {
      return await createClipCharacter(info.clips, { sizePx: size, anims: info.anims });
    } catch {
      // fall through to the still picture
    }
  }
  return createSprite2d(info.art, { sizePx: size });
}
