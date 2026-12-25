import { auth } from '../lib/firebase';
import { apiUrl } from '../lib/apiUrl';
import {
  EMERGENCY_DIRECTORY_LAST_CHECKED,
  EMERGENCY_DIRECTORY_SNAPSHOT_VERSION,
  VERIFIED_EMERGENCY_CONTACTS
} from '../data/emergencyDirectoryData';
import {
  EmergencyAuditEntry,
  EmergencyContactRecord,
  EmergencyDirectorySnapshot,
  EmergencyIssueReport
} from '../types/emergencyDirectory';

const CACHE_KEY = 'myjpg_emergency_directory_cache_v1';

/**
 * Return the best immediately available offline snapshot (0ms, zero network/auth dependency).
 */
export function loadOfflineEmergencySnapshot(): EmergencyDirectorySnapshot {
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as EmergencyDirectorySnapshot;
        if (
          parsed &&
          Array.isArray(parsed.contacts) &&
          parsed.contacts.length >= 10 &&
          parsed.contacts.some((c) => c.phone === '112')
        ) {
          return {
            version: parsed.version || EMERGENCY_DIRECTORY_SNAPSHOT_VERSION,
            lastCheckedAt: parsed.lastCheckedAt || EMERGENCY_DIRECTORY_LAST_CHECKED,
            sourceMode: 'cached',
            contacts: parsed.contacts
          };
        }
      }
    } catch {
      // Ignore corrupt cache and fall back to bundled snapshot
    }
  }
  return {
    version: EMERGENCY_DIRECTORY_SNAPSHOT_VERSION,
    lastCheckedAt: EMERGENCY_DIRECTORY_LAST_CHECKED,
    sourceMode: 'bundled',
    contacts: VERIFIED_EMERGENCY_CONTACTS
  };
}

/**
 * Background refresh from backend with strict timeout. Never throws or blocks Call 112.
 */
export async function refreshEmergencyDirectory(timeoutMs = 4000): Promise<EmergencyDirectorySnapshot> {
  const fallback = loadOfflineEmergencySnapshot();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return fallback;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(apiUrl('/api/emergency-directory/contacts'), {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return fallback;
    const data = await res.json();
    if (!Array.isArray(data?.contacts) || data.contacts.length < 10) return fallback;

    const snapshot: EmergencyDirectorySnapshot = {
      version: String(data.version || EMERGENCY_DIRECTORY_SNAPSHOT_VERSION),
      lastCheckedAt: String(data.lastCheckedAt || EMERGENCY_DIRECTORY_LAST_CHECKED),
      sourceMode: data.sourceMode === 'live' ? 'live' : 'bundled',
      contacts: data.contacts
    };
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage full / private mode
    }
    return snapshot;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

export async function submitEmergencyIssueReport(payload: {
  contactId: string;
  contactName: string;
  issueType: EmergencyIssueReport['issueType'];
  details: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const headers = await getBearerHeaders();
    if (!headers.Authorization) {
      return { ok: false, error: 'Please sign in to submit an issue report for admin review.' };
    }
    const res = await fetch(apiUrl('/api/emergency-directory/reports'), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error || 'Could not submit report.' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network unavailable. For immediate danger, call 112.' };
  }
}

export async function adminListEmergencyContacts(): Promise<{
  contacts: EmergencyContactRecord[];
  backendAvailable: boolean;
  error?: string;
}> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl('/api/emergency-directory/admin/contacts'), { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Failed to load emergency contacts.');
  return {
    contacts: Array.isArray(data?.contacts) ? data.contacts : [],
    backendAvailable: data?.backendAvailable !== false
  };
}

export async function adminCreateEmergencyContact(
  payload: Partial<EmergencyContactRecord>
): Promise<EmergencyContactRecord> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl('/api/emergency-directory/admin/contacts'), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Failed to add contact.');
  return data.contact;
}

export async function adminUpdateEmergencyContact(
  id: string,
  payload: Partial<EmergencyContactRecord>
): Promise<EmergencyContactRecord> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl(`/api/emergency-directory/admin/contacts/${encodeURIComponent(id)}`), {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Failed to update contact.');
  return data.contact;
}

export async function adminListEmergencyReports(): Promise<EmergencyIssueReport[]> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl('/api/emergency-directory/admin/reports'), { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return Array.isArray(data?.reports) ? data.reports : [];
}

export async function adminReviewEmergencyReport(
  id: string,
  status: 'reviewed' | 'resolved' | 'dismissed',
  adminNote: string
): Promise<void> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl(`/api/emergency-directory/admin/reports/${encodeURIComponent(id)}`), {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status, adminNote })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Failed to update report.');
}

export async function adminListEmergencyAuditLogs(): Promise<EmergencyAuditEntry[]> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl('/api/emergency-directory/admin/audit-logs'), { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return Array.isArray(data?.logs) ? data.logs : [];
}
