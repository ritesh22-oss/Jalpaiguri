import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { connectRouter } from '../server/connect.ts';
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
