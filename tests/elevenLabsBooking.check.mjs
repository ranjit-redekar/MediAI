import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createServer as httpServer } from 'node:http';
import { once } from 'node:events';

const vite = await createServer({
  server: { middlewareMode: true, ws: false, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const { demoHandler } = await vite.ssrLoadModule('/server/elevenLabsDemo.ts');
  const { bookingTools, startElevenLabs } = await vite.ssrLoadModule('/src/lib/elevenLabsBooking.ts');
  const env = { ELEVENLABS_AGENT_ID: 'agent_demo', ELEVENLABS_API_KEY: 'fake-only', ELEVENLABS_DEMO: '1' };
  let calls = 0;
  const upstream = async (url, { headers, redirect }) => {
    calls++;
    assert.equal(String(url), 'https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=agent_demo');
    assert.equal(headers['xi-api-key'], 'fake-only');
    assert.equal(redirect, 'error');
    return Response.json({ token: 'temporary', ignored: 'private' });
  };
  let handle;
  const server = httpServer((req, res) => handle(req, res));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const headers = { Origin: origin, 'X-MediAI-Demo': 'synthetic-only' };
  const post = (body = undefined, extra = {}) =>
    fetch(origin + '/api/demo/elevenlabs/token', { method: 'POST', body, headers: { ...headers, ...extra } });
  try {
    for (const overrides of [
      { ELEVENLABS_AGENT_ID: '' },
      { ELEVENLABS_API_KEY: '' },
      { ELEVENLABS_DEMO: '' },
      { VITE_SUPABASE_URL: 'https://example.org' },
      { VITE_SUPABASE_PUBLISHABLE_KEY: 'present' },
    ]) {
      handle = demoHandler({ ...env, ...overrides }, upstream);
      assert.equal((await post()).status, 503);
    }
    handle = demoHandler(env, upstream);
    assert.equal((await post(undefined, { Origin: 'https://other.example' })).status, 403);
    assert.equal((await post(undefined, { 'X-MediAI-Demo': '' })).status, 403);
    assert.equal((await post('unexpected body')).status, 400);
    assert.equal(calls, 0);
    for (let n = 0; n < 5; n++) {
      const response = await post();
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await response.json(), { token: 'temporary' });
    }
    assert.equal((await post()).status, 429);
    assert.equal(calls, 5);
    handle = demoHandler(env, async () => new Response('sensitive error', { status: 401 }));
    assert.equal(await (await post()).text(), '');
  } finally {
    server.close();
  }
  const options = ['09:00', '09:30', '10:00', '10:30', '11:00'].map((time, i) => ({
    doctorId: 'D003',
    doctorName: 'Dr. Robert Taylor',
    specialty: 'Cardiology',
    date: '2026-12-22',
    time,
    slotId: 'private' + i,
    timeZone: 'UTC',
    privateField: 'never-return',
  }));
  const schedule = {
    today: '2026-12-21',
    options: [{ ...options[0], doctorName: 'Edited' }, ...options],
    pending: [options[0]],
  };
  let shown, selected, action;
  const tool = bookingTools(
    schedule,
    (s) => (shown = s),
    (s) => (selected = s),
    (s) => (action = s),
  );
  for (const raw of ['{}', '{"action":"apply"}', '{"action":"cancel","booking":"A001"}'])
    assert.ok(tool('manage_visit', raw).error);
  assert.equal(action, undefined);
  for (const intent of ['reschedule', 'cancel', 'receptionist']) {
    assert.deepEqual(tool('manage_visit', JSON.stringify({ action: intent })), {
      status: 'manual review only',
    });
    assert.equal(action, intent);
    assert.equal(selected, undefined);
  }
  assert.ok(tool('review_time', '{"option":1}').error);
  assert.ok(tool('submit', '{}').error);
  assert.ok(tool('find_times', '{').error);
  assert.ok(tool('find_times', '{"query":"","patientId":"x"}').error);
  assert.deepEqual(
    tool('find_times', '{"query":"Cardiology tomorrow after 9 am"}').options.map((x) => x.time),
    ['09:30', '10:00', '10:30'],
  );
  assert.match(tool('find_times', '{"query":"Cardiology before ten"}').error, /AM or PM/);
  assert.deepEqual(shown, []);
  assert.ok(tool('review_time', '{"option":1}').error);
  const result = tool('find_times', '{"query":"Cardiology tomorrow"}');
  assert.deepEqual(shown, options.slice(1, 4));
  assert.deepEqual(Object.keys(result.options[0]), ['option', 'doctorName', 'specialty', 'date', 'time']);
  assert.ok(tool('review_time', '{"option":4}').error);
  tool('find_times', '{"query":"","next":true}');
  assert.deepEqual(shown, [options[4]]);
  tool('review_time', '{"option":1}');
  assert.equal(selected, options[4]);

  const originalFetch = globalThis.fetch;
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  let sdk,
    stops = 0,
    muted,
    reason;
  const session = {
    async endSession() {
      stops++;
    },
    setMicMuted(value) {
      muted = value;
    },
  };
  const handlers = {
    tool,
    phase: () => {},
    end: (value) => {
      reason = value;
    },
  };
  try {
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, '/api/demo/elevenlabs/token');
      assert.equal(opts.credentials, 'omit');
      assert.equal(opts.body, undefined);
      return Response.json({ token: 'temporary' });
    };
    const call = startElevenLabs(handlers, async (config) => {
      sdk = config;
      return session;
    });
    await tick();
    assert.equal(sdk.conversationToken, 'temporary');
    assert.equal(sdk.connectionType, 'webrtc');
    assert.deepEqual(Object.keys(sdk.clientTools), ['find_times', 'review_time', 'manage_visit']);
    call.mute(true);
    assert.equal(muted, true);
    call.mute(false);
    assert.equal(muted, false);
    selected = undefined;
    sdk.onMessage({ role: 'user' });
    const result = JSON.parse(sdk.clientTools.find_times({ query: 'Cardiology' }));
    assert.equal(result.options.length, 3);
    sdk.onMessage({ role: 'agent' });
    sdk.clientTools.review_time({ option: 2 });
    assert.equal(selected, undefined);
    sdk.onMessage({ role: 'user' });
    sdk.clientTools.review_time({ option: 2 });
    assert.equal(selected, options[2]);
    sdk.clientTools.manage_visit({ action: 'reschedule' });
    assert.equal(action, 'reschedule');
    call.close();
    call.close();
    sdk.clientTools.manage_visit({ action: 'cancel' });
    assert.equal(action, 'reschedule');
    assert.equal(stops, 1);
    let finish;
    const delayed = startElevenLabs(
      handlers,
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await tick();
    delayed.close();
    finish(session);
    await tick();
    assert.equal(stops, 2);
    assert.equal(reason, undefined);
    startElevenLabs(handlers, async () => {
      throw Error('sensitive provider details');
    });
    await tick();
    assert.match(reason, /call failed/);
    assert(!reason.includes('sensitive'));
    globalThis.fetch = async () => new Response('', { status: 429 });
    startElevenLabs(handlers, async () => session);
    await tick();
    assert.match(reason, /Too many/);
  } finally {
    globalThis.fetch = originalFetch;
  }
  console.log('ElevenLabs token, call lifecycle and appointment tool checks passed (simulated).');
} finally {
  await vite.close();
}
