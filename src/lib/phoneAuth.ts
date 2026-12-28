import { ConfirmationResult, RecaptchaVerifier, signInWithPhoneNumber, signInWithCustomToken, UserCredential } from 'firebase/auth';
import { auth } from './firebase';

export const RESEND_MS = 60_000;
export const CHALLENGE_MS = 5 * 60_000;
export function normalizeIndianPhone(input: string): string {
  const value = input.replace(/[\s()-]/g, '');
  const national = value.startsWith('+91') ? value.slice(3) : value;
  if (!/^[6-9]\d{9}$/.test(national)) throw new Error('Enter a valid Indian mobile number starting with 6, 7, 8 or 9.');
  return `+91${national}`;
}

export function phoneAuthError(error: any): string {
  const messages: Record<string, string> = {
    'auth/invalid-verification-code': 'Incorrect code. Check the SMS and try again.',
    'auth/code-expired': 'This code has expired. Request a new code.',
    'auth/session-expired': 'Verification expired. Request a new code.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/quota-exceeded': 'SMS quota reached. Please try again later.',
    'auth/invalid-phone-number': 'Enter a valid Indian mobile number.',
    'auth/unauthorized-domain': 'This domain needs authorization in Firebase Console.',
    'auth/captcha-check-failed': 'Security verification failed. Please try again.',
    'auth/invalid-app-credential': 'App verification failed. Check Firebase domain and Android signing configuration.',
    'auth/network-request-failed': 'Connection failed. Check your internet connection.',
    'auth/operation-not-allowed': 'Phone sign-in must be enabled in Firebase Console.',
  };
  return messages[error?.code] || (error instanceof Error && !('code' in error) ? error.message : 'Phone authentication failed. Please try again.');
}

let verifier: RecaptchaVerifier | null = null;
let confirmation: ConfirmationResult | null = null;
let sentAt = 0;
let generation = 0;
let attempts = 0;
let busy = false;
let nativeVerified: Promise<UserCredential> | null = null;
let nativeSession = false;
let nativeRequestId = '';
let sendResolve: (() => void) | null = null;
let sendReject: ((error: Error) => void) | null = null;
let verifyResolve: ((result: UserCredential) => void) | null = null;
let verifyReject: ((error: Error) => void) | null = null;
let nativeTimer: ReturnType<typeof setTimeout>;

interface PhoneBridge { send(phone: string, requestId: string): void; verify(code: string, requestId: string): void; cancel(): void; }
declare global {
  interface Window {
    MYJPGPhoneAuth?: { postMessage(message: string): void };
    AndroidPhoneAuth?: PhoneBridge;
    onMYJPGPhoneAuth?: (event: { requestId: string; type: string; token?: string; code?: string }) => void;
  }
}
export function authApiUrl(path: string): string {
  const base = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  if (location.hostname === 'appassets.androidplatform.net' && !/^https:\/\//.test(base)) {
    throw new Error('Build Android with VITE_API_BASE_URL set to your HTTPS backend.');
  }
  return `${base}/api/auth/${path}`;
}
export async function authRequest(path: string, body?: unknown) {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let response: Response;
  try {
    response = await fetch(authApiUrl(path), {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body || {}), credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Verification service timed out. Please try again.');
    throw error;
  } finally { clearTimeout(timer); }
  const data = await response.json().catch(() => ({}));
  // Phone service authorization failures must not revoke a valid Google/Firebase
  // identity. Explicit logout remains owned by AuthContext.
  if (!response.ok) throw new Error(data.error || 'Authentication service unavailable.');
  return data;
}
function clearVerifier() {
  verifier?.clear(); verifier = null;
  document.getElementById('firebase-phone-recaptcha')?.remove();
}
function installNativeListener() {
  window.onMYJPGPhoneAuth = event => {
    if (event.requestId !== nativeRequestId) return;
    if (event.type === 'codeSent') { sendResolve?.(); sendResolve = null; sendReject = null; clearTimeout(nativeTimer); }
    if (event.type === 'error') {
      const error = Object.assign(new Error('Phone verification failed.'), { code: event.code });
      sendReject?.(error); verifyReject?.(error);
      sendResolve = sendReject = verifyResolve = verifyReject = null;
      clearTimeout(nativeTimer);
    }
    if (event.type === 'verified' && event.token && !nativeVerified) {
      // Native ID tokens are checked by Admin SDK; only then is a Web SDK session issued.
      const requestId = event.requestId;
      nativeVerified = authRequest('native-exchange', { idToken: event.token })
        .then(data => {
          if (requestId !== nativeRequestId) throw new Error('Verification cancelled.');
          return signInWithCustomToken(auth, data.customToken);
        });
      nativeVerified.then(result => {
        if (requestId !== nativeRequestId) return;
        sendResolve?.(); verifyResolve?.(result);
        window.dispatchEvent(new Event('myjpg:phone-verified'));
      }).catch(error => {
        if (requestId !== nativeRequestId) return;
        sendReject?.(error); verifyReject?.(error);
        window.dispatchEvent(new CustomEvent('myjpg:phone-error', { detail: phoneAuthError(error) }));
        nativeVerified = null;
      }).finally(() => { if (requestId !== nativeRequestId) return; sendResolve = sendReject = verifyResolve = verifyReject = null; clearTimeout(nativeTimer); });
    }
  };
}
export function phoneSentAt() { return Math.max(sentAt, Number(sessionStorage.getItem('myjpg_phone_attempt_at') || 0)); }
export async function sendPhoneCode(input: string): Promise<void> {
  if (busy) throw new Error('A verification request is already in progress.');
  const phone = normalizeIndianPhone(input);
  const lastAttempt = Number(sessionStorage.getItem('myjpg_phone_attempt_at') || 0);
  if (Date.now() - Math.max(sentAt, lastAttempt) < RESEND_MS) throw new Error('Wait 60 seconds before requesting another code.');
  busy = true;
  const version = ++generation;
  try {
    await authRequest('attempt', { phone });
    if (version !== generation) throw new Error('Verification cancelled.');
    sessionStorage.setItem('myjpg_phone_attempt_at', String(Date.now()));
    confirmation = null; nativeVerified = null; attempts = 0;
    if (window.MYJPGPhoneAuth) {
      window.AndroidPhoneAuth = {
        send: (phone, requestId) => window.MYJPGPhoneAuth!.postMessage(JSON.stringify({ action: 'send', phone, requestId })),
        verify: (code, requestId) => window.MYJPGPhoneAuth!.postMessage(JSON.stringify({ action: 'verify', code, requestId })),
        cancel: () => window.MYJPGPhoneAuth!.postMessage(JSON.stringify({ action: 'cancel' })),
      };
    }
    if (location.hostname === 'appassets.androidplatform.net' && !window.AndroidPhoneAuth) {
      throw new Error('Update Android System WebView to enable secure phone authentication.');
    }
    nativeSession = !!window.AndroidPhoneAuth;
    if (nativeSession) {
      installNativeListener();
      nativeRequestId = crypto.randomUUID();
      await new Promise<void>((resolve, reject) => {
        sendResolve = resolve; sendReject = reject;
        nativeTimer = setTimeout(() => { sendReject?.(new Error('Verification timed out. Please try again.')); sendReject = sendResolve = null; }, 120_000);
        window.AndroidPhoneAuth!.send(phone, nativeRequestId);
      });
    } else {
      clearVerifier();
      const container = document.createElement('div');
      container.id = 'firebase-phone-recaptcha'; document.body.appendChild(container);
      verifier = new RecaptchaVerifier(auth, container, { size: 'invisible' });
      confirmation = await signInWithPhoneNumber(auth, phone, verifier);
    }
    if (version !== generation) throw new Error('Verification cancelled.');
    sentAt = Date.now();
  } finally { busy = false; clearVerifier(); }
}
export async function verifyPhoneCode(code: string): Promise<UserCredential> {
  if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code from your SMS.');
  if (!sentAt || Date.now() - sentAt > CHALLENGE_MS) throw new Error('Verification expired. Request a new code.');
  if (attempts >= 5) throw new Error('Too many incorrect attempts. Request a new code.');
  if (busy) throw new Error('Verification is already in progress.');
  busy = true; attempts++;
  try {
    let result: UserCredential;
    if (nativeSession) {
      result = await (nativeVerified || new Promise<UserCredential>((resolve, reject) => {
        verifyResolve = resolve; verifyReject = reject;
        nativeTimer = setTimeout(() => { verifyReject?.(new Error('Verification timed out.')); verifyResolve = verifyReject = null; }, 30_000);
        window.AndroidPhoneAuth!.verify(code, nativeRequestId);
      }));
    } else {
      if (!confirmation) throw new Error('Request a new code to start verification.');
      result = await confirmation.confirm(code);
    }
    confirmation = null;
    await authRequest('session');
    return result;
  } finally { busy = false; }
}
export function cancelPhoneAuth() {
  generation++;
  sendReject?.(new Error('Verification cancelled.'));
  verifyReject?.(new Error('Verification cancelled.'));
  sendResolve = sendReject = verifyResolve = verifyReject = null;
  confirmation = null; sentAt = 0; nativeVerified = null; nativeRequestId = '';
  if (window.MYJPGPhoneAuth) window.MYJPGPhoneAuth.postMessage(JSON.stringify({ action: 'cancel' }));
  else window.AndroidPhoneAuth?.cancel();
  clearVerifier(); clearTimeout(nativeTimer);
}
