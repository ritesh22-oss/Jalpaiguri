import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDocFromServer, getFirestore, setDoc } from 'firebase/firestore';

const projectId = 'demo-myjpg-marketplace';
const shopId = 'fixture-approved-shop-01';
const cafeId = 'fixture-approved-food-01';
const pendingId = 'fixture-pending-shop-01';
const importedId = 'fixture-imported-shop-01';

test('publication, eligibility, rules, marketplace synchronization and resume', { timeout: 240_000 }, async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
  assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
  assert.ok(process.env.PLAYWRIGHT_CORE_PATH, 'Set PLAYWRIGHT_CORE_PATH to playwright-core/index.mjs');
  Object.assign(process.env, {
    FIREBASE_PROJECT_ID: projectId,
    FIREBASE_DATABASE_ID: '(default)',
    AUTH_RATE_LIMIT_SECRET: 'test-only-limiter-value-for-marketplace',
    MARKETPLACE_MANUAL_PAYMENTS: 'enabled',
    VITE_FIREBASE_PROJECT_ID: projectId,
    VITE_FIREBASE_DATABASE_ID: '(default)',
    VITE_FIREBASE_API_KEY: 'demo-only',
    VITE_API_BASE_URL: '',
  });
  delete process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  delete process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const [{ marketplaceRouter }, { adminServices }, { testSessionGuard }] = await Promise.all([
    import('../server/marketplace'), import('../server/firebaseAdmin'), import('../server/testSessionGuard'),
  ]);
  const { auth, db } = adminServices();
  const endpoint = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts`;
  async function signUp(label: string, claims: object) {
    const email = `${label}@example.test`;
    const password = 'fixture-password';
    const response = await fetch(`${endpoint}:signUp?key=demo-only`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(response.status, 200);
    const { localId } = await response.json();
    await auth.setCustomUserClaims(localId, claims);
    const signIn = await fetch(`${endpoint}:signInWithPassword?key=demo-only`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(signIn.status, 200);
    return { uid: localId as string, token: (await signIn.json()).idToken as string };
  }
  const [admin, owner, citizen] = await Promise.all([signUp('admin', { admin: true }), signUp('owner', { merchant: true }), signUp('citizen', {})]);
  const vite = await createServer({ configFile: false, envFile: false, plugins: [react(), tailwindcss()], server: { middlewareMode: true, hmr: false } });
  const app = express();
  app.use(express.json());
  app.use('/api', testSessionGuard());
  app.use('/api/marketplace', marketplaceRouter);
  app.use(vite.middlewares);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const local = server.address();
  assert.ok(local && typeof local !== 'string');
  const origin = `http://127.0.0.1:${local.port}`;
  async function call(path: string, expected: number, options: { method?: string; token?: string; data?: object } = {}) {
    const response = await fetch(`${origin}/api/marketplace${path}`, {
      method: options.method || 'GET', headers: {
        'Content-Type': 'application/json',
        ...(options.token && { Authorization: `Bearer ${options.token}` }),
      }, body: options.data && JSON.stringify(options.data),
    });
    const body = await response.json();
    assert.equal(response.status, expected, JSON.stringify(body));
    return body;
  }

  const fixtureApp = initializeApp({ projectId, apiKey: 'demo-only', appId: 'demo-only' }, 'rules-marketplace');
  const clientDb = getFirestore(fixtureApp);
  const port = Number(process.env.FIRESTORE_EMULATOR_HOST!.split(':')[1]);
  connectFirestoreEmulator(clientDb, '127.0.0.1', port, { mockUserToken: { sub: citizen.uid, user_id: citizen.uid } });
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE_PATH!).href);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    await assert.rejects(setDoc(doc(clientDb, 'marketplaceSignals/shop'), { launched: true }), /permission/i);
    await assert.rejects(setDoc(doc(clientDb, `publicBusinessListings/${shopId}`), { type: 'shop' }), /permission/i);
    await assert.rejects(setDoc(doc(clientDb, `shops/${shopId}`), { source: 'owner_registration' }), /permission/i);
    await db.doc(`shops/${importedId}`).set({ source: 'google_places', status: 'verified', name: 'Imported Shop' });
    await db.doc('dining_discovery_cache/jalpaiguri_food_v1').set({ businesses: [{ name: 'Imported Café' }] });
    await assert.rejects(getDocFromServer(doc(clientDb, `shops/${importedId}`)), /permission/i);

    const details = { type: 'shop', name: 'Fixture Bookshop', category: 'Books & Stationery', representative: 'Fixture Owner', phone: '9876543210',
      address: 'Fixture address', locality: 'Kadamtala', pin: '735101', coordinates: { lat: 26.5265, lng: 88.723 }, delivery: false };
    const submission = (token: string, id: string, data: object, status = 200) => call(`/applications/${id}`, status, { method: 'PUT', token, data: { authorized: true, termsVersion: 1, details: data } });
    const action = (id: string, action: string, reason = '', expected = 200, token = admin.token, extra: object = {}) =>
      call(`/applications/${id}/action`, expected, { method: 'POST', token, data: { action, reason, ...extra } });
    await submission(citizen.token, shopId, details, 403);
    await submission(owner.token, pendingId, { ...details, name: 'Pending Shop' });
    await action(pendingId, 'approve', 'Fake approval', 403, owner.token);
    await assert.rejects(getDocFromServer(doc(clientDb, `merchantApplications/${pendingId}`)), /permission/i);
    await call(`/applications/${pendingId}`, 403, { token: citizen.token });
    const beforeLaunch = await call('/listings?type=shop&facets=1', 200);
    assert.equal(beforeLaunch.count, 0);
    assert.equal(beforeLaunch.launched, false);

    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce', isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const placesRequests: string[] = [];
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (/\/api\/(places|dining|shops|restaurants)\//.test(url.pathname) || url.hostname === 'places.googleapis.com') placesRequests.push(url.href);
      if (url.hostname !== '127.0.0.1') return route.abort();
      return route.continue();
    });
    const reports = () => page.getByRole('region', { name: 'Coming Soon · শীঘ্রই আসছে' });
    const waitVisible = (element: any) => element.waitFor({ state: 'visible', timeout: 40_000 });
    const waitHidden = (element: any) => element.waitFor({ state: 'hidden', timeout: 40_000 });
    const finder = page.getByRole('searchbox');
    await page.goto(`${origin}/tests/marketplace-preview.html?firestore=${port}`, { waitUntil: 'commit', timeout: 60_000 });
    await waitVisible(reports());
    assert.equal(await finder.count(), 0);
    assert.equal(await page.locator('.marketplace-sign').evaluate(element => getComputedStyle(element).animationName), 'none');
    assert.equal(await page.getByText('Imported Shop', { exact: true }).count(), 0);
    assert.equal(await page.getByText('Pending Shop', { exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Test theme' }).click();
    assert.equal(await page.locator('html').evaluate(el => el.classList.contains('dark')), true);
    await page.getByRole('button', { name: 'Test language' }).click();
    await page.getByRole('button', { name: 'Test cafés' }).click();
    await waitVisible(page.getByText('চা, Coffee আর আড্ডা — আর একটু অপেক্ষা!'));
    await page.getByRole('button', { name: 'Test shops' }).click();
    await waitVisible(reports());

    const first = await submission(owner.token, shopId, details);
    const duplicate = await submission(owner.token, shopId, details);
    assert.equal(first.id, duplicate.id);
    assert.equal(first.details.nameBengali, undefined);
    assert.deepEqual(first.details.photos, []);
    assert.equal(first.details.delivery, false);
    await call(`/listings/${shopId}`, 404);
    await action(shopId, 'publish', '', 409);
    await action(shopId, 'complimentary', 'Fixture authorization verified and fee waived');
    await call(`/listings/${shopId}`, 404);
    await action(shopId, 'publish');
    await waitVisible(page.getByRole('heading', { name: 'Fixture Bookshop' }));
    await waitHidden(reports());
    await waitVisible(finder);
    await waitVisible(page.getByRole('button', { name: 'Books & Stationery' }));
    await waitVisible(page.getByRole('button', { name: 'ম্যাপ', exact: true }));
    assert.equal(await page.getByText(/Merchant Hub|Register Your Shop|Add Missing/).count(), 0);
    const publicShop = await call(`/listings/${shopId}`, 200);
    assert.equal(publicShop.representative, undefined);
    assert.equal(publicShop.phone, undefined);
    await finder.fill('nothing matches');
    await waitVisible(page.getByText(/No matching businesses/));
    assert.equal(await reports().count(), 0);
    await finder.fill('');
    await waitVisible(page.getByRole('heading', { name: 'Fixture Bookshop' }));
    await assert.rejects(setDoc(doc(clientDb, `publicBusinessListings/${shopId}/products/fake`), { price: 1 }), /permission/i);

    await page.getByRole('button', { name: 'Test cafés' }).click();
    await waitVisible(reports());
    await call('/admin/settings/food', 200, { method: 'PUT', token: admin.token, data: {
      mode: 'manual', amountPaise: 12500, validityDays: null, instructions: 'Test instructions only',
    } });
    await submission(owner.token, cafeId, { ...details, type: 'food', name: 'Fixture Café', nameBengali: 'পরীক্ষার ক্যাফে', category: 'Cafés' });
    await action(cafeId, 'approve', 'Fixture owner verified');
    await action(cafeId, 'publish', '', 409);
    await action(cafeId, 'payment_reference', 'FIXTURE12345', 400, owner.token, { amountPaise: 1 });
    await action(cafeId, 'payment_reference', 'FIXTURE12345', 200, owner.token);
    await action(cafeId, 'verify_payment', 'unconfirmed', 400);
    await call(`/listings/${cafeId}`, 404);
    assert.equal(await reports().count(), 1);
    await action(cafeId, 'verify_payment', 'Received exact fee in test fixture', 200, admin.token, { receiptConfirmed: true });
    await action(cafeId, 'verify_payment', 'Idempotent retry');
    await action(cafeId, 'publish');
    await waitVisible(page.getByRole('heading', { name: 'পরীক্ষার ক্যাফে' }));
    await waitHidden(reports());

    // A public API failure is separate from genuine zero listings.
    await page.route('**/api/marketplace/listings?*', route => route.fulfill({ status: 503, json: {} }));
    await page.evaluate(() => window.dispatchEvent(new Event('myjpg-native-resume')));
    await waitVisible(page.getByRole('alert').getByText(/temporarily unavailable/));
    assert.equal(await reports().count(), 0);
    await page.unroute('**/api/marketplace/listings?*');
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await waitVisible(page.getByRole('alert').getByText(/Connect to see/));
    await action(cafeId, 'suspend', 'Fixture suspension while client disconnected');
    await call(`/listings/${cafeId}`, 404);
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('myjpg-native-resume')));
    await waitVisible(page.getByRole('region', { name: 'Marketplace empty' }));
    assert.equal(await reports().count(), 0);
    await page.getByRole('button', { name: 'Test shops' }).click();
    await waitVisible(page.getByRole('heading', { name: 'Fixture Bookshop' }));
    await action(shopId, 'unpublish');
    await waitVisible(page.getByRole('region', { name: 'Marketplace empty' }));
    await call(`/listings/${shopId}`, 404);
    assert.equal((await call('/listings?type=shop&facets=1', 200)).launched, true);
    assert.equal((await getDocFromServer(doc(clientDb, 'marketplaceSignals/shop'))).get('launched'), true);

    await page.getByRole('button', { name: 'Test services' }).click();
    await waitVisible(page.locator('#srv-food-cafes'));
    await page.getByRole('button', { name: 'Service page 2' }).click();
    await page.getByRole('button', { name: 'Service page 2', current: 'page' }).waitFor();
    await page.getByRole('button', { name: 'Test language' }).click();
    assert.equal(await page.getByRole('button', { name: 'Service page 2' }).getAttribute('aria-current'), 'page');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    assert.deepEqual(placesRequests, []);
  } finally {
    await browser.close();
    await deleteApp(fixtureApp);
    await vite.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
