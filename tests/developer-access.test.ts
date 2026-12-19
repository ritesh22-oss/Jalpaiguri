import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { isDeveloper } from '../server/developerAccess';
import { testSessionGuard } from '../server/testSessionGuard';
import { validateServiceArea } from '../src/utils/serviceArea';
import { setDeveloperTestMode, assertProductionOperation } from '../src/lib/developerTestMode';

test('only a server developer claim or approved UID authorizes simulation in every environment', () => {
  const env = { DEV_TESTER_UIDS: ' owner-uid, second-uid ', NODE_ENV: 'development' };
  assert.equal(isDeveloper({ uid: 'owner-uid' }, env), true);
  assert.equal(isDeveloper({ uid: 'claimed', developer: true }, env), true);
  for (const user of [{ uid: 'stranger' }, { uid: 'stranger', developer: 'true' }, { uid: 'stranger', admin: true, email: 'riteshganguly0911@gmail.com' }]) {
    assert.equal(isDeveloper(user, env), false);
  }
  assert.equal(isDeveloper({ uid: 'owner-uid', developer: true }, { ...env, ALLOW_DEV_LOCATION_SIMULATION: 'false' }), false);
  assert.equal(isDeveloper({ uid: 'stranger' }, {}), false);
});
test('Jalpaiguri is inside and all outside presets are excluded in both coverage modes', () => {
  for (const mode of ['JALPAIGURI_CITY', 'JALPAIGURI_DISTRICT'] as const) {
    assert.equal(validateServiceArea(26.5167, 88.7333, mode).serviceAreaStatus, 'inside');
    for (const [lat, lng] of [[13.0827, 80.2707], [22.5726, 88.3639], [26.7271, 88.3953]]) {
      assert.equal(validateServiceArea(lat, lng, mode).serviceAreaStatus, 'outside');
    }
  }
});
test('test mode blocks production operations immediately and reset restores operations', () => {
  setDeveloperTestMode(true);
  assert.throws(assertProductionOperation, /Developer test mode/);
  setDeveloperTestMode(false);
  assert.doesNotThrow(assertProductionOperation);
});
test('server session blocks emergency, notifications and other writes without trusting client location markers', async () => {
  let active = true;
  let effects = 0;
  const services = () => ({
    auth: { verifyIdToken: async (token: string, revoked: boolean) => { assert.equal(revoked, true); if (token !== 'verified') throw new Error(); return { uid: 'owner' }; } },
    db: { collection: (name: string) => { assert.equal(name, '_developerSessions'); return { doc: (uid: string) => { assert.equal(uid, 'owner'); return { get: async () => ({ data: () => ({ active }) }) }; } }; } }
  });
  const app = express();
  app.use(express.json());
  app.use('/api', testSessionGuard(services as any));
  app.all('/api/*', (_req, res) => { effects++; res.json({ success: true }); });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  try {
    for (const path of ['emergency/sos', 'notifications/broadcast', 'shops/test/subscription']) {
      const res = await fetch(`${base}/api/${path}`, { method: 'POST', headers: { Authorization: 'Bearer verified', 'Content-Type': 'application/json' }, body: '{}' });
      assert.equal(res.status, 409);
    }
    assert.equal(effects, 0);
    assert.equal((await fetch(`${base}/api/shops/test`, { headers: { Authorization: 'Bearer verified' } })).status, 200);
    active = false;
    assert.equal((await fetch(`${base}/api/notifications/read`, { method: 'POST', headers: { Authorization: 'Bearer verified' } })).status, 200);
    assert.equal((await fetch(`${base}/api/emergency/sos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ locationSource: 'simulated' }) })).status, 409);
    assert.equal((await fetch(`${base}/api/emergency/sos`, { method: 'POST', headers: { Authorization: 'Bearer invalid' } })).status, 401);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});

test('simulated contact actions and Firestore writes stay local without contacting residents', async () => {
  const { openResidentContact, sandboxRecords } = await import('../src/lib/developerTestMode');
  const { setDoc, updateDoc, deleteDoc } = await import('../src/lib/firestore');
  let contacts = 0;
  const previous = (globalThis as any).window;
  (globalThis as any).window = { dispatchEvent() {}, open() { contacts++; }, location: { set href(_value: string) { contacts++; } } };
  try {
    setDeveloperTestMode(true);
    const before = sandboxRecords.length;
    openResidentContact('tel:112');
    openResidentContact('https://wa.me/919999999999');
    const ref = { path: 'civic_reports/test-only' } as any;
    await setDoc(ref, { description: 'Sandbox complaint' });
    await updateDoc(ref, { status: 'resolved' });
    await deleteDoc(ref);
    assert.equal(contacts, 0);
    assert.equal(sandboxRecords.length - before, 5);
    setDeveloperTestMode(true, false);
    assert.throws(assertProductionOperation, /Developer test mode/);
    // Auth-service uncertainty cannot take national telephone resources offline.
    openResidentContact('tel:112');
    assert.equal(contacts, 1); // Stub only; never opens a real dialer.
  } finally { setDeveloperTestMode(false); (globalThis as any).window = previous; }
});
