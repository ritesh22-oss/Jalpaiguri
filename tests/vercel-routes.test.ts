import { test } from 'node:test';
import assert from 'node:assert/strict';

test('production Express function serves nested and explicitly rewritten Vercel API paths', async () => {
  process.env.VERCEL = '1';
  process.env.NODE_ENV = 'production';
  const { default: app } = await import('../server');
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    for (const path of ['/api/realtime/stream', '/api/index?__myjpg_path=realtime%2Fstream']) {
      const res = await fetch(base + path);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') || '', /text\/event-stream/);
      assert.match(await res.text(), /retry:/);
    }
    for (const path of ['/api/location/reverse-geocode?lat=invalid&lng=88', '/api/index?__myjpg_path=location%2Freverse-geocode&lat=invalid&lng=88']) {
      const res = await fetch(base + path);
      assert.equal(res.status, 400); // Reaches the API handler, never the SPA or a 404.
      assert.match((await res.json()).error, /latitude/);
    }
    const events = await fetch(base + '/api/index?__myjpg_path=realtime%2Fevents');
    assert.equal(events.status, 200);
    assert.ok(Array.isArray((await events.json()).events));
    const telemetry = await fetch(base + '/api/alerts/waterlogging-live');
    const waterlogging = await telemetry.json();
    assert.equal(waterlogging.available, false);
    assert.deepEqual(waterlogging.incidents, []);
    assert.equal((await (await fetch(base + '/api/city/safety/monitor')).json()).reportsAvailable, false);
    assert.equal((await fetch(base + '/api/notifications/analytics')).status, 401);
    const missing = await fetch(base + '/api/missing-route');
    assert.equal(missing.status, 404);
    assert.match((await missing.json()).error, /Unknown MYJPG API route/);
    const publicStatus = await fetch(base + '/api/sandbox/status');
    assert.equal(publicStatus.status, 200);
    assert.equal((await publicStatus.json()).active, false);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
