import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  Car,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  ExternalLink,
  Landmark,
  Newspaper,
  RefreshCw,
  ShieldAlert,
  Trees,
} from 'lucide-react';
import {
  cacheArticleSnapshot,
  cityPulseService,
  CityNewsItem,
  CityPulseSyncStatus,
  getCachedNewsSnapshot,
  loadCarouselIndex,
  saveCarouselIndex,
  saveHomeScrollPosition,
  subscribeToCityNewsFirestore,
} from '../../services/cityPulseService';
import { useLanguage } from '../../context/LanguageContext';
import {
  formatKolkataDateTime,
  formatRelativeTime,
  getCategoryLabel,
  getFreshnessTierLabel,
  getScopeLabel,
} from '../../utils/cityPulseUtils';

function NewsCategoryFallbackIcon({ category }: { category: string }) {
  const c = category.toLowerCase();
  if (c.includes('traffic') || c.includes('transport')) return <Car className="w-6 h-6" />;
  if (c.includes('weather') || c.includes('safety')) return c.includes('safety') ? <ShieldAlert className="w-6 h-6" /> : <CloudRain className="w-6 h-6" />;
  if (c.includes('gov')) return <Building2 className="w-6 h-6" />;
  if (c.includes('event') || c.includes('culture')) return <Calendar className="w-6 h-6" />;
  if (c.includes('dev') || c.includes('util')) return <Trees className="w-6 h-6" />;
  return <Newspaper className="w-6 h-6" />;
}

function NewsCardThumbnail({ item }: { item: CityNewsItem }) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(item.hasVerifiedImage && item.imageUrl && !failed);
  return (
    <div className="w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] rounded-xl overflow-hidden shrink-0 bg-sky-50 dark:bg-[#0B2239] border border-sky-100 dark:border-white/10 flex items-center justify-center text-[#0077B6] dark:text-[#38BDF8]">
      {showImage ? (
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <NewsCategoryFallbackIcon category={item.category} />
      )}
    </div>
  );
}

interface CityPulseCardProps {
  onNavigate: (view: any, params?: Record<string, any>) => void;
}

const AUTO_SLIDE_MS = 7000;
const RESUME_AFTER_INTERACTION_MS = 4500;
const SLIDE_TRANSITION_MS = 600;
const DRAG_THRESHOLD_PX = 42;
const MAX_CAROUSEL_ITEMS = 12;

export const CityPulseCard: React.FC<CityPulseCardProps> = ({ onNavigate }) => {
  const { isBengali } = useLanguage();
  const [items, setItems] = useState<CityNewsItem[]>(() => getCachedNewsSnapshot());
  const [syncStatus, setSyncStatus] = useState<CityPulseSyncStatus | null>(null);
  const [loading, setLoading] = useState(() => getCachedNewsSnapshot().length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(360);
  const pointerStartXRef = useRef<number | null>(null);
  const pointerStartYRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);

  const carouselItems = useMemo(() => items.slice(0, MAX_CAROUSEL_ITEMS), [items]);
  const count = carouselItems.length;
  const slideWidthRatio = viewportWidth >= 640 ? 0.84 : 0.89;
  const slideGapPx = 12;
  const slideWidthPx = count <= 1 ? viewportWidth : Math.floor(viewportWidth * slideWidthRatio);

  // Live 60s ticker so relative timestamps update automatically without page reload
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mql.matches);
    update();
    mql.addEventListener?.('change', update);
    return () => mql.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setViewportWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [count > 0]);

  const loadNews = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const data = await cityPulseService.getNews();
    if (data.items.length > 0) setItems(data.items);
    setSyncStatus(data.syncStatus || null);
    if (data.items.length > 0) {
      const cappedLen = Math.min(data.items.length, MAX_CAROUSEL_ITEMS);
      const saved = loadCarouselIndex();
      setActiveIndex(saved < cappedLen ? saved : 0);
    } else {
      setActiveIndex(0);
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    loadNews(false);
  }, [loadNews]);

  // Real-time background updates from SSE/polling & Firestore
  useEffect(() => {
    const onSynced = () => {
      loadNews(true);
    };
    window.addEventListener('myjpg-news-synced', onSynced);
    const unsubFirestore = subscribeToCityNewsFirestore((fsItems) => {
      if (fsItems.length > 0) {
        setItems(fsItems);
        setActiveIndex((index) => Math.min(index, Math.max(0, fsItems.length - 1)));
      }
    });
    return () => {
      window.removeEventListener('myjpg-news-synced', onSynced);
      unsubFirestore();
    };
  }, [loadNews]);

  useEffect(() => {
    if (count > 0) {
      saveCarouselIndex(activeIndex);
    }
  }, [activeIndex, count]);

  useEffect(() => {
    if (count < 2) return;
    const nextItem = carouselItems[(activeIndex + 1) % count];
    if (nextItem?.hasVerifiedImage && nextItem.imageUrl) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = nextItem.imageUrl;
    }
  }, [activeIndex, count, carouselItems]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) setIsPaused(true);
      else setIsPaused(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const scheduleResume = useCallback(() => {
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      setIsPaused(false);
    }, RESUME_AFTER_INTERACTION_MS);
  }, []);

  const goToIndex = useCallback(
    (next: number) => {
      if (count <= 1) return;
      const wrapped = ((next % count) + count) % count;
      setActiveIndex(wrapped);
    },
    [count]
  );

  useEffect(() => {
    if (count <= 1 || isPaused || isDragging || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [count, isPaused, isDragging, prefersReducedMotion]);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    const result = await cityPulseService.refreshNews();
    setItems(result.items);
    if (result.syncStatus) setSyncStatus(result.syncStatus);
    const cappedLen = Math.min(result.items.length, MAX_CAROUSEL_ITEMS);
    if (cappedLen > 0 && activeIndex >= cappedLen) {
      setActiveIndex(0);
    }
    setRefreshing(false);
  };

  const handleOpenArticle = useCallback(
    (item: CityNewsItem) => {
      if (didSwipeRef.current) {
        didSwipeRef.current = false;
        return;
      }
      saveCarouselIndex(activeIndex);
      saveHomeScrollPosition();
      cacheArticleSnapshot(item);
      onNavigate('city-pulse-detail', { newsId: item.id });
    },
    [activeIndex, onNavigate]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    pointerStartXRef.current = e.clientX;
    pointerStartYRef.current = e.clientY;
    didSwipeRef.current = false;
    setIsPaused(true);
    setIsDragging(true);
    setDragOffsetPx(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || pointerStartXRef.current === null || pointerStartYRef.current === null) return;
    const dx = e.clientX - pointerStartXRef.current;
    const dy = e.clientY - pointerStartYRef.current;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      didSwipeRef.current = true;
      setDragOffsetPx(dx);
    }
  };

  const endDrag = () => {
    if (!isDragging) return;
    const dx = dragOffsetPx;
    setIsDragging(false);
    setDragOffsetPx(0);
    pointerStartXRef.current = null;
    pointerStartYRef.current = null;

    if (Math.abs(dx) >= DRAG_THRESHOLD_PX) {
      if (dx < 0) goToIndex(activeIndex + 1);
      else goToIndex(activeIndex - 1);
    }
    scheduleResume();
  };

  const trackOffsetPx = useMemo(() => {
    if (count <= 1) return 0;
    return -activeIndex * (slideWidthPx + slideGapPx) + dragOffsetPx;
  }, [activeIndex, count, dragOffsetPx, slideGapPx, slideWidthPx]);

  const officialQuickLinks = [
    {
      label: isBengali ? 'জলপাইগুড়ি জেলা পোর্টাল' : 'Jalpaiguri District Portal',
      url: 'https://jalpaiguri.gov.in/',
    },
    {
      label: isBengali ? 'সরকারি বিজ্ঞপ্তি ও নিয়োগ' : 'Official Notices & Announcements',
      url: 'https://jalpaiguri.gov.in/notice_category/announcements/',
    },
    {
      label: isBengali ? 'জেলা অনুষ্ঠান ও উৎসব' : 'District Events & Programmes',
      url: 'https://jalpaiguri.gov.in/events/',
    },
  ];

  return (
    <section
      className="bg-white dark:bg-[#102337] border border-slate-200/80 dark:border-white/10 rounded-3xl p-4 sm:p-5 shadow-xs space-y-3.5 transition-colors"
      aria-label={isBengali ? 'শহরের খবর, শহরের কথা' : "What's happening in JPG?"}
      onMouseEnter={() => count > 1 && setIsPaused(true)}
      onMouseLeave={() => count > 1 && scheduleResume()}
      onFocus={() => count > 1 && setIsPaused(true)}
      onBlur={() => count > 1 && scheduleResume()}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-[#009DDB]/10 dark:bg-[#009DDB]/15 text-[#0077B6] dark:text-[#22D3EE] flex items-center justify-center shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-extrabold text-slate-900 dark:text-[#F8FAFC] tracking-tight truncate">
                {isBengali ? 'শহরের খবর, শহরের কথা' : "What's happening in JPG?"}
              </h2>
              {count > 0 && (
                <span className="text-[11px] font-bold text-[#0077B6] dark:text-[#22D3EE] shrink-0 tabular-nums">
                  · {count}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#A8BDD0] truncate">
              {isBengali ? 'যাচাইকৃত স্থানীয় সংবাদ ও জরুরি বিজ্ঞপ্তি' : 'শহরের খবর, শহরের কথা · Verified local updates'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#55685F] dark:text-[#A2B3AA] hover:bg-[#FAF8F5] dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
          aria-label={isBengali ? 'সংবাদ রিফ্রেশ করুন' : 'Refresh City Pulse news'}
          title={isBengali ? 'সংবাদ রিফ্রেশ করুন' : 'Refresh news'}
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Carousel Body */}
      <div ref={viewportRef} className="relative overflow-hidden rounded-2xl">
        {loading ? (
          <div className="w-full h-[132px] rounded-2xl bg-slate-100 dark:bg-[#0D2136] border border-slate-200/70 dark:border-white/10 p-4 flex items-center justify-between gap-3 motion-safe:animate-pulse">
            <div className="flex-1 space-y-2.5">
              <div className="h-3 w-28 rounded-full bg-slate-200 dark:bg-slate-700/70" />
              <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-700/70" />
              <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-700/70" />
              <div className="h-3 w-36 rounded-full bg-slate-200 dark:bg-slate-700/70" />
            </div>
            <div className="w-[76px] h-[76px] rounded-xl bg-slate-200 dark:bg-slate-700/70 shrink-0" />
          </div>
        ) : count === 0 ? (
          <div className="rounded-2xl border border-[#E8E4DA] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#1E293B]/50 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs sm:text-sm font-extrabold text-[#11241C] dark:text-white">
                  {isBengali ? 'জলপাইগুড়ি সরকারি ও সংবাদ পোর্টাল' : 'Jalpaiguri Official Portals & Feed'}
                </p>
                <p className="text-[11px] text-[#55685F] dark:text-[#A2B3AA] leading-relaxed">
                  {syncStatus?.lastErrorMessage
                    ? syncStatus.lastErrorMessage
                    : isBengali
                      ? 'এই মুহূর্তে কোনো নতুন খবর পাওয়া যায়নি। নিচের সরকারি পোর্টালে সরাসরি দেখুন অথবা রিফ্রেশ করুন।'
                      : 'Check official Jalpaiguri civic portals directly below or refresh for live regional updates.'}
                </p>
              </div>
              <Landmark className="w-5 h-5 text-[#0052CC] dark:text-blue-400 shrink-0 mt-0.5" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {officialQuickLinks.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 text-[11px] font-bold text-[#0052CC] dark:text-blue-300 flex items-center justify-between gap-1.5 hover:border-[#007AFF] transition-colors"
                >
                  <span className="truncate">{link.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div
              role="region"
              aria-roledescription="carousel"
              aria-label={isBengali ? 'যাচাইকৃত সংবাদের ব্যানার' : 'Verified news banners'}
              tabIndex={count > 1 ? 0 : undefined}
              onKeyDown={(e) => {
                if (count <= 1) return;
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setIsPaused(true);
                  goToIndex(activeIndex + 1);
                  scheduleResume();
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setIsPaused(true);
                  goToIndex(activeIndex - 1);
                  scheduleResume();
                }
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="flex will-change-transform touch-pan-y cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[#009DDB] rounded-2xl"
              style={{
                gap: `${slideGapPx}px`,
                transform: `translate3d(${trackOffsetPx}px, 0, 0)`,
                transition:
                  isDragging || prefersReducedMotion
                    ? 'none'
                    : `transform ${SLIDE_TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
              }}
            >
              {carouselItems.map((item, idx) => {
                const headline = isBengali ? item.titleBn || item.title : item.title;
                const publisher = item.sources?.[0]?.publisher || '';
                const sourceExtra = item.sources && item.sources.length > 1 ? ` +${item.sources.length - 1}` : '';
                const relativeTime = formatRelativeTime(
                  item.publishedAt,
                  isBengali,
                  item.publishedTimePrecision || 'datetime',
                  nowMs
                );
                const actualTime = formatKolkataDateTime(
                  item.publishedAt,
                  isBengali,
                  item.publishedTimePrecision || 'datetime'
                );
                const categoryLabel = getCategoryLabel(item.category, isBengali);
                const tierLabel = getFreshnessTierLabel(item.freshnessTier, isBengali);
                const scopeLabel = getScopeLabel(item.scope, isBengali);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenArticle(item)}
                    className="relative shrink-0 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D2136] hover:border-[#009DDB]/50 p-3.5 sm:p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#009DDB] cursor-pointer group transition-colors flex flex-col justify-between gap-2.5 min-h-[132px]"
                    style={{ width: slideWidthPx > 0 ? slideWidthPx : '100%' }}
                    aria-label={`${categoryLabel}: ${headline}`}
                  >
                    <div className="flex items-start justify-between gap-3 min-w-0">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#0077B6] dark:text-[#38BDF8] truncate">
                          <span className="truncate">{categoryLabel}</span>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="text-slate-500 dark:text-slate-400 font-semibold truncate">
                            {item.locality || scopeLabel || tierLabel}
                          </span>
                        </div>
                        <h3 className="text-slate-900 dark:text-white font-extrabold text-[14px] sm:text-[15px] leading-snug line-clamp-2">
                          {headline}
                        </h3>
                      </div>
                      <NewsCardThumbnail item={item} />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#A8BDD0]">
                      <span className="truncate tabular-nums" title={actualTime || undefined}>
                        {publisher ? `${publisher}${sourceExtra}` : tierLabel}
                        {relativeTime ? ` · ${relativeTime}` : ''}
                      </span>
                      <span className="font-bold text-[#0077B6] dark:text-[#38BDF8] shrink-0 group-hover:translate-x-0.5 transition-transform">
                        {isBengali ? 'বিস্তারিত পড়ুন →' : 'Read Story →'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Pagination Indicators + Compact Prev/Next (never covers headlines) */}
      {!loading && count > 1 && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              setIsPaused(true);
              goToIndex(activeIndex - 1);
              scheduleResume();
            }}
            aria-label={isBengali ? 'পূর্ববর্তী সংবাদ' : 'Previous news'}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="Banner slides">
            {carouselItems.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`${isBengali ? 'ব্যানার' : 'Slide'} ${idx + 1} ${isBengali ? 'এর মধ্যে' : 'of'} ${count}`}
                  onClick={() => {
                    setIsPaused(true);
                    goToIndex(idx);
                    scheduleResume();
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    active
                      ? 'w-6 bg-[#0077B6] dark:bg-[#38BDF8]'
                      : 'w-1.5 bg-[#CBD5E1] dark:bg-slate-600 hover:bg-[#94A3B8]'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setIsPaused(true);
              goToIndex(activeIndex + 1);
              scheduleResume();
            }}
            aria-label={isBengali ? 'পরবর্তী সংবাদ' : 'Next news'}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* View All Button */}
      <button
        type="button"
        onClick={() => {
          saveCarouselIndex(activeIndex);
          saveHomeScrollPosition();
          onNavigate('city-pulse');
        }}
        className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-[#009DDB]/8 dark:bg-[#009DDB]/12 border border-[#009DDB]/20 dark:border-[#22D3EE]/25 text-[#0077B6] dark:text-[#22D3EE] font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-[#009DDB]/15 transition-colors cursor-pointer"
      >
        <span>{isBengali ? 'সব খবর দেখুন' : 'View All News'}</span>
        <ChevronRight className="w-4 h-4" />
      </button>
    </section>
  );
};
