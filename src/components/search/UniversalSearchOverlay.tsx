import { isCommercialProviderPlace } from '../../utils/foodIdentity';
import { readableAddress } from '../../utils/placeAddress';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { smartDiscoverService } from '../../services/smartDiscoverService';
import {
  Search,
  X,
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Trash2,
  MapPin,
  Car,
  Wrench,
  Bus,
  Coffee,
  Cake,
  Utensils,
  Heart,
  Stethoscope,
  Pill,
  Droplet,
  PawPrint,
  Home,
  Store,
  ShoppingBag,
  Briefcase,
  Landmark,
  GraduationCap,
  FileText,
  Globe,
  Navigation,
  Package,
  Building2,
  AlertTriangle,
  ShieldCheck,
  Newspaper,
  Loader2,
  WifiOff,
  History,
  Sprout,
  Mic,
  MicOff
} from 'lucide-react';
import {
  startVoiceRecognition,
  VoiceRecognitionController
} from '../../utils/voiceUtils';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useNav } from '../../context/NavigationContext';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { db } from '../../lib/firebase';
import { collection, doc, getDocs, setDoc, deleteDoc, writeBatch } from '../../lib/firestore';
import { isDeveloperTestMode, isActiveDeveloperTestSession } from '../../lib/developerTestMode';
import apiClient from '../../services/apiClient';
import { getLocalPlaceSearchItems } from '../../services/localPlacesEngine';
import {
  AdminSearchConfig,
  SearchHistoryEntry,
  SearchIconKey,
  SearchMatchRange,
  SearchRouteTarget,
  UniversalSearchItem
} from '../../types/universalSearch';
import {
  buildDynamicSearchIndex,
  clearLocalSearchHistory,
  deleteLocalSearchHistoryEntry,
  getPopularShortcuts,
  isSearchHistoryEnabled,
  loadLocalSearchHistory,
  loadOfflineSearchCache,
  normalizeQuery,
  resolveSearchIntent,
  saveLocalSearchHistoryEntry,
  saveOfflineSearchCache,
  searchUniversalIndex,
  setSearchHistoryEnabled
} from '../../utils/universalSearchEngine';
import { calculateHaversineDistance } from '../../data/jalpaiguriLocalities';

interface UniversalSearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
}

interface RemotePlaceItem extends UniversalSearchItem {
  secondaryText?: string;
}

function makeSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const renderSearchIcon = (icon: SearchIconKey, className = 'w-5 h-5 sm:w-5.5 sm:h-5.5') => {
  switch (icon) {
    case 'car': return <Car className={className} />;
    case 'wrench': return <Wrench className={className} />;
    case 'bus': return <Bus className={className} />;
    case 'coffee': return <Coffee className={className} />;
    case 'cake': return <Cake className={className} />;
    case 'utensils': return <Utensils className={className} />;
    case 'heart': return <Heart className={className} />;
    case 'stethoscope': return <Stethoscope className={className} />;
    case 'pill': return <Pill className={className} />;
    case 'droplet': return <Droplet className={className} />;
    case 'paw': return <PawPrint className={className} />;
    case 'home': return <Home className={className} />;
    case 'store': return <Store className={className} />;
    case 'shopping-bag': return <ShoppingBag className={className} />;
    case 'briefcase': return <Briefcase className={className} />;
    case 'landmark': return <Landmark className={className} />;
    case 'graduation-cap': return <GraduationCap className={className} />;
    case 'file-text': return <FileText className={className} />;
    case 'globe': return <Globe className={className} />;
    case 'map-pin': return <MapPin className={className} />;
    case 'navigation': return <Navigation className={className} />;
    case 'package': return <Package className={className} />;
    case 'building': return <Building2 className={className} />;
    case 'alert': return <AlertTriangle className={className} />;
    case 'shield': return <ShieldCheck className={className} />;
    case 'newspaper': return <Newspaper className={className} />;
    case 'sprout': return <Sprout className={className} />;
    default: return <Search className={className} />;
  }
};

const HighlightedText: React.FC<{ text: string; ranges: SearchMatchRange[] }> = React.memo(({ text, ranges }) => {
  if (!ranges || ranges.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start > cursor) {
      parts.push(<React.Fragment key={`t-${cursor}`}>{text.slice(cursor, r.start)}</React.Fragment>);
    }
    if (r.end > r.start) {
      parts.push(
        <mark
          key={`m-${r.start}`}
          className="bg-sky-500/20 dark:bg-sky-400/25 text-[#0055CC] dark:text-sky-300 rounded px-0.5 font-bold"
        >
          {text.slice(r.start, r.end)}
        </mark>
      );
      cursor = Math.max(cursor, r.end);
    }
  }
  if (cursor < text.length) {
    parts.push(<React.Fragment key={`e-${cursor}`}>{text.slice(cursor)}</React.Fragment>);
  }
  return <>{parts}</>;
});
HighlightedText.displayName = 'HighlightedText';

export const UniversalSearchOverlayComponent: React.FC<UniversalSearchOverlayProps> = ({
  isOpen,
  onClose,
  initialQuery = ''
}) => {
  const { navigate } = useNav();
  const { workers, shops, restaurants, doctors, jobs, rentals, localAlerts } = useApp();
  const { firebaseUser } = useAuth();
  const { location } = useLocation();
  const { isBengali } = useLanguage();
  const { isDarkMode } = useTheme();
  const isSandbox = isDeveloperTestMode() || isActiveDeveloperTestSession();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const placesAbortRef = useRef<AbortController | null>(null);
  const placesSeqRef = useRef(0);
  const sessionTokenRef = useRef<string>(makeSessionToken());
  const placesQueryCacheRef = useRef<Map<string, RemotePlaceItem[]>>(new Map());
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [query, setQuery] = useState(initialQuery);
  const [adminConfig, setAdminConfig] = useState<AdminSearchConfig | null>(null);
  const [historyEnabled, setHistoryEnabledState] = useState<boolean>(() => isSearchHistoryEnabled());
  const [history, setHistory] = useState<SearchHistoryEntry[]>(() => loadLocalSearchHistory());
  const [remotePlaces, setRemotePlaces] = useState<RemotePlaceItem[]>([]);
  const [osmSearchItems, setOsmSearchItems] = useState<UniversalSearchItem[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [resolvingPlaceId, setResolvingPlaceId] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<Array<{ view: string; title: string; subtitle: string; params?: Record<string, string> }>>([]);
  const [isAiResolving, setIsAiResolving] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const voiceRef = useRef<VoiceRecognitionController | null>(null);

  // Decouple GPS coordinate changes from causing continuous effects
  const userLat = typeof location?.lat === 'number' && Number.isFinite(location.lat) ? location.lat : 26.5228;
  const userLng = typeof location?.lng === 'number' && Number.isFinite(location.lng) ? location.lng : 88.7245;
  const userLatRef = useRef(userLat);
  const userLngRef = useRef(userLng);
  userLatRef.current = userLat;
  userLngRef.current = userLng;

  // Monitor network status for offline public search fallback
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // STABLE OPEN LIFECYCLE: Only initialize when transitioning from closed -> open!
  // Prevents parent re-renders, GPS updates, and background polls from wiping typed query or resetting focus.
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setQuery(initialQuery || '');
      setAiSuggestions([]);
      setSubmitMessage(null);
      setPlacesError(null);
      sessionTokenRef.current = makeSessionToken();

      const focusTimer = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const len = inputRef.current.value.length;
          inputRef.current.setSelectionRange(len, len);
        }
      }, 50);

      wasOpenRef.current = true;
      return () => clearTimeout(focusTimer);
    } else if (!isOpen) {
      wasOpenRef.current = false;
      placesAbortRef.current?.abort();
      voiceRef.current?.stop();
      voiceRef.current = null;
      setIsVoiceListening(false);
      setVoiceMessage(null);
    }
  }, [isOpen, initialQuery]);

  // Window overflow lock & Escape key listener (decoupled from onClose ref churn)
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  // Fetch admin-managed search config once per session when opened
  const configFetchedRef = useRef(false);
  useEffect(() => {
    if (!isOpen || isOffline || configFetchedRef.current) return;
    configFetchedRef.current = true;
    let cancelled = false;
    apiClient
      .get<{ config: AdminSearchConfig }>('/api/search/config', { skipAuth: true })
      .then((res) => {
        if (!cancelled && res?.config) setAdminConfig(res.config);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, isOffline]);

  // Sync private search history from Firestore once per user session
  const historyFetchedRef = useRef(false);
  useEffect(() => {
    if (!isOpen) {
      historyFetchedRef.current = false;
      return;
    }
    if (historyFetchedRef.current || !firebaseUser?.uid || isSandbox || !historyEnabled || isOffline) return;
    historyFetchedRef.current = true;
    let cancelled = false;
    getDocs(collection(db, 'users', firebaseUser.uid, 'searchHistory'))
      .then((snap) => {
        if (cancelled) return;
        const remote: SearchHistoryEntry[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((h) => h && typeof h.query === 'string')
          .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
          .slice(0, 12);
        if (remote.length > 0) setHistory(remote);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, firebaseUser?.uid, isSandbox, historyEnabled, isOffline]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void getLocalPlaceSearchItems().then((items) => {
      if (!cancelled) setOsmSearchItems(items);
    });
    return () => { cancelled = true; };
  }, [isOpen]);

  // Stable memoized dynamic search index based on source lengths and admin update
  const workersLen = workers?.length || 0;
  const docsLen = doctors?.length || 0;
  const jobsLen = jobs?.length || 0;
  const rentalsLen = rentals?.length || 0;
  const alertsLen = localAlerts?.length || 0;
  const adminConfigUpdated = adminConfig?.updatedAt || '';

  const searchIndex = useMemo(() => {
    if (isOffline) {
      return loadOfflineSearchCache().filter(item => !['shop', 'restaurant', 'cafe'].includes(item.entityType) && item.group !== 'businesses');
    }
    return [...buildDynamicSearchIndex({
      workers,
      shops,
      restaurants,
      doctors,
      jobs,
      rentals,
      alerts: localAlerts,
      adminConfig
    }), ...osmSearchItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOffline, workersLen, shops, restaurants, docsLen, jobsLen, rentalsLen, alertsLen, adminConfigUpdated, osmSearchItems]);

  // Debounced cache update to avoid synchronous localStorage writes during typing
  useEffect(() => {
    if (!isOffline && searchIndex.length > 0) {
      const timer = setTimeout(() => {
        saveOfflineSearchCache(searchIndex);
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [isOffline, searchIndex]);

  // Instant local fuzzy/prefix/synonym/Bengali search (<5ms)
  const localResults = useMemo(() => {
    if (!query.trim()) return { flat: [], grouped: [] };
    return searchUniversalIndex(searchIndex, query, { maxTotal: 20, maxPerGroup: 6 });
  }, [searchIndex, query]);

  const popularShortcuts = useMemo(() => getPopularShortcuts(searchIndex, 6), [searchIndex]);

  // Debounced Google Places Autocomplete (300ms) with in-memory caching and AbortController.
  // CRITICAL: userLat and userLng are NOT in the dependency array to eliminate the 1-second GPS refresh loop!
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    setAiSuggestions([]);
    setSubmitMessage(null);

    if (trimmed.length < 2 || isOffline) {
      placesAbortRef.current?.abort();
      setRemotePlaces([]);
      setPlacesLoading(false);
      setPlacesError(null);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = placesQueryCacheRef.current.get(cacheKey);
    if (cached) {
      setRemotePlaces(cached);
      setPlacesLoading(false);
      setPlacesError(null);
      return;
    }

    const seq = ++placesSeqRef.current;
    placesAbortRef.current?.abort();
    const controller = new AbortController();
    placesAbortRef.current = controller;

    setPlacesLoading(true);
    setPlacesError(null);

    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.autocompletePlaces(
          {
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            languageCode: isBengali ? 'bn' : 'en',
            restrictToJalpaiguri: true,
            origin: { lat: userLatRef.current, lng: userLngRef.current }
          },
          { signal: controller.signal }
        );

        if (seq !== placesSeqRef.current || controller.signal.aborted) return;

        const mapped: RemotePlaceItem[] = (res?.suggestions || [])
          .filter((s) => s?.placePrediction?.placeId && !isCommercialProviderPlace(undefined, s.placePrediction.types))
          .slice(0, 6)
          .map((s) => {
            const p = s.placePrediction!;
            const main = p.structuredFormat?.mainText?.text || p.text?.text || 'Jalpaiguri Place';
            const secondary = readableAddress(p.structuredFormat?.secondaryText?.text) || 'Detailed address unavailable';
            const distKm = typeof p.distanceMeters === 'number' ? p.distanceMeters / 1000 : undefined;
            return {
              id: `gp-auto-${p.placeId}`,
              title: main,
              subtitle: secondary,
              secondaryText: secondary,
              entityType: 'place',
              group: 'places',
              icon: 'map-pin',
              route: {
                view: 'maps-explorer',
                params: { viewMode: 'map', autoRoute: true, query: main }
              },
              keywords: [main.toLowerCase(), secondary.toLowerCase()],
              placeId: p.placeId,
              address: secondary,
              distanceKm: distKm,
              source: 'google_places',
              isMapDestination: true,
              autoRouteOnSelect: true
            };
          });

        placesQueryCacheRef.current.set(cacheKey, mapped);
        setRemotePlaces(mapped);
        setPlacesLoading(false);
      } catch (err: any) {
        if (controller.signal.aborted || err?.status === 499 || seq !== placesSeqRef.current) return;
        setPlacesError(err?.message || null);
        setPlacesLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen, isOffline, isBengali]);

  const persistHistory = useCallback(
    (entry: Omit<SearchHistoryEntry, 'id' | 'timestamp'>) => {
      if (!historyEnabled) return;
      const updated = saveLocalSearchHistoryEntry(entry);
      setHistory(updated);
      const newest = updated[0];
      if (firebaseUser?.uid && !isSandbox && newest) {
        setDoc(doc(db, 'users', firebaseUser.uid, 'searchHistory', newest.id), newest).catch(() => {});
      }
    },
    [historyEnabled, firebaseUser?.uid, isSandbox]
  );

  const handleDeleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = deleteLocalSearchHistoryEntry(id);
    setHistory(updated);
    if (firebaseUser?.uid && !isSandbox) {
      deleteDoc(doc(db, 'users', firebaseUser.uid, 'searchHistory', id)).catch(() => {});
    }
  };

  const handleClearAllHistory = async () => {
    clearLocalSearchHistory();
    const oldIds = history.map((h) => h.id);
    setHistory([]);
    if (firebaseUser?.uid && !isSandbox && oldIds.length > 0) {
      try {
        const batch = writeBatch(db);
        for (const id of oldIds) {
          batch.delete(doc(db, 'users', firebaseUser.uid, 'searchHistory', id));
        }
        await batch.commit();
      } catch {}
    }
  };

  const handleToggleHistoryEnabled = () => {
    const next = !historyEnabled;
    setSearchHistoryEnabled(next);
    setHistoryEnabledState(next);
    if (!next) setHistory([]);
  };

  const executeNavigation = useCallback(
    (target: SearchRouteTarget, meta?: { title?: string; entityType?: UniversalSearchItem['entityType']; queryText?: string }) => {
      persistHistory({
        query: meta?.queryText || query || meta?.title || '',
        selectedTitle: meta?.title,
        selectedEntityType: meta?.entityType,
        target
      });
      if (query.trim()) {
        smartDiscoverService.trackSearch(query.trim(), target.params?.id || target.params?.placeId);
      }
      onClose();
      navigate(target.view as any, target.params);
    },
    [navigate, onClose, persistHistory, query]
  );

  const handleSelectItem = async (item: UniversalSearchItem) => {
    if (item.source === 'google_places' && item.placeId && (typeof item.lat !== 'number' || typeof item.lng !== 'number')) {
      setResolvingPlaceId(item.placeId);
      setSubmitMessage(null);
      try {
        const details = await apiClient.getPlaceDetails(item.placeId, {
          sessionToken: sessionTokenRef.current,
          language: isBengali ? 'bn' : 'en'
        });
        sessionTokenRef.current = makeSessionToken();

        const lat = details?.location?.latitude;
        const lng = details?.location?.longitude;
        if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
          const displayName = details?.displayName?.text || item.title;
          const formattedAddress = readableAddress(details?.formattedAddress || item.address) || 'Detailed address unavailable';
          executeNavigation(
            {
              view: 'maps-explorer',
              params: {
                viewMode: 'map',
                autoRoute: true,
                query: displayName,
                targetPlace: {
                  id: item.placeId,
                  placeId: item.placeId,
                  name: displayName,
                  category: 'Commercial & Markets',
                  subcategory: details?.primaryTypeDisplayName?.text || 'Jalpaiguri Location',
                  formattedAddress,
                  lat,
                  lng,
                  rating: typeof details?.rating === 'number' ? details.rating : 4.6,
                  userRatingCount: typeof details?.userRatingCount === 'number' ? details.userRatingCount : 0,
                  phone: details?.nationalPhoneNumber || details?.internationalPhoneNumber
                }
              }
            },
            { title: displayName, entityType: 'place', queryText: displayName }
          );
          return;
        }
        setSubmitMessage(
          isBengali
            ? 'এই স্থানের সঠিক অবস্থান পাওয়া যায়নি। অন্য একটি স্থান বেছে নিন।'
            : 'Verified coordinates were unavailable for this place. Please choose another suggestion.'
        );
      } catch (err: any) {
        setSubmitMessage(
          err?.message ||
            (isBengali ? 'স্থানটির বিবরণ লোড করা যায়নি। পুনরায় চেষ্টা করুন।' : 'Unable to resolve this place right now. Please try again.')
        );
      } finally {
        setResolvingPlaceId(null);
      }
      return;
    }

    executeNavigation(item.route, {
      title: isBengali && item.titleBn ? item.titleBn : item.title,
      entityType: item.entityType,
      queryText: query || item.title
    });
  };

  const handleClearSearch = () => {
    setQuery('');
    setSubmitMessage(null);
    setVoiceMessage(null);
    setAiSuggestions([]);
    setPlacesError(null);
    inputRef.current?.focus();
  };

  const handleToggleVoice = () => {
    if (isVoiceListening) {
      voiceRef.current?.stop();
      voiceRef.current = null;
      setIsVoiceListening(false);
      return;
    }
    setVoiceMessage(null);
    setSubmitMessage(null);
    const controller = startVoiceRecognition({
      lang: isBengali ? 'bn-IN' : 'en-IN',
      onResult: (transcript) => {
        setQuery(transcript);
        setVoiceMessage(null);
        inputRef.current?.focus();
      },
      onError: (msg) => {
        setVoiceMessage(msg);
      },
      onEnd: () => {
        setIsVoiceListening(false);
        voiceRef.current = null;
      }
    });
    if (controller) {
      voiceRef.current = controller;
      setIsVoiceListening(true);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSubmitMessage(null);

    const intent = resolveSearchIntent(trimmed);
    if (intent.confidence >= 0.85 && intent.target) {
      executeNavigation(intent.target, { title: trimmed, queryText: trimmed });
      return;
    }

    const topLocal = localResults.flat[0];
    if (topLocal && topLocal.score >= 102) {
      await handleSelectItem(topLocal.item);
      return;
    }

    if (localResults.flat.length > 0 || remotePlaces.length > 0) {
      setSubmitMessage(
        isBengali
          ? 'সবচেয়ে উপযুক্ত ফলাফলটি নিচে থেকে বেছে নিন।'
          : 'Select the best matching result below.'
      );
      return;
    }

    if (!isOffline) {
      setIsAiResolving(true);
      try {
        if (!isSandbox) {
          apiClient.post('/api/search/log-miss', { query: trimmed }, { skipAuth: true }).catch(() => {});
        }
        const aiRes = await apiClient.post<{
          resolved: boolean;
          suggestions: Array<{ view: string; title: string; subtitle: string; params?: Record<string, string> }>;
        }>('/api/search/intent-fallback', { query: trimmed }, { skipAuth: true });
        if (aiRes?.resolved && aiRes.suggestions?.length > 0) {
          setAiSuggestions(aiRes.suggestions);
          return;
        }
      } catch {
      } finally {
        setIsAiResolving(false);
      }
    }

    setSubmitMessage(
      isBengali
        ? `"${trimmed}" এর জন্য সরাসরি কোনো মিল পাওয়া যায়নি। নিচের বিভাগগুলো দেখুন।`
        : `No direct match found for "${trimmed}". Try exploring a service category below.`
    );
  };

  const mergedPlaces = useMemo(() => {
    const localPlaceNames = new Set(
      (localResults.grouped.find((g) => g.group === 'places')?.items || []).map((x) =>
        normalizeQuery(x.item.title)
      )
    );
    return remotePlaces.filter((rp) => !localPlaceNames.has(normalizeQuery(rp.title)));
  }, [remotePlaces, localResults.grouped]);

  const hasTypedQuery = query.trim().length > 0;
  const hasAnyResult = localResults.flat.length > 0 || mergedPlaces.length > 0 || aiSuggestions.length > 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="universal-search-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="fixed inset-0 z-[100] flex flex-col bg-gradient-to-b from-[#F1F6FF] via-[#F8FAFF] to-white dark:from-[#030917] dark:via-[#071228] dark:to-[#040A1A]"
          role="dialog"
          aria-modal="true"
          aria-label="Universal Smart Search"
          style={{
            paddingTop: 'env(safe-area-inset-top, 0px)',
            paddingBottom: 'env(safe-area-inset-bottom, 0px)'
          }}
        >
          {/* Header & Clean Search Input */}
          <div className="shrink-0 px-3.5 sm:px-4 pt-3.5 pb-3 border-b border-sky-100 dark:border-sky-900/40 bg-white/95 dark:bg-[#060D1E]/95 backdrop-blur-md">
            <div className="max-w-2xl mx-auto space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-9 h-9 rounded-full bg-sky-50 dark:bg-white/10 border border-sky-200/60 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-white hover:bg-sky-100 dark:hover:bg-white/15 active:scale-95 transition-all cursor-pointer"
                    aria-label="Close search"
                  >
                    <ArrowLeft className="w-4.5 h-4.5" />
                  </button>
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {isBengali ? 'আজ আপনার কি প্রয়োজন?' : 'What do you need today?'}
                  </h2>
                </div>
                {isOffline && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/50 px-2.5 py-0.5 rounded-full">
                    <WifiOff className="w-3 h-3" />
                    <span>Offline</span>
                  </span>
                )}
              </div>

              <form onSubmit={handleSubmit} className="relative">
                <div
                  className={`flex items-center gap-3 rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 transition-all duration-150 ${
                    isDarkMode
                      ? 'bg-[#091326] border-2 border-sky-500/80 focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-400/25'
                      : 'bg-white border-2 border-sky-400 shadow-xs focus-within:border-[#007AFF] focus-within:ring-2 focus-within:ring-sky-400/20'
                  }`}
                >
                  <Search className="w-5 h-5 text-[#007AFF] dark:text-sky-400 shrink-0" />
                  <input
                    ref={inputRef}
                    id="universal-search-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isBengali
                        ? 'জলপাইগুড়িতে যা প্রয়োজন খুঁজুন'
                        : 'Search anything in Jalpaiguri'
                    }
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="search"
                    className="flex-1 min-w-0 bg-transparent text-sm sm:text-base font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                  />
                  {placesLoading || isAiResolving ? (
                    <Loader2 className="w-4.5 h-4.5 text-[#007AFF] dark:text-sky-400 animate-spin shrink-0" />
                  ) : query ? (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0 transition-colors"
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    aria-label={isVoiceListening ? (isBengali ? 'শোনা বন্ধ করুন' : 'Stop listening') : (isBengali ? 'ভয়েস সার্চ' : 'Voice search')}
                    aria-pressed={isVoiceListening}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      isVoiceListening
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 ring-2 ring-rose-400/50'
                        : 'bg-sky-50 dark:bg-sky-500/15 text-[#0077B6] dark:text-[#22D3EE] hover:bg-sky-100 dark:hover:bg-sky-500/25'
                    }`}
                  >
                    {isVoiceListening ? <MicOff className="w-4.5 h-4.5" /> : <Mic className="w-4.5 h-4.5" />}
                  </button>
                </div>
              </form>

              {(isVoiceListening || voiceMessage || submitMessage) && (
                <p
                  role="status"
                  className={`text-xs font-semibold px-1 ${
                    isVoiceListening
                      ? 'text-[#0077B6] dark:text-[#22D3EE]'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {isVoiceListening
                    ? isBengali
                      ? 'শুনছি… বাংলা বা ইংরেজিতে বলুন।'
                      : 'Listening… speak in Bengali or English.'
                    : voiceMessage || submitMessage}
                </p>
              )}
            </div>
          </div>

          {/* Scrollable Results Area */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 sm:px-4 pt-3 pb-44">
            <div className="max-w-2xl mx-auto space-y-4">
              {!hasTypedQuery ? (
                <>
                  {/* Recent Searches (ONLY displayed when history has actual entries) */}
                  {historyEnabled && history.length > 0 && (
                    <section className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-[#007AFF] dark:text-sky-400" />
                          <span>{isBengali ? 'সাম্প্রতিক অনুসন্ধান' : 'Recent searches'}</span>
                        </h3>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleClearAllHistory}
                            className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            {isBengali ? 'সব মুছুন' : 'Clear all'}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        {history.slice(0, 5).map((h) => (
                          <div
                            key={h.id}
                            onClick={() => {
                              if (h.target?.view) {
                                onClose();
                                navigate(h.target.view as any, h.target.params);
                              } else {
                                setQuery(h.query);
                                inputRef.current?.focus();
                              }
                            }}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white dark:bg-[#0D1A33] border border-sky-100 dark:border-sky-900/40 hover:border-[#007AFF] dark:hover:border-sky-500/60 transition-colors cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white truncate">
                                {h.selectedTitle || h.query}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteHistoryItem(h.id, e)}
                              className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              aria-label="Remove search"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Explore Services */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {isBengali ? 'জনপ্রিয় পরিষেবা' : 'Explore Services'}
                      </h3>
                      {history.length > 0 && (
                        <button
                          type="button"
                          onClick={handleToggleHistoryEnabled}
                          className="text-[10px] font-bold text-slate-400 hover:text-[#007AFF] dark:hover:text-sky-400 cursor-pointer"
                        >
                          {historyEnabled
                            ? isBengali ? 'ইতিহাস বন্ধ' : 'Disable history'
                            : isBengali ? 'ইতিহাস চালু' : 'Enable history'}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {popularShortcuts.map((item, idx) => (
                        <motion.button
                          type="button"
                          key={item.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(idx * 0.02, 0.12), duration: 0.16 }}
                          onClick={() => handleSelectItem(item)}
                          className="text-left flex items-center gap-3 p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#0D182F] border border-sky-100 dark:border-sky-900/40 shadow-xs hover:border-sky-400/80 dark:hover:border-sky-500/60 hover:bg-sky-50/40 dark:hover:bg-[#11203E] active:scale-[0.99] transition-all cursor-pointer group"
                        >
                          <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200/70 dark:border-sky-400/20 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
                            {renderSearchIcon(item.icon, "w-5 h-5")}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[14px] sm:text-[15px] font-semibold text-slate-900 dark:text-white leading-tight break-words">
                              {isBengali && item.titleBn ? item.titleBn : item.title}
                            </p>
                            <p className="text-xs sm:text-[13px] font-normal text-slate-500 dark:text-slate-400 leading-tight mt-1">
                              {isBengali && item.subtitleBn ? item.subtitleBn : item.subtitle}
                            </p>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#007AFF] dark:group-hover:text-sky-400 transition-colors shrink-0" />
                        </motion.button>
                      ))}
                    </div>
                  </section>
                </>
              ) : (
                <>
                  {/* Unified Suggested Results matching reference UI */}
                  {localResults.flat.length > 0 && (
                    <section className="space-y-2">
                      <div className="flex items-center justify-between px-0.5">
                        <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">
                          {isBengali ? 'প্রস্তাবিত ফলাফল' : 'Suggested results'}
                        </h3>
                      </div>
                      <div className="space-y-2 sm:space-y-2.5">
                        {localResults.flat.slice(0, 8).map((entry, idx) => {
                          const item = entry.item;
                          const titleText = isBengali && item.titleBn ? item.titleBn : item.title;
                          const subText = isBengali && item.subtitleBn ? item.subtitleBn : item.subtitle;
                          const isResolving = Boolean(item.placeId && resolvingPlaceId === item.placeId);
                          return (
                            <motion.button
                              type="button"
                              key={item.id}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: Math.min(idx * 0.015, 0.1), duration: 0.14 }}
                              onClick={() => handleSelectItem(item)}
                              className="w-full text-left flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0D182F] border border-sky-100 dark:border-sky-900/40 shadow-xs hover:border-sky-400/80 dark:hover:border-sky-500/60 hover:bg-sky-50/40 dark:hover:bg-[#11203E] active:scale-[0.99] transition-all cursor-pointer group"
                            >
                              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200/70 dark:border-sky-400/20 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
                                {isResolving ? (
                                  <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                  renderSearchIcon(item.icon, "w-5 h-5 sm:w-5.5 sm:h-5.5")
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-[15px] sm:text-base font-semibold text-slate-900 dark:text-white leading-tight break-words">
                                    <HighlightedText text={titleText} ranges={entry.highlightRanges} />
                                  </p>
                                  {item.isMapDestination && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/10 text-[#007AFF] dark:text-sky-300 shrink-0">
                                      {isBengali ? 'রুট' : 'Route'}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs sm:text-[13px] font-normal text-slate-500 dark:text-slate-400 leading-tight mt-1">
                                  {subText}
                                  {typeof item.lat === 'number' && typeof item.lng === 'number' && (
                                    <span className="ml-1 opacity-80">
                                      • {calculateHaversineDistance(userLatRef.current, userLngRef.current, item.lat, item.lng).toFixed(1)} km
                                    </span>
                                  )}
                                </p>
                              </div>
                              <ArrowUpRight className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-slate-400 group-hover:text-[#007AFF] dark:group-hover:text-sky-400 transition-colors shrink-0" />
                            </motion.button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Live Google Places Autocomplete */}
                  {mergedPlaces.length > 0 && (
                    <section className="space-y-2 mt-4">
                      <div className="flex items-center justify-between px-0.5">
                        <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">
                          {isBengali ? 'জলপাইগুড়ির স্থান ও রাস্তা (ম্যাপ রুট)' : 'Jalpaiguri Places (Auto-Route)'}
                        </h3>
                        <span className="text-xs font-semibold text-[#007AFF] dark:text-sky-400">Google Maps</span>
                      </div>
                      <div className="space-y-2 sm:space-y-2.5">
                        {mergedPlaces.map((place) => {
                          const isResolving = resolvingPlaceId === place.placeId;
                          return (
                            <button
                              type="button"
                              key={place.id}
                              onClick={() => handleSelectItem(place)}
                              disabled={isResolving}
                              className="w-full text-left flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0D182F] border border-sky-100 dark:border-sky-900/40 shadow-xs hover:border-sky-400/80 dark:hover:border-sky-500/60 hover:bg-sky-50/40 dark:hover:bg-[#11203E] active:scale-[0.99] transition-all cursor-pointer group"
                            >
                              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200/70 dark:border-sky-400/20 text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
                                {isResolving ? (
                                  <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                  <MapPin className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-[15px] sm:text-base font-semibold text-slate-900 dark:text-white leading-tight break-words">
                                    {place.title}
                                  </p>
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/10 text-[#007AFF] dark:text-sky-300 shrink-0">
                                    {isBengali ? 'রুট' : 'Route'}
                                  </span>
                                </div>
                                <p className="text-xs sm:text-[13px] font-normal text-slate-500 dark:text-slate-400 leading-tight mt-1">
                                  {place.address}
                                  {typeof place.distanceKm === 'number' && (
                                    <span className="ml-1 opacity-80">• {place.distanceKm.toFixed(1)} km</span>
                                  )}
                                </p>
                              </div>
                              <ArrowUpRight className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-slate-400 group-hover:text-[#007AFF] dark:group-hover:text-sky-400 transition-colors shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* AI / Smart intent suggestions on explicit submit */}
                  {aiSuggestions.length > 0 && (
                    <section className="space-y-1.5">
                      <h3 className="text-xs font-extrabold text-slate-500 dark:text-slate-400 px-1">
                        {isBengali ? 'সম্ভাব্য বিভাগ' : 'Best matching sections'}
                      </h3>
                      <div className="space-y-1.5">
                        {aiSuggestions.map((s, idx) => (
                          <button
                            type="button"
                            key={`${s.view}-${idx}`}
                            onClick={() => executeNavigation({ view: s.view, params: s.params }, { title: s.title })}
                            className="w-full text-left flex items-center gap-2.5 p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-sky-50/80 dark:bg-[#102242] border border-sky-200 dark:border-sky-600/40 hover:border-[#007AFF] cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#13284D] text-[#007AFF] dark:text-sky-400 flex items-center justify-center shrink-0">
                              <Search className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug break-words">{s.title}</p>
                              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-snug">{s.subtitle}</p>
                            </div>
                            <ArrowUpRight className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Places error banner (non-blocking) */}
                  {placesError && !placesLoading && mergedPlaces.length === 0 && (
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1">
                      {isBengali
                        ? 'লাইভ ম্যাপ সাজেশন এই মুহূর্তে পাওয়া যাচ্ছে না; স্থানীয় ফলাফল দেখানো হচ্ছে।'
                        : 'Live map suggestions are temporarily unavailable; showing local results.'}
                    </p>
                  )}

                  {/* Empty state with category shortcuts */}
                  {!hasAnyResult && !placesLoading && !isAiResolving && (
                    <div className="rounded-2xl bg-white dark:bg-[#0D1A33] border border-sky-100 dark:border-sky-900/50 p-5 text-center space-y-3">
                      <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-[#13284D] text-[#007AFF] dark:text-sky-400 flex items-center justify-center mx-auto">
                        <Search className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {isBengali ? 'কোনো সরাসরি ফলাফল পাওয়া যায়নি' : 'No direct matches found'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                          {isBengali
                            ? 'বানান পরীক্ষা করুন অথবা নিচের একটি বিভাগ বেছে নিন।'
                            : 'Check spelling, press Enter for smart routing, or choose a service category below.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-1.5 pt-0.5">
                        {popularShortcuts.slice(0, 4).map((sc) => (
                          <button
                            type="button"
                            key={sc.id}
                            onClick={() => handleSelectItem(sc)}
                            className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#13284D] border border-sky-200/70 dark:border-sky-700/50 text-xs font-bold text-[#007AFF] dark:text-sky-300 cursor-pointer"
                          >
                            {isBengali && sc.titleBn ? sc.titleBn : sc.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const UniversalSearchOverlay = React.memo(UniversalSearchOverlayComponent);
