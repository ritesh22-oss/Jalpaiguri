import { Worker } from '../types';
import {
  JALPAIGURI_DEFAULT_LOCATION,
  JALPAIGURI_LOCALITIES,
  calculateHaversineDistance,
  formatDistanceString
} from '../data/jalpaiguriLocalities';

export function isWorkerActive(worker: Worker): boolean {
  const status = (worker.status || '').trim().toLowerCase();
  return !status || ['approved', 'active', 'verified', 'published'].includes(status);
}

export function isVerifiedPublishedWorker(worker: Worker): boolean {
  return worker.verified === true && isWorkerActive(worker);
}

export function isWorkerAvailable(availability?: string): boolean {
  if (!availability) return false;
  const normalized = availability.trim().toLowerCase();
  return ['available now', 'available today', 'available morning', 'available evening', 'full day'].includes(normalized);
}

export function resolveLocalityCoordinates(areaText?: string): {
  lat: number;
  lng: number;
  locality: string;
} {
  const normalized = (areaText || '').trim().toLowerCase();
  if (normalized) {
    const matched = JALPAIGURI_LOCALITIES.find((loc) => {
      return (
        normalized.includes(loc.shortName.toLowerCase()) ||
        normalized.includes(loc.name.toLowerCase()) ||
        normalized.includes(loc.id.toLowerCase()) ||
        loc.popularLandmarks.some((lm) => normalized.includes(lm.toLowerCase()))
      );
    });
    if (matched) {
      return {
        lat: matched.lat,
        lng: matched.lng,
        locality: matched.shortName
      };
    }
  }
  return {
    lat: JALPAIGURI_DEFAULT_LOCATION.lat,
    lng: JALPAIGURI_DEFAULT_LOCATION.lng,
    locality: areaText?.trim() || JALPAIGURI_DEFAULT_LOCATION.locality
  };
}

export function resolveWorkerCoordinates(worker: Worker): {
  lat: number;
  lng: number;
  locality: string;
} {
  if (
    typeof worker.lat === 'number' &&
    typeof worker.lng === 'number' &&
    Number.isFinite(worker.lat) &&
    Number.isFinite(worker.lng) &&
    worker.lat !== 0 &&
    worker.lng !== 0
  ) {
    return {
      lat: worker.lat,
      lng: worker.lng,
      locality: worker.locality || worker.location || worker.serviceArea || JALPAIGURI_DEFAULT_LOCATION.locality
    };
  }
  const areaHint = worker.locality || worker.location || worker.serviceArea;
  return resolveLocalityCoordinates(areaHint);
}

export function getWorkerDistance(
  worker: Worker,
  userLat: number,
  userLng: number
): { distanceKm: number; distanceText: string; lat: number; lng: number; locality: string } {
  const coords = resolveWorkerCoordinates(worker);
  const distanceKm = calculateHaversineDistance(userLat, userLng, coords.lat, coords.lng);
  return {
    distanceKm,
    distanceText: `${formatDistanceString(distanceKm)} away`,
    lat: coords.lat,
    lng: coords.lng,
    locality: coords.locality
  };
}
