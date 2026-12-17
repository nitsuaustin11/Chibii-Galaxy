// Checks for the character list and the island picture (the parts that run without a browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, MOODS, characterInfo, cleanSize } from '../src/characters/index.js';
import { islandSvg } from '../src/characters/island.js';
import { CHARACTER_IDS } from '../src/shared/config.js';

test('every character the settings allow is in the list, in the same order', () => {
  assert.deepEqual(CHARACTERS.map((c) => c.id), CHARACTER_IDS);
});

test('each character has a name, kind, blurb, voice and a thumbnail path', () => {
  for (const c of CHARACTERS) {
    assert.ok(c.name && c.blurb);
    assert.ok(['3d', '2d'].includes(c.kind));
    assert.ok(c.voice > 0.5 && c.voice < 1.5);
    assert.equal(c.thumb, `/assets/characters/${c.id}.webp`);
    if (c.kind === '2d') assert.match(c.art, /^\/assets\/characters\/[a-z]+\.webp$/);
  }
});

test('unknown ids fall back to Pip and sizes are kept sensible', () => {
  assert.equal(characterInfo('nope').id, 'pip');
  assert.equal(characterInfo('__proto__').id, 'pip');
  assert.equal(characterInfo('hoot').id, 'hoot');
  assert.equal(cleanSize('abc'), 160);
  assert.equal(cleanSize(5), 16);
  assert.equal(cleanSize(1e9), 2000);
  assert.deepEqual(MOODS, ['content', 'happy', 'joy', 'sad', 'surprised']);
});

test('the island is a plain, solid SVG with feet on the grass', () => {
  const { svg, height, standY } = islandSvg(300);
  assert.match(svg, /^<svg [^>]*width="300.0"/);
  assert.ok(height > 150 && height < 250);
  assert.ok(standY > 0 && standY < height * 0.3);
  assert.doesNotMatch(svg, /script|on\w+=|href|url\(|opacity|Gradient/i);
  const bad = islandSvg('<script>');
  assert.ok(Number.isFinite(bad.height) && !bad.svg.includes('<script>'));
});
