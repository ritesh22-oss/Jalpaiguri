import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { requireFirebaseUser } from './phoneAuth';
import { adminServices } from './firebaseAdmin';
import { localServicesDiscoveryService } from './services/localServicesDiscoveryService';
import { LocalServiceVertical } from '../src/types/localServices';

const router = Router();

function isServerAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

function parseVertical(raw: string): LocalServiceVertical | null {
  if (raw === 'vehicle' || raw === 'animal' || raw === 'rentals') return raw;
  return null;
}

async function writeRealNotification(params: {
  recipientUid: string;
  eventId: string;
  type: string;
  category: string;
  title: string;
  message: string;
  actionType: string;
  actionParams?: Record<string, string>;
}) {
  if (!params.recipientUid || params.recipientUid === 'external_directory') return;
  try {
    const { db } = adminServices();
    const ref = db.collection('users').doc(params.recipientUid).collection('notifications').doc(params.eventId);
    await db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) return;
      tx.set(ref, {
        notificationId: ref.id,
        id: ref.id,
        userId: params.recipientUid,
        type: params.type,
        category: params.category,
        title: params.title,
        message: params.message,
        read: false,
        source: 'local_services',
        actionType: params.actionType,
        actionParams: params.actionParams || {},
        createdAt: FieldValue.serverTimestamp(),
        timestamp: FieldValue.serverTimestamp()
      });
    });
  } catch (err: any) {
    console.warn('[LocalServicesAPI] Could not write notification:', err?.message || err);
  }
}

function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

// Public cached/live discovery endpoints for Vehicle, Animal, Rentals
router.get('/:vertical/discover', async (req, res) => {
  const vertical = parseVertical(String(req.params.vertical || ''));
  if (!vertical) return res.status(400).json({ error: 'Invalid vertical' });
  try {
    const force = req.query.force === '1';
    const centerLat = req.query.lat ? Number(req.query.lat) : undefined;
    const centerLng = req.query.lng ? Number(req.query.lng) : undefined;
    let result = await localServicesDiscoveryService.getCached(vertical);
    if (
      process.env.NODE_ENV !== 'test' &&
      (force || result.items.length === 0 || localServicesDiscoveryService.isCacheStale(vertical))
    ) {
      if (force || result.items.length === 0) {
        result = await localServicesDiscoveryService.refreshDiscovery(vertical, {
          force,
          centerLat,
          centerLng
        });
      } else {
        void localServicesDiscoveryService.refreshDiscovery(vertical, { centerLat, centerLng });
      }
    }
    return res.json(result);
  } catch (err: any) {
    console.error(`[LocalServicesAPI:/${vertical}/discover] error:`, err?.message || err);
    return res.status(503).json({
      items: [],
      apiAvailable: false,
      error: err?.message || 'Discovery service temporarily unavailable.'
    });
  }
});

router.get('/:vertical/sync-info', async (req, res) => {
  const vertical = parseVertical(String(req.params.vertical || ''));
  if (!vertical) return res.status(400).json({ error: 'Invalid vertical' });
  const result = await localServicesDiscoveryService.getCached(vertical);
  return res.json(result.syncState);
});

// Admin-only discovery refresh (Places API)
router.post('/admin/:vertical/refresh', requireFirebaseUser, async (req, res) => {
  const vertical = parseVertical(String(req.params.vertical || ''));
  if (!vertical) return res.status(400).json({ error: 'Invalid vertical' });
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  try {
    const result = await localServicesDiscoveryService.refreshDiscovery(vertical, { force: true });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Refresh failed' });
  }
});

// Admin-only Gemini Google Search grounding for real leads
router.post('/admin/:vertical/discover-leads', requireFirebaseUser, async (req, res) => {
  const vertical = parseVertical(String(req.params.vertical || ''));
  if (!vertical) return res.status(400).json({ error: 'Invalid vertical' });
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 120) : undefined;
  const locality = typeof req.body?.locality === 'string' ? req.body.locality.trim().slice(0, 80) : undefined;
  const result = await localServicesDiscoveryService.discoverLeadsWithGeminiSearch(vertical, { query, locality });
  if (result.error && result.leads.length === 0) {
    return res.status(503).json(result);
  }
  return res.json(result);
});

// Transaction-safe rental request response (prevents overlapping confirmed bookings!)
router.post('/rentals/requests/:id/respond', requireFirebaseUser, async (req, res) => {
  const requestId = String(req.params.id || '').trim();
  const action = String(req.body?.action || '').trim(); // 'Accepted' | 'Rejected' | 'Completed' | 'Cancelled'
  const ownerNote = typeof req.body?.ownerNote === 'string' ? req.body.ownerNote.trim().slice(0, 300) : '';
  const caller = res.locals.firebaseUser;
  if (!requestId || !['Accepted', 'Rejected', 'Completed', 'Cancelled'].includes(action)) {
    return res.status(400).json({ error: 'Valid request ID and action are required.' });
  }

  try {
    const { db } = adminServices();
    const reqRef = db.collection('rentalRequests').doc(requestId);
    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists) {
        return { status: 404, error: 'Rental request not found.' };
      }
      const data: any = snap.data();
      const admin = isServerAdmin(caller);
      const isOwner = data.ownerUid === caller.uid;
      const isRequester = data.requesterUid === caller.uid;

      if (action === 'Cancelled') {
        if (!isRequester && !admin) return { status: 403, error: 'Not authorized to cancel this request.' };
      } else if (!isOwner && !admin) {
        return { status: 403, error: 'Only the listing owner or administrator can respond.' };
      }

      if (action === 'Accepted') {
        // Prevent conflicting confirmed bookings on the same listing and overlapping dates
        const existingAccepted = await tx.get(
          db.collection('rentalRequests')
            .where('listingId', '==', data.listingId)
            .where('status', '==', 'Accepted')
        );
        for (const docSnap of existingAccepted.docs) {
          if (docSnap.id === requestId) continue;
          const other: any = docSnap.data();
          if (rangesOverlap(data.startDate, data.endDate, other.startDate, other.endDate)) {
            return {
              status: 409,
              error: `Booking conflict: dates overlap an already accepted booking (${other.startDate} to ${other.endDate}).`
            };
          }
        }
      }

      tx.update(reqRef, {
        status: action,
        ownerNote,
        updatedAt: new Date().toISOString()
      });

      return { status: 200, data };
    });

    if (outcome.status !== 200) {
      return res.status(outcome.status).json({ error: outcome.error });
    }

    const r = outcome.data;
    if (action === 'Accepted' || action === 'Rejected' || action === 'Completed') {
      await writeRealNotification({
        recipientUid: r.requesterUid,
        eventId: `rental_req_${requestId}_${action.toLowerCase()}`,
        type: 'RENTAL_REQUEST_UPDATE',
        category: 'rentals',
        title: `Rental request ${action.toLowerCase()}`,
        message: `Your request for "${r.listingTitle}" (${r.startDate} to ${r.endDate}) was marked ${action}.${ownerNote ? ` Note: ${ownerNote}` : ''}`,
        actionType: 'rentals',
        actionParams: { tab: 'my-requests' }
      });
    }
    return res.json({ success: true, status: action });
  } catch (err: any) {
    console.error('[LocalServicesAPI:/rentals/requests/respond] error:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to update rental request.' });
  }
});

// Vehicle assistance request response (provider/admin updates status + real notification)
router.post('/vehicle/assistance/:id/respond', requireFirebaseUser, async (req, res) => {
  const reqId = String(req.params.id || '').trim();
  const status = String(req.body?.status || '').trim();
  const providerNote = typeof req.body?.providerNote === 'string' ? req.body.providerNote.trim().slice(0, 300) : '';
  const caller = res.locals.firebaseUser;
  if (!reqId || !['Accepted', 'Rejected', 'Completed', 'Cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Valid request ID and status required.' });
  }
  try {
    const { db } = adminServices();
    const ref = db.collection('vehicleAssistanceRequests').doc(reqId);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Assistance request not found.' });
    const data: any = snap.data();
    const admin = isServerAdmin(caller);
    const isProvider = data.providerOwnerUid && data.providerOwnerUid === caller.uid;
    const isRequester = data.requesterUid === caller.uid;
    if (status === 'Cancelled' ? !isRequester && !admin : !isProvider && !admin) {
      return res.status(403).json({ error: 'Not authorized to update this assistance request.' });
    }
    await ref.update({ status, providerNote, updatedAt: new Date().toISOString() });
    if (status !== 'Cancelled') {
      await writeRealNotification({
        recipientUid: data.requesterUid,
        eventId: `veh_assist_${reqId}_${status.toLowerCase()}`,
        type: 'VEHICLE_ASSISTANCE_UPDATE',
        category: 'vehicle',
        title: `Breakdown assistance ${status.toLowerCase()}`,
        message: `${data.providerName} marked your ${data.breakdownType} request as ${status}.${providerNote ? ` Note: ${providerNote}` : ''}`,
        actionType: 'vehicle-services'
      });
    }
    return res.json({ success: true, status });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update assistance request.' });
  }
});

// Admin-only stray animal report moderation + real notification
router.post('/animal/reports/:id/status', requireFirebaseUser, async (req, res) => {
  const caller = res.locals.firebaseUser;
  if (!isServerAdmin(caller)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const reportId = String(req.params.id || '').trim();
  const status = String(req.body?.status || '').trim();
  const moderatorNote = typeof req.body?.moderatorNote === 'string' ? req.body.moderatorNote.trim().slice(0, 300) : '';
  const assignedOrgName = typeof req.body?.assignedOrgName === 'string' ? req.body.assignedOrgName.trim().slice(0, 120) : '';
  const allowed = ['Report Submitted', 'Under Review', 'Rescue Contacted', 'Assistance Accepted', 'Resolved', 'Expired'];
  if (!reportId || !allowed.includes(status)) {
    return res.status(400).json({ error: 'Valid report ID and status required.' });
  }
  try {
    const { db } = adminServices();
    const ref = db.collection('animalReports').doc(reportId);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Animal report not found.' });
    const data: any = snap.data();
    await ref.update({
      status,
      moderatorNote,
      assignedOrgName: assignedOrgName || data.assignedOrgName || '',
      updatedAt: new Date().toISOString()
    });
    await writeRealNotification({
      recipientUid: data.reporterUid,
      eventId: `ani_report_${reportId}_${status.toLowerCase().replace(/\s+/g, '_')}`,
      type: 'ANIMAL_REPORT_UPDATE',
      category: 'animal',
      title: `Animal report: ${status}`,
      message: `Your ${data.reportType} report near ${data.locality} is now "${status}".${moderatorNote ? ` ${moderatorNote}` : ''}`,
      actionType: 'animal-care',
      actionParams: { tab: 'reports' }
    });
    return res.json({ success: true, status });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update animal report.' });
  }
});

// Notification dispatch helper — requires admin or caller matching the verified entity owner/requester
router.post('/notify', requireFirebaseUser, async (req, res) => {
  const caller = res.locals.firebaseUser;
  const { recipientUid, eventId, type, category, title, message, actionType, actionParams, sourceCollection, sourceId } = req.body || {};
  if (typeof recipientUid !== 'string' || !recipientUid || typeof title !== 'string' || typeof message !== 'string') {
    return res.status(400).json({ error: 'recipientUid, title, and message required.' });
  }
  const admin = isServerAdmin(caller);
  if (!admin) {
    // Non-admins may only notify counterparties on a real rentalRequest or vehicleAssistanceRequest they created
    if (
      (sourceCollection !== 'rentalRequests' && sourceCollection !== 'vehicleAssistanceRequests') ||
      typeof sourceId !== 'string' ||
      !sourceId
    ) {
      return res.status(403).json({ error: 'Administrator privileges or valid linked request required.' });
    }
    const { db } = adminServices();
    const docSnap = await db.collection(sourceCollection).doc(sourceId).get();
    if (!docSnap.exists) {
      return res.status(404).json({ error: 'Linked request not found.' });
    }
    const data: any = docSnap.data();
    const isRequester = data.requesterUid === caller.uid;
    const isRecipientCounterparty =
      (sourceCollection === 'rentalRequests' && data.ownerUid === recipientUid) ||
      (sourceCollection === 'vehicleAssistanceRequests' && data.providerOwnerUid === recipientUid);
    if (!isRequester || !isRecipientCounterparty) {
      return res.status(403).json({ error: 'Not authorized to notify this recipient.' });
    }
  }
  await writeRealNotification({
    recipientUid: recipientUid.slice(0, 128),
    eventId: typeof eventId === 'string' && /^[a-zA-Z0-9_-]{3,100}$/.test(eventId) ? eventId : `ls_${Date.now()}`,
    type: String(type || 'SERVICE_UPDATE').slice(0, 60),
    category: String(category || 'services').slice(0, 40),
    title: title.slice(0, 160),
    message: message.slice(0, 500),
    actionType: String(actionType || 'home').slice(0, 60),
    actionParams: actionParams && typeof actionParams === 'object' ? actionParams : undefined
  });
  return res.json({ success: true });
});

export const localServicesRouter = router;
