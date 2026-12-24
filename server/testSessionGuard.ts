import { isReadOnlyApiRequest } from '../src/utils/apiOperations';
import type { RequestHandler } from 'express';
import { adminServices } from './firebaseAdmin';

// Account-identity setup routes require a verified Firebase ID token (never anonymous)
// and only reserve the caller's own handle — they do not trigger emergency, blood, civic,
// booking, or broadcast side effects, so developer location testing must not block them.
const IDENTITY_ONLY_POST_ROUTES = new Set([
  '/api/connect/claim-username',
]);

export function testSessionGuard(services = adminServices): RequestHandler {
  return async (req, res, next) => {
    const fullPath = `/api${req.path}`;
    if (isReadOnlyApiRequest(req.method, fullPath)) return next();

    const normalizedPath = new URL(fullPath, 'https://myjpg.invalid').pathname;
    if (req.method.toUpperCase() === 'POST' && IDENTITY_ONLY_POST_ROUTES.has(normalizedPath)) {
      const bearer = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
      if (!bearer) return res.status(401).json({ error: 'Authentication is required for production operations.' });
      try {
        const { auth } = services();
        await auth.verifyIdToken(bearer[1], true);
        return next();
      } catch {
        return res.status(401).json({ error: 'Unable to verify production operation permission.' });
      }
    }

    if (req.body?.locationSource === 'simulated' || req.body?.location?.locationSource === 'simulated' || req.headers['x-myjpg-test-mode'] === 'true' || /(?:^|;\s*)myjpg_sandbox=1(?:;|$)/.test(req.headers.cookie || '')) {
      return res.status(409).json({ error: 'Public sandbox: production operations are disabled.' });
    }
    const bearer = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
    if (!bearer) return res.status(401).json({ error: 'Authentication is required for production operations.' });
    try {
      const { auth, db } = services();
      const user = await auth.verifyIdToken(bearer[1], true);
      const session = await db.collection('_developerSessions').doc(user.uid).get();
      if (session.data()?.active === true) return res.status(409).json({ error: 'Public sandbox: production operations are disabled.' });
      next();
    } catch {
      return res.status(401).json({ error: 'Unable to verify production operation permission.' });
    }
  };
}
