import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createPublicSandboxRouter } from '../server/publicSandbox';
import { testSessionGuard } from '../server/testSessionGuard';
import { canExploreSandboxAsGuest } from '../src/utils/guestAccess';
import { readSandboxSession, persistSandboxSession, SANDBOX_STORAGE_KEY } from '../src/lib/publicSandbox';

test('public entry requires no Firebase approval; signed-in accounts get a verified server write lock', async () => {
  const sessions = new Map<string, any>();
  let adminCalls = 0, productionEffects = 0;
  const services = () => {
    adminCalls++;
    return {
      auth: { verifyIdToken: async (token: string, revoked: boolean) => {
        assert.equal(revoked, true);
        if (token !== 'ordinary-token') throw Object.assign(new Error(), { code: 'auth/invalid-id-token' });
        return { uid: 'ordinary-user', admin: false };
      } },
      db: { collection: (name: string) => {
        assert.equal(name, '_developerSessions');
        return { doc: (uid: string) => ({ set: async (value: any) => { sessions.set(uid, value); }, get: async () => ({ data: () => sessions.get(uid) }) }) };
      } }
    };
  };
  const app = express(); app.use(express.json());
  app.use('/api/sandbox', createPublicSandboxRouter(services as any));
  app.use('/api', testSessionGuard(services as any));
  app.post('/api/*', (_req, res) => { productionEffects++; res.json({ success: true }); });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  const post = (path: string, body: any, headers: Record<string, string> = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    const guest = await post('/sandbox/session', { active: true });
    assert.equal(guest.status, 200);
    assert.match(guest.headers.get('set-cookie') || '', /myjpg_sandbox=1;.*HttpOnly/);
    assert.equal(adminCalls, 0);
    assert.equal((await guest.json()).bound, false);
    for (const type of ['emergency', 'blood', 'civic', 'booking', 'notification']) {
      const preview = await post('/sandbox/records', { type });
      const result = await preview.json();
      assert.equal(result.sandbox, true); assert.equal(result.delivered, false);
      assert.match(result.id, /^sandbox-/);
    }
    for (const path of ['/emergency/sos', '/blood/requests', '/civic/reports', '/services/book', '/notifications/broadcast']) {
      assert.equal((await post(path, {}, { Cookie: 'myjpg_sandbox=1' })).status, 409);
      assert.equal((await post(path, {})).status, 401); // Guests cannot issue production mutations.
    }
    const bound = await post('/sandbox/session', { active: true, uid: 'victim', admin: true }, { Authorization: 'Bearer ordinary-token' });
    assert.equal(bound.status, 200);
    assert.equal(sessions.get('ordinary-user').active, true);
    assert.equal(sessions.has('victim'), false);
    assert.equal(sessions.get('ordinary-user').admin, undefined);
    assert.equal((await post('/emergency/sos', {}, { Authorization: 'Bearer ordinary-token' })).status, 409); // Marker omitted; server lock still applies.
    assert.equal(productionEffects, 0);
    const invalid = await post('/sandbox/session', { active: true }, { Authorization: 'Bearer invalid' });
    assert.equal(invalid.status, 401);
    const reset = await post('/sandbox/session', { active: false }, { Authorization: 'Bearer ordinary-token' });
    assert.equal(reset.status, 200); assert.match(reset.headers.get('set-cookie') || '', /Max-Age=0/);
    assert.equal(sessions.get('ordinary-user').active, false);
    assert.equal((await post('/emergency/sos', {}, { Authorization: 'Bearer ordinary-token', 'X-MYJPG-Test-Mode': 'true' })).status, 409);
    assert.equal((await post('/emergency/sos', {}, { Authorization: 'Bearer ordinary-token' })).status, 200);
    assert.equal(productionEffects, 1);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
test('guest exploration never grants profile, merchant or administrator privileges', () => {
  assert.equal(canExploreSandboxAsGuest('home', true), true);
  assert.equal(canExploreSandboxAsGuest('shop-marketplace', true), true);
  assert.equal(canExploreSandboxAsGuest('home', false), false);
  for (const view of ['admin-dashboard', 'admin-notifications', 'merchant-dashboard', 'profile', 'create-blood-request'] as const) assert.equal(canExploreSandboxAsGuest(view, true), false);
});
test('persisted public simulation is explicit, bounded to valid coordinates, and reset removes it', () => {
  const storage = new Map<string, string>();
  const previous = (globalThis as any).localStorage;
  (globalThis as any).localStorage = { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) };
  try {
    const session = { mode: 'JALPAIGURI_CITY', location: { lat: 26.5265, lng: 88.723, name: 'Jalpaiguri test', locality: 'Jalpaiguri', locationSource: 'simulated', isApproximate: false, updatedAt: new Date().toISOString() } } as const;
    persistSandboxSession(session); assert.deepEqual(readSandboxSession(), session);
    storage.set(SANDBOX_STORAGE_KEY, JSON.stringify({ ...session, location: { ...session.location, lat: 999 } }));
    assert.equal(readSandboxSession(), null);
    persistSandboxSession(null); assert.equal(readSandboxSession(), null);
  } finally { (globalThis as any).localStorage = previous; }
});
