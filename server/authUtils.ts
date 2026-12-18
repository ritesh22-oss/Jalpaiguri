import { Request } from 'express';
import { createHmac } from 'node:crypto';
import { adminServices } from './firebaseAdmin';

export class LimitError extends Error {}

/** Firestore-backed sliding/fixed window rate limiter shared across auth routes. */
export async function enforceRateLimit(key: string, max: number, windowMs: number, cooldownMs = 0): Promise<void> {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('Missing rate limit configuration');
  }
  const id = createHmac('sha256', secret).update(key).digest('hex');
  const { db } = adminServices();
  await db.runTransaction(async transaction => {
    const ref = db.collection('_authRateLimits').doc(id);
    const doc = await transaction.get(ref);
    const now = Date.now();
    const old = doc.data();
    const current = old && old.resetAt > now ? old : { count: 0, resetAt: now + windowMs, lastAt: 0 };
    if (current.count >= max || now - current.lastAt < cooldownMs) {
      throw new LimitError();
    }
    transaction.set(ref, {
      count: current.count + 1,
      lastAt: now,
      resetAt: current.resetAt,
      expiresAt: new Date(current.resetAt),
    });
  });
}

/** Extract client IP, trusting Vercel's overwritten header only on Vercel. */
export function clientIp(req: Request): string {
  return process.env.VERCEL
    ? String(req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim()
    : req.ip || req.socket.remoteAddress || 'unknown';
}

/** Check whether an origin is explicitly permitted by AUTH_ALLOWED_ORIGINS. */
export function isAllowedAuthOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  const allowed = (process.env.AUTH_ALLOWED_ORIGINS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);
  return allowed.includes(origin);
}

/** Parse Cookie header into key/value map without external dependencies. */
export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

/** Normalize a verified phone number into strict E.164 format (prioritizing Indian +91). */
export function normalizeToE164(raw: string | number | undefined | null): string {
  const cleaned = String(raw ?? '').replace(/[\s()-]/g, '').trim();
  if (!cleaned) {
    throw new Error('Verified phone number missing.');
  }
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+91[6-9]\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^\+[1-9]\d{6,14}$/.test(cleaned)) {
    return cleaned;
  }
  throw new Error('Invalid phone number format.');
}

/** Validate that a Truecaller profile endpoint URL is HTTPS and belongs to truecaller.com. */
export function isValidTruecallerEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > 512) return false;
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'truecaller.com' || host.endsWith('.truecaller.com');
  } catch {
    return false;
  }
}
