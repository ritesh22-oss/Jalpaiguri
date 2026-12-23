import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { requireFirebaseUser } from './phoneAuth';
import { adminServices, isFirestorePermissionError } from './firebaseAdmin';

const router = Router();
let firestoreAvailable = true;

/**
 * Best-effort match notification dispatcher triggered when a citizen publishes a Lost/Found report.
 * Never fabricates matches or fails the report if Admin SDK lacks IAM permissions on Starter Tier.
 */
router.post('/match-notify', requireFirebaseUser, async (req, res) => {
  const caller = res.locals.firebaseUser;
  const reportId = typeof req.body?.reportId === 'string' ? req.body.reportId.trim() : '';
  const reportType = req.body?.reportType === 'Found' ? 'Found' : 'Lost';
  const reportTitle = typeof req.body?.reportTitle === 'string' ? req.body.reportTitle.trim().slice(0, 120) : '';
  const matchedIds = Array.isArray(req.body?.matchedReportIds)
    ? req.body.matchedReportIds.filter((id: unknown) => typeof id === 'string').slice(0, 5)
    : [];

  if (!reportId || matchedIds.length === 0 || !firestoreAvailable) {
    return res.json({ notified: 0, skipped: !firestoreAvailable });
  }

  let notified = 0;
  try {
    const { db } = adminServices();
    for (const matchId of matchedIds) {
      const snap = await db.collection('lost_found').doc(matchId).get();
      if (!snap.exists) continue;
      const ownerUid = snap.data()?.ownerUid;
      if (!ownerUid || typeof ownerUid !== 'string' || ownerUid === caller.uid) continue;

      const notifId = `lf_match_${reportId}_${matchId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      await db.collection('users').doc(ownerUid).collection('notifications').doc(notifId).set(
        {
          notificationId: notifId,
          id: notifId,
          userId: ownerUid,
          type: 'lost_found_match',
          category: 'services',
          title: 'Possible Lost & Found Match',
          message: `A new ${reportType.toLowerCase()} report ("${reportTitle}") may match your listing. Verify ownership privately before sharing details.`,
          read: false,
          source: 'lost_found',
          actionType: 'navigate',
          actionParams: { view: 'lost-found' },
          createdAt: FieldValue.serverTimestamp(),
          timestamp: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
      notified += 1;
    }
    return res.json({ notified });
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      firestoreAvailable = false;
      console.info('[LostFoundAPI] Firestore Admin unavailable; skipping background match notifications.');
      return res.json({ notified: 0, skipped: true });
    }
    console.warn('[LostFoundAPI] match-notify failed:', err?.message || err);
    return res.json({ notified });
  }
});

export const lostFoundRouter = router;
