import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeAndDedupeRestaurants } from '../src/utils/diningDiscoveryClient';

test('citywide dining records without coordinates remain browsable without a fabricated distance', () => {
  const listing = {
    id: 'verified-citywide-1',
    name: 'Verified Citywide Café',
    category: 'Cafés & Coffee Shops',
    categories: ['Cafés & Coffee Shops'],
    cuisineTypes: [],
    description: '',
    locality: 'Jalpaiguri',
    address: 'Jalpaiguri',
    pincode: '',
    isVerified: true,
    status: 'verified',
    rating: 0,
    reviewCount: 0,
  } as any;

  const results = mergeAndDedupeRestaurants([listing], [], 26.5228, 88.7245);
  assert.equal(results.length, 1);
  assert.equal(results[0].name, listing.name);
  assert.equal(results[0].distanceKm, undefined);
  assert.equal(results[0].distanceText, undefined);
});

test('coordinate-bearing dining records are ranked by their real coordinates', () => {
  const listing = {
    id: 'verified-nearby-1',
    name: 'Verified Nearby Restaurant',
    category: 'Restaurants',
    categories: ['Restaurants'],
    cuisineTypes: [],
    description: '',
    locality: 'Jalpaiguri',
    address: 'Jalpaiguri',
    pincode: '',
    lat: 26.5228,
    lng: 88.7245,
    isVerified: true,
    status: 'verified',
    rating: 0,
    reviewCount: 0,
  } as any;

  const results = mergeAndDedupeRestaurants([listing], [], 26.5228, 88.7245);
  assert.equal(results.length, 1);
  assert.equal(results[0].distanceKm, 0);
  assert.equal(results[0].distanceText, '0 m');
});
