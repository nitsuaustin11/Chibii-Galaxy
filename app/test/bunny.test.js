import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { Bunny, BUNNY, chatOk, cleanReply, builtinReply } from '../server/bunny.js';

const fakeEngine = () => Object.assign(new EventEmitter(), { community: { villainDamage: 250 } });
const user = (n) => ({ id: `u_${n}`, nickname: n, handle: n, lv: 3 });
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pip-'));

test('chat filter skips commands, links, rude words and emoji-only', () => {
  assert.equal(chatOk('hi pip!'), true);
  assert.equal(chatOk('#profile'), false);
  assert.equal(chatOk('check www.example.com'), false);
  assert.equal(chatOk('go to http://x.y'), false);
  assert.equal(chatOk('you suck sh1t'), false);
  assert.equal(chatOk('😍😍'), false);
});

test('replies are one safe sentence', () => {
  assert.equal(cleanReply('Pip: "Hi Mo, tap to help! Also here is more."'), 'Hi Mo, tap to help!');
  assert.equal(cleanReply('Follow me on instagram!'), null);
  assert.equal(cleanReply('Visit example.com now!'), null);
  assert.equal(cleanReply('Please send gifts to help!'), null);
  assert.ok(cleanReply('a'.repeat(300)).length <= BUNNY.maxChars);
});

test('built-in replies know the villain and the viewer', () => {
  const ctx = { name: 'Mo', lv: 4, villain: 'Grumble', hp: '750', hpMax: '1,000' };
  assert.match(builtinReply('how do I play?', ctx, () => 0), /Grumble/);
  assert.match(builtinReply('what level am i', ctx, () => 0), /level 4/);
  assert.match(builtinReply('zzz', ctx, () => 0), /Mo/);
});

test('one reply per tick, taking turns between viewers', async () => {
  let clock = 1_000_000;
  const engine = fakeEngine();
  const pip = new Bunny({ engine, dataDir: tmpDir(), now: () => clock });
  pip.settings.brain = 'builtin';
  const said = [];
  pip.on('say', (s) => said.push(s));
  pip.start();
  pip.stop(); // tick by hand
  engine.emit('chat', { user: user('a'), text: 'hi pip', ts: clock });
  engine.emit('chat', { user: user('b'), text: 'hello!', ts: clock });
  await pip.tick();
  assert.equal(said.length, 1);
  engine.emit('chat', { user: user(said[0].to.nickname), text: 'me again', ts: clock });
  clock += BUNNY.everyMs;
  await pip.tick();
  assert.equal(said.length, 2);
  assert.notEqual(said[1].to.id, said[0].to.id, 'the viewer not answered yet goes first');
  // old messages are dropped
  engine.emit('chat', { user: user('c'), text: 'hey', ts: clock });
  clock += BUNNY.freshMs + 1;
  await pip.tick();
  assert.equal(said.length, 2);
});

test('the Claude key is saved locally and never sent out', async () => {
  const dir = tmpDir();
  const pip = new Bunny({ engine: fakeEngine(), dataDir: dir });
  pip.checkLocal = async () => pip.local; // no network in tests
  await assert.rejects(() => pip.configure({ apiKey: 'not-a-key' }));
  const key = 'sk-ant-api03-' + 'x'.repeat(40) + 'WXYZ';
  await pip.configure({ apiKey: key, settings: { brain: 'claude', model: 'claude-haiku-5-5' } });
  const pub = JSON.stringify(pip.publicStatus());
  assert.ok(!pub.includes(key.slice(0, 20)));
  assert.match(pub, /…WXYZ/);
  const again = new Bunny({ engine: fakeEngine(), dataDir: dir });
  assert.equal(again.brainNow(), 'claude');
  assert.equal(again.settings.model, 'claude-haiku-5-5');
});

test('when Claude fails, Pip says why on the control page and still answers', async () => {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const apiErr = (status, message) => Anthropic.APIError.generate(status, { type: 'error', error: { type: 'x', message } }, undefined, new Headers());
  const key = 'sk-ant-api03-' + 'x'.repeat(40) + 'WXYZ';
  const make = async (fake, model = 'claude-opus-5-5') => {
    const pip = new Bunny({ engine: fakeEngine(), dataDir: tmpDir() });
    pip.checkLocal = async () => pip.local;
    await pip.configure({ apiKey: key, settings: { brain: 'claude', model } });
    pip.client = fake; pip.clientKey = key;
    return pip;
  };
  const ok = { content: [{ type: 'text', text: 'Yay, welcome to the galaxy, Mo!' }], usage: { input_tokens: 300, output_tokens: 20 }, stop_reason: 'end_turn' };
  const ctx = { name: 'Mo', lv: 1, villain: 'Sir Sulk', hp: '10', hpMax: '1,000' };

  // a wrong key: a built-in reply, and a plain reason
  let pip = await make({ messages: { create: async () => { throw apiErr(401, 'invalid x-api-key'); } }, beta: { messages: { create: async () => { throw apiErr(401, 'invalid x-api-key'); } } } });
  let r = await pip.think('what is this game', ctx);
  assert.equal(r.brain, 'builtin');
  assert.match(pip.stats.lastError, /did not accept the key/);

  // no credit left
  pip = await make({ messages: { create: async () => { throw apiErr(400, 'Your credit balance is too low to access the Anthropic API.'); } } }, 'claude-haiku-5-5');
  await pip.think('hi', ctx);
  assert.match(pip.stats.lastError, /out of credit/);

  // the account turns the fallback option down: ask again without it, and keep doing that
  let plain = 0;
  pip = await make({ messages: { create: async () => { plain++; return ok; } }, beta: { messages: { create: async () => { throw apiErr(400, 'fallbacks: unknown field'); } } } });
  r = await pip.think('hi pip', ctx);
  assert.deepEqual([r.brain, r.text, pip.plainOnly, pip.stats.lastError], ['claude', ok.content[0].text, true, '']);
  await pip.think('hi again', ctx);
  assert.equal(plain, 2);

  // a Claude app sign-in code is not an API key
  await assert.rejects(() => pip.configure({ apiKey: 'sk-ant-oat01-' + 'y'.repeat(40) }), /sign-in code/);
});
