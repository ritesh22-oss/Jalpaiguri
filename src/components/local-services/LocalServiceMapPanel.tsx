import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMapCanvas,
  Pin,
  useMap
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Navigation, Phone, X } from 'lucide-react';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';

export interface LocalServiceMapMarker {
  id: string;
  title: string;
  subtitle: string;
  address: string;
  lat: number;
  lng: number;
  colorHex: string;
  phone?: string;
  distanceText?: string;
  badgeText?: string;
  placeId?: string;
  isUrgent?: boolean;
  payload?: any;
}

export interface MapLegendEntry {
  label: string;
  colorClass: string;
}

const BoundsController: React.FC<{
  markers: LocalServiceMapMarker[];
  userLat: number;
  userLng: number;
  focusedId?: string | null;
}> = ({ markers, userLat, userLng, focusedId }) => {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    if (focusedId) {
      const target = markers.find((m) => m.id === focusedId);
      if (target) {
        map.panTo({ lat: target.lat, lng: target.lng });
        map.setZoom(16);
        return;
      }
    }
    if (typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    if (markers.length === 0) {
      map.panTo({ lat: userLat, lng: userLng });
      map.setZoom(14);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat: userLat, lng: userLng });
    markers.slice(0, 75).forEach((m) => {
      if (Number.isFinite(m.lat) && Number.isFinite(m.lng)) {
        bounds.extend({ lat: m.lat, lng: m.lng });
      }
    });
    map.fitBounds(bounds, { top: 44, right: 32, bottom: 100, left: 32 });
  }, [map, markers, userLat, userLng, focusedId]);
  return null;
};

interface LocalServiceMapPanelProps {
  markers: LocalServiceMapMarker[];
  legend: MapLegendEntry[];
  userLat: number;
  userLng: number;
  isDarkMode: boolean;
  focusedId?: string | null;
  summaryText?: string;
  onSelectDetail: (marker: LocalServiceMapMarker) => void;
  onGetDirections: (marker: LocalServiceMapMarker) => void;
  onCall?: (phone: string) => void;
}

export const LocalServiceMapPanel: React.FC<LocalServiceMapPanelProps> = ({
  markers,
  legend,
  userLat,
  userLng,
  isDarkMode,
  focusedId,
  summaryText,
  onSelectDetail,
  onGetDirections,
  onCall
}) => {
  const { apiKey } = useGoogleMapsApiKey();
  const [selected, setSelected] = useState<LocalServiceMapMarker | null>(null);

  useEffect(() => {
    if (focusedId) {
      const hit = markers.find((m) => m.id === focusedId);
      if (hit) setSelected(hit);
    }
  }, [focusedId, markers]);

  const validMarkers = markers.filter(
    (m) => typeof m.lat === 'number' && typeof m.lng === 'number' && Number.isFinite(m.lat) && Number.isFinite(m.lng)
  );

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {legend.map((l) => (
          <span
            key={l.label}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/50 text-[10.5px] font-bold text-slate-700 dark:text-sky-100"
          >
            <span className={`w-2.5 h-2.5 rounded-full ${l.colorClass}`} />
            {l.label}
          </span>
        ))}
      </div>

      <div className="relative w-full h-[62vh] min-h-[380px] max-h-[600px] rounded-3xl overflow-hidden border border-sky-200/90 dark:border-sky-800/60 shadow-md bg-sky-50 dark:bg-[#0B172E]">
        <MyJpgMapsProvider apiKey={apiKey}>
          <GoogleMapCanvas
            mapId={DEFAULT_GOOGLE_MAP_ID}
            defaultCenter={{
              lat: Number.isFinite(userLat) ? userLat : JALPAIGURI_CORE_CENTER.lat,
              lng: Number.isFinite(userLng) ? userLng : JALPAIGURI_CORE_CENTER.lng
            }}
            defaultZoom={14}
            colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={true}
            internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
            className="w-full h-full"
          >
            {/* User Location */}
            <AdvancedMarker
              position={{ lat: userLat, lng: userLng }}
              title="Your location"
              zIndex={90}
            >
              <div className="relative flex items-center justify-center">
                <span className="w-7 h-7 rounded-full bg-sky-500/25 animate-ping absolute" />
                <span className="w-4 h-4 rounded-full bg-sky-600 border-2 border-white shadow-md relative" />
              </div>
            </AdvancedMarker>

            {validMarkers.slice(0, 120).map((m) => {
              const isSelected = selected?.id === m.id;
              return (
                <AdvancedMarker
                  key={m.id}
                  position={{ lat: m.lat, lng: m.lng }}
                  title={m.title}
                  onClick={() => setSelected(m)}
                  zIndex={isSelected ? 85 : m.isUrgent ? 60 : 25}
                >
                  <Pin
                    background={m.colorHex}
                    borderColor={isSelected ? '#0F172A' : '#FFFFFF'}
                    glyphColor="#FFFFFF"
                    scale={isSelected ? 1.22 : 0.96}
                  />
                </AdvancedMarker>
              );
            })}

            <BoundsController
              markers={validMarkers}
              userLat={userLat}
              userLng={userLng}
              focusedId={focusedId || selected?.id}
            />
          </GoogleMapCanvas>
        </MyJpgMapsProvider>

        {selected && (
          <div className="absolute left-3 right-3 bottom-3 z-20 rounded-2xl bg-white/95 dark:bg-[#0D1B36]/95 backdrop-blur-md border border-sky-200 dark:border-sky-700/60 shadow-xl p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      selected.isUrgent
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        : 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-200'
                    }`}
                  >
                    {selected.subtitle}
                  </span>
                  {selected.badgeText && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-50 dark:bg-cyan-950/50 text-cyan-800 dark:text-cyan-200">
                      {selected.badgeText}
                    </span>
                  )}
                  {selected.distanceText && (
                    <span className="text-[10px] font-bold text-slate-500 dark:text-sky-300/80">
                      • {selected.distanceText}
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white mt-1 leading-snug">
                  {selected.title}
                </h4>
                <p className="text-[11px] font-medium text-slate-600 dark:text-sky-200/80 flex items-start gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-sky-500 shrink-0 mt-0.5" />
                  <span>{selected.address}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="w-7 h-7 rounded-full bg-sky-50 dark:bg-[#132544] flex items-center justify-center text-slate-500 dark:text-sky-200 cursor-pointer shrink-0"
                aria-label="Close card"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onSelectDetail(selected)}
                className="py-2 rounded-xl bg-sky-50 dark:bg-[#142849] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Details</span>
              </button>
              {selected.phone && onCall ? (
                <button
                  type="button"
                  onClick={() => onCall(selected.phone!)}
                  className="py-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/50 text-cyan-800 dark:text-cyan-200 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call</span>
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => onGetDirections(selected)}
                className="py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-[11px] font-black flex items-center justify-center gap-1 shadow-sm cursor-pointer active:scale-95 transition-all"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Route</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="text-[10.5px] font-semibold text-slate-500 dark:text-sky-300/75 text-center">
        {summaryText || `${validMarkers.length} locations shown • Tap any pin for details and turn-by-turn routing`}
      </p>
    </div>
  );
};
