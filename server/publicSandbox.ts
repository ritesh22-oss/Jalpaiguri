import { Router } from 'express';
import { adminServices } from './firebaseAdmin';

export function canUseTestMode(user: { admin?: boolean; email_verified?: boolean; email?: string }) {
  return user.admin === true || (user.email_verified === true && user.email?.toLowerCase() === 'riteshganguly0911@gmail.com');
}
export function createPublicSandboxRouter(services = adminServices) {
  const router = Router();
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  router.post('/session', async (req, res) => {
    if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'Boolean active required.' });
    try {
      const bearer = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
      if (req.headers.authorization && !bearer) return res.status(401).json({ error: 'Invalid authentication.' });
      if (req.body.active && !bearer) return res.status(401).json({ error: 'Sign in as an administrator.' });
      if (bearer) {
        const { auth, db } = services();
        const user = await auth.verifyIdToken(bearer[1], true);
        if (req.body.active && !canUseTestMode(user)) return res.status(403).json({ error: 'Administrator permission required.' });
        const batch = db.batch();
        batch.set(db.collection('_developerSessions').doc(user.uid), { active: req.body.active, source: 'admin-test', updatedAt: new Date() });
        batch.set(db.collection('_developerAudit').doc(), { actorUid: user.uid, active: req.body.active, createdAt: new Date() });
        await batch.commit();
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
      return res.json({ active: session.data()?.active === true, authorized: canUseTestMode(user) });
    } catch { return res.status(503).json({ error: 'Sandbox status is temporarily unavailable.' }); }
  });
  return router;
}
