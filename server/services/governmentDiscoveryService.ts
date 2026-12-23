import { FieldValue } from 'firebase-admin/firestore';
import { apiKeyService } from '../apiKeyService';
import { adminServices, isFirestorePermissionError } from '../firebaseAdmin';
import { isSafeGovUrl } from '../../src/data/governmentServices';
import { GovUpdateItem, ImplementationStatus } from '../../src/types/government';

export interface GovSyncState {
  lastSyncedAt: string | null;
  status: 'idle' | 'syncing' | 'ready' | 'degraded';
  itemCount: number;
  lastError?: string | null;
}

const CACHE_COL = 'gov_discovery_cache';
const SYNC_COL = 'gov_sync_state';
const DOC_ID = 'jalpaiguri_wb_v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function getDb() {
  try {
    return adminServices().db;
  } catch {
    return null;
  }
}

function normalizeStatus(raw: string): ImplementationStatus {
  const s = String(raw || '').toLowerCase();
  if (s.includes('discontinu') || s.includes('replaced') || s.includes('withdrawn')) return 'Discontinued';
  if (s.includes('await')) return 'Awaiting Implementation';
  if (s.includes('opening soon') || s.includes('upcoming')) return 'Applications Opening Soon';
  if (s.includes('closed')) return 'Applications Closed';
  if (s.includes('open') || s.includes('active')) return 'Applications Open';
  if (s.includes('announc')) return 'Announced';
  return 'Under Verification';
}

function normalizeCategory(raw: string): GovUpdateItem['category'] {
  const s = String(raw || '').toLowerCase();
  if (s.includes('scholar')) return 'Scholarship';
  if (s.includes('loan') || s.includes('credit')) return 'Loan';
  if (s.includes('deadline')) return 'Deadline Extended';
  if (s.includes('recruit') || s.includes('exam') || s.includes('job')) return 'Recruitment';
  if (s.includes('municip') || s.includes('jalpaiguri')) return 'Municipal';
  if (s.includes('eligib')) return 'Eligibility Change';
  if (s.includes('new')) return 'Newly Launched';
  return 'Service Update';
}

function extractUrlCitations(interaction: any): Array<{ url: string; title?: string; domain: string }> {
  const found: Array<{ url: string; title?: string; domain: string }> = [];
  const seen = new Set<string>();

  const pushUrl = (rawUrl?: string, title?: string) => {
    if (!rawUrl || typeof rawUrl !== 'string') return;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
      if (seen.has(parsed.href)) return;
      seen.add(parsed.href);
      found.push({ url: parsed.href, title, domain: parsed.hostname.toLowerCase() });
    } catch {
      // ignore invalid URL
    }
  };

  const outputs = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
  for (const out of outputs) {
    const annotations = Array.isArray(out?.annotations) ? out.annotations : [];
    for (const ann of annotations) {
      if (ann?.type === 'url_citation' && ann?.url) {
        pushUrl(ann.url, ann.title);
      }
    }
    const content = Array.isArray(out?.content) ? out.content : [];
    for (const part of content) {
      const pAnns = Array.isArray(part?.annotations) ? part.annotations : [];
      for (const ann of pAnns) {
        if (ann?.type === 'url_citation' && ann?.url) {
          pushUrl(ann.url, ann.title);
        }
      }
    }
  }
  return found;
}

function extractOutputText(interaction: any): string {
  if (typeof interaction?.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  const outputs = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i--) {
    const o = outputs[i];
    if (typeof o?.text === 'string' && o.text.trim()) return o.text;
    if (Array.isArray(o?.content)) {
      const txt = o.content.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('\n').trim();
      if (txt) return txt;
    }
  }
  return '';
}

function safeParseJsonArray(text: string): any[] {
  if (!text) return [];
  const cleaned = text
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

class GovernmentDiscoveryService {
  private lastMemoryState: GovSyncState = {
    lastSyncedAt: null,
    status: 'idle',
    itemCount: 0,
    lastError: null
  };
  private memoryItems: GovUpdateItem[] = [];
  private isRefreshing = false;
  private schedulerStarted = false;
  private firestoreAvailable = true;

  async getCachedUpdates(): Promise<{ items: GovUpdateItem[]; syncState: GovSyncState; geminiAvailable: boolean }> {
    const db = this.firestoreAvailable ? getDb() : null;
    const geminiAvailable = apiKeyService.hasGeminiKey();
    if (db) {
      try {
        const [cacheSnap, syncSnap] = await Promise.all([
          db.collection(CACHE_COL).doc(DOC_ID).get(),
          db.collection(SYNC_COL).doc(DOC_ID).get()
        ]);
        const cachedItems = Array.isArray(cacheSnap.data()?.items) ? (cacheSnap.data()?.items as GovUpdateItem[]) : [];
        const syncData = syncSnap.exists ? (syncSnap.data() as any) : null;
        const syncState: GovSyncState = {
          lastSyncedAt: syncData?.lastSyncedAt || null,
          status: syncData?.status || (cachedItems.length > 0 ? 'ready' : 'idle'),
          itemCount: cachedItems.length,
          lastError: syncData?.lastError || null
        };
        if (cachedItems.length > 0) {
          this.memoryItems = cachedItems;
          this.lastMemoryState = syncState;
        }
        return { items: cachedItems, syncState, geminiAvailable };
      } catch (err: any) {
        if (isFirestorePermissionError(err)) {
          this.firestoreAvailable = false;
          console.info('[GovDiscovery] Firestore Admin cache unavailable; using in-memory cache.');
        } else {
          console.warn('[GovDiscovery] Cache read error:', err?.message || err);
        }
      }
    }
    return { items: this.memoryItems, syncState: this.lastMemoryState, geminiAvailable };
  }

  isCacheStale(): boolean {
    if (!this.lastMemoryState.lastSyncedAt) return true;
    const t = Date.parse(this.lastMemoryState.lastSyncedAt);
    if (!Number.isFinite(t)) return true;
    return Date.now() - t > CACHE_TTL_MS;
  }

  async refreshViaGeminiSearch(options?: { force?: boolean }): Promise<{
    items: GovUpdateItem[];
    syncState: GovSyncState;
    discoveredCount: number;
    skipped?: boolean;
  }> {
    if (this.isRefreshing) {
      const cached = await this.getCachedUpdates();
      return { ...cached, discoveredCount: 0, skipped: true };
    }

    if (!options?.force && !this.isCacheStale() && this.memoryItems.length > 0) {
      const cached = await this.getCachedUpdates();
      return { ...cached, discoveredCount: 0, skipped: true };
    }

    const ai = await apiKeyService.getGeminiClientAsync();
    if (!ai) {
      const cached = await this.getCachedUpdates();
      return {
        items: cached.items,
        syncState: {
          ...cached.syncState,
          status: 'degraded',
          lastError: 'Gemini API is not configured on the server.'
        },
        discoveredCount: 0,
        skipped: true
      };
    }

    this.isRefreshing = true;
    const nowIso = new Date().toISOString();
    const db = getDb();

    try {
      const prompt = `Search official Indian Government, West Bengal Government, and Jalpaiguri District / Municipal sources in English and Bengali for real, verifiable 2025-2026-2027 updates on:
1. Newly launched or modified West Bengal & Central Government schemes (including BHARSHA / Yuva Sathi transition, Lakshmir Bhandar, Banglar Bari, Ayushman Bharat PM-JAY in West Bengal).
2. Active scholarship windows & deadline extensions (SVMCM, Aikyashree, OASIS, NSP, AICTE).
3. Education & MSME government loans (PM-Vidyalaxmi, WBSCC, MUDRA, PMEGP, PM SVANidhi).
4. West Bengal / Jalpaiguri District government recruitment notifications and municipal announcements.

Rules:
- ONLY include real updates backed by official government/authoritative notices found via search.
- NEVER fabricate scheme names, amounts, dates, or URLs. If an official URL is not confirmed, leave officialUrl empty.
- Distinguish clearly between Announced, Awaiting Implementation, Applications Opening Soon, Applications Open, Applications Closed, Discontinued, and Under Verification.
- Return ONLY a JSON array (no markdown prose) with up to 10 items using these exact keys:
  title (string), bengaliTitle (optional string), summary (concise 1-2 sentences), authority (string), category (one of: Newly Launched, Scholarship, Loan, Eligibility Change, Deadline Extended, Recruitment, Municipal, Service Update), implementationStatus (string), publishedDate (YYYY-MM-DD or month/year), officialUrl (string, only real verified official URL), sourceName (string).`;

      const interaction = await ai.interactions.create({
        model: apiKeyService.getGeminiModel(),
        tools: [{ type: 'google_search' }],
        input: prompt,
        store: false
      });

      const text = extractOutputText(interaction);
      const citations = extractUrlCitations(interaction);
      const officialCitations = citations.filter((c) => isSafeGovUrl(c.url));
      const rawArray = safeParseJsonArray(text);

      const seenTitles = new Set<string>();
      const normalized: GovUpdateItem[] = [];

      for (const row of rawArray) {
        const title = String(row?.title || '').trim();
        const summary = String(row?.summary || '').trim();
        if (!title || !summary) continue;
        const normKey = title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48);
        if (seenTitles.has(normKey)) continue;
        seenTitles.add(normKey);

        let officialUrl = typeof row?.officialUrl === 'string' ? row.officialUrl.trim() : '';
        if (officialUrl && !isSafeGovUrl(officialUrl)) {
          officialUrl = '';
        }

        // Attach matching official domain citation if available
        let sourceDomain = '';
        if (officialUrl) {
          try {
            sourceDomain = new URL(officialUrl).hostname.toLowerCase();
          } catch {
            officialUrl = '';
          }
        } else if (officialCitations.length > 0) {
          const hit = officialCitations.find((c) =>
            String(row?.authority || '').toLowerCase().includes(c.domain.split('.')[0])
          );
          if (hit) {
            sourceDomain = hit.domain;
          }
        }

        const id = `govupd_${Buffer.from(normKey).toString('base64url').slice(0, 24)}`;
        normalized.push({
          id,
          title: title.slice(0, 180),
          bengaliTitle: typeof row?.bengaliTitle === 'string' ? row.bengaliTitle.slice(0, 180) : undefined,
          summary: summary.slice(0, 420),
          authority: String(row?.authority || 'Government Authority').slice(0, 120),
          category: normalizeCategory(String(row?.category || '')),
          implementationStatus: normalizeStatus(String(row?.implementationStatus || '')),
          publishedDate: String(row?.publishedDate || nowIso.slice(0, 10)).slice(0, 40),
          officialUrl: officialUrl || undefined,
          sourceName: String(row?.sourceName || (sourceDomain || 'Google Search Grounding')).slice(0, 120),
          sourceDomain: sourceDomain || undefined,
          verifiedByAdmin: false,
          createdAt: nowIso
        });
      }

      const syncState: GovSyncState = {
        lastSyncedAt: nowIso,
        status: 'ready',
        itemCount: normalized.length,
        lastError: null
      };

      this.memoryItems = normalized;
      this.lastMemoryState = syncState;

      if (db && this.firestoreAvailable) {
        try {
          await Promise.all([
            db.collection(CACHE_COL).doc(DOC_ID).set(
              {
                items: normalized,
                citationCount: citations.length,
                officialCitationCount: officialCitations.length,
                updatedAt: FieldValue.serverTimestamp()
              },
              { merge: true }
            ),
            db.collection(SYNC_COL).doc(DOC_ID).set(
              {
                ...syncState,
                updatedAt: FieldValue.serverTimestamp()
              },
              { merge: true }
            )
          ]);
        } catch (cacheErr: any) {
          if (isFirestorePermissionError(cacheErr)) {
            this.firestoreAvailable = false;
            console.info('[GovDiscovery] Firestore Admin cache unavailable; using in-memory cache.');
          } else {
            console.warn('[GovDiscovery] Cache write error:', cacheErr?.message || cacheErr);
          }
        }
      }

      return { items: normalized, syncState, discoveredCount: normalized.length };
    } catch (err: any) {
      const msg = err?.message || 'Discovery failed';
      console.warn('[GovDiscovery] Gemini search refresh error:', msg);
      const cached = await this.getCachedUpdates();
      const syncState: GovSyncState = {
        ...cached.syncState,
        status: 'degraded',
        lastError: msg.slice(0, 200)
      };
      this.lastMemoryState = syncState;
      if (db && this.firestoreAvailable) {
        await db.collection(SYNC_COL).doc(DOC_ID).set(
          { status: 'degraded', lastError: syncState.lastError, updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        ).catch((syncErr: any) => {
          if (isFirestorePermissionError(syncErr)) {
            this.firestoreAvailable = false;
          }
        });
      }
      return { items: cached.items, syncState, discoveredCount: 0 };
    } finally {
      this.isRefreshing = false;
    }
  }

  startScheduler(): void {
    if (this.schedulerStarted || process.env.VERCEL || process.env.NODE_ENV === 'test') return;
    this.schedulerStarted = true;
    // Periodically refresh verified government updates cache every 24h
    setInterval(() => {
      void this.refreshViaGeminiSearch().catch(() => {});
    }, CACHE_TTL_MS);
  }
}

export const governmentDiscoveryService = new GovernmentDiscoveryService();
