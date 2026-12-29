import { apiUrl } from '../lib/apiUrl';
import {
  WEB_BUILD_ID,
  WEB_RELEASE_SEQUENCE,
  WEB_VERSION,
  MINIMUM_NATIVE_VERSION_CODE,
  evaluateUpdate,
  type NativeVersionInfo,
  type UpdateManifest,
} from '../config/appVersion';

export type UpdateUiState =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'web_update_available'
  | 'native_update_available'
  | 'preparing'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'restarting'
  | 'updated'
  | 'failed'
  | 'offline'
  | 'incompatible'
  | 'rolled_back';

const LAST_CHECKED_KEY = 'myjpg_update_last_checked_at';
const DISMISSED_SEQ_KEY = 'myjpg_update_dismissed_seq';
const UPDATE_TARGET_SEQ_KEY = 'myjpg_update_target_seq';

// Critical-operation guard so ordinary updates never interrupt payments, KYC, or active deliveries
const activeCriticalOps = new Set<string>();
export function setCriticalOperationActive(key: string, active: boolean) {
  if (active) activeCriticalOps.add(key);
  else activeCriticalOps.delete(key);
}
export function hasCriticalOperation(): boolean {
  return activeCriticalOps.size > 0;
}

interface NativeUpdatesBridge {
  postMessage: (msg: string) => void;
}

function getNativeBridge(): NativeUpdatesBridge | null {
  const w = window as unknown as { MYJPGUpdates?: NativeUpdatesBridge };
  return w.MYJPGUpdates ?? null;
}

const pendingNativeCallbacks = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

export function installNativeUpdateListener() {
  const w = window as unknown as { onMYJPGUpdateEvent?: (payload: string) => void };
  if (w.onMYJPGUpdateEvent) return;
  w.onMYJPGUpdateEvent = (raw: string) => {
    try {
      const msg = JSON.parse(raw) as { id?: string; ok?: boolean; data?: unknown; error?: string };
      if (msg.id && pendingNativeCallbacks.has(msg.id)) {
        const cb = pendingNativeCallbacks.get(msg.id)!;
        pendingNativeCallbacks.delete(msg.id);
        if (msg.ok) cb.resolve(msg.data);
        else cb.reject(new Error(msg.error || 'Native update error'));
      }
    } catch {
      // Ignore malformed bridge events
    }
  };
}

function callNative<T>(action: string, payload: Record<string, unknown> = {}, timeoutMs = 15000): Promise<T> {
  const bridge = getNativeBridge();
  if (!bridge) return Promise.reject(new Error('Native update bridge unavailable'));
  installNativeUpdateListener();
  const id = `upd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingNativeCallbacks.delete(id);
      reject(new Error('Native update request timed out'));
    }, timeoutMs);
    pendingNativeCallbacks.set(id, {
      resolve: (v) => {
        clearTimeout(timer);
        resolve(v as T);
      },
      reject: (e) => {
        clearTimeout(timer);
        reject(e);
      },
    });
    bridge.postMessage(JSON.stringify({ id, action, ...payload }));
  });
}

export async function getNativeVersionInfo(): Promise<NativeVersionInfo> {
  if (getNativeBridge()) {
    try {
      return await callNative<NativeVersionInfo>('getInfo', {}, 3000);
    } catch {
      // Fall through to safe web defaults
    }
  }
  return {
    isAndroidNative: Boolean(getNativeBridge()),
    versionName: WEB_VERSION,
    versionCode: MINIMUM_NATIVE_VERSION_CODE,
    activeWebSequence: WEB_RELEASE_SEQUENCE,
    activeWebVersion: WEB_VERSION,
    activeReleaseId: null,
    rolledBackFrom: null,
    supportsOtaWebUpdate: Boolean(getNativeBridge()),
  };
}

export function markWebBundleHealthy() {
  if (getNativeBridge()) {
    void callNative('markReady', { releaseSequence: WEB_RELEASE_SEQUENCE }, 3000).catch(() => {});
  }
  // Confirm whether a prior update just completed successfully without looping
  try {
    const targetRaw = sessionStorage.getItem(UPDATE_TARGET_SEQ_KEY);
    if (targetRaw) {
      sessionStorage.removeItem(UPDATE_TARGET_SEQ_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

export function getLastCheckedAt(): string | null {
  try {
    return localStorage.getItem(LAST_CHECKED_KEY);
  } catch {
    return null;
  }
}

export function dismissUpdateSequence(seq: number) {
  try {
    localStorage.setItem(DISMISSED_SEQ_KEY, String(seq));
  } catch {
    // Ignore storage issues
  }
}

export function isSequenceDismissed(seq: number): boolean {
  try {
    return Number(localStorage.getItem(DISMISSED_SEQ_KEY) || 0) >= seq;
  } catch {
    return false;
  }
}

let inFlightCheck: Promise<{ state: UpdateUiState; manifest: UpdateManifest | null; nativeInfo: NativeVersionInfo; reason?: string }> | null = null;

export async function checkForUpdates(): Promise<{
  state: UpdateUiState;
  manifest: UpdateManifest | null;
  nativeInfo: NativeVersionInfo;
  reason?: string;
}> {
  if (inFlightCheck) return inFlightCheck;

  inFlightCheck = (async () => {
    const nativeInfo = await getNativeVersionInfo();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { state: 'offline' as UpdateUiState, manifest: null, nativeInfo, reason: 'No internet connection.' };
    }
    try {
      const res = await fetch(apiUrl('/api/app/version'), { cache: 'no-store' });
      if (!res.ok) {
        return {
          state: 'failed' as UpdateUiState,
          manifest: null,
          nativeInfo,
          reason: `Update service returned HTTP ${res.status}.`,
        };
      }
      const manifest = (await res.json()) as UpdateManifest;
      try {
        localStorage.setItem(LAST_CHECKED_KEY, new Date().toISOString());
      } catch {
        // Ignore storage error
      }

      const currentSeq = Math.max(WEB_RELEASE_SEQUENCE, nativeInfo.activeWebSequence || 0);
      const evaluation = evaluateUpdate(
        { webSequence: currentSeq, nativeVersionCode: nativeInfo.versionCode },
        manifest
      );

      if (evaluation.kind === 'native') {
        return {
          state: 'native_update_available' as UpdateUiState,
          manifest,
          nativeInfo,
          reason: evaluation.reason,
        };
      }
      if (!evaluation.compatible) {
        return {
          state: 'incompatible' as UpdateUiState,
          manifest,
          nativeInfo,
          reason: evaluation.reason,
        };
      }
      if (evaluation.kind === 'web') {
        return {
          state: 'web_update_available' as UpdateUiState,
          manifest,
          nativeInfo,
        };
      }
      return {
        state: nativeInfo.rolledBackFrom ? ('rolled_back' as UpdateUiState) : ('up_to_date' as UpdateUiState),
        manifest,
        nativeInfo,
      };
    } catch (err) {
      return {
        state: 'failed' as UpdateUiState,
        manifest: null,
        nativeInfo,
        reason: err instanceof Error ? err.message : 'Unable to check for updates.',
      };
    } finally {
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

/**
 * Applies a compatible web update safely WITHOUT signing the user out or clearing
 * localStorage / IndexedDB / cookies / SharedPreferences.
 */
export async function applyWebUpdate(
  manifest: UpdateManifest,
  onStatus?: (state: UpdateUiState) => void
): Promise<void> {
  if (hasCriticalOperation()) {
    throw new Error('An update is ready. Complete your current activity before restarting.');
  }

  onStatus?.('preparing');
  try {
    sessionStorage.setItem(UPDATE_TARGET_SEQ_KEY, String(manifest.releaseSequence));
  } catch {
    // Ignore storage issues
  }

  // Native Android OTA path: downloads manifest & SHA-256 verified assets into app storage on the SAME origin.
  if (getNativeBridge()) {
    onStatus?.('downloading');
    await callNative('applyWebUpdate', { manifest }, 120_000);
    onStatus?.('restarting');
    // Native side reloads https://appassets.androidplatform.net/assets/www/index.html preserving all auth & data.
    return;
  }

  // Web / PWA path: trigger waiting service worker & delete obsolete static caches only (never auth storage).
  onStatus?.('verifying');
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    } catch {
      // Safe fallback to cache refresh + reload
    }
  }
  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('myjpg-static-cache-')).map((k) => caches.delete(k)));
    } catch {
      // Ignore cache API failures
    }
  }
  onStatus?.('restarting');
  window.location.reload();
}

export function getLoadedBuildSummary() {
  return {
    webVersion: WEB_VERSION,
    releaseSequence: WEB_RELEASE_SEQUENCE,
    buildId: WEB_BUILD_ID,
  };
}
