import { openResidentContact, isDeveloperTestMode, isActiveDeveloperTestSession } from '../../lib/developerTestMode';
import React, { useState, useEffect, useMemo } from 'react';
import { auth, db, apiFetch } from '../../lib/firebase';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, query, onSnapshot } from '../../lib/firestore';
import {
  ArrowLeft,
  Share2,
  Phone,
  MessageSquare,
  MapPin,
  Clock,
  Star,
  CheckCircle2,
  Globe,
  Bookmark,
  Navigation,
  Flag,
  Search,
  X,
  ExternalLink,
  BookOpen,
  FileText,
  ZoomIn,
  ShieldCheck,
  Leaf,
  Utensils,
  Store,
  Loader2,
  Instagram,
  Facebook
} from 'lucide-react';
import { AdvancedMarker, Map as GoogleMapCanvas, Pin } from '@vis.gl/react-google-maps';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLocation } from '../../context/LocationContext';
import { useTheme } from '../../context/ThemeContext';
import { Restaurant, MenuItem } from '../../types';
import { calculateHaversineDistance, formatDistanceString } from '../../data/jalpaiguriLocalities';
import {
  fetchDiscoveredPlaceById,
  getLocalSavedRestaurantIds,
  pushRecentlyViewedRestaurantId,
  setLocalSavedRestaurantIds
} from '../../utils/diningDiscoveryClient';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';
import { DiningPhoto } from './DiningPhoto';
import { DiningEditorialOverride, applyDiningOverride } from '../../utils/diningOverrides';

export const RestaurantDetailView: React.FC = () => {
  const { navParams, goBack, navigate } = useNav();
  const { firebaseUser, user } = useAuth();
  const { language } = useLanguage();
  const isBengali = language === 'bn';
  const { location } = useLocation();
  const { isDarkMode } = useTheme();
  const { apiKey: mapsApiKey } = useGoogleMapsApiKey();
  const isSandbox = isDeveloperTestMode() || isActiveDeveloperTestSession();

  const restaurantId = String(navParams?.restaurantId || '');
  const passedData = (navParams?.restaurantData as Restaurant | undefined) || null;

  const [rawRestaurant, setRawRestaurant] = useState<Restaurant | null>(passedData);
  const [rawMenuItems, setRawMenuItems] = useState<MenuItem[]>([]);
  const [overrideDoc, setOverrideDoc] = useState<DiningEditorialOverride | null>(null);
  const [loading, setLoading] = useState(!passedData);
  const [activeTab, setActiveTab] = useState<'menu' | 'info' | 'photos'>('menu');
  const [menuSearch, setMenuSearch] = useState('');
  const [selectedMenuCat, setSelectedMenuCat] = useState('All');
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => getLocalSavedRestaurantIds());
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Incorrect info / address');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimPhone, setClaimPhone] = useState(user?.phone || '');
  const [claimNotes, setClaimNotes] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [menuRequested, setMenuRequested] = useState(false);
  const [showSuggestUpdateModal, setShowSuggestUpdateModal] = useState(false);
  const [suggestPhone, setSuggestPhone] = useState('');
  const [suggestHours, setSuggestHours] = useState('');
  const [suggestDelivery, setSuggestDelivery] = useState(false);
  const [suggestNotes, setSuggestNotes] = useState('');
  const [submittingSuggest, setSubmittingSuggest] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    if (!restaurantId) return;
    pushRecentlyViewedRestaurantId(restaurantId);

    let cancelled = false;
    const load = async () => {
      if (!passedData) setLoading(true);
      try {
        let found: Restaurant | null = passedData;

        // 1. Check Firestore `restaurants/{id}` for owner-managed data
        if (!restaurantId.startsWith('gp_')) {
          try {
            const snap = await getDoc(doc(db, 'restaurants', restaurantId));
            if (snap.exists()) {
              found = { id: snap.id, ...(snap.data() as any) } as Restaurant;
            }
          } catch {}
        }

        // 2. Fallback to discovered backend cache
        if (!found) {
          found = await fetchDiscoveredPlaceById(restaurantId);
        }

        if (!cancelled && found) {
          setRawRestaurant(found);
        }

        // 3. Load real structured digital menu from Firestore subcollection
        if (!restaurantId.startsWith('gp_')) {
          try {
            const q = query(collection(db, 'restaurants', restaurantId, 'menuItems'));
            const menuSnap = await getDocs(q);
            const items = menuSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as MenuItem));
            if (!cancelled) setRawMenuItems(items);
          } catch {}
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [restaurantId, passedData]);

  // Live subscription to admin editorial overrides (never overwritten by discovery refresh)
  useEffect(() => {
    if (!restaurantId) return;
    const unsub = onSnapshot(
      doc(db, 'dining_overrides', restaurantId),
      (snap) => {
        if (snap.exists()) {
          setOverrideDoc({ id: snap.id, ...(snap.data() as any) } as DiningEditorialOverride);
        } else {
          setOverrideDoc(null);
        }
      },
      () => {
        setOverrideDoc(null);
      }
    );
    return () => unsub();
  }, [restaurantId]);

  const restaurant = useMemo(
    () => (rawRestaurant ? applyDiningOverride(rawRestaurant, overrideDoc) : null),
    [rawRestaurant, overrideDoc]
  );

  const menuItems = useMemo(() => {
    if (overrideDoc?.menuPublished && Array.isArray(overrideDoc.menuItems) && overrideDoc.menuItems.length > 0) {
      return overrideDoc.menuItems;
    }
    return rawMenuItems;
  }, [overrideDoc, rawMenuItems]);

  const userLat =
    typeof location?.lat === 'number' && Number.isFinite(location.lat)
      ? location.lat
      : JALPAIGURI_CORE_CENTER.lat;
  const userLng =
    typeof location?.lng === 'number' && Number.isFinite(location.lng)
      ? location.lng
      : JALPAIGURI_CORE_CENTER.lng;

  const distanceText = useMemo(() => {
    if (!restaurant) return '';
    if (typeof restaurant.lat === 'number' && typeof restaurant.lng === 'number') {
      const km = calculateHaversineDistance(userLat, userLng, restaurant.lat, restaurant.lng);
      return formatDistanceString(km);
    }
    return restaurant.distanceText || '';
  }, [restaurant, userLat, userLng]);

  const menuCategories = useMemo(
    () => ['All', ...Array.from(new Set(menuItems.map((m) => m.category || 'General')))],
    [menuItems]
  );

  const filteredMenu = useMemo(() => {
    const q = menuSearch.toLowerCase().trim();
    return menuItems.filter((item) => {
      if (selectedMenuCat !== 'All' && (item.category || 'General') !== selectedMenuCat) return false;
      if (q && !item.name.toLowerCase().includes(q) && !(item.description || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [menuItems, selectedMenuCat, menuSearch]);

  const galleryImages = useMemo(() => {
    if (!restaurant) return [];
    const list: string[] = [];
    if (restaurant.photoUrl) list.push(restaurant.photoUrl);
    if (restaurant.insidePhotoUrl) list.push(restaurant.insidePhotoUrl);
    if (Array.isArray(restaurant.photos)) {
      restaurant.photos.forEach((p) => {
        if (p && !list.includes(p)) list.push(p);
      });
    }
    return list;
  }, [restaurant]);

  const menuImages = useMemo(() => {
    if (!restaurant) return [];
    const list: string[] = [];
    if (restaurant.menuPhotoUrl) list.push(restaurant.menuPhotoUrl);
    if (Array.isArray(restaurant.menuImages)) {
      restaurant.menuImages.forEach((p) => {
        if (p && !list.includes(p)) list.push(p);
      });
    }
    return list;
  }, [restaurant]);

  const isSaved = restaurant ? savedIds.includes(restaurant.id) : false;

  const handleToggleSave = async () => {
    if (!restaurant) return;
    const next = isSaved ? savedIds.filter((x) => x !== restaurant.id) : [restaurant.id, ...savedIds];
    setSavedIds(next);
    setLocalSavedRestaurantIds(next);
    showToast(isSaved ? 'Removed from saved places' : 'Saved to favourites');

    if (firebaseUser && !isSandbox) {
      const docId = `${firebaseUser.uid}_${restaurant.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      try {
        if (isSaved) {
          await deleteDoc(doc(db, 'savedRestaurants', docId));
        } else {
          await setDoc(doc(db, 'savedRestaurants', docId), {
            userId: firebaseUser.uid,
            restaurantId: restaurant.id,
            name: restaurant.name,
            category: restaurant.category,
            locality: restaurant.locality,
            savedAt: new Date().toISOString()
          });
        }
      } catch {}
    }
  };

  const handleDirections = () => {
    if (!restaurant) return;
    navigate('maps-explorer', {
      viewMode: 'map',
      autoRoute: true,
      targetPlace: {
        id: restaurant.id,
        placeId: restaurant.placeId || restaurant.id,
        name: restaurant.name,
        category: 'Cafés & Dining',
        subcategory: restaurant.category,
        formattedAddress: restaurant.address || restaurant.locality,
        lat: restaurant.lat,
        lng: restaurant.lng,
        phone: restaurant.phone,
        distanceText
      }
    });
  };

  const handleShare = () => {
    if (!restaurant) return;
    const text = `${restaurant.name} — ${restaurant.address || restaurant.locality}, Jalpaiguri`;
    if (navigator.share) {
      navigator.share({ title: `${restaurant.name} • MYJPG`, text, url: window.location.href }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      showToast('Details copied to clipboard!');
    }
  };

  const handleRequestMenu = async () => {
    if (!restaurant || menuRequested) return;
    if (isSandbox) {
      setMenuRequested(true);
      showToast('Menu request recorded in sandbox mode.');
      return;
    }
    if (!firebaseUser) {
      showToast('Sign in to request a menu.');
      navigate('auth');
      return;
    }
    try {
      const reqId = `menureq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'menuRequests', reqId), {
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        locality: restaurant.locality,
        requestedByUid: firebaseUser.uid,
        requestedByName: user?.name || firebaseUser.displayName || 'Citizen',
        status: 'open',
        createdAt: new Date().toISOString()
      });
      setMenuRequested(true);
      showToast('Menu request sent! Owners & admins have been notified.');
    } catch {
      showToast('Could not submit request right now.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    if (isSandbox) {
      setShowReportModal(false);
      showToast('Report recorded in sandbox mode.');
      return;
    }
    if (!firebaseUser) {
      showToast('Please sign in to report an issue.');
      navigate('auth');
      return;
    }
    setSubmittingReport(true);
    try {
      const repId = `foodrep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'restaurantReports', repId), {
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        reporterUid: firebaseUser.uid,
        reason: reportReason,
        details: reportDetails.trim(),
        status: 'open',
        createdAt: new Date().toISOString()
      });
      setShowReportModal(false);
      setReportDetails('');
      showToast('Report submitted for admin review.');
    } catch {
      showToast('Failed to submit report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    if (isSandbox) {
      setShowClaimModal(false);
      showToast('Claim recorded in sandbox mode.');
      return;
    }
    if (!firebaseUser) {
      showToast('Please sign in to claim this listing.');
      navigate('auth');
      return;
    }
    setSubmittingClaim(true);
    try {
      const claimId = `claim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'restaurantClaims', claimId), {
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        claimantUid: firebaseUser.uid,
        claimantName: user?.name || firebaseUser.displayName || 'Owner',
        claimantPhone: claimPhone.trim(),
        notes: claimNotes.trim(),
        status: 'pending',
        createdAt: new Date().toISOString()
      });
      setShowClaimModal(false);
      setClaimNotes('');
      showToast('Claim request submitted! Verification required before control is granted.');
    } catch {
      showToast('Failed to submit claim request.');
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleSuggestUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    if (isSandbox) {
      setShowSuggestUpdateModal(false);
      showToast('Update request recorded in sandbox mode.');
      return;
    }
    if (!firebaseUser || !auth.currentUser) {
      showToast('Please sign in to suggest an update.');
      navigate('auth');
      return;
    }
    setSubmittingSuggest(true);
    try {
      const token = await auth.currentUser.getIdToken();
      await apiFetch('/api/city/dining/update-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          requestedFields: {
            ...(suggestPhone.trim() ? { phone: suggestPhone.trim() } : {}),
            ...(suggestHours.trim() ? { openingHoursNote: suggestHours.trim() } : {}),
            deliveryAvailable: suggestDelivery
          },
          notes: suggestNotes.trim()
        })
      });
      setShowSuggestUpdateModal(false);
      setSuggestNotes('');
      showToast('Listing update submitted for admin approval!');
    } catch {
      showToast('Could not submit update request.');
    } finally {
      setSubmittingSuggest(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-full max-w-md mx-auto bg-gradient-to-b from-[#EFF6FF] to-white dark:from-[#060E1F] dark:to-[#0B132B] p-4 space-y-4">
        <div className="h-56 rounded-3xl bg-sky-100/80 dark:bg-[#0F1C36] animate-pulse" />
        <div className="h-7 w-2/3 rounded-xl bg-sky-100/80 dark:bg-[#0F1C36] animate-pulse" />
        <div className="h-4 w-1/2 rounded-lg bg-sky-100/80 dark:bg-[#0F1C36] animate-pulse" />
        <div className="flex items-center justify-center pt-6 text-xs font-bold text-sky-700 dark:text-sky-300 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading dining details...</span>
        </div>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-full max-w-md mx-auto bg-gradient-to-b from-[#EFF6FF] to-white dark:from-[#060E1F] dark:to-[#0B132B] p-6 text-center space-y-4">
        <div className="flex justify-start">
          <button
            type="button"
            onClick={goBack}
            className="w-10 h-10 rounded-full bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-slate-800 dark:text-white" />
          </button>
        </div>
        <div className="pt-4 space-y-2">
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            {isBengali ? 'তালিকাটি আর উপলব্ধ নেই' : 'Listing No Longer Available'}
          </h2>
          <p className="text-xs font-semibold text-slate-500 dark:text-sky-200/75">
            {isBengali
              ? 'এই খাবারের স্থানটি সরানো হয়েছে বা বর্তমানে সক্রিয় নয়। কাছাকাছি অন্যান্য বিকল্প দেখুন।'
              : 'This food spot may have been removed or updated. Explore active alternatives nearby.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('dining-marketplace')}
          className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#06B6D4] text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          {isBengali ? 'খাবার ও ক্যাফে দেখুন' : 'Browse Nearby Food & Cafés'}
        </button>
      </div>
    );
  }

  const facilities = restaurant.facilities || {};
  const hasAnyFacility =
    facilities.dineIn ||
    facilities.takeaway ||
    facilities.delivery ||
    restaurant.deliveryAvailable ||
    facilities.parking ||
    facilities.ac ||
    facilities.outdoorSeating ||
    facilities.vegOptions;

  return (
    <div className="min-h-full bg-gradient-to-b from-[#EFF6FF] via-[#F7FBFF] to-white dark:from-[#060E1F] dark:via-[#0B152B] dark:to-[#091224] pb-28 max-w-md mx-auto w-full select-none overflow-x-clip">
      {/* Top Action Header */}
      <header className="sticky top-0 z-30 bg-gradient-to-br from-[#DBEAFE]/95 via-[#EFF6FF]/95 to-white/95 dark:from-[#0B1D3B]/95 dark:via-[#0D1A33]/95 dark:to-[#091224]/95 backdrop-blur-lg px-4 py-3 flex items-center justify-between gap-2 border-b border-sky-200/80 dark:border-sky-800/40">
        <button
          type="button"
          onClick={goBack}
          className="w-9 h-9 shrink-0 rounded-full bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer active:scale-95 transition-all"
          aria-label="Go Back"
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.4]" />
        </button>

        <span className="font-black text-sm text-slate-900 dark:text-white truncate flex-1 text-center">
          {restaurant.name}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleSave}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
            aria-label="Save"
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-sky-500 text-sky-500' : 'text-slate-700 dark:text-white'}`} />
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 flex items-center justify-center text-slate-700 dark:text-white cursor-pointer active:scale-95 transition-all"
            aria-label="Share"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {toastMsg && (
        <div className="mx-4 mt-2.5 bg-gradient-to-r from-sky-600 to-blue-700 text-white text-xs font-bold py-2 px-3 rounded-xl shadow-md text-center animate-fade-up flex items-center justify-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Hero 16:9 Photo */}
      <div className="relative aspect-video w-full bg-sky-100 dark:bg-[#0F1C36] overflow-hidden">
        <DiningPhoto
          src={restaurant.photoUrl}
          placeId={restaurant.placeId}
          photoRef={restaurant.photoRef}
          category={restaurant.category}
          alt={restaurant.name}
          width={1000}
          height={560}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent pointer-events-none" />
        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
          <div className="flex items-center gap-1.5 flex-wrap">
            {restaurant.isVerified && (restaurant.source === 'myjpg' || restaurant._hasAdminOverride) && (
              <span className="bg-sky-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                {restaurant.source === 'myjpg' ? 'Verified Partner' : 'Verified'}
              </span>
            )}
            {restaurant.isClosed ? (
              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-rose-600">
                Closed
              </span>
            ) : typeof restaurant.isOpen === 'boolean' ? (
              <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${restaurant.isOpen ? 'bg-sky-500' : 'bg-rose-500'}`}>
                {restaurant.isOpen ? 'Open Now' : 'Closed'}
              </span>
            ) : null}
            {restaurant.priceRangeText && (
              <span className="bg-slate-950/60 backdrop-blur-xs text-[10px] font-black px-2 py-0.5 rounded-full">
                {restaurant.priceRangeText}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Identity & Primary Actions */}
      <div className="p-4 space-y-4">
        <div className="animate-fade-up space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {(restaurant.categories && restaurant.categories.length > 0 ? restaurant.categories : [restaurant.category]).map((c) => (
              <span
                key={c}
                className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300"
              >
                {c}
              </span>
            ))}
          </div>

          <h1 className="text-xl font-black text-slate-900 dark:text-white leading-tight">
            {restaurant.name}
          </h1>
          {restaurant.nameBengali && (
            <p className="text-xs font-bold text-slate-500 dark:text-sky-200/75">{restaurant.nameBengali}</p>
          )}

          <div className="flex items-center gap-3 flex-wrap text-xs font-bold pt-0.5">
            {restaurant.rating > 0 ? (
              <span className="inline-flex items-center gap-1 bg-sky-50 dark:bg-sky-900/50 px-2.5 py-1 rounded-xl border border-sky-200/70 dark:border-sky-700/50 text-slate-900 dark:text-white">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {restaurant.rating.toFixed(1)}
                {restaurant.reviewCount > 0 && (
                  <span className="text-slate-500 dark:text-sky-300/75 font-semibold">
                    ({restaurant.reviewCount} reviews)
                  </span>
                )}
              </span>
            ) : (
              <span className="text-slate-400 font-semibold">No verified ratings yet</span>
            )}
            {distanceText && (
              <span className="text-sky-700 dark:text-sky-300 inline-flex items-center gap-1">
                <Navigation className="w-3.5 h-3.5" />
                {distanceText} away
              </span>
            )}
          </div>

          <p className="text-xs font-semibold text-slate-600 dark:text-sky-200/80 flex items-start gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
            <span>{restaurant.address || `${restaurant.locality}, Jalpaiguri`}</span>
          </p>

          {restaurant.specialOffer && (
            <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-sky-50 dark:from-amber-950/40 dark:to-sky-950/40 border border-amber-200/70 dark:border-amber-700/40 px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-200">
              Offer: {restaurant.specialOffer}
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={handleDirections}
              className="py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm shadow-sky-500/20 active:scale-95 transition-all cursor-pointer"
            >
              <Navigation className="w-4 h-4" />
              <span>Directions</span>
            </button>

            {restaurant.phone ? (
              <button
                type="button"
                onClick={() => openResidentContact(`tel:${restaurant.phone!.replace(/\s+/g, '')}`)}
                className="py-2.5 rounded-2xl bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/60 text-sky-700 dark:text-sky-200 text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Phone className="w-4 h-4" />
                <span>Call Now</span>
              </button>
            ) : restaurant.website ? (
              <button
                type="button"
                onClick={() => openResidentContact(restaurant.website!, '_blank')}
                className="py-2.5 rounded-2xl bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/60 text-sky-700 dark:text-sky-200 text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span>Website</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleShare}
                className="py-2.5 rounded-2xl bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/60 text-sky-700 dark:text-sky-200 text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap pt-1">
            {restaurant.whatsappNumber && (
              <button
                type="button"
                onClick={() => {
                  const clean = restaurant.whatsappNumber!.replace(/\D/g, '');
                  openResidentContact(
                    `https://wa.me/91${clean.slice(-10)}?text=${encodeURIComponent(`Nomoshkar! Found ${restaurant.name} on MYJPG.`)}`,
                    '_blank'
                  );
                }}
                className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                WhatsApp
              </button>
            )}
            {restaurant.website && (
              <button
                type="button"
                onClick={() => openResidentContact(restaurant.website!, '_blank')}
                className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Website
              </button>
            )}
            {restaurant.instagramUrl && (
              <button
                type="button"
                onClick={() => openResidentContact(restaurant.instagramUrl!, '_blank')}
                className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Instagram className="w-3.5 h-3.5" />
                Instagram
              </button>
            )}
            {restaurant.facebookUrl && (
              <button
                type="button"
                onClick={() => openResidentContact(restaurant.facebookUrl!, '_blank')}
                className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Facebook className="w-3.5 h-3.5" />
                Facebook
              </button>
            )}
          </div>
        </div>

        {/* Section Tabs: Menu / Info & Map / Gallery */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-sky-100/80 dark:bg-[#101F3A] border border-sky-200/70 dark:border-sky-800/40">
          {([
            { id: 'menu', label: isBengali ? 'মেনু' : 'Menu', icon: BookOpen },
            { id: 'info', label: isBengali ? 'তথ্য ও ম্যাপ' : 'Info & Map', icon: MapPin },
            { id: 'photos', label: isBengali ? 'ছবি' : 'Gallery', icon: Utensils }
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-sky-200/75'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* MENU TAB */}
        {activeTab === 'menu' && (
          <section className="space-y-3 animate-fade-up">
            {/* Uploaded Menu Photos & PDFs */}
            {(menuImages.length > 0 || restaurant.menuPdfUrl) && (
              <div className="space-y-2">
                <p className="text-xs font-black text-slate-900 dark:text-white">Official Menu Sheets</p>
                <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                  {menuImages.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setZoomedImage(imgUrl)}
                      className="relative shrink-0 w-36 h-48 rounded-2xl overflow-hidden border border-sky-200 dark:border-sky-800/50 cursor-pointer"
                    >
                      <img src={imgUrl} alt={`Menu page ${idx + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-slate-950/65 text-white flex items-center justify-center">
                        <ZoomIn className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  ))}
                  {restaurant.menuPdfUrl && (
                    <button
                      type="button"
                      onClick={() => openResidentContact(restaurant.menuPdfUrl!, '_blank')}
                      className="shrink-0 w-36 h-48 rounded-2xl border border-dashed border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-[#132342] flex flex-col items-center justify-center gap-2 text-sky-700 dark:text-sky-200 text-xs font-bold p-3 cursor-pointer"
                    >
                      <FileText className="w-8 h-8" />
                      <span>Open Menu PDF</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Digital Menu */}
            {menuItems.length > 0 ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-sky-600 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Search menu items..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {menuCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedMenuCat(cat)}
                      className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                        selectedMenuCat === cat
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-[#132342] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {filteredMenu.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-[#0F1C36] border border-sky-200/80 dark:border-sky-800/50 rounded-2xl p-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-3 h-3 rounded-xs border flex items-center justify-center shrink-0 ${
                              item.isVeg ? 'border-emerald-600' : item.isEgg ? 'border-amber-500' : 'border-rose-600'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                item.isVeg ? 'bg-emerald-600' : item.isEgg ? 'bg-amber-500' : 'bg-rose-600'
                              }`}
                            />
                          </span>
                          <p className="text-xs font-black text-slate-900 dark:text-white">{item.name}</p>
                        </div>
                        {item.description && (
                          <p className="text-[11px] font-medium text-slate-500 dark:text-sky-200/75 mt-1">
                            {item.description}
                          </p>
                        )}
                        <div className="mt-1.5 flex items-center gap-2 text-xs font-black text-sky-700 dark:text-sky-300">
                          {item.discountPrice ? (
                            <>
                              <span>₹{item.discountPrice}</span>
                              <span className="text-[10px] line-through text-slate-400">₹{item.price}</span>
                            </>
                          ) : (
                            <span>₹{item.price}</span>
                          )}
                          {item.inStock === false && (
                            <span className="text-[10px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-full">
                              Unavailable
                            </span>
                          )}
                        </div>
                      </div>
                      {item.photoUrl && (
                        <img
                          src={item.photoUrl}
                          alt={item.name}
                          className="w-16 h-16 rounded-xl object-cover shrink-0"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : menuImages.length === 0 && !restaurant.menuPdfUrl ? (
              <div className="py-10 px-5 rounded-3xl bg-white dark:bg-[#0F1C36] border border-sky-200/80 dark:border-sky-800/50 text-center space-y-3">
                <BookOpen className="w-9 h-9 text-sky-500 mx-auto" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Menu not available yet.</h3>
                <p className="text-xs font-semibold text-slate-500 dark:text-sky-200/75 max-w-xs mx-auto">
                  We only publish verified menus provided by owners or official sources. Request it below and we&apos;ll notify the owner.
                </p>
                <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={handleRequestMenu}
                    disabled={menuRequested}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black disabled:opacity-60 cursor-pointer"
                  >
                    {menuRequested ? 'Menu Requested ✓' : 'Request Menu'}
                  </button>
                  {restaurant.website && (
                    <button
                      type="button"
                      onClick={() => openResidentContact(restaurant.website!, '_blank')}
                      className="px-4 py-2 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Official Website
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </section>
        )}

        {/* INFO & MAP TAB */}
        {activeTab === 'info' && (
          <section className="space-y-4 animate-fade-up">
            {restaurant.description && (
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F1C36] border border-sky-200/80 dark:border-sky-800/50 space-y-1.5">
                <h3 className="text-xs font-black text-slate-900 dark:text-white">About</h3>
                <p className="text-xs font-medium text-slate-600 dark:text-sky-200/80 leading-relaxed">
                  {restaurant.description}
                </p>
              </div>
            )}

            {hasAnyFacility && (
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F1C36] border border-sky-200/80 dark:border-sky-800/50 space-y-2">
                <h3 className="text-xs font-black text-slate-900 dark:text-white">Verified Facilities</h3>
                <div className="flex flex-wrap gap-1.5">
                  {facilities.dineIn && <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 text-[11px] font-bold">Dine-in</span>}
                  {facilities.takeaway && <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 text-[11px] font-bold">Takeaway</span>}
                  {(facilities.delivery || restaurant.deliveryAvailable) && <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 text-[11px] font-bold">Delivery</span>}
                  {facilities.parking && <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 text-[11px] font-bold">Parking</span>}
                  {facilities.ac && <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 text-[11px] font-bold">Air Conditioned</span>}
                  {facilities.outdoorSeating && <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 text-[11px] font-bold">Outdoor Seating</span>}
                  {facilities.vegOptions && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1">
                      <Leaf className="w-3 h-3" /> Vegetarian Options
                    </span>
                  )}
                </div>
              </div>
            )}

            {(restaurant.openingHours?.weekdayDescriptions?.length || (restaurant.openingHours?.open && restaurant.openingHours?.close)) && (
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F1C36] border border-sky-200/80 dark:border-sky-800/50 space-y-2">
                <h3 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-500" /> Opening Hours
                </h3>
                {restaurant.openingHours?.weekdayDescriptions?.length ? (
                  <ul className="space-y-1 text-[11px] font-semibold text-slate-600 dark:text-sky-200/80">
                    {restaurant.openingHours.weekdayDescriptions.map((line, idx) => (
                      <li key={idx}>{line}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs font-semibold text-slate-600 dark:text-sky-200/80">
                    {restaurant.openingHours?.open} – {restaurant.openingHours?.close}
                  </p>
                )}
              </div>
            )}

            {/* Embedded Mini Google Map */}
            {mapsApiKey && typeof restaurant.lat === 'number' && typeof restaurant.lng === 'number' && (
              <div className="rounded-2xl overflow-hidden border border-sky-200/80 dark:border-sky-800/50 h-52 bg-sky-50">
                <MyJpgMapsProvider apiKey={mapsApiKey}>
                  <GoogleMapCanvas
                    mapId={DEFAULT_GOOGLE_MAP_ID}
                    defaultCenter={{ lat: restaurant.lat, lng: restaurant.lng }}
                    defaultZoom={16}
                    colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
                    gestureHandling="cooperative"
                    streetViewControl={false}
                    mapTypeControl={false}
                    internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
                    className="w-full h-full"
                  >
                    <AdvancedMarker position={{ lat: restaurant.lat, lng: restaurant.lng }} title={restaurant.name}>
                      <Pin background="#0284C7" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                    </AdvancedMarker>
                  </GoogleMapCanvas>
                </MyJpgMapsProvider>
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-[#0F1C36] border border-sky-200/70 dark:border-sky-800/40 text-[10.5px] font-semibold text-slate-500 dark:text-sky-300/75 space-y-1">
              <p>Source: {restaurant.sourceAttribution || (restaurant.source === 'myjpg' ? 'MYJPG Owner Listing' : 'Google Places API (New)')}</p>
              {restaurant.lastVerifiedAt && (
                <p>Last verified: {new Date(restaurant.lastVerifiedAt).toLocaleString()}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {restaurant.claimStatus !== 'claimed' && restaurant.source !== 'myjpg' && (
                <button
                  type="button"
                  onClick={() => setShowClaimModal(true)}
                  className="flex-1 py-2.5 rounded-2xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Store className="w-3.5 h-3.5" />
                  Claim Business
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSuggestPhone(restaurant.phone || '');
                  setSuggestDelivery(Boolean(restaurant.deliveryAvailable || restaurant.facilities?.delivery));
                  setShowSuggestUpdateModal(true);
                }}
                className="flex-1 py-2.5 rounded-2xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                Suggest Update
              </button>
              <button
                type="button"
                onClick={() => setShowReportModal(true)}
                className="flex-1 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                Report Issue
              </button>
            </div>
          </section>
        )}

        {/* GALLERY TAB */}
        {activeTab === 'photos' && (
          <section className="animate-fade-up grid grid-cols-2 gap-2.5">
            {galleryImages.length > 0 ? (
              galleryImages.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setZoomedImage(img)}
                  className="aspect-video rounded-2xl overflow-hidden border border-sky-200/80 dark:border-sky-800/50 cursor-pointer"
                >
                  <img src={img} alt={`${restaurant.name} photo ${i + 1}`} className="w-full h-full object-cover" />
                </button>
              ))
            ) : (
              <div className="col-span-2 aspect-video rounded-2xl overflow-hidden border border-sky-200/80 dark:border-sky-800/50">
                <DiningPhoto
                  placeId={restaurant.placeId}
                  photoRef={restaurant.photoRef}
                  category={restaurant.category}
                  alt={restaurant.name}
                  width={900}
                  height={506}
                />
              </div>
            )}
          </section>
        )}
      </div>

      {/* Fullscreen Zoom Modal for Menu / Gallery Photos */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
        >
          <button
            type="button"
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
            onClick={() => setZoomedImage(null)}
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomedImage}
            alt="Zoomed menu or gallery"
            className="max-w-full max-h-full object-contain rounded-xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Report Issue Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md bg-white dark:bg-[#0F1C36] rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border border-sky-200 dark:border-sky-800/50"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Report Incorrect Info</h3>
              <button type="button" onClick={() => setShowReportModal(false)} className="cursor-pointer"><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option>Incorrect info / address</option>
              <option>Permanently closed</option>
              <option>Relocated</option>
              <option>Wrong phone number</option>
              <option>Duplicate listing</option>
            </select>
            <textarea
              rows={3}
              required
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Share details so admin can verify..."
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={submittingReport}
              className="w-full py-2.5 rounded-2xl bg-rose-600 text-white text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {submittingReport ? 'Sending...' : 'Submit Report'}
            </button>
          </form>
        </div>
      )}

      {/* Claim Business Modal */}
      {showClaimModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitClaim}
            className="w-full max-w-md bg-white dark:bg-[#0F1C36] rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border border-sky-200 dark:border-sky-800/50"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Claim This Business</h3>
              <button type="button" onClick={() => setShowClaimModal(false)} className="cursor-pointer"><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/75">
              An MYJPG administrator will verify ownership before granting dashboard access.
            </p>
            <input
              type="tel"
              required
              value={claimPhone}
              onChange={(e) => setClaimPhone(e.target.value)}
              placeholder="Business owner phone *"
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <textarea
              rows={2}
              value={claimNotes}
              onChange={(e) => setClaimNotes(e.target.value)}
              placeholder="Proof of ownership note (FSSAI / GST / shop card details)"
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={submittingClaim}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {submittingClaim ? 'Submitting...' : 'Submit Claim Request'}
            </button>
          </form>
        </div>
      )}
      {/* Suggest Listing Update (Admin Approval) Modal */}
      {showSuggestUpdateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSuggestUpdate}
            className="w-full max-w-md bg-white dark:bg-[#0F1C36] rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border border-sky-200 dark:border-sky-800/50"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Suggest Listing Update</h3>
              <button type="button" onClick={() => setShowSuggestUpdateModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/75">
              Changes to hours, phone, or takeaway/delivery options go to Admin moderation before publishing.
            </p>
            <input
              type="tel"
              value={suggestPhone}
              onChange={(e) => setSuggestPhone(e.target.value)}
              placeholder="Updated phone / order number"
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={suggestHours}
              onChange={(e) => setSuggestHours(e.target.value)}
              placeholder="Updated timings (e.g. 9:00 AM - 10:30 PM)"
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-sky-100 cursor-pointer">
              <input
                type="checkbox"
                checked={suggestDelivery}
                onChange={(e) => setSuggestDelivery(e.target.checked)}
                className="w-4 h-4 accent-sky-600"
              />
              <span>Direct Phone / WhatsApp Delivery Available</span>
            </label>
            <textarea
              rows={2}
              value={suggestNotes}
              onChange={(e) => setSuggestNotes(e.target.value)}
              placeholder="Additional notes or updated menu items..."
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-[#132342] border border-sky-200 dark:border-sky-700/50 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={submittingSuggest}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {submittingSuggest ? 'Submitting...' : 'Submit for Admin Review'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
