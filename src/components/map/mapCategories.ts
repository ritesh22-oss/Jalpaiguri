import { readableAddress } from '../../utils/placeAddress';
import { hasProviderFoodType } from '../../utils/foodIdentity';
import { ExplorePlaceCategory, ExplorePlaceItem } from '../../types';
import { calculateHaversineDistance } from '../../utils/serviceArea';

export type MapCategoryId =
  | 'nearby'
  | 'food'
  | 'medical'
  | 'shops'
  | 'workers'
  | 'banks'
  | 'jobs'
  | 'blood'
  | 'transport'
  | 'vehicle'
  | 'rentals'
  | 'education'
  | 'animal';

export interface MapCategoryConfig {
  id: MapCategoryId;
  label: string;
  labelBn: string;
  /** Marker accent hex color */
  color: string;
  /** Icon tint classes for inactive compact category cards (light + dark) */
  iconClass: string;
  /** Subtle icon container background classes (light + dark) */
  iconBgClass: string;
  /** Places API (New) Nearby Search includedTypes */
  placesTypes?: string[];
  /** Fallback text query when includedTypes isn't expressive enough */
  placesQuery?: string;
}

export const HOME_MAP_CATEGORIES: MapCategoryConfig[] = [
  {
    id: 'nearby',
    label: 'Nearby',
    labelBn: 'নিকটস্থ',
    color: '#0284C7',
    iconClass: 'text-sky-600 dark:text-sky-400',
    iconBgClass: 'bg-sky-100/80 dark:bg-sky-500/20',
    placesTypes: ['tourist_attraction', 'hospital', 'restaurant', 'supermarket', 'bank']
  },
  {
    id: 'food',
    label: 'Food',
    labelBn: 'খাবার',
    color: '#D97706',
    iconClass: 'text-amber-600 dark:text-amber-400',
    iconBgClass: 'bg-amber-100/80 dark:bg-amber-500/20',
    placesTypes: ['restaurant', 'cafe', 'bakery']
  },
  {
    id: 'medical',
    label: 'Medical',
    labelBn: 'চিকিৎসা',
    color: '#EF4444',
    iconClass: 'text-red-500 dark:text-red-400',
    iconBgClass: 'bg-red-100/80 dark:bg-red-500/20',
    placesTypes: ['hospital', 'pharmacy', 'doctor']
  },
  {
    id: 'shops',
    label: 'Shops',
    labelBn: 'দোকান',
    color: '#9333EA',
    iconClass: 'text-purple-600 dark:text-purple-400',
    iconBgClass: 'bg-purple-100/80 dark:bg-purple-500/20',
    placesTypes: ['supermarket', 'shopping_mall', 'convenience_store', 'department_store']
  },
  {
    id: 'workers',
    label: 'Workers',
    labelBn: 'কর্মী',
    color: '#2563EB',
    iconClass: 'text-blue-600 dark:text-blue-400',
    iconBgClass: 'bg-blue-100/80 dark:bg-blue-500/20'
  },
  {
    id: 'banks',
    label: 'Banks',
    labelBn: 'ব্যাংক',
    color: '#0D9488',
    iconClass: 'text-teal-600 dark:text-teal-400',
    iconBgClass: 'bg-teal-100/80 dark:bg-teal-500/20',
    placesTypes: ['bank', 'atm']
  },
  {
    id: 'jobs',
    label: 'Jobs',
    labelBn: 'চাকরি',
    color: '#4F46E5',
    iconClass: 'text-indigo-600 dark:text-indigo-400',
    iconBgClass: 'bg-indigo-100/80 dark:bg-indigo-500/20'
  }
];

export const FULL_MAP_CATEGORIES: MapCategoryConfig[] = [
  ...HOME_MAP_CATEGORIES,
  {
    id: 'blood',
    label: 'Blood Services',
    labelBn: 'রক্ত পরিষেবা',
    color: '#E11D48',
    iconClass: 'text-rose-600 dark:text-rose-400',
    iconBgClass: 'bg-rose-100/80 dark:bg-rose-500/20',
    placesQuery: 'blood bank in Jalpaiguri'
  },
  {
    id: 'transport',
    label: 'Transport',
    labelBn: 'যানবাহন',
    color: '#0F766E',
    iconClass: 'text-teal-700 dark:text-teal-400',
    iconBgClass: 'bg-teal-100/80 dark:bg-teal-500/20',
    placesTypes: ['train_station', 'bus_station', 'transit_station']
  },
  {
    id: 'vehicle',
    label: 'Vehicle Services',
    labelBn: 'গাড়ি পরিষেবা',
    color: '#334155',
    iconClass: 'text-slate-700 dark:text-slate-300',
    iconBgClass: 'bg-slate-200/80 dark:bg-slate-600/30',
    placesTypes: ['car_repair', 'gas_station']
  },
  {
    id: 'rentals',
    label: 'Rentals',
    labelBn: 'ভাড়া',
    color: '#7C3AED',
    iconClass: 'text-violet-600 dark:text-violet-400',
    iconBgClass: 'bg-violet-100/80 dark:bg-violet-500/20',
    placesQuery: 'pg OR hostel OR apartment rental in Jalpaiguri'
  },
  {
    id: 'education',
    label: 'Education',
    labelBn: 'শিক্ষা',
    color: '#2563EB',
    iconClass: 'text-blue-600 dark:text-blue-400',
    iconBgClass: 'bg-blue-100/80 dark:bg-blue-500/20',
    placesTypes: ['school', 'university', 'library']
  },
  {
    id: 'animal',
    label: 'Animal Care',
    labelBn: 'প্রাণী সেবা',
    color: '#059669',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    iconBgClass: 'bg-emerald-100/80 dark:bg-emerald-500/20',
    placesTypes: ['veterinary_care', 'pet_store']
  }
];

export function formatDistanceLabel(km: number | undefined): string {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) return '';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export function isValidCoord(lat: unknown, lng: unknown): boolean {
  const numLat = typeof lat === 'string' && lat.trim() !== '' ? Number(lat) : lat;
  const numLng = typeof lng === 'string' && lng.trim() !== '' ? Number(lng) : lng;
  return (
    typeof numLat === 'number' &&
    typeof numLng === 'number' &&
    Number.isFinite(numLat) &&
    Number.isFinite(numLng) &&
    Math.abs(numLat) <= 90 &&
    Math.abs(numLng) <= 180 &&
    !(numLat === 0 && numLng === 0)
  );
}

/** Filters Firestore job postings to active, approved vacancies only. */
export function isApprovedActiveJob(job: any): boolean {
  if (!job) return false;
  const status = String(job.status || '').trim().toLowerCase();
  const moderation = String(job.moderationStatus || '').trim().toLowerCase();
  const blocked = new Set(['rejected', 'closed', 'expired', 'draft', 'archived', 'suspended', 'deleted', 'removed', 'hidden', 'pending', 'pending_review']);
  if (status && blocked.has(status)) return false;
  if (moderation && blocked.has(moderation)) return false;
  if (job.deadline) {
    const deadlineMs = Date.parse(String(job.deadline));
    if (Number.isFinite(deadlineMs) && deadlineMs < Date.now() - 86400000) return false;
  }
  return true;
}

/** Filters Firestore registered local workers to active, public profiles. */
export function isActiveRegisteredWorker(worker: any): boolean {
  if (!worker) return false;
  const status = String(worker.status || '').trim().toLowerCase();
  if (status && ['rejected', 'suspended', 'disabled', 'deleted', 'archived', 'hidden'].includes(status)) {
    return false;
  }
  return true;
}

export function mapGooglePlaceToExploreItem(
  raw: {
    id: string;
    displayName?: { text: string };
    formattedAddress?: string;
    shortFormattedAddress?: string;
    location?: { latitude: number; longitude: number };
    primaryType?: string;
    types?: string[];
    businessStatus?: string;
    primaryTypeDisplayName?: { text: string };
    rating?: number;
    userRatingCount?: number;
    googleMapsUri?: string;
    currentOpeningHours?: { openNow?: boolean };
  },
  categoryId: MapCategoryId,
  userLat: number,
  userLng: number
): ExplorePlaceItem | null {
  if (raw.businessStatus === 'CLOSED_PERMANENTLY' || categoryId === 'food' && !hasProviderFoodType(raw.primaryType, raw.types)) return null;
  const lat = raw.location?.latitude;
  const lng = raw.location?.longitude;
  if (!isValidCoord(lat, lng)) return null;

  const distKm = calculateHaversineDistance(userLat, userLng, lat as number, lng as number);

  const exploreCat: ExplorePlaceCategory =
    categoryId === 'medical' || categoryId === 'blood'
      ? 'Healthcare'
      : categoryId === 'transport'
      ? 'Transport'
      : categoryId === 'education'
      ? 'Education & Civic'
      : categoryId === 'vehicle'
      ? 'Fuel & Utilities'
      : 'Commercial & Markets';

  const openStatus =
    typeof raw.currentOpeningHours?.openNow === 'boolean'
      ? raw.currentOpeningHours.openNow
        ? 'Open now'
        : 'Closed'
      : undefined;

  return {
    id: `gp-${raw.id}`,
    placeId: raw.id,
    name: raw.displayName?.text || 'Unnamed Place',
    category: exploreCat,
    subcategory: raw.primaryTypeDisplayName?.text || categoryLabelFor(categoryId),
    formattedAddress: readableAddress(raw.formattedAddress) || readableAddress(raw.shortFormattedAddress) || 'Detailed address unavailable',
    lat: lat as number,
    lng: lng as number,
    rating: typeof raw.rating === 'number' && raw.rating > 0 ? raw.rating : 0,
    userRatingCount: typeof raw.userRatingCount === 'number' && raw.userRatingCount > 0 ? raw.userRatingCount : 0,
    googleMapsUri:
      raw.googleMapsUri ||
      `https://www.google.com/maps/search/?api=1&query=${lat},${lng}&query_place_id=${encodeURIComponent(raw.id)}`,
    openStatus,
    distanceKm: distKm,
    distanceText: formatDistanceLabel(distKm)
  };
}

export function categoryLabelFor(categoryId: MapCategoryId): string {
  return FULL_MAP_CATEGORIES.find((c) => c.id === categoryId)?.label || 'Place';
}

export function categoryColorFor(categoryId: MapCategoryId): string {
  return FULL_MAP_CATEGORIES.find((c) => c.id === categoryId)?.color || '#0284C7';
}
