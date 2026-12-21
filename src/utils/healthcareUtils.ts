import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../lib/firebase';
import {
  AvailabilityResult,
  ConsultationSchedule,
  ConsultationSession,
  DAYS_OF_WEEK,
  DayOfWeekKey,
  DoctorProfile,
  HealthcareEstablishment,
  HealthcareFacilityType
} from '../types/healthcare';

export {
  JALPAIGURI_HEALTH_LOCALITIES,
  classifyDoctorSpecialty,
  facilityTypeLabel
} from './healthcareShared';

export function getKolkataNow(): {
  dayKey: DayOfWeekKey;
  tomorrowKey: DayOfWeekKey;
  dateStr: string;
  tomorrowDateStr: string;
  minutesNow: number;
  dayIndex: number;
} {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const mapWd: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6
  };
  const dayIndex = mapWd[parts.weekday || 'Mon'] ?? 0;
  const tomorrowIdx = (dayIndex + 1) % 7;
  const hour = Number(parts.hour || 0) % 24;
  const minute = Number(parts.minute || 0);

  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tParts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    })
      .formatToParts(tomorrow)
      .map((p) => [p.type, p.value])
  );

  return {
    dayKey: DAYS_OF_WEEK[dayIndex].key,
    tomorrowKey: DAYS_OF_WEEK[tomorrowIdx].key,
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
    tomorrowDateStr: `${tParts.year}-${tParts.month}-${tParts.day}`,
    minutesNow: hour * 60 + minute,
    dayIndex
  };
}

export function timeToMinutes(hhmm?: string): number | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return null;
  const [h, m] = hhmm.trim().split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function formatTime12h(hhmm?: string): string {
  const mins = timeToMinutes(hhmm);
  if (mins === null) return hhmm || '—';
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function formatSessionRange(session: ConsultationSession): string {
  return `${formatTime12h(session.startTime)} – ${formatTime12h(session.endTime)}${
    session.appointmentOnly ? ' (By Appt.)' : ''
  }`;
}

/**
 * Computes weekly consultation availability strictly from doctor chamber schedules
 * in Asia/Kolkata timezone. Never treats pharmacy/hospital hours as doctor availability.
 */
export function computeDoctorAvailability(schedules: ConsultationSchedule[]): AvailabilityResult {
  const published = schedules.filter((s) => s.status === 'published');
  if (published.length === 0) {
    return {
      status: 'unconfirmed',
      labelEn: 'Schedule not confirmed',
      labelBn: 'সময়সূচি নিশ্চিত নয়',
      badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      todaySessions: [],
      nextSessionText: 'Call chamber to confirm visiting schedule',
      isConfirmedLive: false
    };
  }

  const { dayKey, tomorrowKey, dateStr, tomorrowDateStr, minutesNow, dayIndex } = getKolkataNow();

  const activeExceptionsToday = published.flatMap((s) =>
    (s.exceptions || []).filter((ex) => ex.date === dateStr)
  );
  const hasAllCancelledToday =
    activeExceptionsToday.length > 0 &&
    activeExceptionsToday.every((ex) => ex.type === 'leave' || ex.type === 'cancelled' || ex.type === 'holiday');

  const todaySessions: ConsultationSession[] = [];
  let confirmedLive = false;

  for (const sched of published) {
    const ex = (sched.exceptions || []).find((e) => e.date === dateStr);
    if (ex) {
      if (ex.type === 'leave' || ex.type === 'cancelled' || ex.type === 'holiday') continue;
      if (ex.type === 'modified' && Array.isArray(ex.customSessions)) {
        todaySessions.push(...ex.customSessions);
        if (sched.confirmedAvailability) confirmedLive = true;
        continue;
      }
    }
    const daySess = sched.weekly?.[dayKey];
    if (Array.isArray(daySess) && daySess.length > 0) {
      todaySessions.push(...daySess);
      if (sched.confirmedAvailability) confirmedLive = true;
    }
  }

  if (todaySessions.length === 0 && hasAllCancelledToday) {
    const note = activeExceptionsToday.find((e) => e.note)?.note;
    return {
      status: 'temporarily_unavailable',
      labelEn: 'Temporarily unavailable',
      labelBn: 'সাময়িকভাবে অনুপস্থিত',
      badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
      todaySessions: [],
      nextSessionText: note || 'Leave / schedule cancellation today. Call to confirm.',
      isConfirmedLive: false
    };
  }

  if (todaySessions.length > 0) {
    todaySessions.sort((a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0));
    const inNow = todaySessions.find((s) => {
      const start = timeToMinutes(s.startTime);
      const end = timeToMinutes(s.endTime);
      return start !== null && end !== null && minutesNow >= start && minutesNow <= end;
    });

    if (inNow) {
      return {
        status: 'in_hours',
        labelEn: confirmedLive ? 'Within confirmed hours' : 'Scheduled now (Call to confirm)',
        labelBn: confirmedLive ? 'নিশ্চিত সময়সূচির মধ্যে' : 'নির্ধারিত সময় (কল করে নিশ্চিত করুন)',
        badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
        todaySessions,
        nextSessionText: formatSessionRange(inNow),
        isConfirmedLive: confirmedLive
      };
    }

    const upcomingToday = todaySessions.find((s) => (timeToMinutes(s.startTime) ?? 9999) > minutesNow);
    return {
      status: 'scheduled_today',
      labelEn: 'Scheduled today',
      labelBn: 'আজ নির্ধারিত',
      badgeClass: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200',
      todaySessions,
      nextSessionText: upcomingToday
        ? `Today ${formatSessionRange(upcomingToday)}`
        : `Earlier today: ${formatSessionRange(todaySessions[0])}`,
      isConfirmedLive: confirmedLive
    };
  }

  // Check tomorrow
  const tomorrowSessions: ConsultationSession[] = [];
  for (const sched of published) {
    const ex = (sched.exceptions || []).find((e) => e.date === tomorrowDateStr);
    if (ex && (ex.type === 'leave' || ex.type === 'cancelled' || ex.type === 'holiday')) continue;
    if (ex && ex.type === 'modified' && ex.customSessions) {
      tomorrowSessions.push(...ex.customSessions);
      continue;
    }
    const daySess = sched.weekly?.[tomorrowKey];
    if (Array.isArray(daySess) && daySess.length > 0) tomorrowSessions.push(...daySess);
  }

  if (tomorrowSessions.length > 0) {
    tomorrowSessions.sort((a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0));
    return {
      status: 'scheduled_tomorrow',
      labelEn: 'Scheduled tomorrow',
      labelBn: 'আগামীকাল নির্ধারিত',
      badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-200',
      todaySessions: [],
      nextSessionText: `Tomorrow ${formatSessionRange(tomorrowSessions[0])}`,
      isConfirmedLive: false
    };
  }

  // Find next scheduled day within next 7 days
  for (let offset = 2; offset <= 7; offset++) {
    const nextDay = DAYS_OF_WEEK[(dayIndex + offset) % 7];
    const nextSessions: ConsultationSession[] = [];
    for (const sched of published) {
      const ds = sched.weekly?.[nextDay.key];
      if (Array.isArray(ds)) nextSessions.push(...ds);
    }
    if (nextSessions.length > 0) {
      nextSessions.sort((a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0));
      return {
        status: 'not_scheduled_today',
        labelEn: 'Not scheduled today',
        labelBn: 'আজ বসেন না',
        badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        todaySessions: [],
        nextSessionText: `Next: ${nextDay.label} ${formatSessionRange(nextSessions[0])}`,
        isConfirmedLive: false
      };
    }
  }

  return {
    status: 'unconfirmed',
    labelEn: 'Schedule not confirmed',
    labelBn: 'সময়সূচি নিশ্চিত নয়',
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    todaySessions: [],
    nextSessionText: 'Call chamber to confirm visiting schedule',
    isConfirmedLive: false
  };
}

export interface ScheduleConflict {
  day: DayOfWeekKey;
  sessionA: ConsultationSession;
  sessionB: ConsultationSession;
  locationAName: string;
  locationBName: string;
  sameChamber: boolean;
}

/**
 * Validates weekly schedules for overlapping times inside a single chamber
 * OR across two different consultation chambers for the same doctor.
 */
export function detectScheduleConflicts(
  candidate: ConsultationSchedule,
  existingSchedulesForDoctor: ConsultationSchedule[]
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const others = existingSchedulesForDoctor.filter(
    (s) => s.id !== candidate.id && s.status !== 'archived'
  );

  for (const dayMeta of DAYS_OF_WEEK) {
    const day = dayMeta.key;
    const candSessions = candidate.weekly?.[day] || [];
    if (candSessions.length === 0) continue;

    // 1. Self-overlap inside same chamber
    for (let i = 0; i < candSessions.length; i++) {
      const a = candSessions[i];
      const aStart = timeToMinutes(a.startTime);
      const aEnd = timeToMinutes(a.endTime);
      if (aStart === null || aEnd === null) continue;
      for (let j = i + 1; j < candSessions.length; j++) {
        const b = candSessions[j];
        const bStart = timeToMinutes(b.startTime);
        const bEnd = timeToMinutes(b.endTime);
        if (bStart === null || bEnd === null) continue;
        if (aStart < bEnd && bStart < aEnd) {
          conflicts.push({
            day,
            sessionA: a,
            sessionB: b,
            locationAName: candidate.establishmentName || 'This chamber',
            locationBName: candidate.establishmentName || 'This chamber',
            sameChamber: true
          });
        }
      }
    }

    // 2. Cross-chamber overlap
    for (const other of others) {
      const otherSessions = other.weekly?.[day] || [];
      for (const a of candSessions) {
        const aStart = timeToMinutes(a.startTime);
        const aEnd = timeToMinutes(a.endTime);
        if (aStart === null || aEnd === null) continue;
        for (const b of otherSessions) {
          const bStart = timeToMinutes(b.startTime);
          const bEnd = timeToMinutes(b.endTime);
          if (bStart === null || bEnd === null) continue;
          if (aStart < bEnd && bStart < aEnd) {
            conflicts.push({
              day,
              sessionA: a,
              sessionB: b,
              locationAName: candidate.establishmentName || candidate.locationId,
              locationBName: other.establishmentName || other.locationId,
              sameChamber: other.locationId === candidate.locationId
            });
          }
        }
      }
    }
  }

  return conflicts;
}

export function facilityCollectionName(type: HealthcareFacilityType): string {
  if (type === 'pharmacy') return 'pharmacies';
  if (type === 'hospital' || type === 'government_hospital' || type === 'nursing_home') return 'hospitals';
  if (type === 'diagnostic_centre') return 'diagnosticCentres';
  return 'clinics';
}

export function buildDirectionsPayload(opts: {
  id: string;
  name: string;
  categoryLabel: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
  phone?: string;
  distanceText?: string;
}) {
  return {
    viewMode: 'map' as const,
    autoRoute: true,
    targetPlace: {
      id: opts.id,
      placeId: opts.placeId || opts.id,
      name: opts.name,
      category: 'Healthcare',
      subcategory: opts.categoryLabel,
      formattedAddress: opts.address,
      lat: opts.lat,
      lng: opts.lng,
      phone: opts.phone,
      distanceText: opts.distanceText
    }
  };
}

/**
 * Priority merge: 1 (Admin) > 2 (Doctor/Owner) > 3 (Official) > 4 (Auto-discovered).
 */
export function dedupeEstablishmentsByPriority(
  verifiedList: HealthcareEstablishment[],
  discoveredList: HealthcareEstablishment[]
): HealthcareEstablishment[] {
  const map = new Map<string, HealthcareEstablishment>();
  const placeIds = new Map<string, string>();

  const insert = (item: HealthcareEstablishment) => {
    if (item.isArchived) return;
    const normName = item.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const key =
      item.placeId && placeIds.has(item.placeId)
        ? placeIds.get(item.placeId)!
        : `${normName}_${(item.lat || 0).toFixed(3)}_${(item.lng || 0).toFixed(3)}`;

    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      if (item.placeId) placeIds.set(item.placeId, key);
      return;
    }

    // Keep higher priority (lower number)
    if ((item.sourcePriority || 4) < (existing.sourcePriority || 4)) {
      map.set(key, {
        ...existing,
        ...item,
        rating: item.rating || existing.rating,
        reviewCount: item.reviewCount || existing.reviewCount,
        photoRef: item.photoRef || existing.photoRef,
        isOpenNow: item.isOpenNow ?? existing.isOpenNow
      });
    } else if ((item.sourcePriority || 4) === (existing.sourcePriority || 4)) {
      map.set(key, {
        ...existing,
        photoRef: existing.photoRef || item.photoRef,
        isOpenNow: existing.isOpenNow ?? item.isOpenNow,
        rating: existing.rating || item.rating,
        reviewCount: existing.reviewCount || item.reviewCount
      });
    }
  };

  verifiedList.forEach(insert);
  discoveredList.forEach(insert);
  return Array.from(map.values());
}

export function dedupeDoctorsByPriority(
  verifiedDoctors: DoctorProfile[],
  discoveredLeads: DoctorProfile[]
): DoctorProfile[] {
  const map = new Map<string, DoctorProfile>();
  for (const d of [...verifiedDoctors, ...discoveredLeads]) {
    if (d.isArchived || d.mergedIntoId) continue;
    const key = d.name.toLowerCase().replace(/^dr\.?\s*/, '').replace(/[^a-z0-9]/g, '');
    const existing = map.get(key);
    if (!existing || (d.sourcePriority || 4) < (existing.sourcePriority || 4)) {
      map.set(key, d);
    }
  }
  return Array.from(map.values());
}

// Local preferences (saved / recently viewed)
const SAVED_DOCTORS_KEY = 'myjpg_saved_doctors_v1';
const SAVED_PHARMACIES_KEY = 'myjpg_saved_pharmacies_v1';
const RECENT_DOCTORS_KEY = 'myjpg_recent_doctors_v1';

function readIds(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const getSavedDoctorIds = () => readIds(SAVED_DOCTORS_KEY);
export const setSavedDoctorIds = (ids: string[]) => {
  try {
    localStorage.setItem(SAVED_DOCTORS_KEY, JSON.stringify(ids));
  } catch {}
};

export const getSavedPharmacyIds = () => readIds(SAVED_PHARMACIES_KEY);
export const setSavedPharmacyIds = (ids: string[]) => {
  try {
    localStorage.setItem(SAVED_PHARMACIES_KEY, JSON.stringify(ids));
  } catch {}
};

export const getRecentDoctorIds = () => readIds(RECENT_DOCTORS_KEY);
export const pushRecentDoctorId = (id: string) => {
  try {
    const next = [id, ...readIds(RECENT_DOCTORS_KEY).filter((x) => x !== id)].slice(0, 12);
    localStorage.setItem(RECENT_DOCTORS_KEY, JSON.stringify(next));
  } catch {}
};

// Firebase Storage media upload helper for authorized healthcare photos
const ALLOWED_IMG = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export function validateHealthcareImage(file: File): string | null {
  if (!ALLOWED_IMG.includes(file.type.toLowerCase())) {
    return 'Only JPG, JPEG, PNG, or WebP images are supported.';
  }
  if (file.size > 10 * 1024 * 1024) {
    return 'Image must be 10 MB or smaller.';
  }
  return null;
}

export async function compressHealthcareImage(file: File, maxWidth = 1200, quality = 0.84): Promise<File> {
  if (!ALLOWED_IMG.includes(file.type.toLowerCase())) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(file);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) return resolve(file);
          const out = file.name.replace(/\.(png|jpe?g|webp)$/i, '') + '.webp';
          resolve(new File([blob], out, { type: 'image/webp' }));
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export async function uploadHealthcareMediaToStorage(
  entityId: string,
  folder: 'doctors' | 'establishments' | 'gallery',
  file: File,
  onProgress?: (pct: number) => void
): Promise<string> {
  const safeId = entityId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const prepared = await compressHealthcareImage(file);
  const storageRef = ref(storage, `healthcare/${safeId}/${folder}/${Date.now()}_${safeName}`);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, prepared, { contentType: prepared.type });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref));
        } catch (e) {
          reject(e);
        }
      }
    );
  });
}
