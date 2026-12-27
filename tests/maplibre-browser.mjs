import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

const chromePath = process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function waitFor(check, label, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try { const value = await check(); if (value) return value; }
    catch (error) { lastError = error; }
    await wait(250);
  }
  throw new Error(`${label} timed out${lastError ? `: ${lastError.message}` : ''}`);
}

const vitePort = await freePort();
const debugPort = await freePort();
const origin = `http://127.0.0.1:${vitePort}`;
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], { stdio: 'ignore' });
const chrome = spawn(chromePath, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--disable-vulkan', `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=/private/tmp/myjpg-maplibre-test-${process.pid}`, 'about:blank',
], { stdio: 'ignore' });
let ws;
try {
  await waitFor(async () => (await fetch(`${origin}/tests/maplibre-preview.html`)).ok, 'Vite test server');
  const target = await waitFor(async () => {
    const response = await fetch(`http://127.0.0.1:${debugPort}/json/new?${origin}/tests/maplibre-preview.html`, { method: 'PUT' });
    return response.ok ? response.json() : null;
  }, 'Chrome DevTools target');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let commandId = 0;
  const pending = new Map();
  const browserErrors = [];
  const pmtilesResponses = [];
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id) {
      pending.get(message.id)?.(message);
      pending.delete(message.id);
    } else if (message.method === 'Network.responseReceived' && message.params.response.url.includes('jalpaiguri.pmtiles')) {
      pmtilesResponses.push(message.params.response.status);
    } else if (message.method === 'Runtime.exceptionThrown') {
      browserErrors.push(message.params.exceptionDetails.text);
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = ++commandId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: `${origin}/tests/maplibre-preview.html` });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;
  try {
    await waitFor(async () => (await evaluate("document.querySelector('#map-status')?.dataset.status")) === 'ready', 'MapLibre and PMTiles ready state', 35000);
  } catch (error) {
    const detail = await evaluate("document.querySelector('#map-status')?.textContent");
    throw new Error(`${error.message}. Map status: ${detail}. Browser exceptions: ${browserErrors.join(', ')}. Tile responses: ${pmtilesResponses.join(', ')}`);
  }
  await waitFor(() => pmtilesResponses.some((status) => status === 206), 'HTTP range request to regional PMTiles');
  const initial = JSON.parse(await evaluate("JSON.stringify({canvas:document.querySelectorAll('.maplibregl-canvas').length, errors:window.__pageErrors})"));
  assert.equal(initial.canvas, 1);
  assert.deepEqual(initial.errors, []);
  await send('Browser.grantPermissions', { origin, permissions: ['geolocation'] });
  await send('Emulation.setGeolocationOverride', { latitude: 26.525, longitude: 88.72, accuracy: 12 });
  await evaluate("navigator.geolocation.getCurrentPosition(position=>window.__gpsFix={lat:position.coords.latitude,lng:position.coords.longitude},error=>window.__gpsError=error.message)");
  await waitFor(async () => Boolean(await evaluate('(window).__gpsFix')), 'GPS test coordinate');
  const gpsFix = JSON.parse(await evaluate('JSON.stringify((window).__gpsFix)'));
  assert.equal(gpsFix.lat, 26.525);
  assert.equal(gpsFix.lng, 88.72);
  await evaluate("document.querySelector('#theme-toggle').click()");
  await waitFor(async () => (await evaluate("document.body.dataset.theme")) === 'dark', 'dark theme update');
  await waitFor(async () => (await evaluate("document.querySelector('#map-status')?.dataset.status")) === 'ready', 'MapLibre ready after theme update');
  assert.deepEqual(browserErrors, []);
  console.log('PASS: headless Chrome rendered the regional PMTiles archive using HTTP 206 range requests, loaded the self-hosted worker, received a test GPS fix, and switched to the dark theme without page errors.');
} finally {
  ws?.close();
  vite.kill('SIGTERM');
  chrome.kill('SIGTERM');
}
