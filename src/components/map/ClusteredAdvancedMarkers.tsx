import { placeMarkerStyle } from './placeMarkerStyle';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { AdvancedMarker, useMap } from '@vis.gl/react-google-maps';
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
          render: ({ count, position, markers }) => {
            const labels = new Set(markers?.map(marker => (marker as google.maps.marker.AdvancedMarkerElement).title?.split(" · ")[0]));
            const label = labels.size === 1 ? [...labels][0] : "Nearby places";
            const title = `${count} places · ${label || "Nearby"}`;
            const el = document.createElement('div');
            el.style.padding = '0 9px';
            el.style.whiteSpace = 'nowrap';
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
            el.textContent = title;

            const AdvancedMarkerCtor = (google.maps as any)?.marker?.AdvancedMarkerElement;
            if (AdvancedMarkerCtor) {
              return new AdvancedMarkerCtor({
                position,
                title,
                content: el,
                zIndex: 100 + count
              });
            }
            return new google.maps.marker.AdvancedMarkerElement({
              position,
              title,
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
          const { Icon, color, label, brand } = placeMarkerStyle(place.subcategory || place.category, place.name);
          return (
            <AdvancedMarker
              key={place.id}
              ref={(m) => setMarkerRef(m, place.id, isSelected)}
              position={{ lat: place.lat, lng: place.lng }}
              title={`${label} · ${place.name}`}
              zIndex={isSelected ? 60 : 12}
              onClick={() => onSelectPlace(place)}
            >
              <div className="flex items-center gap-1 rounded-full border-2 border-white px-2 py-1.5 font-bold text-white shadow-md"
                style={{ backgroundColor: color, outline: isSelected ? '3px solid #67e8f9' : undefined }}>
                <Icon className="size-4" aria-hidden />
                {brand && <span className="text-[10px]">{brand}</span>}
                {isSelected && <span className="max-w-36 truncate text-xs">{place.name}</span>}
              </div>
            </AdvancedMarker>
          );
        })}
      </>
    );
  }
);
