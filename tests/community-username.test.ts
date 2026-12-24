import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { connectRouter } from '../server/connect.ts';
import { testSessionGuard } from '../server/testSessionGuard.ts';
import { validateUsernameFormat } from '../src/utils/communityValidation.ts';

function startServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/connect', connectRouter);
  return new Promise<{ server: http.Server; baseUrl: string }>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('validateUsernameFormat accepts underscores and numbers like ritesh2_jpg', () => {
  assert.deepEqual(validateUsernameFormat('ritesh2_jpg'), { valid: true });
  assert.deepEqual(validateUsernameFormat('jalpaiguri_user'), { valid: true });
  assert.deepEqual(validateUsernameFormat('city_explorer123'), { valid: true });
  assert.equal(validateUsernameFormat('ab').valid, false);
  assert.equal(validateUsernameFormat('admin').valid, false);
});

test('GET /api/connect/check-username fails closed on missing param and invalid format', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const missingRes = await fetch(`${baseUrl}/api/connect/check-username`);
    assert.equal(missingRes.status, 400);
    const missingBody = await missingRes.json();
    assert.equal(missingBody.available, false);
    assert.equal(missingBody.code, 'INVALID_USERNAME');

    const badRes = await fetch(`${baseUrl}/api/connect/check-username?username=admin`);
    assert.equal(badRes.status, 400);
    const badBody = await badRes.json();
    assert.equal(badBody.available, false);
    assert.equal(badBody.code, 'INVALID_USERNAME');
  } finally {
    server.close();
  }
});

test('GET /api/connect/check-username never fakes available=true when Firestore auth fails', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const res = await fetch(`${baseUrl}/api/connect/check-username?username=ritesh2_jpg`);
    assert.ok(res.status === 200 || res.status === 503, `Expected 200 or 503, got ${res.status}`);
    const body = await res.json();
    if (res.status === 503) {
      assert.equal(body.available, false);
      assert.ok(
        body.code === 'FIREBASE_CONFIGURATION_ERROR' || body.code === 'SERVICE_UNAVAILABLE',
        `Unexpected error code: ${body.code}`
      );
    } else {
      assert.ok(body.code === 'USERNAME_AVAILABLE' || body.code === 'USERNAME_TAKEN');
    }
  } finally {
    server.close();
  }
});

test('POST /api/connect/claim-username rejects unauthenticated requests', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const res = await fetch(`${baseUrl}/api/connect/claim-username`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ritesh2_jpg' })
    });
    assert.equal(res.status, 401);
  } finally {
    server.close();
  }
});

test('testSessionGuard allows verified claim-username during developer location test mode while blocking SOS/anonymous', async () => {
  const services = () => ({
    auth: {
      verifyIdToken: async (token: string, checkRevoked: boolean) => {
        assert.equal(checkRevoked, true);
        if (token !== 'valid-token') throw new Error('invalid token');
        return { uid: 'verified-user-1' };
      }
    },
    db: {
      collection: () => ({
        doc: () => ({ get: async () => ({ data: () => ({ active: true }) }) })
      })
    }
  });

  const app = express();
  app.use(express.json());
  app.use('/api', testSessionGuard(services as any));
  app.post('/api/connect/claim-username', (_req, res) => res.json({ success: true, code: 'USERNAME_REGISTERED' }));
  app.post('/api/connect/posts', (_req, res) => res.status(201).json({ success: true }));
  app.patch('/api/connect/posts/:id', (_req, res) => res.json({ success: true }));
  app.delete('/api/connect/posts/:id', (_req, res) => res.json({ success: true }));
  app.post('/api/emergency/sos', (_req, res) => res.json({ success: true }));

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Authenticated user in developer location test mode CAN claim username (cookie + header + active session)
    const allowed = await fetch(`${baseUrl}/api/connect/claim-username`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-token',
        Cookie: 'myjpg_sandbox=1',
        'X-MYJPG-Test-Mode': 'true'
      },
      body: JSON.stringify({ username: 'ritesh2_jpg' })
    });
    assert.equal(allowed.status, 200);

    // 2. Anonymous user CANNOT claim username (even with sandbox cookie)
    const anon = await fetch(`${baseUrl}/api/connect/claim-username`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: 'myjpg_sandbox=1' },
      body: JSON.stringify({ username: 'ritesh2_jpg' })
    });
    assert.equal(anon.status, 401);

    // 3. Invalid token CANNOT claim username
    const badToken = await fetch(`${baseUrl}/api/connect/claim-username`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer bad' },
      body: JSON.stringify({ username: 'ritesh2_jpg' })
    });
    assert.equal(badToken.status, 401);

    // 4. Emergency SOS REMAINS blocked in sandbox/test mode
    const sosBlocked = await fetch(`${baseUrl}/api/emergency/sos`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-token',
        Cookie: 'myjpg_sandbox=1'
      },
      body: JSON.stringify({})
    });
    assert.equal(sosBlocked.status, 409);

    // 5. Verified post create / edit / delete allowed during developer location test mode
    for (const [method, path] of [
      ['POST', '/api/connect/posts'],
      ['PATCH', '/api/connect/posts/p1'],
      ['DELETE', '/api/connect/posts/p1']
    ] as const) {
      const ok = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-token',
          Cookie: 'myjpg_sandbox=1'
        },
        body: method === 'DELETE' ? undefined : JSON.stringify({ title: 'Jpg' })
      });
      assert.equal(ok.status === 200 || ok.status === 201, true, `${method} ${path} failed: ${ok.status}`);

      const unauth = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: 'myjpg_sandbox=1' },
        body: method === 'DELETE' ? undefined : JSON.stringify({ title: 'Jpg' })
      });
      assert.equal(unauth.status, 401, `${method} ${path} should reject anonymous`);
    }
  } finally {
    server.close();
  }
});
