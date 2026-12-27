import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdvancedMarker, Map as GoogleMapCanvas, useMap } from '@vis.gl/react-google-maps';
import {
  Crosshair,
  Layers,
  MapPin,
  ChevronRight,
  Loader2,
  Navigation,
  Map as MapIcon,
  ArrowRight
} from 'lucide-react';
import { useLocation } from '../../context/LocationContext';
import { useNav } from '../../context/NavigationContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import apiClient from '../../services/apiClient';
import { ExplorePlaceItem } from '../../types';
import { VERIFIED_JALPAIGURI_BANKS_AND_ATMS } from '../../data/banksData';
import { calculateHaversineDistance } from '../../utils/serviceArea';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';
import {
  HOME_MAP_CATEGORIES,
  MapCategoryId,
  categoryColorFor,
  formatDistanceLabel,
  isActiveRegisteredWorker,
  isApprovedActiveJob,
  isValidCoord,
  mapGooglePlaceToExploreItem
} from '../map/mapCategories';
import { ClusteredAdvancedMarkers } from '../map/ClusteredAdvancedMarkers';
import { MapLayerType, MapLayersSheet } from '../map/MapLayersSheet';
import { MapAppearanceController, TrafficLayerOverlay } from '../map/TrafficAndRouteOverlays';
import { Button } from './Button';

interface LiveJalpaiguriMapProps {
  className?: string;
  height?: number;
  selectedCategory?: MapCategoryId;
  onExploreFullMap?: () => void;
}

const RecenterBridge: React.FC<{
  target: { lat: number; lng: number; seq: number } | null;
}> = ({ target }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || !target) return;
    map.panTo({ lat: target.lat, lng: target.lng });
    map.setZoom(15);
  }, [map, target?.lat, target?.lng, target?.seq]);
  return null;
};

function dedupeExploreItems(items: ExplorePlaceItem[]): ExplorePlaceItem[] {
  const seen = new Set<string>();
  const out: ExplorePlaceItem[] = [];
  for (const item of items) {
    const key = item.placeId
      ? `pid:${item.placeId}`
      : `pos:${item.name.toLowerCase()}:${item.lat.toFixed(4)}:${item.lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export const LiveJalpaiguriMap: React.FC<LiveJalpaiguriMapProps> = ({
  className = '',
  selectedCategory = 'nearby',
  onExploreFullMap
}) => {
  const { location, verifiedGpsLocation, isSimulating, returnToRealGps, setIsLocationSelectorOpen } = useLocation();
  const { navigate } = useNav();
  const { isDarkMode } = useTheme();
  const { isBengali } = useLanguage();
  const { workers, jobs, hospitals, doctors, shops, restaurants } = useApp();
  const { apiKey, isLoading: isKeyLoading } = useGoogleMapsApiKey();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [shouldMountMap, setShouldMountMap] = useState(false);

  const [mapLayer, setMapLayer] = useState<MapLayerType>('standard');
  const [showTraffic, setShowTraffic] = useState(false);
  const [is3DEnabled, setIs3DEnabled] = useState(false);
  const [isLayersOpen, setIsLayersOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [recenterCmd, setRecenterCmd] = useState<{ lat: number; lng: number; seq: number } | null>(null);
  const recenterSeqRef = useRef(0);

  const [remotePlaces, setRemotePlaces] = useState<ExplorePlaceItem[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<ExplorePlaceItem | null>(null);
  const [isPlacesLoading, setIsPlacesLoading] = useState(false);
  const placesCacheRef = useRef<Record<string, ExplorePlaceItem[]>>({});
  const placesAbortRef = useRef<AbortController | null>(null);

  const activeLocation = isSimulating ? location : verifiedGpsLocation;
  const userLat = activeLocation?.lat ?? JALPAIGURI_CORE_CENTER.lat;
  const userLng = activeLocation?.lng ?? JALPAIGURI_CORE_CENTER.lng;
  const hasRealFix = Boolean(activeLocation && Number.isFinite(activeLocation.lat) && Number.isFinite(activeLocation.lng));

  const localityLabel = (activeLocation?.locality || activeLocation?.road || activeLocation?.name || '')
    .replace(/\s*\(Test location\)\s*/i, '')
    .trim();
  const cityLabel = (activeLocation?.city || 'Jalpaiguri').trim();
  const displayLocation =
    localityLabel &&
    localityLabel.toLowerCase() !== 'current device location' &&
    !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(localityLabel)
      ? localityLabel.toLowerCase() === cityLabel.toLowerCase()
        ? localityLabel
        : `${localityLabel}, ${cityLabel}`
      : cityLabel;

  // Lazy-load the map when the Home map section approaches the viewport
  useEffect(() => {
    if (shouldMountMap) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldMountMap(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldMountMap(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldMountMap]);

  // Real local / Firestore records per category (never fake markers)
  const localPlaces: ExplorePlaceItem[] = useMemo(() => {
    const withDist = (item: Omit<ExplorePlaceItem, 'distanceKm' | 'distanceText'>): ExplorePlaceItem => {
      const distKm = calculateHaversineDistance(userLat, userLng, item.lat, item.lng);
      return { ...item, distanceKm: distKm, distanceText: formatDistanceLabel(distKm) };
    };

    switch (selectedCategory) {
      case 'workers':
        return workers
          .filter((w) => isActiveRegisteredWorker(w) && isValidCoord(w.lat, w.lng))
          .map((w) => {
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
              phone: w.phone || undefined,
              openStatus: w.availability || undefined
            });
          });

      case 'banks':
        return VERIFIED_JALPAIGURI_BANKS_AND_ATMS.filter((b) => isValidCoord(b.latitude, b.longitude)).map((b) =>
          withDist({
            id: `bank-${b.id}`,
            placeId: b.id,
            name: `${b.bankName} — ${b.branchName}`,
            category: 'Commercial & Markets',
            subcategory: b.type === 'ATM' ? 'Bank ATM' : b.category || 'Bank Branch',
            formattedAddress: b.address,
            lat: Number(b.latitude),
            lng: Number(b.longitude),
            rating: 0,
            userRatingCount: 0,
            googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${b.latitude},${b.longitude}`,
            openStatus: b.is24x7 ? 'Open 24×7' : b.openingHours || undefined,
            phone: b.phone || b.customerCare || undefined
          })
        );

      case 'jobs':
        return jobs
          .filter((j) => isApprovedActiveJob(j) && isValidCoord(j.lat, j.lng))
          .map((j) => {
            const lat = Number(j.lat);
            const lng = Number(j.lng);
            return withDist({
              id: `job-${j.id}`,
              placeId: `job-${j.id}`,
              name: j.title,
              category: 'Commercial & Markets',
              subcategory: j.companyName || j.company || j.employer || 'Job Vacancy',
              formattedAddress: j.workplaceAddress || j.locality || j.location || 'Jalpaiguri',
              lat,
              lng,
              rating: 0,
              userRatingCount: 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              phone: j.hrPhone || j.phone || undefined,
              description: j.salary ? `Salary: ${j.salary}` : undefined
            });
          });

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
              userRatingCount: typeof r.reviewCount === 'number' && r.reviewCount > 0 ? r.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              phone: r.phone || undefined
            });
          });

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
              userRatingCount: typeof h.reviewCount === 'number' && h.reviewCount > 0 ? h.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              phone: h.phone || h.emergencyNumber || undefined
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
              userRatingCount: typeof d.reviewCount === 'number' && d.reviewCount > 0 ? d.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              phone: d.phone || undefined
            });
          });
        return [...hosp, ...docs];
      }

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
              userRatingCount: typeof s.reviewCount === 'number' && s.reviewCount > 0 ? s.reviewCount : 0,
              googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              phone: s.phone || undefined
            });
          });

      default:
        return [];
    }
  }, [selectedCategory, userLat, userLng, workers, jobs, hospitals, doctors, shops, restaurants]);

  // Fetch real Google Places Nearby markers ONLY for categories with Places types
  useEffect(() => {
    if (!shouldMountMap) return;
    setSelectedPlace(null);

    const catConfig = HOME_MAP_CATEGORIES.find((c) => c.id === selectedCategory) || HOME_MAP_CATEGORIES[0];
    if (!catConfig.placesTypes?.length) {
      placesAbortRef.current?.abort();
      setRemotePlaces([]);
      setIsPlacesLoading(false);
      return;
    }

    const cacheKey = `${selectedCategory}|${userLat.toFixed(2)},${userLng.toFixed(2)}|${isBengali ? 'bn' : 'en'}`;
    if (placesCacheRef.current[cacheKey]) {
      setRemotePlaces(placesCacheRef.current[cacheKey]);
      setIsPlacesLoading(false);
      return;
    }

    placesAbortRef.current?.abort();
    const controller = new AbortController();
    placesAbortRef.current = controller;
    setIsPlacesLoading(true);

    apiClient
      .searchPlacesNearby(
        {
          lat: userLat,
          lng: userLng,
          radiusMeters: 4000,
          includedTypes: catConfig.placesTypes,
          maxResultCount: 15,
          rankPreference: 'DISTANCE',
          languageCode: isBengali ? 'bn' : 'en'
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        const mapped = (res.places || [])
          .map((raw) => mapGooglePlaceToExploreItem(raw, selectedCategory, userLat, userLng))
          .filter((item): item is ExplorePlaceItem => item !== null);
        placesCacheRef.current[cacheKey] = mapped;
        setRemotePlaces(mapped);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setRemotePlaces([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsPlacesLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [shouldMountMap, selectedCategory, userLat, userLng, isBengali]);

  const places = useMemo(() => dedupeExploreItems([...localPlaces, ...remotePlaces]), [localPlaces, remotePlaces]);

  const handleRecenter = useCallback(async () => {
    setIsLocating(true);
    try {
      const res = await returnToRealGps();
      const targetLat = res.location?.lat ?? userLat;
      const targetLng = res.location?.lng ?? userLng;
      recenterSeqRef.current += 1;
      setRecenterCmd({ lat: targetLat, lng: targetLng, seq: recenterSeqRef.current });
    } finally {
      setIsLocating(false);
    }
  }, [returnToRealGps, userLat, userLng]);

  const handleSelectMarker = useCallback((place: ExplorePlaceItem) => {
    setSelectedPlace(place);
  }, []);

  const handleOpenFullMap = useCallback(() => {
    if (onExploreFullMap) {
      onExploreFullMap();
      return;
    }
    navigate('maps-explorer', {
      viewMode: 'map',
      category: selectedCategory
    });
  }, [navigate, onExploreFullMap, selectedCategory]);

  const handleOpenPlaceDirections = useCallback(
    (place: ExplorePlaceItem) => {
      navigate('maps-explorer', {
        viewMode: 'map',
        autoRoute: true,
        category: selectedCategory,
        targetPlace: place
      });
    },
    [navigate, selectedCategory]
  );

  const supports3D = mapLayer === 'standard' && Boolean(DEFAULT_GOOGLE_MAP_ID);
  const showEmptyLocalHint =
    shouldMountMap &&
    !isPlacesLoading &&
    places.length === 0 &&
    (selectedCategory === 'workers' || selectedCategory === 'jobs');

  return (
    <div ref={containerRef} className={`space-y-2.5 ${className}`}>
      {/* Clean Rounded Map Container */}
      <div className="relative w-full h-[272px] sm:h-[312px] rounded-2xl overflow-hidden border border-slate-200/80 dark:border-white/10 bg-slate-100 dark:bg-[#0B1730] shadow-xs">
        {!shouldMountMap || isKeyLoading ? (
          <div className="w-full h-full flex items-center justify-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
            <span>{isBengali ? 'মানচিত্র লোড হচ্ছে...' : 'Loading map...'}</span>
          </div>
        ) : !apiKey ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
            <MapPin className="w-6 h-6 text-[#007AFF]" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {isBengali ? 'মানচিত্র এখন উপলব্ধ নয়' : 'Map is temporarily unavailable'}
            </p>
          </div>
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
              onClick={() => setSelectedPlace(null)}
            >
              <MapAppearanceController mapLayer={mapLayer} is3DEnabled={is3DEnabled && supports3D} />
              <TrafficLayerOverlay enabled={showTraffic} />
              <RecenterBridge target={recenterCmd} />

              {hasRealFix && (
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
                places={places}
                selectedPlaceId={selectedPlace?.id}
                accentColor={categoryColorFor(selectedCategory)}
                onSelectPlace={handleSelectMarker}
              />
            </GoogleMapCanvas>
          </MyJpgMapsProvider>
        )}

        {/* Only TWO floating controls inside the Home preview map */}
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
          <Button
            variant="icon"
            onClick={() => void handleRecenter()}
            className="text-[#007AFF] dark:text-sky-400 backdrop-blur-sm"
            aria-label={isBengali ? 'বর্তমান অবস্থান' : 'Current location'}
            title={isBengali ? 'বর্তমান অবস্থান' : 'Current location'}
          >
            {isLocating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crosshair className="w-5 h-5" />}
          </Button>

          <Button
            variant="icon"
            active={showTraffic || mapLayer === 'satellite' || is3DEnabled}
            onClick={() => setIsLayersOpen(true)}
            className="backdrop-blur-sm"
            aria-label={isBengali ? 'ম্যাপ লেয়ার' : 'Map layers'}
            title={isBengali ? 'ম্যাপ লেয়ার' : 'Map layers'}
          >
            <Layers className="w-5 h-5" />
          </Button>
        </div>

        {/* Subtle loading indicator when switching categories */}
        {isPlacesLoading && (
          <div className="absolute top-3 left-3 z-10 w-8 h-8 rounded-full bg-white/90 dark:bg-[#0D1B35]/90 shadow-sm flex items-center justify-center animate-fade-in">
            <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
          </div>
        )}

        {/* Honest empty-state chip if no geocoded Workers or Jobs exist yet */}
        {showEmptyLocalHint && !selectedPlace && (
          <div className="absolute left-3 right-3 bottom-7 z-20 flex justify-center pointer-events-none animate-fade-up">
            <button
              type="button"
              onClick={() => navigate(selectedCategory === 'workers' ? 'workers' : 'jobs')}
              className="pointer-events-auto min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#0D1B35]/95 border border-slate-200/80 dark:border-white/10 shadow-sm text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer hover:bg-sky-50 dark:hover:bg-[#13284D] active:scale-[0.98] transition-all"
            >
              <span>
                {selectedCategory === 'workers'
                  ? isBengali
                    ? 'ম্যাপে কোনো পিন করা কর্মী নেই'
                    : 'No pinned workers nearby yet'
                  : isBengali
                  ? 'ম্যাপে কোনো পিন করা চাকরি নেই'
                  : 'No pinned job sites nearby yet'}
              </span>
              <span className="text-[#007AFF] dark:text-sky-400 font-semibold">
                {isBengali ? 'সব দেখুন' : 'View list'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#007AFF] dark:text-sky-400" />
            </button>
          </div>
        )}

        {/* Compact floating place preview when user taps a marker */}
        {selectedPlace && (!['food', 'shops'].includes(selectedCategory) || localPlaces.some(place => place.id === selectedPlace.id)) && (
          <div className="absolute left-3 right-3 bottom-7 z-20 rounded-2xl bg-white/95 dark:bg-[#0D1B35]/95 backdrop-blur-md border border-slate-200/90 dark:border-white/10 p-3 shadow-lg flex items-center gap-3 animate-fade-up">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{selectedPlace.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {selectedPlace.distanceText || selectedPlace.formattedAddress}
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleOpenPlaceDirections(selectedPlace)}
              className="min-h-[40px] px-3 shrink-0"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{isBengali ? 'পথ' : 'Directions'}</span>
            </Button>
          </div>
        )}
      </div>

      {/* Compact Current Location Information Row (52–60px height) */}
      <button
        type="button"
        onClick={() => setIsLocationSelectorOpen(true)}
        className="w-full min-h-[54px] max-h-[60px] rounded-xl bg-white dark:bg-[#0D1B35] border border-slate-200/80 dark:border-white/10 px-3.5 py-2 flex items-center gap-2.5 text-left hover:bg-sky-50/50 dark:hover:bg-[#13284D] active:scale-[0.99] transition-[transform,background-color,border-color] duration-150 cursor-pointer"
      >
        <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
          <MapPin className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-none">
              {isBengali ? 'বর্তমান অবস্থান' : 'Current location'}
            </span>
            {isSimulating && (
              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 leading-none">
                · Test Location
              </span>
            )}
          </div>
          <p className="text-sm font-medium text-slate-900 dark:text-white truncate leading-snug mt-0.5">
            {displayLocation}
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
      </button>

      {/* Compact Explore Full Map Button (44px height) */}
      <Button
        variant="primary"
        size="md"
        fullWidth
        onClick={handleOpenFullMap}
        className="h-11 rounded-xl"
      >
        <MapIcon className="w-4 h-4" />
        <span>{isBengali ? 'সম্পূর্ণ মানচিত্র দেখুন' : 'Explore Full Map'}</span>
        <ArrowRight className="w-4 h-4" />
      </Button>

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
    </div>
  );
};
