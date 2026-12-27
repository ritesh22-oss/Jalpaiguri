import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locationDirectory, normalizeLocationQuery, searchLocationDirectory, nearbyDirectorySuggestions } from '../src/data/locationDirectory';
import { describeDeviceFix, isFreshDeviceFix, isValidLocationPoint } from '../src/services/locationSelection';
import type { DeviceAddress } from '../src/services/deviceAddress';
import { readableAddress, selectGeocodedAddress } from '../src/utils/placeAddress';
import { calculateHaversineDistance } from '../src/utils/serviceArea';

test('the seed retains all IDs, only shows public entries and keeps town and Sadar labels distinct', () => {
  assert.equal(locationDirectory.locations.length, 243);
  assert.equal(new Set(locationDirectory.locations.map(row => row.id)).size, 243);
  assert.equal(searchLocationDirectory('').length, 197);
  assert.ok(searchLocationDirectory('').every(row => row.showInManualDirectory && row.verificationStatus !== 'review_required'));
  assert.ok(locationDirectory.locations.every(row => !row.eligibleForAutomaticMatch && row.requiresRuntimeCoordinateResolution));
  for (const name of ['East Arabindanagar', 'West Arabindanagar', 'Arabindanagar', 'Deshbandhu Para', 'Deshbandhu Nagar', 'Silpasamiti Para']) {
    assert.equal(searchLocationDirectory(name)[0]?.displayName, name);
  }
  assert.ok(searchLocationDirectory('Arabinda GP').some(row => row.scope === 'sadar_fringe_or_block'));
  assert.equal(normalizeLocationQuery('  ＥＡＳＴ-Arabinda   Nagar '), 'east arabinda nagar');
  assert.equal(searchLocationDirectory('কদমতলা')[0]?.displayName, 'Kadamtala');
  assert.ok(nearbyDirectorySuggestions({ lat: 26.51339, lng: 88.72487, accuracyM: 10 }).every(row => row.geometryType === 'representative_osm_node'));
  assert.deepEqual(nearbyDirectorySuggestions({ lat: 26.51339, lng: 88.72487, accuracyM: 250 }), []);
});

test('typed v3 and v4 components give conservative address labels and conflicting area choices', () => {
  const fix = { lat: 26.52, lng: 88.72, accuracyM: 12, timestamp: 1_000_000 };
  const city = { long_name: 'Fixture City', types: ['locality'] };
  const road = { long_name: 'Fixture Road', types: ['route'] };
  const district = { long_name: 'Fixture District', types: ['administrative_area_level_2'] };
  const parse = (components: unknown[]) => selectGeocodedAddress([{ address_components: components }]);
  const report = (address: Partial<DeviceAddress>) => describeDeviceFix(fix, address as DeviceAddress);
  assert.equal(report(parse([city, district, road])!).point.name, 'Fixture Road, Fixture City');
  assert.equal(report(parse([road, district, city])!).point.name, 'Fixture Road, Fixture City');
  assert.equal(report(parse([city, district])!).point.name, 'Approximate location, Fixture City');
  assert.equal(describeDeviceFix(fix).point.name, 'Approximate device location');
  const areaRows = ['North Area', 'South Area'].map(longText => ({
    types: ['neighborhood'], addressComponents: [{ longText, types: ['neighborhood'] }, { longText: 'Fixture City', types: ['locality'] }],
  }));
  const precise = selectGeocodedAddress(areaRows.slice(0, 1), fix)!;
  assert.equal(report(precise).point.name, 'North Area, Fixture City');
  assert.equal(describeDeviceFix({ ...fix, accuracyM: 85 }, { ...precise, source: 'server' }).point.name, 'Near North Area, Fixture City');
  assert.equal(describeDeviceFix({ ...fix, accuracyM: 250 }, { ...precise, source: 'server' }).point.name, 'Approximate location, Fixture City');
  assert.deepEqual(report(selectGeocodedAddress(areaRows, fix)!).choices, ['North Area', 'South Area']);
  assert.equal(readableAddress('GPP3+9QM'), '');
  assert.equal(selectGeocodedAddress([]), undefined);
});

test('freshness, coordinates and straight-line distance handle invalid input', () => {
  assert.equal(isFreshDeviceFix({ lat: 0, lng: 0, accuracyM: 10, timestamp: 1000 }, 62000), false);
  assert.equal(isFreshDeviceFix({ lat: 0, lng: 0, accuracyM: 10, timestamp: 1000 }, 5000), true);
  assert.equal(isValidLocationPoint(0, 181), false);
  assert.equal(isValidLocationPoint(null as unknown as number, 0), false);
  assert.ok(Number.isNaN(calculateHaversineDistance(null as unknown as number, 0, 0, 0)));
  assert.ok(Math.abs(calculateHaversineDistance(0, 0, 0, 0.01) - 1.112) < 0.001);
});
