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
import { assertProductionOperation } from '../lib/developerTestMode';
import type {
  HealthCamp,
  HealthCampStatus,
  CampAnnouncement,
  CampAnnouncementType,
  CampModerationLog,
  CampReport,
  HealthCampRegistration,
  HealthCampRegistrationIntent
} from '../types/healthConnect';

import heroIllustrationUrl from '../assets/images/blood_connect_hero_1798017209173.jpg';
import defaultCampPosterUrl from '../assets/images/blood_camp_default_poster_1798017209265.jpg';

export const HEALTH_HERO_ILLUSTRATION = heroIllustrationUrl;
export const DEFAULT_HEALTH_POSTER = defaultCampPosterUrl;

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
  existingCamp: Partial<HealthCamp> | null | undefined,
  nextCamp: Partial<HealthCamp>
): string[] {
  if (!existingCamp) return [];
  const changed: string[] = [];
  for (const field of CRITICAL_HEALTH_CAMP_FIELDS) {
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

export async function compressHealthCampImageFile(file: File, maxWidth = 1200, quality = 0.78): Promise<string> {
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

  if (typeof navigator !== 'undefined' && navigator.onLine && auth.currentUser && storage) {
    try {
      const resp = await fetch(dataUrl);
      const blob = await resp.blob();
      const storageRef = ref(storage, `health-camps/${auth.currentUser.uid}/${Date.now()}.jpg`);
      await Promise.race([
        uploadBytes(storageRef, blob, { contentType: 'image/jpeg' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6500))
      ]);
      const remoteUrl = await getDownloadURL(storageRef);
      if (remoteUrl) return remoteUrl;
    } catch {
      // Fallback
    }
  }

  return dataUrl;
}

export function subscribePublicHealthCamps(
  onData: (camps: HealthCamp[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!db) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'healthCamps'),
    where('status', 'in', ['published', 'ongoing', 'completed', 'cancelled']),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as HealthCamp), id: d.id }));
      list.sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('[healthConnect] public camps subscription error:', err);
    }
  );
}

export function subscribeMyOrganizedHealthCamps(
  uid: string | null | undefined,
  onData: (camps: HealthCamp[]) => void
): () => void {
  if (!db || !uid) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'healthCamps'), where('organizerUid', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as HealthCamp), id: d.id }));
      list.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeAllHealthCampsForAdmin(onData: (camps: HealthCamp[]) => void): () => void {
  if (!db) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'healthCamps'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as HealthCamp), id: d.id }));
      list.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeHealthCampById(campId: string, onData: (camp: HealthCamp | null) => void): () => void {
  if (!db || !campId) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'healthCamps', campId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snap.data() as HealthCamp), id: snap.id });
    },
    () => onData(null)
  );
}

export function subscribeHealthCampAnnouncements(campId: string, onData: (list: CampAnnouncement[]) => void): () => void {
  if (!db || !campId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'healthCampAnnouncements'), where('campId', '==', campId), limit(50));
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

export function subscribeUserHealthCampRegistrations(
  uid: string | null | undefined,
  onData: (map: Record<string, HealthCampRegistration>) => void
): () => void {
  if (!db || !uid) {
    onData({});
    return () => {};
  }
  const q = query(collection(db, 'healthCampRegistrations'), where('userId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, HealthCampRegistration> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as HealthCampRegistration;
        if (data?.campId) map[data.campId] = { ...data, id: d.id };
      });
      onData(map);
    },
    () => onData({})
  );
}

export async function saveCommunityHealthCamp(params: {
  existingCamp?: HealthCamp | null;
  draft: Omit<
    HealthCamp,
    'id' | 'status' | 'verified' | 'partnerVerified' | 'interestedCount' | 'registeredCount' | 'createdAt' | 'updatedAt' | 'postEventPhotos'
  >;
  submitForReview: boolean;
}): Promise<{ id: string; resetForReview: boolean }> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first to organize a health camp.');

  const nowIso = new Date().toISOString();
  const { existingCamp, draft, submitForReview } = params;
  const targetStatus: HealthCampStatus = submitForReview ? 'pending_review' : 'draft';

  if (existingCamp) {
    const changedCritical = detectCriticalHealthCampChanges(existingCamp, draft);
    const campRef = doc(db, 'healthCamps', existingCamp.id);
    const requiresReModeration = changedCritical.length > 0 && ['published', 'ongoing', 'pending_review'].includes(existingCamp.status);
    const finalStatus: HealthCampStatus = requiresReModeration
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
      await addDoc(collection(db, 'healthCampModeration'), {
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
    } catch (err: any) {
      throw new Error(err?.message || 'Failed to update health camp.');
    }

    return { id: existingCamp.id, resetForReview: requiresReModeration };
  }

  const newDoc = doc(collection(db, 'healthCamps'));
  const record: HealthCamp = {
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
    await addDoc(collection(db, 'healthCampModeration'), {
      campId: newDoc.id,
      campTitle: record.title,
      actorUid: uid,
      actorRole: 'organizer',
      action: submitForReview ? 'submitted_for_review' : 'saved_draft',
      newStatus: targetStatus,
      createdAt: nowIso
    });
  } catch (err: any) {
    throw new Error(err?.message || 'Failed to create health camp.');
  }

  return { id: newDoc.id, resetForReview: false };
}

export async function setHealthCampRegistrationIntent(params: {
  camp: HealthCamp;
  userName: string;
  nextIntent: HealthCampRegistrationIntent;
  reminderSet?: boolean;
}): Promise<void> {
  assertProductionOperation();
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to register or express interest.');

  const { camp, userName, nextIntent, reminderSet } = params;
  const regId = `${camp.id}_${uid}`;
  const regRef = doc(db, 'healthCampRegistrations', regId);
  const campRef = doc(db, 'healthCamps', camp.id);
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const [regSnap, campSnap] = await Promise.all([tx.get(regRef), tx.get(campRef)]);
      if (!campSnap.exists()) throw new Error('Health camp no longer exists.');
      const cData = campSnap.data() as HealthCamp;
      const prevIntent: HealthCampRegistrationIntent | null = regSnap.exists()
        ? (regSnap.data()?.intent as HealthCampRegistrationIntent)
        : null;

      let nextInterested = Number(cData.interestedCount || 0);
      let nextRegistered = Number(cData.registeredCount || 0);

      if (prevIntent === 'interested') nextInterested = Math.max(0, nextInterested - 1);
      if (prevIntent === 'registered') nextRegistered = Math.max(0, nextRegistered - 1);

      if (nextIntent === 'interested') nextInterested += 1;
      if (nextIntent === 'registered') nextRegistered += 1;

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
          consentNoteAccepted: nextIntent === 'registered',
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
  } catch (err: any) {
    throw new Error(err?.message || 'Failed to update camp registration.');
  }
}

export async function adminModerateHealthCamp(params: {
  camp: HealthCamp;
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
      const resp = await fetch(apiUrl(`/api/health-connect/admin/camps/${encodeURIComponent(params.camp.id)}/moderate`), {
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
      // Fallback
    }
  }

  const nowIso = new Date().toISOString();
  const nextStatus: HealthCampStatus =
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
    await updateDoc(doc(db, 'healthCamps', params.camp.id), {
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

    await addDoc(collection(db, 'healthCampModeration'), {
      campId: params.camp.id,
      campTitle: params.camp.title,
      actorUid: uid,
      actorRole: 'admin',
      action: `admin_${params.action}`,
      previousStatus: params.camp.status,
      newStatus: nextStatus,
      reason: params.reason || '',
      createdAt: nowIso
    });

    return { serverPushAttempted: false, pushStatus: 'admin_not_configured' };
  } catch (err: any) {
    throw new Error(err?.message || 'Moderation update failed.');
  }
}

export function buildHealthCampIcsContent(camp: HealthCamp): string {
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
    'PRODID:-//MYJPG//Health Connect//EN',
    'BEGIN:VEVENT',
    `UID:${camp.id}@myjpg.jalpaiguri`,
    `DTSTART:${compactDate}T${toUtcTime(camp.startTime)}`,
    `DTEND:${compactDate}T${toUtcTime(camp.endTime)}`,
    `SUMMARY:${escapeIcs(camp.title)}`,
    `LOCATION:${escapeIcs(`${camp.venueName}, ${camp.address}, ${camp.locality}`)}`,
    `DESCRIPTION:${escapeIcs(`Organized by ${camp.organizerOrg}. Partner hospital: ${camp.partnerHospitalName}. MYJPG coordinates health & vaccination camp discovery.`)}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}

export function buildGoogleCalendarUrl(camp: HealthCamp): string {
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
    `Organized by ${camp.organizerOrg}. Partner hospital: ${camp.partnerHospitalName}.`
  );
  return url.toString();
}
