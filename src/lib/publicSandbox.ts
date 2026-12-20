import type { ServiceAreaMode } from '../utils/serviceArea';
export const SANDBOX_STORAGE_KEY = 'myjpg_public_sandbox_v1';
export interface SandboxSession {
  mode: ServiceAreaMode;
  location: { lat: number; lng: number; name: string; locality: string; city?: string; district?: string; state?: string; country?: string; locationSource: 'simulated'; isApproximate: boolean; updatedAt: string };
}
export function clearLegacySandbox() {
  try {
    localStorage.removeItem(SANDBOX_STORAGE_KEY);
    window.sessionStorage?.removeItem(SANDBOX_STORAGE_KEY);
  } catch { /* Storage can be disabled. The new session is always in memory. */ }
}
