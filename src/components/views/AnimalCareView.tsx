import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  HeartHandshake,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Navigation,
  PawPrint,
  Phone,
  PlusCircle,
  Search,
  Share2,
  SlidersHorizontal,
  Star,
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
  ANIMAL_CATEGORIES,
  ANIMAL_SPECIES,
  AnimalCategory,
  AnimalReport,
  AnimalServiceItem,
  AnimalSpecies,
  DiscoveryLoadState,
  LostFoundPetListing,
  PetAdoptionListing,
  StrayReportType
} from '../../types/localServices';
import {
  JALPAIGURI_SERVICE_LOCALITIES,
  approximateCoordinates,
  buildLocalServiceDirectionsPayload,
  calculateDistanceKm,
  dedupeByPriority,
  formatDistanceLabel,
  getSavedServiceIds,
  parseAnimalSearchIntent,
  setSavedServiceIds
} from '../../utils/localServicesShared';
import { buildWhatsappUrl, formatTimeAgo, isReportStale, uploadLocalServiceMedia } from '../../utils/localServicesClient';
import { LocalServicePhoto } from '../local-services/LocalServicePhoto';
import { LocalServiceMapMarker, LocalServiceMapPanel, MapLegendEntry } from '../local-services/LocalServiceMapPanel';
import { ServiceStateView } from '../local-services/ServiceStateView';
import { ServiceReportModal } from '../local-services/ServiceReportModal';

type SectionTab = 'services' | 'adoption' | 'lost-found' | 'reports';
type RadiusOpt = '1' | '3' | '5' | 'all';

const STRAY_REPORT_TYPES: StrayReportType[] = [
  'Injured animal',
  'Sick stray animal',
  'Abandoned animal',
  'Animal trapped or in distress',
  'Animal requiring rescue',
  'Animal requiring food or water',
  'Lost pet sighting'
];

const ANIMAL_LEGEND: MapLegendEntry[] = [
  { label: 'Vet / Clinic', colorClass: 'bg-blue-700' },
  { label: 'Pet Shop', colorClass: 'bg-sky-500' },
  { label: 'Aquarium', colorClass: 'bg-cyan-600' },
  { label: 'Rescue / Shelter', colorClass: 'bg-indigo-600' },
  { label: 'Community Reports (Approx.)', colorClass: 'bg-amber-500' }
];

function markerColorForAnimal(cat: AnimalCategory): string {
  if (/Veterinary|Pet Clinic|Vaccination/.test(cat)) return '#1D4ED8';
  if (/Aquarium|Fish/.test(cat)) return '#0891B2';
  if (/Rescue|Shelter/.test(cat)) return '#4F46E5';
  return '#0EA5E9';
}

export const AnimalCareView: React.FC = () => {
  const { goBack, navigate, params } = useNav();
  const { firebaseUser, user } = useAuth();
  const { location, status: locationStatus } = useLocation();
  const { isDarkMode } = useTheme();
  const isSandbox = isDeveloperTestMode() || isActiveDeveloperTestSession();

  const userLat = location?.lat ?? JALPAIGURI_CORE_CENTER.lat;
  const userLng = location?.lng ?? JALPAIGURI_CORE_CENTER.lng;
  const localityLabel = location?.locality || 'Jalpaiguri';

  const initialTab: SectionTab =
    params?.tab === 'adoption' || params?.tab === 'lost-found' || params?.tab === 'reports'
      ? params.tab
      : 'services';

  const [activeTab, setActiveTab] = useState<SectionTab>(initialTab);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<AnimalCategory>('All Animal Services');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (typeof params?.query === 'string' && params.query.trim()) {
      setSearchInput(params.query.trim());
      setSearch(params.query.trim());
    }
    if (params?.tab === 'adoption' || params?.tab === 'lost-found' || params?.tab === 'reports') {
      setActiveTab(params.tab);
    }
    if (typeof params?.tab === 'string') {
      const tabLower = params.tab.toLowerCase();
      if (tabLower.includes('pet shop')) setSelectedCategory('Pet Shops' as AnimalCategory);
      else if (tabLower.includes('vet')) setSelectedCategory('Veterinary Doctors & Clinics' as AnimalCategory);
      else if (tabLower.includes('food')) setSelectedCategory('Pet Food & Accessories' as AnimalCategory);
      else if (tabLower.includes('groom')) setSelectedCategory('Pet Grooming' as AnimalCategory);
    }
  }, [params?.query, params?.tab]);

  // Filters
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [nearestFirst, setNearestFirst] = useState(true);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [emergencyVetOnly, setEmergencyVetOnly] = useState(false);
  const [vaccinationOnly, setVaccinationOnly] = useState(false);
  const [selectedSpecies, setSelectedSpecies] = useState<AnimalSpecies[]>([]);
  const [radius, setRadius] = useState<RadiusOpt>('all');

  // Data
  const [discovered, setDiscovered] = useState<AnimalServiceItem[]>([]);
  const [firestoreServices, setFirestoreServices] = useState<AnimalServiceItem[]>([]);
  const [strayReports, setStrayReports] = useState<AnimalReport[]>([]);
  const [adoptions, setAdoptions] = useState<PetAdoptionListing[]>([]);
  const [lostFound, setLostFound] = useState<LostFoundPetListing[]>([]);
  const [loadState, setLoadState] = useState<DiscoveryLoadState>('loading');
  const [apiMessage, setApiMessage] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>(() => getSavedServiceIds('animal'));

  // Modals
  const [selectedService, setSelectedService] = useState<(AnimalServiceItem & { distanceKm: number; distanceText: string }) | null>(null);
  const [showStrayModal, setShowStrayModal] = useState(false);
  const [showAdoptModal, setShowAdoptModal] = useState(false);
  const [showLostFoundModal, setShowLostFoundModal] = useState<'lost' | 'found' | null>(null);
  const [reportTarget, setReportTarget] = useState<{ collection: string; id: string; name: string } | null>(null);
  const [focusedMapId, setFocusedMapId] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  // Stray report form
  const [srType, setSrType] = useState<StrayReportType>('Injured animal');
  const [srAnimal, setSrAnimal] = useState<AnimalSpecies>('Dogs');
  const [srUrgency, setSrUrgency] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('High');
  const [srLocality, setSrLocality] = useState(localityLabel);
  const [srDesc, setSrDesc] = useState('');
  const [srConsent, setSrConsent] = useState(false);
  const [srPhone, setSrPhone] = useState(user?.phone || '');
  const [srPhoto, setSrPhoto] = useState<File | null>(null);
  const [srSaving, setSrSaving] = useState(false);

  // Adoption form
  const [adName, setAdName] = useState('');
  const [adType, setAdType] = useState<AnimalSpecies>('Dogs');
  const [adAge, setAdAge] = useState('');
  const [adGender, setAdGender] = useState<'Male' | 'Female' | 'Unknown'>('Unknown');
  const [adVacc, setAdVacc] = useState<'Vaccinated' | 'Partially Vaccinated' | 'Not Vaccinated' | 'Unknown'>('Unknown');
  const [adLocality, setAdLocality] = useState(localityLabel);
  const [adDesc, setAdDesc] = useState('');
  const [adPhone, setAdPhone] = useState(user?.phone || '');
  const [adConsent, setAdConsent] = useState(true);
  const [adOrg, setAdOrg] = useState('');
  const [adPhoto, setAdPhoto] = useState<File | null>(null);
  const [adSaving, setAdSaving] = useState(false);

  // Lost/Found form
  const [lfPetName, setLfPetName] = useState('');
  const [lfAnimal, setLfAnimal] = useState<AnimalSpecies>('Dogs');
  const [lfLocality, setLfLocality] = useState(localityLabel);
  const [lfDesc, setLfDesc] = useState('');
  const [lfPhone, setLfPhone] = useState(user?.phone || '');
  const [lfConsent, setLfConsent] = useState(true);
  const [lfPhoto, setLfPhoto] = useState<File | null>(null);
  const [lfSaving, setLfSaving] = useState(false);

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
      const res = await fetch(apiUrl(`/api/local-services/animal/discover?${qs.toString()}`), {
        signal: AbortSignal.timeout(15000)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.apiAvailable === false) {
        setDiscovered(Array.isArray(data.items) ? data.items : []);
        setApiMessage(data.error || data.syncState?.message || 'External discovery temporarily unavailable.');
        setLoadState('api_unavailable');
        return;
      }
      setDiscovered(Array.isArray(data.items) ? data.items : []);
      setLoadState('ready');
    } catch (err: any) {
      setApiMessage(err?.message || 'Could not reach discovery server.');
      setLoadState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'api_unavailable');
    }
  }, [userLat, userLng]);

  useEffect(() => {
    void fetchDiscovered(false);
  }, [fetchDiscovered]);

  // Firestore real-time listeners
  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'animalServices'), where('published', '==', true), limit(150)),
      (snap) => setFirestoreServices(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as AnimalServiceItem[]),
      () => {}
    );
    const u2 = onSnapshot(
      query(collection(db, 'animalReports'), limit(80)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as AnimalReport[];
        list.sort((a, b) => (b.reportedAt || '').localeCompare(a.reportedAt || ''));
        setStrayReports(list);
      },
      () => {}
    );
    const u3 = onSnapshot(
      query(collection(db, 'petAdoptions'), where('status', '==', 'approved'), limit(60)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as PetAdoptionListing[];
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setAdoptions(list);
      },
      () => {}
    );
    const u4 = onSnapshot(
      query(collection(db, 'lostFoundPets'), where('status', '==', 'approved'), limit(60)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as LostFoundPetListing[];
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setLostFound(list);
      },
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  const mergedServices = useMemo(
    () =>
      dedupeByPriority(firestoreServices, discovered).map((it) => {
        const distanceKm = calculateDistanceKm(userLat, userLng, it.lat, it.lng);
        return { ...it, distanceKm, distanceText: formatDistanceLabel(distanceKm) };
      }),
    [firestoreServices, discovered, userLat, userLng]
  );

  const filteredServices = useMemo(() => {
    const intent = parseAnimalSearchIntent(search);
    return mergedServices
      .filter((it) => {
        if (
          selectedCategory !== 'All Animal Services' &&
          selectedCategory !== 'Pet Adoption' &&
          selectedCategory !== 'Lost & Found Pets' &&
          selectedCategory !== 'Stray Animal Reports'
        ) {
          if (!it.categories.includes(selectedCategory) && it.primaryCategory !== selectedCategory) return false;
        }
        if (openNowOnly && it.isOpenNow !== true) return false;
        if (verifiedOnly && it.verificationStatus === 'pending_verification') return false;
        if (emergencyVetOnly && !it.hasEmergencyCare) return false;
        if (vaccinationOnly && !it.hasVaccination) return false;
        if (selectedSpecies.length > 0) {
          const sp = it.animalsSupported || [];
          if (!selectedSpecies.some((s) => sp.includes(s))) return false;
        }
        if (radius !== 'all' && it.distanceKm > Number(radius)) return false;
        if (search.trim()) {
          const hay = `${it.name} ${it.primaryCategory} ${it.categories.join(' ')} ${it.address} ${it.locality} ${(it.animalsSupported || []).join(' ')}`.toLowerCase();
          const catMatch = intent.categoryHint && (it.categories.includes(intent.categoryHint) || it.primaryCategory === intent.categoryHint);
          const termsMatch = intent.terms.every((t) => hay.includes(t));
          if (!catMatch && !termsMatch) return false;
        }
        return true;
      })
      .sort((a, b) => (nearestFirst ? a.distanceKm - b.distanceKm : (b.rating || 0) - (a.rating || 0)));
  }, [
    mergedServices,
    selectedCategory,
    openNowOnly,
    verifiedOnly,
    emergencyVetOnly,
    vaccinationOnly,
    selectedSpecies,
    radius,
    search,
    nearestFirst
  ]);

  const mapMarkers: LocalServiceMapMarker[] = useMemo(() => {
    const svcMarkers: LocalServiceMapMarker[] = filteredServices.map((s) => ({
      id: s.id,
      title: s.name,
      subtitle: s.primaryCategory,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      colorHex: markerColorForAnimal(s.primaryCategory),
      phone: s.phone,
      distanceText: s.distanceText,
      badgeText: s.isOpenNow ? 'Open Now' : undefined,
      placeId: s.placeId,
      payload: { type: 'service', data: s }
    }));
    const reportMarkers: LocalServiceMapMarker[] = strayReports
      .filter((r) => r.status !== 'Resolved' && r.status !== 'Expired' && !isReportStale(r.reportedAt))
      .map((r) => ({
        id: `sr_${r.id}`,
        title: `${r.reportType} (${r.animalType})`,
        subtitle: `Status: ${r.status}`,
        address: `Approx. area: ${r.locality}, Jalpaiguri (exact pin protected)`,
        lat: r.approxLat,
        lng: r.approxLng,
        colorHex: '#D97706',
        isUrgent: r.urgency === 'Critical' || r.urgency === 'High',
        payload: { type: 'report', data: r }
      }));
    return activeTab === 'reports' ? reportMarkers : [...svcMarkers, ...reportMarkers];
  }, [filteredServices, strayReports, activeTab]);

  // Duplicate hint inside stray report form
  const duplicateHint = useMemo(() => {
    const now = Date.now();
    return strayReports.find(
      (r) =>
        r.status !== 'Resolved' &&
        r.animalType === srAnimal &&
        r.locality.toLowerCase() === srLocality.toLowerCase() &&
        now - Date.parse(r.reportedAt || '') < 24 * 60 * 60 * 1000
    );
  }, [strayReports, srAnimal, srLocality]);

  const handleCategorySelect = (cat: AnimalCategory) => {
    setSelectedCategory(cat);
    if (cat === 'Pet Adoption') setActiveTab('adoption');
    else if (cat === 'Lost & Found Pets') setActiveTab('lost-found');
    else if (cat === 'Stray Animal Reports') setActiveTab('reports');
    else setActiveTab('services');
  };

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      setSavedServiceIds('animal', next);
      showToast(prev.includes(id) ? 'Removed from saved' : 'Saved animal service');
      return next;
    });
  };

  const handleDirections = (item: AnimalServiceItem & { distanceText?: string }) => {
    navigate(
      'maps-explorer',
      buildLocalServiceDirectionsPayload({
        id: item.id,
        name: item.name,
        vertical: 'animal',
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

  const handleSubmitStrayReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('auth');
      return;
    }
    if (isSandbox) {
      showToast('Developer Test Mode blocks live report submission.');
      return;
    }
    if (!srDesc.trim()) {
      showToast('Please add a brief description.');
      return;
    }
    setSrSaving(true);
    try {
      const id = `ar_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let photoUrl: string | undefined;
      if (srPhoto) {
        photoUrl = await uploadLocalServiceMedia('animal', id, 'reports', srPhoto);
      }
      const approx = approximateCoordinates(userLat, userLng, id);
      const now = new Date();
      const expires = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      const record: AnimalReport = {
        id,
        reporterUid: firebaseUser.uid,
        reporterName: user?.name || firebaseUser.displayName || 'Community Member',
        reporterPhone: srConsent ? srPhone.trim() : '',
        shareContactConsent: srConsent,
        reportType: srType,
        animalType: srAnimal,
        description: srDesc.trim().slice(0, 600),
        photoUrl,
        urgency: srUrgency,
        locality: srLocality.trim() || localityLabel,
        approxLat: approx.lat,
        approxLng: approx.lng,
        exactLat: userLat,
        exactLng: userLng,
        status: 'Report Submitted',
        reportedAt: now.toISOString(),
        expiresAt: expires.toISOString(),
        updatedAt: now.toISOString()
      };
      await setDoc(doc(collection(db, 'animalReports'), id), record);
      showToast('Stray animal report submitted for rescue review.');
      setShowStrayModal(false);
      setSrDesc('');
      setSrPhoto(null);
      setActiveTab('reports');
    } catch (err: any) {
      showToast(err?.message || 'Could not submit report.');
    } finally {
      setSrSaving(false);
    }
  };

  const handleSubmitAdoption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return navigate('auth');
    if (isSandbox) return showToast('Developer Test Mode blocks live submissions.');
    if (!adName.trim() || !adDesc.trim()) return showToast('Enter pet name and description.');
    setAdSaving(true);
    try {
      const id = `pa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let photoUrl: string | undefined;
      if (adPhoto) photoUrl = await uploadLocalServiceMedia('animal', id, 'adoptions', adPhoto);
      const nowIso = new Date().toISOString();
      const payload: PetAdoptionListing = {
        id,
        ownerUid: firebaseUser.uid,
        ownerName: user?.name || firebaseUser.displayName || 'Member',
        contactPhone: adConsent ? adPhone.trim() : '',
        shareContactConsent: adConsent,
        petName: adName.trim(),
        animalType: adType,
        approximateAge: adAge.trim() || 'Unknown',
        gender: adGender,
        description: adDesc.trim().slice(0, 600),
        vaccinationStatus: adVacc,
        locality: adLocality.trim() || localityLabel,
        photoUrl,
        organizationName: adOrg.trim(),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(doc(collection(db, 'petAdoptions'), id), payload);
      showToast('Adoption listing submitted for admin moderation.');
      setShowAdoptModal(false);
      setAdName('');
      setAdDesc('');
      setAdPhoto(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not submit listing.');
    } finally {
      setAdSaving(false);
    }
  };

  const handleSubmitLostFound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !showLostFoundModal) return navigate('auth');
    if (isSandbox) return showToast('Developer Test Mode blocks live submissions.');
    if (!lfDesc.trim()) return showToast('Please describe the pet.');
    setLfSaving(true);
    try {
      const id = `lf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let photoUrl: string | undefined;
      if (lfPhoto) photoUrl = await uploadLocalServiceMedia('animal', id, 'lost-found', lfPhoto);
      const approx = approximateCoordinates(userLat, userLng, id);
      const nowIso = new Date().toISOString();
      const payload: LostFoundPetListing = {
        id,
        ownerUid: firebaseUser.uid,
        ownerName: user?.name || firebaseUser.displayName || 'Member',
        contactPhone: lfConsent ? lfPhone.trim() : '',
        shareContactConsent: lfConsent,
        kind: showLostFoundModal,
        petName: lfPetName.trim(),
        animalType: lfAnimal,
        description: lfDesc.trim().slice(0, 600),
        locality: lfLocality.trim() || localityLabel,
        approxLat: approx.lat,
        approxLng: approx.lng,
        lastSeenAt: nowIso,
        photoUrl,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(doc(collection(db, 'lostFoundPets'), id), payload);
      showToast('Submitted for admin moderation.');
      setShowLostFoundModal(null);
      setLfPetName('');
      setLfDesc('');
      setLfPhoto(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not submit.');
    } finally {
      setLfSaving(false);
    }
  };

  const effectiveEmptyState: DiscoveryLoadState =
    locationStatus === 'denied' && filteredServices.length === 0
      ? 'permission_denied'
      : loadState === 'loading' && mergedServices.length === 0
      ? 'loading'
      : loadState === 'offline' && mergedServices.length === 0
      ? 'offline'
      : loadState === 'api_unavailable' && mergedServices.length === 0
      ? 'api_unavailable'
      : 'empty';

  return (
    <div className="min-h-full w-full bg-gradient-to-b from-cyan-50 via-[#F4FAFF] to-white dark:from-[#061227] dark:via-[#081733] dark:to-[#040B1A] pb-32 transition-colors">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#08152E]/90 backdrop-blur-md border-b border-sky-200/70 dark:border-sky-900/60">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={goBack}
                className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-[#102344] border border-sky-200/80 dark:border-sky-800/60 flex items-center justify-center text-sky-800 dark:text-sky-100 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                  Animal &amp; Pet Care
                </h1>
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {localityLabel}, Jalpaiguri
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowStrayModal(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-[11px] font-black shadow-sm cursor-pointer shrink-0"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Report Stray</span>
            </button>
          </div>

          {/* Search */}
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 rounded-2xl bg-sky-50/80 dark:bg-[#0F2140] border border-sky-200 dark:border-sky-800/60 px-3 py-2.5 focus-within:ring-2 focus-within:ring-cyan-500">
              <Search className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search vets, pet shops, aquariums..."
                className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-300/60 focus:outline-none"
              />
              {searchInput && (
                <button type="button" onClick={() => { setSearchInput(''); setSearch(''); }} className="text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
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

          {/* Dedicated Section Tabs */}
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'services' as SectionTab, label: 'Services' },
              { id: 'adoption' as SectionTab, label: 'Adopt' },
              { id: 'lost-found' as SectionTab, label: 'Lost & Found' },
              { id: 'reports' as SectionTab, label: 'Stray Map' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm'
                    : 'bg-sky-50 dark:bg-[#0F2140] text-slate-700 dark:text-sky-200 border border-sky-200/70 dark:border-sky-800/50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* 18 Animal Categories Scroller */}
          {activeTab === 'services' && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {ANIMAL_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategorySelect(cat)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-extrabold border cursor-pointer transition-all ${
                    selectedCategory === cat
                      ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-transparent'
                      : 'bg-white dark:bg-[#0F2140] text-slate-700 dark:text-sky-100 border-sky-200/80 dark:border-sky-800/50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 space-y-4">
        {/* Safety Advisory */}
        <div className="rounded-2xl bg-sky-100/75 dark:bg-[#102546] border border-sky-200 dark:border-sky-800/60 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] font-semibold text-sky-950 dark:text-sky-100">
          <PawPrint className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0 mt-0.5" />
          <span>
            Safety reminder: Never approach aggressive, frightened, or injured stray animals directly. Report from a safe distance so trained rescue volunteers or veterinarians can assist.
          </span>
        </div>

        {/* Filters */}
        {showFilters && activeTab === 'services' && (
          <section className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Open Now', active: openNowOnly, fn: () => setOpenNowOnly((v) => !v) },
                { label: 'Nearest First', active: nearestFirst, fn: () => setNearestFirst((v) => !v) },
                { label: 'Verified Services', active: verifiedOnly, fn: () => setVerifiedOnly((v) => !v) },
                { label: 'Emergency Vet Care', active: emergencyVetOnly, fn: () => setEmergencyVetOnly((v) => !v) },
                { label: 'Vaccination Available', active: vaccinationOnly, fn: () => setVaccinationOnly((v) => !v) }
              ].map((f) => (
                <button
                  key={f.label}
                  type="button"
                  onClick={f.fn}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                    f.active ? 'bg-sky-600 text-white border-sky-600' : 'bg-sky-50 dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ANIMAL_SPECIES.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSelectedSpecies((prev) => (prev.includes(sp) ? prev.filter((x) => x !== sp) : [...prev, sp]))}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                    selectedSpecies.includes(sp) ? 'bg-cyan-600 text-white border-cyan-600' : 'bg-white dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['1', '3', '5', 'all'] as RadiusOpt[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadius(r)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                    radius === r ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-[#132544] text-slate-700 dark:text-sky-100 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  {r === 'all' ? 'Anywhere in Jalpaiguri' : `Within ${r} km`}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* TAB 1: SERVICES */}
        {activeTab === 'services' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-700 dark:text-sky-200">
                {filteredServices.length} listings in <span className="text-sky-700 dark:text-sky-300">{selectedCategory}</span>
              </p>
              <div className="inline-flex items-center gap-1 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                    viewMode === 'list' ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white' : 'text-slate-600 dark:text-sky-200'
                  }`}
                >
                  <List className="w-3.5 h-3.5" /> List View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                    viewMode === 'map' ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white' : 'text-slate-600 dark:text-sky-200'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" /> Map View
                </button>
              </div>
            </div>

            {viewMode === 'map' ? (
              <LocalServiceMapPanel
                markers={mapMarkers}
                legend={ANIMAL_LEGEND}
                userLat={userLat}
                userLng={userLng}
                isDarkMode={isDarkMode}
                focusedId={focusedMapId}
                onSelectDetail={(m) => {
                  if (m.payload?.type === 'service') setSelectedService(m.payload.data);
                  else setActiveTab('reports');
                }}
                onGetDirections={(m) => {
                  if (m.payload?.type === 'service') handleDirections(m.payload.data);
                  else navigate('maps-explorer', buildLocalServiceDirectionsPayload({ id: m.id, name: m.title, vertical: 'animal', categoryLabel: 'Report Area', address: m.address, lat: m.lat, lng: m.lng }));
                }}
                onCall={(phone) => openResidentContact(`tel:${phone}`)}
              />
            ) : filteredServices.length === 0 ? (
              <ServiceStateView
                state={effectiveEmptyState}
                description={loadState === 'api_unavailable' ? apiMessage : undefined}
                onRetry={() => fetchDiscovered(true)}
                suggestions={['All Animal Services', 'Veterinary Hospitals', 'Pet Shops', 'Aquarium Shops', 'Pet Grooming']}
                onSelectSuggestion={(s) => {
                  setSelectedCategory(s as AnimalCategory);
                  setSearchInput('');
                  setSearch('');
                  setRadius('all');
                }}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredServices.map((item) => {
                  const saved = savedIds.includes(item.id);
                  const wa = buildWhatsappUrl(item.whatsapp || item.phone, `Hello ${item.name}, I found you on MYJPG Animal Care.`);
                  return (
                    <article key={item.id} className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/55 p-3.5 space-y-3 shadow-sm">
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedService(item)}
                          className="w-24 h-24 rounded-2xl overflow-hidden shrink-0 border border-sky-100 dark:border-sky-800/60 cursor-pointer"
                        >
                          <LocalServicePhoto
                            src={item.photoUrl}
                            placeId={item.placeId}
                            photoRef={item.photoRef}
                            vertical="animal"
                            category={item.primaryCategory}
                            alt={item.name}
                          />
                        </button>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap gap-1">
                            <span className="px-2 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 text-[10px] font-extrabold">
                              {item.primaryCategory}
                            </span>
                            {(item.verificationStatus === 'admin_verified' || item.verificationStatus === 'owner_verified') && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 text-[9.5px] font-extrabold">
                                <CheckCircle2 className="w-2.5 h-2.5" /> Verified
                              </span>
                            )}
                          </div>
                          <h3 onClick={() => setSelectedService(item)} className="text-[15px] font-black text-slate-900 dark:text-white leading-snug cursor-pointer">
                            {item.name}
                          </h3>
                          <p className="text-[11px] font-medium text-slate-600 dark:text-sky-200/80 flex items-start gap-1">
                            <MapPin className="w-3 h-3 text-sky-500 shrink-0 mt-0.5" />
                            <span>{item.locality}{item.distanceText ? ` • ${item.distanceText}` : ''}</span>
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
                            {typeof item.rating === 'number' && (
                              <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-300">
                                <Star className="w-3 h-3 fill-current" /> {item.rating.toFixed(1)}
                              </span>
                            )}
                            {item.consultationSchedule ? (
                              <span className="text-sky-700 dark:text-sky-300">Vet Schedule Verified</span>
                            ) : item.isOpenNow === true ? (
                              <span className="text-cyan-700 dark:text-cyan-300">Open Now</span>
                            ) : item.openingHoursText ? (
                              <span className="text-slate-500 dark:text-sky-300/75 inline-flex items-center gap-0.5">
                                <Clock className="w-3 h-3" /> {item.openingHoursText}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSave(item.id)}
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border cursor-pointer ${
                            saved ? 'bg-sky-600 border-sky-600 text-white' : 'bg-sky-50 dark:bg-[#132544] border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-200'
                          }`}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {item.phone ? (
                          <button type="button" onClick={() => openResidentContact(`tel:${item.phone}`)} className="py-2 rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800/50 text-sky-800 dark:text-sky-100 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                            <Phone className="w-3.5 h-3.5" /> Call
                          </button>
                        ) : (
                          <button type="button" onClick={() => setSelectedService(item)} className="py-2 rounded-xl bg-slate-50 dark:bg-[#11203B] text-slate-400 text-[11px] font-bold flex items-center justify-center cursor-pointer">
                            No Phone
                          </button>
                        )}
                        {wa ? (
                          <button type="button" onClick={() => openResidentContact(wa)} className="py-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/50 text-cyan-800 dark:text-cyan-200 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                            <MessageCircle className="w-3.5 h-3.5" /> WA
                          </button>
                        ) : (
                          <button type="button" onClick={() => { setFocusedMapId(item.id); setViewMode('map'); }} className="py-2 rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800/50 text-sky-700 dark:text-sky-200 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                            <MapIcon className="w-3.5 h-3.5" /> Pin
                          </button>
                        )}
                        <button type="button" onClick={() => handleDirections(item)} className="py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer">
                          <Navigation className="w-3.5 h-3.5" /> Route
                        </button>
                        <button type="button" onClick={() => setSelectedService(item)} className="py-2 rounded-xl bg-sky-100/70 dark:bg-[#142849] text-sky-800 dark:text-sky-100 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                          <ExternalLink className="w-3.5 h-3.5" /> View
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* TAB 2: PET ADOPTION */}
        {activeTab === 'adoption' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <HeartHandshake className="w-5 h-5 text-cyan-600" /> Adopt a Pet
                </h2>
                <p className="text-[11px] text-slate-600 dark:text-sky-200/80">Responsible adoption only — no commercial wildlife sales permitted.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdoptModal(true)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-[11px] font-black cursor-pointer shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" /> Post Adoption
              </button>
            </div>
            {adoptions.length === 0 ? (
              <ServiceStateView
                state="empty"
                title="No Approved Adoption Listings Yet"
                description="Verified rescues and residents can submit genuine pets looking for loving homes. All listings are moderated before publishing."
                primaryActionLabel="Post Adoption Listing"
                onPrimaryAction={() => setShowAdoptModal(true)}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {adoptions.map((p) => (
                  <article key={p.id} className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 overflow-hidden shadow-sm">
                    <div className="h-44 w-full">
                      <LocalServicePhoto src={p.photoUrl} vertical="animal" category="Pet Adoption" alt={p.petName} />
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 text-[10px] font-extrabold">{p.animalType}</span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 dark:bg-[#132544] text-sky-800 dark:text-sky-200 text-[10px] font-bold">{p.approximateAge}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold">{p.vaccinationStatus}</span>
                      </div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white">{p.petName}</h3>
                      <p className="text-xs text-slate-600 dark:text-sky-200/85">{p.description}</p>
                      <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {p.locality}{p.organizationName ? ` • ${p.organizationName}` : ''}
                      </p>
                      <div className="flex gap-2 pt-1">
                        {p.shareContactConsent && p.contactPhone && (
                          <button type="button" onClick={() => openResidentContact(`tel:${p.contactPhone}`)} className="flex-1 py-2 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer">
                            Call Guardian
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReportTarget({ collection: 'petAdoptions', id: p.id, name: p.petName })}
                          className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-[#132544] text-slate-600 dark:text-sky-200 text-xs font-bold cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: LOST & FOUND */}
        {activeTab === 'lost-found' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black text-slate-900 dark:text-white">Lost &amp; Found Pets</h2>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowLostFoundModal('lost')} className="px-3 py-2 rounded-xl bg-sky-600 text-white text-[11px] font-black cursor-pointer">
                  Report Lost Pet
                </button>
                <button type="button" onClick={() => setShowLostFoundModal('found')} className="px-3 py-2 rounded-xl bg-cyan-600 text-white text-[11px] font-black cursor-pointer">
                  Report Found Pet
                </button>
              </div>
            </div>
            {lostFound.length === 0 ? (
              <ServiceStateView
                state="empty"
                title="No Active Lost or Found Pet Reports"
                description="If your pet is missing or you found a lost pet in Jalpaiguri, publish a moderated report here."
                primaryActionLabel="Report Lost Pet"
                onPrimaryAction={() => setShowLostFoundModal('lost')}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {lostFound.map((lf) => (
                  <article key={lf.id} className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 overflow-hidden shadow-sm">
                    <div className="h-40 w-full">
                      <LocalServicePhoto src={lf.photoUrl} vertical="animal" category="Pet" alt={lf.petName || lf.animalType} />
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${lf.kind === 'lost' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200' : 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200'}`}>
                          {lf.kind === 'lost' ? 'Lost Pet' : 'Found Pet'}
                        </span>
                        <span className="text-[10.5px] font-bold text-slate-600 dark:text-sky-200">{lf.animalType} • {formatTimeAgo(lf.lastSeenAt)}</span>
                      </div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white">{lf.petName || `${lf.animalType} near ${lf.locality}`}</h3>
                      <p className="text-xs text-slate-600 dark:text-sky-200/85">{lf.description}</p>
                      <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">Approx. area: {lf.locality}</p>
                      {lf.shareContactConsent && lf.contactPhone && (
                        <button type="button" onClick={() => openResidentContact(`tel:${lf.contactPhone}`)} className="w-full py-2 rounded-xl bg-sky-600 text-white text-xs font-black cursor-pointer">
                          Contact Reporter
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: STRAY REPORTS & COMMUNITY MAP */}
        {activeTab === 'reports' && (
          <div className="space-y-4">
            <LocalServiceMapPanel
              markers={mapMarkers}
              legend={ANIMAL_LEGEND}
              userLat={userLat}
              userLng={userLng}
              isDarkMode={isDarkMode}
              summaryText="Approximate locations shown publicly to protect vulnerable animals and reporter privacy."
              onSelectDetail={() => {}}
              onGetDirections={(m) =>
                navigate(
                  'maps-explorer',
                  buildLocalServiceDirectionsPayload({
                    id: m.id,
                    name: m.title,
                    vertical: 'animal',
                    categoryLabel: 'Approximate Report Area',
                    address: m.address,
                    lat: m.lat,
                    lng: m.lng
                  })
                )
              }
            />

            <div className="space-y-2.5">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Recent Community Reports ({strayReports.length})</h3>
              {strayReports.length === 0 ? (
                <ServiceStateView
                  state="empty"
                  title="No Stray Animal Reports Yet"
                  description="Report injured, abandoned, or distressed animals safely so authorized rescue volunteers and administrators can coordinate help."
                  primaryActionLabel="Report Stray Animal"
                  onPrimaryAction={() => setShowStrayModal(true)}
                />
              ) : (
                strayReports.map((r) => {
                  const stale = isReportStale(r.reportedAt);
                  return (
                    <article key={r.id} className="rounded-3xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800/60 p-4 flex flex-col sm:flex-row gap-3">
                      {r.photoUrl && (
                        <img src={r.photoUrl} alt={r.reportType} className="w-full sm:w-28 h-28 rounded-2xl object-cover shrink-0 border border-sky-100 dark:border-sky-800" loading="lazy" />
                      )}
                      <div className="flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 text-[10px] font-black">{r.status}</span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold">{r.urgency} Urgency</span>
                          <span className="px-2 py-0.5 rounded-full bg-cyan-50 dark:bg-cyan-950/50 text-cyan-800 dark:text-cyan-200 text-[10px] font-bold">{r.animalType}</span>
                          {stale && <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">Needs Reconfirmation</span>}
                        </div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">{r.reportType}</h4>
                        <p className="text-xs text-slate-600 dark:text-sky-200/85">{r.description}</p>
                        <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                          Approx. area: {r.locality}, Jalpaiguri • {formatTimeAgo(r.reportedAt)}
                          {r.assignedOrgName ? ` • Rescue: ${r.assignedOrgName}` : ''}
                        </p>
                        {r.moderatorNote && (
                          <p className="text-[11px] italic text-slate-500 dark:text-sky-200/70">Update: {r.moderatorNote}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setReportTarget({ collection: 'animalReports', id: r.id, name: r.reportType })}
                        className="self-start px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-[#132544] text-slate-600 dark:text-sky-200 text-[10.5px] font-bold cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      {/* Service Detail Modal */}
      {selectedService && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 shadow-2xl">
            <div className="relative h-52 w-full">
              <LocalServicePhoto src={selectedService.photoUrl} placeId={selectedService.placeId} photoRef={selectedService.photoRef} vertical="animal" category={selectedService.primaryCategory} alt={selectedService.name} width={900} height={520} />
              <button type="button" onClick={() => setSelectedService(null)} className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-950/55 text-white flex items-center justify-center cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  {selectedService.categories.map((c) => (
                    <span key={c} className="px-2.5 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 text-[10.5px] font-extrabold">{c}</span>
                  ))}
                </div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white leading-tight">{selectedService.name}</h2>
                <p className="text-xs font-medium text-slate-600 dark:text-sky-200/85 mt-1">{selectedService.address}{selectedService.distanceText ? ` (${selectedService.distanceText})` : ''}</p>
              </div>

              {selectedService.consultationSchedule ? (
                <div className="rounded-2xl bg-sky-50 dark:bg-[#132544] p-3 border border-sky-200 dark:border-sky-800">
                  <p className="text-[10px] font-black uppercase text-sky-700 dark:text-sky-300">Verified Veterinary Consultation Schedule</p>
                  <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">{selectedService.consultationSchedule}</p>
                </div>
              ) : (
                <p className="text-[11px] font-medium text-slate-500 dark:text-sky-300/75">
                  Consultation schedule not verified — call directly to confirm doctor availability before visiting.
                </p>
              )}

              {selectedService.openingHoursText && (
                <p className="text-xs font-semibold text-slate-700 dark:text-sky-100"><strong>Hours:</strong> {selectedService.openingHoursText}</p>
              )}

              {selectedService.animalsSupported && selectedService.animalsSupported.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedService.animalsSupported.map((s) => (
                    <span key={s} className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-[#132544] text-[11px] font-bold text-sky-800 dark:text-sky-200">{s}</span>
                  ))}
                </div>
              )}

              <p className="text-[10.5px] text-slate-500 dark:text-sky-300/75">
                Source: {selectedService.source?.sourceName || 'Public Directory'} • {selectedService.verificationStatus.replace(/_/g, ' ')} • Updated {formatTimeAgo(selectedService.source?.retrievedAt)}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {selectedService.phone && (
                  <button type="button" onClick={() => openResidentContact(`tel:${selectedService.phone}`)} className="py-2.5 rounded-xl bg-sky-600 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer">
                    <Phone className="w-4 h-4" /> Call
                  </button>
                )}
                {buildWhatsappUrl(selectedService.whatsapp || selectedService.phone) && (
                  <button type="button" onClick={() => openResidentContact(buildWhatsappUrl(selectedService.whatsapp || selectedService.phone)!)} className="py-2.5 rounded-xl bg-cyan-600 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer">
                    <MessageCircle className="w-4 h-4" /> WhatsApp
                  </button>
                )}
                <button type="button" onClick={() => handleDirections(selectedService)} className="py-2.5 rounded-xl bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer">
                  <Navigation className="w-4 h-4" /> Directions
                </button>
                <button type="button" onClick={() => toggleSave(selectedService.id)} className="py-2.5 rounded-xl bg-sky-50 dark:bg-[#132544] text-sky-800 dark:text-sky-100 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">
                  <Bookmark className="w-4 h-4" /> Save
                </button>
                <button
                  type="button"
                  onClick={() => navigator.share?.({ title: selectedService.name, text: `${selectedService.name} — ${selectedService.address}` }).catch(() => {})}
                  className="py-2.5 rounded-xl bg-sky-50 dark:bg-[#132544] text-sky-800 dark:text-sky-100 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" /> Share
                </button>
                <button type="button" onClick={() => { setReportTarget({ collection: 'animalServices', id: selectedService.id, name: selectedService.name }); setSelectedService(null); }} className="py-2.5 rounded-xl bg-slate-100 dark:bg-[#132544] text-slate-700 dark:text-sky-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">
                  <Flag className="w-4 h-4" /> Report
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Report Stray Animal Modal */}
      {showStrayModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form onSubmit={handleSubmitStrayReport} className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 dark:text-white">Report Stray Animal</h2>
              <button type="button" onClick={() => setShowStrayModal(false)} className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#132544] flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-[11px] font-semibold text-sky-800 dark:text-sky-200 bg-sky-50 dark:bg-[#132544] p-2.5 rounded-xl">
              Do not touch or approach frightened, aggressive, or injured animals. Keep a safe distance.
            </p>
            {duplicateHint && (
              <p className="text-[11px] font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl">
                Possible duplicate: a similar {duplicateHint.animalType} report was submitted in {duplicateHint.locality} {formatTimeAgo(duplicateHint.reportedAt)}.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <select value={srType} onChange={(e) => setSrType(e.target.value as StrayReportType)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                {STRAY_REPORT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select value={srAnimal} onChange={(e) => setSrAnimal(e.target.value as AnimalSpecies)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                {ANIMAL_SPECIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={srUrgency} onChange={(e) => setSrUrgency(e.target.value as any)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                {['Low', 'Medium', 'High', 'Critical'].map((u) => <option key={u} value={u}>{u} Urgency</option>)}
              </select>
              <select value={srLocality} onChange={(e) => setSrLocality(e.target.value)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                {JALPAIGURI_SERVICE_LOCALITIES.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
              </select>
            </div>
            <textarea required rows={3} value={srDesc} onChange={(e) => setSrDesc(e.target.value)} placeholder="Describe the animal's condition and nearby landmark..." className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white" />
            <label className="flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-300 cursor-pointer">
              <Camera className="w-4 h-4" />
              <span>{srPhoto ? srPhoto.name : 'Add Photograph (optional)'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setSrPhoto(e.target.files?.[0] || null)} />
            </label>
            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-sky-200">
              <input type="checkbox" checked={srConsent} onChange={(e) => setSrConsent(e.target.checked)} />
              Share my phone privately with authorized rescue admins only
            </label>
            {srConsent && (
              <input value={srPhone} onChange={(e) => setSrPhone(e.target.value)} placeholder="Contact phone (never shown publicly)" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
            )}
            <button type="submit" disabled={srSaving} className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
              {srSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Submit Stray Animal Report</span>
            </button>
          </form>
        </div>
      )}

      {/* Post Adoption Modal */}
      {showAdoptModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form onSubmit={handleSubmitAdoption} className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 dark:text-white">Post Pet for Adoption</h2>
              <button type="button" onClick={() => setShowAdoptModal(false)} className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#132544] flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required value={adName} onChange={(e) => setAdName(e.target.value)} placeholder="Pet Name / Label *" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
            <div className="grid grid-cols-3 gap-2">
              <select value={adType} onChange={(e) => setAdType(e.target.value as AnimalSpecies)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-2 py-2 text-xs font-bold text-slate-900 dark:text-white">
                {ANIMAL_SPECIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input value={adAge} onChange={(e) => setAdAge(e.target.value)} placeholder="Approx Age" className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-2 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
              <select value={adGender} onChange={(e) => setAdGender(e.target.value as any)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-2 py-2 text-xs font-bold text-slate-900 dark:text-white">
                <option value="Unknown">Unknown</option><option value="Male">Male</option><option value="Female">Female</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={adVacc} onChange={(e) => setAdVacc(e.target.value as any)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                <option value="Unknown">Vaccination Unknown</option><option value="Vaccinated">Vaccinated</option><option value="Partially Vaccinated">Partially Vaccinated</option><option value="Not Vaccinated">Not Vaccinated</option>
              </select>
              <input value={adLocality} onChange={(e) => setAdLocality(e.target.value)} placeholder="Locality" className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
            </div>
            <input value={adOrg} onChange={(e) => setAdOrg(e.target.value)} placeholder="Rescue Organization (optional)" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
            <textarea required rows={3} value={adDesc} onChange={(e) => setAdDesc(e.target.value)} placeholder="Health, temperament, adoption guidelines *" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white" />
            <input value={adPhone} onChange={(e) => setAdPhone(e.target.value)} placeholder="Contact phone" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
            <label className="flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-300 cursor-pointer">
              <Camera className="w-4 h-4" />
              <span>{adPhoto ? adPhoto.name : 'Upload Pet Photo'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setAdPhoto(e.target.files?.[0] || null)} />
            </label>
            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-sky-200">
              <input type="checkbox" checked={adConsent} onChange={(e) => setAdConsent(e.target.checked)} />
              Show phone for responsible adoption inquiries
            </label>
            <button type="submit" disabled={adSaving} className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
              {adSaving && <Loader2 className="w-4 h-4 animate-spin" />} Submit for Review
            </button>
          </form>
        </div>
      )}

      {/* Lost / Found Modal */}
      {showLostFoundModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form onSubmit={handleSubmitLostFound} className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D1B36] border border-sky-200 dark:border-sky-800/60 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 dark:text-white">{showLostFoundModal === 'lost' ? 'Report Lost Pet' : 'Report Found Pet'}</h2>
              <button type="button" onClick={() => setShowLostFoundModal(null)} className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#132544] flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={lfPetName} onChange={(e) => setLfPetName(e.target.value)} placeholder="Pet Name (if known)" className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
              <select value={lfAnimal} onChange={(e) => setLfAnimal(e.target.value as AnimalSpecies)} className="rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white">
                {ANIMAL_SPECIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <input value={lfLocality} onChange={(e) => setLfLocality(e.target.value)} placeholder="Last seen locality" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
            <textarea required rows={3} value={lfDesc} onChange={(e) => setLfDesc(e.target.value)} placeholder="Color, collar, identifying marks, time last seen *" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white" />
            <input value={lfPhone} onChange={(e) => setLfPhone(e.target.value)} placeholder="Contact phone" className="w-full rounded-xl bg-sky-50 dark:bg-[#132544] border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white" />
            <label className="flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-300 cursor-pointer">
              <Camera className="w-4 h-4" />
              <span>{lfPhoto ? lfPhoto.name : 'Upload Photograph'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setLfPhoto(e.target.files?.[0] || null)} />
            </label>
            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-sky-200">
              <input type="checkbox" checked={lfConsent} onChange={(e) => setLfConsent(e.target.checked)} />
              Display contact phone once approved
            </label>
            <button type="submit" disabled={lfSaving} className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
              {lfSaving && <Loader2 className="w-4 h-4 animate-spin" />} Submit for Review
            </button>
          </form>
        </div>
      )}

      {reportTarget && (
        <ServiceReportModal
          vertical="animal"
          targetCollection={reportTarget.collection}
          targetId={reportTarget.id}
          targetName={reportTarget.name}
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
