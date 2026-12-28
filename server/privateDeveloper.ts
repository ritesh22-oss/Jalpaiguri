import { createHash } from 'node:crypto';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminServices } from './firebaseAdmin';
import { DEVELOPER_EMAIL, isPrivatePreview, previewConfiguration } from './previewConfiguration';

const SESSION_MS = 2 * 60 * 60 * 1000;
export const GRANTS = '_privateDeveloperGrants';
type Config = ReturnType<typeof previewConfiguration>;
type Services = typeof adminServices;
type Actor = { uid: string; authTime: number };

export function pinnedDeveloper(token: DecodedIdToken, config: Pick<Config, 'project' | 'uid' | 'googleSubject'>) {
  const ids = token.firebase?.identities?.['google.com'];
  return token.aud === config.project && token.uid === config.uid &&
    token.email_verified === true && token.email?.toLowerCase() === DEVELOPER_EMAIL &&
    token.firebase?.sign_in_provider === 'google.com' && Array.isArray(ids) && ids.includes(config.googleSubject);
}

export function isFreshDeveloperAuth(actor: Actor, now = Date.now()) {
  const age = now / 1000 - actor.authTime;
  return Number.isFinite(age) && age >= -30 && age <= 300;
}

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const cookieName = (config: Config) => config.local ? 'myjpg_preview_test' : '__Host-myjpg_preview';
function findCookie(req: Request, config: Config) {
  const prefix = cookieName(config) + '=';
  return req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(prefix))?.slice(prefix.length);
}
function setCookie(res: Response, config: Config, value = '') {
  res.append('Set-Cookie', `${cookieName(config)}=${value}; Path=/; HttpOnly; SameSite=Strict${config.local ? '' : '; Secure'}; Max-Age=${value ? SESSION_MS / 1000 : 0}`);
}
const restricted = (res: Response, status = 403) => res.status(status).json({ code: 'DEVELOPER_ACCESS_RESTRICTED', error: 'Access Restricted' });

export function createPrivateDeveloper(services: Services = adminServices, getConfig = previewConfiguration, enabled = isPrivatePreview) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!enabled()) return res.status(404).json({ code: 'DEVELOPER_PREVIEW_UNAVAILABLE', error: 'Private preview is unavailable on this environment.' });
    next();
  });

  async function actor(req: Request): Promise<Actor | null> {
    const config = getConfig();
    const cookie = findCookie(req, config);
    if (!cookie) return null;
    const { auth, db, app } = services();
    if (app.options.projectId !== config.project) return null;
    let token: DecodedIdToken;
    try { token = await auth.verifySessionCookie(cookie, true); } catch { return null; }
    if (!pinnedDeveloper(token, config)) return null;
    const grant = await db.collection(GRANTS).doc(token.uid).get();
    if (grant.get('cookieHash') !== digest(cookie) || grant.get('authTime') !== token.auth_time ||
        !(grant.get('expiresAt')?.toMillis() > Date.now())) return null;
    return { uid: token.uid, authTime: token.auth_time };
  }

  const requireSession: RequestHandler = (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    void actor(req).then(result => {
      if (!result) return restricted(res, 401);
      res.locals.privateDeveloper = result;
      next();
    }).catch(() => res.status(503).json({ error: 'Private preview is temporarily unavailable.' }));
  };

  router.post('/session', async (req, res) => {
    try {
      const config = getConfig();
      if (req.get('origin') !== config.origin) return restricted(res);
      const bearer = /^Bearer ([^\s]{1,8192})$/.exec(req.get('authorization') || '');
      if (!bearer) return restricted(res, 401);
      const { auth, app, db } = services();
      if (app.options.projectId !== config.project) return restricted(res);
      let token: DecodedIdToken;
      try { token = await auth.verifyIdToken(bearer[1], true); } catch { return restricted(res, 401); }
      if (!pinnedDeveloper(token, config) || !isFreshDeveloperAuth({ uid: token.uid, authTime: token.auth_time })) return restricted(res);
      const cookie = await auth.createSessionCookie(bearer[1], { expiresIn: SESSION_MS });
      const grant = db.collection(GRANTS).doc(token.uid);
      const batch = db.batch();
      batch.set(grant, { cookieHash: digest(cookie), authTime: token.auth_time, expiresAt: Timestamp.fromMillis(Date.now() + SESSION_MS) });
      batch.create(db.collection('_privateDeveloperAudit').doc(), { actor: token.uid, action: 'sign-in', at: FieldValue.serverTimestamp() });
      await batch.commit();
      setCookie(res, config, cookie);
      return res.json({ active: true });
    } catch {
      return res.status(503).json({ error: 'Private preview is temporarily unavailable.' });
    }
  });

  router.get('/session', requireSession, (_req, res) => res.json({ active: true }));
  router.post('/logout', async (req, res) => {
    try {
      const config = getConfig();
      if (req.get('origin') !== config.origin) return restricted(res);
      const current = await actor(req);
      const cookie = findCookie(req, config);
      if (current && cookie) {
        const { db } = services();
        await db.runTransaction(async tx => {
          const grant = db.collection(GRANTS).doc(current.uid);
          if ((await tx.get(grant)).get('cookieHash') !== digest(cookie)) return;
          tx.delete(grant);
          tx.create(db.collection('_privateDeveloperAudit').doc(), { actor: current.uid, action: 'sign-out', at: FieldValue.serverTimestamp() });
        });
      }
      setCookie(res, config);
      return res.json({ active: false });
    } catch {
      return res.status(503).json({ error: 'The server could not close the private session.' });
    }
  });

  const protectApis: RequestHandler = (req, res, next) => {
    if (!enabled()) return next();
    try {
      if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== getConfig().origin) return restricted(res);
    } catch { return res.status(503).json({ error: 'Private preview is unavailable.' }); }
    return requireSession(req, res, next);
  };

  return { router, requireSession, protectApis };
}

export const privateDeveloper = createPrivateDeveloper();
