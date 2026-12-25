import { Router, Request, Response } from 'express';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import {
  EMERGENCY_DIRECTORY_LAST_CHECKED,
  EMERGENCY_DIRECTORY_SNAPSHOT_VERSION,
  VERIFIED_EMERGENCY_CONTACTS
} from '../src/data/emergencyDirectoryData';
import {
  EmergencyAuditEntry,
  EmergencyCategoryId,
  EmergencyContactRecord,
  EmergencyIssueReport,
  EmergencyVerificationStatus
} from '../src/types/emergencyDirectory';
import {
  buildSafeExternalUrl,
  isValidEmailAddress,
  normalizeEmergencyPhone
} from '../src/utils/emergencyContactUtils';

const VALID_CATEGORIES = new Set<EmergencyCategoryId>([
  'ambulance',
  'police',
  'fire',
  'hospital',
  'women_safety',
  'child_help',
  'cybercrime',
  'disaster',
  'more_services'
]);

const VALID_STATUSES = new Set<EmergencyVerificationStatus>([
  'officially_published',
  'operationally_confirmed',
  'needs_reverification',
  'reported_unavailable',
  'archived'
]);

const VALID_ISSUE_TYPES = new Set([
  'unanswered',
  'wrong_number',
  'wrong_email',
  'wrong_address',
  'closed_or_moved',
  'other'
]);

export function isEmergencyAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

const REPORT_RATE_LIMIT = new Map<string, number[]>();
function allowReportRate(key: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const arr = (REPORT_RATE_LIMIT.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= 10) return false;
  arr.push(now);
  REPORT_RATE_LIMIT.set(key, arr);
  return true;
}

function sanitizeContactInput(
  raw: Record<string, any>,
  actorUid: string,
  existing?: EmergencyContactRecord
): { contact?: EmergencyContactRecord; error?: string } {
  const name = String(raw.name ?? existing?.name ?? '').trim().slice(0, 180);
  if (name.length < 3) return { error: 'Institution name must be at least 3 characters.' };

  const category = String(raw.category ?? existing?.category ?? '') as EmergencyCategoryId;
  if (!VALID_CATEGORIES.has(category)) return { error: 'Invalid emergency category.' };

  const rawPhone = String(raw.phone ?? existing?.phone ?? '').trim();
  const normalizedPhone = normalizeEmergencyPhone(rawPhone);
  if (!normalizedPhone) return { error: 'Invalid primary phone number.' };

  const sourceUrl = buildSafeExternalUrl(String(raw.sourceUrl ?? existing?.sourceUrl ?? '').trim(), true);
  if (!sourceUrl) return { error: 'A valid https:// official source URL is required.' };

  const rawEmail = raw.email === '' ? undefined : raw.email ?? existing?.email;
  if (rawEmail !== undefined && rawEmail !== null && String(rawEmail).trim() !== '') {
    if (!isValidEmailAddress(String(rawEmail))) {
      return { error: 'Invalid email address format.' };
    }
  }
  const email = rawEmail ? String(rawEmail).trim().slice(0, 180) : undefined;

  const verificationStatus = String(
    raw.verificationStatus ?? existing?.verificationStatus ?? 'officially_published'
  ) as EmergencyVerificationStatus;
  if (!VALID_STATUSES.has(verificationStatus)) {
    return { error: 'Invalid verification status.' };
  }

  const alternativePhones = Array.isArray(raw.alternativePhones ?? existing?.alternativePhones)
    ? (raw.alternativePhones ?? existing?.alternativePhones)
        .slice(0, 12)
        .map((a: any) => {
          const num = String(a?.number || '').trim();
          const norm = normalizeEmergencyPhone(num);
          if (!norm) return null;
          return {
            number: num.slice(0, 24),
            label: String(a?.label || 'Alternative contact').trim().slice(0, 100),
            ...(a?.labelBn ? { labelBn: String(a.labelBn).trim().slice(0, 120) } : {}),
            ...(a?.purpose ? { purpose: String(a.purpose).trim().slice(0, 160) } : {}),
            ...(a?.isUniversalHelpline ? { isUniversalHelpline: true } : {})
          };
        })
        .filter(Boolean)
    : [];

  const lat = raw.lat !== undefined && raw.lat !== '' && raw.lat !== null ? Number(raw.lat) : existing?.lat;
  const lng = raw.lng !== undefined && raw.lng !== '' && raw.lng !== null ? Number(raw.lng) : existing?.lng;
  const validCoords =
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180;

  const idSource = String(raw.id ?? existing?.id ?? `em-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const id = /^[a-zA-Z0-9_-]{3,80}$/.test(idSource) ? idSource : `em-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  const record: EmergencyContactRecord = {
    id,
    name,
    ...(raw.nameBn || existing?.nameBn ? { nameBn: String(raw.nameBn ?? existing?.nameBn).trim().slice(0, 220) } : {}),
    category,
    jurisdiction: String(raw.jurisdiction ?? existing?.jurisdiction ?? 'Jalpaiguri District').trim().slice(0, 140),
    locality: String(raw.locality ?? existing?.locality ?? 'Jalpaiguri').trim().slice(0, 120),
    ...(raw.pincode || existing?.pincode ? { pincode: String(raw.pincode ?? existing?.pincode).trim().slice(0, 12) } : {}),
    phone: rawPhone.slice(0, 24),
    phonePurpose: String(raw.phonePurpose ?? existing?.phonePurpose ?? 'Published contact number').trim().slice(0, 180),
    ...(raw.phonePurposeBn || existing?.phonePurposeBn
      ? { phonePurposeBn: String(raw.phonePurposeBn ?? existing?.phonePurposeBn).trim().slice(0, 220) }
      : {}),
    isUniversalHelpline: Boolean(raw.isUniversalHelpline ?? existing?.isUniversalHelpline ?? false),
    alternativePhones,
    ...(email ? { email } : {}),
    ...(raw.emailNote || existing?.emailNote
      ? { emailNote: String(raw.emailNote ?? existing?.emailNote).trim().slice(0, 240) }
      : {}),
    address: String(raw.address ?? existing?.address ?? 'Jalpaiguri, West Bengal').trim().slice(0, 320),
    ...(validCoords ? { lat, lng, coordinatesVerified: Boolean(raw.coordinatesVerified ?? existing?.coordinatesVerified ?? true) } : {}),
    ...(raw.openingHours || existing?.openingHours
      ? { openingHours: String(raw.openingHours ?? existing?.openingHours).trim().slice(0, 120) }
      : {}),
    ...(typeof (raw.is24x7 ?? existing?.is24x7) === 'boolean' ? { is24x7: Boolean(raw.is24x7 ?? existing?.is24x7) } : {}),
    sourceName: String(raw.sourceName ?? existing?.sourceName ?? 'Official Government Source').trim().slice(0, 140),
    sourceUrl,
    ...(raw.sourcePublishedAt || existing?.sourcePublishedAt
      ? { sourcePublishedAt: String(raw.sourcePublishedAt ?? existing?.sourcePublishedAt).trim().slice(0, 32) }
      : {}),
    lastCheckedAt: String(raw.lastCheckedAt ?? today).trim().slice(0, 32),
    ...(raw.lastConfirmedAt || existing?.lastConfirmedAt
      ? { lastConfirmedAt: String(raw.lastConfirmedAt ?? existing?.lastConfirmedAt).trim().slice(0, 32) }
      : {}),
    verificationStatus,
    ...(raw.notes || existing?.notes ? { notes: String(raw.notes ?? existing?.notes).trim().slice(0, 400) } : {}),
    priorityOrder: Number.isFinite(Number(raw.priorityOrder ?? existing?.priorityOrder))
      ? Number(raw.priorityOrder ?? existing?.priorityOrder)
      : 90,
    updatedAt: nowIso,
    updatedBy: actorUid
  };

  return { contact: record };
}

export function createEmergencyDirectoryRouter() {
  const router = Router();
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Public merged directory (never fails even if Firestore is unreachable)
  router.get('/contacts', async (_req: Request, res: Response) => {
    const merged = new Map<string, EmergencyContactRecord>();
    for (const c of VERIFIED_EMERGENCY_CONTACTS) {
      merged.set(c.id, c);
    }
    let sourceMode: 'bundled' | 'live' = 'bundled';
    let lastCheckedAt = EMERGENCY_DIRECTORY_LAST_CHECKED;

    try {
      const { db } = adminServices();
      const snap = await db.collection('emergency_contacts').limit(200).get();
      if (!snap.empty) {
        sourceMode = 'live';
        snap.docs.forEach((d) => {
          const data = d.data() as EmergencyContactRecord;
          if (data?.id && data?.name && data?.phone) {
            merged.set(d.id, { ...data, id: d.id });
            if (data.lastCheckedAt && data.lastCheckedAt > lastCheckedAt) {
              lastCheckedAt = data.lastCheckedAt;
            }
          }
        });
      }
    } catch {
      // Offline / Firestore unavailable: safely serve reviewed bundled snapshot
    }

    const contacts = Array.from(merged.values())
      .filter((c) => c.verificationStatus !== 'archived')
      .sort((a, b) => (a.priorityOrder ?? 99) - (b.priorityOrder ?? 99));

    return res.json({
      version: EMERGENCY_DIRECTORY_SNAPSHOT_VERSION,
      lastCheckedAt,
      sourceMode,
      contacts
    });
  });

  // Citizen issue report (never auto-publishes; held strictly for admin review)
  router.post('/reports', requireFirebaseUser, async (req: Request, res: Response) => {
    const uid = res.locals.firebaseUser?.uid || 'unknown';
    if (!allowReportRate(uid)) {
      return res.status(429).json({ error: 'Too many reports submitted recently. Please wait before trying again.' });
    }
    const b = req.body || {};
    const contactId = String(b.contactId || '').trim().slice(0, 80);
    const contactName = String(b.contactName || '').trim().slice(0, 180);
    const issueType = String(b.issueType || 'other').trim();
    const details = String(b.details || '').trim().slice(0, 600);
    if (!contactId || !contactName || !VALID_ISSUE_TYPES.has(issueType)) {
      return res.status(400).json({ error: 'contactId, contactName, and valid issueType are required.' });
    }

    const report: EmergencyIssueReport = {
      id: `emrep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      contactId,
      contactName,
      issueType: issueType as EmergencyIssueReport['issueType'],
      details,
      reporterUid: uid,
      status: 'pending_review',
      createdAt: new Date().toISOString()
    };

    try {
      const { db } = adminServices();
      await db.collection('emergency_contact_reports').doc(report.id).set(report);
      return res.status(201).json({ success: true, reportId: report.id });
    } catch {
      return res.status(503).json({
        error: 'Unable to submit report right now. For immediate help, call 112.'
      });
    }
  });

  // Admin: list all contacts (including archived)
  router.get('/admin/contacts', requireFirebaseUser, async (_req: Request, res: Response) => {
    if (!isEmergencyAdmin(res.locals.firebaseUser)) {
      return res.status(403).json({ error: 'Administrator permission required.' });
    }
    const merged = new Map<string, EmergencyContactRecord>();
    for (const c of VERIFIED_EMERGENCY_CONTACTS) merged.set(c.id, c);
    let backendAvailable = true;
    try {
      const { db } = adminServices();
      const snap = await db.collection('emergency_contacts').limit(300).get();
      snap.docs.forEach((d) => {
        const data = d.data() as EmergencyContactRecord;
        if (data?.name) merged.set(d.id, { ...data, id: d.id });
      });
    } catch {
      backendAvailable = false;
    }
    return res.json({
      backendAvailable,
      contacts: Array.from(merged.values()).sort((a, b) => (a.priorityOrder ?? 99) - (b.priorityOrder ?? 99))
    });
  });

  // Admin: add contact
  router.post('/admin/contacts', requireFirebaseUser, async (req: Request, res: Response) => {
    const user = res.locals.firebaseUser;
    if (!isEmergencyAdmin(user)) {
      return res.status(403).json({ error: 'Administrator permission required.' });
    }
    const { contact, error } = sanitizeContactInput(req.body || {}, user.uid);
    if (error || !contact) return res.status(400).json({ error: error || 'Invalid contact payload.' });

    try {
      const { db } = adminServices();
      await db.collection('emergency_contacts').doc(contact.id).set(contact);
      const audit: EmergencyAuditEntry = {
        id: `emaud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action: 'create',
        contactId: contact.id,
        contactName: contact.name,
        actorUid: user.uid,
        actorEmail: user.email,
        sourceUrl: contact.sourceUrl,
        summary: `Added ${contact.name} (${contact.phone}) [${contact.verificationStatus}]`,
        createdAt: new Date().toISOString()
      };
      await db.collection('emergency_audit_logs').doc(audit.id).set(audit);
      return res.status(201).json({ success: true, contact, audit });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to save emergency contact.' });
    }
  });

  // Admin: update or archive contact (requires official sourceUrl)
  router.patch('/admin/contacts/:id', requireFirebaseUser, async (req: Request, res: Response) => {
    const user = res.locals.firebaseUser;
    if (!isEmergencyAdmin(user)) {
      return res.status(403).json({ error: 'Administrator permission required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid contact ID.' });
    }
    try {
      const { db } = adminServices();
      const docRef = db.collection('emergency_contacts').doc(id);
      const existingSnap = await docRef.get();
      const baseline = VERIFIED_EMERGENCY_CONTACTS.find((c) => c.id === id);
      const existing = existingSnap.exists ? (existingSnap.data() as EmergencyContactRecord) : baseline;
      const { contact, error } = sanitizeContactInput({ ...(req.body || {}), id }, user.uid, existing);
      if (error || !contact) return res.status(400).json({ error: error || 'Invalid update payload.' });

      await docRef.set(contact);
      const action: EmergencyAuditEntry['action'] =
        contact.verificationStatus === 'archived'
          ? 'archive'
          : existing && existing.verificationStatus !== contact.verificationStatus
            ? 'status_change'
            : 'update';
      const audit: EmergencyAuditEntry = {
        id: `emaud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action,
        contactId: contact.id,
        contactName: contact.name,
        actorUid: user.uid,
        actorEmail: user.email,
        sourceUrl: contact.sourceUrl,
        summary: `${action.toUpperCase()} ${contact.name} (${contact.phone}) -> ${contact.verificationStatus}`,
        createdAt: new Date().toISOString()
      };
      await db.collection('emergency_audit_logs').doc(audit.id).set(audit);
      return res.json({ success: true, contact, audit });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to update emergency contact.' });
    }
  });

  // Admin: list citizen reports
  router.get('/admin/reports', requireFirebaseUser, async (_req: Request, res: Response) => {
    if (!isEmergencyAdmin(res.locals.firebaseUser)) {
      return res.status(403).json({ error: 'Administrator permission required.' });
    }
    try {
      const { db } = adminServices();
      const snap = await db
        .collection('emergency_contact_reports')
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get();
      return res.json({
        reports: snap.docs.map((d) => ({ ...(d.data() as EmergencyIssueReport), id: d.id }))
      });
    } catch {
      return res.json({ reports: [] });
    }
  });

  // Admin: review a citizen report
  router.patch('/admin/reports/:id', requireFirebaseUser, async (req: Request, res: Response) => {
    const user = res.locals.firebaseUser;
    if (!isEmergencyAdmin(user)) {
      return res.status(403).json({ error: 'Administrator permission required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid report ID.' });
    }
    const nextStatus = String(req.body?.status || '').trim();
    if (!['reviewed', 'resolved', 'dismissed'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid report status.' });
    }
    const adminNote = String(req.body?.adminNote || '').trim().slice(0, 300);
    try {
      const { db } = adminServices();
      const ref = db.collection('emergency_contact_reports').doc(id);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Report not found.' });
      const data = snap.data() as EmergencyIssueReport;
      const nowIso = new Date().toISOString();
      await ref.update({
        status: nextStatus,
        adminNote,
        reviewedAt: nowIso,
        reviewedBy: user.uid
      });
      const audit: EmergencyAuditEntry = {
        id: `emaud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action: 'report_reviewed',
        contactId: data.contactId,
        contactName: data.contactName,
        actorUid: user.uid,
        actorEmail: user.email,
        summary: `Report ${id} marked ${nextStatus}${adminNote ? `: ${adminNote}` : ''}`,
        createdAt: nowIso
      };
      await db.collection('emergency_audit_logs').doc(audit.id).set(audit);
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to update report.' });
    }
  });

  // Admin: immutable audit log
  router.get('/admin/audit-logs', requireFirebaseUser, async (_req: Request, res: Response) => {
    if (!isEmergencyAdmin(res.locals.firebaseUser)) {
      return res.status(403).json({ error: 'Administrator permission required.' });
    }
    try {
      const { db } = adminServices();
      const snap = await db
        .collection('emergency_audit_logs')
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get();
      return res.json({
        logs: snap.docs.map((d) => ({ ...(d.data() as EmergencyAuditEntry), id: d.id }))
      });
    } catch {
      return res.json({ logs: [] });
    }
  });

  return router;
}

export const emergencyDirectoryRouter = createEmergencyDirectoryRouter();
