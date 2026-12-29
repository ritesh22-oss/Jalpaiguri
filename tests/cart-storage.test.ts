import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cartStorageKey, readScopedCart, writeScopedCart, type CartStorage } from '../src/context/cartStorage';
import { DEMO_PRODUCTS, DEMO_STORES } from '../server/commerceDemoData';
import type { MerchantCart } from '../src/types/commerce';

class MemoryStorage implements CartStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const product = DEMO_PRODUCTS[0];
const store = DEMO_STORES.find(item => item.id === product.storeId)!;
const cart: MerchantCart = {
  storeId: store.id, storeName: store.name, environmentType: store.environmentType, isDemo: true,
  updatedAt: 100, items: [{ productId: product.id, storeId: store.id, name: product.name,
    weightOrUnit: product.weightOrUnit, unitPricePaise: product.pricePaise, gstRateBps: product.gstRateBps,
    taxInclusive: product.taxInclusive, quantity: 1, maxQtyPerOrder: product.maxQtyPerOrder,
    stock: product.stock, primaryColor: product.primaryColor, accentColor: product.accentColor,
    packagingType: product.packagingType, customizationKey: 'default' }],
};

test('cart storage is scoped by UID and does not cross account boundaries', () => {
  const storage = new MemoryStorage();
  writeScopedCart('buyer-a', cart, storage);
  assert.equal(readScopedCart('buyer-a', storage)?.storeId, cart.storeId);
  assert.equal(readScopedCart('buyer-b', storage), null);
  assert.equal(cartStorageKey('buyer-a') === cartStorageKey('buyer-b'), false);
});

test('legacy global cart migrates into guest scope only', () => {
  const storage = new MemoryStorage();
  storage.setItem('myjpg_commerce_cart_v1', JSON.stringify(cart));
  assert.equal(readScopedCart('authenticated-user', storage), null);
  assert.equal(storage.getItem('myjpg_commerce_cart_v1') !== null, true);
  assert.equal(readScopedCart(null, storage)?.storeId, cart.storeId);
  assert.equal(storage.getItem('myjpg_commerce_cart_v1'), null);
});

test('malformed and cross-store cart records are rejected', () => {
  const storage = new MemoryStorage();
  storage.setItem(cartStorageKey('buyer-a'), JSON.stringify({ ...cart, items: [{ ...cart.items[0], storeId: 'another-store' }] }));
  assert.equal(readScopedCart('buyer-a', storage), null);
});
