import {
  clampRouteFitZoom,
  computeAdaptiveRoutePadding,
  computePointsSpanMeters,
  initialLocationCamera
} from '../../utils/mapCamera';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMapCanvas,
  Pin,
  useMap,
  useMapsLibrary
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Navigation,
  Compass,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Crosshair,
  ShieldCheck,
  AlertCircle,
  X,
  Search,
  ArrowLeft,
  Car,
  Footprints,
  Bike,
  ChevronDown,
  ChevronUp,
  Smartphone,
  Info,
  Loader2,
  ExternalLink,
  Route as RouteIcon,
  Building2,
  Milestone,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  Share2,
  RotateCw,
  Layers,
  Eye,
  WifiOff,
  CheckCircle2
} from 'lucide-react';
import { useLocation } from '../../context/LocationContext';
import { useNav } from '../../context/NavigationContext';
import { JALPAIGURI_SERVICE_REGION } from '../../data/jalpaiguriLocalities';
import apiClient, {
  ApiClientError,
  AutocompletePredictionItem,
  GooglePlaceNewResult,
  JourneyPreviewStop,
  NearbyPoiSummary,
  ReverseGeocodeResponse,
  RouteStepSummary
} from '../../services/apiClient';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  MyJpgMapsProvider,
  RoutePolylineOverlay,
  decodePolyline,
  formatRouteDistance,
  formatRouteDuration,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';
import { StreetExplorerTarget, StreetViewExplorerModal } from './StreetViewExplorerModal';

interface LiveJalpaiguriMapProps {
  className?: string;
  height?: number;
  showDetails?: boolean;
  searchQuery?: string;
}

type TravelMode = 'DRIVE' | 'TWO_WHEELER' | 'WALK' | 'BICYCLE';
type MapViewMode = 'standard' | 'satellite' | '3d';

interface SavedPlaceEntry {
  id: string;
  name: string;
  address: string;
  category: string;
  lat: number;
  lng: number;
  savedAt: number;
}

interface RouteOptionSummary {
  description: string;
  distanceMeters: number;
  durationText: string;
  encodedPolyline: string;
  points: Array<{ lat: number; lng: number }>;
  steps: RouteStepSummary[];
}

const SAVED_PLACES_STORAGE_KEY = 'myjpg_saved_places_v1';
const CACHED_ROUTES_STORAGE_KEY = 'myjpg_cached_routes_v1';

interface DestinationPoint {
  placeId?: string;
  name: string;
  address?: string;
  category?: string;
  lat: number;
  lng: number;
}

interface InspectedPoint {
  kind: 'poi' | 'road' | 'locality' | 'coordinate';
  title: string;
  category: string;
  formattedAddress: string;
  road: string;
  locality: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  placeId?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  nearbyPlaces: NearbyPoiSummary[];
  landmarks: Array<{ name: string; description?: string; distanceMeters?: number; placeId?: string }>;
  source: string;
  isLoading?: boolean;
  error?: string | null;
}

interface CameraCommand {
  id: number;
  type: 'pan' | 'bounds' | 'zoomIn' | 'zoomOut' | 'rotate3d';
  center?: { lat: number; lng: number };
  zoom?: number;
  tilt?: number;
  heading?: number;
  points?: Array<{ lat: number; lng: number }>;
}

function createSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `myjpg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((aLat * Math.PI) / 180) *
      Math.cos((bLat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function formatDistanceFromKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

function friendlyMapError(error: unknown, fallback = 'Place lookup is temporarily unavailable. Please retry.') {
  const message = error instanceof Error ? error.message : String(error || '');
  if (/quota|rate limit|429/i.test(message)) return 'Map search is busy right now. Please retry shortly.';
  if (/offline|network|fetch|timeout|temporarily unavailable|server|502|503/i.test(message)) return 'Map lookup is temporarily unavailable. Please retry.';
  if (/not found|no named address|address unavailable|zero results/i.test(message)) return 'No verified place name was found here. Try selecting a nearby road or landmark.';
  return fallback;
}

function extractAddressComponent(components: any[] | undefined, type: string): string {
  if (!Array.isArray(components)) return '';
  const match = components.find((c: any) => Array.isArray(c.types) && c.types.includes(type));
  return match?.longText || match?.shortText || '';
}

const MapCameraController: React.FC<{
  command: CameraCommand | null;
  viewMode: MapViewMode;
}> = ({ command, viewMode }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (viewMode === '3d') {
      map.setTilt(58);
      map.setHeading((map.getHeading() ?? 0) || 25);
      const z = map.getZoom() ?? 15;
      if (z < 17) map.setZoom(17.2);
    } else {
      map.setTilt(0);
      map.setHeading(0);
    }
  }, [map, viewMode]);

  useEffect(() => {
    if (!map || !command) return;
    let rafId1 = 0;
    let rafId2 = 0;
    let idleListener: google.maps.MapsEventListener | null = null;
    let cancelled = false;

    if (command.type === 'pan' && command.center) {
      map.panTo(command.center);
      if (typeof command.zoom === 'number') {
        map.setZoom(command.zoom);
      }
      if (typeof command.tilt === 'number') {
        map.setTilt(command.tilt);
      }
      if (typeof command.heading === 'number') {
        map.setHeading(command.heading);
      }
    } else if (command.type === 'bounds' && command.points && command.points.length >= 2) {
      if (typeof google !== 'undefined' && google.maps?.LatLngBounds) {
        const pts = command.points.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
        if (pts.length >= 2) {
          const spanMeters = computePointsSpanMeters(pts);
          rafId1 = window.requestAnimationFrame(() => {
            rafId2 = window.requestAnimationFrame(() => {
              if (cancelled) return;
              try {
                google.maps.event.trigger(map, 'resize');
                const rect = map.getDiv()?.getBoundingClientRect();
                const padding = computeAdaptiveRoutePadding(rect?.width || 360, rect?.height || 320);
                const bounds = new google.maps.LatLngBounds();
                pts.forEach((pt) => bounds.extend(pt));

                idleListener = google.maps.event.addListenerOnce(map, 'idle', () => {
                  if (cancelled) return;
                  const settled = map.getZoom();
                  const target = clampRouteFitZoom(settled, spanMeters);
                  if (target !== null && settled !== target) {
                    map.setZoom(target);
                  }
                  if (viewMode === '3d') {
                    map.setTilt(58);
                  }
                });

                map.fitBounds(bounds, padding);
              } catch {
                // ignore transient unmounted map errors
              }
            });
          });
        }
      }
    } else if (command.type === 'zoomIn') {
      const current = map.getZoom() ?? 14;
      map.setZoom(Math.min(current + 1, 20));
    } else if (command.type === 'zoomOut') {
      const current = map.getZoom() ?? 14;
      map.setZoom(Math.max(current - 1, 3));
    } else if (command.type === 'rotate3d') {
      const currHeading = map.getHeading() ?? 0;
      map.setHeading((currHeading + 45) % 360);
      map.setTilt(60);
    }

    return () => {
      cancelled = true;
      if (rafId1) window.cancelAnimationFrame(rafId1);
      if (rafId2) window.cancelAnimationFrame(rafId2);
      idleListener?.remove();
    };
  }, [map, command, viewMode]);

  return null;
};

const RoutesLibraryBridge: React.FC<{
  onReady: (lib: google.maps.RoutesLibrary | null) => void;
}> = ({ onReady }) => {
  const routesLib = useMapsLibrary('routes');
  useEffect(() => {
    onReady(routesLib ?? null);
  }, [routesLib, onReady]);
  return null;
};

const GpsAccuracyOverlay: React.FC<{ lat: number; lng: number; accuracy?: number }> = ({ lat, lng, accuracy }) => {
  const map = useMap();
  const maps = useMapsLibrary('maps');
  useEffect(() => {
    if (!map || !maps || !Number.isFinite(accuracy) || accuracy! <= 0) return;
    const circle = new maps.Circle({ map, center: { lat, lng }, radius: accuracy,
      fillColor: '#007AFF', fillOpacity: 0.12, strokeColor: '#007AFF', strokeOpacity: 0.4, strokeWeight: 1, clickable: false });
    return () => circle.setMap(null);
  }, [map, maps, lat, lng, accuracy]);
  return null;
};

const RemoteTrajectoryOverlay: React.FC<{
  show: boolean;
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
}> = ({ show, from, to }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const lineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || !mapsLib) return;
    if (lineRef.current) {
      lineRef.current.setMap(null);
      lineRef.current = null;
    }
    if (!show) return;

    const poly = new mapsLib.Polyline({
      path: [from, to],
      map,
      geodesic: true,
      strokeOpacity: 0,
      strokeWeight: 2.5,
      icons: [
        {
          icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.8, scale: 3, strokeColor: '#059669' },
          offset: '0',
          repeat: '14px'
        }
      ]
    });
    lineRef.current = poly;

    return () => {
      poly.setMap(null);
      lineRef.current = null;
    };
  }, [map, mapsLib, show, from.lat, from.lng, to.lat, to.lng]);

  return null;
};

export const LiveJalpaiguriMap: React.FC<LiveJalpaiguriMapProps> = ({
  className = '',
  height = 220,
  showDetails = true,
  searchQuery = ''
}) => {
  const {
    location,
    verifiedGpsLocation,
    isSimulating,
    returnToRealGps,
    isWithinServiceRegion,
    distanceToServiceRegionKm,
    setManualLocation
  } = useLocation();
  const { navigate } = useNav();
  const { apiKey, isLoading: isKeyLoading } = useGoogleMapsApiKey();

  const activeLocation = isSimulating ? location : verifiedGpsLocation;
  const safeLat = activeLocation?.lat ?? 0;
  const safeLng = activeLocation?.lng ?? 0;
  const safeName = activeLocation?.name || 'Your location';
  const safeLocalityParts = [activeLocation?.road, activeLocation?.locality, activeLocation?.city]
    .map((p) => (p || '').trim())
    .filter((p, idx, arr) => Boolean(p) && arr.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === idx);
  const safeLocality = safeLocalityParts.length > 0 ? safeLocalityParts.slice(0, 2).join(', ') : 'Current location';
  const [sheetState, setSheetState] = useState<'collapsed' | 'half' | 'expanded'>('half');
  const cycleSheet = useCallback(() => {
    setSheetState((prev) => (prev === 'collapsed' ? 'half' : prev === 'half' ? 'expanded' : 'half'));
  }, []);
  const sheetMaxHeight =
    sheetState === 'collapsed' ? 'max-h-[104px]' : sheetState === 'expanded' ? 'max-h-[72dvh]' : 'max-h-[46dvh]';

  const [activeView, setActiveView] = useState<'user' | 'jalpaiguri' | 'both'>('user');
  const [mapViewMode, setMapViewMode] = useState<MapViewMode>('standard');
  const [languageCode, setLanguageCode] = useState<'en' | 'bn'>('en');
  const [isLocating, setIsLocating] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [fullscreenSearch, setFullscreenSearch] = useState(searchQuery || '');
  const [autocompleteSuggestions, setAutocompleteSuggestions] = useState<AutocompletePredictionItem[]>([]);
  const [isAutocompleting, setIsAutocompleting] = useState(false);
  const [searchResults, setSearchResults] = useState<GooglePlaceNewResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [searchTargetMode, setSearchTargetMode] = useState<'destination' | 'origin'>('destination');
  const [originPoint, setOriginPoint] = useState<DestinationPoint | null>(null);
  const [destination, setDestination] = useState<DestinationPoint | null>(null);
  const [travelMode, setTravelMode] = useState<TravelMode>('DRIVE');
  const [routeAlternatives, setRouteAlternatives] = useState<RouteOptionSummary[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [routePath, setRoutePath] = useState<Array<{ lat: number; lng: number }>>([]);
  const [encodedRoutePolyline, setEncodedRoutePolyline] = useState('');
  const [routeDescription, setRouteDescription] = useState('');
  const [routeDistanceText, setRouteDistanceText] = useState('');
  const [routeDurationText, setRouteDurationText] = useState('');
  const [routeSteps, setRouteSteps] = useState<RouteStepSummary[]>([]);
  const [alongRoutePlaces, setAlongRoutePlaces] = useState<GooglePlaceNewResult[]>([]);
  const [isLoadingAlongRoute, setIsLoadingAlongRoute] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeUsingOfflineCache, setRouteUsingOfflineCache] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [routeFitSeq, setRouteFitSeq] = useState(0);

  const [streetExplorerTarget, setStreetExplorerTarget] = useState<StreetExplorerTarget | null>(null);
  const [journeyStops, setJourneyStops] = useState<JourneyPreviewStop[]>([]);
  const [isLoadingJourneyPreview, setIsLoadingJourneyPreview] = useState(false);
  const [showJourneyTimeline, setShowJourneyTimeline] = useState(false);

  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceEntry[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_PLACES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const [openInfoTarget, setOpenInfoTarget] = useState<'user' | 'origin' | 'hub' | 'dest' | 'clicked' | string | null>(null);
  const [inspectedPoint, setInspectedPoint] = useState<InspectedPoint | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const cmdSeqRef = useRef(0);

  // Caching & Cancellation Refs
  const tapCacheRef = useRef<Map<string, ReverseGeocodeResponse>>(new Map());
  const tapAbortRef = useRef<AbortController | null>(null);
  const autocompleteAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const routeAbortRef = useRef<AbortController | null>(null);
  const sessionTokenRef = useRef<string>(createSessionToken());
  const suppressNextAutocompleteRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const routesLibRef = useRef<google.maps.RoutesLibrary | null>(null);

  const hasNativeMapBridge =
    typeof window !== 'undefined' && typeof (window as any).AndroidGoogleAuth?.openNativeMap === 'function';

  useEffect(() => {
    return () => {
      tapAbortRef.current?.abort();
      autocompleteAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      routeAbortRef.current?.abort();
    };
  }, []);

  const issueCamera = useCallback((cmd: Omit<CameraCommand, 'id'>) => {
    cmdSeqRef.current += 1;
    setCameraCommand({ ...cmd, id: cmdSeqRef.current });
  }, []);
  const centeredLocationKey = useRef<string | null>(null);
  useEffect(() => {
    const camera = initialLocationCamera(activeLocation, centeredLocationKey.current);
    if (!camera) return;
    centeredLocationKey.current = camera.key;
    issueCamera({ type: 'pan', center: camera.center, zoom: camera.zoom });
  }, [activeLocation?.lat, activeLocation?.lng, activeLocation?.locationSource, issueCamera]);


  const activeOrigin = useMemo(
    () =>
      originPoint ?? {
        name: safeLocality,
        lat: safeLat,
        lng: safeLng
      },
    [originPoint, safeLocality, safeLat, safeLng]
  );

  const applySelectedRouteOption = useCallback(
    async (option: RouteOptionSummary, dest: DestinationPoint, controller?: AbortController) => {
      setRoutePath(option.points);
      setEncodedRoutePolyline(option.encodedPolyline);
      setRouteDescription(option.description);
      setRouteDistanceText(formatRouteDistance(option.distanceMeters));
      setRouteDurationText(option.durationText);
      setRouteSteps(option.steps);
      setJourneyStops([]);
      setShowJourneyTimeline(false);

      if (!option.encodedPolyline) return;
      setIsLoadingAlongRoute(true);
      try {
        const alongRes = await apiClient.searchPlacesAlongRoute(
          {
            encodedPolyline: option.encodedPolyline,
            textQuery: 'hospital school temple bank pharmacy market restaurant',
            origin: { lat: activeOrigin.lat, lng: activeOrigin.lng },
            maxResultCount: 8,
            languageCode
          },
          { signal: controller?.signal }
        );
        const filtered = (alongRes.places || []).filter(
          (p) => p.location && (!dest.placeId || p.id !== dest.placeId)
        );
        setAlongRoutePlaces(filtered);
      } catch (alongErr: any) {
        if (alongErr?.status !== 499) {
          console.warn('Places along route unavailable:', alongErr?.message);
        }
      } finally {
        setIsLoadingAlongRoute(false);
      }
    },
    [activeOrigin.lat, activeOrigin.lng, languageCode]
  );

  useEffect(() => {
    if (destination) {
      setRouteFitSeq((seq) => seq + 1);
    }
  }, [isFullscreen, destination]);

  const computeRoutesViaSdkFallback = useCallback(
    async (
      startPt: { lat: number; lng: number },
      destPt: { lat: number; lng: number },
      mode: TravelMode
    ): Promise<RouteOptionSummary[]> => {
      const routesLib = routesLibRef.current;
      if (!routesLib?.Route?.computeRoutes) return [];

      const sdkMode: google.maps.TravelModeString =
        mode === 'WALK'
          ? 'WALKING'
          : mode === 'BICYCLE'
          ? 'BICYCLING'
          : mode === 'TWO_WHEELER'
          ? 'TWO_WHEELER'
          : 'DRIVING';

      const response = await routesLib.Route.computeRoutes({
        origin: { lat: startPt.lat, lng: startPt.lng },
        destination: { lat: destPt.lat, lng: destPt.lng },
        travelMode: sdkMode,
        computeAlternativeRoutes: true,
        fields: ['path', 'distanceMeters', 'durationMillis', 'localizedValues', 'legs']
      });

      const sdkRoutes = response?.routes || [];
      return sdkRoutes
        .map((r, idx): RouteOptionSummary | null => {
          const rawPath = r.path || [];
          const pts = rawPath
            .map((p: any) => ({
              lat: typeof p?.lat === 'function' ? p.lat() : Number(p?.lat),
              lng: typeof p?.lng === 'function' ? p.lng() : Number(p?.lng)
            }))
            .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

          if (pts.length < 2) return null;

          const secs =
            typeof r.durationMillis === 'number' && Number.isFinite(r.durationMillis)
              ? `${Math.max(1, Math.round(r.durationMillis / 1000))}s`
              : '';
          const steps: RouteStepSummary[] = (r.legs?.[0]?.steps || []).map((st) => ({
            distanceMeters: st.distanceMeters,
            navigationInstruction: {
              maneuver: st.maneuver || undefined,
              instructions: st.instructions || undefined
            }
          }));

          return {
            description: r.description || `Route ${idx + 1}`,
            distanceMeters: r.distanceMeters || 0,
            durationText: r.localizedValues?.duration || formatRouteDuration(secs),
            encodedPolyline: '',
            points: pts,
            steps
          };
        })
        .filter((item): item is RouteOptionSummary => item !== null);
    },
    []
  );

  const fetchRouteToDestination = useCallback(
    async (dest: DestinationPoint, mode: TravelMode, customOrigin?: DestinationPoint | null) => {
      const startPt = customOrigin === undefined ? (originPoint ?? { name: safeLocality, lat: safeLat, lng: safeLng }) : (customOrigin ?? { name: safeLocality, lat: safeLat, lng: safeLng });
      routeAbortRef.current?.abort();
      const controller = new AbortController();
      routeAbortRef.current = controller;

      setIsRouting(true);
      setRouteError(null);
      setRouteUsingOfflineCache(false);
      setAlongRoutePlaces([]);
      setJourneyStops([]);
      setShowJourneyTimeline(false);

      const cacheKey = `${startPt.lat.toFixed(4)},${startPt.lng.toFixed(4)}->${dest.lat.toFixed(4)},${dest.lng.toFixed(4)}:${mode}`;

      try {
        let options: RouteOptionSummary[] = [];
        let primaryErr: unknown = null;

        try {
          const res = await apiClient.calculateRoute(
            {
              origin: { lat: startPt.lat, lng: startPt.lng },
              destination: { lat: dest.lat, lng: dest.lng },
              travelMode: mode,
              computeAlternativeRoutes: true,
              languageCode
            },
            { signal: controller.signal }
          );

          options = (res.routes || [])
            .filter((r) => Boolean(r?.polyline?.encodedPolyline))
            .map((r, idx) => ({
              description: r.description || `Route ${idx + 1}`,
              distanceMeters: r.distanceMeters || 0,
              durationText: formatRouteDuration(r.duration),
              encodedPolyline: r.polyline?.encodedPolyline || '',
              points: decodePolyline(r.polyline?.encodedPolyline || ''),
              steps: r.legs?.[0]?.steps || []
            }));
        } catch (apiErr: any) {
          if (controller.signal.aborted || (apiErr instanceof ApiClientError && apiErr.status === 499)) return;
          primaryErr = apiErr;
        }

        if (options.length === 0 && !controller.signal.aborted) {
          try {
            options = await computeRoutesViaSdkFallback(startPt, dest, mode);
          } catch (sdkErr) {
            if (!primaryErr) primaryErr = sdkErr;
          }
        }

        if (controller.signal.aborted) return;

        if (options.length === 0) {
          if (primaryErr) throw primaryErr;
          setRouteAlternatives([]);
          setSelectedRouteIndex(0);
          setRoutePath([]);
          setEncodedRoutePolyline('');
          setRouteDescription('');
          setRouteDistanceText('');
          setRouteDurationText('');
          setRouteSteps([]);
          setRouteError('No route found between start and destination.');
          return;
        }

        setRouteAlternatives(options);
        setSelectedRouteIndex(0);
        setOpenInfoTarget('dest');
        setRouteFitSeq((seq) => seq + 1);

        // Save lightweight route steps & summary for offline access (no map imagery stored)
        try {
          const existing = JSON.parse(localStorage.getItem(CACHED_ROUTES_STORAGE_KEY) || '{}');
          existing[cacheKey] = {
            originName: startPt.name,
            destinationName: dest.name,
            option: options[0],
            savedAt: Date.now()
          };
          localStorage.setItem(CACHED_ROUTES_STORAGE_KEY, JSON.stringify(existing));
        } catch {
          // ignore quota errors
        }

        await applySelectedRouteOption(options[0], dest, controller);
      } catch (err: any) {
        if (controller.signal.aborted || (err instanceof ApiClientError && err.status === 499)) return;
        console.error('Google Routes compute failed:', err);

        // Try cached offline route metadata/steps if network failed
        try {
          const existing = JSON.parse(localStorage.getItem(CACHED_ROUTES_STORAGE_KEY) || '{}');
          const cached = existing[cacheKey];
          if (cached?.option) {
            setRouteAlternatives([cached.option]);
            setSelectedRouteIndex(0);
            setRoutePath(cached.option.points || []);
            setEncodedRoutePolyline(cached.option.encodedPolyline || '');
            setRouteDescription(cached.option.description || '');
            setRouteDistanceText(formatRouteDistance(cached.option.distanceMeters));
            setRouteDurationText(cached.option.durationText || '');
            setRouteSteps(cached.option.steps || []);
            setRouteUsingOfflineCache(true);
            setRouteError(null);
            setRouteFitSeq((seq) => seq + 1);
            return;
          }
        } catch {
          // ignore
        }

        setRouteAlternatives([]);
        setRoutePath([]);
        setEncodedRoutePolyline('');
        setRouteDescription('');
        setRouteSteps([]);
        setRouteError(err?.message || 'Unable to compute Google Maps route right now.');
      } finally {
        if (routeAbortRef.current === controller) {
          setIsRouting(false);
        }
      }
    },
    [applySelectedRouteOption, computeRoutesViaSdkFallback, languageCode, originPoint, safeLat, safeLng, safeLocality]
  );

  const selectDestination = useCallback(
    async (dest: DestinationPoint, mode: TravelMode = travelMode) => {
      setInspectedPoint(null);
      setSearchTargetMode('destination');
      setDestination(dest);
      setSearchResults([]);
      setAutocompleteSuggestions([]);
      setOpenInfoTarget('dest');
      setRouteFitSeq((seq) => seq + 1);
      issueCamera({
        type: 'bounds',
        points: [
          { lat: activeOrigin.lat, lng: activeOrigin.lng },
          { lat: dest.lat, lng: dest.lng }
        ]
      });
      await fetchRouteToDestination(dest, mode);
    },
    [activeOrigin.lat, activeOrigin.lng, fetchRouteToDestination, issueCamera, travelMode]
  );

  const selectOrigin = useCallback(
    async (origin: DestinationPoint) => {
      setInspectedPoint(null);
      setSearchTargetMode('destination');
      setOriginPoint(origin);
      setSearchResults([]);
      setAutocompleteSuggestions([]);
      setRouteFitSeq((seq) => seq + 1);

      if (destination) {
        setOpenInfoTarget('dest');
        issueCamera({
          type: 'bounds',
          points: [
            { lat: origin.lat, lng: origin.lng },
            { lat: destination.lat, lng: destination.lng }
          ]
        });
        await fetchRouteToDestination(destination, travelMode, origin);
      } else {
        setOpenInfoTarget('origin');
        issueCamera({
          type: 'pan',
          center: { lat: origin.lat, lng: origin.lng },
          zoom: 17.5,
          tilt: mapViewMode === '3d' ? 58 : 0
        });
        setActionFeedback(`Start set to ${origin.name} — choose a destination`);
        setTimeout(() => setActionFeedback(null), 2600);
      }
    },
    [destination, fetchRouteToDestination, issueCamera, mapViewMode, travelMode]
  );

  const handleSwapOriginAndDestination = useCallback(() => {
    if (!destination) return;
    setInspectedPoint(null);
    const prevOrigin: DestinationPoint = originPoint ?? {
      name: safeLocality,
      lat: safeLat,
      lng: safeLng
    };
    const nextOrigin = destination;
    const nextDest = prevOrigin;
    setOriginPoint(nextOrigin);
    setDestination(nextDest);
    setRouteFitSeq((seq) => seq + 1);
    void fetchRouteToDestination(nextDest, travelMode, nextOrigin);
  }, [destination, fetchRouteToDestination, originPoint, safeLat, safeLng, safeLocality, travelMode]);

  const handleToggleSavePlace = useCallback((place: { id: string; name: string; address: string; category: string; lat: number; lng: number }) => {
    setSavedPlaces((prev) => {
      const exists = prev.some((p) => p.id === place.id || (Math.abs(p.lat - place.lat) < 0.0002 && Math.abs(p.lng - place.lng) < 0.0002));
      const next = exists
        ? prev.filter((p) => p.id !== place.id && !(Math.abs(p.lat - place.lat) < 0.0002 && Math.abs(p.lng - place.lng) < 0.0002))
        : [{ ...place, savedAt: Date.now() }, ...prev.slice(0, 29)];
      try {
        localStorage.setItem(SAVED_PLACES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      setActionFeedback(exists ? `Removed "${place.name}" from saved places` : `Saved "${place.name}"`);
      setTimeout(() => setActionFeedback(null), 2600);
      return next;
    });
  }, []);

  const handleSharePlace = useCallback(async (title: string, address: string, lat: number, lng: number) => {
    const shareText = `${title}${address ? `\n${address}` : ''}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title, text: shareText });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        setActionFeedback('Location details copied to clipboard');
        setTimeout(() => setActionFeedback(null), 2600);
      }
    } catch {
      // User cancelled share dialog
    }
  }, []);

  const handlePreviewJourney = useCallback(async () => {
    if (!encodedRoutePolyline || !destination) return;
    setIsLoadingJourneyPreview(true);
    setShowJourneyTimeline(true);
    try {
      const res = await apiClient.getJourneyStreetPreview({
        encodedPolyline: encodedRoutePolyline,
        originName: activeOrigin.name,
        destinationName: destination.name,
        maxStops: 8
      });

      let finalStops = res.stops || [];

      // If server metadata key restricts Street View Static API, probe stops authentically via loaded Google Maps JS StreetViewService
      if (res.metadataDenied && typeof google !== 'undefined' && google.maps?.StreetViewService && finalStops.length > 0) {
        const sv = new google.maps.StreetViewService();
        finalStops = await Promise.all(
          finalStops.map(
            (stop) =>
              new Promise<JourneyPreviewStop>((resolve) => {
                sv.getPanorama(
                  {
                    location: { lat: stop.lat, lng: stop.lng },
                    radius: 65,
                    source: google.maps.StreetViewSource.OUTDOOR
                  },
                  (data, st) => {
                    if (st === google.maps.StreetViewStatus.OK && data?.location?.latLng) {
                      resolve({
                        ...stop,
                        panoLat: data.location.latLng.lat(),
                        panoLng: data.location.latLng.lng(),
                        panoId: data.location.pano || null,
                        streetViewAvailable: true,
                        copyright: data.copyright || '© Google'
                      });
                    } else {
                      resolve(stop);
                    }
                  }
                );
              })
          )
        );
      }

      setJourneyStops(finalStops);
      const firstCovered = finalStops.find((s) => s.streetViewAvailable);
      if (firstCovered) {
        setStreetExplorerTarget({
          title: firstCovered.label,
          subtitle: `${(firstCovered.distanceFromStartMeters / 1000).toFixed(1)} km • Route Preview`,
          lat: firstCovered.panoLat ?? firstCovered.lat,
          lng: firstCovered.panoLng ?? firstCovered.lng,
          panoId: firstCovered.panoId,
          heading: firstCovered.headingDegrees
        });
      }
    } catch (err: any) {
      setActionFeedback(err?.message || 'Unable to check route Street View coverage');
      setTimeout(() => setActionFeedback(null), 3000);
    } finally {
      setIsLoadingJourneyPreview(false);
    }
  }, [activeOrigin.name, destination, encodedRoutePolyline]);

  const inspectPlaceById = useCallback(
    async (placeId: string, opts?: { sessionToken?: string; fallbackName?: string }) => {
      tapAbortRef.current?.abort();
      const controller = new AbortController();
      tapAbortRef.current = controller;

      setInspectedPoint((prev) => ({
        kind: 'poi',
        title: opts?.fallbackName || 'Identifying place...',
        category: 'Loading Place Details',
        formattedAddress: 'Fetching verified address...',
        road: prev?.road || '',
        locality: prev?.locality || '',
        city: '',
        pincode: '',
        lat: prev?.lat ?? safeLat,
        lng: prev?.lng ?? safeLng,
        placeId,
        nearbyPlaces: prev?.nearbyPlaces || [],
        landmarks: prev?.landmarks || [],
        source: 'places-details',
        isLoading: true,
        error: null
      }));

      try {
        const detail = await apiClient.getPlaceDetails(placeId, {
          sessionToken: opts?.sessionToken,
          language: languageCode,
          signal: controller.signal
        });
        if (opts?.sessionToken) {
          sessionTokenRef.current = createSessionToken();
        }

        const lat = detail?.location?.latitude;
        const lng = detail?.location?.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('Google returned no coordinates for this place.');
        if (controller.signal.aborted) return;
        const road = extractAddressComponent(detail?.addressComponents, 'route');
        const sublocality =
          extractAddressComponent(detail?.addressComponents, 'sublocality_level_1') ||
          extractAddressComponent(detail?.addressComponents, 'neighborhood');
        const city = extractAddressComponent(detail?.addressComponents, 'locality');
        const pincode = extractAddressComponent(detail?.addressComponents, 'postal_code');
        const title = detail?.displayName?.text || opts?.fallbackName || 'Selected Place';
        const category = detail?.primaryTypeDisplayName?.text || 'Point of Interest';
        const formattedAddress =
          detail?.formattedAddress || detail?.shortFormattedAddress || '';

        setInspectedPoint({
          kind: 'poi',
          title,
          category,
          formattedAddress,
          road,
          locality: sublocality || city,
          city,
          pincode,
          lat,
          lng,
          placeId: detail?.id || placeId,
          rating: detail?.rating,
          userRatingCount: detail?.userRatingCount,
          googleMapsUri: detail?.googleMapsUri,
          nearbyPlaces: [],
          landmarks: [],
          source: 'places-details',
          isLoading: false,
          error: null
        });
        setOpenInfoTarget('clicked');
        issueCamera({
          type: 'pan',
          center: { lat, lng },
          zoom: mapViewMode === '3d' ? 17.5 : 16,
          tilt: mapViewMode === '3d' ? 58 : 0
        });
      } catch (err: any) {
        if (controller.signal.aborted || (err instanceof ApiClientError && err.status === 499)) return;
        setInspectedPoint((prev) =>
          prev
            ? {
                ...prev,
                isLoading: false,
                error: friendlyMapError(err, 'Unable to load place details.')
              }
            : null
        );
      }
    },
    [issueCamera, languageCode, mapViewMode, safeLat, safeLng]
  );

  // Debounced Places API (New) Autocomplete
  useEffect(() => {
    const trimmed = fullscreenSearch.trim();
    if (suppressNextAutocompleteRef.current) {
      suppressNextAutocompleteRef.current = false;
      return;
    }
    if (trimmed.length < 2) {
      setAutocompleteSuggestions([]);
      setIsAutocompleting(false);
      return;
    }

    const timer = setTimeout(async () => {
      autocompleteAbortRef.current?.abort();
      const controller = new AbortController();
      autocompleteAbortRef.current = controller;
      setIsAutocompleting(true);
      setSearchError(null);

      try {
        const res = await apiClient.autocomplete(
          {
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            languageCode,
            restrictToJalpaiguri: false,
            origin: { lat: safeLat, lng: safeLng }
          },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setAutocompleteSuggestions(res.suggestions || []);
      } catch (err: any) {
        if (controller.signal.aborted || (err instanceof ApiClientError && err.status === 499)) return;
        setSearchError(friendlyMapError(err, 'Place search is temporarily unavailable.'));
        setAutocompleteSuggestions([]);
      } finally {
        setIsAutocompleting(false);
      }
    }, 300);

    return () => { clearTimeout(timer); autocompleteAbortRef.current?.abort(); };
  }, [fullscreenSearch, isFullscreen, languageCode, safeLat, safeLng]);

  const handleSelectPrediction = async (prediction: AutocompletePredictionItem) => {
    const pred = prediction.placePrediction;
    if (!pred?.placeId) return;

    const label = pred.structuredFormat?.mainText?.text || pred.text?.text || '';
    suppressNextAutocompleteRef.current = true;
    setFullscreenSearch(label);
    setAutocompleteSuggestions([]);
    setSearchResults([]);
    setSearchError(null);

    tapAbortRef.current?.abort();
    const controller = new AbortController();
    tapAbortRef.current = controller;
    try {
      const detail = await apiClient.getPlaceDetails(pred.placeId, {
        sessionToken: sessionTokenRef.current, language: languageCode, signal: controller.signal
      });
      if (controller.signal.aborted) return;
      sessionTokenRef.current = createSessionToken();

      if (detail?.location) {
        const lat = detail.location.latitude;
        const lng = detail.location.longitude;
        const road = extractAddressComponent(detail.addressComponents, 'route');
        const sublocality =
          extractAddressComponent(detail.addressComponents, 'sublocality_level_1') ||
          extractAddressComponent(detail.addressComponents, 'neighborhood');
        const city = extractAddressComponent(detail.addressComponents, 'locality');
        const pincode = extractAddressComponent(detail.addressComponents, 'postal_code');
        const title = detail.displayName?.text || label;
        const category = detail.primaryTypeDisplayName?.text || 'Selected Place';
        const formattedAddress = detail.formattedAddress || detail.shortFormattedAddress || '';

        const pickedPoint: DestinationPoint = {
          placeId: detail.id || pred.placeId,
          name: title,
          address: detail.shortFormattedAddress || formattedAddress,
          category,
          lat,
          lng
        };

        if (searchTargetMode === 'origin') {
          suppressNextAutocompleteRef.current = true;
          setFullscreenSearch('');
          await selectOrigin(pickedPoint);
        } else {
          await selectDestination(pickedPoint);
        }
      }
    } catch (err: any) {
      if (controller.signal.aborted) return;
      setSearchError(friendlyMapError(err, 'Unable to load details for selected place.'));
    }
  };

  const performSearch = useCallback(
    async (queryText: string) => {
      const q = queryText.trim();
      if (!q) return;
      autocompleteAbortRef.current?.abort();
      setAutocompleteSuggestions([]);
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await apiClient.searchPlaces({
          textQuery: q,
          lat: safeLat,
          lng: safeLng,
          radiusMeters: 8000,
          maxResultCount: 8,
          languageCode,
          restrictToJalpaiguri: false
        }, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const list = res.places || [];
        if (list.length === 0) {
          setSearchError(`No places found for "${q}". Try adding a nearby road or area name.`);
          setSearchResults([]);
          return;
        }
        setSearchResults(list);
        // A text query may match several nearby places. Keep the choices visible
        // so the user can choose the correct destination instead of routing to
        // an arbitrary first result. A single result can be selected directly.
        const first = list.length === 1 ? list[0] : null;
        if (first?.location) {
          const picked: DestinationPoint = {
            placeId: first.id,
            name: first.displayName?.text || q,
            address: first.shortFormattedAddress || first.formattedAddress,
            category: first.primaryTypeDisplayName?.text || 'Place',
            lat: first.location.latitude,
            lng: first.location.longitude
          };
          if (searchTargetMode === 'origin') {
            suppressNextAutocompleteRef.current = true;
            setFullscreenSearch('');
            await selectOrigin(picked);
          } else {
            await selectDestination(picked);
          }
        }
      } catch (err: any) {
        if (controller.signal.aborted) return;
        console.error('Places Text Search failed:', err);
        setSearchError(friendlyMapError(err, 'Place search is temporarily unavailable.'));
      } finally {
        if (!controller.signal.aborted) setIsSearching(false);
      }
    },
    [languageCode, searchTargetMode, selectDestination, selectOrigin, safeLat, safeLng]
  );

  useEffect(() => {
    if (searchQuery && searchQuery.trim()) {
      suppressNextAutocompleteRef.current = true;
      setFullscreenSearch(searchQuery);
      void performSearch(searchQuery);
    }
  }, [searchQuery, performSearch]);

  const handleTravelModeChange = (mode: TravelMode) => {
    setTravelMode(mode);
    if (destination) {
      void fetchRouteToDestination(destination, mode);
    }
  };

  const applyReverseGeocodeToState = useCallback((res: ReverseGeocodeResponse, lat: number, lng: number) => {
    setInspectedPoint({
      kind: res.kind || (res.primaryPlace ? 'poi' : res.road ? 'road' : 'locality'),
      title: res.title || res.primaryPlace?.name || res.road || res.locality || res.city || 'Selected location',
      category:
        res.category ||
        (res.primaryPlace ? res.primaryPlace.category || 'Point of Interest' : res.road ? 'Road / Street' : 'Area'),
      formattedAddress: res.name || '',
      road: res.road || '',
      locality: res.locality || '',
      city: res.city || '',
      pincode: res.pincode || '',
      lat: res.lat ?? lat,
      lng: res.lng ?? lng,
      placeId: res.placeId || res.primaryPlace?.placeId,
      rating: res.primaryPlace?.rating,
      userRatingCount: res.primaryPlace?.userRatingCount,
      googleMapsUri: res.primaryPlace?.googleMapsUri,
      nearbyPlaces: res.nearbyPlaces || [],
      landmarks: res.landmarks || [],
      source: res.source || 'google-geocoding',
      isLoading: false,
      error: null
    });
    setOpenInfoTarget('clicked');
  }, []);

  const handleMapClick = async (ev: {
    detail?: { latLng?: { lat: number; lng: number } | null; placeId?: string | null };
  }) => {
    const latLng = ev?.detail?.latLng;
    const clickedPlaceId = ev?.detail?.placeId || undefined;
    if (!latLng) return;

    if (clickedPlaceId) {
      await inspectPlaceById(clickedPlaceId);
      return;
    }
    const { lat, lng } = latLng;
    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}:${clickedPlaceId || ''}:${languageCode}`;
    tapAbortRef.current?.abort();
    const cached = tapCacheRef.current.get(cacheKey);
    if (cached) {
      applyReverseGeocodeToState(cached, lat, lng);
      return;
    }

    tapAbortRef.current?.abort();
    const controller = new AbortController();
    tapAbortRef.current = controller;

    // Immediate non-blocking loading feedback
    setInspectedPoint({
      kind: clickedPlaceId ? 'poi' : 'coordinate',
      title: clickedPlaceId ? 'Identifying place...' : 'Resolving street & nearby places...',
      category: 'Looking up location',
      formattedAddress: '',
      road: '',
      locality: '',
      city: '',
      pincode: '',
      lat,
      lng,
      placeId: clickedPlaceId,
      nearbyPlaces: [],
      landmarks: [],
      source: 'loading',
      isLoading: true,
      error: null
    });
    setOpenInfoTarget('clicked');

    try {
      const response = await apiClient.reverseGeocode(lat, lng, {
        placeId: clickedPlaceId,
        language: languageCode,
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      if (response.success) {
        tapCacheRef.current.set(cacheKey, response);
        applyReverseGeocodeToState(response, lat, lng);
      } else {
        setInspectedPoint((prev) =>
          prev
            ? {
                ...prev,
                title: 'Location not identified',
                category: 'Place lookup',
                isLoading: false,
                error: 'No verified place name was found here. Try selecting a nearby road or landmark.'
              }
            : null
        );
      }
    } catch (err: any) {
      if (controller.signal.aborted || (err instanceof ApiClientError && err.status === 499)) return;
      setInspectedPoint((prev) =>
        prev
          ? {
              ...prev,
              title: 'Selected point',
              category: '',
              isLoading: false,
              error: friendlyMapError(err, 'Unable to identify this location right now.')
            }
          : null
      );
    }
  };

  const handleCenterOnMe = async () => {
    setActiveView('user');
    setIsLocating(true);
    const result = await returnToRealGps();
    setIsLocating(false);
    if (!result.success) { setActionFeedback(result.error || 'Unable to obtain GPS. Please retry.'); return; }
    const targetLat = result?.location?.lat ?? safeLat;
    const targetLng = result?.location?.lng ?? safeLng;
    issueCamera({
      type: 'pan',
      center: { lat: targetLat, lng: targetLng },
      zoom: 17
    });
  };

  const handleCenterOnJalpaiguri = () => {
    setActiveView('jalpaiguri');
    issueCamera({
      type: 'pan',
      center: { lat: JALPAIGURI_SERVICE_REGION.lat, lng: JALPAIGURI_SERVICE_REGION.lng },
      zoom: 14
    });
  };

  const handleShowRouteOverview = () => {
    setActiveView('both');
    issueCamera({
      type: 'bounds',
      points: [
        { lat: safeLat, lng: safeLng },
        { lat: JALPAIGURI_SERVICE_REGION.lat, lng: JALPAIGURI_SERVICE_REGION.lng }
      ]
    });
  };

  const handleOpenNativeMap = () => {
    try {
      const payload = JSON.stringify({
        centerLat: inspectedPoint?.lat ?? destination?.lat ?? safeLat,
        centerLng: inspectedPoint?.lng ?? destination?.lng ?? safeLng,
        isSimulating,
        userLat: safeLat,
        userLng: safeLng,
        destinationLat: destination?.lat ?? inspectedPoint?.lat ?? null,
        destinationLng: destination?.lng ?? inspectedPoint?.lng ?? null,
        destinationName: destination?.name ?? inspectedPoint?.title ?? null,
        query: fullscreenSearch || ''
      });
      (window as any).AndroidGoogleAuth.openNativeMap(payload);
    } catch (e) {
      console.error('Unable to launch NativeMapActivity:', e);
    }
  };

  const clearRoute = () => {
    routeAbortRef.current?.abort();
    setOriginPoint(null);
    setDestination(null);
    setSearchTargetMode('destination');
    setRouteAlternatives([]);
    setSelectedRouteIndex(0);
    setRoutePath([]);
    setEncodedRoutePolyline('');
    setRouteDescription('');
    setRouteDistanceText('');
    setRouteDurationText('');
    setRouteSteps([]);
    setAlongRoutePlaces([]);
    setJourneyStops([]);
    setShowJourneyTimeline(false);
    setRouteError(null);
    setRouteUsingOfflineCache(false);
    setShowSteps(false);
  };

  const mapContainerStyle = useMemo(
    () =>
      !isFullscreen
        ? { height: `${destination || inspectedPoint ? Math.max(height, 340) : height}px` }
        : undefined,
    [isFullscreen, height, destination, inspectedPoint]
  );

  const kindBadgeLabel = (kind: InspectedPoint['kind']) => {
    switch (kind) {
      case 'poi':
        return 'Named Place';
      case 'road':
        return 'Road / Street';
      case 'locality':
        return 'Locality';
      default:
        return 'Location';
    }
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-white dark:bg-[#0F172A] flex flex-col w-full h-[100dvh] pb-[env(safe-area-inset-bottom)] overflow-hidden'
          : `bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl overflow-hidden shadow-xs flex flex-col ${className}`
      }
    >
      {/* Header Bar */}
        <div className="px-4 py-3 border-b border-[#F0ECE1] bg-white space-y-2.5 shrink-0 shadow-sm z-20 relative">
          <div className="flex items-center gap-2.5">
            {isFullscreen && <button
              onClick={() => setIsFullscreen(false)}
              className="p-1.5 rounded-full hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
              aria-label="Exit Fullscreen Map"
            >
              <ArrowLeft className="w-5 h-5 text-gray-700" />
            </button>}
            <div className="flex-1 relative flex items-center bg-gray-100/80 rounded-full border border-gray-200/70 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:bg-white transition-all shadow-inner">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                aria-label={searchTargetMode === 'origin' ? 'Search starting point' : 'Search places'}
                enterKeyHint="search"
                placeholder={
                  searchTargetMode === 'origin'
                    ? languageCode === 'bn'
                      ? 'শুরুর স্থান খুঁজুন…'
                      : 'Search starting point (e.g. Kadamtala, Station)...'
                    : originPoint && !destination
                    ? languageCode === 'bn'
                      ? `${originPoint.name} থেকে গন্তব্য খুঁজুন…`
                      : `Search destination from ${originPoint.name}...`
                    : languageCode === 'bn'
                    ? 'স্থান, রাস্তা বা দোকান খুঁজুন…'
                    : 'Search Kadamtala, hospitals, schools, shops...'
                }
                className="w-full bg-transparent py-2.5 pl-10 pr-20 text-sm font-medium text-gray-900 focus:outline-none"
                value={fullscreenSearch}
                onChange={(e) => {
                  setFullscreenSearch(e.target.value);
                  if (!e.target.value.trim()) {
                    setAutocompleteSuggestions([]);
                    setSearchResults([]);
                    setSearchError(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && fullscreenSearch.trim()) {
                    void performSearch(fullscreenSearch);
                  }
                }}
              />
              {(isAutocompleting || isSearching) && (
                <Loader2 className="w-4 h-4 text-[#007AFF] animate-spin absolute right-11 top-1/2 -translate-y-1/2" />
              )}
              {fullscreenSearch && !isAutocompleting && !isSearching && (
                <button
                  onClick={() => {
                    setFullscreenSearch('');
                    setAutocompleteSuggestions([]);
                    setSearchResults([]);
                    setSearchError(null);
                  }}
                  className="absolute right-11 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => void performSearch(fullscreenSearch)}
                disabled={isSearching}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center bg-[#007AFF] text-white rounded-full hover:bg-blue-700 transition-colors shrink-0 shadow-sm cursor-pointer disabled:opacity-60"
                title="Search Google Places"
              >
                <Navigation className="w-4 h-4 ml-[1px]" />
              </button>
            </div>
            <button
              onClick={() => setLanguageCode((l) => (l === 'en' ? 'bn' : 'en'))}
              className="px-2.5 py-2 rounded-xl bg-[#FAF8F5] text-gray-800 border border-[#E8E4DA] text-xs font-extrabold cursor-pointer shrink-0"
              title="Switch English / বাংলা"
            >
              {languageCode === 'en' ? 'EN' : 'বাং'}
            </button>
            <button
              onClick={() => setShowSavedDrawer((s) => !s)}
              className={`px-2.5 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0 ${
                showSavedDrawer
                  ? 'bg-[#007AFF] text-white border-[#007AFF]'
                  : 'bg-[#FAF8F5] text-gray-800 border-[#E8E4DA]'
              }`}
              title="Saved Places"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{savedPlaces.length}</span>
            </button>
            {hasNativeMapBridge && (
              <button
                onClick={handleOpenNativeMap}
                className="px-2.5 py-2 rounded-xl bg-blue-50 text-[#007AFF] border border-blue-200 text-xs font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
                title="Open native Android Google Maps"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Native</span>
              </button>
            )}
          </div>

          {/* Quick View Mode + Saved Places Drawer */}
          {showSavedDrawer && (
            <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-2.5 space-y-1.5 max-h-44 overflow-y-auto">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-600">
                  Saved Jalpaiguri Places ({savedPlaces.length})
                </p>
                <button onClick={() => setShowSavedDrawer(false)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {savedPlaces.length === 0 ? (
                <p className="text-xs text-gray-500">Tap any place on the map and press Save to bookmark it.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {savedPlaces.map((sp) => (
                    <button
                      key={sp.id}
                      onClick={() => {
                        setShowSavedDrawer(false);
                        void selectDestination({
                          placeId: sp.id,
                          name: sp.name,
                          address: sp.address,
                          category: sp.category,
                          lat: sp.lat,
                          lng: sp.lng
                        });
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-left hover:bg-blue-50 cursor-pointer"
                    >
                      <p className="text-xs font-extrabold text-gray-900 truncate">{sp.name}</p>
                      <p className="text-[10px] text-gray-500 truncate">{sp.address}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {searchTargetMode === 'origin' && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
              <span className="font-bold text-emerald-900 truncate">
                Setting custom Start point — search a place below
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {originPoint && (
                  <button
                    type="button"
                    onClick={() => {
                      setOriginPoint(null);
                      setSearchTargetMode('destination');
                      setFullscreenSearch('');
                      setAutocompleteSuggestions([]);
                      setSearchResults([]);
                      if (destination) {
                        void fetchRouteToDestination(destination, travelMode, null);
                      }
                    }}
                    className="font-extrabold text-[#007AFF] hover:underline cursor-pointer"
                  >
                    Use My GPS
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSearchTargetMode('destination');
                    setFullscreenSearch('');
                    setAutocompleteSuggestions([]);
                    setSearchResults([]);
                  }}
                  className="font-bold text-gray-600 hover:text-gray-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {originPoint && !destination && searchTargetMode !== 'origin' && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-xs">
              <span className="font-bold text-blue-950 truncate">
                Start A: {originPoint.name} — tap map or search destination
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSearchTargetMode('origin');
                    searchInputRef.current?.focus();
                  }}
                  className="font-extrabold text-[#007AFF] hover:underline cursor-pointer"
                >
                  Change
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOriginPoint(null);
                    setOpenInfoTarget(null);
                  }}
                  className="font-bold text-gray-500 hover:text-gray-800 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Live Places Autocomplete Suggestions */}
          {autocompleteSuggestions.length > 0 && (
            <div className="max-h-52 overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-lg divide-y divide-gray-100">
              {autocompleteSuggestions.map((item, idx) => {
                const pred = item.placePrediction;
                if (!pred) return null;
                const main = pred.structuredFormat?.mainText?.text || pred.text?.text || 'Place';
                const secondary = pred.structuredFormat?.secondaryText?.text || '';
                const distM = pred.distanceMeters;
                return (
                  <button
                    key={pred.placeId || idx}
                    onClick={() => void handleSelectPrediction(item)}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50/70 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <MapPin className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-gray-900 truncate">{main}</p>
                        {secondary && <p className="text-[11px] text-gray-500 truncate">{secondary}</p>}
                      </div>
                    </div>
                    {typeof distM === 'number' && (
                      <span className="text-[10px] font-bold text-[#007AFF] bg-blue-50 px-2 py-0.5 rounded-md shrink-0">
                        {formatRouteDistance(distM)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Text Search Results Dropdown */}
          {autocompleteSuggestions.length === 0 && searchResults.length > 0 && (
            <div className="max-h-48 overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-lg divide-y divide-gray-100">
              {searchResults.map((place) => (
                <button
                  key={place.id}
                  onClick={() => {
                    if (place.location) {
                      const picked: DestinationPoint = {
                        placeId: place.id,
                        name: place.displayName?.text || 'Selected Place',
                        address: place.shortFormattedAddress || place.formattedAddress,
                        category: place.primaryTypeDisplayName?.text || 'Place',
                        lat: place.location.latitude,
                        lng: place.location.longitude
                      };
                      if (searchTargetMode === 'origin') {
                        suppressNextAutocompleteRef.current = true;
                        setFullscreenSearch('');
                        void selectOrigin(picked);
                      } else {
                        void selectDestination(picked);
                      }
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50/60 flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-gray-900 truncate">
                      {place.displayName?.text}
                    </p>
                    <p className="text-[11px] text-gray-500 truncate">
                      {place.shortFormattedAddress || place.formattedAddress}
                    </p>
                  </div>
                  {place.primaryTypeDisplayName?.text && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-[#007AFF] shrink-0">
                      {place.primaryTypeDisplayName.text}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {searchError && (
            <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
              {searchError}
            </p>
          )}
        </div>
      {!isFullscreen && (
        <div className="px-4 py-3 border-b border-[#F0ECE1] flex items-center justify-between bg-white shrink-0 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#007AFF] flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4 text-[#007AFF]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-black text-[#11241C] tracking-tight truncate">
                  Jalpaiguri Google Map
                </h3>
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600"></span>
                </span>
              </div>
              <p className="text-[10px] text-[#55685F] font-semibold truncate">
                Tap any road, landmark, or shop to identify
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#FAF8F5] p-1 rounded-xl border border-[#E8E4DA] shrink-0">
            <button
              onClick={handleCenterOnMe}
              className={`px-2 py-1 text-[10px] font-extrabold rounded-lg transition-all cursor-pointer ${
                activeView === 'user' ? 'bg-[#007AFF] text-white shadow-2xs' : 'text-[#55685F] hover:text-[#11241C]'
              }`}
              title="Focus on your real coordinates"
            >
              My GPS
            </button>
            <button
              onClick={handleCenterOnJalpaiguri}
              className={`px-2 py-1 text-[10px] font-extrabold rounded-lg transition-all cursor-pointer ${
                activeView === 'jalpaiguri' ? 'bg-[#007AFF] text-white shadow-2xs' : 'text-[#55685F] hover:text-[#11241C]'
              }`}
              title="Focus on Jalpaiguri civic hub"
            >
              Jalpaiguri
            </button>
            {!isWithinServiceRegion && (
              <button
                onClick={handleShowRouteOverview}
                className={`px-2 py-1 text-[10px] font-extrabold rounded-lg transition-all cursor-pointer ${
                  activeView === 'both' ? 'bg-[#007AFF] text-white shadow-2xs' : 'text-[#55685F] hover:text-[#11241C]'
                }`}
                title="View your distance to Jalpaiguri"
              >
                Route
              </button>
            )}
          </div>
        </div>
      )}

      {/* Map Container Viewport */}
      <div
        className={`relative w-full min-h-0 overflow-hidden bg-slate-100 ${isFullscreen ? 'flex-1' : ''}`}
        style={mapContainerStyle}
      >
        {isKeyLoading ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-xs font-bold text-gray-500">
            <div className="w-6 h-6 border-2 border-[#007AFF] border-t-transparent rounded-full animate-spin" />
            <span>Loading Google Maps...</span>
          </div>
        ) : !apiKey ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-slate-100">
            <MapPin className="w-6 h-6 text-[#007AFF] mb-1.5" />
            <p className="text-xs font-extrabold text-gray-800">Google Maps API Key Required</p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Set the restricted browser VITE_GOOGLE_MAPS_API_KEY for map rendering.
            </p>
          </div>
        ) : !activeLocation ? (
          <div role="status" className="p-6 text-sm text-slate-500">Waiting for a verified GPS or authorized simulated location.</div>
        ) : (
          <MyJpgMapsProvider apiKey={apiKey}>
            <GoogleMapCanvas
              mapId={DEFAULT_GOOGLE_MAP_ID}
              defaultCenter={{ lat: safeLat, lng: safeLng }}
              defaultZoom={17}
              mapTypeId={mapViewMode === 'standard' ? 'roadmap' : 'hybrid'}
              gestureHandling={isFullscreen ? 'greedy' : 'cooperative'}
              disableDefaultUI={true}
              clickableIcons={true}
              internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
              onClick={handleMapClick}
              onContextmenu={handleMapClick}
              className="w-full h-full"
            >
              <MapCameraController command={cameraCommand} viewMode={mapViewMode} />
              <RoutesLibraryBridge
                onReady={(lib) => {
                  routesLibRef.current = lib;
                }}
              />

              <RemoteTrajectoryOverlay
                show={!isWithinServiceRegion && !destination}
                from={{ lat: safeLat, lng: safeLng }}
                to={{ lat: JALPAIGURI_SERVICE_REGION.lat, lng: JALPAIGURI_SERVICE_REGION.lng }}
              />

              {destination && routePath.length < 2 && (
                <RoutePolylineOverlay
                  path={[
                    { lat: activeOrigin.lat, lng: activeOrigin.lng },
                    { lat: destination.lat, lng: destination.lng }
                  ]}
                  strokeColor="#1A73E8"
                  strokeWeight={5}
                  dashed={true}
                  fitBounds={true}
                  fitTrigger={routeFitSeq}
                  preserve3dTilt={mapViewMode === '3d'}
                />
              )}

              {routePath.length >= 2 && (
                <RoutePolylineOverlay
                  path={routePath}
                  endpoints={
                    destination
                      ? [
                          { lat: activeOrigin.lat, lng: activeOrigin.lng },
                          { lat: destination.lat, lng: destination.lng }
                        ]
                      : undefined
                  }
                  strokeColor="#1A73E8"
                  strokeWeight={6}
                  fitBounds={true}
                  fitTrigger={routeFitSeq}
                  preserve3dTilt={mapViewMode === '3d'}
                />
              )}

              <GpsAccuracyOverlay lat={safeLat} lng={safeLng} accuracy={isSimulating ? undefined : activeLocation?.accuracy} />
              {/* Live User GPS Marker (blue circular dot with white border) */}
              <AdvancedMarker
                position={{ lat: safeLat, lng: safeLng }}
                title={`Current location: ${safeLocality}`}
                onClick={() => setOpenInfoTarget('user')}
              >
                <div className="relative flex items-center justify-center">
                  <span className="w-5 h-5 rounded-full bg-[#007AFF] border-[3px] border-white shadow-md block" />
                </div>
              </AdvancedMarker>

              {/* Manual Starting Point Marker (distinct green 'A' pin) */}
              {originPoint && (
                <AdvancedMarker
                  position={{ lat: originPoint.lat, lng: originPoint.lng }}
                  title={`Starting point: ${originPoint.name}`}
                  onClick={() => setOpenInfoTarget('origin')}
                  zIndex={55}
                >
                  <Pin background="#16A34A" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyph="A" scale={1.15} />
                </AdvancedMarker>
              )}

              {/* Jalpaiguri Civic Hub Marker */}
              <AdvancedMarker
                position={{ lat: JALPAIGURI_SERVICE_REGION.lat, lng: JALPAIGURI_SERVICE_REGION.lng }}
                title="Jalpaiguri Civic Hub"
                onClick={() => setOpenInfoTarget('hub')}
              >
                <Pin background="#1E3A8A" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
              </AdvancedMarker>

              {/* Destination Marker (distinct red 'B' pin) */}
              {destination && (
                <AdvancedMarker
                  position={{ lat: destination.lat, lng: destination.lng }}
                  title={`Destination: ${destination.name}`}
                  onClick={() => setOpenInfoTarget('dest')}
                  zIndex={56}
                >
                  <Pin background="#DC2626" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyph="B" scale={1.18} />
                </AdvancedMarker>
              )}

              {/* Places Along Route Markers */}
              {alongRoutePlaces.map((p) => {
                if (!p.location) return null;
                return (
                  <AdvancedMarker
                    key={p.id}
                    position={{ lat: p.location.latitude, lng: p.location.longitude }}
                    title={p.displayName?.text || 'Along route'}
                    onClick={() => {
                      setOpenInfoTarget(`along:${p.id}`);
                      void inspectPlaceById(p.id, { fallbackName: p.displayName?.text });
                    }}
                  >
                    <Pin background="#0F766E" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.85} />
                  </AdvancedMarker>
                );
              })}

              {/* Inspected Click Marker */}
              {inspectedPoint && (
                <AdvancedMarker
                  position={{ lat: inspectedPoint.lat, lng: inspectedPoint.lng }}
                  title={inspectedPoint.title}
                  onClick={() => setOpenInfoTarget('clicked')}
                >
                  <Pin background="#F59E0B" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                </AdvancedMarker>
              )}

              {openInfoTarget === 'user' && (
                <InfoWindow position={{ lat: safeLat, lng: safeLng }} onCloseClick={() => setOpenInfoTarget(null)}>
                  <div className="p-1 font-sans">
                    <p className="text-xs font-extrabold text-[#064E3B]">{safeName}</p>
                    <p className="text-[11px] text-gray-600">
                      {location?.locationSource === 'gps' ? 'Verified device GPS' : 'Active map location'}
                    </p>
                  </div>
                </InfoWindow>
              )}

              {openInfoTarget === 'origin' && originPoint && (
                <InfoWindow
                  position={{ lat: originPoint.lat, lng: originPoint.lng }}
                  onCloseClick={() => setOpenInfoTarget(null)}
                >
                  <div className="p-1 font-sans max-w-[210px]">
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">
                      Start Point A
                    </p>
                    <p className="text-xs font-extrabold text-gray-900">{originPoint.name}</p>
                    {originPoint.address && (
                      <p className="text-[10px] text-gray-600 mt-0.5">{originPoint.address}</p>
                    )}
                  </div>
                </InfoWindow>
              )}

              {openInfoTarget === 'hub' && (
                <InfoWindow
                  position={{ lat: JALPAIGURI_SERVICE_REGION.lat, lng: JALPAIGURI_SERVICE_REGION.lng }}
                  onCloseClick={() => setOpenInfoTarget(null)}
                >
                  <div className="p-1 font-sans">
                    <p className="text-xs font-extrabold text-[#1E3A8A]">Jalpaiguri Civic Hub</p>
                    <p className="text-[11px] text-gray-600">Municipality & District Headquarters</p>
                  </div>
                </InfoWindow>
              )}

              {openInfoTarget === 'dest' && destination && (
                <InfoWindow
                  position={{ lat: destination.lat, lng: destination.lng }}
                  onCloseClick={() => setOpenInfoTarget(null)}
                >
                  <div className="p-1 font-sans max-w-[210px]">
                    <p className="text-xs font-extrabold text-[#007AFF]">{destination.name}</p>
                    {destination.address && <p className="text-[10px] text-gray-600 mt-0.5">{destination.address}</p>}
                    {routeDistanceText && (
                      <p className="text-[11px] font-bold text-gray-800 mt-1">
                        {routeDistanceText} • {routeDurationText}
                      </p>
                    )}
                  </div>
                </InfoWindow>
              )}

              {openInfoTarget === 'clicked' && inspectedPoint && (
                <InfoWindow
                  position={{ lat: inspectedPoint.lat, lng: inspectedPoint.lng }}
                  onCloseClick={() => setOpenInfoTarget(null)}
                >
                  <div className="p-1 font-sans space-y-1 max-w-[220px]">
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#007AFF]">
                      {inspectedPoint.category}
                    </p>
                    <p className="text-xs font-extrabold text-gray-900 leading-snug">{inspectedPoint.title}</p>
                    {inspectedPoint.road && inspectedPoint.title !== inspectedPoint.road && (
                      <p className="text-[10px] font-semibold text-gray-700">{inspectedPoint.road}</p>
                    )}
                    <p className="text-[10px] text-gray-500 line-clamp-2">{inspectedPoint.formattedAddress}</p>
                  </div>
                </InfoWindow>
              )}
            </GoogleMapCanvas>

            {/* Street Explorer 360° Modal rendered inside MyJpgMapsProvider */}
            {streetExplorerTarget && (
              <StreetViewExplorerModal
                target={streetExplorerTarget}
                journeyStops={journeyStops}
                onClose={() => setStreetExplorerTarget(null)}
                onSelectTarget={(next) => setStreetExplorerTarget(next)}
              />
            )}
          </MyJpgMapsProvider>
        )}

        {/* Map View Mode Selector (Standard | Satellite | 3D) */}
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1 bg-white/95 backdrop-blur-md p-1 rounded-xl border border-gray-200 shadow-sm">
          {(
            [
              { id: 'standard', label: languageCode === 'bn' ? 'ম্যাপ' : 'Standard' },
              { id: 'satellite', label: languageCode === 'bn' ? 'স্যাটেলাইট' : 'Satellite' },
              { id: '3d', label: languageCode === 'bn' ? '৩ডি' : '3D' }
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              onClick={() => setMapViewMode(mode.id)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer ${
                mapViewMode === mode.id
                  ? 'bg-[#007AFF] text-white shadow-2xs'
                  : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Floating Map Zoom, Rotate 3D & GPS Controls */}
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-2 drop-shadow-sm">
          <button
            onClick={() => issueCamera({ type: 'zoomIn' })}
            className="w-9 h-9 rounded-xl bg-white/95 backdrop-blur-md border border-gray-200 text-gray-700 flex items-center justify-center hover:bg-white active:scale-95 transition-all cursor-pointer shadow-sm"
            title="Zoom In"
            aria-label="Zoom In"
          >
            <ZoomIn className="w-4.5 h-4.5" />
          </button>
          <button
            onClick={() => issueCamera({ type: 'zoomOut' })}
            className="w-9 h-9 rounded-xl bg-white/95 backdrop-blur-md border border-gray-200 text-gray-700 flex items-center justify-center hover:bg-white active:scale-95 transition-all cursor-pointer shadow-sm"
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            <ZoomOut className="w-4.5 h-4.5" />
          </button>
          {mapViewMode === '3d' && (
            <button
              onClick={() => issueCamera({ type: 'rotate3d' })}
              className="w-9 h-9 rounded-xl bg-white/95 backdrop-blur-md border border-gray-200 text-[#007AFF] flex items-center justify-center hover:bg-white active:scale-95 transition-all cursor-pointer shadow-sm"
              title="Rotate 3D Perspective"
              aria-label="Rotate 3D Perspective"
            >
              <RotateCw className="w-4.5 h-4.5" />
            </button>
          )}
          <button
            onClick={handleCenterOnMe}
            disabled={isLocating}
            className="w-9 h-9 rounded-xl bg-white/95 backdrop-blur-md border border-gray-200 text-[#007AFF] flex items-center justify-center hover:bg-white active:scale-95 transition-all cursor-pointer disabled:opacity-50 shadow-sm"
            title="Recenter on My Location"
            aria-label="Recenter on My Location"
          >
            <Crosshair className={`w-4.5 h-4.5 ${isLocating ? 'animate-spin text-blue-600' : ''}`} />
          </button>
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="w-9 h-9 rounded-xl bg-white/95 backdrop-blur-md border border-gray-200 text-gray-800 flex items-center justify-center hover:bg-white active:scale-95 transition-all cursor-pointer shadow-sm"
            title={isFullscreen ? 'Exit Fullscreen Map' : 'Open Fullscreen Map'}
            aria-label={isFullscreen ? 'Exit Fullscreen Map' : 'Open Fullscreen Map'}
          >
            {!isFullscreen ? <Maximize2 className="w-4.5 h-4.5" /> : <X className="w-4.5 h-4.5" />}
          </button>
          {!isFullscreen && hasNativeMapBridge && (
            <button
              onClick={handleOpenNativeMap}
              className="w-9 h-9 rounded-xl bg-[#007AFF] text-white flex items-center justify-center hover:bg-blue-700 active:scale-95 transition-all cursor-pointer shadow-sm"
              title="Open Native Google Maps"
              aria-label="Open Native Google Maps"
            >
              <Smartphone className="w-4.5 h-4.5" />
            </button>
          )}
        </div>

        {/* Action Toast Feedback */}
        {actionFeedback && (
          <div className="absolute left-1/2 -translate-x-1/2 bottom-14 z-20 px-3 py-1.5 rounded-xl bg-slate-900/90 text-white text-[11px] font-bold shadow-lg whitespace-nowrap">
            {actionFeedback}
          </div>
        )}

        {/* Floating "You Are Here" Badge on Map */}
        <div className="absolute left-3 bottom-3 z-10 max-w-[78%] pointer-events-none">
          <div className="bg-white/90 backdrop-blur-md px-2.5 py-1.5 rounded-xl border border-gray-200 shadow-sm flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
            <span className="text-[11px] font-extrabold text-[#11241C] truncate">
              You: {safeLocality} {mapViewMode === '3d' ? '• 3D' : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Inspected Location Card (Places, Roads, Localities & Nearby POIs) */}
      {inspectedPoint && (
        <div
          className={`bg-white dark:bg-[#0F172A] border-t border-[#E8E4DA] dark:border-white/10 shrink-0 ${isFullscreen ? sheetMaxHeight : 'max-h-[42vh]'} overflow-y-auto overscroll-contain transition-all duration-200 rounded-t-3xl shadow-[0_-8px_24px_rgba(15,23,42,0.08)]`}
        >
          <button
            type="button"
            onClick={cycleSheet}
            aria-label="Resize place details panel"
            className="w-full py-2 flex items-center justify-center sticky top-0 bg-white/95 dark:bg-[#0F172A]/95 z-10 cursor-pointer"
          >
            <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
          </button>
          <div className="px-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide bg-blue-50 text-[#007AFF] border border-blue-100">
                  {inspectedPoint.kind === 'road' ? (
                    <Milestone className="w-3 h-3" />
                  ) : (
                    <Building2 className="w-3 h-3" />
                  )}
                  <span>{kindBadgeLabel(inspectedPoint.kind)}</span>
                </span>
                <span className="text-[11px] font-bold text-gray-500 truncate">{inspectedPoint.category}</span>
                {typeof inspectedPoint.rating === 'number' && (
                  <span className="text-[11px] font-extrabold text-amber-600">
                    ★ {inspectedPoint.rating.toFixed(1)}
                    {inspectedPoint.userRatingCount ? ` (${inspectedPoint.userRatingCount})` : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {inspectedPoint.isLoading && <Loader2 className="w-4 h-4 text-[#007AFF] animate-spin shrink-0" />}
                <h4 className="text-sm font-black text-[#0F172A] leading-tight break-words">
                  {inspectedPoint.title}
                </h4>
              </div>

              <div className="text-[11px] text-gray-600 space-y-0.5">
                {inspectedPoint.road && (
                  <p className="font-semibold text-gray-800">Road: {inspectedPoint.road}</p>
                )}
                {(inspectedPoint.locality || inspectedPoint.city || inspectedPoint.pincode) && (
                  <p>
                    {[inspectedPoint.locality, inspectedPoint.city, inspectedPoint.pincode]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                {inspectedPoint.formattedAddress && (
                  <p className="text-gray-500 leading-snug">{inspectedPoint.formattedAddress}</p>
                )}
                <p className="text-[10px] text-gray-400">
                  {formatDistanceFromKm(haversineKm(safeLat, safeLng, inspectedPoint.lat, inspectedPoint.lng))} from you
                </p>
              </div>
            </div>

            {inspectedPoint.error && <button type="button" className="text-xs font-bold text-blue-600" onClick={() => void handleMapClick({ detail: { latLng: { lat: inspectedPoint.lat, lng: inspectedPoint.lng }, placeId: inspectedPoint.placeId } })}>Retry lookup</button>}
            <button
              onClick={() => {
                tapAbortRef.current?.abort();
                setInspectedPoint(null);
                setOpenInfoTarget(null);
              }}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer shrink-0"
              aria-label="Close place inspection"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {inspectedPoint.error && (
            <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
              {inspectedPoint.error}
            </p>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() =>
                void selectDestination({
                  placeId: inspectedPoint.placeId,
                  name: inspectedPoint.title,
                  address: inspectedPoint.formattedAddress,
                  category: inspectedPoint.category,
                  lat: inspectedPoint.lat,
                  lng: inspectedPoint.lng
                })
              }
              className="px-3 py-1.5 rounded-xl bg-[#007AFF] text-white text-xs font-extrabold flex items-center gap-1.5 hover:bg-blue-700 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Directions</span>
            </button>

            <button
              onClick={() =>
                setStreetExplorerTarget({
                  title: inspectedPoint.title,
                  subtitle: inspectedPoint.road || inspectedPoint.formattedAddress,
                  lat: inspectedPoint.lat,
                  lng: inspectedPoint.lng
                })
              }
              className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold flex items-center gap-1.5 hover:bg-slate-800 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              <span>Explore Street</span>
            </button>

            <button
              onClick={() => {
                void selectOrigin({
                  placeId: inspectedPoint.placeId,
                  name: inspectedPoint.title,
                  address: inspectedPoint.formattedAddress,
                  category: inspectedPoint.category,
                  lat: inspectedPoint.lat,
                  lng: inspectedPoint.lng
                });
              }}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-extrabold hover:bg-emerald-100 cursor-pointer"
            >
              Set Start
            </button>

            <button
              onClick={() =>
                handleToggleSavePlace({
                  id: inspectedPoint.placeId || `${inspectedPoint.lat.toFixed(5)},${inspectedPoint.lng.toFixed(5)}`,
                  name: inspectedPoint.title,
                  address: inspectedPoint.formattedAddress,
                  category: inspectedPoint.category,
                  lat: inspectedPoint.lat,
                  lng: inspectedPoint.lng
                })
              }
              className="px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E8E4DA] text-gray-800 text-xs font-bold hover:bg-gray-100 cursor-pointer flex items-center gap-1"
            >
              {savedPlaces.some(
                (p) => Math.abs(p.lat - inspectedPoint.lat) < 0.0002 && Math.abs(p.lng - inspectedPoint.lng) < 0.0002
              ) ? (
                <>
                  <BookmarkCheck className="w-3.5 h-3.5 text-[#007AFF]" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Save</span>
                </>
              )}
            </button>

            <button
              onClick={() =>
                void handleSharePlace(
                  inspectedPoint.title,
                  inspectedPoint.formattedAddress,
                  inspectedPoint.lat,
                  inspectedPoint.lng
                )
              }
              className="px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E8E4DA] text-gray-800 text-xs font-bold hover:bg-gray-100 cursor-pointer flex items-center gap-1"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>

            <button
              onClick={() => {
                setManualLocation({
                  name: inspectedPoint.title,
                  locality: inspectedPoint.locality || inspectedPoint.title,
                  lat: inspectedPoint.lat,
                  lng: inspectedPoint.lng,
                  city: inspectedPoint.city || ''
                });
                setOpenInfoTarget(null);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E8E4DA] text-gray-800 text-xs font-bold hover:bg-gray-100 cursor-pointer"
            >
              Set View Area
            </button>

            {inspectedPoint.googleMapsUri && (
              <a
                href={inspectedPoint.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold inline-flex items-center gap-1 hover:bg-gray-200"
              >
                <span>Open Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {/* Nearby Identified Places around Tapped Coordinate */}
          {inspectedPoint.nearbyPlaces.length > 0 && (
            <div className="pt-1.5 border-t border-[#F0ECE1] space-y-1.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500">
                Nearby Places & Landmarks ({inspectedPoint.nearbyPlaces.length})
              </p>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {inspectedPoint.nearbyPlaces.map((np) => (
                  <button
                    key={np.placeId}
                    onClick={() => void inspectPlaceById(np.placeId, { fallbackName: np.name })}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] hover:bg-blue-50 border border-[#E8E4DA] text-left cursor-pointer transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-gray-900 truncate">{np.name}</p>
                      <p className="text-[11px] text-gray-500 truncate">{np.category}</p>
                    </div>
                    {np.distanceMeters && (
                      <span className="text-[11px] font-bold text-[#007AFF] shrink-0">
                        {np.distanceMeters} m
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
          </div>
        </div>
      )}

      {/* Active Route, Alternatives, Journey Preview, Steps & Places Along Route Panel */}
      {destination && (
        <div
          className={`bg-white dark:bg-[#0F172A] border-t border-[#E8E4DA] dark:border-white/10 shrink-0 ${isFullscreen ? sheetMaxHeight : 'max-h-[48vh]'} overflow-y-auto overscroll-contain transition-all duration-200 rounded-t-3xl shadow-[0_-8px_24px_rgba(15,23,42,0.08)]`}
        >
          <button
            type="button"
            onClick={cycleSheet}
            aria-label="Resize route details panel"
            className="w-full py-2 flex items-center justify-center sticky top-0 bg-white/95 dark:bg-[#0F172A]/95 z-10 cursor-pointer"
          >
            <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
          </button>
          <div className="px-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#007AFF] flex items-center gap-1">
                <RouteIcon className="w-3 h-3" />
                <span>Google Routes Navigation</span>
                {routeUsingOfflineCache && (
                  <span className="ml-1 inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                    <WifiOff className="w-2.5 h-2.5" />
                    Cached Steps
                  </span>
                )}
              </p>
              <div className="bg-[#FAF8F5] border border-[#E8E4DA] rounded-xl p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-extrabold text-emerald-700 shrink-0">Start A:</span>
                    <span className="font-bold text-gray-900 truncate">{activeOrigin.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {originPoint && (
                      <button
                        type="button"
                        onClick={() => {
                          setOriginPoint(null);
                          setSearchTargetMode('destination');
                          setRouteFitSeq((seq) => seq + 1);
                          void fetchRouteToDestination(destination, travelMode, null);
                        }}
                        className="text-[10px] font-extrabold text-emerald-700 hover:underline cursor-pointer"
                      >
                        GPS
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTargetMode('origin');
                        searchInputRef.current?.focus();
                      }}
                      className="text-[10px] font-extrabold text-[#007AFF] hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-extrabold text-rose-600 shrink-0">Dest B:</span>
                  <span className="font-bold text-gray-900 truncate">{destination.name}</span>
                </div>
              </div>
              {routeDescription && (
                <p className="text-[10px] font-semibold text-gray-500 truncate">Via {routeDescription}</p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setRouteFitSeq((seq) => seq + 1)}
                className="p-1.5 rounded-lg text-[#007AFF] bg-blue-50 hover:bg-blue-100 cursor-pointer"
                title="Zoom to Route Street View"
                aria-label="Zoom to Route Street View"
              >
                <RouteIcon className="w-4 h-4" />
              </button>
              <button
                onClick={handleSwapOriginAndDestination}
                className="p-1.5 rounded-lg text-[#007AFF] bg-blue-50 hover:bg-blue-100 cursor-pointer"
                title="Swap Start & Destination"
              >
                <ArrowUpDown className="w-4 h-4" />
              </button>
              <button
                onClick={clearRoute}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                title="Clear route"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {(
              [
                { id: 'DRIVE', label: 'Drive', icon: <Car className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'TWO_WHEELER', label: '2-Wheeler', icon: <Bike className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'WALK', label: 'Walk', icon: <Footprints className="w-3.5 h-3.5 shrink-0" /> },
                { id: 'BICYCLE', label: 'Cycle', icon: <Bike className="w-3.5 h-3.5 shrink-0" /> }
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleTravelModeChange(m.id)}
                className={`flex-1 min-w-[74px] shrink-0 whitespace-nowrap py-2 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-all cursor-pointer ${
                  travelMode === m.id
                    ? 'bg-[#007AFF] text-white border-[#007AFF]'
                    : 'bg-[#FAF8F5] text-gray-700 border-[#E8E4DA] hover:bg-gray-100'
                }`}
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          {/* Alternative Route Options */}
          {routeAlternatives.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {routeAlternatives.map((alt, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setSelectedRouteIndex(idx);
                    void applySelectedRouteOption(alt, destination);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border shrink-0 cursor-pointer ${
                    selectedRouteIndex === idx
                      ? 'bg-blue-50 border-[#007AFF] text-[#007AFF]'
                      : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {alt.durationText} • {formatRouteDistance(alt.distanceMeters)}
                </button>
              ))}
            </div>
          )}

          {(travelMode === 'WALK' || travelMode === 'BICYCLE') && (
            <div className="flex items-start gap-1.5 p-2 rounded-xl bg-amber-50 border border-amber-200 text-[10px] text-amber-900 font-medium">
              <Info className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Walking and bicycling routes are in beta and might sometimes be missing sidewalks, pedestrian paths, or bike paths.
              </span>
            </div>
          )}

          {isRouting ? (
            <p className="text-xs font-semibold text-[#007AFF] flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Computing Google route & identifying places along route...</span>
            </p>
          ) : routeError ? (
            <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
              {routeError}
            </p>
          ) : (
            routeDistanceText && (
              <div className="space-y-2">
                <div className="flex items-center justify-between bg-blue-50/70 border border-blue-100 rounded-xl px-3 py-2 gap-2 flex-wrap">
                  <div className="text-xs font-black text-[#0F172A]">
                    {routeDurationText} <span className="font-semibold text-gray-500">({routeDistanceText})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {encodedRoutePolyline && (
                      <button
                        onClick={() => void handlePreviewJourney()}
                        disabled={isLoadingJourneyPreview}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-extrabold flex items-center gap-1 hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                      >
                        {isLoadingJourneyPreview ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Eye className="w-3 h-3 text-sky-400" />
                        )}
                        <span>Preview Journey</span>
                      </button>
                    )}
                    {routeSteps.length > 0 && (
                      <button
                        onClick={() => setShowSteps((s) => !s)}
                        className="text-[11px] font-extrabold text-[#007AFF] flex items-center gap-1 cursor-pointer"
                      >
                        <span>{showSteps ? 'Hide steps' : `${routeSteps.length} steps`}</span>
                        {showSteps ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>

                {/* Ordered Street View Journey Preview Timeline */}
                {showJourneyTimeline && (
                  <div className="space-y-1.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700">
                        Street View Journey Preview ({journeyStops.filter((s) => s.streetViewAvailable).length}/{journeyStops.length} covered)
                      </p>
                      <button
                        onClick={() => setShowJourneyTimeline(false)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {isLoadingJourneyPreview ? (
                      <p className="text-[11px] text-slate-600 flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#007AFF]" />
                        <span>Checking Street View stops along route...</span>
                      </p>
                    ) : journeyStops.length === 0 ? (
                      <p className="text-[11px] text-slate-500">No route stops available to preview.</p>
                    ) : (
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {journeyStops.map((stop) => (
                          <button
                            key={stop.stopIndex}
                            disabled={!stop.streetViewAvailable}
                            onClick={() =>
                              setStreetExplorerTarget({
                                title: stop.label,
                                subtitle: `${(stop.distanceFromStartMeters / 1000).toFixed(1)} km along route`,
                                lat: stop.panoLat ?? stop.lat,
                                lng: stop.panoLng ?? stop.lng,
                                panoId: stop.panoId,
                                heading: stop.headingDegrees
                              })
                            }
                            className={`px-2.5 py-1.5 rounded-xl border text-left shrink-0 max-w-[170px] ${
                              stop.streetViewAvailable
                                ? 'bg-white border-blue-200 hover:bg-blue-50 cursor-pointer'
                                : 'bg-slate-100 border-slate-200 opacity-70 cursor-not-allowed'
                            }`}
                          >
                            <p className="text-[9px] font-black uppercase tracking-wider flex items-center gap-1 text-[#007AFF]">
                              {stop.streetViewAvailable ? (
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <AlertCircle className="w-3 h-3 text-amber-600" />
                              )}
                              <span>{stop.role}</span>
                            </p>
                            <p className="text-[11px] font-extrabold text-gray-900 truncate">{stop.label}</p>
                            <p className="text-[10px] text-gray-500 truncate">
                              {stop.streetViewAvailable ? 'Tap for 360° View' : 'No Street View'}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showSteps && routeSteps.length > 0 && (
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-[#E8E4DA] divide-y divide-[#F0ECE1] bg-[#FAF8F5]">
                    {routeSteps.map((step, idx) => (
                      <div key={idx} className="px-3 py-2 text-[11px] flex items-start justify-between gap-2">
                        <span className="text-gray-800 font-medium">
                          {idx + 1}. {step.navigationInstruction?.instructions || 'Continue'}
                        </span>
                        {typeof step.distanceMeters === 'number' && (
                          <span className="text-[10px] font-bold text-gray-500 shrink-0">
                            {formatRouteDistance(step.distanceMeters)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Places Along Route */}
                {(isLoadingAlongRoute || alongRoutePlaces.length > 0) && (
                  <div className="space-y-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-teal-800">
                      {isLoadingAlongRoute
                        ? 'Scanning places along this route...'
                        : `Places Along Route (${alongRoutePlaces.length})`}
                    </p>
                    {alongRoutePlaces.length > 0 && (
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {alongRoutePlaces.map((ap) => (
                          <button
                            key={ap.id}
                            onClick={() => void inspectPlaceById(ap.id, { fallbackName: ap.displayName?.text })}
                            className="px-2.5 py-1.5 rounded-xl bg-teal-50/70 hover:bg-teal-100/70 border border-teal-200/80 text-left shrink-0 max-w-[190px] cursor-pointer"
                          >
                            <p className="text-[11px] font-extrabold text-teal-950 truncate">
                              {ap.displayName?.text || 'Place'}
                            </p>
                            <p className="text-[10px] text-teal-800 truncate">
                              {ap.primaryTypeDisplayName?.text || ap.shortFormattedAddress || 'Along route'}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          )}
          </div>
        </div>
      )}

      {/* Footer Location Status & Distance Information */}
      {showDetails && !isFullscreen && (
        <div className="p-3 bg-[#FAF8F5] border-t border-[#E8E4DA] space-y-2">
          <div className="flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#007AFF] shrink-0" />
              <span className="font-bold text-[#11241C] truncate">{safeName}</span>
            </div>

            {activeLocation ? (
              <span className="text-[10px] font-extrabold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-md shrink-0 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>{isSimulating ? 'Simulated location' : `GPS ${activeLocation?.accuracy ? `±${activeLocation.accuracy}m` : 'Active'}`}</span>
              </span>
            ) : (
              <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md shrink-0">
                Manual Selection
              </span>
            )}
          </div>

          {isWithinServiceRegion ? (
            <div className="p-2 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between text-[11px] text-blue-900 font-semibold">
              <span>Within Jalpaiguri municipal service area</span>
              <span className="text-[10px] font-bold bg-blue-200/70 text-blue-900 px-2 py-0.5 rounded-md">
                Local Resident
              </span>
            </div>
          ) : (
            <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 flex items-start justify-between text-[11px] text-amber-900 gap-2">
              <div className="space-y-0.5">
                <p className="font-bold flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Outside Jalpaiguri Region ({Math.round(distanceToServiceRegionKm).toLocaleString()} km away)</span>
                </p>
                <p className="text-[10px] text-amber-800">
                  You are viewing MYJPG in remote citizen mode.
                </p>
              </div>
              <button
                onClick={() => navigate('maps-explorer')}
                className="text-[10px] font-extrabold text-amber-950 bg-amber-200/80 hover:bg-amber-200 px-2 py-1 rounded-md shrink-0 cursor-pointer"
              >
                Explore Hub
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
