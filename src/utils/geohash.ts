const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/**
 * Encodes (lat, lng) into a standard base32 geohash string for Firestore spatial range queries.
 */
export function encodeGeohash(lat: number, lng: number, precision = 7): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
  let latMin = -90.0;
  let latMax = 90.0;
  let lngMin = -180.0;
  let lngMax = 180.0;

  let hash = '';
  let bit = 0;
  let ch = 0;
  let isEven = true;

  while (hash.length < precision) {
    if (isEven) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) {
        ch |= 1 << (4 - bit);
        lngMin = mid;
      } else {
        lngMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        ch |= 1 << (4 - bit);
        latMin = mid;
      } else {
        latMax = mid;
      }
    }
    isEven = !isEven;
    if (bit < 4) {
      bit++;
    } else {
      hash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }
  return hash;
}

/**
 * Returns geohash prefix bounds [start, end] covering an approximate search radius around (lat, lng).
 */
export function getGeohashSearchBounds(
  lat: number,
  lng: number,
  radiusKm: number
): Array<[string, string]> {
  const precision = radiusKm <= 2 ? 6 : radiusKm <= 12 ? 5 : 4;
  const latDelta = radiusKm / 111.32;
  const lngDelta = radiusKm / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));

  const samplePoints: Array<[number, number]> = [
    [lat, lng],
    [lat + latDelta, lng],
    [lat - latDelta, lng],
    [lat, lng + lngDelta],
    [lat, lng - lngDelta],
    [lat + latDelta * 0.7, lng + lngDelta * 0.7],
    [lat + latDelta * 0.7, lng - lngDelta * 0.7],
    [lat - latDelta * 0.7, lng + lngDelta * 0.7],
    [lat - latDelta * 0.7, lng - lngDelta * 0.7]
  ];

  const prefixes = new Set<string>();
  for (const [pLat, pLng] of samplePoints) {
    const g = encodeGeohash(pLat, pLng, precision);
    if (g) prefixes.add(g);
  }

  return Array.from(prefixes).map((prefix) => [prefix, `${prefix}~`]);
}

export const MAX_PRIVATE_RESUME_BYTES = 650 * 1024; // 650 KB (safely fits inside Firestore 1 MiB private doc with base64 encoding)

export const ALLOWED_RESUME_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword'
]);

export function validateResumeFile(file: File): { valid: boolean; error?: string } {
  const nameLower = file.name.toLowerCase();
  const hasValidExt =
    nameLower.endsWith('.pdf') || nameLower.endsWith('.docx') || nameLower.endsWith('.doc');
  const hasValidMime = !file.type || ALLOWED_RESUME_MIME_TYPES.has(file.type);

  if (!hasValidExt || !hasValidMime) {
    return {
      valid: false,
      error: 'Please upload a valid PDF or Word (.docx / .doc) resume file.'
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_PRIVATE_RESUME_BYTES) {
    return {
      valid: false,
      error: 'Resume file must be 650 KB or smaller for encrypted private storage.'
    };
  }
  return { valid: true };
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

/**
 * Formats an address safely for public display without exposing raw lat/lng coordinates.
 */
export function formatPublicWorkplaceLabel(locality?: string, city?: string, fallback?: string): string {
  const loc = (locality || '').trim();
  const c = (city || 'Jalpaiguri').trim();
  if (loc && c && !loc.toLowerCase().includes(c.toLowerCase())) {
    return `${loc}, ${c}`;
  }
  return loc || fallback || 'Jalpaiguri, West Bengal';
}
