import { APP_VERSION, COMMERCE_API_VERSION } from '../lib/commerceApiVersion';

export const WEB_VERSION = APP_VERSION;
export const WEB_RELEASE_SEQUENCE = 114; // Monotonic integer matching 1.1.14; increment on each published web release
export const MINIMUM_NATIVE_VERSION_CODE = 119;
export const APPROVED_UPDATE_ORIGIN = 'https://jalpaiguri-9xup.vercel.app';
export const API_VERSION = COMMERCE_API_VERSION;

export const WEB_BUILD_ID: string = (() => {
  const injected = typeof __MYJPG_BUILD_ID__ !== 'undefined' ? __MYJPG_BUILD_ID__ : '';
  return injected || `dev-${WEB_RELEASE_SEQUENCE}`;
})();

declare const __MYJPG_BUILD_ID__: string | undefined;

export type UpdateClassification = 'none' | 'web' | 'native';

export interface WebAssetFile {
  path: string;
  sha256: string;
  sizeBytes: number;
}

export interface UpdateManifest {
  releaseId: string;
  webVersion: string;
  releaseSequence: number;
  buildId: string;
  gitCommit: string | null;
  channel: 'production';
  publishedAt: string;
  apiVersion: string;
  minimumNativeVersionCode: number;
  approvedOrigin: string;
  assetsManifestUrl: string;
  updateType: 'web' | 'native';
  mandatory: boolean;
  releaseNotes: string[];
  status: 'published';
}

export interface NativeVersionInfo {
  isAndroidNative: boolean;
  versionName: string;
  versionCode: number;
  activeWebSequence: number;
  activeWebVersion: string;
  activeReleaseId: string | null;
  rolledBackFrom: string | null;
  supportsOtaWebUpdate: boolean;
}

export function isApprovedUpdateUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    return parsed.protocol === 'https:' && parsed.origin === APPROVED_UPDATE_ORIGIN;
  } catch {
    return false;
  }
}

/**
 * Compares monotonic release sequences and native versionCode (never string sorting).
 * Prevents accidental downgrades and classifies native vs web updates cleanly.
 */
export function evaluateUpdate(
  current: { webSequence: number; nativeVersionCode: number },
  remote: UpdateManifest
): { kind: UpdateClassification; compatible: boolean; reason?: string } {
  if (!remote || remote.status !== 'published') {
    return { kind: 'none', compatible: true, reason: 'Release is not published.' };
  }
  if (!isApprovedUpdateUrl(remote.approvedOrigin) || !isApprovedUpdateUrl(remote.assetsManifestUrl)) {
    return { kind: 'none', compatible: false, reason: 'Update origin is not trusted.' };
  }
  if (!Number.isInteger(remote.releaseSequence) || remote.releaseSequence < 0) {
    return { kind: 'none', compatible: false, reason: 'Invalid release sequence.' };
  }
  // Never downgrade to an older or identical web release
  if (remote.releaseSequence <= current.webSequence && remote.minimumNativeVersionCode <= current.nativeVersionCode) {
    return { kind: 'none', compatible: true };
  }
  // If remote requires a newer native shell, route to native update path
  if (remote.minimumNativeVersionCode > current.nativeVersionCode || remote.updateType === 'native') {
    return {
      kind: 'native',
      compatible: false,
      reason: `Requires Android app versionCode ${remote.minimumNativeVersionCode} or higher.`,
    };
  }
  return { kind: 'web', compatible: true };
}
