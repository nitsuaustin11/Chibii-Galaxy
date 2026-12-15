import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../server/engine/game.js';
import { likeMultiplier, idleMultiplier, shareBoost, comboMultiplier, evolutionStonesFor } from '../server/engine/math.js';

class MemStore {
  constructor() { this.viewers = {}; this.meta = null; }
  async loadStreamer() { return this.meta; }
  async loadViewer(_s, id) { return this.viewers[id] ? structuredClone(this.viewers[id]) : null; }
  async topViewers() { return Object.values(this.viewers).map((v) => structuredClone(v)); }
  async save(_s, profiles, meta) { for (const p of profiles) this.viewers[p.id] = structuredClone(p); if (meta) this.meta = meta; }
  async wipe() { this.viewers = {}; this.meta = null; }
  get label() { return 'mem'; }
}

const setup = async () => {
  let t = 1_000_000;
  const store = new MemStore();
  const engine = new GameEngine({ store, now: () => t });
  await engine.open('tester');
  clearInterval(engine.saveTimer);
  const user = (name) => ({ id: name, handle: name, nickname: name, avatar: '' });
  const send = (type, name, extra = {}) => engine.handle({ type, user: user(name), ts: t, ...extra });
  return { engine, store, send, tick: (ms) => { t += ms; }, now: () => t };
};

test('curves match the design doc', () => {
  assert.equal(likeMultiplier(0), 1);
  assert.equal(likeMultiplier(5), 3); // 1 + .5+.5+.4+.3+.3
  assert.equal(likeMultiplier(6), 3.2);
  assert.equal(idleMultiplier(0), 0); // idle starts at 0
  assert.equal(idleMultiplier(2), 2);
  assert.deepEqual(shareBoost(0), { mult: 2, durationS: 10 });
  assert.deepEqual(shareBoost(1), { mult: 2, durationS: 15 });
  assert.deepEqual(shareBoost(2), { mult: 2, durationS: 20 });
  assert.deepEqual(shareBoost(3), { mult: 2.1, durationS: 21 });
  assert.equal(comboMultiplier(99), 1);
  assert.equal(comboMultiplier(100), 2);
  assert.equal(comboMultiplier(250), 2.5);
  assert.equal(comboMultiplier(300, 0.5), 3.5);
  assert.equal(evolutionStonesFor(1_430_000), 1.4);
});

test('likes earn sprites, combos kick in, and no like events are dropped', async () => {
  const { engine, send } = await setup();
  for (let i = 0; i < 10; i++) await send('like', 'amy', { count: 10 });
  const p = engine.profiles.get('amy');
  assert.equal(p.run.likes, 100);
  // first 90 likes at 1x, the event that crosses 100 likes/min earns 2x
  assert.equal(p.sprites, 90 + 20);
  assert.equal(p.upgradeStones >= 1, true); // 100-like milestone
});

test('comments: 6+ chars, max 10 repeats, stone every 3 valid comments', async () => {
  const { engine, send } = await setup();
  await send('comment', 'bo', { text: 'hi' });
  await send('comment', 'bo', { text: 'hello there' });
  await send('comment', 'bo', { text: 'so cute omg' });
  const p = engine.profiles.get('bo');
  assert.equal(p.run.validComments, 2);
  assert.equal(p.upgradeStones, 1); // achievement "Chatty 1" only
  await send('comment', 'bo', { text: 'third valid one' });
  assert.equal(p.upgradeStones, 2); // + 1 for 3 valid comments
  for (let i = 0; i < 12; i++) await send('comment', 'bo', { text: 'spam spam' });
  assert.equal(p.run.validComments, 13); // only 10 of the 12 repeats count
});

test('gifts give 100 x diamonds sprites and 1 stone per diamond', async () => {
  const { engine, send } = await setup();
  await send('gift', 'cat', { diamonds: 5, giftName: 'Finger Heart' });
  const p = engine.profiles.get('cat');
  assert.equal(p.sprites, 500);
  // 5 for diamonds + achievements: Collected 100, Gifted 1, Generic stones 1
  assert.equal(p.upgradeStones, 5 + 3);
});

test('upgrades and idle via chat commands', async () => {
  const { engine, send, tick } = await setup();
  await send('gift', 'dee', { diamonds: 10 });
  const p = engine.profiles.get('dee');
  const stones = p.upgradeStones;
  await send('comment', 'dee', { text: '#useidle 2' });
  assert.equal(p.levels.idle, 2);
  assert.equal(p.upgradeStones, stones - 2 + 1); // + achievement "Upgraded 1"
  const before = p.sprites;
  tick(10_000);
  await send('follow', 'dee');
  // 10s idle x idleBase 1 x idle mult 2 x not following yet (follow applies after payout)
  assert.equal(p.sprites - before, 20);
  assert.equal(p.following, true);
});

test('idle pays the real elapsed time: quick taps are not each rounded up to a second', async () => {
  const { engine, send, tick } = await setup();
  await send('gift', 'eli', { diamonds: 10 });
  await send('comment', 'eli', { text: '#useidle 2' }); // idle x2
  const p = engine.profiles.get('eli');
  const before = p.sprites;
  for (let i = 0; i < 10; i++) { tick(100); await send('like', 'eli', { count: 1 }); }
  // 10 likes x 1 sprite, plus exactly 1 second of idle x 2 (the old code paid 10 seconds = 20)
  assert.equal(p.sprites - before, 10 + 2);
  tick(2500);
  await send('like', 'eli', { count: 1 });
  assert.equal(p.sprites - before, 10 + 2 + 1 + 5); // 2.5s more idle x 2
});

test('share boost doubles likes for 10s', async () => {
  const { engine, send, tick } = await setup();
  await send('share', 'eve');
  await send('like', 'eve', { count: 10 });
  const p = engine.profiles.get('eve');
  assert.equal(p.sprites, 20);
  tick(11_000);
  await send('like', 'eve', { count: 10 });
  assert.equal(p.sprites, 30);
});

test('evolution resets the run but keeps achievements and lifetime', async () => {
  const { engine, send } = await setup();
  await send('gift', 'fay', { diamonds: 10_000 }); // 1,000,000 sprites
  const p = engine.profiles.get('fay');
  const ach = Object.keys(p.achievements).length;
  await send('comment', 'fay', { text: '#evolve like' });
  assert.equal(p.evolutionCount, 1);
  assert.equal(p.sprites, 0);
  assert.equal(p.bonuses.likeBase, 2);
  assert.ok(p.lifetimeSprites >= 1_000_000);
  assert.ok(Object.keys(p.achievements).length >= ach);
  await send('like', 'fay', { count: 10 });
  assert.equal(p.sprites, 20); // likeBase 2
});

test('profiles save as plain objects and reload', async () => {
  const { engine, store, send } = await setup();
  await send('like', 'gus', { count: 5 });
  await engine.flush();
  assert.equal(store.viewers.gus.run.likes, 5);
  assert.equal(store.meta.totalSprites, 5);
  const engine2 = new GameEngine({ store });
  await engine2.open('tester');
  clearInterval(engine2.saveTimer);
  assert.equal(engine2.profiles.get('gus').sprites, 5);
  assert.equal(engine2.community.totalSprites, 5);
});

test('power stones: 1 generic per 100 sprites, 100 convert up', async () => {
  const { engine, send } = await setup();
  await send('gift', 'hal', { diamonds: 100 }); // 10,000 sprites -> 100 generic -> 1 common
  const p = engine.profiles.get('hal');
  assert.equal(p.power.generic, 0);
  assert.equal(p.power.common, 1);
});

test('like shout-out: 100 likes within 5 minutes, then the tally starts over', async () => {
  const { engine, send, tick } = await setup();
  const shouts = [];
  engine.on('fx', (f) => { if (f.kind === 'likeShout') shouts.push(f); });
  for (let i = 0; i < 9; i++) { await send('like', 'amy', { count: 10 }); tick(20_000); }
  assert.equal(shouts.length, 0); // 90 likes
  await send('like', 'amy', { count: 10 });
  assert.equal(shouts.length, 1);
  assert.equal(shouts[0].likes, 100);
  assert.equal(shouts[0].user.id, 'amy');
  assert.equal(shouts[0].sprites > 0, true);
  // too slow: 50 likes, then a gap longer than 5 minutes, then 60 more -> no shout-out
  tick(20_000); await send('like', 'amy', { count: 50 });
  tick(6 * 60_000); await send('like', 'amy', { count: 60 });
  assert.equal(shouts.length, 1);
  // fast tapper within 15s of the last shout keeps adding to the same one
  tick(1000); await send('like', 'amy', { count: 60 });
  assert.equal(shouts.length, 2);
  assert.equal(shouts[1].likes, 120);
});

test('viewers who already follow get the follower idle bonus without a follow event', async () => {
  const { engine, store, tick } = await setup();
  const seen = [];
  engine.on('fx', (f) => seen.push(f.kind));
  await engine.handle({ type: 'like', user: { id: 'old', handle: 'old', nickname: 'old', avatar: '', following: true }, ts: 1_000_000, count: 1 });
  const p = engine.profiles.get('old');
  assert.equal(p.following, true);
  assert.equal(seen.includes('follow'), false); // no "followed!" pop-up for an old follow
});

test('existing followers are read from TikTok event data', async () => {
  const { followsStreamer } = await import('../server/sources/TikTokConnectorSource.js');
  assert.equal(followsStreamer({ userIdentity: { isFollowerOfAnchor: true } }), true);
  assert.equal(followsStreamer({ userIdentity: { isMutualFollowingWithAnchor: true } }), true);
  assert.equal(followsStreamer({ user: { followInfo: { followStatus: '1' } } }), true);
  assert.equal(followsStreamer({ user: { followInfo: { followStatus: '0' } }, userIdentity: { isFollowerOfAnchor: false } }), false);
  assert.equal(followsStreamer({}), false);
});

test('villains: 1,000 HP for the first 5, 5,000 for the next 5, then 10,000 each, 20 in a row', async () => {
  const { centralStage, villainHp } = await import('../server/engine/math.js');
  const { GAME } = await import('../server/config/game.js');
  assert.equal(GAME.centralChibi.stages.length, 20);
  assert.deepEqual([0, 4, 5, 9, 10, 19, 20, 55].map(villainHp), [1000, 1000, 5000, 5000, 10000, 10000, 10000, 10000]);
  assert.equal(centralStage(0).name, 'Grumble');
  assert.deepEqual([centralStage(999).index, centralStage(1000).index, centralStage(4999).index, centralStage(5000).index], [0, 1, 4, 5]);
  assert.equal(centralStage(1500).progress, 0.5);
  // 5 x 1K + 5 x 5K = 30K for the first 10
  const s10 = centralStage(30_000);
  assert.deepEqual([s10.index, s10.at, s10.nextAt, s10.hp], [10, 30_000, 40_000, 10_000]);
  assert.equal(centralStage(29_999).index, 9);
  assert.equal(centralStage(32_500).progress, 0.25);
  // the 20th is King Grumpus; then round 2 starts with Grumble at 10K HP
  const last = centralStage(30_000 + 9 * 10_000);
  assert.deepEqual([last.index, last.name, last.nextName, last.nextRound], [19, 'King Grumpus', 'Grumble', 1]);
  const loop = centralStage(30_000 + 10 * 10_000);
  assert.deepEqual([loop.step, loop.round, loop.name, loop.index, loop.hp], [0, 1, 'Grumble', 20, 10_000]);
});

test('first like of a stream sends one welcome; levels go up every 1,000 lifetime sprites', async () => {
  const { engine, send } = await setup();
  const fx = [];
  engine.on('fx', (f) => fx.push(f));
  await send('comment', 'cy', { text: 'hello there' });
  await send('like', 'cy', { count: 5 });
  await send('like', 'cy', { count: 5 });
  const hellos = fx.filter((f) => f.kind === 'hello');
  assert.equal(hellos.length, 1);
  assert.equal(hellos[0].isNew, false); // they had chatted before liking
  assert.equal(hellos[0].user.lv, 1);
  await send('like', 'dee', { count: 1 });
  assert.equal(fx.filter((f) => f.kind === 'hello' && f.user.id === 'dee')[0].isNew, true);
  const p = engine.profiles.get('cy');
  engine.addSprites(p, 1_000, 'gift', 0);
  const up = fx.filter((f) => f.kind === 'levelup');
  assert.equal(up.length, 1);
  assert.equal(up[0].level, 2);
  // a new stream greets everyone again
  await engine.open('tester');
  clearInterval(engine.saveTimer);
  await send('like', 'cy', { count: 1 });
  assert.equal(fx.filter((f) => f.kind === 'hello' && f.user.id === 'cy').length, 2);
});

test('only viewers who interact are on the field; watching alone is not enough', async () => {
  const { engine, send, tick } = await setup();
  const onField = () => engine.publicState().rates.active.map((u) => u.id).sort();
  await send('join', 'watcher');
  await send('share', 'sharer');
  await send('follow', 'follower');
  await send('comment', 'chatter', { text: 'hello there!' });
  await send('like', 'tapper', { count: 3 });
  assert.deepEqual(onField(), ['chatter', 'follower', 'sharer', 'tapper']); // not the watcher
  tick(20_000);
  await send('like', 'tapper');
  tick(15_000); // 35s after the others' last interaction, 15s after tapper's
  assert.deepEqual(onField(), ['tapper']);
  await send('comment', 'sharer', { text: 'back again' }); // any interaction brings them back
  assert.deepEqual(onField(), ['sharer', 'tapper']);
  tick(31_000);
  assert.deepEqual(onField(), []);
});

test('beating a villain sends a stage fx naming the one defeated and the next one', async () => {
  const { engine, send } = await setup();
  const fx = [];
  engine.on('fx', (f) => f.kind === 'stage' && fx.push(f));
  await send('gift', 'big', { diamonds: 12, giftName: 'Rose' });
  assert.equal(fx.length, 1);
  assert.deepEqual([fx[0].prev, fx[0].name, fx[0].stage], ['Grumble', 'Sir Sulk', 1]);
});

test('an old save keeps its total sprites but meets the villains from the first one; damage is saved', async () => {
  const store = new MemStore();
  store.meta = { totalSprites: 111_202, players: 210 };
  const engine = new GameEngine({ store, now: () => 1_000_000 });
  await engine.open('tester');
  clearInterval(engine.saveTimer);
  assert.equal(engine.community.totalSprites, 111_202);
  assert.equal(engine.publicState().community.stage.name, 'Grumble');
  await engine.handle({ type: 'comment', text: 'hi', user: { id: 'a', handle: 'a', nickname: 'a', avatar: '' }, ts: 1_000_000 });
  await engine.flush();
  assert.ok(store.meta.villainDamage > 0 && store.meta.villainDamage < 1000);
  assert.equal(store.meta.totalSprites, 111_202 + store.meta.villainDamage);
});
