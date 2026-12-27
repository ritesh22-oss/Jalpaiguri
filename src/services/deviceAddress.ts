import { readableAddress, selectGeocodedAddress } from '../utils/placeAddress';
import { resolveGoogleMapsApiKey } from '../utils/googleMapsHelpers';
import { apiClient } from './apiClient';

export interface DeviceAddress {
  name: string; locality: string; city: string; district: string; state: string; country: string; pincode: string; road: string;
  neighbourhood?: string; sublocality?: string; houseNumber?: string; premise?: string; subpremise?: string;
  sublocalityLevels?: string[]; areaChoices?: string[]; addressEvidence?: boolean; providerId?: string;
  source: 'server' | 'browser' | 'native';
}
const uniqueParts = (...parts: Array<string | undefined>) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const trimmed = part?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
};
export function formatAddressLabel(address: Pick<DeviceAddress, 'locality' | 'city' | 'district' | 'state'>): string {
  return uniqueParts(address.locality, address.city, !address.locality ? address.district : '', !address.locality && !address.city ? address.state : '').join(', ');
}
let loadingMaps: Promise<void> | null = null;
async function loadGeocoder() {
  if (typeof window === 'undefined') throw new Error('Browser geocoder is unavailable.');
  if (!window.google?.maps) {
    if (!loadingMaps) loadingMaps = (async () => {
      const key = await resolveGoogleMapsApiKey();
      if (!key) throw new Error('No authorized browser Maps key is configured.');
      await new Promise<void>((resolve, reject) => {
        const existing = document.querySelector<HTMLScriptElement>('script[src*="maps.googleapis.com/maps/api/js"]');
        const script = existing || document.createElement('script');
        const timer = window.setTimeout(() => finish(new Error('Browser Maps loading timed out.')), 12000);
        let settled = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true; window.clearTimeout(timer);
          if (error && !existing) script.remove();
          error ? reject(error) : resolve();
        };
        if (window.google?.maps) return finish();
        script.addEventListener('load', () => { if (window.google?.maps?.importLibrary || window.google?.maps?.Geocoder) finish(); }, { once: true });
        script.addEventListener('error', () => finish(new Error('Browser Maps could not be loaded.')), { once: true });
        if (!existing) {
          (window as any).__myjpgGeocoderReady = () => finish();
          script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, v: 'weekly', loading: 'async', callback: '__myjpgGeocoderReady' })}`;
          script.async = true;
          document.head.appendChild(script);
        }
      });
    })().catch(error => { loadingMaps = null; throw error; });
    await loadingMaps;
  }
  if (google.maps.importLibrary) return (await google.maps.importLibrary('geocoding') as google.maps.GeocodingLibrary).Geocoder;
  return google.maps.Geocoder;
}
export function addressFromGoogle(result: google.maps.GeocoderResult, allResults?: google.maps.GeocoderResult[], origin?: { lat: number; lng: number }): DeviceAddress {
  const address = selectGeocodedAddress(allResults?.length ? allResults : [result], origin);
  if (!address) return { name: '', locality: '', city: '', district: '', state: '', country: '', pincode: '', road: '', source: 'browser' };
  const { neighbourhood, sublocality, sublocalityLevels, areaChoices, addressEvidence, name, locality, city,
    district, state, country, pincode, road, houseNumber, premise, subpremise } = address;
  const fields = { neighbourhood, sublocality, sublocalityLevels, areaChoices, addressEvidence, name, locality, city,
    district, state, country, pincode, road, houseNumber, premise, subpremise, providerId: address.result.place_id };
  return { ...fields, source: 'browser' };
}
export async function browserReverseGeocode(lat: number, lng: number): Promise<DeviceAddress> {
  const Geocoder = await loadGeocoder();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Browser address lookup timed out.')), 8000);
    const pending = new Geocoder().geocode({ location: { lat, lng } }, (results, status) => {
      clearTimeout(timer);
      if (status === 'OK' && results?.length) resolve(addressFromGoogle(results[0], results, { lat, lng }));
      else reject(new Error(`Browser address lookup failed (${status}).`));
    });
    // Callback and Promise forms may both report a provider failure.
    void pending?.catch(() => {});
  });
}
const RATE_LIMIT_COOLDOWN_MS = 60 * 1000;
const addressInFlight = new Map<string, Promise<DeviceAddress>>();
let rateLimitedUntil = 0;

function isQuotaOrBillingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { status?: number; message?: string; data?: { code?: string; error?: string } };
  if (err.status === 429) return true;
  const text = `${err.message || ''} ${err.data?.code || ''} ${err.data?.error || ''}`;
  return /BILLING|OVER_QUERY_LIMIT|OVER_DAILY_LIMIT|RESOURCE_EXHAUSTED|quota is exhausted|busy right now/i.test(text);
}

const defaultBackendReverseGeocode = (a: number, b: number) => apiClient.reverseGeocode(a, b, { preferServer: true });
export async function resolveDeviceAddress(lat: number, lng: number,
  backend = defaultBackendReverseGeocode, browser = browserReverseGeocode): Promise<DeviceAddress> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Invalid location');
  const useCache = backend === defaultBackendReverseGeocode && browser === browserReverseGeocode;
  const cacheKey = `${lat},${lng}`;
  if (useCache) {
    if (Date.now() < rateLimitedUntil) {
      const err: Error & { status?: number } = new Error('Address lookup is busy right now. Please retry shortly.');
      err.status = 429;
      throw err;
    }
    const inflight = addressInFlight.get(cacheKey);
    if (inflight) return inflight;
  }
  const run = async (): Promise<DeviceAddress> => {
    const native = await nativeReverseGeocode(lat, lng).catch(() => null);
    if (native?.road && native.neighbourhood) return native;
    let backendError: unknown = null;
    try {
      const data = await backend(lat, lng);
      if (data.success && (data.name || data.locality || data.city)) {
        const locality = data.locality || data.city || '';
        const city = data.city || '';
        const district = data.district || '';
        const state = data.state || '';
        return { name: readableAddress(data.name) || formatAddressLabel({ locality, city, district, state }),
        areaChoices: data.areaChoices, addressEvidence: data.addressEvidence, sublocalityLevels: data.sublocalityLevels, providerId: data.placeId,
        houseNumber: data.houseNumber, premise: data.premise, subpremise: data.subpremise, neighbourhood: data.neighbourhood, sublocality: data.sublocality,
        locality: data.locality || data.city || '', city: data.city || '', district: data.district || '', state: data.state || '',
        country: data.country || '', pincode: data.pincode || '', road: data.road || '', source: 'server' };
      }
    } catch (error) {
      backendError = error;
      if (isQuotaOrBillingError(error)) {
        if (useCache && (error as { status?: number })?.status === 429) {
          rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
        }
        if (native) return native;
        throw error;
      }
      /* The existing browser key can resolve addresses when a REST key is misconfigured. */
    }
    try {
      const browserAddress = await browser(lat, lng);
      if (browserAddress?.locality || browserAddress?.city || browserAddress?.name) return browserAddress;
    } catch { /* Both address providers were unavailable. */ }
    if (native) return native;
    if (backendError instanceof Error) throw new Error('No address could be resolved for this location.');
    throw new Error('No address could be resolved for this location.');
  };
  if (!useCache) return run();
  const promise = run()
    .finally(() => {
      addressInFlight.delete(cacheKey);
    });
  addressInFlight.set(cacheKey, promise);
  return promise;
}

const nativeAddressCallbacks = new Map<string, (payload: unknown) => void>();
async function nativeReverseGeocode(lat: number, lng: number): Promise<DeviceAddress | null> {
  if (typeof window === 'undefined') return null;
  const bridge = (window as any).AndroidLocation;
  if (!bridge || typeof bridge.reverseGeocode !== 'function') return null;
  const requestId = `address-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const callbacks = nativeAddressCallbacks;
  (window as any).__myjpgNativeAddress = (id: string, payload: unknown) => callbacks.get(id)?.(payload);
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      callbacks.delete(requestId);
      reject(new Error('Native address lookup timed out.'));
    }, 7000);
    callbacks.set(requestId, (payload: any) => {
      window.clearTimeout(timer);
      callbacks.delete(requestId);
      if (!payload?.success) return reject(new Error(payload?.error || 'Native address lookup failed.'));
      const locality = String(payload.locality || '');
      const city = String(payload.city || '');
      const district = String(payload.district || '');
      const state = String(payload.state || '');
      resolve({ name: readableAddress(payload.name) || formatAddressLabel({ locality, city, district, state }), locality, city, district, state,
        neighbourhood: readableAddress(payload.neighbourhood), houseNumber: readableAddress(payload.houseNumber), premise: readableAddress(payload.premise),
        country: String(payload.country || ''), pincode: String(payload.postalCode || ''), road: String(payload.road || ''), source: 'native' });
    });
    try { bridge.reverseGeocode(lat, lng, requestId); } catch (error) { callbacks.delete(requestId); window.clearTimeout(timer); reject(error); }
  });
}
