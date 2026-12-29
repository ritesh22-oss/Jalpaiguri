import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import express from 'express';
import { createServer } from 'vite';
import { DEMO_PRODUCTS } from '../server/commerceDemoData';

const project = 'demo-myjpg-commerce';
const password = 'commerce-fixture-pass';
const screenshotDir = process.env.MYJPG_COMMERCE_SCREENSHOTS || '/tmp/myjpg-commerce-preview';

test('authorized commerce, live inventory, delivery and wallet through Firebase emulators', { timeout: 420_000 }, async () => {
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '';
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '';
  assert.match(firestoreHost, /^127\.0\.0\.1:\d+$/);
  assert.match(authHost, /^127\.0\.0\.1:\d+$/);
  assert.ok(process.env.PLAYWRIGHT_CORE_PATH, 'Set PLAYWRIGHT_CORE_PATH to playwright-core/index.mjs');
  Object.assign(process.env, {
    NODE_ENV: 'test', VERCEL: '1',
    FIREBASE_PROJECT_ID: project, FIREBASE_DATABASE_ID: '(default)',
    VITE_FIREBASE_PROJECT_ID: project, VITE_FIREBASE_DATABASE_ID: '(default)',
    VITE_FIREBASE_API_KEY: 'demo-only', VITE_API_BASE_URL: '', VITE_API_URL: '',
    COMMERCE_PIN_SECRET: 'fixture-only-pin-secret-0b6892eaaa83',
    RAZORPAY_KEY_ID: 'rzp_test_fixture', RAZORPAY_KEY_SECRET: 'payment-fixture-secret',
    RAZORPAYX_KEY_ID: 'rzp_test_fixture_payout', RAZORPAYX_KEY_SECRET: 'payout-fixture-secret',
    RAZORPAYX_WEBHOOK_SECRET: 'payout-webhook-fixture', RAZORPAYX_ACCOUNT_NUMBER: 'test-account',
    MYJPG_COMMERCE_TEST_FUND_ACCOUNT: 'fa_fixture',
  });
  process.env.FIREBASE_ADMIN_PRIVATE_KEY = '';
  process.env.FIREBASE_ADMIN_CLIENT_EMAIL = '';
  const [{ adminServices }, { default: backend }] = await Promise.all([import('../server/firebaseAdmin'), import('../server')]);
  const { auth, db } = adminServices();
  const root = db.doc('commerceDemos/catalog');
  // Reset only this dedicated emulator namespace so repeated runs are independent.
  await db.recursiveDelete(root);
  await db.doc('commerceDemos/catalog').collection('settings').doc('marketplace').delete();
  await db.doc('publicBusinessListings/fixture-live-shop-01').delete();
  await db.doc('marketplaceSignals/shop').delete();
  const authEndpoint = `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-only`;
  async function account(label: string, claims: object) {
    const email = `${label}@example.test`;
    const existing = await auth.getUserByEmail(email).catch(() => null);
    const user = existing ?? await auth.createUser({ email, password, emailVerified: true });
    await auth.setCustomUserClaims(user.uid, claims);
    const response = await fetch(authEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(response.status, 200);
    return { uid: user.uid, token: (await response.json()).idToken as string };
  }
  const [admin, customer, rider, publicUser] = await Promise.all([
    account('merchant', { admin: true }), account('customer', { commerceRole: 'customer' }),
    account('rider', { commerceRole: 'partner' }), account('citizen', {}),
  ]);
  process.env.MYJPG_COMMERCE_TEST_PARTNER_UID = rider.uid;

  const vite = await createServer({
    envFile: false,
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { entries: ['tests/commerce-preview.html'], include: ['three', 'three/addons/geometries/RoundedBoxGeometry.js'] },
  });
  const app = express();
  app.use((req, res, next) => req.path.startsWith('/api/') ? backend(req, res, next) : next());
  app.use(vite.middlewares);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE_PATH).href);
  const nativeFetch = globalThis.fetch;
  const gatewayOrders = new Map<string, { currency: string; amount: number }>();
  let providerPayout: Record<string, unknown> | undefined;
  let payoutRequests = 0;
  // External provider fixture. All Firebase authentication and Firestore reads/writes are real emulator calls.
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname !== 'api.razorpay.com') return nativeFetch(input, init);
    const data = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.pathname === '/v1/orders') {
      const id = `order_fixture_${gatewayOrders.size + 1}`;
      gatewayOrders.set(id, data);
      return Response.json({ id, ...data });
    }
    if (url.pathname === '/v1/payments/pay_fixture') {
      const [id, order] = [...gatewayOrders.entries()].at(-1)!;
      return Response.json({ id: 'pay_fixture', order_id: id, status: 'captured', currency: order.currency, amount: order.amount });
    }
    if (url.pathname === '/v1/payouts' && init?.method === 'POST') {
      payoutRequests++;
      assert.equal(new Headers(init.headers).get('X-Payout-Idempotency'), data.reference_id);
      providerPayout = { id: 'pout_fixture', status: 'processing', amount: data.amount, reference_id: data.reference_id, currency: 'INR' };
      return Response.json(providerPayout);
    }
    if (url.pathname === '/v1/payouts/pout_fixture') return Response.json(providerPayout);
    throw new Error(`Unexpected provider endpoint ${url.pathname}`);
  };

  async function call(path: string, expected: number, actor?: { token: string }, body?: object, method = body ? 'POST' : 'GET') {
    const result = await fetch(`${origin}${path}`, { method, headers: { 'Content-Type': 'application/json',
      ...(actor && { Authorization: `Bearer ${actor.token}` }), 'X-MYJPG-Commerce-Demo': '1' },
      ...(body && { body: JSON.stringify(body) }),
    });
    const data = await result.json();
    assert.equal(result.status, expected, `${path} ${JSON.stringify(data)}`);
    return data;
  }
  async function until<T>(operation: () => Promise<T>, check: (value: T) => unknown): Promise<T> {
    for (let i = 0; i < 50; i++) {
      const result = await operation();
      if (check(result)) return result;
      await new Promise(resolve => setTimeout(resolve, 180));
    }
    throw new Error('The emulator did not reach the expected state.');
  }

  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    await mkdir(screenshotDir, { recursive: true });
    const pageFor = async (user: string) => {
      const context = await browser.newContext({ viewport: { width: 430, height: 932 }, serviceWorkers: 'block', hasTouch: true,
        permissions: ['geolocation'], geolocation: { latitude: 26.5218, longitude: 88.7242 } });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      if (user === 'rider') await page.addInitScript({ content: `
        navigator.geolocation.watchPosition = callback => {
          const coords = { latitude: 26.5218, longitude: 88.7242, accuracy: 10,
            altitude: null, altitudeAccuracy: null, heading: null, speed: null };
          queueMicrotask(() => callback({ coords, timestamp: Date.now() }));
          return 123;
        };
      ` });
      page.on('pageerror', error => console.error('Preview JS:', error.message));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if ([origin, `http://${authHost}`, `http://${firestoreHost}`].includes(url.origin)) return route.continue();
        return route.abort();
      });
      await page.goto(`${origin}/tests/commerce-preview.html?auth=${authHost.split(':')[1]}&firestore=${firestoreHost.split(':')[1]}&user=${user}`, { waitUntil: 'commit', timeout: 60_000 });
      await page.getByRole('navigation', { name: 'Preview navigation' }).waitFor({ timeout: 60_000 });
      return page;
    };
    const [merchant, buyer, driver] = await Promise.all([pageFor('merchant'), pageFor('customer'), pageFor('rider')]);
    const screenshot = (page: typeof buyer, name: string) => page.screenshot({ path: `${screenshotDir}/${name}.png`, animations: 'disabled' });
    async function enable(page: typeof buyer) {
      await page.getByRole('button', { name: 'Profile preview' }).click();
      await page.locator('summary').getByText('Marketplace demo settings', { exact: true }).click();
      await page.getByRole('switch', { name: 'Show demo listings' }).click();
      await page.getByRole('switch', { name: 'Show demo listings', checked: true }).waitFor();
    }
    // Warm both emulator queries before checking the bounded readiness probe.
    for (const type of ['shop', 'food']) await call(`/api/marketplace/listings?type=${type}&facets=1`, 200);
    let readiness = await fetch(`${origin}/api/health`);
    if (readiness.status === 503) {
      await readiness.text();
      await new Promise(resolve => setTimeout(resolve, 15_200));
      readiness = await fetch(`${origin}/api/health`);
    }
    assert.equal(readiness.status, 200);
    const health = await readiness.json();
    assert.equal(health.apiVersion, '1');
    assert.deepEqual(health.services, { marketplace: 'available', commerce: 'available', earn: 'available' });
    assert.ok(!('firebaseProjectId' in health));
    assert.equal((await call('/api/commerce/session', 200, publicUser)).role, 'customer');
    await call('/api/commerce/session', 403, publicUser, { active: true });
    const unregistered = await call('/api/earn/dashboard', 200, publicUser);
    assert.equal(unregistered.partner, null);
    assert.deepEqual(unregistered.opportunities, []);
    await call('/api/commerce/admin/seed', 401, undefined, {});
    await enable(merchant);
    await merchant.getByRole('button', { name: 'Seed demo businesses' }).click();
    await merchant.getByText('Demo businesses seeded.').waitFor();
    await call('/api/commerce/admin/seed', 200, admin, {});
    assert.equal((await root.collection('products').count().get()).data().count, DEMO_PRODUCTS.length);
    const marketplaceConfig = await call('/api/marketplace/config', 200);
    assert.equal(marketplaceConfig.demoBusinessesEnabled, true);
    assert.equal(marketplaceConfig.demoOrderingAvailable, true);
    assert.equal(marketplaceConfig.realOrderingAvailable, false);
    assert.equal(marketplaceConfig.pricing.platformFeePaise, 1_000);
    const publicStores = await call('/api/commerce/stores', 200);
    assert.equal(publicStores.stores.length, 4);
    const storeId = publicStores.stores[0].id;
    assert.equal((await call(`/api/commerce/stores/${storeId}`, 200)).store.id, storeId);
    const storeProducts = await call(`/api/commerce/stores/${storeId}/products`, 200);
    assert.ok(storeProducts.products.length > 0);
    assert.ok(storeProducts.products.every((product: { storeId: string }) => product.storeId === storeId));
    await call('/api/commerce/stores/not-a-demo-store', 404);
    await call('/api/commerce/admin/seed', 403, customer, {});
    await driver.getByRole('button', { name: 'Earn preview' }).click();
    await driver.getByText('No open delivery jobs nearby', { exact: false }).waitFor();

    await buyer.getByRole('button', { name: 'Shops preview' }).click();
    await buyer.getByRole('heading', { name: 'MYJPG Fresh Mart' }).waitFor();
    assert.equal(await buyer.getByText(/coming soon/i).count(), 0);
    await screenshot(buyer, '01-nearby-shops');
    await buyer.getByRole('button', { name: 'Shop in 3D' }).click();
    const canvas = buyer.locator('canvas');
    await canvas.waitFor();
    await screenshot(buyer, '02-supermart-3d');
    const box = await canvas.boundingBox();
    assert.ok(box);
    // A touch-style pointer selects a mesh in the rice shelf without using the product list.
    for (const [x, y] of [[.50,.54], [.33,.64], [.50,.65], [.66,.65], [.50,.76], [.34,.74], [.66,.74], [.50,.82]]) {
      await buyer.touchscreen.tap(box.x + box.width * x, box.y + box.height * y);
      if (await buyer.getByRole('heading', { name: /^(Rice|Atta)$/ }).count()) break;
    }
    await buyer.getByRole('heading', { name: /^(Rice|Atta)$/ }).waitFor({ timeout: 5000 });
    await screenshot(buyer, '03-product-selected');
    await buyer.getByRole('button', { name: /^Add ·/ }).click();
    await buyer.getByRole('button', { name: /view cart/i }).click();
    await buyer.getByLabel('Delivery address').fill('Commerce fixture, Kadamtala, Jalpaiguri');
    await screenshot(buyer, '03b-checkout');
    await buyer.getByRole('button', { name: /Place COD Order/ }).click();
    await buyer.getByText(/^Order JPG-/).waitFor();
    console.log('COD placed from the 3D shelf');
    const orderDoc = await until(() => root.collection('orders').get(), value => value.size === 1);
    const order = orderDoc.docs[0];
    const orderId = order.id;
    const product = order.get('items')[0].productId;
    const stockBefore = order.get('items')[0].stock;
    assert.equal((await root.collection('products').doc(product).get()).get('stock'), stockBefore - 1);
    await call('/api/commerce/admin/seed', 200, admin, {});
    assert.equal((await root.collection('products').doc(product).get()).get('stock'), stockBefore - 1);
    await call(`/api/commerce/orders/${orderId}/transition`, 403, customer, { status: 'merchant_accepted' });

    await merchant.getByText(order.get('orderNumber'), { exact: false }).first().click();
    await merchant.getByRole('button', { name: 'Accept order' }).click();
    await driver.getByText('New test delivery opportunity available.').waitFor();
    await driver.getByRole('button', { name: 'Request Delivery' }).click();
    assert.equal((await db.doc(`users/${rider.uid}/notifications/demo_delivery_${orderId}`).get()).get('isDemo'), true);
    await merchant.getByRole('button', { name: /Assign ·/ }).click();
    const pickup = await until(() => call(`/api/commerce/orders/${orderId}/tracking`, 200, admin), value => value.order.pickupPin);
    const pickupPin = pickup.order.pickupPin;
    assert.equal((await call(`/api/commerce/orders/${orderId}/tracking`, 200, rider)).order.pickupPin, undefined);
    await driver.getByRole('button', { name: 'Arrived at shop' }).click();
    await driver.getByLabel('Merchant pickup PIN').fill('000000');
    await driver.getByRole('button', { name: 'Verify pickup PIN' }).click();
    await driver.getByText('The PIN is incorrect.').waitFor();
    await driver.getByLabel('Merchant pickup PIN').fill(pickupPin);
    await driver.getByRole('button', { name: 'Verify pickup PIN' }).click();
    await driver.getByRole('button', { name: 'Start delivery' }).click();
    const delivery = await until(() => call(`/api/commerce/orders/${orderId}/tracking`, 200, customer), value => value.order.deliveryPin);
    const deliveryPin = delivery.order.deliveryPin;
    assert.match(deliveryPin, /^\d{6}$/);
    assert.notEqual(deliveryPin, pickupPin);
    await driver.getByRole('button', { name: 'Share current location' }).click();
    await driver.getByText('Current delivery location shared.').waitFor();
    const gps = await until(() => root.collection('orders').doc(orderId).get(), snap => snap.get('assignedPartner.lastLat') === 26.5218);
    assert.equal(gps.get('assignedPartner.lastLng'), 88.7242);
    await screenshot(buyer, '04-live-delivery-tracking');
    await driver.getByLabel('Customer delivery PIN').fill(deliveryPin);
    await driver.getByRole('button', { name: 'Verify delivery PIN' }).click();
    const ledgerRef = root.collection('earnings_ledger').doc(orderId);
    const earning = await until(() => ledgerRef.get(), doc => doc.exists);
    assert.equal(earning.get('status'), 'pending_clearance');
    assert.equal(Date.parse(earning.get('clearanceAt')) - Date.parse(earning.get('createdAt')), 900_000);
    await driver.getByText('Clears 15 min after verified delivery').waitFor();
    assert.equal((await root.collection('orders').doc(orderId).get()).get('paymentStatus'), 'cod_collected');
    console.log('Delivery and both PINs verified');
    await screenshot(driver, '05-earn-wallet');
    await call('/api/earn/withdraw', 409, rider, { amountPaise: 5000, idempotencyKey: 'before-clearance' });
    // Move only this emulator record's timestamp to verify clearance without waiting 15 minutes.
    await ledgerRef.update({ clearanceAt: new Date(Date.now() - 1000).toISOString() });
    const cleared = await call('/api/earn/dashboard?demo=1', 200, rider);
    assert.equal(cleared.availablePaise, 5000);
    await call('/api/earn/withdraw', 200, rider, { amountPaise: 5000, idempotencyKey: 'fixture-withdrawal' });
    assert.equal(payoutRequests, 1);
    assert.equal((await call('/api/earn/dashboard?demo=1', 200, rider)).processingPaise, 5000);
    providerPayout!.status = 'processed';
    const webhook = JSON.stringify({ event: 'payout.processed', payload: { payout: { entity: providerPayout } } });
    const webhookSignature = createHmac('sha256', process.env.RAZORPAYX_WEBHOOK_SECRET!).update(webhook).digest('hex');
    const webhookResponse = await fetch(`${origin}/api/earn/webhooks/razorpayx`, { method: 'POST', body: webhook, headers: {
      'Content-Type': 'application/json', 'X-Razorpay-Signature': webhookSignature,
    } });
    assert.equal(webhookResponse.status, 200, await webhookResponse.text());
    assert.equal((await call('/api/earn/dashboard?demo=1', 200, rider)).withdrawnPaise, 5000);
    assert.equal((await root.collection('earnings_ledger').where('orderId', '==', orderId).count().get()).data().count, 1);
    console.log('Earnings clearance and test payout webhook verified');

    await buyer.getByRole('button', { name: 'Food preview' }).click();
    await buyer.getByRole('heading', { name: 'MYJPG Café & Bakery' }).waitFor();
    await screenshot(buyer, '01b-food-and-cafes');
    assert.equal(await buyer.getByText(/coming soon/i).count(), 0);
    await buyer.getByRole('button', { name: 'View Menu & 3D Counter' }).click();
    await buyer.locator('canvas').waitFor();
    await screenshot(buyer, '06-bakery-glass-counter');
    const item = { productId: 'db-chocolate-cake', quantity: 1, customizations: [
      { groupId: 'size', optionId: '500g', priceDeltaPaise: -10000 },
      { groupId: 'filling', optionId: 'classic' }, { groupId: 'message', textValue: 'Happy birthday' },
    ] };
    const input = { storeId: 'demo_bakery_kadamtala', items: [item], coupon: 'MYJPG20' };
    const quote = await call('/api/commerce/pricing/quote', 200, customer, input);
    assert.equal(quote.bill.subtotalPaise, 35000);
    assert.equal(quote.bill.totalPayablePaise, 34000);
    const payData = { ...input, paymentMethod: 'pay_now', idempotencyKey: 'bakery-order-test',
      expectedTotalPaise: 34000, deliveryAddress: { fullAddress: 'Fixture delivery address', locality: 'Kadamtala' } };
    const online = (await call('/api/commerce/orders', 200, customer, payData)).order;
    assert.equal((await call('/api/commerce/orders', 200, customer, payData)).order.id, online.id);
    assert.equal((await root.collection('products').doc(item.productId).get()).get('stock'), 11);
    const rzp = await call('/api/commerce/payments/razorpay/order', 200, customer, { orderId: online.id });
    assert.equal(rzp.amountPaise, 34000);
    await call('/api/commerce/payments/razorpay/verify', 400, customer, {
      orderId: online.id, razorpay_order_id: 'order_other', razorpay_payment_id: 'pay_fixture', razorpay_signature: 'a'.repeat(64),
    });
    await call('/api/commerce/payments/razorpay/verify', 200, customer, {
      orderId: online.id, razorpay_order_id: rzp.razorpayOrderId, razorpay_payment_id: 'pay_fixture',
      razorpay_signature: createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!).update(`${rzp.razorpayOrderId}|pay_fixture`).digest('hex'),
    });

    console.log('Bakery order and test payment verified');
    await buyer.getByRole('button', { name: 'Shops preview' }).click();
    await buyer.getByRole('button', { name: 'Shop in 3D' }).click();
    await buyer.getByRole('button', { name: /list view/i }).click();
    await call('/api/commerce/admin/products/dg-rice-1kg', 200, admin, { stock: 0, pricePaise: 6800 }, 'PATCH');
    await buyer.getByText('₹68', { exact: true }).waitFor();
    await buyer.getByText('Out of Stock', { exact: true }).first().waitFor();
    await buyer.getByRole('button', { name: 'Profile preview' }).click();
    await buyer.getByText('Commerce Testing', { exact: true }).click();
    await buyer.getByRole('switch', { name: 'Commerce Test Mode' }).click();
    await buyer.getByRole('switch', { name: 'Commerce Test Mode', checked: false }).waitFor();
    await call('/api/commerce/pricing/quote', 403, customer, input);
    await buyer.getByRole('button', { name: 'Shops preview' }).click();
    await buyer.getByText(/coming soon/i).first().waitFor();
    assert.equal(await buyer.getByRole('heading', { name: 'MYJPG SuperMart' }).count(), 0);
    await buyer.route('**/api/marketplace/listings?**', route => route.fulfill({ status: 503, json: { error: 'Fixture outage' } }));
    await buyer.getByRole('button', { name: 'Food preview' }).click();
    await buyer.getByRole('alert').getByText(/temporarily unavailable/i).waitFor();
    assert.equal(await buyer.getByText(/coming soon/i).count(), 0);
    await buyer.unroute('**/api/marketplace/listings?**');
    await buyer.getByRole('button', { name: 'Shops preview' }).click();
    const publicPage = await call('/api/marketplace/listings?type=shop&facets=1', 200);
    assert.equal(publicPage.count, 0);
    const fixtureId = 'fixture-live-shop-01';
    await db.doc(`publicBusinessListings/${fixtureId}`).set({ id: fixtureId, name: 'Fixture Live Shop', type: 'shop',
      category: 'Grocery', address: 'Kadamtala', locality: 'Kadamtala', pin: '735101', photos: [],
      expiresAt: null, validUntil: Date.now() + 60_000, search: ['fixture', 'live', 'shop'] });
    await db.doc('marketplaceSignals/shop').set({ launched: true, revision: new Date() });
    await buyer.getByRole('heading', { name: 'Fixture Live Shop' }).waitFor();
    assert.equal(await buyer.getByText(/coming soon/i).count(), 0);
    await db.doc(`publicBusinessListings/${fixtureId}`).delete();
  } finally {
    globalThis.fetch = nativeFetch;
    await browser?.close();
    await vite.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
