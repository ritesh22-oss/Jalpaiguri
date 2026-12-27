import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressCell, readableAddress, selectGeocodedAddress } from '../src/utils/placeAddress';
import { hasProviderFoodType } from '../src/utils/foodIdentity';
import { calculateHaversineDistance, formatDistanceString } from '../src/utils/serviceArea';
import { placeMarkerStyle } from '../src/components/map/placeMarkerStyle';

const part = (type: string, longText: string) => ({ types: [type], longText });
const origin = { lat: 26.52, lng: 88.72 };

test('specific nearby reverse-geocode result wins without borrowing an unrelated locality', () => {
  const broad = { formattedAddress: 'Area B', addressComponents: [part('neighborhood', 'Area B')] };
  const exact = {
    formattedAddress: '18 Example Road, Area A', granularity: 'ROOFTOP',
    location: { latitude: origin.lat, longitude: origin.lng },
    addressComponents: [part('street_number', '18'), part('route', 'Example Road'), part('sublocality_level_2', 'Area A')],
  };
  const parsed = selectGeocodedAddress([broad, exact], origin);
  assert.equal(parsed?.houseNumber, '18');
  assert.equal(parsed?.neighbourhood, 'Area A');
  assert.equal(parsed?.city, '');
  assert.equal(selectGeocodedAddress([broad, { ...exact, partial_match: true }], origin)?.name, 'Area B');
  assert.equal(selectGeocodedAddress([broad, { ...exact, location: { latitude: 26.53, longitude: 88.73 } }], origin)?.name, 'Area B');
});

test('Plus Codes are removed without changing Bengali or street text', () => {
  assert.equal(readableAddress('GPP3+9QM, জলপাইগুড়ি'), 'জলপাইগুড়ি');
  assert.equal(readableAddress('7MVFJPPP+7V'), '');
  assert.equal(readableAddress('18 Example Road'), '18 Example Road');
  assert.notEqual(addressCell(26.5201, 88.7201), addressCell(26.5202, 88.7202));
});

test('confirmed food type is required and named banks only get branding in banking categories', () => {
  assert.equal(hasProviderFoodType('school', ['establishment', 'food']), false);
  assert.equal(hasProviderFoodType('indian_restaurant', ['food']), true);
  assert.equal(hasProviderFoodType(undefined, ['establishment']), false);
  assert.equal(placeMarkerStyle('ATM', 'SBI ATM').brand, 'SBI');
  assert.equal(placeMarkerStyle('Shop', 'SBI Gifts').brand, undefined);
  assert.equal(placeMarkerStyle('ATM', 'SBIK ATM').brand, undefined);
});

test('distance checks work at zero, under 100 metres, multiple kilometres and invalid coordinates', () => {
  assert.equal(calculateHaversineDistance(0, 0, 0, 0), 0);
  assert.equal(formatDistanceString(calculateHaversineDistance(0, 0, 0.00076, 0)), '85 m');
  assert.equal(formatDistanceString(calculateHaversineDistance(0, 0, 0.0225, 0)), '2.5 km');
  assert.ok(Number.isNaN(calculateHaversineDistance(91, 0, 0, 0)));
});
