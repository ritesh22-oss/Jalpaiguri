import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { phoneAuthRouter, requireFirebaseUser } from '../server/phoneAuth';

let server: Server;
let base: string;
const origin = 'https://myjpg-test.example';
before(async () => {
  process.env.AUTH_ALLOWED_ORIGINS = origin;
  // Deliberately unset: requests must fail closed without deployment configuration.
  delete process.env.AUTH_RATE_LIMIT_SECRET;
  const app = express();
  app.use(express.json());
  app.use('/api/auth', phoneAuthRouter);
  app.get('/protected', requireFirebaseUser, (_req, res) => res.json({ success: true }));
  server = await new Promise<Server>((resolve, reject) => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); listener.on('error', reject); });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  base = `http://127.0.0.1:${address.port}`;
});
after(() => new Promise<void>((resolve, reject) => server ? server.close(error => error ? reject(error) : resolve()) : resolve()));
function post(path: string, body: unknown, requestOrigin = origin) {
  return fetch(`${base}/api/auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: requestOrigin }, body: JSON.stringify(body) });
}
test('legacy send/verify endpoints never generate or accept OTPs', async () => {
  for (const path of ['send-otp', 'verify-otp']) {
    const res = await post(path, { phone: '+919876543210', otp: '123456' });
    assert.equal(res.status, 410);
    const body = await res.json();
    assert.deepEqual(Object.keys(body), ['error']);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
});
test('untrusted origin is rejected before any Firebase operation', async () => {
  const res = await post('attempt', { phone: '+919876543210' }, 'https://attacker.example');
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});
test('approved Android/web origin gets exact preflight CORS without wildcard', async () => {
  const res = await fetch(`${base}/api/auth/attempt`, { method: 'OPTIONS', headers: { Origin: origin } });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), origin);
});
test('invalid country, length, prefix, types and trailing data fail validation', async () => {
  for (const phone of ['+15551234567', '+915123456789', '+91987654321', '+9198765432100', '+919876543210abc', null, 919876543210]) {
    assert.equal((await post('attempt', { phone })).status, 400);
  }
});
test('missing abuse protection configuration fails closed with sanitized error', async () => {
  const res = await post('attempt', { phone: '+919876543210' });
  assert.equal(res.status, 503);
  const text = await res.text();
  assert.ok(!text.includes('9876543210') && !text.includes('AUTH_RATE_LIMIT_SECRET'));
  assert.deepEqual(Object.keys(JSON.parse(text)), ['error']);
});
test('ID token middleware rejects absent and malformed bearer headers', async () => {
  for (const authorization of ['', 'Basic abc', 'Bearer', 'Bearer abc def']) {
    const res = await fetch(`${base}/protected`, { headers: { Authorization: authorization } });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).success, undefined);
  }
});
test('auth routes reject non-JSON and unsupported methods', async () => {
  const res = await fetch(`${base}/api/auth/attempt`, { method: 'POST', body: 'phone=123456' });
  assert.equal(res.status, 415);
  assert.equal((await fetch(`${base}/api/auth/session`)).status, 405);
});

// These boundaries apply to the authoritative beforeSmsSent hook, not client-side state.
const { nextCounter } = await import('../functions/sms-policy.cjs');
const policy = { max: 5, cooldown: 60_000 };
test('SMS cooldown blocks 59.999s and accepts exactly 60s', () => {
  const old = nextCounter(undefined, policy, 1_000_000, 'first');
  assert.throws(() => nextCounter(old, policy, 1_059_999, 'second'), /SMS_RATE_LIMIT/);
  assert.equal(nextCounter(old, policy, 1_060_000, 'second').count, 2);
});
test('SMS hourly cap survives cooldown and resets at window boundary', () => {
  const old = { count: 5, lastAt: 1_000_000, resetAt: 4_600_000, eventId: 'first' };
  assert.throws(() => nextCounter(old, policy, 1_060_000, 'second'), /SMS_RATE_LIMIT/);
  assert.equal(nextCounter(old, policy, 4_600_000, 'second').count, 1);
});
test('duplicate Firebase event delivery does not consume an extra SMS allowance', () => {
  const old = nextCounter(undefined, policy, 1_000_000, 'first');
  assert.deepEqual(nextCounter(old, policy, 1_000_001, 'first'), old);
  assert.ok(!JSON.stringify(old).includes('+91'));
});
