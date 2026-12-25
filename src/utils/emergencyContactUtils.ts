import { isActiveDeveloperTestSession, recordSandboxOperation } from '../lib/developerTestMode';

const SHORT_EMERGENCY_CODES = new Set([
  '100', '101', '102', '104', '108', '112', '181', '1070', '1077', '1090', '1091', '1097', '1098', '1930', '14567', '15100', '19121', '1912'
]);

const ALLOWED_EXTERNAL_HOSTS = new Set([
  '112.gov.in',
  'cybercrime.gov.in',
  'ceir.sancharsaathi.gov.in',
  'sancharsaathi.gov.in',
  'www.wbsedcl.in',
  'wbsedcl.in',
  'jalpaiguri.gov.in',
  'jalpaiguripolice.wb.gov.in',
  'wbpolice.gov.in',
  'jgmch.edu.in',
  'jalpaigurimunicipality.org.in',
  'dosje.gov.in',
  'maps.google.com',
  'www.google.com'
]);

export interface DialLaunchResult {
  ok: boolean;
  telUri: string | null;
  normalizedNumber: string | null;
  fallbackCopy: boolean;
  mode: 'native_bridge' | 'web_tel' | 'sandbox' | 'invalid' | 'failed';
}

export interface EmailLaunchResult {
  ok: boolean;
  mailtoUri: string | null;
  mode: 'native_bridge' | 'web_mailto' | 'sandbox' | 'invalid' | 'failed';
}

/**
 * Normalize an Indian or short emergency phone number for safe `tel:` URIs.
 * - Short emergency codes (112, 108, 1091, 1930, 1077, 19121, 14567, etc.) are preserved EXACTLY (never prefixed with +91).
 * - Landline STD codes (e.g. 03561-229611) are preserved verbatim (digits only: 03561229611).
 * - Explicit international numbers (+91 89007 93503) preserve the leading +.
 * - 10-digit Indian mobile numbers (7810900173) are preserved verbatim.
 */
export function normalizeEmergencyPhone(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject anything containing unexpected control/script characters
  if (/[a-zA-Z<>"'`;()[\]{}]/.test(trimmed)) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  // Short emergency numbers must never gain a country code or extra digits
  if (!hasPlus && SHORT_EMERGENCY_CODES.has(digits)) {
    return digits;
  }

  // General 3-to-5 digit emergency/short codes
  if (!hasPlus && digits.length >= 3 && digits.length <= 5) {
    return digits;
  }

  // International format (e.g. +918900793503)
  if (hasPlus) {
    if (digits.length < 7 || digits.length > 15) return null;
    return `+${digits}`;
  }

  // Domestic Indian landline with STD code (starts with 0, 10-12 digits) or 10-digit mobile
  if (digits.length >= 7 && digits.length <= 13) {
    return digits;
  }

  return null;
}

export function buildTelUri(raw: string | undefined | null): string | null {
  const normalized = normalizeEmergencyPhone(raw);
  return normalized ? `tel:${normalized}` : null;
}

export function isValidEmailAddress(email: string | undefined | null): boolean {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 180 || /[\r\n]/.test(trimmed)) return false;
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmed);
}

export function buildMailtoUri(
  email: string | undefined | null,
  subject?: string,
  body?: string
): string | null {
  if (!isValidEmailAddress(email)) return null;
  const addr = email!.trim();
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject.replace(/[\r\n]+/g, ' ').slice(0, 140));
  if (body) params.set('body', body.slice(0, 800));
  const query = params.toString();
  return query ? `mailto:${addr}?${query}` : `mailto:${addr}`;
}

/**
 * Validate official external URLs. Blocks javascript:, data:, file:, and insecure schemes.
 */
export function buildSafeExternalUrl(raw: string | undefined | null, allowAnyHttps = false): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!allowAnyHttps && !ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

interface NativeEmergencyBridge {
  postMessage?: (message: string) => void;
}

function getNativeEmergencyBridge(): NativeEmergencyBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { MYJPGEmergency?: NativeEmergencyBridge }).MYJPGEmergency;
  return candidate && typeof candidate.postMessage === 'function' ? candidate : null;
}

/**
 * Launch the device system dialer via ACTION_DIAL (Android WebView bridge) or validated `tel:` URI.
 * Accepts an optional `dialHandler` for automated testing without placing real calls.
 */
export function launchEmergencyDialer(
  rawPhone: string,
  dialHandler?: (telUri: string) => void
): DialLaunchResult {
  const normalized = normalizeEmergencyPhone(rawPhone);
  const telUri = normalized ? `tel:${normalized}` : null;
  if (!telUri || !normalized) {
    return { ok: false, telUri: null, normalizedNumber: null, fallbackCopy: true, mode: 'invalid' };
  }

  if (dialHandler) {
    dialHandler(telUri);
    return { ok: true, telUri, normalizedNumber: normalized, fallbackCopy: false, mode: 'web_tel' };
  }

  if (isActiveDeveloperTestSession()) {
    recordSandboxOperation('emergency_dial', telUri);
    return { ok: true, telUri, normalizedNumber: normalized, fallbackCopy: false, mode: 'sandbox' };
  }

  const bridge = getNativeEmergencyBridge();
  if (bridge?.postMessage) {
    try {
      bridge.postMessage(JSON.stringify({ action: 'dial', uri: telUri }));
      return { ok: true, telUri, normalizedNumber: normalized, fallbackCopy: false, mode: 'native_bridge' };
    } catch {
      // Fall through to standard tel: navigation
    }
  }

  try {
    const link = document.createElement('a');
    link.href = telUri;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true, telUri, normalizedNumber: normalized, fallbackCopy: false, mode: 'web_tel' };
  } catch {
    return { ok: false, telUri, normalizedNumber: normalized, fallbackCopy: true, mode: 'failed' };
  }
}

/**
 * Launch the default mail app or Android email chooser (supporting Gmail when installed)
 * using validated `mailto:` URI. Never attaches GPS or personal data automatically.
 */
export function launchEmergencyEmail(
  email: string,
  options?: { subject?: string; body?: string; emailHandler?: (mailtoUri: string) => void }
): EmailLaunchResult {
  const mailtoUri = buildMailtoUri(email, options?.subject, options?.body);
  if (!mailtoUri) {
    return { ok: false, mailtoUri: null, mode: 'invalid' };
  }

  if (options?.emailHandler) {
    options.emailHandler(mailtoUri);
    return { ok: true, mailtoUri, mode: 'web_mailto' };
  }

  if (isActiveDeveloperTestSession()) {
    recordSandboxOperation('emergency_email', mailtoUri);
    return { ok: true, mailtoUri, mode: 'sandbox' };
  }

  const bridge = getNativeEmergencyBridge();
  if (bridge?.postMessage) {
    try {
      bridge.postMessage(JSON.stringify({ action: 'email', uri: mailtoUri }));
      return { ok: true, mailtoUri, mode: 'native_bridge' };
    } catch {
      // Fall through to standard mailto: link
    }
  }

  try {
    const link = document.createElement('a');
    link.href = mailtoUri;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true, mailtoUri, mode: 'web_mailto' };
  } catch {
    return { ok: false, mailtoUri, mode: 'failed' };
  }
}

export function haversineStraightLineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number | null {
  if (![lat1, lng1, lat2, lng2].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return null;
  }
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const km = R * c;
  return Number.isFinite(km) && km >= 0 ? km : null;
}

export function formatStraightLineDistance(km: number | null | undefined, isBengali = false): string | null {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0 || km > 500) return null;
  const value = km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
  return isBengali ? `প্রায় ${value} (সরাসরি দূরত্ব)` : `Approx. ${value} (straight-line)`;
}

export function buildEmergencyShareMessage(params: {
  locality?: string;
  readableLocation?: string;
  lat?: number;
  lng?: number;
  includeCoordinates?: boolean;
}): string {
  const lines: string[] = ['My current location (shared voluntarily from MYJPG):'];
  if (params.readableLocation || params.locality) {
    lines.push(params.readableLocation || params.locality || 'Jalpaiguri');
  }
  if (
    params.includeCoordinates &&
    typeof params.lat === 'number' &&
    Number.isFinite(params.lat) &&
    typeof params.lng === 'number' &&
    Number.isFinite(params.lng)
  ) {
    const latStr = params.lat.toFixed(5);
    const lngStr = params.lng.toFixed(5);
    lines.push(`Coordinates: ${latStr}, ${lngStr}`);
    lines.push(`Map: https://maps.google.com/?q=${latStr},${lngStr}`);
  }
  lines.push('Note: Sharing this message does not dispatch emergency services. Call 112 for urgent help.');
  return lines.join('\n');
}

export function shareEmergencyTextNativeOrWeb(title: string, text: string): 'native_bridge' | 'web_share' | 'clipboard_needed' {
  const bridge = getNativeEmergencyBridge();
  if (bridge?.postMessage) {
    try {
      bridge.postMessage(JSON.stringify({ action: 'share', title, text }));
      return 'native_bridge';
    } catch {
      // fall through
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    void navigator.share({ title, text }).catch(() => {});
    return 'web_share';
  }
  return 'clipboard_needed';
}
