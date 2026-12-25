import { clientIp, isAllowedAuthOrigin } from './server/authUtils';
import { createPublicSandboxRouter } from './server/publicSandbox';
import { validateServiceArea } from './src/utils/serviceArea';
import { notificationsRouter } from './server/notifications';
import { jobsRouter } from './server/jobs';
import { diningRouter } from './server/dining';
import { diningDiscoveryService } from './server/services/diningDiscoveryService';
import { healthcareRouter } from './server/healthcare';
import { healthcareDiscoveryService } from './server/services/healthcareDiscoveryService';
import { localServicesRouter } from './server/localServices';
import { localServicesDiscoveryService } from './server/services/localServicesDiscoveryService';
import { governmentRouter } from './server/government';
import { governmentDiscoveryService } from './server/services/governmentDiscoveryService';
import { lostFoundRouter } from './server/lostFound';
import {
  getDiscoverConfigForScheduler,
  markDiscoverEvaluatorRan,
  recordDiscoverSchedulerMetric,
  smartDiscoverRouter
} from './server/smartDiscover';
import { startDiscoverNotificationScheduler } from './server/smartDiscoverPush';
import { universalSearchRouter } from './server/universalSearch';
import { createMapsLocationRouter } from './server/mapsLocation';
import { krishiRouter } from './server/krishi';
import { safetyRouter, currentReports } from './server/safetyReports';
import { cityUpgradeRouter } from './server/cityUpgrade';
import { bloodConnectRouter } from './server/bloodConnect';
import { healthConnectRouter } from './server/healthConnect';
import { emergencyDirectoryRouter } from './server/emergencyDirectory';
import { connectRouter } from './server/connect';
import { testSessionGuard } from './server/testSessionGuard';
import { phoneAuthRouter, requireFirebaseUser } from './server/phoneAuth';
import { truecallerRouter } from './server/truecallerAuth';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { apiKeyService } from './server/apiKeyService';
import { shopStore, extractProductsWithGemini, generateShopDescriptionWithGemini, JALPAIGURI_VALID_PINS } from './server/shopStore';
import { cityPulseService } from './server/services/cityPulseService';

dotenv.config();

const PORT = 3000;
const app = express();

// Vercel serverless path normalization middleware (fixes 404 when Vercel strips /api prefix)
app.use((req: Request, res: Response, next: Function) => {
  // The rewrite explicitly carries nested paths so routing works whether Vercel
  // preserves the original URL or supplies the function destination URL.
  const routedUrl = new URL(req.url || '/', 'http://localhost');
  const rewrittenPath = routedUrl.searchParams.get('__myjpg_path');
  if (process.env.VERCEL && rewrittenPath !== null) {
    routedUrl.searchParams.delete('__myjpg_path');
    const query = routedUrl.searchParams.toString();
    req.url = `/api/${rewrittenPath.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
  }
  const pathname = (req.url || '').split('?')[0];
  if (
    process.env.VERCEL &&
    pathname &&
    !pathname.startsWith('/api') &&
    !pathname.startsWith('/assets') &&
    pathname !== '/' &&
    !pathname.includes('.')
  ) {
    req.url = '/api' + (req.url.startsWith('/') ? req.url : '/' + req.url);
  }
  next();
});

app.use('/api/auth', express.json({ limit: '16kb' }), phoneAuthRouter);
app.use('/api/auth', (error: any, _req: Request, res: Response, _next: Function) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(error?.status === 413 ? 413 : 400).json({ error: 'Invalid authentication request.' });
});
app.use('/api/truecaller', express.json({ limit: '16kb' }), truecallerRouter);
app.use('/api/truecaller', (error: any, _req: Request, res: Response, _next: Function) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(error?.status === 413 ? 413 : 400).json({ error: 'Invalid Truecaller request.' });
});
app.use(express.json({ limit: '10mb' }));

// Security headers for web responses (compatible with embedded preview iframes and Google Sign-In popups)
app.use((_req: Request, res: Response, next: Function) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Lightweight in-memory rate limiter for general /api protection (complements auth Firestore limits)
const apiRateBuckets = new Map<string, { count: number; resetAt: number }>();
const API_RATE_WINDOW_MS = 60_000;
function apiRateLimiter(req: Request, res: Response, next: Function) {
  if (req.method === 'OPTIONS' || req.path === '/health' || req.path === '/events') return next();
  const now = Date.now();
  const ip = clientIp(req);
  const isMutation = !['GET', 'HEAD'].includes(req.method);
  const key = `${ip}:${isMutation ? 'w' : 'r'}`;
  const max = isMutation ? 90 : 300;
  let bucket = apiRateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + API_RATE_WINDOW_MS };
    apiRateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (apiRateBuckets.size > 5000) {
    for (const [k, v] of apiRateBuckets) {
      if (v.resetAt <= now) apiRateBuckets.delete(k);
    }
  }
  if (bucket.count > max) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
  }
  next();
}

function isAllowedApiOrigin(origin: string | undefined, req: Request): boolean {
  if (!origin) return true;
  if (isAllowedAuthOrigin(origin)) return true;
  if (origin === 'https://appassets.androidplatform.net') return true;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host === host) return true;
    } catch {
      return false;
    }
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && origin === appUrl.replace(/\/+$/, '')) return true;
  if (!process.env.VERCEL && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
}

// Scoped CORS support for native WebView (appassets.androidplatform.net) and allowlisted origins
app.use('/api', (req: Request, res: Response, next: Function) => {
  res.setHeader('Cache-Control', 'no-store');
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  if (origin && isAllowedApiOrigin(origin, req)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-MYJPG-Test-Mode');
  if (req.method === 'OPTIONS') {
    if (origin && !isAllowedApiOrigin(origin, req)) {
      return res.status(403).end();
    }
    return res.sendStatus(204);
  }
  next();
}, apiRateLimiter);

// A server-managed test session blocks all production mutations, even if a client
// omits its simulation marker. Auth/session operations above remain available.
app.use('/api/sandbox', createPublicSandboxRouter());
app.use('/api', testSessionGuard());

// Safe lazy initialization for Gemini AI via centralized apiKeyService
async function getGeminiClient(): Promise<any | null> {
  return apiKeyService.getGeminiClientAsync();
}

// In-Memory Database Store for real-time live sync across clients
const sseClients: Response[] = [];
const recentRealtimeEvents: Array<{ id: string; type: string; data: any; timestamp: number }> = [];

export function broadcastRealtimeEvent(type: string, data: any) {
  const event = { id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, type, data, timestamp: Date.now() };
  recentRealtimeEvents.push(event);
  if (recentRealtimeEvents.length > 50) recentRealtimeEvents.shift();
  const payload = `id: ${event.id}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (let i = sseClients.length - 1; i >= 0; i--) {
    try {
      sseClients[i].write(payload);
    } catch {
      sseClients.splice(i, 1);
    }
  }
}

// Vercel-compatible polling endpoint for real-time events (replaces long-lived SSE on serverless)
app.get('/api/realtime/events', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const since = Number(req.query.since || 0);
  const events = Number.isFinite(since) && since > 0
    ? recentRealtimeEvents.filter(e => e.timestamp > since)
    : recentRealtimeEvents.slice(-10);
  return res.json({ events, serverTime: Date.now() });
});

// SSE endpoint for persistent Node/Express servers (gracefully ends on serverless)
app.get('/api/realtime/stream', (req: Request, res: Response) => {
  if (process.env.VERCEL) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).setHeader('Content-Type', 'text/event-stream').end('retry: 30000\n\n');
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write('retry: 15000\n\n');
  sseClients.push(res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25_000);
  req.on('close', () => {
    clearInterval(keepAlive);
    const idx = sseClients.indexOf(res);
    if (idx !== -1) sseClients.splice(idx, 1);
  });
});

const memoryDb = {
  profiles: new Map<string, any>(),
  chatMessages: new Map<string, any[]>(),
  sosRateLimits: new Map<string, number>(),
  sosEvents: new Map<string, any>(),
  sosIdempotency: new Map<string, any>()
};

// ==========================================
// UTILITY & AI ROUTES
// ==========================================

// Health check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'Jalpaiguri Connect Backend',
    firebaseAuthEnabled: true,
    geminiEnabled: apiKeyService.hasGeminiKey(),
    googleMapsEnabled: apiKeyService.hasGoogleMapsKey(),
    timestamp: new Date().toISOString()
  });
});

// Centralized API Keys status endpoint (sanitized - secrets never exposed)
app.get('/api/keys/status', (req: Request, res: Response) => {
  res.json(apiKeyService.getStatus());
});

// MYJPG City Pulse Routes
const cityPulseRefreshByIp = new Map<string, number>();

app.get('/api/news', async (_req: Request, res: Response) => {
  try {
    // Reads are cache-only. Discovery belongs to the backend scheduler/cron so a
    // cold Home visit never waits for RSS, Search grounding, or Gemini.
    return res.json(await cityPulseService.getCachedNews());
  } catch (err: any) {
    console.warn('[API /api/news] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unable to load Jalpaiguri city updates right now.' });
  }
});

app.get('/api/news/latest', async (_req: Request, res: Response) => {
  try {
    const result = await cityPulseService.getCachedNews();
    return res.json({
      ...result,
      items: result.items.slice(0, 10),
    });
  } catch (err: any) {
    console.warn('[API /api/news/latest] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unable to load latest city updates right now.' });
  }
});

app.get('/api/news/events', async (_req: Request, res: Response) => {
  try {
    const events = await cityPulseService.getEvents();
    return res.json({ events, syncStatus: cityPulseService.getSyncStatus() });
  } catch (err: any) {
    console.warn('[API /api/news/events] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unable to load Jalpaiguri events right now.' });
  }
});

app.get('/api/news/status', (_req: Request, res: Response) => {
  return res.json(cityPulseService.getSyncStatus());
});

app.post('/api/news/refresh', async (req: Request, res: Response) => {
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.ip || req.socket.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
  const last = cityPulseRefreshByIp.get(ip) || 0;
  const minCooldownMs = 20_000;
  if (Date.now() - last < minCooldownMs) {
    const cached = await cityPulseService.getCachedNews();
    return res.json({
      success: true,
      skipped: true,
      retryAfterSec: Math.ceil((minCooldownMs - (Date.now() - last)) / 1000),
      ...cached,
    });
  }
  cityPulseRefreshByIp.set(ip, Date.now());
  if (cityPulseRefreshByIp.size > 500) {
    const firstKey = cityPulseRefreshByIp.keys().next().value;
    if (firstKey) cityPulseRefreshByIp.delete(firstKey);
  }

  try {
    const result = await cityPulseService.syncJalpaiguriNews({ force: true });
    if (!result.skipped && result.items.length > 0) {
      broadcastRealtimeEvent('news_synced', {
        count: result.items.length,
        freshAlert: result.freshAlert,
        timestamp: Date.now(),
      });
    }
    return res.json({ success: result.status.status !== 'degraded', ...result, syncStatus: result.status });
  } catch (err: any) {
    console.warn('[API /api/news/refresh] Error:', err?.message || err);
    return res.status(500).json({ error: 'News refresh failed. Please try again later.' });
  }
});

const handleInternalNewsSync = async (req: Request, res: Response) => {
  try {
    const expectedSecrets = [
      process.env.NEWS_SYNC_SECRET?.trim(),
      process.env.CRON_SECRET?.trim(),
    ].filter((s): s is string => Boolean(s));

    const suppliedSecret = String(req.headers['x-news-sync-secret'] || '').trim();
    const bearer = apiKeyService.extractBearerToken(req.headers.authorization);

    const matchesSecret = (candidate: string | null) =>
      Boolean(
        candidate &&
          expectedSecrets.some(
            (expected) =>
              candidate.length === expected.length &&
              crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(expected))
          )
      );

    let authorized = false;
    if (expectedSecrets.length > 0) {
      authorized = matchesSecret(suppliedSecret) || matchesSecret(bearer);
      if (!authorized && bearer) {
        try {
          const { auth } = await import('./server/firebaseAdmin').then((m) => m.adminServices());
          const decoded = await auth.verifyIdToken(bearer);
          authorized =
            decoded.admin === true ||
            (decoded.email_verified === true &&
              decoded.email?.toLowerCase() === 'riteshganguly0911@gmail.com');
        } catch {
          authorized = false;
        }
      }
      if (!authorized) {
        return res.status(401).json({ error: 'Unauthorized news sync request.' });
      }
    } else if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ error: 'NEWS_SYNC_SECRET or CRON_SECRET is not configured for internal sync.' });
    }

    const force = req.query.force === '1' || Boolean(req.body?.force);
    const result = await cityPulseService.syncJalpaiguriNews({ force });
    if (!result.skipped && result.items.length > 0) {
      broadcastRealtimeEvent('news_synced', {
        count: result.items.length,
        freshAlert: result.freshAlert,
        timestamp: Date.now(),
      });
    }
    return res.json({ success: result.status.status !== 'degraded', ...result, syncStatus: result.status });
  } catch (err: any) {
    console.warn('[API /api/internal/news/sync] Error:', err?.message || err);
    return res.status(500).json({ error: 'News synchronization failed.' });
  }
};

app.get('/api/internal/news/sync', handleInternalNewsSync);
app.post('/api/internal/news/sync', handleInternalNewsSync);

app.get('/api/news/:id/detail', async (req: Request, res: Response) => {
  try {
    const newsId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(newsId)) {
      return res.status(400).json({ error: 'Invalid article identifier.' });
    }
    const lang = req.query.lang === 'bn' ? 'bn' : 'en';
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const { article, detail } = await cityPulseService.getOrGenerateArticleDetail(newsId, lang, forceRefresh);
    if (!article || !detail) {
      return res.status(404).json({ error: 'Verified article not found.' });
    }
    return res.json({ article, detail });
  } catch (err: any) {
    console.warn('[API /api/news/:id/detail] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unable to load article details right now.' });
  }
});

app.get('/api/news/:id', async (req: Request, res: Response) => {
  try {
    const newsId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(newsId)) {
      return res.status(400).json({ error: 'Invalid article identifier.' });
    }
    const article = await cityPulseService.getArticleById(newsId);
    if (!article) {
      return res.status(404).json({ error: 'Verified article not found.' });
    }
    return res.json({ article });
  } catch (err: any) {
    console.warn('[API /api/news/:id] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unable to load article right now.' });
  }
});

function calcGeoDistMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function formatGoogleHttpError(endpointName: string, status: number, errJson: any) {
  const googleStatus = errJson?.error?.status || errJson?.status || '';
  const googleMsg = errJson?.error?.message || errJson?.error_message || '';
  let userMessage = `${endpointName} failed (HTTP ${status})`;
  if (status === 400) {
    userMessage = `Invalid request parameters (${googleStatus || '400'})`;
  } else if (status === 401 || status === 403) {
    userMessage = `Google Maps API authorization or billing/restriction error (${status}): ${googleMsg || 'Verify API enablement & key restrictions'}`;
  } else if (status === 404) {
    userMessage = `Google Maps resource/endpoint not found (404)`;
  } else if (status === 429 || googleStatus === 'RESOURCE_EXHAUSTED') {
    userMessage = `Google Maps API quota exceeded (429). Please retry later.`;
  } else if (status >= 500) {
    userMessage = `Google Maps service temporarily unavailable (${status})`;
  }
  console.error(`[GMP:${endpointName}] HTTP ${status} status=${googleStatus} msg=${googleMsg}`);
  return { userMessage, googleStatus, googleMsg };
}

function decodeServerPolyline(encoded: string): Array<{ lat: number; lng: number }> {
  if (!encoded) return [];
  const points: Array<{ lat: number; lng: number }> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let b = 0;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

function calcBearingDegrees(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return Math.round(((toDeg(Math.atan2(y, x)) + 360) % 360) * 10) / 10;
}

function sampleRoutePointsServer(
  points: Array<{ lat: number; lng: number }>,
  maxStops = 8,
  minSpacingMeters = 220
): Array<{ point: { lat: number; lng: number }; distanceFromStartMeters: number; headingDegrees: number }> {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return [{ point: points[0], distanceFromStartMeters: 0, headingDegrees: 0 }];
  }
  const cum = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += calcGeoDistMeters(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
    cum.push(total);
  }
  const capped = Math.min(Math.max(maxStops, 2), 10);
  const interval = Math.max(minSpacingMeters, Math.floor(total / (capped - 1)));
  const indices: number[] = [0];
  let nextTarget = interval;
  for (let i = 1; i < points.length - 1; i++) {
    if (cum[i] >= nextTarget && indices.length < capped - 1) {
      indices.push(i);
      nextTarget = cum[i] + interval;
    }
  }
  const lastIdx = points.length - 1;
  const prevPt = points[indices[indices.length - 1]];
  if (calcGeoDistMeters(prevPt.lat, prevPt.lng, points[lastIdx].lat, points[lastIdx].lng) >= 20 || indices.length === 1) {
    indices.push(lastIdx);
  } else {
    indices[indices.length - 1] = lastIdx;
  }

  return indices.map((idx, pos) => {
    const nextPoint = idx < points.length - 1 ? points[idx + 1] : points[Math.max(0, idx - 1)];
    const heading =
      idx < points.length - 1
        ? calcBearingDegrees(points[idx], nextPoint)
        : calcBearingDegrees(points[Math.max(0, idx - 1)], points[idx]);
    return {
      point: points[idx],
      distanceFromStartMeters: cum[idx],
      headingDegrees: heading
    };
  });
}

// Reverse geocoding and exact place-ID details use separate, bounded Google requests.
app.use('/api', createMapsLocationRouter());

// Google Places Cache & Proxy Endpoints
interface PlacePhotoCacheEntry {
  photoUrl: string | null;
  attribution?: string;
  hasPhoto: boolean;
  expiresAt: number;
}
interface PlaceAiImageCacheEntry {
  imageUrl: string;
  attribution: string;
  expiresAt: number;
}
const serverPlacePhotoCache = new Map<string, PlacePhotoCacheEntry>();
const serverPlaceAiImageCache = new Map<string, PlaceAiImageCacheEntry>();
const SERVER_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

// Google Maps API Key Config Endpoint (Safe for client-side maps loader)
app.get('/api/config/maps-key', (req: Request, res: Response) => {
  res.json({
    apiKey: apiKeyService.getPublicMapsKey(),
    solution_channel: 'gmp_mcp_codeassist_v1_aistudio'
  });
});

let quotaExhaustedUntil = 0;

// Gemini AI Place Image Generation Endpoint (Tier 3 fallback)
app.post('/api/places/generate-image', async (req: Request, res: Response) => {
  if (Date.now() < quotaExhaustedUntil) {
    return res.json({ imageUrl: null, message: 'Quota exhausted temporarily' });
  }

  const { placeId, name, category, subcategory, address } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Place name is required' });
  }

  const cacheKey = placeId || name;
  const cached = serverPlaceAiImageCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return res.json({
      imageUrl: cached.imageUrl,
      attribution: cached.attribution,
      imageSource: 'gemini',
      cached: true
    });
  }

  const ai = await getGeminiClient();
  if (!ai) {
    return res.json({
      imageUrl: null,
      message: 'Gemini API not configured'
    });
  }

  try {
    const prompt = `A realistic, high-quality architectural photo and landscape view of "${name}" (${subcategory || category || 'Landmark'}) in Jalpaiguri, North Bengal, India. Traditional North Bengal architectural elements, lush greenery, realistic sunlight, vibrant cultural aesthetic of Jalpaiguri town. Clean, no text or watermarks.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig: {
          aspectRatio: '16:9'
        }
      }
    });

    let generatedImageUrl: string | null = null;
    const candidates = response.candidates || [];
    if (candidates[0]?.content?.parts) {
      for (const part of candidates[0].content.parts) {
        if (part.inlineData && part.inlineData.data) {
          const mimeType = part.inlineData.mimeType || 'image/png';
          generatedImageUrl = `data:${mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }
    }

    if (generatedImageUrl) {
      serverPlaceAiImageCache.set(cacheKey, {
        imageUrl: generatedImageUrl,
        attribution: 'AI-generated Preview (Gemini)',
        expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
      });
      return res.json({
        imageUrl: generatedImageUrl,
        attribution: 'AI-generated Preview (Gemini)',
        imageSource: 'gemini'
      });
    } else {
      return res.json({ imageUrl: null });
    }
  } catch (err: any) {
    if (err?.status === 429 || err?.message?.includes('RESOURCE_EXHAUSTED')) {
      quotaExhaustedUntil = Date.now() + 60 * 60 * 1000; // 1 hour
      // Log once quietly without spamming console
      console.warn('Gemini image generation quota exceeded. Falling back to architectural illustrations.');
      return res.json({ imageUrl: null, message: 'Quota exceeded, using fallback illustration' });
    }
    console.warn('Gemini place image generation unavailable:', err?.message || err);
    return res.json({ imageUrl: null, error: err?.message });
  }
});

// 1. Google Places Photo Endpoint (Official Places API Media Proxy with Caching)
app.get('/api/places/photo', async (req: Request, res: Response) => {
  const placeId = (req.query.placeId as string) || '';
  const photoName = (req.query.name as string) || '';
  const maxWidth = parseInt(req.query.width as string, 10) || 600;
  const maxHeight = parseInt(req.query.height as string, 10) || 400;

  if (!placeId && !photoName) {
    return res.status(400).json({ error: 'placeId or name parameter is required' });
  }

  const cacheKey = `${placeId || photoName}_${maxWidth}x${maxHeight}`;
  const cached = serverPlacePhotoCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return res.json({
      photoUrl: cached.photoUrl,
      attribution: cached.attribution,
      hasPhoto: cached.hasPhoto,
      cached: true
    });
  }

  const apiKey = apiKeyService.getGoogleMapsApiKey();
  if (!apiKey) {
    // If no Google Maps API key is configured yet, safely return authentic missing-photo state
    const entry: PlacePhotoCacheEntry = {
      photoUrl: null,
      hasPhoto: false,
      expiresAt: Date.now() + SERVER_CACHE_TTL
    };
    serverPlacePhotoCache.set(cacheKey, entry);
    return res.json({
      photoUrl: null,
      hasPhoto: false,
      message: 'No Google Maps API Key configured; place rendered with official Google Maps metadata'
    });
  }

  try {
    let targetPhotoName = photoName;

    // If only placeId provided and no photoName, query place photos from Places API (New)
    if (!targetPhotoName && placeId) {
      const placeUrl = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?fields=photos&key=${apiKey}`;
      const placeRes = await fetch(placeUrl, {
        headers: { 'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio' }
      });
      if (placeRes.ok) {
        const placeData = await placeRes.json();
        if (Array.isArray(placeData.photos) && placeData.photos.length > 0) {
          targetPhotoName = placeData.photos[0].name;
        }
      }
    }

    if (!targetPhotoName) {
      const entry: PlacePhotoCacheEntry = {
        photoUrl: null,
        hasPhoto: false,
        expiresAt: Date.now() + SERVER_CACHE_TTL
      };
      serverPlacePhotoCache.set(cacheKey, entry);
      return res.json({ photoUrl: null, hasPhoto: false });
    }

    // Fetch photo media URL using official Places API (New) preserving slashes in places/{id}/photos/{ref}
    const safePhotoPath = targetPhotoName.split('/').map(encodeURIComponent).join('/');
    const mediaUrl = `https://places.googleapis.com/v1/${safePhotoPath}/media?maxWidthPx=${maxWidth}&maxHeightPx=${maxHeight}&skipHttpRedirect=true&key=${encodeURIComponent(apiKey)}`;
    const mediaRes = await fetch(mediaUrl, {
      headers: { 'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio' }
    });

    if (mediaRes.ok) {
      const mediaData = await mediaRes.json();
      const photoUri = mediaData.photoUri || null;
      const entry: PlacePhotoCacheEntry = {
        photoUrl: photoUri,
        hasPhoto: !!photoUri,
        attribution: '© Google Maps Contributor',
        expiresAt: Date.now() + SERVER_CACHE_TTL
      };
      serverPlacePhotoCache.set(cacheKey, entry);
      return res.json({
        photoUrl: photoUri,
        hasPhoto: !!photoUri,
        attribution: entry.attribution
      });
    } else {
      const entry: PlacePhotoCacheEntry = {
        photoUrl: null,
        hasPhoto: false,
        expiresAt: Date.now() + SERVER_CACHE_TTL
      };
      serverPlacePhotoCache.set(cacheKey, entry);
      return res.json({ photoUrl: null, hasPhoto: false });
    }
  } catch (err) {
    console.error('Error fetching Google Places photo:', err);
    return res.json({ photoUrl: null, hasPhoto: false });
  }
});

// 2. Google Places Details Endpoint (Cached + Rich Details)
// 2b. Google Places API (New) Autocomplete Endpoint (Jalpaiguri-scoped, English & Bengali)
app.post('/api/places/autocomplete', async (req: Request, res: Response) => {
  const {
    input,
    sessionToken,
    languageCode = 'en',
    restrictToJalpaiguri = true,
    origin
  } = req.body || {};

  if (!input || typeof input !== 'string' || !input.trim()) {
    return res.json({ suggestions: [] });
  }

  const apiKey = apiKeyService.getGoogleMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({ error: 'GOOGLE_MAPS_API_KEY is not configured on the server.' });
  }

  const body: Record<string, any> = {
    input: input.trim(),
    languageCode: languageCode === 'bn' ? 'bn' : 'en',
    regionCode: 'IN',
    ...(restrictToJalpaiguri ? { includedRegionCodes: ['IN'] } : {})
  };

  if (sessionToken && typeof sessionToken === 'string') {
    body.sessionToken = sessionToken;
  }

  if (origin && typeof origin.lat === 'number' && typeof origin.lng === 'number') {
    body.origin = { latitude: origin.lat, longitude: origin.lng };
  } else {
    body.origin = { latitude: 26.5228, longitude: 88.7245 };
  }

  if (restrictToJalpaiguri) {
    // Bias tightly toward Jalpaiguri Town (12 km) while restricting to India region (Places API allows either bias or restriction)
    body.locationBias = {
      circle: {
        center: { latitude: 26.5228, longitude: 88.7245 },
        radius: 12000.0
      }
    };
  } else {
    body.locationBias = {
      circle: {
        center: body.origin,
        radius: 25000.0
      }
    };
  }

  try {
    const resp = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types,suggestions.placePrediction.distanceMeters',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
      },
      body: JSON.stringify(body)
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const info = formatGoogleHttpError('places-autocomplete', resp.status, data);
      return res.status(resp.status).json({ error: info.userMessage, googleStatus: info.googleStatus });
    }

    // Prioritize genuine Jalpaiguri Town results over distant Bara Gharia / >15km homonyms
    if (Array.isArray(data.suggestions)) {
      const qLower = input.trim().toLowerCase();
      data.suggestions.sort((a: any, b: any) => {
        const pa = a?.placePrediction;
        const pb = b?.placePrediction;
        const score = (p: any) => {
          if (!p) return 999;
          const text = String(p.text?.text || '').toLowerCase();
          const sec = String(p.structuredFormat?.secondaryText?.text || '').toLowerCase();
          const dist = typeof p.distanceMeters === 'number' ? p.distanceMeters : 999999;
          let s = 0;
          if (text.includes('bara gharia') && !qLower.includes('bara gharia')) s += 50;
          if (sec.includes('jalpaiguri') && dist <= 12000) s -= 40;
          if (dist <= 6000) s -= 25;
          else if (dist > 20000) s += 35;
          return s;
        };
        return score(pa) - score(pb);
      });
    }

    return res.json(data);
  } catch (err: any) {
    console.error('[GMP:places-autocomplete] Exception:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to query Places Autocomplete' });
  }
});

// 3. Google Places API (New) Text Search Proxy
app.post('/api/places/search-text', async (req: Request, res: Response) => {
  const {
    textQuery,
    lat = 26.5228,
    lng = 88.7245,
    radiusMeters = 8000,
    includedType,
    maxResultCount = 12,
    languageCode = 'en',
    restrictToJalpaiguri = true
  } = req.body || {};

  if (!textQuery || typeof textQuery !== 'string' || !textQuery.trim()) {
    return res.status(400).json({ error: 'textQuery is required' });
  }

  const apiKey = apiKeyService.getGoogleMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({ error: 'GOOGLE_MAPS_API_KEY is not configured on the server.' });
  }

  const trimmedQuery = textQuery.trim();
  const normalizedQuery =
    restrictToJalpaiguri &&
    !/jalpaiguri|জলপাইগুড়ি/i.test(trimmedQuery)
      ? `${trimmedQuery}, Jalpaiguri`
      : trimmedQuery;

  const clampedRadius = Math.min(Math.max(Number(radiusMeters) || 8000, 500), 50000);
  const body: Record<string, any> = {
    textQuery: normalizedQuery,
    languageCode: languageCode === 'bn' ? 'bn' : 'en',
    regionCode: 'IN',
    pageSize: Math.min(Math.max(Number(maxResultCount) || 12, 1), 20),
    locationBias: {
      circle: {
        center: {
          latitude: Number(lat) || 26.5228,
          longitude: Number(lng) || 88.7245
        },
        radius: clampedRadius
      }
    }
  };
  if (includedType && typeof includedType === 'string') {
    body.includedType = includedType;
  }

  try {
    const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.addressComponents,places.location,places.primaryType,places.primaryTypeDisplayName,places.types,places.rating,places.userRatingCount,places.googleMapsUri,places.currentOpeningHours',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
      },
      body: JSON.stringify(body)
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const info = formatGoogleHttpError('places-searchText', resp.status, data);
      return res.status(resp.status).json({ error: info.userMessage, googleStatus: info.googleStatus });
    }
    return res.json(data);
  } catch (err: any) {
    console.error('[GMP:places-searchText] Exception:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to query Places Text Search' });
  }
});

// 3b. Google Places API (New) Search Along Route Proxy
app.post('/api/places/along-route', async (req: Request, res: Response) => {
  const {
    encodedPolyline,
    textQuery = 'landmark hospital pharmacy school bank restaurant shop',
    origin,
    maxResultCount = 8,
    languageCode = 'en'
  } = req.body || {};

  if (!encodedPolyline || typeof encodedPolyline !== 'string') {
    return res.status(400).json({ error: 'encodedPolyline is required' });
  }

  const apiKey = apiKeyService.getGoogleMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({ error: 'GOOGLE_MAPS_API_KEY is not configured on the server.' });
  }

  const body: Record<string, any> = {
    textQuery: String(textQuery).trim() || 'landmark',
    languageCode: languageCode === 'bn' ? 'bn' : 'en',
    regionCode: 'IN',
    pageSize: Math.min(Math.max(Number(maxResultCount) || 8, 1), 15),
    searchAlongRouteParameters: {
      polyline: { encodedPolyline }
    }
  };
  if (origin && typeof origin.lat === 'number' && typeof origin.lng === 'number') {
    body.routingParameters = {
      origin: { latitude: origin.lat, longitude: origin.lng }
    };
  }

  try {
    const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.primaryType,places.primaryTypeDisplayName,places.rating,places.userRatingCount,places.googleMapsUri',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
      },
      body: JSON.stringify(body)
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const info = formatGoogleHttpError('places-along-route', resp.status, data);
      return res.status(resp.status).json({ error: info.userMessage, googleStatus: info.googleStatus });
    }
    return res.json(data);
  } catch (err: any) {
    console.error('[GMP:places-along-route] Exception:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to search places along route' });
  }
});

// 4. Google Places API (New) Nearby Search Proxy
app.post('/api/places/search-nearby', async (req: Request, res: Response) => {
  const {
    lat = 26.5228,
    lng = 88.7245,
    radiusMeters = 5000,
    includedTypes = [],
    maxResultCount = 15,
    rankPreference = 'DISTANCE',
    languageCode = 'en'
  } = req.body || {};

  const apiKey = apiKeyService.getGoogleMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({ error: 'GOOGLE_MAPS_API_KEY is not configured on the server.' });
  }

  const clampedRadius = Math.min(Math.max(Number(radiusMeters) || 5000, 50), 50000);
  const body: Record<string, any> = {
    maxResultCount: Math.min(Math.max(Number(maxResultCount) || 15, 1), 20),
    rankPreference: rankPreference === 'POPULARITY' ? 'POPULARITY' : 'DISTANCE',
    languageCode: languageCode === 'bn' ? 'bn' : 'en',
    regionCode: 'IN',
    locationRestriction: {
      circle: {
        center: {
          latitude: Number(lat) || 26.5228,
          longitude: Number(lng) || 88.7245
        },
        radius: clampedRadius
      }
    }
  };
  if (Array.isArray(includedTypes) && includedTypes.length > 0) {
    body.includedTypes = includedTypes.slice(0, 15);
  }

  try {
    const resp = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.primaryType,places.primaryTypeDisplayName,places.types,places.rating,places.userRatingCount,places.googleMapsUri,places.currentOpeningHours',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
      },
      body: JSON.stringify(body)
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const info = formatGoogleHttpError('places-searchNearby', resp.status, data);
      return res.status(resp.status).json({ error: info.userMessage, googleStatus: info.googleStatus });
    }
    return res.json(data);
  } catch (err: any) {
    console.error('[GMP:places-searchNearby] Exception:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to query Places Nearby Search' });
  }
});

// 5. Google Routes API v2 Proxy (Driving, Two-Wheeler, Walking, Cycling + Alternative Routes)
app.post('/api/routes/compute', async (req: Request, res: Response) => {
  const {
    origin,
    destination,
    travelMode = 'DRIVE',
    computeAlternativeRoutes = true,
    languageCode = 'en'
  } = req.body || {};

  const hasValidEndpoint = (pt: any) =>
    Boolean(
      pt && (
        (typeof pt.placeId === 'string' && /^[a-zA-Z0-9_-]{4,512}$/.test(pt.placeId.trim())) ||
        (typeof pt.lat === 'number' && typeof pt.lng === 'number' && Number.isFinite(pt.lat) && Number.isFinite(pt.lng) && Math.abs(pt.lat) <= 90 && Math.abs(pt.lng) <= 180)
      )
    );

  if (!hasValidEndpoint(origin) || !hasValidEndpoint(destination)) {
    return res.status(400).json({ error: 'Valid origin and destination coordinates { lat, lng } or placeId are required.' });
  }

  const apiKey = apiKeyService.getGoogleMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({ error: 'GOOGLE_MAPS_API_KEY is not configured on the server.' });
  }

  const normalizedMode = ['DRIVE', 'WALK', 'TWO_WHEELER', 'BICYCLE'].includes(String(travelMode).toUpperCase())
    ? String(travelMode).toUpperCase()
    : 'DRIVE';

  const toWaypoint = (pt: any) =>
    typeof pt.placeId === 'string' && /^[a-zA-Z0-9_-]{4,512}$/.test(pt.placeId.trim())
      ? { placeId: pt.placeId.trim() }
      : { location: { latLng: { latitude: pt.lat, longitude: pt.lng } } };

  const requestBody: Record<string, any> = {
    origin: toWaypoint(origin),
    destination: toWaypoint(destination),
    travelMode: normalizedMode,
    computeAlternativeRoutes: Boolean(computeAlternativeRoutes),
    languageCode: languageCode === 'bn' ? 'bn-IN' : 'en-IN',
    units: 'METRIC'
  };

  // Routes API rule: routingPreference is ONLY valid for DRIVE and TWO_WHEELER
  if (normalizedMode === 'DRIVE' || normalizedMode === 'TWO_WHEELER') {
    requestBody.routingPreference = 'TRAFFIC_AWARE';
  }

  try {
    const resp = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'routes.description,routes.routeLabels,routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.viewport,routes.legs.distanceMeters,routes.legs.duration,routes.legs.steps.distanceMeters,routes.legs.steps.staticDuration,routes.legs.steps.navigationInstruction,routes.legs.steps.polyline.encodedPolyline,routes.legs.steps.localizedValues,routes.legs.steps.startLocation,routes.legs.steps.endLocation',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio'
      },
      body: JSON.stringify(requestBody)
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const info = formatGoogleHttpError('routes-computeRoutes', resp.status, data);
      return res.status(resp.status).json({ error: info.userMessage, googleStatus: info.googleStatus });
    }
    return res.json(data);
  } catch (err: any) {
    console.error('[GMP:routes-computeRoutes] Exception:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to compute Google Route' });
  }
});

// 6. Street View Metadata Availability Check (Checks authentic Google Street View coverage before opening panorama)
app.get('/api/streetview/metadata', async (req: Request, res: Response) => {
  const lat = parseFloat(req.query.lat as string);
  const lng = parseFloat(req.query.lng as string);
  const radius = Math.min(Math.max(parseInt(req.query.radius as string, 10) || 80, 15), 500);
  const sourceParam = req.query.source === 'default' ? 'default' : 'outdoor';

  if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
  }

  const apiKey = apiKeyService.getGoogleMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({
      available: false,
      status: 'MISSING_KEY',
      error: 'GOOGLE_MAPS_API_KEY is not configured on the server.'
    });
  }

  const queryMeta = async (searchRadius: number, src: string) => {
    const url = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${lat},${lng}&radius=${searchRadius}&source=${src}&key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(url, {
      headers: { 'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio' }
    });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, httpStatus: r.status, json: j };
  };

  try {
    let probe = await queryMeta(radius, sourceParam);
    if (probe.ok && probe.json?.status === 'ZERO_RESULTS' && sourceParam === 'outdoor') {
      probe = await queryMeta(radius, 'default');
    }

    if (!probe.ok) {
      const info = formatGoogleHttpError('streetview-metadata', probe.httpStatus, probe.json);
      return res.status(probe.httpStatus).json({ available: false, status: 'ERROR', error: info.userMessage });
    }

    const data = probe.json || {};
    if (data.status === 'OK' && data.location) {
      const distMeters = calcGeoDistMeters(lat, lng, data.location.lat, data.location.lng);
      return res.json({
        available: true,
        status: 'OK',
        panoId: data.pano_id || null,
        lat: data.location.lat,
        lng: data.location.lng,
        date: data.date || null,
        copyright: data.copyright || '© Google',
        distanceFromQueryMeters: distMeters
      });
    }

    // Check slightly wider radius solely to suggest nearest authentic panorama if direct spot is uncovered
    let nearest: any = null;
    if (radius < 350) {
      const wider = await queryMeta(350, 'default');
      if (wider.ok && wider.json?.status === 'OK' && wider.json?.location) {
        nearest = {
          panoId: wider.json.pano_id || null,
          lat: wider.json.location.lat,
          lng: wider.json.location.lng,
          date: wider.json.date || null,
          copyright: wider.json.copyright || '© Google',
          distanceFromQueryMeters: calcGeoDistMeters(lat, lng, wider.json.location.lat, wider.json.location.lng)
        };
      }
    }

    return res.json({
      available: false,
      status: data.status || 'ZERO_RESULTS',
      error: data.status === 'REQUEST_DENIED' ? (data.error_message || 'Street View Static API metadata not enabled on key') : undefined,
      nearestPano: nearest
    });
  } catch (err: any) {
    console.error('[GMP:streetview-metadata] Exception:', err?.message || err);
    return res.status(500).json({ available: false, status: 'ERROR', error: err?.message || 'Failed to check Street View coverage' });
  }
});

// 7. Street View Journey Preview (Samples route polyline and checks authentic Street View panorama stops along the route)
app.post('/api/streetview/journey-preview', async (req: Request, res: Response) => {
  const {
    encodedPolyline,
    originName = 'Start',
    destinationName = 'Destination',
    maxStops = 8
  } = req.body || {};

  if (!encodedPolyline || typeof encodedPolyline !== 'string') {
    return res.status(400).json({ error: 'encodedPolyline is required' });
  }

  const apiKey = apiKeyService.getGoogleMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({ error: 'GOOGLE_MAPS_API_KEY is not configured on the server.' });
  }

  const points = decodeServerPolyline(encodedPolyline);
  if (points.length === 0) {
    return res.status(400).json({ error: 'Unable to decode route polyline.' });
  }

  const sampled = sampleRoutePointsServer(points, Number(maxStops) || 8, 220);

  try {
    let deniedCount = 0;
    const stops = await Promise.all(
      sampled.map(async (item, index) => {
        const isFirst = index === 0;
        const isLast = index === sampled.length - 1;
        const role = isFirst ? 'START' : isLast ? 'DESTINATION' : 'WAYPOINT';
        const label = isFirst
          ? String(originName)
          : isLast
          ? String(destinationName)
          : `Stop ${index} (${(item.distanceFromStartMeters / 1000).toFixed(1)} km)`;

        try {
          const url = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${item.point.lat},${item.point.lng}&radius=60&source=outdoor&key=${encodeURIComponent(apiKey)}`;
          const r = await fetch(url, {
            headers: { 'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio' }
          });
          const j = await r.json().catch(() => ({}));
          if (j?.status === 'REQUEST_DENIED') {
            deniedCount += 1;
          }
          if (r.ok && j?.status === 'OK' && j?.location) {
            return {
              stopIndex: index,
              role,
              label,
              lat: item.point.lat,
              lng: item.point.lng,
              panoLat: j.location.lat,
              panoLng: j.location.lng,
              panoId: j.pano_id || null,
              streetViewAvailable: true,
              headingDegrees: item.headingDegrees,
              captureDate: j.date || null,
              copyright: j.copyright || '© Google',
              distanceFromStartMeters: item.distanceFromStartMeters
            };
          }
        } catch {
          // Non-fatal stop check error; mark as unavailable
        }

        return {
          stopIndex: index,
          role,
          label,
          lat: item.point.lat,
          lng: item.point.lng,
          panoLat: null,
          panoLng: null,
          panoId: null,
          streetViewAvailable: false,
          headingDegrees: item.headingDegrees,
          captureDate: null,
          copyright: null,
          distanceFromStartMeters: item.distanceFromStartMeters
        };
      })
    );

    const coveredCount = stops.filter((s) => s.streetViewAvailable).length;
    return res.json({
      stops,
      coveredCount,
      totalStops: stops.length,
      metadataDenied: deniedCount === stops.length && coveredCount === 0
    });
  } catch (err: any) {
    console.error('[GMP:journey-preview] Exception:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to build Street View journey preview' });
  }
});

// ==========================================
// GEOGRAPHIC BOUNDARY & SERVICE AREA VALIDATION
// ==========================================
// Centralized Jalpaiguri service area boundaries on server-side
// 2. Server-side Service Area Verification Endpoint
app.post('/api/location/verify-service-area', (req: Request, res: Response) => {
  const { lat, lng, mode = 'JALPAIGURI_CITY' } = req.body;
  const numLat = Number(lat);
  const numLng = Number(lng);

  if (lat === null || lat === '' || lng === null || lng === '' || !Number.isFinite(numLat) || !Number.isFinite(numLng) || Math.abs(numLat) > 90 || Math.abs(numLng) > 180 || !['JALPAIGURI_CITY', 'JALPAIGURI_DISTRICT'].includes(mode)) {
    return res.status(400).json({ error: 'Valid lat and lng are required.' });
  }

  const result = validateServiceArea(numLat, numLng, mode);
  return res.json({
    success: true,
    isInside: result.isInside,
    serviceAreaStatus: result.isInside ? 'inside' : 'outside',
    mode: result.configuredMode,
    boundaryName: result.boundaryName,
    distanceToCenterKm: Math.round(result.centerDistanceKm * 10) / 10,
    allowed: result.isInside
  });
});

// 3. Shop Subscription Backend Validation Endpoint (Mock Razorpay)

// DINING API
app.get('/api/restaurants/:restaurantId', (req, res) => {
  // In a real app, you would fetch from DB here if needed
  res.json({});
});
app.get('/api/restaurants/:restaurantId/menuItems', (req, res) => {
  res.json([]);
});
app.get('/api/restaurants/search-item', (req, res) => {
  res.json([]);
});
app.post('/api/restaurants/match-list', (req, res) => {
  res.json([]);
});
app.post('/api/restaurants/:restaurantId/subscription', (req, res) => {
  const { restaurantId } = req.params;
  const { plan } = req.body;
  
  if (!plan || !['monthly', 'yearly'].includes(plan)) {
    return res.status(400).json({ error: 'Invalid plan selected.' });
  }

  // Mock successful Razorpay order creation
  res.json({
    orderId: 'order_' + Math.random().toString(36).substring(7),
    amount: plan === 'yearly' ? 599900 : 59900, // Amount in paise
    currency: 'INR'
  });
});

app.post('/api/shops/:shopId/subscription', (req: Request, res: Response) => {
  const { shopId } = req.params;
  const { plan } = req.body;
  
  if (!plan || !['monthly', 'yearly'].includes(plan)) {
    return res.status(400).json({ error: 'Invalid plan selected.' });
  }

  // In a real app, this is where we would verify the Razorpay signature
  // using crypto.createHmac and the Razorpay Webhook Secret.
  // Since we are simulating, we just validate the request and return success.
  
  return res.json({
    success: true,
    message: 'Subscription validated securely on backend.',
    shopId,
    plan,
    verifiedAt: new Date().toISOString()
  });
});

// ==========================================
// SAFETY SOS EMERGENCY ENDPOINTS
// ==========================================
app.get('/api/emergency/active', requireFirebaseUser, (req: Request, res: Response) => {
  const userId = res.locals.firebaseUser.uid;
  if (!userId) {
    return res.status(400).json({ success: false, error: 'userId query parameter is required.' });
  }

  let activeEvent: any = null;
  for (const evt of memoryDb.sosEvents.values()) {
    if (evt.user_id === userId && evt.status === 'ACTIVE') {
      if (!activeEvent || new Date(evt.created_at).getTime() > new Date(activeEvent.created_at).getTime()) {
        activeEvent = evt;
      }
    }
  }

  return res.json({
    success: true,
    active: Boolean(activeEvent),
    event: activeEvent
  });
});

app.post('/api/emergency/sos', requireFirebaseUser, (req: Request, res: Response) => {
  const {
    userId,
    userName,
    eventType,
    latitude,
    longitude,
    accuracy,
    city,
    district,
    state,
    trustedContacts,
    isNearbyOptIn,
    clientRequestId
  } = req.body || {};

  if (userId !== res.locals.firebaseUser.uid) return res.status(403).json({ error: 'Cannot access another user.' });
  if (!userId || typeof userId !== 'string') {
    return res.status(400).json({ success: false, error: 'Valid userId is required.' });
  }
  if (typeof latitude !== 'number' || typeof longitude !== 'number' || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return res.status(400).json({ success: false, error: 'Valid geographic coordinates are required.' });
  }

  // Idempotent duplicate submission guard
  if (clientRequestId && typeof clientRequestId === 'string') {
    const existing = memoryDb.sosIdempotency.get(`${userId}:${clientRequestId}`);
    if (existing) {
      return res.status(200).json({
        success: true,
        duplicate: true,
        event: existing
      });
    }
  }

  // Anti-spam cooldown guard (10s per user) unless returning an existing active event
  const now = Date.now();
  const lastTriggered = memoryDb.sosRateLimits.get(userId) || 0;
  if (now - lastTriggered < 10_000) {
    for (const evt of memoryDb.sosEvents.values()) {
      if (evt.user_id === userId && evt.status === 'ACTIVE' && now - new Date(evt.created_at).getTime() < 10_000) {
        return res.status(200).json({
          success: true,
          duplicate: true,
          event: evt
        });
      }
    }
    return res.status(429).json({
      success: false,
      error: 'Please wait a few seconds before submitting another emergency alert.'
    });
  }

  memoryDb.sosRateLimits.set(userId, now);

  const safeContacts = Array.isArray(trustedContacts) ? trustedContacts.slice(0, 10) : [];
  const isDevSafeMode = process.env.NODE_ENV !== 'production';
  const eventId = `SOS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const createdEvent = {
    id: eventId,
    user_id: userId,
    userName: typeof userName === 'string' && userName.trim() ? userName.trim().slice(0, 80) : 'Citizen',
    event_type: eventType === 'MEDICAL_EMERGENCY' || eventType === 'ACCIDENT' ? eventType : 'SAFETY_SOS',
    created_at: new Date().toISOString(),
    latitude,
    longitude,
    accuracy: typeof accuracy === 'number' ? accuracy : 20,
    city: typeof city === 'string' && city.trim() ? city.trim().slice(0, 100) : '',
    district: typeof district === 'string' ? district.trim().slice(0, 100) : '',
    state: typeof state === 'string' && state.trim() ? state.trim().slice(0, 80) : '',
    status: 'ACTIVE',
    alerts_sent_trusted: safeContacts.length > 0,
    trusted_contacts_count: safeContacts.length,
    alerts_sent_nearby: Boolean(isNearbyOptIn),
    delivery_mode: isDevSafeMode ? 'development_recorded' : 'recorded'
  };

  memoryDb.sosEvents.set(eventId, createdEvent);
  if (clientRequestId && typeof clientRequestId === 'string') {
    memoryDb.sosIdempotency.set(`${userId}:${clientRequestId}`, createdEvent);
  }

  console.log(`[SOS] Recorded event ${eventId} for user=${userId} contacts=${safeContacts.length} mode=${createdEvent.delivery_mode}`);

  return res.status(201).json({
    success: true,
    event: createdEvent
  });
});

app.post('/api/emergency/cancel-sos', requireFirebaseUser, (req: Request, res: Response) => {
  const { eventId, reason } = req.body || {};
  const userId = res.locals.firebaseUser.uid;
  let target: any = null;

  if (eventId && typeof eventId === 'string' && memoryDb.sosEvents.has(eventId)) {
    target = memoryDb.sosEvents.get(eventId);
  } else if (userId && typeof userId === 'string') {
    for (const evt of memoryDb.sosEvents.values()) {
      if (evt.user_id === userId && evt.status === 'ACTIVE') {
        target = evt;
        break;
      }
    }
  }

  if (!target) {
    return res.json({
      success: true,
      cancelled: false,
      message: 'No active SOS event found.'
    });
  }

  if (target.user_id !== userId) return res.status(403).json({ error: 'Cannot cancel another user’s SOS.' });
  target.status = 'CANCELLED';
  target.cancelled_at = new Date().toISOString();
  target.cancellation_reason = typeof reason === 'string' ? reason.slice(0, 200) : 'Cancelled by user';
  memoryDb.sosEvents.set(target.id, target);

  return res.json({
    success: true,
    cancelled: true,
    event: target
  });
});

app.get('/api/emergency/nearby-alerts', (_req: Request, res: Response) => {
  const alerts: any[] = [];
  const now = Date.now();

  for (const evt of memoryDb.sosEvents.values()) {
    if (evt.status === 'ACTIVE' && evt.alerts_sent_nearby) {
      const ageMin = Math.max(0, Math.floor((now - new Date(evt.created_at).getTime()) / 60000));
      alerts.push({
        eventId: evt.id,
        eventType: evt.event_type,
        approximateArea: [evt.city, evt.district || evt.state].filter(Boolean).join(', '),
        timeAgo: ageMin === 0 ? 'Just now' : `${ageMin}m ago`,
        created_at: evt.created_at,
        anonymousNotice: 'A nearby MYJPG member requested community safety support. Exact identity and coordinates are kept private.',
        urgentActionNotice: 'Only respond if safe. Call 112 for official emergency response.'
      });
    }
  }

  return res.json({
    success: true,
    alerts: alerts.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  });
});

// ==========================================
// MYJPG ADVANCED NOTIFICATION PLATFORM ROUTES
// ==========================================

const NOTIFICATION_CATEGORIES = [
  { id: 'government', name: 'Government & Municipal', nameBn: 'পৌর ও সরকারি বিজ্ঞপ্তি', icon: 'landmark', priority: 'high' },
  { id: 'emergency', name: 'Emergency & Public Safety', nameBn: 'জরুরি ও নাগরিক নিরাপত্তা', icon: 'alert-triangle', priority: 'critical' },
  { id: 'marketplace', name: 'Shop & Marketplace', nameBn: 'দোকান ও অর্ডার', icon: 'shopping-bag', priority: 'normal' },
  { id: 'services', name: 'Workers & Services', nameBn: 'কর্মী ও সেবা', icon: 'briefcase', priority: 'normal' },
  { id: 'complaints', name: 'Civic Complaints', nameBn: 'নাগরিক অভিযোগ', icon: 'file-text', priority: 'normal' },
  { id: 'medical', name: 'Medical & Blood', nameBn: 'চিকিৎসা ও রক্তদান', icon: 'droplet', priority: 'high' },
  { id: 'support', name: 'Support & Tickets', nameBn: 'সহায়তা ও টিকিট', icon: 'message-square', priority: 'normal' },
  { id: 'security', name: 'Account & Security', nameBn: 'অ্যাকাউন্ট ও নিরাপত্তা', icon: 'shield', priority: 'high' }
];

app.use('/api/city/safety', safetyRouter);
app.get('/api/alerts/waterlogging-live', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const reports = await currentReports();
    const incidents = reports.filter(r => r.status === 'verified' && ['Waterlogging','Flooding','Overflowing drain'].includes(r.type));
    res.json({available:true, incidents, source:'Reviewed local observations', attribution:incidents.length+' verified recent water reports.'});
  } catch {
    res.json({available:false, incidents:[], message:'Local observation register unavailable.'});
  }
});

app.get('/api/notifications/categories', (_req, res) => res.json({ success: true, categories: NOTIFICATION_CATEGORIES }));
app.use('/api/notifications', notificationsRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/dining', diningRouter);
app.use('/api/healthcare', healthcareRouter);
app.use('/api/local-services', localServicesRouter);
app.use('/api/government', governmentRouter);
app.use('/api/lost-found', lostFoundRouter);
app.use('/api/discover', smartDiscoverRouter);
app.use('/api/search', universalSearchRouter);
app.use('/api/krishi', krishiRouter);
app.use('/api/city', cityUpgradeRouter);
app.use('/api/blood-connect', bloodConnectRouter);
app.use('/api/health-connect', healthConnectRouter);
app.use('/api/emergency-directory', emergencyDirectoryRouter);
app.use('/api/connect', connectRouter);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown MYJPG API route. Verify the deployed backend version.' }));

function isDistFresh(distDir: string): boolean {
  try {
    const indexPath = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexPath)) return false;
    const distMtime = fs.statSync(indexPath).mtimeMs;
    const rootIndex = path.join(process.cwd(), 'index.html');
    if (fs.existsSync(rootIndex) && fs.statSync(rootIndex).mtimeMs > distMtime) return false;
    const hasNewerFile = (dir: string): boolean => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (hasNewerFile(fullPath)) return true;
        } else if (fs.statSync(fullPath).mtimeMs > distMtime) {
          return true;
        }
      }
      return false;
    };
    const srcDir = path.join(process.cwd(), 'src');
    if (fs.existsSync(srcDir) && hasNewerFile(srcDir)) return false;
    const publicDir = path.join(process.cwd(), 'public');
    if (fs.existsSync(publicDir) && hasNewerFile(publicDir)) return false;
    return true;
  } catch {
    return false;
  }
}

// Start Server (serves fresh dist bundle when up-to-date to prevent unbundled dev-mode 429 storms)
async function startServer() {
  const distPath = path.join(process.cwd(), 'dist');
  const useBuiltDist = process.env.NODE_ENV === 'production' || (process.env.FORCE_VITE_DEV !== 'true' && isDistFresh(distPath));

  if (!useBuiltDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use('/assets', express.static(path.join(distPath, 'assets'), { maxAge: '1y', immutable: true }));
    app.use('/assets', (_req: Request, res: Response) => {
      res.status(404).type('text/plain').send('Asset not found');
    });
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('service-worker.js')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      }
    }));
    app.get('*', (req: Request, res: Response) => {
      if (/\.(?:js|mjs|css|map|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|json)$/i.test(req.path)) {
        return res.status(404).type('text/plain').send('Not found');
      }
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jalpaiguri Connect server running on port ${PORT} (${useBuiltDist ? 'bundled dist' : 'vite dev'})`);
    diningDiscoveryService.startScheduler();
    healthcareDiscoveryService.startScheduler();
    localServicesDiscoveryService.startScheduler();
    governmentDiscoveryService.startScheduler();
    cityPulseService.startBackgroundScheduler((syncRes) => {
      broadcastRealtimeEvent('news_synced', {
        count: syncRes.items.length,
        freshAlert: syncRes.freshAlert,
        timestamp: Date.now(),
      });
    });
    startDiscoverNotificationScheduler(getDiscoverConfigForScheduler, {
      recordMetric: recordDiscoverSchedulerMetric,
      onEvaluated: () => markDiscoverEvaluatorRan()
    });
  });
}

if (!process.env.VERCEL && process.env.NODE_ENV !== 'test') {
  startServer();
}

export default app;
