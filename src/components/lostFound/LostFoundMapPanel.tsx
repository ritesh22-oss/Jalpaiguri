import React, { useMemo, useState } from 'react';
import { AdvancedMarker, Map as GoogleMapCanvas } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, CheckCircle2, AlertCircle, Crosshair } from 'lucide-react';
import { LostFoundItem } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  DEFAULT_GOOGLE_MAP_ID,
  GMP_SOLUTION_CHANNEL,
  JALPAIGURI_CORE_CENTER,
  MyJpgMapsProvider,
  useGoogleMapsApiKey
} from '../../utils/googleMapsHelpers';
import {
  formatRelativeReportTime,
  getPublicLocationText,
  isItemRecovered
} from '../../utils/lostFoundClient';
import { isValidCoord } from '../map/mapCategories';
import { Button } from '../common/Button';

interface LostFoundMapPanelProps {
  items: LostFoundItem[];
  userLocation?: { lat: number; lng: number } | null;
  onSelectItem: (item: LostFoundItem) => void;
}

export const LostFoundMapPanel: React.FC<LostFoundMapPanelProps> = ({
  items,
  userLocation,
  onSelectItem
}) => {
  const { isDarkMode } = useTheme();
  const { isBengali } = useLanguage();
  const { apiKey, isLoading } = useGoogleMapsApiKey();
  const [activeId, setActiveId] = useState<string | null>(null);

  const mappedItems = useMemo(
    () => items.filter((item) => isValidCoord(item.lat, item.lng)),
    [items]
  );

  const activeItem = useMemo(
    () => mappedItems.find((item) => item.id === activeId) || null,
    [mappedItems, activeId]
  );

  const centerLat = userLocation && isValidCoord(userLocation.lat, userLocation.lng)
    ? userLocation.lat
    : mappedItems[0]?.lat ?? JALPAIGURI_CORE_CENTER.lat;
  const centerLng = userLocation && isValidCoord(userLocation.lat, userLocation.lng)
    ? userLocation.lng
    : mappedItems[0]?.lng ?? JALPAIGURI_CORE_CENTER.lng;

  return (
    <div className="space-y-2.5 animate-fade-up">
      <div className="relative w-full h-[380px] sm:h-[420px] rounded-2xl overflow-hidden border border-sky-200/70 dark:border-sky-500/20 bg-sky-50/70 dark:bg-[#0B1730] shadow-xs">
        {isLoading ? (
          <div className="w-full h-full flex items-center justify-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
            <span>{isBengali ? 'মানচিত্র লোড হচ্ছে...' : 'Loading map...'}</span>
          </div>
        ) : !apiKey ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
            <MapPin className="w-6 h-6 text-[#007AFF]" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {isBengali ? 'মানচিত্র এখন উপলব্ধ নয়' : 'Map view is temporarily unavailable'}
            </p>
          </div>
        ) : (
          <MyJpgMapsProvider apiKey={apiKey}>
            <GoogleMapCanvas
              mapId={DEFAULT_GOOGLE_MAP_ID}
              defaultCenter={{ lat: Number(centerLat), lng: Number(centerLng) }}
              defaultZoom={14}
              gestureHandling="greedy"
              disableDefaultUI={true}
              clickableIcons={false}
              colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
              internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
              className="w-full h-full"
              onClick={() => setActiveId(null)}
            >
              {userLocation && isValidCoord(userLocation.lat, userLocation.lng) && (
                <AdvancedMarker
                  position={{ lat: userLocation.lat, lng: userLocation.lng }}
                  title="Your location"
                  zIndex={10}
                >
                  <div className="relative flex items-center justify-center">
                    <span className="absolute w-7 h-7 rounded-full bg-[#007AFF]/20 animate-ping" />
                    <span className="w-3.5 h-3.5 rounded-full bg-[#007AFF] border-2 border-white shadow-sm" />
                  </div>
                </AdvancedMarker>
              )}

              {mappedItems.map((item) => {
                const recovered = isItemRecovered(item);
                const isLost = item.type === 'Lost';
                const isSelected = activeId === item.id;
                const pinColor = recovered
                  ? 'bg-teal-600 border-white text-white'
                  : isLost
                  ? 'bg-rose-500 border-white text-white'
                  : 'bg-[#007AFF] border-white text-white';

                return (
                  <AdvancedMarker
                    key={item.id}
                    position={{ lat: Number(item.lat), lng: Number(item.lng) }}
                    title={`${item.type}: ${item.title}`}
                    zIndex={isSelected ? 40 : 20}
                    onClick={() => setActiveId(item.id)}
                  >
                    <div
                      className={`flex items-center justify-center rounded-full border-2 shadow-md transition-transform duration-150 ${pinColor} ${
                        isSelected ? 'w-10 h-10 scale-110 ring-4 ring-sky-400/35' : 'w-8 h-8 hover:scale-105'
                      }`}
                    >
                      {recovered ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : isLost ? (
                        <AlertCircle className="w-4 h-4" />
                      ) : (
                        <MapPin className="w-4 h-4" />
                      )}
                    </div>
                  </AdvancedMarker>
                );
              })}
            </GoogleMapCanvas>
          </MyJpgMapsProvider>
        )}

        {/* Compact Legend */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-3 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-[#0D1B35]/95 border border-sky-200/70 dark:border-white/10 shadow-sm text-[11px] font-medium text-slate-700 dark:text-slate-200">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            {isBengali ? 'হারানো' : 'Lost'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#007AFF]" />
            {isBengali ? 'প্রাপ্ত' : 'Found'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-600" />
            {isBengali ? 'উদ্ধার' : 'Recovered'}
          </span>
        </div>

        {/* Empty map notice when current reports lack coordinates */}
        {mappedItems.length === 0 && !isLoading && apiKey && (
          <div className="absolute inset-x-4 bottom-4 z-10 rounded-xl bg-white/95 dark:bg-[#0D1B35]/95 border border-sky-200/80 dark:border-white/10 px-4 py-2.5 text-center shadow-sm">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {isBengali
                ? 'বর্তমান ফিল্টারে কোনো ম্যাপ-পিন করা রিপোর্ট নেই।'
                : 'No reports with pinned map locations match your current filters.'}
            </p>
          </div>
        )}

        {/* Preview Card on Marker Tap */}
        {activeItem && (
          <div className="absolute left-3 right-3 bottom-3 z-20 rounded-2xl bg-white/98 dark:bg-[#0D1B35]/98 border border-sky-200/80 dark:border-white/10 p-3 shadow-lg flex items-center gap-3 animate-fade-up">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium">
                <span className={activeItem.type === 'Lost' ? 'text-rose-600 dark:text-rose-400' : 'text-[#007AFF] dark:text-sky-400'}>
                  {isItemRecovered(activeItem) ? (isBengali ? 'উদ্ধার হয়েছে' : 'Recovered') : activeItem.type}
                </span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-slate-500 dark:text-slate-400 truncate">
                  {formatRelativeReportTime(activeItem, isBengali)}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">{activeItem.title}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{getPublicLocationText(activeItem)}</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onSelectItem(activeItem)}
              className="shrink-0"
            >
              {isBengali ? 'বিস্তারিত' : 'View'}
            </Button>
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
        {isBengali
          ? 'সংবেদনশীল রিপোর্টের জন্য আনুমানিক অবস্থান দেখানো হয়। সঠিক স্থান শেয়ার করার আগে ব্যক্তিগতভাবে যোগাযোগ করুন।'
          : 'Sensitive reports display approximate locations only. Communicate privately before sharing exact addresses.'}
      </p>
    </div>
  );
};

interface LostFoundLocationPickerProps {
  value: { lat: number; lng: number } | null;
  onChange: (coords: { lat: number; lng: number }) => void;
  fallbackCenter?: { lat: number; lng: number } | null;
}

export const LostFoundLocationPicker: React.FC<LostFoundLocationPickerProps> = ({
  value,
  onChange,
  fallbackCenter
}) => {
  const { isDarkMode } = useTheme();
  const { isBengali } = useLanguage();
  const { apiKey, isLoading } = useGoogleMapsApiKey();

  const initialLat = value?.lat ?? fallbackCenter?.lat ?? JALPAIGURI_CORE_CENTER.lat;
  const initialLng = value?.lng ?? fallbackCenter?.lng ?? JALPAIGURI_CORE_CENTER.lng;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {isBengali ? 'ম্যাপে অবস্থান পিন করুন (ঐচ্ছিক)' : 'Pin location on map (optional)'}
        </span>
        {fallbackCenter && (
          <button
            type="button"
            onClick={() => onChange({ lat: fallbackCenter.lat, lng: fallbackCenter.lng })}
            className="text-[11px] font-medium text-[#007AFF] dark:text-sky-400 flex items-center gap-1 hover:underline cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>{isBengali ? 'আমার অবস্থান' : 'Use current'}</span>
          </button>
        )}
      </div>

      <div className="relative w-full h-44 rounded-xl overflow-hidden border border-sky-200/80 dark:border-sky-500/25 bg-sky-50 dark:bg-[#0B1730]">
        {isLoading ? (
          <div className="w-full h-full flex items-center justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
          </div>
        ) : !apiKey ? (
          <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 px-3 text-center">
            {isBengali ? 'ম্যাপ লোড হয়নি — উপরের এলাকা লিখুন' : 'Map unavailable — enter locality above'}
          </div>
        ) : (
          <MyJpgMapsProvider apiKey={apiKey}>
            <GoogleMapCanvas
              mapId={DEFAULT_GOOGLE_MAP_ID}
              defaultCenter={{ lat: initialLat, lng: initialLng }}
              defaultZoom={14}
              gestureHandling="greedy"
              disableDefaultUI={true}
              clickableIcons={false}
              colorScheme={isDarkMode ? 'DARK' : 'LIGHT'}
              internalUsageAttributionIds={[GMP_SOLUTION_CHANNEL]}
              className="w-full h-full"
              onClick={(ev) => {
                const ll = ev.detail?.latLng;
                if (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lng)) {
                  onChange({ lat: ll.lat, lng: ll.lng });
                }
              }}
            >
              {value && (
                <AdvancedMarker position={value} title="Selected location">
                  <div className="w-8 h-8 rounded-full bg-[#007AFF] border-2 border-white shadow-md flex items-center justify-center text-white">
                    <MapPin className="w-4 h-4" />
                  </div>
                </AdvancedMarker>
              )}
            </GoogleMapCanvas>
          </MyJpgMapsProvider>
        )}
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        {value
          ? isBengali
            ? 'ম্যাপে অবস্থান নির্বাচিত হয়েছে। সরাতে অন্য কোথাও ট্যাপ করুন।'
            : 'Location pinned. Tap elsewhere on the map to adjust.'
          : isBengali
          ? 'আনুমানিক অবস্থান পিন করতে ম্যাপে ট্যাপ করুন।'
          : 'Tap anywhere on the map to pin the approximate location.'}
      </p>
    </div>
  );
};
