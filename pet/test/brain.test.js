import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keywordBrain, ACTIONS, EMOTES, MOOD_LIST } from '../public/js/brain.js';
import { makeCamera, makeWorld, heightAt, stepWorld } from '../public/js/world.js';

test('the keyword brain understands the basics', () => {
  assert.equal(keywordBrain('wanna get the ball?').action, 'fetch');
  assert.equal(keywordBrain('dinner time!').action, 'eat');
  assert.equal(keywordBrain('time for a nap').action, 'sleep');
  assert.equal(keywordBrain('no! bad!').mood, 'sad');
  const r = keywordBrain('flibbertigibbet');
  assert.equal(r.action, 'look_at_you');
  for (const t of ['ball', 'food', 'hello', 'box', 'spin', '???']) {
    const x = keywordBrain(t);
    assert.ok(ACTIONS.includes(x.action) && EMOTES.includes(x.emote) && MOOD_LIST.includes(x.mood), t);
  }
});

test('the camera puts the floor where you click', () => {
  const cam = makeCamera(1200, 675);
  const q = cam.p(0.7, 0, 2.1);
  const f = cam.floor(q.x, q.y);
  assert.ok(Math.abs(f.x - 0.7) < 1e-9 && Math.abs(f.z - 2.1) < 1e-9);
  assert.ok(cam.p(0, 0, 3).s < cam.p(0, 0, 1).s, 'far things are smaller');
});

test('the box is solid ground, and a dropped ball comes to rest', () => {
  const w = makeWorld();
  assert.equal(heightAt(w, w.box.x, w.box.z), w.box.h);
  assert.equal(heightAt(w, 0, 1), 0);
  Object.assign(w.ball, { x: 0, y: 1, z: 1.5, vx: 1, vy: 0, vz: 0.5 });
  for (let i = 0; i < 600; i++) stepWorld(w, 1 / 60);
  assert.ok(Math.abs(w.ball.y - w.ball.r) < 0.01 || Math.abs(w.ball.y - (w.box.h + w.ball.r)) < 0.01);
  assert.ok(Math.hypot(w.ball.vx, w.ball.vz) < 0.2);
});
