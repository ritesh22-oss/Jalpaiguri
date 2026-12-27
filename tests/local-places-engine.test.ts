import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, after } from 'node:test';
import { searchLocalPlaces, getOpenStreetMapDining, getOpenStreetMapHealthcare } from '../src/services/localPlacesEngine';
import { buildGoogleMapsDirectionsUrl } from '../src/utils/googleMapsUrls';

const originalFetch = globalThis.fetch;
before(async () => {
  const json = await readFile(new URL('../public/data/jalpaiguri-local-places.json', import.meta.url), 'utf8');
  globalThis.fetch = (async () => new Response(json, { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
});
after(() => { globalThis.fetch = originalFetch; });

test('regional OSM index returns authentic named dining records with distances and pages', async () => {
  const first = await searchLocalPlaces({ category: 'dining', center: { lat: 26.525, lng: 88.72 }, radiusKm: 3, limit: 10 });
  assert.ok(first.total > 10);
  assert.equal(first.offline, false);
  assert.equal(first.sourceAttribution, '© OpenStreetMap contributors (ODbL)');
  assert.ok(first.places.every((place) => place.id.startsWith('n') || place.id.startsWith('w') || place.id.startsWith('r')));
  assert.ok(first.places.every((place) => Number.isFinite(place.distanceKm) && (place.distanceKm || 0) <= 3));
  const next = await searchLocalPlaces({ category: 'dining', center: { lat: 26.525, lng: 88.72 }, radiusKm: 3, offset: 10, limit: 10 });
  assert.equal(new Set([...first.places, ...next.places].map((place) => place.id)).size, first.places.length + next.places.length);
});

test('OSM dining records remain unverified and contain no exported phone or email fields', async () => {
  const dining = await getOpenStreetMapDining();
  assert.ok(dining.length > 10);
  assert.ok(dining.every((place) => place.source === 'openstreetmap' && place.verificationStatus === 'needs_review' && place.isVerified === false));
  assert.ok(dining.every((place) => !place.phone && !place.ownerPhone));
});

test('medical discovery includes authentic OSM healthcare records and marks them pending review', async () => {
  const medical = await getOpenStreetMapHealthcare();
  assert.ok(medical.some((place) => place.type === 'pharmacy'));
  assert.ok(medical.some((place) => place.type === 'hospital' || place.type === 'private_clinic'));
  assert.ok(medical.every((place) => place.source.sourceType === 'openstreetmap' && place.isVerified === false && place.verificationStatus === 'pending_verification'));
  assert.ok(medical.every((place) => !place.phone && !place.emergencyPhone));
});

test('Google Maps directions URL uses coordinates and requires no platform API key', () => {
  assert.equal(buildGoogleMapsDirectionsUrl(26.525, 88.72), 'https://www.google.com/maps/dir/?api=1&destination=26.525%2C88.72');
  assert.throws(() => buildGoogleMapsDirectionsUrl(Number.NaN, 88.72), /valid destination coordinate/);
});
