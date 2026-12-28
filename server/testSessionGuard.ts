import { isReadOnlyApiRequest } from '../src/utils/apiOperations';
import type { RequestHandler } from 'express';
import { adminServices } from './firebaseAdmin';

// Authenticated JPG Connect identity & personal post routes require a verified, non-revoked
// Firebase ID token (never anonymous). Emergency, blood, civic, booking, and broadcast routes
// remain strictly blocked in sandbox/test mode.
function isAllowedVerifiedCommunityMutation(method: string, pathname: string): boolean {
  const m = method.toUpperCase();
  if (m === 'POST' && (pathname === '/api/connect/claim-username' || pathname === '/api/connect/posts')) {
    return true;
  }
  if ((m === 'PATCH' || m === 'DELETE') && /^\/api\/connect\/posts\/[^/]+$/.test(pathname)) {
    return true;
  }
  if (m === 'POST' && /^\/api\/connect\/posts\/[^/]+\/(removal-request|bookmark)$/.test(pathname)) {
    return true;
  }
  return false;
}

export function testSessionGuard(services = adminServices): RequestHandler {
  return async (req, res, next) => {
    const fullPath = `/api${req.path}`;
    if (isReadOnlyApiRequest(req.method, fullPath)) return next();

    const normalizedPath = new URL(fullPath, 'https://myjpg.invalid').pathname;
    // These routes authenticate and enforce test-data isolation, or verify the provider signature.
    if ((req.method === 'PATCH' && normalizedPath === '/api/earn/demo/availability') ||
        (req.method === 'POST' && /^\/api\/earn\/(opportunities\/[\w-]+\/request|withdraw(?:\/[\w-]+\/sync)?|webhooks\/razorpayx)$/.test(normalizedPath))) return next();
    if (req.method === 'POST' && /^\/api\/earn\/worker\/(sign-out|deactivate)$/.test(normalizedPath) && req.body?.demo === true) return next();
  // The dedicated handler verifies the administrator and restricts delivery to their registered device.
    if (req.method === 'POST' && normalizedPath === '/api/notifications/test') return next();
    if (isAllowedVerifiedCommunityMutation(req.method, normalizedPath)) {
      const bearer = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
      if (!bearer) return res.status(401).json({ error: 'Authentication is required for production operations.' });
      try {
        const { auth } = services();
        await auth.verifyIdToken(bearer[1], true);
        return next();
      } catch (error) {
        if ((error as { code?: string })?.code === 'auth/id-token-expired') res.setHeader('X-MYJPG-Auth-Error', 'token-expired');
        return res.status(401).json({ error: 'Unable to verify production operation permission.' });
      }
    }

    if (req.body?.locationSource === 'simulated' || req.body?.location?.locationSource === 'simulated' || req.headers['x-myjpg-test-mode'] === 'true' || /(?:^|;\s*)myjpg_sandbox=1(?:;|$)/.test(req.headers.cookie || '')) {
      return res.status(409).json({ error: 'Developer test mode: production operations are disabled.' });
    }
    const bearer = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
    if (!bearer) return res.status(401).json({ error: 'Authentication is required for production operations.' });
    try {
      const { auth, db } = services();
      const user = await auth.verifyIdToken(bearer[1], true);
      const session = await db.collection('_developerSessions').doc(user.uid).get();
      if (session.data()?.active === true) return res.status(409).json({ error: 'Developer test mode: production operations are disabled.' });
      next();
    } catch (error) {
      if ((error as { code?: string })?.code === 'auth/id-token-expired') res.setHeader('X-MYJPG-Auth-Error', 'token-expired');
      return res.status(401).json({ error: 'Unable to verify production operation permission.' });
    }
  };
}
