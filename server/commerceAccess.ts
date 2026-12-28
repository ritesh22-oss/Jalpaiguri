import { Router, type Request, type Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import type { DecodedIdToken } from 'firebase-admin/auth';
import production from '../firebase-applet-config.json';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import { canUseTestMode } from './publicSandbox';

export type CommerceRole = 'admin' | 'customer' | 'partner';

export class CommerceError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function commerceEnabled() {
  const project = process.env.MYJPG_COMMERCE_STAGING_PROJECT_ID;
  return process.env.MYJPG_ENABLE_COMMERCE_DEMO === 'true' && Boolean(project) &&
    project !== production.projectId && project === process.env.FIREBASE_PROJECT_ID &&
    project === adminServices().app.options.projectId;
}

export function demoData() {
  if (!commerceEnabled()) throw new CommerceError(404, 'Commerce testing is unavailable on this backend.');
  return adminServices().db.collection('commerceDemos').doc('staging');
}

function roleFor(user: DecodedIdToken): CommerceRole | null {
  if (user.firebase.sign_in_provider === 'anonymous') return null;
  if (canUseTestMode(user) || user.commerceRole === 'admin') return 'admin';
  return user.commerceRole === 'customer' || user.commerceRole === 'partner' ? user.commerceRole : null;
}

export async function requireDemo(res: Response, role?: CommerceRole) {
  const root = demoData();
  const user = res.locals.firebaseUser as DecodedIdToken;
  const actual = roleFor(user);
  if (!actual || (role && role !== actual)) throw new CommerceError(403, 'This action requires an authorized commerce test account.');
  const session = await root.collection('sessions').doc(user.uid).get();
  if (session.get('active') !== true) throw new CommerceError(403, 'Enable Commerce Testing in your profile.');
  return { root, uid: user.uid, role: actual };
}

type Handler = (req: Request, res: Response) => Promise<unknown>;
export function commerceRoute(handler: Handler) {
  return (req: Request, res: Response) => {
    void handler(req, res).catch(error => {
      if (error instanceof CommerceError) return res.status(error.status).json({ error: error.message });
      console.error('[commerce]', req.method, req.route?.path, error?.code ?? error?.name ?? 'unknown');
      return res.status(503).json({ error: 'Commerce data is temporarily unavailable. Try again.' });
    });
  };
}

export const commerceAccessRouter = Router();
commerceAccessRouter.get('/session', requireFirebaseUser, commerceRoute(async (_req, res) => {
  const role = commerceEnabled() ? roleFor(res.locals.firebaseUser) : null;
  const session = role ? await demoData().collection('sessions').doc(res.locals.firebaseUser.uid).get() : null;
  return res.json({ role, active: session?.get('active') === true });
}));

commerceAccessRouter.post('/session', requireFirebaseUser, commerceRoute(async (req, res) => {
  const root = demoData();
  const user = res.locals.firebaseUser as DecodedIdToken;
  const role = roleFor(user);
  if (!role) throw new CommerceError(403, 'Commerce testing is restricted to authorized test accounts.');
  if (typeof req.body?.active !== 'boolean') throw new CommerceError(400, 'Choose whether to enable Commerce Testing.');
  await root.collection('sessions').doc(user.uid).set({
    active: req.body.active, role, updatedAt: FieldValue.serverTimestamp(),
  });
  return res.json({ role, active: req.body.active });
}));
