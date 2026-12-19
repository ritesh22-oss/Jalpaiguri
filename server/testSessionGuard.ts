import { isReadOnlyApiRequest } from '../src/utils/apiOperations';
import type { RequestHandler } from 'express';
import { adminServices } from './firebaseAdmin';

export function testSessionGuard(services = adminServices): RequestHandler {
  return async (req, res, next) => {
    if (isReadOnlyApiRequest(req.method, `/api${req.path}`)) return next();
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
