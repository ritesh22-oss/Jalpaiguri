import { queryPublicBusinesses } from './marketplace';
import { marketplaceAdapters } from '../src/utils/marketplaceAdapters';
import { createNotificationOnce } from './notificationRecord';
import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices, isFirestorePermissionError } from './firebaseAdmin';
import { VERIFIED_JALPAIGURI_BANKS_AND_ATMS } from '../src/data/banksData';
import { EDUCATIONAL_INSTITUTIONS } from '../src/data/educationData';
import { VERIFIED_ENHANCED_SCHEMES } from '../src/data/governmentSchemesData';
import { CORRIDORS } from '../src/data/transportData';
import {
  CATEGORY_LABELS,
  DiscoverCategoryId,
  DiscoverConfig,
  DiscoverUserProfile
} from '../src/types/discover';
import {
  buildDiscoverCandidates,
  evaluateNotificationEligibility,
  getIstParts,
  rankDiscoverRecommendations,
  resolveEffectiveLanguage
} from '../src/utils/smartDiscoverEngine';
import { generateContextualCopy } from './smartDiscoverCopy';

export const FCM_RECOMMENDATION_CHANNEL_ID = 'myjpg_recommendations';


export function hashFcmToken(token: string): string {
  return createHash('sha256').update(token.trim()).digest('hex').slice(0, 32);
}

export function isValidFcmTokenFormat(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length >= 32 && trimmed.length <= 4096 && !/\s/.test(trimmed);
}

export async function registerUserFcmDevice(
  uid: string,
  token: string,
  meta: { platform?: string; appVersion?: string; installationKey?: string }
) {
  const { db } = adminServices();
  const deviceId = hashFcmToken(token);
  const owner = db.collection('_pushDeviceOwners').doc(deviceId);
  const user = db.collection('users').doc(uid);
  const installation = meta.installationKey ? db.collection('_pushInstallations').doc(hashFcmToken(meta.installationKey)) : null;
  await db.runTransaction(async tx => {
    const old = installation ? (await tx.get(installation)).data() : null;
    const profile = await tx.get(user);
    const previous = (await tx.get(owner)).get('uid');
    if (profile.exists && (profile.get('fcmTokens') || profile.get('fcmToken'))) tx.update(user, {fcmTokens: FieldValue.delete(), fcmToken: FieldValue.delete()});
    if (previous && previous !== uid) tx.delete(db.collection('users').doc(previous).collection('fcmDevices').doc(deviceId));
    if (installation) {
      if (old && (old.uid !== uid || old.deviceId !== deviceId)) {
        tx.delete(db.collection('users').doc(old.uid).collection('fcmDevices').doc(old.deviceId));
      }
      tx.set(installation,{uid,deviceId});
    }
    tx.set(owner, {uid});
    tx.set(user.collection('fcmDevices').doc(deviceId), {
      deviceId, token, installationId: installation?.id || null, platform: 'android', status: 'active',
      appVersion: String(meta.appVersion || '').slice(0, 24),
      updatedAt: FieldValue.serverTimestamp(), lastSeenMs: Date.now()
    }, {merge: true});
  });
  return {ok: true, deviceId, storageMode: 'firestore'};
}

// A previously authenticated installation can rotate only its own active registration.
export async function rotateDeviceToken(key: string, uid: string, token: string) {
  const {db} = adminServices();
  const installation = db.collection('_pushInstallations').doc(hashFcmToken(key));
  return db.runTransaction(async tx => {
    const binding = await tx.get(installation);
    if (!binding.exists || binding.get('uid') !== uid) return false;
    const previousId = binding.get('deviceId');
    const user = db.collection('users').doc(uid);
    const previous = user.collection('fcmDevices').doc(previousId);
    const owners = db.collection('_pushDeviceOwners');
    const nextId = hashFcmToken(token);
    const [old, owner] = await tx.getAll(previous, owners.doc(previousId));
    if (!old.exists || old.get('installationId') !== installation.id || owner.get('uid') !== uid) return false;
    if (previousId === nextId) return true;
    const [destination, nextOwner] = await tx.getAll(user.collection('fcmDevices').doc(nextId), owners.doc(nextId));
    if (destination.exists || nextOwner.exists && nextOwner.get('uid') !== uid) return false;
    tx.delete(previous);
    tx.delete(owner.ref);
    tx.set(owners.doc(nextId), {uid});
    tx.update(installation, {deviceId:nextId});
    tx.create(destination.ref, {...old.data(), token, deviceId:nextId, updatedAt:FieldValue.serverTimestamp(), lastSeenMs:Date.now()});
    return true;
  });
}

export async function unregisterUserFcmDevice(uid: string, token: string) {
  const { db } = adminServices();
  const deviceId = hashFcmToken(token);
  const owner = db.collection('_pushDeviceOwners').doc(deviceId);
  await db.runTransaction(async tx => {
    const current = await tx.get(owner);
    if (current.get('uid') === uid) tx.delete(owner);
    tx.delete(db.collection('users').doc(uid).collection('fcmDevices').doc(deviceId));
  });
  return {ok: true, storageMode: 'firestore'};
}

export interface EvaluatePushOutcome {
  evaluated: number;
  sent: number;
  skipped: number;
  failures: number;
  invalidTokensRemoved: number;
  reasons: Record<string, number>;
  storageMode: 'firestore' | 'memory';
}

function recordReason(map: Record<string, number>, key: string) {
  map[key] = (map[key] || 0) + 1;
}

/**
 * Evaluate and send Smart Discover 2.0 personalized recommendation notifications via FCM HTTP v1.
 * Respects kill switch, quiet hours (21:00–08:00 IST), 1/day, 4/week, 12h gap, confidence threshold,
 * minor exclusion, opt-in consent, privacy-friendly lock-screen text, idempotency, and token cleanup.
 */
export async function evaluateAndSendRecommendationNotifications(
  config: DiscoverConfig,
  options?: { targetUid?: string; dryRun?: boolean; recordMetric?: (cat: DiscoverCategoryId, ev: 'notificationsSent' | 'deliveryFailures') => void }
): Promise<EvaluatePushOutcome> {
  const outcome: EvaluatePushOutcome = {
    evaluated: 0,
    sent: 0,
    skipped: 0,
    failures: 0,
    invalidTokensRemoved: 0,
    reasons: {},
    storageMode: 'firestore'
  };

  if (config.killSwitch) {
    recordReason(outcome.reasons, 'kill_switch_active');
    return outcome;
  }
  if (!config.enabled || !config.notificationPolicy.enabled) {
    recordReason(outcome.reasons, 'policy_disabled');
    return outcome;
  }

  let db: ReturnType<typeof adminServices>['db'];
  try {
    const services = adminServices();
    db = services.db;
  } catch {
    outcome.storageMode = 'memory';
    recordReason(outcome.reasons, 'admin_unavailable');
    return outcome;
  }

  const nowMs = Date.now();
  const ist = getIstParts(new Date(nowMs));
  const timeBucket =
    ist.hour >= 6 && ist.hour < 11
      ? 'morning'
      : ist.hour >= 11 && ist.hour < 16
        ? 'afternoon'
        : ist.hour >= 16 && ist.hour < 21
          ? 'evening'
          : 'night';

  try {
    // Load active candidate pools once per batch.
    const [restSnap, shopSnap, workerSnap, jobSnap, rentalSnap] = await Promise.all([
      queryPublicBusinesses(db, 'food', { limit: 60 }).catch(() => ({ listings: [] })),
      queryPublicBusinesses(db, 'shop', { limit: 60 }).catch(() => ({ listings: [] })),
      db.collection('workers').limit(80).get(),
      db.collection('jobs').limit(60).get(),
      db.collection('rentals').limit(40).get()
    ]);

    const rawSources = {
      ...marketplaceAdapters([...restSnap.listings, ...shopSnap.listings], (id, media) => `/api/marketplace/listings/${id}/media/${media}`),
      workers: workerSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
      jobs: jobSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
      rentals: rentalSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
      banks: VERIFIED_JALPAIGURI_BANKS_AND_ATMS,
      education: EDUCATIONAL_INSTITUTIONS,
      corridors: CORRIDORS,
      schemes: VERIFIED_ENHANCED_SCHEMES
    };

    const userDocs = options?.targetUid
      ? [await db.collection('users').doc(options.targetUid).get()].filter((d) => d.exists)
      : (await db.collection('users').limit(250).get()).docs;



    for (const userDoc of userDocs) {
      outcome.evaluated += 1;
      const uid = userDoc.id;
      const userData = (userDoc.data() || {}) as Record<string, any>;
      if (userData.status === 'suspended') {
        outcome.skipped += 1;
        recordReason(outcome.reasons, 'user_suspended');
        continue;
      }

      const [profileSnap, logSnap] = await Promise.all([
        db.collection('users').doc(uid).collection('discoverProfile').doc('state').get(),
        db.collection('users').doc(uid).collection('discoverNotificationLog').doc('state').get()
      ]);

      if (!profileSnap.exists) {
        outcome.skipped += 1;
        recordReason(outcome.reasons, 'no_discover_profile');
        continue;
      }

      const profile = profileSnap.data() as DiscoverUserProfile;
      const log = (logSnap.exists ? logSnap.data() : {}) as {
        lastSentAtMs?: number;
        dayKey?: string;
        dayCount?: number;
        weekKey?: string;
        weekCount?: number;
        recentCategories?: DiscoverCategoryId[];
      };

      const userLat = Number(userData?.location?.lat);
      const userLng = Number(userData?.location?.lng);
      const userLocality = String(userData?.locality || userData?.location?.locality || 'Jalpaiguri');
      const candidates = buildDiscoverCandidates(
        {
          ...rawSources,
          userLocation: {
            lat: Number.isFinite(userLat) ? userLat : undefined,
            lng: Number.isFinite(userLng) ? userLng : undefined,
            locality: userLocality
          }
        },
        config,
        nowMs
      );

      const recs = rankDiscoverRecommendations({
        candidates,
        profile,
        config,
        userLocality,
        appIsBengali: userData?.language === 'bn',
        nowMs
      });
      const topRec = recs.find((r) => r.qualifiesForPush) || recs[0] || null;

      const check = evaluateNotificationEligibility({
        policy: config.notificationPolicy,
        userPrefs: profile.notificationPrefs,
        isMinorProfile: profile.isMinorProfile,
        killSwitch: config.killSwitch,
        recommendation: topRec,
        lastSentAtMs: log.lastSentAtMs,
        sentTodayCount: log.dayKey === ist.dayKey ? log.dayCount || 0 : 0,
        sentThisWeekCount: log.weekKey === ist.weekKey ? log.weekCount || 0 : 0,
        recentSentCategories: log.recentCategories || [],
        nowMs
      });

      if (!check.eligible || !topRec) {
        outcome.skipped += 1;
        recordReason(outcome.reasons, check.reason);
        continue;
      }

      const language = resolveEffectiveLanguage(
        profile.languagePreference,
        userData?.language === 'bn',
        config.defaultLanguage
      );
      const copy = await generateContextualCopy({
        candidateId: topRec.id,
        category: topRec.candidate.category,
        approvedListingName: topRec.candidate.kind === 'listing' ? topRec.candidate.title : undefined,
        generalLocality: topRec.candidate.locality || userLocality,
        timeBucket,
        verifiedAttributes: topRec.distanceText ? [topRec.distanceText] : [],
        language,
        approvedReason: language === 'bn' ? topRec.reasonBn : language === 'banglish' ? topRec.reasonBanglish : topRec.reasonEn,
        recentHeadlines: profile.recentHeadlines,
        geminiEnabled: config.geminiCopyEnabled,
        safetyRules: config.safetyRules
      });

      const idempotencyKey = `discover_${ist.dayKey}_${topRec.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
      const notifRef = db.collection('users').doc(uid).collection('notifications').doc(idempotencyKey);
      if ((await notifRef.get()).exists) {
        outcome.skipped += 1;
        recordReason(outcome.reasons, 'duplicate_idempotency');
        continue;
      }

      if (options?.dryRun) {
        outcome.sent += 1;
        recordReason(outcome.reasons, 'dry_run_eligible');
        continue;
      }

      const meta = CATEGORY_LABELS[topRec.candidate.category];
      const queued = await createNotificationOnce(notifRef, {
        notificationId: idempotencyKey,
        id: idempotencyKey,
        userId: uid,
        type: 'RECOMMENDATION',
        category: 'recommendation',
        subcategory: meta.en,
        priority: 'normal',
        title: copy.notificationTitle,
        message: copy.notificationBody,
        previewMessage: copy.notificationBody.slice(0, 110),
        detailedMessage: copy.notificationBody,
        senderName: 'MYJPG Smart Discover',
        language,
        icon: 'sparkles',
        deepLink: topRec.deepLink,
        actionType: topRec.deepLink,
        actionData: { entityId: topRec.id, category: topRec.candidate.category, ...(topRec.candidate.routeParams || {}) },
        primaryAction: {
          label: copy.actionLabel,
          actionType: topRec.deepLink,
          actionData: { entityId: topRec.id, category: topRec.candidate.category, ...(topRec.candidate.routeParams || {}) }
        },
        read: false,
        deliveryStatus: 'queued',
        source: 'smart_discover_v2',
        createdAt: FieldValue.serverTimestamp(),
        timestamp: FieldValue.serverTimestamp()
      });

      if (!queued) continue;
      await db
        .collection('users')
        .doc(uid)
        .collection('discoverNotificationLog')
        .doc('state')
        .set(
          {
            lastSentAtMs: nowMs,
            dayKey: ist.dayKey,
            dayCount: (log.dayKey === ist.dayKey ? log.dayCount || 0 : 0) + 1,
            weekKey: ist.weekKey,
            weekCount: (log.weekKey === ist.weekKey ? log.weekCount || 0 : 0) + 1,
            recentCategories: [topRec.candidate.category, ...(log.recentCategories || [])].slice(0, 5),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
    }
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      outcome.storageMode = 'memory';
      recordReason(outcome.reasons, 'firestore_permission_denied');
      return outcome;
    }
    outcome.failures += 1;
    recordReason(outcome.reasons, 'evaluation_error');
  }

  return outcome;
}

/**
 * Periodic server-side Smart Discover push notification evaluator.
 * Runs in Node server mode (never during tests or stateless serverless builds),
 * enforces quiet hours, opt-in consent, daily/weekly caps, and stops quietly if Firebase Admin IAM is absent.
 */
export function startDiscoverNotificationScheduler(
  getConfig: () => Promise<DiscoverConfig>,
  options?: {
    intervalMs?: number;
    recordMetric?: (cat: DiscoverCategoryId, ev: 'notificationsSent' | 'deliveryFailures') => void;
    onEvaluated?: (outcome: EvaluatePushOutcome) => void;
  }
): () => void {
  if (process.env.VERCEL || process.env.NODE_ENV === 'test') {
    return () => {};
  }

  let stopped = false;
  let running = false;
  const intervalMs = Math.max(5 * 60_000, options?.intervalMs ?? 30 * 60_000);

  const tick = async () => {
    if (stopped || running) return;
    running = true;
    try {
      const cfg = await getConfig();
      const outcome = await evaluateAndSendRecommendationNotifications(cfg, {
        recordMetric: options?.recordMetric
      });
      options?.onEvaluated?.(outcome);
      if (
        outcome.reasons.admin_unavailable ||
        outcome.reasons.firestore_permission_denied
      ) {
        stopped = true;
      }
    } catch {
      // Never crash background server loop
    } finally {
      running = false;
    }
  };

  const warmup = setTimeout(() => {
    void tick();
  }, 45_000);
  if (typeof warmup.unref === 'function') warmup.unref();

  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();

  return () => {
    stopped = true;
    clearTimeout(warmup);
    clearInterval(timer);
  };
}

