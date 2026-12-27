import React, { useEffect, useMemo, useRef } from 'react';
import {
  addProtocol,
  GeolocateControl,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
import mapLibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { Feature, FeatureCollection, GeoJsonProperties, Point, Polygon } from 'geojson';
import { PMTiles, Protocol } from 'pmtiles';
import { layers, namedFlavor } from '@protomaps/basemaps';
import 'maplibre-gl/dist/maplibre-gl.css';

const protocol = new Protocol();
let pmtilesProtocolRegistered = false;
const packagedArchives = new Set<string>();

function registerPackagedArchive(url: string) {
  if (new URL(url).hostname !== 'appassets.androidplatform.net' || packagedArchives.has(url)) return;
  packagedArchives.add(url);
  let bytes: Promise<ArrayBuffer> | undefined;
  protocol.add(new PMTiles({
    getKey: () => url,
    async getBytes(offset, length) {
      bytes ??= fetch(url).then(response => {
        if (!response.ok) throw new Error('Bundled map archive is unavailable.');
        return response.arrayBuffer();
      }).catch(error => {
        bytes = undefined;
        throw error;
      });
      return { data: (await bytes).slice(offset, offset + length) };
    },
  }));
}
setWorkerUrl(mapLibreWorkerUrl);

export interface LocalMapPlace {
  id: string;
  name: string;
  lat?: number;
  lng?: number;
  category?: string;
  locality?: string;
}

export interface MapLibreLocalMapProps {
  places: LocalMapPlace[];
  center: { lat: number; lng: number };
  userLocation?: { lat: number; lng: number; accuracyM?: number } | null;
  isDarkMode?: boolean;
  language?: 'en' | 'bn';
  selectedPlaceId?: string | null;
  routeCoordinates?: Array<[number, number]>;
  onSelectPlace?: (place: LocalMapPlace) => void;
  className?: string;
  zoom?: number;
  onMoveStart?: () => void;
  pinPicker?: boolean;
  hidePoiLabels?: boolean;
  onAreaChange?: (point: { lat: number; lng: number }) => void;
  onMapStatus?: (status: 'loading' | 'ready' | 'error', detail?: string) => void;
}

const SOURCE_ID = 'myjpg-places';
const ROUTE_SOURCE_ID = 'myjpg-route';
const USER_SOURCE_ID = 'myjpg-user-location';

function toPlaceCollection(places: LocalMapPlace[]): FeatureCollection<Point, GeoJsonProperties> {
  return {
    type: 'FeatureCollection',
    features: places.flatMap((place): Array<Feature<Point, GeoJsonProperties>> => {
      if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return [];
      return [{
        type: 'Feature',
        id: place.id,
        geometry: { type: 'Point', coordinates: [place.lng as number, place.lat as number] },
        properties: { id: place.id, name: place.name, category: place.category || '', locality: place.locality || '' },
      }];
    }),
  };
}

function userLocationFeatures(location: MapLibreLocalMapProps['userLocation']): FeatureCollection<Point | Polygon> {
  const features: FeatureCollection<Point | Polygon>['features'] = [];
  if (location && validCoordinate(location.lat) && validCoordinate(location.lng)) {
    const { lat, lng, accuracyM } = location;
    const radians = Math.PI / 180;
    features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: {} });
    if (accuracyM && accuracyM > 0 && accuracyM <= 5000 && Math.abs(lat) < 85) {
      const radius = accuracyM / 6_371_000;
      const latitude = lat * radians;
      const ring = Array.from({ length: 65 }, (_, index) => {
        const bearing = (index % 64) * Math.PI / 32;
        const nextLat = Math.asin(Math.sin(latitude) * Math.cos(radius) + Math.cos(latitude) * Math.sin(radius) * Math.cos(bearing));
        const nextLng = lng + Math.atan2(Math.sin(bearing) * Math.sin(radius) * Math.cos(latitude),
          Math.cos(radius) - Math.sin(latitude) * Math.sin(nextLat)) / radians;
        return [nextLng, nextLat / radians];
      });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} });
    }
  }
  return { type: 'FeatureCollection', features };
}

function validCoordinate(value: number): boolean {
  return Number.isFinite(value);
}

export const MapLibreLocalMap: React.FC<MapLibreLocalMapProps> = ({
  places,
  center,
  userLocation,
  isDarkMode = false,
  language = 'en',
  selectedPlaceId,
  routeCoordinates = [],
  onSelectPlace,
  className = 'w-full h-full',
  zoom = 14,
  onMapStatus,
  onAreaChange,
  onMoveStart,
  pinPicker = false,
  hidePoiLabels = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const placesRef = useRef(places);
  const placesCollection = useMemo(() => toPlaceCollection(places), [places]);
  const placeCollectionRef = useRef(placesCollection);
  const userLocationRef = useRef(userLocation);
  const routeCoordinatesRef = useRef(routeCoordinates);
  const selectedPlaceIdRef = useRef(selectedPlaceId);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const onAreaChangeRef = useRef(onAreaChange);
  onAreaChangeRef.current = onAreaChange;
  const onMoveStartRef = useRef(onMoveStart);
  onMoveStartRef.current = onMoveStart;
  const onMapStatusRef = useRef(onMapStatus);
  placesRef.current = places;
  placeCollectionRef.current = placesCollection;
  userLocationRef.current = userLocation;
  routeCoordinatesRef.current = routeCoordinates;
  selectedPlaceIdRef.current = selectedPlaceId;
  onSelectPlaceRef.current = onSelectPlace;
  onMapStatusRef.current = onMapStatus;
  placeCollectionRef.current = placesCollection;
  const archiveUrl = (import.meta.env.VITE_JALPAIGURI_PMTILES_URL as string | undefined)?.trim() || new URL(location.hostname === 'appassets.androidplatform.net' ? '/assets/www/maps/jalpaiguri.pmtiles' : '/maps/jalpaiguri.pmtiles', location.href).href;
  const mapStyle = useMemo(() => ({
    version: 8 as const,
    glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
    sources: {
      myjpg: {
        type: 'vector' as const,
        url: `pmtiles://${archiveUrl}`,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · <a href="https://github.com/protomaps/basemaps">Protomaps</a>',
      },
    },
    layers: layers('myjpg', namedFlavor(isDarkMode ? 'dark' : 'light'), { lang: language }).filter(layer => !hidePoiLabels || !('source-layer' in layer && layer['source-layer'] === 'pois')),
  }), [archiveUrl, hidePoiLabels, isDarkMode, language]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    if (!pmtilesProtocolRegistered) {
      addProtocol('pmtiles', protocol.tile);
      pmtilesProtocolRegistered = true;
    }

    registerPackagedArchive(archiveUrl);
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
      container: containerRef.current,
      style: mapStyle,
      center: [center.lng, center.lat],
      zoom,
      attributionControl: {},
      cooperativeGestures: !pinPicker,
      maxTileCacheSize: 64,
      });
    } catch {
      onMapStatusRef.current?.('error');
      return;
    }
    map.on('movestart', () => onMoveStartRef.current?.());
    map.on('moveend', () => {
      const { lat, lng } = map.getCenter();
      onAreaChangeRef.current?.({ lat, lng });
    });
    onMapStatusRef.current?.('loading');
    mapRef.current = map;
    map.on('idle', () => {
      if (map.getSource('myjpg') && map.isSourceLoaded('myjpg')) onMapStatusRef.current?.('ready');
    });
    map.on('error', (event) => {
      if (pinPicker && /glyph|sprite|fontstack/i.test(event.error.message)) return;
      onMapStatusRef.current?.('error', event.error.message);
    });
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left');
    if (!pinPicker) map.addControl(new GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: false,
      showUserLocation: false,
    }), 'top-right');

    const installOverlayLayers = () => {
      if (!map.getSource(SOURCE_ID)) {
        map.addSource(SOURCE_ID, { type: 'geojson', data: placeCollectionRef.current, cluster: true, clusterRadius: 44, clusterMaxZoom: 15 });
        map.addLayer({
          id: 'myjpg-place-clusters', type: 'circle', source: SOURCE_ID, filter: ['has', 'point_count'],
          paint: { 'circle-color': isDarkMode ? '#38BDF8' : '#0284C7', 'circle-radius': ['step', ['get', 'point_count'], 17, 8, 21, 30, 26], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' },
        });
        map.addLayer({
          id: 'myjpg-place-cluster-count', type: 'symbol', source: SOURCE_ID, filter: ['has', 'point_count'],
          layout: { 'text-field': ['concat', ['get', 'point_count_abbreviated'], ' places'], 'text-size': 11 },
          paint: { 'text-color': '#fff' },
        });
        map.addLayer({
          id: 'myjpg-place-points', type: 'circle', source: SOURCE_ID, filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': ['case', ['==', ['get', 'id'], selectedPlaceIdRef.current || ''], '#0F172A', '#0284C7'],
            'circle-radius': ['case', ['==', ['get', 'id'], selectedPlaceIdRef.current || ''], 9, 6],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#fff',
          },
        });
      }
      if (!map.getSource(USER_SOURCE_ID)) {
        map.addSource(USER_SOURCE_ID, { type: 'geojson', data: userLocationFeatures(userLocationRef.current) });
        map.addLayer({ id: 'myjpg-location-accuracy', type: 'fill', source: USER_SOURCE_ID,
          filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#2563EB', 'fill-opacity': 0.2, 'fill-outline-color': '#2563EB' } });
        map.addLayer({ id: 'myjpg-user-dot', type: 'circle', source: USER_SOURCE_ID, filter: ['==', ['geometry-type'], 'Point'],
          paint: { 'circle-radius': 7, 'circle-color': '#2563EB', 'circle-stroke-width': 3, 'circle-stroke-color': '#fff' } });
      }
      if (!map.getSource(ROUTE_SOURCE_ID)) {
        const route = routeCoordinatesRef.current;
        map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: {
          type: 'FeatureCollection',
          features: route.length > 1 ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: route }, properties: {} }] : [],
        } });
        map.addLayer({ id: 'myjpg-route-line', type: 'line', source: ROUTE_SOURCE_ID, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#007AFF', 'line-width': 5, 'line-opacity': 0.9 } });
      }
      (map.getSource(SOURCE_ID) as GeoJSONSource | undefined)?.setData(placeCollectionRef.current);
    };

    map.on('style.load', installOverlayLayers);
    map.on('click', (event) => {
      if (!map.getLayer('myjpg-place-points')) return;
      const feature = map.queryRenderedFeatures(event.point, { layers: ['myjpg-place-points'] })[0];
      const id = String(feature?.properties?.id || '');
      const place = placesRef.current.find((candidate) => candidate.id === id);
      if (!place || !feature || feature.geometry.type !== 'Point') return;
      onSelectPlaceRef.current?.(place);
      popupRef.current?.remove();
      const content = document.createElement('div');
      content.className = 'myjpg-map-popup';
      const title = document.createElement('strong');
      title.textContent = place.name;
      content.appendChild(title);
      if (place.category || place.locality) {
        const detail = document.createElement('div');
        detail.textContent = [place.category, place.locality].filter(Boolean).join(' · ');
        content.appendChild(detail);
      }
      popupRef.current = new Popup({ closeButton: true, maxWidth: '240px' })
        .setLngLat(feature.geometry.coordinates as [number, number])
        .setDOMContent(content)
        .addTo(map);
    });
    map.on('click', (event) => {
      if (!map.getLayer('myjpg-place-clusters')) return;
      const feature = map.queryRenderedFeatures(event.point, { layers: ['myjpg-place-clusters'] })[0];
      if (!feature) return;
      const clusterId = Number(feature?.properties?.cluster_id);
      const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
      if (!source || !Number.isFinite(clusterId)) return;
      void source.getClusterExpansionZoom(clusterId).then((nextZoom) => {
        if (feature.geometry.type === 'Point') {
          map.easeTo({ center: feature.geometry.coordinates as [number, number], zoom: nextZoom });
        }
      }).catch(() => {});
    });
    map.on('mousemove', (event) => {
      const interactiveLayers = ['myjpg-place-points', 'myjpg-place-clusters'].filter((id) => map.getLayer(id));
      const interactive = interactiveLayers.length > 0 && map.queryRenderedFeatures(event.point, { layers: interactiveLayers }).length > 0;
      map.getCanvas().style.cursor = interactive ? 'pointer' : '';
    });

    return () => {
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // Initial map owns its handlers; the following effects keep data and style fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(mapStyle);
  }, [mapStyle]);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (source) source.setData(placesCollection);
  }, [placesCollection]);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource(USER_SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(userLocationFeatures(userLocation));
  }, [userLocation?.lat, userLocation?.lng, userLocation?.accuracyM]);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource(ROUTE_SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData({
      type: 'FeatureCollection',
      features: routeCoordinates.length > 1
        ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: routeCoordinates }, properties: {} }]
        : [],
    });
  }, [routeCoordinates]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getLayer('myjpg-place-points')) return;
    map.setPaintProperty('myjpg-place-points', 'circle-color', ['case', ['==', ['get', 'id'], selectedPlaceId || ''], '#0F172A', '#0284C7']);
    map.setPaintProperty('myjpg-place-points', 'circle-radius', ['case', ['==', ['get', 'id'], selectedPlaceId || ''], 9, 6]);
  }, [selectedPlaceId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !validCoordinate(center.lat) || !validCoordinate(center.lng)) return;
    const previous = map.getCenter();
    if (previous.lat === center.lat && previous.lng === center.lng) return;
    map.easeTo({ center: [center.lng, center.lat], duration: 350 });
  }, [center.lat, center.lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlaceId) return;
    const place = places.find((candidate) => candidate.id === selectedPlaceId);
    if (place && validCoordinate(place.lat ?? NaN) && validCoordinate(place.lng ?? NaN)) {
      map.easeTo({ center: [place.lng!, place.lat!], duration: 300 });
    }
  }, [selectedPlaceId, places]);

  return <div ref={containerRef} className={className} aria-label="OpenStreetMap powered Jalpaiguri map" />;
};
