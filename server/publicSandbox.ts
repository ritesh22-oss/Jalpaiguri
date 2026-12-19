import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { adminServices } from './firebaseAdmin';

/** Entering the sandbox grants no account role or production permission. */
export function createPublicSandboxRouter(services = adminServices) {
  const router = Router();
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  router.post('/session', async (req, res) => {
    if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'Boolean active required.' });
    try {
      // Guests need no Firebase credentials. Once signed in, bind a server-only
      // write lock to the verified UID so direct Firestore writes are denied too.
      const bearer = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
      if (req.headers.authorization && !bearer) return res.status(401).json({ error: 'Invalid authentication.' });
      if (bearer) {
        const { auth, db } = services();
        const user = await auth.verifyIdToken(bearer[1], true);
        await db.collection('_developerSessions').doc(user.uid).set({ active: req.body.active, source: 'public-sandbox', updatedAt: new Date() });
      }
      const secure = req.secure || (process.env.VERCEL && req.headers['x-forwarded-proto'] === 'https');
      res.setHeader('Set-Cookie', `myjpg_sandbox=${req.body.active ? '1' : ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${req.body.active ? 31536000 : 0}${secure ? '; Secure' : ''}`);
      return res.json({ success: true, active: req.body.active, bound: Boolean(bearer) });
    } catch (error) {
      if (String((error as any)?.code || '').startsWith('auth/')) return res.status(401).json({ error: 'Valid Firebase authentication required.' });
      return res.status(503).json({ error: 'Could not synchronize the sandbox write lock. Production operations remain disabled in test mode.' });
    }
  });
  router.get('/status', async (req, res) => {
    const bearer = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
    if (!bearer) return res.json({ active: /(?:^|;\s*)myjpg_sandbox=1(?:;|$)/.test(req.headers.cookie || '') });
    try {
      const { auth, db } = services();
      const user = await auth.verifyIdToken(bearer[1], true);
      const session = await db.collection('_developerSessions').doc(user.uid).get();
      return res.json({ active: session.data()?.active === true });
    } catch { return res.status(503).json({ error: 'Sandbox status is temporarily unavailable.' }); }
  });
  // This endpoint can only acknowledge isolated test actions. It never dispatches
  // notifications, writes resident records, or invokes an emergency provider.
  router.post('/records', (req, res) => {
    if (!['emergency', 'blood', 'civic', 'booking', 'notification'].includes(req.body?.type)) return res.status(400).json({ error: 'A supported sandbox action is required.' });
    return res.json({ success: true, sandbox: true, delivered: false, id: `sandbox-${randomUUID()}`, type: req.body.type });
  });
  return router;
}
