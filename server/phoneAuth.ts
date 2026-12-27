import { Router, Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { adminServices } from './firebaseAdmin';
import { clientIp, enforceRateLimit, isAllowedAuthOrigin, LimitError } from './authUtils';

export const phoneAuthRouter = Router();
function endpoint(handler: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response) => {
    Promise.resolve(handler(req, res)).catch(error => {
      if (error instanceof LimitError) { res.setHeader('Retry-After', '60'); return res.status(429).json({ error: 'Too many attempts. Wait before trying again.' }); }
      const code = String(error?.code || '');
      if (code.startsWith('auth/')) return res.status(401).json({ error: 'Authentication expired or invalid. Sign in again.' });
      // Never log tokens, phone numbers, private keys, or SDK error objects.
      return res.status(503).json({ error: 'Authentication service unavailable. Please try again later.' });
    });
  };
}
phoneAuthRouter.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.headers.origin;
  if (origin && !isAllowedAuthOrigin(origin)) return res.status(403).json({ error: 'Origin not allowed.' });
  if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-MYJPG-Test-Mode');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  if (req.method !== 'POST') return res.sendStatus(405);
  if (!req.is('application/json')) return res.sendStatus(415);
  next();
});

phoneAuthRouter.post('/attempt', endpoint(async (req, res) => {
  const phone = req.body?.phone;
  if (typeof phone !== 'string' || !/^\+91[6-9]\d{9}$/.test(phone)) return res.status(400).json({ error: 'A valid +91 mobile number is required.' });
  await enforceRateLimit(`send-ip:${clientIp(req)}`, 20, 60 * 60_000);
  await enforceRateLimit(`send-phone:${phone}`, 5, 60 * 60_000, 60_000);
  return res.json({ success: true });
}));
async function verifiedBearer(req: Request): Promise<DecodedIdToken> {
  const match = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
  if (!match) throw Object.assign(new Error(), { code: 'auth/missing-token' });
  return adminServices().auth.verifyIdToken(match[1], true);
}
// Reusable middleware: protected routes must derive ownership from the verified uid.
export function requireFirebaseUser(req: Request, res: Response, next: NextFunction) {
  verifiedBearer(req).then(decoded => { res.locals.firebaseUser = decoded; next(); })
    .catch(error => {
      if (error?.code === 'auth/id-token-expired') res.setHeader('X-MYJPG-Auth-Error', 'token-expired');
      return res.status(401).json({ error: 'Valid Firebase authentication required.' });
    });
}
// Reusable middleware for sensitive operations requiring recent authentication.
export function requireRecentFirebaseAuth(maxAgeSeconds = 300) {
  return (req: Request, res: Response, next: NextFunction) => {
    verifiedBearer(req).then(decoded => {
      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec - Number(decoded.auth_time || 0) > maxAgeSeconds) {
        return res.status(401).json({ error: 'Recent authentication required. Please sign in again.' });
      }
      res.locals.firebaseUser = decoded;
      next();
    }).catch(() => res.status(401).json({ error: 'Valid Firebase authentication required.' }));
  };
}
phoneAuthRouter.post('/session', endpoint(async (req, res) => {
  await enforceRateLimit(`session-ip:${clientIp(req)}`, 120, 60_000);
  const decoded = await verifiedBearer(req);
  // The Firebase SDK manages refresh tokens; APIs accept short-lived Bearer ID tokens only.
  return res.json({ uid: decoded.uid, phoneVerified: /^\+91[6-9]\d{9}$/.test(decoded.phone_number || '') });
}));
phoneAuthRouter.post('/native-exchange', endpoint(async (req, res) => {
  await enforceRateLimit(`native-ip:${clientIp(req)}`, 30, 60_000);
  const token = req.body?.idToken;
  if (typeof token !== 'string' || token.length > 8192) return res.status(400).json({ error: 'Firebase ID token required.' });
  const { auth } = adminServices();
  const decoded = await auth.verifyIdToken(token, true);
  if (decoded.firebase.sign_in_provider !== 'phone' || !/^\+91[6-9]\d{9}$/.test(decoded.phone_number || '') ||
      Date.now() / 1000 - decoded.auth_time > 300) return res.status(401).json({ error: 'Recent Indian phone authentication required.' });
  await enforceRateLimit(`native-uid:${decoded.uid}`, 10, 60_000);
  return res.json({ customToken: await auth.createCustomToken(decoded.uid) });
}));
phoneAuthRouter.post('/verify-admin', endpoint(async (req, res) => {
  await enforceRateLimit(`verify-admin-ip:${clientIp(req)}`, 60, 60_000);
  const decoded = await verifiedBearer(req);
  const email = (decoded.email || '').trim().toLowerCase();
  const isAuthorized = decoded.email_verified === true && email === 'riteshganguly0911@gmail.com';

  if (!isAuthorized) {
    return res.status(403).json({
      authorized: false,
      admin: false,
      error: 'Access Denied: Administrative authority restricted exclusively to verified municipal officers.'
    });
  }

  // Attempt to assign Firebase custom claims if not already present
  let claimsAssigned = false;
  if (decoded.admin !== true) {
    try {
      const { auth } = adminServices();
      await auth.setCustomUserClaims(decoded.uid, { admin: true });
      claimsAssigned = true;
    } catch (claimErr: any) {
      console.warn('[AUTH] setCustomUserClaims skipped or unsupported in environment:', claimErr?.message || claimErr);
    }
  }

  return res.json({
    authorized: true,
    admin: true,
    email: decoded.email,
    uid: decoded.uid,
    claimsAssigned
  });
}));

// Old endpoints deliberately cannot create or verify application-generated codes.
phoneAuthRouter.post(['/send-otp', '/verify-otp'], (_req, res) => res.status(410).json({ error: 'Use Firebase Phone Authentication.' }));
