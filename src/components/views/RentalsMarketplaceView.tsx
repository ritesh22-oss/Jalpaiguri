import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Flag,
  Home,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  PlusCircle,
  Search,
  Share2,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, setDoc, where } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { apiUrl } from '../../lib/apiUrl';
import { openResidentContact, isDeveloperTestMode, isActiveDeveloperTestSession } from '../../lib/developerTestMode';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useTheme } from '../../context/ThemeContext';
import { JALPAIGURI_CORE_CENTER } from '../../utils/googleMapsHelpers';
import {
  ALL_RENTAL_CATEGORIES,
  DiscoveryLoadState,
  RENTAL_SUBCATEGORIES,
  RentalDurationUnit,
  RentalGroup,
  RentalListing,
  RentalRequest
} from '../../types/localServices';
import {
  JALPAIGURI_SERVICE_LOCALITIES,
  buildLocalServiceDirectionsPayload,
  calculateDistanceKm,
  formatDistanceLabel,
  getRentalGroupForCategory,
  getSavedServiceIds,
  setSavedServiceIds
} from '../../utils/localServicesShared';
import { formatINR, formatTimeAgo, uploadLocalServiceMedia } from '../../utils/localServicesClient';
import { LocalServicePhoto } from '../local-services/LocalServicePhoto';
import { LocalServiceMapMarker, LocalServiceMapPanel, MapLegendEntry } from '../local-services/LocalServiceMapPanel';
import { ServiceStateView } from '../local-services/ServiceStateView';
import { ServiceReportModal } from '../local-services/ServiceReportModal';

type MainTab = 'explore' | 'create' | 'my-listings' | 'requests' | 'saved';
type RadiusOpt = '1' | '3' | '5' | 'all';

const RENTAL_LEGEND: MapLegendEntry[] = [
  { label: 'Vehicle Rentals', colorClass: 'bg-blue-600' },
  { label: 'Property Rentals', colorClass: 'bg-sky-500' },
  { label: 'Equipment Rentals', colorClass: 'bg-cyan-600' }
];

function markerColorForGroup(group: RentalGroup): string {
  if (group === 'vehicle') return '#2563EB';
  if (group === 'property') return '#0EA5E9';
  return '#0891B2';
}

export const RentalsMarketplaceView: React.FC = () => {
  const { goBack, navigate, params, currentView } = useNav();
  const { firebaseUser, user } = useAuth();
  const { location, status: locationStatus } = useLocation();
  const { isDarkMode } = useTheme();
  const isSandbox = isDeveloperTestMode() || isActiveDeveloperTestSession();

  const userLat = location?.lat ?? JALPAIGURI_CORE_CENTER.lat;
  const userLng = location?.lng ?? JALPAIGURI_CORE_CENTER.lng;
  const localityLabel = location?.locality || 'Jalpaiguri';

  const initialTab: MainTab =
    currentView === 'list-property' || params?.tab === 'create'
      ? 'create'
      : params?.tab === 'my-requests'
      ? 'requests'
      : 'explore';

  const [mainTab, setMainTab] = useState<MainTab>(initialTab);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All Rentals');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (typeof params?.query === 'string' && params.query.trim()) {
      setSearchInput(params.query.trim());
      setSearch(params.query.trim());
    }
    if (typeof params?.category === 'string' && params.category.trim()) {
      setSelectedCategory(params.category.trim());
    }
  }, [params?.query, params?.category]);

  // Dynamic filters
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [durationFilter, setDurationFilter] = useState<'' | RentalDurationUnit>('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [nearestFirst, setNearestFirst] = useState(true);
  const [radius, setRadius] = useState<RadiusOpt>('all');
  // Vehicle-only filters
  const [driveModeFilter, setDriveModeFilter] = useState('');
  const [fuelFilter, setFuelFilter] = useState('');
  // Property-only filters
  const [bedroomsFilter, setBedroomsFilter] = useState('');
  const [furnishedFilter, setFurnishedFilter] = useState('');
  // Equipment-only filters
  const [deliveryOnly, setDeliveryOnly] = useState(false);

  // Data
  const [discovered, setDiscovered] = useState<RentalListing[]>([]);
  const [approvedListings, setApprovedListings] = useState<RentalListing[]>([]);
  const [myListings, setMyListings] = useState<RentalListing[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<RentalRequest[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<RentalRequest[]>([]);
  const [loadState, setLoadState] = useState<DiscoveryLoadState>('loading');
  const [apiMessage, setApiMessage] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>(() => getSavedServiceIds('rentals'));

  // Detail & modals
  const [selectedListing, setSelectedListing] = useState<(RentalListing & { distanceKm: number; distanceText: string }) | null>(null);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<RentalListing | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [toast, setToast] = useState('');

  // Create listing form
  const [cTitle, setCTitle] = useState('');
  const [cCategory, setCCategory] = useState<string>('Scooty Rental');
  const [cDesc, setCDesc] = useState('');
  const [cPrice, setCPrice] = useState('');
  const [cUnit, setCUnit] = useState<RentalDurationUnit>('daily');
  const [cDeposit, setCDeposit] = useState('');
  const [cAvailFrom, setCAvailFrom] = useState('');
  const [cAvailTo, setCAvailTo] = useState('');
  const [cLocality, setCLocality] = useState(localityLabel);
  const [cPublicAddress, setCPublicAddress] = useState('');
  const [cPrivateAddress, setCPrivateAddress] = useState('');
  const [cPhone, setCPhone] = useState(user?.phone || '');
  const [cSharePhone, setCSharePhone] = useState(false);
  const [cDelivery, setCDelivery] = useState(false);
  const [cConditions, setCConditions] = useState('');
  const [cCancel, setCCancel] = useState('');
  const [cDriveMode, setCDriveMode] = useState<'Self-drive' | 'With driver' | 'Both'>('Self-drive');
  const [cFuel, setCFuel] = useState<'Petrol' | 'Electric' | 'Diesel' | 'CNG' | 'Manual'>('Petrol');
  const [cLicence, setCLicence] = useState(true);
  const [cBedrooms, setCBedrooms] = useState('1');
  const [cFurnished, setCFurnished] = useState<'Furnished' | 'Semi-Furnished' | 'Unfurnished'>('Semi-Furnished');
  const [cAmenities, setCAmenities] = useState('');
  const [cPhotos, setCPhotos] = useState<File[]>([]);
  const [cSaving, setCSaving] = useState(false);

  // Rental request form
  const [reqStart, setReqStart] = useState('');
  const [reqEnd, setReqEnd] = useState('');
  const [reqMsg, setReqMsg] = useState('');
  const [reqPhone, setReqPhone] = useState(user?.phone || '');
  const [reqConsent, setReqConsent] = useState(true);
  const [reqSaving, setReqSaving] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchDiscovered = useCallback(async (force = false) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoadState('offline');
      return;
    }
    setLoadState('loading');
    setApiMessage('');
    try {
      const qs = new URLSearchParams();
      if (force) qs.set('force', '1');
      if (Number.isFinite(userLat) && Number.isFinite(userLng)) {
        qs.set('lat', String(userLat));
        qs.set('lng', String(userLng));
      }
      const res = await fetch(apiUrl(`/api/local-services/rentals/discover?${qs.toString()}`), {
        signal: AbortSignal.timeout(15000)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.apiAvailable === false) {
        setDiscovered(Array.isArray(data.items) ? data.items : []);
        setApiMessage(data.error || data.syncState?.message || 'External rental business discovery unavailable.');
        setLoadState('api_unavailable');
        return;
      }
      setDiscovered(Array.isArray(data.items) ? data.items : []);
      setLoadState('ready');
    } catch (err: any) {
      setApiMessage(err?.message || 'Unable to reach discovery server.');
      setLoadState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'api_unavailable');
    }
  }, [userLat, userLng]);

  useEffect(() => {
    void fetchDiscovered(false);
  }, [fetchDiscovered]);

  // Firestore approved public listings
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'rentalListings'), where('status', '==', 'approved'), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as RentalListing[];
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setApprovedListings(list);
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // User's own listings & requests
  useEffect(() => {
    if (!firebaseUser) {
      setMyListings([]);
      setOutgoingRequests([]);
      setIncomingRequests([]);
      return;
    }
    const u1 = onSnapshot(
      query(collection(db, 'rentalListings'), where('ownerUid', '==', firebaseUser.uid), limit(50)),
      (snap) => setMyListings(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as RentalListing[]),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'rentalRequests'), where('requesterUid', '==', firebaseUser.uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as RentalRequest[];
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setOutgoingRequests(list);
      },
      () => {}
    );
    const u3 = onSnapshot(
      query(collection(db, 'rentalRequests'), where('ownerUid', '==', firebaseUser.uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as RentalRequest[];
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setIncomingRequests(list);
      },
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [firebaseUser]);

  const activeGroup: RentalGroup | 'all' =
    selectedCategory === 'All Rentals' ? 'all' : getRentalGroupForCategory(selectedCategory);

  const mergedListings = useMemo(() => {
    const combined = [...approvedListings, ...discovered];
    return combined.map((l) => {
      const distanceKm = calculateDistanceKm(userLat, userLng, l.lat, l.lng);
      return { ...l, distanceKm, distanceText: formatDistanceLabel(distanceKm) };
    });
  }, [approvedListings, discovered, userLat, userLng]);

  const filteredListings = useMemo(() => {
    return mergedListings
      .filter((l) => {
        if (mainTab === 'saved' && !savedIds.includes(l.id)) return false;
        if (selectedCategory !== 'All Rentals' && l.category !== selectedCategory) return false;
        if (availableOnly && !l.isAvailableNow) return false;
        if (verifiedOnly && !l.ownerVerified) return false;
        if (durationFilter && l.priceUnit !== durationFilter) return false;
        if (maxPrice && Number(maxPrice) > 0 && l.price > Number(maxPrice)) return false;
        if (radius !== 'all' && l.distanceKm > Number(radius)) return false;
        if (activeGroup === 'vehicle') {
          if (driveModeFilter && l.vehicleMeta?.driveMode !== driveModeFilter && l.vehicleMeta?.driveMode !== 'Both') return false;
          if (fuelFilter && l.vehicleMeta?.fuelType !== fuelFilter) return false;
        }
        if (activeGroup === 'property') {
          if (bedroomsFilter && Number(l.propertyMeta?.bedrooms || 0) < Number(bedroomsFilter)) return false;
          if (furnishedFilter && l.propertyMeta?.furnished !== furnishedFilter) return false;
        }
        if (activeGroup === 'equipment' && deliveryOnly && !l.deliveryAvailable) return false;
        if (search.trim()) {
          const hay = `${l.title} ${l.category} ${l.group} ${l.description} ${l.locality} ${l.publicAddress}`.toLowerCase();
          if (!search.toLowerCase().split(/\s+/).every((t) => hay.includes(t))) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (nearestFirst) return a.distanceKm - b.distanceKm;
        return (a.isExternalBusiness ? 1 : 0) - (b.isExternalBusiness ? 1 : 0) || (a.price || 999999) - (b.price || 999999);
      });
  }, [
    mergedListings,
    mainTab,
    savedIds,
    selectedCategory,
    availableOnly,
    verifiedOnly,
    durationFilter,
    maxPrice,
    radius,
    activeGroup,
    driveModeFilter,
    fuelFilter,
    bedroomsFilter,
    furnishedFilter,
    deliveryOnly,
    search,
    nearestFirst
  ]);

  const mapMarkers: LocalServiceMapMarker[] = useMemo(
    () =>
      filteredListings.map((l) => ({
        id: l.id,
        title: l.title,
        subtitle: l.category,
        address: l.publicAddress,
        lat: l.lat,
        lng: l.lng,
        colorHex: markerColorForGroup(l.group),
        phone: l.sharePhoneBeforeBooking ? l.ownerPhone : undefined,
        distanceText: l.distanceText,
        badgeText: l.isExternalBusiness ? 'External Provider' : l.price > 0 ? `${formatINR(l.price)}/${l.priceUnit}` : undefined,
        placeId: l.placeId,
        payload: l
      })),
    [filteredListings]
  );

  // Open deep-linked rental-detail if provided
  useEffect(() => {
    if (params?.rentalId && mergedListings.length > 0) {
      const hit = mergedListings.find((l) => l.id === params.rentalId);
      if (hit) {
        setSelectedListing(hit);
        setCarouselIdx(0);
      } else {
        showToast('This rental listing is no longer available — showing active alternatives.');
      }
    }
  }, [params?.rentalId, mergedListings]);

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      setSavedServiceIds('rentals', next);
      showToast(prev.includes(id) ? 'Removed from saved' : 'Saved rental');
      return next;
    });
  };

  const handleSaveListing = async (targetStatus: 'draft' | 'pending') => {
    if (!firebaseUser) return navigate('auth');
    if (isSandbox) return showToast('Developer Test Mode blocks publishing live rentals.');
    if (!cTitle.trim() || !cPrice || Number(cPrice) <= 0) {
      showToast('Please enter listing title and valid rental price.');
      return;
    }
    setCSaving(true);
    try {
      const id = `rl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const uploadedUrls: string[] = [];
      for (const file of cPhotos.slice(0, 6)) {
        const url = await uploadLocalServiceMedia('rentals', id, 'listings', file);
        uploadedUrls.push(url);
      }
      const group = getRentalGroupForCategory(cCategory);
      const locInfo = JALPAIGURI_SERVICE_LOCALITIES.find((l) => l.name === cLocality);
      const nowIso = new Date().toISOString();
      const payload: RentalListing = {
        id,
        ownerUid: firebaseUser.uid,
        ownerName: user?.name || firebaseUser.displayName || 'Owner',
        ownerVerified: false,
        ownerPhone: cPhone.trim(),
        sharePhoneBeforeBooking: cSharePhone,
        title: cTitle.trim().slice(0, 120),
        group,
        category: cCategory,
        description: cDesc.trim().slice(0, 1200),
        photos: uploadedUrls,
        price: Number(cPrice),
        priceUnit: cUnit,
        deposit: cDeposit ? Number(cDeposit) : undefined,
        availableFrom: cAvailFrom || undefined,
        availableTo: cAvailTo || undefined,
        isAvailableNow: true,
        deliveryAvailable: cDelivery,
        conditions: cConditions.trim(),
        cancellationTerms: cCancel.trim(),
        locality: cLocality || localityLabel,
        publicAddress: cPublicAddress.trim() || `${cLocality || localityLabel}, Jalpaiguri`,
        privateFullAddress: group === 'property' ? cPrivateAddress.trim() : undefined,
        lat: locInfo?.lat ?? userLat,
        lng: locInfo?.lng ?? userLng,
        vehicleMeta:
          group === 'vehicle'
            ? { vehicleType: cCategory, driveMode: cDriveMode, fuelType: cFuel, licenceRequired: cLicence }
            : undefined,
        propertyMeta:
          group === 'property'
            ? {
                bedrooms: Number(cBedrooms) || undefined,
                furnished: cFurnished,
                propertyType: cCategory,
                amenities: cAmenities.split(',').map((s) => s.trim()).filter(Boolean)
              }
            : undefined,
        equipmentMeta: group === 'equipment' ? { equipmentType: cCategory } : undefined,
        isExternalBusiness: false,
        source: {
          sourceType: 'user',
          sourceName: 'MYJPG Resident Listing',
          retrievedAt: nowIso,
          sourcePriority: 2
        },
        status: targetStatus,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(doc(collection(db, 'rentalListings'), id), payload);
      showToast(targetStatus === 'draft' ? 'Saved as draft!' : 'Submitted for admin approval!');
      setCTitle('');
      setCDesc('');
      setCPrice('');
      setCPhotos([]);
      setPreviewMode(false);
      setMainTab('my-listings');
    } catch (err: any) {
      showToast(err?.message || 'Could not save listing.');
    } finally {
      setCSaving(false);
    }
  };

  const handleSubmitRentalRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedListing) return navigate('auth');
    if (isSandbox) return showToast('Developer Test Mode blocks live rental requests.');
    if (!reqStart || !reqEnd || reqEnd < reqStart) {
      showToast('Select valid start and end dates.');
      return;
    }
    setReqSaving(true);
    try {
      const id = `rr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const payload: RentalRequest = {
        id,
        listingId: selectedListing.id,
        listingTitle: selectedListing.title,
        listingGroup: selectedListing.group,
        listingCategory: selectedListing.category,
        ownerUid: selectedListing.ownerUid,
        ownerName: selectedListing.ownerName,
        requesterUid: firebaseUser.uid,
        requesterName: user?.name || firebaseUser.displayName || 'Citizen',
        requesterPhone: reqConsent ? reqPhone.trim() : '',
        shareContactConsent: reqConsent,
        startDate: reqStart,
        endDate: reqEnd,
        durationUnit: selectedListing.priceUnit,
        quotedPrice: selectedListing.price || undefined,
        message: reqMsg.trim().slice(0, 400),
        status: 'Pending',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(doc(collection(db, 'rentalRequests'), id), payload);
      if (selectedListing.ownerUid && selectedListing.ownerUid !== 'external_directory') {
        const token = await firebaseUser.getIdToken();
        void fetch(apiUrl('/api/local-services/notify'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            recipientUid: selectedListing.ownerUid,
            sourceCollection: 'rentalRequests',
            sourceId: id,
            eventId: `rr_new_${id}`,
            type: 'RENTAL_REQUEST_NEW',
            category: 'rentals',
            title: 'New rental request received',
            message: `${payload.requesterName} requested "${selectedListing.title}" (${reqStart} to ${reqEnd}).`,
            actionType: 'rentals',
            actionParams: { tab: 'my-requests' }
          })
        });
      }
      showToast('Request sent! Not confirmed until owner accepts.');
      setShowRequestModal(false);
      setSelectedListing(null);
      setMainTab('requests');
    } catch (err: any) {
      showToast(err?.message || 'Failed to submit request.');
    } finally {
      setReqSaving(false);
    }
  };

  const handleRespondRentalRequest = async (reqId: string, action: 'Accepted' | 'Rejected' | 'Cancelled' | 'Completed') => {
    if (!firebaseUser) return;
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(apiUrl(`/api/local-services/rentals/requests/${reqId}/respond`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Could not update request.');
        return;
      }
      showToast(`Booking request marked ${action}`);
    } catch {
      showToast('Network error updating request.');
    }
  };

  const effectiveEmptyState: DiscoveryLoadState =
    locationStatus === 'denied' && filteredListings.length === 0
      ? 'permission_denied'
      : loadState === 'loading' && mergedListings.length === 0
      ? 'loading'
      : loadState === 'offline' && mergedListings.length === 0
      ? 'offline'
      : loadState === 'api_unavailable' && mergedListings.length === 0
      ? 'api_unavailable'
      : 'empty';

  const createGroup = getRentalGroupForCategory(cCategory);

  return (
    <div className="min-h-full w-full bg-gradient-to-b from-blue-50 via-[#F4FAFF] to-white dark:from-[#061126] dark:via-[#081733] dark:to-[#040B1A] pb-32 transition-colors">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#08152E]/90 backdrop-blur-md border-b border-sky-200/70 dark:border-sky-900/60">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button type="button" onClick={goBack} className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-[#102344] border border-sky-200/80 dark:border-sky-800/60 flex items-center justify-center text-sky-800 dark:text-sky-100 cursor-pointer shrink-0">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                  MYJPG Rentals
                </h1>
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {localityLabel}, Jalpaiguri
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMainTab('create')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-[11px] font-black shadow-sm cursor-pointer shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>List Rental</span>
            </button>
          </div>

          {/* Primary Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'explore' as MainTab, label: 'Explore Rentals' },
              { id: 'create' as MainTab, label: 'List Your Rental' },
              { id: 'my-listings' as MainTab, label: `My Listings (${myListings.length})` },
              { id: 'requests' as MainTab, label: `Requests (${incomingRequests.length + outgoingRequests.length})` },
              { id: 'saved' as MainTab, label: `Saved (${savedIds.length})` }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMainTab(t.id)}
                className={`shrink-0 px-3 py-2 rounded-xl text-[11px] font-black cursor-pointer transition-all ${
                  mainTab === t.id
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm'
                    : 'bg-sky-50 dark:bg-[#0F2140] text-slate-700 dark:text-sky-200 border border-sky-200/70 dark:border-sky-800/50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {(mainTab === 'explore' || mainTab === 'saved') && (
            <>
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-2 rounded-2xl bg-sky-50/80 dark:bg-[#0F2140] border border-sky-200 dark:border-sky-800/60 px-3 py-2.5 focus-within:ring-2 focus-within:ring-sky-500">
                  <Search className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search bikes, scooty, rooms, cars, event halls, equipment..."
                    className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-300/60 focus:outline-none"
                  />
                  {searchInput && (
                    <button type="button" onClick={() => { setSearchInput(''); setSearch(''); }} className="text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`h-10 px-3 rounded-2xl border flex items-center gap-1 text-xs font-extrabold cursor-pointer ${
                    showFilters ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white dark:bg-[#0F2140] border-sky-200 dark:border-sky-800/60 text-sky-800 dark:text-sky-100'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {ALL_RENTAL_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setDriveModeFilter('');
                      setFuelFilter('');
                      setBedroomsFilter('');
                      setFurnishedFilter('');
                      setDeliveryOnly(false);
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-extrabold border cursor-pointer transition-all ${
                      selectedCategory === cat
                        ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white border-transparent'
                        : 'bg-white dark:bg-[#0F2140] text-slate-700 dark:text-sky-100 border-sky-200/80 dark:border-sky-800/50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 space-y-4">
        {/* EXPLORE / SAVED */}
        {(mainTab === 'explore' || mainTab === 'saved') && (
          <>
            {showFilters && (
              <section className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-4 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input type="number" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Max price (₹)" className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white" />
                  <select value={durationFilter} onChange={(e) => setDurationFilter(e.target.value as any)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                    <option value="">Any duration</option>
                    <option value="hourly">Hourly</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                  <select value={radius} onChange={(e) => setRadius(e.target.value as RadiusOpt)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                    <option value="all">All Jalpaiguri</option>
                    <option value="1">Within 1 km</option>
                    <option value="3">Within 3 km</option>
                    <option value="5">Within 5 km</option>
                  </select>
                  <button type="button" onClick={() => setNearestFirst((v) => !v)} className={`rounded-xl px-3 py-2 text-xs font-extrabold border cursor-pointer ${nearestFirst ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'}`}>
                    {nearestFirst ? 'Nearest First' : 'Sort by Price'}
                  </button>
                </div>

                {/* Group-specific dynamic filters */}
                {activeGroup === 'vehicle' && (
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-sky-100 dark:border-sky-800/60">
                    <select value={driveModeFilter} onChange={(e) => setDriveModeFilter(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                      <option value="">Self-drive or Driver</option>
                      <option value="Self-drive">Self-drive</option>
                      <option value="With driver">With driver</option>
                    </select>
                    <select value={fuelFilter} onChange={(e) => setFuelFilter(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                      <option value="">Any Fuel Type</option>
                      {['Petrol', 'Electric', 'Diesel', 'CNG', 'Manual'].map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </div>
                )}

                {activeGroup === 'property' && (
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-sky-100 dark:border-sky-800/60">
                    <select value={bedroomsFilter} onChange={(e) => setBedroomsFilter(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                      <option value="">Any Bedrooms</option>
                      <option value="1">1+ BHK</option>
                      <option value="2">2+ BHK</option>
                      <option value="3">3+ BHK</option>
                    </select>
                    <select value={furnishedFilter} onChange={(e) => setFurnishedFilter(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                      <option value="">Any Furnishing</option>
                      <option value="Furnished">Furnished</option>
                      <option value="Semi-Furnished">Semi-Furnished</option>
                      <option value="Unfurnished">Unfurnished</option>
                    </select>
                  </div>
                )}

                {activeGroup === 'equipment' && (
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-sky-200 pt-1 border-t border-sky-100 dark:border-sky-800/60">
                    <input type="checkbox" checked={deliveryOnly} onChange={(e) => setDeliveryOnly(e.target.checked)} />
                    Delivery Available Only
                  </label>
                )}

                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setAvailableOnly((v) => !v)} className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${availableOnly ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'}`}>Available Now</button>
                  <button type="button" onClick={() => setVerifiedOnly((v) => !v)} className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${verifiedOnly ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'}`}>Verified Owners</button>
                </div>
              </section>
            )}

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-700 dark:text-sky-200">
                {filteredListings.length} {selectedCategory === 'All Rentals' ? 'rentals & providers' : selectedCategory}
              </p>
              <div className="inline-flex items-center gap-1 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-1">
                <button type="button" onClick={() => setViewMode('list')} className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer ${viewMode === 'list' ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white' : 'text-slate-600 dark:text-sky-200'}`}>
                  <List className="w-3.5 h-3.5" /> List View
                </button>
                <button type="button" onClick={() => setViewMode('map')} className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer ${viewMode === 'map' ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white' : 'text-slate-600 dark:text-sky-200'}`}>
                  <MapIcon className="w-3.5 h-3.5" /> Map View
                </button>
              </div>
            </div>

            {viewMode === 'map' ? (
              <LocalServiceMapPanel
                markers={mapMarkers}
                legend={RENTAL_LEGEND}
                userLat={userLat}
                userLng={userLng}
                isDarkMode={isDarkMode}
                onSelectDetail={(m) => { setSelectedListing(m.payload); setCarouselIdx(0); }}
                onGetDirections={(m) => {
                  const l: RentalListing & { distanceText?: string } = m.payload;
                  navigate('maps-explorer', buildLocalServiceDirectionsPayload({ id: l.id, name: l.title, vertical: 'rentals', categoryLabel: l.category, address: l.publicAddress, lat: l.lat, lng: l.lng, placeId: l.placeId, distanceText: l.distanceText }));
                }}
                onCall={(phone) => openResidentContact(`tel:${phone}`)}
              />
            ) : filteredListings.length === 0 ? (
              <ServiceStateView
                state={effectiveEmptyState}
                description={loadState === 'api_unavailable' ? apiMessage : undefined}
                onRetry={() => fetchDiscovered(true)}
                primaryActionLabel="List Your Rental"
                onPrimaryAction={() => setMainTab('create')}
                suggestions={['All Rentals', 'Scooty Rental', 'Room Rental', 'PG Accommodation', 'Car Rental', 'Camera Rental']}
                onSelectSuggestion={(s) => { setSelectedCategory(s); setMainTab('explore'); }}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredListings.map((l) => {
                  const saved = savedIds.includes(l.id);
                  return (
                    <article key={l.id} className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/55 overflow-hidden shadow-sm flex flex-col">
                      <button type="button" onClick={() => { setSelectedListing(l); setCarouselIdx(0); }} className="relative h-44 w-full cursor-pointer">
                        <LocalServicePhoto src={l.photos?.[0]} placeId={l.placeId} photoRef={l.photoRef} vertical="rentals" category={l.category} alt={l.title} />
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/95 dark:bg-[#0D1B36]/95 text-sky-800 dark:text-sky-200 text-[10px] font-black shadow-sm">
                          {l.category}
                        </span>
                        <span className={`absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black shadow-sm ${l.isExternalBusiness ? 'bg-slate-900/80 text-white' : 'bg-sky-600 text-white'}`}>
                          {l.isExternalBusiness ? 'External Business — Confirm Availability' : `${formatINR(l.price)} / ${l.priceUnit}`}
                        </span>
                      </button>

                      <div className="p-4 flex-1 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 onClick={() => { setSelectedListing(l); setCarouselIdx(0); }} className="text-[15px] font-black text-slate-900 dark:text-white leading-snug cursor-pointer">
                            {l.title}
                          </h3>
                          <button type="button" onClick={() => toggleSave(l.id)} className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border cursor-pointer ${saved ? 'bg-sky-600 border-sky-600 text-white' : 'bg-sky-50 dark:bg-[#132544] border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-200'}`}>
                            <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                        <p className="text-[11px] font-medium text-slate-600 dark:text-sky-200/80 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span>{l.locality}{l.distanceText ? ` • ${l.distanceText}` : ''}</span>
                        </p>
                        {!l.isExternalBusiness && l.ownerVerified && (
                          <span className="inline-flex w-fit items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 text-[10px] font-extrabold">
                            <CheckCircle2 className="w-3 h-3" /> Verified Owner
                          </span>
                        )}
                        <div className="mt-auto pt-2 flex gap-2">
                          <button type="button" onClick={() => { setSelectedListing(l); setCarouselIdx(0); }} className="flex-1 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer">
                            <ExternalLink className="w-3.5 h-3.5" /> View Details
                          </button>
                          {l.sharePhoneBeforeBooking && l.ownerPhone && (
                            <button type="button" onClick={() => openResidentContact(`tel:${l.ownerPhone}`)} className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-100 text-xs font-extrabold cursor-pointer">
                              <Phone className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* CREATE RENTAL LISTING */}
        {mainTab === 'create' && (
          <div className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">List Your Rental</h2>
                <p className="text-xs text-slate-600 dark:text-sky-200/80">Publish vehicles, rooms, properties, or equipment for approval.</p>
              </div>
              <button type="button" onClick={() => setPreviewMode((v) => !v)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#132544] text-sky-700 dark:text-sky-200 text-xs font-bold cursor-pointer">
                <Eye className="w-3.5 h-3.5" /> {previewMode ? 'Edit' : 'Preview'}
              </button>
            </div>

            {previewMode ? (
              <div className="rounded-2xl bg-sky-50/70 dark:bg-[#11223E] p-4 space-y-2 border border-sky-200 dark:border-sky-800">
                <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-black">{cCategory}</span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">{cTitle || 'Listing Title Preview'}</h3>
                <p className="text-sm font-black text-sky-700 dark:text-sky-300">{cPrice ? `${formatINR(Number(cPrice))} / ${cUnit}` : 'Price not set'}{cDeposit ? ` • Deposit: ${formatINR(Number(cDeposit))}` : ''}</p>
                <p className="text-xs text-slate-600 dark:text-sky-200/85">{cDesc || 'Your description will appear here.'}</p>
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">{cPublicAddress || `${cLocality}, Jalpaiguri`}</p>
              </div>
            ) : (
              <div className="space-y-3">
                <input value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="Listing Title (e.g., Honda Activa 6G for rent) *" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={cCategory} onChange={(e) => setCCategory(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-white">
                    <optgroup label="Vehicle Rentals">{RENTAL_SUBCATEGORIES.vehicle.map((c) => <option key={c} value={c}>{c}</option>)}</optgroup>
                    <optgroup label="Property Rentals">{RENTAL_SUBCATEGORIES.property.map((c) => <option key={c} value={c}>{c}</option>)}</optgroup>
                    <optgroup label="Equipment Rentals">{RENTAL_SUBCATEGORIES.equipment.map((c) => <option key={c} value={c}>{c}</option>)}</optgroup>
                  </select>
                  <select value={cLocality} onChange={(e) => setCLocality(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-white">
                    {JALPAIGURI_SERVICE_LOCALITIES.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input type="number" value={cPrice} onChange={(e) => setCPrice(e.target.value)} placeholder="Price (₹) *" className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
                  <select value={cUnit} onChange={(e) => setCUnit(e.target.value as RentalDurationUnit)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-2 py-2.5 text-xs font-bold text-slate-900 dark:text-white">
                    <option value="hourly">Hourly</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
                  </select>
                  <input type="number" value={cDeposit} onChange={(e) => setCDeposit(e.target.value)} placeholder="Deposit (₹)" className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
                </div>

                {createGroup === 'vehicle' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <select value={cDriveMode} onChange={(e) => setCDriveMode(e.target.value as any)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                      <option value="Self-drive">Self-drive</option><option value="With driver">With driver</option><option value="Both">Both</option>
                    </select>
                    <select value={cFuel} onChange={(e) => setCFuel(e.target.value as any)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                      {['Petrol', 'Electric', 'Diesel', 'CNG', 'Manual'].map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-sky-200"><input type="checkbox" checked={cLicence} onChange={(e) => setCLicence(e.target.checked)} /> Licence Required</label>
                  </div>
                )}

                {createGroup === 'property' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input type="number" min="0" value={cBedrooms} onChange={(e) => setCBedrooms(e.target.value)} placeholder="Bedrooms" className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                      <select value={cFurnished} onChange={(e) => setCFurnished(e.target.value as any)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                        <option value="Furnished">Furnished</option><option value="Semi-Furnished">Semi-Furnished</option><option value="Unfurnished">Unfurnished</option>
                      </select>
                    </div>
                    <input value={cAmenities} onChange={(e) => setCAmenities(e.target.value)} placeholder="Amenities (comma-separated: Wi-Fi, Parking, Water 24x7)" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                    <input value={cPrivateAddress} onChange={(e) => setCPrivateAddress(e.target.value)} placeholder="Exact residential address (hidden until booking acceptance)" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                  </div>
                )}

                <textarea rows={3} value={cDesc} onChange={(e) => setCDesc(e.target.value)} placeholder="Describe condition, rules, what's included..." className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" value={cAvailFrom} onChange={(e) => setCAvailFrom(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                  <input type="date" value={cAvailTo} onChange={(e) => setCAvailTo(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                </div>
                <input value={cPublicAddress} onChange={(e) => setCPublicAddress(e.target.value)} placeholder="Public area / landmark address" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                <input value={cConditions} onChange={(e) => setCConditions(e.target.value)} placeholder="Rental conditions (ID proof, fuel policy, etc.)" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                <input value={cCancel} onChange={(e) => setCCancel(e.target.value)} placeholder="Cancellation terms" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="Owner contact phone" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
                <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-700 dark:text-sky-200">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={cSharePhone} onChange={(e) => setCSharePhone(e.target.checked)} /> Allow direct call before request acceptance</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={cDelivery} onChange={(e) => setCDelivery(e.target.checked)} /> Delivery available</label>
                </div>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-sky-50 dark:bg-[#132544] border border-dashed border-sky-400 text-xs font-bold text-sky-700 dark:text-sky-300 cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>{cPhotos.length ? `${cPhotos.length} photo(s) selected` : 'Upload Real Photos (up to 6)'}</span>
                  <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setCPhotos(Array.from(e.target.files || []).slice(0, 6))} />
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button type="button" disabled={cSaving} onClick={() => handleSaveListing('draft')} className="py-2.5 rounded-2xl bg-sky-100 dark:bg-[#142849] text-sky-800 dark:text-sky-100 text-xs font-extrabold cursor-pointer">
                Save Draft
              </button>
              <button type="button" disabled={cSaving} onClick={() => handleSaveListing('pending')} className="py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
                {cSaving && <Loader2 className="w-4 h-4 animate-spin" />} Submit for Approval
              </button>
            </div>
          </div>
        )}

        {/* MY LISTINGS */}
        {mainTab === 'my-listings' && (
          <div className="space-y-3">
            {!firebaseUser ? (
              <ServiceStateView state="empty" title="Sign In to Manage Your Listings" primaryActionLabel="Sign In" onPrimaryAction={() => navigate('auth')} />
            ) : myListings.length === 0 ? (
              <ServiceStateView state="empty" title="No Listings Published Yet" description="Create your first vehicle, property, or equipment rental listing." primaryActionLabel="List Your Rental" onPrimaryAction={() => setMainTab('create')} />
            ) : (
              myListings.map((l) => (
                <div key={l.id} className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-4 flex items-center justify-between gap-3">
                  <div>
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 text-[10px] font-black uppercase">{l.status}</span>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white mt-1">{l.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-sky-200">{l.category} • {formatINR(l.price)} / {l.priceUnit}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* REQUESTS */}
        {mainTab === 'requests' && (
          <div className="space-y-4">
            {!firebaseUser ? (
              <ServiceStateView state="empty" title="Sign In to View Rental Requests" primaryActionLabel="Sign In" onPrimaryAction={() => navigate('auth')} />
            ) : (
              <>
                <section className="space-y-2">
                  <h3 className="text-xs font-black uppercase text-sky-700 dark:text-sky-300">Incoming Requests ({incomingRequests.length})</h3>
                  {incomingRequests.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-sky-200/70">No incoming booking requests yet.</p>
                  ) : (
                    incomingRequests.map((r) => (
                      <div key={r.id} className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800 p-3.5 space-y-2">
                        <div className="flex justify-between gap-2">
                          <div>
                            <p className="text-xs font-black text-slate-900 dark:text-white">{r.listingTitle}</p>
                            <p className="text-[11px] text-slate-600 dark:text-sky-200">{r.requesterName} • {r.startDate} → {r.endDate}</p>
                            {r.shareContactConsent && r.requesterPhone && <p className="text-[11px] font-bold text-sky-700 dark:text-sky-300">Phone: {r.requesterPhone}</p>}
                          </div>
                          <span className="h-fit px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 text-[10px] font-black">{r.status}</span>
                        </div>
                        {r.status === 'Pending' && (
                          <div className="flex gap-2">
                            <button type="button" onClick={() => handleRespondRentalRequest(r.id, 'Accepted')} className="flex-1 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer">Accept</button>
                            <button type="button" onClick={() => handleRespondRentalRequest(r.id, 'Rejected')} className="flex-1 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer">Reject</button>
                          </div>
                        )}
                        {r.status === 'Accepted' && (
                          <button type="button" onClick={() => handleRespondRentalRequest(r.id, 'Completed')} className="w-full py-1.5 rounded-xl bg-cyan-600 text-white text-xs font-black cursor-pointer">Mark Completed</button>
                        )}
                      </div>
                    ))
                  )}
                </section>

                <section className="space-y-2">
                  <h3 className="text-xs font-black uppercase text-slate-700 dark:text-sky-200">My Rental Requests ({outgoingRequests.length})</h3>
                  {outgoingRequests.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-sky-200/70">You haven't requested any rentals yet.</p>
                  ) : (
                    outgoingRequests.map((r) => (
                      <div key={r.id} className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800 p-3.5 flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-black text-slate-900 dark:text-white">{r.listingTitle}</p>
                          <p className="text-[11px] text-slate-600 dark:text-sky-200">{r.startDate} → {r.endDate} • {formatTimeAgo(r.createdAt)}</p>
                          <p className="text-[10.5px] font-black text-sky-700 dark:text-sky-300 mt-0.5">Status: {r.status}</p>
                        </div>
                        {r.status === 'Pending' && (
                          <button type="button" onClick={() => handleRespondRentalRequest(r.id, 'Cancelled')} className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[10.5px] font-bold cursor-pointer">Cancel</button>
                        )}
                      </div>
                    ))
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </main>

      {/* Listing Detail Modal */}
      {selectedListing && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 shadow-2xl">
            <div className="relative h-56 w-full">
              <LocalServicePhoto
                src={selectedListing.photos?.[carouselIdx]}
                placeId={selectedListing.placeId}
                photoRef={selectedListing.photoRef}
                vertical="rentals"
                category={selectedListing.category}
                alt={selectedListing.title}
                width={900}
                height={520}
              />
              {selectedListing.photos?.length > 1 && (
                <>
                  <button type="button" onClick={() => setCarouselIdx((i) => (i - 1 + selectedListing.photos.length) % selectedListing.photos.length)} className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/55 text-white flex items-center justify-center cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setCarouselIdx((i) => (i + 1) % selectedListing.photos.length)} className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/55 text-white flex items-center justify-center cursor-pointer"><ChevronRight className="w-4 h-4" /></button>
                </>
              )}
              <button type="button" onClick={() => setSelectedListing(null)} className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-950/55 text-white flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="flex flex-wrap gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 text-[10.5px] font-extrabold">{selectedListing.category}</span>
                {selectedListing.ownerVerified && <span className="px-2.5 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 text-[10.5px] font-extrabold">Verified Owner</span>}
              </div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white leading-tight">{selectedListing.title}</h2>
              <p className="text-base font-black text-sky-700 dark:text-sky-300">
                {selectedListing.isExternalBusiness ? 'Contact provider for pricing & live availability' : `${formatINR(selectedListing.price)} / ${selectedListing.priceUnit}`}
                {selectedListing.deposit ? <span className="text-xs font-bold text-slate-500 dark:text-sky-200/75 ml-2">• Deposit {formatINR(selectedListing.deposit)}</span> : null}
              </p>
              <p className="text-xs text-slate-700 dark:text-sky-100/90 leading-relaxed">{selectedListing.description}</p>
              <p className="text-xs font-semibold text-slate-600 dark:text-sky-200 flex items-start gap-1.5">
                <Home className="w-4 h-4 text-sky-500 shrink-0" />
                <span>{selectedListing.publicAddress}{selectedListing.distanceText ? ` (${selectedListing.distanceText})` : ''}</span>
              </p>
              {selectedListing.conditions && <p className="text-[11px] text-slate-600 dark:text-sky-200/80"><strong>Terms:</strong> {selectedListing.conditions}</p>}
              {selectedListing.cancellationTerms && <p className="text-[11px] text-slate-600 dark:text-sky-200/80"><strong>Cancellation:</strong> {selectedListing.cancellationTerms}</p>}
              <p className="text-[10.5px] text-slate-500 dark:text-sky-300/75">
                Owner/Source: {selectedListing.ownerName} ({selectedListing.source?.sourceName}) • Private residential address protected until booking acceptance.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {!selectedListing.isExternalBusiness && (
                  <button type="button" onClick={() => setShowRequestModal(true)} className="py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black cursor-pointer col-span-2 sm:col-span-1">
                    Request Rental
                  </button>
                )}
                {selectedListing.sharePhoneBeforeBooking && selectedListing.ownerPhone && (
                  <button type="button" onClick={() => openResidentContact(`tel:${selectedListing.ownerPhone}`)} className="py-2.5 rounded-xl bg-cyan-600 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer">
                    <Phone className="w-4 h-4" /> Contact
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('maps-explorer', buildLocalServiceDirectionsPayload({ id: selectedListing.id, name: selectedListing.title, vertical: 'rentals', categoryLabel: selectedListing.category, address: selectedListing.publicAddress, lat: selectedListing.lat, lng: selectedListing.lng, placeId: selectedListing.placeId, distanceText: selectedListing.distanceText }))}
                  className="py-2.5 rounded-xl bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Navigation className="w-4 h-4" /> Map
                </button>
                <button type="button" onClick={() => toggleSave(selectedListing.id)} className="py-2.5 rounded-xl bg-sky-50 dark:bg-[#132544] text-sky-800 dark:text-sky-100 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">
                  <Bookmark className="w-4 h-4" /> Save
                </button>
                <button type="button" onClick={() => navigator.share?.({ title: selectedListing.title, text: `${selectedListing.title} — ${selectedListing.publicAddress}` }).catch(() => {})} className="py-2.5 rounded-xl bg-sky-50 dark:bg-[#132544] text-sky-800 dark:text-sky-100 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">
                  <Share2 className="w-4 h-4" /> Share
                </button>
                <button type="button" onClick={() => { setReportTarget(selectedListing); setSelectedListing(null); }} className="py-2.5 rounded-xl bg-slate-100 dark:bg-[#132544] text-slate-700 dark:text-sky-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">
                  <Flag className="w-4 h-4" /> Report
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Request Rental Modal */}
      {showRequestModal && selectedListing && (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form onSubmit={handleSubmitRentalRequest} className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Request Rental</h3>
              <button type="button" onClick={() => setShowRequestModal(false)} className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#132544] flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">{selectedListing.title}</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10.5px] font-bold text-slate-600 dark:text-sky-200">Start Date *</label>
                <input required type="date" value={reqStart} onChange={(e) => setReqStart(e.target.value)} className="mt-1 w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="text-[10.5px] font-bold text-slate-600 dark:text-sky-200">End Date *</label>
                <input required type="date" value={reqEnd} onChange={(e) => setReqEnd(e.target.value)} className="mt-1 w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white" />
              </div>
            </div>
            <textarea rows={2} value={reqMsg} onChange={(e) => setReqMsg(e.target.value)} placeholder="Optional message to owner..." className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white" />
            <input value={reqPhone} onChange={(e) => setReqPhone(e.target.value)} placeholder="Your phone number" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-sky-200">
              <input type="checkbox" checked={reqConsent} onChange={(e) => setReqConsent(e.target.checked)} />
              Share my phone number with the listing owner
            </label>
            <p className="text-[10.5px] text-slate-500 dark:text-sky-300/75">No online payment required. Booking is confirmed only after the owner accepts.</p>
            <button type="submit" disabled={reqSaving} className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
              {reqSaving && <Loader2 className="w-4 h-4 animate-spin" />} Send Booking Request
            </button>
          </form>
        </div>
      )}

      {reportTarget && (
        <ServiceReportModal
          vertical="rentals"
          targetCollection="rentalListings"
          targetId={reportTarget.id}
          targetName={reportTarget.title}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => showToast('Report submitted')}
        />
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[80] px-4 py-2 rounded-full bg-slate-900/90 text-white text-xs font-bold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
};
