// Dream mode: an AI redraws the scene live, in any style, while the pet keeps its brain and its procedural body.
// The scene is drawn a second time, every frame, into a hidden canvas at the exact size the model wants
// (Decart's lucy-restyle-2, 1280 x 704). That canvas is streamed to Decart, and the restyled video comes back and
// is laid over the room. Clicks and drags still go to the real scene underneath, so everything keeps working.
// Cost guard rails: each session stops by itself at the server's time limit (default 2 minutes), when the tab is
// hidden or closed, and the server hands out a limited number of sessions per start.

const RATE = 0.01; // dollars a second, from Decart's pricing page (Dec 2026). Check your dashboard for the real figure.
const PRESETS = [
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

export function initDream({ render, makeCamera }) {
  const $ = (id) => document.getElementById(id);
  const video = $('dream-video'), stage = $('stage'), tag = $('dream-tag');
  let rt = null, feed = null, fctx = null, fcam = null, stream = null;
  let state = 'off', seconds = 0, total = 0, cap = 120, wallStart = 0, guard = 0, lastImage = null;

  // ---------------------------------------------------------------- presets and status
  let chosen = 0;
  function renderPresets() {
    $('dream-presets').innerHTML = '';
    PRESETS.forEach(([name], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.setAttribute('aria-pressed', String(i === chosen));
      b.addEventListener('click', () => { chosen = i; $('dream-prompt').value = PRESETS[i][1]; renderPresets(); if (rt) apply(); });
      $('dream-presets').append(b);
    });
  }
  $('dream-prompt').value = PRESETS[0][1];
  renderPresets();

  fetch('/api/dream')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((s) => {
      if (!s) { $('dream-status').textContent = 'needs the local server'; $('dream-start').disabled = true; return; }
      cap = s.minutes * 60;
      if (!s.key) { $('dream-status').textContent = 'add a Decart key'; $('dream-start').disabled = true; meter('Put DECART_API_KEY in pet/.env and restart (see the README).'); return; }
      if (!s.ready) { $('dream-status').textContent = 'SDK missing'; $('dream-start').disabled = true; return; }
      $('dream-status').textContent = `ready · ${fmt(cap)} a session · ${s.sessionsLeft} left`;
    });

  // ---------------------------------------------------------------- start and stop
  async function start() {
    if (rt) return stop('Stopped.');
    $('dream-start').disabled = true;
    meter('Connecting… (the first frames take a few seconds)');
    try {
      const { createDecartClient, models } = await import('/vendor/decart.js');
      const model = models.realtime('lucy-restyle-2');
      const fps = typeof model.fps === 'number' ? model.fps : model.fps.ideal || model.fps.max || 20;
      feed = document.createElement('canvas');
      feed.width = model.width;
      feed.height = model.height;
      fctx = feed.getContext('2d');
      fcam = makeCamera(model.width, model.height);
      render(fctx, fcam, performance.now() / 1000);
      stream = feed.captureStream(fps);
      const client = createDecartClient({
        telemetry: false,
        apiKeyProvider: async () => {
          const r = await fetch('/api/dream-token', { method: 'POST' });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || 'The server would not start a session.');
          cap = (j.minutes || 2) * 60;
          return j.apiKey;
        },
      });
      const file = $('dream-image').files[0] || null;
      lastImage = file;
      seconds = 0;
      rt = await client.realtime.connect(stream, {
        model,
        retries: 2,
        onRemoteStream: (s) => { video.srcObject = s; show(); },
        onConnectionChange: (s) => { state = s; paint(); },
        initialState: { prompt: { text: prompt(), enhance: true }, ...(file ? { image: file } : {}) },
      });
      rt.on('generationTick', ({ seconds: s }) => { seconds = s; if (s >= cap) stop(`Stopped at the ${fmt(cap)} limit.`); else paint(); });
      rt.on('sessionEnded', ({ reason }) => stop(REASONS[reason] || `Decart ended the session (${reason}).`, true));
      rt.on('queuePosition', ({ position }) => meter(`Waiting in Decart's line: ${position} ahead of you (not billed while waiting).`));
      rt.on('error', (e) => meter(e?.message || 'Something went wrong.', true));
      wallStart = performance.now();
      // a backstop in case the ticks stop coming: never let a session outlive its limit by much
      guard = setInterval(() => { if (rt && (performance.now() - wallStart) / 1000 > cap + 20) stop(`Stopped at the ${fmt(cap)} limit.`); }, 1000);
      $('dream-start').textContent = 'Stop dreaming';
      $('dream-apply').disabled = false;
      paint();
    } catch (err) {
      cleanup();
      meter(err?.message || 'Could not start dream mode.', true);
    } finally {
      $('dream-start').disabled = false;
    }
  }

  function stop(why = 'Stopped.', bad = false) {
    if (!rt && !stream) return;
    total += seconds;
    cleanup();
    meter(`${why} This session: ${Math.round(seconds)} s, about $${(seconds * RATE).toFixed(2)}. This visit: about $${(total * RATE).toFixed(2)}.`, bad);
    seconds = 0;
  }

  function cleanup() {
    try { rt?.disconnect(); } catch { /* already gone */ }
    rt = null;
    clearInterval(guard);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    feed = fctx = fcam = null;
    video.srcObject = null;
    state = 'off';
    show();
    $('dream-start').textContent = 'Start dreaming';
    $('dream-apply').disabled = true;
  }

  // ---------------------------------------------------------------- changing the style mid-session
  async function apply() {
    if (!rt) return;
    const file = $('dream-image').files[0] || null;
    try {
      if (file !== lastImage) { await rt.setImage(file, { prompt: prompt(), enhance: true }); lastImage = file; }
      else await rt.setPrompt(prompt(), { enhance: true });
      paint();
    } catch (err) { meter(err?.message || 'Could not change the style.', true); }
  }
  const prompt = () => $('dream-prompt').value.trim() || PRESETS[0][1];

  // ---------------------------------------------------------------- what you see
  function show() {
    const view = document.querySelector('input[name="dream-view"]:checked')?.value || 'dream';
    const live = !!video.srcObject && view !== 'plain';
    video.hidden = !live;
    tag.hidden = !live;
    stage.classList.toggle('split', live && view === 'split');
    window.dispatchEvent(new Event('resize'));
  }
  for (const r of document.querySelectorAll('input[name="dream-view"]')) r.addEventListener('change', show);

  function paint() {
    if (!rt) return;
    const words = { connecting: 'Connecting…', connected: 'Connected, warming up…', generating: 'Dreaming', reconnecting: 'Reconnecting…', disconnected: 'Disconnected' }[state] || state;
    meter(`${words} · ${fmt(seconds)} of ${fmt(cap)} · about $${(seconds * RATE).toFixed(2)}`);
  }
  function meter(text, bad = false) {
    $('dream-meter').textContent = text;
    $('dream-meter').classList.toggle('bad', bad);
  }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  $('dream-start').addEventListener('click', start);
  $('dream-apply').addEventListener('click', apply);
  document.addEventListener('visibilitychange', () => { if (document.hidden && rt) stop('Paused because the tab was hidden.'); });
  addEventListener('pagehide', () => { if (rt) stop(); });

  return {
    /** Called every frame: draw the scene into the stream too. */
    frame(t) { if (rt && fctx) render(fctx, fcam, t); },
    get active() { return !!rt; },
  };
}
