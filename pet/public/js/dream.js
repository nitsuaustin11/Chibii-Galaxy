// Dream mode: an AI redraws the scene live, in any style, while the pet keeps its brain and its procedural body.
// The scene is drawn a second time, every frame, into a hidden canvas at the size the model wants. That canvas is
// streamed to a realtime video model (on fal.ai: VAST's Eden Live or Decart's Lucy; or Lucy straight from Decart),
// and the restyled video comes back and is laid over the room. Clicks and drags still go to the real scene
// underneath, so everything keeps working.
// Cost guard rails: each session stops by itself at the server's time limit (default 2 minutes), when the tab is
// hidden or closed, and the server hands out a limited number of sessions per start.

let RATE = 0.02; // dollars a second; the server says which (Dec 2026: Eden Live $0.0035, Lucy on fal $0.02, Decart $0.01)
let W = 1280, H = 704, FPS = 24; // the picture each model wants, set by useModel()
// what each model takes (from fal's model pages, Dec 2026)
const SIZES = {
  'vast/eden-live-5b-video': [1280, 704, 24],
  'vast/eden-live-14b-video': [832, 480, 16],
  'vast/eden-live-5b-game': [1280, 704, 24],
  'vast/eden-live-14b-game': [832, 480, 16],
  'decart/lucy-2-6/realtime': [1280, 720, 30],
  'decart/lucy-2-5/realtime': [1280, 720, 30],
  decart: [1280, 704, 30], // Lucy Restyle 2 straight from Decart
};
const NAMES = {
  'vast/eden-live-5b-video': 'Eden Live 5B (cheapest, fastest)', 'vast/eden-live-14b-video': 'Eden Live 14B (sharper, slower)',
  'vast/eden-live-5b-game': 'Eden Game 5B (the AI runs the game)', 'vast/eden-live-14b-game': 'Eden Game 14B (the AI runs the game, sharper)',
};
// Eden's "game" versions take no video: the model runs one of its own games, steered with commands
const isGame = (app) => /^vast\/eden-live-.*-game$/.test(app);
const GAME_KEYS = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'backward', ArrowDown: 'backward', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', KeyF: 'fire', KeyQ: 'look_left', KeyE: 'look_right', Digit1: 'ability_1', Digit2: 'ability_2', Digit3: 'ability_3', Digit4: 'ability_4' };
const isEden = (app) => app.startsWith('vast/eden-live');
// Xmax models live in the same Model list as 'xmax:<model>'
const isXmax = (app) => app.startsWith('xmax:');
const XMAX_NAMES = { 'xmax:x2.2-flash': 'Xmax X2.2 Flash (cheapest, 720p)', 'xmax:x2.2': 'Xmax X2.2 (sharper)' };
// the page's own pictures, by public web address (short, so they fit any "picture" slot)
const RAW = 'https://raw.githubusercontent.com/nitsuaustin11/Chibii-Galaxy/claude/intelligent-heisenberg-pogd49/pet/public/';
const EDEN_MIN = 10; // Eden Live bills at least 10 seconds a session
const PRESETS = [
  ['2D chibi', 'cute hand-drawn 2D chibi illustration: soft dark brown outlines, flat pastel colors, rosy blush cheeks, simple cozy room, gentle paper texture'],
  ['Real kitten', 'photorealistic: a fluffy white kitten with pink ears in a cozy sunlit living room, wooden floor, a red ball, a cardboard box, natural light'],
  ['Puppy', 'photorealistic: a fluffy golden retriever puppy in a cozy living room, wooden floor, a red ball, a cardboard box, warm light'],
  ['Claymation', 'claymation stop-motion scene: a little clay cat-bunny in a handmade clay room, fingerprint texture, soft studio lighting'],
  ['Crochet', 'everything is crocheted yarn: an amigurumi cat-bunny in a knitted room, wool textures, soft light'],
  ['Storybook', 'storybook watercolor illustration: a fluffy cream kitten in a cozy room, soft paper texture, gentle colors'],
  ['3D film', '3D animated film still: a fluffy cream bunny-cat with big eyes in a cozy room, soft global illumination'],
  ['Anime', 'anime cel-shaded scene: a cute white cat-bunny in a bright cozy room, clean line art'],
];
const REASONS = {
  insufficient_credits: 'Out of Decart credits. Top up on platform.decart.ai.',
  moderation_violation: 'Decart stopped the session (its content filter).',
  policy_violation: 'Decart stopped the session (its content filter).',
  session_limit: 'Decart says another session is still running. Wait a moment and try again.',
};

// Every prompt starts with this, so the model restyles what it sees instead of inventing a new scene.
const XMAX_CHAR = 'Replace the character in the video with the character in the reference image. ';
const XMAX_STYLE = 'Change the video to the style of the reference image. ';
const KEEP_CHAR = 'Restyle this exact video of a single character on a plain flat green background. Keep the background solid flat green with nothing else in it, and keep the character\'s exact position, size, pose and movement; only change how the character looks. ';
const KEEP = 'Restyle this exact video. Keep the same camera, framing, layout and the character\'s exact pose and movement; only change the look. ';
// The starting picture is kept in this browser, one per page (each page passes its own key).

export function initDream({ render, makeCamera, focus, doing = () => '', startPose = () => {}, frameAnchor = false, anchorKey = 'pudding.dream.start', name = 'Pudding', presets = PRESETS, defaultAnchor = null, charLayer = null }) {
  const STYLES = presets;
  // Character only (charLayer given and its box ticked): the AI is sent just the character on flat green, and the
  // page lays what comes back over its own room. Each mode keeps its own starting picture.
  let genAt = 0, xmax = null, provider = null, falApp = 'vast/eden-live-5b-video', baseRate = 0.02, rates = {}, billed = 0, modelSaid = '', perf = null;
  // Eden Game: the game's own scene description (from "configured") keeps the game's layout; our style sets the look
  let gameScene = '';
  const gameWords = () => {
    const look = style();
    if ($('dream-game-words')?.value === 'replace' || !gameScene) return look.slice(0, 2000);
    return `${gameScene.trim().replace(/\.?$/, '.')} Visual style: ${look}`.slice(0, 2000);
  };
  const charOnly = () => !!(charLayer && $('dream-char')?.checked) && !isGame(falApp); // the game versions draw everything themselves
  const key = () => anchorKey + (charOnly() ? '.char' : '');
  const $ = (id) => document.getElementById(id);
  const video = $('dream-video'), stage = $('stage'), tag = $('dream-tag');
  let rt = null, feed = null, fctx = null, fcam = null, stream = null;
  let state = 'off', seconds = 0, total = 0, cap = 10, serverMax = 120, wallStart = 0, guard = 0, lastImage = null;
  let firstFrameAt = 0, detail = ''; // when the first restyled picture arrived; the connection's current step
  // While a session connects, the game holds perfectly still in its start pose, so every frame the model sees
  // matches the starting picture. It lets go the moment the first restyled picture is on screen.
  let hold = false;
  const CONNECT_WAIT = 45; // seconds to wait for the first picture before giving up
  let anchor = null; // { img: small data URL, close, guide, size: 'WxH' } or null
  // a page can ship its own starting picture (made for Eden Live 5B's 1280 x 704, room as-is: no dimming, no close-up)
  function loadAnchor() {
    anchor = load();
    const url = charOnly() ? charLayer.defaultAnchor : defaultAnchor;
    if (anchor || !url) return;
    const img = new Image(), forMode = charOnly();
    img.src = url;
    img.decode()
      .then(async () => { if (!anchor && charOnly() === forMode) { anchor = { img: await asSmallDataUrl(img), close: false, guide: false, size: '1280x704', own: true, builtIn: true }; showAnchor(); } })
      .catch(() => {});
  }
  loadAnchor();
  function syncCharUI() {
    for (const id of ['dream-guide', 'dream-close']) if ($(id)) $(id).disabled = charOnly();
  }
  syncCharUI();
  // the game versions' own options (which game, autopilot) only show for them
  function syncGameUI() {
    for (const id of ['dream-game-row', 'dream-game-row2']) if ($(id)) $(id).hidden = !isGame(falApp);
    syncCharUI();
  }
  syncGameUI();
  $('dream-char')?.addEventListener('change', () => {
    loadAnchor();
    showAnchor();
    syncCharUI();
    const now = $('dream-prompt').value.trim();
    if (STYLES.some((st) => st[1] === now || st[2] === now)) $('dream-prompt').value = styleFor(chosen);
  });
  let said = '', saidAt = 0; // the last words sent to the model mid-session

  // ---------------------------------------------------------------- the picture sent to the model
  let zoom = 1, pan = null;
  function drawFeed(t, c = fctx, guide = $('dream-guide').checked && !charOnly()) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (zoom > 1 && focus) {
      // a close-up that follows the cat, eased so the camera doesn't jitter with every step
      const p = focus(), q = fcam.p(p.x, p.y ?? 0.35, p.z); // aim at the middle of the character
      const want = { x: W / 2 - q.x, y: H * 0.55 - q.y };
      want.x = Math.min(0, Math.max(W - W * zoom, want.x));
      want.y = Math.min(0, Math.max(H - H * zoom, want.y));
      pan = pan ? { x: pan.x + (want.x - pan.x) * 0.08, y: pan.y + (want.y - pan.y) * 0.08 } : want;
      c.setTransform(1, 0, 0, 1, pan.x, pan.y);
    }
    render(c, fcam, t, { guide, charOnly: charOnly() });
  }

  // ---------------------------------------------------------------- presets and status
  let chosen = 0;
  function renderPresets() {
    $('dream-presets').innerHTML = '';
    STYLES.forEach(([name], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.setAttribute('aria-pressed', String(i === chosen));
      b.addEventListener('click', () => { chosen = i; $('dream-prompt').value = styleFor(i); renderPresets(); if (rt) apply(); });
      $('dream-presets').append(b);
    });
  }
  // the words for a style: the character-only version when that mode is on and the style has one
  function styleFor(i) { return charOnly() && STYLES[i][2] ? STYLES[i][2] : STYLES[i][1]; }
  $('dream-prompt').value = styleFor(0);
  renderPresets();

  fetch('/api/dream')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((s) => {
      if (!s) { $('dream-status').textContent = 'needs the local server'; $('dream-start').disabled = true; return; }
      serverMax = s.minutes * 60;
      pickLength();
      provider = s.provider;
      if (s.app) falApp = s.app;
      if (s.rate) baseRate = s.rate;
      rates = s.rates || {};
      xmax = s.xmax ? { rate: s.xmaxRate, points: s.xmaxPoints } : null;
      if ((s.provider === 'fal' && s.apps?.length) || xmax) {
        const pick = $('dream-model');
        pick.innerHTML = '';
        if (s.provider === 'fal') for (const app of s.apps || []) pick.add(new Option(NAMES[app] || `Lucy ${app.split('/')[1].replace('lucy-', '').replace('-', '.')}`, app));
        if (xmax) for (const m of Object.keys(XMAX_NAMES)) pick.add(new Option(XMAX_NAMES[m], m));
        if (!s.provider) falApp = 'xmax:x2.2-flash';
        pick.value = falApp;
        pick.addEventListener('change', () => { if (!rt) { falApp = pick.value; useModel(); showAnchor(); syncGameUI(); } });
        $('dream-model-row').hidden = false;
      }
      useModel();
      if (!s.key && xmax) { s.key = true; s.ready = true; }
      if (!s.key) { $('dream-status').textContent = 'add a key'; $('dream-start').disabled = true; meter('Put FAL_KEY in pet/.env and restart (see the README).'); return; }
      if (!s.ready) { $('dream-status').textContent = 'SDK missing'; $('dream-start').disabled = true; return; }
      $('dream-status').textContent = `ready (${[provider === 'fal' ? 'fal.ai' : provider ? 'Decart' : '', xmax ? 'Xmax' : ''].filter(Boolean).join(' + ')}) · ${s.sessionsLeft} sessions left`;
      canPicture = !!s.pictures;
      showAnchor();
    });

  // ---------------------------------------------------------------- start and stop
  // asks our own server for a one-session ticket; the real key never reaches the page
  async function ticket(app) {
    const r = await fetch('/api/dream-token' + (app ? `?app=${encodeURIComponent(app)}` : ''), { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The server would not start a session.');
    serverMax = (j.minutes || 2) * 60;
    pickLength();
    return j.apiKey;
  }

  // size, frame rate and price follow the chosen model; the room on screen frames exactly like the picture sent
  function useModel() {
    const eden = provider === 'fal' && isEden(falApp) && !isXmax(falApp);
    [W, H, FPS] = isXmax(falApp) ? [1280, 704, 30] : SIZES[provider === 'fal' ? falApp : 'decart'] || [1280, 704, 30];
    RATE = isXmax(falApp) ? (xmax?.rate || 0.0017) * (xmax?.points?.[falApp.slice(5)] || 1) : provider === 'fal' && rates[falApp] ? rates[falApp] : baseRate;
    stage.style.aspectRatio = `${W} / ${H}`;
    dispatchEvent(new Event('resize'));
    for (const o of $('dream-length').options) {
      const secs = Number(o.value);
      const billedSecs = eden ? Math.max(secs, EDEN_MIN) : secs;
      o.textContent = `${secs < 60 ? `${secs} seconds` : `${secs / 60} minute${secs > 60 ? 's' : ''}`} (about $${(billedSecs * RATE).toFixed(2)})`;
    }
    const desc = document.querySelector('#dream p.muted');
    if (desc) desc.textContent = `An AI redraws the scene live, in any style, while the character keeps moving. Costs about ${(RATE * 100).toFixed(RATE < 0.01 ? 2 : 0)}¢ a second while on.`;
  }

  // how long a session may run: the "Stop after" choice, never more than the server allows
  function pickLength() {
    const chosen = Number($('dream-length').value) || 10;
    cap = Math.min(chosen, serverMax);
    for (const o of $('dream-length').options) o.disabled = Number(o.value) > serverMax;
  }
  $('dream-length').addEventListener('change', () => { pickLength(); paint(); });

  async function start() {
    if (rt) return stop('Stopped.');
    pickLength();
    $('dream-start').disabled = true;
    meter('Connecting… (the first frames take a few seconds)');
    try {
      const sdk = isXmax(falApp) ? null : await import('/vendor/decart.js');
      const useAnchor = anchor && ((provider === 'fal' && isEden(falApp)) || isXmax(falApp)) && (anchor.size === `${W}x${H}` || isGame(falApp));
      if (useAnchor) {
        // frame the room the way the starting picture was made, and put Pudding where it was
        if ($('dream-close')) $('dream-close').checked = anchor.close;
        $('dream-guide').checked = anchor.guide;
      }
      hold = true;
      startPose();
      said = '';
      feed = document.createElement('canvas');
      feed.width = W;
      feed.height = H;
      fctx = feed.getContext('2d');
      zoom = !!$('dream-close')?.checked && !charOnly() ? 2.2 : 1;
      fcam = makeCamera(W * zoom, H * zoom);
      pan = null;
      drawFeed(performance.now() / 1000);
      stream = feed.captureStream(FPS);
      const file = $('dream-image').files[0] || null;
      lastImage = file;
      seconds = 0;
      firstFrameAt = 0;
      billed = 0;
      perf = null;
      modelSaid = '';
      detail = '';
      wallStart = performance.now();
      $('dream-model').disabled = true;
      let first = useAnchor ? anchor.img : null;
      if (!first && frameAnchor && provider === 'fal' && isEden(falApp) && !isXmax(falApp)) {
        // the game already draws the final character: its own first frame (without the dimming) is the starting picture
        const still = document.createElement('canvas');
        still.width = W;
        still.height = H;
        drawFeed(performance.now() / 1000, still.getContext('2d'), false);
        first = await asSmallDataUrl(still);
      }
      clearLog();
      if (first && $('dream-start-img')) { $('dream-start-img').src = first; $('dream-start-img').hidden = false; }
      rt = isXmax(falApp) ? await openXmax(first) : provider === 'fal' ? await (isEden(falApp) ? openEden : openFal)(sdk, first, file) : await openDecart(sdk, file);
      said = prompt(); // what the session started with; changes are sent from here on
      saidAt = performance.now();
      if (!(provider === 'fal' && isEden(falApp)) && !isXmax(falApp)) note('Start', prompt());
      // the meter, and a backstop so a session never outlives its limit by much
      guard = setInterval(() => {
        if (!rt) return;
        const now = performance.now();
        const wall = (now - wallStart) / 1000;
        if (!firstFrameAt) {
          // still connecting: the "Stop after" clock only starts once a restyled picture is on screen
          if (isXmax(falApp) && genAt && now - genAt > 15000) { stop('Xmax was generating, but no picture reached the page in 15 seconds, so it was stopped to save credits. Send Claude the log under "What the AI gets".', true); return; }
          if (wall > CONNECT_WAIT) stop(`No restyled picture came back after ${CONNECT_WAIT} seconds (last step: ${STEPS[detail] || detail || state}). fal may be busy; try again in a few minutes.`, true);
          else paint();
          return;
        }
        if (isXmax(falApp)) seconds = (now - wallStart) / 1000; // Xmax bills from the moment it connects
        else if (provider === 'fal') seconds = (now - firstFrameAt) / 1000; // fal sends no ticks: count from the first picture
        tell(now);
        paint();
        if (seconds >= cap || (now - firstFrameAt) / 1000 > cap + 20) stop(`Stopped at the ${fmt(cap)} limit.`);
      }, 500);
      showAnchor();
      $('dream-start').textContent = 'Stop now (Esc)';
      $('dream-start').classList.add('running');
      $('dream-apply').disabled = false;
      paint();
    } catch (err) {
      cleanup();
      hold = false;
      meter(err?.message || 'Could not start dream mode.', true);
    } finally {
      $('dream-start').disabled = false;
    }
  }

  // Decart directly: Lucy Restyle 2. Returns the small set of controls the rest of this file uses.
  async function openDecart({ createDecartClient, models }, file) {
    const client = createDecartClient({ telemetry: false, apiKeyProvider: () => ticket() });
    const live = await client.realtime.connect(stream, {
      model: models.realtime('lucy-restyle-2'),
      retries: 2,
      onRemoteStream: (s) => { video.srcObject = s; show(); },
      onConnectionChange: (s) => { state = s; paint(); },
      initialState: { prompt: { text: prompt(), enhance: true }, ...(file ? { image: file } : {}) },
    });
    live.on('generationTick', ({ seconds: s }) => { seconds = s; paint(); });
    live.on('sessionEnded', ({ reason }) => stop(REASONS[reason] || `Decart ended the session (${reason}).`, true));
    live.on('queuePosition', ({ position }) => meter(`Waiting in Decart's line: ${position} ahead of you (not billed while waiting).`));
    live.on('error', (e) => meter(e?.message || 'Something went wrong.', true));
    return {
      setPrompt: (text) => live.setPrompt(text, { enhance: true }),
      setImage: (f) => live.setImage(f, { prompt: prompt(), enhance: true }),
      disconnect: () => live.disconnect(),
    };
  }

  // fal.ai: Decart's Lucy 2.5, hosted by fal, over fal's WebRTC helper.
  async function openFal({ fal, lucyRealtime }, _start, file) {
    const small = document.createElement('canvas');
    small.width = 640; small.height = Math.round(640 * H / W);
    small.getContext('2d').drawImage(feed, 0, 0, small.width, small.height);
    const input = { prompt: prompt(), enable_prompt_expansion: true, image_url: small.toDataURL('image/jpeg', 0.7) };
    if (file) input.reference_image_url = await asDataUrl(file);
    state = 'connecting';
    // fal's Lucy helper reports a signaling error without its text; listen in on the messages to keep the reason
    let lucySaid = '';
    const base = lucyRealtime({ endpoints: [falApp] });
    const ext = {
      ...base,
      open(ctx, opts) {
        const spy = Object.create(ctx);
        spy.connect = (id, h) => ctx.connect(id, {
          ...h,
          onResult: (m) => {
            if (m && (String(m.type).toLowerCase() === 'error' || m.error)) {
              lucySaid = describe(m.error ?? m.message ?? m.detail ?? m);
              console.warn('Lucy said:', m);
            }
            h.onResult(m);
          },
          onError: (e) => { lucySaid ||= describe(e?.body ?? e?.message ?? e); h.onError?.(e); },
        });
        return base.open(spy, opts);
      },
    };
    const handle = fal.realtime.open(ext, {
      input,
      localStream: stream,
      tokenProvider: (scope) => ticket(scope),
      negotiationTimeoutMs: CONNECT_WAIT * 1000,
      onDiagnostic: (d) => { if (d?.phase === 'connection-state' && d.detail?.state) { detail = d.detail.state; paint(); } },
      onMedia: (s) => { video.srcObject = s; detail = 'video arriving'; show(); video.play?.().catch(() => {}); },
      onState: (s) => {
        state = { opening: 'connecting', live: 'generating', closed: 'disconnected' }[s] || s;
        // onError carries the reason and normally arrives with this; this is only the fallback
        if (s === 'failed') setTimeout(() => stop(lucySaid ? `Lucy said: ${lucySaid}` : 'The connection to fal failed. Try again in a moment.', true), 300);
        else if (s === 'closed' && rt) stop('fal ended the session.');
        else paint();
      },
      onError: (e) => stop(lucySaid ? `Lucy said: ${lucySaid}` : e?.message || 'fal reported an error.', true),
    });
    return {
      setPrompt: (text) => handle.send({ prompt: text, enable_prompt_expansion: true }),
      setImage: async (f) => handle.send({ prompt: prompt(), reference_image_url: f ? await asDataUrl(f) : null }),
      disconnect: () => handle.close(),
    };
  }

  const describe = (x) => {
    const text = (typeof x === 'string' ? x : JSON.stringify(x) || String(x)).slice(0, 300);
    if (/concurrent session/i.test(text)) return `${text} (fal has no free Lucy session right now, or an earlier one is still open. Try the other model in the Model box, or wait a few minutes. Nothing was charged.)`;
    return text;
  };

  // fal.ai: VAST's Eden Live 5B, over fal's WebRTC bridge. Requests to the bridge go through our own server
  // (/api/fal/proxy), which adds the key, so the page never holds it.
  // Without a starting picture, Eden makes its own from the first frame and the words, so it differs every session;
  // with one (made from your character art), every session starts from the same look.
  async function openEden({ createFalClient, wma }, start) {
    const client = createFalClient({ proxyUrl: '/api/fal/proxy' });
    const game = isGame(falApp);
    let configure;
    if (game) {
      gameScene = '';
      configure = {
        type: 'configure', game: $('dream-game')?.value || 'cat', hud: $('dream-hud')?.value || 'none',
        autopilot: !!$('dream-autopilot')?.checked, seed: seedFor(style()),
        dynamic_prompt: $('dream-narrate')?.checked ?? true, condition_capture: $('dream-capture')?.value || 'output',
      };
      // "replace": our words from the start. "add our look": the game's own scene first, our look sent once we know it
      if ($('dream-game-words')?.value === 'replace') configure.prompt = gameWords();
      // the opening picture: by web address when it's one of the page's own (a few characters), else shrunk under 60,000
      if (start) configure.image_url = anchor?.builtIn && defaultAnchor ? RAW + defaultAnchor : start.length < 60000 ? start : await asSmallDataUrl(await (await fetch(start)).blob());
    } else {
      configure = { type: 'configure', prompt: prompt(), enable_prompt_expansion: false, seed: seedFor(style()) };
      if (start) configure.image_url = start;
    }
    state = 'connecting';
    detail = 'negotiating';
    const handle = client.realtime.open(wma(falApp), {
      receive: ['video'],
      ...(game ? {} : { localStream: stream }), // the game versions take no video in
      negotiationTimeoutMs: CONNECT_WAIT * 1000,
      onMedia: (s) => { video.srcObject = s; detail = 'video arriving'; show(); video.play?.().catch(() => {}); },
      onData: (raw) => {
        let m;
        try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return; }
        if (m?.type === 'error') {
          modelSaid = describe(m.error);
          if (m.retryable) meter(`Eden Live hiccup: ${modelSaid} (retrying)`); else stop(`Eden Live said: ${modelSaid}`, true);
        } else if (m?.type === 'stats') {
          if (typeof m.billable_units === 'number') billed = m.billable_units;
          perf = { ...perf, lag: m.latency_ms, fps: m.generation_fps, keep: m.realtime_factor, input: m.input_latency_ms, gen: m.generate_ms, render: m.render_ms, words: m.prompt_ms, chunk: m.chunk_ms, piped: m.pipelined };
        } else if (m?.type === 'pong') {
          const ts = m.ts ?? m.client_ts;
          if (typeof ts === 'number') perf = { ...perf, rtt: performance.now() - ts };
        } else if (m?.type === 'prompt_applied' || m?.type === 'reset_applied') {
          busy = false;
          if (m.type === 'reset_applied' && m.game) learn(m.game);
          if (m.type === 'reset_applied') note('Game', 'round restarted');
          flush();
        }
        else if (m?.type === 'configured') {
          detail = 'configured';
          busy = false;
          if (m.game) learn(m.game);
          if (game && $('dream-game-words')?.value !== 'replace' && gameScene) { said = gameWords(); queue(said); note('Update', said); }
          flush();
          paint();
        } else if (m?.type === 'controls_state' && game) learnControls(m.controls);
        else if (m?.type === 'session_info') note('Session', JSON.stringify(m.info || {}).slice(0, 300));
        else if (m?.type === 'stream_exhausted') stop('Eden Live ended the stream.');
      },
      onDiagnostic: (d) => {
        const step = d?.phase === 'connection-state' ? d.detail?.state : d?.kind === 'progress' ? d.phase : null;
        if (step && !firstFrameAt) { detail = step; paint(); }
      },
      onState: (s) => {
        state = { opening: 'connecting', live: 'generating', closed: 'disconnected' }[s] || s;
        if (s === 'failed') setTimeout(() => stop(modelSaid ? `Eden Live said: ${modelSaid}` : 'The connection to fal failed. Try again in a moment.', true), 300);
        else if (s === 'closed' && rt) stop('fal ended the session.');
        else paint();
      },
      onError: (e) => stop(modelSaid ? `Eden Live said: ${modelSaid}` : e?.message || 'fal reported an error.', true),
    });
    // World updates (configure, reset, prompt) go one at a time: each waits for the model's "applied" reply
    let busy = true, waiting = null;
    const queue = (msg) => { waiting = msg; flush(); };
    const flush = () => {
      if (busy || !waiting) return;
      const msg = typeof waiting === 'string' ? { type: 'prompt', prompt: waiting.slice(0, 2000) } : waiting;
      waiting = null;
      busy = true;
      try { handle.send(msg); } catch { busy = false; }
    };
    // what the game says about itself: its scene description (kept, with our look added), its controls
    const holds = new Map(); // command -> held (true) or tapped (false)
    const learnControls = (list) => {
      holds.clear();
      const shown = [];
      for (const c of list || []) {
        if (!c.command) continue; // only controls with a command can be pressed
        holds.set(c.command, c.hold !== false);
        shown.push(`${c.label} (${c.key})`);
      }
      if (shown.length) note('Controls', shown.join(', '));
    };
    const learn = (g) => {
      gameScene = g.prompt || '';
      note('Game', `${g.title || g.id}: ${g.description || ''}${g.instructions?.length ? ` · ${[].concat(g.instructions).join(' ')}` : ''}`);
      if (g.prompt) note('Game scene', g.prompt);
      if (g.controls) learnControls(g.controls);
    };
    handle.send(configure); // queued until the control channel opens
    note('Start', configure.prompt, `${game ? `game "${configure.game}"${configure.autopilot ? ', autopilot' : ''}, ` : ''}seed ${configure.seed}${start ? ', with the starting picture' : ', no starting picture'}`);
    // the game versions: your keyboard is the controller (WASD or arrows to move, space to jump, Q/E to look round)
    let offKeys = () => {};
    if (game) {
      const held = new Set();
      const report = (pressed) => { try { handle.send({ type: 'commands', active: [...held].filter((c) => holds.get(c) !== false), activated: pressed ? [pressed] : [] }); } catch { /* closed */ } };
      const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
      const down = (e) => {
        const cmd = GAME_KEYS[e.code];
        if (!cmd || typing(e) || !firstFrameAt) return;
        e.preventDefault();
        if (!held.has(cmd)) { held.add(cmd); report(cmd); }
      };
      const up = (e) => { const cmd = GAME_KEYS[e.code]; if (cmd && held.delete(cmd)) report(null); };
      const blur = () => { if (held.size) { held.clear(); report(null); } };
      addEventListener('keydown', down);
      addEventListener('keyup', up);
      addEventListener('blur', blur);
      // how long a message takes to reach the model and come back (shown next to the other speed numbers)
      const ping = setInterval(() => { try { handle.send({ type: 'ping', ts: performance.now() }); } catch { /* closed */ } }, 3000);
      // switching game or restarting the round stays in the same session (no new 10-second minimum)
      const restart = () => {
        if (!firstFrameAt) return;
        gameScene = '';
        const msg = { type: 'reset', game: $('dream-game')?.value || null, seed: seedFor(style()), hud: $('dream-hud')?.value || 'none', autopilot: !!$('dream-autopilot')?.checked, dynamic_prompt: $('dream-narrate')?.checked ?? true, condition_capture: $('dream-capture')?.value || 'output' };
        if ($('dream-game-words')?.value === 'replace') msg.prompt = gameWords();
        queue(msg);
        note('Game', `restarting${msg.game ? ` with "${msg.game}"` : ''}`);
      };
      const switched = () => restart();
      $('dream-game')?.addEventListener('change', switched);
      $('dream-restart')?.addEventListener('click', restart);
      offKeys = () => {
        removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur);
        clearInterval(ping);
        $('dream-game')?.removeEventListener('change', switched);
        $('dream-restart')?.removeEventListener('click', restart);
      };
      meter('Eden Game: use WASD or the arrow keys to move, space to jump, Q/E to look around.');
    }
    return {
      setPrompt: (text) => { if (game) queue(text); else handle.send({ type: 'prompt', prompt: text }); },
      setImage: async () => {}, // Eden keeps its starting picture for the whole session
      disconnect: () => { offKeys(); try { handle.send({ type: 'stop' }); } catch { /* closing anyway */ } return handle.close(); },
    };
  }

  // Xmax: the page streams its own canvas (green Pip, or the whole room) and a reference picture: in character-only
  // mode the character alone on white ("replace the character in the video with the one in the picture"),
  // otherwise the starting picture as a style reference. The key is a temporary one from our own server, capped in
  // time and points, and switched off when the session ends.
  async function openXmax(first) {
    const model = falApp.slice(5);
    const r = await fetch(`/api/xmax-key?model=${encodeURIComponent(model)}&seconds=${cap}`, { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The server would not start an Xmax session.');
    const X = await import('/vendor/xmax/index.js');
    const client = new X.XmaxClient(new X.XmaxConfiguration({ apiKey: j.apiKey, environment: j.environment === 'china' ? X.XmaxEnvironment.china : X.XmaxEnvironment.global }));
    state = 'connecting';
    detail = 'uploading the reference picture';
    paint();
    // The reference picture goes by web address. Xmax's own upload is refused from a page on your Mac (their storage
    // only accepts uploads from approved sites), so the page's pictures are used from the public GitHub copy, and the
    // upload is only tried for a picture that has no web address (one you picked yourself).
    let ref;
    if (charOnly() && charLayer?.reference) ref = RAW + charLayer.reference;
    else if (anchor?.builtIn && defaultAnchor) ref = RAW + defaultAnchor;
    else if (first) {
      try { ref = (await client.createStorageService().uploadImage({ data: await fetch(first).then((x) => x.blob()), fileName: 'scene.jpg' })).url; }
      catch { ref = defaultAnchor ? RAW + defaultAnchor : undefined; note('Note', 'Xmax would not take your own picture from this page, so the built-in one is used.'); }
    }
    const realtime = client.createRealtimeManager(new X.RealtimeConfiguration({ model }));
    let local, hiddenView = null;
    genAt = 0;
    const words = () => (charOnly() ? XMAX_CHAR : ref ? XMAX_STYLE : '') + prompt();
    try {
      local = await realtime.createExternalVideoStream({ videoTrack: stream.getVideoTracks()[0], videoFormat: new X.RealtimeVideoFormat({ width: W, height: H, fps: FPS }) });
      detail = 'connecting';
      paint();
      // the AI's picture: take the raw video track when the kit offers one; otherwise let the kit play it in a hidden
      // view of its own and borrow that view's video
      const useTrack = (t, how) => {
        if (!t || video.srcObject?.getVideoTracks?.()[0] === t) return;
        video.srcObject = new MediaStream([t]);
        note('Xmax', `video track received (${how})`);
        show();
        video.play?.().catch(() => {});
      };
      realtime.setRemoteMediaTracksListener?.((t) => useTrack(t?.videoTrack, 'listener'));
      note('Xmax', `connecting (reference picture: ${ref ? ref.split('/').pop() : 'none'})`);
      const remote = await realtime.startGeneration({ localStream: local, context: new X.RealtimeContext({ prompt: words(), referencePath: ref }) });
      note('Xmax', 'generation started');
      genAt = performance.now();
      for (let i = 0; i < 30 && !video.srcObject; i++) {
        if (remote.videoTrack?.mediaStreamTrack) useTrack(remote.videoTrack.mediaStreamTrack, 'track');
        else await new Promise((r) => setTimeout(r, 100));
      }
      if (!video.srcObject && remote.videoTrack) {
        // last resort: the kit plays the result in its own view; put that view in the stage (nearly invisible, so
        // Chrome keeps it playing) and borrow its video
        const box = document.createElement('div');
        box.style.cssText = 'position:absolute;inset:0;opacity:0.01;pointer-events:none;';
        stage.append(box);
        note('Xmax', 'using the kit\'s own player');
        const view = new X.XmaxRealtimeVideoView();
        view.attach(box);
        view.track = remote.videoTrack;
        for (let i = 0; i < 50 && !video.srcObject; i++) {
          await new Promise((r) => setTimeout(r, 100));
          const v = box.querySelector('video');
          if (v?.srcObject) { video.srcObject = v.srcObject; note('Xmax', 'video borrowed from the kit\'s player'); show(); video.play?.().catch(() => {}); }
        }
        hiddenView = { box, view };
      }
      detail = 'video arriving';
      show();
      video.play?.().catch(() => {});
      state = 'generating';
      note('Start', words(), `Xmax ${model}${ref ? ', with a reference picture' : ''}, up to ${j.points} points`);
    } catch (err) {
      // never leave a half-open (billing) session behind
      realtime.close().catch(() => {});
      fetch('/api/xmax-end', { method: 'POST' }).catch(() => {});
      throw new Error(`Xmax: ${err?.message || err}`);
    }
    let closed = false;
    return {
      setPrompt: (text) => realtime.startGeneration({ localStream: local, context: new X.RealtimeContext({ prompt: (charOnly() ? XMAX_CHAR : ref ? XMAX_STYLE : '') + text, referencePath: ref }) }),
      setImage: async () => {},
      disconnect: () => {
        if (closed) return;
        closed = true;
        try { hiddenView?.view.detach(); hiddenView?.box.remove(); } catch { /* gone */ }
        fetch('/api/xmax-end', { method: 'POST' }).catch(() => {});
        return realtime.close().catch(() => {});
      },
    };
  }

  // a picture small enough for Eden Live's reference slot (a data URL under about 45 KB)
  async function asSmallDataUrl(f) {
    const bmp = f instanceof Blob ? await createImageBitmap(f) : f;
    for (const [side, q] of [[640, 0.8], [512, 0.7], [384, 0.6], [256, 0.6]]) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', q);
      if (url.length < 58000) return url;
    }
    throw new Error('That picture is too detailed to send. Try a smaller one.');
  }

  // a picture, as a JPEG data URL at least 512 px on its short side (Lucy's minimum for a reference)
  async function asDataUrl(f) {
    const bmp = await createImageBitmap(f);
    const short = Math.min(bmp.width, bmp.height), long = Math.max(bmp.width, bmp.height);
    const scale = Math.max(512 / short, Math.min(1, 1536 / long)); // grow small pictures, shrink huge ones
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.9);
  }

  let stopping = false;
  function stop(why = 'Stopped.', bad = false) {
    if (stopping || (!rt && !stream)) return; // closing the connection can call back in here: do it once
    stopping = true;
    let used = isXmax(falApp) && wallStart ? (performance.now() - wallStart) / 1000 : provider === 'fal' && firstFrameAt ? Math.max(seconds, (performance.now() - firstFrameAt) / 1000) : seconds;
    if (provider === 'fal' && isEden(falApp) && !isXmax(falApp) && (firstFrameAt || billed)) used = Math.max(used, billed, EDEN_MIN); // Eden bills 10 s minimum
    seconds = 0;
    total += used;
    try { cleanup(); } finally { stopping = false; }
    meter(`${why} This session: ${Math.round(used)} s, about $${(used * RATE).toFixed(2)}${speed().replace(' · ', ' (').replace(/$/, perf ? ')' : '')}. This visit: about $${(total * RATE).toFixed(2)}.`, bad);
  }

  function cleanup() {
    const live = rt;
    rt = null; // first, so anything the disconnect sets off sees the session as over
    hold = false;
    wallStart = 0;
    firstFrameAt = 0;
    $('dream-model').disabled = false;
    try { live?.disconnect(); } catch { /* already gone */ }
    clearInterval(guard);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    feed = fctx = fcam = null;
    video.srcObject = null;
    state = 'off';
    show();
    $('dream-start').textContent = 'Start dreaming';
    $('dream-start').classList.remove('running');
    showAnchor();
    $('dream-apply').disabled = true;
  }

  // ---------------------------------------------------------------- changing the style mid-session
  async function apply() {
    if (!rt) return;
    const file = $('dream-image').files[0] || null;
    try {
      if (file !== lastImage && !(provider === 'fal' && isEden(falApp))) { await rt.setImage(file); lastImage = file; }
      else { said = prompt(); await rt.setPrompt(said); note('Style', said); }
      paint();
    } catch (err) { meter(err?.message || 'Could not change the style.', true); }
  }
  // The same style text always gets the same seed, so a style looks the same from one session to the next.
  // mid-session: tell the model what Pudding is doing (being brushed, bath, napping…), at most every 1.5 s
  function tell(now) {
    if (!rt || !$('dream-context').checked) return;
    const text = prompt();
    if (text === said || now - saidAt < 700) return;
    if (!said) { said = text; return; } // the first words went with the start
    said = text;
    saidAt = now;
    note('Update', text);
    Promise.resolve(rt.setPrompt(text)).catch(() => {});
  }
  const seedFor = (text) => { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) % 2147483647; };
  const style = () => $('dream-prompt').value.trim() || styleFor(chosen);
  // what's happening goes first, so the model weighs it most; then the look
  const prompt = () => {
    const now = $('dream-context').checked ? doing() : '';
    const act = now ? `Right now the character is ${now}. ` : '';
    if (isGame(falApp)) return gameWords(); // the game draws its own world: its scene, in our look
    if (charOnly()) return KEEP_CHAR + act + style() + '. Only the character is drawn; everything around it stays plain flat green.';
    return KEEP + act + style();
  };

  // ---------------------------------------------------------------- the starting picture
  // Your character art plus the room as the game draws it (Pudding sitting in the middle), redrawn once by an image
  // model on fal (about 1¢). Kept in this browser; every Eden session then starts from it.
  let canPicture = false, making = false;
  function load() {
    try { const a = JSON.parse(localStorage.getItem(key())); return a?.img?.startsWith('data:image/') ? a : null; } catch { return null; }
  }
  function showAnchor() {
    $('dream-anchor').hidden = !anchor;
    $('dream-anchor-clear').hidden = !anchor;
    if (anchor) {
      $('dream-anchor-img').src = anchor.img;
      const fits = anchor.size === `${W}x${H}`;
      $('dream-anchor-note').textContent = fits
        ? `${anchor.builtIn ? 'Built-in picture (yours from Midjourney). ' : anchor.own ? 'Your own picture. ' : ''}Every session starts from this picture, with ${name} put back in its start spot.${anchor.close ? ' (Made with the close-up on.)' : ''}`
        : 'Made for the other Eden model: make a new one for this model.';
    }
    const file = $('dream-image').files[0];
    $('dream-anchor-make').disabled = !canPicture || !file || making || !!rt;
    $('dream-anchor-make').textContent = making ? 'Drawing… (about 10 s)' : 'Make starting picture (about 1–2¢)';
    $('dream-anchor-make').title = file ? '' : 'Pick a picture of your character first';
  }
  $('dream-image').addEventListener('change', showAnchor);
  $('dream-anchor-clear').addEventListener('click', () => { anchor = null; localStorage.removeItem(key()); showAnchor(); });
  $('dream-anchor-make').addEventListener('click', async () => {
    if (charOnly()) { meter('Character only: the starting picture is the character alone on plain green. Use "Use my own starting picture" for a new one.'); return; }
    const file = $('dream-image').files[0];
    if (!file || making || rt) return;
    making = true;
    showAnchor();
    meter('Putting Pudding in the middle and drawing the starting picture…');
    try {
      hold = true;
      startPose();
      await new Promise((r) => setTimeout(r, 150));
      // the room exactly as a session will send it
      const close = !!$('dream-close')?.checked, guide = $('dream-guide').checked;
      feed = document.createElement('canvas');
      feed.width = W;
      feed.height = H;
      fctx = feed.getContext('2d');
      zoom = close ? 2.2 : 1;
      fcam = makeCamera(W * zoom, H * zoom);
      pan = null;
      drawFeed(performance.now() / 1000);
      const scene = feed.toDataURL('image/jpeg', 0.88);
      feed = fctx = fcam = null;
      hold = false;
      const r = await fetch('/api/dream-picture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scene, character: await asDataUrl(file), style: style(), width: W, height: H }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.image) throw new Error(j.error || 'The starting picture did not come back.');
      const img = new Image();
      img.src = j.image;
      await img.decode();
      anchor = { img: await asSmallDataUrl(img), close, guide, size: `${W}x${H}` };
      try { localStorage.setItem(key(), JSON.stringify(anchor)); } catch { /* still used for this visit */ }
      meter(`Starting picture ready (about 1–2¢). ${j.left} more allowed this run. Press Start dreaming.`);
    } catch (err) {
      meter(err?.message || 'Could not make the starting picture.', true);
    } finally {
      making = false;
      if (!rt) hold = false;
      showAnchor();
    }
  });

  // ---------------------------------------------------------------- your own starting picture (free)
  // 1. "Save the start frame" downloads exactly what the model will be sent on the first frame (same size, same
  //    dimming and close-up settings), with the character in its start pose.
  // 2. Paint or edit that picture into exactly what the AI should make of it.
  // 3. "Use my own starting picture" makes it the starting picture for every session from then on.
  function stillFrame() {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const keep = { feed, fctx, fcam, zoom, pan };
    zoom = !!$('dream-close')?.checked && !charOnly() ? 2.2 : 1;
    fcam = makeCamera(W * zoom, H * zoom);
    pan = null;
    drawFeed(performance.now() / 1000, c.getContext('2d'));
    ({ feed, fctx, fcam, zoom, pan } = keep);
    return c;
  }
  if ($('dream-save-frame')) {
    $('dream-save-frame').addEventListener('click', async () => {
      if (rt) return;
      hold = true;
      startPose();
      await new Promise((r) => setTimeout(r, 150));
      const c = stillFrame();
      hold = false;
      const a = document.createElement('a');
      a.download = `${name.toLowerCase()}-start-frame-${W}x${H}.png`;
      a.href = c.toDataURL('image/png');
      a.click();
      meter(`Saved the start frame (${W} x ${H}). Make your picture from it, then pick it under "Use my own starting picture".`);
    });
  }
  if ($('dream-own')) {
    $('dream-own').addEventListener('change', async () => {
      const file = $('dream-own').files[0];
      if (!file) return;
      try {
        anchor = { img: await asSmallDataUrl(file), close: !!$('dream-close')?.checked, guide: $('dream-guide').checked, size: `${W}x${H}`, own: true };
        try { localStorage.setItem(key(), JSON.stringify(anchor)); } catch { /* still used for this visit */ }
        meter('Your picture is the starting picture now (free). Press Start dreaming.');
      } catch (err) {
        meter(err?.message || 'Could not use that picture.', true);
      } finally {
        $('dream-own').value = '';
        showAnchor();
      }
    });
  }

  // ---------------------------------------------------------------- what the model is given (shown if the page has room for it)
  function clearLog() { if ($('dream-said')) $('dream-said').innerHTML = ''; }
  function note(kind, text, extra = '') {
    console.log(`[dream] ${kind}${extra ? ` (${extra})` : ''}: ${text}`);
    const list = $('dream-said');
    if (!list) return;
    const li = document.createElement('li');
    const when = wallStart ? `${((performance.now() - wallStart) / 1000).toFixed(1)} s` : '';
    const head = document.createElement('b');
    head.textContent = `${kind}${when ? ` · ${when}` : ''}${extra ? ` · ${extra}` : ''}`;
    const body = document.createElement('span');
    body.textContent = text;
    li.append(head, body);
    list.prepend(li);
    while (list.children.length > 30) list.lastChild.remove();
  }
  let previewTick = 0;
  function preview() {
    const out = $('dream-sees');
    if (!out || !feed || ++previewTick % 4) return;
    const c = out.getContext('2d');
    c.drawImage(feed, 0, 0, out.width, out.height);
  }

  // ---------------------------------------------------------------- what you see
  function show() {
    const view = document.querySelector('input[name="dream-view"]:checked')?.value || 'dream';
    const live = !!video.srcObject && view !== 'plain';
    // character only: the page lays the character over its own room, so the video plays on but can't be seen.
    // (Never hide it outright: Chrome stops showing frames of a video that isn't on the page, and then nothing comes.)
    video.hidden = !live;
    video.classList.toggle('backstage', live && charOnly() && view === 'dream');
    $('dream-char')?.toggleAttribute('disabled', !!rt);
    tag.hidden = !live;
    stage.classList.toggle('split', live && view === 'split');
    window.dispatchEvent(new Event('resize'));
  }
  for (const r of document.querySelectorAll('input[name="dream-view"]')) r.addEventListener('change', show);
  // the moment the first restyled picture actually shows up
  const markFirst = () => { if (rt && video.srcObject && !firstFrameAt && video.videoWidth > 0) { firstFrameAt = performance.now(); hold = false; paint(); } };
  video.addEventListener('loadeddata', markFirst);
  video.addEventListener('playing', markFirst);
  video.addEventListener('resize', markFirst);

  // Eden's own numbers: how far behind the picture is, and whether it keeps up with real time
  const speed = () => {
    if (!perf) return '';
    const bits = [];
    if (typeof perf.lag === 'number') bits.push(`${(perf.lag / 1000).toFixed(1)} s behind`);
    if (typeof perf.fps === 'number') bits.push(`${Math.round(perf.fps)} fps`);
    if (typeof perf.keep === 'number' && perf.keep < 0.95) bits.push(`keeping up ${Math.round(perf.keep * 100)}%`);
    if (typeof perf.input === 'number') bits.push(`keys show up after ${(perf.input / 1000).toFixed(1)} s`);
    if (typeof perf.rtt === 'number') bits.push(`network ${Math.round(perf.rtt)} ms`);
    return bits.length ? ` · ${bits.join(', ')}` : '';
  };
  const STEPS = { negotiating: 'asking fal for a session', 'ice-gathering': 'preparing the video link', configured: 'style set, waiting for the first picture', new: 'setting up the video link', connecting: 'connecting the video link', connected: 'linked, waiting for the first picture', 'video arriving': 'first picture on its way' };
  function paint() {
    if (!rt) return;
    if (!firstFrameAt) {
      const wall = Math.round((performance.now() - wallStart) / 1000);
      meter(`Connecting… ${wall} s (${STEPS[detail] || detail || 'starting'}). ${name} holds still until the first picture shows; the ${fmt(cap)} timer starts then.`);
      return;
    }
    const words = { reconnecting: 'Reconnecting…', disconnected: 'Disconnected' }[state] || 'Dreaming';
    meter(`${words} · ${fmt(seconds)} of ${fmt(cap)} · about $${(seconds * RATE).toFixed(2)}${speed()}`);
  }
  function meter(text, bad = false) {
    $('dream-meter').textContent = text;
    $('dream-meter').classList.toggle('bad', bad);
  }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  $('dream-start').addEventListener('click', start);
  $('dream-apply').addEventListener('click', apply);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && rt) stop('Stopped.'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && rt) stop('Paused because the tab was hidden.'); });
  addEventListener('pagehide', () => { if (rt) stop(); });

  return {
    /** Called every frame: draw the scene into the stream too. */
    frame(t) { if (rt && fctx) { drawFeed(t); preview(); } },
    get active() { return !!rt; },
    /** True while the game should stand still (a session connecting, or a start frame being taken). */
    get holding() { return hold; },
    /** Character only, live: the page should lay this video's character over its room. */
    get layer() {
      const view = document.querySelector('input[name="dream-view"]:checked')?.value || 'dream';
      return charOnly() && rt && firstFrameAt && view === 'dream' && video.videoWidth > 0 ? video : null;
    },
    /** How far behind the model says its picture is, in ms (when it says). */
    get lag() { return typeof perf?.lag === 'number' ? perf.lag : null; },
  };
}
