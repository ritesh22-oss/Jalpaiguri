import { Router, Request, Response } from 'express';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { adminServices } from './firebaseAdmin';
import { clientIp, enforceRateLimit, isAllowedAuthOrigin, LimitError, normalizeToE164 } from './authUtils';

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_HOURLY_PHONE_LIMIT = 5;
export const OTP_DAILY_PHONE_LIMIT = 10;
export const OTP_HOURLY_IP_LIMIT = 20;
export const OTP_DAILY_GLOBAL_LIMIT = 500;
export const CIRCUIT_BREAKER_THRESHOLD = 3;
export const CIRCUIT_BREAKER_COOLDOWN_MS = 2 * 60 * 1000;

export type OtpDeliveryProviderName = 'openwa' | 'cloud_api';

export interface OtpDeliveryResult {
  accepted: boolean;
  provider: OtpDeliveryProviderName;
  messageId?: string;
  errorCode?: string;
}

export interface OtpDeliveryProvider {
  name: OtpDeliveryProviderName;
  sendOtp(destinationE164: string, code: string, idempotencyKey: string): Promise<OtpDeliveryResult>;
}

export function isWhatsAppOtpEnabled(): boolean {
  return String(process.env.WHATSAPP_OTP_ENABLED || '').trim().toLowerCase() === 'true';
}

export function getOtpHmacSecret(): string {
  const secret = process.env.OTP_HMAC_SECRET || '';
  if (secret.length < 32) {
    throw Object.assign(new Error('OTP_HMAC_SECRET must be at least 32 characters.'), {
      code: 'config/missing-hmac-secret',
    });
  }
  return secret;
}

/** Strict Indian mobile validation (+91 followed by 6-9 and 9 digits). */
export function normalizeIndianMobile(raw: unknown): string {
  const e164 = normalizeToE164(raw as string);
  if (!/^\+91[6-9]\d{9}$/.test(e164)) {
    throw new Error('Only valid Indian (+91) mobile numbers are supported.');
  }
  return e164;
}

/** Cryptographically secure 6-digit OTP generator. */
export function generateSixDigitOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Keyed HMAC-SHA256 bound to challenge ID and destination phone number. */
export function computeOtpHash(challengeId: string, phoneE164: string, otp: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`v1:${challengeId}:${phoneE164}:${otp}`)
    .digest('hex');
}

/** Constant-time digest comparison to prevent timing side-channels. */
export function verifyOtpHashConstantTime(expectedHex: string, actualHex: string): boolean {
  try {
    const a = Buffer.from(expectedHex, 'hex');
    const b = Buffer.from(actualHex, 'hex');
    if (a.length === 0 || a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function maskPhoneNumber(phoneE164: string): string {
  if (!/^\+91\d{10}$/.test(phoneE164)) return '+91 ******';
  return `+91 ******${phoneE164.slice(-4)}`;
}

function phoneHashKey(phoneE164: string, secret: string): string {
  return createHmac('sha256', secret).update(`phone:${phoneE164}`).digest('hex');
}

/**
 * OpenWA REST provider using the documented API contract from rmyndharis/OpenWA:
 * - Header: X-API-Key
 * - Endpoint: POST /api/sessions/{sessionId}/messages/send-text
 * - Body: { chatId: "<digits>@c.us", text }
 */
export function createOpenWaProvider(fetcher: typeof fetch = fetch): OtpDeliveryProvider {
  return {
    name: 'openwa',
    async sendOtp(destinationE164: string, code: string, idempotencyKey: string): Promise<OtpDeliveryResult> {
      const baseUrl = String(process.env.OPENWA_BASE_URL || '').trim().replace(/\/+$/, '');
      const apiKey = String(process.env.OPENWA_API_KEY || '').trim();
      const sessionId = String(process.env.OPENWA_SESSION_ID || '').trim();

      if (!baseUrl || !apiKey || !sessionId) {
        return { accepted: false, provider: 'openwa', errorCode: 'gateway_not_configured' };
      }

      const digits = destinationE164.replace(/\D/g, '');
      const chatId = `${digits}@c.us`;
      const text = `Your MYJPG verification code is ${code}. It expires in 5 minutes. Do not share this code with anyone.`;
      const url = `${baseUrl}/api/sessions/${encodeURIComponent(sessionId)}/messages/send-text`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetcher(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': apiKey,
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({ chatId, text }),
          signal: controller.signal,
        });
        if (!res.ok) {
          return {
            accepted: false,
            provider: 'openwa',
            errorCode: res.status === 429 ? 'provider_rate_limited' : `provider_http_${res.status}`,
          };
        }
        const data: any = await res.json().catch(() => ({}));
        return {
          accepted: true,
          provider: 'openwa',
          messageId: typeof data?.id === 'string' ? data.id : typeof data?.messageId === 'string' ? data.messageId : undefined,
        };
      } catch (err: any) {
        return {
          accepted: false,
          provider: 'openwa',
          errorCode: err?.name === 'AbortError' ? 'gateway_timeout' : 'gateway_unreachable',
        };
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}

/** Placeholder adapter for future Official WhatsApp Cloud API migration. */
export function createCloudApiProvider(): OtpDeliveryProvider {
  return {
    name: 'cloud_api',
    async sendOtp(): Promise<OtpDeliveryResult> {
      return { accepted: false, provider: 'cloud_api', errorCode: 'cloud_api_not_configured' };
    },
  };
}

export class CircuitBreaker {
  private failures = 0;
  private openUntil = 0;

  constructor(
    private readonly threshold = CIRCUIT_BREAKER_THRESHOLD,
    private readonly cooldownMs = CIRCUIT_BREAKER_COOLDOWN_MS
  ) {}

  isOpen(now = Date.now()): boolean {
    if (this.openUntil === 0) return false;
    if (now >= this.openUntil) {
      this.openUntil = 0;
      this.failures = 0;
      return false;
    }
    return true;
  }

  recordSuccess(): void {
    this.failures = 0;
    this.openUntil = 0;
  }

  recordFailure(now = Date.now()): void {
    this.failures += 1;
    if (this.failures >= this.threshold) {
      this.openUntil = now + this.cooldownMs;
    }
  }
}

export interface WhatsAppOtpRouterOptions {
  services?: typeof adminServices;
  provider?: OtpDeliveryProvider;
  rateLimiter?: typeof enforceRateLimit;
  isEnabled?: () => boolean;
  getSecret?: () => string;
  now?: () => number;
  circuitBreaker?: CircuitBreaker;
}

export function createWhatsAppOtpRouter(options: WhatsAppOtpRouterOptions = {}) {
  const router = Router();
  const getServices = options.services || adminServices;
  const checkRateLimit = options.rateLimiter || enforceRateLimit;
  const enabledCheck = options.isEnabled || isWhatsAppOtpEnabled;
  const secretProvider = options.getSecret || getOtpHmacSecret;
  const clock = options.now || (() => Date.now());
  const breaker = options.circuitBreaker || new CircuitBreaker();

  const resolveProvider = (): OtpDeliveryProvider => {
    if (options.provider) return options.provider;
    const configured = String(process.env.WHATSAPP_OTP_PROVIDER || 'openwa').trim().toLowerCase();
    return configured === 'cloud_api' ? createCloudApiProvider() : createOpenWaProvider();
  };

  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    const origin = req.headers.origin;
    if (origin && !isAllowedAuthOrigin(origin)) {
      return res.status(403).json({ error: 'Origin not allowed.' });
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-MYJPG-Test-Mode');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    if (req.method === 'GET' && req.path === '/status') return next();
    if (req.method !== 'POST') return res.sendStatus(405);
    if (!req.is('application/json')) return res.sendStatus(415);
    next();
  });

  // Safe non-secret feature flag check for UI
  router.get('/status', (_req, res) => {
    const enabled = enabledCheck();
    const configured = Boolean(
      process.env.OPENWA_BASE_URL?.trim() &&
        process.env.OPENWA_API_KEY?.trim() &&
        process.env.OPENWA_SESSION_ID?.trim()
    );
    return res.json({
      enabled,
      available: enabled && configured && !breaker.isOpen(clock()),
      provider: String(process.env.WHATSAPP_OTP_PROVIDER || 'openwa').trim().toLowerCase(),
    });
  });

  const handleIssueOtp = async (req: Request, res: Response, isResend: boolean) => {
    if (!enabledCheck()) {
      return res.status(503).json({
        error: 'WhatsApp verification is currently disabled. Please sign in with Google or Phone SMS.',
        code: 'WHATSAPP_OTP_DISABLED',
      });
    }
    if (breaker.isOpen(clock())) {
      return res.status(503).json({
        error: 'WhatsApp verification is temporarily unavailable. Please try again shortly or use Google Sign-In.',
        code: 'GATEWAY_CIRCUIT_OPEN',
      });
    }
    if (req.body?.consent !== true) {
      return res.status(400).json({
        error: 'Please confirm consent to receive a verification code on WhatsApp.',
        code: 'CONSENT_REQUIRED',
      });
    }

    let phoneE164: string;
    try {
      phoneE164 = normalizeIndianMobile(req.body?.phone);
    } catch {
      return res.status(400).json({
        error: 'Please enter a valid 10-digit Indian (+91) mobile number.',
        code: 'INVALID_PHONE',
      });
    }

    let secret: string;
    try {
      secret = secretProvider();
    } catch {
      return res.status(503).json({
        error: 'WhatsApp verification is not configured on the server.',
        code: 'SERVER_CONFIG_ERROR',
      });
    }

    const ip = clientIp(req);
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 64);

    try {
      await checkRateLimit(`wa-ip-hr:${ip}`, OTP_HOURLY_IP_LIMIT, 60 * 60_000);
      await checkRateLimit(`wa-phone-hr:${phoneE164}`, OTP_HOURLY_PHONE_LIMIT, 60 * 60_000, OTP_RESEND_COOLDOWN_MS);
      await checkRateLimit(`wa-phone-day:${phoneE164}`, OTP_DAILY_PHONE_LIMIT, 24 * 60 * 60_000);
      await checkRateLimit('wa-global-day', OTP_DAILY_GLOBAL_LIMIT, 24 * 60 * 60_000);
      if (deviceId) {
        await checkRateLimit(`wa-dev-hr:${deviceId}`, 10, 60 * 60_000);
      }
    } catch (err) {
      if (err instanceof LimitError) {
        res.setHeader('Retry-After', '60');
        return res.status(429).json({
          error: 'Too many verification requests. Please wait 60 seconds before trying again.',
          code: 'RATE_LIMITED',
        });
      }
      return res.status(503).json({
        error: 'Verification service is temporarily unavailable.',
        code: 'RATE_LIMIT_UNAVAILABLE',
      });
    }

    const nowMs = clock();
    const challengeId = randomUUID();
    const otp = generateSixDigitOtp();
    const otpHash = computeOtpHash(challengeId, phoneE164, otp, secret);
    const phoneKey = phoneHashKey(phoneE164, secret);
    const { db } = getServices();

    // Atomically invalidate any previous active challenge for this phone number
    await db.runTransaction(async tx => {
      const pointerRef = db.collection('_whatsappOtpActive').doc(phoneKey);
      const pointerSnap = await tx.get(pointerRef);
      const prevChallengeId = pointerSnap.data()?.challengeId;
      if (prevChallengeId && typeof prevChallengeId === 'string') {
        tx.set(
          db.collection('_whatsappOtpChallenges').doc(prevChallengeId),
          { invalidated: true, invalidatedAt: nowMs },
          { merge: true }
        );
      }
      tx.set(db.collection('_whatsappOtpChallenges').doc(challengeId), {
        phoneKey,
        otpHash,
        attempts: 0,
        consumed: false,
        invalidated: false,
        isResend,
        createdAt: nowMs,
        expiresAt: nowMs + OTP_TTL_MS,
        expiresAtDate: new Date(nowMs + OTP_TTL_MS),
        provider: resolveProvider().name,
      });
      tx.set(pointerRef, {
        challengeId,
        issuedAt: nowMs,
        expiresAt: nowMs + OTP_TTL_MS,
      });
    });

    const provider = resolveProvider();
    const delivery = await provider.sendOtp(phoneE164, otp, challengeId);
    if (!delivery.accepted) {
      breaker.recordFailure(clock());
      // Invalidate undelivered challenge so it can never be guessed
      await db.collection('_whatsappOtpChallenges').doc(challengeId).set(
        { invalidated: true, deliveryFailed: true, deliveryError: delivery.errorCode || 'unknown' },
        { merge: true }
      );
      return res.status(503).json({
        error: 'Could not dispatch WhatsApp verification code. Please try Google Sign-In or retry shortly.',
        code: 'WHATSAPP_DELIVERY_FAILED',
      });
    }

    breaker.recordSuccess();
    return res.json({
      success: true,
      challengeId,
      maskedPhone: maskPhoneNumber(phoneE164),
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      resendAfterSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
      deliveryStatus: 'queued',
    });
  };

  router.post('/request-otp', (req, res) => {
    void handleIssueOtp(req, res, false);
  });

  router.post('/resend-otp', (req, res) => {
    void handleIssueOtp(req, res, true);
  });

  router.post('/verify-otp', async (req, res) => {
    if (!enabledCheck()) {
      return res.status(503).json({
        error: 'WhatsApp verification is currently disabled.',
        code: 'WHATSAPP_OTP_DISABLED',
      });
    }

    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    if (!challengeId || challengeId.length > 128 || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        error: 'Enter the 6-digit verification code sent to your WhatsApp.',
        code: 'INVALID_OTP_FORMAT',
      });
    }

    let phoneE164: string;
    try {
      phoneE164 = normalizeIndianMobile(req.body?.phone);
    } catch {
      return res.status(400).json({
        error: 'Invalid mobile number.',
        code: 'INVALID_PHONE',
      });
    }

    let secret: string;
    try {
      secret = secretProvider();
    } catch {
      return res.status(503).json({
        error: 'WhatsApp verification is not configured on the server.',
        code: 'SERVER_CONFIG_ERROR',
      });
    }

    const ip = clientIp(req);
    try {
      await checkRateLimit(`wa-verify-ip:${ip}`, 30, 15 * 60_000);
    } catch (err) {
      if (err instanceof LimitError) {
        res.setHeader('Retry-After', '60');
        return res.status(429).json({
          error: 'Too many verification attempts. Please wait and try again.',
          code: 'RATE_LIMITED',
        });
      }
      return res.status(503).json({ error: 'Verification service temporarily unavailable.' });
    }

    const { db, auth } = getServices();
    const expectedPhoneKey = phoneHashKey(phoneE164, secret);
    const nowMs = clock();

    let verificationOutcome: 'ok' | 'invalid' | 'expired' | 'locked' | 'not_found' = 'not_found';
    try {
      await db.runTransaction(async tx => {
        const ref = db.collection('_whatsappOtpChallenges').doc(challengeId);
        const snap = await tx.get(ref);
        const data = snap.data();

        if (!snap.exists || !data) {
          verificationOutcome = 'not_found';
          return;
        }
        if (data.consumed === true || data.invalidated === true || data.phoneKey !== expectedPhoneKey) {
          verificationOutcome = 'expired';
          return;
        }
        if (nowMs > Number(data.expiresAt || 0)) {
          tx.update(ref, { invalidated: true });
          verificationOutcome = 'expired';
          return;
        }
        const attempts = Number(data.attempts || 0);
        if (attempts >= OTP_MAX_ATTEMPTS) {
          tx.update(ref, { invalidated: true });
          verificationOutcome = 'locked';
          return;
        }

        const candidateHash = computeOtpHash(challengeId, phoneE164, otp, secret);
        if (!verifyOtpHashConstantTime(String(data.otpHash || ''), candidateHash)) {
          const nextAttempts = attempts + 1;
          tx.update(ref, {
            attempts: nextAttempts,
            ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { invalidated: true } : {}),
          });
          verificationOutcome = nextAttempts >= OTP_MAX_ATTEMPTS ? 'locked' : 'invalid';
          return;
        }

        // Atomic single-use consumption
        tx.update(ref, { consumed: true, consumedAt: nowMs });
        verificationOutcome = 'ok';
      });
    } catch {
      return res.status(503).json({
        error: 'Could not verify code right now. Please try again.',
        code: 'VERIFY_UNAVAILABLE',
      });
    }

    if (verificationOutcome === 'not_found' || verificationOutcome === 'expired') {
      return res.status(400).json({
        error: 'This verification code has expired or was replaced. Please request a new code.',
        code: 'OTP_EXPIRED',
      });
    }
    if (verificationOutcome === 'locked') {
      return res.status(429).json({
        error: 'Too many incorrect attempts. Please request a new WhatsApp code.',
        code: 'OTP_LOCKED',
      });
    }
    if (verificationOutcome === 'invalid') {
      return res.status(400).json({
        error: 'Incorrect verification code. Please check WhatsApp and try again.',
        code: 'OTP_INVALID',
      });
    }

    // Optional account-linking requires an already-authenticated, non-revoked Firebase ID token.
    const authHeader = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
    if (authHeader) {
      try {
        const caller = await auth.verifyIdToken(authHeader[1], true);
        let existingByPhone: any = null;
        try {
          existingByPhone = await auth.getUserByPhoneNumber(phoneE164);
        } catch (err: any) {
          if (err?.code !== 'auth/user-not-found') throw err;
        }
        if (existingByPhone && existingByPhone.uid !== caller.uid) {
          return res.status(409).json({
            error: 'This mobile number is already linked to another account.',
            code: 'PHONE_ALREADY_LINKED',
          });
        }
        await auth.updateUser(caller.uid, { phoneNumber: phoneE164 });
        await db.collection('users').doc(caller.uid).set(
          { phone: phoneE164, phoneVerified: true, updatedAt: new Date(nowMs).toISOString() },
          { merge: true }
        );
        return res.json({ success: true, linked: true, uid: caller.uid });
      } catch {
        return res.status(401).json({
          error: 'Please sign in again before linking a mobile number.',
          code: 'LINK_AUTH_REQUIRED',
        });
      }
    }

    // Standard sign-in / sign-up via verified phone number ownership.
    // Never grants admin privileges via WhatsApp OTP alone.
    try {
      let uid: string;
      let isNewUser = false;
      try {
        const existingUser = await auth.getUserByPhoneNumber(phoneE164);
        uid = existingUser.uid;
      } catch (err: any) {
        if (err?.code === 'auth/user-not-found') {
          const created = await auth.createUser({ phoneNumber: phoneE164 });
          uid = created.uid;
          isNewUser = true;
        } else {
          throw err;
        }
      }

      const customToken = await auth.createCustomToken(uid, {
        phoneVerifiedVia: 'whatsapp_otp',
      });

      return res.json({
        success: true,
        customToken,
        isNewUser,
        maskedPhone: maskPhoneNumber(phoneE164),
      });
    } catch {
      return res.status(503).json({
        error: 'Verified your code, but could not start your session. Please try again.',
        code: 'SESSION_CREATION_FAILED',
      });
    }
  });

  return router;
}

export const whatsAppOtpRouter = createWhatsAppOtpRouter();
