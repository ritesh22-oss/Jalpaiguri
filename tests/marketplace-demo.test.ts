import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_STORES } from '../server/commerceDemoData';
import { projectDemoStore } from '../server/marketplaceDemo';

test('enabled demo stores project into real marketplace listing categories with explicit test labels', () => {
  const listings = DEMO_STORES.map(projectDemoStore);
  assert.deepEqual(listings.map(listing => listing?.name), [
    'MYJPG Fresh Mart', 'MYJPG Bakehouse', 'MYJPG Stationery Hub', 'MYJPG Café & Kitchen',
  ]);
  assert.deepEqual(listings.map(listing => listing?.category), [
    'Grocery', 'Bakeries', 'Books & Stationery', 'Restaurants',
  ]);
  for (const listing of listings) {
    assert.ok(listing);
    assert.equal(listing.isDemo, true);
    assert.equal(listing.expiresAt, null);
    assert.match(listing.description || '', /Demo Store — Test Orders Only/);
    assert.ok(listing.search.includes(listing.name.toLocaleLowerCase('en-IN').split(' ')[1]));
    assert.ok(listing.products);
  }
});

test('a demo store is not published by the marketplace projection when any eligibility flag is absent', () => {
  const store = DEMO_STORES[0];
  assert.equal(projectDemoStore({ ...store, publicListing: false }), null);
  assert.equal(projectDemoStore({ ...store, isApproved: false }), null);
  assert.equal(projectDemoStore({ ...store, publicationStatus: 'hidden' }), null);
  assert.equal(projectDemoStore({ ...store, isDemo: false }), null);
});
