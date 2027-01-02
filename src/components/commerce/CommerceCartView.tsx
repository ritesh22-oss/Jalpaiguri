import React, { useState } from 'react';
import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useCart } from '../../context/CartContext';
import { formatPaise } from '../../utils/commercePricing';

const CartProductThumb: React.FC<{ name: string; photoUrl?: string; unit: string }> = ({ name, photoUrl, unit }) => {
  const [failed, setFailed] = useState(false);
  if (photoUrl && !failed) return <img src={photoUrl} alt={`${name} product`} onError={() => setFailed(true)} className="size-14 shrink-0 rounded-xl bg-slate-100 object-cover dark:bg-slate-700" />;
  return <div aria-label={`Image unavailable for ${name}`} className="grid size-14 shrink-0 place-items-center rounded-xl bg-slate-100 px-1 text-center text-[9px] font-semibold text-slate-500 dark:bg-slate-700 dark:text-slate-200"><span>Image unavailable</span><span className="sr-only">{unit}</span></div>;
};

export const CommerceCartView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { cart, itemCount, bill, updateQuantity, removeItem, clearCart } = useCart();
  const [confirmClear, setConfirmClear] = useState(false);

  if (!cart || itemCount === 0) {
    return <main className="min-h-full bg-[#F7F7F2] px-4 py-5 text-slate-900 dark:bg-[#071525] dark:text-white">
      <header className="mx-auto flex max-w-2xl items-center gap-3">
        <button type="button" onClick={goBack} aria-label="Back" className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white dark:border-white/15 dark:bg-white/5"><ArrowLeft size={18}/></button>
        <h1 className="text-xl font-extrabold">Your basket</h1>
      </header>
      <section className="mx-auto mt-12 max-w-sm rounded-2xl bg-white p-6 text-center shadow-sm dark:bg-[#102337]">
        <ShoppingBag className="mx-auto text-sky-600" size={34}/>
        <h2 className="mt-3 font-bold">Your basket is empty</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">Choose a shop and add products to see them here.</p>
        <button type="button" onClick={() => navigate('shop-marketplace')} className="mt-4 min-h-11 rounded-xl bg-sky-700 px-4 text-sm font-bold text-white">Browse shops</button>
      </section>
    </main>;
  }

  return <main className="min-h-full bg-[#F7F7F2] px-3 pb-28 pt-3 text-slate-900 dark:bg-[#071525] dark:text-white sm:px-5">
    <div className="mx-auto max-w-2xl space-y-3">
      <header className="flex items-center gap-3">
        <button type="button" onClick={goBack} aria-label="Back" className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white dark:border-white/15 dark:bg-white/5"><ArrowLeft size={18}/></button>
        <div className="min-w-0 flex-1"><h1 className="text-xl font-extrabold">Your basket</h1><p className="text-xs text-slate-500 dark:text-slate-300">{itemCount} items · {cart.storeName}</p></div>
        <button type="button" onClick={() => setConfirmClear(true)} className="min-h-10 px-2 text-xs font-semibold text-rose-700 dark:text-rose-300">Clear</button>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#102337]">
        <div className="border-b border-slate-100 pb-2 dark:border-white/10"><p className="text-sm font-bold">{cart.storeName}</p><p className="text-xs text-slate-500 dark:text-slate-300">One-store test order · {cart.isDemo ? 'Demo catalogue' : 'Merchant catalogue'}</p></div>
        <ul className="divide-y divide-slate-100 dark:divide-white/10">
          {cart.items.map(item => <li key={`${item.productId}-${item.customizationKey}`} className="flex items-center gap-3 py-3">
            <CartProductThumb name={item.name} photoUrl={item.photoUrl} unit={item.weightOrUnit} />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{item.name}</p>{item.brand && <p className="truncate text-[11px] text-slate-500 dark:text-slate-300">{item.brand}</p>}<p className="text-xs text-slate-500 dark:text-slate-300">{item.weightOrUnit} · {formatPaise(item.unitPricePaise)}</p>{item.customizations?.map(choice => <p className="text-[11px] text-sky-700 dark:text-sky-300" key={choice.groupId}>{choice.label}</p>)}</div>
            <span className="shrink-0 text-xs font-bold">{formatPaise(item.unitPricePaise * item.quantity)}</span>
            <div className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 px-1 dark:border-white/15">
              <button type="button" aria-label={`Decrease ${item.name}`} onClick={() => updateQuantity(item.productId, item.customizationKey, -1)} className="grid size-8 place-items-center"><Minus size={14}/></button>
              <span className="w-5 text-center text-xs font-bold">{item.quantity}</span>
              <button type="button" aria-label={`Increase ${item.name}`} disabled={item.quantity >= Math.min(item.stock, item.maxQtyPerOrder)} onClick={() => updateQuantity(item.productId, item.customizationKey, 1)} className="grid size-8 place-items-center disabled:opacity-40"><Plus size={14}/></button>
            </div>
            <button type="button" aria-label={`Remove ${item.name}`} onClick={() => removeItem(item.productId, item.customizationKey)} className="grid size-8 place-items-center text-slate-500 hover:text-rose-600"><Trash2 size={15}/></button>
          </li>)}
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#102337]">
        <h2 className="text-sm font-extrabold">Estimated bill</h2>
        <div className="mt-2 space-y-1.5 text-sm">
          <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-300">Items subtotal</span><strong>{formatPaise(bill.subtotalPaise)}</strong></p>
          <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-300">Delivery</span><strong>{bill.deliveryWaived ? 'FREE' : formatPaise(bill.deliveryChargePaise)}</strong></p>
          <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-300">Platform fee</span><strong>{formatPaise(bill.platformFeePaise)}</strong></p>
          <p className="flex justify-between border-t border-slate-100 pt-2 text-base dark:border-white/10"><strong>Estimated total</strong><strong>{formatPaise(bill.totalPayablePaise)}</strong></p>
        </div>
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">Final price, stock and fees are verified by the backend at checkout.</p>
      </section>
    </div>

    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-white/10 dark:bg-[#071525]/95">
      <div className="mx-auto flex max-w-2xl gap-2"><button type="button" onClick={goBack} className="min-h-12 flex-1 rounded-xl border border-slate-300 px-3 text-sm font-bold dark:border-white/20">Continue shopping</button><button type="button" onClick={() => navigate('commerce-checkout')} className="min-h-12 flex-[1.3] rounded-xl bg-sky-700 px-3 text-sm font-extrabold text-white">Proceed to checkout · {formatPaise(bill.totalPayablePaise)}</button></div>
    </div>

    {confirmClear && <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="clear-basket-title"><section className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-900 dark:bg-[#102337] dark:text-white"><h2 id="clear-basket-title" className="font-bold">Clear this basket?</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-300">All {itemCount} items from {cart.storeName} will be removed.</p><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setConfirmClear(false)} className="min-h-10 rounded-lg px-3 text-sm font-semibold">Keep items</button><button type="button" onClick={() => { clearCart(); setConfirmClear(false); }} className="min-h-10 rounded-lg bg-rose-700 px-3 text-sm font-bold text-white">Clear basket</button></div></section></div>}
  </main>;
};
