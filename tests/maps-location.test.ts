import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { createMapsLocationRouter } from '../server/mapsLocation';
import { apiKeyService } from '../server/apiKeyService';
import {
  initialLocationCamera,
  cameraLocationKey,
  computeAdaptiveRoutePadding,
  computePointsSpanMeters,
  clampRouteFitZoom
} from '../src/utils/mapCamera';
import { startupLocationGate } from '../src/utils/startupLocation';
import { isReadOnlyApiRequest } from '../src/utils/apiOperations';
let server: Server, base: string;
let upstream: any;
let calls: Array<{ url: string; init: any }> = [];
const oldServerKey = process.env.GOOGLE_MAPS_API_KEY;
const oldBrowserKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
before(async () => {
  process.env.GOOGLE_MAPS_API_KEY = 'server-test-only';
  process.env.VITE_GOOGLE_MAPS_API_KEY = 'browser-test-only';
  const app = express();
  app.use('/api', createMapsLocationRouter(async (url, init) => {
    calls.push({ url: String(url), init });
    if (upstream instanceof Error) throw upstream;
    return new Response(JSON.stringify(upstream.body), { status: upstream.status || 200, headers: { 'Content-Type': 'application/json' } });
  }));
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
after(async () => {
  if (oldServerKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY; else process.env.GOOGLE_MAPS_API_KEY = oldServerKey;
  if (oldBrowserKey === undefined) delete process.env.VITE_GOOGLE_MAPS_API_KEY; else process.env.VITE_GOOGLE_MAPS_API_KEY = oldBrowserKey;
  await new Promise<void>(resolve => server.close(() => resolve()));
});
test('reverse geocoding resolves the actual returned road and address in one request', async () => {
  calls = [];
  upstream = { body: { status: 'OK', results: [{ placeId: 'road-id', formattedAddress: 'Fixture Road, Test City', addressComponents: [
    { longText: 'Fixture Road', types: ['route'] }, { longText: 'Test City', types: ['locality'] }, { longText: 'Test Country', types: ['country'] }
  ] }] } };
  const response = await fetch(`${base}/location/reverse-geocode?lat=13.0827&lng=80.2707`);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.title, 'Fixture Road'); assert.equal(data.city, 'Test City'); assert.equal(data.kind, 'road');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.includes('geocode.googleapis.com/v4/geocode/location/13.0827,80.2707'));
  assert.ok(!JSON.stringify(data).includes('server-test-only'));
});
test('named clicks resolve the exact place ID, provider name and coordinates through Places API', async () => {
  calls = [];
  upstream = { body: { id: 'real-place-id', displayName: { text: 'Provider Place Name' }, formattedAddress: 'Provider Address', location: { latitude: 26.527, longitude: 88.725 }, addressComponents: [] } };
  const response = await fetch(`${base}/location/reverse-geocode?lat=26.52&lng=88.72&placeId=real-place-id`);
  const data = await response.json();
  assert.equal(response.status, 200); assert.equal(data.title, 'Provider Place Name'); assert.equal(data.lat, 26.527);
  assert.equal(data.city, ''); assert.equal(data.kind, 'poi'); assert.equal(calls.length, 1);
  assert.equal(calls[0].init.headers['X-Goog-Api-Key'], 'server-test-only');
  assert.ok(calls[0].init.headers['X-Goog-FieldMask']);
  const detail = await fetch(`${base}/places/details/real-place-id`);
  assert.equal((await detail.json()).formattedAddress, 'Provider Address');
});
test('unknown locations never get invented city names and Google failures have actionable errors', async () => {
  for (const [status, body, expected, pattern] of [
    [200, { status: 'ZERO_RESULTS' }, 404, /no named address/i],
    [200, { status: 'REQUEST_DENIED', error_message: 'key value must not be echoed' }, 503, /server Maps key/i],
    [429, { error: { status: 'RESOURCE_EXHAUSTED' } }, 429, /quota/i],
    [503, { error: { status: 'UNAVAILABLE' } }, 502, /temporarily unavailable/i]
  ] as const) {
    upstream = { status, body };
    const response = await fetch(`${base}/location/reverse-geocode?lat=0&lng=0`);
    const data = await response.json();
    assert.equal(response.status, expected); assert.match(data.error, pattern);
    assert.ok(!JSON.stringify(data).includes('Jalpaiguri')); assert.ok(!JSON.stringify(data).includes('key value'));
  }
  upstream = new Error('upstream timeout');
  assert.equal((await fetch(`${base}/places/details/valid-place`)).status, 502);
});
test('invalid coordinates and missing key fail explicitly; browser config cannot return the server key', async () => {
  for (const query of ['lat=NaN&lng=1', 'lat=1abc&lng=2', 'lat=&lng=2', 'lat=91&lng=2', 'lat=1&lng=181']) {
    assert.equal((await fetch(`${base}/location/reverse-geocode?${query}`)).status, 400);
  }
  assert.equal(apiKeyService.getPublicMapsKey(), 'browser-test-only');
  delete process.env.GOOGLE_MAPS_API_KEY;
  assert.equal((await fetch(`${base}/location/reverse-geocode?lat=0&lng=0`)).status, 503);
  assert.equal(apiKeyService.getGoogleMapsApiKey(), undefined);
  process.env.GOOGLE_MAPS_API_KEY = 'server-test-only';
});
test('GPS camera centers at zoom 17 once, permits manual pan, and recenters on simulation changes', () => {
  const gps = { lat: 26.527, lng: 88.725, locationSource: 'gps', accuracy: 12 };
  assert.deepEqual(initialLocationCamera(gps, null), { key: 'gps', center: { lat: 26.527, lng: 88.725 }, zoom: 17 });
  assert.equal(initialLocationCamera({ ...gps, lat: 26.528 }, 'gps'), null);
  const sim = { ...gps, locationSource: 'simulated' };
  assert.ok(initialLocationCamera(sim, 'gps'));
  assert.ok(initialLocationCamera({ ...sim, lat: 13.0827 }, cameraLocationKey(sim)));
  assert.equal(cameraLocationKey({ ...gps, locationSource: 'manual' }), null);
  assert.equal(initialLocationCamera(null, null), null);
});
test('startup gates outside, pending and permission failures before auth while inside GPS continues', () => {
  assert.equal(startupLocationGate('pending', 'detecting'), 'verifying');
  assert.equal(startupLocationGate('outside', 'found'), 'outside');
  assert.equal(startupLocationGate('outside', 'unavailable'), 'permission');
  assert.equal(startupLocationGate('outside', 'permission_denied'), 'permission');
  assert.equal(startupLocationGate('inside', 'found'), null);
});
test('simulation permits read-only map/search POSTs while blocking resident mutations', () => {
  assert.equal(isReadOnlyApiRequest('POST', '/api/places/search-text'), true);
  assert.equal(isReadOnlyApiRequest('POST', '/api/routes/compute'), true);
  assert.equal(isReadOnlyApiRequest('POST', '/api/places/generate-image'), false);
  assert.equal(isReadOnlyApiRequest('POST', '/api/emergency/sos'), false);
  assert.equal(isReadOnlyApiRequest('POST', '/api/notifications/dispatch'), false);
});
test('route camera padding adapts to compact inline and fullscreen viewports and clamps street zoom cleanly', () => {
  const compact = computeAdaptiveRoutePadding(360, 200);
  assert.ok(compact.top + compact.bottom < 200 * 0.5);
  assert.ok(compact.left + compact.right < 360 * 0.5);
  assert.ok(compact.top >= 12 && compact.left >= 12);

  const large = computeAdaptiveRoutePadding(1024, 720);
  assert.equal(large.top, 44);
  assert.equal(large.left, 44);

  const shortSpan = computePointsSpanMeters([
    { lat: 26.5228, lng: 88.7245 },
    { lat: 26.5232, lng: 88.7249 }
  ]);
  assert.ok(shortSpan > 40 && shortSpan < 100);
  assert.equal(clampRouteFitZoom(21, shortSpan), 18);

  assert.equal(clampRouteFitZoom(19.5, 600), 18.5);
  assert.equal(clampRouteFitZoom(14, 700), 16);
  assert.equal(clampRouteFitZoom(13.5, 4500), 13.5);
});

