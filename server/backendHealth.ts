import type { Firestore } from 'firebase-admin/firestore';
import { APP_VERSION, COMMERCE_API_VERSION } from '../src/lib/commerceApiVersion';
import { adminServices } from './firebaseAdmin';
import { queryPublicBusinesses } from './marketplace';

type ModuleStatus = 'available' | 'unavailable';
type Readiness = { marketplace: ModuleStatus; commerce: ModuleStatus; earn: ModuleStatus };

export function createBackendReadiness(getDb: () => Firestore = () => adminServices().db) {
  let cached: { expiresAt: number; services: Readiness } | undefined;
  let pending: Promise<Readiness> | undefined;

  async function check(read: () => Promise<unknown>): Promise<'available' | 'unavailable'> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        Promise.resolve().then(read),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('readiness deadline')), 3500); }),
      ]);
      return 'available';
    } catch (error) {
      console.warn('[backend readiness]', (error as { code?: unknown })?.code || 'unavailable');
      return 'unavailable';
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return async () => {
    if (cached && cached.expiresAt > Date.now()) return cached.services;
    pending ??= Promise.all([
      check(async () => {
        const db = getDb();
        await Promise.all([
          queryPublicBusinesses(db, 'shop', { limit: 1, facets: true }),
          queryPublicBusinesses(db, 'food', { limit: 1, facets: true }),
        ]);
      }),
      check(async () => {
        const db = getDb();
        await Promise.all([
          db.collection('partner_profiles').limit(1).select().get(),
          db.collection('earnings_ledger').limit(1).select().get(),
        ]);
      }),
      check(async () => {
        const db = getDb();
        await Promise.all([
          db.collection('commerceDemos').doc('catalog').collection('settings').doc('marketplace').get(),
          db.collection('commerceDemos').doc('catalog').collection('stores').limit(1).select().get(),
        ]);
      }),
    ]).then(([marketplace, earn, commerce]) => {
      const services = { marketplace, commerce, earn };
      cached = { services, expiresAt: Date.now() + (marketplace === 'available' && earn === 'available' ? 60_000 : 15_000) };
      return services;
    }).finally(() => { pending = undefined; });
    return pending;
  };
}

const readiness = createBackendReadiness();

export async function backendHealth() {
  const services = await readiness();
  const revision = process.env.VERCEL_GIT_COMMIT_SHA || process.env.MYJPG_DEPLOY_COMMIT;
  return {
    status: Object.values(services).every(value => value === 'available') ? 'ok' : 'degraded',
    service: 'MYJPG API',
    appVersion: APP_VERSION,
    apiVersion: COMMERCE_API_VERSION,
    commit: revision && /^[a-f0-9]{7,40}$/i.test(revision) ? revision.slice(0, 12) : null,
    deploymentVersion: revision && /^[a-f0-9]{7,40}$/i.test(revision) ? revision.slice(0, 12) : 'unknown',
    modules: { marketplace: services.marketplace, commerce: services.commerce, earn: services.earn },
    services,
    timestamp: new Date().toISOString(),
  };
}
