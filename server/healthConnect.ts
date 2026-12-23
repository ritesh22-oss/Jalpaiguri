import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices, isFirestorePermissionError } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import type { HealthNotificationLanguage } from '../src/types/healthConnect';

export const HEALTH_CAMPS_CHANNEL_ID = 'myjpg_health_camps';

export const CRITICAL_HEALTH_CAMP_FIELDS = [
  'venueName',
  'address',
  'locality',
  'lat',
  'lng',
  'eventDate',
  'startTime',
  'endTime',
  'partnerHospitalName',
  'partnerHospitalId',
  'vaccineName'
] as const;

export function detectCriticalHealthCampChanges(
  existingCamp: Record<string, any>,
  incomingCamp: Record<string, any>
): string[] {
  const changed: string[] = [];
  for (const key of CRITICAL_HEALTH_CAMP_FIELDS) {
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

export function buildMultilingualHealthNotificationCopy(
  kind: 'published' | 'reminder' | 'started' | 'updated' | 'cancelled' | 'announcement',
  camp: { title?: string; locality?: string; eventDate?: string; startTime?: string; venueName?: string; category?: string },
  language: HealthNotificationLanguage = 'en',
  customAnnouncement?: string
): { title: string; body: string } {
  const titleText = String(camp.title || 'Health & Vaccination Camp').trim().slice(0, 90);
  const localityText = String(camp.locality || camp.venueName || 'Jalpaiguri').trim().slice(0, 60);
  const dateTimeText = [camp.eventDate, camp.startTime].filter(Boolean).join(' · ').slice(0, 40);

  if (language === 'bn') {
    switch (kind) {
      case 'published':
        return {
          title: `নিকটবর্তী স্বাস্থ্য শিবির: ${titleText}`,
          body: `আপনার কাছাকাছি একটি স্বাস্থ্য বা টিকাদান শিবিরের আয়োজন করা হচ্ছে (${localityText}${dateTimeText ? ` • ${dateTimeText}` : ''})। বিস্তারিত জানতে MYJPG খুলুন।`
        };
      case 'reminder':
        return {
          title: `আসন্ন স্বাস্থ্য শিবিরের রিমাইন্ডার`,
          body: `আপনি যে স্বাস্থ্য শিবিরে আগ্রহ দেখিয়েছেন তা ${dateTimeText || 'শীঘ্রই'} ${localityText}-এ শুরু হতে চলেছে।`
        };
      case 'started':
        return {
          title: `স্বাস্থ্য শিবির এখন চলছে`,
          body: `${titleText} (${localityText}) এখন শুরু হয়েছে।`
        };
      case 'cancelled':
        return {
          title: `স্বাস্থ্য শিবির বাতিল হয়েছে`,
          body: `${titleText} (${localityText}) বাতিল করা হয়েছে। বিস্তারিত আপডেটের জন্য MYJPG দেখুন।`
        };
      case 'announcement':
        return {
          title: `${titleText} • আয়োজকের আপডেট`,
          body: customAnnouncement ? customAnnouncement.slice(0, 180) : `${titleText} সম্পর্কে একটি নতুন আপডেট যুক্ত হয়েছে।`
        };
      default:
        return {
          title: `স্বাস্থ্য শিবিরের তথ্য আপডেট`,
          body: `${titleText} (${localityText})-এর সময় বা স্থানের তথ্য আপডেট করা হয়েছে।`
        };
    }
  }

  if (language === 'banglish') {
    switch (kind) {
      case 'published':
        return {
          title: `Nearby Health Camp: ${titleText}`,
          body: `Tomar kachakachi ekta health ba vaccination camp hobe (${localityText}${dateTimeText ? ` • ${dateTimeText}` : ''}). Details dekhe nao!`
        };
      case 'reminder':
        return {
          title: `Health Camp Reminder: ${titleText}`,
          body: `Tomar interested health camp ${dateTimeText || 'soon'} ${localityText}-e shuru hochhe. MYJPG khule details dekhe nao.`
        };
      case 'started':
        return {
          title: `Health Camp Live Now`,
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
        title: `Health & Vaccination Camp Near You`,
        body: `${titleText} is scheduled near ${localityText}${dateTimeText ? ` (${dateTimeText})` : ''}. Open MYJPG for verified details.`
      };
    case 'reminder':
      return {
        title: `Upcoming Health Camp Reminder`,
        body: `${titleText} at ${localityText}${dateTimeText ? ` (${dateTimeText})` : ''} starts soon.`
      };
    case 'started':
      return {
        title: `Health Camp Is Ongoing Now`,
        body: `${titleText} at ${localityText} has started. Open MYJPG for directions and updates.`
      };
    case 'cancelled':
      return {
        title: `Health Camp Cancelled`,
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

export function getHealthAdminDiagnostics(runtimeError?: unknown) {
  const hasExplicitKey = Boolean(
    process.env.FIREBASE_ADMIN_PRIVATE_KEY?.trim() && process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim()
  );
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    (() => {
      try {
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
      ? 'Container ADC service account lacks Firestore/FCM IAM roles on the Firebase project.'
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

const router = Router();

router.get('/diagnostics', (_req, res) => {
  const diag = getHealthAdminDiagnostics();
  return res.json(diag);
});

router.post('/admin/camps/:id/moderate', requireFirebaseUser, async (req, res) => {
  const caller = res.locals.firebaseUser;
  if (!isServerAdmin(caller)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }

  const campId = String(req.params.id || '').trim();
  const { action, reason, partnerVerified } = req.body || {};
  if (!campId || !['approve', 'reject', 'cancel', 'ongoing', 'complete'].includes(action)) {
    return res.status(400).json({ error: 'Valid camp ID and moderation action required.' });
  }

  const { db } = adminServices();
  const nowIso = new Date().toISOString();

  try {
    const campRef = db.collection('healthCamps').doc(campId);
    const campSnap = await campRef.get();
    if (!campSnap.exists) {
      return res.status(404).json({ error: 'Health camp not found.' });
    }
    const campData = campSnap.data() as Record<string, any>;
    const prevStatus = campData.status || 'draft';

    const nextStatus =
      action === 'approve'
        ? 'published'
        : action === 'reject'
          ? 'rejected'
          : action === 'cancel'
            ? 'cancelled'
            : action === 'ongoing'
              ? 'ongoing'
              : 'completed';

    const updatePayload: Record<string, any> = {
      status: nextStatus,
      verified: action === 'approve' || action === 'ongoing' ? true : action === 'reject' ? false : campData.verified,
      partnerVerified: action === 'approve' ? (partnerVerified ?? true) : action === 'reject' ? false : campData.partnerVerified,
      updatedAt: nowIso,
      ...(reason && action === 'reject' ? { rejectionReason: reason } : {}),
      ...(reason && action === 'cancel' ? { cancellationReason: reason } : {}),
      ...(reason ? { adminNotes: reason } : {}),
      ...(action === 'approve' && !campData.publishedAt ? { publishedAt: nowIso } : {}),
      ...(action === 'complete' ? { completedAt: nowIso } : {})
    };

    await campRef.update(updatePayload);

    await db.collection('healthCampModeration').add({
      campId,
      campTitle: campData.title || '',
      actorUid: caller.uid,
      actorRole: 'admin',
      action: `admin_${action}`,
      previousStatus: prevStatus,
      newStatus: nextStatus,
      reason: reason || '',
      createdAt: nowIso
    });

    await db.collection('admin_audit_logs').add({
      action: `Health Camp ${action}: ${campData.title || campId}`,
      section: 'health',
      actorUid: caller.uid,
      createdAt: nowIso
    });

    // Notify organizer
    if (campData.organizerUid) {
      const notifRef = db.collection('users').doc(campData.organizerUid).collection('notifications').doc();
      await notifRef.set({
        notificationId: notifRef.id,
        id: notifRef.id,
        userId: campData.organizerUid,
        type: 'HEALTH_CAMP',
        category: 'medical',
        title: action === 'approve' ? 'Health Camp Verified & Published' : 'Health Camp Moderation Update',
        message:
          action === 'approve'
            ? `"${campData.title}" is now live in MYJPG Health.`
            : `"${campData.title}" status updated to ${nextStatus}${reason ? `: ${reason}` : '.'}`,
        deepLink: `/medical/camps/${campId}`,
        actionType: `/medical/camps/${campId}`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
        timestamp: FieldValue.serverTimestamp()
      });
    }

    // Broadcast FCM notification if published
    let pushStatus = 'admin_not_configured';
    if (nextStatus === 'published') {
      try {
        const { getMessaging } = await import('firebase-admin/messaging');
        const messaging = getMessaging();
        const payloadCopy = buildMultilingualHealthNotificationCopy('published', campData, 'en');
        await messaging.send({
          topic: 'myjpg_health_camps',
          notification: { title: payloadCopy.title, body: payloadCopy.body },
          data: {
            channelId: HEALTH_CAMPS_CHANNEL_ID,
            deepLink: `/medical/camps/${campId}`,
            category: 'medical',
            entityId: campId,
            type: 'HEALTH_CAMP_PUBLISHED'
          },
          android: {
            priority: 'normal',
            notification: { channelId: HEALTH_CAMPS_CHANNEL_ID, sound: 'default' }
          }
        });
        pushStatus = 'sent';
      } catch (fcmErr: any) {
        pushStatus = isFirestorePermissionError(fcmErr) ? 'iam_permission_denied' : 'failed';
      }
    }

    return res.json({ success: true, nextStatus, dispatchResult: { pushStatus } });
  } catch (err: any) {
    const diag = getHealthAdminDiagnostics(err);
    return res.status(500).json({ error: err?.message || 'Admin moderation failed', diagnostics: diag });
  }
});

export const healthConnectRouter = router;
