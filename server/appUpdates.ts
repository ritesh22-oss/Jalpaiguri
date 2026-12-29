import { Router, type Request, type Response } from 'express';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import { canUseTestMode as isPlatformAdmin } from './publicSandbox';
import {
  API_VERSION,
  APPROVED_UPDATE_ORIGIN,
  MINIMUM_NATIVE_VERSION_CODE,
  WEB_RELEASE_SEQUENCE,
  WEB_VERSION,
  isApprovedUpdateUrl,
  type UpdateManifest,
} from '../src/config/appVersion';

const router = Router();

router.use((_req, res, next) => {
  res.set({ 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' });
  next();
});

function buildLiveDeploymentManifest(): UpdateManifest {
  const commit = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.MYJPG_DEPLOY_COMMIT || '').trim();
  const shortCommit = /^[a-f0-9]{7,40}$/i.test(commit) ? commit.slice(0, 12) : null;
  const deploymentId = process.env.VERCEL_DEPLOYMENT_ID || shortCommit || `seq-${WEB_RELEASE_SEQUENCE}`;
  return {
    releaseId: `myjpg-web-${WEB_RELEASE_SEQUENCE}-${shortCommit || 'live'}`,
    webVersion: WEB_VERSION,
    releaseSequence: WEB_RELEASE_SEQUENCE,
    buildId: String(deploymentId).slice(0, 32),
    gitCommit: shortCommit,
    channel: 'production',
    publishedAt: process.env.VERCEL_GIT_COMMIT_DATE || new Date().toISOString(),
    apiVersion: API_VERSION,
    minimumNativeVersionCode: MINIMUM_NATIVE_VERSION_CODE,
    approvedOrigin: APPROVED_UPDATE_ORIGIN,
    assetsManifestUrl: `${APPROVED_UPDATE_ORIGIN}/web-release-manifest.json`,
    updateType: 'web',
    mandatory: false,
    releaseNotes: [
      'Keeps shopping baskets inside the marketplace and restores guest checkout after sign-in.',
      'Improves payment pending recovery and adds demo order history.',
    ],
    status: 'published',
  };
}

/** GET /api/app/version (and /api/updates/latest) — Authoritative release manifest */
async function handleLatest(_req: Request, res: Response) {
  try {
    const fallback = buildLiveDeploymentManifest();
    try {
      const { db } = adminServices();
      const doc = await db.collection('app_releases').doc('current').get();
      if (doc.exists) {
        const stored = doc.data() as Partial<UpdateManifest>;
        if (
          stored.status === 'published' &&
          typeof stored.releaseSequence === 'number' &&
          stored.releaseSequence >= fallback.releaseSequence &&
          typeof stored.approvedOrigin === 'string' &&
          isApprovedUpdateUrl(stored.approvedOrigin) &&
          typeof stored.assetsManifestUrl === 'string' &&
          isApprovedUpdateUrl(stored.assetsManifestUrl)
        ) {
          return res.json(stored);
        }
      }
    } catch {
      // Fall back to live deployment metadata when Firestore release doc is unavailable.
    }
    return res.json(fallback);
  } catch {
    return res.status(503).json({ error: 'Unable to check latest MYJPG release right now.' });
  }
}

router.get('/version', handleLatest);
router.get('/latest', handleLatest);

/** POST /api/app/version/publish — Admin-only release metadata publication */
router.post('/version/publish', requireFirebaseUser, async (req: Request, res: Response) => {
  const user = res.locals.firebaseUser;
  if (!isPlatformAdmin(user)) {
    return res.status(403).json({ error: 'Administrator permission required to publish releases.' });
  }
  const body = req.body || {};
  const releaseSequence = Number(body.releaseSequence);
  const minimumNativeVersionCode = Number(body.minimumNativeVersionCode ?? MINIMUM_NATIVE_VERSION_CODE);
  const origin = String(body.approvedOrigin || APPROVED_UPDATE_ORIGIN);
  const manifestUrl = String(body.assetsManifestUrl || `${APPROVED_UPDATE_ORIGIN}/web-release-manifest.json`);

  if (!Number.isInteger(releaseSequence) || releaseSequence < WEB_RELEASE_SEQUENCE) {
    return res.status(400).json({ error: 'Release sequence must be a monotonic integer >= current sequence.' });
  }
  if (!isApprovedUpdateUrl(origin) || !isApprovedUpdateUrl(manifestUrl)) {
    return res.status(400).json({ error: 'Release URLs must use the approved MYJPG HTTPS origin.' });
  }

  const release: UpdateManifest = {
    releaseId: String(body.releaseId || `myjpg-web-${releaseSequence}`),
    webVersion: String(body.webVersion || WEB_VERSION),
    releaseSequence,
    buildId: String(body.buildId || `seq-${releaseSequence}`),
    gitCommit: typeof body.gitCommit === 'string' ? body.gitCommit.slice(0, 40) : null,
    channel: 'production',
    publishedAt: new Date().toISOString(),
    apiVersion: String(body.apiVersion || API_VERSION),
    minimumNativeVersionCode,
    approvedOrigin: origin,
    assetsManifestUrl: manifestUrl,
    updateType: body.updateType === 'native' ? 'native' : 'web',
    mandatory: Boolean(body.mandatory),
    releaseNotes: Array.isArray(body.releaseNotes)
      ? body.releaseNotes.map((n: unknown) => String(n).slice(0, 200)).slice(0, 10)
      : [],
    status: 'published',
  };

  try {
    const { db } = adminServices();
    await db.collection('app_releases').doc('current').set(release);
    await db.collection('app_releases').doc(release.releaseId).set(release);
    return res.status(201).json({ published: true, release });
  } catch {
    return res.status(503).json({ error: 'Failed to persist release metadata.' });
  }
});

export const appUpdatesRouter = router;
