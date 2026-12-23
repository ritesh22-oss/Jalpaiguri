import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { apiUrl } from '../lib/apiUrl';
import { db } from '../lib/firebase';
import { prioritizeCityPulseUpdates } from '../utils/cityPulseUtils';

export type CityNewsCategory =
  | 'Latest'
  | 'Government'
  | 'Traffic'
  | 'Events'
  | 'Safety'
  | 'Utilities'
  | 'Education'
  | 'Culture'
  | 'Sports'
  | 'Development'
  | 'Business';

export type FreshnessTier = 'latest' | 'recent' | 'highlight' | 'event';
export type GeoScope = 'city' | 'district';

export interface CityNewsSource {
  title: string;
  publisher: string;
  url: string;
}

export interface CityNewsItem {
  id: string;
  title: string;
  summary: string;
  titleBn?: string;
  summaryBn?: string;
  category: CityNewsCategory;
  locality: string;
  scope?: GeoScope;
  freshnessTier?: FreshnessTier;
  city: 'Jalpaiguri';
  publishedAt: string;
  publishedTimePrecision?: 'datetime' | 'date';
  discoveredAt: string;
  updatedAt: string;
  sourceVerificationAt: string;
  sources: CityNewsSource[];
  priority: 'normal' | 'important' | 'urgent';
  verificationStatus: 'verified';
  languageOriginal?: 'en' | 'bn';
  isEvent?: boolean;
  eventStartAt?: string;
  eventEndAt?: string;
  venue?: string;
  venueLat?: number;
  venueLng?: number;
  verifiedVenue?: boolean;
  organizer?: string;
  registrationUrl?: string;
  imageUrl?: string;
  imageSource?: 'og:image' | 'twitter:image' | 'json-ld' | 'rss-media';
  hasVerifiedImage: boolean;
  revision: number;
  deduplicationKey: string;
}

export interface CityArticleDetailSection {
  heading: string;
  body: string;
}

export interface CityArticleDetail {
  newsId: string;
  lang: 'en' | 'bn';
  revision: number;
  sourceVerificationAt: string;
  detailStatus: 'ready' | 'rate_limited' | 'unavailable';
  detailMode?: 'ai' | 'source_verified';
  aiAssistedLabel: string;
  headline: string;
  leadSummary: string;
  sections: CityArticleDetailSection[];
  highlights: string[];
  sources: CityNewsSource[];
  relatedIds: string[];
  generatedAt: string;
  message?: string;
  retryAfterSec?: number;
}

export interface CityPulseSyncStatus {
  status: 'healthy' | 'empty' | 'rate_limited' | 'degraded' | 'idle';
  isSyncing: boolean;
  lastAttemptAt?: string;
  lastSuccessAt?: string;
  lastErrorMessage?: string;
  retryAfterSec?: number;
  itemCount: number;
  eventsCount: number;
  activeWindowHours?: number;
  sourcesQueried?: string[];
  sourcesSucceeded?: string[];
  lastNotificationCount?: number;
  pushDeliveryStatus?: 'not_configured' | 'no_tokens' | 'sent' | 'skipped';
  schedulerMode?: 'express_interval' | 'vercel_cron' | 'on_demand';
  nextScheduledSyncAt?: string;
  geminiQuotaLimited?: boolean;
  firestoreConnected: boolean;
  geminiConfigured: boolean;
  model: string;
}

export interface CityNewsResponse {
  newsCount: number;
  eventsCount: number;
  items: CityNewsItem[];
  syncStatus?: CityPulseSyncStatus;
}

const SESSION_CAROUSEL_KEY = 'myjpg_cp_carousel_idx';
const SESSION_HOME_SCROLL_KEY = 'myjpg_cp_home_scroll';
const SESSION_RESTORE_SCROLL_FLAG = 'myjpg_cp_restore_home_scroll';
const LOCAL_NEWS_CACHE_KEY = 'myjpg_verified_news_cache_v1';
const articleSnapshotCache = new Map<string, CityNewsItem>();

function readLocalNewsCache(): CityNewsItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_NEWS_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const items = Array.isArray(parsed?.items) ? parsed.items as CityNewsItem[] : [];
    return items.filter((item) => item?.id && item?.title && item.verificationStatus === 'verified' && Array.isArray(item.sources) && item.sources.length > 0);
  } catch {
    return [];
  }
}

export function getCachedNewsSnapshot(): CityNewsItem[] {
  return prioritizeCityPulseUpdates(readLocalNewsCache());
}

function persistNewsCache(items: CityNewsItem[]) {
  try {
    const verified = prioritizeCityPulseUpdates([...readLocalNewsCache(), ...items]);
    if (verified.length > 0) localStorage.setItem(LOCAL_NEWS_CACHE_KEY, JSON.stringify({ savedAt: new Date().toISOString(), items: verified }));
  } catch {
    // Storage can be disabled or full; Firestore/API remain available.
  }
}

export function cacheArticleSnapshot(item: CityNewsItem) {
  if (item?.id) {
    const previous = articleSnapshotCache.get(item.id);
    if (!previous || Date.parse(item.updatedAt || '') >= Date.parse(previous.updatedAt || '')) {
      articleSnapshotCache.set(item.id, item);
    }
  }
}

export function getCachedArticleSnapshot(newsId: string): CityNewsItem | null {
  const inMemory = articleSnapshotCache.get(newsId);
  if (inMemory) return inMemory;
  const persisted = readLocalNewsCache().find((item) => item.id === newsId) || null;
  if (persisted) articleSnapshotCache.set(newsId, persisted);
  return persisted;
}

export function saveCarouselIndex(index: number) {
  try {
    sessionStorage.setItem(SESSION_CAROUSEL_KEY, String(Math.max(0, Math.floor(index))));
  } catch {
    // Ignore storage unavailability
  }
}

export function loadCarouselIndex(): number {
  try {
    const raw = sessionStorage.getItem(SESSION_CAROUSEL_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

export function saveHomeScrollPosition() {
  try {
    const container = document.querySelector('.app-content-scroll') as HTMLElement | null;
    if (container) {
      sessionStorage.setItem(SESSION_HOME_SCROLL_KEY, String(container.scrollTop));
      sessionStorage.setItem(SESSION_RESTORE_SCROLL_FLAG, '1');
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function consumeHomeScrollPosition(): number | null {
  try {
    if (sessionStorage.getItem(SESSION_RESTORE_SCROLL_FLAG) !== '1') return null;
    sessionStorage.removeItem(SESSION_RESTORE_SCROLL_FLAG);
    const raw = sessionStorage.getItem(SESSION_HOME_SCROLL_KEY);
    const top = raw ? Number(raw) : 0;
    return Number.isFinite(top) && top >= 0 ? top : null;
  } catch {
    return null;
  }
}

export function subscribeToCityNewsFirestore(onItems: (items: CityNewsItem[]) => void): () => void {
  if (!db) return () => {};
  try {
    const q = query(collection(db, 'city_news'), orderBy('publishedAt', 'desc'), limit(24));
    return onSnapshot(
      q,
      (snapshot) => {
        if (snapshot.empty) return;
        const loaded: CityNewsItem[] = [];
        snapshot.docs.forEach((docSnap) => {
          const data = docSnap.data() as CityNewsItem;
          if (data?.id && !data.id.startsWith('news_default_') && data?.title && Array.isArray(data.sources) && data.sources.length > 0) {
            cacheArticleSnapshot(data);
            loaded.push(data);
          }
        });
        if (loaded.length > 0) {
          const preferred = prioritizeCityPulseUpdates([...readLocalNewsCache(), ...loaded]);
          persistNewsCache(preferred);
          onItems(preferred);
        }
      },
      () => {
        // Non-fatal if Firestore offline/unconfigured locally
      }
    );
  } catch {
    return () => {};
  }
}

export const cityPulseService = {
  async getNews(): Promise<CityNewsResponse> {
    try {
      const res = await fetch(apiUrl('/api/news'), { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to fetch news');
      const data = (await res.json()) as CityNewsResponse;
      const items = Array.isArray(data.items) ? data.items : [];
      items.forEach(cacheArticleSnapshot);
      if (items.length > 0) persistNewsCache(items);
      return {
        newsCount: data.newsCount || 0,
        eventsCount: data.eventsCount || 0,
        items,
        syncStatus: data.syncStatus,
      };
    } catch {
      return {
        newsCount: 0,
        eventsCount: 0,
        items: [],
      };
    }
  },

  async getEvents(): Promise<{ events: CityNewsItem[]; syncStatus?: CityPulseSyncStatus }> {
    try {
      const res = await fetch(apiUrl('/api/news/events'), { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to fetch events');
      const data = await res.json();
      const events = Array.isArray(data.events) ? (data.events as CityNewsItem[]) : [];
      events.forEach(cacheArticleSnapshot);
      return { events, syncStatus: data.syncStatus };
    } catch {
      return { events: [] };
    }
  },

  async getStatus(): Promise<CityPulseSyncStatus | null> {
    try {
      const res = await fetch(apiUrl('/api/news/status'), { cache: 'no-store' });
      if (!res.ok) return null;
      return (await res.json()) as CityPulseSyncStatus;
    } catch {
      return null;
    }
  },

  async getArticleById(newsId: string): Promise<CityNewsItem | null> {
    try {
      const res = await fetch(apiUrl(`/api/news/${encodeURIComponent(newsId)}`), { cache: 'no-store' });
      if (!res.ok) return getCachedArticleSnapshot(newsId);
      const data = await res.json();
      if (data?.article) {
        cacheArticleSnapshot(data.article);
        return data.article as CityNewsItem;
      }
      return getCachedArticleSnapshot(newsId);
    } catch {
      return getCachedArticleSnapshot(newsId);
    }
  },

  async getArticleDetail(
    newsId: string,
    lang: 'en' | 'bn',
    refresh = false
  ): Promise<{ article: CityNewsItem | null; detail: CityArticleDetail | null; error?: string }> {
    try {
      const queryParams = new URLSearchParams({ lang });
      if (refresh) queryParams.set('refresh', '1');
      const res = await fetch(
        apiUrl(`/api/news/${encodeURIComponent(newsId)}/detail?${queryParams.toString()}`),
        { cache: 'no-store' }
      );
      if (!res.ok) {
        return {
          article: getCachedArticleSnapshot(newsId),
          detail: null,
          error: res.status === 404 ? 'Article is no longer available.' : 'Unable to load article details right now.',
        };
      }
      const data = await res.json();
      if (data?.article) cacheArticleSnapshot(data.article);
      return {
        article: (data?.article as CityNewsItem) || getCachedArticleSnapshot(newsId),
        detail: (data?.detail as CityArticleDetail) || null,
      };
    } catch {
      return {
        article: getCachedArticleSnapshot(newsId),
        detail: null,
        error: 'Network error while loading article details.',
      };
    }
  },

  async refreshNews(): Promise<{
    success: boolean;
    skipped?: boolean;
    retryAfterSec?: number;
    items: CityNewsItem[];
    newsCount: number;
    eventsCount: number;
    syncStatus?: CityPulseSyncStatus;
  }> {
    try {
      const res = await fetch(apiUrl('/api/news/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        return { success: false, items: [], newsCount: 0, eventsCount: 0 };
      }
      const data = await res.json();
      const items = Array.isArray(data.items) ? (data.items as CityNewsItem[]) : [];
      items.forEach(cacheArticleSnapshot);
      return {
        success: Boolean(data.success),
        skipped: Boolean(data.skipped),
        retryAfterSec: typeof data.retryAfterSec === 'number' ? data.retryAfterSec : undefined,
        items,
        newsCount: data.newsCount || 0,
        eventsCount: data.eventsCount || 0,
        syncStatus: data.syncStatus || data.status,
      };
    } catch {
      return { success: false, items: [], newsCount: 0, eventsCount: 0 };
    }
  },
};
