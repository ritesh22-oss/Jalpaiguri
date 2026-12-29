import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canExploreAsGuest, canExploreCommerceAsGuest } from '../src/utils/guestAccess';

test('guests can browse a store and basket but cannot access order tracking', () => {
  for (const route of ['shop-detail', 'business-detail', 'restaurant-detail', 'virtual-store', 'commerce-cart', 'commerce-checkout'] as const) {
    assert.equal(canExploreAsGuest(route, true), true, `${route} should be guest-accessible`);
  }
  assert.equal(canExploreAsGuest('delivery-tracking', true), false);
  assert.equal(canExploreAsGuest('commerce-checkout', false), false);
  assert.equal(canExploreCommerceAsGuest('commerce-checkout'), true);
  assert.equal(canExploreCommerceAsGuest('profile'), false);
});
