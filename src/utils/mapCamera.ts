export interface ActiveMapLocation { lat: number; lng: number; locationSource?: string; accuracy?: number; }
export function cameraLocationKey(location: ActiveMapLocation | null): string | null {
  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng) || Math.abs(location.lat) > 90 || Math.abs(location.lng) > 180) return null;
  if (location.locationSource === 'simulated') return `simulated:${location.lat}:${location.lng}`;
  return location.locationSource === 'gps' ? 'gps' : null;
}
export function initialLocationCamera(location: ActiveMapLocation | null, previousKey: string | null) {
  const key = cameraLocationKey(location);
  return key && key !== previousKey ? { key, center: { lat: location!.lat, lng: location!.lng }, zoom: 17 } : null;
}
