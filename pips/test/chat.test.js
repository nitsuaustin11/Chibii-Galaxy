// Tests for the overlay's chat pieces: safety rules, the responder (with a fake clock), and the chat readers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatOk, cleanReply } from '../src/overlay/chat/safety.js';
import { createResponder, calledText } from '../src/overlay/chat/responder.js';
import { parseIrcLine, parseTwitchChat, connectTwitch } from '../src/overlay/chat/twitch.js';
import { parseTikTokFrame, expiryMs, connectTikTok } from '../src/overlay/chat/tiktok.js';
import { connectChat } from '../src/overlay/chat/index.js';
import { defaults } from '../src/shared/config.js';

const cfgWith = (ai = {}, extra = {}) => { const c = defaults(); c.ai = { ...c.ai, ...ai }; return { ...c, ...extra }; };
const clock = (t = 1_000_000) => { const c = { t, now: () => c.t, add: (ms) => { c.t += ms; } }; return c; };
const msg = (id, text, ts, name = `viewer${id}`) => ({ user: { id: String(id), name }, text, ts });

// ---------------------------------------------------------------- safety
test('chatOk lets normal messages through and stops links, rude words, commands and emoji-only', () => {
  assert.equal(chatOk('hello there'), true);
  assert.equal(chatOk('¿qué tal?'), true);
  assert.equal(chatOk('check out www.spam.com'), false);
  assert.equal(chatOk('go to https://x.io'), false);
  assert.equal(chatOk('you are a b1tch'), false);
  assert.equal(chatOk('#profile'), false);
  assert.equal(chatOk('😂😂😂'), false);
  assert.equal(chatOk('1234'), false);
  assert.equal(chatOk('h'), false);
  assert.equal(chatOk(null), false);
});

test('cleanReply keeps one short safe sentence', () => {
  assert.equal(cleanReply('Pip: Hello **friend**! How are you?'), 'Hello friend!');
  assert.equal(cleanReply('Ember: Hi there. More text', 'Ember'), 'Hi there.');
  assert.equal(cleanReply('"Welcome in, Sam!"'), 'Welcome in, Sam!');
  assert.equal(cleanReply('<b>hey</b> there!'), 'hey there!');
  assert.equal(cleanReply('Visit example.com for more!'), null);
  assert.equal(cleanReply('Follow me on instagram!'), null);
  assert.equal(cleanReply('Send me some roses please!'), null);
  assert.equal(cleanReply('ok'), null);
  assert.equal(cleanReply('Welcome to the twitch stream!'), null);
  assert.equal(cleanReply('Welcome to the twitch stream!', 'Pip', { platform: 'twitch' }), 'Welcome to the twitch stream!');
  const long = cleanReply('word '.repeat(60));
  assert.ok(long.length <= 120 && long.endsWith('…'));
});

// ---------------------------------------------------------------- responder
test('5s cadence: one reply per 5 seconds at most', () => {
  const c = clock();
  const r = createResponder(cfgWith({ cadence: '5s' }), { now: c.now });
  r.hear(msg(1, 'hello', c.t));
  r.hear(msg(2, 'hi buddy', c.t));
  assert.ok(r.next());
  assert.equal(r.next(), null);
  c.add(4_999);
  assert.equal(r.next(), null);
  c.add(1);
  assert.ok(r.next());
  assert.equal(r.next(), null);
});

test('10s cadence waits 10 seconds', () => {
  const c = clock();
  const r = createResponder(cfgWith({ cadence: '10s' }), { now: c.now });
  r.hear(msg(1, 'hello', c.t));
  r.hear(msg(2, 'hey', c.t));
  assert.ok(r.next());
  c.add(9_000);
  assert.equal(r.next(), null);
  c.add(1_000);
  assert.ok(r.next());
});

test('drops messages older than 30 seconds', () => {
  const c = clock();
  const r = createResponder(cfgWith(), { now: c.now });
  r.hear(msg(1, 'too old', c.t - 31_000)); // already old when heard
  assert.equal(r.next(), null);
  r.hear(msg(2, 'fresh one', c.t));
  c.add(30_001);
  assert.equal(r.next(), null);
});

test('skips unsafe messages and #commands', () => {
  const c = clock();
  const r = createResponder(cfgWith(), { now: c.now });
  r.hear(msg(1, 'go to www.bad.com', c.t));
  r.hear(msg(2, '#profile', c.t));
  r.hear(msg(3, '🔥🔥', c.t));
  assert.equal(r.next(), null);
});

test('ignores malformed comments', () => {
  const c = clock();
  const r = createResponder(cfgWith(), { now: c.now });
  for (const bad of [null, 'text', {}, { user: {}, text: 'hi' }, { user: { id: '1' }, text: 'hi there' }, { user: { id: 1, name: 'a' }, text: 5 }]) r.hear(bad);
  assert.equal(r.next(), null);
});

test('prefers viewers not answered yet', () => {
  const c = clock();
  const r = createResponder(cfgWith(), { now: c.now });
  r.hear(msg('a', 'first message', c.t));
  assert.equal(r.next().user.id, 'a');
  c.add(5_000);
  r.hear(msg('a', 'me again', c.t));
  r.hear(msg('b', 'hi I am new', c.t + 1));
  assert.equal(r.next().user.id, 'b');
});

test('same viewer waits 15 s while someone else answered recently also waits, but goes alone if nobody else waits', () => {
  const c = clock();
  const r = createResponder(cfgWith(), { now: c.now });
  // only one viewer: answered every 5 s (nobody else waiting)
  r.hear(msg('a', 'hello', c.t));
  assert.equal(r.next().user.id, 'a');
  c.add(5_000);
  r.hear(msg('a', 'hello again', c.t));
  assert.equal(r.next().user.id, 'a');

  // two viewers both answered moments ago: wait until one's 15 s is over
  c.add(5_000);
  r.hear(msg('b', 'hey', c.t));
  assert.equal(r.next().user.id, 'b'); // b is new
  c.add(5_000); // a answered 10 s ago, b 5 s ago
  r.hear(msg('a', 'more from a', c.t));
  r.hear(msg('b', 'more from b', c.t));
  assert.equal(r.next(), null);
  c.add(5_000); // a answered 15 s ago now
  assert.equal(r.next().user.id, 'a');
});

test('answered longest ago goes first among returning viewers', () => {
  const c = clock();
  const r = createResponder(cfgWith(), { now: c.now });
  r.hear(msg('a', 'one', c.t)); assert.equal(r.next().user.id, 'a');
  c.add(5_000);
  r.hear(msg('b', 'two', c.t)); assert.equal(r.next().user.id, 'b');
  c.add(20_000);
  r.hear(msg('b', 'b again', c.t));
  r.hear(msg('a', 'a again', c.t + 1));
  assert.equal(r.next().user.id, 'a');
});

test('keeps only the latest message per viewer', () => {
  const c = clock();
  const r = createResponder(cfgWith(), { now: c.now });
  r.hear(msg('a', 'first', c.t));
  r.hear(msg('a', 'second', c.t + 10));
  c.add(10);
  assert.equal(r.next().text, 'second');
});

test('called mode: only the trigger or @mention, and it is stripped', () => {
  const c = clock();
  const r = createResponder(cfgWith({ cadence: 'called', trigger: '#pip' }, { name: 'Pip' }), { now: c.now });
  r.hear(msg(1, 'just chatting', c.t));
  r.hear(msg(2, '#pipe not me', c.t));
  assert.equal(r.next(), null);
  r.hear(msg(3, '#PIP what is your name?', c.t));
  const a = r.next();
  assert.equal(a.text, 'what is your name?');
  assert.equal(a.user.id, '3');
  c.add(3_000);
  r.hear(msg(4, 'hey @pip how are you', c.t));
  assert.equal(r.next().text, 'hey how are you');
  c.add(3_000);
  r.hear(msg(5, '#pip', c.t));
  assert.equal(r.next().text, 'hi!');
});

test('called mode respects answerMentions = false', () => {
  const c = clock();
  const r = createResponder(cfgWith({ cadence: 'called', answerMentions: false }), { now: c.now });
  r.hear(msg(1, '@Pip hello', c.t));
  assert.equal(r.next(), null);
  r.hear(msg(2, '#pip hello', c.t));
  assert.equal(r.next().text, 'hello');
});

test('names with spaces and custom triggers work', () => {
  const cfg = cfgWith({ cadence: 'called', trigger: '#buddy' }, { name: 'Mo Chi' });
  assert.equal(calledText('@MoChi hi there', cfg), 'hi there');
  assert.equal(calledText('@Mo Chi hi there', cfg), 'hi there');
  assert.equal(calledText('#buddy, sing!', cfg), 'sing!');
  assert.equal(calledText('#buddyx hi', cfg), null);
  assert.equal(calledText('hi #buddy', cfg), null); // the trigger must come first
});

test('in timed modes a call jumps the queue and its trigger is stripped', () => {
  const c = clock();
  const r = createResponder(cfgWith({ cadence: '5s' }), { now: c.now });
  r.hear(msg(1, 'normal message', c.t));
  r.hear(msg(2, '#pip are you there?', c.t + 1));
  const a = r.next();
  assert.equal(a.user.id, '2');
  assert.equal(a.text, 'are you there?');
});

test('setConfig switches cadence live', () => {
  const c = clock();
  const r = createResponder(cfgWith({ cadence: '5s' }), { now: c.now });
  r.hear(msg(1, 'plain message', c.t));
  r.setConfig(cfgWith({ cadence: 'called' }));
  assert.equal(r.next(), null); // the plain message no longer counts
});

test('a mention cannot sneak a #command or link past the safety check', () => {
  const c = clock();
  const r = createResponder(cfgWith({ cadence: 'called' }), { now: c.now });
  r.hear(msg(1, '#pip go to www.bad.com', c.t));
  assert.equal(r.next(), null);
});

test('waiting list is capped', () => {
  const c = clock();
  const r = createResponder(cfgWith(), { now: c.now });
  for (let i = 0; i < 500; i++) r.hear(msg(i, 'hello there', c.t));
  assert.ok(r.size <= 200);
});

// ---------------------------------------------------------------- twitch
test('parses a Twitch PRIVMSG with tags', () => {
  const line = '@badge-info=;badges=;color=#FF0000;display-name=Cool\\sGuy;emotes=;id=abc;mod=0;tmi-sent-ts=1700000000000;user-id=12345 :coolguy!coolguy@coolguy.tmi.twitch.tv PRIVMSG #mychannel :hello there: friend';
  assert.deepEqual(parseTwitchChat(line), { user: { id: 'tw:12345', name: 'Cool Guy' }, text: 'hello there: friend' });
  const m = parseIrcLine(line);
  assert.equal(m.command, 'PRIVMSG');
  assert.deepEqual(m.params, ['#mychannel']);
});

test('Twitch: no tags falls back to the login name; /me actions; other lines are not chat', () => {
  assert.deepEqual(parseTwitchChat(':someone!someone@someone.tmi.twitch.tv PRIVMSG #c :hi'), { user: { id: 'tw:someone', name: 'someone' }, text: 'hi' });
  assert.equal(parseTwitchChat('@display-name=A;user-id=1 :a!a@a PRIVMSG #c :\u0001ACTION waves\u0001').text, 'waves');
  assert.equal(parseTwitchChat('PING :tmi.twitch.tv'), null);
  assert.equal(parseTwitchChat(':tmi.twitch.tv 001 justinfan123 :Welcome, GLHF!'), null);
  assert.equal(parseTwitchChat(''), null);
  assert.equal(parseTwitchChat('@bad'), null);
  assert.equal(parseIrcLine(':tmi.twitch.tv 366 justinfan1 #c :End of /NAMES list').command, '366');
});

class FakeWS {
  static all = [];
  constructor(url) { this.url = url; this.sent = []; FakeWS.all.push(this); }
  send(s) { this.sent.push(s); }
  close() { this.onclose?.({ code: 1000 }); }
}

test('Twitch connection logs in anonymously, answers PING, reports live and passes chat on', () => {
  FakeWS.all = [];
  const got = [], status = [];
  const conn = connectTwitch('#MyChannel', { WebSocketImpl: FakeWS, onComment: (c) => got.push(c), onStatus: (s) => status.push(s) });
  const ws = FakeWS.all[0];
  assert.equal(ws.url, 'wss://irc-ws.chat.twitch.tv:443');
  ws.onopen();
  assert.ok(ws.sent.includes('PASS SCHMOOPIIE'));
  assert.ok(ws.sent.some((s) => /^NICK justinfan\d+$/.test(s)));
  assert.ok(ws.sent.includes('JOIN #mychannel'));
  ws.onmessage({ data: 'PING :tmi.twitch.tv\r\n:justinfan1.tmi.twitch.tv 366 justinfan1 #mychannel :End of /NAMES list\r\n@display-name=Bo;user-id=9 :bo!bo@bo PRIVMSG #mychannel :yo\r\n' });
  assert.ok(ws.sent.includes('PONG :tmi.twitch.tv'));
  assert.deepEqual(status, ['connecting', 'live']);
  assert.equal(got[0].text, 'yo');
  assert.equal(got[0].user.name, 'Bo');
  conn.close();
});

test('Twitch rejects a bad channel name without connecting', () => {
  FakeWS.all = [];
  const status = [];
  connectTwitch('no spaces allowed!', { WebSocketImpl: FakeWS, onStatus: (s) => status.push(s) });
  assert.equal(FakeWS.all.length, 0);
  assert.match(status[0], /^error: /);
});

// ---------------------------------------------------------------- tiktok
test('TikTok parser: tiktok-live-connector shape', () => {
  const out = parseTikTokFrame(JSON.stringify({ comment: 'hello!', user: { userId: '77', uniqueId: 'sunny', nickname: 'Sunny ☀' } }));
  assert.deepEqual(out, [{ user: { id: 'tt:77', name: 'Sunny ☀' }, text: 'hello!' }]);
});

test('TikTok parser: {messages:[{type, data}]} envelope with mixed events', () => {
  const frame = {
    messages: [
      { type: 'WebcastLikeMessage', data: { likeCount: 5, user: { uniqueId: 'x' } } },
      { type: 'WebcastChatMessage', data: { comment: 'first!', user: { uniqueId: 'abc', nickname: 'Abc' } } },
      { type: 'WebcastGiftMessage', data: { giftId: 5, user: { uniqueId: 'g' }, comment: 'not chat' } },
      { type: 'WebcastChatMessage', data: { content: 'second', user: { uniqueId: 'def' } } },
    ],
  };
  assert.deepEqual(parseTikTokFrame(JSON.stringify(frame)), [
    { user: { id: 'tt:abc', name: 'Abc' }, text: 'first!' },
    { user: { id: 'tt:def', name: 'def' }, text: 'second' },
  ]);
});

test('TikTok parser: flat event shapes and nested arrays', () => {
  assert.deepEqual(parseTikTokFrame('{"event":"chat","comment":"yo","uniqueId":"u1","nickname":"U One"}'), [{ user: { id: 'tt:u1', name: 'U One' }, text: 'yo' }]);
  assert.deepEqual(parseTikTokFrame('[[{"name":"chat","payload":{"text":"deep","user":{"nickname":"N","id":5}}}]]'), [{ user: { id: 'tt:5', name: 'N' }, text: 'deep' }]);
  assert.deepEqual(parseTikTokFrame({ data: { events: [{ type: 'chat', data: { comment: 'obj', user: { uniqueId: 'z' } } }] } }), [{ user: { id: 'tt:z', name: 'z' }, text: 'obj' }]);
});

test('TikTok parser: junk is ignored safely', () => {
  assert.deepEqual(parseTikTokFrame('not json'), []);
  assert.deepEqual(parseTikTokFrame('"just a string"'), []);
  assert.deepEqual(parseTikTokFrame('{"type":"chat","comment":"no user"}'), []);
  assert.deepEqual(parseTikTokFrame('{"type":"WebcastMemberMessage","user":{"uniqueId":"a"},"comment":"joined"}'), []);
  assert.deepEqual(parseTikTokFrame(null), []);
  let deep = { comment: 'too deep', user: { uniqueId: 'd' } };
  for (let i = 0; i < 20; i++) deep = { x: deep };
  assert.deepEqual(parseTikTokFrame(JSON.stringify(deep)), []);
});

test('expiryMs understands seconds, milliseconds and dates', () => {
  assert.equal(expiryMs(1_700_000_000), 1_700_000_000_000);
  assert.equal(expiryMs(1_700_000_000_000), 1_700_000_000_000);
  assert.equal(expiryMs('2030-01-01T00:00:00Z'), Date.parse('2030-01-01T00:00:00Z'));
  assert.ok(expiryMs(undefined) > Date.now());
});

const tick = () => new Promise((r) => setTimeout(r, 0));
const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('TikTok connection: gets a pass, connects with uniqueId + jwtKey, reads chat, ignores binary', async () => {
  FakeWS.all = [];
  const calls = [], got = [], status = [];
  const fetchImpl = async (url, opts) => { calls.push([url, JSON.parse(opts.body)]); return jsonRes(200, { jwt: 'j.w t', uniqueId: 'my.name', wsUrl: 'wss://ws.eulerstream.com', expiresAt: Date.now() + 3_600_000 }); };
  const conn = connectTikTok({ token: 'TOKEN123', fetchImpl, WebSocketImpl: FakeWS, onComment: (c) => got.push(c), onStatus: (s) => status.push(s) });
  await tick(); await tick();
  assert.deepEqual(calls, [['/api/tiktok-token', { t: 'TOKEN123' }]]);
  const ws = FakeWS.all[0];
  assert.equal(ws.url, 'wss://ws.eulerstream.com?uniqueId=my.name&jwtKey=j.w%20t');
  ws.onopen();
  ws.onmessage({ data: new ArrayBuffer(8) });
  ws.onmessage({ data: JSON.stringify({ messages: [{ type: 'WebcastChatMessage', data: { comment: 'hi', user: { uniqueId: 'v' } } }] }) });
  assert.equal(got.length, 1);
  assert.equal(got[0].text, 'hi');
  assert.deepEqual(status, ['connecting', 'connected, waiting for TikTok to send your LIVE…', 'live']);
  conn.close();
});

test('TikTok connection: not live yet (4404) keeps checking every 15 s with the same pass', async () => {
  FakeWS.all = [];
  const calls = [], status = [];
  const fetchImpl = async (url, opts) => { calls.push(url); return jsonRes(200, { jwt: 'j', uniqueId: 'me', wsUrl: 'wss://ws.eulerstream.com', expiresAt: Date.now() + 3_600_000 }); };
  const conn = connectTikTok({ token: 'T', fetchImpl, WebSocketImpl: FakeWS, onStatus: (s) => status.push(s) });
  await tick(); await tick();
  const ws = FakeWS.all[0];
  ws.onopen();
  ws.onclose({ code: 4404, reason: 'not live' });
  assert.match(status.at(-1), /^waiting for @me to go LIVE \(checking every 15 seconds\)/);
  assert.equal(calls.length, 1); // the pass is kept for the next try
  conn.close(); // also cancels the next check
});

test('TikTok connection stops on a refused pass and refuses non-wss addresses', async () => {
  FakeWS.all = [];
  const status = [];
  connectTikTok({ token: 'T', WebSocketImpl: FakeWS, fetchImpl: async () => jsonRes(402, { error: 'Your plan is not active.' }), onStatus: (s) => status.push(s) });
  await tick(); await tick();
  assert.equal(FakeWS.all.length, 0);
  assert.deepEqual(status, ['connecting', 'error: Your plan is not active.']);

  const status2 = [];
  const c2 = connectTikTok({ token: 'T', WebSocketImpl: FakeWS, fetchImpl: async () => jsonRes(200, { jwt: 'a', uniqueId: 'b', wsUrl: 'ws://evil.example', expiresAt: Date.now() + 1e6 }), onStatus: (s) => status2.push(s) });
  await tick(); await tick();
  assert.equal(FakeWS.all.length, 0);
  assert.match(status2[1], /^error: /);
  c2.close();
});

// ---------------------------------------------------------------- connectChat
test("connectChat with platform 'none' connects to nothing", () => {
  FakeWS.all = [];
  const prev = globalThis.WebSocket;
  globalThis.WebSocket = FakeWS;
  try {
    const c = connectChat(defaults(), { token: 'x', onComment() {}, onStatus() {} });
    assert.equal(FakeWS.all.length, 0);
    c.close();
  } finally {
    globalThis.WebSocket = prev;
  }
});

test('connectChat cleans comments from the source', () => {
  FakeWS.all = [];
  const prev = globalThis.WebSocket;
  globalThis.WebSocket = FakeWS;
  const got = [];
  try {
    const cfg = defaults();
    cfg.chat = { platform: 'twitch', username: 'chan_1' };
    const c = connectChat(cfg, { onComment: (x) => got.push(x) });
    const ws = FakeWS.all[0];
    ws.onopen();
    ws.onmessage({ data: '@display-name=Ev\u202eil;user-id=3 :e!e@e PRIVMSG #chan_1 :   lots   of   space  \r\n' });
    c.close();
  } finally {
    globalThis.WebSocket = prev;
  }
  assert.equal(got[0].text, 'lots of space');
  assert.equal(got[0].user.name, 'Ev il');
  assert.equal(typeof got[0].ts, 'number');
});

test('TikTok parser: a viewer whose name sounds like an event is still read', () => {
  assert.deepEqual(parseTikTokFrame('{"name":"Gifty Liker","comment":"hey","user":{"uniqueId":"gl"}}'), [{ user: { id: 'tt:gl', name: 'gl' }, text: 'hey' }]);
});

// ---------------------------------------------------------------- celebrations
import { parseTikTokEvents } from '../src/overlay/chat/tiktok.js';
import { parseTwitchEvent } from '../src/overlay/chat/twitch.js';
import { celebrationLine, createParty } from '../src/overlay/chat/celebrate.js';

test('TikTok follows, shares and finished gifts are found; streak taps and chat are not', () => {
  const frame = JSON.stringify({ messages: [
    { type: 'WebcastSocialMessage', data: { displayType: 'pm_main_follow_message_viewer_2', user: { uniqueId: 'luna', nickname: 'Luna' } } },
    { type: 'WebcastSocialMessage', data: { displayType: 'pm_mt_guidance_share', user: { uniqueId: 'kai', nickname: 'Kai' } } },
    { type: 'WebcastGiftMessage', data: { giftType: 1, repeatEnd: 0, giftDetails: { giftName: 'Rose' }, user: { uniqueId: 'mo', nickname: 'Mo' } } },
    { type: 'WebcastGiftMessage', data: { giftType: 1, repeatEnd: 1, giftDetails: { giftName: 'Rose' }, user: { uniqueId: 'mo', nickname: 'Mo' } } },
    { type: 'WebcastChatMessage', data: { comment: 'hi', user: { uniqueId: 'zed', nickname: 'Zed' } } },
    { type: 'follow', user: { uniqueId: 'ann' } },
  ] });
  const got = parseTikTokEvents(frame).map((e) => [e.kind, e.user.name, e.gift || '']);
  assert.deepEqual(got, [['follow', 'Luna', ''], ['share', 'Kai', ''], ['gift', 'Mo', 'Rose'], ['follow', 'ann', '']]);
  assert.deepEqual(parseTikTokEvents('not json'), []);
  assert.deepEqual(parseTikTokEvents('{"type":"WebcastLikeMessage","data":{"user":{"uniqueId":"a"}}}'), []);
});

test('Twitch subs and raids come from USERNOTICE lines', () => {
  const sub = parseTwitchEvent('@display-name=Bee;login=bee;msg-id=resub;user-id=42 :tmi.twitch.tv USERNOTICE #chan :love it');
  assert.deepEqual(sub, { kind: 'sub', user: { id: 'tw:42', name: 'Bee' } });
  const raid = parseTwitchEvent('@display-name=bigraider;msg-id=raid;msg-param-displayName=BigRaider;msg-param-viewerCount=40;user-id=7 :tmi.twitch.tv USERNOTICE #chan');
  assert.equal(raid.kind, 'raid');
  assert.equal(raid.user.name, 'BigRaider');
  assert.equal(parseTwitchEvent('@msg-id=announcement;display-name=x;user-id=1 :tmi.twitch.tv USERNOTICE #chan :hi'), null);
  assert.equal(parseTwitchEvent(':a!a@a PRIVMSG #chan :hello'), null);
});

test('celebration lines name the person, and leave out rude names or gift names', () => {
  assert.match(celebrationLine({ kind: 'follow', user: { name: 'Luna' } }), /Luna/);
  assert.match(celebrationLine({ kind: 'gift', user: { name: 'Mo' }, gift: 'Rose' }), /Rose.*Mo|Mo.*Rose/);
  assert.match(celebrationLine({ kind: 'gift', user: { name: 'Mo' } }), /gift/);
  assert.doesNotMatch(celebrationLine({ kind: 'follow', user: { name: 'visit spam.com' } }), /spam/);
  assert.equal(celebrationLine({ kind: 'like', user: { name: 'x' } }), '');
});

test('the party line respects the switches, skips repeats and keeps at most 3 waiting', () => {
  let t = 0;
  const p = createParty({ celebrate: { follow: true, gift: true, share: false } }, { now: () => t });
  const ev = (kind, id) => ({ kind, user: { id, name: id } });
  assert.equal(p.hear(ev('share', 'a')), false); // switched off
  assert.equal(p.hear(ev('follow', 'a')), true);
  assert.equal(p.hear(ev('follow', 'a')), false); // same person, same thing
  t = 25_000;
  assert.equal(p.hear(ev('gift', 'a')), true);
  for (const id of ['b', 'c', 'd']) p.hear(ev('follow', id));
  assert.equal(p.size, 3);
  assert.equal(p.next().user.id, 'b');
});
