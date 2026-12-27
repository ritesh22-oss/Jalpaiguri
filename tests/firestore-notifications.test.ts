import express from 'express';
import { createPublicSandboxRouter } from '../server/publicSandbox';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, writeBatch } from 'firebase/firestore';
import { createWelcomeOnce } from '../server/notifications';

test('deployed rules enforce notification ownership, read-only fields, tombstones and simulation safety', { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
  const projectId = 'demo-myjpg-notifications';
  const admin = initializeAdmin({ projectId }, 'notification-rules-test');
  const adminDb = getAdminFirestore(admin);
  const apps: ReturnType<typeof initializeApp>[] = [];
  function client(uid: string, authenticated = true) {
    const app = initializeApp({ projectId, apiKey: 'emulator-only', appId: `test-${uid}` }, uid);
    apps.push(app);
    const db = getFirestore(app);
    const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':');
    connectFirestoreEmulator(db, host, Number(port), authenticated ? { mockUserToken: { sub: uid, user_id: uid } } : undefined);
    return db;
  }
  const alice = client('alice');
  const bob = client('bob');
  const guest = client('guest', false);
  try {
    const outcomes = await Promise.all(Array.from({ length: 5 }, () => createWelcomeOnce(adminDb, 'alice', true)));
    assert.equal(outcomes.filter(Boolean).length, 1);
    const welcome = await getDoc(doc(alice, 'users/alice/notifications/welcome'));
    assert.equal(welcome.data()?.title, 'Welcome to MYJPG!');
    assert.ok(welcome.data()?.createdAt.toMillis() > 0);
    await assert.rejects(() => getDoc(doc(bob, 'users/alice/notifications/welcome')), /permission/i);
    await assert.rejects(() => deleteDoc(doc(bob, 'users/alice/notifications/welcome')), /permission/i);
    await assert.rejects(() => updateDoc(doc(alice, 'users/alice/notifications/welcome'), { message: 'Forged emergency' }), /permission/i);
    await assert.rejects(() => setDoc(doc(alice, 'users/alice/notifications/fake'), { title: 'Fake alert' }), /permission/i);
    await updateDoc(doc(alice, 'users/alice/notifications/welcome'), { read: true });
    assert.equal((await getDoc(doc(alice, 'users/alice/notifications/welcome'))).data()?.read, true);
    await deleteDoc(doc(alice, 'users/alice/notifications/welcome'));
    assert.equal((await getDoc(doc(alice, 'users/alice/notifications/welcome'))).exists(), false);
    assert.equal(await createWelcomeOnce(adminDb, 'alice', true), false);
    assert.equal((await getDocs(collection(alice, 'users/alice/notifications'))).empty, true);
    await assert.rejects(() => deleteDoc(doc(alice, '_registrationEvents/alice')), /permission/i);
    await assert.rejects(() => setDoc(doc(alice, 'adminNotifications/forged'), { title: 'Fake administrator alert' }), /permission/i);
    assert.equal(await createWelcomeOnce(adminDb, 'existing-user', false), false);
    assert.equal((await adminDb.doc('users/existing-user/notifications/welcome').get()).exists, false);
    // Large collections remain within Firestore's batch and rules access limits.
    for (let offset = 0; offset < 1001; offset += 400) {
      const batch = adminDb.batch();
      for (let i = offset; i < Math.min(offset + 400, 1001); i++) batch.set(adminDb.doc(`users/alice/notifications/bulk-${i}`), { title: 'Actual application event', read: false });
      await batch.commit();
    }
    const all = await getDocs(collection(alice, 'users/alice/notifications'));
    assert.equal(all.size, 1001);
    for (let offset = 0; offset < all.size; offset += 400) {
      const mark = writeBatch(alice);
      all.docs.slice(offset, offset + 400).forEach(item => mark.update(item.ref, { read: true }));
      await mark.commit();
    }
    assert.ok((await getDocs(collection(alice, 'users/alice/notifications'))).docs.every(item => item.data().read));
    for (let offset = 0; offset < all.size; offset += 400) {
      const remove = writeBatch(alice);
      all.docs.slice(offset, offset + 400).forEach(item => remove.delete(item.ref));
      await remove.commit();
    }
    assert.equal((await getDocs(collection(alice, 'users/alice/notifications'))).empty, true);
    await adminDb.doc('users/alice/notifications/real').set({ title: 'Actual event', read: false });
    await assert.rejects(() => setDoc(doc(guest, 'pandal_reports/anonymous-production'), { description: 'Sandbox visitor must not create production records' }), /permission/i);
    await adminDb.doc('tourism_places/draft').set({ name: 'Review candidate', status: 'draft' });
    await adminDb.doc('tourism_places/published').set({ name: 'Published attraction', status: 'published' });
    await assert.rejects(() => getDoc(doc(alice, 'tourism_places/draft')), /permission/i);
    assert.equal((await getDoc(doc(alice, 'tourism_places/published'))).exists(), true);
    await assert.rejects(() => setDoc(doc(alice, 'tourism_places/unapproved'), { status: 'published' }), /permission/i);
    const publicApp = express(); publicApp.use(express.json());
    publicApp.use('/api/sandbox', createPublicSandboxRouter(() => ({ auth: { verifyIdToken: async (token: string) => ({ uid: 'alice', admin: token === 'verified-admin' }) }, db: adminDb }) as any));
    const listener = publicApp.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => listener.once('listening', resolve));
    const sessionUrl = `http://127.0.0.1:${(listener.address() as any).port}/api/sandbox/session`;
    try {
      const bind = await fetch(sessionUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ordinary-user' }, body: JSON.stringify({ active: true }) });
      assert.equal(bind.status, 403);
      const authorized = await fetch(sessionUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer verified-admin' }, body: JSON.stringify({ active: true }) });
      assert.equal(authorized.status, 200);
      assert.equal((await adminDb.doc('_developerSessions/alice').get()).data()?.active, true);
    await assert.rejects(() => deleteDoc(doc(alice, 'users/alice/notifications/real')), /permission/i);
    await assert.rejects(() => updateDoc(doc(alice, 'users/alice/notifications/real'), { read: true }), /permission/i);
    await assert.rejects(() => setDoc(doc(alice, '_developerSessions/alice'), { active: false }), /permission/i);
    assert.equal((await getDoc(doc(alice, 'users/alice/notifications/real'))).exists(), true);
      await assert.rejects(() => setDoc(doc(alice, 'service_requests/public-sandbox-test'), { userId: 'alice' }), /permission/i);
      await assert.rejects(() => getDoc(doc(alice, 'adminNotifications/registration_alice')), /permission/i);
      const reset = await fetch(sessionUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ordinary-user' }, body: JSON.stringify({ active: false }) });
      assert.equal(reset.status, 200);
      await deleteDoc(doc(alice, 'users/alice/notifications/real'));
      assert.equal((await getDoc(doc(alice, 'users/alice/notifications/real'))).exists(), false);
    } finally { await new Promise<void>(resolve => listener.close(() => resolve())); }
  } finally {
    await Promise.all(apps.map(app => deleteApp(app)));
    await deleteAdmin(admin);
  }
});
