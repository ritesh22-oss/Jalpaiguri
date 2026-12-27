import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createPublicSandboxRouter } from '../server/publicSandbox';
import { testSessionGuard } from '../server/testSessionGuard';
import { canExploreAsGuest } from '../src/utils/guestAccess';
import { clearLegacySandbox, SANDBOX_STORAGE_KEY } from '../src/lib/publicSandbox';

test('developer sessions require a verified administrator, retain the write lock and audit changes', async () => {
  const sessions = new Map<string, any>();
  const audit: any[] = [];
  let productionEffects = 0;
  const services = () => ({
    auth: { verifyIdToken: async (token: string, revoked: boolean) => {
      assert.equal(revoked, true);
      if (!['ordinary-token', 'admin-token'].includes(token)) throw Object.assign(new Error(), { code: 'auth/invalid-id-token' });
      return { uid: token === 'admin-token' ? 'admin-user' : 'ordinary-user', admin: token === 'admin-token' };
    } },
    db: {
      collection: (name: string) => ({ doc: (uid: string) => ({ name, uid, get: async () => ({ data: () => sessions.get(uid) }) }) }),
      batch: () => ({
        set: (ref: any, value: any) => ref.name === '_developerAudit' ? audit.push(value) : sessions.set(ref.uid, value),
        commit: async () => {},
      }),
    },
  });
  const app = express(); app.use(express.json());
  app.use('/api/sandbox', createPublicSandboxRouter(services as any));
  app.use('/api', testSessionGuard(services as any));
  app.post('/api/*', (_req, res) => { productionEffects++; res.json({ success: true }); });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  const admin = { Authorization: 'Bearer admin-token' };
  const post = (path: string, body: any, headers: Record<string, string> = {}) =>
    fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    assert.equal((await post('/sandbox/session', { active: true })).status, 401);
    assert.equal((await post('/sandbox/session', { active: true, admin: true }, { Authorization: 'Bearer ordinary-token' })).status, 403);
    assert.equal((await post('/sandbox/session', { active: true }, { Authorization: 'Bearer invalid' })).status, 401);
    const bound = await post('/sandbox/session', { active: true, uid: 'victim' }, admin);
    assert.equal(bound.status, 200);
    assert.match(bound.headers.get('set-cookie') || '', /myjpg_sandbox=1;.*HttpOnly/);
    assert.equal((await fetch(base + '/sandbox/status', { headers: admin }).then(r => r.json())).authorized, true);
    assert.equal(sessions.get('admin-user')?.active, true);
    assert.equal(sessions.has('victim'), false);
    assert.equal((await post('/emergency/sos', {}, admin)).status, 409);
    assert.equal(productionEffects, 0);
    assert.equal((await post('/sandbox/session', { active: false }, admin)).status, 200);
    assert.deepEqual(audit.map(item => [item.actorUid, item.active]), [['admin-user', true], ['admin-user', false]]);
    assert.equal((await post('/emergency/sos', {}, { ...admin, 'X-MYJPG-Test-Mode': 'true' })).status, 409);
    assert.equal((await post('/emergency/sos', {}, admin)).status, 200);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
test('guest exploration never grants profile, merchant or administrator privileges', () => {
  assert.equal(canExploreAsGuest('home', true), true);
  assert.equal(canExploreAsGuest('shop-marketplace', true), true);
  assert.equal(canExploreAsGuest('home', false), false);
  for (const view of ['admin-dashboard', 'admin-notifications', 'merchant-dashboard', 'profile', 'create-blood-request'] as const) assert.equal(canExploreAsGuest(view, true), false);
});
test('migration removes legacy sandbox and preserves unrelated preferences', () => {
  const storage = new Map([[SANDBOX_STORAGE_KEY, 'legacy'], ['language', 'bn']]);
  const previous = globalThis.localStorage;
  (globalThis as any).localStorage = {removeItem: (key: string) => storage.delete(key)};
  try {
    clearLegacySandbox();
    assert.deepEqual([...storage], [['language', 'bn']]);
  } finally { (globalThis as any).localStorage = previous; }
});
