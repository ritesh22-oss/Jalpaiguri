import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMapCanvas,
  Pin,
  useMap
} from '@vis.gl/react-google-maps';
import {
  Navigation,
  Phone,
  X,
  Stethoscope,
  Pill,
  Hospital,
  Building2,
  FlaskConical,
  Ambulance,
  MapPin,
  ExternalLink
} from 'lucide-react';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';
import { HealthcareFacilityType } from '../../types/healthcare';

export interface HealthcareMapMarkerItem {
  id: string;
  kind: 'doctor_chamber' | HealthcareFacilityType;
  title: string;
  subtitle: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
  phone?: string;
  distanceText?: string;
  hasEmergency?: boolean;
  isVerified?: boolean;
  payloadType: 'doctor' | 'establishment';
  payloadId: string;
}

function getMarkerColors(item: HealthcareMapMarkerItem): { bg: string; border: string; glyph: string } {
  if (item.hasEmergency && (item.kind === 'government_hospital' || item.kind === 'hospital')) {
    return { bg: '#DC2626', border: '#FFFFFF', glyph: '#FFFFFF' }; // Red strictly for verified emergency
  }
  switch (item.kind) {
    case 'doctor_chamber':
      return { bg: '#0284C7', border: '#FFFFFF', glyph: '#FFFFFF' };
    case 'pharmacy':
      return { bg: '#0891B2', border: '#FFFFFF', glyph: '#FFFFFF' };
    case 'government_hospital':
    case 'hospital':
    case 'nursing_home':
      return { bg: '#1D4ED8', border: '#FFFFFF', glyph: '#FFFFFF' };
    case 'diagnostic_centre':
      return { bg: '#4338CA', border: '#FFFFFF', glyph: '#FFFFFF' };
    case 'private_clinic':
    case 'polyclinic':
    case 'chamber':
    default:
      return { bg: '#0EA5E9', border: '#FFFFFF', glyph: '#FFFFFF' };
  }
}

const BoundsAndFocusController: React.FC<{
  markers: HealthcareMapMarkerItem[];
  userLat: number;
  userLng: number;
  focusedId?: string | null;
}> = ({ markers, userLat, userLng, focusedId }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (focusedId) {
      const target = markers.find((m) => m.id === focusedId || m.payloadId === focusedId);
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
    markers.slice(0, 60).forEach((m) => {
      if (Number.isFinite(m.lat) && Number.isFinite(m.lng)) {
        bounds.extend({ lat: m.lat, lng: m.lng });
      }
    });
    map.fitBounds(bounds, { top: 44, right: 32, bottom: 96, left: 32 });
  }, [map, markers, userLat, userLng, focusedId]);

  return null;
};

interface HealthcareMapPanelProps {
  markers: HealthcareMapMarkerItem[];
  userLat: number;
  userLng: number;
  isDarkMode: boolean;
  isBengali: boolean;
  focusedId?: string | null;
  onSelectOpenDetail: (item: HealthcareMapMarkerItem) => void;
  onGetDirections: (item: HealthcareMapMarkerItem) => void;
  onCall: (phone: string) => void;
}

export const HealthcareMapPanel: React.FC<HealthcareMapPanelProps> = ({
  markers,
  userLat,
  userLng,
  isDarkMode,
  isBengali,
  focusedId,
  onSelectOpenDetail,
  onGetDirections,
  onCall
}) => {
  const { apiKey } = useGoogleMapsApiKey();
  const [selected, setSelected] = useState<HealthcareMapMarkerItem | null>(null);

  useEffect(() => {
    if (focusedId) {
      const hit = markers.find((m) => m.id === focusedId || m.payloadId === focusedId);
      if (hit) setSelected(hit);
    }
  }, [focusedId, markers]);

  const validMarkers = markers.filter(
    (m) => typeof m.lat === 'number' && typeof m.lng === 'number' && Number.isFinite(m.lat) && Number.isFinite(m.lng)
  );

  const legendItems = [
    { label: isBengali ? 'চেম্বার' : 'Chambers', color: 'bg-sky-600', icon: Stethoscope },
    { label: isBengali ? 'ফার্মেসি' : 'Pharmacy', color: 'bg-cyan-600', icon: Pill },
    { label: isBengali ? 'হাসপাতাল' : 'Hospital', color: 'bg-blue-700', icon: Hospital },
    { label: isBengali ? 'ক্লিনিক' : 'Clinic', color: 'bg-sky-500', icon: Building2 },
    { label: isBengali ? 'ডায়াগনস্টিক' : 'Lab', color: 'bg-indigo-700', icon: FlaskConical },
    { label: isBengali ? 'জরুরি' : 'Emergency', color: 'bg-red-600', icon: Ambulance }
  ];

  return (
    <div className="space-y-2.5">
      {/* Compact Legend */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {legendItems.map((l) => (
          <span
            key={l.label}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-[#0F1E3A] border border-sky-200/80 dark:border-sky-800/50 text-[10.5px] font-bold text-slate-700 dark:text-sky-100"
          >
            <span className={`w-2.5 h-2.5 rounded-full ${l.color}`} />
            {l.label}
          </span>
        ))}
      </div>

      {/* Explicit-height Map Container for zero collapse on mobile/Android WebView */}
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
            {/* User Location Marker */}
            <AdvancedMarker
              position={{ lat: userLat, lng: userLng }}
              title={isBengali ? 'আপনার অবস্থান' : 'Your location'}
              zIndex={90}
            >
              <div className="relative flex items-center justify-center">
                <span className="w-7 h-7 rounded-full bg-sky-500/25 animate-ping absolute" />
                <span className="w-4 h-4 rounded-full bg-sky-600 border-2 border-white shadow-md relative" />
              </div>
            </AdvancedMarker>

            {validMarkers.map((item) => {
              const colors = getMarkerColors(item);
              const isSelected = selected?.id === item.id;
              return (
                <AdvancedMarker
                  key={item.id}
                  position={{ lat: item.lat, lng: item.lng }}
                  title={item.title}
                  onClick={() => setSelected(item)}
                  zIndex={isSelected ? 80 : 20}
                >
                  <Pin
                    background={colors.bg}
                    borderColor={isSelected ? '#0F172A' : colors.border}
                    glyphColor={colors.glyph}
                    scale={isSelected ? 1.2 : 0.95}
                  />
                </AdvancedMarker>
              );
            })}

            <BoundsAndFocusController
              markers={validMarkers}
              userLat={userLat}
              userLng={userLng}
              focusedId={focusedId || selected?.id}
            />
          </GoogleMapCanvas>
        </MyJpgMapsProvider>

        {/* Floating Info Card on Marker Tap */}
        {selected && (
          <div className="absolute left-3 right-3 bottom-3 z-20 rounded-2xl bg-white/95 dark:bg-[#0D1B36]/95 backdrop-blur-md border border-sky-200 dark:border-sky-700/60 shadow-xl p-3.5 animate-fade-up space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      selected.hasEmergency
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        : 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-200'
                    }`}
                  >
                    {selected.subtitle}
                  </span>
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
                onClick={() => onSelectOpenDetail(selected)}
                className="py-2 rounded-xl bg-sky-50 dark:bg-[#142849] border border-sky-200 dark:border-sky-700/50 text-sky-700 dark:text-sky-200 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{isBengali ? 'বিস্তারিত' : 'Details'}</span>
              </button>
              {selected.phone ? (
                <button
                  type="button"
                  onClick={() => onCall(selected.phone!)}
                  className="py-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/50 text-cyan-800 dark:text-cyan-200 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{isBengali ? 'কল' : 'Call'}</span>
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
                <span>{isBengali ? 'রুট' : 'Route'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="text-[10.5px] font-semibold text-slate-500 dark:text-sky-300/75 text-center">
        {validMarkers.length} {isBengali ? 'টি স্বাস্থ্যকেন্দ্র ম্যাপে দেখাচ্ছে • রুট দেখতে যেকোনো পিন ট্যাপ করুন' : 'locations shown • Tap Route for turn-by-turn road navigation'}
      </p>
    </div>
  );
};
