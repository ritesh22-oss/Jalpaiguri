import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Box,
  ChevronLeft,
  ChevronRight,
  List,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useCart } from '../../context/CartContext';
import { formatPaise } from '../../utils/commercePricing';
import { useCommerce, useDemoProducts } from '../../context/CommerceContext';
import type { CommerceProduct, SelectedCustomization } from '../../types/commerce';

const LazyVirtualStore3D = lazy(() =>
  import('./VirtualStore3D').then((m) => ({ default: m.VirtualStore3D }))
);

export const StoreExperienceView: React.FC = () => {
  const { goBack, navigate, activeParams } = useNav();
  const { isBengali } = useLanguage();
  const { cart, itemCount, bill, addToCart, updateQuantity, getProductQuantity } = useCart();

  const storeId = typeof activeParams?.storeId === 'string' ? activeParams.storeId : undefined;
  const commerce = useCommerce();
  const store = commerce.stores.find(entry => entry.id === storeId);
  const inventory = useDemoProducts(store?.id);
  const { products, nextCursor, loadingMore, loadMore } = inventory;
  const loading = !commerce.ready || (commerce.active && !commerce.catalogReady && !commerce.catalogError) || Boolean(store && !inventory.ready && !inventory.error);
  const error = commerce.catalogError || inventory.error;
  const [viewMode, setViewMode] = useState<'3d' | 'list'>('list');
  const [activeShelfIndex, setActiveShelfIndex] = useState(0);
  const [shelfPage, setShelfPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedProduct = products.find(product => product.id === selectedId);
  const [searchQuery, setSearchQuery] = useState('');
  const [customizationChoices, setCustomizationChoices] = useState<Record<string, { optionId?: string; text?: string }>>({});
  const [detailQty, setDetailQty] = useState(1);
  const [notice, setNotice] = useState('');
  const basketButtonRef = React.useRef<HTMLButtonElement>(null);
  const [flyItem, setFlyItem] = useState<{ id: number; label: string; color: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const [flyActive, setFlyActive] = useState(false);

  const animateProductToBasket = (product: CommerceProduct, source: HTMLElement) => {
    const targetElement = basketButtonRef.current;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !targetElement) return;
    const start = source.getBoundingClientRect();
    const target = targetElement.getBoundingClientRect();
    const startX = start.left + start.width / 2;
    const startY = start.top + start.height / 2;
    setFlyItem({ id: Date.now(), label: product.name, color: product.primaryColor, x: startX - 24, y: startY - 24,
      dx: target.left + target.width / 2 - startX, dy: target.top + target.height / 2 - startY });
    setFlyActive(false);
    requestAnimationFrame(() => setFlyActive(true));
    window.setTimeout(() => { setFlyItem(null); setFlyActive(false); }, 500);
  };

  useEffect(() => {
    if (notice) {
      const timer = window.setTimeout(() => setNotice(''), 1800);
      return () => window.clearTimeout(timer);
    }
  }, [notice]);

  const shelves = useMemo(() => {
    if (!store) return [];
    return [...store.shelves].sort((a, b) => a.order - b.order);
  }, [store]);

  const activeShelf = shelves[activeShelfIndex] || null;
  const activeShelfProducts = useMemo(() => activeShelf
    ? products.filter(product => product.shelfId === activeShelf.id).sort((a, b) => a.shelfSlot - b.shelfSlot)
    : [], [activeShelf, products]);
  const shelfPageSize = 12;
  const visibleShelfProducts = activeShelfProducts.slice(shelfPage * shelfPageSize, (shelfPage + 1) * shelfPageSize);

  useEffect(() => setShelfPage(0), [activeShelfIndex]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.nameBengali || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  // Search automatically glides the 3D camera to the matching shelf
  useEffect(() => {
    if (!searchQuery.trim() || filteredProducts.length === 0 || shelves.length === 0) return;
    const matchShelfIdx = shelves.findIndex((s) => s.id === filteredProducts[0].shelfId);
    if (matchShelfIdx >= 0 && matchShelfIdx !== activeShelfIndex) {
      setActiveShelfIndex(matchShelfIdx);
    }
  }, [searchQuery, filteredProducts, shelves]);

  const openProductDetail = useCallback((product: CommerceProduct) => {
    setSelectedId(product.id);
    setDetailQty(1);
    const defaults: Record<string, { optionId?: string; text?: string }> = {};
    product.customizations?.forEach((g) => {
      if (g.type === 'single' && g.options?.[0]) {
        defaults[g.id] = { optionId: g.options[0].id };
      }
    });
    setCustomizationChoices(defaults);
  }, []);
  const useListView = useCallback(() => setViewMode('list'), []);

  const handleAddSelectedProduct = (source?: HTMLElement) => {
    if (!store?.isOpen || !selectedProduct) return;
    const customizations: SelectedCustomization[] = [];
    selectedProduct.customizations?.forEach((g) => {
      const choice = customizationChoices[g.id];
      if (g.type === 'single' && g.options) {
        const opt = g.options.find((o) => o.id === choice?.optionId) || g.options[0];
        if (opt) {
          customizations.push({
            groupId: g.id,
            optionId: opt.id,
            label: `${g.label}: ${opt.label}`,
            priceDeltaPaise: opt.priceDeltaPaise,
          });
        }
      } else if (g.type === 'text' && choice?.text?.trim()) {
        customizations.push({
          groupId: g.id,
          label: `${g.label}: ${choice.text.trim()}`,
          textValue: choice.text.trim(),
          priceDeltaPaise: 0,
        });
      }
    });
    const added = addToCart(store, selectedProduct, detailQty, customizations);
    if (added) { if (source) animateProductToBasket(selectedProduct, source); setSelectedId(null); setNotice(`${selectedProduct.name} added to your basket`); }
    else setNotice('Could not add this item. Check store availability, stock or the current basket.');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F2] p-4 text-slate-900 dark:bg-[#071525] dark:text-white">
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="h-12 w-48 rounded-xl bg-white/10 motion-safe:animate-pulse" />
          <div className="h-[420px] w-full rounded-2xl bg-white/10 motion-safe:animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !store) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F7F2] p-6 text-center text-slate-900 dark:bg-[#071525] dark:text-white">
        <p className="text-lg font-bold">Unable to open store</p>
        <p className="mt-1 text-sm text-slate-300">{error || 'Enable authorized Commerce Testing to open this store.'}</p>
        <button
          type="button"
          onClick={goBack}
          className="mt-5 min-h-11 rounded-xl bg-sky-600 px-5 text-sm font-bold text-white"
        >
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F2] text-slate-900 dark:bg-[#071525] dark:text-white">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-[#F7F7F2]/95 px-3 py-2.5 text-slate-900 backdrop-blur-md dark:border-white/10 dark:bg-[#071525]/95 dark:text-white">
        <div className="mx-auto flex max-w-5xl items-center gap-2.5">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/10"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-extrabold">
                {isBengali && store.nameBengali ? store.nameBengali : store.name}
              </h1>
              {store.isDemo && (
                <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                  Demo Store — Test Orders Only
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-300">
              {store.locality} · {store.isOpen ? store.estimatedDeliveryMinutes : 'Closed'}
            </p>
          </div>
          <div className="flex shrink-0 rounded-xl border border-white/15 bg-white/5 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              aria-label="3D Store View"
              className={`flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition-colors ${
                viewMode === '3d' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Box className="size-3.5" />
              3D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Accessible List View"
              className={`flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition-colors ${
                viewMode === 'list' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <List className="size-3.5" />
              List
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="mx-auto mt-2 max-w-5xl">
          <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 dark:border-white/15 dark:bg-[#0D2136]">
            <Search className="size-4 text-sky-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isBengali ? 'পণ্য খুঁজুন (যেমন: চাল, কেক, তেল)...' : 'Search shelves (e.g. rice, cake, oil)...'}
              className="min-h-10 flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-white"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                <X className="size-4 text-slate-400" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {viewMode === '3d' && store.supports3D ? (
        <div className="relative flex flex-1 flex-col">
          {/* Interactive 3D Canvas */}
          <div className="relative h-[56vh] min-h-[360px] w-full flex-1 bg-[#EAE5D9] dark:bg-[#081728]">
            <Suspense
              fallback={
                <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-300">
                  <Box className="size-8 animate-pulse text-sky-400" />
                  <span className="text-sm font-semibold">Loading 3D {store.environmentType}...</span>
                </div>
              }
            >
              <LazyVirtualStore3D
                store={store}
                products={products}
                activeShelfIndex={activeShelfIndex}
                selectedProductId={selectedProduct?.id || null}
                onSelectShelf={setActiveShelfIndex}
                onSelectProduct={openProductDetail}
                onWebGLUnavailable={useListView}
                isBengali={isBengali}
              />
            </Suspense>

            {/* Prev / Next Shelf Navigation Arrows */}
            {shelves.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous shelf"
                  disabled={activeShelfIndex <= 0}
                  onClick={() => setActiveShelfIndex((i) => Math.max(0, i - 1))}
                  className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-slate-950/75 text-white backdrop-blur-sm disabled:opacity-30"
                >
                  <ChevronLeft className="size-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next shelf"
                  disabled={activeShelfIndex >= shelves.length - 1}
                  onClick={() => setActiveShelfIndex((i) => Math.min(shelves.length - 1, i + 1))}
                  className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-slate-950/75 text-white backdrop-blur-sm disabled:opacity-30"
                >
                  <ChevronRight className="size-5" />
                </button>
              </>
            )}

            {/* Helper Badge */}
            <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full border border-white/15 bg-slate-950/70 px-3 py-1 text-[11px] font-medium text-sky-200 backdrop-blur-sm">
              {store.environmentType === 'bakery'
                ? 'Tap cakes & pastries through glass · Swipe shelves'
                : 'Swipe left/right for shelves · Tap any item'}
            </div>
          </div>

          {/* Shelf Navigation Pills + Active Shelf Tray */}
          <div className="border-t border-slate-200 bg-[#F2EFE7] px-3 py-3 pb-24 dark:border-white/10 dark:bg-[#0A1B2E]">
            <div className="mx-auto max-w-5xl space-y-3">
              <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {shelves.map((shelf, idx) => (
                  <button
                    key={shelf.id}
                    type="button"
                    onClick={() => setActiveShelfIndex(idx)}
                    className={`min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-bold transition-colors ${
                      idx === activeShelfIndex
                        ? 'border-sky-400 bg-sky-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                    }`}
                  >
                    {isBengali ? shelf.labelBn : shelf.label}
                  </button>
                ))}
              </div>

              {activeShelf && <section aria-label={`${activeShelf.label} shelf product labels`} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">Shelf labels · {activeShelfProducts.length} products · select ADD to update your basket</p>
                  {activeShelfProducts.length > shelfPageSize && <div className="flex items-center gap-1">
                    <button type="button" disabled={shelfPage === 0} onClick={() => setShelfPage(page => Math.max(0, page - 1))} aria-label="Previous shelf products" className="grid size-8 place-items-center rounded-lg border border-slate-300 text-xs disabled:opacity-40 dark:border-white/15">‹</button>
                    <span className="text-[10px] text-slate-500">{shelfPage + 1}/{Math.ceil(activeShelfProducts.length / shelfPageSize)}</span>
                    <button type="button" disabled={(shelfPage + 1) * shelfPageSize >= activeShelfProducts.length} onClick={() => setShelfPage(page => page + 1)} aria-label="Next shelf products" className="grid size-8 place-items-center rounded-lg border border-slate-300 text-xs disabled:opacity-40 dark:border-white/15">›</button>
                  </div>}
                </div>
                <div className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
                  {visibleShelfProducts.map(product => {
                    const inCart = getProductQuantity(product.id);
                    return <article key={product.id} className="w-[148px] shrink-0 snap-start rounded-xl border border-slate-200 bg-white p-2 text-slate-900 dark:border-white/10 dark:bg-[#F6F4EE]">
                      <p className="line-clamp-2 min-h-8 text-xs font-bold" title={product.name}>{isBengali && product.nameBengali ? product.nameBengali : product.name}</p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">{product.weightOrUnit}</p>
                      <p className="mt-1 text-sm font-extrabold">{formatPaise(product.pricePaise)}</p>
                      {inCart > 0 && !product.customizations?.length ? <div className="mt-1 flex h-9 items-center justify-between rounded-lg border border-emerald-700 px-1 text-emerald-800">
                        <button type="button" onClick={() => updateQuantity(product.id, 'default', -1)} aria-label={`Decrease ${product.name}`} className="grid size-8 place-items-center"><Minus size={14}/></button>
                        <span className="text-xs font-extrabold">{inCart}</span>
                        <button type="button" disabled={inCart >= Math.min(product.stock, product.maxQtyPerOrder)} onClick={event => { if (addToCart(store, product)) animateProductToBasket(product, event.currentTarget); }} aria-label={`Increase ${product.name}`} className="grid size-8 place-items-center disabled:opacity-40"><Plus size={14}/></button>
                      </div> : <button type="button" disabled={!store.isOpen || !product.available || product.stock < 1} onClick={event => {
                        if (product.customizations?.length) openProductDetail(product);
                        else if (addToCart(store, product)) { animateProductToBasket(product, event.currentTarget); setNotice(`${product.name} added to your basket`); }
                        else setNotice('Could not add item. Check stock or current basket.');
                      }} aria-label={`Add ${product.name}`} className="mt-1 min-h-9 w-full rounded-lg bg-emerald-700 text-xs font-extrabold text-white disabled:opacity-40">{product.customizations?.length ? 'OPTIONS' : 'ADD'}</button>}
                    </article>;
                  })}
                </div>
              </section>}
              {nextCursor && <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 disabled:opacity-50 dark:border-white/20 dark:text-white">{loadingMore ? 'Loading catalogue…' : 'Load more products'}</button>}
            </div>
          </div>
        </div>
      ) : (
        /* Accessible List View Fallback */
        <main className="mx-auto w-full max-w-5xl flex-1 space-y-3 p-4 pb-28">
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredProducts.map((product) => {
              const qty = getProductQuantity(product.id);
              return (
                <div
                  key={product.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-slate-900 dark:border-white/10 dark:bg-[#102337] dark:text-white"
                >
                  <div
                    className="grid size-16 shrink-0 place-items-center rounded-xl text-xs font-extrabold text-white"
                    style={{ backgroundColor: product.primaryColor }}
                  >
                    {product.weightOrUnit.split(' ')[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {isBengali && product.nameBengali ? product.nameBengali : product.name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {product.category} · {product.weightOrUnit}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-sm font-extrabold text-sky-700 dark:text-sky-300">
                        {formatPaise(product.pricePaise)}
                      </span>
                      {(product.stock <= 5 || !product.available) && (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                          {product.stock > 0 && product.available ? `Only ${product.stock} left` : 'Out of Stock'}
                        </span>
                      )}
                    </div>
                  </div>
                  {product.isRegulated ? (
                    <span className="rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-300">
                      Rx Only
                    </span>
                  ) : qty > 0 && !product.customizations?.length ? (
                    <div className="flex items-center gap-2 rounded-xl bg-sky-600/20 px-2 py-1 border border-sky-500/40">
                      <button
                        type="button"
                        onClick={() => updateQuantity(product.id, 'default', -1)}
                        className="grid size-8 place-items-center rounded-lg hover:bg-white/10"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="size-4" />
                      </button>
                      <span className="w-5 text-center text-sm font-bold">{qty}</span>
                      <button
                        type="button"
                        onClick={event => {
                          if (product.customizations?.length) openProductDetail(product);
                          else if (addToCart(store, product, 1)) { animateProductToBasket(product, event.currentTarget); setNotice(`${product.name} added to your basket`); }
                          else setNotice('Could not add this item. Check store availability, stock or the current basket.');
                        }}
                        className="grid size-8 place-items-center rounded-lg hover:bg-white/10"
                        disabled={!product.available || !store.isOpen || qty >= Math.min(product.stock, product.maxQtyPerOrder)}
                        aria-label="Increase quantity"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openProductDetail(product)}
                      className="min-h-10 rounded-xl bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-500"
                    >
                      Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {filteredProducts.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-[#102337] dark:text-slate-300">
              No matching products found.
            </div>
          )}
          {nextCursor && <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="min-h-11 w-full rounded-xl border border-white/20 bg-white/5 text-sm font-bold disabled:opacity-50">{loadingMore ? 'Loading products…' : 'Load more products'}</button>}
        </main>
      )}

      {/* Persistent Floating Bag Bar */}
      {
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-sky-500/30 bg-[#0A1F36]/95 p-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-sky-300">
                {itemCount} {itemCount === 1 ? 'item' : 'items'}{cart?.storeName ? ` · ${cart.storeName}` : ''}
              </p>
              <p className="text-base font-extrabold text-white">
                {itemCount > 0 ? formatPaise(bill.subtotalPaise) : 'Basket is ready'}
                {itemCount > 0 && bill.amountToFreeDeliveryPaise > 0 && (
                  <span className="ml-2 text-xs font-medium text-emerald-300">
                    Add {formatPaise(bill.amountToFreeDeliveryPaise)} for FREE delivery
                  </span>
                )}
              </p>
            </div>
            <button
              ref={basketButtonRef}
              type="button"
              onClick={() => navigate('commerce-cart')}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 text-sm font-extrabold text-white shadow-lg"
            >
              <ShoppingBag className="size-4" />
              {itemCount > 0 ? 'View Cart' : 'Basket'}
            </button>
          </div>
        </div>
      }

      {flyItem && <div key={flyItem.id} aria-hidden="true" className="pointer-events-none fixed z-[130] grid size-12 place-items-center rounded-xl border border-white/70 text-[9px] font-black text-white shadow-xl"
        style={{ left: flyItem.x, top: flyItem.y, backgroundColor: flyItem.color,
          transform: flyActive ? `translate3d(${flyItem.dx}px, ${flyItem.dy}px, 0) scale(.22)` : 'translate3d(0,0,0) scale(1)',
          opacity: flyActive ? 0.18 : 1, transition: 'transform 420ms cubic-bezier(.2,.75,.25,1), opacity 420ms ease-out' }}>{flyItem.label.slice(0, 10)}</div>}

      {/* Product Detail Bottom Sheet */}
      {notice && <p role="status" className="fixed inset-x-3 bottom-28 z-40 mx-auto max-w-fit rounded-full bg-emerald-700 px-4 py-2 text-sm font-bold text-white motion-safe:animate-bounce">{notice}</p>}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-white/15 bg-[#0B1E33] p-5 text-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-sky-400">
                  {selectedProduct.brand || selectedProduct.category}
                </p>
                <h2 className="text-xl font-extrabold">
                  {isBengali && selectedProduct.nameBengali ? selectedProduct.nameBengali : selectedProduct.name}
                </h2>
                <p className="text-xs text-slate-400">{selectedProduct.weightOrUnit}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close product details"
                className="grid size-10 place-items-center rounded-full bg-white/10"
              >
                <X className="size-5" />
              </button>
            </div>

            <p className="mt-3 text-sm text-slate-300">{selectedProduct.description}</p>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-300">
                {selectedProduct.available && selectedProduct.stock > 0 ? `In stock: ${selectedProduct.stock}` : 'Out of Stock'}
              </span>
              {selectedProduct.gstRateBps > 0 && (
                <span className="rounded-lg bg-white/10 px-2.5 py-1 text-slate-300">
                  GST {selectedProduct.gstRateBps / 100}% {selectedProduct.taxInclusive ? 'incl.' : 'excl.'}
                </span>
              )}
              {selectedProduct.allergens?.length ? (
                <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-amber-300">
                  Allergens: {selectedProduct.allergens.join(', ')}
                </span>
              ) : null}
            </div>

            {selectedProduct.isRegulated && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                <ShieldAlert className="size-4 shrink-0" />
                Regulated product — purchasing requires an approved licensed prescription workflow.
              </div>
            )}

            {/* Customizations (e.g. Cake weight & message) */}
            {selectedProduct.customizations?.map((group) => (
              <div key={group.id} className="mt-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-300">
                  {isBengali && group.labelBn ? group.labelBn : group.label}
                </p>
                {group.type === 'single' && group.options ? (
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((opt) => {
                      const active = customizationChoices[group.id]?.optionId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCustomizationChoices((prev) => ({ ...prev, [group.id]: { optionId: opt.id } }))}
                          className={`min-h-10 rounded-xl border px-3 text-xs font-bold ${
                            active ? 'border-sky-400 bg-sky-600 text-white' : 'border-white/15 bg-white/5 text-slate-300'
                          }`}
                        >
                          {opt.label}
                          {opt.priceDeltaPaise > 0 ? ` (+${formatPaise(opt.priceDeltaPaise)})` : ''}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <input
                    type="text"
                    maxLength={group.maxLength || 32}
                    placeholder="Optional message..."
                    value={customizationChoices[group.id]?.text || ''}
                    onChange={(e) => setCustomizationChoices((prev) => ({ ...prev, [group.id]: { text: e.target.value } }))}
                    className="min-h-11 w-full rounded-xl border border-white/15 bg-[#0D2136] px-3 text-sm text-white outline-none focus:border-sky-400"
                  />
                )}
              </div>
            ))}

            <div className="mt-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-2 py-1">
                <button
                  type="button"
                  onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                  className="grid size-9 place-items-center rounded-lg hover:bg-white/10"
                >
                  <Minus className="size-4" />
                </button>
                <span className="w-6 text-center text-base font-extrabold">{detailQty}</span>
                <button
                  type="button"
                  onClick={() => setDetailQty((q) => Math.max(1, Math.min(Math.min(selectedProduct.maxQtyPerOrder, selectedProduct.stock) - getProductQuantity(selectedProduct.id), q + 1)))}
                  className="grid size-9 place-items-center rounded-lg hover:bg-white/10"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <button
                type="button"
                disabled={!store.isOpen || commerce.role === 'partner' || selectedProduct.isRegulated || !selectedProduct.available || detailQty < 1 || detailQty > Math.min(selectedProduct.stock - getProductQuantity(selectedProduct.id), selectedProduct.maxQtyPerOrder - getProductQuantity(selectedProduct.id))}
                onClick={event => handleAddSelectedProduct(event.currentTarget)}
                className="min-h-12 flex-1 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 text-sm font-extrabold text-white disabled:opacity-40"
              >
                Add · {formatPaise(selectedProduct.pricePaise * detailQty)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
