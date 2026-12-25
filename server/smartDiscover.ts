import crypto from 'node:crypto';
import { Router, Request, Response } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices, isFirestorePermissionError } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import {
  ALL_DISCOVER_CATEGORIES,
  DEFAULT_DISCOVER_CONFIG,
  DEFAULT_NOTIFICATION_POLICY,
  DiscoverCategoryId,
  DiscoverConfig,
  DiscoverCoOccurrenceMap,
  DiscoverLanguage,
  DiscoverMetricsMap,
  DiscoverSystemHealth,
  SENSITIVE_EXCLUSION_TOKENS
} from '../src/types/discover';
import { isSensitiveDiscoverToken, normalizeWeights } from '../src/utils/smartDiscoverEngine';
import { generateContextualCopy, getGeminiCopyHealth } from './smartDiscoverCopy';
import {
  evaluateAndSendRecommendationNotifications,
  isValidFcmTokenFormat,
  registerUserFcmDevice, rotateDeviceToken,
  unregisterUserFcmDevice
} from './smartDiscoverPush';
import {
  getActiveBannerBatch,
  getDiscoverImageLifecycleStatus,
  refreshBannerBatchInBackground
} from './smartDiscoverImages';

export const smartDiscoverRouter = Router();

const ALLOWED_CAT_SET = new Set<string>(ALL_DISCOVER_CATEGORIES);
const ALLOWED_LANG_SET = new Set<string>(['en', 'bn', 'banglish']);
const ALLOWED_EVENTS = new Set([
  'impression',
  'click',
  'dismiss',
  'not_interested',
  'notification_opened',
  'error'
]);

let firestoreAvailable = true;
let memoryConfig: DiscoverConfig = { ...DEFAULT_DISCOVER_CONFIG };
const memoryMetrics: DiscoverMetricsMap = {};
const memoryCoOccurrence: DiscoverCoOccurrenceMap = {};
let lastEvaluatorRunAt: string | undefined;

function createEndpointRateLimiter(windowMs: number, maxRequests: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: () => void) => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ||
      req.ip ||
      'unknown';
    const now = Date.now();
    const entry = hits.get(ip);
    if (!entry || now >= entry.resetAt) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      if (hits.size > 1500) {
        for (const [k, v] of hits) {
          if (now >= v.resetAt) hits.delete(k);
        }
      }
      return next();
    }
    if (entry.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many Smart Discover requests. Please slow down.' });
    }
    entry.count += 1;
    return next();
  };
}

const metricsRateLimiter = createEndpointRateLimiter(60_000, 60);
const copyRateLimiter = createEndpointRateLimiter(60_000, 30);

function isVerifiedAdmin(decoded?: DecodedIdToken): boolean {
  if (!decoded) return false;
  if (decoded.admin === true) return true;
  const email = (decoded.email || '').trim().toLowerCase();
  return decoded.email_verified === true && email === 'riteshganguly0911@gmail.com';
}

function sanitizeHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function sanitizeConfigInput(input: any, existing: DiscoverConfig): DiscoverConfig {
  const weights = normalizeWeights(input?.weights || existing.weights);
  const enabledCategories: DiscoverCategoryId[] = Array.isArray(input?.enabledCategories)
    ? Array.from(
        new Set<DiscoverCategoryId>(
          input.enabledCategories.filter(
            (c: unknown): c is DiscoverCategoryId =>
              typeof c === 'string' && ALLOWED_CAT_SET.has(c) && !SENSITIVE_EXCLUSION_TOKENS.has(c)
          )
        )
      )
    : existing.enabledCategories;

  const relationships: Record<DiscoverCategoryId, DiscoverCategoryId[]> = {
    ...existing.categoryRelationships
  };
  if (input?.categoryRelationships && typeof input.categoryRelationships === 'object') {
    for (const cat of ALL_DISCOVER_CATEGORIES) {
      const list = input.categoryRelationships[cat];
      if (Array.isArray(list)) {
        relationships[cat] = Array.from(
          new Set<DiscoverCategoryId>(
            list.filter(
              (t: unknown): t is DiscoverCategoryId =>
                typeof t === 'string' && ALLOWED_CAT_SET.has(t) && t !== cat
            )
          )
        ).slice(0, 5);
      }
    }
  }

  const illustrations: Partial<Record<DiscoverCategoryId, string>> = {};
  if (input?.approvedIllustrations && typeof input.approvedIllustrations === 'object') {
    for (const cat of ALL_DISCOVER_CATEGORIES) {
      const url = sanitizeHttpsUrl(input.approvedIllustrations[cat]);
      if (url) illustrations[cat] = url;
    }
  } else {
    Object.assign(illustrations, existing.approvedIllustrations);
  }

  const rawPolicy = input?.notificationPolicy || {};
  const existingPolicy = existing.notificationPolicy || DEFAULT_NOTIFICATION_POLICY;
  const notificationPolicy = {
    enabled: typeof rawPolicy.enabled === 'boolean' ? rawPolicy.enabled : existingPolicy.enabled,
    maxPerDay: Math.round(clampNum(rawPolicy.maxPerDay, 0, 3, existingPolicy.maxPerDay)),
    maxPerWeek: Math.round(clampNum(rawPolicy.maxPerWeek, 0, 14, existingPolicy.maxPerWeek)),
    minIntervalHours: Math.round(clampNum(rawPolicy.minIntervalHours, 4, 48, existingPolicy.minIntervalHours)),
    quietHoursStart: Math.round(clampNum(rawPolicy.quietHoursStart, 0, 23, existingPolicy.quietHoursStart)),
    quietHoursEnd: Math.round(clampNum(rawPolicy.quietHoursEnd, 0, 23, existingPolicy.quietHoursEnd)),
    minConfidenceForPush: Number(
      clampNum(rawPolicy.minConfidenceForPush, 0.4, 0.95, existingPolicy.minConfidenceForPush).toFixed(2)
    )
  };

  const defaultLanguage: DiscoverLanguage =
    typeof input?.defaultLanguage === 'string' && ALLOWED_LANG_SET.has(input.defaultLanguage)
      ? (input.defaultLanguage as DiscoverLanguage)
      : existing.defaultLanguage || 'en';

  const rawSources = input?.approvedSources || {};
  const existingSources = existing.approvedSources || DEFAULT_DISCOVER_CONFIG.approvedSources;
  const approvedSources = {
    listings: typeof rawSources.listings === 'boolean' ? rawSources.listings : existingSources.listings,
    verifiedDirectories:
      typeof rawSources.verifiedDirectories === 'boolean'
        ? rawSources.verifiedDirectories
        : existingSources.verifiedDirectories,
    govAndScholarships:
      typeof rawSources.govAndScholarships === 'boolean'
        ? rawSources.govAndScholarships
        : existingSources.govAndScholarships
  };

  const rawSafety = input?.safetyRules || {};
  const existingSafety = existing.safetyRules || DEFAULT_DISCOVER_CONFIG.safetyRules;
  const safetyRules = {
    blockDiscountClaims:
      typeof rawSafety.blockDiscountClaims === 'boolean'
        ? rawSafety.blockDiscountClaims
        : existingSafety.blockDiscountClaims,
    blockSensitiveTopics:
      typeof rawSafety.blockSensitiveTopics === 'boolean'
        ? rawSafety.blockSensitiveTopics
        : existingSafety.blockSensitiveTopics,
    blockExternalUrls:
      typeof rawSafety.blockExternalUrls === 'boolean'
        ? rawSafety.blockExternalUrls
        : existingSafety.blockExternalUrls,
    maxNotificationChars: Math.round(
      clampNum(rawSafety.maxNotificationChars, 80, 160, existingSafety.maxNotificationChars || 140)
    )
  };

  return {
    enabled: typeof input?.enabled === 'boolean' ? input.enabled : existing.enabled,
    killSwitch: typeof input?.killSwitch === 'boolean' ? input.killSwitch : existing.killSwitch,
    geminiCopyEnabled:
      typeof input?.geminiCopyEnabled === 'boolean'
        ? input.geminiCopyEnabled
        : existing.geminiCopyEnabled,
    weights,
    establishedRatio: Number(clampNum(input?.establishedRatio, 0.3, 0.85, existing.establishedRatio ?? 0.65).toFixed(2)),
    relatedRatio: Number(clampNum(input?.relatedRatio, 0.05, 0.5, existing.relatedRatio ?? 0.25).toFixed(2)),
    explorationRatio: Number(clampNum(input?.explorationRatio, 0.05, 0.4, existing.explorationRatio ?? 0.1).toFixed(2)),
    minBanditFeedbackSamples: Math.round(clampNum(input?.minBanditFeedbackSamples, 20, 500, existing.minBanditFeedbackSamples ?? 40)),
    minCollaborativeCohortSize: Math.round(clampNum(input?.minCollaborativeCohortSize, 5, 100, existing.minCollaborativeCohortSize ?? 5)),
    enabledCategories: enabledCategories.length > 0 ? enabledCategories : [...ALL_DISCOVER_CATEGORIES],
    categoryRelationships: relationships,
    rotationIntervalSec: Math.round(clampNum(input?.rotationIntervalSec, 7, 10, existing.rotationIntervalSec || 8)),
    maxCards: Math.round(clampNum(input?.maxCards, 3, 10, existing.maxCards || 6)),
    maxPerCategory: Math.round(clampNum(input?.maxPerCategory, 1, 3, existing.maxPerCategory || 2)),
    refreshDebounceMs: Math.round(clampNum(input?.refreshDebounceMs, 400, 5000, existing.refreshDebounceMs || 1200)),
    defaultLanguage,
    approvedIllustrations: illustrations,
    notificationPolicy,
    approvedSources,
    safetyRules,
    updatedAt: new Date().toISOString()
  };
}

function emptyMetricBucket() {
  return {
    impressions: 0,
    clicks: 0,
    dismissals: 0,
    notInterested: 0,
    notificationsSent: 0,
    notificationsOpened: 0,
    deliveryFailures: 0,
    errors: 0
  };
}

async function loadState(): Promise<{
  config: DiscoverConfig;
  metrics: DiscoverMetricsMap;
  coOccurrence: DiscoverCoOccurrenceMap;
}> {
  if (!firestoreAvailable) {
    return { config: memoryConfig, metrics: memoryMetrics, coOccurrence: memoryCoOccurrence };
  }
  try {
    const { db } = adminServices();
    const [cfgSnap, metricsSnap, coSnap] = await Promise.all([
      db.collection('discover_config').doc('global').get(),
      db.collection('discover_metrics').get(),
      db.collection('discover_cooccurrence').get()
    ]);

    if (cfgSnap.exists) {
      memoryConfig = sanitizeConfigInput(cfgSnap.data(), DEFAULT_DISCOVER_CONFIG);
    }

    const loadedMetrics: DiscoverMetricsMap = {};
    metricsSnap.forEach((docSnap) => {
      if (!ALLOWED_CAT_SET.has(docSnap.id)) return;
      const d = docSnap.data() || {};
      loadedMetrics[docSnap.id as DiscoverCategoryId] = {
        impressions: Number(d.impressions || 0),
        clicks: Number(d.clicks || 0),
        dismissals: Number(d.dismissals || 0),
        notInterested: Number(d.notInterested || 0),
        notificationsSent: Number(d.notificationsSent || 0),
        notificationsOpened: Number(d.notificationsOpened || 0),
        deliveryFailures: Number(d.deliveryFailures || 0),
        errors: Number(d.errors || 0)
      };
    });
    Object.assign(memoryMetrics, loadedMetrics);

    const loadedCo: DiscoverCoOccurrenceMap = {};
    coSnap.forEach((docSnap) => {
      if (!ALLOWED_CAT_SET.has(docSnap.id)) return;
      const d = docSnap.data() || {};
      const row: Partial<Record<DiscoverCategoryId, number>> = {};
      for (const [k, v] of Object.entries(d)) {
        if (ALLOWED_CAT_SET.has(k) && typeof v === 'number' && v > 0) {
          row[k as DiscoverCategoryId] = v;
        }
      }
      loadedCo[docSnap.id as DiscoverCategoryId] = row;
    });
    Object.assign(memoryCoOccurrence, loadedCo);

    return { config: memoryConfig, metrics: loadedMetrics, coOccurrence: loadedCo };
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      firestoreAvailable = false;
    }
    return { config: memoryConfig, metrics: memoryMetrics, coOccurrence: memoryCoOccurrence };
  }
}

function recordMemoryMetric(category: DiscoverCategoryId, field: keyof ReturnType<typeof emptyMetricBucket>, count = 1) {
  const bucket = memoryMetrics[category] || emptyMetricBucket();
  bucket[field] += count;
  memoryMetrics[category] = bucket;
}

function buildHealth(): DiscoverSystemHealth {
  const gemini = getGeminiCopyHealth();
  return {
    geminiStatus: memoryConfig.geminiCopyEnabled ? gemini.geminiStatus : 'disabled',
    fallbackCount: gemini.fallbackCount,
    geminiGeneratedCount: gemini.geminiGeneratedCount,
    lastGeminiError: gemini.lastGeminiError,
    pushConfigured: firestoreAvailable,
    storageMode: firestoreAvailable ? 'firestore' : 'memory',
    lastEvaluatorRunAt
  };
}

// 1. Public safe config + aggregate popularity + cohort-gated co-occurrence (zero PII)
smartDiscoverRouter.get('/config', async (_req: Request, res: Response) => {
  const { config, metrics, coOccurrence } = await loadState();
  // Only expose co-occurrence pairs meeting the minimum privacy cohort size.
  const minCohort = Math.max(5, config.minCollaborativeCohortSize || 5);
  const safeCo: DiscoverCoOccurrenceMap = {};
  for (const [src, row] of Object.entries(coOccurrence) as Array<[DiscoverCategoryId, Partial<Record<DiscoverCategoryId, number>>]>) {
    const filtered: Partial<Record<DiscoverCategoryId, number>> = {};
    for (const [tgt, count] of Object.entries(row || {}) as Array<[DiscoverCategoryId, number]>) {
      if (count >= minCohort) filtered[tgt] = count;
    }
    if (Object.keys(filtered).length > 0) safeCo[src] = filtered;
  }
  return res.json({ success: true, config, metrics, coOccurrence: safeCo });
});

// 1b. Public active recommendation banner batch metadata (zero PII, honest billing/availability state)
smartDiscoverRouter.get('/batch', (_req: Request, res: Response) => {
  return res.json({
    success: true,
    batch: getActiveBannerBatch(),
    imageGeneration: getDiscoverImageLifecycleStatus()
  });
});

// 1c. Public sanitized image-generation status (never exposes keys or secrets)
smartDiscoverRouter.get('/images/status', (_req: Request, res: Response) => {
  return res.json({
    success: true,
    imageGeneration: getDiscoverImageLifecycleStatus()
  });
});

// 2. Anonymized aggregate metrics & privacy-preserving co-occurrence increments
smartDiscoverRouter.post('/metrics', metricsRateLimiter, async (req: Request, res: Response) => {
  const events = req.body?.events;
  const pairs = req.body?.pairs; // Optional anonymized [sourceCat, targetCat] co-visit pairs
  if (!Array.isArray(events) && !Array.isArray(pairs)) {
    return res.status(400).json({ error: 'Invalid metrics payload.' });
  }

  const sanitized: Array<{
    category: DiscoverCategoryId;
    event: 'impression' | 'click' | 'dismiss' | 'not_interested' | 'notification_opened' | 'error';
    count: number;
  }> = [];

  if (Array.isArray(events)) {
    for (const item of events.slice(0, 25)) {
      const cat = String(item?.category || '');
      const ev = String(item?.event || '');
      const count = Math.min(25, Math.max(1, Math.floor(Number(item?.count) || 1)));
      if (!ALLOWED_CAT_SET.has(cat) || SENSITIVE_EXCLUSION_TOKENS.has(cat)) continue;
      if (!ALLOWED_EVENTS.has(ev)) continue;
      sanitized.push({ category: cat as DiscoverCategoryId, event: ev as any, count });
    }
  }

  const sanitizedPairs: Array<[DiscoverCategoryId, DiscoverCategoryId]> = [];
  if (Array.isArray(pairs)) {
    for (const p of pairs.slice(0, 10)) {
      const a = String(p?.[0] || '');
      const b = String(p?.[1] || '');
      if (a && b && a !== b && ALLOWED_CAT_SET.has(a) && ALLOWED_CAT_SET.has(b)) {
        sanitizedPairs.push([a as DiscoverCategoryId, b as DiscoverCategoryId]);
      }
    }
  }

  const eventFieldMap = {
    impression: 'impressions',
    click: 'clicks',
    dismiss: 'dismissals',
    not_interested: 'notInterested',
    notification_opened: 'notificationsOpened',
    error: 'errors'
  } as const;

  for (const entry of sanitized) {
    recordMemoryMetric(entry.category, eventFieldMap[entry.event], entry.count);
  }
  for (const [a, b] of sanitizedPairs) {
    memoryCoOccurrence[a] = memoryCoOccurrence[a] || {};
    memoryCoOccurrence[a]![b] = (memoryCoOccurrence[a]![b] || 0) + 1;
  }

  if (firestoreAvailable && (sanitized.length > 0 || sanitizedPairs.length > 0)) {
    try {
      const { db } = adminServices();
      const batch = db.batch();
      for (const entry of sanitized) {
        const field = eventFieldMap[entry.event];
        batch.set(
          db.collection('discover_metrics').doc(entry.category),
          {
            category: entry.category,
            [field]: FieldValue.increment(entry.count),
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      }
      for (const [a, b] of sanitizedPairs) {
        batch.set(
          db.collection('discover_cooccurrence').doc(a),
          { [b]: FieldValue.increment(1) },
          { merge: true }
        );
      }
      await batch.commit();
    } catch (err) {
      if (isFirestorePermissionError(err)) firestoreAvailable = false;
    }
  }

  return res.json({ success: true, accepted: sanitized.length + sanitizedPairs.length });
});

// 3. Optional background multilingual copy enhancement (sanitized inputs, zero PII, never blocks UI)
smartDiscoverRouter.post('/copy', copyRateLimiter, async (req: Request, res: Response) => {
  const { candidateId, category, approvedListingName, generalLocality, timeBucket, verifiedAttributes, language, approvedReason, recentHeadlines } =
    req.body || {};

  if (
    typeof candidateId !== 'string' ||
    !/^[a-zA-Z0-9_-]{3,80}$/.test(candidateId) ||
    typeof category !== 'string' ||
    !ALLOWED_CAT_SET.has(category) ||
    isSensitiveDiscoverToken(category) ||
    typeof language !== 'string' ||
    !ALLOWED_LANG_SET.has(language)
  ) {
    return res.status(400).json({ error: 'Invalid copy generation request.' });
  }

  const { config } = await loadState();
  const validBucket = ['morning', 'afternoon', 'evening', 'night'].includes(timeBucket)
    ? timeBucket
    : 'evening';

  const copy = await generateContextualCopy({
    candidateId,
    category: category as DiscoverCategoryId,
    approvedListingName: typeof approvedListingName === 'string' ? approvedListingName : undefined,
    generalLocality: typeof generalLocality === 'string' ? generalLocality : 'Jalpaiguri',
    timeBucket: validBucket,
    verifiedAttributes: Array.isArray(verifiedAttributes) ? verifiedAttributes.slice(0, 4) : [],
    language: language as DiscoverLanguage,
    approvedReason: typeof approvedReason === 'string' ? approvedReason : '',
    recentHeadlines: Array.isArray(recentHeadlines) ? recentHeadlines.slice(0, 6) : [],
    geminiEnabled: config.geminiCopyEnabled && !config.killSwitch,
    safetyRules: config.safetyRules
  });

  return res.json({ success: true, copy });
});

// 4. Native Android FCM Device Token Registration (strictly authenticated owner only)
smartDiscoverRouter.post('/devices/register', requireFirebaseUser, async (req: Request, res: Response) => {
  const decoded = res.locals.firebaseUser as DecodedIdToken;
  const { token, platform, appVersion, installationKey } = req.body || {};
  if (!isValidFcmTokenFormat(token)) {
    return res.status(400).json({ error: 'Valid FCM device token is required.' });
  }
  if (platform !== "android") return res.status(400).json({ error: "Android device required." });
  try {
  if (installationKey && !/^[a-f0-9]{64}$/.test(installationKey)) return res.sendStatus(400);
    const result = await registerUserFcmDevice(decoded.uid, token, { platform, appVersion, installationKey });
  return res.json({ success: true, ...result });
  } catch { return res.status(503).json({error: "Device registration storage unavailable."}); }
});

smartDiscoverRouter.post('/devices/rotate', async (req, res) => {
  const key = String(req.headers.authorization || '').replace(/^Installation /, '');
  const {uid, token} = req.body || {};
  if (!/^[a-f0-9]{64}$/.test(key) || typeof uid !== 'string' || !uid || uid.includes('/') || !isValidFcmTokenFormat(token)) return res.sendStatus(400);
  try {
    const rotated = await rotateDeviceToken(key, uid, token);
    return res.sendStatus(rotated ? 204 : 403);
  } catch { return res.sendStatus(503); }
});

// 5. Native Android FCM Device Token Removal (logout disassociation)
smartDiscoverRouter.post('/devices/unregister', requireFirebaseUser, async (req: Request, res: Response) => {
  const decoded = res.locals.firebaseUser as DecodedIdToken;
  const { token } = req.body || {};
  if (!isValidFcmTokenFormat(token)) {
    return res.status(400).json({ error: 'Valid FCM device token is required.' });
  }
  try {
  const result = await unregisterUserFcmDevice(decoded.uid, token);
  return res.json({ success: true, ...result });
  } catch { return res.status(503).json({error: "Device registration storage unavailable."}); }
});

// 6. Protected server-side push evaluation endpoint (Cron secret or verified admin only)
const handleEvaluateNotifications = async (req: Request, res: Response) => {
  const expectedSecrets = [
    process.env.CRON_SECRET?.trim(),
    process.env.NEWS_SYNC_SECRET?.trim()
  ].filter((s): s is string => Boolean(s));

  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const suppliedHeader = String(req.headers['x-discover-secret'] || '').trim();

  const matchesSecret = (candidate: string) =>
    Boolean(
      candidate &&
        expectedSecrets.some(
          (exp) =>
            candidate.length === exp.length &&
            crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(exp))
        )
    );

  let authorized = matchesSecret(suppliedHeader) || matchesSecret(bearer);
  if (!authorized && bearer) {
    try {
      const { auth } = adminServices();
      const decoded = await auth.verifyIdToken(bearer);
      authorized = isVerifiedAdmin(decoded);
    } catch {
      authorized = false;
    }
  }
  if (!authorized) {
    return res.status(401).json({ error: 'Unauthorized notification evaluation request.' });
  }

  const { config } = await loadState();
  const dryRun = req.body?.dryRun === true || req.query?.dryRun === '1';
  const result = await evaluateAndSendRecommendationNotifications(config, {
    dryRun,
    recordMetric: (cat, ev) => recordMemoryMetric(cat, ev, 1)
  });
  lastEvaluatorRunAt = new Date().toISOString();
  return res.json({ success: true, result, evaluatedAt: lastEvaluatorRunAt });
};

smartDiscoverRouter.get('/internal/evaluate-notifications', handleEvaluateNotifications);
smartDiscoverRouter.post('/internal/evaluate-notifications', handleEvaluateNotifications);

// 7. Admin overview (strictly verified admin; aggregate analytics only — zero user profiles or FCM tokens)
smartDiscoverRouter.get('/admin/overview', requireFirebaseUser, async (_req: Request, res: Response) => {
  const decoded = res.locals.firebaseUser as DecodedIdToken | undefined;
  if (!isVerifiedAdmin(decoded)) {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  const { config, metrics } = await loadState();
  return res.json({
    success: true,
    config,
    metrics,
    health: buildHealth(),
    imageGeneration: getDiscoverImageLifecycleStatus(),
    storageMode: firestoreAvailable ? 'firestore' : 'memory'
  });
});

// 7b. Admin banner status (AI image generation disabled; uses locally bundled SVG scenes)
smartDiscoverRouter.post('/admin/batch/refresh', requireFirebaseUser, async (_req: Request, res: Response) => {
  const decoded = res.locals.firebaseUser as DecodedIdToken | undefined;
  if (!isVerifiedAdmin(decoded)) {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  const result = await refreshBannerBatchInBackground();
  return res.json({
    success: true,
    ...result
  });
});

// 8. Admin update config (strictly verified admin)
smartDiscoverRouter.put('/admin/config', requireFirebaseUser, async (req: Request, res: Response) => {
  const decoded = res.locals.firebaseUser as DecodedIdToken | undefined;
  if (!isVerifiedAdmin(decoded)) {
    return res.status(403).json({ error: 'Administrator access required.' });
  }

  const nextConfig = sanitizeConfigInput(req.body?.config || req.body, memoryConfig);
  memoryConfig = nextConfig;

  if (firestoreAvailable) {
    try {
      const { db } = adminServices();
      await db.collection('discover_config').doc('global').set(nextConfig, { merge: false });
      await db.collection('adminAuditLogs').add({
        action: 'update_smart_discover_config_v2',
        section: 'Smart Discover',
        actorUid: decoded!.uid,
        killSwitch: nextConfig.killSwitch,
        createdAt: new Date().toISOString()
      });
    } catch (err) {
      if (isFirestorePermissionError(err)) {
        firestoreAvailable = false;
      } else {
        return res.status(500).json({ error: 'Failed to save Smart Discover configuration.' });
      }
    }
  }

  return res.json({
    success: true,
    config: nextConfig,
    health: buildHealth(),
    storageMode: firestoreAvailable ? 'firestore' : 'memory'
  });
});

// 9. Emergency kill switch endpoint (strictly verified admin)
smartDiscoverRouter.post('/admin/kill-switch', requireFirebaseUser, async (req: Request, res: Response) => {
  const decoded = res.locals.firebaseUser as DecodedIdToken | undefined;
  if (!isVerifiedAdmin(decoded)) {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  await loadState();
  const killSwitch = Boolean(req.body?.killSwitch);
  memoryConfig = {
    ...memoryConfig,
    killSwitch,
    updatedAt: new Date().toISOString()
  };

  if (firestoreAvailable) {
    try {
      const { db } = adminServices();
      await db.collection('discover_config').doc('global').set({ killSwitch, updatedAt: memoryConfig.updatedAt }, { merge: true });
      await db.collection('adminAuditLogs').add({
        action: killSwitch ? 'enable_discover_kill_switch' : 'disable_discover_kill_switch',
        section: 'Smart Discover',
        actorUid: decoded!.uid,
        createdAt: new Date().toISOString()
      });
    } catch (err) {
      if (isFirestorePermissionError(err)) firestoreAvailable = false;
    }
  }

  return res.json({ success: true, config: memoryConfig, health: buildHealth() });
});

export async function getDiscoverConfigForScheduler(): Promise<DiscoverConfig> {
  const { config } = await loadState();
  return config;
}

export function recordDiscoverSchedulerMetric(
  category: DiscoverCategoryId,
  event: 'notificationsSent' | 'deliveryFailures'
) {
  recordMemoryMetric(category, event, 1);
  if (!firestoreAvailable) return;
  try {
    const { db } = adminServices();
    void db
      .collection('discover_metrics')
      .doc(category)
      .set(
        {
          category,
          [event]: FieldValue.increment(1),
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      )
      .catch(() => {});
  } catch {
    // ignore background telemetry write errors
  }
}

export function markDiscoverEvaluatorRan() {
  lastEvaluatorRunAt = new Date().toISOString();
}

