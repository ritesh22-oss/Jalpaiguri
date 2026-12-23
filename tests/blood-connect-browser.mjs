import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';

process.env.NODE_ENV = 'production';
process.env.VERCEL = '1';

const { default: backend } = await import('../server.ts');
const playwrightPath = process.env.PLAYWRIGHT_CORE_PATH || '/usr/local/share/bun-global/node_modules/playwright-core/index.mjs';
const chromeExecutable =
  process.env.CHROME_EXECUTABLE ||
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

const { chromium } = await import(pathToFileURL(playwrightPath).href);

const app = express();
app.use('/api', (req, res, next) => {
  req.url = `/api${req.url}`;
  backend(req, res, next);
});
app.use(express.static(path.resolve('dist')));
app.get('*', (_req, res) => res.sendFile(path.resolve('dist/index.html')));

const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

let browser;
try {
  // 1. Verify Blood Connect backend endpoints directly
  const diagRes = await fetch(`${base}/api/blood-connect/diagnostics`);
  assert.equal(diagRes.status, 200);
  const diagJson = await diagRes.json();
  assert.equal(typeof diagJson.firebaseAdminConfigured, 'boolean');
  assert.ok(diagJson.reason && diagJson.reason.length > 5);

  const hubRes = await fetch(`${base}/api/city/blood-hub`);
  assert.equal(hubRes.status, 200);
  const hubJson = await hubRes.json();
  assert.ok(Array.isArray(hubJson.bloodBanks) && hubJson.bloodBanks.length >= 2);
  console.log('Blood Connect API diagnostics & blood-hub verified.');

  // 2. Launch headless Chromium and test Mobile (375x812) & Desktop (1280x800)
  browser = await chromium.launch({
    headless: true,
    executablePath: chromeExecutable
  });

  for (const vp of [
    { name: 'mobile', width: 375, height: 812 },
    { name: 'desktop', width: 1280, height: 800 }
  ]) {
    const context = await browser.newContext({
      geolocation: { latitude: 26.5265, longitude: 88.723, accuracy: 10 },
      permissions: ['geolocation'],
      serviceWorkers: 'block',
      viewport: { width: vp.width, height: vp.height }
    });
    const page = await context.newPage();

    const pageErrors = [];
    const failed5xx = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.url().startsWith(base) && res.status() >= 500) {
        failed5xx.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== base && !url.protocol.startsWith('data') && !url.protocol.startsWith('blob')) {
        return route.abort();
      }
      if (url.pathname === '/api/location/reverse-geocode') {
        return route.fulfill({
          json: {
            success: true,
            name: 'Hakim Para, Jalpaiguri, West Bengal, India',
            locality: 'Hakim Para',
            city: 'Jalpaiguri',
            district: 'Jalpaiguri',
            state: 'West Bengal',
            country: 'India',
            lat: 26.5265,
            lng: 88.723
          }
        });
      }
      return route.continue();
    });

    await page.goto(`${base}/home`, { waitUntil: 'domcontentloaded' });
    // Wait through SplashScreen + StartupLocationGate (up to 8s) for either BottomNav or Guest Exploration button
    await Promise.race([
      page.locator('#nav-blood').waitFor({ timeout: 8000 }),
      page.getByRole('button', { name: 'Explore App & Local Shops as Guest' }).waitFor({ timeout: 8000 })
    ]).catch(async () => {
      console.error('Unexpected initial view:', (await page.locator('body').innerText()).slice(0, 400));
    });
    const guestBtn = page.getByRole('button', { name: 'Explore App & Local Shops as Guest' });
    if (await guestBtn.isVisible().catch(() => false)) {
      await guestBtn.click();
    }
    await page.locator('#nav-blood').waitFor({ timeout: 10000 });
    await page.locator('#nav-blood').click();

    await page.getByRole('heading', { name: "Be someone's reason to live." }).waitFor({ timeout: 10000 });
    await page.getByText('A healthier Jalpaiguri begins with us.').waitFor();

    // Ensure zero fabricated donor counts
    const bodyText = await page.locator('body').innerText();
    assert.equal(bodyText.includes('1,200+'), false, 'Fabricated donor count should never appear');

    // Check images loaded cleanly
    const brokenImages = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('img')).filter((img) => !img.complete || img.naturalWidth === 0).length;
    });
    assert.equal(brokenImages, 0, `${vp.name}: Expected zero broken images on Blood Connect hero`);

    // Check horizontal overflow
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth + 1;
    });
    assert.equal(hasOverflow, false, `${vp.name}: Expected zero horizontal overflow on Blood Connect`);

    // Switch through interactive tabs: Camps -> Donors -> Blood Banks -> Overview
    await page.getByRole('button', { name: /^Camps / }).click();
    await page.getByRole('button', { name: 'Today', exact: true }).waitFor();

    await page.getByRole('button', { name: 'Donors', exact: true }).click();
    await page.getByText('Consented Community Donors').waitFor();

    await page.getByRole('button', { name: 'Blood Banks', exact: true }).click();
    await page.getByText('Nearby Verified Blood Banks').waitFor();
    await page.getByText(/Jalpaiguri Government Medical College/).first().waitFor();

    // Test Dark Mode class toggle
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await page.getByRole('heading', { name: "Be someone's reason to live." }).waitFor();

    assert.deepEqual(pageErrors, [], `${vp.name}: Expected zero uncaught page errors`);
    assert.deepEqual(failed5xx, [], `${vp.name}: Expected zero 5xx responses`);
    console.log(`Blood Connect headless browser E2E (${vp.name} ${vp.width}x${vp.height}) verified.`);
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  server.close();
}
