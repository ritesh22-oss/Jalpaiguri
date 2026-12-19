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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  if (req.path === '/dev-test-status' && req.method === 'GET') return next();
  if (req.method !== 'POST') return res.sendStatus(405);
  if (!req.is('application/json')) return res.sendStatus(415);
  next();
});

phoneAuthRouter.get('/dev-test-status', endpoint(async (req, res) => {
  await enforceRateLimit(`dev-test-ip:${clientIp(req)}`, 60, 60_000);
  if (process.env.NODE_ENV !== 'production') {
    return res.json({ authorized: true, mode: 'development' });
  }
  if (process.env.ALLOW_DEV_LOCATION_SIMULATION === 'false') {
    return res.json({ authorized: false, mode: 'disabled' });
  }
  const decoded = await verifiedBearer(req);
  const email = decoded.email_verified && decoded.email ? decoded.email.toLowerCase() : '';
  const allowedEmails = (process.env.DEV_TESTER_EMAILS || 'riteshganguly0911@gmail.com')
    .split(',')
    .map(v => v.trim().toLowerCase())
    .filter(Boolean);
  const allowedUids = (process.env.DEV_TESTER_UIDS || '')
    .split(',')
    .map(v => v.trim())
    .filter(Boolean);
  const authorized =
    decoded.admin === true ||
    (Boolean(email) && allowedEmails.includes(email)) ||
    allowedUids.includes(decoded.uid);
  return res.json({ authorized, mode: authorized ? 'authorized-developer' : 'denied' });
}));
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
    .catch(() => res.status(401).json({ error: 'Valid Firebase authentication required.' }));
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
// Old endpoints deliberately cannot create or verify application-generated codes.
phoneAuthRouter.post(['/send-otp', '/verify-otp'], (_req, res) => res.status(410).json({ error: 'Use Firebase Phone Authentication.' }));
