import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  limit
} from '../lib/firestore';
import { auth, db, storage } from '../lib/firebase';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { apiUrl } from '../lib/apiUrl';
import { assertProductionOperation, isDeveloperTestMode } from '../lib/developerTestMode';
import type {
  BloodCamp,
  BloodCampStatus,
  BloodHelpResponse,
  CampAnnouncement,
  CampAnnouncementType,
  CampModerationLog,
  CampRegistration,
  CampRegistrationIntent,
  CampReport,
  DonationHistoryRecord,
  DonorContactRequest,
  NotificationJob
} from '../types/bloodConnect';

import heroIllustrationUrl from '../assets/images/blood_connect_hero_1798017209173.jpg';
import defaultCampPosterUrl from '../assets/images/blood_camp_default_poster_1798017209265.jpg';

export const BLOOD_HERO_ILLUSTRATION = heroIllustrationUrl;
export const DEFAULT_CAMP_POSTER = defaultCampPosterUrl;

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

export function detectCriticalCampChanges(
  existingCamp: Partial<BloodCamp> | null | undefined,
  nextCamp: Partial<BloodCamp>
): string[] {
  if (!existingCamp) return [];
  const changed: string[] = [];
  for (const field of CRITICAL_CAMP_FIELDS) {
    const prevVal = (existingCamp as any)[field] ?? '';
    const nextVal = (nextCamp as any)[field] ?? '';
    if (typeof prevVal === 'number' || typeof nextVal === 'number') {
      if (Number(prevVal) !== Number(nextVal)) changed.push(field);
    } else if (String(prevVal).trim() !== String(nextVal).trim()) {
      changed.push(field);
    }
  }
  return changed;
}

export function maskPhoneNumber(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 4) return 'Protected contact';
  return `••••••${digits.slice(-4)}`;
}

export function handleBloodConnectError(error: unknown, operationType: string, path: string | null): never {
  const payload = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null
    }
  };
  console.error('Firestore Error:', JSON.stringify(payload));
  throw new Error(JSON.stringify(payload));
}

export async function compressCampImageFile(file: File, maxWidth = 1200, quality = 0.78): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a valid PNG, JPG, or WebP image file.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB.');
  }

  const bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });

  const scale = Math.min(1, maxWidth / Math.max(1, bitmap.width));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image compression canvas unavailable.');
  ctx.drawImage(bitmap, 0, 0, width, height);

  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  if (dataUrl.length > 520_000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.58);
  }
  if (dataUrl.length > 720_000) {
    throw new Error('Compressed image is still too large. Please choose a smaller banner.');
  }

  // Try Firebase Storage upload when online and authenticated; gracefully keep compact JPEG data URL if unavailable
  if (typeof navigator !== 'undefined' && navigator.onLine && auth.currentUser && storage) {
    try {
      const resp = await fetch(dataUrl);
      const blob = await resp.blob();
      const storageRef = ref(storage, `blood-camps/${auth.currentUser.uid}/${Date.now()}.jpg`);
      await Promise.race([
        uploadBytes(storageRef, blob, { contentType: 'image/jpeg' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6500))
      ]);
      const remoteUrl = await getDownloadURL(storageRef);
      if (remoteUrl) return remoteUrl;
    } catch {
      // Fallback safely to compact JPEG data URL
    }
  }

  return dataUrl;
}

export function subscribePublicBloodCamps(
  onData: (camps: BloodCamp[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!db) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'bloodCamps'),
    where('status', 'in', ['published', 'ongoing', 'completed', 'cancelled']),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as BloodCamp), id: d.id }));
      list.sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('[bloodConnect] public camps subscription error:', err);
    }
  );
}

export function subscribeMyOrganizedCamps(
  uid: string | null | undefined,
  onData: (camps: BloodCamp[]) => void
): () => void {
  if (!db || !uid) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'bloodCamps'), where('organizerUid', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as BloodCamp), id: d.id }));
      list.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeAllBloodCampsForAdmin(onData: (camps: BloodCamp[]) => void): () => void {
  if (!db) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'bloodCamps'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as BloodCamp), id: d.id }));
      list.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeCampById(campId: string, onData: (camp: BloodCamp | null) => void): () => void {
  if (!db || !campId) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'bloodCamps', campId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snap.data() as BloodCamp), id: snap.id });
    },
    () => onData(null)
  );
}

export function subscribeCampAnnouncements(campId: string, onData: (list: CampAnnouncement[]) => void): () => void {
  if (!db || !campId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'campAnnouncements'), where('campId', '==', campId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as CampAnnouncement), id: d.id }));
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items);
    },
    () => onData([])
  );
}

export function subscribeUserCampRegistrations(
  uid: string | null | undefined,
  onData: (map: Record<string, CampRegistration>) => void
): () => void {
  if (!db || !uid) {
    onData({});
    return () => {};
  }
  const q = query(collection(db, 'campRegistrations'), where('userId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, CampRegistration> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as CampRegistration;
        if (data?.campId) map[data.campId] = { ...data, id: d.id };
      });
      onData(map);
    },
    () => onData({})
  );
}

export async function saveCommunityBloodCamp(params: {
  existingCamp?: BloodCamp | null;
  draft: Omit<
    BloodCamp,
    'id' | 'status' | 'verified' | 'partnerVerified' | 'interestedCount' | 'registeredCount' | 'createdAt' | 'updatedAt' | 'postEventPhotos'
  >;
  submitForReview: boolean;
}): Promise<{ id: string; resetForReview: boolean }> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first to organize a blood donation camp.');

  const nowIso = new Date().toISOString();
  const { existingCamp, draft, submitForReview } = params;
  const targetStatus: BloodCampStatus = submitForReview ? 'pending_review' : 'draft';

  if (existingCamp) {
    const changedCritical = detectCriticalCampChanges(existingCamp, draft);
    const campRef = doc(db, 'bloodCamps', existingCamp.id);
    const requiresReModeration = changedCritical.length > 0 && ['published', 'ongoing', 'pending_review'].includes(existingCamp.status);
    const finalStatus: BloodCampStatus = requiresReModeration
      ? submitForReview
        ? 'pending_review'
        : 'draft'
      : existingCamp.status === 'published' || existingCamp.status === 'ongoing'
        ? existingCamp.status
        : targetStatus;

    const payload: Record<string, any> = {
      ...draft,
      organizerUid: existingCamp.organizerUid,
      status: finalStatus,
      verified: requiresReModeration ? false : existingCamp.verified,
      partnerVerified: requiresReModeration ? false : existingCamp.partnerVerified,
      interestedCount: existingCamp.interestedCount || 0,
      registeredCount: existingCamp.registeredCount || 0,
      updatedAt: nowIso
    };

    try {
      await updateDoc(campRef, payload);
      await addDoc(collection(db, 'campModeration'), {
        campId: existingCamp.id,
        campTitle: draft.title,
        actorUid: uid,
        actorRole: 'organizer',
        action: requiresReModeration ? 'critical_edit_reset_for_review' : 'organizer_update',
        previousStatus: existingCamp.status,
        newStatus: finalStatus,
        changedCriticalFields: changedCritical,
        createdAt: nowIso
      });
    } catch (err) {
      handleBloodConnectError(err, 'update', `bloodCamps/${existingCamp.id}`);
    }

    if (auth.currentUser) {
      auth.currentUser.getIdToken().then((token) =>
        fetch(apiUrl(`/api/blood-connect/camps/${encodeURIComponent(existingCamp.id)}/update-check`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload)
        }).catch(() => {})
      );
    }

    return { id: existingCamp.id, resetForReview: requiresReModeration };
  }

  const newDoc = doc(collection(db, 'bloodCamps'));
  const record: BloodCamp = {
    ...draft,
    id: newDoc.id,
    organizerUid: uid,
    postEventPhotos: [],
    expiryDate: draft.eventDate,
    status: targetStatus,
    verified: false,
    partnerVerified: false,
    interestedCount: 0,
    registeredCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  try {
    await setDoc(newDoc, record);
    await addDoc(collection(db, 'campModeration'), {
      campId: newDoc.id,
      campTitle: record.title,
      actorUid: uid,
      actorRole: 'organizer',
      action: submitForReview ? 'submitted_for_review' : 'saved_draft',
      newStatus: targetStatus,
      createdAt: nowIso
    });
    if (submitForReview) {
      await addDoc(collection(db, 'adminNotifications'), {
        type: 'CAMP_REVIEW',
        title: 'New Blood Camp Submitted for Verification',
        message: `${record.title} by ${record.organizerOrg} (${record.locality}, ${record.eventDate}) requires partner verification.`,
        actorUid: uid,
        actorName: record.organizerName,
        entityId: newDoc.id,
        entityType: 'bloodCamp',
        read: false,
        createdAt: nowIso
      }).catch(() => {});
    }
  } catch (err) {
    handleBloodConnectError(err, 'create', `bloodCamps/${newDoc.id}`);
  }

  return { id: newDoc.id, resetForReview: false };
}

export async function setCampRegistrationIntent(params: {
  camp: BloodCamp;
  userName: string;
  nextIntent: CampRegistrationIntent;
  reminderSet?: boolean;
}): Promise<void> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to express interest or register.');

  const { camp, userName, nextIntent, reminderSet } = params;
  const regId = `${camp.id}_${uid}`;
  const regRef = doc(db, 'campRegistrations', regId);
  const campRef = doc(db, 'bloodCamps', camp.id);
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const [regSnap, campSnap] = await Promise.all([tx.get(regRef), tx.get(campRef)]);
      if (!campSnap.exists()) throw new Error('Camp no longer exists.');
      const cData = campSnap.data() as BloodCamp;
      const prevIntent: CampRegistrationIntent | null = regSnap.exists()
        ? (regSnap.data()?.intent as CampRegistrationIntent)
        : null;

      let nextInterested = Number(cData.interestedCount || 0);
      let nextRegistered = Number(cData.registeredCount || 0);

      if (prevIntent === 'interested') nextInterested = Math.max(0, nextInterested - 1);
      if (prevIntent === 'donor_intent') nextRegistered = Math.max(0, nextRegistered - 1);

      if (nextIntent === 'interested') nextInterested += 1;
      if (nextIntent === 'donor_intent') nextRegistered += 1;

      tx.set(
        regRef,
        {
          id: regId,
          campId: camp.id,
          campTitle: camp.title,
          campDate: camp.eventDate,
          userId: uid,
          userName: userName || 'Community Member',
          intent: nextIntent,
          reminderSet: reminderSet ?? (regSnap.exists() ? Boolean(regSnap.data()?.reminderSet) : nextIntent !== 'withdrawn'),
          consentNoteAccepted: nextIntent === 'donor_intent',
          createdAt: regSnap.exists() ? String(regSnap.data()?.createdAt || nowIso) : nowIso,
          updatedAt: nowIso
        },
        { merge: true }
      );

      tx.update(campRef, {
        interestedCount: nextInterested,
        registeredCount: nextRegistered,
        updatedAt: nowIso
      });
    });
  } catch (err) {
    handleBloodConnectError(err, 'write', `campRegistrations/${regId}`);
  }
}

export async function toggleCampReminder(camp: BloodCamp, enabled: boolean, userName: string): Promise<void> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to set camp reminders.');
  const regId = `${camp.id}_${uid}`;
  const regRef = doc(db, 'campRegistrations', regId);
  const nowIso = new Date().toISOString();
  try {
    const existing = await getDoc(regRef);
    await setDoc(
      regRef,
      {
        id: regId,
        campId: camp.id,
        campTitle: camp.title,
        campDate: camp.eventDate,
        userId: uid,
        userName: userName || 'Member',
        intent: existing.exists() ? existing.data()?.intent || 'interested' : 'interested',
        reminderSet: enabled,
        createdAt: existing.exists() ? existing.data()?.createdAt || nowIso : nowIso,
        updatedAt: nowIso
      },
      { merge: true }
    );
  } catch (err) {
    handleBloodConnectError(err, 'write', `campRegistrations/${regId}`);
  }
}

export async function postCampAnnouncement(params: {
  campId: string;
  authorName: string;
  message: string;
  type: CampAnnouncementType;
}): Promise<{ pushed: boolean }> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required.');

  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch(apiUrl(`/api/blood-connect/camps/${encodeURIComponent(params.campId)}/announcements`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(params)
      });
      if (resp.ok) {
        const json = await resp.json().catch(() => ({}));
        return { pushed: json?.dispatchResult?.pushStatus === 'sent' };
      }
    } catch {
      // Fallback to direct authenticated Firestore write
    }
  }

  try {
    await addDoc(collection(db, 'campAnnouncements'), {
      campId: params.campId,
      authorUid: uid,
      authorName: params.authorName,
      message: params.message.trim(),
      type: params.type,
      createdAt: new Date().toISOString()
    });
    return { pushed: false };
  } catch (err) {
    handleBloodConnectError(err, 'create', 'campAnnouncements');
  }
}

export async function organizerUpdateCampLifecycle(params: {
  camp: BloodCamp;
  nextStatus?: BloodCampStatus;
  cancellationReason?: string;
  registrationClosed?: boolean;
  confirmedDonationsCount?: number | null;
  confirmedByPartnerName?: string;
  postEventPhotos?: string[];
  organizerName: string;
}): Promise<void> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required.');

  const { camp, nextStatus, cancellationReason, registrationClosed, confirmedDonationsCount, confirmedByPartnerName, postEventPhotos, organizerName } = params;
  const nowIso = new Date().toISOString();
  const campRef = doc(db, 'bloodCamps', camp.id);
  const updatePayload: Record<string, any> = { updatedAt: nowIso };
  if (nextStatus) updatePayload.status = nextStatus;
  if (typeof registrationClosed === 'boolean') updatePayload.registrationClosed = registrationClosed;
  if (cancellationReason) updatePayload.cancellationReason = cancellationReason;
  if (typeof confirmedDonationsCount === 'number' && Number.isFinite(confirmedDonationsCount)) {
    updatePayload.confirmedDonationsCount = Math.max(0, Math.round(confirmedDonationsCount));
  }
  if (confirmedByPartnerName !== undefined) updatePayload.confirmedByPartnerName = confirmedByPartnerName;
  if (Array.isArray(postEventPhotos)) updatePayload.postEventPhotos = postEventPhotos.slice(0, 6);
  if (nextStatus === 'completed') updatePayload.completedAt = nowIso;

  try {
    await updateDoc(campRef, updatePayload);
    await addDoc(collection(db, 'campModeration'), {
      campId: camp.id,
      campTitle: camp.title,
      actorUid: uid,
      actorRole: 'organizer',
      action: nextStatus ? `organizer_set_${nextStatus}` : 'organizer_lifecycle_update',
      previousStatus: camp.status,
      newStatus: nextStatus || camp.status,
      reason: cancellationReason || '',
      createdAt: nowIso
    });
  } catch (err) {
    handleBloodConnectError(err, 'update', `bloodCamps/${camp.id}`);
  }

  if (nextStatus === 'ongoing' || nextStatus === 'cancelled' || nextStatus === 'completed') {
    const autoMsg =
      nextStatus === 'ongoing'
        ? `${camp.title} is now live at ${camp.venueName}.`
        : nextStatus === 'cancelled'
          ? `Camp cancelled${cancellationReason ? `: ${cancellationReason}` : '.'}`
          : `Camp completed. Thank you to all volunteers and partner staff at ${camp.partnerBloodBankName}.`;
    await postCampAnnouncement({
      campId: camp.id,
      authorName: organizerName,
      message: autoMsg,
      type: nextStatus === 'ongoing' ? 'started' : nextStatus
    }).catch(() => {});
  }
}

export async function adminModerateBloodCamp(params: {
  camp: BloodCamp;
  action: 'approve' | 'reject' | 'cancel' | 'ongoing' | 'complete';
  reason?: string;
  partnerVerified?: boolean;
}): Promise<{ serverPushAttempted: boolean; pushStatus?: string }> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin sign-in required.');

  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch(apiUrl(`/api/blood-connect/admin/camps/${encodeURIComponent(params.camp.id)}/moderate`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: params.action,
          reason: params.reason || '',
          partnerVerified: params.partnerVerified ?? true
        })
      });
      if (resp.ok) {
        const json = await resp.json().catch(() => ({}));
        return { serverPushAttempted: true, pushStatus: json?.dispatchResult?.pushStatus };
      }
    } catch {
      // Fallback to authenticated admin Firestore writes when server Admin IAM is unavailable
    }
  }

  const nowIso = new Date().toISOString();
  const nextStatus: BloodCampStatus =
    params.action === 'approve'
      ? 'published'
      : params.action === 'reject'
        ? 'rejected'
        : params.action === 'cancel'
          ? 'cancelled'
          : params.action === 'ongoing'
            ? 'ongoing'
            : 'completed';

  try {
    await updateDoc(doc(db, 'bloodCamps', params.camp.id), {
      status: nextStatus,
      verified: params.action === 'approve' || params.action === 'ongoing' ? true : params.action === 'reject' ? false : params.camp.verified,
      partnerVerified: params.action === 'approve' ? (params.partnerVerified ?? true) : params.action === 'reject' ? false : params.camp.partnerVerified,
      ...(params.reason && params.action === 'reject' ? { rejectionReason: params.reason } : {}),
      ...(params.reason && params.action === 'cancel' ? { cancellationReason: params.reason } : {}),
      ...(params.reason ? { adminNotes: params.reason } : {}),
      ...(params.action === 'approve' && !params.camp.publishedAt ? { publishedAt: nowIso } : {}),
      ...(params.action === 'complete' ? { completedAt: nowIso } : {}),
      updatedAt: nowIso
    });

    await Promise.all([
      addDoc(collection(db, 'campModeration'), {
        campId: params.camp.id,
        campTitle: params.camp.title,
        actorUid: uid,
        actorRole: 'admin',
        action: `admin_${params.action}`,
        previousStatus: params.camp.status,
        newStatus: nextStatus,
        reason: params.reason || '',
        createdAt: nowIso
      }),
      addDoc(collection(db, 'admin_audit_logs'), {
        action: `Blood Camp ${params.action}: ${params.camp.title}`,
        section: 'blood',
        actorUid: uid,
        createdAt: nowIso
      })
    ]);

    if (params.camp.organizerUid) {
      const notifRef = doc(db, 'users', params.camp.organizerUid, 'notifications', `camp_mod_${params.camp.id}_${Date.now()}`);
      await setDoc(notifRef, {
        notificationId: notifRef.id,
        id: notifRef.id,
        userId: params.camp.organizerUid,
        type: 'BLOOD_CAMP',
        category: 'medical',
        title: params.action === 'approve' ? `Camp Verified & Published` : `Camp Moderation Update`,
        message:
          params.action === 'approve'
            ? `"${params.camp.title}" is now live in Blood Connect.`
            : `"${params.camp.title}" status updated to ${nextStatus}${params.reason ? `: ${params.reason}` : '.'}`,
        deepLink: `/blood/camps/${params.camp.id}`,
        actionType: `/blood/camps/${params.camp.id}`,
        read: false,
        createdAt: serverTimestamp(),
        timestamp: serverTimestamp()
      }).catch(() => {});
    }

    return { serverPushAttempted: false, pushStatus: 'admin_not_configured' };
  } catch (err) {
    handleBloodConnectError(err, 'update', `bloodCamps/${params.camp.id}`);
  }
}

export async function reportBloodCamp(params: {
  campId: string;
  campTitle: string;
  reason: string;
  details: string;
}): Promise<void> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to submit a report.');
  try {
    await addDoc(collection(db, 'campReports'), {
      campId: params.campId,
      campTitle: params.campTitle,
      reporterUid: uid,
      reason: params.reason.trim(),
      details: params.details.trim(),
      status: 'open',
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    handleBloodConnectError(err, 'create', 'campReports');
  }
}

export async function offerHelpForBloodRequest(params: {
  requestId: string;
  helperName: string;
  helperLocality: string;
  bloodGroup?: string;
  note: string;
}): Promise<BloodHelpResponse> {
  if (isDeveloperTestMode()) {
    assertProductionOperation();
  }
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first to respond to an urgent blood request.');
  const nowIso = new Date().toISOString();
  const newDoc = doc(collection(db, 'bloodHelpResponses'));
  const record: BloodHelpResponse = {
    id: newDoc.id,
    requestId: params.requestId,
    helperUid: uid,
    helperName: params.helperName || 'Community Volunteer',
    helperLocality: params.helperLocality || 'Jalpaiguri',
    bloodGroup: params.bloodGroup || '',
    note: params.note.trim(),
    consentConfirmed: true,
    status: 'offered',
    createdAt: nowIso
  };
  try {
    await setDoc(newDoc, record);
    return record;
  } catch (err) {
    handleBloodConnectError(err, 'create', `bloodHelpResponses/${newDoc.id}`);
  }
}

export async function requestDonorContactConsent(params: {
  donorUid: string;
  donorName: string;
  requesterName: string;
  bloodGroupNeeded: string;
  hospitalName: string;
  message: string;
}): Promise<DonorContactRequest> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first to send a contact request.');

  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch(apiUrl(`/api/blood-connect/donors/${encodeURIComponent(params.donorUid)}/contact-request`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(params)
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.request) return json.request as DonorContactRequest;
      }
    } catch {
      // Fallback to authenticated Firestore create
    }
  }

  const nowIso = new Date().toISOString();
  const refDoc = doc(collection(db, 'donorContactRequests'));
  const record: DonorContactRequest = {
    id: refDoc.id,
    donorUid: params.donorUid,
    donorName: params.donorName,
    requesterUid: uid,
    requesterName: params.requesterName,
    bloodGroupNeeded: params.bloodGroupNeeded,
    hospitalName: params.hospitalName,
    message: params.message,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso
  };
  try {
    await setDoc(refDoc, record);
    return record;
  } catch (err) {
    handleBloodConnectError(err, 'create', `donorContactRequests/${refDoc.id}`);
  }
}

export async function recordDonationEntry(params: {
  centreName: string;
  donatedDate: string;
  component: string;
  campId?: string;
  campTitle?: string;
  notes?: string;
}): Promise<DonationHistoryRecord> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required.');
  const nowIso = new Date().toISOString();
  const newRef = doc(collection(db, 'donationHistory'));
  const record: DonationHistoryRecord = {
    id: newRef.id,
    userId: uid,
    campId: params.campId,
    campTitle: params.campTitle,
    centreName: params.centreName.trim(),
    donatedDate: params.donatedDate,
    component: params.component,
    notes: params.notes?.trim() || '',
    createdAt: nowIso
  };
  try {
    await setDoc(newRef, record);
    return record;
  } catch (err) {
    handleBloodConnectError(err, 'create', `donationHistory/${newRef.id}`);
  }
}

export async function fetchAdminModerationData(): Promise<{
  logs: CampModerationLog[];
  reports: CampReport[];
  jobs: NotificationJob[];
}> {
  if (!db) return { logs: [], reports: [], jobs: [] };
  const [logsSnap, reportsSnap, jobsSnap] = await Promise.all([
    getDocs(query(collection(db, 'campModeration'), limit(60))).catch(() => ({ docs: [] } as any)),
    getDocs(query(collection(db, 'campReports'), limit(60))).catch(() => ({ docs: [] } as any)),
    getDocs(query(collection(db, 'notificationJobs'), limit(60))).catch(() => ({ docs: [] } as any))
  ]);
  const sortDesc = <T extends { createdAt?: string }>(items: T[]) =>
    items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return {
    logs: sortDesc(logsSnap.docs.map((d: any) => ({ ...d.data(), id: d.id }))),
    reports: sortDesc(reportsSnap.docs.map((d: any) => ({ ...d.data(), id: d.id }))),
    jobs: sortDesc(jobsSnap.docs.map((d: any) => ({ ...d.data(), id: d.id })))
  };
}

export function buildCampIcsContent(camp: BloodCamp): string {
  const compactDate = camp.eventDate.replace(/-/g, '');
  const toUtcTime = (hhmm: string) => {
    const [h = '09', m = '00'] = hhmm.split(':');
    return `${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  };
  const escapeIcs = (str: string) =>
    String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MYJPG//Blood Connect//EN',
    'BEGIN:VEVENT',
    `UID:${camp.id}@myjpg.jalpaiguri`,
    `DTSTART:${compactDate}T${toUtcTime(camp.startTime)}`,
    `DTEND:${compactDate}T${toUtcTime(camp.endTime)}`,
    `SUMMARY:${escapeIcs(camp.title)}`,
    `LOCATION:${escapeIcs(`${camp.venueName}, ${camp.address}, ${camp.locality}`)}`,
    `DESCRIPTION:${escapeIcs(`Organized by ${camp.organizerOrg}. Partner blood centre: ${camp.partnerBloodBankName}. MYJPG does not verify medical donor eligibility; eligibility is screened onsite by partner blood centre doctors.`)}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}

export function buildGoogleCalendarUrl(camp: BloodCamp): string {
  const compactDate = camp.eventDate.replace(/-/g, '');
  const toTime = (hhmm: string) => `${hhmm.replace(':', '').padEnd(4, '0')}00`;
  const dates = `${compactDate}T${toTime(camp.startTime)}/${compactDate}T${toTime(camp.endTime)}`;
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', camp.title);
  url.searchParams.set('dates', dates);
  url.searchParams.set('location', `${camp.venueName}, ${camp.address}, ${camp.locality}`);
  url.searchParams.set(
    'details',
    `Organized by ${camp.organizerOrg}. Partner blood centre: ${camp.partnerBloodBankName}. Note: Medical screening is conducted onsite by the partner blood centre.`
  );
  return url.toString();
}
