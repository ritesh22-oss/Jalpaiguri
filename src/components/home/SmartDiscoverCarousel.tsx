import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Globe,
  HelpCircle,
  MapPin,
  MoreVertical,
  Navigation,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLocation } from '../../context/LocationContext';
import { useNav } from '../../context/NavigationContext';
import { VERIFIED_JALPAIGURI_BANKS_AND_ATMS } from '../../data/banksData';
import { EDUCATIONAL_INSTITUTIONS } from '../../data/educationData';
import { VERIFIED_ENHANCED_SCHEMES } from '../../data/governmentSchemesData';
import { CORRIDORS } from '../../data/transportData';
import { Restaurant } from '../../types';
import {
  CATEGORY_LABELS,
  DEFAULT_DISCOVER_CONFIG,
  DiscoverConfig,
  DiscoverCoOccurrenceMap,
  DiscoverLanguage,
  DiscoverLanguagePreference,
  DiscoverMetricsMap,
  DiscoverRecommendation,
  DiscoverUserProfile,
  isFoodDiscoverCategory,
  NON_PROFILED_DISCOVER_CATEGORIES
} from '../../types/discover';
import {
  DISCOVER_UPDATED_EVENT,
  smartDiscoverService
} from '../../services/smartDiscoverService';
import {
  isNativePushAvailable,
  requestPermissionAndRegister
} from '../../services/pushNotificationService';
import {
  fetchDiscoveredDining,
  readPersistedDiningCache
} from '../../utils/diningDiscoveryClient';
import {
  buildDiscoverCandidates,
  createEmptyDiscoverProfile,
  rankDiscoverRecommendations,
  resolveEffectiveLanguage
} from '../../utils/smartDiscoverEngine';
import {
  CATEGORY_THEME_SURFACES,
  SmartDiscoverIllustration
} from './SmartDiscoverIllustrations';

const CARDS_CACHE_PREFIX = 'myjpg_discover_cards_v5_';

function readCachedRecommendations(uid?: string | null): DiscoverRecommendation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${CARDS_CACHE_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return [];
    if (Date.now() - Number(parsed.cachedAt || 0) > 6 * 3_600_000) return [];
    // Mandatory Food-First rule: discard stale caches whose first slide is not Food & Cafés.
    if (!isFoodDiscoverCategory(parsed.items[0]?.candidate?.category)) return [];
    return parsed.items as DiscoverRecommendation[];
  } catch {
    return [];
  }
}

function writeCachedRecommendations(uid: string | null | undefined, items: DiscoverRecommendation[]) {
  if (typeof window === 'undefined' || items.length === 0) return;
  try {
    window.localStorage.setItem(
      `${CARDS_CACHE_PREFIX}${uid || 'guest'}`,
      JSON.stringify({ cachedAt: Date.now(), items: items.slice(0, 10) })
    );
  } catch {
    // ignore storage quota errors
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (event: MediaQueryListEvent) => setReduced(event.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    return undefined;
  }, []);
  return reduced;
}

function getLocalizedFields(rec: DiscoverRecommendation, lang: DiscoverLanguage) {
  const meta = CATEGORY_LABELS[rec.candidate.category];
  const rawPlace =
    rec.candidate.kind === 'listing'
      ? lang === 'bn'
        ? rec.placeNameBn || rec.candidate.titleBn || rec.placeName || rec.candidate.title
        : rec.placeName || rec.candidate.title
      : undefined;

  if (lang === 'bn') {
    return {
      categoryLabel: meta.bn,
      placeName: rawPlace,
      headline: rec.headlineBn,
      reason: rec.reasonBn,
      cta: rec.ctaBn
    };
  }
  if (lang === 'banglish') {
    return {
      categoryLabel: meta.banglish,
      placeName: rawPlace,
      headline: rec.headlineBanglish,
      reason: rec.reasonBanglish,
      cta: rec.ctaBanglish
    };
  }
  return {
    categoryLabel: meta.en,
    placeName: rawPlace,
    headline: rec.headlineEn,
    reason: rec.reasonEn,
    cta: rec.ctaEn
  };
}

export const SmartDiscoverCarousel: React.FC = React.memo(() => {
  const { restaurants, shops, workers, jobs, rentals } = useApp();
  const { user, firebaseUser } = useAuth();
  const { isBengali } = useLanguage();
  const { location } = useLocation();
  const { navigate } = useNav();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [config, setConfig] = useState<DiscoverConfig>(DEFAULT_DISCOVER_CONFIG);
  const [metrics, setMetrics] = useState<DiscoverMetricsMap>({});
  const [coOccurrence, setCoOccurrence] = useState<DiscoverCoOccurrenceMap>({});
  const [profile, setProfile] = useState<DiscoverUserProfile>(() =>
    createEmptyDiscoverProfile(true)
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isInViewport, setIsInViewport] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [whyItem, setWhyItem] = useState<DiscoverRecommendation | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushHint, setPushHint] = useState<string | null>(null);
  const [discoveredDining, setDiscoveredDining] = useState<Restaurant[]>(() =>
    readPersistedDiningCache()
  );
  const [refreshTick, setRefreshTick] = useState(0);

  const [cachedFallback] = useState<DiscoverRecommendation[]>(() =>
    readCachedRecommendations(firebaseUser?.uid)
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const activeSlideIdRef = useRef<string | null>(null);
  const scrollDebounceRef = useRef<number | null>(null);

  const effectiveLang: DiscoverLanguage = useMemo(
    () =>
      resolveEffectiveLanguage(
        profile.languagePreference,
        isBengali,
        config.defaultLanguage || 'en'
      ),
    [profile.languagePreference, isBengali, config.defaultLanguage]
  );

  const showStatusNote = useCallback((text: string) => {
    setStatusNote(text);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusNote(null);
      statusTimerRef.current = null;
    }, 2800);
  }, []);

  const pauseTemporarily = useCallback(() => {
    setIsPaused(true);
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      setIsPaused(false);
      resumeTimerRef.current = null;
    }, 5500);
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
      if (scrollDebounceRef.current !== null) window.clearTimeout(scrollDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const isMinorProfile = typeof user?.age === 'number' && user.age < 18;
    smartDiscoverService
      .loadProfile(firebaseUser?.uid || null, { isMinorProfile })
      .then((loaded) => {
        if (active) setProfile(loaded);
      })
      .catch(() => {});

    smartDiscoverService
      .fetchConfig(false)
      .then((res) => {
        if (!active) return;
        setConfig(res.config);
        setMetrics(res.metrics);
        setCoOccurrence(res.coOccurrence || {});
      })
      .catch(() => {});

    const controller = new AbortController();
    fetchDiscoveredDining({ signal: controller.signal })
      .then((res) => {
        if (active && Array.isArray(res?.businesses) && res.businesses.length > 0) {
          setDiscoveredDining(res.businesses);
        }
      })
      .catch(() => {
        // Keep persisted cache or owner Firestore listings if discovery API is unavailable/quota-limited.
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [firebaseUser?.uid, user?.age]);

  useEffect(() => {
    const onUpdated = () => {
      setProfile(smartDiscoverService.getProfile());
      setRefreshTick((t) => t + 1);
    };
    window.addEventListener(DISCOVER_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(DISCOVER_UPDATED_EVENT, onUpdated);
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
        setConfirmReset(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [isMenuOpen]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsInViewport(entry.isIntersecting);
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const computedRecommendations = useMemo(() => {
    if (!config.enabled || config.killSwitch) return [];
    const candidates = buildDiscoverCandidates(
      {
        restaurants,
        discoveredDining,
        shops,
        workers,
        jobs,
        rentals,
        banks: VERIFIED_JALPAIGURI_BANKS_AND_ATMS,
        education: EDUCATIONAL_INSTITUTIONS,
        corridors: CORRIDORS,
        schemes: VERIFIED_ENHANCED_SCHEMES,
        userLocation: location
          ? {
              lat: location.lat,
              lng: location.lng,
              locality: location.locality || location.name
            }
          : null
      },
      config
    );
    return rankDiscoverRecommendations({
      candidates,
      profile,
      config,
      metrics,
      coOccurrence,
      userLocality: location?.locality || location?.name || 'Jalpaiguri',
      appIsBengali: isBengali,
      prioritizeFoodFirst: true
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    config,
    metrics,
    coOccurrence,
    profile,
    restaurants,
    discoveredDining,
    shops,
    workers,
    jobs,
    rentals,
    location?.lat,
    location?.lng,
    location?.locality,
    location?.name,
    isBengali,
    refreshTick
  ]);

  const recommendations = useMemo(() => {
    if (!config.enabled || config.killSwitch) return [];
    if (computedRecommendations.length > 0) {
      // Never let a stale category-only cached slide override live named listings
      if (computedRecommendations[0]?.hasSpecificListing || cachedFallback.length === 0) {
        return computedRecommendations;
      }
      if (cachedFallback[0]?.hasSpecificListing && isFoodDiscoverCategory(cachedFallback[0]?.candidate?.category)) {
        return cachedFallback;
      }
      return computedRecommendations;
    }
    return cachedFallback;
  }, [config.enabled, config.killSwitch, computedRecommendations, cachedFallback]);

  useEffect(() => {
    if (computedRecommendations.length > 0) {
      // Only overwrite cache if it has real listings OR cache didn't already hold real food listings
      const shouldPersist =
        computedRecommendations[0]?.hasSpecificListing ||
        !cachedFallback[0]?.hasSpecificListing;
      if (shouldPersist) {
        writeCachedRecommendations(firebaseUser?.uid, computedRecommendations);
      }
    }
  }, [computedRecommendations, cachedFallback, firebaseUser?.uid]);

  // Preserve current slide ID across background data updates
  useEffect(() => {
    if (recommendations.length === 0) {
      activeSlideIdRef.current = null;
      setActiveIndex(0);
      return;
    }
    const prevId = activeSlideIdRef.current;
    if (prevId) {
      const preservedIdx = recommendations.findIndex((r) => r.id === prevId);
      if (preservedIdx >= 0) {
        if (preservedIdx !== activeIndex) setActiveIndex(preservedIdx);
        return;
      }
    }
    if (activeIndex >= recommendations.length) {
      setActiveIndex(0);
    }
  }, [recommendations]);

  const activeRec = recommendations[activeIndex] || null;
  useEffect(() => {
    activeSlideIdRef.current = activeRec?.id || null;
  }, [activeRec?.id]);

  // Track impression only for non-sensitive categories
  useEffect(() => {
    if (!activeRec) return;
    if (!NON_PROFILED_DISCOVER_CATEGORIES.has(activeRec.candidate.category)) {
      smartDiscoverService.trackSignal(activeRec.candidate.category, 'impression', {
        entityId: activeRec.id
      });
    }
    const baseText = getLocalizedFields(activeRec, effectiveLang);
    smartDiscoverService.recordHeadlineShown(baseText.headline);
  }, [activeRec?.id, activeRec?.candidate.category, effectiveLang]);

  // Smooth horizontal container scroll ONLY (never forces vertical page scroll!)
  const scrollToSlide = useCallback(
    (index: number) => {
      const len = recommendations.length;
      if (len <= 0) return;
      const wrapped = ((index % len) + len) % len;
      setActiveIndex(wrapped);
      const track = trackRef.current;
      const card = cardRefs.current[wrapped];
      if (!track || !card) return;
      track.scrollTo({
        left: Math.max(0, card.offsetLeft - track.offsetLeft),
        behavior: prefersReducedMotion ? 'auto' : 'smooth'
      });
    },
    [recommendations.length, prefersReducedMotion]
  );

  // Sync activeIndex when user manually swipes horizontally
  const handleTrackScroll = useCallback(() => {
    if (scrollDebounceRef.current !== null) window.clearTimeout(scrollDebounceRef.current);
    scrollDebounceRef.current = window.setTimeout(() => {
      const track = trackRef.current;
      if (!track) return;
      const center = track.scrollLeft;
      let nearest = 0;
      let bestDist = Infinity;
      for (let i = 0; i < cardRefs.current.length; i++) {
        const card = cardRefs.current[i];
        if (!card) continue;
        const dist = Math.abs(card.offsetLeft - track.offsetLeft - center);
        if (dist < bestDist) {
          bestDist = dist;
          nearest = i;
        }
      }
      if (nearest !== activeIndex) {
        setActiveIndex(nearest);
      }
    }, 90);
  }, [activeIndex]);

  // Auto-advance every 8–12s (paused on interaction, hidden tab, viewport exit, modal, reduced-motion)
  useEffect(() => {
    if (
      recommendations.length <= 1 ||
      isPaused ||
      !isInViewport ||
      isMenuOpen ||
      whyItem !== null ||
      prefsOpen ||
      prefersReducedMotion
    ) {
      return;
    }
    const intervalMs = Math.min(12, Math.max(8, config.rotationIntervalSec || 10)) * 1000;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      scrollToSlide(activeIndex + 1);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    recommendations.length,
    isPaused,
    isInViewport,
    isMenuOpen,
    whyItem,
    prefsOpen,
    prefersReducedMotion,
    config.rotationIntervalSec,
    activeIndex,
    scrollToSlide
  ]);

  const handleOpenCard = useCallback(
    (rec: DiscoverRecommendation) => {
      if (!NON_PROFILED_DISCOVER_CATEGORIES.has(rec.candidate.category)) {
        smartDiscoverService.trackSignal(rec.candidate.category, 'click', {
          entityId: rec.id
        });
      }
      navigate(rec.candidate.route, rec.candidate.routeParams);
    },
    [navigate]
  );

  const handleNegativeFeedback = useCallback(
    (rec: DiscoverRecommendation, signal: 'dismiss' | 'not_interested') => {
      setIsMenuOpen(false);
      setConfirmReset(false);
      smartDiscoverService.trackSignal(rec.candidate.category, signal, {
        entityId: rec.id
      });
      setProfile((prev) => ({
        ...prev,
        dismissedIds: [
          { id: rec.id, category: rec.candidate.category, reason: signal, at: Date.now() },
          ...prev.dismissedIds
        ],
        dismissedCategories: {
          ...prev.dismissedCategories,
          [rec.candidate.category]: Date.now()
        },
        updatedAt: Date.now()
      }));
      scrollToSlide(0);
      showStatusNote(
        effectiveLang === 'bn'
          ? signal === 'not_interested'
            ? 'এই ধরনের সুপারিশ বন্ধ থাকবে।'
            : 'এটি কম দেখানো হবে।'
          : effectiveLang === 'banglish'
            ? signal === 'not_interested'
              ? 'Thik ache, ei type ar dekhano hobe na.'
              : 'Ei type kom dekhano hobe.'
            : signal === 'not_interested'
              ? 'Hidden — we will avoid this category.'
              : 'Got it — we will show fewer like this.'
      );
    },
    [effectiveLang, scrollToSlide, showStatusNote]
  );

  const handleLanguageChange = useCallback(
    async (pref: DiscoverLanguagePreference) => {
      const updated = await smartDiscoverService.setLanguagePreference(pref);
      setProfile(updated);
      showStatusNote(
        pref === 'bn'
          ? 'ভাষা: বাংলা'
          : pref === 'banglish'
            ? 'Bhasha: Banglish'
            : pref === 'en'
              ? 'Language: English'
              : 'Following app language'
      );
    },
    [showStatusNote]
  );

  const handleTogglePersonalization = useCallback(async () => {
    if (profile.isMinorProfile) return;
    const nextEnabled = !profile.personalizationEnabled;
    const updated = await smartDiscoverService.setPersonalizationEnabled(nextEnabled);
    setProfile(updated);
    showStatusNote(nextEnabled ? 'Personalization enabled.' : 'Personalization paused.');
  }, [profile.isMinorProfile, profile.personalizationEnabled, showStatusNote]);

  const handleTogglePushRecommendations = useCallback(async () => {
    if (profile.isMinorProfile || pushBusy) return;
    setPushBusy(true);
    setPushHint(null);
    const nextEnabled = !profile.notificationPrefs.recommendationsEnabled;

    try {
      if (nextEnabled) {
        if (!firebaseUser) {
          setPushHint('Sign in to enable personalized mobile alerts.');
          return;
        }
        const idToken = await firebaseUser.getIdToken();
        const res = await requestPermissionAndRegister(idToken);
        if (!res.supported) {
          setPushHint('Preference saved. Push delivery activates inside the MYJPG Android app.');
        } else if (!res.granted) {
          setPushHint('Notification permission was declined on this device.');
          return;
        } else if (!res.registered) {
          setPushHint('Saved locally. Device token registration will retry automatically.');
        } else {
          setPushHint('Personalized mobile alerts enabled on this Android device.');
        }
      }
      const updated = await smartDiscoverService.updateNotificationPrefs({
        recommendationsEnabled: nextEnabled,
        channels: {
          ...profile.notificationPrefs.channels,
          recommendations: nextEnabled
        }
      });
      setProfile(updated);
    } finally {
      setPushBusy(false);
    }
  }, [profile.isMinorProfile, profile.notificationPrefs, firebaseUser, pushBusy]);

  const handleResetHistory = useCallback(async () => {
    setIsMenuOpen(false);
    setConfirmReset(false);
    const fresh = await smartDiscoverService.resetHistory();
    setProfile(fresh);
    scrollToSlide(0);
    showStatusNote(
      effectiveLang === 'bn'
        ? 'সুপারিশের ইতিহাস রিসেট হয়েছে।'
        : effectiveLang === 'banglish'
          ? 'History clear kora hoyeche.'
          : 'Recommendation history cleared.'
    );
  }, [effectiveLang, scrollToSlide, showStatusNote]);

  if (!config.enabled || config.killSwitch || !activeRec) {
    return null;
  }

  const headingLabel =
    effectiveLang === 'bn' ? 'আপনার জন্য বিশেষ' : 'Especially for You';

  return (
    <section
      ref={sectionRef}
      id="home-smart-discover"
      aria-label={headingLabel}
      className="space-y-3"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      {/* Clean section header */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4.5 h-4.5 text-[#0077B6] dark:text-[#22D3EE] shrink-0" />
          <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight truncate">
            {headingLabel}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {statusNote ? (
            <span role="status" className="text-[11px] font-semibold text-[#0077B6] dark:text-[#22D3EE]">
              {statusNote}
            </span>
          ) : (
            <span className="text-xs font-medium text-slate-500 dark:text-[#A8BDD0] hidden min-[360px]:inline">
              {effectiveLang === 'bn' ? 'আপনার জন্য' : 'Just for you'}
            </span>
          )}

          {/* Three-dot options menu cleanly outside the photo */}
          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              id="smart-discover-menu-btn"
              aria-label={isBengali ? 'সুপারিশ অপশন' : 'Recommendation options'}
              aria-expanded={isMenuOpen}
              onClick={(e) => {
                e.stopPropagation();
                setIsMenuOpen((open) => !open);
                setConfirmReset(false);
              }}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-[#A8BDD0] hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {isMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-60 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#102337] shadow-xl py-1.5 z-30 text-left"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNegativeFeedback(activeRec, 'dismiss')}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>
                    {effectiveLang === 'bn'
                      ? 'কম দেখান'
                      : effectiveLang === 'banglish'
                        ? 'Eta kom dekhao'
                        : 'Show less like this'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNegativeFeedback(activeRec, 'not_interested')}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>
                    {effectiveLang === 'bn'
                      ? 'আগ্রহী নই'
                      : effectiveLang === 'banglish'
                        ? 'Interested noi'
                        : 'Not interested'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    scrollToSlide(activeIndex + 1);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>
                    {effectiveLang === 'bn'
                      ? 'অন্য কিছু দেখান'
                      : effectiveLang === 'banglish'
                        ? 'Onno kichu dekhao'
                        : 'Show something else'}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    setWhyItem(activeRec);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#0077B6] dark:text-[#22D3EE]" />
                  <span>
                    {effectiveLang === 'bn'
                      ? 'এটি কেন দেখাচ্ছে?'
                      : effectiveLang === 'banglish'
                        ? 'Eta keno dekhachhe?'
                        : 'Why am I seeing this?'}
                  </span>
                </button>

                <div className="my-1 border-t border-slate-100 dark:border-white/10" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    setPushHint(null);
                    setPrefsOpen(true);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#0077B6] dark:text-[#22D3EE]" />
                  <span>
                    {effectiveLang === 'bn'
                      ? 'ভাষা ও অ্যালার্ট পছন্দ'
                      : effectiveLang === 'banglish'
                        ? 'Language & Alerts'
                        : 'Language & preferences'}
                  </span>
                </button>

                {!confirmReset ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setConfirmReset(true)}
                    className="w-full px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {effectiveLang === 'bn'
                        ? 'ইতিহাস রিসেট করুন'
                        : effectiveLang === 'banglish'
                          ? 'History reset koro'
                          : 'Reset recommendation history'}
                    </span>
                  </button>
                ) : (
                  <div className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/40 space-y-1.5">
                    <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      Clear your Discover preferences?
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleResetHistory}
                        className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="flex-1 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Horizontal editorial scroll-snap carousel with peek & manual controls */}
      <div className="relative">
        <div
          ref={trackRef}
          role="region"
          aria-roledescription="carousel"
          aria-label={headingLabel}
          tabIndex={0}
          onScroll={handleTrackScroll}
          onTouchStart={pauseTemporarily}
          onKeyDown={(e) => {
            if (recommendations.length <= 1) return;
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              pauseTemporarily();
              scrollToSlide(activeIndex + 1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              pauseTemporarily();
              scrollToSlide(activeIndex - 1);
            }
          }}
          className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth pb-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#009DDB] rounded-[20px]"
        >
          {recommendations.map((rec, idx) => {
            const theme = CATEGORY_THEME_SURFACES[rec.candidate.category] || CATEGORY_THEME_SURFACES.shops;
            const baseCopy = getLocalizedFields(rec, effectiveLang);
            const headline = baseCopy.headline;
            const cta = baseCopy.cta;
            const isListing = rec.hasSpecificListing && rec.candidate.kind === 'listing';
            const placeName = isListing
              ? baseCopy.placeName || rec.candidate.title
              : baseCopy.categoryLabel;

            // Banner priority: 1) Authentic real listing photo, 2) Locally bundled custom 16:9 editorial SVG scene (zero Gemini billing dependency).
            const realPhotoUrl =
              rec.candidate.isRealListingPhoto && rec.candidate.illustrationUrl && !brokenImages[rec.candidate.illustrationUrl]
                ? rec.candidate.illustrationUrl
                : null;

            const chipLabel =
              effectiveLang === 'bn'
                ? theme.contextLabelBn
                : effectiveLang === 'banglish'
                  ? theme.contextLabelBanglish
                  : theme.contextLabelEn;

            const metaLineParts = [
              rec.candidate.locality || (isListing ? 'Jalpaiguri' : ''),
              rec.distanceText || ''
            ].filter(Boolean);

            const dirCoords =
              rec.directionCoords ||
              (typeof rec.candidate.lat === 'number' &&
              Number.isFinite(rec.candidate.lat) &&
              typeof rec.candidate.lng === 'number' &&
              Number.isFinite(rec.candidate.lng)
                ? { lat: rec.candidate.lat, lng: rec.candidate.lng }
                : undefined);
            const hasCoords = Boolean(dirCoords);

            return (
              <div
                key={rec.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                className={`snap-start shrink-0 w-[92%] sm:w-[82%] md:w-[68%] flex flex-col rounded-[20px] overflow-hidden border ${theme.borderLight} ${theme.borderDark} ${theme.bodyLight} ${theme.bodyDark} transition-colors`}
              >
                {/* TOP: Authentic listing photo OR locally bundled custom 16:9 editorial SVG scene */}
                <button
                  type="button"
                  onClick={() => handleOpenCard(rec)}
                  aria-label={placeName}
                  className={`relative w-full aspect-[16/9] max-h-[210px] overflow-hidden block text-left cursor-pointer ${theme.surfaceFallbackClass}`}
                >
                  {realPhotoUrl ? (
                    <img
                      src={realPhotoUrl}
                      alt={placeName}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({
                          ...prev,
                          [realPhotoUrl]: true
                        }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <SmartDiscoverIllustration
                      assetId={rec.illustrationAssetId}
                      category={rec.candidate.category}
                      className="w-full h-full block"
                    />
                  )}

                  {/* Subtle top-left scrim purely for contextual label legibility */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#091323]/45 to-transparent"
                  />

                  {/* Single short contextual label top-left */}
                  <span
                    className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-xs ${theme.chipBg}`}
                  >
                    {chipLabel}
                  </span>
                </button>

                {/* MIDDLE + BOTTOM: Matte, consistently readable card body */}
                <div className="flex flex-col flex-1 p-4 gap-3">
                  {/* Headline */}
                  <button
                    type="button"
                    onClick={() => handleOpenCard(rec)}
                    className="text-left cursor-pointer focus:outline-none focus-visible:underline"
                  >
                    <h3
                      id={idx === activeIndex ? 'smart-discover-headline' : undefined}
                      className="text-[17px] sm:text-[18px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug"
                    >
                      {headline}
                    </h3>
                  </button>

                  {/* Hairline divider + Full-width real place details + Bottom action bar */}
                  <div className="mt-auto pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => handleOpenCard(rec)}
                      className="w-full min-w-0 text-left cursor-pointer space-y-1"
                    >
                      <p
                        id={idx === activeIndex ? 'smart-discover-place-name' : undefined}
                        className="text-[14px] sm:text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug break-words"
                      >
                        {placeName}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-[#A8BDD0]">
                        {metaLineParts.length > 0 && (
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <MapPin className={`w-3.5 h-3.5 shrink-0 ${theme.accentLight} ${theme.accentDark}`} />
                            <span className="break-words">{metaLineParts.join(' · ')}</span>
                          </span>
                        )}
                        {rec.candidate.hoursText && (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <Clock className="w-3 h-3 shrink-0 opacity-80" />
                            <span>{rec.candidate.hoursText}</span>
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        id={idx === activeIndex ? 'smart-discover-cta' : undefined}
                        onClick={() => handleOpenCard(rec)}
                        className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1 ${theme.ctaClass}`}
                      >
                        <span>{isListing ? (effectiveLang === 'bn' ? 'বিস্তারিত' : 'View Details') : cta}</span>
                      </button>

                      {hasCoords && (
                        <button
                          type="button"
                          id={idx === activeIndex ? 'smart-discover-directions' : undefined}
                          aria-label={isBengali ? 'দিকনির্দেশ' : 'Directions'}
                          title={isBengali ? 'দিকনির্দেশ' : 'Directions'}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!NON_PROFILED_DISCOVER_CATEGORIES.has(rec.candidate.category)) {
                              smartDiscoverService.trackSignal(rec.candidate.category, 'click', {
                                entityId: rec.id
                              });
                            }
                            navigate('maps-explorer', {
                              viewMode: 'map',
                              autoRoute: true,
                              targetPlace: {
                                id: rec.id,
                                name: placeName,
                                lat: dirCoords!.lat,
                                lng: dirCoords!.lng,
                                formattedAddress: rec.candidate.locality || 'Jalpaiguri'
                              }
                            });
                          }}
                          className="shrink-0 min-w-[44px] min-h-[44px] rounded-xl bg-[#009DDB] hover:bg-[#0086BD] text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Navigation className="w-4.5 h-4.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Manual Prev / Next circular controls overlaid cleanly on the track edge */}
        {recommendations.length > 1 && (
          <>
            {activeIndex > 0 && (
              <button
                type="button"
                aria-label={isBengali ? 'পূর্ববর্তী সুপারিশ' : 'Previous recommendation'}
                onClick={() => {
                  pauseTemporarily();
                  scrollToSlide(activeIndex - 1);
                }}
                className="hidden sm:flex absolute left-2 top-[88px] -translate-y-1/2 w-9 h-9 rounded-full bg-[#091323]/80 hover:bg-[#091323] text-white border border-white/20 items-center justify-center shadow-md cursor-pointer z-10"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              aria-label={isBengali ? 'পরবর্তী সুপারিশ' : 'Next recommendation'}
              onClick={() => {
                pauseTemporarily();
                scrollToSlide(activeIndex + 1);
              }}
              className="flex absolute right-1.5 top-[88px] -translate-y-1/2 w-9 h-9 rounded-full bg-[#091323]/80 hover:bg-[#091323] text-white border border-white/20 items-center justify-center shadow-md cursor-pointer z-10"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Pagination indicators */}
      {recommendations.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-0.5" role="tablist" aria-label="Recommendation slides">
          {recommendations.map((rec, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={rec.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Slide ${idx + 1}: ${getLocalizedFields(rec, effectiveLang).headline}`}
                onClick={() => {
                  pauseTemporarily();
                  scrollToSlide(idx);
                }}
                className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'w-6 bg-[#009DDB] dark:bg-[#22D3EE]'
                    : 'w-1.5 bg-slate-300 dark:bg-slate-600 hover:bg-slate-400'
                }`}
              />
            );
          })}
        </div>
      )}

      {/* Transparent "Why am I seeing this?" modal */}
      {whyItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Why am I seeing this?"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setWhyItem(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#102337] p-4 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#0077B6] dark:text-[#22D3EE]" />
                <span>Why am I seeing this?</span>
              </h4>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setWhyItem(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0D1E31] border border-slate-200/70 dark:border-white/10 p-3 space-y-1">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {getLocalizedFields(whyItem, effectiveLang).headline}
              </p>
              {getLocalizedFields(whyItem, effectiveLang).placeName && (
                <p className="text-xs font-semibold text-[#0077B6] dark:text-[#22D3EE]">
                  {getLocalizedFields(whyItem, effectiveLang).placeName}
                </p>
              )}
              <p className="text-[11px] text-slate-600 dark:text-[#A8BDD0]">
                {getLocalizedFields(whyItem, effectiveLang).reason}
              </p>
            </div>

            <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-[#A8BDD0]">
              <div className="flex items-center justify-between">
                <span>Your MYJPG activity</span>
                <span className="font-bold text-slate-800 dark:text-white">
                  {Math.round(whyItem.scoreBreakdown.interest * 100)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Nearby relevance</span>
                <span className="font-bold text-slate-800 dark:text-white">
                  {Math.round(whyItem.scoreBreakdown.geo * 100)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Time of day (IST)</span>
                <span className="font-bold text-slate-800 dark:text-white">
                  {Math.round(whyItem.scoreBreakdown.context * 100)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Match confidence</span>
                <span className="font-bold text-[#0077B6] dark:text-[#22D3EE]">
                  {Math.round(whyItem.confidence * 100)}%
                </span>
              </div>
            </div>

            <p className="text-[10px] leading-relaxed text-slate-500 dark:text-[#A8BDD0]/80 border-t border-slate-100 dark:border-white/10 pt-2">
              MYJPG never uses SOS, blood requests, medical searches, hardship status, or private health details to profile recommendations.
            </p>
          </div>
        </div>
      )}

      {/* Language, Privacy & Notification Preferences modal */}
      {prefsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Smart Discover preferences"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setPrefsOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#102337] p-4 space-y-3.5 shadow-xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-[#0077B6] dark:text-[#22D3EE]" />
                <span>Discover Preferences</span>
              </h4>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPrefsOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#0077B6] dark:text-[#22D3EE]" />
                <span>Language</span>
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'app', label: 'Follow App' },
                    { id: 'en', label: 'English' },
                    { id: 'bn', label: 'বাংলা' },
                    { id: 'banglish', label: 'Banglish' }
                  ] as Array<{ id: DiscoverLanguagePreference; label: string }>
                ).map((opt) => {
                  const selected = profile.languagePreference === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void handleLanguageChange(opt.id)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0077B6] text-white border-transparent'
                          : 'bg-slate-50 dark:bg-[#0D1E31] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 p-3 flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0077B6] dark:text-[#22D3EE]" />
                  <span>Adaptive suggestions</span>
                </p>
                <p className="text-[10px] text-slate-500 dark:text-[#A8BDD0]">
                  {profile.isMinorProfile
                    ? 'Behavioral profiling is automatically disabled for minor profiles.'
                    : 'Use non-sensitive MYJPG activity to personalize cards.'}
                </p>
              </div>
              <button
                type="button"
                disabled={profile.isMinorProfile}
                onClick={() => void handleTogglePersonalization()}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                  profile.personalizationEnabled && !profile.isMinorProfile
                    ? 'bg-[#0077B6] text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {profile.personalizationEnabled && !profile.isMinorProfile ? 'On' : 'Off'}
              </button>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#0077B6] dark:text-[#22D3EE]" />
                    <span>Mobile recommendation alerts</span>
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-[#A8BDD0]">
                    {isNativePushAvailable()
                      ? 'Opt-in only, normal priority, quiet during night hours.'
                      : 'Opt-in saved; push delivery runs in the MYJPG Android app.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={profile.isMinorProfile || pushBusy}
                  onClick={() => void handleTogglePushRecommendations()}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                    profile.notificationPrefs.recommendationsEnabled && !profile.isMinorProfile
                      ? 'bg-[#0077B6] text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {pushBusy
                    ? '…'
                    : profile.notificationPrefs.recommendationsEnabled && !profile.isMinorProfile
                      ? 'On'
                      : 'Off'}
                </button>
              </div>
              {pushHint && (
                <p className="text-[10px] font-semibold text-[#0077B6] dark:text-[#22D3EE]">
                  {pushHint}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setPrefsOpen(false);
                void handleResetHistory();
              }}
              className="w-full py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset recommendation history</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
});

SmartDiscoverCarousel.displayName = 'SmartDiscoverCarousel';
