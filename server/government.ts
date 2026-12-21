import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { requireFirebaseUser } from './phoneAuth';
import { adminServices } from './firebaseAdmin';
import { governmentDiscoveryService } from './services/governmentDiscoveryService';
import { isSafeGovUrl } from '../src/data/governmentServices';
import { GovUpdateItem } from '../src/types/government';

const router = Router();

function isServerAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

async function writeDeduplicatedNotification(params: {
  recipientUid: string;
  eventId: string;
  type: string;
  category: string;
  title: string;
  message: string;
  actionParams?: Record<string, string>;
}) {
  if (!params.recipientUid) return false;
  const { db } = adminServices();
  const ref = db.collection('users').doc(params.recipientUid).collection('notifications').doc(params.eventId);
  let created = false;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return;
    tx.set(ref, {
      notificationId: ref.id,
      id: ref.id,
      userId: params.recipientUid,
      type: params.type,
      category: params.category,
      title: params.title,
      message: params.message,
      read: false,
      source: 'government_hub',
      actionType: 'OPEN_GOVERNMENT_HUB',
      actionParams: params.actionParams || {},
      createdAt: FieldValue.serverTimestamp(),
      timestamp: FieldValue.serverTimestamp()
    });
    created = true;
  });
  return created;
}

// Public: Fetch cached Gemini-discovered government updates + verified admin-published updates
router.get('/updates', async (_req, res) => {
  try {
    const cached = await governmentDiscoveryService.getCachedUpdates();
    let publishedUpdates: GovUpdateItem[] = [];
    try {
      const { db } = adminServices();
      const snap = await db.collection('govUpdates').orderBy('createdAt', 'desc').limit(40).get();
      publishedUpdates = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
    } catch {
      // safe fallback if collection empty or DB unavailable
    }

    const byId = new Map<string, GovUpdateItem>();
    for (const u of publishedUpdates) {
      if (u.verifiedByAdmin) byId.set(u.id, u);
    }
    for (const u of cached.items) {
      if (!byId.has(u.id)) byId.set(u.id, u);
    }

    return res.json({
      items: Array.from(byId.values()),
      discoveredPending: cached.items.filter((i) => !publishedUpdates.some((p) => p.id === i.id && p.verifiedByAdmin)),
      syncState: cached.syncState,
      geminiAvailable: cached.geminiAvailable
    });
  } catch (err: any) {
    console.warn('[GovAPI:/updates] Error:', err?.message || err);
    return res.status(500).json({ error: 'Unable to load government updates right now.' });
  }
});

// Admin-only: Trigger live Gemini Search grounding discovery
router.post('/admin/refresh-updates', requireFirebaseUser, async (_req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  try {
    const result = await governmentDiscoveryService.refreshViaGeminiSearch({ force: true });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Government discovery failed.' });
  }
});

// Admin-only: Verify & publish an update and dispatch deduplicated real notifications to subscribed users
router.post('/admin/updates/:id/verify', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const updateId = String(req.params.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(updateId)) {
    return res.status(400).json({ error: 'Invalid update ID.' });
  }

  try {
    const { db } = adminServices();
    const payload = req.body || {};
    const title = String(payload.title || '').trim();
    const summary = String(payload.summary || '').trim();
    const category = String(payload.category || 'Service Update').trim();
    const authority = String(payload.authority || 'Government Authority').trim();
    const officialUrl = typeof payload.officialUrl === 'string' && isSafeGovUrl(payload.officialUrl)
      ? payload.officialUrl.trim()
      : '';

    if (!title || !summary) {
      return res.status(400).json({ error: 'Title and summary are required to verify an update.' });
    }

    const docData = {
      id: updateId,
      title: title.slice(0, 180),
      bengaliTitle: typeof payload.bengaliTitle === 'string' ? payload.bengaliTitle.slice(0, 180) : null,
      summary: summary.slice(0, 500),
      authority: authority.slice(0, 120),
      category,
      implementationStatus: String(payload.implementationStatus || 'Under Verification'),
      publishedDate: String(payload.publishedDate || new Date().toISOString().slice(0, 10)),
      officialUrl: officialUrl || null,
      sourceName: String(payload.sourceName || 'Verified by MYJPG Admin'),
      verifiedByAdmin: true,
      verifiedByUid: res.locals.firebaseUser.uid,
      verifiedAt: FieldValue.serverTimestamp(),
      createdAt: payload.createdAt || new Date().toISOString()
    };

    await db.collection('govUpdates').doc(updateId).set(docData, { merge: true });

    // Notify opted-in subscribers (deduplicated per user + updateId)
    let notifiedCount = 0;
    if (payload.sendNotifications !== false) {
      const prefsSnap = await db.collectionGroup('govPreferences').where('enabled', '==', true).limit(300).get();
      for (const pDoc of prefsSnap.docs) {
        const data = pDoc.data() || {};
        const cats: string[] = Array.isArray(data.categories) ? data.categories : [];
        if (cats.length > 0 && !cats.includes(category)) continue;
        const userRef = pDoc.ref.parent.parent;
        if (!userRef?.id) continue;
        const didWrite = await writeDeduplicatedNotification({
          recipientUid: userRef.id,
          eventId: `gov_upd_${updateId}`,
          type: 'GOV_UPDATE',
          category,
          title: `Govt Update: ${title.slice(0, 80)}`,
          message: summary.slice(0, 200),
          actionParams: { updateId, section: 'newly-launched', officialUrl }
        });
        if (didWrite) notifiedCount++;
      }
    }

    return res.json({ success: true, update: docData, notifiedCount });
  } catch (err: any) {
    console.error('[GovAPI:/admin/updates/verify] Error:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to verify and publish update.' });
  }
});

// Authenticated user: Save a deadline reminder inside their MYJPG notifications centre
router.post('/notify/deadline', requireFirebaseUser, async (req, res) => {
  const uid = res.locals.firebaseUser?.uid;
  const schemeId = String(req.body?.schemeId || '').trim();
  const schemeName = String(req.body?.schemeName || '').trim();
  const closingDate = String(req.body?.closingDate || '').trim();
  const officialUrl = typeof req.body?.officialUrl === 'string' && isSafeGovUrl(req.body.officialUrl)
    ? req.body.officialUrl
    : '';

  if (!uid || !schemeId || !schemeName) {
    return res.status(400).json({ error: 'schemeId and schemeName are required.' });
  }

  try {
    const safeEventId = `gov_deadline_${schemeId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`;
    await writeDeduplicatedNotification({
      recipientUid: uid,
      eventId: safeEventId,
      type: 'GOV_DEADLINE',
      category: 'Deadline Extended',
      title: `Reminder Saved: ${schemeName.slice(0, 80)}`,
      message: closingDate
        ? `Check official application deadline (${closingDate}) on the government portal.`
        : `Track application window updates for ${schemeName} on its official portal.`,
      actionParams: { schemeId, section: 'deadlines', officialUrl }
    });
    return res.json({ success: true, eventId: safeEventId });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save deadline reminder.' });
  }
});

// Admin-safe HEAD link checker for verified official portals (prevents SSRF by requiring isSafeGovUrl)
router.get('/verify-link', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const targetUrl = String(req.query.url || '').trim();
  if (!targetUrl || !isSafeGovUrl(targetUrl)) {
    return res.status(400).json({ ok: false, error: 'URL is not an allowed official government domain.' });
  }
  try {
    const resp = await fetch(targetUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(7000)
    });
    return res.json({ ok: resp.ok, status: resp.status, finalUrl: resp.url });
  } catch (err: any) {
    return res.json({ ok: false, status: 0, error: err?.message || 'Unreachable or timed out' });
  }
});

export const governmentRouter = router;
