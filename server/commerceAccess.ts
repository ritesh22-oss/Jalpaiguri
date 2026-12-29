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
  const project = process.env.FIREBASE_PROJECT_ID?.trim() || production.projectId;
  const emulated = process.env.NODE_ENV === 'test' && Boolean(
    process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST,
  );
  return Boolean(project && project === adminServices().app.options.projectId &&
    (project === production.projectId || emulated));
}

export function demoData() {
  if (!commerceEnabled()) throw new CommerceError(404, 'Demo commerce is unavailable on this backend.');
  return adminServices().db.collection('commerceDemos').doc('catalog');
}

export async function isDemoMarketplaceEnabled(root = demoData()) {
  const config = await root.collection('settings').doc('marketplace').get();
  return config.get('demoListingsEnabled') === true;
}

function roleFor(user: DecodedIdToken): CommerceRole | null {
  if (user.firebase.sign_in_provider === 'anonymous') return null;
  if (canUseTestMode(user) || user.commerceRole === 'admin') return 'admin';
  if (user.commerceRole === 'partner') return 'partner';
  return 'customer';
}

export async function requireDemo(res: Response, role?: CommerceRole) {
  const root = demoData();
  const user = res.locals.firebaseUser as DecodedIdToken;
  const actual = roleFor(user);
  if (!actual || (role && role !== actual)) throw new CommerceError(403, 'This action requires an authorized commerce test account.');
  if (!await isDemoMarketplaceEnabled(root)) throw new CommerceError(404, 'Demo commerce is currently unavailable.');
  return { root, uid: user.uid, role: actual };
}

export function requireCommerceAdmin(res: Response) {
  const root = demoData();
  const user = res.locals.firebaseUser as DecodedIdToken;
  if (roleFor(user) !== 'admin') throw new CommerceError(403, 'Administrator permission required.');
  return { root, uid: user.uid };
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
  const root = demoData();
  const role = roleFor(res.locals.firebaseUser);
  return res.json({ role, active: await isDemoMarketplaceEnabled(root) });
}));

commerceAccessRouter.post('/session', requireFirebaseUser, commerceRoute(async (req, res) => {
  const root = demoData();
  const user = res.locals.firebaseUser as DecodedIdToken;
  const role = roleFor(user);
  if (role !== 'admin') throw new CommerceError(403, 'Administrator permission required.');
  if (typeof req.body?.active !== 'boolean') throw new CommerceError(400, 'Choose whether demo listings should be visible.');
  await root.collection('settings').doc('marketplace').set({
    demoListingsEnabled: req.body.active, updatedBy: user.uid, updatedAt: FieldValue.serverTimestamp(),
  });
  return res.json({ role, active: req.body.active });
}));
