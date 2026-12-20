import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';

process.env.NODE_ENV = 'production';
process.env.VERCEL = '1';
const { default: backend } = await import('../server.ts');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE_PATH
  ? pathToFileURL(process.env.PLAYWRIGHT_CORE_PATH).href : 'playwright-core');
const app = express();
app.use('/api', (req, res, next) => { req.url = `/api${req.url}`; backend(req, res, next); });
app.use(express.static(path.resolve('dist')));
app.get('*', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const context = await browser.newContext({ geolocation: { latitude: 13.0827, longitude: 80.2707, accuracy: 12 }, permissions: ['geolocation'], serviceWorkers: 'block', viewport: { width: 430, height: 932 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('upgradeFixture')) {
      localStorage.setItem('myjpg_public_sandbox_v1', JSON.stringify({mode:'JALPAIGURI_CITY',location:{lat:26.5265,lng:88.723,name:'Jalpaiguri',locality:'Jalpaiguri',locationSource:'simulated'}}));
      sessionStorage.setItem('upgradeFixture','1');
    }
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Device and geocoding fixtures exercise the real production UI without
  // sending Google, Firebase, SMS, emergency or billing requests.
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base && !url.protocol.startsWith('data')) return route.abort();
    if (url.pathname === '/api/location/reverse-geocode') return route.fulfill({ json: {
      success: true, name: 'Chennai, Tamil Nadu, India', locality: 'Chennai', city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', country: 'India', lat: 13.0827, lng: 80.2707
    } });
    return route.continue();
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByText('Service Area Restricted', { exact: true }).waitFor();
  console.log('Restricted view verified');
  await page.getByText('Chennai', { exact: true }).first().waitFor();
  await page.getByText(/GPS accuracy ±12 m/).waitFor();
  await page.getByRole('button', { name: /Developer Test Mode/ }).click();
  assert.equal(await page.getByRole('button', { name: /Sign in as Developer/ }).count(), 0);
  await page.screenshot({ path: '/tmp/myjpg-public-sandbox.png', fullPage: true });
  await page.getByRole('button', { name: /Jalpaiguri \(Inside\)/ }).click();
  await page.getByRole('button', { name: 'Explore App & Local Shops as Guest' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('myjpg_public_sandbox_v1')), null);
  await page.getByRole('button', { name: 'Explore App & Local Shops as Guest' }).click();
  await page.waitForURL('**/home');
  await page.locator('nav.app-bottom-nav').waitFor();
  await page.getByRole('button', {name: 'Developer Test Mode'}).click();
  await page.getByRole('button', {name: 'Use Real GPS'}).click();
  await page.getByText('Service Area Restricted', {exact: true}).waitFor();
  await page.getByRole('button', {name: 'Developer Test Mode'}).click();
  await page.getByRole('button', {name: /Jalpaiguri \(Inside\)/}).click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Service Area Restricted', { exact: true }).waitFor();
  console.log('Restricted view verified');
  await page.getByText('Chennai', { exact: true }).first().waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('myjpg_public_sandbox_v1')), null);
  await page.getByRole('button', { name: /Developer Test Mode/ }).click();
  await page.getByRole('button', { name: /Jalpaiguri \(Inside\)/ }).click();
  await page.getByRole('button', { name: 'Get Started (Sign In)', exact: true }).click();
  await page.waitForURL('**/auth');
  await page.getByRole('button', { name: 'Sign in with Google', exact: true }).waitFor();
  assert.match(await page.locator('body').innerText(), /Google/);
  assert.deepEqual(errors, []);
  await page.goto(base, {waitUntil: 'domcontentloaded'});
  await page.getByText('Service Area Restricted', {exact: true}).waitFor();
  await context.setGeolocation({ latitude: 26.5265, longitude: 88.723, accuracy: 10 });
  // This context already chose guest exploration, so the home deep link resumes after verification.
  await page.goto(base + '/home', {waitUntil: 'domcontentloaded'});
  await page.locator('nav.app-bottom-nav').waitFor();
  await context.setGeolocation({latitude: 51.5074, longitude: -0.1278, accuracy: 12});
  await page.getByText('Service Area Restricted', {exact: true}).waitFor().catch(async error => {console.error((await page.locator('body').innerText()).slice(0,350)); throw error;});
  for (const path of ['home', 'shops', 'blood', 'discover', 'profile', 'auth']) {
    await page.goto(base + '/' + path, {waitUntil:'domcontentloaded'});
    await page.getByText('Service Area Restricted', {exact: true}).waitFor();
  }
  const cdp = await context.newCDPSession(page);
  await cdp.send('Browser.setPermission', {permission: {name: 'geolocation'}, setting: 'denied', origin: base, browserContextId: (await cdp.send('Target.getTargetInfo')).targetInfo.browserContextId});
  await page.getByText('Location Access Required', {exact: true}).waitFor();
  await context.grantPermissions(['geolocation'], {origin:base});
  await page.getByText('Service Area Restricted', {exact: true}).waitFor();
  // Verify the actual script-loader + browser Geocoder fallback in a fresh
  // browser context with a failed REST proxy, still without live Google calls.
  const fallbackContext = await browser.newContext({ geolocation: { latitude: 13.0827, longitude: 80.2707, accuracy: 12 }, permissions: ['geolocation'], serviceWorkers: 'block' });
  const fallbackPage = await fallbackContext.newPage();
  fallbackPage.on('pageerror', error => console.error(error.message));
  await fallbackPage.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'maps.googleapis.com' && url.pathname === '/maps/api/js') return route.fulfill({ contentType: 'text/javascript', body: `window.google={maps:{Geocoder:class {geocode(request,callback){callback([{formatted_address:'Chennai, Tamil Nadu, India',address_components:[{long_name:'Chennai',types:['locality']},{long_name:'Tamil Nadu',types:['administrative_area_level_1']},{long_name:'India',types:['country']}]}],'OK');}},importLibrary:async function(){return {Geocoder:this.Geocoder}}}};` });
    if (url.origin !== base) return route.abort();
    if (url.pathname === '/api/location/reverse-geocode') return route.fulfill({ status: 503, json: { error: 'REST proxy unavailable in test' } });
    if (url.pathname === '/api/config/maps-key') return route.fulfill({ json: { apiKey: 'browser-test-key' } });
    return route.continue();
  });
  await fallbackPage.goto(base, { waitUntil: 'domcontentloaded' });
  await fallbackPage.getByText('Service Area Restricted', { exact: true }).waitFor();
  await fallbackPage.getByText('Chennai', { exact: true }).first().waitFor();
  await fallbackPage.getByText('Tamil Nadu, India', { exact: true }).waitFor();
  await fallbackContext.close();
  console.log('PASS: local production Chrome flow: outside GPS → public sandbox → onboarding → guest home → refresh → reset/outside → normal authentication screen.');
  console.log('PASS: failed REST proxy resolved through the browser Geocoder script-loader fallback with provider fixtures.');
  console.log('Live OAuth, physical GPS and interactive Google map rendering were deliberately not exercised.');
} finally {
  server.closeAllConnections();
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
