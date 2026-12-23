import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Globe,
  HelpCircle,
  MapPin,
  MoreVertical,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLocation } from '../../context/LocationContext';
import { useNav } from '../../context/NavigationContext';
import { VERIFIED_JALPAIGURI_BANKS_AND_ATMS } from '../../data/banksData';
import { EDUCATIONAL_INSTITUTIONS } from '../../data/educationData';
import { VERIFIED_ENHANCED_SCHEMES } from '../../data/governmentSchemesData';
import { CORRIDORS } from '../../data/transportData';
import {
  CATEGORY_LABELS,
  DEFAULT_DISCOVER_CONFIG,
  DiscoverConfig,
  DiscoverCoOccurrenceMap,
  DiscoverLanguage,
  DiscoverLanguagePreference,
  DiscoverMetricsMap,
  DiscoverRecommendation,
  DiscoverRecommendationCopy,
  DiscoverUserProfile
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
  buildDiscoverCandidates,
  createEmptyDiscoverProfile,
  rankDiscoverRecommendations,
  resolveEffectiveLanguage
} from '../../utils/smartDiscoverEngine';
import {
  CATEGORY_THEME_SURFACES,
  SmartDiscoverIllustration
} from './SmartDiscoverIllustrations';

const CARDS_CACHE_PREFIX = 'myjpg_discover_cards_v2_';

function readCachedRecommendations(uid?: string | null): DiscoverRecommendation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${CARDS_CACHE_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return [];
    if (Date.now() - Number(parsed.cachedAt || 0) > 6 * 3_600_000) return [];
    // Never restore a bank/ATM first slide from stale cache
    if (parsed.items[0]?.candidate?.category === 'banks_atms') return [];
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
      description: rec.descriptionBn,
      reason: rec.reasonBn,
      cta: rec.ctaBn,
      freshness: rec.freshnessLabelBn
    };
  }
  if (lang === 'banglish') {
    return {
      categoryLabel: meta.banglish,
      placeName: rawPlace,
      headline: rec.headlineBanglish,
      description: rec.descriptionBanglish,
      reason: rec.reasonBanglish,
      cta: rec.ctaBanglish,
      freshness: rec.freshnessLabelBanglish
    };
  }
  return {
    categoryLabel: meta.en,
    placeName: rawPlace,
    headline: rec.headlineEn,
    description: rec.descriptionEn,
    reason: rec.reasonEn,
    cta: rec.ctaEn,
    freshness: rec.freshnessLabelEn
  };
}

export const SmartDiscoverCarousel: React.FC = () => {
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
  const [direction, setDirection] = useState<1 | -1>(1);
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
  const [aiCopyMap, setAiCopyMap] = useState<Record<string, DiscoverRecommendationCopy>>({});
  const [refreshTick, setRefreshTick] = useState(0);
  const [swipeDragX, setSwipeDragX] = useState(0);

  const [cachedFallback] = useState<DiscoverRecommendation[]>(() =>
    readCachedRecommendations(firebaseUser?.uid)
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const isHorizontalSwipeRef = useRef(false);
  const activeSlideIdRef = useRef<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const requestedCopyKeysRef = useRef<Set<string>>(new Set());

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

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  // Load cached/remote config and user profile immediately without blocking first paint.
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

    return () => {
      active = false;
    };
  }, [firebaseUser?.uid, user?.age]);

  // Event-driven refresh (zero 1s polling).
  useEffect(() => {
    const onUpdated = () => {
      setProfile(smartDiscoverService.getProfile());
      setRefreshTick((t) => t + 1);
    };
    window.addEventListener(DISCOVER_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(DISCOVER_UPDATED_EVENT, onUpdated);
  }, []);

  // Close feedback menu on outside pointer click.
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

  // Pause auto-rotation whenever scrolled outside viewport or page tab is hidden.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsInViewport(entry.isIntersecting);
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Compute live candidates exclusively from actual MYJPG data sources.
  const computedRecommendations = useMemo(() => {
    if (!config.enabled || config.killSwitch) return [];
    const candidates = buildDiscoverCandidates(
      {
        restaurants,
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
    if (computedRecommendations.length > 0) return computedRecommendations;
    return cachedFallback;
  }, [config.enabled, config.killSwitch, computedRecommendations, cachedFallback]);

  // Persist fresh recommendation snapshot for cache-first next render.
  useEffect(() => {
    if (computedRecommendations.length > 0) {
      writeCachedRecommendations(firebaseUser?.uid, computedRecommendations);
    }
  }, [computedRecommendations, firebaseUser?.uid]);

  // Preserve the user's current slide ID across background data updates unless it was dismissed/removed.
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

  // Record impression & headline anti-repetition.
  useEffect(() => {
    if (!activeRec) return;
    smartDiscoverService.trackSignal(activeRec.candidate.category, 'impression', {
      entityId: activeRec.id
    });
    const baseText = getLocalizedFields(activeRec, effectiveLang);
    smartDiscoverService.recordHeadlineShown(baseText.headline);
  }, [activeRec?.id, activeRec?.candidate.category, effectiveLang]);

  // Optional non-blocking background Gemini copy enhancement (never delays initial render).
  useEffect(() => {
    if (!activeRec || !config.geminiCopyEnabled || config.killSwitch) return;
    const key = `${activeRec.id}:${effectiveLang}`;
    if (aiCopyMap[key] || requestedCopyKeysRef.current.has(key)) return;
    requestedCopyKeysRef.current.add(key);

    let cancelled = false;
    smartDiscoverService
      .enhanceCopyInBackground(activeRec, effectiveLang)
      .then((enhanced) => {
        if (!cancelled && enhanced && enhanced.source === 'gemini') {
          setAiCopyMap((prev) => ({ ...prev, [key]: enhanced }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeRec, effectiveLang, config.geminiCopyEnabled, config.killSwitch, aiCopyMap]);

  // Gentle auto-rotation every 7–10s (pauses on interaction, viewport exit, or reduced-motion).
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
    const intervalMs = Math.min(10, Math.max(7, config.rotationIntervalSec || 8)) * 1000;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % recommendations.length);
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
    config.rotationIntervalSec
  ]);

  const goNext = useCallback(() => {
    if (recommendations.length <= 1) return;
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % recommendations.length);
  }, [recommendations.length]);

  const goPrev = useCallback(() => {
    if (recommendations.length <= 1) return;
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + recommendations.length) % recommendations.length);
  }, [recommendations.length]);

  const handleOpenCard = useCallback(
    (rec: DiscoverRecommendation) => {
      smartDiscoverService.trackSignal(rec.candidate.category, 'click', {
        entityId: rec.id
      });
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
      setActiveIndex(0);
      if (effectiveLang === 'bn') {
        showStatusNote(
          signal === 'not_interested' ? 'এই ধরনের সুপারিশ বন্ধ থাকবে।' : 'এটি কম দেখানো হবে।'
        );
      } else if (effectiveLang === 'banglish') {
        showStatusNote(
          signal === 'not_interested' ? 'Thik ache, ei type ar dekhano hobe na.' : 'Ei type kom dekhano hobe.'
        );
      } else {
        showStatusNote(
          signal === 'not_interested'
            ? 'Hidden — we will avoid this category.'
            : 'Got it — we will show fewer like this.'
        );
      }
    },
    [effectiveLang, showStatusNote]
  );

  const handleLanguageChange = useCallback(async (pref: DiscoverLanguagePreference) => {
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
  }, [showStatusNote]);

  const handleTogglePersonalization = useCallback(async () => {
    if (profile.isMinorProfile) return;
    const nextEnabled = !profile.personalizationEnabled;
    const updated = await smartDiscoverService.setPersonalizationEnabled(nextEnabled);
    setProfile(updated);
    showStatusNote(
      nextEnabled ? 'Personalization enabled.' : 'Personalization paused.'
    );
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
    setAiCopyMap({});
    requestedCopyKeysRef.current.clear();
    setActiveIndex(0);
    showStatusNote(
      effectiveLang === 'bn'
        ? 'সুপারিশের ইতিহাস রিসেট হয়েছে।'
        : effectiveLang === 'banglish'
          ? 'History clear kora hoyeche.'
          : 'Recommendation history cleared.'
    );
  }, [effectiveLang, showStatusNote]);

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    setIsPaused(true);
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
    touchStartYRef.current = event.touches[0]?.clientY ?? null;
    isHorizontalSwipeRef.current = false;
  };

  const handleTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    const startY = touchStartYRef.current;
    if (startX === null || startY === null) return;
    const curX = event.touches[0]?.clientX ?? startX;
    const curY = event.touches[0]?.clientY ?? startY;
    const dx = curX - startX;
    const dy = curY - startY;

    if (!isHorizontalSwipeRef.current && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      isHorizontalSwipeRef.current = true;
    }
    if (isHorizontalSwipeRef.current && !prefersReducedMotion) {
      const damped = Math.max(-44, Math.min(44, dx * 0.35));
      setSwipeDragX(damped);
    }
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    const wasHorizontal = isHorizontalSwipeRef.current;
    isHorizontalSwipeRef.current = false;
    setSwipeDragX(0);
    if (startX !== null && wasHorizontal) {
      const deltaX = (event.changedTouches[0]?.clientX ?? startX) - startX;
      if (deltaX < -38) goNext();
      else if (deltaX > 38) goPrev();
    }
    setIsPaused(false);
  };

  // Gracefully hide when disabled, kill switch active, or no eligible real recommendations exist.
  if (!config.enabled || config.killSwitch || !activeRec) {
    return null;
  }

  const theme = CATEGORY_THEME_SURFACES[activeRec.candidate.category];
  const baseCopy = getLocalizedFields(activeRec, effectiveLang);
  const aiOverride = aiCopyMap[`${activeRec.id}:${effectiveLang}`];
  const headline = aiOverride?.headline || baseCopy.headline;
  const description = aiOverride?.shortDescription || baseCopy.description;
  const reason = aiOverride?.reason || baseCopy.reason;
  const cta = aiOverride?.actionLabel || baseCopy.cta;
  const placeName = baseCopy.placeName;

  const rawIllustration = activeRec.candidate.illustrationUrl;
  const showCustomPhoto = Boolean(rawIllustration && !brokenImages[rawIllustration]);

  const headingLabel =
    effectiveLang === 'bn'
      ? 'আপনার জন্য বাছাই'
      : effectiveLang === 'banglish'
        ? 'Tomar jonno Discover'
        : 'Discover for you';

  return (
    <section
      ref={sectionRef}
      id="home-smart-discover"
      aria-label={headingLabel}
      className="space-y-2.5"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      {/* Compact section header */}
      <div className="flex items-center justify-between px-0.5 gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 whitespace-normal">
            {headingLabel}
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {statusNote && (
            <span
              role="status"
              className="text-[10px] font-semibold text-[#0284C7] dark:text-[#38BDF8]"
            >
              {statusNote}
            </span>
          )}
          {recommendations.length > 1 && (
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Recommendation slides">
              <button
                type="button"
                aria-label="Previous recommendation"
                onClick={goPrev}
                className="hidden sm:flex w-5 h-5 rounded-full items-center justify-center text-slate-400 hover:text-[#0284C7] hover:bg-sky-50 dark:hover:bg-sky-900/40 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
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
                      setDirection(idx >= activeIndex ? 1 : -1);
                      setActiveIndex(idx);
                    }}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      isActive
                        ? 'w-5 bg-gradient-to-r from-[#0284C7] to-[#06B6D4]'
                        : 'w-1.5 bg-sky-200 dark:bg-slate-700 hover:bg-sky-300 dark:hover:bg-slate-600'
                    }`}
                  />
                );
              })}
              <button
                type="button"
                aria-label="Next recommendation"
                onClick={goNext}
                className="hidden sm:flex w-5 h-5 rounded-full items-center justify-center text-slate-400 hover:text-[#0284C7] hover:bg-sky-50 dark:hover:bg-sky-900/40 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Discovery Carousel Card — natural expanding height, 60/40 illustration layout, zero truncation */}
      <div
        className={`relative rounded-[20px] border ${theme.borderLight} ${theme.borderDark} bg-gradient-to-br ${theme.cardLight} ${theme.cardDark} shadow-[0_6px_22px_-8px_rgba(2,132,199,0.18)] dark:shadow-[0_10px_26px_-10px_rgba(2,6,23,0.75)] transition-colors`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Subtle decorative background geometry (clipped cleanly without clipping menu popup) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[20px]">
          <div className={`-top-10 -right-10 absolute w-36 h-36 rounded-full ${theme.decorCircleLight} ${theme.decorCircleDark} blur-2xl`} />
          <div className="bottom-0 left-0 absolute w-24 h-24 rounded-full bg-cyan-200/20 dark:bg-cyan-500/5 blur-xl" />
        </div>

        <div className="relative overflow-hidden rounded-[20px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${activeRec.id}:${effectiveLang}`}
              initial={
                prefersReducedMotion
                  ? false
                  : { opacity: 0, x: direction > 0 ? 22 : -22 }
              }
              animate={{ opacity: 1, x: swipeDragX }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: direction > 0 ? -22 : 22 }
              }
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="relative p-4 sm:p-5 flex flex-col gap-3.5"
            >
              {/* Content + Category Vector Illustration split (~60% copy / ~40% illustration) */}
              <div className="flex items-start justify-between gap-2.5 sm:gap-4">
                {/* Left Copy Stack — min-w-0 & natural wrap, ZERO truncation */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  {/* Category & distance metadata line (zero pill boxes per design standard) */}
                  <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] leading-snug">
                    <span className={`font-bold uppercase tracking-wide whitespace-normal break-words ${theme.accentTextLight} ${theme.accentTextDark}`}>
                      {baseCopy.categoryLabel}
                    </span>
                    {activeRec.distanceText && (
                      <span className="font-semibold text-slate-500 dark:text-slate-400 whitespace-normal">
                        · {activeRec.distanceText}
                      </span>
                    )}
                    {baseCopy.freshness && (
                      <span className="font-medium text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-normal">
                        · {baseCopy.freshness}
                      </span>
                    )}
                  </div>

                  {/* Primary catchy personalized headline */}
                  <h4
                    id="smart-discover-headline"
                    className="text-[15px] sm:text-[17px] font-extrabold text-slate-900 dark:text-white leading-snug whitespace-normal break-words"
                  >
                    {headline}
                  </h4>

                  {/* Full Complete Place / Business / Institution Name (separate from headline, never truncated) */}
                  {placeName && (
                    <div
                      id="smart-discover-place-name"
                      className="flex items-start gap-1.5 pt-0.5"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                      <p className="text-[13px] sm:text-[14px] font-bold text-[#0369A1] dark:text-[#7DD3FC] leading-snug whitespace-normal break-words">
                        {placeName}
                      </p>
                    </div>
                  )}

                  {/* Full readable description (only supported details) */}
                  <p
                    id="smart-discover-description"
                    className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-normal break-words"
                  >
                    {description}
                  </p>
                </div>

                {/* Right Category Artwork Pane (~40% on wider viewports, gracefully compact on small phones, clear of 3-dot icon) */}
                <div className="shrink-0 self-center w-[84px] min-[360px]:w-[96px] sm:w-[38%] sm:max-w-[152px] pt-5 sm:pt-3 flex items-center justify-center">
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.28, ease: 'easeOut' }}
                    className="w-full"
                  >
                    {showCustomPhoto ? (
                      <img
                        src={rawIllustration}
                        alt={baseCopy.categoryLabel}
                        loading="lazy"
                        className="w-full h-20 sm:h-24 rounded-2xl object-cover shadow-xs"
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [rawIllustration!]: true
                          }))
                        }
                      />
                    ) : (
                      <SmartDiscoverIllustration
                        category={activeRec.candidate.category}
                        prefersReducedMotion={prefersReducedMotion}
                        className="w-full h-auto max-h-[86px] min-[360px]:max-h-[96px] sm:max-h-[112px]"
                      />
                    )}
                  </motion.div>
                </div>
              </div>

              {/* Footer row: Natural contextual reason + Non-overlapping CTA button */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2.5 border-t border-sky-200/60 dark:border-sky-800/45">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-snug whitespace-normal break-words min-w-[140px] flex-1">
                  {reason}
                </span>
                <button
                  type="button"
                  id="smart-discover-cta"
                  onClick={() => handleOpenCard(activeRec)}
                  className={`shrink-0 ml-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[14px] bg-gradient-to-r ${theme.ctaGradient} hover:from-[#0369A1] hover:to-[#0891B2] text-white text-xs font-bold shadow-xs active:scale-95 transition-transform cursor-pointer`}
                >
                  <span>{cta}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Three-dot feedback menu — positioned cleanly above artwork pane */}
        <div ref={menuContainerRef} className="absolute top-2.5 right-2.5 z-20">
          <button
            type="button"
            id="smart-discover-menu-btn"
            aria-label="Recommendation options"
            aria-expanded={isMenuOpen}
            onClick={(e) => {
              e.stopPropagation();
              setIsMenuOpen((open) => !open);
              setConfirmReset(false);
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-sky-100/80 dark:hover:bg-sky-900/50 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {isMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-1.5 w-60 rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-white dark:bg-[#101A2C] shadow-lg py-1.5 z-30 text-left"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNegativeFeedback(activeRec, 'dismiss')}
                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 flex items-center gap-2.5 cursor-pointer"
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
                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 flex items-center gap-2.5 cursor-pointer"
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
                  goNext();
                }}
                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 flex items-center gap-2.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>
                  {effectiveLang === 'bn'
                    ? 'অন্য কিছু দেখান'
                    : effectiveLang === 'banglish'
                      ? 'Onno kichu dekhao'
                      : 'Show me something else'}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  setWhyItem(activeRec);
                }}
                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 flex items-center gap-2.5 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                <span>
                  {effectiveLang === 'bn'
                    ? 'এটি কেন দেখাচ্ছে?'
                    : effectiveLang === 'banglish'
                      ? 'Eta keno dekhachhe?'
                      : 'Why am I seeing this?'}
                </span>
              </button>

              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  setPushHint(null);
                  setPrefsOpen(true);
                }}
                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 flex items-center gap-2.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#06B6D4]" />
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
                  className="w-full px-3.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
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
                <div className="px-3.5 py-2 bg-rose-50/70 dark:bg-rose-950/30 space-y-1.5">
                  <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    Clear your Discover preferences?
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleResetHistory}
                      className="flex-1 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer hover:bg-rose-700"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="flex-1 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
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

      {/* Transparent "Why am I seeing this?" modal */}
      {whyItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Why am I seeing this?"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          onClick={() => setWhyItem(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-white dark:bg-[#101A2C] p-4 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                <span>Why am I seeing this?</span>
              </h4>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setWhyItem(null)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/50 p-3 space-y-1">
              <p className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words">
                {getLocalizedFields(whyItem, effectiveLang).headline}
              </p>
              {getLocalizedFields(whyItem, effectiveLang).placeName && (
                <p className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8] whitespace-normal break-words">
                  {getLocalizedFields(whyItem, effectiveLang).placeName}
                </p>
              )}
              <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-normal break-words">
                {getLocalizedFields(whyItem, effectiveLang).reason}
              </p>
            </div>

            <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <div className="flex items-center justify-between">
                <span>Your MYJPG activity</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {Math.round(whyItem.scoreBreakdown.interest * 100)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Nearby relevance</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {Math.round(whyItem.scoreBreakdown.geo * 100)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Time of day (IST)</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {Math.round(whyItem.scoreBreakdown.context * 100)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Match confidence</span>
                <span className="font-bold text-[#0284C7] dark:text-[#38BDF8]">
                  {Math.round(whyItem.confidence * 100)}%
                </span>
              </div>
            </div>

            <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
              MYJPG never uses SOS, blood requests, medical searches, hardship status, or private health details for recommendations.
            </p>
          </div>
        </div>
      )}

      {/* Compact Language, Privacy & Push Preferences modal */}
      {prefsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Smart Discover preferences"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          onClick={() => setPrefsOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-white dark:bg-[#101A2C] p-4 space-y-3.5 shadow-xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                <span>Discover Preferences</span>
              </h4>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPrefsOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Language Selector */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#0284C7]" />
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
                          ? 'bg-gradient-to-r from-[#0284C7] to-[#06B6D4] text-white border-transparent'
                          : 'bg-sky-50/50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-sky-200/70 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Personalization opt-in */}
            <div className="rounded-xl border border-sky-100 dark:border-slate-800 p-3 flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#06B6D4]" />
                  <span>Adaptive suggestions</span>
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {profile.isMinorProfile
                    ? 'Behavioral profiling is automatically disabled for minor profiles.'
                    : 'Use non-sensitive MYJPG activity to personalize cards.'}
                </p>
              </div>
              <button
                type="button"
                disabled={profile.isMinorProfile}
                onClick={() => void handleTogglePersonalization()}
                className={`shrink-0 px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                  profile.personalizationEnabled && !profile.isMinorProfile
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {profile.personalizationEnabled && !profile.isMinorProfile ? 'On' : 'Off'}
              </button>
            </div>

            {/* Push notification opt-in */}
            <div className="rounded-xl border border-sky-100 dark:border-slate-800 p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>Mobile recommendation alerts</span>
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {isNativePushAvailable()
                      ? 'Opt-in only, normal priority, quiet during night hours.'
                      : 'Opt-in saved to your account; push delivery runs in the MYJPG Android app.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={profile.isMinorProfile || pushBusy}
                  onClick={() => void handleTogglePushRecommendations()}
                  className={`shrink-0 px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                    profile.notificationPrefs.recommendationsEnabled && !profile.isMinorProfile
                      ? 'bg-[#0284C7] text-white'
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
                <p className="text-[10px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                  {pushHint}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                <label className="space-y-1">
                  <span>Max / day (0–3)</span>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    value={profile.notificationPrefs.maxPerDay}
                    onChange={(e) => {
                      const val = Math.min(3, Math.max(0, Number(e.target.value) || 0));
                      void smartDiscoverService.updateNotificationPrefs({ maxPerDay: val }).then(setProfile);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-bold"
                  />
                </label>
                <label className="space-y-1">
                  <span>Max / week (0–7)</span>
                  <input
                    type="number"
                    min={0}
                    max={7}
                    value={profile.notificationPrefs.maxPerWeek}
                    onChange={(e) => {
                      const val = Math.min(7, Math.max(0, Number(e.target.value) || 0));
                      void smartDiscoverService.updateNotificationPrefs({ maxPerWeek: val }).then(setProfile);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-bold"
                  />
                </label>
                <label className="space-y-1">
                  <span>Quiet start (IST hr)</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={profile.notificationPrefs.quietHoursStart}
                    onChange={(e) => {
                      const val = Math.min(23, Math.max(0, Number(e.target.value) || 0));
                      void smartDiscoverService.updateNotificationPrefs({ quietHoursStart: val }).then(setProfile);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-bold"
                  />
                </label>
                <label className="space-y-1">
                  <span>Quiet end (IST hr)</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={profile.notificationPrefs.quietHoursEnd}
                    onChange={(e) => {
                      const val = Math.min(23, Math.max(0, Number(e.target.value) || 0));
                      void smartDiscoverService.updateNotificationPrefs({ quietHoursEnd: val }).then(setProfile);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-bold"
                  />
                </label>
              </div>

              {/* Independent Notification Channels */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Other Notification Channels
                </p>
                {(
                  [
                    {
                      key: 'cityPulse',
                      label: 'City Pulse news & notices',
                      desc: 'Civic updates, weather, and local news'
                    },
                    {
                      key: 'governmentSchemes',
                      label: 'Govt schemes & scholarships',
                      desc: 'Verified official portal updates'
                    },
                    {
                      key: 'accountTransactional',
                      label: 'Account & saved listing updates',
                      desc: 'Applications, listings, and confirmations'
                    }
                  ] as const
                ).map((item) => {
                  const enabled = profile.notificationPrefs.channels[item.key] !== false;
                  return (
                    <div key={item.key} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {item.label}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {item.desc}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void smartDiscoverService
                            .updateNotificationPrefs({
                              channels: {
                                ...profile.notificationPrefs.channels,
                                [item.key]: !enabled
                              }
                            })
                            .then(setProfile);
                        }}
                        className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          enabled
                            ? 'bg-[#0284C7] text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {enabled ? 'On' : 'Off'}
                      </button>
                    </div>
                  );
                })}
                <p className="text-[10px] text-slate-500 dark:text-slate-400 pt-0.5">
                  Emergency &amp; Safety and Blood Requests stay enabled separately for citizen safety and are never used for recommendations.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setPrefsOpen(false);
                void handleResetHistory();
              }}
              className="w-full py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset recommendation history</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
