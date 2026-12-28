import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_PRODUCTS, DEMO_STORES } from '../server/commerceDemoData';

test('the demo catalog has two explicitly marked shop and two food listings', () => {
  assert.equal(DEMO_STORES.length, 4);
  assert.equal(DEMO_STORES.filter(store => store.module === 'shop').length, 2);
  assert.equal(DEMO_STORES.filter(store => store.module === 'food').length, 2);
  for (const store of DEMO_STORES) {
    assert.equal(store.isDemo, true);
    assert.equal(store.publicListing, true);
    assert.equal(store.publicationStatus, 'published');
    assert.match(store.description, /Demo Store — Test Orders Only/);
    assert.ok(store.shelves.length > 0);
  }
});

test('all demo products have unique stable ids and map to a real shelf in their demo store', () => {
  const ids = new Set(DEMO_PRODUCTS.map(product => product.id));
  assert.equal(ids.size, DEMO_PRODUCTS.length);
  assert.ok(DEMO_PRODUCTS.length >= 70);
  for (const product of DEMO_PRODUCTS) {
    const store = DEMO_STORES.find(entry => entry.id === product.storeId);
    assert.ok(store, `missing store for ${product.id}`);
    assert.ok(store.shelves.some(shelf => shelf.id === product.shelfId), `missing shelf for ${product.id}`);
    assert.equal(product.isDemo, true);
    assert.equal(product.publicListing, true);
    assert.ok(product.stock > 0);
    assert.ok(product.pricePaise > 0);
  }
});

test('each demo store meets the requested catalog size and has its own environment', () => {
  const counts = new Map(DEMO_STORES.map(store => [store.id, DEMO_PRODUCTS.filter(product => product.storeId === store.id).length]));
  assert.equal(counts.get('demo_grocery_kadamtala'), 30);
  assert.equal(counts.get('demo_stationery_kadamtala'), 19);
  assert.equal(counts.get('demo_bakery_kadamtala'), 15);
  assert.equal(counts.get('demo_cafe_kadamtala'), 15);
  assert.equal(DEMO_STORES.find(store => store.id === 'demo_stationery_kadamtala')?.environmentType, 'stationery');
  assert.equal(DEMO_STORES.find(store => store.id === 'demo_bakery_kadamtala')?.environmentType, 'bakery');
  assert.equal(DEMO_STORES.find(store => store.id === 'demo_cafe_kadamtala')?.environmentType, 'restaurant');
});
