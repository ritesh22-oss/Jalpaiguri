import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE_PATH ? pathToFileURL(process.env.PLAYWRIGHT_CORE_PATH).href : 'playwright-core');
const origin = 'https://appassets.androidplatform.net';
const bundleRoot = path.resolve(process.env.MYJPG_WEB_DIST || 'dist');
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
try {
  const context = await browser.newContext({ geolocation: { latitude: 13.0827, longitude: 80.2707, accuracy: 12 }, permissions: ['geolocation'], serviceWorkers: 'block', viewport: { width: 430, height: 932 } });
  const page = await context.newPage();
  const errors = [];
  const apis = [];
  const assetFailures = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      apis.push(url);
      assert.notEqual(url.origin, origin, 'Native APIs must target the HTTPS backend');
      if (url.pathname === '/api/location/reverse-geocode') return route.fulfill({ json: { success: true, name: 'Chennai, Tamil Nadu, India', locality: 'Chennai', city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', country: 'India', lat: 13.0827, lng: 80.2707 } });
      if (url.pathname === '/api/sandbox/session') return route.fulfill({ json: { success: true, active: route.request().postDataJSON().active, bound: false } });
      if (url.pathname === '/api/sandbox/status') return route.fulfill({ json: { active: false } });
      return route.fulfill({ status: 503, json: { error: 'Provider fixture unavailable' } });
    }
    if (url.origin !== origin) return route.abort();
    const relative = url.pathname.startsWith('/assets/www/') ? url.pathname.slice('/assets/www/'.length) : url.pathname.slice(1);
    const file = path.resolve(bundleRoot, relative);
    assert.ok(file.startsWith(bundleRoot + path.sep));
    try { return await route.fulfill({ path: file }); }
    catch { assetFailures.push(url.pathname); return route.fulfill({ status: 404, body: 'Missing asset' }); }
  });
  await page.goto(`${origin}/assets/www/index.html`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Service Area Restricted', { exact: true }).waitFor();
  await page.getByText('Chennai', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: /Developer Test Mode/ }).click();
  await page.getByRole('button', { name: /Jalpaiguri \(Inside\)/ }).click();
  await page.getByRole('button', { name: 'Explore App & Local Shops as Guest' }).click();
  await page.waitForURL('**/assets/www/index.html#/home');
  await page.locator('nav.app-bottom-nav').waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Service Area Restricted', {exact: true}).waitFor();
  assert.equal(new URL(page.url()).pathname, '/assets/www/index.html');
  assert.ok(apis.some(url => url.pathname === '/api/sandbox/session'));
  assert.deepEqual(errors, []);
  assert.deepEqual(assetFailures, []);
  console.log('PASS: Android HTTPS asset origin loads bundled JS/CSS/images; simulation → home → refresh keeps the bundle path; APIs use the remote backend; no JavaScript page errors or missing bundled assets.');
} finally { await browser.close(); }
