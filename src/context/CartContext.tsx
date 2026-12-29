import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { adoptGuestCartAfterCheckout, readScopedCart, writeScopedCart } from './cartStorage';
import { calculateBill } from '../utils/commercePricing';
import {
  DEFAULT_PRICING_CONFIG,
  type BillBreakdown,
  type CartItem,
  type CommerceProduct,
  type CommerceStore,
  type MerchantCart,
  type SelectedCustomization,
} from '../types/commerce';

interface PendingConflict {
  store: CommerceStore;
  product: CommerceProduct;
  quantity: number;
  customizations?: SelectedCustomization[];
}

interface CartContextValue {
  cart: MerchantCart | null;
  itemCount: number;
  bill: BillBreakdown;
  addToCart: (store: CommerceStore, product: CommerceProduct, quantity?: number, customizations?: SelectedCustomization[]) => boolean;
  updateQuantity: (productId: string, customizationKey: string, delta: number) => void;
  removeItem: (productId: string, customizationKey: string) => void;
  clearCart: () => void;
  conflict: PendingConflict | null;
  resolveConflictReplace: () => void;
  resolveConflictKeepCurrent: () => void;
  getProductQuantity: (productId: string) => number;
}

const CartContext = createContext<CartContextValue | null>(null);

function makeCustomizationKey(customizations?: SelectedCustomization[]): string {
  if (!customizations || customizations.length === 0) return 'default';
  return customizations
    .map((c) => `${c.groupId}:${c.optionId || ''}:${(c.textValue || '').trim()}`)
    .sort()
    .join('|');
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, isLoading: authLoading } = useAuth();
  const uid = firebaseUser?.uid || null;
  const [cart, setCart] = useState<MerchantCart | null>(() => readScopedCart(null, localStorage));
  const [loadedOwner, setLoadedOwner] = useState<string | null>(null);
  const [conflict, setConflict] = useState<PendingConflict | null>(null);

  useEffect(() => {
    if (authLoading) return;
    let restored = readScopedCart(uid, localStorage);
    if (uid) {
      try {
        if (sessionStorage.getItem('myjpg_checkout_merge_guest_cart') === 'yes') {
          sessionStorage.removeItem('myjpg_checkout_merge_guest_cart');
          const adoption = adoptGuestCartAfterCheckout(uid, localStorage);
          restored = adoption.cart;
          if (adoption.preservedGuest) sessionStorage.setItem('myjpg_guest_cart_preserved', 'yes');
        }
      } catch { /* The account cart remains the safe default when storage is unavailable. */ }
    }
    setCart(restored);
    setLoadedOwner(uid);
    setConflict(null);
  }, [uid, authLoading]);

  useEffect(() => {
    if (authLoading || loadedOwner !== uid) return;
    writeScopedCart(uid, cart, localStorage);
  }, [cart, uid, loadedOwner, authLoading]);

  useEffect(() => {
    if (authLoading) return;
    const key = `myjpg_commerce_cart_v2:${uid || 'guest'}`;
    const syncStorage = (event: StorageEvent) => {
      if (event.key === key) setCart(readScopedCart(uid, localStorage));
    };
    window.addEventListener('storage', syncStorage);
    return () => window.removeEventListener('storage', syncStorage);
  }, [uid, authLoading]);

  const applyAdd = useCallback((
    current: MerchantCart | null,
    store: CommerceStore,
    product: CommerceProduct,
    quantity: number,
    customizations?: SelectedCustomization[]
  ): MerchantCart => {
    const key = makeCustomizationKey(customizations);
    const extraPaise = (customizations || []).reduce((sum, c) => sum + c.priceDeltaPaise, 0);
    const baseItems = current && current.storeId === store.id ? [...current.items] : [];
    const existingIdx = baseItems.findIndex((i) => i.productId === product.id && i.customizationKey === key);
    const otherQuantity = baseItems.reduce((sum, item, index) =>
      item.productId === product.id && index !== existingIdx ? sum + item.quantity : sum, 0);
    const cap = Math.min(product.maxQtyPerOrder, product.stock) - otherQuantity;
    if (cap < 1 && current) return current;

    if (existingIdx >= 0) {
      const nextQty = Math.min(cap, baseItems[existingIdx].quantity + quantity);
      baseItems[existingIdx] = { ...baseItems[existingIdx], quantity: Math.max(1, nextQty) };
    } else {
      const newItem: CartItem = {
        productId: product.id,
        storeId: store.id,
        name: product.name,
        ...(product.nameBengali ? { nameBengali: product.nameBengali } : {}),
        ...(product.brand ? { brand: product.brand } : {}),
        weightOrUnit: product.weightOrUnit,
        unitPricePaise: product.pricePaise + extraPaise,
        gstRateBps: product.gstRateBps,
        taxInclusive: product.taxInclusive,
        quantity: Math.max(1, Math.min(cap, quantity)),
        maxQtyPerOrder: product.maxQtyPerOrder,
        stock: product.stock,
        ...(product.photoUrl ? { photoUrl: product.photoUrl } : {}),
        primaryColor: product.primaryColor,
        accentColor: product.accentColor,
        packagingType: product.packagingType,
        ...(customizations && customizations.length > 0 ? { customizations } : {}),
        customizationKey: key,
      };
      baseItems.push(newItem);
    }

    return {
      storeId: store.id,
      storeName: store.name,
      ...(store.nameBengali ? { storeNameBengali: store.nameBengali } : {}),
      environmentType: store.environmentType,
      ...(store.isDemo ? { isDemo: true } : {}),
      items: baseItems,
      updatedAt: Date.now(),
    };
  }, []);

  const addToCart = useCallback((
    store: CommerceStore,
    product: CommerceProduct,
    quantity = 1,
    customizations?: SelectedCustomization[]
  ): boolean => {
    if (!store.isOpen || !product.available || product.stock <= 0 || product.isRegulated || product.requiresPrescription) {
      return false;
    }
    if (cart && cart.items.length > 0 && cart.storeId !== store.id) {
      setConflict({ store, product, quantity, customizations });
      return false;
    }
    const inCart = cart?.items.filter(item => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0) ?? 0;
    if (inCart + quantity > Math.min(product.stock, product.maxQtyPerOrder)) return false;
    setCart((prev) => applyAdd(prev, store, product, quantity, customizations));
    return true;
  }, [cart, applyAdd]);

  const resolveConflictReplace = useCallback(() => {
    if (!conflict) return;
    setCart(applyAdd(null, conflict.store, conflict.product, conflict.quantity, conflict.customizations));
    setConflict(null);
  }, [conflict, applyAdd]);

  const resolveConflictKeepCurrent = useCallback(() => {
    setConflict(null);
  }, []);

  const updateQuantity = useCallback((productId: string, customizationKey: string, delta: number) => {
    setCart((prev) => {
      if (!prev) return null;
      const nextItems = prev.items
        .map((item) => {
          if (item.productId !== productId || item.customizationKey !== customizationKey) return item;
          const otherQuantity = prev.items.reduce((total, other) =>
            other.productId === item.productId && other.customizationKey !== item.customizationKey ? total + other.quantity : total, 0);
          const cap = Math.min(item.maxQtyPerOrder, item.stock) - otherQuantity;
          const qty = Math.min(cap, item.quantity + delta);
          return qty <= 0 ? null : { ...item, quantity: qty };
        })
        .filter(Boolean) as CartItem[];
      return nextItems.length === 0 ? null : { ...prev, items: nextItems, updatedAt: Date.now() };
    });
  }, []);

  const removeItem = useCallback((productId: string, customizationKey: string) => {
    setCart((prev) => {
      if (!prev) return null;
      const nextItems = prev.items.filter((i) => !(i.productId === productId && i.customizationKey === customizationKey));
      return nextItems.length === 0 ? null : { ...prev, items: nextItems, updatedAt: Date.now() };
    });
  }, []);

  const clearCart = useCallback(() => setCart(null), []);

  const itemCount = useMemo(
    () => (cart?.items || []).reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const bill = useMemo(
    () => calculateBill(cart?.items || [], DEFAULT_PRICING_CONFIG),
    [cart]
  );

  const getProductQuantity = useCallback(
    (productId: string) =>
      (cart?.items || [])
        .filter((i) => i.productId === productId)
        .reduce((sum, i) => sum + i.quantity, 0),
    [cart]
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        itemCount,
        bill,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        conflict,
        resolveConflictReplace,
        resolveConflictKeepCurrent,
        getProductQuantity,
      }}
    >
      {children}
      {/* Single-merchant cart replacement confirmation modal */}
      {conflict && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-conflict-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-cyan-500/30 bg-[#0B1E33] p-5 text-white shadow-2xl">
            <h3 id="cart-conflict-title" className="text-lg font-extrabold">
              Replace existing cart?
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              Your cart currently has items from <span className="font-semibold text-white">{cart?.storeName}</span>.
              To keep delivery and inventory accurate, each order supports one store.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={resolveConflictKeepCurrent}
                className="min-h-11 flex-1 rounded-xl border border-white/20 px-4 text-sm font-semibold text-slate-200 hover:bg-white/10"
              >
                Keep Current
              </button>
              <button
                type="button"
                onClick={resolveConflictReplace}
                className="min-h-11 flex-1 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white hover:bg-sky-500"
              >
                Start New Cart
              </button>
            </div>
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
};

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
