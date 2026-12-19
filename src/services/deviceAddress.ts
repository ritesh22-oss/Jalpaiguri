import { resolveGoogleMapsApiKey } from '../utils/googleMapsHelpers';
import { apiClient } from './apiClient';

export interface DeviceAddress {
  name: string; locality: string; city: string; district: string; state: string; country: string; pincode: string; road: string;
  source: 'server' | 'browser';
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
export function addressFromGoogle(result: google.maps.GeocoderResult): DeviceAddress {
  const get = (type: string) => result.address_components?.find(part => part.types.includes(type))?.long_name || '';
  const city = get('locality') || get('postal_town');
  return { name: result.formatted_address, locality: get('sublocality_level_1') || get('neighborhood') || city,
    city, district: get('administrative_area_level_2'), state: get('administrative_area_level_1'), country: get('country'),
    pincode: get('postal_code'), road: get('route'), source: 'browser' };
}
export async function browserReverseGeocode(lat: number, lng: number): Promise<DeviceAddress> {
  const Geocoder = await loadGeocoder();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Browser address lookup timed out.')), 8000);
    const pending = new Geocoder().geocode({ location: { lat, lng } }, (results, status) => {
      clearTimeout(timer);
      if (status === 'OK' && results?.[0]?.formatted_address) resolve(addressFromGoogle(results[0]));
      else reject(new Error(`Browser address lookup failed (${status}).`));
    });
    // Callback and Promise forms may both report a provider failure.
    void pending?.catch(() => {});
  });
}
export async function resolveDeviceAddress(lat: number, lng: number,
  backend = (a: number, b: number) => apiClient.reverseGeocode(a, b), browser = browserReverseGeocode): Promise<DeviceAddress> {
  try {
    const data = await backend(lat, lng);
    if (data.success && (data.name || data.locality || data.city)) return { name: data.name || data.locality || data.city,
      locality: data.locality || data.city || '', city: data.city || '', district: data.district || '', state: data.state || '',
      country: data.country || '', pincode: data.pincode || '', road: data.road || '', source: 'server' };
  } catch { /* The existing browser key can resolve addresses when a REST key is misconfigured. */ }
  return browser(lat, lng);
}
