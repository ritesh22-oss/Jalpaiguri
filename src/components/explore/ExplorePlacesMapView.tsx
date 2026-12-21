import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMapCanvas,
  Pin,
  useMap
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Navigation,
  Star,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  ZoomOut,
  Crosshair,
  Car,
  Footprints,
  Bike,
  Smartphone,
  Info,
  X,
  RotateCcw,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import { ExplorePlaceItem } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { useLocation } from '../../context/LocationContext';
import apiClient, { RouteStepSummary } from '../../services/apiClient';
import { JALPAIGURI_LOCALITIES } from '../../data/jalpaiguriLocalities';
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

interface ExplorePlacesMapViewProps {
  places: ExplorePlaceItem[];
  userLat?: number;
  userLng?: number;
  initialSelectedPlaceId?: string;
  autoShowRoute?: boolean;
  onSelectPlace: (place: ExplorePlaceItem) => void;
}

type TravelMode = 'DRIVE' | 'TWO_WHEELER' | 'WALK' | 'BICYCLE';

interface CameraAction {
  id: number;
  type: 'pan' | 'zoomIn' | 'zoomOut';
  center?: { lat: number; lng: number };
  zoom?: number;
}

const ExploreCameraController: React.FC<{ action: CameraAction | null }> = ({ action }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || !action) return;
    if (action.type === 'pan' && action.center) {
      map.panTo(action.center);
      if (typeof action.zoom === 'number') map.setZoom(action.zoom);
    } else if (action.type === 'zoomIn') {
      map.setZoom(Math.min((map.getZoom() ?? 14) + 1, 20));
    } else if (action.type === 'zoomOut') {
      map.setZoom(Math.max((map.getZoom() ?? 14) - 1, 3));
    }
  }, [map, action]);
  return null;
};

export const ExplorePlacesMapView: React.FC<ExplorePlacesMapViewProps> = ({
  places,
  userLat = 26.5228,
  userLng = 88.7245,
  initialSelectedPlaceId,
  autoShowRoute = false,
  onSelectPlace
}) => {
  const { isSimulating, simulatedLocation, status: locationStatus } = useLocation();
  const { isDarkMode } = useTheme();
  const { apiKey, isLoading: isKeyLoading } = useGoogleMapsApiKey();

  const [manualOrigin, setManualOrigin] = useState<{ label: string; lat: number; lng: number } | null>(null);
  const [showOriginPicker, setShowOriginPicker] = useState(false);

  const originLat = manualOrigin?.lat ?? userLat;
  const originLng = manualOrigin?.lng ?? userLng;

  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(
    initialSelectedPlaceId || places[0]?.id || ''
  );
  const [infoPlaceId, setInfoPlaceId] = useState<string | null>(initialSelectedPlaceId || null);
  const [cameraAction, setCameraAction] = useState<CameraAction | null>(null);
  const seqRef = useRef(0);
  const routeAbortRef = useRef<AbortController | null>(null);
  const autoRoutedKeyRef = useRef<string | null>(null);

  const [showRoute, setShowRoute] = useState(Boolean(autoShowRoute));
  const [travelMode, setTravelMode] = useState<TravelMode>('DRIVE');
  const [routePath, setRoutePath] = useState<Array<{ lat: number; lng: number }>>([]);
  const [routeSummary, setRouteSummary] = useState<{ dist: string; dur: string } | null>(null);
  const [routeSteps, setRouteSteps] = useState<RouteStepSummary[]>([]);
  const [showSteps, setShowSteps] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [isRouting, setIsRouting] = useState(false);

  const selectedPlace = places.find((p) => p.id === selectedPlaceId) || places[0];
  const hasNativeBridge =
    typeof window !== 'undefined' && typeof (window as any).AndroidGoogleAuth?.openNativeMap === 'function';

  const quickOrigins = useMemo(
    () =>
      JALPAIGURI_LOCALITIES.slice(0, 8).map((l) => ({
        id: l.id,
        label: l.name,
        lat: l.lat,
        lng: l.lng
      })),
    []
  );

  const triggerCamera = useCallback((act: Omit<CameraAction, 'id'>) => {
    seqRef.current += 1;
    setCameraAction({ ...act, id: seqRef.current });
  }, []);

  /**
   * Computes an authentic road route via the server-side Google Routes API proxy.
   * NEVER draws a fake straight-line fallback route — surfaces an explicit error + retry UI instead.
   */
  const computeRouteToSelected = useCallback(
    async (place: ExplorePlaceItem, mode: TravelMode, fromLat = originLat, fromLng = originLng) => {
      routeAbortRef.current?.abort();
      const controller = new AbortController();
      routeAbortRef.current = controller;

      setIsRouting(true);
      setRouteError(null);
      setRoutePath([]);
      setRouteSummary(null);
      setRouteSteps([]);

      try {
        const res = await apiClient.computeRoute(
          {
            origin: { lat: fromLat, lng: fromLng },
            destination: { lat: place.lat, lng: place.lng },
            travelMode: mode
          },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;

        const first = res.routes?.[0];
        if (first?.polyline?.encodedPolyline) {
          setRoutePath(decodePolyline(first.polyline.encodedPolyline));
          setRouteSummary({
            dist: formatRouteDistance(first.distanceMeters),
            dur: formatRouteDuration(first.duration)
          });
          setRouteSteps(Array.isArray(first.legs?.[0]?.steps) ? first.legs![0].steps! : []);
        } else {
          setRouteError('No verified road route was returned between these points.');
        }
      } catch (err: any) {
        if (controller.signal.aborted || err?.status === 499) return;
        setRouteError(err?.message || 'Unable to compute route right now. Please retry.');
      } finally {
        if (!controller.signal.aborted) {
          setIsRouting(false);
        }
      }
    },
    [originLat, originLng]
  );

  useEffect(() => {
    return () => {
      routeAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!initialSelectedPlaceId) return;
    const match = places.find((p) => p.id === initialSelectedPlaceId);
    if (!match) return;
    const key = `${match.id}:${autoShowRoute ? 'route' : 'pin'}:${originLat.toFixed(4)}:${originLng.toFixed(4)}`;
    if (autoRoutedKeyRef.current === key) return;
    autoRoutedKeyRef.current = key;

    setSelectedPlaceId(match.id);
    setInfoPlaceId(match.id);
    triggerCamera({ type: 'pan', center: { lat: match.lat, lng: match.lng }, zoom: 15 });
    if (autoShowRoute) {
      setShowRoute(true);
      void computeRouteToSelected(match, travelMode, originLat, originLng);
    }
  }, [initialSelectedPlaceId, autoShowRoute, places, originLat, originLng, triggerCamera, computeRouteToSelected, travelMode]);

  const handleMarkerSelect = (place: ExplorePlaceItem) => {
    setSelectedPlaceId(place.id);
    setInfoPlaceId(place.id);
    triggerCamera({ type: 'pan', center: { lat: place.lat, lng: place.lng } });
    if (showRoute) {
      void computeRouteToSelected(place, travelMode);
    }
  };

  const handleToggleRoute = () => {
    if (!selectedPlace) return;
    if (showRoute) {
      routeAbortRef.current?.abort();
      setShowRoute(false);
      setRoutePath([]);
      setRouteSummary(null);
      setRouteSteps([]);
      setRouteError(null);
      setShowSteps(false);
    } else {
      setShowRoute(true);
      void computeRouteToSelected(selectedPlace, travelMode);
    }
  };

  const handleOpenNativeMap = () => {
    try {
      const payload = JSON.stringify({
        centerLat: selectedPlace?.lat ?? originLat,
        centerLng: selectedPlace?.lng ?? originLng,
        isSimulating,
        userLat: simulatedLocation?.lat ?? originLat,
        userLng: simulatedLocation?.lng ?? originLng,
        destinationLat: selectedPlace?.lat ?? null,
        destinationLng: selectedPlace?.lng ?? null,
        destinationName: selectedPlace?.name ?? null
      });
      (window as any).AndroidGoogleAuth.openNativeMap(payload);
    } catch (e) {
      console.error('Failed opening native map:', e);
    }
  };

  const isGpsMissing = !manualOrigin && (locationStatus === 'denied' || locationStatus === 'error');

  return (
    <div className="relative w-full rounded-2xl overflow-hidden border border-sky-200/80 dark:border-sky-900/50 shadow-xs flex flex-col min-h-[540px] bg-slate-100 dark:bg-[#071126]">
      {/* Google Maps Viewport */}
      <div className="relative h-[430px] w-full overflow-hidden">
        {isKeyLoading ? (
          <div className="w-full h-full flex items-center justify-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
            <span>Loading Google Maps...</span>
          </div>
        ) : !apiKey ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
            <MapPin className="w-6 h-6 text-[#007AFF] mb-1" />
            <p className="text-xs font-bold text-gray-700 dark:text-gray-200">
              Google Maps API key is required to display Jalpaiguri basemap.
            </p>
          </div>
        ) : (
          <MyJpgMapsProvider apiKey={apiKey}>
            <GoogleMapCanvas
              mapId={DEFAULT_GOOGLE_MAP_ID}
              defaultCenter={{ lat: originLat, lng: originLng }}
              defaultZoom={14}
              mapTypeId="roadmap"
              colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
              gestureHandling="greedy"
              disableDefaultUI={true}
              clickableIcons={true}
              internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
              className="w-full h-full"
            >
              <ExploreCameraController action={cameraAction} />

              {showRoute && routePath.length >= 2 && (
                <RoutePolylineOverlay
                  path={routePath}
                  endpoints={
                    selectedPlace
                      ? [
                          { lat: originLat, lng: originLng },
                          { lat: selectedPlace.lat, lng: selectedPlace.lng }
                        ]
                      : undefined
                  }
                  fitTrigger={`${selectedPlace?.id || 'none'}-${travelMode}-${originLat.toFixed(4)}-${originLng.toFixed(4)}`}
                  strokeColor="#007AFF"
                  strokeWeight={6}
                  fitBounds={true}
                />
              )}

              {/* Current / Starting Location Blue Marker */}
              <AdvancedMarker
                position={{ lat: originLat, lng: originLng }}
                title={manualOrigin ? `Start: ${manualOrigin.label}` : 'Your Location'}
                zIndex={40}
              >
                <div className="relative flex items-center justify-center">
                  <span className="absolute w-7 h-7 rounded-full bg-[#007AFF]/25 animate-ping" />
                  <span className="w-4 h-4 rounded-full bg-[#007AFF] border-2 border-white shadow-md" />
                </div>
              </AdvancedMarker>

              {/* Places Markers (Selected Destination rendered as Red Pin) */}
              {places.map((place) => {
                const isSelected = place.id === selectedPlaceId;
                return (
                  <React.Fragment key={place.id}>
                    <AdvancedMarker
                      position={{ lat: place.lat, lng: place.lng }}
                      title={place.name}
                      zIndex={isSelected ? 50 : 10}
                      onClick={() => handleMarkerSelect(place)}
                    >
                      <Pin
                        background={isSelected ? '#EF4444' : '#FFFFFF'}
                        borderColor={isSelected ? '#FFFFFF' : '#007AFF'}
                        glyphColor={isSelected ? '#FFFFFF' : '#007AFF'}
                        scale={isSelected ? 1.25 : 0.92}
                      />
                    </AdvancedMarker>

                    {infoPlaceId === place.id && (
                      <InfoWindow
                        position={{ lat: place.lat, lng: place.lng }}
                        onCloseClick={() => setInfoPlaceId(null)}
                      >
                        <div className="p-1 font-sans max-w-[200px]">
                          <p className="text-xs font-extrabold text-gray-900">{place.name}</p>
                          <p className="text-[10px] text-gray-500">{place.formattedAddress || place.category}</p>
                        </div>
                      </InfoWindow>
                    )}
                  </React.Fragment>
                );
              })}
            </GoogleMapCanvas>
          </MyJpgMapsProvider>
        )}

        {/* Map Top Badge */}
        <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 items-start">
          <div className="bg-white/95 dark:bg-[#0B1730]/95 backdrop-blur-xs border border-sky-200/70 dark:border-sky-800/50 rounded-full px-3 py-1 shadow-xs flex items-center gap-1.5 text-xs font-bold text-[#007AFF] dark:text-sky-300">
            <MapPin className="w-3.5 h-3.5 text-[#007AFF] dark:text-sky-400" />
            <span>{manualOrigin ? `From ${manualOrigin.label}` : isSimulating ? 'Test Location' : 'Live GPS Map'}</span>
          </div>
          {isGpsMissing && (
            <button
              type="button"
              onClick={() => setShowOriginPicker(true)}
              className="bg-amber-50/95 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-700/60 rounded-full px-2.5 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-200 shadow-xs cursor-pointer"
            >
              GPS denied — Choose start point
            </button>
          )}
        </div>

        {/* Right Zoom / GPS Controls */}
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => triggerCamera({ type: 'zoomIn' })}
            className="w-8 h-8 rounded-xl bg-white/95 dark:bg-[#0B1730]/95 border border-sky-200/60 dark:border-white/10 flex items-center justify-center shadow-sm text-gray-700 dark:text-gray-200 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => triggerCamera({ type: 'zoomOut' })}
            className="w-8 h-8 rounded-xl bg-white/95 dark:bg-[#0B1730]/95 border border-sky-200/60 dark:border-white/10 flex items-center justify-center shadow-sm text-gray-700 dark:text-gray-200 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setManualOrigin(null);
              triggerCamera({ type: 'pan', center: { lat: userLat, lng: userLng }, zoom: 14 });
            }}
            className="w-8 h-8 rounded-xl bg-white/95 dark:bg-[#0B1730]/95 border border-sky-200/60 dark:border-white/10 flex items-center justify-center shadow-sm text-[#007AFF] cursor-pointer"
            title="Recenter on your location"
          >
            <Crosshair className="w-4 h-4" />
          </button>
          {hasNativeBridge && (
            <button
              type="button"
              onClick={handleOpenNativeMap}
              className="w-8 h-8 rounded-xl bg-[#007AFF] text-white flex items-center justify-center shadow-sm cursor-pointer"
              title="Open Native Android Google Maps"
            >
              <Smartphone className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Manual Start Location Picker Popover */}
        {showOriginPicker && (
          <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl bg-white/98 dark:bg-[#0B1730]/98 border border-sky-200 dark:border-sky-800/60 p-3 shadow-lg space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">Choose Starting Point</p>
              <button
                type="button"
                onClick={() => setShowOriginPicker(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setManualOrigin(null);
                  setShowOriginPicker(false);
                  if (selectedPlace && showRoute) void computeRouteToSelected(selectedPlace, travelMode, userLat, userLng);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  !manualOrigin
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-sky-50 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                Use GPS
              </button>
              {quickOrigins.map((o) => (
                <button
                  type="button"
                  key={o.id}
                  onClick={() => {
                    setManualOrigin({ label: o.label, lat: o.lat, lng: o.lng });
                    setShowOriginPicker(false);
                    if (selectedPlace) {
                      setShowRoute(true);
                      void computeRouteToSelected(selectedPlace, travelMode, o.lat, o.lng);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    manualOrigin?.label === o.label
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-sky-50 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Inline Route Travel Mode Strip + Real Distance/ETA + Turn-by-Turn */}
      {showRoute && selectedPlace && (
        <div className="px-3 py-2.5 bg-sky-50/80 dark:bg-[#0B1730] border-t border-sky-200/70 dark:border-sky-900/50 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'DRIVE', label: 'Drive', icon: <Car className="w-3 h-3" /> },
                  { id: 'TWO_WHEELER', label: 'Bike', icon: <Navigation className="w-3 h-3" /> },
                  { id: 'WALK', label: 'Walk', icon: <Footprints className="w-3 h-3" /> },
                  { id: 'BICYCLE', label: 'Cycle', icon: <Bike className="w-3 h-3" /> }
                ] as const
              ).map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => {
                    setTravelMode(m.id);
                    void computeRouteToSelected(selectedPlace, m.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                    travelMode === m.id
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-white dark:bg-[#13284D] text-slate-700 dark:text-slate-200 border border-sky-200/70 dark:border-sky-800/40'
                  }`}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowOriginPicker((v) => !v)}
                className="px-2 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-[#13284D] border border-sky-200/70 dark:border-sky-800/40 text-[#007AFF] dark:text-sky-300 cursor-pointer"
              >
                Start point
              </button>
              <button
                type="button"
                onClick={handleToggleRoute}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Close route"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {isRouting ? (
            <div className="flex items-center gap-2 text-xs font-bold text-[#007AFF] dark:text-sky-400 py-0.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Calculating verified road route…</span>
            </div>
          ) : routeError ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 px-2.5 py-2">
              <div className="flex items-start gap-1.5 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 leading-snug">
                  {routeError}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void computeRouteToSelected(selectedPlace, travelMode)}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            routeSummary && (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-slate-900 dark:text-white">{routeSummary.dur}</span>
                  <span className="text-xs font-bold text-[#007AFF] dark:text-sky-400">({routeSummary.dist})</span>
                </div>
                {routeSteps.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSteps((s) => !s)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#007AFF] dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    <span>Directions ({routeSteps.length})</span>
                    {showSteps ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>
            )
          )}

          {showSteps && routeSteps.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-xl bg-white dark:bg-[#071126] border border-sky-200/70 dark:border-sky-900/50 divide-y divide-slate-100 dark:divide-white/5">
              {routeSteps.map((step, idx) => (
                <div key={idx} className="px-3 py-2 flex items-start gap-2 text-[11px]">
                  <span className="w-5 h-5 rounded-full bg-sky-100 dark:bg-[#13284D] text-[#007AFF] dark:text-sky-300 font-bold flex items-center justify-center shrink-0 text-[10px]">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                      {step.navigationInstruction?.instructions || step.navigationInstruction?.maneuver || 'Continue along the route'}
                    </p>
                    {typeof step.distanceMeters === 'number' && step.distanceMeters > 0 && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatRouteDistance(step.distanceMeters)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {(travelMode === 'WALK' || travelMode === 'BICYCLE') && (
            <div className="flex items-start gap-1 text-[10px] text-amber-800 dark:text-amber-300">
              <Info className="w-3 h-3 shrink-0 mt-0.5" />
              <span>
                Walking and bicycling routes are in beta and might sometimes be missing sidewalks, pedestrian paths, or bike paths.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Bottom Place Card Preview */}
      {selectedPlace && (
        <div
          onClick={() => onSelectPlace(selectedPlace)}
          className="p-3 bg-white dark:bg-[#0D1A33] border-t border-sky-200/70 dark:border-sky-900/50 flex items-center gap-3 cursor-pointer hover:bg-sky-50/40 dark:hover:bg-[#13284D]/50 transition-colors"
        >
          <div className="w-14 h-14 rounded-xl bg-sky-50 dark:bg-[#13284D] overflow-hidden shrink-0 border border-sky-200/60 dark:border-sky-800/50 flex items-center justify-center">
            {selectedPlace.photoUrl ? (
              <img
                src={selectedPlace.photoUrl}
                alt={selectedPlace.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <MapPin className="w-5 h-5 text-rose-500" />
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-0.5">
            <div className="flex items-center gap-1 text-[11px] font-bold text-[#007AFF] dark:text-sky-300">
              <span className="truncate">{selectedPlace.subcategory || selectedPlace.category}</span>
              {selectedPlace.rating > 0 && (
                <>
                  <span>•</span>
                  <div className="flex items-center text-amber-600 dark:text-amber-400 shrink-0">
                    <Star className="w-3 h-3 fill-current inline" />
                    <span className="ml-0.5">{selectedPlace.rating.toFixed(1)}</span>
                  </div>
                </>
              )}
            </div>

            <h4 className="text-xs font-extrabold text-gray-900 dark:text-white truncate">
              {selectedPlace.name}
            </h4>

            <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
              {selectedPlace.formattedAddress}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleRoute();
              }}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${
                showRoute
                  ? 'bg-[#007AFF] text-white'
                  : 'bg-sky-50 dark:bg-[#13284D] text-[#007AFF] dark:text-sky-300'
              }`}
              title="Route Here"
            >
              <Navigation className="w-3 h-3" />
              <span>Route</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectPlace(selectedPlace);
              }}
              className="w-8 h-8 rounded-full bg-sky-50 dark:bg-[#13284D] text-[#007AFF] dark:text-sky-300 flex items-center justify-center shrink-0 hover:scale-105 transition-transform cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
