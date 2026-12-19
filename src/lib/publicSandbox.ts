import type { ServiceAreaMode } from '../utils/serviceArea';
export const SANDBOX_STORAGE_KEY = 'myjpg_public_sandbox_v1';
export interface SandboxSession {
  mode: ServiceAreaMode;
  location: { lat: number; lng: number; name: string; locality: string; city?: string; district?: string; state?: string; country?: string; locationSource: 'simulated'; isApproximate: boolean; updatedAt: string };
}
export function readSandboxSession(): SandboxSession | null {
  try {
    const value = JSON.parse(localStorage.getItem(SANDBOX_STORAGE_KEY) || 'null');
    const point = value?.location;
    if (!point || point.locationSource !== 'simulated' || !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180 || typeof point.locality !== 'string' || typeof point.name !== 'string') return null;
    if (!['JALPAIGURI_CITY', 'JALPAIGURI_DISTRICT'].includes(value.mode)) return null;
    return value;
  } catch { return null; }
}
export function persistSandboxSession(session: SandboxSession | null) {
  try {
    if (session) localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(SANDBOX_STORAGE_KEY);
  } catch { /* Browsers with disabled storage still support an in-memory test session. */ }
}
