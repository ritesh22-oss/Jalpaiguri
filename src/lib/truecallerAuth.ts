import { signInWithCustomToken } from 'firebase/auth';
import { auth } from './firebase';

export type TruecallerPhase = 'connecting' | 'waiting' | 'verified';

export interface TruecallerAuthResult {
  success: boolean;
  isNewUser?: boolean;
  code?: 'unavailable' | 'cancelled' | 'expired' | 'failed' | 'network';
  message?: string;
}

function apiUrl(path: string): string {
  const base = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  return `${base}/api/truecaller/${path}`;
}

/** Truecaller Web SDK deep links are supported only on Android mobile browsers. */
export function isAndroidMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroidWebView = ua.includes('; wv');
  return isAndroid && !isIOS && !isAndroidWebView;
}

async function cancelTransaction(requestId: string): Promise<void> {
  if (!requestId) return;
  try {
    await fetch(apiUrl('cancel'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId }),
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    // Best-effort cleanup only.
  }
}

export async function authenticateWithTruecaller(options: {
  lang: 'en' | 'bn';
  onPhase?: (phase: TruecallerPhase) => void;
  signal?: AbortSignal;
}): Promise<TruecallerAuthResult> {
  if (!isAndroidMobileBrowser()) {
    return {
      success: false,
      code: 'unavailable',
      message: 'Truecaller is unavailable on this device.',
    };
  }

  options.onPhase?.('connecting');

  let requestId = '';
  let deepLinkUrl = '';
  let expiresAt = Date.now() + 180_000;

  try {
    const startRes = await fetch(apiUrl('start'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: options.lang }),
      credentials: 'include',
      cache: 'no-store',
      signal: options.signal,
    });
    const startData = await startRes.json().catch(() => ({}));
    if (!startRes.ok || !startData.requestId || !startData.deepLinkUrl) {
      return {
        success: false,
        code: 'failed',
        message: startData.error || 'Verification failed. Please try again.',
      };
    }
    requestId = startData.requestId;
    deepLinkUrl = startData.deepLinkUrl;
    if (typeof startData.expiresAt === 'number') {
      expiresAt = startData.expiresAt;
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { success: false, code: 'cancelled', message: 'Truecaller authentication cancelled.' };
    }
    return {
      success: false,
      code: 'network',
      message: 'Verification failed. Please try again.',
    };
  }

  // Trigger the Truecaller Android app bottom-sheet deep link.
  window.location.href = deepLinkUrl;

  // Give the OS/browser 750ms to hand off focus to the Truecaller app.
  await new Promise<void>(resolve => {
    const t = setTimeout(resolve, 750);
    options.signal?.addEventListener('abort', () => {
      clearTimeout(t);
      resolve();
    }, { once: true });
  });

  if (options.signal?.aborted) {
    void cancelTransaction(requestId);
    return { success: false, code: 'cancelled', message: 'Truecaller authentication cancelled.' };
  }

  if (document.hasFocus() && document.visibilityState === 'visible') {
    void cancelTransaction(requestId);
    return {
      success: false,
      code: 'unavailable',
      message: 'Truecaller is unavailable on this device.',
    };
  }

  options.onPhase?.('waiting');

  return new Promise<TruecallerAuthResult>(resolve => {
    let settled = false;
    let returnedAt = 0;
    let inFlight = false;

    const cleanup = () => {
      clearInterval(pollTimer);
      clearTimeout(expireTimer);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onVisibility);
      options.signal?.removeEventListener('abort', onAbort);
    };

    const finish = (result: TruecallerAuthResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const checkStatus = async () => {
      if (settled || inFlight) return;
      inFlight = true;
      try {
        const res = await fetch(apiUrl(`status?requestId=${encodeURIComponent(requestId)}`), {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          signal: options.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          finish({
            success: false,
            code: 'failed',
            message: data.error || 'Verification failed. Please try again.',
          });
          return;
        }

        if (data.status === 'verified' && typeof data.customToken === 'string') {
          options.onPhase?.('verified');
          await signInWithCustomToken(auth, data.customToken);
          finish({
            success: true,
            isNewUser: Boolean(data.isNewUser),
          });
          return;
        }

        if (data.status === 'cancelled') {
          finish({
            success: false,
            code: 'cancelled',
            message: 'Truecaller authentication cancelled.',
          });
          return;
        }

        if (data.status === 'expired') {
          finish({
            success: false,
            code: 'expired',
            message: 'Verification failed. Please try again.',
          });
          return;
        }

        if (data.status === 'failed' || data.status === 'consumed') {
          finish({
            success: false,
            code: 'failed',
            message: data.error || 'Verification failed. Please try again.',
          });
          return;
        }

        // Still pending: if user returned to browser and >6s elapsed with no callback, treat as cancelled.
        if (returnedAt > 0 && Date.now() - returnedAt > 6000 && document.hasFocus()) {
          void cancelTransaction(requestId);
          finish({
            success: false,
            code: 'cancelled',
            message: 'Truecaller authentication cancelled.',
          });
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          void cancelTransaction(requestId);
          finish({ success: false, code: 'cancelled', message: 'Truecaller authentication cancelled.' });
        }
      } finally {
        inFlight = false;
      }
    };

    const onReturn = () => {
      if (returnedAt === 0) returnedAt = Date.now();
      void checkStatus();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        onReturn();
      }
    };

    const onAbort = () => {
      void cancelTransaction(requestId);
      finish({ success: false, code: 'cancelled', message: 'Truecaller authentication cancelled.' });
    };

    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onVisibility);
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const pollTimer = setInterval(() => {
      void checkStatus();
    }, 1500);

    const remainingMs = Math.max(5_000, expiresAt - Date.now());
    const expireTimer = setTimeout(() => {
      void cancelTransaction(requestId);
      finish({
        success: false,
        code: 'expired',
        message: 'Verification failed. Please try again.',
      });
    }, remainingMs);

    void checkStatus();
  });
}
