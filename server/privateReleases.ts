import { Router, type Request, type Response } from 'express';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices } from './firebaseAdmin';
import { isFreshDeveloperAuth, privateDeveloper } from './privateDeveloper';
import { previewConfiguration } from './previewConfiguration';
import { backendHealth } from './backendHealth';
import { COMMERCE_API_VERSION } from '../src/lib/commerceApiVersion';

const commitPattern = /^[0-9a-f]{40}$/;
const deploymentPattern = /^dpl_[A-Za-z0-9]+$/;
type Release = {
  commit: string; summary: string; frontendVersion: string; backendVersion: string; apiVersion: string;
  status: 'pending_review' | 'rejected' | 'dispatching' | 'queued' | 'publishing' | 'published' | 'failed';
  reviewer?: string; deployment?: string; previousDeployment?: string; previousCommit?: string; requestId?: string;
  rollback?: boolean;
};
export const privateReleaseRouter = Router();

class ReleaseError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
function route(handler: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response) => void handler(req, res).catch(error => {
    if (error instanceof ReleaseError) return res.status(error.status).json({ error: error.message });
    console.error('[release]', req.route?.path, error?.code ?? 'unavailable');
    return res.status(503).json({ error: 'Release service is temporarily unavailable.' });
  });
}
function configDb() {
  const config = previewConfiguration();
  const { app, db } = adminServices();
  if (app.options.projectId !== config.project) throw new ReleaseError(503, 'Release environment is unavailable.');
  return db;
}
function commit(value: unknown) {
  if (typeof value !== 'string' || !commitPattern.test(value)) throw new ReleaseError(400, 'An exact Git commit is required.');
  return value;
}
function text(value: unknown, limit: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw new ReleaseError(400, 'Release details are invalid.');
  return value.trim();
}
function requireCi(req: Request) {
  const key = process.env.MYJPG_RELEASE_CALLBACK_SECRET;
  const received = req.get('authorization');
  if (!key || key.length < 32 || !received || Buffer.byteLength(received) !== Buffer.byteLength('Bearer ' + key) ||
      !timingSafeEqual(Buffer.from(received), Buffer.from('Bearer ' + key))) throw new ReleaseError(403, 'Release runner access restricted.');
}
function requireOrigin(req: Request) {
  if (req.get('origin') !== previewConfiguration().origin) throw new ReleaseError(403, 'Access Restricted');
}
function requireFresh(res: Response) {
  if (!isFreshDeveloperAuth(res.locals.privateDeveloper)) throw new ReleaseError(403, 'Sign in again before approving, retrying or rolling back a release.');
}

privateReleaseRouter.get('/releases', privateDeveloper.requireSession, route(async (_req, res) => {
  const db = configDb();
  const [refs, history] = await Promise.all([
    db.doc('_privateReleaseState/current').get(),
    db.collection('_privateReleases').orderBy('recordedAt', 'desc').limit(25).get(),
  ]);
  return res.json({ current: refs.data() ?? {}, releases: history.docs.map(doc => doc.data()) });
}));

privateReleaseRouter.post('/ci/readiness', route(async (req, res) => {
  requireCi(req);
  configDb();
  const health = await backendHealth();
  return res.status(health.status === 'ok' ? 200 : 503).json(health);
}));

privateReleaseRouter.get('/health', privateDeveloper.requireSession, route(async (_req, res) => {
  const [staging, production] = await Promise.allSettled([
    backendHealth(),
    fetch('https://jalpaiguri-9xup.vercel.app/api/health', { redirect: 'error', signal: AbortSignal.timeout(5000) })
      .then(async response => response.ok ? response.json() : { status: 'unavailable' }),
  ]);
  return res.json({ staging: staging.status === 'fulfilled' ? staging.value : { status: 'unavailable' },
    production: production.status === 'fulfilled' ? production.value : { status: 'unavailable' } });
}));

privateReleaseRouter.post('/ci/candidates', route(async (req, res) => {
  requireCi(req);
  const db = configDb();
  const sha = commit(req.body?.commit);
  if (req.body?.apiVersion !== COMMERCE_API_VERSION || req.body?.tests !== 'passed' || req.body?.branch !== 'staging') {
    throw new ReleaseError(422, 'Candidate compatibility and staging checks must pass.');
  }
  const candidate: Release = {
    commit: sha, summary: text(req.body.summary, 2000),
    frontendVersion: text(req.body.frontendVersion, 24), backendVersion: text(req.body.backendVersion, 24),
    apiVersion: COMMERCE_API_VERSION, status: 'pending_review',
  };
  const ref = db.collection('_privateReleases').doc(sha);
  await db.runTransaction(async tx => {
    if ((await tx.get(ref)).exists) return;
    tx.create(ref, { ...candidate, tests: 'passed', recordedAt: FieldValue.serverTimestamp() });
    tx.set(db.doc('_privateReleaseState/current'), { latest: sha }, { merge: true });
  });
  return res.json({ recorded: true });
}));

privateReleaseRouter.post('/releases/:commit/decision', privateDeveloper.requireSession, route(async (req, res) => {
  requireOrigin(req);
  requireFresh(res);
  const db = configDb();
  const sha = commit(req.params.commit);
  const { action } = req.body || {};
  if (!['approve', 'reject', 'rollback'].includes(action)) throw new ReleaseError(400, 'Choose a release decision.');
  const githubToken = process.env.MYJPG_RELEASE_GITHUB_TOKEN;
  if (action !== 'reject' && (!githubToken || !process.env.MYJPG_RELEASE_CALLBACK_SECRET)) {
    throw new ReleaseError(503, 'Publishing is pending GitHub release runner configuration.');
  }
  const ref = db.collection('_privateReleases').doc(sha);
  const state = db.doc('_privateReleaseState/current');
  const uid = res.locals.privateDeveloper.uid as string;
  const requestId = randomUUID();
  const operation = await db.runTransaction(async tx => {
    const [release, latest] = await tx.getAll(ref, state);
    const data = release.data() as Release | undefined;
    if (!data) throw new ReleaseError(404, 'Release candidate was not found.');
    if (latest.get('activeRequest')) throw new ReleaseError(409, 'Another production action is in progress.');
    if (action === 'rollback') {
      if (latest.get('published') !== sha || data.status !== 'published' || !deploymentPattern.test(data.previousDeployment || '') ||
          !/^[a-f0-9]{7,40}$/.test(data.previousCommit || '')) throw new ReleaseError(409, 'A previously verified deployment is unavailable for rollback.');
    } else if (latest.get('latest') !== sha || !['pending_review', 'failed'].includes(data.status)) {
      throw new ReleaseError(409, 'Review the latest unchanged candidate before deciding.');
    }
    tx.update(ref, { status: action === 'reject' ? 'rejected' : 'dispatching', reviewer: uid, requestId, rollback: action === 'rollback' });
    tx.create(db.collection('_privateDeveloperAudit').doc(), { action, actor: uid, commit: sha, requestId, at: FieldValue.serverTimestamp() });
    if (action !== 'reject') tx.set(state, { activeRequest: requestId }, { merge: true });
    return { previousDeployment: action === 'rollback' ? data.previousDeployment : '' };
  });
  if (action === 'reject') return res.json({ status: 'rejected' });

  try {
    const github = await fetch('https://api.github.com/repos/ritesh22-oss/Jalpaiguri/actions/workflows/myjpg-controlled-release.yml/dispatches', {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${githubToken}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'main', inputs: { commit: sha, request_id: requestId, operation: action === 'rollback' ? 'rollback' : 'publish' } }),
    });
    if (!github.ok) throw new ReleaseError(502, `GitHub did not accept the workflow request (HTTP ${github.status}).`);
    await db.runTransaction(async tx => {
      const latest = await tx.get(ref);
      if (latest.get('requestId') === requestId && latest.get('status') === 'dispatching') tx.update(ref, { status: 'queued' });
    });
  } catch (error) {
    // A runner cannot publish after this request is invalidated, even if a timed-out dispatch reached GitHub.
    await db.runTransaction(async tx => {
      const latest = await tx.get(ref);
      if (latest.get('requestId') !== requestId || latest.get('status') !== 'dispatching') return;
      tx.update(ref, { status: action === 'rollback' ? 'published' : 'failed', lastResult: 'dispatch_failed' });
      tx.update(state, { activeRequest: FieldValue.delete() });
      tx.create(db.collection('_privateDeveloperAudit').doc(), { action: 'dispatch_failed', actor: uid, commit: sha, requestId, at: FieldValue.serverTimestamp() });
    });
    throw error;
  }
  return res.status(202).json({ status: 'queued', requestId, ...operation });
}));

privateReleaseRouter.post('/ci/releases/:commit/:step', route(async (req, res) => {
  requireCi(req);
  const db = configDb();
  const sha = commit(req.params.commit);
  const step = req.params.step;
  const requestId = text(req.body?.requestId, 50);
  const ref = db.collection('_privateReleases').doc(sha);
  const state = db.doc('_privateReleaseState/current');
  const result = await db.runTransaction(async tx => {
    const [release, latest] = await tx.getAll(ref, state);
    const data = release.data() as Release | undefined;
    if (!data || data.requestId !== requestId || latest.get('activeRequest') !== requestId ||
        !['dispatching', 'queued', 'publishing'].includes(data.status)) throw new ReleaseError(409, 'No matching approved release action.');
    if (step === 'claim' || step === 'check') {
      if (!data.rollback && latest.get('latest') !== sha) throw new ReleaseError(409, 'A newer candidate needs its own approval.');
      if (step === 'claim' && data.status === 'publishing') throw new ReleaseError(409, 'Release has already been claimed.');
      if (step === 'claim') tx.update(ref, { status: 'publishing' });
      return { rollback: data.rollback === true, deployment: data.previousDeployment || '', previousCommit: data.previousCommit || '' };
    }
    if (step !== 'complete' && step !== 'fail') throw new ReleaseError(404, 'Unknown release step.');
    if (step === 'complete' && data.status !== 'publishing') throw new ReleaseError(409, 'Release runner did not claim the operation.');
    const deployment = typeof req.body?.deployment === 'string' ? req.body.deployment : '';
    const previous = req.body?.previousDeployment;
    const previousCommit = req.body?.previousCommit;
    if (step === 'complete' && (!deploymentPattern.test(deployment) || (data.rollback && deployment !== data.previousDeployment))) {
      throw new ReleaseError(400, 'A verified deployment identifier is required.');
    }
    const published = step === 'complete';
    tx.update(ref, { status: published || data.rollback ? 'published' : 'failed',
      lastResult: published ? (data.rollback ? 'rolled_back' : 'published') : 'deployment_failed',
      ...(published && !data.rollback ? { deployment,
        ...(deploymentPattern.test(previous || '') && /^[a-f0-9]{7,40}$/.test(previousCommit || '') ? { previousDeployment: previous, previousCommit } : {}) } : {}),
      ...(published ? { deployedAt: FieldValue.serverTimestamp() } : {}) });
    tx.set(state, { activeRequest: FieldValue.delete(),
      ...(published ? { published: data.rollback ? data.previousCommit : sha, deployment } : {}) }, { merge: true });
    tx.create(db.collection('_privateDeveloperAudit').doc(), { action: step, actor: data.reviewer, commit: sha, requestId,
      outcome: published ? 'success' : 'failure', at: FieldValue.serverTimestamp() });
    return { recorded: true };
  });
  return res.json(result);
}));

privateReleaseRouter.post('/bugs', privateDeveloper.requireSession, route(async (req, res) => {
  requireOrigin(req);
  const db = configDb();
  await db.collection('_privateDeveloperBugs').add({
    description: text(req.body?.description, 2000), actor: res.locals.privateDeveloper.uid, at: FieldValue.serverTimestamp(),
  });
  return res.status(201).json({ recorded: true });
}));
