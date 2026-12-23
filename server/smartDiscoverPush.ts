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
const MAX_DEVICES_PER_USER = 5;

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
  meta: { platform?: string; appVersion?: string }
): Promise<{ ok: boolean; deviceId?: string; storageMode: 'firestore' | 'memory' }> {
  const deviceId = hashFcmToken(token);
  try {
    const { db } = adminServices();
    const devicesRef = db.collection('users').doc(uid).collection('fcmDevices');
    await devicesRef.doc(deviceId).set(
      {
        deviceId,
        token: token.trim(),
        platform: String(meta.platform || 'android').slice(0, 24),
        appVersion: String(meta.appVersion || '').slice(0, 24),
        updatedAt: FieldValue.serverTimestamp(),
        lastSeenMs: Date.now()
      },
      { merge: true }
    );

    // Keep legacy user.fcmTokens list capped and clean for compatibility with City Pulse sender.
    await db
      .collection('users')
      .doc(uid)
      .set({ fcmTokens: FieldValue.arrayUnion(token.trim()) }, { merge: true });

    // Prune oldest devices if user exceeds MAX_DEVICES_PER_USER.
    const existing = await devicesRef.orderBy('lastSeenMs', 'desc').get();
    if (existing.size > MAX_DEVICES_PER_USER) {
      const batch = db.batch();
      existing.docs.slice(MAX_DEVICES_PER_USER).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    return { ok: true, deviceId, storageMode: 'firestore' };
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return { ok: true, deviceId, storageMode: 'memory' };
    }
    throw err;
  }
}

export async function unregisterUserFcmDevice(
  uid: string,
  token: string
): Promise<{ ok: boolean; storageMode: 'firestore' | 'memory' }> {
  const deviceId = hashFcmToken(token);
  try {
    const { db } = adminServices();
    await db.collection('users').doc(uid).collection('fcmDevices').doc(deviceId).delete();
    await db
      .collection('users')
      .doc(uid)
      .set({ fcmTokens: FieldValue.arrayRemove(token.trim()) }, { merge: true });
    return { ok: true, storageMode: 'firestore' };
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return { ok: true, storageMode: 'memory' };
    }
    throw err;
  }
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
  let authApp: ReturnType<typeof adminServices>['auth']['app'];
  try {
    const services = adminServices();
    db = services.db;
    authApp = services.auth.app;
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
      db.collection('restaurants').limit(80).get(),
      db.collection('shops').limit(80).get(),
      db.collection('workers').limit(80).get(),
      db.collection('jobs').limit(60).get(),
      db.collection('rentals').limit(40).get()
    ]);

    const rawSources = {
      restaurants: restSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
      shops: shopSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })),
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

    const { getMessaging } = await import('firebase-admin/messaging');
    const messaging = getMessaging(authApp);

    for (const userDoc of userDocs) {
      outcome.evaluated += 1;
      const uid = userDoc.id;
      const userData = (userDoc.data() || {}) as Record<string, any>;
      if (userData.status === 'suspended') {
        outcome.skipped += 1;
        recordReason(outcome.reasons, 'user_suspended');
        continue;
      }

      const [profileSnap, devicesSnap, logSnap] = await Promise.all([
        db.collection('users').doc(uid).collection('discoverProfile').doc('state').get(),
        db.collection('users').doc(uid).collection('fcmDevices').limit(MAX_DEVICES_PER_USER).get(),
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

      const tokens = devicesSnap.docs
        .map((d) => ({ id: d.id, token: String(d.data()?.token || '').trim() }))
        .filter((d) => isValidFcmTokenFormat(d.token));

      let pushStatus: 'delivered' | 'queued' | 'no_device_tokens' | 'failed' = tokens.length > 0 ? 'queued' : 'no_device_tokens';

      if (tokens.length > 0) {
        try {
          const response = await messaging.sendEachForMulticast({
            tokens: tokens.map((t) => t.token),
            notification: {
              title: copy.notificationTitle,
              body: copy.notificationBody
            },
            data: {
              notificationId: idempotencyKey,
              channelId: FCM_RECOMMENDATION_CHANNEL_ID,
              deepLink: topRec.deepLink,
              category: topRec.candidate.category,
              entityId: topRec.id,
              language,
              type: 'SMART_DISCOVER'
            },
            android: {
              priority: 'normal',
              notification: {
                channelId: FCM_RECOMMENDATION_CHANNEL_ID,
                visibility: 'private', // Lock-screen privacy-friendly preview
                defaultSound: false
              }
            }
          });

          const invalidBatch = db.batch();
          let anyInvalid = false;
          response.responses.forEach((resp, idx) => {
            if (!resp.success) {
              const code = String(resp.error?.code || '');
              if (
                code.includes('registration-token-not-registered') ||
                code.includes('invalid-argument')
              ) {
                invalidBatch.delete(db.collection('users').doc(uid).collection('fcmDevices').doc(tokens[idx].id));
                outcome.invalidTokensRemoved += 1;
                anyInvalid = true;
              }
            }
          });
          if (anyInvalid) {
            await invalidBatch.commit().catch(() => {});
          }

          if (response.successCount > 0) {
            pushStatus = 'delivered';
            outcome.sent += 1;
            options?.recordMetric?.(topRec.candidate.category, 'notificationsSent');
          } else {
            pushStatus = 'failed';
            outcome.failures += 1;
            options?.recordMetric?.(topRec.candidate.category, 'deliveryFailures');
          }
        } catch {
          pushStatus = 'failed';
          outcome.failures += 1;
          options?.recordMetric?.(topRec.candidate.category, 'deliveryFailures');
        }
      } else {
        // Still record inside the in-app Notification Centre even if no native device token is registered yet.
        pushStatus = 'no_device_tokens';
        outcome.sent += 1;
      }

      const meta = CATEGORY_LABELS[topRec.candidate.category];
      await notifRef.set({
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
        deliveryStatus: pushStatus,
        source: 'smart_discover_v2',
        createdAt: FieldValue.serverTimestamp(),
        timestamp: FieldValue.serverTimestamp()
      });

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

