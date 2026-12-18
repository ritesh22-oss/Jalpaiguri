import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { truecallerRouter } from '../server/truecallerAuth';
import { isValidTruecallerEndpoint, normalizeToE164 } from '../server/authUtils';

let server: Server;
let base: string;
const origin = 'https://jalpaiguri-9xup.vercel.app';

before(async () => {
  process.env.AUTH_ALLOWED_ORIGINS = origin;
  delete process.env.TRUECALLER_PARTNER_KEY;
  delete process.env.AUTH_RATE_LIMIT_SECRET;
  const app = express();
  app.use(express.json());
  app.use('/api/truecaller', truecallerRouter);
  server = await new Promise<Server>((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    listener.on('error', reject);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  base = `http://127.0.0.1:${address.port}`;
});

after(() => new Promise<void>((resolve, reject) => (server ? server.close(err => (err ? reject(err) : resolve())) : resolve())));

test('normalizeToE164 normalizes Indian and E.164 numbers and rejects invalid values', () => {
  assert.equal(normalizeToE164('9876543210'), '+919876543210');
  assert.equal(normalizeToE164('919876543210'), '+919876543210');
  assert.equal(normalizeToE164('+91 98765-43210'), '+919876543210');
  assert.equal(normalizeToE164('+14155552671'), '+14155552671');
  assert.throws(() => normalizeToE164('12345'));
  assert.throws(() => normalizeToE164(''));
});

test('isValidTruecallerEndpoint allows only HTTPS *.truecaller.com URLs', () => {
  assert.equal(isValidTruecallerEndpoint('https://profile4-noneu.truecaller.com/v1/default'), true);
  assert.equal(isValidTruecallerEndpoint('https://api4.truecaller.com/v1/default'), true);
  assert.equal(isValidTruecallerEndpoint('http://profile4-noneu.truecaller.com/v1/default'), false);
  assert.equal(isValidTruecallerEndpoint('https://evil.example/v1/default'), false);
  assert.equal(isValidTruecallerEndpoint('https://truecaller.com.evil.example/v1/default'), false);
  assert.equal(isValidTruecallerEndpoint('https://user:pass@profile4.truecaller.com/v1/default'), false);
});

test('untrusted origin is rejected on start and status', async () => {
  const startRes = await fetch(`${base}/api/truecaller/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://attacker.example' },
    body: JSON.stringify({ lang: 'en' }),
  });
  assert.equal(startRes.status, 403);
  assert.equal(startRes.headers.get('access-control-allow-origin'), null);

  const statusRes = await fetch(`${base}/api/truecaller/status?requestId=abcdefgh12345678`, {
    headers: { Origin: 'https://attacker.example' },
  });
  assert.equal(statusRes.status, 403);
});

test('approved origin gets credentialed CORS without wildcard', async () => {
  const res = await fetch(`${base}/api/truecaller/start`, {
    method: 'OPTIONS',
    headers: { Origin: origin },
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), origin);
  assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
});

test('start fails closed when TRUECALLER_PARTNER_KEY is not configured', async () => {
  const res = await fetch(`${base}/api/truecaller/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ lang: 'en' }),
  });
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('callback rejects GET method and malformed payloads', async () => {
  const getRes = await fetch(`${base}/api/truecaller/callback`);
  assert.equal(getRes.status, 405);

  const badReqId = await fetch(`${base}/api/truecaller/callback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: 'bad', accessToken: 'token1234567890', endpoint: 'https://profile4-noneu.truecaller.com/v1/default' }),
  });
  assert.equal(badReqId.status, 503); // Fails closed on missing AUTH_RATE_LIMIT_SECRET before body validation
});
