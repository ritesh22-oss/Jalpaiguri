import { doc, getDoc, setDoc, deleteDoc } from '../lib/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { apiUrl } from '../lib/apiUrl';
import {
  DEFAULT_DISCOVER_CONFIG,
  DEFAULT_USER_NOTIFICATION_PREFS,
  DiscoverBannerBatch,
  DiscoverCategoryId,
  DiscoverConfig,
  DiscoverCoOccurrenceMap,
  DiscoverImageGenStatus,
  DiscoverLanguage,
  DiscoverLanguagePreference,
  DiscoverMetricsMap,
  DiscoverRecommendation,
  DiscoverRecommendationCopy,
  DiscoverSignalType,
  DiscoverUserNotificationPrefs,
  DiscoverUserProfile
} from '../types/discover';
import {
  applyDiscoverSignal,
  canPersonalizeProfile,
  createEmptyDiscoverProfile,
  getIstHour,
  isSensitiveDiscoverToken,
  mapSearchQueryToDiscoverCategory,
  mapViewToDiscoverCategory
} from '../utils/smartDiscoverEngine';

const PROFILE_CACHE_KEY_PREFIX = 'myjpg_discover_profile_v2_';
const CONFIG_CACHE_KEY = 'myjpg_discover_config_v2';
const CONFIG_TTL_MS = 5 * 60 * 1000;
const DEDUP_WINDOW_MS = 60 * 1000;
const FLUSH_DEBOUNCE_MS = 1200;
const BURST_LIMIT_PER_MIN = 30;
const EVENT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const COPY_CACHE_TTL_MS = 45 * 60 * 1000;

export const DISCOVER_UPDATED_EVENT = 'myjpg-discover-updated';

type MetricEventName =
  | 'impression'
  | 'click'
  | 'dismiss'
  | 'not_interested'
  | 'notification_opened'
  | 'error';

interface PendingSignal {
  category: DiscoverCategoryId;
  signal: DiscoverSignalType;
  entityId?: string;
  dwellSec?: number;
  at: number;
}

function hydrateProfile(raw: Partial<DiscoverUserProfile> | null | undefined): DiscoverUserProfile {
  const now = Date.now();
  const base = createEmptyDiscoverProfile(true);
  if (!raw || typeof raw !== 'object') return base;

  const isMinor = raw.isMinorProfile === true;
  const prefsRaw = raw.notificationPrefs || ({} as Partial<DiscoverUserNotificationPrefs>);
  const channelsRaw = prefsRaw.channels || ({} as Partial<DiscoverUserNotificationPrefs['channels']>);
  const langPref: DiscoverLanguagePreference =
    raw.languagePreference === 'en' ||
    raw.languagePreference === 'bn' ||
    raw.languagePreference === 'banglish' ||
    raw.languagePreference === 'app'
      ? raw.languagePreference
      : 'app';

  return {
    personalizationEnabled: isMinor ? false : raw.personalizationEnabled !== false,
    isMinorProfile: isMinor,
    languagePreference: langPref,
    categoryScores: raw.categoryScores && typeof raw.categoryScores === 'object' ? raw.categoryScores : {},
    dismissedIds: Array.isArray(raw.dismissedIds)
      ? raw.dismissedIds.filter((d) => d && typeof d.id === 'string' && now - Number(d.at || 0) < 30 * 86_400_000)
      : [],
    dismissedCategories:
      raw.dismissedCategories && typeof raw.dismissedCategories === 'object' ? raw.dismissedCategories : {},
    recentImpressions:
      raw.recentImpressions && typeof raw.recentImpressions === 'object' ? raw.recentImpressions : {},
    recentHeadlines: Array.isArray(raw.recentHeadlines)
      ? raw.recentHeadlines.filter((h): h is string => typeof h === 'string').slice(0, 18)
      : [],
    eventHistory: Array.isArray(raw.eventHistory)
      ? raw.eventHistory
          .filter((e) => e && typeof e.cat === 'string' && now - Number(e.at || 0) < EVENT_RETENTION_MS)
          .slice(0, 120)
      : [],
    savedEntityIds: Array.isArray(raw.savedEntityIds)
      ? raw.savedEntityIds.filter((id): id is string => typeof id === 'string').slice(0, 100)
      : [],
    notificationPrefs: {
      recommendationsEnabled: isMinor ? false : Boolean(prefsRaw.recommendationsEnabled),
      maxPerDay: Math.min(3, Math.max(0, Number(prefsRaw.maxPerDay ?? DEFAULT_USER_NOTIFICATION_PREFS.maxPerDay))),
      maxPerWeek: Math.min(14, Math.max(0, Number(prefsRaw.maxPerWeek ?? DEFAULT_USER_NOTIFICATION_PREFS.maxPerWeek))),
      quietHoursStart: Math.min(23, Math.max(0, Number(prefsRaw.quietHoursStart ?? DEFAULT_USER_NOTIFICATION_PREFS.quietHoursStart))),
      quietHoursEnd: Math.min(23, Math.max(0, Number(prefsRaw.quietHoursEnd ?? DEFAULT_USER_NOTIFICATION_PREFS.quietHoursEnd))),
      channels: {
        emergencySafety: channelsRaw.emergencySafety !== false,
        bloodRequests: channelsRaw.bloodRequests !== false,
        cityPulse: channelsRaw.cityPulse !== false,
        governmentSchemes: channelsRaw.governmentSchemes !== false,
        recommendations: isMinor ? false : Boolean(channelsRaw.recommendations),
        accountTransactional: channelsRaw.accountTransactional !== false
      }
    },
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now
  };
}

class SmartDiscoverService {
  private currentUid: string | null = null;
  private profile: DiscoverUserProfile = createEmptyDiscoverProfile(true);
  private pendingSignals: PendingSignal[] = [];
  private pendingMetricDeltas: Array<{ category: DiscoverCategoryId; event: MetricEventName }> = [];
  private pendingPairs: Array<[DiscoverCategoryId, DiscoverCategoryId]> = [];
  private lastVisitedCategory: { cat: DiscoverCategoryId; at: number } | null = null;
  private recentDedup = new Map<string, number>();
  private signalTimestamps: number[] = [];
  private flushTimer: number | null = null;
  private cachedConfig: {
    config: DiscoverConfig;
    metrics: DiscoverMetricsMap;
    coOccurrence: DiscoverCoOccurrenceMap;
    fetchedAt: number;
  } | null = null;
  private configInFlight: Promise<{
    config: DiscoverConfig;
    metrics: DiscoverMetricsMap;
    coOccurrence: DiscoverCoOccurrenceMap;
  }> | null = null;
  private copyCache = new Map<string, { copy: DiscoverRecommendationCopy; at: number }>();
  private batchCache: { batch: DiscoverBannerBatch; imageGeneration: DiscoverImageGenStatus; fetchedAt: number } | null = null;
  private batchInFlight: Promise<{ batch: DiscoverBannerBatch; imageGeneration: DiscoverImageGenStatus } | null> | null = null;

  private cacheKey(uid: string | null): string {
    return `${PROFILE_CACHE_KEY_PREFIX}${uid || 'guest'}`;
  }

  private emitUpdate() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DISCOVER_UPDATED_EVENT));
    }
  }

  private readLocalProfile(uid: string | null): DiscoverUserProfile {
    try {
      const raw = localStorage.getItem(this.cacheKey(uid));
      if (raw) {
        return hydrateProfile(JSON.parse(raw) as Partial<DiscoverUserProfile>);
      }
    } catch {
      // ignore storage errors
    }
    return createEmptyDiscoverProfile(true);
  }

  private writeLocalProfile(uid: string | null, profile: DiscoverUserProfile) {
    try {
      localStorage.setItem(this.cacheKey(uid), JSON.stringify(profile));
    } catch {
      // ignore quota errors
    }
  }

  async loadProfile(uid: string | null, options?: { isMinorProfile?: boolean }): Promise<DiscoverUserProfile> {
    this.currentUid = uid;
    const isMinor = options?.isMinorProfile === true;
    const enforceMinor = (p: DiscoverUserProfile): DiscoverUserProfile =>
      isMinor
        ? {
            ...p,
            isMinorProfile: true,
            personalizationEnabled: false,
            notificationPrefs: {
              ...p.notificationPrefs,
              recommendationsEnabled: false,
              channels: {
                ...p.notificationPrefs.channels,
                recommendations: false
              }
            }
          }
        : p;

    const local = enforceMinor(this.readLocalProfile(uid));
    this.profile = local;

    if (!uid || !isFirebaseConfigured || !db) {
      return this.profile;
    }

    try {
      const snap = await getDoc(doc(db, 'users', uid, 'discoverProfile', 'state'));
      if (snap.exists()) {
        const remote = enforceMinor(hydrateProfile(snap.data() as Partial<DiscoverUserProfile>));
        if (remote.updatedAt >= local.updatedAt || !local.updatedAt) {
          this.profile = remote;
          this.writeLocalProfile(uid, remote);
          this.emitUpdate();
        }
      }
    } catch {
      // Stay functional offline or if rules are not yet deployed.
    }

    return this.profile;
  }

  getProfile(): DiscoverUserProfile {
    return this.profile;
  }

  async fetchConfig(force = false): Promise<{
    config: DiscoverConfig;
    metrics: DiscoverMetricsMap;
    coOccurrence: DiscoverCoOccurrenceMap;
  }> {
    const now = Date.now();
    if (!force && this.cachedConfig && now - this.cachedConfig.fetchedAt < CONFIG_TTL_MS) {
      return {
        config: this.cachedConfig.config,
        metrics: this.cachedConfig.metrics,
        coOccurrence: this.cachedConfig.coOccurrence
      };
    }

    if (!force && !this.cachedConfig) {
      try {
        const stored = localStorage.getItem(CONFIG_CACHE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed?.config && now - Number(parsed.fetchedAt || 0) < CONFIG_TTL_MS * 3) {
            this.cachedConfig = {
              config: {
                ...DEFAULT_DISCOVER_CONFIG,
                ...parsed.config,
                weights: { ...DEFAULT_DISCOVER_CONFIG.weights, ...(parsed.config.weights || {}) },
                notificationPolicy: {
                  ...DEFAULT_DISCOVER_CONFIG.notificationPolicy,
                  ...(parsed.config.notificationPolicy || {})
                },
                approvedSources: {
                  ...DEFAULT_DISCOVER_CONFIG.approvedSources,
                  ...(parsed.config.approvedSources || {})
                },
                safetyRules: {
                  ...DEFAULT_DISCOVER_CONFIG.safetyRules,
                  ...(parsed.config.safetyRules || {})
                }
              },
              metrics: parsed.metrics || {},
              coOccurrence: parsed.coOccurrence || {},
              fetchedAt: Number(parsed.fetchedAt || 0)
            };
          }
        }
      } catch {
        // ignore cache error
      }
    }

    if (this.configInFlight) return this.configInFlight;

    this.configInFlight = (async () => {
      try {
        const res = await fetch(apiUrl('/api/discover/config'), { method: 'GET' });
        if (!res.ok) throw new Error('Config unavailable');
        const data = await res.json();
        const config: DiscoverConfig = {
          ...DEFAULT_DISCOVER_CONFIG,
          ...(data?.config || {}),
          weights: { ...DEFAULT_DISCOVER_CONFIG.weights, ...(data?.config?.weights || {}) },
          notificationPolicy: {
            ...DEFAULT_DISCOVER_CONFIG.notificationPolicy,
            ...(data?.config?.notificationPolicy || {})
          },
          approvedSources: {
            ...DEFAULT_DISCOVER_CONFIG.approvedSources,
            ...(data?.config?.approvedSources || {})
          },
          safetyRules: {
            ...DEFAULT_DISCOVER_CONFIG.safetyRules,
            ...(data?.config?.safetyRules || {})
          }
        };
        const metrics: DiscoverMetricsMap = data?.metrics || {};
        const coOccurrence: DiscoverCoOccurrenceMap = data?.coOccurrence || {};
        this.cachedConfig = { config, metrics, coOccurrence, fetchedAt: Date.now() };
        try {
          localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(this.cachedConfig));
        } catch {
          // ignore
        }
        return { config, metrics, coOccurrence };
      } catch {
        return {
          config: this.cachedConfig?.config || DEFAULT_DISCOVER_CONFIG,
          metrics: this.cachedConfig?.metrics || {},
          coOccurrence: this.cachedConfig?.coOccurrence || {}
        };
      } finally {
        this.configInFlight = null;
      }
    })();

    return this.configInFlight;
  }

  /** Fetch shared active banner batch metadata (never triggers per-user image generation). */
  async fetchActiveBannerBatch(): Promise<{ batch: DiscoverBannerBatch; imageGeneration: DiscoverImageGenStatus } | null> {
    const now = Date.now();
    if (this.batchCache && now - this.batchCache.fetchedAt < 10 * 60 * 1000) {
      return { batch: this.batchCache.batch, imageGeneration: this.batchCache.imageGeneration };
    }
    if (this.batchInFlight) return this.batchInFlight;
    this.batchInFlight = (async () => {
      try {
        const res = await fetch(apiUrl('/api/discover/batch'), { method: 'GET' });
        if (!res.ok) return null;
        const data = await res.json();
        if (!data?.batch || !data?.imageGeneration) return null;
        this.batchCache = {
          batch: data.batch as DiscoverBannerBatch,
          imageGeneration: data.imageGeneration as DiscoverImageGenStatus,
          fetchedAt: Date.now()
        };
        return { batch: this.batchCache.batch, imageGeneration: this.batchCache.imageGeneration };
      } catch {
        return this.batchCache
          ? { batch: this.batchCache.batch, imageGeneration: this.batchCache.imageGeneration }
          : null;
      } finally {
        this.batchInFlight = null;
      }
    })();
    return this.batchInFlight;
  }

  private scheduleFlush() {
    if (typeof window === 'undefined') return;
    if (this.flushTimer !== null) return;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, FLUSH_DEBOUNCE_MS);
  }

  private isDuplicate(key: string, now: number): boolean {
    const prev = this.recentDedup.get(key);
    if (prev && now - prev < DEDUP_WINDOW_MS) return true;
    this.recentDedup.set(key, now);
    if (this.recentDedup.size > 240) {
      for (const [k, t] of this.recentDedup) {
        if (now - t > DEDUP_WINDOW_MS) this.recentDedup.delete(k);
      }
    }
    return false;
  }

  private isBurstLimited(now: number): boolean {
    this.signalTimestamps = this.signalTimestamps.filter((t) => now - t < 60_000);
    if (this.signalTimestamps.length >= BURST_LIMIT_PER_MIN) return true;
    this.signalTimestamps.push(now);
    return false;
  }

  trackSignal(
    category: DiscoverCategoryId | null | undefined,
    signal: DiscoverSignalType,
    options?: { entityId?: string; dwellSec?: number }
  ) {
    if (!category || isSensitiveDiscoverToken(category)) return;
    if (options?.entityId && isSensitiveDiscoverToken(options.entityId)) return;

    const now = Date.now();
    const isNegative = signal === 'dismiss' || signal === 'not_interested';
    const dedupKey = `${signal}:${category}:${options?.entityId || 'cat'}`;
    if (signal !== 'active_dwell' && !isNegative && this.isDuplicate(dedupKey, now)) return;
    if (!isNegative && signal !== 'impression' && this.isBurstLimited(now)) return;

    if (!canPersonalizeProfile(this.profile) && !isNegative && signal !== 'impression') {
      return;
    }

    this.pendingSignals.push({
      category,
      signal,
      entityId: options?.entityId,
      dwellSec: options?.dwellSec,
      at: now
    });

    if (signal === 'impression' || signal === 'click' || signal === 'dismiss' || signal === 'not_interested') {
      this.pendingMetricDeltas.push({ category, event: signal });
    }

    // Track anonymized co-visit pairs for privacy-preserving aggregate collaborative filtering.
    if (
      canPersonalizeProfile(this.profile) &&
      (signal === 'category_open' || signal === 'click' || signal === 'search_select')
    ) {
      if (
        this.lastVisitedCategory &&
        this.lastVisitedCategory.cat !== category &&
        now - this.lastVisitedCategory.at < 30 * 60 * 1000
      ) {
        this.pendingPairs.push([this.lastVisitedCategory.cat, category]);
      }
      this.lastVisitedCategory = { cat: category, at: now };
    }

    this.scheduleFlush();
  }

  trackNotificationOpened(category?: string | null) {
    if (!category || isSensitiveDiscoverToken(category)) return;
    this.pendingMetricDeltas.push({
      category: category as DiscoverCategoryId,
      event: 'notification_opened'
    });
    this.scheduleFlush();
  }

  recordHeadlineShown(headline: string) {
    const trimmed = headline.trim();
    if (!trimmed) return;
    if (this.profile.recentHeadlines[0] === trimmed) return;
    this.profile = {
      ...this.profile,
      recentHeadlines: [trimmed, ...this.profile.recentHeadlines.filter((h) => h !== trimmed)].slice(0, 18)
    };
    this.writeLocalProfile(this.currentUid, this.profile);
  }

  trackViewOpen(view: string, params?: Record<string, any>) {
    const category = mapViewToDiscoverCategory(view, params);
    if (category) {
      this.trackSignal(category, 'category_open');
    }
  }

  trackSearch(queryText: string, selectedEntityId?: string) {
    const category = mapSearchQueryToDiscoverCategory(queryText);
    if (category) {
      this.trackSignal(category, selectedEntityId ? 'search_select' : 'search_category', {
        entityId: selectedEntityId
      });
    }
  }

  trackDwell(view: string, dwellSec: number, params?: Record<string, any>) {
    if (!Number.isFinite(dwellSec) || dwellSec < 5) return;
    const category = mapViewToDiscoverCategory(view, params);
    if (category) {
      this.trackSignal(category, 'active_dwell', { dwellSec });
    }
  }

  async enhanceCopyInBackground(
    rec: DiscoverRecommendation,
    language: DiscoverLanguage
  ): Promise<DiscoverRecommendationCopy | null> {
    if (isSensitiveDiscoverToken(rec.candidate.category)) return null;
    const cacheKey = `${rec.id}:${language}:${rec.candidate.locality || 'jpg'}`;
    const cached = this.copyCache.get(cacheKey);
    if (cached && Date.now() - cached.at < COPY_CACHE_TTL_MS) {
      return cached.copy;
    }

    const hour = getIstHour(new Date());
    const timeBucket = hour >= 6 && hour < 11 ? 'morning' : hour >= 11 && hour < 16 ? 'afternoon' : hour >= 16 && hour < 21 ? 'evening' : 'night';
    const verifiedAttrs: string[] = [];
    if (rec.candidate.subtitle) verifiedAttrs.push(rec.candidate.subtitle);
    if (rec.distanceText) verifiedAttrs.push(rec.distanceText);
    if (rec.candidate.rating) verifiedAttrs.push(`${rec.candidate.rating.toFixed(1)} rating`);
    if (rec.candidate.isOpenNow && rec.candidate.openingHoursKnown) verifiedAttrs.push('open now');

    try {
      const res = await fetch(apiUrl('/api/discover/copy'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId: rec.id,
          category: rec.candidate.category,
          approvedListingName: rec.candidate.kind === 'listing' ? rec.candidate.title : undefined,
          generalLocality: rec.candidate.locality || 'Jalpaiguri',
          timeBucket,
          verifiedAttributes: verifiedAttrs,
          language,
          approvedReason: language === 'bn' ? rec.reasonBn : language === 'banglish' ? rec.reasonBanglish : rec.reasonEn,
          recentHeadlines: this.profile.recentHeadlines.slice(0, 6)
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.copy && data.copy.candidateId === rec.id) {
        this.copyCache.set(cacheKey, { copy: data.copy as DiscoverRecommendationCopy, at: Date.now() });
        if (this.copyCache.size > 60) {
          const oldest = this.copyCache.keys().next().value;
          if (oldest) this.copyCache.delete(oldest);
        }
        return data.copy as DiscoverRecommendationCopy;
      }
      return null;
    } catch {
      return null;
    }
  }

  async flush() {
    const signals = this.pendingSignals.splice(0, this.pendingSignals.length);
    const deltas = this.pendingMetricDeltas.splice(0, this.pendingMetricDeltas.length);
    const pairs = this.pendingPairs.splice(0, 10);

    if (signals.length > 0) {
      let next = this.profile;
      for (const s of signals) {
        next = applyDiscoverSignal(next, s.category, s.signal, {
          entityId: s.entityId,
          dwellSec: s.dwellSec,
          now: s.at
        });
      }
      this.profile = next;
      this.writeLocalProfile(this.currentUid, next);
      await this.persistRemoteProfile(next);
      if (signals.some((s) => s.signal !== 'impression')) {
        this.emitUpdate();
      }
    }

    if (deltas.length > 0 || pairs.length > 0) {
      const grouped = new Map<string, { category: DiscoverCategoryId; event: MetricEventName; count: number }>();
      for (const d of deltas) {
        const key = `${d.category}:${d.event}`;
        const existing = grouped.get(key);
        if (existing) existing.count += 1;
        else grouped.set(key, { ...d, count: 1 });
      }
      try {
        await fetch(apiUrl('/api/discover/metrics'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            events: Array.from(grouped.values()).slice(0, 25),
            pairs: pairs.slice(0, 10)
          })
        });
      } catch {
        // Non-blocking aggregate telemetry.
      }
    }
  }

  private async persistRemoteProfile(profile: DiscoverUserProfile) {
    const uid = this.currentUid;
    if (!uid || !isFirebaseConfigured || !db) return;
    try {
      await setDoc(doc(db, 'users', uid, 'discoverProfile', 'state'), profile, { merge: true });
    } catch {
      // Silently stay functional with local cache if offline or rules not yet deployed.
    }
  }

  async setPersonalizationEnabled(enabled: boolean): Promise<DiscoverUserProfile> {
    const isMinor = this.profile.isMinorProfile === true;
    const next: DiscoverUserProfile = {
      ...this.profile,
      personalizationEnabled: isMinor ? false : enabled,
      updatedAt: Date.now()
    };
    this.profile = next;
    this.writeLocalProfile(this.currentUid, next);
    await this.persistRemoteProfile(next);
    this.emitUpdate();
    return next;
  }

  async setLanguagePreference(pref: DiscoverLanguagePreference): Promise<DiscoverUserProfile> {
    const next: DiscoverUserProfile = {
      ...this.profile,
      languagePreference: pref,
      updatedAt: Date.now()
    };
    this.profile = next;
    this.writeLocalProfile(this.currentUid, next);
    await this.persistRemoteProfile(next);
    this.emitUpdate();
    return next;
  }

  async updateNotificationPrefs(patch: Partial<DiscoverUserNotificationPrefs>): Promise<DiscoverUserProfile> {
    const isMinor = this.profile.isMinorProfile === true;
    const cur = this.profile.notificationPrefs || DEFAULT_USER_NOTIFICATION_PREFS;
    const nextRecEnabled = isMinor
      ? false
      : typeof patch.recommendationsEnabled === 'boolean'
        ? patch.recommendationsEnabled
        : cur.recommendationsEnabled;

    const next: DiscoverUserProfile = {
      ...this.profile,
      notificationPrefs: {
        ...cur,
        ...patch,
        recommendationsEnabled: nextRecEnabled,
        maxPerDay: Math.min(3, Math.max(0, Number(patch.maxPerDay ?? cur.maxPerDay))),
        maxPerWeek: Math.min(14, Math.max(0, Number(patch.maxPerWeek ?? cur.maxPerWeek))),
        quietHoursStart: Math.min(23, Math.max(0, Number(patch.quietHoursStart ?? cur.quietHoursStart))),
        quietHoursEnd: Math.min(23, Math.max(0, Number(patch.quietHoursEnd ?? cur.quietHoursEnd))),
        channels: {
          ...cur.channels,
          ...(patch.channels || {}),
          recommendations: isMinor
            ? false
            : typeof patch.channels?.recommendations === 'boolean'
              ? patch.channels.recommendations
              : nextRecEnabled
        }
      },
      updatedAt: Date.now()
    };
    this.profile = next;
    this.writeLocalProfile(this.currentUid, next);
    await this.persistRemoteProfile(next);
    this.emitUpdate();
    return next;
  }

  async resetHistory(): Promise<DiscoverUserProfile> {
    this.pendingSignals = [];
    this.pendingPairs = [];
    this.lastVisitedCategory = null;
    this.copyCache.clear();
    const fresh = createEmptyDiscoverProfile(
      this.profile.isMinorProfile ? false : this.profile.personalizationEnabled,
      {
        isMinorProfile: this.profile.isMinorProfile,
        languagePreference: this.profile.languagePreference
      }
    );
    fresh.notificationPrefs = this.profile.notificationPrefs;
    this.profile = fresh;
    this.writeLocalProfile(this.currentUid, fresh);

    const uid = this.currentUid;
    if (uid && isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'users', uid, 'discoverProfile', 'state'));
      } catch {
        await this.persistRemoteProfile(fresh);
      }
    }

    this.emitUpdate();
    return fresh;
  }

  clearLocalSessionOnLogout() {
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.pendingSignals = [];
    this.pendingMetricDeltas = [];
    this.pendingPairs = [];
    this.lastVisitedCategory = null;
    this.copyCache.clear();
    this.currentUid = null;
    this.profile = createEmptyDiscoverProfile(true);
    this.emitUpdate();
  }
}

export const smartDiscoverService = new SmartDiscoverService();
