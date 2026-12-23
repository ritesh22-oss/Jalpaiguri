import React, { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import apiClient, { RouteStepSummary } from '../../services/apiClient';
import { decodePolyline } from '../../utils/googleMapsHelpers';
import { computeAdaptiveRoutePadding, clampRouteFitZoom, computePointsSpanMeters } from '../../utils/mapCamera';

export type SupportedTravelMode = 'DRIVE' | 'WALK' | 'TWO_WHEELER';

export interface ComputedRouteResult {
  distanceMeters: number;
  durationText: string;
  steps: RouteStepSummary[];
  travelMode: SupportedTravelMode;
}

function formatDurationMs(ms: number): string {
  const secs = Math.max(1, Math.round(ms / 1000));
  if (secs < 60) return `${secs} sec`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

function formatDurationIso(durationStr?: string): string {
  if (!durationStr) return '';
  const seconds = parseInt(durationStr.replace('s', ''), 10);
  if (Number.isNaN(seconds)) return durationStr;
  return formatDurationMs(seconds * 1000);
}

/**
 * Toggles the native Google Maps TrafficLayer overlay on the active map.
 */
export const TrafficLayerOverlay: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const layerRef = useRef<google.maps.TrafficLayer | null>(null);

  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!enabled) {
      if (layerRef.current) {
        layerRef.current.setMap(null);
      }
      return;
    }
    if (!layerRef.current) {
      layerRef.current = new mapsLib.TrafficLayer();
    }
    layerRef.current.setMap(map);
    return () => {
      layerRef.current?.setMap(null);
    };
  }, [map, mapsLib, enabled]);

  return null;
};

/**
 * Applies mapTypeId and 3D vector tilt safely without remounting the <Map> instance.
 */
export const MapAppearanceController: React.FC<{
  mapLayer: 'standard' | 'satellite';
  is3DEnabled: boolean;
}> = ({ mapLayer, is3DEnabled }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapLayer === 'satellite' ? 'hybrid' : 'roadmap');
  }, [map, mapLayer]);

  useEffect(() => {
    if (!map) return;
    if (is3DEnabled) {
      map.setTilt(55);
      if ((map.getZoom() ?? 14) < 16.5) {
        map.setZoom(17);
      }
    } else {
      map.setTilt(0);
      map.setHeading(0);
    }
  }, [map, is3DEnabled]);

  return null;
};

interface ModernRouteControllerProps {
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  travelMode: SupportedTravelMode;
  retryKey?: number;
  topInsetPx?: number;
  bottomInsetPx?: number;
  onLoadingChange?: (loading: boolean) => void;
  onRouteReady?: (result: ComputedRouteResult | null) => void;
  onRouteError?: (message: string | null) => void;
}

/**
 * Computes and renders authentic road routes using modern `routesLib.Route.computeRoutes()`
 * (with server Routes API v2 proxy fallback if the JS SDK routes library fails).
 * NEVER renders fake straight-line approximations.
 */
export const ModernRouteController: React.FC<ModernRouteControllerProps> = ({
  origin,
  destination,
  travelMode,
  retryKey = 0,
  topInsetPx = 100,
  bottomInsetPx = 220,
  onLoadingChange,
  onRouteReady,
  onRouteError
}) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; abort: AbortController } | null>(null);

  const onLoadingRef = useRef(onLoadingChange);
  const onReadyRef = useRef(onRouteReady);
  const onErrorRef = useRef(onRouteError);
  useEffect(() => {
    onLoadingRef.current = onLoadingChange;
    onReadyRef.current = onRouteReady;
    onErrorRef.current = onRouteError;
  });

  const originKey = origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng)
    ? `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}`
    : '';
  const destKey = destination && Number.isFinite(destination.lat) && Number.isFinite(destination.lng)
    ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`
    : '';

  const clearPolylines = () => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  };

  useEffect(() => {
    if (!map || !originKey || !destKey || !origin || !destination) {
      inFlightRef.current?.abort.abort();
      inFlightRef.current = null;
      lastFetchedKeyRef.current = null;
      clearPolylines();
      onReadyRef.current?.(null);
      onErrorRef.current?.(null);
      onLoadingRef.current?.(false);
      return;
    }

    const requestKey = `${originKey}->${destKey}:${travelMode}#${retryKey}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    inFlightRef.current?.abort.abort();
    const abort = new AbortController();
    inFlightRef.current = { key: requestKey, abort };

    clearPolylines();
    onErrorRef.current?.(null);
    onLoadingRef.current?.(true);

    const fitPointsToMap = (points: Array<{ lat: number; lng: number }>, nativeViewport?: google.maps.LatLngBounds | null) => {
      if (cancelled) return;
      try {
        const rect = map.getDiv()?.getBoundingClientRect();
        const basePad = computeAdaptiveRoutePadding(rect?.width || 360, rect?.height || 640);
        const padding = {
          top: Math.min(Math.max(basePad.top, topInsetPx), Math.floor((rect?.height || 640) * 0.35)),
          bottom: Math.min(Math.max(basePad.bottom, bottomInsetPx), Math.floor((rect?.height || 640) * 0.42)),
          left: Math.max(24, basePad.left),
          right: Math.max(24, basePad.right)
        };

        if (nativeViewport) {
          map.fitBounds(nativeViewport, padding);
          return;
        }
        if (points.length >= 2 && typeof google !== 'undefined' && google.maps?.LatLngBounds) {
          const bounds = new google.maps.LatLngBounds();
          points.forEach((pt) => bounds.extend(pt));
          const spanMeters = computePointsSpanMeters(points);
          google.maps.event.addListenerOnce(map, 'idle', () => {
            if (cancelled) return;
            const settled = map.getZoom();
            const clamped = clampRouteFitZoom(settled, spanMeters);
            if (clamped !== null && settled !== clamped) {
              map.setZoom(clamped);
            }
          });
          map.fitBounds(bounds, padding);
        }
      } catch {
        // Ignore transient unmounted map errors
      }
    };

    const run = async () => {
      let succeeded = false;

      // 1. Primary path: modern client-side Route.computeRoutes() via useMapsLibrary('routes')
      if (routesLib?.Route?.computeRoutes) {
        try {
          const sdkMode: google.maps.TravelModeString =
            travelMode === 'WALK' ? 'WALKING' : travelMode === 'TWO_WHEELER' ? 'TWO_WHEELER' : 'DRIVING';
          const { routes } = await routesLib.Route.computeRoutes({
            origin: { lat: origin.lat, lng: origin.lng },
            destination: { lat: destination.lat, lng: destination.lng },
            travelMode: sdkMode,
            fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs', 'localizedValues']
          });

          if (cancelled) return;
          const primary = routes?.[0];
          if (primary) {
            const newLines = primary.createPolylines();
            newLines.forEach((polyline: google.maps.Polyline) => {
              polyline.setOptions({
                strokeColor: '#1A73E8',
                strokeOpacity: 0.96,
                strokeWeight: 6,
                zIndex: 41
              });
              polyline.setMap(map);
            });
            polylinesRef.current = newLines;

            const pathPoints = (primary.path || [])
              .map((p: any) => ({
                lat: typeof p?.lat === 'function' ? p.lat() : Number(p?.lat),
                lng: typeof p?.lng === 'function' ? p.lng() : Number(p?.lng)
              }))
              .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

            fitPointsToMap(
              pathPoints.length >= 2 ? pathPoints : [origin, destination],
              primary.viewport ?? null
            );

            const steps: RouteStepSummary[] = (primary.legs?.[0]?.steps || []).map((st) => ({
              distanceMeters: st.distanceMeters,
              navigationInstruction: {
                maneuver: st.maneuver || undefined,
                instructions: st.instructions || undefined
              }
            }));

            const durationText =
              primary.localizedValues?.duration ||
              (typeof primary.durationMillis === 'number' ? formatDurationMs(primary.durationMillis) : '');

            lastFetchedKeyRef.current = requestKey;
            onReadyRef.current?.({
              distanceMeters: primary.distanceMeters ?? 0,
              durationText,
              steps,
              travelMode
            });
            succeeded = true;
          }
        } catch {
          // Fall through cleanly to backend Routes API v2 proxy
        }
      }

      // 2. Deterministic server-side Routes API v2 proxy fallback (same real Google Routes data)
      if (!succeeded && !cancelled) {
        try {
          const res = await apiClient.computeRoute(
            {
              origin: { lat: origin.lat, lng: origin.lng },
              destination: { lat: destination.lat, lng: destination.lng },
              travelMode
            },
            { signal: abort.signal }
          );
          if (cancelled) return;

          const first = res.routes?.[0];
          const encoded = first?.polyline?.encodedPolyline;
          if (!encoded || !mapsLib) {
            throw new Error('No road route was found between these points.');
          }
          const decoded = decodePolyline(encoded);
          if (decoded.length < 2) {
            throw new Error('No road route geometry was returned.');
          }

          const outline = new mapsLib.Polyline({
            path: decoded,
            map,
            strokeColor: '#1E40AF',
            strokeOpacity: 0.35,
            strokeWeight: 10,
            geodesic: true,
            clickable: false,
            zIndex: 40
          });
          const line = new mapsLib.Polyline({
            path: decoded,
            map,
            strokeColor: '#1A73E8',
            strokeOpacity: 0.96,
            strokeWeight: 6,
            geodesic: true,
            clickable: false,
            zIndex: 41
          });
          polylinesRef.current = [outline, line];
          fitPointsToMap(decoded, null);

          lastFetchedKeyRef.current = requestKey;
          onReadyRef.current?.({
            distanceMeters: first?.distanceMeters ?? 0,
            durationText: formatDurationIso(first?.duration),
            steps: first?.legs?.[0]?.steps || [],
            travelMode
          });
          succeeded = true;
        } catch (err: any) {
          if (cancelled || abort.signal.aborted) return;
          lastFetchedKeyRef.current = requestKey;
          onReadyRef.current?.(null);
          onErrorRef.current?.(err?.message || 'Unable to calculate route right now.');
        }
      }

      if (!cancelled) {
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        onLoadingRef.current?.(false);
      }
    };

    void run();

    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [map, mapsLib, routesLib, originKey, destKey, travelMode, retryKey, topInsetPx, bottomInsetPx]);

  useEffect(() => {
    return () => {
      inFlightRef.current?.abort.abort();
      clearPolylines();
    };
  }, []);

  return null;
};
