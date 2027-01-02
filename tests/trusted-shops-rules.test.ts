import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';

test('trusted shops are private to their owner and validate the merchant id', { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
  const projectId = 'demo-myjpg-notifications';
  const apps = ['alice', 'bob'].map(name => initializeApp({ projectId, apiKey: 'emulator-only', appId: name }, `trusted-${name}`));
  const databases = apps.map((app, index) => {
    const db = getFirestore(app);
    const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':');
    const uid = index ? 'bob' : 'alice';
    connectFirestoreEmulator(db, host, Number(port), { mockUserToken: { sub: uid, user_id: uid } });
    return db;
  });
  const [alice, bob] = databases;
  const merchant = 'merchant_1234567890';
  const path = `users/alice/trustedShops/${merchant}`;
  try {
    await setDoc(doc(alice, path), { id: merchant });
    assert.equal((await getDoc(doc(alice, path))).data()?.id, merchant);
    await assert.rejects(getDoc(doc(bob, path)), /permission/i);
    await assert.rejects(setDoc(doc(bob, path), { id: merchant }), /permission/i);
    await assert.rejects(setDoc(doc(alice, path), { id: merchant, price: 1 }), /permission/i);
    await assert.rejects(setDoc(doc(alice, 'users/alice/trustedShops/short'), { id: 'short' }), /permission/i);
    await deleteDoc(doc(alice, path));
  } finally { await Promise.all(apps.map(app => deleteApp(app))); }
});
