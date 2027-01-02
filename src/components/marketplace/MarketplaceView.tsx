import React, { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, Bookmark, MapPin, Navigation, Search, Share2, ShoppingBag, WifiOff } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { calculateHaversineDistance, JALPAIGURI_CITY_BOUNDARY } from '../../utils/serviceArea';
import { marketWrite, publicMarket, publicMedia, isCurrentBusiness, MarketplaceReadError, watchPublicMarketplace } from '../../services/marketplace';
import type { BusinessType, PublicBusiness, PublicBusinessPage } from '../../types/marketplace';
import { BusinessArtwork } from './BusinessArtwork';
import { MarketplaceComingSoon } from './MarketplaceComingSoon';
import { useTrustedShops } from '../../hooks/useTrustedShops';
import { commerceFetch, useCommerce, useDemoProducts } from '../../context/CommerceContext';
import { useCart } from '../../context/CartContext';
import { formatPaise } from '../../utils/commercePricing';
import type { CommerceProduct, CommerceStore } from '../../types/commerce';

export const control = 'min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:border-sky-500 focus-visible:outline-2 focus-visible:outline-sky-600 disabled:opacity-50 dark:border-white/20 dark:bg-slate-800';
export const primary = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-sky-500 disabled:opacity-50';
export const panel = 'rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#102337]';
export const field = `${control} w-full font-normal`;
export const frame = 'mx-auto w-full max-w-5xl space-y-4 px-3 py-4 sm:px-6';
const LocalMap = lazy(() => import('../map/MapLibreLocalMap').then(module => ({ default: module.MapLibreLocalMap })));
const titles = { shop: 'Nearby Shops', food: 'Food & Cafés' };
export function MarketHeader({ children }: { children: React.ReactNode }) {
  const { goBack } = useNav();
  return <div className="flex items-start gap-3">
    <button type="button" className={control} onClick={goBack} aria-label="Back · ফিরে যান"><ArrowLeft size={19}/></button>
    <div className="min-w-0 flex-1">{children}</div>
  </div>;
}

export function BusinessMap({ places, onSelect, pin, onPin }: {
  places: PublicBusiness[];
  onSelect?: (id: string) => void;
  pin?: { lat: number; lng: number };
  onPin?: (point: { lat: number; lng: number }) => void;
}) {
  const { isBengali } = useLanguage();
  const { isDarkMode } = useTheme();
  const [failed, setFailed] = useState(false);
  return <div className={`${panel} relative overflow-hidden`}>
    <Suspense fallback={<div className="grid h-72 place-items-center">Loading map · ম্যাপ লোড হচ্ছে</div>}>
      <LocalMap className="h-72 w-full sm:h-96" center={pin || JALPAIGURI_CITY_BOUNDARY.center}
        hidePoiLabels isDarkMode={isDarkMode} language={isBengali ? 'bn' : 'en'} pinPicker={Boolean(onPin)}
        places={places.flatMap(place => place.coordinates ? [{
          id: place.id, name: isBengali && place.nameBengali || place.name, ...place.coordinates, locality: place.locality, category: place.category,
        }] : [])}
        onSelectPlace={place => onSelect?.(place.id)} onAreaChange={onPin}
        onMapStatus={status => setFailed(status === 'error')} />
    </Suspense>
    {failed && <p role="status" className="p-3 text-sm">Map unavailable · ম্যাপ এখন পাওয়া যাচ্ছে না</p>}
  </div>;
}

function ShareBusiness({ business }: { business: PublicBusiness }) {
  const [status, setStatus] = useState('');
  const share = async () => {
    const android = location.hostname === 'appassets.androidplatform.net' || location.protocol === 'file:';
    const origin = android ? 'https://jalpaiguri.vercel.app' : location.origin;
    const url = `${origin}/${business.type === 'shop' ? 'shop-detail' : 'restaurant-detail'}/${business.id}`;
    try {
      if (navigator.share) await navigator.share({ title: business.name, url });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); setStatus('Link copied · লিঙ্ক কপি হয়েছে'); }
      else setStatus(url);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setStatus(url);
    }
  };
  return <><button type="button" onClick={share} className={control} aria-label="Share · শেয়ার করুন"><Share2 size={17}/></button>
    {status && <span role="status" className="basis-full break-all text-xs">{status}</span>}</>;
}

export function BusinessCard({ business, detailed = false, saved, toggle }: {
  business: PublicBusiness; detailed?: boolean; saved: boolean; toggle: () => void;
}) {
  const { navigate } = useNav();
  const { location } = useLocation();
  const { isBengali } = useLanguage();
  const [photoFailed, setPhotoFailed] = useState(false);
  const name = isBengali && business.nameBengali || business.name;
  const photo = business.photos[0];
  const distance = business.coordinates && location?.locationSource === 'gps'
    ? calculateHaversineDistance(location.lat, location.lng, business.coordinates.lat, business.coordinates.lng) : null;
  const point = business.coordinates ? `${business.coordinates.lat},${business.coordinates.lng}` : `${business.address}, ${business.locality}, ${business.pin}, Jalpaiguri`;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(point)}`;
  const openDetail = () => business.isDemo
    ? navigate('virtual-store', { storeId: business.id })
    : navigate(business.type === 'shop' ? 'shop-detail' : 'restaurant-detail', { id: business.id });
  if (!detailed) return <article className={`${panel} flex min-w-0 items-center gap-3 p-3`}>
    <button type="button" onClick={openDetail} aria-label={name} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
      {photo && !photoFailed ? <img loading="lazy" className="h-full w-full object-cover" src={publicMedia(business.id, photo)} alt="" onError={() => setPhotoFailed(true)}/> : <BusinessArtwork category={business.category} food={business.type === 'food'}/>}
    </button>
    <button type="button" onClick={openDetail} className="min-w-0 flex-1 text-left">
      <span className="block break-words text-sm font-bold">{name}</span>
      <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{business.category} · {business.locality}</span>
      {distance !== null && Number.isFinite(distance) && <span className="mt-1 block text-xs text-slate-500">{distance.toFixed(1)} km</span>}
      <span className="mt-1 block text-xs font-semibold text-sky-700 dark:text-sky-300">{isBengali ? 'দেখুন' : business.type === 'food' ? 'View restaurant' : 'View shop'}</span>
    </button>
    <button type="button" aria-pressed={saved} aria-label={saved ? 'Remove from saved shops' : 'Save shop'} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sky-700 dark:text-sky-300" onClick={toggle}><Bookmark size={19} fill={saved ? 'currentColor' : 'none'}/></button>
  </article>;
  return <article className={`${panel} flex h-full min-w-0 flex-col overflow-hidden`}>
    <div className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800 ${detailed ? 'h-52 sm:h-72' : 'h-32 sm:h-36'}`}>
      {photo && !photoFailed ? <img className="h-full w-full object-cover" src={publicMedia(business.id, photo)} alt={name} onError={() => setPhotoFailed(true)}/> :
        <><BusinessArtwork category={business.category} food={business.type === 'food'}/><span className="absolute bottom-2 left-2 rounded bg-slate-950/80 px-2 py-1 text-[10px] text-white">{isBengali ? 'ইলাস্ট্রেশন' : 'Illustration'}</span></>}
    </div>
    <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
      {business.isDemo && <p className="text-xs font-bold text-amber-700 dark:text-amber-300">Demo Store — Test Orders Only</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
        <span>{business.category}</span>
        {distance !== null && Number.isFinite(distance) && <span>{distance.toFixed(1)} km</span>}
      </div>
      <h2 className="break-words text-lg font-bold">{name}</h2>
      {detailed && business.nameBengali && <p className="text-sm">{isBengali ? business.name : business.nameBengali}</p>}
      <p className="flex items-start gap-2 text-sm"><MapPin size={16} className="mt-0.5 shrink-0 text-sky-600"/><span>{[...new Set([business.locality, business.address])].join(' · ')}</span></p>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {business.hours ? `${business.hours.days.join(', ')} · ${business.hours.open}–${business.hours.close}${business.hours.close < business.hours.open ? (isBengali ? ' (পরের দিন)' : ' (next day)') : ''}`
          : isBengali ? 'খোলার সময় দেওয়া হয়নি' : 'Hours not provided'}
        {business.delivery === true && (isBengali ? ' · হোম ডেলিভারি' : ' · Home delivery')}
      </p>
      {detailed && <div className="space-y-2 whitespace-pre-wrap break-words text-sm">
        {business.description && <p>{business.description}</p>}{business.products && <p>{business.products}</p>}
        <p>{isBengali ? 'এখনও রেটিং নেই' : 'Not rated yet'}</p>
        <div className="flex flex-wrap gap-3 text-sky-700 dark:text-sky-300">
          {business.phone && <a href={`tel:${business.phone}`}>{business.phone}</a>}
          {business.whatsapp && <a href={`https://wa.me/${business.whatsapp.length === 10 ? '91' : ''}${business.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp</a>}
          {business.email && <a href={`mailto:${business.email}`}>{business.email}</a>}
        </div>
      </div>}
      <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
        {!detailed && <button type="button" className={primary} onClick={openDetail}>{business.isDemo ? 'Shop Now' : isBengali ? 'বিবরণ' : 'Details'}</button>}
        <a className={`${control} inline-flex items-center gap-1.5`} href={directions} target="_blank" rel="noreferrer"><Navigation size={16}/>{isBengali ? 'পথ' : 'Directions'}</a>
        {business.menu && <a className={control} href={publicMedia(business.id, business.menu)} target="_blank" rel="noreferrer">{isBengali ? 'মেনু' : 'View Menu'}</a>}
        <button type="button" aria-pressed={saved} aria-label="Save · সেভ করুন" className={control} onClick={toggle}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'}/></button>
        <ShareBusiness business={business}/>
      </div>
    </div>
  </article>;
}

function DemoMarketplaceCard({ store, food, onOpen }: { store: CommerceStore; food: boolean; onOpen: () => void }) {
  const { products, ready } = useDemoProducts(store.id);
  const { addToCart, getProductQuantity } = useCart();
  const [notice, setNotice] = useState('');
  const featured = products.filter(product => product.available && product.stock > 0 && !product.isRegulated).slice(0, 5);
  const add = (product: CommerceProduct) => {
    if (addToCart(store, product)) setNotice(`${product.name} added`);
    else setNotice('Could not add: check stock or the current merchant basket.');
  };
  return <article className={`${panel} min-w-0 overflow-hidden`}>
    <div className="flex items-stretch gap-3 p-3">
      <button type="button" onClick={onOpen} aria-label={`Open ${store.name}`} className="relative h-[76px] w-[84px] shrink-0 overflow-hidden rounded-xl bg-amber-50 dark:bg-slate-800">
        <BusinessArtwork category={store.category} food={food}/>
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <p className="truncate text-[15px] font-extrabold">{store.name}</p>
        <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300">{store.category} · {store.locality}</p>
        <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Demo · Test orders only · {store.isOpen ? 'Open' : 'Closed'}</p>
      </button>
      <button type="button" onClick={onOpen} disabled={!store.isOpen} className="min-h-10 self-center rounded-xl bg-sky-700 px-3 text-xs font-extrabold text-white disabled:opacity-50">{food ? 'View menu' : 'Shop Now'}</button>
    </div>
    <div className="border-t border-slate-100 px-3 py-2.5 dark:border-white/10">
      <p className="mb-2 text-[11px] font-bold text-slate-500 dark:text-slate-300">Available products · selected from this store’s catalogue</p>
      <div className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
        {featured.map(product => {
          const qty = getProductQuantity(product.id);
          return <article key={product.id} className="w-[126px] shrink-0 snap-start rounded-xl bg-slate-50 p-2 dark:bg-white/5">
            <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`View ${product.name} in ${store.name}`}>
              <p className="line-clamp-2 min-h-8 text-xs font-bold">{product.name}</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-300">{product.weightOrUnit}</p>
              <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">{formatPaise(product.pricePaise)}{product.mrpPaise && product.mrpPaise > product.pricePaise && <span className="ml-1 text-[10px] font-normal text-slate-500 line-through">{formatPaise(product.mrpPaise)}</span>}</p>
            </button>
            <button type="button" disabled={!store.isOpen} onClick={() => add(product)} className="mt-1 min-h-9 w-full rounded-lg border border-emerald-600 bg-white text-xs font-extrabold text-emerald-700 disabled:opacity-40 dark:bg-emerald-950/30 dark:text-emerald-300" aria-label={`Add ${product.name} to basket`}>
              {qty > 0 ? `${qty} in basket · +` : 'ADD'}
            </button>
          </article>;
        })}
        {!ready && <p className="py-4 text-xs text-slate-500">Loading catalogue…</p>}
        {ready && featured.length === 0 && <p className="py-4 text-xs text-slate-500">No available products in this demo catalogue.</p>}
      </div>
      {notice && <p role="status" className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">{notice}</p>}
    </div>
  </article>;
}

function PrivateLead({ type, id }: { type: BusinessType; id: string }) {
  const { firebaseUser } = useAuth();
  const { navigate } = useNav();
  const { isBengali } = useLanguage();
  const [message, setMessage] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  return <details className={`${panel} p-3 text-sm`}>
    <summary className="min-h-8 cursor-pointer font-semibold">{isBengali ? 'তালিকাটি রিপোর্ট করুন' : 'Report this listing'}</summary>
    {firebaseUser && !firebaseUser.isAnonymous ? <form className="space-y-2" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setResult('');
      try {
        await marketWrite('/leads', 'POST', { type, listingId: id, message });
        setResult('Sent for private review · ব্যক্তিগত পর্যালোচনার জন্য পাঠানো হয়েছে'); setMessage('');
      } catch (err) { setResult((err as Error).message); } finally { setBusy(false); }
    }}>
      <textarea className={field} placeholder="Details · বিবরণ" aria-label="Details · বিবরণ" required maxLength={600} value={message} onChange={e => setMessage(e.target.value)}/>
      <button className={primary} disabled={busy}>Send privately · ব্যক্তিগতভাবে পাঠান</button>
      {result && <p role="status">{result}</p>}
    </form> : <button type="button" className={control} onClick={() => navigate('auth')}>Sign in · সাইন ইন</button>}
  </details>;
}

function isOpenAt(hours: PublicBusiness['hours'], day: string, previousDay: string, time: string) {
  if (!hours) return false;
  if (hours.open < hours.close) return hours.days.includes(day) && time >= hours.open && time < hours.close;
  return (hours.days.includes(day) && time >= hours.open) || (hours.days.includes(previousDay) && time < hours.close);
}

export function MarketplaceView({ type }: { type: BusinessType }) {
  const { navigate, params } = useNav();
  const { isBengali } = useLanguage();
  const { location, setIsLocationSelectorOpen } = useLocation();
  const commerce = useCommerce();
  const { firebaseUser } = useAuth();
  const [purchaseHistory, setPurchaseHistory] = useState<Record<string, number>>({});
  const [query, setQuery] = useState(String(params?.query || ''));
  const [category, setCategory] = useState('');
  const [mode, setMode] = useState<'list' | 'map' | 'saved'>(params?.mode === 'saved' ? 'saved' : 'list');
  const { itemCount } = useCart();
  const { ids: saved, toggle: toggleSaved, error: savedError } = useTrustedShops();
  const [pages, setPages] = useState(1);
  const [result, setResult] = useState<PublicBusinessPage | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (params?.mode === 'saved') setMode('saved');
    else if (params?.mode === 'list') setMode('list');
  }, [params?.mode]);
  const detail = (id: string) => current?.listings.some(listing => listing.id === id && listing.isDemo)
    ? navigate('virtual-store', { storeId: id })
    : navigate(type === 'shop' ? 'shop-detail' : 'restaurant-detail', { id });
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);

  useEffect(() => {
    let controller: AbortController | undefined;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || !navigator.onLine) return;
      inFlight = true;
      controller = new AbortController();
      const { signal } = controller;
      try {
        const path = `/listings?type=${type}&q=${encodeURIComponent(query)}&category=${encodeURIComponent(category)}`;
        const first = await publicMarket<PublicBusinessPage>(`${path}&facets=1`, signal);
        if (!Array.isArray(first.listings) || !Array.isArray(first.categories) || !Number.isSafeInteger(first.count)) {
          throw new MarketplaceReadError(200, 'The connected backend returned an invalid Marketplace response.', true);
        }
        const entries = [...first.listings];
        let cursor = first.next;
        if (mode === 'saved') {
          const loaded = await Promise.allSettled(saved.map(id => publicMarket<PublicBusiness>(`/listings/${id}`, signal)));
          entries.splice(0, entries.length, ...loaded.flatMap(value => value.status === 'fulfilled' && value.value.type === type ? [value.value] : []));
          cursor = null;
        } else {
          for (let i = 1; i < pages && cursor; i++) {
            const page = await publicMarket<PublicBusinessPage>(`${path}&cursor=${encodeURIComponent(cursor)}`, signal);
            entries.push(...page.listings);
            cursor = page.next;
          }
        }
        if (!signal.aborted) {
          setResult({ ...first, listings: entries, next: cursor });
          setError('');
          setOffline(false);
        }
      } catch (err) {
        if (!signal.aborted) {
          if (err instanceof MarketplaceReadError && err.unsupported) setError(err.message);
          else if (err instanceof MarketplaceReadError && [401, 403].includes(err.status)) setError('Marketplace access could not be verified.');
          else if (!navigator.onLine) setError('Offline. Connect to see current listings · সংযোগ ফিরলে আপডেট হবে');
          else setError('Marketplace temporarily unavailable · মার্কেটপ্লেস সাময়িকভাবে অনুপলব্ধ');
          setOffline(!navigator.onLine);
        }
      } finally {
        inFlight = false;
        if (!signal.aborted) setLoading(false);
      }
    };
    const onOffline = () => {
      controller?.abort();
      setOffline(true);
      setLoading(false);
      setError('Offline. Connect to see current listings · সংযোগ ফিরলে আপডেট হবে');
    };
    if (navigator.onLine) setLoading(true);
    else onOffline();
    let delay = window.setTimeout(refresh, query ? 250 : 0);
    const unsubscribe = watchPublicMarketplace(type, () => {
      window.clearTimeout(delay);
      delay = window.setTimeout(refresh, 60);
    }, onOffline);
    return () => {
      controller?.abort();
      window.clearTimeout(delay);
      unsubscribe();
    };
  }, [type, query, category, mode, saved, pages, retry]);

  useEffect(() => {
    setPurchaseHistory({});
    if (!commerce.active || !firebaseUser) return;
    const controller = new AbortController();
    void commerceFetch<{ stores: Record<string, number> }>('/api/commerce/history/preferences', undefined, 'GET', controller.signal)
      .then(history => { if (!controller.signal.aborted) setPurchaseHistory(history.stores); })
      .catch(() => {});
    return () => controller.abort();
  }, [commerce.active, firebaseUser?.uid]);

  const current = !error || offline ? result : null;
  const locality = location?.locality || location?.city || 'Jalpaiguri';
  const now = new Date();
  const dayLabel = (date: Date) => date.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' });
  const day = dayLabel(now);
  const previousDay = dayLabel(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata', hourCycle: 'h23' });
  const isLocal = (place: { locality: string }) => Number(place.locality.toLowerCase() === locality.toLowerCase());
  const listings = (current?.listings || []).filter(isCurrentBusiness).sort((a, b) => isLocal(b) - isLocal(a) ||
    Number(isOpenAt(b.hours, day, previousDay, time)) - Number(isOpenAt(a.hours, day, previousDay, time)));
  const stores = (import.meta.env.DEV ? commerce.stores : []).filter(store => store.module === type).sort((a, b) =>
    Number(b.isOpen) - Number(a.isOpen) || isLocal(b) - isLocal(a) || (purchaseHistory[b.id] ?? 0) - (purchaseHistory[a.id] ?? 0));
  const storeIds = new Set(stores.map(store => store.id));
  const uniqueListings = listings.filter(entry => !entry.isDemo || !storeIds.has(entry.id));
  const visibleStores = mode === 'saved' ? [] : stores.filter(store =>
    (!category || store.category === category) &&
    query.trim().toLowerCase().split(/\s+/).every(term => [store.name, store.category, store.locality, ...store.shelves.map(shelf => shelf.label)]
      .join(' ').toLowerCase().includes(term)));
  const demoListingCount = uniqueListings.filter(entry => entry.isDemo).length + visibleStores.length;
  const registeredListingCount = uniqueListings.filter(entry => !entry.isDemo).length;
  const visibleBusinessCount = demoListingCount + registeredListingCount;
  const active = visibleBusinessCount > 0 || Boolean(current?.count);
  const confirmedEmpty = !loading && !error && Boolean(current) && current!.count === 0 && !visibleBusinessCount;
  const catalogueError = import.meta.env.DEV ? commerce.catalogError : '';

  return <main className={`${frame} marketplace-screen flex min-h-full flex-col`} data-hidden={hidden}>
    <MarketHeader>
      <div className="flex items-center gap-1"><h1 className="min-w-0 flex-1 text-lg font-bold">{titles[type]}</h1>
        {active && <><button type="button" className="grid h-11 w-11 place-items-center" onClick={() => setMode('saved')} aria-label="My trusted shops"><Bookmark size={19}/></button>
        <button type="button" className="relative grid h-11 w-11 place-items-center" onClick={() => navigate('commerce-cart')} aria-label={`Basket, ${itemCount} items`}><ShoppingBag size={19}/>{itemCount > 0 && <span className="absolute right-0 top-0 rounded-full bg-emerald-700 px-1.5 text-xs text-white">{itemCount}</span>}</button></>}
      </div>
      {active && <>
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-xs text-sky-700 dark:text-sky-300" onClick={() => setIsLocationSelectorOpen(true)}><MapPin size={15}/>{locality} · {isBengali ? 'ঠিকানা বদলান' : 'Change address'}</button>
      </>}
    </MarketHeader>
    {!active && !confirmedEmpty && !error && !catalogueError &&
      <p role="status" className="p-4 text-sm">Checking registered listings · নিবন্ধিত তালিকা খোঁজা হচ্ছে</p>}
    {(error || catalogueError) && <div role="alert" className={visibleBusinessCount
      ? 'flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
      : `${panel} marketplace-enter space-y-3 p-5`}>
      <WifiOff className="shrink-0 text-sky-600" size={visibleBusinessCount ? 16 : 24}/>
      <p className="min-w-0 flex-1">{error || catalogueError}</p>
      <button type="button" className={visibleBusinessCount ? 'min-h-9 rounded-lg px-2 font-semibold underline' : control} onClick={() => { setRetry(n => n + 1); commerce.retryCatalog(); }}>Retry · আবার চেষ্টা করুন</button>
    </div>}
    {import.meta.env.DEV && commerce.catalogNotice && <p role="status" className="text-xs text-amber-700 dark:text-amber-300">{commerce.catalogNotice}</p>}
    {confirmedEmpty && <MarketplaceComingSoon type={type}/>}
    {savedError && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{savedError}</p>}
    {active && <div className="marketplace-enter space-y-4" aria-label="Active marketplace">
      {offline && current?.count ? <p role="status" className="text-sm">Showing last known business listings.</p> : null}
      <div className="flex gap-1 border-b border-slate-200 dark:border-white/10">
        {(['list', 'saved', 'map'] as const).map(item => <button className={`min-h-11 px-3 text-xs font-bold ${mode === item ? 'border-b-2 border-sky-600 text-sky-700 dark:text-sky-300' : 'text-slate-500'}`} type="button" key={item} aria-pressed={mode === item} onClick={() => { setMode(item); setPages(1); }}>{isBengali ? { list: 'সব', map: 'ম্যাপ', saved: 'সেভ করা' }[item] : { list: type === 'food' ? 'Discover food' : 'Market', map: 'Map', saved: 'My Shops' }[item]}</button>)}
      </div>
      {mode !== 'saved' && <>
        <label className="relative block"><Search size={17} className="absolute left-3 top-3.5 text-slate-500"/><input id="marketplace-search" className={`${field} pl-10`} aria-label="Search registered businesses · নিবন্ধিত ব্যবসা খুঁজুন" placeholder={isBengali ? 'নাম, পাড়া, পণ্য বা খাবার খুঁজুন' : 'Search name, locality, products or cuisine'} type="search" maxLength={120}
          value={query} onChange={e => { setQuery(e.target.value); setPages(1); }}/></label>
        <div id="marketplace-categories" className="flex gap-2 overflow-x-auto pb-1 scroll-mt-3" aria-label="Categories">
          {['', ...new Set([...(current?.categories ?? []), ...stores.map(store => store.category), ...(category ? [category] : [])])].map(value => <button type="button" key={value} className={`shrink-0 ${category === value ? primary : control}`} aria-pressed={category === value} onClick={() => { setCategory(value); setPages(1); }}>{value || (isBengali ? 'সব' : 'All')}</button>)}
        </div>
        {mode === 'list' && !query && !category && (current?.categories.length || 0) > 0 && <>
          <section className={`rounded-2xl px-4 py-4 ${type === 'food' ? 'bg-orange-100 text-orange-950 dark:bg-orange-950/50 dark:text-orange-100' : 'bg-teal-100 text-teal-950 dark:bg-teal-950/50 dark:text-teal-100'}`}>
            <p className="text-xs font-bold uppercase tracking-wide">{type === 'food' ? 'Food & Cafés' : 'Shop local'}</p>
            <h2 className="mt-1 text-lg font-bold">{type === 'food' ? 'Good food. Local favourites.' : 'Your city. Your local shops.'}</h2>
            <p className="mt-1 text-sm">{type === 'food' ? 'Explore local restaurants, cafés and bakeries.' : 'Discover businesses in and around Jalpaiguri.'}</p>
          </section>
          <section aria-label={type === 'food' ? 'Food categories' : 'Shop categories'}>
            <h2 className="mb-2 text-lg font-bold">{type === 'food' ? 'Explore food & cafés' : 'Explore categories'}</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {current?.categories.map(value => <button type="button" key={value} onClick={() => { setCategory(value); setPages(1); }} className="min-w-0 text-left">
                <span className="relative block aspect-square overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800"><BusinessArtwork category={value} food={type === 'food'}/></span>
                <span className="mt-1 block min-h-10 break-words text-xs font-semibold">{value}</span>
              </button>)}
            </div>
          </section>
        </>}
      </>}
      {visibleStores.length > 0 && <section aria-label="Demo catalogue stores" className="grid grid-cols-1 gap-2.5">
        {visibleStores.map(store => <DemoMarketplaceCard key={store.id} store={store} food={type === 'food'} onOpen={() => navigate('virtual-store', { storeId: store.id })}/>)}
      </section>}
      {mode === 'map' && <BusinessMap places={uniqueListings} onSelect={detail}/>}
      {uniqueListings.length > 0 && <section aria-label="Registered businesses" aria-busy={loading} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {uniqueListings.map(business => <BusinessCard key={business.id} business={business} saved={saved.includes(business.id)} toggle={() => toggleSaved(business.id)}/>)}
      </section>}
      {!loading && !uniqueListings.length && !visibleStores.length && !current?.next && <p role="status" className={`${panel} p-5 text-sm`}>
        {mode === 'saved' ? 'No saved shops yet · সেভ করা দোকান নেই' : 'No matching businesses · মিলে যায় এমন ব্যবসা নেই'}
      </p>}
      {current?.next && <button type="button" className={control} disabled={loading} onClick={() => setPages(n => n + 1)}>Load more · আরও দেখুন</button>}
    </div>}
  </main>;
}

export function BusinessDetail({ type }: { type: BusinessType }) {
  const { params, navigate } = useNav();
  const id = String(params?.id || params?.shopId || params?.restaurantId || '');
  const [business, setBusiness] = useState<PublicBusiness | null>(null);
  const [error, setError] = useState('');
  const { ids: saved, toggle: toggleSaved, error: savedError } = useTrustedShops();
  useEffect(() => {
    let controller = new AbortController();
    setBusiness(null); setError('');
    const refresh = async () => {
      controller.abort(); controller = new AbortController();
      const { signal } = controller;
      try {
        const listing = await publicMarket<PublicBusiness>(`/listings/${encodeURIComponent(id)}`, signal);
        if (listing.type !== type) throw new Error('This listing is unavailable / এই তালিকাটি পাওয়া যাচ্ছে না');
        if (!signal.aborted) { setBusiness(listing); setError(''); }
      } catch (err) { if (!signal.aborted) { setBusiness(null); setError((err as Error).message); } }
    };
    const offline = () => { controller.abort(); setBusiness(null); setError('Connect to open this listing · তালিকা খুলতে ইন্টারনেটে যুক্ত হন'); };
    void refresh();
    const unsubscribe = watchPublicMarketplace(type, () => void refresh(), offline);
    return () => { controller.abort(); unsubscribe(); };

  }, [id, type]);
  return <main className={`${frame} max-w-2xl`}>
    <MarketHeader><h1 className="pt-2 text-xl font-black">{titles[type]}</h1></MarketHeader>
    {business && business.id === id && isCurrentBusiness(business) ? <>
      <BusinessCard key={id} business={business} detailed saved={saved.includes(id)} toggle={() => toggleSaved(id)}/>
      {savedError && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{savedError}</p>}
      {business.photos.length > 1 && <div className="grid grid-cols-2 gap-2">{business.photos.slice(1).map(photo => <img className="aspect-video w-full rounded-xl object-cover" key={photo} src={publicMedia(id, photo)} alt={business.name}/>)}</div>}
      <PrivateLead type={type} id={id}/>
    </> : <div className={`${panel} space-y-3 p-4`}>
      <p role="status">{error || (business ? 'This listing has expired · এই তালিকার মেয়াদ শেষ' : 'Checking listing · তালিকা যাচাই হচ্ছে')}</p>
      <button type="button" className={control} onClick={() => navigate(type === 'shop' ? 'shop-marketplace' : 'dining-marketplace')}>Browse marketplace · মার্কেটপ্লেস দেখুন</button>
    </div>}
  </main>;
}
