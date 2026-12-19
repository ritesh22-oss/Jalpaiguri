import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
process.env.VERCEL = '1';
process.env.NODE_ENV = 'production';
const require = createRequire(import.meta.url);
const app = require('../build/server.cjs').default;
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
try {
  const status = await fetch(`${base}/api/index?__myjpg_path=sandbox/status`);
  assert.equal(status.status, 200);
  assert.equal((await status.json()).active, false);
  const session = await fetch(`${base}/api/sandbox/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: true }) });
  assert.equal(session.status, 200);
  assert.equal((await session.json()).active, true);
  const blocked = await fetch(`${base}/api/emergency/dispatch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MYJPG-Test-Mode': 'true' }, body: JSON.stringify({ locationSource: 'simulated' }) });
  assert.equal(blocked.status, 409);
  const realtime = await fetch(`${base}/api/index?__myjpg_path=realtime/stream`);
  assert.equal(realtime.status, 200);
  assert.match(await realtime.text(), /retry:/);
  const geocode = await fetch(`${base}/api/location/reverse-geocode?lat=invalid&lng=88`);
  assert.equal(geocode.status, 400);
  console.log('PASS: compiled CommonJS backend boots without a TypeScript loader; rewritten sandbox, realtime and geocoding routes work; simulated dispatch is blocked.');
} finally {
  await new Promise(resolve => server.close(resolve));
}
