import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  Truck,
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLocation } from '../../context/LocationContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { formatPaise } from '../../utils/commercePricing';
import { commerceFetch, useCommerce, useDemoProducts } from '../../context/CommerceContext';
import type { BillBreakdown, OrderPaymentMethod, OrderRecord } from '../../types/commerce';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const CheckoutView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { firebaseUser, isLoading: authLoading, isAuthUnavailable } = useAuth();
  const { location } = useLocation();
  const commerce = useCommerce();
  const { cart, bill: tentativeBill, updateQuantity, removeItem, clearCart } = useCart();
  const inventory = useDemoProducts(cart?.storeId);
  const [address, setAddress] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>('cod');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quote, setQuote] = useState<{ bill: BillBreakdown; eta: string; onlinePayment: boolean } | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [retry, setRetry] = useState(0);
  const [paymentPendingOrderId, setPaymentPendingOrderId] = useState<string | null>(null);
  const [guestCartPreserved, setGuestCartPreserved] = useState(false);
  const bill = quote?.bill ?? tentativeBill;
  const currentStore = commerce.stores.find(store => store.id === cart?.storeId);

  useEffect(() => {
    if (!firebaseUser?.uid) { setPaymentPendingOrderId(null); return; }
    try { setPaymentPendingOrderId(localStorage.getItem(`myjpg_checkout_pending:${firebaseUser.uid}`)); }
    catch { setPaymentPendingOrderId(null); }
    try {
      if (sessionStorage.getItem('myjpg_guest_cart_preserved') === 'yes') {
        sessionStorage.removeItem('myjpg_guest_cart_preserved');
        setGuestCartPreserved(true);
      }
    } catch {}
  }, [firebaseUser?.uid]);

  useEffect(() => {
    setQuote(null);
    setQuoteError('');
    if (authLoading || isAuthUnavailable || !commerce.active || !cart) return;
    if (!commerce.demoOrderingAvailable) {
      setQuoteError('The bundled demo catalogue is browse-only while the backend is unavailable. Your cart stays saved.');
      return;
    }
    if (!firebaseUser || firebaseUser.isAnonymous) {
      setQuoteError('Sign in to place a demo test order. Browsing stays available as a guest.');
      return;
    }
    const controller = new AbortController();
    void commerceFetch<NonNullable<typeof quote>>('/api/commerce/pricing/quote', {
      storeId: cart.storeId, items: cart.items, coupon,
    }, 'POST', controller.signal).then(setQuote).catch(err => {
      if (!controller.signal.aborted) setQuoteError(err.message);
    });
    return () => controller.abort();
  }, [authLoading, isAuthUnavailable, cart, coupon, commerce.active, commerce.demoOrderingAvailable, currentStore?.isOpen, inventory.products, retry, firebaseUser?.uid]);

  const checkPaymentStatus = async (orderId: string) => {
    if (!firebaseUser) throw new Error('Sign in again to check this payment.');
    const result = await commerceFetch<{ order: OrderRecord }>(`/api/commerce/orders/${encodeURIComponent(orderId)}/tracking`);
    if (result.order.paymentStatus === 'paid') {
      try { localStorage.removeItem(`myjpg_checkout_pending:${firebaseUser.uid}`); } catch {}
      setPaymentPendingOrderId(null);
      clearCart();
      navigate('delivery-tracking', { orderId });
      return true;
    }
    setError('The backend still reports this payment as pending. Your basket is saved. Check again before retrying so you are not charged twice.');
    return false;
  };

  if (!cart || cart.items.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#071525] p-6 text-center text-white">
        <p className="text-lg font-extrabold">Your bag is empty</p>
        <p className="mt-1 text-sm text-slate-300">Explore MYJPG stores to add items.</p>
        <button
          type="button"
          onClick={goBack}
          className="mt-5 min-h-11 rounded-xl bg-sky-600 px-5 text-sm font-bold text-white"
        >
          Back to Store
        </button>
      </div>
    );
  }

  const placeOrder = async () => {
    setError(null);
    setSubmitting(true);
    try {
      if (paymentPendingOrderId) {
        await checkPaymentStatus(paymentPendingOrderId);
        return;
      }
      if (!commerce.demoOrderingAvailable) throw new Error('Demo checkout is unavailable while the backend connection is down. Your cart stays saved.');
      if (!quote || !address.trim()) throw new Error('Enter your delivery address and review the order total.');
      const { order } = await commerceFetch<{ order: OrderRecord }>('/api/commerce/orders', {
        storeId: cart.storeId, items: cart.items, paymentMethod, coupon, expectedTotalPaise: quote.bill.totalPayablePaise,
        deliveryAddress: { fullAddress: address, ...(location?.locality ? { locality: location.locality } : {}), lat: location?.lat, lng: location?.lng },
        idempotencyKey: `chk_${cart.updatedAt}`,
      });

      if (paymentMethod === 'pay_now' && order.paymentStatus !== 'paid') {
        const rzpData = await commerceFetch<{
          keyId: string; amountPaise: number; currency: string; orderNumber: string; razorpayOrderId: string;
        }>('/api/commerce/payments/razorpay/order', { orderId: order.id });

        const loaded = await loadRazorpayCheckoutScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay Checkout. Please check your connection.');
        }

        try { localStorage.setItem(`myjpg_checkout_pending:${firebaseUser!.uid}`, order.id); } catch {}
        setPaymentPendingOrderId(order.id);
        const paymentResult = await new Promise<{ paid: boolean; pending: boolean }>((resolve, reject) => {
          const rzp = new window.Razorpay!({
            key: rzpData.keyId,
            amount: rzpData.amountPaise,
            currency: rzpData.currency,
            name: 'MYJPG Commerce',
            description: `Order ${rzpData.orderNumber}`,
            order_id: rzpData.razorpayOrderId,
            theme: { color: '#0284C7' },
            handler: async (resp: Record<string, string>) => {
              try {
                const result = await commerceFetch<{ verified: boolean; pendingCapture?: boolean; order: OrderRecord }>(
                  '/api/commerce/payments/razorpay/verify', { ...resp, orderId: order.id });
                resolve({ paid: result.order?.paymentStatus === 'paid', pending: Boolean(result.pendingCapture) || result.order?.paymentStatus !== 'paid' });
              } catch (error) { reject(error); }
            },
            modal: {
              ondismiss: () => reject(new Error('Payment cancelled.')),
            },
          });
          rzp.open();
        });
        if (!paymentResult.paid) {
          setError('Razorpay has not confirmed a captured payment yet. Your basket is preserved; check payment status before trying again.');
          return;
        }
        try { localStorage.removeItem(`myjpg_checkout_pending:${firebaseUser!.uid}`); } catch {}
        setPaymentPendingOrderId(null);
      }

      clearCart();
      navigate('delivery-tracking', { orderId: order.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) return <div role="status" className="grid min-h-[60vh] place-items-center bg-[#071525] p-6 text-center text-white">Restoring your MYJPG session…</div>;

  return (
    <div className="min-h-screen bg-[#071525] pb-28 text-white">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-white/10 bg-[#071525]/95 px-4 py-3 backdrop-blur-md">
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="grid size-10 place-items-center rounded-xl border border-white/15 bg-white/5"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h1 className="text-lg font-extrabold">Checkout</h1>
          <p className="text-xs text-slate-400">{cart.storeName}</p>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <section className="space-y-2 rounded-2xl border border-white/10 bg-[#0D2136] p-4">
          <label className="flex items-center gap-2 text-sm font-bold" htmlFor="delivery-address"><MapPin className="size-4" />Delivery address</label>
          <textarea id="delivery-address" value={address} maxLength={300} placeholder="House number, street and landmark"
            onChange={event => setAddress(event.target.value)} className="min-h-20 w-full rounded-xl border border-white/20 bg-[#071525] p-2 text-sm"/>
          <p className="text-xs text-slate-300">{location?.locality || 'Enter the complete delivery address; serviceability must be confirmed.'}{quote?.eta && ` · Estimated delivery ${quote.eta}`}</p>
          <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setCoupon(couponInput.trim()); }}>
            <input value={couponInput} onChange={event => setCouponInput(event.target.value)} placeholder="Coupon code" aria-label="Coupon code"
              maxLength={30} className="min-w-0 flex-1 rounded-xl border border-white/20 bg-[#071525] p-2 text-sm"/>
            <button type="submit" className="min-h-11 rounded-xl bg-sky-800 px-4 text-sm font-bold">Apply</button>
          </form>
          {coupon && <button type="button" className="min-h-11 text-sm text-sky-300" onClick={() => { setCouponInput(''); setCoupon(''); }}>Remove coupon</button>}
        </section>

        {/* 2. Free Delivery Progress Indicator */}
        <section className="rounded-2xl border border-emerald-500/30 bg-emerald-950/35 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
            <Truck className="size-4 shrink-0" />
            {bill.deliveryWaived ? (
              <span>FREE delivery unlocked!</span>
            ) : (
              <span>Shop for {formatPaise(bill.amountToFreeDeliveryPaise)} more to get FREE delivery!</span>
            )}
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-emerald-950">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-300"
              style={{ width: `${bill.freeDeliveryProgressPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-emerald-200/75">
            Free delivery threshold: {formatPaise(bill.freeDeliveryThresholdPaise)} · Partner earnings are never waived.
          </p>
        </section>

        {/* 3. Order Items */}
        <section className="rounded-2xl border border-white/10 bg-[#0D2136] p-4 space-y-3">
          <h2 className="text-sm font-extrabold">Order items</h2>
          {cart.items.map((item) => (
            <div key={`${item.productId}-${item.customizationKey}`} className="flex items-center justify-between gap-3">
              {item.photoUrl ? <img src={item.photoUrl} alt={`${item.name} product`} className="size-12 shrink-0 rounded-lg bg-white object-cover" /> : <div aria-label={`Image unavailable for ${item.name}`} className="grid size-12 shrink-0 place-items-center rounded-lg bg-white/10 px-1 text-center text-[9px] text-slate-300">Image unavailable</div>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{item.name}</p>
                {item.brand && <p className="truncate text-[11px] text-slate-400">{item.brand}</p>}
                <p className="text-xs text-slate-400">
                  {item.weightOrUnit} · {formatPaise(item.unitPricePaise)} × {item.quantity}
                </p>
                {item.customizations?.map((c) => (
                  <p key={c.groupId} className="text-[11px] text-sky-300">{c.label}</p>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.productId, item.customizationKey, -1)}
                    className="grid size-8 place-items-center"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <span className="w-5 text-center text-xs font-bold">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.productId, item.customizationKey, 1)}
                    disabled={item.quantity >= Math.min(item.stock, item.maxQtyPerOrder)}
                    className="grid size-8 place-items-center disabled:opacity-40"
                    aria-label="Increase quantity"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.productId, item.customizationKey)}
                  aria-label="Remove item"
                  className="grid size-8 place-items-center text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </section>

        {/* 4. Bill Details */}
        <section className="rounded-2xl border border-white/10 bg-[#0D2136] p-4 space-y-2.5 text-sm">
          <h2 className="text-base font-extrabold">Bill details</h2>
          {!quote && <p className="rounded-lg bg-amber-950/60 p-2 text-xs text-amber-200">Shown totals are estimates until the backend returns an order quote. No order can be placed without a verified quote.</p>}
          <div className="flex justify-between text-slate-300">
            <span>{cart.isDemo ? 'Demo cart subtotal' : 'Item subtotal'}</span>
            <span className="font-semibold text-white">{formatPaise(bill.subtotalPaise)}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Delivery charge</span>
            <span className={bill.deliveryWaived ? 'font-bold text-emerald-400' : 'text-white'}>
              {bill.deliveryWaived ? 'FREE' : formatPaise(bill.deliveryChargePaise)}
            </span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Platform fee</span>
            <span className="text-white">{formatPaise(bill.platformFeePaise)}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Applicable GST</span>
            <span className="text-xs text-slate-300">
              {bill.additionalGstPaise > 0
                ? `+${formatPaise(bill.additionalGstPaise)} (incl. ${formatPaise(bill.includedGstPaise)})`
                : `Included (${formatPaise(bill.includedGstPaise)})`}
            </span>
          </div>
          <div className="my-2 border-t border-white/10 pt-3 flex justify-between text-base font-extrabold">
            <span>Total payable</span>
            <span>{formatPaise(bill.totalPayablePaise)}</span>
          </div>
        </section>

        {/* 5. Payment Method — Side-by-Side Cards */}
        <section className="space-y-3">
          <h2 className="text-base font-extrabold">Choose payment method</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!quote?.onlinePayment}
              onClick={() => setPaymentMethod('pay_now')}
              className={`relative flex flex-col items-center justify-center rounded-2xl border-2 p-4 text-center transition-all ${
                paymentMethod === 'pay_now'
                  ? 'border-sky-400 bg-gradient-to-b from-sky-900/70 to-[#0B2239] shadow-lg shadow-sky-900/40'
                  : 'border-white/15 bg-[#0D2136] hover:border-white/30'
              }`}
            >
              <Smartphone className={`size-6 ${paymentMethod === 'pay_now' ? 'text-sky-300' : 'text-slate-300'}`} />
              <span className="mt-2 text-sm font-extrabold">Pay Now</span>
              <span className="text-[11px] text-slate-300">UPI · Cards</span>
              <div className="mt-2.5">
                {paymentMethod === 'pay_now' ? (
                  <CheckCircle2 className="size-5 text-sky-400" />
                ) : (
                  <span className="block size-5 rounded-full bg-white/15" />
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMethod('cod')}
              className={`relative flex flex-col items-center justify-center rounded-2xl border-2 p-4 text-center transition-all ${
                paymentMethod === 'cod'
                  ? 'border-sky-400 bg-gradient-to-b from-sky-900/70 to-[#0B2239] shadow-lg shadow-sky-900/40'
                  : 'border-white/15 bg-[#0D2136] hover:border-white/30'
              }`}
            >
              <Banknote className={`size-6 ${paymentMethod === 'cod' ? 'text-emerald-300' : 'text-slate-300'}`} />
              <span className="mt-2 text-sm font-extrabold">Demo Cash on Delivery</span>
              <span className="text-[11px] text-slate-300">Test order only · no real dispatch</span>
              <div className="mt-2.5">
                {paymentMethod === 'cod' ? (
                  <CheckCircle2 className="size-5 text-sky-400" />
                ) : (
                  <span className="block size-5 rounded-full bg-white/15" />
                )}
              </div>
            </button>
          </div>
          <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="size-3.5 text-emerald-400 shrink-0" />
            All totals are recomputed on the backend in integer paise. Razorpay payments use Test Mode.
          </p>
        </section>

        {quoteError && <p role="alert" className="rounded-xl bg-rose-950 p-3 text-sm">{quoteError} <button type="button" onClick={() => setRetry(value => value + 1)} className="font-bold underline">Retry</button></p>}
        {!commerce.demoOrderingAvailable && <p role="status" className="rounded-xl bg-slate-800 p-3 text-sm text-slate-200">Demo ordering is currently disabled. You can browse listings and keep your cart for later.</p>}
        {isAuthUnavailable && <p role="alert" className="rounded-xl bg-amber-950 p-3 text-sm">Authentication is temporarily unavailable. Your basket is saved. Retry MYJPG after the connection returns.</p>}
        {guestCartPreserved && <p role="status" className="rounded-xl bg-sky-950 p-3 text-sm">Your existing account basket was kept. The separate guest basket remains saved on this device and was not merged or deleted.</p>}
        {commerce.active && !isAuthUnavailable && (!firebaseUser || firebaseUser.isAnonymous) && <button type="button" className="min-h-11 rounded-xl bg-sky-700 px-4 font-bold" onClick={() => { try { sessionStorage.setItem('myjpg_after_auth_route', 'commerce-checkout'); sessionStorage.setItem('myjpg_checkout_merge_guest_cart', 'yes'); } catch {} navigate('auth', { returnTo: 'commerce-checkout' }); }}>Sign in to place a test order</button>}
        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs font-semibold text-rose-200">
            {error}
          </div>
        )}
      </main>

      {/* Fixed Bottom CTA */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#071525]/95 p-3 backdrop-blur-md">
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            disabled={submitting || isAuthUnavailable || !quote || !commerce.active || !firebaseUser || firebaseUser.isAnonymous || address.trim().length < 8 || (paymentMethod === 'pay_now' && !quote.onlinePayment)}
            onClick={placeOrder}
            className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-base font-extrabold text-white shadow-lg disabled:opacity-60"
          >
            <CreditCard className="size-5" />
            {submitting
              ? 'Processing...'
              : paymentPendingOrderId
                ? `Check Payment Status · ${formatPaise(bill.totalPayablePaise)}`
              : paymentMethod === 'pay_now'
                ? `Pay ${formatPaise(bill.totalPayablePaise)}`
                : `Place COD Order · ${formatPaise(bill.totalPayablePaise)}`}
          </button>
        </div>
      </div>
    </div>
  );
};
