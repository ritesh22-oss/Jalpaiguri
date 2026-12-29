import 'dotenv/config';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices } from '../server/firebaseAdmin';
import { DEMO_PRODUCTS, DEMO_STORES } from '../server/commerceDemoData';
import production from '../firebase-applet-config.json';

if (process.env.MYJPG_DEMO_SEED_CONFIRM !== 'YES') {
  throw new Error('Set MYJPG_DEMO_SEED_CONFIRM=YES to seed only the explicitly marked demo catalog.');
}

const { app, db } = adminServices();
if (app.options.projectId !== production.projectId) {
  throw new Error('Demo seeding is restricted to the existing MYJPG Firebase project.');
}

const root = db.collection('commerceDemos').doc('catalog');
const entries = [
  ...DEMO_STORES.map(store => ({ ref: root.collection('stores').doc(store.id), data: store })),
  ...DEMO_PRODUCTS.map(product => ({ ref: root.collection('products').doc(product.id), data: product })),
];

await db.runTransaction(async transaction => {
  const existing = await transaction.getAll(...entries.map(entry => entry.ref));
  const now = FieldValue.serverTimestamp();
  entries.forEach((entry, index) => {
    transaction.set(entry.ref, {
      ...entry.data,
      createdAt: existing[index].get('createdAt') || now,
      updatedAt: now,
      isDemo: true,
      publicListing: true,
    }, { merge: true });
  });
  transaction.set(root.collection('settings').doc('marketplace'), {
    configVersion: 1,
    shopsAvailable: true,
    foodCafesAvailable: true,
    demoListingsEnabled: true,
    demoOrderingAvailable: true,
    cashOnDeliveryAvailable: true,
    razorpayTestPaymentsAvailable: true,
    platformFeePaise: 1_000,
    standardDeliveryPaise: 3_000,
    freeDeliveryThresholdPaise: 29_900,
    realOrderingAvailable: false,
    updatedAt: now,
    catalogVersion: 1,
    source: 'idempotent-demo-seed',
  }, { merge: true });
});

console.log(JSON.stringify({ project: app.options.projectId, stores: DEMO_STORES.length, products: DEMO_PRODUCTS.length, demoListingsEnabled: true }));
