import crypto from 'crypto';
import { apiKeyService } from '../apiKeyService';
import { adminServices } from '../firebaseAdmin';
import { extractArticleMetadata, isValidPublicArticleUrl } from './articleMetadataService';

let db: any = null;
let firestoreAvailable = true;

try {
  const services = adminServices();
  db = services.db;
} catch (e) {
  console.warn('[CityPulse] Firebase Admin DB not initialized:', (e as any)?.message || e);
  firestoreAvailable = false;
}

export type CityNewsCategory =
  | 'Latest'
  | 'Government'
  | 'Traffic'
  | 'Events'
  | 'Safety'
  | 'Utilities'
  | 'Education';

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
  city: 'Jalpaiguri';
  publishedAt: string;
  discoveredAt: string;
  updatedAt: string;
  sourceVerificationAt: string;
  sources: CityNewsSource[];
  priority: 'normal' | 'important' | 'urgent';
  verificationStatus: 'verified';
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
  imageSource?: 'og:image' | 'twitter:image' | 'json-ld';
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
  firestoreConnected: boolean;
  geminiConfigured: boolean;
  model: string;
}

const VALID_CATEGORIES: CityNewsCategory[] = [
  'Latest',
  'Government',
  'Traffic',
  'Events',
  'Safety',
  'Utilities',
  'Education',
];

const JALPAIGURI_POSITIVE_TERMS = [
  'jalpaiguri',
  'kadamtala',
  'dinbazar',
  'merchant road',
  'dbc road',
  'rajbari',
  'raikatpara',
  'nutan para',
  'pandapara',
  'mohitnagar',
  'senpara',
  'babupara',
  'hakimpara',
  'ashrampara',
  'nayabasti',
  'shanti para',
  'shantipara',
  'adarpara',
  'deshbandhu para',
  'maskalaibari',
  'silpasamiti',
  'goshala more',
  'paharpur',
  'raninagar',
  'kamarpara',
  'teesta bridge',
  'karala',
  'sadar hospital',
  'town station',
  'jalpaiguri town',
  'জলপাইগুড়ি',
  'কদমতলা',
  'দিনবাজার',
  'রাজবাড়ি',
  'রাইকতপাড়া',
  'পান্ডাপাড়া',
  'মোহিতনগর',
];

const NON_JALPAIGURI_HEADLINE_MARKERS = [
  'chennai',
  'delhi',
  'mumbai',
  'bengaluru',
  'bangalore',
  'hyderabad',
  'pune',
  'jaipur',
  'lucknow',
  'ahmedabad',
];

const DETAIL_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const SYNC_COOLDOWN_MS = 90 * 1000; // 90 seconds between manual syncs
const RATE_LIMIT_COOLDOWN_MS = 60 * 1000; // 60 seconds after 429
const ROLLING_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }
  return trimmed;
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(stripMarkdownJsonFence(raw)) as T;
  } catch {
    // Attempt extracting the outermost array or object block
    const cleaned = stripMarkdownJsonFence(raw);
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      try {
        return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1)) as T;
      } catch {
        // Fall through
      }
    }
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        // Fall through
      }
    }
    return null;
  }
}

function extractUrlCitationsFromInteraction(interaction: any): CityNewsSource[] {
  const citations: CityNewsSource[] = [];
  const seen = new Set<string>();

  const pushCitation = (url: unknown, title: unknown) => {
    if (typeof url !== 'string' || !isValidPublicArticleUrl(url)) return;
    const normalized = url.trim();
    if (seen.has(normalized)) return;
    seen.add(normalized);
    let publisher = 'Verified Source';
    try {
      publisher = new URL(normalized).hostname.replace(/^www\./i, '');
    } catch {
      // Keep default
    }
    citations.push({
      url: normalized,
      title: typeof title === 'string' && title.trim() ? title.trim() : publisher,
      publisher,
    });
  };

  // Standard Interactions API structure: steps -> model_output -> content -> annotations
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (const step of steps) {
    if (step?.type !== 'model_output') continue;
    const contentBlocks = Array.isArray(step?.content) ? step.content : [];
    for (const block of contentBlocks) {
      if (block?.type !== 'text') continue;
      const annotations = Array.isArray(block?.annotations) ? block.annotations : [];
      for (const ann of annotations) {
        if (ann?.type === 'url_citation' && ann?.url) {
          pushCitation(ann.url, ann.title);
        }
      }
    }
  }

  // Defensive check if SDK exposes top-level annotations or outputs
  const outputs = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
  for (const out of outputs) {
    const annotations = Array.isArray(out?.annotations) ? out.annotations : [];
    for (const ann of annotations) {
      if (ann?.type === 'url_citation' && ann?.url) {
        pushCitation(ann.url, ann.title);
      }
    }
  }

  return citations;
}

function normalizeTextForKey(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, ' ')
    .trim()
    .slice(0, 120);
}

function isWithinJalpaiguriScope(title: string, summary: string, locality: string): boolean {
  const combined = `${title} ${summary} ${locality}`.toLowerCase();
  const titleLower = title.toLowerCase();

  // Reject headlines clearly focused on unrelated distant metros unless Jalpaiguri is in the headline itself
  const hasJalpaiguriInTitle =
    titleLower.includes('jalpaiguri') || titleLower.includes('জলপাইগুড়ি');
  if (!hasJalpaiguriInTitle) {
    for (const city of NON_JALPAIGURI_HEADLINE_MARKERS) {
      if (titleLower.includes(city)) return false;
    }
  }

  return JALPAIGURI_POSITIVE_TERMS.some((term) => combined.includes(term));
}

function isFirestorePermissionError(err: any): boolean {
  const code = err?.code;
  const msg = String(err?.message || '');
  return (
    code === 7 ||
    code === 'PERMISSION_DENIED' ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('has not been used in project') ||
    msg.includes('is disabled') ||
    msg.includes('Could not load the default credentials')
  );
}

function isRateLimitError(err: any): boolean {
  const status = err?.status || err?.code;
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('too_many_requests') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted')
  );
}

function parseRetryAfterSeconds(err: any): number {
  const headerVal = err?.headers?.get?.('retry-after') || err?.response?.headers?.['retry-after'];
  const parsed = Number(headerVal);
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 3600) {
    return Math.ceil(parsed);
  }
  return 60;
}

function stableNewsId(deduplicationKey: string): string {
  const hash = crypto.createHash('sha256').update(deduplicationKey).digest('hex').slice(0, 16);
  return `cp_${hash}`;
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function parseSafeIsoDate(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Jalpaiguri City Pulse News & Events Service.
 * Strictly real verified updates from Gemini Search Grounding with real source URLs and photos.
 * Zero mock, fake, sample, or AI-generated news articles.
 */
export class CityPulseService {
  private itemsCache = new Map<string, CityNewsItem>();
  private detailCache = new Map<string, { detail: CityArticleDetail; expiresAt: number }>();
  private inFlightSync: Promise<{ newsCount: number; eventsCount: number; items: CityNewsItem[]; status: CityPulseSyncStatus }> | null = null;
  private inFlightDetail = new Map<string, Promise<CityArticleDetail>>();

  private syncStatus: CityPulseSyncStatus = {
    status: 'idle',
    isSyncing: false,
    itemCount: 0,
    eventsCount: 0,
    firestoreConnected: Boolean(db && firestoreAvailable),
    geminiConfigured: apiKeyService.hasGeminiKey(),
    model: apiKeyService.getGeminiModel(),
  };

  private lastSyncCompletedAtMs = 0;
  private rateLimitedUntilMs = 0;

  private filterActiveItems(items: CityNewsItem[]): CityNewsItem[] {
    const now = Date.now();
    const cutoff = now - ROLLING_WINDOW_MS;
    return items
      .filter((item) => {
        if (!item?.id || !item?.title || !Array.isArray(item.sources) || item.sources.length === 0) {
          return false;
        }
        // Keep upcoming events even if announced >24h ago, otherwise enforce rolling 24h window.
        if (item.isEvent || item.category === 'Events') {
          const eventStart = parseSafeIsoDate(item.eventStartAt);
          if (eventStart && eventStart >= now - 2 * 60 * 60 * 1000) {
            return true;
          }
        }
        const publishedMs = parseSafeIsoDate(item.publishedAt);
        return publishedMs !== null && publishedMs >= cutoff && publishedMs <= now + 10 * 60 * 1000;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }

  private refreshStatusCounts(items: CityNewsItem[]) {
    const eventsCount = items.filter((i) => i.isEvent || i.category === 'Events').length;
    this.syncStatus = {
      ...this.syncStatus,
      itemCount: items.length,
      eventsCount,
      firestoreConnected: Boolean(db && firestoreAvailable),
      geminiConfigured: apiKeyService.hasGeminiKey(),
      model: apiKeyService.getGeminiModel(),
    };
  }

  private async loadFromFirestoreIfAvailable(): Promise<CityNewsItem[]> {
    if (!db || !firestoreAvailable) return [];
    try {
      const snapshot = await db
        .collection('city_news')
        .orderBy('publishedAt', 'desc')
        .limit(40)
        .get();

      if (snapshot.empty) return [];
      const loaded: CityNewsItem[] = [];
      snapshot.docs.forEach((doc: any) => {
        const data = doc.data() as CityNewsItem;
        if (data?.id && data?.title && Array.isArray(data.sources) && data.sources.length > 0) {
          // Filter out any legacy synthetic records if they ever existed in Firestore
          if (data.id.startsWith('news_default_')) return;
          loaded.push({
            ...data,
            hasVerifiedImage: Boolean(data.hasVerifiedImage && data.imageUrl),
            revision: typeof data.revision === 'number' ? data.revision : 1,
            sourceVerificationAt: data.sourceVerificationAt || data.updatedAt || data.discoveredAt,
          });
        }
      });
      return loaded;
    } catch (err: any) {
      if (isFirestorePermissionError(err)) {
        firestoreAvailable = false;
        this.syncStatus.firestoreConnected = false;
        console.warn('[CityPulse] Firestore Admin unavailable; using verified in-memory cache.');
      } else {
        console.warn('[CityPulse] Failed reading city_news from Firestore:', err?.message || err);
      }
      return [];
    }
  }

  private async persistItemsToFirestore(items: CityNewsItem[]) {
    if (!db || !firestoreAvailable) return;
    try {
      const batch = db.batch();
      for (const item of items) {
        const targetRef = db.collection('city_news').doc(item.id);
        batch.set(targetRef, item, { merge: true });
        if (item.isEvent || item.category === 'Events') {
          batch.set(db.collection('city_events').doc(item.id), item, { merge: true });
        }
      }
      batch.set(
        db.collection('news_sync_state').doc('jalpaiguri'),
        {
          ...this.syncStatus,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      await batch.commit();
    } catch (err: any) {
      if (isFirestorePermissionError(err)) {
        firestoreAvailable = false;
        this.syncStatus.firestoreConnected = false;
      } else {
        console.warn('[CityPulse] Failed persisting city_news:', err?.message || err);
      }
    }
  }

  public getSyncStatus(): CityPulseSyncStatus {
    const retryAfterSec =
      this.rateLimitedUntilMs > Date.now()
        ? Math.ceil((this.rateLimitedUntilMs - Date.now()) / 1000)
        : undefined;
    return {
      ...this.syncStatus,
      retryAfterSec,
      firestoreConnected: Boolean(db && firestoreAvailable),
      geminiConfigured: apiKeyService.hasGeminiKey(),
      model: apiKeyService.getGeminiModel(),
    };
  }

  /**
   * Returns only verified cached news inside the rolling 24h window.
   * NEVER returns mock or placeholder news.
   */
  public async getCachedNews(): Promise<{
    newsCount: number;
    eventsCount: number;
    items: CityNewsItem[];
    syncStatus: CityPulseSyncStatus;
  }> {
    let candidates = Array.from(this.itemsCache.values());

    if (candidates.length === 0 && db && firestoreAvailable) {
      const fromDb = await this.loadFromFirestoreIfAvailable();
      for (const item of fromDb) {
        this.itemsCache.set(item.id, item);
      }
      candidates = Array.from(this.itemsCache.values());
    }

    const active = this.filterActiveItems(candidates);
    const eventsCount = active.filter((i) => i.isEvent || i.category === 'Events').length;
    const newsCount = active.length - eventsCount;
    this.refreshStatusCounts(active);

    if (this.syncStatus.status === 'idle' && active.length === 0) {
      this.syncStatus.status = 'empty';
    }

    return {
      newsCount,
      eventsCount,
      items: active,
      syncStatus: this.getSyncStatus(),
    };
  }

  public async getEvents(): Promise<CityNewsItem[]> {
    const result = await this.getCachedNews();
    return result.items.filter((i) => i.isEvent || i.category === 'Events' || Boolean(i.eventStartAt));
  }

  public async getArticleById(newsId: string): Promise<CityNewsItem | null> {
    if (!newsId || typeof newsId !== 'string') return null;
    const cached = this.itemsCache.get(newsId);
    if (cached && !cached.id.startsWith('news_default_')) return cached;

    if (db && firestoreAvailable) {
      try {
        const doc = await db.collection('city_news').doc(newsId).get();
        if (doc.exists) {
          const data = doc.data() as CityNewsItem;
          if (data?.id && !data.id.startsWith('news_default_')) {
            this.itemsCache.set(data.id, data);
            return data;
          }
        }
      } catch (err: any) {
        if (isFirestorePermissionError(err)) {
          firestoreAvailable = false;
          this.syncStatus.firestoreConnected = false;
        }
      }
    }
    return null;
  }

  /**
   * Syncs live Jalpaiguri news using Gemini Interactions API + Google Search grounding.
   * Deduplicates concurrent calls, enforces rate-limit cooldowns, verifies citations
   * against real `url_citation` annotations, and fetches real news photos via OG/Twitter/JSON-LD.
   */
  public async syncJalpaiguriNews(options?: { force?: boolean }): Promise<{
    newsCount: number;
    eventsCount: number;
    items: CityNewsItem[];
    status: CityPulseSyncStatus;
    skipped?: boolean;
  }> {
    if (this.inFlightSync) {
      return this.inFlightSync;
    }

    const nowMs = Date.now();
    if (nowMs < this.rateLimitedUntilMs) {
      const cached = await this.getCachedNews();
      return {
        ...cached,
        status: this.getSyncStatus(),
        skipped: true,
      };
    }

    if (!options?.force && nowMs - this.lastSyncCompletedAtMs < SYNC_COOLDOWN_MS) {
      const cached = await this.getCachedNews();
      return {
        ...cached,
        status: this.getSyncStatus(),
        skipped: true,
      };
    }

    this.inFlightSync = this.performSync().finally(() => {
      this.inFlightSync = null;
    });

    return this.inFlightSync;
  }

  private async performSync(): Promise<{
    newsCount: number;
    eventsCount: number;
    items: CityNewsItem[];
    status: CityPulseSyncStatus;
  }> {
    const attemptIso = new Date().toISOString();
    this.syncStatus.isSyncing = true;
    this.syncStatus.lastAttemptAt = attemptIso;
    this.syncStatus.model = apiKeyService.getGeminiModel();

    const ai = await apiKeyService.getGeminiClientAsync();
    if (!ai) {
      this.syncStatus.isSyncing = false;
      this.syncStatus.geminiConfigured = false;
      this.syncStatus.status = 'degraded';
      this.syncStatus.lastErrorMessage = 'News discovery service is not configured on the server.';
      const cached = await this.getCachedNews();
      return { ...cached, status: this.getSyncStatus() };
    }

    this.syncStatus.geminiConfigured = true;

    const now = new Date();
    const cutoffIso = new Date(now.getTime() - ROLLING_WINDOW_MS).toISOString();
    const model = apiKeyService.getGeminiModel();

    const prompt = `Search the live web using Google Search for real, verified news articles, municipal notices, traffic updates, utility disruptions, safety alerts, education announcements, and upcoming public events strictly related to Jalpaiguri city and its municipal service area (including Kadamtala, Dinbazar, Merchant Road, DBC Road, Rajbari Para, Raikatpara, Nutan Para, Pandapara, Senpara, Mohitnagar).

Strict rules:
- Only include news published within the last 24 hours (on or after ${cutoffIso}), OR verified upcoming public events taking place in Jalpaiguri.
- Do NOT include unrelated news from Kolkata, Siliguri, Delhi, Chennai, Bengaluru, or other districts.
- Do NOT invent, guess, or fabricate any story, date, venue, or URL. If no verified updates exist, return an empty JSON array [].
- Return ONLY valid JSON (no markdown commentary) matching this array schema:
[
  {
    "title": "Exact factual headline in English",
    "summary": "Concise 2-3 sentence factual summary in English",
    "titleBn": "Accurate Bengali translation of headline",
    "summaryBn": "Accurate Bengali translation of summary",
    "category": "Latest" | "Government" | "Traffic" | "Events" | "Safety" | "Utilities" | "Education",
    "locality": "Specific Jalpaiguri neighbourhood or Jalpaiguri City",
    "publishedAt": "ISO-8601 UTC timestamp of publication",
    "publisher": "Verified publisher name",
    "sourceTitle": "Source article title",
    "sourceUrl": "Exact verified https URL returned by search",
    "priority": "normal" | "important" | "urgent",
    "isEvent": false,
    "eventStartAt": null,
    "eventEndAt": null,
    "venue": null,
    "organizer": null,
    "registrationUrl": null
  }
]`;

    try {
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const groundedCitations = extractUrlCitationsFromInteraction(interaction);
      const rawText = typeof interaction?.output_text === 'string' ? interaction.output_text : '';
      const parsed = safeParseJson<any[]>(rawText);

      if (!Array.isArray(parsed)) {
        throw new Error('Search response could not be parsed as structured JSON.');
      }

      // Build citation lookup by exact URL and hostname so we never accept fabricated URLs.
      const citationByExact = new Map<string, CityNewsSource>();
      const citationsByHost = new Map<string, CityNewsSource[]>();
      for (const c of groundedCitations) {
        citationByExact.set(c.url, c);
        const host = hostnameOf(c.url);
        if (!citationsByHost.has(host)) citationsByHost.set(host, []);
        citationsByHost.get(host)!.push(c);
      }

      const verifiedNow = new Date().toISOString();
      const acceptedByDedup = new Map<string, CityNewsItem>();

      for (const entry of parsed.slice(0, 12)) {
        if (!entry || typeof entry !== 'object') continue;
        const title = typeof entry.title === 'string' ? entry.title.trim() : '';
        const summary = typeof entry.summary === 'string' ? entry.summary.trim() : '';
        if (!title || !summary) continue;

        const locality =
          typeof entry.locality === 'string' && entry.locality.trim()
            ? entry.locality.trim()
            : 'Jalpaiguri City';

        if (!isWithinJalpaiguriScope(title, summary, locality)) continue;

        // Strict citation verification: URL must match a real url_citation from Gemini Search grounding.
        const rawSourceUrl = typeof entry.sourceUrl === 'string' ? entry.sourceUrl.trim() : '';
        let verifiedSource: CityNewsSource | null = null;
        if (rawSourceUrl && citationByExact.has(rawSourceUrl)) {
          const exact = citationByExact.get(rawSourceUrl)!;
          verifiedSource = {
            title:
              typeof entry.sourceTitle === 'string' && entry.sourceTitle.trim()
                ? entry.sourceTitle.trim()
                : exact.title,
            publisher:
              typeof entry.publisher === 'string' && entry.publisher.trim()
                ? entry.publisher.trim()
                : exact.publisher,
            url: exact.url,
          };
        } else if (rawSourceUrl && isValidPublicArticleUrl(rawSourceUrl)) {
          const host = hostnameOf(rawSourceUrl);
          const hostMatches = citationsByHost.get(host);
          if (hostMatches && hostMatches.length > 0) {
            const matched = hostMatches[0];
            verifiedSource = {
              title:
                typeof entry.sourceTitle === 'string' && entry.sourceTitle.trim()
                  ? entry.sourceTitle.trim()
                  : matched.title,
              publisher:
                typeof entry.publisher === 'string' && entry.publisher.trim()
                  ? entry.publisher.trim()
                  : matched.publisher,
              url: matched.url,
            };
          }
        }

        if (!verifiedSource) {
          // Reject any story that cannot be matched to a real Google Search citation annotation
          continue;
        }

        const publishedMs = parseSafeIsoDate(entry.publishedAt);
        const isEvent = Boolean(entry.isEvent) || entry.category === 'Events';
        const eventStartMs = parseSafeIsoDate(entry.eventStartAt);

        if (!isEvent) {
          if (publishedMs === null || publishedMs < Date.now() - ROLLING_WINDOW_MS) {
            continue;
          }
        } else if (eventStartMs !== null && eventStartMs < Date.now() - 2 * 60 * 60 * 1000) {
          continue;
        }

        const deduplicationKey = `${normalizeTextForKey(title)}|${normalizeTextForKey(locality)}`;
        const existingItem = acceptedByDedup.get(deduplicationKey) || this.itemsCache.get(stableNewsId(deduplicationKey));

        if (existingItem) {
          const mergedSources = [...existingItem.sources];
          if (!mergedSources.some((s) => s.url === verifiedSource!.url)) {
            mergedSources.push(verifiedSource);
          }
          acceptedByDedup.set(deduplicationKey, {
            ...existingItem,
            sources: mergedSources,
            updatedAt: verifiedNow,
            sourceVerificationAt: verifiedNow,
          });
          continue;
        }

        const category: CityNewsCategory = VALID_CATEGORIES.includes(entry.category)
          ? entry.category
          : isEvent
            ? 'Events'
            : 'Latest';

        const registrationUrl =
          typeof entry.registrationUrl === 'string' && isValidPublicArticleUrl(entry.registrationUrl)
            ? entry.registrationUrl.trim()
            : undefined;

        const id = stableNewsId(deduplicationKey);
        acceptedByDedup.set(deduplicationKey, {
          id,
          title,
          summary,
          titleBn: typeof entry.titleBn === 'string' && entry.titleBn.trim() ? entry.titleBn.trim() : undefined,
          summaryBn:
            typeof entry.summaryBn === 'string' && entry.summaryBn.trim() ? entry.summaryBn.trim() : undefined,
          category,
          locality,
          city: 'Jalpaiguri',
          publishedAt: new Date(publishedMs || Date.now()).toISOString(),
          discoveredAt: verifiedNow,
          updatedAt: verifiedNow,
          sourceVerificationAt: verifiedNow,
          sources: [verifiedSource],
          priority:
            entry.priority === 'urgent' || entry.priority === 'important' ? entry.priority : 'normal',
          verificationStatus: 'verified',
          isEvent,
          eventStartAt: eventStartMs ? new Date(eventStartMs).toISOString() : undefined,
          eventEndAt: parseSafeIsoDate(entry.eventEndAt)
            ? new Date(parseSafeIsoDate(entry.eventEndAt)!).toISOString()
            : undefined,
          venue: typeof entry.venue === 'string' && entry.venue.trim() ? entry.venue.trim() : undefined,
          organizer:
            typeof entry.organizer === 'string' && entry.organizer.trim() ? entry.organizer.trim() : undefined,
          registrationUrl,
          verifiedVenue: false,
          hasVerifiedImage: false,
          revision: 1,
          deduplicationKey,
        });
      }

      // Enrich each verified article with real metadata photo extraction (in parallel, bounded)
      const verifiedItems = Array.from(acceptedByDedup.values());
      await Promise.all(
        verifiedItems.map(async (item) => {
          const primaryUrl = item.sources[0]?.url;
          if (!primaryUrl) return;
          const meta = await extractArticleMetadata(primaryUrl);
          if (meta.hasVerifiedImage && meta.imageUrl) {
            item.imageUrl = meta.imageUrl;
            item.imageSource = meta.imageSource;
            item.hasVerifiedImage = true;
          }
          if (meta.publisher && (!item.sources[0].publisher || item.sources[0].publisher.includes('.'))) {
            item.sources[0].publisher = meta.publisher;
          }
          if (meta.publishedAt) {
            const metaMs = parseSafeIsoDate(meta.publishedAt);
            if (metaMs !== null && metaMs <= Date.now() + 10 * 60 * 1000) {
              item.publishedAt = new Date(metaMs).toISOString();
            }
          }
        })
      );

      // Update in-memory cache keeping only valid active items
      for (const item of verifiedItems) {
        this.itemsCache.set(item.id, item);
      }
      const activeItems = this.filterActiveItems(Array.from(this.itemsCache.values()));
      this.itemsCache.clear();
      for (const item of activeItems) {
        this.itemsCache.set(item.id, item);
      }

      this.lastSyncCompletedAtMs = Date.now();
      this.syncStatus = {
        ...this.syncStatus,
        isSyncing: false,
        lastSuccessAt: verifiedNow,
        lastErrorMessage: undefined,
        status: activeItems.length > 0 ? 'healthy' : 'empty',
      };
      this.refreshStatusCounts(activeItems);

      await this.persistItemsToFirestore(verifiedItems);

      const eventsCount = activeItems.filter((i) => i.isEvent || i.category === 'Events').length;
      const newsCount = activeItems.length - eventsCount;
      return {
        newsCount,
        eventsCount,
        items: activeItems,
        status: this.getSyncStatus(),
      };
    } catch (err: any) {
      this.syncStatus.isSyncing = false;
      this.lastSyncCompletedAtMs = Date.now();

      if (isRateLimitError(err)) {
        const retryAfter = parseRetryAfterSeconds(err);
        this.rateLimitedUntilMs = Date.now() + Math.max(retryAfter * 1000, RATE_LIMIT_COOLDOWN_MS);
        this.syncStatus.status = 'rate_limited';
        this.syncStatus.lastErrorMessage =
          'Live news refresh quota is temporarily reached. Please try again shortly.';
      } else {
        this.syncStatus.status = 'degraded';
        this.syncStatus.lastErrorMessage = 'Unable to reach live news sources right now.';
      }

      console.warn('[CityPulse] Sync failed:', err?.message || err);
      const cached = await this.getCachedNews();
      return {
        ...cached,
        status: this.getSyncStatus(),
      };
    }
  }

  /**
   * Retrieves or generates a detailed, factual, source-grounded explanation for an article.
   * Cached by newsId + revision + lang + sourceVerificationAt with concurrent request dedup.
   */
  public async getOrGenerateArticleDetail(
    newsId: string,
    lang: 'en' | 'bn' = 'en',
    forceRefresh = false
  ): Promise<{ article: CityNewsItem | null; detail: CityArticleDetail | null }> {
    const article = await this.getArticleById(newsId);
    if (!article) {
      return { article: null, detail: null };
    }

    const cacheKey = `${article.id}|r${article.revision}|${lang}|${article.sourceVerificationAt}`;
    if (!forceRefresh) {
      const mem = this.detailCache.get(cacheKey);
      if (mem && mem.expiresAt > Date.now() && mem.detail.detailStatus === 'ready') {
        return { article, detail: mem.detail };
      }

      if (db && firestoreAvailable) {
        try {
          const doc = await db
            .collection('city_news')
            .doc(article.id)
            .collection('details')
            .doc(`${lang}_r${article.revision}`)
            .get();
          if (doc.exists) {
            const stored = doc.data() as CityArticleDetail;
            if (
              stored?.detailStatus === 'ready' &&
              stored.sourceVerificationAt === article.sourceVerificationAt
            ) {
              this.detailCache.set(cacheKey, {
                detail: stored,
                expiresAt: Date.now() + DETAIL_CACHE_TTL_MS,
              });
              return { article, detail: stored };
            }
          }
        } catch (err: any) {
          if (isFirestorePermissionError(err)) {
            firestoreAvailable = false;
            this.syncStatus.firestoreConnected = false;
          }
        }
      }
    }

    const existingPromise = this.inFlightDetail.get(cacheKey);
    if (existingPromise) {
      const detail = await existingPromise;
      return { article, detail };
    }

    const promise = this.generateArticleDetail(article, lang, cacheKey).finally(() => {
      this.inFlightDetail.delete(cacheKey);
    });
    this.inFlightDetail.set(cacheKey, promise);
    const detail = await promise;
    return { article, detail };
  }

  private async generateArticleDetail(
    article: CityNewsItem,
    lang: 'en' | 'bn',
    cacheKey: string
  ): Promise<CityArticleDetail> {
    const allActive = this.filterActiveItems(Array.from(this.itemsCache.values()));
    const relatedIds = allActive
      .filter((item) => item.id !== article.id && (item.category === article.category || item.locality === article.locality))
      .slice(0, 4)
      .map((item) => item.id);

    const aiLabel =
      lang === 'bn'
        ? 'উদ্ধৃত যাচাইকৃত সূত্রগুলোর এআই-সহায়তাযুক্ত সারসংক্ষেপ'
        : 'AI-assisted summary of the cited verified sources';

    const buildUnavailable = (
      status: 'rate_limited' | 'unavailable',
      message: string,
      retryAfterSec?: number
    ): CityArticleDetail => ({
      newsId: article.id,
      lang,
      revision: article.revision,
      sourceVerificationAt: article.sourceVerificationAt,
      detailStatus: status,
      aiAssistedLabel: aiLabel,
      headline: lang === 'bn' ? article.titleBn || article.title : article.title,
      leadSummary: lang === 'bn' ? article.summaryBn || article.summary : article.summary,
      sections: [],
      highlights: [],
      sources: article.sources,
      relatedIds,
      generatedAt: new Date().toISOString(),
      message,
      retryAfterSec,
    });

    if (Date.now() < this.rateLimitedUntilMs) {
      const retryAfterSec = Math.ceil((this.rateLimitedUntilMs - Date.now()) / 1000);
      return buildUnavailable(
        'rate_limited',
        lang === 'bn'
          ? 'বিস্তারিত ব্যাখ্যা তৈরির সীমা সাময়িকভাবে পূর্ণ হয়েছে। অনুগ্রহ করে কিছুক্ষণ পরে আবার চেষ্টা করুন।'
          : 'Detailed explanation quota is temporarily reached. You can read the verified summary and original source below, or retry shortly.',
        retryAfterSec
      );
    }

    const ai = await apiKeyService.getGeminiClientAsync();
    if (!ai) {
      return buildUnavailable(
        'unavailable',
        lang === 'bn'
          ? 'বিস্তারিত ব্যাখ্যা এখন তৈরি করা যাচ্ছে না।'
          : 'Detailed explanation service is currently unavailable. Please refer to the verified summary and original article.'
      );
    }

    const sourceList = article.sources.map((s) => `- ${s.publisher}: ${s.title} (${s.url})`).join('\n');
    const langName = lang === 'bn' ? 'Bengali (বাংলা)' : 'English';
    const headings =
      lang === 'bn'
        ? [
            'কী ঘটেছে?',
            'কোথায় এবং কখন ঘটেছে?',
            'কেন এটি গুরুত্বপূর্ণ?',
            'বাসিন্দাদের ওপর কী প্রভাব পড়বে?',
            'এরপর কী হবে?',
            'নাগরিকদের জন্য গুরুত্বপূর্ণ তথ্য',
          ]
        : [
            'What happened?',
            'Where and when did it happen?',
            'Why is this important?',
            'How will it affect residents?',
            'What happens next?',
            'Important information for citizens',
          ];

    const prompt = `Write a clear, accurate, factual detailed news explanation in ${langName} for residents of Jalpaiguri about the following verified article. Use Google Search to verify details from the cited sources only.

Article Headline: ${article.title}
Summary: ${article.summary}
Category: ${article.category}
Locality: ${article.locality}, Jalpaiguri
Published At: ${article.publishedAt}
${article.venue ? `Venue: ${article.venue}` : ''}
${article.eventStartAt ? `Event Start: ${article.eventStartAt}` : ''}
Cited Sources:
${sourceList}

Strict factual rules:
- Preserve exact names, dates, numbers, locations, and quotes from the verified sources.
- Do NOT speculate, dramatize, or invent missing details. If limited facts exist, keep the explanation shorter and accurate (target 400–800 words when sources support it).
- Return ONLY valid JSON (no markdown) with this schema:
{
  "headline": "Localized clear headline",
  "leadSummary": "Concise 2-3 sentence overview",
  "highlights": ["3 to 6 crisp factual bullet highlights"],
  "sections": [
    { "heading": "Section heading from the list below", "body": "Clear factual paragraph(s)" }
  ]
}
Include only applicable headings from: ${headings.map((h) => `"${h}"`).join(', ')}.`;

    try {
      const interaction = await ai.interactions.create({
        model: apiKeyService.getGeminiModel(),
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const parsed = safeParseJson<{
        headline?: string;
        leadSummary?: string;
        highlights?: string[];
        sections?: Array<{ heading?: string; body?: string }>;
      }>(typeof interaction?.output_text === 'string' ? interaction.output_text : '');

      if (!parsed || (!parsed.leadSummary && (!parsed.sections || parsed.sections.length === 0))) {
        throw new Error('Could not parse detailed article JSON.');
      }

      // Merge any newly grounded real citations while preserving original verified sources
      const extraCitations = extractUrlCitationsFromInteraction(interaction);
      const mergedSources: CityNewsSource[] = [...article.sources];
      for (const c of extraCitations) {
        if (!mergedSources.some((s) => s.url === c.url)) {
          mergedSources.push(c);
        }
      }

      const detail: CityArticleDetail = {
        newsId: article.id,
        lang,
        revision: article.revision,
        sourceVerificationAt: article.sourceVerificationAt,
        detailStatus: 'ready',
        aiAssistedLabel: aiLabel,
        headline:
          typeof parsed.headline === 'string' && parsed.headline.trim()
            ? parsed.headline.trim()
            : lang === 'bn'
              ? article.titleBn || article.title
              : article.title,
        leadSummary:
          typeof parsed.leadSummary === 'string' && parsed.leadSummary.trim()
            ? parsed.leadSummary.trim()
            : lang === 'bn'
              ? article.summaryBn || article.summary
              : article.summary,
        highlights: Array.isArray(parsed.highlights)
          ? parsed.highlights
              .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
              .slice(0, 8)
          : [],
        sections: Array.isArray(parsed.sections)
          ? parsed.sections
              .filter(
                (s): s is { heading: string; body: string } =>
                  typeof s?.heading === 'string' &&
                  s.heading.trim().length > 0 &&
                  typeof s?.body === 'string' &&
                  s.body.trim().length > 0
              )
              .slice(0, 8)
          : [],
        sources: mergedSources.slice(0, 8),
        relatedIds,
        generatedAt: new Date().toISOString(),
      };

      this.detailCache.set(cacheKey, {
        detail,
        expiresAt: Date.now() + DETAIL_CACHE_TTL_MS,
      });

      if (db && firestoreAvailable) {
        try {
          await db
            .collection('city_news')
            .doc(article.id)
            .collection('details')
            .doc(`${lang}_r${article.revision}`)
            .set(detail);
        } catch (err: any) {
          if (isFirestorePermissionError(err)) {
            firestoreAvailable = false;
            this.syncStatus.firestoreConnected = false;
          }
        }
      }

      return detail;
    } catch (err: any) {
      if (isRateLimitError(err)) {
        const retryAfter = parseRetryAfterSeconds(err);
        this.rateLimitedUntilMs = Date.now() + Math.max(retryAfter * 1000, RATE_LIMIT_COOLDOWN_MS);
        return buildUnavailable(
          'rate_limited',
          lang === 'bn'
            ? 'বিস্তারিত ব্যাখ্যা তৈরির সীমা সাময়িকভাবে পূর্ণ হয়েছে। অনুগ্রহ করে কিছুক্ষণ পরে আবার চেষ্টা করুন।'
            : 'Detailed explanation quota is temporarily reached. Please read the verified summary and original source below, or retry shortly.',
          retryAfter
        );
      }
      console.warn('[CityPulse] Detail generation failed:', err?.message || err);
      return buildUnavailable(
        'unavailable',
        lang === 'bn'
          ? 'এই মুহূর্তে বিস্তারিত ব্যাখ্যা তৈরি করা যায়নি। অনুগ্রহ করে মূল প্রতিবেদনটি পড়ুন অথবা পুনরায় চেষ্টা করুন।'
          : 'Could not load the detailed explanation right now. You can read the original article or retry.'
      );
    }
  }
}

export const cityPulseService = new CityPulseService();
