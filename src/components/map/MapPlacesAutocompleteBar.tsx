import React, { useEffect, useRef, useState } from 'react';
import { Search, X, MapPin, Loader2, ArrowUpRight } from 'lucide-react';
import apiClient, { ApiClientError, AutocompletePredictionItem } from '../../services/apiClient';
import { useLanguage } from '../../context/LanguageContext';

export interface SelectedMapDestination {
  placeId?: string;
  name: string;
  formattedAddress: string;
  category?: string;
  lat: number;
  lng: number;
  rating?: number;
  userRatingCount?: number;
  phone?: string;
  openStatus?: string;
  googleMapsUri?: string;
}

interface MapPlacesAutocompleteBarProps {
  value: string;
  onChange: (value: string) => void;
  onSelectDestination: (destination: SelectedMapDestination) => void;
  origin?: { lat: number; lng: number } | null;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  onFocusChange?: (focused: boolean) => void;
}

function createSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `myjpg-map-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function extractComponent(components: any[] | undefined, type: string): string {
  if (!Array.isArray(components)) return '';
  const match = components.find((c: any) => Array.isArray(c?.types) && c.types.includes(type));
  return match?.longText || match?.shortText || '';
}

export const MapPlacesAutocompleteBar: React.FC<MapPlacesAutocompleteBarProps> = ({
  value,
  onChange,
  onSelectDestination,
  origin,
  placeholder,
  className = '',
  autoFocus = false,
  onFocusChange
}) => {
  const { isBengali } = useLanguage();
  const [suggestions, setSuggestions] = useState<AutocompletePredictionItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sessionTokenRef = useRef<string>(createSessionToken());
  const abortRef = useRef<AbortController | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);
  const suppressRef = useRef(false);
  const lastKeyRef = useRef<string>('');

  const originLat = origin?.lat ?? 26.5228;
  const originLng = origin?.lng ?? 88.7245;

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        onFocusChange?.(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [onFocusChange]);

  // Cancel in-flight requests on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      detailsAbortRef.current?.abort();
    };
  }, []);

  // Debounced Google Places API (New) autocomplete
  useEffect(() => {
    if (suppressRef.current) {
      suppressRef.current = false;
      return;
    }

    const trimmed = value.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      setSuggestions([]);
      setIsLoading(false);
      setErrorText(null);
      lastKeyRef.current = '';
      return;
    }

    const reqKey = `${trimmed.toLowerCase()}|${isBengali ? 'bn' : 'en'}|${originLat.toFixed(3)},${originLng.toFixed(3)}`;
    if (lastKeyRef.current === reqKey) return;

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoading(true);
      setErrorText(null);

      try {
        const res = await apiClient.autocompletePlaces(
          {
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            languageCode: isBengali ? 'bn' : 'en',
            restrictToJalpaiguri: false,
            origin: { lat: originLat, lng: originLng }
          },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        lastKeyRef.current = reqKey;
        setSuggestions(res.suggestions || []);
        setIsOpen(true);
      } catch (err: any) {
        if (controller.signal.aborted || (err instanceof ApiClientError && err.status === 499)) return;
        lastKeyRef.current = reqKey;
        setSuggestions([]);
        setErrorText(isBengali ? 'জায়গা খোঁজা যাচ্ছে না। আবার চেষ্টা করুন।' : 'Search is temporarily unavailable. Please retry.');
        setIsOpen(true);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, isBengali, originLat, originLng]);

  const handleSelectPrediction = async (item: AutocompletePredictionItem) => {
    const pred = item.placePrediction;
    if (!pred?.placeId) return;

    const label = pred.structuredFormat?.mainText?.text || pred.text?.text || '';
    suppressRef.current = true;
    onChange(label);
    setSuggestions([]);
    setIsOpen(false);
    setErrorText(null);
    inputRef.current?.blur();

    detailsAbortRef.current?.abort();
    const controller = new AbortController();
    detailsAbortRef.current = controller;
    setIsResolving(true);

    try {
      const detail = await apiClient.getPlaceDetails(pred.placeId, {
        sessionToken: sessionTokenRef.current,
        language: isBengali ? 'bn' : 'en',
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      sessionTokenRef.current = createSessionToken();

      const lat = detail?.location?.latitude;
      const lng = detail?.location?.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        setErrorText(isBengali ? 'এই জায়গার অবস্থান পাওয়া যায়নি।' : 'Location coordinates unavailable for this place.');
        setIsOpen(true);
        return;
      }

      const city = extractComponent(detail?.addressComponents, 'locality');
      const formattedAddress =
        detail?.shortFormattedAddress || detail?.formattedAddress || pred.structuredFormat?.secondaryText?.text || city || '';

      onSelectDestination({
        placeId: detail?.id || pred.placeId,
        name: detail?.displayName?.text || label,
        formattedAddress,
        category: detail?.primaryTypeDisplayName?.text,
        lat,
        lng,
        rating: typeof detail?.rating === 'number' && detail.rating > 0 ? detail.rating : undefined,
        userRatingCount:
          typeof detail?.userRatingCount === 'number' && detail.userRatingCount > 0 ? detail.userRatingCount : undefined,
        phone: detail?.nationalPhoneNumber || detail?.internationalPhoneNumber || undefined,
        openStatus:
          typeof detail?.currentOpeningHours?.openNow === 'boolean'
            ? detail.currentOpeningHours.openNow
              ? 'Open now'
              : 'Closed'
            : undefined,
        googleMapsUri: detail?.googleMapsUri
      });
    } catch (err: any) {
      if (controller.signal.aborted || (err instanceof ApiClientError && err.status === 499)) return;
      setErrorText(isBengali ? 'জায়গার তথ্য লোড করা যায়নি।' : 'Unable to load details for that destination.');
      setIsOpen(true);
    } finally {
      if (!controller.signal.aborted) setIsResolving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    if (suggestions.length > 0) {
      await handleSelectPrediction(suggestions[0]);
      return;
    }

    detailsAbortRef.current?.abort();
    const controller = new AbortController();
    detailsAbortRef.current = controller;
    setIsResolving(true);
    setErrorText(null);
    try {
      const res = await apiClient.searchPlacesText(
        {
          textQuery: trimmed,
          lat: originLat,
          lng: originLng,
          radiusMeters: 20000,
          maxResultCount: 1,
          languageCode: isBengali ? 'bn' : 'en',
          restrictToJalpaiguri: false
        },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      const first = res.places?.[0];
      if (!first?.location) {
        setErrorText(isBengali ? 'কোনো জায়গা পাওয়া যায়নি।' : `No places found for "${trimmed}".`);
        setIsOpen(true);
        return;
      }
      setIsOpen(false);
      inputRef.current?.blur();
      onSelectDestination({
        placeId: first.id,
        name: first.displayName?.text || trimmed,
        formattedAddress: first.shortFormattedAddress || first.formattedAddress || '',
        category: first.primaryTypeDisplayName?.text,
        lat: first.location.latitude,
        lng: first.location.longitude,
        rating: typeof first.rating === 'number' && first.rating > 0 ? first.rating : undefined,
        userRatingCount:
          typeof first.userRatingCount === 'number' && first.userRatingCount > 0 ? first.userRatingCount : undefined,
        openStatus:
          typeof first.currentOpeningHours?.openNow === 'boolean'
            ? first.currentOpeningHours.openNow
              ? 'Open now'
              : 'Closed'
            : undefined,
        googleMapsUri: first.googleMapsUri
      });
    } catch (err: any) {
      if (controller.signal.aborted || (err instanceof ApiClientError && err.status === 499)) return;
      setErrorText(isBengali ? 'অনুসন্ধান এখন উপলব্ধ নয়।' : 'Search is temporarily unavailable. Please retry.');
      setIsOpen(true);
    } finally {
      if (!controller.signal.aborted) setIsResolving(false);
    }
  };

  const showDropdown = isOpen && (isLoading || suggestions.length > 0 || Boolean(errorText));

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <form
        onSubmit={handleSubmit}
        className="flex items-center w-full h-11 rounded-xl bg-white dark:bg-[#0D1B35] border border-slate-200/90 dark:border-white/10 shadow-xs focus-within:border-[#007AFF] dark:focus-within:border-sky-400 transition-colors px-3 gap-2"
      >
        {isLoading || isResolving ? (
          <Loader2 className="w-4 h-4 text-[#007AFF] dark:text-sky-400 animate-spin shrink-0" />
        ) : (
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-400 shrink-0" />
        )}
        <input
          ref={inputRef}
          type="text"
          value={value}
          autoFocus={autoFocus}
          onFocus={() => {
            onFocusChange?.(true);
            if (suggestions.length > 0 || errorText) setIsOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder={placeholder || (isBengali ? 'কোথায় যেতে চান?' : 'Where do you want to go?')}
          className="flex-1 min-w-0 bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
          aria-label={placeholder || 'Where do you want to go?'}
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onChange('');
              setSuggestions([]);
              setErrorText(null);
              lastKeyRef.current = '';
              inputRef.current?.focus();
            }}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            aria-label={isBengali ? 'মুছে ফেলুন' : 'Clear search'}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </form>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-xl bg-white dark:bg-[#0D1B35] border border-slate-200 dark:border-white/10 shadow-xl overflow-hidden max-h-[55dvh] overflow-y-auto overscroll-contain animate-fade-up">
          {isLoading && suggestions.length === 0 ? (
            <div className="px-4 py-3.5 flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#007AFF]" />
              <span>{isBengali ? 'খোঁজা হচ্ছে...' : 'Searching places...'}</span>
            </div>
          ) : errorText && suggestions.length === 0 ? (
            <div className="px-4 py-3.5 text-sm font-medium text-slate-600 dark:text-slate-300">
              {errorText}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5" role="listbox">
              {suggestions.map((item, idx) => {
                const pred = item.placePrediction;
                if (!pred?.placeId) return null;
                const main = pred.structuredFormat?.mainText?.text || pred.text?.text || '';
                const secondary = pred.structuredFormat?.secondaryText?.text || '';
                return (
                  <li key={`${pred.placeId}-${idx}`} role="option" aria-selected={false}>
                    <button
                      type="button"
                      onClick={() => void handleSelectPrediction(item)}
                      className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-sky-50/70 dark:hover:bg-white/5 active:bg-sky-100/70 dark:active:bg-white/10 transition-colors cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-full bg-sky-50 dark:bg-sky-500/15 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{main}</p>
                        {secondary && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{secondary}</p>
                        )}
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
