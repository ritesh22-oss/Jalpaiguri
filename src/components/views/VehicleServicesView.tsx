import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  PlusCircle,
  Search,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Star,
  Wrench,
  X
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, setDoc, updateDoc, where } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { apiUrl } from '../../lib/apiUrl';
import { openResidentContact, isDeveloperTestMode, isActiveDeveloperTestSession } from '../../lib/developerTestMode';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useTheme } from '../../context/ThemeContext';
import { JALPAIGURI_CORE_CENTER } from '../../utils/googleMapsHelpers';
import {
  BREAKDOWN_TYPES,
  BreakdownType,
  DiscoveryLoadState,
  SupportedVehicleType,
  VEHICLE_CATEGORIES,
  VEHICLE_TYPES,
  VehicleAssistanceRequest,
  VehicleCategory,
  VehicleProviderProfile,
  VehicleServiceItem
} from '../../types/localServices';
import {
  buildLocalServiceDirectionsPayload,
  calculateDistanceKm,
  dedupeByPriority,
  formatDistanceLabel,
  getSavedServiceIds,
  parseVehicleSearchIntent,
  setSavedServiceIds
} from '../../utils/localServicesShared';
import { buildWhatsappUrl, formatTimeAgo } from '../../utils/localServicesClient';
import { LocalServicePhoto } from '../local-services/LocalServicePhoto';
import { LocalServiceMapMarker, LocalServiceMapPanel, MapLegendEntry } from '../local-services/LocalServiceMapPanel';
import { ServiceStateView } from '../local-services/ServiceStateView';
import { ServiceReportModal } from '../local-services/ServiceReportModal';

type RadiusOpt = '1' | '3' | '5' | 'all';

function markerColorForVehicle(cat: VehicleCategory): string {
  if (cat === 'Towing Services' || cat === 'Roadside Assistance') return '#0284C7';
  if (cat === 'Petrol Pumps') return '#0369A1';
  if (cat === 'EV Charging Stations') return '#0891B2';
  if (cat === 'Tyre & Puncture Shops' || cat === 'Wheel Alignment') return '#0EA5E9';
  if (cat === 'Vehicle Showrooms') return '#1D4ED8';
  return '#2563EB';
}

const VEHICLE_LEGEND: MapLegendEntry[] = [
  { label: 'Mechanics & Garages', colorClass: 'bg-blue-600' },
  { label: 'Tyre & Puncture', colorClass: 'bg-sky-500' },
  { label: 'Petrol Pumps', colorClass: 'bg-sky-700' },
  { label: 'EV Charging', colorClass: 'bg-cyan-600' },
  { label: 'Towing / Roadside', colorClass: 'bg-sky-600' },
  { label: 'Showrooms', colorClass: 'bg-blue-700' }
];

export const VehicleServicesView: React.FC = () => {
  const { goBack, navigate, params } = useNav();
  const { firebaseUser, user } = useAuth();
  const { location, status: locationStatus } = useLocation();
  const { isDarkMode } = useTheme();
  const isSandbox = isDeveloperTestMode() || isActiveDeveloperTestSession();

  const userLat = location?.lat ?? JALPAIGURI_CORE_CENTER.lat;
  const userLng = location?.lng ?? JALPAIGURI_CORE_CENTER.lng;
  const localityLabel = location?.locality || 'Jalpaiguri';

  // Core UI state
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory>('All Vehicle Services');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (typeof params?.query === 'string' && params.query.trim()) {
      setSearchInput(params.query.trim());
      setSearch(params.query.trim());
    }
    if (typeof params?.category === 'string' && params.category.trim()) {
      const cat = params.category.trim() as VehicleCategory;
      setSelectedCategory(cat);
    }
  }, [params?.query, params?.category]);

  // Filters
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [nearestFirst, setNearestFirst] = useState(true);
  const [selectedVehicleTypes, setSelectedVehicleTypes] = useState<SupportedVehicleType[]>([]);
  const [homeServiceOnly, setHomeServiceOnly] = useState(false);
  const [roadsideOnly, setRoadsideOnly] = useState(false);
  const [is24hOnly, setIs24hOnly] = useState(false);
  const [radius, setRadius] = useState<RadiusOpt>('all');
  const [savedOnly, setSavedOnly] = useState(false);

  // Data
  const [discovered, setDiscovered] = useState<VehicleServiceItem[]>([]);
  const [firestoreServices, setFirestoreServices] = useState<VehicleServiceItem[]>([]);
  const [providers, setProviders] = useState<VehicleProviderProfile[]>([]);
  const [myRequests, setMyRequests] = useState<VehicleAssistanceRequest[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<VehicleAssistanceRequest[]>([]);
  const [loadState, setLoadState] = useState<DiscoveryLoadState>('loading');
  const [apiMessage, setApiMessage] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | undefined>();
  const [savedIds, setSavedIds] = useState<string[]>(() => getSavedServiceIds('vehicle'));

  // Modals
  const [selectedItem, setSelectedItem] = useState<(VehicleServiceItem & { distanceKm: number; distanceText: string }) | null>(null);
  const [focusedMapId, setFocusedMapId] = useState<string | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [showRequestsDrawer, setShowRequestsDrawer] = useState(false);
  const [reportTarget, setReportTarget] = useState<VehicleServiceItem | null>(null);
  const [toast, setToast] = useState('');

  // Breakdown form
  const [bdType, setBdType] = useState<BreakdownType>('Flat tyre');
  const [bdVehicle, setBdVehicle] = useState<SupportedVehicleType>('Motorcycle');
  const [bdDesc, setBdDesc] = useState('');
  const [bdSharePhone, setBdSharePhone] = useState(true);
  const [bdPhone, setBdPhone] = useState(user?.phone || '');
  const [bdSubmittingId, setBdSubmittingId] = useState<string | null>(null);

  // Provider registration form
  const [regName, setRegName] = useState('');
  const [regOwner, setRegOwner] = useState(user?.name || '');
  const [regPhone, setRegPhone] = useState(user?.phone || '');
  const [regWhatsapp, setRegWhatsapp] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regLocality, setRegLocality] = useState(localityLabel);
  const [regHours, setRegHours] = useState('');
  const [regCats, setRegCats] = useState<VehicleCategory[]>(['Nearby Mechanics']);
  const [regVehTypes, setRegVehTypes] = useState<SupportedVehicleType[]>(['Motorcycle', 'Scooty']);
  const [regRoadside, setRegRoadside] = useState(false);
  const [regHome, setRegHome] = useState(false);
  const [reg24h, setReg24h] = useState(false);
  const [regSaving, setRegSaving] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Fetch discovered Google Places listings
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
      const res = await fetch(apiUrl(`/api/local-services/vehicle/discover?${qs.toString()}`), {
        signal: AbortSignal.timeout(15000)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.apiAvailable === false) {
        setDiscovered(Array.isArray(data.items) ? data.items : []);
        setApiMessage(data.error || data.syncState?.message || 'Google Places discovery temporarily unavailable.');
        setLoadState('api_unavailable');
        return;
      }
      const items = Array.isArray(data.items) ? data.items : [];
      setDiscovered(items);
      setLastSyncedAt(data.syncState?.lastSyncedAt);
      setLoadState('ready');
    } catch (err: any) {
      setApiMessage(err?.message || 'Unable to reach discovery server.');
      setLoadState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'api_unavailable');
    }
  }, [userLat, userLng]);

  useEffect(() => {
    void fetchDiscovered(false);
  }, [fetchDiscovered]);

  // Real-time Firestore listener: admin-curated vehicleServices
  useEffect(() => {
    const q = query(collection(db, 'vehicleServices'), where('published', '==', true), limit(150));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as VehicleServiceItem[];
        setFirestoreServices(list);
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // Real-time Firestore listener: approved vehicleProviders
  useEffect(() => {
    const q = query(collection(db, 'vehicleProviders'), where('status', '==', 'approved'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as VehicleProviderProfile[];
        setProviders(list);
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // Signed-in user's assistance requests + incoming requests (if registered provider)
  useEffect(() => {
    if (!firebaseUser) {
      setMyRequests([]);
      setIncomingRequests([]);
      return;
    }
    const qMine = query(collection(db, 'vehicleAssistanceRequests'), where('requesterUid', '==', firebaseUser.uid), limit(40));
    const u1 = onSnapshot(
      qMine,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as VehicleAssistanceRequest[];
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setMyRequests(list);
      },
      () => {}
    );
    const qInc = query(collection(db, 'vehicleAssistanceRequests'), where('providerOwnerUid', '==', firebaseUser.uid), limit(40));
    const u2 = onSnapshot(
      qInc,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as VehicleAssistanceRequest[];
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setIncomingRequests(list);
      },
      () => {}
    );
    return () => {
      u1();
      u2();
    };
  }, [firebaseUser]);

  // Convert approved MYJPG providers to unified VehicleServiceItem records
  const providerAsItems: VehicleServiceItem[] = useMemo(
    () =>
      providers.map((p) => ({
        id: `prov_${p.id}`,
        name: p.businessName,
        primaryCategory: p.categories[0] || 'Nearby Mechanics',
        categories: p.categories,
        vehicleTypesSupported: p.vehicleTypesSupported,
        address: p.address,
        locality: p.locality,
        lat: p.lat,
        lng: p.lng,
        phone: p.phone,
        whatsapp: p.whatsapp,
        openingHoursText: p.openingHoursText,
        isOpenNow: p.isAvailableNow,
        is24Hours: p.is24Hours,
        hasHomeService: p.hasHomeService,
        hasRoadsideAssistance: p.hasRoadsideAssistance,
        photoUrl: p.photoUrl,
        isRegisteredProvider: true,
        providerOwnerUid: p.ownerUid,
        verificationStatus: 'owner_verified',
        source: {
          sourceType: 'owner',
          sourceName: 'MYJPG Verified Provider',
          retrievedAt: p.updatedAt || p.createdAt,
          verifiedAt: p.updatedAt,
          sourcePriority: 2
        },
        published: true
      })),
    [providers]
  );

  const mergedItems = useMemo(() => {
    const verified = [...firestoreServices, ...providerAsItems];
    return dedupeByPriority(verified, discovered).map((item) => {
      const distanceKm = calculateDistanceKm(userLat, userLng, item.lat, item.lng);
      return {
        ...item,
        distanceKm,
        distanceText: formatDistanceLabel(distanceKm)
      };
    });
  }, [firestoreServices, providerAsItems, discovered, userLat, userLng]);

  const filteredItems = useMemo(() => {
    const intent = parseVehicleSearchIntent(search);
    return mergedItems
      .filter((item) => {
        if (savedOnly && !savedIds.includes(item.id)) return false;
        if (selectedCategory !== 'All Vehicle Services') {
          if (!item.categories.includes(selectedCategory) && item.primaryCategory !== selectedCategory) return false;
        }
        if (openNowOnly && item.isOpenNow !== true) return false;
        if (verifiedOnly && item.verificationStatus === 'pending_verification') return false;
        if (homeServiceOnly && !item.hasHomeService) return false;
        if (roadsideOnly && !item.hasRoadsideAssistance) return false;
        if (is24hOnly && !item.is24Hours) return false;
        if (selectedVehicleTypes.length > 0) {
          const supported = item.vehicleTypesSupported || [];
          if (!selectedVehicleTypes.some((vt) => supported.includes(vt))) return false;
        }
        if (radius !== 'all') {
          if (item.distanceKm > Number(radius)) return false;
        }
        if (search.trim()) {
          const hay = `${item.name} ${item.primaryCategory} ${item.categories.join(' ')} ${item.address} ${item.locality} ${(item.servicesOffered || []).join(' ')} ${(item.vehicleTypesSupported || []).join(' ')}`.toLowerCase();
          const catMatch = intent.categoryHint && (item.categories.includes(intent.categoryHint) || item.primaryCategory === intent.categoryHint);
          const termMatch = intent.terms.every((t) => hay.includes(t));
          if (!catMatch && !termMatch) return false;
          if (intent.openNowHint && item.isOpenNow === false) return false;
          if (intent.roadsideHint && !item.hasRoadsideAssistance && !item.categories.includes('Towing Services') && !item.categories.includes('Roadside Assistance')) return false;
        }
        return true;
      })
      .sort((a, b) => (nearestFirst ? a.distanceKm - b.distanceKm : (b.rating || 0) - (a.rating || 0)));
  }, [
    mergedItems,
    savedOnly,
    savedIds,
    selectedCategory,
    openNowOnly,
    verifiedOnly,
    homeServiceOnly,
    roadsideOnly,
    is24hOnly,
    selectedVehicleTypes,
    radius,
    search,
    nearestFirst
  ]);

  const mapMarkers: LocalServiceMapMarker[] = useMemo(
    () =>
      filteredItems.map((it) => ({
        id: it.id,
        title: it.name,
        subtitle: it.primaryCategory,
        address: it.address,
        lat: it.lat,
        lng: it.lng,
        colorHex: markerColorForVehicle(it.primaryCategory),
        phone: it.phone,
        distanceText: it.distanceText,
        badgeText: it.isRegisteredProvider ? 'MYJPG Provider' : it.isOpenNow ? 'Open Now' : undefined,
        placeId: it.placeId,
        payload: it
      })),
    [filteredItems]
  );

  // Matching providers for breakdown assistance
  const breakdownMatches = useMemo(() => {
    const needTow = bdType === 'Towing required';
    const needTyre = bdType === 'Flat tyre';
    const needBattery = bdType === 'Battery problem';
    const needFuel = bdType === 'Fuel assistance';
    return mergedItems
      .filter((it) => {
        if (needTow) return it.categories.includes('Towing Services') || it.categories.includes('Roadside Assistance');
        if (needTyre) return it.categories.includes('Tyre & Puncture Shops') || it.hasRoadsideAssistance || it.categories.includes('Nearby Mechanics');
        if (needBattery) return it.categories.includes('Battery Shops') || it.hasRoadsideAssistance || it.categories.includes('Nearby Mechanics');
        if (needFuel) return it.categories.includes('Petrol Pumps') || it.categories.includes('Roadside Assistance');
        return it.hasRoadsideAssistance || it.categories.includes('Nearby Mechanics') || it.categories.includes('Garages') || it.categories.includes('Motorcycle Repair') || it.categories.includes('Car Repair');
      })
      .sort((a, b) => (b.isRegisteredProvider ? 1 : 0) - (a.isRegisteredProvider ? 1 : 0) || a.distanceKm - b.distanceKm)
      .slice(0, 12);
  }, [mergedItems, bdType]);

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      setSavedServiceIds('vehicle', next);
      showToast(prev.includes(id) ? 'Removed from saved' : 'Saved vehicle service');
      return next;
    });
  };

  const handleGetDirections = (item: VehicleServiceItem & { distanceText?: string }) => {
    navigate(
      'maps-explorer',
      buildLocalServiceDirectionsPayload({
        id: item.id,
        name: item.name,
        vertical: 'vehicle',
        categoryLabel: item.primaryCategory,
        address: item.address,
        lat: item.lat,
        lng: item.lng,
        placeId: item.placeId,
        phone: item.phone,
        distanceText: item.distanceText
      })
    );
  };

  const handleShare = async (item: VehicleServiceItem) => {
    const text = `${item.name} (${item.primaryCategory}) — ${item.address}${item.phone ? ` | Phone: ${item.phone}` : ''}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.name, text });
      } else {
        await navigator.clipboard.writeText(text);
        showToast('Details copied to clipboard');
      }
    } catch {}
  };

  const handleSendAssistanceRequest = async (providerItem: VehicleServiceItem) => {
    if (!firebaseUser) {
      showToast('Please sign in to send a breakdown request.');
      navigate('auth');
      return;
    }
    if (isSandbox) {
      showToast('Developer Test Mode blocks live provider requests.');
      return;
    }
    setBdSubmittingId(providerItem.id);
    try {
      const id = `va_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const payload: VehicleAssistanceRequest = {
        id,
        requesterUid: firebaseUser.uid,
        requesterName: user?.name || firebaseUser.displayName || 'Citizen',
        requesterPhone: bdSharePhone ? bdPhone.trim() : '',
        sharePhoneConsent: bdSharePhone,
        providerId: providerItem.id,
        providerOwnerUid: providerItem.providerOwnerUid || '',
        providerName: providerItem.name,
        breakdownType: bdType,
        vehicleType: bdVehicle,
        description: bdDesc.trim().slice(0, 400),
        lat: userLat,
        lng: userLng,
        locality: localityLabel,
        status: 'Pending',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(doc(collection(db, 'vehicleAssistanceRequests'), id), payload);
      if (providerItem.providerOwnerUid) {
        const token = await firebaseUser.getIdToken();
        void fetch(apiUrl('/api/local-services/notify'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            recipientUid: providerItem.providerOwnerUid,
            sourceCollection: 'vehicleAssistanceRequests',
            sourceId: id,
            eventId: `va_new_${id}`,
            type: 'VEHICLE_ASSISTANCE_NEW',
            category: 'vehicle',
            title: `New breakdown request: ${bdType}`,
            message: `${payload.requesterName} requested ${bdVehicle} assistance near ${localityLabel}.`,
            actionType: 'vehicle-services'
          })
        });
      }
      showToast('Request sent! Awaiting provider acceptance.');
      setShowBreakdown(false);
      setShowRequestsDrawer(true);
    } catch (err: any) {
      showToast(err?.message || 'Could not send request.');
    } finally {
      setBdSubmittingId(null);
    }
  };

  const handleRespondAssistance = async (reqId: string, status: 'Accepted' | 'Rejected' | 'Completed' | 'Cancelled') => {
    if (!firebaseUser) return;
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(apiUrl(`/api/local-services/vehicle/assistance/${reqId}/respond`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Update failed.');
        return;
      }
      showToast(`Request marked ${status}`);
    } catch {
      showToast('Network error updating request.');
    }
  };

  const handleRegisterProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('auth');
      return;
    }
    if (isSandbox) {
      showToast('Developer Test Mode blocks live provider registration.');
      return;
    }
    if (!regName.trim() || !regPhone.trim() || !regAddress.trim()) {
      showToast('Please fill business name, phone, and address.');
      return;
    }
    setRegSaving(true);
    try {
      const id = `vp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const profile: VehicleProviderProfile = {
        id,
        ownerUid: firebaseUser.uid,
        businessName: regName.trim(),
        ownerName: regOwner.trim() || user?.name || 'Owner',
        phone: regPhone.trim(),
        whatsapp: regWhatsapp.trim(),
        categories: regCats.length ? regCats : ['Nearby Mechanics'],
        vehicleTypesSupported: regVehTypes.length ? regVehTypes : ['Motorcycle'],
        address: regAddress.trim(),
        locality: regLocality.trim() || localityLabel,
        lat: userLat,
        lng: userLng,
        openingHoursText: regHours.trim(),
        hasRoadsideAssistance: regRoadside,
        hasHomeService: regHome,
        is24Hours: reg24h,
        isAvailableNow: true,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(doc(collection(db, 'vehicleProviders'), id), profile);
      showToast('Registration submitted for admin verification.');
      setShowRegister(false);
      setRegName('');
      setRegAddress('');
    } catch (err: any) {
      showToast(err?.message || 'Registration failed.');
    } finally {
      setRegSaving(false);
    }
  };

  const toggleMyProviderAvailability = async (prov: VehicleProviderProfile) => {
    try {
      await updateDoc(doc(db, 'vehicleProviders', prov.id), {
        isAvailableNow: !prov.isAvailableNow,
        updatedAt: new Date().toISOString()
      });
      showToast(!prov.isAvailableNow ? 'Marked available now' : 'Marked unavailable');
    } catch {
      showToast('Could not update availability');
    }
  };

  const myProviders = useMemo(
    () => (firebaseUser ? providers.filter((p) => p.ownerUid === firebaseUser.uid) : []),
    [providers, firebaseUser]
  );

  const activeFilterCount =
    (openNowOnly ? 1 : 0) +
    (verifiedOnly ? 1 : 0) +
    (homeServiceOnly ? 1 : 0) +
    (roadsideOnly ? 1 : 0) +
    (is24hOnly ? 1 : 0) +
    (savedOnly ? 1 : 0) +
    selectedVehicleTypes.length +
    (radius !== 'all' ? 1 : 0);

  const effectiveEmptyState: DiscoveryLoadState =
    locationStatus === 'denied' && filteredItems.length === 0
      ? 'permission_denied'
      : loadState === 'loading' && mergedItems.length === 0
      ? 'loading'
      : loadState === 'offline' && mergedItems.length === 0
      ? 'offline'
      : loadState === 'api_unavailable' && mergedItems.length === 0
      ? 'api_unavailable'
      : 'empty';

  return (
    <div className="min-h-full w-full bg-gradient-to-b from-sky-50 via-[#F4FAFF] to-white dark:from-[#061126] dark:via-[#081631] dark:to-[#040B1A] pb-32 transition-colors">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#08152E]/90 backdrop-blur-md border-b border-sky-200/70 dark:border-sky-900/60">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={goBack}
                className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-[#102344] border border-sky-200/80 dark:border-sky-800/60 flex items-center justify-center text-sky-800 dark:text-sky-100 active:scale-95 transition-all cursor-pointer shrink-0"
                aria-label="Go back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                  Vehicle &amp; Auto Care
                </h1>
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{localityLabel}, Jalpaiguri</span>
                  {lastSyncedAt && <span className="opacity-70">• Updated {formatTimeAgo(lastSyncedAt)}</span>}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowRequestsDrawer(true)}
                className="px-2.5 py-2 rounded-xl bg-sky-50 dark:bg-[#102344] border border-sky-200/80 dark:border-sky-800/60 text-[11px] font-extrabold text-sky-800 dark:text-sky-100 cursor-pointer relative"
              >
                Requests
                {myRequests.length + incomingRequests.length > 0 && (
                  <span className="ml-1 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[9px] font-black">
                    {myRequests.length + incomingRequests.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowRegister(true)}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-[11px] font-black shadow-sm cursor-pointer active:scale-95 transition-all"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Register Shop</span>
                <span className="sm:hidden">Add</span>
              </button>
            </div>
          </div>

          {/* Search + Filter + List/Map toggle */}
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 rounded-2xl bg-sky-50/80 dark:bg-[#0F2140] border border-sky-200 dark:border-sky-800/60 px-3 py-2.5 focus-within:ring-2 focus-within:ring-sky-500">
              <Search className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search mechanics, garages, puncture shops..."
                className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-300/60 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSearch('');
                  }}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`h-10 px-3 rounded-2xl border flex items-center gap-1.5 text-xs font-extrabold cursor-pointer shrink-0 transition-all ${
                showFilters || activeFilterCount > 0
                  ? 'bg-sky-600 border-sky-600 text-white'
                  : 'bg-white dark:bg-[#0F2140] border-sky-200 dark:border-sky-800/60 text-sky-800 dark:text-sky-100'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {activeFilterCount > 0 && <span>{activeFilterCount}</span>}
            </button>
          </div>

          {/* Horizontal Category Scroller (All 20 Vehicle Categories) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {VEHICLE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-[11.5px] font-extrabold transition-all cursor-pointer border ${
                    active
                      ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white border-transparent shadow-sm'
                      : 'bg-white dark:bg-[#0F2140] text-slate-700 dark:text-sky-100 border-sky-200/80 dark:border-sky-800/50 hover:border-sky-400'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 space-y-4">
        {/* Prominent Breakdown Assistance Card */}
        <section className="rounded-3xl bg-gradient-to-r from-sky-600 via-cyan-600 to-blue-700 p-4 sm:p-5 text-white shadow-lg shadow-sky-900/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase tracking-wider">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Vehicle Breakdown Assistance</span>
            </div>
            <h2 className="text-base sm:text-lg font-black leading-snug">
              Stuck with a flat tyre, dead battery, or towing need?
            </h2>
            <p className="text-[11.5px] font-medium text-sky-50/90">
              Find nearby Jalpaiguri mechanics, call directly, or send a live request to registered MYJPG providers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBreakdown(true)}
            className="shrink-0 px-4 py-2.5 rounded-2xl bg-white text-sky-800 text-xs font-black shadow-md hover:bg-sky-50 active:scale-95 transition-all cursor-pointer"
          >
            Get Breakdown Help
          </button>
        </section>

        {/* Provider Quick Availability Bar (if user owns approved shop) */}
        {myProviders.length > 0 && (
          <div className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-3 flex flex-wrap items-center justify-between gap-2">
            {myProviders.map((prov) => (
              <div key={prov.id} className="flex items-center justify-between gap-3 w-full">
                <div>
                  <p className="text-xs font-black text-slate-900 dark:text-white">{prov.businessName}</p>
                  <p className="text-[10.5px] font-semibold text-sky-700 dark:text-sky-300">
                    Your Registered Provider • {prov.isAvailableNow ? 'Available Now' : 'Currently Unavailable'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleMyProviderAvailability(prov)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer ${
                    prov.isAvailableNow
                      ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {prov.isAvailableNow ? 'Set Unavailable' : 'Set Available'}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Expandable Filter Panel */}
        {showFilters && (
          <section className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">Filters</h3>
              <button
                type="button"
                onClick={() => {
                  setOpenNowOnly(false);
                  setVerifiedOnly(false);
                  setHomeServiceOnly(false);
                  setRoadsideOnly(false);
                  setIs24hOnly(false);
                  setSavedOnly(false);
                  setSelectedVehicleTypes([]);
                  setRadius('all');
                }}
                className="text-[11px] font-extrabold text-sky-600 dark:text-sky-300 cursor-pointer"
              >
                Reset All
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Open Now', active: openNowOnly, toggle: () => setOpenNowOnly((v) => !v) },
                { label: 'Verified Businesses', active: verifiedOnly, toggle: () => setVerifiedOnly((v) => !v) },
                { label: 'Nearest First', active: nearestFirst, toggle: () => setNearestFirst((v) => !v) },
                { label: 'Home Service', active: homeServiceOnly, toggle: () => setHomeServiceOnly((v) => !v) },
                { label: 'Roadside Assistance', active: roadsideOnly, toggle: () => setRoadsideOnly((v) => !v) },
                { label: '24-Hour Service', active: is24hOnly, toggle: () => setIs24hOnly((v) => !v) },
                { label: 'Saved Only', active: savedOnly, toggle: () => setSavedOnly((v) => !v) }
              ].map((f) => (
                <button
                  key={f.label}
                  type="button"
                  onClick={f.toggle}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${
                    f.active
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-sky-50 dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800/60'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-600 dark:text-sky-200/80">Vehicle Type</p>
              <div className="flex flex-wrap gap-1.5">
                {VEHICLE_TYPES.map((vt) => {
                  const active = selectedVehicleTypes.includes(vt);
                  return (
                    <button
                      key={vt}
                      type="button"
                      onClick={() =>
                        setSelectedVehicleTypes((prev) =>
                          prev.includes(vt) ? prev.filter((x) => x !== vt) : [...prev, vt]
                        )
                      }
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                        active
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-white dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800/60'
                      }`}
                    >
                      {vt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-600 dark:text-sky-200/80">Distance Radius</p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: '1' as RadiusOpt, label: 'Within 1 km' },
                  { id: '3' as RadiusOpt, label: 'Within 3 km' },
                  { id: '5' as RadiusOpt, label: 'Within 5 km' },
                  { id: 'all' as RadiusOpt, label: 'Anywhere in Jalpaiguri' }
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRadius(r.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                      radius === r.id
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800/60'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Toolbar: Result count + separate List View / Map View buttons */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-slate-700 dark:text-sky-200">
            {filteredItems.length} {filteredItems.length === 1 ? 'service' : 'services'} in{' '}
            <span className="text-sky-700 dark:text-sky-300">{selectedCategory}</span>
          </p>

          <div className="inline-flex items-center gap-1 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer transition-all ${
                viewMode === 'list' ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white' : 'text-slate-600 dark:text-sky-200'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer transition-all ${
                viewMode === 'map' ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white' : 'text-slate-600 dark:text-sky-200'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Map View</span>
            </button>
          </div>
        </div>

        {/* Non-blocking API notice if external discovery degraded */}
        {loadState === 'api_unavailable' && mergedItems.length > 0 && (
          <div className="rounded-2xl bg-sky-100/80 dark:bg-sky-950/50 border border-sky-300 dark:border-sky-800 px-3.5 py-2 text-[11px] font-semibold text-sky-900 dark:text-sky-200 flex items-center justify-between gap-2">
            <span>External search temporarily unavailable ({apiMessage}). Showing verified MYJPG records.</span>
            <button type="button" onClick={() => fetchDiscovered(true)} className="font-black underline cursor-pointer shrink-0">
              Retry
            </button>
          </div>
        )}

        {/* Main Content */}
        {viewMode === 'map' ? (
          <LocalServiceMapPanel
            markers={mapMarkers}
            legend={VEHICLE_LEGEND}
            userLat={userLat}
            userLng={userLng}
            isDarkMode={isDarkMode}
            focusedId={focusedMapId}
            onSelectDetail={(m) => setSelectedItem(m.payload)}
            onGetDirections={(m) => handleGetDirections(m.payload)}
            onCall={(phone) => openResidentContact(`tel:${phone}`)}
          />
        ) : filteredItems.length === 0 ? (
          <ServiceStateView
            state={effectiveEmptyState}
            description={loadState === 'api_unavailable' ? apiMessage : undefined}
            onRetry={() => fetchDiscovered(true)}
            primaryActionLabel="Register Your Shop"
            onPrimaryAction={() => setShowRegister(true)}
            suggestions={['All Vehicle Services', 'Nearby Mechanics', 'Tyre & Puncture Shops', 'Petrol Pumps', 'EV Charging Stations']}
            onSelectSuggestion={(s) => {
              setSelectedCategory(s as VehicleCategory);
              setSearchInput('');
              setSearch('');
              setRadius('all');
            }}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {filteredItems.map((item) => {
              const saved = savedIds.includes(item.id);
              const wa = buildWhatsappUrl(item.whatsapp || item.phone, `Hello ${item.name}, I found you on MYJPG Vehicle Services.`);
              return (
                <article
                  key={item.id}
                  className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/55 shadow-sm hover:shadow-md transition-all p-3.5 flex flex-col gap-3"
                >
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="w-24 h-24 rounded-2xl overflow-hidden shrink-0 border border-sky-100 dark:border-sky-800/60 cursor-pointer"
                    >
                      <LocalServicePhoto
                        src={item.photoUrl}
                        placeId={item.placeId}
                        photoRef={item.photoRef}
                        vertical="vehicle"
                        category={item.primaryCategory}
                        alt={item.name}
                      />
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 text-[10px] font-extrabold">
                          {item.primaryCategory}
                        </span>
                        {item.verificationStatus === 'admin_verified' || item.verificationStatus === 'owner_verified' ? (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 text-[10px] font-extrabold">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            {item.isRegisteredProvider ? 'MYJPG Provider' : 'Verified'}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9.5px] font-bold">
                            {item.source?.sourceName || 'External'}
                          </span>
                        )}
                      </div>

                      <h3
                        onClick={() => setSelectedItem(item)}
                        className="text-[15px] font-black text-slate-900 dark:text-white leading-snug cursor-pointer hover:text-sky-700 dark:hover:text-sky-300"
                      >
                        {item.name}
                      </h3>

                      <p className="text-[11px] font-medium text-slate-600 dark:text-sky-200/80 flex items-start gap-1">
                        <MapPin className="w-3 h-3 text-sky-500 shrink-0 mt-0.5" />
                        <span>
                          {item.locality}
                          {item.distanceText ? ` • ${item.distanceText}` : ''}
                        </span>
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
                        {typeof item.rating === 'number' && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-300">
                            <Star className="w-3 h-3 fill-current" />
                            {item.rating.toFixed(1)}
                            {item.reviewCount ? ` (${item.reviewCount})` : ''}
                          </span>
                        )}
                        {item.is24Hours ? (
                          <span className="text-sky-700 dark:text-sky-300">24 Hours</span>
                        ) : item.isOpenNow === true ? (
                          <span className="text-cyan-700 dark:text-cyan-300">Open Now</span>
                        ) : item.openingHoursText ? (
                          <span className="text-slate-500 dark:text-sky-300/75 inline-flex items-center gap-0.5">
                            <Clock className="w-3 h-3" />
                            {item.openingHoursText}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleSave(item.id)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer border ${
                        saved
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-sky-50 dark:bg-[#132544] border-sky-200 dark:border-sky-800/60 text-sky-700 dark:text-sky-200'
                      }`}
                      aria-label="Save service"
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {/* Quick Actions */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {item.phone ? (
                      <button
                        type="button"
                        onClick={() => openResidentContact(`tel:${item.phone}`)}
                        className="py-2 rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800/50 text-sky-800 dark:text-sky-100 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="py-2 rounded-xl bg-slate-50 dark:bg-[#11203B] text-slate-400 text-[11px] font-bold flex items-center justify-center cursor-pointer"
                      >
                        No Phone
                      </button>
                    )}

                    {wa ? (
                      <button
                        type="button"
                        onClick={() => openResidentContact(wa)}
                        className="py-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/50 text-cyan-800 dark:text-cyan-200 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WA</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setFocusedMapId(item.id);
                          setViewMode('map');
                        }}
                        className="py-2 rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800/50 text-sky-700 dark:text-sky-200 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <MapIcon className="w-3.5 h-3.5" />
                        <span>Pin</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleGetDirections(item)}
                      className="py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Route</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="py-2 rounded-xl bg-sky-100/70 dark:bg-[#142849] text-sky-800 dark:text-sky-100 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Detail Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 shadow-2xl">
            <div className="relative h-52 w-full">
              <LocalServicePhoto
                src={selectedItem.photoUrl}
                placeId={selectedItem.placeId}
                photoRef={selectedItem.photoRef}
                vertical="vehicle"
                category={selectedItem.primaryCategory}
                alt={selectedItem.name}
                width={900}
                height={520}
              />
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-950/55 text-white flex items-center justify-center cursor-pointer backdrop-blur-sm"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {selectedItem.categories.map((c) => (
                    <span key={c} className="px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 text-[10.5px] font-extrabold">
                      {c}
                    </span>
                  ))}
                </div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white leading-tight">{selectedItem.name}</h2>
                <p className="text-xs font-medium text-slate-600 dark:text-sky-200/85 flex items-start gap-1.5">
                  <MapPin className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                  <span>
                    {selectedItem.address}
                    {selectedItem.distanceText ? ` (${selectedItem.distanceText} away)` : ''}
                  </span>
                </p>
              </div>

              {selectedItem.gallery && selectedItem.gallery.length > 0 && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar">
                  {selectedItem.gallery.map((g, i) => (
                    <img key={i} src={g} alt={`${selectedItem.name} ${i + 1}`} className="w-28 h-20 rounded-xl object-cover shrink-0 border border-sky-200 dark:border-sky-800" loading="lazy" />
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {selectedItem.openingHoursText && (
                  <div className="rounded-2xl bg-sky-50 dark:bg-[#132544] p-3">
                    <p className="text-[10px] font-extrabold text-sky-700 dark:text-sky-300 uppercase">Opening Hours</p>
                    <p className="font-bold text-slate-800 dark:text-white mt-0.5">{selectedItem.openingHoursText}</p>
                  </div>
                )}
                {selectedItem.workingDays && (
                  <div className="rounded-2xl bg-sky-50 dark:bg-[#132544] p-3">
                    <p className="text-[10px] font-extrabold text-sky-700 dark:text-sky-300 uppercase">Working Days</p>
                    <p className="font-bold text-slate-800 dark:text-white mt-0.5">{selectedItem.workingDays}</p>
                  </div>
                )}
                {selectedItem.publishedCharges && (
                  <div className="rounded-2xl bg-sky-50 dark:bg-[#132544] p-3 col-span-2">
                    <p className="text-[10px] font-extrabold text-sky-700 dark:text-sky-300 uppercase">Published Charges</p>
                    <p className="font-bold text-slate-800 dark:text-white mt-0.5">{selectedItem.publishedCharges}</p>
                  </div>
                )}
              </div>

              {selectedItem.vehicleTypesSupported && selectedItem.vehicleTypesSupported.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-extrabold text-slate-700 dark:text-sky-200">Supported Vehicles</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedItem.vehicleTypesSupported.map((vt) => (
                      <span key={vt} className="px-2.5 py-1 rounded-full bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/60 text-[11px] font-bold text-cyan-800 dark:text-cyan-200">
                        {vt}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedItem.servicesOffered && selectedItem.servicesOffered.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-extrabold text-slate-700 dark:text-sky-200">Services Offered</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedItem.servicesOffered.map((s) => (
                      <span key={s} className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-[#132544] text-[11px] font-semibold text-slate-700 dark:text-sky-100">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-sky-50/70 dark:bg-[#11223E] p-3 text-[11px] text-slate-600 dark:text-sky-200/80 space-y-0.5">
                <p>
                  <strong className="text-slate-800 dark:text-white">Source:</strong> {selectedItem.source?.sourceName || 'Public Directory'}
                  {selectedItem.rating ? ` • Rated ${selectedItem.rating.toFixed(1)} (${selectedItem.reviewCount || 0} reviews)` : ''}
                </p>
                <p>
                  <strong className="text-slate-800 dark:text-white">Status:</strong>{' '}
                  {selectedItem.verificationStatus.replace(/_/g, ' ')} • Retrieved {formatTimeAgo(selectedItem.source?.retrievedAt)}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {selectedItem.phone && (
                  <button
                    type="button"
                    onClick={() => openResidentContact(`tel:${selectedItem.phone}`)}
                    className="py-2.5 rounded-xl bg-sky-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Phone className="w-4 h-4" /> Call
                  </button>
                )}
                {buildWhatsappUrl(selectedItem.whatsapp || selectedItem.phone) && (
                  <button
                    type="button"
                    onClick={() => openResidentContact(buildWhatsappUrl(selectedItem.whatsapp || selectedItem.phone)!)}
                    className="py-2.5 rounded-xl bg-cyan-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" /> WhatsApp
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleGetDirections(selectedItem)}
                  className="py-2.5 rounded-xl bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-4 h-4" /> Directions
                </button>
                <button
                  type="button"
                  onClick={() => toggleSave(selectedItem.id)}
                  className="py-2.5 rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800/60 text-sky-800 dark:text-sky-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Bookmark className="w-4 h-4" /> {savedIds.includes(selectedItem.id) ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => handleShare(selectedItem)}
                  className="py-2.5 rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800/60 text-sky-800 dark:text-sky-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" /> Share
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReportTarget(selectedItem);
                    setSelectedItem(null);
                  }}
                  className="py-2.5 rounded-xl bg-slate-100 dark:bg-[#132544] text-slate-700 dark:text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-4 h-4" /> Report
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Breakdown Assistance Modal */}
      {showBreakdown && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-sky-600" />
                  Vehicle Breakdown Assistance
                </h2>
                <p className="text-[11px] font-medium text-slate-600 dark:text-sky-200/80">
                  Using your location: {localityLabel}, Jalpaiguri
                </p>
              </div>
              <button type="button" onClick={() => setShowBreakdown(false)} className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#132544] flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4 text-slate-600 dark:text-sky-200" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-extrabold text-slate-700 dark:text-sky-200">Select Issue</p>
              <div className="flex flex-wrap gap-1.5">
                {BREAKDOWN_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBdType(t)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                      bdType === t ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-sky-200">Vehicle Type</label>
                <select
                  value={bdVehicle}
                  onChange={(e) => setBdVehicle(e.target.value as SupportedVehicleType)}
                  className="mt-1 w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                >
                  {VEHICLE_TYPES.map((vt) => (
                    <option key={vt} value={vt}>{vt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-sky-200">Your Phone (optional)</label>
                <input
                  value={bdPhone}
                  onChange={(e) => setBdPhone(e.target.value)}
                  placeholder="For callback"
                  className="mt-1 w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={bdDesc}
              onChange={(e) => setBdDesc(e.target.value)}
              placeholder="Brief landmark or issue note (e.g., near Kadamtala more)"
              className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white"
            />
            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-sky-200">
              <input type="checkbox" checked={bdSharePhone} onChange={(e) => setBdSharePhone(e.target.checked)} />
              Share my phone number with the provider I request
            </label>

            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-extrabold text-sky-700 dark:text-sky-300">
                Matching Nearby Providers ({breakdownMatches.length})
              </p>
              {breakdownMatches.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-sky-200/70">No matching providers loaded yet. Try refreshing the directory.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {breakdownMatches.map((m) => (
                    <div key={m.id} className="rounded-2xl bg-sky-50/80 dark:bg-[#132544] border border-sky-200/70 dark:border-sky-800/60 p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 dark:text-white leading-snug">{m.name}</p>
                        <p className="text-[10.5px] font-semibold text-slate-600 dark:text-sky-200/80">
                          {m.primaryCategory} {m.distanceText ? `• ${m.distanceText}` : ''}
                          {m.isRegisteredProvider ? ' • Accepts Live Requests' : ' • Direct Call'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {m.phone && (
                          <button
                            type="button"
                            onClick={() => openResidentContact(`tel:${m.phone}`)}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-700 text-sky-800 dark:text-sky-200 text-[10.5px] font-extrabold cursor-pointer"
                          >
                            Call
                          </button>
                        )}
                        {m.isRegisteredProvider && (
                          <button
                            type="button"
                            disabled={bdSubmittingId === m.id}
                            onClick={() => handleSendAssistanceRequest(m)}
                            className="px-2.5 py-1.5 rounded-xl bg-sky-600 text-white text-[10.5px] font-black cursor-pointer disabled:opacity-60"
                          >
                            {bdSubmittingId === m.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Request'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <p className="text-[10.5px] text-slate-500 dark:text-sky-300/75">
              Note: Sending a request submits it as Pending. A mechanic is only dispatched once they explicitly accept your request.
            </p>
          </div>
        </div>
      )}

      {/* Assistance Requests Drawer */}
      {showRequestsDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 dark:text-white">Breakdown Requests</h2>
              <button type="button" onClick={() => setShowRequestsDrawer(false)} className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#132544] flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {incomingRequests.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-black text-sky-700 dark:text-sky-300 uppercase">Incoming (Your Shop)</h3>
                {incomingRequests.map((r) => (
                  <div key={r.id} className="rounded-2xl bg-sky-50 dark:bg-[#132544] p-3 space-y-2 border border-sky-200 dark:border-sky-800">
                    <div className="flex justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-slate-900 dark:text-white">{r.breakdownType} • {r.vehicleType}</p>
                        <p className="text-[11px] text-slate-600 dark:text-sky-200">{r.requesterName} • {r.locality}</p>
                        {r.sharePhoneConsent && r.requesterPhone && (
                          <p className="text-[11px] font-bold text-sky-700 dark:text-sky-300">Phone: {r.requesterPhone}</p>
                        )}
                      </div>
                      <span className="h-fit px-2 py-0.5 rounded-full bg-white dark:bg-[#0D1B36] text-[10px] font-black text-sky-700 dark:text-sky-200">
                        {r.status}
                      </span>
                    </div>
                    {r.status === 'Pending' && (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => handleRespondAssistance(r.id, 'Accepted')} className="flex-1 py-1.5 rounded-xl bg-sky-600 text-white text-[11px] font-black cursor-pointer">
                          Accept
                        </button>
                        <button type="button" onClick={() => handleRespondAssistance(r.id, 'Rejected')} className="flex-1 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer">
                          Reject
                        </button>
                      </div>
                    )}
                    {r.status === 'Accepted' && (
                      <button type="button" onClick={() => handleRespondAssistance(r.id, 'Completed')} className="w-full py-1.5 rounded-xl bg-cyan-600 text-white text-[11px] font-black cursor-pointer">
                        Mark Completed
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-black text-slate-700 dark:text-sky-200 uppercase">My Requests</h3>
              {myRequests.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-sky-200/70">No breakdown requests submitted yet.</p>
              ) : (
                myRequests.map((r) => (
                  <div key={r.id} className="rounded-2xl bg-sky-50/70 dark:bg-[#11223E] p-3 border border-sky-200/70 dark:border-sky-800/60 flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-slate-900 dark:text-white">{r.providerName}</p>
                      <p className="text-[11px] text-slate-600 dark:text-sky-200">{r.breakdownType} ({r.vehicleType}) • {formatTimeAgo(r.createdAt)}</p>
                      <p className="text-[10.5px] font-bold text-sky-700 dark:text-sky-300 mt-0.5">Status: {r.status}</p>
                    </div>
                    {r.status === 'Pending' && (
                      <button type="button" onClick={() => handleRespondAssistance(r.id, 'Cancelled')} className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[10.5px] font-bold cursor-pointer">
                        Cancel
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Register Mechanic / Provider Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleRegisterProvider}
            className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 dark:text-white">Register Vehicle Service Business</h2>
              <button type="button" onClick={() => setShowRegister(false)} className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#132544] flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <input required value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="Business / Garage Name *" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
            <div className="grid grid-cols-2 gap-2">
              <input value={regOwner} onChange={(e) => setRegOwner(e.target.value)} placeholder="Owner Name" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
              <input required value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="Phone Number *" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={regWhatsapp} onChange={(e) => setRegWhatsapp(e.target.value)} placeholder="WhatsApp (optional)" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
              <input value={regLocality} onChange={(e) => setRegLocality(e.target.value)} placeholder="Locality" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
            </div>
            <input required value={regAddress} onChange={(e) => setRegAddress(e.target.value)} placeholder="Full Address *" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />
            <input value={regHours} onChange={(e) => setRegHours(e.target.value)} placeholder="Opening Hours (e.g., 8 AM – 9 PM)" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white" />

            <div className="space-y-1">
              <p className="text-[11px] font-bold text-slate-700 dark:text-sky-200">Categories</p>
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                {VEHICLE_CATEGORIES.filter((c) => c !== 'All Vehicle Services').map((c) => {
                  const active = regCats.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setRegCats((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${
                        active ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-700 dark:text-sky-200">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={regRoadside} onChange={(e) => setRegRoadside(e.target.checked)} /> Roadside Assistance</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={regHome} onChange={(e) => setRegHome(e.target.checked)} /> Home Service</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={reg24h} onChange={(e) => setReg24h(e.target.checked)} /> 24-Hour</label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {VEHICLE_TYPES.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => setRegVehTypes((prev) => (prev.includes(vt) ? prev.filter((x) => x !== vt) : [...prev, vt]))}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${
                    regVehTypes.includes(vt) ? 'bg-cyan-600 text-white border-cyan-600' : 'bg-white dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  {vt}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={regSaving}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {regSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Submit for Admin Verification</span>
            </button>
          </form>
        </div>
      )}

      {reportTarget && (
        <ServiceReportModal
          vertical="vehicle"
          targetCollection={reportTarget.isRegisteredProvider ? 'vehicleProviders' : 'vehicleServices'}
          targetId={reportTarget.id}
          targetName={reportTarget.name}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => showToast('Moderation report submitted')}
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
