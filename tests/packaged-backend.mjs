import assert from 'node:assert/strict';
import { createServer } from 'node:http';
process.env.VERCEL = '1';
process.env.NODE_ENV = 'production';
const { default: handler } = await import('../api/index.ts');
const server = createServer(handler).listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
try {
  const status = await fetch(`${base}/api/index?__myjpg_path=sandbox/status`);
  assert.equal(status.status, 200);
  assert.equal((await status.json()).active, false);
  const session = await fetch(`${base}/api/sandbox/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: true }) });
  assert.equal(session.status, 401);
  const blocked = await fetch(`${base}/api/emergency/dispatch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MYJPG-Test-Mode': 'true' }, body: JSON.stringify({ locationSource: 'simulated' }) });
  assert.equal(blocked.status, 409);
  const realtime = await fetch(`${base}/api/index?__myjpg_path=realtime/stream`);
  assert.equal(realtime.status, 200);
  assert.match(await realtime.text(), /retry:/);
  const geocode = await fetch(`${base}/api/location/reverse-geocode?lat=invalid&lng=88`);
  assert.equal(geocode.status, 400);
  const marketplace = await fetch(`${base}/api/index?__myjpg_path=api%2Fmarketplace%2Flistings`);
  assert.equal(marketplace.status, 400);
  assert.match(marketplace.headers.get('content-type'), /json/);
  for (const route of ['earn/dashboard', 'commerce/session']) {
    const response = await fetch(`${base}/api/index?__myjpg_path=${encodeURIComponent(route)}`);
    assert.equal(response.status, 401);
    assert.match(response.headers.get('content-type'), /json/);
  }
  for (const route of ['app/version', 'updates/latest']) {
    const response = await fetch(`${base}/api/index?__myjpg_path=${encodeURIComponent(route)}`);
    assert.equal(response.status, 200, `${route} should be available in the packaged backend`);
    assert.match(response.headers.get('content-type'), /json/);
    const manifest = await response.json();
    assert.equal(manifest.status, 'published');
    assert.equal(manifest.webVersion, '1.1.13');
    assert.equal(manifest.releaseSequence, 113);
    assert.equal(manifest.apiVersion, '1');
    assert.equal(manifest.approvedOrigin, 'https://jalpaiguri-9xup.vercel.app');
  }
  const missing = await fetch(`${base}/api/index?__myjpg_path=earn%2Funrecognized-route`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).code, 'API_ROUTE_NOT_FOUND');
  console.log('PASS: compiled CommonJS backend boots without a TypeScript loader; rewritten sandbox, realtime and geocoding routes work; simulated dispatch is blocked.');
} finally {
  await new Promise(resolve => server.close(resolve));
}
