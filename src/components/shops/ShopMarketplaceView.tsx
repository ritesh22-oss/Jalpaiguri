import { openResidentContact } from '../../lib/developerTestMode';
import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Search,
  Plus,
  MapPin,
  Phone,
  MessageSquare,
  Clock,
  Star,
  CheckCircle2,
  Truck,
  Sparkles,
  Store,
  LayoutList,
  Map as MapIcon,
  Share2,
  ChevronRight,
  ShieldCheck,
  RotateCcw,
  SlidersHorizontal
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import { useLocation } from '../../context/LocationContext';
import { apiFetch } from '../../lib/firebase';
import { Shop } from '../../types';
import { LocalHaatRecord, WaterSupplierRecord } from '../../types/cityUpgrade';
import { calculateHaversineDistance, formatDistanceString } from '../../data/jalpaiguriLocalities';
import { getOpenStreetMapShops } from '../../services/localPlacesEngine';

const CATEGORIES: { key: string; labelEn: string; labelBn: string; icon: string }[] = [
  { key: 'All', labelEn: 'All Stores', labelBn: 'সব দোকান', icon: '🏬' },
  { key: 'Drinking Water & Water Jar Suppliers', labelEn: 'Water Jars', labelBn: 'পানীয় জল ও জার', icon: '💧' },
  { key: 'Local Haats & Markets', labelEn: 'Local Haats', labelBn: 'স্থানীয় হাট ও বাজার', icon: '🧺' },
  { key: 'Grocery & Departmental', labelEn: 'Grocery & Ration', labelBn: 'মুদিখানা ও রেশন', icon: '🛒' },
  { key: 'Pharmacy & Medical', labelEn: 'Pharmacy', labelBn: 'ওষুধের দোকান', icon: '💊' },
  { key: 'Bakery & Sweets', labelEn: 'Sweets & Bakery', labelBn: 'মিষ্টি ও বেকারি', icon: '🍬' },
  { key: 'Electronics & Mobile', labelEn: 'Electronics', labelBn: 'ইলেকট্রনিক্স ও মোবাইল', icon: '📱' },
  { key: 'Clothing & Garments', labelEn: 'Clothing', labelBn: 'পোশাক ও বস্ত্র', icon: '👕' },
  { key: 'Hardware & Electricals', labelEn: 'Hardware', labelBn: 'হার্ডওয়্যার ও ইলেকট্রিক্যাল', icon: '🔧' },
  { key: 'Books & Stationery', labelEn: 'Books & Papers', labelBn: 'বই ও স্টেশনারি', icon: '📚' },
  { key: 'Fresh Meat & Fish', labelEn: 'Meat & Fish', labelBn: 'মাছ ও মাংসের বাজার', icon: '🐟' },
  { key: 'Dairy & Milk', labelEn: 'Dairy & Milk', labelBn: 'দুগ্ধজাত পণ্য', icon: '🥛' },
  { key: 'Personal Care & Salon', labelEn: 'Personal Care', labelBn: 'সেলুন ও প্রসাধন', icon: '✂️' },
  { key: 'Other', labelEn: 'Other Services', labelBn: 'অন্যান্য সেবা', icon: '🏪' }
];

export const ShopMarketplaceView: React.FC = () => {
  const { navigate, goBack, activeParams } = useNav();
  const { language } = useLanguage();
  const { shops } = useApp();
  const { location } = useLocation();

  const [waterSuppliers, setWaterSuppliers] = useState<WaterSupplierRecord[]>([]);
  const [localHaats, setLocalHaats] = useState<LocalHaatRecord[]>([]);
  const [openStreetMapShops, setOpenStreetMapShops] = useState<Shop[]>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data: any = await apiFetch('/api/city/commerce-extras');
        if (active) {
          setWaterSuppliers(Array.isArray(data?.waterSuppliers) ? data.waterSuppliers : []);
          setLocalHaats(Array.isArray(data?.localHaats) ? data.localHaats : []);
        }
      } catch {
        // graceful fallback
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void getOpenStreetMapShops().then((items) => { if (active) setOpenStreetMapShops(items); });
    return () => { active = false; };
  }, []);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(() => {
    try {
      return sessionStorage.getItem('jpg_marketplace_search_query') || '';
    } catch {
      return '';
    }
  });

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    try {
      sessionStorage.setItem('jpg_marketplace_search_query', val);
    } catch {}
  };

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  useEffect(() => {
    if (activeParams?.tab === 'water-suppliers') {
      setSelectedCategory('Drinking Water & Water Jar Suppliers');
    } else if (activeParams?.tab === 'haats') {
      setSelectedCategory('Local Haats & Markets');
    } else if (typeof activeParams?.category === 'string' && activeParams.category.trim()) {
      setSelectedCategory(activeParams.category.trim());
    }
    if (typeof activeParams?.query === 'string' && activeParams.query.trim()) {
      handleSearchChange(activeParams.query.trim());
    }
  }, [activeParams?.tab, activeParams?.category, activeParams?.query]);

  // Filters
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [deliveryOnly, setDeliveryOnly] = useState(false);
  const [minRating4, setMinRating4] = useState(false);
  const [selectedLocality, setSelectedLocality] = useState<string>('All');

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'All' ||
    openNowOnly ||
    verifiedOnly ||
    deliveryOnly ||
    minRating4 ||
    selectedLocality !== 'All';

  const filteredWaterSuppliers = useMemo(() => {
    if (selectedCategory !== 'All' && selectedCategory !== 'Drinking Water & Water Jar Suppliers') return [];
    const q = searchQuery.trim().toLowerCase();
    return waterSuppliers.filter((w) => {
      if (!q) return true;
      return `${w.name} ${w.locality} ${(w.deliveryAreas || []).join(' ')} ${(w.products || []).map((p) => p.label).join(' ')}`.toLowerCase().includes(q);
    });
  }, [waterSuppliers, selectedCategory, searchQuery]);

  const filteredHaats = useMemo(() => {
    if (selectedCategory !== 'All' && selectedCategory !== 'Local Haats & Markets') return [];
    const q = searchQuery.trim().toLowerCase();
    return localHaats
      .map((h) => ({
        ...h,
        distanceKm: calculateHaversineDistance(location?.lat ?? NaN, location?.lng ?? NaN, h.lat, h.lng)
      }))
      .filter((h) => {
        if (!q) return true;
        return `${h.name} ${h.nameBn || ''} ${h.locality} ${(h.operatingDays || []).join(' ')} ${(h.specialties || []).join(' ')}`.toLowerCase().includes(q);
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [localHaats, selectedCategory, searchQuery, location?.lat, location?.lng]);

  const allShops = useMemo(() => [...(shops || []), ...openStreetMapShops], [shops, openStreetMapShops]);

  const openShop = (shop: Shop) => {
    if (shop.source === 'openstreetmap') {
      navigate('maps-explorer', {
        viewMode: 'map',
        targetPlace: { id: shop.id, name: shop.name, category: 'Commercial & Markets', subcategory: shop.category, formattedAddress: shop.address, lat: shop.lat, lng: shop.lng }
      });
      return;
    }
    navigate('shop-detail', { shopId: shop.id });
  };

  // Filter the shared MYJPG + public OpenStreetMap directory with the same query and category rules.
  const filteredShops = allShops.filter((shop) => {
    if (selectedCategory === 'Drinking Water & Water Jar Suppliers' || selectedCategory === 'Local Haats & Markets') {
      return shop.category === selectedCategory;
    }
    if (selectedCategory !== 'All' && shop.category !== selectedCategory) {
      return false;
    }
    if (openNowOnly && !shop.isOpen) {
      return false;
    }
    if (verifiedOnly && !shop.isVerified) {
      return false;
    }
    if (deliveryOnly && !shop.deliveryAvailable) {
      return false;
    }
    if (minRating4 && (shop.rating || 0) < 4.5) {
      return false;
    }
    if (selectedLocality !== 'All' && !(shop.locality || '').toLowerCase().includes(selectedLocality.toLowerCase())) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchName = (shop.name || '').toLowerCase().includes(q);
      const matchBn = (shop.nameBengali || '').toLowerCase().includes(q);
      const matchLoc = (shop.locality || '').toLowerCase().includes(q);
      const matchAddr = (shop.address || '').toLowerCase().includes(q);
      const matchLandmark = ((shop as any).landmark || '').toLowerCase().includes(q);
      const matchPin = ((shop as any).pincode || '').toString().includes(q);
      const matchCat = (shop.category || '').toLowerCase().includes(q);
      const matchSub = (shop.subcategories || []).some(s => s.toLowerCase().includes(q));
      const matchDesc = (shop.description || '').toLowerCase().includes(q);

      const matchProduct = ((shop as any).products || []).some((p: any) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.nameBengali || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );

      if (!matchName && !matchBn && !matchLoc && !matchAddr && !matchLandmark && !matchPin && !matchCat && !matchSub && !matchDesc && !matchProduct) {
        return false;
      }
    }
    return true;
  });

  // Calculate shop count per category
  const getCategoryCount = (categoryKey: string) => {
    if (categoryKey === 'All') return allShops.length + waterSuppliers.length + localHaats.length;
    if (categoryKey === 'Drinking Water & Water Jar Suppliers') {
      return waterSuppliers.length + allShops.filter((s) => s.category === categoryKey).length;
    }
    if (categoryKey === 'Local Haats & Markets') {
      return localHaats.length + allShops.filter((s) => s.category === categoryKey).length;
    }
    return allShops.filter(s => s.category === categoryKey).length;
  };

  const handleResetFilters = () => {
    handleSearchChange('');
    setSelectedCategory('All');
    setOpenNowOnly(false);
    setVerifiedOnly(false);
    setDeliveryOnly(false);
    setMinRating4(false);
    setSelectedLocality('All');
  };

  const handleShareShop = (shop: Shop, e: React.MouseEvent) => {
    e.stopPropagation();
    const phone = shop.phone || (shop as any).ownerPhone || '';
    if (navigator.share) {
      navigator.share({
        title: `${shop.name} - MYJPG`,
        text: `Check out ${shop.name} in ${shop.locality}, Jalpaiguri on MYJPG! Contact: ${phone}`,
        url: window.location.href
      }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(`${shop.name}, ${shop.locality}, Jalpaiguri. Contact: ${phone}`);
      setToastMessage(language === 'bn' ? 'দোকানের বিবরণ কপি করা হয়েছে!' : 'Shop details copied to clipboard!');
      setTimeout(() => setToastMessage(null), 3000);
    }
  };

  return (
    <div className="w-full min-h-full bg-[#FAF8F5] dark:bg-[#020617] pb-16 sm:pb-12 select-none transition-colors relative overflow-x-clip">
      {/* Compact Sticky Top Header (No heavy backdrop-blur or oversized strips) */}
      <header className="sticky top-0 z-30 w-full bg-[#FAF8F5] dark:bg-[#0B1224] border-b border-[#E8E4DA] dark:border-white/10 transition-colors">
        <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-2.5 pb-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              <button
                onClick={goBack}
                className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-full bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#11241C] dark:text-white shadow-xs hover:bg-[#F3F0E6] dark:hover:bg-[#1F312A] active:scale-95 active:bg-[#38BDF8] active:border-[#38BDF8] transition-all cursor-pointer"
                aria-label="Go Back"
              >
                <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
              </button>

              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-lg font-black text-[#11241C] dark:text-white leading-tight flex items-center gap-1.5 min-w-0">
                  <span className="truncate">
                    {language === 'bn' ? 'জলপাইগুড়ি বাজার' : 'Jalpaiguri Shops'}
                  </span>
                  <span className="shrink-0 text-[10px] font-bold bg-blue-50 dark:bg-blue-950/80 text-[#007AFF] dark:text-blue-300 px-2 py-0.5 rounded-full border border-blue-200/50 dark:border-blue-800/40">
                    {filteredShops.length}
                  </span>
                </h1>
                <p className="text-[11px] font-semibold text-[#55685F] dark:text-[#A2B3AA] truncate">
                  {language === 'bn' ? 'স্থানীয় বিশ্বস্ত ব্যবসায়ী ও দোকান' : 'Local verified merchants & stores'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* View Mode Toggle: List / Map */}
              <div className="bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 p-0.5 rounded-xl flex items-center shadow-2xs shrink-0">
                <button
                  onClick={() => setViewMode('list')}
                  className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-[#007AFF] text-white shadow-xs'
                      : 'text-[#55685F] dark:text-[#A2B3AA] hover:text-[#11241C]'
                  }`}
                  title="List View"
                  aria-label="List View"
                >
                  <LayoutList className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('map')}
                  className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
                    viewMode === 'map'
                      ? 'bg-[#007AFF] text-white shadow-xs'
                      : 'text-[#55685F] dark:text-[#A2B3AA] hover:text-[#11241C]'
                  }`}
                  title="Map View"
                  aria-label="Map View"
                >
                  <MapIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Add Shop button in header */}
              <button
                id="btn-header-add-shop"
                onClick={() => navigate('add-shop')}
                className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#007AFF] dark:bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1 shadow-xs active:scale-95 active:bg-[#38BDF8] active:border-[#38BDF8] transition-all cursor-pointer shrink-0"
                title="Register Your Shop"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden min-[400px]:inline whitespace-nowrap">
                  {language === 'bn' ? 'দোকান যোগ' : 'Add Shop'}
                </span>
              </button>
            </div>
          </div>

          {/* Toast Alert */}
          {toastMessage && (
            <div className="bg-blue-700 text-white text-xs font-bold py-1.5 px-3 rounded-xl shadow-md text-center flex items-center justify-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{toastMessage}</span>
            </div>
          )}

          {/* Top-Level Search Bar */}
          <div className="relative w-full min-w-0">
            <Search className="w-4 h-4 text-[#55685F] dark:text-[#A2B3AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="shop-marketplace-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'দোকান, পণ্য (চাল, মিষ্টি, ওষুধ) বা এলাকা খুঁজুন...'
                  : 'Search shops, products (rice, sweets, medicine) or area...'
              }
              className="w-full min-w-0 pl-10 pr-9 py-2.5 bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 rounded-2xl text-xs font-semibold text-[#11241C] dark:text-white placeholder:text-[#8A9A92] dark:placeholder:text-[#657970] focus:outline-none focus:border-[#007AFF] dark:focus:border-blue-500 shadow-2xs transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-gray-300 hover:bg-gray-300 flex items-center justify-center text-[10px] font-black cursor-pointer"
                title="Clear search"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-4 space-y-4 min-w-0">
        {/* Category Filter Cards (Inside scrollable flow for smooth scrolling & clean viewport ratio) */}
        <section className="w-full min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
            <span className="text-[11px] font-bold text-[#55685F] dark:text-[#A2B3AA] flex items-center gap-1 min-w-0">
              <SlidersHorizontal className="w-3 h-3 shrink-0" />
              <span className="truncate">{language === 'bn' ? 'দোকানের ক্যাটাগরি' : 'Shop Categories'}</span>
            </span>
            {selectedCategory !== 'All' && (
              <button
                onClick={() => setSelectedCategory('All')}
                className="text-[11px] font-extrabold text-[#007AFF] dark:text-blue-400 hover:underline cursor-pointer shrink-0"
              >
                {language === 'bn' ? 'সব দেখুন' : 'Show All'}
              </button>
            )}
          </div>

          <div className="w-full min-w-0 flex items-stretch gap-2 overflow-x-auto overscroll-x-contain pb-1.5 pt-0.5 no-scrollbar snap-x touch-pan-x">
            {CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.key;
              const count = getCategoryCount(cat.key);
              return (
                <button
                  key={cat.key}
                  id={`cat-card-${cat.key.replace(/\s+/g, '-').toLowerCase()}`}
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`snap-start px-3 py-2 rounded-2xl shrink-0 transition-colors cursor-pointer flex flex-col justify-between text-left min-w-[104px] max-w-[144px] border ${
                    isSelected
                      ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-sm'
                      : 'bg-white dark:bg-[#1E293B] border-[#E8E4DA] dark:border-white/10 text-[#44554E] dark:text-[#C5D5CC] hover:border-[#007AFF]/40 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 w-full">
                    <span className="text-base leading-none">{cat.icon}</span>
                    <span
                      className={`text-[9px] font-black px-1.5 py-0.5 rounded-full leading-none ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-gray-100 dark:bg-white/5 text-gray-500 dark:text-gray-400'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <div className="mt-1.5 w-full min-w-0">
                    <p className="text-[11px] font-black leading-tight truncate">
                      {language === 'bn' ? cat.labelBn : cat.labelEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quick Action Portals Banner Strip */}
        <section className="grid grid-cols-1 min-[350px]:grid-cols-2 gap-2.5 w-full min-w-0">
          {/* Smart Item Finder Banner */}
          <button
            type="button"
            id="banner-smart-product-search"
            onClick={() => navigate('smart-shopping-search')}
            className="text-left w-full min-w-0 bg-gradient-to-br from-[#eff6ff] to-[#dbeafe] dark:from-[#132B22] dark:to-[#0C1E18] p-3 rounded-2xl border border-blue-200/60 dark:border-blue-800/40 cursor-pointer shadow-2xs hover:border-blue-400 transition-colors active:scale-[0.99]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white dark:bg-blue-900/60 flex items-center justify-center text-blue-800 dark:text-blue-300 shadow-2xs shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-blue-800 dark:text-blue-300 truncate">
                {language === 'bn' ? 'স্মার্ট খোঁজ' : 'Smart Search'}
              </span>
            </div>
            <h4 className="mt-2 text-xs font-black text-[#11241C] dark:text-white leading-tight line-clamp-1">
              {language === 'bn' ? 'পণ্যটি কোথায় পাবেন?' : 'Find Item in Stock'}
            </h4>
            <p className="text-[10px] font-semibold text-[#44554E] dark:text-[#A2B3AA] mt-0.5 line-clamp-2">
              {language === 'bn' ? 'ওষুধ, চাল বা সামগ্রীর দাম ও দোকান' : 'Search specific items across Jalpaiguri'}
            </p>
          </button>

          {/* Merchant Portal Banner */}
          <button
            type="button"
            id="banner-merchant-dashboard"
            onClick={() => navigate('merchant-dashboard')}
            className="text-left w-full min-w-0 bg-gradient-to-br from-[#F5EBE1] to-[#EBDCCE] dark:from-[#251E18] dark:to-[#1C1612] p-3 rounded-2xl border border-amber-200/60 dark:border-amber-800/40 cursor-pointer shadow-2xs hover:border-amber-400 transition-colors active:scale-[0.99]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white dark:bg-amber-900/60 flex items-center justify-center text-amber-800 dark:text-amber-300 shadow-2xs shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-800 dark:text-amber-300 truncate">
                {language === 'bn' ? 'দোকানদার ড্যাশবোর্ড' : 'Merchant Hub'}
              </span>
            </div>
            <h4 className="mt-2 text-xs font-black text-[#11241C] dark:text-white leading-tight line-clamp-1">
              {language === 'bn' ? 'নিজের দোকান পরিচালনা' : 'Manage Your Store'}
            </h4>
            <p className="text-[10px] font-semibold text-[#44554E] dark:text-[#A2B3AA] mt-0.5 line-clamp-2">
              {language === 'bn' ? 'স্টক, দাম আপডেট ও অফার' : 'Products, quick price edit & orders'}
            </p>
          </button>
        </section>

        {/* Filter Chips Bar (Wraps cleanly across screen sizes without extra horizontal scroll) */}
        <section className="flex flex-wrap items-center gap-1.5 w-full min-w-0 text-[11px] font-bold">
          <button
            onClick={() => setOpenNowOnly(!openNowOnly)}
            className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer flex items-center gap-1 ${
              openNowOnly
                ? 'bg-[#007AFF] text-white border-[#007AFF]'
                : 'bg-white dark:bg-[#1E293B] border-[#E8E4DA] dark:border-white/10 text-[#55685F] dark:text-[#A2B3AA]'
            }`}
          >
            <Clock className="w-3 h-3 shrink-0" />
            <span>{language === 'bn' ? 'এখন খোলা' : 'Open Now'}</span>
          </button>

          <button
            onClick={() => setVerifiedOnly(!verifiedOnly)}
            className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer flex items-center gap-1 ${
              verifiedOnly
                ? 'bg-[#007AFF] text-white border-[#007AFF]'
                : 'bg-white dark:bg-[#1E293B] border-[#E8E4DA] dark:border-white/10 text-[#55685F] dark:text-[#A2B3AA]'
            }`}
          >
            <ShieldCheck className="w-3 h-3 shrink-0" />
            <span>{language === 'bn' ? 'যাচাইকৃত দোকান' : 'Verified'}</span>
          </button>

          <button
            onClick={() => setDeliveryOnly(!deliveryOnly)}
            className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer flex items-center gap-1 ${
              deliveryOnly
                ? 'bg-[#007AFF] text-white border-[#007AFF]'
                : 'bg-white dark:bg-[#1E293B] border-[#E8E4DA] dark:border-white/10 text-[#55685F] dark:text-[#A2B3AA]'
            }`}
          >
            <Truck className="w-3 h-3 shrink-0" />
            <span>{language === 'bn' ? 'হোম ডেলিভারি' : 'Home Delivery'}</span>
          </button>

          <button
            onClick={() => setMinRating4(!minRating4)}
            className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer flex items-center gap-1 ${
              minRating4
                ? 'bg-[#007AFF] text-white border-[#007AFF]'
                : 'bg-white dark:bg-[#1E293B] border-[#E8E4DA] dark:border-white/10 text-[#55685F] dark:text-[#A2B3AA]'
            }`}
          >
            <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
            <span>4.5+</span>
          </button>

          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="px-2.5 py-1.5 rounded-full border border-rose-200 dark:border-rose-800/40 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>{language === 'bn' ? 'রিসেট' : 'Reset'}</span>
            </button>
          )}
        </section>

        {/* MAP VIEW */}
        {viewMode === 'map' && (
          <div className="bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-4 shadow-xs space-y-3 w-full min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#11241C] dark:text-white flex items-center gap-1.5 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#007AFF] dark:text-blue-400 shrink-0" />
                <span className="truncate">{language === 'bn' ? 'জলপাইগুড়ির মানচিত্রে দোকান' : 'Jalpaiguri Local Store Map'}</span>
              </span>
              <span className="text-[10px] font-semibold text-[#55685F] dark:text-[#A2B3AA] shrink-0">
                Interactive Map
              </span>
            </div>

            {/* Custom Interactive SVG Jalpaiguri Map with Pins */}
            <div className="relative w-full min-h-[220px] bg-[#f1f5f9] dark:bg-[#0B1713] rounded-2xl overflow-hidden border border-blue-900/10 dark:border-white/10 p-3 flex flex-col justify-between gap-3">
              {/* Map background illustration of Teesta River & Jalpaiguri Grid */}
              <svg className="absolute inset-0 w-full h-full opacity-30 pointer-events-none" xmlns="http://www.w3.org/2000/svg">
                <path d="M 10 180 Q 80 120 140 140 T 260 90 T 360 40" fill="none" stroke="#2B7A68" strokeWidth="12" />
                <path d="M 0 50 L 380 50 M 0 110 L 380 110 M 0 170 L 380 170" stroke="#7CB3A1" strokeWidth="1" strokeDasharray="4 4" />
                <path d="M 80 0 L 80 240 M 180 0 L 180 240 M 280 0 L 280 240" stroke="#7CB3A1" strokeWidth="1" strokeDasharray="4 4" />
              </svg>

              {/* River label */}
              <span className="relative z-10 text-[9px] font-bold text-teal-800 dark:text-teal-400 tracking-wider">
                Teesta River Basin (তিস্তা নদী)
              </span>

              {/* Plot Pins for shops */}
              <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 gap-2 my-auto">
                {filteredShops.slice(0, 6).map((shop) => (
                  <button
                    key={shop.id}
                    onClick={() => openShop(shop)}
                    className="bg-white/95 dark:bg-[#1E293B]/95 border border-[#007AFF]/30 dark:border-blue-500/40 rounded-xl p-2 text-left shadow-sm hover:border-[#007AFF] transition-colors cursor-pointer min-w-0"
                  >
                    <div className="flex items-center gap-1 text-[10px] font-extrabold text-[#007AFF] dark:text-blue-300 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
                      <span className="truncate">{shop.name}</span>
                    </div>
                    <div className="text-[9px] font-semibold text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      {shop.locality}
                    </div>
                  </button>
                ))}
              </div>

              <div className="relative z-10 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold text-[#55685F] dark:text-[#A2B3AA] bg-white/90 dark:bg-black/50 px-2.5 py-1.5 rounded-lg">
                <span>📍 Kadamtala • Dinbazar • DBC Road</span>
                <span className="shrink-0">{filteredShops.length} shops pinned</span>
              </div>
            </div>
          </div>
        )}

        {/* LOCAL HAATS & WATER JAR SUPPLIERS SECTIONS */}
        {filteredHaats.length > 0 && (
          <section className="space-y-2.5 w-full min-w-0">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-black text-[#0F172A] dark:text-white uppercase tracking-wide">
                {language === 'bn' ? 'জলপাইগুড়ির স্থানীয় হাট ও বাজার' : 'Jalpaiguri Local Haats & Markets'}
              </h3>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                {filteredHaats.length} {language === 'bn' ? 'টি' : 'markets'}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredHaats.map((haat) => (
                <div
                  key={haat.id}
                  className="bg-white dark:bg-[#1E293B] border border-sky-200/80 dark:border-sky-800/40 rounded-2xl p-3.5 shadow-2xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-[#0F172A] dark:text-white whitespace-normal">
                        {language === 'bn' && haat.nameBn ? haat.nameBn : haat.name}
                      </h4>
                      <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 mt-0.5">
                        {haat.operatingDays.join(' · ')} • {haat.openingHours}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-900/50 text-sky-700 dark:text-sky-200">
                      {Number.isFinite(haat.distanceKm) && `Approx. ${formatDistanceString(haat.distanceKm)}`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {haat.specialties.slice(0, 4).join(', ')} • {haat.locality}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-slate-400">Checked: {haat.lastVerifiedAt}</span>
                    <button
                      type="button"
                      onClick={() =>
                        navigate('maps-explorer', {
                          viewMode: 'map',
                          autoRoute: true,
                          targetPlace: {
                            id: haat.id,
                            name: haat.name,
                            category: 'Local Haats & Markets',
                            formattedAddress: `${haat.locality}, Jalpaiguri`,
                            lat: haat.lat,
                            lng: haat.lng
                          }
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {language === 'bn' ? 'দিকনির্দেশ' : 'Directions'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {(selectedCategory === 'Drinking Water & Water Jar Suppliers' || filteredWaterSuppliers.length > 0) && (
          <section className="space-y-2.5 w-full min-w-0">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-black text-[#0F172A] dark:text-white uppercase tracking-wide">
                {language === 'bn' ? 'পানীয় জল ও ২০ লিটার জার সরবরাহকারী' : 'Drinking Water & Water Jar Suppliers'}
              </h3>
            </div>
            {filteredWaterSuppliers.length === 0 ? (
              <div className="bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 rounded-2xl p-4 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <p>
                  {language === 'bn'
                    ? 'কোনো যাচাইকৃত পানীয় জলের জার সরবরাহকারী এখনও যুক্ত হয়নি। আপনি সরবরাহকারী হলে আপনার ব্যবসা নিবন্ধন করুন।'
                    : 'No verified water jar suppliers are listed yet for this query. Register your local water supply service to appear here after verification.'}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('add-shop')}
                  className="px-3.5 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer"
                >
                  {language === 'bn' ? 'সরবরাহকারী নিবন্ধন করুন' : 'Register Water Supplier'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredWaterSuppliers.map((sup) => (
                  <div
                    key={sup.id}
                    className="bg-white dark:bg-[#1E293B] border border-sky-200/80 dark:border-sky-800/40 rounded-2xl p-3.5 shadow-2xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-black text-[#0F172A] dark:text-white">{sup.name}</h4>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                          {sup.locality} • Areas: {sup.deliveryAreas.join(', ')}
                        </p>
                      </div>
                      {sup.products?.[0]?.verifiedPriceInr && (
                        <span className="shrink-0 text-[11px] font-black text-sky-700 dark:text-sky-300">
                          ₹{sup.products[0].verifiedPriceInr} / {sup.products[0].unit}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {sup.products.map((p) => p.label).join(' • ')} {sup.openingHours ? `• ${sup.openingHours}` : ''}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[10px] text-slate-400">Updated: {sup.lastVerifiedAt}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openResidentContact(`tel:${sup.phone.replace(/\s+/g, '')}`)}
                          className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-[#007AFF] dark:text-blue-300 text-[11px] font-bold cursor-pointer"
                        >
                          Call
                        </button>
                        {sup.whatsapp && (
                          <button
                            type="button"
                            onClick={() =>
                              openResidentContact(
                                `https://wa.me/91${sup.whatsapp!.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(`Hello ${sup.name}, I found you on MYJPG.`)}`,
                                '_blank'
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            WhatsApp
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SHOP LIST VIEW */}
        {filteredShops.length === 0 && filteredHaats.length === 0 && filteredWaterSuppliers.length === 0 ? (
          <div className="py-10 text-center bg-white dark:bg-[#1E293B] rounded-3xl border border-[#E8E4DA] dark:border-white/10 p-5 sm:p-6 space-y-3 w-full">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center mx-auto text-[#007AFF] dark:text-blue-300 shadow-2xs">
              <Store className="w-7 h-7" />
            </div>
            <h3 className="font-extrabold text-sm text-[#11241C] dark:text-white">
              {language === 'bn' ? 'জলপাইগুড়ি কানেক্টে নতুন দোকান যুক্ত হচ্ছে।' : 'New shops are joining MYJPG.'}
            </h3>
            <p className="text-xs font-semibold text-[#55685F] dark:text-[#A2B3AA] max-w-sm mx-auto">
              {language === 'bn'
                ? 'এই ক্যাটাগরিতে এখনও কোনো দোকান যুক্ত হয়নি বা সার্চের সাথে মেলেনি। আপনি কি এই এলাকার দোকানদার? আজই যুক্ত করুন!'
                : 'No stores currently match this query. Are you a local merchant in Jalpaiguri? Register your shop now.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={handleResetFilters}
                className="px-4 py-2.5 rounded-xl bg-[#FAF8F5] dark:bg-white/5 border border-[#E8E4DA] dark:border-white/10 text-xs font-bold text-[#11241C] dark:text-white hover:bg-gray-100 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{language === 'bn' ? 'ফিল্টার মুছুন' : 'Reset Filters'}</span>
              </button>
              <button
                onClick={() => navigate('add-shop')}
                className="px-4 py-2.5 rounded-xl bg-[#007AFF] dark:bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer active:scale-95 active:bg-[#38BDF8] active:border-[#38BDF8] transition-all shadow-xs"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{language === 'bn' ? 'আপনার দোকান যোগ করুন' : 'Add Your Shop'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 w-full min-w-0">
            {filteredShops.map((shop) => (
              <div
                key={shop.id}
                onClick={() => openShop(shop)}
                className="bg-white dark:bg-[#1E293B] border border-[#E8E4DA] dark:border-white/10 rounded-3xl overflow-hidden shadow-xs hover:border-[#007AFF] dark:hover:border-blue-500 transition-colors cursor-pointer group flex flex-col min-w-0"
              >
                {/* Shop Cover & Status Badges */}
                <div className="relative h-36 sm:h-40 w-full overflow-hidden bg-gray-100 dark:bg-gray-800 shrink-0">
                  <img
                    src={shop.photoUrl || 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?w=600&auto=format&fit=crop&q=80'}
                    alt={shop.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />

                  {/* Gradient Overlay for contrast */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35 pointer-events-none" />

                  {/* Top Bar Badges */}
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                    <span className="bg-slate-900/80 text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full border border-white/20 truncate max-w-[75%]">
                      {shop.category}
                    </span>

                    <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
                      <button
                        onClick={(e) => handleShareShop(shop, e)}
                        className="w-8 h-8 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-black transition-colors cursor-pointer"
                        title="Share Store"
                        aria-label={`Share ${shop.name}`}
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Bottom Bar on Photo: Open/Closed & Verified Badge */}
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-1.5 text-white text-xs font-bold">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black flex items-center gap-1 shrink-0 ${
                          shop.isOpen
                            ? 'bg-blue-600/95 text-white'
                            : 'bg-rose-600/95 text-white'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0"></span>
                        <span>{shop.isOpen ? (language === 'bn' ? 'এখন খোলা' : 'Open') : (language === 'bn' ? 'এখন বন্ধ' : 'Closed')}</span>
                      </span>

                      {shop.isVerified && (
                        <span className="bg-[#007AFF]/95 text-white text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 border border-blue-300/40 shrink-0">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>Verified</span>
                        </span>
                      )}
                    </div>

                    {shop.isFeatured && (
                      <span className="bg-amber-400 text-amber-950 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs shrink-0">
                        <Sparkles className="w-3 h-3 fill-amber-950 shrink-0" />
                        <span>Featured</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Shop Details */}
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-black text-[#11241C] dark:text-white leading-snug group-hover:text-[#007AFF] dark:group-hover:text-blue-400 transition-colors whitespace-normal break-words">
                          {shop.name}
                        </h3>
                        {shop.nameBengali && (
                          <p className="text-[11px] font-bold text-[#55685F] dark:text-[#A2B3AA] truncate">
                            {shop.nameBengali}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0 max-w-[44%] min-w-0">
                        <span className="text-[10px] font-bold text-[#55685F] dark:text-[#A2B3AA] block truncate">
                          📍 {shop.locality}
                        </span>
                        {shop.address && (
                          <span className="text-[10px] text-gray-400 dark:text-gray-500 block truncate">
                            {shop.address}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Highlights row: Delivery & Opening Hours */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-semibold text-[#55685F] dark:text-[#A2B3AA] pt-0.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <Clock className="w-3 h-3 text-gray-400 shrink-0" />
                        <span className="truncate">
                          {shop.openingHours?.open || (shop as any).openingTime || '08:00 AM'} - {shop.openingHours?.close || (shop as any).closingTime || '09:00 PM'}
                        </span>
                      </div>

                      {(shop.deliveryAvailable ?? (shop as any).homeDelivery ?? true) ? (
                        <div className="flex items-center gap-1 text-blue-800 dark:text-blue-300 font-bold shrink-0">
                          <Truck className="w-3 h-3 text-blue-600 shrink-0" />
                          <span>{language === 'bn' ? 'হোম ডেলিভারি আছে' : 'Home Delivery'}</span>
                        </div>
                      ) : (
                        <span className="text-gray-400 shrink-0">{language === 'bn' ? 'দোকানে এসে সংগ্রহ' : 'In-Store Pickup'}</span>
                      )}
                    </div>
                  </div>

                  {/* Rating and Actions Row */}
                  <div className="pt-2.5 border-t border-[#F0ECE1] dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                    {/* Rating */}
                    <div className="flex items-center gap-1 shrink-0">
                      {shop.rating > 0 ? <div className="flex items-center gap-0.5 bg-[#FAF8F5] dark:bg-white/5 border border-[#E8E4DA] dark:border-white/10 px-2 py-1 rounded-lg">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                        <span className="text-xs font-black text-[#11241C] dark:text-white">{shop.rating}</span>
                        <span className="text-[10px] text-[#73827B] dark:text-[#A2B3AA]">({shop.reviewCount || 0})</span>
                      </div> : <span className="text-[10px] text-slate-500">{language === 'bn' ? 'রেটিং নেই' : 'Not rated'}</span>}
                    </div>

                    {/* Action Buttons: Call & WhatsApp & View Store */}
                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      {shop.source !== 'openstreetmap' && <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const ph = shop.phone || (shop as any).ownerPhone || '+919832011094';
                          openResidentContact(`tel:${ph.replace(/\s+/g, '')}`);
                        }}
                        className="w-9 h-9 rounded-xl bg-[#dbeafe] dark:bg-blue-900/30 text-[#007AFF] dark:text-blue-300 hover:bg-blue-200 active:scale-95 active:bg-[#38BDF8] active:border-[#38BDF8] transition-all cursor-pointer border border-blue-200/50 dark:border-blue-800/40 flex items-center justify-center shrink-0"
                        title="Call Store"
                        aria-label={`Call ${shop.name}`}
                      >
                        <Phone className="w-4 h-4" />
                      </button>}

                      {shop.source !== 'openstreetmap' && <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const msg = encodeURIComponent(`Nomoshkar! I found your shop ${shop.name} on MYJPG. Are you open right now?`);
                          const waPhone = (shop.whatsappNumber || shop.phone || (shop as any).ownerPhone || '9832011094').replace(/\D/g, '');
                          openResidentContact(`https://wa.me/91${waPhone.slice(-10)}?text=${msg}`, '_blank');
                        }}
                        className="w-9 h-9 rounded-xl bg-blue-600 text-white hover:bg-blue-700 active:scale-95 active:bg-[#38BDF8] active:border-[#38BDF8] transition-all cursor-pointer shadow-2xs flex items-center justify-center shrink-0"
                        title="Chat on WhatsApp"
                        aria-label={`WhatsApp ${shop.name}`}
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>}

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openShop(shop);
                        }}
                        className="h-9 px-3 rounded-xl bg-[#007AFF] dark:bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer active:scale-95 active:bg-[#38BDF8] active:border-[#38BDF8] transition-all shrink-0 whitespace-nowrap"
                      >
                        <span>{language === 'bn' ? (shop.source === 'openstreetmap' ? 'তালিকা দেখুন' : 'পণ্য দেখুন') : (shop.source === 'openstreetmap' ? 'View Listing' : 'View Store')}</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Non-overlapping In-Flow Merchant Registration CTA */}
        <section className="rounded-3xl bg-gradient-to-r from-[#eff6ff] to-[#dbeafe] dark:from-[#0F1F3A] dark:to-[#13294B] border border-blue-200/80 dark:border-blue-800/50 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 w-full">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-[#11241C] dark:text-white leading-snug">
              {language === 'bn' ? 'জলপাইগুড়িতে আপনার নিজের দোকান আছে?' : 'Own a local store in Jalpaiguri?'}
            </h3>
            <p className="text-xs font-semibold text-[#44554E] dark:text-[#A2B3AA] mt-0.5">
              {language === 'bn'
                ? 'কয়েক মিনিটে আপনার দোকান ও পণ্য তালিকাভুক্ত করুন।'
                : 'List your shop and products on MYJPG to reach nearby customers.'}
            </p>
          </div>
          <button
            id="btn-floating-add-shop"
            onClick={() => navigate('add-shop')}
            className="w-full sm:w-auto shrink-0 bg-[#007AFF] hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700 text-white px-4 py-2.5 rounded-2xl shadow-sm flex items-center justify-center gap-2 font-black text-xs cursor-pointer active:scale-95 active:bg-[#38BDF8] transition-all"
            title="Register Your Shop on MYJPG"
          >
            <Plus className="w-4 h-4 text-white stroke-[2.8] shrink-0" />
            <span className="whitespace-nowrap">
              {language === 'bn' ? 'আপনার দোকান যোগ করুন' : 'Add Your Shop'}
            </span>
          </button>
        </section>
      </div>
    </div>
  );
};
