import { openResidentContact, isDeveloperTestMode, isActiveDeveloperTestSession } from '../../lib/developerTestMode';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Search,
  Plus,
  MapPin,
  Clock,
  Star,
  CheckCircle2,
  Bookmark,
  Map as MapIcon,
  LayoutList,
  SlidersHorizontal,
  Navigation,
  ChevronRight,
  ChevronDown,
  Utensils,
  Coffee,
  Flame,
  Cookie,
  CakeSlice,
  Building2,
  IceCream2,
  Soup,
  X,
  RefreshCw,
  Loader2,
  Share2,
  BookOpen,
  RotateCcw,
  Store,
  GitCompareArrows,
  Phone,
  ShieldCheck,
  Leaf,
  IndianRupee
} from 'lucide-react';
import {
  AdvancedMarker,
  Map as GoogleMapCanvas,
  Pin,
  useMap
} from '@vis.gl/react-google-maps';
import { setDoc, doc, deleteDoc, collection, query, where, onSnapshot } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import { useLocation } from '../../context/LocationContext';
import { useTheme } from '../../context/ThemeContext';
import { Restaurant } from '../../types';
import {
  DINING_CATEGORIES,
  getPrimaryCategoryMeta,
  matchesDiningCategory
} from '../../utils/diningCategories';
import {
  DiningSyncState,
  buildRecommendationSections,
  fetchDiscoveredDining,
  getLocalSavedRestaurantIds,
  getRecentlyViewedRestaurantIds,
  getSandboxRestaurants,
  mergeAndDedupeRestaurants,
  pushRecentlyViewedRestaurantId,
  saveSandboxRestaurant,
  setLocalSavedRestaurantIds
} from '../../utils/diningDiscoveryClient';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';
import { DiningEditorialOverride, applyDiningOverride } from '../../utils/diningOverrides';
import { DiningPhoto } from './DiningPhoto';

function getCategoryIcon(key: string) {
  switch (key) {
    case 'All Dining':
      return Utensils;
    case 'Restaurants':
      return Utensils;
    case 'Cafés & Coffee Shops':
      return Coffee;
    case 'Dhaba':
      return Flame;
    case 'Bakeries':
      return CakeSlice;
    case 'Sweets & Mishti Shops':
      return Cookie;
    case 'Street Food':
      return Flame;
    case 'Fast Food':
      return Flame;
    case 'Hotels & Dining':
      return Building2;
    case 'Ice Cream & Desserts':
      return IceCream2;
    case 'Tea & Snacks':
      return Coffee;
    case 'Biryani & Rolls':
      return Soup;
    case 'Chinese & Momos':
      return Soup;
    case 'Home Kitchens':
      return Utensils;
    case 'Tiffin Services':
      return Soup;
    case 'Home Bakers':
      return CakeSlice;
    case 'Catering Services':
      return Building2;
    case 'Takeaway & Delivery':
      return Flame;
    default:
      return Utensils;
  }
}

const DiningMapBoundsFitter: React.FC<{
  spots: Restaurant[];
  userLat: number;
  userLng: number;
  selectedSpot: Restaurant | null;
}> = ({ spots, userLat, userLng, selectedSpot }) => {
  const map = useMap();

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    if (selectedSpot) {
      map.panTo({ lat: selectedSpot.lat, lng: selectedSpot.lng });
      if ((map.getZoom() || 13) < 15) map.setZoom(15);
      return;
    }
    if (spots.length === 0) {
      map.panTo({ lat: userLat, lng: userLng });
      map.setZoom(14);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat: userLat, lng: userLng });
    spots.slice(0, 40).forEach((s) => bounds.extend({ lat: s.lat, lng: s.lng }));
    map.fitBounds(bounds, { top: 44, right: 40, bottom: 56, left: 40 });
  }, [map, spots, userLat, userLng, selectedSpot]);

  return null;
};

export const DiningMarketplaceView: React.FC = () => {
  const { navigate, goBack, navParams } = useNav();
  const { firebaseUser } = useAuth();
  const { language } = useLanguage();
  const isBengali = language === 'bn';
  const { restaurants: firestoreRestaurants } = useApp();
  const { location, setIsLocationSelectorOpen } = useLocation();
  const { isDarkMode } = useTheme();
  const { apiKey: mapsApiKey, isLoading: isMapsKeyLoading } = useGoogleMapsApiKey();
  const isSandbox = isDeveloperTestMode() || isActiveDeveloperTestSession();

  // Separate real GPS from simulated location (handled via useLocation mode)
  const userLat =
    typeof location?.lat === 'number' && Number.isFinite(location.lat)
      ? location.lat
      : JALPAIGURI_CORE_CENTER.lat;
  const userLng =
    typeof location?.lng === 'number' && Number.isFinite(location.lng)
      ? location.lng
      : JALPAIGURI_CORE_CENTER.lng;
  const localityLabel =
    location?.locality || location?.addressDetails?.neighbourhood || location?.city || 'Jalpaiguri';

  // Discovery state
  const [discovered, setDiscovered] = useState<Restaurant[]>([]);
  const [syncState, setSyncState] = useState<DiningSyncState | null>(null);
  const [isLoadingDiscovery, setIsLoadingDiscovery] = useState(true);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [sandboxItems, setSandboxItems] = useState<Restaurant[]>(() =>
    isSandbox ? getSandboxRestaurants() : []
  );

  // Controls
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedCategory, setSelectedCategory] = useState<string>('All Dining');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (typeof navParams?.category === 'string' && navParams.category.trim()) {
      setSelectedCategory(navParams.category.trim());
    }
    if (typeof navParams?.query === 'string' && navParams.query.trim()) {
      setSearchInput(navParams.query.trim());
      setSearchQuery(navParams.query.trim());
    }
  }, [navParams?.category, navParams?.query]);
  const [showFiltersModal, setShowFiltersModal] = useState(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [selectedMapSpot, setSelectedMapSpot] = useState<Restaurant | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(18);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Filter values
  const [radiusKm, setRadiusKm] = useState<number>(0); // 0 = Any inside Jalpaiguri
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [minRating, setMinRating] = useState<number>(0);
  const [maxPriceLevel, setMaxPriceLevel] = useState<number>(0);
  const [vegOnly, setVegOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  // Saved, recently viewed, compare
  const [savedIds, setSavedIds] = useState<string[]>(() => getLocalSavedRestaurantIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentlyViewedRestaurantIds());
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Missing place form
  const [missingForm, setMissingForm] = useState({
    name: '',
    category: 'Restaurants',
    locality: localityLabel,
    address: '',
    phone: '',
    description: ''
  });
  const [submittingMissing, setSubmittingMissing] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setVisibleLimit(18);
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Reset pagination on filter/category change
  useEffect(() => {
    setVisibleLimit(18);
  }, [selectedCategory, radiusKm, openNowOnly, minRating, maxPriceLevel, vegOnly, verifiedOnly]);

  // Load multi-source Jalpaiguri food discovery directory
  const loadDiscovery = useCallback(
    async (force = false, signal?: AbortSignal) => {
      setIsLoadingDiscovery(true);
      setDiscoveryError(null);
      try {
        const res = await fetchDiscoveredDining({ force, signal });
        setDiscovered(res.businesses || []);
        setSyncState(res.syncState);
        if (res.syncState.failedRequests > 0) {
          setDiscoveryError(res.syncState.lastError || (isBengali
            ? 'কিছু লাইভ খাবারের তথ্যসূত্র সাময়িকভাবে ব্যর্থ হয়েছে। আগে পাওয়া যাচাইকৃত তালিকা দেখানো হচ্ছে।'
            : 'Some live dining sources failed. Available verified listings are still shown.'));
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setDiscoveryError(
          isBengali
            ? 'ডিসকভারি সার্ভার থেকে নতুন তথ্য লোড করা যায়নি; সংরক্ষিত তালিকা দেখানো হচ্ছে।'
            : 'Unable to refresh online dining directory right now. Showing available verified listings.'
        );
      } finally {
        setIsLoadingDiscovery(false);
      }
    },
    [isBengali]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDiscovery(false, controller.signal);
    return () => controller.abort();
  }, [loadDiscovery]);

  // Sync saved restaurants with Firestore for authenticated residents (isolated from sandbox)
  useEffect(() => {
    if (!firebaseUser || isSandbox) return;
    const q = query(collection(db, 'savedRestaurants'), where('userId', '==', firebaseUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const ids = snap.docs.map((d) => String(d.data().restaurantId || d.id));
        setSavedIds(ids);
        setLocalSavedRestaurantIds(ids);
      },
      () => {}
    );
    return () => unsub();
  }, [firebaseUser, isSandbox]);

  // Real-time admin editorial overrides (highest content priority; never overwritten by refreshes)
  const [overridesMap, setOverridesMap] = useState<Record<string, DiningEditorialOverride>>({});
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'dining_overrides'),
      (snap) => {
        const next: Record<string, DiningEditorialOverride> = {};
        snap.docs.forEach((d) => {
          next[d.id] = { id: d.id, ...(d.data() as any) };
        });
        setOverridesMap(next);
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // Combined, deduplicated directory with admin editorial overrides applied
  const allBusinesses = useMemo(() => {
    const localItems = isSandbox ? [...sandboxItems, ...(firestoreRestaurants || [])] : firestoreRestaurants || [];
    return mergeAndDedupeRestaurants(localItems, discovered, userLat, userLng)
      .map((item) => applyDiningOverride(item, overridesMap[item.id]))
      .filter((item) => !item._isHidden && !item._isArchived);
  }, [firestoreRestaurants, discovered, sandboxItems, isSandbox, userLat, userLng, overridesMap]);

  // Category counts for chips
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { 'All Dining': allBusinesses.length };
    for (const cat of DINING_CATEGORIES) {
      if (cat.key === 'All Dining') continue;
      counts[cat.key] = allBusinesses.filter((b) => matchesDiningCategory(b, cat.key)).length;
    }
    return counts;
  }, [allBusinesses]);

  // Filtered businesses driving list, search, counts & map pins immediately
  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return allBusinesses
      .filter((b) => {
        if (!matchesDiningCategory(b, selectedCategory)) return false;
        if (radiusKm > 0 && (b.distanceKm ?? 999) > radiusKm) return false;
        if (openNowOnly && b.isOpen !== true) return false;
        if (minRating > 0 && (b.rating || 0) < minRating) return false;
        if (maxPriceLevel > 0 && (b.priceLevel || 99) > maxPriceLevel) return false;
        if (vegOnly && !b.facilities?.vegOptions && !matchesDiningCategory(b, 'Sweets & Mishti Shops')) return false;
        if (verifiedOnly && b.source !== 'myjpg' && !b.isVerified) return false;

        if (q) {
          const hay = [
            b.name,
            b.nameBengali,
            b.locality,
            b.address,
            b.category,
            ...(b.categories || []),
            ...(b.cuisineTypes || []),
            b.description,
            ...(b.menuItems || []).map((m) => m.name)
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
  }, [allBusinesses, selectedCategory, radiusKm, openNowOnly, minRating, maxPriceLevel, vegOnly, verifiedOnly, searchQuery]);

  // Dynamic GPS-aware recommendation carousels
  const recommendationSections = useMemo(
    () => buildRecommendationSections(filteredBusinesses, selectedCategory),
    [filteredBusinesses, selectedCategory]
  );

  // Saved & Recently Viewed lists
  const savedBusinesses = useMemo(
    () => allBusinesses.filter((b) => savedIds.includes(b.id) || (b.placeId && savedIds.includes(b.placeId))),
    [allBusinesses, savedIds]
  );
  const recentBusinesses = useMemo(
    () =>
      recentIds
        .map((id) => allBusinesses.find((b) => b.id === id))
        .filter((x): x is Restaurant => Boolean(x))
        .slice(0, 8),
    [recentIds, allBusinesses]
  );
  const compareBusinesses = useMemo(
    () => compareIds.map((id) => allBusinesses.find((b) => b.id === id)).filter((x): x is Restaurant => Boolean(x)),
    [compareIds, allBusinesses]
  );

  const activeFilterCount =
    (radiusKm > 0 ? 1 : 0) +
    (openNowOnly ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (maxPriceLevel > 0 ? 1 : 0) +
    (vegOnly ? 1 : 0) +
    (verifiedOnly ? 1 : 0);

  const handleResetAll = () => {
    setSelectedCategory('All Dining');
    setSearchInput('');
    setSearchQuery('');
    setRadiusKm(0);
    setOpenNowOnly(false);
    setMinRating(0);
    setMaxPriceLevel(0);
    setVegOnly(false);
    setVerifiedOnly(false);
  };

  const handleToggleSave = async (item: Restaurant, e: React.MouseEvent) => {
    e.stopPropagation();
    const id = item.id;
    const exists = savedIds.includes(id);
    const next = exists ? savedIds.filter((x) => x !== id) : [id, ...savedIds];
    setSavedIds(next);
    setLocalSavedRestaurantIds(next);
    showToast(
      exists
        ? isBengali
          ? 'সংরক্ষিত তালিকা থেকে সরানো হয়েছে'
          : 'Removed from saved'
        : isBengali
        ? 'সংরক্ষিত তালিকায় যুক্ত হয়েছে'
        : 'Saved to your favourites'
    );

    if (firebaseUser && !isSandbox) {
      const docId = `${firebaseUser.uid}_${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      try {
        if (exists) {
          await deleteDoc(doc(db, 'savedRestaurants', docId));
        } else {
          await setDoc(doc(db, 'savedRestaurants', docId), {
            userId: firebaseUser.uid,
            restaurantId: id,
            name: item.name,
            category: item.category,
            locality: item.locality,
            savedAt: new Date().toISOString()
          });
        }
      } catch {}
    }
  };

  const handleToggleCompare = (item: Restaurant, e: React.MouseEvent) => {
    e.stopPropagation();
    setCompareIds((prev) => {
      if (prev.includes(item.id)) return prev.filter((x) => x !== item.id);
      if (prev.length >= 3) {
        showToast(isBengali ? 'সর্বাধিক ৩টি তুলনা করা যাবে' : 'Compare up to 3 places at a time');
        return prev;
      }
      return [...prev, item.id];
    });
  };

  const handleOpenDetails = (item: Restaurant) => {
    pushRecentlyViewedRestaurantId(item.id);
    setRecentIds(getRecentlyViewedRestaurantIds());
    navigate('restaurant-detail', { restaurantId: item.id, restaurantData: item });
  };

  const handleDirections = (item: Restaurant, e?: React.MouseEvent) => {
    e?.stopPropagation();
    navigate('maps-explorer', {
      viewMode: 'map',
      autoRoute: true,
      targetPlace: {
        id: item.id,
        placeId: item.placeId || item.id,
        name: item.name,
        category: 'Cafés & Dining',
        subcategory: item.category,
        formattedAddress: item.address || item.locality,
        lat: item.lat,
        lng: item.lng,
        phone: item.phone,
        distanceText: item.distanceText
      }
    });
  };

  const handleShare = (item: Restaurant, e: React.MouseEvent) => {
    e.stopPropagation();
    const text = `${item.name} — ${item.locality}, Jalpaiguri${item.rating ? ` (${item.rating}★)` : ''}`;
    if (navigator.share) {
      navigator.share({ title: `${item.name} • MYJPG`, text, url: window.location.href }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      showToast(isBengali ? 'বিবরণ কপি হয়েছে!' : 'Copied to clipboard!');
    }
  };

  const handleSubmitMissing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!missingForm.name.trim() || !missingForm.locality.trim()) {
      showToast(isBengali ? 'নাম ও এলাকা লিখুন' : 'Enter business name and locality.');
      return;
    }
    setSubmittingMissing(true);
    try {
      const nowIso = new Date().toISOString();
      const newId = `user_food_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const record: Restaurant = {
        id: newId,
        ownerId: firebaseUser?.uid || 'community_submitter',
        ownerName: firebaseUser?.displayName || 'Community Member',
        ownerPhone: missingForm.phone.trim(),
        phone: missingForm.phone.trim() || undefined,
        name: missingForm.name.trim(),
        category: missingForm.category,
        categories: [missingForm.category],
        cuisineTypes: [],
        description: missingForm.description.trim() || `${missingForm.category} in ${missingForm.locality}, Jalpaiguri.`,
        locality: missingForm.locality.trim(),
        address: missingForm.address.trim() || `${missingForm.locality.trim()}, Jalpaiguri`,
        pincode: '735101',
        lat: userLat,
        lng: userLng,
        paymentMethods: [],
        isVerified: false,
        status: isSandbox ? 'verified' : 'pending',
        verificationStatus: isSandbox ? 'verified' : 'pending',
        source: 'user_submitted',
        sourceAttribution: 'MYJPG Community Submission',
        lastVerifiedAt: nowIso,
        claimStatus: 'unclaimed',
        isOpen: undefined,
        rating: 0,
        reviewCount: 0,
        subscriptionPlan: 'free',
        createdAt: nowIso,
        updatedAt: nowIso
      };

      if (isSandbox) {
        saveSandboxRestaurant(record);
        setSandboxItems(getSandboxRestaurants());
        showToast('Added in Developer Test Sandbox (not saved to production).');
      } else {
        if (!firebaseUser) {
          showToast(isBengali ? 'সাবমিট করতে সাইন ইন করুন' : 'Please sign in to submit a missing place.');
          navigate('auth');
          return;
        }
        await setDoc(doc(db, 'restaurants', newId), record);
        showToast(
          isBengali
            ? 'সাবমিট হয়েছে! অ্যাডমিন অনুমোদনের পর দেখা যাবে।'
            : 'Submitted for admin verification! Thank you.'
        );
      }

      setMissingForm({ name: '', category: 'Restaurants', locality: localityLabel, address: '', phone: '', description: '' });
      setShowAddModal(false);
    } catch {
      showToast(isBengali ? 'সাবমিট করা যায়নি' : 'Could not submit right now. Please try again.');
    } finally {
      setSubmittingMissing(false);
    }
  };

  // Pick spotlight recommendation carousel vs full listing grid
  const showCarousels = !searchQuery && activeFilterCount === 0 && viewMode === 'list';

  return (
    <div className="min-h-full bg-gradient-to-b from-[#EFF6FF] via-[#F7FBFF] to-white dark:from-[#060E1F] dark:via-[#0B152B] dark:to-[#091224] pb-28 max-w-md mx-auto w-full select-none overflow-x-clip">
      {/* Compact Two-Row Header — Full Untruncated "Cafés & Dining" Title, MYJPG Light Blue Gradient */}
      <header className="sticky top-0 z-30 bg-gradient-to-br from-[#DBEAFE]/95 via-[#EFF6FF]/95 to-[#F8FCFF]/95 dark:from-[#0B1D3B]/95 dark:via-[#0D1A33]/95 dark:to-[#091224]/95 backdrop-blur-lg px-4 pt-4 pb-3 border-b border-sky-200/80 dark:border-sky-800/40 shadow-xs">
        {/* Row 1: Back + Full Title & Locality + Saved / Map Toggle */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <button
              type="button"
              onClick={goBack}
              className="mt-0.5 w-9 h-9 shrink-0 rounded-full bg-white/95 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 flex items-center justify-center text-slate-800 dark:text-sky-100 shadow-xs hover:bg-sky-50 active:scale-95 transition-all cursor-pointer"
              aria-label="Go Back"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.4]" />
            </button>

            <div className="min-w-0">
              <h1 className="text-[19px] font-black text-slate-900 dark:text-white leading-tight whitespace-nowrap">
                {isBengali ? 'ক্যাফে ও রেস্তোরাঁ' : 'Cafés & Dining'}
              </h1>
              <button
                type="button"
                onClick={() => setIsLocationSelectorOpen(true)}
                className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] font-bold text-sky-700 dark:text-sky-300 hover:text-sky-900 dark:hover:text-sky-200 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 shrink-0 text-sky-500" />
                <span className="truncate max-w-[180px]">{localityLabel}, Jalpaiguri</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
            <button
              type="button"
              onClick={() => setShowSavedDrawer(true)}
              className="relative w-9 h-9 rounded-xl bg-white/95 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 flex items-center justify-center text-slate-700 dark:text-sky-100 hover:border-sky-400 active:scale-95 transition-all cursor-pointer"
              title={isBengali ? 'সংরক্ষিত' : 'Saved'}
              aria-label="Saved restaurants"
            >
              <Bookmark className={`w-4 h-4 ${savedIds.length > 0 ? 'fill-sky-500 text-sky-500' : ''}`} />
              {savedIds.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[9px] font-black flex items-center justify-center">
                  {savedIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'map' ? 'list' : 'map')}
              className={`h-9 px-2.5 rounded-xl border flex items-center gap-1 text-[11px] font-extrabold transition-all active:scale-95 cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white border-transparent shadow-sm shadow-sky-500/25'
                  : 'bg-white/95 dark:bg-[#132342] border-sky-200 dark:border-sky-700/50 text-slate-700 dark:text-sky-100'
              }`}
              title={viewMode === 'map' ? 'List View' : 'Map View'}
            >
              {viewMode === 'map' ? <LayoutList className="w-4 h-4" /> : <MapIcon className="w-4 h-4" />}
              <span className="hidden xs:inline">{viewMode === 'map' ? 'List' : 'Map'}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Full-Width Search Bar + Filter Button */}
        <div className="mt-3 flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-sky-600 dark:text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="dining-search-input"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                isBengali
                  ? 'রেস্তোরাঁ, ক্যাফে, এলাকা বা খাবার খুঁজুন...'
                  : 'Search restaurants, cafés or food...'
              }
              className="w-full pl-10 pr-8 py-2.5 bg-white dark:bg-[#132342] border border-sky-200/90 dark:border-sky-700/50 rounded-2xl text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-300/50 focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-500 shadow-xs"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-200 flex items-center justify-center cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersModal(true)}
            className={`relative w-10 h-10 shrink-0 rounded-2xl border flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              activeFilterCount > 0
                ? 'bg-gradient-to-br from-sky-500 to-blue-600 text-white border-transparent shadow-sm'
                : 'bg-white dark:bg-[#132342] border-sky-200/90 dark:border-sky-700/50 text-sky-700 dark:text-sky-200'
            }`}
            aria-label="Filters"
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-900 text-white text-[9px] font-black flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Toast */}
        {toastMsg && (
          <div className="mt-2 bg-gradient-to-r from-sky-600 to-blue-700 text-white text-xs font-bold py-1.5 px-3 rounded-xl shadow-md text-center animate-fade-up flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}
      </header>

      <div className="px-4 pt-3.5 space-y-5">
        {isSandbox && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-700/50 px-3 py-2 text-[11px] font-bold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>Developer Test Mode — simulated location active; new submissions stay local.</span>
          </div>
        )}

        {/* Horizontally Scrollable 13 Food Category Cards */}
        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar snap-x snap-mandatory scroll-smooth touch-pan-x -mx-4 px-4">
          {DINING_CATEGORIES.map((cat) => {
            const Icon = getCategoryIcon(cat.key);
            const isSelected = selectedCategory === cat.key;
            const count = categoryCounts[cat.key] ?? 0;
            return (
              <button
                key={cat.key}
                type="button"
                id={`dining-cat-${cat.key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                onClick={() => setSelectedCategory(cat.key)}
                className={`snap-start shrink-0 min-w-[78px] px-2.5 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all duration-200 active:scale-95 cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-br from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] text-white border-sky-400 shadow-md shadow-sky-500/25'
                    : 'bg-white dark:bg-[#11203B] border-sky-200/80 dark:border-sky-800/50 text-slate-700 dark:text-sky-100 hover:border-sky-400 shadow-xs'
                }`}
              >
                <Icon className={`w-5 h-5 ${isSelected ? 'text-white' : 'text-sky-600 dark:text-sky-300'}`} />
                <span className="text-[11px] font-extrabold leading-tight whitespace-nowrap">
                  {isBengali ? cat.labelBn.split(' ')[0] : cat.shortEn}
                </span>
                <span
                  className={`text-[9px] font-black px-1.5 py-0.2 rounded-full leading-tight ${
                    isSelected
                      ? 'bg-white/25 text-white'
                      : 'bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Two-Column Hero Cards: Explore Nearby & Owner Hub */}
        <div className="grid grid-cols-2 gap-3 animate-fade-up">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'map' ? 'list' : 'map')}
            className="text-left rounded-3xl p-4 bg-gradient-to-br from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] border border-sky-300/60 shadow-md shadow-sky-500/20 hover:shadow-lg active:scale-[0.98] transition-all cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-white/25 flex items-center justify-center text-white">
              <MapPin className="w-4 h-4" />
            </div>
            <h2 className="mt-2.5 text-[14px] font-black text-white leading-tight">
              {viewMode === 'map'
                ? isBengali
                  ? 'লিস্টে ফিরুন'
                  : 'View All List'
                : isBengali
                ? 'আশেপাশে দেখুন'
                : 'Explore Nearby'}
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-sky-50/90">
              {isBengali ? 'আপনার আশেপাশের খাবার' : 'Discover food around you'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('restaurant-dashboard')}
            className="text-left rounded-3xl p-4 bg-gradient-to-br from-white via-[#EFF6FF] to-[#DBEAFE] dark:from-[#122645] dark:via-[#10203B] dark:to-[#0C182D] border border-sky-200/90 dark:border-sky-700/50 shadow-xs hover:border-sky-400 active:scale-[0.98] transition-all cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-sky-100 dark:bg-sky-900/70 flex items-center justify-center text-sky-700 dark:text-sky-300">
              <Store className="w-4 h-4" />
            </div>
            <h2 className="mt-2.5 text-[14px] font-black text-slate-900 dark:text-white leading-tight">
              {isBengali ? 'ওনার হাব' : 'Owner Hub'}
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-600 dark:text-sky-200/75">
              {isBengali ? 'দোকান ও মেনু পরিচালনা' : 'Manage your restaurant'}
            </p>
          </button>
        </div>

        {/* Refresh / Coverage Meta Strip */}
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold text-slate-500 dark:text-sky-300/75 px-0.5">
          <div className="min-w-0 truncate">
            {isLoadingDiscovery ? (
              <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300">
                <Loader2 className="w-3 h-3 animate-spin" />
                {isBengali ? 'জলপাইগুড়ির খাবার খোঁজা হচ্ছে...' : 'Discovering Jalpaiguri food spots...'}
              </span>
            ) : syncState?.lastRefreshedAt ? (
              <span>
                {filteredBusinesses.length} {isBengali ? 'টি স্থান' : 'places'} • Updated{' '}
                {new Date(syncState.lastRefreshedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            ) : (
              <span>{filteredBusinesses.length} {isBengali ? 'টি স্থান' : 'places listed'}</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="text-sky-700 dark:text-sky-300 font-extrabold hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>{isBengali ? 'যোগ করুন' : 'Add Missing'}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadDiscovery(true)}
              disabled={isLoadingDiscovery}
              className="p-1 rounded-lg bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
              title="Refresh directory"
              aria-label="Refresh directory"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDiscovery ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {discoveryError && (
          <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/50 rounded-2xl px-3.5 py-2.5">
            {discoveryError}
          </div>
        )}

        {/* LIVE FOOD DISCOVERY MAP */}
        {viewMode === 'map' && (
          <section className="animate-fade-up bg-white dark:bg-[#0F1C36] border border-sky-200/80 dark:border-sky-800/50 rounded-3xl p-3 shadow-sm space-y-3">
            <div className="flex items-center justify-between px-1">
              <div className="min-w-0">
                <h2 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sky-600" />
                  <span className="truncate">
                    {selectedCategory === 'All Dining' ? 'All Food Spots' : selectedCategory} • {filteredBusinesses.length}
                  </span>
                </h2>
                <p className="text-[10px] font-semibold text-slate-500 dark:text-sky-300/70">
                  {isBengali ? 'পিন ট্যাপ করুন বিস্তারিত দেখতে' : 'Tap any marker for details & directions'}
                </p>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {[0, 1, 3, 5].map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => setRadiusKm(km)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                      radiusKm === km
                        ? 'bg-sky-600 text-white'
                        : 'bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-200'
                    }`}
                  >
                    {km === 0 ? 'All' : `${km}km`}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full h-96 rounded-2xl overflow-hidden border border-sky-200/80 dark:border-sky-800/50 bg-sky-50 dark:bg-[#0B162C]">
              {isMapsKeyLoading ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-300">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Loading Google Maps...</span>
                </div>
              ) : !mapsApiKey ? (
                <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs font-bold text-slate-600 dark:text-sky-200">
                  Google Maps API key is required for the live food map.
                </div>
              ) : (
                <MyJpgMapsProvider apiKey={mapsApiKey}>
                  <GoogleMapCanvas
                    mapId={DEFAULT_GOOGLE_MAP_ID}
                    defaultCenter={{ lat: userLat, lng: userLng }}
                    defaultZoom={14}
                    colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
                    gestureHandling="greedy"
                    streetViewControl={false}
                    mapTypeControl={false}
                    internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
                    className="w-full h-full"
                  >
                    <DiningMapBoundsFitter
                      spots={filteredBusinesses}
                      userLat={userLat}
                      userLng={userLng}
                      selectedSpot={selectedMapSpot}
                    />
                    <AdvancedMarker position={{ lat: userLat, lng: userLng }} title="Your Location">
                      <div className="relative flex items-center justify-center">
                        <span className="absolute w-7 h-7 rounded-full bg-sky-500/35 animate-ping-slow" />
                        <span className="w-4 h-4 rounded-full bg-[#0284C7] border-[2.5px] border-white shadow-md" />
                      </div>
                    </AdvancedMarker>
                    {filteredBusinesses.map((item) => {
                      const meta = getPrimaryCategoryMeta(item.category);
                      const isSel = selectedMapSpot?.id === item.id;
                      return (
                        <AdvancedMarker
                          key={item.id}
                          position={{ lat: item.lat, lng: item.lng }}
                          title={`${item.name} (${item.distanceText})`}
                          onClick={() => setSelectedMapSpot(item)}
                        >
                          <Pin
                            background={isSel ? '#0F172A' : meta.markerColor}
                            borderColor="#FFFFFF"
                            glyphColor="#FFFFFF"
                            scale={isSel ? 1.25 : 0.92}
                          />
                        </AdvancedMarker>
                      );
                    })}
                  </GoogleMapCanvas>
                </MyJpgMapsProvider>
              )}
            </div>

            {selectedMapSpot && (
              <div
                onClick={() => handleOpenDetails(selectedMapSpot)}
                className="animate-fade-up bg-gradient-to-br from-[#EFF6FF] to-white dark:from-[#132544] dark:to-[#0E1C36] border border-sky-300/80 dark:border-sky-700/60 rounded-2xl overflow-hidden shadow-md cursor-pointer"
              >
                <div className="flex gap-3 p-3">
                  <div className="w-24 h-20 rounded-xl overflow-hidden shrink-0 bg-sky-100">
                    <DiningPhoto
                      src={selectedMapSpot.photoUrl}
                      placeId={selectedMapSpot.placeId}
                      photoRef={selectedMapSpot.photoRef}
                      category={selectedMapSpot.category}
                      alt={selectedMapSpot.name}
                      width={320}
                      height={240}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                      {selectedMapSpot.name}
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-300/75 truncate">
                      {selectedMapSpot.category} • {selectedMapSpot.locality}
                    </p>
                    <div className="mt-1 flex items-center gap-2.5 text-[11px] font-bold">
                      {selectedMapSpot.rating > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-slate-800 dark:text-white">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {selectedMapSpot.rating.toFixed(1)}
                        </span>
                      )}
                      <span className="text-sky-700 dark:text-sky-300">{selectedMapSpot.distanceText}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 px-3 pb-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenDetails(selectedMapSpot);
                    }}
                    className="flex-1 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>View Menu</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDirections(selectedMapSpot, e)}
                    className="flex-1 py-2 rounded-xl bg-white dark:bg-[#132342] border border-sky-300/70 dark:border-sky-700/60 text-sky-700 dark:text-sky-200 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Directions</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* DYNAMIC LOCATION-AWARE RECOMMENDATION CAROUSELS (matches user's attached screenshots!) */}
        {showCarousels && recommendationSections.slice(0, 6).map((section) => (
          <section key={section.id} className="space-y-2.5 animate-fade-up">
            <div className="flex items-center justify-between px-0.5">
              <div>
                <h2 className="text-[15.5px] font-black text-slate-900 dark:text-white leading-tight">
                  {isBengali ? section.titleBn : section.titleEn}
                </h2>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-300/70">
                  {isBengali ? section.subtitleBn : section.subtitleEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('dining-all-results');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="text-xs font-extrabold text-sky-700 dark:text-sky-300 inline-flex items-center gap-0.5 cursor-pointer shrink-0"
              >
                <span>{isBengali ? 'সব দেখুন' : 'See all'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-stretch gap-3 overflow-x-auto pb-1.5 no-scrollbar snap-x snap-mandatory scroll-smooth touch-pan-x -mx-4 px-4">
              {section.items.map((item) => {
                const isSaved = savedIds.includes(item.id);
                return (
                  <article
                    key={`${section.id}-${item.id}`}
                    onClick={() => handleOpenDetails(item)}
                    className="snap-start shrink-0 w-[290px] bg-white dark:bg-[#0F1C36] border border-sky-200/80 dark:border-sky-800/50 rounded-3xl overflow-hidden shadow-xs hover:shadow-md hover:border-sky-400 transition-all duration-200 cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-sky-50 dark:bg-slate-800">
                      <DiningPhoto
                        src={item.photoUrl}
                        placeId={item.placeId}
                        photoRef={item.photoRef}
                        category={item.category}
                        alt={item.name}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/20 pointer-events-none" />
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleShare(item, e)}
                          className="w-7 h-7 rounded-full bg-slate-950/50 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
                          aria-label="Share"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleToggleSave(item, e)}
                          className="w-7 h-7 rounded-full bg-slate-950/50 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
                          aria-label="Save"
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-sky-400 text-sky-400' : ''}`} />
                        </button>
                      </div>
                      {typeof item.isOpen === 'boolean' && (
                        <span
                          className={`absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black text-white ${
                            item.isOpen ? 'bg-sky-500/95' : 'bg-rose-500/95'
                          }`}
                        >
                          {item.isOpen ? (isBengali ? 'খোলা' : 'Open Now') : isBengali ? 'বন্ধ' : 'Closed'}
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                      <div>
                        <h3 className="text-[14px] font-black text-slate-900 dark:text-white leading-snug">
                          {item.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-600 dark:text-sky-200/75 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-sky-500 shrink-0" />
                          <span>{item.locality}, Jalpaiguri</span>
                        </p>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold">
                          <span className="inline-flex items-center gap-1 text-slate-800 dark:text-white">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span>
                              {item.rating > 0 ? item.rating.toFixed(1) : 'New'}
                              {item.reviewCount > 0 ? ` (${item.reviewCount})` : ''}
                            </span>
                          </span>
                          <span className="text-sky-700 dark:text-sky-300">{item.distanceText}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetails(item);
                          }}
                          className="py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>View Menu</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDirections(item, e)}
                          className="py-2 rounded-xl bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/60 text-sky-700 dark:text-sky-200 text-xs font-extrabold flex items-center justify-center gap-1 hover:bg-sky-50 cursor-pointer active:scale-95 transition-all"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Directions</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}

        {/* Recently Viewed Horizontal Strip */}
        {recentBusinesses.length > 0 && showCarousels && (
          <section className="space-y-2">
            <h2 className="text-sm font-black text-slate-900 dark:text-white px-0.5">
              {isBengali ? 'সম্প্রতি দেখা হয়েছে' : 'Recently Viewed'}
            </h2>
            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar snap-x -mx-4 px-4">
              {recentBusinesses.map((item) => (
                <button
                  key={`recent-${item.id}`}
                  type="button"
                  onClick={() => handleOpenDetails(item)}
                  className="snap-start shrink-0 w-44 text-left bg-white dark:bg-[#0F1C36] border border-sky-200/70 dark:border-sky-800/40 rounded-2xl p-2 shadow-xs cursor-pointer"
                >
                  <div className="aspect-video w-full rounded-xl overflow-hidden bg-sky-50 mb-1.5">
                    <DiningPhoto
                      src={item.photoUrl}
                      placeId={item.placeId}
                      photoRef={item.photoRef}
                      category={item.category}
                      alt={item.name}
                      width={320}
                      height={180}
                    />
                  </div>
                  <p className="text-xs font-black text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
                    {item.name}
                  </p>
                  <p className="text-[10px] font-semibold text-sky-700 dark:text-sky-300 mt-0.5">
                    {item.distanceText}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* FULL-WIDTH VERTICAL RESULTS LIST */}
        <section id="dining-all-results" className="space-y-3.5 pt-1">
          <div className="flex items-center justify-between px-0.5">
            <div>
              <h2 className="text-[16px] font-black text-slate-900 dark:text-white">
                {selectedCategory === 'All Dining'
                  ? isBengali
                    ? 'সকল খাবার স্থান'
                    : 'All Food Establishments'
                  : selectedCategory}
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-300/70">
                {filteredBusinesses.length} {isBengali ? 'টি ফলাফল' : 'verified results'} near {localityLabel}
              </p>
            </div>
            {(activeFilterCount > 0 || searchQuery || selectedCategory !== 'All Dining') && (
              <button
                type="button"
                onClick={handleResetAll}
                className="text-xs font-extrabold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {isLoadingDiscovery && filteredBusinesses.length === 0 ? (
            <div className="space-y-3.5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-3xl bg-sky-100/70 dark:bg-[#0F1C36] border border-sky-200/60 dark:border-sky-800/40 h-72 animate-pulse"
                />
              ))}
            </div>
          ) : filteredBusinesses.length === 0 ? (
            <div className="py-10 px-5 text-center bg-white dark:bg-[#0F1C36] border border-sky-200/80 dark:border-sky-800/50 rounded-3xl space-y-3 shadow-xs">
              <Coffee className="w-9 h-9 text-sky-500 mx-auto" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {isBengali ? 'কোনো স্থান পাওয়া যায়নি' : 'No matching food spots found'}
              </h3>
              <p className="text-xs font-semibold text-slate-500 dark:text-sky-200/75 max-w-xs mx-auto">
                {isBengali
                  ? 'ফিল্টার পরিবর্তন করে দেখুন অথবা একটি নতুন স্থান যোগ করুন।'
                  : 'Try clearing filters or submit a missing Jalpaiguri café, stall, or restaurant.'}
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="px-4 py-2 rounded-xl bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-200 text-xs font-extrabold cursor-pointer"
                >
                  Clear Filters
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  + Add Missing Place
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {filteredBusinesses.slice(0, visibleLimit).map((item) => {
                  const isSaved = savedIds.includes(item.id);
                  const isComparing = compareIds.includes(item.id);
                  const cats = (item.categories && item.categories.length > 0 ? item.categories : [item.category]).slice(0, 3);
                  return (
                    <article
                      key={`card-${item.id}`}
                      onClick={() => handleOpenDetails(item)}
                      className="animate-fade-up bg-white dark:bg-[#0F1C36] border border-sky-200/85 dark:border-sky-800/50 rounded-3xl overflow-hidden shadow-xs hover:shadow-lg hover:border-sky-400 transition-all duration-200 cursor-pointer"
                    >
                      {/* Large 16:9 Landscape Photograph */}
                      <div className="relative aspect-video w-full overflow-hidden bg-sky-50 dark:bg-slate-800">
                        <DiningPhoto
                          src={item.photoUrl}
                          placeId={item.placeId}
                          photoRef={item.photoRef}
                          category={item.category}
                          alt={item.name}
                          width={900}
                          height={506}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-slate-950/20 pointer-events-none" />

                        <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap max-w-[75%]">
                          {cats.map((c) => (
                            <span
                              key={c}
                              className="bg-slate-950/60 backdrop-blur-md text-white text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-white/15"
                            >
                              {c}
                            </span>
                          ))}
                        </div>

                        <div className="absolute top-3 right-3 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => handleToggleCompare(item, e)}
                            className={`w-8 h-8 rounded-full backdrop-blur-md flex items-center justify-center cursor-pointer transition-all ${
                              isComparing ? 'bg-sky-500 text-white' : 'bg-slate-950/50 text-white'
                            }`}
                            title="Compare"
                            aria-label="Compare"
                          >
                            <GitCompareArrows className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleToggleSave(item, e)}
                            className="w-8 h-8 rounded-full bg-slate-950/50 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
                            title="Save"
                            aria-label="Save"
                          >
                            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-sky-400 text-sky-400' : ''}`} />
                          </button>
                        </div>

                        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white">
                          <div className="flex items-center gap-1.5">
                            {typeof item.isOpen === 'boolean' && (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                                  item.isOpen ? 'bg-sky-500' : 'bg-rose-500'
                                }`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                {item.isOpen ? 'Open' : 'Closed'}
                              </span>
                            )}
                            {item.isVerified && item.source === 'myjpg' && (
                              <span className="bg-white/95 text-sky-700 text-[10px] font-black px-2 py-0.5 rounded-full inline-flex items-center gap-0.5">
                                <CheckCircle2 className="w-3 h-3" />
                                Verified
                              </span>
                            )}
                          </div>
                          {item.priceRangeText && (
                            <span className="bg-slate-950/65 backdrop-blur-xs text-[11px] font-black px-2 py-0.5 rounded-full">
                              {item.priceRangeText}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Complete Untruncated Restaurant Details */}
                      <div className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-[16px] font-black text-slate-900 dark:text-white leading-snug">
                              {item.name}
                            </h3>
                            <p className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-sky-200/80 flex items-start gap-1">
                              <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                              <span>{item.locality}, Jalpaiguri</span>
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            {item.rating > 0 ? (
                              <div className="inline-flex items-center gap-1 bg-sky-50 dark:bg-sky-900/50 border border-sky-200/70 dark:border-sky-700/50 px-2.5 py-1 rounded-xl">
                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                <span className="text-xs font-black text-slate-900 dark:text-white">
                                  {item.rating.toFixed(1)}
                                </span>
                                {item.reviewCount > 0 && (
                                  <span className="text-[10px] font-semibold text-slate-500 dark:text-sky-300/75">
                                    ({item.reviewCount})
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400">No ratings yet</span>
                            )}
                            <p className="mt-1 text-[11px] font-extrabold text-sky-700 dark:text-sky-300">
                              {item.distanceText} away
                            </p>
                          </div>
                        </div>

                        {item.openingHours?.open && item.openingHours?.close && (
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/75 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-sky-500" />
                            <span>
                              {item.openingHours.open} – {item.openingHours.close}
                            </span>
                          </p>
                        )}
                        {item.lastVerifiedAt && (
                          <p className="text-[10px] font-semibold text-slate-400 dark:text-sky-300/60">
                            Verified: {new Date(item.lastVerifiedAt).toLocaleDateString()}
                          </p>
                        )}

                        {item.facilities && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {item.facilities.dineIn && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200">
                                Dine-in
                              </span>
                            )}
                            {item.facilities.takeaway && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200">
                                Takeaway
                              </span>
                            )}
                            {(item.facilities.delivery || item.deliveryAvailable) && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200">
                                Delivery
                              </span>
                            )}
                            {item.facilities.vegOptions && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-0.5">
                                <Leaf className="w-2.5 h-2.5" />
                                Veg options
                              </span>
                            )}
                          </div>
                        )}

                        {/* Action Row */}
                        <div className="pt-2 border-t border-sky-100 dark:border-sky-800/40 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenDetails(item);
                            }}
                            className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm shadow-sky-500/20 active:scale-95 transition-all cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>View Menu</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleDirections(item, e)}
                            className="flex-1 py-2.5 rounded-2xl bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/60 text-sky-700 dark:text-sky-200 text-xs font-black flex items-center justify-center gap-1.5 hover:bg-sky-50 active:scale-95 transition-all cursor-pointer"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>Directions</span>
                          </button>

                          {item.phone && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openResidentContact(`tel:${item.phone!.replace(/\s+/g, '')}`);
                              }}
                              className="w-10 h-10 shrink-0 rounded-2xl bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-200 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                              aria-label="Call"
                            >
                              <Phone className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {filteredBusinesses.length > visibleLimit && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 18)}
                  className="w-full py-3 rounded-2xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-xs font-black hover:bg-sky-100 transition-all cursor-pointer"
                >
                  Load More ({filteredBusinesses.length - visibleLimit} remaining)
                </button>
              )}

              <p className="text-[10px] font-medium text-slate-400 dark:text-sky-300/60 text-center px-3 pt-1">
                Data sourced from Google Places API (New) and MYJPG owner/community listings. Some small local stalls may not be listed online yet — use &ldquo;Add Missing&rdquo; to submit them.
              </p>
            </>
          )}
        </section>
      </div>

      {/* Floating Compare Bar */}
      {compareIds.length >= 2 && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-[410px] bg-slate-900 text-white rounded-2xl px-4 py-2.5 shadow-xl flex items-center justify-between gap-2 animate-fade-up">
          <span className="text-xs font-bold">{compareIds.length} selected to compare</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-[11px] font-semibold text-slate-300 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setShowCompareModal(true)}
              className="px-3 py-1.5 rounded-xl bg-sky-500 text-white text-xs font-black cursor-pointer"
            >
              Compare
            </button>
          </div>
        </div>
      )}

      {/* Advanced Filters Modal */}
      {showFiltersModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0F1C36] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border border-sky-200 dark:border-sky-800/50 animate-fade-up">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Filter Dining</h3>
              <button type="button" onClick={() => setShowFiltersModal(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-sky-900/50 cursor-pointer">
                <X className="w-4 h-4 text-slate-700 dark:text-white" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <p className="font-bold text-slate-700 dark:text-sky-200 mb-1.5">Nearby Radius</p>
                <div className="flex flex-wrap gap-2">
                  {[0, 1, 3, 5, 10].map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => setRadiusKm(km)}
                      className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                        radiusKm === km
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-sky-50 dark:bg-[#132342] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                      }`}
                    >
                      {km === 0 ? 'Any Distance' : `${km} km`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-bold text-slate-700 dark:text-sky-200 mb-1.5">Minimum Rating</p>
                <div className="flex flex-wrap gap-2">
                  {[0, 3.5, 4.0, 4.5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setMinRating(r)}
                      className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                        minRating === r
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-sky-50 dark:bg-[#132342] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                      }`}
                    >
                      {r === 0 ? 'Any' : `${r}★+`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-bold text-slate-700 dark:text-sky-200 mb-1.5">Price Range</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { val: 0, label: 'Any' },
                    { val: 1, label: '₹ Budget' },
                    { val: 2, label: '₹₹ Moderate' },
                    { val: 3, label: '₹₹₹ Fine' }
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setMaxPriceLevel(opt.val)}
                      className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer inline-flex items-center gap-1 ${
                        maxPriceLevel === opt.val
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-sky-50 dark:bg-[#132342] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                      }`}
                    >
                      <IndianRupee className="w-3 h-3" />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setOpenNowOnly(!openNowOnly)}
                  className={`px-3 py-2 rounded-xl font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
                    openNowOnly
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-sky-50 dark:bg-[#132342] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  Open Now
                </button>
                <button
                  type="button"
                  onClick={() => setVegOnly(!vegOnly)}
                  className={`px-3 py-2 rounded-xl font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
                    vegOnly
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-sky-50 dark:bg-[#132342] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  <Leaf className="w-3.5 h-3.5" />
                  Veg Options
                </button>
                <button
                  type="button"
                  onClick={() => setVerifiedOnly(!verifiedOnly)}
                  className={`px-3 py-2 rounded-xl font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
                    verifiedOnly
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-sky-50 dark:bg-[#132342] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  MYJPG Verified
                </button>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleResetAll}
                className="flex-1 py-2.5 rounded-2xl bg-slate-100 dark:bg-sky-900/40 text-slate-700 dark:text-sky-100 text-xs font-black cursor-pointer"
              >
                Clear All
              </button>
              <button
                type="button"
                onClick={() => setShowFiltersModal(false)}
                className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer"
              >
                Show {filteredBusinesses.length} Places
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Restaurants Drawer */}
      {showSavedDrawer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md max-h-[80vh] flex flex-col bg-white dark:bg-[#0F1C36] rounded-t-3xl sm:rounded-3xl p-5 border border-sky-200 dark:border-sky-800/50 animate-fade-up">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Saved Places ({savedBusinesses.length})
              </h3>
              <button type="button" onClick={() => setShowSavedDrawer(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-sky-900/50 cursor-pointer">
                <X className="w-4 h-4 text-slate-700 dark:text-white" />
              </button>
            </div>
            {savedBusinesses.length === 0 ? (
              <p className="text-xs font-semibold text-slate-500 dark:text-sky-200/75 text-center py-8">
                Bookmark cafés & restaurants to find them quickly here.
              </p>
            ) : (
              <div className="overflow-y-auto space-y-2.5">
                {savedBusinesses.map((item) => (
                  <div
                    key={`saved-${item.id}`}
                    onClick={() => {
                      setShowSavedDrawer(false);
                      handleOpenDetails(item);
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-2xl border border-sky-200/70 dark:border-sky-800/50 cursor-pointer"
                  >
                    <div className="w-16 h-14 rounded-xl overflow-hidden shrink-0 bg-sky-50">
                      <DiningPhoto
                        src={item.photoUrl}
                        placeId={item.placeId}
                        photoRef={item.photoRef}
                        category={item.category}
                        alt={item.name}
                        width={200}
                        height={150}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-slate-900 dark:text-white whitespace-normal break-words">{item.name}</p>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-300/75 truncate">
                        {item.category} • {item.locality}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleToggleSave(item, e)}
                      className="p-1.5 text-sky-600 cursor-pointer"
                    >
                      <Bookmark className="w-4 h-4 fill-sky-500" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compare Modal */}
      {showCompareModal && compareBusinesses.length >= 2 && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0F1C36] rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border border-sky-200 dark:border-sky-800/50 animate-fade-up">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Compare Places</h3>
              <button type="button" onClick={() => setShowCompareModal(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-sky-900/50 cursor-pointer">
                <X className="w-4 h-4 text-slate-700 dark:text-white" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-sky-100 dark:border-sky-800/50">
                    <th className="py-2 pr-2 font-bold text-slate-400">Field</th>
                    {compareBusinesses.map((b) => (
                      <th key={b.id} className="py-2 px-2 font-black text-slate-900 dark:text-white min-w-[110px]">
                        {b.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100 dark:divide-sky-800/40 font-semibold text-slate-700 dark:text-sky-100">
                  <tr>
                    <td className="py-2 pr-2 text-slate-400">Category</td>
                    {compareBusinesses.map((b) => <td key={b.id} className="py-2 px-2">{b.category}</td>)}
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 text-slate-400">Rating</td>
                    {compareBusinesses.map((b) => <td key={b.id} className="py-2 px-2">{b.rating > 0 ? `${b.rating.toFixed(1)}★ (${b.reviewCount})` : '—'}</td>)}
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 text-slate-400">Distance</td>
                    {compareBusinesses.map((b) => <td key={b.id} className="py-2 px-2">{b.distanceText}</td>)}
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 text-slate-400">Locality</td>
                    {compareBusinesses.map((b) => <td key={b.id} className="py-2 px-2">{b.locality}</td>)}
                  </tr>
                  <tr>
                    <td className="py-2 pr-2 text-slate-400">Price</td>
                    {compareBusinesses.map((b) => <td key={b.id} className="py-2 px-2">{b.priceRangeText || '—'}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Suggest Missing Place / Add Business Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitMissing}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0F1C36] rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border border-sky-200 dark:border-sky-800/50 animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Add Missing Food Spot</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-sky-900/50 cursor-pointer">
                <X className="w-4 h-4 text-slate-700 dark:text-white" />
              </button>
            </div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/75">
              Help complete Jalpaiguri&apos;s food guide. Submissions are reviewed before going live.
            </p>
            <input
              type="text"
              required
              placeholder="Business / stall name *"
              value={missingForm.name}
              onChange={(e) => setMissingForm({ ...missingForm, name: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <select
              value={missingForm.category}
              onChange={(e) => setMissingForm({ ...missingForm, category: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {DINING_CATEGORIES.filter((c) => c.key !== 'All Dining').map((c) => (
                <option key={c.key} value={c.key}>{c.labelEn}</option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Locality / Road (e.g. Kadamtala, DBC Road) *"
              value={missingForm.locality}
              onChange={(e) => setMissingForm({ ...missingForm, locality: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <input
              type="text"
              placeholder="Full address / landmark"
              value={missingForm.address}
              onChange={(e) => setMissingForm({ ...missingForm, address: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <input
              type="tel"
              placeholder="Phone number (optional)"
              value={missingForm.phone}
              onChange={(e) => setMissingForm({ ...missingForm, phone: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <textarea
              rows={2}
              placeholder="Popular items or short note (optional)"
              value={missingForm.description}
              onChange={(e) => setMissingForm({ ...missingForm, description: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-sky-50/70 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  navigate('add-restaurant');
                }}
                className="flex-1 py-2.5 rounded-2xl bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-200 text-xs font-black cursor-pointer"
              >
                I&apos;m the Owner
              </button>
              <button
                type="submit"
                disabled={submittingMissing}
                className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer disabled:opacity-60"
              >
                {submittingMissing ? 'Submitting...' : 'Submit Place'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
