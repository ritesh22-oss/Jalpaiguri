import React from 'react';
import { Bookmark, Grid2X2, Search, ShoppingBag } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useCart } from '../../context/CartContext';
import type { ViewType } from '../../types';

const foodViews = new Set(['dining', 'dining-marketplace', 'restaurant-detail', 'dining-detail', 'smart-dining-search']);

export const MarketplaceBottomNav: React.FC = () => {
  const { currentView, navigate } = useNav();
  const { itemCount } = useCart();
  const food = foodViews.has(currentView);
  const listing: ViewType = food ? 'dining-marketplace' : 'shop-marketplace';
  const items = [
    { label: food ? 'Food' : 'Market', icon: Grid2X2, action: () => navigate(listing, { mode: 'list' }) },
    { label: 'Categories', icon: Grid2X2, action: () => {
      navigate(listing, { mode: 'list' });
      window.setTimeout(() => document.getElementById('marketplace-categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), currentView === listing ? 0 : 180);
    } },
    { label: food ? 'Favourites' : 'My Shops', icon: Bookmark, action: () => navigate(listing, { mode: 'saved' }) },
    { label: 'Search', icon: Search, action: () => {
      navigate(listing, { mode: 'list' });
      window.setTimeout(() => document.getElementById('marketplace-search')?.focus(), 180);
    } },
    { label: 'Basket', icon: ShoppingBag, badge: itemCount, action: () => navigate('commerce-cart') },
  ];

  return <nav aria-label="Marketplace" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/96 pb-[env(safe-area-inset-bottom)] shadow-[0_-5px_18px_rgba(15,23,42,.08)] dark:border-white/10 dark:bg-[#071525]/96">
    <div className="mx-auto grid h-[58px] max-w-xl grid-cols-5">
      {items.map(({ label, icon: Icon, badge, action }) => <button key={label} type="button" onClick={action} className="relative flex min-h-11 flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-200">
        <span className="relative"><Icon size={19}/>{badge ? <span className="absolute -right-2 -top-2 grid min-w-4 place-items-center rounded-full bg-emerald-700 px-1 text-[9px] text-white">{badge}</span> : null}</span>{label}
      </button>)}
    </div>
  </nav>;
};
