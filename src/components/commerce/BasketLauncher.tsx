import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useCart } from '../../context/CartContext';
import { formatPaise } from '../../utils/commercePricing';

export const BasketLauncher: React.FC<{ aboveBottomNav: boolean }> = ({ aboveBottomNav }) => {
  const { currentView, navigate } = useNav();
  const { itemCount, bill } = useCart();
  if (!itemCount || ['virtual-store', 'commerce-cart', 'commerce-checkout', 'delivery-tracking'].includes(currentView)) return null;
  return <button type="button" onClick={() => navigate('commerce-cart')} aria-label={`Open basket, ${itemCount} items, subtotal ${formatPaise(bill.subtotalPaise)}`}
    className={`fixed right-3 z-40 flex min-h-12 items-center gap-2 rounded-2xl bg-emerald-700 px-4 text-sm font-extrabold text-white shadow-xl shadow-emerald-950/25 ring-1 ring-white/20 ${aboveBottomNav ? 'bottom-[calc(5rem+env(safe-area-inset-bottom))]' : 'bottom-[max(1rem,env(safe-area-inset-bottom))]'}`}>
    <span className="relative grid size-7 place-items-center"><ShoppingBag size={19}/><span className="absolute -right-2 -top-2 grid min-w-5 place-items-center rounded-full bg-white px-1 text-[10px] font-black text-emerald-800">{itemCount}</span></span>
    <span>Basket</span><span className="text-emerald-100">· {formatPaise(bill.subtotalPaise)}</span>
  </button>;
};
