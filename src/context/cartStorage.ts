import type { MerchantCart } from '../types/commerce';

const VERSIONED_PREFIX = 'myjpg_commerce_cart_v2';
const LEGACY_KEY = 'myjpg_commerce_cart_v1';

export interface CartStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export function cartStorageKey(uid: string | null) {
  return `${VERSIONED_PREFIX}:${uid || 'guest'}`;
}

function validCart(raw: string | null): MerchantCart | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<MerchantCart>;
    if (!value || typeof value.storeId !== 'string' || typeof value.storeName !== 'string' ||
      !Array.isArray(value.items) || !Number.isFinite(value.updatedAt)) return null;
    if (!value.items.every(item => item && item.storeId === value.storeId && typeof item.productId === 'string' &&
      typeof item.quantity === 'number' && Number.isSafeInteger(item.quantity) && item.quantity > 0 &&
      Number.isSafeInteger(item.unitPricePaise) && item.unitPricePaise >= 0)) return null;
    return value as MerchantCart;
  } catch {
    return null;
  }
}

export function readScopedCart(uid: string | null, storage: CartStorage): MerchantCart | null {
  try {
    const scoped = validCart(storage.getItem(cartStorageKey(uid)));
    if (scoped || uid) return scoped;

    // The legacy key was global and had no user identity. Only migrate it to the
    // anonymous guest namespace; never attach it to a newly authenticated account.
    const legacy = validCart(storage.getItem(LEGACY_KEY));
    if (legacy) storage.setItem(cartStorageKey(null), JSON.stringify(legacy));
    storage.removeItem(LEGACY_KEY);
    return legacy;
  } catch {
    return null;
  }
}

export function writeScopedCart(uid: string | null, cart: MerchantCart | null, storage: CartStorage) {
  try {
    const key = cartStorageKey(uid);
    if (!cart || cart.items.length === 0) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(cart));
  } catch {
    // Storage can be disabled or full; the active in-memory cart remains usable.
  }
}

/** Merge policy for an explicit guest checkout sign-in: move the guest cart only when the
 * authenticated account has no basket. If both exist, preserve both and keep the account cart
 * active; the user must not silently lose either basket or see another account's data. */
export function adoptGuestCartAfterCheckout(uid: string, storage: CartStorage): { cart: MerchantCart | null; adopted: boolean; preservedGuest: boolean } {
  const accountKey = cartStorageKey(uid);
  const guestKey = cartStorageKey(null);
  const accountCart = validCart(storage.getItem(accountKey));
  const guestCart = validCart(storage.getItem(guestKey));
  if (accountCart) return { cart: accountCart, adopted: false, preservedGuest: Boolean(guestCart) };
  if (!guestCart) return { cart: null, adopted: false, preservedGuest: false };
  try {
    storage.setItem(accountKey, JSON.stringify(guestCart));
    storage.removeItem(guestKey);
    return { cart: guestCart, adopted: true, preservedGuest: false };
  } catch {
    return { cart: null, adopted: false, preservedGuest: true };
  }
}
