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

export interface AdaptivePadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Computes safe Google Maps fitBounds padding relative to the actual map viewport
 * so short/inline containers (e.g. 200-340px tall) never lose their inner bounds box.
 */
export function computeAdaptiveRoutePadding(widthPx: number, heightPx: number): AdaptivePadding {
  const w = Number.isFinite(widthPx) && widthPx > 0 ? widthPx : 360;
  const h = Number.isFinite(heightPx) && heightPx > 0 ? heightPx : 320;

  const maxHPad = Math.max(8, Math.floor(w * 0.22));
  const maxVPad = Math.max(8, Math.floor(h * 0.22));

  const horiz = Math.min(maxHPad, Math.max(12, Math.min(44, Math.floor(w * 0.11))));
  const vert = Math.min(maxVPad, Math.max(12, Math.min(44, Math.floor(h * 0.14))));

  return {
    top: vert,
    right: horiz,
    bottom: vert,
    left: horiz
  };
}

/**
 * Estimates the diagonal span in meters of a set of lat/lng points.
 */
export function computePointsSpanMeters(points: Array<{ lat: number; lng: number }>): number {
  const valid = points.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
  if (valid.length < 2) return 0;

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const pt of valid) {
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
    if (pt.lng < minLng) minLng = pt.lng;
    if (pt.lng > maxLng) maxLng = pt.lng;
  }

  const R = 6371000;
  const dLat = ((maxLat - minLat) * Math.PI) / 180;
  const dLng = ((maxLng - minLng) * Math.PI) / 180;
  const midLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(midLatRad) * Math.cos(midLatRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Clamps fitBounds zoom so same-point or ultra-short routes settle cleanly at
 * detailed street level without over-zooming into pixelation or zooming too far out.
 */
export function clampRouteFitZoom(currentZoom: number | null | undefined, spanMeters: number): number | null {
  if (!Number.isFinite(currentZoom as number)) {
    return spanMeters < 150 ? 18 : null;
  }
  const z = currentZoom as number;
  if (spanMeters < 150) {
    return 18;
  }
  if (z > 18.5) {
    return 18.5;
  }
  if (spanMeters <= 900 && z < 15.5) {
    return 16;
  }
  return z;
}

