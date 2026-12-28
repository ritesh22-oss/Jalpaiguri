import type { Restaurant, Shop } from '../types';
import type { UniversalSearchItem } from '../types/universalSearch';
import type { HealthcareEstablishment } from '../types/healthcare';
import { JALPAIGURI_LOCALITIES } from '../data/jalpaiguriLocalities';

export type LocalPlaceCategory = 'dining' | 'medical' | 'shop' | 'bank' | 'emergency' | 'education' | 'transport' | 'hotel' | 'other';

export interface LocalPlaceRecord {
  id: string;
  source: 'openstreetmap';
  name: string;
  nameBn?: string;
  lat: number;
  lng: number;
  categoryType: string;
  categoryValue: string;
  category: LocalPlaceCategory;
  locality: string;
  address: string;
  tags: Record<string, string>;
}

interface LocalPlacesFile {
  metadata: { sourceTimestamp: string; sourceUrl: string; license: string; boundary: string };
  features: Array<Omit<LocalPlaceRecord, 'category'>>;
}

export interface LocalPlaceSearchOptions {
  query?: string;
  category?: LocalPlaceCategory;
  center?: { lat: number; lng: number };
  radiusKm?: number;
  offset?: number;
  limit?: number;
}

export interface LocalPlaceSearchResult {
  places: Array<LocalPlaceRecord & { distanceKm?: number }>;
  total: number;
  sourceTimestamp: string;
  sourceAttribution: string;
  offline: boolean;
}

let cache: { places: LocalPlaceRecord[]; metadata: LocalPlacesFile['metadata'] } | null = null;
let pending: Promise<void> | null = null;

function classifyPlace(type: string, value: string): LocalPlaceCategory {
  if (type === 'amenity' && ['restaurant', 'cafe', 'fast_food', 'food_court', 'ice_cream'].includes(value)) return 'dining';
  if (type === 'shop' && ['bakery', 'confectionery', 'pastry', 'tea'].includes(value)) return 'dining';
  if (type === 'amenity' && ['hospital', 'clinic', 'doctors', 'pharmacy', 'dentist'].includes(value) || type === 'healthcare') return 'medical';
  if (type === 'amenity' && ['bank', 'atm'].includes(value)) return 'bank';
  if (type === 'amenity' && ['police', 'fire_station', 'ambulance_station'].includes(value)) return 'emergency';
  if (type === 'amenity' && ['school', 'college', 'university'].includes(value)) return 'education';
  if (type === 'railway' || type === 'public_transport' || type === 'highway' && value === 'bus_stop') return 'transport';
  if (type === 'tourism' && ['hotel', 'guest_house', 'hostel', 'motel'].includes(value)) return 'hotel';
  if (type === 'shop') return 'shop';
  return 'other';
}

function gridKey(lat: number, lng: number): string {
  return `${Math.floor(lat * 100)},${Math.floor(lng * 100)}`;
}

function closestKnownLocality(lat: number, lng: number): string {
  let closest = '';
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const locality of JALPAIGURI_LOCALITIES) {
    const distance = haversine(lat, lng, locality.lat, locality.lng);
    if (distance <= (locality.radiusKm || 0.5) && distance < closestDistance) {
      closest = locality.shortName || locality.name;
      closestDistance = distance;
    }
  }
  return closest;
}

async function ensureLoaded(): Promise<void> {
  if (cache) return;
  if (pending) return pending;
  pending = fetch((typeof document === 'undefined' ? '/data/jalpaiguri-local-places.json' : new URL(location.hostname === 'appassets.androidplatform.net' ? '/assets/www/data/jalpaiguri-local-places.json' : '/data/jalpaiguri-local-places.json', location.href).href), { cache: 'force-cache' })
    .then((response) => {
      if (!response.ok) throw new Error(`Local places HTTP ${response.status}`);
      return response.json() as Promise<LocalPlacesFile>;
    })
    .then((data) => {
      const byId = new Map<string, LocalPlaceRecord>();
      for (const raw of data.features || []) {
        if (!raw.id || !raw.name || !Number.isFinite(raw.lat) || !Number.isFinite(raw.lng)) continue;
        const place: LocalPlaceRecord = {
          ...raw,
          locality: raw.locality || closestKnownLocality(raw.lat, raw.lng),
          category: classifyPlace(raw.categoryType, raw.categoryValue),
        };
        const key = `${place.name.toLocaleLowerCase()}|${gridKey(place.lat, place.lng)}`;
        if (!byId.has(place.id) && ![...byId.values()].some((existing) => `${existing.name.toLocaleLowerCase()}|${gridKey(existing.lat, existing.lng)}` === key)) byId.set(place.id, place);
      }
      cache = { places: [...byId.values()], metadata: data.metadata };
    })
    .finally(() => { pending = null; });
  return pending;
}

export async function searchLocalPlaces(options: LocalPlaceSearchOptions = {}): Promise<LocalPlaceSearchResult> {
  try { await ensureLoaded(); } catch {
    return { places: [], total: 0, sourceTimestamp: '', sourceAttribution: 'OpenStreetMap contributors', offline: true };
  }
  const loaded = cache!;
  const query = options.query?.trim().toLocaleLowerCase() || '';
  const radiusKm = options.radiusKm;
  const center = options.center;
  const candidates = center
    ? loaded.places.filter((place) => Math.abs(place.lat - center.lat) <= ((radiusKm || 50) / 110) && Math.abs(place.lng - center.lng) <= ((radiusKm || 50) / (110 * Math.cos(center.lat * Math.PI / 180))))
    : loaded.places;
  const filtered = candidates.flatMap((place) => {
    if (options.category && place.category !== options.category) return [];
    const haystack = `${place.name} ${place.nameBn || ''} ${place.locality} ${place.address} ${place.categoryType} ${place.categoryValue} ${place.tags['name:en'] || ''} ${place.tags['name:bn'] || ''}`.toLocaleLowerCase();
    if (query && !haystack.includes(query)) return [];
    const distanceKm = center ? haversine(center.lat, center.lng, place.lat, place.lng) : undefined;
    if (radiusKm !== undefined && distanceKm !== undefined && distanceKm > radiusKm) return [];
    return [{ ...place, ...(distanceKm !== undefined ? { distanceKm } : {}) }];
  }).sort((a, b) => (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY) || a.name.localeCompare(b.name));
  const offset = Math.max(0, options.offset || 0);
  const limit = Math.min(100, Math.max(1, options.limit || 30));
  return {
    places: filtered.slice(offset, offset + limit),
    total: filtered.length,
    sourceTimestamp: loaded.metadata.sourceTimestamp,
    sourceAttribution: '© OpenStreetMap contributors (ODbL)',
    offline: false,
  };
}

export async function getAllOpenStreetMapPlaces(): Promise<LocalPlaceRecord[]> {
  const first = await searchLocalPlaces({ limit: 100 });
  const places = [...first.places];
  for (let offset = 100; offset < first.total; offset += 100) {
    places.push(...(await searchLocalPlaces({ offset, limit: 100 })).places);
  }
  return places;
}

function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const radians = Math.PI / 180;
  const dLat = (lat2 - lat1) * radians;
  const dLng = (lng2 - lng1) * radians;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function getOpenStreetMapDining(): Promise<Restaurant[]> {
  const firstPage = await searchLocalPlaces({ category: 'dining', limit: 100 });
  const places = [...firstPage.places];
  for (let offset = 100; offset < firstPage.total; offset += 100) {
    const page = await searchLocalPlaces({ category: 'dining', offset, limit: 100 });
    places.push(...page.places);
  }
  return places.flatMap((place) => {
    const tag = place.tags.amenity || place.tags.shop || place.tags.tourism || place.categoryValue;
    const category = tag === 'cafe' ? 'Cafés & Coffee Shops'
      : tag === 'fast_food' ? 'Street Food'
      : ['bakery', 'pastry'].includes(tag) ? 'Bakeries'
      : tag === 'confectionery' ? 'Sweets & Mishti Shops'
      : tag === 'ice_cream' ? 'Ice Cream & Desserts'
      : ['hotel', 'guest_house'].includes(tag) ? 'Hotels & Dining'
      : tag === 'tea' ? 'Tea & Snacks' : 'Restaurants';
    return [{
      id: `osm:${place.id}`, placeId: place.id, ownerId: '', ownerName: '', ownerPhone: '',
      name: place.name, ...(place.nameBn ? { nameBengali: place.nameBn } : {}), category, categories: [category], cuisineTypes: [],
      description: 'Public OpenStreetMap listing. Business details have not been verified by MYJPG.',
      locality: place.locality || 'Jalpaiguri', address: place.address || place.locality || 'Jalpaiguri', pincode: '',
      lat: place.lat, lng: place.lng, paymentMethods: [], isVerified: false, status: 'pending', verificationStatus: 'needs_review',
      source: 'openstreetmap', sourceAttribution: '© OpenStreetMap contributors (ODbL)', rating: 0, reviewCount: 0,
      subscriptionPlan: 'free', createdAt: '', updatedAt: place.tags['check_date'] || '',
    } satisfies Restaurant];
  });
}

export async function getLocalPlaceSearchItems(): Promise<UniversalSearchItem[]> {
  const { places } = await searchLocalPlaces({ limit: 100 });
  const all = [...places];
  for (let offset = 100; offset < (cache?.places.length || 0); offset += 100) {
    all.push(...(await searchLocalPlaces({ offset, limit: 100 })).places);
  }
  return all.filter(place => place.category !== 'dining' && place.category !== 'shop').map((place: LocalPlaceRecord) => {
    const medical = place.category === 'medical';
    const group = medical ? 'healthcare' : place.category === 'dining' || place.category === 'shop' ? 'businesses' : 'places';
    const entityType = medical
      ? place.tags.amenity === 'pharmacy' ? 'pharmacy' : place.tags.amenity === 'hospital' ? 'hospital' : 'doctor'
      : place.category === 'dining' ? place.tags.amenity === 'cafe' || place.tags.shop === 'tea' ? 'cafe' : 'restaurant'
      : place.category === 'bank' ? 'bank'
      : place.category === 'education' ? 'education'
      : place.category === 'transport' ? 'transport'
      : place.category === 'emergency' ? 'emergency' : 'place';
    return {
      id: `osm:${place.id}`, title: place.name, titleBn: place.nameBn,
      subtitle: [place.categoryType, place.categoryValue, place.locality].filter(Boolean).join(' · '),
      entityType, group, icon: medical ? 'stethoscope' : place.category === 'dining' ? 'utensils' : place.category === 'bank' ? 'landmark' : place.category === 'transport' ? 'bus' : 'map-pin',
      route: { view: 'maps-explorer', params: { viewMode: 'map', targetPlace: { id: `osm:${place.id}`, name: place.name, lat: place.lat, lng: place.lng, category: place.category, formattedAddress: place.address || place.locality } } },
      keywords: [place.name, place.nameBn || '', place.locality, place.categoryType, place.categoryValue].filter(Boolean),
      source: 'openstreetmap', lat: place.lat, lng: place.lng, address: place.address, area: place.locality,
      isMapDestination: true, autoRouteOnSelect: false,
    } satisfies UniversalSearchItem;
  });
}

export async function getOpenStreetMapHealthcare(): Promise<HealthcareEstablishment[]> {
  const firstPage = await searchLocalPlaces({ category: 'medical', limit: 100 });
  const places = [...firstPage.places];
  for (let offset = 100; offset < firstPage.total; offset += 100) {
    places.push(...(await searchLocalPlaces({ category: 'medical', offset, limit: 100 })).places);
  }
  return places.map((place) => {
    const type = place.tags.amenity || place.tags.healthcare || place.categoryValue;
    const facilityType = type === 'hospital' ? 'hospital'
      : type === 'pharmacy' ? 'pharmacy'
      : type === 'laboratory' ? 'diagnostic_centre' : 'private_clinic';
    const categoryLabel = facilityType === 'hospital' ? 'Hospital'
      : facilityType === 'pharmacy' ? 'Pharmacy'
      : facilityType === 'diagnostic_centre' ? 'Diagnostic Centre' : 'Clinic / Healthcare';
    return {
      id: `osm:${place.id}`, placeId: place.id, name: place.name, ...(place.nameBn ? { nameBengali: place.nameBn } : {}),
      type: facilityType, categoryLabel, address: place.address || place.locality || 'Jalpaiguri', locality: place.locality || 'Jalpaiguri',
      lat: place.lat, lng: place.lng, isVerified: false, verificationStatus: 'pending_verification', published: true,
      source: { sourceType: 'openstreetmap', sourceName: 'OpenStreetMap', sourceUrl: 'https://www.openstreetmap.org/copyright', retrievedAt: cache?.metadata.sourceTimestamp || '', verificationStatus: 'pending_verification', confidence: 'medium' },
      sourcePriority: 4,
    } satisfies HealthcareEstablishment;
  });
}

export async function getOpenStreetMapShops(): Promise<Shop[]> {
  const first = await searchLocalPlaces({ category: 'shop', limit: 100 });
  const places = [...first.places];
  for (let offset = 100; offset < first.total; offset += 100) {
    places.push(...(await searchLocalPlaces({ category: 'shop', offset, limit: 100 })).places);
  }
  const categoryForTag = (tag: string): string => {
    if (['convenience', 'supermarket', 'greengrocer', 'grocery'].includes(tag)) return 'Grocery & Departmental';
    if (['pharmacy', 'medical_supply'].includes(tag)) return 'Pharmacy & Medical';
    if (['bakery', 'pastry', 'confectionery'].includes(tag)) return 'Bakery & Sweets';
    if (['electronics', 'mobile_phone', 'computer', 'computer_repair'].includes(tag)) return 'Electronics & Mobile';
    if (['clothes', 'shoes', 'tailor', 'fashion_accessories'].includes(tag)) return 'Clothing & Garments';
    if (['hardware', 'electrical'].includes(tag)) return 'Hardware & Electricals';
    if (['books', 'stationery', 'copyshop'].includes(tag)) return 'Books & Stationery';
    if (['butcher', 'seafood', 'fishmonger'].includes(tag)) return 'Fresh Meat & Fish';
    if (['hairdresser', 'beauty', 'cosmetics'].includes(tag)) return 'Personal Care & Salon';
    return 'Other';
  };
  return places.map((place) => ({
    id: `osm:${place.id}`, source: 'openstreetmap', ownerId: '', ownerName: '', ownerPhone: '',
    name: place.name, ...(place.nameBn ? { nameBn: place.nameBn, nameBengali: place.nameBn } : {}),
    category: categoryForTag(place.categoryValue), categories: [categoryForTag(place.categoryValue)],
    subcategories: [place.categoryValue], description: 'Public OpenStreetMap shop listing. Details have not been verified by MYJPG.',
    locality: place.locality || 'Jalpaiguri', address: place.address || place.locality || 'Jalpaiguri', pincode: '',
    lat: place.lat, lng: place.lng, paymentMethods: [], isVerified: false, status: 'pending', isOpen: false,
    rating: 0, reviewCount: 0, subscriptionPlan: 'free', createdAt: '', updatedAt: cache?.metadata.sourceTimestamp || '',
  } satisfies Shop));
}
