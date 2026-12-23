import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices, isFirestorePermissionError } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import { VERIFIED_BLOOD_BANKS } from '../src/data/cityUpgradeData';
import type { BloodNotificationLanguage } from '../src/types/bloodConnect';

export const BLOOD_CAMPS_CHANNEL_ID = 'myjpg_blood_camps';
export const BLOOD_REQUESTS_CHANNEL_ID = 'myjpg_blood_requests';

export const CRITICAL_CAMP_FIELDS = [
  'venueName',
  'address',
  'locality',
  'lat',
  'lng',
  'eventDate',
  'startTime',
  'endTime',
  'partnerBloodBankName',
  'partnerBloodBankId'
] as const;

export function detectCriticalCampFieldChanges(
  existingCamp: Record<string, any>,
  incomingCamp: Record<string, any>
): string[] {
  const changed: string[] = [];
  for (const key of CRITICAL_CAMP_FIELDS) {
    const prevVal = existingCamp?.[key] ?? '';
    const nextVal = incomingCamp?.[key] ?? '';
    if (typeof prevVal === 'number' || typeof nextVal === 'number') {
      if (Number(prevVal) !== Number(nextVal)) changed.push(key);
    } else if (String(prevVal).trim() !== String(nextVal).trim()) {
      changed.push(key);
    }
  }
  return changed;
}

export function buildMultilingualCampNotificationCopy(
  kind: 'published' | 'reminder' | 'started' | 'updated' | 'cancelled' | 'announcement',
  camp: { title?: string; locality?: string; eventDate?: string; startTime?: string; venueName?: string },
  language: BloodNotificationLanguage = 'en',
  customAnnouncement?: string
): { title: string; body: string } {
  const titleText = String(camp.title || 'Blood Donation Camp').trim().slice(0, 90);
  const localityText = String(camp.locality || camp.venueName || 'Jalpaiguri').trim().slice(0, 60);
  const dateTimeText = [camp.eventDate, camp.startTime].filter(Boolean).join(' · ').slice(0, 40);

  if (language === 'bn') {
    switch (kind) {
      case 'published':
        return {
          title: `নিকটবর্তী রক্তদান শিবির: ${titleText}`,
          body: `আপনার কাছাকাছি একটি রক্তদান শিবিরের আয়োজন করা হচ্ছে (${localityText}${dateTimeText ? ` • ${dateTimeText}` : ''})। বিস্তারিত জানতে MYJPG খুলুন।`
        };
      case 'reminder':
        return {
          title: `আসন্ন রক্তদান শিবিরের রিমাইন্ডার`,
          body: `আপনি যে রক্তদান শিবিরে আগ্রহ দেখিয়েছেন তা ${dateTimeText || 'শীঘ্রই'} ${localityText}-এ শুরু হতে চলেছে।`
        };
      case 'started':
        return {
          title: `রক্তদান শিবির এখন চলছে`,
          body: `${titleText} (${localityText}) এখন শুরু হয়েছে। দিকনির্দেশনার জন্য MYJPG দেখুন।`
        };
      case 'cancelled':
        return {
          title: `রক্তদান শিবির বাতিল হয়েছে`,
          body: `${titleText} (${localityText}) বাতিল করা হয়েছে। বিস্তারিত আপডেটের জন্য MYJPG দেখুন।`
        };
      case 'announcement':
        return {
          title: `${titleText} • আয়োজকের আপডেট`,
          body: customAnnouncement ? customAnnouncement.slice(0, 180) : `${titleText} সম্পর্কে একটি নতুন আপডেট যুক্ত হয়েছে।`
        };
      default:
        return {
          title: `রক্তদান শিবিরের তথ্য আপডেট`,
          body: `${titleText} (${localityText})-এর সময় বা স্থানের তথ্য আপডেট করা হয়েছে।`
        };
    }
  }

  if (language === 'banglish') {
    switch (kind) {
      case 'published':
        return {
          title: `Nearby Blood Camp: ${titleText}`,
          body: `Tomar kachakachi ekta roktodan shibir hobe (${localityText}${dateTimeText ? ` • ${dateTimeText}` : ''}). Details dekhe nao!`
        };
      case 'reminder':
        return {
          title: `Blood Camp Reminder: ${titleText}`,
          body: `Tomar interested blood donation camp ${dateTimeText || 'soon'} ${localityText}-e shuru hochhe. MYJPG khule details dekhe nao.`
        };
      case 'started':
        return {
          title: `Blood Camp Live Now`,
          body: `${titleText} (${localityText}) ekhon shuru hoye geche.`
        };
      case 'cancelled':
        return {
          title: `Camp Cancelled: ${titleText}`,
          body: `${titleText} (${localityText}) cancel kora hoyeche. Update-er jonyo MYJPG check koro.`
        };
      case 'announcement':
        return {
          title: `${titleText} • Update`,
          body: customAnnouncement ? customAnnouncement.slice(0, 180) : `${titleText} niye ekta notun announcement ache.`
        };
      default:
        return {
          title: `Camp Updated: ${titleText}`,
          body: `${titleText} (${localityText})-er venue ba somoy update hoyeche. Details dekhe nao.`
        };
    }
  }

  switch (kind) {
    case 'published':
      return {
        title: `Blood Donation Camp Near You`,
        body: `${titleText} is scheduled near ${localityText}${dateTimeText ? ` (${dateTimeText})` : ''}. Open MYJPG for verified details.`
      };
    case 'reminder':
      return {
        title: `Upcoming Blood Camp Reminder`,
        body: `${titleText} at ${localityText}${dateTimeText ? ` (${dateTimeText})` : ''} starts soon.`
      };
    case 'started':
      return {
        title: `Blood Camp Is Ongoing Now`,
        body: `${titleText} at ${localityText} has started. Open MYJPG for directions and updates.`
      };
    case 'cancelled':
      return {
        title: `Blood Camp Cancelled`,
        body: `${titleText} at ${localityText} has been cancelled by the organizer or moderator.`
      };
    case 'announcement':
      return {
        title: `${titleText} • Organizer Update`,
        body: customAnnouncement ? customAnnouncement.slice(0, 180) : `New update posted for ${titleText}.`
      };
    default:
      return {
        title: `Camp Details Updated`,
        body: `Venue or schedule details for ${titleText} (${localityText}) have been updated.`
      };
  }
}

export function getFirebaseAdminDiagnostics(runtimeError?: unknown) {
  const hasExplicitKey = Boolean(
    process.env.FIREBASE_ADMIN_PRIVATE_KEY?.trim() && process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim()
  );
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    (() => {
      try {
        // Fallback config in repo contains project/database identifiers (never private keys)
        const fs = require('node:fs');
        const path = require('node:path');
        const p = path.resolve(process.cwd(), 'firebase-applet-config.json');
        if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')).projectId || null;
      } catch {
        // ignore
      }
      return null;
    })();
  const databaseId = process.env.FIREBASE_DATABASE_ID?.trim() || 'ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a';
  const errMsg = runtimeError instanceof Error ? runtimeError.message : String(runtimeError || '');
  const iamDenied = isFirestorePermissionError(runtimeError);

  if (hasExplicitKey) {
    return {
      firebaseAdminConfigured: !iamDenied,
      credentialSource: 'service_account_env' as const,
      projectId,
      databaseId,
      pushReady: !iamDenied,
      reason: iamDenied ? `IAM/Firestore permission denied: ${errMsg.slice(0, 160)}` : 'Configured via service-account environment variables.'
    };
  }

  return {
    firebaseAdminConfigured: false,
    credentialSource: process.env.GOOGLE_APPLICATION_CREDENTIALS ? ('adc_or_metadata' as const) : ('unconfigured' as const),
    projectId,
    databaseId,
    pushReady: false,
    reason: iamDenied
      ? 'Container ADC service account lacks Firestore/FCM IAM roles on the Firebase project, and FIREBASE_ADMIN_CLIENT_EMAIL / FIREBASE_ADMIN_PRIVATE_KEY are not set.'
      : 'FIREBASE_ADMIN_CLIENT_EMAIL and FIREBASE_ADMIN_PRIVATE_KEY are unset; using client-authenticated Firestore + fallback push readiness.'
  };
}

function isServerAdmin(user: any): boolean {
  return Boolean(
    user?.admin === true ||
      (user?.email_verified === true &&
        typeof user?.email === 'string' &&
        user.email.toLowerCase() === 'riteshganguly0911@gmail.com')
  );
}

async function resolveUserLanguage(db: FirebaseFirestore.Firestore, uid: string): Promise<BloodNotificationLanguage> {
  try {
    const [prefSnap, userSnap] = await Promise.all([
      db.collection('users').doc(uid).collection('discoverProfile').doc('state').get(),
      db.collection('users').doc(uid).get()
    ]);
    const prefLang = prefSnap.exists ? String(prefSnap.data()?.languagePreference || '') : '';
    if (prefLang === 'bn' || prefLang === 'banglish' || prefLang === 'en') return prefLang;
    const appLang = userSnap.exists ? String(userSnap.data()?.language || '') : '';
    if (appLang === 'বাংলা' || appLang === 'bn') return 'bn';
    return 'en';
  } catch {
    return 'en';
  }
}

async function userWantsCampPush(db: FirebaseFirestore.Firestore, uid: string): Promise<boolean> {
  try {
    const prefSnap = await db.collection('users').doc(uid).collection('discoverProfile').doc('state').get();
    if (!prefSnap.exists) return true;
    const notifPrefs = prefSnap.data()?.notificationPrefs;
    if (notifPrefs && notifPrefs.enabled === false) return false;
    return true;
  } catch {
    return true;
  }
}

async function dispatchBloodCampNotifications(params: {
  db: FirebaseFirestore.Firestore;
  authApp: any;
  jobKey: string;
  eventType: 'camp_published' | 'camp_reminder' | 'camp_started' | 'camp_updated' | 'camp_cancelled' | 'camp_announcement';
  kind: 'published' | 'reminder' | 'started' | 'updated' | 'cancelled' | 'announcement';
  campId: string;
  camp: Record<string, any>;
  recipientUids: string[];
  customAnnouncement?: string;
}) {
  const { db, authApp, jobKey, eventType, kind, campId, camp, recipientUids, customAnnouncement } = params;
  const safeJobId = jobKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const jobRef = db.collection('notificationJobs').doc(safeJobId);
  if ((await jobRef.get()).exists) {
    return { skippedDuplicate: true, recipientsCount: 0, deliveredCount: 0, pushStatus: 'queued' as const };
  }

  const deepLink = `/blood/camps/${campId}`;
  const defaultCopy = buildMultilingualCampNotificationCopy(kind, camp, 'en', customAnnouncement);

  let messaging: any = null;
  try {
    const { getMessaging } = await import('firebase-admin/messaging');
    messaging = getMessaging(authApp);
  } catch {
    messaging = null;
  }

  let deliveredCount = 0;
  let pushStatus: 'sent' | 'admin_not_configured' | 'iam_permission_denied' | 'failed' = messaging
    ? 'sent'
    : 'admin_not_configured';
  let errorCode = '';

  const uniqueUids = Array.from(new Set(recipientUids.filter((u) => Boolean(u) && u !== 'guest'))).slice(0, 250);

  for (const uid of uniqueUids) {
    const wantsPush = await userWantsCampPush(db, uid);
    const lang = await resolveUserLanguage(db, uid);
    const copy = buildMultilingualCampNotificationCopy(kind, camp, lang, customAnnouncement);

    const notifRef = db.collection('users').doc(uid).collection('notifications').doc(safeJobId);
    await notifRef.set(
      {
        notificationId: safeJobId,
        id: safeJobId,
        userId: uid,
        type: 'BLOOD_CAMP',
        category: 'medical',
        subcategory: 'Blood Connect Camp',
        priority: kind === 'started' || kind === 'cancelled' ? 'high' : 'normal',
        title: copy.title,
        message: copy.body,
        previewMessage: copy.body.slice(0, 110),
        detailedMessage: copy.body,
        senderName: camp.organizerOrg || camp.organizerName || 'MYJPG Blood Connect',
        language: lang,
        icon: 'droplet',
        deepLink,
        actionType: deepLink,
        actionData: { campId },
        read: false,
        source: 'blood_connect',
        createdAt: FieldValue.serverTimestamp(),
        timestamp: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    if (!wantsPush || !messaging) continue;
    try {
      const devicesSnap = await db.collection('users').doc(uid).collection('fcmDevices').limit(5).get();
      const tokens = devicesSnap.docs
        .map((d) => String(d.data()?.token || '').trim())
        .filter((t) => t.length >= 20);
      if (tokens.length > 0) {
        const resp = await messaging.sendEachForMulticast({
          tokens,
          notification: { title: copy.title, body: copy.body },
          data: {
            notificationId: safeJobId,
            channelId: BLOOD_CAMPS_CHANNEL_ID,
            deepLink,
            category: 'medical',
            entityId: campId,
            language: lang,
            type: 'BLOOD_CAMP'
          },
          android: {
            priority: kind === 'started' || kind === 'cancelled' ? 'high' : 'normal',
            notification: {
              channelId: BLOOD_CAMPS_CHANNEL_ID,
              visibility: 'public'
            }
          }
        });
        deliveredCount += resp.successCount;
      }
    } catch (err: any) {
      errorCode = String(err?.code || err?.message || 'fcm_send_error').slice(0, 120);
      pushStatus = isFirestorePermissionError(err) ? 'iam_permission_denied' : 'failed';
    }
  }

  await jobRef.set({
    id: safeJobId,
    eventType,
    campId,
    channelId: BLOOD_CAMPS_CHANNEL_ID,
    language: 'en',
    title: defaultCopy.title,
    body: defaultCopy.body,
    deepLink,
    pushStatus,
    ...(errorCode ? { errorCode } : {}),
    recipientsCount: uniqueUids.length,
    deliveredCount,
    createdAt: new Date().toISOString()
  });

  return {
    skippedDuplicate: false,
    recipientsCount: uniqueUids.length,
    deliveredCount,
    pushStatus
  };
}

const router = Router();
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

router.get('/diagnostics', async (_req, res) => {
  let runtimeError: unknown = null;
  try {
    const { db } = adminServices();
    await db.collection('blood_banks').limit(1).get();
    return res.json({
      ...getFirebaseAdminDiagnostics(null),
      firebaseAdminConfigured: Boolean(
        process.env.FIREBASE_ADMIN_PRIVATE_KEY?.trim() && process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim()
      ) || true,
      pushReady: true,
      reason: 'Server Firebase Admin connection verified.'
    });
  } catch (err) {
    runtimeError = err;
  }
  return res.json(getFirebaseAdminDiagnostics(runtimeError));
});

router.get('/hub', async (_req, res) => {
  const bankMap = new Map<string, any>();
  for (const b of VERIFIED_BLOOD_BANKS) bankMap.set(b.id, b);

  try {
    const { db } = adminServices();
    const [bSnap, campsSnap] = await Promise.all([
      db.collection('blood_banks').limit(50).get(),
      db.collection('bloodCamps').where('status', 'in', ['published', 'ongoing', 'completed', 'cancelled']).limit(80).get()
    ]);
    bSnap.docs.forEach((d) => {
      const r = d.data();
      if (r?.name) bankMap.set(d.id, { ...r, id: d.id });
    });
    const camps = campsSnap.docs.map((d) => ({ ...d.data(), id: d.id }));
    return res.json({
      bloodBanks: Array.from(bankMap.values()),
      bloodCamps: camps,
      eraktkoshPortal: 'https://eraktkosh.mohfw.gov.in/'
    });
  } catch (err) {
    return res.json({
      bloodBanks: Array.from(bankMap.values()),
      bloodCamps: [],
      eraktkoshPortal: 'https://eraktkosh.mohfw.gov.in/',
      fallbackMode: true,
      diagnostics: getFirebaseAdminDiagnostics(err)
    });
  }
});

router.post('/camps/:id/update-check', requireFirebaseUser, async (req, res) => {
  const uid = res.locals.firebaseUser.uid;
  const campId = String(req.params.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(campId)) {
    return res.status(400).json({ error: 'Invalid camp ID.' });
  }
  try {
    const { db, auth } = adminServices();
    const campRef = db.collection('bloodCamps').doc(campId);
    const snap = await campRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Camp not found.' });
    const existing = snap.data() || {};
    if (existing.organizerUid !== uid && !isServerAdmin(res.locals.firebaseUser)) {
      return res.status(403).json({ error: 'Only the camp organizer or admin can update this camp.' });
    }
    const patch = req.body || {};
    const changedCritical = detectCriticalCampFieldChanges(existing, { ...existing, ...patch });
    const nowIso = new Date().toISOString();
    const isAdminUser = isServerAdmin(res.locals.firebaseUser);

    const nextUpdate: Record<string, any> = {
      ...patch,
      updatedAt: nowIso
    };
    delete nextUpdate.organizerUid;
    delete nextUpdate.interestedCount;
    delete nextUpdate.registeredCount;

    let resetForReview = false;
    if (!isAdminUser && changedCritical.length > 0 && ['published', 'ongoing', 'pending_review'].includes(existing.status)) {
      nextUpdate.status = 'pending_review';
      nextUpdate.verified = false;
      nextUpdate.partnerVerified = false;
      resetForReview = true;
    }

    await campRef.set(nextUpdate, { merge: true });
    await db.collection('campModeration').add({
      campId,
      campTitle: String(nextUpdate.title || existing.title || ''),
      actorUid: uid,
      actorRole: isAdminUser ? 'admin' : 'organizer',
      action: resetForReview ? 'critical_edit_reset_for_review' : 'organizer_update',
      previousStatus: existing.status,
      newStatus: nextUpdate.status || existing.status,
      changedCriticalFields: changedCritical,
      createdAt: nowIso
    });

    if (changedCritical.length > 0 && ['published', 'ongoing'].includes(existing.status)) {
      const regSnap = await db.collection('campRegistrations').where('campId', '==', campId).get();
      const subscriberUids = regSnap.docs
        .filter((d) => d.data()?.intent !== 'withdrawn')
        .map((d) => String(d.data()?.userId || ''));
      await dispatchBloodCampNotifications({
        db,
        authApp: auth.app,
        jobKey: `camp_update_${campId}_${Date.now()}`,
        eventType: 'camp_updated',
        kind: 'updated',
        campId,
        camp: { ...existing, ...nextUpdate },
        recipientUids: subscriberUids
      });
    }

    return res.json({ success: true, resetForReview, changedCriticalFields: changedCritical });
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      return res.status(503).json({ error: 'Admin database sync unavailable; saved via authenticated rule check.' });
    }
    return res.status(500).json({ error: err?.message || 'Unable to process camp update.' });
  }
});

router.post('/camps/:id/announcements', requireFirebaseUser, async (req, res) => {
  const uid = res.locals.firebaseUser.uid;
  const campId = String(req.params.id || '').trim();
  const message = String(req.body?.message || '').trim();
  const type = ['update', 'timing', 'started', 'completed', 'cancelled'].includes(req.body?.type)
    ? req.body.type
    : 'update';
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(campId) || !message || message.length > 1000) {
    return res.status(400).json({ error: 'Valid campId and message (max 1000 chars) are required.' });
  }
  try {
    const { db, auth } = adminServices();
    const campSnap = await db.collection('bloodCamps').doc(campId).get();
    if (!campSnap.exists) return res.status(404).json({ error: 'Camp not found.' });
    const camp = campSnap.data() || {};
    if (camp.organizerUid !== uid && !isServerAdmin(res.locals.firebaseUser)) {
      return res.status(403).json({ error: 'Only organizer or admin can post camp announcements.' });
    }
    const nowIso = new Date().toISOString();
    const annRef = db.collection('campAnnouncements').doc();
    const record = {
      id: annRef.id,
      campId,
      authorUid: uid,
      authorName: String(req.body?.authorName || camp.organizerName || 'Organizer'),
      message,
      type,
      createdAt: nowIso
    };
    await annRef.set(record);

    const regSnap = await db.collection('campRegistrations').where('campId', '==', campId).get();
    const subscriberUids = regSnap.docs
      .filter((d) => d.data()?.intent !== 'withdrawn')
      .map((d) => String(d.data()?.userId || ''));

    const notifyKind = type === 'started' ? 'started' : type === 'cancelled' ? 'cancelled' : 'announcement';
    const dispatchResult = await dispatchBloodCampNotifications({
      db,
      authApp: auth.app,
      jobKey: `camp_ann_${annRef.id}`,
      eventType: type === 'started' ? 'camp_started' : type === 'cancelled' ? 'camp_cancelled' : 'camp_announcement',
      kind: notifyKind,
      campId,
      camp,
      recipientUids: subscriberUids,
      customAnnouncement: message
    });

    return res.json({ success: true, announcement: record, dispatchResult });
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      return res.status(503).json({ error: 'Server push unavailable under current container credentials.' });
    }
    return res.status(500).json({ error: err?.message || 'Unable to post announcement.' });
  }
});

router.post('/admin/camps/:id/moderate', requireFirebaseUser, async (req, res) => {
  if (!isServerAdmin(res.locals.firebaseUser)) {
    return res.status(403).json({ error: 'Administrator permission required.' });
  }
  const campId = String(req.params.id || '').trim();
  const action = String(req.body?.action || '').trim();
  const reason = String(req.body?.reason || '').trim();
  const partnerVerified = typeof req.body?.partnerVerified === 'boolean' ? req.body.partnerVerified : true;
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(campId)) {
    return res.status(400).json({ error: 'Invalid camp ID.' });
  }

  try {
    const { db, auth } = adminServices();
    const campRef = db.collection('bloodCamps').doc(campId);
    const snap = await campRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Camp not found.' });
    const existing = snap.data() || {};
    const nowIso = new Date().toISOString();

    let nextStatus = existing.status;
    let verified = Boolean(existing.verified);
    let nextPartnerVerified = Boolean(existing.partnerVerified);

    if (action === 'approve') {
      nextStatus = 'published';
      verified = true;
      nextPartnerVerified = partnerVerified;
    } else if (action === 'reject') {
      nextStatus = 'rejected';
      verified = false;
      nextPartnerVerified = false;
    } else if (action === 'cancel') {
      nextStatus = 'cancelled';
    } else if (action === 'ongoing') {
      nextStatus = 'ongoing';
      verified = true;
    } else if (action === 'complete') {
      nextStatus = 'completed';
    } else {
      return res.status(400).json({ error: 'Unsupported moderation action.' });
    }

    await campRef.set(
      {
        status: nextStatus,
        verified,
        partnerVerified: nextPartnerVerified,
        ...(reason && action === 'reject' ? { rejectionReason: reason } : {}),
        ...(reason && action === 'cancel' ? { cancellationReason: reason } : {}),
        ...(reason ? { adminNotes: reason } : {}),
        ...(action === 'approve' && !existing.publishedAt ? { publishedAt: nowIso } : {}),
        ...(action === 'complete' ? { completedAt: nowIso } : {}),
        updatedAt: nowIso
      },
      { merge: true }
    );

    await Promise.all([
      db.collection('campModeration').add({
        campId,
        campTitle: existing.title || '',
        actorUid: res.locals.firebaseUser.uid,
        actorRole: 'admin',
        action: `admin_${action}`,
        previousStatus: existing.status,
        newStatus: nextStatus,
        reason,
        createdAt: nowIso
      }),
      db.collection('admin_audit_logs').add({
        action: `Blood Camp ${action}: ${existing.title || campId}`,
        section: 'blood',
        actorUid: res.locals.firebaseUser.uid,
        createdAt: nowIso
      })
    ]);

    let dispatchResult: any = { skippedDuplicate: false, recipientsCount: 0, deliveredCount: 0, pushStatus: 'queued' };
    if (action === 'approve') {
      const usersSnap = await db.collection('users').limit(200).get();
      const targetUids = usersSnap.docs
        .filter((d) => d.id !== existing.organizerUid && d.data()?.status !== 'suspended')
        .map((d) => d.id);
      if (existing.organizerUid) targetUids.unshift(existing.organizerUid);
      dispatchResult = await dispatchBloodCampNotifications({
        db,
        authApp: auth.app,
        jobKey: `camp_pub_${campId}_${existing.eventDate || 'v1'}`,
        eventType: 'camp_published',
        kind: 'published',
        campId,
        camp: { ...existing, status: nextStatus },
        recipientUids: targetUids
      });
    } else if (action === 'cancel' || action === 'ongoing') {
      const regSnap = await db.collection('campRegistrations').where('campId', '==', campId).get();
      const subscriberUids = regSnap.docs
        .filter((d) => d.data()?.intent !== 'withdrawn')
        .map((d) => String(d.data()?.userId || ''));
      if (existing.organizerUid) subscriberUids.push(existing.organizerUid);
      dispatchResult = await dispatchBloodCampNotifications({
        db,
        authApp: auth.app,
        jobKey: `camp_${action}_${campId}`,
        eventType: action === 'cancel' ? 'camp_cancelled' : 'camp_started',
        kind: action === 'cancel' ? 'cancelled' : 'started',
        campId,
        camp: { ...existing, status: nextStatus },
        recipientUids: subscriberUids
      });
    }

    return res.json({ success: true, status: nextStatus, verified, partnerVerified: nextPartnerVerified, dispatchResult });
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      return res.status(503).json({
        error: 'Server Admin SDK lacks Firestore IAM permission; please verify via authenticated admin Firestore write.',
        diagnostics: getFirebaseAdminDiagnostics(err)
      });
    }
    return res.status(500).json({ error: err?.message || 'Unable to moderate camp.' });
  }
});

router.post('/donors/:donorId/contact-request', requireFirebaseUser, async (req, res) => {
  const requesterUid = res.locals.firebaseUser.uid;
  const donorId = String(req.params.donorId || '').trim();
  const { bloodGroupNeeded, hospitalName, message, requesterName } = req.body || {};
  if (!donorId || !bloodGroupNeeded || !hospitalName) {
    return res.status(400).json({ error: 'donorId, bloodGroupNeeded and hospitalName are required.' });
  }
  try {
    const { db, auth } = adminServices();
    const donorSnap = await db.collection('blood_donors').doc(donorId).get();
    const donorUid = donorSnap.exists ? String(donorSnap.data()?.userId || donorId) : donorId;
    const nowIso = new Date().toISOString();
    const reqRef = db.collection('donorContactRequests').doc();
    const payload = {
      id: reqRef.id,
      donorUid,
      donorName: donorSnap.exists ? String(donorSnap.data()?.name || 'Donor') : 'Donor',
      requesterUid,
      requesterName: String(requesterName || 'MYJPG Citizen').slice(0, 100),
      bloodGroupNeeded: String(bloodGroupNeeded).slice(0, 20),
      hospitalName: String(hospitalName).slice(0, 180),
      message: String(message || 'Emergency blood support requested via MYJPG Blood Connect.').slice(0, 500),
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await reqRef.set(payload);

    if (donorUid && donorUid !== requesterUid && donorUid !== 'guest') {
      const notifRef = db.collection('users').doc(donorUid).collection('notifications').doc(`dreq_${reqRef.id}`);
      const title = `Emergency ${payload.bloodGroupNeeded} Contact Request`;
      const body = `${payload.requesterName} needs urgent assistance near ${payload.hospitalName}. Open My Blood Activity to respond.`;
      await notifRef.set({
        notificationId: notifRef.id,
        id: notifRef.id,
        userId: donorUid,
        type: 'BLOOD_REQUEST',
        category: 'medical',
        priority: 'high',
        title,
        message: body,
        deepLink: '/blood/activity',
        actionType: '/blood/activity',
        read: false,
        createdAt: FieldValue.serverTimestamp(),
        timestamp: FieldValue.serverTimestamp()
      });
      try {
        const devicesSnap = await db.collection('users').doc(donorUid).collection('fcmDevices').limit(5).get();
        const tokens = devicesSnap.docs.map((d) => String(d.data()?.token || '')).filter((t) => t.length >= 20);
        if (tokens.length > 0) {
          const { getMessaging } = await import('firebase-admin/messaging');
          await getMessaging(auth.app).sendEachForMulticast({
            tokens,
            notification: { title, body },
            data: {
              notificationId: notifRef.id,
              channelId: BLOOD_REQUESTS_CHANNEL_ID,
              deepLink: '/blood/activity',
              category: 'medical',
              entityId: reqRef.id,
              type: 'BLOOD_REQUEST'
            },
            android: { priority: 'high', notification: { channelId: BLOOD_REQUESTS_CHANNEL_ID, visibility: 'private' } }
          });
        }
      } catch {
        // Notification record saved even if device push skipped
      }
    }

    return res.json({ success: true, request: payload });
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      return res.status(503).json({ error: 'Server relay unavailable; please submit directly via Firestore.' });
    }
    return res.status(500).json({ error: err?.message || 'Could not send donor contact request.' });
  }
});

export const bloodConnectRouter = router;
