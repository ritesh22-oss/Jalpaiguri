import { apiUrl } from '../lib/apiUrl';

type NativePushChannel = EventTarget & { postMessage(message: string): void };

export interface NativeDeepLinkPayload {
  deepLink: string;
  category?: string;
  entityId?: string;
  notificationId?: string;
  type?: string;
}

const TOKEN_STORAGE_KEY = 'myjpg_active_fcm_token';

function getNativeChannel(): NativePushChannel | null {
  if (typeof window === 'undefined') return null;
  const ch = (window as Window & { MYJPGPush?: NativePushChannel }).MYJPGPush;
  return ch && typeof ch.postMessage === 'function' ? ch : null;
}

function invokeNativePush<T>(action: string, timeoutMs = 8000): Promise<T | null> {
  const channel = getNativeChannel();
  if (!channel) return Promise.resolve(null);

  return new Promise((resolve) => {
    const id = `push_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    let settled = false;

    const finish = (value: T | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      channel.removeEventListener('message', onMessage);
      resolve(value);
    };

    const onMessage = (event: Event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data || '{}');
        if (data.id !== id) return;
        finish(data as T);
      } catch {
        // Ignore unrelated or malformed messages.
      }
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    channel.addEventListener('message', onMessage);
    try {
      channel.postMessage(JSON.stringify({ id, action }));
    } catch {
      finish(null);
    }
  });
}

export function isNativePushAvailable(): boolean {
  return getNativeChannel() !== null;
}

export function getCachedFcmToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setCachedFcmToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function getNativeNotificationPermission(): Promise<boolean | null> {
  if (!isNativePushAvailable()) return null;
  const res = await invokeNativePush<{ granted?: boolean }>('getPermissionStatus', 5000);
  return typeof res?.granted === 'boolean' ? res.granted : null;
}

export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isNativePushAvailable()) return false;
  const res = await invokeNativePush<{ granted?: boolean }>('requestPermission', 60_000);
  return Boolean(res?.granted);
}

export async function fetchNativeFcmToken(): Promise<string | null> {
  if (!isNativePushAvailable()) return null;
  const res = await invokeNativePush<{ token?: string | null }>('getToken', 10_000);
  const token = typeof res?.token === 'string' && res.token.length >= 20 ? res.token : null;
  if (token) setCachedFcmToken(token);
  return token;
}

export async function registerTokenWithBackend(token: string, idToken: string): Promise<boolean> {
  if (!token || !idToken) return false;
  try {
    const res = await fetch(apiUrl('/api/discover/devices/register'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        token,
        platform: 'android',
        appVersion: (window as any).AndroidGoogleAuth?.getAppVersion?.() || 'web'
      })
    });
    if (res.ok) {
      setCachedFcmToken(token);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function requestPermissionAndRegister(idToken: string | null | undefined): Promise<{
  supported: boolean;
  granted: boolean;
  registered: boolean;
}> {
  if (!isNativePushAvailable()) {
    return { supported: false, granted: false, registered: false };
  }
  const granted = await requestNativeNotificationPermission();
  if (!granted || !idToken) {
    return { supported: true, granted, registered: false };
  }
  const token = await fetchNativeFcmToken();
  if (!token) {
    return { supported: true, granted: true, registered: false };
  }
  const registered = await registerTokenWithBackend(token, idToken);
  return { supported: true, granted: true, registered };
}

export async function unregisterCurrentToken(idToken?: string | null): Promise<void> {
  const cached = getCachedFcmToken();
  const token = cached || (isNativePushAvailable() ? await fetchNativeFcmToken() : null);

  if (token && idToken) {
    try {
      await fetch(apiUrl('/api/discover/devices/unregister'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ token })
      });
    } catch {
      // Best-effort server disassociation before sign-out.
    }
  }

  if (isNativePushAvailable()) {
    await invokeNativePush('deleteToken', 4000);
  }
  setCachedFcmToken(null);
}

export async function consumePendingDeepLink(): Promise<NativeDeepLinkPayload | null> {
  if (!isNativePushAvailable()) return null;
  const res = await invokeNativePush<{ payload?: NativeDeepLinkPayload | null }>('getPendingDeepLink', 5000);
  const payload = res?.payload || null;
  if (payload?.deepLink) {
    await invokeNativePush('clearPendingDeepLink', 3000);
    return payload;
  }
  return null;
}

export function clearLocalPushState() {
  setCachedFcmToken(null);
}
