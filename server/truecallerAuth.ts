import { Router, Request, Response } from 'express';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { UserRecord } from 'firebase-admin/auth';
import { adminServices } from './firebaseAdmin';
import {
  clientIp,
  enforceRateLimit,
  isAllowedAuthOrigin,
  isValidTruecallerEndpoint,
  LimitError,
  normalizeToE164,
  parseCookies,
} from './authUtils';

export const truecallerRouter = Router();

const TX_COLLECTION = '_truecallerTransactions';
const TX_COOKIE_NAME = 'myjpg_tc_tx';
const TX_TTL_MS = 180_000;
const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function isSecureRequest(req: Request): boolean {
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') return true;
  if (req.secure) return true;
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}

function buildCookieHeader(req: Request, value: string, maxAgeSeconds: number): string {
  const parts = [
    `${TX_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/api/truecaller',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

function clearTxCookie(req: Request, res: Response) {
  res.setHeader('Set-Cookie', buildCookieHeader(req, '', 0));
}

function verifyTxCookie(req: Request, requestId: string, expectedHash: string | undefined): boolean {
  if (!expectedHash) return false;
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[TX_COOKIE_NAME];
  if (!raw) return false;
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return false;
  const cookieReqId = raw.slice(0, dotIdx);
  const txToken = raw.slice(dotIdx + 1);
  if (cookieReqId !== requestId || !txToken) return false;
  return constantTimeHexEqual(sha256Hex(txToken), expectedHash);
}

function endpoint(handler: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response) => {
    Promise.resolve(handler(req, res)).catch(error => {
      if (error instanceof LimitError) {
        res.setHeader('Retry-After', '60');
        return res.status(429).json({ error: 'Too many authentication attempts. Please wait and try again.' });
      }
      if (error instanceof HttpError) {
        return res.status(error.status).json({ error: error.message });
      }
      return res.status(503).json({ error: 'Truecaller authentication service is unavailable.' });
    });
  };
}

// Strict CORS + no-store for browser-facing endpoints (/start, /status, /cancel).
// /callback is a server-to-server webhook from Truecaller and does not send an Origin header.
truecallerRouter.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.path === '/callback') {
    if (req.method !== 'POST') return res.sendStatus(405);
    return next();
  }

  const origin = req.headers.origin;
  if (origin && !isAllowedAuthOrigin(origin)) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

truecallerRouter.post('/start', endpoint(async (req, res) => {
  if (!req.is('application/json')) return res.sendStatus(415);

  const partnerKey = (process.env.TRUECALLER_PARTNER_KEY || '').trim();
  if (!partnerKey) {
    throw new HttpError(503, 'Truecaller is not configured on this server.');
  }

  const ip = clientIp(req);
  await enforceRateLimit(`tc-start-ip:${ip}`, 20, 60 * 60_000);
  await enforceRateLimit(`tc-start-min:${ip}`, 5, 60_000);

  const requestId = randomBytes(24).toString('base64url');
  const txToken = randomBytes(32).toString('base64url');
  const now = Date.now();
  const expiresAtMs = now + TX_TTL_MS;

  const { db } = adminServices();
  await db.collection(TX_COLLECTION).doc(requestId).set({
    status: 'pending',
    txTokenHash: sha256Hex(txToken),
    createdAt: now,
    expiresAtMs,
    expiresAt: new Date(expiresAtMs),
  });

  const lang = req.body?.lang === 'bn' ? 'bn' : 'en';
  const partnerName = (process.env.TRUECALLER_PARTNER_NAME || 'MYJPG').trim();
  const privacyUrl = (process.env.TRUECALLER_PRIVACY_URL || 'https://jalpaiguri-9xup.vercel.app/privacy').trim();
  const termsUrl = (process.env.TRUECALLER_TERMS_URL || 'https://jalpaiguri-9xup.vercel.app/terms').trim();

  const params = new URLSearchParams({
    type: 'btmsheet',
    requestNonce: requestId,
    partnerKey,
    partnerName,
    lang,
    privacyUrl,
    termsUrl,
    loginPrefix: 'continue',
    loginSuffix: 'login',
    ctaPrefix: 'continuewith',
    ctaColor: '#2563EB',
    ctaTextColor: '#FFFFFF',
    btnShape: 'round',
    skipOption: 'useother',
    ttl: String(TX_TTL_MS),
  });

  res.setHeader('Set-Cookie', buildCookieHeader(req, `${requestId}.${txToken}`, Math.ceil(TX_TTL_MS / 1000)));
  return res.json({
    requestId,
    deepLinkUrl: `truecallersdk://truesdk/web_verify?${params.toString()}`,
    expiresAt: expiresAtMs,
  });
}));

async function fetchTruecallerProfile(endpointUrl: string, accessToken: string) {
  const response = await fetch(endpointUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new HttpError(502, 'Unable to verify Truecaller profile.');
  }
  return response.json() as Promise<Record<string, any>>;
}

function extractTruecallerIdentity(profile: Record<string, any>) {
  const rawPhone =
    Array.isArray(profile.phoneNumbers) && profile.phoneNumbers.length > 0
      ? profile.phoneNumbers[0]
      : profile.phoneNumber;
  const phone = normalizeToE164(rawPhone);

  const first = typeof profile.name?.first === 'string'
    ? profile.name.first.trim()
    : typeof profile.firstName === 'string'
      ? profile.firstName.trim()
      : '';
  const last = typeof profile.name?.last === 'string'
    ? profile.name.last.trim()
    : typeof profile.lastName === 'string'
      ? profile.lastName.trim()
      : '';
  const displayName = [first, last].filter(Boolean).join(' ').slice(0, 100);

  const rawEmail =
    typeof profile.onlineIdentities?.email === 'string'
      ? profile.onlineIdentities.email.trim()
      : typeof profile.email === 'string'
        ? profile.email.trim()
        : '';
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : '';

  return { phone, displayName, email };
}

async function resolveFirebaseUser(identity: { phone: string; displayName: string; email: string }): Promise<{ uid: string; isNewUser: boolean }> {
  const { auth, db } = adminServices();
  let fbUser: UserRecord | null = null;
  let isNewUser = false;

  try {
    fbUser = await auth.getUserByPhoneNumber(identity.phone);
  } catch (err: any) {
    if (err?.code !== 'auth/user-not-found') throw err;
  }

  if (!fbUser && identity.email) {
    try {
      const byEmail = await auth.getUserByEmail(identity.email);
      if (!byEmail.phoneNumber || byEmail.phoneNumber === identity.phone) {
        fbUser = await auth.updateUser(byEmail.uid, {
          phoneNumber: identity.phone,
          ...(!byEmail.displayName && identity.displayName ? { displayName: identity.displayName } : {}),
        });
      }
    } catch (err: any) {
      if (err?.code !== 'auth/user-not-found') throw err;
    }
  }

  if (!fbUser) {
    fbUser = await auth.createUser({
      phoneNumber: identity.phone,
      ...(identity.displayName ? { displayName: identity.displayName } : {}),
    });
    isNewUser = true;
  } else if (!fbUser.displayName && identity.displayName) {
    fbUser = await auth.updateUser(fbUser.uid, { displayName: identity.displayName });
  }

  const userRef = db.collection('users').doc(fbUser.uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    isNewUser = true;
    await userRef.set({
      id: fbUser.uid,
      name: identity.displayName || fbUser.displayName || '',
      phone: identity.phone,
      location: '',
      language: 'English',
      bloodGroup: 'O+',
      isBloodDonor: true,
      isVolunteer: false,
      createdAt: new Date().toISOString(),
    });
  } else {
    const existing = userSnap.data() || {};
    if (existing.phone !== identity.phone) {
      await userRef.update({ phone: identity.phone });
    }
  }

  return { uid: fbUser.uid, isNewUser };
}

truecallerRouter.post('/callback', endpoint(async (req, res) => {
  if (!req.is('application/json')) return res.sendStatus(415);
  await enforceRateLimit(`tc-cb-ip:${clientIp(req)}`, 60, 60_000);

  const requestId = req.body?.requestId;
  const accessToken = req.body?.accessToken;
  const endpointUrl = req.body?.endpoint;
  const cbStatus = typeof req.body?.status === 'string' ? req.body.status.toLowerCase() : '';

  if (typeof requestId !== 'string' || !REQUEST_ID_RE.test(requestId)) {
    throw new HttpError(400, 'Invalid request identifier.');
  }

  const { db } = adminServices();
  const txRef = db.collection(TX_COLLECTION).doc(requestId);

  if (!accessToken && !endpointUrl && (cbStatus.includes('reject') || cbStatus.includes('cancel') || cbStatus.includes('user_rejected'))) {
    await db.runTransaction(async tx => {
      const snap = await tx.get(txRef);
      if (!snap.exists) return;
      const data = snap.data()!;
      if (data.status === 'pending') {
        tx.update(txRef, { status: 'cancelled' });
      }
    });
    return res.json({ ok: true });
  }

  if (typeof accessToken !== 'string' || accessToken.length < 10 || accessToken.length > 4096) {
    throw new HttpError(400, 'Invalid Truecaller access token.');
  }
  if (!isValidTruecallerEndpoint(endpointUrl)) {
    throw new HttpError(400, 'Invalid Truecaller profile endpoint.');
  }

  // Atomically claim the pending transaction so duplicate/replayed callbacks cannot proceed.
  await db.runTransaction(async tx => {
    const snap = await tx.get(txRef);
    if (!snap.exists) {
      throw new HttpError(404, 'Authentication transaction not found.');
    }
    const data = snap.data()!;
    if (data.expiresAtMs <= Date.now()) {
      tx.update(txRef, { status: 'expired' });
      throw new HttpError(410, 'Authentication transaction expired.');
    }
    if (data.status !== 'pending') {
      throw new HttpError(409, 'Authentication transaction already processed.');
    }
    tx.update(txRef, { status: 'processing' });
  });

  try {
    const profile = await fetchTruecallerProfile(endpointUrl, accessToken);
    const identity = extractTruecallerIdentity(profile);
    const { uid, isNewUser } = await resolveFirebaseUser(identity);

    await txRef.update({
      status: 'verified',
      uid,
      isNewUser,
      verifiedAt: Date.now(),
    });
    return res.json({ ok: true });
  } catch (err) {
    await txRef.update({
      status: 'failed',
      errorMessage: 'Verification failed. Please try again.',
    }).catch(() => {});
    throw err;
  }
}));

truecallerRouter.get('/status', endpoint(async (req, res) => {
  await enforceRateLimit(`tc-status-ip:${clientIp(req)}`, 120, 60_000);

  const requestId = req.query.requestId;
  if (typeof requestId !== 'string' || !REQUEST_ID_RE.test(requestId)) {
    throw new HttpError(400, 'Invalid request identifier.');
  }

  const { auth, db } = adminServices();
  const txRef = db.collection(TX_COLLECTION).doc(requestId);
  const snap = await txRef.get();
  if (!snap.exists) {
    throw new HttpError(404, 'Authentication transaction not found.');
  }

  const data = snap.data()!;
  if (!verifyTxCookie(req, requestId, data.txTokenHash)) {
    throw new HttpError(403, 'Unauthorized transaction check.');
  }

  if (data.expiresAtMs <= Date.now() && (data.status === 'pending' || data.status === 'processing')) {
    await txRef.update({ status: 'expired' });
    clearTxCookie(req, res);
    return res.json({ status: 'expired' });
  }

  if (data.status === 'pending' || data.status === 'processing') {
    return res.json({ status: 'pending' });
  }

  if (data.status === 'verified' && typeof data.uid === 'string') {
    const claimed = await db.runTransaction(async tx => {
      const fresh = await tx.get(txRef);
      if (!fresh.exists) return null;
      const freshData = fresh.data()!;
      if (freshData.status !== 'verified') return null;
      tx.update(txRef, { status: 'consumed', consumedAt: Date.now() });
      return { uid: freshData.uid as string, isNewUser: Boolean(freshData.isNewUser) };
    });

    if (!claimed) {
      clearTxCookie(req, res);
      return res.json({ status: 'consumed' });
    }

    const customToken = await auth.createCustomToken(claimed.uid, { provider: 'truecaller' });
    clearTxCookie(req, res);
    return res.json({
      status: 'verified',
      customToken,
      isNewUser: claimed.isNewUser,
    });
  }

  clearTxCookie(req, res);
  return res.json({
    status: data.status,
    ...(data.errorMessage ? { error: data.errorMessage } : {}),
  });
}));

truecallerRouter.post('/cancel', endpoint(async (req, res) => {
  if (!req.is('application/json')) return res.sendStatus(415);
  await enforceRateLimit(`tc-cancel-ip:${clientIp(req)}`, 30, 60_000);

  const requestId = req.body?.requestId;
  if (typeof requestId !== 'string' || !REQUEST_ID_RE.test(requestId)) {
    throw new HttpError(400, 'Invalid request identifier.');
  }

  const { db } = adminServices();
  const txRef = db.collection(TX_COLLECTION).doc(requestId);
  const snap = await txRef.get();
  if (!snap.exists) {
    clearTxCookie(req, res);
    return res.json({ status: 'cancelled' });
  }

  const data = snap.data()!;
  if (!verifyTxCookie(req, requestId, data.txTokenHash)) {
    throw new HttpError(403, 'Unauthorized transaction.');
  }

  if (data.status === 'pending') {
    await txRef.update({ status: 'cancelled' });
  }
  clearTxCookie(req, res);
  return res.json({ status: 'cancelled' });
}));
