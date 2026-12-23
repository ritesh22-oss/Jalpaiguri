import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { AdvancedMarker, Pin, useMap } from '@vis.gl/react-google-maps';
import { MarkerClusterer, type Marker } from '@googlemaps/markerclusterer';
import { ExplorePlaceItem } from '../../types';

interface ClusteredAdvancedMarkersProps {
  places: ExplorePlaceItem[];
  selectedPlaceId?: string | null;
  accentColor?: string;
  onSelectPlace: (place: ExplorePlaceItem) => void;
}

/**
 * Memoized AdvancedMarker clustering wrapper using @googlemaps/markerclusterer.
 * Uses native AdvancedMarkerElement instances (zero legacy google.maps.Marker usage).
 */
export const ClusteredAdvancedMarkers: React.FC<ClusteredAdvancedMarkersProps> = React.memo(
  ({ places, selectedPlaceId, accentColor = '#007AFF', onSelectPlace }) => {
    const map = useMap();
    const markersRef = useRef<Record<string, Marker>>({});
    const clustererRef = useRef<MarkerClusterer | null>(null);
    const syncFrameRef = useRef<number | null>(null);

    const scheduleClusterSync = useCallback(() => {
      if (syncFrameRef.current !== null) return;
      syncFrameRef.current = window.requestAnimationFrame(() => {
        syncFrameRef.current = null;
        const clusterer = clustererRef.current;
        if (!clusterer) return;
        clusterer.clearMarkers();
        const activeMarkers = Object.values(markersRef.current);
        if (activeMarkers.length > 0) {
          clusterer.addMarkers(activeMarkers);
        }
      });
    }, []);

    useEffect(() => {
      if (!map) return;
      const clusterer = new MarkerClusterer({
        map,
        renderer: {
          render: ({ count, position }) => {
            const el = document.createElement('div');
            el.style.width = count >= 20 ? '44px' : '38px';
            el.style.height = count >= 20 ? '44px' : '38px';
            el.style.borderRadius = '9999px';
            el.style.background = '#007AFF';
            el.style.color = '#FFFFFF';
            el.style.border = '3px solid #FFFFFF';
            el.style.boxShadow = '0 4px 12px rgba(0, 122, 255, 0.35)';
            el.style.display = 'flex';
            el.style.alignItems = 'center';
            el.style.justifyContent = 'center';
            el.style.fontSize = '13px';
            el.style.fontWeight = '800';
            el.style.fontFamily = 'system-ui, -apple-system, sans-serif';
            el.textContent = String(count);

            const AdvancedMarkerCtor = (google.maps as any)?.marker?.AdvancedMarkerElement;
            if (AdvancedMarkerCtor) {
              return new AdvancedMarkerCtor({
                position,
                content: el,
                zIndex: 100 + count
              });
            }
            return new google.maps.marker.AdvancedMarkerElement({
              position,
              content: el,
              zIndex: 100 + count
            });
          }
        }
      });
      clustererRef.current = clusterer;
      scheduleClusterSync();

      return () => {
        if (syncFrameRef.current !== null) {
          window.cancelAnimationFrame(syncFrameRef.current);
          syncFrameRef.current = null;
        }
        clusterer.clearMarkers();
        clusterer.setMap(null);
        clustererRef.current = null;
      };
    }, [map, scheduleClusterSync]);

    const validPlaceIds = useMemo(() => new Set(places.map((p) => p.id)), [places]);

    useEffect(() => {
      let removed = false;
      for (const id of Object.keys(markersRef.current)) {
        if (!validPlaceIds.has(id)) {
          delete markersRef.current[id];
          removed = true;
        }
      }
      if (removed) scheduleClusterSync();
    }, [validPlaceIds, scheduleClusterSync]);

    const setMarkerRef = useCallback(
      (marker: google.maps.marker.AdvancedMarkerElement | null, id: string, isSelected: boolean) => {
        if (isSelected) {
          // Keep the currently selected destination pin outside clusters so it's always visible
          if (markersRef.current[id]) {
            delete markersRef.current[id];
            scheduleClusterSync();
          }
          return;
        }
        if (marker) {
          if (markersRef.current[id] !== marker) {
            markersRef.current[id] = marker;
            scheduleClusterSync();
          }
        } else if (markersRef.current[id]) {
          delete markersRef.current[id];
          scheduleClusterSync();
        }
      },
      [scheduleClusterSync]
    );

    return (
      <>
        {places.map((place) => {
          const isSelected = place.id === selectedPlaceId;
          return (
            <AdvancedMarker
              key={place.id}
              ref={(m) => setMarkerRef(m, place.id, isSelected)}
              position={{ lat: place.lat, lng: place.lng }}
              title={place.name}
              zIndex={isSelected ? 60 : 12}
              onClick={() => onSelectPlace(place)}
            >
              <Pin
                background={isSelected ? '#EF4444' : '#FFFFFF'}
                borderColor={isSelected ? '#FFFFFF' : accentColor}
                glyphColor={isSelected ? '#FFFFFF' : accentColor}
                scale={isSelected ? 1.25 : 0.92}
              />
            </AdvancedMarker>
          );
        })}
      </>
    );
  }
);
