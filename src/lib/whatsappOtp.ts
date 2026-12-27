import { signInWithCustomToken } from 'firebase/auth';
import { auth } from './firebase';
import { apiUrl } from './apiUrl';

export interface WhatsAppOtpStatus {
  enabled: boolean;
  available: boolean;
  provider: string;
}

export interface WhatsAppOtpIssueResult {
  success: boolean;
  challengeId?: string;
  maskedPhone?: string;
  expiresInSeconds?: number;
  resendAfterSeconds?: number;
  deliveryStatus?: 'queued';
  code?: string;
  error?: string;
}

export interface WhatsAppOtpVerifyResult {
  success: boolean;
  isNewUser?: boolean;
  maskedPhone?: string;
  code?: string;
  error?: string;
}

export function normalizeIndianWhatsAppInput(raw: string): string | null {
  const digits = raw.replace(/\D/g, '').slice(-10);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return `+91${digits}`;
}

export async function getWhatsAppOtpStatus(): Promise<WhatsAppOtpStatus> {
  try {
    const res = await fetch(apiUrl('/api/auth/whatsapp/status'), { cache: 'no-store' });
    if (!res.ok) return { enabled: false, available: false, provider: 'openwa' };
    return (await res.json()) as WhatsAppOtpStatus;
  } catch {
    return { enabled: false, available: false, provider: 'openwa' };
  }
}

export async function requestWhatsAppOtp(params: {
  phone: string;
  consent: boolean;
  isResend?: boolean;
}): Promise<WhatsAppOtpIssueResult> {
  const endpoint = params.isResend ? '/api/auth/whatsapp/resend-otp' : '/api/auth/whatsapp/request-otp';
  try {
    const res = await fetch(apiUrl(endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        phone: params.phone,
        consent: params.consent,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        code: data.code,
        error: data.error || 'Could not send WhatsApp verification code.',
      };
    }
    return data as WhatsAppOtpIssueResult;
  } catch {
    return {
      success: false,
      code: 'NETWORK_ERROR',
      error: 'Network error while contacting MYJPG authentication server.',
    };
  }
}

export async function verifyWhatsAppOtp(params: {
  phone: string;
  challengeId: string;
  otp: string;
}): Promise<WhatsAppOtpVerifyResult> {
  try {
    const res = await fetch(apiUrl('/api/auth/whatsapp/verify-otp'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        phone: params.phone,
        challengeId: params.challengeId,
        otp: params.otp,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.customToken) {
      return {
        success: false,
        code: data.code,
        error: data.error || 'Verification failed. Please check the code and try again.',
      };
    }
    if (!auth) {
      return { success: false, error: 'Firebase Authentication is not initialized.' };
    }
    await signInWithCustomToken(auth, data.customToken);
    return {
      success: true,
      isNewUser: Boolean(data.isNewUser),
      maskedPhone: data.maskedPhone,
    };
  } catch {
    return {
      success: false,
      code: 'NETWORK_ERROR',
      error: 'Could not verify your WhatsApp code. Please try again.',
    };
  }
}
