import { Router } from 'express';
import { requireFirebaseUser } from './phoneAuth';
import { healthcareDiscoveryService } from './services/healthcareDiscoveryService';

const router = Router();

function isServerAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

router.get('/discover', async (req, res) => {
  try {
    const force = req.query.force === '1';
    let result = await healthcareDiscoveryService.getCachedDirectory();
    if (
      process.env.NODE_ENV !== 'test' &&
      (result.establishments.length === 0 || healthcareDiscoveryService.isCacheStale())
    ) {
      if (force || result.establishments.length === 0) {
        result = await healthcareDiscoveryService.refreshDiscovery({
          force: true,
          includeGeminiDoctors: false
        });
      } else {
        void healthcareDiscoveryService.refreshDiscovery({ includeGeminiDoctors: false });
      }
    }
    return res.json(result);
  } catch (err: any) {
    console.error('[HealthcareAPI:/discover] error:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to load healthcare directory' });
  }
});

router.get('/sync-info', async (_req, res) => {
  const result = await healthcareDiscoveryService.getCachedDirectory();
  return res.json(result.syncState);
});

router.get('/place/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'ID is required' });
    const establishment = await healthcareDiscoveryService.getEstablishmentById(id);
    if (!establishment) {
      return res.status(404).json({ error: 'Healthcare establishment not found in discovery cache' });
    }
    return res.json({ establishment });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to fetch establishment details' });
  }
});

router.post('/admin/refresh', requireFirebaseUser, async (req, res) => {
  const caller = res.locals.firebaseUser;
  if (!isServerAdmin(caller)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  try {
    const includeGeminiDoctors = Boolean(req.body?.includeGeminiDoctors);
    const result = await healthcareDiscoveryService.refreshDiscovery({
      force: true,
      includeGeminiDoctors
    });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Admin healthcare refresh failed' });
  }
});

router.post('/admin/discover-doctors', requireFirebaseUser, async (req, res) => {
  const caller = res.locals.firebaseUser;
  if (!isServerAdmin(caller)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  try {
    const specialty = typeof req.body?.specialty === 'string' ? req.body.specialty.trim().slice(0, 80) : undefined;
    const locality = typeof req.body?.locality === 'string' ? req.body.locality.trim().slice(0, 80) : undefined;
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 120) : undefined;
    const result = await healthcareDiscoveryService.discoverDoctorsWithGeminiSearch({
      specialty,
      locality,
      query
    });
    if (result.error && result.candidates.length === 0) {
      return res.status(503).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Doctor discovery failed' });
  }
});

export const healthcareRouter = router;
