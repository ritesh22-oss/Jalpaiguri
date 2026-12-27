import { readableAddress } from '../../utils/placeAddress';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdvancedMarker, Map as GoogleMapCanvas, useMap } from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Compass,
  UtensilsCrossed,
  HeartPulse,
  Store,
  Wrench,
  Briefcase,
  Droplet,
  Landmark,
  Bus,
  Car,
  Home as HomeIcon,
  GraduationCap,
  PawPrint,
  Crosshair,
  Layers,
  MapPin,
  Star,
  Clock,
  Phone,
  Navigation,
  ChevronUp,
  ChevronDown,
  X,
  Loader2,
  Footprints,
  Bike,
  Info,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLocation } from '../../context/LocationContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import { ExplorePlaceCategory, ExplorePlaceItem } from '../../types';
import { PlaceDetailsModal } from '../explore/PlaceDetailsModal';
import { VERIFIED_JALPAIGURI_BANKS_AND_ATMS } from '../../data/banksData';
import { EDUCATIONAL_INSTITUTIONS } from '../../data/educationData';
import { JALPAIGURI_EXPLORE_PLACES } from '../../data/jalpaiguriPlaces';
import apiClient, { ApiClientError } from '../../services/apiClient';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  formatRouteDistance,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';
import { calculateHaversineDistance } from '../../utils/serviceArea';
import {
  FULL_MAP_CATEGORIES,
  MapCategoryId,
  categoryColorFor,
  categoryLabelFor,
  formatDistanceLabel,
  isActiveRegisteredWorker,
  isApprovedActiveJob,
  isValidCoord,
  mapGooglePlaceToExploreItem
} from '../map/mapCategories';
import { MapPlacesAutocompleteBar, SelectedMapDestination } from '../map/MapPlacesAutocompleteBar';
import { ClusteredAdvancedMarkers } from '../map/ClusteredAdvancedMarkers';
import { MapLibreLocalMap } from '../map/MapLibreLocalMap';
import { getAllOpenStreetMapPlaces, LocalPlaceRecord } from '../../services/localPlacesEngine';
import { buildGoogleMapsDirectionsUrl } from '../../utils/googleMapsUrls';
import { MapLayerType, MapLayersSheet } from '../map/MapLayersSheet';
import {
  ComputedRouteResult,
  MapAppearanceController,
  ModernRouteController,
  SupportedTravelMode,
  TrafficLayerOverlay
} from '../map/TrafficAndRouteOverlays';

const CATEGORY_ICONS: Record<MapCategoryId, React.ReactNode> = {
  nearby: <Compass className="w-4 h-4" />,
  food: <UtensilsCrossed className="w-4 h-4" />,
  medical: <HeartPulse className="w-4 h-4" />,
  shops: <Store className="w-4 h-4" />,
  workers: <Wrench className="w-4 h-4" />,
  jobs: <Briefcase className="w-4 h-4" />,
  blood: <Droplet className="w-4 h-4" />,
  banks: <Landmark className="w-4 h-4" />,
  transport: <Bus className="w-4 h-4" />,
  vehicle: <Car className="w-4 h-4" />,
  rentals: <HomeIcon className="w-4 h-4" />,
  education: <GraduationCap className="w-4 h-4" />,
  animal: <PawPrint className="w-4 h-4" />
};

const MapCameraBridge: React.FC<{
  command: { lat: number; lng: number; zoom?: number; seq: number } | null;
}> = ({ command }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || !command) return;
    map.panTo({ lat: command.lat, lng: command.lng });
    if (typeof command.zoom === 'number') {
      map.setZoom(command.zoom);
    }
  }, [map, command?.lat, command?.lng, command?.zoom, command?.seq]);
  return null;
};

function sanitizePhone(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || /verify on site|n\/a|none/i.test(trimmed)) return undefined;
  const digits = trimmed.replace(/[^0-9+]/g, '');
  return digits.length >= 3 ? trimmed : undefined;
}

function dedupePlaces(items: ExplorePlaceItem[]): ExplorePlaceItem[] {
  const seen = new Set<string>();
  const out: ExplorePlaceItem[] = [];
  for (const item of items) {
    const key = item.placeId && !item.placeId.startsWith('target-')
      ? `pid:${item.placeId}`
      : `pos:${item.name.toLowerCase()}:${item.lat.toFixed(4)}:${item.lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export const MapsExplorerView: React.FC = () => {
  const { goBack, params, navigate } = useNav();
  const { location, isSimulating, returnToRealGps } = useLocation();
  const { isDarkMode } = useTheme();
  const { isBengali } = useLanguage();
  const {
    hospitals,
    doctors,
    shops,
    restaurants,
    workers,
    jobs,
    rentals,
    vehicles,
    animals,
    bloodDonors,
    bloodRequests
  } = useApp();
  const { apiKey, isLoading: isKeyLoading } = useGoogleMapsApiKey();

  const initialCat = (typeof params?.category === 'string' &&
    FULL_MAP_CATEGORIES.some((c) => c.id === params.category))
    ? (params.category as MapCategoryId)
    : 'nearby';

  const [selectedCategory, setSelectedCategory] = useState<MapCategoryId>(initialCat);
  const [searchQuery, setSearchQuery] = useState(
    typeof params?.query === 'string' && !params?.targetPlace ? params.query : ''
  );

  const [mapLayer, setMapLayer] = useState<MapLayerType>('standard');
  const [showTraffic, setShowTraffic] = useState(false);
  const [is3DEnabled, setIs3DEnabled] = useState(false);
  const [isLayersOpen, setIsLayersOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [viewport, setViewport] = useState<{ lat: number; lng: number } | null>(null);
  const [searchArea, setSearchArea] = useState<{ lat: number; lng: number } | null>(null);
  const [isGoogleMapUnavailable, setIsGoogleMapUnavailable] = useState(false);
  const [openStreetMapPlaces, setOpenStreetMapPlaces] = useState<LocalPlaceRecord[]>([]);

  useEffect(() => {
    let active = true;
    void getAllOpenStreetMapPlaces().then((places) => { if (active) setOpenStreetMapPlaces(places); });
    const onGoogleQuota = () => setIsGoogleMapUnavailable(true);
    window.addEventListener('gmp-quota-exceeded', onGoogleQuota);
    return () => { active = false; window.removeEventListener('gmp-quota-exceeded', onGoogleQuota); };
  }, []);

  const [sheetState, setSheetState] = useState<'collapsed' | 'half' | 'expanded'>('collapsed');
  const [selectedPlace, setSelectedPlace] = useState<ExplorePlaceItem | null>(null);
  const [modalPlace, setModalPlace] = useState<ExplorePlaceItem | null>(null);

  const [isRouting, setIsRouting] = useState(false);
  const [routeDestination, setRouteDestination] = useState<ExplorePlaceItem | null>(null);
  const [travelMode, setTravelMode] = useState<SupportedTravelMode>('DRIVE');
  const [routeResult, setRouteResult] = useState<ComputedRouteResult | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [isRouteLoading, setIsRouteLoading] = useState(false);
  const [showRouteSteps, setShowRouteSteps] = useState(false);
  const [routeRetryNonce, setRouteRetryNonce] = useState(0);

  const [remotePlaces, setRemotePlaces] = useState<ExplorePlaceItem[]>([]);
  const [isFetchingPlaces, setIsFetchingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const remoteCacheRef = useRef<Record<string, ExplorePlaceItem[]>>({});
  const remoteAbortRef = useRef<AbortController | null>(null);

  const [cameraCmd, setCameraCmd] = useState<{ lat: number; lng: number; zoom?: number; seq: number } | null>(null);
  const camSeqRef = useRef(0);
  const lastTargetParamKeyRef = useRef<string>('');
  const categoryItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const el = categoryItemRefs.current[selectedCategory];
    if (!el) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest'
    });
  }, [selectedCategory]);

  const activeLocation = location;
  const userLat = activeLocation?.lat ?? JALPAIGURI_CORE_CENTER.lat;
  const userLng = activeLocation?.lng ?? JALPAIGURI_CORE_CENTER.lng;
  const hasUserFix = Boolean(activeLocation && isValidCoord(activeLocation.lat, activeLocation.lng));

  const issueCamera = useCallback((lat: number, lng: number, zoom?: number) => {
    camSeqRef.current += 1;
    setCameraCmd({ lat, lng, zoom, seq: camSeqRef.current });
  }, []);

  const selectedAt = activeLocation?.selectedAt;
  const selectedLat = selectedAt ? activeLocation?.lat : undefined;
  const selectedLng = selectedAt ? activeLocation?.lng : undefined;
  useEffect(() => {
    setSearchArea(null);
    setViewport(null);
    if (selectedLat !== undefined && selectedLng !== undefined) issueCamera(selectedLat, selectedLng, 16);
  }, [selectedAt, selectedLat, selectedLng, issueCamera]);

  // Build real target place passed via navigation params (no fabricated ratings)
  const navTargetPlace: ExplorePlaceItem | null = useMemo(() => {
    const rawTarget = params?.targetPlace;
    if (rawTarget && isValidCoord(rawTarget.lat, rawTarget.lng)) {
      const distKm = !hasUserFix ? undefined : calculateHaversineDistance(userLat, userLng, rawTarget.lat, rawTarget.lng);
      return {
        id: String(rawTarget.id || rawTarget.placeId || `target-${rawTarget.lat}-${rawTarget.lng}`),
        placeId: String(rawTarget.placeId || rawTarget.id || `target-${rawTarget.lat}-${rawTarget.lng}`),
        name: String(rawTarget.name || 'Selected Destination'),
        category: (rawTarget.category as ExplorePlaceCategory) || 'Commercial & Markets',
        subcategory: String(rawTarget.subcategory || 'Place'),
        formattedAddress: readableAddress(rawTarget.formattedAddress || rawTarget.address) || 'Detailed address unavailable',
        lat: rawTarget.lat,
        lng: rawTarget.lng,
        rating: typeof rawTarget.rating === 'number' && rawTarget.rating > 0 ? rawTarget.rating : 0,
        userRatingCount:
          typeof rawTarget.userRatingCount === 'number' && rawTarget.userRatingCount > 0
            ? rawTarget.userRatingCount
            : 0,
        googleMapsUri:
          rawTarget.googleMapsUri ||
          `https://www.google.com/maps/search/?api=1&query=${rawTarget.lat},${rawTarget.lng}`,
        photoUrl: rawTarget.photoUrl || undefined,
        openStatus: rawTarget.openingHours || rawTarget.openStatus || undefined,
        phone: sanitizePhone(rawTarget.phone),
        description: rawTarget.description || undefined,
        features: Array.isArray(rawTarget.features) ? rawTarget.features : undefined,
        distanceKm: distKm,
        distanceText: formatDistanceLabel(distKm)
      };
    }

    if (isValidCoord(params?.lat, params?.lng)) {
      const distKm = !hasUserFix ? undefined : calculateHaversineDistance(userLat, userLng, params.lat, params.lng);
      return {
        id: `pin-${params.lat}-${params.lng}`,
        placeId: `pin-${params.lat}-${params.lng}`,
        name: String(params.query || 'Selected Location'),
        category: 'Commercial & Markets',
        subcategory: 'Location',
        formattedAddress: String(params.query || ''),
        lat: params.lat,
        lng: params.lng,
        rating: 0,
        userRatingCount: 0,
        googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${params.lat},${params.lng}`,
        distanceKm: distKm,
        distanceText: formatDistanceLabel(distKm)
      };
    }
    return null;
  }, [params?.targetPlace, params?.lat, params?.lng, params?.query, userLat, userLng, hasUserFix]);

  // Activate target place & auto-route when navigating from search/other screens
  useEffect(() => {
    if (!navTargetPlace) return;
    const key = `${navTargetPlace.id}:${params?.autoRoute ? 'route' : 'pin'}`;
    if (lastTargetParamKeyRef.current === key) return;
    lastTargetParamKeyRef.current = key;

    setSelectedPlace(navTargetPlace);
    issueCamera(navTargetPlace.lat, navTargetPlace.lng, 15);
    if (params?.autoRoute) {
      setIsRouting(true);
      setRouteDestination(navTargetPlace);
      setRouteError(null);
      setShowRouteSteps(false);
    }
  }, [navTargetPlace, params?.autoRoute, issueCamera]);

  // Collect verified local / Firestore records for ONLY the currently selected category
  const localCategoryPlaces: ExplorePlaceItem[] = useMemo(() => {
    const withDist = (item: Omit<ExplorePlaceItem, 'distanceKm' | 'distanceText'>): ExplorePlaceItem => {
      const distKm = !hasUserFix ? undefined : calculateHaversineDistance(userLat, userLng, item.lat, item.lng);
      return { ...item, distanceKm: distKm, distanceText: formatDistanceLabel(distKm) };
    };

    switch (selectedCategory) {
      case 'banks':
        return VERIFIED_JALPAIGURI_BANKS_AND_ATMS.filter((b) => isValidCoord(b.latitude, b.longitude)).map((b) =>
          withDist({
            id: `bank-${b.id}`,
            placeId: b.id,
            name: `${b.bankName} — ${b.branchName}`,
            category: 'Commercial & Markets',
            subcategory: b.type === 'ATM' ? 'Bank ATM' : b.category || 'Bank Branch',
            formattedAddress: b.address,
            lat: b.latitude,
            lng: b.longitude,
            rating: 0,
            userRatingCount: 0,
            googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${b.latitude},${b.longitude}`,
            openStatus: b.is24x7 ? 'Open 24×7' : b.openingHours || undefined,
            phone: sanitizePhone(b.phone || b.customerCare),
            features: b.services
          })
        );

      case 'education':
        return EDUCATIONAL_INSTITUTIONS.filter((e) => isValidCoord(e.lat, e.lng)).map((e) =>
          withDist({
            id: `edu-${e.id}`,
            placeId: e.id,
            name: isBengali && e.nameBn ? e.nameBn : e.name,
            category: 'Education & Civic',
            subcategory: e.category || 'Education',
            formattedAddress: e.address,
            lat: e.lat,
            lng: e.lng,
            rating: 0,
            userRatingCount: 0,
            googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${e.lat},${e.lng}`,
            openStatus: e.openingHours || undefined,
            phone: sanitizePhone(e.phone),
            description: e.overview || undefined,
            features: e.facilities && e.facilities.length > 0 ? e.facilities : undefined
          })
        );

      case 'medical': {
        const hosp = hospitals
          .filter((h: any) => isValidCoord(h.lat ?? h.latitude, h.lng ?? h.longitude))
          .map((h: any) => {
            const lat = Number(h.lat ?? h.latitude);
            const lng = Number(h.lng ?? h.longitude);
            return withDist({
              id: `hosp-${h.id}`,
              placeId: h.placeId || h.id,
              name: h.name,
              category: 'Healthcare',
              subcategory: h.type || 'Hospital',
              formattedAddress: h.address || h.locality || '',
              lat,
              lng,
              rating: typeof h.rating === 'number' && h.rating > 0 ? h.rating : 0,
              userRatingCount: typeof h.reviewCount === 'number' ? h.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              photoUrl: h.photoUrl || h.imageUrl || undefined,
              openStatus: h.is24x7 ? 'Open 24 Hours' : h.openHours || undefined,
              phone: sanitizePhone(h.phone || h.emergencyNumber)
            });
          });
        const docs = doctors
          .filter((d: any) => isValidCoord(d.lat ?? d.latitude, d.lng ?? d.longitude))
          .map((d: any) => {
            const lat = Number(d.lat ?? d.latitude);
            const lng = Number(d.lng ?? d.longitude);
            return withDist({
              id: `doc-${d.id}`,
              placeId: d.placeId || d.id,
              name: d.name,
              category: 'Healthcare',
              subcategory: d.specialty || 'Doctor',
              formattedAddress: d.chamberAddress || d.address || d.locality || '',
              lat,
              lng,
              rating: typeof d.rating === 'number' && d.rating > 0 ? d.rating : 0,
              userRatingCount: typeof d.reviewCount === 'number' ? d.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              photoUrl: d.avatarUrl || d.photoUrl || undefined,
              openStatus: d.timings || undefined,
              phone: sanitizePhone(d.phone)
            });
          });
        return [...hosp, ...docs];
      }

      case 'food':
        return restaurants
          .filter((r: any) => isValidCoord(r.lat ?? r.latitude, r.lng ?? r.longitude))
          .map((r: any) => {
            const lat = Number(r.lat ?? r.latitude);
            const lng = Number(r.lng ?? r.longitude);
            return withDist({
              id: `rest-${r.id}`,
              placeId: r.placeId || r.id,
              name: r.name,
              category: 'Commercial & Markets',
              subcategory: r.cuisine || r.category || 'Restaurant',
              formattedAddress: r.address || r.locality || '',
              lat,
              lng,
              rating: typeof r.rating === 'number' && r.rating > 0 ? r.rating : 0,
              userRatingCount: typeof r.reviewCount === 'number' ? r.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              photoUrl: r.imageUrl || r.photoUrl || r.coverImage || undefined,
              openStatus: r.openHours || r.timings || undefined,
              phone: sanitizePhone(r.phone)
            });
          });

      case 'shops':
        return shops
          .filter((s: any) => isValidCoord(s.lat ?? s.latitude, s.lng ?? s.longitude))
          .map((s: any) => {
            const lat = Number(s.lat ?? s.latitude);
            const lng = Number(s.lng ?? s.longitude);
            return withDist({
              id: `shop-${s.id}`,
              placeId: s.placeId || s.id,
              name: s.name,
              category: 'Commercial & Markets',
              subcategory: s.category || 'Shop',
              formattedAddress: s.address || s.locality || '',
              lat,
              lng,
              rating: typeof s.rating === 'number' && s.rating > 0 ? s.rating : 0,
              userRatingCount: typeof s.reviewCount === 'number' ? s.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              photoUrl: s.imageUrl || s.photoUrl || undefined,
              openStatus: s.openHours || s.timings || undefined,
              phone: sanitizePhone(s.phone)
            });
          });

      case 'workers':
        return workers
          .filter((w: any) => isActiveRegisteredWorker(w) && isValidCoord(w.lat, w.lng))
          .map((w: any) => {
            const lat = Number(w.lat);
            const lng = Number(w.lng);
            return withDist({
              id: `worker-${w.id}`,
              placeId: `worker-${w.id}`,
              name: w.name,
              category: 'Commercial & Markets',
              subcategory: w.profession || w.category || 'Local Worker',
              formattedAddress: w.locality || w.serviceArea || w.location || 'Jalpaiguri',
              lat,
              lng,
              rating: typeof w.rating === 'number' && w.rating > 0 ? w.rating : 0,
              userRatingCount: typeof w.reviewCount === 'number' && w.reviewCount > 0 ? w.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              photoUrl: w.avatarUrl || undefined,
              openStatus: w.availability || undefined,
              phone: sanitizePhone(w.phone)
            });
          });

      case 'jobs':
        return jobs
          .filter((j: any) => isApprovedActiveJob(j) && isValidCoord(j.lat ?? j.latitude, j.lng ?? j.longitude))
          .map((j: any) => {
            const lat = Number(j.lat ?? j.latitude);
            const lng = Number(j.lng ?? j.longitude);
            return withDist({
              id: `job-${j.id}`,
              placeId: j.id,
              name: j.title,
              category: 'Commercial & Markets',
              subcategory: j.companyName || j.company || j.employer || 'Job Listing',
              formattedAddress: j.workplaceAddress || j.locality || j.location || '',
              lat,
              lng,
              rating: 0,
              userRatingCount: 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              phone: sanitizePhone(j.hrPhone || j.phone),
              description: j.salary ? `Salary: ${j.salary}` : undefined
            });
          });

      case 'rentals':
        return rentals
          .filter((r: any) => isValidCoord(r.lat ?? r.latitude, r.lng ?? r.longitude))
          .map((r: any) => {
            const lat = Number(r.lat ?? r.latitude);
            const lng = Number(r.lng ?? r.longitude);
            return withDist({
              id: `rent-${r.id}`,
              placeId: r.placeId || r.id,
              name: r.title,
              category: 'Commercial & Markets',
              subcategory: r.category || 'Rental',
              formattedAddress: r.publicAddress || r.address || r.locality || '',
              lat,
              lng,
              rating: 0,
              userRatingCount: 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              photoUrl: r.images?.[0] || r.photoUrl || undefined,
              phone: sanitizePhone(r.phone || r.contactPhone)
            });
          });

      case 'vehicle':
        return vehicles
          .filter((v: any) => isValidCoord(v.lat ?? v.latitude, v.lng ?? v.longitude))
          .map((v: any) => {
            const lat = Number(v.lat ?? v.latitude);
            const lng = Number(v.lng ?? v.longitude);
            return withDist({
              id: `veh-${v.id}`,
              placeId: v.placeId || v.id,
              name: v.name || v.title,
              category: 'Fuel & Utilities',
              subcategory: v.category || 'Vehicle Service',
              formattedAddress: v.address || v.locality || '',
              lat,
              lng,
              rating: typeof v.rating === 'number' && v.rating > 0 ? v.rating : 0,
              userRatingCount: typeof v.reviewCount === 'number' ? v.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              openStatus: v.openingHours || v.openHours || undefined,
              phone: sanitizePhone(v.phone)
            });
          });

      case 'animal':
        return animals
          .filter((a: any) => isValidCoord(a.lat ?? a.latitude, a.lng ?? a.longitude))
          .map((a: any) => {
            const lat = Number(a.lat ?? a.latitude);
            const lng = Number(a.lng ?? a.longitude);
            return withDist({
              id: `ani-${a.id}`,
              placeId: a.placeId || a.id,
              name: a.name || a.title,
              category: 'Commercial & Markets',
              subcategory: a.category || 'Animal Care',
              formattedAddress: a.address || a.locality || '',
              lat,
              lng,
              rating: typeof a.rating === 'number' && a.rating > 0 ? a.rating : 0,
              userRatingCount: typeof a.reviewCount === 'number' ? a.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              openStatus: a.openingHours || undefined,
              phone: sanitizePhone(a.phone)
            });
          });

      case 'blood': {
        const reqs = bloodRequests
          .filter((b: any) => isValidCoord(b.lat ?? b.latitude, b.lng ?? b.longitude))
          .map((b: any) => {
            const lat = Number(b.lat ?? b.latitude);
            const lng = Number(b.lng ?? b.longitude);
            return withDist({
              id: `br-${b.id}`,
              placeId: b.id,
              name: `Blood Needed: ${b.bloodGroup || ''}`.trim(),
              category: 'Healthcare',
              subcategory: b.hospital || 'Blood Request',
              formattedAddress: b.hospital || b.locality || '',
              lat,
              lng,
              rating: 0,
              userRatingCount: 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              phone: sanitizePhone(b.phone || b.contactPhone)
            });
          });
        const donors = bloodDonors
          .filter((d: any) => isValidCoord(d.lat ?? d.latitude, d.lng ?? d.longitude))
          .map((d: any) => {
            const lat = Number(d.lat ?? d.latitude);
            const lng = Number(d.lng ?? d.longitude);
            return withDist({
              id: `bd-${d.id}`,
              placeId: d.id,
              name: d.name || `Blood Donor (${d.bloodGroup || ''})`,
              category: 'Healthcare',
              subcategory: d.bloodGroup ? `Donor • ${d.bloodGroup}` : 'Blood Donor',
              formattedAddress: d.locality || d.location || '',
              lat,
              lng,
              rating: 0,
              userRatingCount: 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              phone: sanitizePhone(d.phone)
            });
          });
        return [...reqs, ...donors];
      }

      case 'transport':
        return JALPAIGURI_EXPLORE_PLACES.filter((p) => p.category === 'Transport').map((p) =>
          withDist({
            ...p,
            phone: sanitizePhone(p.phone)
          })
        );

      case 'nearby':
      default:
        return JALPAIGURI_EXPLORE_PLACES.slice(0, 10).map((p) =>
          withDist({
            ...p,
            phone: sanitizePhone(p.phone)
          })
        );
    }
  }, [
    selectedCategory,
    hasUserFix,
    userLat,
    userLng,
    isBengali,
    hospitals,
    doctors,
    restaurants,
    shops,
    workers,
    jobs,
    rentals,
    vehicles,
    animals,
    bloodRequests,
    bloodDonors
  ]);

  // Fetch real nearby places from Google Places API (New) for the selected category only
  useEffect(() => {
    if (!hasUserFix || !apiKey || isGoogleMapUnavailable) {
      remoteAbortRef.current?.abort();
      setRemotePlaces([]);
      setIsFetchingPlaces(false);
      return;
    }
    const queryLat = searchArea?.lat ?? userLat;
    const queryLng = searchArea?.lng ?? userLng;
    const config = FULL_MAP_CATEGORIES.find((c) => c.id === selectedCategory);
    if (!config) return;
    if (!config.placesTypes?.length && !config.placesQuery) {
      remoteAbortRef.current?.abort();
      setRemotePlaces([]);
      setIsFetchingPlaces(false);
      setPlacesError(null);
      return;
    }
    const cacheKey = `${selectedCategory}|${queryLat},${queryLng}|${isBengali ? 'bn' : 'en'}`;

    if (remoteCacheRef.current[cacheKey]) {
      setRemotePlaces(remoteCacheRef.current[cacheKey]);
      setPlacesError(null);
      return;
    }

    remoteAbortRef.current?.abort();
    const controller = new AbortController();
    remoteAbortRef.current = controller;
    setRemotePlaces([]);
    setIsFetchingPlaces(true);
    setPlacesError(null);

    const reqPromise = config.placesTypes?.length
      ? apiClient.searchPlacesNearby(
          {
            lat: queryLat,
            lng: queryLng,
            radiusMeters: 5000,
            includedTypes: config.placesTypes,
            maxResultCount: 20,
            rankPreference: 'DISTANCE',
            languageCode: isBengali ? 'bn' : 'en'
          },
          { signal: controller.signal }
        )
      : apiClient.searchPlacesText(
          {
            textQuery: config.placesQuery || `${config.label} in Jalpaiguri`,
            lat: queryLat,
            lng: queryLng,
            radiusMeters: 8000,
            maxResultCount: 15,
            languageCode: isBengali ? 'bn' : 'en',
            restrictToJalpaiguri: true
          },
          { signal: controller.signal }
        );

    reqPromise
      .then((res) => {
        if (controller.signal.aborted) return;
        const mapped = (res.places || [])
          .map((raw) => mapGooglePlaceToExploreItem(raw, selectedCategory, userLat, userLng))
          .filter((item): item is ExplorePlaceItem => item !== null);
        remoteCacheRef.current[cacheKey] = mapped;
        setRemotePlaces(mapped);
      })
      .catch((err: any) => {
        if (controller.signal.aborted || (err instanceof ApiClientError && err.status === 499)) return;
        setRemotePlaces([]);
        if (localCategoryPlaces.length === 0) {
          setPlacesError(isBengali ? 'এই বিভাগে এখন কোনো তথ্য পাওয়া যায়নি।' : 'Live places are temporarily unavailable.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsFetchingPlaces(false);
      });

    return () => {
      controller.abort();
    };
  }, [selectedCategory, userLat, userLng, isBengali, isGoogleMapUnavailable, searchArea, apiKey, hasUserFix]);

  // Combine only the selected category's local + Google Places results (plus active target pin)
  const displayedPlaces = useMemo(() => {
    const independent = (!apiKey || isGoogleMapUnavailable) ? openStreetMapPlaces
      .filter(place => {
        const categories: Partial<Record<MapCategoryId, LocalPlaceRecord['category']>> = {
          food: 'dining', medical: 'medical', shops: 'shop', banks: 'bank', transport: 'transport', education: 'education',
        };
        return !['shop', 'dining'].includes(place.category) && (selectedCategory === 'nearby' || place.category === categories[selectedCategory]);
      }).map((place): ExplorePlaceItem => ({
        id: `osm:${place.id}`, placeId: place.id, name: place.name,
        category: place.category === 'medical' ? 'Healthcare' : 'Commercial & Markets',
        subcategory: place.categoryValue.replaceAll('_', ' '),
        formattedAddress: readableAddress(place.address || place.locality) || 'Detailed address unavailable',
        lat: place.lat, lng: place.lng, rating: 0, userRatingCount: 0,
        googleMapsUri: buildGoogleMapsDirectionsUrl(place.lat, place.lng),
      })) : [];
    const merged = dedupePlaces([...localCategoryPlaces, ...independent, ...remotePlaces])
      .filter(place => !searchArea || calculateHaversineDistance(searchArea.lat, searchArea.lng, place.lat, place.lng) <= 5)
      .map(place => {
        const distanceKm = hasUserFix ? calculateHaversineDistance(userLat, userLng, place.lat, place.lng) : undefined;
        return { ...place, distanceKm, distanceText: distanceKm === undefined ? undefined : formatDistanceLabel(distanceKm) };
      });
    merged.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    const activePin = routeDestination || selectedPlace;
    if (activePin && !merged.some((p) => p.id === activePin.id)) {
      return [activePin, ...merged];
    }
    return merged;
  }, [localCategoryPlaces, remotePlaces, routeDestination, selectedPlace, apiKey, isGoogleMapUnavailable, openStreetMapPlaces, selectedCategory, searchArea, hasUserFix, userLat, userLng]);

  const handleSelectCategory = useCallback((catId: MapCategoryId) => {
    setSelectedCategory(catId);
    setSelectedPlace(null);
    setPlacesError(null);
    setSheetState('half');
  }, []);

  const handleSelectSearchDestination = useCallback(
    (dest: SelectedMapDestination) => {
      const distKm = !hasUserFix ? undefined : calculateHaversineDistance(userLat, userLng, dest.lat, dest.lng);
      const item: ExplorePlaceItem = {
        id: dest.placeId || `dest-${dest.lat}-${dest.lng}`,
        placeId: dest.placeId || `dest-${dest.lat}-${dest.lng}`,
        name: dest.name,
        category: 'Commercial & Markets',
        subcategory: dest.category || 'Destination',
        formattedAddress: dest.formattedAddress,
        lat: dest.lat,
        lng: dest.lng,
        rating: dest.rating ?? 0,
        userRatingCount: dest.userRatingCount ?? 0,
        googleMapsUri:
          dest.googleMapsUri ||
          `https://www.google.com/maps/search/?api=1&query=${dest.lat},${dest.lng}`,
        phone: sanitizePhone(dest.phone),
        openStatus: dest.openStatus,
        distanceKm: distKm,
        distanceText: formatDistanceLabel(distKm)
      };
      setSelectedPlace(item);
      setRouteDestination(item);
      setIsRouting(true);
      setRouteError(null);
      setShowRouteSteps(false);
      issueCamera(item.lat, item.lng, 15);
    },
    [userLat, userLng, issueCamera, hasUserFix]
  );

  const handleStartDirections = useCallback((place: ExplorePlaceItem) => {
    if (!apiKey || isGoogleMapUnavailable || place.id.startsWith('osm:')) {
      window.location.assign(buildGoogleMapsDirectionsUrl(place.lat, place.lng));
      return;
    }
    setSelectedPlace(place);
    setRouteDestination(place);
    setIsRouting(true);
    setRouteError(null);
    setShowRouteSteps(false);
  }, [apiKey, isGoogleMapUnavailable]);

  const handleExitRoute = useCallback(() => {
    setIsRouting(false);
    setRouteDestination(null);
    setRouteResult(null);
    setRouteError(null);
    setShowRouteSteps(false);
    setIsRouteLoading(false);
    setSheetState('collapsed');
  }, []);

  const handleRecenter = useCallback(async () => {
    setIsLocating(true);
    setSearchArea(null);
    setViewport(null);
    try {
      const res = await returnToRealGps();
      const targetLat = res.location?.lat ?? userLat;
      const targetLng = res.location?.lng ?? userLng;
      issueCamera(targetLat, targetLng, 15);
    } finally {
      setIsLocating(false);
    }
  }, [returnToRealGps, userLat, userLng, issueCamera]);

  const handleSelectPlace = useCallback(
    (place: ExplorePlaceItem) => {
      if (place.id.startsWith('shop-') && shops.some(shop => `shop-${shop.id}` === place.id)) {
        navigate('shop-detail', { id: place.id.slice(5) });
        return;
      }
      if (place.id.startsWith('rest-') && restaurants.some(restaurant => `rest-${restaurant.id}` === place.id)) {
        navigate('restaurant-detail', { id: place.id.slice(5) });
        return;
      }
      setSelectedPlace(place);
      issueCamera(place.lat, place.lng, 16);
      setSheetState('half');
    },
    [issueCamera, navigate, restaurants, shops]
  );

  const cycleSheetState = useCallback(() => {
    setSheetState((prev) => (prev === 'collapsed' ? 'half' : prev === 'half' ? 'expanded' : 'collapsed'));
  }, []);

  const supports3D = mapLayer === 'standard' && Boolean(DEFAULT_GOOGLE_MAP_ID);
  const accentColor = categoryColorFor(selectedCategory);
  const localMapPlaces = useMemo(() => {
    const categoryByMapSection: Partial<Record<MapCategoryId, LocalPlaceRecord['category'][]>> = {
      food: ['dining'], medical: ['medical'], shops: ['shop'], banks: ['bank'], transport: ['transport'], education: ['education'],
    };
    const allowed = categoryByMapSection[selectedCategory];
    if (selectedCategory === 'food' || selectedCategory === 'shops') {
      return localCategoryPlaces.map(place => ({
        id: place.id, name: place.name, lat: place.lat, lng: place.lng, category: place.subcategory, locality: place.formattedAddress,
      }));
    }
    return openStreetMapPlaces
      .filter((place) => !['shop', 'dining'].includes(place.category) && (!allowed || allowed.includes(place.category)) && (!searchArea ||
        calculateHaversineDistance(searchArea.lat, searchArea.lng, place.lat, place.lng) <= 5))
      .map((place) => ({
        id: `osm:${place.id}`, name: place.name, lat: place.lat, lng: place.lng,
        category: `${place.categoryType}: ${place.categoryValue}`, locality: place.locality || place.address || 'Jalpaiguri',
      }));
  }, [openStreetMapPlaces, selectedCategory, searchArea, localCategoryPlaces]);

  const routeOrigin = useMemo(
    () => (isRouting ? { lat: userLat, lng: userLng } : null),
    [isRouting, userLat, userLng]
  );
  const routeDestCoords = useMemo(
    () =>
      isRouting && routeDestination
        ? { lat: routeDestination.lat, lng: routeDestination.lng }
        : null,
    [isRouting, routeDestination, routeRetryNonce]
  );

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-slate-100 dark:bg-[#071126] select-none">
      {/* Full-Bleed Stable Google Map */}
      <div className="absolute inset-0 w-full h-full">
        {isKeyLoading ? (
          <div className="w-full h-full flex items-center justify-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <Loader2 className="w-5 h-5 animate-spin text-[#007AFF]" />
            <span>{isBengali ? 'মানচিত্র লোড হচ্ছে...' : 'Loading map...'}</span>
          </div>
        ) : (!apiKey || isGoogleMapUnavailable) ? (
          <>
            <MapLibreLocalMap
              places={localMapPlaces}
              onAreaChange={setViewport}
              center={{ lat: userLat, lng: userLng }}
              userLocation={hasUserFix && activeLocation?.source !== 'provider' ? { lat: userLat, lng: userLng } : null}
              isDarkMode={isDarkMode}
              language={isBengali ? 'bn' : 'en'}
              selectedPlaceId={selectedPlace?.id}
              hidePoiLabels={selectedCategory === 'shops' || selectedCategory === 'food'}
              onSelectPlace={(place) => {
                const listing = localCategoryPlaces.find(candidate => candidate.id === place.id);
                if (listing) {
                  handleSelectPlace(listing);
                  return;
                }
                const source = openStreetMapPlaces.find((candidate) => `osm:${candidate.id}` === place.id);
                if (!source) return;
                const distanceKm = hasUserFix ? calculateHaversineDistance(userLat, userLng, source.lat, source.lng) : undefined;
                setSelectedPlace({
                  id: place.id, placeId: source.id, name: source.name,
                  category: source.category === 'medical' ? 'Healthcare' : source.category === 'education' ? 'Education & Civic' : source.category === 'transport' ? 'Transport' : 'Commercial & Markets',
                  subcategory: `${source.categoryType}: ${source.categoryValue}`,
                  formattedAddress: source.address || source.locality || 'Jalpaiguri', lat: source.lat, lng: source.lng,
                  rating: 0, userRatingCount: 0,
                  googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${source.lat},${source.lng}`,
                  distanceKm, distanceText: formatDistanceLabel(distanceKm),
                });
                setSheetState('half');
              }}
            />
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 rounded-full bg-white/95 dark:bg-[#0D1B35]/95 px-3 py-1.5 text-[10px] font-bold text-slate-700 dark:text-slate-200 shadow-md">
              {isBengali ? 'স্থানীয় OpenStreetMap ডেটা দিয়ে চালু' : 'Using independent local OpenStreetMap data'}
            </div>
          </>
        ) : (
          <MyJpgMapsProvider apiKey={apiKey}>
            <GoogleMapCanvas
              mapId={DEFAULT_GOOGLE_MAP_ID}
              defaultCenter={{ lat: userLat, lng: userLng }}
              defaultZoom={14}
              gestureHandling="greedy"
              disableDefaultUI={true}
              clickableIcons={true}
              colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
              internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
              className="w-full h-full"
              onDragend={(event) => {
                const center = event.map.getCenter();
                if (center) setViewport({ lat: center.lat(), lng: center.lng() });
              }}
              onClick={() => {
                if (!isRouting) setSelectedPlace(null);
              }}
            >
              <MapAppearanceController mapLayer={mapLayer} is3DEnabled={is3DEnabled && supports3D} />
              <TrafficLayerOverlay enabled={showTraffic} />
              <MapCameraBridge command={cameraCmd} />

              <ModernRouteController
                origin={routeOrigin}
                destination={routeDestCoords}
                travelMode={travelMode}
                retryKey={routeRetryNonce}
                topInsetPx={148}
                bottomInsetPx={showRouteSteps ? 280 : 185}
                onLoadingChange={setIsRouteLoading}
                onRouteReady={setRouteResult}
                onRouteError={setRouteError}
              />

              {hasUserFix && (
                <AdvancedMarker
                  position={{ lat: userLat, lng: userLng }}
                  title={isSimulating ? 'Test Location' : 'Your location'}
                  zIndex={50}
                >
                  <div className="relative flex items-center justify-center">
                    <span className="absolute w-7 h-7 rounded-full bg-[#007AFF]/25 animate-ping" />
                    <span className="w-4 h-4 rounded-full bg-[#007AFF] border-2 border-white shadow-md" />
                  </div>
                </AdvancedMarker>
              )}

              <ClusteredAdvancedMarkers
                places={isRouting && routeDestination ? [routeDestination] : displayedPlaces}
                selectedPlaceId={isRouting ? routeDestination?.id : selectedPlace?.id}
                accentColor={accentColor}
                onSelectPlace={handleSelectPlace}
              />
            </GoogleMapCanvas>
          </MyJpgMapsProvider>
        )}
      </div>

      {/* Floating Top Bar */}
      <div className="absolute top-0 left-0 right-0 z-30 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pointer-events-none">
        {isRouting && routeDestination ? (
          /* Directions Mode Top Bar */
          <div className="pointer-events-auto rounded-2xl bg-white/95 dark:bg-[#0D1B35]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-lg p-3 space-y-2.5 max-w-2xl mx-auto">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitRoute}
                className="w-11 h-11 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-100 flex items-center justify-center shrink-0 hover:bg-slate-200 dark:hover:bg-white/20 transition-colors cursor-pointer"
                aria-label={isBengali ? 'রুট বন্ধ করুন' : 'Exit route'}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isSimulating ? 'From Test Location' : isBengali ? 'আপনার অবস্থান থেকে' : 'From your location'}
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {routeDestination.name}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExitRoute}
                className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 transition-colors shrink-0 cursor-pointer"
              >
                {isBengali ? 'বন্ধ করুন' : 'Exit Route'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              {(
                [
                  { id: 'DRIVE', label: isBengali ? 'গাড়ি' : 'Drive', icon: <Car className="w-4 h-4" /> },
                  { id: 'TWO_WHEELER', label: isBengali ? 'বাইক' : 'Bike', icon: <Bike className="w-4 h-4" /> },
                  { id: 'WALK', label: isBengali ? 'হাঁটা' : 'Walk', icon: <Footprints className="w-4 h-4" /> }
                ] as const
              ).map((m) => {
                const active = travelMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTravelMode(m.id)}
                    className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                      active
                        ? 'bg-[#007AFF] border-[#007AFF] text-white'
                        : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Normal Explore Top Bar: Back + Search + Horizontally Scrollable Categories */
          <div className="space-y-2.5 max-w-3xl mx-auto">
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={goBack}
                className="w-12 h-12 rounded-2xl bg-white/95 dark:bg-[#0D1B35]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-sm flex items-center justify-center text-slate-800 dark:text-white shrink-0 hover:bg-white dark:hover:bg-[#13284D] active:scale-95 transition-all cursor-pointer"
                aria-label={isBengali ? 'ফিরে যান' : 'Go back'}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <MapPlacesAutocompleteBar
                value={searchQuery}
                onChange={setSearchQuery}
                onSelectDestination={handleSelectSearchDestination}
                origin={{ lat: userLat, lng: userLng }}
                placeholder={isBengali ? 'কোথায় যেতে চান?' : 'Where do you want to go?'}
              />
            </div>

            <div className="pointer-events-auto scroll-x-smooth flex items-center gap-2 pb-1 pr-3">
              {FULL_MAP_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    ref={(node) => {
                      categoryItemRefs.current[cat.id] = node;
                    }}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`shrink-0 min-h-[40px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 shadow-xs transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.98] cursor-pointer border ${
                      active
                        ? 'bg-gradient-to-r from-[#007AFF] to-[#0EA5E9] border-transparent text-white'
                        : 'bg-white/95 dark:bg-[#0D1B35]/95 backdrop-blur-md border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-[#13284D]'
                    }`}
                    aria-pressed={active}
                  >
                    <span className={active ? 'text-white' : cat.iconClass}>
                      {CATEGORY_ICONS[cat.id]}
                    </span>
                    <span className="whitespace-nowrap">{isBengali ? cat.labelBn : cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {!isRouting && viewport && calculateHaversineDistance(searchArea?.lat ?? userLat, searchArea?.lng ?? userLng, viewport.lat, viewport.lng) > 0.3 && (
        <button type="button" onClick={() => setSearchArea(viewport)}
          className="absolute left-1/2 top-[128px] z-20 min-h-11 -translate-x-1/2 rounded-full bg-blue-700 px-4 text-sm font-bold text-white shadow">
          {isBengali ? 'এই এলাকায় খুঁজুন' : 'Search this area'}
        </button>
      )}
      {/* Floating Right Controls (ONLY Current Location & Layers) */}
      <div
        className={`absolute right-3 z-20 flex flex-col gap-2.5 transition-all duration-200 ${
          isRouting ? 'top-[164px]' : 'top-[132px]'
        }`}
      >
        <button
          type="button"
          onClick={() => void handleRecenter()}
          className="w-11 h-11 rounded-full bg-white/95 dark:bg-[#0D1B35]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-md flex items-center justify-center text-[#007AFF] dark:text-sky-400 active:scale-95 transition-all cursor-pointer"
          aria-label={isBengali ? 'বর্তমান অবস্থান' : 'Current location'}
          title={isBengali ? 'বর্তমান অবস্থান' : 'Current location'}
        >
          {isLocating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crosshair className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={() => setIsLayersOpen(true)}
          className={`w-11 h-11 rounded-full backdrop-blur-md border shadow-md flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
            showTraffic || mapLayer === 'satellite' || is3DEnabled
              ? 'bg-[#007AFF] border-[#007AFF] text-white'
              : 'bg-white/95 dark:bg-[#0D1B35]/95 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200'
          }`}
          aria-label={isBengali ? 'ম্যাপ লেয়ার' : 'Map layers'}
          title={isBengali ? 'ম্যাপ লেয়ার' : 'Map layers'}
        >
          <Layers className="w-5 h-5" />
        </button>
      </div>

      {/* Bottom Sheet (Directions Summary OR Selected Place Card OR Nearby Category List) */}
      <div className="absolute left-0 right-0 bottom-0 z-30 pointer-events-none px-0 sm:px-4 sm:pb-4">
        <div className="pointer-events-auto w-full max-w-2xl mx-auto bg-white dark:bg-[#0D1B35] rounded-t-3xl sm:rounded-3xl border-t sm:border border-slate-200/80 dark:border-white/10 shadow-2xl transition-all duration-200 overflow-hidden pb-[env(safe-area-inset-bottom)]">
          {/* Drag / Toggle Handle */}
          <button
            type="button"
            onClick={cycleSheetState}
            className="w-full pt-2.5 pb-1.5 flex items-center justify-center cursor-pointer"
            aria-label="Toggle panel height"
          >
            <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-white/20" />
          </button>

          {isRouting && routeDestination ? (
            /* Directions Bottom Sheet */
            <div className="px-4 pb-4 space-y-3">
              {isRouteLoading ? (
                <div className="flex items-center gap-2.5 py-2 text-sm font-semibold text-[#007AFF] dark:text-sky-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isBengali ? 'রুট হিসাব করা হচ্ছে...' : 'Calculating road route...'}</span>
                </div>
              ) : routeError ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 p-3">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{routeError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRouteRetryNonce((n) => n + 1)}
                    className="min-h-[40px] px-3 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isBengali ? 'আবার চেষ্টা' : 'Retry'}</span>
                  </button>
                </div>
              ) : routeResult ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xl font-extrabold text-slate-900 dark:text-white leading-none">
                        {routeResult.durationText || '—'}
                      </p>
                      <p className="text-xs font-semibold text-[#007AFF] dark:text-sky-400 mt-1">
                        {formatRouteDistance(routeResult.distanceMeters)}
                      </p>
                    </div>
                    {routeResult.steps.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowRouteSteps((v) => !v)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#007AFF] dark:text-sky-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>{isBengali ? 'ধাপসমূহ' : 'Steps'} ({routeResult.steps.length})</span>
                        {showRouteSteps ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                      </button>
                    )}
                  </div>

                  {showRouteSteps && routeResult.steps.length > 0 && (
                    <div className="max-h-44 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 divide-y divide-slate-200/60 dark:divide-white/5">
                      {routeResult.steps.map((st, idx) => (
                        <div key={idx} className="px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
                          <span className="w-5 h-5 rounded-full bg-[#007AFF]/15 text-[#007AFF] dark:text-sky-300 font-bold flex items-center justify-center shrink-0 text-[10px]">
                            {idx + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-slate-800 dark:text-slate-100 leading-snug">
                              {st.navigationInstruction?.instructions || st.navigationInstruction?.maneuver || 'Continue'}
                            </p>
                            {typeof st.distanceMeters === 'number' && st.distanceMeters > 0 && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {formatRouteDistance(st.distanceMeters)}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {travelMode === 'WALK' && (
                    <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Walking routes are in beta and may be missing sidewalks or pedestrian paths.
                      </span>
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          ) : selectedPlace ? (
            /* Selected Place Compact Bottom Sheet (real data only) */
            <div className="px-4 pb-4 space-y-3">
              <div className="flex items-start gap-3">
                {selectedPlace.photoUrl ? (
                  <img
                    src={selectedPlace.photoUrl}
                    alt={selectedPlace.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-slate-200 dark:border-white/10"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-500/15 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
                    <MapPin className="w-6 h-6" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {selectedPlace.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSelectedPlace(null)}
                      className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label={isBengali ? 'বন্ধ করুন' : 'Close'}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs font-semibold text-[#007AFF] dark:text-sky-400 mt-0.5">
                    {selectedPlace.subcategory || selectedPlace.category}
                    {selectedPlace.distanceText ? ` · ${selectedPlace.distanceText} ${isBengali ? 'সরলরেখায়' : 'straight line'}` : ''}
                  </p>

                  {selectedPlace.formattedAddress && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {selectedPlace.formattedAddress}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs">
                    {selectedPlace.rating > 0 && (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        <span>{selectedPlace.rating.toFixed(1)}</span>
                        {selectedPlace.userRatingCount > 0 && (
                          <span className="text-slate-500 dark:text-slate-400 font-medium">
                            ({selectedPlace.userRatingCount})
                          </span>
                        )}
                      </span>
                    )}
                    {selectedPlace.openStatus && (
                      <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium">
                        <Clock className="w-3.5 h-3.5 text-[#007AFF] dark:text-sky-400" />
                        <span>{selectedPlace.openStatus}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStartDirections(selectedPlace)}
                  className="flex-1 min-w-[120px] min-h-[44px] px-3.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Navigation className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{isBengali ? 'দিকনির্দেশ' : 'Directions'}</span>
                </button>

                {selectedPlace.phone && (
                  <a
                    href={`tel:${selectedPlace.phone.replace(/[^0-9+]/g, '')}`}
                    className="min-h-[44px] px-3.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#007AFF] dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 border border-sky-200/70 dark:border-sky-500/30 shrink-0"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">{isBengali ? 'কল' : 'Call'}</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setModalPlace(selectedPlace)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span className="whitespace-nowrap">{isBengali ? 'বিস্তারিত' : 'View Details'}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Nearby Category Expandable Sheet */
            <div className="px-4 pb-3">
              <div className="flex items-center justify-between gap-2 pb-2">
                <button
                  type="button"
                  onClick={cycleSheetState}
                  className="flex items-center gap-2 text-left cursor-pointer min-h-[36px]"
                >
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {isBengali
                      ? FULL_MAP_CATEGORIES.find((c) => c.id === selectedCategory)?.labelBn
                      : categoryLabelFor(selectedCategory)}
                  </h2>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {displayedPlaces.length}
                  </span>
                  {isFetchingPlaces && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#007AFF]" />}
                </button>

                <button
                  type="button"
                  onClick={cycleSheetState}
                  className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                  aria-label="Expand or collapse list"
                >
                  {sheetState === 'expanded' ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </button>
              </div>

              {sheetState !== 'collapsed' && (
                <div
                  className={`overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 ${
                    sheetState === 'expanded' ? 'max-h-[48dvh]' : 'max-h-[26dvh]'
                  }`}
                >
                  {displayedPlaces.length === 0 ? (
                    <div className="py-6 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                      {isFetchingPlaces
                        ? isBengali
                          ? 'নিকটস্থ জায়গা খোঁজা হচ্ছে...'
                          : 'Finding nearby places...'
                        : placesError || (isBengali ? 'এই বিভাগে কোনো জায়গা পাওয়া যায়নি।' : 'No listings found for this category nearby.')}
                    </div>
                  ) : (
                    displayedPlaces.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => handleSelectPlace(place)}
                        className="w-full min-h-[60px] py-2.5 flex items-center gap-3 text-left hover:bg-sky-50/50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        {place.photoUrl ? (
                          <img
                            src={place.photoUrl}
                            alt={place.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-white/10"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
                            <MapPin className="w-5 h-5" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{place.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {place.subcategory}
                            {place.distanceText ? ` • ${place.distanceText}` : ''}
                          </p>
                        </div>
                        {place.rating > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            <span>{place.rating.toFixed(1)}</span>
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <MapLayersSheet
        isOpen={isLayersOpen}
        onClose={() => setIsLayersOpen(false)}
        mapLayer={mapLayer}
        onSelectMapLayer={(layer) => {
          setMapLayer(layer);
          if (layer === 'satellite') setIs3DEnabled(false);
        }}
        showTraffic={showTraffic}
        onToggleTraffic={() => setShowTraffic((v) => !v)}
        is3DEnabled={is3DEnabled}
        onToggle3D={() => setIs3DEnabled((v) => !v)}
        supports3D={supports3D}
      />

      {modalPlace && (
        <PlaceDetailsModal place={modalPlace} onClose={() => setModalPlace(null)} />
      )}
    </div>
  );
};
